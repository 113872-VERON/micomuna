package com.micomuna.services;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Collator;
import java.time.Clock;
import java.time.Duration;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.micomuna.constants.Fechas;
import com.micomuna.dtos.CantidadPorSemanaDto;
import com.micomuna.dtos.CantidadPorTipoDto;
import com.micomuna.dtos.DescartePorMotivoDto;
import com.micomuna.dtos.MetricasAgenteDto;
import com.micomuna.dtos.MetricasDto;
import com.micomuna.dtos.PendientesDto;
import com.micomuna.dtos.PendientesPorEstadoDto;
import com.micomuna.dtos.PrecisionIaDto;
import com.micomuna.dtos.PrecisionIaDuplicadosDto;
import com.micomuna.dtos.PrecisionIaPrioridadDto;
import com.micomuna.dtos.PrecisionIaTipoDto;
import com.micomuna.dtos.ReclamoMasAntiguoDto;
import com.micomuna.dtos.ResolucionPorTipoDto;
import com.micomuna.dtos.ResumenPeriodoDto;
import com.micomuna.dtos.TramoAntiguedadDto;
import com.micomuna.entities.TipoReclamo;
import com.micomuna.enums.MotivoDescarte;
import com.micomuna.exceptions.PeticionInvalidaException;
import com.micomuna.repositories.MetricasRepository;
import com.micomuna.repositories.TipoReclamoRepository;
import com.micomuna.security.ComunaActual;

import lombok.RequiredArgsConstructor;

// Métricas simples del panel (MC-21). Los días son de calendario argentino y el rango incluye los dos extremos: desde
// las 00:00 del primer día hasta las 24:00 del último. La comuna sale siempre del token (ComunaActual).
// Este servicio NO controla roles: el controlador exige el personal.
@Service
@RequiredArgsConstructor
public class MetricasService {

	private static final Logger log = LoggerFactory.getLogger(MetricasService.class);

	public static final int DIAS_POR_DEFECTO = 30;
	public static final int DIAS_MAXIMOS = 366;

	private final MetricasRepository metricas;
	private final TipoReclamoRepository tipos;
	private final ComunaActual comunaActual;
	private final Clock reloj;

