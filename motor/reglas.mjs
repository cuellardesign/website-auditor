// Qué se mira en una web y cuándo se dice que algo está mal.
//
// Cada criterio mide UNA cosa y devuelve una de estas tres respuestas:
//   { v, ev }   medido: v va de 1 (bien) a 0 (mal). Es lo único que cuenta para la nota.
//   { duda }    puede que haya algo, pero una máquina no lo puede asegurar. No resta: se enseña aparte.
//   { nd }      no se pudo medir o no va con esta web. No cuenta ni a favor ni en contra.
//
// La regla de la casa: si puede ser un falso positivo, es una duda, no un fallo.
//
// `marcas` son los sitios que se rodean en la captura: { vista, caja, t }.

export const AREAS = {
  diseno: { nombre: 'Diseño', que: 'Letra, colores, fotos, aire y orden: lo que se puede medir del aspecto.' },
  velocidad: { nombre: 'Velocidad', que: 'Lo que tarda en un móvil normal con 4G, y por qué.' },
  uso: { nombre: 'Uso', que: 'Que quepa en el móvil, se lea, se pueda pulsar y no haya nada roto.' },
  google: { nombre: 'Google', que: 'Que un buscador pueda entenderla y enseñarla bien.' },
  accesibilidad: { nombre: 'Para todos', que: 'Que la pueda usar quien no ve bien o no usa ratón.' },
  seguridad: { nombre: 'Seguridad', que: 'Que la conexión sea segura y no se siga a nadie sin pedir permiso.' },
  contacto: { nombre: 'Contacto', que: 'Que sea fácil llamar, escribir o reservar. Solo en webs de negocios.' },
};
export const ORDEN = Object.keys(AREAS);

const SIN = 'La página no se pudo abrir en el navegador';
const seg = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const pct = (x) => `${Math.round(x * 100)} %`;
const peso = (b) => (b >= 1_048_576 ? `${(b / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.round(b / 1024)} KB`);
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const lista = (a, n = 3) => a.slice(0, n).join(', ') + (a.length > n ? ` y ${a.length - n} más` : '');
/** De 1 a 0 poco a poco, sin escalones: quedarse a una décima del límite no es lo mismo que doblarlo. */
export const gradual = (x, bien, mal) => Math.max(0, Math.min(1, (mal - x) / (mal - bien)));

const M = (d) => d.mov?.dom;
const E = (d) => d.esc?.dom;
const P = (d) => M(d) || E(d);
const enMovil = (cosas) => cosas.filter((c) => c.caja).map((c) => ({ vista: 'movil', caja: c.caja, t: c.t || '' }));
const enOrdenador = (cosas) => cosas.filter((c) => c.caja).map((c) => ({ vista: 'escritorio', caja: c.caja, t: c.t || '' }));

/** Direcciones de prueba: ahí es normal, y hasta bueno, que Google no entre. */
const DE_PRUEBAS = /(^|\.)(localhost|vercel\.app|netlify\.app|pages\.dev|github\.io|web\.app|onrender\.com|test|local)$|^127\.|(^|[.-])(staging|preview|dev|demo|pre|beta)[.-]/i;

const MB = 1_048_576;
const archivos = (d) => (d.mov?.ok ? d.mov.archivos : d.esc?.ok ? d.esc.archivos : null);
const suma = (a) => a.reduce((t, x) => t + x.bytes, 0);
/** Un criterio sobre los archivos que baja la página. */
const conArchivos = (medir) => (d) => { const a = archivos(d); return a?.length ? medir(a, d) : { nd: SIN }; };
const dominio = (host) => host.split('.').slice(/\.(com|org|co|net)\.[a-z]{2}$/i.test(host) ? -3 : -2).join('.');

/** Webs a las que se aplica la ley europea de cookies y de datos. Un «.com» en español puede ser de México. */
const europea = (d) => /\.(es|cat|gal|eus|eu|fr|de|it|pt|nl|be|at|ie)$/i.test(d.host) || /^(es-es|ca|gl|eu)\b/i.test(P(d)?.cabecera.lang || '') || (/^es/i.test(P(d)?.cabecera.lang || '') && (P(d)?.texto.telefonos.some((t) => t.seguro) || P(d)?.enlaces.tel.some((t) => /^(%2B|\+|00)?(34)?[\s.-]?[6789]/i.test(t))));
const deLaLey = (medir) => (d) => (!P(d) ? { nd: SIN } : europea(d) ? medir(d) : { nd: 'No parece una web europea' });
const DE_QUIEN = [[/^_g(a|id|at|cl)/, 'Google Analytics'], [/^_f|^fr$/, 'Meta (Facebook)'], [/^(IDE|NID|test_cookie|__g)/, 'los anuncios de Google'], [/^_hj/, 'Hotjar'], [/^(_cl|MUID|_uet)/, 'Microsoft'], [/^(YSC|VISITOR)/, 'YouTube'], [/^_tt/, 'TikTok'], [/^_pin/, 'Pinterest'], [/hubspot|__h/, 'HubSpot'], [/li_|bcookie/, 'LinkedIn']];

