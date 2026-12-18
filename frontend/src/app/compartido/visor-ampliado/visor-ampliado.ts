import { Component, DestroyRef, ElementRef, OnDestroy, afterNextRender, computed, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { MapaUbicacion, VistaMapa } from '../../mapas/mapa-ubicacion/mapa-ubicacion';
import { FotosDeReclamos, OrigenDeFotos } from '../../reclamos/fotos-de-reclamos';

// Una foto para ver ampliada: su id y el texto que la describe (también es el título del visor).
export interface FotoAmpliable {
  id: number;
  alt: string;
}

let contador = 0;

// Lo que tarda en irse: la pantalla espera esto antes de sacar el visor.
const SALIDA_MS = 140;

// Vista ampliada de las fotos de un reclamo o de su lugar en el mapa, a pantalla completa. Es un <dialog>
// nativo: atrapa el foco y se cierra con Escape, con la X o tocando el fondo. Crece desde la miniatura que se
// tocó. Con el teclado (Escape y las flechas) no hay animación. Las fotos salen de la memoria de la pantalla
// (`FotosDeReclamos`): no se bajan de nuevo.
@Component({
  selector: 'app-visor-ampliado',
  imports: [MapaUbicacion],
  templateUrl: './visor-ampliado.html',
  styleUrl: './visor-ampliado.scss',
})
export class VisorAmpliado implements OnDestroy {
  readonly numero = input.required<number>();
  readonly origen = input<OrigenDeFotos>('mios');
  readonly fotos = input<readonly FotoAmpliable[]>([]);
  // Con cuál de las fotos abre.
  readonly inicial = input(0);
  // Si viene, se ve el mapa en lugar de las fotos.
  readonly mapa = input<VistaMapa | null>(null);
  // Figura del límite de la comuna, para dibujarla en el mapa. Puede llegar después de abrirlo.
  readonly limite = input<unknown>(null);
  readonly direccion = input<string | null>(null);
  // La miniatura que se tocó: de ahí crece el visor y ahí vuelve el foco al cerrarlo.
  readonly desde = input<HTMLElement | null>(null);
  readonly cerrar = output<void>();

  protected readonly idTitulo = `visor-titulo-${++contador}`;
  protected readonly indice = linkedSignal(() => this.inicial());
  protected readonly foto = computed(() => this.fotos()[this.indice()] ?? null);
  protected readonly titulo = computed(() => (this.mapa() ? 'Lugar del reclamo' : (this.foto()?.alt ?? 'Foto')));
  protected readonly url = signal<string | null>(null);
  protected readonly fallo = signal(false);
  protected readonly sinMapa = signal(false);
  // El mapa se arma recién con la ventana abierta: antes no tiene tamaño y Leaflet calcularía mal el centro.
  protected readonly abierto = signal(false);
  protected readonly cerrando = signal(false);
  protected readonly origenDelZoom = computed(() => {
    const r = this.desde()?.getBoundingClientRect();
    return r ? `${r.left + r.width / 2}px ${r.top + r.height / 2}px` : 'center';
  });

  private readonly memoria = inject(FotosDeReclamos);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private espera: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect((alLimpiar) => {
      const foto = this.mapa() ? null : this.foto();
      this.url.set(null);
      this.fallo.set(false);
      if (!foto) {
        return;
      }
      const sub = this.memoria.url(this.numero(), foto.id, this.origen()).subscribe({
        next: (u) => this.url.set(u),
        error: () => this.fallo.set(true),
      });
      alLimpiar(() => sub.unsubscribe());
    });
    afterNextRender(() => {
      const d = this.dialogo().nativeElement;
      // Un navegador viejo (y el entorno de pruebas) puede no tener showModal: se muestra igual.
      if (typeof d.showModal === 'function') {
        d.showModal();
      } else {
        d.setAttribute('open', '');
      }
      this.abierto.set(true);
      d.querySelector<HTMLElement>('h2')?.focus();
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.espera));
  }

  // Da la vuelta: después de la última viene la primera.
  protected mover(paso: number): void {
    const total = this.fotos().length;
    if (total > 1) {
      this.indice.update((i) => (i + paso + total) % total);
    }
  }

  // En el mapa las flechas son del mapa (lo mueven).
  protected teclado(evento: KeyboardEvent): void {
    if (this.mapa() || (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight')) {
      return;
    }
    evento.preventDefault();
    this.mover(evento.key === 'ArrowRight' ? 1 : -1);
  }

  protected cancelar(evento: Event): void {
    evento.preventDefault();
    this.cerrar.emit();
  }

  protected cerrarConSalida(): void {
    if (this.cerrando()) {
      return;
    }
    this.cerrando.set(true);
    this.espera = setTimeout(() => this.cerrar.emit(), SALIDA_MS);
  }

  // Tocar el fondo cierra. La foto ocupa todo el marco sin deformarse, así que lo que sobra a los costados también es fondo.
  protected clic(evento: MouseEvent): void {
    const destino = evento.target as HTMLElement;
    if (destino instanceof HTMLImageElement) {
      const r = destino.getBoundingClientRect();
      const escala = Math.min(r.width / destino.naturalWidth, r.height / destino.naturalHeight);
      const fuera = (centro: number, punto: number, lado: number) => Math.abs(punto - centro) > (lado * escala) / 2;
      if (fuera(r.left + r.width / 2, evento.clientX, destino.naturalWidth) || fuera(r.top + r.height / 2, evento.clientY, destino.naturalHeight)) {
        this.cerrarConSalida();
      }
    } else if (destino.hasAttribute('data-fondo')) {
      this.cerrarConSalida();
    }
  }

  ngOnDestroy(): void {
    const d = this.dialogo().nativeElement;
    if (typeof d.close === 'function' && d.open) {
      d.close();
    }
    this.desde()?.focus({ preventScroll: true });
  }
}
