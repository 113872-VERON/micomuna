import { TestBed } from '@angular/core/testing';
import { EtiquetaUbicacion } from './etiqueta-ubicacion';

describe('EtiquetaUbicacion', () => {
  it('dice la palabraYElDibujoNoEsParaElLectorDePantalla', () => {
    const f = TestBed.createComponent(EtiquetaUbicacion);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;

    expect(el.textContent?.trim()).toBe('Ubicación a confirmar');
    expect(el.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });
});
