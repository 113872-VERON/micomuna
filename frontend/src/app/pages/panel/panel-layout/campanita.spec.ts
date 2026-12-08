import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AvisoPanel, AvisosPanelService } from '../../../panel/avisos-panel.service';
import { Campanita } from './campanita';

const SIN_ASIGNAR: AvisoPanel = { clave: 'sinAsignar', texto: '2 reclamos esperan que los asignes.', titulo: '2 reclamos sin asignar', detalle: 'El más antiguo es de hace 19 días', cantidad: 2, params: { estado: 'RECIBIDO', vista: 'lista' } };
const SIN_UBICAR: AvisoPanel = { clave: 'sinUbicar', texto: '1 reclamo sin ubicar no aparece en el mapa', titulo: '1 reclamo sin ubicar', detalle: 'No aparece en el mapa', cantidad: 1, params: { ubicacionAConfirmar: 'true', vista: 'lista' } };

describe('Campanita', () => {
  const pendientes = signal<AvisoPanel[]>([]);
  const marcarVisto = vi.fn((a: AvisoPanel) => pendientes.update((l) => l.filter((x) => x.clave !== a.clave)));
  const marcarTodosVistos = vi.fn(() => pendientes.set([]));
  let router: Router;

  beforeEach(() => {
    pendientes.set([SIN_ASIGNAR, SIN_UBICAR]);
    marcarVisto.mockClear();
    marcarTodosVistos.mockClear();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AvisosPanelService, useValue: { pendientes, marcarVisto, marcarTodosVistos } }],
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
    expect(Array.from(el(f).querySelectorAll('li a')).map((a) => a.querySelector('.aviso-titulo')?.textContent?.trim())).toEqual([SIN_ASIGNAR.titulo, SIN_UBICAR.titulo]);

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

  it('cadaAvisoTieneIconoTituloDetalleYFlecha', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    const filas = Array.from(el(f).querySelectorAll('li a.aviso'));
    expect(filas.map((a) => a.querySelector('.aviso-detalle')?.textContent?.trim())).toEqual(['El más antiguo es de hace 19 días', 'No aparece en el mapa']);
    expect(filas.map((a) => a.querySelector('.icono-aviso .material-symbols-outlined')?.textContent?.trim())).toEqual(['inbox', 'pin_drop']);
    expect(filas[0].querySelector('.icono-aviso')?.classList.contains('ambar')).toBe(true);
    expect(filas[1].querySelector('.icono-aviso')?.classList.contains('ambar')).toBe(false);
    expect(filas.every((a) => a.querySelector('.flecha')?.textContent?.trim() === 'chevron_right')).toBe(true);
    expect(el(f).querySelector('#avisos-panel h2')?.textContent?.trim()).toBe('Notificaciones');
  });

  it('marcarTodoComoVistoSoloAparecePendientesYVaciaLaLista', () => {
    const f = crear();
    boton(f).click();
    f.detectChanges();
    const marcar = Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Marcar todo como visto') as HTMLButtonElement;
    expect(marcar).toBeDefined();
    marcar.click();
    f.detectChanges();

    expect(marcarTodosVistos).toHaveBeenCalledTimes(1);
    expect(el(f).querySelector('.insignia')).toBeNull();
    expect(el(f).textContent).toContain('No tenés avisos nuevos');
    expect(Array.from(el(f).querySelectorAll('button')).some((b) => b.textContent?.includes('Marcar todo'))).toBe(false);
  });

  it('sinAvisosMuestraElEstadoVacioConIconoYSinBotonDeMarcar', () => {
    pendientes.set([]);
    const f = crear();
    boton(f).click();
    f.detectChanges();
    const vacio = el(f).querySelector('.vacio') as HTMLElement;
    expect(vacio.textContent).toContain('No tenés avisos nuevos');
    expect(vacio.querySelector('.material-symbols-outlined')).not.toBeNull();
    expect(el(f).querySelector('.marcar')).toBeNull();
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
