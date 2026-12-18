package com.micomuna.configs;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class OpenApiTests {

	@Autowired
	private MockMvc mockMvc;

	@Test
	void apiDocsListaElEndpointDeSalud() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.paths['/api/salud']").exists())
				.andExpect(jsonPath("$.components.securitySchemes.bearerAuth").exists());
	}

	// MC-13: los endpoints protegidos documentan 401 y, si exigen un rol, también 403 ACCESO_DENEGADO.
	@Test
	void losEndpointsDeAdminDocumentan401Y403() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.paths['/api/admin/comunas'].get.responses['401']").exists())
				.andExpect(jsonPath("$.paths['/api/admin/comunas'].get.responses['403'].description")
						.value(org.hamcrest.Matchers.containsString("ACCESO_DENEGADO")))
				.andExpect(jsonPath("$.paths['/api/admin/comunas'].post.responses['403']").exists())
				.andExpect(jsonPath("$.paths['/api/admin/comunas/{id}'].patch.responses['403']").exists());
	}

	@Test
	void losEndpointsDeMiCuentaDocumentan401PeroNoUn403PorRol() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(jsonPath("$.paths['/api/auth/cambiar-clave'].post.responses['401']").exists())
				.andExpect(jsonPath("$.paths['/api/auth/cambiar-clave'].post.responses['403']").doesNotExist())
				.andExpect(jsonPath("$.paths['/api/auth/mis-datos'].get.responses['401']").exists())
				.andExpect(jsonPath("$.paths['/api/auth/mis-datos'].get.responses['403']").doesNotExist())
				.andExpect(jsonPath("$.paths['/api/auth/mis-datos'].put.responses['400']").exists())
				.andExpect(jsonPath("$.paths['/api/auth/mis-datos'].put.responses['401']").exists())
				.andExpect(jsonPath("$.paths['/api/auth/mis-datos'].put.responses['403']").doesNotExist());
	}

	// Los controladores de src/test no son parte de la API: no tienen que colarse en la documentación
	// (ni en docs/api/openapi.yaml si se genera con las pruebas cargadas). Ver src/test/resources/config/application.properties.
	@Test
	void losEndpointsDePruebaNoAparecenEnLaDocumentacion() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.paths['/api/prueba/yo']").doesNotExist())
				.andExpect(jsonPath("$.paths['/api/prueba/usuarios/{id}']").doesNotExist())
				.andExpect(jsonPath("$.paths['/api/prueba/{slug}/comuna-actual']").doesNotExist());
	}

	// MC-15: el alta de un reclamo es un formulario multipart (como dice docs/api/openapi.yaml), no parámetros sueltos.
	@Test
	void elAltaDeUnReclamoDocumentaElFormularioMultipartYSusRespuestas() throws Exception {
		String alta = "$.paths['/api/reclamos'].post";
		String formulario = alta + ".requestBody.content['multipart/form-data']";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(alta + ".operationId").value("crearReclamo"))
				.andExpect(jsonPath(alta + ".tags[0]").value("Reclamos"))
				.andExpect(jsonPath(alta + ".parameters").doesNotExist())
				.andExpect(jsonPath(alta + ".requestBody.required").value(true))
				.andExpect(jsonPath(formulario + ".schema['$ref']").value("#/components/schemas/CrearReclamoForm"))
				.andExpect(jsonPath(formulario + ".encoding.fotos.contentType").value("image/jpeg, image/png"))
				.andExpect(jsonPath(alta + ".responses['201']").exists())
				.andExpect(jsonPath(alta + ".responses['400'].description").value(org.hamcrest.Matchers.containsString("FOTO_INVALIDA")))
				.andExpect(jsonPath(alta + ".responses['401']").exists())
				.andExpect(jsonPath(alta + ".responses['403']").exists())
				.andExpect(jsonPath(alta + ".responses['409'].description").value(org.hamcrest.Matchers.containsString("CONFLICTO")))
				.andExpect(jsonPath(alta + ".responses['429'].description").value(org.hamcrest.Matchers.containsString("DEMASIADOS_RECLAMOS")))
				.andExpect(jsonPath(alta + ".responses['503'].description").value(org.hamcrest.Matchers.containsString("OCUPADO")))
				.andExpect(jsonPath(alta + ".description").value(org.hamcrest.Matchers.containsString("2560 px")))
				.andExpect(jsonPath("$.components.schemas.CrearReclamoForm.required")
						.value(org.hamcrest.Matchers.containsInAnyOrder("tipo", "descripcion")))
				.andExpect(jsonPath("$.components.schemas.CrearReclamoForm.properties.fotos.maxItems").value(3))
				.andExpect(jsonPath("$.paths['/api/tipos-reclamo'].get.operationId").value("listarTiposReclamo"))
				.andExpect(jsonPath("$.paths['/api/tipos-reclamo'].get.responses['403']").exists());
	}

	// MC-75: ubicar en el mapa un reclamo sin punto y el campo ubicacionAConfirmar coinciden con docs/api/openapi.yaml.
	@Test
	void ubicarUnReclamoYUbicacionAConfirmarCoincidenConElContrato() throws Exception {
		String ubicar = "$.paths['/api/panel/reclamos/{numero}/ubicacion'].put";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(ubicar + ".operationId").value("ubicarReclamo"))
				.andExpect(jsonPath(ubicar + ".requestBody.content['application/json'].schema['$ref']")
						.value("#/components/schemas/UbicarReclamoRequest"))
				.andExpect(jsonPath(ubicar + ".responses['204']").exists())
				.andExpect(jsonPath("$.components.schemas.UbicarReclamoRequest.required")
						.value(org.hamcrest.Matchers.containsInAnyOrder("latitud", "longitud")))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDto.properties.ubicacionAConfirmar.type").value("boolean"))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDetalleDto.properties.ubicacionAConfirmar.type").value("boolean"));
	}

	// MC-101: el filtro "ubicación a confirmar" en la lista y el resumen, y sinUbicar (obligatorio) en el mapa.
	@Test
	void filtroDeUbicacionAConfirmarYSinUbicarCoincidenConElContrato() throws Exception {
		for (String ruta : new String[] { "/api/panel/reclamos", "/api/panel/reclamos/resumen" }) {
			mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
					.andExpect(jsonPath("$.paths['" + ruta + "'].get.parameters[?(@.name=='ubicacionAConfirmar')].schema.type")
							.value(org.hamcrest.Matchers.contains("boolean")));
		}
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(jsonPath("$.paths['/api/panel/reclamos/mapa'].get.parameters[?(@.name=='ubicacionAConfirmar')]")
						.isEmpty())
				.andExpect(jsonPath("$.components.schemas.MapaReclamosDto.properties.sinUbicar.type").value("integer"))
				.andExpect(jsonPath("$.components.schemas.MapaReclamosDto.required")
						.value(org.hamcrest.Matchers.hasItem("sinUbicar")));
	}

	// MC-25: lo nuevo coincide con docs/api/openapi.yaml: cambiar el tipo (aceptar o corregir la sugerencia de la IA) y la
	// sugerencia dentro del detalle del panel.
	@Test
	void cambiarElTipoYLaSugerenciaDeLaIaCoincidenConElContrato() throws Exception {
		String tipo = "$.paths['/api/panel/reclamos/{numero}/tipo'].put";
		String sugerencia = "$.components.schemas.SugerenciaIaDto.properties";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(tipo + ".operationId").value("cambiarTipo"))
				.andExpect(jsonPath(tipo + ".tags[0]").value("Panel de reclamos"))
				.andExpect(jsonPath(tipo + ".requestBody.content['application/json'].schema['$ref']")
						.value("#/components/schemas/CambiarTipoRequest"))
				.andExpect(jsonPath(tipo + ".responses['200'].content['*/*'].schema['$ref']")
						.value("#/components/schemas/ReclamoPanelDetalleDto"))
				.andExpect(jsonPath(tipo + ".responses['401']").exists())
				.andExpect(jsonPath(tipo + ".responses['403'].description").value(org.hamcrest.Matchers.containsString("ACCESO_DENEGADO")))
				.andExpect(jsonPath("$.components.schemas.CambiarTipoRequest.required").value(org.hamcrest.Matchers.contains("tipo")))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDetalleDto.properties.sugerenciaIa['$ref']")
						.value("#/components/schemas/SugerenciaIaDto"))
				.andExpect(jsonPath(sugerencia + ".estado.enum")
						.value(org.hamcrest.Matchers.containsInAnyOrder("HECHA", "NO_DISPONIBLE", "SIN_ANALIZAR")))
				.andExpect(jsonPath(sugerencia + ".decision.enum")
						.value(org.hamcrest.Matchers.hasItems("ACEPTADA", "CORREGIDA")))
				.andExpect(jsonPath(sugerencia + ".coincide.type").value("boolean"))
				.andExpect(jsonPath("$.components.schemas.SugerenciaIaDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("estado", "tipoSugerido", "tipoSugeridoNombre",
								"justificacion", "coincide", "decision", "tipoDecidido", "tipoDecididoNombre", "decididaPor",
								"decididaEn", "prioridadSugerida")));
	}

	// MC-26: lo nuevo coincide con docs/api/openapi.yaml: marcar el reclamo como nuevo (sin cuerpo) y el aviso de posibles
	// duplicados dentro del detalle del panel.
	@Test
	void marcarNoEsDuplicadoYElAvisoCoincidenConElContrato() throws Exception {
		String marcar = "$.paths['/api/panel/reclamos/{numero}/no-es-duplicado'].put";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(marcar + ".operationId").value("marcarNoEsDuplicado"))
				.andExpect(jsonPath(marcar + ".tags[0]").value("Panel de reclamos"))
				.andExpect(jsonPath(marcar + ".requestBody").doesNotExist())
				.andExpect(jsonPath(marcar + ".responses['200'].content['*/*'].schema['$ref']")
						.value("#/components/schemas/ReclamoPanelDetalleDto"))
				.andExpect(jsonPath(marcar + ".responses['401']").exists())
				.andExpect(jsonPath(marcar + ".responses['403'].description").value(org.hamcrest.Matchers.containsString("ACCESO_DENEGADO")))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDetalleDto.properties.posiblesDuplicados['$ref']")
						.value("#/components/schemas/PosiblesDuplicadosDto"))
				.andExpect(jsonPath("$.components.schemas.PosiblesDuplicadosDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("candidatos", "marcadoNuevoPor", "marcadoNuevoEn")))
				.andExpect(jsonPath("$.components.schemas.PosiblesDuplicadosDto.properties.candidatos.items['$ref']")
						.value("#/components/schemas/PosibleDuplicadoDto"))
				.andExpect(jsonPath("$.components.schemas.PosibleDuplicadoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("numero", "estado", "distanciaMetros", "creadoEn",
								"direccion", "descripcion")));
	}

	// MC-27: lo nuevo coincide con docs/api/openapi.yaml: el orden de la lista, fijar la prioridad y la prioridad efectiva.
	@Test
	void laPrioridadSugeridaCoincideConElContrato() throws Exception {
		String fijar = "$.paths['/api/panel/reclamos/{numero}/prioridad'].put";
		String lista = "$.paths['/api/panel/reclamos'].get.parameters[?(@.name=='orden')]";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(lista + ".schema.enum").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.contains("numero", "tipo", "estado", "prioridad", "agente", "fecha"))))
				.andExpect(jsonPath(lista + ".schema.default").value(org.hamcrest.Matchers.contains("numero")))
				.andExpect(jsonPath("$.paths['/api/panel/reclamos'].get.parameters[?(@.name=='direccion')].schema.enum")
						.value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.contains("asc", "desc"))))
				.andExpect(jsonPath("$.paths['/api/panel/reclamos'].get.parameters[?(@.name=='direccion')].schema.default")
						.value(org.hamcrest.Matchers.contains("desc")))
				.andExpect(jsonPath(fijar + ".operationId").value("cambiarPrioridad"))
				.andExpect(jsonPath(fijar + ".tags[0]").value("Panel de reclamos"))
				.andExpect(jsonPath(fijar + ".requestBody.content['application/json'].schema['$ref']")
						.value("#/components/schemas/CambiarPrioridadRequest"))
				.andExpect(jsonPath(fijar + ".responses['200'].content['*/*'].schema['$ref']")
						.value("#/components/schemas/ReclamoPanelDetalleDto"))
				.andExpect(jsonPath(fijar + ".responses['401']").exists())
				.andExpect(jsonPath(fijar + ".responses['403'].description").value(org.hamcrest.Matchers.containsString("ACCESO_DENEGADO")))
				.andExpect(jsonPath("$.components.schemas.CambiarPrioridadRequest.required").value(org.hamcrest.Matchers.contains("prioridad")))
				.andExpect(jsonPath("$.components.schemas.CambiarPrioridadRequest.properties.prioridad.enum")
						.value(org.hamcrest.Matchers.contains("ALTA", "MEDIA", "BAJA")))
				.andExpect(jsonPath("$.components.schemas.PrioridadReclamoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("valor", "origen")))
				.andExpect(jsonPath("$.components.schemas.PrioridadReclamoDto.properties.origen.enum")
						.value(org.hamcrest.Matchers.containsInAnyOrder("PERSONAL", "IA", "NINGUNA")))
				.andExpect(jsonPath("$.components.schemas.PrioridadPanelDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("valor", "origen", "fijadaPor", "fijadaEn")))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDetalleDto.properties.prioridad['$ref']")
						.value("#/components/schemas/PrioridadPanelDto"))
				.andExpect(jsonPath("$.components.schemas.ReclamoPanelDto.properties.prioridad['$ref']")
						.value("#/components/schemas/PrioridadReclamoDto"))
				.andExpect(jsonPath("$.components.schemas.ReclamoAgenteDto.properties.prioridad['$ref']")
						.value("#/components/schemas/PrioridadReclamoDto"))
				.andExpect(jsonPath("$.components.schemas.ReclamoAgenteDetalleDto.properties.prioridad['$ref']")
						.value("#/components/schemas/PrioridadReclamoDto"))
				.andExpect(jsonPath("$.components.schemas.SugerenciaIaDto.properties.prioridadSugerida").exists())
				.andExpect(jsonPath("$.components.schemas.MiReclamoResumenDto.properties.prioridad").doesNotExist())
				.andExpect(jsonPath("$.components.schemas.MiReclamoDetalleDto.properties.prioridad").doesNotExist());
	}

	// MC-7: el filtro de prioridad (ALTA, MEDIA, BAJA, NINGUNA) en la lista, el mapa y el resumen, y la dirección del orden.
	@Test
	void filtroDePrioridadYDireccionDelOrdenCoincidenConElContrato() throws Exception {
		for (String ruta : new String[] { "/api/panel/reclamos", "/api/panel/reclamos/mapa", "/api/panel/reclamos/resumen" }) {
			mockMvc.perform(get("/v3/api-docs")).andExpect(status().isOk())
					.andExpect(jsonPath("$.paths['" + ruta + "'].get.parameters[?(@.name=='prioridad')].schema.enum")
							.value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.contains("ALTA", "MEDIA", "BAJA", "NINGUNA"))));
		}
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(jsonPath("$.paths['/api/panel/reclamos/mapa'].get.parameters[?(@.name=='direccion')]").isEmpty())
				.andExpect(jsonPath("$.paths['/api/panel/reclamos/resumen'].get.parameters[?(@.name=='orden')]").isEmpty());
	}

	// MC-7: la lista de usuarios es una página con filtros, orden y cantidades, como dice docs/api/openapi.yaml.
	@Test
	void laListaDeUsuariosPaginadaCoincideConElContrato() throws Exception {
		String lista = "$.paths['/api/usuarios'].get";
		String esquema = "$.components.schemas.PaginaUsuariosDto.properties";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath(lista + ".operationId").value("listarUsuarios"))
				.andExpect(jsonPath(lista + ".parameters[*].name").value(org.hamcrest.Matchers.containsInAnyOrder("buscar", "rol",
						"estado", "orden", "direccion", "pagina", "tamanio")))
				.andExpect(jsonPath(lista + ".parameters[?(@.name=='orden')].schema.enum").value(org.hamcrest.Matchers
						.contains(org.hamcrest.Matchers.contains("nombre", "correo", "rol", "estado", "creadoEn"))))
				.andExpect(jsonPath(lista + ".parameters[?(@.name=='orden')].schema.default")
						.value(org.hamcrest.Matchers.contains("nombre")))
				.andExpect(jsonPath(lista + ".parameters[?(@.name=='direccion')].schema.default")
						.value(org.hamcrest.Matchers.contains("asc")))
				.andExpect(jsonPath(lista + ".parameters[?(@.name=='tamanio')].schema.maximum")
						.value(org.hamcrest.Matchers.contains(100)))
				.andExpect(jsonPath(lista + ".responses['200'].content.*.schema['$ref']")
						.value(org.hamcrest.Matchers.contains("#/components/schemas/PaginaUsuariosDto")))
				.andExpect(jsonPath(lista + ".responses['400']").exists())
				.andExpect(jsonPath(lista + ".responses['401']").exists())
				.andExpect(jsonPath(lista + ".responses['403'].description")
						.value(org.hamcrest.Matchers.containsString("ACCESO_DENEGADO")))
				.andExpect(jsonPath(esquema + ".keys()").value(org.hamcrest.Matchers.containsInAnyOrder("usuarios", "pagina",
						"tamanio", "total", "porEstado", "porRol")))
				.andExpect(jsonPath(esquema + ".usuarios.items['$ref']").value("#/components/schemas/UsuarioComunaDto"));
	}

	// MC-102: las métricas ampliadas coinciden con docs/api/openapi.yaml (mismos campos y mismos nombres que usa el frontend).
	@Test
	void lasMetricasAmpliadasCoincidenConElContrato() throws Exception {
		String esquemas = "$.components.schemas.";
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.paths['/api/panel/metricas'].get.operationId").value("metricasDelPanel"))
				.andExpect(jsonPath("$.paths['/api/panel/metricas'].get.parameters[*].name")
						.value(org.hamcrest.Matchers.containsInAnyOrder("desde", "hasta")))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.keys()").value(org.hamcrest.Matchers.containsInAnyOrder(
						"desde", "hasta", "dias", "reclamosDelPeriodo", "resueltos", "tiempoPromedioResolucionHoras", "sinAsignar",
						"porTipo", "porSemana", "tasaResolucion", "medianaDiasHastaAsignar", "medianaDiasHastaResolver", "anterior",
						"pendientes", "resolucionPorTipo", "descartesPorMotivo", "porAgente", "ia")))
				.andExpect(jsonPath(esquemas + "MetricasDto.required").value(org.hamcrest.Matchers.hasItems("tasaResolucion",
						"medianaDiasHastaAsignar", "medianaDiasHastaResolver", "anterior", "pendientes", "resolucionPorTipo",
						"descartesPorMotivo", "porAgente", "ia")))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.anterior['$ref']").value("#/components/schemas/ResumenPeriodoDto"))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.pendientes['$ref']").value("#/components/schemas/PendientesDto"))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.ia['$ref']").value("#/components/schemas/PrecisionIaDto"))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.resolucionPorTipo.items['$ref']")
						.value("#/components/schemas/ResolucionPorTipoDto"))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.descartesPorMotivo.items['$ref']")
						.value("#/components/schemas/DescartePorMotivoDto"))
				.andExpect(jsonPath(esquemas + "MetricasDto.properties.porAgente.items['$ref']")
						.value("#/components/schemas/MetricasAgenteDto"))
				.andExpect(jsonPath(esquemas + "ResumenPeriodoDto.properties.keys()").value(org.hamcrest.Matchers.containsInAnyOrder(
						"desde", "hasta", "reclamosDelPeriodo", "resueltos", "tasaResolucion", "medianaDiasHastaAsignar",
						"medianaDiasHastaResolver")))
				.andExpect(jsonPath(esquemas + "PendientesDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("porEstado", "porAntiguedad", "masAntiguo")))
				.andExpect(jsonPath(esquemas + "PendientesPorEstadoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("RECIBIDO", "ASIGNADO", "EN_REPARACION")))
				.andExpect(jsonPath(esquemas + "TramoAntiguedadDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("tramo", "cantidad")))
				.andExpect(jsonPath(esquemas + "ReclamoMasAntiguoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("numero", "estado", "dias")))
				.andExpect(jsonPath(esquemas + "ResolucionPorTipoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("tipo", "tipoNombre", "resueltos", "medianaDias")))
				.andExpect(jsonPath(esquemas + "DescartePorMotivoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("motivo", "motivoNombre", "cantidad")))
				.andExpect(jsonPath(esquemas + "DescartePorMotivoDto.properties.motivo.enum").value(org.hamcrest.Matchers
						.contains("DUPLICADO", "NO_ES_DE_LA_COMUNA", "NO_SE_PUEDE_ATENDER", "OTRO")))
				.andExpect(jsonPath(esquemas + "MetricasAgenteDto.properties.keys()").value(org.hamcrest.Matchers
						.containsInAnyOrder("id", "nombre", "enCurso", "resueltos", "medianaDiasReparacion")))
				.andExpect(jsonPath(esquemas + "PrecisionIaDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("tipo", "prioridad", "duplicados")))
				.andExpect(jsonPath(esquemas + "PrecisionIaTipoDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("aceptados", "corregidos")))
				.andExpect(jsonPath(esquemas + "PrecisionIaPrioridadDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("iguales", "distintas")))
				.andExpect(jsonPath(esquemas + "PrecisionIaDuplicadosDto.properties.keys()")
						.value(org.hamcrest.Matchers.containsInAnyOrder("vinculados", "nuevos")));
	}

	@Test
	void losEndpointsPublicosNoDocumentan401() throws Exception {
		mockMvc.perform(get("/v3/api-docs"))
				.andExpect(jsonPath("$.paths['/api/salud'].get.responses['401']").doesNotExist());
	}
}
