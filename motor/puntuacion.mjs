// De los criterios a la nota.
//
// Un 5 es la web normal: lo que cumple de media una web de verdad de las de escala.json, medidas igual que esta.
// Desde ahí se sube cumpliendo más y se baja cumpliendo menos. La general es la media de los apartados,
// cada uno con su peso. Con un fallo importante un apartado no llega a notable, y un 10 no se pone nunca:
// siempre queda algo que una máquina no sabe ver.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './deps.mjs';
import { AREAS, ORDEN } from './reglas.mjs';

/** Lo que pesa cada área en la nota global. Si una no se mide, su parte se reparte entre las demás. */
const PESO_AREA = { diseno: 22, velocidad: 18, uso: 20, google: 14, accesibilidad: 9, seguridad: 9, contacto: 8 };
/** La nota más alta que existe. Con algún fallo importante, la más alta de ese apartado y la más alta de la general. */
const TOPE = 9.9, TOPE_GRAVE = 6.9, TOPE_GRAVE_GENERAL = 8.9;
/** Lo que cumple una web normal en un apartado que todavía no está en la escala. */
const SIN_ESCALA = 0.87;
/** Con menos de la mitad de un área medida, no se le pone nota. Entre la mitad y esto otro, la nota tiene techo: no se da un nueve a ciegas. */
const MEDIDO_MINIMO = 0.5, MEDIDO_DE_SOBRA = 0.8, TECHO_A_MEDIAS = 8;
export const TRAMOS = [
  { desde: 9, nombre: 'Sobresaliente', clave: 'sobresaliente' },
  { desde: 7, nombre: 'Notable', clave: 'notable' },
  { desde: 5, nombre: 'Aprobado', clave: 'aprobado' },
  { desde: 0, nombre: 'Suspenso', clave: 'suspenso' },
];
export const tramo = (n) => TRAMOS.find((t) => n >= t.desde);

let escala;
export function cargarEscala() {
  escala ??= JSON.parse(fs.readFileSync(path.join(RAIZ, 'motor', 'escala.json'), 'utf8'));
  return escala;
}

/** Qué parte de un apartado se ha podido medir, contando lo que pesa cada criterio. */
function parteMedida(criterios, area) {
  const suyos = criterios.filter((c) => c.area === area && c.peso > 0), suma = (lista) => lista.reduce((a, c) => a + c.peso, 0);
  return suyos.length ? suma(suyos.filter((c) => c.v !== null)) / suma(suyos) : 0;
}

/** Cuánto cumple cada apartado, de 0 a 1, sin comparar todavía con nadie. */
export function enCrudo(criterios) {
  return Object.fromEntries(ORDEN.map((area) => {
    const medidos = criterios.filter((c) => c.area === area && c.peso > 0 && c.v !== null);
    const bastante = parteMedida(criterios, area) >= MEDIDO_MINIMO;
    return [area, bastante ? medidos.reduce((a, c) => a + c.peso * c.v, 0) / medidos.reduce((a, c) => a + c.peso, 0) : null];
  }));
}

/** La nota de un apartado: 10 · x^k, con la curva puesta para que la web normal saque un 5. */
export function aNota(x, medio = SIN_ESCALA, grave = false) {
  if (x === null) return null;
  const k = Math.min(5, Math.max(1.5, Math.log(0.5) / Math.log(Math.min(0.99, Math.max(0.01, medio)))));
  return Math.min(grave ? TOPE_GRAVE : TOPE, Math.round(100 * x ** k) / 10);
}

/** La general: la media de los apartados medidos, cada uno con su peso. Con menos de tres diría más de lo que se sabe. */
export function general(notas, grave = false) {
  const con = ORDEN.filter((a) => notas[a] !== null && notas[a] !== undefined);
  if (con.length < 3) return null;
  const media = con.reduce((t, a) => t + PESO_AREA[a] * notas[a], 0) / con.reduce((t, a) => t + PESO_AREA[a], 0);
  return Math.min(grave ? TOPE_GRAVE_GENERAL : TOPE, Math.round(media * 10) / 10);
}

/** A cuántas de cada 100 webs de la escala gana. Nunca 100: las hay que no se han medido. */
export const mejorQue = (nota, fila) => (nota === null || !fila?.length ? null : Math.min(99, Math.floor((fila.filter((y) => y < nota).length / fila.length) * 100)));

