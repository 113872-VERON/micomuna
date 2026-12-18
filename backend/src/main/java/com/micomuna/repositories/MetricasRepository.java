package com.micomuna.repositories;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Repository;

import com.micomuna.enums.DecisionSugerenciaIa;
import com.micomuna.enums.EstadoReclamo;
import com.micomuna.enums.EstadoSugerenciaIa;
import com.micomuna.enums.MotivoDescarte;
import com.micomuna.enums.Rol;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.Query;

// Consultas agregadas de las métricas del panel (MC-21). Todas filtran por la comuna del token y trabajan sobre
// instantes [inicio, fin) ya calculados por el servicio (días de calendario argentino). Ninguna lee imágenes ni arma
// entidades Reclamo: o devuelven cuentas agrupadas o solo dos fechas por fila.
@Repository
public class MetricasRepository {

	// Un reclamo resuelto dentro del rango: su número, cuándo se creó y cuándo se resolvió por última vez.
	public record Resuelto(Integer numero, Instant creadoEn, Instant resueltoEn) {
	}

	// Cuántos reclamos hay y cuántos siguen sin asignar, por tipo (código), entre los creados en el rango.
	public record TotalDeTipo(String tipo, long cantidad, long sinAsignar) {
	}

	// Pendientes de un estado y cuántos caen en cada tramo de antigüedad (0-2, 3-7, 8-30 y más de 30 días).
	public record PendientesDeEstado(EstadoReclamo estado, long hasta2, long de3a7, long de8a30, long masDe30) {
	}

	// Un reclamo pendiente: el más viejo de la comuna.
	public record Pendiente(Integer numero, EstadoReclamo estado, Instant creadoEn) {
	}

	// Resueltos de un tipo (código) y la mediana en días.
	public record ResueltosDeTipo(String tipo, long cantidad, Double medianaDias) {
	}

	// Resueltos por un usuario (agente) y la mediana en días de reparación.
	public record ResueltosDeAgente(Long idAgente, long cantidad, Double medianaDias) {
	}

	public record AgenteActivo(Long id, String nombre) {
	}

	// Dos cuentas de un mismo aspecto de la IA (aceptados y corregidos, iguales y distintas, vinculados y nuevos).
	public record ParDeCuentas(long primera, long segunda) {
	}

	// Un reclamo cuenta como resuelto en el rango por la ÚLTIMA vez que pasó a RESUELTO (la fila de historial con el id más
	// alto entre las que pasaron a RESUELTO), si esa fila cae dentro del rango: el mismo criterio de resueltosEnElRango.
	private static final String ULTIMA_RESOLUCION_EN_EL_RANGO = """
			e.estado = :resuelto
				and e.id = (select max(e2.id) from reclamo_estado e2 where e2.id_reclamo = r.id and e2.estado = :resuelto)
				and e.cambiado_en >= :inicio and e.cambiado_en < :fin
			""";

	// Los días entre dos instantes, con fracción (CAST a DATE descarta las fracciones de segundo). Un dato mal cargado que dé
	// negativo cuenta como 0, igual que milisegundosDeResolucion en el servicio.
	private static String dias(String hasta, String desde) {
		return "greatest(0, cast(" + hasta + " as date) - cast(" + desde + " as date))";
	}

	private static final List<EstadoReclamo> ABIERTOS = List.of(EstadoReclamo.RECIBIDO, EstadoReclamo.ASIGNADO,
			EstadoReclamo.EN_REPARACION);

	@PersistenceContext
	private EntityManager em;

	// Una sola consulta: un grupo por tipo con la cantidad y los que hoy siguen en RECIBIDO.
	public List<TotalDeTipo> totalesPorTipo(Long comunaId, Instant inicio, Instant fin) {
		List<Object[]> filas = em.createQuery("""
				select t.codigo, count(r), sum(case when r.estado = :recibido then 1 else 0 end)
				from Reclamo r join r.tipo t
				where r.comuna.id = :comuna and r.creadoEn >= :inicio and r.creadoEn < :fin
				group by t.codigo
				""", Object[].class)
				.setParameter("recibido", EstadoReclamo.RECIBIDO).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getResultList();
		List<TotalDeTipo> totales = new ArrayList<>();
		for (Object[] f : filas) {
			totales.add(new TotalDeTipo((String) f[0], ((Number) f[1]).longValue(),
					f[2] == null ? 0 : ((Number) f[2]).longValue()));
		}
		return totales;
	}

