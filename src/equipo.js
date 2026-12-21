/* EQUIPO FÍSICO DE LOS PREMIOS
   Cada premio conseguido se ve sobre el héroe: no cambia ningún modelo ni esqueleto. Cada objeto es una pieza 3D propia (materiales PBR)
   que sigue a un HUESO del héroe (cintura, cabeza, espalda…) con un desplazamiento en metros que se escala con la altura del héroe.
   Para que valga con los 8 héroes (aunque cada hueso tenga sus propios ejes) se guarda la orientación del hueso en reposo y solo se
   aplica la rotación que la animación añade sobre ella.
   Las animaciones de activación (brújula holográfica, cantimplora, destellos del casco…) viven aquí; la lógica del premio, en premios.js. */
import * as THREE from 'three';
import { addExtra } from './skills/animesp.js';
import { buildDron } from './dron.js';
import { buildBrazos } from './brazos.js';
import { buildTrajePieza, buildChaleco, buildCapsulaDev } from './ropa.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const FLASK_T = 2.6;   // duración de la animación de beber (s)
const clamp01 = (v) => Math.min(1, Math.max(0, v));
// aparición con ligero rebote (easeOutBack) y retirada suave
const pop = (u) => { const c = 1.4, x = u - 1; return u <= 0 ? 0 : u >= 1 ? 1 : 1 + (c + 1) * x * x * x + c * x * x; };
const mat = (color, { metal = 0.1, rough = 0.6, emissive = 0x000000, ei = 0, opacity = 1, add = false } = {}) => {
  const m = new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei, transparent: opacity < 1 || add, opacity });
  if (add) { m.blending = THREE.AdditiveBlending; m.depthWrite = false; }
  return m;
};
const mesh = (geo, m, parent, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1 } = {}) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz);
  o.castShadow = false; o.receiveShadow = false;
  parent.add(o);
  return o;
};
const GOLD = () => mat(0xd9a920, { metal: 0.95, rough: 0.26 });
const GOLD_D = () => mat(0x8a6a14, { metal: 0.9, rough: 0.4 });
const STEEL = () => mat(0xc3ccd6, { metal: 0.95, rough: 0.24 });
const TITAN = () => mat(0x2a2d33, { metal: 0.9, rough: 0.34 });
const TURQ = () => mat(0x23c9bd, { metal: 0.5, rough: 0.3, emissive: 0x0b7d76, ei: 0.5 });
const YELL = () => mat(0xffc400, { metal: 0.2, rough: 0.5, emissive: 0x4a3600, ei: 0.25 });

