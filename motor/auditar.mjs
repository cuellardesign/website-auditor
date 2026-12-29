// Orquesta una auditoría completa y la deja guardada en informes/<dominio>/<fecha>/.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, disponibilidad } from './deps.mjs';
import { validarUrl, nombreCarpeta } from './url.mjs';
import { analizarRed, comprobarEnlaces, comprobarSitio } from './red.mjs';
import { analizarEnNavegador } from './navegador.mjs';
import { medirLighthouse } from './lighthouse.mjs';
import { analizarComercio, detectarTecnologia } from './comercial.mjs';
import { evaluar } from './reglas.mjs';
import { puntuar, fallos, resumen } from './puntuacion.mjs';
import { generarInforme } from './informe.mjs';

export const INFORMES = process.env.AUDITOR_INFORMES ? path.resolve(process.env.AUDITOR_INFORMES) : path.join(RAIZ, 'informes');
export const PASOS = [
  ['red', 'Llamo a la puerta'],
  ['escritorio', 'La miro en un ordenador'],
  ['movil', 'La miro en un móvil'],
  ['repaso', 'La miro otra vez, para no equivocarme'],
  ['interiores', 'Paso a otras páginas'],
  ['enlaces', 'Pruebo los enlaces'],
  ['velocidad', 'Cronometro lo que tarda'],
  ['informe', 'Pongo la nota'],
];

export class ErrorAuditoria extends Error {}

const sello = (d = new Date()) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };

/** Nombre del negocio para la portada, deducido de la web. Es una suposición: se puede cambiar en la aplicación. */
export function nombrePorDefecto(cabecera, host) {
  const limpio = host.replace(/^www\./, '');
  if (!cabecera) return limpio;
  const sitio = cabecera.ogSitio;
  if (sitio && sitio.length >= 3 && sitio.length <= 60) return sitio;
  const GENERICO = /^(inicio|home|index|portada|principal|bienvenid|welcome)/i;
  const partes = cabecera.titulo.split(/\s+[|·•–—-]\s+|\s*[|:]\s+/).map((s) => s.trim()).filter((s) => s.length >= 3 && s.length <= 50 && !GENERICO.test(s));
  if (!partes.length) return limpio;
  return partes.sort((a, b) => a.length - b.length)[0];
}

/** De una visita, lo justo para enseñar su captura. */
const vista = (v) => (v?.ok && v.captura ? { captura: v.captura, ancho: v.capturaAncho, alto: v.capturaAlto, resto: v.capturaResto, recortada: v.recortada } : null);

/** Notas, fallos y resumen a partir de los criterios (también tras quitar alguno a mano). */
export function conclusiones(criterios, descartados = []) {
  const vigentes = criterios.filter((c) => !(descartados.includes(c.id) && c.estado === 'fallo'));
  const notas = puntuar(vigentes), lista = fallos(vigentes);
  return {
    notas, fallos: lista, resumen: resumen(notas, lista),
    dudas: vigentes.filter((c) => c.estado === 'duda'),
    bien: vigentes.filter((c) => c.estado === 'bien'),
    sinMedir: vigentes.filter((c) => c.estado === 'sin-medir'),
  };
}

/**
 * Audita una web de principio a fin.
 * `alAvanzar` recibe cada paso; `alMedir`, lo que ya se sabe (capturas y fallos) en cuanto se sabe.
 */
