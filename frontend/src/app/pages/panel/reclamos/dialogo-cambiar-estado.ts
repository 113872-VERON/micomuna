import { Component, computed, inject, input, output, signal } from '@angular/core';
import { mensajeDeError } from '../../../auth/errores';
import { Dialogo } from '../../../compartido/dialogo/dialogo';
import { IconoEstado } from '../../../compartido/estado-reclamo/icono-estado';
import { COLOR_ESTADO } from '../../../reclamos/estilo-estados';
import { NOMBRE_ESTADO } from '../../../reclamos/seguimiento';
import { AgenteConCargaDto, ESTADOS_DE_CAMBIO, EstadoDeCambio, ReclamoElegido, ResultadoEnLoteDto, textoDeAgenteConCarga } from '../../../reclamos/modelos-panel';
import { ReclamosPanelService } from '../../../panel/reclamos-panel.service';
import { ResultadoLote } from './resultado-lote';
import { SinAgentes } from './sin-agentes';

// "Cambiar estado" de uno o de varios reclamos. Recibido, Asignado (pide el agente), En reparación y Resuelto:
// Descartado no está acá porque exige una observación (tiene su propia ventana). Al terminar muestra
// cuáles cambiaron y cuáles se omitieron, con el texto del servidor.
@Component({
  selector: 'app-dialogo-cambiar-estado',
  imports: [Dialogo, IconoEstado, ResultadoLote, SinAgentes],
  template: `
    <app-dialogo titulo="Cambiar estado" [angosto]="true" [bloqueado]="enviando()" (cerrar)="cerrar.emit()">
      @if (resultado(); as r) {
        <app-resultado-lote [resultado]="r" modo="cambio" />
        <div class="acciones">
          <button type="button" class="btn pri" (click)="cerrar.emit()">Cerrar</button>
        </div>
      } @else {
        @if (quien(); as q) {
          <p class="quien">{{ q }}</p>
        }

        <fieldset class="de-a-dos" [attr.aria-describedby]="errorEstado() ? 'error-estado' : null">
          <legend class="solo-lector">Estado nuevo</legend>
          @for (e of estados; track e) {
            <button type="button" class="opcion" [class.actual]="actual() === e" [style.--color]="colores[e].texto" [style.--fondo]="colores[e].fondo" [attr.aria-pressed]="estado() === e" [disabled]="enviando() || actual() === e" (click)="elegirEstado(e)">
              <app-icono-estado [estado]="e" [tamano]="28" />
              <span class="nombre">{{ nombres[e] }}</span>
              @if (actual() === e) {
                &ngsp;<span class="nota">Actual</span>
              }
              <svg class="tilde" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </button>
          }
        </fieldset>
        @if (errorEstado(); as m) {
          <p id="error-estado" class="msg-error" role="alert">{{ m }}</p>
        }

        @if (estado() === 'ASIGNADO') {
          <div>
            <label for="agente-nuevo">Agente</label>
            @if (agentes().length === 0) {
              <app-sin-agentes [fallo]="agentesFallo()" [slug]="slug()" (reintentar)="reintentarAgentes.emit()" />
            } @else {
              <select id="agente-nuevo" class="lista-larga" [attr.aria-invalid]="errorAgente() ? 'true' : null" [attr.aria-describedby]="errorAgente() ? 'error-agente' : null" (change)="elegirAgente($event)">
                <option value="" [selected]="idAgente() === null">Elegí un agente</option>
                @for (a of agentes(); track a.id) {
                  <option [value]="a.id" [selected]="idAgente() === a.id">{{ textoAgente(a) }}</option>
                }
              </select>
            }
            @if (errorAgente(); as m) {
              <p id="error-agente" class="msg-error" role="alert">{{ m }}</p>
            }
          </div>
        }

        @if (errorEnvio(); as m) {
          <div class="caja-error" role="alert">{{ m }}</div>
        }

        <div class="acciones">
          <button type="button" class="btn texto" [disabled]="enviando()" (click)="cerrar.emit()">Cancelar</button>
          <button type="button" class="btn pri" [disabled]="enviando()" (click)="confirmar()">{{ enviando() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      }
    </app-dialogo>
  `,
  // Las mismas tarjetas que las ventanas de prioridad y de tipo.
  styleUrl: './dialogo-elegir.scss',
  styles: `
    .quien { color: var(--sub); overflow-wrap: anywhere; }
    label[for] { display: block; margin-bottom: 6px; font-weight: 700; }
    select { width: 100%; box-sizing: border-box; height: 52px; padding: 0 14px; border: 2px solid var(--borde); border-radius: 12px; background: #fff; font: inherit; font-size: 18px; color: var(--tinta); }
    #error-agente { margin-top: 6px; }
  `,
})
export class DialogoCambiarEstado {
  readonly reclamos = input.required<readonly ReclamoElegido[]>();
  protected readonly textoAgente = textoDeAgenteConCarga;
  // En el detalle el número ya está en el título de la pantalla; en la lista hay que decir de cuál se trata.
  readonly mostrarNumero = input(false);
  readonly agentes = input<readonly AgenteConCargaDto[]>([]);
  // Si la lista de agentes no se pudo cargar (distinto de "no hay ninguno").
  readonly agentesFallo = input(false);
  readonly slug = input('');
  readonly reintentarAgentes = output<void>();
  readonly cerrar = output<void>();
  // Se emitió el resultado: la pantalla de atrás recarga sus datos sin esperar a que se cierre la ventana.
  readonly aplicado = output<ResultadoEnLoteDto>();

