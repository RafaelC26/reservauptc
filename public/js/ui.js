/** Utilidades de interfaz: escape de HTML, toasts, modales y formato. */

export const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const $ = (sel, raiz = document) => raiz.querySelector(sel);

export function toast(mensaje, tipo = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast--${tipo}`;
  el.textContent = mensaje;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4200);
}

export function erroresHtml(err) {
  const det = Array.isArray(err?.detalles) && err.detalles.length
    ? `<ul>${err.detalles.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>`
    : '';
  return `<div class="errors"><strong>${esc(err?.message || 'Ocurrió un error')}</strong>${det}</div>`;
}

/**
 * Abre un modal. `render(cuerpo, cerrar)` puede enlazar eventos sobre el contenido.
 * Devuelve la función cerrar.
 */
export function modal({ titulo, subtitulo = '', contenido, pie = '', alMontar, alCerrar }) {
  const raiz = $('#modal-root');
  const fondo = document.createElement('div');
  fondo.className = 'modal-backdrop';
  fondo.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal__head">
        <div><h3 id="modal-title">${esc(titulo)}</h3>${subtitulo ? `<p>${esc(subtitulo)}</p>` : ''}</div>
        <button class="icon-btn" data-cerrar aria-label="Cerrar">×</button>
      </div>
      <div class="modal__body">${contenido}</div>
      ${pie ? `<div class="modal__foot">${pie}</div>` : ''}
    </div>`;
  let abierto = true;
  const cerrar = () => {
    if (!abierto) return;
    abierto = false;
    fondo.remove();
    document.removeEventListener('keydown', onKey);
    alCerrar?.();
  };
  const onKey = (e) => e.key === 'Escape' && cerrar();
  fondo.addEventListener('click', (e) => {
    if (e.target === fondo || e.target.closest('[data-cerrar]')) cerrar();
  });
  document.addEventListener('keydown', onKey);
  raiz.append(fondo);
  alMontar?.(fondo.querySelector('.modal'), cerrar);
  fondo.querySelector('input, select, textarea, button:not([data-cerrar])')?.focus();
  return cerrar;
}

export function confirmar(titulo, mensaje, textoBoton = 'Confirmar', clase = 'btn--primary') {
  return new Promise((resolve) => {
    let aceptado = false;
    modal({
      titulo,
      contenido: `<p class="muted">${esc(mensaje)}</p>`,
      pie: `<button class="btn btn--ghost" data-cerrar>Volver</button><button class="btn ${clase}" data-ok>${esc(textoBoton)}</button>`,
      alMontar: (m, cerrar) => {
        const ok = m.querySelector('[data-ok]');
        ok.addEventListener('click', () => { aceptado = true; cerrar(); });
        ok.focus();
      },
      alCerrar: () => resolve(aceptado),
    });
  });
}

const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function fechaLarga(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(a, m - 1, d));
  return `${DIAS[dt.getUTCDay()]} ${d} ${MESES[m - 1]} ${a}`;
}

export const hora = (h) => `${String(h).padStart(2, '0')}:00`;

/** Fecha de hoy en Colombia (AAAA-MM-DD). */
export function hoyColombia(offsetDias = 0) {
  const d = new Date(Date.now() + offsetDias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export const spinner = '<div class="spinner" aria-label="Cargando"></div>';

export function vacio(titulo, texto = '') {
  return `<div class="empty"><strong>${esc(titulo)}</strong>${esc(texto)}</div>`;
}
