/* ======================================================================
   VOYA — ANANKÉ: mortal hacia atrás de activación, poses por fase y distorsión reforzada. Hereda la habilidad del
   juego: daño, radios, levitación, empuje, recarga y apagado de incendios no cambian. Lo nuevo en tiempos es la
   mortal (0,74 s) antes de extender la mano. El arco que dibuja la mortal se cierra y es el primer anillo.
   ====================================================================== */
import * as THREE from 'three';
import { V, ease, lerp, clamp } from './base.js';
import { rnd, TAU } from './attack.js';

const MORTAL = 0.74, c01 = (x) => clamp(x, 0, 1);
const VIOLETA = 0x8a3dff, ETER = 0x4a7aff, FRIO = 0xdfe8ff, ORO = 0xffc85a;

// poses: aF/aO/aB = brazo adelante / abierto / codo · (R y L) · lean/twist torso · hx cabeza · c flexión · st apertura
const POSES = {
  extender: { rF: 1.5, rO: 0.1, rB: 0.1, lF: -0.5, lO: 0.55, lB: 0.5, twist: -0.42, lean: 0.06, c: 0.28, paso: 1, st: 0.08 },
  gravedad: { rF: 1.3, rO: 0.42, rB: 0.55, lF: 1.15, lO: 0.5, lB: 0.6, twist: -0.1, lean: 0.14, hx: 0.08, c: 0.55, st: 0.24 },
  anticipa: { rF: 1.45, rO: 0.75, rB: 0.3, lF: 0.9, lO: 0.85, lB: 0.4, twist: -0.3, lean: -0.1, c: 0.4, st: 0.24 },
  punyo:    { rF: 0.95, rO: 0.12, rB: 1.75, lF: 0.35, lO: 0.45, lB: 1.2, twist: 0.34, lean: 0.3, hx: 0.12, c: 0.75, st: 0.26 },
  estallido: { rF: 0.35, rO: 1.5, rB: 0.05, lF: 0.35, lO: 1.5, lB: 0.05, lean: -0.34, hx: -0.25, c: 0.6, st: 0.28 },
};

