import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { DireccionPanel, FiltrosPanel, OrdenPanel, aParamsDeApi } from '../reclamos/filtros-panel';
import {
  AgenteConCargaDto,
  CambioDeEstadoEnLoteRequest,
  DescarteEnLoteRequest,
  MapaReclamosDto,
  MetricasDto,
  PaginaReclamosPanelDto,
  ReclamoPanelDetalleDto,
  ResultadoEnLoteDto,
  ResumenPanelDto,
} from '../reclamos/modelos-panel';
import { ValorPrioridad } from '../reclamos/prioridad';

const BASE = '/api/panel';

// El panel de reclamos del personal. La comuna sale siempre del token: nunca viaja en la URL ni en el cuerpo.
@Injectable({ providedIn: 'root' })
export class ReclamosPanelService {
  private readonly http = inject(HttpClient);

  // Los valores predeterminados no viajan: sin "orden" el servidor ordena por N° y sin "direccion" va de mayor a menor.
  listar(filtros: FiltrosPanel, pagina: number, tamanio: number, orden: OrdenPanel = 'numero', direccion: DireccionPanel = 'desc'): Observable<PaginaReclamosPanelDto> {
    return this.http.get<PaginaReclamosPanelDto>(`${BASE}/reclamos`, {
      params: { ...aParamsDeApi(filtros), ...(orden !== 'numero' ? { orden } : {}), ...(direccion !== 'desc' ? { direccion } : {}), pagina, tamanio },
    });
  }

  mapa(filtros: FiltrosPanel): Observable<MapaReclamosDto> {
    return this.http.get<MapaReclamosDto>(`${BASE}/reclamos/mapa`, { params: aParamsDeApi(filtros, true, false) });
  }

  // Cuenta por estado: no lleva el filtro de estado, para que el desplegable muestre cuántos hay en cada uno.
  resumen(filtros: FiltrosPanel): Observable<ResumenPanelDto> {
    return this.http.get<ResumenPanelDto>(`${BASE}/reclamos/resumen`, { params: aParamsDeApi(filtros, false) });
  }

  detalle(numero: number): Observable<ReclamoPanelDetalleDto> {
    return this.http.get<ReclamoPanelDetalleDto>(`${BASE}/reclamos/${numero}`);
  }

  // La imagen pide el token: se baja como blob y la pantalla arma la URL de objeto.
  foto(numero: number, idFoto: number): Observable<Blob> {
    return this.http.get(`${BASE}/reclamos/${numero}/fotos/${idFoto}`, { responseType: 'blob' });
  }

  // Sin fechas, el servidor toma los últimos 30 días. Si se manda una, van las dos.
  metricas(desde?: string, hasta?: string): Observable<MetricasDto> {
    return this.http.get<MetricasDto>(`${BASE}/metricas`, { params: desde && hasta ? { desde, hasta } : {} });
  }

  agentes(): Observable<AgenteConCargaDto[]> {
    return this.http.get<AgenteConCargaDto[]>(`${BASE}/agentes`);
  }

  // Asigna o reasigna: devuelve el detalle actualizado.
  asignarAgente(numero: number, idAgente: number): Observable<ReclamoPanelDetalleDto> {
    return this.http.put<ReclamoPanelDetalleDto>(`${BASE}/reclamos/${numero}/agente`, { idAgente });
  }

  // Ubica en el mapa un reclamo que llegó sin punto (MC-75). Responde 204: después se vuelve a pedir el detalle.
  ubicar(numero: number, punto: { latitud: number; longitud: number }): Observable<void> {
    return this.http.put<void>(`${BASE}/reclamos/${numero}/ubicacion`, { latitud: punto.latitud, longitud: punto.longitud });
  }

  // Decide el tipo del reclamo (acepta o corrige la sugerencia de la IA): devuelve el detalle actualizado.
  cambiarTipo(numero: number, tipo: string): Observable<ReclamoPanelDetalleDto> {
    return this.http.put<ReclamoPanelDetalleDto>(`${BASE}/reclamos/${numero}/tipo`, { tipo });
  }

  // Fija la prioridad (confirma la sugerida por la IA o la cambia): devuelve el detalle actualizado.
  cambiarPrioridad(numero: number, prioridad: ValorPrioridad): Observable<ReclamoPanelDetalleDto> {
    return this.http.put<ReclamoPanelDetalleDto>(`${BASE}/reclamos/${numero}/prioridad`, { prioridad });
  }

  // Deja el reclamo como nuevo (no es duplicado de los cercanos), sin cuerpo: devuelve el detalle actualizado.
  marcarNoEsDuplicado(numero: number): Observable<ReclamoPanelDetalleDto> {
    return this.http.put<ReclamoPanelDetalleDto>(`${BASE}/reclamos/${numero}/no-es-duplicado`, null);
  }

  cambiarEstado(pedido: CambioDeEstadoEnLoteRequest): Observable<ResultadoEnLoteDto> {
    return this.http.post<ResultadoEnLoteDto>(`${BASE}/reclamos/cambios-de-estado`, pedido);
  }

  descartar(pedido: DescarteEnLoteRequest): Observable<ResultadoEnLoteDto> {
    return this.http.post<ResultadoEnLoteDto>(`${BASE}/reclamos/descartes`, pedido);
  }
}
