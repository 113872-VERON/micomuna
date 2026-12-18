import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AyudaInfo } from './ayuda-info';

@Component({
  imports: [AyudaInfo],
  template: `<h2>Título</h2><app-ayuda-info tema="la prioridad" texto="Texto de ayuda." /><button id="afuera" type="button">Afuera</button>`,
})
class Anfitrion {}

describe('AyudaInfo', () => {
  let f: ComponentFixture<Anfitrion>;
  const el = () => f.nativeElement as HTMLElement;
  const boton = () => el().querySelector<HTMLButtonElement>('app-ayuda-info button')!;
  const globito = () => el().querySelector<HTMLElement>('[role="tooltip"]')!;
  const abierto = () => globito().classList.contains('abierto');

  beforeEach(() => {
    f = TestBed.createComponent(Anfitrion);
    f.detectChanges();
  });

  it('tieneNombreAccesibleYDescribeConElTexto', () => {
    expect(boton().getAttribute('aria-label')).toBe('Más información sobre la prioridad');
    expect(boton().getAttribute('aria-describedby')).toBe(globito().id);
    expect(globito().textContent).toBe('Texto de ayuda.');
    expect(boton().getAttribute('aria-expanded')).toBe('false');
    expect(abierto()).toBe(false);
  });

  it('abreAlTocarloYCierraConOtroToque', () => {
    boton().click();
    f.detectChanges();
    expect(abierto()).toBe(true);
    expect(boton().getAttribute('aria-expanded')).toBe('true');

    boton().click();
    f.detectChanges();
    expect(abierto()).toBe(false);
  });

  it('abreAlEnfocarConElTecladoYCierraAlSalir', () => {
    simularFocoDeTeclado(boton());
    boton().dispatchEvent(new FocusEvent('focus'));
    f.detectChanges();
    expect(abierto()).toBe(true);

    boton().dispatchEvent(new FocusEvent('blur'));
    f.detectChanges();
    expect(abierto()).toBe(false);
  });

  it('cierraConEscape', () => {
    boton().click();
    f.detectChanges();
    expect(abierto()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(abierto()).toBe(false);
  });

  it('cierraConUnToqueAfuera', () => {
    boton().click();
    f.detectChanges();

    el().querySelector<HTMLElement>('#afuera')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    f.detectChanges();
    expect(abierto()).toBe(false);
  });

  it('conElMouseAbreConDemoraYCierraAlSalir', () => {
    vi.useFakeTimers();
    try {
      const host = el().querySelector('app-ayuda-info')!;
      host.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      vi.advanceTimersByTime(200);
      f.detectChanges();
      expect(abierto()).toBe(false);

      vi.advanceTimersByTime(150);
      f.detectChanges();
      expect(abierto()).toBe(true);

      host.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      f.detectChanges();
      expect(abierto()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

// El foco por código no siempre cuenta como "visible por teclado": se simula.
function simularFocoDeTeclado(b: HTMLButtonElement): void {
  const original = b.matches.bind(b) as (s: string) => boolean;
  (b as { matches: unknown }).matches = (s: string) => (s === ':focus-visible' ? true : original(s));
}
