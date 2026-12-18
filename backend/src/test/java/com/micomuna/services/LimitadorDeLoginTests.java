package com.micomuna.services;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.Test;

import com.micomuna.exceptions.CredencialesInvalidasException;
import com.micomuna.exceptions.LimiteSuperadoException;

class LimitadorDeLoginTests {

	private final AtomicLong reloj = new AtomicLong();
	private final LimitadorDeLogin limitador = new LimitadorDeLogin(reloj::get);

	private void fallar(String cuenta, String ip, int veces) {
		for (int i = 0; i < veces; i++) {
			limitador.registrarFallo(cuenta, ip);
		}
	}

	@Test
	void despuesDeCincoFallosElSextoSeRechazaAunqueLaClaveSeaCorrecta() {
		String cuenta = LimitadorDeLogin.claveDeComuna("c1", "ana@mail.com");
		fallar(cuenta, "1.1.1.1", 4);
		assertThatCode(() -> limitador.verificar(cuenta, "1.1.1.1")).doesNotThrowAnyException();
		fallar(cuenta, "1.1.1.1", 1);

		// El login correcto ni siquiera se ejecuta: el tope se mira antes.
		boolean[] seEjecuto = { false };
		assertThatThrownBy(() -> limitador.proteger(cuenta, "1.1.1.1", () -> {
			seEjecuto[0] = true;
			return "ok";
		})).isInstanceOfSatisfying(LimiteSuperadoException.class, e -> {
			assertThat(e.getCodigo()).isEqualTo("DEMASIADOS_INTENTOS");
			assertThat(e.getMessage()).isEqualTo(LimitadorDeLogin.MENSAJE);
		});
		assertThat(seEjecuto[0]).isFalse();
	}

	@Test
	void unExitoLimpiaElContadorDeEsaCuenta() {
		String cuenta = LimitadorDeLogin.claveDeComuna("c1", "ana@mail.com");
		fallar(cuenta, "1.1.1.1", 4);

		assertThat(limitador.proteger(cuenta, "1.1.1.1", () -> "ok")).isEqualTo("ok");

		fallar(cuenta, "1.1.1.1", 4);
		assertThatCode(() -> limitador.verificar(cuenta, "1.1.1.1")).doesNotThrowAnyException();
	}

	@Test
	void otraCuentaNoSeVeAfectada() {
		fallar(LimitadorDeLogin.claveDeComuna("c1", "ana@mail.com"), "1.1.1.1", 5);

		assertThatCode(() -> limitador.verificar(LimitadorDeLogin.claveDeComuna("c1", "beto@mail.com"), "2.2.2.2"))
				.doesNotThrowAnyException();
		assertThatCode(() -> limitador.verificar(LimitadorDeLogin.claveDeComuna("c2", "ana@mail.com"), "2.2.2.2"))
				.doesNotThrowAnyException();
	}

	@Test
	void topePorDireccionConCuentasDistintas() {
		for (int i = 0; i < 20; i++) {
			limitador.registrarFallo(LimitadorDeLogin.claveDeComuna("c1", "u" + i + "@mail.com"), "1.1.1.1");
		}

		assertThatThrownBy(() -> limitador.verificar(LimitadorDeLogin.claveDeComuna("c1", "nuevo@mail.com"), "1.1.1.1"))
				.isInstanceOf(LimiteSuperadoException.class);
		assertThatCode(() -> limitador.verificar(LimitadorDeLogin.claveDeComuna("c1", "nuevo@mail.com"), "9.9.9.9"))
				.doesNotThrowAnyException();
	}

	@Test
	void elSuperadminTieneSuPropioContador() {
		String admin = LimitadorDeLogin.claveDeSuperadmin("root@mail.com");
		fallar(admin, "1.1.1.1", 5);

		assertThatThrownBy(() -> limitador.verificar(admin, "2.2.2.2")).isInstanceOf(LimiteSuperadoException.class);
		assertThatCode(() -> limitador.verificar(LimitadorDeLogin.claveDeComuna("c1", "root@mail.com"), "2.2.2.2"))
				.doesNotThrowAnyException();
	}

	@Test
	void unCorreoInexistenteSeBloqueaIgualQueUnoExistente() {
		// El limitador no sabe si la cuenta existe: el login falla igual y se anota igual.
		String cuenta = LimitadorDeLogin.claveDeComuna("c1", "nadie@mail.com");
		for (int i = 0; i < 5; i++) {
			assertThatThrownBy(() -> limitador.proteger(cuenta, "1.1.1.1", () -> {
				throw new CredencialesInvalidasException();
			})).isInstanceOf(CredencialesInvalidasException.class);
		}

		assertThatThrownBy(() -> limitador.proteger(cuenta, "1.1.1.1", () -> {
			throw new CredencialesInvalidasException();
		})).isInstanceOf(LimiteSuperadoException.class);
	}

	@Test
	void losFallosVencenALosQuinceMinutos() {
		String cuenta = LimitadorDeLogin.claveDeComuna("c1", "ana@mail.com");
		fallar(cuenta, "1.1.1.1", 5);
		reloj.addAndGet(LimitadorDeLogin.VENTANA_NANOS);

		assertThatCode(() -> limitador.verificar(cuenta, "1.1.1.1")).doesNotThrowAnyException();
	}
}
