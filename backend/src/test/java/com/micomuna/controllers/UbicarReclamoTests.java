package com.micomuna.controllers;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.services.DireccionService;
import com.micomuna.entities.Comuna;
import com.micomuna.entities.Reclamo;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.MotivoDescarte;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.Rol;
import com.micomuna.models.CambioDeEstado;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.ReclamoRepository;
import com.micomuna.repositories.TipoReclamoRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.JwtService;
import com.micomuna.security.UsuarioAutenticado;
import com.micomuna.services.CambioDeEstadoService;
import com.micomuna.services.LimiteDeComuna;

import jakarta.persistence.EntityManager;

// MC-75: el personal ubica en el mapa un reclamo que llegó sin punto (PUT /api/panel/reclamos/{numero}/ubicacion), la bandeja
// y el detalle lo marcan "ubicacionAConfirmar" y no se puede asignar a un agente hasta que se ubique.
// Contra la base de desarrollo, dentro de una transacción que se deshace al terminar cada prueba. Nominatim está simulado.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class UbicarReclamoTests {

	private static final String RUTA = "/api/panel/reclamos";
	// Dentro del cuadrado de LimiteComunaTests.POLIGONO (latitud -31.43 a -31.41, longitud -64.20 a -64.18).
	private static final String ADENTRO = "{\"latitud\":-31.4200833,\"longitud\":-64.1887761}";
	private static final String AFUERA = "{\"latitud\":-31.50,\"longitud\":-64.19}";

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private ComunaRepository comunas;
	@Autowired
	private UsuarioRepository usuarios;
	@Autowired
	private ReclamoRepository reclamos;
	@Autowired
	private TipoReclamoRepository tipos;
	@Autowired
	private CambioDeEstadoService cambios;
	@Autowired
	private LimiteDeComuna limiteDeComuna;
	@Autowired
	private JwtService jwt;
	@Autowired
	private EntityManager em;
	@Autowired
	private JdbcTemplate jdbc;
	@MockitoBean
	private DireccionService direcciones;

	private Comuna comunaA;
	private Comuna comunaB;
	private Usuario vecinoA;
	private Usuario agenteA;
	private Usuario adminA;
	private Usuario administrativoA;
	private String tokenAdminA;
	private String tokenAdministrativoA;
	private int contadorUsuarios;

	@BeforeEach
	void preparar() {
		comunaA = comuna("t75-ubicar-a");
		comunaB = comuna("t75-ubicar-b");
		vecinoA = usuario(comunaA, Rol.VECINO, "Vecina Ana");
		agenteA = usuario(comunaA, Rol.AGENTE, "Álvaro Agente");
		adminA = usuario(comunaA, Rol.ADMIN_COMUNA, "Admin Comuna");
		administrativoA = usuario(comunaA, Rol.ADMINISTRATIVO, "Admin Tivo");
		tokenAdminA = jwt.generar(adminA);
		tokenAdministrativoA = jwt.generar(administrativoA);
		when(direcciones.direccionDe(anyLong(), anyDouble(), anyDouble())).thenReturn(Optional.of("Av. Siempreviva 742, Barrio Centro"));
	}

	// ---- Ayudas

	private Comuna comuna(String slug) {
		Comuna c = new Comuna();
		c.setNombre("Salsipuedes");
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		return comunas.saveAndFlush(c);
	}

	private Usuario usuario(Comuna comuna, Rol rol, String nombre) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo("m75-" + (++contadorUsuarios) + "@mail.com");
		u.setNombre(nombre);
		u.setRol(rol);
		u.setClaveHash("hash");
		u.setActivo(true);
		return usuarios.saveAndFlush(u);
	}

	// Un reclamo que llegó sin punto: solo con la referencia que escribió el vecino.
	private Reclamo sinPunto(Comuna comuna, int numero) {
		return reclamo(comuna, numero, false);
	}

	private Reclamo conPunto(Comuna comuna, int numero) {
		return reclamo(comuna, numero, true);
	}

	private Reclamo reclamo(Comuna comuna, int numero, boolean conPunto) {
		Usuario vecino = comuna == comunaA ? vecinoA : usuario(comuna, Rol.VECINO, "Vecino B");
		Reclamo r = new Reclamo();
		r.setComuna(comuna);
		r.setNumero(numero);
		r.setVecino(vecino);
		r.setTipo(tipos.findByCodigo("BACHE").orElseThrow());
		r.setDescripcion("Reclamo " + numero);
		r.setReferencia("Frente a la plaza");
		if (conPunto) {
			r.setLatitud(new BigDecimal("-31.420083"));
			r.setLongitud(new BigDecimal("-64.188776"));
		}
		r.setCreadoEn(Instant.now().minus(10, ChronoUnit.DAYS).plus(numero, ChronoUnit.HOURS));
		reclamos.saveAndFlush(r);
		cambios.registrarAlta(r, vecino);
		return r;
	}

	private void conLimite(Comuna comuna) {
		jdbc.update("update comuna set limite = ?, limite_cargado_en = current_timestamp where id = ?",
				LimiteComunaTests.POLIGONO, comuna.getId());
		limiteDeComuna.invalidar(comuna.getId());
	}

	private void comoAdmin(Runnable accion) {
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
				new UsuarioAutenticado(adminA.getId(), Rol.ADMIN_COMUNA, comunaA.getId()), null, List.of()));
		try {
			accion.run();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	private ResultActions ubicar(int numero, String cuerpo, String token) throws Exception {
		em.flush();
		em.clear();
		return mockMvc.perform(put(RUTA + "/" + numero + "/ubicacion").header("Authorization", "Bearer " + token)
				.contentType("application/json").content(cuerpo));
	}

	private ResultActions ubicar(int numero, String cuerpo) throws Exception {
		return ubicar(numero, cuerpo, tokenAdminA);
	}

	private ResultActions detalle(int numero) throws Exception {
		em.flush();
		em.clear();
		return mockMvc.perform(get(RUTA + "/" + numero).header("Authorization", "Bearer " + tokenAdminA));
	}

	private Map<String, Object> filaEnBase(Reclamo r) {
		return jdbc.queryForMap("select latitud, longitud, direccion, estado, actualizado_en from reclamo where id = ?", r.getId());
	}

	private int filasDeHistorial(Reclamo r) {
		return jdbc.queryForObject("select count(*) from reclamo_estado where id_reclamo = ?", Integer.class, r.getId());
	}

	private ResultActions asignar(int numero, Long idAgente) throws Exception {
		em.flush();
		em.clear();
		return mockMvc.perform(put(RUTA + "/" + numero + "/agente").header("Authorization", "Bearer " + tokenAdminA)
				.contentType("application/json").content("{\"idAgente\":" + idAgente + "}"));
	}

	// ---- ubicacionAConfirmar en la bandeja y en el detalle

	@Test
	void laListaYElDetalleMarcanUbicacionAConfirmarSoloEnLosQueNoTienenPunto() throws Exception {
		sinPunto(comunaA, 1);
		conPunto(comunaA, 2);
		em.flush();
		em.clear();

		mockMvc.perform(get(RUTA).header("Authorization", "Bearer " + tokenAdminA))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.reclamos[?(@.numero==1)].ubicacionAConfirmar").value(hasItem(true)))
				.andExpect(jsonPath("$.reclamos[?(@.numero==2)].ubicacionAConfirmar").value(hasItem(false)));
		detalle(1).andExpect(status().isOk())
				.andExpect(jsonPath("$.ubicacionAConfirmar").value(true))
				.andExpect(jsonPath("$.latitud").doesNotExist())
				.andExpect(jsonPath("$.referencia").value("Frente a la plaza"));
		detalle(2).andExpect(status().isOk())
				.andExpect(jsonPath("$.ubicacionAConfirmar").value(false));
	}

	@Test
	void unReclamoSinPuntoNoApareceEnElMapaNiTienePosiblesDuplicadosPeroElDetalleFunciona() throws Exception {
		sinPunto(comunaA, 1);
		conPunto(comunaA, 2);
		em.flush();
		em.clear();

		mockMvc.perform(get(RUTA + "/mapa").header("Authorization", "Bearer " + tokenAdminA))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.puntos.length()").value(1))
				.andExpect(jsonPath("$.puntos[0].numero").value(2));
		detalle(1).andExpect(status().isOk())
				.andExpect(jsonPath("$.posiblesDuplicados.candidatos.length()").value(0));
	}

	// ---- Ubicar

	@Test
	void ubicarGuardaElPuntoLaDireccionYUnaFilaDeHistorialSinTocarActualizadoEnNiElEstado() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);
		conLimite(comunaA);
		Timestamp antes = (Timestamp) filaEnBase(r).get("ACTUALIZADO_EN");
		int filasAntes = filasDeHistorial(r);

		ubicar(1, ADENTRO).andExpect(status().isNoContent()).andExpect(content().string(""));

		Map<String, Object> fila = filaEnBase(r);
		assertThat((BigDecimal) fila.get("LATITUD")).isEqualByComparingTo("-31.420083");
		assertThat((BigDecimal) fila.get("LONGITUD")).isEqualByComparingTo("-64.188776");
		assertThat(fila.get("DIRECCION")).isEqualTo("Av. Siempreviva 742, Barrio Centro");
		assertThat(fila.get("ESTADO")).isEqualTo("RECIBIDO");
		assertThat(fila.get("ACTUALIZADO_EN")).isEqualTo(antes);
		assertThat(filasDeHistorial(r)).isEqualTo(filasAntes + 1);
		Map<String, Object> ultima = jdbc.queryForMap("""
				select estado_anterior, estado, observacion, id_usuario, id_agente from reclamo_estado
				where id_reclamo = ? order by cambiado_en desc, id desc fetch first 1 rows only
				""", r.getId());
		assertThat(ultima.get("ESTADO_ANTERIOR")).isEqualTo("RECIBIDO");
		assertThat(ultima.get("ESTADO")).isEqualTo("RECIBIDO");
		assertThat(ultima.get("OBSERVACION")).isEqualTo("Ubicó el reclamo en el mapa");
		assertThat(((Number) ultima.get("ID_USUARIO")).longValue()).isEqualTo(adminA.getId());
		assertThat(ultima.get("ID_AGENTE")).isNull();

		detalle(1).andExpect(jsonPath("$.ubicacionAConfirmar").value(false))
				.andExpect(jsonPath("$.latitud").value(-31.420083))
				.andExpect(jsonPath("$.direccion").value("Av. Siempreviva 742, Barrio Centro"));
	}

	@Test
	void elPersonalAdministrativoTambienPuedeUbicar() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);

		ubicar(1, ADENTRO, tokenAdministrativoA).andExpect(status().isNoContent());

		assertThat(filaEnBase(r).get("LATITUD")).isNotNull();
	}

	@Test
	void siElServicioDeDireccionesFallaElReclamoQuedaUbicadoSinDireccion() throws Exception {
		when(direcciones.direccionDe(anyLong(), anyDouble(), anyDouble())).thenReturn(Optional.empty());
		Reclamo r = sinPunto(comunaA, 1);

		ubicar(1, ADENTRO).andExpect(status().isNoContent());

		Map<String, Object> fila = filaEnBase(r);
		assertThat(fila.get("LATITUD")).isNotNull();
		assertThat(fila.get("DIRECCION")).isNull();
	}

	@Test
	void siElClienteDeDireccionesLanzaUnaExcepcionElReclamoQuedaUbicadoIgual() throws Exception {
		when(direcciones.direccionDe(anyLong(), anyDouble(), anyDouble())).thenThrow(new IllegalStateException("se cayó"));
		Reclamo r = sinPunto(comunaA, 1);

		ubicar(1, ADENTRO).andExpect(status().isNoContent());

		assertThat(filaEnBase(r).get("LATITUD")).isNotNull();
	}

	@Test
	void unPuntoFueraDeLaComunaDa400FueraDeComunaYNoCambiaNada() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);
		conLimite(comunaA);
		int filasAntes = filasDeHistorial(r);

		ubicar(1, AFUERA).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("FUERA_DE_COMUNA"));

		assertThat(filaEnBase(r).get("LATITUD")).isNull();
		assertThat(filasDeHistorial(r)).isEqualTo(filasAntes);
	}

	@Test
	void unReclamoQueYaTienePuntoDa409YaUbicadoYNoSeMueve() throws Exception {
		Reclamo r = conPunto(comunaA, 1);
		int filasAntes = filasDeHistorial(r);

		ubicar(1, ADENTRO).andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("YA_UBICADO"));

		assertThat((BigDecimal) filaEnBase(r).get("LATITUD")).isEqualByComparingTo("-31.420083");
		assertThat(filasDeHistorial(r)).isEqualTo(filasAntes);
	}

	@Test
	void unReclamoCerradoDa409ReclamoCerrado() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);
		comoAdmin(() -> cambios.cambiar(1, CambioDeEstado.descartar(MotivoDescarte.OTRO, "No corresponde", null), adminA.getId()));

		ubicar(1, ADENTRO).andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("RECLAMO_CERRADO"));

		assertThat(filaEnBase(r).get("LATITUD")).isNull();
	}

	@Test
	void unReclamoDeOtraComunaOInexistenteDa404() throws Exception {
		Reclamo deB = sinPunto(comunaB, 1);

		ubicar(1, ADENTRO).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.codigo").value("NO_ENCONTRADO"));
		ubicar(99, ADENTRO).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.codigo").value("NO_ENCONTRADO"));

		assertThat(filaEnBase(deB).get("LATITUD")).isNull();
	}

	@Test
	void elVecinoElAgenteYSinSesionNoPuedenUbicar() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);

		ubicar(1, ADENTRO, jwt.generar(vecinoA)).andExpect(status().isForbidden())
				.andExpect(jsonPath("$.codigo").value("ACCESO_DENEGADO"));
		ubicar(1, ADENTRO, jwt.generar(agenteA)).andExpect(status().isForbidden());
		em.flush();
		em.clear();
		mockMvc.perform(put(RUTA + "/1/ubicacion").contentType("application/json").content(ADENTRO))
				.andExpect(status().isUnauthorized());

		assertThat(filaEnBase(r).get("LATITUD")).isNull();
	}

	@Test
	void sinLatitudOLongitudOFueraDeRangoDa400Validacion() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);

		ubicar(1, "{\"latitud\":-31.42}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("VALIDACION"))
				.andExpect(jsonPath("$.errores.longitud").exists());
		ubicar(1, "{\"longitud\":-64.18}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.errores.latitud").exists());
		ubicar(1, "{\"latitud\":91,\"longitud\":-64.18}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("VALIDACION"));
		ubicar(1, "{\"latitud\":-31.4,\"longitud\":-181}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.codigo").value("VALIDACION"));
		ubicar(1, "{}").andExpect(status().isBadRequest());

		assertThat(filaEnBase(r).get("LATITUD")).isNull();
	}

	// ---- Asignar

	@Test
	void asignarUnReclamoSinPuntoDa409UbicacionAConfirmarYDespuesDeUbicarloSePuedeAsignar() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);

		asignar(1, agenteA.getId()).andExpect(status().isConflict())
				.andExpect(jsonPath("$.codigo").value("UBICACION_A_CONFIRMAR"));
		assertThat(filaEnBase(r).get("ESTADO")).isEqualTo("RECIBIDO");

		ubicar(1, ADENTRO).andExpect(status().isNoContent());
		asignar(1, agenteA.getId()).andExpect(status().isOk())
				.andExpect(jsonPath("$.estado").value("ASIGNADO"))
				.andExpect(jsonPath("$.ubicacionAConfirmar").value(false));
	}

	@Test
	void elCambioDeEstadoEnLoteOmiteLosReclamosSinPuntoConUbicacionAConfirmar() throws Exception {
		Reclamo sin = sinPunto(comunaA, 1);
		conPunto(comunaA, 2);
		em.flush();
		em.clear();

		mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(RUTA + "/cambios-de-estado")
				.header("Authorization", "Bearer " + tokenAdminA).contentType("application/json")
				.content("{\"numeros\":[1,2],\"estado\":\"ASIGNADO\",\"idAgente\":" + agenteA.getId() + "}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.aplicados[0]").value(2))
				.andExpect(jsonPath("$.omitidos[0].numero").value(1))
				.andExpect(jsonPath("$.omitidos[0].codigo").value("UBICACION_A_CONFIRMAR"))
				.andExpect(jsonPath("$.omitidos[0].motivo").value(org.hamcrest.Matchers.containsString("Ubicá el reclamo en el mapa para poder asignarlo")));
		assertThat(filaEnBase(sin).get("ESTADO")).isEqualTo("RECIBIDO");
	}

	@Test
	void elVecinoVeSuReclamoSinPuntoConLatitudYLongitudVacias() throws Exception {
		sinPunto(comunaA, 1);
		em.flush();
		em.clear();

		mockMvc.perform(get("/api/reclamos/mios/1").header("Authorization", "Bearer " + jwt.generar(vecinoA)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.latitud").doesNotExist())
				.andExpect(jsonPath("$.longitud").doesNotExist())
				.andExpect(jsonPath("$.referencia").value("Frente a la plaza"));
	}

	@Test
	void cambiarElEstadoAAsignadoSinPuntoTambienSeRechaza() throws Exception {
		Reclamo r = sinPunto(comunaA, 1);

		org.junit.jupiter.api.Assertions.assertThrows(com.micomuna.exceptions.UbicacionAConfirmarException.class,
				() -> comoAdmin(() -> cambios.cambiar(1, CambioDeEstado.asignar(agenteA.getId()), adminA.getId())));

		assertThat(filaEnBase(r).get("ESTADO")).isEqualTo("RECIBIDO");
	}
}
