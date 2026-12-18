# Colección de Postman de MiComuna

Colección para probar la API a mano o desde la línea de comandos. La fuente de verdad del contrato es `docs/api/openapi.yaml`; esta colección es una forma práctica de ejercitarlo.

| Archivo | Para qué sirve |
|---|---|
| `MiComuna.postman_collection.json` | La colección (formato Postman v2.1): 92 requests en 7 carpetas |
| `MiComuna.local.postman_environment.json` | El entorno "MiComuna local", con los datos a completar (sin claves) |
| `foto-de-prueba.png` | Imagen PNG chica y real que usan las requests con foto (alta de reclamo, resolver, logo) |

## Cómo está organizada

Una carpeta por rol, en este orden. Cada una empieza con el **inicio de sesión** de ese rol: el test guarda el token en una variable de colección (`tokenVecino`, `tokenAgente`, `tokenAdministrativo`, `tokenAdminComuna`, `tokenSuperadmin`) y el resto de la carpeta lo manda como `Bearer`.

| Carpeta | Requests | Qué cubre |
|---|---|---|
| 0. Público | 8 | Salud, comuna por enlace, logo, recuperar y restablecer contraseña, aceptar invitación, lista de comunas activas y formulario de contacto (sin sesión) |
| 1. Vecino | 16 | Login, registro, mis datos, cambiar nombre y contraseña, tipos de reclamo, límite de la comuna, dirección de un punto, alta de reclamos (con foto), mis reclamos, detalle y foto |
| 2. Agente | 9 | Login, mis reclamos, detalle, foto, empezar y resolver (con nota y foto) |
| 3. Personal administrativo | 19 | Lista con filtros y `orden=prioridad`, resumen, mapa, agentes, detalle, asignar, cambiar estado, prioridad, no-es-duplicado, cambiar tipo, descartar (también como duplicado), métricas |
| 4. Administrador de la comuna | 9 | Usuarios del personal (listar, alta, reenviar invitación, cambiar rol, desactivar) y el panel de reclamos |
| 5. Superadmin | 9 | Login por `/api/admin/login`, comunas (listar, crear, cambiar, logo, límite GeoJSON, reenviar invitación) |
| 6. Errores esperados | 22 | 401 sin token, 403 por rol, 404 (inexistente o de otra comuna), 409 (misma prioridad, reclamo cerrado, transición inválida, reclamo sin punto) y 400 de validación (incluido el registro sin aceptar los términos) |

