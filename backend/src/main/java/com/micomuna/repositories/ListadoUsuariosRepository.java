package com.micomuna.repositories;

import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Repository;

import com.micomuna.entities.Usuario;
import com.micomuna.enums.DireccionOrden;
import com.micomuna.enums.EstadoUsuario;
import com.micomuna.enums.OrdenUsuarios;
import com.micomuna.enums.Rol;
import com.micomuna.models.FiltrosDeUsuarios;
import com.micomuna.models.FiltrosDelPanel;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;
import jakarta.persistence.TypedQuery;

// Consultas de la lista de usuarios de la comuna: la página, el total y las cantidades por estado y por rol comparten los
// mismos filtros (opcionales), por eso la consulta se arma por partes. Lo que se concatena son SIEMPRE fragmentos fijos de
// este archivo: todo valor que viene del usuario (rol, texto) va como parámetro enlazado, nunca en el texto.
// Todas filtran por la comuna del token, así que nunca devuelven al superadmin (no tiene comuna).
@Repository
public class ListadoUsuariosRepository {

	// Carácter de escape del LIKE: el texto buscado puede traer % y _ y se buscan tal cual.
	private static final char ESCAPE = '!';

	// Mismas reglas que UsuarioComunaDto.estadoDe: desactivado tiene prioridad sobre pendiente.
	private static final String ES_INACTIVO = "u.activo = false";
	private static final String ES_PENDIENTE = "(u.activo = true and u.claveHash is null)";
	private static final String ES_ACTIVO = "(u.activo = true and u.claveHash is not null)";

	@PersistenceContext
	private EntityManager em;

	// Minúsculas y sin tildes en las vocales (translate es de Oracle); los literales son fijos.
	private static String sinTildes(String columna) {
		return "function('translate', lower(" + columna + "), '" + FiltrosDelPanel.CON_TILDES + "', '"
				+ FiltrosDelPanel.SIN_TILDES + "')";
	}

	private record Donde(String jpql, Map<String, Object> parametros) {
	}

	private static Donde donde(Long comunaId, FiltrosDeUsuarios f) {
		StringBuilder jpql = new StringBuilder(" where u.comuna.id = :comuna");
		Map<String, Object> parametros = new LinkedHashMap<>();
		parametros.put("comuna", comunaId);
		if (f.rol() != null) {
			jpql.append(" and u.rol = :rol");
			parametros.put("rol", f.rol());
		}
		if (f.estado() != null) {
			jpql.append(" and ").append(switch (f.estado()) {
				case INACTIVO -> ES_INACTIVO;
				case PENDIENTE -> ES_PENDIENTE;
				case ACTIVO -> ES_ACTIVO;
			});
		}
		if (f.texto() != null) {
			// Sin distinguir mayúsculas ni tildes: la columna se pasa a minúsculas y sin tildes en las vocales y se compara
			// con el texto ya normalizado en Java. translate() es de Oracle; los literales son fijos.
			String nombre = "cast(" + sinTildes("u.nombre") + " as string)";
			String correo = "cast(" + sinTildes("u.correo") + " as string)";
			jpql.append(" and (").append(nombre).append(" like :patron escape '").append(ESCAPE).append("' or ")
					.append(correo).append(" like :patron escape '").append(ESCAPE).append("')");
			parametros.put("patron", "%" + escapar(f.texto()) + "%");
		}
		return new Donde(jpql.toString(), parametros);
	}

	private static String escapar(String texto) {
		StringBuilder resultado = new StringBuilder(texto.length() + 4);
		for (char c : texto.toCharArray()) {
			if (c == ESCAPE || c == '%' || c == '_') {
				resultado.append(ESCAPE);
			}
			resultado.append(c);
		}
		return resultado.toString();
	}

	private static void enlazar(Query consulta, Donde donde) {
		donde.parametros().forEach(consulta::setParameter);
	}

	// ---- Página y total

