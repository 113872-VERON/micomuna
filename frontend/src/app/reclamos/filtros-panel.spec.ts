import { convertToParamMap } from '@angular/router';
import { diasDesde } from './estilo-estados';
import { DEFINICIONES_FILTROS, DIRECCION_INICIAL, SIN_FILTROS, aParamsDeApi, aQueryParams, buscarValido, definicionesActivas, hayFiltros, leerEstado } from './filtros-panel';

const leer = (params: Record<string, string>) => leerEstado(convertToParamMap(params));

describe('filtros del panel en la URL', () => {
  it('sinParametrosNoHayFiltrosYSeVeLaVistaConMapa', () => {
    expect(leer({})).toEqual({ filtros: SIN_FILTROS, vista: 'mapa', orden: 'numero', direccion: 'desc', pagina: 0, tamanio: 25 });
  });

  it('leeTodosLosFiltrosDeLaUrl', () => {
    const e = leer({ estado: 'ASIGNADO', tipo: 'BACHE', agente: '7', buscar: 'San Martín', vista: 'lista', pagina: '3' });
    expect(e.filtros).toEqual({ estado: 'ASIGNADO', prioridad: null, tipo: 'BACHE', agente: 7, buscar: 'San Martín', ubicacionAConfirmar: false });
    expect(e.vista).toBe('lista');
    // En la URL la página va desde 1; adentro, desde 0.
    expect(e.pagina).toBe(2);
  });

  it('loInvalidoSeIgnoraEnLugarDeRomper', () => {
    const e = leer({ estado: 'INVENTADO', tipo: 'xx', agente: 'abc', vista: 'otra', pagina: '-4' });
    expect(e).toEqual({ filtros: SIN_FILTROS, vista: 'mapa', orden: 'numero', direccion: 'desc', pagina: 0, tamanio: 25 });
    expect(leer({ pagina: '0' }).pagina).toBe(0);
    expect(leer({ pagina: 'x' }).pagina).toBe(0);
  });

  it('laBusquedaMuyLargaSeCorta', () => {
    expect(leer({ buscar: 'a'.repeat(300) }).filtros.buscar.length).toBe(100);
  });

  it('losParametrosDeLaUrlSoloLlevanLoQueSeUsa', () => {
    const q = aQueryParams({ filtros: { estado: 'RECIBIDO', prioridad: 'ALTA', tipo: null, agente: 5, buscar: '  luz  ', ubicacionAConfirmar: true }, vista: 'lista', orden: 'prioridad', direccion: 'asc', pagina: 1, tamanio: 25 });
    expect(q).toEqual({ estado: 'RECIBIDO', prioridad: 'ALTA', tipo: null, agente: 5, buscar: 'luz', ubicacionAConfirmar: 'true', vista: 'lista', orden: 'prioridad', direccion: 'asc', pagina: 2, tamanio: null });
    const limpio = aQueryParams({ filtros: SIN_FILTROS, vista: 'mapa', orden: 'numero', direccion: 'desc', pagina: 0, tamanio: 25 });
    expect(Object.values(limpio).every((v) => v === null)).toBe(true);
  });

  it('elTamanioDePaginaSoloAceptaLosValoresFijosYSeOmiteElPredeterminado', () => {
    expect(leer({ tamanio: '50' }).tamanio).toBe(50);
    expect(leer({ tamanio: '10' }).tamanio).toBe(10);
    expect(leer({ tamanio: '33' }).tamanio).toBe(25);
    expect(leer({ tamanio: 'x' }).tamanio).toBe(25);
    expect(aQueryParams({ ...leer({ tamanio: '50' }) })['tamanio']).toBe(50);
    expect(aQueryParams(leer({}))['tamanio']).toBeNull();
  });

  it('aLaApiSoloViajaLoQueElServidorAcepta', () => {
    expect(aParamsDeApi({ estado: 'ASIGNADO', prioridad: null, tipo: 'LUZ', agente: 3, buscar: ' 42 ', ubicacionAConfirmar: false })).toEqual({ estado: 'ASIGNADO', tipo: 'LUZ', agente: 3, buscar: '42' });
    // El resumen no lleva el estado.
    expect(aParamsDeApi({ estado: 'ASIGNADO', prioridad: null, tipo: null, agente: null, buscar: '', ubicacionAConfirmar: false }, false)).toEqual({});
    // Una sola letra no es una búsqueda válida: no se manda.
    expect(aParamsDeApi({ estado: null, prioridad: null, tipo: null, agente: null, buscar: 'a', ubicacionAConfirmar: false })).toEqual({});
  });

  it('buscarValidoAceptaNumerosYTextosDeDosACienCaracteres', () => {
    expect(buscarValido('7')).toBe('7');
    expect(buscarValido('ab')).toBe('ab');
    expect(buscarValido('a')).toBeNull();
    expect(buscarValido('   ')).toBeNull();
    expect(buscarValido('x'.repeat(101))).toBeNull();
  });

  it('hayFiltrosDetectaCualquierFiltro', () => {
    expect(hayFiltros(SIN_FILTROS)).toBe(false);
    expect(hayFiltros({ ...SIN_FILTROS, agente: 0 })).toBe(true);
    expect(hayFiltros({ ...SIN_FILTROS, buscar: ' x ' })).toBe(true);
    expect(hayFiltros({ ...SIN_FILTROS, ubicacionAConfirmar: true })).toBe(true);
  });
});

