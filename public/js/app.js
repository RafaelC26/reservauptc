import { api, sesion, onSesionExpirada } from './api.js';
import { $, esc, toast, modal, confirmar, erroresHtml, fechaLarga, hora, hoyColombia, spinner, vacio } from './ui.js';

const MAX_HORAS = 4;
const DEMO = {
  estudiante: { email: 'estudiante@uptc.edu.co', password: 'Estudiante2026*' },
  admin: { email: 'admin@uptc.edu.co', password: '' },
};

const esAdmin = () => sesion.usuario?.rol === 'ADMIN';

/* =========================================================
 *  Autenticación
 * ========================================================= */
function mostrarAuth() {
  $('#vista-app').hidden = true;
  $('#vista-auth').hidden = false;
  $('#form-login [name=email]').focus();
}

async function entrar(token, usuario) {
  sesion.token = token;
  sesion.usuario = usuario;
  $('#vista-auth').hidden = true;
  $('#vista-app').hidden = false;
  $('#user-nombre').textContent = usuario.nombre;
  $('#user-rol').textContent = usuario.rol === 'ADMIN' ? 'Administrador' : 'Usuario';
  $('#user-avatar').textContent = usuario.nombre.trim().charAt(0).toUpperCase();
  if (!location.hash || location.hash === '#/') history.replaceState(null, '', '#/espacios');
  await router();
}

function salir(mensaje) {
  sesion.token = null;
  sesion.usuario = null;
  $('#modal-root').innerHTML = '';
  history.replaceState(null, '', '#/');
  mostrarAuth();
  if (mensaje) toast(mensaje);
}

function enlazarAuth() {
  document.querySelectorAll('[data-auth-tab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-auth-tab]').forEach((t) => t.classList.toggle('is-active', t === tab));
      $('#form-login').hidden = tab.dataset.authTab !== 'login';
      $('#form-registro').hidden = tab.dataset.authTab !== 'registro';
    }),
  );

  document.querySelectorAll('[data-demo]').forEach((b) =>
    b.addEventListener('click', () => {
      const d = DEMO[b.dataset.demo];
      $('#form-login [name=email]').value = d.email;
      $('#form-login [name=password]').value = d.password;
      $(d.password ? '#form-login button[type=submit]' : '#form-login [name=password]').focus();
    }),
  );

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const btn = f.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const { token, usuario } = await api.login(f.email.value, f.password.value);
      f.reset();
      await entrar(token, usuario);
      toast(`¡Hola, ${usuario.nombre}!`, 'ok');
    } catch (err) {
      toast(err.message, 'bad');
    } finally {
      btn.disabled = false;
    }
  });

  $('#form-registro').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    const btn = f.querySelector('[type=submit]');
    btn.disabled = true;
    try {
      const { token, usuario } = await api.registrar({ nombre: f.nombre.value, email: f.email.value, password: f.password.value });
      f.reset();
      await entrar(token, usuario);
      toast('Cuenta creada correctamente', 'ok');
    } catch (err) {
      toast(err.detalles?.join(' · ') || err.message, 'bad');
    } finally {
      btn.disabled = false;
    }
  });

  $('#btn-salir').addEventListener('click', () => salir('Sesión cerrada'));
  onSesionExpirada(() => salir('Su sesión expiró, inicie sesión de nuevo'));
}

/* =========================================================
 *  Enrutador (hash)
 * ========================================================= */
const RUTAS = {
  '/espacios': { titulo: 'Espacios', vista: vistaEspacios },
  '/mis-reservas': { titulo: 'Mis reservas', vista: vistaMisReservas },
  '/solicitudes': { titulo: 'Solicitudes', vista: vistaSolicitudes, admin: true },
  '/gestion': { titulo: 'Gestión de espacios', vista: vistaGestion, admin: true },
  '/estadisticas': { titulo: 'Estadísticas', vista: vistaEstadisticas, admin: true },
};

async function pintarNav(actual) {
  let pendientes = 0;
  if (esAdmin()) {
    try { pendientes = (await api.reservas({ estado: 'PENDIENTE' })).length; } catch { /* sin badge */ }
  }
  $('#nav').innerHTML = Object.entries(RUTAS)
    .filter(([, r]) => !r.admin || esAdmin())
    .map(([ruta, r]) => {
      const badge = ruta === '/solicitudes' && pendientes ? `<span class="badge">${pendientes}</span>` : '';
      return `<a href="#${ruta}" class="${ruta === actual ? 'is-active' : ''}">${esc(r.titulo)}${badge}</a>`;
    })
    .join('');
}

