// Modelos del panel de reclamos del personal (MC-18), según docs/api/openapi.yaml ("Panel de reclamos").
import { EstadoReclamo, FotoReclamoDto, MotivoDescarte } from './modelos';
import { PrioridadPanelDto, PrioridadReclamoDto, ValorPrioridad } from './prioridad';

export interface AgenteDto {
  id: number;
  nombre: string;
}

// Lo que devuelve /api/panel/agentes: el agente y cuántos reclamos tiene en curso (asignados o en reparación).
export interface AgenteConCargaDto extends AgenteDto {
  enCurso: number;
}

export interface AsignarAgenteRequest {
  idAgente: number;
}

// "Marcos Díaz, 3 en curso"
// Con `actualId`, el agente que ya tiene el reclamo se marca: "Marcos Díaz (actual), 1 en curso".
export const textoDeAgenteConCarga = (a: AgenteConCargaDto, actualId?: number | null): string =>
  `${a.nombre}${a.id === actualId ? ' (actual)' : ''}, ${a.enCurso} en curso`;

export interface ReclamoPanelDto {
  numero: number;
  tipo: string;
  tipoNombre: string;
  estado: EstadoReclamo;
  descripcion: string;
  direccion: string | null;
  referencia: string | null;
  creadoEn: string;
  agente: AgenteDto | null;
  numeroOriginal: number | null;
  cantidadDuplicados: number;
  // MC-75: el vecino no pudo marcar el punto; hasta que el personal lo ubique en el mapa no se puede asignar.
  // Si falta (un servidor viejo) se toma como ubicado.
  ubicacionAConfirmar?: boolean;
  // MC-27: la prioridad efectiva. Si falta (un servidor viejo) se muestra como "Sin prioridad".
  prioridad?: PrioridadReclamoDto;
}

export interface PaginaReclamosPanelDto {
  reclamos: ReclamoPanelDto[];
  pagina: number;
  tamanio: number;
  total: number;
}

export interface PuntoReclamoDto {
  numero: number;
  estado: EstadoReclamo;
  tipo: string;
  latitud: number;
  longitud: number;
}

export interface MapaReclamosDto {
  puntos: PuntoReclamoDto[];
  recortado: boolean;
  // Reclamos con los mismos filtros que no tienen punto y por eso no aparecen en el mapa (MC-101).
  sinUbicar?: number;
}

export interface ResumenPanelDto {
  porEstado: Record<EstadoReclamo, number>;
  total: number;
  sinAsignar: number;
  sinAsignarMasAntiguo: string | null;
}

export interface CambioDeEstadoPanelDto {
  estadoAnterior: EstadoReclamo | null;
  estado: EstadoReclamo;
  fecha: string;
  usuarioNombre: string | null;
  observacion: string | null;
  // Desde MC-19: el agente que quedó asignado con este cambio y, si fue una reasignación, el que tenía antes.
  agente?: AgenteDto | null;
  agenteAnterior?: AgenteDto | null;
}

export interface DescartePanelDto {
  motivo: MotivoDescarte;
  observacion: string | null;
  numeroOriginal: number | null;
}

export interface ReclamoPanelDetalleDto {
  numero: number;
  tipo: string;
  tipoNombre: string;
  estado: EstadoReclamo;
  descripcion: string;
  referencia: string | null;
  direccion: string | null;
  latitud: number | null;
  longitud: number | null;
  // MC-75: sin punto (latitud nula).
  ubicacionAConfirmar?: boolean;
  creadoEn: string;
  vecinoNombre: string;
  agente: AgenteDto | null;
  fotos: FotoReclamoDto[];
  historial: CambioDeEstadoPanelDto[];
  descarte: DescartePanelDto | null;
  trabajoRealizado: string | null;
  duplicados: number[];
  sugerenciaIa: SugerenciaIaDto;
  posiblesDuplicados: PosiblesDuplicadosDto;
  prioridad?: PrioridadPanelDto;
}

// Aviso de posibles duplicados cercanos (MC-26, docs/api/openapi.yaml). Siempre viene; es una regla del servidor, sin IA.
export interface PosiblesDuplicadosDto {
  candidatos: PosibleDuplicadoDto[];
  marcadoNuevoPor?: string | null;
  marcadoNuevoEn?: string | null;
}

export interface PosibleDuplicadoDto {
  numero: number;
  estado: EstadoReclamo;
  distanciaMetros: number;
  creadoEn: string;
  direccion?: string | null;
  descripcion?: string;
}

