// La velocidad la mide Lighthouse, la herramienta de Google: un móvil normal con 4G lenta.
// Una sola carga puede salir mal por casualidad, así que un mal resultado se repite
// y se queda la mejor de las dos: ante la duda, a favor de la web.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { cliLighthouse } from './deps.mjs';

const METRICAS = { lcp: 'largest-contentful-paint', fcp: 'first-contentful-paint', tbt: 'total-blocking-time', cls: 'cumulative-layout-shift', si: 'speed-index' };
/** La que Lighthouse considera «bien» (verde). Por debajo se mide otra vez. */
const NOTA_BUENA = 90;
const TOPE_MS = 150_000;

function lanzar(cli, url, salida) {
  return new Promise((ok) => {
    const h = spawn(process.execPath, [cli, url, '--output=json', `--output-path=${salida}`, '--quiet', '--only-categories=performance', '--locale=es', '--chrome-flags=--headless=new --ignore-certificate-errors'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let texto = '';
    h.stdout.on('data', (d) => (texto += d));
    h.stderr.on('data', (d) => (texto += d));
    const reloj = setTimeout(() => { h.kill(); ok('ha tardado demasiado'); }, TOPE_MS);
    h.on('close', () => { clearTimeout(reloj); ok(texto); });
    h.on('error', (e) => { clearTimeout(reloj); ok(String(e.message)); });
  });
}

async function medirUnaVez(cli, url, carpeta) {
  const salida = path.join(carpeta, 'lighthouse.json');
  const texto = await lanzar(cli, url, salida);
  if (!fs.existsSync(salida)) return { ok: false, motivo: 'Lighthouse no pudo medir la velocidad: ' + (texto.split('\n').filter((l) => l.trim()).pop() || 'sin respuesta').slice(0, 200) };
  let j;
  try { j = JSON.parse(fs.readFileSync(salida, 'utf8')); } finally { fs.rmSync(salida, { force: true }); }
  if (j.runtimeError?.code && j.runtimeError.code !== 'NO_ERROR') return { ok: false, motivo: 'Lighthouse no pudo medir la velocidad: ' + String(j.runtimeError.message || j.runtimeError.code).slice(0, 200) };
  const nota = j.categories?.performance?.score;
  if (nota == null) return { ok: false, motivo: 'Lighthouse no llegó a ver la página pintada' };
  const metricas = {};
  for (const [k, id] of Object.entries(METRICAS)) {
    const a = j.audits?.[id];
    if (typeof a?.numericValue === 'number' && a.score != null) metricas[k] = { valor: a.numericValue, nota: a.score };
  }
  return { ok: true, version: j.lighthouseVersion, nota: Math.round(nota * 100), metricas };
}

export async function medirLighthouse(url, carpeta, { alRepetir = () => {} } = {}) {
  const cli = cliLighthouse();
  if (!cli) return { ok: false, motivo: 'Falta Lighthouse: escribe «npm install» en la carpeta del auditor' };
  const primera = await medirUnaVez(cli, url, carpeta);
  if (primera.ok && primera.nota >= NOTA_BUENA) return { ...primera, medidas: 1 };
  alRepetir();
  const segunda = await medirUnaVez(cli, url, carpeta);
  const buenas = [primera, segunda].filter((m) => m.ok).sort((a, b) => b.nota - a.nota);
  return buenas.length ? { ...buenas[0], medidas: buenas.length } : primera;
}
