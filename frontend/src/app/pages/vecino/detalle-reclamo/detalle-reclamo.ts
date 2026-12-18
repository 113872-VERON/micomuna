import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ComunaDto } from '../../../auth/modelos';
import { ChipEstado } from '../../../compartido/estado-reclamo/chip-estado';
import { EstadoReclamoVista } from '../../../compartido/estado-reclamo/estado-reclamo';
import { FotoReclamo } from '../../../compartido/foto-reclamo/foto-reclamo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { EtiquetaUbicacion } from '../../../compartido/ubicacion-a-confirmar/etiqueta-ubicacion';
import { MapaUbicacion, VistaMapa } from '../../../mapas/mapa-ubicacion/mapa-ubicacion';
import { MiReclamoDetalleDto } from '../../../reclamos/modelos';
import { soloDigitos } from '../../../reclamos/contacto';
import { FotosDeReclamos } from '../../../reclamos/fotos-de-reclamos';
import { ReclamosService } from '../../../reclamos/reclamos.service';
import { FotoAmpliable, VisorAmpliado } from '../../../compartido/visor-ampliado/visor-ampliado';
import { nombreDeEstado, volvioAtras } from '../../../reclamos/seguimiento';

interface LineaDeHistorial {
  nombre: string;
  fecha: string;
  volvio: boolean;
}

// Detalle de un reclamo del vecino (MC-17): pasos, datos, mapa, fotos, historial completo y, según el
// estado, el motivo del descarte o lo que se hizo. Un reclamo ajeno o inexistente da el mismo 404.
@Component({
  selector: 'app-detalle-reclamo',
  imports: [DatePipe, RouterLink, ChipEstado, EstadoReclamoVista, FotoReclamo, IconoTipo, MapaUbicacion, EtiquetaUbicacion, VisorAmpliado],
  providers: [FotosDeReclamos],
  templateUrl: './detalle-reclamo.html',
  styleUrl: './detalle-reclamo.scss',
})
export class DetalleReclamo {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();
  // Viene de la dirección (/:slug/reclamos/:numero), como texto.
  readonly numero = input.required<string>();

  private readonly reclamosApi = inject(ReclamosService);

  protected readonly carga = signal<'cargando' | 'lista' | 'noEncontrado' | 'error'>('cargando');
  protected readonly reclamo = signal<MiReclamoDetalleDto | null>(null);
  protected readonly telefono = computed(() => soloDigitos(this.comuna().telefono));
  protected readonly whatsapp = computed(() => soloDigitos(this.comuna().whatsapp));
  protected readonly sinMapa = signal(false);
  // El límite de la comuna, para dibujarlo en el mapa como en el panel. Si no llega, el mapa se ve igual, sin el borde.
  protected readonly limite = signal<unknown>(null);
  private readonly intento = signal(0);

  protected readonly fotosDelVecino = computed(() => (this.reclamo()?.fotos ?? []).filter((f) => f.origen === 'VECINO'));
  protected readonly fotosDelTrabajo = computed(() => {
    const r = this.reclamo();
    // Las fotos del trabajo se muestran solo con el reclamo resuelto, sin importar lo que mande el servidor.
    return r?.estado === 'RESUELTO' ? r.fotos.filter((f) => f.origen === 'TRABAJO') : [];
  });
  protected readonly vistaMapa = computed<VistaMapa | null>(() => {
    const r = this.reclamo();
    return r && r.latitud !== null && r.longitud !== null && !this.sinMapa() ? { centro: { latitud: r.latitud, longitud: r.longitud }, zoom: 16 } : null;
  });
  // MC-75: el reclamo llegó sin punto y la comuna todavía no lo ubicó en el mapa.
  // ---- Vista ampliada de una foto o del mapa ----
  protected readonly ampliado = signal<{ numero: number; fotos: readonly FotoAmpliable[]; inicial: number; mapa: VistaMapa | null; direccion: string | null; desde: HTMLElement } | null>(null);

  protected ampliarFoto(fotos: readonly { id: number; orden: number; origen: string }[], inicial: number, evento: Event): void {
    const ampliables = fotos.map((f) => ({ id: f.id, alt: `Foto ${f.orden} ${f.origen === 'TRABAJO' ? 'del trabajo' : 'que enviaste'}` }));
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

  protected readonly aConfirmar = computed(() => {
    const r = this.reclamo();
    return !!r && (r.latitud === null || r.longitud === null);
  });
  protected readonly historial = computed<LineaDeHistorial[]>(() => {
    const cambios = this.reclamo()?.historial ?? [];
    return cambios.map((c, i) => ({ nombre: nombreDeEstado(c.estado), fecha: c.fecha, volvio: volvioAtras(cambios[i - 1]?.estado, c.estado) }));
  });

  constructor() {
    this.reclamosApi.limiteDeMiComuna().subscribe({ next: (f) => this.limite.set(f ?? null), error: () => this.limite.set(null) });
    effect((alLimpiar) => {
      const texto = this.numero();
      this.intento();
      const numero = /^\d{1,9}$/.test(texto) ? Number(texto) : 0;
      untracked(() => {
        this.carga.set('cargando');
        this.reclamo.set(null);
        this.sinMapa.set(false);
      });
      if (numero < 1) {
        untracked(() => this.carga.set('noEncontrado'));
        return;
      }
      const sub = this.reclamosApi.detalleDeMiReclamo(numero).subscribe({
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
}
