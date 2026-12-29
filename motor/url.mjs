// Validación y normalización de la dirección que escribe el usuario.
// Función pura: se usa igual en el servidor, en la línea de comandos y en las pruebas.

const ETIQUETA = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/**
 * @returns {{ok:true,url:string,host:string,esquemaSupuesto:boolean,local:boolean}|{ok:false,error:string}}
 */
export function validarUrl(entrada) {
  let t = String(entrada ?? '').trim();
  if (!t) return mal('Escribe la dirección de la web, por ejemplo: panaderiaejemplo.es');
  if (t.length > 2000) return mal('La dirección es demasiado larga.');
  if (/\s/.test(t)) return mal('Una dirección web no lleva espacios. Revisa lo que has pegado.');
  if (/^[\w.+-]+@[\w.-]+$/.test(t)) return mal('Eso es un correo electrónico, no una web.');

  let esquemaSupuesto = false;
  const conEsquema = /^([a-z][a-z0-9+.-]*):\/\//i.exec(t);
  if (conEsquema) {
    if (!/^https?$/i.test(conEsquema[1])) return mal(`Solo se pueden auditar direcciones http o https (has escrito «${conEsquema[1]}://»).`);
  } else if (/^(mailto|tel|javascript|data|file|ftp|about|blob|whatsapp):/i.test(t)) {
    return mal('Eso no es la dirección de una página web.');
  } else {
    t = 'https://' + t.replace(/^\/+/, '');
    esquemaSupuesto = true;
  }

  let u;
  try { u = new URL(t); } catch { return mal('No parece una dirección web válida. Ejemplo: https://www.negocio.es'); }
  if (u.username || u.password) return mal('La dirección no puede llevar usuario ni contraseña.');
  const host = u.hostname.replace(/\.$/, '').toLowerCase();
  if (!host) return mal('Falta el dominio.');

  let local = false;
  const ip = IPV4.exec(host);
  if (host.startsWith('[')) {
    local = host === '[::1]';
  } else if (ip) {
    if (ip.slice(1).some((n) => Number(n) > 255)) return mal('La dirección IP no es válida.');
    local = host.startsWith('127.') || host.startsWith('10.') || host.startsWith('192.168.');
  } else if (host === 'localhost' || host.endsWith('.localhost')) {
    local = true;
  } else {
    const partes = host.split('.');
    if (partes.length < 2) return mal(`A «${host}» le falta la terminación (.es, .com…).`);
    if (!partes.every((p) => ETIQUETA.test(p) || /^xn--/i.test(p))) return mal(`«${host}» no es un nombre de dominio válido.`);
    const tld = partes.at(-1);
    if (!/^([a-z]{2,24}|xn--[a-z0-9-]+)$/i.test(tld)) return mal(`La terminación «.${tld}» no es válida.`);
  }
  if (u.port && (Number(u.port) < 1 || Number(u.port) > 65535)) return mal('El puerto no es válido.');

  u.hash = '';
  if (local && esquemaSupuesto) u.protocol = 'http:'; // un servidor local casi nunca tiene https
  return { ok: true, url: u.href, host, esquemaSupuesto, local };
}

function mal(error) { return { ok: false, error }; }

/** Nombre de carpeta seguro a partir del dominio. */
export function nombreCarpeta(host) {
  return String(host).toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '_').slice(0, 80) || 'web';
}
