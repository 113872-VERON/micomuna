import { Component, input } from '@angular/core';
import { ValorPrioridad } from '../../reclamos/prioridad';

// El dibujo de cada prioridad. Es decorativo: siempre va junto a la palabra.
@Component({
  selector: 'app-icono-prioridad',
  template: `
    <svg [attr.width]="tamano()" [attr.height]="tamano()" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      @switch (valor()) {
        @case ('ALTA') { <path d="M6 11l6-6 6 6" /><path d="M6 19l6-6 6 6" /> }
        @case ('MEDIA') { <path d="M5 9h14" /><path d="M5 15h14" /> }
        @case ('BAJA') { <path d="M6 5l6 6 6-6" /><path d="M6 13l6 6 6-6" /> }
        @default { <path d="M7 12h10" /> }
      }
    </svg>
  `,
  styles: `:host { display: inline-flex; flex: none; }`,
})
export class IconoPrioridad {
  readonly valor = input<ValorPrioridad | null>(null);
  readonly tamano = input(18);
}
