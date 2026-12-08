import { Component, ElementRef, afterNextRender, computed, inject, input, signal, Injector } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { nombreDeRol } from '../../auth/modelos';

// Botón de la barra con quién ingresó (avatar, nombre y rol). Abre un desplegable con "Mis datos", "Cambiar contraseña" y "Salir".
// Lo comparten las barras del panel, del agente, del vecino y del superadmin; cada una dice cuál es su zona de rutas.
// Mismo patrón y mismo estilo que la campanita (estilos en compartido/desplegable): se cierra con Escape, con un clic afuera o al
// salir con Tab, y se mueve con las flechas, Inicio y Fin.
@Component({
  selector: 'app-menu-usuario',
  imports: [RouterLink],
  host: { '(document:click)': 'clicAfuera($event)', '(keydown)': 'teclado($event)', '(focusout)': 'alPerderFoco($event)' },
  template: `
    <button type="button" class="disparador" aria-haspopup="menu" aria-controls="menu-usuario" [attr.aria-expanded]="abierto()" (click)="alternar()">
      <span class="av" aria-hidden="true">{{ inicial() }}</span>
      <span class="quien"><b>{{ auth.usuario()?.nombre }}</b><small>{{ rol() }}</small></span>
      <span class="material-symbols-outlined flecha" aria-hidden="true">expand_more</span>
    </button>
    @if (abierto()) {
      <div id="menu-usuario" class="desplegable menu" role="menu" aria-label="Tu cuenta" animate.leave="cerrando">
        <div class="cabecera" role="presentation">
          <div class="identidad">
            <strong>{{ auth.usuario()?.nombre }}</strong>
            <span>{{ rol() }}</span>
          </div>
        </div>
        <div class="items">
          <a class="fila" role="menuitem" [routerLink]="[...zona(), 'mi-cuenta']" (click)="cerrar(false)">
            <span class="icono-fila" aria-hidden="true"><span class="material-symbols-outlined">person</span></span>
            <span class="texto">Mis datos</span>
          </a>
          <a class="fila" role="menuitem" [routerLink]="[...zona(), 'cambiar-clave']" (click)="cerrar(false)">
            <span class="icono-fila" aria-hidden="true"><span class="material-symbols-outlined">lock</span></span>
            <span class="texto">Cambiar contraseña</span>
          </a>
        </div>
        <div class="pie" role="presentation">
          <button type="button" class="fila salir" role="menuitem" (click)="salir()">
            <span class="icono-fila" aria-hidden="true"><span class="material-symbols-outlined">logout</span></span>
            <span class="texto">Salir</span>
          </button>
        </div>
      </div>
    }
  `,
  styleUrl: '../desplegable/desplegable.scss',
  styles: `
    :host { display: block; position: relative; min-width: 0; }
    .disparador {
      max-width: 100%; min-height: 48px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 0 10px 0 4px;
      border: 2px solid #fff; border-radius: 28px; background: transparent; color: #fff; font: inherit; text-align: left;
      cursor: pointer; touch-action: manipulation; user-select: none; -webkit-user-select: none;
      transition: transform 120ms var(--salida), background-color 120ms ease;
    }
    .disparador:active { transform: scale(0.95); }
    .disparador:focus-visible { outline: 4px solid #fff; outline-offset: 3px; }
    @media (hover: hover) and (pointer: fine) { .disparador:hover { background: rgb(255 255 255 / 0.14); } }
    .disparador[aria-expanded='true'] { background: rgb(255 255 255 / 0.22); }
    .av { flex: none; width: 38px; height: 38px; border-radius: 50%; background: #fff; color: var(--p); font-weight: 700; font-size: 20px; display: flex; align-items: center; justify-content: center; }
    .quien { min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
    .quien b { font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
    .quien small { font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .flecha { flex: none; font-size: 24px; transition: transform 180ms var(--salida); }
    .disparador[aria-expanded='true'] .flecha { transform: rotate(180deg); }
    @media (max-width: 640px) {
      .quien b { max-width: 120px; }
      .quien small { display: none; }
    }
    @media (max-width: 360px) { .quien { display: none; } }

    .menu { width: 280px; }
    .identidad { display: flex; flex-direction: column; gap: 2px; min-width: 0; padding-bottom: 4px; }
    .identidad strong { font-size: 17px; line-height: 1.25; overflow-wrap: anywhere; }
    .identidad span { font-size: 14px; color: var(--sub); }
    .items, .pie { display: flex; flex-direction: column; gap: 2px; padding: 6px; }
    .pie { border-top: 1px solid #e4e7eb; }
    .texto { flex: 1; min-width: 0; font-size: 16px; overflow-wrap: anywhere; }
    /* "Salir" va aparte y con un tono de advertencia suave. */
    .salir { color: #b42318; }
    .salir .icono-fila { background: #fef3f2; color: #b42318; }
    @media (hover: hover) and (pointer: fine) { .salir:hover { background: #fef3f2; } }
    @media (prefers-reduced-motion: reduce) {
      .disparador:active { transform: none; }
      .disparador[aria-expanded='true'] .flecha { transform: none; }
    }
  `,
})
export class MenuUsuario {
  // Las rutas de la zona donde está la barra, por ejemplo ['/', 'mi-comuna', 'panel']; ahí viven "mi-cuenta" y "cambiar-clave".
  readonly zona = input.required<readonly string[]>();
  // A dónde se va al salir.
  readonly alSalir = input.required<string>();

  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly anfitrion = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly abierto = signal(false);
  protected readonly inicial = computed(() => (Array.from((this.auth.usuario()?.nombre ?? '').trim())[0] ?? '?').toUpperCase());
  protected readonly rol = computed(() => {
    const rol = this.auth.usuario()?.rol;
    return rol ? nombreDeRol(rol) : '';
  });

