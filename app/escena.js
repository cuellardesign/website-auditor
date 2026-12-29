// La captura de la web con lo que falla a la vista: el resto se apaga y la cámara va al sitio.
import { pon, $$ } from './util.js';
import { seguida } from './aparatos.js';

const AIRE = 4;
const BORDE = 44;
/** Cuánto se puede acercar cada captura sin que se vea borrosa. */
const MAXIMO = { movil: 2.3, escritorio: 1.35 };

export class Escena {
  constructor(caja) {
    this.caja = caja;
    this.y = 0;
    caja.addEventListener('wheel', (e) => { e.preventDefault(); this.mueve(-e.deltaY); }, { passive: false });
    caja.addEventListener('pointerdown', (e) => this.agarra(e));
    this.medidor = new ResizeObserver(() => this.sitio && this.encuadra(false));
    this.medidor.observe(caja);
  }

  suelta() {
    this.medidor.disconnect();
  }

  /** Enseña una captura con sus marcas. Si ya estaba puesta, la cámara viaja; si no, aparece. */
  pon({ base, vista, medidas, marcas }) {
    const clave = base + vista, misma = this.clave === clave;
    this.vista = vista;
    this.medidas = medidas;
    this.marcas = marcas;
    if (!misma) {
      for (const p of $$('.plano', this.caja)) { p.classList.add('se-va'); setTimeout(() => p.remove(), 260); }
      this.plano = document.createElement('div');
      this.plano.className = `plano ${vista}`;
      this.plano.style.width = `${medidas.ancho}px`;
      this.plano.style.height = `${medidas.alto}px`;
      pon(this.plano, seguida(base, medidas));
      this.caja.append(this.plano);
      this.clave = clave;
    }
    for (const v of $$('svg', this.plano)) { v.classList.add('se-va'); setTimeout(() => v.remove(), 260); }
    this.plano.insertAdjacentHTML('beforeend', this.velo());
    this.ve(0, misma);
  }

  /** Una lámina oscura con un agujero en cada marca. */
  velo() {
    const { ancho, alto } = this.medidas;
    const cajas = this.marcas.map(({ caja: [x, y, w, a] }) => ({ x: x - AIRE, y: y - AIRE, w: w + AIRE * 2, a: a + AIRE * 2, r: Math.min(8, (a + AIRE * 2) / 2) }));
    const hueco = ({ x, y, w, a, r }) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${a - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(a - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
    // Dos huecos encimados se anularían entre sí, así que se recortan con una máscara y no con un solo trazo.
    const id = `hueco-${Math.random().toString(36).slice(2)}`;
    return `<svg class="velo" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true"><mask id="${id}"><rect width="${ancho}" height="${alto}" fill="#fff"/>${cajas.map((c) => `<path d="${hueco(c)}" fill="#000"/>`).join('')}</mask><rect class="sombra" width="${ancho}" height="${alto}" mask="url(#${id})"/>${cajas.map((c) => `<path class="marco" pathLength="1" d="${hueco(c)}"/>`).join('')}</svg>`;
  }

  ve(i, viajando = true) {
    this.i = i;
    $$('svg.velo:not(.se-va) .marco', this.plano).forEach((m, n) => m.classList.toggle('va', n === i));
    this.encuadra(viajando);
  }

  encuadra(viajando) {
    const W = this.caja.clientWidth, H = this.caja.clientHeight, { ancho, alto } = this.medidas, m = this.marcas[this.i];
    if (!W || !m) return;
    const [x, y, w, a] = m.caja, tope = MAXIMO[ancho > 700 ? 'escritorio' : 'movil'];
    const minimo = Math.min(W / ancho, tope), k = Math.max(minimo, Math.min(tope, (W - 160) / w, (H - 110) / a));
    this.sitio = { k, x: this.dentro(W / 2 - (x + w / 2) * k, W, ancho * k), y: this.dentro(a * k > H ? 40 - y * k : H / 2 - (y + a / 2) * k, H, alto * k) };
    this.y = this.sitio.y;
    this.coloca(viajando);
    this.caja.classList.remove('movida');
  }

  dentro(p, hueco, tam) {
    // Se deja asomar un poco de borde para que nada quede pegado al filo.
    return tam <= hueco ? (hueco - tam) / 2 : Math.max(hueco - tam - BORDE, Math.min(BORDE, p));
  }

  coloca(viajando) {
    const { k, x } = this.sitio;
    this.plano.classList.toggle('viaja', viajando);
    this.plano.style.setProperty('--k', k);
    this.plano.style.transform = `translate3d(${x}px, ${this.y}px, 0) scale(${k})`;
  }

  mueve(dy) {
    if (!this.sitio) return;
    this.y = this.dentro(this.y + dy, this.caja.clientHeight, this.medidas.alto * this.sitio.k);
    this.coloca(false);
    this.caja.classList.toggle('movida', Math.abs(this.y - this.sitio.y) > 60);
  }

  agarra(e) {
    if (e.button || e.target.closest('button')) return;
    let y = e.clientY;
    const mueve = (ev) => { this.mueve(ev.clientY - y); y = ev.clientY; };
    const suelta = () => { this.caja.classList.remove('agarrada'); removeEventListener('pointermove', mueve); };
    this.caja.classList.add('agarrada');
    addEventListener('pointermove', mueve);
    addEventListener('pointerup', suelta, { once: true });
  }
}

/** Cuando un fallo tiene marcas en las dos capturas, manda la que más tenga. */
export function vistasDe(fallo, vistas) {
  const r = {};
  for (const v of ['movil', 'escritorio']) {
    const suyas = (fallo.marcas || []).filter((m) => m.vista === v && vistas[v] && m.caja[1] < vistas[v].alto - 4 && m.caja[2] > 1 && m.caja[3] > 1);
    if (suyas.length) r[v] = suyas.sort((a, b) => a.caja[1] - b.caja[1]);
  }
  return r;
}
