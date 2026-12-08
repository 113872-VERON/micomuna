package com.micomuna.testsupport;

import org.springframework.core.Ordered;
import org.springframework.test.context.TestContext;
import org.springframework.test.context.support.AbstractTestExecutionListener;

import com.micomuna.services.LimitadorDeLogin;

// El limitador de login guarda estado en memoria y el contexto de Spring se comparte entre clases de prueba (todas
// entran desde 127.0.0.1): se vacía antes de cada prueba para que los logins fallidos de una no afecten a otra.
public class ReiniciarLimitadorDeLoginListener extends AbstractTestExecutionListener {

	@Override
	public int getOrder() {
		return Ordered.LOWEST_PRECEDENCE;
	}

	@Override
	public void beforeTestMethod(TestContext testContext) {
		if (testContext.getApplicationContext().getBeanNamesForType(LimitadorDeLogin.class).length > 0) {
			testContext.getApplicationContext().getBean(LimitadorDeLogin.class).reiniciar();
		}
	}
}
