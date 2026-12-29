// Abre la web en Chrome (escritorio y móvil), la mide y saca las capturas.
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, fuenteAxe } from './deps.mjs';
import { extraer, medirFotos, alEntrar, seMueveDeLado, noPara, prepararTeclado, prepararRaton } from './pagina.mjs';
import { detectarProteccion } from './red.mjs';

const ESCRITORIO = { nombre: 'escritorio', ancho: 1440, alto: 900, dpr: 1, movil: false };
const MOVIL = { nombre: 'movil', ancho: 390, alto: 844, dpr: 2, movil: true };
/** Más larga no se lee mejor y pesa demasiado para ir dentro del informe. */
/** Una web larga se guarda en varios trozos: Chrome no saca bien una foto de más de 16.000 puntos. */
const ALTO_TROZO = 6500, TROZOS = 4;

function agentes(version) {
  const v = `${String(version).split('.')[0]}.0.0.0`;
  return {
    escritorio: `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v} Safari/537.36`,
    movil: `Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${v} Mobile Safari/537.36`,
  };
}

/** Cierra el aviso de cookies SOLO si hay una opción de rechazar. Nunca acepta. */
async function rechazarCookies(pag) {
  for (const re of [/rechaz/i, /solo (las )?(cookies )?(necesarias|esenciales|t[eé]cnicas)/i, /denegar/i, /no acepto/i, /continuar sin aceptar/i, /reject|decline|only necessary/i]) {
    const b = pag.getByRole('button', { name: re }).first();
    if (await b.isVisible().catch(() => false)) { await b.click({ timeout: 2000 }).catch(() => {}); await pag.waitForTimeout(400); return true; }
  }
  return false;
}

async function abrirPagina(ctx, url) {
  const pag = await ctx.newPage();
  const reg = { errores: [], fallos: [], porTipo: {}, bytes: 0, peticiones: 0, archivos: [] };
  const casa = new URL(url).hostname.replace(/^www\./, '');
  // Los avisos de la consola no cuentan: casi siempre son de programas de terceros. Un error sin capturar, sí.
  pag.on('pageerror', (e) => reg.errores.push(String(e.message || e).slice(0, 220)));
  pag.on('response', (r) => {
    if (r.status() < 400) return;
    const u = new URL(r.url());
    reg.fallos.push({ estado: r.status(), url: r.url().slice(0, 300), tipo: r.request().resourceType(), propio: u.hostname.replace(/^www\./, '').endsWith(casa) });
  });
  pag.on('requestfinished', async (rq) => {
    try {
      const s = await rq.sizes();
      const peso = Math.max(0, s.responseBodySize) + Math.max(0, s.responseHeadersSize);
      const tipo = rq.resourceType();
      reg.peticiones++;
      reg.bytes += peso;
      const g = (reg.porTipo[tipo] ||= { n: 0, bytes: 0 });
      g.n++; g.bytes += peso;
      const resp = await rq.response(), h = resp?.headers() || {}, u = new URL(rq.url());
      if (!/^https?:$/.test(u.protocol) || !resp || resp.status() >= 300) return;
      reg.archivos.push({
        url: rq.url().slice(0, 300), tipo, bytes: peso, propio: u.hostname.replace(/^www\./, '').endsWith(casa), casa: u.hostname,
        real: Number(h['content-length']) || 0, comprimido: !!h['content-encoding'], mime: (h['content-type'] || '').split(';')[0],
        dias: /no-store|no-cache/i.test(h['cache-control'] || '') ? 0 : Number(/max-age=(\d+)/i.exec(h['cache-control'] || '')?.[1] ?? (h.expires ? Math.max(0, (Date.parse(h.expires) - Date.now()) / 1000) || 0 : 0)) / 86400,
      });
    } catch { /* la página se cerró antes de medirlo */ }
  });

  let resp = null, incompleta = false;
  resp = await pag.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  try { await pag.waitForLoadState('load', { timeout: 30000 }); } catch { incompleta = true; }
  try { await pag.waitForLoadState('networkidle', { timeout: 6000 }); } catch { /* webs con peticiones continuas */ }
  await pag.waitForTimeout(500);
  return { pag, reg, estado: resp?.status() ?? null, cabeceras: resp ? await resp.allHeaders().catch(() => ({})) : {}, incompleta };
}

/** Las que dejan los programas de medir y de anuncios. En España piden permiso antes. */
const ESPIAN = /^(_ga|_gid|_gat|_gcl_|_fbp|_fbc|_hj|_clck|_clsk|_uet|_tt_|_ttp|_pin_|_ym_|IDE$|NID$|MUID$|test_cookie$|fr$|YSC$|VISITOR_INFO|__gads|__gpi|_scid|hubspotutk|__hstc|li_sugr|bcookie|personalization_id)/;

