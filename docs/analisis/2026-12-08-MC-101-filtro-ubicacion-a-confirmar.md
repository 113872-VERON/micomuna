# MC-101: encontrar los reclamos con ubicación a confirmar

Historia: "Como personal administrativo quiero encontrar rápido los reclamos con ubicación a confirmar para ubicarlos y
poder asignarlos". Ticket: https://113872-micomuna.atlassian.net/browse/MC-101 (épica MC-3, Sprint 4). Sigue a MC-75.

## Criterios de aceptación (Jira)

1. La lista del panel tiene un filtro "Ubicación a confirmar" que muestra solo los reclamos sin punto, y se combina con
   los otros filtros.
2. La vista de mapa del panel avisa cuántos reclamos sin ubicar no aparecen en el mapa (con los filtros actuales), con
   un enlace que abre la lista filtrada.
3. El filtro respeta el aislamiento entre comunas y la paginación existente.

## Decisiones (contrato que implementan backend y frontend)

- **Parámetro nuevo** `ubicacionAConfirmar` (query, boolean, opcional; por defecto `false`), definido una vez en
  `components/parameters` como `FiltroUbicacionAConfirmar`. Con `true` devuelve solo los reclamos sin punto
  (`latitud IS NULL`). Con `false` o ausente no filtra (no existe "solo con punto").
  - Se aplica en `GET /api/panel/reclamos` (lista), combinado con estado, tipo, agente, búsqueda, orden y paginación.
  - Se aplica también en `GET /api/panel/reclamos/resumen`, para que las cantidades por estado del desplegable
    coincidan con la lista filtrada. Los "sin asignar" del resumen siguen sin filtros, como hoy.
  - Comuna siempre del token (`ComunaActual`).
- **Mapa** (`GET /api/panel/reclamos/mapa`): no cambia qué puntos devuelve. `MapaReclamosDto` suma `sinUbicar`
  (integer, obligatorio): cuántos reclamos cumplen los mismos filtros de la lista (estado, tipo, agente, búsqueda)
  pero no tienen punto, así que no aparecen en el mapa.
- **Frontend, lista**: control "Ubicación a confirmar" junto a los otros filtros (casilla o chip), que se guarda en la
  URL como los demás filtros y vuelve a la página 1 al cambiar. Mensaje de lista vacía con ese filtro: "No hay
  reclamos con la ubicación a confirmar con estos filtros."
- **Frontend, mapa**: si `sinUbicar > 0`, aviso "N reclamos sin ubicar no aparecen en el mapa" (singular "1 reclamo
  sin ubicar no aparece en el mapa") con el enlace "Ver en la lista", que abre la lista con los mismos filtros más
  `ubicacionAConfirmar`. Si es 0, no se muestra nada.

## Ajustes de la revisión (aprobados por el alumno el 08/12/2026)

- `sinUbicar` cuenta solo los reclamos **abiertos** (recibido, asignado o en reparación) sin punto que cumplan los filtros: los resueltos o descartados ya no se pueden ubicar. El filtro de la lista sigue mostrando todos los reclamos sin punto.
- No existe una vista de solo mapa (las vistas son "Solo lista" y "Lista y mapa"). En "Lista y mapa", con la casilla "Ubicación a confirmar" tildada, el mapa no muestra pines y en su lugar dice "Estos reclamos todavía no tienen ubicación: abrí uno de la lista para ubicarlo en el mapa."

## Fuera de esta historia

- Avisos o correos al personal cuando entra un reclamo sin ubicar.
- Contador en el menú del panel.
