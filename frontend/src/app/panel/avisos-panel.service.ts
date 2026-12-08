import { Injectable, computed, inject, signal } from '@angular/core';
import { Params } from '@angular/router';
import { SIN_FILTROS } from '../reclamos/filtros-panel';
import { diasDesde } from '../reclamos/estilo-estados';
import { ResumenPanelDto } from '../reclamos/modelos-panel';
import { ReclamosPanelService } from './reclamos-panel.service';

// "El más antiguo es de hace 5 días."
export function textoDelAviso(resumen: ResumenPanelDto, ahora = new Date()): string {
  const n = resumen.sinAsignar;
  const principal = n === 1 ? '1 reclamo espera que lo asignes.' : `${n} reclamos esperan que los asignes.`;
  if (!resumen.sinAsignarMasAntiguo) {
    return principal;
  }
  return `${principal} El más antiguo es ${cuandoEsElMasAntiguo(resumen.sinAsignarMasAntiguo, ahora)}.`;
}

function cuandoEsElMasAntiguo(masAntiguo: string, ahora: Date): string {
  const dias = diasDesde(masAntiguo, ahora);
  return dias === 0 ? 'de hoy' : dias === 1 ? 'de hace 1 día' : `de hace ${dias} días`;
}

// Título y detalle de cada aviso de la campanita: "27 reclamos sin asignar" y "El más antiguo es de hace 19 días".
export function tituloSinAsignar(n: number): string {
  return n === 1 ? '1 reclamo sin asignar' : `${n} reclamos sin asignar`;
}

export function detalleSinAsignar(resumen: ResumenPanelDto, ahora = new Date()): string {
  return resumen.sinAsignarMasAntiguo ? `El más antiguo es ${cuandoEsElMasAntiguo(resumen.sinAsignarMasAntiguo, ahora)}` : 'Esperan que los asignes';
}

export function tituloSinUbicar(n: number): string {
  return n === 1 ? '1 reclamo sin ubicar' : `${n} reclamos sin ubicar`;
}

export function detalleSinUbicar(n: number): string {
  return n === 1 ? 'No aparece en el mapa' : 'No aparecen en el mapa';
}

export function textoSinUbicar(n: number): string {
  return n === 1 ? '1 reclamo sin ubicar no aparece en el mapa' : `${n} reclamos sin ubicar no aparecen en el mapa`;
}

export type ClaveAviso = 'sinAsignar' | 'sinUbicar';

export interface AvisoPanel {
  clave: ClaveAviso;
  texto: string;
  titulo: string;
  detalle: string;
  cantidad: number;
  // Los query params de la lista a la que lleva el aviso.
  params: Params;
}

// Avisos del panel para la campanita de la barra (escritorio). Salen del resumen y del mapa SIN filtros, así que son los
// mismos en todas las pantallas del panel. Un aviso se "ve" al tocarlo: queda guardada la cantidad que se vio y el aviso
// reaparece si esa cantidad cambia. Se guarda en memoria (igual que la X del aviso de sin asignar): se pierde al recargar.
@Injectable({ providedIn: 'root' })
export class AvisosPanelService {
  private readonly api = inject(ReclamosPanelService);

  private readonly resumen = signal<ResumenPanelDto | null>(null);
  private readonly sinUbicar = signal(0);
  private readonly vistos = signal<Partial<Record<ClaveAviso, number>>>({});

  // Los avisos que hoy corresponden (con cantidad mayor a cero), vistos o no.
  private readonly todos = computed<AvisoPanel[]>(() => {
    const lista: AvisoPanel[] = [];
    const r = this.resumen();
    if (r && r.sinAsignar > 0) {
      lista.push({ clave: 'sinAsignar', texto: textoDelAviso(r), titulo: tituloSinAsignar(r.sinAsignar), detalle: detalleSinAsignar(r), cantidad: r.sinAsignar, params: { estado: 'RECIBIDO', vista: 'lista' } });
    }
    if (this.sinUbicar() > 0) {
      lista.push({ clave: 'sinUbicar', texto: textoSinUbicar(this.sinUbicar()), titulo: tituloSinUbicar(this.sinUbicar()), detalle: detalleSinUbicar(this.sinUbicar()), cantidad: this.sinUbicar(), params: { ubicacionAConfirmar: 'true', vista: 'lista' } });
    }
    return lista;
  });

  // Los que todavía no se tocaron (o cambiaron de cantidad desde que se tocaron).
  readonly pendientes = computed(() => this.todos().filter((a) => this.vistos()[a.clave] !== a.cantidad));

  cargar(): void {
    this.api.resumen(SIN_FILTROS).subscribe({ next: (r) => this.resumen.set(r), error: () => undefined });
    this.api.mapa(SIN_FILTROS).subscribe({ next: (m) => this.sinUbicar.set(m.sinUbicar ?? 0), error: () => undefined });
  }

  marcarVisto(aviso: AvisoPanel): void {
    this.vistos.update((v) => ({ ...v, [aviso.clave]: aviso.cantidad }));
  }

  marcarTodosVistos(): void {
    this.vistos.update((v) => {
      const siguiente = { ...v };
      for (const a of this.pendientes()) {
        siguiente[a.clave] = a.cantidad;
      }
      return siguiente;
    });
  }

  limpiar(): void {
    this.resumen.set(null);
    this.sinUbicar.set(0);
    this.vistos.set({});
  }
}