/* ---------- 🧭 BRÚJULA MÁGICA: cuerpo de oro, cristal azul, grabados y partículas de energía ---------- */
function buildBrujula() {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.03, 28), GOLD(), body);
  mesh(new THREE.TorusGeometry(0.063, 0.0065, 10, 32), GOLD(), body, { y: 0.015, rx: Math.PI / 2 });
  mesh(new THREE.TorusGeometry(0.046, 0.003, 8, 28), GOLD_D(), body, { y: 0.0165, rx: Math.PI / 2 });
  for (let i = 0; i < 8; i++) { // grabados: marcas del rumbo y runas
    const a = (i / 8) * Math.PI * 2, r = i % 2 ? 0.052 : 0.054;
    mesh(new THREE.BoxGeometry(0.004, 0.004, i % 2 ? 0.008 : 0.014), GOLD_D(), body, { x: Math.sin(a) * r, y: 0.017, z: Math.cos(a) * r, ry: a });
  }
  // cristal central azul luminoso
  const crystal = mesh(new THREE.OctahedronGeometry(0.027, 1), mat(0x2aa8ff, { metal: 0.1, rough: 0.08, emissive: 0x1a8cff, ei: 1.8, opacity: 0.92 }), body, { y: 0.034, sy: 1.25 });
  const halo = mesh(new THREE.SphereGeometry(0.05, 14, 10), mat(0x3ab6ff, { add: true, opacity: 0.28 }), body, { y: 0.034 });
  // aguja y anillo de exploración
  mesh(new THREE.ConeGeometry(0.008, 0.05, 6), GOLD(), body, { y: 0.022, rz: Math.PI / 2, x: 0.01 });
  // correa y hebilla (se engancha al cinturón)
  mesh(new THREE.BoxGeometry(0.03, 0.06, 0.012), mat(0x3a2a1a, { rough: 0.8 }), g, { y: 0.0, z: -0.04, rx: 0 });
  mesh(new THREE.BoxGeometry(0.032, 0.012, 0.016), GOLD(), g, { y: -0.01, z: -0.048 });
  body.rotation.x = Math.PI / 2;           // la esfera mira hacia fuera del cinturón (+Z del objeto)
  // partículas de energía que orbitan el cristal
  const N = 14, pos = new Float32Array(N * 3), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x7fd4ff, size: 0.012, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  pts.frustumCulled = false;
  g.add(pts);
  g.userData.tick = (t, power) => {
    for (let i = 0; i < N; i++) {
      const a = t * (0.8 + (i % 3) * 0.35) + i * 2.4, r = 0.045 + 0.02 * Math.sin(t * 2 + i), h = 0.05 + 0.03 * Math.sin(t * 1.3 + i * 1.7);
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.sin(a) * r; pos[i * 3 + 2] = h;
    }
    pg.attributes.position.needsUpdate = true;
    const k = 1 + power * 1.2;
    crystal.material.emissiveIntensity = 1.5 + 0.5 * Math.sin(t * 3) + power * 2;
    halo.scale.setScalar(k * (1 + 0.08 * Math.sin(t * 4)));
    crystal.rotation.y = t * (1 + power * 4);
  };
  return g;
}

/* holograma de la brújula: aro con rumbos y una flecha que apunta al objetivo (se dibuja plano sobre la mano/cintura) */
function buildHolo() {
  const g = new THREE.Group();
  const add = (c, o) => mat(c, { add: true, opacity: o });
  const ring = mesh(new THREE.RingGeometry(0.2, 0.215, 64), add(0x5fd0ff, 0.75), g, { rx: -Math.PI / 2 });
  mesh(new THREE.RingGeometry(0.13, 0.135, 48), add(0x5fd0ff, 0.4), g, { rx: -Math.PI / 2 });
  mesh(new THREE.CircleGeometry(0.2, 48), add(0x1a7cc8, 0.16), g, { rx: -Math.PI / 2, y: -0.002 });
  for (let i = 0; i < 16; i++) { // marcas del aro
    const a = (i / 16) * Math.PI * 2, L = i % 4 === 0 ? 0.04 : 0.018;
    mesh(new THREE.PlaneGeometry(0.006, L), add(0x9fe6ff, 0.85), g, { x: Math.sin(a) * (0.2 - L / 2), z: Math.cos(a) * (0.2 - L / 2), rx: -Math.PI / 2, rz: -a });
  }
  // norte (rombo)
  mesh(new THREE.CircleGeometry(0.018, 4), add(0xffd24a, 0.95), g, { z: -0.245, rx: -Math.PI / 2, y: 0.001, rz: Math.PI / 4 });
  // flecha hacia el huevo
  const arrow = new THREE.Group(); g.add(arrow);
  const sh = new THREE.Shape(); sh.moveTo(0, 0.17); sh.lineTo(0.05, 0.02); sh.lineTo(0.016, 0.04); sh.lineTo(0.016, -0.1); sh.lineTo(-0.016, -0.1); sh.lineTo(-0.016, 0.04); sh.lineTo(-0.05, 0.02); sh.closePath();
  const ar = mesh(new THREE.ShapeGeometry(sh), add(0xffe08a, 0.95), arrow, { rx: -Math.PI / 2, y: 0.004 });
  mesh(new THREE.ShapeGeometry(sh), add(0xff9a2a, 0.5), arrow, { rx: -Math.PI / 2, y: 0.002, sx: 1.25, sy: 1.12 });
  g.userData = { arrow, ring, ar };
  g.traverse((o) => { if (o.material) { o.material.depthTest = false; o.renderOrder = 20; } });   // el holograma se lee siempre, aunque el cuerpo lo tape
  g.visible = false;
  return g;
}

