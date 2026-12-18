import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AvisosPanelService, textoSinUbicar } from './avisos-panel.service';

describe('AvisosPanelService', () => {
  let servicio: AvisosPanelService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(AvisosPanelService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function cargar(sinAsignar: number, sinUbicar: number): void {
    servicio.cargar();
    http.expectOne((p) => p.url === '/api/panel/reclamos/resumen').flush({ porEstado: {}, total: sinAsignar, sinAsignar, sinAsignarMasAntiguo: null });
    http.expectOne((p) => p.url === '/api/panel/reclamos/mapa').flush({ puntos: [], recortado: false, sinUbicar });
  }

  it('pideElResumenYElMapaSinFiltrosYArmaLosAvisosConCantidadMayorACero', () => {
    cargar(2, 1);
    const pedido = servicio.pendientes();
    expect(pedido.map((a) => a.clave)).toEqual(['sinAsignar', 'sinUbicar']);
    expect(pedido[0].texto).toBe('2 reclamos esperan que los asignes.');
    expect(pedido[0].params).toEqual({ estado: 'RECIBIDO', vista: 'lista' });
    expect(pedido[1].texto).toBe('1 reclamo sin ubicar no aparece en el mapa');
    expect(pedido[1].params).toEqual({ ubicacionAConfirmar: 'true', vista: 'lista' });
  });

  it('sinCantidadNoHayAvisos', () => {
    cargar(0, 0);
    expect(servicio.pendientes()).toEqual([]);
  });

  it('unAvisoVistoSeVaYReapareceSiCambiaLaCantidad', () => {
    cargar(2, 0);
    servicio.marcarVisto(servicio.pendientes()[0]);
    expect(servicio.pendientes()).toEqual([]);

    cargar(2, 0);
    expect(servicio.pendientes()).toEqual([]);

    cargar(3, 0);
    expect(servicio.pendientes().length).toBe(1);
  });

  it('limpiarBorraTodo', () => {
    cargar(2, 2);
    servicio.limpiar();
    expect(servicio.pendientes()).toEqual([]);
  });

  it('cadaAvisoTieneTituloYDetalle', () => {
    cargar(2, 1);
    const [a, u] = servicio.pendientes();
    expect([a.titulo, a.detalle]).toEqual(['2 reclamos sin asignar', 'Esperan que los asignes']);
    expect([u.titulo, u.detalle]).toEqual(['1 reclamo sin ubicar', 'No aparece en el mapa']);
  });

  it('marcarTodosVistosVaciaLosPendientes', () => {
    cargar(2, 3);
    servicio.marcarTodosVistos();
    expect(servicio.pendientes()).toEqual([]);
  });

  it('textoSinUbicarEnSingularYPlural', () => {
    expect(textoSinUbicar(1)).toBe('1 reclamo sin ubicar no aparece en el mapa');
    expect(textoSinUbicar(5)).toBe('5 reclamos sin ubicar no aparecen en el mapa');
  });
});
