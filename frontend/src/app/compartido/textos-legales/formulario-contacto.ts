import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { map } from 'rxjs';
import { limpiarCorreo } from '../../auth/mensajes-de-formulario';
import { ContactoService, MotivoContacto } from './contacto.service';

export const MENSAJE_MAX = 1000;
export const NOMBRE_MAX = 100;
export const CORREO_MAX = 254;

export const MOTIVOS: readonly { valor: MotivoContacto; texto: string }[] = [
  { valor: 'CONSULTA', texto: 'Consulta' },
  { valor: 'SUGERENCIA', texto: 'Sugerencia' },
  { valor: 'PROBLEMA', texto: 'Problema con la app' },
  { valor: 'COMUNA', texto: 'Quiero sumar mi comuna' },
];

const TEXTO_429 = 'Ya mandaste varios mensajes. Probá de nuevo en un rato.';
const TEXTO_ERROR = 'No pudimos enviar tu mensaje. Probá de nuevo en un rato o escribinos por WhatsApp.';

// Un texto de solo espacios no cuenta como escrito (el contrato pide al menos un carácter).
function conTexto(control: AbstractControl): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.trim() === '' ? { required: true } : null;
}

// Formulario del diálogo "Contacto". Vive dentro del diálogo, que se destruye al cerrarse: al reabrirlo
// el formulario vuelve vacío.
@Component({
  selector: 'app-formulario-contacto',
  imports: [ReactiveFormsModule],
  template: `
    @if (enviado()) {
      <p class="enviado" role="status">¡Gracias! Recibimos tu mensaje y te vamos a responder a tu correo.</p>
    } @else {
      <p class="aclaracion">
        ¿Querés reportar un problema de tu barrio? Hacelo desde tu comuna, así le llega al municipio. Este formulario es
        para consultas o sugerencias sobre MiComuna.
      </p>
      <form class="contacto" [formGroup]="form" (ngSubmit)="enviar()" novalidate>
        <div class="campo-c">
          <label for="c-nombre">Nombre y apellido</label>
          <input
            id="c-nombre"
            type="text"
            formControlName="nombre"
            autocomplete="name"
            [attr.maxlength]="nombreMax"
            [attr.aria-invalid]="nombre.touched && nombre.invalid"
            [attr.aria-describedby]="nombre.touched && nombre.invalid ? 'c-error-nombre' : null"
          />
          @if (nombre.touched && nombre.invalid) {
            <p class="error" id="c-error-nombre">Escribí tu nombre.</p>
          }
        </div>

        <div class="campo-c">
          <label for="c-correo">Correo electrónico</label>
          <input
            id="c-correo"
            type="email"
            formControlName="correo"
            autocomplete="email"
            inputmode="email"
            [attr.maxlength]="correoMax"
            [attr.aria-invalid]="correo.touched && correo.invalid"
            [attr.aria-describedby]="correo.touched && correo.invalid ? 'c-error-correo' : null"
          />
          @if (correo.touched && correo.invalid) {
            <p class="error" id="c-error-correo">{{ mensajeCorreo() }}</p>
          }
        </div>

        <div class="campo-c">
          <label for="c-motivo">Motivo</label>
          <select id="c-motivo" formControlName="motivo">
            @for (m of motivos; track m.valor) {
              <option [value]="m.valor">{{ m.texto }}</option>
            }
          </select>
        </div>

        <div class="campo-c">
          <label for="c-mensaje">Mensaje</label>
          <textarea
            id="c-mensaje"
            rows="5"
            formControlName="mensaje"
            [attr.maxlength]="mensajeMax"
            [attr.aria-invalid]="mensaje.touched && mensaje.invalid"
            [attr.aria-describedby]="mensaje.touched && mensaje.invalid ? 'c-error-mensaje c-cuenta' : 'c-cuenta'"
          ></textarea>
          <small id="c-cuenta">{{ largoMensaje() }} de {{ mensajeMax }}</small>
          @if (mensaje.touched && mensaje.invalid) {
            <p class="error" id="c-error-mensaje">Escribí tu mensaje.</p>
          }
        </div>

        <!-- Campo trampa: las personas no lo ven ni lo llegan a enfocar; algunos robots lo completan. -->
        <div class="trampa" aria-hidden="true">
          <input type="text" formControlName="sitioWeb" tabindex="-1" autocomplete="off" />
        </div>

        @if (error(); as texto) {
          <p class="aviso" role="alert">{{ texto }}</p>
        }
        <button class="enviar" type="submit" [disabled]="enviando()" [attr.aria-busy]="enviando()">
          {{ enviando() ? 'Enviando…' : 'Enviar mensaje' }}
        </button>
      </form>
    }
  `,
  styles: `
    :host { display: block; }
    .aclaracion { background: var(--gris, #eef2f6); border-radius: 10px; padding: 0.75rem 1rem; margin: 0.25rem 0 1rem; max-width: none; }
    .contacto { display: grid; gap: 0.9rem; }
    .campo-c label { display: block; font-weight: 700; margin-bottom: 0.3rem; }
    .campo-c input, .campo-c select, .campo-c textarea {
      width: 100%; box-sizing: border-box; font: inherit; font-size: 1.0625rem; color: var(--tinta, #1f2933); background: #fff;
      border: 2px solid var(--sub, #3e4c59); border-radius: 10px; padding: 0.7rem 0.85rem;
    }
    .campo-c textarea { resize: vertical; min-height: 7rem; }
    .campo-c [aria-invalid='true'] { border-color: #b42318; }
    .campo-c input:focus-visible, .campo-c select:focus-visible, .campo-c textarea:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
    .campo-c small { display: block; text-align: right; color: var(--sub, #3e4c59); margin-top: 0.2rem; font-variant-numeric: tabular-nums; }
    .error, .aviso { margin: 0.3rem 0 0; color: #b42318; font-size: 0.95rem; font-weight: 500; max-width: none; overflow-wrap: anywhere; }
    .trampa { position: absolute; left: -10000px; width: 1px; height: 1px; overflow: hidden; }
    .enviar {
      justify-self: start; min-height: 50px; padding: 0 1.5rem; font: inherit; font-weight: 700; color: #fff;
      background: var(--acento, #1d6aa8); border: 0; border-radius: 10px; cursor: pointer; touch-action: manipulation;
      transition: transform 140ms var(--ease-out, ease-out), opacity 140ms ease;
    }
    .enviar:active { transform: scale(0.97); }
    .enviar:disabled { opacity: 0.7; cursor: progress; }
    .enviar:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
    .enviado { font-size: 1.1rem; font-weight: 700; color: #1b6b3a; background: #e8f5ec; border-radius: 10px; padding: 1rem; max-width: none; }
    @media (prefers-reduced-motion: reduce) { .enviar { transition-duration: 0ms; } }
  `,
})
export class FormularioContacto {
  private readonly servicio = inject(ContactoService);