async function router() {
  if (!sesion.usuario) return;
  let ruta = location.hash.slice(1) || '/espacios';
  if (!RUTAS[ruta] || (RUTAS[ruta].admin && !esAdmin())) ruta = '/espacios';
  document.title = `${RUTAS[ruta].titulo} · ReservaUPTC`;
  pintarNav(ruta);
  const main = $('#main');
  main.innerHTML = spinner;
  try {
    await RUTAS[ruta].vista(main);
  } catch (err) {
    if (err.status !== 401) main.innerHTML = erroresHtml(err);
  }
}

const refrescar = () => router();

/* =========================================================
 *  Vista: catálogo de espacios
 * ========================================================= */
let filtrosEspacios = { texto: '', tipo: '', capacidadMin: '' };

async function vistaEspacios(main) {
  main.innerHTML = `
    <div class="page-head">
      <div><h2>Espacios disponibles</h2><p>Busca un espacio, revisa su disponibilidad y resérvalo.</p></div>
    </div>
    <form class="card filters" id="filtros">
      <input type="search" name="texto" placeholder="Buscar por nombre o ubicación…" value="${esc(filtrosEspacios.texto)}" />
      <select name="tipo">
        <option value="">Todos los tipos</option>
        ${['SALA', 'LABORATORIO', 'AUDITORIO'].map((t) => `<option ${filtrosEspacios.tipo === t ? 'selected' : ''} value="${t}">${t[0] + t.slice(1).toLowerCase()}</option>`).join('')}
      </select>
      <input type="number" name="capacidadMin" min="1" placeholder="Capacidad mín." value="${esc(filtrosEspacios.capacidadMin)}" />
    </form>
    <div id="lista-espacios">${spinner}</div>`;

  const form = $('#filtros');
  let t;
  const aplicar = () => {
    filtrosEspacios = Object.fromEntries(new FormData(form));
    clearTimeout(t);
    t = setTimeout(cargar, 250);
  };
  form.addEventListener('input', aplicar);
  form.addEventListener('submit', (e) => e.preventDefault());

  async function cargar() {
    const cont = $('#lista-espacios');
    if (!cont) return;
    try {
      const espacios = await api.espacios(filtrosEspacios);
      cont.innerHTML = espacios.length
        ? `<div class="grid">${espacios.map(tarjetaEspacio).join('')}</div>`
        : `<div class="card">${vacio('No hay espacios que coincidan', 'Prueba con otros filtros.')}</div>`;
      cont.querySelectorAll('[data-reservar]').forEach((b) =>
        b.addEventListener('click', () => abrirReserva(espacios.find((x) => x.id === Number(b.dataset.reservar)))),
      );
    } catch (err) {
      cont.innerHTML = erroresHtml(err);
    }
  }
  await cargar();
}

function tarjetaEspacio(e) {
  return `
    <article class="card space">
      <div class="space__top">
        <span class="tag tag--${e.tipo}">${esc(e.tipo)}</span>
        ${e.requiereAprobacion ? '<span class="space__note">Requiere aprobación</span>' : ''}
      </div>
      <h3>${esc(e.nombre)}</h3>
      <div class="space__meta">
        <span>👥 Capacidad: <strong>${e.capacidad}</strong> personas</span>
        <span>📍 ${esc(e.ubicacion)}</span>
      </div>
      <div class="space__res">${e.recursos.map((r) => `<span class="tag">${esc(r)}</span>`).join('')}</div>
      <div class="space__foot">
        <span></span>
        <button class="btn btn--accent btn--sm" data-reservar="${e.id}">Ver disponibilidad</button>
      </div>
    </article>`;
}