export function puntuar(criterios) {
  const crudo = enCrudo(criterios), { medio, notas: filas } = cargarEscala();
  const hayGrave = (suyos) => suyos.some((c) => c.grave && c.estado === 'fallo');
  const con = (clave, nota, mas) => ({ nota, tramo: nota === null ? null : tramo(nota), mejorQue: mejorQue(nota, filas[clave]), ...mas });
  const areas = Object.fromEntries(ORDEN.map((a) => {
    const suya = aNota(crudo[a], medio[a], hayGrave(criterios.filter((c) => c.area === a)));
    const falta = Math.max(0, (MEDIDO_DE_SOBRA - parteMedida(criterios, a)) / (MEDIDO_DE_SOBRA - MEDIDO_MINIMO));
    const techo = Math.round((TOPE - falta * (TOPE - TECHO_A_MEDIAS)) * 10) / 10;
    return [a, con(a, suya === null ? null : Math.min(techo, suya), { nombre: AREAS[a].nombre, crudo: crudo[a], techo: suya > techo ? techo : null })];
  }));
  return { global: con('global', general(Object.fromEntries(ORDEN.map((a) => [a, areas[a].nota])), hayGrave(criterios))), ...areas };
}

/** Los fallos, de más a menos importante: primero lo que más nota quita. `resta` es la parte que le quita a su apartado. */
export function fallos(criterios) {
  const medido = Object.fromEntries(ORDEN.map((a) => [a, criterios.filter((c) => c.area === a && c.v !== null).reduce((s, c) => s + c.peso, 0)]));
  return criterios.filter((c) => c.estado === 'fallo').map((c) => ({ ...c, resta: Math.round((c.peso * (1 - c.v) * 1000) / (medido[c.area] || 1)) / 1000 })).sort((a, b) => b.peso * (1 - b.v) * PESO_AREA[b.area] - a.peso * (1 - a.v) * PESO_AREA[a.area]);
}

/** Para quien vende webs: ¿basta con arreglar esta o pide una nueva? No sale en el informe. */
export function oportunidad(notas, lista) {
  const n = notas.global.nota;
  if (n === null) return null;
  const rehacer = lista.filter((f) => f.esfuerzo === 'rehacer'), graves = lista.filter((f) => f.grave).length;
  if (rehacer.length && n < 5) return { titulo: 'Pide una web nueva', texto: `${rehacer[0].titulo}: eso no se arregla con retoques.` };
  if (n < 3 || graves >= 5) return { titulo: 'Hay mucho que arreglar', texto: 'Puede salir más a cuenta una nueva que ir parche a parche.' };
  if (graves) return { titulo: 'Con arreglos basta', texto: `${graves === 1 ? 'Un fallo importante' : `${graves} fallos importantes`} y la base sirve.` };
  return { titulo: 'Está bien', texto: 'Solo detalles. No le vendas una web nueva.' };
}

/** Dos frases que se entienden sin leer nada más. */
export function resumen(notas, lista) {
  const g = notas.global.nota;
  if (g === null) return ['No se ha podido medir lo suficiente para ponerle nota.'];
  const detras = Math.floor((notas.global.mejorQue ?? g * 10) / 10);
  const comparada = detras === 0 ? 'Casi todas las webs medidas son mejores que esta.' : `Es mejor que ${detras} de cada 10 webs medidas.`;
  const graves = lista.filter((f) => f.grave).length;
  const cuantos = !lista.length ? '' : `Tiene ${lista.length === 1 ? 'un fallo' : `${lista.length} fallos`}${graves ? `, ${graves === 1 ? 'uno importante' : `${graves} importantes`}` : ', ninguno importante'}.`;
  // Lo que más la baja: el apartado al que más puntos le faltan, contando lo que pesa.
  const peor = ORDEN.filter((a) => notas[a].nota !== null).sort((a, b) => PESO_AREA[b] * (10 - notas[b].nota) - PESO_AREA[a] * (10 - notas[a].nota))[0];
  const flojo = notas[peor].nota < 8 ? `Lo que más la baja: ${notas[peor].nombre.toLowerCase()}.` : '';
  return [comparada, cuantos, flojo, notas.velocidad.nota === null && 'Falta medir la velocidad.'].filter(Boolean);
}
