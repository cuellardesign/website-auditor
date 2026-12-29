// Función que se ejecuta DENTRO de la página auditada (Playwright la envía al navegador).
// Tiene que ser autosuficiente: no puede usar nada de fuera de su propio cuerpo.
// Solo mide. Qué es un fallo y qué no se decide después, en reglas.mjs.
//
// Lo que se puede señalar en la captura lleva su `caja`: [x, y, ancho, alto] en píxeles
// de la página, contados desde arriba del todo.

export function extraer(anchoDispositivo) {
  const MAX_CAJAS = 12;
  const T = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const dpr = window.devicePixelRatio || 1;
  /** Puntos de ancho que tiene el archivo. */
  const puntos = (i) => window.__auditorFotos?.[i.currentSrc] || i.naturalWidth;
  // Sin etiqueta viewport el móvil pinta la página a ~980 px y la encoge para que quepa:
  // todo se ve más pequeño de lo que dicen los estilos. Esta es esa reducción (1 = sin reducir).
  const escala = anchoDispositivo && vw > anchoDispositivo + 1 ? anchoDispositivo / vw : 1;

  const caja = (el) => {
    const r = el.getBoundingClientRect();
    return [r.left + window.scrollX, r.top + window.scrollY, r.width, r.height].map(Math.round);
  };
  /** Se ve de verdad: ni oculto, ni fuera de la página, ni recortado a un punto (como los «Saltar al contenido»). */
  const visible = (el) => {
    if (!el?.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) return false;
    if (r.right + window.scrollX <= 0 || r.bottom + window.scrollY <= 0) return false;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none') return false;
    return !/inset\((50|100)%/.test(s.clipPath) && !/rect\(0px,? 0px,? 0px,? 0px\)/.test(s.clip);
  };
  const enPliegue = (el) => {
    const r = el.getBoundingClientRect();
    return r.top < vh && r.bottom > 0 && r.left < vw && r.right > 0;
  };
  const cuenta = (sel) => document.querySelectorAll(sel).length;
  const meta = (sel) => T(document.querySelector(sel)?.getAttribute('content'));
  const nombreDe = (src) => {
    let n = String(src);
    try { n = decodeURIComponent(new URL(src, location.href).pathname.split('/').pop() || src); } catch { /* se queda como venía */ }
    return n.length > 38 ? `${n.slice(0, 22)}…${n.slice(-12)}` : n;
  };
  const mediana = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  const marca = (el) => {
    const clases = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + clases;
  };

  // ---------- cabecera del documento ----------
  const tiposLd = new Set();
  const ld = { direccion: false, horario: false, telefono: false, valoracion: false };
  let ldRotos = 0;
  const recorrerLd = (o, nivel = 0) => {
    if (!o || nivel > 5) return;
    if (Array.isArray(o)) return o.forEach((x) => recorrerLd(x, nivel + 1));
    if (typeof o !== 'object') return;
    for (const t of [].concat(o['@type'] || [])) tiposLd.add(String(t));
    if (o.address) ld.direccion = true;
    if (o.openingHours || o.openingHoursSpecification) ld.horario = true;
    if (o.telephone) ld.telefono = true;
    if (o.aggregateRating || o.review) ld.valoracion = true;
    for (const v of Object.values(o)) if (v && typeof v === 'object') recorrerLd(v, nivel + 1);
  };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { recorrerLd(JSON.parse(s.textContent)); } catch { if (T(s.textContent)) ldRotos++; }
  }
  // Los mismos datos se pueden dar con atributos en el HTML (microdatos), y valen igual.
  for (const e of document.querySelectorAll('[itemtype*="schema.org/"]')) tiposLd.add(e.getAttribute('itemtype').split('schema.org/')[1].split(/[\s/]/)[0]);
  const cabecera = {
    titulo: T(document.title),
    descripcion: meta('meta[name="description" i]'),
    lang: T(document.documentElement.getAttribute('lang')),
    viewport: meta('meta[name="viewport" i]'),
    canonical: T(document.querySelector('link[rel="canonical" i]')?.getAttribute('href')),
    robots: meta('meta[name="robots" i]'),
    ogImagen: meta('meta[property="og:image" i], meta[name="og:image" i], meta[name="twitter:image" i]'),
    ogSitio: meta('meta[property="og:site_name" i]'),
    ogTitulo: meta('meta[property="og:title" i], meta[name="og:title" i]'),
    ogDescripcion: meta('meta[property="og:description" i], meta[name="og:description" i]'),
    favicon: !!document.querySelector('link[rel~="icon" i], link[rel="apple-touch-icon" i]'),
    generador: meta('meta[name="generator" i]'),
    tiposLd: [...tiposLd].slice(0, 20),
    ld, ldRotos,
  };

  // ---------- titulares ----------
  const textoTitular = (h) => (T(h.innerText) || T(h.textContent) || T(h.getAttribute('aria-label')) || T(h.querySelector('img[alt]')?.alt) || T(h.querySelector('svg title')?.textContent)).slice(0, 140);
  const encabezados = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible).slice(0, 80)
    .map((h) => ({ n: Number(h.tagName[1]), t: textoTitular(h), px: Math.round(parseFloat(getComputedStyle(h).fontSize)), pliegue: enPliegue(h) }));
  // Un h1 animado o visualmente oculto sigue contando para Google y para los lectores de pantalla.
  const h1 = [...document.querySelectorAll('h1, [role="heading"][aria-level="1"]')].filter((h) => getComputedStyle(h).display !== 'none' && textoTitular(h)).map(textoTitular);
  const estructura = {
    encabezados, h1,
    nav: cuenta('nav, [role="navigation"]'),
    main: cuenta('main, [role="main"]'),
    elementos: document.getElementsByTagName('*').length,
  };

  // ---------- texto y tipografía (recorre los textos visibles) ----------
  const TEL = /(?<![\d.,/-])(?:(?:\+|00)34[\s.-]?)?[6789](?:[\s.-]?\d){8}(?![\d/-])/;
  const familias = {}, tamanos = {};
  const telefonosTexto = [], diminutos = [], relleno = [], correosTexto = [];
  const RELLENO = /lorem ipsum|dolor sit amet|tu texto aqu[ií]|a[ñn]ade (aqu[ií] )?tu texto|haz clic (aqu[ií] )?para editar|click (here )?to edit|add your (text|content)|your (text|content) here|just another wordpress site|otro sitio realizado con wordpress|^¡?hola,? mundo!$|^hello world!$|@(example|tudominio|midominio|yourdomain|dominio)\.(com|es)|(?<!\d)123[ .-]?456[ .-]?789(?!\d)/i;
  const CORREO = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
  let caracteres = 0, nodos = 0, palabrasPliegue = 0;
  const vistos = new Map();
  const caminante = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (caminante.nextNode() && nodos < 6000) {
    const txt = T(caminante.currentNode.nodeValue);
    const padre = caminante.currentNode.parentElement;
    if (txt.length < 2 || !padre || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(padre.tagName)) continue;
    let info = vistos.get(padre);
    if (info === undefined) {
      if (!visible(padre)) { vistos.set(padre, null); continue; }
      const s = getComputedStyle(padre);
      info = { fam: s.fontFamily.split(',')[0].replace(/["']/g, '').trim().toLowerCase(), px: Math.round(parseFloat(s.fontSize) * 10) / 10, pliegue: enPliegue(padre) };
      vistos.set(padre, info);
    }
    if (!info) continue;
    nodos++;
    caracteres += txt.length;
    familias[info.fam] = (familias[info.fam] || 0) + txt.length;
    tamanos[info.px] = (tamanos[info.px] || 0) + txt.length;
    if (info.pliegue) palabrasPliegue += txt.split(' ').length;
    if (info.px * escala < 11 && diminutos.length < MAX_CAJAS) diminutos.push({ t: txt.slice(0, 40), caja: caja(padre) });
    if (relleno.length < 4 && RELLENO.test(txt)) relleno.push({ t: txt.slice(0, 60), caja: caja(padre) });
    const correo = CORREO.exec(txt);
    if (correo && correosTexto.length < 4 && !padre.closest('a[href], form, pre, code')) correosTexto.push({ t: correo[0], caja: caja(padre) });
    const tel = TEL.exec(txt);
    const esIp = tel && /^\d{1,3}(\.\d{1,3}){3}$/.test(tel[0]) && tel[0].split('.').every((x) => x <= 255);
    if (tel && !esIp && !padre.closest('a[href]') && telefonosTexto.length < 4) {
      // Nueve cifras seguidas pueden ser un número de registro: solo es seguro si va escrito como teléfono.
      const alrededor = T(padre.parentElement?.innerText).slice(0, 200);
      const seguro = /\+34|\d[\s.-]\d/.test(tel[0]) || /tel|tfno|tlf|ll[aá]ma|m[oó]vil|whats|cita|reserv/i.test(alrededor);
      telefonosTexto.push({ t: tel[0].trim(), seguro, caja: caja(padre) });
    }
  }
  const reparto = (obj, minimo) => Object.entries(obj).map(([k, v]) => ({ k, parte: Math.round((v / Math.max(caracteres, 1)) * 1000) / 1000 }))
    .filter((x) => x.parte >= minimo).sort((a, b) => b.parte - a.parte).slice(0, 12);
  const parrafos = [...document.querySelectorAll('p, li')].filter((p) => T(p.innerText).length > 150 && visible(p)).slice(0, 60);
  const medidasParrafo = parrafos.map((p) => {
    const s = getComputedStyle(p), fs = parseFloat(s.fontSize);
    const lh = s.lineHeight === 'normal' ? fs * 1.2 : parseFloat(s.lineHeight);
    const lineas = Math.max(1, Math.round(p.offsetHeight / lh));
    return { inter: Math.round((lh / fs) * 100) / 100, largo: Math.round(T(p.innerText).length / lineas), caja: caja(p) };
  });
  const pequeno = Object.entries(tamanos).filter(([k]) => Number(k) * escala < 11).reduce((a, [, v]) => a + v, 0);
  const moda = Object.entries(tamanos).sort((a, b) => b[1] - a[1])[0];
  const interlineado = mediana(medidasParrafo.map((m) => m.inter)), caracteresPorLinea = mediana(medidasParrafo.map((m) => m.largo));
  const tipografia = {
    familias: reparto(familias, 0.03),
    base: moda ? Number(moda[0]) : null,
    partePequena: Math.round((pequeno / Math.max(caracteres, 1)) * 1000) / 1000,
    diminutos, interlineado, caracteresPorLinea,
    parrafosMedidos: parrafos.length,
    parrafosJuntos: medidasParrafo.filter((m) => m.inter < 1.3).slice(0, 4).map((m) => ({ caja: m.caja })),
    parrafosAnchos: medidasParrafo.filter((m) => m.largo > 110).slice(0, 4).map((m) => ({ caja: m.caja })),
  };
  const textoCompleto = document.body.innerText || '';
  const texto = {
    muestra: textoCompleto.slice(0, 60000),
    palabras: (textoCompleto.match(/[\p{L}\p{N}]{2,}/gu) || []).length,
    palabrasPliegue,
    titularesPliegue: encabezados.filter((h) => h.pliegue && h.t).map((h) => h.t).slice(0, 5),
    telefonos: telefonosTexto,
    relleno, correos: correosTexto,
    idioma: (() => {
      const m = textoCompleto.slice(0, 40000).toLowerCase().match(/\p{L}+/gu) || [], tiene = (a) => m.filter((x) => a.includes(x)).length;
      const es = tiene(['que', 'los', 'las', 'para', 'con', 'una', 'por', 'del', 'más', 'nuestro', 'nuestra', 'está']), en = tiene(['the', 'and', 'with', 'for', 'your', 'you', 'our', 'this', 'from', 'are']);
      return es > 25 && es > en * 5 ? 'es' : en > 25 && en > es * 5 ? 'en' : null;
    })(),
  };

  // ---------- imágenes ----------
  const imgs = [...document.images];
  const im = { total: imgs.length, rotas: [], grandes: [], borrosas: [], deformadas: [], formatos: {} };
  for (const i of imgs) {
    const src = i.currentSrc || i.getAttribute('src') || '';
    if (!src) continue; // sin dirección todavía: la pondrá un script al llegar a ella
    const ext = (/\.(jpe?g|png|webp|avif|gif|svg|bmp|ico)(?:$|[?#])/i.exec(src)?.[1] || (src.startsWith('data:') ? 'incrustada' : 'otro')).toLowerCase().replace('jpeg', 'jpg');
    im.formatos[ext] = (im.formatos[ext] || 0) + 1;
    if (src.startsWith('data:') || !i.complete || !visible(i)) continue;
    const nombre = nombreDe(src);
    if (i.naturalWidth === 0) { im.rotas.push({ t: nombre, src: new URL(src, location.href).href, caja: caja(i) }); continue; }
    if (ext === 'svg') continue;
    // offsetWidth es el tamaño en la maquetación: no le afectan los giros ni los zooms de una animación.
    const w = i.offsetWidth, h = i.offsetHeight, s = getComputedStyle(i);
    if (puntos(i) > w * dpr * 2 && puntos(i) > 1000) im.grandes.push({ t: nombre, real: puntos(i), visto: w, caja: caja(i) });
    if (s.objectFit !== 'fill' && s.objectFit !== 'cover') continue;
    if (w > puntos(i) * 1.6 && w > 200 && s.filter === 'none' && s.mixBlendMode === 'normal' && !/sombra|shadow|blur|glow|grain|noise|textur/i.test(`${src} ${i.className}`)) im.borrosas.push({ t: nombre, real: puntos(i), visto: w, caja: caja(i) });
    if (s.objectFit === 'fill' && w > 60 && h > 60) {
      const real = i.naturalWidth / i.naturalHeight, mostrado = w / h;
      const relleno = parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + parseFloat(s.borderLeftWidth);
      if (!relleno && Math.abs(real - mostrado) / real > 0.2) im.deformadas.push({ t: nombre, caja: caja(i) });
    }
  }

  // ---------- enlaces ----------
  const REDES = { facebook: /facebook\.com|fb\.com/, instagram: /instagram\.com/, tiktok: /tiktok\.com/, youtube: /youtube\.com|youtu\.be/, linkedin: /linkedin\.com/, x: /\/\/(www\.)?(twitter|x)\.com/ };
  const RESERVAS = /booking\.com|thefork|eltenedor|covermanager|calendly|treatwell|booksy|wubook|opentable|airbnb|doctoralia|fresha|reservio|simplybook|bookitit|timify|koalendar|resengo|restaurantes\.com|\/\/cal\.com|setmore|acuityscheduling|mesa247|dish\.co|sevenrooms/i;
  const LEGAL = /aviso[\s-]*legal|privacidad|cookies|condiciones|t[eé]rminos|legal[\s-]*notice|privacy|\bterms\b|\blegal\b|impressum/i;
  const nombreEnlace = (a) => T(a.innerText) || T(a.getAttribute('aria-label')) || T(a.getAttribute('title')) || T(a.querySelector('img[alt]')?.alt) || '';
  const VAGO = /^(leer m[aá]s|ver m[aá]s|m[aá]s( info(rmaci[oó]n)?)?|(pincha |haz clic |clic |click )?aqu[ií]|haz clic|click here|here|read more|learn more|more|saber m[aá]s|info|enlace|link)\s*[›»→.>…]*$/i;
  const en = { total: 0, conTexto: 0, vagos: [], redesVacias: [], telMal: [], fuera: [], conCodigo: 0, internos: [], externos: 0, tel: [], correo: [], whatsapp: [], mapas: [], redes: [], reservas: [], legales: [] };
  const internos = new Map();
  for (const a of document.querySelectorAll('a[href]')) {
    en.total++;
    const crudo = a.getAttribute('href') || '', nombre = nombreEnlace(a);
    const aLaVista = visible(a), sitio = aLaVista ? caja(a) : null;
    if (aLaVista && nombre) {
      en.conTexto++;
      if (VAGO.test(T(a.innerText)) && !a.getAttribute('aria-label') && !a.title) en.vagos.push({ t: nombre, caja: sitio });
    }
    if (/^tel:/i.test(crudo)) {
      const numero = decodeURIComponent(crudo.slice(4).replace(/%(?![0-9a-f]{2})/gi, '')), cifras = numero.replace(/\D/g, '');
      if (!cifras || /[a-z]/i.test(numero.replace(/;?ext.*$/i, '')) || (cifras.length > 4 && cifras.length < 7) || /^(\d)\1+$|^(34)?123456789$/.test(cifras)) en.telMal.push({ t: numero.slice(0, 30) || '(vacío)', caja: sitio });
      en.tel.push(crudo.slice(4, 30)); continue;
    }
    if (/^mailto:/i.test(crudo)) { en.correo.push(crudo.slice(7).split('?')[0].slice(0, 60)); continue; }
    if (/wa\.me\/|(api|web)\.whatsapp\.com|^whatsapp:|walink\./i.test(crudo)) { en.whatsapp.push(crudo.slice(0, 80)); continue; }
    if (LEGAL.test(nombre) || LEGAL.test(crudo)) en.legales.push((nombre || crudo).slice(0, 40));
    if (crudo === '' || crudo === '#' || /^javascript:/i.test(crudo)) continue;
    let u; try { u = new URL(crudo, location.href); } catch { continue; }
    if (!/^https?:$/.test(u.protocol)) continue;
    if (/google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|maps\.google|maps\.apple\.com|waze\.com/i.test(u.href)) en.mapas.push(u.href.slice(0, 80));
    if (RESERVAS.test(u.href)) en.reservas.push(u.hostname);
    for (const [red, re] of Object.entries(REDES)) {
      if (!re.test(u.href)) continue;
      if (u.pathname.length <= 1 && !u.search) en.redesVacias.push({ t: red, caja: sitio });
      else if (!en.redes.includes(red)) en.redes.push(red);
    }
    if (u.hostname.replace(/^www\./, '') === location.hostname.replace(/^www\./, '')) {
      u.hash = '';
      if (!internos.has(u.href)) internos.set(u.href, { url: u.href, texto: nombre.slice(0, 60), caja: sitio });
      if (/[?&](p|id|page_id|cat|idioma|seccion|art|option)=/i.test(u.search)) en.conCodigo++;
    } else { en.externos++; if (en.fuera.length < 25 && !en.fuera.some((x) => x.url === u.href)) en.fuera.push({ url: u.href, texto: nombre.slice(0, 60), caja: sitio }); }
  }
  en.internos = [...internos.values()].slice(0, 200);
  for (const k of ['tel', 'correo', 'whatsapp', 'mapas', 'reservas', 'legales']) en[k] = [...new Set(en[k])].slice(0, 8);

  // ---------- tamaño y separación de lo que se pulsa (WCAG 2.5.8) ----------
  // Un botón pequeño es válido si alrededor de su centro cabe un círculo de 24 px sin tocar otro botón.
  const pulsables = [...document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"]')].filter(visible).slice(0, 600).map((el) => {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    const propio = T(el.innerText).length;
    // Un enlace dentro de una frase, o una casilla con su etiqueta, están exentos.
    const exento = (el.tagName === 'A' && s.display.startsWith('inline') && T(el.parentElement?.innerText).length - propio > 25) || /^(checkbox|radio)$/.test(el.type || '');
    return { el, exento, x: r.left * escala, y: r.top * escala, w: r.width * escala, h: r.height * escala };
  });
  const RADIO = 12;
  const invade = (a, b) => {
    const cx = a.x + a.w / 2, cy = a.y + a.h / 2;
    const dx = Math.max(b.x - cx, 0, cx - (b.x + b.w)), dy = Math.max(b.y - cy, 0, cy - (b.y + b.h));
    return Math.hypot(dx, dy) < RADIO;
  };
  const apretados = pulsables.filter((a) => !a.exento && Math.min(a.w, a.h) < 24 && pulsables.some((b) => b !== a && !a.el.contains(b.el) && !b.el.contains(a.el) && invade(a, b)));
  const tactil = {
    total: pulsables.length, apretadosN: apretados.length,
    apretados: apretados.slice(0, MAX_CAJAS).map((a) => ({ t: `${(T(a.el.innerText) || T(a.el.getAttribute('aria-label')) || marca(a.el)).slice(0, 30)} (${Math.round(a.w)}×${Math.round(a.h)} px)`, caja: caja(a.el) })),
  };

  // ---------- llamadas a la acción, formularios y menú ----------
  const CTA = /reserv|pide\b|pedir|solicit|contact|ll[aá]m|presupuesto|\bcita\b|compr|carrito|whats?app|escr[ií]be|empez|empiez|pru[eé]ba|suscr[ií]b|inscr[ií]b|ap[uú]nt|c[oó]mo llegar|\bbook|\bcall\b|\bbuy\b|order now|quote|sign up|get started/i;
  const ctas = pulsables.map(({ el }) => ({ t: (T(el.innerText) || T(el.value) || T(el.getAttribute('aria-label'))).slice(0, 45), href: el.getAttribute('href') || '', el }))
    .filter((c) => /^(tel|mailto):|wa\.me|whatsapp/i.test(c.href) || (c.t && CTA.test(c.t))).slice(0, 30)
    .map((c) => ({ t: c.t || c.href.slice(0, 30), reserva: RESERVAS.test(c.href) || /reserv|\bcita\b|\bbook/i.test(c.t), pliegue: enPliegue(c.el) }));
  const etiquetaDe = (c) => T([c.getAttribute('aria-label'), c.labels?.[0]?.innerText, c.placeholder, c.name, c.id].filter(Boolean).join(' ')).slice(0, 80);
  const formularios = [...document.forms].filter(visible).slice(0, 8).map((f) => {
    const campos = [...f.querySelectorAll('input, select, textarea')].filter((c) => !/^(hidden|submit|button|image|reset|checkbox|radio|file|search)$/.test(c.type) && visible(c));
    // Con el tipo bueno, el móvil saca el teclado con la @ o el de números.
    const sinTeclado = campos.filter((c) => c.type === 'text' && !c.inputMode && /\be-?mail\b|\bcorreo\b|tel[eé]fono|\bm[oó]vil\b|\bphone\b/i.test(etiquetaDe(c)));
    return {
      campos: campos.length, contacto: campos.length >= 2 && campos.some((c) => c.tagName === 'TEXTAREA' || /^(email|tel)$/.test(c.type) || /mail|correo|tel[eé]f/i.test(etiquetaDe(c))) && !campos.some((c) => c.type === 'password'),
      inseguro: location.protocol === 'https:' && /^http:/i.test(f.action || ''),
      privacidad: /privacidad|protecci[oó]n de datos|privacy|rgpd|gdpr/i.test(`${f.innerText} ${f.parentElement?.innerText.slice(0, 3000)}`),
      sinTeclado: sinTeclado.slice(0, 4).map((c) => ({ t: etiquetaDe(c).slice(0, 30), caja: caja(c) })), caja: caja(f),
    };
  });
  // Una ventana encima del contenido nada más entrar. Se mira qué hay de verdad en una rejilla de puntos.
  const tapado = (() => {
    const golpes = new Map();
    for (let i = 1; i < 8; i++) for (let j = 1; j < 12; j++) {
      let fijo = null;
      for (let el = document.elementFromPoint((vw * i) / 8, (vh * j) / 12); el && el !== document.body; el = el.parentElement) if (getComputedStyle(el).position === 'fixed' || el.matches('dialog[open]')) fijo = el;
      if (fijo) golpes.set(fijo, (golpes.get(fijo) || 0) + 1);
    }
    const [el, n] = [...golpes].sort((a, b) => b[1] - a[1])[0] || [];
    if (!el || n / 77 < 0.3) return null;
    const pinta = `${el.id} ${el.className?.baseVal ?? el.className} ${el.getAttribute('role')}`, suyo = T(el.innerText);
    const esVentana = el.matches('dialog, [role="dialog"], [aria-modal="true"]') || !!el.querySelector('[role="dialog"], [aria-modal="true"]') || /modal|pop-?up|cookie|consent|newsletter|gdpr|cmp|lightbox/i.test(pinta);
    return esVentana && suyo.length > 10 && suyo.length < T(document.body.innerText).length * 0.6 ? { parte: Math.round((n / 77) * 100) / 100, t: suyo.slice(0, 60), caja: caja(el) } : null;
  })();
  const falsosBotones = [...document.querySelectorAll('div[onclick], span[onclick], img[onclick], li[onclick], td[onclick], div[role="button"], span[role="button"]')]
    .filter((el) => visible(el) && el.tabIndex < 0 && !el.querySelector('a[href], button') && !el.closest('a[href], button')).slice(0, 30).map((el) => ({ t: (T(el.innerText) || marca(el)).slice(0, 40), caja: caja(el) }));
  const formularioContacto = [...document.forms].some((f) => f.querySelector('textarea, input[type="email"], input[type="tel"]') && f.querySelectorAll('input:not([type="hidden"]), textarea').length >= 2)
    || cuenta('iframe[src*="forms.gle"], iframe[src*="docs.google.com/forms"], iframe[src*="typeform"], iframe[src*="jotform"]') > 0;
  const zonaMenu = document.querySelector('nav, [role="navigation"], header, #header, .header, [class*="navbar"], [class*="menu"]');
  const menu = {
    textos: zonaMenu ? [...zonaMenu.querySelectorAll('a[href]')].map((a) => T(a.innerText)).filter(Boolean).slice(0, 20) : [],
    enlacesVisibles: pulsables.filter((p) => p.el.tagName === 'A' && p.y < 160 && p.y >= 0).length,
    // Cualquier cosa pulsable y pequeña en la franja de arriba sirve para abrir un menú, se llame como se llame.
    boton: [...document.querySelectorAll('button, [role="button"], a, label, summary, div, span, svg')].some((el) => {
      const r = el.getBoundingClientRect();
      if (r.top > 140 || r.width > 130 || r.height > 130 || r.width < 14 || !visible(el)) return false;
      return el.tagName === 'BUTTON' || el.tagName === 'SUMMARY' || el.hasAttribute('aria-expanded') || el.getAttribute('role') === 'button' || getComputedStyle(el).cursor === 'pointer' || /menu|menú|burger|hamb|toggle/i.test(marca(el));
    }),
  };

  // ---------- ¿la página se mueve de lado? ----------
  // No basta con que algo sobresalga: muchas webs lo recortan. Se intenta mover de verdad, y se mira
  // si el móvil ha tenido que alejar la página para que quepa (entonces ve más ancho del que tiene).
  let desborde = null;
  const antes = [window.scrollX, window.scrollY];
  window.scrollTo({ left: 200, top: antes[1], behavior: 'instant' });
  const alejada = /device-width/i.test(document.querySelector('meta[name="viewport" i]')?.content || '') ? window.innerWidth - document.documentElement.clientWidth : 0;
  const movido = Math.max(window.scrollX, anchoDispositivo < 768 && alejada > 4 ? alejada : 0);
  window.scrollTo({ left: antes[0], top: antes[1], behavior: 'instant' });
  if (movido > 4) {
    const fuera = [...document.querySelectorAll('body *')].filter((e) => visible(e) && e.getBoundingClientRect().right > vw + 4 && getComputedStyle(e).position !== 'fixed');
    const hojas = fuera.filter((e) => !fuera.some((o) => o !== e && e.contains(o)));
    desborde = { movido: Math.round(movido), ventana: vw, culpables: hojas.slice(0, 4).map((e) => ({ t: marca(e), caja: caja(e) })) };
  }

  // ---------- técnicas antiguas y webs sin estilo ----------
  const tablas = [...document.querySelectorAll('table')].filter((t) => !t.querySelector('th, caption') && t.querySelector('img, table, form, h1, h2, h3, nav, ul') && visible(t) && t.getBoundingClientRect().width > vw * 0.6);
  const legado = {
    etiquetas: ['font', 'center', 'marquee', 'blink', 'frameset', 'frame'].map((t) => [t, cuenta(t)]).filter(([, n]) => n > 0),
    tablas: tablas.length,
    flash: cuenta('object[data$=".swf" i], embed[src$=".swf" i], object[classid*="D27CDB6E" i]'),
    jquery: (() => { try { return window.jQuery?.fn?.jquery || null; } catch { return null; } })(),
    bootstrap: (() => { try { return window.bootstrap?.Tooltip?.VERSION || window.jQuery?.fn?.tooltip?.Constructor?.VERSION || null; } catch { return null; } })(),
  };
  const anclas = [...document.querySelectorAll('a[href]')].filter(visible);
  const estilo = {
    fuenteDefecto: /^(times new roman|times|serif)$/.test(reparto(familias, 0)[0]?.k || ''),
    enlaces: anclas.length,
    enlacesAzules: anclas.filter((a) => /^rgb\(0, 0, (238|255)\)$/.test(getComputedStyle(a).color)).length,
  };

  // ---------- aspecto: letra, color, formas, aire y fotos ----------
  const tono = (c) => {
    const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c);
    if (!m || m[4] === '0') return null;
    const [r, g, b] = [m[1], m[2], m[3]].map((n) => n / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return { h: 0, s: 0, l };
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: d / (1 - Math.abs(2 * l - 1)), l };
  };
  const todos = [...document.querySelectorAll('body *')].slice(0, 5000).filter(visible);
  const estilos = todos.map((el) => [el, getComputedStyle(el)]);
  const aspecto = (() => {
    const AVISO = '[class*="cookie" i], [id*="cookie" i], [class*="consent" i], [id*="consent" i], [aria-modal="true"]';
    const DE_OTROS = 'a[href*="facebook."], a[href*="instagram."], a[href*="wa.me"], a[href*="whatsapp"], a[href*="youtube."], a[href*="tiktok."], a[href*="linkedin."], a[href*="twitter."], a[href*="//x.com"], a[href*="google."]';
    const propio = (el) => T([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' '));
    const px = (s) => parseFloat(s.fontSize);
    const textos = estilos.filter(([el]) => el instanceof HTMLElement).map(([el, s]) => ({ el, s, t: propio(el) })).filter((x) => x.t && !x.el.closest(AVISO));

    // Lo más grande que se lee nada más entrar. Los titulares animados van letra a letra: se mira el conjunto.
    const arriba = textos.filter((x) => enPliegue(x.el) && T(x.el.innerText.length > 3 ? x.el.innerText : x.el.parentElement.innerText).length > 3);
    const mayor = arriba.reduce((m, x) => (!m || px(x.s) > px(m.s) ? x : m), null);
    const bloque = mayor?.el.closest('h1, h2, h3, p') || mayor?.el;

    // Tamaños de letra: 15 y 16 px son el mismo a ojo. Uno que sale una vez no es un tamaño más.
    const porPx = {};
    for (const x of textos) if (x.t.length > 1) porPx[Math.round(px(x.s))] = (porPx[Math.round(px(x.s))] || 0) + 1;
    const tamanosDeLetra = [];
    for (const n of Object.keys(porPx).filter((k) => porPx[k] >= 2).map(Number).sort((x, y) => x - y)) if (!tamanosDeLetra.length || n > tamanosDeLetra.at(-1) * 1.07) tamanosDeLetra.push(n);

    // Colores vivos, juntos por familia. Ni grises, ni fotos, ni los logos de otras empresas.
    const usos = [];
    for (const [el, s] of estilos) {
      if (el.closest(AVISO) || el.closest(DE_OTROS) || el.closest('svg, iframe')) continue;
      const fondo = tono(s.backgroundColor), area = el.offsetWidth * el.offsetHeight;
      if (fondo && fondo.s > 0.35 && fondo.l > 0.15 && fondo.l < 0.88 && area > 600) usos.push({ h: fondo.h, c: s.backgroundColor, el, area });
      const letra = propio(el).length > 2 && tono(s.color);
      if (letra && letra.s > 0.4 && letra.l > 0.2 && letra.l < 0.8) usos.push({ h: letra.h, c: s.color, el, area: 0 });
    }
    const colores = [];
    for (const u of usos) {
      const g = colores.find((c) => Math.min(Math.abs(c.h - u.h), 360 - Math.abs(c.h - u.h)) < 24);
      if (g) { g.n++; g.area += u.area; } else colores.push({ ...u, n: 1 });
    }
    const vivos = colores.filter((c) => c.n >= 3 || c.area > vw * vh * 0.05);

    // Botones: los que tienen caja propia. Se comparan por la forma de las esquinas.
    const esquina = (el, s) => { const r = parseFloat(s.borderTopLeftRadius) || 0; return r < 1 ? 'rectas' : r >= el.offsetHeight / 2 - 1 ? 'de píldora' : r <= 6 ? 'algo redondas' : 'muy redondas'; };
    const conCaja = (s) => (tono(s.backgroundColor) || s.backgroundImage !== 'none' || (parseFloat(s.borderTopWidth) >= 1 && parseFloat(s.borderLeftWidth) >= 1 && tono(s.borderTopColor)));
    const botones = estilos.filter(([el, s]) => el.matches('a[href], button, input[type="submit"], [role="button"]') && !el.closest(AVISO) && conCaja(s) && el.offsetHeight >= 30 && el.offsetHeight <= 90 && el.offsetWidth >= 70 && el.offsetWidth <= 460 && /^.{2,34}$/.test(T(el.innerText || el.value)));
    const formasBoton = {};
    for (const [el, s] of botones) (formasBoton[esquina(el, s)] ??= []).push(el);

    const radios = {};
    for (const [el, s] of estilos) {
      const r = Math.round(parseFloat(s.borderTopLeftRadius) || 0);
      if (el.offsetWidth * el.offsetHeight < 1500 || el.closest(AVISO) || !(el.tagName === 'IMG' || conCaja(s))) continue;
      const k = !r ? 0 : r >= Math.min(el.offsetHeight, el.offsetWidth) / 2 - 1 || s.borderTopLeftRadius.endsWith('%') ? 'redondo' : r;
      radios[k] = (radios[k] || 0) + 1;
    }

    // Aire: dónde empieza la letra de verdad, no su caja.
    const filo = (el) => { const r = document.createRange(); r.selectNodeContents(el); const c = [...r.getClientRects()].filter((x) => x.width > 3); return c.length ? { izq: Math.min(...c.map((x) => x.left)), der: Math.max(...c.map((x) => x.right)) } : null; };
    let bloques = 0; const pegados = [], margenes = {};
    for (const x of textos) {
      if (x.t.length < 20 || !/^(P|H[1-6]|LI|DIV|A|SPAN|BLOCKQUOTE)$/.test(x.el.tagName)) continue;
      const g = filo(x.el);
      if (!g || g.izq < -1 || g.izq > vw || g.der > vw + 1) continue; // lo que va por fuera es un carrusel
      bloques++;
      let caja1 = x.el, corta = false;
      while (caja1 && caja1 !== document.body && !(tono(getComputedStyle(caja1).backgroundColor) || parseFloat(getComputedStyle(caja1).borderLeftWidth) >= 1)) caja1 = caja1.parentElement;
      if (caja1 && caja1 !== document.body && caja1.offsetHeight > 60 && caja1.offsetWidth > 140 && getComputedStyle(caja1).display !== 'inline') {
        const r = caja1.getBoundingClientRect(), padre = tono(getComputedStyle(caja1.parentElement || document.body).backgroundColor), suyo = tono(getComputedStyle(caja1).backgroundColor);
        corta = g.izq - r.left < 5 && r.width < vw - 4 && (parseFloat(getComputedStyle(caja1).borderLeftWidth) >= 1 || (suyo && Math.abs(suyo.l - (padre?.l ?? 1)) > 0.04));
      }
      if (g.izq < 9 || corta) pegados.push(x.el);
      // El margen de lo que no va dentro de una caja: en el móvil debería ser siempre el mismo.
      if ((!caja1 || caja1 === document.body || caja1.offsetWidth >= vw - 4) && /^(start|left|justify)$/.test(x.s.textAlign) && g.izq >= 9 && g.izq < vw * 0.3 && x.el.tagName !== 'LI') (margenes[Math.round(g.izq / 3)] ??= []).push(x.el);
    }

    const enOrden = Object.values(margenes).sort((x, y) => y.length - x.length), sueltosDeMargen = enOrden.slice(1).flat();

    // Titulares que acaban con una sola palabra en la última línea.
    const titulares = todos.filter((el) => /^H[1-3]$/.test(el.tagName) && T(el.innerText).split(' ').length >= 4 && !el.querySelector('br') && !el.closest(AVISO)).slice(0, 40);
    const viudas = titulares.filter((el) => {
      const r = document.createRange(); r.selectNodeContents(el);
      const lineas = [];
      for (const c of r.getClientRects()) { if (c.width < 2) continue; const l = lineas.find((x) => Math.abs(x.y - (c.top + c.height / 2)) < c.height * 0.5); if (l) { l.izq = Math.min(l.izq, c.left); l.der = Math.max(l.der, c.right); } else lineas.push({ y: c.top + c.height / 2, izq: c.left, der: c.right }); }
      const anchos = lineas.sort((x, y) => x.y - y.y).map((l) => l.der - l.izq);
      return anchos.length >= 2 && anchos.at(-1) < Math.max(...anchos) * 0.24;
    });

    // Fotos sin puntos de sobra: en una pantalla buena se ven blandas. Las sombras y los fondos difuminados no cuentan.
    const grandes = estilos.filter(([el, s]) => el.tagName === 'IMG' && el.naturalWidth > 1 && el.offsetWidth >= 180 && el.offsetHeight >= 120 && !/\.svg|logo/i.test(`${el.currentSrc} ${el.className}`) && parseFloat(s.opacity) > 0.6 && s.mixBlendMode === 'normal' && s.filter === 'none' && s.objectFit !== 'contain').map(([el]) => el);
    const blandas = grandes.filter((el) => puntos(el) < Math.min(el.offsetWidth, vw) * 1.4);

    const largos = [...document.querySelectorAll('p, li, div')].filter((p) => propio(p).length > 150 && visible(p) && !p.closest(AVISO)).slice(0, 60);
    const incomodos = largos.map((p) => {
      const s = getComputedStyle(p), n = Math.round(p.offsetHeight / (parseFloat(s.lineHeight) || px(s) * 1.2));
      const que = s.textTransform === 'uppercase' || propio(p) === propio(p).toUpperCase() ? 'en mayúsculas' : s.textAlign === 'center' && n >= 5 ? 'centrado' : s.textAlign === 'justify' && vw < 768 && s.hyphens !== 'auto' ? 'justificado' : '';
      return que && { que, el: p };
    }).filter(Boolean);

    const fotos = estilos.filter(([el, s]) => el.offsetWidth >= 200 && el.offsetHeight >= 140 && !el.closest(AVISO) && ((el.tagName === 'IMG' && el.naturalWidth > 100) || /^(VIDEO|CANVAS)$/.test(el.tagName) || (el.tagName === 'IFRAME' && /youtube|vimeo/.test(el.src)) || /url\(/.test(s.backgroundImage))).map(([el]) => el);
    const dibujos = estilos.filter(([el]) => el.tagName === 'svg' && el.getBoundingClientRect().width >= 180 && el.getBoundingClientRect().height >= 140).length;
    const tapa = Math.max(0, ...fotos.map((el) => { const r = el.getBoundingClientRect(); return (Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left)) * Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top))) / (vw * vh); }));

    const enCabecera = (el) => { const r = el.getBoundingClientRect(); return r.top >= -4 && r.top < 230 && r.width >= 24 && r.height >= 12; };
    const raiz = (a) => { try { const u = new URL(a.href); return u.origin === location.origin && /^\/([a-z]{2}\/?|index\.\w+|inicio\/?|home\/?)?$/i.test(u.pathname); } catch { return false; } };
    const marcaArriba = todos.some((el) => enCabecera(el) && ((el.matches('a[href]') && raiz(el) && (T(el.innerText).length > 1 || el.querySelector('img, svg'))) || (/^(IMG|svg|SVG|PICTURE)$/.test(el.tagName) && el.getBoundingClientRect().width >= 50 && (/logo|brand|marca/i.test(`${marca(el)} ${el.alt || ''} ${el.src || ''} ${el.parentElement.className}`))) || /logo|brand/i.test(`${el.id} ${el.className?.baseVal ?? el.className}`)));
    const deMenu = new Set(todos.filter((el) => el.matches('nav a[href], header a[href], [role="navigation"] a[href], [class*="menu" i] a[href]') && enCabecera(el) && T(el.innerText).length > 1).map((el) => T(el.innerText)));

    // Un trozo enorme sin nada: puede ser un espacio a propósito o algo que no ha llegado a salir.
    let hueco = null;
    if (!document.querySelector('.pin-spacer') && !estilos.some(([el, s]) => s.position === 'sticky' && el.offsetHeight > vh * 0.7)) {
      const tramos = [...textos.map((x) => x.el), ...fotos, ...todos.filter((el) => /^(IMG|svg|INPUT|TEXTAREA|IFRAME|HR|VIDEO|CANVAS)$/.test(el.tagName))].map((el) => { const r = el.getBoundingClientRect(); return [r.top + scrollY, r.bottom + scrollY]; }).sort((x, y) => x[0] - y[0]);
      let hasta = 0;
      for (const [de, a] of tramos) { if (de - hasta > Math.max(700, vh * 0.95) && (!hueco || de - hasta > hueco.alto)) hueco = { y: Math.round(hasta), alto: Math.round(de - hasta), caja: [0, Math.round(hasta), vw, Math.round(de - hasta)] }; hasta = Math.max(hasta, a); }
    }

    return {
      titular: mayor && { t: T(bloque.innerText).slice(0, 70), px: Math.round(px(mayor.s)), alto: Math.round((bloque.offsetHeight / vh) * 100) / 100, caja: caja(bloque) }, tapa: Math.round(tapa * 100) / 100,
      tamanos: tamanosDeLetra, colores: vivos.map((c) => ({ c: c.c, t: marca(c.el), caja: caja(c.el) })).slice(0, 12), nColores: vivos.length,
      botones: { total: botones.length, formas: Object.entries(formasBoton).map(([k, els]) => ({ k, n: els.length, t: T(els[0].innerText || els[0].value).slice(0, 34), caja: caja(els[0]) })) },
      radios: Object.keys(radios).filter((k) => radios[k] >= 2),
      bloques, pegados: pegados.length, pegadosDonde: pegados.slice(0, 4).map((el) => ({ t: T(el.innerText).slice(0, 40), caja: caja(el) })),
      largos: largos.length, incomodos: incomodos.length, incomodosDonde: incomodos.slice(0, 4).map((x) => ({ que: x.que, t: x.que, caja: caja(x.el) })),
      margen: { total: enOrden.flat().length, fuera: sueltosDeMargen.length, px: enOrden[0] ? Math.round(filo(enOrden[0][0])?.izq ?? 0) : null, donde: sueltosDeMargen.slice(0, 5).map((el) => ({ t: T(el.innerText).slice(0, 40), caja: caja(el) })) },
      titulares: titulares.length, viudas: viudas.length, viudasDonde: viudas.slice(0, 5).map((el) => ({ t: T(el.innerText).slice(-40), caja: caja(el) })),
      grandes: grandes.length, blandas: blandas.length, blandasDonde: blandas.slice(0, 5).map((el) => ({ t: nombreDe(el.currentSrc), real: puntos(el), visto: el.offsetWidth, caja: caja(el) })),
      fotos: fotos.length, dibujos, marcaArriba, menu: deMenu.size, hueco,
      relieves: estilos.filter(([el, s]) => /^(outset|inset|ridge|groove)$/.test(s.borderTopStyle) && parseFloat(s.borderTopWidth) >= 1 && !/^(INPUT|BUTTON|SELECT|TEXTAREA|HR|FIELDSET|IFRAME)$/.test(el.tagName)).length,
    };
  })();

  // ---------- señales de plantilla o de web hecha por una IA sin dirección ----------
  const olor = (() => {
    const violeta = (c) => { const t = tono(c); return t && t.h > 235 && t.h < 295 && t.s > 0.45 && t.l > 0.3 && t.l < 0.85; };
    const colores = (s) => s.match(/rgba?\([^)]+\)/g) || [];
    const degradadoTexto = estilos.filter(([, s]) => (s.webkitBackgroundClip === 'text' || s.backgroundClip === 'text') && /gradient/.test(s.backgroundImage));
    const violetas = estilos.filter(([, s]) => (/gradient/.test(s.backgroundImage) && colores(s.backgroundImage).filter(violeta).length > 0) || violeta(s.backgroundColor));
    const EMOJI = /^\p{Extended_Pictographic}\uFE0F?$/u;
    const emojis = todos.filter((el) => el.children.length === 0 && EMOJI.test(T(el.textContent)));
    const tarjetas = todos.filter((el) => {
      const hijos = [...el.children].filter((h) => h.querySelector('h3, h4') && h.querySelector('p') && h.querySelector('svg, img, i, span'));
      if (hijos.length < 3 || hijos.length > 9) return false;
      const forma = new Set(hijos.map((h) => { const s = getComputedStyle(h); return `${s.borderRadius}|${s.backgroundColor}|${s.padding}`; }));
      return forma.size === 1 && parseFloat(getComputedStyle(hijos[0]).borderRadius) >= 8 && Math.abs(hijos[0].offsetWidth - hijos[1].offsetWidth) < 4;
    });
    const titular = [...document.querySelectorAll('h1')].find(visible);
    const previo = titular?.previousElementSibling, ep = previo && getComputedStyle(previo);
    const pastilla = !!(ep && T(previo.innerText).length > 2 && T(previo.innerText).length < 60 && previo.offsetHeight < 48 && parseFloat(ep.borderRadius) >= 12 && (ep.borderTopWidth !== '0px' || ep.backgroundColor !== 'rgba(0, 0, 0, 0)'));
    const cifras = todos.filter((el) => [...el.children].filter((h) => /^[+~]?\d[\d.,]*\s?(\+|%|k|h|★|\/7|años)?/i.test(T(h.innerText)) && h.firstElementChild && parseFloat(getComputedStyle(h.firstElementChild).fontSize) >= 26 && T(h.innerText).length < 60).length >= 3);
    const FRASES = /eleva (tu|el|la)|impulsa(mos)? tu|al siguiente nivel|sin complicaciones|soluciones (integrales|innovadoras|a medida)|transforma(mos)? (tu|la forma)|en el coraz[oó]n de|(es )?m[aá]s que una? \w+|no (es|somos) solo|pasi[oó]n por|calidad y (confianza|compromiso)|elevate your|unlock|seamless|effortless|empower|supercharge|cutting-edge|next level|game.chang/gi;
    const frases = [...new Set((textoCompleto.match(FRASES) || []).map((f) => f.toLowerCase()))];
    const rayas = (textoCompleto.match(/\s—\s/g) || []).length;
    const familia = reparto(familias, 0)[0]?.k || '', deTitular = titular ? getComputedStyle(titular).fontFamily.toLowerCase() : '';
    const fondo = tono(getComputedStyle(document.body).backgroundColor);
    const crema = !!(fondo && fondo.h > 25 && fondo.h < 60 && fondo.l > 0.9 && fondo.l < 0.985 && fondo.s > 0.15 && /serif|playfair|cormorant|fraunces|instrument|lora|garamond|dm serif/.test(deTitular.replace(/sans-serif/g, '')));
    const señal = (id, si, dato, el) => ({ id, si: !!si, dato, caja: si && el ? caja(el) : null });
    return [
      señal('degradado', degradadoTexto.length, 'Texto relleno con un degradado', degradadoTexto[0]?.[0]),
      señal('violeta', violetas.length >= 2, 'Violetas y azules de fábrica en fondos y botones', violetas[0]?.[0]),
      señal('letra', /^(inter|geist|space grotesk|plus jakarta sans|instrument serif|__inter)/.test(familia), `La letra es la que sale por defecto: ${familia}`),
      señal('emojis', emojis.length >= 3, `${emojis.length} emojis haciendo de iconos`, emojis[0]),
      señal('pastilla', pastilla, 'Una pastillita justo encima del titular', previo),
      señal('tarjetas', tarjetas.length, 'Tarjetas idénticas de icono, título y párrafo', tarjetas[0]),
      señal('cifras', cifras.length, 'Fila de cifras grandes («+500 clientes»)', cifras[0]),
      señal('frases', frases.length >= 2, `Frases hechas: ${frases.slice(0, 3).map((f) => `«${f}»`).join(', ')}`),
      señal('rayas', rayas >= 5, `${rayas} rayas largas (—) en el texto`),
      señal('crema', crema, 'Fondo crema con titular de letra con remates'),
    ];
  })();

  // Lo que el navegador tiene que bajar antes de poder pintar nada.
  const frenan = [...document.querySelectorAll('head script[src]')].filter((x) => !x.async && !x.defer && x.type !== 'module' && !/json|template/.test(x.type)).length
    + [...document.querySelectorAll('head link[rel~="stylesheet"][href]')].filter((l) => !l.disabled && (!l.media || matchMedia(l.media).matches)).length;

  const viewportTxt = cabecera.viewport.toLowerCase();
  const escalaMax = parseFloat(/maximum-scale\s*=\s*([\d.]+)/.exec(viewportTxt)?.[1] ?? 'NaN');
  return {
    url: location.href,
    ventana: { ancho: vw, alto: vh, dpr, escala: Math.round(escala * 100) / 100 },
    documento: { ancho: document.documentElement.scrollWidth, alto: document.documentElement.scrollHeight },
    cabecera, estructura, tipografia, texto, imagenes: im, enlaces: en, ctas, tactil, menu, formularioContacto, formularios, tapado, falsosBotones, frenan, protocolo: performance.getEntriesByType('navigation')[0]?.nextHopProtocol || '', desborde, legado, estilo, aspecto, olor,
    zoomBloqueado: /user-scalable\s*=\s*(no|0)/.test(viewportTxt) || (Number.isFinite(escalaMax) && escalaMax < 2),
    iframes: [...document.querySelectorAll('iframe[src]')].map((f) => f.getAttribute('src').slice(0, 120)).slice(0, 20),
    direccionMarcada: T(document.querySelector('address')?.innerText).slice(0, 160),
  };
}

