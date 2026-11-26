import { Reserva, ESTADOS_ACTIVOS } from '../domain/Reserva.js';
import { aFechaISO } from '../db/Database.js';

const SELECT_BASE = `
  SELECT r.*, e.nombre AS espacio_nombre, u.nombre AS usuario_nombre, u.email AS usuario_email
  FROM reservas r
  JOIN espacios e ON e.id = r.espacio_id
  JOIN usuarios u ON u.id = r.usuario_id`;

const mapear = (r) =>
  r &&
  new Reserva({
    id: r.id,
    usuarioId: r.usuario_id,
    espacioId: r.espacio_id,
    fecha: aFechaISO(r.fecha),
    horaInicio: Number(r.hora_inicio),
    horaFin: Number(r.hora_fin),
    asistentes: Number(r.asistentes),
    motivo: r.motivo,
    estado: r.estado,
    observacion: r.observacion,
    creadoEn: r.creado_en,
    espacioNombre: r.espacio_nombre,
    usuarioNombre: r.usuario_nombre,
    usuarioEmail: r.usuario_email,
  });

const ORDEN = 'ORDER BY r.fecha DESC, r.hora_inicio DESC, r.id DESC';

export class ReservaRepository {
  constructor(db) {
    this.db = db;
  }

  async buscarPorId(id) {
    return mapear(await this.db.one(`${SELECT_BASE} WHERE r.id = $1`, [id]));
  }

  async listarPorUsuario(usuarioId) {
    const rows = await this.db.query(`${SELECT_BASE} WHERE r.usuario_id = $1 ${ORDEN}`, [usuarioId]);
    return rows.map(mapear);
  }

  async listar({ estado, fecha, espacioId } = {}) {
    const condiciones = [];
    const params = [];
    if (estado) {
      params.push(estado);
      condiciones.push(`r.estado = $${params.length}`);
    }
    if (fecha) {
      params.push(fecha);
      condiciones.push(`r.fecha = $${params.length}`);
    }
    if (espacioId) {
      params.push(espacioId);
      condiciones.push(`r.espacio_id = $${params.length}`);
    }
    const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
    const rows = await this.db.query(`${SELECT_BASE} ${where} ${ORDEN}`, params);
    return rows.map(mapear);
  }

  /** Reservas activas (PENDIENTE/APROBADA) de un espacio en una fecha. */
  async activasDeEspacioEnFecha(espacioId, fecha) {
    const rows = await this.db.query(
      `${SELECT_BASE} WHERE r.espacio_id = $1 AND r.fecha = $2 AND r.estado IN ($3, $4)
       ORDER BY r.hora_inicio`,
      [espacioId, fecha, ...ESTADOS_ACTIVOS],
    );
    return rows.map(mapear);
  }

  async contarActivasFuturasDeUsuario(usuarioId, desdeFecha) {
    const r = await this.db.one(
      `SELECT COUNT(*)::int AS n FROM reservas
       WHERE usuario_id = $1 AND fecha >= $2 AND estado IN ($3, $4)`,
      [usuarioId, desdeFecha, ...ESTADOS_ACTIVOS],
    );
    return Number(r.n);
  }

  async crear(reserva) {
    const r = await this.db.one(
      `INSERT INTO reservas (usuario_id, espacio_id, fecha, hora_inicio, hora_fin, asistentes, motivo, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [reserva.usuarioId, reserva.espacioId, reserva.fecha, reserva.horaInicio, reserva.horaFin,
        reserva.asistentes, reserva.motivo, reserva.estado],
    );
    return this.buscarPorId(r.id);
  }

  async actualizarEstado(reserva) {
    await this.db.query('UPDATE reservas SET estado = $2, observacion = $3 WHERE id = $1', [
      reserva.id,
      reserva.estado,
      reserva.observacion,
    ]);
    return this.buscarPorId(reserva.id);
  }

  /** Estadísticas agregadas para el panel de administración. */
  async estadisticas() {
    const porEstado = await this.db.query(
      'SELECT estado, COUNT(*)::int AS total FROM reservas GROUP BY estado',
    );
    const porEspacio = await this.db.query(
      `SELECT e.id, e.nombre, e.tipo,
              COUNT(r.id)::int AS reservas,
              COALESCE(SUM(CASE WHEN r.estado IN ('PENDIENTE','APROBADA') THEN r.hora_fin - r.hora_inicio ELSE 0 END), 0)::int AS horas
       FROM espacios e
       LEFT JOIN reservas r ON r.espacio_id = e.id
       GROUP BY e.id, e.nombre, e.tipo
       ORDER BY horas DESC, e.nombre`,
    );
    return {
      porEstado: porEstado.map((x) => ({ estado: x.estado, total: Number(x.total) })),
      porEspacio: porEspacio.map((x) => ({
        id: x.id, nombre: x.nombre, tipo: x.tipo, reservas: Number(x.reservas), horas: Number(x.horas),
      })),
    };
  }
}
