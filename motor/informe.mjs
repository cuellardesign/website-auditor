// El informe para el cliente: un solo archivo HTML con todo dentro, listo para enviar o pasar a PDF.
// La primera hoja se entiende sola; detrás, un apartado por sección con sus fallos y dónde están.
// Todo lo que viene de la web auditada pasa por esc(): nunca se mete HTML ajeno.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './deps.mjs';
import { AREAS, ORDEN } from './reglas.mjs';
import { cargarEscala } from './puntuacion.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nota = (n) => n.toFixed(1).replace('.', ',');
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const base64 = (archivo) => { try { return fs.readFileSync(archivo).toString('base64'); } catch { return ''; } };
const fechaLarga = (iso) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

let recursos;
function cargarRecursos() {
  if (recursos) return recursos;
  const app = (...x) => path.join(RAIZ, 'app', ...x);
  let config = {}, logo = '';
  try { config = JSON.parse(fs.readFileSync(path.join(RAIZ, 'config.json'), 'utf8')); } catch { /* sin firma propia */ }
  try { logo = fs.readFileSync(app('logo.svg'), 'utf8').replace(/<\?xml[^>]*>/, ''); } catch { /* sin logo, sale el nombre */ }
  recursos = { config: { firma: '', web: '', contacto: '', ...config }, logo, bricolage: base64(app('fuentes', 'bricolage.woff2')), jost: base64(app('fuentes', 'jost.woff2')) };
  return recursos;
}
/** Los apartados que aún no se han comparado con otras webs. */
const estimadas = () => ORDEN.filter((a) => cargarEscala().medio[a] === undefined).map((a) => AREAS[a].nombre.toLowerCase());
export const firma = () => cargarRecursos().config.firma;

// ───────────── Recortes: el trozo de la web donde está el fallo ─────────────
const RECORTE = { ancho: 236, alto: 150 };
const ALTO_TROZO = 6500;

/** Dónde cae una marca: en qué trozo de la captura, con cuánto aumento y desde qué esquina. */
function encuadre(marca, vista) {
  const [x, y0, w, a] = marca.caja, trozo = Math.floor(y0 / ALTO_TROZO), y = y0 - trozo * ALTO_TROZO;
  const alto = Math.min(ALTO_TROZO, vista.alto - trozo * ALTO_TROZO), minimo = RECORTE.ancho / vista.ancho;
  const k = Math.max(minimo, Math.min(marca.vista === 'movil' ? 1 : 0.62, (RECORTE.ancho - 36) / w, (RECORTE.alto - 36) / a));
  const dentro = (centro, hueco, total) => Math.max(0, Math.min(total * k - hueco, centro * k - hueco / 2));
  const izq = dentro(x + w / 2, RECORTE.ancho, vista.ancho), arriba = a * k > RECORTE.alto ? Math.max(0, y * k - 14) : dentro(y + a / 2, RECORTE.alto, alto);
  return { trozo, k, izq, arriba, caja: [x * k - izq, y * k - arriba, w * k, Math.min(a * k, RECORTE.alto * 2)] };
}

/** La primera marca que de verdad se ve en alguna captura. */
function recorte(f, vistas, usadas) {
  const m = (f.marcas || []).find((x) => { const v = vistas[x.vista]; return v && x.caja[1] < v.alto - 4 && x.caja[2] > 1 && x.caja[3] > 1 && (Math.floor(x.caja[1] / ALTO_TROZO) === 0 || v.resto?.[Math.floor(x.caja[1] / ALTO_TROZO) - 1]); });
  if (!m) return '';
  const vista = vistas[m.vista], { trozo, k, izq, arriba, caja } = encuadre(m, vista), px = (n) => `${n.toFixed(1)}px`;
  const clave = `${m.vista}${trozo ? `-${trozo + 1}` : ''}`;
  usadas.add(clave);
  return `<figure class="recorte" style="background-image:var(--${clave});background-size:${px(vista.ancho * k)} auto;background-position:${px(-izq)} ${px(-arriba)}"><i style="left:${px(caja[0] - 4)};top:${px(caja[1] - 4)};width:${px(caja[2] + 8)};height:${px(caja[3] + 8)}"></i></figure>`;
}

// ───────────── Las hojas ─────────────
const ESFUERZO = { rápido: 'Se arregla en un rato', medio: 'Lleva algo de trabajo', rehacer: 'Pide rehacerla' };

