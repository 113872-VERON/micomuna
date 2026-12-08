-- =====================================================================================================
-- Datos de demostración de MiComuna (MC-31): la comuna "Villa Demo".
--
-- Se puede correr las veces que haga falta: primero borra todo lo de Villa Demo y después lo vuelve a crear,
-- así que el resultado es siempre el mismo. No toca ninguna otra comuna ni al superadmin.
-- Todo es ficticio: nombres, correos (dominio .test) y la contraseña de demo. Ver db/demo/README.md.
--
-- Las fechas son relativas a "ahora" (hace 28 días, hace 3 días, etc.): conviene volver a correrlo antes de
-- cada grabación o defensa para que los reclamos se vean recientes.
-- Los reclamos se cargan directo en las tablas, imitando lo que escribe el backend (historial de estados,
-- sugerencias de la IA, decisiones del personal). No se llama a la IA real: las sugerencias son precargadas.
-- =====================================================================================================
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
SET DEFINE OFF
SET SERVEROUTPUT ON
SET FEEDBACK OFF

-- ---------------------------------------------------------------------------------------------------
-- 1) Borrar lo que haya de Villa Demo (solo esa comuna, siempre por su slug).
-- ---------------------------------------------------------------------------------------------------
DELETE FROM reclamo_estado
 WHERE id_reclamo IN (SELECT r.id FROM reclamo r JOIN comuna c ON c.id = r.id_comuna WHERE c.slug = 'villa-demo-cordoba');

-- Quita los vínculos "duplicado de" para no depender del orden del borrado.
UPDATE reclamo SET id_reclamo_original = NULL
 WHERE id_comuna IN (SELECT id FROM comuna WHERE slug = 'villa-demo-cordoba');

-- Las fotos y las sugerencias de la IA se borran en cascada con su reclamo.
DELETE FROM reclamo
 WHERE id_comuna IN (SELECT id FROM comuna WHERE slug = 'villa-demo-cordoba');

DELETE FROM codigo_recuperacion
 WHERE id_usuario IN (SELECT u.id FROM usuario u JOIN comuna c ON c.id = u.id_comuna WHERE c.slug = 'villa-demo-cordoba');

DELETE FROM usuario
 WHERE id_comuna IN (SELECT id FROM comuna WHERE slug = 'villa-demo-cordoba');

DELETE FROM comuna WHERE slug = 'villa-demo-cordoba';

COMMIT;

