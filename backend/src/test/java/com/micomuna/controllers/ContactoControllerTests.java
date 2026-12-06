package com.micomuna.controllers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.micomuna.client.MailService;

// MC-100: formulario de contacto público. El limitador cuenta por IP y vive en el contexto compartido de las pruebas,
// así que cada prueba usa una IP propia (el limitador no se pisa entre pruebas).
@SpringBootTest
@AutoConfigureMockMvc
class ContactoControllerTests {

	private static final String RUTA = "/api/contacto";

	@Autowired
	private MockMvc mockMvc;

	@MockitoBean
	private MailService mail;

	private static String ipNueva() {
		return "10." + (UUID.randomUUID().getMostSignificantBits() & 0xFF) + "."
				+ (UUID.randomUUID().getMostSignificantBits() & 0xFF) + "."
				+ (UUID.randomUUID().getMostSignificantBits() & 0xFF);
	}

	private static String cuerpo(String nombre, String correo, String motivo, String mensaje, String trampa) {
		StringBuilder json = new StringBuilder("{");
		json.append("\"nombre\":").append(texto(nombre));
		json.append(",\"correo\":").append(texto(correo));
		json.append(",\"motivo\":").append(texto(motivo));
		json.append(",\"mensaje\":").append(texto(mensaje));
		if (trampa != null) {
			json.append(",\"sitioWeb\":").append(texto(trampa));
		}
		return json.append("}").toString();
	}

	private static String texto(String valor) {
		return valor == null ? "null"
				: "\"" + valor.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r") + "\"";
	}

	private ResultActions enviar(String ip, String json) throws Exception {
		// Sin token: el formulario es público.
		return mockMvc.perform(post(RUTA).contentType(MediaType.APPLICATION_JSON).content(json)
				.with(pedido -> {
					pedido.setRemoteAddr(ip);
					return pedido;
				}));
	}

	private ResultActions enviarValido(String ip) throws Exception {
		return enviar(ip, cuerpo("Ana Pérez", "ana@mail.com", "CONSULTA", "Hola, quiero saber más.", null));
	}

	@Test
	void respondeAceptadoYArmaElCorreoParaSoporte() throws Exception {
		enviar(ipNueva(), cuerpo("  Ana Pérez ", "ana@mail.com", "SUGERENCIA", "  Sumen un mapa de calor.  ", null))
				.andExpect(status().isAccepted());

		ArgumentCaptor<String> asunto = ArgumentCaptor.forClass(String.class);
		ArgumentCaptor<String> texto = ArgumentCaptor.forClass(String.class);
		verify(mail).enviar(org.mockito.ArgumentMatchers.eq("soporte@micomuna.com.ar"), asunto.capture(),
				texto.capture(), org.mockito.ArgumentMatchers.eq("ana@mail.com"));
		assertThat(asunto.getValue()).isEqualTo("[MiComuna] Sugerencia de Ana Pérez");
		assertThat(texto.getValue()).contains("Nombre: Ana Pérez", "Correo: ana@mail.com", "Motivo: Sugerencia",
				"Sumen un mapa de calor.").doesNotContain("<");
	}

	@Test
	void unSaltoDeLineaEnElNombreNoPermiteColarCabeceras() throws Exception {
		enviar(ipNueva(), cuerpo("Ana\r\nBcc: otro@mail.com", "ana@mail.com", "CONSULTA", "Hola", null))
				.andExpect(status().isAccepted());

		ArgumentCaptor<String> asunto = ArgumentCaptor.forClass(String.class);
		verify(mail).enviar(anyString(), asunto.capture(), anyString(), anyString());
		assertThat(asunto.getValue()).doesNotContain("\r").doesNotContain("\n");
	}

	@Test
	void rechazaLosDatosInvalidosConError400YNoEnvia() throws Exception {
		String ip = ipNueva();
		String largo1001 = "a".repeat(1001);
		String[] invalidos = {
				cuerpo("", "ana@mail.com", "CONSULTA", "Hola", null),
				cuerpo("   ", "ana@mail.com", "CONSULTA", "Hola", null),
				cuerpo("a".repeat(101), "ana@mail.com", "CONSULTA", "Hola", null),
				cuerpo("Ana", "no-es-un-correo", "CONSULTA", "Hola", null),
				cuerpo("Ana", "a".repeat(250) + "@mail.com", "CONSULTA", "Hola", null),
				cuerpo("Ana", "ana@mail.com", "OTRO", "Hola", null),
				cuerpo("Ana", "ana@mail.com", null, "Hola", null),
				cuerpo("Ana", "ana@mail.com", "CONSULTA", "", null),
				cuerpo("Ana", "ana@mail.com", "CONSULTA", largo1001, null),
		};
		for (String invalido : invalidos) {
			enviar(ip, invalido).andExpect(status().isBadRequest());
		}
		verifyNoInteractions(mail);
	}

	@Test
	void conElCampoTrampaConTextoRespondeAceptadoPeroNoEnvia() throws Exception {
		enviar(ipNueva(), cuerpo("Bot", "bot@mail.com", "CONSULTA", "Compre ya", "http://spam.example"))
				.andExpect(status().isAccepted());

		verifyNoInteractions(mail);
	}

	@Test
	void elCampoTrampaVacioNoImpideElEnvio() throws Exception {
		enviar(ipNueva(), cuerpo("Ana", "ana@mail.com", "PROBLEMA", "Hola", "")).andExpect(status().isAccepted());

		verify(mail).enviar(anyString(), anyString(), anyString(), anyString());
	}

	@Test
	void elCuartoMensajeDeLaMismaIpRecibe429() throws Exception {
		String ip = ipNueva();
		for (int i = 0; i < 3; i++) {
			enviarValido(ip).andExpect(status().isAccepted());
		}

		enviarValido(ip).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.codigo").value("DEMASIADOS_MENSAJES"));
		// Otra IP no se ve afectada.
		enviarValido(ipNueva()).andExpect(status().isAccepted());
	}

	@Test
	void noConfiaEnXForwardedForParaElLimite() throws Exception {
		String ip = ipNueva();
		for (int i = 0; i < 3; i++) {
			enviarValido(ip).andExpect(status().isAccepted());
		}

		mockMvc.perform(post(RUTA).contentType(MediaType.APPLICATION_JSON)
				.content(cuerpo("Ana", "ana@mail.com", "CONSULTA", "Hola", null))
				.header("X-Forwarded-For", "203.0.113.9")
				.with(pedido -> {
					pedido.setRemoteAddr(ip);
					return pedido;
				})).andExpect(status().isTooManyRequests());
	}

	@Test
	void siElCorreoFallaRespondeServicioNoDisponible() throws Exception {
		doThrow(new RuntimeException("SMTP caído")).when(mail).enviar(anyString(), anyString(), anyString(), anyString());

		enviarValido(ipNueva()).andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.codigo").value("CORREO_NO_ENVIADO"));
	}

	@Test
	void esPublicoYNoPideToken() throws Exception {
		// Sin Authorization: no responde 401 ni 403.
		enviarValido(ipNueva()).andExpect(status().isAccepted());
		verify(mail, never()).enviar(any(), any(), any());
	}
}
