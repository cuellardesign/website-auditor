// La web metida en una pantalla de ordenador y en un móvil.
import { h, icono, sinWww, $ } from './util.js';

export const imagen = (id, v) => h`<img src="/informes/${id}/${v.captura}" alt="" draggable="false">`;
/** La captura entera, con todos sus trozos: una web larga no cabe en una sola foto. */
export const seguida = (id, v) => [v.captura, ...(v.resto || [])].map((captura) => imagen(id, { captura }));
export const pantalla = (host, dentro = '', segura = true) => h`<div class="pantalla"><div class="direccion">${icono(segura ? 'candado' : 'abierto')}<span>${sinWww(host)}</span></div><div class="cristal">${dentro}</div></div>`;
export const telefono = (dentro = '') => h`<div class="telefono"><div class="cristal">${dentro}</div></div>`;

/** Al pasar por encima, la captura baja despacio hasta el final. */
export function paseo(caja) {
  const img = $('img', caja);
  if (!img) return;
  const mide = () => { const sobra = Math.max(0, img.offsetHeight - caja.clientHeight); caja.style.setProperty('--baja', `${-sobra}px`); caja.style.setProperty('--tarda', `${Math.min(14, sobra / 190)}s`); };
  if (img.complete) mide(); else img.onload = mide;
}