describe('diasDesde', () => {
  const ahora = new Date(2026, 10, 10, 9, 0);

  it('cuentaDiasDeCalendario', () => {
    expect(diasDesde(new Date(2026, 10, 5, 23, 0).toISOString(), ahora)).toBe(5);
    expect(diasDesde(new Date(2026, 10, 9, 23, 59).toISOString(), ahora)).toBe(1);
    expect(diasDesde(new Date(2026, 10, 10, 1, 0).toISOString(), ahora)).toBe(0);
  });

  it('unaFechaDelFuturoOInvalidaNoDaNegativos', () => {
    expect(diasDesde(new Date(2026, 10, 20).toISOString(), ahora)).toBe(0);
    expect(diasDesde('no es una fecha', ahora)).toBe(0);
  });
});

describe('orden de la lista del panel en la URL (MC-27)', () => {
  it('sinParametrosEsPorNumeroDeMayorAMenorYSeReconocenLosSeisOrdenes', () => {
    expect(leer({}).orden).toBe('numero');
    expect(leer({}).direccion).toBe('desc');
    for (const o of ['numero', 'tipo', 'estado', 'prioridad', 'agente', 'fecha']) {
      expect(leer({ orden: o }).orden).toBe(o);
    }
    expect(leer({ orden: 'inventado' }).orden).toBe('numero');
  });

  it('laDireccionSoloEsAscSiLaUrlLoDiceYLoInventadoEsDesc', () => {
    expect(leer({ orden: 'tipo', direccion: 'asc' }).direccion).toBe('asc');
    expect(leer({ orden: 'tipo', direccion: 'desc' }).direccion).toBe('desc');
    expect(leer({ orden: 'tipo', direccion: 'sur' }).direccion).toBe('desc');
  });

  it('enLaUrlNoVanLosValoresPredeterminados', () => {
    const base = { filtros: SIN_FILTROS, vista: 'mapa' as const, pagina: 0, tamanio: 25 };
    expect(aQueryParams({ ...base, orden: 'numero', direccion: 'desc' })).toMatchObject({ orden: null, direccion: null });
    expect(aQueryParams({ ...base, orden: 'numero', direccion: 'asc' })).toMatchObject({ orden: null, direccion: 'asc' });
    expect(aQueryParams({ ...base, orden: 'fecha', direccion: 'desc' })).toMatchObject({ orden: 'fecha', direccion: null });
    expect(aQueryParams({ ...base, orden: 'agente', direccion: 'asc' })).toMatchObject({ orden: 'agente', direccion: 'asc' });
  });

  it('cadaColumnaArrancaConSuDireccionInicial', () => {
    expect(DIRECCION_INICIAL).toEqual({ numero: 'desc', fecha: 'desc', prioridad: 'desc', tipo: 'asc', estado: 'asc', agente: 'asc' });
  });
});

describe('filtro por prioridad (MC-27)', () => {
  it('seLeeDeLaUrlSoloConLosCuatroValores', () => {
    for (const p of ['ALTA', 'MEDIA', 'BAJA', 'NINGUNA']) {
      expect(leer({ prioridad: p }).filtros.prioridad).toBe(p);
    }
    expect(leer({ prioridad: 'URGENTE' }).filtros.prioridad).toBeNull();
    expect(leer({}).filtros.prioridad).toBeNull();
  });

  it('vaALaUrlYALaApiComoLosOtrosFiltros', () => {
    const f = { ...SIN_FILTROS, prioridad: 'MEDIA' as const };
    expect(aParamsDeApi(f)).toEqual({ prioridad: 'MEDIA' });
    expect(aParamsDeApi(f, false)).toEqual({ prioridad: 'MEDIA' });
    expect(aParamsDeApi(f, true, false)).toEqual({ prioridad: 'MEDIA' });
    expect(aQueryParams({ filtros: f, vista: 'mapa', orden: 'numero', direccion: 'desc', pagina: 0, tamanio: 25 })['prioridad']).toBe('MEDIA');
  });

  it('cuentaComoFiltroTieneEtiquetaYSeQuita', () => {
    const f = { ...SIN_FILTROS, prioridad: 'ALTA' as const };
    expect(hayFiltros(f)).toBe(true);
    const activas = definicionesActivas(f);
    expect(activas.map((d) => d.clave)).toEqual(['prioridad']);
    const nombres = { estado: () => '', tipo: () => '', agente: () => '' };
    expect(activas[0].etiqueta(f, nombres)).toBe('Prioridad: Alta');
    expect(activas[0].etiqueta({ ...f, prioridad: 'NINGUNA' }, nombres)).toBe('Prioridad: Sin prioridad');
    expect(activas[0].quitar(f).prioridad).toBeNull();
    expect(DEFINICIONES_FILTROS.map((d) => d.clave)).toContain('prioridad');
  });
});

describe('ubicacionAConfirmar (MC-101)', () => {
  it('seLeeDeLaUrlSoloConTrue', () => {
    expect(leerEstado(convertToParamMap({ ubicacionAConfirmar: 'true' })).filtros.ubicacionAConfirmar).toBe(true);
    expect(leerEstado(convertToParamMap({ ubicacionAConfirmar: 'si' })).filtros.ubicacionAConfirmar).toBe(false);
    expect(leerEstado(convertToParamMap({})).filtros.ubicacionAConfirmar).toBe(false);
  });

  it('viajaALaApiSoloActivoYElMapaPuedeOmitirlo', () => {
    const f = { ...SIN_FILTROS, ubicacionAConfirmar: true };
    expect(aParamsDeApi(f)).toEqual({ ubicacionAConfirmar: 'true' });
    expect(aParamsDeApi(f, true, false)).toEqual({});
    expect(aParamsDeApi(SIN_FILTROS)).toEqual({});
  });
});
