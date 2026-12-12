import { Component, computed, input, output, signal } from '@angular/core';
import { Dialogo } from '../../../compartido/dialogo/dialogo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { IconoPrioridad } from '../../../compartido/prioridad/icono-prioridad';
import { ValorPrioridad } from '../../../reclamos/prioridad';

export interface OpcionParaElegir {
  valor: string;
  nombre: string;
  // "Actual" o "Sugerida por la IA": debajo del nombre, para no tener que recordar lo que había en la pantalla de atrás.
  nota?: string;
  // La que el reclamo ya tiene se ve, pero no se puede elegir (el servidor la rechaza).
  deshabilitada?: boolean;
}

// La ventana para cambiar la prioridad o el tipo de un reclamo: una tarjeta por opción (de selección única), Guardar y
// Cancelar. Nada se guarda al elegir. Quien la usa hace el pedido al servidor y la saca de la pantalla al terminar.
@Component({
  selector: 'app-dialogo-elegir',
  imports: [Dialogo, IconoTipo, IconoPrioridad],
  template: `
    <app-dialogo [titulo]="titulo()" [angosto]="true" [bloqueado]="guardando()" (cerrar)="cerrar.emit()">
      <p class="quien">Reclamo N° {{ numero() }}</p>

      @if (errorCarga(); as m) {
        <div class="caja-error" role="alert">{{ m }}</div>
        <div class="acciones">
          <button type="button" class="btn texto" (click)="cerrar.emit()">Cancelar</button>
          <button type="button" class="btn pri" (click)="reintentar.emit()">Reintentar</button>
        </div>
      } @else if (opciones().length === 0) {
        <p role="status">Cargando…</p>
      } @else {
        <fieldset [disabled]="guardando()" [attr.aria-describedby]="falta() ? 'falta-elegir' : null">
          <legend class="solo-lector">{{ leyenda() }}</legend>
          @for (o of opciones(); track o.valor) {
            <label class="opcion" [attr.data-valor]="o.valor">
              <input class="solo-lector" type="radio" name="opcion-elegida" [value]="o.valor" [checked]="elegida() === o.valor" [disabled]="o.deshabilitada ?? false" (change)="elegir(o.valor)" />
              @if (dibujo() === 'prioridad') {
                <app-icono-prioridad [valor]="prioridadDe(o.valor)" [tamano]="28" />
              } @else {
                <app-icono-tipo [codigo]="o.valor" [tamano]="28" />
              }
              <span class="nombre">{{ o.nombre }}</span>
              @if (o.nota) {
                &ngsp;<span class="nota">{{ o.nota }}</span>
              }
              <svg class="tilde" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </label>
          }
        </fieldset>
        @if (falta()) {
          <p id="falta-elegir" class="msg-error" role="alert">{{ textoFalta() }}</p>
        }
        @if (error(); as m) {
          <div class="caja-error" role="alert">{{ m }}</div>
        }
        <div class="acciones">
          <button type="button" class="btn texto" [disabled]="guardando()" (click)="cerrar.emit()">Cancelar</button>
          <button type="button" class="btn pri" [disabled]="guardando()" (click)="confirmar()">{{ guardando() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      }
    </app-dialogo>
  `,
  styleUrl: './dialogo-elegir.scss',
})
export class DialogoElegir {
  readonly titulo = input.required<string>();
  readonly numero = input.required<number>();
  readonly leyenda = input.required<string>();
  readonly textoFalta = input.required<string>();
  readonly dibujo = input.required<'prioridad' | 'tipo'>();
  // Vacía mientras se cargan.
  readonly opciones = input.required<readonly OpcionParaElegir[]>();
  readonly errorCarga = input<string | null>(null);
  readonly guardando = input(false);
  readonly error = input<string | null>(null);
  readonly cerrar = output<void>();
  readonly reintentar = output<void>();
  readonly guardar = output<string>();

  protected readonly elegida = signal<string | null>(null);
  private readonly intentado = signal(false);
  protected readonly falta = computed(() => this.intentado() && this.elegida() === null);

  protected prioridadDe(valor: string): ValorPrioridad {
    return valor as ValorPrioridad;
  }

  protected elegir(valor: string): void {
    this.elegida.set(valor);
  }

  protected confirmar(): void {
    this.intentado.set(true);
    const v = this.elegida();
    if (v !== null && !this.guardando()) {
      this.guardar.emit(v);
    }
  }
}
