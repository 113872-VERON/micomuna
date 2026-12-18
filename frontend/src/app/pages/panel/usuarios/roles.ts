import { RolDeComuna } from '../../../auth/modelos';

// Qué hace cada rol, en palabras del vecino. Se muestra al elegir el rol de alguien.
export const DESCRIPCIONES_ROL: Record<RolDeComuna, string> = {
  VECINO: 'Reporta problemas y sigue sus reclamos.',
  ADMINISTRATIVO: 'Ve todos los reclamos y los asigna a los agentes.',
  AGENTE: 'Resuelve los reclamos que le asignan, desde el celular.',
  ADMIN_COMUNA: 'Hace lo mismo que el personal administrativo y además maneja los usuarios de la comuna.',
};

// Qué puede hacer cada rol del personal en la aplicación (sale de las pantallas y los guards de las rutas: /panel, /panel/usuarios y /agente).
// Se muestra al dar de alta a alguien, para que sepa qué le está dando.
export const PERMISOS_ROL: Partial<Record<RolDeComuna, readonly string[]>> = {
  ADMINISTRATIVO: [
    'Ve todos los reclamos de la comuna, en lista y en mapa.',
    'Les cambia el estado, define su prioridad y descarta los que no corresponden.',
    'Asigna cada reclamo a un agente.',
    'Mira las métricas de la comuna.',
  ],
  AGENTE: [
    'Ve solo los reclamos que le asignaron, desde el celular.',
    'Empieza a trabajar en un reclamo y lo marca como resuelto, con una nota y una foto del trabajo.',
    'Ve cómo llegar al lugar del reclamo.',
  ],
  ADMIN_COMUNA: [
    'Hace todo lo del personal administrativo: reclamos, asignaciones y métricas.',
    'Da de alta usuarios y cambia el rol de cada uno.',
    'Activa o desactiva usuarios, y reenvía invitaciones.',
  ],
};
