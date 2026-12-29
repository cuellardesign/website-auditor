// Pruebas del auditor.  node --test tests/
// Aquí, las piezas sueltas. Las auditorías enteras de las webs de prueba están en webs.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validarUrl, nombreCarpeta } from '../motor/url.mjs';
import { aNota, general, mejorQue, puntuar, resumen } from '../motor/puntuacion.mjs';
import { ORDEN, REGLAS, evaluar } from '../motor/reglas.mjs';
import { palabrasDeHtml, detectarProteccion } from '../motor/red.mjs';
import { elegirPaginas } from '../motor/navegador.mjs';

test('validarUrl acepta direcciones normales y completa el esquema', () => {
  assert.deepEqual(validarUrl('panaderia.es'), { ok: true, url: 'https://panaderia.es/', host: 'panaderia.es', esquemaSupuesto: true, local: false });
  assert.equal(validarUrl('  HTTP://www.Negocio.com/carta?x=1#arriba ').url, 'http://www.negocio.com/carta?x=1');
  assert.equal(validarUrl('https://mañana.es').ok, true);
  assert.equal(validarUrl('localhost:4321').url, 'http://localhost:4321/');
  assert.equal(validarUrl('127.0.0.1:8080/x').url, 'http://127.0.0.1:8080/x');
});

test('validarUrl rechaza lo que no es una web, con un motivo', () => {
  for (const mala of ['', '   ', 'hola mundo', 'ftp://negocio.es', 'mailto:yo@negocio.es', 'yo@negocio.es', 'javascript:alert(1)', 'file:///C:/x.html', 'negocio', 'https://negocio', 'https://usuario:clave@negocio.es', 'https://nego_cio.es', 'https://negocio.c', 'https://999.1.1.1', 'http://']) {
    const r = validarUrl(mala);
    assert.equal(r.ok, false, `debería rechazar «${mala}»`);
    assert.ok(r.error.length > 10, `falta el motivo para «${mala}»`);
  }
});

test('nombreCarpeta no deja salir de la carpeta de informes', () => {
  assert.equal(nombreCarpeta('www.Negocio.es'), 'negocio.es');
  assert.ok(!/[\\/]/.test(nombreCarpeta('../../etc/passwd')));
});

test('palabrasDeHtml ignora scripts y estilos; detectarProteccion reconoce un reto de Cloudflare', () => {
  assert.equal(palabrasDeHtml('<html><head><style>p{color:red}</style></head><body><p>Hola mundo cruel</p><script>var x = "muchas palabras aqui dentro";</script></body></html>'), 3);
  assert.ok(detectarProteccion(403, { 'cf-mitigated': 'challenge' }, ''));
  assert.ok(detectarProteccion(200, {}, '<title>Just a moment...</title>'));
  assert.equal(detectarProteccion(200, {}, '<title>Panadería</title>'), null);
  // hay cortafuegos que bloquean con un «200, todo bien»
  assert.match(detectarProteccion(200, {}, '<title>Unauthorized Access</title><body>El firewall del servidor ha bloqueado tu IP</body>'), /cortafuegos/);
  assert.equal(detectarProteccion(200, {}, '<title>Seguridad informática</title><body>Instalamos tu firewall y bloqueamos los ataques.</body>'), null);
});

test('elegirPaginas prioriza contacto y servicios, y descarta legales y archivos', () => {
  const internos = ['/blog/entrada', '/aviso-legal', '/carta.pdf', '/servicios', '/contacto', '/quienes-somos', '/'].map((r) => ({ url: 'https://x.es' + r, texto: '' }));
  assert.deepEqual(elegirPaginas(internos, 'https://x.es/', 3), ['https://x.es/contacto', 'https://x.es/servicios', 'https://x.es/quienes-somos']);
});

test('un 5 es la web normal, un 10 no se pone nunca y un fallo importante quita el notable', () => {
  assert.equal(aNota(0.7, 0.7), 5);
  assert.ok(aNota(0.85, 0.7) > 7 && aNota(0.5, 0.7) < 3, 'cumplir más sube y cumplir menos baja');
  assert.equal(aNota(1, 0.7), 9.9);
  assert.equal(aNota(1, 0.7, true), 6.9);
  assert.ok(aNota(0.8, 0.3) < 8, 'que las demás sean malísimas no la hace buena');
  assert.ok(aNota(0.9, 0.99) > 5, 'ni un detalle la hunde donde casi todas cumplen');
  assert.equal(aNota(null, 0.7), null);
});

