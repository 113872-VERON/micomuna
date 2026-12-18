import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import {
  ActualizarUsuarioRequest,
  CrearUsuarioRequest,
  EstadoUsuario,
  RolDeComuna,
  UsuarioComunaDto,
  UsuarioCreadoDto,
} from '../auth/modelos';

const BASE = '/api/usuarios';

// Lo que se le pide al servidor para la lista (GET /api/usuarios). `buscar` va de 2 a 100 caracteres; `pagina` empieza en 0.
export interface ParametrosUsuarios {
  buscar: string;
  rol: RolDeComuna | null;
  estado: EstadoUsuario | null;
  orden: 'nombre' | 'correo' | 'rol' | 'estado' | 'creadoEn';
  direccion: 'asc' | 'desc';
  pagina: number;
  tamanio: number;
}

// Una página de la lista, con cuántos usuarios hay de cada estado y de cada rol (para las opciones de los filtros).
export interface PaginaUsuariosDto {
  usuarios: UsuarioComunaDto[];
  pagina: number;
  tamanio: number;
  total: number;
  porEstado: Record<EstadoUsuario, number>;
  porRol: Record<RolDeComuna, number>;
}

// Resultado de corregir el correo de un pendiente: el correo nuevo ya quedó guardado aunque el envío falle.
export interface CorreoCorregido {
  usuario: UsuarioComunaDto;
  invitacionEnviada: boolean;
  errorEnvio: unknown;
}

// Usuarios de la comuna del administrador. La comuna sale del token, nunca de la URL:
// el backend decide a qué comuna pertenece cada pedido.
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly http = inject(HttpClient);

  // Una página de usuarios. Los filtros, el orden y la página los resuelve el servidor; solo se mandan los que están puestos.
  listar(p: ParametrosUsuarios): Observable<PaginaUsuariosDto> {
    let params = new HttpParams().set('orden', p.orden).set('direccion', p.direccion).set('pagina', p.pagina).set('tamanio', p.tamanio);
    if (p.buscar) {
      params = params.set('buscar', p.buscar);
    }
    if (p.rol) {
      params = params.set('rol', p.rol);
    }
    if (p.estado) {
      params = params.set('estado', p.estado);
    }
    return this.http.get<PaginaUsuariosDto>(BASE, { params });
  }

  crear(pedido: CrearUsuarioRequest): Observable<UsuarioCreadoDto> {
    return this.http.post<UsuarioCreadoDto>(BASE, pedido);
  }

  actualizar(id: number, cambios: ActualizarUsuarioRequest): Observable<UsuarioComunaDto> {
    return this.http.patch<UsuarioComunaDto>(`${BASE}/${id}`, cambios);
  }

  reenviarInvitacion(id: number): Observable<void> {
    return this.http.post<void>(`${BASE}/${id}/reenviar-invitacion`, null);
  }

  // Corregir el correo deja sin efecto la invitación anterior, así que se reenvía enseguida.
  // Si falla el cambio, el error sigue de largo; si falla solo el envío, se informa en el resultado.
  corregirCorreoYReenviar(id: number, correo: string): Observable<CorreoCorregido> {
    return this.actualizar(id, { correo }).pipe(
      switchMap((usuario) =>
        this.reenviarInvitacion(id).pipe(
          map((): CorreoCorregido => ({ usuario, invitacionEnviada: true, errorEnvio: null })),
          catchError((errorEnvio: unknown) => of<CorreoCorregido>({ usuario, invitacionEnviada: false, errorEnvio })),
        ),
      ),
    );
  }
}