	// desde y hasta llegan como texto (AAAA-MM-DD) para poder responder VALIDACION si están mal escritas. Sin ninguna de
	// las dos: los últimos 30 días hasta hoy (hoy incluido). Con una sola: VALIDACION.
	@Transactional(readOnly = true)
	public MetricasDto calcular(String desdeTexto, String hastaTexto) {
		LocalDate desde = fecha(desdeTexto, "desde");
		LocalDate hasta = fecha(hastaTexto, "hasta");
		if ((desde == null) != (hasta == null)) {
			throw new PeticionInvalidaException("VALIDACION", "Mandá las dos fechas (desde y hasta) o ninguna.");
		}
		if (desde == null) {
			hasta = LocalDate.now(reloj);
			desde = hasta.minusDays(DIAS_POR_DEFECTO - 1L);
		}
		if (desde.isAfter(hasta)) {
			throw new PeticionInvalidaException("FECHAS_INVALIDAS", "La fecha desde no puede ser posterior a la fecha hasta.");
		}
		long dias = ChronoUnit.DAYS.between(desde, hasta) + 1;
		if (dias > DIAS_MAXIMOS) {
			throw new PeticionInvalidaException("RANGO_MUY_LARGO", "El rango puede tener hasta " + DIAS_MAXIMOS + " días.");
		}

		Long comuna = comunaActual.id();
		Instant inicio = comienzoDelDia(desde);
		Instant fin = comienzoDelDia(hasta.plusDays(1));

		// 1) Por tipo (y sin asignar), en el orden de los tipos, con 0 donde no hubo.
		Map<String, MetricasRepository.TotalDeTipo> totales = new HashMap<>();
		metricas.totalesPorTipo(comuna, inicio, fin).forEach(t -> totales.put(t.tipo(), t));
		List<CantidadPorTipoDto> porTipo = new ArrayList<>();
		long creados = 0;
		long sinAsignar = 0;
		for (TipoReclamo tipo : tipos.findAllByOrderByOrdenAsc()) {
			MetricasRepository.TotalDeTipo total = totales.get(tipo.getCodigo());
			long cantidad = total == null ? 0 : total.cantidad();
			porTipo.add(new CantidadPorTipoDto(tipo.getCodigo(), tipo.getNombre(), cantidad));
			creados += cantidad;
			sinAsignar += total == null ? 0 : total.sinAsignar();
		}

		// 2) Por semana (lunes a domingo, recortadas al rango).
		List<LocalDate[]> semanas = semanas(desde, hasta);
		List<Instant[]> tramos = new ArrayList<>();
		for (LocalDate[] s : semanas) {
			tramos.add(new Instant[] { comienzoDelDia(s[0]), comienzoDelDia(s[1].plusDays(1)) });
		}
		List<Long> cantidades = metricas.creadosPorTramo(comuna, tramos);
		List<CantidadPorSemanaDto> porSemana = new ArrayList<>();
		for (int i = 0; i < semanas.size(); i++) {
			porSemana.add(new CantidadPorSemanaDto(semanas.get(i)[0], semanas.get(i)[1], cantidades.get(i)));
		}

		// 3) Resueltos en el rango y su tiempo promedio (de la creación a esa resolución).
		List<MetricasRepository.Resuelto> resueltos = metricas.resueltosEnElRango(comuna, inicio, fin);
		Double promedio = null;
		if (!resueltos.isEmpty()) {
			long milisegundos = 0;
			for (MetricasRepository.Resuelto r : resueltos) {
				milisegundos += milisegundosDeResolucion(comuna, r);
			}
			promedio = BigDecimal.valueOf(milisegundos)
					.divide(BigDecimal.valueOf(resueltos.size() * 3_600_000L), 1, RoundingMode.HALF_UP).doubleValue();
		}

		// 4) Los tres números nuevos del período y los mismos del período anterior (el inmediato anterior, del mismo largo).
		ResumenPeriodoDto actual = resumen(comuna, desde, hasta, creados, resueltos.size());
		LocalDate desdeAnterior = desde.minusDays(dias);
		LocalDate hastaAnterior = desde.minusDays(1);
		Instant inicioAnterior = comienzoDelDia(desdeAnterior);
		long creadosAnterior = metricas.totalesPorTipo(comuna, inicioAnterior, inicio).stream()
				.mapToLong(MetricasRepository.TotalDeTipo::cantidad).sum();
		long resueltosAnterior = metricas.resueltosEnElRango(comuna, inicioAnterior, inicio).size();
		ResumenPeriodoDto anterior = resumen(comuna, desdeAnterior, hastaAnterior, creadosAnterior, resueltosAnterior);

		// 5) Lo que no depende del período (pendientes de hoy) y lo que sí (resolución por tipo, descartes, agentes, IA).
		PendientesDto pendientes = pendientes(comuna, Instant.now(reloj));
		List<ResolucionPorTipoDto> resolucionPorTipo = resolucionPorTipo(comuna, inicio, fin);
		List<DescartePorMotivoDto> descartes = descartesPorMotivo(comuna, inicio, fin);
		List<MetricasAgenteDto> porAgente = porAgente(comuna, inicio, fin);
		PrecisionIaDto ia = precisionIa(comuna, inicio, fin);

		return new MetricasDto(desde, hasta, (int) dias, creados, resueltos.size(), promedio, sinAsignar, porTipo, porSemana,
				actual.tasaResolucion(), actual.medianaDiasHastaAsignar(), actual.medianaDiasHastaResolver(), anterior, pendientes,
				resolucionPorTipo, descartes, porAgente, ia);
	}

	// Los números comparables de un período: la tasa de resolución y las dos medianas, junto con las cuentas ya calculadas.
	private ResumenPeriodoDto resumen(Long comuna, LocalDate desde, LocalDate hasta, long creados, long resueltos) {
		Instant inicio = comienzoDelDia(desde);
		Instant fin = comienzoDelDia(hasta.plusDays(1));
		return new ResumenPeriodoDto(desde, hasta, creados, resueltos, tasa(resueltos, creados),
				metricas.medianaDiasHastaAsignar(comuna, inicio, fin), metricas.medianaDiasHastaResolver(comuna, inicio, fin));
	}

