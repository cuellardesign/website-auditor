// Lo que se ve mientras audita: el ordenador y el móvil van, por turnos, a cada fallo que aparece.
// Cada aparato lleva su propia cámara. Si no hay fallos que enseñar, baja por la web como quien la lee.
import { h, pon, $, $$, quieto } from './util.js';
import { seguida } from './aparatos.js';

const VIAJE = 1100, PARADA = 2100;
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const entre = (n, a, b) => Math.max(a, Math.min(b, n));
/** Alturas por las que pasa cada columna mientras no hay web que enseñar. */
const ALTURAS = [[0.42, 0.66, 0.5], [0.7, 0.48, 0.8], [0.55, 0.82, 0.62], [0.34, 0.58, 0.44], [0.64, 0.4, 0.74], [0.5, 0.72, 0.36], [0.76, 0.56, 0.68]];

/** Las alturas de la web en las que hay algo que ver, de pantalla en pantalla: los huecos lisos se saltan. */
function escalones(rollo, vista, cristal) {
  const H = cristal.clientHeight, s = cristal.clientWidth / vista.ancho, fondo = Math.max(0, vista.alto * s - H);
  // La web en pequeño: 48 puntos de ancho y uno de alto por cada 16 suyos.
  const FINO = 16, ANCHO = 48, alto = Math.max(1, Math.round(vista.alto / FINO)), lienzo = document.createElement('canvas');
  lienzo.width = ANCHO;
  lienzo.height = alto;
  const c = lienzo.getContext('2d', { willReadFrequently: true });
  let hasta = 0;
  for (const img of $$('img', rollo)) {
    const a = ((img.naturalHeight / img.naturalWidth) * vista.ancho) / FINO;
    c.drawImage(img, 0, hasta, ANCHO, a);
    hasta += a;
  }
  const { data } = c.getImageData(0, 0, ANCHO, alto);
  const conAlgo = Array.from({ length: alto }, (_, fila) => {
    let min = 255, max = 0;
    for (let i = fila * ANCHO * 4; i < (fila + 1) * ANCHO * 4; i += 4) { const l = data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1; min = Math.min(min, l); max = Math.max(max, l); }
    return max - min > 14;
  });
  const lleno = (y) => { const trozo = conAlgo.slice(Math.floor(y / s / FINO), Math.ceil((y + H) / s / FINO)); return trozo.filter(Boolean).length / (trozo.length || 1); };
  const sitios = [];
  for (let y = 0; y <= fondo; y += H * 0.1) if (lleno(y) > 0.55 && (!sitios.length || y - sitios.at(-1) >= H * 0.7)) sitios.push(y);
  return sitios;
}

export class Recorrido {
  /** `alMirar` recibe el fallo que se está enseñando, o null. */
  constructor(cristales, alMirar) {
    this.alMirar = alMirar;
    this.vivo = true;
    this.aparatos = Object.fromEntries(Object.entries(cristales).map(([cual, cristal]) => [cual, { cual, cristal, paradas: [], paso: 0 }]));
    this.busca(this.aparatos.escritorio, 7);
    this.anda();
  }

  para() { this.vivo = false; }

  /** Mientras no hay web que enseñar, las columnas suben y bajan buscando su altura. */
  busca({ cristal }, cuantas) {
    pon(cristal, h`<div class="tapas">${ALTURAS.slice(0, cuantas).map(() => h`<i></i>`)}</div>`);
    if (!quieto.matches) $$('i', cristal).forEach((c, i) => c.animate([...ALTURAS[i], ALTURAS[i][0]].map((a) => ({ translate: `0 ${(1 - a) * 100}%` })), { duration: 5200 + i * 330, iterations: Infinity, easing: 'cubic-bezier(0.6, 0, 0.3, 1)' }));
  }

  /** Al móvil le toca: se enciende. */
  enciende() {
    const caja = this.aparatos.movil.cristal.parentElement;
    if (caja.classList.contains('encendido')) return;
    caja.classList.add('encendido');
    this.busca(this.aparatos.movil, 3);
  }

  tiene(cual) { return !!this.aparatos[cual].vista; }

