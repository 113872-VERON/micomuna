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
        <span class="insignia" aria-hidden="true">{{ cantidad() }}</span>
      }
    </button>
    @if (abierto()) {
      <div id="avisos-panel" class="desplegable" role="region" aria-label="Notificaciones">
        @if (avisos.pendientes().length === 0) {
          <p class="vacio">No hay notificaciones nuevas.</p>
        } @else {
          <ul>
            @for (a of avisos.pendientes(); track a.clave) {
              <li>
                <a [routerLink]="['/', slug(), 'panel', 'reclamos']" [queryParams]="a.params" (click)="abrirAviso(a)">{{ a.texto }}</a>
              </li>
            }
          </ul>
        }
      </div>
    }
  `,
  styles: `
    :host { display: none; position: relative; }
    @media (min-width: 1024px) { :host { display: block; } }
    .campana {
      position: relative; width: 48px; height: 48px; display: inline-flex; align-items: center; justify-content: center;
      border: 2px solid #fff; border-radius: 50%; background: transparent; color: #fff; cursor: pointer; touch-action: manipulation;
    }
    .campana:focus-visible { outline: 4px solid #fff; outline-offset: 3px; }
    .campana[aria-expanded='true'] { background: rgb(255 255 255 / 0.22); }
    @media (hover: hover) and (pointer: fine) { .campana:hover { background: rgb(255 255 255 / 0.14); } }
    .material-symbols-outlined { font-size: 26px; }
    .insignia {
      position: absolute; top: -6px; right: -6px; min-width: 22px; height: 22px; box-sizing: border-box; padding: 0 5px; border-radius: 11px;
      background: #b42318; color: #fff; border: 2px solid #fff; font-size: 13px; font-weight: 700; line-height: 18px; text-align: center;
    }
    .desplegable {
      position: absolute; right: 0; top: calc(100% + 10px); z-index: 20; width: 340px; max-width: 90vw; box-sizing: border-box; padding: 8px;
      background: #fff; color: var(--tinta); border: 2px solid var(--p); border-radius: 14px; box-shadow: 0 6px 20px rgb(0 0 0 / 18%);
    }
    ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    li a { display: block; padding: 12px; border-radius: 10px; color: var(--tinta); font-size: 16px; line-height: 1.35; text-decoration: none; overflow-wrap: anywhere; }
    li a:focus-visible { outline: 3px solid var(--p); outline-offset: -3px; }
    @media (hover: hover) and (pointer: fine) { li a:hover { background: var(--ayuda); } }
    .vacio { margin: 0; padding: 12px; font-size: 16px; color: var(--sub); }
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
