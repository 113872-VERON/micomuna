import { Component, computed, input } from '@angular/core';
import { COLOR_ESTADO } from '../../reclamos/estilo-estados';
import { EstadoReclamo } from '../../reclamos/modelos';
import { nombreDeEstado } from '../../reclamos/seguimiento';
import { IconoEstado } from './icono-estado';

// El estado de un reclamo en una pastilla: ícono, palabra y color (guía de diseño, sección 6).
// La palabra siempre va escrita; el color y el dibujo solo acompañan.
@Component({
  selector: 'app-chip-estado',
  imports: [IconoEstado],
  template: `
    <span class="chip" [style.background]="colores().fondo" [style.color]="colores().texto" [attr.data-estado]="estado()">
      <app-icono-estado [estado]="estado()" />
      {{ nombre() }}
    </span>
  `,
  styles: `
    :host { display: inline-flex; }
    .chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 12px 3px 8px; border-radius: 999px; font-size: 15px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
  `,
})
export class ChipEstado {
  readonly estado = input.required<EstadoReclamo>();
  protected readonly nombre = computed(() => nombreDeEstado(this.estado()));
  protected readonly colores = computed(() => COLOR_ESTADO[this.estado()]);
}
