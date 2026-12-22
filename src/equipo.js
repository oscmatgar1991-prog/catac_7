/* EQUIPO FÍSICO DE LOS PREMIOS
   Cada premio conseguido se ve sobre el héroe: no cambia ningún modelo ni esqueleto. Cada objeto es una pieza 3D propia (materiales PBR)
   que sigue a un HUESO del héroe (cintura, cabeza, espalda…) con un desplazamiento en metros que se escala con la altura del héroe.
   Para que valga con los 8 héroes (aunque cada hueso tenga sus propios ejes) se guarda la orientación del hueso en reposo y solo se
   aplica la rotación que la animación añade sobre ella.
   Las animaciones de activación (brújula holográfica, cantimplora, destellos del casco…) viven aquí; la lógica del premio, en premios.js. */
import * as THREE from 'three';
import { buildBrazos } from './brazos.js';
import { fitOf } from './gear/fit.js';
import { dispose } from './gear/kit.js';
import { buildCasco } from './gear/casco.js';
import { buildCantimplora, Trago } from './gear/cantimplora.js';
import { buildChaleco } from './gear/chaleco.js';
import { buildTrajeTorso, buildTrajePieza, buildHombrera } from './gear/traje.js';
import { buildCapsula, CAP_ACT } from './gear/capsula.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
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

/* ---------- ancla de un objeto a un hueso del héroe ---------- */
class Anchor {
  constructor(obj, bone, off, rot = null, scale = 1) {
    this.obj = obj; this.boneName = bone; this.off = off; this.rot = rot ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)) : new THREE.Quaternion(); this.scale = scale;
    this.rest = null;
  }
}

