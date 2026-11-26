import { DomainError, ValidationError } from '../domain/errors.js';

/** Valida y convierte un parámetro de ruta :id en entero positivo. */
export function idValido(req, _res, next, valor) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id < 1) throw new ValidationError('Identificador inválido');
  next();
}

export function noEncontrado(req, res) {
  res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

/** Manejador central: traduce errores de dominio a respuestas HTTP coherentes. */
export function manejadorErrores(logger = console) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, _next) => {
    if (err instanceof DomainError) {
      return res.status(err.status).json({ error: err.message, detalles: err.details });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido' });
    }
    if (err.code === '23505') {
      return res.status(409).json({ error: 'El registro ya existe' });
    }
    logger.error?.(err);
    return res.status(500).json({ error: 'Error interno del servidor' });
  };
}