// La sugerencia de tipo de la IA (docs/api/openapi.yaml, SugerenciaIaDto). La IA solo sugiere: decide el personal.
export interface SugerenciaIaDto {
  estado: 'HECHA' | 'NO_DISPONIBLE' | 'SIN_ANALIZAR';
  tipoSugerido?: string | null;
  tipoSugeridoNombre?: string | null;
  justificacion?: string | null;
  // MC-27: la prioridad que sugirió la IA (solo con HECHA).
  prioridadSugerida?: ValorPrioridad | null;
  coincide: boolean;
  decision?: 'ACEPTADA' | 'CORREGIDA' | null;
  tipoDecidido?: string | null;
  tipoDecididoNombre?: string | null;
  decididaPor?: string | null;
  decididaEn?: string | null;
}

export type EstadoDeCambio = Exclude<EstadoReclamo, 'DESCARTADO'>;

export interface CambioDeEstadoEnLoteRequest {
  numeros: number[];
  estado: EstadoDeCambio;
  idAgente?: number | null;
}

export interface DescarteEnLoteRequest {
  numeros: number[];
  motivo: MotivoDescarte;
  observacion?: string | null;
  numeroOriginal?: number | null;
}

export interface OmitidoDto {
  numero: number;
  // El servidor puede sumar códigos nuevos: se muestra el `motivo` sea cual sea el código.
  codigo: string;
  motivo: string;
}

export interface ResultadoEnLoteDto {
  aplicados: number[];
  omitidos: OmitidoDto[];
}

// Lo mínimo que necesitan las ventanas de cambiar estado y descartar de cada reclamo.
export interface ReclamoElegido {
  numero: number;
  estado: EstadoReclamo;
}

export const MAX_OBSERVACION = 300;
export const ESTADOS_CERRADOS: readonly EstadoReclamo[] = ['RESUELTO', 'DESCARTADO'];
// Un reclamo en reparación tampoco se descarta (regla del servidor): primero se resuelve.
export const ESTADOS_NO_DESCARTABLES: readonly EstadoReclamo[] = ['EN_REPARACION', 'RESUELTO', 'DESCARTADO'];
export const sePuedeDescartar = (estado: EstadoReclamo): boolean => !ESTADOS_NO_DESCARTABLES.includes(estado);
export const ESTADOS_DE_CAMBIO: readonly EstadoDeCambio[] = ['RECIBIDO', 'ASIGNADO', 'EN_REPARACION', 'RESUELTO'];

// Métricas simples del panel (MC-21), según GET /api/panel/metricas.
export interface CantidadPorTipoDto {
  tipo: string;
  tipoNombre: string;
  cantidad: number;
}

export interface CantidadPorSemanaDto {
  desde: string;
  hasta: string;
  cantidad: number;
}

// MC-102: el período anterior del mismo largo. El contrato todavía puede nombrar la cantidad de recibidos como
// `reclamosDelPeriodo` (igual que en la raíz) o como `recibidos`; la pantalla acepta los dos.
export interface ResumenPeriodoDto {
  desde: string;
  hasta: string;
  reclamosDelPeriodo?: number;
  recibidos?: number;
  resueltos: number;
  tasaResolucion: number | null;
  medianaDiasHastaAsignar: number | null;
  medianaDiasHastaResolver: number | null;
}

export type TramoAntiguedad = '0-2' | '3-7' | '8-30' | 'MAS_30';

export interface PendientesDto {
  porEstado: { RECIBIDO: number; ASIGNADO: number; EN_REPARACION: number };
  porAntiguedad: { tramo: TramoAntiguedad; cantidad: number }[];
  masAntiguo: { numero: number; estado: string; dias: number } | null;
}

export interface ResolucionPorTipoDto {
  tipo: string;
  tipoNombre: string;
  resueltos: number;
  medianaDias: number | null;
}

export interface DescartePorMotivoDto {
  motivo: string;
  motivoNombre: string;
  cantidad: number;
}

export interface MetricasAgenteDto {
  id: number;
  nombre: string;
  enCurso: number;
  resueltos: number;
  medianaDiasReparacion: number | null;
}

export interface PrecisionIaDto {
  tipo: { aceptados: number; corregidos: number };
  prioridad: { iguales: number; distintas: number };
  duplicados: { vinculados: number; nuevos: number };
}

export interface MetricasDto {
  desde: string;
  hasta: string;
  dias: number;
  reclamosDelPeriodo: number;
  resueltos: number;
  tiempoPromedioResolucionHoras: number | null;
  sinAsignar: number;
  porTipo: CantidadPorTipoDto[];
  porSemana: CantidadPorSemanaDto[];
  // MC-102
  tasaResolucion: number | null;
  medianaDiasHastaAsignar: number | null;
  medianaDiasHastaResolver: number | null;
  anterior: ResumenPeriodoDto;
  pendientes: PendientesDto;
  resolucionPorTipo: ResolucionPorTipoDto[];
  descartesPorMotivo: DescartePorMotivoDto[];
  porAgente: MetricasAgenteDto[];
  ia: PrecisionIaDto;
}
