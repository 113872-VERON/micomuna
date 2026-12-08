import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AvisoPanel, AvisosPanelService } from '../../../panel/avisos-panel.service';
import { Campanita } from './campanita';

const SIN_ASIGNAR: AvisoPanel = { clave: 'sinAsignar', texto: '2 reclamos esperan que los asignes.', cantidad: 2, params: { estado: 'RECIBIDO', vista: 'lista' } };
const SIN_UBICAR: AvisoPanel = { clave: 'sinUbicar', texto: '1 reclamo sin ubicar no aparece en el mapa', cantidad: 1, params: { ubicacionAConfirmar: 'true', vista: 'lista' } };

describe('Campanita', () => {
  const pendientes = signal<AvisoPanel[]>([]);
  const marcarVisto = vi.fn((a: AvisoPanel) => pendientes.update((l) => l.filter((x) => x.clave !== a.clave)));
  let router: Router;

  beforeEach(() => {
    pendientes.set([SIN_ASIGNAR, SIN_UBICAR]);
    marcarVisto.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AvisosPanelService, useValue: { pendientes, marcarVisto } }],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  function crear(): ComponentFixture<Campanita> {
    const f = TestBed.createComponent(Campanita);
    f.componentRef.setInput('slug', 'villa-demo');
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const boton = (f: ComponentFixture<unknown>) => el(f).querySelector('.campana') as HTMLButtonElement;

  it('muestraLaInsigniaConLaCantidadYElNombreAccesible', () => {
    const f = crear();
    expect(el(f).querySelector('.insignia')?.textContent?.trim()).toBe('2');
    expect(boton(f).getAttribute('aria-label')).toBe('Notificaciones, 2 nuevas');
    expect(boton(f).getAttribute('aria-expanded')).toBe('false');
  });

  it('sinAvisosNoHayInsignia', () => {
    pendientes.set([]);
    const f = crear();
    expect(el(f).querySelector('.insignia')).toBeNull();
    expect(boton(f).getAttribute('aria-label')).toBe('Notificaciones, ninguna nueva');
  });

  it('alTocarlaAbreLaListaYConEscapeSeCierraYElFocoVuelveALaCampana', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    expect(boton(f).getAttribute('aria-expanded')).toBe('true');
    expect(Array.from(el(f).querySelectorAll('li a')).map((a) => a.textContent?.trim())).toEqual([SIN_ASIGNAR.texto, SIN_UBICAR.texto]);

    el(f).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(el(f).querySelector('#avisos-panel')).toBeNull();
    expect(boton(f).getAttribute('aria-expanded')).toBe('false');
  });

  it('cadaAvisoLlevaALaListaConSuFiltro', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    const enlaces = Array.from(el(f).querySelectorAll('li a')).map((a) => a.getAttribute('href'));
    expect(enlaces[0]).toBe('/villa-demo/panel/reclamos?estado=RECIBIDO&vista=lista');
    expect(enlaces[1]).toBe('/villa-demo/panel/reclamos?ubicacionAConfirmar=true&vista=lista');
  });

  it('alTocarUnAvisoSeMarcaComoVistoSeCierraYBajaElNumero', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    (el(f).querySelector('li a') as HTMLElement).click();
    f.detectChanges();

    expect(marcarVisto).toHaveBeenCalledWith(SIN_ASIGNAR);
    expect(el(f).querySelector('#avisos-panel')).toBeNull();
    expect(el(f).querySelector('.insignia')?.textContent?.trim()).toBe('1');
  });

  it('unClicAfueraLaCierra', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    document.body.click();
    f.detectChanges();
    expect(el(f).querySelector('#avisos-panel')).toBeNull();
  });
});
