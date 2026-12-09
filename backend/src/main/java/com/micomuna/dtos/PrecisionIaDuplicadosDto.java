package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record PrecisionIaDuplicadosDto(
		@Schema(description = "Reclamos descartados como duplicado (vinculados al original)") long vinculados,
		@Schema(description = "Reclamos que el personal marcó como \"es un reclamo nuevo\"") long nuevos) {
}
