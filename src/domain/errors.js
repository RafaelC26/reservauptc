/**
 * Jerarquía de errores de dominio. Cada error conoce su código HTTP,
 * de modo que el manejador central de errores puede traducirlos sin
 * que la capa de dominio dependa de Express.
 */
export class DomainError extends Error {
  constructor(message, status = 400, details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.details = details;
  }
}

export class ValidationError extends DomainError {
  constructor(message, details) {
    super(message, 400, details);
  }
}

export class AuthenticationError extends DomainError {
  constructor(message = 'No autenticado') {
    super(message, 401);
  }
}

export class AuthorizationError extends DomainError {
  constructor(message = 'No tiene permisos para realizar esta acción') {
    super(message, 403);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Recurso no encontrado') {
    super(message, 404);
  }
}

export class ConflictError extends DomainError {
  constructor(message) {
    super(message, 409);
  }
}
