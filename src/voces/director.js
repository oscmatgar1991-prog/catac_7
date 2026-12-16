// DIRECTOR DE DIÁLOGO: un solo sitio para todas las voces del juego.
// El juego solo avisa de lo que pasa —dialogo.decir('voya', 'trenzas')— y aquí se elige la frase, se respeta la
// prioridad, se evitan repeticiones, se reproduce el audio (si existe) y se muestra el subtítulo.
// Las frases están en public/voces/guion.json y los audios en public/voces/<idioma>/ (tools/generar_voces.mjs).
// Para añadir una frase o un personaje basta con editar el guion: no hay que tocar este archivo.
import { Audio3D as audio } from '../audio.js';

const IDIOMA = 'es';
const BASE = '/voces';
const CLAVE = 'catac_voces';
const MAX_EN_MEMORIA = 24; // audios descodificados que se conservan (cada frase dura pocos segundos)

let guion = null, hechos = new Set(), cargando = null;
const cache = new Map();          // id de frase → audio descodificado
const ultima = new Map();         // quien.evento → { t, id }
let actual = null;                // { prioridad, fin, fuente, turno }
let pendiente = null, turno = 0, el = null, oculta = 0;

const ajustes = { vol: 1, sub: true };
try { Object.assign(ajustes, JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch (e) { /* sin guardado */ }
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify(ajustes)); } catch (e) { /* */ } };
const ahora = () => performance.now() / 1000;

const json = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
function cargar() {
  if (!cargando) cargando = Promise.all([json(`${BASE}/guion.json`), json(`${BASE}/${IDIOMA}/manifest.json`)])
    .then(([g, m]) => { guion = g; hechos = new Set((m && m.audios) || []); });
  return cargando;
}

async function audioDe(id) {
  if (!hechos.has(id)) return null;
  if (cache.has(id)) return cache.get(id);
  try {
    const buf = await audio.descodificar(await (await fetch(`${BASE}/${IDIOMA}/${id}.mp3`)).arrayBuffer());
    cache.set(id, buf);
    if (cache.size > MAX_EN_MEMORIA) cache.delete(cache.keys().next().value);
    return buf;
  } catch (e) { return null; }
}

function subtitulo(nombre, texto, segundos) {
  if (!ajustes.sub) return;
  if (!el) {
    el = document.createElement('div');
    el.id = 'subtitulo';
    el.style.cssText = 'position:fixed;left:50%;top:29vh;transform:translateX(-50%);max-width:min(560px,70vw);padding:7px 14px;border-radius:12px;background:rgba(10,14,28,.82);color:#fff;font:600 15px/1.35 Fredoka,system-ui,sans-serif;text-align:center;pointer-events:none;z-index:40;transition:opacity .2s;opacity:0';
    document.body.appendChild(el);
  }
  // justo debajo de lo último que haya arriba en el centro (botones de poder y contador), en cualquier pantalla
  let y = 0;
  for (const id of ['skillbar', 'cf-hud', 'boss-bar']) { const r = document.getElementById(id)?.getBoundingClientRect(); if (r && r.height && r.top < innerHeight * 0.5) y = Math.max(y, r.bottom); }
  el.style.top = `${Math.round(y ? y + 8 : innerHeight * 0.29)}px`;
  el.textContent = '';
  const b = document.createElement('b'); b.textContent = `${nombre}: `; b.style.color = '#ffd86a';
  el.append(b, texto);
  el.style.opacity = '1';
  clearTimeout(oculta);
  oculta = setTimeout(() => { el.style.opacity = '0'; }, segundos * 1000);
}

async function sonar(quien, frase, prioridad, conSubtitulo) {
  const mio = ++turno;
  if (actual && actual.fuente) { try { actual.fuente.stop(); } catch (e) { /* ya terminado */ } }
  const lectura = Math.max(2.2, frase.texto.length * 0.065);
  actual = { prioridad, fin: ahora() + lectura, fuente: null, turno: mio };
  const buf = ajustes.vol > 0 ? await audioDe(frase.id) : null;
  if (mio !== turno) return; // otra frase más importante la ha sustituido mientras cargaba
  if (buf) {
    actual.fuente = audio.hablar(buf, ajustes.vol);
    actual.fin = ahora() + buf.duration;
  }
  if (conSubtitulo) subtitulo(guion.personajes[quien].nombre, frase.texto, actual.fin - ahora() + 0.3);
}

export const dialogo = {
  ajustes,
  cargar,
  volumen(v) { ajustes.vol = v; guardar(); if (v === 0) this.callar(); },
  subtitulos(on) { ajustes.sub = !!on; guardar(); if (!on && el) el.style.opacity = '0'; },

  // `espera` (s): la frase aguarda un momento; si el mismo personaje dice otra entre tanto, la sustituye
  decir(quien, evento, { espera = 0 } = {}) {
    if (pendiente && pendiente.quien === quien) { clearTimeout(pendiente.id); pendiente = null; }
    if (espera > 0) { pendiente = { quien, id: setTimeout(() => { pendiente = null; this.decir(quien, evento); }, espera * 1000) }; return; }
    if (!guion) { cargar(); return; }
    const p = guion.personajes[quien], ev = p && p.eventos[evento];
    if (!ev || !ev.frases.length) return;
    const clave = `${quien}.${evento}`, antes = ultima.get(clave), t = ahora();
    if (antes && t - antes.t < (ev.enfriamiento ?? 6)) return;
    if (actual && t < actual.fin && actual.prioridad >= ev.prioridad) return;
    if (ev.probabilidad !== undefined && Math.random() > ev.probabilidad) return;
    const libres = ev.frases.filter((f) => ev.frases.length === 1 || !antes || f.id !== antes.id);
    const frase = libres[Math.floor(Math.random() * libres.length)];
    ultima.set(clave, { t, id: frase.id });
    sonar(quien, frase, ev.prioridad, true);
  },

  // Voz para un texto que ya está escrito en pantalla (la guía Emra tiene su propio bocadillo).
  // Devuelve true si hay audio grabado: entonces no hace falta su voz de «burbujitas».
  narrar(quien, texto) {
    const p = guion && guion.personajes[quien];
    if (!p || ajustes.vol <= 0) return false;
    const limpio = String(texto).replace(/<[^>]*>/g, '').trim();
    for (const ev of Object.values(p.eventos)) {
      const frase = ev.frases.find((f) => f.texto === limpio);
      if (frase && hechos.has(frase.id)) { sonar(quien, frase, ev.prioridad, false); return true; }
    }
    return false;
  },

  callar() {
    turno++;
    if (pendiente) { clearTimeout(pendiente.id); pendiente = null; }
    if (actual && actual.fuente) { try { actual.fuente.stop(); } catch (e) { /* */ } }
    actual = null;
    if (el) el.style.opacity = '0';
  },
};