/* ---------- 💧 CANTIMPLORA DE ENERGÍA: metal plateado con detalles turquesa y depósito translúcido luminoso ---------- */
function buildCantimplora() {
  const g = new THREE.Group();
  const shell = new THREE.Group(); g.add(shell);
  mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 28), STEEL(), shell, { sz: 0.55 });          // cuerpo achatado
  mesh(new THREE.TorusGeometry(0.075, 0.007, 8, 32), TURQ(), shell, { y: 0.075, rx: Math.PI / 2, sz: 0.55 });
  mesh(new THREE.TorusGeometry(0.075, 0.007, 8, 32), TURQ(), shell, { y: -0.075, rx: Math.PI / 2, sz: 0.55 });
  // depósito translúcido con energía
  const tank = mesh(new THREE.BoxGeometry(0.074, 0.13, 0.012), mat(0x35f0e0, { metal: 0.0, rough: 0.1, emissive: 0x18d9cb, ei: 1.1, opacity: 0.78 }), shell, { z: 0.047 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.146, 0.008), STEEL()); frame.position.z = 0.043; shell.add(frame);
  const fill = mesh(new THREE.BoxGeometry(0.062, 0.1, 0.006), mat(0xbafff8, { add: true, opacity: 0.55 }), shell, { z: 0.056 });
  // tapón y cierres metálicos
  mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.03, 18), STEEL(), shell, { y: 0.115 });
  mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 18), TURQ(), shell, { y: 0.134 });
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.014, 0.035, 0.03), STEEL(), shell, { x: s * 0.082, y: 0.06 });
    mesh(new THREE.TorusGeometry(0.012, 0.004, 6, 14), STEEL(), shell, { x: s * 0.088, y: 0.082, ry: Math.PI / 2 });
  }
  mesh(new THREE.BoxGeometry(0.1, 0.05, 0.014), mat(0x2a2f36, { rough: 0.7 }), g, { z: -0.05, y: 0.04 }); // correa al cinturón
  g.userData.tick = (t, power) => {
    tank.material.emissiveIntensity = 1.0 + 0.35 * Math.sin(t * 2.4) + power * 1.6;
    fill.material.opacity = 0.4 + 0.2 * Math.sin(t * 2.4 + 1) + power * 0.3;
    fill.scale.y = 0.85 + 0.12 * Math.sin(t * 1.7);
  };
  return g;
}

/* ---------- ⛑ CASCO MINERO: estructura de titanio oscuro, protección frontal y lateral, detalles amarillos y foco LED ---------- */
function buildCasco() {
  const g = new THREE.Group();
  const R = 0.14;
  mesh(new THREE.SphereGeometry(R, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56), TITAN(), g, { y: 0 });                 // cúpula
  mesh(new THREE.CylinderGeometry(R * 1.02, R * 1.06, 0.022, 28, 1, true), TITAN(), g, { y: -0.005 });            // faldón
  mesh(new THREE.TorusGeometry(R * 1.05, 0.008, 8, 36), YELL(), g, { y: -0.012, rx: Math.PI / 2 });               // aro amarillo de seguridad
  // visera frontal reforzada
  mesh(new THREE.CylinderGeometry(R * 1.08, R * 1.16, 0.018, 24, 1, false, -Math.PI * 0.4, Math.PI * 0.8), TITAN(), g, { y: 0.0, z: 0.012, rx: 0.1 });
  mesh(new THREE.BoxGeometry(0.19, 0.012, 0.05), YELL(), g, { y: 0.012, z: R * 1.18, rx: -0.15 });
  // cresta central y refuerzos laterales
  mesh(new THREE.BoxGeometry(0.022, 0.02, 0.2), YELL(), g, { y: R * 0.93, z: 0 });
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.02, 0.07, 0.09), TITAN(), g, { x: s * R * 1.0, y: -0.035, z: -0.01, rz: s * 0.1 });  // protección lateral
    mesh(new THREE.BoxGeometry(0.008, 0.05, 0.06), YELL(), g, { x: s * R * 1.07, y: -0.03, z: -0.01 });
    mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 10), STEEL(), g, { x: s * R * 0.99, y: 0.04, z: 0.04, rz: Math.PI / 2 });    // remaches
  }
  // foco LED frontal
  const lamp = new THREE.Group(); lamp.position.set(0, 0.06, R * 0.98); g.add(lamp);
  mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.04, 18), TITAN(), lamp, { rx: Math.PI / 2 });
  const led = mesh(new THREE.CircleGeometry(0.026, 20), mat(0xfff4c8, { emissive: 0xfff0b0, ei: 2.4 }), lamp, { z: 0.021 });
  const beam = mesh(new THREE.ConeGeometry(0.1, 0.5, 20, 1, true), mat(0xfff0c0, { add: true, opacity: 0.09 }), lamp, { z: 0.28, rx: -Math.PI / 2 });
  g.userData.tick = (t, power, extra = {}) => {
    led.material.emissiveIntensity = 2.1 + 0.3 * Math.sin(t * 5) + (extra.flash || 0) * 3;
    beam.visible = !!extra.beam; if (extra.beam) beam.material.opacity = 0.07 + 0.03 * Math.sin(t * 4) + (extra.flash || 0) * 0.15;
  };
  g.userData.lamp = lamp;
  return g;
}

