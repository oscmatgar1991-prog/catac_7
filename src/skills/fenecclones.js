import * as THREE from 'three';
import { terrainH, CFG } from '../terrain.js';
import { ui } from '../ui.js';
import { Audio3D as audio } from '../audio.js';
import { HERO_SKILLS, BUTTON_TIMES } from './config.js';
import { CLONE_COST } from '../energy.js';
import { ArenaViva } from './arena_vfx.js';

/* ======================================================================
   FATA MORGANA — CLONES ESPECIALIZADOS DE BADA
   Al activarla aparecen tres clones a su alrededor (ella sigue siendo morada) y ESPERAN hasta que el jugador elija:
     🔵 AZUL · HABOOB COMBINADO      → se pone a su lado, los dos lanzan su Haboob y se fusionan (doble de daño)
     🟡 AMARILLO · ARENA MOVEDIZA    → el jugador apunta el sitio y confirma; los atrapados quedan inmovilizados 5 s
     🔴 ROJO · RASTREADOR Y RESCATE  → el jugador escoge a quién rescatar; el clon lo lleva al refugio y desaparece
   UN SOLO CLON POR ACTIVACIÓN: al elegir, los otros dos se desvanecen. Sin menús: se eligen los propios clones.
     · Ratón: pasar por encima ilumina, clic confirma. Táctil: tocar ilumina, tocar otra vez confirma.
     · Teclado: 7 · 8 · 9 o Tab marcan, ESCUDO o E confirman. Mando: cruceta ← → o LB marcan, X o Y confirman.
   ====================================================================== */
export const CLONE_ROLES = [
  { id: 'power', label: 'PODER', skill: 'HABOOB COMBINADO', name: 'azul', icon: '🔵', color: 0x2f7bff, trail: 0x9cc4ff },
  { id: 'rescue', label: 'RASTREADOR', skill: 'RASTREADOR Y RESCATE', name: 'rojo', icon: '🔴', color: 0xff2e2e, trail: 0xff9c9c },
  { id: 'sand', label: 'ARENA MOVEDIZA', skill: 'ARENA MOVEDIZA', name: 'amarillo', icon: '🟡', color: 0xffcc1a, trail: 0xfff0a0 },
];
const SEL_GUARD = 0.35;   // margen tras cada paso (una doble pulsación rápida no confirma por accidente)
const KEY_ROLE = ['power', 'rescue', 'sand']; // teclas 7 · 8 · 9

const _v = new THREE.Vector3();
const TAU = Math.PI * 2;
const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/* ---------------- SELECCIÓN ---------------- */
// aviso pequeño abajo (no tapa nada ni recibe toques)
let hintEl = null;
function hint(html, color = 0xffd890) {
  if (typeof document === 'undefined') return;
  if (!html) { if (hintEl) { hintEl.remove(); hintEl = null; } return; }
  if (!hintEl) {
    hintEl = document.createElement('div'); hintEl.id = 'fata-hint';
    hintEl.style.cssText = 'position:fixed;left:50%;top:148px;transform:translateX(-50%);z-index:30;pointer-events:none;max-width:min(92vw,560px);width:max-content;padding:7px 14px;border-radius:14px;background:rgba(18,14,30,.82);color:#fff;font-size:13px;font-weight:600;line-height:1.35;text-align:center';
    if (matchMedia('(pointer: coarse)').matches) Object.assign(hintEl.style, { top: 'auto', bottom: '6px', fontSize: '11px', maxWidth: '44vw' }); // móvil: abajo, sin tapar los clones
    document.body.appendChild(hintEl);
  }
  if (hintEl._html === html) return;
  hintEl._html = html; hintEl.innerHTML = html; hintEl.style.border = '2px solid #' + color.toString(16).padStart(6, '0');
}
const rectOf = (sk) => { const el = sk.g.renderer && sk.g.renderer.domElement; return el ? el.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }; };
// punto del mundo → píxeles de pantalla (null si queda detrás de la cámara)
function toScreen(sk, x, y, z) {
  _v.set(x, y, z).project(sk.g.camera);
  if (_v.z > 1) return null;
  const R = rectOf(sk);
  return { x: R.left + (_v.x + 1) / 2 * R.width, y: R.top + (1 - _v.y) / 2 * R.height };
}
// de lo que se toca (clones o personas), lo más cercano al puntero dentro de su silueta en pantalla
function under(sk, list, at, px, py) {
  let best = null, bd = Infinity;
  for (const it of list) {
    const q = at(it), a = toScreen(sk, q.x, q.y, q.z), b = toScreen(sk, q.x, q.y + q.h, q.z);
    if (!a || !b) continue;
    const half = Math.max(34, Math.abs(a.y - b.y) * 0.6), cy = (a.y + b.y) / 2;
    const d = Math.hypot((px - a.x) / half, (py - cy) / (half * 1.15));
    if (d < 1 && d < bd) { bd = d; best = it; }
  }
  return best;
}
const cloneAt = (sk) => (m) => ({ x: m.x, y: m.y, z: m.z, h: sk.p.H * 1.25 });
const victimAt = (v) => ({ x: v.wpos.x, y: v.wpos.y, z: v.wpos.z, h: v.height || 1.4 });
export const waitingVictims = (sk) => sk.g.victims.filter((v) => v.state === 'waiting' && !v.hidden && !sk.g.bubbles.has(v))
  .sort((a, b) => (sk.g.isBlocked(a) || a.thirsty ? 1 : 0) - (sk.g.isBlocked(b) || b.thirsty ? 1 : 0) || Math.hypot(a.wpos.x - sk.p.pos.x, a.wpos.z - sk.p.pos.z) - Math.hypot(b.wpos.x - sk.p.pos.x, b.wpos.z - sk.p.pos.z));

