package com.micomuna.services;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.micomuna.entities.Comuna;
import com.micomuna.entities.Reclamo;
import com.micomuna.entities.ReclamoEstado;
import com.micomuna.entities.Usuario;
import com.micomuna.enums.EstadoReclamo;
import com.micomuna.enums.Rol;
import com.micomuna.exceptions.PeticionInvalidaException;
import com.micomuna.exceptions.ReclamoCerradoException;
import com.micomuna.exceptions.RecursoNoEncontradoException;
import com.micomuna.exceptions.YaUbicadoException;
import com.micomuna.repositories.ComunaRepository;
import com.micomuna.repositories.ReclamoEstadoRepository;
import com.micomuna.repositories.ReclamoRepository;
import com.micomuna.repositories.UsuarioRepository;
import com.micomuna.security.ComunaActual;

// Ubicar en el mapa un reclamo que llegó sin punto (MC-75, "Ubicación a confirmar"): lo hace el personal desde el panel.
// Igual que CambioDeTipoService, NO controla el rol (lo exige el endpoint con @PreAuthorize) pero sí que quien lo hace sea
// personal de la comuna. La comuna sale de ComunaActual; el reclamo se bloquea (SELECT ... FOR UPDATE WAIT 3) solo en el último paso: dos pedidos sobre
// el mismo reclamo se hacen de a uno y, si la espera vence, responde 409 CONFLICTO.
// No cambia el estado, no manda correos y no mueve actualizado_en (el reclamo se actualiza con una consulta directa).
@Service
public class UbicarReclamoService {

	private static final Logger log = LoggerFactory.getLogger(UbicarReclamoService.class);

	static final String NO_ENCONTRADO = "No encontramos ese reclamo.";
	static final String YA_UBICADO = "Este reclamo ya tiene ubicación en el mapa.";
	static final String TEXTO_DEL_HISTORIAL = "Ubicó el reclamo en el mapa";
	// Seis decimales, igual que el alta (columnas NUMBER(8,6) y (9,6)).
	private static final int DECIMALES = 6;
	private static final int DIRECCION_MAXIMA = 300;

	private final ReclamoRepository reclamos;
	private final ReclamoEstadoRepository historial;
	private final UsuarioRepository usuarios;
	private final ComunaRepository comunas;
	private final LimiteDeComuna limiteDeComuna;
	private final DireccionService direcciones;
	private final ComunaActual comunaActual;
	private final TransactionTemplate lectura;
	private final TransactionTemplate escritura;

	public UbicarReclamoService(ReclamoRepository reclamos, ReclamoEstadoRepository historial, UsuarioRepository usuarios,
			ComunaRepository comunas, LimiteDeComuna limiteDeComuna, DireccionService direcciones,
			ComunaActual comunaActual, PlatformTransactionManager transacciones) {
		this.reclamos = reclamos;
		this.historial = historial;
		this.usuarios = usuarios;
		this.comunas = comunas;
		this.limiteDeComuna = limiteDeComuna;
		this.direcciones = direcciones;
		this.comunaActual = comunaActual;
		this.lectura = new TransactionTemplate(transacciones);
		this.lectura.setReadOnly(true);
		this.lectura.setTimeout(CambioDeEstadoService.SEGUNDOS_MAXIMOS);
		this.escritura = new TransactionTemplate(transacciones);
		this.escritura.setTimeout(CambioDeEstadoService.SEGUNDOS_MAXIMOS);
	}