test('con poco medido no se da un sobresaliente', () => {
  const de = (medidos) => Array.from({ length: 10 }, (_, i) => ({ area: 'uso', peso: 1, v: i < medidos ? 1 : null, estado: i < medidos ? 'bien' : 'sin-medir' }));
  assert.equal(puntuar(de(10)).uso.nota, 9.9);
  assert.equal(puntuar(de(5)).uso.nota, 8);
  assert.equal(puntuar(de(4)).uso.nota, null);
});

test('la general es la media de los apartados, y nunca se gana a todas las webs', () => {
  const siete = Object.fromEntries(ORDEN.map((a) => [a, 7]));
  assert.equal(general(siete), 7);
  assert.ok(general({ ...siete, diseno: 1 }) < general({ ...siete, contacto: 1 }), 'el diseño pesa más que el contacto');
  assert.equal(general({ ...siete, velocidad: null }), 7, 'lo que no se mide no cuenta');
  assert.equal(general({ diseno: 9, uso: 9 }), null, 'con dos apartados no hay general');
  assert.equal(mejorQue(9.9, [1, 2, 3]), 99);
});

test('todos los criterios están completos y no se repiten', () => {
  assert.equal(new Set(REGLAS.map((r) => r.id)).size, REGLAS.length);
  for (const r of REGLAS) for (const k of ['area', 'criterio', 'titulo', 'porque', 'arreglo']) assert.ok(r[k] || r.peso === 0, `a ${r.id} le falta «${k}»`);
});

test('sin datos no hay fallos: lo que no se ha podido mirar no quita nota', () => {
  const vacio = { red: { cadena: [{ url: 'https://x.es/' }], cabeceras: {}, robots: { sitemaps: [] }, sitemap: {}, https: true, estado: null }, host: 'x.es', esc: null, mov: null, axe: null, lh: { ok: false, motivo: 'no' }, enlaces: null, fuera: null, sitio: null, com: null, dentro: [] };
  const deLaPagina = evaluar(vacio).filter((c) => !c.id.startsWith('seg.') && c.estado === 'fallo');
  assert.deepEqual(deLaPagina.map((c) => c.id), []);
  assert.equal(puntuar(evaluar(vacio)).uso.nota, null);
  assert.equal(resumen(puntuar([]), []).length, 1);
});

/** Pasa un solo criterio por unos datos inventados. */
const uno = (id, d) => REGLAS.find((r) => r.id === id).medir({ host: 'x.es', esc: null, mov: null, axe: null, sitio: null, ...d, red: { https: true, estado: 200, cabeceras: {}, cadena: [], ...d.red } });
test('seguridad: lo que se ve en las cabeceras y en el dominio', () => {
  assert.equal(uno('seg.siempre', {}).v, 0);
  assert.equal(uno('seg.siempre', { red: { cabeceras: { 'strict-transport-security': 'max-age=31536000' } } }).v, 1);
  assert.equal(uno('seg.escudos', {}).v, 0);
  assert.equal(uno('seg.escudos', { red: { cabeceras: { 'content-security-policy': "default-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' } } }).v, 1);
  assert.equal(uno('seg.php', { red: { cabeceras: { 'x-powered-by': 'PHP/5.6.40' } } }).v, 0);
  assert.equal(uno('seg.php', { red: { cabeceras: { 'x-powered-by': 'PHP/8.5.1' } } }).v, 1);
  assert.ok(uno('seg.php', {}).nd);
  assert.equal(uno('seg.caduca', { sitio: { certificado: { dias: 1 } } }).v, 0);
  assert.equal(uno('seg.caduca', { sitio: { certificado: { dias: 60 } } }).v, 1);
  assert.equal(uno('seg.correo', { sitio: { correo: { dominio: 'x.es', spf: false, dmarc: null } } }).v, 0);
  assert.equal(uno('seg.correo', { sitio: { correo: { dominio: 'x.es', spf: true, dmarc: 'reject' } } }).v, 1);
  assert.ok(uno('seg.correo', { sitio: { correo: null } }).nd, 'un dominio sin correo no tiene nada que proteger');
  assert.equal(uno('google.gemela', { sitio: { gemela: { otra: 'www.x.es', estado: 'bien' } } }).v, 1);
  assert.equal(uno('google.gemela', { sitio: { gemela: { otra: 'www.x.es', estado: 'certificado' } } }).v, 0);
  assert.ok(uno('google.gemela', { sitio: { gemela: { otra: 'www.x.es', estado: 'nd' } } }).nd);
});