/* ---------- Modal de reserva ---------- */
function abrirReserva(espacio) {
  const estado = { fecha: hoyColombia(), franjas: [], inicio: null, fin: null };

  modal({
    titulo: espacio.nombre,
    subtitulo: `${espacio.ubicacion} · Capacidad ${espacio.capacidad}${espacio.requiereAprobacion ? ' · Requiere aprobación del administrador' : ''}`,
    contenido: `
      <form id="form-reserva" class="form" novalidate>
        <label class="field">Fecha
          <input type="date" name="fecha" required value="${estado.fecha}" min="${hoyColombia()}" max="${hoyColombia(60)}" />
        </label>
        <div class="field">Selecciona el horario <small>Haz clic en la hora de inicio y luego en la última hora (máx. ${MAX_HORAS} h).</small>
          <div class="slots" id="slots">${spinner}</div>
          <div class="legend">
            <span><i style="background:#fff;border:1px solid var(--line)"></i>Libre</span>
            <span><i style="background:var(--navy)"></i>Seleccionado</span>
            <span><i style="background:var(--warn-bg)"></i>Pendiente</span>
            <span><i style="background:var(--bad-bg)"></i>Ocupado</span>
            <span><i style="background:var(--muted-bg)"></i>No disponible</span>
          </div>
        </div>
        <div class="summary" id="resumen">Aún no has seleccionado un horario.</div>
        <div class="row">
          <label class="field">Asistentes
            <input type="number" name="asistentes" min="1" max="${espacio.capacidad}" value="1" required />
          </label>
          <label class="field">Motivo
            <input name="motivo" maxlength="255" placeholder="Ej: Sustentación proyecto final" required />
          </label>
        </div>
        <div id="errores-reserva"></div>
      </form>`,
    pie: '<button class="btn btn--ghost" data-cerrar>Cancelar</button><button class="btn btn--primary" id="btn-confirmar" disabled>Confirmar reserva</button>',
    alMontar: (m, cerrar) => {
      const form = m.querySelector('#form-reserva');
      const btn = m.querySelector('#btn-confirmar');

      const pintar = () => {
        m.querySelector('#slots').innerHTML = estado.franjas
          .map((f) => {
            const sel = estado.inicio !== null && f.hora >= estado.inicio && f.hora < estado.fin;
            const etiqueta = { LIBRE: 'libre', OCUPADA: 'ocupado', PENDIENTE: 'pendiente', NO_DISPONIBLE: 'pasado' }[f.estado];
            return `<button type="button" class="slot slot--${f.estado} ${sel ? 'is-selected' : ''}" data-hora="${f.hora}"
              ${f.estado !== 'LIBRE' ? 'disabled' : ''}>${hora(f.hora)}<small>${etiqueta}</small></button>`;
          })
          .join('');
        const ok = estado.inicio !== null;
        btn.disabled = !ok;
        m.querySelector('#resumen').innerHTML = ok
          ? `<strong>${fechaLarga(estado.fecha)}</strong> de <strong>${hora(estado.inicio)}</strong> a <strong>${hora(estado.fin)}</strong> · ${estado.fin - estado.inicio} h`
          : 'Aún no has seleccionado un horario.';
      };

      const cargar = async () => {
        estado.inicio = estado.fin = null;
        m.querySelector('#slots').innerHTML = spinner;
        try {
          const d = await api.disponibilidad(espacio.id, estado.fecha);
          estado.franjas = d.franjas;
          pintar();
        } catch (err) {
          m.querySelector('#slots').innerHTML = erroresHtml(err);
        }
      };

      m.querySelector('#slots').addEventListener('click', (e) => {
        const b = e.target.closest('[data-hora]');
        if (!b || b.disabled) return;
        const h = Number(b.dataset.hora);
        const libreEntre = (a, z) => estado.franjas.filter((f) => f.hora >= a && f.hora <= z).every((f) => f.estado === 'LIBRE');
        const extendible = estado.inicio !== null && estado.fin - estado.inicio === 1 && h > estado.inicio
          && h + 1 - estado.inicio <= MAX_HORAS && libreEntre(estado.inicio, h);
        if (extendible) estado.fin = h + 1;
        else if (estado.inicio === h && estado.fin === h + 1) estado.inicio = estado.fin = null;
        else { estado.inicio = h; estado.fin = h + 1; }
        pintar();
      });

      form.fecha.addEventListener('change', () => {
        if (!form.fecha.value) return;
        estado.fecha = form.fecha.value;
        cargar();
      });

      btn.addEventListener('click', async () => {
        btn.disabled = true;
        m.querySelector('#errores-reserva').innerHTML = '';
        try {
          const r = await api.crearReserva({
            espacioId: espacio.id,
            fecha: estado.fecha,
            horaInicio: estado.inicio,
            horaFin: estado.fin,
            asistentes: Number(form.asistentes.value),
            motivo: form.motivo.value,
          });
          cerrar();
          toast(r.estado === 'APROBADA' ? '¡Reserva confirmada!' : 'Solicitud enviada, queda pendiente de aprobación', 'ok');
          if (esAdmin()) pintarNav(location.hash.slice(1));
        } catch (err) {
          m.querySelector('#errores-reserva').innerHTML = erroresHtml(err);
          if (err.status === 409) cargar();
          btn.disabled = false;
        }
      });

      cargar();
    },
  });
}

