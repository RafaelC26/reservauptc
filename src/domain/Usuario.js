import { ValidationError } from './errors.js';

export const ROLES = Object.freeze({ ADMIN: 'ADMIN', USUARIO: 'USUARIO' });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class Usuario {
  constructor({ id = null, nombre, email, passwordHash = null, rol = ROLES.USUARIO, creadoEn = null }) {
    this.id = id;
    this.nombre = nombre;
    this.email = email;
    this.passwordHash = passwordHash;
    this.rol = rol;
    this.creadoEn = creadoEn;
  }

  esAdmin() {
    return this.rol === ROLES.ADMIN;
  }

  /** Valida los datos de registro antes de crear el usuario. */
  static validarRegistro({ nombre, email, password }) {
    const errores = [];
    if (typeof nombre !== 'string' || nombre.trim().length < 3 || nombre.trim().length > 100) {
      errores.push('El nombre debe tener entre 3 y 100 caracteres');
    }
    if (typeof email !== 'string' || !EMAIL_RE.test(email.trim()) || email.length > 150) {
      errores.push('El correo electrónico no es válido');
    }
    if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errores.push('La contraseña debe tener al menos 8 caracteres, con letras y números');
    }
    if (errores.length) throw new ValidationError('Datos de registro inválidos', errores);
    return { nombre: nombre.trim(), email: email.trim().toLowerCase(), password };
  }

  /** Representación pública: nunca expone el hash de la contraseña. */
  toJSON() {
    return { id: this.id, nombre: this.nombre, email: this.email, rol: this.rol, creadoEn: this.creadoEn };
  }
}