/** Pulsa el tabulador como quien no usa ratón y apunta por dónde pasa. */
async function probarTeclado(pag) {
  try {
    await pag.evaluate(() => { document.activeElement?.blur?.(); scrollTo(0, 0); });
    await pag.evaluate(prepararTeclado);
    const paradas = [], vistas = new Set();
    for (let i = 0; i < 30; i++) {
      await pag.keyboard.press('Tab');
      await pag.waitForTimeout(45);
      const p = await pag.evaluate(() => window.__auditorParada());
      if (!p || (p.n >= 0 && vistas.has(p.n))) break;
      vistas.add(p.n);
      paradas.push(p);
    }
    return paradas;
  } catch { return null; }
}

/** Pasa el ratón por los primeros botones y mira si alguno cambia en algo. */
async function probarRaton(pag) {
  try {
    const cuantos = await pag.evaluate(prepararRaton), vistos = [];
    for (let i = 0; i < cuantos; i++) {
      await pag.mouse.move(2, 2);
      await pag.evaluate((n) => window.__auditorBoton(n), i);
      await pag.waitForTimeout(160);
      const antes = await pag.evaluate((n) => window.__auditorBoton(n), i);
      if (!antes?.libre) continue;
      await pag.mouse.move(antes.x, antes.y);
      await pag.waitForTimeout(220);
      const luego = await pag.evaluate((n) => window.__auditorBoton(n), i);
      vistos.push({ t: antes.t, caja: antes.caja, cambia: luego.pinta !== antes.pinta });
    }
    await pag.mouse.move(2, 2);
    return vistos;
  } catch { return null; }
}

async function bajarPocoAPoco(pag, alto) {
  const total = await pag.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < Math.min(total, 30000); y += Math.round(alto * 0.8)) {
    await pag.evaluate((yy) => window.scrollTo(0, yy), y);
    await pag.waitForTimeout(110);
  }
  await pag.evaluate(() => window.scrollTo(0, 0));
  await enCalma(pag);
}

/** Espera a que la página se quede quieta: arriba del todo y sin nada a medio moverse. Lo que se mueve siempre no cuenta. */
async function enCalma(pag) {
  await pag.waitForTimeout(450);
  await pag.waitForFunction(() => scrollY < 2 && !document.getAnimations().some((a) => a.playState === 'running' && a.timeline === document.timeline && a.effect?.getComputedTiming().endTime < 6000), null, { timeout: 3000, polling: 100 }).catch(() => {});
}

/** Pasa axe-core por la página y se queda con lo justo: qué falla, dónde está y cuántos lo hacen bien. */
async function pasarAxe(pag) {
  const axe = fuenteAxe();
  if (!axe) return { motivo: 'Falta axe-core: escribe «npm install» en la carpeta del auditor' };
  try {
    await pag.evaluate(axe.codigo);
    if (axe.idioma) await pag.evaluate((loc) => window.axe.configure({ locale: loc }), axe.idioma);
    return await pag.evaluate(async () => {
      const r = await window.axe.run(document, { resultTypes: ['violations', 'passes'] });
      const texto = (el) => (el?.innerText || el?.getAttribute?.('aria-label') || el?.getAttribute?.('href') || '').replace(/\s+/g, ' ').trim().slice(0, 50);
      const nodo = (n) => {
        const clave = n.target.flat().join(' ');
        const el = n.target.length === 1 && typeof n.target[0] === 'string' ? document.querySelector(n.target[0]) : null;
        const b = el?.getBoundingClientRect();
        return { clave, t: texto(el), html: (n.html || '').replace(/\s+/g, ' ').slice(0, 160), caja: b && b.width > 2 && b.height > 2 ? [b.left + scrollX, b.top + scrollY, b.width, b.height].map(Math.round) : null };
      };
      return {
        reglas: r.violations.map((v) => ({ id: v.id, impacto: v.impact, ayuda: v.help, n: v.nodes.length, nodos: v.nodes.slice(0, 200).map(nodo) })),
        pasan: Object.fromEntries(r.passes.map((p) => [p.id, p.nodes.length])),
      };
    });
  } catch (e) {
    return { motivo: 'axe-core no pudo revisar esta página: ' + String(e.message).split('\n')[0].slice(0, 120) };
  }
}

