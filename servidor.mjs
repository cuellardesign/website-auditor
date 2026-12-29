// Auditor de webs · servidor local.
// Solo escucha en tu ordenador (127.0.0.1). Sirve la aplicación, lanza las auditorías
// (que necesitan Node y Chrome: desde una página web normal lo impediría CORS) y guarda
// cada informe en la carpeta informes/.
// Uso: doble clic en auditor.bat, o `node servidor.mjs`.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { exec, execFile } from 'node:child_process';
import { RAIZ, disponibilidad } from './motor/deps.mjs';
import { validarUrl } from './motor/url.mjs';
import { auditar, leer, guardar, listar, carpetaDe, conclusiones, ErrorAuditoria, INFORMES, PASOS } from './motor/auditar.mjs';
import { aPdf } from './motor/navegador.mjs';
import { firma } from './motor/informe.mjs';
import { ORDEN, AREAS } from './motor/reglas.mjs';
import { oportunidad, cargarEscala } from './motor/puntuacion.mjs';

const PUERTO = Number(process.env.PORT || process.env.PUERTO || 4868);
const APP = path.join(RAIZ, 'app');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.ico': 'image/x-icon' };

/** La app enseña textos sacados de webs ajenas: aunque uno se colara como código, no se ejecutaría. */
const SEGURA = "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

let trabajo = null; // solo una auditoría a la vez: Chrome y Lighthouse compiten por la máquina y falsearían las medidas

