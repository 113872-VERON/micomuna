import { Component, ElementRef, OnDestroy, afterNextRender, computed, input, output, viewChild } from '@angular/core';
import { FormularioContacto } from './formulario-contacto';

export type TipoTextoLegal = 'terminos' | 'faq' | 'nosotros' | 'contacto';

const TITULOS: Record<TipoTextoLegal, string> = {
  terminos: 'Términos y condiciones',
  faq: 'Preguntas frecuentes',
  nosotros: 'Quiénes somos',
  contacto: 'Contacto',
};

let contador = 0;

// Único lugar con los textos de "Términos y condiciones", "Preguntas frecuentes" y "Quiénes somos", y el
// formulario de "Contacto". Lo usan el inicio de la plataforma y el registro del vecino. Es un <dialog> nativo (atrapa el foco, se cierra con Escape) con la
// cabecera fija y el cuerpo con scroll propio. Al cerrarse, el foco vuelve al botón que lo abrió.
@Component({
  selector: 'app-dialogo-legal',
  imports: [FormularioContacto],
  template: `
    <dialog #dialogo class="legal" [attr.aria-labelledby]="idTitulo" (cancel)="cancelar($event)" (click)="clicEnElFondo($event)">
      <div class="cab">
        <h2 [id]="idTitulo" tabindex="-1">{{ titulo() }}</h2>
        <button class="cerrar" type="button" aria-label="Cerrar" (click)="cerrar.emit()">&times;</button>
      </div>
      <div class="cuerpo" [class.faq]="tipo() === 'faq'">
        @if (tipo() === 'faq') {
          <details>
            <summary>¿Cómo funciona MiComuna?</summary>
            <p>Reportás un problema de la vía pública con el lugar en el mapa (o, si no podés usar el mapa, escribiendo la dirección). La comuna lo recibe, lo revisa y se lo asigna a un agente para que lo arregle. Vos ves en qué estado está hasta que se resuelve.</p>
          </details>
          <details>
            <summary>¿Tiene algún costo?</summary>
            <p>No. Reportar y seguir tus reclamos es gratis: no hay que pagar nada ni cargar medios de pago.</p>
          </details>
          <details>
            <summary>¿Qué necesito para reportar un problema?</summary>
            <p>Una cuenta en tu comuna, marcar el lugar en el mapa y contar qué pasa. Si el mapa no carga y no podés usar tu ubicación, escribí la dirección o una referencia y la comuna lo ubica en el mapa. Las fotos ayudan pero no son obligatorias: podés subir hasta 3.</p>
          </details>
          <details>
            <summary>¿Qué problemas puedo reportar?</summary>
            <p>Problemas de la vía pública de tu comuna: un caño roto, un farol apagado, un bache, basura acumulada, un árbol caído, entre otros.</p>
          </details>
          <details>
            <summary>¿Cómo creo mi cuenta y mi clave?</summary>
            <p>Elegí tu comuna, tocá Ingresar y después "Crear mi cuenta". Escribís tu nombre, tu correo y la clave que quieras, y aceptás los términos y condiciones.</p>
            <p>Si trabajás en el municipio, tu cuenta la crea el administrador de tu comuna: te llega un correo con un enlace para elegir tu clave, que sirve durante 72 horas.</p>
          </details>
          <details>
            <summary>Me olvidé la clave</summary>
            <p>En la pantalla de ingreso de tu comuna tocá "Olvidé mi contraseña". Te mandamos un correo con un enlace para elegir una nueva, que sirve durante una hora.</p>
          </details>
          <details>
            <summary>No puedo ingresar a mi cuenta</summary>
            <p>MiComuna no bloquea la cuenta por equivocarte de clave. Revisá que estés en tu comuna y que el correo esté bien escrito; si no te acordás la clave, pedí una nueva con "Olvidé mi contraseña".</p>
            <p>Si trabajás en el municipio y tu cuenta fue desactivada, o tu invitación venció, pedile al administrador de tu comuna que la active o te la vuelva a mandar.</p>
          </details>
          <details>
            <summary>¿Cómo sé en qué está mi reclamo?</summary>
            <p>En tu inicio, después de ingresar, ves cada uno con su estado: recibido, asignado, en reparación, resuelto o descartado. Si la comuna lo descarta, te dice el motivo.</p>
          </details>
          <details>
            <summary>¿Qué hace la inteligencia artificial?</summary>
            <p>Sugiere al personal de la comuna el tipo de problema y la prioridad, y le avisa si hay un reclamo parecido cerca. Solo sugiere: lo decide siempre la comuna.</p>
          </details>
          <details>
            <summary>Mi comuna no aparece en la lista</summary>
            <p>Todavía no usa MiComuna. Mientras tanto, hacé el reclamo por los canales de siempre de tu municipio.</p>
          </details>
          <details>
            <summary>¿Quién ve mis datos?</summary>
            <p>Solo el personal de tu comuna. Más detalles en Términos y condiciones.</p>
          </details>
          <details>
            <summary>¿Tenés una duda, una sugerencia o un reclamo sobre la app?</summary>
            <p>Si es sobre un reclamo o sobre tu comuna, comunicate con tu comuna: su teléfono y su WhatsApp están en tu inicio, después de ingresar.</p>
            <p>Si es sobre MiComuna, escribinos a <a href="mailto:soporte@micomuna.com.ar">soporte&#64;micomuna.com.ar</a>.</p>
          </details>
          <details>
            <summary>¿Sirve para emergencias?</summary>
            <p>No. Ante una emergencia llamá al 911 o a los servicios de tu localidad.</p>
          </details>
        } @else if (tipo() === 'nosotros') {
          <div class="persona">
            <img class="foto" src="img/andres.webp" alt="Andrés Ramiro Verón" width="112" height="112" />
            <div>
              <h3>Andrés Ramiro Verón</h3>
              <p class="cargo">Creador de MiComuna</p>
              <p>Estudiante de la Tecnicatura Universitaria en Programación de la UTN, Facultad Regional Córdoba.</p>
            </div>
          </div>
          <p>MiComuna nació como mi trabajo final integrador, con una idea simple: que en los pueblos y comunas reportar un problema del barrio sea tan fácil como mandar un mensaje, y que el vecino pueda ver qué pasa con su reclamo.</p>
          <p>La hice pensando en dos personas: el vecino, que quiere avisar sin hacer filas ni llamar varias veces, y el personal municipal, que necesita ordenar los pedidos y saber qué atender primero.</p>
          <h3>Misión</h3>
          <p>Acercar a los vecinos y a su comuna con una herramienta simple para reportar los problemas del barrio y seguirlos hasta que se resuelvan.</p>
          <h3>Visión</h3>
          <p>Que cada pueblo y comuna del país, sin importar su tamaño, pueda gestionar sus reclamos de forma ordenada, transparente y sin costo para el vecino.</p>
          <h3>Valores</h3>
          <ul class="valores">
            <li><strong>Simpleza.</strong> Que cualquier vecino pueda usarla, tenga la edad que tenga.</li>
            <li><strong>Transparencia.</strong> El vecino sabe siempre en qué estado está su reclamo y, si se descarta, por qué.</li>
            <li><strong>Cercanía.</strong> Cada comuna con su nombre, su logo y sus colores.</li>
            <li><strong>Privacidad.</strong> Los datos de cada vecino los ve solo el personal de su comuna.</li>
            <li><strong>Decisión humana.</strong> La inteligencia artificial ayuda a ordenar, pero decide siempre una persona.</li>
          </ul>
        } @else if (tipo() === 'contacto') {
          <app-formulario-contacto />
        } @else {
          <p>Bienvenido a MiComuna, proporcionado por Andrés Ramiro Verón (la "Compañía", "nosotros" o "nos"). Nos complace ofrecerle acceso al Servicio (como se define más abajo), sujeto a estos términos y condiciones (los "Términos de Servicio") y a la Política de Privacidad correspondiente. Al acceder y utilizar el Servicio, usted expresa su consentimiento, acuerdo y entendimiento de los Términos de Servicio y la Política de Privacidad. Si no está de acuerdo con los Términos de Servicio o la Política de Privacidad, no utilice el Servicio.</p>
          <p>Si utiliza el Servicio está aceptando las modalidades operativas en vigencia descriptas más adelante, las declara conocer y aceptar, las que se habiliten en el futuro y los términos y condiciones que a continuación se detallan.</p>

          <h3>El Servicio</h3>
          <p>MiComuna es una plataforma para que los vecinos reporten problemas de la vía pública de su comuna (por ejemplo un caño roto, un farol apagado o un bache) y sigan su estado. Cada comuna adherida gestiona sus propios reclamos y decide cómo y cuándo atenderlos.</p>

          <h3>Operaciones habilitadas</h3>
          <p>Las operaciones habilitadas son aquellas que estarán disponibles para los usuarios, quienes deberán cumplir los requisitos que se encuentren vigentes en su momento para operar el Servicio. Las mismas podrán ser ampliadas o restringidas por la Compañía, comunicándolo previamente con una antelación no menor a 60 días, y comprenden, entre otras y sin que pueda entenderse taxativamente:</p>
          <ul>
            <li>Crear una cuenta de vecino en una comuna adherida.</li>
            <li>Reportar problemas de la vía pública con su ubicación en el mapa (o, si no se puede usar el mapa, con la dirección o una referencia escrita), una descripción y, si se quiere, hasta 3 fotos.</li>
            <li>Consultar el estado y el historial de los reclamos propios.</li>
            <li>Para el personal municipal: gestionar, asignar y resolver los reclamos de su comuna.</li>
          </ul>

          <h3>Acceso y uso del Servicio</h3>
          <p>En ningún caso debe entenderse que reportar un problema obliga a la comuna a resolverlo en un plazo determinado: los plazos y prioridades dependen de cada comuna, que puede descartar un reclamo indicando el motivo.</p>
          <p>Para operar el Servicio se requerirá ser usuario registrado de una comuna adherida, y se podrá acceder desde cualquier dispositivo con conexión a Internet. El usuario deberá proporcionar su correo electrónico y la clave personal que eligió al crear su cuenta. La clave personal tiene el carácter de secreta e intransferible, por lo que el usuario asume las consecuencias de su divulgación a terceros, liberando a la Compañía de toda responsabilidad que de ello se derive. En ningún caso la Compañía ni la comuna le pedirán su clave, ni enviarán correos solicitando información personal.</p>
          <p>El usuario se compromete a reportar problemas reales y a no subir fotos de personas identificables ni contenido ofensivo.</p>

          <h3>Costo del Servicio</h3>
          <p>El uso del Servicio es gratuito para los vecinos. Si en el futuro esto cambiara, se comunicará con al menos 60 días de antelación.</p>

          <h3>Vigencia</h3>
          <p>El usuario podrá dejar de usar el Servicio en cualquier momento. Si el usuario incumpliera estos Términos de Servicio, la Compañía o la comuna podrán desactivar su cuenta en forma inmediata, sin que ello genere derecho a indemnización o compensación alguna. La Compañía podrá dejar sin efecto el Servicio con un preaviso mínimo de 60 días, sin otra responsabilidad.</p>

          <h3>Validez de operaciones y notificaciones</h3>
          <p>Los registros emitidos por la aplicación (por ejemplo, el historial de estados de cada reclamo) serán prueba suficiente de las operaciones cursadas por dicho canal. A los efectos del cumplimiento de disposiciones legales o contractuales, se otorga a las notificaciones por este medio y por correo electrónico el mismo alcance que a las notificaciones mediante documento escrito.</p>

          <h3>Propiedad intelectual</h3>
          <p>El software de MiComuna está protegido por la Ley 11.723 de Propiedad Intelectual, que regula los derechos de autor sobre obras artísticas, literarias y científicas. Los logos de cada comuna pertenecen a ella.</p>

          <h3>Privacidad de la información</h3>
          <p>Para utilizar el Servicio, los usuarios deberán facilitar determinados datos de carácter personal: su nombre, su correo electrónico y los reclamos que realicen, con sus fotos y ubicación, y los mensajes que envíen por el formulario de contacto. Esta información se procesa y almacena en servidores que mantienen estándares de seguridad y protección tanto física como tecnológica, y solo la ve el personal de la comuna del usuario. Los datos se tratan según la Ley 25.326 de Protección de los Datos Personales, y el usuario puede pedir acceder a ellos, corregirlos o eliminarlos.</p>
          <p>Para ordenar los reclamos, las fotos y la descripción pueden enviarse a un servicio de inteligencia artificial, que puede ser externo a la comuna. No se envían el nombre, el correo ni la ubicación. La inteligencia artificial solo sugiere: el tipo y la prioridad los decide siempre la comuna.</p>

          <h3>Emergencias</h3>
          <p>MiComuna no reemplaza los canales de emergencia. Ante una emergencia, llame al 911 o a los servicios de su localidad.</p>
        }
      </div>
    </dialog>
  `,
  styles: `
    :host { display: contents; --ease-out: cubic-bezier(0.23, 1, 0.32, 1); }
    .legal {
      width: min(720px, calc(100% - 2rem)); max-height: min(85dvh, 900px); padding: 0; border: 0; border-radius: 16px;
      color: var(--tinta, #1f2933); background: #fff; box-shadow: 0 24px 64px rgb(31 41 51 / 25%);
      font-size: 1.0625rem; line-height: 1.5;
      transition: opacity 200ms ease, transform 200ms var(--ease-out), overlay 200ms allow-discrete, display 200ms allow-discrete;
    }
    .legal[open] { display: flex; flex-direction: column; }
    @starting-style { .legal[open] { opacity: 0; transform: scale(0.97); } }
    .legal::backdrop { background: rgb(31 41 51 / 45%); }
    .cab {
      flex: none; z-index: 2; background: #fff; display: flex; align-items: center; justify-content: space-between;
      gap: 1rem; padding: 1.1rem 1.5rem; border-bottom: 1px solid #cbd2d9;
    }
    h2 { margin: 0; font-size: 1.4rem; line-height: 1.2; }
    h2:focus { outline: none; }
    .cerrar {
      flex: none; width: 44px; height: 44px; border-radius: 50%; border: 0; background: #eef2f6; color: var(--tinta, #1f2933);
      font: inherit; font-size: 1.5rem; cursor: pointer; touch-action: manipulation;
      transition: transform 140ms var(--ease-out);
    }
    .cerrar:active { transform: scale(0.97); }
    .cerrar:focus-visible, summary:focus-visible, a:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; border-radius: 4px; }
    .cuerpo { padding: 1rem 1.5rem 1.75rem; overflow-y: auto; overscroll-behavior: contain; }
    h3 { font-size: 1.1rem; margin: 1.4rem 0 0.25rem; }
    p, li { color: var(--sub, #3e4c59); max-width: 62ch; }
    ul { padding-left: 1.25rem; margin: 0.25rem 0; }
    .faq details { border-bottom: 1px solid #cbd2d9; }
    summary {
      list-style: none; cursor: pointer; display: flex; justify-content: space-between; align-items: center; gap: 1rem;
      min-height: 52px; padding: 0.6rem 0; font-weight: 700;
    }
    summary::-webkit-details-marker { display: none; }
    /* Más para abrir, menos para cerrar: una cruz se confundiría con el botón de cerrar el diálogo. */
    summary::after { content: '+'; flex: none; width: 1.2em; text-align: center; font-size: 1.4rem; line-height: 1; color: var(--sub, #3e4c59); }
    details[open] summary::after { content: '\\2212'; }
    .faq details p { margin: 0 0 0.9rem; }
    .persona { display: flex; gap: 1.25rem; align-items: center; margin: 0.5rem 0 1rem; }
    .persona h3 { margin: 0; font-size: 1.3rem; }
    .persona .cargo { margin: 0.1rem 0 0.4rem; color: var(--acento, #1d6aa8); font-weight: 700; }
    .persona p { margin: 0; }
    .foto {
      flex: none; width: 112px; height: 112px; border-radius: 50%; background: var(--gris, #eef2f6);
      border: 3px solid var(--acento, #1d6aa8); object-fit: cover; object-position: 45% 30%;
    }
    @media (max-width: 520px) { .persona { flex-direction: column; align-items: flex-start; } }
    .valores { list-style: none; padding: 0; }
    .valores li { margin: 0.45rem 0; }
    @media (prefers-reduced-motion: reduce) { .legal, .cerrar { transition-duration: 0ms; } }
  `,
})
export class DialogoLegal implements OnDestroy {
  readonly tipo = input.required<TipoTextoLegal>();
  readonly cerrar = output<void>();

  protected readonly titulo = computed(() => TITULOS[this.tipo()]);

  protected readonly idTitulo = `dialogo-legal-titulo-${++contador}`;
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  private readonly anterior = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => {
      const d = this.dialogo().nativeElement;
      // Un navegador viejo (y el entorno de pruebas) puede no tener showModal: se muestra igual.
      if (typeof d.showModal === 'function') {
        d.showModal();
      } else {
        d.setAttribute('open', '');
      }
      d.querySelector<HTMLElement>('h2')?.focus();
    });
  }

  protected cancelar(evento: Event): void {
    evento.preventDefault();
    this.cerrar.emit();
  }

  // Un clic sobre el fondo oscuro (el propio <dialog>, no su contenido) cierra la ventana.
  protected clicEnElFondo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) {
      this.cerrar.emit();
    }
  }

  ngOnDestroy(): void {
    const d = this.dialogo().nativeElement;
    if (typeof d.close === 'function' && d.open) {
      d.close();
    }
    if (this.anterior?.isConnected) {
      this.anterior.focus();
    }
  }
}