/** Abre la página con un tamaño de pantalla y mide. `segunda` es la visita de comprobación: sin animaciones ni capturas. */
async function medirVista(nav, url, vista, ua, carpeta, { conAxe = false, segunda = false } = {}) {
  const ctx = await nav.newContext({
    viewport: { width: vista.ancho, height: vista.alto }, deviceScaleFactor: vista.dpr, isMobile: vista.movil, hasTouch: vista.movil,
    userAgent: ua, locale: 'es-ES', bypassCSP: true, ignoreHTTPSErrors: true, reducedMotion: segunda ? 'reduce' : 'no-preference',
  });
  const r = { ok: false, vista: vista.nombre, ancho: vista.ancho, alto: vista.alto };
  try {
    const { pag, reg, estado, cabeceras, incompleta } = await abrirPagina(ctx, url);
    Object.assign(r, { estado, incompleta });
    const titulo = await pag.title().catch(() => '');
    const cuerpo = await pag.evaluate(() => document.body?.innerText?.slice(0, 3000) || '').catch(() => '');
    r.proteccion = detectarProteccion(estado, cabeceras, `<title>${titulo}</title>${cuerpo}`);

    if (!r.proteccion && (estado === null || estado < 400)) {
      r.entrada = await pag.evaluate(alEntrar).catch(() => null);
      r.espian = (await ctx.cookies().catch(() => [])).filter((c) => ESPIAN.test(c.name)).map((c) => ({ n: c.name, de: c.domain.replace(/^\./, '') }));
      await rechazarCookies(pag);
      await bajarPocoAPoco(pag, vista.alto);
      if (!segunda) { await capturar(pag, vista, carpeta, r); await enCalma(pag); }
      await pag.evaluate(medirFotos).catch(() => {});
      r.dom = await pag.evaluate(extraer, vista.ancho);
      if (conAxe) {
        const a = await pasarAxe(pag);
        if (a.motivo) r.axeMotivo = a.motivo; else r.axe = a;
      }
      if (segunda) r.noPara = await pag.evaluate(noPara).catch(() => []);
      if (vista.movil) {
        // Hay móviles pequeños, y quien amplía la letra se queda con el mismo ancho: 320 px.
        await pag.setViewportSize({ width: 320, height: 640 });
        await pag.waitForTimeout(350);
        r.estrecho = await pag.evaluate(seMueveDeLado).catch(() => null);
      } else { r.raton = await probarRaton(pag); r.teclado = await probarTeclado(pag); }
      r.ok = true;
    }
    await pag.waitForTimeout(150); // deja llegar los últimos pesos de archivo
    r.errores = [...new Set(reg.errores)].slice(0, 12);
    r.fallos = reg.fallos.slice(0, 40);
    r.peso = { bytes: reg.bytes, peticiones: reg.peticiones, porTipo: reg.porTipo };
    r.archivos = reg.archivos.sort((a, b) => b.bytes - a.bytes).slice(0, 250);
  } catch (e) {
    r.error = String(e.message || e).split('\n')[0].slice(0, 240);
  } finally {
    await ctx.close().catch(() => {});
  }
  return r;
}

async function capturar(pag, vista, carpeta, r) {
  r.captura = `${vista.nombre}.jpg`;
  const total = await pag.evaluate(() => document.documentElement.scrollHeight);
  r.capturaAlto = Math.min(total, ALTO_TROZO * TROZOS);
  // El ancho es el de la página, no el de la pantalla: sin etiqueta viewport son distintos.
  r.capturaAncho = await pag.evaluate(() => document.documentElement.clientWidth);
  r.recortada = total > r.capturaAlto;
  r.capturaResto = [];
  // La del móvil va al doble de puntos, que es como se ve en la mano: la app la amplía para enseñar cada fallo.
  const opciones = { type: 'jpeg', quality: 72, scale: 'device' };
  const entrada = await pag.screenshot({ ...opciones, quality: 95 }).catch(() => null);
  for (let y = 0; y < r.capturaAlto; y += ALTO_TROZO) {
    const nombre = y ? `${vista.nombre}-${y / ALTO_TROZO + 1}.jpg` : r.captura;
    try {
      const trozo = await pag.screenshot({ ...opciones, quality: y ? 72 : 95, fullPage: true, clip: { x: 0, y, width: r.capturaAncho, height: Math.min(ALTO_TROZO, r.capturaAlto - y) } });
      fs.writeFileSync(path.join(carpeta, nombre), y ? trozo : await conEntrada(pag, trozo, entrada));
      if (y) r.capturaResto.push(nombre);
    } catch {
      // Con lo que haya salido basta; si no salió ni la primera, al menos la primera pantalla.
      if (!y) await pag.screenshot({ ...opciones, path: path.join(carpeta, nombre) });
      r.capturaAlto = y || vista.alto;
      r.recortada = true;
    }
  }
}

