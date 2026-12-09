import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../../auth/auth.service';
import { ComunaDto } from '../../../auth/modelos';
import { esteMes, hoyEnArgentina, ultimosDias } from '../../../reclamos/metricas-formato';
import { MetricasDto } from '../../../reclamos/modelos-panel';
import { Metricas } from './metricas';

const COMUNA: ComunaDto = { nombre: 'Salsipuedes', provincia: 'Córdoba', departamento: 'Colón', slug: 'salsipuedes-cordoba', tieneLogo: false, color: 'OCRE' };
const BASE = '/salsipuedes-cordoba/panel/metricas';
const RUTAS = [{ path: ':slug/panel/metricas', data: { comuna: COMUNA }, component: Metricas }];

const METRICAS: MetricasDto = {
  desde: '2026-11-09',
  hasta: '2026-12-08',
  dias: 30,
  reclamosDelPeriodo: 75,
  resueltos: 9,
  tiempoPromedioResolucionHoras: 5.2,
  sinAsignar: 7,
  porTipo: [
    { tipo: 'BACHE', tipoNombre: 'Bache o calle rota', cantidad: 10 },
    { tipo: 'LUZ', tipoNombre: 'Luz quemada', cantidad: 5 },
    { tipo: 'BASURA', tipoNombre: 'Basura acumulada', cantidad: 0 },
  ],
  porSemana: [
    { desde: '2026-11-09', hasta: '2026-11-15', cantidad: 3 },
    { desde: '2026-11-16', hasta: '2026-11-22', cantidad: 8 },
  ],
  tasaResolucion: 12,
  medianaDiasHastaAsignar: 1.8,
  medianaDiasHastaResolver: 6.2,
  anterior: { desde: '2026-10-10', hasta: '2026-11-08', reclamosDelPeriodo: 67, resueltos: 12, tasaResolucion: 18, medianaDiasHastaAsignar: 2.4, medianaDiasHastaResolver: 5.1 },
  pendientes: {
    porEstado: { RECIBIDO: 30, ASIGNADO: 19, EN_REPARACION: 8 },
    porAntiguedad: [
      { tramo: '0-2', cantidad: 14 },
      { tramo: '3-7', cantidad: 18 },
      { tramo: '8-30', cantidad: 21 },
      { tramo: 'MAS_30', cantidad: 4 },
    ],
    masAntiguo: { numero: 3, estado: 'RECIBIDO', dias: 41 },
  },
  resolucionPorTipo: [
    { tipo: 'LUZ', tipoNombre: 'Luz apagada', resueltos: 2, medianaDias: 3.2 },
    { tipo: 'BACHE', tipoNombre: 'Bache o calle rota', resueltos: 3, medianaDias: 9.5 },
    { tipo: 'BASURA', tipoNombre: 'Basura', resueltos: 0, medianaDias: null },
  ],
  descartesPorMotivo: [
    { motivo: 'DUPLICADO', motivoNombre: 'Duplicado', cantidad: 3 },
    { motivo: 'OTRO', motivoNombre: 'Otro motivo', cantidad: 2 },
  ],
  porAgente: [
    { id: 1, nombre: 'Silvia Luna', enCurso: 15, resueltos: 4, medianaDiasReparacion: 3.4 },
    { id: 2, nombre: 'Marcos Pereyra', enCurso: 12, resueltos: 0, medianaDiasReparacion: null },
  ],
  ia: { tipo: { aceptados: 41, corregidos: 6 }, prioridad: { iguales: 33, distintas: 14 }, duplicados: { vinculados: 4, nuevos: 5 } },
};

