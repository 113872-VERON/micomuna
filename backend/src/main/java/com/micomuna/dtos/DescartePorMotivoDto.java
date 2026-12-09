package com.micomuna.dtos;

import com.micomuna.enums.MotivoDescarte;

import io.swagger.v3.oas.annotations.media.Schema;

public record DescartePorMotivoDto(
		MotivoDescarte motivo,
		String motivoNombre,
		@Schema(description = "Los que pasaron a DESCARTADO dentro del período, con ese motivo") long cantidad) {
}
