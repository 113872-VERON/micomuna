import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ComunaService } from '../../auth/comuna.service';
import { ColorComuna, ComunaResumenDto, PROVINCIAS } from '../../auth/modelos';
import { DialogoLegal, TipoTextoLegal } from '../../compartido/textos-legales/dialogo-legal';
import { LogoMicomuna } from '../../compartido/logo-micomuna/logo-micomuna';
import { REDES, WHATSAPP_URL, redesConDireccion } from '../../compartido/textos-legales/datos-publicos';
import { COLORES_COMUNA } from '../../tema/tema-comuna.service';

type Carga = 'cargando' | 'lista' | 'error';

// Ancho aproximado de una tarjeta de la cinta más su separación: con menos de cuatro comunas no hay nada que
// recorrer (entran todas), así que la cinta queda quieta y sin copia.
const MINIMO_PARA_ANIMAR = 4;

// Página de inicio de la plataforma (ruta `/`, pública): elegir provincia y comuna para ingresar, cómo funciona,
// cinta de comunas, preguntas frecuentes y términos. El color de la comuna elegida se aplica solo acá (variable
// local `--acento` en la raíz de esta página), así que al salir no queda ningún tema puesto.
@Component({
  selector: 'app-inicio-plataforma',
  imports: [RouterLink, DialogoLegal, LogoMicomuna],
  templateUrl: './inicio-plataforma.html',
  styleUrl: './inicio-plataforma.scss',
})
export class InicioPlataforma {
  private readonly comunas = inject(ComunaService);
  private readonly router = inject(Router);

  // Solo las redes con dirección cargada (hoy ninguna); ver `REDES`.
  protected readonly redes = redesConDireccion(REDES);
  protected readonly whatsappUrl = WHATSAPP_URL;
  protected readonly carga = signal<Carga>('cargando');
  protected readonly lista = signal<ComunaResumenDto[]>([]);
  protected readonly provincia = signal('');
  protected readonly slug = signal('');
  protected readonly aviso = signal('');
  protected readonly pausada = signal(false);
  protected readonly dialogo = signal<TipoTextoLegal | null>(null);
  private readonly logosRotos = signal<ReadonlySet<string>>(new Set());

  // Solo las provincias que tienen alguna comuna, en orden alfabético.
  protected readonly provincias = computed(() =>
    [...new Set(this.lista().map((c) => c.provincia))].sort((a, b) => a.localeCompare(b, 'es')),
  );
  protected readonly visibles = computed(() => {
    const p = this.provincia();
    return this.lista().filter((c) => !p || c.provincia === p);
  });
  protected readonly elegida = computed(() => this.lista().find((c) => c.slug === this.slug()) ?? null);
  protected readonly acento = computed(() => {
    const c = this.elegida();
    return c ? (COLORES_COMUNA[c.color as ColorComuna] ?? COLORES_COMUNA.CELESTE) : null;
  });
  protected readonly animada = computed(() => this.lista().length >= MINIMO_PARA_ANIMAR);
  protected readonly duracionCinta = computed(() => `${this.lista().length * 6}s`);

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.carga.set('cargando');
    this.comunas.listar().subscribe({
      next: (comunas) => {
        // Las provincias se muestran con su nombre legible aunque el backend mande la clave (CORDOBA).
        this.lista.set(comunas.map((c) => ({ ...c, provincia: nombreDeProvincia(c.provincia) })));
        this.carga.set('lista');
      },
      error: () => this.carga.set('error'),
    });
  }

  protected elegirProvincia(valor: string): void {
    this.provincia.set(valor);
    // La comuna elegida se descarta si ya no está en la provincia filtrada.
    if (!this.visibles().some((c) => c.slug === this.slug())) {
      this.slug.set('');
    }
    this.aviso.set('');
  }

  protected elegirComuna(valor: string): void {
    this.slug.set(valor);
    this.aviso.set('');
  }

  protected ingresar(selector: HTMLSelectElement): void {
    if (!this.slug()) {
      this.aviso.set('Elegí tu comuna para seguir.');
      selector.focus();
      return;
    }
    this.ir(this.slug());
  }

  protected alternarPausa(): void {
    this.pausada.update((p) => !p);
  }

  protected inicial(c: ComunaResumenDto): string {
    return Array.from(c.nombre.trim())[0]?.toLocaleUpperCase('es') ?? '?';
  }

  protected colorDe(c: ComunaResumenDto): string {
    return COLORES_COMUNA[c.color as ColorComuna] ?? COLORES_COMUNA.CELESTE;
  }

  protected urlLogo(c: ComunaResumenDto): string {
    return `/api/comunas/${encodeURIComponent(c.slug)}/logo`;
  }

  protected conLogo(c: ComunaResumenDto): boolean {
    return c.tieneLogo && !this.logosRotos().has(c.slug);
  }

  protected logoRoto(c: ComunaResumenDto): void {
    this.logosRotos.update((s) => new Set(s).add(c.slug));
  }

  private ir(slug: string): void {
    void this.router.navigate(['/', slug]);
  }
}

function nombreDeProvincia(valor: string): string {
  return PROVINCIAS.find((p) => p.clave === valor)?.nombre ?? valor;
}
