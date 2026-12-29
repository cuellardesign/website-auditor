// Las pantallas del auditor: elegir una web, verla auditarse y repasar lo que ha salido.
import { h, pon, $, $$, api, cambia, icono, nota, pl, sinWww, hace, quieto } from './util.js';
import { Escena, vistasDe } from './escena.js';
import { Recorrido } from './recorrido.js';
import { pantalla, telefono, seguida, paseo } from './aparatos.js';
import { lamina } from './laminas.js';
import { reglita, reglon, sePuedeLeer, aguja, tramoDe, cuentaHasta } from './regla.js';

const app = $('#app'), hoja = $('#hoja');
let salir = () => {}; // lo que hay que recoger al dejar una pantalla

// ───────────── Avisos ─────────────
let reloj;
function avisa(texto, accion) {
  const a = $('#aviso');
  clearTimeout(reloj);
  pon(a, h`<div class="toque"><span>${texto}</span>${accion && h`<button class="util">${accion.nombre}</button>`}</div>`);
  if (accion) $('button', a).onclick = () => { a.replaceChildren(); accion.hacer(); };
  reloj = setTimeout(() => a.replaceChildren(), accion ? 7000 : 4500);
}
const conAviso = (hacer) => async (...x) => { try { return await hacer(...x); } catch (e) { avisa(e.message); } };

const cabecera = (derecha, vuelve) => h`<header class="cabecera"><a class="marca" href="#/" aria-label="Website Auditor, volver al inicio"><img src="logo.svg" alt="Cuéllar Design" width="74" height="36"><span>Website Auditor</span></a>${vuelve && h`<a class="util" href="#/">${icono('atras')}Todas</a>`}<div class="lado">${derecha}</div></header>`;

// ───────────── Inicio ─────────────
const ficha = (i) => h`<li class="ficha">
  <a href="#/web/${i.id}" data-id="${i.id}">
    <span class="cristal">${i.estado !== 'bloqueada' && h`<img src="/informes/${i.id}/escritorio.jpg" alt="" loading="lazy" draggable="false">`}</span>
    <span class="quien"><strong>${i.negocio}</strong><small>${sinWww(new URL(i.url).host)}</small></span>
    <span class="dia">${hace(i.fecha)}</span>
    <span class="cuantos">${i.estado === 'bloqueada' ? 'No se pudo mirar' : i.fallos ? pl(i.fallos, 'fallo', 'fallos') : 'Sin fallos'}</span>
    ${reglita(i.nota)}
    <b class="cifra ${tramoDe(i.nota)}">${nota(i.nota)}</b>
  </a>
  <button class="util icono borra" aria-label="Borrar la auditoría de ${i.negocio}" title="Borrar">${icono('papelera')}</button>
</li>`;