export async function auditar(entrada, { velocidad = true, paginas = 6, negocio = '', alAvanzar = () => {}, alMedir = () => {} } = {}) {
  const t0 = Date.now();
  const paso = (id, estado, detalle = '') => alAvanzar({ paso: id, estado, detalle });
  const v = validarUrl(entrada);
  if (!v.ok) throw new ErrorAuditoria(v.error);

  // 1. Respuesta del servidor
  paso('red', 'en-curso');
  const { red, html } = await analizarRed(v.url, { esquemaSupuesto: v.esquemaSupuesto });
  if (red.error?.tipo === 'certificado') {
    red.certificadoInvalido = red.error.mensaje; red.error = null; red.https = red.final.startsWith('https://');
  } else if (red.error) {
    paso('red', 'fallo', red.error.mensaje);
    throw new ErrorAuditoria(`No se puede acceder a ${v.host}: ${red.error.mensaje}`);
  }
  paso('red', 'hecho', red.estado ? `Código ${red.estado}${red.cadena.length > 1 ? `, ${red.cadena.length - 1} redirección(es)` : ''}` : 'Certificado no válido');

  const { id, carpeta } = carpetaNueva(new URL(red.final).hostname);
  fs.mkdirSync(carpeta, { recursive: true });

  // Si el alojamiento ya ha dicho que no, no se insiste.
  if (/cortafuegos/.test(red.proteccion || '')) throw new ErrorAuditoria(`No se puede auditar ${v.host}: ${red.proteccion}. Suele durar unas horas; se puede pedir a su alojamiento que la quite.`);

  // 2. Navegador: ordenador, móvil y páginas interiores
  let nav = null, navError = null;
  const host = new URL(red.final).hostname;
  const base = { red, host, lh: { ok: false, motivo: 'Aún no se ha medido' }, enlaces: null, com: null };
  const adelanto = (x) => alMedir({ id, vistas: { escritorio: vista(x.escritorio), movil: vista(x.movil) }, criterios: evaluar({ ...base, esc: x.escritorio?.ok ? x.escritorio : null, mov: x.movil?.ok ? x.movil : null, axe: x.movil?.axe || null }) });
  const fin = (cual, vista) => paso(cual, vista.ok ? 'hecho' : 'fallo', vista.ok ? '' : vista.proteccion || vista.error || (vista.estado >= 400 ? `Código ${vista.estado}` : 'No se pudo abrir'));
  try {
    nav = await analizarEnNavegador(red.final, {
      carpeta, maxPaginas: paginas,
      alAvanzar: (fase, x) => {
        if (fase === 'escritorio') return paso('escritorio', 'en-curso');
        if (fase === 'movil') { fin('escritorio', x.escritorio); paso('movil', 'en-curso'); }
        if (fase === 'repaso') { fin('movil', x.movil); paso('repaso', 'en-curso'); }
        if (fase === 'interiores') {
          if (x.movil.ok) paso('repaso', 'hecho');
          else { fin('movil', x.movil); paso('repaso', 'omitido'); }
          paso('interiores', x.n ? 'en-curso' : 'omitido', x.n ? `${x.n} páginas` : 'No hace falta');
        }
        adelanto(x);
      },
    });
  } catch (e) {
    navError = String(e.message || e).split('\n')[0];
  }
  const esc = nav?.escritorio?.ok ? nav.escritorio : null;
  const mov = nav?.movil?.ok ? nav.movil : null;
  const interiores = nav?.interiores || [];
  if (navError) for (const p of ['escritorio', 'movil', 'repaso']) paso(p, 'fallo', navError);
  if (interiores.length) paso('interiores', 'hecho', `${interiores.filter((p) => p.dom).length} de ${interiores.length} abiertas`);
  else if (!mov && !esc) paso('interiores', 'omitido');

  // ¿Se ha podido analizar de verdad?
  let estado = 'completa', motivo = '';
  const abierta = esc || mov;
  if (!abierta) {
    const prot = nav?.movil?.proteccion || nav?.escritorio?.proteccion || red.proteccion;
    const codigo = nav?.movil?.estado || nav?.escritorio?.estado || red.estado;
    if (prot) { estado = 'bloqueada'; motivo = `La web está protegida contra visitas automáticas: ${prot}. No se intenta saltar esa protección.`; }
    else if (red.autenticacion || codigo === 401) { estado = 'bloqueada'; motivo = 'La web pide usuario y contraseña. Solo se puede auditar contenido público.'; }
    else if (codigo >= 400) { estado = 'bloqueada'; motivo = `La dirección devuelve un error ${codigo}: no hay página que analizar.`; }
    else { estado = 'bloqueada'; motivo = `No se pudo abrir la web en el navegador: ${navError || nav?.movil?.error || nav?.escritorio?.error || 'motivo desconocido'}.`; }
  } else if (!esc || !mov) { estado = 'parcial'; motivo = `Solo se pudo abrir la vista de ${esc ? 'ordenador' : 'móvil'}.`; }

  // 3. Enlaces internos de la portada
  let enlaces = null, fuera = null, sitio = null;
  const portada = mov?.dom || esc?.dom;
  if (portada) {
    paso('enlaces', 'en-curso');
    const propia = portada.url.split('#')[0];
    const urls = portada.enlaces.internos.map((e) => e.url).filter((u) => u !== propia);
    let hechos = 0;
    const deFuera = portada.enlaces.fuera.map((e) => e.url), total = Math.min(40, new Set(urls).size) + deFuera.length;
    const alAvanzar = () => paso('enlaces', 'en-curso', `${++hechos} de ${total}`);
    [enlaces, fuera, sitio] = await Promise.all([comprobarEnlaces(urls, { max: 40, alAvanzar }), comprobarEnlaces(deFuera, { max: 20, alAvanzar }), comprobarSitio(red, portada)]);
    const rotos = enlaces.rotos.length + fuera.rotos.length;
    paso('enlaces', 'hecho', `${enlaces.comprobados + fuera.comprobados} probados, ${rotos === 1 ? '1 roto' : `${rotos} rotos`}`);
  } else paso('enlaces', 'omitido');

  // 4. Velocidad
  let lh = { ok: false, motivo: 'No se ha medido la velocidad (opción desactivada)' };
  if (!abierta) { lh = { ok: false, motivo: 'La web no se pudo abrir' }; paso('velocidad', 'omitido'); }
  else if (velocidad) {
    paso('velocidad', 'en-curso', 'Casi un minuto');
    lh = await medirLighthouse(red.final, carpeta, { alRepetir: () => paso('velocidad', 'en-curso', 'Ha salido floja: la mido otra vez') });
    paso('velocidad', lh.ok ? 'hecho' : 'fallo', lh.ok ? '' : lh.motivo);
  } else paso('velocidad', 'omitido', 'Sin medir');

  // 5. Conclusiones
  paso('informe', 'en-curso');
  const com = portada ? analizarComercio(portada, interiores) : null;
  const medido = { ...base, esc, mov, axe: mov?.axe || null, axeMotivo: mov?.axeMotivo, lh, enlaces, fuera, sitio, com, dentro: interiores };
  let criterios = evaluar(medido);
  if (estado === 'bloqueada') criterios = criterios.map((c) => ({ ...c, v: null, estado: 'sin-medir', marcas: [], evidencia: 'La web no se pudo mirar' }));

  // Del recorrido se guarda lo que usa el informe; el resto son cientos de KB de texto de la web.
  const auditoria = {
    version: 2, id, fecha: new Date().toISOString(), duracionMs: 0,
    url: { escrita: String(entrada).trim(), final: red.final, host },
    negocio: negocio.trim() || nombrePorDefecto(portada?.cabecera, host),
    estado, motivo,
    vistas: { escritorio: vista(nav?.escritorio), movil: vista(nav?.movil) },
    paginas: ['/', ...interiores.filter((p) => p.dom).map((p) => new URL(p.url).pathname)],
    probados: (enlaces?.comprobados || 0) + (fuera?.comprobados || 0),
    velocidad: lh,
    peso: mov?.peso || null,
    aspecto: { tamanos: (nav?.escritorio?.dom || portada)?.aspecto?.tamanos || [] },
    cabecera: portada ? { titulo: portada.cabecera.titulo, descripcion: portada.cabecera.descripcion } : null,
    tecnologia: detectarTecnologia(html, portada).lista,
    herramientas: { chrome: nav?.version || null, ...disponibilidad() },
    criterios,
  };
  auditoria.duracionMs = Date.now() - t0;
  guardar(carpeta, auditoria, { negocio: auditoria.negocio, notas: '', descartados: [] });
  paso('informe', 'hecho');
  return { id, carpeta, auditoria, medido };
}

