package com.micomuna.dtos;

import io.swagger.v3.oas.annotations.media.Schema;

public record PrecisionIaTipoDto(
		@Schema(description = "La sugerencia coincidió con el tipo elegido o el personal la confirmó") long aceptados,
		@Schema(description = "El personal eligió otro tipo") long corregidos) {
}