	// Resueltos sobre creados por 100, con un decimal. Vacío si no hubo creados (no se puede dividir por cero). Puede pasar de
	// 100: se resolvieron reclamos creados en períodos anteriores.
	static Double tasa(long resueltos, long creados) {
		if (creados == 0) {
			return null;
		}
		return BigDecimal.valueOf(resueltos * 100L).divide(BigDecimal.valueOf(creados), 1, RoundingMode.HALF_UP).doubleValue();
	}

	// Los pendientes de hoy: por estado, por tramo de antigüedad (siempre los cuatro, en orden) y el más viejo.
	private PendientesDto pendientes(Long comuna, Instant ahora) {
		long[] porEstado = new long[3];
		long[] tramos = new long[4];
		for (MetricasRepository.PendientesDeEstado p : metricas.pendientesPorEstado(comuna, ahora)) {
			long total = p.hasta2() + p.de3a7() + p.de8a30() + p.masDe30();
			switch (p.estado()) {
				case RECIBIDO -> porEstado[0] = total;
				case ASIGNADO -> porEstado[1] = total;
				case EN_REPARACION -> porEstado[2] = total;
				default -> {
				}
			}
			tramos[0] += p.hasta2();
			tramos[1] += p.de3a7();
			tramos[2] += p.de8a30();
			tramos[3] += p.masDe30();
		}
		List<TramoAntiguedadDto> porAntiguedad = List.of(new TramoAntiguedadDto("0-2", tramos[0]),
				new TramoAntiguedadDto("3-7", tramos[1]), new TramoAntiguedadDto("8-30", tramos[2]),
				new TramoAntiguedadDto("MAS_30", tramos[3]));
		MetricasRepository.Pendiente masViejo = metricas.pendienteMasAntiguo(comuna);
		ReclamoMasAntiguoDto masAntiguo = masViejo == null ? null
				: new ReclamoMasAntiguoDto(masViejo.numero(), masViejo.estado(),
						Math.max(0, Duration.between(masViejo.creadoEn(), ahora).toDays()));
		return new PendientesDto(new PendientesPorEstadoDto(porEstado[0], porEstado[1], porEstado[2]), porAntiguedad, masAntiguo);
	}

	// Los seis tipos en el orden de /api/tipos-reclamo, con 0 resueltos y mediana vacía donde no hubo.
	private List<ResolucionPorTipoDto> resolucionPorTipo(Long comuna, Instant inicio, Instant fin) {
		Map<String, MetricasRepository.ResueltosDeTipo> porCodigo = new HashMap<>();
		metricas.resueltosPorTipo(comuna, inicio, fin).forEach(t -> porCodigo.put(t.tipo(), t));
		List<ResolucionPorTipoDto> resultado = new ArrayList<>();
		for (TipoReclamo tipo : tipos.findAllByOrderByOrdenAsc()) {
			MetricasRepository.ResueltosDeTipo fila = porCodigo.get(tipo.getCodigo());
			resultado.add(new ResolucionPorTipoDto(tipo.getCodigo(), tipo.getNombre(), fila == null ? 0 : fila.cantidad(),
					fila == null ? null : fila.medianaDias()));
		}
		return resultado;
	}

	// Todos los motivos de descarte en el orden fijo del enum, con 0 donde no hubo.
	private List<DescartePorMotivoDto> descartesPorMotivo(Long comuna, Instant inicio, Instant fin) {
		Map<MotivoDescarte, Long> cuentas = metricas.descartadosPorMotivo(comuna, inicio, fin);
		List<DescartePorMotivoDto> resultado = new ArrayList<>();
		for (MotivoDescarte motivo : MotivoDescarte.values()) {
			resultado.add(new DescartePorMotivoDto(motivo, motivo.getNombre(), cuentas.getOrDefault(motivo, 0L)));
		}
		return resultado;
	}

