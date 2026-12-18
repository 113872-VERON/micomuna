import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/auth.service';
import { mensajeDeError } from '../../../auth/errores';
import { EstadoUsuario, NOMBRES_ESTADO, NOMBRES_ROL, RolDeComuna, UsuarioComunaDto } from '../../../auth/modelos';
import { PaginaUsuariosDto, UsuariosService } from '../../../panel/usuarios.service';
import { AyudaFlotante } from '../../../compartido/ayuda-flotante/ayuda-flotante';
import { CorregirCorreo } from './corregir-correo/corregir-correo';
import { DESCRIPCIONES_ROL } from './roles';
import {
  DireccionUsuarios,
  ESTADOS_FILTRO,
  EstadoLista,
  MAX_BUSCAR,
  NOMBRE_ORDEN,
  ORDENES_VISIBLES,
  OrdenUsuarios,
  ROLES_FILTRO,
  TAMANIOS_PAGINA,
  aQueryParams,
  buscarValido,
  hayFiltros,
  leerEstado,
  textoDeDireccion,
} from './usuarios-estado';

// Pantalla de compu con alto suficiente: la página no scrollea y la lista tiene su propio desplazamiento (igual que en el SCSS).
export const PANTALLA_FIJA = '(min-width: 1024px) and (min-height: 600px)';
const ESPERA_BUSQUEDA_MS = 300;
const mismos = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Lo que se está por confirmar en una fila: un rol nuevo, o activar/desactivar.
type Confirmacion =
  | { tipo: 'rol'; usuario: UsuarioComunaDto; rol: RolDeComuna }
  | { tipo: 'estado'; usuario: UsuarioComunaDto; activo: boolean };

// Resultado de la última acción. Si es de una fila se muestra debajo de esa fila.
interface Aviso {
  usuarioId: number | null;
  tipo: 'ok' | 'error';
  texto: string;
}

// Para pegar el texto del servidor con otra oración: si no cierra con un signo final, se le agrega el punto.
export function conPuntoFinal(texto: string): string {
  const limpio = texto.trim();
  return /[.!?…]$/.test(limpio) ? limpio : `${limpio}.`;
}