/* =========================================================
 *  Vista: mis reservas
 * ========================================================= */
async function vistaMisReservas(main) {
  const reservas = await api.misReservas();
  const hoy = hoyColombia();
  const proximas = reservas.filter((r) => r.fecha >= hoy && ['PENDIENTE', 'APROBADA'].includes(r.estado)).reverse();
  const historial = reservas.filter((r) => !proximas.includes(r));

  main.innerHTML = `
    <div class="page-head">
      <div><h2>Mis reservas</h2><p>Consulta el estado de tus reservas y cancélalas si ya no las necesitas.</p></div>
      <a class="btn btn--accent" href="#/espacios">+ Nueva reserva</a>
    </div>
    <h3 class="section-title">Próximas (${proximas.length})</h3>
    <div class="card table-wrap">${tablaReservas(proximas, { cancelar: true }) || vacio('No tienes reservas próximas', 'Ve a Espacios para crear una.')}</div>
    <h3 class="section-title">Historial (${historial.length})</h3>
    <div class="card table-wrap">${tablaReservas(historial) || vacio('Sin historial todavía')}</div>`;

  main.querySelectorAll('[data-cancelar]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!(await confirmar('Cancelar reserva', '¿Seguro que deseas cancelar esta reserva? El horario quedará libre para otros usuarios.', 'Sí, cancelar', 'btn--bad'))) return;
      try {
        await api.cancelarReserva(b.dataset.cancelar);
        toast('Reserva cancelada', 'ok');
        refrescar();
      } catch (err) {
        toast(err.message, 'bad');
      }
    }),
  );
}

function tablaReservas(lista, { cancelar = false, admin = false } = {}) {
  if (!lista.length) return '';
  return `
    <table>
      <thead><tr>
        <th>Fecha y hora</th><th>Espacio</th>${admin ? '<th>Solicitante</th>' : ''}
        <th class="hide-sm">Motivo</th><th>Estado</th><th></th>
      </tr></thead>
      <tbody>
        ${lista.map((r) => `
          <tr>
            <td><strong>${fechaLarga(r.fecha)}</strong><span class="sub">${hora(r.horaInicio)} – ${hora(r.horaFin)}</span></td>
            <td>${esc(r.espacioNombre)}<span class="sub">${r.asistentes} asistentes</span></td>
            ${admin ? `<td>${esc(r.usuarioNombre)}<span class="sub">${esc(r.usuarioEmail)}</span></td>` : ''}
            <td class="hide-sm">${esc(r.motivo)}${r.observacion ? `<span class="sub">Obs: ${esc(r.observacion)}</span>` : ''}</td>
            <td><span class="estado estado--${r.estado}">${r.estado}</span></td>
            <td><div class="actions">
              ${admin && r.estado === 'PENDIENTE' ? `
                <button class="btn btn--ok btn--sm" data-aprobar="${r.id}">Aprobar</button>
                <button class="btn btn--bad btn--sm" data-rechazar="${r.id}">Rechazar</button>` : ''}
              ${(cancelar || admin) && ['PENDIENTE', 'APROBADA'].includes(r.estado) && r.fecha >= hoyColombia()
                ? `<button class="btn btn--ghost btn--sm" data-cancelar="${r.id}">Cancelar</button>` : ''}
            </div></td>
          </tr>`).join('')}
      </tbody>
    </table>`;
}

/* =========================================================
 *  Vista (admin): solicitudes / todas las reservas
 * ========================================================= */
let filtroSolicitudes = { estado: 'PENDIENTE', fecha: '' };

