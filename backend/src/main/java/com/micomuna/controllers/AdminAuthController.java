package com.micomuna.controllers;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.micomuna.dtos.AuthRespuesta;
import com.micomuna.dtos.LoginRequest;
import com.micomuna.services.AuthService;
import com.micomuna.services.LimitadorDeLogin;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Tag(name = "Administración", description = "Acceso del superadmin de la plataforma, que no pertenece a ninguna comuna")
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminAuthController {

	private final AuthService authService;
	private final LimitadorDeLogin limitadorDeLogin;

	@Operation(summary = "Iniciar sesión como superadmin", description = "Solo el superadmin entra por acá. Cualquier falla de credenciales responde 401 «Credenciales incorrectas».")
	@ApiResponse(responseCode = "400", description = "Datos inválidos")
	@ApiResponse(responseCode = "401", description = "Credenciales incorrectas")
	@ApiResponse(responseCode = "429", description = "Demasiados intentos fallidos (DEMASIADOS_INTENTOS)")
	@PostMapping("/login")
	public AuthRespuesta iniciarSesion(@Valid @RequestBody LoginRequest pedido, HttpServletRequest request) {
		return limitadorDeLogin.proteger(LimitadorDeLogin.claveDeSuperadmin(pedido.correo()),
				request.getRemoteAddr(), () -> authService.loginSuperadmin(pedido));
	}
}