const CALLE = /(^|[\s,(])(c\/|calle|avda?\b|avenida|pla[zç]a|pza|paseo|ctra|carretera|pol[ií]gono|ronda|traves[ií]a|camino|carrer|r[uú]a)[^|]{2,60}\d/i;

/** Fin del soporte de cada versión de PHP. De las que no salen aquí, las anteriores a la 8.1 ya no lo tienen. */
const PHP = { 8.1: '2025-12-31', 8.2: '2026-12-31', 8.3: '2027-12-31', 8.4: '2028-12-31', 8.5: '2029-12-31' };
const antes = (version, minima) => { const [a, b] = [version, minima].map((x) => String(x).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) < (b[i] || 0); return false; };

/** Métrica de Lighthouse. La nota de cada una la pone Lighthouse, que la compara con millones de webs. */
const lh = (d, clave, texto) => {
  if (!d.lh?.ok) return { nd: d.lh?.motivo || 'No se ha medido la velocidad' };
  const m = d.lh.metricas[clave];
  return m ? { v: m.nota, ev: texto(m.valor) } : { nd: 'Lighthouse no dio esta medida' };
};

/** Junta las reglas de axe-core que hablan de lo mismo. */
const axe = (d, ids) => d.axe.reglas.filter((r) => ids.includes(r.id));
const conAxe = (d, ids, medir) => (d.axe ? medir(axe(d, ids)) : { nd: d.axeMotivo || SIN });
const cajasAxe = (reglas) => enMovil(reglas.flatMap((r) => r.nodos));
/** Lo que dice axe, en cristiano. */
const EN_LLANO = {
  'color-contrast': 'textos que casi no se ven', 'link-in-text-block': 'enlaces que solo se distinguen por el color', 'scrollable-region-focusable': 'zonas a las que el teclado no llega',
  label: 'casillas sin nombre', 'select-name': 'desplegables sin nombre', 'summary-name': 'desplegables sin nombre', 'button-name': 'botones sin nombre', 'input-button-name': 'botones sin nombre', 'link-name': 'enlaces sin nombre',
  'image-alt': 'fotos sin descripción', 'input-image-alt': 'botones de imagen sin descripción', 'role-img-alt': 'dibujos sin descripción', 'svg-img-alt': 'dibujos sin descripción', 'object-alt': 'objetos sin descripción', 'area-alt': 'zonas de un mapa sin nombre',
  'heading-order': 'se salta niveles', 'empty-heading': 'hay títulos vacíos', 'landmark-one-main': 'no marca cuál es el contenido principal', region: 'textos fuera de la cabecera, el contenido y el pie', bypass: 'no se puede saltar el menú', 'skip-link': 'el «saltar al contenido» no lleva a nada',
  list: 'listas con cosas que no son de lista', listitem: 'elementos de lista sueltos', dlitem: 'elementos de lista sueltos', 'definition-list': 'listas mal montadas', 'frame-title': 'marcos sin título', 'frame-title-unique': 'marcos con el mismo título',
  'aria-hidden-focus': 'cosas escondidas al lector a las que llega el teclado', 'aria-allowed-attr': 'ayudas que no valen para esa pieza', 'aria-prohibited-attr': 'ayudas donde no se pueden poner', 'aria-valid-attr': 'ayudas que no existen', 'aria-valid-attr-value': 'ayudas con un valor que no existe', 'aria-conditional-attr': 'ayudas que no valen para esa pieza',
  'aria-required-attr': 'ayudas incompletas', 'aria-required-children': 'ayudas incompletas', 'aria-required-parent': 'ayudas fuera de su sitio', 'aria-roles': 'papeles que no existen', 'aria-allowed-role': 'papeles que no le tocan', 'aria-deprecated-role': 'papeles que ya no se usan', 'presentation-role-conflict': 'piezas marcadas como decoración que no lo son',
  'aria-command-name': 'botones sin nombre', 'aria-input-field-name': 'campos sin nombre', 'aria-toggle-field-name': 'interruptores sin nombre', 'aria-dialog-name': 'ventanas sin nombre', 'aria-progressbar-name': 'barras de progreso sin nombre', 'aria-meter-name': 'medidores sin nombre', 'aria-tooltip-name': 'avisos sin nombre', 'aria-treeitem-name': 'elementos sin nombre', 'aria-text': 'texto con enlaces dentro que no se leen',
  'nested-interactive': 'botones dentro de otros botones', 'duplicate-id-aria': 'ayudas que apuntan a dos sitios', 'label-content-name-mismatch': 'el nombre no coincide con lo que se ve', 'label-title-only': 'casillas con el nombre escondido', 'form-field-multiple-labels': 'casillas con dos nombres', 'autocomplete-valid': 'autorrellenar mal puesto',
  'meta-refresh': 'se recarga sola', 'meta-viewport-large': 'limita cuánto se puede ampliar', tabindex: 'orden de teclado forzado', accesskeys: 'atajos de teclado repetidos', 'video-caption': 'vídeos sin subtítulos', 'no-autoplay-audio': 'sonido que arranca solo', 'css-orientation-lock': 'solo se ve con el móvil en una posición', marquee: 'textos que corren solos', blink: 'textos que parpadean',
  'landmark-unique': 'partes repetidas con el mismo nombre', 'landmark-no-duplicate-main': 'dos contenidos principales', 'landmark-no-duplicate-banner': 'dos cabeceras', 'landmark-no-duplicate-contentinfo': 'dos pies de página', 'landmark-main-is-top-level': 'el contenido principal está metido dentro de otra parte', 'landmark-banner-is-top-level': 'la cabecera está metida dentro de otra parte', 'landmark-contentinfo-is-top-level': 'el pie está metido dentro de otra parte', 'landmark-complementary-is-top-level': 'una barra lateral está metida dentro de otra parte',
  'empty-table-header': 'tablas con cabeceras vacías', 'td-headers-attr': 'tablas mal montadas', 'th-has-data-cells': 'tablas mal montadas', 'scope-attr-valid': 'tablas mal montadas', 'table-duplicate-name': 'tablas con el nombre repetido', 'valid-lang': 'trozos en un idioma que no existe', 'html-xml-lang-mismatch': 'declara dos idiomas distintos', 'identical-links-same-purpose': 'enlaces iguales que van a sitios distintos', 'server-side-image-map': 'mapas de imagen que el teclado no puede usar', 'image-redundant-alt': 'fotos que repiten el texto de al lado', 'document-title': 'sin título',
};
const enLlano = (x) => EN_LLANO[x.id] || x.ayuda;
const deAxe = (ids, porCuantos, frase, bien) => (d) => conAxe(d, ids, (x) => { const n = totalAxe(x); return n ? { v: gradual(n, 0, porCuantos), ev: `${frase(n)}: ${lista(x.map(enLlano), 2)}.`, marcas: cajasAxe(x) } : { v: 1, ev: bien }; });
const totalAxe = (reglas) => reglas.reduce((a, r) => a + r.n, 0);
const AXE_PROPIAS = ['color-contrast', 'image-alt', 'input-image-alt', 'svg-img-alt', 'role-img-alt', 'area-alt', 'link-name', 'button-name', 'input-button-name', 'aria-command-name', 'label', 'select-name', 'aria-input-field-name', 'label-content-name-mismatch', 'html-has-lang', 'html-lang-valid', 'meta-viewport', 'target-size', 'page-has-heading-one'];
const AXE_TITULARES = ['heading-order', 'empty-heading'], AXE_ESTRUCTURA = ['landmark-one-main', 'bypass', 'region'], AXE_LISTAS = ['list', 'listitem', 'definition-list', 'dlitem'], AXE_MARCOS = ['frame-title', 'frame-title-unique'];
const esAria = (id) => (id.startsWith('aria-') || ['duplicate-id-aria', 'nested-interactive', 'presentation-role-conflict'].includes(id)) && !AXE_PROPIAS.includes(id);

const hay = (s) => s.inicio || s.interiores.length > 0;
const SOLO_NEGOCIOS = 'No parece la web de un negocio que atienda clientes';
const negocio = (medir) => (d) => (!d.com ? { nd: SIN } : !d.com.esNegocio ? { nd: SOLO_NEGOCIOS } : medir(d, d.com));

export const REGLAS = [
  // ───────────── VELOCIDAD ─────────────
  // Lo que mide Lighthouse pesa más de la mitad: sin cronómetro no hay nota de velocidad.
  // FCP y Speed Index van con el LCP porque cuentan la misma historia.
  {
    id: 'vel.verse', area: 'velocidad', peso: 40, esfuerzo: 'medio',
    criterio: 'Lo principal se ve pronto',
    titulo: 'Tarda en verse',
    porque: 'Mientras la pantalla está vacía, la gente se vuelve a Google.',
    arreglo: 'Aligerar lo primero que se ve y dejar lo demás para después.',
    medir(d) {
      if (!d.lh?.ok) return { nd: d.lh?.motivo || 'No se ha medido la velocidad' };
      const { lcp, fcp, si } = d.lh.metricas;
      if (!lcp || !fcp || !si) return { nd: 'Lighthouse no dio estas medidas' };
      return { v: (lcp.nota * 25 + fcp.nota * 10 + si.nota * 10) / 45, titulo: `Tarda ${seg(lcp.valor)} en enseñar lo principal`, ev: `Lo principal aparece a los ${seg(lcp.valor)} (bien: hasta 2,5 s).` };
    },
  },
  {
    id: 'vel.congelada', area: 'velocidad', peso: 20, esfuerzo: 'medio',
    criterio: 'Responde al tocarla mientras carga',
    titulo: 'Se queda congelada mientras carga',
    porque: 'Se toca y no hace nada. En móviles modestos se nota mucho.',
    arreglo: 'Quitar los programas de terceros que no se usen y retrasar el resto.',
    medir: (d) => lh(d, 'tbt', (x) => `Está ${seg(x)} sin poder responder (bien: hasta 0,2 s).`),
  },
  {
    id: 'vel.saltos', area: 'velocidad', peso: 15, esfuerzo: 'medio',
    criterio: 'Las cosas no se mueven al cargar',
    titulo: 'Las cosas saltan de sitio al cargar',
    porque: 'Vas a pulsar un botón, se mueve, y pulsas otro.',
    arreglo: 'Reservar el hueco de fotos y bloques antes de que lleguen.',
    medir: (d) => lh(d, 'cls', (x) => `Movimiento de ${x.toFixed(2).replace('.', ',')} (bien: hasta 0,1).`),
  },
  {
    id: 'vel.servidor', area: 'velocidad', peso: 8, esfuerzo: 'medio',
    criterio: 'El servidor contesta rápido',
    titulo: 'El servidor es lento',
    porque: 'Hasta que contesta no empieza nada: ese rato se suma a todo lo demás.',
    arreglo: 'Guardar las páginas ya hechas (caché) o cambiar a un alojamiento mejor.',
    medir(d) { const ms = d.red.ttfbMs; return ms == null || d.red.estado >= 400 ? { nd: SIN } : { v: gradual(ms, 350, 1500), ev: `Contesta en ${ms < 100 ? 'menos de 0,1 s' : seg(ms)}, la mejor de tres veces (bien: menos de 0,4 s).` }; },
  },
  {
    id: 'vel.peso', area: 'velocidad', peso: 8, esfuerzo: 'medio',
    criterio: 'La portada pesa poco',
    titulo: 'La portada pesa demasiado',
    porque: 'Con datos móviles, cada mega se nota en la espera y en la factura.',
    arreglo: 'Reducir fotos y vídeos y quitar los programas que no se usen.',
    medir(d) {
      const p = d.mov?.ok ? d.mov.peso : null; if (!p?.bytes) return { nd: SIN };
      const [tipo, x] = Object.entries(p.porTipo).sort((a, b) => b[1].bytes - a[1].bytes)[0];
      return { v: gradual(p.bytes, 1.5 * MB, 5 * MB), titulo: `La portada pesa ${peso(p.bytes)}`, ev: `${peso(p.bytes)} en el móvil. Lo que más, ${NOMBRE_TIPO[tipo] || tipo}: ${peso(x.bytes)}.` };
    },
  },
  {
    id: 'vel.pesadas', area: 'velocidad', peso: 7, esfuerzo: 'rápido',
    criterio: 'Ninguna foto pesa de más',
    titulo: 'Fotos demasiado pesadas',
    porque: 'Son casi siempre lo que más retrasa la página, y lo más fácil de arreglar.',
    arreglo: 'Guardarlas en WebP o AVIF y por debajo de 200 KB.',
    medir: conArchivos((a) => {
      const f = a.filter((x) => x.tipo === 'image' && x.bytes > 250 * 1024);
      return f.length ? { v: gradual(suma(f), 0.2 * MB, 2 * MB), ev: `${pl(f.length, 'foto pasa', 'fotos pasan')} de 250 KB: ${lista(f.map((x) => `${archivo(x.url)} (${peso(x.bytes)})`))}.` } : { v: 1, ev: 'Todas por debajo de 250 KB.' };
    }),
  },
  {
    id: 'vel.grandes', area: 'velocidad', peso: 5, esfuerzo: 'rápido',
    criterio: 'Las fotos tienen el tamaño que toca',
    titulo: 'Fotos mucho más grandes que su hueco',
    porque: 'El móvil baja una foto enorme para enseñarla en pequeño.',
    arreglo: 'Subirlas al tamaño al que se ven, con una versión para móvil.',
    medir(d) {
      const im = M(d)?.imagenes; if (!im) return { nd: SIN };
      if (!im.total) return { nd: 'No hay fotos en la portada' };
      return im.grandes.length ? { v: gradual(im.grandes.length, 0, 6), ev: `${pl(im.grandes.length, 'foto', 'fotos')}: ${lista(im.grandes.map((g) => `${g.t}, de ${g.real} px para un hueco de ${g.visto}`), 2)}.`, marcas: enMovil(im.grandes) } : { v: 1, ev: 'Ninguna va sobrada.' };
    },
  },
  {
    id: 'vel.formatos', area: 'velocidad', peso: 4, esfuerzo: 'rápido',
    criterio: 'Las fotos van en un formato moderno',
    titulo: 'Fotos en un formato antiguo',
    porque: 'La misma foto en WebP o AVIF pesa la mitad y se ve igual.',
    arreglo: 'Convertirlas a WebP o AVIF.',
    medir: conArchivos((a) => {
      const fotos = a.filter((x) => x.tipo === 'image' && x.bytes > 40 * 1024 && !/svg|gif/.test(x.mime)), viejas = fotos.filter((x) => /jpe?g|png|bmp/.test(x.mime));
      if (!fotos.length) return { nd: 'No hay fotos que pesen' };
      return viejas.length ? { v: gradual(suma(viejas), 0.05 * MB, MB), ev: `${viejas.length} de ${fotos.length} siguen en JPG o PNG (${peso(suma(viejas))}).` } : { v: 1, ev: 'Todas en WebP o AVIF.' };
    }),
  },
  {
    id: 'vel.abajo', area: 'velocidad', peso: 4, esfuerzo: 'rápido',
    criterio: 'Las fotos de abajo esperan su turno',
    titulo: 'Baja de golpe fotos que nadie ha visto aún',
    porque: 'Las del final de la página compiten con las que se ven al entrar.',
    arreglo: 'Marcarlas para que carguen al llegar a ellas (loading="lazy").',
    medir: conArchivos((a, d) => {
      const e = d.mov?.entrada; if (!e) return { nd: SIN };
      const cuales = new Set(e.abajo), f = a.filter((x) => x.tipo === 'image' && cuales.has(x.url));
      return f.length ? { v: gradual(suma(f), 0.1 * MB, 1.5 * MB), ev: `${pl(f.length, 'foto', 'fotos')} de muy abajo, ${peso(suma(f))}, bajan nada más entrar.` } : { v: 1, ev: 'Solo baja lo que hace falta.' };
    }),
  },
  {
    id: 'vel.comprimir', area: 'velocidad', peso: 5, esfuerzo: 'rápido',
    criterio: 'El servidor comprime los textos',
    titulo: 'El servidor manda los textos sin comprimir',
    porque: 'Ocupan hasta cuatro veces más de lo necesario.',
    arreglo: 'Activar gzip o Brotli en el alojamiento. Suele ser una casilla.',
    medir: conArchivos((a) => {
      const f = a.filter((x) => x.propio && !x.comprimido && x.bytes > 8000 && /javascript|css|html|json|svg|xml/.test(x.mime));
      return f.length ? { v: gradual(suma(f), 20 * 1024, 350 * 1024), ev: `${pl(f.length, 'archivo', 'archivos')} sin comprimir, ${peso(suma(f))}: ${lista(f.map((x) => archivo(x.url)))}.` } : { v: 1, ev: 'Todo llega comprimido.' };
    }),
  },
  {
    id: 'vel.cache', area: 'velocidad', peso: 4, esfuerzo: 'rápido',
    criterio: 'La segunda visita va más rápida',
    titulo: 'Vuelve a bajarlo todo en cada visita',
    porque: 'Quien vuelve espera lo mismo que la primera vez.',
    arreglo: 'Decirle al navegador que guarde fotos, letras y estilos un tiempo largo.',
    medir: conArchivos((a) => {
      const f = a.filter((x) => x.propio && ['image', 'font', 'stylesheet', 'script'].includes(x.tipo)), sin = f.filter((x) => x.dias < 7);
      if (f.length < 4) return { nd: 'Hay muy pocos archivos' };
      return { v: gradual(sin.length / f.length, 0.05, 0.9), ev: `${sin.length} de ${f.length} archivos se guardan menos de una semana.` };
    }),
  },
  {
    id: 'vel.frenan', area: 'velocidad', peso: 5, esfuerzo: 'medio',
    criterio: 'Nada frena el primer pintado',
    titulo: 'Archivos que frenan el primer pintado',
    porque: 'Hasta que no bajan todos, la pantalla sigue en blanco.',
    arreglo: 'Juntar los estilos y retrasar los programas (defer).',
    medir(d) { const n = P(d)?.frenan; return n == null ? { nd: SIN } : { v: gradual(n, 4, 20), ev: n ? `${pl(n, 'archivo', 'archivos')} antes de poder pintar nada.` : 'Ninguno.' }; },
  },
  {
    id: 'vel.letras', area: 'velocidad', peso: 3, esfuerzo: 'rápido',
    criterio: 'Las letras pesan poco',
    titulo: 'Baja demasiadas letras',
    porque: 'Cada grosor es un archivo, y el texto espera por ellos.',
    arreglo: 'Quedarse con dos o tres grosores, en WOFF2.',
    medir: conArchivos((a) => {
      const f = a.filter((x) => x.tipo === 'font'); if (!f.length) return { v: 1, ev: 'Usa letras del sistema.' };
      return { v: Math.min(gradual(f.length, 5, 14), gradual(suma(f), 200 * 1024, 800 * 1024)), ev: `${pl(f.length, 'archivo de letra', 'archivos de letra')}, ${peso(suma(f))}.` };
    }),
  },
  {
    id: 'vel.terceros', area: 'velocidad', peso: 4, esfuerzo: 'medio',
    criterio: 'No depende de muchas empresas',
    titulo: 'Llama a demasiadas empresas de fuera',
    porque: 'Si una va lenta, la web entera espera. Y todas saben quién entra.',
    arreglo: 'Quitar los programas de medir, chatear o anunciar que ya no se usen.',
    medir: conArchivos((a) => { const f = [...new Set(a.filter((x) => !x.propio).map((x) => dominio(x.casa)))]; return { v: gradual(f.length, 4, 18), ev: f.length ? `${f.length}: ${lista(f, 5)}.` : 'De ninguna.' }; }),
  },
  {
    id: 'vel.elementos', area: 'velocidad', peso: 2, esfuerzo: 'medio',
    criterio: 'La página no es enorme por dentro',
    titulo: 'La página es enorme por dentro',
    porque: 'Al móvil le cuesta mover tantas piezas, y va a tirones.',
    arreglo: 'Quitar envoltorios que no hacen nada y partir la portada.',
    medir(d) { const n = P(d)?.estructura.elementos; return n == null ? { nd: SIN } : { v: gradual(n, 1400, 4500), ev: `${n} piezas (bien: hasta 1.400).` }; },
  },
  {
    id: 'vel.protocolo', area: 'velocidad', peso: 2, esfuerzo: 'rápido',
    criterio: 'Usa una conexión moderna',
    titulo: 'La conexión es de las antiguas',
    porque: 'Baja los archivos de pocos en pocos en vez de todos a la vez.',
    arreglo: 'Activar HTTP/2 en el alojamiento.',
    medir(d) { const p = P(d)?.protocolo; return !p || DE_PRUEBAS.test(d.host) ? { nd: 'No se pudo saber' } : /^h[23]/.test(p) ? { v: 1, ev: p } : { v: 0, ev: `Usa ${p}.` }; },
  },
  {
    id: 'vel.rodeos', area: 'velocidad', peso: 2, esfuerzo: 'rápido',
    criterio: 'Va directa, sin rodeos',
    titulo: 'Da rodeos antes de abrirse',
    porque: 'Cada salto de una dirección a otra es una espera más.',
    arreglo: 'Mandar directamente a la dirección buena.',
    medir(d) { const n = d.red.cadena.length - 1; return { v: gradual(n, 1, 4), ev: n > 0 ? `${pl(n, 'salto', 'saltos')}: ${lista(d.red.cadena.map((x) => x.url.replace(/^https?:\/\//, '').slice(0, 40)), 4)}.` : 'Se abre a la primera.' }; },
  },

  // ───────────── DISEÑO ─────────────
  {
    id: 'dis.anticuada', area: 'diseno', peso: 14, esfuerzo: 'rehacer',
    criterio: 'Está hecha con técnicas actuales',
    titulo: 'Está hecha con técnicas de hace veinte años',
    porque: 'No se adapta, cuesta mantenerla y se nota a primera vista.',
    arreglo: 'No compensa repararla: mejor una nueva.',
    medir(d) {
      const p = E(d) || M(d); if (!p) return { nd: SIN };
      const l = p.legado, s = l.etiquetas.filter(([t, n]) => /frame|marquee|blink/.test(t) || n >= 3).map(([t, n]) => `<${t}> ×${n}`);
      if (l.tablas) s.push(`${pl(l.tablas, 'tabla usada', 'tablas usadas')} para colocar cosas`);
      if (l.flash) s.push('Flash, que ya no funciona en ningún navegador');
      if (p.aspecto?.relieves >= 3) s.push('bordes con relieve, de los de antes');
      const azules = p.estilo.enlaces >= 3 && p.estilo.enlacesAzules / p.estilo.enlaces >= 0.5;
      if (p.estilo.fuenteDefecto && azules) s.push('la letra y los enlaces son los del navegador, sin diseñar');
      return s.length ? { v: gradual(s.length, 0, 2), ev: `Encontrado: ${s.join('; ')}.` } : { v: 1, ev: 'Sin restos antiguos.' };
    },
  },
  {
    id: 'dis.fotosMal', area: 'diseno', peso: 10, esfuerzo: 'rápido',
    criterio: 'Las fotos salen nítidas y sin deformar',
    titulo: 'Fotos borrosas o aplastadas',
    porque: 'En un negocio la foto es media venta.',
    arreglo: 'Cambiarlas por fotos con tamaño suficiente y respetar su proporción.',
    medir(d) {
      const a = E(d)?.imagenes, b = M(d)?.imagenes; if (!a && !b) return { nd: SIN };
      const unir = (k) => { const m = new Map(); for (const [vista, im] of [['escritorio', a], ['movil', b]]) for (const x of im?.[k] || []) if (!m.has(x.t)) m.set(x.t, { ...x, vista }); return [...m.values()]; };
      const borrosas = unir('borrosas'), deformadas = unir('deformadas'), todas = [...borrosas, ...deformadas];
      if (!todas.length) return { v: 1, ev: 'Ninguna se estira ni se deforma.' };
      const dice = [borrosas.length && `estiradas: ${lista(borrosas.map((x) => `${x.t} (de ${x.real} a ${x.visto} px)`), 2)}`, deformadas.length && `deformadas: ${lista(deformadas.map((x) => x.t), 2)}`].filter(Boolean).join('; ');
      return { v: gradual(todas.length, 0, 4), ev: dice[0].toUpperCase() + dice.slice(1) + '.', marcas: todas.filter((x) => x.caja).map((x) => ({ vista: x.vista, caja: x.caja, t: x.t })) };
    },
  },
  {
    id: 'dis.jerarquia', area: 'diseno', peso: 9, esfuerzo: 'rápido',
    criterio: 'Se ve qué es lo importante',
    titulo: 'Todo tiene el mismo tamaño',
    porque: 'Si nada destaca, el ojo no sabe por dónde empezar.',
    arreglo: 'Un titular claro arriba, al menos el doble de grande que el texto.',
    medir(d) {
      const p = E(d), a = p?.aspecto; if (!a) return { nd: SIN };
      if (!a.titular || !p.tipografia.base) return { nd: 'En la primera pantalla no hay texto que comparar' };
      const veces = a.titular.px / p.tipografia.base, dice = `Lo más grande al entrar, «${a.titular.t}», mide ${a.titular.px} px; el texto normal, ${p.tipografia.base}.`;
      if (veces < 1.9 && a.tapa > 0.25) return { duda: 'El titular puede ir dibujado dentro de la foto. Mira si al entrar destaca algo.', ev: dice };
      return { v: gradual(-veces, -1.75, -1.15), ev: dice, marcas: enOrdenador([a.titular]) };
    },
  },
  {
    id: 'dis.letra', area: 'diseno', peso: 8, esfuerzo: 'rápido',
    criterio: 'La letra está elegida',
    titulo: 'La letra es la que viene puesta',
    porque: 'La letra es la mitad del carácter de una web. La de fábrica dice que nadie la eligió.',
    arreglo: 'Elegir una con personalidad para los titulares y otra cómoda para leer.',
    medir(d) {
      const f = E(d)?.tipografia.familias; if (!f?.length) return { nd: SIN };
      const k = f[0].k, dice = `Casi todo va en ${k === 'serif' || k === 'sans-serif' ? 'la letra del navegador' : f[0].k.replace(/(^|\s)\S/g, (x) => x.toUpperCase())}.`;
      if (/^(times( new roman)?|serif|sans-serif|cursive|fantasy|monospace)$/.test(k)) return { v: 0, ev: dice };
      if (/comic sans|papyrus|brush script|curlz|jokerman|kristen/.test(k)) return { v: 0, titulo: `La letra es ${f[0].k}`, ev: dice };
      if (/^(arial|helvetica|verdana|tahoma|trebuchet ms|calibri|courier new|geneva|lucida)/.test(k)) return { v: 0.5, titulo: 'La letra es la de cualquier ordenador', ev: dice };
      return { v: 1, ev: dice };
    },
  },
  {
    id: 'dis.letras', area: 'diseno', peso: 6, esfuerzo: 'medio',
    criterio: 'No mezcla demasiadas letras',
    titulo: 'Demasiados tipos de letra',
    porque: 'Da un aspecto desordenado y además frena la carga.',
    arreglo: 'Quedarse con dos.',
    medir(d) {
      const f = (E(d) || M(d))?.tipografia.familias; if (!f) return { nd: SIN };
      return { v: gradual(f.length, 4, 8), ev: `${pl(f.length, 'tipo de letra', 'tipos de letra')}: ${lista(f.map((x) => x.k), 6)}.` };
    },
  },
  {
    id: 'dis.tamanos', area: 'diseno', peso: 5, esfuerzo: 'medio',
    criterio: 'Los tamaños de letra siguen un orden',
    titulo: 'Demasiados tamaños de letra',
    porque: 'Cada texto parece puesto un día distinto.',
    arreglo: 'Quedarse con seis o siete tamaños y repetirlos en toda la web.',
    medir(d) { const a = E(d)?.aspecto; return !a ? { nd: SIN } : a.tamanos.length < 2 ? { nd: 'Hay muy poco texto' } : { v: gradual(a.tamanos.length, 11, 20), ev: `Usa ${a.tamanos.length} tamaños distintos, de ${a.tamanos[0]} a ${a.tamanos.at(-1)} px.` }; },
  },
  {
    id: 'dis.colores', area: 'diseno', peso: 8, esfuerzo: 'medio',
    criterio: 'Los colores van juntos',
    titulo: 'Demasiados colores',
    porque: 'Con muchos colores fuertes nada destaca y no se recuerda la marca.',
    arreglo: 'Uno o dos colores de marca, y el resto neutros.',
    medir(d) { const a = E(d)?.aspecto; return !a ? { nd: SIN } : { v: gradual(a.nColores, 4, 8), ev: a.nColores ? `${pl(a.nColores, 'color vivo', 'colores vivos')}, sin contar fotos ni grises.` : 'Solo neutros.', marcas: enOrdenador(a.colores) }; },
  },
  {
    id: 'dis.botones', area: 'diseno', peso: 6, esfuerzo: 'rápido',
    criterio: 'Los botones son de la misma familia',
    titulo: 'Cada botón es de una forma',
    porque: 'Si cada uno es distinto, cuesta saber qué se puede pulsar.',
    arreglo: 'Una sola forma de botón, y como mucho dos colores.',
    medir(d) {
      const b = E(d)?.aspecto?.botones; if (!b) return { nd: SIN };
      if (b.total < 3) return { nd: 'Tiene muy pocos botones' };
      return { v: gradual(b.formas.length, 2.4, 4.4), ev: `Hay ${b.total}, con las esquinas ${lista(b.formas.map((x) => x.k), 4)}.`, marcas: enOrdenador(b.formas) };
    },
  },
  {
    id: 'dis.formas', area: 'diseno', peso: 3, esfuerzo: 'medio',
    criterio: 'Las cajas y las fotos comparten forma',
    titulo: 'Cada caja tiene unas esquinas',
    porque: 'Son detalles, pero juntos hacen que parezca un collage.',
    arreglo: 'Dos redondeos para toda la web.',
    medir(d) { const r = E(d)?.aspecto?.radios; return !r ? { nd: SIN } : { v: gradual(r.length, 5, 10), ev: r.length ? `${pl(r.length, 'forma de esquina distinta', 'formas de esquina distintas')}.` : 'No usa cajas.' }; },
  },
  {
    id: 'dis.aire', area: 'diseno', peso: 9, esfuerzo: 'rápido',
    criterio: 'El texto respira',
    titulo: 'El texto va pegado al borde',
    porque: 'Es lo que más delata una web sin rematar.',
    arreglo: 'Dejar al menos 20 px a los lados y dentro de cada caja.',
    medir(d) {
      const m = M(d)?.aspecto, e = E(d)?.aspecto; if (!m && !e) return { nd: SIN };
      const parte = (a) => (a?.bloques >= 3 ? a.pegados / a.bloques : 0), [cual, donde] = parte(m) >= parte(e) ? [m, enMovil] : [e, enOrdenador];
      if (!(m?.bloques >= 3 || e?.bloques >= 3)) return { nd: 'Hay muy poco texto' };
      return { v: gradual(parte(cual), 0.04, 0.3), ev: cual.pegados ? `${cual.pegados} de ${cual.bloques} textos tocan el borde ${donde === enMovil ? 'en el móvil' : 'en el ordenador'}.` : 'Ningún texto toca el borde.', marcas: donde(cual.pegadosDonde) };
    },
  },
  {
    id: 'dis.lineas', area: 'diseno', peso: 6, esfuerzo: 'rápido',
    criterio: 'Los párrafos se leen cómodos',
    titulo: 'Los párrafos cuestan de leer',
    porque: 'Con las líneas muy juntas o muy largas, el ojo se pierde.',
    arreglo: 'Separar las líneas (1,5) y no pasar de unas 80 letras por línea.',
    medir(d) {
      const m = P(d)?.tipografia, e = E(d)?.tipografia; if (!m) return { nd: SIN };
      if (m.parrafosMedidos < 3) return { nd: 'Casi no hay párrafos largos' };
      const juntas = gradual(-m.interlineado, -1.2, -1), largas = e?.caracteresPorLinea ? gradual(e.caracteresPorLinea, 115, 180) : 1;
      return { v: Math.min(juntas, largas), ev: `Separación entre líneas de ${String(m.interlineado).replace('.', ',')}${e?.caracteresPorLinea ? ` y unas ${e.caracteresPorLinea} letras por línea en ordenador` : ''}.`, marcas: juntas < largas ? enMovil(m.parrafosJuntos) : enOrdenador(e?.parrafosAnchos || []) };
    },
  },
  {
    id: 'dis.parrafos', area: 'diseno', peso: 5, esfuerzo: 'rápido',
    criterio: 'Los textos largos van alineados a la izquierda',
    titulo: 'Textos largos centrados o en mayúsculas',
    porque: 'Centrados, justificados o en mayúsculas cansan: el ojo pierde el principio de cada línea.',
    arreglo: 'Alinearlos a la izquierda y dejar lo centrado para frases cortas.',
    medir(d) {
      const e = E(d)?.aspecto, m = M(d)?.aspecto, a = (e?.incomodos || 0) >= (m?.incomodos || 0) ? e : m; if (!a) return { nd: SIN };
      if (a.largos < 2) return { nd: 'Casi no hay textos largos' };
      return { v: gradual(a.incomodos / a.largos, 0.1, 0.8), ev: a.incomodos ? `${a.incomodos} de ${a.largos}: ${[...new Set(a.incomodosDonde.map((x) => x.que))].join(', ')}.` : `${a.largos}, todos cómodos.`, marcas: (a === m ? enMovil : enOrdenador)(a.incomodosDonde) };
    },
  },
  {
    id: 'dis.margen', area: 'diseno', peso: 6, esfuerzo: 'rápido',
    criterio: 'Todo empieza a la misma altura',
    titulo: 'Los márgenes no coinciden',
    porque: 'El ojo nota el escalón aunque no sepa decir qué falla.',
    arreglo: 'Un solo margen lateral para todos los textos.',
    medir(d) {
      const m = M(d)?.aspecto?.margen; if (!m) return { nd: SIN };
      if (m.total < 6) return { nd: 'Hay muy pocos textos para comparar' };
      return { v: gradual(m.fuera / m.total, 0.2, 0.7), ev: m.fuera ? `En el móvil, ${m.fuera} de ${m.total} textos no empiezan a ${m.px} px como los demás.` : `Los ${m.total} textos empiezan a ${m.px} px.`, marcas: enMovil(m.donde) };
    },
  },
  {
    id: 'dis.sueltas', area: 'diseno', peso: 3, esfuerzo: 'rápido',
    criterio: 'Los titulares acaban bien',
    titulo: 'Titulares con una palabra suelta al final',
    porque: 'Es un detalle, pero es el primero que mira quien sabe.',
    arreglo: 'Repartir las líneas con «text-wrap: balance».',
    medir(d) {
      const e = E(d)?.aspecto, m = M(d)?.aspecto; if (!e && !m) return { nd: SIN };
      const n = (e?.titulares || 0) + (m?.titulares || 0), malas = (e?.viudas || 0) + (m?.viudas || 0); if (n < 3) return { nd: 'Tiene muy pocos titulares largos' };
      return { v: gradual(malas / n, 0.05, 0.4), ev: malas ? `${pl(malas, 'titular acaba', 'titulares acaban')} con una palabra sola, de ${n} mirados.` : `Mirados ${n}, todos bien repartidos.`, marcas: (e?.viudas || 0) >= (m?.viudas || 0) ? enOrdenador(e?.viudasDonde || []) : enMovil(m.viudasDonde) };
    },
  },
  {
    id: 'dis.blandas', area: 'diseno', peso: 5, esfuerzo: 'rápido',
    criterio: 'Las fotos aguantan una pantalla buena',
    titulo: 'Fotos que en un móvil bueno se ven blandas',
    porque: 'Los móviles de ahora tienen el doble o el triple de puntos que los de antes.',
    arreglo: 'Exportarlas al doble del tamaño al que se ven.',
    medir(d) {
      const a = M(d)?.aspecto; if (!a) return { nd: SIN }; if (a.grandes < 2) return { nd: 'Hay muy pocas fotos grandes' };
      return { v: gradual(a.blandas / a.grandes, 0.1, 0.8), ev: a.blandas ? `${a.blandas} de ${a.grandes}: ${lista(a.blandasDonde.map((x) => `${x.t} (${x.real} px para verse a ${x.visto})`), 2)}.` : `Las ${a.grandes} tienen puntos de sobra.`, marcas: enMovil(a.blandasDonde) };
    },
  },
  {
    id: 'dis.raton', area: 'diseno', peso: 5, esfuerzo: 'rápido',
    criterio: 'Los botones responden al ratón',
    titulo: 'Los botones no reaccionan',
    porque: 'Si al pasar por encima no cambia nada, parece que no se pueden pulsar.',
    arreglo: 'Un cambio pequeño y rápido de color o de posición.',
    medir(d) {
      const r = d.esc?.raton; if (!r) return { nd: 'No se pudo probar' }; if (r.length < 2) return { nd: 'Hay muy pocos botones' };
      const quietos = r.filter((x) => !x.cambia);
      return { v: gradual(quietos.length / r.length, 0.34, 1), ev: quietos.length ? `De ${r.length} probados, ${pl(quietos.length, 'no cambia', 'no cambian')} al pasar por encima.` : `Probados ${r.length}, todos reaccionan.`, marcas: enOrdenador(quietos) };
    },
  },
  {
    id: 'dis.fotos', area: 'diseno', peso: 9, esfuerzo: 'medio',
    criterio: 'Hay fotos que enseñan el negocio',
    titulo: 'No hay ni una foto grande',
    porque: 'Nadie reserva mesa ni pide cita donde no se ve el sitio.',
    arreglo: 'Fotos propias del local, del equipo y de lo que se hace.',
    medir: negocio((d) => {
      const a = E(d)?.aspecto; if (!a) return { nd: SIN };
      const n = a.fotos + a.dibujos;
      return { v: n ? 1 : 0, ev: n ? `${pl(n, 'foto o vídeo de buen tamaño', 'fotos o vídeos de buen tamaño')} en la portada.` : 'En la portada no hay ninguna de más de 200 px.' };
    }),
  },
  {
    id: 'dis.cargada', area: 'diseno', peso: 6, esfuerzo: 'medio',
    criterio: 'La primera pantalla va a lo suyo',
    titulo: 'La primera pantalla está recargada',
    porque: 'Con todo a la vez, no se lee nada.',
    arreglo: 'Dejar una idea y un botón. Lo demás, más abajo.',
    medir(d) { const p = E(d); return !p ? { nd: SIN } : { v: gradual(p.texto.palabrasPliegue, 200, 420), ev: `Al entrar en el ordenador hay ${pl(p.texto.palabrasPliegue, 'palabra', 'palabras')} a la vista.` }; },
  },
  {
    id: 'dis.titularMovil', area: 'diseno', peso: 4, esfuerzo: 'rápido',
    criterio: 'El titular cabe en el móvil',
    titulo: 'El titular se come la pantalla del móvil',
    porque: 'Hay que bajar para enterarse de qué va.',
    arreglo: 'Hacerlo más pequeño en el móvil o acortar la frase.',
    medir(d) { const a = M(d)?.aspecto; return !a?.titular ? { nd: 'En la primera pantalla no hay titular' } : { v: gradual(a.titular.alto, 0.5, 0.9), ev: `Ocupa el ${Math.min(100, Math.round(a.titular.alto * 100))} % de la primera pantalla.`, marcas: enMovil([a.titular]) }; },
  },
  {
    id: 'dis.marca', area: 'diseno', peso: 5, esfuerzo: 'rápido',
    criterio: 'La marca se ve arriba',
    titulo: 'Arriba no se ve de quién es la web',
    porque: 'Es lo primero que se busca, y donde se pulsa para volver al principio.',
    arreglo: 'El logo o el nombre arriba, enlazado a la portada.',
    medir(d) { const e = E(d)?.aspecto, m = M(d)?.aspecto; return !e && !m ? { nd: SIN } : e?.marcaArriba || m?.marcaArriba ? { v: 1, ev: 'Está arriba.' } : { v: 0, ev: 'No hay logo ni nombre enlazado a la portada.' }; },
  },
  {
    id: 'dis.menu', area: 'diseno', peso: 4, esfuerzo: 'medio',
    criterio: 'El menú es corto',
    titulo: 'El menú tiene demasiadas cosas',
    porque: 'Cuantas más opciones, menos se elige.',
    arreglo: 'Cinco o seis apartados, y el resto dentro.',
    medir(d) { const a = E(d)?.aspecto; return !a ? { nd: SIN } : !a.menu ? { nd: 'No hay menú a la vista' } : { v: gradual(a.menu, 9, 18), ev: `${pl(a.menu, 'enlace', 'enlaces')} arriba.` }; },
  },
  {
    id: 'dis.dentro', area: 'diseno', peso: 5, esfuerzo: 'medio',
    criterio: 'Todas las páginas parecen de la misma web',
    titulo: 'Cada página parece de una web distinta',
    porque: 'Al cambiar de aspecto, uno duda de si sigue en el mismo sitio.',
    arreglo: 'La misma letra, los mismos colores y la misma cabecera en todas.',
    medir(d) {
      const yo = P(d)?.tipografia.familias[0]?.k, p = (d.dentro || []).filter((x) => x.dom?.tipografia.familias.length); if (!yo || !p.length) return { nd: 'No se abrió ninguna otra página' };
      const mias = P(d).tipografia.familias.map((x) => x.k), otras = p.filter((x) => !mias.includes(x.dom.tipografia.familias[0].k));
      return { v: gradual(otras.length / p.length, 0, 1), ev: otras.length ? `${lista(otras.map((x) => `${rutaCorta(x.url)} va en ${x.dom.tipografia.familias[0].k}`))}; la portada, en ${yo}.` : `Miradas ${p.length}: la misma letra en todas.` };
    },
  },
  {
    id: 'dis.hueco', area: 'diseno', peso: 0,
    criterio: 'No hay huecos vacíos',
    medir(d) { const e = E(d)?.aspecto?.hueco, m = M(d)?.aspecto?.hueco, h = e || m; return !E(d) && !M(d) ? { nd: SIN } : h ? { titulo: 'Un hueco grande sin nada', duda: `Hay ${h.alto} px seguidos sin nada ${e ? 'en el ordenador' : 'en el móvil'}. Mira si es aire a propósito o algo que no llega a salir.`, ev: '', marcas: (e ? enOrdenador : enMovil)([h]) } : { v: 1, ev: 'Ninguno grande.' }; },
  },
  {
    id: 'dis.plantilla', area: 'diseno', peso: 0,
    criterio: 'No tiene pinta de plantilla',
    medir(d) {
      const p = E(d) || M(d); if (!p) return { nd: SIN };
      const s = p.olor.filter((x) => x.si);
      return s.length >= 3 ? { titulo: 'Huele a plantilla o a IA', duda: `Tiene ${s.length} rasgos de los que más se repiten en webs hechas sin retocar: ${s.map((x) => x.dato[0].toLowerCase() + x.dato.slice(1)).join('; ')}.`, ev: '', marcas: (E(d) ? enOrdenador : enMovil)(s.map((x) => ({ t: x.dato, caja: x.caja }))) } : { v: 1, ev: s.length ? `Solo ${pl(s.length, 'rasgo', 'rasgos')} de los típicos.` : 'Ningún rasgo de los típicos.' };
    },
  },

  // ───────────── USO ─────────────
  {
    id: 'uso.movil', area: 'uso', peso: 14, esfuerzo: 'rehacer',
    criterio: 'Está preparada para móviles',
    titulo: 'No está hecha para el móvil',
    porque: 'En el móvil se ve la versión de ordenador en pequeñito y hay que ampliar para leer.',
    arreglo: 'Rehacer la maquetación para que se adapte. En webs antiguas suele compensar una nueva.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      const v = p.cabecera.viewport;
      if (/width\s*=\s*device-width/i.test(v)) return { v: 1, ev: 'Se adapta al ancho del móvil.' };
      return { v: 0, ev: v ? `Fija el ancho a mano: «${v}».` : `El móvil la pinta a ${p.ventana.ancho} px de ancho y la encoge hasta que cabe.` };
    },
  },
  {
    id: 'uso.desborde', area: 'uso', peso: 10, esfuerzo: 'medio',
    criterio: 'En el móvil no se mueve de lado',
    titulo: 'En el móvil se sale por los lados',
    porque: 'La página baila al bajar y parte del contenido queda fuera.',
    arreglo: 'Corregir lo que tiene un ancho fijo para que se adapte.',
    medir(d) {
      const p = M(d); if (!p) return { nd: SIN };
      if (p.ventana.escala < 1) return { nd: 'La página entera se encoge; ya cuenta en «Está preparada para móviles»' };
      const s = p.desborde;
      return s ? { v: gradual(s.movido, 0, 60), ev: `Se puede arrastrar ${s.movido} px hacia un lado${s.culpables.length ? ` por culpa de ${lista(s.culpables.map((c) => c.t), 2)}` : ''}.`, marcas: enMovil(s.culpables) } : { v: 1, ev: 'Cabe entera en la pantalla.' };
    },
  },
  {
    id: 'uso.letra', area: 'uso', peso: 7, esfuerzo: 'rápido',
    criterio: 'La letra se lee bien en el móvil',
    titulo: 'La letra es pequeña en el móvil',
    porque: 'Leer cuesta, y mucha gente no se molesta en ampliar.',
    arreglo: 'Subir el texto normal a 16 px.',
    medir(d) {
      const p = M(d), t = p?.tipografia; if (!t?.base) return { nd: SIN };
      const real = Math.round(t.base * p.ventana.escala * 10) / 10;
      return { v: Math.min(gradual(-real, -14, -10), gradual(t.partePequena, 0.12, 0.5)), ev: `El texto normal se ve a ${String(real).replace('.', ',')} px${t.partePequena > 0.05 ? ` y el ${pct(t.partePequena)} baja de 11 px` : ''}.`, marcas: enMovil(t.diminutos) };
    },
  },
  {
    id: 'uso.apretados', area: 'uso', peso: 7, esfuerzo: 'rápido',
    criterio: 'Los botones se pueden pulsar sin fallar',
    titulo: 'Botones pequeños y pegados',
    porque: 'Con el dedo se pulsa el de al lado.',
    arreglo: 'Darles al menos 24 px, mejor 44, o separarlos.',
    medir(d) {
      const t = M(d)?.tactil; if (!t) return { nd: SIN };
      if (!t.total) return { nd: 'No hay nada que pulsar' };
      if (t.apretadosN < 2) return { v: 1, ev: 'Todos tienen tamaño o separación suficiente.' };
      return { v: gradual(t.apretadosN / t.total, 0.08, 0.45), ev: `${t.apretadosN} de ${t.total} miden menos de 24 px y tienen otro pegado: ${lista(t.apretados.map((a) => a.t), 2)}.`, marcas: enMovil(t.apretados) };
    },
  },
  {
    id: 'uso.fotosRotas', area: 'uso', peso: 9, esfuerzo: 'rápido',
    criterio: 'Todas las fotos se ven',
    titulo: 'Hay fotos que no se ven',
    porque: 'Un hueco con el dibujito de foto rota da sensación de abandono.',
    arreglo: 'Volver a subir esas fotos o quitar el hueco.',
    medir(d) {
      const im = P(d)?.imagenes; if (!im) return { nd: SIN };
      if (!im.total) return { nd: 'No hay fotos en la portada' };
      return im.rotas.length ? { v: gradual(im.rotas.length, 0, 3), ev: `${pl(im.rotas.length, 'foto rota', 'fotos rotas')}, comprobado dos veces: ${lista(im.rotas.map((r) => r.t))}.`, marcas: M(d) ? enMovil(im.rotas) : enOrdenador(im.rotas) } : { v: 1, ev: 'Todas cargan.' };
    },
  },
  {
    id: 'uso.enlacesRotos', area: 'uso', peso: 10, esfuerzo: 'rápido',
    criterio: 'Los enlaces llevan a algún sitio',
    titulo: 'Enlaces que no llevan a nada',
    porque: 'El visitante se da con una página de error y se va.',
    arreglo: 'Corregirlos, quitarlos o mandarlos a la página buena.',
    medir(d) {
      if (!d.enlaces?.comprobados) return { nd: 'No hay enlaces internos que comprobar' };
      const r = d.enlaces.rotos;
      if (!r.length) return { v: 1, ev: `${d.enlaces.comprobados} comprobados, ninguno roto.` };
      const cajas = new Map((P(d)?.enlaces.internos || []).map((e) => [e.url, e]));
      return { v: gradual(r.length, 0, 4), titulo: r.length === 1 ? 'Un enlace no lleva a nada' : `${r.length} enlaces no llevan a nada`, ev: `De ${d.enlaces.comprobados} comprobados, dan error dos veces seguidas: ${lista(r.map((x) => `${rutaCorta(x.url)} (${x.estado})`))}.`, marcas: enMovil(r.map((x) => cajas.get(x.pedida)).filter(Boolean).map((e) => ({ t: e.texto, caja: e.caja }))) };
    },
  },
  {
    id: 'uso.archivos', area: 'uso', peso: 6, esfuerzo: 'rápido',
    criterio: 'No falta ninguna pieza de la web',
    titulo: 'Faltan piezas de la web',
    porque: 'La página pide estilos, letras o programas que ya no están: algo se ve mal o no funciona.',
    arreglo: 'Restaurar esos archivos o quitar la referencia.',
    medir(d) {
      if (!d.mov?.ok) return { nd: SIN };
      const f = d.mov.fallos.filter((x) => ['stylesheet', 'script', 'font'].includes(x.tipo) && x.propio);
      return f.length ? { v: gradual(f.length, 0, 3), ev: `${pl(f.length, 'archivo no está', 'archivos no están')}: ${lista(f.map((x) => `${rutaCorta(x.url)} (${x.estado})`))}.` } : { v: 1, ev: 'Están todas.' };
    },
  },
  {
    id: 'uso.errores', area: 'uso', peso: 5, esfuerzo: 'medio',
    criterio: 'Carga sin errores de programación',
    titulo: 'Da errores de programación al cargar',
    porque: 'Puede no notarse, o puede que un botón o un formulario no hagan nada.',
    arreglo: 'Abrir la consola del navegador y corregirlos uno a uno.',
    medir(d) { if (!d.mov?.ok) return { nd: SIN }; const e = d.mov.errores; return e.length ? { v: gradual(e.length, 0, 4), ev: `${pl(e.length, 'error', 'errores')} en las dos visitas: «${e[0].slice(0, 140)}»` } : { v: 1, ev: 'Ninguno.' }; },
  },
  {
    id: 'uso.estrecho', area: 'uso', peso: 5, esfuerzo: 'medio',
    criterio: 'Cabe en un móvil pequeño',
    titulo: 'En un móvil pequeño se sale por los lados',
    porque: 'Le pasa también a quien pone la letra grande en su móvil.',
    arreglo: 'Probarla a 320 px de ancho y corregir lo que se sale.',
    medir(d) {
      if (!d.mov?.ok || d.mov.estrecho == null) return { nd: SIN };
      if (M(d).ventana.escala < 1 || M(d).desborde) return { nd: 'Ya se sale en un móvil normal' };
      return d.mov.estrecho > 4 ? { v: gradual(d.mov.estrecho, 0, 40), ev: `A 320 px de ancho se arrastra ${d.mov.estrecho} px hacia un lado.` } : { v: 1, ev: 'Cabe a 320 px de ancho.' };
    },
  },
  {
    id: 'uso.ordenador', area: 'uso', peso: 3, esfuerzo: 'medio',
    criterio: 'En el ordenador cabe a lo ancho',
    titulo: 'En el ordenador también se sale por un lado',
    porque: 'Sale una barra abajo y la página queda descolocada.',
    arreglo: 'Corregir el bloque que es más ancho que la pantalla.',
    medir(d) { const p = E(d); if (!p) return { nd: SIN }; const x = p.desborde; return x ? { v: gradual(x.movido, 0, 60), ev: `Se arrastra ${x.movido} px${x.culpables.length ? ` por culpa de ${lista(x.culpables.map((c) => c.t), 2)}` : ''}.`, marcas: enOrdenador(x.culpables) } : { v: 1, ev: 'Cabe entera.' }; },
  },
  {
    id: 'uso.tapado', area: 'uso', peso: 7, esfuerzo: 'rápido',
    criterio: 'Se ve la web al entrar, sin ventanas encima',
    titulo: 'Una ventana tapa la web al entrar',
    porque: 'Antes de ver nada ya hay que cerrar algo. Google también lo penaliza en móvil.',
    arreglo: 'Dejarlo en una franja pequeña o enseñarlo más tarde.',
    medir(d) { const p = M(d); if (!p) return { nd: SIN }; const t = p.tapado; return t ? { v: gradual(t.parte, 0.25, 0.7), ev: `Tapa el ${pct(t.parte)} de la pantalla: «${t.t}».`, marcas: enMovil([t]) } : { v: 1, ev: 'Nada la tapa.' }; },
  },
  {
    id: 'uso.entrada', area: 'uso', peso: 6, esfuerzo: 'rápido',
    criterio: 'Nada más entrar se lee de qué va',
    titulo: 'Al entrar no se lee de qué va',
    porque: 'En los primeros segundos se decide si uno se queda.',
    arreglo: 'Una frase arriba del todo: qué es, para quién y dónde.',
    medir(d) {
      const p = M(d); if (!p) return { nd: SIN };
      const n = p.texto.palabrasPliegue, t = p.texto.titularesPliegue;
      return { v: Math.min(gradual(-n, -10, -2), t.length ? 1 : 0.6), ev: `En la primera pantalla del móvil hay ${pl(n, 'palabra', 'palabras')}${t.length ? ` y el titular «${t[0].slice(0, 70)}»` : ' y ningún titular'}.` };
    },
  },
  {
    id: 'uso.relleno', area: 'uso', peso: 8, esfuerzo: 'rápido',
    criterio: 'No quedan textos de relleno',
    titulo: 'Quedan textos de relleno',
    porque: 'Dice a gritos que la web está a medio hacer.',
    arreglo: 'Cambiarlos por texto de verdad o borrar ese bloque.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      const dentro = (d.dentro || []).filter((x) => x.dom?.texto.relleno.length), aqui = p.texto.relleno;
      if (!aqui.length && !dentro.length) return { v: 1, ev: 'Ninguno.' };
      return { v: aqui.length ? 0 : 0.4, ev: aqui.length ? `En la portada: «${aqui[0].t}».` : `En ${rutaCorta(dentro[0].url)}: «${dentro[0].dom.texto.relleno[0].t}».`, marcas: M(d) ? enMovil(aqui) : enOrdenador(aqui) };
    },
  },
  {
    id: 'uso.fuera', area: 'uso', peso: 4, esfuerzo: 'rápido',
    criterio: 'Los enlaces a otras webs funcionan',
    titulo: 'Enlaces a otras webs que ya no existen',
    porque: 'Mandan al visitante a una página de error ajena.',
    arreglo: 'Actualizarlos o quitarlos.',
    medir(d) {
      if (!d.fuera?.comprobados) return { nd: 'No enlaza a otras webs' };
      const x = d.fuera.rotos, cajas = new Map(P(d).enlaces.fuera.map((e) => [e.url, e]));
      return x.length ? { v: gradual(x.length, 0, 3), ev: `${x.length} de ${d.fuera.comprobados}: ${lista(x.map((y) => y.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 50)), 2)}.`, marcas: enMovil(x.map((y) => cajas.get(y.pedida)).filter(Boolean).map((e) => ({ t: e.texto, caja: e.caja }))) } : { v: 1, ev: `${d.fuera.comprobados} probados, todos bien.` };
    },
  },
  {
    id: 'uso.redes', area: 'uso', peso: 4, esfuerzo: 'rápido',
    criterio: 'Los iconos de redes llevan a su perfil',
    titulo: 'Los iconos de redes no llevan a su perfil',
    porque: 'Llevan a la portada de la red social: vienen así en la plantilla y nadie los cambió.',
    arreglo: 'Poner la dirección del perfil o quitar el icono.',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const x = p.enlaces.redesVacias; return x.length ? { v: 0, ev: `${lista([...new Set(x.map((y) => y.t))])}: el enlace no apunta a ningún perfil.`, marcas: enMovil(x) } : p.enlaces.redes.length ? { v: 1, ev: `${lista(p.enlaces.redes, 5)}.` } : { nd: 'No enlaza a redes sociales' }; },
  },
  {
    id: 'uso.llamar', area: 'uso', peso: 6, esfuerzo: 'rápido',
    criterio: 'Los enlaces de llamar marcan un número de verdad',
    titulo: 'Un enlace de llamar está mal escrito',
    porque: 'Se pulsa y no llama a nadie.',
    arreglo: 'Corregir el número del enlace.',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const x = p.enlaces.telMal; return x.length ? { v: 0, ev: `Marca «${x[0].t}».`, marcas: enMovil(x) } : p.enlaces.tel.length ? { v: 1, ev: 'Marcan bien.' } : { nd: 'No hay enlaces de llamar' }; },
  },
  {
    id: 'uso.teclado', area: 'uso', peso: 3, esfuerzo: 'rápido',
    criterio: 'Los formularios sacan el teclado que toca',
    titulo: 'Los formularios sacan el teclado equivocado',
    porque: 'Para escribir el correo o el teléfono hay que buscar la @ y los números.',
    arreglo: 'Marcar esos campos como correo y como teléfono.',
    medir(d) {
      const f = [P(d), ...(d.dentro || []).map((x) => x.dom)].filter(Boolean).flatMap((x, i) => x.formularios.map((y) => ({ ...y, i })));
      if (!f.some((x) => x.campos)) return { nd: 'No hay formularios' };
      const mal = f.flatMap((x) => x.sinTeclado.map((y) => ({ ...y, i: x.i })));
      return mal.length ? { v: 0.2, ev: `Pasa en ${lista([...new Set(mal.map((x) => `«${x.t}»`))])}.`, marcas: enMovil(mal.filter((x) => !x.i)) } : { v: 1, ev: 'Sí.' };
    },
  },
  {
    id: 'uso.dentro', area: 'uso', peso: 7, esfuerzo: 'medio',
    criterio: 'Las páginas de dentro también están bien',
    titulo: 'Las páginas de dentro tienen fallos',
    porque: 'Mucha gente llega desde Google directamente a una de ellas.',
    arreglo: 'Repasarlas una a una en el móvil.',
    medir(d) {
      const p = (d.dentro || []).filter((x) => x.dom); if (!p.length) return { nd: 'No se abrió ninguna otra página' };
      const mal = p.map((x) => [rutaCorta(x.url), [!/device-width/i.test(x.dom.cabecera.viewport) && 'no está hecha para el móvil', x.dom.desborde && `se sale ${x.dom.desborde.movido} px por un lado`, x.dom.imagenes.rotas.length && pl(x.dom.imagenes.rotas.length, 'foto rota', 'fotos rotas')].filter(Boolean)]).filter(([, y]) => y.length);
      return mal.length ? { v: gradual(mal.length / p.length, 0, 0.7), ev: `${mal.length} de ${p.length}: ${lista(mal.map(([u, y]) => `${u} (${y.join(', ')})`))}.` } : { v: 1, ev: `${pl(p.length, 'revisada', 'revisadas')}, sin nada roto.` };
    },
  },
  {
    id: 'uso.error404', area: 'uso', peso: 2, esfuerzo: 'rápido',
    criterio: 'La página de error ayuda a volver',
    titulo: 'La página de error es un callejón sin salida',
    porque: 'Quien llega por un enlace viejo no tiene cómo seguir.',
    arreglo: 'Una página de error propia, con el menú y un botón al inicio.',
    medir(d) { const x = d.sitio?.error404; if (!x || ![404, 410].includes(x.estado)) return { nd: 'No se pudo ver' }; return x.enlaces ? { v: 1, ev: 'Tiene enlaces para seguir.' } : { v: 0, ev: 'No tiene ni un enlace.' }; },
  },
  {
    id: 'uso.icono', area: 'uso', peso: 2, esfuerzo: 'rápido',
    criterio: 'Tiene icono en la pestaña',
    titulo: 'No tiene icono en la pestaña',
    porque: 'Con varias pestañas abiertas no se la encuentra. Y en Google sale una bola gris.',
    arreglo: 'Añadir un icono (favicon) con el logo.',
    medir(d) { const x = d.sitio?.icono; return x == null ? { nd: 'No se pudo comprobar' } : { v: x ? 1 : 0, ev: x ? 'Sí.' : 'Ni en la página ni en /favicon.ico.' }; },
  },
  {
    id: 'uso.menu', area: 'uso', peso: 0,
    criterio: 'En el móvil hay menú',
    medir(d) {
      const m = M(d); if (!m) return { nd: SIN };
      if (m.menu.boton || m.menu.enlacesVisibles || m.enlaces.internos.length <= 2) return { v: 1, ev: 'Hay forma de moverse por la web.' };
      return { titulo: 'No veo el menú en el móvil', duda: 'No reconozco ningún menú arriba en el móvil. Mira si se encuentra a la primera.', ev: `La portada enlaza a ${m.enlaces.internos.length} páginas.` };
    },
  },
  {
    id: 'uso.termina', area: 'uso', peso: 0,
    criterio: 'Termina de cargar',
    medir(d) {
      if (!d.mov?.ok) return { nd: SIN };
      return d.mov.incompleta ? { titulo: 'Tarda mucho en terminar de cargar', duda: 'A los 30 segundos seguía cargando algo. Puede ser un servicio externo que no contesta.', ev: '' } : { v: 1, ev: 'Sí.' };
    },
  },

  // ───────────── GOOGLE ─────────────
  {
    id: 'google.visible', area: 'google', peso: 14, esfuerzo: 'rápido',
    criterio: 'Deja entrar a Google',
    titulo: 'Le está pidiendo a Google que no la enseñe',
    porque: 'Así no puede salir en las búsquedas, por mucho que se trabaje lo demás.',
    arreglo: 'Quitar ese aviso, salvo que esté escondida a propósito.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      if (DE_PRUEBAS.test(d.host)) return { nd: 'Es una dirección de pruebas: lo normal es que Google no entre' };
      const x = d.red.cabeceras['x-robots-tag'] || '', m = [];
      if (/noindex|\bnone\b/i.test(p.cabecera.robots)) m.push(`una etiqueta «${p.cabecera.robots}»`);
      if (/noindex|\bnone\b/i.test(x)) m.push(`una cabecera del servidor «${x}»`);
      if (d.red.robots.bloqueaTodo) m.push('el archivo robots.txt cierra la web entera');
      return m.length ? { v: 0, ev: `Lo dice ${m.join(' y ')}.` } : { v: 1, ev: 'Nada se lo impide.' };
    },
  },
  {
    id: 'google.titulo', area: 'google', peso: 12, esfuerzo: 'rápido',
    criterio: 'Tiene un título que dice qué es',
    titulo: 'El título no dice qué es',
    porque: 'Es lo que se lee en Google y en la pestaña. Con «Inicio» nadie entra.',
    arreglo: 'Nombre, a qué se dedica y dónde está, en unas 60 letras.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      const t = p.cabecera.titulo;
      if (!t) return { v: 0, titulo: 'No tiene título', ev: 'La página no lleva ningún título.' };
      if (GENERICO.test(t)) return { v: 0.2, ev: `Ahora pone «${t.slice(0, 80)}».` };
      if (t.length > 65) return { v: gradual(t.length, 60, 110), titulo: 'El título se corta en Google', ev: `Tiene ${t.length} letras y se enseñan unas 60: «${t.slice(0, 60)}…»` };
      return t.length < 15 ? { v: 0.5, titulo: 'El título se queda corto', ev: `Solo pone «${t}».` } : { v: 1, ev: `«${t}»` };
    },
  },
  {
    id: 'google.descripcion', area: 'google', peso: 6, esfuerzo: 'rápido',
    criterio: 'Tiene descripción para Google',
    titulo: 'No tiene descripción para Google',
    porque: 'Debajo del título, Google pone entonces un trozo cualquiera de la página.',
    arreglo: 'Una o dos frases que resuman qué ofrece e inviten a entrar.',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const t = p.cabecera.descripcion;
      if (!t) return { v: 0, ev: 'No hay ninguna.' };
      if (t.length < 60) return { v: 0.5, titulo: 'La descripción para Google se queda corta', ev: `Tiene ${t.length} letras y caben unas 155: «${t}»` };
      return t.length > 170 ? { v: gradual(t.length, 155, 330), titulo: 'La descripción para Google se corta', ev: `Tiene ${t.length} letras y se enseñan unas 155.` } : { v: 1, ev: `«${t}»` };
    },
  },
  {
    id: 'google.titular', area: 'google', peso: 6, esfuerzo: 'rápido',
    criterio: 'Hay un titular principal',
    titulo: 'No hay titular principal',
    porque: 'Es la frase que le dice a Google, y a quien entra, de qué va la página.',
    arreglo: 'Marcar como titular principal (h1) la frase que explica qué es.',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const h = p.estructura.h1; return h.length ? { v: 1, ev: `«${h[0].slice(0, 90)}»` } : { v: 0, ev: 'Ningún texto está marcado como el principal.' }; },
  },
  {
    id: 'google.compartir', area: 'google', peso: 4, esfuerzo: 'rápido',
    criterio: 'Sale con foto al compartirla',
    titulo: 'Al compartirla no sale foto',
    porque: 'En WhatsApp queda un enlace pelado, que nadie pulsa.',
    arreglo: 'Añadir una imagen para compartir (1200 × 630).',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const c = p.cabecera, f = d.sitio?.foto;
      if (!c.ogImagen) return { v: 0, ev: 'No declara ninguna imagen para compartir.' };
      if (f?.relativa) return { v: 0.2, ev: `La dirección de la foto está incompleta: «${c.ogImagen.slice(0, 60)}».` };
      if (f && ([404, 410].includes(f.estado) || /html/i.test(f.tipo || ''))) return { v: 0.1, titulo: 'La foto para compartir no existe', ev: `${rutaCorta(c.ogImagen)} da error.` };
      const falta = [!c.ogTitulo && 'el título', !c.ogDescripcion && 'la descripción'].filter(Boolean);
      return falta.length ? { v: 1 - falta.length * 0.2, titulo: 'Al compartirla faltan datos', ev: `Tiene foto, pero falta ${falta.join(' y ')}.` } : { v: 1, ev: 'Foto, título y descripción.' };
    },
  },
  {
    id: 'google.texto', area: 'google', peso: 5, esfuerzo: 'medio',
    criterio: 'Hay texto de verdad que leer',
    titulo: 'Casi no hay texto',
    porque: 'Google no lee lo que va dentro de las fotos: sin texto no sabe cuándo enseñarla.',
    arreglo: 'Contar en texto qué se ofrece, para quién y dónde. Sin relleno.',
    medir(d) { const p = P(d); if (!p) return { nd: SIN }; const n = p.texto.palabras; return { v: gradual(-n, -200, -30), ...(n >= 90 && { titulo: 'Hay poco texto' }), ev: `${n} palabras en la portada.` }; },
  },
  {
    id: 'google.vacia', area: 'google', peso: 5, esfuerzo: 'medio',
    criterio: 'El texto viene en la página, no lo pone un programa',
    titulo: 'Sin JavaScript falta casi todo el texto',
    porque: 'Google tarda más en leerla, y WhatsApp o ChatGPT directamente no ven nada.',
    arreglo: 'Servir la página ya escrita (generación estática o en el servidor).',
    medir(d) {
      const p = P(d);
      if (!p || d.red.palabrasHtml == null || d.red.estado >= 400) return { nd: 'No se pudo comparar' };
      if (p.texto.palabras < 80) return { nd: 'Hay demasiado poco texto para compararlo' };
      return { v: gradual(-d.red.palabrasHtml / p.texto.palabras, -0.4, -0.05), ev: `Llegan ${d.red.palabrasHtml} palabras y al final se ven ${p.texto.palabras}.` };
    },
  },
  {
    id: 'google.datos', area: 'google', peso: 4, esfuerzo: 'medio',
    criterio: 'Le da a Google los datos del negocio',
    titulo: 'Google no recibe los datos del negocio',
    porque: 'Con ellos puede enseñar horario, dirección y teléfono sin adivinarlos.',
    arreglo: 'Añadir una ficha de datos estructurados (LocalBusiness) con todo eso.',
    medir: negocio((d) => {
      const t = P(d).cabecera.tiposLd.filter((x) => !/^(WebSite|WebPage|BreadcrumbList|ListItem|SearchAction|ImageObject|ReadAction|EntryPoint|SiteNavigationElement|WPHeader|WPFooter|Person|PropertyValue|CollectionPage)$/i.test(x));
      const c = P(d).cabecera, tiene = [c.ld.direccion && 'dirección', c.ld.telefono && 'teléfono', c.ld.horario && 'horario'].filter(Boolean);
      if (c.ldRotos) return { v: 0.2, titulo: 'La ficha de datos para Google está mal escrita', ev: `${pl(c.ldRotos, 'bloque no se puede leer', 'bloques no se pueden leer')}.` };
      if (!t.length) return { v: 0, ev: 'No hay ficha de datos del negocio.' };
      return { v: 0.4 + tiene.length * 0.2, titulo: 'A la ficha de Google le faltan datos', ev: `Declara ${lista(t, 2)}. ${tiene.length === 3 ? 'Con dirección, teléfono y horario' : `Le falta ${['dirección', 'teléfono', 'horario'].filter((x) => !tiene.includes(x)).join(', ')}`}.` };
    }),
  },
  {
    id: 'google.mapa', area: 'google', peso: 3, esfuerzo: 'rápido',
    criterio: 'Tiene un mapa de páginas (sitemap)',
    titulo: 'Falta el mapa de páginas',
    porque: 'Con muchas páginas, Google puede tardar en encontrarlas todas.',
    arreglo: 'Generar un sitemap.xml y enlazarlo desde robots.txt.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      if (d.red.sitemap.existe) return { v: 1, ev: d.red.sitemap.url };
      if (p.enlaces.internos.length < 15) return { nd: 'Con tan pocas páginas no hace falta' };
      if (!d.red.sitemap.falta) return { nd: 'El servidor no deja comprobarlo' };
      return { v: 0, ev: `Enlaza a ${p.enlaces.internos.length} páginas y no hay sitemap donde se busca siempre ni en robots.txt.` };
    },
  },
  {
    id: 'google.apartados', area: 'google', peso: 4, esfuerzo: 'rápido',
    criterio: 'El texto va en apartados con título',
    titulo: 'El texto no tiene apartados',
    porque: 'Sin títulos, ni Google ni la gente que lee por encima se hacen una idea.',
    arreglo: 'Marcar cada parte con un título (h2) que diga de qué va.',
    medir(d) {
      const p = P(d); if (!p) return { nd: SIN };
      if (p.texto.palabras < 200) return { nd: 'Hay poco texto para partirlo' };
      const n = p.estructura.encabezados.filter((h) => h.n === 2 || h.n === 3).length;
      return { v: gradual(-n, -Math.min(3, Math.floor(p.texto.palabras / 150)), 0), ...(n && { titulo: 'El texto tiene pocos apartados' }), ev: `${pl(n, 'título', 'títulos')} para ${p.texto.palabras} palabras.` };
    },
  },
  {
    id: 'google.dentro', area: 'google', peso: 7, esfuerzo: 'rápido',
    criterio: 'Cada página tiene su título y su descripción',
    titulo: 'Las páginas de dentro no se presentan',
    porque: 'Cada una es una oportunidad de salir en Google por algo distinto.',
    arreglo: 'Un título y una descripción propios para cada página.',
    medir(d) {
      const p = (d.dentro || []).filter((x) => x.dom), yo = P(d); if (!yo || !p.length) return { nd: 'No se abrió ninguna otra página' };
      const veces = (k) => p.concat({ dom: yo }).reduce((a, x) => { const t = x.dom.cabecera[k]; if (t) a[t] = (a[t] || 0) + 1; return a; }, {}), vt = veces('titulo'), vd = veces('descripcion');
      const mal = p.map((x) => { const c = x.dom.cabecera; return [rutaCorta(x.url), !c.titulo ? 'sin título' : vt[c.titulo] > 1 ? 'título repetido' : !c.descripcion ? 'sin descripción' : vd[c.descripcion] > 1 ? 'descripción repetida' : '', !c.titulo || vt[c.titulo] > 1 ? 1 : 0.6]; }).filter(([, y]) => y);
      return mal.length ? { v: 1 - mal.reduce((a, x) => a + x[2], 0) / p.length, ev: `${mal.length} de ${p.length}: ${lista(mal.map(([u, y]) => `${u} (${y})`))}.` } : { v: 1, ev: `Las ${p.length} revisadas lo tienen.` };
    },
  },
  {
    id: 'google.gemela', area: 'google', peso: 4, esfuerzo: 'rápido',
    criterio: 'Con www y sin www es la misma web',
    titulo: 'Con www y sin www son dos webs',
    porque: 'Google las ve como dos copias y reparte el mérito entre ambas.',
    arreglo: 'Elegir una y mandar la otra a ella.',
    medir(d) {
      const g = d.sitio?.gemela; if (!g || g.estado === 'nd') return { nd: 'No se pudo comprobar' };
      if (g.estado === 'bien') return { v: 1, ev: `${g.otra} lleva a la buena.` };
      if (g.estado === 'no-existe') return { v: 0.3, titulo: `Escrita como ${g.otra} no se abre`, ev: 'Esa dirección no lleva a ningún sitio.' };
      if (g.estado === 'certificado') return { v: 0, titulo: `Escrita como ${g.otra} da un aviso de peligro`, ev: 'El certificado no cubre esa dirección.' };
      return P(d)?.cabecera.canonical ? { v: 0.6, ev: `${g.otra} abre una copia, aunque avisa a Google de cuál es la buena.` } : { v: 0, ev: `${g.otra} abre una copia entera de la web.` };
    },
  },
  {
    id: 'google.error404', area: 'google', peso: 3, esfuerzo: 'rápido',
    criterio: 'Lo que no existe da error',
    titulo: 'Las páginas que no existen dicen que sí',
    porque: 'Google guarda direcciones que no llevan a nada.',
    arreglo: 'Que el servidor conteste 404 cuando la página no exista.',
    medir(d) { const x = d.sitio?.error404; if (!x) return { nd: 'No se pudo comprobar' }; return [404, 410].includes(x.estado) ? { v: 1, ev: `Contesta ${x.estado}.` } : x.estado === 200 ? { v: x.portada ? 0.4 : 0, ev: x.portada ? 'Una dirección inventada lleva a la portada.' : 'Una dirección inventada contesta como si existiera.' } : { nd: `Contesta ${x.estado}` }; },
  },
  {
    id: 'google.vagos', area: 'google', peso: 3, esfuerzo: 'rápido',
    criterio: 'Los enlaces dicen adónde van',
    titulo: 'Enlaces que solo dicen «leer más»',
    porque: 'Ni Google ni quien usa un lector de pantalla saben qué hay detrás.',
    arreglo: 'Que el enlace diga lo que se va a encontrar: «Ver la carta», «Tarifas 2027».',
    medir(d) { const e = P(d)?.enlaces; if (!e) return { nd: SIN }; const n = e.vagos.length; return !e.conTexto ? { nd: 'No hay enlaces con texto' } : { v: gradual(n, 1, 9), ev: n ? `${n}: ${lista([...new Set(e.vagos.map((x) => `«${x.t}»`))])}.` : 'Ninguno.', marcas: enMovil(e.vagos) }; },
  },
  {
    id: 'google.direcciones', area: 'google', peso: 2, esfuerzo: 'medio',
    criterio: 'Las direcciones se entienden',
    titulo: 'Direcciones con códigos en vez de palabras',
    porque: '«?p=132» no dice nada, ni a Google ni a quien la recibe.',
    arreglo: 'Activar las direcciones con palabras y mandar ahí las antiguas.',
    medir(d) { const e = P(d)?.enlaces; if (!e) return { nd: SIN }; return e.internos.length < 3 ? { nd: 'Tiene muy pocas páginas' } : { v: gradual(e.conCodigo / e.internos.length, 0.05, 0.6), ev: e.conCodigo ? `${e.conCodigo} de los enlaces llevan códigos.` : 'Todas con palabras.' }; },
  },
  {
    id: 'google.preferida', area: 'google', peso: 2, esfuerzo: 'rápido',
    criterio: 'Dice cuál es su dirección buena',
    titulo: 'No dice cuál es su dirección buena',
    porque: 'La misma página se abre con varias direcciones, y Google elige a su aire.',
    arreglo: 'Añadir la etiqueta canonical en cada página.',
    medir(d) { const p = P(d); return !p || DE_PRUEBAS.test(d.host) ? { nd: SIN } : p.cabecera.canonical ? { v: 1, ev: p.cabecera.canonical } : { v: 0, ev: 'No lleva la etiqueta canonical.' }; },
  },
  {
    id: 'google.otra', area: 'google', peso: 0,
    criterio: 'No le dice a Google que mire otra web',
    medir(d) {
      const p = P(d); if (!p?.cabecera.canonical || DE_PRUEBAS.test(d.host)) return { nd: 'No declara dirección preferida, y no pasa nada' };
      const quitar = (h) => h.replace(/^www\./, '');
      let otra; try { otra = new URL(p.cabecera.canonical, p.url).hostname; } catch { return { nd: 'La dirección preferida está mal escrita' }; }
      return quitar(otra) === quitar(new URL(p.url).hostname) ? { v: 1, ev: p.cabecera.canonical } : { titulo: 'Manda a Google a otra web', duda: `Le dice a Google que la buena es ${otra}. Si no es a propósito, esta no saldrá.`, ev: p.cabecera.canonical };
    },
  },

  // ───────────── PARA TODOS (accesibilidad, medida con axe-core) ─────────────
  {
    id: 'todos.contraste', area: 'accesibilidad', peso: 15, esfuerzo: 'rápido',
    criterio: 'El texto se distingue del fondo',
    titulo: 'Textos que casi no se ven',
    porque: 'Al sol, en pantallas malas o con la vista cansada no hay quien los lea.',
    arreglo: 'Oscurecer el texto o aclarar el fondo.',
    medir: (d) => conAxe(d, ['color-contrast'], (r) => {
      const n = totalAxe(r), total = n + (d.axe.pasan['color-contrast'] || 0);
      return n ? { v: gradual(n / Math.max(total, 1), 0.01, 0.3), ev: `${n} de ${total} textos medidos no llegan al contraste mínimo${r[0].nodos[0]?.t ? `: «${r[0].nodos[0].t}»` : ''}.`, marcas: cajasAxe(r) } : { v: 1, ev: 'Todos los que se pueden medir se distinguen.' };
    }),
  },
  {
    id: 'todos.fotos', area: 'accesibilidad', peso: 12, esfuerzo: 'rápido',
    criterio: 'Las fotos llevan descripción',
    titulo: 'Fotos sin descripción',
    porque: 'Quien no ve no sabe qué hay, y Google tampoco.',
    arreglo: 'Describir cada foto en pocas palabras. Si es de adorno, marcarla como tal.',
    medir: (d) => conAxe(d, ['image-alt', 'input-image-alt', 'svg-img-alt', 'role-img-alt', 'area-alt'], (r) => {
      const n = totalAxe(r), total = n + (d.axe.pasan['image-alt'] || 0);
      if (!total) return { nd: 'No hay fotos en la portada' };
      return n ? { v: gradual(n / total, 0, 0.5), ev: `${n} de ${total} no dicen qué enseñan.`, marcas: cajasAxe(r) } : { v: 1, ev: `Las ${total} la llevan.` };
    }),
  },
  {
    id: 'todos.botones', area: 'accesibilidad', peso: 14, esfuerzo: 'rápido',
    criterio: 'Botones y enlaces dicen para qué son',
    titulo: 'Botones sin nombre',
    porque: 'Son iconos sueltos: un lector de pantalla solo dice «botón».',
    arreglo: 'Ponerles un nombre, aunque no se vea (aria-label).',
    medir: (d) => conAxe(d, ['link-name', 'button-name', 'input-button-name', 'aria-command-name'], (r) => {
      const n = totalAxe(r);
      return n ? { v: gradual(n, 0, 6), ev: `${pl(n, 'botón o enlace no tiene', 'botones o enlaces no tienen')} nombre.`, marcas: cajasAxe(r) } : { v: 1, ev: 'Todos lo dicen.' };
    }),
  },
  {
    id: 'todos.campos', area: 'accesibilidad', peso: 10, esfuerzo: 'rápido',
    criterio: 'Los campos dicen qué hay que escribir',
    titulo: 'Campos sin etiqueta',
    porque: 'Quien usa un lector de pantalla no sabe si va el nombre o el teléfono.',
    arreglo: 'Asociar una etiqueta a cada campo.',
    medir: (d) => conAxe(d, ['label', 'select-name', 'aria-input-field-name'], (r) => {
      const n = totalAxe(r), total = n + (d.axe.pasan.label || 0) + (d.axe.pasan['select-name'] || 0);
      if (!total) return { nd: 'No hay formularios en la portada' };
      return n ? { v: gradual(n / total, 0, 0.6), ev: `${n} de ${total} campos no lo dicen.`, marcas: cajasAxe(r) } : { v: 1, ev: 'Todos lo dicen.' };
    }),
  },
  {
    id: 'todos.zoom', area: 'accesibilidad', peso: 6, esfuerzo: 'rápido',
    criterio: 'Deja ampliar con los dedos',
    titulo: 'No deja ampliar con los dedos',
    porque: 'Quien no ve bien se queda sin poder leer.',
    arreglo: 'Quitar el bloqueo (user-scalable=no o maximum-scale) de la página.',
    medir(d) { const p = M(d); if (!p) return { nd: SIN }; return p.zoomBloqueado ? { v: 0, ev: `«${p.cabecera.viewport}»` } : { v: 1, ev: 'Sí.' }; },
  },
  {
    id: 'todos.idioma', area: 'accesibilidad', peso: 5, esfuerzo: 'rápido',
    criterio: 'Dice en qué idioma está',
    titulo: 'No dice en qué idioma está',
    porque: 'Los lectores de pantalla la leen con otro acento y los traductores se lían.',
    arreglo: 'Añadir lang="es", o el idioma que toque, a la página.',
    medir: (d) => conAxe(d, ['html-has-lang', 'html-lang-valid'], (r) => {
      if (r.length) return { v: 0, ev: 'La página no lo declara, o lo declara mal.' };
      const dice = P(d).cabecera.lang.slice(0, 2).toLowerCase(), es = P(d).texto.idioma, NOMBRE = { es: 'español', en: 'inglés' };
      if (es && NOMBRE[dice] && es !== dice) return { v: 0.1, titulo: 'Dice que está en otro idioma', ev: `Declara ${NOMBRE[dice]} y el texto está en ${NOMBRE[es]}.` };
      return { v: 1, ev: `«${P(d).cabecera.lang}»` };
    }),
  },
  {
    id: 'todos.foco', area: 'accesibilidad', peso: 9, esfuerzo: 'rápido',
    criterio: 'Con el teclado se ve por dónde vas',
    titulo: 'Con el teclado no se ve por dónde vas',
    porque: 'Quien no puede usar el ratón se mueve a ciegas.',
    arreglo: 'Marcar con un borde claro lo que está elegido (:focus-visible).',
    medir(d) {
      const t = d.esc?.teclado?.filter((x) => x.aLaVista); if (!t || t.length < 3) return { nd: 'No se pudo recorrer con el teclado' };
      const mal = t.filter((x) => !x.seNota);
      return { v: gradual(mal.length / t.length, 0.05, 0.8), ev: mal.length ? `En ${mal.length} de ${t.length} pasos no cambia nada en pantalla.` : `${t.length} pasos con el tabulador, y siempre se ve.`, marcas: enOrdenador(mal) };
    },
  },
  {
    id: 'todos.escondido', area: 'accesibilidad', peso: 5, esfuerzo: 'medio',
    criterio: 'El teclado no pasa por cosas escondidas',
    titulo: 'El teclado se pierde en cosas escondidas',
    porque: 'Se pulsa el tabulador y no pasa nada, porque está en un menú cerrado.',
    arreglo: 'Sacar del recorrido lo que no se ve (inert o display: none).',
    medir(d) {
      const t = d.esc?.teclado; if (!t || t.length < 3) return { nd: 'No se pudo recorrer con el teclado' };
      const mal = t.filter((x) => !x.aLaVista);
      return { v: gradual(mal.length, 1, 9), ev: mal.length ? `${mal.length} de ${t.length} pasos caen en algo que no se ve: ${lista(mal.map((x) => `«${x.t}»`), 2)}.` : 'Solo pasa por lo que se ve.' };
    },
  },
  {
    id: 'todos.falsos', area: 'accesibilidad', peso: 5, esfuerzo: 'medio',
    criterio: 'Todo lo que se pulsa se puede usar con teclado',
    titulo: 'Botones que solo funcionan con ratón',
    porque: 'Están hechos con piezas que el teclado se salta.',
    arreglo: 'Usar botones y enlaces de verdad.',
    medir(d) { const x = P(d)?.falsosBotones; return !x ? { nd: SIN } : x.length ? { v: gradual(x.length, 0, 5), ev: `${x.length}: ${lista(x.map((y) => `«${y.t}»`), 2)}.`, marcas: enMovil(x) } : { v: 1, ev: 'Sí.' }; },
  },
  {
    id: 'todos.titulares', area: 'accesibilidad', peso: 5, esfuerzo: 'rápido',
    criterio: 'Los títulos van en orden',
    titulo: 'Los títulos van desordenados',
    porque: 'Quien usa lector de pantalla salta de título en título, y se pierde.',
    arreglo: 'Uno principal y los demás por niveles, sin saltarse ninguno ni dejarlos vacíos.',
    medir: deAxe(AXE_TITULARES, 5, (n) => pl(n, 'problema', 'problemas'), 'En orden.'),
  },
  {
    id: 'todos.partes', area: 'accesibilidad', peso: 4, esfuerzo: 'rápido',
    criterio: 'Las partes de la página están marcadas',
    titulo: 'No se distinguen las partes de la página',
    porque: 'No hay forma de saltarse el menú e ir al contenido.',
    arreglo: 'Marcar cabecera, contenido y pie, y añadir un «Saltar al contenido».',
    medir: deAxe(AXE_ESTRUCTURA, 12, (n) => pl(n, 'trozo suelto', 'trozos sueltos'), 'Bien marcadas.'),
  },
  {
    id: 'todos.aria', area: 'accesibilidad', peso: 7, esfuerzo: 'medio',
    criterio: 'Las ayudas para lectores de pantalla están bien puestas',
    titulo: 'Las ayudas para lectores de pantalla están mal puestas',
    porque: 'Mal puestas confunden más que si no estuvieran.',
    arreglo: 'Corregir o quitar esos atributos (aria).',
    medir(d) { if (!d.axe) return { nd: d.axeMotivo || SIN }; const x = d.axe.reglas.filter((y) => esAria(y.id)), n = totalAxe(x); return n ? { v: gradual(n, 0, 8), ev: `${n}: ${lista(x.map(enLlano), 2)}.`, marcas: cajasAxe(x) } : { v: 1, ev: 'Sí.' }; },
  },
  {
    id: 'todos.listas', area: 'accesibilidad', peso: 2, esfuerzo: 'rápido',
    criterio: 'Las listas son listas',
    titulo: 'Las listas están mal montadas',
    porque: 'Un lector de pantalla no puede decir cuántas cosas hay.',
    arreglo: 'Dentro de una lista, solo elementos de lista.',
    medir: deAxe(AXE_LISTAS, 5, (n) => pl(n, 'fallo', 'fallos'), 'Sí.'),
  },
  {
    id: 'todos.marcos', area: 'accesibilidad', peso: 2, esfuerzo: 'rápido',
    criterio: 'Mapas y vídeos incrustados tienen nombre',
    titulo: 'Mapas o vídeos incrustados sin nombre',
    porque: 'El lector de pantalla solo dice «marco».',
    arreglo: 'Ponerles un título: «Mapa de cómo llegar».',
    medir: (d) => (P(d) && !P(d).iframes.length ? { nd: 'No hay nada incrustado' } : deAxe(AXE_MARCOS, 3, (n) => pl(n, 'sin nombre', 'sin nombre'), 'Sí.')(d)),
  },
  {
    id: 'todos.movimiento', area: 'accesibilidad', peso: 4, esfuerzo: 'rápido',
    criterio: 'Respeta a quien pide menos movimiento',
    titulo: 'No para de moverse aunque se lo pidas',
    porque: 'A mucha gente el movimiento constante le marea.',
    arreglo: 'Parar las animaciones cuando el sistema lo pide (prefers-reduced-motion).',
    medir(d) { const x = d.mov?.noPara; return !d.mov?.ok || !x ? { nd: SIN } : x.length ? { v: gradual(x.length, 0, 3), ev: `${pl(x.length, 'animación sigue', 'animaciones siguen')} sin parar.`, marcas: enMovil(x) } : { v: 1, ev: 'Se queda quieta.' }; },
  },
  {
    id: 'todos.dentro', area: 'accesibilidad', peso: 6, esfuerzo: 'medio',
    criterio: 'Las páginas de dentro tampoco ponen barreras',
    titulo: 'Más barreras en las páginas de dentro',
    porque: 'De nada sirve arreglar solo la portada.',
    arreglo: 'Corregirlas en la plantilla: suelen repetirse en todas.',
    medir(d) {
      const p = (d.dentro || []).filter((x) => x.barreras); if (!p.length || !d.axe) return { nd: 'No se abrió ninguna otra página' };
      const portada = new Set(d.axe.reglas.map((x) => x.id)), nuevas = new Map();
      for (const x of p) for (const b of x.barreras) if (!portada.has(b.id)) nuevas.set(b.id, `${enLlano(b)} (${rutaCorta(x.url)})`);
      return nuevas.size ? { v: gradual(nuevas.size, 0, 4), ev: `Que no salen en la portada: ${lista([...nuevas.values()], 3)}.` } : { v: 1, ev: `Nada nuevo en ${pl(p.length, 'página', 'páginas')}.` };
    },
  },
  {
    id: 'todos.otras', area: 'accesibilidad', peso: 12, esfuerzo: 'medio',
    criterio: 'Sin otras barreras graves',
    titulo: 'Otras barreras para personas con discapacidad',
    porque: 'Complican usar la web con teclado o con lector de pantalla.',
    arreglo: 'Suelen ser cambios pequeños en el código: están en los detalles.',
    medir(d) {
      if (!d.axe) return { nd: d.axeMotivo || SIN };
      const r = d.axe.reglas.filter((x) => ['critical', 'serious'].includes(x.impacto) && ![...AXE_PROPIAS, ...AXE_TITULARES, ...AXE_ESTRUCTURA, ...AXE_LISTAS, ...AXE_MARCOS].includes(x.id) && !esAria(x.id));
      return r.length ? { v: gradual(r.length, 0, 4), ev: `Hay ${lista(r.map((x) => `${enLlano(x)} (${x.n})`), 4)}.`, marcas: cajasAxe(r) } : { v: 1, ev: 'Ninguna.' };
    },
  },

  // ───────────── SEGURIDAD ─────────────
  {
    id: 'seg.https', area: 'seguridad', peso: 20, esfuerzo: 'rápido',
    criterio: 'La conexión es segura (https)',
    titulo: 'Sale «No es seguro» junto a la dirección',
    porque: 'Justo antes de llamar o rellenar un formulario, eso echa a cualquiera.',
    arreglo: 'Activar el certificado, que es gratis en casi todos los alojamientos, y mandar ahí todas las visitas.',
    medir(d) {
      if (DE_PRUEBAS.test(d.host)) return { nd: 'Es una dirección de pruebas' };
      if (d.red.certificadoInvalido) return { v: 0, titulo: 'El certificado de seguridad está mal', ev: d.red.certificadoInvalido };
      if (!d.red.https && !d.red.hayHttps) return { v: 0, ev: `Se abre sin cifrar: ${d.red.final}` };
      if (!d.red.https || d.red.redirigeHttp === 'no') return { v: 0.5, titulo: 'Se puede entrar sin conexión segura', ev: 'Tiene https, pero quien entra por http se queda en la versión no segura.' };
      return { v: 1, ev: 'Siempre abre por https.' };
    },
  },
  {
    id: 'seg.permiso', area: 'seguridad', peso: 12, esfuerzo: 'medio',
    criterio: 'No sigue a nadie sin permiso',
    titulo: 'Sigue al visitante antes de pedirle permiso',
    porque: 'La ley obliga a preguntar antes. Es de lo que más se multa en España.',
    arreglo: 'Que los programas de medir y de anuncios no arranquen hasta que se acepte.',
    medir: deLaLey((d) => {
      const c = d.mov?.ok ? d.mov.espian : d.esc?.espian; if (!c) return { nd: SIN };
      if (!c.length) return { v: 1, ev: 'Nada más entrar no deja ninguna cookie de seguimiento.' };
      const quien = [...new Set(c.map((x) => DE_QUIEN.find(([re]) => re.test(x.n))?.[1] || x.de))];
      return { v: 0, ev: `Sin tocar nada ya hay ${pl(c.length, 'cookie', 'cookies')} de ${lista(quien)}: ${lista(c.map((x) => x.n), 4)}.` };
    }),
  },
  {
    id: 'seg.rechazar', area: 'seguridad', peso: 6, esfuerzo: 'rápido',
    criterio: 'Rechazar las cookies es tan fácil como aceptarlas',
    titulo: 'El aviso de cookies no deja rechazar',
    porque: 'La Agencia de Protección de Datos exige los dos botones juntos.',
    arreglo: 'Añadir «Rechazar» al lado de «Aceptar», igual de visible.',
    medir: deLaLey((d) => {
      const a = d.mov?.entrada?.aviso; if (!a) return { nd: 'No se ha visto ningún aviso de cookies' };
      return a.rechaza ? { v: 1, ev: 'Tiene los dos botones.' } : { v: 0, ev: `Solo ofrece: ${lista(a.botones.map((b) => `«${b}»`), 4)}.`, marcas: enMovil([a]) };
    }),
  },
  {
    id: 'seg.legal', area: 'seguridad', peso: 8, esfuerzo: 'rápido',
    criterio: 'Tiene los textos legales',
    titulo: 'Faltan los textos legales',
    porque: 'En España son obligatorios para un negocio, y puede haber multa.',
    arreglo: 'Aviso legal, privacidad y, si hay cookies que no sean técnicas, su política.',
    medir: negocio((d, c) => {
      if (!europea(d)) return { nd: 'No parece una web española' };
      const falta = [!hay(c.avisoLegal) && 'el aviso legal', !hay(c.privacidad) && 'la política de privacidad'].filter(Boolean);
      return falta.length === 2 ? { v: 0, ev: `Ningún enlace a aviso legal ni a privacidad en ${pl(c.paginasRevisadas.length, 'página', 'páginas')}.` } : falta.length ? { v: 0.6, titulo: 'Falta un texto legal', ev: `No se ve ningún enlace a ${falta[0]}.` } : { v: 1, ev: 'Aviso legal y privacidad enlazados.' };
    }),
  },
  {
    id: 'seg.formularios', area: 'seguridad', peso: 6, esfuerzo: 'rápido',
    criterio: 'Los formularios tratan bien los datos',
    titulo: 'El formulario no dice qué hace con los datos',
    porque: 'Hay que decirlo ahí mismo, antes de enviar.',
    arreglo: 'Una frase y un enlace a la política de privacidad, junto al botón.',
    medir(d) {
      const f = [P(d), ...(d.dentro || []).map((x) => x.dom)].filter(Boolean).flatMap((x, i) => x.formularios.map((y) => ({ ...y, i })));
      const malos = f.filter((x) => x.inseguro);
      if (malos.length) return { v: 0, titulo: 'Un formulario manda los datos sin cifrar', ev: 'Los envía por http: cualquiera en la misma red puede leerlos.', marcas: enMovil(malos.filter((x) => !x.i)) };
      const c = f.filter((x) => x.contacto); if (!c.length || !europea(d)) return { nd: 'No hay formularios de contacto' };
      const sin = c.filter((x) => !x.privacidad);
      return sin.length ? { v: 0.3, ev: `${pl(sin.length, 'formulario pide', 'formularios piden')} datos sin mencionar la privacidad.`, marcas: enMovil(sin.filter((x) => !x.i)) } : { v: 1, ev: 'Lo dicen junto al botón.' };
    },
  },
  {
    id: 'seg.mezcla', area: 'seguridad', peso: 6, esfuerzo: 'rápido',
    criterio: 'Todo lo que carga es seguro',
    titulo: 'Mezcla piezas seguras con otras que no lo son',
    porque: 'El navegador las bloquea o quita el candado.',
    arreglo: 'Cambiar esas direcciones de http a https.',
    medir: conArchivos((a, d) => { if (!d.red.https) return { nd: 'La web entera va sin https' }; const f = a.filter((x) => x.url.startsWith('http:')); return f.length ? { v: 0, ev: `${pl(f.length, 'archivo', 'archivos')} por http: ${lista(f.map((x) => archivo(x.url)), 2)}.` } : { v: 1, ev: 'Todo por https.' }; }),
  },
  {
    id: 'seg.librerias', area: 'seguridad', peso: 6, esfuerzo: 'medio',
    criterio: 'Sus piezas no tienen agujeros conocidos',
    titulo: 'Usa piezas con agujeros conocidos',
    porque: 'Están publicados: cualquiera sabe cómo aprovecharlos.',
    arreglo: 'Actualizarlas a la última versión.',
    medir(d) {
      const l = P(d)?.legado; if (!l) return { nd: SIN };
      const x = [l.jquery && antes(l.jquery, '3.5.0') && `jQuery ${l.jquery} (arreglado en la 3.5)`, l.bootstrap && (antes(l.bootstrap, '3.4.1') || (!antes(l.bootstrap, '4.0.0') && antes(l.bootstrap, '4.3.1'))) && `Bootstrap ${l.bootstrap}`].filter(Boolean);
      return x.length ? { v: x.length > 1 ? 0 : 0.2, ev: `${x.join(' y ')}.` } : { v: 1, ev: l.jquery || l.bootstrap ? 'Las que se reconocen están al día.' : 'No se reconoce ninguna antigua.' };
    },
  },
  {
    id: 'seg.php', area: 'seguridad', peso: 7, esfuerzo: 'medio',
    criterio: 'El servidor está al día',
    titulo: 'El servidor usa una versión sin soporte',
    porque: 'Ya no recibe arreglos de seguridad.',
    arreglo: 'Subir la versión de PHP desde el panel del alojamiento, probándola antes.',
    medir(d) {
      const v = /PHP\/(\d+)\.(\d+)(?:\.\d+)?/i.exec(`${d.red.cabeceras['x-powered-by'] || ''} ${d.red.cabeceras.server || ''}`); if (!v) return { nd: 'No dice qué versión usa, y hace bien' };
      const fin = PHP[`${v[1]}.${v[2]}`], pasada = fin ? Date.now() > Date.parse(fin) : antes(`${v[1]}.${v[2]}`, '8.1');
      return pasada ? { v: antes(`${v[1]}.${v[2]}`, '8.0') ? 0 : 0.3, ev: `${v[0]}${fin ? `, sin soporte desde ${fin.slice(0, 4)}` : ', sin soporte oficial desde hace años'}.` } : { v: 1, ev: v[0] };
    },
  },
  {
    id: 'seg.chivato', area: 'seguridad', peso: 3, esfuerzo: 'rápido',
    criterio: 'No va contando con qué está hecha',
    titulo: 'Va contando qué versiones usa',
    porque: 'Le ahorra trabajo a quien busque por dónde entrar.',
    arreglo: 'Quitar la versión de las cabeceras y de la página.',
    medir(d) {
      const c = d.red.cabeceras, x = [c.server, c['x-powered-by'], c['x-aspnet-version'] && `ASP.NET ${c['x-aspnet-version']}`, P(d)?.cabecera.generador].filter((y) => y && /\d+\.\d+/.test(y));
      return { v: gradual(x.length, 0, 2), ev: x.length ? `Dice: ${lista(x.map((y) => `«${y.slice(0, 50)}»`), 3)}.` : 'No dice ninguna versión.' };
    },
  },
  {
    id: 'seg.siempre', area: 'seguridad', peso: 4, esfuerzo: 'rápido',
    criterio: 'Obliga a entrar siempre por https',
    titulo: 'No obliga a entrar por https',
    porque: 'La primera visita se puede interceptar en una wifi pública.',
    arreglo: 'Añadir la cabecera Strict-Transport-Security.',
    medir(d) { if (!d.red.https || DE_PRUEBAS.test(d.host)) return { nd: 'La web entera va sin https' }; const h = d.red.cabeceras['strict-transport-security'], dias = Number(/max-age=(\d+)/.exec(h || '')?.[1] || 0) / 86400; return { v: gradual(-dias, -180, 0), ...(dias && { titulo: 'Obliga a entrar por https, pero pocos días' }), ev: dias ? `Durante ${pl(Math.round(dias), 'día', 'días')} (bien: seis meses o más).` : 'Falta la cabecera.' }; },
  },
  {
    id: 'seg.escudos', area: 'seguridad', peso: 5, esfuerzo: 'rápido',
    criterio: 'Lleva puestas las protecciones del navegador',
    titulo: 'Le faltan las protecciones del navegador',
    porque: 'Evitan que otra web la meta dentro de la suya o le cuele programas.',
    arreglo: 'Añadir esas cabeceras en el servidor.',
    medir(d) {
      if (DE_PRUEBAS.test(d.host) || d.red.estado >= 400) return { nd: 'No se pudo comprobar' };
      const c = d.red.cabeceras, csp = c['content-security-policy'] || '';
      const falta = [!/script-src|default-src/i.test(csp) && 'qué programas puede cargar', !c['x-frame-options'] && !/frame-ancestors/i.test(csp) && 'quién puede meterla en otra web', !/nosniff/i.test(c['x-content-type-options'] || '') && 'no adivinar tipos de archivo', !c['referrer-policy'] && 'qué datos pasa a otras webs'].filter(Boolean);
      return { v: 1 - falta.length / 4, ev: falta.length ? `${falta.length === 1 ? 'Falta' : 'Faltan'} ${falta.length} de 4: ${lista(falta, 4)}.` : 'Las cuatro.' };
    },
  },
  {
    id: 'seg.caduca', area: 'seguridad', peso: 5, esfuerzo: 'rápido',
    criterio: 'El certificado está al día',
    titulo: 'El certificado está a punto de caducar',
    porque: 'Ese día la web mostrará un aviso de peligro a todo el mundo.',
    arreglo: 'Renovarlo y dejar la renovación automática.',
    medir(d) { const c = d.sitio?.certificado; if (!c || !Number.isFinite(c.dias)) return { nd: 'No se pudo comprobar' }; return { v: gradual(-c.dias, -10, -2), ev: `Le quedan ${pl(Math.max(0, c.dias), 'día', 'días')}.` }; },
  },
  {
    id: 'seg.correo', area: 'seguridad', peso: 5, esfuerzo: 'rápido',
    criterio: 'Nadie puede escribir haciéndose pasar por ella',
    titulo: 'Se pueden mandar correos en su nombre',
    porque: 'Cualquiera puede enviar una factura falsa que parece suya. Y los suyos acaban en spam.',
    arreglo: 'Añadir al dominio las fichas SPF y DMARC. Las da el proveedor del correo.',
    medir(d) {
      const c = d.sitio?.correo; if (!c) return { nd: 'El dominio no tiene correo' };
      const v = (c.spf ? 0.5 : 0) + (c.dmarc ? (c.dmarc === 'none' ? 0.3 : 0.5) : 0);
      return { v, ...(v >= 0.5 && { titulo: 'Su correo está protegido a medias' }), ev: `${c.dominio}: ${c.spf ? 'tiene' : 'le falta'} SPF y ${!c.dmarc ? 'le falta DMARC' : c.dmarc === 'none' ? 'su DMARC solo mira, no bloquea' : 'tiene DMARC'}.` };
    },
  },

  // ───────────── CONTACTO (solo negocios) ─────────────
  {
    id: 'contacto.directo', area: 'contacto', peso: 14, esfuerzo: 'rápido',
    criterio: 'Se puede contactar desde la portada',
    titulo: 'Desde la portada no se puede contactar',
    porque: 'Quien ya se ha decidido tiene que ponerse a buscar cómo.',
    arreglo: 'Un botón a la vista: llamar, WhatsApp, reservar o escribir.',
    medir: negocio((d, c) => {
      const vias = [['llamar', c.telClicable], ['WhatsApp', c.whatsappEnlace], ['reservar', c.reserva], ['formulario', c.formulario], ['correo', c.correoEnlace]];
      const dentro = vias.filter(([, s]) => s.interiores.length).map(([n]) => n), aqui = vias.filter(([, s]) => s.inicio).map(([n]) => n);
      if (aqui.length) return { v: 1, ev: `En la portada: ${aqui.join(', ')}.` };
      if (dentro.length) return { v: 0.5, ev: `Solo en otras páginas: ${dentro.join(', ')}.` };
      return { v: 0, titulo: 'No hay forma de contactar', ev: `Ni teléfono pulsable, ni WhatsApp, ni reserva, ni formulario, ni correo en ${c.paginasRevisadas.length === 1 ? 'la portada' : `${c.paginasRevisadas.length} páginas`}.` };
    }),
  },
  {
    id: 'contacto.llamar', area: 'contacto', peso: 8, esfuerzo: 'rápido',
    criterio: 'El teléfono se pulsa y llama',
    titulo: 'El teléfono no se puede pulsar',
    porque: 'En el móvil hay que copiarlo o aprendérselo.',
    arreglo: 'Convertir el número en un enlace para llamar.',
    medir: negocio((d, c) => {
      if (hay(c.telClicable)) return { v: 1, ev: 'Se pulsa y llama.' };
      const t = (M(d)?.texto.telefonos || []).filter((x) => x.seguro);
      return t.length ? { v: 0, ev: `${t[0].t} está escrito como texto normal.`, marcas: enMovil(t) } : { nd: 'No hay ningún teléfono escrito en la portada' };
    }),
  },
  {
    id: 'contacto.vista', area: 'contacto', peso: 9, esfuerzo: 'rápido',
    criterio: 'En el móvil se puede contactar sin bajar',
    titulo: 'Para contactar hay que bajar',
    porque: 'La mitad de la gente no pasa de la primera pantalla.',
    arreglo: 'Un botón de llamar, reservar o escribir arriba, siempre a mano.',
    medir: negocio((d) => {
      const c = M(d)?.ctas; if (!c) return { nd: SIN };
      if (!c.length) return { nd: 'No hay ningún botón de contacto' };
      const arriba = c.filter((x) => x.pliegue);
      return arriba.length ? { v: 1, ev: `A la vista: ${lista(arriba.map((x) => `«${x.t}»`), 2)}.` } : { v: 0, ev: `El primero, «${c[0].t}», está más abajo.` };
    }),
  },
  {
    id: 'contacto.llegar', area: 'contacto', peso: 4, esfuerzo: 'rápido',
    criterio: 'La dirección lleva a un mapa',
    titulo: 'La dirección no lleva a un mapa',
    porque: 'Hay que copiarla y buscarla a mano.',
    arreglo: 'Un enlace «Cómo llegar» que abra el mapa del móvil.',
    medir: negocio((d, c) => (!hay(c.direccion) || !CALLE.test(c.direccion.valor) ? { nd: 'No se ha encontrado ninguna calle' } : hay(c.mapa) ? { v: 1, ev: 'Tiene mapa o enlace.' } : { v: 0, ev: `Pone «${String(c.direccion.valor).slice(0, 60)}», sin mapa ni enlace.` })),
  },
  {
    id: 'contacto.correo', area: 'contacto', peso: 3, esfuerzo: 'rápido',
    criterio: 'El correo se pulsa y escribe',
    titulo: 'El correo no se puede pulsar',
    porque: 'Hay que copiarlo letra a letra.',
    arreglo: 'Convertirlo en un enlace para escribir.',
    medir: negocio((d, c) => {
      if (hay(c.correoEnlace)) return { v: 1, ev: 'Se pulsa y abre el correo.' };
      const t = P(d).texto.correos; return t.length ? { v: 0, ev: `${t[0].t} está escrito como texto normal.`, marcas: enMovil(t) } : { nd: 'No hay ningún correo escrito' };
    }),
  },
  {
    id: 'contacto.gratis', area: 'contacto', peso: 3, esfuerzo: 'rápido',
    criterio: 'El correo es del negocio',
    titulo: 'Usa un correo gratuito',
    porque: 'Con dominio propio, un Gmail o un Hotmail resta confianza.',
    arreglo: 'Crear uno con el dominio: hola@negocio.es.',
    medir: negocio((d) => {
      const p = [P(d), ...(d.dentro || []).map((x) => x.dom)].filter(Boolean), c = [...new Set(p.flatMap((x) => [...x.enlaces.correo, ...x.texto.correos.map((y) => y.t)]))].filter((x) => x.includes('@'));
      if (!c.length) return { nd: 'No hay ningún correo escrito' };
      const g = c.filter((x) => /@(gmail|googlemail|hotmail|outlook|yahoo|live|msn|telefonica|terra|icloud)\./i.test(x));
      return g.length === c.length ? { v: 0, ev: `${g[0]}` } : { v: 1, ev: c.find((x) => !g.includes(x)) };
    }),
  },
  {
    id: 'contacto.largo', area: 'contacto', peso: 2, esfuerzo: 'rápido',
    criterio: 'El formulario es corto',
    titulo: 'El formulario es demasiado largo',
    porque: 'Cada casilla de más es gente que lo deja a medias.',
    arreglo: 'Nombre, cómo contestarle y el mensaje. El resto, después.',
    medir: negocio((d) => { const f = [P(d), ...(d.dentro || []).map((x) => x.dom)].filter(Boolean).flatMap((x) => x.formularios).filter((x) => x.contacto); if (!f.length) return { nd: 'No hay formulario de contacto' }; const n = Math.max(...f.map((x) => x.campos)); return { v: gradual(n, 6, 14), ev: `${n} casillas.` }; }),
  },
  {
    id: 'contacto.aldia', area: 'contacto', peso: 4, esfuerzo: 'rápido',
    criterio: 'Parece al día',
    titulo: 'Parece abandonada',
    porque: 'Con un año antiguo en el pie, uno duda de si siguen abiertos.',
    arreglo: 'Actualizar el año del pie y repasar que todo siga vigente.',
    medir: negocio((d, c) => {
      if (!c.anioCopyright) return { nd: 'No hay ningún año en el pie' };
      const años = c.anioActual - c.anioCopyright;
      return { v: gradual(años, 1, 5), ev: `En el pie pone ${c.anioCopyright}.` };
    }),
  },
  {
    id: 'contacto.encontrar', area: 'contacto', peso: 0,
    criterio: 'Dice dónde está y cuándo abre',
    medir: negocio((d, c) => {
      const falta = [!hay(c.telefono) && 'el teléfono', !hay(c.direccion) && 'la dirección', !hay(c.horario) && 'el horario'].filter(Boolean);
      return falta.length ? { titulo: 'Falta por encontrar algún dato', duda: `No encuentro ${falta.join(', ').replace(/, ([^,]*)$/, ' ni $1')}. Puede estar dentro de una foto, o puede que falte.`, ev: `Mirado en ${lista(c.paginasRevisadas, 4)}.` } : { v: 1, ev: 'Teléfono, dirección y horario.' };
    }),
  },
  {
    id: 'contacto.ideas', area: 'contacto', peso: 0,
    criterio: 'WhatsApp y opiniones de clientes',
    medir: negocio((d, c) => {
      const falta = [!hay(c.whatsappEnlace) && 'botón de WhatsApp', !hay(c.testimonios) && 'opiniones de clientes'].filter(Boolean);
      return falta.length ? { titulo: 'Le vendría bien algo más', duda: `No veo ${falta.join(' ni ')}. No es ningún fallo, pero a un negocio pequeño le suele venir bien.`, ev: '' } : { v: 1, ev: 'Tiene las dos cosas.' };
    }),
  },
];