async function vistaSolicitudes(main) {
  main.innerHTML = `
    <div class="page-head">
      <div><h2>Solicitudes y reservas</h2><p>Aprueba o rechaza solicitudes de espacios que requieren autorización.</p></div>
    </div>
    <form class="card filters" id="filtros-sol">
      <select name="estado">
        <option value="">Todos los estados</option>
        ${['PENDIENTE', 'APROBADA', 'RECHAZADA', 'CANCELADA'].map((e) => `<option ${filtroSolicitudes.estado === e ? 'selected' : ''}>${e}</option>`).join('')}
      </select>
      <input type="date" name="fecha" value="${esc(filtroSolicitudes.fecha)}" />
    </form>
    <div class="card table-wrap" id="tabla-sol">${spinner}</div>`;

  const form = $('#filtros-sol');
  form.addEventListener('change', () => {
    filtroSolicitudes = Object.fromEntries(new FormData(form));
    cargar();
  });

  async function cargar() {
    const cont = $('#tabla-sol');
    const lista = await api.reservas(filtroSolicitudes);
    cont.innerHTML = tablaReservas(lista, { admin: true }) || vacio('No hay reservas con esos filtros');

    cont.querySelectorAll('[data-aprobar]').forEach((b) => b.addEventListener('click', async () => {
      try {
        await api.aprobarReserva(b.dataset.aprobar);
        toast('Reserva aprobada', 'ok');
        cargar(); pintarNav('/solicitudes');
      } catch (err) { toast(err.message, 'bad'); }
    }));

    cont.querySelectorAll('[data-rechazar]').forEach((b) => b.addEventListener('click', () => {
      modal({
        titulo: 'Rechazar solicitud',
        subtitulo: 'El solicitante verá este motivo en su historial.',
        contenido: '<label class="field">Motivo del rechazo<textarea name="obs" maxlength="255" placeholder="Ej: El espacio estará en mantenimiento"></textarea></label><div data-err></div>',
        pie: '<button class="btn btn--ghost" data-cerrar>Volver</button><button class="btn btn--bad" data-ok>Rechazar</button>',
        alMontar: (m, cerrar) => m.querySelector('[data-ok]').addEventListener('click', async () => {
          try {
            await api.rechazarReserva(b.dataset.rechazar, m.querySelector('[name=obs]').value);
            cerrar(); toast('Solicitud rechazada', 'ok');
            cargar(); pintarNav('/solicitudes');
          } catch (err) { m.querySelector('[data-err]').innerHTML = erroresHtml(err); }
        }),
      });
    }));

    cont.querySelectorAll('[data-cancelar]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await confirmar('Cancelar reserva', 'Se cancelará la reserva de este usuario.', 'Sí, cancelar', 'btn--bad'))) return;
      try { await api.cancelarReserva(b.dataset.cancelar); toast('Reserva cancelada', 'ok'); cargar(); }
      catch (err) { toast(err.message, 'bad'); }
    }));
  }
  await cargar();
}

/* =========================================================
 *  Vista (admin): gestión de espacios
 * ========================================================= */
async function vistaGestion(main) {
  const espacios = await api.espacios({ incluirInactivos: true });
  main.innerHTML = `
    <div class="page-head">
      <div><h2>Gestión de espacios</h2><p>Crea, edita o desactiva los espacios que se pueden reservar.</p></div>
      <button class="btn btn--accent" id="btn-nuevo">+ Nuevo espacio</button>
    </div>
    <div class="card table-wrap">
      ${espacios.length ? `<table>
        <thead><tr><th>Nombre</th><th>Tipo</th><th>Capacidad</th><th class="hide-sm">Ubicación</th><th>Estado</th><th></th></tr></thead>
        <tbody>${espacios.map((e) => `
          <tr>
            <td><strong>${esc(e.nombre)}</strong>${e.requiereAprobacion ? '<span class="sub">Requiere aprobación</span>' : ''}</td>
            <td><span class="tag tag--${e.tipo}">${e.tipo}</span></td>
            <td>${e.capacidad}</td>
            <td class="hide-sm">${esc(e.ubicacion)}</td>
            <td>${e.activo ? '<span class="estado estado--APROBADA">ACTIVO</span>' : '<span class="estado estado--CANCELADA">INACTIVO</span>'}</td>
            <td><div class="actions">
              <button class="btn btn--ghost btn--sm" data-editar="${e.id}">Editar</button>
              ${e.activo ? `<button class="btn btn--bad btn--sm" data-desactivar="${e.id}">Desactivar</button>` : ''}
            </div></td>
          </tr>`).join('')}</tbody></table>` : vacio('No hay espacios registrados')}
    </div>`;

  $('#btn-nuevo').addEventListener('click', () => formularioEspacio());
  main.querySelectorAll('[data-editar]').forEach((b) =>
    b.addEventListener('click', () => formularioEspacio(espacios.find((e) => e.id === Number(b.dataset.editar)))));
  main.querySelectorAll('[data-desactivar]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (!(await confirmar('Desactivar espacio', 'El espacio dejará de aparecer para reservar. Su historial se conserva.', 'Desactivar', 'btn--bad'))) return;
      try { await api.desactivarEspacio(b.dataset.desactivar); toast('Espacio desactivado', 'ok'); refrescar(); }
      catch (err) { toast(err.message, 'bad'); }
    }));
}

