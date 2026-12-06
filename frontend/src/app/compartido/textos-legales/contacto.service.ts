import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type MotivoContacto = 'CONSULTA' | 'SUGERENCIA' | 'PROBLEMA' | 'COMUNA';

export interface ContactoRequest {
  nombre: string;
  correo: string;
  motivo: MotivoContacto;
  mensaje: string;
  // Campo trampa: los robots lo completan, las personas no lo ven. Siempre va vacío.
  sitioWeb: string;
}

@Injectable({ providedIn: 'root' })
export class ContactoService {
  private readonly http = inject(HttpClient);

  // Público: no lleva sesión. Responde 202 sin cuerpo.
  enviar(datos: Omit<ContactoRequest, 'sitioWeb'>, trampa = ''): Observable<void> {
    const cuerpo: ContactoRequest = { ...datos, sitioWeb: trampa };
    return this.http.post<void>('/api/contacto', cuerpo);
  }
}
