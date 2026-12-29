// Localiza las tres herramientas de fuera: Playwright (abre Chrome), axe-core
// (accesibilidad) y Lighthouse (velocidad). Se instalan con «npm install».
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function carpetaPaquete(nombre) {
  const c = path.join(RAIZ, 'node_modules', nombre);
  return fs.existsSync(path.join(c, 'package.json')) ? c : null;
}

function versionPaquete(nombre) {
  const c = carpetaPaquete(nombre);
  if (!c) return null;
  try { return JSON.parse(fs.readFileSync(path.join(c, 'package.json'), 'utf8')).version; } catch { return null; }
}

/** Abre el Chrome (o Edge) que ya hay en el ordenador. No descarga ningún navegador. */
export async function abrirNavegador() {
  const c = carpetaPaquete('playwright-core');
  if (!c) throw new Error('Falta instalar las herramientas: abre una terminal en esta carpeta y escribe «npm install».');
  const { chromium } = createRequire(path.join(c, 'package.json'))('playwright-core');
  for (const canal of ['chrome', 'msedge']) {
    try { return await chromium.launch({ channel: canal }); } catch { /* se prueba el siguiente */ }
  }
  throw new Error('No encuentro Google Chrome ni Microsoft Edge en este ordenador.');
}

let axe;
export function fuenteAxe() {
  if (axe !== undefined) return axe;
  const c = carpetaPaquete('axe-core');
  if (!c) return (axe = null);
  const es = path.join(c, 'locales', 'es.json');
  axe = { codigo: fs.readFileSync(path.join(c, 'axe.min.js'), 'utf8'), idioma: fs.existsSync(es) ? JSON.parse(fs.readFileSync(es, 'utf8')) : null };
  return axe;
}

export function cliLighthouse() {
  const c = carpetaPaquete('lighthouse');
  const cli = c && path.join(c, 'cli', 'index.js');
  return cli && fs.existsSync(cli) ? cli : null;
}

export function disponibilidad() {
  return { navegador: !!carpetaPaquete('playwright-core'), axe: versionPaquete('axe-core'), lighthouse: cliLighthouse() ? versionPaquete('lighthouse') : null };
}
