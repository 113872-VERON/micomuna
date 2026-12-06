-- Fecha en que el usuario aceptó los términos y condiciones (MC-100).
-- Solo se completa cuando un vecino se registra y tilda la aceptación. Es opcional (nula) porque los usuarios que
-- ya existían antes de esta migración y el personal creado por invitación no pasan por ese registro.
ALTER TABLE usuario ADD (
    terminos_aceptados_en TIMESTAMP
);
