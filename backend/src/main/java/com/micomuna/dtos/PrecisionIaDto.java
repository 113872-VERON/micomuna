package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

// Cuánto acertó la IA sobre los reclamos creados en el período (MC-102). La IA solo sugiere: esto mide lo que decidió el personal.
public record PrecisionIaDto(
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) PrecisionIaTipoDto tipo,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) PrecisionIaPrioridadDto prioridad,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) PrecisionIaDuplicadosDto duplicados) {
}
