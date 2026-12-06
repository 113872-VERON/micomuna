import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LogoMicomuna } from './logo-micomuna';

describe('LogoMicomuna', () => {
  let f: ComponentFixture<LogoMicomuna>;

  beforeEach(() => {
    f = TestBed.createComponent(LogoMicomuna);
    f.detectChanges();
  });

  it('dibuja el logo como decoración, sin que lo lea el lector de pantalla', () => {
    const svg = (f.nativeElement as HTMLElement).querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 64 64');
  });

  it('usa 24 px por defecto y respeta el tamaño pedido', () => {
    const svg = () => (f.nativeElement as HTMLElement).querySelector('svg')!;
    expect(svg().getAttribute('width')).toBe('24');
    f.componentRef.setInput('tamano', 40);
    f.detectChanges();
    expect(svg().getAttribute('width')).toBe('40');
    expect(svg().getAttribute('height')).toBe('40');
  });
});
