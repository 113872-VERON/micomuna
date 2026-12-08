import { Component, ElementRef, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvisoPanel, AvisosPanelService } from '../../../panel/avisos-panel.service';

// Campanita de la barra del panel (solo escritorio): insignia con los avisos pendientes y un desplegable con la lista.
// Cada aviso lleva a la lista con el filtro que corresponde y, al tocarlo, se marca como visto (baja el número).
@Component({
  selector: 'app-campanita',
  imports: [RouterLink],
  host: { '(document:click)': 'clicAfuera($event)', '(keydown.escape)': 'cerrar(true)' },
  template: `
    <button type="button" class="campana" #boton aria-haspopup="true" aria-controls="avisos-panel" [attr.aria-expanded]="abierto()" [attr.aria-label]="nombre()" (click)="abierto.set(!abierto())">
      <span class="material-symbols-outlined" aria-hidden="true">notifications</span>
      @if (cantidad() > 0) {
        <!-- Se vuelve a crear cuando cambia el número: así hace el "pop" cada vez. -->
        @for (n of [cantidad()]; track n) {
          <span class="insignia" aria-hidden="true">{{ n }}</span>
        }
      }
    </button>
    @if (abierto()) {
      <div id="avisos-panel" class="desplegable avisos" role="region" aria-label="Notificaciones" animate.leave="cerrando">
        <header class="cabecera">
          <h2>Notificaciones</h2>
          @if (avisos.pendientes().length > 0) {
            <button type="button" class="marcar" (click)="marcarTodo()">Marcar todo como visto</button>
          }
        </header>
        @if (avisos.pendientes().length > 0) {
          <ul>
            @for (a of avisos.pendientes(); track a.clave) {
              <li animate.leave="visto">
                <a class="aviso fila" [routerLink]="['/', slug(), 'panel', 'reclamos']" [queryParams]="a.params" (click)="abrirAviso(a)">
                  <span class="icono-aviso icono-fila" [class.ambar]="a.clave === 'sinAsignar'" aria-hidden="true">
                    <span class="material-symbols-outlined">{{ a.clave === 'sinAsignar' ? 'inbox' : 'pin_drop' }}</span>
                  </span>
                  <span class="textos">
                    <strong class="aviso-titulo">{{ a.titulo }}</strong>
                    <span class="aviso-detalle">{{ a.detalle }}</span>
                  </span>
                  <span class="material-symbols-outlined flecha" aria-hidden="true">chevron_right</span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="vacio">
            <span class="material-symbols-outlined" aria-hidden="true">notifications_off</span>
            No tenés avisos nuevos
          </p>
        }
      </div>
    }
  `,
  styleUrl: '../../../compartido/desplegable/desplegable.scss',
  styles: `
    :host { display: none; position: relative; }
    .avisos { width: 360px; }
    @media (min-width: 1024px) { :host { display: block; } }
    .campana {
      position: relative; width: 48px; height: 48px; display: inline-flex; align-items: center; justify-content: center;
      border: 2px solid #fff; border-radius: 50%; background: transparent; color: #fff; cursor: pointer; touch-action: manipulation;
      transition: transform 120ms var(--salida), background-color 120ms ease;
    }
    .campana:active { transform: scale(0.95); }
    .campana:focus-visible { outline: 4px solid #fff; outline-offset: 3px; }
    .campana[aria-expanded='true'] { background: rgb(255 255 255 / 0.22); }
    @media (hover: hover) and (pointer: fine) { .campana:hover { background: rgb(255 255 255 / 0.14); } }
    .material-symbols-outlined { font-size: 26px; }
    .insignia {
      position: absolute; top: -6px; right: -6px; min-width: 22px; height: 22px; box-sizing: border-box; padding: 0 5px; border-radius: 11px;
      background: #b42318; color: #fff; border: 2px solid #fff; font-size: 13px; font-weight: 700; line-height: 18px; text-align: center;
      animation: pop 200ms var(--salida);
    }
    @keyframes pop { from { transform: scale(1.15); } to { transform: scale(1); } }

    h2 { margin: 0; font-size: 18px; font-weight: 700; }
    .marcar {
      min-height: 36px; padding: 0 10px; margin-right: -10px; border: 0; border-radius: 8px; background: transparent; color: var(--p);
      font: inherit; font-size: 15px; font-weight: 600; cursor: pointer; touch-action: manipulation; transition: transform 120ms var(--salida), background-color 120ms ease;
    }
    .marcar:active { transform: scale(0.97); }
    .marcar:focus-visible { outline: 3px solid var(--p); outline-offset: -3px; }

    ul { list-style: none; margin: 0; padding: 6px; display: flex; flex-direction: column; gap: 2px; }
    /* Un aviso visto se desvanece en 150 ms antes de irse. */
    li { transition: opacity 150ms ease; }
    li.visto { opacity: 0; }
    .icono-aviso.ambar { background: #fef0c7; color: #93370d; }
    .textos { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .aviso-titulo { font-size: 16px; line-height: 1.3; overflow-wrap: anywhere; }
    .aviso-detalle { font-size: 14px; line-height: 1.3; color: var(--sub); overflow-wrap: anywhere; }
    .flecha { flex: none; font-size: 22px; color: var(--sub); }
    @media (hover: hover) and (pointer: fine) {
      .marcar:hover { background: var(--ayuda); }
    }

    .vacio { margin: 0; padding: 22px 16px; display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 16px; color: var(--sub); text-align: center; }
    .vacio .material-symbols-outlined { font-size: 28px; }

    /* Con movimiento reducido queda solo el cambio de opacidad. */
    @media (prefers-reduced-motion: reduce) {
      .insignia { animation: none; }
      .campana:active, .marcar:active { transform: none; }
    }
  `,
})
export class Campanita {
  readonly slug = input.required<string>();

  protected readonly avisos = inject(AvisosPanelService);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly abierto = signal(false);
  protected readonly cantidad = computed(() => this.avisos.pendientes().length);
  protected readonly nombre = computed(() => {
    const n = this.cantidad();
    return n === 0 ? 'Notificaciones, ninguna nueva' : n === 1 ? 'Notificaciones, 1 nueva' : `Notificaciones, ${n} nuevas`;
  });

  protected abrirAviso(aviso: AvisoPanel): void {
    this.avisos.marcarVisto(aviso);
    this.cerrar(false);
  }

  // Los avisos se van con un fade y el foco vuelve a la campana (el botón desaparece).
  protected marcarTodo(): void {
    this.avisos.marcarTodosVistos();
    this.anfitrion.nativeElement.querySelector<HTMLElement>('.campana')?.focus();
  }

  // Con Escape el foco vuelve a la campana, para no perderlo.
  protected cerrar(devolverFoco: boolean): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    if (devolverFoco) {
      this.anfitrion.nativeElement.querySelector<HTMLElement>('.campana')?.focus();
    }
  }

  protected clicAfuera(evento: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }
}