async function inicio() {
  const [{ informes }, estado] = await Promise.all([api('GET', '/api/informes'), api('GET', '/api/estado')]);
  if (estado.ocupado) return void (location.hash = '#/auditando');
  const faltan = !estado.herramientas.navegador || !estado.herramientas.axe;
  await cambia(() => {
    document.title = 'Website Auditor';
    pon(app, h`<section class="inicio">${cabecera(faltan ? 'Faltan herramientas: abre una terminal en la carpeta del auditor y escribe npm install' : `Compara con ${estado.escala.webs} webs reales`)}
      <div class="hueco"><div class="columna">
        <form novalidate>
          <h1><label for="url">¿Qué web auditamos?</label></h1>
          <p class="entrada">La abro en un ordenador y en un móvil, compruebo lo que falla y te digo cómo queda al lado de las demás.</p>
          <div class="campo"><input id="url" name="url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="www.negocio.es" aria-describedby="pega" autofocus><button class="accion fuerte">Auditar web</button>${aguja}</div>
          <p id="pega" class="pega" role="alert"></p>
          <div class="opciones"><label class="nombre">Nombre del negocio <small>(opcional)</small><input name="negocio" autocomplete="off" maxlength="120" placeholder="Si lo dejas vacío, lo saco de la web"></label>
            <label class="casilla"><input type="checkbox" name="velocidad" ${localStorage.velocidad !== 'no' && 'checked'}><i>${icono('bien')}</i><span>Medir la velocidad<small>Tarda un minuto más</small></span></label></div>
        </form>
        ${informes.length ? h`<h2>Auditorías guardadas</h2><ul class="tabla">${informes.map(ficha)}</ul>` : h`<div class="muestra"><h2>Así se pone la nota</h2>${reglon()}</div>`}
      </div></div>
    </section>`);
    if (!informes.length) sePuedeLeer($('.regla', app), estado.escala.fila);
  });

  const form = $('form', app), url = form.elements.url, pega = $('#pega');
  $$('.ficha', app).forEach((li, n) => {
    li.style.setProperty('--n', Math.min(n, 10));
    paseo($('.cristal', li));
    $('a', li).onclick = () => { $('.cristal', li).style.viewTransitionName = 'pantalla'; };
    $('.borra', li).onclick = () => preguntaBorrar(informes.find((i) => i.id === $('a', li).dataset.id), li);
  });
  const letra = document.createElement('canvas').getContext('2d');
  const sigue = () => { // la aguja de la regla va debajo de lo que se escribe
    const estilo = getComputedStyle(url);
    letra.font = `${estilo.fontWeight} ${estilo.fontSize} Jost`;
    $('.campo', app).style.setProperty('--letra', `${Math.min(url.clientWidth - 20, letra.measureText(url.value.slice(0, url.selectionStart)).width) + parseFloat(estilo.paddingLeft)}px`);
  };
  for (const que of ['input', 'keyup', 'click', 'focus']) url.addEventListener(que, sigue);
  sigue();
  url.oninput = () => { pega.textContent = ''; form.classList.remove('falla-f'); };
  form.elements.velocidad.onchange = (e) => { localStorage.velocidad = e.target.checked ? 'si' : 'no'; };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const boton = $('.accion', form);
    boton.disabled = true;
    try {
      await api('POST', '/api/auditar', { url: url.value, negocio: form.elements.negocio.value, velocidad: form.elements.velocidad.checked });
      location.hash = '#/auditando';
    } catch (err) {
      boton.disabled = false;
      pega.textContent = err.message;
      form.classList.remove('falla-f');
      void form.offsetWidth;
      form.classList.add('falla-f');
      url.focus();
    }
  };
}

function preguntaBorrar(i, li) {
  abreHoja(h`<h2>¿Borrar la auditoría de ${i.negocio}?</h2><p>Se borran las capturas y el informe. No se puede deshacer.</p>
    <div class="botones"><button class="accion" value="no">Dejarla</button><button class="accion mala">Borrar</button></div>`);
  $('.mala', hoja).onclick = conAviso(async () => {
    await api('DELETE', `/api/informe?id=${encodeURIComponent(i.id)}`);
    hoja.close();
    li.classList.add('se-va');
    setTimeout(() => ($$('.ficha', app).length > 1 ? cambia(() => li.remove()) : inicio()), 220);
  });
}

function abreHoja(dentro, clase = '') {
  hoja.className = clase;
  pon(hoja, h`<form method="dialog">${dentro}</form>`);
  hoja.showModal();
}
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });

