// Señales comerciales: ¿se entiende el negocio y es fácil contactar o reservar?
// Funciones puras sobre lo que midió pagina.mjs. La detección de teléfono, dirección
// y horario está pensada para negocios de España.

const RE = {
  // Sin direcciones IP, que también son cifras con puntos.
  telefono: /(?<![\d.])(?!(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?!\d))(?:(?:\+|00)34[\s.-]?)?[6789](?:[\s.-]?\d){8}(?!\d)|\+\d{1,3}[\s.-]?(?:\d[\s.-]?){7,11}\d/,
  correo: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i,
  via: /\b(c\/|calle|avda?\.?|avenida|plaza|pza\.?|paseo|carretera|ctra\.?|camino|pol[ií]gono|ronda|traves[ií]a|rambla|carrer|r[uú]a)\s+[^\n]{2,50}?,?\s*(n[ºo°]\.?\s*)?\d{1,4}\b/i,
  postal: /\b(?:0[1-9]|[1-4]\d|5[0-2])\d{3}\b[,\s-]+\p{Lu}\p{L}+|\bC\.?P\.?\s*:?\s*\d{5}\b/u,
  horario: /(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?|\bL\s?[-a]\s?[VSD]\b|\blun\.?\b)[\s\S]{0,80}?\d{1,2}\s?(?:[:.h]\s?\d{2}|\s?h\b)|horario[\s\S]{0,100}?\d{1,2}\s?[:.h]|abierto (todos los d[ií]as|24)/i,
  testimonios: /testimoni|opiniones|rese[ñn]as|lo que dicen|qu[eé] dicen|clientes (dicen|opinan|satisfechos)|valoraciones|★★★|⭐/i,
  servicios: /servicios|productos|carta\b|men[uú]\b|tratamientos|habitaciones|tarifas|precios|cat[aá]logo|especialidades|qu[eé] hacemos|qu[eé] ofrecemos|tienda|clases|actividades|trabajos|proyectos|colecci[oó]n/i,
  precios: /\d+(?:[.,]\d{1,2})?\s?€|€\s?\d+|\d+\s?euros\b/i,
  nosotros: /sobre nosotros|sobre m[ií]|qui[eé]nes somos|nuestra historia|nuestro equipo|el equipo|con[oó]cenos|about us/i,
  widgetResenas: /elfsight|trustpilot|trustindex|google.*reviews|reviews-widget|opiniones-verificadas/i,
  copyright: /(?:©|\(c\)|copyright)[^\n\d]{0,40}(?:(?:19|20)\d{2}\s*[-–—]\s*)?((?:19|20)\d{2})/i,
};

function senalesDePagina(dom) {
  const txt = dom.texto.muestra;
  const titulares = dom.estructura.encabezados.map((h) => h.t).join(' | ');
  const nav = dom.menu.textos.join(' | ');
  return {
    telefono: dom.enlaces.tel[0] || dom.texto.telefonos.find((t) => t.seguro)?.t || RE.telefono.exec(txt)?.[0]?.trim() || (dom.cabecera.ld.telefono ? 'en datos estructurados' : ''),
    telClicable: dom.enlaces.tel.length > 0,
    correoEnlace: dom.enlaces.correo.length > 0,
    correoTexto: RE.correo.test(txt),
    whatsappEnlace: dom.enlaces.whatsapp.length > 0,
    whatsappMencion: /whats?app/i.test(txt),
    formulario: dom.formularioContacto,
    direccion: RE.via.exec(txt)?.[0]?.trim().slice(0, 80) || RE.postal.exec(txt)?.[0]?.trim() || dom.direccionMarcada || (dom.cabecera.ld.direccion ? 'en datos estructurados' : ''),
    mapa: dom.iframes.some((s) => /google\.[a-z.]+\/maps|maps\.google|openstreetmap|mapbox/i.test(s)) || dom.enlaces.mapas.length > 0,
    horario: RE.horario.test(txt) || dom.cabecera.ld.horario,
    testimonios: RE.testimonios.test(titulares) || RE.testimonios.test(txt) || dom.cabecera.ld.valoracion || dom.iframes.some((s) => RE.widgetResenas.test(s)),
    servicios: RE.servicios.test(titulares) || RE.servicios.test(nav),
    precios: RE.precios.test(txt),
    reserva: dom.enlaces.reservas.length > 0 || dom.ctas.some((c) => c.reserva),
    nosotros: RE.nosotros.test(titulares) || RE.nosotros.test(nav) || RE.nosotros.test(txt.slice(0, 20000)),
    redes: dom.enlaces.redes,
    avisoLegal: dom.enlaces.legales.some((l) => /aviso legal|legal notice|condiciones|t[eé]rminos/i.test(l)),
    privacidad: dom.enlaces.legales.some((l) => /privacidad|privacy/i.test(l)),
  };
}

const NEGOCIO_LD = /Business|Restaurant|Hotel|Lodging|Store|Dentist|Physician|Clinic|Salon|Bakery|Cafe|Bar|Attorney|Legal|Plumber|Electrician|Contractor|Repair|Dealer|Gym|School|Agency|Winery/i;
/**
 * ¿Atiende clientes? Solo entonces tiene sentido exigirle teléfono pulsable o textos legales:
 * a un periódico, a una herramienta o a una página personal, no.
 */
