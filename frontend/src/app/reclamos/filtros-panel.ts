import { ParamMap, Params } from '@angular/router';
import { EstadoReclamo } from './modelos';

// Los filtros del panel de reclamos. Viven en la URL (query params) para poder volver al mismo lugar.
export interface FiltrosPanel {
  estado: EstadoReclamo | null;
  tipo: string | null;
  agente: number | null;
  buscar: string;
  // MC-101: solo los reclamos sin punto en el mapa.
  ubicacionAConfirmar: boolean;
}

export type VistaPanel = 'mapa' | 'lista';

// Cómo se ordena la lista (MC-27): por N° (el más nuevo primero, lo predeterminado), por fecha de creación o por prioridad (Alta primero, sin prioridad al final).
export type OrdenPanel = 'numero' | 'fecha' | 'prioridad';

export interface EstadoDePantalla {
  filtros: FiltrosPanel;
  vista: VistaPanel;
  // En la URL va "fecha" o "prioridad"; numero es lo predeterminado y se omite.
  orden: OrdenPanel;
  // Desde 0 (en la URL va desde 1 y se omite la primera).
  pagina: number;
  // Cuántos reclamos por página: uno de TAMANIOS_PAGINA (en la URL se omite el predeterminado).
  tamanio: number;
}

export const TAMANIOS_PAGINA: readonly number[] = [10, 25, 50];
export const TAMANIO_PREDETERMINADO = 25;

const ESTADOS: readonly string[] = ['RECIBIDO', 'ASIGNADO', 'EN_REPARACION', 'RESUELTO', 'DESCARTADO'];
const TIPOS: readonly string[] = ['BACHE', 'LUZ', 'BASURA', 'ARBOL', 'AGUA', 'OTRO'];
export const MAX_BUSCAR = 100;

export const SIN_FILTROS: FiltrosPanel = { estado: null, tipo: null, agente: null, buscar: '', ubicacionAConfirmar: false };

// La búsqueda que el servidor acepta: un número, o un texto de 2 a 100 caracteres. Otra cosa no se manda.
export function buscarValido(texto: string): string | null {
  const t = texto.trim();
  if (/^\d{1,9}$/.test(t)) {
    return t;
  }
  return t.length >= 2 && t.length <= MAX_BUSCAR ? t : null;
}

// Lee la URL. Lo que no es válido (un estado inventado, una página negativa) se ignora en lugar de romper.
export function leerEstado(params: ParamMap): EstadoDePantalla {
  const estado = params.get('estado');
  const tipo = params.get('tipo');
  const agente = params.get('agente');
  const pagina = params.get('pagina');
  const tamanio = Number(params.get('tamanio'));
  return {
    filtros: {
      estado: estado && ESTADOS.includes(estado) ? (estado as EstadoReclamo) : null,
      tipo: tipo && TIPOS.includes(tipo) ? tipo : null,
      agente: agente && /^\d{1,15}$/.test(agente) ? Number(agente) : null,
      buscar: (params.get('buscar') ?? '').slice(0, MAX_BUSCAR),
      ubicacionAConfirmar: params.get('ubicacionAConfirmar') === 'true',
    },
    vista: params.get('vista') === 'lista' ? 'lista' : 'mapa',
    orden: ordenDe(params.get('orden')),
    pagina: pagina && /^\d{1,4}$/.test(pagina) && Number(pagina) >= 1 ? Number(pagina) - 1 : 0,
    tamanio: TAMANIOS_PAGINA.includes(tamanio) ? tamanio : TAMANIO_PREDETERMINADO,
  };
}

// Los query params de la URL: solo lo que se usa (null borra el parámetro al navegar con "merge").
export function aQueryParams(e: EstadoDePantalla): Params {
  return {
    estado: e.filtros.estado,
    tipo: e.filtros.tipo,
    agente: e.filtros.agente,
    buscar: e.filtros.buscar.trim() || null,
    ubicacionAConfirmar: e.filtros.ubicacionAConfirmar ? 'true' : null,
    vista: e.vista === 'lista' ? 'lista' : null,
    orden: e.orden !== 'numero' ? e.orden : null,
    pagina: e.pagina > 0 ? e.pagina + 1 : null,
    tamanio: e.tamanio !== TAMANIO_PREDETERMINADO ? e.tamanio : null,
  };
}

