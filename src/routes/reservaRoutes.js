import { Router } from 'express';
import { autorizar } from '../middleware/auth.js';
import { idValido } from '../middleware/errores.js';
import { ROLES } from '../domain/Usuario.js';

export function reservaRoutes({ reservaService }) {
  const router = Router();
  const soloAdmin = autorizar(ROLES.ADMIN);
  router.param('id', idValido);

  router.get('/mias', async (req, res) => {
    res.json(await reservaService.misReservas(req.usuario));
  });

  router.get('/estadisticas', soloAdmin, async (_req, res) => {
    res.json(await reservaService.estadisticas());
  });

  router.get('/', soloAdmin, async (req, res) => {
    res.json(await reservaService.listar(req.query));
  });

  router.get('/:id', async (req, res) => {
    res.json(await reservaService.obtener(req.params.id, req.usuario));
  });

  router.post('/', async (req, res) => {
    res.status(201).json(await reservaService.crear(req.usuario, req.body ?? {}));
  });

  router.patch('/:id/cancelar', async (req, res) => {
    res.json(await reservaService.cancelar(req.params.id, req.usuario));
  });

  router.patch('/:id/aprobar', soloAdmin, async (req, res) => {
    res.json(await reservaService.aprobar(req.params.id, req.body?.observacion));
  });

  router.patch('/:id/rechazar', soloAdmin, async (req, res) => {
    res.json(await reservaService.rechazar(req.params.id, req.body?.observacion));
  });

  return router;
}
