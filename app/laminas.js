// Lo que se enseña cuando un fallo no está en un sitio concreto de la captura: cada uno, con su propia prueba.
import { h, icono, quieto, sinWww, $ } from './util.js';
import { pantalla, telefono, imagen } from './aparatos.js';

const seg = (ms) => (ms / 1000).toFixed(1).replace('.', ',');
const foto = (inf, vista) => (inf.vistas[vista] ? `/informes/${inf.id}/${inf.vistas[vista].captura}` : '');

/** Un móvil que tarda en cargar lo mismo que tardó la web, en tiempo real. */
function espera(f, inf) {
  const m = inf.velocidad.metricas, fin = m.lcp.valor, algo = Math.min(m.fcp?.valor ?? fin, fin), tope = Math.max(6000, fin * 1.15);
  return {
    html: h`<div class="lamina espera">
      <div class="telefono"><img src="${foto(inf, 'movil')}" alt=""><i></i></div>
      <div class="crono">
        <p>Esto es lo que se espera en un móvil normal</p>
        <output>0,0 s</output>
        <div class="pista" style="--bueno:${2500 / tope}"><i></i><b>Lo bueno: 2,5 s</b></div>
        <button class="util otra-vez">${icono('otra')} Repetir</button>
      </div>
    </div>`,
    monta(el) {
      const cifra = $('output', el), tel = $('.telefono', el), pista = $('.pista', el);
      let cuadro;
      const pinta = (t) => {
        cifra.textContent = `${seg(t)} s`;
        pista.style.setProperty('--va', t / tope);
        el.classList.toggle('tarde', t > 2500);
        tel.dataset.ve = t >= fin ? 'todo' : t >= algo ? 'algo' : 'nada';
      };
      const corre = () => {
        cancelAnimationFrame(cuadro);
        if (quieto.matches) return pinta(fin);
        const t0 = performance.now();
        const paso = (t) => { const v = Math.max(0, Math.min(fin, t - t0)); pinta(v); if (v < fin && el.isConnected) cuadro = requestAnimationFrame(paso); };
        pinta(0);
        cuadro = requestAnimationFrame(paso);
      };
      $('.otra-vez', el).onclick = corre;
      corre();
    },
  };
}

const MEDIDAS = {
  'vel.congelada': { clave: 'tbt', texto: (v) => `${seg(v)} s`, pie: 'sin responder mientras carga', bueno: 200, malo: 600 },
  'vel.saltos': { clave: 'cls', texto: (v) => v.toFixed(2).replace('.', ','), pie: 'de movimiento al cargar (cuanto más cerca de 0, mejor)', bueno: 0.1, malo: 0.25 },
};
function medidor(f, inf) {
  const m = MEDIDAS[f.id], v = inf.velocidad.metricas[m.clave].valor, tope = Math.max(m.malo * 1.6, v * 1.15);
  return {
    html: h`<div class="lamina medidor tarde">
      <output>${m.texto(v)}</output><p>${m.pie}</p>
      <div class="pista" style="--bueno:${m.bueno / tope};--va:${v / tope}"><i></i><b>Hasta aquí, bien: ${m.texto(m.bueno)}</b></div>
    </div>`,
  };
}

/** El resultado de Google tal como saldría, con lo que falla señalado. */
function google(f, inf) {
  const { titulo, descripcion } = inf.cabecera || {}, corta = (t, n) => (t.length > n ? `${t.slice(0, n).trimEnd()}…` : t);
  return {
    html: h`<div class="lamina busca">
      <div class="resultado">
        <div class="sitio"><i>${(inf.negocio || inf.host)[0].toUpperCase()}</i><span>${inf.negocio}<small>${inf.url}</small></span></div>
        <h3 class="${f.id === 'google.titulo' && 'falla'}">${titulo ? corta(titulo, 62) : 'Sin título'}</h3>
        <p class="${f.id === 'google.descripcion' && 'falla'}">${descripcion ? corta(descripcion, 158) : 'Aquí Google pondrá un trozo cualquiera de la página.'}</p>
      </div>
      <small>Así sale en Google</small>
    </div>`,
  };
}

