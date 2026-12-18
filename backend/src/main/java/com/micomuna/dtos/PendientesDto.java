package com.micomuna.dtos;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

// Lo que sigue abierto hoy (RECIBIDO, ASIGNADO y EN_REPARACION). No depende del período pedido.
public record PendientesDto(
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) PendientesPorEstadoDto porEstado,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Siempre los cuatro tramos, en este orden: 0-2, 3-7, 8-30 y MAS_30") List<TramoAntiguedadDto> porAntiguedad,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "El pendiente más viejo; vacío si no hay pendientes") ReclamoMasAntiguoDto masAntiguo) {
}