	// Los agentes activos de la comuna, por nombre. Un agente inactivo no aparece aunque haya resuelto en el período.
	private List<MetricasAgenteDto> porAgente(Long comuna, Instant inicio, Instant fin) {
		Map<Long, Long> enCurso = metricas.enCursoPorAgente(comuna);
		Map<Long, MetricasRepository.ResueltosDeAgente> resueltos = new HashMap<>();
		metricas.resueltosPorAgente(comuna, inicio, fin).forEach(r -> resueltos.put(r.idAgente(), r));
		Collator orden = Collator.getInstance(Locale.forLanguageTag("es-AR"));
		List<MetricasRepository.AgenteActivo> agentes = new ArrayList<>(metricas.agentesActivos(comuna));
		agentes.sort(Comparator.comparing(MetricasRepository.AgenteActivo::nombre, orden)
				.thenComparing(MetricasRepository.AgenteActivo::id));
		List<MetricasAgenteDto> resultado = new ArrayList<>();
		for (MetricasRepository.AgenteActivo a : agentes) {
			MetricasRepository.ResueltosDeAgente r = resueltos.get(a.id());
			resultado.add(new MetricasAgenteDto(a.id(), a.nombre(), enCurso.getOrDefault(a.id(), 0L), r == null ? 0 : r.cantidad(),
					r == null ? null : r.medianaDias()));
		}
		return resultado;
	}

	// Cuánto acertó la IA sobre los reclamos creados en el período. La IA solo sugiere: se mide lo que decidió el personal.
	private PrecisionIaDto precisionIa(Long comuna, Instant inicio, Instant fin) {
		MetricasRepository.ParDeCuentas tipo = metricas.iaTipo(comuna, inicio, fin);
		MetricasRepository.ParDeCuentas prioridad = metricas.iaPrioridad(comuna, inicio, fin);
		MetricasRepository.ParDeCuentas duplicados = metricas.iaDuplicados(comuna, inicio, fin);
		return new PrecisionIaDto(new PrecisionIaTipoDto(tipo.primera(), tipo.segunda()),
				new PrecisionIaPrioridadDto(prioridad.primera(), prioridad.segunda()),
				new PrecisionIaDuplicadosDto(duplicados.primera(), duplicados.segunda()));
	}

	// Lo que tardó en resolverse. Si la resolución es anterior a la creación (un dato mal cargado) no se puede restar tiempo:
	// cuenta como 0 y queda un aviso en el log, con el número de reclamo y la comuna (sin datos personales).
	static long milisegundosDeResolucion(Long comuna, MetricasRepository.Resuelto r) {
		long milisegundos = r.resueltoEn().toEpochMilli() - r.creadoEn().toEpochMilli();
		if (milisegundos < 0) {
			log.warn("Métricas: el reclamo N° {} de la comuna {} figura resuelto antes de haberse creado ({} ms); se cuenta como 0.",
					r.numero(), comuna, milisegundos);
			return 0;
		}
		return milisegundos;
	}

	// Cada semana va de lunes a domingo; la primera y la última se recortan al rango.
	static List<LocalDate[]> semanas(LocalDate desde, LocalDate hasta) {
		List<LocalDate[]> semanas = new ArrayList<>();
		LocalDate inicio = desde;
		while (!inicio.isAfter(hasta)) {
			LocalDate domingo = inicio.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY));
			LocalDate fin = domingo.isAfter(hasta) ? hasta : domingo;
			semanas.add(new LocalDate[] { inicio, fin });
			inicio = fin.plusDays(1);
		}
		return semanas;
	}

	private static Instant comienzoDelDia(LocalDate dia) {
		return dia.atStartOfDay(Fechas.ARGENTINA).toInstant();
	}

	private static LocalDate fecha(String texto, String campo) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(texto.strip());
		} catch (DateTimeParseException e) {
			throw new PeticionInvalidaException("VALIDACION", "La fecha «" + campo + "» tiene que ser AAAA-MM-DD.");
		}
	}
}
