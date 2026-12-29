// La regla graduada del auditor. Mide de 0 a 10 y la aguja dorada dice dónde cae la web.
import { h, $, $$, nota, quieto } from './util.js';

const TRAMOS = [[0, 5, 'suspenso', 'Suspenso'], [5, 7, 'aprobado', 'Aprobado'], [7, 9, 'notable', 'Notable'], [9, 10, 'sobresaliente', 'Sobresaliente']];
export const tramoDe = (n) => (n === null || n === undefined ? 'nada' : TRAMOS.findLast(([desde]) => n >= desde)[2]);

export const aguja = h`<svg class="aguja" viewBox="0 0 24 20" aria-hidden="true"><path d="M3.500 1.500h17a2 2 0 0 1 1.700 3l-8.500 13.500a2 2 0 0 1-3.400 0L1.800 4.500a2 2 0 0 1 1.700-3z"/></svg>`;

const clase = (i, cada) => (i % cada === 0 ? 'mayor' : i % (cada / 2) === 0 ? 'media' : '');

/** La pequeña, para ir junto a una nota. `paso`: cuánto vale cada raya. */
export const reglita = (valor, paso = 0.5) => h`<span class="regla ${tramoDe(valor)}" style="--v:${(valor ?? 0) / 10}"><span class="rayas">${Array.from({ length: 10 / paso + 1 }, (_, i) => h`<i class="${clase(i, paso < 0.5 ? 1 / paso : 10)} ${valor !== null && i * paso <= valor && 'hecha'}" style="--x:${(i * paso) / 10}"></i>`)}</span>${valor !== null && aguja}</span>`;

/** La grande: una raya por décima, los números y lo que se llama cada tramo. */
export const reglon = () => h`<div class="regla grande">
  <div class="rayas">${Array.from({ length: 101 }, (_, i) => h`<i class="${clase(i, 10)} ${TRAMOS.findLast(([d]) => i / 10 >= d)[2]}" style="--x:${i / 100};--n:${i}"></i>`)}</div>
  <div class="numeros">${Array.from({ length: 11 }, (_, i) => h`<b style="--x:${i / 10}">${i}</b>`)}</div>
  <div class="tramos">${TRAMOS.map(([a, b, c, nombre]) => h`<span class="${c}" style="--x:${a / 10};--l:${(b - a) / 10}">${nombre}</span>`)}</div>
  <p class="leida" aria-hidden="true"></p>
</div>`;

/** Al pasar el ratón, las rayas se levantan y se lee a cuántas webs gana cada nota. `fila`: las notas de las webs medidas. */
export function sePuedeLeer(el, fila) {
  const rayas = $$('.rayas i', el), leida = $('.leida', el), base = $('.rayas', el);
  base.onpointermove = (e) => {
    const r = base.getBoundingClientRect(), x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), n = Math.round(x * 100) / 10;
    rayas.forEach((raya, i) => raya.style.setProperty('--sube', Math.exp(-(((i / 100 - x) * 26) ** 2)).toFixed(3)));
    const gana = Math.min(99, Math.floor((fila.filter((y) => y < n).length / fila.length) * 100));
    leida.textContent = n === 10 ? 'Un 10 no lo saca nadie' : gana ? `Un ${nota(n)}: mejor que ${gana} de cada 100 webs medidas` : `Un ${nota(n)}: todas las medidas son mejores`;
    leida.style.setProperty('--x', x);
    el.classList.add('leyendo');
  };
  base.onpointerleave = () => { rayas.forEach((raya) => raya.style.removeProperty('--sube')); el.classList.remove('leyendo'); };
}

/** La nota sube contando desde cero y cambia de color al cruzar cada tramo. */
export function cuentaHasta(el, valor, ms = 1100) {
  const pinta = (v) => { el.textContent = nota(v); el.className = `cifra ${tramoDe(v)}`; };
  if (quieto.matches || document.hidden) return pinta(valor);
  const t0 = performance.now();
  const paso = (t) => {
    const p = Math.min(1, Math.max(0, (t - t0) / ms));
    pinta(p === 1 ? valor : Math.round(valor * (1 - (1 - p) ** 3.4) * 10) / 10);
    if (p < 1 && el.isConnected) requestAnimationFrame(paso);
  };
  paso(t0);
}
