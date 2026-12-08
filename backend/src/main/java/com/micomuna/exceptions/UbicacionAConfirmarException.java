package com.micomuna.exceptions;

// Se quiso asignar a un agente un reclamo que todavía no tiene punto en el mapa (MC-75). Responde 409 UBICACION_A_CONFIRMAR.
public class UbicacionAConfirmarException extends RuntimeException {

	public UbicacionAConfirmarException(String mensaje) {
		super(mensaje);
	}
}
