# MC-100: página de inicio de la plataforma

Historia: "Como vecino quiero una página de inicio donde elegir mi comuna para ingresar".
Ticket: https://113872-micomuna.atlassian.net/browse/MC-100 (Sprint 4).

## Criterios de aceptación (Jira)

1. En `/` se ve el inicio con los filtros Provincia y Comuna, el botón Ingresar (lleva a la pantalla de ingreso de
   esa comuna) y el texto "Buscá tu comuna e ingresá con tu correo". Sin comuna elegida avisa "Elegí tu comuna para
   seguir".
2. Aparecen solo las comunas activas, y el filtro muestra solo las provincias que tienen alguna. Se sirven desde un
   endpoint público nuevo (sin sesión).
3. Una cinta muestra las comunas con su logo (o la inicial en su color si no tienen), todos del mismo tamaño. Se
   puede pausar, respeta "reducir animaciones" y al tocar una comuna se entra a ella.
4. Sección "Cómo funciona" en tres pasos.
5. El pie tiene "Preguntas frecuentes" y "Términos y condiciones", que abren su texto.
6. Para crear una cuenta de vecino hay que tildar "Acepto los términos y condiciones" (el enlace abre el mismo
   texto). Sin tildarla no se puede crear la cuenta, el backend también lo rechaza, y se guarda la fecha de
   aceptación.
7. El nombre de una comuna admite hasta 50 caracteres en el alta y la edición, y se ve completo en la cinta.
8. En una pantalla de compu la página entra entera, sin scroll.

## Diseño aprobado

Boceto aprobado por el alumno el 06/12/2026 (archivo local `docs/superpowers/maquetas/inicio-plataforma.html`, que
no se sube al repositorio). Incluye los textos finales de las preguntas frecuentes y de los términos y condiciones.

- Franja de color arriba con el título "Reportá los problemas de tu barrio", una bajada y la tarjeta "¿En qué
  comuna vivís?" (Provincia, Comuna, Ingresar). La franja, el botón y los números de los pasos toman el color de la
  comuna elegida (los siete colores de `TemaComunaService`).
- Dibujo de manzanas con la plaza al centro (solo en pantallas anchas).
- "Cómo funciona": Reportás el problema / La comuna lo recibe / Sabés en qué está.
- Cinta "Comunas que usan MiComuna" con botón Pausar/Reanudar; nombres de hasta tres renglones con "…" y el nombre
  completo en el `title`.
- Pie oscuro con "Preguntas frecuentes" (13 preguntas desplegables) y "Términos y condiciones" (responsable:
  Andrés Ramiro Verón; contacto: soporte@micomuna.com.ar).
- En compu entra sin scroll (se compacta en pantallas de poca altura); en el celular se baja.

## Decisiones

- **Endpoint público** `GET /api/comunas`: lista de comunas **activas** ordenadas por nombre, con `nombre`, `slug`,
  `provincia`, `color` y si tiene logo. Sin sesión y sin datos de contacto ni límites. El logo sale del endpoint que
  ya existe (`GET /api/comunas/{slug}/logo`). No rompe el aislamiento: solo publica lo que ya se ve en la pantalla de
  ingreso de cada comuna.
- **Ruta `/`**: muestra el inicio (hoy no hay nada en la raíz). Ingresar lleva a `/{slug}` (pantalla de ingreso).
- **Aceptar los términos** (criterio 6): el registro de vecino suma el campo `aceptaTerminos`, obligatorio y en
  `true`; si falta o es `false`, 400. Se guarda `terminos_aceptados_en` en el usuario (columna nueva, nula para los
  usuarios que ya existen y para el personal, que se crea por invitación y no pasa por el registro).
- **Nombre de la comuna** (criterio 7): el límite baja de 100 a 50 en el alta y la edición (backend, frontend y
  contrato). La columna de la base queda en 100: la validación frena antes y achicarla no suma nada. Hoy el nombre
  más largo tiene 18 caracteres.
- **Textos de términos y preguntas frecuentes**: un solo componente del frontend que usan el inicio y el registro,
  para no tener dos copias del texto.
- **Tipografía**: se usa la de la app (Roboto) en lugar de la del boceto, para que el inicio y las pantallas de la
  comuna se vean iguales.

## Fuera de esta historia

- Que el personal municipal acepte los términos al activar su cuenta por invitación.
- Guardar la versión de los términos aceptada.
- Recordar la última comuna elegida.

## Agregados aprobados por el alumno el 06/12/2026 (dentro de MC-100)

9. El contenido usa más ancho en pantallas grandes (hasta 1360 px).
10. El pie suma "Quiénes somos" (foto, nombre y presentación del alumno, más misión, visión y valores) y "Contacto".
11. **Formulario de contacto**: nombre, correo, motivo (consulta, sugerencia, problema con la app, sumar mi comuna) y
    mensaje (hasta 1000). Endpoint público `POST /api/contacto` que manda un correo a la casilla de soporte
    (configurable; en desarrollo llega a Mailpit) con el correo del remitente como respuesta. Contra el spam: 3
    mensajes por hora por IP (429 `DEMASIADOS_MENSAJES`) y un campo trampa oculto. Si el correo no sale, 503
    `CORREO_NO_ENVIADO`. No se guarda en la base.
12. **WhatsApp**: botón fijo (solo el ícono) y un ícono en el pie que abren un chat con el 3543 636053 y el mensaje
    "Hola, quiero información sobre MiComuna para mi comuna." ya escrito.
13. **Redes sociales**: íconos en el pie; se muestran solo las que tengan dirección cargada.

## Correcciones de la revisión (06/12/2026)

- Un token vencido o inválido en una ruta pública no corta el pedido: se atiende como anónimo (antes respondía 401 y
  el frontend mandaba al ingreso de la comuna, así que el inicio no se veía). Las rutas protegidas siguen en 401.
- La casilla de los términos tiene el nombre accesible completo ("Acepto los términos y condiciones").
- "En Mis reclamos…" pasa a "En tu inicio…" (la pantalla "Mis reclamos" es del agente).
