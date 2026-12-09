package com.micomuna.dtos;

import java.time.LocalDate;

import io.swagger.v3.oas.annotations.media.Schema;

// Los números de un período, para compararlos con el anterior del mismo largo (MC-102). Son los mismos que MetricasDto
// trae al nivel raíz para el período pedido.
public record ResumenPeriodoDto(
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) LocalDate desde,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED) LocalDate hasta,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Los creados en el período, en cualquier estado") long reclamosDelPeriodo,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Los que pasaron a RESUELTO dentro del período (por la última vez que pasaron)") long resueltos,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Resueltos sobre creados del período por 100, con un decimal. Vacío si no hubo creados") Double tasaResolucion,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Mediana de días entre la creación y la primera asignación, de los que pasaron a ASIGNADO por primera vez en el período. Un decimal; vacío si no hubo") Double medianaDiasHastaAsignar,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Mediana de días entre la creación y la resolución, de los resueltos del período. Un decimal; vacío si no hubo") Double medianaDiasHastaResolver) {
}
