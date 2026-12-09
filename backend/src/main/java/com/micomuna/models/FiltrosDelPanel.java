package com.micomuna.models;

import java.util.Locale;

import com.micomuna.enums.EstadoReclamo;
import com.micomuna.enums.FiltroPrioridad;

// Los filtros del panel de reclamos ya interpretados (ver PanelReclamosService). Todos son opcionales.
//  - numero: si lo escrito en "buscar" eran solo dígitos, ese número de reclamo;
//  - texto: si no, el texto a buscar en dirección y referencia, ya en minúsculas y sin tildes en las vocales.
//  - prioridad (MC-7): sobre la prioridad efectiva; NINGUNA es "sin prioridad".
//  - sinPunto (MC-101): true = solo los reclamos sin punto en el mapa (ubicación a confirmar); false no filtra.
public record FiltrosDelPanel(EstadoReclamo estado, String tipo, Long agente, FiltroPrioridad prioridad, Integer numero,
		String texto, boolean numeroImposible, boolean sinPunto) {

	public static final String CON_TILDES = "áéíóúüñ";
	public static final String SIN_TILDES = "aeiouun";

	public FiltrosDelPanel sinEstado() {
		return new FiltrosDelPanel(null, tipo, agente, prioridad, numero, texto, numeroImposible, sinPunto);
	}

	public FiltrosDelPanel sinSoloSinPunto() {
		return new FiltrosDelPanel(estado, tipo, agente, prioridad, numero, texto, numeroImposible, false);
	}

	// Minúsculas, vocales sin tilde y la ñ como n (así "penaloza" encuentra "Peñaloza"). Es lo mismo que hace la base con la columna.
	public static String normalizar(String texto) {
		String minuscula = texto.toLowerCase(Locale.ROOT);
		StringBuilder resultado = new StringBuilder(minuscula.length());
		for (char c : minuscula.toCharArray()) {
			int i = CON_TILDES.indexOf(c);
			resultado.append(i >= 0 ? SIN_TILDES.charAt(i) : c);
		}
		return resultado.toString();
	}
}
