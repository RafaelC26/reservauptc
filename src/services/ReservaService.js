import { Reserva, ESTADOS, REGLAS } from '../domain/Reserva.js';
import { AuthorizationError, ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';

/** Casos de uso relacionados con reservas. */
export class ReservaService {
  constructor(reservaRepo, espacioRepo, reloj) {
    this.reservaRepo = reservaRepo;
    this.espacioRepo = espacioRepo;
    this.reloj = reloj;
  }

  async crear(usuario, datos) {
    const espacio = await this.espacioRepo.buscarPorId(Number(datos.espacioId));
    if (!espacio || !espacio.activo) throw new NotFoundError('El espacio no existe o no está disponible');

    const ahora = this.reloj.ahora();
    const reserva = Reserva.crear(datos, usuario.id, espacio, ahora);

    const activas = await this.reservaRepo.contarActivasFuturasDeUsuario(usuario.id, ahora.fecha);
    if (!usuario.esAdmin() && activas >= REGLAS.RESERVAS_ACTIVAS_MAX_POR_USUARIO) {
      throw new ConflictError(
        `Ha alcanzado el máximo de ${REGLAS.RESERVAS_ACTIVAS_MAX_POR_USUARIO} reservas activas`,
      );
    }

    const existentes = await this.reservaRepo.activasDeEspacioEnFecha(espacio.id, reserva.fecha);
    const choque = existentes.find((otra) => reserva.seSolapaCon(otra));
    if (choque) {
      throw new ConflictError(
        `El espacio ya está reservado de ${choque.horaInicio}:00 a ${choque.horaFin}:00 en esa fecha`,
      );
    }

    try {
      return await this.reservaRepo.crear(reserva);
    } catch (err) {
      // 23P01 = exclusion_violation: otra petición concurrente tomó el horario.
      if (err.code === '23P01') throw new ConflictError('El horario acaba de ser reservado por otra persona');
      throw err;
    }
  }

  async misReservas(usuario) {
    return this.reservaRepo.listarPorUsuario(usuario.id);
  }

  async listar(filtros = {}) {
    const f = {};
    if (filtros.estado) {
      const estado = String(filtros.estado).toUpperCase();
      if (!Object.values(ESTADOS).includes(estado)) throw new ValidationError('Estado inválido');
      f.estado = estado;
    }
    if (filtros.fecha) f.fecha = String(filtros.fecha);
    if (filtros.espacioId) f.espacioId = Number(filtros.espacioId);
    return this.reservaRepo.listar(f);
  }

  async obtener(id, usuario) {
    const reserva = await this.#buscar(id);
    if (!usuario.esAdmin() && reserva.usuarioId !== usuario.id) {
      throw new AuthorizationError('No puede ver reservas de otros usuarios');
    }
    return reserva;
  }

  async cancelar(id, usuario) {
    const reserva = await this.#buscar(id);
    reserva.cancelar(usuario, this.reloj.ahora());
    return this.reservaRepo.actualizarEstado(reserva);
  }

  async aprobar(id, observacion) {
    const reserva = await this.#buscar(id);
    reserva.aprobar(observacion ? String(observacion).slice(0, 255) : null);
    return this.reservaRepo.actualizarEstado(reserva);
  }

  async rechazar(id, observacion) {
    const reserva = await this.#buscar(id);
    reserva.rechazar(observacion ? String(observacion).slice(0, 255) : observacion);
    return this.reservaRepo.actualizarEstado(reserva);
  }

  async estadisticas() {
    return this.reservaRepo.estadisticas();
  }

  async #buscar(id) {
    const reserva = await this.reservaRepo.buscarPorId(Number(id));
    if (!reserva) throw new NotFoundError('La reserva no existe');
    return reserva;
  }
}