// Los parámetros que viajan a la API (sin la búsqueda inválida y sin valores vacíos).
// El mapa no lleva "ubicacionAConfirmar": devuelve los reclamos con punto y cuenta aparte los que no lo tienen.
export function aParamsDeApi(f: FiltrosPanel, incluirEstado = true, incluirUbicacion = true): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (incluirEstado && f.estado) {
    params['estado'] = f.estado;
  }
  if (f.tipo) {
    params['tipo'] = f.tipo;
  }
  if (f.agente !== null) {
    params['agente'] = f.agente;
  }
  const buscar = buscarValido(f.buscar);
  if (buscar) {
    params['buscar'] = buscar;
  }
  if (incluirUbicacion && f.ubicacionAConfirmar) {
    params['ubicacionAConfirmar'] = 'true';
  }
  return params;
}

export function hayFiltros(f: FiltrosPanel): boolean {
  return !!(f.estado || f.tipo || f.agente !== null || f.buscar.trim() || f.ubicacionAConfirmar);
}

// ---- Filtros del desplegable "Filtros" ----
// Cada filtro del desplegable se define acá una sola vez: cuándo está activo, cómo se llama su etiqueta y cómo se lo quita.
// La insignia del botón, las etiquetas de abajo y "Quitar filtros" salen de esta lista: para sumar un filtro nuevo se agrega
// una definición (y su campo en el desplegable). La búsqueda y el orden no son filtros del desplegable: no cuentan.
export type ClaveFiltro = 'estado' | 'tipo' | 'agente' | 'ubicacionAConfirmar';

// Cómo se muestra el valor de un filtro (el nombre del estado, del tipo o del agente viene de la pantalla).
export interface NombresFiltro {
  estado: (estado: EstadoReclamo) => string;
  tipo: (codigo: string) => string;
  agente: (id: number) => string;
}

export interface DefinicionFiltro {
  clave: ClaveFiltro;
  activo: (f: FiltrosPanel) => boolean;
  etiqueta: (f: FiltrosPanel, nombres: NombresFiltro) => string;
  quitar: (f: FiltrosPanel) => FiltrosPanel;
}

// En el orden en que aparecen las etiquetas.
export const DEFINICIONES_FILTROS: readonly DefinicionFiltro[] = [
  {
    clave: 'estado',
    activo: (f) => f.estado !== null,
    etiqueta: (f, n) => `Estado: ${n.estado(f.estado as EstadoReclamo)}`,
    quitar: (f) => ({ ...f, estado: null }),
  },
  {
    clave: 'tipo',
    activo: (f) => f.tipo !== null,
    etiqueta: (f, n) => `Tipo: ${n.tipo(f.tipo as string)}`,
    quitar: (f) => ({ ...f, tipo: null }),
  },
  {
    clave: 'agente',
    activo: (f) => f.agente !== null,
    etiqueta: (f, n) => `Agente: ${n.agente(f.agente as number)}`,
    quitar: (f) => ({ ...f, agente: null }),
  },
  {
    clave: 'ubicacionAConfirmar',
    activo: (f) => f.ubicacionAConfirmar,
    etiqueta: () => 'Ubicación a confirmar',
    quitar: (f) => ({ ...f, ubicacionAConfirmar: false }),
  },
];

// Los filtros del desplegable que están puestos (la búsqueda no entra).
export function definicionesActivas(f: FiltrosPanel): readonly DefinicionFiltro[] {
  return DEFINICIONES_FILTROS.filter((d) => d.activo(f));
}

// Quita todos los filtros del desplegable y deja la búsqueda como estaba.
export function sinFiltrosDelDesplegable(f: FiltrosPanel): FiltrosPanel {
  return DEFINICIONES_FILTROS.reduce((acc, d) => d.quitar(acc), f);
}

// Lo que no es "fecha" ni "prioridad" (ausente o inventado) es el orden predeterminado: por N°.
function ordenDe(valor: string | null): OrdenPanel {
  return valor === 'fecha' || valor === 'prioridad' ? valor : 'numero';
}
