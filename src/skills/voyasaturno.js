/* ======================================================================
   VOYA — CORONA DE SATURNO: giro helicoidal, invocación, planeta Saturno con sus siete anillos y descarga en
   varios planos. Hereda la habilidad del juego: daño de cada anillo y de la descarga, radios, empuje, levitación,
   recarga y controles no cambian. Lo nuevo en tiempos es el giro (0,85 s) antes de invocar.
   ====================================================================== */
import * as THREE from 'three';
import { V, ease, lerp, clamp } from './base.js';
import { rnd, TAU } from './attack.js';
import { Trail } from '../weapons/system.js';

const GIRO = 0.85, ALTO = 1.25, FLOTA = 0.75, c01 = (x) => clamp(x, 0, 1);
const VIOLETA = 0x8a3dff, ETER = 0x4a7aff, FRIO = 0xdfe8ff, ORO = 0xffc85a;
const RP = 0.88; // radio del planeta (m)
// franja de cada anillo (D C B A F G E), en radios del planeta: interior, exterior, opacidad, cruce
const BANDAS = [
  [1.22, 1.38, 1.0, 0.07], [1.42, 1.64, 0.85, -0.08], [1.68, 2.02, 1.0, 0.03], [2.11, 2.34, 0.95, -0.05],
  [2.4, 2.49, 1.0, 0.11], [2.56, 2.72, 0.95, -0.11], [2.8, 3.05, 0.85, 0.09],
];

// poses: aF/aO/aB = brazo adelante / abierto / codo (R y L) · lean/twist · hx · c flexión · leg pierna recogida
const POSES = {
  invoca: { rF: 2.45, rO: 0.35, rB: 0.25, lF: 1.25, lO: 0.45, lB: 0.2, twist: -0.12, lean: -0.16, hx: -0.12, leg: 1, st: 0.1 },
  manda: { rF: 1.55, rO: 0.12, rB: 0.05, lF: 0.2, lO: 1.15, lB: 0.5, twist: 0.3, lean: 0.14, leg: 0.8, st: 0.12 },
  corona: { rF: 0.45, rO: 1.4, rB: 0.2, lF: 0.45, lO: 1.4, lB: 0.2, lean: -0.26, hx: -0.2, leg: 1, st: 0.14 },
  recoge: { rF: 0.7, rO: 0.1, rB: 1.95, lF: 0.7, lO: 0.1, lB: 1.95, lean: 0.34, hx: 0.2, leg: 0.6, c: 0.35, st: 0.14 },
  empuja: { rF: 1.62, rO: 0.2, rB: 0.02, lF: 1.62, lO: 0.2, lB: 0.02, lean: -0.22, hx: -0.06, leg: 0.3, st: 0.24 },
  aterriza: { rF: 0.3, rO: 0.55, rB: 0.6, lF: 0.3, lO: 0.55, lB: 0.6, lean: 0.24, c: 1, st: 0.22 },
};
const CLAVES = ['rF', 'rO', 'rB', 'lF', 'lO', 'lB', 'twist', 'lean', 'hx', 'c', 'st', 'leg'];

