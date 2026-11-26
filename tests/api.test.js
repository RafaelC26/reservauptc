import { test, describe, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { newDb } from 'pg-mem';

import { Database } from '../src/db/Database.js';
import { migrar } from '../src/db/migrate.js';
import { sembrar } from '../src/db/seed.js';
import { crearApp } from '../src/app.js';
import { RelojFijo } from '../src/services/Reloj.js';

const config = {
  jwtSecret: 'secreto-de-pruebas',
  jwtExpiresIn: '1h',
  bcryptRounds: 4,
  admin: { email: 'admin@test.co', password: 'Admin12345' },
  demo: { habilitado: true, email: 'demo@test.co', password: 'Demo12345' },
};
const silencio = { info() {}, warn() {}, error() {} };

let app;
let tokenAdmin;
let tokenUsuario;
let tokenOtro;

const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  const { Pool } = newDb().adapters.createPg();
  const db = new Database(new Pool(), { esPostgresReal: false });
  await migrar(db, silencio);
  const creado = crearApp({ db, config, reloj: new RelojFijo('2026-11-26', 10), logger: silencio, limitarIntentos: false });
  await sembrar({ ...creado.servicios, ...creado.repos, config, logger: silencio });
  app = creado.app;

  tokenAdmin = (await request(app).post('/api/auth/login').send(config.admin)).body.token;
  tokenUsuario = (await request(app).post('/api/auth/login').send(config.demo)).body.token;
  tokenOtro = (await request(app).post('/api/auth/register')
    .send({ nombre: 'Otra Persona', email: 'otra@test.co', password: 'Otra12345' })).body.token;
});

describe('Autenticación', () => {
  test('health es público y reporta la base de datos', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.baseDatos, 'ok');
  });

  test('las rutas de la API exigen token', async () => {
    assert.equal((await request(app).get('/api/espacios')).status, 401);
    assert.equal((await request(app).get('/api/reservas/mias')).status, 401);
    assert.equal((await request(app).get('/api/espacios').set(auth('token-falso'))).status, 401);
  });

  test('login con credenciales inválidas responde 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: config.admin.email, password: 'mala' });
    assert.equal(res.status, 401);
  });

  test('registro duplicado responde 409 y datos inválidos 400', async () => {
    assert.equal((await request(app).post('/api/auth/register')
      .send({ nombre: 'Repetido', email: 'otra@test.co', password: 'Otra12345' })).status, 409);
    const res = await request(app).post('/api/auth/register').send({ nombre: 'A', email: 'x', password: '1' });
    assert.equal(res.status, 400);
    assert.ok(res.body.detalles.length >= 3);
  });

  test('/me devuelve el usuario sin hash de contraseña', async () => {
    const res = await request(app).get('/api/auth/me').set(auth(tokenUsuario));
    assert.equal(res.status, 200);
    assert.equal(res.body.usuario.email, config.demo.email);
    assert.equal(res.body.usuario.passwordHash, undefined);
  });
});

describe('Espacios', () => {
  test('lista los espacios sembrados y filtra por tipo y capacidad', async () => {
    const todos = await request(app).get('/api/espacios').set(auth(tokenUsuario));
    assert.equal(todos.body.length, 5);
    const labs = await request(app).get('/api/espacios?tipo=LABORATORIO&capacidadMin=28').set(auth(tokenUsuario));
    assert.deepEqual(labs.body.map((e) => e.nombre), ['Laboratorio de Software']);
  });

  test('un usuario normal no puede crear espacios (403)', async () => {
    const res = await request(app).post('/api/espacios').set(auth(tokenUsuario))
      .send({ nombre: 'Nuevo', tipo: 'SALA', capacidad: 5, ubicacion: 'Bloque Z' });
    assert.equal(res.status, 403);
  });

  test('el administrador crea, edita y desactiva espacios', async () => {
    const creado = await request(app).post('/api/espacios').set(auth(tokenAdmin))
      .send({ nombre: 'Sala Temporal', tipo: 'SALA', capacidad: 6, ubicacion: 'Bloque Z', recursos: ['Tablero'] });
    assert.equal(creado.status, 201);
    const editado = await request(app).put(`/api/espacios/${creado.body.id}`).set(auth(tokenAdmin)).send({ capacidad: 9 });
    assert.equal(editado.body.capacidad, 9);
    const dup = await request(app).post('/api/espacios').set(auth(tokenAdmin))
      .send({ nombre: 'sala temporal', tipo: 'SALA', capacidad: 6, ubicacion: 'Bloque Z' });
    assert.equal(dup.status, 409);
    await request(app).delete(`/api/espacios/${creado.body.id}`).set(auth(tokenAdmin)).expect(200);
    const lista = await request(app).get('/api/espacios').set(auth(tokenUsuario));
    assert.equal(lista.body.some((e) => e.id === creado.body.id), false);
  });

  test('id inválido responde 400 e inexistente 404', async () => {
    assert.equal((await request(app).get('/api/espacios/abc').set(auth(tokenUsuario))).status, 400);
    assert.equal((await request(app).get('/api/espacios/9999').set(auth(tokenUsuario))).status, 404);
  });
});

