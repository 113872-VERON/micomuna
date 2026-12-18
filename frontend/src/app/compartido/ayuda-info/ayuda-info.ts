import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, OnDestroy, inject, input, signal, viewChild } from '@angular/core';

let contador = 0;

const DEMORA_AL_PASAR_EL_MOUSE_MS = 300;

// Ícono "i" al lado de un título que explica algo en un globito. Se abre al pasar el mouse (con una pequeña demora),
// al enfocar con el teclado y al tocarlo (para el celular). Se cierra con Escape, con un toque afuera o al sacar el
// mouse. El globito queda siempre en el DOM y el botón lo referencia con aria-describedby: los lectores de pantalla
// lo leen aunque esté cerrado. Va con posición fija para que ninguna tarjeta lo recorte, y si no entra a la derecha
// se abre hacia la izquierda.
@Component({
  selector: 'app-ayuda-info',
  templateUrl: './ayuda-info.html',
  styleUrl: './ayuda-info.scss',
  host: {
    '(pointerenter)': 'alEntrarElPuntero($event)',
    '(pointerleave)': 'alSalirElPuntero($event)',
  },
})
export class AyudaInfo implements OnDestroy {
  // De qué trata la ayuda: arma el nombre accesible "Más información sobre <tema>".
  readonly tema = input.required<string>();
  readonly texto = input.required<string>();

  protected readonly idGlobito = `ayuda-info-${++contador}`;
  protected readonly abierta = signal(false);
  protected readonly haciaLaIzquierda = signal(false);

  private readonly doc = inject(DOCUMENT);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly globito = viewChild.required<ElementRef<HTMLElement>>('globito');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private porToque = false;

  private readonly alTeclear = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      this.cerrar();
    }
  };
  private readonly alTocarAfuera = (e: Event) => {
    if (!this.host.contains(e.target as Node)) {
      this.cerrar();
    }
  };
  private readonly alMoverPagina = () => this.cerrar();

  protected alEntrarElPuntero(e: PointerEvent): void {
    if (e.pointerType !== 'mouse' || this.abierta()) {
      return;
    }
    this.cancelarDemora();
    this.temporizador = setTimeout(() => this.abrir(), DEMORA_AL_PASAR_EL_MOUSE_MS);
  }

  protected alSalirElPuntero(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') {
      return;
    }
    this.cancelarDemora();
    // Si se abrió con un toque o con el teclado, no se cierra por mover el mouse.
    if (!this.porToque && !this.boton().nativeElement.matches(':focus-visible')) {
      this.cerrar();
    }
  }

  protected alEnfocar(): void {
    // Solo con el teclado: un toque también enfoca el botón, pero eso lo maneja el clic.
    if (this.boton().nativeElement.matches(':focus-visible')) {
      this.abrir();
    }
  }

  protected alDesenfocar(): void {
    this.cerrar();
  }

  protected alHacerClic(): void {
    this.cancelarDemora();
    if (this.abierta() && this.porToque) {
      this.cerrar();
      return;
    }
    this.abrir();
    this.porToque = true;
  }

  ngOnDestroy(): void {
    this.cancelarDemora();
    this.escuchar(false);
  }

  private abrir(): void {
    this.cancelarDemora();
    if (this.abierta()) {
      return;
    }
    this.porToque = false;
    this.ubicar();
    this.abierta.set(true);
    this.escuchar(true);
  }

  private cerrar(): void {
    this.cancelarDemora();
    this.porToque = false;
    if (this.abierta()) {
      this.abierta.set(false);
    }
    this.escuchar(false);
  }

  // Posición fija junto al ícono. Va abajo; a la derecha si entra, si no, alineado hacia la izquierda.
  private ubicar(): void {
    const ventana = this.doc.defaultView;
    const g = this.globito().nativeElement;
    if (!ventana) {
      return;
    }
    const caja = this.boton().nativeElement.getBoundingClientRect();
    const ancho = g.offsetWidth;
    const izquierda = caja.left + ancho > ventana.innerWidth - 8;
    const x = izquierda ? caja.right - ancho : caja.left;
    this.haciaLaIzquierda.set(izquierda);
    g.style.left = `${Math.max(8, x)}px`;
    g.style.top = `${caja.bottom + 6}px`;
  }

  private escuchar(activo: boolean): void {
    const ventana = this.doc.defaultView;
    if (activo) {
      this.doc.addEventListener('keydown', this.alTeclear);
      this.doc.addEventListener('pointerdown', this.alTocarAfuera);
      ventana?.addEventListener('scroll', this.alMoverPagina, { passive: true });
    } else {
      this.doc.removeEventListener('keydown', this.alTeclear);
      this.doc.removeEventListener('pointerdown', this.alTocarAfuera);
      ventana?.removeEventListener('scroll', this.alMoverPagina);
    }
  }

  private cancelarDemora(): void {
    if (this.temporizador !== null) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
  }
}
