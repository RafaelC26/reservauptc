-- Esquema de ReservaUPTC (PostgreSQL)

CREATE TABLE IF NOT EXISTS usuarios (
  id            SERIAL PRIMARY KEY,
  nombre        VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  rol           VARCHAR(20)  NOT NULL DEFAULT 'USUARIO',
  creado_en     TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS espacios (
  id                  SERIAL PRIMARY KEY,
  nombre              VARCHAR(100) NOT NULL UNIQUE,
  tipo                VARCHAR(20)  NOT NULL,
  capacidad           INTEGER      NOT NULL,
  ubicacion           VARCHAR(150) NOT NULL,
  recursos            TEXT         NOT NULL DEFAULT '',
  requiere_aprobacion BOOLEAN      NOT NULL DEFAULT FALSE,
  activo              BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_en           TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reservas (
  id          SERIAL PRIMARY KEY,
  usuario_id  INTEGER      NOT NULL REFERENCES usuarios(id),
  espacio_id  INTEGER      NOT NULL REFERENCES espacios(id),
  fecha       DATE         NOT NULL,
  hora_inicio INTEGER      NOT NULL,
  hora_fin    INTEGER      NOT NULL,
  asistentes  INTEGER      NOT NULL,
  motivo      VARCHAR(255) NOT NULL,
  estado      VARCHAR(20)  NOT NULL DEFAULT 'PENDIENTE',
  observacion VARCHAR(255),
  creado_en   TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reservas_espacio_fecha ON reservas (espacio_id, fecha);
CREATE INDEX IF NOT EXISTS idx_reservas_usuario ON reservas (usuario_id);