/** El enlace pegado en un chat: como queda ahora y como quedaría con foto. */
function chat(f, inf) {
  const titulo = inf.cabecera?.titulo || sinWww(inf.host), dentro = h`<b>${titulo}</b><small>${sinWww(inf.host)}</small>`;
  return {
    html: h`<div class="lamina chat">
      <figure><div class="globo falla"><div class="enlace">${dentro}</div><u>${inf.url}</u></div><figcaption>Ahora</figcaption></figure>
      <figure><div class="globo"><img src="${foto(inf, 'escritorio') || foto(inf, 'movil')}" alt=""><div class="enlace">${dentro}</div><u>${inf.url}</u></div><figcaption>Con foto</figcaption></figure>
    </div>`,
  };
}

const insegura = (f, inf) => ({
  html: h`<div class="lamina insegura"><div class="direccion"><span>${icono('abierto')} No es seguro</span>${sinWww(inf.host)}</div><small>Así la enseña el navegador</small></div>`,
});

/** La web de ordenador metida a la fuerza en un móvil. */
const encogida = (f, inf) => ({
  html: h`<div class="lamina encogida"><div class="telefono"><img src="${foto(inf, 'movil')}" alt=""></div><p>Así se ve en la mano</p></div>`,
});

/** Lo que pesa la portada, por tipo de archivo, en barras graduadas. */
const TIPOS = { image: 'Fotos', media: 'Vídeos', font: 'Letras', script: 'Programas', stylesheet: 'Estilos', document: 'La página' };
function pesos(f, inf) {
  const t = Object.entries(inf.peso?.porTipo || {}).reduce((a, [k, v]) => { const n = TIPOS[k] || 'Lo demás'; a[n] = (a[n] || 0) + v.bytes; return a; }, {});
  const filas = Object.entries(t).filter(([, b]) => b > 5000).sort((a, b) => b[1] - a[1]), tope = filas[0]?.[1], enMb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.round(b / 1024)} KB`);
  return filas.length ? { html: h`<div class="lamina pesos"><ul>${filas.map(([n, b], i) => h`<li style="--va:${b / tope};--n:${i}"><span>${n}</span><i></i><b>${enMb(b)}</b></li>`)}</ul></div>` } : dicho(f);
}

/** Todos los tamaños de letra de la web, puestos en fila. */
function escalera(f, inf) {
  const t = inf.aspecto?.tamanos;
  if (!t?.length) return entera(f, inf);
  const encoge = Math.min(1.15, 760 / t.reduce((a, px) => a + Math.max(px * 1.12, 26), 0));
  return { html: h`<div class="lamina escalera" style="--e:${encoge.toFixed(3)}"><ul>${t.map((px, i) => h`<li style="--t:${px};--n:${i}"><b>Aa</b><small>${px}</small></li>`)}</ul></div>` };
}

/** La web tal cual, en el ordenador y en el móvil: para lo que se ve de un vistazo y no está en un sitio. */
function entera(f, inf) {
  const { escritorio, movil } = inf.vistas;
  return escritorio || movil ? { html: h`<div class="lamina entera"><div class="aparatos">${escritorio && pantalla(inf.host, imagen(inf.id, escritorio), inf.url.startsWith('https:'))}${movil && telefono(imagen(inf.id, movil))}</div></div>` } : dicho(f);
}

function dicho(f) {
  const texto = f.evidencia || f.duda || f.criterio;
  return { html: h`<div class="lamina dicho ${texto.length > 95 && 'largo'}"><p>${texto}</p></div>`, dicho: true };
}

const CUAL = {
  'vel.verse': espera, 'vel.congelada': medidor, 'vel.saltos': medidor,
  'google.titulo': google, 'google.descripcion': google, 'google.compartir': chat,
  'vel.peso': pesos, 'dis.tamanos': escalera, 'seg.https': insegura, 'uso.movil': encogida,
};
export function lamina(f, inf) {
  if (['vel.verse', 'vel.congelada', 'vel.saltos'].includes(f.id) && !inf.velocidad?.ok) return dicho(f);
  if (f.id === 'seg.https' && inf.url.startsWith('https:')) return dicho(f);
  if (f.id === 'google.compartir' && !/no sale foto|no existe/.test(f.titulo)) return dicho(f);
  if (f.id === 'uso.movil' && !inf.vistas.movil) return dicho(f);
  return (CUAL[f.id] || (f.id.startsWith('dis.') ? entera : dicho))(f, inf);
}
