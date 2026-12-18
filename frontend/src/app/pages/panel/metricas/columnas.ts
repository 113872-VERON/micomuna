import { Component, computed, input } from '@angular/core';
import { anchoDeBarra } from '../../../reclamos/metricas-formato';

export interface ColumnaGrafico {
  // Nombre completo (tabla y mouse) y rótulo corto del eje.
  nombre: string;
  eje: string;
  valor: number;
  tip: string;
}

// Con más columnas que esto los números sobre las barras y todos los rótulos del eje no entran.
const MAX_ROTULOS = 12;
const MAX_EJES = 8;

// Gráfico de columnas de una sola serie. Las columnas son decorativas (aria-hidden) y una tabla para lectores de
// pantalla trae los mismos datos.
@Component({
  selector: 'app-columnas',
  styleUrl: './columnas.scss',
  template: `
    <div class="cols" [class.denso]="denso()" aria-hidden="true">
      @for (c of columnas(); track c.nombre; let i = $index) {
        <div class="col" [attr.data-tip]="c.tip">
          <span class="v">{{ c.valor }}</span>
          <div class="b" [style.height.%]="alto(c.valor)" [style.animation-delay.ms]="i * 40"></div>
        </div>
      }
    </div>
    <div class="ejes" [class.denso]="denso()" aria-hidden="true">
      @for (c of columnas(); track c.nombre; let i = $index) {
        <span>{{ i % paso() === 0 ? c.eje : '' }}</span>
      }
    </div>
    <table class="solo-lectores">
      <caption>{{ titulo() }}</caption>
      <thead><tr><th scope="col">{{ columnaNombre() }}</th><th scope="col">{{ columnaValor() }}</th></tr></thead>
      <tbody>
        @for (c of columnas(); track c.nombre) {
          <tr><th scope="row">{{ c.nombre }}</th><td>{{ c.valor }}</td></tr>
        }
      </tbody>
    </table>
  `,
})
export class Columnas {
  readonly columnas = input.required<ColumnaGrafico[]>();
  readonly titulo = input.required<string>();
  readonly columnaNombre = input('Nombre');
  readonly columnaValor = input('Cantidad');

  protected readonly maximo = computed(() => Math.max(0, ...this.columnas().map((c) => c.valor)));
  protected readonly denso = computed(() => this.columnas().length > MAX_ROTULOS);
  // De cuántas en cuántas columnas se escribe el rótulo del eje.
  protected readonly paso = computed(() => Math.max(1, Math.ceil(this.columnas().length / MAX_EJES)));
  protected readonly alto = (valor: number) => anchoDeBarra(valor, this.maximo()) * 0.82;
}