@Component({
  selector: 'app-usuarios',
  imports: [RouterLink, NgTemplateOutlet, CorregirCorreo, AyudaFlotante],
  templateUrl: './usuarios.html',
  styleUrls: ['./usuarios.scss', './usuarios-lista.scss'],
  host: { '(window:resize)': 'medirPanel()' },
})
export class Usuarios {
  private readonly servicio = inject(UsuariosService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly listaScroll = viewChild<ElementRef<HTMLElement>>('listaScroll');
  // Viene de la ruta (/:slug/panel/usuarios).
  readonly slug = input.required<string>();
  protected readonly textoEstados =
    'Activo: ya eligió su contraseña y puede ingresar.\nPendiente: todavía no eligió su contraseña; podés reenviarle la invitación.\nInactivo: está desactivado y no puede ingresar hasta que lo actives.';
  protected readonly motivoPropio = 'Es tu usuario: no podés cambiar tu rol ni desactivarte.';
  protected readonly textoAcciones = `${this.motivoPropio}\nLos usuarios no se borran: se desactivan.\nLa comuna siempre tiene que tener al menos un administrador activo.`;
  private readonly auth = inject(AuthService);
  private readonly documento = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly roles = ROLES_FILTRO.map((clave) => ({ clave, nombre: NOMBRES_ROL[clave] }));
  protected readonly estados = ESTADOS_FILTRO.map((clave) => ({ clave, nombre: NOMBRES_ESTADO[clave] }));
  protected readonly tamanios = TAMANIOS_PAGINA;
  protected readonly maxBuscar = MAX_BUSCAR;
  protected readonly ordenes = ORDENES_VISIBLES.map((valor) => ({ valor, nombre: NOMBRE_ORDEN[valor] }));

  // ---- La URL manda: búsqueda, filtros, orden, página y tamaño ----
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly pantalla = computed<EstadoLista>(() => leerEstado(this.params()), { equal: mismos });
  protected readonly orden = computed(() => this.pantalla().orden);
  protected readonly direccion = computed(() => this.pantalla().direccion);
  protected readonly pagina = computed(() => this.pantalla().pagina);
  protected readonly tamanio = computed(() => this.pantalla().tamanio);
  protected readonly hayFiltros = computed(() => hayFiltros(this.pantalla()));
  protected readonly textoDireccionActual = computed(() => textoDeDireccion(this.orden(), this.direccion()));

  // ---- Datos ----
  protected readonly datos = signal<PaginaUsuariosDto | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorCarga = signal(false);
  private readonly recarga = signal(0);
  protected readonly busqueda = signal('');
  // El orden con que se dibujaron las filas: si cambia, las filas se vuelven a crear (y entran con el desvanecido).
  private readonly ordenDeFilas = signal('');
  protected readonly usuarios = computed(() => this.datos()?.usuarios ?? []);
  protected readonly filas = computed(() => {
    const orden = this.ordenDeFilas();
    return this.usuarios().map((usuario) => ({ usuario, clave: `${usuario.id}-${orden}` }));
  });
  protected readonly totalPaginas = computed(() => Math.max(1, Math.ceil((this.datos()?.total ?? 0) / this.tamanio())));
  protected readonly busquedaCorta = computed(() => (this.busqueda().trim().length === 1 ? 'Escribí al menos 2 letras.' : null));
  protected readonly cantidad = computed(() => {
    const total = this.datos()?.total;
    return total === undefined ? '' : total === 1 ? '1 usuario' : `${total} usuarios`;
  });
  // Las opciones de los filtros llevan cuántos usuarios hay de cada rol y de cada estado.
  protected cuentaRol(rol: RolDeComuna): string {
    const d = this.datos();
    return d ? ` (${d.porRol?.[rol] ?? 0})` : '';
  }
  protected cuentaEstado(estado: EstadoUsuario): string {
    const d = this.datos();
    return d ? ` (${d.porEstado?.[estado] ?? 0})` : '';
  }
  protected cuentaTodos(cuentas: 'porRol' | 'porEstado'): string {
    const c = this.datos()?.[cuentas] as Record<string, number> | undefined;
    return c ? ` (${Object.values(c).reduce((a, b) => a + b, 0)})` : '';
  }

  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private ultimoEnviado = '';
  private paginaMostrada = 0;

  protected readonly confirmacion = signal<Confirmacion | null>(null);
  protected readonly corrigiendo = signal<number | null>(null);
  protected readonly errorCorreccion = signal<string | null>(null);
  // Fila con un pedido en curso: sus controles quedan deshabilitados para no mandar dos veces.
  protected readonly ocupado = signal<number | null>(null);
  // Se atiende un pedido por vez: mientras hay uno en curso, los botones que mandan otro quedan deshabilitados.
  protected readonly hayPedido = computed(() => this.ocupado() !== null);
  // Rol que se está guardando: el selector lo sigue mostrando hasta que responde el servidor.
  private readonly rolEnCurso = signal<{ id: number; rol: RolDeComuna } | null>(null);
  protected readonly aviso = signal<Aviso | null>(null);
  // Si la fila del aviso quedó fuera del filtro (o no es de una fila), el aviso va arriba de la tabla.
  protected readonly avisoArriba = computed(() => {
    const aviso = this.aviso();
    return aviso && (aviso.usuarioId === null || !this.usuarios().some((u) => u.id === aviso.usuarioId)) ? aviso : null;
  });

  constructor() {
    // Lo que se escribe en el buscador vuelve a la caja solo si el cambio vino de afuera (por ejemplo "atrás").
    effect(() => {
      const enUrl = this.pantalla().buscar;
      untracked(() => {
        if (enUrl !== this.ultimoEnviado) {
          this.ultimoEnviado = enUrl;
          this.busqueda.set(enUrl);
        }
      });
    });

    effect((alLimpiar) => {
      const pantalla = this.pantalla();
      this.recarga();
      untracked(() => {
        this.cargando.set(true);
        this.errorCarga.set(false);
      });
      const sub = this.servicio.listar(pantalla).subscribe({
        next: (d) => {
          // Una página fuera de rango (una URL vieja, o menos usuarios al filtrar) lleva a la última con usuarios.
          if (d.usuarios.length === 0 && pantalla.pagina > 0) {
            this.navegar({ pagina: Math.max(0, Math.ceil(d.total / pantalla.tamanio) - 1) }, true);
            return;
          }
          const claveOrden = `${pantalla.orden}-${pantalla.direccion}`;
          const cambioElOrden = claveOrden !== this.ordenDeFilas();
          this.datos.set(d);
          this.ordenDeFilas.set(claveOrden);
          this.cargando.set(false);
          // Otra página u otro orden: la lista vuelve arriba (recién cuando ya se dibujaron las filas nuevas).
          if (d.pagina !== this.paginaMostrada || cambioElOrden) {
            this.paginaMostrada = d.pagina;
            afterNextRender(() => this.volverArriba(), { injector: this.injector });
          }
        },
        error: () => {
          this.errorCarga.set(true);
          this.cargando.set(false);
        },
      });
      alLimpiar(() => sub.unsubscribe());
    });

    afterNextRender(() => this.medirPanel());
    inject(DestroyRef).onDestroy(() => clearTimeout(this.temporizador));
  }

  // En pantalla fija el panel mide lo que queda de ventana desde donde empieza (menos el relleno de abajo del marco), así la
  // página no scrollea y la paginación queda abajo. En angosto o bajo manda el CSS y no se pone nada.
  protected medirPanel(): void {
    const anfitrion = this.anfitrion.nativeElement;
    if (typeof matchMedia !== 'function' || !matchMedia(PANTALLA_FIJA).matches) {
      anfitrion.style.removeProperty('--alto-panel');
      return;
    }
    const abajo = parseFloat(getComputedStyle(anfitrion.parentElement ?? anfitrion).paddingBottom) || 0;
    const arriba = anfitrion.getBoundingClientRect().top + window.scrollY;
    anfitrion.style.setProperty('--alto-panel', `${Math.max(0, Math.floor(window.innerHeight - arriba - abajo))}px`);
  }

  protected volverArriba(): void {
    const lista = this.listaScroll()?.nativeElement;
    if (lista) {
      lista.scrollTop = 0;
    }
  }

  protected reintentar(): void {
    this.recarga.update((n) => n + 1);
  }

  protected esPropio(u: UsuarioComunaDto): boolean {
    return u.id === this.auth.usuario()?.id;
  }

  protected nombreRol(rol: RolDeComuna): string {
    return NOMBRES_ROL[rol] ?? rol;
  }

  protected descripcionRol(rol: RolDeComuna): string {
    return DESCRIPCIONES_ROL[rol] ?? '';
  }

  protected nombreEstado(estado: EstadoUsuario): string {
    return NOMBRES_ESTADO[estado] ?? estado;
  }

  // Mientras se confirma un cambio de rol, el selector muestra el rol elegido; al cancelar vuelve al actual.
  protected rolMostrado(u: UsuarioComunaDto): RolDeComuna {
    const c = this.confirmacion();
    if (c?.tipo === 'rol' && c.usuario.id === u.id) {
      return c.rol;
    }
    const enCurso = this.rolEnCurso();
    return enCurso?.id === u.id ? enCurso.rol : u.rol;
  }

  // ---- Navegar: todo cambio de filtro, orden o página pasa por la URL (y vuelve a la primera página) ----
  private navegar(cambios: Partial<EstadoLista>, reemplazar = false): void {
    const nuevo: EstadoLista = { ...this.pantalla(), ...cambios };
    void this.router.navigate([], { relativeTo: this.route, queryParams: aQueryParams(nuevo), queryParamsHandling: 'merge', replaceUrl: reemplazar });
  }

  protected escribirBusqueda(evento: Event): void {
    this.busqueda.set((evento.target as HTMLInputElement).value);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.buscar(true), ESPERA_BUSQUEDA_MS);
  }

