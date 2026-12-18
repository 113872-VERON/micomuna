package com.micomuna.enums;

import java.util.Locale;

// Columna por la que se ordena la lista del panel (MC-27 y MC-7): número (el predeterminado), tipo, estado, prioridad
// efectiva, agente o fecha de creación. La dirección va aparte (DireccionOrden).
public enum OrdenPanel {
	NUMERO,
	TIPO,
	ESTADO,
	PRIORIDAD,
	AGENTE,
	FECHA;

	// Vacío o ausente es NUMERO; si no, el nombre en minúsculas, como en el contrato. Otro texto es null.
	public static OrdenPanel interpretar(String texto) {
		if (texto == null || texto.isBlank()) {
			return NUMERO;
		}
		return switch (texto.strip().toLowerCase(Locale.ROOT)) {
			case "numero" -> NUMERO;
			case "tipo" -> TIPO;
			case "estado" -> ESTADO;
			case "prioridad" -> PRIORIDAD;
			case "agente" -> AGENTE;
			case "fecha" -> FECHA;
			default -> null;
		};
	}
}
