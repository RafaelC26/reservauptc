import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { UsuarioRepository } from './repositories/UsuarioRepository.js';
import { EspacioRepository } from './repositories/EspacioRepository.js';
import { ReservaRepository } from './repositories/ReservaRepository.js';
import { AuthService } from './services/AuthService.js';
import { EspacioService } from './services/EspacioService.js';
import { ReservaService } from './services/ReservaService.js';
import { Reloj } from './services/Reloj.js';
import { autenticar } from './middleware/auth.js';
import { manejadorErrores, noEncontrado } from './middleware/errores.js';
import { authRoutes } from './routes/authRoutes.js';
import { espacioRoutes } from './routes/espacioRoutes.js';
import { reservaRoutes } from './routes/reservaRoutes.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * Raíz de composición: construye el grafo de objetos (inyección de dependencias)
 * y la aplicación Express. Recibe la base de datos y el reloj desde fuera
 * para poder sustituirlos en las pruebas.
 */
export function crearApp({ db, config, reloj = new Reloj(), logger = console, limitarIntentos = true }) {
  const usuarioRepo = new UsuarioRepository(db);
  const espacioRepo = new EspacioRepository(db);
  const reservaRepo = new ReservaRepository(db);

  const authService = new AuthService(usuarioRepo, {
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
    bcryptRounds: config.bcryptRounds ?? 10,
  });
  const espacioService = new EspacioService(espacioRepo, reservaRepo, reloj);
  const reservaService = new ReservaService(reservaRepo, espacioRepo, reloj);

  const app = express();
  app.set('trust proxy', 1); // detrás del proxy de la plataforma en la nube
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '50kb' }));

  app.get('/api/health', async (_req, res) => {
    let baseDatos = 'ok';
    try {
      await db.query('SELECT 1');
    } catch {
      baseDatos = 'error';
    }
    res.status(baseDatos === 'ok' ? 200 : 503).json({ estado: 'ok', baseDatos, hora: reloj.ahora() });
  });

  const requiereSesion = autenticar(authService);
  app.use('/api/auth', authRoutes({ authService, limitarIntentos }));
  app.use('/api/espacios', requiereSesion, espacioRoutes({ espacioService }));
  app.use('/api/reservas', requiereSesion, reservaRoutes({ reservaService }));
  app.use('/api', noEncontrado);

  app.use(express.static(publicDir, { maxAge: config.produccion ? '1h' : 0 }));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(path.join(publicDir, 'index.html')));

  app.use(manejadorErrores(logger));

  return { app, servicios: { authService, espacioService, reservaService }, repos: { usuarioRepo, espacioRepo, reservaRepo } };
}