/** Una carpeta que no exista: dos auditorías de la misma web en el mismo segundo no se pueden pisar. */
function carpetaNueva(host) {
  for (let ms = Date.now(); ; ms += 1000) {
    const id = `${nombreCarpeta(host)}/${sello(new Date(ms))}`, carpeta = path.join(INFORMES, ...id.split('/'));
    if (!fs.existsSync(carpeta)) return { id, carpeta };
  }
}

export function carpetaDe(id) {
  if (!/^[a-z0-9._-]+\/\d{4}-\d{2}-\d{2}_\d{6}$/.test(id)) throw new ErrorAuditoria('Identificador de informe no válido');
  const c = path.join(INFORMES, ...id.split('/'));
  if (!c.startsWith(INFORMES + path.sep) || !fs.existsSync(path.join(c, 'auditoria.json'))) throw new ErrorAuditoria('Ese informe no existe');
  return c;
}

export function leer(id) {
  const carpeta = carpetaDe(id);
  const auditoria = JSON.parse(fs.readFileSync(path.join(carpeta, 'auditoria.json'), 'utf8'));
  let ajustes = { negocio: auditoria.negocio, notas: '', descartados: [] };
  try { ajustes = { ...ajustes, ...JSON.parse(fs.readFileSync(path.join(carpeta, 'ajustes.json'), 'utf8')) }; } catch { /* sin ajustes guardados */ }
  return { carpeta, auditoria, ajustes };
}

