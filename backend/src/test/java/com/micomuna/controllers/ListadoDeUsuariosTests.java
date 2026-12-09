package com.micomuna.controllers;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.entities.Comuna;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.Rol;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.JwtService;

// MC-7: la lista de usuarios de la comuna es paginada del lado del servidor, con filtros (buscar, rol, estado), orden y las
// cantidades por estado y por rol para las insignias de los filtros.
//
// Datos de la comuna A (7 usuarios), con la fecha de alta creciente en este orden:
//   Admin A       admin-a@mail.com       ADMIN_COMUNA    ACTIVO
//   Ana Álvarez   tomas.ana@mail.com     VECINO          ACTIVO
//   Bruno         bruno@mail.com         AGENTE          PENDIENTE
//   Ávila Cruz    avila@mail.com         ADMINISTRATIVO  ACTIVO
//   Carla         carla@pueblo.com       VECINO          INACTIVO
//   Diego         alberto@mail.com       AGENTE          ACTIVO
//   Elena_100%    elena@mail.com         VECINO          INACTIVO (desactivada y sin contraseña: INACTIVO tiene prioridad)
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class ListadoDeUsuariosTests {

	private static final String RUTA = "/api/usuarios";
	private static final String CLAVE = "clave-segura-1";
	private static final Instant INICIO = Instant.parse("2026-11-01T10:00:00Z");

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

	private Comuna comunaA;
	private Comuna comunaB;
	private Usuario adminA;
	private String token;
	private int altas;

	@BeforeEach
	void preparar() {
		comunaA = comuna("t7-listado-a");
		comunaB = comuna("t7-listado-b");
		adminA = usuario(comunaA, "admin-a@mail.com", "Admin A", Rol.ADMIN_COMUNA, true, true);
		usuario(comunaA, "tomas.ana@mail.com", "Ana Álvarez", Rol.VECINO, true, true);
		usuario(comunaA, "bruno@mail.com", "Bruno", Rol.AGENTE, false, true);
		usuario(comunaA, "avila@mail.com", "Ávila Cruz", Rol.ADMINISTRATIVO, true, true);
		usuario(comunaA, "carla@pueblo.com", "Carla", Rol.VECINO, true, false);
		usuario(comunaA, "alberto@mail.com", "Diego", Rol.AGENTE, true, true);
		usuario(comunaA, "elena@mail.com", "Elena_100%", Rol.VECINO, false, false);
		// De otra comuna: nunca tiene que aparecer.
		usuario(comunaB, "ana-b@mail.com", "Ana de la otra comuna", Rol.VECINO, true, true);
		token = bearer(adminA);
	}

	// ---- Ayudas

	private Comuna comuna(String slug) {
		Comuna c = new Comuna();
		c.setNombre("Comuna de prueba");
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug(slug);
		return comunas.saveAndFlush(c);
	}

	private Usuario usuario(Comuna comuna, String correo, String nombre, Rol rol, boolean conClave, boolean activo) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo(correo);
		u.setNombre(nombre);
		u.setRol(rol);
		u.setClaveHash(conClave ? encoder.encode(CLAVE) : null);
		u.setActivo(activo);
		u.setCreadoEn(INICIO.plusSeconds(60L * altas++));
		return usuarios.saveAndFlush(u);
	}

	private String bearer(Usuario u) {
		return "Bearer " + jwt.generar(u);
	}

	private ResultActions listar(String consulta) throws Exception {
		return listar(token, consulta);
	}

	private ResultActions listar(String bearer, String consulta) throws Exception {
		return mockMvc.perform(get(RUTA + consulta).header("Authorization", bearer));
	}

	private void ordenado(String consulta, String... nombres) throws Exception {
		listar(consulta).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains(nombres)));
	}

	// ---- Paginación y total

	@Test
	void sinParametrosTraeLaPrimeraPaginaDe25ConElTotalOrdenadaPorNombreAscendente() throws Exception {
		listar("").andExpect(status().isOk())
				.andExpect(jsonPath("$.pagina").value(0))
				.andExpect(jsonPath("$.tamanio").value(25))
				.andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Admin A", "Ana Álvarez", "Ávila Cruz", "Bruno",
						"Carla", "Diego", "Elena_100%")))
				.andExpect(jsonPath("$.usuarios[0].estado").value("ACTIVO"))
				.andExpect(jsonPath("$.usuarios[0].creadoEn").exists());
	}

	@Test
	void pagina() throws Exception {
		listar("?tamanio=3&pagina=0").andExpect(status().isOk()).andExpect(jsonPath("$.pagina").value(0))
				.andExpect(jsonPath("$.tamanio").value(3)).andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Admin A", "Ana Álvarez", "Ávila Cruz")));
		listar("?tamanio=3&pagina=1").andExpect(jsonPath("$.pagina").value(1)).andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Bruno", "Carla", "Diego")));
		listar("?tamanio=3&pagina=2").andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Elena_100%")));
		listar("?tamanio=3&pagina=3").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(7))
				.andExpect(jsonPath("$.usuarios").value(empty()));
	}

	@Test
	void elTotalEsElDeLosFiltrosYNoElDeLaPagina() throws Exception {
		listar("?rol=VECINO&tamanio=2&pagina=1").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(3))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Elena_100%")));
	}

	// ---- Orden, en las dos direcciones (el desempate es siempre por nombre y después por id)

	@Test
	void ordenaPorNombre() throws Exception {
		ordenado("?orden=nombre", "Admin A", "Ana Álvarez", "Ávila Cruz", "Bruno", "Carla", "Diego", "Elena_100%");
		ordenado("?orden=nombre&direccion=asc", "Admin A", "Ana Álvarez", "Ávila Cruz", "Bruno", "Carla", "Diego", "Elena_100%");
		ordenado("?orden=nombre&direccion=desc", "Elena_100%", "Diego", "Carla", "Bruno", "Ávila Cruz", "Ana Álvarez", "Admin A");
	}

	@Test
	void ordenaPorCorreo() throws Exception {
		// admin-a, alberto, avila, bruno, carla, elena, tomas.ana
		ordenado("?orden=correo", "Admin A", "Diego", "Ávila Cruz", "Bruno", "Carla", "Elena_100%", "Ana Álvarez");
		ordenado("?orden=correo&direccion=desc", "Ana Álvarez", "Elena_100%", "Carla", "Bruno", "Ávila Cruz", "Diego", "Admin A");
	}

	@Test
	void ordenaPorRol() throws Exception {
		ordenado("?orden=rol&direccion=asc", "Ana Álvarez", "Carla", "Elena_100%", "Bruno", "Diego", "Ávila Cruz", "Admin A");
		ordenado("?orden=rol&direccion=desc", "Admin A", "Ávila Cruz", "Bruno", "Diego", "Ana Álvarez", "Carla", "Elena_100%");
	}

	@Test
	void ordenaPorEstado() throws Exception {
		ordenado("?orden=estado&direccion=asc", "Admin A", "Ana Álvarez", "Ávila Cruz", "Diego", "Bruno", "Carla", "Elena_100%");
		ordenado("?orden=estado&direccion=desc", "Carla", "Elena_100%", "Bruno", "Admin A", "Ana Álvarez", "Ávila Cruz", "Diego");
	}

	@Test
	void ordenaPorFechaDeAlta() throws Exception {
		ordenado("?orden=creadoEn&direccion=asc", "Admin A", "Ana Álvarez", "Bruno", "Ávila Cruz", "Carla", "Diego", "Elena_100%");
		ordenado("?orden=creadoEn&direccion=desc", "Elena_100%", "Diego", "Carla", "Ávila Cruz", "Bruno", "Ana Álvarez", "Admin A");
	}

	@Test
	void elOrdenSeCombinaConLaPaginacion() throws Exception {
		listar("?orden=rol&direccion=desc&tamanio=3&pagina=1").andExpect(status().isOk())
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Diego", "Ana Álvarez", "Carla")));
	}

	// ---- Filtros y combinaciones

	@Test
	void filtraPorRol() throws Exception {
		listar("?rol=VECINO").andExpect(jsonPath("$.total").value(3))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ana Álvarez", "Carla", "Elena_100%")));
		listar("?rol=AGENTE").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Bruno", "Diego")));
		listar("?rol=ADMINISTRATIVO").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ávila Cruz")));
		listar("?rol=ADMIN_COMUNA").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Admin A")));
	}

	@Test
	void filtraPorEstadoConLaMismaReglaQueElDto() throws Exception {
		listar("?estado=ACTIVO").andExpect(jsonPath("$.total").value(4))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Admin A", "Ana Álvarez", "Ávila Cruz", "Diego")));
		listar("?estado=PENDIENTE").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Bruno")));
		// Elena está desactivada y sin contraseña: es INACTIVO, no PENDIENTE.
		listar("?estado=INACTIVO").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Carla", "Elena_100%")))
				.andExpect(jsonPath("$.usuarios[*].estado").value(contains("INACTIVO", "INACTIVO")));
	}

	@Test
	void buscaEnNombreYCorreoSinDistinguirMayusculasNiTildes() throws Exception {
		// "avila" sin tilde encuentra "Ávila Cruz" y "ÁVILA" con tilde y mayúsculas también.
		listar("?buscar=avila").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ávila Cruz")));
		listar("?buscar=ÁVILA").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ávila Cruz")));
		// "alvarez" sin tilde encuentra "Álvarez"; "álvarez" con tilde también.
		listar("?buscar=alvarez").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ana Álvarez")));
		listar("?buscar=álvarez").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ana Álvarez")));
		// En el nombre ("ANA" mayúsculas) y en el correo ("pueblo").
		listar("?buscar=ANA").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ana Álvarez")));
		listar("?buscar=pueblo").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Carla")));
		// Se ignoran los espacios de los costados.
		listar("?buscar= bruno ").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Bruno")));
		listar("?buscar=zzzz").andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.usuarios").value(empty()));
	}

	@Test
	void buscarEscapaLosComodinesDelLike() throws Exception {
		// "a_" literal solo está en "Elena_100%"; si el guion bajo fuera comodín encontraría casi a todos.
		listar("?buscar=a_").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Elena_100%")));
		// "0%" literal está en "Elena_100%"; "a%" literal no está en ningún lado (como comodín encontraría a casi todos).
		listar("?buscar=0%").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Elena_100%")));
		listar("?buscar=a%").andExpect(jsonPath("$.total").value(0));
	}

	@Test
	void combinaLosFiltros() throws Exception {
		listar("?rol=AGENTE&estado=ACTIVO").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Diego")));
		listar("?rol=VECINO&estado=INACTIVO&orden=nombre&direccion=desc")
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Elena_100%", "Carla")));
		listar("?rol=VECINO&buscar=ana").andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Ana Álvarez")));
		listar("?rol=AGENTE&buscar=ana").andExpect(jsonPath("$.total").value(0));
		listar("?rol=AGENTE&estado=PENDIENTE&buscar=BRUNO&orden=correo&tamanio=1")
				.andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Bruno")));
	}

	// ---- Cantidades para las insignias (con los otros filtros aplicados)

	@Test
	void sinFiltrosLasCantidadesSonLasDeTodaLaComuna() throws Exception {
		listar("").andExpect(jsonPath("$.porEstado.ACTIVO").value(4)).andExpect(jsonPath("$.porEstado.INACTIVO").value(2))
				.andExpect(jsonPath("$.porEstado.PENDIENTE").value(1)).andExpect(jsonPath("$.porRol.VECINO").value(3))
				.andExpect(jsonPath("$.porRol.ADMINISTRATIVO").value(1)).andExpect(jsonPath("$.porRol.AGENTE").value(2))
				.andExpect(jsonPath("$.porRol.ADMIN_COMUNA").value(1));
	}

	@Test
	void lasCantidadesPorEstadoNoAplicanElFiltroDeEstadoPeroSiLosDemas() throws Exception {
		// Filtrando por rol, las cantidades por estado son las de ese rol; las de rol siguen completas (no aplican su filtro).
		listar("?rol=VECINO").andExpect(jsonPath("$.total").value(3))
				.andExpect(jsonPath("$.porEstado.ACTIVO").value(1)).andExpect(jsonPath("$.porEstado.INACTIVO").value(2))
				.andExpect(jsonPath("$.porEstado.PENDIENTE").value(0))
				.andExpect(jsonPath("$.porRol.VECINO").value(3)).andExpect(jsonPath("$.porRol.AGENTE").value(2));
		// Filtrando por estado, las cantidades por estado siguen completas y las de rol son las de ese estado.
		listar("?estado=INACTIVO").andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.porEstado.ACTIVO").value(4)).andExpect(jsonPath("$.porEstado.INACTIVO").value(2))
				.andExpect(jsonPath("$.porEstado.PENDIENTE").value(1))
				.andExpect(jsonPath("$.porRol.VECINO").value(2)).andExpect(jsonPath("$.porRol.ADMINISTRATIVO").value(0))
				.andExpect(jsonPath("$.porRol.AGENTE").value(0)).andExpect(jsonPath("$.porRol.ADMIN_COMUNA").value(0));
	}

	@Test
	void lasCantidadesCombinanRolEstadoYTexto() throws Exception {
		listar("?rol=AGENTE&estado=ACTIVO").andExpect(jsonPath("$.total").value(1))
				.andExpect(jsonPath("$.porEstado.ACTIVO").value(1)).andExpect(jsonPath("$.porEstado.PENDIENTE").value(1))
				.andExpect(jsonPath("$.porEstado.INACTIVO").value(0))
				.andExpect(jsonPath("$.porRol.VECINO").value(1)).andExpect(jsonPath("$.porRol.ADMINISTRATIVO").value(1))
				.andExpect(jsonPath("$.porRol.AGENTE").value(1)).andExpect(jsonPath("$.porRol.ADMIN_COMUNA").value(1));
		listar("?buscar=ana").andExpect(jsonPath("$.porEstado.ACTIVO").value(1))
				.andExpect(jsonPath("$.porEstado.INACTIVO").value(0)).andExpect(jsonPath("$.porEstado.PENDIENTE").value(0))
				.andExpect(jsonPath("$.porRol.VECINO").value(1)).andExpect(jsonPath("$.porRol.AGENTE").value(0));
	}

	@Test
	void lasCantidadesNoDependenDeLaPagina() throws Exception {
		listar("?tamanio=1&pagina=3").andExpect(jsonPath("$.usuarios.length()").value(1))
				.andExpect(jsonPath("$.porEstado.ACTIVO").value(4)).andExpect(jsonPath("$.porRol.VECINO").value(3));
	}

	@Test
	void sinResultadosLasCantidadesSonCeroYNoFaltan() throws Exception {
		listar("?buscar=zzzz").andExpect(jsonPath("$.total").value(0))
				.andExpect(jsonPath("$.porEstado.ACTIVO").value(0)).andExpect(jsonPath("$.porEstado.INACTIVO").value(0))
				.andExpect(jsonPath("$.porEstado.PENDIENTE").value(0)).andExpect(jsonPath("$.porRol.VECINO").value(0))
				.andExpect(jsonPath("$.porRol.ADMINISTRATIVO").value(0)).andExpect(jsonPath("$.porRol.AGENTE").value(0))
				.andExpect(jsonPath("$.porRol.ADMIN_COMUNA").value(0));
	}

	// ---- Aislamiento entre comunas

	@Test
	void nuncaMuestraUsuariosDeOtraComuna() throws Exception {
		listar("").andExpect(jsonPath("$.total").value(7)).andExpect(content().string(not(containsString("ana-b@mail.com"))));
		listar("?buscar=otra").andExpect(jsonPath("$.total").value(0));
		// Un parámetro de comuna no se lee: la comuna sale solo del token.
		listar("?comuna=" + comunaB.getId() + "&comunaId=" + comunaB.getId()).andExpect(jsonPath("$.total").value(7))
				.andExpect(content().string(not(containsString("ana-b@mail.com"))));
	}

	@Test
	void cadaAdministradorVeSoloSuComuna() throws Exception {
		Usuario adminB = usuario(comunaB, "admin-b@mail.com", "Admin B", Rol.ADMIN_COMUNA, true, true);
		listar(bearer(adminB), "").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
				.andExpect(jsonPath("$.usuarios[*].nombre").value(contains("Admin B", "Ana de la otra comuna")))
				.andExpect(jsonPath("$.porRol.VECINO").value(1)).andExpect(jsonPath("$.porRol.ADMIN_COMUNA").value(1))
				.andExpect(content().string(not(containsString("tomas.ana@mail.com"))));
	}

	// ---- Acceso

	@Test
	void soloElAdministradorDeLaComunaPuedeListar() throws Exception {
		for (Rol rol : new Rol[] { Rol.VECINO, Rol.ADMINISTRATIVO, Rol.AGENTE }) {
			Usuario otro = usuario(comunaA, rol.name().toLowerCase() + "@acceso.com", "Acceso " + rol, rol, true, true);
			listar(bearer(otro), "").andExpect(status().isForbidden());
			// Con parámetros inválidos también 403: el rol se exige antes de mirar los parámetros.
			listar(bearer(otro), "?orden=cualquiera&tamanio=0").andExpect(status().isForbidden());
		}
	}

	@Test
	void sinSesionResponde401() throws Exception {
		mockMvc.perform(get(RUTA)).andExpect(status().isUnauthorized());
	}

	@Test
	void laRespuestaNuncaTraeLaClave() throws Exception {
		listar("").andExpect(content().string(not(containsString("claveHash"))))
				.andExpect(content().string(not(containsString("$2a$"))));
	}

	// ---- Parámetros inválidos

	private void invalido(String consulta) throws Exception {
		listar(consulta).andExpect(status().isBadRequest()).andExpect(jsonPath("$.codigo").value("VALIDACION"));
	}

	@Test
	void unParametroInvalidoEsUn400ConValidacion() throws Exception {
		invalido("?orden=cualquiera");
		invalido("?orden=numero");
		invalido("?orden=creadoen");
		invalido("?direccion=arriba");
		invalido("?rol=SUPERADMIN");
		invalido("?rol=JEFE");
		invalido("?estado=BORRADO");
		invalido("?buscar=a");
		invalido("?buscar=" + "a".repeat(101));
		invalido("?pagina=-1");
		invalido("?pagina=1001");
		invalido("?tamanio=0");
		invalido("?tamanio=101");
	}

	@Test
	void unNumeroQueNoEsNumeroTambienEsUn400() throws Exception {
		listar("?pagina=abc").andExpect(status().isBadRequest());
		listar("?tamanio=muchos").andExpect(status().isBadRequest());
	}

	@Test
	void loQueEsValidoEnLosLimitesFunciona() throws Exception {
		listar("?tamanio=1").andExpect(status().isOk()).andExpect(jsonPath("$.usuarios.length()").value(1));
		listar("?tamanio=100&pagina=1000").andExpect(status().isOk()).andExpect(jsonPath("$.usuarios").value(empty()));
		listar("?buscar=" + "a".repeat(100)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
		// Un parámetro en blanco no filtra.
		listar("?buscar=&rol=&estado=").andExpect(status().isOk()).andExpect(jsonPath("$.total").value(7));
	}
}
