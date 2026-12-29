// Comprobaciones a nivel HTTP, sin navegador: código de respuesta, redirecciones,
// HTTPS, cabeceras, robots.txt, sitemap y enlaces rotos.
// Se hacen desde Node, así que no les afecta CORS.

import tls from 'node:tls';
import dns from 'node:dns/promises';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const CABECERAS = { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'accept-language': 'es-ES,es;q=0.9,en;q=0.5' };

async function pedir(url, { metodo = 'GET', ms = 20000, cuerpo = true } = {}) {
  const t0 = performance.now();
  const r = await fetch(url, { method: metodo, redirect: 'manual', signal: AbortSignal.timeout(ms), headers: CABECERAS });
  const ttfb = Math.round(performance.now() - t0);
  let texto = '', bytes = 0;
  if (cuerpo && metodo !== 'HEAD') {
    const buf = Buffer.from(await r.arrayBuffer());
    bytes = buf.length;
    texto = buf.subarray(0, 3_000_000).toString('utf8');
  } else {
    try { await r.body?.cancel(); } catch { /* nada que cerrar */ }
  }
  return { estado: r.status, cabeceras: Object.fromEntries(r.headers), ttfb, texto, bytes };
}

/** Traduce un error de red de Node a algo que se pueda poner en un informe. */
export function explicarError(e) {
  const c = e?.cause?.code || e?.code || e?.name || '';
  const m = String(e?.cause?.message || e?.message || e);
  if (/ENOTFOUND|EAI_AGAIN/.test(c)) return { tipo: 'dns', mensaje: 'El dominio no existe o no responde (no se encuentra en internet).' };
  if (/ECONNREFUSED/.test(c)) return { tipo: 'conexion', mensaje: 'El servidor rechaza la conexión.' };
  if (/ECONNRESET|UND_ERR_SOCKET/.test(c)) return { tipo: 'conexion', mensaje: 'El servidor corta la conexión.' };
  if (/CERT|SELF_SIGNED|ERR_TLS|UNABLE_TO_VERIFY/.test(c) || /certificate/i.test(m)) return { tipo: 'certificado', mensaje: `El certificado de seguridad (HTTPS) no es válido: ${c || m}.` };
  if (/Timeout|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|AbortError/i.test(c + m)) return { tipo: 'tiempo', mensaje: 'El servidor no ha contestado a tiempo.' };
  return { tipo: 'otro', mensaje: m.slice(0, 200) };
}

// Hay cortafuegos que contestan «200, todo bien» con su propia página: sin esto se auditaría su aviso.
const VETO = /(firewall|cortafuegos)[^.<]{0,60}(bloque|block)[^.<]{0,25}(\bip\b|acceso|access|visit|\byou)|(tu|su|your) (direcci[oó]n )?ip( address)?[^.<]{0,30}(bloquead|blocked|banned|blacklist)|imunify360|<title>\s*(unauthorized access|acceso no autorizado)/i;
const HUMANO = /<title>[^<]{0,40}(security check|robot|verificaci[oó]n de seguridad|one moment|checking your browser|ddos)/i;

export function detectarProteccion(estado, cabeceras = {}, texto = '') {
  const t = texto.replace(/<!--[\s\S]*?-->/g, '').slice(0, 6000);
  if (palabrasDeHtml(texto) < 150) {
    if (VETO.test(t)) return 'el cortafuegos de su alojamiento ha bloqueado esta conexión';
    if (HUMANO.test(t)) return 'pide comprobar que no eres un robot';
  }
  if (cabeceras['cf-mitigated'] === 'challenge') return 'Cloudflare pide una comprobación «no soy un robot»';
  if (/<title>\s*(just a moment|attention required|un momento)/i.test(t) || /cf-chl-|challenge-platform/i.test(t)) return 'Cloudflare pide una comprobación «no soy un robot»';
  if ([403, 429, 503].includes(estado) && /captcha|access denied|request blocked|incapsula|sucuri|imperva|ddos|forbidden|bot/i.test(t)) return `El servidor bloquea las visitas automáticas (código ${estado})`;
  if (estado === 429) return 'El servidor limita las visitas (código 429)';
  return null;
}

