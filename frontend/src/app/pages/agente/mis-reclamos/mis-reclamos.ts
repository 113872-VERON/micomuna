import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EMPTY, expand, toArray } from 'rxjs';
import { ComunaDto } from '../../../auth/modelos';
import { ChipEstado } from '../../../compartido/estado-reclamo/chip-estado';
import { Dialogo } from '../../../compartido/dialogo/dialogo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { ChipPrioridad } from '../../../compartido/prioridad/chip-prioridad';
import { OrdenAgente, ReclamoConDistancia, conDistancias, ordenar, textoDeDistancia } from '../../../agente/distancia';
import { GrupoAgente, ReclamoAgenteDto } from '../../../agente/modelos-agente';
import { ReclamosAgenteService } from '../../../agente/reclamos-agente.service';
import { Coordenadas } from '../../../reclamos/modelos';
import { rangoDePrioridad } from '../../../reclamos/prioridad';
import { nombreDeEstado } from '../../../reclamos/seguimiento';
import { SinUbicacion, UbicacionService } from '../../../reclamos/ubicacion.service';

const POR_PAGINA = 100;

export const OPCIONES_DE_ORDEN: readonly { valor: OrdenAgente; nombre: string; explicacion: string }[] = [
  { valor: 'fecha', nombre: 'Fecha', explicacion: 'Los más antiguos primero.' },
  { valor: 'tipo', nombre: 'Tipo', explicacion: 'Agrupados por tipo de problema, con un título por cada grupo.' },
  { valor: 'distancia', nombre: 'Distancia', explicacion: 'Los más cerca de donde estás primero, en línea recta.' },
  { valor: 'prioridad', nombre: 'Prioridad', explicacion: 'Los de prioridad alta primero; a igual prioridad, el más cerca si tenemos tu ubicación y si no, el más antiguo. Sin prioridad al final.' },
];

type EstadoUbicacion = 'pidiendo' | 'ok' | 'permiso' | 'no-disponible' | 'otro';

// En la computadora (desde 900 px) los reclamos van en una tabla: cada encabezado ordena y hay un filtro arriba.
// En el teléfono siguen las tarjetas con "Ordenar por".
export const ESCRITORIO = '(min-width: 900px)';
// Cuántos reclamos por página puede elegir el agente, como en las demás tablas del sistema.
export const TAMANIOS_TABLA: readonly number[] = [10, 25, 50];
export type ColumnaAgente = 'numero' | 'estado' | 'prioridad' | 'tipo' | 'direccion' | 'distancia' | 'fecha';
export interface OrdenDeTabla { columna: ColumnaAgente; sentido: 'asc' | 'desc' }

const tiempo = (fecha: string) => {
  const t = new Date(fecha).getTime();
  return Number.isNaN(t) ? 0 : t;
};
const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Compara dos filas por una columna. Lo que no tiene valor (sin distancia, sin dirección) va siempre al final.
export function compararFilas(a: ReclamoConDistancia, b: ReclamoConDistancia, orden: OrdenDeTabla, resueltos: boolean): number {
  const s = orden.sentido === 'asc' ? 1 : -1;
  const fecha = (x: ReclamoConDistancia) => tiempo(resueltos ? x.reclamo.estadoCambiadoEn : x.reclamo.creadoEn);
  const desempate = (fecha(a) - fecha(b)) || a.reclamo.numero - b.reclamo.numero;
  const alFinal = (va: unknown, vb: unknown) => (va === null ? 1 : -1) * (va === vb ? 0 : 1);
  switch (orden.columna) {
    case 'numero':
      return s * (a.reclamo.numero - b.reclamo.numero);
    case 'estado':
      return s * nombreDeEstado(a.reclamo.estado).localeCompare(nombreDeEstado(b.reclamo.estado), 'es') || desempate;
    case 'prioridad':
      return s * (rangoDePrioridad(a.reclamo.prioridad) - rangoDePrioridad(b.reclamo.prioridad)) || desempate;
    case 'tipo':
      return s * a.reclamo.tipoNombre.localeCompare(b.reclamo.tipoNombre, 'es') || desempate;
    case 'direccion':
      if (!a.reclamo.direccion || !b.reclamo.direccion) {
        return a.reclamo.direccion || b.reclamo.direccion ? alFinal(a.reclamo.direccion || null, b.reclamo.direccion || null) : desempate;
      }
      return s * a.reclamo.direccion.localeCompare(b.reclamo.direccion, 'es') || desempate;
    case 'distancia':
      if (a.metros === null || b.metros === null) {
        return a.metros === b.metros ? desempate : alFinal(a.metros, b.metros);
      }
      return s * (a.metros - b.metros) || desempate;
    case 'fecha':
      return s * desempate;
  }
}

