package com.micomuna.controllers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.micomuna.entities.Comuna;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.Rol;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.DatosToken;
import com.micomuna.security.JwtService;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class AuthControllerLoginTests {

	private static final String CLAVE = "clave-segura-1";

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ComunaRepository comunas;

	@Autowired
	private UsuarioRepository usuarios;

	@Autowired
	private PasswordEncoder encoder;

	@Autowired
	private JwtService jwt;

	@Autowired
	private ObjectMapper json;

	private Comuna comuna(String slug, boolean activa) {
		Comuna c = new Comuna();
		c.setNombre("Comuna de prueba");
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		c.setActiva(activa);
		return comunas.saveAndFlush(c);
	}

	private Usuario usuario(Comuna comuna, String correo, Rol rol, boolean activo) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo(correo);
		u.setClaveHash(encoder.encode(CLAVE));
		u.setNombre("Ana");
		u.setRol(rol);
		u.setActivo(activo);
		return usuarios.saveAndFlush(u);
	}

	private ResultActions login(String slug, String correo, String clave) throws Exception {
		return mockMvc.perform(post("/api/comunas/" + slug + "/login")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"correo\":\"" + correo + "\",\"clave\":\"" + clave + "\"}"));
	}

	@Test
	void iniciaSesionConCredencialesCorrectas() throws Exception {
		Comuna c = comuna("t6-login", true);
		Usuario u = usuario(c, "ana@mail.com", Rol.ADMINISTRATIVO, true);

		String respuesta = login("t6-login", "ana@mail.com", CLAVE)
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.usuario.id").value(u.getId()))
				.andExpect(jsonPath("$.usuario.correo").value("ana@mail.com"))
				.andExpect(jsonPath("$.usuario.rol").value("ADMINISTRATIVO"))
				.andExpect(jsonPath("$.usuario.comunaSlug").value("t6-login"))
				.andExpect(content().string(org.hamcrest.Matchers.not(
						org.hamcrest.Matchers.containsString(CLAVE))))
				.andReturn().getResponse().getContentAsString();

		DatosToken datos = jwt.leer(json.readTree(respuesta).get("token").asText());
		assertThat(datos.usuarioId()).isEqualTo(u.getId());
		assertThat(datos.rol()).isEqualTo(Rol.ADMINISTRATIVO);
		assertThat(datos.comunaId()).isEqualTo(c.getId());
	}

	@Test
	void elTokenDelLoginSirveParaEntrarARutasProtegidas() throws Exception {
		Comuna c = comuna("t6-token", true);
		Usuario u = usuario(c, "ana@mail.com", Rol.VECINO, true);

		String respuesta = login("t6-token", "ana@mail.com", CLAVE).andReturn().getResponse().getContentAsString();
		String token = json.readTree(respuesta).get("token").asText();

		mockMvc.perform(get("/api/prueba/yo").header("Authorization", "Bearer " + token))
				.andExpect(status().isOk())
				.andExpect(content().string(u.getId() + ":VECINO:" + c.getId()));
	}

	@Test
	void elCorreoNoDistingueMayusculasNiEspacios() throws Exception {
		comuna("t6-mayus", true);
		usuario(comunas.findBySlug("t6-mayus").orElseThrow(), "ana@mail.com", Rol.VECINO, true);

		login("t6-mayus", " ANA@Mail.com ", CLAVE).andExpect(status().isOk());
	}

	@Test
	void rechazaUnaClaveIncorrecta() throws Exception {
		Comuna c = comuna("t6-clave", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);

		login("t6-clave", "ana@mail.com", "otra-clave-99")
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.codigo").value("CREDENCIALES_INVALIDAS"))
				.andExpect(jsonPath("$.detail").value("Credenciales incorrectas"));
	}

	@Test
	void unCorreoInexistenteDaExactamenteLaMismaRespuestaQueUnaClaveMala() throws Exception {
		Comuna c = comuna("t6-igual", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);

		String claveMala = login("t6-igual", "ana@mail.com", "otra-clave-99")
				.andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
		String correoInexistente = login("t6-igual", "nadie@mail.com", CLAVE)
				.andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();

		assertThat(correoInexistente).isEqualTo(claveMala);
	}

	@Test
	void rechazaUnUsuarioDeOtraComuna() throws Exception {
		Comuna a = comuna("t6-comuna-a", true);
		comuna("t6-comuna-b", true);
		usuario(a, "ana@mail.com", Rol.VECINO, true);

		login("t6-comuna-a", "ana@mail.com", CLAVE).andExpect(status().isOk());
		login("t6-comuna-b", "ana@mail.com", CLAVE)
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.codigo").value("CREDENCIALES_INVALIDAS"));
	}

	@Test
	void rechazaUnUsuarioDesactivado() throws Exception {
		Comuna c = comuna("t6-desactivado", true);
		usuario(c, "ana@mail.com", Rol.VECINO, false);

		login("t6-desactivado", "ana@mail.com", CLAVE)
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.detail").value("Credenciales incorrectas"));
	}

	@Test
	void elSuperadminNoPuedeEntrarPorUnaComuna() throws Exception {
		comuna("t6-superadmin", true);
		usuarios.deleteAll(usuarios.findAll().stream().filter(x -> x.getRol() == Rol.SUPERADMIN).toList());
		usuarios.flush();
		usuario(null, "root@mail.com", Rol.SUPERADMIN, true);

		login("t6-superadmin", "root@mail.com", CLAVE)
				.andExpect(status().isUnauthorized())
				.andExpect(jsonPath("$.codigo").value("CREDENCIALES_INVALIDAS"));
	}

	@Test
	void correoOClaveDemasiadoLargosDan400() throws Exception {
		comuna("t6-tope", true);

		login("t6-tope", "a".repeat(250) + "@mail.com", "clave-segura-1").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errores.correo").exists());
		login("t6-tope", "ana@mail.com", "x".repeat(201)).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errores.clave").exists());
	}

	@Test
	void unaClaveMuyLargaDa401YNoUnError500() throws Exception {
		Comuna c = comuna("t6-larga", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);

		login("t6-larga", "ana@mail.com", "ñ".repeat(100)).andExpect(status().isUnauthorized());
	}

	@Test
	void loginEnUnaComunaInexistenteOInactivaDa404() throws Exception {
		comuna("t6-inactiva", false);

		login("t6-no-existe", "ana@mail.com", CLAVE).andExpect(status().isNotFound());
		login("t6-inactiva", "ana@mail.com", CLAVE).andExpect(status().isNotFound());
	}

	@Test
	void rechazaDatosMalFormadosConErroresPorCampo() throws Exception {
		comuna("t6-malos", true);

		login("t6-malos", "esto-no-es-un-correo", "").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("VALIDACION"))
				.andExpect(jsonPath("$.errores.correo").exists())
				.andExpect(jsonPath("$.errores.clave").exists());
		mockMvc.perform(post("/api/comunas/t6-malos/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isBadRequest());
	}

	private ResultActions loginDesde(String ip, String slug, String correo, String clave) throws Exception {
		return mockMvc.perform(post("/api/comunas/" + slug + "/login")
				.with(request -> {
					request.setRemoteAddr(ip);
					return request;
				})
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"correo\":\"" + correo + "\",\"clave\":\"" + clave + "\"}"));
	}

	@Test
	void despuesDeCincoFallosElSextoDa429AunqueLaClaveSeaCorrecta() throws Exception {
		Comuna c = comuna("t6-limite", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);

		for (int i = 0; i < 5; i++) {
			loginDesde("10.0.0.1", "t6-limite", "ana@mail.com", "otra-clave-99").andExpect(status().isUnauthorized());
		}

		loginDesde("10.0.0.1", "t6-limite", "ana@mail.com", CLAVE)
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.codigo").value("DEMASIADOS_INTENTOS"))
				.andExpect(jsonPath("$.detail").value("Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo."));
	}

	@Test
	void unCorreoInexistenteRecibeElMismoLimiteYLaMismaRespuesta() throws Exception {
		Comuna c = comuna("t6-limite-inex", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);

		for (int i = 0; i < 5; i++) {
			loginDesde("10.0.0.2", "t6-limite-inex", "ana@mail.com", "otra-clave-99");
			loginDesde("10.0.0.3", "t6-limite-inex", "nadie@mail.com", "otra-clave-99");
		}

		String existente = loginDesde("10.0.0.4", "t6-limite-inex", "ana@mail.com", CLAVE)
				.andExpect(status().isTooManyRequests()).andReturn().getResponse().getContentAsString();
		String inexistente = loginDesde("10.0.0.5", "t6-limite-inex", "nadie@mail.com", CLAVE)
				.andExpect(status().isTooManyRequests()).andReturn().getResponse().getContentAsString();
		assertThat(inexistente).isEqualTo(existente);
	}

	@Test
	void unLoginExitosoLimpiaElContadorYOtraCuentaNoSeAfecta() throws Exception {
		Comuna c = comuna("t6-limite-exito", true);
		usuario(c, "ana@mail.com", Rol.VECINO, true);
		usuario(c, "beto@mail.com", Rol.VECINO, true);

		for (int i = 0; i < 4; i++) {
			loginDesde("10.0.1.1", "t6-limite-exito", "ana@mail.com", "otra-clave-99");
		}
		loginDesde("10.0.1.1", "t6-limite-exito", "ana@mail.com", CLAVE).andExpect(status().isOk());
		for (int i = 0; i < 4; i++) {
			loginDesde("10.0.1.1", "t6-limite-exito", "ana@mail.com", "otra-clave-99")
					.andExpect(status().isUnauthorized());
		}
		loginDesde("10.0.1.1", "t6-limite-exito", "ana@mail.com", CLAVE).andExpect(status().isOk());

		for (int i = 0; i < 5; i++) {
			loginDesde("10.0.1.2", "t6-limite-exito", "ana@mail.com", "otra-clave-99");
		}
		loginDesde("10.0.1.3", "t6-limite-exito", "beto@mail.com", CLAVE).andExpect(status().isOk());
	}

	@Test
	void topePorDireccionIpConVeinteFallosEnCuentasDistintas() throws Exception {
		comuna("t6-limite-ip", true);

		for (int i = 0; i < 20; i++) {
			loginDesde("10.0.2.1", "t6-limite-ip", "u" + i + "@mail.com", "otra-clave-99")
					.andExpect(status().isUnauthorized());
		}

		loginDesde("10.0.2.1", "t6-limite-ip", "otro@mail.com", CLAVE)
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.codigo").value("DEMASIADOS_INTENTOS"));
		loginDesde("10.0.2.9", "t6-limite-ip", "otro@mail.com", CLAVE).andExpect(status().isUnauthorized());
	}
}
