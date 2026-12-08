# Pruebas de MiComuna

Historia: [MC-28](https://113872-micomuna.atlassian.net/browse/MC-28), "Como equipo quiero pruebas unitarias y de
integración de las funciones principales".

Resumen al 08/12/2026 (cierre del Sprint 4):

| Parte | Herramientas | Pruebas | Cobertura |
|---|---|---|---|
| Backend | JUnit 5, Mockito, Spring Boot Test, base Oracle real en Docker | 941 en 78 clases | 95,6 % de líneas, 96,1 % de instrucciones (JaCoCo) |
| Frontend | Vitest (el runner por defecto de Angular 22) | 1033 en 73 archivos | 86,7 % de líneas, 83,5 % de ramas (Vitest con V8) |

Todas pasan, y el CI de GitHub (`.github/workflows/ci.yml`) las corre en cada pull request: un PR no se mergea con
pruebas en rojo.

## Cómo se corren

### Backend

Necesita la base de desarrollo levantada (`db/docker-compose.yml`, contenedor `micomuna-oracle`). Las pruebas
**nunca llaman a la IA real**: el `pom.xml` fuerza el proveedor `ninguno` y una clave vacía, aunque `db/.env` tenga
otra cosa.

```bash
cd backend
./mvnw test
```

En Windows, si falla al crear sockets temporales, pasar la carpeta temporal así (no usar `-DargLine`, porque pisa
el agente de JaCoCo y el informe sale vacío):

```bash
./mvnw test -Dmicomuna.test.jvmArgs="-Djdk.net.unixdomain.tmpdir=C:/Windows/Temp"
```

El informe de cobertura queda en `backend/target/site/jacoco/index.html` (también `jacoco.xml` y `jacoco.csv`). Es
solo informativo: el build no falla por cobertura. Se excluyen la clase principal, los DTO, las entidades y los
enums, que son datos sin lógica.

### Frontend

```bash
cd frontend
npx ng test --watch=false     # como en el CI
npm run test:cobertura        # con informe de cobertura
```

El informe queda en `frontend/coverage/frontend/index.html` (git lo ignora). Tampoco tiene umbral.

## Qué tipo de pruebas hay

**Backend**

- **Unitarias con Mockito** (paquete `services`): la lógica de cada servicio aislada de la base. Por ejemplo
  `AuthServiceLoginTests`, `AuthServiceRegistroTests`, `CambioDeEstadoServiceTests`, `AgenteReclamosServiceTests`,
  `MisReclamosServiceTests`, `CambioDeTipoServiceTests`, `AnalisisIaServiceTests`, `CuentaServiceTests`.
- **De integración** (paquete `controllers` y otros): llaman a la API por HTTP contra la base Oracle real, con
  migraciones Flyway. Verifican respuestas, códigos de error, roles y lo que queda guardado. Por ejemplo
  `ReclamoControllerTests`, `PanelReclamosTests`, `AsignarAgenteTests`, `AgenteReclamosTests`,
  `PosiblesDuplicadosTests`, `PrioridadSugeridaTests`, `UbicarReclamoTests`, `UbicacionReclamoTests`, `ContactoControllerTests`, `ListadoDeComunasTests`.
- **De seguridad** (paquete `security`): acceso por rol, aislamiento entre comunas (`AislamientoEntreComunasTests`),
  tokens JWT y que cada endpoint declare quién puede usarlo (`EndpointsDeclaranSuAccesoTests`).
- **De concurrencia**: dos personas cambiando el mismo reclamo a la vez (`*ConcurrenciaTests`), con bloqueo de fila
  en Oracle.
- **De la IA con servidores simulados** (`AsistenteClaudeTests`, `AsistenteOllamaTests`): respuestas válidas,
  inválidas, lentas y con error, sin gastar en el proveedor real.
- **Del contrato** (`OpenApiTests`): lo que publica el backend coincide con `docs/api/openapi.yaml`.

**Frontend**

- Pruebas de componentes y pantallas (formularios, mensajes de error, accesibilidad básica), servicios HTTP con
  respuestas simuladas, guards de rol y rutas.

## Criterios de aceptación de MC-28

| Criterio | Cómo se cumple |
|---|---|
| Pruebas del backend con JUnit 5 y Mockito para login, reclamos y asignación | Login: `AuthServiceLoginTests` (Mockito) y `AuthControllerLoginTests`. Reclamos: `MisReclamosServiceTests`, `CambioDeEstadoServiceTests` (Mockito) y `ReclamoControllerTests`, `MisReclamosTests`, `PanelReclamosTests`. Asignación: `CambioDeEstadoServiceTests`, `AgenteReclamosServiceTests` (Mockito), `AsignarAgenteTests` y `AsignarAgenteConcurrenciaTests`. Ver la cobertura abajo. |
| Pruebas del frontend en los componentes clave | Login, reportar reclamo, vecino, panel, agente y guards, con 90 % o más de líneas (tabla abajo). El criterio original decía Jasmine; el proyecto usa Vitest, que es el que trae Angular 22. |
| Todas las pruebas pasan antes de la presentación | 941 + 1033 en verde (08/12/2026), y el CI las exige en cada PR. |

### Cobertura de las funciones principales (backend)

| Servicio | Qué cubre | Líneas |
|---|---|---|
| `AuthService` | Login, registro y contraseña | 49 de 49 (100 %) |
| `ReclamoService` | Alta de reclamos (con y sin punto en el mapa) | 90 de 92 (97,8 %) |
| `MisReclamosService` | Reclamos del vecino | 30 de 30 (100 %) |
| `PanelReclamosService` | Lista, detalle, filtros y mapa del panel | 85 de 85 (100 %) |
| `CambioDeEstadoService` | Estados y asignación de agente | 145 de 146 (99,3 %) |
| `UbicarReclamoService` | Ubicar en el mapa un reclamo sin punto | 52 de 54 (96,3 %) |
| `ContactoService` | Formulario de contacto | 25 de 25 (100 %) |
| `LimitadorDeLogin` | Tope de intentos fallidos de ingreso | 47 de 50 (94,0 %) |

Por paquete: `controllers` 100 %, `repositories` 100 %, `exceptions` 100 %, `configs` 97,7 %, `security` 96,8 %, `services` 95,2 %, `client` 92,6 %.

### Cobertura de los componentes clave (frontend)

| Componente | Líneas | Ramas |
|---|---|---|
| Inicio de la plataforma | 100 % | 86,7 % |
| Login por comuna | 96,7 % | 85,7 % |
| Registro (con términos) | 100 % | 93,8 % |
| Reportar reclamo (asistente) | 100 % | 100 % |
| Paso "¿Dónde está?" | 96,4 % | 88,5 % |
| Inicio del vecino | 97,8 % | 93,8 % |
| Detalle del reclamo del vecino | 100 % | 93,9 % |
| Panel: lista | 94,0 % | 87,9 % |
| Panel: detalle | 93,2 % | 80,3 % |
| Panel: campanita de avisos | 93,9 % | 92,9 % |
| Mis reclamos del agente | 95,8 % | 78,8 % |
| Detalle del agente | 98,4 % | 88,4 % |
| Formulario de contacto | 100 % | 100 % |

En el informe del frontend algunas plantillas `.html` aparecen con cobertura muy baja aunque su componente `.ts`
está casi al 100 %. Es probable que sea por cómo V8 asocia el código compilado de las plantillas; no se comprobó.

## Lo que no cubren estas pruebas

- La IA real (Claude u Ollama): se prueba con servidores simulados para no gastar. La prueba con Claude real se hizo
  a mano una vez (reclamo 35 de la comuna de prueba).
- El mapa y Nominatim reales: también simulados.
- Pruebas de punta a punta en un navegador o en un teléfono real: se hacen a mano al cerrar cada historia.
- Carga o rendimiento con muchos reclamos.
