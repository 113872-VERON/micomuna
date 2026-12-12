import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { MockInstance } from 'vitest';
import { ComunaCreadaDto } from '../../../auth/modelos';
import { NuevaComuna } from './nueva-comuna';

const URL = '/api/admin/comunas';

const creada = (invitacionEnviada: boolean): ComunaCreadaDto => ({
  comuna: { id: 7, nombre: 'Salsipuedes', slug: 'salsipuedes-cordoba', provincia: 'Córdoba', departamento: null, color: 'CELESTE', activa: true, tieneLogo: false },
  adminCorreo: 'sergio.vera@salsipuedes.gob.ar',
  invitacionEnviada,
});

describe('NuevaComuna', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NuevaComuna],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function crear(): ComponentFixture<NuevaComuna> {
    const fixture = TestBed.createComponent(NuevaComuna);
    fixture.detectChanges();
    return fixture;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const campo = (f: ComponentFixture<unknown>, id: string) => el(f).querySelector(`#${id}`) as HTMLInputElement | HTMLSelectElement;
  function escribir(f: ComponentFixture<unknown>, id: string, valor: string) {
    const c = campo(f, id);
    c.value = valor;
    c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? 'change' : 'input'));
    f.detectChanges();
  }
  function enviar(f: ComponentFixture<unknown>) {
    el(f).querySelector('form')!.dispatchEvent(new Event('submit'));
    f.detectChanges();
  }
  function completarLoMinimo(f: ComponentFixture<unknown>) {
    escribir(f, 'nombre', 'Salsipuedes');
    escribir(f, 'provincia', 'CORDOBA');
    escribir(f, 'adminNombre', ' Sergio Vera ');
    escribir(f, 'adminCorreo', ' Sergio.Vera@Salsipuedes.gob.ar ');
  }
  const boton = (f: ComponentFixture<unknown>, texto: string) =>
    Array.from(el(f).querySelectorAll('button')).find((b) => b.textContent?.includes(texto));

  it('elNombreAdmiteHasta50Caracteres', () => {
    const f = crear();
    completarLoMinimo(f);
    escribir(f, 'nombre', 'a'.repeat(51));
    enviar(f);
    http.expectNone(URL);
    expect(el(f).textContent).toContain('hasta 50 caracteres');

    escribir(f, 'nombre', 'a'.repeat(50));
    enviar(f);
    http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
  });

  it('ofreceLas24Jurisdicciones', () => {
    const opciones = (campo(crear(), 'provincia') as HTMLSelectElement).options;
    // 24 jurisdicciones más la opción vacía "Elegí la provincia"
    expect(opciones.length).toBe(25);
    expect(Array.from(opciones).map((o) => o.value)).toContain('TIERRA_DEL_FUEGO');
  });

  it('elSlugSeSugiereAlEscribirNombreYProvincia', () => {
    const f = crear();
    escribir(f, 'nombre', 'Salsipuedes');
    expect(campo(f, 'slug').value).toBe('');
    escribir(f, 'provincia', 'CORDOBA');
    expect(campo(f, 'slug').value).toBe('salsipuedes-cordoba');
    escribir(f, 'nombre', 'Villa María');
    expect(campo(f, 'slug').value).toBe('villa-maria-cordoba');
  });

  it('unEnlaceEditadoAManoNoSeVuelveAPisar', () => {
    const f = crear();
    escribir(f, 'nombre', 'Salsipuedes');
    escribir(f, 'provincia', 'CORDOBA');
    escribir(f, 'slug', 'mi-enlace');
    escribir(f, 'nombre', 'Otro nombre');
    expect(campo(f, 'slug').value).toBe('mi-enlace');
  });

  it('unFormularioIncompletoNoSeEnviaYExplicaQueFalta', () => {
    const f = crear();
    enviar(f);

    http.expectNone(URL);
    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Escribí el nombre de la comuna');
    expect(texto).toContain('Elegí la provincia');
    expect(texto).toContain('Escribí el nombre del administrador');
    expect(texto).toContain('Escribí el correo del administrador');
  });

  it('elWhatsappSoloAceptaDe8a15Digitos', () => {
    const f = crear();
    completarLoMinimo(f);
    escribir(f, 'whatsapp', '351-123');
    enviar(f);

    http.expectNone(URL);
    expect(el(f).textContent).toContain('Escribí el número con el código de país 54');
  });

  it('empiezaConElColorCeleste', () => {
    const f = crear();
    const elegido = el(f).querySelector('button.muestra[aria-pressed="true"]') as HTMLButtonElement;
    expect(elegido.dataset['color']).toBe('CELESTE');
    expect(el(f).querySelectorAll('button.muestra').length).toBe(7);
  });

  it('creaLaComunaConLoMinimo', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);

    const pedido = http.expectOne(URL);
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      nombre: 'Salsipuedes',
      provincia: 'CORDOBA',
      slug: 'salsipuedes-cordoba',
      color: 'CELESTE',
      adminNombre: 'Sergio Vera',
      adminCorreo: 'sergio.vera@salsipuedes.gob.ar',
    });
    pedido.flush(creada(true), { status: 201, statusText: 'Created' });
  });

  it('enviaLosDatosOpcionalesSoloSiSeCompletaron', () => {
    const f = crear();
    completarLoMinimo(f);
    escribir(f, 'departamento', 'Colón');
    escribir(f, 'telefono', '+54 351 000-0000');
    escribir(f, 'whatsapp', '5493510000000');
    (el(f).querySelector('button.muestra[data-color="BOSQUE"]') as HTMLButtonElement).click();
    f.detectChanges();
    enviar(f);

    const pedido = http.expectOne(URL);
    expect(pedido.request.body).toMatchObject({ departamento: 'Colón', telefono: '543510000000', whatsapp: '5493510000000', color: 'BOSQUE' });
    pedido.flush(creada(true), { status: 201, statusText: 'Created' });
  });

  it('laInvitacionEnviadaSeMuestraSinNingunaClave', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);
    http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
    f.detectChanges();

    const texto = el(f).textContent ?? '';
    expect(texto).toContain('Comuna creada');
    expect(texto).toContain('Invitación enviada a sergio.vera@salsipuedes.gob.ar');
    expect(texto).toContain('72 horas');
    expect(texto).toContain('/salsipuedes-cordoba/login');
    expect(texto.toLowerCase()).not.toContain('clave temporal');
  });

  it('siElCorreoNoSalioOfreceReintentar', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);
    http.expectOne(URL).flush(creada(false), { status: 201, statusText: 'Created' });
    f.detectChanges();

    expect(el(f).textContent).toContain('La comuna se creó, pero el correo no salió');

    boton(f, 'Reintentar')!.click();
    const reenvio = http.expectOne(`${URL}/7/administrador/reenviar-invitacion`);
    expect(reenvio.request.method).toBe('POST');
    reenvio.flush(null, { status: 204, statusText: 'No Content' });
    f.detectChanges();

    expect(el(f).textContent).toContain('Invitación enviada a sergio.vera@salsipuedes.gob.ar');
  });

  it('siElReintentoFallaSeAvisa', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);
    http.expectOne(URL).flush(creada(false), { status: 201, statusText: 'Created' });
    f.detectChanges();

    boton(f, 'Reintentar')!.click();
    http.expectOne(`${URL}/7/administrador/reenviar-invitacion`).error(new ProgressEvent('error'));
    f.detectChanges();

    expect(el(f).textContent).toContain('No pudimos conectarnos');
    expect(el(f).textContent).toContain('el correo no salió');
  });

  it('unEnlaceRepetidoMuestraElErrorYDejaCorregir', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);

    http.expectOne(URL).flush(
      { detail: 'Ya existe una comuna con ese enlace', codigo: 'CONFLICTO' },
      { status: 409, statusText: 'Conflicto' },
    );
    f.detectChanges();

    expect(el(f).textContent).toContain('Ya existe una comuna con ese enlace');
    expect(el(f).querySelector('form')).not.toBeNull();
    expect(campo(f, 'nombre').value).toBe('Salsipuedes');
  });

  describe('logo opcional', () => {
    const URL_OBJETO = {} as {
      crear: MockInstance<(obj: Blob | MediaSource) => string>;
      liberar: MockInstance<(url: string) => void>;
    };
    const png = (bytes = 100, tipo = 'image/png') => new File([new Uint8Array(bytes)], 'escudo.png', { type: tipo });

    function elegirLogo(f: ComponentFixture<unknown>, archivo: File) {
      const input = el(f).querySelector('input[type="file"]') as HTMLInputElement;
      Object.defineProperty(input, 'files', { value: [archivo], configurable: true });
      input.dispatchEvent(new Event('change'));
      f.detectChanges();
    }
    const quitar = (f: ComponentFixture<unknown>) => {
      boton(f, 'Quitar logo')!.click();
      f.detectChanges();
    };

    beforeEach(() => {
      // `URL` de este archivo es la ruta de la API: el objeto del navegador se toma de globalThis.
      URL_OBJETO.crear = vi.spyOn(globalThis.URL, 'createObjectURL').mockReturnValue('blob:logo-1');
      URL_OBJETO.liberar = vi.spyOn(globalThis.URL, 'revokeObjectURL').mockImplementation(() => undefined);
    });
    afterEach(() => vi.restoreAllMocks());

    it('ofreceElegirElLogoConAyudaYSinQuitarAntesDeElegir', () => {
      const f = crear();
      const input = el(f).querySelector('input[type="file"]') as HTMLInputElement;
      expect(input.accept).toBe('image/png,image/jpeg');
      expect(boton(f, 'Elegir logo')).toBeTruthy();
      expect(boton(f, 'Quitar logo')).toBeUndefined();
      expect(el(f).textContent).toContain('Cuadrado, PNG o JPG, hasta 512 KB');
    });

    it('alElegirUnLogoMuestraElNombreLaVistaPreviaYElBotonQuitar', () => {
      const f = crear();
      elegirLogo(f, png());

      expect(el(f).textContent).toContain('escudo.png');
      expect(boton(f, 'Quitar logo')).toBeTruthy();
      const img = el(f).querySelector('.vista-previa .logo img') as HTMLImageElement;
      expect(img.getAttribute('src')).toBe('blob:logo-1');
      http.expectNone(URL);
    });

    it('unTipoInvalidoOUnArchivoPesadoSeRechazanSinLlamarAlBackend', () => {
      const f = crear();
      elegirLogo(f, png(100, 'image/gif'));
      expect(el(f).textContent).toContain('El logo tiene que ser una imagen PNG o JPG.');
      expect(el(f).querySelector('.vista-previa .logo')).toBeNull();

      elegirLogo(f, png(512 * 1024 + 1));
      expect(el(f).textContent).toContain('El logo pesa más de 512 KB. Elegí una imagen más liviana.');
      expect(el(f).querySelector('.vista-previa .logo')).toBeNull();
      expect(URL_OBJETO.crear).not.toHaveBeenCalled();
    });

    it('quitarElLogoLiberaLaUrlYVuelveALaVistaPreviaSinLogo', () => {
      const f = crear();
      elegirLogo(f, png());
      quitar(f);

      expect(URL_OBJETO.liberar).toHaveBeenCalledWith('blob:logo-1');
      expect(el(f).querySelector('.vista-previa .logo')).toBeNull();
      expect(el(f).textContent).not.toContain('escudo.png');
    });

    it('cambiarElLogoLiberaLaUrlAnterior', () => {
      const f = crear();
      elegirLogo(f, png());
      URL_OBJETO.crear.mockReturnValue('blob:logo-2');
      elegirLogo(f, png());
      expect(URL_OBJETO.liberar).toHaveBeenCalledWith('blob:logo-1');
    });

    it('alDestruirElComponenteLiberaLaUrl', () => {
      const f = crear();
      elegirLogo(f, png());
      f.destroy();
      expect(URL_OBJETO.liberar).toHaveBeenCalledWith('blob:logo-1');
    });

    it('creaLaComunaYDespuesSubeElLogo', () => {
      const f = crear();
      completarLoMinimo(f);
      const archivo = png();
      elegirLogo(f, archivo);
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      const subida = http.expectOne(`${URL}/7/logo`);
      expect(subida.request.method).toBe('PUT');
      expect((subida.request.body as FormData).get('archivo')).toBeInstanceOf(File);
      subida.flush({ ...creada(true).comuna, tieneLogo: true });
      f.detectChanges();

      expect(el(f).textContent).toContain('Comuna creada');
      expect(el(f).textContent).not.toContain('el logo no se pudo subir');
    });

    it('sinLogoNoLlamaALaSubida', () => {
      const f = crear();
      completarLoMinimo(f);
      enviar(f);
      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectNone(`${URL}/7/logo`);
    });

    it('siLaSubidaFallaLaComunaQuedaCreadaYSeAvisaQueSeSubeDesdeLaLista', () => {
      const f = crear();
      completarLoMinimo(f);
      elegirLogo(f, png());
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectOne(`${URL}/7/logo`).flush({ detail: 'Archivo inválido' }, { status: 400, statusText: 'Bad Request' });
      f.detectChanges();

      const texto = el(f).textContent ?? '';
      expect(texto).toContain('Comuna creada');
      expect(texto).toContain('el logo no se pudo subir');
      // Una comuna sin logo muestra "Subir logo" en la lista, no "Cambiar logo".
      expect(texto).toContain('con el botón "Subir logo"');
      expect(texto).not.toContain('Cambiar logo');
      expect(el(f).querySelector('form')).toBeNull();
      http.expectNone(URL);
    });

    it('noEnviaDosVecesMientrasSeSubeElLogo', () => {
      const f = crear();
      completarLoMinimo(f);
      elegirLogo(f, png());
      enviar(f);
      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      enviar(f);
      http.expectOne(`${URL}/7/logo`);
      http.expectNone(URL);
    });
  });

  it('noEnviaDosVecesMientrasEspera', () => {
    const f = crear();
    completarLoMinimo(f);
    enviar(f);
    enviar(f);

    http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
  });

  describe('teléfono y WhatsApp', () => {
    it('laAyudaDelContactoDaElEjemploConCodigoDePais', () => {
      expect(el(crear()).textContent).toContain('Con el código de país 54, sin el 0 ni el 15 (por ejemplo 5493543123456)');
    });

    it('unTelefonoOWhatsappInvalidoNoSeEnviaYMuestraElMensaje', () => {
      const f = crear();
      completarLoMinimo(f);
      escribir(f, 'telefono', '12345');
      escribir(f, 'whatsapp', 'abc');
      enviar(f);

      http.expectNone(URL);
      const mensajes = Array.from(el(f).querySelectorAll('.msg-error')).map((m) => m.textContent?.trim());
      expect(mensajes.filter((m) => m === 'Escribí el número con el código de país 54, sin el 0 ni el 15 (por ejemplo 5493543123456).').length).toBe(2);
    });

    it('seAceptanEspaciosGuionesYMasPeroTieneQueSerArgentinoConCodigoDePais', () => {
      const f = crear();
      completarLoMinimo(f);
      escribir(f, 'telefono', '+54 9 3543-123456');
      escribir(f, 'whatsapp', '(0351) 000-0000');
      enviar(f);
      http.expectNone(URL);
      expect(el(f).querySelectorAll('.msg-error').length).toBe(1);

      escribir(f, 'whatsapp', '5493543123456789');
      enviar(f);
      http.expectNone(URL);

      escribir(f, 'whatsapp', '5493543654321');
      enviar(f);
      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
    });

    it('mandaSoloLosDigitos', () => {
      const f = crear();
      completarLoMinimo(f);
      escribir(f, 'telefono', '+54 9 3543-123456');
      escribir(f, 'whatsapp', '5493543654321');
      enviar(f);

      const pedido = http.expectOne(URL);
      expect(pedido.request.body).toMatchObject({ telefono: '5493543123456', whatsapp: '5493543654321' });
      pedido.flush(creada(true), { status: 201, statusText: 'Created' });
    });
  });

  describe('límite', () => {
    const FIGURA = { type: 'Polygon', coordinates: [[[-64.31, -31.13], [-64.29, -31.13], [-64.29, -31.11], [-64.31, -31.11], [-64.31, -31.13]]] };
    const geojson = () => new File([JSON.stringify(FIGURA)], 'limite.geojson', { type: 'application/geo+json' });
    const logoPng = () => new File([new Uint8Array(10)], 'logo.png', { type: 'image/png' });

    async function elegirLimite(f: ComponentFixture<unknown>, archivo: File) {
      const input = campo(f, 'limite');
      Object.defineProperty(input, 'files', { value: [archivo], configurable: true });
      input.dispatchEvent(new Event('change'));
      for (let i = 0; i < 5; i++) {
        await new Promise((listo) => setTimeout(listo, 0));
      }
      f.detectChanges();
    }
    function elegirLogo(f: ComponentFixture<unknown>, archivo: File) {
      const input = campo(f, 'logo');
      Object.defineProperty(input, 'files', { value: [archivo], configurable: true });
      input.dispatchEvent(new Event('change'));
      f.detectChanges();
    }

    it('esOpcionalYOfreceElegirloConAyuda', () => {
      const f = crear();
      expect(el(f).textContent).toContain('Límite de la comuna');
      expect(el(f).textContent).toContain('Archivo GeoJSON de hasta 1 MB');
      expect(boton(f, 'Elegir límite (GeoJSON)')).toBeDefined();
      expect(boton(f, 'Quitar límite')).toBeUndefined();
      completarLoMinimo(f);
      enviar(f);
      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectNone(`${URL}/7/limite`);
    });

    it('creaLaComunaYDespuesSubeElLimite', async () => {
      const f = crear();
      completarLoMinimo(f);
      await elegirLimite(f, geojson());
      expect(el(f).textContent).toContain('limite.geojson');
      expect(boton(f, 'Quitar límite')).toBeDefined();
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      const subida = http.expectOne(`${URL}/7/limite`);
      expect(subida.request.method).toBe('PUT');
      expect(subida.request.body).toEqual(FIGURA);
      subida.flush({ ...creada(true).comuna, tieneLimite: true });
      f.detectChanges();

      expect(el(f).textContent).toContain('Comuna creada');
      expect(el(f).textContent).not.toContain('el límite no se pudo subir');
    });

    it('subePrimeroElLogoYDespuesElLimite', async () => {
      const f = crear();
      completarLoMinimo(f);
      elegirLogo(f, logoPng());
      await elegirLimite(f, geojson());
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectNone(`${URL}/7/limite`);
      http.expectOne(`${URL}/7/logo`).flush({ ...creada(true).comuna, tieneLogo: true });
      http.expectOne(`${URL}/7/limite`).flush({ ...creada(true).comuna, tieneLimite: true });
      f.detectChanges();
      expect(el(f).textContent).toContain('Comuna creada');
    });

    it('siElLimiteFallaLaComunaQuedaCreadaYSeAvisaQueSeSubeDesdeLaLista', async () => {
      const f = crear();
      completarLoMinimo(f);
      await elegirLimite(f, geojson());
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectOne(`${URL}/7/limite`).flush(
        { status: 400, codigo: 'LIMITE_INVALIDO', detail: 'El polígono se corta a sí mismo.' },
        { status: 400, statusText: 'Bad Request' },
      );
      f.detectChanges();

      const texto = el(f).textContent ?? '';
      expect(texto).toContain('Comuna creada');
      expect(texto).toContain('el límite no se pudo subir');
      expect(texto).toContain('El polígono se corta a sí mismo.');
      expect(texto).toContain('con el botón "Subir límite (GeoJSON)"');
      expect(texto).not.toContain('el logo no se pudo subir');
      expect(el(f).querySelector('form')).toBeNull();
      http.expectNone(URL);
    });

    it('siFallanElLogoYElLimiteAvisaDeLosDos', async () => {
      const f = crear();
      completarLoMinimo(f);
      elegirLogo(f, logoPng());
      await elegirLimite(f, geojson());
      enviar(f);

      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectOne(`${URL}/7/logo`).flush({}, { status: 400, statusText: 'Bad Request' });
      http.expectOne(`${URL}/7/limite`).flush({}, { status: 400, statusText: 'Bad Request' });
      f.detectChanges();

      expect(el(f).textContent).toContain('el logo no se pudo subir');
      expect(el(f).textContent).toContain('el límite no se pudo subir');
    });

    it('unArchivoQueNoEsJsonSeRechazaEnElNavegador', async () => {
      const f = crear();
      await elegirLimite(f, new File(['<kml></kml>'], 'limite.kml'));

      expect(el(f).textContent).toContain('no es un GeoJSON');
      expect(boton(f, 'Quitar límite')).toBeUndefined();
      completarLoMinimo(f);
      enviar(f);
      http.expectOne(URL).flush(creada(true), { status: 201, statusText: 'Created' });
      http.expectNone(`${URL}/7/limite`);
    });

    it('unArchivoDeMasDe1MBSeRechazaYQuitarloLoDescarta', async () => {
      const f = crear();
      await elegirLimite(f, new File([new Uint8Array(1024 * 1024 + 1)], 'grande.geojson'));
      expect(el(f).textContent).toContain('pesa más de 1 MB');

      await elegirLimite(f, geojson());
      expect(el(f).textContent).not.toContain('pesa más de 1 MB');
      boton(f, 'Quitar límite')!.click();
      f.detectChanges();
      expect(boton(f, 'Quitar límite')).toBeUndefined();
      expect(el(f).textContent).not.toContain('limite.geojson');
    });
  });
});
