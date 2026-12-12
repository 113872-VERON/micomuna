import { HttpErrorResponse } from '@angular/common/http';
import { formatDate } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { mensajeDeError } from '../../../auth/errores';
import { ReclamosPanelService } from '../../../panel/reclamos-panel.service';
import { ReclamoPanelDetalleDto } from '../../../reclamos/modelos-panel';
import { NOMBRE_PRIORIDAD, PrioridadPanelDto, SIN_PRIORIDAD, VALORES_DE_PRIORIDAD, ValorPrioridad, nombreDePrioridad } from '../../../reclamos/prioridad';
import { DialogoElegir, OpcionParaElegir } from './dialogo-elegir';

export function mensajeDePrioridad(e: unknown, codigo: string | undefined): string {
  switch (codigo) {
    case 'RECLAMO_CERRADO':
      return 'El reclamo ya está cerrado: no se puede cambiar la prioridad.';
    case 'MISMA_PRIORIDAD':
      return 'El reclamo ya tiene esa prioridad fijada. Elegí otra si querés cambiarla.';
    case 'CONFLICTO':
      return 'Otra persona está cambiando este reclamo en este momento. Esperá un instante y probá de nuevo.';
    default:
      return mensajeDeError(e);
  }
}

// Lo que explica el ícono "i" al lado del título "Prioridad", según de dónde viene la prioridad. Lo que el usuario
// necesita ver sí o sí es la insignia. Quién la fijó y cuándo va acá: el historial registra los cambios, pero no cuando se confirma
// la que sugirió la IA (la prioridad queda igual).
export function ayudaDePrioridad(prioridad: PrioridadPanelDto | null | undefined): string {
  const actual: PrioridadPanelDto = prioridad ?? SIN_PRIORIDAD;
  switch (actual.origen) {
    case 'PERSONAL':
      return `La fijó ${actual.fijadaPor || 'el personal'}${actual.fijadaEn ? ' el ' + formatDate(actual.fijadaEn, 'd/M/yyyy H:mm', 'en-US') : ''}.`;
    case 'IA':
      return 'Es la prioridad que sugirió la IA y todavía nadie la fijó. Si la aceptás, queda fijada.';
    default:
      return 'Todavía no tiene prioridad: la IA no sugirió una y nadie la fijó.';
  }
}

// El control para fijar la prioridad del reclamo (MC-27); la insignia con la actual va al lado del título, en la pantalla. La IA solo sugiere: mientras nadie la fija se usa la
// sugerida, y aceptarla la confirma. Cambiarla se hace en una ventana, igual que el tipo: elegir y Guardar, así un toque sin querer no
// cambia nada. Con el reclamo cerrado se ve, sin poder cambiarla.
@Component({
  selector: 'app-control-prioridad',
  imports: [DialogoElegir],
  templateUrl: './control-prioridad.html',
  styleUrl: './control-prioridad.scss',
})
export class ControlPrioridad {
  readonly numero = input.required<number>();
  readonly prioridad = input<PrioridadPanelDto | null | undefined>(null);
  readonly cerrado = input(false);
  // El servidor devolvió el detalle con la prioridad fijada.
  readonly actualizado = output<ReclamoPanelDetalleDto>();
  // Algo cambió del lado del servidor (cerrado, conflicto, ya fijada): hay que volver a pedir el detalle.
  readonly desactualizado = output<void>();

  private readonly api = inject(ReclamosPanelService);

  protected readonly nombres = NOMBRE_PRIORIDAD;
  protected readonly eligiendo = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly confirmado = signal<string | null>(null);

  protected readonly actual = computed(() => this.prioridad() ?? SIN_PRIORIDAD);
  // La que sugirió la IA y nadie fijó todavía.
  protected readonly sugerida = computed(() => (this.actual().origen === 'IA' ? this.actual().valor : null));

  protected readonly quien = computed(() => `Reclamo N° ${this.numero()} (ahora: ${nombreDePrioridad(this.actual().valor)})`);
  protected readonly opciones = computed<OpcionParaElegir[]>(() =>
    VALORES_DE_PRIORIDAD.map((v) => ({
      valor: v,
      nombre: NOMBRE_PRIORIDAD[v],
      nota: this.esLaFijada(v) ? 'Actual' : this.esLaSugerida(v) ? 'Sugerida por la IA' : undefined,
      deshabilitada: this.esLaFijada(v),
    })),
  );

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  // La que ya fijó el personal no se puede volver a elegir (mandarla de nuevo da 409).
  private esLaFijada(v: ValorPrioridad): boolean {
    return this.actual().origen === 'PERSONAL' && this.actual().valor === v;
  }

  private esLaSugerida(v: ValorPrioridad): boolean {
    return this.sugerida() === v;
  }

  protected abrir(): void {
    this.error.set(null);
    this.confirmado.set(null);
    this.eligiendo.set(true);
  }

  protected cerrar(): void {
    this.eligiendo.set(false);
    this.error.set(null);
  }

  protected guardarElegida(valor: string): void {
    this.fijar(valor as ValorPrioridad);
  }

  // La ventana devuelve el foco al botón que la abrió, pero al guardar ese botón puede haber cambiado por otro ("Aceptar" y
  // "Elegir otra" pasan a "Cambiar prioridad").
  private cuidarElFoco(): void {
    afterNextRender(
      () => {
        if (document.activeElement === document.body) {
          this.host.nativeElement.querySelector<HTMLElement>('.abrir')?.focus();
        }
      },
      { injector: this.injector },
    );
  }

  protected fijar(v: ValorPrioridad): void {
    if (this.guardando() || this.cerrado() || this.esLaFijada(v)) {
      return;
    }
    const confirmaLaSugerida = this.esLaSugerida(v);
    this.guardando.set(true);
    this.error.set(null);
    this.confirmado.set(null);
    this.api.cambiarPrioridad(this.numero(), v).subscribe({
      next: (nuevo) => {
        this.guardando.set(false);
        this.confirmado.set(confirmaLaSugerida ? `Confirmaste la prioridad ${NOMBRE_PRIORIDAD[v].toLowerCase()} que sugirió la IA.` : `Prioridad fijada: ${NOMBRE_PRIORIDAD[v].toLowerCase()}.`);
        this.eligiendo.set(false);
        this.actualizado.emit(nuevo);
        this.cuidarElFoco();
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const codigo = e instanceof HttpErrorResponse ? (e.error?.codigo as string | undefined) : undefined;
        this.error.set(mensajeDePrioridad(e, codigo));
        // Si el reclamo cambió del lado del servidor, se vuelve a mirar para no mostrar datos viejos.
        if (codigo === 'RECLAMO_CERRADO' || codigo === 'CONFLICTO' || codigo === 'MISMA_PRIORIDAD') {
          this.eligiendo.set(false);
          this.desactualizado.emit();
        }
      },
    });
  }
}
