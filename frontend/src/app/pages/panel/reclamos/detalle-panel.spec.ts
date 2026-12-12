import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { ComunaDto } from '../../../auth/modelos';
import { MapaUbicacion, VistaMapa } from '../../../mapas/mapa-ubicacion/mapa-ubicacion';
import { Coordenadas } from '../../../reclamos/modelos';
import { ReclamoPanelDetalleDto } from '../../../reclamos/modelos-panel';
import { VisorAmpliado } from '../../../compartido/visor-ampliado/visor-ampliado';
import { DetallePanel } from './detalle-panel';

// Leaflet no se monta en las pruebas: este mapa falso tiene las mismas entradas y salidas.
@Component({ selector: 'app-mapa-ubicacion', template: '<div class="mapa-falso"></div>' })
class MapaFalso {
  readonly vista = input.required<VistaMapa>();
  readonly limite = input<unknown>(null);
  readonly interactivo = input(true);
  readonly anclado = input(false);
  readonly altura = input('300px');
  readonly etiqueta = input('Mapa');
  readonly falla = output<void>();
  // Lo que el mapa "ve" en el centro (lo usa «Guardar ubicación»).
  centro: Coordenadas | null = { latitud: -31.121, longitud: -64.301 };
  centroActual() {
    return this.centro;
  }
}

const COMUNA: ComunaDto = { nombre: 'Salsipuedes', provincia: 'Córdoba', departamento: 'Colón', slug: 'salsipuedes-cordoba', tieneLogo: false, color: 'OCRE' };

