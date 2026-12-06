import { Component, input } from '@angular/core';

// Logo de MiComuna (monograma M): la M dibujada como calles con línea punteada y un pin en el cruce del medio.
// La M toma el color del texto (currentColor). Con --logo-fondo se fija el color del fondo donde va
// (se usa para la línea punteada y el borde del pin) y con --logo-pin, el color del pin.
// Es decorativo: el texto "MiComuna" va siempre al lado.
@Component({
  selector: 'app-logo-micomuna',
  template: `
    <svg [attr.width]="tamano()" [attr.height]="tamano()" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M11 56 V12 L32 36 L53 12 V56" stroke="currentColor" stroke-width="9" />
        <path d="M11 56 V12 L32 36 L53 12 V56" stroke="var(--logo-fondo, #fff)" stroke-width="1.6" stroke-dasharray="3 3.5" />
      </g>
      <g transform="translate(32 33) scale(.9)">
        <path
          d="M0 0 C-2.5 -6 -9 -10 -9 -17 A9 9 0 1 1 9 -17 C9 -10 2.5 -6 0 0Z"
          fill="var(--logo-pin, currentColor)"
          stroke="var(--logo-fondo, #fff)"
          stroke-width="2.4"
        />
        <circle cy="-17" r="3.6" fill="var(--logo-fondo, #fff)" />
      </g>
    </svg>
  `,
  styles: `
    :host { display: inline-flex; flex: none; line-height: 0; }
    svg { display: block; }
  `,
})
export class LogoMicomuna {
  // Lado del logo en píxeles.
  readonly tamano = input(24);
}
