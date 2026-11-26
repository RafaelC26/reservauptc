import { Espacio } from '../domain/Espacio.js';

const mapear = (r) =>
  r &&
  new Espacio({
    id: r.id,
    nombre: r.nombre,
    tipo: r.tipo,
    capacidad: Number(r.capacidad),
    ubicacion: r.ubicacion,
    recursos: r.recursos ? r.recursos.split(',').filter(Boolean) : [],
    requiereAprobacion: r.requiere_aprobacion,
    activo: r.activo,
    creadoEn: r.creado_en,
  });

export class EspacioRepository {
  constructor(db) {
    this.db = db;
  }

  /** Lista espacios aplicando filtros opcionales. */
  async listar({ tipo, capacidadMin, soloActivos = true, texto } = {}) {
    const condiciones = [];
    const params = [];
    if (soloActivos) condiciones.push('activo = TRUE');
    if (tipo) {
      params.push(tipo);
      condiciones.push(`tipo = $${params.length}`);
    }
    if (capacidadMin) {
      params.push(capacidadMin);
      condiciones.push(`capacidad >= $${params.length}`);
    }
    if (texto) {
      params.push(`%${texto.toLowerCase()}%`);
      condiciones.push(`(LOWER(nombre) LIKE $${params.length} OR LOWER(ubicacion) LIKE $${params.length})`);
    }
    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const rows = await this.db.query(`SELECT * FROM espacios ${where} ORDER BY nombre`, params);
    return rows.map(mapear);
  }

  async buscarPorId(id) {
    return mapear(await this.db.one('SELECT * FROM espacios WHERE id = $1', [id]));
  }

  async buscarPorNombre(nombre) {
    return mapear(await this.db.one('SELECT * FROM espacios WHERE LOWER(nombre) = LOWER($1)', [nombre]));
  }

  async contar() {
    const r = await this.db.one('SELECT COUNT(*)::int AS n FROM espacios');
    return Number(r.n);
  }

  async crear(e) {
    const r = await this.db.one(
      `INSERT INTO espacios (nombre, tipo, capacidad, ubicacion, recursos, requiere_aprobacion, activo)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [e.nombre, e.tipo, e.capacidad, e.ubicacion, e.recursos.join(','), e.requiereAprobacion, e.activo],
    );
    return mapear(r);
  }

  async actualizar(e) {
    const r = await this.db.one(
      `UPDATE espacios SET nombre = $2, tipo = $3, capacidad = $4, ubicacion = $5,
              recursos = $6, requiere_aprobacion = $7, activo = $8
       WHERE id = $1 RETURNING *`,
      [e.id, e.nombre, e.tipo, e.capacidad, e.ubicacion, e.recursos.join(','), e.requiereAprobacion, e.activo],
    );
    return mapear(r);
  }
}
