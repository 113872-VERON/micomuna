import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, Injector, afterNextRender, afterRenderEffect, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AyudaFlotante } from '../../../compartido/ayuda-flotante/ayuda-flotante';
import { ChipEstado } from '../../../compartido/estado-reclamo/chip-estado';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { EtiquetaUbicacion } from '../../../compartido/ubicacion-a-confirmar/etiqueta-ubicacion';
import { ChipPrioridad } from '../../../compartido/prioridad/chip-prioridad';
import { ComunaDto } from '../../../auth/modelos';
import { AvisosPanelService, textoDelAviso, textoSinUbicar } from '../../../panel/avisos-panel.service';
import { ReclamosPanelService } from '../../../panel/reclamos-panel.service';
import {
  DIRECCION_INICIAL,
  DireccionPanel,
  EstadoDePantalla,
  FiltrosPanel,
  MAX_BUSCAR,
  NOMBRE_ORDEN,
  ORDENES,
  OrdenPanel,
  PRIORIDADES_FILTRO,
  ClaveFiltro,
  NombresFiltro,
  SIN_FILTROS,
  TAMANIOS_PAGINA,
  VistaPanel,
  aQueryParams,
  buscarValido,
  definicionesActivas,
  hayFiltros,
  invertirDireccion,
  leerEstado,
  nombreDePrioridadFiltro,
  sinFiltrosDelDesplegable,
} from '../../../reclamos/filtros-panel';
import { COLOR_ESTADO } from '../../../reclamos/estilo-estados';
import { EstadoReclamo, TipoReclamoDto } from '../../../reclamos/modelos';
import {
  AgenteConCargaDto,
  PaginaReclamosPanelDto,
  PuntoReclamoDto,
  ReclamoElegido,
  ReclamoPanelDto,
  ResumenPanelDto,
  sePuedeDescartar,
} from '../../../reclamos/modelos-panel';
import { ReclamosService } from '../../../reclamos/reclamos.service';
import { NOMBRE_ESTADO } from '../../../reclamos/seguimiento';
import { MapaReclamos } from './mapa-reclamos';
import { DialogoCambiarEstado } from './dialogo-cambiar-estado';
import { DialogoDescartar, textoDeAplicables } from './dialogo-descartar';

const ESPERA_BUSQUEDA_MS = 400;
const ESTADOS: readonly EstadoReclamo[] = ['RECIBIDO', 'ASIGNADO', 'EN_REPARACION', 'RESUELTO', 'DESCARTADO'];

// Alto mínimo del mapa en escritorio y margen que queda debajo.
export const ALTO_MINIMO_MAPA = 480;
export const MARGEN_INFERIOR_MAPA = 16;
// Pantalla de compu con alto suficiente: la página no scrollea y la lista tiene su propio desplazamiento (igual que en el SCSS).
export const PANTALLA_FIJA = '(min-width: 1024px) and (min-height: 600px)';
const ALTO_MINIMO_LIENZO = 240;

// Alto para que el mapa entre justo debajo de lo que tiene arriba: lo que queda de ventana, sin bajar del mínimo.
export function altoDelMapa(altoVentana: number, arriba: number, minimo = ALTO_MINIMO_MAPA, margen = MARGEN_INFERIOR_MAPA): number {
  return Math.max(minimo, Math.round(altoVentana - arriba - margen));
}

export const TEXTO_SIN_MAPA = 'Debe solicitar a soporte que cargue el mapa para su comuna.';

// La figura GeoJSON del límite: null o vacía es que la comuna no tiene límite cargado (el servidor responde 204).
export function hayLimite(limite: unknown): boolean {
  return typeof limite === 'object' && limite !== null && Object.keys(limite).length > 0;
}