	// Una sola consulta para todas las semanas: una suma condicional por tramo [inicio, fin). Devuelve la cantidad de
	// reclamos creados en cada tramo, en el mismo orden. Son pocos tramos (366 días son a lo sumo 53 semanas).
	public List<Long> creadosPorTramo(Long comunaId, List<Instant[]> tramos) {
		StringBuilder jpql = new StringBuilder("select ");
		Map<String, Object> parametros = new LinkedHashMap<>();
		for (int i = 0; i < tramos.size(); i++) {
			if (i > 0) {
				jpql.append(", ");
			}
			jpql.append("sum(case when r.creadoEn >= :i").append(i).append(" and r.creadoEn < :f").append(i)
					.append(" then 1 else 0 end)");
			parametros.put("i" + i, tramos.get(i)[0]);
			parametros.put("f" + i, tramos.get(i)[1]);
		}
		jpql.append(" from Reclamo r where r.comuna.id = :comuna and r.creadoEn >= :desde and r.creadoEn < :hasta");
		Query consulta = em.createQuery(jpql.toString());
		parametros.forEach(consulta::setParameter);
		consulta.setParameter("comuna", comunaId).setParameter("desde", tramos.get(0)[0])
				.setParameter("hasta", tramos.get(tramos.size() - 1)[1]);
		Object resultado = consulta.getSingleResult();
		Object[] sumas = tramos.size() == 1 ? new Object[] { resultado } : (Object[]) resultado;
		List<Long> cantidades = new ArrayList<>();
		for (Object suma : sumas) {
			cantidades.add(suma == null ? 0L : ((Number) suma).longValue());
		}
		return cantidades;
	}

	// De cada reclamo de la comuna, la última vez que pasó a RESUELTO (la fila de historial con el id más alto entre las
	// que pasaron a RESUELTO) si cae dentro del rango, aunque el reclamo se haya creado antes o se haya reabierto después.
	// Devuelve solo número y las dos fechas de cada uno: no hay entidades ni imágenes.
	public List<Resuelto> resueltosEnElRango(Long comunaId, Instant inicio, Instant fin) {
		List<Object[]> filas = em.createQuery("""
				select r.numero, r.creadoEn, e.cambiadoEn
				from ReclamoEstado e join e.reclamo r
				where r.comuna.id = :comuna and e.estado = :resuelto
					and e.id = (select max(e2.id) from ReclamoEstado e2 where e2.reclamo.id = r.id and e2.estado = :resuelto)
					and e.cambiadoEn >= :inicio and e.cambiadoEn < :fin
				""", Object[].class)
				.setParameter("resuelto", EstadoReclamo.RESUELTO).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getResultList();
		List<Resuelto> resueltos = new ArrayList<>();
		for (Object[] f : filas) {
			resueltos.add(new Resuelto((Integer) f[0], (Instant) f[1], (Instant) f[2]));
		}
		return resueltos;
	}

	// ---- MC-102: comparación con el período anterior, medianas, pendientes, descartes, agentes y precisión de la IA.
	// Las medianas usan MEDIAN() de Oracle sobre la diferencia de fechas; todos los valores van como parámetros enlazados.

	// Mediana de días entre la creación y la PRIMERA vez que pasó a ASIGNADO, de los reclamos cuya primera asignación cae en
	// el rango. Null si no hubo ninguno.
	public Double medianaDiasHastaAsignar(Long comunaId, Instant inicio, Instant fin) {
		Object mediana = em.createNativeQuery("""
				select median(%s)
				from (select r.creado_en as creado, min(e.cambiado_en) as primera
					from reclamo_estado e join reclamo r on r.id = e.id_reclamo
					where r.id_comuna = :comuna and e.estado = :asignado
					group by r.id, r.creado_en) a
				where a.primera >= :inicio and a.primera < :fin
				""".formatted(dias("a.primera", "a.creado")))
				.setParameter("asignado", EstadoReclamo.ASIGNADO.name()).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getSingleResult();
		return decimal(mediana);
	}

