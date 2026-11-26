import { config } from './config.js';
import { inicializar } from './bootstrap.js';

// Servidor tradicional (local, Render, Railway…). En Vercel se usa api/index.js.
async function iniciar() {
  const memoria = process.env.USE_MEMORY_DB === 'true' || process.argv.includes('--memoria');
  const { app, db } = await inicializar({ memoria });

  const server = app.listen(config.port, () => {
    console.log(`ReservaUPTC escuchando en http://localhost:${config.port}`);
  });

  const apagar = async () => {
    server.close();
    await db.close().catch(() => {});
    process.exit(0);
  };
  process.on('SIGTERM', apagar);
  process.on('SIGINT', apagar);
}

iniciar().catch((err) => {
  console.error('No se pudo iniciar el servidor:', err);
  process.exit(1);
});
