import { ROLES } from '../domain/Usuario.js';
import { Espacio } from '../domain/Espacio.js';

const ESPACIOS_DEMO = [
  { nombre: 'Sala de Estudio A-101', tipo: 'SALA', capacidad: 8, ubicacion: 'Edificio Central, piso 1', recursos: ['Tablero', 'Televisor'], requiereAprobacion: false },
  { nombre: 'Sala de Juntas B-204', tipo: 'SALA', capacidad: 12, ubicacion: 'Edificio de Ingeniería, piso 2', recursos: ['Videobeam', 'Tablero', 'Sistema de videoconferencia'], requiereAprobacion: false },
  { nombre: 'Laboratorio de Redes', tipo: 'LABORATORIO', capacidad: 25, ubicacion: 'Edificio de Ingeniería, piso 3', recursos: ['25 computadores', 'Switches Cisco', 'Routers'], requiereAprobacion: true },
  { nombre: 'Laboratorio de Software', tipo: 'LABORATORIO', capacidad: 30, ubicacion: 'Edificio de Ingeniería, piso 4', recursos: ['30 computadores', 'Videobeam', 'Aire acondicionado'], requiereAprobacion: true },
  { nombre: 'Auditorio Principal', tipo: 'AUDITORIO', capacidad: 200, ubicacion: 'Bloque Administrativo', recursos: ['Sonido', 'Videobeam', 'Tarima', 'Micrófonos'], requiereAprobacion: true },
];

/**
 * Crea el administrador inicial y espacios de ejemplo si la base está vacía.
 * Es idempotente: puede ejecutarse en cada arranque.
 */
export async function sembrar({ authService, usuarioRepo, espacioRepo, config, logger = console }) {
  if (!(await usuarioRepo.existeAdmin())) {
    await authService.registrar(
      { nombre: 'Administrador', email: config.admin.email, password: config.admin.password },
      ROLES.ADMIN,
    );
    logger.info?.(`[seed] Administrador creado: ${config.admin.email}`);
  }
  if (config.demo.habilitado && !(await usuarioRepo.buscarPorEmail(config.demo.email))) {
    await authService.registrar({ nombre: 'Estudiante Demo', email: config.demo.email, password: config.demo.password });
    logger.info?.(`[seed] Usuario demo creado: ${config.demo.email}`);
  }
  if ((await espacioRepo.contar()) === 0) {
    for (const datos of ESPACIOS_DEMO) await espacioRepo.crear(Espacio.validar(datos));
    logger.info?.(`[seed] ${ESPACIOS_DEMO.length} espacios de ejemplo creados`);
  }
}
