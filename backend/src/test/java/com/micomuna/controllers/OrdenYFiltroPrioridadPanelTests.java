package com.micomuna.controllers;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.entities.Comuna;
import com.micomuna.entities.Reclamo;
import com.micomuna.entities.SugerenciaIa;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.EstadoReclamo;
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

import jakarta.persistence.EntityManager;

// MC-7: la lista del panel se ordena por columna (numero, tipo, estado, prioridad, agente, fecha) en las dos direcciones y se
// filtra por prioridad efectiva (ALTA, MEDIA, BAJA, NINGUNA) en la lista, el resumen y el mapa. Contra la base de desarrollo,
// dentro de una transacción que se deshace al terminar cada prueba.
//
// Los siete reclamos de la comuna A:
//   N°  tipo     estado          agente   prioridad efectiva
//   1   BACHE    RECIBIDO        -        ALTA (personal)
//   2   ARBOL    ASIGNADO        Zulema   MEDIA (IA)
//   3   LUZ      ASIGNADO        Álvaro   BAJA (personal)
//   4   BACHE    EN_REPARACION   Zulema   ALTA (IA)
//   5   AGUA     RESUELTO        Álvaro   ninguna
//   6   ARBOL    DESCARTADO      -        BAJA (IA)
//   7   BACHE    RECIBIDO        -        ninguna
// Nombres de tipo: "Árbol o ramas", "Bache o calle rota", "Luz apagada", "Pérdida de agua o desagüe". Hay además uno ALTA
// en la comuna B que nunca tiene que aparecer.
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class OrdenYFiltroPrioridadPanelTests {

	private static final String RUTA = "/api/panel/reclamos";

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
	private Usuario adminA;
	private Usuario alvaro;
	private Usuario zulema;
	private String token;
	private int contadorUsuarios;

	@BeforeEach
	void preparar() {
		comunaA = comuna("t7-orden-a");
		comunaB = comuna("t7-orden-b");
		vecinoA = usuario(comunaA, Rol.VECINO, "Vecina Ana");
		adminA = usuario(comunaA, Rol.ADMIN_COMUNA, "Admin Comuna");
		// "Álvaro" lleva tilde: con un orden binario iría después de "Zulema"; sin distinguir tildes va primero.
		alvaro = usuario(comunaA, Rol.AGENTE, "Álvaro Agente");
		zulema = usuario(comunaA, Rol.AGENTE, "Zulema Agente");
		token = jwt.generar(adminA);
		armarLosSiete();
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
		u.setCorreo("m7-orden-" + (++contadorUsuarios) + "@mail.com");
		u.setNombre(nombre);
		u.setRol(rol);
		u.setClaveHash("hash");
		u.setActivo(true);
		return usuarios.saveAndFlush(u);
	}

	private Reclamo reclamo(Comuna comuna, int numero, String tipo) {
		Usuario vecino = comuna == comunaA ? vecinoA : usuario(comuna, Rol.VECINO, "Vecino B");
		Reclamo r = new Reclamo();
		r.setComuna(comuna);
		r.setNumero(numero);
		r.setVecino(vecino);
		r.setTipo(tipos.findByCodigo(tipo).orElseThrow());
		r.setDescripcion("Reclamo " + numero);
		r.setDireccion("Calle Falsa " + numero);
		r.setLatitud(new BigDecimal("-31.420083"));
		r.setLongitud(new BigDecimal("-64.188776"));
		r.setCreadoEn(Instant.now().minus(10, ChronoUnit.DAYS).plus(numero, ChronoUnit.HOURS));
		reclamos.saveAndFlush(r);
		cambios.registrarAlta(r, vecino);
		return r;
	}

	private void cambiar(Reclamo r, CambioDeEstado cambio) {
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
				new UsuarioAutenticado(adminA.getId(), Rol.ADMIN_COMUNA, comunaA.getId()), null, List.of()));
		try {
			cambios.cambiar(r.getNumero(), cambio, adminA.getId());
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	private void deLaPersonal(Reclamo r, PrioridadIa prioridad) {
		// Quien fija la prioridad tiene que ser de la misma comuna que el reclamo (clave foránea compuesta).
		Usuario quien = r.getComuna() == comunaA ? adminA : usuario(comunaB, Rol.ADMIN_COMUNA, "Admin B");
		r.setPrioridad(prioridad);
		r.setUsuarioPrioridad(quien);
		r.setPrioridadFijadaEn(Instant.now());
		reclamos.saveAndFlush(r);
	}

	private void deLaIa(Reclamo r, PrioridadIa prioridad) {
		sugerencias.save(SugerenciaIa.hecha(r.getComuna().getId(), r.getId(), ProveedorIa.CLAUDE, "modelo", "BACHE",
				prioridad, "Se ve un pozo en la calle.", 100L, 20L));
		em.flush();
	}

	private void armarLosSiete() {
		Reclamo r1 = reclamo(comunaA, 1, "BACHE");
		Reclamo r2 = reclamo(comunaA, 2, "ARBOL");
		Reclamo r3 = reclamo(comunaA, 3, "LUZ");
		Reclamo r4 = reclamo(comunaA, 4, "BACHE");
		Reclamo r5 = reclamo(comunaA, 5, "AGUA");
		Reclamo r6 = reclamo(comunaA, 6, "ARBOL");
		reclamo(comunaA, 7, "BACHE");

		cambiar(r2, CambioDeEstado.asignar(zulema.getId()));
		cambiar(r3, CambioDeEstado.asignar(alvaro.getId()));
		cambiar(r4, CambioDeEstado.asignar(zulema.getId()));
		cambiar(r4, CambioDeEstado.a(EstadoReclamo.EN_REPARACION));
		cambiar(r5, CambioDeEstado.asignar(alvaro.getId()));
		cambiar(r5, CambioDeEstado.a(EstadoReclamo.EN_REPARACION));
		cambiar(r5, CambioDeEstado.resolver("Listo"));
		cambiar(r6, CambioDeEstado.descartar(MotivoDescarte.OTRO, "No corresponde", null));

		deLaPersonal(r1, PrioridadIa.ALTA);
		deLaIa(r2, PrioridadIa.MEDIA);
		deLaPersonal(r3, PrioridadIa.BAJA);
		deLaIa(r4, PrioridadIa.ALTA);
		deLaIa(r6, PrioridadIa.BAJA);

		// Otra comuna: no aparece aunque sea ALTA.
		deLaPersonal(reclamo(comunaB, 1, "BACHE"), PrioridadIa.ALTA);
	}

	private ResultActions pedir(String ruta, String consulta) throws Exception {
		em.flush();
		em.clear();
		return mockMvc.perform(get(ruta + consulta).header("Authorization", "Bearer " + token));
	}

	private ResultActions listar(String consulta) throws Exception {
		return pedir(RUTA, consulta);
	}

	private void ordenEsperado(String consulta, Integer... numeros) throws Exception {
		listar(consulta).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(numeros)));
	}

	// ---- Orden

	@Test
	void sinOrdenNiDireccionVieneDelNumeroMasAltoAlMasBajo() throws Exception {
		ordenEsperado("", 7, 6, 5, 4, 3, 2, 1);
		ordenEsperado("?orden=numero", 7, 6, 5, 4, 3, 2, 1);
		ordenEsperado("?orden=numero&direccion=desc", 7, 6, 5, 4, 3, 2, 1);
	}

	@Test
	void porNumeroEnLasDosDirecciones() throws Exception {
		ordenEsperado("?direccion=asc", 1, 2, 3, 4, 5, 6, 7);
		ordenEsperado("?orden=numero&direccion=asc", 1, 2, 3, 4, 5, 6, 7);
	}

	@Test
	void porFechaEnLasDosDireccionesYADiferenciaDeFechaIgualDesempataPorNumeroDescendente() throws Exception {
		// El 3 es el más viejo; el 1 y el 2 tienen exactamente la misma fecha (más nueva que la del 3); el resto, por número.
		em.flush();
		em.clear();
		Instant viejo = Instant.now().minus(30, ChronoUnit.DAYS);
		Instant igual = Instant.now().minus(20, ChronoUnit.DAYS);
		jdbc.update("update reclamo set creado_en = ? where id_comuna = ? and numero = 3", java.sql.Timestamp.from(viejo),
				comunaA.getId());
		for (int numero : new int[] { 1, 2 }) {
			jdbc.update("update reclamo set creado_en = ? where id_comuna = ? and numero = ?", java.sql.Timestamp.from(igual),
					comunaA.getId(), numero);
		}

		ordenEsperado("?orden=fecha", 7, 6, 5, 4, 2, 1, 3);
		ordenEsperado("?orden=fecha&direccion=desc", 7, 6, 5, 4, 2, 1, 3);
		ordenEsperado("?orden=fecha&direccion=asc", 3, 2, 1, 4, 5, 6, 7);
	}

	@Test
	void porTipoPorElNombreSinDistinguirTildesYDesempatandoPorNumeroDescendente() throws Exception {
		// Árbol (6, 2), Bache (7, 4, 1), Luz (3) y Pérdida de agua (5): "Árbol" va primero aunque tenga tilde.
		ordenEsperado("?orden=tipo&direccion=asc", 6, 2, 7, 4, 1, 3, 5);
		ordenEsperado("?orden=tipo&direccion=desc", 5, 3, 7, 4, 1, 6, 2);
		ordenEsperado("?orden=tipo", 5, 3, 7, 4, 1, 6, 2);
	}

	@Test
	void porEstadoEnElOrdenDelCircuito() throws Exception {
		// RECIBIDO (7, 1), ASIGNADO (3, 2), EN_REPARACION (4), RESUELTO (5), DESCARTADO (6).
		ordenEsperado("?orden=estado&direccion=asc", 7, 1, 3, 2, 4, 5, 6);
		ordenEsperado("?orden=estado&direccion=desc", 6, 5, 4, 3, 2, 7, 1);
	}

	@Test
	void porPrioridadAltaMediaBajaEnDescYBajaMediaAltaEnAscYLosSinPrioridadSiempreAlFinal() throws Exception {
		// ALTA (4, 1), MEDIA (2), BAJA (6, 3) y sin prioridad (7, 5).
		ordenEsperado("?orden=prioridad", 4, 1, 2, 6, 3, 7, 5);
		ordenEsperado("?orden=prioridad&direccion=desc", 4, 1, 2, 6, 3, 7, 5);
		ordenEsperado("?orden=prioridad&direccion=asc", 6, 3, 2, 4, 1, 7, 5);
		listar("?orden=prioridad&direccion=asc").andExpect(jsonPath("$.reclamos[5].prioridad.origen").value("NINGUNA"))
				.andExpect(jsonPath("$.reclamos[6].prioridad.origen").value("NINGUNA"));
	}

	@Test
	void porAgentePorElNombreSinDistinguirTildesYLosSinAsignarSiempreAlFinal() throws Exception {
		// Álvaro (5, 3), Zulema (4, 2) y sin agente (7, 6, 1). Con un orden binario "Álvaro" iría después de "Zulema".
		ordenEsperado("?orden=agente&direccion=asc", 5, 3, 4, 2, 7, 6, 1);
		ordenEsperado("?orden=agente&direccion=desc", 4, 2, 5, 3, 7, 6, 1);
		ordenEsperado("?orden=agente", 4, 2, 5, 3, 7, 6, 1);
	}

	@Test
	void elOrdenSeCombinaConFiltrosYPaginacion() throws Exception {
		// Paginado de a 3 por estado asc (7, 1, 3, 2, 4, 5, 6).
		listar("?orden=estado&direccion=asc&tamanio=3&pagina=1").andExpect(status().isOk())
				.andExpect(jsonPath("$.total").value(7)).andExpect(jsonPath("$.pagina").value(1))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(2, 4, 5)));
		listar("?orden=estado&direccion=asc&tamanio=3&pagina=2").andExpect(jsonPath("$.reclamos[*].numero", contains(6)));
		// Con filtro de agente: el agente Zulema tiene el 2 y el 4.
		listar("?orden=estado&direccion=desc&agente=" + zulema.getId()).andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(4, 2)));
		// Con filtro de prioridad.
		listar("?orden=tipo&direccion=asc&prioridad=ALTA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(4, 1)));
	}

	@Test
	void unOrdenOUnaDireccionInvalidosDan400Validacion() throws Exception {
		for (String consulta : new String[] { "?orden=urgente", "?orden=numero&direccion=arriba", "?direccion=ASCENDENTE",
				"?orden=fecha&direccion=up" }) {
			listar(consulta).andExpect(status().isBadRequest()).andExpect(jsonPath("$.codigo").value("VALIDACION"));
		}
	}

	// ---- Filtro por prioridad

	@Test
	void filtraPorCadaPrioridadEfectivaYPorNingunaSinMezclarComunas() throws Exception {
		listar("?prioridad=ALTA").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(4, 1)));
		listar("?prioridad=MEDIA").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(2)));
		listar("?prioridad=BAJA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(6, 3)));
		listar("?prioridad=NINGUNA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(7, 5)));
	}

	@Test
	void laPrioridadDelPersonalGanaSobreLaDeLaIaTambienEnElFiltro() throws Exception {
		// El 3 es BAJA del personal aunque la IA diga ALTA; el 7 no tenía nada y ahora la IA dice MEDIA.
		deLaIa(reclamos.findByComunaIdAndNumero(comunaA.getId(), 3).orElseThrow(), PrioridadIa.ALTA);
		deLaIa(reclamos.findByComunaIdAndNumero(comunaA.getId(), 7).orElseThrow(), PrioridadIa.MEDIA);

		listar("?prioridad=ALTA").andExpect(jsonPath("$.reclamos[*].numero", contains(4, 1)));
		listar("?prioridad=BAJA").andExpect(jsonPath("$.reclamos[*].numero", contains(6, 3)));
		listar("?prioridad=MEDIA").andExpect(jsonPath("$.reclamos[*].numero", contains(7, 2)));
		listar("?prioridad=NINGUNA").andExpect(jsonPath("$.reclamos[*].numero", contains(5)));
	}

	@Test
	void elFiltroDePrioridadSeCombinaConEstadoYPaginacion() throws Exception {
		listar("?prioridad=ALTA&estado=RECIBIDO").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(1)));
		listar("?prioridad=NINGUNA&estado=RECIBIDO").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(7)));
		listar("?prioridad=NINGUNA&estado=RESUELTO").andExpect(jsonPath("$.reclamos[*].numero", contains(5)));
		listar("?prioridad=MEDIA&estado=RECIBIDO").andExpect(jsonPath("$.total").value(0))
				.andExpect(jsonPath("$.reclamos").isEmpty());
		// Paginado de a 1: BAJA son el 6 y el 3.
		listar("?prioridad=BAJA&tamanio=1&pagina=0").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(6)));
		listar("?prioridad=BAJA&tamanio=1&pagina=1").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.reclamos[*].numero", contains(3)));
		// Con el orden y otro filtro a la vez.
		listar("?prioridad=BAJA&orden=numero&direccion=asc&agente=" + alvaro.getId())
				.andExpect(jsonPath("$.reclamos[*].numero", contains(3)));
	}

	@Test
	void unaPrioridadInvalidaDa400ValidacionEnLaListaElResumenYElMapa() throws Exception {
		for (String ruta : new String[] { RUTA, RUTA + "/resumen", RUTA + "/mapa" }) {
			pedir(ruta, "?prioridad=URGENTE").andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.codigo").value("VALIDACION"));
		}
	}

	@Test
	void elResumenAplicaElFiltroDePrioridad() throws Exception {
		String resumen = RUTA + "/resumen";
		pedir(resumen, "").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(7));
		pedir(resumen, "?prioridad=ALTA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.porEstado.RECIBIDO").value(1)).andExpect(jsonPath("$.porEstado.EN_REPARACION").value(1))
				.andExpect(jsonPath("$.porEstado.ASIGNADO").value(0));
		pedir(resumen, "?prioridad=BAJA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.porEstado.ASIGNADO").value(1)).andExpect(jsonPath("$.porEstado.DESCARTADO").value(1));
		pedir(resumen, "?prioridad=NINGUNA").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.porEstado.RECIBIDO").value(1)).andExpect(jsonPath("$.porEstado.RESUELTO").value(1));
		// Combinado con el filtro de agente.
		pedir(resumen, "?prioridad=ALTA&agente=" + zulema.getId()).andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.porEstado.EN_REPARACION").value(1));
		pedir(resumen, "?prioridad=MEDIA&tipo=BACHE").andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void elMapaAplicaElFiltroDePrioridadYSeCombinaConEstado() throws Exception {
		String mapa = RUTA + "/mapa";
		pedir(mapa, "").andExpect(status().isOk()).andExpect(jsonPath("$.puntos.length()").value(7));
		pedir(mapa, "?prioridad=ALTA").andExpect(jsonPath("$.puntos[*].numero", containsInAnyOrder(1, 4)));
		pedir(mapa, "?prioridad=MEDIA").andExpect(jsonPath("$.puntos[*].numero", contains(2)));
		pedir(mapa, "?prioridad=BAJA").andExpect(jsonPath("$.puntos[*].numero", containsInAnyOrder(3, 6)));
		pedir(mapa, "?prioridad=NINGUNA").andExpect(jsonPath("$.puntos[*].numero", containsInAnyOrder(5, 7)));
		pedir(mapa, "?prioridad=NINGUNA&estado=RECIBIDO").andExpect(jsonPath("$.puntos[*].numero", contains(7)));
		pedir(mapa, "?prioridad=ALTA&estado=RESUELTO").andExpect(jsonPath("$.puntos").isEmpty());
	}

	@Test
	void elMapaCuentaSinUbicarSoloLosQueCumplenElFiltroDePrioridad() throws Exception {
		// El 1 (ALTA, recibido) y el 7 (sin prioridad, recibido) pierden el punto; el 4 (ALTA) lo conserva.
		em.flush();
		em.clear();
		jdbc.update("update reclamo set latitud = null, longitud = null, referencia = 'Frente a la escuela' "
				+ "where id_comuna = ? and numero in (1, 7)", comunaA.getId());

		pedir(RUTA + "/mapa", "?prioridad=ALTA").andExpect(jsonPath("$.puntos[*].numero", contains(4)))
				.andExpect(jsonPath("$.sinUbicar").value(1));
		pedir(RUTA + "/mapa", "?prioridad=NINGUNA").andExpect(jsonPath("$.puntos[*].numero", contains(5)))
				.andExpect(jsonPath("$.sinUbicar").value(1));
		pedir(RUTA + "/mapa", "?prioridad=MEDIA").andExpect(jsonPath("$.sinUbicar").value(0));
	}
}
