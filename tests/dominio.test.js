import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Reserva, ESTADOS } from '../src/domain/Reserva.js';
import { Espacio } from '../src/domain/Espacio.js';
import { Usuario, ROLES } from '../src/domain/Usuario.js';
import { ValidationError, ConflictError, AuthorizationError } from '../src/domain/errors.js';

const AHORA = { fecha: '2026-11-26', hora: 10 };
const sala = new Espacio({ id: 1, nombre: 'Sala', tipo: 'SALA', capacidad: 10, ubicacion: 'X', requiereAprobacion: false });
const lab = new Espacio({ id: 2, nombre: 'Lab', tipo: 'LABORATORIO', capacidad: 30, ubicacion: 'Y', requiereAprobacion: true });
const base = { fecha: '2026-11-27', horaInicio: 8, horaFin: 10, asistentes: 5, motivo: 'Estudio grupal' };

describe('Reserva (entidad de dominio)', () => {
  test('una sala sin aprobación queda APROBADA y un laboratorio PENDIENTE', () => {
    assert.equal(Reserva.crear(base, 1, sala, AHORA).estado, ESTADOS.APROBADA);
    assert.equal(Reserva.crear(base, 1, lab, AHORA).estado, ESTADOS.PENDIENTE);
  });

  test('rechaza fecha pasada, hora ya transcurrida y fuera de horario', () => {
    assert.throws(() => Reserva.crear({ ...base, fecha: '2026-11-25' }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, fecha: '2026-11-26', horaInicio: 9, horaFin: 11 }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, horaInicio: 5, horaFin: 7 }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, horaInicio: 21, horaFin: 23 }, 1, sala, AHORA), ValidationError);
  });

  test('rechaza duración mayor a 4 horas, capacidad excedida y fecha inválida', () => {
    assert.throws(() => Reserva.crear({ ...base, horaInicio: 8, horaFin: 13 }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, asistentes: 11 }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, fecha: '2026-02-30' }, 1, sala, AHORA), ValidationError);
    assert.throws(() => Reserva.crear({ ...base, fecha: '2027-03-01' }, 1, sala, AHORA), ValidationError);
  });

  test('detecta solapamientos solo con reservas activas', () => {
    const a = Reserva.crear(base, 1, sala, AHORA);
    const b = new Reserva({ ...base, espacioId: 1, horaInicio: 9, horaFin: 11, estado: ESTADOS.APROBADA });
    const c = new Reserva({ ...base, espacioId: 1, horaInicio: 10, horaFin: 12, estado: ESTADOS.APROBADA });
    const d = new Reserva({ ...base, espacioId: 1, horaInicio: 9, horaFin: 11, estado: ESTADOS.CANCELADA });
    assert.equal(a.seSolapaCon(b), true);
    assert.equal(a.seSolapaCon(c), false, 'franjas contiguas no se solapan');
    assert.equal(a.seSolapaCon(d), false, 'las canceladas liberan el horario');
  });

  test('máquina de estados: aprobar, rechazar y cancelar', () => {
    const r = Reserva.crear(base, 1, lab, AHORA);
    r.aprobar();
    assert.equal(r.estado, ESTADOS.APROBADA);
    assert.throws(() => r.aprobar(), ConflictError);
    assert.throws(() => r.rechazar('motivo suficiente'), ConflictError);

    const p = Reserva.crear(base, 1, lab, AHORA);
    assert.throws(() => p.rechazar(''), ValidationError, 'el rechazo exige motivo');
    p.rechazar('Mantenimiento programado');
    assert.equal(p.estado, ESTADOS.RECHAZADA);
    assert.throws(() => p.cancelar(new Usuario({ id: 1, rol: ROLES.USUARIO }), AHORA), ConflictError);
  });

  test('solo el dueño o un administrador puede cancelar, y antes de que inicie', () => {
    const r = Reserva.crear(base, 1, sala, AHORA);
    assert.throws(() => r.cancelar(new Usuario({ id: 2, rol: ROLES.USUARIO }), AHORA), AuthorizationError);
    assert.throws(() => r.cancelar(new Usuario({ id: 1 }), { fecha: '2026-11-27', hora: 8 }), ConflictError);
    r.cancelar(new Usuario({ id: 99, rol: ROLES.ADMIN }), AHORA);
    assert.equal(r.estado, ESTADOS.CANCELADA);
  });
});

describe('Espacio y Usuario', () => {
  test('valida y normaliza un espacio', () => {
    const e = Espacio.validar({ nombre: ' Lab 1 ', tipo: 'laboratorio', capacidad: '20', ubicacion: 'Bloque A', recursos: 'PC, Videobeam ,' });
    assert.equal(e.nombre, 'Lab 1');
    assert.equal(e.tipo, 'LABORATORIO');
    assert.equal(e.capacidad, 20);
    assert.deepEqual(e.recursos, ['PC', 'Videobeam']);
    assert.throws(() => Espacio.validar({ nombre: 'X', tipo: 'COCINA', capacidad: 0, ubicacion: '' }), (err) => err.details.length === 4);
  });

  test('el registro exige contraseña robusta y nunca expone el hash', () => {
    assert.throws(() => Usuario.validarRegistro({ nombre: 'Ana', email: 'ana@x.co', password: 'corta' }), ValidationError);
    assert.throws(() => Usuario.validarRegistro({ nombre: 'Ana', email: 'no-es-correo', password: 'Segura123' }), ValidationError);
    const u = new Usuario({ id: 1, nombre: 'Ana', email: 'a@x.co', passwordHash: 'secreto' });
    assert.equal('passwordHash' in JSON.parse(JSON.stringify(u)), false);
  });
});