/* cinemática inversa de dos huesos (hombro-codo-mano) en espacio mundo: lleva la mano al punto `T` con el codo hacia `pole`; w mezcla con la animación */
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _dq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _pq = new THREE.Quaternion(), _id = new THREE.Quaternion();
function aimBone(bone, child, target, w) {
  bone.updateWorldMatrix(true, false); child.updateWorldMatrix(true, false);
  bone.getWorldPosition(_A); child.getWorldPosition(_B);
  const cur = _B.sub(_A).normalize(), des = _C.copy(target).sub(_A).normalize();
  _dq.setFromUnitVectors(cur, des); _dq.slerp(_id.identity(), 1 - w);
  bone.getWorldQuaternion(_bq); _bq.premultiply(_dq);
  if (bone.parent) { bone.parent.getWorldQuaternion(_pq); _pq.invert(); _bq.premultiply(_pq); }
  bone.quaternion.copy(_bq); bone.updateMatrixWorld(true);
}
function twoBoneIK(upper, fore, hand, T, w, pole) {
  upper.updateWorldMatrix(true, false);
  const S = upper.getWorldPosition(new THREE.Vector3()), E = fore.getWorldPosition(new THREE.Vector3()), W = hand.getWorldPosition(new THREE.Vector3());
  const L1 = S.distanceTo(E), L2 = E.distanceTo(W);
  const to = T.clone().sub(S), d = Math.min(to.length(), (L1 + L2) * 0.995), dir = to.normalize();
  const cosA = Math.min(1, Math.max(-1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))), a = Math.acos(cosA);
  const pp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const Et = S.clone().addScaledVector(dir, Math.cos(a) * L1).addScaledVector(pp, Math.sin(a) * L1);
  aimBone(upper, fore, Et, w);
  aimBone(fore, hand, S.clone().addScaledVector(dir, d), w);
}

/* ---------- ancla de un objeto a un hueso del héroe ---------- */
class Anchor {
  constructor(obj, bone, off, rot = null, scale = 1) {
    this.obj = obj; this.boneName = bone; this.off = off; this.rot = rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : new THREE.Quaternion(); this.scale = scale;
    this.rest = null;
  }
}