const mismos =(a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Cómo se lee la dirección de cada orden en el botón de las tarjetas.
export function textoDeDireccion(orden: OrdenPanel, direccion: DireccionPanel): string {
  const desc = direccion === 'desc';
  switch (orden) {
    case 'numero':
    case 'fecha':
      return desc ? 'Más nuevos primero' : 'Más viejos primero';
    case 'prioridad':
      return desc ? 'Alta primero' : 'Baja primero';
    case 'estado':
      return desc ? 'Del resuelto al recibido' : 'Del recibido al resuelto';
    default:
      return desc ? 'De la Z a la A' : 'De la A a la Z';
  }
}

// El texto del aviso de sin asignar vive en el servicio de avisos (lo usa también la campanita).
export { textoDelAviso };

// Panel de reclamos del personal (MC-18): dos vistas, "Lista y mapa" y "Solo lista", con los filtros en la URL.
@Component({
  selector: 'app-reclamos-panel',
  imports: [DatePipe, RouterLink, ChipEstado, ChipPrioridad, EtiquetaUbicacion, IconoTipo, AyudaFlotante, MapaReclamos, DialogoCambiarEstado, DialogoDescartar],
  templateUrl: './reclamos-panel.html',
  // El estilo del desplegable es el compartido con la campanita y el menú del usuario; el propio va después y lo ajusta.
  styleUrls: ['../../../compartido/desplegable/desplegable.scss', './filtros-panel.scss', './reclamos-panel.scss'],
  // Escape y el clic afuera cierran el desplegable de filtros (solo hacen algo si está abierto).
  host: { '(window:resize)': 'medirMapa()', '(document:click)': 'clicAfuera($event)', '(keydown.escape)': 'cerrarFiltros(true)' },
})
export class ReclamosPanel {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();

  private readonly api = inject(ReclamosPanelService);
  private readonly reclamosApi = inject(ReclamosService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly avisosPanel = inject(AvisosPanelService);

  protected readonly estados = ESTADOS;
  protected readonly nombres = NOMBRE_ESTADO;
  protected readonly maxBuscar = MAX_BUSCAR;
  protected readonly tamanios = TAMANIOS_PAGINA;
  protected readonly ordenes = ORDENES.map((valor) => ({ valor, nombre: NOMBRE_ORDEN[valor] }));
  protected readonly prioridades = PRIORIDADES_FILTRO.map((valor) => ({ valor, nombre: nombreDePrioridadFiltro(valor) }));

  // ---- La URL manda: filtros, vista y página ----
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  protected readonly pantalla = computed<EstadoDePantalla>(() => leerEstado(this.params()), { equal: mismos });
  protected readonly filtros = computed<FiltrosPanel>(() => this.pantalla().filtros, { equal: mismos });
  // Sin límite cargado la comuna no tiene mapa: la vista es siempre "Solo lista", diga lo que diga la URL.
  protected readonly vista = computed<VistaPanel>(() => (this.sinLimite() ? 'lista' : this.pantalla().vista));
  protected readonly pagina = computed(() => this.pantalla().pagina);
  protected readonly tamanio = computed(() => this.pantalla().tamanio);
  protected readonly orden = computed<OrdenPanel>(() => this.pantalla().orden);
  protected readonly direccion = computed<DireccionPanel>(() => this.pantalla().direccion);
  protected readonly textoDireccionActual = computed(() => textoDeDireccion(this.orden(), this.direccion()));
  // El resumen no lleva el filtro de estado (así el desplegable muestra cuántos hay en cada uno).
  private readonly filtrosDelResumen = computed(() => ({ ...this.filtros(), estado: null }), { equal: mismos });
  protected readonly conFiltros = computed(() => hayFiltros(this.filtros()));

  // ---- Desplegable "Filtros" y etiquetas (escritorio) ----
  protected readonly filtrosAbiertos = signal(false);
  private readonly zonaFiltros = viewChild<ElementRef<HTMLElement>>('zonaFiltros');
  private readonly nombresFiltro: NombresFiltro = {
    estado: (e) => NOMBRE_ESTADO[e],
    tipo: (codigo) => this.tipos().find((t) => t.codigo === codigo)?.nombre ?? codigo,
    agente: (id) => this.agentes().find((a) => a.id === id)?.nombre ?? `N° ${id}`,
  };
  // Un filtro puesto = una etiqueta. La insignia del botón cuenta lo mismo (la búsqueda y el orden no entran).
  protected readonly etiquetas = computed(() => {
    const f = this.filtros();
    return definicionesActivas(f).map((d) => ({ clave: d.clave, texto: d.etiqueta(f, this.nombresFiltro) }));
  });
  protected readonly cantidadActivos = computed(() => this.etiquetas().length);
  // Las opciones del grupo de estados: "Todos" y uno por estado, con su cantidad y los colores de su etiqueta.
  protected readonly opcionesEstado = computed(() => {
    const r = this.resumen();
    const actual = this.filtros().estado;
    return [
      { valor: null as EstadoReclamo | null, nombre: 'Todos', cantidad: r ? r.total : null, fondo: 'var(--ayuda)', texto: 'var(--tinta)', elegida: actual === null },
      ...ESTADOS.map((e) => ({ valor: e as EstadoReclamo | null, nombre: NOMBRE_ESTADO[e], cantidad: r ? (r.porEstado?.[e] ?? 0) : null, fondo: COLOR_ESTADO[e].fondo, texto: COLOR_ESTADO[e].texto, elegida: actual === e })),
    ];
  });
  protected readonly nombreBotonFiltros = computed(() => {
    const n = this.cantidadActivos();
    return n === 0 ? 'Filtros, ninguno activo' : n === 1 ? 'Filtros, 1 activo' : `Filtros, ${n} activos`;
  });

  // ---- Datos ----
  protected readonly resumen = signal<ResumenPanelDto | null>(null);
  protected readonly datos = signal<PaginaReclamosPanelDto | null>(null);
  protected readonly cargando = signal(true);
  protected readonly errorLista = signal(false);
  protected readonly puntos = signal<readonly PuntoReclamoDto[]>([]);
  protected readonly recortado = signal(false);
  protected readonly sinUbicar = signal(0);
  protected readonly errorMapa = signal(false);
  protected readonly sinMapa = signal(false);
  protected readonly limite = signal<unknown>(null);
  // Mientras no se sabe si hay límite no se dibuja el mapa (así no aparece y desaparece); la lista ya se está cargando.
  protected readonly limiteCargado = signal(false);
  private readonly limiteFallo = signal(false);
  protected readonly sinLimite = computed(() => this.limiteCargado() && !this.limiteFallo() && !hayLimite(this.limite()));
  protected readonly esperandoLimite = computed(() => !this.limiteCargado() && this.pantalla().vista === 'mapa');
  protected readonly textoSinMapa = TEXTO_SIN_MAPA;
  protected readonly agentes = signal<readonly AgenteConCargaDto[]>([]);
  protected readonly errorAgentes = signal(false);
  protected readonly tipos = signal<readonly TipoReclamoDto[]>([]);
  private readonly recarga = signal(0);

  // ---- Estado de la pantalla ----
  protected readonly busqueda = signal('');
  protected readonly avisoCerrado = signal(false);
  protected readonly seleccion = signal<ReadonlySet<number>>(new Set());
  protected readonly filaActiva = signal<number | null>(null);
  protected readonly dialogo = signal<'estado' | 'descarte' | null>(null);
  protected readonly elegidosEnDialogo = signal<readonly ReclamoElegido[]>([]);

  protected readonly reclamos = computed(() => this.datos()?.reclamos ?? []);
  // Cada fila lleva la clave con que se dibuja: N° y orden. Si cambia el orden las claves cambian, las filas se vuelven a crear y entran con el
  // desvanecido (la clave tiene que viajar con la fila: Angular vuelve a calcular la de las filas que ya están, y así no notaría el cambio).
  protected readonly filas = computed(() => {
    const orden = this.ordenDeFilas();
    return this.reclamos().map((reclamo) => ({ reclamo, clave: `${reclamo.numero}-${orden}` }));
  });
  protected readonly totalPaginas = computed(() => Math.max(1, Math.ceil((this.datos()?.total ?? 0) / this.tamanio())));
  protected readonly aviso = computed(() => {
    const r = this.resumen();
    return r && r.sinAsignar > 0 && !this.avisoCerrado() ? textoDelAviso(r) : null;
  });
  protected readonly busquedaCorta = computed(() => {
    const t = this.busqueda().trim();
    return t.length === 1 && !/^\d$/.test(t) ? 'Escribí al menos 2 letras, o un número de reclamo.' : null;
  });
  protected readonly seleccionados = computed<ReclamoElegido[]>(() =>
    this.reclamos().filter((r) => this.seleccion().has(r.numero)).map((r) => ({ numero: r.numero, estado: r.estado })),
  );
  protected readonly avisoDeAplicables = computed(() => textoDeAplicables(this.seleccionados()));
  protected readonly todosElegidos = computed(() => this.reclamos().length > 0 && this.seleccionados().length === this.reclamos().length);
  protected readonly algunosElegidos = computed(() => this.seleccionados().length > 0 && !this.todosElegidos());
  protected readonly mostrarMapa = computed(() => this.vista() === 'mapa' && !this.sinMapa() && !this.esperandoLimite());

  protected readonly textoMapaSinUbicacion = 'Estos reclamos todavía no tienen ubicación: abrí uno de la lista para ubicarlo en el mapa.';
  protected readonly mapaSinUbicacion = computed(() => this.filtros().ubicacionAConfirmar);

  // Alto del mapa en escritorio (ej. "612px"); null en angosto, donde manda el valor del CSS.
  protected readonly altoMapa = signal<string | null>(null);
  private readonly cuerpo = viewChild<ElementRef<HTMLElement>>('cuerpo');
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly listaScroll = viewChild<ElementRef<HTMLElement>>('listaScroll');
  private readonly injector = inject(Injector);
  private paginaMostrada = 0;
  // El orden con que se dibujaron las filas: si cambia, las filas se vuelven a crear (y entran con el desvanecido).
  protected readonly ordenDeFilas = signal('');

  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private ultimoEnviado = '';

  constructor() {
    this.cargarApoyos();

    // Lo que se escribe en el buscador vuelve a la caja solo si el cambio vino de afuera (por ejemplo "atrás").
    effect(() => {
      const enUrl = this.filtros().buscar;
      untracked(() => {
        if (enUrl !== this.ultimoEnviado) {
          this.ultimoEnviado = enUrl;
          this.busqueda.set(enUrl);
        }
      });
    });

    effect((alLimpiar) => {
      const filtros = this.filtrosDelResumen();
      this.recarga();
      const sub = this.api.resumen(filtros).subscribe({ next: (r) => this.resumen.set(r), error: () => this.resumen.set(null) });
      alLimpiar(() => sub.unsubscribe());
    });

    effect((alLimpiar) => {
      const filtros = this.filtros();
      const pagina = this.pagina();
      const tamanio = this.tamanio();
      const orden = this.orden();
      const direccion = this.direccion();
      this.recarga();
      untracked(() => {
        this.cargando.set(true);
        this.errorLista.set(false);
        this.seleccion.set(new Set());
      });
      const sub = this.api.listar(filtros, pagina, tamanio, orden, direccion).subscribe({
        next: (d) => {
          // Una página fuera de rango (una URL vieja, o menos resultados al filtrar) lleva a la última con reclamos.
          if (d.reclamos.length === 0 && pagina > 0) {
            this.navegar({ pagina: Math.max(0, Math.ceil(d.total / tamanio) - 1) }, true);
            return;
          }
          const claveOrden = `${orden}-${direccion}`;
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
          this.errorLista.set(true);
          this.cargando.set(false);
        },
      });
      alLimpiar(() => sub.unsubscribe());
    });

    effect((alLimpiar) => {
      const filtros = this.filtros();
      this.recarga();
      if (this.vista() !== 'mapa' || this.esperandoLimite() || filtros.ubicacionAConfirmar) {
        // Con "ubicación a confirmar" los reclamos no tienen punto: no hay nada que pedir al mapa.
        return;
      }
      untracked(() => this.errorMapa.set(false));
      const sub = this.api.mapa(filtros).subscribe({
        next: (m) => {
          this.puntos.set(m.puntos);
          this.recortado.set(m.recortado);
          this.sinUbicar.set(m.sinUbicar ?? 0);
        },
        error: () => {
          this.puntos.set([]);
          this.recortado.set(false);
          this.sinUbicar.set(0);
          this.errorMapa.set(true);
        },
      });
      alLimpiar(() => sub.unsubscribe());
    });

    // Se mide cada vez que aparece el mapa, y cuando cambia lo de arriba (aviso, filtros, barra) o la ventana.
    afterRenderEffect(() => {
      this.mostrarMapa();
      this.recortado();
      this.errorMapa();
      this.puntos();
      this.mapaSinUbicacion();
      this.medirMapa();
    });
    let observador: ResizeObserver | undefined;
    afterNextRender(() => {
      if (typeof ResizeObserver !== 'undefined') {
        observador = new ResizeObserver(() => this.medirMapa());
        observador.observe(this.anfitrion.nativeElement);
        const cuerpo = this.cuerpo()?.nativeElement;
        if (cuerpo) {
          observador.observe(cuerpo);
        }
      }
    });

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.temporizador);
      observador?.disconnect();
    });
  }

  protected volverArriba(): void {
    const lista = this.listaScroll()?.nativeElement;
    if (lista) {
      lista.scrollTop = 0;
    }
  }

  // En pantalla fija el panel mide lo que queda de ventana desde donde empieza (menos el relleno de abajo del marco), así la
  // página no scrollea; el mapa mide lo mismo que la zona de lista y mapa. En angosto o bajo manda el CSS y no se pone nada.
  protected medirMapa(): void {
    const anfitrion = this.anfitrion.nativeElement;
    const cuerpo = this.cuerpo()?.nativeElement;
    const fija = typeof matchMedia === 'function' && matchMedia(PANTALLA_FIJA).matches;
    if (!fija) {
      anfitrion.style.removeProperty('--alto-panel');
      this.altoMapa.set(null);
      return;
    }
    const abajo = parseFloat(getComputedStyle(anfitrion.parentElement ?? anfitrion).paddingBottom) || 0;
    const arriba = anfitrion.getBoundingClientRect().top + window.scrollY;
    anfitrion.style.setProperty('--alto-panel', `${Math.max(0, Math.floor(window.innerHeight - arriba - abajo))}px`);
    if (!cuerpo || !this.mostrarMapa()) {
      this.altoMapa.set(null);
      return;
    }
    // El mapa ocupa todo el alto de su columna, menos lo que pueda haber encima (por ejemplo un error o el aviso de más de 1000).
    // En escritorio los avisos de sin ubicar están en la campanita (display: none: no ocupan lugar).
    const seccion = cuerpo.querySelector<HTMLElement>('section.mapa');
    const separacion = parseFloat(seccion ? getComputedStyle(seccion).rowGap : '0') || 0;
    let otros = 0;
    for (const hijo of Array.from(seccion?.children ?? []) as HTMLElement[]) {
      if (hijo.tagName !== 'APP-MAPA-RECLAMOS' && hijo.offsetHeight > 0) {
        otros += hijo.offsetHeight + separacion;
      }
    }
    this.altoMapa.set(`${altoDelMapa(cuerpo.getBoundingClientRect().height - otros, 0, ALTO_MINIMO_LIENZO, 0)}px`);
  }

  protected cargarAgentes(): void {
    this.api.agentes().subscribe({
      next: (a) => {
        this.agentes.set(a);
        this.errorAgentes.set(false);
      },
      error: () => this.errorAgentes.set(this.agentes().length === 0),
    });
  }

  // Agentes (para el filtro y para asignar), tipos y límite de la comuna: se piden una vez. Si alguno falla, la
  // pantalla sigue sin ese dato.
  private cargarApoyos(): void {
    this.cargarAgentes();
    this.reclamosApi.listarTipos().subscribe({ next: (t) => this.tipos.set(t), error: () => this.tipos.set([]) });
    // Un error al pedirlo no dice que la comuna no tenga mapa: no se bloquea nada (el mapa queda, sin la figura del límite).
    this.reclamosApi.limiteDeMiComuna().subscribe({
      next: (l) => {
        this.limite.set(l ?? null);
        this.limiteCargado.set(true);
      },
      error: () => {
        this.limite.set(null);
        this.limiteFallo.set(true);
        this.limiteCargado.set(true);
      },
    });
  }

  // ---- Navegar: todo cambio de filtro pasa por la URL ----
  private navegar(cambios: Partial<EstadoDePantalla>, reemplazar = false): void {
    const nuevo: EstadoDePantalla = { ...this.pantalla(), ...cambios };
    void this.router.navigate([], { relativeTo: this.route, queryParams: aQueryParams(nuevo), queryParamsHandling: 'merge', replaceUrl: reemplazar });
  }

  protected cambiarFiltro(clave: 'estado' | 'prioridad' | 'tipo' | 'agente', evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    const filtros = { ...this.filtros(), [clave]: valor ? (clave === 'agente' ? Number(valor) : valor) : null } as FiltrosPanel;
    this.navegar({ filtros, pagina: 0 });
  }

  // Casilla "Ubicación a confirmar": se guarda en la URL y vuelve a la primera página.
  protected cambiarUbicacion(evento: Event): void {
    const ubicacionAConfirmar = (evento.target as HTMLInputElement).checked;
    this.navegar({ filtros: { ...this.filtros(), ubicacionAConfirmar }, pagina: 0 });
  }

  // Un grupo de botones de selección única para el estado: elegir el que ya está puesto no hace nada.
  protected elegirEstado(estado: EstadoReclamo | null): void {
    if (estado !== this.filtros().estado) {
      this.navegar({ filtros: { ...this.filtros(), estado }, pagina: 0 });
    }
  }

  // Flechas, Inicio y Fin mueven la selección (y el foco) dentro del grupo, como en cualquier grupo de opciones.
  protected teclaEnEstados(evento: KeyboardEvent): void {
    const opciones = this.opcionesEstado();
    const actual = opciones.findIndex((o) => o.elegida);
    let nuevo: number;
    switch (evento.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nuevo = (actual + 1) % opciones.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nuevo = (actual - 1 + opciones.length) % opciones.length;
        break;
      case 'Home':
        nuevo = 0;
        break;
      case 'End':
        nuevo = opciones.length - 1;
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.elegirEstado(opciones[nuevo].valor);
    this.anfitrion.nativeElement.querySelector<HTMLElement>(`#estado-opcion-${nuevo}`)?.focus();
  }

  // ---- Orden: lo comparten los títulos de la tabla y el "Ordenar por" de las tarjetas ----
  // El orden y la dirección van a la URL y se vuelve a la primera página. Una columna nueva arranca con su dirección inicial;
  // tocar la que ya está ordenando invierte la dirección.
  protected ordenarPor(orden: OrdenPanel): void {
    if (orden === this.orden()) {
      this.invertirOrden();
    } else {
      this.navegar({ orden, direccion: DIRECCION_INICIAL[orden], pagina: 0 });
    }
  }

  protected invertirOrden(): void {
    this.navegar({ direccion: invertirDireccion(this.direccion()), pagina: 0 });
  }

  protected cambiarOrden(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    const orden = ORDENES.find((o) => o === valor);
    if (orden && orden !== this.orden()) {
      this.ordenarPor(orden);
    }
  }

  protected ariaSort(orden: OrdenPanel): 'ascending' | 'descending' | 'none' {
    return orden !== this.orden() ? 'none' : this.direccion() === 'asc' ? 'ascending' : 'descending';
  }

  // La flecha de una columna inactiva ya apunta hacia donde va a ordenar al tocarla, así no salta al activarse.
  protected flechaAsc(orden: OrdenPanel): boolean {
    return (orden === this.orden() ? this.direccion() : DIRECCION_INICIAL[orden]) === 'asc';
  }

  protected cambiarVista(vista: VistaPanel): void {
    // Sin límite cargado no hay mapa: el botón queda con aria-disabled y acá se bloquea la acción.
    if (vista === 'mapa' && this.sinLimite()) {
      return;
    }
    if (vista !== this.vista()) {
      this.navegar({ vista });
    }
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
    if (texto === this.filtros().buscar.trim()) {
      return;
    }
    this.ultimoEnviado = texto;
    this.navegar({ filtros: { ...this.filtros(), buscar: texto }, pagina: 0 }, reemplazar);
  }

  protected alternarFiltros(): void {
    if (this.filtrosAbiertos()) {
      this.cerrarFiltros(true);
      return;
    }
    this.filtrosAbiertos.set(true);
    // El foco va al primer control apenas el desplegable se ve.
    afterNextRender(() => this.anfitrion.nativeElement.querySelector<HTMLElement>('#grupo-estado [role="radio"][tabindex="0"]')?.focus(), { injector: this.injector });
  }

  // Con Escape o "Listo" el foco vuelve al botón (para no perderlo); con el clic afuera no.
  protected cerrarFiltros(devolverFoco: boolean): void {
    if (!this.filtrosAbiertos()) {
      return;
    }
    this.filtrosAbiertos.set(false);
    if (devolverFoco) {
      this.anfitrion.nativeElement.querySelector<HTMLElement>('#boton-filtros')?.focus();
    }
  }

  protected clicAfuera(evento: Event): void {
    if (this.filtrosAbiertos() && !this.zonaFiltros()?.nativeElement.contains(evento.target as Node)) {
      this.filtrosAbiertos.set(false);
    }
  }

  // La × de una etiqueta saca solo ese filtro.
  protected quitarFiltro(clave: ClaveFiltro): void {
    const definicion = definicionesActivas(this.filtros()).find((d) => d.clave === clave);
    if (definicion) {
      this.navegar({ filtros: definicion.quitar(this.filtros()), pagina: 0 });
    }
  }

  // "Limpiar" y "Quitar filtros": sacan los filtros del desplegable y dejan la búsqueda como está.
  protected quitarFiltrosActivos(): void {
    this.navegar({ filtros: sinFiltrosDelDesplegable(this.filtros()), pagina: 0 });
  }

  protected limpiarFiltros(): void {
    clearTimeout(this.temporizador);
    this.ultimoEnviado = '';
    this.busqueda.set('');
    this.navegar({ filtros: SIN_FILTROS, pagina: 0 });
  }

  // El tamaño de la página se guarda en la URL y vuelve a la primera.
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

  // ---- Selección (solo en "Solo lista") ----
  protected estaElegido(numero: number): boolean {
    return this.seleccion().has(numero);
  }

  protected alternar(numero: number): void {
    const nueva = new Set(this.seleccion());
    if (!nueva.delete(numero)) {
      nueva.add(numero);
    }
    this.seleccion.set(nueva);
  }

  protected alternarTodos(): void {
    this.seleccion.set(this.todosElegidos() ? new Set() : new Set(this.reclamos().map((r) => r.numero)));
  }

  protected quitarSeleccion(): void {
    this.seleccion.set(new Set());
  }

  // ---- Ventanas ----
  // Por qué no se puede descartar (para la ayuda del botón), o null si se puede.
  protected motivoSinDescarte(r: ReclamoPanelDto): string | null {
    if (sePuedeDescartar(r.estado)) {
      return null;
    }
    return r.estado === 'EN_REPARACION' ? 'No se puede descartar: el reclamo está en reparación' : 'No se puede descartar: el reclamo ya está cerrado';
  }

  protected abrirEstado(reclamos: readonly ReclamoElegido[]): void {
    this.elegidosEnDialogo.set(reclamos);
    this.dialogo.set('estado');
  }

  protected abrirDescarte(reclamos: readonly ReclamoElegido[]): void {
    this.elegidosEnDialogo.set(reclamos);
    this.dialogo.set('descarte');
  }

  protected elegido(r: ReclamoPanelDto): ReclamoElegido {
    return { numero: r.numero, estado: r.estado };
  }

  protected descartarFila(r: ReclamoPanelDto): void {
    if (sePuedeDescartar(r.estado)) {
      this.abrirDescarte([this.elegido(r)]);
    }
  }

  protected cerrarDialogo(): void {
    this.dialogo.set(null);
  }

  // Reintentar la lista, el resumen y el mapa (no los agentes).
  protected reintentar(): void {
    this.recarga.update((n) => n + 1);
  }

  // Algo cambió en el servidor: se vuelve a pedir el resumen, la lista y el mapa.
  protected alAplicar(): void {
    this.recarga.update((n) => n + 1);
    this.cargarAgentes();
    this.avisosPanel.cargar();
  }

  // ---- Mapa ----
  protected alElegirPin(numero: number): void {
    if (this.reclamos().some((r) => r.numero === numero)) {
      this.filaActiva.set(numero);
      document.getElementById(`fila-${numero}`)?.scrollIntoView?.({ block: 'nearest' });
    } else {
      void this.router.navigate(['/', this.slug(), 'panel', 'reclamos', numero]);
    }
  }

  protected textoSinUbicar(): string {
    return textoSinUbicar(this.sinUbicar());
  }

  // La lista con los mismos filtros más "ubicación a confirmar".
  protected readonly paramsListaSinUbicar = computed(() =>
    aQueryParams({ ...this.pantalla(), filtros: { ...this.filtros(), ubicacionAConfirmar: true }, vista: 'lista', pagina: 0 }),
  );

  protected cantidadDeEstado(estado: EstadoReclamo): number {
    return this.resumen()?.porEstado?.[estado] ?? 0;
  }

  protected textoDuplicado(r: ReclamoPanelDto): string | null {
    if (r.numeroOriginal) {
      return `Duplicado de N° ${r.numeroOriginal}`;
    }
    if (r.cantidadDuplicados > 0) {
      return r.cantidadDuplicados === 1 ? '1 duplicado vinculado' : `${r.cantidadDuplicados} duplicados vinculados`;
    }
    return null;
  }
}