// "Mis reclamos" del agente (MC-20): los que tiene asignados, en "Para hacer" y "Resueltos". La distancia se calcula
// acá, en el teléfono, con el GPS: la ubicación del agente no se manda al servidor ni se guarda.
@Component({
  selector: 'app-mis-reclamos',
  imports: [DatePipe, RouterLink, ChipEstado, ChipPrioridad, IconoTipo, Dialogo],
  templateUrl: './mis-reclamos.html',
  styleUrl: './mis-reclamos.scss',
})
export class MisReclamos {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();

  private readonly api = inject(ReclamosAgenteService);
  private readonly ubicaciones = inject(UbicacionService);

  protected readonly opciones = OPCIONES_DE_ORDEN;
  protected readonly grupo = signal<GrupoAgente>('PARA_HACER');
  protected readonly orden = signal<OrdenAgente>('fecha');
  protected readonly hojaAbierta = signal(false);

  private readonly router = inject(Router);
  protected readonly escritorio = signal(false);
  // Por defecto, Para hacer del más antiguo al más nuevo y Resueltos del más reciente al más viejo.
  protected readonly ordenTabla = signal<OrdenDeTabla>({ columna: 'fecha', sentido: 'asc' });
  protected readonly filtroTexto = signal('');
  protected readonly filtroTipo = signal('');
  protected readonly tamanios = TAMANIOS_TABLA;
  protected readonly tamanioTabla = signal(10);
  // Vuelve a la primera página cuando cambia la pestaña, el filtro, el orden o la cantidad por página.
  protected readonly paginaTabla = linkedSignal<unknown[], number>({
    source: () => [this.grupo(), this.filtroTexto(), this.filtroTipo(), this.ordenTabla(), this.tamanioTabla()],
    computation: () => 0,
  });

  protected readonly carga = signal<'cargando' | 'lista' | 'error'>('cargando');
  protected readonly reclamos = signal<readonly ReclamoAgenteDto[]>([]);
  protected readonly total = signal(0);
  protected readonly cargandoMas = signal(false);
  protected readonly errorMas = signal(false);
  private readonly intento = signal(0);

  protected readonly ubicacion = signal<Coordenadas | null>(null);
  protected readonly estadoUbicacion = signal<EstadoUbicacion>('pidiendo');

  protected readonly paraHacer = computed(() => this.grupo() === 'PARA_HACER');
  // Sin ubicación no se puede ordenar por distancia: se usa la fecha.
  protected readonly ordenEfectivo = computed<OrdenAgente>(() => (this.orden() === 'distancia' && !this.ubicacion() ? 'fecha' : this.orden()));
  protected readonly nombreDelOrden = computed(() => this.opciones.find((o) => o.valor === this.ordenEfectivo())?.nombre ?? 'Fecha');
  protected readonly cayoAFecha = computed(() => this.orden() === 'distancia' && !this.ubicacion());
  protected readonly grupos = computed(() =>
    this.paraHacer()
      ? ordenar(conDistancias(this.reclamos(), this.ubicacion()), this.ordenEfectivo())
      : // Los resueltos vienen del servidor del más reciente al más viejo y no llevan distancia.
        [{ titulo: null, tarjetas: conDistancias(this.reclamos(), null) }],
  );
  // "Ver más" es solo de Resueltos: Para hacer ya viene completo.
  protected readonly hayMas = computed(() => !this.paraHacer() && this.reclamos().length < this.total());
  // En la computadora Resueltos también viene completo y se pagina en la tabla.
  protected readonly sinUbicacion = computed(() => this.paraHacer() && this.estadoUbicacion() !== 'ok' && this.estadoUbicacion() !== 'pidiendo');
  protected readonly textoDeDistancia = textoDeDistancia;
  protected readonly nombreDeEstado = nombreDeEstado;