	// Mediana de días entre la creación y la última resolución, de los resueltos del rango. Null si no hubo.
	public Double medianaDiasHastaResolver(Long comunaId, Instant inicio, Instant fin) {
		Object mediana = em.createNativeQuery("""
				select median(%s)
				from reclamo_estado e join reclamo r on r.id = e.id_reclamo
				where r.id_comuna = :comuna and %s
				""".formatted(dias("e.cambiado_en", "r.creado_en"), ULTIMA_RESOLUCION_EN_EL_RANGO))
				.setParameter("resuelto", EstadoReclamo.RESUELTO.name()).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getSingleResult();
		return decimal(mediana);
	}

	// Resueltos del rango por tipo (código) y su mediana de días. Solo vienen los tipos que tuvieron resueltos.
	@SuppressWarnings("unchecked")
	public List<ResueltosDeTipo> resueltosPorTipo(Long comunaId, Instant inicio, Instant fin) {
		List<Object[]> filas = em.createNativeQuery("""
				select t.codigo, count(*), median(%s)
				from reclamo_estado e join reclamo r on r.id = e.id_reclamo join tipo_reclamo t on t.id = r.id_tipo
				where r.id_comuna = :comuna and %s
				group by t.codigo
				""".formatted(dias("e.cambiado_en", "r.creado_en"), ULTIMA_RESOLUCION_EN_EL_RANGO))
				.setParameter("resuelto", EstadoReclamo.RESUELTO.name()).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getResultList();
		List<ResueltosDeTipo> resultado = new ArrayList<>();
		for (Object[] f : filas) {
			resultado.add(new ResueltosDeTipo((String) f[0], ((Number) f[1]).longValue(), decimal(f[2])));
		}
		return resultado;
	}

	// Cuántos reclamos que hoy están DESCARTADO pasaron a ese estado dentro del rango, por motivo.
	public Map<MotivoDescarte, Long> descartadosPorMotivo(Long comunaId, Instant inicio, Instant fin) {
		List<Object[]> filas = em.createQuery("""
				select r.motivoDescarte, count(r)
				from Reclamo r
				where r.comuna.id = :comuna and r.estado = :descartado and r.motivoDescarte is not null
					and (select max(e.cambiadoEn) from ReclamoEstado e where e.reclamo = r and e.estado = :descartado) >= :inicio
					and (select max(e.cambiadoEn) from ReclamoEstado e where e.reclamo = r and e.estado = :descartado) < :fin
				group by r.motivoDescarte
				""", Object[].class)
				.setParameter("descartado", EstadoReclamo.DESCARTADO).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getResultList();
		Map<MotivoDescarte, Long> cuentas = new LinkedHashMap<>();
		for (Object[] f : filas) {
			cuentas.put((MotivoDescarte) f[0], ((Number) f[1]).longValue());
		}
		return cuentas;
	}

	// Los pendientes de hoy (RECIBIDO, ASIGNADO y EN_REPARACION) por estado, repartidos en tramos de antigüedad. Los cortes son
	// instantes: un reclamo tiene N días completos si se creó N*24 horas o más antes de `ahora`. 0-2 es lo creado después de
	// `ahora - 3 días`; 3-7, hasta `ahora - 8 días` (sin incluir); 8-30, hasta `ahora - 31 días` (sin incluir); el resto, más de 30.
	public List<PendientesDeEstado> pendientesPorEstado(Long comunaId, Instant ahora) {
		Instant corte3 = ahora.minus(3, ChronoUnit.DAYS);
		Instant corte8 = ahora.minus(8, ChronoUnit.DAYS);
		Instant corte31 = ahora.minus(31, ChronoUnit.DAYS);
		List<Object[]> filas = em.createQuery("""
				select r.estado,
					sum(case when r.creadoEn > :corte3 then 1 else 0 end),
					sum(case when r.creadoEn <= :corte3 and r.creadoEn > :corte8 then 1 else 0 end),
					sum(case when r.creadoEn <= :corte8 and r.creadoEn > :corte31 then 1 else 0 end),
					sum(case when r.creadoEn <= :corte31 then 1 else 0 end)
				from Reclamo r
				where r.comuna.id = :comuna and r.estado in :abiertos
				group by r.estado
				""", Object[].class)
				.setParameter("abiertos", ABIERTOS).setParameter("comuna", comunaId).setParameter("corte3", corte3)
				.setParameter("corte8", corte8).setParameter("corte31", corte31).getResultList();
		List<PendientesDeEstado> resultado = new ArrayList<>();
		for (Object[] f : filas) {
			resultado.add(new PendientesDeEstado((EstadoReclamo) f[0], largo(f[1]), largo(f[2]), largo(f[3]), largo(f[4])));
		}
		return resultado;
	}

