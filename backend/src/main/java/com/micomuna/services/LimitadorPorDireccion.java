package com.micomuna.services;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;

import com.micomuna.exceptions.LimiteSuperadoException;

// Tope de mensajes de contacto por dirección IP en una ventana de una hora (ventana deslizante, en memoria).
// Igual que LimitadorPorUsuario: cada IP guarda solo la hora de sus últimos envíos y, si hay demasiadas anotadas,
// se descartan las inactivas; si aun así no hay lugar, la IP nueva se rechaza.
class LimitadorPorDireccion {

	static final String CODIGO = "DEMASIADOS_MENSAJES";
	static final String MENSAJE = "Mandaste muchos mensajes seguidos. Probá de nuevo más tarde.";
	static final int MENSAJES_POR_HORA = 3;
	static final long VENTANA_NANOS = 3600L * 1_000_000_000L;
	static final int DIRECCIONES_MAXIMAS = 10_000;

	private final LongSupplier relojNanos;
	private final Map<String, ArrayDeque<Long>> envios = new HashMap<>();

	LimitadorPorDireccion(LongSupplier relojNanos) {
		this.relojNanos = relojNanos;
	}

	// Anota un envío de la dirección. Lanza LimiteSuperadoException si ya hizo 3 en la última hora.
	synchronized void registrar(String direccion) {
		long ahora = relojNanos.getAsLong();
		ArrayDeque<Long> horas = envios.get(direccion);
		if (horas == null) {
			if (envios.size() >= DIRECCIONES_MAXIMAS) {
				descartarInactivas(ahora);
				if (envios.size() >= DIRECCIONES_MAXIMAS) {
					throw rechazo();
				}
			}
			horas = new ArrayDeque<>();
			envios.put(direccion, horas);
		}
		while (!horas.isEmpty() && ahora - horas.peekFirst() >= VENTANA_NANOS) {
			horas.pollFirst();
		}
		if (horas.size() >= MENSAJES_POR_HORA) {
			throw rechazo();
		}
		horas.addLast(ahora);
	}

	private void descartarInactivas(long ahora) {
		envios.values().removeIf(horas -> horas.isEmpty() || ahora - horas.peekLast() >= VENTANA_NANOS);
	}

	private static LimiteSuperadoException rechazo() {
		return new LimiteSuperadoException(CODIGO, MENSAJE);
	}
}