  private readonly api = inject(ReclamosPanelService);

  protected readonly estados = ESTADOS_DE_CAMBIO;
  protected readonly nombres = NOMBRE_ESTADO;
  protected readonly colores = COLOR_ESTADO;
  protected readonly estado = signal<EstadoDeCambio | null>(null);
  protected readonly idAgente = signal<number | null>(null);
  protected readonly intentado = signal(false);
  protected readonly enviando = signal(false);
  protected readonly errorEnvio = signal<string | null>(null);
  protected readonly resultado = signal<ResultadoEnLoteDto | null>(null);

  // El estado que ya tienen todos los elegidos: se ve, pero no se puede elegir (el servidor lo rechaza).
  protected readonly actual = computed(() => {
    const estados = new Set(this.reclamos().map((r) => r.estado));
    return estados.size === 1 ? [...estados][0] : null;
  });
  protected readonly quien = computed(() => {
    const lista = this.reclamos();
    if (lista.length === 1) {
      return this.mostrarNumero() ? `Reclamo N° ${lista[0].numero}` : null;
    }
    return `${lista.length} reclamos: ${lista.map((r) => `N° ${r.numero}`).join(', ')}`;
  });
  protected readonly errorEstado = computed(() => (this.intentado() && !this.estado() ? 'Elegí el estado nuevo.' : null));
  protected readonly errorAgente = computed(() =>
    this.intentado() && this.estado() === 'ASIGNADO' && this.idAgente() === null && this.agentes().length > 0 ? 'Elegí a qué agente se lo asignás.' : null,
  );

  protected elegirEstado(e: EstadoDeCambio): void {
    this.estado.set(e);
    this.errorEnvio.set(null);
  }

  protected elegirAgente(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.idAgente.set(valor ? Number(valor) : null);
    this.errorEnvio.set(null);
  }

  protected confirmar(): void {
    this.intentado.set(true);
    const estado = this.estado();
    if (this.enviando() || !estado || this.errorAgente() || (estado === 'ASIGNADO' && this.idAgente() === null)) {
      return;
    }
    this.enviando.set(true);
    this.errorEnvio.set(null);
    this.api
      .cambiarEstado({
        numeros: this.reclamos().map((r) => r.numero),
        estado,
        ...(estado === 'ASIGNADO' ? { idAgente: this.idAgente() } : {}),
      })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          this.resultado.set(r);
          this.aplicado.emit(r);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          this.errorEnvio.set(mensajeDeError(e));
        },
      });
  }
}