Las requests públicas no llevan token. `POST /api/contacto` manda un correo: en desarrollo llega a Mailpit (http://localhost:8025) y la API limita a **3 mensajes por hora por IP**; si corrés la colección más de 3 veces en una hora responde 429 `DEMASIADOS_MENSAJES` y el test lo tolera.

Cada request tiene una descripción corta (qué hace y quién puede), tests simples (código HTTP y alguna propiedad clave) y ejemplos de respuesta guardados (pestaña "Examples"). Todos los datos de los ejemplos son inventados.

Cosas del contrato que conviene saber:

- **La comuna sale siempre del token**, nunca de la URL: el `slug` solo se usa en el login, el registro y las rutas públicas. Un recurso de otra comuna responde 404, igual que uno inexistente.
- Los **ajustes y el logo de una comuna** son del superadmin (carpeta 5). El administrador de la comuna no tiene endpoints propios para eso en el contrato actual.
- `GET /api/tipos-reclamo` pide sesión de una comuna, por eso está en la carpeta del vecino y no en la pública.

## Cómo importarla

1. En Postman: **Import** y elegí `MiComuna.postman_collection.json` y `MiComuna.local.postman_environment.json`.
2. Arriba a la derecha elegí el entorno **MiComuna local**.
3. Si las requests con foto no encuentran el archivo, elegí `foto-de-prueba.png` de nuevo en el campo `fotos` / `foto` / `archivo` (Postman guarda la ruta según su carpeta de trabajo).

## Qué completar en el entorno

Abrí el entorno y reemplazá cada `completar`. **No subas al repositorio el entorno con datos reales**: usalo solo en tu Postman, o guardá una copia fuera del repo.

| Variable | Qué poner |
|---|---|
| `baseUrl` | Dirección del backend (por defecto `http://localhost:8081`) |
| `slug` | Enlace de la comuna de prueba (por ejemplo `agua-de-oro-cordoba`) |
| `vecinoCorreo` y `vecinoClave` | Un vecino ya registrado en esa comuna |
| `agenteCorreo` y `agenteClave` | Un agente activo que ya aceptó su invitación |
| `administrativoCorreo` y `administrativoClave` | Una persona del personal administrativo activa |
| `adminComunaCorreo` y `adminComunaClave` | El administrador de esa comuna |
| `superadminCorreo` y `superadminClave` | El superadmin de la plataforma (el que se crea con `SUPERADMIN_CORREO` y `SUPERADMIN_CLAVE`) |

Las variables `latitud` y `longitud` (de la colección) son el punto donde se reportan los reclamos de prueba. Si tu comuna de prueba tiene un **límite geográfico** cargado, el punto tiene que caer adentro; si no, el alta responde 400 `FUERA_DE_COMUNA`: cambialas en la pestaña Variables de la colección.

Latitud y longitud son **opcionales si se manda una referencia**: sin punto el reclamo queda con "Ubicación a confirmar" y el personal lo ubica después en el mapa. Hacen falta las dos juntas (una sola es 400 `VALIDACION`) y, sin ninguna, la referencia es obligatoria (400 `UBICACION_REQUERIDA`). Sin punto, el servidor ignora la `direccion` que mande el cliente.

## Orden sugerido

Corré las carpetas **en orden, de la 0 a la 6**. No son independientes: se pasan datos por variables.

1. **Vecino** reporta cuatro reclamos (A, B, C y D). Sus números quedan en `numeroReclamoA` a `numeroReclamoD`. C repite a B (mismo tipo y punto) para probar el aviso de duplicados. Después reporta E **sin punto**, solo con una referencia (su número queda en `numeroSinPunto`).
2. **Agente**: el reclamo A se le asigna (la request "Preparación" la hace el personal administrativo, con su token), lo empieza y lo resuelve.
3. **Personal administrativo**: trabaja con B (asignar, estado, prioridad, no-es-duplicado, tipo), descarta C como duplicado de B y D con un motivo.
4. **Administrador de la comuna**: da de alta a una persona del personal de prueba, le reenvía la invitación, le cambia el rol y la desactiva.
5. **Superadmin**: crea una comuna de prueba (con la hora en el enlace), le cambia datos, logo y límite, y al final la **desactiva** (las comunas no se borran).
6. **Errores esperados**: usa los tokens y reclamos de las anteriores. Incluye el recorrido del reclamo E sin punto, en este orden: alta sin punto ni referencia (400 `UBICACION_REQUERIDA`), asignar E sin punto (409 `UBICACION_A_CONFIRMAR`), **ubicarlo** con el personal administrativo (204) y ubicarlo otra vez (409 `YA_UBICADO`). No cambies ese orden: si E ya está ubicado, la asignación deja de dar 409.

Cada vez que se corre la colección completa se crean 5 reclamos del vecino, 1 usuario del personal y 1 comuna (desactivada al final). El vecino puede crear hasta **10 reclamos por hora**: a la tercera corrida seguida el alta responde 429 `DEMASIADOS_RECLAMOS`.

La request "Cambiar mi contraseña" usa el vecino que se registra en el paso anterior (con un correo nuevo en cada corrida), así nunca cambia la contraseña de los usuarios de la demo.

## Ojo con la IA: cuesta plata

Si el backend tiene la IA activa (`MICOMUNA_IA_PROVEEDOR=claude`), cada **alta de reclamo** (`POST /api/reclamos`) la llama para sugerir tipo y prioridad, y cada análisis **cuesta plata** (la colección crea 5 por corrida, incluido el de sin punto). Para probar sin gastar, levantá el backend con la IA apagada:

```
MICOMUNA_IA_PROVEEDOR=ninguno
ANTHROPIC_API_KEY=
```

Con la IA apagada los reclamos se crean igual, sin sugerencias (`sugerenciaIa.estado` = `NO_DISPONIBLE`). La IA solo sugiere: la decisión es siempre del personal.

Otra request llama a un servicio externo: `GET /api/ubicacion/direccion` pide la dirección a Nominatim (servidor público de OpenStreetMap, de uso moderado). Puede responder 204 o 429; el test lo tolera.

## Correrla con newman (línea de comandos)

Hace falta Node.js. No se instala nada global: `npx` baja newman la primera vez.

```
cd docs
npx newman run postman/MiComuna.postman_collection.json -e postman/MiComuna.local.postman_environment.json --working-dir postman
```

- `--working-dir postman` es para que newman encuentre `foto-de-prueba.png`.
- El entorno del repo trae `completar`: para correrla de verdad, hacé una **copia fuera del repositorio** con tus datos (por ejemplo en una carpeta temporal) y pasala con `-e`. Nunca guardes ahí claves reales dentro del repo.
- Para una sola carpeta: `--folder "1. Vecino"` (recordá que las carpetas dependen de las anteriores).
- Para un informe: `-r cli,json --reporter-json-export resultado.json` (guardalo fuera del repo, o no lo subas).

Newman sale con código distinto de 0 si algún test falla, así que sirve para un chequeo automático.
