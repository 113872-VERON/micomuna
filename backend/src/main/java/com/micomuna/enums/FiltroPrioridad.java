package com.micomuna.enums;

import java.util.Locale;

// Valores del filtro de prioridad del panel, sobre la prioridad efectiva. NINGUNA es "sin prioridad".
public enum FiltroPrioridad {
	ALTA,
	MEDIA,
	BAJA,
	NINGUNA;

	// Los valores del contrato (ALTA, MEDIA, BAJA, NINGUNA); otro texto es null.
	public static FiltroPrioridad interpretar(String texto) {
		if (texto == null) {
			return null;
		}
		try {
			return valueOf(texto.strip().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException e) {
			return null;
		}
	}

	// La prioridad que se compara en la base; null para NINGUNA.
	public PrioridadIa prioridad() {
		return this == NINGUNA ? null : PrioridadIa.valueOf(name());
	}
}
