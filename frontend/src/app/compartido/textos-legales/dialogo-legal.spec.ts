import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { DialogoLegal, TipoTextoLegal } from './dialogo-legal';

describe('DialogoLegal', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [DialogoLegal], providers: [provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
  });

  function crear(tipo: TipoTextoLegal): ComponentFixture<DialogoLegal> {
    const f = TestBed.createComponent(DialogoLegal);
    f.componentRef.setInput('tipo', tipo);
    f.detectChanges();
    return f;
  }
  const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

  it('muestraLosTerminosConSuTitulo', () => {
    const f = crear('terminos');
    expect(el(f).querySelector('h2')?.textContent).toContain('Términos y condiciones');
    expect(el(f).textContent).toContain('Andrés Ramiro Verón');
    expect(el(f).querySelectorAll('details').length).toBe(0);
  });

  it('muestraLasTrecePreguntasFrecuentes', () => {
    const f = crear('faq');
    expect(el(f).querySelector('h2')?.textContent).toContain('Preguntas frecuentes');
    expect(el(f).querySelectorAll('details').length).toBe(13);
    expect(el(f).querySelector('a[href="mailto:soporte@micomuna.com.ar"]')).not.toBeNull();
  });

  it('laPreguntaDeLosReclamosDiceEnTuInicio', () => {
    const f = crear('faq');
    expect(el(f).textContent).toContain('En tu inicio, después de ingresar');
    expect(el(f).textContent).not.toContain('Mis reclamos');
  });

  it('quienesSomosMuestraLaFotoElNombreYLaMision', () => {
    const f = crear('nosotros');
    expect(el(f).querySelector('h2')?.textContent).toContain('Quiénes somos');
    const foto = el(f).querySelector('img.foto') as HTMLImageElement;
    expect(foto.getAttribute('alt')).toBe('Andrés Ramiro Verón');
    expect(foto.getAttribute('src')).toBe('img/andres.webp');
    expect(el(f).querySelector('.cargo')?.textContent).toContain('Creador de MiComuna');
    const titulos = Array.from(el(f).querySelectorAll('h3')).map((h) => h.textContent);
    expect(titulos).toEqual(['Andrés Ramiro Verón', 'Misión', 'Visión', 'Valores']);
    expect(el(f).querySelectorAll('.valores li').length).toBe(5);
  });

  it('contactoMuestraLaAclaracionYElFormulario', () => {
    const f = crear('contacto');
    expect(el(f).querySelector('h2')?.textContent).toContain('Contacto');
    expect(el(f).querySelector('.aclaracion')?.textContent).toContain('consultas o sugerencias sobre MiComuna');
    expect(el(f).querySelector('form')).not.toBeNull();
  });

  it('elBotonCerrarEmiteCerrar', () => {
    const f = crear('faq');
    let cerrado = 0;
    f.componentInstance.cerrar.subscribe(() => cerrado++);
    (el(f).querySelector('.cerrar') as HTMLButtonElement).click();
    expect(cerrado).toBe(1);
  });

  it('EscapeYElFondoTambienCierran', () => {
    const f = crear('terminos');
    let cerrado = 0;
    f.componentInstance.cerrar.subscribe(() => cerrado++);
    const dialogo = el(f).querySelector('dialog') as HTMLDialogElement;
    dialogo.dispatchEvent(new Event('cancel', { cancelable: true }));
    dialogo.click();
    expect(cerrado).toBe(2);
  });
});
