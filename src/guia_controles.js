import { IS_TOUCH } from './platform.js';

/* ======================================================================
   CONTROLES QUE MUESTRA XOCHI
   · Ordenador: las teclas reales de input.js (WASD, Espacio, Shift, F, E, B, G…) y los huecos 1-9 de las habilidades.
   · Móvil: los botones táctiles REALES de la pantalla: el icono se lee del propio botón (#touch .tbtn[data-act]),
     así que si un botón cambia de dibujo, la explicación cambia con él.
   Un texto lleva marcas {mover}, {saltar}, {slot:poder}… que aquí se convierten en iconos de la plataforma actual.
   Nunca se mezclan: quien juega con el dedo no ve teclas, y quien juega con teclado no ve botones táctiles.
   ====================================================================== */
const kbd = (t) => `<kbd class="gk">${t}</kbd>`;
const touchBtn = (act) => { const e = document.querySelector(`#touch .tbtn[data-act="${act}"]`); return e ? e.textContent.trim() : null; };
const gt = (glyph, label = '') => `<span class="gt">${glyph}${label ? `<i>${label}</i>` : ''}</span>`;

// huecos de habilidad: el hueco n del botón/tecla es la posición en game.abilities (igual que ui.setAbilities)
export function huecoDe(g, pred) {
  const i = (g.abilities || []).findIndex(pred);
  return i < 0 ? null : i;
}
const ROLES = { velocidad: 'VEL', poder: 'PODER', escudo: 'ESCUDO', arma: 'ARMA', especial: 'ESPECIAL' };
function slot(g, i) {
  const a = g.abilities[i];
  const n = i < 9 ? i + 1 : 0;
  return IS_TOUCH ? gt(a.icon, a.role ? ROLES[a.role] : a.name.split(' ')[0]) : `${kbd(n)}<span class="gi">${a.icon}</span>`;
}

// Devuelve el icono/tecla de una acción para la plataforma actual, o null si no existe (entonces la lección no se muestra)
export function chip(g, id) {
  const [k, arg] = id.split(':');
  switch (k) {
    case 'nombre': return '<b class="gn">Emra</b>';
    case 'mover': return IS_TOUCH ? gt('✥', 'stick izq.') : `${kbd('W')}${kbd('A')}${kbd('S')}${kbd('D')}`;
    case 'camara': return IS_TOUCH ? gt('☝', 'derecha') : gt('🖱', 'ratón');
    case 'saltar': return IS_TOUCH ? (touchBtn('jump') && gt(touchBtn('jump'), 'saltar')) : kbd('Espacio');
    case 'correr': return IS_TOUCH ? (touchBtn('sprint') && gt(touchBtn('sprint'), 'correr')) : kbd('Shift');
    case 'rescatar': return IS_TOUCH ? (touchBtn('rescue') && gt(touchBtn('rescue'), 'rescatar')) : `${kbd('F')}`;
    case 'interactuar': return IS_TOUCH ? (touchBtn('interact') && gt(touchBtn('interact'), 'usar')) : kbd('E');
    case 'mochila': return IS_TOUCH ? gt('🎒', 'mochila') : kbd('B');
    case 'guardarArma': return IS_TOUCH ? 'mantén pulsado el botón ARMA' : `${kbd('G')}`;
    case 'bajar': return IS_TOUCH ? gt('▼', 'bajar') : kbd('Shift');
    case 'subir': return IS_TOUCH ? gt('▲', 'subir') : kbd('Espacio');
    case 'omitir': return IS_TOUCH ? '' : kbd('H');
    case 'bucear': return IS_TOUCH ? gt('🤿', 'bucear') : kbd('V');
    case 'slot': { // habilidad por función (poder, arma…)
      const i = huecoDe(g, (a) => a.role === arg);
      return i === null ? null : slot(g, i);
    }
    case 'slotpoder': { // el primer poder que no sea de velocidad ni arma
      const i = huecoDe(g, (a) => ['poder', 'especial', 'escudo'].includes(a.role));
      return i === null ? (g.abilities.length ? slot(g, 0) : null) : slot(g, i);
    }
    case 'slots': { // todas las habilidades de combate
      const l = g.abilities.map((a, i) => (a.tool ? '' : slot(g, i))).filter(Boolean);
      return l.length ? l.join(' ') : null;
    }
    case 'tool': { // herramienta concreta (hacha, cantimplora…)
      const i = huecoDe(g, (a) => a.id === arg);
      return i === null ? null : slot(g, i);
    }
    default: return null;
  }
}

// Convierte las marcas de un texto en iconos. Si falta alguno (p. ej. no tiene esa herramienta), devuelve null.
export function expandir(g, texto) {
  let falta = false;
  const html = texto.replace(/\{([a-zA-Z]+(?::[\w]+)?)\}/g, (m, id) => {
    const c = chip(g, id);
    if (c === null || c === undefined) { falta = true; return ''; }
    return c;
  });
  return falta ? null : html;
}

// El control REAL de la pantalla que corresponde a una función (para que Xochi lo señale), o null si no existe en esta plataforma.
//   'saltar' → botón táctil de salto · 'slot:rol' → botón de esa habilidad en la barra · 'slotpoder' · 'tool:id' · 'arma' (botón de la barra, y su atajo)
export function elementoDe(g, id) {
  const [k, arg] = id.split(':');
  const barra = () => [...document.querySelectorAll('#skillbar .skill')];
  const hueco = (i) => (i === null ? null : barra()[i] || null);
  if (k === 'css') return document.querySelector(id.slice(4)); // un elemento de la interfaz (vida, energía, objetivos)
  switch (k) {
    case 'saltar': return IS_TOUCH ? document.querySelector('#touch .tbtn[data-act="jump"]') : null;
    case 'poderTactil': return IS_TOUCH ? document.querySelector('#touch .tbtn[data-act="power"]') : null;
    case 'slot': return hueco(huecoDe(g, (a) => a.role === arg));
    case 'slotpoder': return hueco(huecoDe(g, (a) => ['poder', 'especial', 'escudo'].includes(a.role)));
    case 'tool': return hueco(huecoDe(g, (a) => a.id === arg));
    case 'arma': return hueco(huecoDe(g, (a) => a.role === 'arma'));
    default: return null;
  }
}