const GENERICO = /^(home|inicio|index|portada|principal|bienvenid[oa]s?|welcome|untitled|sin t[ií]tulo|mi sitio|my site|p[aá]gina (principal|de inicio)|nueva p[aá]gina|vite \+ \w+|react app|create next app|document)\s*[|·–-]?\s*$/i;
const NOMBRE_TIPO = { image: 'las fotos', script: 'los programas', stylesheet: 'los estilos', font: 'las letras', document: 'el HTML', media: 'los vídeos', xhr: 'los datos', fetch: 'los datos', other: 'otros archivos' };
const archivo = (url) => { try { const n = decodeURIComponent(new URL(url).pathname.split('/').pop()) || new URL(url).hostname; return n.length > 34 ? `${n.slice(0, 20)}…${n.slice(-10)}` : n; } catch { return String(url).slice(0, 34); } };
function rutaCorta(url) { try { const u = new URL(url); return (u.pathname + u.search).slice(0, 60); } catch { return String(url).slice(0, 60); } }

/** Desde aquí hacia arriba no se enseña como fallo, pero lo que le falte hasta 1 también resta. */
const CASI_BIEN = 0.9;

/** Aplica todos los criterios a lo que se ha medido. */
export function evaluar(d) {
  return REGLAS.map((r) => {
    let m;
    try { m = r.medir(d); } catch (e) { m = { nd: 'No se pudo comprobar: ' + String(e.message).slice(0, 100) }; }
    if (Number.isNaN(m.v)) m = { nd: 'No se pudo comprobar' };
    const estado = m.nd !== undefined ? 'sin-medir' : m.duda !== undefined ? 'duda' : m.v >= CASI_BIEN ? 'bien' : 'fallo';
    const v = estado === 'bien' || estado === 'fallo' ? Math.round(m.v * 100) / 100 : null;
    return {
      id: r.id, area: r.area, peso: r.peso, esfuerzo: r.esfuerzo, criterio: r.criterio, estado, v,
      titulo: m.titulo || r.titulo || r.criterio, porque: r.porque || '', arreglo: r.arreglo || '',
      evidencia: m.nd ?? m.ev ?? '', duda: m.duda || '',
      grave: estado === 'fallo' && r.peso >= 7 && r.peso * (1 - m.v) >= 6,
      marcas: estado === 'fallo' || estado === 'duda' ? (m.marcas || []).slice(0, 12) : [],
    };
  });
}