  /** Ha llegado la captura de un aparato. */
  async llega(cual, id, vista) {
    const ap = this.aparatos[cual];
    ap.vista = vista;
    const rollo = document.createElement('div');
    rollo.className = 'rollo';
    rollo.style.aspectRatio = `${vista.ancho} / ${vista.alto}`;
    pon(rollo, seguida(id, vista));
    await Promise.all($$('img', rollo).map((i) => i.decode().catch(() => {})));
    if (cual === 'movil') this.enciende();
    const tapas = $('.tapas', ap.cristal);
    if (tapas && !quieto.matches) {
      // Las columnas suben hasta taparlo todo y se recogen hacia arriba, una detrás de otra: detrás está la web.
      const cierra = $$('i', tapas).map((c, i) => { const y = getComputedStyle(c).translate; c.getAnimations().forEach((a) => a.cancel()); return c.animate([{ translate: y }, { translate: '0 0' }], { duration: 420, delay: i * 25, easing: 'cubic-bezier(0.5, 0, 0, 1)', fill: 'both' }).finished; });
      await Promise.all(cierra);
      ap.cristal.prepend(rollo);
      tapas.classList.add('abre');
      const abre = $$('i', tapas).map((c, i) => c.animate([{ translate: '0 0' }, { translate: '0 -101%' }], { duration: 900, delay: i * 70, easing: 'cubic-bezier(0.5, 0, 0, 1)', fill: 'both' }).finished);
      Promise.all(abre).then(() => tapas.remove());
      await espera(900);
    } else {
      tapas?.remove();
      ap.cristal.prepend(rollo);
    }
    ap.escalones = escalones(rollo, vista, ap.cristal);
    ap.rollo = rollo;
  }

  /** Un fallo con sitio en la web: habrá que pasar a enseñarlo. */
  anade(fallo) {
    for (const { vista: cual, caja } of fallo.marcas) {
      const ap = this.aparatos[cual], v = ap?.vista;
      if (!v || caja[1] > v.alto || caja[2] < 2 || caja[3] < 2 || caja[2] * caja[3] > v.ancho * 420) continue; // un marco que lo tapa todo no señala nada
      ap.paradas.push({ id: fallo.id, caja });
      return;
    }
  }

  /** La segunda visita no lo ha confirmado. */
  quita(id) {
    for (const ap of Object.values(this.aparatos)) {
      ap.paradas = ap.paradas.filter((p) => p.id !== id);
      $$('.vista', ap.cristal).forEach((m) => m.dataset.id === id && m.remove());
    }
  }

  async anda() {
    if (quieto.matches) return;
    for (let turno = 0; this.vivo; turno++) {
      const listos = Object.values(this.aparatos).filter((ap) => ap.rollo);
      if (!listos.length) { await espera(200); continue; }
      const nuevos = listos.filter((ap) => ap.paradas.some((p) => !p.vista));
      const lista = nuevos.length ? nuevos : listos;
      await this.mira(lista[turno % lista.length]);
    }
  }

  async mira(ap) {
    const parada = ap.paradas.find((p) => !p.vista) || (ap.paso++ % 2 ? ap.paradas.shift() : null);
    const W = ap.cristal.clientWidth, H = ap.cristal.clientHeight, s = W / ap.vista.ancho, alto = ap.vista.alto * s;
    if (!parada) {
      // Al siguiente sitio con algo que ver; al llegar al final, vuelve arriba.
      const recien = ap.y === undefined;
      ap.y = (!recien && ap.escalones.find((y) => y > ap.y + H * 0.3)) || 0;
      this.coloca(ap, 0, -ap.y, 1);
      return espera(recien ? PARADA : VIAJE + 500);
    }
    if (parada.vista) ap.paradas.push(parada); // ya enseñada: a la cola
    parada.vista = true;
    const [x, y, w, a] = parada.caja.map((n) => n * s);
    const z = entre(Math.min((W * 0.62) / w, (H * 0.5) / a), 1, Math.min(1.6, Math.max(1, 1 / s)));
    this.coloca(ap, entre(W / 2 - (x + w / 2) * z, W - W * z, 0), entre(H * 0.44 - (y + a / 2) * z, Math.min(0, H - alto * z), 0), z);
    ap.y = entre(y - H * 0.4, 0, Math.max(0, alto - H));
    await espera(VIAJE - 250);
    if (!this.vivo) return;
    const pc = (n, total) => `${(n / total) * 100}%`, aire = 5 / z;
    const foco = document.createElement('i');
    foco.className = 'senal';
    foco.dataset.id = parada.id;
    Object.assign(foco.style, { left: pc(x - aire, W), top: pc(y - aire, alto), width: pc(w + aire * 2, W), height: pc(a + aire * 2, alto) });
    foco.style.setProperty('--z', z);
    foco.innerHTML = '<svg aria-hidden="true"><rect width="100%" height="100%" rx="5" pathLength="1"/></svg>';
    ap.rollo.append(foco);
    this.alMirar(parada.id);
    await espera(PARADA);
    // Se apaga el foco y queda la señal: así se ve por dónde ha pasado ya.
    foco.classList.add('vista');
    $$('.vista', ap.rollo).forEach((m) => m !== foco && m.dataset.id === parada.id && m.remove());
    this.alMirar(null);
    await espera(250);
  }

  coloca(ap, x, y, z) {
    ap.rollo.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`;
  }
}
