import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ComunaDto } from '../../../auth/modelos';
import { mensajeDeError } from '../../../auth/errores';
import { AyudaInfo } from '../../../compartido/ayuda-info/ayuda-info';
import { ReclamosPanelService } from '../../../panel/reclamos-panel.service';
import { Comparacion, comparar } from '../../../reclamos/metricas-comparacion';
import {
  DECIMAL,
  ENTERO,
  errorDelRango,
  esFechaIso,
  esteMes,
  hoyEnArgentina,
  numeroDeDias,
  plural,
  porcentaje,
  textoDeComparacion,
  textoDeDias,
  textoDeSemana,
  ultimosDias,
} from '../../../reclamos/metricas-formato';
import { MetricasDto, TramoAntiguedad } from '../../../reclamos/modelos-panel';
import { BarrasHorizontales, FilaBarra } from './barras-horizontales';
import { ColumnaGrafico, Columnas } from './columnas';

export type OpcionPeriodo = '30' | '7' | 'mes' | 'personalizado';

const OPCIONES: { valor: OpcionPeriodo; nombre: string }[] = [
  { valor: '30', nombre: 'Últimos 30 días' },
  { valor: '7', nombre: 'Últimos 7 días' },
  { valor: 'mes', nombre: 'Este mes' },
  { valor: 'personalizado', nombre: 'Personalizado…' },
];

const TRAMOS: Record<TramoAntiguedad, { nombre: string; eje: string }> = {
  '0-2': { nombre: '0 a 2 días', eje: '0 a 2 días' },
  '3-7': { nombre: '3 a 7 días', eje: '3 a 7' },
  '8-30': { nombre: '8 a 30 días', eje: '8 a 30' },
  MAS_30: { nombre: 'Más de 30 días', eje: 'Más de 30' },
};

const AYUDA_MEDIANA = 'La mediana es el valor del medio: la mitad de los reclamos tardó menos que esto y la otra mitad, más. Un solo caso muy demorado no la distorsiona.';

interface Indicador {
  clave: string;
  rotulo: string;
  valor: string;
  unidad: string;
  cmp: Comparacion;
  ayuda: boolean;
}

interface Segmento {
  clave: string;
  nombre: string;
  cantidad: number;
  tip: string;
}

interface Proporcion {
  rotulo: string;
  porcentaje: number | null;
  detalle: string;
  tip: string;
}

// De mayor a menor; los que no tienen dato quedan al final. Estable: a igual valor, el orden del servidor.
function ordenarFilas(filas: FilaBarra[]): FilaBarra[] {
  return filas.map((f, i) => ({ f, i })).sort((a, b) => (b.f.valor ?? -1) - (a.f.valor ?? -1) || a.i - b.i).map((x) => x.f);
}

// Métricas del panel (MC-21 y MC-102): indicadores comparados con el período anterior, pendientes de hoy, tiempos por tipo,
// descartes, agentes y precisión de la IA. El período queda en la URL (?desde=2026-10-01&hasta=2026-11-03); sin él, el
// servidor toma los últimos 30 días. Antes de pedir se revisa el rango y no se llama al servidor con uno inválido.
@Component({
  selector: 'app-metricas',
  templateUrl: './metricas.html',
  styleUrl: './metricas.scss',
  imports: [RouterLink, AyudaInfo, BarrasHorizontales, Columnas],
  host: {
    '(pointermove)': 'moverTip($event)',
    '(pointerleave)': 'ocultarTip()',
  },
})
export class Metricas {
  readonly slug = input.required<string>();
  readonly comuna = input.required<ComunaDto>();