const reclamo = (extra: Partial<ReclamoPanelDetalleDto> = {}): ReclamoPanelDetalleDto => ({
  numero: 42,
  tipo: 'BACHE',
  tipoNombre: 'Bache o calle rota',
  estado: 'ASIGNADO',
  descripcion: 'Hay un pozo grande frente a la panadería.',
  referencia: 'Frente a la panadería',
  direccion: 'San Martín 450',
  latitud: -31.12,
  longitud: -64.3,
  creadoEn: '2026-11-03T09:12:00',
  vecinoNombre: 'Ana López',
  agente: { id: 4, nombre: 'Marcos Díaz' },
  fotos: [],
  historial: [
    { estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null },
    { estadoAnterior: 'RECIBIDO', estado: 'ASIGNADO', fecha: '2026-11-04T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'Urgente' },
  ],
  descarte: null,
  trabajoRealizado: null,
  duplicados: [],
  sugerenciaIa: { estado: 'SIN_ANALIZAR', coincide: false },
  posiblesDuplicados: { candidatos: [] },
  ...extra,
});

const AGENTES = [{ id: 4, nombre: 'Marcos Díaz', enCurso: 3 }, { id: 9, nombre: 'Lucía Paz', enCurso: 0 }];

describe('DetallePanel', () => {
  let http: HttpTestingController;
  let liberadas: string[];

  beforeEach(() => {
    localStorage.clear();
    liberadas = [];
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:foto-${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => void liberadas.push(u));
    TestBed.overrideComponent(DetallePanel, { remove: { imports: [MapaUbicacion] }, add: { imports: [MapaFalso] } });
    TestBed.overrideComponent(VisorAmpliado, { remove: { imports: [MapaUbicacion] }, add: { imports: [MapaFalso] } });
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).guardarSesion({
      token: 'tk',
      usuario: { id: 1, nombre: 'Marta Gil', correo: 'marta@correo.com', rol: 'ADMINISTRATIVO', comunaSlug: 'salsipuedes-cordoba' },
    });
  });

  afterEach(() => http.verify());

  // Al abrir pide los agentes (para la ventana de cambiar estado) y el reclamo.
  // Un reclamo sin punto pide el límite de la comuna para abrir el mapa donde corresponde.
  let limiteComuna: object | null = null;
  const URL_LIMITE = '/api/mi-comuna/limite';
  function responderLimite(f: ComponentFixture<unknown>) {
    for (const pedido of http.match(URL_LIMITE)) {
      if (limiteComuna === null) {
        pedido.flush(null, { status: 204, statusText: 'No Content' });
      } else {
        pedido.flush(limiteComuna);
      }
    }
    f.detectChanges();
  }

  function crear(numero = '42', datos: ReclamoPanelDetalleDto | 'no-existe' | 'falla' = reclamo(), agentes: unknown[] | 'falla' = AGENTES): ComponentFixture<DetallePanel> {
    const f = TestBed.createComponent(DetallePanel);
    f.componentRef.setInput('slug', 'salsipuedes-cordoba');
    f.componentRef.setInput('comuna', COMUNA);
    f.componentRef.setInput('numero', numero);
    f.detectChanges();
    const pedidoAgentes = http.expectOne('/api/panel/agentes');
    if (agentes === 'falla') {
      pedidoAgentes.flush(null, { status: 500, statusText: 'Error' });
    } else {
      pedidoAgentes.flush(agentes);
    }
    if (/^\d+$/.test(numero) && Number(numero) > 0) {
      const pedido = http.expectOne(`/api/panel/reclamos/${numero}`);
      if (datos === 'no-existe') {
        pedido.flush({ codigo: 'NO_ENCONTRADO' }, { status: 404, statusText: 'No encontrado' });
      } else if (datos === 'falla') {
        pedido.flush(null, { status: 500, statusText: 'Error' });
      } else {
        pedido.flush(datos);
      }
    }
    f.detectChanges();
    responderLimite(f);
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const texto = (f: ComponentFixture<unknown>) => el(f).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const seccion = (f: ComponentFixture<unknown>, titulo: string) =>
    // El título del historial lleva además el ícono de la flecha (oculto para los lectores de pantalla).
    Array.from(el(f).querySelectorAll('section')).find((s) => s.querySelector('h2')?.textContent?.replace('arrow_downward', '').trim() === titulo);
  const boton = (f: ComponentFixture<unknown>, nombre: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.trim() === nombre) as HTMLButtonElement;
  const fotos = () => http.match((p) => p.url.includes('/fotos/'));

  it('muestraLoQueReportoElVecinoYQuienLoHizo', () => {
    const f = crear();

    expect(el(f).querySelector('h1')?.textContent).toContain('Reclamo N° 42');
    expect(texto(f)).toContain('Bache o calle rota');
    expect(texto(f)).toContain('Hay un pozo grande frente a la panadería.');
    expect(texto(f)).toContain('Frente a la panadería');
    expect(texto(f)).toContain('San Martín 450');
    // Quién lo envió y cuándo ya está en el historial: no se repite arriba.
    expect(texto(f)).not.toContain('Reportado por');
    expect(texto(f)).toContain('Agente Marcos Díaz');
    expect(el(f).querySelector('.dato .rotulo')?.textContent).not.toContain('Fecha');
  });

  it('sinAgenteDiceSinAsignar', () => {
    const f = crear('42', reclamo({ agente: null }));

    expect(texto(f)).toContain('Agente Sin asignar');
  });

  it('elHistorialLlevaEstadoFechaYHoraQuienYObservacion', () => {
    const f = crear();

    const filas = Array.from(seccion(f, 'Historial')?.querySelectorAll('li') ?? []).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());
    expect(filas).toEqual([
      'Asignado 4/11/2026 10:30 Lo cambió Marta Gil Observación (interna) Urgente',
      'Recibido 3/11/2026 9:12 Lo envió Ana López',
    ]);
  });

  it('unCambioDelSistemaDiceElSistema', () => {
    const f = crear('42', reclamo({ historial: [{ estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: null, observacion: null }] }));

    expect(texto(f)).toContain('Lo envió el sistema');
  });

  it('elHistorialMuestraLaObservacionDeLosDescartesComoTextoPlano', () => {
    const f = crear('42', reclamo({
      historial: [
        { estadoAnterior: 'RECIBIDO', estado: 'DESCARTADO', fecha: '2026-11-04T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'Duplicado del N° 1' },
        { estadoAnterior: 'RECIBIDO', estado: 'DESCARTADO', fecha: '2026-11-05T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'No se puede atender: <b>está en un terreno privado</b>' },
      ],
    }));

    const obs = Array.from((f.nativeElement as HTMLElement).querySelectorAll('.h-obs')).map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
    expect(obs).toEqual(['Motivo del descarte (interno) No se puede atender: <b>está en un terreno privado</b>', 'Motivo del descarte (interno) Duplicado del N° 1']);
    expect((f.nativeElement as HTMLElement).querySelector('.h-obs b')).toBeNull();
  });

  it('laFotoPrincipalSeBajaPorElPanelConElTokenYSeMuestraGrande', () => {
    const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }, { id: 102, origen: 'VECINO', orden: 2 }] }));

    const pedidos = fotos();
    expect(pedidos.map((p) => p.request.url).sort()).toEqual(['/api/panel/reclamos/42/fotos/101', '/api/panel/reclamos/42/fotos/102']);
    expect(pedidos.every((p) => p.request.responseType === 'blob')).toBe(true);
    pedidos.forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();

    expect(el(f).querySelectorAll('.miniaturas img').length).toBe(2);
    expect(el(f).querySelector('.galeria > .ampliar img')?.getAttribute('alt')).toBe('Foto 1 que subió el vecino');
  });

  it('laMiniaturaElegidaPasaAVerseEnGrandeYSeQuedaSinBajarlaDeNuevo', () => {
    const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }, { id: 102, origen: 'VECINO', orden: 2 }] }));
    fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();
    const miniaturas = [...el(f).querySelectorAll<HTMLButtonElement>('.miniatura')];
    expect(miniaturas.map((m) => m.getAttribute('aria-pressed'))).toEqual(['true', 'false']);

    miniaturas[1].click();
    f.detectChanges();

    const grande = el(f).querySelector<HTMLButtonElement>('.galeria > .ampliar')!;
    expect(grande.getAttribute('aria-label')).toBe('Ampliar: foto 2 que subió el vecino');
    expect(grande.querySelector('img')?.getAttribute('src')).toBe(miniaturas[1].querySelector('img')?.getAttribute('src'));
    expect(miniaturas.map((m) => m.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(el(f).querySelector('dialog.visor')).toBeNull();
    expect(fotos()).toEqual([]);
  });

  it('laMarcaDeLaMiniaturaAbreEsaFotoAmpliadaSinCambiarLaGrande', () => {
    const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }, { id: 102, origen: 'VECINO', orden: 2 }] }));
    fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();

    el(f).querySelectorAll<HTMLButtonElement>('.ampliar-mini')[1].click();
    f.detectChanges();

    expect(el(f).querySelector('dialog.visor h2')?.textContent).toBe('Foto 2 que subió el vecino');
    expect(el(f).querySelector('.galeria > .ampliar')?.getAttribute('aria-label')).toBe('Ampliar: foto 1 que subió el vecino');
  });

  it('conUnaSolaFotoNoHayMiniaturas', () => {
    const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }] }));
    fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();

    expect(el(f).querySelector('.galeria > .ampliar')).not.toBeNull();
    expect(el(f).querySelector('.miniatura')).toBeNull();
  });

  it('elVecinoSinFotosLoDice', () => {
    const f = crear();

    expect(texto(f)).toContain('El vecino no subió fotos.');
  });

  it('lasFotosDelTrabajoSoloConElReclamoResuelto', () => {
    const f = crear('42', reclamo({ estado: 'RESUELTO', fotos: [{ id: 205, origen: 'TRABAJO', orden: 1 }], trabajoRealizado: 'Se tapó el pozo.' }));
    fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();

    expect(seccion(f, 'Fotos del trabajo')?.querySelectorAll('img').length).toBe(1);
    expect(seccion(f, 'Lo que se hizo')?.textContent).toContain('Se tapó el pozo.');

    const g = crear('43', reclamo({ numero: 43, estado: 'EN_REPARACION', fotos: [{ id: 300, origen: 'TRABAJO', orden: 1 }] }));
    expect(seccion(g, 'Fotos del trabajo')).toBeUndefined();
    http.expectNone('/api/panel/reclamos/43/fotos/300');
  });

  it('seLiberanLasUrlsDeLasFotosAlSalir', () => {
    const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }] }));
    fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
    f.detectChanges();

    f.destroy();

    expect(liberadas).toEqual(['blob:foto-1']);
  });

  it('muestraUnMapaChicoDeSoloLecturaConLaUbicacion', () => {
    const f = crear();

    const mapa = f.debugElement.query(By.directive(MapaFalso)).componentInstance as MapaFalso;
    expect(mapa.interactivo()).toBe(false);
    expect(mapa.vista().centro).toEqual({ latitud: -31.12, longitud: -64.3 });
  });

  describe('vistaAmpliada', () => {
    const visor = (f: ComponentFixture<unknown>) => el(f).querySelector<HTMLElement>('dialog.visor');
    const tocar = (f: ComponentFixture<unknown>, nombre: string) => {
      const b = el(f).querySelector<HTMLButtonElement>(`button[aria-label="${nombre}"]`)!;
      b.click();
      f.detectChanges();
      return b;
    };
    const conDosFotos = () => {
      const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }, { id: 102, origen: 'VECINO', orden: 2 }] }));
      fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
      f.detectChanges();
      return f;
    };
    const tecla = (f: ComponentFixture<unknown>, key: string) => {
      visor(f)!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      f.detectChanges();
    };

    it('tocarUnaFotoLaAmpliaSinBajarlaDeNuevo', () => {
      const f = conDosFotos();
      tocar(f, 'Ver en grande: foto 2');
      tocar(f, 'Ampliar: foto 2 que subió el vecino');

      expect(visor(f)!.querySelector('h2')?.textContent).toBe('Foto 2 que subió el vecino');
      expect(visor(f)!.querySelector('img')?.getAttribute('src')).toBe(el(f).querySelectorAll('.miniaturas img')[1].getAttribute('src'));
      expect(visor(f)!.textContent).toContain('2 de 2');
      expect(fotos()).toEqual([]);
    });

    it('seRecorrenLasFotosConLosBotonesYConLasFlechas', () => {
      const f = conDosFotos();
      tocar(f, 'Ampliar: foto 1 que subió el vecino');
      tocar(f, 'Foto siguiente');
      expect(visor(f)!.querySelector('h2')?.textContent).toContain('Foto 2');
      tecla(f, 'ArrowRight');
      expect(visor(f)!.querySelector('h2')?.textContent).toContain('Foto 1');
      tecla(f, 'ArrowLeft');
      expect(visor(f)!.querySelector('h2')?.textContent).toContain('Foto 2');
    });

    it('conUnaSolaFotoNoHayFlechas', () => {
      const f = crear('42', reclamo({ fotos: [{ id: 101, origen: 'VECINO', orden: 1 }] }));
      fotos().forEach((p) => p.flush(new Blob(['x'], { type: 'image/jpeg' })));
      f.detectChanges();
      tocar(f, 'Ampliar: foto 1 que subió el vecino');

      expect(visor(f)!.querySelector('.lado')).toBeNull();
      expect(visor(f)!.textContent).not.toContain('1 de 1');
    });

    it('escapeCierraEnElMomentoYDevuelveElFoco', () => {
      const f = conDosFotos();
      const miniatura = tocar(f, 'Ampliar: foto 1 que subió el vecino');
      visor(f)!.dispatchEvent(new Event('cancel', { cancelable: true }));
      f.detectChanges();

      expect(visor(f)).toBeNull();
      expect(document.activeElement).toBe(miniatura);
    });

    it('laXYElFondoCierranDespuesDeLaSalida', () => {
      vi.useFakeTimers();
      try {
        const f = conDosFotos();
        for (const cerrar of [() => tocar(f, 'Cerrar'), () => visor(f)!.querySelector<HTMLElement>('.marco')!.click()]) {
          tocar(f, 'Ampliar: foto 1 que subió el vecino');
          cerrar();
          f.detectChanges();
          expect(visor(f)!.classList).toContain('cerrando');
          vi.advanceTimersByTime(200);
          f.detectChanges();
          expect(visor(f)).toBeNull();
        }
      } finally {
        vi.useRealTimers();
      }
    });

    it('elMapaSeAmpliaInteractivoConElPinEnElPunto', () => {
      const f = crear();
      tocar(f, 'Ampliar el mapa');

      const grande = f.debugElement.queryAll(By.directive(MapaFalso)).map((m) => m.componentInstance as MapaFalso).find((m) => m.anclado())!;
      const limite = { type: 'Polygon', coordinates: [[[-64.31, -31.13], [-64.29, -31.13], [-64.29, -31.11], [-64.31, -31.13]]] };
      http.expectOne('/api/mi-comuna/limite').flush(limite);
      f.detectChanges();
      expect(grande.limite()).toEqual(limite);
      expect(grande.interactivo()).toBe(true);
      expect(grande.vista().centro).toEqual({ latitud: -31.12, longitud: -64.3 });
      expect(visor(f)!.textContent).toContain('San Martín 450');

      grande.falla.emit();
      f.detectChanges();
      expect(visor(f)!.querySelector('[role="alert"]')?.textContent).toContain('No pudimos mostrar el mapa');
      // El mapa chico sigue en su lugar.
      expect(el(f).querySelector('.mapa-chico')).not.toBeNull();
    });
  });

  it('conElReclamoCerradoLaPrioridadSeSigueViendoAlLadoDelTitulo', () => {
    const f = crear('42', reclamo({ estado: 'RESUELTO', prioridad: { valor: 'ALTA', origen: 'PERSONAL', fijadaPor: 'Marta Gil', fijadaEn: '2026-11-26T10:00:00' } }));

    expect(el(f).querySelector('#t-prioridad')?.parentElement?.querySelector('app-chip-prioridad')?.textContent).toContain('Alta');
  });

  it('sinCoordenadasNoHayMapaPeroSigueLaDireccion', () => {
    const f = crear('42', reclamo({ latitud: null, longitud: null }));

    // No hay mapa de solo lectura: lo único que hay es el mapa para ubicarlo.
    expect(f.debugElement.queryAll(By.directive(MapaFalso)).every((m) => m.componentInstance.interactivo())).toBe(true);
    expect(texto(f)).toContain('San Martín 450');
  });

  it('descartadoMuestraMotivoObservacionYElOriginalVinculado', () => {
    const f = crear(
      '42',
      reclamo({
        estado: 'DESCARTADO',
        descarte: { motivo: 'DUPLICADO', observacion: '<b>Es el mismo pozo</b>', numeroOriginal: 7 },
      }),
    );

    const caja = seccion(f, 'Descartado') as HTMLElement;
    expect(caja.textContent).toContain('Ya había un reclamo por el mismo problema');
    expect(caja.textContent).toContain('Duplicado del reclamo N° 7');
    expect(caja.querySelector('a')?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/reclamos/7');
    expect(caja.textContent).toContain('<b>Es el mismo pozo</b>');
    expect(caja.querySelector('b')).toBeNull();
  });

  it('elOriginalListaSusDuplicadosVinculados', () => {
    const f = crear('42', reclamo({ duplicados: [43, 51] }));

    const bloque = seccion(f, 'Reclamos vinculados (2)') as HTMLElement;
    expect(Array.from(bloque.querySelectorAll('a')).map((a) => a.getAttribute('href'))).toEqual([
      '/salsipuedes-cordoba/panel/reclamos/43',
      '/salsipuedes-cordoba/panel/reclamos/51',
    ]);
  });

  it('sinDuplicadosNoApareceEsaSeccion', () => {
    const f = crear();

    expect(texto(f)).not.toContain('Reclamos vinculados');
  });

  it('tieneCambiarEstadoYDescartarYAbrenSusVentanasConEseReclamo', () => {
    const f = crear();

    boton(f, 'Cambiar estado').click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-cambiar-estado .opcion.actual .nombre')?.textContent).toBe('Asignado');
    // El número ya está en el título de la pantalla.
    expect(el(f).querySelector('app-dialogo-cambiar-estado')?.textContent).not.toContain('N° 42');
    (Array.from(el(f).querySelectorAll('app-dialogo-cambiar-estado button')).find((b) => b.textContent?.trim() === 'Cancelar') as HTMLButtonElement).click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-cambiar-estado')).toBeNull();

    boton(f, 'Descartar').click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-descartar')?.textContent).toContain('Motivo');
    expect(el(f).querySelector('app-dialogo-descartar')?.textContent).not.toContain('N° 42');
  });

  describe('asignar a un agente', () => {
    const select = (f: ComponentFixture<unknown>) => el(f).querySelector('#agente-asignar') as HTMLSelectElement;
    const elegirAgente = (f: ComponentFixture<unknown>, id: string) => {
      select(f).value = id;
      select(f).dispatchEvent(new Event('change'));
      f.detectChanges();
    };
    const URL_AGENTE = '/api/panel/reclamos/42/agente';

    it('muestraElRecuadroConCadaAgenteYSuCargaYElBotonAsignarSiNoTieneAgente', () => {
      const f = crear('42', reclamo({ estado: 'RECIBIDO', agente: null, historial: [] }));

      expect(seccion(f, 'Asignar a un agente')).toBeDefined();
      expect(Array.from(select(f).options).map((o) => o.textContent?.trim())).toEqual(['Elegí un agente', 'Marcos Díaz, 3 en curso', 'Lucía Paz, 0 en curso']);
      expect(boton(f, 'Asignar')).toBeDefined();
      expect(boton(f, 'Reasignar')).toBeUndefined();
    });

    it('asignarMandaElAgenteYActualizaElDetalleConLaRespuesta', () => {
      const f = crear('42', reclamo({ estado: 'RECIBIDO', agente: null }));
      elegirAgente(f, '4');

      boton(f, 'Asignar').click();
      const pedido = http.expectOne(URL_AGENTE);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toEqual({ idAgente: 4 });
      pedido.flush(reclamo({ estado: 'ASIGNADO', agente: { id: 4, nombre: 'Marcos Díaz' } }));
      // Cambió la carga de los agentes: se vuelve a pedir.
      http.expectOne('/api/panel/agentes').flush([{ id: 4, nombre: 'Marcos Díaz', enCurso: 4 }]);
      f.detectChanges();

      expect(texto(f)).toContain('Quedó asignado a Marcos Díaz.');
      expect(texto(f)).toContain('Agente Marcos Díaz');
      expect(boton(f, 'Reasignar')).toBeDefined();
    });

    it('sinElegirAgenteNoEnviaYLoPide', () => {
      const f = crear('42', reclamo({ estado: 'RECIBIDO', agente: null }));

      boton(f, 'Asignar').click();
      f.detectChanges();

      expect(texto(f)).toContain('Elegí a qué agente se lo asignás.');
      http.expectNone(URL_AGENTE);
    });

    it('siYaTieneAgenteElBotonDiceReasignar', () => {
      const f = crear();

      expect(boton(f, 'Reasignar')).toBeDefined();
      elegirAgente(f, '9');
      boton(f, 'Reasignar').click();
      const pedido = http.expectOne(URL_AGENTE);
      expect(pedido.request.body).toEqual({ idAgente: 9 });
      pedido.flush(reclamo({ agente: { id: 9, nombre: 'Lucía Paz' } }));
      http.expectOne('/api/panel/agentes').flush([]);
    });

    const confirmacion = (f: ComponentFixture<unknown>) => el(f).querySelector('[role="alertdialog"]') as HTMLElement | null;
    const botonDe = (c: HTMLElement, nombre: string) => Array.from(c.querySelectorAll('button')).find((b) => b.textContent?.trim() === nombre) as HTMLButtonElement;

    it('reasignarUnReclamoEnReparacionPideConfirmarAntesDeEnviar', () => {
      const f = crear('42', reclamo({ estado: 'EN_REPARACION' }));
      elegirAgente(f, '9');

      boton(f, 'Reasignar').click();
      f.detectChanges();

      http.expectNone(URL_AGENTE);
      expect(confirmacion(f)?.textContent?.replace(/\s+/g, ' ').trim()).toContain('Marcos Díaz ya empezó a trabajar en este reclamo. Si lo reasignás vuelve a Asignado. ¿Reasignar igual?');
    });

    it('cancelarLaConfirmacionNoEnviaNada', () => {
      const f = crear('42', reclamo({ estado: 'EN_REPARACION' }));
      elegirAgente(f, '9');
      boton(f, 'Reasignar').click();
      f.detectChanges();

      botonDe(confirmacion(f)!, 'Cancelar').click();
      f.detectChanges();

      expect(confirmacion(f)).toBeNull();
      http.expectNone(URL_AGENTE);
    });

    it('confirmarLaReasignacionEnReparacionEnvia', () => {
      const f = crear('42', reclamo({ estado: 'EN_REPARACION' }));
      elegirAgente(f, '9');
      boton(f, 'Reasignar').click();
      f.detectChanges();

      botonDe(confirmacion(f)!, 'Reasignar').click();

      const pedido = http.expectOne(URL_AGENTE);
      expect(pedido.request.body).toEqual({ idAgente: 9 });
      pedido.flush(reclamo({ estado: 'ASIGNADO', agente: { id: 9, nombre: 'Lucía Paz' } }));
      http.expectOne('/api/panel/agentes').flush([]);
    });

    it('enOtrosEstadosReasignaSinPreguntar', () => {
      const f = crear();
      elegirAgente(f, '9');

      boton(f, 'Reasignar').click();

      expect(confirmacion(f)).toBeNull();
      http.expectOne(URL_AGENTE).flush(reclamo({ agente: { id: 9, nombre: 'Lucía Paz' } }));
      http.expectOne('/api/panel/agentes').flush([]);
    });

    it('elAgenteActualApareceMarcadoYDeshabilitado', () => {
      const f = crear();

      const opcion = Array.from(select(f).options).find((o) => o.value === '4')!;
      expect(opcion.textContent?.trim()).toBe('Marcos Díaz (actual), 3 en curso');
      expect(opcion.disabled).toBe(true);
      expect(Array.from(select(f).options).find((o) => o.value === '9')!.disabled).toBe(false);
    });

    it('siLaListaDeAgentesFallaLoDiceYSePuedeReintentar', () => {
      const f = crear('42', reclamo(), 'falla');

      expect(seccion(f, 'Asignar a un agente')?.textContent).toContain('No se pudo cargar la lista de agentes.');
      expect(seccion(f, 'Asignar a un agente')?.textContent).not.toContain('No hay agentes disponibles');
      expect(el(f).querySelector('#agente-asignar')).toBeNull();

      boton(f, 'Reintentar').click();
      http.expectOne('/api/panel/agentes').flush(AGENTES);
      f.detectChanges();

      expect(select(f)).not.toBeNull();
      expect(texto(f)).not.toContain('No se pudo cargar la lista de agentes.');
    });

    it('sinAgentesDiceComoAparecerYAlAdministrativoNoLoMandaAUsuarios', () => {
      const f = crear('42', reclamo(), []);

      const t = seccion(f, 'Asignar a un agente')?.textContent?.replace(/\s+/g, ' ');
      expect(t).toContain('No hay agentes disponibles. Para aparecer acá, el agente tiene que estar activo y haber aceptado la invitación.');
      expect(t).not.toContain('Usuarios');
      expect(el(f).querySelector('app-sin-agentes a')).toBeNull();
    });

    it('sinAgentesAlAdministradorDeLaComunaLeOfreceElEnlaceAUsuarios', () => {
      TestBed.inject(AuthService).guardarSesion({
        token: 'tk',
        usuario: { id: 2, nombre: 'Rosa', correo: 'rosa@correo.com', rol: 'ADMIN_COMUNA', comunaSlug: 'salsipuedes-cordoba' },
      });
      const f = crear('42', reclamo(), []);

      expect(seccion(f, 'Asignar a un agente')?.textContent?.replace(/\s+/g, ' ')).toContain('Podés revisarlo en Usuarios.');
      expect(el(f).querySelector('app-sin-agentes a')?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/usuarios');
    });

    it('enResueltoYDescartadoElRecuadroNoSeMuestra', () => {
      for (const estado of ['RESUELTO', 'DESCARTADO'] as const) {
        const f = crear('42', reclamo({ estado }));
        expect(seccion(f, 'Asignar a un agente')).toBeUndefined();
        f.destroy();
      }
    });

    const casos: [number, string, string][] = [
      [409, 'YA_ASIGNADO', 'Ese reclamo ya está asignado a ese agente.'],
      [409, 'RECLAMO_CERRADO', 'El reclamo ya está cerrado: no se puede asignar.'],
      [409, 'CONFLICTO', 'Otra persona está cambiando este reclamo en este momento.'],
      [400, 'AGENTE_INVALIDO', 'Ese agente ya no está disponible.'],
    ];
    for (const [status, codigo, mensaje] of casos) {
      it('errorDelServidor_' + codigo + '_SeExplicaEnEspanol', () => {
        const f = crear();
        elegirAgente(f, '9');

        boton(f, 'Reasignar').click();
        http.expectOne(URL_AGENTE).flush({ codigo, detail: 'texto del servidor' }, { status, statusText: 'Error' });
        // Si algo cambió del otro lado, se vuelve a mirar el reclamo y los agentes.
        f.detectChanges();
        http.match('/api/panel/reclamos/42').forEach((p) => p.flush(reclamo()));
        http.match('/api/panel/agentes').forEach((p) => p.flush([{ id: 4, nombre: 'Marcos Díaz', enCurso: 3 }]));
        f.detectChanges();

        expect(texto(f)).toContain(mensaje);
        expect(el(f).querySelector('.caja-error')).not.toBeNull();
      });
    }
  });

  describe('el historial dice a quién se asignó', () => {
    const historial = (f: ComponentFixture<unknown>) =>
      Array.from(seccion(f, 'Historial')?.querySelectorAll('li') ?? []).map((li) => li.textContent?.replace(/\s+/g, ' ').trim());

    it('asignadoAUnAgente', () => {
      const f = crear('42', reclamo({ historial: [{ estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null }, { estadoAnterior: 'RECIBIDO', estado: 'ASIGNADO', fecha: '2026-11-04T10:30:00', usuarioNombre: 'Marta Gil', observacion: null, agente: { id: 4, nombre: 'Marcos Díaz' }, agenteAnterior: null }] }));

      expect(historial(f)[0]).toBe('Asignado 4/11/2026 10:30 Asignado a Marcos Díaz Lo cambió Marta Gil');
    });

    it('reasignadoDeUnAgenteAOtro', () => {
      const f = crear('42', reclamo({ historial: [{ estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null }, { estadoAnterior: 'ASIGNADO', estado: 'ASIGNADO', fecha: '2026-11-05T08:00:00', usuarioNombre: 'Marta Gil', observacion: null, agente: { id: 4, nombre: 'Marcos Díaz' }, agenteAnterior: { id: 7, nombre: 'Ana Agente' } }] }));

      expect(historial(f)[0]).toBe('Asignado 5/11/2026 8:00 Reasignado de Ana Agente a Marcos Díaz Lo cambió Marta Gil');
    });

    it('sinAgenteNoAgregaNada', () => {
      const f = crear();

      expect(historial(f).join(' ')).not.toContain('Asignado a');
      expect(historial(f).join(' ')).not.toContain('Reasignado');
    });
  });

  it('descartarEstaApagadoSiElReclamoYaEstaCerrado', () => {
    const f = crear('42', reclamo({ estado: 'RESUELTO' }));

    expect(boton(f, 'Descartar').disabled).toBe(true);
    expect(boton(f, 'Cambiar estado').disabled).toBe(false);
  });

  it('descartarTambienEstaApagadoSiEstaEnReparacionYLoExplica', () => {
    const f = crear('42', reclamo({ estado: 'EN_REPARACION' }));

    expect(boton(f, 'Descartar').disabled).toBe(true);
    expect(boton(f, 'Descartar').title).toBe('No se puede descartar: el reclamo está en reparación');
    expect(boton(f, 'Cambiar estado').disabled).toBe(false);
  });

  it('despuesDeCambiarElEstadoSeRecargaElDetalleSinCerrarLaVentana', () => {
    const f = crear();
    boton(f, 'Cambiar estado').click();
    f.detectChanges();
    const ventana = el(f).querySelector('app-dialogo-cambiar-estado') as HTMLElement;
    (Array.from(ventana.querySelectorAll('button.opcion')).find((b) => b.textContent?.trim() === 'En reparación') as HTMLButtonElement).click();
    f.detectChanges();
    (Array.from(ventana.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Guardar') as HTMLButtonElement).click();

    http.expectOne('/api/panel/reclamos/cambios-de-estado').flush({ aplicados: [42], omitidos: [] });
    f.detectChanges();
    // Cambió la carga de los agentes: se vuelve a pedir junto con el detalle.
    http.expectOne('/api/panel/agentes').flush([{ id: 4, nombre: 'Marcos Díaz', enCurso: 4 }]);
    http.expectOne('/api/panel/reclamos/42').flush(reclamo({ estado: 'EN_REPARACION' }));
    f.detectChanges();

    expect(el(f).querySelector('h1')?.textContent).toContain('Reclamo N° 42');
    expect(el(f).querySelector('.titulo app-chip-estado')?.textContent).toContain('En reparación');
    expect(el(f).querySelector('app-dialogo-cambiar-estado')?.textContent).toContain('Cambió 1 reclamo: N° 42');
  });

  it('unReclamoInexistenteODeOtraComunaDa404ConBotonParaVolver', () => {
    const f = crear('999', 'no-existe');

    expect(el(f).querySelector('h1')?.textContent).toBe('No encontramos ese reclamo');
    const volver = Array.from(el(f).querySelectorAll('a.btn')).find((a) => a.textContent?.includes('Volver a los reclamos'));
    expect(volver?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/reclamos');
  });

  it('unNumeroQueNoEsNumeroNoPideNadaYDice404', () => {
    const f = crear('abc');

    http.expectNone((p) => p.url.startsWith('/api/panel/reclamos/'));
    expect(el(f).querySelector('h1')?.textContent).toBe('No encontramos ese reclamo');
  });

  it('unErrorDeRedNoSeDisfrazaDe404YPermiteReintentar', () => {
    const f = crear('42', 'falla');
    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('No pudimos cargar el reclamo');
    expect(texto(f)).not.toContain('No encontramos ese reclamo');

    boton(f, 'Reintentar').click();
    f.detectChanges();
    http.expectOne('/api/panel/reclamos/42').flush(reclamo());
    f.detectChanges();

    expect(el(f).querySelector('h1')?.textContent).toContain('Reclamo N° 42');
  });

  it('losTextosDelVecinoSeMuestranComoTextoPlano', () => {
    const f = crear('42', reclamo({ descripcion: '<img src=x onerror=alert(1)>pozo', referencia: '<script>alert(1)</script>', historial: [{ estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: '<b>Ana</b>', observacion: null }] }));

    expect(el(f).querySelector('.bloque img')).toBeNull();
    expect(el(f).querySelector('script')).toBeNull();
    expect(texto(f)).toContain('Lo envió <b>Ana</b>');
  });

  it('datosExtremosNoRompenLaPantalla', () => {
    const largo = 'Avenida Presidente Doctor Don Arturo Umberto Illia y Libertador General San Martín '.repeat(5);
    const f = crear('42', reclamo({ numero: 42, direccion: largo, descripcion: 'x'.repeat(500), historial: Array.from({ length: 40 }, (_, i) => ({ estadoAnterior: null, estado: 'ASIGNADO' as const, fecha: '2026-11-04T10:30:00', usuarioNombre: `Persona ${i}`, observacion: 'o'.repeat(300) })) }));

    expect(seccion(f, 'Historial')?.querySelectorAll('li').length).toBe(6);
    boton(f, 'Ver historial completo (40)').click();
    f.detectChanges();
    expect(seccion(f, 'Historial')?.querySelectorAll('li').length).toBe(40);
  });

  it('unCambioDeTipoSeMuestraComoEventoPropioYUnaReasignacionNo', () => {
    const f = crear('42', reclamo({
      historial: [
        { estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null },
        { estadoAnterior: 'RECIBIDO', estado: 'RECIBIDO', fecha: '2026-11-04T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'Cambió el tipo de Bache o calle rota a Luz quemada', agente: null, agenteAnterior: null },
        { estadoAnterior: 'ASIGNADO', estado: 'ASIGNADO', fecha: '2026-11-05T08:00:00', usuarioNombre: 'Marta Gil', observacion: null, agente: { id: 9, nombre: 'Lucía Paz' }, agenteAnterior: { id: 4, nombre: 'Marcos Díaz' } },
      ],
    }));

    const filas = Array.from(seccion(f, 'Historial')?.querySelectorAll('li') ?? []).reverse();
    expect(filas[1].textContent?.replace(/\s+/g, ' ').trim()).toBe('Cambio de tipo 4/11/2026 10:30 Lo cambió Marta Gil Cambió el tipo de Bache o calle rota a Luz quemada');
    expect(filas[1].querySelector('app-chip-estado')).toBeNull();
    expect(filas[1].textContent).not.toContain('easignado');
    expect(filas[2].textContent).toContain('Reasignado de Marcos Díaz a Lucía Paz');
    expect(filas[2].querySelector('app-chip-estado')).not.toBeNull();
  });

  describe('posibles duplicados', () => {
    const CANDIDATOS = [
      { numero: 7, estado: 'RECIBIDO' as const, distanciaMetros: 35, creadoEn: '2026-11-01T08:00:00', direccion: 'San Martín 460', descripcion: 'Pozo grande en la esquina' },
      { numero: 9, estado: 'EN_REPARACION' as const, distanciaMetros: 80, creadoEn: '2026-11-02T08:00:00', direccion: null, descripcion: '<b>Otro pozo</b>' },
    ];
    const conCandidatos = () => reclamo({ posiblesDuplicados: { candidatos: CANDIDATOS } });
    const tarjeta = (f: ComponentFixture<unknown>) => seccion(f, 'Posibles duplicados');
    const textoTarjeta = (f: ComponentFixture<unknown>) => tarjeta(f)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const URL_NUEVO = '/api/panel/reclamos/42/no-es-duplicado';

    it('sinCandidatosNiMarcaNoMuestraLaTarjeta', () => {
      const f = crear();

      expect(tarjeta(f)).toBeUndefined();
    });

    it('conCandidatosAvisaYListaNumeroEstadoDistanciaFechaYDescripcion', () => {
      const f = crear('42', conCandidatos());

      const t = textoTarjeta(f);
      expect(t).toContain('Hay 2 reclamos parecidos cerca');
      const filas = Array.from(tarjeta(f)!.querySelectorAll('li'));
      expect(filas.length).toBe(2);
      expect(filas[0].querySelector('a')?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/reclamos/7');
      expect(filas[0].querySelector('app-chip-estado')?.textContent).toContain('Recibido');
      expect(filas[0].textContent).toContain('a 35 m');
      expect(filas[0].textContent).toContain('01/11/2026');
      expect(filas[0].textContent).toContain('Pozo grande en la esquina');
      // El texto del vecino va como texto plano.
      expect(filas[1].textContent).toContain('<b>Otro pozo</b>');
      expect(filas[1].querySelector('b')).toBeNull();
    });

    it('conUnSoloCandidatoUsaElSingular', () => {
      const f = crear('42', reclamo({ posiblesDuplicados: { candidatos: [CANDIDATOS[0]] } }));

      expect(textoTarjeta(f)).toContain('Hay 1 reclamo parecido cerca');
    });

    it('esDuplicadoDeEsteAbreElDescarteConDuplicadoYElOriginalCargados', () => {
      const f = crear('42', conCandidatos());

      (tarjeta(f)!.querySelectorAll('li')[0].querySelector('button') as HTMLButtonElement).click();
      f.detectChanges();

      const ventana = el(f).querySelector('app-dialogo-descartar') as HTMLElement;
      expect(ventana).not.toBeNull();
      expect((ventana.querySelector('input[type="radio"]:checked') as HTMLInputElement)?.parentElement?.textContent).toContain('Ya había un reclamo por el mismo problema');
      expect((ventana.querySelector('#original') as HTMLInputElement).value).toBe('7');
    });

    it('elBotonDescartarDeArribaAbreLaVentanaSinValoresCargados', () => {
      const f = crear('42', conCandidatos());
      (tarjeta(f)!.querySelectorAll('li')[0].querySelector('button') as HTMLButtonElement).click();
      f.detectChanges();
      (el(f).querySelector('app-dialogo-descartar .acciones button.texto') as HTMLButtonElement).click();
      f.detectChanges();

      boton(f, 'Descartar').click();
      f.detectChanges();

      expect(el(f).querySelector('app-dialogo-descartar input[type="radio"]:checked')).toBeNull();
      expect(el(f).querySelector('app-dialogo-descartar #original')).toBeNull();
    });

    it('conElReclamoEnReparacionNoSePuedeVincularYLoExplica', () => {
      const f = crear('42', reclamo({ estado: 'EN_REPARACION', posiblesDuplicados: { candidatos: CANDIDATOS } }));

      const botones = Array.from(tarjeta(f)!.querySelectorAll('li button')) as HTMLButtonElement[];
      expect(botones.every((b) => b.disabled)).toBe(true);
      expect(textoTarjeta(f)).toContain('Mientras está en reparación no se puede vincular como duplicado');
    });

    it('esUnReclamoNuevoPideConfirmarYNoLlamaAlPutConElPrimerClic', () => {
      const f = crear('42', conCandidatos());

      boton(f, 'Es un reclamo nuevo').click();
      f.detectChanges();

      http.expectNone(URL_NUEVO);
      expect(textoTarjeta(f)).toContain('¿Confirmás que es un reclamo nuevo? No se puede deshacer y este reclamo deja de mostrar el aviso.');
      expect(boton(f, 'Sí, es nuevo')).toBeTruthy();
      expect(Array.from(tarjeta(f)!.querySelectorAll('li button')).every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
    });

    it('cancelarVuelveAComoEstabaSinLlamarAlPut', () => {
      const f = crear('42', conCandidatos());
      boton(f, 'Es un reclamo nuevo').click();
      f.detectChanges();

      boton(f, 'Cancelar').click();
      f.detectChanges();

      http.expectNone(URL_NUEVO);
      expect(boton(f, 'Es un reclamo nuevo').disabled).toBe(false);
      expect(textoTarjeta(f)).not.toContain('¿Confirmás');
      expect(Array.from(tarjeta(f)!.querySelectorAll('li button')).some((b) => (b as HTMLButtonElement).disabled)).toBe(false);
    });

    it('siEsNuevoMandaElPutSinCuerpoYRefrescaConLaRespuesta', () => {
      const f = crear('42', conCandidatos());

      boton(f, 'Es un reclamo nuevo').click();
      f.detectChanges();
      boton(f, 'Sí, es nuevo').click();
      f.detectChanges();
      const p = http.expectOne(URL_NUEVO);
      expect(p.request.method).toBe('PUT');
      expect(p.request.body).toBeNull();
      expect(boton(f, 'Guardando…').disabled).toBe(true);
      p.flush(reclamo({ posiblesDuplicados: { candidatos: [], marcadoNuevoPor: 'Marta Gil', marcadoNuevoEn: '2026-11-26T11:30:00' } }));
      f.detectChanges();

      expect(textoTarjeta(f)).toContain('Marcado como reclamo nuevo por Marta Gil el 26/11/2026 ');
      expect(tarjeta(f)!.querySelectorAll('button').length).toBe(0);
      expect(tarjeta(f)!.querySelectorAll('li').length).toBe(0);
    });

    const casos: [string, string][] = [
      ['RECLAMO_CERRADO', 'El reclamo ya está cerrado'],
      ['YA_MARCADO', 'Este reclamo ya se había dejado como nuevo.'],
      ['SIN_CANDIDATOS', 'Ya no hay reclamos parecidos cerca'],
      ['CONFLICTO', 'Otra persona está cambiando este reclamo'],
    ];
    for (const [codigo, mensaje] of casos) {
      it('errorDelServidor_' + codigo + '_SeExplicaEnEspanolYSeVuelveAMirarElReclamo', () => {
        const f = crear('42', conCandidatos());

        boton(f, 'Es un reclamo nuevo').click();
        f.detectChanges();
        boton(f, 'Sí, es nuevo').click();
        http.expectOne(URL_NUEVO).flush({ codigo }, { status: 409, statusText: 'Conflicto' });
        f.detectChanges();
        http.expectOne('/api/panel/reclamos/42').flush(conCandidatos());
        f.detectChanges();

        expect(tarjeta(f)!.querySelector('[role="alert"]')?.textContent).toContain(mensaje);
        expect(boton(f, 'Es un reclamo nuevo').disabled).toBe(false);
      });
    }
  });

  describe('sugerencia de la IA', () => {
    const TIPOS = [
      { codigo: 'BACHE', nombre: 'Bache o calle rota', consejoFoto: '' },
      { codigo: 'LUZ', nombre: 'Luz quemada', consejoFoto: '' },
      { codigo: 'AGUA', nombre: 'Pérdida de agua', consejoFoto: '' },
    ];
    const sugiere = (extra: Partial<ReclamoPanelDetalleDto['sugerenciaIa']> = {}): ReclamoPanelDetalleDto['sugerenciaIa'] => ({
      estado: 'HECHA',
      tipoSugerido: 'LUZ',
      tipoSugeridoNombre: 'Luz quemada',
      justificacion: 'Se ve un farol apagado.',
      coincide: false,
      decision: null,
      ...extra,
    });
    const tarjeta = (f: ComponentFixture<unknown>) => seccion(f, 'Sugerencia de la IA')!;
    const textoTarjeta = (f: ComponentFixture<unknown>) => tarjeta(f).textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const botonesDeTarjeta = (f: ComponentFixture<unknown>) => Array.from(tarjeta(f).querySelectorAll('button:not(.info)')).map((b) => b.textContent?.trim());
    const tarjetaDe = (f: ComponentFixture<unknown>, valor: string) => tarjeta(f).querySelector(`dialog .opcion[data-valor="${valor}"]`) as HTMLButtonElement;
    const opcionesDeTipo = (f: ComponentFixture<unknown>) =>
      Array.from(tarjeta(f).querySelectorAll('dialog .opcion')).map((l) => l.textContent?.replace(/\s+/g, ' ').trim());
    const decidida = (tipo: string, nombre: string, decision: 'ACEPTADA' | 'CORREGIDA') =>
      sugiere({ decision, tipoDecidido: tipo, tipoDecididoNombre: nombre, decididaPor: 'Marta Gil', decididaEn: '2026-11-25T10:05:00' });

    it('siCoincideLoDiceYNoPideDecidir', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere({ coincide: true, tipoSugerido: 'BACHE', tipoSugeridoNombre: 'Bache o calle rota' }) }));

      expect(textoTarjeta(f)).toContain('La IA coincide con el tipo elegido: Bache o calle rota.');
      expect(textoTarjeta(f)).toContain('Se ve un farol apagado.');
      expect(tarjeta(f).querySelector('app-ayuda-info [role="tooltip"]')?.textContent).toBe('La IA solo sugiere: el tipo y la prioridad los decide la comuna.');
      expect(tarjeta(f).querySelector('app-ayuda-info button')?.getAttribute('aria-label')).toBe('Más información sobre la sugerencia de la IA');
      expect(botonesDeTarjeta(f)).toEqual(['Cambiar tipo']);
    });

    it('siNoCoincideOfreceAceptarYElegirOtro', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere() }));

      expect(textoTarjeta(f)).toContain('La IA sugiere: Luz quemada');
      expect(botonesDeTarjeta(f)).toEqual(['Aceptar Luz quemada', 'Elegir otro tipo']);
    });

    it('aceptarMandaElTipoSugeridoYRefrescaTodaLaPantalla', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere() }));

      boton(f, 'Aceptar Luz quemada').click();
      f.detectChanges();
      const p = http.expectOne('/api/panel/reclamos/42/tipo');
      expect(p.request.method).toBe('PUT');
      expect(p.request.body).toEqual({ tipo: 'LUZ' });
      expect(boton(f, 'Guardando…').disabled).toBe(true);
      expect(boton(f, 'Elegir otro tipo').disabled).toBe(true);
      p.flush(reclamo({ tipo: 'LUZ', tipoNombre: 'Luz quemada', sugerenciaIa: { ...decidida('LUZ', 'Luz quemada', 'ACEPTADA'), coincide: true } }));
      f.detectChanges();

      expect(seccion(f, 'Qué reportó el vecino')?.textContent).toContain('Luz quemada');
      expect(textoTarjeta(f)).toContain('Marta Gil aceptó la sugerencia de la IA el 25/11/2026 10:05: Luz quemada.');
      expect(botonesDeTarjeta(f)).toEqual(['Cambiar tipo']);
    });

    it('elegirElTipoActualMantieneLoQueDijoElVecino', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere() }));

      boton(f, 'Elegir otro tipo').click();
      f.detectChanges();
      http.expectOne('/api/tipos-reclamo').flush(TIPOS);
      f.detectChanges();
      tarjetaDe(f, 'BACHE').click();
      f.detectChanges();
      boton(f, 'Guardar').click();
      const p = http.expectOne('/api/panel/reclamos/42/tipo');
      expect(p.request.body).toEqual({ tipo: 'BACHE' });
      p.flush(reclamo({ sugerenciaIa: decidida('BACHE', 'Bache o calle rota', 'CORREGIDA') }));
      f.detectChanges();

      expect(textoTarjeta(f)).toContain('La IA sugería Luz quemada; Marta Gil dejó Bache o calle rota el 25/11/2026 10:05.');
    });

    it('elegirOtroTipoCargaLosTiposExigeUnoYGuarda', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere() }));

      boton(f, 'Elegir otro tipo').click();
      f.detectChanges();
      http.expectOne('/api/tipos-reclamo').flush(TIPOS);
      f.detectChanges();
      boton(f, 'Guardar').click();
      f.detectChanges();
      http.expectNone('/api/panel/reclamos/42/tipo');
      expect(textoTarjeta(f)).toContain('Elegí un tipo.');

      // Con la sugerencia sin decidir, el tipo que ya tiene se puede elegir: así se mantiene.
      expect(opcionesDeTipo(f)).toEqual(['Bache o calle rota Actual', 'Luz quemada Sugerido por la IA', 'Pérdida de agua']);
      expect(tarjetaDe(f, 'BACHE').disabled).toBe(false);
      tarjetaDe(f, 'AGUA').click();
      f.detectChanges();
      boton(f, 'Guardar').click();
      const p = http.expectOne('/api/panel/reclamos/42/tipo');
      expect(p.request.body).toEqual({ tipo: 'AGUA' });
      p.flush(reclamo({ tipo: 'AGUA', tipoNombre: 'Pérdida de agua', sugerenciaIa: decidida('AGUA', 'Pérdida de agua', 'CORREGIDA') }));
      f.detectChanges();

      expect(textoTarjeta(f)).toContain('La IA sugería Luz quemada; Marta Gil dejó Pérdida de agua el 25/11/2026 10:05.');
      expect(tarjeta(f).querySelector('dialog')).toBeNull();
    });

    it('conDecisionPermiteCambiarElTipoOtraVez', () => {
      const f = crear('42', reclamo({ sugerenciaIa: decidida('LUZ', 'Luz quemada', 'ACEPTADA') }));

      expect(botonesDeTarjeta(f)).toEqual(['Cambiar tipo']);
      boton(f, 'Cambiar tipo').click();
      f.detectChanges();
      http.expectOne('/api/tipos-reclamo').flush(TIPOS);
      f.detectChanges();

      expect(tarjeta(f).querySelector('dialog h2')?.textContent).toBe('Cambiar tipo');
      expect(tarjetaDe(f, 'BACHE').disabled).toBe(true);
      expect(tarjetaDe(f, 'LUZ').disabled).toBe(false);
      boton(f, 'Cancelar').click();
      f.detectChanges();
      expect(tarjeta(f).querySelector('dialog')).toBeNull();
    });

    it('siNoCarganLosTiposLaVentanaDejaReintentar', () => {
      const f = crear('42', reclamo({ sugerenciaIa: decidida('LUZ', 'Luz quemada', 'ACEPTADA') }));
      boton(f, 'Cambiar tipo').click();
      f.detectChanges();
      http.expectOne('/api/tipos-reclamo').flush(null, { status: 500, statusText: 'Error' });
      f.detectChanges();

      expect(tarjeta(f).querySelector('dialog [role="alert"]')?.textContent).toBe('No pudimos cargar los tipos.');
      boton(f, 'Reintentar').click();
      http.expectOne('/api/tipos-reclamo').flush(TIPOS);
      f.detectChanges();
      expect(opcionesDeTipo(f).length).toBe(3);
    });

    it('unErrorAlGuardarElTipoSeVeEnLaVentanaYNoSePierdeLoElegido', () => {
      const f = crear('42', reclamo({ sugerenciaIa: decidida('LUZ', 'Luz quemada', 'ACEPTADA') }));
      boton(f, 'Cambiar tipo').click();
      f.detectChanges();
      http.expectOne('/api/tipos-reclamo').flush(TIPOS);
      f.detectChanges();
      tarjetaDe(f, 'AGUA').click();
      boton(f, 'Guardar').click();
      http.expectOne('/api/panel/reclamos/42/tipo').flush(null, { status: 500, statusText: 'Error' });
      f.detectChanges();

      expect(tarjeta(f).querySelectorAll('[role="alert"]').length).toBe(1);
      expect(tarjeta(f).querySelector('dialog [role="alert"]')).not.toBeNull();
      expect(tarjetaDe(f, 'AGUA').getAttribute('aria-pressed')).toBe('true');
    });

    it('sinAnalizarOfreceActualizarYCambiarTipo', () => {
      const f = crear('42');

      expect(textoTarjeta(f)).toContain('Todavía no hay sugerencia de la IA.');
      expect(botonesDeTarjeta(f)).toEqual(['Actualizar', 'Cambiar tipo']);
      boton(f, 'Actualizar').click();
      http.expectOne('/api/panel/reclamos/42').flush(reclamo({ sugerenciaIa: sugiere() }));
      f.detectChanges();

      expect(textoTarjeta(f)).toContain('La IA sugiere: Luz quemada');
    });

    it('noDisponibleLoDiceYDejaCambiarElTipo', () => {
      const f = crear('42', reclamo({ sugerenciaIa: { estado: 'NO_DISPONIBLE', coincide: false } }));

      expect(textoTarjeta(f)).toContain('La IA no analizó este reclamo: puede estar desactivada o haber fallado.');
      expect(botonesDeTarjeta(f)).toEqual(['Cambiar tipo']);
    });

    it('unConflictoSeExplicaYVuelveAMirarElReclamo', () => {
      const f = crear('42', reclamo({ sugerenciaIa: sugiere() }));

      boton(f, 'Aceptar Luz quemada').click();
      http.expectOne('/api/panel/reclamos/42/tipo').flush({ codigo: 'CONFLICTO' }, { status: 409, statusText: 'Conflicto' });
      f.detectChanges();
      http.expectOne('/api/panel/reclamos/42').flush(reclamo({ sugerenciaIa: sugiere() }));
      f.detectChanges();

      expect(tarjeta(f).querySelector('[role="alert"]')?.textContent).toContain('Otra persona está cambiando este reclamo. Probá de nuevo.');
      expect(boton(f, 'Aceptar Luz quemada').disabled).toBe(false);
    });

    it('conElReclamoCerradoSeVeLaSugerenciaSinAcciones', () => {
      for (const estado of ['RESUELTO', 'DESCARTADO'] as const) {
        const f = crear('42', reclamo({ estado, sugerenciaIa: sugiere() }));

        expect(textoTarjeta(f)).toContain('La IA sugiere: Luz quemada');
        expect(tarjeta(f).querySelectorAll('button:not(.info)').length).toBe(0);
        f.destroy();
      }
    });
  });

  describe('prioridad (MC-27)', () => {
    const personal = { valor: 'MEDIA', origen: 'PERSONAL', fijadaPor: 'Marta Gil', fijadaEn: '2026-11-26T10:00:00' } as const;
    const tarjetaPrioridad = (f: ComponentFixture<unknown>) => seccion(f, 'Prioridad')!;
    const textoPrioridad = (f: ComponentFixture<unknown>) => tarjetaPrioridad(f).textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const opcion = (f: ComponentFixture<unknown>, nombre: string) =>
      Array.from(tarjetaPrioridad(f).querySelectorAll<HTMLButtonElement>('button.opcion')).find((b) => b.textContent?.trim().startsWith(nombre))!;
    const elegirYGuardar = (f: ComponentFixture<unknown>, abrir: string, nombre: string) => {
      for (const b of [() => boton(f, abrir), () => opcion(f, nombre), () => boton(f, 'Guardar')]) {
        b().click();
        f.detectChanges();
      }
    };

    it('muestraLaPrioridadEfectivaDeLaIAComoSugeridaYAceptarlaLaConfirma', () => {
      const f = crear('42', reclamo({ prioridad: { valor: 'ALTA', origen: 'IA' } }));

      expect(textoPrioridad(f)).toContain('Alta');
      expect(tarjetaPrioridad(f).querySelector('.titulo-ayuda app-chip-prioridad .marca')?.textContent).toBe('Sugerida');
      const ayuda = tarjetaPrioridad(f).querySelector('app-ayuda-info [role="tooltip"]');
      expect(ayuda?.textContent).toContain('Si la aceptás, queda fijada');
      expect(tarjetaPrioridad(f).querySelector('app-ayuda-info button')?.getAttribute('aria-label')).toBe('Más información sobre la prioridad');
    });

    it('conPrioridadDelPersonalDiceQuienYCuandoEnLaAyuda', () => {
      const f = crear('42', reclamo({ prioridad: personal }));

      expect(textoPrioridad(f)).not.toContain('Fijada por');
      expect(tarjetaPrioridad(f).querySelector('app-ayuda-info [role="tooltip"]')?.textContent).toContain('La fijó Marta Gil el 26/11/2026 10:00.');
      expect(tarjetaPrioridad(f).querySelector('app-chip-prioridad .marca')).toBeNull();
    });

    it('sinDatoDePrioridadDiceSinPrioridad', () => {
      const f = crear();

      expect(textoPrioridad(f)).toContain('Sin prioridad');
    });

    it('fijarLaPrioridadMandaElPutYRefrescaConLaRespuesta', () => {
      const f = crear('42', reclamo({ prioridad: { valor: 'MEDIA', origen: 'IA' } }));

      elegirYGuardar(f, 'Elegir otra', 'Alta');
      const p = http.expectOne('/api/panel/reclamos/42/prioridad');
      expect(p.request.method).toBe('PUT');
      expect(p.request.body).toEqual({ prioridad: 'ALTA' });
      p.flush(reclamo({ prioridad: { valor: 'ALTA', origen: 'PERSONAL', fijadaPor: 'Marta Gil', fijadaEn: '2026-11-26T11:00:00' } }));
      f.detectChanges();

      expect(tarjetaPrioridad(f).querySelector('app-chip-prioridad')?.textContent).toContain('Alta');
      expect(textoPrioridad(f)).toContain('Cambiar prioridad');
    });

    it('conElReclamoCerradoSeVeSinPoderCambiarla', () => {
      for (const estado of ['RESUELTO', 'DESCARTADO'] as const) {
        const f = crear('42', reclamo({ estado, prioridad: personal }));

        expect(textoPrioridad(f)).toContain('Media');
        expect(tarjetaPrioridad(f).querySelectorAll('button:not(.info)').length).toBe(0);
        f.destroy();
      }
    });

    it('unConflictoDelServidorMuestraElErrorEnEspañolYVuelveAPedirElDetalle', () => {
      const f = crear('42', reclamo({ prioridad: { valor: null, origen: 'NINGUNA' } }));

      elegirYGuardar(f, 'Fijar prioridad', 'Baja');
      http.expectOne('/api/panel/reclamos/42/prioridad').flush({ codigo: 'RECLAMO_CERRADO' }, { status: 409, statusText: 'Conflicto' });
      f.detectChanges();

      expect(tarjetaPrioridad(f).querySelector('[role="alert"]')?.textContent).toContain('El reclamo ya está cerrado');
      http.expectOne('/api/panel/reclamos/42').flush(reclamo({ estado: 'RESUELTO', prioridad: { valor: null, origen: 'NINGUNA' } }));
      f.detectChanges();
      expect(tarjetaPrioridad(f).querySelectorAll('button:not(.info)').length).toBe(0);
    });

    it('latarjetaDeLaIAMuestraLaPrioridadSugerida', () => {
      const f = crear('42', reclamo({ sugerenciaIa: { estado: 'HECHA', tipoSugerido: 'BACHE', tipoSugeridoNombre: 'Bache o calle rota', coincide: true, prioridadSugerida: 'ALTA' } }));

      expect(seccion(f, 'Sugerencia de la IA')?.textContent).toContain('Prioridad sugerida por la IA: Alta');
    });

    it('sinPrioridadSugeridaLaTarjetaDeLaIANoDiceNada', () => {
      const f = crear('42', reclamo({ sugerenciaIa: { estado: 'HECHA', tipoSugerido: 'BACHE', tipoSugeridoNombre: 'Bache o calle rota', coincide: true, prioridadSugerida: null } }));

      expect(seccion(f, 'Sugerencia de la IA')?.textContent).not.toContain('Prioridad sugerida');
    });

    it('unCambioDePrioridadSeMuestraComoEventoPropioNoComoCambioDeTipo', () => {
      const f = crear('42', reclamo({
        historial: [
          { estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null },
          { estadoAnterior: 'RECIBIDO', estado: 'RECIBIDO', fecha: '2026-11-26T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'Cambió la prioridad de Media a Alta', agente: null, agenteAnterior: null },
        ],
      }));

      const fila = Array.from(seccion(f, 'Historial')?.querySelectorAll('li') ?? [])[0];
      expect(fila.textContent?.replace(/\s+/g, ' ').trim()).toBe('Cambio de prioridad 26/11/2026 10:30 Lo cambió Marta Gil Cambió la prioridad de Media a Alta');
      expect(fila.querySelector('app-chip-estado')).toBeNull();
      expect(fila.classList).toContain('h-prioridad');
    });

    it('aceptarLaPrioridadDeLaIaSeVeEnElHistorial', () => {
      const f = crear('42', reclamo({
        historial: [
          { estadoAnterior: 'RECIBIDO', estado: 'RECIBIDO', fecha: '2026-11-26T10:30:00', usuarioNombre: 'Marta Gil', observacion: 'Aceptó la prioridad sugerida por la IA: Alta', agente: null, agenteAnterior: null },
        ],
      }));

      const fila = seccion(f, 'Historial')!.querySelector('li')!;
      expect(fila.textContent?.replace(/\s+/g, ' ').trim()).toBe('Prioridad aceptada 26/11/2026 10:30 La aceptó Marta Gil Aceptó la prioridad sugerida por la IA: Alta');
      expect(fila.classList).toContain('h-prioridad');
    });
  });

  describe('ubicación a confirmar (MC-75)', () => {
    it('laUbicacionEnElMapaSeMuestraComoEventoPropioEnElHistorial', () => {
      const f = crear('42', reclamo({
        historial: [
          { estadoAnterior: null, estado: 'RECIBIDO', fecha: '2026-11-03T09:12:00', usuarioNombre: 'Ana López', observacion: null },
          { estadoAnterior: 'RECIBIDO', estado: 'RECIBIDO', fecha: '2026-12-06T03:40:00', usuarioNombre: 'Julián Ortega', observacion: 'Ubicó el reclamo en el mapa', agente: null, agenteAnterior: null },
        ],
      }));

      const fila = Array.from(seccion(f, 'Historial')?.querySelectorAll('li') ?? [])[0];
      expect(fila.textContent?.replace(/\s+/g, ' ').trim()).toBe('Ubicación en el mapa 6/12/2026 3:40 Lo ubicó Julián Ortega Ubicó el reclamo en el mapa');
    });

    const SIN_PUNTO = (extra: Partial<ReclamoPanelDetalleDto> = {}) =>
      reclamo({ latitud: null, longitud: null, ubicacionAConfirmar: true, estado: 'RECIBIDO', agente: null, referencia: 'Frente a la plaza, al lado de la panadería', direccion: null, historial: [], ...extra });
    const URL_UBICAR = '/api/panel/reclamos/42/ubicacion';
    const mapas = (f: ComponentFixture<unknown>) => f.debugElement.queryAll(By.directive(MapaFalso)).map((d) => d.componentInstance as MapaFalso);
    const guardar = (f: ComponentFixture<unknown>) => el(f).querySelector('button[aria-describedby="ayuda-ubicar"]') as HTMLButtonElement;
    const alertas = (f: ComponentFixture<unknown>) => Array.from(el(f).querySelectorAll('[role="alert"]')).map((a) => a.textContent?.replace(/\s+/g, ' ').trim());

    it('muestraLaEtiquetaYLaTarjetaConLaReferenciaDelVecino', () => {
      const f = crear('42', SIN_PUNTO());

      expect(el(f).querySelector('header app-etiqueta-ubicacion')?.textContent).toContain('Ubicación a confirmar');
      const tarjeta = seccion(f, 'Ubicación a confirmar')!;
      expect(tarjeta.textContent).toContain('Frente a la plaza, al lado de la panadería');
      expect(mapas(f).length).toBe(1);
      expect(mapas(f)[0].interactivo()).toBe(true);
      expect(mapas(f)[0].etiqueta()).toContain('Mapa para ubicar el reclamo');
    });

    it('conPuntoNoHayEtiquetaNiTarjeta', () => {
      const f = crear('42', reclamo({ ubicacionAConfirmar: false }));

      expect(el(f).querySelector('app-etiqueta-ubicacion')).toBeNull();
      expect(seccion(f, 'Ubicación a confirmar')).toBeUndefined();
      expect(texto(f)).not.toContain('Ubicá el reclamo en el mapa');
    });

    it('sinReferenciaDiceQueElVecinoNoEscribioNada', () => {
      const f = crear('42', SIN_PUNTO({ referencia: null }));

      expect(seccion(f, 'Ubicación a confirmar')!.textContent).toContain('No escribió una referencia.');
    });

    it('elMapaAbreEnElCentroDelLimiteDeLaComuna', () => {
      limiteComuna = { type: 'Polygon', coordinates: [[[-64.31, -31.13], [-64.29, -31.13], [-64.29, -31.11], [-64.31, -31.11], [-64.31, -31.13]]] };
      const f = crear('42', SIN_PUNTO());

      const mapa = mapas(f)[0];
      expect(mapa.vista().zoom).toBe(14);
      expect(mapa.vista().centro.latitud).toBeCloseTo(-31.12, 2);
      expect(mapa.limite()).toEqual(limiteComuna);
      limiteComuna = null;
    });

    it('guardarUbicacionMandaElCentroDelMapaYTrasElNoContentRecargaElDetalle', () => {
      const f = crear('42', SIN_PUNTO());
      mapas(f)[0].centro = { latitud: -31.125, longitud: -64.305 };

      guardar(f).click();
      f.detectChanges();
      expect(guardar(f).disabled).toBe(true);
      const pedido = http.expectOne(URL_UBICAR);
      expect(pedido.request.method).toBe('PUT');
      expect(pedido.request.body).toEqual({ latitud: -31.125, longitud: -64.305 });
      pedido.flush(null, { status: 204, statusText: 'No Content' });
      f.detectChanges();
      // Se vuelve a pedir el detalle (y la carga de los agentes).
      http.expectOne('/api/panel/agentes').flush(AGENTES);
      http.expectOne('/api/panel/reclamos/42').flush(reclamo({ estado: 'RECIBIDO', agente: null, ubicacionAConfirmar: false }));
      f.detectChanges();

      expect(el(f).querySelector('app-etiqueta-ubicacion')).toBeNull();
      expect(seccion(f, 'Ubicación a confirmar')).toBeUndefined();
      expect(el(f).querySelector('[role="status"]')?.textContent).toContain('Guardamos la ubicación del reclamo.');
      // Con punto, el selector de agente vuelve a funcionar.
      expect((el(f).querySelector('#agente-asignar') as HTMLSelectElement).disabled).toBe(false);
    });

    it('fueraDeLaComunaExplicaYDejaVolverAIntentar', () => {
      const f = crear('42', SIN_PUNTO());

      guardar(f).click();
      http.expectOne(URL_UBICAR).flush({ codigo: 'FUERA_DE_COMUNA', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
      f.detectChanges();

      expect(alertas(f)).toEqual(['Ese punto está fuera de la comuna. Mové el mapa hasta adentro de la línea punteada.']);
      expect(guardar(f).disabled).toBe(false);
    });

    it.each([
      ['YA_UBICADO', 409, 'Otra persona ya ubicó este reclamo. Mostramos el punto que quedó guardado.'],
      ['RECLAMO_CERRADO', 409, 'El reclamo ya está cerrado: no se puede ubicar.'],
      ['CONFLICTO', 409, 'Otra persona está cambiando este reclamo en este momento. Esperá un instante y probá de nuevo.'],
      ['NO_ENCONTRADO', 404, 'No encontramos el reclamo. Puede que ya no exista en esta comuna.'],
    ])('el error %s se explica y se vuelve a mirar el reclamo', (codigo, status, mensaje) => {
      const f = crear('42', SIN_PUNTO());

      guardar(f).click();
      http.expectOne(URL_UBICAR).flush({ codigo }, { status, statusText: 'Error' });
      f.detectChanges();
      expect(alertas(f)).toContain(mensaje);
      http.expectOne('/api/panel/reclamos/42').flush(SIN_PUNTO());
    });

    it('unErrorDeRedSeMuestraSinDisfrazarse', () => {
      const f = crear('42', SIN_PUNTO());

      guardar(f).click();
      http.expectOne(URL_UBICAR).error(new ProgressEvent('error'), { status: 0 });
      f.detectChanges();

      expect(alertas(f).length).toBe(1);
      expect(alertas(f)[0]).toBeTruthy();
      expect(guardar(f).disabled).toBe(false);
    });

    it('noMandaDosVecesSiSeTocaConElPedidoEnCurso', () => {
      const f = crear('42', SIN_PUNTO());

      guardar(f).click();
      f.detectChanges();
      (guardar(f) as HTMLButtonElement).click();

      http.expectOne(URL_UBICAR).flush(null, { status: 204, statusText: 'No Content' });
      f.detectChanges();
      http.expectOne('/api/panel/agentes').flush(AGENTES);
      http.expectOne('/api/panel/reclamos/42').flush(SIN_PUNTO());
    });

    it('sinPuntoElSelectorDeAgenteQuedaApagadoYDiceQueHacer', () => {
      const f = crear('42', SIN_PUNTO());

      const select = el(f).querySelector('#agente-asignar') as HTMLSelectElement;
      expect(select.disabled).toBe(true);
      expect(boton(f, 'Asignar').disabled).toBe(true);
      expect(seccion(f, 'Asignar a un agente')!.textContent).toContain('Ubicá el reclamo en el mapa para poder asignarlo.');
      expect(select.getAttribute('aria-describedby')).toBe('aviso-ubicar');
      boton(f, 'Asignar').click();
      http.expectNone('/api/panel/reclamos/42/agente');
    });

    it('elErrorUbicacionAConfirmarAlAsignarSeExplica', () => {
      // Un servidor que todavía no manda el campo: se deduce de la falta de punto, y si igual llegara a asignar, se explica.
      const f = crear('42', reclamo({ estado: 'RECIBIDO', agente: null, latitud: -31.1, longitud: -64.3 }));
      const select = el(f).querySelector('#agente-asignar') as HTMLSelectElement;
      select.value = '4';
      select.dispatchEvent(new Event('change'));
      boton(f, 'Asignar').click();

      http.expectOne('/api/panel/reclamos/42/agente').flush({ codigo: 'UBICACION_A_CONFIRMAR' }, { status: 409, statusText: 'Conflict' });
      f.detectChanges();

      expect(alertas(f)).toContain('Este reclamo todavía no tiene ubicación en el mapa. Ubicalo y después asignalo.');
    });

    it('enPosiblesDuplicadosPideUbicarloPrimero', () => {
      const f = crear('42', SIN_PUNTO());

      const tarjeta = seccion(f, 'Posibles duplicados')!;
      expect(tarjeta.textContent).toContain('Ubicalo en el mapa para buscar reclamos cercanos.');
      expect(tarjeta.textContent).not.toContain('Es un reclamo nuevo');
    });

    it('conPuntoYSinCandidatosNoHayTarjetaDeDuplicados', () => {
      const f = crear('42', reclamo());

      expect(seccion(f, 'Posibles duplicados')).toBeUndefined();
    });

    it('conElReclamoCerradoNoSePuedeUbicar', () => {
      const f = crear('42', SIN_PUNTO({ estado: 'DESCARTADO' }));

      expect(seccion(f, 'Ubicación a confirmar')!.textContent).toContain('ya no se puede ubicar');
      expect(mapas(f).length).toBe(0);
      expect(seccion(f, 'Posibles duplicados')).toBeUndefined();
    });

    it('siElMapaNoCargaLoDiceYSePuedeReintentar', () => {
      const f = crear('42', SIN_PUNTO());

      f.debugElement.query(By.directive(MapaFalso)).componentInstance.falla.emit();
      f.detectChanges();
      expect(mapas(f).length).toBe(0);
      expect(alertas(f)[0]).toContain('No pudimos mostrar el mapa');

      boton(f, 'Reintentar').click();
      f.detectChanges();
      expect(mapas(f).length).toBe(1);
    });

    it('unTextoLargoDelVecinoNoRompeLaTarjeta', () => {
      const largo = 'Frente a la casa de los Fernández-Echenique, ' + 'a media cuadra de la escuela rural '.repeat(5);
      const f = crear('42', SIN_PUNTO({ referencia: largo.slice(0, 200) + '<b>x</b>' }));

      expect(seccion(f, 'Ubicación a confirmar')!.querySelector('b')).toBeNull();
    });
  });

  describe('peor caso: textos largos y listas largas', () => {
    const LARGO = 'Nota muy larga del personal. '.repeat(20);
    const movimiento = (i: number, observacion: string | null = null) => ({
      estadoAnterior: i === 0 ? null : ('ASIGNADO' as const), estado: 'ASIGNADO' as const, fecha: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00`,
      usuarioNombre: `Persona ${i}`, observacion, agente: { id: 4, nombre: 'Marcos Díaz' }, agenteAnterior: null,
    });
    const filasHistorial = (f: ComponentFixture<unknown>) => Array.from(seccion(f, 'Historial')!.querySelectorAll('ol > li'));
    const cand = (n: number) => ({ numero: n, estado: 'RECIBIDO' as const, distanciaMetros: 10 + n, creadoEn: '2026-11-01T08:00:00', direccion: null, descripcion: `Descripción ${n} ` + 'x'.repeat(500) });

    it('conMasDeSeisMovimientosMuestraLosUltimosSeisYUnBotonParaVerTodos', () => {
      const f = crear('42', reclamo({ historial: Array.from({ length: 13 }, (_, i) => movimiento(i)) }));

      expect(filasHistorial(f).length).toBe(6);
      expect(filasHistorial(f)[0].textContent).toContain('Persona 12');
      const b = boton(f, 'Ver historial completo (13)');
      expect(b.getAttribute('aria-expanded')).toBe('false');
      expect(b.getAttribute('aria-controls')).toBe('lista-historial');

      b.click();
      f.detectChanges();

      expect(filasHistorial(f).length).toBe(13);
      // La lista completa se desplaza en su tarjeta: se llega con el teclado.
      const lista = el(f).querySelector('#lista-historial')!;
      expect(lista.classList).toContain('completo');
      expect(lista.getAttribute('tabindex')).toBe('0');
      expect(boton(f, 'Ver menos').getAttribute('aria-expanded')).toBe('true');
      expect(boton(f, 'Ver historial completo (13)')).toBeUndefined();
    });

    it('laFlechaInvierteElOrdenDelHistorial', () => {
      const f = crear('42', reclamo({ historial: Array.from({ length: 13 }, (_, i) => movimiento(i)) }));
      const flecha = seccion(f, 'Historial')!.querySelector<HTMLButtonElement>('.orden-historial')!;
      expect(flecha.title).toContain('Más nuevos primero.');

      flecha.click();
      f.detectChanges();

      // Cerrado, se ven los primeros seis del orden elegido.
      expect(flecha.title).toContain('Más viejos primero.');
      expect(flecha.querySelector('.flecha-orden')?.classList.contains('asc')).toBe(true);
      expect(filasHistorial(f).length).toBe(6);
      expect(filasHistorial(f)[0].textContent).toContain('Persona 0');
      expect(filasHistorial(f)[4].textContent).toContain('Persona 4');
    });

    it('conUnSoloMovimientoNoHayNadaQueOrdenar', () => {
      const f = crear('42', reclamo({ historial: [movimiento(0)] }));

      expect(seccion(f, 'Historial')!.querySelector('.orden-historial')).toBeNull();
    });

    it('unaNotaLargaSeCortaYTieneVerMasQueLaDespliega', () => {
      const f = crear('42', reclamo({ historial: [movimiento(0), movimiento(1, LARGO)] }));
      const nota = seccion(f, 'Historial')!.querySelector('app-texto-recortable') as HTMLElement;

      expect(nota.querySelector('.t')?.classList.contains('recortado')).toBe(true);
      const mas = nota.querySelector('button.mas') as HTMLButtonElement;
      expect(mas.textContent?.trim()).toBe('Ver más');
      expect(mas.getAttribute('aria-expanded')).toBe('false');
      expect(mas.getAttribute('aria-controls')).toBe(nota.querySelector('.t')?.id);

      mas.click();
      f.detectChanges();

      expect(nota.querySelector('.t')?.classList.contains('recortado')).toBe(false);
      expect(nota.querySelector('button.mas')?.textContent?.trim()).toBe('Ver menos');
    });

    it('conCincoCandidatosMuestraTresYVerDosMas', () => {
      const f = crear('42', reclamo({ posiblesDuplicados: { candidatos: [1, 2, 3, 4, 5].map(cand) } }));
      const t = seccion(f, 'Posibles duplicados')!;

      expect(t.querySelectorAll('.dup-lista > li').length).toBe(3);
      expect(t.textContent).toContain('Hay 5 reclamos parecidos cerca');
      expect(t.querySelector('.dup-desc')?.getAttribute('title')).toContain('Descripción 1');

      boton(f, 'Ver 2 más').click();
      f.detectChanges();

      expect(t.querySelectorAll('.dup-lista > li').length).toBe(5);
      boton(f, 'Ver menos').click();
      f.detectChanges();
      expect(t.querySelectorAll('.dup-lista > li').length).toBe(3);
    });

    it('unReporteLargoSeAcortaYVerMasAbreUnaVentanaConTodo', () => {
      const descripcion = 'Pozo enorme. '.repeat(40).trim();
      const f = crear('42', reclamo({ descripcion, referencia: 'Frente a la panadería' }));
      const s = seccion(f, 'Qué reportó el vecino')!;
      expect(s.querySelector('.texto')?.classList.contains('corto')).toBe(true);

      const mas = s.querySelector<HTMLButtonElement>('button.mas')!;
      mas.focus();
      mas.click();
      f.detectChanges();

      const ventana = el(f).querySelector('app-dialogo dialog')!;
      expect(ventana.querySelector('h2')?.textContent).toBe('Qué reportó el vecino');
      expect(ventana.querySelector('.texto')?.textContent).toBe(descripcion);
      expect(ventana.querySelector('.texto')?.classList.contains('corto')).toBe(false);
      expect(ventana.textContent).toContain('Frente a la panadería');

      boton(f, 'Cerrar').click();
      f.detectChanges();
      expect(el(f).querySelector('app-dialogo')).toBeNull();
      expect(document.activeElement).toBe(mas);
    });

    it('unReclamoCortoNoTraeBotonesDeVerMas', () => {
      const f = crear('42', reclamo({ posiblesDuplicados: { candidatos: [{ ...cand(1), descripcion: 'Pozo' }, { ...cand(2), descripcion: 'Otro' }] } }));

      expect(el(f).querySelectorAll('button.mas').length).toBe(0);
      expect(boton(f, 'Ver menos')).toBeUndefined();
      expect(el(f).textContent).not.toContain('Ver historial completo');
      expect(el(f).textContent).not.toMatch(/Ver \d+ más/);
    });
  });
});
