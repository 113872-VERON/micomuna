import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AuthService } from '../../../auth/auth.service';
import { ReclamoPanelDetalleDto } from '../../../reclamos/modelos-panel';
import { PrioridadPanelDto } from '../../../reclamos/prioridad';
import { ControlPrioridad, ayudaDePrioridad, mensajeDePrioridad } from './control-prioridad';

describe('ControlPrioridad', () => {
  let http: HttpTestingController;
  let actualizados: ReclamoPanelDetalleDto[];
  let desactualizados: number;

  beforeEach(() => {
    localStorage.clear();
    actualizados = [];
    desactualizados = 0;
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AuthService).guardarSesion({
      token: 'tk',
      usuario: { id: 1, nombre: 'Marta Gil', correo: 'marta@correo.com', rol: 'ADMINISTRATIVO', comunaSlug: 'salsipuedes-cordoba' },
    });
  });

  afterEach(() => http.verify());

  function crear(prioridad: PrioridadPanelDto | null, cerrado = false): ComponentFixture<ControlPrioridad> {
    const f = TestBed.createComponent(ControlPrioridad);
    f.componentRef.setInput('numero', 42);
    f.componentRef.setInput('prioridad', prioridad);
    f.componentRef.setInput('cerrado', cerrado);
    f.componentInstance.actualizado.subscribe((d) => actualizados.push(d));
    f.componentInstance.desactualizado.subscribe(() => desactualizados++);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const texto = (f: ComponentFixture<unknown>) => el(f).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const opciones = (f: ComponentFixture<unknown>) => Array.from(el(f).querySelectorAll<HTMLLabelElement>('app-dialogo-elegir label.opcion'));
  const opcion = (f: ComponentFixture<unknown>, nombre: string) => opciones(f).find((b) => b.textContent?.trim().startsWith(nombre))!.querySelector('input') as HTMLInputElement;
  const DETALLE = { numero: 42, prioridad: { valor: 'ALTA', origen: 'PERSONAL', fijadaPor: 'Marta Gil', fijadaEn: '2026-11-26T10:00:00' } } as unknown as ReclamoPanelDetalleDto;
  const DEL_PERSONAL: PrioridadPanelDto = { valor: 'MEDIA', origen: 'PERSONAL', fijadaPor: 'Marta Gil', fijadaEn: '2026-11-26T10:00:00' };

  const boton = (f: ComponentFixture<unknown>, nombre: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.trim() === nombre) as HTMLButtonElement;
  const tocar = (f: ComponentFixture<unknown>, b: HTMLElement) => {
    b.click();
    f.detectChanges();
  };
  const URL = '/api/panel/reclamos/42/prioridad';

  it('conLaSugeridaPorLaIASeAceptaDeUnToque', () => {
    const f = crear({ valor: 'ALTA', origen: 'IA' });

    expect(ayudaDePrioridad({ valor: 'ALTA', origen: 'IA' })).toBe('Es la prioridad que sugirió la IA y todavía nadie la fijó. Si la aceptás, queda fijada.');
    expect(opciones(f).length).toBe(0);
    tocar(f, boton(f, 'Aceptar Alta'));
    const p = http.expectOne(URL);
    expect(p.request.body).toEqual({ prioridad: 'ALTA' });
    p.flush(DETALLE);
    f.detectChanges();

    expect(texto(f)).toContain('Confirmaste la prioridad alta que sugirió la IA.');
  });

  it('conLaSugeridaPorLaIASePuedeElegirOtra', () => {
    const f = crear({ valor: 'ALTA', origen: 'IA' });
    tocar(f, boton(f, 'Elegir otra'));

    expect(opciones(f).map((b) => b.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Alta Sugerida por la IA', 'Media', 'Baja']);
    expect(el(f).querySelector('input:checked')).toBeNull();
  });

  it('quienLaFijoYCuandoVaEnLaAyudaNoEnLaTarjeta', () => {
    const f = crear(DEL_PERSONAL);

    expect(texto(f)).toBe('Cambiar prioridad');
    expect(ayudaDePrioridad(DEL_PERSONAL)).toBe('La fijó Marta Gil el 26/11/2026 10:00.');
    expect(ayudaDePrioridad({ valor: 'MEDIA', origen: 'PERSONAL' })).toBe('La fijó el personal.');
  });

  it('sinPrioridadOfreceFijarla', () => {
    for (const sin of [{ valor: null, origen: 'NINGUNA' } as const, null]) {
      const f = crear(sin);

      expect(ayudaDePrioridad(sin)).toContain('Todavía no tiene prioridad');
      tocar(f, boton(f, 'Fijar prioridad'));
      expect(opciones(f).map((b) => b.textContent?.trim())).toEqual(['Alta', 'Media', 'Baja']);
    }
  });

  it('elegirNoGuardaHastaTocarGuardar', () => {
    const f = crear(DEL_PERSONAL);
    tocar(f, boton(f, 'Cambiar prioridad'));
    tocar(f, opcion(f, 'Baja'));
    tocar(f, opcion(f, 'Alta'));

    expect(el(f).querySelector('dialog')?.textContent).toContain('Reclamo N° 42 (ahora: Media)');
    expect(opcion(f, 'Alta').checked).toBe(true);
    expect(opcion(f, 'Baja').checked).toBe(false);
    http.expectNone(URL);

    tocar(f, boton(f, 'Guardar'));
    expect(el(f).querySelector('fieldset')?.disabled).toBe(true);
    const p = http.expectOne(URL);
    expect(p.request.method).toBe('PUT');
    expect(p.request.body).toEqual({ prioridad: 'ALTA' });
    p.flush(DETALLE);
    f.detectChanges();

    expect(actualizados).toEqual([DETALLE]);
    expect(texto(f)).toContain('Prioridad fijada: alta.');
    expect(el(f).querySelector('dialog')).toBeNull();
  });

  it('cancelarNoCambiaNadaYOlvidaLoElegido', () => {
    const f = crear(DEL_PERSONAL);
    tocar(f, boton(f, 'Cambiar prioridad'));
    tocar(f, opcion(f, 'Alta'));
    tocar(f, boton(f, 'Cancelar'));

    http.expectNone(URL);
    expect(el(f).querySelector('dialog')).toBeNull();
    tocar(f, boton(f, 'Cambiar prioridad'));
    expect(el(f).querySelector('input:checked')).toBeNull();
  });

  it('guardarSinElegirLoAvisa', () => {
    const f = crear(DEL_PERSONAL);
    tocar(f, boton(f, 'Cambiar prioridad'));
    tocar(f, boton(f, 'Guardar'));

    http.expectNone(URL);
    expect(el(f).querySelector('[role="alert"]')?.textContent).toBe('Elegí una prioridad.');
    tocar(f, opcion(f, 'Baja'));
    expect(el(f).querySelector('[role="alert"]')).toBeNull();
  });

  it('laQueYaFijoElPersonalNoSePuedeVolverAElegir', () => {
    const f = crear(DEL_PERSONAL);
    tocar(f, boton(f, 'Cambiar prioridad'));

    expect(opcion(f, 'Media').disabled).toBe(true);
    expect(opciones(f)[1].textContent?.replace(/\s+/g, ' ').trim()).toBe('Media Actual');
  });

  it('conElReclamoCerradoSeVeSinPoderCambiarla', () => {
    const f = crear({ ...DEL_PERSONAL, valor: 'ALTA' }, true);

    expect(el(f).querySelectorAll('button').length).toBe(0);
    expect(texto(f)).toContain('ya no se puede cambiar');
  });

  describe('errores', () => {
    const elegirYGuardar = (f: ComponentFixture<ControlPrioridad>) => {
      tocar(f, boton(f, 'Fijar prioridad'));
      tocar(f, opcion(f, 'Baja'));
      tocar(f, boton(f, 'Guardar'));
    };
    const fallar = (f: ComponentFixture<ControlPrioridad>, codigo: string) => {
      elegirYGuardar(f);
      http.expectOne(URL).flush({ codigo, detail: 'x' }, { status: 409, statusText: 'Conflicto' });
      f.detectChanges();
    };
    const alerta = (f: ComponentFixture<unknown>) => el(f).querySelector('[role="alert"]')?.textContent ?? '';

    it('reclamoCerradoLoDiceEnEspañolYPideVolverAMirar', () => {
      const f = crear({ valor: null, origen: 'NINGUNA' });
      fallar(f, 'RECLAMO_CERRADO');

      expect(alerta(f)).toContain('El reclamo ya está cerrado');
      expect(desactualizados).toBe(1);
      expect(actualizados).toEqual([]);
    });

    it('mismaPrioridadYConflictoTambienVuelvenAMirar', () => {
      const f = crear({ valor: null, origen: 'NINGUNA' });
      fallar(f, 'MISMA_PRIORIDAD');
      expect(alerta(f)).toContain('ya tiene esa prioridad');

      fallar(f, 'CONFLICTO');
      expect(alerta(f)).toContain('Otra persona está cambiando');
      expect(desactualizados).toBe(2);
    });

    it('unErrorDeServidorMuestraElMensajeGeneralYNoPideVolverAMirar', () => {
      const f = crear({ valor: null, origen: 'NINGUNA' });
      elegirYGuardar(f);
      http.expectOne(URL).flush(null, { status: 500, statusText: 'Error' });
      f.detectChanges();

      expect(alerta(f)).toContain('Ocurrió un error inesperado');
      expect(desactualizados).toBe(0);
      // Se puede probar de nuevo sin volver a elegir.
      expect(opcion(f, 'Baja').checked).toBe(true);
      expect(boton(f, 'Guardar').disabled).toBe(false);
    });
  });

  it('mensajeDePrioridadCaeEnElGeneralConUnCodigoDesconocido', () => {
    expect(mensajeDePrioridad(new Error('x'), 'OTRO')).toContain('error inesperado');
  });
});
