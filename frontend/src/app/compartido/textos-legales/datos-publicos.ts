// Único lugar con los datos de contacto públicos de MiComuna (WhatsApp y redes). Lo usan el pie del inicio y los
// diálogos. Para sumar una red, cargá su dirección en `url`: las que quedan vacías no se muestran.
export const WHATSAPP_URL =
  'https://wa.me/5493543636053?text=Hola%2C%20quiero%20informaci%C3%B3n%20sobre%20MiComuna%20para%20mi%20comuna.';

export interface RedSocial {
  readonly id: 'instagram' | 'facebook' | 'linkedin';
  readonly nombre: string;
  readonly url: string;
}

export const REDES: readonly RedSocial[] = [
  { id: 'instagram', nombre: 'Instagram', url: '' },
  { id: 'facebook', nombre: 'Facebook', url: '' },
  { id: 'linkedin', nombre: 'LinkedIn', url: '' },
];

export function redesConDireccion(redes: readonly RedSocial[]): RedSocial[] {
  return redes.filter((r) => r.url.trim() !== '');
}