/**
 * Se queda solo con lo que falla en las DOS visitas. Lo que sale mal una vez y bien la otra
 * (una animación a medias, una red que tose) no es un fallo de la web.
 */
export function confirmar(una, otra) {
  if (!una?.ok || !otra?.ok) return una;
  const comunes = (a, b, clave) => { const en = new Set(b.map(clave)); return a.filter((x) => en.has(clave(x))); };
  const im = una.dom.imagenes, im2 = otra.dom.imagenes;
  for (const k of ['rotas', 'borrosas', 'deformadas']) im[k] = comunes(im[k], im2[k], (x) => x.t);
  if (!otra.dom.desborde) una.dom.desborde = null;
  const t = una.dom.tactil, t2 = otra.dom.tactil;
  if (t2.apretadosN < t.apretadosN) una.dom.tactil = t2;
  una.fallos = comunes(una.fallos, otra.fallos, (x) => x.url);
  una.errores = comunes(una.errores, otra.errores, (x) => x);
  una.incompleta = una.incompleta && otra.incompleta;
  una.espian = comunes(una.espian || [], otra.espian || [], (x) => x.n);
  una.estrecho = Math.min(una.estrecho ?? 0, otra.estrecho ?? 0);
  una.noPara = otra.noPara;
  if (!otra.dom.tapado) una.dom.tapado = null;
  if (una.entrada && !otra.entrada?.aviso) una.entrada.aviso = null;
  if (una.axe && otra.axe) {
    una.axe.reglas = una.axe.reglas.map((r) => {
      const gemela = otra.axe.reglas.find((x) => x.id === r.id);
      const nodos = gemela ? comunes(r.nodos, gemela.nodos, (n) => n.clave) : [];
      return { ...r, nodos, n: nodos.length };
    }).filter((r) => r.n);
  }
  return una;
}

/** Elige qué páginas de dentro abrir: primero las que más dicen del negocio. */
export function elegirPaginas(internos, inicio, max) {
  const base = new URL(inicio);
  const propia = base.pathname.replace(/\/$/, '');
  const PRIORIDAD = [/contact|donde|ubicaci|localiz|llegar/i, /servici|product|carta|men[uú]|tratamient|habitaci|tarifa|precio|cat[aá]logo|tienda|clases|especialidad/i, /nosotros|quienes|qui[eé]nes|about|historia|empresa|equipo|con[oó]cenos/i, /reserv|cita|presupuesto/i, /opinion|testimoni|rese[ñn]a/i];
  const candidatos = [];
  const vistas = new Set();
  for (const { url, texto } of internos) {
    let u; try { u = new URL(url); } catch { continue; }
    const ruta = u.pathname.replace(/\/$/, '');
    if (ruta === propia || vistas.has(ruta)) continue;
    if (/\.(pdf|jpe?g|png|webp|avif|gif|svg|mp4|zip|docx?|xlsx?|xml|txt)$/i.test(u.pathname)) continue;
    if (/aviso-legal|privacidad|cookies|legal|login|wp-admin|carrito|cart|checkout|feed/i.test(u.pathname)) continue;
    vistas.add(ruta);
    const pista = `${u.pathname} ${texto}`;
    const orden = PRIORIDAD.findIndex((re) => re.test(pista));
    candidatos.push({ url: u.href, orden: orden < 0 ? 99 : orden, hondo: ruta.split('/').length });
  }
  candidatos.sort((a, b) => a.orden - b.orden || a.hondo - b.hondo);
  return candidatos.slice(0, max).map((c) => c.url);
}

/**
 * Recorre la web: ordenador, móvil, móvil otra vez para confirmar, y unas pocas páginas interiores.
 * @param {string} url dirección final (ya resueltas las redirecciones)
 */
