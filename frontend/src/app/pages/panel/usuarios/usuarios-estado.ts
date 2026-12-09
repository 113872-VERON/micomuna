import { ParamMap, Params } from '@angular/router';
import { EstadoUsuario, NOMBRES_ROL, RolDeComuna } from '../../../auth/modelos';

// Lo que define qué se ve en la lista de usuarios. Vive en la URL (así se puede volver atrás, recargar o compartir el enlace).
export type OrdenUsuarios = 'nombre' | 'correo' | 'rol' | 'estado' | 'creadoEn';
export type DireccionUsuarios = 'asc' | 'desc';

export interface EstadoLista {
  buscar: string;
  rol: RolDeComuna | null;
  estado: EstadoUsuario | null;
  orden: OrdenUsuarios;
  direccion: DireccionUsuarios;
  // Desde 0 (en la URL se muestra desde 1).
  pagina: number;
  tamanio: number;
}

export const ROLES_FILTRO: readonly RolDeComuna[] = ['VECINO', 'AGENTE', 'ADMINISTRATIVO', 'ADMIN_COMUNA'];
export const ESTADOS_FILTRO: readonly EstadoUsuario[] = ['ACTIVO', 'PENDIENTE', 'INACTIVO'];
export const ORDENES: readonly OrdenUsuarios[] = ['nombre', 'correo', 'rol', 'estado', 'creadoEn'];
// Las columnas que se ordenan con los títulos de la tabla ("Alta" no se muestra).
export const ORDENES_VISIBLES: readonly OrdenUsuarios[] = ['nombre', 'correo', 'rol', 'estado'];
export const NOMBRE_ORDEN: Record<OrdenUsuarios, string> = { nombre: 'Nombre', correo: 'Correo', rol: 'Rol', estado: 'Estado', creadoEn: 'Alta' };
export const TAMANIOS_PAGINA: readonly number[] = [10, 25, 50];
export const TAMANIO_PREDETERMINADO = 25;
export const ORDEN_PREDETERMINADO: OrdenUsuarios = 'nombre';
export const MIN_BUSCAR = 2;
export const MAX_BUSCAR = 100;

export const ESTADO_INICIAL: EstadoLista = {
  buscar: '',
  rol: null,
  estado: null,
  orden: ORDEN_PREDETERMINADO,
  direccion: 'asc',
  pagina: 0,
  tamanio: TAMANIO_PREDETERMINADO,
};

// La búsqueda que el servidor acepta: de 2 a 100 caracteres. Otra cosa no se manda.
export function buscarValido(texto: string): string | null {
  const t = texto.trim();
  return t.length >= MIN_BUSCAR && t.length <= MAX_BUSCAR ? t : null;
}

// Lee la URL. Lo que no es válido (un rol inventado, una página negativa) se ignora en lugar de romper.
export function leerEstado(params: ParamMap): EstadoLista {
  const rol = params.get('rol');
  const estado = params.get('estado');
  const orden = params.get('orden');
  const direccion = params.get('direccion');
  const pagina = Number(params.get('pagina'));
  const tamanio = Number(params.get('tamanio'));
  const buscar = (params.get('buscar') ?? '').trim();
  return {
    buscar: buscar.length <= MAX_BUSCAR ? buscar : '',
    rol: rol && (ROLES_FILTRO as readonly string[]).includes(rol) ? (rol as RolDeComuna) : null,
    estado: estado && (ESTADOS_FILTRO as readonly string[]).includes(estado) ? (estado as EstadoUsuario) : null,
    orden: orden && (ORDENES as readonly string[]).includes(orden) ? (orden as OrdenUsuarios) : ORDEN_PREDETERMINADO,
    direccion: direccion === 'desc' ? 'desc' : 'asc',
    pagina: Number.isInteger(pagina) && pagina >= 1 ? pagina - 1 : 0,
    tamanio: TAMANIOS_PAGINA.includes(tamanio) ? tamanio : TAMANIO_PREDETERMINADO,
  };
}

// Lo que va a la URL: solo lo que no es el valor de siempre (así la URL limpia es la lista por defecto).
export function aQueryParams(e: EstadoLista): Params {
  return {
    buscar: e.buscar.trim() || null,
    rol: e.rol,
    estado: e.estado,
    orden: e.orden !== ORDEN_PREDETERMINADO ? e.orden : null,
    direccion: e.direccion !== 'asc' ? e.direccion : null,
    pagina: e.pagina > 0 ? e.pagina + 1 : null,
    tamanio: e.tamanio !== TAMANIO_PREDETERMINADO ? e.tamanio : null,
  };
}

export function hayFiltros(e: EstadoLista): boolean {
  return e.buscar !== '' || e.rol !== null || e.estado !== null;
}

// Cómo se lee la dirección de cada orden en el botón de las tarjetas.
export function textoDeDireccion(orden: OrdenUsuarios, direccion: DireccionUsuarios): string {
  const desc = direccion === 'desc';
  switch (orden) {
    case 'creadoEn':
      return desc ? 'Más nuevos primero' : 'Más viejos primero';
    case 'rol':
    case 'estado':
      return desc ? 'Descendente' : 'Ascendente';
    default:
      return desc ? 'De la Z a la A' : 'De la A a la Z';
  }
}

export function nombreDeRolFiltro(rol: RolDeComuna): string {
  return NOMBRES_ROL[rol];
}