  // ---- Tabla de la computadora ----
  protected readonly tiposCargados = computed(() => {
    const vistos = new Map<string, string>();
    this.reclamos().forEach((r) => vistos.set(r.tipo, r.tipoNombre));
    return [...vistos].map(([codigo, nombre]) => ({ codigo, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  });
  protected readonly hayFiltro = computed(() => this.filtroTexto().trim() !== '' || this.filtroTipo() !== '');
  protected readonly filas = computed(() => {
    const busca = sinTildes(this.filtroTexto().trim());
    const tipo = this.filtroTipo();
    const resueltos = !this.paraHacer();
    return conDistancias(this.reclamos(), resueltos ? null : this.ubicacion())
      .filter(({ reclamo: r }) => (!tipo || r.tipo === tipo) && (!busca || sinTildes(`${r.numero} ${r.tipoNombre} ${r.direccion ?? ''} ${nombreDeEstado(r.estado)}`).includes(busca)))
      .sort((a, b) => compararFilas(a, b, this.ordenTabla(), resueltos));
  });
  protected readonly totalPaginasTabla = computed(() => Math.max(1, Math.ceil(this.filas().length / this.tamanioTabla())));
  protected readonly filasVisibles = computed(() => {
    const desde = Math.min(this.paginaTabla(), this.totalPaginasTabla() - 1) * this.tamanioTabla();
    return this.filas().slice(desde, desde + this.tamanioTabla());
  });

  constructor() {
    if (typeof matchMedia === 'function') {
      const consulta = matchMedia(ESCRITORIO);
      this.escritorio.set(consulta.matches);
      const alCambiar = (e: MediaQueryListEvent) => this.escritorio.set(e.matches);
      consulta.addEventListener?.('change', alCambiar);
      inject(DestroyRef).onDestroy(() => consulta.removeEventListener?.('change', alCambiar));
    }
    this.actualizarUbicacion();
    effect((alLimpiar) => {
      const grupo = this.grupo();
      this.intento();
      untracked(() => {
        this.carga.set('cargando');
        this.reclamos.set([]);
        this.errorMas.set(false);
      });
      // "Para hacer" se carga entera (de a 100 hasta completar el total): así ordenar por distancia o por tipo es sobre
      // todos los reclamos del agente. "Resueltos" sigue paginado con "Ver más" en el teléfono; en la computadora también se
      // carga entero, porque la tabla ordena, filtra y pagina sobre todos.
      const sub = this.api
        .listar(grupo, 0, POR_PAGINA)
        .pipe(
          expand((p, i) => ((grupo === 'PARA_HACER' || untracked(this.escritorio)) && p.reclamos.length > 0 && (i + 1) * POR_PAGINA < p.total ? this.api.listar(grupo, i + 1, POR_PAGINA) : EMPTY)),
          toArray(),
        )
        .subscribe({
          next: (paginas) => {
            this.reclamos.set(paginas.flatMap((p) => p.reclamos));
            this.total.set(paginas[paginas.length - 1]?.total ?? 0);
            this.carga.set('lista');
          },
          error: () => this.carga.set('error'),
        });
      alLimpiar(() => sub.unsubscribe());
    });
  }

  // Toma la ubicación una sola vez (al abrir, o cuando el agente lo pide). Solo se usa para calcular distancias acá.
  protected async actualizarUbicacion(): Promise<void> {
    this.estadoUbicacion.set('pidiendo');
    try {
      this.ubicacion.set(await this.ubicaciones.obtener());
      this.estadoUbicacion.set('ok');
    } catch (e) {
      this.ubicacion.set(null);
      this.estadoUbicacion.set(e instanceof SinUbicacion ? (e.motivo === 'permiso' ? 'permiso' : e.motivo === 'no-disponible' ? 'no-disponible' : 'otro') : 'otro');
    }
  }

  // "Actualizar": vuelve a pedir la lista y la ubicación.
  protected actualizar(): void {
    void this.actualizarUbicacion();
    this.intento.update((n) => n + 1);
  }

  protected reintentar(): void {
    this.intento.update((n) => n + 1);
  }

  protected elegirGrupo(grupo: GrupoAgente): void {
    if (grupo !== this.grupo()) {
      this.ordenTabla.set({ columna: 'fecha', sentido: grupo === 'PARA_HACER' ? 'asc' : 'desc' });
    }
    this.grupo.set(grupo);
  }

  // Tocar un encabezado ordena por esa columna; tocarlo de nuevo invierte el sentido.
  protected ordenarPor(columna: ColumnaAgente): void {
    const actual = this.ordenTabla();
    this.ordenTabla.set({ columna, sentido: actual.columna === columna && actual.sentido === 'asc' ? 'desc' : 'asc' });
  }

  protected ariaSort(columna: ColumnaAgente): 'ascending' | 'descending' | 'none' {
    const o = this.ordenTabla();
    return o.columna !== columna ? 'none' : o.sentido === 'asc' ? 'ascending' : 'descending';
  }

  protected irAPaginaTabla(pagina: number): void {
    if (pagina >= 0 && pagina < this.totalPaginasTabla()) {
      this.paginaTabla.set(pagina);
    }
  }

  protected cambiarTamanio(evento: Event): void {
    const tamanio = Number((evento.target as HTMLSelectElement).value);
    if (TAMANIOS_TABLA.includes(tamanio)) {
      this.tamanioTabla.set(tamanio);
    }
  }

  protected limpiarFiltro(): void {
    this.filtroTexto.set('');
    this.filtroTipo.set('');
  }

  // Toda la fila lleva al detalle (el número es además un enlace, para el teclado).
  protected abrir(numero: number, evento: MouseEvent): void {
    if ((evento.target as HTMLElement).closest('a')) {
      return;
    }
    void this.router.navigate(['/', this.slug(), 'agente', 'reclamos', numero]);
  }

  // Flechas izquierda y derecha pasan de una pestaña a la otra (patrón de pestañas del teclado).
  protected teclaEnPestanas(evento: KeyboardEvent): void {
    if (evento.key === 'ArrowRight' || evento.key === 'ArrowLeft') {
      evento.preventDefault();
      const nuevo: GrupoAgente = this.grupo() === 'PARA_HACER' ? 'RESUELTOS' : 'PARA_HACER';
      this.elegirGrupo(nuevo);
      queueMicrotask(() => document.getElementById(nuevo === 'PARA_HACER' ? 'pestana-para-hacer' : 'pestana-resueltos')?.focus());
    }
  }

  protected elegirOrden(orden: OrdenAgente): void {
    this.orden.set(orden);
    this.hojaAbierta.set(false);
  }

  protected verMas(): void {
    if (this.cargandoMas()) {
      return;
    }
    this.cargandoMas.set(true);
    this.errorMas.set(false);
    this.api.listar(this.grupo(), Math.floor(this.reclamos().length / POR_PAGINA), POR_PAGINA).subscribe({
      next: (p) => {
        this.reclamos.update((lista) => [...lista, ...p.reclamos]);
        this.total.set(p.total);
        this.cargandoMas.set(false);
      },
      error: () => {
        this.errorMas.set(true);
        this.cargandoMas.set(false);
      },
    });
  }

  protected distanciaDe(metros: number | null): string | null {
    return metros === null ? null : textoDeDistancia(metros) || null;
  }
}
