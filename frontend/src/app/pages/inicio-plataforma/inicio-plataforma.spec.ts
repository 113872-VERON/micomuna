import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ComunaResumenDto } from '../../auth/modelos';
import { REDES, WHATSAPP_URL, redesConDireccion } from '../../compartido/textos-legales/datos-publicos';
import { InicioPlataforma } from './inicio-plataforma';

const URL = '/api/comunas';

const NOMBRE_50 = 'San Antonio de Arredondo y Villa Santa Cruz del La';
const COMUNAS: ComunaResumenDto[] = [
  { nombre: 'Unquillo', slug: 'unquillo-cordoba', provincia: 'Córdoba', color: 'PIZARRA', tieneLogo: true },
  { nombre: 'Merlo', slug: 'merlo-buenos-aires', provincia: 'Buenos Aires', color: 'CIRUELA', tieneLogo: false },
  { nombre: 'Villa Demo', slug: 'villa-demo-cordoba', provincia: 'Córdoba', color: 'VERDE_AZULADO', tieneLogo: false },
  { nombre: NOMBRE_50, slug: 'villa-prueba-cordoba', provincia: 'Córdoba', color: 'OCRE', tieneLogo: false },
];

describe('InicioPlataforma', () => {
  let http: HttpTestingController;
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InicioPlataforma],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  function crear(respuesta: ComunaResumenDto[] | 'error' = COMUNAS): ComponentFixture<InicioPlataforma> {
    const f = TestBed.createComponent(InicioPlataforma);
    f.detectChanges();
    const pedido = http.expectOne(URL);
    if (respuesta === 'error') {
      pedido.flush({ detail: 'caído' }, { status: 500, statusText: 'Error' });
    } else {
      pedido.flush(respuesta);
    }
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
  const select = (f: ComponentFixture<unknown>, id: string) => el(f).querySelector(`#${id}`) as HTMLSelectElement;
  const opciones = (s: HTMLSelectElement) => Array.from(s.options).map((o) => o.textContent?.trim());
  function elegir(f: ComponentFixture<unknown>, id: string, valor: string) {
    const s = select(f, id);
    s.value = valor;
    s.dispatchEvent(new Event('change'));
    f.detectChanges();
  }
  const ingresar = (f: ComponentFixture<unknown>) => {
    (el(f).querySelector('.ingresar') as HTMLButtonElement).click();
    f.detectChanges();
  };
  const raiz = (f: ComponentFixture<unknown>) => el(f).querySelector('.pagina') as HTMLElement;

  it('cargaLasComunasYOfreceSoloLasProvinciasQueTienen', () => {
    const f = crear();
    expect(opciones(select(f, 'provincia'))).toEqual(['Todas', 'Buenos Aires', 'Córdoba']);
    expect(opciones(select(f, 'comuna'))).toEqual([
      'Elegí tu comuna',
      'Unquillo (Córdoba)',
      'Merlo (Buenos Aires)',
      'Villa Demo (Córdoba)',
      `${NOMBRE_50} (Córdoba)`,
    ]);
    expect(el(f).textContent).toContain('Buscá tu comuna e ingresá con tu correo.');
  });

  it('muestraLasProvinciasConSuNombreLegibleAunqueLleguenComoClave', () => {
    const f = crear([{ ...COMUNAS[0], provincia: 'CORDOBA' }, { ...COMUNAS[1], provincia: 'CABA' }]);
    expect(opciones(select(f, 'provincia'))).toEqual(['Todas', 'Ciudad Autónoma de Buenos Aires', 'Córdoba']);
  });

  it('elegirProvinciaFiltraLasComunas', () => {
    const f = crear();
    elegir(f, 'provincia', 'Buenos Aires');
    expect(opciones(select(f, 'comuna'))).toEqual(['Elegí tu comuna', 'Merlo']);

    elegir(f, 'provincia', '');
    expect(select(f, 'comuna').options.length).toBe(5);
  });

  it('cambiarDeProvinciaDescartaLaComunaQueYaNoEstaYSacaElColor', () => {
    const f = crear();
    elegir(f, 'comuna', 'merlo-buenos-aires');
    expect(raiz(f).style.getPropertyValue('--acento')).toBe('#6B2D7B');

    elegir(f, 'provincia', 'Córdoba');
    expect(select(f, 'comuna').value).toBe('');
    expect(raiz(f).style.getPropertyValue('--acento')).toBe('');
  });

  it('elColorDeLaComunaElegidaSoloSeAplicaEnLaPagina', () => {
    const f = crear();
    elegir(f, 'comuna', 'villa-demo-cordoba');
    expect(raiz(f).style.getPropertyValue('--acento')).toBe('#0B6E6E');
    // Nada en la raíz del documento: al salir de la página no queda ningún tema puesto.
    expect(document.documentElement.style.getPropertyValue('--p')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--acento')).toBe('');
  });

  it('ingresarSinComunaAvisaYNoNavega', () => {
    const f = crear();
    ingresar(f);
    expect(el(f).querySelector('#aviso')?.textContent).toContain('Elegí tu comuna para seguir');
    expect(el(f).querySelector('#aviso')?.getAttribute('role')).toBe('alert');
    expect(navegar).not.toHaveBeenCalled();

    elegir(f, 'comuna', 'merlo-buenos-aires');
    expect(el(f).querySelector('#aviso')).toBeNull();
  });

  it('ingresarLlevaALaPantallaDeIngresoDeLaComuna', () => {
    const f = crear();
    elegir(f, 'comuna', 'unquillo-cordoba');
    ingresar(f);
    expect(navegar).toHaveBeenCalledWith(['/', 'unquillo-cordoba']);
  });

  it('cadaTarjetaDeLaCintaLlevaASuComuna', () => {
    const f = crear();
    const enlaces = Array.from(el(f).querySelectorAll('a.comuna')).filter((a) => a.getAttribute('aria-hidden') !== 'true');
    expect(enlaces.map((a) => a.getAttribute('href'))).toEqual([
      '/unquillo-cordoba',
      '/merlo-buenos-aires',
      '/villa-demo-cordoba',
      '/villa-prueba-cordoba',
    ]);
  });

  it('laCintaMuestraLogoOInicialYElNombreCompletoEnElTitle', () => {
    const f = crear();
    const tarjetas = Array.from(el(f).querySelectorAll('a.comuna'));
    // Con logo: imagen del endpoint del logo. Sin logo: la inicial en el color de la comuna.
    expect(tarjetas[0].querySelector('img')?.getAttribute('src')).toBe('/api/comunas/unquillo-cordoba/logo');
    expect(tarjetas[0].querySelector('.inicial')).toBeNull();
    const merlo = tarjetas[1].querySelector('.inicial') as HTMLElement;
    expect(merlo.textContent?.trim()).toBe('M');
    expect(merlo.style.background).not.toBe('');
    expect(tarjetas[3].getAttribute('title')).toBe(NOMBRE_50);
    expect(tarjetas[3].querySelector('strong')?.textContent).toBe(NOMBRE_50);
  });

  it('siElLogoFallaMuestraLaInicial', () => {
    const f = crear();
    (el(f).querySelector('a.comuna img') as HTMLImageElement).dispatchEvent(new Event('error'));
    f.detectChanges();
    expect(el(f).querySelector('a.comuna .inicial')?.textContent?.trim()).toBe('U');
  });

  it('laCopiaDeLaCintaEstaOcultaParaLosLectoresDePantalla', () => {
    const f = crear();
    const copias = el(f).querySelectorAll('a.comuna[aria-hidden="true"]');
    expect(copias.length).toBe(4);
    expect(Array.from(copias).every((a) => a.getAttribute('tabindex') === '-1')).toBe(true);
  });

  it('elBotonPausarDetieneYReanudaLaCinta', () => {
    const f = crear();
    const boton = el(f).querySelector('.pausa') as HTMLButtonElement;
    const cinta = el(f).querySelector('.cinta') as HTMLElement;
    expect(boton.textContent?.trim()).toBe('Pausar');
    expect(boton.getAttribute('aria-pressed')).toBe('false');

    boton.click();
    f.detectChanges();
    expect(cinta.classList.contains('pausada')).toBe(true);
    expect(boton.textContent?.trim()).toBe('Reanudar');
    expect(boton.getAttribute('aria-pressed')).toBe('true');

    boton.click();
    f.detectChanges();
    expect(cinta.classList.contains('pausada')).toBe(false);
  });

  it('conPocasComunasLaCintaQuedaQuietaSinCopiaNiBotonDePausa', () => {
    const f = crear(COMUNAS.slice(0, 2));
    expect(el(f).querySelectorAll('a.comuna').length).toBe(2);
    expect(el(f).querySelector('.pausa')).toBeNull();
    expect(el(f).querySelector('.cinta')?.classList.contains('quieta')).toBe(true);
  });

  it('sinComunasAvisaEnLugarDelSelector', () => {
    const f = crear([]);
    expect(el(f).textContent).toContain('Todavía no hay comunas');
    expect(select(f, 'comuna')).toBeNull();
    expect(el(f).querySelector('.ingresar')).toBeNull();
    expect(el(f).querySelector('.cinta')).toBeNull();
  });

  it('siLaApiFallaMuestraUnMensajeYPermiteReintentar', () => {
    const f = crear('error');
    expect(el(f).querySelector('.elegir [role="alert"]')?.textContent).toContain('No pudimos cargar las comunas');
    expect(select(f, 'comuna')).toBeNull();

    (el(f).querySelector('.reintentar') as HTMLButtonElement).click();
    f.detectChanges();
    http.expectOne(URL).flush(COMUNAS);
    f.detectChanges();
    expect(select(f, 'comuna')).not.toBeNull();
  });

  it('elPieAbreLasPreguntasFrecuentesYLosTerminos', () => {
    const f = crear();
    const enlaces = Array.from(el(f).querySelectorAll('footer nav .enlace')) as HTMLButtonElement[];
    expect(enlaces.map((b) => b.textContent?.trim())).toEqual([
      'Quiénes somos',
      'Contacto',
      'Preguntas frecuentes',
      'Términos y condiciones',
    ]);
    const [, , faq, terminos] = enlaces;
    faq.click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-legal h2')?.textContent).toContain('Preguntas frecuentes');
    (el(f).querySelector('app-dialogo-legal .cerrar') as HTMLButtonElement).click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-legal')).toBeNull();

    terminos.click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-legal h2')?.textContent).toContain('Términos y condiciones');
  });

  it('elPieAbreQuienesSomosYContacto', () => {
    const f = crear();
    const [nosotros, contacto] = Array.from(el(f).querySelectorAll('footer nav .enlace')) as HTMLButtonElement[];
    nosotros.click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-legal h2')?.textContent).toContain('Quiénes somos');
    (el(f).querySelector('app-dialogo-legal .cerrar') as HTMLButtonElement).click();
    f.detectChanges();

    contacto.click();
    f.detectChanges();
    expect(el(f).querySelector('app-dialogo-legal h2')?.textContent).toContain('Contacto');
    expect(el(f).querySelector('app-dialogo-legal form')).not.toBeNull();
  });

  it('elBotonFlotanteYElIconoDelPieAbrenWhatsAppConElEnlaceExacto', () => {
    const f = crear();
    const flotante = el(f).querySelector('a.whatsapp') as HTMLAnchorElement;
    const delPie = el(f).querySelector('footer a.red-whatsapp') as HTMLAnchorElement;
    for (const a of [flotante, delPie]) {
      expect(a.getAttribute('href')).toBe(WHATSAPP_URL);
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener');
      expect(a.getAttribute('aria-label')).toContain('WhatsApp');
      expect(a.textContent?.trim()).toBe('');
    }
    expect(WHATSAPP_URL).toBe(
      'https://wa.me/5493543636053?text=Hola%2C%20quiero%20informaci%C3%B3n%20sobre%20MiComuna%20para%20mi%20comuna.',
    );
  });

  it('lasRedesSinDireccionNoSeMuestran', () => {
    const f = crear();
    // Hoy ninguna red tiene dirección: solo queda el ícono de WhatsApp en el pie.
    expect(REDES.map((r) => r.id)).toEqual(['instagram', 'facebook', 'linkedin']);
    expect(el(f).querySelectorAll('footer .redes li').length).toBe(1);
    expect(el(f).querySelector('footer .redes a[aria-label^="Instagram"]')).toBeNull();
  });

  it('redesConDireccionDejaSoloLasQueTienenURL', () => {
    const con = redesConDireccion([
      { id: 'instagram', nombre: 'Instagram', url: 'https://instagram.com/micomuna' },
      { id: 'facebook', nombre: 'Facebook', url: '' },
      { id: 'linkedin', nombre: 'LinkedIn', url: '   ' },
    ]);
    expect(con.map((r) => r.id)).toEqual(['instagram']);
  });

  it('elPasoTresDiceEnTuInicio', () => {
    const f = crear();
    const texto = el(f).querySelector('.pasos li:nth-child(3)')?.textContent;
    expect(texto).toContain('En tu inicio');
    expect(el(f).textContent).not.toContain('Mis reclamos');
  });

  it('muestraComoFuncionaEnTresPasos', () => {
    const f = crear();
    const pasos = Array.from(el(f).querySelectorAll('.pasos li strong')).map((s) => s.textContent);
    expect(pasos).toEqual(['Reportás el problema', 'La comuna lo recibe', 'Sabés en qué está']);
  });
});
