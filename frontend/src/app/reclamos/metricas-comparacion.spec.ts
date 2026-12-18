import { comparar } from './metricas-comparacion';

describe('comparar con el período anterior', () => {
  it('losRecibidosSubenOBajanSiempreNeutrosYEnPorcentaje', () => {
    expect(comparar('recibidos', 75, 67)).toEqual({ sentido: 'neutro', flecha: '▲', cambio: '11,9 %', detalle: 'contra 67 el período anterior', palabra: 'Subió' });
    expect(comparar('recibidos', 50, 100)).toMatchObject({ sentido: 'neutro', flecha: '▼', cambio: '50 %' });
  });

  it('recibidosContraCeroUsaLaDiferenciaEnVezDeDividirPorCero', () => {
    expect(comparar('recibidos', 5, 0)).toMatchObject({ flecha: '▲', cambio: '5', detalle: 'contra 0 el período anterior' });
  });

  it('masResueltosMejoranYMenosEmpeoran', () => {
    expect(comparar('resueltos', 15, 12)).toMatchObject({ sentido: 'mejora', flecha: '▲', cambio: '3' });
    expect(comparar('resueltos', 9, 12)).toMatchObject({ sentido: 'empeora', flecha: '▼', cambio: '3' });
  });

  it('laTasaSeCompararEnPuntosConSingular', () => {
    expect(comparar('tasa', 12, 18)).toMatchObject({ sentido: 'empeora', cambio: '6 puntos', detalle: 'resueltos sobre recibidos' });
    expect(comparar('tasa', 19, 18)).toMatchObject({ sentido: 'mejora', cambio: '1 punto' });
  });

  it('losTiemposMejoranCuandoBajan', () => {
    expect(comparar('dias', 1.8, 2.4)).toMatchObject({ sentido: 'mejora', flecha: '▼', cambio: '0,6 días', detalle: 'más rápido que antes' });
    expect(comparar('dias', 6.2, 5.1)).toMatchObject({ sentido: 'empeora', flecha: '▲', cambio: '1,1 días', detalle: 'más lento que antes' });
  });

  it('unaDiferenciaQueRedondeaACeroEsIgual', () => {
    expect(comparar('dias', 2.04, 2)).toMatchObject({ sentido: 'igual', flecha: '', cambio: 'Sin cambios' });
    expect(comparar('resueltos', 3, 3).sentido).toBe('igual');
  });

  it('conNullEnAlgunoDeLosDosPeriodosEsSinDatos', () => {
    expect(comparar('tasa', null, 18)).toMatchObject({ sentido: 'sin-datos', cambio: 'Sin datos', flecha: '' });
    expect(comparar('tasa', 12, null)).toMatchObject({ sentido: 'sin-datos', detalle: 'del período anterior', flecha: '' });
    expect(comparar('dias', null, null).sentido).toBe('sin-datos');
  });
});
