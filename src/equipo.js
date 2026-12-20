/* EQUIPO FÍSICO DE LOS PREMIOS
   Cada premio conseguido se ve sobre el héroe: no cambia ningún modelo ni esqueleto. Cada objeto es una pieza 3D propia (materiales PBR)
   que sigue a un HUESO del héroe (cintura, cabeza, espalda…) con un desplazamiento en metros que se escala con la altura del héroe.
   Para que valga con los 8 héroes (aunque cada hueso tenga sus propios ejes) se guarda la orientación del hueso en reposo y solo se
   aplica la rotación que la animación añade sobre ella.
   Las animaciones de activación (brújula holográfica, cantimplora, destellos del casco…) viven aquí; la lógica del premio, en premios.js. */
import * as THREE from 'three';
import { buildDron } from './dron.js';
import { buildBrazos } from './brazos.js';
import { buildTrajePieza, buildChaleco, buildCapsulaDev } from './ropa.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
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
  }
  // se llama desde premios.js al activar algo
  activate(id) {
    if (id === 'brujula') this.pulse.brujula = 1.6;
    if (id === 'cantimplora') this.flaskAnim = 1.7;
    if (id === 'casco') this.pulse.casco = 0.6;
  }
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
    const show = (id, builder, bone, off, rot, scale, own) => {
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
      it.obj.scale.setScalar(a.scale * k);
      it.obj.visible = vis;                  // la posición se calcula siempre (el dron la usa para volver a su sitio aunque esté oculto)
      return vis ? it : null;
    };
    const has = (id) => prem.has(id);

    // 🧭 brújula: cintura (lado izquierdo)
    const b = show('brujula', buildBrujula, 'spine', V(0.23, -0.06, 0.02), [0, Math.PI / 2, 0], 1, has('brujula'));
    if (b) {
      this.pulse.brujula = Math.max(0, (this.pulse.brujula || 0) - dt);
      const on = prem.t.brujula > 0;
      b.obj.userData.tick(this.t, on ? 1 : Math.min(1, this.pulse.brujula || 0));
      this.updateHolo(on, b.obj, k, dt);
    } else this.holo.visible = false;

    // 💧 cantimplora de energía: cadera derecha
    const c = show('cantimplora', buildCantimplora, 'spine', V(-0.24, -0.1, -0.06), [0, -Math.PI / 2, 0], 1, has('cantimplora') && this.flaskAnim <= 0);
    const fl = this.items.cantimplora;
    if (this.flaskAnim > 0) this.flaskUse(dt, k, _h);
    if (c) c.obj.userData.tick(this.t, 0);
    else if (fl && this.flaskAnim > 0) fl.obj.userData.tick(this.t, 1);

    // 🛸 dron: plegado en la parte baja de la espalda (mientras vuela, la pieza voladora es la de dron.js)
    const dd = show('paracaidas', buildDron, 'spine', V(0, -0.12, -0.2), [Math.PI / 2, 0, 0], 0.95, has('paracaidas') && !(g.dron && g.dron.active));
    if (dd) dd.obj.userData.spin(0, 0);

    // 🦾 brazos hidráulicos: módulo dorsal con los dos brazos plegados (brazos.js los despliega)
    show('gato', buildBrazos, 'chest', V(0, 0.02, -0.2), null, 1, has('gato'));

    // 🧯 traje ignífugo: piezas de grafito con detalles rojos sobre el cuerpo del héroe (solo con el traje activo)
    const tOn = has('traje') && prem.t.traje > 0, hot = (prem._trajeHit || 0) > 0;
    const piece = (id, kind, bone, off, sc) => { if (!m.bones[bone]) { const it = this.items[id]; if (it) it.obj.visible = false; return; }
      const it = show(id, () => buildTrajePieza(kind), bone, off, null, sc, tOn);
      if (it) it.obj.traverse((o) => { if (o.isMesh && o.material.emissive && o.material.userData.red !== false) o.material.emissiveIntensity = o.material.emissiveIntensity > 0.45 ? (hot ? 2.4 : 0.5) : o.material.emissiveIntensity; }); };
    piece('tz_pecho', 'pecho', 'chest', V(0, 0.0, 0.03), 1);
    for (const s of ['L', 'R']) {
      const x = s === 'L' ? 1 : -1;
      piece('tz_hombro' + s, 'hombro', 'clavicle_' + s, V(x * 0.12, 0.03, 0), 1);
      piece('tz_brazal' + s, 'brazal', 'forearm_' + s, V(0, -0.12, 0), 1);
      piece('tz_guante' + s, 'guante', 'hand_' + s, V(0, -0.05, 0), 1);
      piece('tz_greba' + s, 'greba', 'shin_' + s, V(0, -0.12, 0), 1);
      piece('tz_bota' + s, 'bota', 'foot_' + s, V(0, -0.04, 0.04), 1);
    }

    // 🛟 chaleco salvavidas: puesto en el torso; se infla al activarse y parpadea con luces de emergencia
    const sv = show('salvavidas', buildChaleco, 'chest', V(0, -0.03, 0), null, 1, has('salvavidas') && (!tOn || prem.t.salvavidas > 0));
    if (sv) { const on = prem.t.salvavidas > 0; this._infl = THREE.MathUtils.clamp((this._infl || 0) + (on ? 1 : -1) * dt * 2.5, 0, 1); sv.obj.userData.tick(this.t, this._infl, on); }

    // 💠 cápsula de resurrección: dispositivo portátil en la espalda baja; su holograma aparece al desplegarla (E en Apocalia)
    const cp = show('capsula', buildCapsulaDev, 'spine', V(-0.17, -0.2, -0.16), null, 1, has('capsula'));
    if (cp) { const o = prem.cap && prem.cap.open > 0 ? 1 : 0; this._capO = THREE.MathUtils.clamp((this._capO || 0) + (o ? 1 : -1) * dt * 3, 0, 1); cp.obj.userData.tick(this.t, this._capO); }

    // ⛑ casco: sobre la cabeza
    const head = m.bones.head, hend = m.bones.head_end;
    let hl = 0.32;
    if (head && hend) { const a = head.getWorldPosition(new THREE.Vector3()), e = hend.getWorldPosition(new THREE.Vector3()); hl = Math.max(0.12, a.distanceTo(e)) / (k || 1) ; }
    const sc = THREE.MathUtils.clamp(hl / 0.32 * 1.3, 1.0, 1.8);
    const h = show('casco', buildCasco, 'head', V(0, hl * 0.62, -0.005), null, sc, has('casco') && !prem.cascoBroken());
    if (h) {
      this.pulse.casco = Math.max(0, (this.pulse.casco || 0) - dt);
      h.obj.userData.tick(this.t, 0, { flash: this.pulse.casco, beam: this.lampOn() });
    }
    // casco roto: se muestra apagado y torcido hasta repararse
    const hb = this.items.casco;
    if (hb && has('casco') && prem.cascoBroken()) { hb.obj.visible = true; hb.obj.userData.tick(this.t, 0, { flash: 0, beam: false }); hb.obj.traverse((o) => { if (o.material && o.material.emissive) o.material.emissiveIntensity = 0.05; }); }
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

  // animación de la cantimplora: se suelta de la cadera, sube al pecho y vierte un torrente de energía sobre el héroe
  flaskUse(dt, k, heroQ) {
    const it = this.items.cantimplora, m = this.model; if (!it || !m) return;
    this.flaskAnim = Math.max(0, this.flaskAnim - dt);
    const u = 1 - this.flaskAnim / 1.7;                          // 0..1
    const up = Math.min(1, u / 0.25), down = Math.min(1, Math.max(0, (u - 0.8) / 0.2)), e = Math.sin(Math.min(1, up) * Math.PI / 2) * (1 - down);
    const chest = m.bones.chest || m.bones.spine;
    chest.getWorldPosition(_p);
    const hip = it.anchor.off;
    const front = V(0.04, 0.02, 0.32).multiplyScalar(k).applyQuaternion(heroQ);
    const rest = V(hip.x, hip.y - 0.0, hip.z).multiplyScalar(k).applyQuaternion(heroQ);
    const spine = (m.bones.spine || chest).getWorldPosition(new THREE.Vector3());
    const target = _p.clone().add(front);
    const base = spine.clone().add(rest);
    it.obj.visible = true;
    it.obj.position.copy(base).lerp(target, e);
    it.obj.quaternion.copy(heroQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9 * e, -Math.PI / 2 * (1 - e) + 0.4 * e, 0.5 * e * Math.sin(this.t * 14) * 0.1)));
    it.obj.scale.setScalar(k);
    // transferencia de energía: chispas del depósito hacia el pecho del héroe
    this.sparkT -= dt;
    if (u > 0.2 && u < 0.85 && this.sparkT <= 0) {
      this.sparkT = 0.03;
      const fx = this.g.fx, a = it.obj.position, b = chest.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 3; i++) {
        const f = Math.random(); fx.sparkle(a.x + (b.x - a.x) * f + (Math.random() - 0.5) * 0.08, a.y + (b.y - a.y) * f + (Math.random() - 0.5) * 0.08, a.z + (b.z - a.z) * f + (Math.random() - 0.5) * 0.08, i % 2 ? 0x35f0e0 : 0xbafff8, 1.4);
      }
    }
    if (this.flaskAnim <= 0) { /* vuelve a la cadera en el siguiente fotograma */ }
  }
}
