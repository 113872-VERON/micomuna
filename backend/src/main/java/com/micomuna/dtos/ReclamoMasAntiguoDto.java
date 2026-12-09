package com.micomuna.dtos;

import com.micomuna.enums.EstadoReclamo;

import io.swagger.v3.oas.annotations.media.Schema;

public record ReclamoMasAntiguoDto(
		@Schema(description = "Número de seguimiento, para enlazar al detalle") int numero,
		EstadoReclamo estado,
		@Schema(description = "Días completos desde la creación hasta hoy") long dias) {
}
