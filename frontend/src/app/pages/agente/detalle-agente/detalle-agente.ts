import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { enlaceComoLlegar } from '../../../agente/distancia';
import { codigoDeError, mensajeDeAgente } from '../../../agente/errores-agente';
import { ReclamoAgenteDetalleDto } from '../../../agente/modelos-agente';
import { ReclamosAgenteService } from '../../../agente/reclamos-agente.service';
import { ComunaDto } from '../../../auth/modelos';
import { ChipEstado } from '../../../compartido/estado-reclamo/chip-estado';
import { FotoReclamo } from '../../../compartido/foto-reclamo/foto-reclamo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { ChipPrioridad } from '../../../compartido/prioridad/chip-prioridad';
import { MapaUbicacion, VistaMapa } from '../../../mapas/mapa-ubicacion/mapa-ubicacion';
import { FotosDeReclamos } from '../../../reclamos/fotos-de-reclamos';
import { ReclamosService } from '../../../reclamos/reclamos.service';
import { FotoAmpliable, VisorAmpliado } from '../../../compartido/visor-ampliado/visor-ampliado';
import { DialogoResolver } from './dialogo-resolver';

// Detalle de un reclamo del agente (MC-20): fotos del vecino, descripción, dirección, mapa, "Cómo llegar" y un solo
// botón de acción según el estado. Sin datos del vecino. Un reclamo ajeno o inexistente da el mismo 404.
@Component({
  selector: 'app-detalle-agente',
  imports: [DatePipe, RouterLink, ChipEstado, ChipPrioridad, FotoReclamo, IconoTipo, MapaUbicacion, DialogoResolver, VisorAmpliado],
  providers: [FotosDeReclamos],
  templateUrl: './detalle-agente.html',
  styleUrl: './detalle-agente.scss',
})
export class DetalleAgente {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();
  // Viene de la dirección (/:slug/agente/reclamos/:numero), como texto.
  readonly numero = input.required<string>();

  private readonly api = inject(ReclamosAgenteService);

  protected readonly carga = signal<'cargando' | 'lista' | 'noEncontrado' | 'error'>('cargando');
  protected readonly reclamo = signal<ReclamoAgenteDetalleDto | null>(null);
  protected readonly sinMapa = signal(false);
  // El límite de la comuna, para dibujarlo en el mapa. Si no llega, el mapa se ve igual, sin el borde.
  protected readonly limite = signal<unknown>(null);
  private readonly reclamosApi = inject(ReclamosService);
  // Ampliar fotos y mapa es de la computadora; en el teléfono la pantalla queda como estaba.
  protected readonly escritorio = signal(false);

  // ---- Vista ampliada de una foto o del mapa ----
  protected readonly ampliado = signal<{ numero: number; fotos: readonly FotoAmpliable[]; inicial: number; mapa: VistaMapa | null; direccion: string | null; desde: HTMLElement } | null>(null);

  protected ampliarFoto(fotos: readonly { id: number; orden: number; origen: string }[], inicial: number, evento: Event): void {
    const ampliables = fotos.map((f) => ({ id: f.id, alt: `Foto ${f.orden} ${f.origen === 'TRABAJO' ? 'del trabajo' : 'que subió el vecino'}` }));
    this.abrirAmpliado({ fotos: ampliables, inicial, mapa: null }, evento);
  }

  protected ampliarMapa(evento: Event): void {
    this.abrirAmpliado({ fotos: [], inicial: 0, mapa: this.vistaMapa() }, evento);
  }

  private abrirAmpliado(que: { fotos: readonly FotoAmpliable[]; inicial: number; mapa: VistaMapa | null }, evento: Event): void {
    const r = this.reclamo();
    if (r) {
      this.ampliado.set({ ...que, numero: r.numero, direccion: r.direccion, desde: evento.currentTarget as HTMLElement });
    }
  }
  protected readonly resolviendo = signal(false);
  protected readonly empezando = signal(false);
  protected readonly errorAccion = signal<string | null>(null);
  private readonly intento = signal(0);

  protected readonly fotosDelVecino = computed(() => (this.reclamo()?.fotos ?? []).filter((f) => f.origen === 'VECINO'));
  // Las del trabajo solo con el reclamo resuelto.
  protected readonly fotosDelTrabajo = computed(() => {
    const r = this.reclamo();
    return r?.estado === 'RESUELTO' ? r.fotos.filter((f) => f.origen === 'TRABAJO') : [];
  });
  protected readonly vistaMapa = computed<VistaMapa | null>(() => {
    const r = this.reclamo();
    return r && r.latitud !== null && r.longitud !== null && !this.sinMapa() ? { centro: { latitud: r.latitud, longitud: r.longitud }, zoom: 16 } : null;
  });
  protected readonly sinCoordenadas = computed(() => {
    const r = this.reclamo();
    return !!r && (r.latitud === null || r.longitud === null);
  });
  protected readonly comoLlegar = computed(() => {
    const r = this.reclamo();
    return r ? enlaceComoLlegar(r.latitud, r.longitud) : null;
  });

  constructor() {
    if (typeof matchMedia === 'function') {
      const consulta = matchMedia('(min-width: 900px)');
      this.escritorio.set(consulta.matches);
      const alCambiar = (e: MediaQueryListEvent) => this.escritorio.set(e.matches);
      consulta.addEventListener?.('change', alCambiar);
      inject(DestroyRef).onDestroy(() => consulta.removeEventListener?.('change', alCambiar));
    }
    this.reclamosApi.limiteDeMiComuna().subscribe({ next: (f) => this.limite.set(f ?? null), error: () => this.limite.set(null) });
    effect((alLimpiar) => {
      const texto = this.numero();
      this.intento();
      const numero = /^\d{1,9}$/.test(texto) ? Number(texto) : 0;
      untracked(() => {
        // Al volver a pedir el mismo reclamo se sigue mostrando lo que había.
        if (this.reclamo()?.numero !== numero) {
          this.carga.set('cargando');
          this.reclamo.set(null);
          this.sinMapa.set(false);
          this.errorAccion.set(null);
        }
      });
      if (numero < 1) {
        untracked(() => this.carga.set('noEncontrado'));
        return;
      }
      const sub = this.api.detalle(numero).subscribe({
        next: (r) => {
          this.reclamo.set(r);
          this.carga.set('lista');
        },
        error: (e: unknown) => this.carga.set(e instanceof HttpErrorResponse && e.status === 404 ? 'noEncontrado' : 'error'),
      });
      alLimpiar(() => sub.unsubscribe());
    });
  }

  protected reintentar(): void {
    this.intento.update((n) => n + 1);
  }

  // Pasa de Asignado a En reparación.
  protected empezar(): void {
    const r = this.reclamo();
    if (!r || this.empezando()) {
      return;
    }
    this.empezando.set(true);
    this.errorAccion.set(null);
    this.api.empezar(r.numero).subscribe({
      next: (nuevo) => {
        this.reclamo.set(nuevo);
        this.empezando.set(false);
      },
      error: (e: unknown) => {
        this.empezando.set(false);
        this.errorAccion.set(mensajeDeAgente(e));
        const codigo = codigoDeError(e);
        if (codigo === 'TRANSICION_INVALIDA' || codigo === 'CONFLICTO') {
          this.reintentar();
        }
      },
    });
  }

  protected alResolver(nuevo: ReclamoAgenteDetalleDto): void {
    this.reclamo.set(nuevo);
    this.resolviendo.set(false);
    this.errorAccion.set(null);
  }
}
