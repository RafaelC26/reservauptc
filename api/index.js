import { inicializar } from '../src/bootstrap.js';

// Función serverless de Vercel. La app se inicializa una sola vez por instancia
// (arranque en frío) y se reutiliza en las siguientes peticiones.
let listo = null;

export default async function handler(req, res) {
  if (!listo) {
    listo = inicializar({ memoria: process.env.USE_MEMORY_DB === 'true' }).catch((err) => {
      listo = null; // permite reintentar en la siguiente petición
      throw err;
    });
  }
  try {
    const { app } = await listo;
    return app(req, res);
  } catch (err) {
    console.error('Error inicializando la aplicación:', err);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Servicio no disponible: no se pudo conectar con la base de datos' }));
  }
}
