import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UsuarioComunaDto } from '../../../../auth/modelos';
import { NuevoUsuario } from './nuevo-usuario';

const LISTA_URL = '/api/usuarios';
const nuevo: UsuarioComunaDto = {
  id: 7, nombre: 'Bartolomé Fitzgerald', correo: 'bartolome.fitzgerald@salsipuedes.gob.ar', rol: 'AGENTE', estado: 'PENDIENTE', creadoEn: '2026-11-03T10:00:00Z',
};

describe('NuevoUsuario', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NuevoUsuario],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function crear(): ComponentFixture<NuevoUsuario> {
    const f = TestBed.createComponent(NuevoUsuario);
    f.componentRef.setInput('slug', 'salsipuedes-cordoba');
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const texto = (f: ComponentFixture<unknown>) => el(f).textContent?.replace(/\s+/g, ' ') ?? '';
  const form = (f: ComponentFixture<unknown>) => el(f).querySelector('form#form-nuevo, form') as HTMLFormElement;
  function boton(f: ComponentFixture<unknown>, etiqueta: string): HTMLButtonElement {
    const b = Array.from(el(f).querySelectorAll('button')).find((x) => x.textContent?.trim() === etiqueta);
    if (!b) {
      throw new Error(`No hay un botón "${etiqueta}"`);
    }
    return b;
  }
  function escribir(f: ComponentFixture<unknown>, selector: string, valor: string) {
    const campo = el(f).querySelector(selector) as HTMLInputElement;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    f.detectChanges();
  }
  function enviar(f: ComponentFixture<unknown>, formulario: HTMLFormElement) {
    formulario.dispatchEvent(new Event('submit'));
    f.detectChanges();
  }
  function completar(f: ComponentFixture<unknown>, rol = 'AGENTE') {
    escribir(f, '#nuevo-nombre', '  Bartolomé Fitzgerald ');
    escribir(f, '#nuevo-correo', 'Bartolome.Fitzgerald@Salsipuedes.gob.ar');
    const radio = el(f).querySelector(`input[type="radio"][value="${rol}"]`) as HTMLInputElement;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    f.detectChanges();
  }
  const enlaceALaLista = (f: ComponentFixture<unknown>, etiqueta: string) =>
    Array.from(el(f).querySelectorAll('a')).find((a) => a.textContent?.trim() === etiqueta);

  it('cancelarVuelveALaListaSinCrearNada', () => {
    const f = crear();
    expect(enlaceALaLista(f, 'Cancelar')?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/usuarios');
    http.expectNone((r) => r.method === 'POST');
  });

  it('elBotonDeInformacionEsElComponenteComunDelPanelYMuestraSuTexto', () => {
    const f = crear();
    const ayuda = el(f).querySelector('.titulo app-ayuda-info') as HTMLElement;
    const info = ayuda.querySelector('button') as HTMLButtonElement;

    expect(info.getAttribute('aria-label')).toBe('Más información sobre el alta de usuarios');
    expect(info.textContent?.trim()).toBe('info');
    expect(el(f).querySelector('.titulo button.icono')).toBeNull();
    const globito = ayuda.querySelector('[role="tooltip"]') as HTMLElement;
    expect(info.getAttribute('aria-describedby')).toBe(globito.id);
    expect(globito.textContent).toBe(
      'Le mandamos un correo con un enlace para que elija su propia contraseña.\n' +
        'Los vecinos no se dan de alta acá: se registran solos con el enlace de la comuna.',
    );
    info.click();
    f.detectChanges();
    expect(globito.classList.contains('abierto')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    f.detectChanges();
    expect(globito.classList.contains('abierto')).toBe(false);
  });

  it('arribaDelTituloHayUnEnlaceParaVolverALaLista', () => {
    const f = crear();
    const volver = el(f).querySelector('a.volver') as HTMLAnchorElement;

    expect(volver.textContent?.trim()).toBe('Volver a usuarios');
    expect(volver.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/usuarios');
    expect(volver.compareDocumentPosition(el(f).querySelector('h1')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  describe('roles', () => {
    const grupo = (f: ComponentFixture<unknown>) => el(f).querySelector('[role="radiogroup"]') as HTMLElement;
    const radios = (f: ComponentFixture<unknown>) => Array.from(grupo(f).querySelectorAll<HTMLInputElement>('input[type="radio"]'));
    const permisos = (f: ComponentFixture<unknown>) => (el(f).querySelector('.permisos') as HTMLElement).textContent?.replace(/\s+/g, ' ') ?? '';
    function elegirRol(f: ComponentFixture<unknown>, rol: string) {
      const radio = radios(f).find((r) => r.value === rol)!;
      radio.checked = true;
      radio.dispatchEvent(new Event('change'));
      f.detectChanges();
    }

    it('sonTresTarjetasEnUnGrupoDeRadiosConNombreYDescripcionYUnIcono', () => {
      const f = crear();
      const tarjetas = Array.from(grupo(f).querySelectorAll<HTMLElement>('label.rol-op'));

      expect(grupo(f).getAttribute('role')).toBe('radiogroup');
      expect(grupo(f).querySelector('legend')?.textContent).toBe('¿Qué va a hacer?');
      expect(radios(f).map((r) => r.name)).toEqual(['rol', 'rol', 'rol']);
      expect(tarjetas.map((t) => t.querySelector('b')?.textContent)).toEqual(['Personal administrativo', 'Agente', 'Administrador']);
      expect(tarjetas[1].querySelector('small')?.textContent).toBe('Resuelve los reclamos que le asignan, desde el celular.');
      expect(tarjetas.map((t) => t.querySelector('.icono-rol .material-symbols-outlined')?.textContent)).toEqual(['assignment_ind', 'construction', 'admin_panel_settings']);
      expect(tarjetas.every((t) => t.querySelector('.tilde') !== null)).toBe(true);
    });

    it('unSoloRadioEsElegibleYElegirUnaTarjetaDesmarcaLasDemas', () => {
      const f = crear();
      elegirRol(f, 'AGENTE');
      expect(radios(f).map((r) => r.checked)).toEqual([false, true, false]);

      elegirRol(f, 'ADMIN_COMUNA');
      expect(radios(f).map((r) => r.checked)).toEqual([false, false, true]);
      expect(radios(f).every((r) => !r.disabled)).toBe(true);
    });

    it('lasFlechasDelTecladoSonLasDelRadioNativoYNoHaceFaltaNingunManejadorPropio', () => {
      const f = crear();
      const e = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, bubbles: true });
      radios(f)[0].dispatchEvent(e);

      // Si el componente interceptara la tecla la cancelaría: el navegador mueve la elección entre radios del mismo nombre.
      expect(e.defaultPrevented).toBe(false);
      expect(new Set(radios(f).map((r) => r.name)).size).toBe(1);
      expect(radios(f).every((r) => r.tabIndex === 0)).toBe(true);
    });

    it('sinRolElegidoLaColumnaPideElegirUnoYAlElegirMuestraLoQuePuedeHacer', () => {
      const f = crear();
      expect(permisos(f)).toContain('Elegí qué va a hacer para ver sus permisos.');
      expect(el(f).querySelectorAll('.permisos li').length).toBe(0);

      elegirRol(f, 'ADMINISTRATIVO');
      expect(permisos(f)).not.toContain('Elegí qué va a hacer');
      expect(permisos(f)).toContain('Personal administrativo');
      expect(permisos(f)).toContain('Asigna cada reclamo a un agente.');
      expect(permisos(f)).not.toContain('Da de alta usuarios');
    });

    it('losPermisosCambianSegunElRolElegido', () => {
      const f = crear();
      elegirRol(f, 'AGENTE');
      expect(permisos(f)).toContain('Ve solo los reclamos que le asignaron');
      expect(permisos(f)).toContain('Ve cómo llegar al lugar del reclamo.');
      expect(permisos(f)).not.toContain('Asigna cada reclamo');

      elegirRol(f, 'ADMIN_COMUNA');
      expect(permisos(f)).toContain('Da de alta usuarios y cambia el rol de cada uno.');
      expect(permisos(f)).toContain('Activa o desactiva usuarios');
      expect(permisos(f)).not.toContain('Ve solo los reclamos que le asignaron');
    });

    it('laColumnaExplicaLosTresPasosYNombraLaComuna', () => {
      const f = TestBed.createComponent(NuevoUsuario);
      f.componentRef.setInput('slug', 'salsipuedes-cordoba');
      f.componentRef.setInput('comuna', { nombre: 'Villa Demo', provincia: 'Córdoba', departamento: null, slug: 'villa-demo', tieneLogo: false, color: '#1d6aa8' });
      f.detectChanges();
      const pasos = Array.from(el(f).querySelectorAll('.pasos li')).map((li) => li.textContent?.trim());

      expect(pasos.length).toBe(3);
      expect(pasos[0]).toContain('vence a las 72 horas');
      expect(pasos[2]).toBe('Entra a Villa Demo con su correo y su contraseña.');
    });

    it('sinRolElFormularioNoSeEnviaYLaTarjetaMarcaElError', () => {
      const f = crear();
      enviar(f, form(f));

      expect(el(f).querySelector('fieldset .msg-error')?.textContent).toContain('Elegí qué va a hacer.');
      expect(grupo(f).classList.contains('con-error')).toBe(true);
    });
  });

  it('losTextosViejosYaNoEstanEnElFormulario', () => {
    const f = crear();
    const t = form(f).textContent ?? '';
    expect(t).not.toContain('Los vecinos no se dan de alta');
    expect(t).not.toContain('Le mandamos un correo');
    expect(t).not.toContain('Vos no vas a ver ninguna clave');
    expect(texto(f)).not.toContain('Vos no vas a ver ninguna clave');
  });

  it('soloOfreceRolesDelPersonalYNoEnviaSiFaltanDatos', () => {
    const f = crear();
    const roles = Array.from(form(f).querySelectorAll<HTMLInputElement>('input[type="radio"]')).map((r) => r.value);
    expect(roles).toEqual(['ADMINISTRATIVO', 'AGENTE', 'ADMIN_COMUNA']);
    expect(form(f).textContent).toContain('Personal administrativo');
    expect(form(f).textContent).not.toContain('Vecino');

    enviar(f, form(f));
    http.expectNone((r) => r.method === 'POST');
    expect(texto(f)).toContain('Escribí el nombre y apellido.');
    expect(texto(f)).toContain('Escribí el correo.');
    expect(texto(f)).toContain('Elegí qué va a hacer.');
  });

  it('conInvitacionEnviadaMuestraElResultadoYVuelveALaLista', () => {
    const f = crear();
    completar(f);
    enviar(f, form(f));

    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === LISTA_URL);
    expect(pedido.request.body).toEqual({ nombre: 'Bartolomé Fitzgerald', correo: 'bartolome.fitzgerald@salsipuedes.gob.ar', rol: 'AGENTE' });
    pedido.flush({ usuario: nuevo, invitacionEnviada: true }, { status: 201, statusText: 'Created' });
    f.detectChanges();

    expect(el(f).querySelector('[role="status"]')?.textContent).toContain('Invitación enviada a bartolome.fitzgerald@salsipuedes.gob.ar');
    expect(el(f).querySelector('form')).toBeNull();
    expect(enlaceALaLista(f, 'Volver a la lista')?.getAttribute('href')).toBe('/salsipuedes-cordoba/panel/usuarios');
  });

  it('siElCorreoNoSalioLoAvisaPermiteReintentarYVolverALaLista', () => {
    const f = crear();
    completar(f, 'ADMINISTRATIVO');
    enviar(f, form(f));
    http.expectOne((r) => r.method === 'POST' && r.url === LISTA_URL).flush(
      { usuario: { ...nuevo, rol: 'ADMINISTRATIVO' }, invitacionEnviada: false },
      { status: 201, statusText: 'Created' },
    );
    f.detectChanges();

    expect(texto(f)).toContain('Creamos el usuario, pero el correo no salió');
    expect(texto(f)).toContain('bartolome.fitzgerald@salsipuedes.gob.ar');
    expect(enlaceALaLista(f, 'Volver a la lista')).toBeDefined();

    boton(f, 'Reintentar el envío').click();
    http.expectOne('/api/usuarios/7/reenviar-invitacion').flush(null, { status: 204, statusText: 'No Content' });
    f.detectChanges();

    expect(texto(f)).toContain('Invitación enviada a bartolome.fitzgerald@salsipuedes.gob.ar');
  });

  it('siElCorreoNoSalioSePuedeModificarElCorreoYReenviar', () => {
    const f = crear();
    completar(f);
    enviar(f, form(f));
    http.expectOne((r) => r.method === 'POST' && r.url === LISTA_URL).flush(
      { usuario: nuevo, invitacionEnviada: false },
      { status: 201, statusText: 'Created' },
    );
    f.detectChanges();

    boton(f, 'Modificar el correo').click();
    f.detectChanges();
    escribir(f, '#nuevo-correo-corregido', 'bfitzgerald@salsipuedes.gob.ar');
    enviar(f, el(f).querySelector('app-corregir-correo form') as HTMLFormElement);

    const cambio = http.expectOne('/api/usuarios/7');
    expect(cambio.request.body).toEqual({ correo: 'bfitzgerald@salsipuedes.gob.ar' });
    cambio.flush({ ...nuevo, correo: 'bfitzgerald@salsipuedes.gob.ar' });
    http.expectOne('/api/usuarios/7/reenviar-invitacion').flush(null, { status: 204, statusText: 'No Content' });
    f.detectChanges();

    expect(texto(f)).toContain('Invitación enviada a bfitzgerald@salsipuedes.gob.ar');
  });

  it('alModificarConElMismoCorreoElAvisoNombraElBotonDeEstaPantalla', () => {
    const f = crear();
    completar(f);
    enviar(f, form(f));
    http.expectOne((r) => r.method === 'POST' && r.url === LISTA_URL).flush(
      { usuario: nuevo, invitacionEnviada: false },
      { status: 201, statusText: 'Created' },
    );
    f.detectChanges();
    boton(f, 'Modificar el correo').click();
    f.detectChanges();
    enviar(f, el(f).querySelector('app-corregir-correo form') as HTMLFormElement);

    http.expectNone('/api/usuarios/7');
    expect(texto(f)).toContain('Es el mismo correo de antes. Si está bien escrito, usá "Reintentar el envío".');
    expect(texto(f)).not.toContain('usá "Reenviar invitación".');
    // Ese botón existe en esta pantalla: aparece al cancelar la modificación.
    boton(f, 'Cancelar').click();
    f.detectChanges();
    expect(boton(f, 'Reintentar el envío')).toBeDefined();
  });

  it('unCorreoRepetidoSeMuestraEnElFormulario', () => {
    const f = crear();
    completar(f);
    enviar(f, form(f));

    http.expectOne((r) => r.method === 'POST' && r.url === LISTA_URL).flush(
      { detail: 'Ya hay un usuario con ese correo en la comuna.', codigo: 'CONFLICTO' },
      { status: 409, statusText: 'Conflict' },
    );
    f.detectChanges();

    expect(el(f).querySelector('[role="alert"]')?.textContent).toContain('Ya hay un usuario con ese correo en la comuna.');
    expect(el(f).querySelector('form')).not.toBeNull();
  });
});
