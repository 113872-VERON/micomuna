package com.micomuna.dtos;

import java.util.List;
import java.util.Map;

import com.micomuna.enums.EstadoUsuario;
import com.micomuna.enums.Rol;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Una página de usuarios de la comuna, con las cantidades para las insignias de los filtros.")
public record PaginaUsuariosDto(
		List<UsuarioComunaDto> usuarios,
		int pagina,
		int tamanio,
		@Schema(description = "Total de usuarios que cumplen todos los filtros (no solo los de esta página)") long total,
		@Schema(description = "Cantidad de usuarios en cada estado (los tres, con 0 si no hay), con los demás filtros aplicados salvo el de estado") Map<EstadoUsuario, Long> porEstado,
		@Schema(description = "Cantidad de usuarios con cada rol (los cuatro, con 0 si no hay), con los demás filtros aplicados salvo el de rol") Map<Rol, Long> porRol) {
}