  protected buscar(reemplazar = false): void {
    clearTimeout(this.temporizador);
    const texto = this.busqueda().trim();
    // Un texto que el servidor no aceptaría (una sola letra) no se manda; vacío limpia la búsqueda.
    if (texto && !buscarValido(texto)) {
      return;
    }
    if (texto === this.pantalla().buscar) {
      return;
    }
    this.ultimoEnviado = texto;
    this.navegar({ buscar: texto, pagina: 0 }, reemplazar);
  }

  protected cambiarFiltroRol(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.navegar({ rol: ROLES_FILTRO.find((r) => r === valor) ?? null, pagina: 0 });
  }

  protected cambiarFiltroEstado(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.navegar({ estado: ESTADOS_FILTRO.find((e) => e === valor) ?? null, pagina: 0 });
  }

  protected limpiarFiltros(): void {
    clearTimeout(this.temporizador);
    this.ultimoEnviado = '';
    this.busqueda.set('');
    this.navegar({ buscar: '', rol: null, estado: null, pagina: 0 });
    this.enfocar('buscar-usuario');
  }

  // ---- Orden: lo comparten los títulos de la tabla y el "Ordenar por" de las tarjetas ----
  // Una columna nueva arranca de menor a mayor; tocar la que ya está ordenando invierte la dirección.
  protected ordenarPor(orden: OrdenUsuarios): void {
    if (orden === this.orden()) {
      this.invertirOrden();
    } else {
      this.navegar({ orden, direccion: 'asc', pagina: 0 });
    }
  }

