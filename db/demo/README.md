# Datos de demostración: Villa Demo

Script `datos-demo.sql`: deja lista una comuna de ejemplo para hacer la defensa.
Todo es ficticio (nombres, correos y contraseña). Es solo para la base local de desarrollo.

## Qué carga

- **Comuna "Villa Demo"** (slug `villa-demo-cordoba`), ubicada en Villa General Belgrano (Calamuchita, Córdoba), con límite
  geográfico, teléfono, WhatsApp y color. Las coordenadas están sobre calles reales de OpenStreetMap.
- **8 usuarios** (activos, con la invitación ya aceptada).
- **16 reclamos** de los seis tipos, en los cinco estados (5 recibidos, 2 asignados, 2 en reparación, 4 resueltos,
  3 descartados), con fechas de los últimos 28 días, historial de estados, agentes asignados y una foto de ejemplo cada uno
  (más la foto del trabajo en tres de los resueltos).
- **Reclamo sin ubicar (MC-75 y MC-101):** el n.º 16 (bache en un camino de tierra, de Carolina Vega) está RECIBIDO y no tiene
  latitud, longitud ni dirección aproximada: solo una referencia escrita ("Camino de tierra de salida hacia el arroyo...").
  Sirve para mostrar "Ubicación a confirmar" en el detalle (MC-75) y, en el panel, el filtro de ubicación a confirmar y el
  aviso del mapa con el conteo de reclamos abiertos sin ubicar (MC-101). Tiene sugerencia de la IA precargada (Bache, Media)
  y una foto. Cumple la restricción `ck_reclamo_ubicacion` (sin punto, la referencia es obligatoria). La comuna queda con
  `ultimo_numero_reclamo` = 16.
- **Sugerencias de la IA precargadas** (no se llama a la IA real): casi todos con tipo, prioridad y justificación;
  el n.º 12 muestra un tipo corregido por el personal; el n.º 9 tiene la prioridad fijada por el personal;
  el n.º 15 quedó sin sugerencia (IA omitida) y el n.º 1 no tiene (es anterior). El n.º 16 tiene sugerencia hecha.
- **Posible duplicado (MC-26):** los reclamos n.º 13 y n.º 14 (baches en 25 de Mayo, a unos 43 m) están abiertos y sin
  marcar como "no es duplicado": al abrir cualquiera de los dos, el panel avisa del cercano. El n.º 8 es un duplicado
  ya descartado y vinculado al n.º 6.

## Usuarios y contraseña

Contraseña de **todos**: `demo-micomuna-2026` (guardada como hash BCrypt de costo 10, igual que el backend).

| Rol | Nombre | Correo |
|---|---|---|
| ADMIN_COMUNA | Marta Giménez | `marta.gimenez@villademo.test` |
| ADMINISTRATIVO | Julián Ortega | `julian.ortega@villademo.test` |
| AGENTE | Marcos Pereyra | `marcos.pereyra@villademo.test` |
| AGENTE | Silvia Luna | `silvia.luna@villademo.test` |
| VECINO | Lucía Romero | `lucia.romero@villademo.test` |
| VECINO | Diego Acosta | `diego.acosta@villademo.test` |
| VECINO | Carolina Vega | `carolina.vega@villademo.test` |
| VECINO | Facundo Molina | `facundo.molina@villademo.test` |

## Cómo correrlo

Con el contenedor `micomuna-oracle` levantado (`db/docker-compose.yml`). Las credenciales salen de las variables que ya
tiene el contenedor, así no hace falta escribir la contraseña:

```bash
docker cp db/demo/datos-demo.sql micomuna-oracle:/tmp/datos-demo.sql
docker exec -e NLS_LANG=.AL32UTF8 micomuna-oracle bash -c \
  'sqlplus -s "$APP_USER/$APP_USER_PASSWORD@//localhost:1521/FREEPDB1" @/tmp/datos-demo.sql'
```

`NLS_LANG=.AL32UTF8` hace que las tildes se guarden bien. Al final imprime la cantidad de reclamos por estado.

## Se puede repetir

Cada corrida **borra todo lo de Villa Demo** (reclamos, fotos, sugerencias, historial, usuarios y la comuna, siempre por el
slug `villa-demo-cordoba`) y lo vuelve a crear. No toca ninguna otra comuna ni al superadmin. Las fechas son relativas a
"ahora": conviene correrlo justo antes de la demo. Los ids cambian en cada corrida, así que hay que volver a iniciar sesión.

## Fotos

Las fotos se guardan como BLOB en `reclamo_foto` (PNG o JPEG, hasta 3 por reclamo y origen). El script las carga desde SQL
sin archivos externos: son 7 imágenes PNG de 320x240 con el texto "Foto de ejemplo", generadas para esto, y van embebidas en
base64 dentro del script. Si se quieren fotos reales, hay que subirlas desde la app (como vecino, al crear
el reclamo) o cargarlas con una herramienta que lea archivos (por ejemplo SQL Developer o SQLcl); un script SQL puro no
puede leer archivos del disco del contenedor sin crear un `DIRECTORY` de Oracle.
