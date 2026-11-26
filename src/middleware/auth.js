import { AuthenticationError, AuthorizationError } from '../domain/errors.js';

/** Middleware: exige un token JWT válido en la cabecera Authorization: Bearer <token>. */
export function autenticar(authService) {
  return async (req, _res, next) => {
    const header = req.get('authorization') ?? '';
    const [esquema, token] = header.split(' ');
    if (esquema !== 'Bearer' || !token) {
      throw new AuthenticationError('Debe iniciar sesión (falta el token Bearer)');
    }
    req.usuario = await authService.verificarToken(token);
    next();
  };
}

/** Middleware: restringe la ruta a ciertos roles. */
export function autorizar(...roles) {
  return (req, _res, next) => {
    if (!req.usuario || !roles.includes(req.usuario.rol)) throw new AuthorizationError();
    next();
  };
}