  protected invertirOrden(): void {
    this.navegar({ direccion: this.direccion() === 'asc' ? 'desc' : 'asc', pagina: 0 });
  }

  protected cambiarOrden(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    const orden = ORDENES_VISIBLES.find((o) => o === valor);
    if (orden && orden !== this.orden()) {
      this.ordenarPor(orden);
    }
  }

  protected ariaSort(orden: OrdenUsuarios): 'ascending' | 'descending' | 'none' {
    return orden !== this.orden() ? 'none' : this.direccion() === 'asc' ? 'ascending' : 'descending';
  }

  // La flecha apunta hacia donde va a ordenar al tocarla: en una columna inactiva, de menor a mayor.
  protected flechaAsc(orden: OrdenUsuarios): boolean {
    return (orden === this.orden() ? this.direccion() : 'asc') === 'asc';
  }

  // ---- Páginas ----
  protected cambiarTamanio(evento: Event): void {
    const tamanio = Number((evento.target as HTMLSelectElement).value);
    if (TAMANIOS_PAGINA.includes(tamanio) && tamanio !== this.tamanio()) {
      this.navegar({ tamanio, pagina: 0 });
    }
  }

  protected irAPagina(pagina: number): void {
    if (pagina >= 0 && pagina < this.totalPaginas()) {
      this.navegar({ pagina });
    }
  }

  // Cambia la fila en el momento (para que se vea el resultado) y vuelve a pedir la página actual: el cambio puede mover
  // al usuario de lugar o sacarlo del filtro, y las cantidades de los filtros cambian.
  protected reemplazar(usuario: UsuarioComunaDto): void {
    this.datos.update((d) => (d ? { ...d, usuarios: d.usuarios.map((u) => (u.id === usuario.id ? usuario : u)) } : d));
    this.recarga.update((n) => n + 1);
  }

  // ---- Rol y estado (con confirmación) ----

  protected elegirRol(u: UsuarioComunaDto, evento: Event): void {
    const selector = evento.target as HTMLSelectElement;
    // El selector de la fila propia solo parece deshabilitado (para poder mostrar el motivo): el cambio se frena acá.
    if (this.esPropio(u)) {
      selector.value = u.rol;
      return;
    }
    const rol = selector.value as RolDeComuna;
    this.aviso.set(null);
    this.corrigiendo.set(null);
    this.confirmacion.set(rol === u.rol ? null : { tipo: 'rol', usuario: u, rol });
    if (rol !== u.rol) {
      this.enfocar('confirmar-cancelar');
    }
  }

  protected pedirCambioDeEstado(u: UsuarioComunaDto, activo: boolean): void {
    this.aviso.set(null);
    this.corrigiendo.set(null);
    this.confirmacion.set({ tipo: 'estado', usuario: u, activo });
    this.enfocar('confirmar-cancelar');
  }

  protected cancelarConfirmacion(): void {
    const c = this.confirmacion();
    this.confirmacion.set(null);
    if (c) {
      this.enfocar(c.tipo === 'rol' ? `rol-${c.usuario.id}` : `estado-${c.usuario.id}`);
    }
  }

