import { ValidationError, ConflictError, AuthorizationError } from './errors.js';

export const ESTADOS = Object.freeze({
  PENDIENTE: 'PENDIENTE',
  APROBADA: 'APROBADA',
  RECHAZADA: 'RECHAZADA',
  CANCELADA: 'CANCELADA',
});

/** Estados que ocupan el espacio (bloquean el horario para otras reservas). */
export const ESTADOS_ACTIVOS = Object.freeze([ESTADOS.PENDIENTE, ESTADOS.APROBADA]);

/** Reglas de negocio configurables. */
export const REGLAS = Object.freeze({
  HORA_APERTURA: 6,
  HORA_CIERRE: 22,
  DURACION_MAXIMA_HORAS: 4,
  DIAS_ANTICIPACION_MAX: 60,
  RESERVAS_ACTIVAS_MAX_POR_USUARIO: 5,
});

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

function esFechaValida(fecha) {
  if (typeof fecha !== 'string' || !FECHA_RE.test(fecha)) return false;
  const d = new Date(`${fecha}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha;
}

function diasEntre(desde, hasta) {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 86_400_000);
}

/**
 * Entidad Reserva. Encapsula las reglas de validación y la máquina de
 * estados: PENDIENTE -> APROBADA | RECHAZADA | CANCELADA, APROBADA -> CANCELADA.
 */
export class Reserva {
  constructor({
    id = null,
    usuarioId,
    espacioId,
    fecha,
    horaInicio,
    horaFin,
    asistentes,
    motivo,
    estado = ESTADOS.PENDIENTE,
    observacion = null,
    creadoEn = null,
    espacioNombre = undefined,
    usuarioNombre = undefined,
    usuarioEmail = undefined,
  }) {
    Object.assign(this, {
      id, usuarioId, espacioId, fecha, horaInicio, horaFin, asistentes, motivo, estado, observacion, creadoEn,
    });
    if (espacioNombre !== undefined) this.espacioNombre = espacioNombre;
    if (usuarioNombre !== undefined) this.usuarioNombre = usuarioNombre;
    if (usuarioEmail !== undefined) this.usuarioEmail = usuarioEmail;
  }

  get duracion() {
    return this.horaFin - this.horaInicio;
  }

  estaActiva() {
    return ESTADOS_ACTIVOS.includes(this.estado);
  }

  seSolapaCon(otra) {
    return (
      this.espacioId === otra.espacioId &&
      this.fecha === otra.fecha &&
      otra.estaActiva() &&
      this.horaInicio < otra.horaFin &&
      this.horaFin > otra.horaInicio
    );
  }

  /** true si la reserva ya comenzó según el reloj (zona horaria Colombia). */
  yaInicio(ahora) {
    return this.fecha < ahora.fecha || (this.fecha === ahora.fecha && this.horaInicio <= ahora.hora);
  }

  /**
   * Fábrica: valida los datos de una nueva reserva contra el espacio y el reloj.
   * @param {object} datos  datos recibidos del cliente
   * @param {import('./Espacio.js').Espacio} espacio
   * @param {{fecha:string, hora:number}} ahora
   */
  static crear(datos, usuarioId, espacio, ahora) {
    const errores = [];
    const horaInicio = Number(datos.horaInicio);
    const horaFin = Number(datos.horaFin);
    const asistentes = Number(datos.asistentes);
    const motivo = typeof datos.motivo === 'string' ? datos.motivo.trim() : '';
    const { fecha } = datos;

    if (!esFechaValida(fecha)) {
      errores.push('La fecha debe tener formato AAAA-MM-DD');
    } else {
      const dias = diasEntre(ahora.fecha, fecha);
      if (dias < 0) errores.push('No se puede reservar en una fecha pasada');
      if (dias > REGLAS.DIAS_ANTICIPACION_MAX) {
        errores.push(`Solo se puede reservar con máximo ${REGLAS.DIAS_ANTICIPACION_MAX} días de anticipación`);
      }
    }
    if (!Number.isInteger(horaInicio) || !Number.isInteger(horaFin)) {
      errores.push('Las horas deben ser números enteros');
    } else {
      if (horaInicio < REGLAS.HORA_APERTURA || horaFin > REGLAS.HORA_CIERRE) {
        errores.push(`El horario permitido es de ${REGLAS.HORA_APERTURA}:00 a ${REGLAS.HORA_CIERRE}:00`);
      }
      if (horaFin <= horaInicio) errores.push('La hora de fin debe ser posterior a la hora de inicio');
      else if (horaFin - horaInicio > REGLAS.DURACION_MAXIMA_HORAS) {
        errores.push(`La duración máxima de una reserva es de ${REGLAS.DURACION_MAXIMA_HORAS} horas`);
      }
      if (fecha === ahora.fecha && horaInicio <= ahora.hora) {
        errores.push('La hora de inicio ya pasó');
      }
    }
    if (!Number.isInteger(asistentes) || asistentes < 1) {
      errores.push('El número de asistentes debe ser un entero mayor a 0');
    } else if (!espacio.puedeAlbergar(asistentes)) {
      errores.push(`El espacio tiene capacidad para ${espacio.capacidad} personas`);
    }
    if (motivo.length < 5 || motivo.length > 255) errores.push('El motivo debe tener entre 5 y 255 caracteres');

    if (errores.length) throw new ValidationError('La reserva no es válida', errores);

    return new Reserva({
      usuarioId,
      espacioId: espacio.id,
      fecha,
      horaInicio,
      horaFin,
      asistentes,
      motivo,
      estado: espacio.estadoInicialReserva(),
    });
  }

  aprobar(observacion = null) {
    this.#transicion([ESTADOS.PENDIENTE], ESTADOS.APROBADA, 'aprobar');
    this.observacion = observacion;
  }

  rechazar(observacion) {
    if (typeof observacion !== 'string' || observacion.trim().length < 5) {
      throw new ValidationError('Debe indicar el motivo del rechazo (mínimo 5 caracteres)');
    }
    this.#transicion([ESTADOS.PENDIENTE], ESTADOS.RECHAZADA, 'rechazar');
    this.observacion = observacion.trim();
  }

  cancelar(usuario, ahora) {
    if (!usuario.esAdmin() && usuario.id !== this.usuarioId) {
      throw new AuthorizationError('Solo puede cancelar sus propias reservas');
    }
    if (this.yaInicio(ahora)) throw new ConflictError('No se puede cancelar una reserva que ya inició o finalizó');
    this.#transicion(ESTADOS_ACTIVOS, ESTADOS.CANCELADA, 'cancelar');
  }

  #transicion(desde, hacia, accion) {
    if (!desde.includes(this.estado)) {
      throw new ConflictError(`No se puede ${accion} una reserva en estado ${this.estado}`);
    }
    this.estado = hacia;
  }
}
