package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

// El punto con el que el personal ubica en el mapa un reclamo que llegó sin ubicación (MC-75).
public record UbicarReclamoRequest(
		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, format = "double", minimum = "-90", maximum = "90", description = "Se guardan 6 decimales.")
		@NotNull(message = "Marcá el punto en el mapa")
		@DecimalMin(value = "-90", message = "La latitud tiene que estar entre -90 y 90")
		@DecimalMax(value = "90", message = "La latitud tiene que estar entre -90 y 90") Double latitud,

		@Schema(requiredMode = Schema.RequiredMode.REQUIRED, format = "double", minimum = "-180", maximum = "180", description = "Se guardan 6 decimales.")
		@NotNull(message = "Marcá el punto en el mapa")
		@DecimalMin(value = "-180", message = "La longitud tiene que estar entre -180 y 180")
		@DecimalMax(value = "180", message = "La longitud tiene que estar entre -180 y 180") Double longitud) {
}
