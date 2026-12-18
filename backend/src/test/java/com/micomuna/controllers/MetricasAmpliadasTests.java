package com.micomuna.controllers;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.constants.Fechas;
import com.micomuna.entities.Comuna;
import com.micomuna.entities.Reclamo;
import com.micomuna.entities.SugerenciaIa;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.MotivoDescarte;
import com.micomuna.enums.PrioridadIa;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.ProveedorIa;
import com.micomuna.enums.Rol;
import com.micomuna.models.CambioDeEstado;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.ReclamoRepository;
import com.micomuna.repositories.SugerenciaIaRepository;
import com.micomuna.repositories.TipoReclamoRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.JwtService;
import com.micomuna.security.UsuarioAutenticado;
import com.micomuna.services.CambioDeEstadoService;
import com.micomuna.enums.EstadoReclamo;

import jakarta.persistence.EntityManager;

// MC-102: lo que se sumó a las métricas del panel (período anterior, medianas, pendientes, resolución por tipo, descartes, agentes
// e IA). "Hoy" está fijo (miércoles 25/11/2026, 10:00 hora argentina). Las fechas de cada paso del historial se escriben a mano
// para que las medianas salgan de números exactos. Casi todas las pruebas usan el rango 2/11 a 15/11 (14 días): el anterior es
// del 19/10 al 1/11.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class MetricasAmpliadasTests {

	@TestConfiguration
	static class RelojFijo {
		@Bean
		@Primary
		Clock relojDePrueba() {
			return Clock.fixed(Instant.parse("2026-11-25T13:00:00Z"), Fechas.ARGENTINA);
		}
	}

	private static final String RUTA = "/api/panel/metricas";
	private static final String RANGO = "?desde=2026-11-02&hasta=2026-11-15";
	private static final Instant AHORA = Instant.parse("2026-11-25T13:00:00Z");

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
	private SugerenciaIaRepository sugerencias;
	@Autowired
	private CambioDeEstadoService cambios;
	@Autowired
	private JwtService jwt;
	@Autowired
	private EntityManager em;
	@Autowired
	private JdbcTemplate jdbc;

	private Comuna comunaA;
	private Comuna comunaB;
	private Usuario vecinoA;
	private Usuario vecinoB;
	private Usuario adminA;
	private Usuario adminB;
	private Usuario administrativoA;
	private Usuario carla;
	private int contadorUsuarios;
	private int contadorReclamos;

	@BeforeEach
	void preparar() {
		comunaA = comuna("t102-metricas-a");
		comunaB = comuna("t102-metricas-b");
		vecinoA = usuario(comunaA, Rol.VECINO, "Vecina A");
		vecinoB = usuario(comunaB, Rol.VECINO, "Vecina B");
		adminA = usuario(comunaA, Rol.ADMIN_COMUNA, "Admin A");
		adminB = usuario(comunaB, Rol.ADMIN_COMUNA, "Admin B");
		administrativoA = usuario(comunaA, Rol.ADMINISTRATIVO, "Administrativo A");
		carla = usuario(comunaA, Rol.AGENTE, "Carla");
	}

	// ---- Ayudas

	private Comuna comuna(String slug) {
		Comuna c = new Comuna();
		c.setNombre("Comuna de prueba");
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		return comunas.saveAndFlush(c);
	}

	private Usuario usuario(Comuna comuna, Rol rol, String nombre) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo("m102-" + (++contadorUsuarios) + "@mail.com");
		u.setNombre(nombre);
		u.setRol(rol);
		u.setClaveHash("hash");
		u.setActivo(true);
		return usuarios.saveAndFlush(u);
	}

	private static Instant ba(String fechaHora) {
		return LocalDateTime.parse(fechaHora).atZone(Fechas.ARGENTINA).toInstant();
	}

	// "Hace `dias` días completos y `menosSegundos` segundos menos": por ejemplo hace(3, 1) es un segundo después del corte de 3 días.
	private static Instant hace(long dias, long menosSegundos) {
		return AHORA.minus(Duration.ofDays(dias)).plusSeconds(menosSegundos);
	}

	private Reclamo reclamo(Comuna comuna, String tipo, Instant creadoEn) {
		Reclamo r = new Reclamo();
		r.setComuna(comuna);
		r.setNumero(++contadorReclamos);
		Usuario vecino = comuna == comunaA ? vecinoA : vecinoB;
		r.setVecino(vecino);
		r.setTipo(tipos.findByCodigo(tipo).orElseThrow());
		r.setDescripcion("Reclamo " + contadorReclamos);
		r.setLatitud(new BigDecimal("-31.420083"));
		r.setLongitud(new BigDecimal("-64.188776"));
		r.setCreadoEn(creadoEn);
		reclamos.saveAndFlush(r);
		cambios.registrarAlta(r, vecino);
		return r;
	}

	private Reclamo reclamo(String tipo, String creadoEnBa) {
		return reclamo(comunaA, tipo, ba(creadoEnBa));
	}

	private void cambiar(Reclamo r, CambioDeEstado cambio, Usuario quien) {
		Comuna comuna = r.getComuna();
		Usuario admin = comuna == comunaA ? adminA : adminB;
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
				new UsuarioAutenticado(admin.getId(), Rol.ADMIN_COMUNA, comuna.getId()), null, List.of()));
		try {
			cambios.cambiar(r.getNumero(), cambio, quien.getId());
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	// Un cambio con la fecha de la última fila del historial puesta a mano (se guarda en hora UTC, como la aplicación).
	private void cambiarEn(Reclamo r, CambioDeEstado cambio, Usuario quien, String fechaHoraBa) {
		cambiar(r, cambio, quien);
		em.flush();
		jdbc.update("update reclamo_estado set cambiado_en = ? where id = (select max(id) from reclamo_estado where id_reclamo = ?)",
				Timestamp.valueOf(LocalDateTime.ofInstant(ba(fechaHoraBa), ZoneOffset.UTC)), r.getId());
	}

	private void asignar(Reclamo r, Usuario agente, String fechaBa) {
		cambiarEn(r, CambioDeEstado.asignar(agente.getId()), r.getComuna() == comunaA ? adminA : adminB, fechaBa);
	}

	// Cambia el agente de un reclamo que ya está ASIGNADO (deja otra fila ASIGNADO en el historial).
	private void reasignar(Reclamo r, Usuario agente, String fechaBa) {
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
				new UsuarioAutenticado(adminA.getId(), Rol.ADMIN_COMUNA, comunaA.getId()), null, List.of()));
		try {
			cambios.asignarAgente(r.getNumero(), agente.getId(), adminA.getId());
		} finally {
			SecurityContextHolder.clearContext();
		}
		em.flush();
		jdbc.update("update reclamo_estado set cambiado_en = ? where id = (select max(id) from reclamo_estado where id_reclamo = ?)",
				Timestamp.valueOf(LocalDateTime.ofInstant(ba(fechaBa), ZoneOffset.UTC)), r.getId());
	}

	private void repararEn(Reclamo r, Usuario agente, String fechaBa) {
		cambiarEn(r, CambioDeEstado.a(EstadoReclamo.EN_REPARACION), agente, fechaBa);
	}

	private void resolverEn(Reclamo r, Usuario quien, String fechaBa) {
		cambiarEn(r, CambioDeEstado.resolver("Listo"), quien, fechaBa);
	}

	// ASIGNADO -> EN_REPARACION -> RESUELTO, con la fecha de cada paso. El agente es quien repara y resuelve.
	private void recorrer(Reclamo r, Usuario agente, String asignadoBa, String reparandoBa, String resueltoBa) {
		asignar(r, agente, asignadoBa);
		repararEn(r, agente, reparandoBa);
		resolverEn(r, agente, resueltoBa);
	}

	private void descartarEn(Reclamo r, MotivoDescarte motivo, Integer original, String fechaBa) {
		cambiarEn(r, CambioDeEstado.descartar(motivo, original == null ? "No corresponde" : null, original), adminA, fechaBa);
	}

	private ResultActions pedir(String consulta, Usuario quien) throws Exception {
		em.flush();
		em.clear();
		return mockMvc.perform(get(RUTA + consulta).header("Authorization", "Bearer " + jwt.generar(quien)));
	}

	private ResultActions pedir(String consulta) throws Exception {
		return pedir(consulta, adminA);
	}

	// ---- Período anterior y tasa de resolución

	@Test
	void elPeriodoAnteriorEsElInmediatoDelMismoLargoYLaTasaSaleDeResueltosSobreCreados() throws Exception {
		// Período actual (2/11 al 15/11): tres creados. Resueltos: c1, p1 (creado antes) y p3 (resuelto en el primer instante).
		Reclamo c1 = reclamo("BACHE", "2026-11-03T00:00:00");
		recorrer(c1, carla, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-10T00:00:00");
		reclamo("LUZ", "2026-11-04T10:00:00");
		reclamo("LUZ", "2026-11-05T10:00:00");
		Reclamo p1 = reclamo("AGUA", "2026-10-20T00:00:00");
		recorrer(p1, carla, "2026-10-25T00:00:00", "2026-10-26T00:00:00", "2026-11-12T00:00:00");
		Reclamo p3 = reclamo("BACHE", "2026-11-01T23:59:59");
		recorrer(p3, carla, "2026-11-02T00:00:00", "2026-11-02T00:00:00", "2026-11-02T00:00:00");
		// Período anterior (19/10 al 1/11): creados p1, p2 y p3 (y p0, un segundo antes, que queda afuera). Resuelto solo p2.
		Reclamo p2 = reclamo("BACHE", "2026-10-25T10:00:00");
		recorrer(p2, carla, "2026-10-26T10:00:00", "2026-10-27T10:00:00", "2026-10-30T10:00:00");
		reclamo("OTRO", "2026-10-18T23:59:59");

		pedir(RANGO).andExpect(status().isOk())
				.andExpect(jsonPath("$.reclamosDelPeriodo").value(3))
				.andExpect(jsonPath("$.resueltos").value(3))
				.andExpect(jsonPath("$.tasaResolucion").value(100.0))
				// Tiempos hasta resolver: c1 7 días, p1 23 días, p3 un segundo (0,0). Mediana: 7,0.
				.andExpect(jsonPath("$.medianaDiasHastaResolver").value(7.0))
				// Primeras asignaciones del período: c1 (1 día) y p3 (un segundo). Mediana de dos: 0,5.
				.andExpect(jsonPath("$.medianaDiasHastaAsignar").value(0.5))
				.andExpect(jsonPath("$.anterior.desde").value("2026-10-19"))
				.andExpect(jsonPath("$.anterior.hasta").value("2026-11-01"))
				.andExpect(jsonPath("$.anterior.reclamosDelPeriodo").value(3))
				.andExpect(jsonPath("$.anterior.resueltos").value(1))
				.andExpect(jsonPath("$.anterior.tasaResolucion").value(33.3))
				.andExpect(jsonPath("$.anterior.medianaDiasHastaResolver").value(5.0))
				// Primeras asignaciones del anterior: p1 (5 días) y p2 (1 día). Mediana: 3,0.
				.andExpect(jsonPath("$.anterior.medianaDiasHastaAsignar").value(3.0))
				.andExpect(jsonPath("$.tiempoPromedioResolucionHoras").exists());
	}

	@Test
	void unPeriodoDeUnSoloDiaComparaConElDiaAnterior() throws Exception {
		reclamo("BACHE", "2026-11-11T08:00:00");
		reclamo("BACHE", "2026-11-10T23:59:59");
		reclamo("BACHE", "2026-11-10T00:00:00");
		reclamo("BACHE", "2026-11-09T23:59:59");

		pedir("?desde=2026-11-11&hasta=2026-11-11").andExpect(jsonPath("$.reclamosDelPeriodo").value(1))
				.andExpect(jsonPath("$.anterior.desde").value("2026-11-10"))
				.andExpect(jsonPath("$.anterior.hasta").value("2026-11-10"))
				.andExpect(jsonPath("$.anterior.reclamosDelPeriodo").value(2));
	}

	@Test
	void sinDatosLaTasaYLasMedianasSonNullYNoHayDivisionPorCero() throws Exception {
		pedir(RANGO).andExpect(status().isOk())
				.andExpect(jsonPath("$.tasaResolucion").value(nullValue()))
				.andExpect(jsonPath("$.medianaDiasHastaAsignar").value(nullValue()))
				.andExpect(jsonPath("$.medianaDiasHastaResolver").value(nullValue()))
				.andExpect(jsonPath("$.anterior.reclamosDelPeriodo").value(0))
				.andExpect(jsonPath("$.anterior.resueltos").value(0))
				.andExpect(jsonPath("$.anterior.tasaResolucion").value(nullValue()))
				.andExpect(jsonPath("$.anterior.medianaDiasHastaAsignar").value(nullValue()))
				.andExpect(jsonPath("$.anterior.medianaDiasHastaResolver").value(nullValue()));
	}

	@Test
	void laTasaPuedePasarDe100PorqueSeResuelvenReclamosDeAntes() throws Exception {
		Reclamo viejo = reclamo("BACHE", "2026-10-01T00:00:00");
		recorrer(viejo, carla, "2026-10-02T00:00:00", "2026-10-03T00:00:00", "2026-11-05T00:00:00");
		reclamo("BACHE", "2026-11-06T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.reclamosDelPeriodo").value(1)).andExpect(jsonPath("$.resueltos").value(1))
				.andExpect(jsonPath("$.tasaResolucion").value(100.0));
		// Un período con resueltos pero sin creados: la tasa queda vacía.
		pedir("?desde=2026-11-04&hasta=2026-11-05").andExpect(jsonPath("$.reclamosDelPeriodo").value(0))
				.andExpect(jsonPath("$.resueltos").value(1)).andExpect(jsonPath("$.tasaResolucion").value(nullValue()));
	}

	// ---- Medianas hasta asignar y hasta resolver

	@Test
	void laMedianaHastaAsignarUsaLaPrimeraAsignacionConCantidadImparYPar() throws Exception {
		Usuario otro = usuario(comunaA, Rol.AGENTE, "Otro");
		// Creados el 3/11 a las 00:00. Primera asignación a 1, 3 y 7 días: mediana impar = 3,0.
		Reclamo a = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(a, carla, "2026-11-04T00:00:00");
		Reclamo b = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(b, carla, "2026-11-06T00:00:00");
		Reclamo c = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(c, carla, "2026-11-10T00:00:00");
		// Una reasignación posterior no mueve la primera asignación (a se reasigna el 12 y sigue contando 1 día).
		reasignar(a, otro, "2026-11-12T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.medianaDiasHastaAsignar").value(3.0));

		// Con un cuarto (2,5 días) son cuatro: 1; 2,5; 3; 7 -> mediana par = 2,75 -> 2,8.
		Reclamo d = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(d, carla, "2026-11-05T12:00:00");
		pedir(RANGO).andExpect(jsonPath("$.medianaDiasHastaAsignar").value(2.8));
	}

	@Test
	void laPrimeraAsignacionDeAntesDelPeriodoNoCuentaEnElPeriodoSiSeReasignaDentro() throws Exception {
		Usuario otro = usuario(comunaA, Rol.AGENTE, "Otro");
		Reclamo a = reclamo("BACHE", "2026-10-20T00:00:00");
		asignar(a, carla, "2026-10-22T00:00:00");
		reasignar(a, otro, "2026-11-05T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.medianaDiasHastaAsignar").value(nullValue()))
				.andExpect(jsonPath("$.anterior.medianaDiasHastaAsignar").value(2.0));
	}

	@Test
	void laMedianaHastaResolverUsaLaUltimaResolucionConCantidadImparYPar() throws Exception {
		// Creados el 3/11 a las 00:00; resueltos a los 1, 2 y 6 días: mediana impar = 2,0.
		Reclamo a = reclamo("BACHE", "2026-11-03T00:00:00");
		recorrer(a, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-04T00:00:00");
		Reclamo b = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(b, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-05T00:00:00");
		Reclamo c = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(c, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-09T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.medianaDiasHastaResolver").value(2.0));

		// Un cuarto a los 10 días: 1; 2; 6; 10 -> mediana par = 4,0.
		Reclamo d = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(d, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-13T00:00:00");
		pedir(RANGO).andExpect(jsonPath("$.medianaDiasHastaResolver").value(4.0));
	}

	// ---- Pendientes de hoy

	@Test
	void pendientesPorEstadoYPorAntiguedadConLosBordesDeCadaTramo() throws Exception {
		// Antigüedad en días completos desde la creación hasta hoy (25/11 a las 10:00): 2d 23:59:59 es 2; 3d justos es 3; etc.
		reclamo(comunaA, "BACHE", hace(3, 1)); // RECIBIDO, 2 días -> 0-2
		reclamo(comunaA, "BACHE", hace(3, 0)); // RECIBIDO, 3 días -> 3-7
		Reclamo asignado7 = reclamo(comunaA, "LUZ", hace(8, 1)); // ASIGNADO, 7 días -> 3-7
		cambiar(asignado7, CambioDeEstado.asignar(carla.getId()), adminA);
		Reclamo asignado8 = reclamo(comunaA, "LUZ", hace(8, 0)); // ASIGNADO, 8 días -> 8-30
		cambiar(asignado8, CambioDeEstado.asignar(carla.getId()), adminA);
		Reclamo repara30 = reclamo(comunaA, "AGUA", hace(31, 1)); // EN_REPARACION, 30 días -> 8-30
		cambiar(repara30, CambioDeEstado.asignar(carla.getId()), adminA);
		cambiar(repara30, CambioDeEstado.a(EstadoReclamo.EN_REPARACION), carla);
		Reclamo repara31 = reclamo(comunaA, "AGUA", hace(31, 0)); // EN_REPARACION, 31 días -> más de 30
		cambiar(repara31, CambioDeEstado.asignar(carla.getId()), adminA);
		cambiar(repara31, CambioDeEstado.a(EstadoReclamo.EN_REPARACION), carla);
		// Lo que no es pendiente: resuelto, descartado y un pendiente de otra comuna (más viejo que todos).
		Reclamo resuelto = reclamo(comunaA, "OTRO", hace(40, 0));
		recorrer(resuelto, carla, "2026-10-01T00:00:00", "2026-10-02T00:00:00", "2026-10-03T00:00:00");
		Reclamo descartado = reclamo(comunaA, "OTRO", hace(50, 0));
		cambiar(descartado, CambioDeEstado.descartar(MotivoDescarte.OTRO, "No", null), adminA);
		reclamo(comunaB, "BACHE", hace(100, 0));

		// No depende del rango pedido: el mismo resultado con el rango por defecto y con uno de 2025.
		for (String consulta : List.of("", "?desde=2025-01-01&hasta=2025-01-31")) {
			pedir(consulta).andExpect(status().isOk())
					.andExpect(jsonPath("$.pendientes.porEstado.RECIBIDO").value(2))
					.andExpect(jsonPath("$.pendientes.porEstado.ASIGNADO").value(2))
					.andExpect(jsonPath("$.pendientes.porEstado.EN_REPARACION").value(2))
					.andExpect(jsonPath("$.pendientes.porAntiguedad[*].tramo", contains("0-2", "3-7", "8-30", "MAS_30")))
					.andExpect(jsonPath("$.pendientes.porAntiguedad[*].cantidad", contains(1, 2, 2, 1)))
					.andExpect(jsonPath("$.pendientes.masAntiguo.numero").value(repara31.getNumero()))
					.andExpect(jsonPath("$.pendientes.masAntiguo.estado").value("EN_REPARACION"))
					.andExpect(jsonPath("$.pendientes.masAntiguo.dias").value(31));
		}
	}

	@Test
	void sinPendientesLosCuatroTramosVanEnCeroYElMasAntiguoEsNull() throws Exception {
		Reclamo resuelto = reclamo("BACHE", "2026-11-03T00:00:00");
		recorrer(resuelto, carla, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-06T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.pendientes.porEstado.RECIBIDO").value(0))
				.andExpect(jsonPath("$.pendientes.porEstado.ASIGNADO").value(0))
				.andExpect(jsonPath("$.pendientes.porEstado.EN_REPARACION").value(0))
				.andExpect(jsonPath("$.pendientes.porAntiguedad", hasSize(4)))
				.andExpect(jsonPath("$.pendientes.porAntiguedad[*].tramo", contains("0-2", "3-7", "8-30", "MAS_30")))
				.andExpect(jsonPath("$.pendientes.porAntiguedad[*].cantidad", contains(0, 0, 0, 0)))
				.andExpect(jsonPath("$.pendientes.masAntiguo").value(nullValue()));
	}

	// ---- Resolución por tipo

	@Test
	void laResolucionPorTipoTraeLosSeisTiposConSuMedianaYNullDondeNoHubo() throws Exception {
		List<String> codigos = tipos.findAllByOrderByOrdenAsc().stream().map(t -> t.getCodigo()).toList();
		// BACHE: resueltos a 1, 2 y 6 días (mediana 2,0). Uno resuelto fuera del rango no cuenta.
		for (String dia : List.of("2026-11-04", "2026-11-05", "2026-11-09")) {
			Reclamo r = reclamo("BACHE", "2026-11-03T00:00:00");
			recorrer(r, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", dia + "T00:00:00");
		}
		Reclamo fuera = reclamo("BACHE", "2026-11-03T00:00:00");
		recorrer(fuera, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-16T00:00:00");
		// LUZ: dos resueltos a 1 y 2 días (mediana par 1,5).
		Reclamo l1 = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(l1, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-04T00:00:00");
		Reclamo l2 = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(l2, carla, "2026-11-03T06:00:00", "2026-11-03T12:00:00", "2026-11-05T00:00:00");
		// Un tipo con reclamos pero sin resueltos.
		reclamo("BASURA", "2026-11-03T00:00:00");

		pedir(RANGO).andExpect(jsonPath("$.resolucionPorTipo", hasSize(6)))
				.andExpect(jsonPath("$.resolucionPorTipo[*].tipo", contains(codigos.toArray())))
				.andExpect(jsonPath("$.resolucionPorTipo[0].tipo").value("BACHE"))
				.andExpect(jsonPath("$.resolucionPorTipo[0].tipoNombre").exists())
				.andExpect(jsonPath("$.resolucionPorTipo[0].resueltos").value(3))
				.andExpect(jsonPath("$.resolucionPorTipo[0].medianaDias").value(2.0))
				.andExpect(jsonPath("$.resolucionPorTipo[1].tipo").value("LUZ"))
				.andExpect(jsonPath("$.resolucionPorTipo[1].resueltos").value(2))
				.andExpect(jsonPath("$.resolucionPorTipo[1].medianaDias").value(1.5))
				.andExpect(jsonPath("$.resolucionPorTipo[2].resueltos").value(0))
				.andExpect(jsonPath("$.resolucionPorTipo[2].medianaDias").value(nullValue()))
				.andExpect(jsonPath("$.resolucionPorTipo[5].resueltos").value(0))
				.andExpect(jsonPath("$.resolucionPorTipo[5].medianaDias").value(nullValue()));
	}

	// ---- Descartes por motivo

	@Test
	void losDescartesVanPorMotivoSegunCuandoPasaronADescartadoYIncluyenLosMotivosEnCero() throws Exception {
		Reclamo original = reclamo("BACHE", "2026-11-01T00:00:00");
		// Descartado en el período aunque se creó antes del rango.
		descartarEn(reclamo("BACHE", "2026-10-20T00:00:00"), MotivoDescarte.OTRO, null, "2026-11-05T00:00:00");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.OTRO, null, "2026-11-08T00:00:00");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.NO_ES_DE_LA_COMUNA, null, "2026-11-15T23:59:59");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.DUPLICADO, original.getNumero(), "2026-11-02T00:00:00");
		// Fuera del rango por un segundo, de un lado y del otro.
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.NO_SE_PUEDE_ATENDER, null, "2026-11-16T00:00:00");
		descartarEn(reclamo("BACHE", "2026-10-03T00:00:00"), MotivoDescarte.OTRO, null, "2026-11-01T23:59:59");

		pedir(RANGO).andExpect(jsonPath("$.descartesPorMotivo", hasSize(4)))
				.andExpect(jsonPath("$.descartesPorMotivo[*].motivo",
						contains("DUPLICADO", "NO_ES_DE_LA_COMUNA", "NO_SE_PUEDE_ATENDER", "OTRO")))
				.andExpect(jsonPath("$.descartesPorMotivo[*].motivoNombre",
						contains("Duplicado", "No es de la comuna", "No se puede atender", "Otro motivo")))
				.andExpect(jsonPath("$.descartesPorMotivo[*].cantidad", contains(1, 1, 0, 2)));
		// Sin descartes: los cuatro motivos, en 0.
		pedir("?desde=2025-01-01&hasta=2025-01-31").andExpect(jsonPath("$.descartesPorMotivo", hasSize(4)))
				.andExpect(jsonPath("$.descartesPorMotivo[*].cantidad", contains(0, 0, 0, 0)));
	}

	// ---- Por agente

	@Test
	void porAgenteTraeSoloLosActivosPorNombreConLoQueTieneEnCursoYLoQueResolvio() throws Exception {
		Usuario ana = usuario(comunaA, Rol.AGENTE, "Ana");
		Usuario beto = usuario(comunaA, Rol.AGENTE, "beto");
		Usuario alicia = usuario(comunaA, Rol.AGENTE, "Alicia");

		// En curso hoy: Ana tiene dos (uno asignado y uno en reparación); beto, uno en reparación.
		asignar(reclamo("BACHE", "2026-11-03T00:00:00"), ana, "2026-11-04T00:00:00");
		Reclamo enReparacionAna = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(enReparacionAna, ana, "2026-11-04T00:00:00");
		repararEn(enReparacionAna, ana, "2026-11-05T00:00:00");
		Reclamo enReparacionBeto = reclamo("BACHE", "2026-11-03T00:00:00");
		asignar(enReparacionBeto, beto, "2026-11-04T00:00:00");
		repararEn(enReparacionBeto, beto, "2026-11-05T00:00:00");

		// Resueltos de Ana en el período: reparación de 1 y 2 días (mediana 1,5). Otro resuelto el 16 (fuera) y uno del 20/10.
		Reclamo r1 = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(r1, ana, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-06T00:00:00");
		Reclamo r2 = reclamo("LUZ", "2026-11-03T00:00:00");
		recorrer(r2, ana, "2026-11-04T00:00:00", "2026-11-07T00:00:00", "2026-11-09T00:00:00");
		recorrer(reclamo("LUZ", "2026-11-03T00:00:00"), ana, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-16T00:00:00");
		recorrer(reclamo("LUZ", "2026-10-03T00:00:00"), ana, "2026-10-04T00:00:00", "2026-10-05T00:00:00", "2026-10-20T00:00:00");
		// Resuelto de beto: media jornada de reparación (0,5).
		recorrer(reclamo("LUZ", "2026-11-03T00:00:00"), beto, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-05T12:00:00");
		// Resuelto de alguien que después quedó inactivo: no aparece. Y uno resuelto por el administrador: no es de ningún agente.
		recorrer(reclamo("LUZ", "2026-11-03T00:00:00"), alicia, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-06T00:00:00");
		alicia.setActivo(false);
		usuarios.saveAndFlush(alicia);
		Reclamo delAdmin = reclamo("LUZ", "2026-11-03T00:00:00");
		asignar(delAdmin, carla, "2026-11-04T00:00:00");
		repararEn(delAdmin, carla, "2026-11-05T00:00:00");
		resolverEn(delAdmin, adminA, "2026-11-06T00:00:00");
		// Un agente de otra comuna con trabajo en curso: no aparece.
		Usuario zoe = usuario(comunaB, Rol.AGENTE, "Zoe");
		asignar(reclamo(comunaB, "BACHE", ba("2026-11-03T00:00:00")), zoe, "2026-11-04T00:00:00");

		// Orden por nombre sin distinguir mayúsculas: Ana, beto, Carla.
		pedir(RANGO).andExpect(jsonPath("$.porAgente[*].nombre", contains("Ana", "beto", "Carla")))
				.andExpect(jsonPath("$.porAgente[0].id").value(ana.getId()))
				.andExpect(jsonPath("$.porAgente[0].enCurso").value(2))
				.andExpect(jsonPath("$.porAgente[0].resueltos").value(2))
				.andExpect(jsonPath("$.porAgente[0].medianaDiasReparacion").value(1.5))
				.andExpect(jsonPath("$.porAgente[1].enCurso").value(1))
				.andExpect(jsonPath("$.porAgente[1].resueltos").value(1))
				.andExpect(jsonPath("$.porAgente[1].medianaDiasReparacion").value(0.5))
				// Carla tiene un reclamo resuelto por el administrador (no suyo) y nada en curso.
				.andExpect(jsonPath("$.porAgente[2].enCurso").value(0))
				.andExpect(jsonPath("$.porAgente[2].resueltos").value(0))
				.andExpect(jsonPath("$.porAgente[2].medianaDiasReparacion").value(nullValue()));
	}

	// ---- Precisión de la IA

	private SugerenciaIa sugerir(Reclamo r, String tipo, PrioridadIa prioridad) {
		return sugerencias.save(SugerenciaIa.hecha(r.getComuna().getId(), r.getId(), ProveedorIa.CLAUDE, "modelo", tipo, prioridad,
				"Porque sí", null, null));
	}

	private void fijarPrioridad(Reclamo r, PrioridadIa prioridad) {
		r.setPrioridad(prioridad);
		r.setUsuarioPrioridad(r.getComuna() == comunaA ? administrativoA : adminB);
		r.setPrioridadFijadaEn(Instant.parse("2026-11-20T12:00:00Z"));
		reclamos.saveAndFlush(r);
	}

	@Test
	void laPrecisionDeLaIaSaleDeLoQueDecidioElPersonalSobreLosCreadosDelPeriodo() throws Exception {
		// Tipo. t1: la IA sugirió el mismo tipo que eligió el vecino (aceptado). t2: el personal aceptó otro tipo (aceptado).
		// t3: el personal dejó el del vecino (corregido). t4: sugerencia distinta y sin decidir: no cuenta todavía.
		Reclamo t1 = reclamo("BACHE", "2026-11-03T00:00:00");
		sugerir(t1, "BACHE", PrioridadIa.ALTA);
		Reclamo t2 = reclamo("LUZ", "2026-11-03T00:00:00");
		SugerenciaIa s2 = sugerir(t2, "BACHE", PrioridadIa.ALTA);
		s2.decidir("BACHE", administrativoA.getId(), Instant.parse("2026-11-04T12:00:00Z"));
		Reclamo t3 = reclamo("LUZ", "2026-11-03T00:00:00");
		SugerenciaIa s3 = sugerir(t3, "BACHE", PrioridadIa.MEDIA);
		s3.decidir("LUZ", administrativoA.getId(), Instant.parse("2026-11-04T12:00:00Z"));
		Reclamo t4 = reclamo("LUZ", "2026-11-03T00:00:00");
		sugerir(t4, "BACHE", PrioridadIa.BAJA);
		// Sin sugerencia, o con la vigente en ERROR: no cuentan.
		reclamo("LUZ", "2026-11-03T00:00:00");
		Reclamo t6 = reclamo("BACHE", "2026-11-03T00:00:00");
		sugerir(t6, "BACHE", PrioridadIa.ALTA);
		sugerencias.save(SugerenciaIa.conError(comunaA.getId(), t6.getId(), ProveedorIa.CLAUDE, "modelo", "Falló", null, null));
		// Creado antes del rango y de otra comuna: no cuentan.
		sugerir(reclamo("BACHE", "2026-10-30T00:00:00"), "BACHE", PrioridadIa.ALTA);
		sugerir(reclamo(comunaB, "BACHE", ba("2026-11-03T00:00:00")), "BACHE", PrioridadIa.ALTA);

		// Prioridad. t1 igual a la sugerida; t2 distinta; t3 igual; t4 sin fijar: no cuenta.
		fijarPrioridad(t1, PrioridadIa.ALTA);
		fijarPrioridad(t2, PrioridadIa.BAJA);
		fijarPrioridad(t3, PrioridadIa.MEDIA);

		// Duplicados: dos descartados como duplicado (vinculados), uno marcado como nuevo y un descartado por otro motivo.
		Reclamo original = reclamo("BACHE", "2026-11-02T10:00:00");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.DUPLICADO, original.getNumero(), "2026-11-04T00:00:00");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.DUPLICADO, original.getNumero(), "2026-11-04T00:00:00");
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.OTRO, null, "2026-11-04T00:00:00");
		Reclamo nuevo = reclamo("BACHE", "2026-11-03T00:00:00");
		nuevo.setUsuarioNoDuplicado(administrativoA);
		nuevo.setNoDuplicadoEn(Instant.parse("2026-11-04T12:00:00Z"));
		reclamos.saveAndFlush(nuevo);

		pedir(RANGO).andExpect(status().isOk())
				.andExpect(jsonPath("$.ia.tipo.aceptados").value(2))
				.andExpect(jsonPath("$.ia.tipo.corregidos").value(1))
				.andExpect(jsonPath("$.ia.prioridad.iguales").value(2))
				.andExpect(jsonPath("$.ia.prioridad.distintas").value(1))
				.andExpect(jsonPath("$.ia.duplicados.vinculados").value(2))
				.andExpect(jsonPath("$.ia.duplicados.nuevos").value(1));
	}

	@Test
	void sinDatosLaIaVaEnCero() throws Exception {
		pedir(RANGO).andExpect(jsonPath("$.ia.tipo.aceptados").value(0)).andExpect(jsonPath("$.ia.tipo.corregidos").value(0))
				.andExpect(jsonPath("$.ia.prioridad.iguales").value(0)).andExpect(jsonPath("$.ia.prioridad.distintas").value(0))
				.andExpect(jsonPath("$.ia.duplicados.vinculados").value(0)).andExpect(jsonPath("$.ia.duplicados.nuevos").value(0));
	}

	// ---- Aislamiento entre comunas

	@Test
	void unaComunaNoVeLosNumerosNuevosDeOtra() throws Exception {
		// Todo esto es de la comuna A.
		Reclamo r = reclamo("BACHE", "2026-11-03T00:00:00");
		recorrer(r, carla, "2026-11-04T00:00:00", "2026-11-05T00:00:00", "2026-11-06T00:00:00");
		reclamo(comunaA, "LUZ", hace(40, 0));
		descartarEn(reclamo("BACHE", "2026-11-03T00:00:00"), MotivoDescarte.OTRO, null, "2026-11-04T00:00:00");
		sugerir(reclamo("BACHE", "2026-11-03T00:00:00"), "BACHE", PrioridadIa.ALTA);

		// La comuna B ve ceros y vacíos (y solo sus propios agentes).
		Usuario zoe = usuario(comunaB, Rol.AGENTE, "Zoe");
		pedir(RANGO, adminB).andExpect(status().isOk())
				.andExpect(jsonPath("$.reclamosDelPeriodo").value(0))
				.andExpect(jsonPath("$.tasaResolucion").value(nullValue()))
				.andExpect(jsonPath("$.medianaDiasHastaAsignar").value(nullValue()))
				.andExpect(jsonPath("$.medianaDiasHastaResolver").value(nullValue()))
				.andExpect(jsonPath("$.anterior.reclamosDelPeriodo").value(0))
				.andExpect(jsonPath("$.pendientes.porEstado.RECIBIDO").value(0))
				.andExpect(jsonPath("$.pendientes.porAntiguedad[*].cantidad", contains(0, 0, 0, 0)))
				.andExpect(jsonPath("$.pendientes.masAntiguo").value(nullValue()))
				.andExpect(jsonPath("$.resolucionPorTipo[0].resueltos").value(0))
				.andExpect(jsonPath("$.descartesPorMotivo[*].cantidad", contains(0, 0, 0, 0)))
				.andExpect(jsonPath("$.porAgente", hasSize(1)))
				.andExpect(jsonPath("$.porAgente[0].id").value(zoe.getId()))
				.andExpect(jsonPath("$.porAgente[0].resueltos").value(0))
				.andExpect(jsonPath("$.ia.tipo.aceptados").value(0));
		// Y la comuna A sí ve lo suyo.
		pedir(RANGO).andExpect(jsonPath("$.resueltos").value(1)).andExpect(jsonPath("$.pendientes.masAntiguo.numero").exists());
	}
}
