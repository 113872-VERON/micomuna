package com.micomuna.enums;

import java.util.Locale;

// Orden de la lista del panel (MC-27): por número (el más alto primero, el predeterminado), por fecha de creación
// (el más nuevo primero) o por prioridad efectiva.
public enum OrdenPanel {
	NUMERO,
	FECHA,
	PRIORIDAD;

	// Vacío o ausente es NUMERO; si no, "numero", "fecha" o "prioridad" (en minúsculas, como en el contrato). Otro texto es null.
	public static OrdenPanel interpretar(String texto) {
		if (texto == null || texto.isBlank()) {
			return NUMERO;
		}
		return switch (texto.strip().toLowerCase(Locale.ROOT)) {
			case "numero" -> NUMERO;
			case "fecha" -> FECHA;
			case "prioridad" -> PRIORIDAD;
			default -> null;
		};
	}
}