function formularioEspacio(e = null) {
  modal({
    titulo: e ? 'Editar espacio' : 'Nuevo espacio',
    contenido: `
      <form class="form" id="form-espacio" novalidate>
        <label class="field">Nombre<input name="nombre" required value="${esc(e?.nombre ?? '')}" /></label>
        <div class="row">
          <label class="field">Tipo
            <select name="tipo">${['SALA', 'LABORATORIO', 'AUDITORIO'].map((t) => `<option ${e?.tipo === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
          </label>
          <label class="field">Capacidad<input name="capacidad" type="number" min="1" required value="${e?.capacidad ?? ''}" /></label>
        </div>
        <label class="field">Ubicación<input name="ubicacion" required value="${esc(e?.ubicacion ?? '')}" /></label>
        <label class="field">Recursos <small>Separados por coma</small><input name="recursos" value="${esc(e?.recursos.join(', ') ?? '')}" /></label>
        <label class="check"><input type="checkbox" name="requiereAprobacion" ${e?.requiereAprobacion ? 'checked' : ''} /> Las reservas requieren aprobación del administrador</label>
        ${e ? `<label class="check"><input type="checkbox" name="activo" ${e.activo ? 'checked' : ''} /> Espacio activo</label>` : ''}
        <div data-err></div>
      </form>`,
    pie: `<button class="btn btn--ghost" data-cerrar>Cancelar</button><button class="btn btn--primary" data-ok>${e ? 'Guardar cambios' : 'Crear espacio'}</button>`,
    alMontar: (m, cerrar) => m.querySelector('[data-ok]').addEventListener('click', async () => {
      const f = m.querySelector('#form-espacio');
      const datos = {
        nombre: f.nombre.value,
        tipo: f.tipo.value,
        capacidad: Number(f.capacidad.value),
        ubicacion: f.ubicacion.value,
        recursos: f.recursos.value,
        requiereAprobacion: f.requiereAprobacion.checked,
      };
      if (e) datos.activo = f.activo.checked;
      try {
        if (e) await api.actualizarEspacio(e.id, datos);
        else await api.crearEspacio(datos);
        cerrar();
        toast(e ? 'Espacio actualizado' : 'Espacio creado', 'ok');
        refrescar();
      } catch (err) {
        m.querySelector('[data-err]').innerHTML = erroresHtml(err);
      }
    }),
  });
}

/* =========================================================
 *  Vista (admin): estadísticas
 * ========================================================= */
async function vistaEstadisticas(main) {
  const { porEstado, porEspacio } = await api.estadisticas();
  const total = porEstado.reduce((s, x) => s + x.total, 0);
  const n = (estado) => porEstado.find((x) => x.estado === estado)?.total ?? 0;
  const maxHoras = Math.max(1, ...porEspacio.map((e) => e.horas));

  main.innerHTML = `
    <div class="page-head"><div><h2>Estadísticas de uso</h2><p>Resumen de reservas y ocupación por espacio.</p></div></div>
    <div class="kpis">
      <div class="card kpi"><small>Total reservas</small><strong>${total}</strong></div>
      ${['APROBADA', 'PENDIENTE', 'RECHAZADA', 'CANCELADA'].map((e) =>
        `<div class="card kpi kpi--${e}"><small>${e.toLowerCase()}s</small><strong>${n(e)}</strong></div>`).join('')}
    </div>
    <h3 class="section-title">Horas reservadas por espacio (activas)</h3>
    <div class="card bars">
      ${porEspacio.map((e) => `
        <div class="bar">
          <span>${esc(e.nombre)}</span>
          <div class="bar__track"><div class="bar__fill" data-w="${(e.horas / maxHoras) * 100}"></div></div>
          <span class="bar__val">${e.horas} h</span>
        </div>`).join('') || vacio('Sin datos')}
    </div>`;
  requestAnimationFrame(() =>
    main.querySelectorAll('.bar__fill').forEach((b) => { b.style.width = `${b.dataset.w}%`; }));
}

/* =========================================================
 *  Arranque
 * ========================================================= */
async function iniciar() {
  enlazarAuth();
  window.addEventListener('hashchange', router);
  if (!sesion.token) return mostrarAuth();
  try {
    const { usuario } = await api.yo();
    await entrar(sesion.token, usuario);
  } catch {
    salir();
  }
}

iniciar();