  private readonly api = inject(ReclamosPanelService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly opciones = OPCIONES;
  protected readonly ayudaMediana = AYUDA_MEDIANA;
  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  // Lo que dice la URL: las dos fechas, o ninguna (30 días del servidor).
  protected readonly enUrl = computed(() => ({ desde: this.params().get('desde'), hasta: this.params().get('hasta') }), {
    equal: (a, b) => a.desde === b.desde && a.hasta === b.hasta,
  });

  // Lo que eligió la persona en el selector; se respeta mientras la URL siga mostrando ese rango.
  private readonly elegida = signal<OpcionPeriodo | null>(null);
  protected readonly opcion = computed<OpcionPeriodo>(() => {
    const e = this.elegida();
    const u = this.enUrl();
    if (e === 'personalizado') {
      return e;
    }
    const hoy = hoyEnArgentina();
    const coincide = (o: OpcionPeriodo) => {
      const r = rangoDe(o, hoy);
      return r !== null && r.desde === u.desde && r.hasta === u.hasta;
    };
    if (e !== null && coincide(e)) {
      return e;
    }
    if (u.desde === null && u.hasta === null) {
      return '30';
    }
    return (['30', '7', 'mes'] as const).find(coincide) ?? 'personalizado';
  });

  protected readonly desdeEscrita = signal('');
  protected readonly hastaEscrita = signal('');
  protected readonly errorFechas = signal<string | null>(null);

  protected readonly datos = signal<MetricasDto | null>(null);
  protected readonly cargando = signal(true);
  // El texto del servidor (por ejemplo FECHAS_INVALIDAS o RANGO_MUY_LARGO), o un aviso de falla de red.
  protected readonly errorServidor = signal<string | null>(null);
  protected readonly fallo = signal(false);
  private readonly intento = signal(0);

  protected readonly tip = signal<{ texto: string; x: number; y: number } | null>(null);

  protected readonly nota = computed(() => {
    const d = this.datos();
    return d ? textoDeComparacion(d.desde, d.hasta, d.dias, d.anterior.desde, d.anterior.hasta) : '';
  });
  protected readonly vacio = computed(() => this.datos()?.reclamosDelPeriodo === 0);

  protected readonly indicadores = computed<Indicador[]>(() => {
    const d = this.datos();
    if (!d) {
      return [];
    }
    const a = d.anterior;
    const recibidosAnterior = a.reclamosDelPeriodo ?? a.recibidos ?? null;
    const dias = (v: number | null) => (v === null ? { valor: 'Sin datos', unidad: '' } : { valor: numeroDeDias(v), unidad: 'días' });
    return [
      { clave: 'recibidos', rotulo: 'Reclamos recibidos', valor: ENTERO.format(d.reclamosDelPeriodo), unidad: '', cmp: comparar('recibidos', d.reclamosDelPeriodo, recibidosAnterior), ayuda: false },
      { clave: 'resueltos', rotulo: 'Resueltos', valor: ENTERO.format(d.resueltos), unidad: '', cmp: comparar('resueltos', d.resueltos, a.resueltos), ayuda: false },
      {
        clave: 'tasa',
        rotulo: 'Tasa de resolución',
        valor: d.tasaResolucion === null ? 'Sin datos' : DECIMAL.format(d.tasaResolucion),
        unidad: d.tasaResolucion === null ? '' : '%',
        cmp: comparar('tasa', d.tasaResolucion, a.tasaResolucion),
        ayuda: false,
      },
      { clave: 'asignar', rotulo: 'Hasta asignar (mediana)', ...dias(d.medianaDiasHastaAsignar), cmp: comparar('dias', d.medianaDiasHastaAsignar, a.medianaDiasHastaAsignar), ayuda: true },
      { clave: 'resolver', rotulo: 'Hasta resolver (mediana)', ...dias(d.medianaDiasHastaResolver), cmp: comparar('dias', d.medianaDiasHastaResolver, a.medianaDiasHastaResolver), ayuda: true },
    ];
  });

  protected readonly pendientesTotal = computed(() => {
    const p = this.datos()?.pendientes.porEstado;
    return p ? p.RECIBIDO + p.ASIGNADO + p.EN_REPARACION : 0;
  });
  protected readonly segmentos = computed<Segmento[]>(() => {
    const p = this.datos()?.pendientes.porEstado;
    const total = this.pendientesTotal();
    if (!p) {
      return [];
    }
    const seg = (clave: string, nombre: string, cantidad: number): Segmento => ({
      clave,
      nombre,
      cantidad,
      tip: `${nombre}: ${ENTERO.format(cantidad)} (${porcentaje(cantidad, total) ?? 0} %)`,
    });
    return [seg('recibido', 'Recibidos', p.RECIBIDO), seg('asignado', 'Asignados', p.ASIGNADO), seg('reparacion', 'En reparación', p.EN_REPARACION)];
  });

  protected readonly antiguedad = computed<ColumnaGrafico[]>(() =>
    (this.datos()?.pendientes.porAntiguedad ?? []).map((t) => ({
      nombre: TRAMOS[t.tramo].nombre,
      eje: TRAMOS[t.tramo].eje,
      valor: t.cantidad,
      tip: `${TRAMOS[t.tramo].nombre}: ${ENTERO.format(t.cantidad)}`,
    })),
  );
  protected readonly masAntiguo = computed(() => {
    const m = this.datos()?.pendientes.masAntiguo;
    if (!m) {
      return null;
    }
    const estado = m.estado === 'RECIBIDO' ? 'recibido y sin asignar' : m.estado === 'ASIGNADO' ? 'asignado' : m.estado === 'EN_REPARACION' ? 'en reparación' : '';
    return { numero: m.numero, frase: `lleva ${plural(m.dias, 'día', 'días')}${estado ? ' ' + estado : ''}` };
  });

  protected readonly resolucionPorTipo = computed<FilaBarra[]>(() =>
    ordenarFilas(
      (this.datos()?.resolucionPorTipo ?? []).map((t) => ({
        nombre: t.tipoNombre,
        valor: t.medianaDias,
        texto: textoDeDias(t.medianaDias),
        tip: t.medianaDias === null ? `${t.tipoNombre}: sin resueltos en el período` : `${t.tipoNombre}: ${textoDeDias(t.medianaDias)} (${plural(t.resueltos, 'resuelto', 'resueltos')})`,
      })),
    ),
  );

  protected readonly totalDescartes = computed(() => (this.datos()?.descartesPorMotivo ?? []).reduce((s, m) => s + m.cantidad, 0));
  protected readonly textoDescartes = computed(() => {
    const n = this.totalDescartes();
    return n === 0 ? 'No hubo descartes en el período.' : `${plural(n, 'descartado', 'descartados')} en el período.`;
  });
  protected readonly descartes = computed<FilaBarra[]>(() =>
    ordenarFilas((this.datos()?.descartesPorMotivo ?? []).map((m) => ({ nombre: m.motivoNombre, valor: m.cantidad, texto: ENTERO.format(m.cantidad), tip: `${m.motivoNombre}: ${ENTERO.format(m.cantidad)}` }))),
  );

  protected readonly agentes = computed(() => {
    const lista = this.datos()?.porAgente ?? [];
    const maximo = Math.max(0, ...lista.map((a) => a.enCurso));
    return lista.map((a) => ({ ...a, ancho: maximo > 0 ? Math.max(4, Math.round((a.enCurso / maximo) * 100)) : 0, reparacion: textoDeDias(a.medianaDiasReparacion) }));
  });

  protected readonly proporciones = computed<Proporcion[]>(() => {
    const ia = this.datos()?.ia;
    if (!ia) {
      return [];
    }
    const t = ia.tipo.aceptados + ia.tipo.corregidos;
    const p = ia.prioridad.iguales + ia.prioridad.distintas;
    const du = ia.duplicados.vinculados + ia.duplicados.nuevos;
    return [
      {
        rotulo: 'Tipo de problema aceptado',
        porcentaje: porcentaje(ia.tipo.aceptados, t),
        detalle: t === 0 ? 'Todavía no hay sugerencias para medir.' : `${ia.tipo.aceptados} de ${plural(t, 'sugerencia', 'sugerencias')}; el personal corrigió ${ia.tipo.corregidos}.`,
        tip: `${plural(ia.tipo.aceptados, 'aceptado', 'aceptados')}, ${plural(ia.tipo.corregidos, 'corregido', 'corregidos')}`,
      },
      {
        rotulo: 'Prioridad igual a la que fijó el personal',
        porcentaje: porcentaje(ia.prioridad.iguales, p),
        detalle: p === 0 ? 'Todavía no hay prioridades para comparar.' : `${ia.prioridad.iguales} de ${p}; en ${ia.prioridad.distintas} el personal eligió otra.`,
        tip: `${ia.prioridad.iguales} de ${p} coincidieron`,
      },
      {
        rotulo: 'Posibles duplicados que eran duplicados',
        porcentaje: porcentaje(ia.duplicados.vinculados, du),
        detalle:
          du === 0
            ? 'Todavía no hubo avisos de posibles duplicados.'
            : `De ${plural(du, 'aviso', 'avisos')}, ${ia.duplicados.vinculados} ${ia.duplicados.vinculados === 1 ? 'se vinculó' : 'se vincularon'} y ${ia.duplicados.nuevos} ${ia.duplicados.nuevos === 1 ? 'se marcó' : 'se marcaron'} como reclamo nuevo.`,
        tip: `${ia.duplicados.vinculados} de ${plural(du, 'aviso', 'avisos')} terminaron vinculados`,
      },
    ];
  });

  protected readonly porSemana = computed<ColumnaGrafico[]>(() =>
    (this.datos()?.porSemana ?? []).map((s) => ({
      nombre: `Semana del ${textoDeSemana(s.desde, s.hasta)}`,
      eje: textoDeSemana(s.desde, s.hasta).split(' al ')[0],
      valor: s.cantidad,
      tip: `Semana del ${textoDeSemana(s.desde, s.hasta)}: ${ENTERO.format(s.cantidad)}`,
    })),
  );
  protected readonly porTipo = computed<FilaBarra[]>(() =>
    ordenarFilas((this.datos()?.porTipo ?? []).map((t) => ({ nombre: t.tipoNombre, valor: t.cantidad, texto: ENTERO.format(t.cantidad), tip: `${t.tipoNombre}: ${ENTERO.format(t.cantidad)}` }))),
  );

  protected readonly numero = (n: number) => ENTERO.format(n);

  constructor() {
    // Lo escrito en los campos sigue a la URL (por ejemplo al volver atrás); sin fechas en la URL, a lo que informó el servidor.
    effect(() => {
      const u = this.enUrl();
      untracked(() => {
        if (u.desde !== null || u.hasta !== null) {
          this.desdeEscrita.set(u.desde ?? '');
          this.hastaEscrita.set(u.hasta ?? '');
        }
      });
    });

    effect((alLimpiar) => {
      const { desde, hasta } = this.enUrl();
      this.intento();
      const conFechas = desde !== null || hasta !== null;
      if (conFechas) {
        const error = errorDelRango(desde, hasta);
        if (error) {
          // No se llama al servidor con un rango que ya se sabe inválido.
          untracked(() => {
            this.errorFechas.set(error);
            this.errorServidor.set(null);
            this.fallo.set(false);
            this.datos.set(null);
            this.cargando.set(false);
          });
          return;
        }
      }
      untracked(() => {
        this.errorFechas.set(null);
        this.errorServidor.set(null);
        this.fallo.set(false);
        this.cargando.set(true);
      });
      const sub = this.api.metricas(desde ?? undefined, hasta ?? undefined).subscribe({
        next: (m) => {
          this.datos.set(m);
          this.cargando.set(false);
          if (!conFechas) {
            this.desdeEscrita.set(m.desde);
            this.hastaEscrita.set(m.hasta);
          }
        },
        error: (e: unknown) => {
          this.datos.set(null);
          this.cargando.set(false);
          if (e instanceof HttpErrorResponse && e.status === 400) {
            this.errorServidor.set(mensajeDeError(e));
          } else {
            this.fallo.set(true);
          }
        },
      });
      alLimpiar(() => sub.unsubscribe());
    });
  }

  protected elegir(evento: Event): void {
    const o = (evento.target as HTMLSelectElement).value as OpcionPeriodo;
    this.elegida.set(o);
    this.errorFechas.set(null);
    const r = rangoDe(o, hoyEnArgentina());
    if (r) {
      this.desdeEscrita.set(r.desde);
      this.hastaEscrita.set(r.hasta);
      this.irA(r.desde, r.hasta);
    }
  }

  protected escribirDesde(evento: Event): void {
    this.desdeEscrita.set((evento.target as HTMLInputElement).value);
  }

  protected escribirHasta(evento: Event): void {
    this.hastaEscrita.set((evento.target as HTMLInputElement).value);
  }

  // "Ver métricas": revisa las fechas escritas y, si están bien, las pone en la URL (eso dispara el pedido).
  protected aplicar(evento?: Event): void {
    evento?.preventDefault();
    const desde = this.desdeEscrita();
    const hasta = this.hastaEscrita();
    const error = errorDelRango(desde, hasta);
    this.errorFechas.set(error);
    if (!error && esFechaIso(desde) && esFechaIso(hasta)) {
      this.irA(desde, hasta);
    }
  }

  protected reintentar(): void {
    this.intento.update((n) => n + 1);
  }

  // Valores al pasar el mouse: cada marca del gráfico trae su texto en data-tip. En el celular no hay "pasar", y el mismo
  // dato está siempre en el texto o en la tabla del gráfico.
  protected moverTip(e: PointerEvent): void {
    const marca = e.pointerType === 'mouse' ? (e.target as Element).closest?.('[data-tip]') : null;
    const texto = marca?.getAttribute('data-tip');
    if (!texto) {
      this.tip.set(null);
      return;
    }
    const ancho = typeof window === 'undefined' ? 1024 : window.innerWidth;
    this.tip.set({ texto, x: Math.max(8, Math.min(e.clientX + 12, ancho - 250)), y: Math.max(8, e.clientY - 38) });
  }

  protected ocultarTip(): void {
    this.tip.set(null);
  }

  private irA(desde: string, hasta: string): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { desde, hasta }, queryParamsHandling: 'merge' });
  }
}

function rangoDe(o: OpcionPeriodo, hoy: string): { desde: string; hasta: string } | null {
  switch (o) {
    case '30':
      return ultimosDias(30, hoy);
    case '7':
      return ultimosDias(7, hoy);
    case 'mes':
      return esteMes(hoy);
    default:
      return null;
  }
}