  protected readonly motivos = MOTIVOS;
  protected readonly nombreMax = NOMBRE_MAX;
  protected readonly correoMax = CORREO_MAX;
  protected readonly mensajeMax = MENSAJE_MAX;

  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: ['', [Validators.required, conTexto, Validators.maxLength(NOMBRE_MAX)]],
    correo: ['', [Validators.required, Validators.email, Validators.maxLength(CORREO_MAX)]],
    motivo: ['CONSULTA' as MotivoContacto, Validators.required],
    mensaje: ['', [Validators.required, conTexto, Validators.maxLength(MENSAJE_MAX)]],
    sitioWeb: [''],
  });
  protected readonly enviando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly largoMensaje = toSignal(this.form.controls.mensaje.valueChanges.pipe(map((v) => v.length)), {
    initialValue: 0,
  });

  protected get nombre() {
    return this.form.controls.nombre;
  }
  protected get correo() {
    return this.form.controls.correo;
  }
  protected get mensaje() {
    return this.form.controls.mensaje;
  }

  protected mensajeCorreo(): string {
    return this.correo.hasError('required')
      ? 'Escribí tu correo.'
      : 'Revisá el correo: tiene que ser como ejemplo@correo.com.';
  }

  protected enviar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.error.set(null);
    const { nombre, correo, motivo, mensaje, sitioWeb } = this.form.getRawValue();
    this.servicio
      .enviar({ nombre: nombre.trim(), correo: limpiarCorreo(correo), motivo, mensaje: mensaje.trim() }, sitioWeb)
      .subscribe({
        next: () => {
          this.enviando.set(false);
          this.enviado.set(true);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          this.error.set(e instanceof HttpErrorResponse && e.status === 429 ? TEXTO_429 : TEXTO_ERROR);
        },
      });
  }
}
