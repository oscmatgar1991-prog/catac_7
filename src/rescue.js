import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ======================================================================
   ESCOLTA EN CÁPSULAS HOLOGRÁFICAS DE RESCATE
   · Cada rescatado viaja en miniatura dentro de su cápsula, a los LADOS del héroe (según la cámara): nunca
     detrás, delante ni sobre el centro de la vista.
   · Como mucho MAX_VISIBLE cápsulas del héroe a la vez; el resto sigue registrado (player.carrying) pero sin
     dibujarse ni animarse, y aparece cuando queda un hueco.
   · Si una cápsula llega a tapar al héroe o se acerca a la cámara, se vuelve casi transparente y se aparta.
   · Al entregar: vuela a la zona de recepción, aterriza, se abre en dos y la persona sale.
   · Las piezas (geometrías y materiales) se reutilizan: no se crea nada nuevo por fotograma.
   · Una cápsula puede tener otro DUEÑO (owner = { pos, facing }): el clon rastreador de Bada.
   La lista lógica de rescatados sigue siendo player.carrying (contador, capacidad, portal y entrega igual).
   ====================================================================== */

const TAU = Math.PI * 2;
export const MAX_VISIBLE = 3;
const RW = 0.27;                  // radio de la cápsula acompañante (m)
const HALF = 0.45;                // media altura del tramo recto, en radios
const TOP = 1 + HALF;             // media altura total, en radios
// puestos [distancia lateral, altura en H del héroe, fondo]: izquierda, derecha, izquierda arriba
const SLOTS = [[-1.12, 0.6, 0.35], [1.12, 0.6, 0.35], [-1.38, 1.18, 0.5]];
const FLY = 0.95, OPEN = 0.55;    // entrega: vuelo y apertura (s)

