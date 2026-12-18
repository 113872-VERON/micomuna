import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

let siguiente = 0;

// Texto largo de usuarios (notas, descripciones) cortado a unos renglones, con "Ver más" / "Ver menos".
// El corte se decide por cantidad de caracteres y de saltos de línea (no se mide el alto): así no depende del ancho
// de la columna ni de la tipografía, y los textos cortos quedan sin botón. Siempre texto plano.
@Component({
  selector: 'app-texto-recortable',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="t" [id]="id" [class.recortado]="recortado()" [class.abierto]="abierto()" [style.--lineas]="lineas()">{{ texto() }}</span>
    @if (esLargo()) {
      <button type="button" class="mas" [attr.aria-expanded]="abierto()" [attr.aria-controls]="id" (click)="abierto.set(!abierto())">
        {{ abierto() ? 'Ver menos' : 'Ver más' }}
      </button>
    }
  `,
  styleUrl: './texto-recortable.scss',
})
export class TextoRecortable {
  readonly texto = input.required<string>();
  readonly lineas = input(3);
  // Desde cuántos caracteres se considera que no entra en `lineas` renglones.
  readonly umbral = input(150);

  protected readonly id = `texto-recortable-${++siguiente}`;
  protected readonly abierto = signal(false);
  protected readonly esLargo = computed(() => {
    const t = this.texto();
    return t.length > this.umbral() || t.split('\n').length > this.lineas();
  });
  protected readonly recortado = computed(() => this.esLargo() && !this.abierto());
}
