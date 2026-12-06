package com.micomuna.controllers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.micomuna.entities.Comuna;
import com.micomuna.enums.ColorComuna;
import com.micomuna.enums.Provincia;
import com.micomuna.repositories.ComunaRepository;

// MC-100: listado público de comunas activas para la página de inicio. La base puede tener otras comunas (datos de
// demostración), así que cada prueba mira solo las suyas, que llevan el prefijo "t100-".
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ListadoDeComunasTests {

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private ComunaRepository comunas;

	@Autowired
	private ObjectMapper json;

	private Comuna guardar(String nombre, String slug, boolean activa) {
		Comuna c = new Comuna();
		c.setNombre(nombre);
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		c.setActiva(activa);
		c.setColor(ColorComuna.BOSQUE);
		c.setDepartamento("Departamento Colón");
		c.setTelefono("543543123456");
		c.setWhatsapp("5493543123456");
		return comunas.saveAndFlush(c);
	}

	private List<JsonNode> listar() throws Exception {
		// Sin token: el listado es público.
		String cuerpo = mockMvc.perform(get("/api/comunas")).andExpect(status().isOk())
				.andReturn().getResponse().getContentAsString();
		List<JsonNode> mias = new ArrayList<>();
		for (JsonNode fila : json.readTree(cuerpo)) {
			if (fila.get("slug").asText().startsWith("t100-")) {
				mias.add(fila);
			}
		}
		return mias;
	}

	@Test
	void devuelveSoloLasActivasSinTokenYNoMuestraLasInactivas() throws Exception {
		guardar("Activa", "t100-activa", true);
		guardar("Inactiva", "t100-inactiva", false);

		List<JsonNode> filas = listar();

		assertThat(filas).hasSize(1);
		assertThat(filas.get(0).get("slug").asText()).isEqualTo("t100-activa");
	}

	@Test
	void traeSoloLosCincoCamposDelResumen() throws Exception {
		guardar("Salsipuedes", "t100-campos", true);

		JsonNode fila = listar().get(0);

		assertThat(fila.fieldNames()).toIterable()
				.containsExactlyInAnyOrder("nombre", "slug", "provincia", "color", "tieneLogo");
		assertThat(fila.get("nombre").asText()).isEqualTo("Salsipuedes");
		assertThat(fila.get("provincia").asText()).isEqualTo("Córdoba");
		assertThat(fila.get("color").asText()).isEqualTo("BOSQUE");
		assertThat(fila.get("tieneLogo").asBoolean()).isFalse();
	}

	@Test
	void ordenaPorNombreEnEspanolSinDistinguirMayusculasNiTildes() throws Exception {
		guardar("Zapala", "t100-z", true);
		guardar("álamo", "t100-a", true);
		guardar("Bella Vista", "t100-b", true);
		guardar("ñandú", "t100-n", true);
		guardar("Nogoyá", "t100-no", true);

		List<String> nombres = listar().stream().map(f -> f.get("nombre").asText()).toList();

		assertThat(nombres).containsExactly("álamo", "Bella Vista", "Nogoyá", "ñandú", "Zapala");
	}
}
