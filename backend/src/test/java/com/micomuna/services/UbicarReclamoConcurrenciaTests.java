package com.micomuna.services;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.micomuna.services.DireccionService;
import com.micomuna.entities.Comuna;
import com.micomuna.entities.Reclamo;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.EstadoReclamo;
import com.micomuna.enums.Provincia;
import com.micomuna.enums.Rol;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.ReclamoRepository;
import com.micomuna.repositories.TipoReclamoRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.UsuarioAutenticado;

// MC-75: dos personas ubican a la vez el mismo reclamo, de verdad contra Oracle (el reclamo se bloquea con FOR UPDATE WAIT 3).
// Se hace una sola: la otra recibe YA_UBICADO (o CONFLICTO si la espera venció) y el historial queda con una única fila.
// Sin @Transactional en la clase: los datos se confirman y se borran a mano al final.
@SpringBootTest
class UbicarReclamoConcurrenciaTests {

	private static final int SEGUNDOS_MAXIMOS = 30;

	@Autowired
	private UbicarReclamoService servicio;
	@Autowired
	private ComunaRepository comunas;
	@Autowired
	private UsuarioRepository usuarios;
	@Autowired
	private ReclamoRepository reclamos;
	@Autowired
	private TipoReclamoRepository tipos;
	@Autowired
	private JdbcTemplate jdbc;
	@MockitoBean
	private DireccionService direcciones;

	private ExecutorService hilos;
	private Comuna comuna;
	private Usuario admin;
	private Reclamo reclamo;

	@BeforeEach
	void preparar() {
		when(direcciones.direccionDe(anyLong(), anyDouble(), anyDouble())).thenReturn(Optional.of("Una calle"));
		hilos = Executors.newFixedThreadPool(2);
		Comuna c = new Comuna();
		c.setNombre("Comuna de concurrencia");
		c.setProvincia(Provincia.CORDOBA);
		c.setSlug("t75-conc-" + UUID.randomUUID().toString().substring(0, 8));
		comuna = comunas.saveAndFlush(c);
		admin = usuario("admin", Rol.ADMIN_COMUNA);
		Usuario vecino = usuario("vecino", Rol.VECINO);
		Reclamo r = new Reclamo();
		r.setComuna(comuna);
		r.setNumero(1);
		r.setVecino(vecino);
		r.setTipo(tipos.findByCodigo("BACHE").orElseThrow());
		r.setDescripcion("Un pozo");
		r.setReferencia("Frente a la plaza");
		r.setEstado(EstadoReclamo.RECIBIDO);
		reclamo = reclamos.saveAndFlush(r);
	}

	@AfterEach
	void limpiar() {
		hilos.shutdownNow();
		Long id = comuna.getId();
		jdbc.update("delete from reclamo_estado where id_reclamo in (select id from reclamo where id_comuna = ?)", id);
		jdbc.update("delete from reclamo where id_comuna = ?", id);
		jdbc.update("delete from usuario where id_comuna = ?", id);
		jdbc.update("delete from comuna where id = ?", id);
	}

	private Usuario usuario(String nombre, Rol rol) {
		Usuario u = new Usuario();
		u.setComuna(comuna);
		u.setCorreo(nombre + "-" + UUID.randomUUID().toString().substring(0, 8) + "@mail.com");
		u.setNombre(nombre);
		u.setRol(rol);
		u.setClaveHash("hash");
		u.setActivo(true);
		return usuarios.saveAndFlush(u);
	}

	private String ubicar(double latitud, double longitud) {
		SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
				new UsuarioAutenticado(admin.getId(), Rol.ADMIN_COMUNA, comuna.getId()), null, List.of()));
		try {
			servicio.ubicar(1, latitud, longitud, admin.getId());
			return "OK";
		} catch (RuntimeException e) {
			return e.getClass().getSimpleName();
		} finally {
			SecurityContextHolder.clearContext();
		}
	}

	@Test
	void dosPersonasUbicandoAlaVezSeHacenDeAUnaYElHistorialQuedaConUnaSolaFila() throws Exception {
		Future<String> a = hilos.submit(() -> ubicar(-31.42, -64.19));
		Future<String> b = hilos.submit(() -> ubicar(-31.43, -64.20));
		List<String> resultados = List.of(a.get(SEGUNDOS_MAXIMOS, TimeUnit.SECONDS), b.get(SEGUNDOS_MAXIMOS, TimeUnit.SECONDS));

		// Una se hizo; la otra falló limpio (409 YA_UBICADO o CONFLICTO): nunca un error inesperado.
		assertThat(resultados.stream().filter("OK"::equals).count()).isEqualTo(1);
		for (String r : resultados) {
			assertThat(r).matches("OK|YaUbicadoException|PessimisticLockingFailureException|CannotAcquireLockException");
		}
		assertThat(jdbc.queryForObject("select count(*) from reclamo_estado where id_reclamo = ? and observacion = ?",
				Integer.class, reclamo.getId(), "Ubicó el reclamo en el mapa")).isEqualTo(1);
		assertThat(jdbc.queryForObject("select count(*) from reclamo where id = ? and latitud is not null and longitud is not null",
				Integer.class, reclamo.getId())).isEqualTo(1);
	}
}
