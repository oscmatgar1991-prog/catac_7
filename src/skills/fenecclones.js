import * as THREE from 'three';
import { terrainH, CFG } from '../terrain.js';
import { ui } from '../ui.js';
import { Audio3D as audio } from '../audio.js';

/* ======================================================================
   CLONES ESPECIALIZADOS DE BADA (escudo de Espejismos)
   El escudo crea tres clones alrededor de Bada (ella sigue siendo morada):
     🔵 AZUL · PODER       → copia el próximo poder que lance Bada (mismo poder real, a su lado, a la vez)
     🔴 ROJO · RASTREADOR  → sale solo a buscar a una víctima, la recoge con la burbuja de rescate, la lleva al
                             refugio y la entrega (cuenta como un rescate más)
     🟡 AMARILLO · ARENA   → ARENA MOVEDIZA: abre un remolino de arena en el suelo junto al enemigo más cercano que
                             Bada tiene delante; los enemigos que atrapa quedan inmovilizados 5 s y después se liberan
   Los tres son de UN SOLO USO: desaparecen justo cuando su especialidad se ha completado (poder ejecutado, víctima
   entregada y registrada, arena lanzada). Su desaparición no anula lo que ya han hecho.

   SELECCIÓN: la decide SIEMPRE el jugador. Nada se activa solo ni hay opción marcada de antemano.
     · 1.ª pulsación de ESCUDO → aparecen los 3 clones (solo protegen).
     · 2.ª pulsación → se abre el panel con los tres clones.
     · Elegir: tocar / hacer clic en su botón, o teclas 7 · 8 · 9. Con Tab, rueda o LB se marca uno y ESCUDO confirma.
     · ESCUDO sin nada marcado, «Cancelar» o unos segundos sin tocar → se cierra sin gastar ningún clon.
     Solo el clon elegido actúa; los otros dos se quedan disponibles.
   ====================================================================== */
export const CLONE_ROLES = [
  { id: 'power', label: 'PODER', name: 'azul', icon: '🔵', color: 0x2f7bff, trail: 0x9cc4ff },
  { id: 'rescue', label: 'RASTREADOR', name: 'rojo', icon: '🔴', color: 0xff2e2e, trail: 0xff9c9c },
  { id: 'sand', label: 'ARENA MOVEDIZA', name: 'amarillo', icon: '🟡', color: 0xffcc1a, trail: 0xfff0a0 },
];
const SEL_IDLE = 12;      // segundos sin tocar nada → la selección se cierra sola
const SEL_GUARD = 0.35;   // margen tras abrir la selección (una doble pulsación rápida no confirma por accidente)