/* orientación de reposo (pose de enlace) de un hueso respecto al cuerpo del héroe: no depende del momento de la animación */
function restOf(m, bone) {
  const q = new THREE.Quaternion();
  for (let o = bone; o && o !== m.body; o = o.parent) q.premultiply(o.isBone && o.userData.q0 ? o.userData.q0 : o.quaternion);
  return q;
}

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _d = new THREE.Quaternion(), _h = new THREE.Quaternion(), _o = new THREE.Vector3();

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
    this.trago = null;      // animación de beber (gear/cantimplora.js)
    this.sparkT = 0;
    this.vis = {};          // id → 0..1: aparición/retirada animada del accesorio
    this.burst = null; this.burstOut = null;
  }
  // se llama desde premios.js al activar algo
  activate(id) {
    if (id === 'brujula') this.pulse.brujula = 1.6;
    if (id === 'cantimplora') { this._wantDrink = true; this.drunk = false; }
    if (id === 'casco') this.pulse.casco = 0.6;
  }
  // el premio se saca/guarda: aparece con destello al usarlo y se retira al terminar (retire solo marca; el fundido lo hace update)
  // misión nueva o reiniciada: todo el equipo vuelve a estar guardado
  /* el chaleco puede salir del héroe (se entrega a otra persona): mientras está fuera no se vuelve a construir */
  takeVest() { const it = this.items.salvavidas; if (!it) return null; delete this.items.salvavidas; this.anch = this.anch.filter((a) => a !== it.anchor); this.vestOut = true; return it; }
  returnVest(it) { this.items.salvavidas = it; this.anch.push(it.anchor); this.vestOut = false; }
  giveVest() { this.vestOut = false; this.vis.salvavidas = 0; }
  clear() {
    this.vestOut = false;
    this.vis = {}; this.pulse = {}; this._infl = 0; this._capO = 0; this.burst = this.burstOut = null;
    this._wantDrink = false; this.drunk = false; this._act = CAP_ACT;
    if (this.trago) this.trago.stop();
    for (const k in this.items) this.items[k].obj.visible = false;
    this.holo.visible = false;
  }
  deploy(id) { this.burst = id; if (id === 'capsula') this._act = 0; }
  retire(id) { this.burstOut = id; }
  ensure(id, builder, bone, off, rot, scale) {
    if (this.items[id]) return this.items[id];
    const obj = builder(); obj.visible = false; this.group.add(obj);
    const it = { obj, anchor: new Anchor(obj, bone, off, rot, scale), fx: 0 };
    this.items[id] = it; this.anch.push(it.anchor);
    return it;
  }
  // el héroe ha cambiado (equipo, nueva misión…): cada pieza se vuelve a construir a la medida del nuevo cuerpo
  rebind() {
    if (this.trago) { this.trago.dispose(); this.trago = null; }
    for (const k in this.items) dispose(this.items[k].obj);
    this.items = {}; this.anch = [];
  }

  update(dt) {
    const g = this.g, p = g.player, m = p && p.model;
    this.t += dt;
    const prem = g.prem;
    if (!m || !m.bones || g.state === 'idle' || !prem) { this.group.visible = false; return; }
    this.group.visible = true;
    if (m !== this.model) { this.model = m; this.rebind(); }
    const H = m.height || p.H || 1.8, k = H / 1.8;
    const fit = fitOf((m.def && m.def.id) || (p.def && p.def.id)), T = fit.torso, L = fit.limb;
    m.root.updateMatrixWorld(true);
    m.body.getWorldQuaternion(_h);
    // `off` en metros respecto al hueso (ya a la medida del héroe); la pieza acompaña los giros que la animación da al hueso
    const show = (id, builder, bone, off, own, grow = 1) => {
      const bn = m.bones[bone] || m.bones.spine || m.bones.chest;
      if (!bn) return null;
      if (!own && !this.items[id]) return null;                  // nada se construye hasta que se usa
      const it = this.ensure(id, builder, bone, off);
      const a = it.anchor;
      if (!a.rest) a.rest = restOf(m, bn).invert();
      bn.getWorldPosition(_p); bn.getWorldQuaternion(_q);
      _d.copy(_q).multiply(a.rest);                              // orientación del cuerpo + giro añadido por la animación
      it.obj.position.copy(_p).add(_o.copy(off).applyQuaternion(_d));
      it.obj.quaternion.copy(_d);
      it.obj.scale.setScalar(Math.max(0.0001, grow));
      const vis = !!own && m.root.visible !== false;
      it.obj.visible = vis;
      return vis ? it : null;
    };
    const fade = (id, on) => { const n = clamp01((this.vis[id] || 0) + (on ? 1 : -1) * dt * 3.4); this.vis[id] = n; return n; };
    const sparks = (id, obj) => { if (this.burst === id || this.burstOut === id) { this.burst = this.burstOut = null; const q = obj.getWorldPosition(new THREE.Vector3()); for (let n = 0; n < 18; n++) g.fx.sparkle(q.x + (Math.random() - 0.5) * 0.5, q.y + (Math.random() - 0.5) * 0.5, q.z + (Math.random() - 0.5) * 0.5, 0x9fe6ff, 2.2); } };
    const on = (id) => (id === 'traje' ? prem.puesto(id) : prem.t[id] > 0);            // el premio está en uso (solo entonces existe en el personaje)

    // 🧭 brújula: en el cinturón solo mientras se usa
    const gb = fade('brujula', on('brujula'));
    const b = show('brujula', buildBrujula, 'spine', V(0.23 * k, -0.06 * k, 0.02 * k), gb > 0, pop(gb) * k);
    if (b) {
      b.obj.rotateY(Math.PI / 2);
      this.pulse.brujula = Math.max(0, (this.pulse.brujula || 0) - dt);
      b.obj.userData.tick(this.t, on('brujula') ? 1 : Math.min(1, this.pulse.brujula || 0));
      this.updateHolo(on('brujula'), b.obj, k, dt);
      sparks('brujula', b.obj);
    } else this.holo.visible = false;

    // 💧 cantimplora: solo existe durante la animación de beber (de la cadera a la mano, a la boca y de vuelta)
    if (this._wantDrink && m.bones.hand_R && m.bones.upper_arm_R) {
      this._wantDrink = false;
      if (!this.trago) {
        this.trago = new Trago(m, fit, (bn) => restOf(m, bn));
        this.trago.headRest = m.bones.head ? restOf(m, m.bones.head) : null;
      }
      this.trago.start();
    }
    const tr = this.trago;
    if (tr && tr.active) {
      const it = this.ensure('cantimplora', () => buildCantimplora(fit), 'hand_R', V(0, 0, 0));
      tr.update(dt, it.obj, this.t);
      this.drunk = tr.drunk;
      if (!tr.active) it.obj.visible = false;
      else this.flaskFx(dt, it.obj, m, tr.u);
    } else if (this.items.cantimplora) this.items.cantimplora.obj.visible = false;

    // 🛸 dron: solo se usa su punto de anclaje en la espalda (de ahí despega y ahí se acopla); el modelo vuela por su cuenta (dron.js)
    show('paracaidas', () => new THREE.Group(), 'spine', V(0, -0.12 * k, T.back - 0.1 * k), true);

    // 🦾 brazos robóticos: la base se acopla a la espalda y los brazos asoman sobre los hombros
    const ga = fade('gato', on('gato'));
    const ba = show('gato', () => buildBrazos(fit), 'chest', V(0, T.top * 0.45, T.back - 0.035 * fit.hand), ga > 0, pop(ga));
    if (ba) sparks('gato', ba.obj);

    // 🧯 traje ignífugo: las piezas se materializan sobre el héroe mientras dura
    const gt = fade('traje', on('traje')), tOn = gt > 0, hot = (prem._trajeHit || 0) > 0;
    if (tOn || this.items.tz_pecho) {
      const tp = show('tz_pecho', () => buildTrajeTorso(fit), 'chest', V(0, 0, 0), tOn, pop(gt));
      if (tp) { tp.obj.userData.tick(this.t, hot); sparks('traje', tp.obj); }
      for (const sd of ['L', 'R']) {
        const x = sd === 'L' ? 1 : -1;
        this.limb('tz_brazal' + sd, () => (len) => buildTrajePieza('brazal', fit, len), m, 'forearm_' + sd, 'hand_' + sd, 0.56, tOn, pop(gt), hot);
        this.limb('tz_greba' + sd, () => (len) => buildTrajePieza('greba', fit, len), m, 'shin_' + sd, 'foot_' + sd, 0.56, tOn, pop(gt), hot);
        this.limb('tz_guante' + sd, () => (len) => buildTrajePieza('guante', fit, len), m, 'forearm_' + sd, 'hand_' + sd, 0.97, tOn, pop(gt), hot);
        this.limb('tz_bota' + sd, () => (len) => buildTrajePieza('bota', fit, len), m, 'shin_' + sd, 'foot_' + sd, 0.94, tOn, pop(gt), hot);
        this.shoulder('tz_hombro' + sd, () => buildHombrera(fit), m, sd, x, L.shoulder, tOn, pop(gt), hot);
      }
    }

    // 🛟 chaleco salvavidas: se coloca y se hincha mientras dura
    const gs = fade('salvavidas', on('salvavidas'));
    const sv = this.vestOut ? null : show('salvavidas', () => buildChaleco(fit), 'chest', V(0, 0, 0), gs > 0, pop(gs));
    if (sv) { this._infl = THREE.MathUtils.clamp((this._infl || 0) + (on('salvavidas') ? 1 : -1) * dt * 1.6, 0, 1); sv.obj.userData.tick(this.t, this._infl, on('salvavidas')); sparks('salvavidas', sv.obj); }

    // 💠 cápsula de resurrección: acoplada a la espalda baja mientras está desplegada; se activa al desplegarla y al reanimar
    const pc = this.pulse.capsula || 0;
    if (pc > (this._pc || 0) + 0.5) this._act = 0;
    this._pc = pc;
    this._act = Math.min(CAP_ACT, (this._act ?? CAP_ACT) + dt);
    const acting = this._act < CAP_ACT;
    const gc = fade('capsula', on('capsula') || acting);
    const cs = Math.min(1.15, Math.max(0.62, fit.hand));
    const cp = show('capsula', () => buildCapsula(fit), 'spine', V(fit.cap ? fit.cap.x : -T.w * 0.85, fit.cap ? fit.cap.y : T.bottom + 0.1 * cs, T.back - 0.1 * cs), gc > 0, pop(gc));
    if (cp) {
      const o = (prem.cap && prem.cap.open > 0) || (this.pulse.capsula || 0) > 0 ? 1 : 0;
      this._capO = THREE.MathUtils.clamp((this._capO || 0) + (o ? 1 : -1) * dt * 3, 0, 1);
      cp.obj.userData.tick(this.t, this._capO, this._act);
      if (acting && this._act > 0.9) this.capFx(dt, cp.obj, p);
      sparks('capsula', cp.obj);
    }

    // ⛑ casco: sobre la cabeza mientras se usa
    const gh = fade('casco', on('casco'));
    const h = show('casco', () => buildCasco(fit), 'head', V(0, 0, 0), gh > 0, pop(gh));
    if (h) {
      this.pulse.casco = Math.max(0, (this.pulse.casco || 0) - dt);
      h.obj.userData.tick(this.t, 0, { flash: this.pulse.casco, beam: this.lampOn() });
      sparks('casco', h.obj);
    }
  }

  /* protección sobre un tramo (antebrazo, espinilla…): centrada a la fracción `f` entre los dos huesos y alineada con ellos */
  limb(id, make, m, from, to, f, own, grow, hot) {
    const A = m.bones[from], B = m.bones[to];
    if (!A || !B || (!own && !this.items[id])) return;
    const a = A.getWorldPosition(new THREE.Vector3()), b = B.getWorldPosition(new THREE.Vector3());
    const it = this.ensure(id, () => make()(a.distanceTo(b)), from, V(0, 0, 0));
    const y = b.clone().sub(a).normalize(), z = V(0, 0, 1).applyQuaternion(_h);
    z.addScaledVector(y, -z.dot(y)).normalize();
    it.obj.position.copy(a).lerp(b, f);
    it.obj.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z));
    it.obj.scale.setScalar(Math.max(0.0001, grow));
    it.obj.visible = own && m.root.visible !== false;
    it.obj.userData.tick(this.t, hot);
  }
  /* hombrera: cubre el arranque del brazo y mira hacia fuera y arriba */
  shoulder(id, builder, m, sd, x, r, own, grow, hot) {
    const A = m.bones['upper_arm_' + sd], B = m.bones['forearm_' + sd];
    if (!A || !B || (!own && !this.items[id])) return;
    const a = A.getWorldPosition(new THREE.Vector3()), b = B.getWorldPosition(new THREE.Vector3());
    const it = this.ensure(id, builder, 'upper_arm_' + sd, V(0, 0, 0));
    const arm = b.sub(a).normalize();
    const out = V(x, 0, 0).applyQuaternion(_h), up = V(0, 1, 0).applyQuaternion(_h);
    const y = out.multiplyScalar(0.75).addScaledVector(up, 0.65).addScaledVector(arm, -0.45).normalize();
    const z = V(0, 0, 1).applyQuaternion(_h); z.addScaledVector(y, -z.dot(y)).normalize();
    it.obj.position.copy(a).addScaledVector(y, -r * 0.35).addScaledVector(arm, r * 0.3);
    it.obj.quaternion.setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z));
    it.obj.scale.setScalar(Math.max(0.0001, grow));
    it.obj.visible = own && m.root.visible !== false;
    it.obj.userData.tick(this.t, hot);
  }
  /* la energía baja de la cantimplora al pecho mientras bebe */
  flaskFx(dt, obj, m, u) {
    this.sparkT -= dt;
    if (u < 0.5 || u > 0.76 || this.sparkT > 0) return;
    this.sparkT = 0.07;
    const a = obj.position, b = (m.bones.chest || m.bones.spine).getWorldPosition(new THREE.Vector3()), f = Math.random();
    this.g.fx.sparkle(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f, Math.random() < 0.5 ? 0x35f0e0 : 0xbafff8, 0.9);
  }
  /* partículas que suben del núcleo al héroe al final de la secuencia de resurrección */
  capFx(dt, obj, p) {
    this._capT = (this._capT || 0) - dt;
    if (this._capT > 0) return;
    this._capT = 0.05;
    const a = obj.position;
    for (let i = 0; i < 2; i++) { const f = Math.random(); this.g.fx.sparkle(a.x + (p.pos.x - a.x) * f + (Math.random() - 0.5) * 0.4, a.y + (p.pos.y + p.H * 0.6 - a.y) * f + (Math.random() - 0.5) * 0.5, a.z + (p.pos.z - a.z) * f + (Math.random() - 0.5) * 0.4, i ? 0x7ff4ff : 0xb89bff, 1.6); }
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
}
