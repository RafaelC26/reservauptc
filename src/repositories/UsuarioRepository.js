import { Usuario, ROLES } from '../domain/Usuario.js';

const mapear = (r) =>
  r &&
  new Usuario({
    id: r.id,
    nombre: r.nombre,
    email: r.email,
    passwordHash: r.password_hash,
    rol: r.rol,
    creadoEn: r.creado_en,
  });

/** Repositorio (patrón Repository): aísla el acceso a la tabla usuarios. */
export class UsuarioRepository {
  constructor(db) {
    this.db = db;
  }

  async buscarPorId(id) {
    return mapear(await this.db.one('SELECT * FROM usuarios WHERE id = $1', [id]));
  }

  async buscarPorEmail(email) {
    return mapear(await this.db.one('SELECT * FROM usuarios WHERE email = $1', [email.toLowerCase()]));
  }

  async existeAdmin() {
    const r = await this.db.one('SELECT COUNT(*)::int AS n FROM usuarios WHERE rol = $1', [ROLES.ADMIN]);
    return Number(r.n) > 0;
  }

  async crear(usuario) {
    const r = await this.db.one(
      `INSERT INTO usuarios (nombre, email, password_hash, rol)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [usuario.nombre, usuario.email, usuario.passwordHash, usuario.rol],
    );
    return mapear(r);
  }
}
