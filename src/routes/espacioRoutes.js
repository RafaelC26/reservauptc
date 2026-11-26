import { Router } from 'express';
import { autorizar } from '../middleware/auth.js';
import { idValido } from '../middleware/errores.js';
import { ROLES } from '../domain/Usuario.js';

export function espacioRoutes({ espacioService }) {
  const router = Router();
  const soloAdmin = autorizar(ROLES.ADMIN);
  router.param('id', idValido);

  router.get('/', async (req, res) => {
    res.json(await espacioService.listar(req.query, req.usuario));
  });

  router.get('/:id', async (req, res) => {
    res.json(await espacioService.obtener(req.params.id));
  });

  router.get('/:id/disponibilidad', async (req, res) => {
    res.json(await espacioService.disponibilidad(req.params.id, req.query.fecha));
  });

  router.post('/', soloAdmin, async (req, res) => {
    res.status(201).json(await espacioService.crear(req.body ?? {}));
  });

  router.put('/:id', soloAdmin, async (req, res) => {
    res.json(await espacioService.actualizar(req.params.id, req.body ?? {}));
  });

  router.delete('/:id', soloAdmin, async (req, res) => {
    res.json(await espacioService.desactivar(req.params.id));
  });

  return router;
}
