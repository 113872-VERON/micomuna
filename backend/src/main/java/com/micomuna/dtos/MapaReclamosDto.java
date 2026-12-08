package com.micomuna.dtos;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

public record MapaReclamosDto(
		List<PuntoReclamoDto> puntos,
		@Schema(description = "true si había más de 1000 y se devolvieron solo los 1000 más nuevos") boolean recortado,
		@Schema(description = "Cuántos reclamos con los mismos filtros no tienen punto y por eso no aparecen en el mapa", requiredMode = Schema.RequiredMode.REQUIRED, minimum = "0") int sinUbicar) {
}
