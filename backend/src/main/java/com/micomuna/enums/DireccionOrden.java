package com.micomuna.enums;

import java.util.Locale;

// Dirección del orden de la lista del panel: ascendente o descendente (el predeterminado es descendente).
public enum DireccionOrden {
	ASC,
	DESC;

	// Vacío o ausente es DESC; si no, "asc" o "desc" (en minúsculas, como en el contrato). Otro texto es null.
	public static DireccionOrden interpretar(String texto) {
		if (texto == null || texto.isBlank()) {
			return DESC;
		}
		return switch (texto.strip().toLowerCase(Locale.ROOT)) {
			case "asc" -> ASC;
			case "desc" -> DESC;
			default -> null;
		};
	}

	// Fragmento fijo de JPQL.
	public String jpql() {
		return this == ASC ? "asc" : "desc";
	}
}