describe('Reservas (escenarios principales)', () => {
  let salaId;
  let labId;
  let reservaSala;
  let reservaLab;

  before(async () => {
    const espacios = (await request(app).get('/api/espacios').set(auth(tokenUsuario))).body;
    salaId = espacios.find((e) => e.nombre === 'Sala de Estudio A-101').id;
    labId = espacios.find((e) => e.nombre === 'Laboratorio de Redes').id;
  });

  test('reservar una sala la confirma de inmediato', async () => {
    const res = await request(app).post('/api/reservas').set(auth(tokenUsuario))
      .send({ espacioId: salaId, fecha: '2026-11-27', horaInicio: 8, horaFin: 10, asistentes: 4, motivo: 'Estudio de cálculo' });
    assert.equal(res.status, 201);
    assert.equal(res.body.estado, 'APROBADA');
    reservaSala = res.body;
  });

  test('un horario solapado se rechaza con 409', async () => {
    const res = await request(app).post('/api/reservas').set(auth(tokenOtro))
      .send({ espacioId: salaId, fecha: '2026-11-27', horaInicio: 9, horaFin: 11, asistentes: 2, motivo: 'Otra reunión' });
    assert.equal(res.status, 409);
  });

  test('un horario contiguo sí se permite', async () => {
    const res = await request(app).post('/api/reservas').set(auth(tokenOtro))
      .send({ espacioId: salaId, fecha: '2026-11-27', horaInicio: 10, horaFin: 12, asistentes: 2, motivo: 'Otra reunión' });
    assert.equal(res.status, 201);
  });

  test('la disponibilidad refleja las reservas y las horas pasadas', async () => {
    const res = await request(app).get(`/api/espacios/${salaId}/disponibilidad?fecha=2026-11-27`).set(auth(tokenUsuario));
    const estado = Object.fromEntries(res.body.franjas.map((f) => [f.hora, f.estado]));
    assert.equal(estado[8], 'OCUPADA');
    assert.equal(estado[11], 'OCUPADA');
    assert.equal(estado[12], 'LIBRE');
    const hoy = await request(app).get(`/api/espacios/${salaId}/disponibilidad?fecha=2026-11-26`).set(auth(tokenUsuario));
    assert.equal(hoy.body.franjas.find((f) => f.hora === 9).estado, 'NO_DISPONIBLE');
  });

  test('validaciones de negocio devuelven 400 con detalles', async () => {
    const res = await request(app).post('/api/reservas').set(auth(tokenUsuario))
      .send({ espacioId: salaId, fecha: '2026-11-20', horaInicio: 8, horaFin: 14, asistentes: 50, motivo: 'x' });
    assert.equal(res.status, 400);
    assert.ok(res.body.detalles.length >= 3);
  });

  test('reservar un laboratorio queda PENDIENTE y el admin la aprueba', async () => {
    const res = await request(app).post('/api/reservas').set(auth(tokenUsuario))
      .send({ espacioId: labId, fecha: '2026-11-28', horaInicio: 14, horaFin: 16, asistentes: 20, motivo: 'Práctica de redes' });
    assert.equal(res.body.estado, 'PENDIENTE');
    reservaLab = res.body;

    const pendientes = await request(app).get('/api/reservas?estado=PENDIENTE').set(auth(tokenAdmin));
    assert.ok(pendientes.body.some((r) => r.id === reservaLab.id));

    assert.equal((await request(app).patch(`/api/reservas/${reservaLab.id}/aprobar`).set(auth(tokenUsuario))).status, 403);
    const ok = await request(app).patch(`/api/reservas/${reservaLab.id}/aprobar`).set(auth(tokenAdmin)).send({});
    assert.equal(ok.body.estado, 'APROBADA');
    const otraVez = await request(app).patch(`/api/reservas/${reservaLab.id}/aprobar`).set(auth(tokenAdmin));
    assert.equal(otraVez.status, 409);
  });

  test('el admin rechaza indicando el motivo', async () => {
    const r = (await request(app).post('/api/reservas').set(auth(tokenOtro))
      .send({ espacioId: labId, fecha: '2026-11-29', horaInicio: 8, horaFin: 9, asistentes: 3, motivo: 'Laboratorio libre' })).body;
    assert.equal((await request(app).patch(`/api/reservas/${r.id}/rechazar`).set(auth(tokenAdmin)).send({})).status, 400);
    const res = await request(app).patch(`/api/reservas/${r.id}/rechazar`).set(auth(tokenAdmin)).send({ observacion: 'Mantenimiento de equipos' });
    assert.equal(res.body.estado, 'RECHAZADA');
    assert.equal(res.body.observacion, 'Mantenimiento de equipos');
  });

  test('un usuario no puede cancelar ni ver reservas ajenas', async () => {
    assert.equal((await request(app).patch(`/api/reservas/${reservaSala.id}/cancelar`).set(auth(tokenOtro))).status, 403);
    assert.equal((await request(app).get(`/api/reservas/${reservaSala.id}`).set(auth(tokenOtro))).status, 403);
  });

  test('el dueño cancela su reserva y el horario queda libre', async () => {
    const res = await request(app).patch(`/api/reservas/${reservaSala.id}/cancelar`).set(auth(tokenUsuario));
    assert.equal(res.body.estado, 'CANCELADA');
    const nueva = await request(app).post('/api/reservas').set(auth(tokenOtro))
      .send({ espacioId: salaId, fecha: '2026-11-27', horaInicio: 8, horaFin: 10, asistentes: 2, motivo: 'Aprovecho el espacio' });
    assert.equal(nueva.status, 201);
  });

  test('mis reservas solo devuelve las propias', async () => {
    const res = await request(app).get('/api/reservas/mias').set(auth(tokenUsuario));
    assert.ok(res.body.length >= 2);
    assert.ok(res.body.every((r) => r.usuarioEmail === config.demo.email));
  });

  test('las estadísticas son solo para administradores', async () => {
    assert.equal((await request(app).get('/api/reservas/estadisticas').set(auth(tokenUsuario))).status, 403);
    const res = await request(app).get('/api/reservas/estadisticas').set(auth(tokenAdmin));
    assert.equal(res.status, 200);
    const total = res.body.porEstado.reduce((s, x) => s + x.total, 0);
    assert.ok(total >= 5);
    assert.ok(res.body.porEspacio.find((e) => e.id === labId).horas >= 2);
  });
});
