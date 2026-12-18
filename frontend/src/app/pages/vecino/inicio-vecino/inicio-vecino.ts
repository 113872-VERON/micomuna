import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { ComunaDto } from '../../../auth/modelos';
import { ChipEstado } from '../../../compartido/estado-reclamo/chip-estado';
import { EstadoReclamoVista } from '../../../compartido/estado-reclamo/estado-reclamo';
import { FotoReclamo } from '../../../compartido/foto-reclamo/foto-reclamo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { FotosDeReclamos } from '../../../reclamos/fotos-de-reclamos';
import { MiReclamoDetalleDto, MiReclamoResumenDto } from '../../../reclamos/modelos';
import { soloDigitos } from '../../../reclamos/contacto';
import { ReclamosService } from '../../../reclamos/reclamos.service';

const POR_PAGINA = 10;
// En la computadora los otros reclamos se muestran de a 5 por página (así entra todo sin hacer scroll), con Anterior y Siguiente; en el celular sigue el "Ver más".
export const POR_PAGINA_ESCRITORIO = 5;
export const ESCRITORIO = '(min-width: 900px)';

export { soloDigitos };

// Inicio del vecino (MC-17): su último reclamo en grande con la línea de pasos, los demás en tarjetas
// compactas, el botón para reportar y, si la comuna cargó un teléfono o WhatsApp, cómo comunicarse.
@Component({
  selector: 'app-inicio-vecino',
  imports: [DatePipe, RouterLink, ChipEstado, EstadoReclamoVista, FotoReclamo, IconoTipo],
  providers: [FotosDeReclamos],
  templateUrl: './inicio-vecino.html',
  styleUrl: './inicio-vecino.scss',
})
export class InicioVecino {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();

  private readonly reclamosApi = inject(ReclamosService);
  protected readonly auth = inject(AuthService);

  protected readonly carga = signal<'cargando' | 'lista' | 'error'>('cargando');
  protected readonly reclamos = signal<MiReclamoResumenDto[]>([]);
  protected readonly total = signal(0);
  protected readonly detalle = signal<MiReclamoDetalleDto | null>(null);
  protected readonly cargandoMas = signal(false);
  protected readonly errorMas = signal(false);

  private pagina = 0;

  protected readonly escritorio = signal(false);
  protected readonly paginaVista = signal(0);

  protected readonly ultimo = computed(() => this.reclamos()[0] ?? null);
  protected readonly otros = computed(() => this.reclamos().slice(1));
  protected readonly hayMas = computed(() => this.reclamos().length < this.total());
  // El primero de la lista es el último reclamo, que va aparte: las páginas cuentan los demás.
  protected readonly totalPaginas = computed(() => Math.max(1, Math.ceil(Math.max(0, this.total() - 1) / POR_PAGINA_ESCRITORIO)));
  protected readonly otrosVisibles = computed(() => {
    if (!this.escritorio()) {
      return this.otros();
    }
    const desde = this.paginaVista() * POR_PAGINA_ESCRITORIO;
    return this.otros().slice(desde, desde + POR_PAGINA_ESCRITORIO);
  });
  protected readonly telefono = computed(() => soloDigitos(this.comuna().telefono));
  protected readonly whatsapp = computed(() => soloDigitos(this.comuna().whatsapp));

  constructor() {
    if (typeof matchMedia === 'function') {
      const consulta = matchMedia(ESCRITORIO);
      this.escritorio.set(consulta.matches);
      const alCambiar = (e: MediaQueryListEvent) => this.escritorio.set(e.matches);
      consulta.addEventListener?.('change', alCambiar);
      inject(DestroyRef).onDestroy(() => consulta.removeEventListener?.('change', alCambiar));
    }
    this.cargar();
  }

  // Pasa a otra página de los otros reclamos. Si todavía no están cargados, los pide y cambia de página al llegar.
  protected irAPagina(pagina: number): void {
    if (pagina < 0 || pagina >= this.totalPaginas() || this.cargandoMas()) {
      return;
    }
    const hacen = (pagina + 1) * POR_PAGINA_ESCRITORIO;
    if (this.otros().length < hacen && this.hayMas()) {
      this.verMas(() => this.paginaVista.set(pagina));
    } else {
      this.paginaVista.set(pagina);
    }
  }

  protected cargar(): void {
    this.carga.set('cargando');
    this.reclamosApi.misReclamos(0, POR_PAGINA).subscribe({
      next: (pagina) => {
        this.pagina = 0;
        this.paginaVista.set(0);
        this.reclamos.set(pagina.reclamos);
        this.total.set(pagina.total);
        this.carga.set('lista');
        const primero = pagina.reclamos[0];
        if (primero) {
          this.cargarDetalle(primero.numero);
        }
      },
      error: () => this.carga.set('error'),
    });
  }

  // El detalle del último trae el historial con la fecha de cada paso. Si falla, la tarjeta sigue
  // mostrando el estado (sin fechas): no vale la pena un error aparte.
  private cargarDetalle(numero: number): void {
    this.reclamosApi.detalleDeMiReclamo(numero).subscribe({
      next: (d) => this.detalle.set(d),
      error: () => this.detalle.set(null),
    });
  }

  protected verMas(alTerminar?: () => void): void {
    if (this.cargandoMas()) {
      return;
    }
    this.cargandoMas.set(true);
    this.errorMas.set(false);
    this.reclamosApi.misReclamos(this.pagina + 1, POR_PAGINA).subscribe({
      next: (pagina) => {
        this.pagina = pagina.pagina;
        // Si el vecino reportó algo mientras tanto, las páginas se corren y podría repetirse un reclamo.
        const vistos = new Set(this.reclamos().map((r) => r.numero));
        this.reclamos.update((lista) => [...lista, ...pagina.reclamos.filter((r) => !vistos.has(r.numero))]);
        this.total.set(pagina.total);
        this.cargandoMas.set(false);
        alTerminar?.();
      },
      error: () => {
        this.cargandoMas.set(false);
        this.errorMas.set(true);
      },
    });
  }
}
