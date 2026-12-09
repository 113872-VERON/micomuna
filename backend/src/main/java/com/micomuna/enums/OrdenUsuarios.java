package com.micomuna.enums;

// Columna por la que se ordena la lista de usuarios de la comuna: nombre (el predeterminado), correo, rol, estado o fecha
// de alta. La dirección va aparte (DireccionOrden).
public enum OrdenUsuarios {
	NOMBRE,
	CORREO,
	ROL,
	ESTADO,
	CREADO_EN;

	// Vacío o ausente es NOMBRE; si no, el nombre como en el contrato (nombre, correo, rol, estado, creadoEn). Otro texto es null.
	public static OrdenUsuarios interpretar(String texto) {
		if (texto == null || texto.isBlank()) {
			return NOMBRE;
		}
		return switch (texto.strip()) {
			case "nombre" -> NOMBRE;
			case "correo" -> CORREO;
			case "rol" -> ROL;
			case "estado" -> ESTADO;
			case "creadoEn" -> CREADO_EN;
			default -> null;
		};
	}
}