const _v = new THREE.Vector3();
const TAU = Math.PI * 2;
const angD = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/* ---------------- SELECCIÓN ---------------- */
// panel con los tres clones (vale con el dedo, el ratón y el teclado)
let panelEl = null;
const KEYS = { power: 7, rescue: 8, sand: 9 };
const HINT = { power: 'copia tu próximo poder', rescue: 'busca y rescata', sand: 'atrapa enemigos' };
function panel(sk) {
  if (typeof document === 'undefined') return;
  if (!panelEl) {
    panelEl = document.createElement('div'); panelEl.id = 'clone-pick';
    panelEl.style.cssText = 'position:fixed;left:50%;top:58%;transform:translate(-50%,-50%);z-index:40;display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:min(96vw,640px);touch-action:manipulation;font-family:inherit';
    document.body.appendChild(panelEl);
  }
  panelEl.textContent = '';
  const btn = (html, color, on, off, tap) => {
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; b.disabled = off;
    b.style.cssText = `min-width:128px;min-height:64px;padding:8px 12px;border-radius:14px;border:3px solid ${color};background:${on ? color : 'rgba(18,14,30,.86)'};color:${on ? '#111' : '#fff'};font:700 14px/1.25 inherit;font-family:inherit;opacity:${off ? 0.35 : 1};cursor:pointer`;
    // pointerdown + detener: un toque = una elección, y no llega al juego (ni cámara ni ataque)
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!off) tap(); });
    panelEl.appendChild(b);
  };
  const alive = sk.ward.alive;
  for (const role of CLONE_ROLES) {
    const m = alive.find((q) => q.role === role);
    btn(`${role.icon} ${role.label}<br><small style="font-weight:500">${m ? HINT[role.id] : 'no disponible'} · tecla ${KEYS[role.id]}</small>`, '#' + role.color.toString(16).padStart(6, '0'), !!m && sk.ward.sel === m, !m, () => chooseClone(sk, role.id));
  }
  btn('✖ Cancelar', '#9a96ad', sk.ward.sel === 'cancel', false, () => { closeSelect(sk); });
}
export function selectOptions(sk) { return [...sk.ward.alive, 'cancel']; }
export function openSelect(sk) {
  sk.selecting = true; sk.selIdx = -1; sk.selT = 0; sk.selIdle = 0; sk.ward.sel = null; sk.selAlive = sk.ward.alive.length;
  panel(sk);
  audio.sfx && audio.sfx('shimmer');
}
export function cycleSelect(sk, dir = 1) {
  if (!sk.selecting) return false;
  const opts = selectOptions(sk), n = opts.length;
  sk.selIdx = sk.selIdx < 0 ? (dir < 0 ? n - 1 : 0) : ((sk.selIdx + (dir < 0 ? -1 : 1)) % n + n) % n;
  sk.selIdle = 0; sk.ward.sel = opts[sk.selIdx];
  panel(sk);
  audio.click && audio.click();
  return true;
}
export function closeSelect(sk) { sk.selecting = false; if (sk.ward) sk.ward.sel = null; if (panelEl) { panelEl.remove(); panelEl = null; } }
export function tickSelect(sk, dt) {
  if (!sk.selecting) return;
  sk.selT += dt; sk.selIdle += dt;
  const alive = sk.ward.alive;
  if (!alive.length) { closeSelect(sk); return; }
  if (alive.length !== sk.selAlive) { sk.selAlive = alive.length; sk.selIdx = -1; sk.ward.sel = null; panel(sk); } // un golpe ha roto un clon: hay que volver a elegir
  if (sk.selIdle > SEL_IDLE) { closeSelect(sk); ui.banner('find', '🪞', 'Selección de clon cerrada'); }
}
// ELECCIÓN DIRECTA del jugador: solo actúa el clon de ese color
export function chooseClone(sk, id) {
  if (!sk.selecting || !sk.ward || sk.selT < SEL_GUARD || sk.g.state !== 'playing') return false;
  const m = sk.ward.alive.find((q) => q.role && q.role.id === id);
  if (!m) return false;
  closeSelect(sk);
  if (id === 'rescue') { m.x = sk.p.pos.x + Math.sin(sk.p.facing) * 1.2; m.z = sk.p.pos.z + Math.cos(sk.p.facing) * 1.2; m.y = sk.p.pos.y; }
  return startJob(sk, m);
}
export function confirmSelect(sk) {
  if (sk.selT < SEL_GUARD) return true; // demasiado rápido: no confirma nada por accidente
  const o = sk.ward.sel;
  if (!o || o === 'cancel') { closeSelect(sk); ui.banner('find', '🪞', 'Selección cancelada · los clones siguen protegiéndote'); return true; }
  return chooseClone(sk, o.role.id);
}