  protected confirmar(): void {
    const c = this.confirmacion();
    if (!c || this.ocupado() !== null) {
      return;
    }
    const u = c.usuario;
    this.confirmacion.set(null);
    this.ocupado.set(u.id);
    this.rolEnCurso.set(c.tipo === 'rol' ? { id: u.id, rol: c.rol } : null);
    const cambios = c.tipo === 'rol' ? { rol: c.rol } : { activo: c.activo };
    this.servicio.actualizar(u.id, cambios).subscribe({
      next: (actualizado) => {
        this.ocupado.set(null);
        this.rolEnCurso.set(null);
        this.reemplazar(actualizado);
        let texto: string;
        if (c.tipo === 'rol') {
          texto = `Listo: ${actualizado.nombre} ahora es ${this.nombreRol(actualizado.rol)}.`;
        } else if (c.activo && actualizado.estado === 'PENDIENTE') {
          // Al desactivarlo se anuló su enlace y nunca eligió contraseña: sin una invitación nueva no puede entrar.
          texto = `Activamos a ${actualizado.nombre}. Todavía no eligió su contraseña: usá "Reenviar invitación" para mandarle un enlace nuevo.`;
        } else if (c.activo) {
          texto = `Listo: activamos a ${actualizado.nombre}.`;
        } else {
          texto = `Listo: desactivamos a ${actualizado.nombre}. No va a poder ingresar hasta que vuelvas a activar su usuario.`;
        }
        this.aviso.set({ usuarioId: u.id, tipo: 'ok', texto });
      },
      // Si el servidor lo rechaza, el selector vuelve al rol que tenía.
      error: (e: unknown) => {
        this.ocupado.set(null);
        this.rolEnCurso.set(null);
        this.aviso.set({ usuarioId: u.id, tipo: 'error', texto: mensajeDeError(e) });
      },
    });
  }

  // ---- Pendientes: reenviar y corregir el correo ----

  protected reenviar(u: UsuarioComunaDto): void {
    if (this.ocupado() !== null) {
      return;
    }
    this.aviso.set(null);
    this.confirmacion.set(null);
    this.ocupado.set(u.id);
    this.servicio.reenviarInvitacion(u.id).subscribe({
      next: () => {
        this.ocupado.set(null);
        this.aviso.set({ usuarioId: u.id, tipo: 'ok', texto: `Invitación enviada a ${u.correo}.` });
      },
      error: (e: unknown) => {
        this.ocupado.set(null);
        this.aviso.set({ usuarioId: u.id, tipo: 'error', texto: mensajeDeError(e) });
      },
    });
  }

  protected enviandoInvitacion(u: UsuarioComunaDto): boolean {
    return this.ocupado() === u.id && this.corrigiendo() !== u.id;
  }

  // Nombre para el lector de pantalla: empieza con el texto visible y suma a quién (todas las filas tienen el mismo botón).
  protected nombreReenviar(u: UsuarioComunaDto): string {
    return this.enviandoInvitacion(u) ? `Enviando la invitación a ${u.nombre}` : `Reenviar invitación a ${u.nombre}`;
  }

  protected abrirCorreccion(u: UsuarioComunaDto): void {
    this.aviso.set(null);
    this.confirmacion.set(null);
    this.errorCorreccion.set(null);
    this.corrigiendo.set(u.id);
  }

  protected cancelarCorreccion(u: UsuarioComunaDto): void {
    this.corrigiendo.set(null);
    this.enfocar(`corregir-${u.id}`);
  }

  protected corregirCorreo(u: UsuarioComunaDto, correo: string): void {
    if (this.ocupado() !== null) {
      return;
    }
    this.ocupado.set(u.id);
    this.errorCorreccion.set(null);
    this.servicio.corregirCorreoYReenviar(u.id, correo).subscribe({
      next: ({ usuario, invitacionEnviada, errorEnvio }) => {
        this.ocupado.set(null);
        this.corrigiendo.set(null);
        this.reemplazar(usuario);
        const texto = invitacionEnviada
          ? `Modificamos el correo y enviamos la invitación a ${usuario.correo}.`
          : `Guardamos el correo nuevo (${usuario.correo}), pero la invitación no salió. ${conPuntoFinal(mensajeDeError(errorEnvio))} Probá con "Reenviar invitación".`;
        this.aviso.set({ usuarioId: u.id, tipo: invitacionEnviada ? 'ok' : 'error', texto });
      },
      // El correo no cambió (por ejemplo, ya lo usa otra persona): el formulario sigue abierto con el motivo.
      error: (e: unknown) => {
        this.ocupado.set(null);
        this.errorCorreccion.set(mensajeDeError(e));
      },
    });
  }

  private enfocar(id: string): void {
    afterNextRender(() => this.documento.getElementById(id)?.focus(), { injector: this.injector });
  }
}
