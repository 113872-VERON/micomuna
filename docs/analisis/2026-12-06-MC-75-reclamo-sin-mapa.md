# MC-75: reportar un problema sin mapa ni ubicación

Historia: "Como vecino quiero reportar un problema aunque no pueda marcarlo en el mapa ni usar mi ubicación".
Ticket: https://113872-micomuna.atlassian.net/browse/MC-75 (épica MC-3, Sprint 4). Enfoque aprobado por el alumno el
06/12/2026.

## Criterios de aceptación (Jira)

1. La pantalla "¿Dónde está?" ofrece escribir la dirección o una referencia (obligatoria) solo cuando no hay mapa ni
   ubicación del celular.
2. El reclamo se guarda sin latitud ni longitud y queda marcado "Ubicación a confirmar".
3. El personal administrativo ve esos reclamos en la bandeja (MC-18) y puede ubicarlos en el mapa antes de asignarlos.
4. Cuando el vecino sí puede marcar el punto, el servidor lo sigue exigiendo y sigue controlando el límite de la comuna.
5. Sigue vigente el tope de 10 reclamos por hora por vecino.
6. Un reclamo con "Ubicación a confirmar" no se puede asignar a un agente hasta que el personal lo ubique en el mapa.

## Lo que ya existe

La tabla `reclamo` (V5) ya permite latitud y longitud nulas si hay referencia escrita (`ck_reclamo_ubicacion`). **No
hace falta migración.** Hoy el backend exige el punto (`UBICACION_REQUERIDA`) y el frontend no ofrece otra salida.

## Decisiones (contrato que implementan backend y frontend)

- **Alta** (`POST /api/reclamos`, `CrearReclamoForm`): `latitud` y `longitud` pasan a ser opcionales, pero van juntas.
  - Con punto: igual que hoy (límite de la comuna, `FUERA_DE_COMUNA`).
  - Sin punto: `referencia` obligatoria (no vacía, hasta 200 caracteres, como hoy). Sin punto y sin referencia: 400
    `UBICACION_REQUERIDA`. Solo una de las dos coordenadas: 400 `VALIDACION`.
  - El servidor no puede saber si el mapa cargó: acepta cualquier reclamo sin punto que traiga referencia. Por eso
    queda marcado para que lo revise el personal (riesgo conocido de la historia).
  - Tope de 10 por hora sin cambios. La IA analiza igual (no recibe la ubicación).
- **"Ubicación a confirmar"** no se guarda: es `latitud IS NULL`. Campo nuevo `ubicacionAConfirmar` (boolean) en
  `ReclamoPanelDto` (lista del panel) y en `ReclamoPanelDetalleDto` (detalle del panel).
- **Ubicar desde el panel**: `PUT /api/panel/reclamos/{numero}/ubicacion`, cuerpo `UbicarReclamoRequest`
  `{ latitud, longitud }` (obligatorios, rangos válidos). Solo `ADMINISTRATIVO` y `ADMIN_COMUNA`. Respuesta 204.
  - Controla el límite de la comuna (400 `FUERA_DE_COMUNA`).
  - Busca la dirección aproximada con el servicio que ya existe (Nominatim por el backend); si falla, queda sin
    dirección y no es error.
  - Agrega una fila al historial con el mismo estado y el texto "Ubicó el reclamo en el mapa", con quién y cuándo,
    sin tocar `actualizado_en` (igual que MC-25/MC-27).
  - 404 `NO_ENCONTRADO` (inexistente u otra comuna), 409 `RECLAMO_CERRADO` (resuelto o descartado), 409 `YA_UBICADO`
    (ya tiene punto), 409 `CONFLICTO` (bloqueo de fila, `FOR UPDATE WAIT 3`).
- **Asignar** (`PUT /api/panel/reclamos/{numero}/agente`): si el reclamo no tiene punto, 409 `UBICACION_A_CONFIRMAR`.
- **Posibles duplicados** (MC-26): un reclamo sin punto no tiene candidatos (ya pasa hoy); el panel muestra "Ubicalo en
  el mapa para buscar reclamos cercanos" en lugar de la lista.

## Frontend

- **Vecino, paso "¿Dónde está?"**: si el mapa no carga (fallan las teselas o Leaflet) **y** la ubicación del celular no
  está disponible (permiso denegado, error o sin soporte), se muestra el aviso "No pudimos mostrar el mapa ni usar tu
  ubicación" y un campo obligatorio "Escribí la dirección o una referencia" (ejemplo: "Frente a la plaza, al lado de la
  panadería"), con el botón para seguir. En la revisión se ve "Ubicación a confirmar" con la referencia. Si el mapa
  vuelve, se puede volver a marcar el punto.
- **Panel**: etiqueta "Ubicación a confirmar" en la lista y en el detalle. En el detalle, una tarjeta con la referencia
  del vecino y un mapa para marcar el punto (mismo mapa y estilo del paso del vecino) con el botón "Guardar ubicación".
  El selector de agente queda deshabilitado con el texto "Ubicá el reclamo en el mapa para poder asignarlo".
- **Vecino, detalle de su reclamo**: si no tiene punto, muestra la referencia y "Ubicación a confirmar por la comuna".

## Fuera de esta historia

- Corregir la ubicación de un reclamo que ya tiene punto.
- Ofrecer la referencia escrita aunque el mapa funcione.
