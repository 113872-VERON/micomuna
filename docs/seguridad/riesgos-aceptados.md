# Riesgos aceptados

Riesgos conocidos de MiComuna que se dejan así a propósito, con el motivo y qué haría falta para cerrarlos en un
despliegue real. Surgen de las revisiones de seguridad y de análisis funcional (cierre de los sprints 3 y 4).
Actualizado al 08/12/2026.

| Riesgo | Por qué se acepta | Qué haría falta en producción |
|---|---|---|
| **La sesión no se puede cortar antes de que venza.** El token (JWT, 4 horas) se guarda en el navegador y vale hasta que vence. | En cada pedido el backend vuelve a mirar en la base que el usuario y su comuna sigan activos: desactivar a alguien corta su acceso enseguida. No hay `innerHTML` ni código que deshabilite las protecciones de Angular, así que robar el token por XSS es difícil. | Lista de tokens revocados o tokens más cortos con renovación, y una política de seguridad de contenido (CSP) en el servidor que sirva el frontend. |
| **El registro avisa si un correo ya está registrado en la comuna** (409). Permite averiguar si una persona tiene cuenta. | Ayuda al vecino a darse cuenta de que ya tiene cuenta. El ingreso y la recuperación de clave responden igual exista o no la cuenta. | Responder siempre igual y avisar por correo. |
| **Los límites por dirección IP** (formulario de contacto: 3 por hora; intentos de ingreso) **usan la IP de la conexión y viven en memoria.** | Sirven para una sola instancia, que es como corre el proyecto. No se puede falsificar la IP con cabeceras. | Detrás de un proxy, configurar `server.forward-headers-strategy` con proxies de confianza; con varias instancias, mover los límites a un almacenamiento compartido. |
| **El servidor acepta un reclamo sin punto en el mapa si trae una referencia escrita**, aunque el mapa haya funcionado (MC-75). | El servidor no puede saber si el mapa cargó en el celular del vecino. El reclamo queda "Ubicación a confirmar", el personal lo ubica antes de asignarlo y sigue el tope de 10 reclamos por hora. | Nada: es la regla de negocio acordada. |
| **Swagger está activo en el perfil de desarrollo** (el perfil por defecto). | Es la documentación de la API para desarrollar y para la defensa. En el perfil `prod` está apagado. | Correr con `SPRING_PROFILES_ACTIVE=prod` y no exponer el puerto del backend. |
| **Los datos de demo usan una contraseña compartida y pública** (`demo-micomuna-2026`, en `db/demo/`). | Son datos ficticios para la base local. | No correr el script en una base compartida ni en producción; borrar la comuna de demo después de la defensa. |
| **Los topes de gasto de la IA son aproximados.** | Hay topes diarios por comuna y global y la app sigue funcionando si la IA falla (queda sin sugerencia). | El control real del gasto es el límite configurado en la consola del proveedor. |
| **Mapas y direcciones usan servidores públicos** (IGN, OpenStreetMap, Nominatim) de uso moderado. | Sin clave ni costo, suficientes para un pueblo y para la defensa. El backend respeta un pedido por segundo a Nominatim. | Servidor de mapas propio o un plan pago si crece el uso. |
| **El correo de soporte (`soporte@micomuna.com.ar`) es ficticio.** | En desarrollo y en la defensa los correos llegan a Mailpit. | Una casilla real configurada en `MICOMUNA_CONTACTO_DESTINO`. |
| **El derecho a borrar la cuenta se resuelve por contacto**, no hay un botón para eliminarla. | Los términos lo prometen por la Ley 25.326; con pocos usuarios se atiende a mano. | Una función de baja de cuenta. |
