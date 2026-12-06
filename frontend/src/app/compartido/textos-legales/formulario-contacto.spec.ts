import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormularioContacto } from './formulario-contacto';

const URL = '/api/contacto';

describe('FormularioContacto', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FormularioContacto],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const campo = (f: ComponentFixture<unknown>, id: string) =>
    el(f).querySelector(`#${id}`) as HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement;

  function crear(): ComponentFixture<FormularioContacto> {
    const f = TestBed.createComponent(FormularioContacto);
    f.detectChanges();
    return f;
  }
  function escribir(f: ComponentFixture<unknown>, id: string, valor: string) {
    const c = campo(f, id);
    c.value = valor;
    c.dispatchEvent(new Event(id === 'c-motivo' ? 'change' : 'input'));
    f.detectChanges();
  }
  function completar(f: ComponentFixture<unknown>) {
    escribir(f, 'c-nombre', '  Rosa Gimenez ');
    escribir(f, 'c-correo', 'Rosa@Correo.com');
    escribir(f, 'c-motivo', 'COMUNA');
    escribir(f, 'c-mensaje', ' Quiero sumar mi comuna. ');
  }
  function enviar(f: ComponentFixture<unknown>) {
    (el(f).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    f.detectChanges();
  }
  const boton = (f: ComponentFixture<unknown>) => el(f).querySelector('.enviar') as HTMLButtonElement;

  it('sinCompletarNoEnviaYMarcaLosCamposConMensajes', () => {
    const f = crear();
    enviar(f);
    http.expectNone(URL);
    expect(campo(f, 'c-nombre').getAttribute('aria-invalid')).toBe('true');
    expect(campo(f, 'c-nombre').getAttribute('aria-describedby')).toBe('c-error-nombre');
    expect(el(f).querySelector('#c-error-nombre')?.textContent).toContain('Escribí tu nombre');
    expect(el(f).querySelector('#c-error-correo')?.textContent).toContain('Escribí tu correo');
    expect(el(f).querySelector('#c-error-mensaje')?.textContent).toContain('Escribí tu mensaje');
  });

  it('unCorreoMalEscritoSeRechazaConUnMensajeClaro', () => {
    const f = crear();
    completar(f);
    escribir(f, 'c-correo', 'rosa@');
    enviar(f);
    http.expectNone(URL);
    expect(el(f).querySelector('#c-error-correo')?.textContent).toContain('tiene que ser como ejemplo@correo.com');
  });

  it('unNombreOUnMensajeDeSoloEspaciosNoCuenta', () => {
    const f = crear();
    completar(f);
    escribir(f, 'c-nombre', '    ');
    escribir(f, 'c-mensaje', '   ');
    enviar(f);
    http.expectNone(URL);
    expect(el(f).querySelector('#c-error-nombre')).not.toBeNull();
    expect(el(f).querySelector('#c-error-mensaje')).not.toBeNull();
  });

  it('losLimitesDelContratoSeAplicanYElContadorCuenta', () => {
    const f = crear();
    expect(campo(f, 'c-nombre').getAttribute('maxlength')).toBe('100');
    expect(campo(f, 'c-correo').getAttribute('maxlength')).toBe('254');
    expect(campo(f, 'c-mensaje').getAttribute('maxlength')).toBe('1000');
    expect(el(f).querySelector('#c-cuenta')?.textContent?.trim()).toBe('0 de 1000');
    escribir(f, 'c-mensaje', 'Hola');
    expect(el(f).querySelector('#c-cuenta')?.textContent?.trim()).toBe('4 de 1000');
    escribir(f, 'c-mensaje', 'a'.repeat(1001));
    enviar(f);
    http.expectNone(URL);
  });

  it('elMotivoOfreceLasCuatroOpcionesDelContrato', () => {
    const f = crear();
    const opciones = Array.from(campo(f, 'c-motivo').options).map((o) => [o.value, o.textContent?.trim()]);
    expect(opciones).toEqual([
      ['CONSULTA', 'Consulta'],
      ['SUGERENCIA', 'Sugerencia'],
      ['PROBLEMA', 'Problema con la app'],
      ['COMUNA', 'Quiero sumar mi comuna'],
    ]);
  });

  it('laTrampaEstaOcultaYFueraDelTeclado', () => {
    const f = crear();
    const trampa = el(f).querySelector('.trampa') as HTMLElement;
    expect(trampa.getAttribute('aria-hidden')).toBe('true');
    const input = trampa.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('tabindex')).toBe('-1');
    expect(input.getAttribute('autocomplete')).toBe('off');
    expect(input.value).toBe('');
  });

  it('enviaElCuerpoDelContratoConLaTrampaVacia', () => {
    const f = crear();
    completar(f);
    enviar(f);
    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      nombre: 'Rosa Gimenez',
      correo: 'rosa@correo.com',
      motivo: 'COMUNA',
      mensaje: 'Quiero sumar mi comuna.',
      sitioWeb: '',
    });
    pedido.flush(null, { status: 202, statusText: 'Accepted' });
  });

  it('mientrasEnviaElBotonQuedaDeshabilitadoYNoSeDuplica', () => {
    const f = crear();
    completar(f);
    enviar(f);
    expect(boton(f).disabled).toBe(true);
    expect(boton(f).textContent?.trim()).toBe('Enviando…');
    enviar(f);
    const pedido = http.expectOne(URL);
    pedido.flush(null, { status: 202, statusText: 'Accepted' });
  });

  it('alRecibirLaRespuestaMuestraElAgradecimientoYSacaElFormulario', () => {
    const f = crear();
    completar(f);
    enviar(f);
    http.expectOne(URL).flush(null, { status: 202, statusText: 'Accepted' });
    f.detectChanges();
    const exito = el(f).querySelector('.enviado') as HTMLElement;
    expect(exito.textContent).toContain('¡Gracias! Recibimos tu mensaje y te vamos a responder a tu correo.');
    expect(exito.getAttribute('role')).toBe('status');
    expect(el(f).querySelector('form')).toBeNull();
  });

  it('con429AvisaQueMandoVariosMensajesYPermiteReintentar', () => {
    const f = crear();
    completar(f);
    enviar(f);
    http.expectOne(URL).flush({ codigo: 'DEMASIADOS_MENSAJES' }, { status: 429, statusText: 'Too Many Requests' });
    f.detectChanges();
    const aviso = el(f).querySelector('.aviso') as HTMLElement;
    expect(aviso.textContent).toContain('Ya mandaste varios mensajes. Probá de nuevo en un rato.');
    expect(aviso.getAttribute('role')).toBe('alert');
    expect(boton(f).disabled).toBe(false);
    // Lo escrito se conserva.
    expect(campo(f, 'c-mensaje').value).toContain('Quiero sumar mi comuna');
  });

  it('con503OCualquierOtroErrorSugiereWhatsApp', () => {
    for (const status of [503, 500, 0]) {
      const f = crear();
      completar(f);
      enviar(f);
      const pedido = http.expectOne(URL);
      if (status === 0) {
        pedido.error(new ProgressEvent('error'));
      } else {
        pedido.flush({ codigo: 'CORREO_NO_ENVIADO' }, { status, statusText: 'Error' });
      }
      f.detectChanges();
      expect(el(f).querySelector('.aviso')?.textContent).toContain(
        'No pudimos enviar tu mensaje. Probá de nuevo en un rato o escribinos por WhatsApp.',
      );
      expect(boton(f).disabled).toBe(false);
    }
  });

  it('alReabrirElFormularioVuelveVacio', () => {
    const primero = crear();
    completar(primero);
    enviar(primero);
    http.expectOne(URL).flush(null, { status: 202, statusText: 'Accepted' });
    primero.destroy();

    const segundo = crear();
    expect(campo(segundo, 'c-nombre').value).toBe('');
    expect(campo(segundo, 'c-correo').value).toBe('');
    expect(campo(segundo, 'c-mensaje').value).toBe('');
    expect(campo(segundo, 'c-motivo').value).toBe('CONSULTA');
    expect(el(segundo).querySelector('.enviado')).toBeNull();
  });
});
