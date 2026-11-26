/** Cliente HTTP de la API REST. Adjunta el token JWT y normaliza errores. */
const CLAVE_TOKEN = 'reservauptc.token';

export class ApiError extends Error {
  constructor(status, cuerpo) {
    super(cuerpo?.error || `Error ${status}`);
    this.status = status;
    this.detalles = cuerpo?.detalles;
  }
}

export const sesion = {
  get token() { return localStorage.getItem(CLAVE_TOKEN); },
  set token(t) { t ? localStorage.setItem(CLAVE_TOKEN, t) : localStorage.removeItem(CLAVE_TOKEN); },
  usuario: null,
};

let alExpirar = () => {};
export function onSesionExpirada(fn) { alExpirar = fn; }

async function peticion(metodo, ruta, cuerpo) {
  const headers = { Accept: 'application/json' };
  if (cuerpo !== undefined) headers['Content-Type'] = 'application/json';
  if (sesion.token) headers.Authorization = `Bearer ${sesion.token}`;

  const res = await fetch(`/api${ruta}`, {
    method: metodo,
    headers,
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && sesion.token && !ruta.startsWith('/auth/login')) alExpirar();
    throw new ApiError(res.status, datos);
  }
  return datos;
}

const qs = (obj) => {
  const p = new URLSearchParams(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const api = {
  login: (email, password) => peticion('POST', '/auth/login', { email, password }),
  registrar: (datos) => peticion('POST', '/auth/register', datos),
  yo: () => peticion('GET', '/auth/me'),

  espacios: (filtros = {}) => peticion('GET', `/espacios${qs(filtros)}`),
  crearEspacio: (datos) => peticion('POST', '/espacios', datos),
  actualizarEspacio: (id, datos) => peticion('PUT', `/espacios/${id}`, datos),
  desactivarEspacio: (id) => peticion('DELETE', `/espacios/${id}`),
  disponibilidad: (id, fecha) => peticion('GET', `/espacios/${id}/disponibilidad${qs({ fecha })}`),

  misReservas: () => peticion('GET', '/reservas/mias'),
  reservas: (filtros = {}) => peticion('GET', `/reservas${qs(filtros)}`),
  crearReserva: (datos) => peticion('POST', '/reservas', datos),
  cancelarReserva: (id) => peticion('PATCH', `/reservas/${id}/cancelar`),
  aprobarReserva: (id, observacion) => peticion('PATCH', `/reservas/${id}/aprobar`, { observacion }),
  rechazarReserva: (id, observacion) => peticion('PATCH', `/reservas/${id}/rechazar`, { observacion }),
  estadisticas: () => peticion('GET', '/reservas/estadisticas'),
};