// ───────────── Mientras audita ─────────────
async function auditando() {
  let t = await api('GET', '/api/trabajo');
  if (t.estado !== 'en-curso') return void (location.hash = t.informe ? `#/web/${t.informe}` : '#/');
  const host = new URL(t.url).host;
  await cambia(() => {
    document.title = `Mirando ${sinWww(host)}…`;
    pon(app, h`<section class="marcha">${cabecera(h`<p class="reloj"><b>0</b> s</p>`)}
      <div class="taller"><div class="aparatos">${pantalla(host, '', t.url.startsWith('https:'))}${telefono()}</div>
        <div class="hallado"><h1>Auditando<br>${sinWww(host)}</h1><p><b class="cuantos">0</b><span></span></p><ul></ul></div></div>
      <div class="regla pasos"><div class="rayas">${Array.from({ length: t.pasos.length * 10 + 1 }, (_, i) => h`<i class="${i % 10 === 0 ? 'mayor' : i % 5 === 0 && 'media'}" style="--x:${i / (t.pasos.length * 10)}"></i>`)}</div>${aguja}
        <ol>${t.pasos.map((p) => h`<li data-paso="${p.id}" data-estado="pendiente">${icono('bien')}<span>${p.nombre}<small></small></span></li>`)}</ol></div>
    </section>`);
  });
  const puestos = new Set(), listaHallados = $('.hallado ul', app);
  const recorrido = new Recorrido({ escritorio: $('.pantalla .cristal', app), movil: $('.telefono .cristal', app) }, (id) => {
    for (const li of listaHallados.children) li.classList.toggle('mirando', li.dataset.id === id);
    const este = $('.mirando', listaHallados);
    if (este) listaHallados.scrollTo({ top: este.offsetTop - listaHallados.offsetTop - 60, behavior: 'smooth' });
  });
  const medida = $('.pasos', app);
  let vivo = true, van = -1, desde = 0;
  salir = () => { vivo = false; recorrido.para(); };

  const pinta = () => {
    $('.reloj b', app).textContent = t.segundos;
    for (const p of t.pasos) {
      const li = $(`[data-paso="${p.id}"]`, app);
      li.dataset.estado = p.estado;
      $('small', li).textContent = p.detalle;
    }
    // Dentro de cada paso la aguja sigue andando, cada vez más despacio, para que se vea que está en ello.
    const hechos = t.pasos.filter((p) => !['pendiente', 'en-curso'].includes(p.estado)).length;
    if (hechos !== van) { van = hechos; desde = Date.now(); }
    const v = Math.min(1, (hechos + (t.estado === 'en-curso' ? 0.9 * (1 - Math.exp(-(Date.now() - desde) / 9000)) : 0)) / t.pasos.length);
    medida.style.setProperty('--v', v);
    $$('.rayas i', medida).forEach((r, i, todas) => r.classList.toggle('hecha', i / (todas.length - 1) <= v));
    if (t.pasos.find((p) => p.id === 'movil').estado !== 'pendiente') recorrido.enciende();
    const a = t.adelanto;
    if (!a) return;
    for (const [v, m] of Object.entries(a.vistas)) if (m && !recorrido.tiene(v)) recorrido.llega(v, a.id, m);
    for (const f of a.fallos) {
      if (puestos.has(f.id)) continue;
      puestos.add(f.id);
      listaHallados.insertAdjacentHTML('afterbegin', h`<li class="${f.grave && 'grave'}" data-id="${f.id}">${f.titulo}</li>`.texto);
      recorrido.anade(f);
    }
    // Los que no se confirman a la segunda visita se retiran sin hacer ruido.
    for (const id of puestos) {
      if (a.fallos.some((f) => f.id === id)) continue;
      puestos.delete(id);
      $(`[data-id="${id}"]`, listaHallados)?.remove();
      recorrido.quita(id);
    }
    $('.cuantos', app).textContent = a.fallos.length;
    $('.hallado p span', app).textContent = a.fallos.length === 1 ? 'fallo hasta ahora' : 'fallos hasta ahora';
  };

  while (vivo) {
    pinta();
    await new Promise((ok) => setTimeout(ok, 600));
    if (!vivo) return;
    try { t = await api('GET', '/api/trabajo'); } catch (e) { avisa(e.message); continue; }
    if (t.estado === 'hecho') { pinta(); recien = t.informe; return void (location.hash = `#/web/${t.informe}`); }
    if (t.estado !== 'en-curso') { avisa(t.error || 'Se ha parado'); return void (location.hash = '#/'); }
  }
}
let recien = null; // la que acaba de terminar: su nota se cuenta desde cero

// ───────────── El resultado ─────────────
const ESFUERZO = { rápido: 'Se arregla en un rato', medio: 'Lleva algo de trabajo', rehacer: 'Pide rehacerla' };

