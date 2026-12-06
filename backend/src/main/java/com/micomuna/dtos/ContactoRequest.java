package com.micomuna.dtos;

import com.micomuna.enums.MotivoContacto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

// Mensaje del formulario de contacto. "sitioWeb" es un campo trampa contra bots: las personas no lo ven, así que
// si viene con texto se descarta el mensaje (sin avisar).
public record ContactoRequest(
		@NotBlank(message = "El nombre es obligatorio") @Size(max = 100, message = "El nombre admite hasta 100 caracteres") String nombre,
		@NotBlank(message = "El correo es obligatorio") @Email(message = "El correo no es válido") @Size(max = 254, message = "El correo admite hasta 254 caracteres") String correo,
		@NotNull(message = "Elegí un motivo") MotivoContacto motivo,
		@NotBlank(message = "El mensaje es obligatorio") @Size(max = 1000, message = "El mensaje admite hasta 1000 caracteres") String mensaje,
		String sitioWeb) {

	public ContactoRequest {
		nombre = nombre == null ? null : nombre.trim();
		correo = correo == null ? null : correo.trim();
		mensaje = mensaje == null ? null : mensaje.trim();
	}
}