	// El pendiente más viejo de la comuna (el de creación más antigua; a igual fecha, el de número menor). Null si no hay.
	public Pendiente pendienteMasAntiguo(Long comunaId) {
		List<Object[]> filas = em.createQuery("""
				select r.numero, r.estado, r.creadoEn
				from Reclamo r
				where r.comuna.id = :comuna and r.estado in :abiertos
				order by r.creadoEn asc, r.numero asc
				""", Object[].class)
				.setParameter("abiertos", ABIERTOS).setParameter("comuna", comunaId).setMaxResults(1).getResultList();
		if (filas.isEmpty()) {
			return null;
		}
		Object[] f = filas.get(0);
		return new Pendiente((Integer) f[0], (EstadoReclamo) f[1], (Instant) f[2]);
	}

	// Los agentes activos de la comuna. El orden por nombre lo pone el servicio (con las reglas del idioma).
	public List<AgenteActivo> agentesActivos(Long comunaId) {
		List<Object[]> filas = em.createQuery("""
				select u.id, u.nombre from Usuario u
				where u.comuna.id = :comuna and u.rol = :agente and u.activo = true
				""", Object[].class).setParameter("agente", Rol.AGENTE).setParameter("comuna", comunaId).getResultList();
		List<AgenteActivo> resultado = new ArrayList<>();
		for (Object[] f : filas) {
			resultado.add(new AgenteActivo((Long) f[0], (String) f[1]));
		}
		return resultado;
	}

	// Reclamos que hoy están asignados a cada agente en ASIGNADO o EN_REPARACION.
	public Map<Long, Long> enCursoPorAgente(Long comunaId) {
		List<Object[]> filas = em.createQuery("""
				select r.agente.id, count(r) from Reclamo r
				where r.comuna.id = :comuna and r.agente is not null and r.estado in :enCurso
				group by r.agente.id
				""", Object[].class)
				.setParameter("enCurso", List.of(EstadoReclamo.ASIGNADO, EstadoReclamo.EN_REPARACION))
				.setParameter("comuna", comunaId).getResultList();
		Map<Long, Long> cuentas = new LinkedHashMap<>();
		for (Object[] f : filas) {
			cuentas.put((Long) f[0], ((Number) f[1]).longValue());
		}
		return cuentas;
	}

	// Por usuario que hizo el cambio: cuántos reclamos pasó a RESUELTO en el rango (por la última vez) y la mediana de días desde
	// la última vez que pasaron a EN_REPARACION antes de esa resolución hasta la resolución.
	@SuppressWarnings("unchecked")
	public List<ResueltosDeAgente> resueltosPorAgente(Long comunaId, Instant inicio, Instant fin) {
		List<Object[]> filas = em.createNativeQuery("""
				select e.id_usuario, count(*), median(%s)
				from reclamo_estado e join reclamo r on r.id = e.id_reclamo
					left join reclamo_estado rep on rep.id = (select max(x.id) from reclamo_estado x
						where x.id_reclamo = e.id_reclamo and x.estado = :enReparacion and x.id < e.id)
				where r.id_comuna = :comuna and e.id_usuario is not null and %s
				group by e.id_usuario
				""".formatted(dias("e.cambiado_en", "rep.cambiado_en"), ULTIMA_RESOLUCION_EN_EL_RANGO))
				.setParameter("enReparacion", EstadoReclamo.EN_REPARACION.name())
				.setParameter("resuelto", EstadoReclamo.RESUELTO.name()).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getResultList();
		List<ResueltosDeAgente> resultado = new ArrayList<>();
		for (Object[] f : filas) {
			resultado.add(new ResueltosDeAgente(((Number) f[0]).longValue(), ((Number) f[1]).longValue(), decimal(f[2])));
		}
		return resultado;
	}