  protected alternar(): void {
    if (this.abierto()) {
      this.abierto.set(false);
      return;
    }
    this.abierto.set(true);
    // Como en un menú de verdad, al abrir el foco va a la primera opción.
    afterNextRender(() => this.items()[0]?.focus(), { injector: this.injector });
  }

  // Con Escape el foco vuelve al botón; al elegir una opción, la pantalla nueva se queda con el foco.
  protected cerrar(devolverFoco: boolean): void {
    if (!this.abierto()) {
      return;
    }
    this.abierto.set(false);
    if (devolverFoco) {
      this.boton()?.focus();
    }
  }

  protected clicAfuera(evento: Event): void {
    if (this.abierto() && !this.anfitrion.nativeElement.contains(evento.target as Node)) {
      this.abierto.set(false);
    }
  }

  // Tab hacia afuera cierra el menú.
  protected alPerderFoco(evento: FocusEvent): void {
    const destino = evento.relatedTarget as Node | null;
    if (this.abierto() && destino && !this.anfitrion.nativeElement.contains(destino)) {
      this.abierto.set(false);
    }
  }

  protected teclado(evento: KeyboardEvent): void {
    if (!this.abierto()) {
      return;
    }
    if (evento.key === 'Escape') {
      evento.preventDefault();
      this.cerrar(true);
      return;
    }
    const items = this.items();
    const actual = items.indexOf(document.activeElement as HTMLElement);
    let siguiente: number | null = null;
    if (evento.key === 'ArrowDown') {
      siguiente = actual < 0 ? 0 : (actual + 1) % items.length;
    } else if (evento.key === 'ArrowUp') {
      siguiente = actual <= 0 ? items.length - 1 : actual - 1;
    } else if (evento.key === 'Home') {
      siguiente = 0;
    } else if (evento.key === 'End') {
      siguiente = items.length - 1;
    }
    if (siguiente !== null) {
      evento.preventDefault();
      items[siguiente]?.focus();
    }
  }

  protected salir(): void {
    this.abierto.set(false);
    this.auth.cerrarSesion();
    void this.router.navigateByUrl(this.alSalir());
  }

  private items(): HTMLElement[] {
    return Array.from(this.anfitrion.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  }

  private boton(): HTMLElement | null {
    return this.anfitrion.nativeElement.querySelector<HTMLElement>('.disparador');
  }
}