export async function analizarEnNavegador(url, { carpeta, maxPaginas = 4, alAvanzar = () => {} }) {
  const nav = await abrirNavegador();
  const ua = agentes(nav.version());
  try {
    alAvanzar('escritorio');
    const escritorio = await medirVista(nav, url, ESCRITORIO, ua.escritorio, carpeta);
    alAvanzar('movil', { escritorio });
    let movil = await medirVista(nav, url, MOVIL, ua.movil, carpeta, { conAxe: true });
    if (movil.ok) {
      alAvanzar('repaso', { escritorio, movil });
      movil = confirmar(movil, await medirVista(nav, url, MOVIL, ua.movil, carpeta, { conAxe: true, segunda: true }));
    }

    const interiores = [];
    const base = movil.dom || escritorio.dom;
    const elegidas = base && maxPaginas > 0 ? elegirPaginas(base.enlaces.internos, base.url, maxPaginas) : [];
    alAvanzar('interiores', { escritorio, movil, n: elegidas.length });
    if (elegidas.length) {
      const ctx = await nav.newContext({ viewport: { width: MOVIL.ancho, height: MOVIL.alto }, isMobile: true, hasTouch: true, userAgent: ua.movil, locale: 'es-ES', bypassCSP: true, ignoreHTTPSErrors: true });
      const cola = [...elegidas];
      await Promise.all(Array.from({ length: 2 }, async () => { while (cola.length) interiores.push(await abrirInterior(ctx, cola.shift())); }));
      interiores.sort((a, b) => elegidas.indexOf(a.url) - elegidas.indexOf(b.url));
      await ctx.close();
    }
    return { escritorio, movil, interiores, version: nav.version() };
  } finally {
    await nav.close().catch(() => {});
  }
}

async function abrirInterior(ctx, url) {
  const pag = await ctx.newPage();
  try {
    const resp = await pag.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await pag.waitForLoadState('load', { timeout: 12000 }).catch(() => {}); // con el texto ya escrito basta
    await pag.waitForTimeout(400);
    const bien = resp && resp.status() < 400;
    if (!bien) return { url, estado: resp?.status() ?? null, dom: null };
    await pag.evaluate(medirFotos).catch(() => {});
    const dom = await pag.evaluate(extraer, MOVIL.ancho);
    if (dom.desborde || dom.imagenes.rotas.length) { // lo que parece roto se mira otra vez, ya con todo quieto
      await pag.waitForTimeout(1800);
      const otra = await pag.evaluate(extraer, MOVIL.ancho), rotas = new Set(otra.imagenes.rotas.map((x) => x.t));
      if (!otra.desborde) dom.desborde = null;
      dom.imagenes.rotas = dom.imagenes.rotas.filter((x) => rotas.has(x.t));
    }
    const axe = await pasarAxe(pag);
    return { url, estado: resp.status(), dom, barreras: axe.reglas?.filter((x) => ['critical', 'serious'].includes(x.impacto)).map(({ id, ayuda, n }) => ({ id, ayuda, n })) || null };
  } catch (e) {
    return { url, estado: null, dom: null, error: String(e.message).split('\n')[0].slice(0, 120) };
  } finally {
    await pag.close();
  }
}

/** Convierte un informe HTML en PDF con el mismo Chrome. */
export async function aPdf(archivoHtml, archivoPdf, pie) {
  const limpio = pie.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]); // el nombre viene de fuera
  const nav = await abrirNavegador();
  try {
    const pag = await nav.newPage();
    await pag.goto('file:///' + archivoHtml.replace(/\\/g, '/'), { waitUntil: 'load' });
    await pag.evaluate(() => document.fonts.ready);
    await pag.pdf({
      path: archivoPdf, format: 'A4', printBackground: true,
      margin: { top: '16mm', bottom: '18mm', left: '14mm', right: '14mm' },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: `<div style="width:100%;font:8px 'Segoe UI',sans-serif;color:#6a6880;padding:0 14mm;display:flex;justify-content:space-between"><span>${limpio}</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`,
    });
  } finally {
    await nav.close().catch(() => {});
  }
}

/**
 * Para la foto entera Chrome estira la ventana, y hay webs que reaccionan: sale un menú encima de otro.
 * Por eso la primera pantalla se saca aparte, como la ve quien entra, y se pega encima de la larga.
 */
async function conEntrada(pag, larga, entrada) {
  const mesa = entrada && await pag.context().newPage().catch(() => null);
  if (!mesa) return larga;
  try {
    const junta = await mesa.evaluate(async (fotos) => {
      const [abajo, arriba] = await Promise.all(fotos.map(async (f) => { const i = new Image(); i.src = `data:image/jpeg;base64,${f}`; await i.decode(); return i; }));
      const lienzo = Object.assign(document.createElement('canvas'), { width: abajo.width, height: abajo.height }), pinta = lienzo.getContext('2d');
      pinta.drawImage(abajo, 0, 0);
      pinta.drawImage(arriba, 0, 0);
      return lienzo.toDataURL('image/jpeg', 0.72).split(',')[1];
    }, [larga, entrada].map((f) => f.toString('base64')));
    return junta ? Buffer.from(junta, 'base64') : larga;
  } catch { return larga; } finally { await mesa.close().catch(() => {}); }
}
