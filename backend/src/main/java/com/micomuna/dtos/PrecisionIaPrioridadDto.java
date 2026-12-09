package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record PrecisionIaPrioridadDto(
		@Schema(description = "La prioridad que fijó el personal es la que sugirió la IA") long iguales,
		@Schema(description = "El personal fijó otra prioridad") long distintas) {
}