function enviar(res, codigo, cuerpo, tipo = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(codigo, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}

function leerCuerpo(req) {
  return new Promise((ok, mal) => {
    const trozos = []; let total = 0;
    req.on('data', (c) => { total += c.length; if (total > 200_000) { mal(new ErrorAuditoria('Petición demasiado grande')); req.destroy(); } else trozos.push(c); });
    req.on('end', () => { try { ok(trozos.length ? JSON.parse(Buffer.concat(trozos).toString('utf8')) : {}); } catch { mal(new ErrorAuditoria('La petición no es JSON válido')); } });
    req.on('error', mal);
  });
}

/** Lo que enseña la app de una auditoría guardada. */
function vistaInforme(id) {
  const { auditoria: a, ajustes } = leer(id);
  const c = conclusiones(a.criterios, ajustes.descartados);
  const { notas: filas, webs } = cargarEscala();
  return {
    id, fecha: a.fecha, url: a.url.final, host: a.url.host, negocio: ajustes.negocio, notas: ajustes.notas, estado: a.estado, motivo: a.motivo,
    vistas: a.vistas, cabecera: a.cabecera, aspecto: a.aspecto, velocidad: a.velocidad, peso: a.peso, tecnologia: a.tecnologia, paginas: a.paginas, probados: a.probados || 0, hechas: a.criterios.filter((x) => !['sin-medir'].includes(x.estado)).length,
    global: c.notas.global, areas: ORDEN.map((k) => ({ clave: k, nombre: AREAS[k].nombre, que: AREAS[k].que, ...c.notas[k] })),
    escala: { webs, filas }, resumen: c.resumen, oportunidad: oportunidad(c.notas, c.fallos),
    fallos: c.fallos.map((f) => ({ ...f, areaNombre: AREAS[f.area].nombre })),
    quitados: a.criterios.filter((x) => ajustes.descartados.includes(x.id)).map(({ id: cual, titulo }) => ({ id: cual, titulo })),
    dudas: c.dudas, bien: c.bien, sinMedir: c.sinMedir.filter((x) => !ajustes.descartados.includes(x.id)),
  };
}

function servirEstatico(res, base, relativa, extra = {}) {
  const archivo = path.join(base, path.normalize(relativa).replace(/^[\\/]+/, ''));
  if (!archivo.startsWith(base + path.sep) || !fs.existsSync(archivo) || !fs.statSync(archivo).isFile()) return enviar(res, 404, { error: 'No existe' });
  enviar(res, 200, fs.readFileSync(archivo), TIPOS[path.extname(archivo).toLowerCase()] || 'application/octet-stream', extra);
}

const nombreArchivo = (negocio, ext) => `auditoria-web-${String(negocio).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'informe'}.${ext}`;

const servidor = http.createServer(async (req, res) => {
  const host = (req.headers.host || '').split(':')[0];
  if (host !== '127.0.0.1' && host !== 'localhost') return enviar(res, 403, { error: 'Solo local' });
  let url, ruta;
  try { url = new URL(req.url, `http://${req.headers.host}`); ruta = decodeURIComponent(url.pathname); } catch { return enviar(res, 400, { error: 'Dirección mal escrita' }); }
  const id = url.searchParams.get('id') || '';
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const origen = req.headers.origin || '';
    if (origen && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origen)) return enviar(res, 403, { error: 'Origen no permitido' });
  }

  try {
    if (req.method === 'GET' && ruta === '/api/estado') return enviar(res, 200, { herramientas: disponibilidad(), ocupado: trabajo?.estado === 'en-curso', escala: { webs: cargarEscala().webs, fila: cargarEscala().notas.global } });

    if (req.method === 'POST' && ruta === '/api/auditar') {
      const b = await leerCuerpo(req);
      const v = validarUrl(b.url);
      if (!v.ok) return enviar(res, 400, { error: v.error });
      if (trabajo?.estado === 'en-curso') return enviar(res, 409, { error: 'Ya hay una auditoría en marcha. Espera a que termine.' });
      const t = { url: v.url, estado: 'en-curso', error: null, informe: null, adelanto: null, inicio: Date.now(), pasos: PASOS.map(([pid, nombre]) => ({ id: pid, nombre, estado: 'pendiente', detalle: '' })) };
      trabajo = t;
      auditar(b.url, {
        velocidad: b.velocidad !== false,
        negocio: String(b.negocio || '').slice(0, 120),
        alMedir: ({ id: cual, vistas, criterios }) => {
          t.adelanto = { id: cual, vistas, fallos: criterios.filter((x) => x.estado === 'fallo').map(({ id: fid, titulo, grave, marcas }) => ({ id: fid, titulo, grave, marcas: marcas.slice(0, 3) })) };
        },
        alAvanzar: ({ paso, estado, detalle }) => { const p = t.pasos.find((x) => x.id === paso); if (p) { p.estado = estado; p.detalle = detalle || ''; } },
      }).then((r) => { t.estado = 'hecho'; t.informe = r.id; })
        .catch((e) => { t.estado = 'error'; t.error = e instanceof ErrorAuditoria ? e.message : 'Error inesperado: ' + String(e.message || e).split('\n')[0]; if (!(e instanceof ErrorAuditoria)) console.error(e); });
      return enviar(res, 202, { ok: true });
    }
    if (req.method === 'GET' && ruta === '/api/trabajo') return enviar(res, 200, trabajo ? { ...trabajo, segundos: Math.round((Date.now() - trabajo.inicio) / 1000) } : { estado: 'ninguno' });

    if (req.method === 'GET' && ruta === '/api/informes') return enviar(res, 200, { informes: listar() });
    if (req.method === 'GET' && ruta === '/api/informe') return enviar(res, 200, vistaInforme(id));
    if (req.method === 'PUT' && ruta === '/api/informe') {
      const b = await leerCuerpo(req);
      const { carpeta, auditoria } = leer(id);
      guardar(carpeta, auditoria, b);
      return enviar(res, 200, vistaInforme(id));
    }
    if (req.method === 'DELETE' && ruta === '/api/informe') {
      const carpeta = carpetaDe(id);
      fs.rmSync(carpeta, { recursive: true, force: true });
      const padre = path.dirname(carpeta);
      if (padre !== INFORMES && fs.readdirSync(padre).length === 0) fs.rmdirSync(padre);
      return enviar(res, 200, { ok: true });
    }
    if (req.method === 'POST' && ruta === '/api/pdf') {
      const { carpeta, ajustes } = leer(id);
      const pdf = path.join(carpeta, 'informe.pdf');
      await aPdf(path.join(carpeta, 'informe.html'), pdf, `${firma()} · Auditoría web de ${ajustes.negocio}`);
      return enviar(res, 200, { ok: true });
    }
    if (req.method === 'POST' && ruta === '/api/carpeta') {
      execFile('explorer.exe', [carpetaDe(id)], () => {}); // explorer devuelve código 1 aunque abra bien
      return enviar(res, 200, { ok: true });
    }

    if (req.method === 'GET' && ruta.startsWith('/informes/')) {
      const m = /^\/informes\/([a-z0-9._-]+\/\d{4}-\d{2}-\d{2}_\d{6})\/(informe\.html|informe\.pdf|(?:escritorio|movil)(?:-\d)?\.jpg)$/.exec(ruta);
      if (!m) return enviar(res, 404, { error: 'No existe' });
      // Las capturas de la que se está auditando se piden antes de que esté guardada.
      const carpeta = trabajo?.adelanto?.id === m[1] ? path.join(INFORMES, ...m[1].split('/')) : carpetaDe(m[1]);
      if (m[2].endsWith('.jpg')) return servirEstatico(res, carpeta, m[2], { 'Cache-Control': 'private, max-age=31536000, immutable' });
      const extra = {};
      if (url.searchParams.has('descargar')) extra['Content-Disposition'] = `attachment; filename="${nombreArchivo(leer(m[1]).ajustes.negocio, m[2].split('.')[1])}"`;
      return servirEstatico(res, carpeta, m[2], extra);
    }

    if (req.method === 'GET' || req.method === 'HEAD') return servirEstatico(res, APP, ruta === '/' ? 'index.html' : ruta, { 'Content-Security-Policy': SEGURA, ...(ruta.endsWith('.woff2') && { 'Cache-Control': 'private, max-age=86400' }) });
    enviar(res, 405, { error: 'Método no permitido' });
  } catch (e) {
    if (e instanceof ErrorAuditoria) return enviar(res, 400, { error: e.message });
    console.error(e);
    enviar(res, 500, { error: String(e.message || e).split('\n')[0] });
  }
});

servidor.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.log(`El auditor ya está abierto en http://127.0.0.1:${PUERTO} (lo abro en el navegador).`);
    if (!process.env.SIN_NAVEGADOR) exec(`start "" "http://127.0.0.1:${PUERTO}"`);
    setTimeout(() => process.exit(0), 500);
  } else throw e;
});

servidor.listen(PUERTO, '127.0.0.1', () => {
  const dir = `http://127.0.0.1:${PUERTO}`;
  const h = disponibilidad();
  console.log(`Auditor abierto en ${dir}`);
  console.log(`Informes en: ${INFORMES}`);
  if (!h.navegador || !h.lighthouse || !h.axe) console.log('AVISO: faltan herramientas. Abre una terminal en esta carpeta y escribe: npm install');
  console.log('Cierra esta ventana para apagarlo.');
  if (!process.env.SIN_NAVEGADOR) exec(`start "" "${dir}"`);
});