-- ---------------------------------------------------------------------------------------------------
-- 2) Crear Villa Demo, sus usuarios y sus reclamos.
-- ---------------------------------------------------------------------------------------------------
DECLARE
    -- BCrypt de la contraseña de demo (costo 10, el mismo encoder que usa el backend). Es la misma para todos.
    c_clave CONSTANT VARCHAR2(60) := '$2a$10$bo70ZqxFGbhezLL3xK.os.QtQ1PC9Zg2sEzRLqiiCb8ggDlJRvZ52';

    -- Todas las fechas se calculan como "ahora menos p_dias días" (admite decimales: 2.5 = dos días y medio atrás).
    v_ahora     TIMESTAMP := TRUNC(SYSTIMESTAMP, 'MI');
    v_comuna    NUMBER;
    v_admin     NUMBER;
    v_adm       NUMBER;
    v_ag1       NUMBER;
    v_ag2       NUMBER;
    v_vec1      NUMBER;
    v_vec2      NUMBER;
    v_vec3      NUMBER;
    v_vec4      NUMBER;

    TYPE t_img IS TABLE OF VARCHAR2(32767) INDEX BY VARCHAR2(10);
    v_img t_img;
    TYPE t_ids IS TABLE OF NUMBER INDEX BY PLS_INTEGER;
    r t_ids;   -- r(n) = id del reclamo número n


    FUNCTION nuevo_usuario(p_correo VARCHAR2, p_nombre VARCHAR2, p_rol VARCHAR2) RETURN NUMBER IS
        v_id NUMBER;
    BEGIN
        INSERT INTO usuario (id_comuna, correo, clave_hash, nombre, rol, activo, creado_en)
        VALUES (v_comuna, p_correo, c_clave, p_nombre, p_rol, 1, (v_ahora - NUMTODSINTERVAL(ROUND((45) * 1440), 'MINUTE')))
        RETURNING id INTO v_id;
        RETURN v_id;
    END;

    -- Alta del reclamo: queda RECIBIDO y con la primera fila del historial (como hace el backend).
    PROCEDURE nuevo_reclamo(p_num NUMBER, p_dias NUMBER, p_tipo VARCHAR2, p_vecino NUMBER, p_desc VARCHAR2,
                            p_lat NUMBER, p_lng NUMBER, p_dir VARCHAR2, p_ref VARCHAR2 DEFAULT NULL) IS
        v_id NUMBER;
    BEGIN
        INSERT INTO reclamo (id_comuna, numero, id_vecino, id_tipo, descripcion, estado, latitud, longitud,
                             direccion, referencia, creado_en, actualizado_en)
        VALUES (v_comuna, p_num, p_vecino, (SELECT id FROM tipo_reclamo WHERE codigo = p_tipo), p_desc, 'RECIBIDO',
                p_lat, p_lng, p_dir, p_ref, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')), (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')))
        RETURNING id INTO v_id;
        r(p_num) := v_id;
        INSERT INTO reclamo_estado (id_reclamo, estado_anterior, estado, id_usuario, cambiado_en)
        VALUES (v_id, NULL, 'RECIBIDO', p_vecino, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
    END;

    -- Cambio de estado común (asignar, pasar a en reparación, resolver). El agente solo se informa al asignar.
    PROCEDURE cambio(p_num NUMBER, p_nuevo VARCHAR2, p_dias NUMBER, p_usuario NUMBER, p_obs VARCHAR2 DEFAULT NULL,
                     p_agente NUMBER DEFAULT NULL, p_trabajo VARCHAR2 DEFAULT NULL) IS
        v_ant VARCHAR2(20);
    BEGIN
        SELECT estado INTO v_ant FROM reclamo WHERE id = r(p_num);
        INSERT INTO reclamo_estado (id_reclamo, estado_anterior, estado, id_usuario, observacion, cambiado_en, id_agente)
        VALUES (r(p_num), v_ant, p_nuevo, p_usuario, p_obs, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')), p_agente);
        UPDATE reclamo
           SET estado = p_nuevo, actualizado_en = (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')), id_agente = NVL(p_agente, id_agente),
               trabajo_realizado = NVL(p_trabajo, trabajo_realizado)
         WHERE id = r(p_num);
    END;

    PROCEDURE descartar(p_num NUMBER, p_dias NUMBER, p_usuario NUMBER, p_motivo VARCHAR2, p_obs_descarte VARCHAR2,
                        p_original NUMBER, p_resumen VARCHAR2) IS
        v_ant  VARCHAR2(20);
        v_orig NUMBER;
    BEGIN
        SELECT estado INTO v_ant FROM reclamo WHERE id = r(p_num);
        IF p_original IS NOT NULL THEN v_orig := r(p_original); END IF;
        INSERT INTO reclamo_estado (id_reclamo, estado_anterior, estado, id_usuario, observacion, cambiado_en)
        VALUES (r(p_num), v_ant, 'DESCARTADO', p_usuario, p_resumen, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
        UPDATE reclamo
           SET estado = 'DESCARTADO', actualizado_en = (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')), motivo_descarte = p_motivo,
               observacion_descarte = p_obs_descarte,
               id_reclamo_original = v_orig
         WHERE id = r(p_num);
    END;

    -- Sugerencia de la IA ya hecha (precargada, sin llamar a la IA real).
    PROCEDURE ia(p_num NUMBER, p_dias NUMBER, p_tipo VARCHAR2, p_prio VARCHAR2, p_just VARCHAR2,
                 p_tok_in NUMBER, p_tok_out NUMBER) IS
    BEGIN
        INSERT INTO reclamo_sugerencia_ia (id_comuna, id_reclamo, estado, tipo_sugerido, prioridad_sugerida,
                                           justificacion, proveedor, modelo, tokens_entrada, tokens_salida, creada_en)
        VALUES (v_comuna, r(p_num), 'HECHA', p_tipo, p_prio, p_just, 'CLAUDE', 'claude-haiku-5-5',
                p_tok_in, p_tok_out, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
    END;

    -- Reclamo para el que no se llamó a la IA (por ejemplo, tope diario alcanzado).
    PROCEDURE ia_omitida(p_num NUMBER, p_dias NUMBER) IS
    BEGIN
        INSERT INTO reclamo_sugerencia_ia (id_comuna, id_reclamo, estado, proveedor, creada_en)
        VALUES (v_comuna, r(p_num), 'OMITIDA', 'NINGUNO', (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
    END;

    -- Decisión del personal sobre el tipo sugerido: ACEPTADA (p_tipo vacío = el mismo) o CORREGIDA (otro tipo).
    PROCEDURE decidir(p_num NUMBER, p_dias NUMBER, p_usuario NUMBER, p_decision VARCHAR2, p_tipo VARCHAR2 DEFAULT NULL) IS
    BEGIN
        UPDATE reclamo_sugerencia_ia
           SET decision = p_decision, tipo_decidido = NVL(p_tipo, tipo_sugerido),
               id_usuario_decision = p_usuario, decidida_en = (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE'))
         WHERE id_reclamo = r(p_num) AND estado = 'HECHA';
    END;

    -- Cambio de tipo hecho por el personal: queda en el reclamo y una fila de historial con el mismo estado.
    PROCEDURE corregir_tipo(p_num NUMBER, p_dias NUMBER, p_usuario NUMBER, p_nuevo VARCHAR2, p_texto VARCHAR2) IS
        v_est VARCHAR2(20);
    BEGIN
        SELECT estado INTO v_est FROM reclamo WHERE id = r(p_num);
        UPDATE reclamo SET id_tipo = (SELECT id FROM tipo_reclamo WHERE codigo = p_nuevo), actualizado_en = (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE'))
         WHERE id = r(p_num);
        INSERT INTO reclamo_estado (id_reclamo, estado_anterior, estado, id_usuario, observacion, cambiado_en)
        VALUES (r(p_num), v_est, v_est, p_usuario, p_texto, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
    END;

    -- Prioridad fijada por el personal (no mueve actualizado_en, igual que el backend).
    PROCEDURE fijar_prioridad(p_num NUMBER, p_dias NUMBER, p_usuario NUMBER, p_prio VARCHAR2, p_texto VARCHAR2) IS
        v_est VARCHAR2(20);
    BEGIN
        SELECT estado INTO v_est FROM reclamo WHERE id = r(p_num);
        INSERT INTO reclamo_estado (id_reclamo, estado_anterior, estado, id_usuario, observacion, cambiado_en)
        VALUES (r(p_num), v_est, v_est, p_usuario, p_texto, (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE')));
        UPDATE reclamo SET prioridad = p_prio, id_usuario_prioridad = p_usuario, prioridad_fijada_en = (v_ahora - NUMTODSINTERVAL(ROUND((p_dias) * 1440), 'MINUTE'))
         WHERE id = r(p_num);
    END;

    -- Foto de ejemplo (PNG generado, ver README): origen VECINO o TRABAJO.
    PROCEDURE foto(p_num NUMBER, p_orden NUMBER, p_origen VARCHAR2, p_img VARCHAR2) IS
    BEGIN
        INSERT INTO reclamo_foto (id_reclamo, orden, imagen, imagen_tipo, origen)
        VALUES (r(p_num), p_orden, UTL_ENCODE.BASE64_DECODE(UTL_RAW.CAST_TO_RAW(v_img(p_img))), 'image/png', p_origen);
    END;

BEGIN
    -- Imágenes de ejemplo (PNG de 320x240 en base64), una por tipo más una para "trabajo realizado".
    v_img('BACHE') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAN1UlEQVR4Xu3dC1PbxhrG8X7OhgxhyI0QTgvpBNLceplzzlc7tGma';
    v_img('BACHE') := v_img('BACHE') || 'tE1DCEkgIWDuYDDGYPB58OJF1WJHkmXjF/6a32TitXYl7fhhZdnWfvW/1wsAjPoqLAJgBQEGDCPAgGEEGDCMAAOGEWDAMAIMGEaA';
    v_img('BACHE') := v_img('BACHE') || 'AcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBiWQ4BrLZdw/dZ+my6sFctheY4y';
    v_img('BACHE') := v_img('BACHE') || '71sG3dxWQj24S8istwI8Pb++Xz1MWyutbPuWTTe3lVAP7hIy660AZ6uVVne24nRzWwn14C4hszwDHD6VVo5NtdCdrfSsS374F0xX';
    v_img('BACHE') := v_img('BACHE') || 'A/xqdnVla3dvv3p0dKRT5Y3tvalPa2E7ZzbYum4L7xc3S3v7h6p1cLi4vvPrm8Uz29dqO+X9w8Oj6uFRsVTRyXzYVOiLtTJsy1fR';
    v_img('BACHE') := v_img('BACHE') || 'rn5e3XaHrH8/LRcnXy+8fLe8WiwfVA9VXY1E6/qKz6YLhY1SRSsdHe3uHWhzZ7YfLczcvThf3Qvw/Mq2XzO6fFwuxtrxS/K6zSxt';
    v_img('BACHE') := v_img('BACHE') || 'lGJVFGb/f79aIVhNizYaNhiVpJYvT17LF5b2DiKrHC/KlXIbK/QZ9iWl8ukxumVhbSds35dk7l6cuzwDHC5+nb/nVl2JxoQ38+u/';
    v_img('BACHE') := v_img('BACHE') || 'TC3qX/3fFf75YSXWVLT9hHVDUx/X3DoaifQq14Cmf6uRAMTaL1cONL79PrPkQ/5H88YT1nIltTTb8lU0Hv41u/LrdEHjsC+sHBeu';
    v_img('BACHE') := v_img('BACHE') || '6lh0NuFKNA7HKuoY3+p4pwv61wf+1dxq611K273oBV0K8OrWriuZXz0dauYbr8vlzVKsqWj7CeuG1oplt050JJktbLnCWmMrvv03';
    v_img('BACHE') := v_img('BACHE') || 'n06GsteN5BfWmzaesJYrqaXZlq/i1/ltuuAL/Xj7/O2SK1FcYxWjxzu3dHK82nRsNfcwc/eiF3QpwBpMXMnL98u+UP93heX9aqyp';
    v_img('BACHE') := v_img('BACHE') || 'aPsJ64b0JtCt82JmyRfq/66w1tiKb/+3twVX8msjMKXG4BZKWMuV1NJsy1fRW1lXMjl1WugrRgtjFV+8O+2o3xvHu9ekkzN3L3pB';
    v_img('BACHE') := v_img('BACHE') || 'ngEOn/L8KZnO/Xyhv56kZ1s0lbBu6KhRUaeFvlD/d4W1xlZ8++HiB7dQwlq+MHktXzIZ2dxpYeRYfGHsYfR4fc6bdXLm7kUv6FaA';
    v_img('BACHE') := v_img('BACHE') || 'G+/EWr9KzmwqYd2Qf2lGX/S/BFehm2eqpqfCZlPV8oXJa/mS6OaSFPqH/wxwvKP8au5h5u5FL+hSgL9wnlY5aNFUwrohXzF6Cv3y';
    v_img('BACHE') := v_img('BACHE') || '3UnFWmMrfjV/yppEwloZthWrkrzQP4x2lD+FbvY+JXP3ohd0KcD+elL0Som/uOqvlPjxKUPd0Erj8sxsYcsXRj8yia3mLxq9aITc';
    v_img('BACHE') := v_img('BACHE') || 'X+ANJazlSmppthWrkrzQP4x+KPVhcdMVrmyefRErc/eiF3QpwHq9unV0whZ+VvHX7MlnFQf1L0Jr0Tjpr9YkrBt6NXvyAYneXk59';
    v_img('BACHE') := v_img('BACHE') || 'WtNp4dvPG9F3obHVNBb9+WFFY+P69slremZhI2w2VS1XUkuzrViV5IX+oY5RR6o3CzrqaqNLfUf51dzDzN2LXtClAMvC2snnlrHl';
    v_img('BACHE') := v_img('BACHE') || 'c+QPv3811+pfWkhV90wLkU9Q3bIT+ZKDX+3MbzL4z12aSVLLlyev5QtbtxMW+ofF3Yr/v1s+rZx+sOQLfUnm7sW5616A5dXc8ff1';
    v_img('BACHE') := v_img('BACHE') || 'KvXv62mw3dzZi32L8PnMkgr1519j5sbOaYCT1G3m3eLm7t6BalUOqoX1nWeRz1Sjq2kg2trZq3/78PiN39xycXIq3lToi7UybOvM';
    v_img('BACHE') := v_img('BACHE') || 'KkkK/UONovrLtX+gMfX465YajVvUcjJ3L85XDgFGM/4KcIuPo3J0ZjJxsRHgjtAYKO8WTi4glfa6cS2XAF9CBLgjVhuXdt0y15Vf';
    v_img('BACHE') := v_img('BACHE') || 'BfjNhU/hoiLAHVEsVXTarLegu3qLu3T6IVZHEeBLiAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCMAAOGEWDAMAIMGNZugP33';
    v_img('BACHE') := v_img('BACHE') || 'b91ydFQ7nphjZ+/1xxwm5nBthuUAnJwDHF3a/0W4aycsB+DkE2D/cHJq8fnMkpv1Y7ftGxoSYKC1nAPsuHsvR29D8WZ+fav+Czud';
    v_img('BACHE') := v_img('BACHE') || 'Y1f2q26WQP/snx9W9Ozh4ZGe+ry67Z9yjevhyuau6h5PL7i2E73psf5YrBXL1fo0f6vFsr8PHnBJ5BzgyfqcPe4maf4+pjMLG261';
    v_img('BACHE') := v_img('BACHE') || '6FLYOLlf6YuZpdiMe+vFcrRxvaOOPqvwu2efTRcqjXsau6VcOfgl8ncBuPDyCXC4rGzt+iwpVyr5UNhUicZPNx3eQfXQPetmAF3f';
    v_img('BACHE') := v_img('BACHE') || 'LiuQ7+s3MY7NUbBT3n/5flnjsFuz0rhBubvjpOKtPxkae90dLbv263mgF3QqwDqhjQ2GOk9WPgvrpd16nmuNcdvF+8yJPN1qfoZL';
    v_img('BACHE') := v_img('BACHE') || 'pbQWibdr5/fGrAtutr7t3aa3YgcunnwC7B9OTh3H7ONysRaZL1Ml4Z2Ka41a7h7iZ576utWib3rDirGl2hjYgcsg5wA7bmqs/YOT';
    v_img('BACHE') := v_img('BACHE') || 'LLnJO/b2q3pvrPfDfnYi96ybQ7BFgJuV+MkHo8tRsDPABdaRALsJtfzEdtX6NSqd4rqHfuIs99BNrvVHZGYtL2w8rPg8MnEZcNnk';
    v_img('BACHE') := v_img('BACHE') || 'HODJej4369eNt0oVV7hfn55HY69OhvWGtrR3MrmJe3Z583i+r9Wt3WfThbefT65Xu9PmWOOxEp2i1+oXsfT3QnXdefvmP+dzAC62';
    v_img('BACHE') := v_img('BACHE') || 'fAIcLjq/fTW76tZxV4/DxT2rM+rYu9nYbKPh5tz/NaT7ydDcEt0ocBnkHODj72kcVPWmNzqrnd4SL2+WFLZq9XB7t/J2/mQ6PL+C';
    v_img('BACHE') := v_img('BACHE') || 'UrdT3j+sT1+kodhfWI6tFpa8eLfsv8hRLFX+niO9uFzaDTCAc0SAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgB';
    v_img('BACHE') := v_img('BACHE') || 'BgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAw';
    v_img('BACHE') := v_img('BACHE') || 'AgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CA';
    v_img('BACHE') := v_img('BACHE') || 'YQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgw7Kuvv+4HYBQBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPA';
    v_img('BACHE') := v_img('BACHE') || 'gGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAW3LlyrX+/uuDg7dv3RoZHh4dGbk3NjYh4+OP5eHDn7ynT//zww//';
    v_img('BACHE') := v_img('BACHE') || '9fQw+qxb39VVI2pKDapZNa5NhNtFzyLAPUpBGhi4efPmXaVrdHRiYuLJo0c/RzPZOdqQNqeNatPaAe0Gqe5ZBLhXuMTeufPt6Oj4';
    v_img('BACHE') := v_img('BACHE') || 'xMTT2BB6vrQz2iXtmHaPPPcUAnye+vquXb8+pJPY+/cfP3nSQ4ltTbuqHdZua+d1COFxoWsI8Dno7x/UUFYP7b/DeNiiQ9CB6HB0';
    v_img('BACHE') := v_img('BACHE') || 'UOGRotMIcPfo5FOjls5FwxhcDDo0HaAOMzx2dAgB7rirVweGhr4ZH38SvuIvKh2sDlkHHvYG8kWAO0hj0djYg566HNVNOnAdPgNy';
    v_img('BACHE') := v_img('BACHE') || 'RxHgjrhx4879+4/C1/TlpK5Qh4S9hPYR4JwNDg5dqrPl5NQt6pywx9AOApyb/v4b9+59H75wEaUuUkeFvYdsCHA+hodHL+173bTU';
    v_img('BACHE') := v_img('BACHE') || 'UequsA+RAQFuV3//dc6ZM1CnqevC/kQqBLgtN24MX4AvY5wXdZ06MOxVJEeAsxsa+obT5japA9WNYd8iIQKc0d2798KXI7JRZ4Y9';
    v_img('BACHE') := v_img('BACHE') || 'jCQIcBa3b/+LsTdH6kx1adjP+CICnNrg4G3Smzt1qTo27G20RoDT6eu79v33P4avP7RPHcuPE9MiwOmMjPDWt4PUvWGfowUCnEJf';
    v_img('BACHE') := v_img('BACHE') || '38Djx3xo1EHqXnVy2PNohgCncOvWSPiaQ77UyWHPoxkCnMJ33/FV545TJ4c9j2YIcAoPHvwQvuCQL3Vy2PNohgCnwLcmu0CdHPY8';
    v_img('BACHE') := v_img('BACHE') || 'miHAKRDgLiDAqRDgFDiF7gJOoVMhwClwEasLuIiVCgFOgY+RuoCPkVIhwCnwRY5O44scaRHgdPgqZUfxVcq0CHA6/Jihc/gxQwYE';
    v_img('BACHE') := v_img('BACHE') || 'ODV+TtgJ/JwwGwKcBT/ozxc/6M+MAGfELXVyxC11MiPA2XFTu/ZxU7s2EeC2cFvZdnBb2fYR4HZxY/dsuLF7LghwPphaJTmmVskR';
    v_img('BACHE') := v_img('BACHE') || 'Ac4Nk5slweRm+SLAOWN60WaYXrQTCHBHMMF3FBN8dw4B7qCBgZtjYw8u7XtjHbgOX50Q9gzyQoA77urVgaGhby7VebUOVoesAw97';
    v_img('BACHE') := v_img('BACHE') || 'A/kiwN2jsWhk5N7ExNPwFX8x6NB0gAy53USAz0F//+CdO9/ev//4AnwJRIegA9Hh6KDCI0WnEeDz1Nd37fr1IY1a9TCbeausXdUO';
    v_img('BACHE') := v_img('BACHE') || 'a7e18/wA8HwR4F5x5co1nXxqKBsdHde5aE9d+tLOaJe0Y9o97aR2Ndx/nAsC3KNcnm/evDs8PDo6OjEx8eTRo5/DaHWCNqTNaaPa';
    v_img('BACHE') := v_img('BACHE') || 'tHaAxPYyAmyJgtTff31w8PatWyNKl05ix8YmZHz8sTx8+JMXG8D1MPqsW9/VVSNqSg2qWTVOVm0hwIBhBBgwjAADhhFgwDACDBhG';
    v_img('BACHE') := v_img('BACHE') || 'gAHDCDBgGAEGDCPAgGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgw';
    v_img('BACHE') := v_img('BACHE') || 'jAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYM+z/CN/YBKCojYwAAAABJRU5ErkJggg==';
    v_img('LUZ') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAOmklEQVR4Xu3de1PbVhrH8b6c0tBA43IJ0EmatOl7aNrJZNLLNln+';
    v_img('LUZ') := v_img('LUZ') || 'aHanzW67y768pmlubdISLglJCJg7GDAGA97HPtZB0cFGErKsB76ez2TgWM+RdMa/SJaNzju//DUDQKl33CYAWhBgQDECDChGgAHF';
    v_img('LUZ') := v_img('LUZ') || 'CDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiCQS40vTh';
    v_img('LUZ') := v_img('LUZ') || 'Lt/c/bH8UmHLbU9Q7G2LIc11hZTBTUJs2Qrw2PTyzu5e1Kqo4m1bPGmuK6QMbhJiy1aA41VFlc5ajDTXFVIGNwmxJRlg96moEuyq';
    v_img('LUZ') := v_img('LUZ') || 'iXTWklmnfPdPmFQD/HRqcWGtWNrZ3d/fl1PllfXS6Oslt59DO2xe28Tz2dXN0s6eVJX3Zpc37j2bPbR/WWxja2dvb393b7+wuS0n';
    v_img('LUZ') := v_img('LUZ') || '825XriOrYqzLlsimvllcN7ss/76eL9z9a+bx5PxiYau8uyfl0om/1hb+NpbPr2xuy0L7+8VSWVZ3aP/+xtjDi/ZKL8DTC+t2Sf/j';
    v_img('LUZ') := v_img('LUZ') || '1Xwh0I99hK9tZG5lM1AiYbY/28XyzmLykJW6HfqFqbLt4ats42ap7Fuk+pBcSW4DjTbDtmVz62AfzWNmacPt37bEHl60XZIBdh92';
    v_img('LUZ') := v_img('LUZ') || 'mT9fLpoWOSY8m17+dXRW/pWfTeMfLxYCXfn7D1nrGn21ZJaRI5G8yuWAJv/u+gIQ6H9ruyzHt4cTczbkvzfuPGSVaalEWZctkePh';
    v_img('LUZ') := v_img('LUZ') || 'k6mFe2N5OQ7bxu1q46Lsi5xNmBY5DgcKZR/HZX/H8vKvDfzTl4vNNynq8CILUgrw4lrRtEwvHhxqpr3X5fzqZqArf/8ha11LhS2z';
    v_img('LUZ') := v_img('LUZ') || 'jP9IMpVfM40Vby22/2ev64eyv7zk55cbdh6yyrRUoqzLlthl7o/lbaM93j4YnzMtEtdAoX9/X87V91dWHVjM/Bp7eJEFKQVYDiam';
    v_img('LUZ') := v_img('LUZ') || '5fHzedsoP5vGrZ3dQFf+/kPWuuRNoFnm0cScbZSfTWPFW4vt//543rTc8wKz6R3cXCGrTEslyrpsibyVNS13Rw8abaG/MVD4aPJg';
    v_img('LUZ') := v_img('LUZ') || 'oB56+1tqMMixhxdZkGSA3acse0om53620V5PkmebdBWy1rXvFcppoW2Un01jxVuL7d992IObK2SVbQxfZVvu+lZ30OjbF9sY+NW/';
    v_img('LUZ') := v_img('LUZ') || 'vzbnjQY59vAiC9IKsPdOrPmr5NCuQta67EvT/6L/1bkK3ThTFXnK7TZSlW0MX2Vb/KsL02h/fTvAwYGyi5lfYw8vsiClAB9xnrZd';
    v_img('LUZ') := v_img('LUZ') || 'btJVyFqXLfSfQj+erBdWvLXYxewpaxghq2KsK1ASvtH+6h8oewrd6H1K7OFFFqQUYHs9yX+lxF5ctVdK7PEpRq1rwbs8M5Vfs43+';
    v_img('LUZ') := v_img('LUZ') || 'j0wCi9mLRo+8kNsLvK6QVaalEmVdgZLwjfZX/4dSL2ZXTePC6uEXsWIPL7IgpQDL69UsIyds7mcVT6bqn1WUa1+EloccJ+3VmpC1';
    v_img('LUZ') := v_img('LUZ') || 'rqdT9Q9I5O3l6OslOS0cf7PifxcaWEyORX+8WJBj4/J6/TU9MbPidhupyrRUoqwrUBK+0f4q+yh7Km8WZK93vSG1A2UXM7/GHl5k';
    v_img('LUZ') := v_img('LUZ') || 'QUoBFjNL9c8tA483vv/47au5UvvSQqTaQ834PkE1jw3flxzsYod+k8F+7tJImCrbHr7KNjbvx220vxaK2/Zn83i9cPDBkm20LbGH';
    v_img('LUZ') := v_img('LUZ') || 'F22XXoDF05fV7+tt176vJwfb1Y1S4FuEDybmpFH++5dj5srGQYDD1DYyObtaLJWlaru8m1/e+M33map/MTkQrW2Uat8+rL7xezlf';
    v_img('LUZ') := v_img('LUZ') || 'uDsa7Mp1ZFWMdR1aEqbR/ipHUfmfa6csx9Tq1y3laNykyog9vGivBAKMRuwV4CYfRyXo0GTiZCPALSHHQDE5U7+AtFlK41ouAT6F';
    v_img('LUZ') := v_img('LUZ') || 'CHBLLHqXds3jZSp/FWBX5z6Fk4oAt0Rhc1tOm+UtaFHe4s4dfIjVUgT4FCLAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CA';
    v_img('LUZ') := v_img('LUZ') || 'YgQYUIwAA4odN8B8+dZiKJA+ApwYhgLpI8CJYSiQvtYG2H3Wtpgf3IfbiXg2vbxW+wO9/f3q5EBmkkF/h7+N5av34tnbLxS3A9P5';
    v_img('LUZ') := v_img('LUZ') || 'NKkVsrCUSGGxVB5/sxLYhiNr5VmplX/vj9fv1BOyFkiEggBPzNRz5X/kV96aSchO8FOp3b/moXcj6Oa1Dybmdp3J/ireNjSvffh2';
    v_img('LUZ') := v_img('LUZ') || 'rWTV/BCmFkhK2wLsJ8fP9WL1ZpGH3kZcGuWpF/nVX59V71NjZtMr7+75Oyxulx8/r072Z246mV+uz6bZvHa2djdGKZHCR5PzdqLA';
    v_img('LUZ') := v_img('LUZ') || 'MLX52uSAstkxaoGktD/AcvJpJsKVDNh7QbvkfPX57Gp+ebNYy4btxPw8+qo+G/XTWlQC/xE0qi3W1mvn3bQTbYapNRF9OuXVepMM';
    v_img('LUZ') := v_img('LUZ') || 'hqkFktLmAMvhyyRB3og2eosoqXZvdFx5O8D3vJlKzKQ+dkaf5rVmWiC7XjshUKja2q3Pba29W22YWiApqQbYzgxofn08OW9mAF1Z';
    v_img('LUZ') := v_img('LUZ') || 'L/nn4wowc3+UdnZnljbkvaWd3Mi/ioMQ1oJkb+PavNa8iW0U4Oa1gfDbOdPC1AJJSSPAdiKvJ1MLdnk5vTQTqSyuFZvfQt3E7MF4';
    v_img('LUZ') := v_img('LUZ') || '/bqUnXfLv4qDU9naabCcjYepNW9cba05/bbPNq81Z8V/eqffT7w5U8LUAklpbYB3ytWIvpovyAFKXsR2WpNfvJf4vDfjVhM7tZzL';
    v_img('LUZ') := v_img('LUZ') || 'cUyO0hL7wOUi8/O6dyHKrMLO09W81sxDb2rFum/zjqw105HI6mSl1VrvhDlMLZCUZALsPsyzs7VLtfZhrvqaZ/3t/oe7irmVzeBC';
    v_img('LUZ') := v_img('LUZ') || 'tYd/A/wzHslpuT3mN6+Vd6p27i/32SNqx/Impeax7N0IOkwtkJTWBlgOvPmVTTlVlpxImO1s8UcW+sn7zPnVeidyoBufrs+m598A';
    v_img('LUZ') := v_img('LUZ') || 'c/yUo/ry+pb9EPjI2l9qZ/LrxZ3qDZxLZfPhrb0AdmStnFOsmW+POF/kOLIWSMRxA9x2CQbDhHDbmwgbyL5THWBzJXniTfWdqqTX';
    v_img('LUZ') := v_img('LUZ') || 'fJ1rqbDlLglk06kO8MLqwRcwzUMi/fvzeXdJIJtOdYDlwPt6vlDcLu/VJsVdLmyRXuiiPsDAaUaAAcUIMKAYAQYUI8CAYgQYUIwA';
    v_img('LUZ') := v_img('LUZ') || 'A4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAY';
    v_img('LUZ') := v_img('LUZ') || 'AQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBA';
    v_img('LUZ') := v_img('LUZ') || 'MQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxd5599znAJQiwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPA';
    v_img('LUZ') := v_img('LUZ') || 'gGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYE06zl19r+daZ9+NswPfdg/e6h4azl24nbt4u+fSj6Lvk5+s';
    v_img('LUZ') := v_img('LUZ') || '85+NnP/sfz4j/mfN8lIo5dKJdCUdSrfSuazCXS8yiwBn1tUzvdffP/9N19Ctcxe+77l0p//Tn9/OZKvIimR1slJZtWyAbMa7pDqr';
    v_img('LUZ') := v_img('LUZ') || 'CHBm5KqJ7Rq4KcnpvXzHOYS214hsUjXSAzerec6R56wgwO3Ukfuis/+rDz4a7vn4h/4r/3Vik1GyqbLBstmy8bIL7n4hNQS4DeSt';
    v_img('LUZ') := v_img('LUZ') || 'ZvfgTV2hbcSEWXZHdsrdU7QaAU7PmZ7r3UPDtdPjYAxOBtk12UHZTXff0SIEuOU6cl92DX7Xe/lH9xV/UsnOyi7LjrujgWQR4Bbq';
    v_img('LUZ') := v_img('LUZ') || '7L2eu3C7P1uXo9IjOy6731m9iB0cGSSFALdEZ9/XH176wX1Nn04yFDIg7ijh+Ahwwjr7bpyqs+XwZFhkcNwRw3EQ4MS813Mtd/Ef';
    v_img('LUZ') := v_img('LUZ') || '7gsXfjJEXK9OEAFOQu7zrqFb56+c0ve6kV0ZkeGSQQsOI6IjwMd15sNrPZwzRyeDJkPnjiciIcDH8n7/1yfgyxjtIkMnA+iOKsIj';
    v_img('LUZ') := v_img('LUZ') || 'wPF1DX6XsW8sazQiw+iOLUIiwDF1D/3deS0iJhlMd4QRBgGO4+zA3zj2JmpEhtQdZxyJAEfW2XeDC87JuzLCp8QxEOBoOnJf9F3+';
    v_img('LUZ') := v_img('LUZ') || 'd/DFhyTIwPLHiVER4Gi6h4bdVx6SIsPrjjmaIMARyPGh/8p/3JcdkiLDy0E4EgIcwdmBb93XHJIlg+yOPBohwBHkLv7TfcEhWTLI';
    v_img('LUZ') := v_img('LUZ') || '7sijEQIcQc/lf7kvOCRLBtkdeTRCgCPgW5MpkEF2Rx6NEOAICHAKCHAkBDgCTqFTwCl0JAQ4Ai5ipYCLWJEQ4Aj4GCkFfIwUCQGO';
    v_img('LUZ') := v_img('LUZ') || 'gC9ytBpf5IiKAEfDVylbiq9SRkWAo+GPGVqHP2aIgQBHxp8TtgR/ThgLAY6DP+hPGn/QHxMBjolb6iSIW+rERoDj46Z2SeCmdsdC';
    v_img('LUZ') := v_img('LUZ') || 'gI+F28oeB7eVPT4CfFzc2D0ebuyeCAKcBKZWiYSpVZJDgBPD5GZhMLlZsghwwphetBGmF20FAtwSTPDtxwTfrUOAW6iz93ruwu3+';
    v_img('LUZ') := v_img('LUZ') || '0/pRk+y47L4MgjsySAoBbrmO3Jddg9+dqvNq2VnZZdlxdzSQLAKcnjM917uHhnsv33Ff8SeD7JrsoOymu+9oEQLcBu/1XOsevNnz';
    v_img('LUZ') := v_img('LUZ') || '8Q8n4EsgsguyI7I7XFtuCwLcTh25Lzr7v/rgo2FdYTahlc2WjecPANuLAGdG7uqZ3utdAzfPXfi+dpqdqUtfI7JJsmGyebKRsqnB';
    v_img('LUZ') := v_img('LUZ') || 'jUebEODMqub5/fPfdA3dkuT0XLrT/+nPTq5aQlYkq6vGdeiWbEA1sedIbEYRYE06zl2Vt5qdfTfODnzbPXire2g4d+F27uLtnks/';
    v_img('LUZ') := v_img('LUZ') || 'ir5PfrKcA/iI/1mzvBRKuXQiXUmH0q103kFWVSHAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwo';
    v_img('LUZ') := v_img('LUZ') || 'RoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQY';
    v_img('LUZ') := v_img('LUZ') || 'UIwAA4oRYEAxAgwoRoABxQgwoBgBBhT7P6zGiHNgeH+cAAAAAElFTkSuQmCC';
    v_img('BASURA') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAOBElEQVR4Xu3djXMTxx3G8fx1eYGEhrcZyISENJQhbRLDmAzEE0h5';
    v_img('BASURA') := v_img('BASURA') || 'sTsTaKd5mSbTJP9PDYEkTSgGQzBvtvyCbYzfJVt9rLXWF60l7k53sn7yV/MZxlrd7t7t6GHvTtLdC/+5OQzAqBfCIgBWEGDAMAIM';
    v_img('BASURA') := v_img('BASURA') || 'GEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEZ';
    v_img('BASURA') := v_img('BASURA') || 'BLjc8BEu39i124UnMwtheYZSr1sKrewrpjZcJaTWXgG+/WhyubSStFZS6dYtnVb2FVMbrhJSa68Ap6uVVGt6cVrZV0xtuEpILcsA';
    v_img('BASURA') := v_img('BASURA') || 'hy8llWFTDbSml7a1zTe/w7Q0wDeGJsafzi8ul1ZXV7WrPPVsceDhk7CdTRtsXLeB30am5xaXV1SruDIyOXv11sim7Wux2YXllZXV';
    v_img('BASURA') := v_img('BASURA') || '0srqzNySdubDpkLPrZWiL19Fq/p44pnbZP37cGym/+bwz3fHJmYWiqUVVVcj0bq+4g+3C4WpuSUttLo6v1hUd5u2Hy1MPbzYWq0L';
    v_img('BASURA') := v_img('BASURA') || '8KPxZ37J6OPB2ExNO/4Rv249o1NzNVUUZv+3X6wQLKaHOg0bjIpTy5fHr+UL5xaLkUXWHsqVcltT6DPsS+YWNrbRPYafzIbt+5LU';
    v_img('BASURA') := v_img('BASURA') || 'w4stl2WAw4df5n/3J1yJ5oRbjyavDIzoX/3tCn+5N17TVLT9mHVDAw+euGU0E+ldrglN/5YiAahpf2GpqPntxzujPuT/rd94zFqu';
    v_img('BASURA') := v_img('BASURA') || 'pJykL19F8+GvQ+NXbxc0D/vCpbXCCW2L9iZciebhmoraxkFt7+2C/vWBv3F/ovEqJR1etIMWBXji6bwreTSxMdU8qr4vx6bnapqK';
    v_img('BASURA') := v_img('BASURA') || 'th+zbujJzIJbJjqTDBWeusJytRff/q2H61PZzWryC5N1G49Zy5WUk/Tlq/hlrt0u+EI/314fHHUlimtNxej23h9d3151XbOYe5p6';
    v_img('BASURA') := v_img('BASURA') || 'eNEOWhRgTSau5Offxnyh/naFC8ulmqai7cesG9JBoFvmpzujvlB/u8JytRff/rXBgiu5Wg3MXHVyC8Ws5UrKSfryVXQo60r6BzYK';
    v_img('BASURA') := v_img('BASURA') || 'fcVoYU3Fn+5uDNSP1e1drDPIqYcX7SDLAIcveX6XTPt+vtCfT9KrDZqKWTe0Wq2o3UJfqL9dYbnai28/fPjJLRSzli+MX8uX9Ee6';
    v_img('BASURA') := v_img('BASURA') || '2yiMbIsvrHka3V6f83qDnHp40Q5aFeDqkVjjd8mmTcWsG/Jvzeib/kpwFrp+psp6KWw2US1fGL+WL4l2F6fQP/19gGsHyi/mnqYe';
    v_img('BASURA') := v_img('BASURA') || 'XrSDFgX4OftpS8UGTcWsG/IVo7vQP99dr1iu9uIX87usccSslaKvmirxC/3T6ED5Xeh6xymphxftoEUB9ueTomdK/MlVf6bEz08p';
    v_img('BASURA') := v_img('BASURA') || '6obGq6dnhgpPfWH0I5OaxfxJo5+qIfcneEMxa7mScpK+aqrEL/RPox9K3RuZdoXj05ufxEo9vGgHLQqw3q9uGe2whZ9V/Dq0/llF';
    v_img('BASURA') := v_img('BASURA') || 'sfJFaD00T/qzNTHrhm4MrX9AosPLgYdPtFs4+HgqehRas5jmol/ujWtunHy2/p6+MzwVNpuolispJ+mrpkr8Qv9U26gt1cGCtrpU';
    v_img('BASURA') := v_img('BASURA') || 'HVI/UH4x9zT18KIdtCjAMvxk/XPLmsfjyH/8/t1crnxpIVHdTQ1HPkF1j9nIlxz8Ypt+k8F/7lJPnFq+PH4tX9i4nbDQP52ZX/J/';
    v_img('BASURA') := v_img('BASURA') || 'u8fD8Y0PlnyhL0k9vNhyrQuw3Li/9n29pcr39TTZTs8u1nyL8PqdURXqv3/NmVOzGwGOU7eeuyPT84tF1VoqlgqTsz9EPlONLqaJ';
    v_img('BASURA') := v_img('BASURA') || '6OnsYuXbh2sHfvfHZvoHapsKPbdWir42rRKn0D/VLKr/uZaLmlPXvm6p2bhBLSf18GJrZRBg1OPPADf4OCpDmyYTnY0A50JzoNwd';
    v_img('BASURA') := v_img('BASURA') || 'Xj+BNLfYinO5BHgbIsC5mKie2nWP+y35VYDvLnwJnYoA52Jmbkm7zToEndch7ujGh1i5IsDbEAEGDCPAgGEEGDCMAAOGEWDAMAIM';
    v_img('BASURA') := v_img('BASURA') || 'GEaAAcMIMGAYAQYMI8CAYQQYMKzZAPvv37rH6mp57cYcs4s3H3BjDiB3GQc4+uAX4UDesgmwf9o/MHL9zqi768c8FzQEcpZxgB13';
    v_img('BASURA') := v_img('BASURA') || '7eXoZShuPZp8WvmFnfaxl5ZL7i6B7qX+gbVrMi0ur724sFR8OL52D756jUdL3N837k8USytq/LkdAZ0n4wD3V+7Z4y6S5q9jemd4';
    v_img('BASURA') := v_img('BASURA') || 'yi0WfRSm1q9XOhJcUc1f39Q9rded+3t2YXm1XB6ttNa4I6DzZBPg8DH+dP5KderTvKqSe4VplVwZGHG3w9O06V4tVe4McGNoQrvf';
    v_img('BASURA') := v_img('BASURA') || 'OmzW30vF312CPOwu+vfkzIK/EUHjjoDOk1eAJ5Sr3++7/nJv/LeR6cLk3HwlZuVqDt0tyJTDwcdTm17SsV6J+zu8cHG9joDOk02A';
    v_img('BASURA') := v_img('BASURA') || '/VMl8Npg4cHYTDlyv0yVhFcqLldrKbf+NoLucuf1Gq8pcX9H71HSuCOg82QcYMfdGmu5uL7v6m7eoXDq2FiHqf7uRNEq2t11N+lZ';
    v_img('BASURA') := v_img('BASURA') || 'qdyMe9PG/Y0FN301ZkdAJ8klwO6GWv7Gdu4o9/rg+h3G/I2zamppLnVnv2putOnnWO0tRyuGjcTsCOgYGQe4vxKb6dlFFfqPdpYr';
    v_img('BASURA') := v_img('BASURA') || 't+fRlKgpVHvIc4vrNzdZf7W49urgo8n+gZGByu3q/dTtXtIOuQ6n1ay/K8qmXT+3I6DzZBPg8LG6unpjaMItMzo1V/ty5VHvVX9L';
    v_img('BASURA') := v_img('BASURA') || 'HveFEP/wHzhFu46uTNiUe0SXATpJxgFe+/pEsaRj0ejJYR0Sj03PFUsrpdLKs/mlwcpnReVqrq7eLih4quVuX6S9aP+xkCbewtR6';
    v_img('BASURA') := v_img('BASURA') || 'RYXZ32w+2nV0ZRp3BHSeZgMMYAsRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCM';
    v_img('BASURA') := v_img('BASURA') || 'AAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBg';
    v_img('BASURA') := v_img('BASURA') || 'GAEGDCPAgGEEGDCMAAOGEWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFg';
    v_img('BASURA') := v_img('BASURA') || 'wDACDBhGgAHDCDBgGAEGDHvh7Q9fBGAUAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhG';
    v_img('BASURA') := v_img('BASURA') || 'gAHDCDBgGAEGDCPAgGEEGDCMAFtyuOvFIyd3HOt57YOzu09c2Nvdu//0pQOnLx8888UhOf/1Ya/vuyN/+36DnkZfdcuroqqrETWl';
    v_img('BASURA') := v_img('BASURA') || 'BtWsGlcXYb9oWwS4TR3ueunoRzvfP/P6iYv7Tl86ePbLQxe++WM0k/lRR+pOnaprrYBWQysTriHaAQFuF5r6jp569fj5Pac+O/Dp';
    v_img('BASURA') := v_img('BASURA') || 'V2/1ffduGK2topXRKmnFtHpaSWbp9kGAt5Jmtvd6dnX37T/z+ZttldjGtKpaYa22Vp7JeWsR4C3w7slXjl/Yqwz0ftuiveL8aBO0';
    v_img('BASURA') := v_img('BASURA') || 'IdocbVS4pcgbAW4dHUx29+7XvmgYg86gTdMGajPDbUdOCHDu3jnxcte5PWe/PBS+4zuVNlabrA0PRwPZIsA5Onpq58eX3+j71szB';
    v_img('BASURA') := v_img('BASURA') || 'bba04dp8DUI4MsgKAc7Fn3t2ffLPN8P39PakodCAhKOE5hHgjL338a5ttbccn4ZFgxOOGJpBgDPzp5M7ev7xRvjGRZSGSAMVjh7S';
    v_img('BASURA') := v_img('BASURA') || 'IcDZOHFxX823F1GPBkrDFY4hUiDAzTpycsfZL9hnTkyDdoSpuGkEuCl/+eQPvdv1JHPzNHQawHBUER8BTq/r3J6+70lvUzSAGsZw';
    v_img('BASURA') := v_img('BASURA') || 'bBETAU6p++L+8O2IdDSY4QgjDgKcxoef7uaUVYY0mBrScJzxXAQ4sWM9r5HezGlINbDhaKMxApzM4a6Xzv3r7fD9h+ZpYPlxYlIE';
    v_img('BASURA') := v_img('BASURA') || 'OJnuvn3hOw9Z0fCGY44GCHAC7xx/ufff5n/B2840vBrkcORRDwFO4IOzu8P3HLKlQQ5HHvUQ4AR6/s5XnXOnQQ5HHvUQ4AT++hWn';
    v_img('BASURA') := v_img('BASURA') || 'r3KnQQ5HHvUQ4AQ4AG4BDXI48qiHACdAgFuAACdCgBNgF7oF2IVOhAAnwEmsFuAkViIEOAE+RmoBPkZKhAAnwBc58sYXOZIiwMnw';
    v_img('BASURA') := v_img('BASURA') || 'Vcpc8VXKpAhwMvyYIT/8mCEFApwYPyfMAz8nTIcAp8EP+rPFD/pTI8ApcUmdDHFJndQIcHpc1K55XNSuSQS4KVxWthlcVrZ5BLhZ';
    v_img('BASURA') := v_img('BASURA') || 'XNg9HS7sngkCnA1urRIft1bJEAHODDc3i4Obm2WLAGeM24vWw+1F80CAc8ENvqO4wXd+CHCOjp7a+fHlN/q262lqbbg2X4MQjgyy';
    v_img('BASURA') := v_img('BASURA') || 'QoBz986Jl7vO7dlW+9XaWG2yNjwcDWSLALfO0Y92dvfu//Srt8J3fGfQpmkDtZnhtiMnBHgLvHvyleMX9p75/M3eb83/uliboA3R';
    v_img('BASURA') := v_img('BASURA') || '5mijwi1F3gjwVjrc9dJ7Pbu6+/YrA33fmTlU1qpqhbXaWnl+ALi1CHC7ONz14tFTrx4/v+fUZwe0L9pWedbKaJW0Ylo9raRWNVx/';
    v_img('BASURA') := v_img('BASURA') || 'bAkC3KY0s+lg8v0zr5+4uO/0pYNnvzx04ZsW7W+rI3WnTtW1VkCrwTTbtgiwJZr6jpzccazntQ/O7j5xYW937/7Tlw6cvnzwzBeH';
    v_img('BASURA') := v_img('BASURA') || '5PzXh72a73XqafRVt7wqqroaUVNqUM2qcWZXWwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEGDCPAgGEEGDCMAAOG';
    v_img('BASURA') := v_img('BASURA') || 'EWDAMAIMGEaAAcMIMGAYAQYMI8CAYQQYMIwAA4YRYMAwAgwYRoABwwgwYBgBBgwjwIBhBBgwjAADhhFgwDACDBhGgAHDCDBgGAEG';
    v_img('BASURA') := v_img('BASURA') || 'DCPAgGEEGDCMAAOGEWDAMAIMGEaAAcP+D3NQFoFmozDnAAAAAElFTkSuQmCC';
    v_img('ARBOL') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAN4ElEQVR4Xu3de3MT1xnHcV5THCABeXwFkYHWbQJvI25mYJgyTTpJ';
    v_img('ARBOL') := v_img('ARBOL') || 'IH8ktNMQpsk07vsJd2hCAjZOcABbvmNj2ZIlWX2kYx0veyyxu9qV9rG+ms94pKM9Z3fP6Oe9aLXn0A+/zAJQ6pBbBEALAgwoRoAB';
    v_img('ARBOL') := v_img('ARBOL') || 'xQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUCyG';
    v_img('ARBOL') := v_img('ARBOL') || 'AFdbPtzpW7szmVte33LLYxR52SLo5LwCSuEiIbJ0BXjy+cp2uRK2VljRli2aTs4roBQuEiJLV4Cj1QqrM3MxOjmvgFK4SIgszgC7';
    v_img('ARBOL') := v_img('ARBOL') || 'b4UVY1MtdGYuqdXjq3/AdDTAD58uLa5tFrbLOzs7squ8+qrw6Nmy286+Dbau28Kvcy/zhe2K1CpV5lY2bj2e27d9mWxja7tS2SlX';
    v_img('ARBOL') := v_img('ARBOL') || 'dtbzRdmZd5tyvbFWhHnZKrKoL5ZemVWWv88W1m/8MvtgemFpfatUrkh1acRb11a8PZnLreaLMtHOzmahJLPbt31vYeTuRXd1LsDP';
    v_img('ARBOL') := v_img('ARBOL') || 'F1/ZKb2P3xfWfe3YR/C6zcyv5n1VJMz2uZ0s50wmD5mp26BXkFq2PHgtW5gvlDyT1B6SK8mtr9Bm2Jbkt/bW0Txmlzfc9m1J5O5F';
    v_img('ARBOL') := v_img('ARBOL') || '18UZYPdhp/l5ZsmUyDbh8fOVm4/m5K88N4U//rboa8rbfsC6rke/L5tpZEskn3LZoMnfsicAvva3iiXZvt17Mm9D/r/mjQesZUqq';
    v_img('ARBOL') := v_img('ARBOL') || 'YeZlq8j28Keni7cmc7IdtoXFWuGSrIvsTZgS2Q77Kso6Tsn6Tubkrw38w5ml1osUtnuRBh0K8NLapil5vrS3qXne+FwuvMz7mvK2';
    v_img('ARBOL') := v_img('ARBOL') || 'H7Cua3l9y0zj3ZI8za2ZwmpjLrb9x892N2W/NJKfW2naeMBapqQaZl62ip3mzmTOFtrt7d2peVMicfVV9K7vzPzu+sqsfZOZl5G7';
    v_img('ARBOL') := v_img('ARBOL') || 'F2nQoQDLxsSUPPh1wRbKc1O4tV32NeVtP2BdlxwEmmnuP5m3hfLcFFYbc7Ht35nKmZJbjcDkGxs3V8BapqQaZl62ihzKmpIbj/YK';
    v_img('ARBOL') := v_img('ARBOL') || 'bUVvoa/i/em9jrrXWN9Ck06O3L1IgzgD7L5l2V0y2fezhfZ8krzboqmAdV07jYqyW2gL5bkprDbmYtt3H3bj5gpYyxYGr2VLbnhm';
    v_img('ARBOL') := v_img('ARBOL') || 't1foWRdb6HvpXV+b82adHLl7kQadCnDjSKz1p2TfpgLWddmPpvdDf9M5C908U1V5y202VC1bGLyWLfHOLkihffl6gP0dZSczLyN3';
    v_img('ARBOL') := v_img('ARBOL') || 'L9KgQwF+w35asdSiqYB1Xbaidxf6wfRuxWpjLnYyu8saRMBaEeblqxK80L70dpTdhW52nBK5e5EGHQqwPZ/kPVNiT67aMyV2+xSh';
    v_img('ARBOL') := v_img('ARBOL') || 'rmuxcXrmaW7NFnq/MvFNZk8a3W+E3J7gdQWsZUqqYeblqxK80L70fin129xLU7j4cv+TWJG7F2nQoQDL59VMIzts7ncVPz3d/a6i';
    v_img('ARBOL') := v_img('ARBOL') || 'VL8QWh6ynbRnawLWdT18uvsFiRxePnq2LLuFUy9WvUehvslkW/Tjb4uybVx5tfuZfjK76jYbqpYpqYaZl69K8EL7UtZR1lQOFmSt';
    v_img('ARBOL') := v_img('ARBOL') || 'y40utR1lJzMvI3cv0qBDARazy7vfW/oeLzz/+O2nuVq/aCFU3X3Ner5BNY8Nz0UOdrJ9r2Sw37s0E6SWLQ9eyxa2bscttC/XN4v2';
    v_img('ARBOL') := v_img('ARBOL') || 'uXk8W9z7YskW2pLI3Yuu61yAxcOZ2vV6xfr1erKxfblR8F1FePfJvBTKv3/ZZq5u7AU4SN1mpudebhZKUqtYKudWNm57vlP1TiYb';
    v_img('ARBOL') := v_img('ARBOL') || 'orWNQv3qw9qB38zC+o1H/qZcb6wVYV77VglSaF/KVlT+c22XZJtau9xStsYtahmRuxfdFUOA0Yw9A9zi66gY7ZtMHGwEOBGyDRTT';
    v_img('ARBOL') := v_img('ARBOL') || 's7snkPKFTpzLJcA9iAAnYqlxatc8ZjryqwA7O/ctHFQEOBHr+aLsNssh6KYc4s7vfYmVKALcgwgwoBgBBhQjwIBiBBhQjAADihFg';
    v_img('ARBOL') := v_img('ARBOL') || 'QDECDChGgAHFCDCgGAEGFCPAgGLxBPj2ZM7cwkH+trjbk9HO9brt1AUOnngCbH83Jw957k7g1U4I26kLHDzxBHh1oyC5Wqn/hs57';
    v_img('ARBOL') := v_img('ARBOL') || 'K5x9tRPCduoCB08MAb71eG6n/rg7NV+pP/HeYdhE7uHMUqlcWcsXbcmdqdx6vijTr28WfQPw3J9eWHm1Va4P3if/FO55bgpLgAGv';
    v_img('ARBOL') := v_img('ARBOL') || 'GAL8ZHZVQmVuYSWbX3n+xHMTJhO5ja1tOUaeX63do9SUSJjNk2r9jjM2pfJfYLtxI0Xz2C5V7B0qTYm7DEBviiHA5laS0/VBaM3B';
    v_img('ARBOL') := v_img('ARBOL') || 'sJTYd03kZENqhwswJflC6X59eD5zm0g7tFeuPuieFMpbnnd3R8c0dd1lAHpTuwGWveXabnNjqIHa6ej6fYntXrSJnPf2wqbk58Zo';
    v_img('ARBOL') := v_img('ARBOL') || 'lw/rw1vaEQDkSdUzFqYZ/NI3qoBtCuhx7QZ46kVt/9l92FuZmpfe75ZMiU24GYZnpzEGj7mleLN3TV3bFNDj2g2wHZjD95ByM4F5';
    v_img('ARBOL') := v_img('ARBOL') || '6a1iSm6+HtFK48arZkhBX4B9I/d5WwN6WVsBlhDW7h2+szdorZDntb3oyo456HUjZ0rsmeef6yNcbzZuvLr/LvTro595WwN6WVsB';
    v_img('ARBOL') := v_img('ARBOL') || 'nnxeG1bHe8rKMOeiza393ciZkvV8UaJ+f3ohX6gldnZ59zQVJ7GA4NoK8FJ9rL3HzhgcJthmvB83cqbEXPVhHtvlvS+K7k7N2yHO';
    v_img('ARBOL') := v_img('ARBOL') || '3HdNiW92QM+KHmDZQ5ZDUwmbO4aQvCXl5fpetBs5U3JnMrdWv5BD/j6Y3huZ9gfvhRzlyjIXcgDNRQ8wgK4jwIBiBBhQjAADihFg';
    v_img('ARBOL') := v_img('ARBOL') || 'QDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQj';
    v_img('ARBOL') := v_img('ARBOL') || 'wIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwo';
    v_img('ARBOL') := v_img('ARBOL') || 'RoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKHborQ8zAJQiwIBiBBhQjAAD';
    v_img('ARBOL') := v_img('ARBOL') || 'ihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYFXGM4fPDxy9NHzsk9Hj';
    v_img('ARBOL') := v_img('ARBOL') || 'n2czV04NfHVm8Orp4WtjYvTb963sxLnsfz0mznnfNdNLRakujUhT0qA0K43LLPwzRYoR4LQa7z9yYfDdj0czl7MSs+Fvxk5898Fr';
    v_img('ARBOL') := v_img('ARBOL') || 'mUyMzEhmV8v25awsgCyGLIx/8ZAOBDgt+iSxF4eOfXZy4MvTI9f/nJ0460araybOyiLJgsniyUL2kefUIMDd1DeeeefScP8X7w19';
    v_img('ARBOL') := v_img('ARBOL') || 'PXbSt9ObYrKossCy2LLwfexydxUB7gI51JTDzlpov0/TZjYSWQVZEVmd2vGzs6ZIGgHunMMXBjNXTtV2j50YHAyyarKCspruuiMh';
    v_img('ARBOL') := v_img('ARBOL') || 'BDhxfR/1H/80O/LNn9xP/EElKyurLCvu9gbiRYATdOTi0MDVM1n9+8kRfX9WVl86we0ZxIUAJ+LopZHhf/3R/4HuVdIV0iFuL6F9';
    v_img('ARBOL') := v_img('ARBOL') || 'BDhmR/863FN7y8FJt0jnuD2GdhDg2Bw+Pzj4zz+4H1x4SRdJR7m9h2gIcAz6PuzPXM6eTNWlFykmHSXdJZ3m9iTCIsDtevv8wMi1';
    v_img('ARBOL') := v_img('ARBOL') || 'Mfdjitak097mq+O2EeC2vPO3kQNwMUa3SNdJB7q9iuAIcHTHP826H0qEJd3o9i0CIsARZS6fcj+LiEY60+1hBEGAozj29xP+H9yi';
    v_img('ARBOL') := v_img('ARBOL') || 'HRPnpEvdfsYbEeDQjl4a5oRz7KRLpWPd3kZrBDicvvHMyL8P7K8Ruks6lh8nhkWAw8l8waFvgqR73T5HCwQ4hL6/9J/8DzvPCZLu';
    v_img('ARBOL') := v_img('ARBOL') || 'lU52ex7NEOAQjn0y6n7mEC/pZLfn0QwBDmHwH1zqnDjpZLfn0QwBDmHkOj8zSpx0stvzaIYAh8ABcAdIJ7s9j2YIcAgEuAMIcCgE';
    v_img('ARBOL') := v_img('ARBOL') || 'OAR2oTuAXehQCHAInMTqAE5ihUKAQ+BrpA7ga6RQCHAIXMiRNC7kCIsAh8OllIniUsqwCHA4/JghOfyYIQICHBo/J0wCPyeMhgBH';
    v_img('ARBOL') := v_img('ARBOL') || 'wQ/6Y8YP+qMiwBFxS50YcUudyAhwdNzULhbc1K4dBLgt3Fa2HdxWtn0EuF3c2D0abuweCwIcA4ZWCYWhVWJEgGPD4GZBMLhZvAhw';
    v_img('ARBOL') := v_img('ARBOL') || 'zBhetBmGF00CAU4EA3x7McB3cghwgo5cHBq4eibbs6epvz8rqy+d4PYM4kKAE9f3Uf/xT7M9tV8tKyurLCvu9gbiRYA75/CFwcyV';
    v_img('ARBOL') := v_img('ARBOL') || 'UyPXD+xvIWTVZAVlNd11R0IIcBccPj9w/PPs0NdjB+AiEFkFWRFZncN8qdsNBLib+sYz71wa7v/ivVqY9fw6QhZVFlgWWxaeHwB2';
    v_img('ARBOL') := v_img('ARBOL') || 'FwFOi77x/iMXh459dnLgy9O13exUXRYycVYWSRZMFk8WUhbVXX50BQFOK8nzhcF3Px7NXM4OfHVm+JuxE9994M9VMmRGMjuZqcxa';
    v_img('ARBOL') := v_img('ARBOL') || 'FkAW4y0Sm1YEWJXx2vHz0UvDxz4ZlcPOzJVTErPBq6eHr42J0W/ft/w/V544533XTC8Vaym9ckqakgal2dpxLLvEqhBgQDECDChG';
    v_img('ARBOL') := v_img('ARBOL') || 'gAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQ';
    v_img('ARBOL') := v_img('ARBOL') || 'jAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4r9H/pspfNAoYoKAAAA';
    v_img('ARBOL') := v_img('ARBOL') || 'AElFTkSuQmCC';
    v_img('AGUA') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAPpElEQVR4Xu3d/W8TRx7H8f5NTYEWUgVKC/9SoVIfELqreqKI/nDQ';
    v_img('AGUA') := v_img('AGUA') || 'ng6KenAlV52oivipDzrpyvEYKBAakvBUQuI8J86THSfxfe2JJ8tOPNldrzf+4rf1ErLHOzM7o/2wD3a8r139fRiAUq+5RQC0IMCA';
    v_img('AGUA') := v_img('AGUA') || 'YgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaA';
    v_img('AGUA') := v_img('AGUA') || 'AcVSCHDZ+3CX97vVn5vML7nlKUq8bglk2VdELbhKSKy1Atw/NLW8shq3VlzJ1i2ZLPuKqAVXCYm1VoCT1Yorm16MLPuKqAVXCYml';
    v_img('AGUA') := v_img('AGUA') || 'GWD3rbhSbMojm15aVpsP/xWTaYB7n06Mzy4WllfW1tbkUHl6rtD3fNJtZ9MG/XU9Ho/MLBSWV6VWaXVkav7Gw5FN25fF5peWV1fX';
    v_img('AGUA') := v_img('AGUA') || 'VlbX8gtFOZh3m3JtWStBX7aKrOqLiTkzZPn3+Vj+2u/Dvz0am8gvlVZWpbo0EqxrK97sz+WmF4qy0NraYqEk3W3afrAw8fRie2UX';
    v_img('AGUA') := v_img('AGUA') || '4KHxObtk8PHHWD7Ujn1Er1vP6PRCqIqE2T63i+WcxeQhnboNBkWpZcuj17KFC4VSYJHKQ3IluQ0V2gzbkoWljTGax/DkvNu+LUk8';
    v_img('AGUA') := v_img('AGUA') || 'vdh2aQbYfdhlHjybMCWyT3g4NHW9b0T+leem8N6T8VBTwfYj1nX1/TFplpE9kWzlskOTf1cCAQi1v1Qsyf7t9uCoDfnd+o1HrGVK';
    v_img('AGUA') := v_img('AGUA') || 'ynH6slVkf3j/6fiN/pzsh21hsVI4IWORowlTIvvhUEUZ44CMtz8n/9rA9z6b8K9S3OlFK8gowBOzi6ZkaGJjVzNU2y7HZhZCTQXb';
    v_img('AGUA') := v_img('AGUA') || 'j1jXNZlfMssE9yRPc7OmsFzrxbb/8Pn6ruz3WvJzU3Ubj1jLlJTj9GWr2GVu9edsod3f9gyMmhKJa6hicLzPRtfHK12HFjMvE08v';
    v_img('AGUA') := v_img('AGUA') || 'WkFGAZadiSn57fGYLZTnpnBpeSXUVLD9iHVdchJolrkzOGoL5bkpLNd6se3fGsiZkhu1wCzUdm6uiLVMSTlOX7aKnMqakmt9G4W2';
    v_img('AGUA') := v_img('AGUA') || 'YrAwVPHOo42Jul0bb6HOJCeeXrSCNAPsvmXZQzI59rOF9nqSvOtpKmJd11qtohwW2kJ5bgrLtV5s++7D7txcEWvZwui1bMm1QHcb';
    v_img('AGUA') := v_img('AGUA') || 'hYGx2MLQy+B4bc7rTXLi6UUryCrAtTMx/1ayaVMR67rsphnc6K87V6HrZ6osb7nNxqplC6PXsiXB7qIU2pcvBzg8UXYx8zLx9KIV';
    v_img('AGUA') := v_img('AGUA') || 'ZBTgLY7TiiVPUxHrumzF4CH0b4/WK5ZrvdjF7CFrFBFrJegrVCV6oX0ZnCh7CF3vPCXx9KIVZBRgez0peKXEXly1V0rs/ilBXdd4';
    v_img('AGUA') := v_img('AGUA') || '7fLM09ysLQx+ZBJazF40ulMLub3A64pYy5SU4/QVqhK90L4Mfij1ZGTGFI7PbH4RK/H0ohVkFGDZXs0ycsDmflZx/+n6ZxWl6heh';
    v_img('AGUA') := v_img('AGUA') || '5SH7SXu1JmJdV+/T9Q9I5PSy7/mkHBYOvJgOnoWGFpN90b0n47JvnJpb36YHh6fdZmPVMiXlOH2FqkQvtC9ljDJSOVmQUa/UptRO';
    v_img('AGUA') := v_img('AGUA') || 'lF3MvEw8vWgFGQVYDE+uf24ZerwI/Mdvt+Zy9UsLsepuajjwCap5zAe+5GAX2/SbDPZzl3qi1LLl0WvZQn87bqF9mV8s2ufm8Xx8';
    v_img('AGUA') := v_img('AGUA') || '44MlW2hLEk8vtl12ARa9zyrf1ytWv68nO9uZ+ULoW4Q9g6NSKP/9yz5zen4jwFHq1vNoZGaxUJJaxdJKbmr+ZuAz1eBisiOanS9U';
    v_img('AGUA') := v_img('AGUA') || 'v31YOfF7Npa/1hduyrVlrQR9bVolSqF9KXtR+Z9ruST71MrXLWVv7KllJJ5ebK8UAox67BVgz8dRKdo0mXi1EeCmkH2geDS8fgFp';
    v_img('AGUA') := v_img('AGUA') || 'oZDFtVwC3IYIcFNM1C7tmsezTP4qwHbnvoVXFQFuivxCUQ6b5RR0UU5xRzc+xGoqAtyGCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIM';
    v_img('AGUA') := v_img('AGUA') || 'KEaAAcUIMKAYAQYUI8CAYo0G2H7/1jzW1sqlldXp+YL9GfFUmMbd5y7/u7Gk2BTQJCkH2D4kySlm2LTpPnf5340lxaaAJkknwMGS';
    v_img('AGUA') := v_img('AGUA') || 'noFR8ztpswtFd/lk3F7qib7kllJsCmiS9AMsbg1UfrZmNfAzFD2DlVSvVO/HN5Ffsj9YZ1uQ3bUce9vM33syLs+lBfnXtGZ7CfXo';
    v_img('AGUA') := v_img('AGUA') || 'WVI8HJqarf5lnxwRFJdXzN0J7bsh/qY8Q3D5+5WO8ouVjhYLpYEX057RuSX+ltFumhJgc9se+zsyN/tzxdqPD5vHUrF0vbbZmZL5';
    v_img('AGUA') := v_img('AGUA') || 'peW1cnl0uvIjprcHR1cCtyCT7dU8cXv0Lzk4vJ6N4CNX7cLlb8o/hBB/vz0vd2Qf5t3gc7fE3zLaUMoBvt43cvfx+Mx8QQrtr9KZ';
    v_img('AGUA') := v_img('AGUA') || 'n4aUlxJs2XGZn560f+ZuWpjKL9n7CeSq992bW1yWUN15NGbv3+f26F9SMibPn+RmJGnSuLkNn+zn7doG+ZvyDyHE3+9I9Scg5T+s';
    v_img('AGUA') := v_img('AGUA') || 'TTsKPndL/C2jDaUTYPchh3j2zpSL1c3udu32CGb/LFEJthD8/WGzmfY+Xb8G9qB2/77g8lGWNGQ1Ho/M5KYWzGqE3rX8TfmHsKl6';
    v_img('AGUA') := v_img('AGUA') || '/S5W7/prr/DZu3ual8Hn9UrqtYw2lHKA5cRsubQqu9PgfWWDv6VuHyu1/YZ5GbzViFnentrZH4INLh9lSdlVur+QbN8N8TflH0KI';
    v_img('AGUA') := v_img('AGUA') || 'v19zLyLbkb0LkXkZfO6W+FtGG0onwG55kL1LYPCxVn+TDW3i9nZk7vL+Jc3F8MLyyvDkvJw92rsiBfuy/E35hxDi79ecAEcMsL2X';
    v_img('AGUA') := v_img('AGUA') || 'YpSW0YayCLC5fVZP4A5jQW4L5sjwQe0g837tdiTu8v4lTVTkcNe8tDfsCvZl+ZvyDyHE36856bXH6r2bHULb4xE5swi+628ZbSiL';
    v_img('AGUA') := v_img('AGUA') || 'AMvZWrl6BUjOIWXT/GMsLy9nape43BbMnT7ml5bvPBqTKnO1g0Z3ef+Sy9XbAsmeSvZjckgfulwU4m/KP4QQf79D1ethc9WLWJWO';
    v_img('AGUA') := v_img('AGUA') || 'ard6Wa9bqtSV9uUQQPJpbwQTpWW0oSwCLHsMe9cy85AjUrsLclu41Z8zW6p5TNV+Y9ld3r/k6HQlde4j2FfETv1DCPH3K+ex9oZj';
    v_img('AGUA') := v_img('AGUA') || '7rsj1Yvh9mEuWdt3/S2jDWUR4KvVm2jab0HkF4r2SLVeC7LzmZ0vrFYX9n+Rw7OknF6OzSxI8CQwskcdGFq/DV+oryhNXfUOIWTL';
    v_img('AGUA') := v_img('AGUA') || 'fmXnObe4XPnV6ELJfLS7WruPtux4c9PrdSXM1/peGu+WLaPdNBpgNMj8T1Gs3X0biIUAZ81c7h58UTmPlfROVG/5Lft2d0lgSwQ4';
    v_img('AGUA') := v_img('AGUA') || 'a+MzlcQGHxLpu4/H3CWBLRHgrMmO9/lYfrFYWq3eiXcqv0R6kRgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIE';
    v_img('AGUA') := v_img('AGUA') || 'GFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHF';
    v_img('AGUA') := v_img('AGUA') || 'CDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAAD';
    v_img('AGUA') := v_img('AGUA') || 'ihFgQDECDChGgAHFCDCgGAEGFCPAgGKvvf7+XwEoRYABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIE';
    v_img('AGUA') := v_img('AGUA') || 'GFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CqHDq548PTu46e2/3Zd3uO/9B54nLXqZ/2nvr5ndNXxLvneqyD3Q8O/iug+0HwXbO8';
    v_img('AGUA') := v_img('AGUA') || 'VJTq0og0JQ1Ks9K4dBHuFC2MALeqQyd3fnL2rU+7O49f6pKInrn63vk7L2WyaaQj6U46la5lBWQ1SHXLIsCtokMSe+Sb3ccudp38';
    v_img('AGUA') := v_img('AGUA') || 'cf/Z6we7e91obZvuXlklWTFZPVnJDvLcMgjwduo4fOrNo+ff/uLyvjNXDly4H45Nq5JVlRWW1ZaVlyG440JmCPA2kFPNPZ9/v+/0';
    v_img('AGUA') := v_img('AGUA') || 'rwcu3HPjoYsMQQYiw6mcPzsjRbMR4Ozs+PjrzhOXK4fHTgxeDTI0GaAM0x07moQAN13HB1/tOXZx/9dX3S3+VSWDlSHLwN3ZQLoI';
    v_img('AGUA') := v_img('AGUA') || 'cBPtPHK268tfDnarOblNWfd9Gb5MgjszSAsBbopdf/rnO3//b3iDblcyFTIh7iyhcQQ4ZbuOnmuro+XoZFpkctwZQyMIcGp2fHRm';
    v_img('AGUA') := v_img('AGUA') || '71f/cTdcBMkUyUS5s4dkCHAKOt4/2Xn80oGW+upFC5OJkumSSXNnEnER4Ea98dGZ/Wf+526m8JNJe4NdccMIcEPe/PO3B75V/2WM';
    v_img('AGUA') := v_img('AGUA') || '7SJTJxPoziqiI8DJ7Tl2sbW+saxRd69Mozu3iIgAJ9R54lJ4W0RSMpnuDCMKApzE7r/8O/wHt2hE9wOZUneesSUCHNuuo+e44Jw6';
    v_img('AGUA') := v_img('AGUA') || 'mVI+JU6AAMfTcfjU/n/cdLc/NE4mlj9OjIsAx9N54rK75SEtMr3unMODAMfQcfjLA9/edTc7pEWmVybZnXnUQ4Bj2P3Zd+42h3TJ';
    v_img('AGUA') := v_img('AGUA') || 'JLszj3oIcAx7/8ZXnZtOJtmdedRDgGPYf/aGu8EhXTLJ7syjHgIcAyfAGZBJdmce9RDgGAhwBghwLAQ4Bg6hM8AhdCwEOAYuYmWA';
    v_img('AGUA') := v_img('AGUA') || 'i1ixEOAY+BgpA3yMFAsBjoEvcjQbX+SIiwDHw1cpm4qvUsZFgOPhjxmahz9mSIAAx8afEzYDf06YDAFOgj/oTxl/0J8UAU6In9RJ';
    v_img('AGUA') := v_img('AGUA') || 'ET+pkxgBTo4ftUsBP2rXGALcEH5WthH8rGzjCHCj+GH3ZPhh91QQ4BRwa5VYuLVKighwari5WRTc3CxdBDhl3F60Hm4v2gwEuCm4';
    v_img('AGUA') := v_img('AGUA') || 'wXcQN/huHgLcRDuPnO368peD3ffdbbotdN+X4cskuDODtBDgpuv44Ks9xy621XG1DFaGLAN3ZwPpIsDZ2fHx150nLu8/e93d4l8N';
    v_img('AGUA') := v_img('AGUA') || 'MjQZoAzTHTuahABvgx0fnt7z+ff7Tv964IL6L4HIEGQgMhwZlDtSNBsB3k4dh0+9efT8219c3nfmyoELak6VZVVlhWW1ZeX5A8Dt';
    v_img('AGUA') := v_img('AGUA') || 'RYBbRcehkzuPfLP72MWukz9WDrNb6msh3b2ySrJisnqykrKq7vpjWxDgViV5/uTsW592dx6/1HXq53fOXH3v/J1wrppDOpLupFPp';
    v_img('AGUA') := v_img('AGUA') || 'WlZAVuN1EtuqCLAqh07Kqeauo+d2f/bdnuM/dJ643HXqp70S79NXxLvneqzwnyt3Pwi+a5aXilJdGpGmpEFptnIeS1ZVIcCAYgQY';
    v_img('AGUA') := v_img('AGUA') || 'UIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUI';
    v_img('AGUA') := v_img('AGUA') || 'MKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFPs/rIxISrsN7swA';
    v_img('AGUA') := v_img('AGUA') || 'AAAASUVORK5CYII';
    v_img('OTRO') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAANkElEQVR4Xu3d/XPTRh7Hcf7OKx0mA4GDEO5ID0ighKfAUdrA0F9K';
    v_img('OTRO') := v_img('OTRO') || '7+bgmLl2aO8fCVCeruUICSkJD4nz/ECc2HES92tvvBFa25FkWdaXvD2vYeK1dqXd8YeVZVnaM/BiHIBSe9wiAFoQYEAxAgwoRoAB';
    v_img('OTRO') := v_img('OTRO') || 'xQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYjEEuFj3';
    v_img('OTRO') := v_img('OTRO') || '4S5f36OhzOzSqlseo8jbFkGS6woohZuEyNIV4KF3c2vrG2FrhRVt26JJcl0BpXCTEFm6AhytVljJrMVIcl0BpXCTEFmcAXZfCivG';
    v_img('OTRO') := v_img('OTRO') || 'pupIZi2ptcu7/4lJNMDPR2emF1dya+ubm5uyqzz/ITf4dtZtp2qD9evW8fvEQja3tiG1ChsTc8sPX05UbV8WW15d29jYXN/YXMrm';
    v_img('OTRO') := v_img('OTRO') || 'ZWfebcq1Y60I67JVZFPfz3wwXZZ/304t3X8x/mxkamZptbC+IdWlEW9dW/GXoUxmPpuXhTY3V3IFWV3V9r2FkYcXrZVcgN9Nf7BL';
    v_img('OTRO') := v_img('OTRO') || 'eh9vppZ87dhH8Lq1TM5nfVUkzPZvu1jGWUweslK3Qa8gtWx58Fq2MJsreBYpPSRXkltfoc2wLcmubvfRPMZnl932bUnk4UXLxRlg';
    v_img('OTRO') := v_img('OTRO') || '92GX+f/YjCmROeHlu7kHgxPyr/xtCn99Pe1rytt+wLquwTezZhmZieRdLhOa/LvuCYCv/dV8Qea3J68mbcj/V7vxgLVMSTHMumwV';
    v_img('OTRO') := v_img('OTRO') || 'mQ9/G51+OJSRedgW5kuFM9IX2ZswJTIP+ypKH4elv0MZ+dcG/vnYTP1NCju8SIOEAjyzuGJK3s1sTzXvKu/LqYWsrylv+wHrumaX';
    v_img('OTRO') := v_img('OTRO') || 'Vs0y3plkNLNoCouVtdj2X77dmspeVJKfmavZeMBapqQYZl22il3m0VDGFtr59vHwpCmRuPoqevs7NrnVX1m1bzHzNPLwIg0SCrBM';
    v_img('OTRO') := v_img('OTRO') || 'Jqbk2e9TtlD+NoWra+u+prztB6zrkg+BZpmnryZtofxtCouVtdj2Hw1nTMnDSmCylcnNFbCWKSmGWZetIh9lTcn9we1CW9Fb6Kv4';
    v_img('OTRO') := v_img('OTRO') || 'dGR7oJ5U+purMciRhxdpEGeA3Zcsu0sm+3620B5PklfrNBWwrmuzUlF2C22h/G0Ki5W12Pbdh53cXAFr2cLgtWzJfc/qtgs9fbGF';
    v_img('OTRO') := v_img('OTRO') || 'vqfe/tqc1xrkyMOLNEgqwJVPYvXfJVWbCljXZd+a3jf9A+codO1MFeUlt9lQtWxh8Fq2xLu6IIX26ccB9g+UXcw8jTy8SIOEArzD';
    v_img('OTRO') := v_img('OTRO') || 'flq+UKepgHVdtqJ3F/rZyFbFYmUtdjG7yxpEwFoR1uWrErzQPvUOlN2FrvU5JfLwIg0SCrA9nuQ9UmIPrtojJXZ+ilDXNV05PDOa';
    v_img('OTRO') := v_img('OTRO') || 'WbSF3q9MfIvZg0ZPKyG3B3hdAWuZkmKYdfmqBC+0T71fSr2eWDCF0wvVD2JFHl6kQUIBlverWUZ22NzvKn4b3fquolA+EVoeMk/a';
    v_img('OTRO') := v_img('OTRO') || 'ozUB67qej259QSIfLwffzspu4fD7ee+nUN9iMhf9+npa5sa5D1vv6Vfj826zoWqZkmKYdfmqBC+0T6WP0lP5sCC9Xq8MqR0ou5h5';
    v_img('OTRO') := v_img('OTRO') || 'Gnl4kQYJBViMz259b+l7vPf8x2/fzcXySQuh6lY17vkG1TyWPSc52MWqnslgv3epJUgtWx68li2s345baJ8ureTt3+bxdnr7iyVb';
    v_img('OTRO') := v_img('OTRO') || 'aEsiDy9aLrkAi+djpfP18uXz9WSyXVjO+c4ifPxqUgrlv3+ZM+eXtwMcpG4tIxMLK7mC1MoX1jNzy794vlP1LiYT0eJyrnz2YemD';
    v_img('OTRO') := v_img('OTRO') || '39jU0v1Bf1OuHWtFWFfVKkEK7VOZReV/rrWCzKml0y1lNq5Ty4g8vGitGAKMWuwR4DpfR8WoajLxaSPATSFzoBgZ3zqAlM0lcSyX';
    v_img('OTRO') := v_img('OTRO') || 'AO9CBLgpZiqHds1jLJFfBdjVuS/hU0WAm2Ipm5fdZvkIuiIfcSe3v8RqKgK8CxFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOK';
    v_img('OTRO') := v_img('OTRO') || 'EWBAMQIMKJZogOtcRwZABPEE+P5g6XYhH1ZKJwCvl2/5MTq5+MBzkbSB8q/Gk/lVHbB7xBBgmVfdS0DIYyVXeOK5mpwpdKsDiKzR';
    v_img('OTRO') := v_img('OTRO') || 'AN9/MW7Sm82tmetOPRzKvHw7t5Iv3ddHpmJ7rQkCDMSu0QC/ej9v0uvbYZYkm+uVjoyXbo1n0uvNsPn7+dhMYX1jMZs3hU9HpuY+';
    v_img('OTRO') := v_img('OTRO') || 'rJr98LmlVe8EDsDVaIDnl3NFzw17vF6Nl7K9UL60Va0AyxS9WSxOzpeuXfp4eHKtcglF81grbNhrUwJwNRpgE7mqMTN338oXPrqe';
    v_img('OTRO') := v_img('OTRO') || 'uH3VPJVp1t5GIFO+3Z5EWiZeYS4fKYVuywCMRgNsrh9c9QKO5q48mx/f0cO+ap56Lzu8Wv7YbO+CaW57yc21gDoaDbCZgat+wSvT';
    v_img('OTRO') := v_img('OTRO') || 'cnGnGdhb0VxM3N6hx9yex+YfgKvRAC/W/gw8XD6+ZT4DD9QIsHd5czNBX4D56hioo9EAj5RvvbOSK3jvbTdQjp/ZJTZHoQecxLoB';
    v_img('OTRO') := v_img('OTRO') || 'rr4Lzc21gNoaDbB80DVHm0rfA7+ZffBywtySRyJdKix9D7wVbJPYR5V9ZjfAHMQCwmo0wAPlG1hmy3H1PVbyBe99Pc2Ny+Rf89Qs';
    v_img('OTRO') := v_img('OTRO') || '423n8fCkvbmZecgH7KrHtwEYMQR4oHzX7NHMosyZ9lzoMedc6NeZBXlprVAzwAPeEznWN2Y5kQPYSTwBBtASBBhQjAADihFgQDEC';
    v_img('OTRO') := v_img('OTRO') || 'DChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBi';
    v_img('OTRO') := v_img('OTRO') || 'BBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoAB';
    v_img('OTRO') := v_img('OTRO') || 'xQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcX2dB/4EwClCDCgGAEGFCPA';
    v_img('OTRO') := v_img('OTRO') || 'gGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBFiTnvbPeg/v6zu2/1rX';
    v_img('OTRO') := v_img('OTRO') || 'oRunOm72dN4613Wrt+v2pVPih6/OWD/3n/vv9fOWPPW+apaXilJdGpGmpEFpVhqXVbjrRWoR4JSSIF3oaLt6/OCN7o5bvcfvXO7+';
    v_img('OTRO') := v_img('OTRO') || '8dqX3kw2j6xIVicrlVXLBshmkOrUIsBpISG5eLSt/8SR784ev3ul2zeFtpZsjGySbJhsnmwkeU4PAtxKp9v39h078G1P552+kz/1';
    v_img('OTRO') := v_img('OTRO') || '97rJSSfZVNlg2WzZeOmC2y8khgC3gHzUvH7yyO1LmkJbi3RBOiLdkU65PUWzEeDknO9ou9nTKfuibgw+DdI16aB00+07moQAN92Z';
    v_img('OTRO') := v_img('OTRO') || 'g5/3nzj878un3Hf8p0o6K12WjrujgXgR4Ca6eLTt+96uVB2OSpJ0XLovg+CODOJCgJviyl/a/3XxpPue3p1kKGRA3FFC4whwzPo6';
    v_img('OTRO') := v_img('OTRO') || '9++qveXgZFhkcNwRQyMIcGzOHdn3jwtfuG9ceMkQyUC5o4doCHA8bnR37NrPumHJQMlwuWOICAhwo2Q+udPHPnNoMmhMxY0jwA35';
    v_img('OTRO') := v_img('OTRO') || '+1/b732j/mSMVpGhkwF0RxXBEeDo+k8c/vk6u80NkQGUYXTHFgER4Ihudh91346IRgbTHWEEQYCj+PqLP3PIKkYymDKk7jhjRwQ4';
    v_img('OTRO') := v_img('OTRO') || 'tL5j+0lv7GRIZWDd0UZ9BDic0+17/3P1tPv+Q+NkYPlxYlgEOJybPZ3uOw9xkeF1xxx1EOAQZH64981Z922HuMjwMgmHQoBDuNZ1';
    v_img('OTRO') := v_img('OTRO') || 'yH3PIV4yyO7IoxYCHMI/z//NfcMhXjLI7sijFgIcwt0rPe4bDvGSQXZHHrUQ4BDufc1Zk00ng+yOPGohwCEQ4AQQ4FAIcAjsQieA';
    v_img('OTRO') := v_img('OTRO') || 'XehQCHAIHMRKAAexQiHAIfA1UgL4GikUAhwCJ3I0GydyhEWAw+FUyqbiVMqwCHA4/JihefgxQwQEODR+TtgM/JwwGgIcBT/ojxc/';
    v_img('OTRO') := v_img('OTRO') || '6I+MAEfEJXVixCV1IiPA0XFRu8ZxUbsGEeCGcFnZRnBZ2cYR4EZxYfdouLB7LAhwPLi1SnDcWiVGBDg23NwsCG5uFi8CHDNuL1oL';
    v_img('OTRO') := v_img('OTRO') || 'txdtBgLcFNzg24sbfDcPAW6ii0fbvu/t2rWfjaXj0n0ZBHdkEBcC3HRnDn7ef+Lwrtqvls5Kl6Xj7mggXgQ4Oec72m72dN690u2+';
    v_img('OTRO') := v_img('OTRO') || '4z8N0jXpoHTT7TuahAC3QO/hfddPHrl96eRP/epPApEuSEekO9Ipt6doNgLcSqfb9/YdO/BtT+edPk1hlk2VDZbNlo3nB4CtRYDT';
    v_img('OTRO') := v_img('OTRO') || 'oqf9s4tH2/pPHPnu7HHZF03VoS/ZGNkk2TDZPNlI2VR3+9ESBDilJCQXOtquHj94o7vjVu/xO5e7f7z2pRutZpAVyepkpbJq2QDZ';
    v_img('OTRO') := v_img('OTRO') || 'DBKbWgRYEwmSfNTsO7b/WtehG6c6bvZ03jrXdau36/alU+KHr85YvglcnnpfNctLRakujUhT0qA0K42TVV0IMKAYAQYUI8CAYgQY';
    v_img('OTRO') := v_img('OTRO') || 'UIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUI';
    v_img('OTRO') := v_img('OTRO') || 'MKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHF/gCYvaTh4fvm8wAAAABJRU5E';
    v_img('OTRO') := v_img('OTRO') || 'rkJggg==';
    v_img('TRABAJO') := 'iVBORw0KGgoAAAANSUhEUgAAAUAAAADwCAIAAAD+Tyo8AAAPrElEQVR4Xu3d628U1xnH8fxhtbiExlSQOhd4E4iQRRIKKS+gFeGS';
    v_img('TRABAJO') := v_img('TRABAJO') || 'QoJQG1GRiLwJaVVopCZK6D8CSSCkgQQMBAjErO/22muv7b302T2e48Mc73pmPDu7z/q7+gjNnp1zZs7R/JjLrmeeu/LTIAClnvOL';
    v_img('TRABAJO') := v_img('TRABAJO') || 'AGhBgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBi';
    v_img('TRABAJO') := v_img('TRABAJO') || 'BBhQjAADiqUQ4GrTlz9/c9cGcmP5Ob88RYnXLYEslxVRB64SEuusAA88GV8olePWiivZuiWT5bIi6sBVQmKdFeBkteLKZilGlsuK';
    v_img('TRABAJO') := v_img('TRABAJO') || 'qANXCYmlGWD/o7hSbKqJbJbSsdZ597tMpgG+9XB0ZGq2uFCqVCpyqDwxXbz9eMxvZ8UGm9dt4uenk4XiQllqLZafjs98c+fpiu3L';
    v_img('TRABAJO') := v_img('TRABAJO') || 'bDNzC+VypVSu5AvzcjDvN+VbtVaCZdkqsqq/jk6bLsu/j4fzV38a/P7+8Gh+brFUlurSiFvXVvx2IJebKMzLTJXKbHFRFrdi+25h';
    v_img('TRABAJO') := v_img('TRABAJO') || '4uFFe2UX4Ccj03ZO9/XLcD7Ujn1Fr9vI0EQhVEXCbKftbDlvNnnJQv0GXVFq2fLotWxhobjozFJ7Sa4kt6FCm2FbUphb7qN5DY7N';
    v_img('TRABAJO') := v_img('TRABAJO') || '+O3bksTDi7ZLM8D+y87z46NRUyL7hDtPxr++/VT+lWlT+MODkVBTbvsR6/pu/zJm5pE9kWzlskOTf0tOAELtz80vyv7tu3tDNuT/';
    v_img('TRABAJO') := v_img('TRABAJO') || 'a9x4xFqmpBpnWbaK7A9vPhz5ZiAn+2FbOF8rHJW+yNGEKZH9cKii9PGu9HcgJ//awN96NNp8leIOLzpBRgEenZo1JU9Gl3c1T4Lt';
    v_img('TRABAJO') := v_img('TRABAJO') || 'cniyEGrKbT9iXd9Yfs7M4+5JHuamTGE1WIpt/87jpV3ZT0Hyc+MNG49Yy5RU4yzLVrHzXBvI2UK7v71+d8iUSFxDFd3+Phpa6q8s';
    v_img('TRABAJO') := v_img('TRABAJO') || 'OjSbeZt4eNEJMgqw7ExMyfc/D9tCmTaFcwulUFNu+xHr+uQk0Mxz496QLZRpU1gNlmLbv3Y3Z0q+CQJTCHZuvoi1TEk1zrJsFTmV';
    v_img('TRABAJO') := v_img('TRABAJO') || 'NSVXby8X2opuYajijfvLA/Vd0N9ig0FOPLzoBGkG2P/IsodkcuxnC+31JPm0SVMR6/oqQUU5LLSFMm0Kq8FSbPv+y+7cfBFr2cLo';
    v_img('TRABAJO') := v_img('TRABAJO') || 'tWzJVWdxy4VOX2xh6K3bX5vzRoOceHjRCbIKcHAm1nwrWbGpiHV9dtN0N/qvvavQjTNVlY/8ZmPVsoXRa9kSd3FRCu3bZwMcHig7';
    v_img('TRABAJO') := v_img('TRABAJO') || 'm3mbeHjRCTIK8CrHafOLTZqKWNdnK7qH0N/fX6pYDZZiZ7OHrFFErJVgWaEq0QvtW3eg7CF0o/OUxMOLTpBRgO31JPdKib24aq+U';
    v_img('TRABAJO') := v_img('TRABAJO') || '2P1Tgrq+keDyzMPclC10vzIJzWYvGt0IQm4v8Poi1jIl1TjLClWJXmjful9KPXg6aQpHJle+iJV4eNEJMgqwbK9mHjlg87+ruPlw';
    v_img('TRABAJO') := v_img('TRABAJO') || '6buKxfoPoeUl+0l7tSZiXd+th0tfkMjp5e3HY3JYePfXCfcsNDSb7It+eDAi+8bx6aVt+t7ghN9srFqmpBpnWaEq0QvtW+mj9FRO';
    v_img('TRABAJO') := v_img('TRABAJO') || 'FqTXpWBI7UDZ2czbxMOLTpBRgMXg2NL3lqHXr85//HZrrtZ/tBCr7ooGnW9QzWvG+ZGDnW3FXzLY710aiVLLlkevZQubt+MX2rf5';
    v_img('TRABAJO') := v_img('TRABAJO') || '2Xk7bV6PR5a/WLKFtiTx8KLtsguwuPWo9nu9+frv9WRnOzlTDP2K8Pq9ISmU//5lnzkxsxzgKHUbuf90cra4KLXmF0u58Zlvne9U';
    v_img('TRABAJO') := v_img('TRABAJO') || '3dlkRzQ1U6z/+rB24vdoOH/1drgp36q1EixrxSpRCu1b2YvK/1wLi7JPrf3cUvbGTWoZiYcX7ZVCgNGIvQLc5OuoFK2YTHQ3AtwS';
    v_img('TRABAJO') := v_img('TRABAJO') || 'sg8U9weXLiAVillcyyXA6xABbonR4NKueT3K5K8C7OL8j9CtCHBL5Avzctgsp6Czcoo7tPwlVksR4HWIAAOKEWBAMQIMKEaAAcUI';
    v_img('TRABAJO') := v_img('TRABAJO') || 'MKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwottYA29/frvjy54+iXXVT5K5GK1apFW1CIwLcEu5qtGKVWtEmNFprgF1pbVVptdNGre5C';
    v_img('TRABAJO') := v_img('TRABAJO') || 'q9uHFlkE2JTfejS6WCpPFeZN4Z0n41P1v7mrVGrP+zHPDXTnv3Y3ly/My+f52fnQE3pWrWvnvHF/eHx6rlR/DuB4fu475/6yISuu';
    v_img('TRABAJO') := v_img('TRABAJO') || '5PV7Q2P5peqj+Tl7nz0j4mrYaTPhv1ZtTcgIyKflckX+ldVwK16J0010mewCPDO3UKlWhyZqtym9NzhhCt1Xrv6RnV+2VPuRbJd2';
    v_img('TRABAJO') := v_img('TRABAJO') || 'o4xS10xfvzu0ENyT0bwWFsuhEDZZyW8HcvPBPZPNa25+8esgVNFXw04vz/fsa9XWpO8l55lsdmTMp7G6iS6TXYBlz2CfGCBJkJIH';
    v_img('TRABAJO') := v_img('TRABAJO') || 'uUnJgxSaB+TJrs+dv1BcvFF/fp+5j6R99leUumY6V39+n1SXRpx2lh+06TIV3ZU0d7ScmClKQiQP5o6Z9q/zo6+GO23J/w7Ts7X1';
    v_img('TRABAJO') := v_img('TRABAJO') || 'MXdOb96a6YjML72QMbEPNHQ/jdhNdJnsAuzfYVgOC39+OinJnK1vvraumf4xeBzmrfrWHHpEQPO6Ztqkwj5W06Si0dO6TEV3JU3L';
    v_img('TRABAJO') := v_img('TRABAJO') || 'ds9vngYoKXJrRVkNd9qQ/w7Ms38liu6uslFrSx15GHQkeKDhM59G6ya6THYBdh8mUju/9e5dXH12i7dngOY5PZXgIT1R6pppc3fy';
    v_img('TRABAJO') := v_img('TRABAJO') || 'Ru2EmIruSrq3gLevUrBXjL4a7vSV+vGwiZxUt+vWvLVQR+ydcVf8tHk30WWyC7BbYh7nUVwoDY7NyOmffV6RO7892zRbZDm4M2uU';
    v_img('TRABAJO') := v_img('TRABAJO') || 'umbaPJ0wtGU3usOrW9GtHnpVgnmir4Y7LbOZh55OTBfdR5A1b808f8x2xD6fzbyN1U10mfYE2FySkYNS89Y+Ssud3155NkeMs8Gd';
    v_img('TRABAJO') := v_img('TRABAJO') || 'WaPUNdMrH1s2eFqXW9EwT/263uCKbvTVsNPSI/PsmNGp2dD935u3Zo6o7TnFzeD5LOZtrG6iy7QnwOaqqexqZC8km3XoqoyZzte/';
    v_img('TRABAJO') := v_img('TRABAJO') || 'L6lfs6ltoLJril7XTMe6uuNWDKoXqvWLWFJXjlp/Gc7L28ngeRHRV8NOm5QOBw8ZczVvzTz6RNbfXNWbDg62zaexuoku054AD03U';
    v_img('TRABAJO') := v_img('TRABAJO') || 'suG/3PnHnVsry/ZtL/ZEqWumZYdmn5ZmXm47IW7FRtXlYNVeSYq+GnZ6eaZnX6u2dm0g535RZEem0Xo26Sa6THsCLOdpw5MF2exK';
    v_img('TRABAJO') := v_img('TRABAJO') || 'pbLsT+4+WXpAnju/bLW1ny5Uaj9dkHPCWHXtzMu/cCiVx5r+wiFU0Va3P+SQIwJ7EHslzmrYaTPhv1Zt7Ur9oHpqpliur0azH3Ks';
    v_img('TRABAJO') := v_img('TRABAJO') || '1k10mTQD3HZyYhnasoHu1j0BlrPHmw9GqlyAxXrSPQG2jwK2v2QGul73BHhkclZOEadna5dq/U+BrtQ9AQbWIQIMKEaAAcUIMKAY';
    v_img('TRABAJO') := v_img('TRABAJO') || 'AQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBA';
    v_img('TRABAJO') := v_img('TRABAJO') || 'MQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQjwIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPA';
    v_img('TRABAJO') := v_img('TRABAJO') || 'gGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwo9txvjr4GQCkCDChGgAHFCDCgGAEGFCPAgGIEGFCM';
    v_img('TRABAJO') := v_img('TRABAJO') || 'AAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBVuXYrg0n92w+s3fL2X29H7299fzB7RcOb7tw';
    v_img('TRABAJO') := v_img('TRABAJO') || 'uO/iO+KVz09YOy+f2vnf95ZdPuV+auaXilJdGpGmpEFpVhqXRYQXig5GgDtUz7FdG9/v3/LBW5Ku7RcO9V06+uoX7z6TyZaRBcni';
    v_img('TRABAJO') := v_img('TRABAJO') || 'ZKG1YH/wlqxGD6nuVAS4U0hINp3uf+HcgW2fHHr5s6M7QrvQtpKVkVWSFZPVk5Ukz52DALfV8d2bz7zxu48P9l06svOrk35yOtRX';
    v_img('TRABAJO') := v_img('TRABAJO') || 'J2WFZbVl5aUL4U4hQwS4DeRUs/fDA30Xj+xQFNoGpAvSEelO7fzZ6ylajQBnZ+N7/VvPH5RjUT8G3UG6Jh2Ubvp9R4sQ4JbrOfF6';
    v_img('TRABAJO') := v_img('TRABAJO') || '77n9L/37HX+L71bSWemydNwfDaSLALfQptP92z893FGXo7IkHZfuyyD4I4O0EOCWeP6vb/7+X0f8bXp9kqGQAfFHCWtHgFO2+cze';
    v_img('TRABAJO') := v_img('TRABAJO') || 'dXW0HJ0MiwyOP2JYCwKcmo2n9rz4jz/5Gy5cMkQyUP7oIRkCnIKeo6/1fvT2uj3XjUsGSoarxxtGJECA12rDqT19lzhmjk0GbQO7';
    v_img('TRABAJO') := v_img('TRABAJO') || '4jUjwGvy/N/e3PGl+h9jtIsMnQygP6qIjgAn13tuf/iPfhCXHE6f2++PLSIiwAltPf/H8LaIpGQw/RFGFAQ4id/+/Q/se9N0+ZQM';
    v_img('TRABAJO') := v_img('TRABAJO') || 'qT/OWBUBjm3zmb1ccE6dDCnfEidAgGM6vvvl/xz3tz+snQwsf5wYFwGOZ+v5g/6Wh7TI8PpjjiYIcAw9x3fv+PIv/maHtMjw9rAT';
    v_img('TRABAJO') := v_img('TRABAJO') || 'joMAx7Dl7D5/m0O6ZJD9kUcjBDiGF//5Z3+DQ7pkkP2RRyMEOIaXPjvmb3BIlwyyP/JohADHwK8mMyCD7I88GiHAMRDgDBDgWAhw';
    v_img('TRABAJO') := v_img('TRABAJO') || 'DBxCZ4BD6FgIcAxcxMoAF7FiIcAx8DVSBvgaKRYCHAM/5Gg1fsgRFwGOh59SthQ/pYyLAMfEHzO0DH/MkAABjo0/J2wF/pwwGQKc';
    v_img('TRABAJO') := v_img('TRABAJO') || 'BH/QnzL+oD8pApwQt9RJEbfUSYwAJ8dN7VLATe3WhgCvCbeVXQtuK7t2BHituLF7MtzYPRUEOAU8WiUWHq2SIgKcGh5uFgUPN0sX';
    v_img('TRABAJO') := v_img('TRABAJO') || 'AU4ZjxdthMeLtgIBbgke8O3iAd+tQ4BbaNPp/u2fHl6358bScem+DII/MkgLAW65nhOv957bv66Oq6Wz0mXpuD8aSBcBzs7G9/q3';
    v_img('TRABAJO') := v_img('TRABAJO') || 'nj/48mdH/S2+O0jXpIPSTb/vaBEC3AYbTu7p/fBA38UjO75S/yMQ6YJ0RLojnfJ7ilYjwG11fPfmM2/87uODfZeO7FQUZgntpSOy';
    v_img('TRABAJO') := v_img('TRABAJO') || '2rLy/AFgexHgTtFzbNem0/0vnDuw7ZNDcizaUZe+ZGVklWTFZPVkJWVV/fVHWxDgDiUh2fh+/5YP3ur96O3tFw71XTr66hfv+tFq';
    v_img('TRABAJO') := v_img('TRABAJO') || 'BVmQLE4WKouWFZDVILEdiwCrcmyXnGpuPrN3y9l9kq6t5w9uv3B424XDfRffEa98fsIK/5nU5VPup2Z+qSjVpZFaUM/uk2Zr57Fk';
    v_img('TRABAJO') := v_img('TRABAJO') || 'VRUCDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYEAxAgwoRoABxQgwoBgBBhQj';
    v_img('TRABAJO') := v_img('TRABAJO') || 'wIBiBBhQjAADihFgQDECDChGgAHFCDCgGAEGFCPAgGIEGFCMAAOKEWBAMQIMKEaAAcUIMKAYAQYUI8CAYgQYUIwAA4oRYECx/wO6';
    v_img('TRABAJO') := v_img('TRABAJO') || 'Kuk/rmFtIwAAAABJRU5ErkJggg==';

    -- ---- Comuna: ubicada en Villa General Belgrano (Calamuchita, Córdoba). Límite = rectángulo que cubre el casco urbano.
    INSERT INTO comuna (nombre, provincia, slug, activa, color, departamento, telefono, whatsapp,
                        ultimo_numero_reclamo, limite, limite_cargado_en, creada_en, actualizada_en)
    VALUES ('Villa Demo', 'CORDOBA', 'villa-demo-cordoba', 1, 'VERDE_AZULADO', 'Calamuchita', '543546555010', '5493546555010',
            16,
            '{"type":"Polygon","coordinates":[[[-64.5690,-31.9720],[-64.5500,-31.9720],[-64.5500,-31.9900],[-64.5690,-31.9900],[-64.5690,-31.9720]]]}',
            (v_ahora - NUMTODSINTERVAL(ROUND((44) * 1440), 'MINUTE')), (v_ahora - NUMTODSINTERVAL(ROUND((45) * 1440), 'MINUTE')), (v_ahora - NUMTODSINTERVAL(ROUND((44) * 1440), 'MINUTE')))
    RETURNING id INTO v_comuna;

    -- ---- Usuarios: uno por rol de comuna (más un segundo agente y cuatro vecinos). Todos activos, con clave ya elegida.
    v_admin := nuevo_usuario('marta.gimenez@villademo.test',  'Marta Giménez',  'ADMIN_COMUNA');
    v_adm   := nuevo_usuario('julian.ortega@villademo.test',  'Julián Ortega',  'ADMINISTRATIVO');
    v_ag1   := nuevo_usuario('marcos.pereyra@villademo.test', 'Marcos Pereyra', 'AGENTE');
    v_ag2   := nuevo_usuario('silvia.luna@villademo.test',    'Silvia Luna',    'AGENTE');
    v_vec1  := nuevo_usuario('lucia.romero@villademo.test',   'Lucía Romero',   'VECINO');
    v_vec2  := nuevo_usuario('diego.acosta@villademo.test',   'Diego Acosta',   'VECINO');
    v_vec3  := nuevo_usuario('carolina.vega@villademo.test',  'Carolina Vega',  'VECINO');
    v_vec4  := nuevo_usuario('facundo.molina@villademo.test', 'Facundo Molina', 'VECINO');

    -- ---- Reclamos (del más viejo al más nuevo; el número es el de seguimiento de la comuna).

    -- 1. Árbol, RESUELTO, agente Marcos. Sin sugerencia de la IA (es de antes de que se usara).
    nuevo_reclamo(1, 28.4, 'ARBOL', v_vec1, 'Se cayó una rama grande sobre la vereda y no se puede pasar con el cochecito. Está apoyada en los cables.',
                  -31.976530, -64.557333, 'Selva Negra, Villa General Belgrano');
    foto(1, 1, 'VECINO', 'ARBOL');
    cambio(1, 'ASIGNADO', 28.1, v_adm, NULL, v_ag1);
    cambio(1, 'EN_REPARACION', 27.2, v_ag1);
    cambio(1, 'RESUELTO', 25.3, v_ag1, 'Se cortó y retiró la rama con motosierra y se limpió la vereda.', NULL,
           'Se cortó y retiró la rama con motosierra y se limpió la vereda.');
    foto(1, 1, 'TRABAJO', 'TRABAJO');

    -- 2. Luz apagada, RESUELTO, agente Silvia. IA: Alta, aceptada.
    nuevo_reclamo(2, 26.2, 'LUZ', v_vec2, 'El farol de la esquina está apagado hace una semana y de noche no se ve nada.',
                  -31.975458, -64.558808, 'Avenida San Martín, Villa General Belgrano');
    foto(2, 1, 'VECINO', 'LUZ');
    ia(2, 26.2, 'LUZ', 'ALTA', 'La foto muestra un poste de alumbrado público sin luz sobre una avenida; afecta la visibilidad nocturna de peatones y autos.', 1180, 84);
    decidir(2, 26.0, v_adm, 'ACEPTADA');
    cambio(2, 'ASIGNADO', 26.0, v_adm, NULL, v_ag2);
    cambio(2, 'EN_REPARACION', 25.0, v_ag2);
    cambio(2, 'RESUELTO', 23.9, v_ag2, 'Se cambió la lámpara y se revisó el encendido automático.', NULL,
           'Se cambió la lámpara y se revisó el encendido automático.');

    -- 3. Basura, DESCARTADO: no es de la comuna. IA: Baja.
    nuevo_reclamo(3, 24.6, 'BASURA', v_vec3, 'Hay bolsas y restos de poda tirados al costado del camino de salida del pueblo.',
                  -31.986960, -64.555728, 'Cerro Blanco, Villa General Belgrano');
    foto(3, 1, 'VECINO', 'BASURA');
    ia(3, 24.6, 'BASURA', 'BAJA', 'Se ven bolsas de residuos y restos vegetales al costado de un camino de tierra, sin riesgo inmediato para la circulación.', 1150, 79);
    descartar(3, 23.5, v_adm, 'NO_ES_DE_LA_COMUNA', 'El camino es provincial: se le avisó a Vialidad.', NULL,
              'No es de la comuna: El camino es provincial: se le avisó a Vialidad.');

    -- 4. Bache, RESUELTO, agente Marcos. IA: Alta, aceptada.
    nuevo_reclamo(4, 21.3, 'BACHE', v_vec4, 'Pozo profundo en medio de la calle, ya se rompió una cubierta.',
                  -31.977482, -64.559994, 'Los Manantiales, Villa General Belgrano');
    foto(4, 1, 'VECINO', 'BACHE');
    ia(4, 21.3, 'BACHE', 'ALTA', 'Pozo profundo en la calzada, a la vista de toda la cuadra: riesgo de rotura de vehículos y de accidentes con motos.', 1210, 88);
    decidir(4, 21.1, v_adm, 'ACEPTADA');
    cambio(4, 'ASIGNADO', 21.1, v_adm, NULL, v_ag1);
    cambio(4, 'EN_REPARACION', 20.2, v_ag1);
    cambio(4, 'RESUELTO', 18.8, v_ag1, 'Se rellenó y compactó el bache con mezcla asfáltica en frío.', NULL,
           'Se rellenó y compactó el bache con mezcla asfáltica en frío.');
    foto(4, 1, 'TRABAJO', 'TRABAJO');

    -- 5. Pérdida de agua, RESUELTO, agente Silvia. IA: Alta, aceptada.
    nuevo_reclamo(5, 19.1, 'AGUA', v_vec1, 'Sale agua de la vereda hace días y corre por toda la cuadra.',
                  -31.983355, -64.561949, 'Bolivia, Villa General Belgrano');
    foto(5, 1, 'VECINO', 'AGUA');
    ia(5, 19.1, 'AGUA', 'ALTA', 'Hay agua brotando de la vereda y escurriendo por la calle: pérdida continua que desperdicia agua y puede dañar el pavimento.', 1195, 86);
    decidir(5, 18.9, v_adm, 'ACEPTADA');
    cambio(5, 'ASIGNADO', 18.9, v_adm, NULL, v_ag2);
    cambio(5, 'EN_REPARACION', 18.0, v_ag2);
    cambio(5, 'RESUELTO', 16.6, v_ag2, 'Se reparó el caño roto de la conexión y se repuso la vereda.', NULL,
           'Se reparó el caño roto de la conexión y se repuso la vereda.');
    foto(5, 1, 'TRABAJO', 'TRABAJO');

    -- 6. Basura, EN_REPARACION, agente Marcos. IA: Media. Es el original del duplicado n.º 8.
    nuevo_reclamo(6, 17.2, 'BASURA', v_vec2, 'Dejaron escombros y bolsas de una obra en la esquina. Ya llevan varios días.',
                  -31.979107, -64.557785, 'Las Malvinas, Villa General Belgrano');
    foto(6, 1, 'VECINO', 'BASURA');
    foto(6, 2, 'VECINO', 'BASURA');
    ia(6, 17.2, 'BASURA', 'MEDIA', 'Escombros y bolsas apilados en una esquina: ocupan parte de la calle pero no hay riesgo inmediato.', 1230, 81);
    cambio(6, 'ASIGNADO', 16.8, v_adm, NULL, v_ag1);
    cambio(6, 'EN_REPARACION', 15.5, v_ag1);

    -- 7. Árbol, DESCARTADO: no se puede atender. IA: Baja.
    nuevo_reclamo(7, 15.4, 'ARBOL', v_vec3, 'Un árbol de un lote baldío tiene ramas que invaden la vereda y llegan a la calle.',
                  -31.979409, -64.554469, 'Avenida Ojo de Agua, Villa General Belgrano');
    foto(7, 1, 'VECINO', 'ARBOL');
    ia(7, 15.4, 'ARBOL', 'BAJA', 'Ramas de un árbol de un terreno baldío que invaden la vereda; molestan el paso pero no tocan cables.', 1170, 77);
    descartar(7, 13.8, v_adm, 'NO_SE_PUEDE_ATENDER', 'Es un terreno privado: la comuna intima al dueño por otra vía.', NULL,
              'No se puede atender: Es un terreno privado: la comuna intima al dueño por otra vía.');

    -- 8. Basura, DESCARTADO: duplicado del n.º 6.
    nuevo_reclamo(8, 13.1, 'BASURA', v_vec4, 'Montón de escombros en la esquina, tapa parte de la calle.',
                  -31.979150, -64.557740, 'Las Malvinas, Villa General Belgrano');
    foto(8, 1, 'VECINO', 'BASURA');
    ia(8, 13.1, 'BASURA', 'MEDIA', 'Escombros acumulados en una esquina que ocupan parte de la calzada.', 1190, 70);
    descartar(8, 12.6, v_adm, 'DUPLICADO', NULL, 6, 'Duplicado del n.º 6');

    -- 9. Luz, EN_REPARACION, agente Silvia. IA: Media; el personal fijó Alta.
    nuevo_reclamo(9, 12.3, 'LUZ', v_vec4, 'Hay tres faroles seguidos apagados, la cuadra queda a oscuras y pasan chicos de la escuela.',
                  -31.976454, -64.562143, 'Laprida, Villa General Belgrano');
    foto(9, 1, 'VECINO', 'LUZ');
    ia(9, 12.3, 'LUZ', 'MEDIA', 'Varias luminarias consecutivas sin funcionar en una calle residencial; la cuadra queda a oscuras.', 1205, 83);
    fijar_prioridad(9, 12.0, v_adm, 'ALTA', 'Cambió la prioridad de Media a Alta');
    cambio(9, 'ASIGNADO', 11.8, v_adm, NULL, v_ag2);
    cambio(9, 'EN_REPARACION', 9.9, v_ag2);

    -- 10. Bache, ASIGNADO a Marcos. IA: Media, aceptada.
    nuevo_reclamo(10, 9.6, 'BACHE', v_vec1, 'El asfalto se hundió y se está formando un pozo en la mano derecha.',
                  -31.984648, -64.556818, '24 de Septiembre, Villa General Belgrano');
    foto(10, 1, 'VECINO', 'BACHE');
    ia(10, 9.6, 'BACHE', 'MEDIA', 'Hundimiento del asfalto que empieza a formar un pozo; todavía no es profundo pero va a empeorar con la lluvia.', 1220, 85);
    decidir(10, 9.2, v_adm, 'ACEPTADA');
    cambio(10, 'ASIGNADO', 8.9, v_adm, NULL, v_ag1);

    -- 11. Pérdida de agua, ASIGNADO a Silvia. IA: Media.
    nuevo_reclamo(11, 7.8, 'AGUA', v_vec2, 'El desagüe de la esquina está tapado y cuando llueve se inunda la calle.',
                  -31.982841, -64.554948, '25 de Mayo, Villa General Belgrano');
    foto(11, 1, 'VECINO', 'AGUA');
    ia(11, 7.8, 'AGUA', 'MEDIA', 'Boca de tormenta obstruida con hojas y residuos; provoca acumulación de agua en la esquina cuando llueve.', 1185, 80);
    cambio(11, 'ASIGNADO', 7.1, v_adm, NULL, v_ag2);

    -- 12. Árbol, RECIBIDO. La IA sugirió Basura (Baja) y el personal corrigió el tipo a Árbol.
    nuevo_reclamo(12, 5.9, 'BASURA', v_vec3, 'Dejaron ramas de poda amontonadas en la vereda.',
                  -31.985568, -64.559500, 'Maipú, Villa General Belgrano');
    foto(12, 1, 'VECINO', 'ARBOL');
    ia(12, 5.9, 'BASURA', 'BAJA', 'Se ven restos vegetales amontonados en la vereda; parece basura de poda sin riesgo inmediato.', 1165, 74);
    decidir(12, 5.5, v_adm, 'CORREGIDA', 'ARBOL');
    corregir_tipo(12, 5.5, v_adm, 'ARBOL', 'Cambió el tipo de Basura a Árbol o ramas');

    -- 13 y 14. Dos baches a unos 43 m uno del otro, en 25 de Mayo, abiertos y sin marcar como "no es duplicado":
    -- al abrir cualquiera de los dos, el panel avisa de un posible duplicado cercano (MC-26).
    nuevo_reclamo(13, 4.2, 'BACHE', v_vec4, 'Bache grande frente a la panadería, los autos tienen que esquivarlo.',
                  -31.981177, -64.558585, '25 de Mayo, Villa General Belgrano');
    foto(13, 1, 'VECINO', 'BACHE');
    ia(13, 4.2, 'BACHE', 'MEDIA', 'Bache de tamaño medio en el carril; los vehículos lo esquivan, con riesgo moderado.', 1200, 72);

    nuevo_reclamo(14, 2.6, 'BACHE', v_vec1, 'Pozo en el asfalto casi en la esquina, se llena de agua cuando llueve.',
                  -31.981367, -64.558190, '25 de Mayo, Villa General Belgrano');
    foto(14, 1, 'VECINO', 'BACHE');
    ia(14, 2.6, 'BACHE', 'ALTA', 'Pozo profundo con agua acumulada que oculta su profundidad real; riesgo para motos y bicicletas.', 1215, 87);

    -- 15. Otro problema, RECIBIDO. La IA se omitió (tope diario): sin sugerencia.
    nuevo_reclamo(15, 0.8, 'OTRO', v_vec2, 'Falta una señal de cruce de peatones frente a la plaza y los autos no frenan.',
                  -31.980735, -64.556565, 'Los Pozos, Villa General Belgrano');
    foto(15, 1, 'VECINO', 'OTRO');
    ia_omitida(15, 0.8);

    -- 16. SIN UBICAR (MC-75 / MC-101): el vecino no marcó el punto en el mapa, solo escribió una referencia.
    -- RECIBIDO, sin latitud ni longitud ni dirección aproximada. Tiene sugerencia de la IA precargada.
    nuevo_reclamo(16, 0.3, 'BACHE', v_vec3, 'Hay un pozo muy grande en el camino de tierra y ya se me enterró una rueda. No pude marcarlo en el mapa porque no tenía señal.',
                  NULL, NULL, NULL, 'Camino de tierra de salida hacia el arroyo, unos 300 m después del puente, a la altura del corralón');
    foto(16, 1, 'VECINO', 'BACHE');
    ia(16, 0.3, 'BACHE', 'MEDIA', 'Pozo profundo en un camino de tierra, con riesgo para los vehículos; la ubicación es solo una referencia escrita.', 1198, 79);

    COMMIT;
    DBMS_OUTPUT.PUT_LINE('Villa Demo cargada: comuna ' || v_comuna || ', 8 usuarios, 16 reclamos (uno sin ubicar).');
END;
/

-- ---------------------------------------------------------------------------------------------------
-- 3) Resumen de lo cargado.
-- ---------------------------------------------------------------------------------------------------
SET FEEDBACK ON
SET LINESIZE 200
SET PAGESIZE 100
COLUMN estado FORMAT A15
COLUMN tipo FORMAT A8
COLUMN agente FORMAT A16
COLUMN prioridad_ia FORMAT A12

SELECT r.estado, COUNT(*) AS reclamos
  FROM reclamo r JOIN comuna c ON c.id = r.id_comuna
 WHERE c.slug = 'villa-demo-cordoba'
 GROUP BY r.estado
 ORDER BY DECODE(r.estado, 'RECIBIDO', 1, 'ASIGNADO', 2, 'EN_REPARACION', 3, 'RESUELTO', 4, 5);