	// IA, tipo: sobre los reclamos creados en el rango con sugerencia vigente HECHA (la fila más nueva). Aceptado: el personal
	// la aceptó, o nadie decidió y el tipo sugerido es el que eligió el vecino. Corregido: el personal eligió otro tipo.
	public ParDeCuentas iaTipo(Long comunaId, Instant inicio, Instant fin) {
		Object[] f = em.createQuery("""
				select sum(case when s.decision = :aceptada or (s.decision is null and s.tipoSugerido = t.codigo) then 1 else 0 end),
					sum(case when s.decision = :corregida then 1 else 0 end)
				from Reclamo r join r.tipo t join SugerenciaIa s on s.idReclamo = r.id
				where r.comuna.id = :comuna and r.creadoEn >= :inicio and r.creadoEn < :fin
					and s.estado = :hecha and s.id = (select max(s2.id) from SugerenciaIa s2 where s2.idReclamo = r.id)
				""", Object[].class)
				.setParameter("aceptada", DecisionSugerenciaIa.ACEPTADA).setParameter("corregida", DecisionSugerenciaIa.CORREGIDA)
				.setParameter("hecha", EstadoSugerenciaIa.HECHA).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getSingleResult();
		return new ParDeCuentas(largo(f[0]), largo(f[1]));
	}

	// IA, prioridad: de los creados en el rango con prioridad fijada por el personal y sugerencia vigente HECHA, cuántos tienen la
	// misma prioridad que sugirió la IA y cuántos otra.
	public ParDeCuentas iaPrioridad(Long comunaId, Instant inicio, Instant fin) {
		Object[] f = em.createQuery("""
				select sum(case when r.prioridad = s.prioridadSugerida then 1 else 0 end),
					sum(case when r.prioridad <> s.prioridadSugerida then 1 else 0 end)
				from Reclamo r join SugerenciaIa s on s.idReclamo = r.id
				where r.comuna.id = :comuna and r.creadoEn >= :inicio and r.creadoEn < :fin and r.prioridad is not null
					and s.estado = :hecha and s.id = (select max(s2.id) from SugerenciaIa s2 where s2.idReclamo = r.id)
				""", Object[].class)
				.setParameter("hecha", EstadoSugerenciaIa.HECHA).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getSingleResult();
		return new ParDeCuentas(largo(f[0]), largo(f[1]));
	}

	// IA, duplicados: de los creados en el rango, los descartados como duplicado (vinculados) y los que el personal marcó como
	// "es un reclamo nuevo". El aviso en sí no se guarda: se mide por la decisión del personal.
	public ParDeCuentas iaDuplicados(Long comunaId, Instant inicio, Instant fin) {
		Object[] f = em.createQuery("""
				select sum(case when r.motivoDescarte = :duplicado then 1 else 0 end),
					sum(case when r.noDuplicadoEn is not null then 1 else 0 end)
				from Reclamo r
				where r.comuna.id = :comuna and r.creadoEn >= :inicio and r.creadoEn < :fin
				""", Object[].class)
				.setParameter("duplicado", MotivoDescarte.DUPLICADO).setParameter("comuna", comunaId)
				.setParameter("inicio", inicio).setParameter("fin", fin).getSingleResult();
		return new ParDeCuentas(largo(f[0]), largo(f[1]));
	}

	private static long largo(Object suma) {
		return suma == null ? 0L : ((Number) suma).longValue();
	}

	// El número que devuelve Oracle (BigDecimal), redondeado a un decimal; null si no hubo filas.
	private static Double decimal(Object valor) {
		if (valor == null) {
			return null;
		}
		return new BigDecimal(valor.toString()).setScale(1, RoundingMode.HALF_UP).doubleValue();
	}
}
