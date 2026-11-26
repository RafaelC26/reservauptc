import { Espacio, TIPOS_ESPACIO } from '../domain/Espacio.js';
import { REGLAS } from '../domain/Reserva.js';
import { ConflictError, NotFoundError, ValidationError } from '../domain/errors.js';

export class EspacioService {
  constructor(espacioRepo, reservaRepo, reloj) {
    this.espacioRepo = espacioRepo;
    this.reservaRepo = reservaRepo;
    this.reloj = reloj;
  }

  async listar({ tipo, capacidadMin, texto, incluirInactivos } = {}, usuario) {
    const filtros = { soloActivos: !(incluirInactivos && usuario?.esAdmin()) };
    if (tipo) {
      if (!TIPOS_ESPACIO.includes(String(tipo).toUpperCase())) throw new ValidationError('Tipo de espacio inválido');
      filtros.tipo = String(tipo).toUpperCase();
    }
    if (capacidadMin) {
      const n = Number(capacidadMin);
      if (!Number.isInteger(n) || n < 1) throw new ValidationError('La capacidad mínima debe ser un entero positivo');
      filtros.capacidadMin = n;
    }
    if (texto) filtros.texto = String(texto).slice(0, 100);
    return this.espacioRepo.listar(filtros);
  }

  async obtener(id) {
    const espacio = await this.espacioRepo.buscarPorId(Number(id));
    if (!espacio) throw new NotFoundError('El espacio no existe');
    return espacio;
  }

  async crear(datos) {
    const espacio = Espacio.validar(datos);
    if (await this.espacioRepo.buscarPorNombre(espacio.nombre)) {
      throw new ConflictError('Ya existe un espacio con ese nombre');
    }
    return this.espacioRepo.crear(espacio);
  }

  async actualizar(id, datos) {
    const actual = await this.obtener(id);
    const espacio = Espacio.validar({ ...actual, ...datos, id: actual.id });
    const homonimo = await this.espacioRepo.buscarPorNombre(espacio.nombre);
    if (homonimo && homonimo.id !== actual.id) throw new ConflictError('Ya existe un espacio con ese nombre');
    return this.espacioRepo.actualizar(espacio);
  }

  /** Borrado lógico: el espacio deja de ofrecerse pero conserva su historial. */
  async desactivar(id) {
    const espacio = await this.obtener(id);
    espacio.activo = false;
    return this.espacioRepo.actualizar(espacio);
  }

  /** Franjas horarias de un día indicando cuáles están ocupadas. */
  async disponibilidad(id, fecha) {
    const espacio = await this.obtener(id);
    if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
      throw new ValidationError('Debe indicar la fecha con formato AAAA-MM-DD');
    }
    const reservas = await this.reservaRepo.activasDeEspacioEnFecha(espacio.id, fecha);
    const ahora = this.reloj.ahora();
    const franjas = [];
    for (let h = REGLAS.HORA_APERTURA; h < REGLAS.HORA_CIERRE; h++) {
      const reserva = reservas.find((r) => r.horaInicio <= h && h < r.horaFin);
      const pasada = fecha < ahora.fecha || (fecha === ahora.fecha && h <= ahora.hora);
      franjas.push({
        hora: h,
        estado: reserva ? (reserva.estado === 'APROBADA' ? 'OCUPADA' : 'PENDIENTE') : pasada ? 'NO_DISPONIBLE' : 'LIBRE',
      });
    }
    return { espacio, fecha, franjas };
  }
}
