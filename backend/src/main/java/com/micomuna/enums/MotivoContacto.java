package com.micomuna.enums;

// Motivo del mensaje del formulario de contacto del inicio. El nombre legible va en el asunto del correo.
public enum MotivoContacto {

	CONSULTA("Consulta"),
	SUGERENCIA("Sugerencia"),
	PROBLEMA("Problema con la app"),
	COMUNA("Quiere sumar su comuna");

	private final String nombre;

	MotivoContacto(String nombre) {
		this.nombre = nombre;
	}

	public String getNombre() {
		return nombre;
	}
}
