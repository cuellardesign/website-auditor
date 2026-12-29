// El auditor desde la terminal:
//
//   node auditar.mjs www.negocio.es
//     --nombre "Panadería Ejemplo"   el nombre que sale en el informe
//     --sin-velocidad                más rápido, pero sin medir lo que tarda en cargar
//     --paginas 0                    cuántas páginas de dentro mirar (de 0 a 8; por defecto 6)
//     --pdf                          saca también el informe en PDF
//     --abrir                        abre el informe al terminar
//
// Todo queda en informes/<web>/<fecha>/.
import path from 'node:path';
import { execFile } from 'node:child_process';
import { auditar, conclusiones, ErrorAuditoria, PASOS } from './motor/auditar.mjs';
import { aPdf } from './motor/navegador.mjs';
import { firma } from './motor/informe.mjs';
import { AREAS, ORDEN } from './motor/reglas.mjs';

const CON_VALOR = ['--nombre', '--paginas'];
const args = process.argv.slice(2);
const puesta = (n) => args.includes(`--${n}`);
const valor = (n) => (puesta(n) ? args[args.indexOf(`--${n}`) + 1] : undefined);
const url = args.find((a, i) => !a.startsWith('--') && !CON_VALOR.includes(args[i - 1]));
if (!url) {
  console.log('Uso: node auditar.mjs www.negocio.es [--nombre "Negocio"] [--sin-velocidad] [--paginas 6] [--pdf] [--abrir]');
  process.exit(2);
}

const nota = (n) => (n === null ? ' – ' : n.toFixed(1).replace('.', ','));
const paginas = Number(valor('paginas') ?? 6);
const nombres = Object.fromEntries(PASOS), dichas = new Set();
try {
  const { carpeta, auditoria } = await auditar(url, {
    velocidad: !puesta('sin-velocidad'),
    paginas: Number.isFinite(paginas) ? Math.max(0, Math.min(8, paginas)) : 6,
    negocio: valor('nombre') || '',
    alAvanzar: ({ paso, estado, detalle }) => {
      const linea = `  ${nombres[paso]}${estado === 'fallo' ? ': no se ha podido' : estado === 'omitido' ? ': me lo salto' : ''}${detalle ? ` (${detalle})` : ''}`;
      if (estado === 'en-curso' || dichas.has(linea)) return;
      dichas.add(linea);
      console.log(linea);
    },
  });
  const c = conclusiones(auditoria.criterios);
  console.log(`\n${auditoria.negocio}: ${nota(c.notas.global.nota).trim()}`);
  console.log(auditoria.estado === 'bloqueada' ? auditoria.motivo : c.resumen.join(' '));
  for (const area of ORDEN) {
    const suyos = c.fallos.filter((f) => f.area === area);
    console.log(`\n${nota(c.notas[area].nota)}  ${AREAS[area].nombre}`);
    for (const f of suyos) console.log(`     ${f.grave ? '!' : '-'} ${f.titulo}. ${f.evidencia}`);
  }
  const html = path.join(carpeta, 'informe.html');
  console.log(`\nInforme: ${html}`);
  if (puesta('pdf')) {
    const pdf = path.join(carpeta, 'informe.pdf');
    await aPdf(html, pdf, `${firma()} · Auditoría web de ${auditoria.negocio}`);
    console.log(`PDF:     ${pdf}`);
  }
  if (puesta('abrir')) execFile('explorer.exe', [html], () => {});
} catch (e) {
  if (!(e instanceof ErrorAuditoria)) throw e;
  console.error(`\n${e.message}`);
  process.exit(1);
}
