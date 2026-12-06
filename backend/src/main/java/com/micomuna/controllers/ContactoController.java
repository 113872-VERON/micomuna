package com.micomuna.controllers;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.micomuna.dtos.ContactoRequest;
import com.micomuna.services.ContactoService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Contacto", description = "Formulario público de contacto del inicio de la plataforma")
@RestController
@RequestMapping("/api/contacto")
@RequiredArgsConstructor
public class ContactoController {

	private final ContactoService contactoService;

	@Operation(summary = "Enviar un mensaje de contacto", description = "Público. Manda un correo a la casilla de soporte con el correo del remitente como dirección de respuesta. Límite: 3 mensajes por hora por IP.")
	@ApiResponse(responseCode = "202", description = "Mensaje recibido")
	@ApiResponse(responseCode = "400", description = "Datos inválidos")
	@ApiResponse(responseCode = "429", description = "Demasiados mensajes desde la misma dirección (DEMASIADOS_MENSAJES)")
	@ApiResponse(responseCode = "503", description = "No se pudo enviar el correo (CORREO_NO_ENVIADO)")
	@PostMapping
	@ResponseStatus(HttpStatus.ACCEPTED)
	public void enviar(@Valid @RequestBody ContactoRequest pedido, HttpServletRequest request) {
		// Solo la IP de la conexión: X-Forwarded-For lo puede inventar cualquiera.
		contactoService.enviar(pedido, request.getRemoteAddr());
	}
}
