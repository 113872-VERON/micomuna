package com.micomuna.dtos;

import com.micomuna.enums.ColorComuna;
import com.micomuna.enums.Provincia;

// Lo mínimo que se publica de cada comuna activa en la página de inicio: sin contacto ni límite.
public record ComunaResumenDto(String nombre, String slug, String provincia, String color, boolean tieneLogo) {

	// Lo usa la consulta del repositorio, que trae la provincia y el color como enumerados.
	public ComunaResumenDto(String nombre, String slug, Provincia provincia, ColorComuna color, boolean tieneLogo) {
		this(nombre, slug, provincia.getNombre(), color.name(), tieneLogo);
	}
}