function columnas(notas, lista, vistas, usadas) {
  const vista = vistas.escritorio ? 'escritorio' : vistas.movil ? 'movil' : null;
  if (vista) usadas.add(vista);
  return `<div class="columnas" style="--c:${ORDEN.length}">${ORDEN.map((a, i) => {
    const n = notas[a].nota, suyos = lista.filter((f) => f.area === a).length, foto = vista ? `background-image:var(--${vista})` : '';
    return `<div class="col ${notas[a].tramo?.clave || 'nada'}" style="--n:${i};--v:${(n ?? 0) / 10}">
      <div class="hueco"><span class="apagada" style="${foto}"></span>${n === null ? '' : `<span class="ganada"><span style="${foto}"></span></span><i></i><b class="cifra">${nota(n)}</b>`}</div>
      <strong>${AREAS[a].nombre}</strong><small>${suyos ? pl(suyos, 'fallo', 'fallos') : n === null ? 'Sin medir' : 'Sin fallos'}</small>
    </div>`;
  }).join('')}</div>`;
}

const fallo = (f, vistas, usadas) => {
  const foto = recorte(f, vistas, usadas);
  return `<article class="fallo ${f.grave ? 'grave' : ''} ${foto ? 'con-foto' : ''}">
    <div><h3>${esc(f.titulo)}</h3><p>${esc(f.evidencia)}</p><p class="porque">${esc(f.porque)}</p><p class="arreglo"><b>Cómo se arregla.</b> ${esc(f.arreglo)}</p><small>${f.grave ? 'Importante. ' : ''}${ESFUERZO[f.esfuerzo] || ''}</small></div>${foto}
  </article>`;
};

function apartado(a, c, vistas, usadas) {
  const n = c.notas[a], de = (lista) => lista.filter((x) => x.area === a), suyos = de(c.fallos), dudas = de(c.dudas), bien = de(c.bien);
  const seguido = (titulo, lista, dice) => (lista.length ? `<p class="seguido"><b>${titulo}.</b> ${lista.map((x) => esc(dice(x).replace(/\.$/, ''))).join(' · ')}</p>` : '');
  return `<section class="apartado">
    <header class="${n.tramo?.clave || 'nada'}"><h2>${AREAS[a].nombre}</h2><p>${esc(AREAS[a].que)}</p>${n.nota === null ? '<em>Sin nota</em>' : `<b class="cifra">${nota(n.nota)}</b>`}<span class="barra" style="--v:${(n.nota ?? 0) / 10}"></span></header>
    ${suyos.map((f) => fallo(f, vistas, usadas)).join('') || '<p class="limpio">No hay nada que le quite nota.</p>'}
    ${seguido('Está bien', bien, (x) => x.criterio)}${seguido('Para mirar a mano', dudas, (x) => x.duda || x.evidencia)}
  </section>`;
}

