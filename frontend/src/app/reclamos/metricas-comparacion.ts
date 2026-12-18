import { DECIMAL, ENTERO, numeroDeDias } from './metricas-formato';

// Comparación de un indicador con el período anterior (MC-102). El color nunca va solo: lleva flecha y texto.
// 'mejora' y 'empeora' dependen de qué es bueno para ese indicador; los recibidos son neutros (más reclamos no es ni bueno ni malo).
export type Sentido = 'mejora' | 'empeora' | 'igual' | 'neutro' | 'sin-datos';
export type TipoIndicador = 'recibidos' | 'resueltos' | 'tasa' | 'dias';

export interface Comparacion {
  sentido: Sentido;
  flecha: '▲' | '▼' | '';
  // Lo que cambió ("12 %", "3", "6 puntos", "0,6 días"); "Sin datos" si falta alguno de los dos períodos.
  cambio: string;
  // Lo que acompaña al cambio ("contra 67 el período anterior", "más rápido que antes").
  detalle: string;
  // Texto para lectores de pantalla, que no ven el color ni la flecha.
  palabra: string;
}

const SIN_DATOS_ACTUAL: Comparacion = { sentido: 'sin-datos', flecha: '', cambio: 'Sin datos', detalle: '', palabra: '' };

function redondear(n: number): number {
  return Math.round(n * 10) / 10;
}

export function comparar(tipo: TipoIndicador, actual: number | null | undefined, anterior: number | null | undefined): Comparacion {
  if (actual === null || actual === undefined) {
    return SIN_DATOS_ACTUAL;
  }
  if (anterior === null || anterior === undefined) {
    return { sentido: 'sin-datos', flecha: '', cambio: 'Sin datos', detalle: 'del período anterior', palabra: '' };
  }
  const diferencia = redondear(actual - anterior);
  if (diferencia === 0) {
    return { sentido: 'igual', flecha: '', cambio: 'Sin cambios', detalle: 'igual que el período anterior', palabra: '' };
  }
  const sube = diferencia > 0;
  const flecha = sube ? '▲' : '▼';
  const absoluta = Math.abs(diferencia);

  if (tipo === 'recibidos' || tipo === 'resueltos') {
    const cambio = tipo === 'recibidos' && anterior > 0 ? `${DECIMAL.format(Math.abs((actual - anterior) / anterior) * 100)} %` : ENTERO.format(absoluta);
    const detalle = `contra ${ENTERO.format(anterior)} el período anterior`;
    if (tipo === 'recibidos') {
      return { sentido: 'neutro', flecha, cambio, detalle, palabra: sube ? 'Subió' : 'Bajó' };
    }
    return { sentido: sube ? 'mejora' : 'empeora', flecha, cambio, detalle, palabra: sube ? 'Mejoró' : 'Empeoró' };
  }
  if (tipo === 'tasa') {
    const cambio = `${DECIMAL.format(absoluta)} ${absoluta === 1 ? 'punto' : 'puntos'}`;
    return { sentido: sube ? 'mejora' : 'empeora', flecha, cambio, detalle: 'resueltos sobre recibidos', palabra: sube ? 'Mejoró' : 'Empeoró' };
  }
  // Tiempos: menos días es mejor.
  return {
    sentido: sube ? 'empeora' : 'mejora',
    flecha,
    cambio: `${numeroDeDias(absoluta)} días`,
    detalle: sube ? 'más lento que antes' : 'más rápido que antes',
    palabra: sube ? 'Empeoró' : 'Mejoró',
  };
}