/* ---------------- ESPECIALIDADES ---------------- */
function startJob(sk, m) {
  m.job = m.role.id; m.st = 0; m.jobStarted = false;
  m.face = sk.p.facing;
  if (m.job === 'sand') return quicksand(sk, m);
  if (m.job === 'power') {
    m.jobT = 0; m.wait = sk.def.powerWait || 18;
    ui.banner('find', '🔵 Clon azul listo', 'Copiará el próximo poder que lances (a tu lado, a la vez)');
    return true;
  }
  if (m.job === 'rescue') {
    m.res = { st: 'search', t: 0, idle: 0, target: null, stuck: 0, pingT: 0, total: 0 };
    m.owner = { pos: new THREE.Vector3(m.x, m.y, m.z), facing: m.face };
    m.res.seen = new Set();
    makeRunner(sk, m);
    ui.banner('find', '🔴 Clon rastreador en marcha', 'Sale a buscar a quien falta por rescatar y te señala dónde está');
    return true;
  }
  return false;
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
function quicksand(sk, m) {
  const g = sk.g, c = g.combat, p = sk.p, d = sk.def;
  if (!c) { m.job = null; return false; }
  const at = sandSpot(sk), R = d.sandRadius, F = d.sandForm, H = d.sandHold, O = d.sandFade;
  const gy = (x, z) => (p.floorY ? p.floorY(x, z, terrainH(x, z) + 2) : terrainH(x, z));
  const y0 = gy(at.x, at.z);
  // el clon amarillo lanza la arena: rayo dorado hasta el punto y se deshace en arena
  sk.vfx.bolt && sk.vfx.bolt(new THREE.Vector3(m.x, m.y + p.H * 0.6, m.z), new THREE.Vector3(at.x, y0 + 0.3, at.z), { color: 0xffd860, life: 0.3, jag: 0.25, segs: 9 });
  sk.vfx.sand(m.x, m.y + 0.3, m.z, 5);
  const fxDisc = sk.v2 ? sk.v2.quicksand(at.x, at.z, { r: R, hf: gy }) : null;
  const caught = new Map(); // objetivo → { ringT, puffT }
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
          if (!released && caught.size === 1) { audio.sfx && audio.sfx('slurp'); }
        }
        for (const [e, s] of caught) {
          if (e.dead) { if (s.feet) s.feet.dispose(); caught.delete(e); continue; }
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
        // los pies de arena se deshacen en 0,5 s (se ve cómo se liberan) y vuelven a su material
        for (const [e, s] of caught) if (s.feet) freeing.push({ e, s });
        caught.clear();
        sk.vfx.dust && sk.vfx.dust(at.x, y0 + 0.2, at.z, 10, 1.4);
      }
    },
    end() { for (const s of caught.values()) if (s.feet) s.feet.dispose(); for (const f of freeing) f.s.feet.dispose(); caught.clear(); freeing.length = 0; if (fxDisc) fxDisc.kill(); },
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
// siguiente objetivo: primero quien aún no se ha encontrado; entre iguales, el más cercano al clon
function pickTarget(sk, m) {
  const g = sk.g;
  let best = null, bd = Infinity;
  for (const v of g.victims) {
    if (v.state !== 'waiting' || v.hidden || g.bubbles.has(v) || m.res.seen.has(v)) continue;
    if (v._cloneClaim && v._cloneClaim !== m && v._cloneClaim.alive && v._cloneClaim.job === 'rescue') continue; // ya va otro clon a por ella
    const d = Math.hypot(v.wpos.x - m.x, v.wpos.z - m.z) + (v.found ? 1000 : 0);
    if (d < bd) { bd = d; best = v; }
  }
  return best;
}
// señalización: marca en el mapa, marcador agrandado, columna roja y aviso con distancia y rumbo desde Bada
function signal(sk, m, v) {
  const g = sk.g, P = sk.p.pos;
  m.res.seen.add(v);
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
  // lo que ve al pasar también queda localizado
  for (const v of g.victims) if (v.state === 'waiting' && !v.hidden && !v.found && Math.hypot(v.wpos.x - m.x, v.wpos.z - m.z) < 14 && Math.abs(v.wpos.y - m.y) < 10) signal(sk, m, v);
  if (R.st === 'search') {
    const v = pickTarget(sk, m);
    if (v) { R.target = v; v._cloneClaim = m; R.st = 'go'; R.t = 0; setAnim(m, 'run'); }
    else {
      R.idle += dt; setAnim(m, 'idle');
      if (R.idle > 1) abortRescue(sk, m, R.seen.size ? '🔴 Rastreo completado: todos localizados' : 'No queda nadie que buscar');
    }
    return;
  }
  if (R.st === 'go') {
    const v = R.target;
    if (!v || v.state !== 'waiting' || g.bubbles.has(v)) { if (v && v._cloneClaim === m) v._cloneClaim = null; R.st = 'search'; R.target = null; return; } // se la han llevado: busca otra
    const d = moveTo(sk, m, v.wpos.x, v.wpos.z, dt);
    setAnim(m, 'run');
    // señal roja sobre la víctima a la que va
    R.pingT -= dt;
    if (R.pingT <= 0) { R.pingT = 0.8; sk.vfx.ring(v.wpos.x, v.wpos.y + 0.05, v.wpos.z, { r0: 0.3, r1: 1.6, dur: 0.5, color: 0xff2e2e, opacity: 0.7 }); }
    if (d < 4 && Math.abs(v.wpos.y - m.y) > 1.6) { m.x = v.wpos.x + Math.sin(m.face) * -1.1; m.z = v.wpos.z + Math.cos(m.face) * -1.1; m.y = v.wpos.y; sk.ward.puff(m.x, m.y, m.z, 0.6, 0xff2e2e); } // sube / baja de un salto de espejismo
    if (Math.hypot(v.wpos.x - m.x, v.wpos.z - m.z) < 2.2 && Math.abs(v.wpos.y - m.y) < 2) {
      m.face = Math.atan2(v.wpos.x - m.x, v.wpos.z - m.z);
      signal(sk, m, v);
      if (v._cloneClaim === m) v._cloneClaim = null;
      // rescata a la primera persona que puede llevarse (una por activación); a las demás solo las señala
      const lejosDeBada = Math.hypot(v.wpos.x - sk.p.pos.x, v.wpos.z - sk.p.pos.z) >= 5;
      if (!R.rescued && lejosDeBada && g.pickupBy(v, m.owner)) {
        R.carry = v; R.st = 'return'; R.t = 0;
        if (sk.v2) sk.v2.beam(new THREE.Vector3(m.x, m.y + sk.p.H * 0.6, m.z), new THREE.Vector3(v.wpos.x, v.wpos.y + (v.height || 1) * 0.5, v.wpos.z), { r: 0.07, color: 0xff6a6a, opacity: 0.8, life: 0.3 });
      } else { R.st = 'search'; R.target = null; }
    }
    return;
  }
  if (R.st === 'return') {
    const v = R.carry, S = CFG.SAFE;
    if (!v || v.state !== 'carried') { R.carry = null; R.st = 'search'; return; }
    const d = moveTo(sk, m, S.x, S.z, dt);
    setAnim(m, 'run');
    if (d < S.r * 0.55) {
      // ENTREGA: al quedar registrada, sigue rastreando a quien falte
      const at = new THREE.Vector3(m.x, m.y, m.z);
      if (g.deliverByClone(v, at)) { R.carry = null; R.rescued = true; R.st = 'search'; R.idle = 0; }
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