	public List<Usuario> listar(Long comunaId, FiltrosDeUsuarios filtros, OrdenUsuarios orden, DireccionOrden direccion,
			int pagina, int tamanio) {
		Donde donde = donde(comunaId, filtros);
		TypedQuery<Usuario> consulta = em.createQuery(
				"select u from Usuario u" + donde.jpql() + " order by " + ordenar(orden, direccion), Usuario.class);
		enlazar(consulta, donde);
		consulta.setFirstResult(pagina * tamanio);
		consulta.setMaxResults(tamanio);
		return consulta.getResultList();
	}

	// El "order by", armado solo con fragmentos fijos (la dirección sale de un enum, nunca del texto del usuario).
	// Rol: VECINO, AGENTE, ADMINISTRATIVO, ADMIN_COMUNA. Estado: ACTIVO, PENDIENTE, INACTIVO. Nombre y correo, sin tildes ni
	// mayúsculas. Siempre se desempata por nombre (ascendente) y después por id.
	private static String ordenar(OrdenUsuarios orden, DireccionOrden direccion) {
		String dir = direccion.jpql();
		String desempate = sinTildes("u.nombre") + " asc, u.nombre asc, u.id asc";
		return switch (orden) {
			case NOMBRE -> sinTildes("u.nombre") + " " + dir + ", u.nombre " + dir + ", u.id asc";
			case CORREO -> sinTildes("u.correo") + " " + dir + ", " + desempate;
			case ROL -> "case u.rol when com.micomuna.enums.Rol.VECINO then 1"
					+ " when com.micomuna.enums.Rol.AGENTE then 2"
					+ " when com.micomuna.enums.Rol.ADMINISTRATIVO then 3 else 4 end " + dir + ", " + desempate;
			case ESTADO -> "case when u.activo = false then 3 when u.claveHash is null then 2 else 1 end " + dir + ", "
					+ desempate;
			case CREADO_EN -> "u.creadoEn " + dir + ", " + desempate;
		};
	}

	public long contar(Long comunaId, FiltrosDeUsuarios filtros) {
		Donde donde = donde(comunaId, filtros);
		Query consulta = em.createQuery("select count(u) from Usuario u" + donde.jpql());
		enlazar(consulta, donde);
		return ((Number) consulta.getSingleResult()).longValue();
	}

	// ---- Cantidades para las insignias de los filtros

	// Por estado, con los filtros salvo el de estado. Siempre trae los tres, con 0 si no hay.
	public Map<EstadoUsuario, Long> contarPorEstado(Long comunaId, FiltrosDeUsuarios filtros) {
		Donde donde = donde(comunaId, filtros.sinEstado());
		Query consulta = em.createQuery("select sum(case when " + ES_ACTIVO + " then 1 else 0 end), sum(case when "
				+ ES_PENDIENTE + " then 1 else 0 end), sum(case when " + ES_INACTIVO + " then 1 else 0 end) from Usuario u"
				+ donde.jpql(), Object[].class);
		enlazar(consulta, donde);
		Object[] c = (Object[]) consulta.getSingleResult();
		Map<EstadoUsuario, Long> cantidades = new EnumMap<>(EstadoUsuario.class);
		cantidades.put(EstadoUsuario.ACTIVO, c[0] == null ? 0L : ((Number) c[0]).longValue());
		cantidades.put(EstadoUsuario.PENDIENTE, c[1] == null ? 0L : ((Number) c[1]).longValue());
		cantidades.put(EstadoUsuario.INACTIVO, c[2] == null ? 0L : ((Number) c[2]).longValue());
		return cantidades;
	}

	// Por rol, con los filtros salvo el de rol (solo hay filas de los roles que tienen usuarios).
	public Map<Rol, Long> contarPorRol(Long comunaId, FiltrosDeUsuarios filtros) {
		Donde donde = donde(comunaId, filtros.sinRol());
		Query consulta = em.createQuery("select u.rol, count(u) from Usuario u" + donde.jpql() + " group by u.rol",
				Object[].class);
		enlazar(consulta, donde);
		Map<Rol, Long> cantidades = new EnumMap<>(Rol.class);
		for (Object fila : consulta.getResultList()) {
			Object[] c = (Object[]) fila;
			cantidades.put((Rol) c[0], ((Number) c[1]).longValue());
		}
		return cantidades;
	}
}
