/* ======================================================================
   MANUAL DE EMRA (desde la pausa)
   Consultar cualquier explicación, repetirla en la partida, saltar,
   reanudar o reiniciar el tutorial, y ver los botones de tu héroe.
   ====================================================================== */
import { Save } from './save.js';
import { expandir } from './guia_controles.js';
import { PASOS, ETAPAS } from './guia_curso.js';
import { CLONE_COST } from './energy.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

// botones del héroe actual: tecla, nombre, coste y 2.ª habilidad
export function botonesHeroe(g) {
  const ROL = { velocidad: 'Velocidad', poder: 'Poder', escudo: 'Escudo', arma: 'Arma', especial: 'Especial' };
  return g.abilities.filter((a) => !a.tool).map((a) => {
    const i = g.abilities.indexOf(a), tecla = expandir(g, `{slot:${a.role}}`) || `${i + 1}`;
    const coste = !g.energy ? '' : a.key === 'mirage' ? `clones ${Object.values(CLONE_COST).join('/')}⚡` : a.role === 'arma' ? '3·3·4⚡' : `${g.energy.cost(g.hero.id, a.key || 'power', a.role)}⚡`;
    const doble = a.alt ? a.alt.name : a.dbl && a.dbl.name;
    const desc = a.id === 'power' && g.hero.power ? g.hero.power.desc : '';
    return `<li><span class="mn-k">${tecla}</span><div><b>${a.name}</b> <small>${ROL[a.role] || ''} · ${coste}</small>${doble ? `<p>Dos pulsaciones seguidas: <b>${doble}</b></p>` : ''}${desc ? `<p class="mn-d">${desc}</p>` : ''}</div></li>`;
  }).join('');
}

export function abrirManual(game) {
  const guia = game && game.guia;
  if (!guia) return;
  let d = document.getElementById('manual');
  if (!d) {
    d = el('div', 'manual'); d.id = 'manual';
    document.body.appendChild(d);
  }
  const pintar = () => {
    const curso = guia.curso, hecho = curso.datos.hecho, c = guia.contexto();
    d.innerHTML = '';
    const caja = el('div', 'mn-caja panel');
    const cab = el('div', 'mn-cab', `<div><b>Manual de Emra</b><small>${curso.datos.saltado ? 'Tutorial saltado' : curso.datos.pausado ? 'Tutorial en pausa' : curso.terminado ? 'Tutorial completado' : 'Tutorial en marcha'}</small></div>`);
    const cerrar = el('button', 'btn small', '✕ Cerrar'); cerrar.onclick = () => d.classList.remove('show');
    cab.appendChild(cerrar); caja.appendChild(cab);
    const acc = el('div', 'mn-acc');
    const boton = (t, fn) => { const b = el('button', 'btn small', t); b.onclick = () => { fn(); pintar(); }; acc.appendChild(b); };
    if (Save.guide.off) boton('🪷 Activar ayudas de Emra', () => guia.setOff(false));
    if (curso.datos.saltado || curso.datos.pausado) boton('▶ Reanudar tutorial', () => curso.pausar(false));
    else if (!curso.terminado) { boton('⏸ Pausar tutorial', () => { curso.pausar(true); guia.cerrar(true); }); boton('⏭ Saltar tutorial', () => { curso.saltar(); guia.cerrar(true); }); }
    boton('↻ Empezar de cero', () => { curso.reiniciar(); guia.cerrar(true); });
    caja.appendChild(acc);
    const cuerpo = el('div', 'mn-cuerpo');
    cuerpo.appendChild(el('h4', '', `Botones de ${game.hero.name}`));
    cuerpo.appendChild(el('ul', 'mn-hab', botonesHeroe(game)));
    for (let e = 1; e < ETAPAS.length; e++) {
      cuerpo.appendChild(el('h4', '', ETAPAS[e]));
      const ul = el('ul', 'mn-pasos');
      for (const p of PASOS.filter((q) => q.etapa === e && q.id !== 'fin')) {
        let html = null; try { html = expandir(game, p.texto(c)); } catch (err) { html = null; }
        if (html === null) continue; // ese control no existe para este héroe o esta plataforma
        const li = el('li', hecho[p.id] ? 'ok' : '', `<i>${hecho[p.id] ? '✔' : '○'}</i><div><b>${p.titulo}</b><p>${html}</p></div>`);
        const rep = el('button', 'btn small', 'Repetir');
        rep.onclick = () => { if (Save.guide.off) guia.setOff(false); guia.cerrar(true); curso.repetir(p.id); d.classList.remove('show'); document.getElementById('btn-resume').click(); };
        li.appendChild(rep); ul.appendChild(li);
      }
      cuerpo.appendChild(ul);
    }
    caja.appendChild(cuerpo); d.appendChild(caja);
  };
  pintar();
  d.classList.add('show');
}