/* ---------- piezas compartidas ---------- */
function half(sign) { // media cápsula de radio 1 (de la junta central al polo)
  const pts = [new THREE.Vector2(1, 0)];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 0.5; pts.push(new THREE.Vector2(Math.max(0.001, Math.cos(a)), HALF + Math.sin(a))); }
  if (sign < 0) { pts.forEach((p) => { p.y = -p.y; }); pts.reverse(); }
  return new THREE.LatheGeometry(pts, 24);
}
function frame(sign) { // aros de la junta y del casquete, tres nervios y el emisor
  const parts = [];
  const ring = (r, y, t) => { const g = new THREE.TorusGeometry(r, t, 6, 28); g.rotateX(Math.PI / 2); g.translate(0, y * sign, 0); parts.push(g); };
  ring(1.03, 0.04, 0.045);
  ring(0.64, HALF + 0.78, 0.055);
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BoxGeometry(0.07, HALF + 0.55, 0.07);
    g.translate(0, ((HALF + 0.55) / 2) * sign, 1.0);
    g.rotateY((k / 3) * TAU + (sign > 0 ? 0 : Math.PI / 3));
    parts.push(g);
  }
  const cap = new THREE.CylinderGeometry(sign > 0 ? 0.16 : 0.46, sign > 0 ? 0.3 : 0.58, 0.2, 16);
  if (sign < 0) cap.rotateX(Math.PI);
  cap.translate(0, (TOP + 0.02) * sign, 0);
  parts.push(cap);
  return mergeGeometries(parts);
}
let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const n = 14, p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU * 2.4, r = 1.25 + (i % 3) * 0.14;
    p.set([Math.cos(a) * r, -TOP + (i / n) * TOP * 2, Math.sin(a) * r], i * 3);
  }
  const dots = new THREE.BufferGeometry();
  dots.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, 'rgba(160,240,255,.9)'); gr.addColorStop(1, 'rgba(80,200,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  SHARED = { top: half(1), bottom: half(-1), frameTop: frame(1), frameBottom: frame(-1), dots, dotTex: new THREE.CanvasTexture(c) };
  return SHARED;
}
function glassMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uFlash: { value: 0 }, uBuild: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        vP = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uFlash; uniform float uBuild; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float y = (vP.y + ${TOP.toFixed(2)}) / ${(TOP * 2).toFixed(2)};
        if (y > uBuild) discard; // se materializa de abajo arriba
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.2);
        float ang = atan(vP.x, vP.z);
        // retícula holográfica y barrido de energía
        float grid = max(smoothstep(0.93, 1.0, abs(sin(ang * 6.0))), smoothstep(0.93, 1.0, abs(sin(vP.y * 8.0)))) * 0.14;
        float scan = smoothstep(0.86, 1.0, sin(vP.y * 3.2 - uT * 3.4) * 0.5 + 0.5) * 0.28;
        float edge = smoothstep(0.08, 0.0, uBuild - y) * step(uBuild, 0.999);
        vec3 c = mix(vec3(0.16, 0.72, 1.0), vec3(0.8, 0.97, 1.0), rim + scan);
        float a = (0.05 + rim * 0.6 + grid + scan * (0.35 + rim) + edge + uFlash * 0.45) * uA;
        gl_FragColor = vec4(c + uFlash * 0.5 + edge, clamp(a, 0.0, 0.92));
      }`,
  });
}
class Capsule {
  constructor() {
    const S = shared();
    this.glass = glassMat();
    this.metal = new THREE.MeshBasicMaterial({ color: 0x6fe6ff, transparent: true });
    this.spark = new THREE.PointsMaterial({ map: S.dotTex, size: 0.09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.group = new THREE.Group();
    this.top = new THREE.Group(); this.bottom = new THREE.Group();
    this.top.add(new THREE.Mesh(S.top, this.glass), new THREE.Mesh(S.frameTop, this.metal));
    this.bottom.add(new THREE.Mesh(S.bottom, this.glass), new THREE.Mesh(S.frameBottom, this.metal));
    this.dots = new THREE.Points(S.dots, this.spark);
    this.group.add(this.top, this.bottom, this.dots);
    this.group.traverse((o) => { o.renderOrder = 7; o.frustumCulled = false; });
  }
  reset() { this.top.position.set(0, 0, 0); this.bottom.position.set(0, 0, 0); this.top.rotation.set(0, 0, 0); this.glass.uniforms.uBuild.value = 1; }
  paint(t, alpha, flash) {
    this.glass.uniforms.uT.value = t;
    this.glass.uniforms.uA.value = alpha;
    this.glass.uniforms.uFlash.value = flash;
    this.metal.opacity = alpha;
    this.spark.opacity = alpha * 0.9;
    this.dots.rotation.y = t * 1.6;
  }
}

export class RescueBubbles {
  constructor(game) {
    this.g = game;
    this.list = [];          // acompañantes: { v, r, h, cap, loc, t, yaw, owner, fade, push }
    this.landing = [];       // entregas en curso
    this.pool = [];
    this.yawCam = null;
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.dir = new THREE.Vector3();
    this.near = [];
  }
  has(v) { return this.list.some((b) => b.v === v); }
  get visibles() { return this.list.filter((b) => b.cap && !b.owner).length; }

  take() {
    const c = this.pool.pop() || new Capsule();
    c.reset();
    this.g.scene.add(c.group);
    return c;
  }
  free(c) { if (!c) return; this.g.scene.remove(c.group); this.pool.push(c); }

  // tamaño del rescatado a partir de su modelo real, ya en la postura que tendrá dentro de la cápsula
  measure(v) {
    const root = v.root, rot = root.rotation.clone();
    if (v.update) v.update(0); // aplica la postura 'carried'
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh || o.isSprite || o === v.marker || !o.visible) return;
      for (let q = o; q && q !== root; q = q.parent) if (q === v.marker || q.isSprite) return;
      o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(tmp);
    });
    const s = box.isEmpty() ? new THREE.Vector3(0.5, v.height || 1, 0.5) : box.getSize(new THREE.Vector3());
    const o = root.getWorldPosition(new THREE.Vector3());
    const cy = box.isEmpty() ? s.y / 2 : (box.min.y + box.max.y) / 2 - o.y;
    root.rotation.copy(rot);
    const h = cy * 2, w = Math.max(s.x, s.z);
    return { h, w, r: Math.max(s.y, w) * 0.5 + 0.14 };
  }

  // F junto a una víctima: la cápsula se materializa a su alrededor
  add(v, owner = null) {
    if (this.has(v)) return null;
    const { h, w, r } = this.measure(v);
    this.g.scene.attach(v.root); // la víctima es independiente del héroe
    v.root.scale.set(1, 1, 1);
    v.root.rotation.set(0, v.root.rotation.y, 0);
    const base = v.root.getWorldPosition(new THREE.Vector3());
    const pos = base.clone(); pos.y += h * 0.5 + 0.1;
    const b = { v, r, h, w, cap: this.take(), loc: null, born: pos, t: 0, yaw: v.root.rotation.y, ph: Math.random() * TAU, owner, fade: 1, push: 0 };
    b.cap.group.position.copy(pos);
    b.cap.group.scale.setScalar(0.001);
    this.list.push(b);
    const vfx = this.g.vfx, fx = this.g.fx;
    vfx.ring(base.x, base.y + 0.05, base.z, { r0: 0.2, r1: r * 2.2, dur: 0.5, color: 0x6fe6ff, opacity: 0.8 });
    vfx.ring(pos.x, pos.y, pos.z, { r0: 0.1, r1: r * 1.7, dur: 0.4, color: 0xffffff, opacity: 0.55 });
    for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU * 2; fx.sparkle(pos.x + Math.cos(a) * r, base.y + (i / 22) * h * 1.1, pos.z + Math.sin(a) * r, i % 2 ? 0x6fe6ff : 0xffffff, 1.4); }
    return b;
  }

  // entrega: la cápsula vuela a `to` (en el suelo), aterriza, se abre y suelta a la persona
  release(v, to) {
    const i = this.list.findIndex((b) => b.v === v);
    if (i < 0) return false;
    const b = this.list[i];
    this.list.splice(i, 1);
    if (!b.cap) { // iba de reserva: aparece junto al héroe antes de salir
      const p = b.owner ? b.owner.pos : this.g.player.pos;
      b.cap = this.take();
      b.cap.group.position.set(p.x, p.y + 1.2, p.z);
      b.cap.group.scale.setScalar(RW);
    }
    v.packed = false; v.root.visible = true; v.landing = true;
    b.from = b.cap.group.position.clone();
    b.s0 = Math.min(b.cap.group.scale.x, RW * 1.25);
    b.to = to.clone();
    b.d = 0;
    this.landing.push(b);
    this.place(b, b.from.x, b.from.y, b.from.z, this.miniScale(b));
    return true;
  }

  // quita la cápsula SIN entregar (el clon desaparece antes de llegar): la víctima queda libre donde estaba
  drop(v) {
    const i = this.list.findIndex((b) => b.v === v);
    if (i < 0) return null;
    const b = this.list[i];
    this.list.splice(i, 1);
    const at = b.cap ? b.cap.group.position.clone() : b.v.root.position.clone();
    this.free(b.cap);
    this.restore(b.v);
    return at;
  }
  restore(v) { v.packed = false; v.landing = false; v.root.visible = true; v.root.scale.setScalar(1); }

  clear() {
    for (const b of this.list.concat(this.landing)) { this.free(b.cap); this.restore(b.v); }
    this.list.length = 0; this.landing.length = 0;
    this.yawCam = null;
  }

  miniScale(b) { return Math.min(0.56 / Math.max(0.2, b.h), 0.42 / Math.max(0.2, b.w)); }
  // víctima centrada en el punto de la cápsula
  place(b, x, y, z, s) {
    const root = b.v.root;
    root.scale.setScalar(s);
    root.position.set(x, y - b.h * s * 0.5, z);
  }

  update(dt) {
    if (this.landing.length) this.updateLanding(dt);
    if (!this.list.length) return;
    const cam = this.g.camera, pl = this.g.player;
    cam.getWorldDirection(this.dir);
    if (Math.hypot(this.dir.x, this.dir.z) > 0.05) {
      const want = Math.atan2(this.dir.x, this.dir.z);
      if (this.yawCam === null) this.yawCam = want;
      this.yawCam += Math.atan2(Math.sin(want - this.yawCam), Math.cos(want - this.yawCam)) * (1 - Math.exp(-14 * dt));
    }
    let mine = 0, other = 0;
    for (const b of this.list) {
      b.t += dt;
      if (b.owner) { this.follow(b, other++, b.owner.pos, pl.H || 1.6, dt); continue; }
      const i = mine++;
      // más de MAX_VISIBLE: la nueva se muestra un momento y pasa a la reserva (sigue registrada)
      if (i >= MAX_VISIBLE && b.t > 1.1) {
        if (b.cap) {
          const p = b.cap.group.position;
          for (let k = 0; k < 10; k++) this.g.fx.sparkle(p.x, p.y, p.z, 0x6fe6ff, 2);
          this.free(b.cap); b.cap = null;
          b.v.root.visible = false; b.v.packed = true;
        }
        continue;
      }
      if (!b.cap) { // queda un hueco: vuelve a materializarse junto al héroe
        b.cap = this.take(); b.t = 1; b.pop = 0; b.born = null; b.loc = null; b.fade = 1; // ya en pequeño: nunca reaparece a tamaño real
        b.v.packed = false; b.v.root.visible = true;
      }
      this.follow(b, Math.min(i, MAX_VISIBLE), pl.pos, pl.H || 1.6, dt);
    }
  }

  // ¿está ese punto dentro de una pared o bajo el suelo?
  blocked(x, y, z) {
    const W = this.g.world;
    if (!W.solidsNear) return false;
    if (W.groundY(x, z) > y) return true;
    W.solidsNear(x - RW, x + RW, z - RW, z + RW, this.near);
    return this.near.some((s) => s.y0 < y + 0.2 && s.y1 > y - 0.2);
  }

  // ¿queda ese punto por delante del héroe en la pantalla?
  covers(pos) {
    const cam = this.g.camera, p = this.g.player.pos, H = this.g.player.H || 1.6;
    const a = this.tmp.copy(pos).project(cam), c = this.tmp2.set(p.x, p.y + H * 0.55, p.z).project(cam);
    return a.z < c.z && Math.abs(a.x - c.x) * (cam.aspect || 1.6) < 0.2 && Math.abs(a.y - c.y) < 0.42;
  }

  // lleva la cápsula nº i a su puesto junto a `p` (héroe o clon)
  follow(b, i, p, H, dt) {
    const cam = this.g.camera, yaw = this.yawCam ?? 0;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx; // delante y derecha de la cámara
    const slot = SLOTS[Math.min(i, SLOTS.length - 1)];
    const veh = !b.owner && this.g.player.vehicle ? 1.2 : 0;
    let lat = slot[0] + Math.sign(slot[0]) * (veh + b.push), up = H * slot[1] + veh, back = slot[2];
    // en pantallas estrechas no se salen por los lados
    const dist = Math.hypot(cam.position.x - p.x, cam.position.z - p.z);
    const halfW = (dist + back) * Math.tan(THREE.MathUtils.degToRad(cam.fov || 60) / 2) * (cam.aspect || 1.6);
    const maxLat = Math.max(0.75, halfW * 0.78);
    if (Math.abs(lat) > maxLat) lat = Math.sign(lat) * maxLat;
    // paredes: se comprueba unas pocas veces por segundo; si el puesto está ocupado, se arrima y sube
    b.probe = (b.probe ?? 0) - dt;
    if (b.probe <= 0) {
      b.probe = 0.15;
      b.tight = this.blocked(p.x + rx * lat + fx * back, p.y + up, p.z + rz * lat + fz * back);
    }
    if (b.tight) { lat *= 0.55; up += 0.55; }
    const tgt = this.tmp.set(lat, up, back);
    if (!b.loc) { // coordenadas respecto a la cámara: girarla nunca las cruza por delante del héroe
      if (b.born) { const dx = b.born.x - p.x, dz = b.born.z - p.z; b.loc = new THREE.Vector3(dx * rx + dz * rz, b.born.y - p.y, dx * fx + dz * fz); }
      else b.loc = tgt.clone();
    }
    if (b.t > 0.35) b.loc.lerp(tgt, 1 - Math.exp(-6 * dt));
    if (b.loc.lengthSq() > 400) b.loc.copy(tgt);
    b.pop = Math.min(1, (b.pop ?? 1) + dt * 3);
    const k = Math.min(1, b.t / 0.35), grow = (1 - Math.pow(1 - k, 3)) * b.pop;
    const shrink = Math.min(1, Math.max(0, (b.t - 0.35) / 0.55)), e = shrink * shrink * (3 - 2 * shrink);
    const bob = Math.sin(b.t * 2.1 + b.ph) * 0.045;
    const x = p.x + rx * b.loc.x + fx * b.loc.z, y = p.y + b.loc.y + bob, z = p.z + rz * b.loc.x + fz * b.loc.z;
    const g = b.cap.group;
    const vx = dt > 0 ? (x - g.position.x) / dt : 0, vz = dt > 0 ? (z - g.position.z) / dt : 0;
    g.position.set(x, y, z);
    const big = Math.max(RW, b.r / 1.15);
    g.scale.setScalar(Math.max(0.001, (big + (RW - big) * e) * grow));
    g.rotation.set(Math.sin(b.t * 1.4 + b.ph) * 0.06, 0, Math.sin(b.t * 1.1 + b.ph) * 0.05);
    b.cap.glass.uniforms.uBuild.value = Math.min(1, b.t / 0.4);

    // VISIBILIDAD: si queda por delante del héroe en pantalla, o pegada a la cámara, se vuelve casi invisible y se aparta
    const over = this.covers(g.position), close = cam.position.distanceTo(g.position) < 2.4;
    const hide = b.t > 1 && (over || close);
    b.fade += ((hide ? 0.15 : 1) - b.fade) * (1 - Math.exp(-10 * dt));
    b.push += ((hide && over ? 0.6 : 0) - b.push) * (1 - Math.exp(-(hide ? 4 : 1) * dt));
    b.cap.paint(b.t, Math.min(1, b.t / 0.25) * b.fade, Math.max(0, 1 - b.t / 0.45));

    // la persona flota dentro, en miniatura, mirando hacia donde avanza
    const sp = Math.hypot(vx, vz);
    if (sp > 0.6 && sp < 60) { const want = Math.atan2(vx, vz); b.yaw += Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)) * Math.min(1, dt * 4); }
    const s = 1 + (this.miniScale(b) - 1) * e;
    this.place(b, x, y, z, s);
    b.v.root.rotation.set(Math.sin(b.t * 1.7 + b.ph) * 0.05, b.yaw, Math.sin(b.t * 1.3 + b.ph) * 0.04);
    b.v.root.visible = b.fade > 0.55;
  }

  updateLanding(dt) {
    const vfx = this.g.vfx, fx = this.g.fx;
    for (let i = this.landing.length - 1; i >= 0; i--) {
      const b = this.landing[i], c = b.cap, g = c.group, v = b.v;
      b.d += dt; b.t += dt;
      const to = b.to, rest = to.y + TOP * RW * 1.25;
      // si cruza por delante de la cámara o del héroe, casi invisible: la entrega nunca tapa la vista
      const clear = this.covers(g.position) ? 0.15 : THREE.MathUtils.clamp((this.g.camera.position.distanceTo(g.position) - 3) / 3, 0.12, 1);
      b.fade += (clear - b.fade) * (1 - Math.exp(-14 * dt));
      if (b.d < FLY) { // vuelo en arco hasta la zona de recepción
        const k = b.d / FLY, e = k * k * (3 - 2 * k);
        const x = b.from.x + (to.x - b.from.x) * e, z = b.from.z + (to.z - b.from.z) * e;
        const y = b.from.y + (rest - b.from.y) * e + Math.sin(k * Math.PI) * 0.7;
        g.position.set(x, y, z);
        g.scale.setScalar(b.s0 + (RW * 1.25 - b.s0) * e);
        g.rotation.set(0, b.t * 2, 0);
        c.paint(b.t, b.fade, 0);
        v.root.visible = b.fade > 0.55;
        this.place(b, x, y, z, this.miniScale(b) * (1 + 0.25 * e));
        v.root.rotation.set(0, 0, 0);
        if (Math.random() < 0.5) fx.sparkle(x, y - 0.35, z, 0x6fe6ff, 1.2);
        continue;
      }
      if (!b.opened) { // toma tierra
        b.opened = true;
        g.position.set(to.x, rest, to.z);
        g.rotation.set(0, 0, 0);
        vfx.ring(to.x, to.y + 0.04, to.z, { r0: 0.25, r1: 1.8, dur: 0.55, color: 0x6fe6ff, opacity: 0.85 });
        for (let k = 0; k < 20; k++) { const a = (k / 20) * TAU; fx.sparkle(to.x + Math.cos(a) * 0.4, to.y + 0.2, to.z + Math.sin(a) * 0.4, k % 3 ? 0x6fe6ff : 0xffe070, 2.4); }
      }
      const k = Math.min(1, (b.d - FLY) / OPEN), e = 1 - Math.pow(1 - k, 2);
      // se abre: la tapa sube y gira, la base baja
      c.top.position.y = e * 2.6; c.top.rotation.y = e * 1.6;
      c.bottom.position.y = -e * 0.5;
      c.paint(b.t, (1 - k * k) * b.fade, (1 - k) * 0.7);
      const s0 = this.miniScale(b) * 1.25, y0 = rest - b.h * s0 * 0.5;
      v.root.visible = b.fade > 0.55 || k >= 1; // al salir ya está en su sitio
      v.root.scale.setScalar(s0 + (1 - s0) * e);
      v.root.position.set(to.x, y0 + (to.y - y0) * e, to.z);
      if (k >= 1) {
        this.free(c);
        this.landing.splice(i, 1);
        v.root.scale.setScalar(1);
        v.landing = false;
      }
    }
  }
}
