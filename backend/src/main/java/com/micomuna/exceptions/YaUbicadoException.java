package com.micomuna.exceptions;

// Se quiso ubicar en el mapa un reclamo que ya tiene punto (MC-75). Responde 409 YA_UBICADO.
public class YaUbicadoException extends RuntimeException {

	public YaUbicadoException(String mensaje) {
		super(mensaje);
	}
}
