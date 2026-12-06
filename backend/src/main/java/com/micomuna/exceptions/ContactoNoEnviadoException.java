package com.micomuna.exceptions;

// El correo del formulario de contacto no salió. Responde 503 (CORREO_NO_ENVIADO) y la persona puede reintentar.
public class ContactoNoEnviadoException extends CorreoNoEnviadoException {

	public ContactoNoEnviadoException(String mensaje) {
		super(mensaje);
	}
}
