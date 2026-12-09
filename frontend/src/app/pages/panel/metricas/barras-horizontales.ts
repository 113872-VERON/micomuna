import { Component, computed, input } from '@angular/core';
import { anchoDeBarra } from '../../../reclamos/metricas-formato';

export interface FilaBarra {
  nombre: string;
  // null = sin dato (no se dibuja barra y el texto lo dice).
  valor: number | null;
  texto: string;
  // Lo que se ve al pasar el mouse.
  tip: string;
}

// Barras horizontales de una sola serie. Las barras son decorativas (aria-hidden) y una tabla para lectores de pantalla
// trae los mismos datos.
@Component({
  selector: 'app-barras-horizontales',
  styleUrl: './barras-horizontales.scss',
  template: `
    <ul class="barras" aria-hidden="true">
      @for (f of filas(); track f.nombre; let i = $index) {
        <li [attr.data-tip]="f.tip">
          <span class="nombre">{{ f.nombre }}</span>
          <span class="pista">
            @if (f.valor !== null) {
              <span class="val" [style.width.%]="ancho(f.valor)" [style.animation-delay.ms]="i * 40"></span>
            }
          </span>
          <span class="n">{{ f.texto }}</span>
        </li>
      }
    </ul>
    <table class="solo-lectores">
      <caption>{{ titulo() }}</caption>
      <thead><tr><th scope="col">{{ columnaNombre() }}</th><th scope="col">{{ columnaValor() }}</th></tr></thead>
      <tbody>
        @for (f of filas(); track f.nombre) {
          <tr><th scope="row">{{ f.nombre }}</th><td>{{ f.texto }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class BarrasHorizontales {
  readonly filas = input.required<FilaBarra[]>();
  readonly titulo = input.required<string>();
  readonly columnaNombre = input('Nombre');
  readonly columnaValor = input('Cantidad');

  protected readonly maximo = computed(() => Math.max(0, ...this.filas().map((f) => f.valor ?? 0)));
  protected readonly ancho = (valor: number) => anchoDeBarra(valor, this.maximo());
}
