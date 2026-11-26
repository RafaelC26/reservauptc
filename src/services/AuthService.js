import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Usuario, ROLES } from '../domain/Usuario.js';
import { AuthenticationError, ConflictError } from '../domain/errors.js';

/** Registro, inicio de sesión y verificación de tokens JWT. */
export class AuthService {
  constructor(usuarioRepo, { jwtSecret, jwtExpiresIn = '8h', bcryptRounds = 10 }) {
    this.usuarioRepo = usuarioRepo;
    this.jwtSecret = jwtSecret;
    this.jwtExpiresIn = jwtExpiresIn;
    this.bcryptRounds = bcryptRounds;
  }

  async registrar(datos, rol = ROLES.USUARIO) {
    const { nombre, email, password } = Usuario.validarRegistro(datos);
    if (await this.usuarioRepo.buscarPorEmail(email)) {
      throw new ConflictError('Ya existe una cuenta con ese correo');
    }
    const passwordHash = await bcrypt.hash(password, this.bcryptRounds);
    return this.usuarioRepo.crear(new Usuario({ nombre, email, passwordHash, rol }));
  }

  async login({ email, password }) {
    if (typeof email !== 'string' || typeof password !== 'string') {
      throw new AuthenticationError('Credenciales inválidas');
    }
    const usuario = await this.usuarioRepo.buscarPorEmail(email.trim());
    // Se compara siempre para no revelar por tiempo de respuesta si el correo existe.
    const hash = usuario?.passwordHash ?? '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const ok = await bcrypt.compare(password, hash);
    if (!usuario || !ok) throw new AuthenticationError('Credenciales inválidas');
    return { token: this.emitirToken(usuario), usuario };
  }

  emitirToken(usuario) {
    return jwt.sign({ sub: String(usuario.id), rol: usuario.rol, nombre: usuario.nombre }, this.jwtSecret, {
      expiresIn: this.jwtExpiresIn,
    });
  }

  /** Verifica el token y devuelve el usuario vigente de la base de datos. */
  async verificarToken(token) {
    let payload;
    try {
      payload = jwt.verify(token, this.jwtSecret);
    } catch {
      throw new AuthenticationError('Token inválido o expirado');
    }
    const usuario = await this.usuarioRepo.buscarPorId(Number(payload.sub));
    if (!usuario) throw new AuthenticationError('El usuario ya no existe');
    return usuario;
  }
}
