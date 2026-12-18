package com.micomuna.dtos;

import java.time.LocalDate;
import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

public record MetricasDto(
		LocalDate desde,
		LocalDate hasta,
		@Schema(description = "Cantidad de días del rango, contando los dos extremos") int dias,
		@Schema(description = "Los creados en el rango, en cualquier estado") long reclamosDelPeriodo,
		@Schema(description = "Los que pasaron a RESUELTO dentro del rango (por la última vez que pasaron)") long resueltos,
		@Schema(nullable = true, description = "Con un decimal. Vacío si no hubo resueltos en el período. Queda por compatibilidad: usar medianaDiasHastaResolver") Double tiempoPromedioResolucionHoras,
		@Schema(description = "De los creados en el rango, los que hoy siguen en RECIBIDO") long sinAsignar,
		@Schema(description = "Los seis tipos, en el orden de /api/tipos-reclamo, con 0 si no hubo") List<CantidadPorTipoDto> porTipo,
		@Schema(description = "Una fila por semana del rango, en orden, con 0 si no hubo") List<CantidadPorSemanaDto> porSemana,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Resueltos sobre creados del rango por 100, con un decimal. Vacío si no hubo creados") Double tasaResolucion,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Mediana de días entre la creación y la primera asignación (los que pasaron a ASIGNADO por primera vez en el rango). Un decimal; vacío si no hubo") Double medianaDiasHastaAsignar,
		@Schema(nullable = true, requiredMode = Schema.RequiredMode.REQUIRED, description = "Mediana de días entre la creación y la resolución de los resueltos del rango. Un decimal; vacío si no hubo") Double medianaDiasHastaResolver,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "El período inmediatamente anterior, del mismo largo") ResumenPeriodoDto anterior,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "El estado de hoy: no depende del rango") PendientesDto pendientes,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Los seis tipos, en el orden de /api/tipos-reclamo, con los resueltos del rango") List<ResolucionPorTipoDto> resolucionPorTipo,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Todos los motivos, con 0 si no hubo, de los descartados dentro del rango") List<DescartePorMotivoDto> descartesPorMotivo,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Los agentes activos de la comuna, por nombre") List<MetricasAgenteDto> porAgente,
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, description = "Sobre los reclamos creados en el rango") PrecisionIaDto ia) {
}
