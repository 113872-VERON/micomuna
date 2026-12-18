package com.micomuna.models;

import com.micomuna.enums.EstadoUsuario;
import com.micomuna.enums.Rol;

// Los filtros de la lista de usuarios ya interpretados (ver UsuarioComunaService). Todos son opcionales.
//  - texto: lo buscado en nombre y correo, ya en minúsculas y sin tildes en las vocales (FiltrosDelPanel.normalizar).
public record FiltrosDeUsuarios(Rol rol, EstadoUsuario estado, String texto) {

	public FiltrosDeUsuarios sinRol() {
		return new FiltrosDeUsuarios(null, estado, texto);
	}

	public FiltrosDeUsuarios sinEstado() {
		return new FiltrosDeUsuarios(rol, null, texto);
	}
}
