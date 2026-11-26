-- Restricciones avanzadas (solo PostgreSQL real). Se aplican de forma idempotente.
-- Garantizan la integridad aun con peticiones concurrentes.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'usuarios_rol_chk') THEN
    ALTER TABLE usuarios ADD CONSTRAINT usuarios_rol_chk CHECK (rol IN ('ADMIN', 'USUARIO'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'espacios_tipo_chk') THEN
    ALTER TABLE espacios ADD CONSTRAINT espacios_tipo_chk CHECK (tipo IN ('SALA', 'LABORATORIO', 'AUDITORIO'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'espacios_capacidad_chk') THEN
    ALTER TABLE espacios ADD CONSTRAINT espacios_capacidad_chk CHECK (capacidad > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservas_horas_chk') THEN
    ALTER TABLE reservas ADD CONSTRAINT reservas_horas_chk
      CHECK (hora_inicio >= 6 AND hora_fin <= 22 AND hora_fin > hora_inicio);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservas_estado_chk') THEN
    ALTER TABLE reservas ADD CONSTRAINT reservas_estado_chk
      CHECK (estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'CANCELADA'));
  END IF;
END $$;

-- @@bloque
-- Evita reservas solapadas en el mismo espacio incluso bajo concurrencia.
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservas_sin_solapamiento') THEN
    ALTER TABLE reservas ADD CONSTRAINT reservas_sin_solapamiento
      EXCLUDE USING gist (
        espacio_id WITH =,
        fecha WITH =,
        int4range(hora_inicio, hora_fin) WITH &&
      ) WHERE (estado IN ('PENDIENTE', 'APROBADA'));
  END IF;
END $$;