/** Antes de tocar nada: el aviso de cookies y las fotos de muy abajo que ya se han bajado. También va dentro de la página. */
export function alEntrar() {
  const T = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true })); };
  const SI = /acept|permitir|de acuerdo|accept|allow|agree/i, NO = /rechaz|deneg|necesari|esencial|t[eé]cnicas|no acept|sin aceptar|ningun|reject|decline|deny|necessary|essential|refus/i;
  let aviso = null;
  for (const b of [...document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')].filter((x) => SI.test(T(x.innerText || x.value)) && T(x.innerText || x.value).length < 40 && visible(x))) {
    let caja = b.parentElement;
    while (caja && caja !== document.body && !(/cookie/i.test(caja.innerText) && T(caja.innerText).length > 60)) caja = caja.parentElement;
    if (!caja || caja === document.body || T(caja.innerText).length > 4000) continue;
    const pulsables = [...caja.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]')].filter(visible).map((x) => T(x.innerText || x.value || x.getAttribute('aria-label')));
    const r = caja.getBoundingClientRect();
    aviso = { rechaza: pulsables.some((t) => NO.test(t)), botones: pulsables.filter(Boolean).slice(0, 5).map((t) => t.slice(0, 30)), caja: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round) };
    break;
  }
  // Chrome adelanta las fotos «perezosas» hasta unos 2.500 px: por debajo de 3.500 solo hay las que se piden de golpe.
  const abajo = [...document.images].filter((i) => i.complete && i.naturalWidth > 100 && i.loading !== 'lazy' && i.getBoundingClientRect().top > innerHeight + 3500 && visible(i));
  return { aviso, abajo: abajo.slice(0, 60).map((i) => i.currentSrc || i.src) };
}

