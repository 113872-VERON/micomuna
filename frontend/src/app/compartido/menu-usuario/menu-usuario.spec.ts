import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../auth/auth.service';
import { MenuUsuario } from './menu-usuario';

describe('MenuUsuario', () => {
  let fixture: ComponentFixture<MenuUsuario>;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({ imports: [MenuUsuario], providers: [provideRouter([])] }).compileComponents();
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    TestBed.inject(AuthService).guardarSesion({
      token: 'tk',
      usuario: { id: 1, nombre: 'Sergio Vera', correo: 'sergio@correo.com', rol: 'ADMIN_COMUNA', comunaSlug: 'salsipuedes-cordoba' },
    });
    fixture = TestBed.createComponent(MenuUsuario);
    fixture.componentRef.setInput('zona', ['/', 'salsipuedes-cordoba', 'panel']);
    fixture.componentRef.setInput('alSalir', '/salsipuedes-cordoba/login');
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  const raiz = () => fixture.nativeElement as HTMLElement;
  const disparador = () => raiz().querySelector('button.disparador') as HTMLButtonElement;
  const items = () => Array.from(raiz().querySelectorAll<HTMLElement>('[role="menuitem"]'));
  const tecla = (key: string) => {
    (document.activeElement ?? raiz()).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    fixture.detectChanges();
  };

  async function abrir(): Promise<void> {
    disparador().click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(items().length).toBe(3));
  }

  it('muestraElAvatarElNombreYElRolEnElBoton', () => {
    const texto = disparador().textContent ?? '';
    expect(texto).toContain('S');
    expect(texto).toContain('Sergio Vera');
    expect(texto).toContain('Administrador');
    expect(disparador().getAttribute('aria-haspopup')).toBe('menu');
    expect(disparador().getAttribute('aria-expanded')).toBe('false');
  });

  it('alTocarloAbreUnDesplegableConEncabezadoMisDatosCambiarContrasenaYSalir', async () => {
    await abrir();

    expect(disparador().getAttribute('aria-expanded')).toBe('true');
    const panel = raiz().querySelector('.desplegable') as HTMLElement;
    expect(panel.getAttribute('role')).toBe('menu');
    expect(panel.querySelector('.cabecera')?.textContent).toContain('Sergio Vera');
    expect(panel.querySelector('.cabecera')?.textContent).toContain('Administrador');
    expect(items().map((i) => i.querySelector('.texto')?.textContent?.trim())).toEqual(['Mis datos', 'Cambiar contraseña', 'Salir']);
    expect(items().map((i) => i.querySelector('.material-symbols-outlined')?.textContent?.trim())).toEqual(['person', 'lock', 'logout']);
  });

  it('salirVaSeparadoAlFinalConTonoDeAdvertencia', async () => {
    await abrir();

    const salir = items()[2];
    expect(salir.classList.contains('salir')).toBe(true);
    expect(salir.closest('.pie')).not.toBeNull();
    expect(items()[0].closest('.pie')).toBeNull();
  });

  it('losEnlacesLlevanALasPantallasDeLaZona', async () => {
    await abrir();

    expect(items().map((i) => i.getAttribute('href'))).toEqual(['/salsipuedes-cordoba/panel/mi-cuenta', '/salsipuedes-cordoba/panel/cambiar-clave', null]);
  });

  it('alAbrirElFocoVaALaPrimeraOpcionYLasFlechasLoMueven', async () => {
    await abrir();
    await vi.waitFor(() => expect(document.activeElement).toBe(items()[0]));

    tecla('ArrowDown');
    expect(document.activeElement).toBe(items()[1]);
    tecla('End');
    expect(document.activeElement).toBe(items()[2]);
    tecla('ArrowDown');
    expect(document.activeElement).toBe(items()[0]);
    tecla('ArrowUp');
    expect(document.activeElement).toBe(items()[2]);
  });

  it('seCierraConEscapeYElFocoVuelveAlBoton', async () => {
    await abrir();

    tecla('Escape');
    await vi.waitFor(() => expect(items().length).toBe(0));

    expect(disparador().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(disparador());
  });

  it('unClicAfueraLoCierra', async () => {
    await abrir();

    document.body.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(items().length).toBe(0));
    expect(disparador().getAttribute('aria-expanded')).toBe('false');
  });

  it('salirCierraLaSesionYVaAlLogin', async () => {
    await abrir();

    items().find((i) => i.textContent?.includes('Salir'))!.click();

    expect(TestBed.inject(AuthService).estaAutenticado()).toBe(false);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/salsipuedes-cordoba/login');
  });

  it('siCambiaElNombreDeLaSesionElBotonLoMuestraAlInstante', () => {
    const auth = TestBed.inject(AuthService);
    auth.actualizarUsuario({ ...auth.usuario()!, nombre: 'Álvaro Vera' });
    fixture.detectChanges();

    expect(disparador().textContent).toContain('Álvaro Vera');
    expect(disparador().textContent).toContain('Á');
  });
});
