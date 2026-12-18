package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record MetricasAgenteDto(
		Long id,
		String nombre,
		@Schema(description = "Reclamos asignados hoy al agente, en ASIGNADO o EN_REPARACION") long enCurso,
		@Schema(description = "Los que el agente pasó a RESUELTO dentro del período") long resueltos,
		@Schema(nullable = true, description = "Mediana de días desde la última vez que pasaron a EN_REPARACION hasta la resolución, con un decimal. Vacío si no hubo") Double medianaDiasReparacion) {
}