function pareceNegocio(dom, r) {
  if (dom.enlaces.internos.length > 90) return false; // tiendas y portales grandes: atienden por otras vías
  if (dom.cabecera.tiposLd.some((t) => NEGOCIO_LD.test(t))) return true;
  const si = (s) => s.inicio || s.interiores.length > 0;
  // Un teléfono a la vista en la portada ya es de alguien que quiere que le llamen.
  if (dom.enlaces.tel.length || dom.texto.telefonos.some((t) => t.seguro)) return true;
  return si(r.telefono) && (si(r.direccion) || si(r.horario) || si(r.reserva) || si(r.whatsappEnlace) || r.servicios.inicio);
}

const rutaDe = (url) => { try { return new URL(url).pathname || '/'; } catch { return url; } };

/**
 * @param {object} inicioMovil   lo extraído de la portada en móvil
 * @param {Array<{url:string,dom:object|null}>} interiores
 */
export function analizarComercio(inicioMovil, interiores = [], { anio = new Date().getFullYear() } = {}) {
  const inicio = senalesDePagina(inicioMovil);
  const otras = interiores.filter((p) => p.dom).map((p) => ({ ruta: rutaDe(p.url), s: senalesDePagina(p.dom) }));
  const senal = (clave) => ({
    inicio: Array.isArray(inicio[clave]) ? inicio[clave].length > 0 : !!inicio[clave],
    interiores: otras.filter((o) => (Array.isArray(o.s[clave]) ? o.s[clave].length > 0 : !!o.s[clave])).map((o) => o.ruta),
    valor: inicio[clave] || otras.find((o) => o.s[clave])?.s[clave] || '',
  });
  const claves = ['telefono', 'telClicable', 'correoEnlace', 'correoTexto', 'whatsappEnlace', 'whatsappMencion', 'formulario', 'direccion', 'mapa', 'horario', 'testimonios', 'servicios', 'precios', 'reserva', 'nosotros', 'avisoLegal', 'privacidad'];
  const r = Object.fromEntries(claves.map((c) => [c, senal(c)]));
  r.redes = [...new Set([...inicio.redes, ...otras.flatMap((o) => o.s.redes)])];

  const c = RE.copyright.exec(inicioMovil.texto.muestra.slice(-6000)) || RE.copyright.exec(inicioMovil.texto.muestra);
  r.anioCopyright = c ? Number(c[1]) : null;
  r.anioActual = anio;
  r.esNegocio = pareceNegocio(inicioMovil, r);
  r.paginasRevisadas = ['/ (portada)', ...otras.map((o) => o.ruta)];
  return r;
}

/** Con qué está hecha la web. Orientativo: se deduce de rastros en el código. */
export function detectarTecnologia(html = '', dom = null) {
  const g = dom?.cabecera?.generador || '';
  const pistas = [
    ['WordPress', /wp-content|wp-includes/i, /wordpress/i],
    ['Elementor', /elementor/i, /elementor/i],
    ['Divi', /et_pb_|et-boc/i],
    ['WPBakery', /js_composer|vc_row/i],
    ['WooCommerce', /woocommerce/i],
    ['Wix', /static\.wixstatic\.com|wix-warmup-data/i, /wix/i],
    ['Squarespace', /squarespace\.com|static1\.squarespace/i, /squarespace/i],
    ['Shopify', /cdn\.shopify\.com/i, /shopify/i],
    ['Webflow', /assets\.website-files\.com|webflow\.(js|css)|data-wf-site/i, /webflow/i],
    ['Joomla', /\/media\/jui\/|com_content/i, /joomla/i],
    ['PrestaShop', /prestashop/i, /prestashop/i],
    ['Drupal', /drupal-settings-json|\/sites\/default\/files/i, /drupal/i],
    ['Google Sites', /sites\.google\.com|www\.gstatic\.com\/_\/atari/i],
    ['Blogger', /blogger\.com|blogspot\.com/i, /blogger/i],
    ['Jimdo', /jimdo|jimstatic/i, /jimdo/i],
    ['Weebly', /weebly\.com|editmysite\.com/i, /weebly/i],
    ['GoDaddy Website Builder', /img1\.wsimg\.com/i, /godaddy|starfield/i],
    ['IONOS MyWebsite', /website-start\.de|mywebsite-editor|ionos/i, /ionos|1&1|1und1/i],
    ['Duda', /multiscreensite\.com|dudaone/i],
    ['Next.js', /__NEXT_DATA__|\/_next\/static/i],
    ['Astro', /astro-island|\/_astro\//i, /astro/i],
    ['Bootstrap', /bootstrap(\.min)?\.(css|js)/i],
  ];
  const lista = pistas.filter(([, enHtml, enGenerador]) => enHtml.test(html) || (enGenerador && enGenerador.test(g))).map(([n]) => n);
  if (dom?.legado?.jquery) lista.push(`jQuery ${dom.legado.jquery}`);
  return { lista, generador: g.slice(0, 80) };
}
