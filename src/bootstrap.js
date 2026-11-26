import { config } from './config.js';
import { Database } from './db/Database.js';
import { migrar } from './db/migrate.js';
import { sembrar } from './db/seed.js';
import { crearApp } from './app.js';

/**
 * Inicializa la aplicación: conecta la BD, migra el esquema (idempotente),
 * siembra datos iniciales y construye la app Express.
 * Se usa tanto en el servidor tradicional (server.js) como en la función
 * serverless de Vercel (api/index.js).
 */
export async function inicializar({ memoria = false } = {}) {
  let db;
  if (memoria) {
    // Modo demostración local sin PostgreSQL (los datos se pierden al reiniciar).
    const { newDb } = await import('pg-mem');
    const { Pool } = newDb().adapters.createPg();
    db = new Database(new Pool(), { esPostgresReal: false });
    console.log('[db] Usando base de datos EN MEMORIA (solo desarrollo)');
  } else {
    db = Database.desdeUrl(config.databaseUrl, { ssl: config.dbSsl, max: config.dbPoolMax });
  }

  await migrar(db);
  const { app, servicios, repos } = crearApp({ db, config });
  await sembrar({ ...servicios, ...repos, config });
  return { app, db };
}
