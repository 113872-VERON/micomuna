import { Component } from '@angular/core';

// "Ubicación a confirmar" (MC-75): el reclamo llegó sin punto en el mapa. La palabra siempre va escrita;
// el color ámbar y el dibujo solo acompañan. Contraste: texto #3d2a00 sobre #fff4d6.
@Component({
  selector: 'app-etiqueta-ubicacion',
  template: `
    <span class="etiqueta">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" /><path d="M12 7.5v3.5M12 13.5v.5" /></svg>
      Ubicación a confirmar
    </span>
  `,
  styles: `
    :host { display: inline-flex; width: fit-content; max-width: 100%; }
    .etiqueta { display: inline-flex; align-items: center; gap: 6px; padding: 3px 12px 3px 8px; border-radius: 999px; border: 2px solid #e0a81b; background: #fff4d6; color: #3d2a00; font-size: 15px; font-weight: 700; line-height: 1.3; white-space: nowrap; }
    svg { flex: none; }
  `,
})
export class EtiquetaUbicacion {}
