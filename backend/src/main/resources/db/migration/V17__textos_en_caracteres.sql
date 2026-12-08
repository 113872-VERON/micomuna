-- Las columnas de texto que el backend valida en caracteres (@Size) pasan a medirse en caracteres y no en bytes.
-- En Oracle, VARCHAR2(100) son 100 bytes y una tilde o una "Ñ" ocupan dos: un nombre de 100 caracteres con tildes
-- pasaba la validación y fallaba en la base (ORA-12899). Las columnas de V5 en adelante ya estaban en CHAR.
-- No se tocan slug (solo ASCII), codigo_hash, clave_hash, rol, estados ni teléfonos.
ALTER TABLE usuario MODIFY (
    nombre VARCHAR2(100 CHAR),
    correo VARCHAR2(254 CHAR)
);

ALTER TABLE comuna MODIFY (
    nombre       VARCHAR2(100 CHAR),
    provincia    VARCHAR2(30 CHAR),
    departamento VARCHAR2(80 CHAR)
);