describe('Métricas', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(RUTAS, withComponentInputBinding(), withRouterConfig({ paramsInheritanceStrategy: 'always' })), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).guardarSesion({
      token: 'tk',
      usuario: { id: 1, nombre: 'Marta Gil', correo: 'marta@correo.com', rol: 'ADMINISTRATIVO', comunaSlug: 'salsipuedes-cordoba' },
    });
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => http.verify());

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const texto = (n: Element | null = el()) => n?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  // Como texto(), pero separa los elementos con un espacio (cada celda, cada número) y deja afuera la ayuda emergente.
  const plano = (n: Element | null) => {
    if (!n) {
      return '';
    }
    const copia = n.cloneNode(true) as HTMLElement;
    copia.querySelectorAll('app-ayuda-info').forEach((a) => a.remove());
    return copia.innerHTML.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').trim();
  };
  const url = () => TestBed.inject(Router).url;
  const pedido = () => http.expectOne((p) => p.url === '/api/panel/metricas');
  const boton = (nombre: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === nombre) as HTMLButtonElement;
  const campo = (id: string) => el().querySelector(`#${id}`) as HTMLInputElement;
  const kpi = (clave: string) => el().querySelector(`.kpi[data-clave="${clave}"]`) as HTMLElement;
  const seccion = (id: string) => el().querySelector(`section[aria-labelledby="${id}"]`) as HTMLElement;

  async function esperar(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function abrir(query = '', datos: MetricasDto = METRICAS): Promise<TestRequest> {
    await harness.navigateByUrl(BASE + query);
    const p = pedido();
    p.flush(datos);
    harness.detectChanges();
    return p;
  }

  function elegirPeriodo(valor: string): void {
    const s = el().querySelector('#periodo') as HTMLSelectElement;
    s.value = valor;
    s.dispatchEvent(new Event('change'));
    harness.detectChanges();
  }

  function escribir(id: string, valor: string): void {
    const c = campo(id);
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  describe('al abrir y el período', () => {
    it('sinFechasPideLosUltimos30DiasAlServidorYElSelectorDiceUltimos30Dias', async () => {
      const p = await abrir();

      expect(p.request.params.keys()).toEqual([]);
      const s = el().querySelector('#periodo') as HTMLSelectElement;
      expect(s.value).toBe('30');
      expect(Array.from(s.options).map((o) => o.textContent?.trim())).toEqual(['Últimos 30 días', 'Últimos 7 días', 'Este mes', 'Personalizado…']);
      expect(texto(el().querySelector('.nota'))).toBe('Del 9/11 al 8/12/2026, comparado con los 30 días anteriores (10/10 al 8/11).');
    });

    it('elegirUltimos7DiasPideEsasFechasAlServidorYLasPoneEnLaUrl', async () => {
      await abrir();
      const { desde, hasta } = ultimosDias(7, hoyEnArgentina());

      elegirPeriodo('7');
      await esperar();

      expect(url()).toContain(`desde=${desde}`);
      const p = pedido();
      expect(p.request.params.get('desde')).toBe(desde);
      expect(p.request.params.get('hasta')).toBe(hasta);
      p.flush({ ...METRICAS, desde, hasta, dias: 7 });
      harness.detectChanges();
      expect((el().querySelector('#periodo') as HTMLSelectElement).value).toBe('7');
    });

    it('elegirEsteMesPideDesdeElPrimeroDelMesHastaHoy', async () => {
      await abrir();
      const { desde, hasta } = esteMes(hoyEnArgentina());

      elegirPeriodo('mes');
      await esperar();

      const p = pedido();
      expect(p.request.params.get('desde')).toBe(desde);
      expect(p.request.params.get('hasta')).toBe(hasta);
      expect(desde.endsWith('-01')).toBe(true);
      p.flush({ ...METRICAS, desde, hasta });
      harness.detectChanges();
      expect((el().querySelector('#periodo') as HTMLSelectElement).value).toBe('mes');
    });

    it('elegirUltimos30DiasTambienPoneLasFechas', async () => {
      await abrir('?desde=2026-10-01&hasta=2026-11-03');
      const { desde, hasta } = ultimosDias(30, hoyEnArgentina());

      elegirPeriodo('30');
      await esperar();

      expect(url()).toContain(`desde=${desde}`);
      expect(pedido().request.params.get('hasta')).toBe(hasta);
    });

    it('personalizadoMuestraDesdeYHastaYElPeriodoEscritoViajaEnLaLlamada', async () => {
      await abrir();
      expect(campo('desde')).toBeNull();

      elegirPeriodo('personalizado');
      escribir('desde', '2026-09-01');
      escribir('hasta', '2026-09-30');
      boton('Ver métricas').click();
      await esperar();

      expect(url()).toBe(`${BASE}?desde=2026-09-01&hasta=2026-09-30`);
      const p = pedido();
      expect(p.request.params.get('desde')).toBe('2026-09-01');
      expect(p.request.params.get('hasta')).toBe('2026-09-30');
      p.flush({ ...METRICAS, desde: '2026-09-01', hasta: '2026-09-30' });
      harness.detectChanges();
      expect((el().querySelector('#periodo') as HTMLSelectElement).value).toBe('personalizado');
    });

    it('lasFechasDeLaUrlSePidenYSeMuestranComoPersonalizado', async () => {
      const p = await abrir('?desde=2026-10-01&hasta=2026-11-03');

      expect(p.request.params.get('desde')).toBe('2026-10-01');
      expect(p.request.params.get('hasta')).toBe('2026-11-03');
      expect((el().querySelector('#periodo') as HTMLSelectElement).value).toBe('personalizado');
      expect(campo('desde').value).toBe('2026-10-01');
      expect(campo('hasta').value).toBe('2026-11-03');
    });
  });

  describe('indicadores', () => {
    it('muestraLosCincoConSuNumeroYSuComparacion', async () => {
      await abrir();

      const items = Array.from(el().querySelectorAll('.kpi')).map((k) => plano(k));
      expect(items).toEqual([
        'Reclamos recibidos 75 Subió: ▲ 11,9 % contra 67 el período anterior',
        'Resueltos 9 Empeoró: ▼ 3 contra 12 el período anterior',
        'Tasa de resolución 12 % Empeoró: ▼ 6 puntos resueltos sobre recibidos',
        'Hasta asignar (mediana) 1,8 días Mejoró: ▼ 0,6 días más rápido que antes',
        'Hasta resolver (mediana) 6,2 días Empeoró: ▲ 1,1 días más lento que antes',
      ]);
    });

    it('mejoraEnVerdeYEmpeoraEnRojoYLosRecibidosVanNeutros', async () => {
      await abrir();

      const clase = (clave: string) => kpi(clave).querySelector('.cambio')!.className;
      expect(clase('recibidos')).toContain('neutro');
      expect(clase('resueltos')).toContain('empeora'); // 9 contra 12: menos resueltos es peor
      expect(clase('tasa')).toContain('empeora');
      expect(clase('asignar')).toContain('mejora'); // menos días es mejor
      expect(clase('resolver')).toContain('empeora');
    });

    it('conMasResueltosYMenosDiasTodoMejora', async () => {
      await abrir('', {
        ...METRICAS,
        resueltos: 20,
        tasaResolucion: 30,
        medianaDiasHastaResolver: 4,
      });

      const clase = (clave: string) => kpi(clave).querySelector('.cambio')!.className;
      expect(clase('resueltos')).toContain('mejora');
      expect(clase('tasa')).toContain('mejora');
      expect(clase('resolver')).toContain('mejora');
      expect(plano(kpi('resolver'))).toContain('▼ 1,1 días más rápido que antes');
    });

    it('conValoresIgualesDiceSinCambios', async () => {
      await abrir('', { ...METRICAS, resueltos: 12 });

      expect(kpi('resueltos').querySelector('.cambio')!.className).toContain('igual');
      expect(plano(kpi('resueltos'))).toContain('Sin cambios');
    });

    it('sinDatosEnElPeriodoDiceSinDatosYNoComparaConNada', async () => {
      await abrir('', { ...METRICAS, tasaResolucion: null, medianaDiasHastaAsignar: null });

      expect(plano(kpi('tasa'))).toContain('Sin datos');
      expect(kpi('tasa').querySelector('.cambio')!.className).toContain('sin-datos');
      expect(plano(kpi('asignar'))).not.toContain('días más');
      expect(plano(kpi('asignar'))).toContain('Sin datos');
    });

    it('sinDatosEnElPeriodoAnteriorLoDiceSinInventarUnaFlecha', async () => {
      await abrir('', { ...METRICAS, anterior: { ...METRICAS.anterior, medianaDiasHastaResolver: null } });

      expect(plano(kpi('resolver'))).toContain('6,2 días');
      expect(plano(kpi('resolver'))).toContain('Sin datos del período anterior');
      expect(kpi('resolver').querySelector('.cambio [aria-hidden="true"]')).toBeNull();
    });

    it('aceptaElNombreRecibidosEnElPeriodoAnterior', async () => {
      const { reclamosDelPeriodo: _omitido, ...resto } = METRICAS.anterior;
      await abrir('', { ...METRICAS, anterior: { ...resto, recibidos: 67 } });

      expect(plano(kpi('recibidos'))).toContain('contra 67 el período anterior');
    });

    it('lasMedianasLlevanUnDecimalYLaPalabraDias', async () => {
      await abrir('', { ...METRICAS, medianaDiasHastaAsignar: 2 });

      expect(plano(kpi('asignar'))).toContain('2,0 días');
    });

    it('lasMedianasTienenUnaAyudaQueExplicaQueEsLaMediana', async () => {
      await abrir();

      const ayuda = kpi('asignar').querySelector('app-ayuda-info [role="tooltip"]');
      expect(ayuda?.textContent).toContain('mediana');
    });
  });

  describe('pendientes de hoy', () => {
    it('lasTresPartesLlevanRotuloYCantidadEnLaLeyenda', async () => {
      await abrir();

      expect(texto(seccion('t-pend').querySelector('.bajada'))).toBe('57 reclamos abiertos, sin contar resueltos ni descartados.');
      const leyenda = Array.from(seccion('t-pend').querySelectorAll('.leyenda li')).map((l) => plano(l));
      expect(leyenda).toEqual(['Recibidos 30', 'Asignados 19', 'En reparación 8']);
      const tips = Array.from(seccion('t-pend').querySelectorAll('.apilada [data-tip]')).map((d) => d.getAttribute('data-tip'));
      expect(tips).toEqual(['Recibidos: 30 (53 %)', 'Asignados: 19 (33 %)', 'En reparación: 8 (14 %)']);
    });

    it('usaLosColoresDelBocetoYLaBarraEsDecorativa', async () => {
      await abrir();

      expect(seccion('t-pend').querySelector('.apilada')?.getAttribute('aria-hidden')).toBe('true');
      expect(seccion('t-pend').querySelector('.seg.recibido')).not.toBeNull();
      expect(seccion('t-pend').querySelector('.seg.asignado')).not.toBeNull();
      expect(seccion('t-pend').querySelector('.seg.reparacion')).not.toBeNull();
    });

    it('sinPendientesLoDiceYNoDibujaPartes', async () => {
      await abrir('', { ...METRICAS, pendientes: { porEstado: { RECIBIDO: 0, ASIGNADO: 0, EN_REPARACION: 0 }, porAntiguedad: METRICAS.pendientes.porAntiguedad.map((t) => ({ ...t, cantidad: 0 })), masAntiguo: null } });

      expect(texto(seccion('t-pend').querySelector('.bajada'))).toBe('No hay reclamos abiertos.');
      expect(seccion('t-pend').querySelectorAll('.apilada .seg').length).toBe(0);
      expect(seccion('t-ant').querySelector('.alerta')).toBeNull();
    });
  });

  describe('antigüedad y el reclamo más viejo', () => {
    it('lasCuatroColumnasTraenSuCantidad', async () => {
      await abrir();

      const filas = Array.from(seccion('t-ant').querySelectorAll('tbody tr')).map((tr) => plano(tr));
      expect(filas).toEqual(['0 a 2 días 14', '3 a 7 días 18', '8 a 30 días 21', 'Más de 30 días 4']);
    });

    it('elAvisoDelMasAntiguoEnlazaASuDetalleEnElPanel', async () => {
      await abrir();

      const aviso = seccion('t-ant').querySelector('.alerta')!;
      expect(texto(aviso)).toBe('El más viejo es el N° 3: lleva 41 días recibido y sin asignar.');
      const enlace = aviso.querySelector('a')!;
      expect(enlace.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/reclamos/3');
    });

    it('conUnDiaYEnReparacionHablaEnSingularYConElEstado', async () => {
      await abrir('', { ...METRICAS, pendientes: { ...METRICAS.pendientes, masAntiguo: { numero: 12, estado: 'EN_REPARACION', dias: 1 } } });

      expect(texto(seccion('t-ant').querySelector('.alerta'))).toBe('El más viejo es el N° 12: lleva 1 día en reparación.');
    });
  });

  describe('barras', () => {
    it('resolucionPorTipoVaDeMayorAMenorYLosSinResueltosAlFinal', async () => {
      await abrir();

      const filas = Array.from(seccion('t-tipo').querySelectorAll('.barras li')).map((li) => plano(li));
      expect(filas).toEqual(['Bache o calle rota 9,5 días', 'Luz apagada 3,2 días', 'Basura Sin datos']);
      expect(seccion('t-tipo').querySelectorAll('.barras .val').length).toBe(2);
    });

    it('descartesPorMotivoMuestraElTotalYLasBarras', async () => {
      await abrir();

      expect(texto(seccion('t-desc').querySelector('.bajada'))).toBe('5 descartados en el período.');
      expect(Array.from(seccion('t-desc').querySelectorAll('.barras li')).map((li) => plano(li))).toEqual(['Duplicado 3', 'Otro motivo 2']);
    });

    it('sinDescartesLoDiceEnVezDeUnGraficoVacio', async () => {
      await abrir('', { ...METRICAS, descartesPorMotivo: [{ motivo: 'DUPLICADO', motivoNombre: 'Duplicado', cantidad: 0 }] });

      expect(texto(seccion('t-desc').querySelector('.bajada'))).toBe('No hubo descartes en el período.');
      expect(seccion('t-desc').querySelector('.barras')).toBeNull();
    });

    it('recibidosPorTipoYPorSemanaSeMantienen', async () => {
      await abrir();

      expect(Array.from(seccion('t-cant').querySelectorAll('.barras li')).map((li) => plano(li))).toEqual(['Bache o calle rota 10', 'Luz quemada 5', 'Basura acumulada 0']);
      expect(Array.from(seccion('t-sem').querySelectorAll('tbody tr')).map((tr) => plano(tr))).toEqual(['Semana del 9/11 al 15/11 3', 'Semana del 16/11 al 22/11 8']);
    });

    it('losNombresSeMuestranComoTextoPlano', async () => {
      await abrir('', { ...METRICAS, porTipo: [{ tipo: 'X', tipoNombre: '<img src=x onerror=alert(1)>', cantidad: 1 }] });

      expect(el().querySelector('.card img')).toBeNull();
      expect(texto()).toContain('<img src=x onerror=alert(1)>');
    });
  });

  describe('agentes', () => {
    it('latablaTraeEnCursoResueltosYMedianaConSinDatosCuandoFalta', async () => {
      await abrir();

      const filas = Array.from(seccion('t-ag').querySelectorAll('tbody tr')).map((tr) => plano(tr));
      expect(filas).toEqual(['Silvia Luna 15 4 3,4 días', 'Marcos Pereyra 12 0 Sin datos']);
      expect(seccion('t-ag').querySelectorAll('.mini').length).toBe(2);
    });

    it('sinAgentesLoDice', async () => {
      await abrir('', { ...METRICAS, porAgente: [] });

      expect(texto(seccion('t-ag'))).toContain('Todavía no hay agentes en la comuna.');
      expect(seccion('t-ag').querySelector('table')).toBeNull();
    });
  });

  describe('precisión de la IA', () => {
    it('muestraElPorcentajeLaBarraYElDetalleEnTexto', async () => {
      await abrir();

      const props = Array.from(seccion('t-ia').querySelectorAll('.prop')).map((p) => plano(p));
      expect(props).toEqual([
        'Tipo de problema aceptado 87 % 41 de 47 sugerencias; el personal corrigió 6.',
        'Prioridad igual a la que fijó el personal 70 % 33 de 47; en 14 el personal eligió otra.',
        'Posibles duplicados que eran duplicados 44 % De 9 avisos, 4 se vincularon y 5 se marcaron como reclamo nuevo.',
      ]);
      expect(seccion('t-ia').querySelector('.pista')?.getAttribute('aria-hidden')).toBe('true');
    });

    it('sinSugerenciasDiceSinDatosYNoDivideEnCero', async () => {
      await abrir('', { ...METRICAS, ia: { tipo: { aceptados: 0, corregidos: 0 }, prioridad: { iguales: 0, distintas: 0 }, duplicados: { vinculados: 0, nuevos: 0 } } });

      const props = Array.from(seccion('t-ia').querySelectorAll('.prop .t b')).map((b) => plano(b));
      expect(props).toEqual(['Sin datos', 'Sin datos', 'Sin datos']);
    });
  });

  describe('accesibilidad de los gráficos', () => {
    it('cadaGraficoEsDecorativoYTraeUnaTablaConLosMismosDatos', async () => {
      await abrir();

      for (const id of ['t-ant', 't-tipo', 't-desc', 't-sem', 't-cant']) {
        const s = seccion(id);
        const grafico = s.querySelector('.barras, .cols')!;
        expect(grafico.getAttribute('aria-hidden')).toBe('true');
        expect(s.querySelector('table caption')).not.toBeNull();
        expect(s.querySelectorAll('table tbody tr').length).toBeGreaterThan(0);
      }
      const tipo = Array.from(seccion('t-cant').querySelectorAll('tbody tr')).map((tr) => plano(tr));
      expect(tipo).toEqual(['Bache o calle rota 10', 'Luz quemada 5', 'Basura acumulada 0']);
    });

    it('lasMarcasTraenSuValorParaElMouse', async () => {
      await abrir();

      expect(seccion('t-ant').querySelector('.col')?.getAttribute('data-tip')).toBe('0 a 2 días: 14');
      expect(seccion('t-tipo').querySelector('li')?.getAttribute('data-tip')).toBe('Bache o calle rota: 9,5 días (3 resueltos)');
    });

    it('losCambiosDeLosIndicadoresSeLeenEnPalabrasNoSoloPorColor', async () => {
      await abrir();

      expect(plano(kpi('resueltos'))).toContain('Empeoró');
      expect(plano(kpi('asignar'))).toContain('Mejoró');
      expect(kpi('asignar').querySelector('.cambio [aria-hidden="true"]')?.textContent).toBe('▼');
    });
  });

  describe('estado vacío', () => {
    it('sinReclamosEnElPeriodoLoDiceYNoDibujaLosGraficosDeRecibidos', async () => {
      await abrir('', { ...METRICAS, reclamosDelPeriodo: 0, resueltos: 0, porTipo: [], porSemana: [] });

      expect(texto()).toContain('No hubo reclamos en este período');
      expect(el().querySelector('section[aria-labelledby="t-sem"]')).toBeNull();
      expect(el().querySelectorAll('.kpi').length).toBe(5);
    });
  });

  describe('validación antes de pedir', () => {
    it('desdePosteriorAHastaEnLosCamposNoLlamaAlServidorNiCambiaLaUrl', async () => {
      await abrir('?desde=2026-10-01&hasta=2026-11-03');

      escribir('desde', '2026-11-10');
      escribir('hasta', '2026-11-01');
      boton('Ver métricas').click();
      await esperar();

      expect(el().querySelector('#error-fechas')?.textContent?.trim()).toBe('La fecha «desde» tiene que ser anterior o igual a «hasta».');
      expect(campo('desde').getAttribute('aria-invalid')).toBe('true');
      expect(url()).toBe(`${BASE}?desde=2026-10-01&hasta=2026-11-03`);
      http.expectNone((p) => p.url === '/api/panel/metricas');
    });

    it('masDe366DiasNoLlamaAlServidorYLoAvisa', async () => {
      await abrir();
      elegirPeriodo('personalizado');

      escribir('desde', '2025-01-01');
      escribir('hasta', '2026-11-03');
      boton('Ver métricas').click();
      await esperar();

      expect(el().querySelector('#error-fechas')?.textContent).toContain('366 días');
      http.expectNone((p) => p.url === '/api/panel/metricas');
    });

    it('faltandoUnaFechaPideLasDos', async () => {
      await abrir();
      elegirPeriodo('personalizado');

      escribir('hasta', '');
      boton('Ver métricas').click();
      await esperar();

      expect(el().querySelector('#error-fechas')?.textContent).toContain('Elegí las dos fechas');
      http.expectNone((p) => p.url === '/api/panel/metricas');
    });

    it('unaUrlConDesdePosteriorAHastaTampocoLlamaAlServidor', async () => {
      await harness.navigateByUrl(`${BASE}?desde=2026-11-10&hasta=2026-11-01`);
      harness.detectChanges();

      http.expectNone((p) => p.url === '/api/panel/metricas');
      expect(el().querySelector('#error-fechas')?.textContent).toContain('anterior o igual');
      expect(el().querySelector('.kpis')).toBeNull();
    });

    it('unaUrlConSoloUnaFechaPideLasDosSinLlamarAlServidor', async () => {
      await harness.navigateByUrl(`${BASE}?desde=2026-11-01`);
      harness.detectChanges();

      http.expectNone((p) => p.url === '/api/panel/metricas');
      expect(el().querySelector('#error-fechas')?.textContent).toContain('Elegí las dos fechas');
    });

    it('unaUrlConFechasRarasNoRompe', async () => {
      await harness.navigateByUrl(`${BASE}?desde=<b>hola</b>&hasta=2026-13-45`);
      harness.detectChanges();

      http.expectNone((p) => p.url === '/api/panel/metricas');
      expect(el().querySelector('#error-fechas')?.textContent).toContain('no es válida');
    });

    it('corregirLasFechasDespuesDelErrorVuelveAPedir', async () => {
      await harness.navigateByUrl(`${BASE}?desde=2026-11-10&hasta=2026-11-01`);
      harness.detectChanges();

      escribir('desde', '2026-10-01');
      escribir('hasta', '2026-11-01');
      boton('Ver métricas').click();
      await esperar();

      expect(el().querySelector('#error-fechas')).toBeNull();
      pedido().flush({ ...METRICAS, desde: '2026-10-01', hasta: '2026-11-01', dias: 32 });
      harness.detectChanges();
      expect(texto(el().querySelector('.nota'))).toContain('Del 1/10 al 1/11/2026, comparado con los 32 días anteriores');
    });
  });

  describe('errores del servidor', () => {
    it('muestraElMensajeDelServidorEnUnaAlerta', async () => {
      await harness.navigateByUrl(`${BASE}?desde=2026-10-01&hasta=2026-11-03`);
      pedido().flush({ codigo: 'FECHAS_INVALIDAS', detail: 'La fecha desde no puede ser posterior a hasta.' }, { status: 400, statusText: 'Bad Request' });
      harness.detectChanges();

      expect(el().querySelector('.caja-error')?.textContent).toContain('La fecha desde no puede ser posterior a hasta.');
      expect(el().querySelector('.kpis')).toBeNull();
    });

    it('unaFallaDeRedOfreceReintentar', async () => {
      await harness.navigateByUrl(BASE);
      pedido().flush(null, { status: 500, statusText: 'Error' });
      harness.detectChanges();

      expect(texto()).toContain('No pudimos cargar las métricas');
      boton('Reintentar').click();
      harness.detectChanges();
      pedido().flush(METRICAS);
      harness.detectChanges();

      expect(el().querySelectorAll('.kpi').length).toBe(5);
    });
  });
});