async function resultado(id) {
  let inf = await api('GET', `/api/informe?id=${encodeURIComponent(id)}`), elegido = 'nota', escena = null, vista = null, marca = 0, cuadro = 0, nav;
  const mirada = inf.estado !== 'bloqueada';

  const fallos = (area) => inf.fallos.filter((f) => !area || f.area === area).map((f) => ({ ...f, clave: f.id }));
  const dudas = (area) => inf.dudas.filter((d) => !area || d.area === area).map((d) => ({ ...d, clave: `duda:${d.id}`, duda: d.duda || d.evidencia, esDuda: true }));
  const todos = () => [{ clave: 'nota' }, ...(mirada ? [...inf.areas.flatMap((a) => [{ clave: `area:${a.clave}`, area: a.clave }, ...fallos(a.clave), ...dudas(a.clave)])] : [])];
  const cuantos = (area) => { const f = fallos(area), g = f.filter((x) => x.grave).length; return f.length ? `${pl(f.length, 'fallo', 'fallos')}${g ? `, ${g} grave${g > 1 ? 's' : ''}` : ''}` : 'Sin fallos'; };

  // La lista: cada apartado con su nota y, dentro, lo suyo. Solo se abre aquel en el que estás.
  const enLista = (x) => h`<button class="fila-f ${x.esDuda ? 'duda' : x.grave ? 'grave' : 'leve'}" data-clave="${x.clave}"><span>${x.titulo}</span></button>`;
  const lista = () => h`<i class="foco">${aguja}</i>
    <button class="fila-f la-nota" data-clave="nota"><b class="cifra ${tramoDe(inf.global.nota)}">${nota(inf.global.nota)}</b><span>Nota general<small>${mirada ? cuantos() : 'No se pudo mirar'}</small></span></button>
    ${mirada && [
      inf.areas.map((a) => h`<div class="apartado" data-area="${a.clave}">
        <button class="fila-f fila-a" data-clave="area:${a.clave}">${icono(a.clave)}<span>${a.nombre}</span><small>${fallos(a.clave).length || ''}</small><b class="cifra ${tramoDe(a.nota)}">${nota(a.nota)}</b></button>
        <div class="dentro"><div>${[...fallos(a.clave), ...dudas(a.clave)].map(enLista)}</div></div>
      </div>`),
      inf.quitados.length > 0 && h`<details><summary>${icono('atras')}Quitados por ti<span>${inf.quitados.length}</span></summary><ul class="quitados">${inf.quitados.map((q) => h`<li>${q.titulo}<button class="util" data-vuelve="${q.id}">Devolver</button></li>`)}</ul></details>`,
    ]}`;

  await cambia(() => {
    document.title = `${inf.negocio} · ${nota(inf.global.nota)}`;
    pon(app, h`<section class="resultado">${cabecera(h`<a class="util" href="${inf.url}" target="_blank" rel="noreferrer">${icono('fuera')}Abrir la web</a><button class="util otra">${icono('otra')}Volver a auditarla</button>`, true)}
      <aside>
        <div class="ficha-n"><h1>${inf.negocio}</h1><p>${sinWww(inf.host)}, ${hace(inf.fecha)}</p>
          <div class="saca"><button class="accion fuerte" data-saca="pdf">Descargar PDF</button><button class="accion" data-saca="html">HTML</button><button class="accion icono" data-saca="carpeta" aria-label="Abrir la carpeta" title="Abrir la carpeta">${icono('carpeta')}</button><button class="accion icono edita" aria-label="Cambiar el nombre y añadir una nota" title="Cambiar el nombre y añadir una nota">${icono('lapiz')}</button></div></div>
        <nav aria-label="Lo que ha salido">${lista()}</nav>
        ${mirada && inf.oportunidad && h`<p class="tuyo"><small>Solo para ti: no sale en el informe</small><b>${inf.oportunidad.titulo}.</b> ${inf.oportunidad.texto}${inf.tecnologia.length > 0 && ` Está hecha con ${inf.tecnologia.slice(0, 3).join(', ')}.`}</p>`}
      </aside>
      <div class="mesa"></div>
    </section>`);
    nav = $('nav', app);
    elige('nota', true);
  });

  function mueveFoco(deGolpe) {
    const b = $(`[data-clave="${CSS.escape(elegido)}"]`, nav), foco = $('.foco', nav), area = todos().find((x) => x.clave === elegido)?.area;
    if (!b || !foco) return;
    $$('[aria-current]', nav).forEach((x) => x.removeAttribute('aria-current'));
    b.setAttribute('aria-current', 'true');
    $$('.apartado', nav).forEach((x) => { const suyo = x.dataset.area === area; x.classList.toggle('abierto', suyo); $('.dentro', x).inert = !suyo; });
    // Un apartado se abre mientras otro se cierra: la aguja persigue a la fila, que también se está moviendo.
    cancelAnimationFrame(cuadro);
    const sitio = () => b.offsetTop + b.offsetHeight / 2, fin = performance.now() + 700;
    let y = Number(foco.dataset.y) || sitio();
    const paso = (t) => {
      const llega = deGolpe || quieto.matches || t > fin;
      y = llega ? sitio() : y + (sitio() - y) * 0.24;
      foco.style.translate = `0 ${y}px`;
      foco.dataset.y = y;
      if (t < fin && b.isConnected) cuadro = requestAnimationFrame(paso);
      else b.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    paso(performance.now());
  }

  function elige(clave, deGolpe) {
    const antes = elegido, enPortada = (c) => c === 'nota' || c.startsWith('area:');
    // De la portada a un apartado, su columna crece hasta ocupar su sitio; y al volver, encoge.
    if (!deGolpe && mirada && enPortada(antes) && enPortada(clave) && (antes === 'nota') !== (clave === 'nota')) {
      const col = (c) => $(c === 'nota' ? `.col[data-va="${antes === 'nota' ? clave : antes}"] .hueco-c` : '.ventana .hueco-c', app);
      const una = col(antes);
      una?.style.setProperty('view-transition-name', 'columna');
      return cambia(() => { muestra(clave, false, true); col(clave)?.style.setProperty('view-transition-name', 'columna'); });
    }
    muestra(clave, deGolpe);
  }

  function muestra(clave, deGolpe, creciendo) {
    elegido = clave;
    mueveFoco(deGolpe);
    const caso = !clave.startsWith('area:') && clave !== 'nota';
    if (caso) return pintaCaso(todos().find((x) => x.clave === clave));
    escena?.suelta();
    escena = null;
    if (clave === 'nota') pintaPortada(); else pintaArea(inf.areas.find((a) => clave === `area:${a.clave}`), creciendo);
  }

  /** La portada: la web, vista a través de sus notas. Cada apartado deja ver la parte que se ha ganado. */
  function pintaPortada() {
    const m = $('.mesa', app), nueva = recien === inf.id, n = inf.global.nota, v = inf.vistas, foto = v.escritorio || v.movil;
    recien = null;
    const vista = foto && `/informes/${inf.id}/${foto.captura}`;
    pon(m, h`<div class="portada ${nueva && 'recien'}" style="--c:${inf.areas.length};--g:${(n ?? 0) / 10}">
      <header>
        ${n !== null && h`<b class="cifra ${tramoDe(n)}">${nota(n)}</b>`}
        <div><h2>${mirada ? inf.resumen[0] : 'No he podido mirarla'}</h2><p>${mirada ? inf.resumen.slice(1).join(' ') : inf.motivo}</p></div>
      </header>
      ${mirada && h`<div class="columnas">
        ${inf.areas.map((a, i) => h`<button class="col ${tramoDe(a.nota)} ${a.nota === null && 'sin'}" data-va="area:${a.clave}" style="--n:${i};--v:${(a.nota ?? 0) / 10}">
          <span class="hueco-c">${vista && [h`<img class="apagada" src="${vista}" alt="">`, h`<img class="ganada" src="${vista}" alt="">`]}<i></i><b class="cifra">${a.nota === null ? '' : nota(a.nota)}</b></span>
          <strong>${a.nombre}</strong><small>${a.nota === null && !fallos(a.clave).length ? 'Sin medir' : cuantos(a.clave)}</small>
        </button>`)}
      </div>`}
    </div>`);
    if (n !== null) cuentaHasta($('header .cifra', m), n, nueva ? 2200 : 1100);
    $$('[data-va]', m).forEach((b) => { b.onclick = () => elige(b.dataset.va); });
  }

  /** Un apartado: su columna de la portada, en grande, y al lado lo que le quita nota y lo que está bien. */
  function pintaArea(a, creciendo) {
    const m = $('.mesa', app), f = fallos(a.clave), d = dudas(a.clave), bien = inf.bien.filter((b) => b.area === a.clave), sin = inf.sinMedir.filter((b) => b.area === a.clave);
    const tope = Math.max(...f.map((x) => x.resta), 0.001), sinVelocidad = a.clave === 'velocidad' && !inf.velocidad?.ok, foto = inf.vistas.movil || inf.vistas.escritorio;
    const vista = foto && `/informes/${inf.id}/${foto.captura}`, porMotivo = Object.entries(Object.groupBy(sin, (x) => x.evidencia));
    const fila = (x) => h`<li><button class="fallo ${x.esDuda ? 'duda' : x.grave ? 'grave' : 'leve'}" data-va="${x.clave}" style="--l:${(x.resta || 0) / tope}"><i></i><span><b>${x.titulo}</b><small>${x.esDuda ? x.duda : x.evidencia}</small></span>${icono('atras')}</button></li>`;
    pon(m, h`<div class="de-area">
      <div class="ventana ${tramoDe(a.nota)} ${a.nota === null && 'sin'}" style="--v:${(a.nota ?? 0) / 10}"><span class="hueco-c">${vista && [h`<img class="apagada" src="${vista}" alt="">`, h`<img class="ganada" src="${vista}" alt="">`]}<i></i><b class="cifra">${a.nota === null ? '' : nota(a.nota)}</b></span></div>
      <div class="cuerpo" tabindex="-1">
        <h2>${a.nombre}</h2><p class="que">${a.que}${a.mejorQue !== null && ` Mejor que ${a.mejorQue} de cada 100 webs medidas.`}${a.techo && ` Con tanto sin medir no puede pasar de un ${nota(a.techo)}.`}</p>
        ${sinVelocidad && h`<div class="falta"><p><b>Falta cronometrarla.</b> ${a.nota === null && 'Sin eso no hay nota de velocidad.'} Tarda un minuto más.</p><button class="accion fuerte cronometra">Medir la velocidad</button></div>`}
        ${f.length > 0 && h`<h3>Lo que le quita nota<span>${f.length}</span></h3><ul>${f.map(fila)}</ul>`}
        ${!f.length && !sinVelocidad && h`<h3>No he encontrado nada que le quite nota</h3>`}
        ${d.length > 0 && h`<h3>Míralo tú, no quita nota<span>${d.length}</span></h3><ul>${d.map(fila)}</ul>`}
        ${bien.length > 0 && h`<h3>Lo que está bien<span>${bien.length}</span></h3><ul class="buenos">${bien.map((b) => h`<li title="${b.evidencia}">${icono('bien')}${b.criterio}</li>`)}</ul>`}
        ${sin.length > 0 && h`<h3>Sin medir, no cuenta<span>${sin.length}</span></h3><ul class="nada-m">${porMotivo.map(([motivo, suyos]) => h`<li><b>${motivo}</b><small>${suyos.map((b) => b.criterio).join('. ')}.</small></li>`)}</ul>`}
      </div>
    </div>`);
    if (a.nota !== null && !creciendo) cuentaHasta($('.ventana .cifra', m), a.nota, 900);
    $$('[data-va]', m).forEach((b) => { b.onclick = () => elige(b.dataset.va); });
    if ($('.cronometra', m)) $('.cronometra', m).onclick = () => repite(true);
  }

  function pintaCaso(x) {
    const m = $('.mesa', app), vistas = vistasDe(x, inf.vistas), cuales = Object.keys(vistas);
    if (!$('.caso', m)) pon(m, h`<div class="caso"><header class="cabeza"></header><div class="vitrina"></div><div class="explica"></div></div>`);
    vista = cuales.includes(vista) ? vista : cuales[0];
    marca = 0;
    const l = cuales.length ? null : lamina(x, inf);
    const pie = x.esDuda ? 'No lo puedo asegurar, así que no quita nota' : ESFUERZO[x.esfuerzo];
    pon($('.cabeza', m), h`<div><h2 tabindex="-1">${x.titulo}</h2><p><button class="util vuelve-a" data-va="area:${x.area}">${icono('atras')}${inf.areas.find((y) => y.clave === x.area).nombre}</button>${pie}</p></div><div class="mandos-m"></div>`);
    if ($('.vuelve-a', m)) $('.vuelve-a', m).onclick = (e) => elige(e.currentTarget.dataset.va);
    const vitrina = $('.vitrina', m);
    vitrina.classList.toggle('duda', !!x.esDuda);
    if (cuales.length) {
      if (!escena) { pon(vitrina, h`<div class="escena"></div><button class="util vuelve-sitio">${icono('otra')}Volver al fallo</button>`); escena = new Escena($('.escena', vitrina)); $('.vuelve-sitio', vitrina).onclick = () => escena.encuadra(true); }
      ponVista();
    } else {
      escena?.suelta();
      escena = null;
      pon(vitrina, l.html);
      l.monta?.(vitrina.firstElementChild);
    }
    const parte = (titulo, texto, clase) => texto && h`<div class="${clase}"><h3>${titulo}</h3><p>${texto}</p></div>`;
    pon($('.explica', m), x.esDuda
      ? h`${parte('Qué mirar', x.duda)}${parte('Lo que he visto', x.evidencia !== x.duda && x.evidencia)}`
      : h`${!l?.dicho && parte('Qué pasa', x.evidencia)}${parte('Por qué importa', x.porque)}${parte('Cómo se arregla', x.arreglo, 'arreglo')}<button class="util quita" title="Quitarlo de la nota y del informe">${icono('quitar')}No es un fallo</button>`);
    if ($('.quita', m)) $('.quita', m).onclick = () => quita(x);

    function ponVista() {
      escena.pon({ base: inf.id, vista, medidas: inf.vistas[vista], marcas: vistas[vista] });
      const n = vistas[vista].length, nombre = { movil: 'Móvil', escritorio: 'Ordenador' };
      pon($('.mandos-m', m), h`${n > 1 && h`<div class="pasa"><button class="util icono" data-anda="-1" aria-label="Anterior">${icono('atras')}</button><output></output><button class="util icono" data-anda="1" aria-label="Siguiente">${icono('atras')}</button></div>`}
        ${cuales.length > 1 ? h`<div class="modo" role="group" aria-label="Dónde">${cuales.map((v) => h`<button aria-pressed="${v === vista}" data-vista="${v}">${icono(v === 'movil' ? 'movil' : 'ordenador')}${nombre[v]}</button>`)}</div>` : h`<span class="donde">${icono(vista === 'movil' ? 'movil' : 'ordenador')}${nombre[vista]}</span>`}`);
      $$('[data-vista]', m).forEach((b) => { b.onclick = () => { vista = b.dataset.vista; marca = 0; ponVista(); }; });
      $$('[data-anda]', m).forEach((b) => { b.onclick = () => anda(Number(b.dataset.anda)); });
      cuenta();
    }
  }
  const cuenta = () => { const o = $('.pasa output', app); if (o) o.textContent = `${marca + 1} de ${escena.marcas.length}`; };
  function anda(d) {
    if (!escena || escena.marcas.length < 2) return;
    marca = (marca + d + escena.marcas.length) % escena.marcas.length;
    escena.ve(marca);
    cuenta();
  }

  // Quitar y devolver fallos: cambia la nota, la lista y el informe.
  const guarda = conAviso(async (cambios) => {
    inf = await api('PUT', `/api/informe?id=${encodeURIComponent(inf.id)}`, { negocio: inf.negocio, notas: inf.notas, descartados: inf.quitados.map((q) => q.id), ...cambios });
    pon(nav, lista());
    return true;
  });
  const quita = async (x) => {
    const orden = todos(), i = orden.findIndex((y) => y.clave === x.clave), siguiente = (orden[i + 1] || orden[i - 1]).clave;
    if (!(await guarda({ descartados: [...inf.quitados.map((q) => q.id), x.id] }))) return;
    elige(todos().some((y) => y.clave === siguiente) ? siguiente : 'nota', true);
    avisa('Quitado de la nota y del informe', { nombre: 'Deshacer', hacer: () => devuelve(x.id) });
  };
  const devuelve = async (cual) => { if (await guarda({ descartados: inf.quitados.map((q) => q.id).filter((d) => d !== cual) })) elige(cual, true); };

  nav.onclick = (e) => {
    const b = e.target.closest('[data-clave]'), v = e.target.closest('[data-vuelve]');
    if (v) devuelve(v.dataset.vuelve);
    else if (b && b.dataset.clave !== elegido) elige(b.dataset.clave);
  };
  const repite = conAviso(async (velocidad) => { await api('POST', '/api/auditar', { url: inf.url, negocio: inf.negocio, velocidad }); location.hash = '#/auditando'; });
  $('.otra', app).onclick = () => repite(localStorage.velocidad !== 'no');
  $$('[data-saca]', app).forEach((b) => {
    b.onclick = conAviso(async () => {
      const id = encodeURIComponent(inf.id), baja = (que) => Object.assign(document.createElement('a'), { href: `/informes/${inf.id}/informe.${que}?descargar`, download: '' }).click();
      b.classList.add('espera-b');
      try {
        if (b.dataset.saca === 'carpeta') return await api('POST', `/api/carpeta?id=${id}`);
        if (b.dataset.saca === 'pdf') await api('POST', `/api/pdf?id=${id}`);
        baja(b.dataset.saca);
      } finally { b.classList.remove('espera-b'); }
    });
  });
  $('.edita', app).onclick = () => {
    abreHoja(h`<h2>El informe</h2>
      <label>Nombre del negocio<input name="negocio" value="${inf.negocio}" maxlength="120" autocomplete="off"></label>
      <label>Tu nota, si quieres añadir algo<textarea name="notas" rows="5" maxlength="6000" placeholder="Sale al principio del informe">${inf.notas}</textarea></label>
      <div class="botones"><button class="accion" value="no">Dejarlo como estaba</button><button type="button" class="accion fuerte">Guardar</button></div>`);
    const f = $('form', hoja);
    $('.fuerte', f).onclick = async () => {
      if (!(await guarda({ negocio: f.elements.negocio.value.trim() || inf.negocio, notas: f.elements.notas.value }))) return;
      $('.ficha-n h1', app).textContent = inf.negocio;
      mueveFoco(true);
      hoja.close();
    };
  };

  const teclas = (e) => {
    if (hoja.open || e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input, textarea')) return;
    const orden = todos(), i = orden.findIndex((x) => x.clave === elegido);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const s = orden[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (s) elige(s.clave); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') anda(e.key === 'ArrowRight' ? 1 : -1);
    else if (e.key === 'Delete' && orden[i].arreglo) quita(orden[i]);
    else if (e.key === 'Escape') { if (elegido === 'nota') location.hash = '#/'; else elige(elegido.startsWith('area:') || !orden[i].area ? 'nota' : `area:${orden[i].area}`); }
  };
  addEventListener('keydown', teclas);
  salir = () => { removeEventListener('keydown', teclas); cancelAnimationFrame(cuadro); escena?.suelta(); };
}

// ───────────── Qué pantalla toca ─────────────
async function ve() {
  salir();
  salir = () => {};
  if (hoja.open) hoja.close();
  const ruta = location.hash.slice(2);
  try {
    if (ruta.startsWith('web/')) await resultado(ruta.slice(4));
    else if (ruta === 'auditando') await auditando();
    else await inicio();
  } catch (e) {
    avisa(e.message);
    if (ruta) location.hash = '#/';
  }
}
addEventListener('hashchange', ve);
ve();