/** Cuántos píxeles sobran de ancho: lo que se puede arrastrar, o lo que el móvil se ha tenido que alejar. */
export function seMueveDeLado() {
  const antes = scrollX;
  scrollTo({ left: 200, top: scrollY, behavior: 'instant' });
  const movido = Math.max(scrollX, innerWidth - document.documentElement.clientWidth);
  scrollTo({ left: antes, top: scrollY, behavior: 'instant' });
  return Math.round(movido);
}

/** Lo que sigue moviéndose sin parar aunque el visitante haya pedido menos movimiento. */
export function noPara() {
  return document.getAnimations().filter((a) => {
    const t = a.effect?.target, r = t?.getBoundingClientRect?.();
    return a.playState === 'running' && a.effect.getTiming().iterations === Infinity && r && r.width > 80 && r.height > 40 && t.checkVisibility?.({ opacityProperty: true, visibilityProperty: true });
  }).slice(0, 12).map((a) => { const r = a.effect.target.getBoundingClientRect(); return { t: a.animationName || 'animación', caja: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round) }; });
}

/** Recorrido con el tabulador: se apunta cómo es cada cosa antes, para saber después si se nota que está elegida. */
export function prepararTeclado() {
  const PARTES = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'backgroundColor', 'backgroundImage', 'color', 'borderTopColor', 'borderBottomColor', 'borderBottomWidth', 'textDecorationLine', 'opacity', 'transform', 'scale', 'filter', 'clipPath', 'width'];
  const foto = (el) => [el, el.parentElement, el.parentElement?.parentElement, ...[...el.children].slice(0, 3)].filter(Boolean)
    .map((x) => [null, '::before', '::after'].map((ps) => { const s = getComputedStyle(x, ps); return PARTES.map((p) => s[p]).join('|'); }).join('#')).join('§');
  const antes = new Map([...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')].slice(0, 300).map((el) => [el, foto(el)]));
  window.__auditorParada = () => {
    const el = document.activeElement;
    if (!el || el === document.body || el.tagName === 'IFRAME') return null;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    const borde = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !/, 0\)$/.test(s.outlineColor);
    const aLaVista = r.width > 2 && r.height > 2 && r.right > 0 && r.left < innerWidth && r.bottom + scrollY > 0 && (!el.checkVisibility || el.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    const n = [...antes.keys()].indexOf(el);
    return { n, seNota: borde || !antes.has(el) || foto(el) !== antes.get(el), aLaVista, t: String(el.innerText || el.getAttribute('aria-label') || el.getAttribute('name') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40), caja: aLaVista ? [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round) : null };
  };
}

/** Los botones por los que se va a pasar el ratón, y una función que dice cómo se ve cada uno. */
export function prepararRaton() {
  const T = (x) => String(x ?? '').replace(/\s+/g, ' ').trim();
  const visto = (el) => { const r = el.getBoundingClientRect(); return r.width > 30 && r.height > 14 && r.width < 500 && r.height < 120 && el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) !== false; };
  const con = (el) => { const s = getComputedStyle(el); return !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) >= 1 || s.backgroundImage !== 'none'; };
  const todos = [...document.querySelectorAll('a[href], button')].filter((el) => visto(el) && T(el.innerText).length > 1 && !el.closest('[class*="cookie" i], [id*="cookie" i], [aria-modal="true"]'));
  const lista = [...todos.filter(con).slice(0, 4), ...todos.filter((el) => !con(el)).slice(0, 3)].slice(0, 6);
  const CUAL = ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'color', 'transform', 'translate', 'scale', 'boxShadow', 'opacity', 'borderTopColor', 'borderBottomColor', 'textDecorationLine', 'filter', 'letterSpacing', 'clipPath', 'width', 'fill', 'stroke'];
  const uno = (el, pseudo) => { const s = getComputedStyle(el, pseudo); return CUAL.map((c) => s[c]).join('|'); };
  window.__auditorBoton = (i) => {
    const el = lista[i]; if (!el) return null;
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, encima = document.elementFromPoint(x, y);
    return { x, y, libre: !!encima && (el.contains(encima) || encima.contains(el)), t: T(el.innerText).slice(0, 40), caja: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round), pinta: [el, ...el.querySelectorAll('*')].slice(0, 14).map((e) => uno(e) + uno(e, '::before') + uno(e, '::after')).join('¦') };
  };
  return lista.length;
}

/**
 * Cuando una web ofrece cada foto en varios tamaños, el navegador da el ancho ya dividido por la densidad:
 * una de 780 puntos dice que mide 390. Aquí se abre el archivo suelto (ya está bajado) y se apunta el de verdad.
 */
export async function medirFotos() {
  const deVarios = new Set([...document.images].filter((i) => i.complete && i.naturalWidth && (i.srcset || i.closest('picture'))).map((i) => i.currentSrc).filter((x) => x && !x.startsWith('data:')));
  const apunta = {};
  await Promise.race([
    Promise.all([...deVarios].slice(0, 80).map((src) => new Promise((ok) => { const f = new Image(); f.onload = () => { apunta[src] = f.naturalWidth; ok(); }; f.onerror = ok; f.src = src; }))),
    new Promise((ok) => setTimeout(ok, 4000)),
  ]);
  window.__auditorFotos = apunta;
}