function planeta() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  const bandas = ['#8a6a48', '#b9925c', '#dcc08a', '#f1dfb2', '#d9ab63', '#f6e8c4', '#c99a5e', '#ead29c', '#f3e2b8', '#c48d52', '#e6c88e', '#b08256', '#d6b47e', '#8f6c4a'];
  const h = cv.height / bandas.length;
  bandas.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h, cv.width, h + 1); });
  // nubes: vetas onduladas que rompen las franjas
  for (let i = 0; i < 260; i++) {
    const y = rnd(0, cv.height), x = rnd(-60, cv.width), l = rnd(30, 150);
    g.strokeStyle = bandas[(Math.random() * bandas.length) | 0]; g.globalAlpha = rnd(0.25, 0.7); g.lineWidth = rnd(1, 5);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y + rnd(-7, 7), x + l, y + rnd(-2, 2)); g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: tex }, uT: { value: 0 }, uF: { value: 0 }, uAn: { value: 0 } }, transparent: false, toneMapped: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vW; void main(){ vUv = uv; vP = position; vN = normalize(normal); vW = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uT; uniform float uF; uniform float uAn; varying vec2 vUv; varying vec3 vN; varying vec3 vP; varying vec3 vW;
      void main(){
        vec3 col = texture2D(uMap, vec2(vUv.x + uT * 0.025 + 0.012 * sin(vUv.y * 40.0 + uT), vUv.y)).rgb;
        vec3 L = normalize(vec3(-0.55, 0.62, 0.56));
        float luz = 0.28 + 0.85 * smoothstep(-0.25, 0.9, dot(vN, L));
        // sombra de los anillos: rayo hacia la luz hasta el plano del ecuador
        float s = -vP.y / L.y;
        if (s > 0.0) { float r = length(vP.xz + L.xz * s);
          float b = smoothstep(1.2, 1.26, r) * (1.0 - smoothstep(2.3, 2.4, r)) * (0.55 + 0.45 * sin(r * 34.0)) * (1.0 - 0.8 * smoothstep(0.05, 0.02, abs(r - 2.07)));
          luz *= 1.0 - 0.55 * b * uAn; }
        float borde = pow(1.0 - abs(vW.z), 2.5);
        gl_FragColor = vec4(col * luz + vec3(1.0, 0.8, 0.45) * borde * 0.55 + vec3(0.55, 0.3, 1.0) * uF, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.frustumCulled = false; m.userData.own = true;
  const g2 = new THREE.Group(); g2.add(m);
  return { g: g2, m, U: mat.uniforms, dispose() { m.geometry.dispose(); mat.dispose(); tex.dispose(); } };
}

export const saturno = (Base) => class SaturnoVoya extends Base {
  build() {
    this.cur = {}; this.pose0 = null; this.vuelo = null; this.sat = null; this.mat = BANDAS.map(() => 0); this.kx = 0; this.conv = 0; this.boom = null;
    this.estelas = [];
    return [{ name: 'giro', dur: GIRO, enter: this.enterGiro, tick: this.tickGiro }, ...super.build()];
  }
  hueso(n) { const b = this.p.model.bones[n]; return b ? b.getWorldPosition(new THREE.Vector3()) : null; }
  estela(i, q, ancho = 0.26) { const t = this.estelas[i]; if (t && q) t.push(q, q.clone().setY(q.y - ancho)); }
  pintaEstelas(dt, on) { for (const t of this.estelas) t.update(dt, on); }

  /* ---------- cuerpo ---------- */
  capaHuesos() {
    return (B, dt, t, fx) => {
      const p = this.p, quieta = 1 - c01(Math.hypot(p.vx || 0, p.vz || 0) / 4), C = this.cur, g = (k) => C[k] || 0, S = this.vuelo;
      const flota = c01((this.pose.dy || 0) / 0.5);
      if (S) { // GIRO HELICOIDAL: anticipación, piernas en tijera y brazos que se cierran para acelerar y se abren para frenar
        const { a, u, gira } = S;
        for (const [n, sg] of [['L', 1], ['R', -1]]) {
          const corta = n === 'L' ? 1 : 0.35;
          fx.rot(B['thigh_' + n], 1, 0, 0, -0.6 * a - 1.25 * corta * gira + (n === 'R' ? 0.25 * gira : 0));
          fx.rot(B['shin_' + n], 1, 0, 0, 1.1 * a + 1.6 * corta * gira);
          fx.rot(B['foot_' + n], 1, 0, 0, -0.45 * a + 0.35 * gira);
          fx.rot(B['upper_arm_' + n], 1, 0, 0, 0.9 * a - 0.7 * gira); fx.rot(B['upper_arm_' + n], 0, 0, 1, sg * (0.15 + 0.35 * a + (n === 'L' ? 0.3 : 1.35) * gira * (0.4 + 0.6 * u)));
          fx.rot(B['forearm_' + n], 1, 0, 0, -0.45 * a - (n === 'L' ? 1.7 : 0.5) * gira);
          fx.rot(B['ear_' + n + '_1'], 1, 0, 0, -0.45 * gira);
        }
        fx.rot(B.spine, 1, 0, 0, 0.35 * a - 0.16 * gira); fx.rot(B.chest, 0, 1, 0, 0.35 * a - 0.3 * gira * Math.cos(u * Math.PI)); fx.rot(B.head, 0, 1, 0, -0.3 * a + 0.25 * gira);
        for (let i = 1; i <= 5; i++) { fx.rot(B['tail_' + i], 0, 1, 0, 0.3 * gira * Math.sin(u * 7 - i * 0.6) - 0.16 * gira); fx.rot(B['tail_' + i], 1, 0, 0, -0.18 * a + 0.12 * gira); }
        return;
      }
      const c = g('c') * quieta, st = g('st') * quieta, leg = g('leg') * flota;
      fx.rot(B.spine, 1, 0, 0, g('lean') * 0.5); fx.rot(B.chest, 1, 0, 0, g('lean') * 0.5);
      fx.rot(B.spine, 0, 1, 0, g('twist') * 0.4); fx.rot(B.chest, 0, 1, 0, g('twist') * 0.6);
      fx.rot(B.head, 0, 1, 0, -g('twist') * 0.6); fx.rot(B.head, 1, 0, 0, g('hx') - g('lean') * 0.5);
      for (const [n, sg] of [['L', 1], ['R', -1]]) {
        const izq = n === 'L', r = !izq, br = 0.04 * Math.sin(t * 2.6 + sg) * flota;
        fx.rot(B['thigh_' + n], 1, 0, 0, -c * 0.55 + leg * (izq ? -0.75 : 0.12)); fx.rot(B['thigh_' + n], 0, 0, 1, sg * st);
        fx.rot(B['shin_' + n], 1, 0, 0, c * 0.95 + leg * (izq ? 1.35 : 0.22)); fx.rot(B['foot_' + n], 1, 0, 0, -c * 0.4 + leg * 0.3);
        fx.rot(B['upper_arm_' + n], 1, 0, 0, -g(r ? 'rF' : 'lF') + br); fx.rot(B['upper_arm_' + n], 0, 0, 1, sg * (g(r ? 'rO' : 'lO') + br));
        fx.rot(B['forearm_' + n], 1, 0, 0, -g(r ? 'rB' : 'lB'));
        if (this.pose0) fx.rot(B['ear_' + n + '_1'], 1, 0, 0, -0.15 * flota + 0.05 * Math.sin(t * 7 + sg));
      }
      // muñeca: el gesto de mando al lanzar cada anillo
      if (this.pose0 === 'manda' && this.t < 0.75) fx.rot(B.hand_R, 1, 0, 0, -0.5 * Math.sin(this.t * TAU / 0.18) * (1 - this.t / 0.75));
      if (this.pose0) for (let i = 1; i <= 5; i++) { fx.rot(B['tail_' + i], 1, 0, 0, -0.2 * flota + 0.04 * Math.sin(t * 3 - i)); fx.rot(B['tail_' + i], 0, 1, 0, 0.16 * Math.sin(t * 2.4 - i * 0.8) * flota); }
    };
  }
  anima(dt, ritmo = 10) {
    const to = POSES[this.pose0] || {}, a = 1 - Math.exp(-ritmo * dt);
    for (const k of CLAVES) this.cur[k] = (this.cur[k] || 0) + ((to[k] || 0) - (this.cur[k] || 0)) * a;
    this.pose.rx = 0;
  }

  /* ---------- 1 · GIRO HELICOIDAL ---------- */
  enterGiro() {
    const lista = this.objetivos(); if (lista[0]) this.face(lista[0].pos.x, lista[0].pos.z);
    this.liftK = 0; this.armK = 0; this.spinV = 0;
    this.estelas = [[ETER, FRIO], [VIOLETA, ETER], [VIOLETA, ORO]].map(([a, b]) => { const tr = new Trail(this.g.scene, a, b, 26, 0.85); this.track({ kill: () => tr.dispose() }); return tr; });
    this.vuelo = { a: 0, u: 0, gira: 0 };
    this.setBones(this.capaHuesos());
    this.sfx('warp');
  }
  tickGiro(dt, k) {
    const p = this.p, t = k * GIRO, S = this.vuelo, fx = this.g.fx;
    const a = t < 0.18 ? ease(t / 0.18) : 1 - c01((t - 0.18) / 0.1);
    const u = c01((t - 0.18) / (GIRO - 0.18)), s = u * u * u * (u * (u * 6 - 15) + 10); // acelera y frena
    S.a = a; S.u = u; S.gira = u > 0 ? Math.pow(Math.sin(Math.PI * c01(u * 0.96)), 0.6) : 0;
    this.pose.spin = TAU * s; this.pose.rx = 0;
    this.pose.dy = u > 0 ? ALTO * (1 - Math.pow(1 - u, 2.2)) : -0.2 * a;
    if (u > 0.02) {
      this.estela(0, this.hueso('hand_R')); this.estela(1, this.hueso('hand_L')); this.estela(2, this.hueso('foot_R'), 0.16);
      // hélice de Éter que sube con ella
      for (let i = 0; i < 3; i++) { const an = p.facing + TAU * s * 1.0 + i * TAU / 3, r = 0.85 - 0.25 * S.gira; fx.spark.emit(p.pos.x + Math.sin(an) * r, p.pos.y + 0.15 + this.pose.dy * rnd(0.6, 1.1), p.pos.z + Math.cos(an) * r, 0, rnd(0.2, 0.9), 0, rnd(0.4, 0.7), 0.13, 0.01, i ? VIOLETA : ETER, FRIO, 0.95, 0, 0, 1); }
    }
    if (t > 0.18 && !this.salto) { this.salto = true; this.shake(0.12); this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: 2.4, dur: 0.4, color: ETER, opacity: 0.8 }); this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.2, r1: 1.5, dur: 0.3, color: VIOLETA, opacity: 0.7 }); fx.dustPuff(p.pos.x, p.pos.y + 0.05, p.pos.z, 1); }
    this.pintaEstelas(dt, u > 0.02);
  }

  /* ---------- 2 · INVOCACIÓN: primero el planeta, después los anillos ---------- */
  enterRise() {
    super.enterRise();
    this.salto = false; this.vuelo = null; this.pose.spin = 0; this.pose0 = 'invoca';
    this.setBones(this.capaHuesos());
    this.core.visible = false; this.halo.visible = false; // el núcleo ahora es Saturno
    this.sat = planeta(); this.sat.g.scale.setScalar(0.01); this.prop(this.sat.g); this.track({ kill: () => this.sat && this.sat.dispose() });
    this.rings.forEach((r, i) => {
      const [a, b] = BANDAS[i];
      r.m.geometry = new THREE.RingGeometry(a / b, 1, 128, 3); r.U.uIn.value = a / b; r.U.uO.value = BANDAS[i][2]; r.U.uK.value = 0;
      this.track({ kill: () => r.m.geometry.dispose() });
    });
    this.sitio = new THREE.Vector3(); this.colocaPlaneta(0);
  }
  // Saturno flota al fondo, por encima y por delante de Voya (la cámara va detrás de ella)
  colocaPlaneta(dt) {
    const p = this.p, f = this.p.facing, y = p.pos.y + 3.45 + 0.08 * Math.sin(this.t * 1.7);
    this.sitio.set(p.pos.x + Math.sin(f) * 2.5, y, p.pos.z + Math.cos(f) * 2.5);
    this.qSat = (this.qSat || new THREE.Quaternion()).setFromEuler(new THREE.Euler(-0.5, f, 0.36, 'YXZ'));
    if (!this.sat) return;
    this.sat.g.position.copy(this.sitio); this.sat.g.quaternion.copy(this.qSat);
    this.sat.U.uT.value += dt;
  }
  layout(dt = 0.016) {
    const q = new THREE.Quaternion(), e = new THREE.Euler(), H = this.hub(), c = new THREE.Vector3();
    const frente = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.25, this.p.facing, 0, 'YXZ'));
    this.spinV += dt; this.colocaPlaneta(dt);
    const kx = this.kx, conv = this.conv, boom = this.boom;
    this.rings.forEach((r, i) => {
      const [, out, , cruce] = BANDAS[i], cr = i % 2 ? -1 : 1;
      c.lerpVectors(this.sitio, H, kx);
      // en formación: concéntricos en el ecuador, algo cruzados; al expandirse, cada uno abre su propio plano
      e.set(cruce + kx * cr * (0.16 + i * 0.05), 0, cruce * 0.6 - kx * cr * (0.34 - i * 0.03));
      q.setFromEuler(e); q.premultiply(this.qSat);
      let s = out * RP * this.mat[i] + this.fronts[i];
      if (conv > 0) { s = lerp(s, 1.0 + i * 0.17, conv); q.slerp(frente, conv); c.addScaledVector(V(Math.sin(this.p.facing), 0, Math.cos(this.p.facing)), conv * (0.55 + i * 0.07)); }
      if (boom !== null) { const u = c01((boom - i * 0.035) / 0.7); s = lerp(1.0 + i * 0.17, this.def.radius * (0.55 + 0.08 * i), 1 - Math.pow(1 - u, 3)); q.copy(frente).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(cr * u * (0.25 + i * 0.2), 0, cr * u * (i * 0.17)))); c.copy(H); }
      r.g.position.copy(c); r.g.quaternion.copy(q);
      r.g.scale.setScalar(Math.max(0.01, s));
      r.spin.rotation.y += dt * (0.35 + 0.12 * i) * (CR_SENTIDO[i]);
      r.U.uT.value = this.t * (1 + i * 0.3);
    });
    this.core.position.copy(this.sitio); this.halo.position.copy(this.sitio); this.light.position.copy(this.sitio);
  }
  polvo(n, escala = 1) {
    const fx = this.g.fx, v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const b = BANDAS[(Math.random() * 7) | 0], a = rnd(0, TAU), r = rnd(b[0], b[1] * 1.1) * RP * escala;
      v.set(Math.cos(a) * r, rnd(-0.05, 0.05), Math.sin(a) * r).applyQuaternion(this.qSat).add(this.sitio);
      fx.spark.emit(v.x, v.y, v.z, rnd(-0.15, 0.15), rnd(-0.1, 0.15), rnd(-0.15, 0.15), rnd(0.3, 0.7), rnd(0.04, 0.09), 0.01, Math.random() < 0.6 ? ORO : FRIO, VIOLETA, 0.9, 0, 0, 1);
    }
  }
  tickRise(dt, k) {
    this.pose0 = 'invoca'; this.anima(dt, 7);
    this.pose.spin = 0; this.pose.dy = lerp(ALTO, FLOTA, ease(c01(k / 0.55))) + 0.04 * Math.sin(this.t * 3);
    this.liftK = 0.8; this.fronts = this.fronts.map(() => 0);
    const np = ease(c01(k / 0.4));
    this.sat.g.scale.setScalar(Math.max(0.01, RP * np));
    this.mat = BANDAS.map((b, i) => ease(c01((k - 0.3 - i * 0.065) / 0.24)));
    this.rings.forEach((r, i) => { r.U.uK.value = c01(this.mat[i] * 1.4); r.U.uFlash.value = this.mat[i] > 0 ? Math.max(0, 1 - this.mat[i]) : 0; });
    this.sat.U.uAn.value = c01((k - 0.35) / 0.5);
    this.layout(dt);
    this.light.intensity = 3.5 * np; this.light.color.setHex(ORO);
    // materia que se concentra en el planeta
    for (let i = 0; i < 3; i++) { const d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(2.2, 3.4)); const s = this.sitio.clone().add(d); this.g.fx.spark.emit(s.x, s.y, s.z, -d.x * 2.4, -d.y * 2.4, -d.z * 2.4, 0.4, rnd(0.06, 0.13), 0.01, i ? ORO : ETER, VIOLETA, 0.95, 0, 0, 1); }
    // partículas que orbitan alrededor de Voya
    const p = this.p; for (let i = 0; i < 2; i++) { const a = this.t * 4 + i * Math.PI; this.g.fx.spark.emit(p.pos.x + Math.cos(a) * 1.05, p.pos.y + this.pose.dy + 0.8 + 0.4 * Math.sin(a * 0.7), p.pos.z + Math.sin(a) * 1.05, 0, 0, 0, 0.45, 0.11, 0.01, i ? FRIO : VIOLETA, ETER, 0.9, 0, 0, 1); }
    this.pintaEstelas(dt, false);
  }

  /* ---------- 3 · ÓRDENES DE ATAQUE ---------- */
  tickStrike(dt, k) {
    this.pose0 = this.plan ? 'manda' : 'corona'; this.anima(dt, 14);
    this.mat = BANDAS.map(() => 1); this.sat.g.scale.setScalar(RP);
    super.tickStrike(dt, k);
    this.pose.dy = lerp(FLOTA, this.def.lift, ease(c01(this.t / 0.3))) + 0.04 * Math.sin(this.t * 3);
    this.light.intensity = 3.5;
    // estelas de los tres anillos que van delante
    if (this.plan) {
      const fuera = this.rings.map((r, i) => ({ r, i, u: this.t - this.plan[i].delay })).filter((o) => o.u > 0 && o.u < 1.28);
      for (let n = 0; n < 3; n++) { const o = fuera.length ? fuera[fuera.length - 1 - n] : null; if (o) this.estela(n, o.r.g.position.clone(), 0.3); }
      this.pintaEstelas(dt, fuera.length > 0);
    }
    this.polvo(3);
  }

  /* ---------- 4 · CORONA PLANETARIA ---------- */
  enterExpand() { super.enterExpand(); for (const t of this.estelas) t.pts.length = 0; this.ondaG = 0; }
  tickExpand(dt, k) {
    this.kx = ease(c01(k / 0.3)); this.conv = ease(c01((k - 0.84) / 0.16));
    this.pose0 = k > 0.82 ? 'recoge' : 'corona'; this.anima(dt, k > 0.82 ? 16 : 9);
    super.tickExpand(dt, k);
    this.sat.g.scale.setScalar(RP * (1 + 0.06 * Math.sin(this.t * 6)));
    this.sat.U.uAn.value = 1 - this.kx * 0.6;
    this.rings.forEach((r) => { r.U.uFlash.value = 0.35 * this.conv; });
    this.ondaG -= dt;
    if (this.ondaG <= 0 && k < 0.8) { this.ondaG = 0.28; this.vfx.ring(this.p.pos.x, null, this.p.pos.z, { r0: 0.5, r1: this.def.radius, dur: 0.75, color: [VIOLETA, ETER, ORO][(this.t * 4 | 0) % 3], opacity: 0.5 }); }
    this.pintaEstelas(dt, false);
    this.polvo(4);
  }

  /* ---------- 5 · LIBERACIÓN PLANETARIA ---------- */
  enterBurst() {
    super.enterBurst();
    this.boom = 0; this.conv = 0; this.pose0 = 'empuja';
    const p = this.p, H = this.hub(), R = this.def.radius, fr = V(Math.sin(p.facing), 0, Math.cos(p.facing));
    [[0, 0, VIOLETA, 1], [Math.PI / 2, 0, ETER, 0.75], [1.0, 0.8, ORO, 0.65], [1.15, -0.9, FRIO, 0.9]].forEach(([rx, rz, col, f], i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 96), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, toneMapped: false }));
      m.position.copy(H); m.rotation.set(rx, p.facing, rz, 'YXZ'); m.userData.temp = true; m.frustumCulled = false;
      this.vfx.add(m, 0.65 + i * 0.09, (it) => { const u = c01(it.t / it.life); m.scale.setScalar(0.3 + R * f * (1 - Math.pow(1 - u, 3))); m.material.opacity = 0.85 * (1 - u); });
    });
    // grietas luminosas en el suelo
    const grietas = new THREE.Group(); grietas.userData.temp = true;
    const gm = new THREE.MeshBasicMaterial({ color: 0xa46bff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    for (let i = 0; i < 11; i++) {
      let a = i * TAU / 11 + rnd(-0.15, 0.15), x = p.pos.x, z = p.pos.z;
      for (let s = 0; s < 4; s++) {
        const L = rnd(0.9, 1.6); a += rnd(-0.35, 0.35);
        const nx = x + Math.sin(a) * L, nz = z + Math.cos(a) * L;
        const t = new THREE.Mesh(new THREE.BoxGeometry(0.09 * (1 - s * 0.2), 0.02, L), gm);
        t.position.set((x + nx) / 2, this.gy((x + nx) / 2, (z + nz) / 2) + 0.05, (z + nz) / 2); t.rotation.y = a; grietas.add(t);
        x = nx; z = nz;
      }
    }
    this.vfx.add(grietas, 1.0, (it) => { const u = c01(it.t / it.life); gm.opacity = 0.95 * (1 - u * u); });
    // fragmentos que salen despedidos
    const geo = new THREE.IcosahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ color: 0x5b4a8a, emissive: 0x6a2cff, emissiveIntensity: 0.9, flatShading: true });
    this.track({ kill: () => { geo.dispose(); mat.dispose(); } });
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(geo, mat); this.prop(m); m.position.copy(H); m.scale.setScalar(rnd(0.07, 0.18));
      const v = V(rnd(-1, 1), rnd(0.1, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(5, 11)).addScaledVector(fr, 3);
      this.vfx.add(new THREE.Object3D(), 0.9, (it, d) => { v.y -= 12 * d; m.position.addScaledVector(v, d); m.rotation.x += d * 7; m.rotation.z += d * 5; m.visible = it.t < 0.85; });
    }
    for (let i = 0; i < 60; i++) { const d = V(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize().addScaledVector(fr, 0.6); this.g.fx.spark.emit(H.x, H.y, H.z, d.x * rnd(4, 11), d.y * rnd(3, 8), d.z * rnd(4, 11), rnd(0.4, 0.9), rnd(0.08, 0.18), 0.02, i % 4 ? VIOLETA : ORO, ETER, 1, 0, 3, 1); }
  }
  tickBurst(dt, k) {
    this.boom = k; this.anima(dt, 24);
    super.tickBurst(dt, k);
    this.sat.g.scale.setScalar(RP * (1 + 0.3 * Math.sin(Math.PI * c01(k * 1.6))));
    this.sat.U.uF.value = 0.8 * (1 - k); this.sat.U.uAn.value = 0;
    this.pose.dy = this.def.lift;
  }

  /* ---------- 6 · DESCENSO: los anillos vuelven, se deshacen en polvo y aterriza ---------- */
  tickLand(dt, k) {
    this.pose0 = k > 0.45 ? 'aterriza' : 'corona'; this.anima(dt, 14);
    super.tickLand(dt, k);
    this.boom = null; this.kx = 0; this.conv = 0; this.fronts = this.fronts.map(() => 0);
    this.mat = BANDAS.map(() => 1 - 0.5 * ease(k));
    this.layout(dt);
    this.rings.forEach((r) => { r.U.uK.value = c01(Math.sin(Math.PI * c01(k * 1.3)) * 1.2); r.U.uFlash.value = 0; });
    this.sat.g.scale.setScalar(Math.max(0.01, RP * (1 - ease(c01((k - 0.45) / 0.55)))));
    this.pose.dy = this.def.lift * (1 - ease(c01(k / 0.6))) - 0.22 * Math.sin(Math.PI * c01((k - 0.5) / 0.5));
    this.polvo(k < 0.85 ? 6 : 1, 1 + k * 0.5);
  }
  cleanup() { super.cleanup(); this.pose.spin = 0; this.vuelo = null; this.salto = false; this.sat = null; this.pose0 = null; }
};
const CR_SENTIDO = [1, -1, 0.8, -1.2, 1.5, -0.7, 0.9];
