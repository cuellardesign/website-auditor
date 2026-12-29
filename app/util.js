// Piezas pequeñas que usan todas las pantallas.

class Crudo {
  constructor(texto) {
    this.texto = texto;
  }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const pinta = (v) => {
  if (Array.isArray(v)) return v.map(pinta).join('');
  if (v instanceof Crudo) return v.texto;
  return v === null || v === undefined || v === false ? '' : String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]);
};
/** HTML con todo escapado: casi todo lo que se enseña lo ha escrito una web ajena. */
export const h = (trozos, ...valores) => new Crudo(trozos.reduce((a, t, i) => a + pinta(valores[i - 1]) + t));
export const pon = (donde, html) => {
  donde.innerHTML = pinta(html);
  return donde;
};

export const quieto = matchMedia('(prefers-reduced-motion: reduce)');
export const $ = (sel, base = document) => base.querySelector(sel);
export const $$ = (sel, base = document) => [...base.querySelectorAll(sel)];

export async function api(metodo, ruta, cuerpo) {
  let r;
  try {
    r = await fetch(ruta, { method: metodo, ...(cuerpo && { body: JSON.stringify(cuerpo), headers: { 'Content-Type': 'application/json' } }) });
  } catch {
    throw new Error('El auditor está apagado. Vuelve a abrirlo.');
  }
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(datos.error || 'Algo ha fallado');
  return datos;
}

/** Cambia de pantalla haciendo que lo que sigue viéndose viaje a su sitio nuevo. */
export function cambia(hacer) {
  if (!document.startViewTransition || quieto.matches || document.hidden) return hacer();
  const t = document.startViewTransition(hacer);
  t.ready.catch(() => {});
  return t.updateCallbackDone;
}

const DIBUJOS = {
  atras: 'M14 6l-6 6 6 6',
  flecha: 'M5 12h14M13 6l6 6-6 6',
  ordenador: 'M3 5h18v11H3zM9 20h6M12 16v4',
  movil: 'M7.5 3h9a1.5 1.5 0 0 1 1.500 1.500v15a1.5 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 6 19.500v-15A1.500 1.500 0 0 1 7.500 3zM11 18h2',
  bien: 'M5 12.500l4.500 4.500L19 7.500',
  quitar: 'M6 6l12 12M18 6L6 18',
  papelera: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13M10.500 11v5M13.500 11v5',
  papel: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  carpeta: 'M3 6h6l2 2.500h10V19H3z',
  baja: 'M12 4v11M7 10.500l5 5 5-5M5 20h14',
  fuera: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  otra: 'M20 11a8 8 0 1 0-2.300 6M20 5v6h-6',
  candado: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  abierto: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200',
  diseno: 'M4 20c0-3 1.500-5 4-5a3 3 0 0 1 3 3c0 2-1.500 3-3.500 3-1.300 0-2.300-.300-3.500-1zM10.500 14L19 4.500a1.400 1.400 0 0 1 2 2L12 15.500',
  velocidad: 'M12 13l4-4M4.500 17a9 9 0 1 1 15 0',
  uso: 'M9 11V5.500a1.500 1.500 0 0 1 3 0V11l5 1.200a2 2 0 0 1 1.500 2.300L17.500 20H10l-4-5.500a1.500 1.500 0 0 1 2.300-1.900L9 13.500',
  google: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13M15.500 15.500L20.500 20.500',
  accesibilidad: 'M12 3.500a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400M4.500 9l5 1.200v4L8 20.500M19.500 9l-5 1.200v4l1.500 6.300M9.500 14.200h5',
  seguridad: 'M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z',
  contacto: 'M6 4h3.500l1.500 4.500-2 1.500a11 11 0 0 0 5 5l1.500-2 4.500 1.500V18a2 2 0 0 1-2.200 2A16 16 0 0 1 4 6.200 2 2 0 0 1 6 4z',
  lapiz: 'M5 19l1-4L16.500 4.500l3 3L9 18zM14 7l3 3',
  duda: 'M9 9.200a3 3 0 1 1 4.200 2.700c-.8.400-1.200 1-1.200 1.900M12 17.300v.1',
};
export const icono = (cual) => new Crudo(`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${DIBUJOS[cual]}"/></svg>`);

export const nota = (n) => (n === null || n === undefined ? '–' : n === 10 ? '10' : n.toFixed(1).replace('.', ','));
export const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const sinWww = (host) => host.replace(/^www\./, '');

const cuando = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
export function hace(fecha) {
  const min = (new Date(fecha) - Date.now()) / 60000;
  if (min > -1) return 'ahora mismo';
  if (min > -60) return cuando.format(Math.round(min), 'minute');
  if (min > -60 * 20) return cuando.format(Math.round(min / 60), 'hour');
  if (min > -60 * 24 * 7) return cuando.format(Math.min(-1, Math.round(min / 1440)), 'day');
  return new Date(fecha).toLocaleDateString('es', { day: 'numeric', month: 'long', ...(new Date(fecha).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
}
