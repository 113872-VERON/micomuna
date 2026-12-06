import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ComunaDto, ComunaResumenDto } from './modelos';

@Injectable({ providedIn: 'root' })
export class ComunaService {
  private readonly http = inject(HttpClient);

  // Comunas activas, para la página de inicio. Pública: no lleva sesión.
  listar(): Observable<ComunaResumenDto[]> {
    return this.http.get<ComunaResumenDto[]>('/api/comunas');
  }

  obtener(slug: string): Observable<ComunaDto> {
    return this.http.get<ComunaDto>(`/api/comunas/${encodeURIComponent(slug)}`);
  }
}