/** Palabras de texto que hay en el HTML tal cual llega, antes de ejecutar JavaScript. */
export function palabrasDeHtml(html) {
  const sinCodigo = html.replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const cuerpo = /<body\b[\s\S]*$/i.exec(sinCodigo)?.[0] ?? sinCodigo;
  const texto = cuerpo.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  return (texto.match(/[\p{L}\p{N}]{2,}/gu) || []).length;
}

function leerRobots(texto) {
  let enTodos = false, bloqueaTodo = false;
  const sitemaps = [];
  for (const linea of texto.split(/\r?\n/)) {
    const l = linea.replace(/#.*/, '').trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(l);
    if (!m) continue;
    const clave = m[1].toLowerCase(), valor = m[2].trim();
    if (clave === 'user-agent') enTodos = valor === '*';
    else if (clave === 'disallow' && enTodos && valor === '/') bloqueaTodo = true;
    else if (clave === 'allow' && enTodos && valor === '/') bloqueaTodo = false;
    else if (clave === 'sitemap' && valor) sitemaps.push(valor);
  }
  return { bloqueaTodo, sitemaps };
}

/**
 * Sigue la dirección hasta la página final y recoge todo lo que se puede saber sin navegador.
 * Devuelve también `html` (no se guarda en el informe, solo se usa para analizar).
 */
export async function analizarRed(url, { esquemaSupuesto = false } = {}) {
  const r = { pedida: url, final: url, estado: null, cadena: [], https: false, ttfbMs: null, cabeceras: {}, compresion: null, htmlBytes: 0, palabrasHtml: null, error: null, proteccion: null, autenticacion: false, redirigeHttp: 'nd', robots: { existe: false, bloqueaTodo: false, sitemaps: [] }, sitemap: { existe: false, falta: false, url: null }, hayHttps: false, cayoAHttp: false };
  let html = '';

  const seguir = async (inicio) => {
    let actual = inicio;
    const cadena = [];
    for (let i = 0; i < 10; i++) {
      const p = await pedir(actual);
      cadena.push({ url: actual, estado: p.estado });
      const destino = p.cabeceras.location;
      if (p.estado >= 300 && p.estado < 400 && destino) { actual = new URL(destino, actual).href; continue; }
      return { cadena, ultima: p, final: actual };
    }
    throw new Error('Demasiadas redirecciones (más de 10): la web redirige en bucle.');
  };

  let res;
  try {
    res = await seguir(url);
  } catch (e) {
    // Si el usuario no escribió http/https y la versión segura falla, se prueba la normal.
    if (esquemaSupuesto && url.startsWith('https://')) {
      try { res = await seguir(url.replace(/^https:/, 'http:')); r.cayoAHttp = true; r.errorHttps = explicarError(e); }
      catch { r.error = explicarError(e); return { red: r, html }; }
    } else { r.error = explicarError(e); return { red: r, html }; }
  }

  const { ultima } = res;
  html = ultima.texto;
  r.cadena = res.cadena;
  r.final = res.final;
  r.estado = ultima.estado;
  r.https = r.final.startsWith('https://');
  r.ttfbMs = ultima.ttfb;
  r.htmlBytes = ultima.bytes;
  const c = ultima.cabeceras;
  r.cabeceras = Object.fromEntries(['server', 'content-type', 'content-encoding', 'cache-control', 'strict-transport-security', 'x-robots-tag', 'x-powered-by', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-aspnet-version', 'x-generator'].filter((k) => c[k]).map((k) => [k, String(c[k]).slice(0, 200)]));
  r.compresion = c['content-encoding'] || null;
  r.autenticacion = [401, 407].includes(r.estado);
  r.proteccion = detectarProteccion(r.estado, c, html);
  if (/html/i.test(c['content-type'] || 'html')) r.palabrasHtml = palabrasDeHtml(html);

  const origen = new URL(r.final).origin;
  const hastaElFinal = async (u) => {
    for (let i = 0; i < 5; i++) {
      const p = await pedir(u, { ms: 10000 });
      if (p.estado < 300 || p.estado >= 400 || !p.cabeceras.location) return p;
      u = new URL(p.cabeceras.location, u).href;
    }
    throw new Error('Demasiadas redirecciones');
  };
  const aparte = [];

  // ¿La versión sin https lleva a la segura?
  if (r.https) {
    aparte.push((async () => {
      try {
        const u = new URL(r.final); u.protocol = 'http:'; u.port = '';
        const p = await pedir(u.href, { cuerpo: false, ms: 10000 });
        const destino = p.cabeceras.location ? new URL(p.cabeceras.location, u.href).href : '';
        r.redirigeHttp = p.estado >= 300 && p.estado < 400 && destino.startsWith('https://') ? 'si' : p.estado < 300 ? 'no' : 'nd';
      } catch { r.redirigeHttp = 'nd'; }
    })());
  }

  // Si se ha quedado en http, ¿es que no hay versión segura o que no lleva a ella?
  if (!r.https && !r.cayoAHttp) {
    aparte.push((async () => {
      try { r.hayHttps = (await pedir(r.final.replace(/^http:/, 'https:'), { cuerpo: false, ms: 10000 })).estado < 400; } catch { /* no la hay */ }
    })());
  }

  // Una sola medida puede pillar al servidor dormido: se repite y vale la mejor.
  aparte.push((async () => {
    for (let i = 0; i < 2; i++) {
      try { r.ttfbMs = Math.min(r.ttfbMs, (await pedir(r.final, { cuerpo: false, ms: 10000 })).ttfb); } catch { break; }
    }
  })());

  aparte.push((async () => {
    try {
      const p = await hastaElFinal(origen + '/robots.txt');
      if (p.estado === 200 && !/<html|<!doctype/i.test(p.texto.slice(0, 500))) {
        r.robots = { existe: true, ...leerRobots(p.texto) };
      }
    } catch { /* sin robots.txt */ }
    if (r.robots.sitemaps.length) { r.sitemap = { existe: true, falta: false, url: r.robots.sitemaps[0] }; return; }
    // Solo «falta» si el servidor dice claramente que no existe. Un 403 o un corte no prueban nada.
    let noEstan = 0;
    const sitios = ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml'];
    for (const s of sitios) {
      try {
        const p = await hastaElFinal(origen + s);
        if (p.estado === 200 && /<(urlset|sitemapindex)\b/i.test(p.texto.slice(0, 3000))) { r.sitemap = { existe: true, falta: false, url: origen + s }; return; }
        // Muchas webs contestan 200 con su página de «no encontrado».
        if ([404, 410].includes(p.estado) || (p.estado === 200 && /<html|<!doctype html/i.test(p.texto.slice(0, 500)))) noEstan++;
      } catch { /* sin respuesta */ }
    }
    r.sitemap.falta = noEstan === sitios.length;
  })());

  await Promise.all(aparte);
  return { red: r, html };
}

/**
 * Comprueba una lista de enlaces. Solo se dan por rotos los que responden «no existe»
 * dos veces seguidas, la segunda pidiendo la página entera: hay servidores que a la
 * petición ligera (HEAD) contestan cualquier cosa.
 */
/** De pocos en pocos: una ráfaga de visitas parece un ataque, y hay alojamientos que bloquean a quien las hace. */
export async function comprobarEnlaces(urls, { max = 30, ms = 12000, aLaVez = 3, alAvanzar } = {}) {
  const lista = [...new Set(urls)].slice(0, max);
  const rotos = [];
  let hechos = 0, negados = 0;
  const NO_EXISTE = [404, 410];
  const seguir = async (inicio, metodo) => {
    let u = inicio;
    for (let i = 0; i < 6; i++) {
      const p = await pedir(u, { metodo, ms, cuerpo: false });
      if (p.estado < 300 || p.estado >= 400 || !p.cabeceras.location) return p.estado;
      u = new URL(p.cabeceras.location, u).href;
    }
    return 0;
  };
  const uno = async (u) => {
    try {
      const primero = await seguir(u, 'HEAD');
      if ([403, 429, 503].includes(primero)) negados++;
      if (NO_EXISTE.includes(primero)) {
        const estado = await seguir(u, 'GET');
        if (NO_EXISTE.includes(estado)) rotos.push({ pedida: u, url: u, estado });
      }
    } catch { /* sin respuesta clara: no se puede afirmar que esté roto */ }
    alAvanzar?.(++hechos, lista.length);
  };
  const cola = [...lista];
  await Promise.all(Array.from({ length: aLaVez }, async () => { while (cola.length && negados < 5) await uno(cola.shift()); }));
  return { comprobados: hechos, sinComprobar: Math.max(0, new Set(urls).size - hechos), rotos };
}

const DOBLES = /\.(com|org|nom|gob|edu|co|net|gov|ac)\.[a-z]{2}$/i;
/** El dominio que se paga: de «www.tienda.negocio.es», «negocio.es». */
export const dominioDe = (host) => host.split('.').slice(DOBLES.test(host) ? -3 : -2).join('.');

/** Lo que rodea a la página: la dirección sin www, la página de error, el certificado, el correo. */
export async function comprobarSitio(red, dom) {
  const r = { gemela: null, error404: null, icono: null, foto: null, certificado: null, correo: null };
  const final = new URL(red.final), host = final.hostname, dominio = dominioDe(host);
  if (/^[\d.]+$|^localhost$/.test(host)) return r;
  const hasta = async (u, ms = 10000) => {
    for (let i = 0; i < 6; i++) {
      const p = await pedir(u, { ms });
      if (p.estado < 300 || p.estado >= 400 || !p.cabeceras.location) return { ...p, url: u };
      u = new URL(p.cabeceras.location, u).href;
    }
    throw new Error('Demasiadas redirecciones');
  };
  const suelta = (p) => p.catch(() => {});

  await Promise.all([
    // Con www y sin www tienen que acabar en la misma dirección.
    suelta((async () => {
      if (host !== dominio && host !== `www.${dominio}`) return;
      const otra = host.startsWith('www.') ? dominio : `www.${dominio}`;
      try {
        const p = await hasta(`${final.protocol}//${otra}/`);
        const acaba = new URL(p.url).hostname;
        r.gemela = { otra, estado: acaba === host ? 'bien' : acaba === otra && p.estado === 200 ? 'repetida' : 'nd' };
      } catch (e) {
        const { tipo } = explicarError(e);
        r.gemela = { otra, estado: tipo === 'dns' ? 'no-existe' : tipo === 'certificado' ? 'certificado' : 'nd' };
      }
    })()),
    suelta((async () => {
      const p = await hasta(`${final.origin}/pagina-que-no-existe-${Date.now().toString(36)}`);
      r.error404 = { estado: p.estado, portada: new URL(p.url).pathname === final.pathname, enlaces: (p.texto.match(/<a\b[^>]*href/gi) || []).length };
    })()),
    suelta((async () => {
      if (dom?.cabecera.favicon) { r.icono = true; return; }
      const p = await hasta(`${final.origin}/favicon.ico`);
      r.icono = p.estado === 200 && p.bytes > 0 && !/html/i.test(p.cabeceras['content-type'] || '') ? true : [404, 410].includes(p.estado) || /html/i.test(p.cabeceras['content-type'] || '') ? false : null;
    })()),
    suelta((async () => {
      const og = dom?.cabecera.ogImagen;
      if (!og) return;
      if (!/^(https?:)?\/\//i.test(og)) { r.foto = { relativa: true, og }; return; }
      const p = await hasta(new URL(og, final).href);
      r.foto = { estado: p.estado, tipo: p.cabeceras['content-type'] || '', bytes: p.bytes };
    })()),
    suelta(new Promise((ok) => {
      if (!red.https) return ok();
      const s = tls.connect({ host, port: Number(final.port) || 443, servername: host, timeout: 8000, rejectUnauthorized: false }, () => {
        const c = s.getPeerCertificate();
        r.certificado = { dias: Math.floor((Date.parse(c.valid_to) - Date.now()) / 86_400_000), protocolo: s.getProtocol() };
        s.end(); ok();
      });
      s.on('error', ok); s.on('timeout', () => { s.destroy(); ok(); });
    })),
    // Sin estas dos fichas en el dominio, cualquiera puede mandar correos haciéndose pasar por el negocio.
    suelta((async () => {
      const falta = (e) => ['ENODATA', 'ENOTFOUND'].includes(e.code);
      const mx = await dns.resolveMx(dominio).catch((e) => (falta(e) ? [] : null));
      if (!mx?.some((m) => m.exchange)) return;
      const txt = async (n) => (await dns.resolveTxt(n).catch((e) => { if (falta(e)) return []; throw e; })).map((x) => x.join(''));
      const spf = (await txt(dominio)).find((x) => /^v=spf1/i.test(x)), dmarc = (await txt(`_dmarc.${dominio}`)).find((x) => /^v=DMARC1/i.test(x));
      r.correo = { dominio, spf: !!spf, dmarc: dmarc ? (/\bp=(\w+)/i.exec(dmarc)?.[1] || 'none').toLowerCase() : null };
    })()),
  ]);
  return r;
}
