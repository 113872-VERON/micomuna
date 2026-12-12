import { Component, computed, input, output, signal } from '@angular/core';
import { Dialogo } from '../../../compartido/dialogo/dialogo';
import { IconoTipo } from '../../../compartido/icono-tipo/icono-tipo';
import { ChipPrioridad } from '../../../compartido/prioridad/chip-prioridad';
import { ValorPrioridad } from '../../../reclamos/prioridad';

export interface OpcionParaElegir {
  valor: string;
  nombre: string;
  // "Actual" o "Sugerida por la IA": a la derecha, para no tener que recordar lo que había en la pantalla de atrás.
  nota?: string;
  // La que el reclamo ya tiene se ve, pero no se puede elegir (el servidor la rechaza).
  deshabilitada?: boolean;
}

// La ventana para cambiar la prioridad o el tipo de un reclamo: una lista de opciones de selección única, Guardar y
// Cancelar. Nada se guarda al elegir. Quien la usa hace el pedido al servidor y la saca de la pantalla al terminar.
@Component({
  selector: 'app-dialogo-elegir',
  imports: [Dialogo, IconoTipo, ChipPrioridad],
  template: `
    <app-dialogo [titulo]="titulo()" [angosto]="true" [bloqueado]="guardando()" (cerrar)="cerrar.emit()">
      <p class="quien">{{ quien() }}</p>

      @if (errorCarga(); as m) {
        <div class="caja-error" role="alert">{{ m }}</div>
        <div class="acciones">
          <button type="button" class="btn pri" (click)="reintentar.emit()">Reintentar</button>
          <button type="button" class="btn sec" (click)="cerrar.emit()">Cancelar</button>
        </div>
      } @else if (opciones().length === 0) {
        <p role="status">Cargando…</p>
      } @else {
        <fieldset [disabled]="guardando()" [attr.aria-describedby]="falta() ? 'falta-elegir' : null">
          <legend class="solo-lector">{{ leyenda() }}</legend>
          @for (o of opciones(); track o.valor) {
            <label class="opcion">
              <input type="radio" name="opcion-elegida" [value]="o.valor" [checked]="elegida() === o.valor" [disabled]="o.deshabilitada ?? false" (change)="elegir(o.valor)" />
              @if (dibujo() === 'prioridad') {
                <app-chip-prioridad [prioridad]="{ valor: prioridadDe(o.valor), origen: 'PERSONAL' }" />
              } @else {
                <app-icono-tipo [codigo]="o.valor" [tamano]="24" />
                <span class="nombre">{{ o.nombre }}</span>
              }
              @if (o.nota) {
                &ngsp;<span class="nota">{{ o.nota }}</span>
              }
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
          <button type="button" class="btn pri" [disabled]="guardando()" (click)="confirmar()">{{ guardando() ? 'Guardando…' : 'Guardar' }}</button>
          <button type="button" class="btn sec" [disabled]="guardando()" (click)="cerrar.emit()">Cancelar</button>
        </div>
      }
    </app-dialogo>
  `,
  styleUrl: './dialogo-elegir.scss',
})
export class DialogoElegir {
  readonly titulo = input.required<string>();
  // "Reclamo N° 42 (ahora: Media)", como en "Cambiar estado".
  readonly quien = input.required<string>();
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