export const ananke = (Base) => class AnankeVoya extends Base {
  setBones() { super.setBones(this.capa || (this.capa = this.crearCapa())); } // una sola capa de huesos para todo el poder

  build() {
    const [a, b, c, d] = super.build(), self = this;
    const con = (s, enter, tick) => ({ ...s, enter() { s.enter.call(this); if (enter) enter(); }, tick(dt, k) { s.tick.call(this, dt, k); if (tick) tick(dt, k); } });
    return [
      { name: 'mortal', dur: MORTAL, enter: this.enterMortal, tick: this.tickMortal },
      con(a, () => { self.pose0 = 'extender'; self.abreAnillos(); }, (dt) => self.animaPose(dt)),
      con(b, () => { self.pose0 = 'gravedad'; }, (dt, k) => { self.animaPose(dt); self.tickControl(dt, k); }),
      con(c, () => { self.pose0 = 'anticipa'; self.quieto = null; }, (dt, k) => { if (k > 0.3) self.pose0 = 'punyo'; self.animaPose(dt, 22); self.tickCierre(dt, k); }),
      con(d, () => { self.pose0 = 'estallido'; self.ondaAAA(); }, (dt, k) => { if (k > 0.55) self.pose0 = null; self.animaPose(dt, k > 0.55 ? 8 : 26); }),
    ];
  }

  /* ---------- cuerpo ---------- */
  crearCapa() {
    const self = this, q = new THREE.Quaternion(), P = new THREE.Vector3(), O = new THREE.Vector3(), X = new THREE.Vector3();
    this.cur = this.cur || {}; // (no reiniciar aquí el estado de la mortal: ya está en marcha)
    return (B, dt, t, fx) => {
      const p = self.p, v = Math.hypot(p.vx || 0, p.vz || 0), quieta = 1 - c01(v / 4), C = self.cur, g = (k) => C[k] || 0;
      const S = self.salto, tr = 0.025 * Math.sin(t * 23) * (self.pose0 === 'gravedad' ? 1 : 0);
      if (S) { // MORTAL
        const { agacha, vuelo, caida, u } = S, t2 = self.tuck;
        for (const [n, sg] of [['L', 1], ['R', -1]]) {
          fx.rot(B['thigh_' + n], 1, 0, 0, -(0.55 * agacha + 1.75 * t2 + 0.55 * caida));
          fx.rot(B['shin_' + n], 1, 0, 0, 1.05 * agacha + 2.15 * t2 + 1.0 * caida);
          fx.rot(B['foot_' + n], 1, 0, 0, -(0.45 * agacha + 0.45 * caida));
          const brazo = 1.0 * agacha - 2.5 * vuelo * (1 - t2) - 1.15 * t2 - 0.25 * caida; // atrás → arriba → rodillas
          fx.rot(B['upper_arm_' + n], 1, 0, 0, brazo); fx.rot(B['upper_arm_' + n], 0, 0, 1, sg * (0.2 * agacha + 0.95 * caida));
          fx.rot(B['forearm_' + n], 1, 0, 0, -(0.25 * agacha + 0.9 * t2 + 0.3 * caida));
        }
        fx.rot(B.spine, 1, 0, 0, 0.3 * agacha + 0.35 * t2 + 0.2 * caida - 0.2 * vuelo * (1 - t2)); fx.rot(B.chest, 1, 0, 0, 0.15 * agacha + 0.3 * t2);
        fx.rot(B.head, 1, 0, 0, 0.3 * t2 - 0.2 * caida);
        for (let i = 1; i <= 5; i++) fx.rot(B['tail_' + i], 1, 0, 0, -0.22 * agacha + 0.3 * vuelo * Math.sin(u * TAU - i * 0.5) + 0.12 * caida);
        for (const n of ['L', 'R']) fx.rot(B['ear_' + n + '_1'], 1, 0, 0, -0.35 * (agacha + vuelo));
        // giro completo hacia atrás alrededor del CENTRO del cuerpo (no de los pies)
        const root = B.root;
        if (root && self.giro) {
          const m = p.model.root; m.updateMatrixWorld(true);
          root.getWorldPosition(O); P.set(m.position.x, m.position.y + p.H * 0.52, m.position.z);
          X.set(Math.cos(p.facing), 0, -Math.sin(p.facing)); // su izquierda
          q.setFromAxisAngle(X, -self.giro);
          O.sub(P).applyQuaternion(q).add(P);
          fx.rot(root, 1, 0, 0, -self.giro);
          root.parent.updateMatrixWorld(true); root.position.copy(root.parent.worldToLocal(O));
        }
        return;
      }
      const c = g('c') * quieta, st = g('st') * quieta, paso = g('paso') * quieta;
      fx.rot(B.spine, 1, 0, 0, g('lean') * 0.5); fx.rot(B.chest, 1, 0, 0, g('lean') * 0.5);
      fx.rot(B.spine, 0, 1, 0, g('twist') * 0.4); fx.rot(B.chest, 0, 1, 0, g('twist') * 0.6);
      fx.rot(B.head, 0, 1, 0, -g('twist') * 0.6); fx.rot(B.head, 1, 0, 0, g('hx') - g('lean') * 0.5);
      for (const [n, sg] of [['L', 1], ['R', -1]]) {
        const pz = paso * (n === 'L' ? -0.4 : 0.28);
        fx.rot(B['thigh_' + n], 1, 0, 0, -c * 0.55 + pz); fx.rot(B['thigh_' + n], 0, 0, 1, sg * st);
        fx.rot(B['shin_' + n], 1, 0, 0, c * 0.95); fx.rot(B['foot_' + n], 1, 0, 0, -c * 0.4 - pz); fx.rot(B['foot_' + n], 0, 0, 1, -sg * st);
        const r = n === 'R';
        fx.rot(B['upper_arm_' + n], 1, 0, 0, -g(r ? 'rF' : 'lF') + tr); fx.rot(B['upper_arm_' + n], 0, 0, 1, sg * (g(r ? 'rO' : 'lO') + tr));
        fx.rot(B['forearm_' + n], 1, 0, 0, -g(r ? 'rB' : 'lB'));
        const tira = self.pose0 === 'gravedad' || self.pose0 === 'punyo' ? 1 : 0.4; // orejas atraídas
        fx.rot(B['ear_' + n + '_1'], 1, 0, 0, (0.22 + 0.06 * Math.sin(t * 17 + sg)) * tira * (self.pose0 ? 1 : 0));
      }
      if (self.pose0) for (let i = 1; i <= 5; i++) { fx.rot(B['tail_' + i], 1, 0, 0, -0.14 + 0.03 * Math.sin(t * 9 - i)); fx.rot(B['tail_' + i], 0, 1, 0, 0.1 * Math.sin(t * 4 - i * 0.8)); }
    };
  }
  animaPose(dt, ritmo = 11) {
    const to = POSES[this.pose0] || {}, a = 1 - Math.exp(-ritmo * dt);
    for (const k of ['rF', 'rO', 'rB', 'lF', 'lO', 'lB', 'twist', 'lean', 'hx', 'c', 'st', 'paso']) this.cur[k] = (this.cur[k] || 0) + ((to[k] || 0) - (this.cur[k] || 0)) * a;
    const v = Math.hypot(this.p.vx || 0, this.p.vz || 0);
    this.pose.dy = -this.p.H * 0.07 * (this.cur.c || 0) * (1 - c01(v / 4));
    this.pose.rx = 0;
  }

  /* ---------- MORTAL ---------- */
  enterMortal() {
    this.giro = 0; this.tuck = 0; this.salto = { agacha: 0, vuelo: 0, caida: 0, u: 0 }; this.pose0 = null; this.aterrizo = false;
    this.setBones();
    // arco que dibuja su trayectoria (luego se cierra y se convierte en el primer anillo de la distorsión)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uF: { value: 0 }, uA: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uF; uniform float uA; varying vec2 vUv;
        void main(){ if (vUv.x > uF) discard; float punta = smoothstep(uF - 0.22, uF, vUv.x);
          vec3 c = mix(mix(vec3(0.54, 0.24, 1.0), vec3(0.29, 0.48, 1.0), vUv.x), vec3(0.9, 0.93, 1.0), punta * 0.8);
          gl_FragColor = vec4(c, uA * (0.45 + 0.55 * max(punta, step(0.99, uF)))); }`,
    });
    const arco = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 90), mat);
    arco.frustumCulled = false; this.prop(arco); this.arco = arco;
    this.track({ kill: () => { arco.geometry.dispose(); mat.dispose(); } });
    this.sfx('warp');
  }
  tickMortal(dt, k) {
    const p = this.p, H = p.H, t = k * MORTAL, S = this.salto, fx = this.g.fx;
    const agacha = t < 0.17 ? ease(t / 0.17) : 1 - c01((t - 0.17) / 0.09);
    const u = c01((t - 0.17) / 0.43), caida = t > 0.58 ? ease(c01((t - 0.58) / 0.08)) * (1 - 0.45 * c01((t - 0.66) / 0.08)) : 0;
    S.agacha = agacha; S.vuelo = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0; S.caida = caida; S.u = u;
    this.giro = TAU * (u < 1 ? u * u * (3 - 2 * u) : 0);
    this.tuck = u > 0 && u < 1 ? Math.pow(Math.sin(Math.PI * c01((u - 0.08) / 0.84)), 0.8) : 0;
    this.pose.dy = u > 0 && u < 1 ? H * 0.72 * Math.sin(Math.PI * u) : -H * 0.085 * Math.max(agacha, caida);
    this.pose.rx = 0;
    // arco en el plano del giro, alrededor del centro del cuerpo
    const a = this.arco;
    a.position.set(p.pos.x, p.pos.y + H * 0.52 + H * 0.4 * Math.sin(Math.PI * u), p.pos.z);
    a.rotation.set(0, p.facing - Math.PI / 2, Math.PI / 2, 'YXZ'); a.scale.setScalar(H * 0.72);
    a.material.uniforms.uF.value = 0.97 * u; a.material.uniforms.uA.value = c01(u * 4);
    if (S.vuelo > 0.05) for (const n of ['hand_L', 'hand_R', 'foot_L', 'foot_R', 'head']) {
      const b = p.model.bones[n]; if (!b) continue;
      const q = b.getWorldPosition(new THREE.Vector3());
      fx.spark.emit(q.x, q.y, q.z, rnd(-0.3, 0.3), rnd(-0.2, 0.4), rnd(-0.3, 0.3), rnd(0.2, 0.4), 0.12, 0.02, n === 'head' ? FRIO : VIOLETA, ETER, 0.95, 0, 0, 1);
    }
    if (!this.aterrizo && t >= 0.6) { // ATERRIZAJE: onda gravitatoria breve
      this.aterrizo = true; this.shake(0.2); this.sfx('boom');
      for (const [r, col, d] of [[2.6, VIOLETA, 0.4], [1.8, ETER, 0.32], [3.4, FRIO, 0.5]]) this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: r, dur: d, color: col, opacity: 0.7 });
      for (let i = 0; i < 26; i++) { const an = rnd(0, TAU); fx.spark.emit(p.pos.x + Math.cos(an) * 0.4, p.pos.y + 0.08, p.pos.z + Math.sin(an) * 0.4, Math.cos(an) * rnd(2, 4.5), rnd(0.4, 1.8), Math.sin(an) * rnd(2, 4.5), rnd(0.3, 0.6), 0.1, 0.02, i % 6 ? VIOLETA : ORO, ETER, 1, 0, 5, 1); }
      fx.dustPuff(p.pos.x, p.pos.y + 0.05, p.pos.z, 1.3);
    }
  }

  /* ---------- DISTORSIÓN ---------- */
  abreAnillos() {
    this.salto = null; this.giro = 0; this.tuck = 0; this.ta = 0;
    this.cur = { c: 0.55 }; // sale de la flexión del aterrizaje sin salto de postura
    this.de = { pos: this.arco.position.clone(), q: this.arco.quaternion.clone(), s: this.arco.scale.x };
    this.anillos = [[2.3, 0.025, VIOLETA, 1.25, 0.2], [1.75, 0.02, ETER, 0.35, -0.9], [1.3, 0.016, ORO, -0.8, 0.6]].map(([r, w, col, rx, rz]) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, w, 6, 96), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      m.position.copy(this.c); m.rotation.set(rx, 0, rz); m.userData = { r, rx, rz }; this.prop(m);
      this.track({ kill: () => { m.geometry.dispose(); m.material.dispose(); } });
      return m;
    });
  }
  // el arco de la mortal viaja hasta la anomalía, se cierra y queda como su primer anillo; los demás giran en otros planos
  giraAnillos(dt, escala, brillo) {
    this.ta += dt;
    const e = ease(c01(this.ta / 0.45)), a = this.arco, t = this.ta;
    const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.45 + 0.2 * Math.sin(t * 1.9), t * 1.4, 0.35));
    a.position.lerpVectors(this.de.pos, this.c, e); a.quaternion.copy(this.de.q).slerp(q1, e);
    a.scale.setScalar(Math.max(0.01, lerp(this.de.s, 2.9 * escala, e)));
    a.material.uniforms.uF.value = lerp(0.97, 1, e); a.material.uniforms.uA.value = brillo;
    this.anillos.forEach((m, i) => {
      m.rotation.set(m.userData.rx + Math.sin(t * (1 + i * 0.4)) * 0.3, t * (i % 2 ? -1.8 : 1.3), m.userData.rz);
      m.scale.setScalar(Math.max(0.01, m.userData.r * escala * ease(c01((t - 0.12 * i) / 0.4))));
      m.material.opacity = 0.85 * brillo * c01(t / 0.3);
    });
    // materia absorbida hacia el núcleo
    for (let i = 0; i < 2; i++) {
      const d = V(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(2, 4) * Math.max(0.3, escala)), s = this.c.clone().add(d);
      this.g.fx.spark.emit(s.x, s.y, s.z, -d.x * 2.2, -d.y * 2.2, -d.z * 2.2, 0.42, rnd(0.05, 0.14), 0.01, i ? ETER : VIOLETA, 0x14083a, 0.95, 0, 0, 0);
    }
  }
  tickReach(dt, k) { super.tickReach(dt, k); this.giraAnillos(dt, ease(k) * 0.9, 1); }
  tickControl(dt) {
    this.giraAnillos(dt, 1 + 0.05 * Math.sin(this.t * 5), 1);
    for (const r of this.rocks) if (Math.random() < 0.3) { const q = r.m.position; this.g.fx.spark.emit(q.x, q.y, q.z, 0, 0.1, 0, rnd(0.3, 0.5), 0.09, 0.01, ETER, VIOLETA, 0.85, 0, 0, 1); }
    this.filo = (this.filo || 0) - dt;
    if (this.filo <= 0) { this.filo = 0.09; for (const t of this.held.keys()) if (!t.dead) this.vfx.bolt(this.c, V(t.pos.x, t.pos.y + (t.liftY || 0) + 0.7, t.pos.z), { color: VIOLETA, life: 0.12, jag: 0.06, segs: 10 }); }
  }
  // CIERRE: rocas en curva, anillos contrayéndose y un instante de suspensión antes del estallido (solo dibujo)
  tickCierre(dt, k) {
    const c = this.c;
    if (k < 0.72) {
      const e = ease(k / 0.72);
      this.rocks.forEach((r, i) => { const q = r.m.position, dx = q.x - c.x, dz = q.z - c.z, s = Math.sin(Math.PI * e) * (i % 2 ? 0.55 : -0.55); q.x += -dz * s * 0.6; q.z += dx * s * 0.6; });
      this.giraAnillos(dt, lerp(1, 0.28, e), 1);
    } else {
      if (!this.quieto) { this.quieto = this.rocks.map((r) => [r.m.position.clone(), r.m.quaternion.clone()]); this.vfx.orb(c.clone(), { r: 0.42, color: 0xc9a8ff, life: 0.12, opacity: 0.85, grow: 0.4 }); }
      this.rocks.forEach((r, i) => { r.m.position.copy(this.quieto[i][0]); r.m.quaternion.copy(this.quieto[i][1]); });
      this.light.intensity = 9;
    }
  }
  // ONDA en varios planos, con oro y estelas en las rocas despedidas
  ondaAAA() {
    const c = this.c.clone(), R = this.def.radius + 1.5, g = this.g;
    this.arco.visible = false; for (const m of this.anillos) m.visible = false;
    [[0, 0, VIOLETA, 1], [Math.PI / 2, 0, ETER, 0.85], [1.0, 0.8, ORO, 0.7], [1.1, -0.9, FRIO, 0.95]].forEach(([rx, rz, col, f], i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.022, 6, 96), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, toneMapped: false }));
      m.position.copy(c); m.rotation.set(rx, 0, rz); m.userData.temp = true; m.frustumCulled = false;
      this.vfx.add(m, 0.55 + i * 0.08, (it) => { const u = c01(it.t / it.life); m.scale.setScalar(0.2 + R * f * (1 - Math.pow(1 - u, 3))); m.material.opacity = 0.9 * (1 - u); });
    });
    for (let i = 0; i < 50; i++) { const d = V(rnd(-1, 1), rnd(-0.3, 1), rnd(-1, 1)).normalize(); g.fx.spark.emit(c.x, c.y, c.z, d.x * rnd(4, 11), d.y * rnd(3, 8), d.z * rnd(4, 11), rnd(0.4, 0.9), rnd(0.08, 0.18), 0.02, i % 4 ? VIOLETA : ORO, ETER, 1, 0, 3, 1); }
  }
  tickWave(dt, k) {
    super.tickWave(dt, k);
    for (const f of this.flying) if (k < 0.7) { const q = f.r.m.position; this.g.fx.spark.emit(q.x, q.y, q.z, 0, 0, 0, 0.28, 0.12, 0.01, FRIO, VIOLETA, 0.9, 0, 0, 1); }
  }
};
