import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));

/** Crea las tablas (idempotente) y, en PostgreSQL real, las restricciones avanzadas. */
export async function migrar(db, logger = console) {
  const schema = await readFile(path.join(dir, 'schema.sql'), 'utf8');
  for (const sentencia of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
    await db.query(sentencia);
  }
  if (db.esPostgresReal) {
    const constraints = await readFile(path.join(dir, 'constraints.sql'), 'utf8');
    // Cada bloque es independiente: si uno falla (p. ej. sin permiso para la
    // extensión btree_gist) los demás se aplican igual.
    for (const bloque of constraints.split('-- @@bloque')) {
      try {
        await db.query(bloque);
      } catch (err) {
        logger.warn?.(`[migrate] No se pudo aplicar una restricción avanzada: ${err.message}`);
      }
    }
  }
}

// Permite ejecutar: npm run migrate
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { config } = await import('../config.js');
  const { Database } = await import('./Database.js');
  const db = Database.desdeUrl(config.databaseUrl, { ssl: config.dbSsl });
  await migrar(db);
  console.log('Migración completada');
  await db.close();
}
