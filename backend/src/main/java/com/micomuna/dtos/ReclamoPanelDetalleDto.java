package com.micomuna.dtos;

import java.time.Instant;
import java.util.List;

import com.micomuna.enums.EstadoReclamo;

import io.swagger.v3.oas.annotations.media.Schema;

public record ReclamoPanelDetalleDto(
		Integer numero,
		String tipo,
		String tipoNombre,
		EstadoReclamo estado,
		String descripcion,
		@Schema(nullable = true) String referencia,
		@Schema(nullable = true) String direccion,
		@Schema(nullable = true) Double latitud,
		@Schema(nullable = true) Double longitud,
		Instant creadoEn,
		@Schema(description = "Nombre del vecino que lo reportó (no se muestran su correo ni otros datos)") String vecinoNombre,
		@Schema(nullable = true) AgenteDto agente,
		@Schema(description = "Primero las del vecino y después las del trabajo (solo si está RESUELTO), cada grupo en su orden") List<FotoReclamoDto> fotos,
		@Schema(description = "Del más viejo al más nuevo") List<CambioDeEstadoPanelDto> historial,
		@Schema(nullable = true, description = "Solo si el estado es DESCARTADO") DescartePanelDto descarte,
		@Schema(nullable = true, description = "Solo si el estado es RESUELTO") String trabajoRealizado,
		@Schema(description = "Números de los reclamos descartados como duplicados de este") List<Integer> duplicados,
		@Schema(description = "La sugerencia de tipo de la IA vigente. Siempre presente") SugerenciaIaDto sugerenciaIa,
		@Schema(description = "Aviso de posibles duplicados cercanos (MC-26). Siempre presente") PosiblesDuplicadosDto posiblesDuplicados,
		@Schema(description = "Prioridad efectiva (MC-27), con quién y cuándo si la fijó el personal. Siempre presente") PrioridadPanelDto prioridad,
		@Schema(description = "true si el reclamo no tiene punto en el mapa (latitud y longitud vacías, MC-75): el vecino dejó solo una referencia") boolean ubicacionAConfirmar) {
}
