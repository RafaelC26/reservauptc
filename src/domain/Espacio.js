import { ValidationError } from './errors.js';
import { ESTADOS } from './Reserva.js';

export const TIPOS_ESPACIO = Object.freeze(['SALA', 'LABORATORIO', 'AUDITORIO']);

export class Espacio {
  constructor({
    id = null,
    nombre,
    tipo,
    capacidad,
    ubicacion,
    recursos = [],
    requiereAprobacion = false,
    activo = true,
    creadoEn = null,
  }) {
    this.id = id;
    this.nombre = nombre;
    this.tipo = tipo;
    this.capacidad = capacidad;
    this.ubicacion = ubicacion;
    this.recursos = recursos;
    this.requiereAprobacion = requiereAprobacion;
    this.activo = activo;
    this.creadoEn = creadoEn;
  }

  puedeAlbergar(asistentes) {
    return asistentes <= this.capacidad;
  }

  /** Los espacios que requieren aprobación inician sus reservas en PENDIENTE. */
  estadoInicialReserva() {
    return this.requiereAprobacion ? ESTADOS.PENDIENTE : ESTADOS.APROBADA;
  }

  /** Valida y normaliza los datos de entrada de un espacio. */
  static validar(datos) {
    const errores = [];
    const nombre = typeof datos.nombre === 'string' ? datos.nombre.trim() : '';
    const ubicacion = typeof datos.ubicacion === 'string' ? datos.ubicacion.trim() : '';
    const capacidad = Number(datos.capacidad);
    const tipo = typeof datos.tipo === 'string' ? datos.tipo.toUpperCase() : '';
    let recursos = datos.recursos ?? [];
    if (typeof recursos === 'string') recursos = recursos.split(',');
    if (!Array.isArray(recursos)) recursos = [];
    recursos = recursos.map((r) => String(r).trim()).filter(Boolean);

    if (nombre.length < 3 || nombre.length > 100) errores.push('El nombre debe tener entre 3 y 100 caracteres');
    if (!TIPOS_ESPACIO.includes(tipo)) errores.push(`El tipo debe ser uno de: ${TIPOS_ESPACIO.join(', ')}`);
    if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > 1000) {
      errores.push('La capacidad debe ser un entero entre 1 y 1000');
    }
    if (ubicacion.length < 3 || ubicacion.length > 150) errores.push('La ubicación debe tener entre 3 y 150 caracteres');
    if (recursos.some((r) => r.includes(',') || r.length > 50)) errores.push('Cada recurso debe tener máximo 50 caracteres');

    if (errores.length) throw new ValidationError('Datos del espacio inválidos', errores);
    return new Espacio({
      id: datos.id ?? null,
      nombre,
      tipo,
      capacidad,
      ubicacion,
      recursos,
      requiereAprobacion: Boolean(datos.requiereAprobacion),
      activo: datos.activo === undefined ? true : Boolean(datos.activo),
    });
  }
}
