// Auditorías enteras de cuatro webs de prueba servidas en este ordenador, sin medir la velocidad.
//   mala         una web de hace veinte años          → tiene que salir cada fallo
//   descuidada   una plantilla a medio hacer          → lo mismo, con los fallos de ahora
//   buena        un negocio con todo en su sitio      → no puede salir ninguno
//   trampas      cosas que parecen fallos y no lo son → no puede salir ninguno
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { disponibilidad } from '../motor/deps.mjs';

const TIPOS = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.js': 'text/javascript' };
const servir = (raiz) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    let f = path.join(raiz, decodeURIComponent(req.url.split('?')[0]));
    if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
    if (!f.startsWith(raiz) || !fs.existsSync(f)) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>404</h1>'); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' });
    res.end(fs.readFileSync(f));
  }).listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, cerrar: () => { s.closeAllConnections(); s.close(); } }));
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auditor-prueba-'));
process.env.AUDITOR_INFORMES = tmp;
const { auditar, conclusiones, leer, guardar } = await import('../motor/auditar.mjs');

const opciones = { skip: !disponibilidad().navegador && 'falta playwright-core (npm install)', timeout: 120_000 };
const probar = async (cual, negocio = '') => {
  const web = await servir(path.join(import.meta.dirname, 'fixtures', cual));
  try {
    const r = await auditar(web.url, { velocidad: false, negocio });
    return { ...r, ...conclusiones(r.auditoria.criterios), de: (id) => r.auditoria.criterios.find((c) => c.id === id) };
  } finally { web.cerrar(); }
};
const deben = (r, ids) => { const falta = ids.filter((id) => r.de(id)?.estado !== 'fallo').map((id) => `${id} (${r.de(id)?.estado}: ${r.de(id)?.evidencia})`); assert.deepEqual(falta, []); };

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('las cuatro webs de prueba', { ...opciones, concurrency: 2 }, async (t) => {
  await Promise.all([
    t.test('mala: sale cada fallo', opciones, async () => {
      const r = await probar('mala', 'Peluquería Ejemplo');
      deben(r, ['uso.movil', 'uso.letra', 'uso.apretados', 'uso.fotosRotas', 'uso.enlacesRotos', 'dis.anticuada', 'uso.errores', 'google.titulo', 'google.descripcion', 'google.compartir', 'google.texto', 'google.datos', 'todos.contraste', 'todos.fotos', 'todos.idioma', 'todos.titulares', 'contacto.llamar', 'contacto.aldia', 'dis.letra', 'dis.aire', 'dis.fotos', 'dis.marca']);
      assert.equal(r.de('uso.desborde').estado, 'sin-medir', 'encogida no se sale: no hay nada que medir');
      assert.ok(r.notas.global.nota < 3, `la nota es ${r.notas.global.nota}`);

      // Quitar un fallo a mano sube la nota y queda guardado.
      const { auditoria } = leer(r.id);
      const g = guardar(r.carpeta, auditoria, { negocio: 'Taller <b>Prueba</b>', notas: '', descartados: ['todos.idioma', 'no.existe'] });
      assert.deepEqual(g.ajustes.descartados, ['todos.idioma']);
      assert.ok(g.conclusiones.notas.accesibilidad.crudo > r.notas.accesibilidad.crudo);
    }),
    t.test('descuidada: sale cada fallo', opciones, async () => {
      const r = await probar('descuidada', 'Reformas Ejemplo');
      deben(r, ['vel.pesadas', 'vel.grandes', 'vel.formatos', 'vel.abajo', 'vel.frenan', 'vel.cache', 'uso.estrecho', 'uso.tapado', 'uso.relleno', 'uso.redes', 'uso.llamar', 'uso.teclado', 'uso.dentro', 'google.titulo', 'google.vagos', 'google.direcciones', 'google.dentro', 'todos.foco', 'todos.escondido', 'todos.falsos', 'todos.titulares', 'todos.aria', 'todos.marcos', 'todos.movimiento', 'todos.dentro', 'seg.permiso', 'seg.rechazar', 'seg.formularios', 'dis.letra', 'dis.marca', 'dis.dentro']);
    }),
    ...['buena', 'trampas'].map((cual) => t.test(`${cual}: no sale ninguno`, opciones, async () => {
      const r = await probar(cual, cual === 'buena' ? 'Taller Ejemplo' : '');
      assert.deepEqual(r.fallos.map((f) => `${f.id}: ${f.evidencia}`), []);
      assert.ok(r.notas.uso.nota < 10, 'ni la mejor saca un 10');
    })),
  ]);
});
