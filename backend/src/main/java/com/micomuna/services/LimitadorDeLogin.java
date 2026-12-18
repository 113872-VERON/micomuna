package com.micomuna.services;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.micomuna.exceptions.CredencialesInvalidasException;
import com.micomuna.exceptions.LimiteSuperadoException;

// Tope de intentos fallidos de login (ventana deslizante de 15 minutos, en memoria). Cuenta aparte por cuenta
// (comuna + correo normalizado) y por dirección IP remota. Igual que LimitadorPorDireccion, cada clave guarda solo la
// hora de sus últimos fallos y, si hay demasiadas claves anotadas, se descartan las inactivas.
// Se consulta ANTES de verificar la clave y se aplica igual exista o no la cuenta, para no revelar qué correos existen.
@Service
public class LimitadorDeLogin {

	public static final String CODIGO = "DEMASIADOS_INTENTOS";
	public static final String MENSAJE = "Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo.";
	static final int FALLOS_POR_CORREO = 5;
	static final int FALLOS_POR_DIRECCION = 20;
	static final long VENTANA_NANOS = 15L * 60L * 1_000_000_000L;
	static final int CLAVES_MAXIMAS = 10_000;

	private final LongSupplier relojNanos;
	private final Map<String, ArrayDeque<Long>> fallosPorCuenta = new HashMap<>();
	private final Map<String, ArrayDeque<Long>> fallosPorDireccion = new HashMap<>();

	@Autowired
	public LimitadorDeLogin() {
		this(System::nanoTime);
	}

	LimitadorDeLogin(LongSupplier relojNanos) {
		this.relojNanos = relojNanos;
	}

	// Clave de una cuenta de comuna. El correo ya viene en minúsculas y sin espacios (LoginRequest).
	public static String claveDeComuna(String slug, String correo) {
		return "c:" + slug.toLowerCase(java.util.Locale.ROOT) + ":" + correo;
	}

	// Clave de la cuenta del superadmin (no tiene comuna).
	public static String claveDeSuperadmin(String correo) {
		return "a:" + correo;
	}

	// Envuelve un login: verifica el tope antes, anota el fallo si las credenciales son incorrectas y limpia la
	// cuenta si sale bien. Otros errores (400, 404) no cuentan.
	public <T> T proteger(String cuenta, String direccion, Supplier<T> login) {
		verificar(cuenta, direccion);
		T respuesta;
		try {
			respuesta = login.get();
		} catch (CredencialesInvalidasException e) {
			registrarFallo(cuenta, direccion);
			throw e;
		}
		registrarExito(cuenta);
		return respuesta;
	}

	// Lanza LimiteSuperadoException si la cuenta o la dirección ya llegaron al tope. No anota nada.
	public synchronized void verificar(String cuenta, String direccion) {
		long ahora = relojNanos.getAsLong();
		if (cantidad(fallosPorCuenta, cuenta, ahora) >= FALLOS_POR_CORREO
				|| cantidad(fallosPorDireccion, direccion, ahora) >= FALLOS_POR_DIRECCION) {
			throw new LimiteSuperadoException(CODIGO, MENSAJE);
		}
	}

	// Anota un intento fallido de la cuenta y de la dirección.
	public synchronized void registrarFallo(String cuenta, String direccion) {
		long ahora = relojNanos.getAsLong();
		anotar(fallosPorCuenta, cuenta, ahora);
		anotar(fallosPorDireccion, direccion, ahora);
	}

	// Un login exitoso limpia el contador de esa cuenta (el de la dirección sigue su curso).
	public synchronized void registrarExito(String cuenta) {
		fallosPorCuenta.remove(cuenta);
	}

	// Vacía todo el estado (lo usan las pruebas para no arrastrar intentos de una a otra).
	public synchronized void reiniciar() {
		fallosPorCuenta.clear();
		fallosPorDireccion.clear();
	}

	private static int cantidad(Map<String, ArrayDeque<Long>> mapa, String clave, long ahora) {
		ArrayDeque<Long> horas = mapa.get(clave);
		if (horas == null) {
			return 0;
		}
		vencer(horas, ahora);
		return horas.size();
	}

	private static void anotar(Map<String, ArrayDeque<Long>> mapa, String clave, long ahora) {
		ArrayDeque<Long> horas = mapa.get(clave);
		if (horas == null) {
			if (mapa.size() >= CLAVES_MAXIMAS) {
				mapa.values().removeIf(h -> h.isEmpty() || ahora - h.peekLast() >= VENTANA_NANOS);
				if (mapa.size() >= CLAVES_MAXIMAS) {
					// Sin lugar: no se anota una clave nueva (la memoria no crece sin límite).
					return;
				}
			}
			horas = new ArrayDeque<>();
			mapa.put(clave, horas);
		}
		vencer(horas, ahora);
		horas.addLast(ahora);
	}

	private static void vencer(ArrayDeque<Long> horas, long ahora) {
		while (!horas.isEmpty() && ahora - horas.peekFirst() >= VENTANA_NANOS) {
			horas.pollFirst();
		}
	}
}