const _inv = new THREE.Quaternion(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _d = new THREE.Quaternion(), _h = new THREE.Quaternion(), _o = new THREE.Vector3();

export class Equipo {
  constructor(g) {
    this.g = g;
    this.t = 0;
    this.model = null;
    this.items = {};        // id → { obj, anchor, on }
    this.anch = [];
    this.group = new THREE.Group(); this.group.name = 'equipo_premios';
    g.scene.add(this.group);
    this.holo = buildHolo(); this.group.add(this.holo);
    this.pulse = {};        // id → fuerza de la animación de uso (0..1)
    this.flaskAnim = 0;     // animación de beber/transferir (s)
    this.sparkT = 0;
    this.vis = {};          // id → 0..1: aparición/retirada animada del accesorio
    this.burst = null; this.burstOut = null;
  }
  // se llama desde premios.js al activar algo
  activate(id) {
    if (id === 'brujula') this.pulse.brujula = 1.6;
    if (id === 'cantimplora') { this.flaskAnim = FLASK_T; this.startDrinkArm(); }
    if (id === 'casco') this.pulse.casco = 0.6;
  }
  // el premio se saca/guarda: aparece con destello al usarlo y se retira al terminar (retire solo marca; el fundido lo hace update)
  // misión nueva o reiniciada: todo el equipo vuelve a estar guardado
  clear() {
    this.vis = {}; this.flaskAnim = 0; this.pulse = {}; this._infl = 0; this._capO = 0; this.burst = this.burstOut = null;
    this.stopDrinkArm();
    for (const k in this.items) this.items[k].obj.visible = false;
    this.holo.visible = false;
  }
  deploy(id) { this.burst = id; }
  retire(id) { this.burstOut = id; }
  ensure(id, builder, bone, off, rot, scale) {
    if (this.items[id]) return this.items[id];
    const obj = builder(); obj.visible = false; this.group.add(obj);
    const it = { obj, anchor: new Anchor(obj, bone, off, rot, scale), fx: 0 };
    this.items[id] = it; this.anch.push(it.anchor);
    return it;
  }
  // el héroe ha cambiado (equipo, nueva misión…): se recalculan las orientaciones de reposo
  rebind() { for (const k in this.items) this.items[k].anchor.rest = null; }

  update(dt) {
    const g = this.g, p = g.player, m = p && p.model;
    this.t += dt;
    const prem = g.prem;
    if (!m || !m.bones || g.state === 'idle' || !prem) { this.group.visible = false; return; }
    this.group.visible = true;
    if (m !== this.model) { this.model = m; this.rebind(); }
    const H = m.height || p.H || 1.8, k = H / 1.8;
    m.root.updateMatrixWorld(true);
    m.body.getWorldQuaternion(_h);
    const show = (id, builder, bone, off, rot, scale, own, grow = 1) => {
      const it = this.ensure(id, builder, bone, off, rot, scale);
      const bn = m.bones[bone] || m.bones.spine || m.bones.chest;
      const vis = !!own && !!bn && m.root.visible !== false;
      if (!bn) { it.obj.visible = false; return null; }
      const a = it.anchor;
      bn.getWorldPosition(_p); bn.getWorldQuaternion(_q);
      if (!a.rest) a.rest = _q.clone();
      _d.copy(_q).multiply(_inv.copy(a.rest).invert());                         // giro que añade la animación sobre el reposo
      const o = _o.copy(a.off).multiplyScalar(k).applyQuaternion(_h).applyQuaternion(_d);
      it.obj.position.copy(_p).add(o);
      it.obj.quaternion.copy(_d).multiply(_h).multiply(a.rot);
      it.obj.scale.setScalar(Math.max(0.0001, a.scale * k * grow));
      it.obj.visible = vis;                  // la posición se calcula siempre (el dron la usa para volver a su sitio aunque esté oculto)
      return vis ? it : null;
    };
    const fade = (id, on) => { const n = clamp01((this.vis[id] || 0) + (on ? 1 : -1) * dt * 3.4); this.vis[id] = n; return n; };
    const sparks = (id, obj) => { if (this.burst === id || this.burstOut === id) { this.burst = this.burstOut = null; const q = obj.getWorldPosition(new THREE.Vector3()); for (let n = 0; n < 18; n++) g.fx.sparkle(q.x + (Math.random() - 0.5) * 0.5, q.y + (Math.random() - 0.5) * 0.5, q.z + (Math.random() - 0.5) * 0.5, 0x9fe6ff, 2.2); } };
    const on = (id) => (id === 'traje' ? prem.puesto(id) : prem.t[id] > 0);            // el premio está en uso (solo entonces existe en el personaje)

    // 🧭 brújula: en el cinturón solo mientras se usa
    const gb = fade('brujula', on('brujula'));
    const b = show('brujula', buildBrujula, 'spine', V(0.23, -0.06, 0.02), [0, Math.PI / 2, 0], 1, gb > 0, pop(gb));
    if (b) {
      this.pulse.brujula = Math.max(0, (this.pulse.brujula || 0) - dt);
      b.obj.userData.tick(this.t, on('brujula') ? 1 : Math.min(1, this.pulse.brujula || 0));
      this.updateHolo(on('brujula'), b.obj, k, dt);
      sparks('brujula', b.obj);
    } else this.holo.visible = false;

    // 💧 cantimplora: solo existe durante la animación de beber
    show('cantimplora', buildCantimplora, 'spine', V(-0.24, -0.1, -0.06), [0, -Math.PI / 2, 0], 1, false);
    const fl = this.items.cantimplora;
    if (this.flaskAnim > 0) this.flaskUse(dt, k, _h);
    else if (fl) { fl.obj.visible = false; this.stopDrinkArm(); }
    if (fl && fl.obj.visible) fl.obj.userData.tick(this.t, 1);

    // 🛸 dron: solo se usa su punto de anclaje en la espalda (de ahí despega y ahí se acopla); el modelo vuela por su cuenta (dron.js)
    show('paracaidas', () => new THREE.Group(), 'spine', V(0, -0.12, -0.2), null, 1, false);

    // 🦾 brazos hidráulicos: el módulo sale de la espalda al usarlos y se guarda al terminar
    const ga = fade('gato', on('gato'));
    const ba = show('gato', buildBrazos, 'chest', V(0, 0.02, -0.2), null, 1, ga > 0, pop(ga));
    if (ba) sparks('gato', ba.obj);

    // 🧯 traje ignífugo: las piezas se materializan sobre el héroe mientras dura
    const gt = fade('traje', on('traje')), tOn = gt > 0, hot = (prem._trajeHit || 0) > 0;
    const piece = (id, kind, bone, off, sc) => { if (!m.bones[bone]) { const it = this.items[id]; if (it) it.obj.visible = false; return; }
      const it = show(id, () => buildTrajePieza(kind), bone, off, null, sc, tOn, pop(gt));
      if (it) it.obj.traverse((o) => { if (o.isMesh && o.material.emissive && o.material.emissiveIntensity > 0.45) o.material.emissiveIntensity = hot ? 2.4 : 0.5; }); };
    piece('tz_pecho', 'pecho', 'chest', V(0, 0.0, 0.03), 1);
    for (const sd of ['L', 'R']) {
      const x = sd === 'L' ? 1 : -1;
      piece('tz_hombro' + sd, 'hombro', 'clavicle_' + sd, V(x * 0.12, 0.03, 0), 1);
      piece('tz_brazal' + sd, 'brazal', 'forearm_' + sd, V(0, -0.12, 0), 1);
      piece('tz_guante' + sd, 'guante', 'hand_' + sd, V(0, -0.05, 0), 1);
      piece('tz_greba' + sd, 'greba', 'shin_' + sd, V(0, -0.12, 0), 1);
      piece('tz_bota' + sd, 'bota', 'foot_' + sd, V(0, -0.04, 0.04), 1);
    }
    if (this.items.tz_pecho) sparks('traje', this.items.tz_pecho.obj);

    // 🛟 chaleco salvavidas: se coloca y se infla mientras dura
    const gs = fade('salvavidas', on('salvavidas'));
    const sv = show('salvavidas', buildChaleco, 'chest', V(0, -0.03, 0), null, 1, gs > 0, pop(gs));
    if (sv) { this._infl = THREE.MathUtils.clamp((this._infl || 0) + (on('salvavidas') ? 1 : -1) * dt * 1.6, 0, 1); sv.obj.userData.tick(this.t, this._infl, on('salvavidas')); sparks('salvavidas', sv.obj); }

    // 💠 cápsula: dispositivo portátil en la espalda baja mientras está desplegada; su holograma sale al reanimar
    const gc = fade('capsula', on('capsula'));
    const cp = show('capsula', buildCapsulaDev, 'spine', V(-0.17, -0.2, -0.16), null, 1, gc > 0, pop(gc));
    if (cp) { const o = (prem.cap && prem.cap.open > 0) || (this.pulse.capsula || 0) > 0 ? 1 : 0; this._capO = THREE.MathUtils.clamp((this._capO || 0) + (o ? 1 : -1) * dt * 3, 0, 1); cp.obj.userData.tick(this.t, this._capO); sparks('capsula', cp.obj); }

    // ⛑ casco: aparece sobre la cabeza mientras se usa
    const head = m.bones.head, hend = m.bones.head_end;
    let hl = 0.32;
    if (head && hend) { const a = head.getWorldPosition(new THREE.Vector3()), e = hend.getWorldPosition(new THREE.Vector3()); hl = Math.max(0.12, a.distanceTo(e)) / (k || 1) ; }
    this._hl = hl;
    const sc = THREE.MathUtils.clamp(hl / 0.32 * 1.3, 1.0, 1.8);
    const gh = fade('casco', on('casco'));
    const h = show('casco', buildCasco, 'head', V(0, hl * 0.62, -0.005), null, sc, gh > 0, pop(gh));
    if (h) {
      this.pulse.casco = Math.max(0, (this.pulse.casco || 0) - dt);
      h.obj.userData.tick(this.t, 0, { flash: this.pulse.casco, beam: this.lampOn() });
      sparks('casco', h.obj);
    }
  }
  // el foco del casco se enciende solo en zonas oscuras o con niebla/tormenta densa
  lampOn() { const w = this.g.world; return !!(w && w.look && w.look.dark); }

  updateHolo(on, compassObj, k, dt) {
    const h = this.holo, prem = this.g.prem;
    const tgt = on ? prem.target() : null;
    h.userData.s = THREE.MathUtils.damp(h.userData.s || 0, tgt ? 1 : 0, 6, dt);
    h.visible = h.userData.s > 0.02;
    if (!h.visible) return;
    // se proyecta sobre la brújula: plano, con ligera inclinación hacia la cámara
    compassObj.getWorldPosition(h.position);
    h.position.y += 0.5 * k * h.userData.s;
    h.scale.setScalar(k * 1.35 * (0.5 + 0.5 * h.userData.s));
    // el disco se inclina hacia la cámara para que el rumbo se lea bien (la flecha se corrige por ese giro)
    const cam = this.g.camera.position, yawC = Math.atan2(cam.x - h.position.x, cam.z - h.position.z);
    h.position.x += Math.sin(yawC) * 0.55 * k; h.position.z += Math.cos(yawC) * 0.55 * k;   // flota entre el héroe y la cámara
    h.rotation.order = 'YXZ'; h.rotation.set(0.72, yawC, 0);
    const p = this.g.player.pos;
    if (tgt) {
      h.userData.arrow.rotation.y = Math.atan2(tgt.x - p.x, tgt.z - p.z) - yawC;
      h.userData.ring.rotation.z = this.t * 0.4;
      const pulse = 0.85 + 0.15 * Math.sin(this.t * 5);
      h.userData.ar.material.opacity = 0.7 * pulse + 0.25;
    }
  }

  // animación de beber: el brazo derecho sube con cinemática inversa hasta la boca (se adapta a cada esqueleto), la cantimplora pasa de la
  // cadera a la mano, se inclina para beber y vuelve; la energía sube a mitad de la animación (premios.js) con una transferencia de chispas
  startDrinkArm() {
    const m = this.model; if (!m || this._drinkOff) return;
    this._drink = { w: 0, mouth: new THREE.Vector3() };
    const D = this._drink;
    this._drinkOff = addExtra(m, (B) => {
      if (!(D.w > 0.001) || !B.upper_arm_R || !B.forearm_R || !B.hand_R) return;
      m.root.updateMatrixWorld(true);
      twoBoneIK(B.upper_arm_R, B.forearm_R, B.hand_R, D.handT, D.w, D.pole);
    });
  }
  stopDrinkArm() { if (this._drinkOff) { this._drinkOff(); this._drinkOff = null; this._drink = null; } }
  flaskUse(dt, k, heroQ) {
    const it = this.items.cantimplora, m = this.model; if (!it || !m) return;
    if (!this._drink) this.startDrinkArm();
    const D = this._drink; if (!D) return;
    this.flaskAnim = Math.max(0, this.flaskAnim - dt);
    const u = 1 - this.flaskAnim / FLASK_T;                       // 0..1
    const raise = clamp01(u / 0.25), lower = clamp01((u - 0.78) / 0.22);
    const w = Math.sin(raise * Math.PI / 2) * (1 - lower * lower);  // peso del brazo: sube, bebe, baja
    const tilt = clamp01((u - 0.3) / 0.15) * (1 - clamp01((u - 0.72) / 0.08));
    // referencias del héroe: adelante, arriba y boca
    const F = V(0, 0, 1).applyQuaternion(heroQ), U = V(0, 1, 0).applyQuaternion(heroQ), Rt = V(-1, 0, 0).applyQuaternion(heroQ);
    const head = (m.bones.head || m.bones.neck || m.bones.chest), hp = head.getWorldPosition(new THREE.Vector3());
    const hlw = (this._hl || 0.32) * k;
    const mouth = hp.clone().addScaledVector(F, hlw * 0.78).addScaledVector(U, -hlw * 0.12);
    // la cantimplora se sujeta por el cuerpo; al beber se inclina con la boca hacia el héroe
    const th = -(Math.PI / 2 + 0.25 + 0.5 * tilt);                 // eje de la boquilla: hacia atrás y abajo (hacia la cara) y se inclina más al beber
    const topDir = V(0, Math.cos(th), Math.sin(th)).applyQuaternion(heroQ);
    const topLen = 0.134 * k * 1.35;
    D.handT = mouth.clone().addScaledVector(topDir, -topLen * 0.9).addScaledVector(Rt, 0.01 * k);
    D.pole = V(0, 0, 0).addScaledVector(U, -1).addScaledVector(Rt, 0.55).normalize();
    D.w = w;
    // posición de la cantimplora: del cinturón a la mano; con la mano arriba, boca pegada a los labios
    const hand = m.bones.hand_R ? m.bones.hand_R.getWorldPosition(new THREE.Vector3()) : D.handT;
    const hipP = (m.bones.spine || head).getWorldPosition(new THREE.Vector3()).add(it.anchor.off.clone().multiplyScalar(k).applyQuaternion(heroQ));
    const hold = hand.clone().addScaledVector(F, 0.012 * k);
    const catching = Math.min(1, w / 0.45);
    it.obj.position.copy(hipP).lerp(hold, catching * catching * (3 - 2 * catching));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(th * catching + (-Math.PI / 2 * 0) , 0, 0));
    it.obj.quaternion.copy(heroQ).multiply(q);
    it.obj.scale.setScalar(k * 1.35);
    it.obj.visible = true;
    // transferencia de energía: del depósito al pecho mientras bebe
    this.sparkT -= dt;
    if (tilt > 0.5 && this.sparkT <= 0) {
      this.sparkT = 0.03;
      const fx = this.g.fx, a = it.obj.position, b = (m.bones.chest || head).getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 3; i++) { const f = Math.random(); fx.sparkle(a.x + (b.x - a.x) * f + (Math.random() - 0.5) * 0.08, a.y + (b.y - a.y) * f + (Math.random() - 0.5) * 0.08, a.z + (b.z - a.z) * f + (Math.random() - 0.5) * 0.08, i % 2 ? 0x35f0e0 : 0xbafff8, 1.4); }
    }
  }
}
