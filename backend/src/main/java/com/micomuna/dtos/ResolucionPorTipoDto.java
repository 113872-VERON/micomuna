package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record ResolucionPorTipoDto(
		String tipo,
		String tipoNombre,
		@Schema(description = "Los que pasaron a RESUELTO dentro del período") long resueltos,
		@Schema(nullable = true, description = "Mediana de días desde la creación hasta la resolución, con un decimal. Vacío si no hubo resueltos de ese tipo") Double medianaDias) {
}
