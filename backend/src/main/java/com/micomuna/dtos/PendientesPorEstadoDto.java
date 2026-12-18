package com.micomuna.dtos;

// Cuántos reclamos hay hoy en cada estado abierto. Los nombres de los campos son los códigos del estado.
public record PendientesPorEstadoDto(long RECIBIDO, long ASIGNADO, long EN_REPARACION) {
}
