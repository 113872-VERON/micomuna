package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record TramoAntiguedadDto(
		@Schema(allowableValues = { "0-2", "3-7", "8-30", "MAS_30" }, description = "Días completos desde la creación hasta hoy") String tramo,
		long cantidad) {
}