/** Guarda la auditoría (si se pasa) y los ajustes, y vuelve a generar informe.html. */
export function guardar(carpeta, auditoria, ajustes) {
  const limpio = {
    negocio: String(ajustes.negocio || auditoria.negocio).slice(0, 120),
    notas: String(ajustes.notas || '').slice(0, 6000),
    descartados: [...new Set((ajustes.descartados || []).map(String))].filter((d) => auditoria.criterios.some((c) => c.id === d)),
  };
  const escribir = (nombre, texto) => { const tmp = path.join(carpeta, nombre + '.tmp'); fs.writeFileSync(tmp, texto, 'utf8'); fs.renameSync(tmp, path.join(carpeta, nombre)); };
  if (!fs.existsSync(path.join(carpeta, 'auditoria.json'))) escribir('auditoria.json', JSON.stringify(auditoria));
  escribir('ajustes.json', JSON.stringify(limpio, null, 2));
  const c = conclusiones(auditoria.criterios, limpio.descartados);
  escribir('informe.html', generarInforme(auditoria, limpio, c, carpeta));
  escribir('resumen.json', JSON.stringify({
    id: auditoria.id, fecha: auditoria.fecha, negocio: limpio.negocio, url: auditoria.url.final, estado: auditoria.estado,
    nota: c.notas.global.nota, fallos: c.fallos.length, movil: !!auditoria.vistas.movil,
  }));
  fs.rmSync(path.join(carpeta, 'informe.pdf'), { force: true }); // el PDF anterior ya no corresponde
  return { ajustes: limpio, conclusiones: c };
}

export function listar() {
  if (!fs.existsSync(INFORMES)) return [];
  const lista = [];
  for (const dominio of fs.readdirSync(INFORMES)) {
    const dir = path.join(INFORMES, dominio);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const fecha of fs.readdirSync(dir)) {
      try { lista.push(JSON.parse(fs.readFileSync(path.join(dir, fecha, 'resumen.json'), 'utf8'))); } catch { /* carpeta incompleta */ }
    }
  }
  return lista.sort((a, b) => b.fecha.localeCompare(a.fecha));
}