/** `c` es lo que devuelve conclusiones(); `carpeta`, donde están las capturas. */
export function generarInforme(a, ajustes, c, carpeta) {
  const { config, logo, bricolage, jost } = cargarRecursos(), g = c.notas.global, usadas = new Set(), vistas = a.vistas || {};
  const conAlgo = ORDEN.filter((k) => c.notas[k].nota !== null || c.fallos.some((f) => f.area === k)), sinNota = ORDEN.filter((k) => c.notas[k].nota === null);
  const primero = c.fallos.slice(0, 3), host = a.url.host.replace(/^www\./, '');
  const probadas = a.criterios.filter((x) => x.estado !== 'sin-medir').length;
  const mirada = a.estado !== 'bloqueada';

  const portada = `<section class="portada">
    <div class="alto"><div class="logo">${logo || esc(config.firma)}</div><p>${fechaLarga(a.fecha)}</p></div>
    <h1>${esc(ajustes.negocio)}</h1><p class="host">Auditoría de ${esc(host)}</p>
    ${mirada
    ? `<div class="general">${g.nota === null ? '' : `<b class="cifra ${g.tramo.clave}">${nota(g.nota)}</b>`}<div><h2>${esc(c.resumen[0])}</h2><p>${esc(c.resumen.slice(1).join(' '))}</p></div></div>
    ${columnas(c.notas, c.fallos, vistas, usadas)}
    ${ajustes.notas ? `<div class="nota-suya">${esc(ajustes.notas).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('')}</div>` : ''}
    ${primero.length ? `<div class="primero"><h2>Por dónde empezar</h2><ol>${primero.map((f) => `<li><b>${esc(f.titulo)}.</b> ${esc(f.arreglo)}</li>`).join('')}</ol></div>` : ''}`
    : `<div class="general"><div><h2>No se ha podido mirar</h2><p>${esc(a.motivo)}</p></div></div>`}
  </section>`;

  const secciones = mirada ? conAlgo.map((k) => apartado(k, c, vistas, usadas)).join('') : '';
  const velocidad = a.velocidad?.ok ? ' La velocidad se mide como en un móvil normal con 4G.' : '';
  const final = mirada ? `<section class="metodo"><h2>Cómo se ha medido</h2>
    <p>La web se abrió en Chrome, en un ordenador y en un móvil, y se hicieron ${probadas} comprobaciones en ${pl(a.paginas?.length || 1, 'página', 'páginas')}. Lo que sale mal se repite, y solo cuenta si falla las dos veces.${velocidad}</p>
    <p>La nota va de 0 a 9,9. Un 5 es lo normal: sale de comparar con ${cargarEscala().webs} webs reales medidas igual. ${estimadas().length ? `En ${estimadas().join(' y ')} todavía es una estimación. ` : ''}Un 10 no se pone nunca, porque hay cosas que una máquina no sabe ver.</p>
    ${sinNota.length ? `<p>Sin nota: ${sinNota.map((k) => AREAS[k].nombre.toLowerCase()).join(', ')}. No se pudo medir lo suficiente, así que no cuenta.</p>` : ''}
    ${config.contacto || config.web ? `<p class="firma"><b>${esc(config.firma)}</b> ${[config.web, config.contacto].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
  </section>` : '';

  const fotos = [...usadas].map((k) => `--${k}:url(data:image/jpeg;base64,${base64(path.join(carpeta, `${k}.jpg`))});`).join('');
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Auditoría de ${esc(ajustes.negocio)}</title>
<style>
@font-face{font-family:Bricolage;src:url(data:font/woff2;base64,${bricolage}) format('woff2');font-weight:200 800}
@font-face{font-family:Jost;src:url(data:font/woff2;base64,${jost}) format('woff2');font-weight:100 900}
:root{${fotos}}
${ESTILO}
</style></head><body><main>${portada}${secciones}${final}</main></body></html>`;
}

const ESTILO = `
:root{--tinta:#151b5c;--texto:#23264a;--suave:#5c6082;--hondo:#eceaf6;--linea:#dcd9e8;--suspenso:#b3261e;--aprobado:#9a6100;--notable:#4f7f1c;--sobresaliente:#17794a}
*{box-sizing:border-box;margin:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{background:#fff;color:var(--texto);font:400 16px/1.45 Jost,'Segoe UI',sans-serif}
main{max-width:760px;margin:0 auto;padding:48px 24px 80px}
h1,h2,h3,.cifra{font-family:Bricolage,sans-serif;color:var(--tinta);text-wrap:balance}
ul,ol{list-style:none;padding:0}
.suspenso{--tono:var(--suspenso)}.aprobado{--tono:var(--aprobado)}.notable{--tono:var(--notable)}.sobresaliente{--tono:var(--sobresaliente)}.nada{--tono:var(--suave)}
.cifra{font-weight:800;letter-spacing:-.04em;line-height:.8;color:var(--tono);font-variant-numeric:tabular-nums}
.alto{display:flex;justify-content:space-between;align-items:center;color:var(--suave)}
.logo svg{display:block;width:92px;height:auto}
.portada h1{margin-top:34px;font-size:44px;line-height:1;letter-spacing:-.035em;overflow-wrap:anywhere}
.host{margin-top:7px;font-size:18px;color:var(--suave)}
.general{display:flex;align-items:center;gap:30px;margin-top:30px}
.general .cifra{font-size:132px;letter-spacing:-.065em;padding-bottom:14px}
.general h2{font-size:29px;line-height:1.06;letter-spacing:-.025em}
.general p{margin-top:7px;font-size:17px;color:var(--suave)}
.columnas{--g:7px;--col:calc((100% - var(--g) * (var(--c) - 1)) / var(--c));display:grid;grid-template-columns:repeat(var(--c),minmax(0,1fr));gap:var(--g);margin-top:6px}
.hueco{position:relative;height:300px;margin:42px 0 8px;background:var(--hondo)}
/* La captura ocupa todas las columnas a la vez: cada una enseña su franja */
.apagada,.ganada span{position:absolute;inset:0;background-repeat:no-repeat;background-size:calc(var(--c) * 100% + (var(--c) - 1) * var(--g)) auto;background-position:calc(var(--n) * 100% / (var(--c) - 1)) 0}
.apagada{filter:grayscale(1);opacity:.13}
.ganada{position:absolute;inset:0;clip-path:inset(calc((1 - var(--v)) * 100%) 0 0)}
.hueco i{position:absolute;left:0;right:0;bottom:calc(var(--v) * 100%);height:4px;background:var(--tono)}
.hueco .cifra{position:absolute;left:0;bottom:calc(var(--v) * 100% + 11px);font-size:33px}
.col strong{display:block;font-size:15.5px;font-weight:600;line-height:1.2;color:var(--tinta)}
.col small{font-size:14px;color:var(--suave)}
.nota-suya{margin-top:22px;padding-left:16px;border-left:3px solid var(--tinta);font-size:17px}
.nota-suya p+p{margin-top:8px}
.primero{margin-top:26px;padding-top:13px;border-top:2.5px solid var(--tinta);break-inside:avoid}
.primero h2{font-size:21px;letter-spacing:-.015em}
.primero ol{counter-reset:n;margin-top:8px}
.primero li{position:relative;padding:4px 0 4px 28px;line-height:1.36}
.primero li::before{counter-increment:n;content:counter(n);position:absolute;left:0;font:700 17px/1.36 Bricolage,sans-serif;color:var(--tinta)}
.primero b{font-weight:600;color:var(--tinta)}
.apartado{margin-top:60px}
.apartado header{display:grid;grid-template-columns:1fr auto;align-items:end;column-gap:24px;break-after:avoid;break-inside:avoid}
.apartado header h2{font-size:36px;line-height:1;letter-spacing:-.03em}
.apartado header p{grid-column:1;margin-top:5px;color:var(--suave)}
.apartado header .cifra{grid-column:2;grid-row:1/3;font-size:66px;padding-bottom:6px}
.apartado header em{grid-column:2;grid-row:1/3;font-style:normal;font-size:18px;color:var(--suave)}
.barra{grid-column:1/-1;height:6px;margin-top:13px;background:linear-gradient(90deg,var(--tono) calc(var(--v) * 100%),var(--hondo) 0)}
.fallo{display:grid;gap:24px;padding:18px 0 17px;border-bottom:1px solid var(--linea);break-inside:avoid}
.con-foto{grid-template-columns:minmax(0,1fr) ${RECORTE.ancho}px}
.fallo h3{font-size:20px;line-height:1.16;letter-spacing:-.015em}
.grave h3::before{content:'';display:inline-block;width:20px;height:6px;margin-right:9px;vertical-align:.2em;background:var(--suspenso)}
.fallo p{margin-top:4px;overflow-wrap:anywhere}
.fallo .porque{color:var(--suave)}
.arreglo b{font-weight:600;color:var(--sobresaliente)}
.fallo small{display:block;margin-top:5px;font-size:14px;color:var(--suave)}
.recorte{position:relative;width:${RECORTE.ancho}px;height:${RECORTE.alto}px;overflow:hidden;background-color:var(--hondo);background-repeat:no-repeat;box-shadow:inset 0 0 0 1px var(--linea);border-radius:6px}
.recorte i{position:absolute;border:2.5px solid var(--suspenso);border-radius:5px}
.seguido{orphans:3;widows:3;margin-top:13px;font-size:15px;color:var(--suave)}
.seguido b{font-weight:600;color:var(--tinta)}
.limpio{padding:16px 0 4px;font-size:18px}
.metodo{margin-top:60px;padding-top:16px;border-top:2.5px solid var(--tinta);break-inside:avoid}
.metodo h2{font-size:21px;letter-spacing:-.015em}
.metodo p{margin-top:7px;max-width:66ch}
.metodo .firma{margin-top:18px}
@media (max-width:640px){
  main{padding:28px 18px 60px}.portada h1{font-size:36px}.general{display:block}.general .cifra{display:block;font-size:112px}
  .columnas{--g:4px}.hueco{height:180px}.hueco .cifra{font-size:19px}.col strong,.col small{font-size:0}
  .con-foto{grid-template-columns:1fr}.apartado header .cifra{font-size:52px}
}
@media print{
  main{max-width:none;padding:0}body{font-size:14.5px}
  .hueco{height:380px}.portada{break-after:page}.apartado{margin-top:46px}.portada+.apartado{margin-top:0}
}
`;
