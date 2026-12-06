package com.micomuna.entities;

import java.time.Instant;

import com.micomuna.enums.Rol;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "usuario")
@Getter
@Setter
@NoArgsConstructor
public class Usuario {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	// Vacía solo para el superadmin.
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "id_comuna")
	private Comuna comuna;

	@Column(nullable = false)
	private String correo;

	// Vacía mientras la invitación está pendiente: el usuario todavía no eligió su contraseña.
	@Column(name = "clave_hash")
	private String claveHash;

	@Column(nullable = false)
	private String nombre;

	@Enumerated(EnumType.STRING)
	@Column(nullable = false)
	private Rol rol;

	@Column(nullable = false)
	private boolean activo = true;

	@Column(name = "creado_en", nullable = false)
	private Instant creadoEn;

	// Cuándo el vecino aceptó los términos al registrarse. Nula para el personal (entra por invitación) y para los anteriores.
	@Column(name = "terminos_aceptados_en")
	private Instant terminosAceptadosEn;

	@PrePersist
	void alCrear() {
		if (creadoEn == null) {
			creadoEn = Instant.now();
		}
		verificarComunaSegunRol();
	}

	@PreUpdate
	void alActualizar() {
		verificarComunaSegunRol();
	}

	// El superadmin es el único usuario sin comuna; todos los demás roles pertenecen a una.
	private void verificarComunaSegunRol() {
		if (rol == Rol.SUPERADMIN && comuna != null) {
			throw new IllegalStateException("El superadmin no puede pertenecer a una comuna");
		}
		if (rol != Rol.SUPERADMIN && comuna == null) {
			throw new IllegalStateException("Todo usuario que no es superadmin tiene que tener comuna");
		}
	}
}