export function openSelect(sk) {
  sk.selecting = true; sk.phase = 'clone'; sk.selT = 0; sk.marked = false; sk.ward.sel = null; sk.ward.waiting = true;
  listen(sk);
  if (sk.g.input && sk.g.input.setPicking) sk.g.input.setPicking(true); // cursor libre para señalar los clones
}
export function closeSelect(sk) {
  if (!sk.selecting) return;
  sk.selecting = false; sk.phase = null; sk.marked = false;
  if (sk.ward) { sk.ward.sel = null; sk.ward.waiting = false; sk.ward.ready = null; }
  unlisten(sk); hint(null); dropMarker(sk);
  if (sk.g.input && sk.g.input.setPicking) sk.g.input.setPicking(false);
}
function listen(sk) {
  if (typeof window === 'undefined') return;
  const ignore = (e) => sk.g.state !== 'playing' || !!(e.target && e.target.closest && e.target.closest('button, a, input, .screen, .tbtn'));
  const move = (e) => {
    if (e.pointerType !== 'mouse' || ignore(e)) return;
    if (sk.phase === 'clone') { const m = under(sk, sk.ward.alive, cloneAt(sk), e.clientX, e.clientY); if (m) mark(sk, m, false); else if (!sk.marked) sk.ward.sel = null; }
    else if (sk.phase === 'victim') { const v = under(sk, waitingVictims(sk), victimAt, e.clientX, e.clientY); if (v) sk.victim = v; }
    else if (sk.phase === 'spot') sk.aim = { x: e.clientX, y: e.clientY };
  };
  const down = (e) => {
    if (ignore(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const mouse = e.pointerType === 'mouse';
    let used = false;
    if (sk.phase === 'clone') {
      const m = under(sk, sk.ward.alive, cloneAt(sk), e.clientX, e.clientY);
      if (m) { used = true; const again = sk.ward.sel === m; mark(sk, m, true); if (mouse || again) confirmSelect(sk); }
    } else if (sk.phase === 'victim') {
      const v = under(sk, waitingVictims(sk), victimAt, e.clientX, e.clientY);
      if (v) { used = true; const again = sk.victim === v; sk.victim = v; if (mouse || again) confirmSelect(sk); }
    } else if (sk.phase === 'spot') {
      // en pantalla táctil la palanca de andar (abajo a la izquierda) sigue mandando
      if (!mouse && e.clientX < innerWidth * 0.4 && e.clientY > innerHeight * 0.45) return;
      used = true;
      const again = sk.aim && sk.aimSet && Math.hypot(sk.aim.x - e.clientX, sk.aim.y - e.clientY) < 46;
      sk.aim = { x: e.clientX, y: e.clientY }; sk.aimSet = true;
      if (mouse) { sk.spot = aimGround(sk, e.clientX, e.clientY); confirmSelect(sk); } else if (again) confirmSelect(sk);
    }
    // ese toque era para FATA MORGANA: no llega ni a la cámara ni al ataque
    if (used) { e.preventDefault(); e.stopPropagation(); }
  };
  window.addEventListener('pointermove', move, true);
  window.addEventListener('pointerdown', down, true);
  sk.unhook = () => { window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerdown', down, true); };
}
function unlisten(sk) { if (sk.unhook) { sk.unhook(); sk.unhook = null; } }
// marcar un clon (byHand: el jugador lo señaló con una tecla, el mando o el dedo)
function mark(sk, m, byHand) {
  if (byHand) sk.marked = true;
  if (sk.ward.sel === m) return;
  sk.ward.sel = m; sk.ward.selAge = 0;
  audio.click && audio.click();
}
export function cycleSelect(sk, dir = 1) {
  if (!sk.selecting || sk.phase === 'ready') return false; // con el azul preparado, Tab / LB vuelven a cambiar de habilidad
  const d = dir < 0 ? -1 : 1;
  if (sk.phase === 'clone') {
    const L = sk.ward.alive, i = L.indexOf(sk.ward.sel), n = L.length;
    if (n) mark(sk, L[i < 0 ? (d < 0 ? n - 1 : 0) : (i + d + n) % n], true);
  } else if (sk.phase === 'victim') {
    const L = waitingVictims(sk), i = L.indexOf(sk.victim), n = L.length;
    if (n) { sk.victim = L[i < 0 ? 0 : (i + d + n) % n]; audio.click && audio.click(); }
  }
  return true;
}
// teclas 7 · 8 · 9: marcan azul / rojo / amarillo; la misma otra vez confirma
export function keySelect(sk, n) {
  if (!sk.selecting || sk.phase !== 'clone') return false;
  const m = sk.ward.alive.find((q) => q.role && q.role.id === KEY_ROLE[n]);
  if (!m) return false;
  if (sk.ward.sel === m && sk.marked) return confirmSelect(sk);
  mark(sk, m, true);
  return true;
}
// ¿hay algo señalado que E o el ataque puedan confirmar sin elegir por el jugador?
export const canConfirm = (sk) => !!sk.selecting && sk.phase !== 'ready' && (sk.phase !== 'clone' || (sk.marked && !!sk.ward.sel)); // el azul, solo con su botón
export function confirmSelect(sk) {
  if (!sk.selecting || !sk.ward || sk.g.state !== 'playing') return false;
  if (sk.selT < SEL_GUARD) return true; // demasiado rápido: no confirma nada por accidente
  if (sk.phase === 'clone') {
    const m = sk.ward.sel;
    if (!m) { ui.banner('find', '🪞', 'Señala primero uno de los tres clones'); return true; }
    return chooseClone(sk, m.role.id);
  }
  if (sk.phase === 'ready') return fireFusion(sk);
  if (sk.phase === 'spot') return castSand(sk);
  if (sk.phase === 'victim') return goRescue(sk);
  return false;
}
// ELECCIÓN del jugador: solo actúa el clon de ese color; los otros dos se desvanecen
export function chooseClone(sk, id) {
  if (!sk.selecting || sk.phase !== 'clone') return false;
  const m = sk.ward.alive.find((q) => q.role && q.role.id === id);
  if (!m) return false;
  if (!sk.g.energy.require(CLONE_COST[id])) return true; // no alcanza para ese clon: se sigue eligiendo
  if (id === 'power') { // solo queda PREPARADO: el jugador decide cuándo fusionar (botón de Fata Morgana)
    keepOnly(sk, m);
    sk.phase = 'ready'; sk.picked = m; sk.selT = 0; sk.readyT = 0; m.job = 'aim'; m.st = 0; m.jobStarted = false;
    unlisten(sk);
    if (sk.g.input && sk.g.input.setPicking) sk.g.input.setPicking(false); // cámara y ataque vuelven a la normalidad
    sideSpot(sk, m, true);
    audio.sfx && audio.sfx('shimmer');
    sk.vfx.ring(m.x, null, m.z, { r0: 2.2, r1: 0.4, dur: 0.5, color: 0x52b8ff, opacity: 0.9 });
    ui.banner('find', '🔵 Clon azul listo', 'Pulsa FATA MORGANA cuando quieras lanzar el Haboob fusionado');
    return true;
  }
  if (id === 'sand') {
    keepOnly(sk, m);
    sk.phase = 'spot'; sk.picked = m; sk.selT = 0; sk.aim = null; sk.aimSet = false; sk.spot = sandSpot(sk); m.job = 'aim'; m.st = 0; m.jobStarted = false;
    makeMarker(sk);
    return true;
  }
  const list = waitingVictims(sk);
  if (!list.length) { ui.banner('find', '🔴', 'No queda nadie que rescatar: elige otro clon'); return true; }
  keepOnly(sk, m);
  sk.phase = 'victim'; sk.picked = m; sk.selT = 0; sk.victim = list[0]; m.job = 'aim'; m.st = 0; m.jobStarted = false;
  makeMarker(sk);
  return true;
}
function heroKeyOf(sk, id) { const S = HERO_SKILLS[sk.g.hero.id] || {}; return Object.keys(S).find((k) => S[k].id === id); }
function keepOnly(sk, m) {
  sk.used = true; sk.ward.sel = null; sk.ward.waiting = false;
  for (const q of sk.ward.alive) if (q !== m) sk.ward.vanish(q);
}
// HABOOB FUSIONADO: Bada y el clon lanzan el suyo a la vez (con su carga de energía azul)
function fireFusion(sk) {
  const m = sk.picked, key = heroKeyOf(sk, 'haboob');
  if (!m || !key) return false;
  if (sk.p.fly || sk.p.scripted || sk.p.locked || sk.hs.cur) { ui.banner('find', '🔵', 'Termina lo que estás haciendo y vuelve a pulsar'); return true; }
  if (!sk.g.energy.require(CLONE_COST.power)) return true; // pudo gastarse mientras esperaba
  m.job = 'power'; m.st = 0; m.jobStarted = false; m.jobT = 0; m.wait = 3; m.face = sk.p.facing;
  sideSpot(sk, m, true);
  finish(sk);
  sk.hs.fusionNext = true;
  let ok = false;
  try { ok = sk.hs.use(key); } finally { sk.hs.fusionNext = false; }
  if (!ok || !m.copy) { sk.ward.vanish(m); return true; }
  sk.g.energy.spend(CLONE_COST.power);
  sk.p.powerBuffT = Math.max(sk.p.powerBuffT, BUTTON_TIMES.poder.act); // igual que al lanzar el Haboob con su botón
  return true;
}
// terminó la selección: la habilidad pasa a ejecutar
function finish(sk) { closeSelect(sk); sk.picked = null; sk.decided = true; }
function castSand(sk) {
  const m = sk.picked, at = sk.spot;
  if (!m || !at) return true;
  if (!sk.g.energy.require(CLONE_COST.sand)) return true;
  sk.g.energy.spend(CLONE_COST.sand);
  finish(sk);
  startJob(sk, m, 'sand', at);
  return true;
}
function goRescue(sk) {
  const m = sk.picked, v = sk.victim, g = sk.g;
  if (!m || !v) return true;
  if (!g.energy.require(CLONE_COST.rescue)) return true;
  if (g.isBlocked(v)) { ui.banner('find', '🔴', `${v.info.label} está atrapado: libéralo o elige a otro`); return true; }
  if (sk.g.prem.needsHeal(v)) { ui.banner('find', '🔴', `${v.info.label} está herido: sánalo con la cápsula o elige a otro`); return true; }
  if (v.thirsty) { ui.banner('find', '🔴', `${v.info.label} necesita agua: dásela o elige a otro`); return true; }
  g.energy.spend(CLONE_COST.rescue); // se cobra al salir de verdad a rescatar
  finish(sk);
  m.x = sk.p.pos.x + Math.sin(sk.p.facing) * 1.2; m.z = sk.p.pos.z + Math.cos(sk.p.facing) * 1.2; m.y = sk.p.pos.y;
  startJob(sk, m, 'rescue', v);
  return true;
}

// marcador del punto de la arena / de la persona elegida
function makeMarker(sk) {
  dropMarker(sk);
  const r = sk.phase === 'spot' ? sk.def.sandRadius : 1.3, col = sk.phase === 'spot' ? 0xffcc1a : 0xff2e2e;
  const g = new THREE.Group(), geo = new THREE.RingGeometry(0.86, 1, 64), dot = new THREE.RingGeometry(0.06, 0.16, 24);
  geo.rotateX(-Math.PI / 2); dot.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  g.add(new THREE.Mesh(geo, mat), new THREE.Mesh(dot, mat));
  for (const c of g.children) c.renderOrder = 58;
  g.scale.setScalar(r);
  sk.g.scene.add(g);
  sk.marker = { g, r, kill() { if (g.parent) g.parent.remove(g); geo.dispose(); dot.dispose(); mat.dispose(); } };
}
function dropMarker(sk) { if (sk.marker) { sk.marker.kill(); sk.marker = null; } if (sk.ward) sk.ward.tag = null; }
const groundY = (sk, x, z) => (sk.p.floorY ? sk.p.floorY(x, z, sk.p.pos.y + 3) : terrainH(x, z));
// rayo desde el punto de pantalla hasta el suelo, sin pasar del alcance de la arena
const _ro = new THREE.Vector3(), _rd = new THREE.Vector3();
function aimGround(sk, px, py) {
  const R = rectOf(sk), cam = sk.g.camera;
  _ro.setFromMatrixPosition(cam.matrixWorld);
  _rd.set((px - R.left) / R.width * 2 - 1, -((py - R.top) / R.height * 2 - 1), 0.5).unproject(cam).sub(_ro).normalize();
  let x = 0, z = 0, hit = false;
  for (let t = 1; t < 70; t += 0.5) {
    x = _ro.x + _rd.x * t; z = _ro.z + _rd.z * t;
    if (_ro.y + _rd.y * t <= terrainH(x, z) + 0.05) { hit = true; break; }
  }
  const P = sk.p.pos, dx = x - P.x, dz = z - P.z, L = Math.hypot(dx, dz), max = sk.def.sandRange;
  if (!hit || L > max) { x = P.x + (dx / (L || 1)) * max; z = P.z + (dz / (L || 1)) * max; }
  return { x, z };
}
export function tickSelect(sk, dt) {
  if (!sk.selecting) return;
  sk.selT += dt;
  const w = sk.ward, m = sk.picked, t = performance.now() / 1000;
  if (sk.phase === 'clone') {
    const s = w.sel;
    hint(s ? `${s.role.icon} <b>${s.role.skill}</b> · clic, ESCUDO, E o tocar otra vez para confirmar` : '🪞 <b>FATA MORGANA</b> · elige un clon: tócalo o haz clic (7·8·9, Tab o cruceta)', s ? s.role.color : 0xc89aff);
    return;
  }
  if (!m || !m.alive) { finish(sk); return; }
  sideSpot(sk, m, false);
  if (sk.phase === 'ready') { // preparado: resplandor azul que late, chispas y un hilo de energía con Bada
    w.ready = m;
    m.glow = 0.25 + 0.2 * Math.sin(t * 6);
    w.tag = { x: m.x, y: m.y, z: m.z, col: 0x2f7bff, txt: '🔵 FUSIÓN LISTA' };
    sk.readyT -= dt;
    if (sk.readyT <= 0) {
      sk.readyT = 0.45;
      const P = sk.p.pos, H = sk.p.H;
      sk.vfx.bolt(new THREE.Vector3(m.x, m.y + H * 0.6, m.z), new THREE.Vector3(P.x, P.y + H * 0.6, P.z), { color: 0x7ac8ff, life: 0.16, jag: 0.25, segs: 8 });
      sk.vfx.ring(m.x, null, m.z, { r0: 0.3, r1: 1.3, dur: 0.45, color: 0x52b8ff, opacity: 0.7 });
      for (let i = 0; i < 4; i++) sk.g.fx.sparkle(m.x + (Math.random() - 0.5), m.y + Math.random() * H * 1.2, m.z + (Math.random() - 0.5), 0x8ad0ff, 1.6);
    }
    hint('🔵 <b>Clon azul listo</b> · pulsa ESCUDO (3) para lanzar el Haboob fusionado', 0x2f7bff);
    return;
  }
  if (sk.phase === 'spot') {
    // hasta que se mueva el ratón o se toque, el punto de partida es el enemigo de delante
    if (sk.aim) sk.spot = aimGround(sk, sk.aim.x, sk.aim.y);
    else if (sk.g.input && sk.g.input.padActive) { const R = rectOf(sk); sk.spot = aimGround(sk, R.left + R.width / 2, R.top + R.height * 0.55); }
    const y = groundY(sk, sk.spot.x, sk.spot.z);
    if (sk.marker) { sk.marker.g.position.set(sk.spot.x, y + 0.12, sk.spot.z); sk.marker.g.rotation.y = t; sk.marker.g.scale.setScalar(sk.marker.r * (1 + 0.04 * Math.sin(t * 7))); }
    w.tag = { x: sk.spot.x, y: y - sk.p.H * 0.9, z: sk.spot.z, col: 0xffcc1a, txt: '🟡 ARENA MOVEDIZA' };
    hint('🟡 <b>Apunta dónde abrir la arena</b> · clic, ESCUDO o E confirman · táctil: toca el sitio dos veces', 0xffcc1a);
    return;
  }
  const L = waitingVictims(sk);
  if (!L.length) { ui.banner('find', '🔴', 'No queda nadie que rescatar'); finish(sk); w.vanish(m); return; }
  if (!L.includes(sk.victim)) sk.victim = L[0];
  const v = sk.victim, P = sk.p.pos, d = Math.round(Math.hypot(v.wpos.x - P.x, v.wpos.z - P.z));
  const rumbo = ['sur', 'sureste', 'este', 'noreste', 'norte', 'noroeste', 'oeste', 'suroeste'][(Math.round(Math.atan2(v.wpos.x - P.x, v.wpos.z - P.z) / (Math.PI / 4)) + 8) % 8];
  const estado = sk.g.isBlocked(v) ? ' · atrapado' : v.thirsty ? ' · tiene sed' : '';
  if (sk.marker) { sk.marker.g.position.set(v.wpos.x, v.wpos.y + 0.1, v.wpos.z); sk.marker.g.scale.setScalar(sk.marker.r * (1 + 0.12 * Math.sin(t * 7))); }
  w.tag = { x: v.wpos.x, y: v.wpos.y + (v.height || 1.4) - sk.p.H * 0.9, z: v.wpos.z, col: 0xff2e2e, txt: `📍 ${v.info.label} · ${d} m` };
  hint(`🔴 <b>${v.info.label}</b> · ${d} m al ${rumbo}${estado} (${L.indexOf(v) + 1}/${L.length}) · Tab o cruceta cambian · clic, ESCUDO o E confirman`, 0xff2e2e);
}

/* ---------------- ESPECIALIDADES ---------------- */
function startJob(sk, m, job, target) {
  m.job = job; m.st = 0; m.jobStarted = false;
  m.face = sk.p.facing;
  if (job === 'sand') return quicksand(sk, m, target);
  m.res = { st: 'go', t: 0, target, stuck: 0, pingT: 0, total: 0 };
  target._cloneClaim = m;
  m.owner = { pos: new THREE.Vector3(m.x, m.y, m.z), facing: m.face };
  makeRunner(sk, m);
  signal(sk, m, target);
  return true;
}

// 🟡 AMARILLO — ARENA MOVEDIZA: el clon señala el punto (enemigo más cercano delante de Bada, o unos metros por delante
// si no hay ninguno), se deshace en arena y allí se abre el remolino. Lo gestiona el combate como un objeto que
// sobrevive a la habilidad (combat.linger): FORMACIÓN → ATRAPA (5 s exactos de inmovilización) → SE DISPERSA.
// La inmovilización usa el estado `root` de siempre (combat.root), renovado en cada fotograma mientras dura: no se
// acumula, nunca queda activa al acabar y vale igual para uno o para muchos enemigos. Los orcos del escenario usan su
// propia parada (frozenUntil). No afecta a Bada, al jugador, a los aliados ni a las personas que rescatar.
function sandSpot(sk) {
  const p = sk.p, c = sk.g.combat, d = sk.def, f = p.facing;
  const t = c && (c.aimTarget(p.pos.x, p.pos.z, f, 0.9, d.sandRange) || c.enemies().filter((e) => Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z) < d.sandRange * 0.7).sort((a, b) => Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) - Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z))[0]);
  if (t && !t.prop) return { x: t.pos.x, z: t.pos.z };
  return { x: p.pos.x + Math.sin(f) * d.sandAhead, z: p.pos.z + Math.cos(f) * d.sandAhead };
}
// HUNDIDOS EN ARENAS MOVEDIZAS: cada enemigo atrapado se hunde de verdad hasta el CUELLO (la cabeza queda siempre
// fuera) y vuelve a salir al soltarlo. Se hace en sus materiales (se clonan mientras dura): el cuerpo se dibuja más abajo
// y lo que queda bajo el suelo no se pinta; lo que asoma por debajo del cuello se tiñe de arena con granos y remolinos.
// Alrededor del cuello, un collar de arena con volumen que gira. Vale para orcos, soldados y jefes sin tocar sus modelos.
const SAND_FEET_VS = 'vSFY = (modelMatrix * vec4(transformed, 1.0)).y; vSFP = (modelMatrix * vec4(transformed, 1.0)).xyz;';
function sandFeetMat(src, U) {
  const m = src.clone();
  const prev = src.onBeforeCompile && src.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ? src.onBeforeCompile : null;
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(src, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSFY; varying vec3 vSFP; uniform float uSink;')
      .replace('#include <skinning_vertex>', '#include <skinning_vertex>\n' + SAND_FEET_VS)
      .replace('#include <project_vertex>', '#include <project_vertex>\nmvPosition.xyz -= mat3(viewMatrix) * vec3(0.0, uSink, 0.0); gl_Position = projectionMatrix * mvPosition;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform float uSink; uniform float uSFLvl; uniform float uSFFeet; uniform float uSFHt; uniform float uSFT; varying float vSFY; varying vec3 vSFP;
        float sfH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          if (uSink > 0.001 && vSFY - uSink < uSFFeet - 0.04) discard;   // bajo la arena
          float hh = (vSFY - uSFFeet) / max(0.01, uSFHt);
          float grain = sfH(floor(vSFP * 60.0));
          float edge = uSFLvl - hh + (sfH(floor(vSFP * 24.0)) - 0.5) * 0.05;       // borde irregular de granos
          float k = smoothstep(-0.01, 0.025, edge);
          float swirl = 0.5 + 0.5 * sin(atan(vSFP.z, vSFP.x) * 6.0 + vSFY * 18.0 - uSFT * 6.0);
          vec3 sand = mix(vec3(0.34, 0.23, 0.11), vec3(0.6, 0.44, 0.24), grain * 0.55 + swirl * 0.45);
          diffuseColor.rgb = mix(diffuseColor.rgb, sand, k);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.6, 0.34), (1.0 - smoothstep(0.0, 0.04, abs(edge))) * step(0.0005, uSFLvl) * 0.6); // filo de arena suelta
        }`);
  };
  m.customProgramCacheKey = () => 'sandfeet-' + (src.customProgramCacheKey ? src.customProgramCacheKey() : src.type);
  m.userData.own = true;
  return m;
}
function heightOf(e) { return e.heavy && e.S ? e.S.height : e.barH ? Math.max(1, e.barH - 0.3) : 1.8; }
// cuánto mide de verdad y hasta dónde hundirlo (m desde el suelo): justo bajo la cabeza más baja del modelo. Sin hueso de
// cabeza: los bípedos hasta el 62 %; las criaturas bajas y anchas (escorpión, tortuga) solo el 40 %, que su cabeza va baja.
const _h = new THREE.Vector3(), _box = new THREE.Box3(), _b = new THREE.Box3();
function measure(root, feet, fallbackH) {
  let low = Infinity;
  _box.makeEmpty(); root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    // solo los huesos que mueven una malla visible (el armazón de animación de los soldados tiene otro «head» sin piel)
    if (o.isSkinnedMesh && o.visible) for (const b of o.skeleton.bones) if (/^(mixamorig:?)?head(_[LR])?$/i.test(b.name)) low = Math.min(low, b.getWorldPosition(_h).y);
    if (!o.isMesh || !o.visible || (o.material.isMeshBasicMaterial && !o.material.map)) return;
    if (o.isSkinnedMesh) o.computeBoundingBox(); else if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    _box.union(_b.copy(o.isSkinnedMesh ? o.boundingBox : o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
  });
  const h = _box.isEmpty() ? fallbackH : Math.max(0.5, _box.max.y - feet), w = Math.max(_box.max.x - _box.min.x, _box.max.z - _box.min.z);
  // con hueso de cabeza se mide en metros desde él (no depende de armas levantadas, colas o alas): el 86 % de su altura,
  // así la barbilla queda por encima de la arena
  const depth = low !== Infinity && low > feet + 0.2 ? (low - feet) * 0.86 : h * (w > h * 0.95 ? 0.4 : 0.62);
  return { h, depth };
}
// collar de arena alrededor del cuello (volumen que gira; queda por debajo de la barbilla)
let COLLAR_GEO = null, COLLAR_MAT = null;
function sandCollar(r) {
  if (!COLLAR_GEO) {
    COLLAR_GEO = new THREE.TorusGeometry(1, 0.3, 10, 40); COLLAR_GEO.rotateX(-Math.PI / 2);
    const P = COLLAR_GEO.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x);
      const n = 1 + 0.14 * Math.sin(a * 5 + y * 9) + 0.08 * Math.sin(a * 13);
      P.setXYZ(i, x * n, y * 0.6 * n, z * n);
      c.setHex(0x9a7134).lerp(_c2.setHex(0xe0bb72), 0.5 + 0.5 * Math.sin(a * 3 + Math.hypot(x, z) * 9)).toArray(col, i * 3);
    }
    COLLAR_GEO.setAttribute('color', new THREE.BufferAttribute(col, 3)); COLLAR_GEO.computeVertexNormals();
    COLLAR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, emissive: 0x3a2808, emissiveIntensity: 0.5 });
  }
  const m = new THREE.Mesh(COLLAR_GEO, COLLAR_MAT); m.userData.base = r; m.scale.set(0.01, 0.01, 0.01);
  return m;
}
const _c2 = new THREE.Color();
function sandFeet(e, scene) {
  const root = e.group || (e.model && e.model.root) || (e.rig && e.rig.root) || e.mesh;
  if (!root) return null;
  const flying = (e.flyHeight || 0) > 0.5;
  const { h, depth } = measure(root, e.pos.y + (e.flyHeight || 0), heightOf(e));
  const neck = flying ? 0.24 : depth / h; // fracción teñida de arena
  const U = { uSink: { value: 0 }, uSFLvl: { value: 0 }, uSFFeet: { value: e.pos.y }, uSFHt: { value: h }, uSFT: { value: 0 } };
  const swaps = [], cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.sandFeet) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((mm) => !mm.isMaterial || mm.isShaderMaterial || mm.isPointsMaterial || (mm.isMeshBasicMaterial && !mm.map))) return; // aros y barras de vida: igual
    const out = mats.map((mm) => { if (!cache.has(mm)) cache.set(mm, sandFeetMat(mm, U)); return cache.get(mm); });
    swaps.push({ o, mat: o.material, shadow: o.castShadow });
    o.material = Array.isArray(o.material) ? out : out[0]; o.castShadow = false;
  });
  const collar = flying || !scene ? null : sandCollar(Math.max(0.5, Math.min(2.4, (e.radius || 0.6) * 1.05)));
  if (collar) scene.add(collar);
  return {
    U, neck, depth: flying ? 0 : depth,
    // k: 0 = fuera · 1 = hundido hasta el cuello
    update(dt, k) {
      U.uSFT.value += dt;
      const feet = e.pos.y + (e.flyHeight || 0), ease = k * k * (3 - 2 * k);
      U.uSFFeet.value = feet;
      U.uSFLvl.value = neck * Math.min(1, k * 1.6);
      U.uSink.value = flying ? 0 : depth * ease * (1 + 0.012 * Math.sin(U.uSFT.value * 3.1) * k);   // la arena tira de él
      if (collar) {
        const r = collar.userData.base * (1.35 - 0.35 * ease), s = Math.min(1, k * 3);
        collar.position.set(e.pos.x, feet + 0.05, e.pos.z); collar.rotation.y -= dt * (1.4 + 2.2 * (1 - ease));
        collar.scale.set(r * s, r * 0.55 * s, r * s); collar.visible = k > 0.02;
      }
    },
    dispose() { for (const s of swaps) { s.o.material = s.mat; s.o.castShadow = s.shadow; } for (const mm of cache.values()) mm.dispose(); swaps.length = 0; if (collar && collar.parent) collar.parent.remove(collar); },
  };
}
function quicksand(sk, m, spot) {
  const g = sk.g, c = g.combat, p = sk.p, d = sk.def;
  if (!c) { m.job = null; return false; }
  const at = spot || sandSpot(sk), R = d.sandRadius, F = d.sandForm, H = d.sandHold, O = d.sandFade;
  const gy = (x, z) => (p.floorY ? p.floorY(x, z, terrainH(x, z) + 2) : terrainH(x, z));
  const y0 = gy(at.x, at.z);
  // el clon amarillo lanza la arena: rayo dorado hasta el punto y se deshace en arena
  sk.vfx.bolt && sk.vfx.bolt(new THREE.Vector3(m.x, m.y + p.H * 0.6, m.z), new THREE.Vector3(at.x, y0 + 0.3, at.z), { color: 0xffd860, life: 0.3, jag: 0.25, segs: 9 });
  sk.vfx.sand(m.x, m.y + 0.3, m.z, 5);
  const fxDisc = sk.v2 ? sk.v2.quicksand(at.x, at.z, { r: R, hf: gy }) : null;
  const caught = new Map(); // objetivo → { ringT, puffT }
  const viva = new ArenaViva(g, { origen: new THREE.Vector3(m.x, m.y, m.z), centro: new THREE.Vector3(at.x, y0, at.z), R, suelo: gy }); // solo dibujo
  viva.ring = (x, y, z, o) => sk.vfx.ring(x, y, z, o);
  let t = 0, waveT = 0, released = false;
  const freeing = []; // pies de arena que se están deshaciendo al soltar
  const isFoe = (e) => !e.dead && !e.prop && !e.member && !e.ally;
  const holdOn = (e) => {
    c.root(e, 0.2);                                              // renovado cada fotograma: dura justo lo que dura la arena
    if (e.orc) e.frozenUntil = Math.max(e.frozenUntil || 0, performance.now() + 200);
    if (e.vel) { e.vel.x = 0; e.vel.z = 0; }                     // ni empujones ni carreras: no se desplaza
    if (e.heavy) { e.kbx = 0; e.kbz = 0; }
  };
  c.linger({
    life: F + H + O,
    update(dt) {
      t += dt;
      const form = Math.min(1, t / F), fade = t > F + H ? Math.min(1, (t - F - H) / O) : 0;
      const grow = form < 1 ? 1 - Math.pow(1 - form, 3) : 1 + 0.04 * Math.sin(t * 3);
      if (fxDisc) fxDisc.setPhase((form < 1 ? form : 1) * (1 - fade), grow * (1 - 0.25 * fade), t);
      // ondas expansivas mientras se forma y, más espaciadas, mientras atrapa
      waveT -= dt;
      if (fade < 1 && waveT <= 0) {
        waveT = form < 1 ? 0.18 : 0.7;
        sk.vfx.ring(at.x, y0 + 0.08, at.z, { r0: R * 0.2, r1: R * (form < 1 ? form + 0.15 : 1.05), dur: 0.7, color: 0xe9c476, opacity: 0.55 * (1 - fade), additive: false });
      }
      if (form < 1 && Math.random() < dt * 14) { const a = Math.random() * TAU, rr = R * form * Math.random(); sk.vfx.sand(at.x + Math.cos(a) * rr, y0 + 0.1, at.z + Math.sin(a) * rr, 1); }
      for (let i = freeing.length - 1; i >= 0; i--) { const f = freeing[i]; f.s.lvl -= dt * 1.4; if (f.s.lvl <= 0 || f.e.dead) { f.s.feet.dispose(); freeing.splice(i, 1); } else { f.s.feet.update(dt, f.s.lvl); if (Math.random() < dt * 8) sk.vfx.sand(f.e.pos.x, f.e.pos.y + 0.1, f.e.pos.z, 1); } }
      const holding = t >= F && t < F + H;
      if (holding) {
        // ATRAPA: todo enemigo que esté dentro del remolino (o que entre) queda inmovilizado hasta el final de los 5 s
        for (const e of c.inCircle(at.x, at.z, R)) {
          if (!isFoe(e) || caught.has(e)) continue;
          caught.set(e, { ringT: 0, puffT: Math.random() * 0.4, feet: sandFeet(e, g.scene), lvl: 0 });
          sk.vfx.sand(e.pos.x, e.pos.y + 0.2, e.pos.z, 4);
          viva.atrapar(e);
          if (!released && caught.size === 1) { audio.sfx && audio.sfx('slurp'); }
        }
        for (const [e, s] of caught) {
          if (e.dead) { if (s.feet) s.feet.dispose(); caught.delete(e); viva.soltar(e); continue; }
          holdOn(e);
          s.lvl = Math.min(1, s.lvl + dt / 1.3);           // se hunde poco a poco (1,3 s) hasta el cuello y ahí se queda
          if (s.feet) s.feet.update(dt, s.lvl);
          // la arena gira alrededor de sus pies: aros que se cierran hacia él y nubecillas de arena
          s.ringT -= dt; s.puffT -= dt;
          const rad = Math.max(0.6, (e.radius || 0.6) * 1.6);
          if (s.ringT <= 0) { s.ringT = 0.32; sk.vfx.ring(e.pos.x, e.pos.y + 0.06, e.pos.z, { r0: rad * 1.4, r1: rad * 0.35, dur: 0.45, color: 0xd8a042, opacity: 0.7, additive: false }); }
          if (s.puffT <= 0) { s.puffT = 0.45; const a = t * 5; sk.vfx.sand(e.pos.x + Math.cos(a) * rad * 0.6, e.pos.y + 0.05, e.pos.z + Math.sin(a) * rad * 0.6, 1); }
        }
      } else if (t >= F + H && !released) {
        // 5 s cumplidos: se sueltan todos a la vez (el estado `root` se agota solo en 0,2 s como mucho) y la arena se dispersa
        released = true;
        for (const e of caught.keys()) if (!e.dead) sk.vfx.sand(e.pos.x, e.pos.y + 0.3, e.pos.z, 3);
        for (const e of caught.keys()) viva.soltar(e);
        // los pies de arena se deshacen en 0,5 s (se ve cómo se liberan) y vuelven a su material
        for (const [e, s] of caught) if (s.feet) freeing.push({ e, s });
        caught.clear();
        sk.vfx.dust && sk.vfx.dust(at.x, y0 + 0.2, at.z, 10, 1.4);
      }
      viva.update(dt, (e) => caught.get(e));
    },
    end() { for (const s of caught.values()) if (s.feet) s.feet.dispose(); for (const f of freeing) f.s.feet.dispose(); caught.clear(); freeing.length = 0; viva.dispose(); if (fxDisc) fxDisc.kill(); },
  });
  audio.sfx && audio.sfx('vortex');
  ui.banner('good', '🟡 ¡Arena movediza!', `Los enemigos atrapados no se mueven durante ${H} s`);
  m.glow = 0.6;
  sk.ward.vanish(m); // el clon amarillo se ha convertido en la arena (el remolino sigue por su cuenta)
  return true;
}

// 🔵 AZUL: Bada acaba de lanzar un poder (HeroSkills.use) → el clon lanza ESE MISMO poder (clase real) a su lado
export function copyPower(sk, key, def, Cls, role) {
  const m = sk.ward && sk.ward.mirrors.find((q) => q.alive && q.job === 'power' && !q.copy && q.state !== 'vanish');
  if (!m || Cls.background || key === sk.key || !(role === 'poder' || role === 'especial')) return;
  sideSpot(sk, m, true);
  const ghost = ghostOf(sk, m);
  const c = new Cls(sk.hs, def);
  c.p = ghost; c.pose = ghost.pose; c.key = 'clon:' + key; c.role = role;
  let ok = false;
  try { ok = c.begin(); } catch (e) { console.warn('clon azul:', e); }
  if (!ok) { c.dispose(); return; }
  m.copy = c; m.ghost = ghost;
  // ATAQUE COMBINADO: si el poder sabe hacerlo (Haboob), la copia y el original avanzan juntos y se fusionan
  const orig = sk.hs.cur && sk.hs.cur.key === key ? sk.hs.cur : null;
  if (orig && orig.twinWith) orig.twinWith(c);
  ui.banner('good', '🔵 ¡Ataque doble!', `El clon azul lanza ${def.name} contigo`);
}
// el clon azul se coloca a la derecha de Bada, mirando hacia donde mira ella (se ven bien los dos)
function sideSpot(sk, m, snap) {
  const p = sk.p, f = p.facing, rx = -Math.cos(f), rz = Math.sin(f), d = 1.9;
  const tx = p.pos.x + rx * d, tz = p.pos.z + rz * d;
  const k = snap ? 1 : 0.18;
  m.x += (tx - m.x) * k; m.z += (tz - m.z) * k;
  m.y = p.floorY ? p.floorY(m.x, m.z, p.pos.y + 1.2) : terrainH(m.x, m.z);
  m.face = f;
}
// jugador "fantasma" para el poder copiado: hereda todo de Bada pero con su propia posición, pose y modelo (el clon)
function ghostOf(sk, m) {
  const p = sk.p, g = Object.create(p);
  g.pos = new THREE.Vector3(m.x, m.y, m.z); g.facing = m.face;
  g.pose = { rx: 0, rz: 0, sy: 1, dy: 0, spin: 0, hidden: false, sc: 1 };
  g.vx = g.vy = g.vz = 0; g.casting = 0; g.scripted = false; g.powerAnim = 0; g.locked = false;
  const bones = {};
  m.main.copy.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  if (p.model && p.model.bones) for (const k in p.model.bones) { const b = p.model.bones[k]; if (b && bones[b.name]) bones[k] = bones[b.name]; }
  g.model = { root: m.main.group, body: m.main.copy, bones, mixer: p.model && p.model.mixer, clips: p.model ? p.model.clips : {}, height: p.model ? p.model.height : p.H, boneFx: null };
  return g;
}
function tickPower(sk, m, dt) {
  if (m.state === 'vanish') return;
  if (m.copy) {
    // mientras dura el poder copiado, el clon se queda donde lo lanzó (la tormenta sale de él) y copia los gestos
    m.ghost.pos.set(m.x, m.y, m.z); m.ghost.facing = m.face;
    const c = sk.g.combat, s0 = c.src; c.src = m.copy;
    let done = true;
    try { done = m.copy.update(dt); } catch (e) { console.warn('clon azul:', e); }
    c.src = s0;
    if (done) { m.copy.dispose(); m.copy = null; sk.ward.vanish(m); } // poder ejecutado → desaparece
    return;
  }
  sideSpot(sk, m, false);
  m.jobT += dt;
  if (m.jobT > m.wait) { ui.banner('find', '🔵', 'El clon azul se desvanece: no has lanzado ningún poder'); sk.ward.vanish(m); }
}

/* 🔴 ROJO — RASTREADOR: anda con su propia animación (correr / reposo) usando el esqueleto del clon */
function makeRunner(sk, m) {
  const clips = sk.p.model && sk.p.model.clips;
  if (!clips || !clips.run) return;
  m.mixer = new THREE.AnimationMixer(m.main.copy);
  m.acts = {};
  for (const k of ['run', 'idle']) if (clips[k]) m.acts[k] = m.mixer.clipAction(clips[k]);
  m.anim = '';
  setAnim(m, 'idle');
}
function setAnim(m, name) {
  if (!m.mixer || m.anim === name || !m.acts[name]) return;
  const next = m.acts[name];
  next.reset().fadeIn(0.2).play();
  if (m.acts[m.anim]) m.acts[m.anim].fadeOut(0.2);
  m.anim = name;
}
// señalización: marca en el mapa, marcador agrandado, columna roja y aviso con distancia y rumbo desde Bada
function signal(sk, m, v) {
  const g = sk.g, P = sk.p.pos;
  g.markFound(v, true);
  v.signalUntil = performance.now() + 9000;
  const dx = v.wpos.x - P.x, dz = v.wpos.z - P.z, rumbo = ['sur', 'sureste', 'este', 'noreste', 'norte', 'noroeste', 'oeste', 'suroeste'][(Math.round(Math.atan2(dx, dz) / (Math.PI / 4)) + 8) % 8];
  const extra = g.isBlocked(v) ? ' · está atrapado' : v.thirsty ? ' · tiene sed' : '';
  ui.banner('find', `📍 ¡Localizado! ${v.info.label}`, `A ${Math.round(Math.hypot(dx, dz))} m hacia el ${rumbo}${extra}`);
  const base = new THREE.Vector3(v.wpos.x, v.wpos.y, v.wpos.z);
  if (sk.v2) sk.v2.beam(base, base.clone().setY(base.y + 26), { r: 0.35, color: 0xff5a5a, opacity: 0.75, life: 2.2 });
  for (const r1 of [2, 4]) sk.vfx.ring(v.wpos.x, v.wpos.y + 0.05, v.wpos.z, { r0: 0.3, r1, dur: 0.9, color: 0xff2e2e, opacity: 0.8 });
}
// ¿hay un sólido que no se puede subir en (x, z) a la altura del clon?
function blockedAt(sk, x, z, y) {
  const w = sk.g.world, r = 0.35;
  if (Math.abs(x) > 117 || Math.abs(z) > 117) return true;
  return w.solidsNear(x - r, x + r, z - r, z + r, []).some((s) => !s.dyn && x + r > s.x0 && x - r < s.x1 && z + r > s.z0 && z - r < s.z1 && s.y1 > y + 0.9 && s.y0 < y + 1.6);
}
// SALTO DE ESPEJISMO: si una pared le corta el paso, el clon se desvanece y reaparece unos metros más allá
// (es una ilusión de arena); nunca se queda atascado
function blinkToward(sk, m, tx, tz) {
  const dx = tx - m.x, dz = tz - m.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, p = sk.p;
  for (let d = Math.min(9, L); d >= 1.5; d -= 0.75) {
    const x = m.x + ux * d, z = m.z + uz * d, y = p.floorY ? p.floorY(x, z, Math.max(m.y, terrainH(x, z)) + 6) : terrainH(x, z);
    if (!blockedAt(sk, x, z, y)) {
      sk.ward.puff(m.x, m.y, m.z, 0.7, 0xff2e2e);
      m.x = x; m.z = z; m.y = y;
      sk.ward.puff(x, y, z, 0.7, 0xff2e2e);
      m.glow = 0.6;
      return true;
    }
  }
  return false;
}
// salto largo de espejismo: último recurso cuando ni andando ni con saltos cortos se acerca (muros, fosos, alturas)
function leap(sk, m, tx, tz) {
  const dx = tx - m.x, dz = tz - m.z, L = Math.hypot(dx, dz) || 1, p = sk.p;
  const lejos = Math.min(L, 24);
  for (const d of [lejos, lejos * 0.75, lejos * 0.5, lejos + 4]) {
    for (const off of [0, 0.35, -0.35, 0.8, -0.8]) {
      const a = Math.atan2(dx, dz) + off, x = m.x + Math.sin(a) * d, z = m.z + Math.cos(a) * d;
      if (Math.hypot(tx - x, tz - z) > L - 1) continue;
      const y = p.floorY ? p.floorY(x, z, terrainH(x, z) + 6) : terrainH(x, z);
      if (blockedAt(sk, x, z, y)) continue;
      sk.ward.puff(m.x, m.y, m.z, 0.7, 0xff2e2e);
      m.x = x; m.z = z; m.y = y;
      sk.ward.puff(x, y, z, 0.7, 0xff2e2e);
      return true;
    }
  }
  return false;
}
function moveTo(sk, m, tx, tz, dt) {
  const p = sk.p, R = m.res, sp = (p.stats ? p.stats.speed : 6) * 1.35;
  const dx = tx - m.x, dz = tz - m.z, L = Math.hypot(dx, dz);
  if (L < 0.05) return L;
  const a0 = Math.atan2(dx, dz), step = Math.min(L, sp * dt);
  for (const off of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
    const a = a0 + off, x = m.x + Math.sin(a) * Math.max(step, 0.7), z = m.z + Math.cos(a) * Math.max(step, 0.7);
    const y = p.floorY ? p.floorY(x, z, m.y + 1.2) : terrainH(x, z);
    if (y > m.y + 1.2 || blockedAt(sk, x, z, y)) continue;
    m.x += Math.sin(a) * step; m.z += Math.cos(a) * step;
    m.y = p.floorY ? p.floorY(m.x, m.z, m.y + 1.2) : terrainH(m.x, m.z);
    m.face += angD(m.face, a) * Math.min(1, dt * 10);
    break;
  }
  // progreso real: si en 1,5 s no se ha acercado al menos 2 m, salta (así nunca se queda dando vueltas)
  if (R.goal !== `${Math.round(tx)},${Math.round(tz)}`) { R.goal = `${Math.round(tx)},${Math.round(tz)}`; R.best = L; R.stuck = 0; R.fails = 0; }
  if (L < R.best - 2) { R.best = L; R.stuck = 0; R.fails = 0; } else R.stuck += dt;
  if (R.stuck > 1.5) {
    R.stuck = 0; R.fails++;
    if (R.fails > 1 || !blinkToward(sk, m, tx, tz)) leap(sk, m, tx, tz);
    R.best = Math.hypot(tx - m.x, tz - m.z);
  }
  return Math.hypot(tx - m.x, tz - m.z);
}
function tickRescue(sk, m, dt) {
  if (m.state === 'vanish') return;
  const g = sk.g, R = m.res;
  R.t += dt; R.total += dt;
  m.glow = Math.max(0, (m.glow || 0) - dt * 2);
  m.owner.pos.set(m.x, m.y, m.z); m.owner.facing = m.face;
  if (g.state !== 'playing') { setAnim(m, 'idle'); return; } // juego en pausa / transición: espera quieto
  if (R.total > (sk.def.rescueMax || 150)) { abortRescue(sk, m, 'El clon rojo termina el rastreo'); return; }
  if (R.st === 'go') {
    const v = R.target;
    if (!v || v.state !== 'waiting' || g.bubbles.has(v)) { abortRescue(sk, m, 'El rescate ya no hace falta'); return; }
    const d = moveTo(sk, m, v.wpos.x, v.wpos.z, dt);
    setAnim(m, 'run');
    // señal roja sobre la persona a la que va
    R.pingT -= dt;
    if (R.pingT <= 0) { R.pingT = 0.8; sk.vfx.ring(v.wpos.x, v.wpos.y + 0.05, v.wpos.z, { r0: 0.3, r1: 1.6, dur: 0.5, color: 0xff2e2e, opacity: 0.7 }); }
    if (d < 4 && Math.abs(v.wpos.y - m.y) > 1.6) { m.x = v.wpos.x + Math.sin(m.face) * -1.1; m.z = v.wpos.z + Math.cos(m.face) * -1.1; m.y = v.wpos.y; sk.ward.puff(m.x, m.y, m.z, 0.6, 0xff2e2e); } // sube / baja de un salto de espejismo
    if (Math.hypot(v.wpos.x - m.x, v.wpos.z - m.z) < 2.2 && Math.abs(v.wpos.y - m.y) < 2) {
      m.face = Math.atan2(v.wpos.x - m.x, v.wpos.z - m.z);
      if (v._cloneClaim === m) v._cloneClaim = null;
      if (g.pickupBy(v, m.owner)) {
        R.carry = v; R.st = 'return'; R.t = 0;
        if (sk.v2) sk.v2.beam(new THREE.Vector3(m.x, m.y + sk.p.H * 0.6, m.z), new THREE.Vector3(v.wpos.x, v.wpos.y + (v.height || 1) * 0.5, v.wpos.z), { r: 0.07, color: 0xff6a6a, opacity: 0.8, life: 0.3 });
      } else abortRescue(sk, m, `No se ha podido recoger a ${v.info.label}`);
    }
    return;
  }
  if (R.st === 'return') {
    const v = R.carry, S = CFG.SAFE;
    if (!v || v.state !== 'carried') { R.carry = null; abortRescue(sk, m, null); return; }
    const d = moveTo(sk, m, S.x, S.z, dt);
    setAnim(m, 'run');
    if (d < S.r * 0.55) {
      // ENTREGA: completado el rescate, el clon desaparece
      const at = new THREE.Vector3(m.x, m.y, m.z);
      if (g.deliverByClone(v, at)) { R.carry = null; if (sk.ward && !sk.ward.done) sk.ward.vanish(m); }
    }
  }
}
// el clon rojo se va sin completar el rescate: suelta a la víctima (vuelve a esperar donde está) y desaparece
export function abortRescue(sk, m, msg) {
  if (m.res && m.res.target && m.res.target._cloneClaim === m) m.res.target._cloneClaim = null;
  if (m.res && m.res.carry) { sk.g.releaseVictim(m.res.carry); m.res.carry = null; }
  if (msg) ui.banner('find', '🔴', msg);
  if (sk.ward && !sk.ward.done) sk.ward.vanish(m);
}

export function tickJobs(sk, dt) {
  const w = sk.ward;
  if (!w) return;
  for (const m of w.mirrors) {
    if (!m.alive || !m.job) continue;
    if (m.job === 'power') tickPower(sk, m, dt);
    else if (m.job === 'rescue') tickRescue(sk, m, dt);
    if (w.done) return; // una entrega puede haber terminado la misión (y limpiado los poderes)
  }
}
// limpieza: ningún proceso queda vivo (poder copiado detenido, víctima en burbuja liberada)
export function disposeJobs(sk) {
  const w = sk.ward;
  if (!w) return;
  for (const m of w.mirrors) {
    if (m.copy) { m.copy.dispose(); m.copy = null; }
    if (m.res && m.res.target && m.res.target._cloneClaim === m) m.res.target._cloneClaim = null;
    if (m.res && m.res.carry) { sk.g.releaseVictim(m.res.carry); m.res.carry = null; }
  }
}
