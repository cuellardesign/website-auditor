// El servidor de la aplicación: que nada raro lo apague y que solo atienda a este ordenador.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const PUERTO = 4871, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auditor-servidor-'));
const pedir = (ruta, { metodo = 'GET', ...cabeceras } = {}, cuerpo) => new Promise((ok, mal) => {
  const r = http.request({ host: '127.0.0.1', port: PUERTO, path: ruta, method: metodo, headers: cabeceras, timeout: 4000 }, (res) => { let t = ''; res.on('data', (d) => (t += d)); res.on('end', () => ok({ codigo: res.statusCode, texto: t })); });
  r.on('error', mal);
  r.on('timeout', () => r.destroy(new Error('no contesta')));
  r.end(cuerpo);
});

const servidor = spawn(process.execPath, ['servidor.mjs'], { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PUERTO, PORT: '', SIN_NAVEGADOR: '1', AUDITOR_INFORMES: tmp }, stdio: 'ignore' });
test.after(() => { servidor.kill(); fs.rmSync(tmp, { recursive: true, force: true }); });
test.before(async () => { for (let i = 0; i < 50; i++) { try { await pedir('/api/estado'); return; } catch { await new Promise((ok) => setTimeout(ok, 100)); } } });

test('una dirección mal escrita no apaga el auditor', async () => {
  for (const ruta of ['/%', '/%E0%A4%A', '//', '/api/informe?id=%']) await pedir(ruta).catch(() => {});
  assert.equal((await pedir('/api/estado')).codigo, 200);
});

test('no se sale de sus carpetas', async () => {
  for (const ruta of ['/..%2fpackage.json', '/..%5cpackage.json', '/informes/..%2f..%2fpackage.json', '/api/informe?id=..%2f..']) assert.ok((await pedir(ruta)).codigo >= 400, ruta);
});

test('no atiende a otras webs', async () => {
  assert.equal((await pedir('/api/estado', { host: 'otra.example' })).codigo, 403);
  assert.equal((await pedir('/api/auditar', { metodo: 'POST', origin: 'https://otra.example' }, '{"url":"127.0.0.1"}')).codigo, 403);
});

test('un informe que no existe lo dice', async () => {
  assert.equal((await pedir('/api/informe?id=nada.example/2026-01-01_000000')).codigo, 400);
  assert.equal((await pedir('/api/auditar', { metodo: 'POST' }, 'esto no es')).codigo, 400);
});