	// Errores: otra comuna o inexistente -> 404; RESUELTO o DESCARTADO -> 409 RECLAMO_CERRADO; ya tiene punto -> 409 YA_UBICADO;
	// punto fuera del límite de la comuna -> 400 FUERA_DE_COMUNA; bloqueo vencido -> 409 CONFLICTO.
	// La dirección aproximada es solo informativa: si el servicio de direcciones no responde (o se pasó de sus topes) el
	// reclamo queda ubicado y sin dirección.
	// Tres pasos, para no tener una fila bloqueada mientras se espera a un servicio externo (Nominatim):
	// 1) validar en una transacción corta y sin bloqueo; 2) buscar la dirección fuera de toda transacción; 3) en otra
	// transacción corta, con el reclamo bloqueado, volver a verificar todo y recién entonces guardar y escribir el historial.
	public void ubicar(Integer numero, double latitud, double longitud, Long idUsuario) {
		Long comunaId = comunaActual.id();
		BigDecimal lat = redondear(latitud);
		BigDecimal lng = redondear(longitud);

		lectura.executeWithoutResult(estado -> {
			Reclamo reclamo = reclamos.findByComunaIdAndNumero(comunaId, numero)
					.orElseThrow(() -> new RecursoNoEncontradoException(NO_ENCONTRADO));
			verificar(reclamo, idUsuario, comunaId);
			if (limiteDeComuna.ubicar(comunaId, lat.doubleValue(), lng.doubleValue()) == LimiteDeComuna.Resultado.FUERA) {
				String nombre = comunas.findById(comunaId).map(Comuna::getNombre).orElse("la comuna");
				throw new PeticionInvalidaException("FUERA_DE_COMUNA",
						"Ese lugar está fuera de " + nombre + ". Marcá un punto dentro de la comuna.");
			}
		});

		String direccion = buscarDireccion(idUsuario, lat, lng);

		escritura.executeWithoutResult(estado -> {
			Reclamo reclamo = reclamos.bloquearPorNumero(comunaId, numero)
					.orElseThrow(() -> new RecursoNoEncontradoException(NO_ENCONTRADO));
			Usuario quien = verificar(reclamo, idUsuario, comunaId);
			// Actualización directa: no pasa por @PreUpdate, así actualizado_en no se mueve. Exige que siga sin punto.
			int filas = reclamos.fijarUbicacion(reclamo.getId(), lat, lng,
					direccion != null ? direccion : reclamo.getDireccion());
			if (filas != 1) {
				throw new YaUbicadoException(YA_UBICADO);
			}
			// Constancia en el historial: mismo estado, con el texto. El vecino no la ve (su historial solo muestra cambios de
			// estado) y no es una reasignación porque no trae agente.
			historial.save(new ReclamoEstado(reclamo, reclamo.getEstado(), reclamo.getEstado(), quien, TEXTO_DEL_HISTORIAL));
		});
	}

	// Rol, estado y "sigue sin punto": se usa en la validación y otra vez con el reclamo bloqueado. Devuelve quien ubica.
	private Usuario verificar(Reclamo reclamo, Long idUsuario, Long comunaId) {
		Usuario quien = usuarios.findByIdAndComunaId(idUsuario, comunaId)
				.orElseThrow(() -> new RecursoNoEncontradoException("No encontramos ese usuario."));
		if (quien.getRol() != Rol.ADMINISTRATIVO && quien.getRol() != Rol.ADMIN_COMUNA) {
			throw new AccessDeniedException("Solo el personal administrativo ubica los reclamos en el mapa.");
		}
		if (reclamo.getEstado() == EstadoReclamo.RESUELTO || reclamo.getEstado() == EstadoReclamo.DESCARTADO) {
			throw new ReclamoCerradoException("Este reclamo ya está cerrado: no se puede ubicar en el mapa.");
		}
		if (reclamo.getLatitud() != null && reclamo.getLongitud() != null) {
			throw new YaUbicadoException(YA_UBICADO);
		}
		return quien;
	}

	private String buscarDireccion(Long idUsuario, BigDecimal lat, BigDecimal lng) {
		try {
			return direcciones.direccionDe(idUsuario, lat.doubleValue(), lng.doubleValue())
					.map(d -> d.length() <= DIRECCION_MAXIMA ? d : d.substring(0, DIRECCION_MAXIMA))
					.orElse(null);
		} catch (RuntimeException e) {
			// Topes de pedidos al servicio externo u otro fallo: no es motivo para no ubicar el reclamo.
			log.warn("No se pudo buscar la dirección al ubicar un reclamo: {}", e.getClass().getSimpleName());
			return null;
		}
	}

	private static BigDecimal redondear(double coordenada) {
		return BigDecimal.valueOf(coordenada).setScale(DECIMALES, RoundingMode.HALF_UP);
	}
}
