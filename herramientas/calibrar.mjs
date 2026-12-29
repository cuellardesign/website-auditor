// Mide muchas webs reales y guarda con qué se compara la nota (motor/escala.json).
//
//   node herramientas/calibrar.mjs lista.txt trabajo.jsonl [--a-la-vez 3]     mide sin velocidad
//   node herramientas/calibrar.mjs lista.txt trabajo.jsonl --velocidad        añade la velocidad, de una en una
//   node herramientas/calibrar.mjs --cerrar trabajo.jsonl                     escribe la escala
//
// En la escala solo quedan números sueltos y ordenados: ni nombres ni direcciones.
//
// Muchas webs pequeñas comparten alojamiento. Visitarlas seguidas parece un ataque y acaban bloqueando
// tu conexión, así que de cada red se miden dos como mucho, separadas, y si una bloquea no se vuelve.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import dns from 'node:dns/promises';

const args = process.argv.slice(2);
const sueltos = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--a-la-vez');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'calibrar-'));
process.env.AUDITOR_INFORMES = tmp;
const { auditar } = await import('../motor/auditar.mjs');
const { medirLighthouse } = await import('../motor/lighthouse.mjs');
const { enCrudo, aNota, general } = await import('../motor/puntuacion.mjs');
const { evaluar, ORDEN } = await import('../motor/reglas.mjs');

const leer = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const POR_RED = 2, DESCANSO = 4 * 60_000;

/** Devuelve la siguiente web cuya red está descansada, o cuánto falta para que lo esté alguna. */
async function reparto(webs) {
  const cola = await Promise.all(webs.map(async (web) => ({ web, red: (await dns.lookup(new URL(web).hostname, { family: 4 }).catch(() => ({ address: web }))).address.split('.').slice(0, 3).join('.') })));
  const redes = new Map();
  const de = (x) => redes.get(x.red) || redes.set(x.red, { veces: 0, libre: 0 }).get(x.red);
  return {
    async siguiente() {
      for (;;) {
        for (let i = cola.length - 1; i >= 0; i--) if (de(cola[i]).veces >= POR_RED) cola.splice(i, 1);
        if (!cola.length) return null;
        const i = cola.findIndex((x) => de(x).libre <= Date.now());
        if (i >= 0) { const [x] = cola.splice(i, 1); Object.assign(de(x), { veces: de(x).veces + 1, libre: Infinity }); return x; }
        await espera(1000);
      }
    },
    suelta(x, vetada) { Object.assign(de(x), vetada ? { veces: Infinity } : { libre: Date.now() + DESCANSO }); },
  };
}

/** Se guarda lo medido, no la nota: si cambia un criterio, basta con volver a cerrar la escala. */
async function medir(lista, trabajo) {
  const hechas = new Set(leer(trabajo).map((x) => x.web));
  const turno = await reparto(lista.filter((w) => !hechas.has(w)));
  const aLaVez = Number(args[args.indexOf('--a-la-vez') + 1]) || 3;
  const una = async (x) => {
    const { web } = x;
    let fila;
    try {
      const { auditoria: a, medido } = await auditar(web, { velocidad: false });
      for (const p of medido.dentro) if (p.dom) p.dom.texto.muestra = ''; // ya se han mirado, y son megas
      fila = { web, final: a.url.final, estado: a.estado, medido };
    } catch (e) { fila = { web, estado: 'error', motivo: String(e.message).slice(0, 160) }; }
    fs.appendFileSync(trabajo, JSON.stringify(fila) + '\n');
    turno.suelta(x, /cortafuegos|bloque/.test(fila.motivo || '') || fila.estado === 'bloqueada');
    console.log(`${fila.estado.padEnd(10)} ${web}`);
  };
  await Promise.all(Array.from({ length: aLaVez }, async () => { for (let x; (x = await turno.siguiente());) await una(x); }));
}

/** La velocidad va aparte y de una en una: dos a la vez se estorbarían y saldrían más lentas de lo que son. */
async function velocidad(lista, trabajo) {
  const archivo = trabajo.replace(/\.jsonl$/, '-velocidad.jsonl');
  const filas = new Map(leer(trabajo).map((x) => [x.web, x])), hechas = new Set(leer(archivo).map((x) => x.web));
  const turno = await reparto(lista.filter((w) => filas.get(w)?.estado === 'completa' && !hechas.has(w)));
  for (let x; (x = await turno.siguiente());) {
    const { web } = x;
    const lh = await medirLighthouse(filas.get(web).final, tmp);
    turno.suelta(x);
    fs.appendFileSync(archivo, JSON.stringify({ web, lh }) + '\n');
    console.log(`${lh.ok ? String(lh.nota).padStart(3) : ' --'} ${web}`);
  }
}

/** De lo medido a la escala: lo que cumple la web del medio en cada apartado, y las notas que sacan todas con eso. */
function cerrar(trabajo) {
  const lh = new Map(leer(trabajo.replace(/\.jsonl$/, '-velocidad.jsonl')).map((x) => [x.web, x.lh]));
  const webs = leer(trabajo).filter((x) => x.estado === 'completa').map((f) => { const criterios = evaluar({ ...f.medido, lh: lh.get(f.web) || f.medido.lh }); return { criterios, crudo: enCrudo(criterios) }; });
  const ordenadas = (a) => a.filter((x) => x !== null).sort((x, y) => x - y), grave = (c) => c.some((x) => x.grave);
  const medio = Object.fromEntries(ORDEN.flatMap((k) => { const f = ordenadas(webs.map((w) => w.crudo[k])); return f.length >= 20 ? [[k, Math.round(f[Math.floor(f.length / 2)] * 1000) / 1000]] : []; }));
  const notas = webs.map((w) => Object.fromEntries(ORDEN.map((k) => [k, aNota(w.crudo[k], medio[k], grave(w.criterios.filter((c) => c.area === k)))])));
  const filas = Object.fromEntries(ORDEN.map((k) => [k, ordenadas(notas.map((n) => n[k]))]));
  // A la general solo entran las webs con velocidad: sin ella no se comparan iguales con iguales.
  const con = webs.map((w, i) => (notas[i].velocidad === null ? null : general(notas[i], grave(w.criterios))));
  filas.global = ordenadas(con.filter((x) => x !== null).length >= 20 ? con : webs.map((w, i) => general(notas[i], grave(w.criterios))));
  const destino = path.join(import.meta.dirname, '..', 'motor', 'escala.json');
  fs.writeFileSync(destino, JSON.stringify({ fecha: new Date().toISOString().slice(0, 10), webs: webs.length, medio, notas: filas }) + '\n');
  const q = (f, p) => f[Math.floor(p * (f.length - 1))];
  console.log(`Escala con ${webs.length} webs.`);
  for (const [k, f] of Object.entries(filas)) if (f.length) console.log(`${k.padEnd(14)} ${String(f.length).padStart(3)} webs · cumple la del medio ${medio[k] ?? '–'} · notas: ${[0, 0.1, 0.25, 0.5, 0.75, 0.9, 1].map((p) => q(f, p)).join('  ')}`);
}

try {
  if (args.includes('--cerrar')) cerrar(sueltos[0]);
  else {
    const lista = fs.readFileSync(sueltos[0], 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    await (args.includes('--velocidad') ? velocidad : medir)(lista, sueltos[1]);
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
