import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { autenticar } from '../middleware/auth.js';

export function authRoutes({ authService, limitarIntentos = true }) {
  const router = Router();

  // Mitiga ataques de fuerza bruta: 20 intentos cada 15 minutos por IP.
  const limitador = limitarIntentos
    ? rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false,
      message: { error: 'Demasiados intentos, intente de nuevo en unos minutos' } })
    : (_req, _res, next) => next();

  router.post('/register', limitador, async (req, res) => {
    const usuario = await authService.registrar(req.body ?? {});
    const token = authService.emitirToken(usuario);
    res.status(201).json({ token, usuario });
  });

  router.post('/login', limitador, async (req, res) => {
    const { token, usuario } = await authService.login(req.body ?? {});
    res.json({ token, usuario });
  });

  router.get('/me', autenticar(authService), (req, res) => {
    res.json({ usuario: req.usuario });
  });

  return router;
}
