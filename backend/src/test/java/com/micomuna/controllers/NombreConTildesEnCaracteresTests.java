package com.micomuna.controllers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.entities.Comuna;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.Rol;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.JwtService;

// V17: los textos se miden en caracteres, no en bytes. Un nombre de 100 caracteres con tildes ocupa 200 bytes y
// tiene que entrar completo (antes fallaba en la base con ORA-12899 y el servidor respondía 500).
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class NombreConTildesEnCaracteresTests {

	private static final String NOMBRE_100 = "Ñá".repeat(50);

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ComunaRepository comunas;

	@Autowired
	private UsuarioRepository usuarios;

	@Autowired
	private JwtService jwt;

	private Comuna comuna(String slug) {
		Comuna c = new Comuna();
		c.setNombre(NOMBRE_100);
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		return comunas.saveAndFlush(c);
	}

	private Usuario usuario(Comuna comuna, String nombre) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo("tildes@mail.com");
		u.setClaveHash("hash-de-prueba");
		u.setNombre(nombre);
		u.setRol(Rol.VECINO);
		u.setActivo(true);
		return usuarios.saveAndFlush(u);
	}

	@Test
	void crearUnUsuarioConNombreDe100CaracteresConTildesLoGuardaCompleto() {
		assertThat(NOMBRE_100).hasSize(100);
		Usuario u = usuario(comuna("v17-crea"), NOMBRE_100);

		assertThat(usuarios.findById(u.getId()).orElseThrow().getNombre()).isEqualTo(NOMBRE_100);
	}

	@Test
	void actualizarMisDatosConNombreDe100CaracteresConTildesResponde200YLoGuardaCompleto() throws Exception {
		Usuario u = usuario(comuna("v17-actualiza"), "Ana");

		mockMvc.perform(put("/api/auth/mis-datos")
				.header("Authorization", "Bearer " + jwt.generar(u))
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"nombre\":\"" + NOMBRE_100 + "\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.nombre").value(NOMBRE_100));

		usuarios.flush();
		assertThat(usuarios.findById(u.getId()).orElseThrow().getNombre()).isEqualTo(NOMBRE_100);
	}
}
