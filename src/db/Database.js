import pg from 'pg';

// DATE (OID 1082) se devuelve como texto 'AAAA-MM-DD' para evitar
// corrimientos de zona horaria al convertir a Date de JavaScript.
pg.types.setTypeParser(1082, (v) => v);

/** Normaliza un valor DATE venga como string o como Date. */
export function aFechaISO(valor) {
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
}

/**
 * Envoltorio delgado sobre un pool de conexiones compatible con `pg`.
 * Permite inyectar un pool real (PostgreSQL) o uno en memoria (pruebas).
 */
export class Database {
  constructor(pool, { esPostgresReal = true } = {}) {
    this.pool = pool;
    this.esPostgresReal = esPostgresReal;
  }

  static desdeUrl(connectionString, { ssl, max = 10 } = {}) {
    const pool = new pg.Pool({
      connectionString,
      ssl: ssl ? { rejectUnauthorized: false } : undefined,
      max,
      idleTimeoutMillis: 30_000,
    });
    return new Database(pool, { esPostgresReal: true });
  }

  async query(sql, params = []) {
    const { rows } = await this.pool.query(sql, params);
    return rows;
  }

  async one(sql, params = []) {
    const rows = await this.query(sql, params);
    return rows[0] ?? null;
  }

  async close() {
    await this.pool.end();
  }
}
