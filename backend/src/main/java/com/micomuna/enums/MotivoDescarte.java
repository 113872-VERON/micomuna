package com.micomuna.enums;

// Por qué la comuna descartó un reclamo. Los mismos valores que admite la base (ck_reclamo_motivo_descarte en V9).
// El nombre es el texto corto para mostrar (por ejemplo, en las métricas del panel).
public enum MotivoDescarte {
	DUPLICADO("Duplicado"),
	NO_ES_DE_LA_COMUNA("No es de la comuna"),
	NO_SE_PUEDE_ATENDER("No se puede atender"),
	OTRO("Otro motivo");

	private final String nombre;

	MotivoDescarte(String nombre) {
		this.nombre = nombre;
	}

	public String getNombre() {
		return nombre;
	}
}
