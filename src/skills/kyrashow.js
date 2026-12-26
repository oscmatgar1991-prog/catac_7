/* ======================================================================
   KYRA — presentación AAA de Hacha, Escudo de Primavera, Solsticio de Verano y Las 4 Estaciones.
   Cada clase HEREDA la del juego: la mecánica (daño, radios, tiempos, recargas, controles) es la original;
   aquí solo se añaden poses (kyrapose.js) y efectos (kyrafx.js).
   ====================================================================== */
import * as THREE from 'three';
import { rnd, TAU } from './attack.js';
import { V, ease, lerp, clamp, boneWorld } from './base.js';
import { poser } from './kyrapose.js';
import { aurora } from './kyraaurora.js';
import { guardiana } from './kyraguardia.js';
import { HIELO, TURQUESA, VIOLETA, FRIO, movil, vivo, chispa, lluvia, rayo, onda, medialuna, cristales, grietasHielo, escarcha, anilloHielo, liana, flor, viento, coronaFuego } from './kyrafx.js';

const inOut = (k) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
const clamp01 = (x) => clamp(x, 0, 1);
const hueso = (skill, n) => boneWorld(skill, n);

/* envuelve enter/tick/exit de una etapa sin alterar su duración */
function con(stage, { enter, tick, exit } = {}) {
  const e0 = stage.enter, t0 = stage.tick, x0 = stage.exit;
  return {
    ...stage,
    enter() { if (e0) e0.call(this); if (enter) enter.call(this); },
    tick(dt, k) { if (t0) t0.call(this, dt, k); if (tick) tick.call(this, dt, k); },
    exit() { if (x0) x0.call(this); if (exit) exit.call(this); },
  };
}
const piernas = (skill) => { if (skill.kp) skill.pose.dy = (skill.pose.dy || 0) + skill.kp.baja; };

/* ---------------------------------------------------------------------- */
/*  HACHA DE HIELO                                                         */
/* ---------------------------------------------------------------------- */
// estela ancha que sigue el filo (historial de [medio, punta])
function estelaFilo(scene) {
  const N = 16, hist = [];
  const pos = new Float32Array((N - 1) * 6 * 3), col = new Float32Array((N - 1) * 6 * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 7; scene.add(mesh);
  const A = new THREE.Color(FRIO), B = new THREE.Color(HIELO), C = new THREE.Color(VIOLETA);
  return {
    update(a, b, on) {
      if (on && a && b) hist.unshift([a.clone(), b.clone()]); else hist.pop();
      if (hist.length > N) hist.pop();
      let j = 0;
      for (let i = 0; i < N - 1; i++) {
        const p = hist[i], q = hist[i + 1];
        const v = p && q ? [[p[0], i, 0], [p[1], i, 1], [q[0], i + 1, 0], [q[0], i + 1, 0], [p[1], i, 1], [q[1], i + 1, 1]] : null;
        for (let n = 0; n < 6; n++, j++) {
          if (!v) { pos.set([0, 0, 0], j * 3); col.set([0, 0, 0, 0], j * 4); continue; }
          const [P, idx, borde] = v[n], u = idx / N, c = borde ? (idx < 2 ? A : B) : C;
          pos.set([P.x, P.y, P.z], j * 3); col.set([c.r, c.g, c.b, (borde ? 0.95 : 0.55) * (1 - u)], j * 4);
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
    kill() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

const hacha = (Base) => class HachaKyra extends Base {
  build() {
    const base = super.build(), self = this;
    this.kp = poser(this, { brazos: false });
    this.filo = estelaFilo(this.g.scene); this.track({ kill: () => this.filo.kill() });
    const piso = () => this.p.floorY(this.p.pos.x, this.p.pos.z, this.p.pos.y + 0.5);
    // puntos del filo: desde dos tercios del mango hasta la punta
    const hoja = () => {
      const tip = self.tipPos(), L = hueso(self, 'hand_L'), R = hueso(self, 'hand_R');
      const mano = L && R ? (L.distanceTo(tip) < R.distanceTo(tip) ? L : R) : (R || L || tip);
      return { a: new THREE.Vector3().lerpVectors(mano, tip, 0.45), tip };
    };
    const carga = (k) => { // la escarcha recorre el filo y asoman cristalitos
      const { a, tip } = hoja(), fx = self.g.fx;
      for (let i = 0; i < 3; i++) {
        const q = new THREE.Vector3().lerpVectors(a, tip, Math.random() * k);
        chispa(fx, q, V(rnd(-0.3, 0.3), rnd(-0.2, 0.5), rnd(-0.3, 0.3)), FRIO, i ? HIELO : TURQUESA, rnd(0.18, 0.34), 0.11, 0.5);
      }
      if (Math.random() < 0.3 * k) fx.iceShard(tip.x, tip.y, tip.z, 0.35);
    };
    const golpeando = (on) => { const { a, tip } = hoja(); self.filo.update(a, tip, on); };
    return base.map((s) => {
      if (s.name === 'alzar') return con(s, { enter: () => self.kp.ir('alzar', 16), tick: (dt, k) => { carga(k); golpeando(false); piernas(self); } });
      if (s.name === 'hachazo') return con(s, { enter: () => self.kp.ir('hachazo', 26), tick: () => { golpeando(true); piernas(self); } });
      if (s.name === 'cargar') return con(s, { enter: () => self.kp.ir(self.step === 1 ? 'lado' : 'cargaGiro', 16), tick: (dt, k) => { carga(k); golpeando(false); piernas(self); } });
      if (s.name === 'barrido') return con(s, {
        enter: () => {
          self.kp.ir('barrido', 22);
          const p = self.p, f = p.facing;
          // ráfaga de nieve y fragmentos que siguen la media luna
          for (let i = 0; i < (movil() ? 26 : 46); i++) {
            const u = i / 46, a = f - 1.3 + 2.6 * u, r = self.def.range * rnd(0.6, 1);
            chispa(self.g.fx, V(p.pos.x + Math.sin(a) * r, p.pos.y + p.H * 0.5 + rnd(-0.25, 0.3), p.pos.z + Math.cos(a) * r), V(Math.cos(a) * 3, rnd(0, 1.2), -Math.sin(a) * 3), FRIO, i % 3 ? HIELO : VIOLETA, rnd(0.3, 0.6), 0.13, 2);
          }
          onda(self.vfx, p.pos.x, piso() + 0.08, p.pos.z, { r0: 0.6, r1: self.def.range, dur: 0.35, color: TURQUESA, ancho: 0.14, opacity: 0.7 });
        },
        tick: () => { golpeando(true); piernas(self); },
      });
      if (s.name === 'torbellino') return con(s, {
        enter: () => {
          self.kp.ir('giro', 14); self.vuelta = 0;
          const p = self.p, centro = () => V(p.pos.x, p.pos.y + p.H * 0.45, p.pos.z);
          anilloHielo(self.vfx, centro, { r: self.def.range, life: s.dur + 0.14, expande: 0.25 });
        },
        tick: (dt, k) => {
          self.pose.spin = lerp(-0.4, TAU, inOut(k)); // acelera y frena: fuerza centrífuga
          golpeando(true); piernas(self);
          const p = self.p;
          if (self.vuelta < 3 && k > self.vuelta * 0.3) { // arcos de escarcha entrelazados
            medialuna(self.vfx, p.pos, p.facing + self.vuelta * 2.2, { y: p.H * (0.3 + 0.18 * self.vuelta), r: self.def.range * (1 - 0.1 * self.vuelta), arco: 220, color: self.vuelta % 2 ? VIOLETA : HIELO, color2: self.vuelta % 2 ? TURQUESA : VIOLETA, life: 0.3 });
            self.vuelta++;
          }
          lluvia(self.g.fx, p.pos, 4, { r: self.def.range, h: p.H, sube: 1, vel: 2, s: 0.1 });
        },
        exit: () => {
          self.poseCur.spin = 0; self.pose.spin = 0; // la vuelta está completa: no se desenrolla hacia atrás
          const p = self.p, R = self.def.range, y = piso();
          onda(self.vfx, p.pos.x, y + 0.1, p.pos.z, { r0: 0.4, r1: R * 1.6, dur: 0.6, color: HIELO, ancho: 0.3 });
          onda(self.vfx, p.pos.x, y + 0.12, p.pos.z, { r0: 0.2, r1: R * 1.2, dur: 0.48, color: VIOLETA, ancho: 0.2 });
          grietasHielo(self.vfx, p.pos, { n: 10, largo: R * 1.25, life: 1.3, w: 0.12, suelo: (x, z) => p.floorY(x, z, p.pos.y + 1) });
          cristales(self.vfx, p.pos, { n: 30, r0: R * 0.55, r1: R * 1.15, h: 1.3, life: 1.1, suelo: (x, z) => p.floorY(x, z, p.pos.y + 1) });
          lluvia(self.g.fx, V(p.pos.x, p.pos.y + 0.4, p.pos.z), 70, { r: R, h: 1.2, sube: 3.5, vel: 5, s: 0.15, life: 0.9, grav: 7 });
          for (const t of self.hitSet || []) if (!t.dead && !t.prop) escarcha(self.vfx, self.g.fx, t, self.def.slowT * 1.5);
        },
      });
      if (s.name === 'recuperacion') return con(s, {
        enter: () => { if (self.step === 2) self.kp.ir('frenada', 24); else self.kp.soltar(10); },
        tick: (dt, k) => {
          if (self.step === 2 && k > 0.55) self.kp.soltar(10);
          golpeando(false); piernas(self);
          if (k < 0.4 && Math.random() < 0.6) { const t = self.tipPos(); chispa(self.g.fx, t, V(rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1)), FRIO, HIELO, 0.4, 0.08, 4); }
        },
        exit: () => self.kp.fin(),
      });
      return s;
    });
  }
  // los dos arcos del juego pasan a ser medias lunas en volumen
  crescent(y, o = {}) {
    const p = this.p;
    return medialuna(this.vfx, p.pos, p.facing, { y: y - p.pos.y, r: o.r || 2.6, arco: o.arc || 120, vertical: !!o.vertical, color: o.color === 0xc06aff ? VIOLETA : HIELO, color2: o.color === 0xc06aff ? TURQUESA : VIOLETA, life: (o.life || 0.25) * 1.4 });
  }
  chop() {
    super.chop();
    const d = this.def, p = this.p, f = this.fwd, c = V(p.pos.x + f.x * d.range * 0.6, p.pos.y, p.pos.z + f.z * d.range * 0.6), suelo = (x, z) => p.floorY(x, z, p.pos.y + 1);
    grietasHielo(this.vfx, c, { n: 7, largo: 1.9, life: 1.3, suelo });
    cristales(this.vfx, c, { n: 13, r0: 0.15, r1: 1.1, h: 1.1, life: 1, suelo });
    onda(this.vfx, c.x, suelo(c.x, c.z) + 0.1, c.z, { r0: 0.3, r1: 2.4, dur: 0.45, color: HIELO, ancho: 0.24 });
    lluvia(this.g.fx, V(c.x, c.y + 0.3, c.z), 30, { r: 0.5, h: 0.4, sube: 3, vel: 3.5, s: 0.12, grav: 8 });
  }
  hitArc(range, arcDeg, dmg, force, extra) {
    return super.hitArc(range, arcDeg, dmg, force, (t) => { if (extra) extra(t); if (!t.dead && !t.prop) escarcha(this.vfx, this.g.fx, t, this.def.slowT); });
  }
};

/* ---------------------------------------------------------------------- */
/*  ESCUDO DE PRIMAVERA                                                    */
/* ---------------------------------------------------------------------- */
const primavera = (Base) => class PrimaveraKyra extends Base {
  build() {
    const base = super.build();
    if (this.key !== 'spring') return base;
    const self = this;
    this.kp = poser(this, { colas: false }); // la cola rosa ya la levanta la capa del poder
    const d = this.def;
    return base.map((s) => {
      if (s.name === 'preparacion') return con(s, {
        enter: () => { self.kp.ir('invocar', 18); self.florCola(d.prep + s.dur + self.s.duration * 0.55); },
        tick: (dt, k) => {
          const tip = hueso(self, 'tail_pink_end'), raiz = hueso(self, 'tail_pink_1');
          if (tip && raiz) { const q = new THREE.Vector3().lerpVectors(raiz, tip, k); chispa(self.g.fx, q, V(rnd(-0.4, 0.4), rnd(0, 0.8), rnd(-0.4, 0.4)), 0xfff0f8, k < 0.7 ? 0xff3d9e : 0x40d060, 0.45, 0.14); }
          if (Math.random() < 0.25) { const p = self.p; onda(self.vfx, p.pos.x, p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.07, p.pos.z, { r0: 0.2, r1: 2.4, dur: 0.35, color: 0x3fc850, ancho: 0.1, opacity: 0.7 }); }
          piernas(self);
        },
      });
      if (s.name === 'ejecucion') return con(s, {
        enter: () => { self.kp.ir('florecer', 16); self.jardin(); },
        tick: (dt, k) => { const t = k * self.s.duration; if (t > 0.3) self.kp.soltar(10); if (t > 0.65) self.kp.fin(); // desde aquí manda la postura de guardiana
        self.animaJardin(dt, k); piernas(self); },
      });
      return con(s, { enter: () => self.kp.soltar(10), exit: () => { self.kp.fin(); if (self.g.onShieldBlock === self.alGolpe) self.g.onShieldBlock = null; } });
    });
  }
  // flor luminosa en la punta de la cola: se abre justo antes de que broten las raíces
  florCola(dur) {
    const f = flor(0.24);
    vivo(this.vfx, f, dur, (k, t) => {
      const tip = hueso(this, 'tail_pink_end'); if (tip) f.position.copy(tip).y += 0.06;
      f.rotation.y = t * 1.4;
      f.userData.abre(t / this.def.prep, 1 - clamp01((k - 0.85) / 0.15));
      if (Math.random() < 0.3 && tip) chispa(this.g.fx, tip, V(rnd(-0.5, 0.5), rnd(0.2, 0.8), rnd(-0.5, 0.5)), 0xfff0f8, 0xff3d9e, 0.5, 0.09);
    });
  }
  jardin() {
    const R = this.s.radius, w = this.ward;
    guardiana(this);
    // la vegetación del juego brota por etapas: primero raíces, luego ramas y por último las flores
    for (const q of w.plants) q.delay += q.kind === 'flower' ? 0.55 : q.kind === 'tree' ? 0.25 : 0.2;
    const g = new THREE.Group(); w.group.add(g);
    const local = (x, z, h = 0) => { const o = w.group.position; return V(x, this.p.floorY(o.x + x, o.z + z, o.y + 1.5) - o.y + h, z); };
    const J = { raices: [], arcos: [], flores: [], g };
    const nR = movil() ? 8 : 12;
    for (let i = 0; i < nR; i++) { // raíces: del centro al perímetro, y por el borde
      const a = (i / nR) * TAU, pts = [0.25, 0.5, 0.75, 1].map((u) => local(Math.cos(a + (u - 0.5) * 0.35) * R * u, Math.sin(a + (u - 0.5) * 0.35) * R * u, 0.04 + 0.05 * Math.sin(u * 7 + i)));
      const m = liana(pts, 0.055, 0x8a5a2e, 0x2a1400); g.add(m); J.raices.push(m);
      const b = (k) => a + (TAU / nR) * k;
      const aro = liana([0, 0.5, 1].map((k) => local(Math.cos(b(k)) * R * (1 + 0.04 * Math.sin(k * 9 + i)), Math.sin(b(k)) * R, 0.09)), 0.05, 0x6a8a30, 0x10300a);
      g.add(aro); J.raices.push(aro);
    }
    const nA = 7;
    for (let i = 0; i < nA; i++) { // ramas en arco entre los árboles, con flores que se abren
      const a0 = (i / nA) * TAU + 0.2, a1 = ((i + 1) / nA) * TAU + 0.2, alto = i % 2 ? 1.15 : 0.8;
      const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => { const a = lerp(a0, a1, u); return local(Math.cos(a) * R, Math.sin(a) * R, 0.15 + Math.sin(Math.PI * u) * alto); });
      for (const [col, em, grosor, des] of [[0x2f8a2a, 0x0c3a0c, 0.09, 0], [0x66c04a, 0x1a5010, 0.045, 0.16]]) {
        const m = liana(pts.map((q, j) => q.clone().add(V(0, Math.sin(j * 2.4 + des * 20) * des, 0))), grosor, col, em); g.add(m); J.arcos.push(m);
      }
      for (const j of [1, 2, 3]) {
        const f = flor(j === 2 ? 0.46 : 0.32, j % 2 ? 0xff2a90 : 0xff5ab4);
        f.position.copy(pts[j]); const a = lerp(a0, a1, j / 4); f.lookAt(f.position.x * 2, f.position.y + 0.5, f.position.z * 2); f.rotateX(Math.PI / 2); void a;
        g.add(f); J.flores.push({ f, d: 0.75 + i * 0.05 + j * 0.06 });
      }
    }
    // pétalos que giran con el remolino a distintas alturas
    const nP = movil() ? 36 : 70, forma = new THREE.Shape();
    forma.moveTo(0, -0.5); forma.quadraticCurveTo(0.45, 0, 0, 0.5); forma.quadraticCurveTo(-0.45, 0, 0, -0.5);
    const pm = new THREE.InstancedMesh(new THREE.ShapeGeometry(forma, 6), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, toneMapped: false }), nP);
    const C = new THREE.Color();
    J.pet = Array.from({ length: nP }, (_, i) => { pm.setColorAt(i, C.setHex([0xff4fa8, 0xff9ad0, 0xfff0d0, 0x5ad060][i % 4])); return { a: rnd(0, TAU), r: rnd(0.35, 1) * R, y: rnd(0.1, 2.5), v: rnd(1.4, 3.4), s: rnd(0.1, 0.19) }; });
    pm.frustumCulled = false; g.add(pm); J.pm = pm;
    // aros del domo rosa: borde definido en la base y pulsos que suben por su superficie
    J.aros = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(1, i ? 0.007 : 0.017, 8, 90), new THREE.MeshBasicMaterial({ color: i ? 0xff8ad0 : 0xff3d9e, transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.x = Math.PI / 2; g.add(m); return m;
    });
    // capa de borde rosa sobre el domo del juego (mismo domo, con el contorno más definido)
    const borde = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uA; uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.6); float onda = pow(0.5 + 0.5 * sin(vP.y * 16.0 - uT * 4.0), 8.0); gl_FragColor = vec4(1.0, 0.22, 0.6, clamp(f * 0.85 + onda * 0.12, 0.0, 1.0) * uA); }',
    }));
    borde.renderOrder = 7; g.add(borde); J.borde = borde;
    this.J = J; this.presos = new Map(); this.jt = 0;
    this.track({ kill: () => { w.group.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); for (const q of this.presos.values()) q.quitar(); this.presos.clear(); } });
    // golpe contra el domo: onda rosa en el punto de contacto
    this.alGolpe = (from) => {
      const c = w.group.position, p = from && (from.pos || from), a = p && p.x !== undefined ? Math.atan2(p.x - c.x, p.z - c.z) : rnd(0, TAU);
      this.impactoDomo(V(c.x + Math.sin(a) * R, c.y + 1.1, c.z + Math.cos(a) * R));
    };
    if (!this.g.onShieldBlock) this.g.onShieldBlock = this.alGolpe;
  }
  impactoDomo(q) {
    const c = this.ward.group.position;
    for (const [r, col, d] of [[1.1, 0xff3d9e, 0.4], [0.7, 0xffc0e4, 0.3], [1.6, 0xff8ad0, 0.55]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.position.copy(q); m.lookAt(q.x * 2 - c.x, q.y, q.z * 2 - c.z);
      vivo(this.vfx, m, d, (k) => { m.scale.setScalar(0.1 + r * ease(k)); m.material.opacity = 0.95 * (1 - k); });
    }
    for (let i = 0; i < 12; i++) chispa(this.g.fx, q, V(rnd(-2.5, 2.5), rnd(-1, 2.5), rnd(-2.5, 2.5)), 0xffe0f0, 0xff3d9e, 0.55, 0.14, 4);
  }
  tickSpring(dt, k) {
    // proyectiles a punto de ser desviados: se marca el contacto en el domo
    const at = this.at, R = this.s.radius;
    const cerca = (this.combat.projectiles || []).filter((q) => !q.dead && q.light && q.owner === 'boss' && Math.hypot(q.pos.x - at.x, q.pos.z - at.z) < R);
    super.tickSpring(dt, k);
    if (this.J) for (const q of cerca) if (q.owner === 'hero') this.impactoDomo(q.pos.clone());
  }
  animaJardin(dt, k) {
    const J = this.J; if (!J) return;
    this.jt += dt;
    const t = this.jt, R = this.s.radius, o = this.tmpO || (this.tmpO = new THREE.Object3D());
    const salida = (desde) => 1 - clamp01((k - desde) / (1 - desde)); // se recoge por partes: ramas, flores y al final raíces
    for (const m of J.raices) { m.userData.crece(ease(clamp01(t / 0.45))); m.material.opacity = salida(0.9); }
    for (const m of J.arcos) m.userData.crece(ease(clamp01((t - 0.35) / 0.55)) * Math.min(1, salida(0.78) * 1.4));
    for (const q of J.flores) { q.f.visible = t > q.d - 0.1; q.f.userData.abre((t - q.d) / 0.45 * salida(0.82), Math.min(1, salida(0.86) * 1.5)); }
    J.pet.forEach((q, i) => {
      const a = q.a + t * q.v;
      o.position.set(Math.cos(a) * q.r, q.y * ease(clamp01(t / 0.7)) + Math.sin(a * 2 + i) * 0.18 - (1 - salida(0.86)) * q.y * 0.7, Math.sin(a) * q.r);
      o.rotation.set(a * 1.7, a, t * q.v + i); o.scale.setScalar(Math.max(0.001, q.s * ease(clamp01((t - 0.15) / 0.3)) * Math.min(1, salida(0.92) * 2))); o.updateMatrix();
      J.pm.setMatrixAt(i, o.matrix);
    });
    J.pm.instanceMatrix.needsUpdate = true;
    const dom = R * 1.05 * this.ward.dome.scale.x, op = ease(clamp01((t - 0.3) / 0.4)) * salida(0.85);
    J.borde.scale.setScalar(dom * 1.004); J.borde.material.uniforms.uA.value = op; J.borde.material.uniforms.uT.value = t;
    J.aros.forEach((m, i) => {
      const u = i ? (t * 0.55 + i * 0.5) % 1 : 0, ang = u * 1.35;
      m.scale.setScalar(dom * Math.cos(ang)); m.position.y = 0.1 + dom * Math.sin(ang); m.material.opacity = (i ? 0.75 * (1 - u) : 0.95) * op;
    });
    this.atar(dt);
  }
  // enredaderas que se enroscan en los enemigos atrapados y los sueltan al salir
  atar(dt) {
    const at = this.at, dentro = new Set(this.combat.inCircle(at.x, at.z, this.s.radius).filter((t) => !t.dead && !t.prop));
    for (const t of dentro) {
      if (this.presos.has(t)) continue;
      const R = t.heavy ? (t.S ? t.S.height * 0.26 : 0.9) : 0.4, alto = t.heavy ? (t.S ? t.S.height * 0.55 : 1.6) : 1;
      const g = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const pts = Array.from({ length: 10 }, (_, i) => { const u = i / 9, a = j * 2.1 + u * 5.2; return V(Math.cos(a) * R * (1.25 - 0.4 * u), u * alto, Math.sin(a) * R * (1.25 - 0.4 * u)); });
        g.add(liana(pts, t.heavy ? 0.055 : 0.045, j ? 0x3f9a38 : 0x7a5a2a, j ? 0x0c3a0c : 0x241400));
      }
      for (let j = 0; j < 3; j++) { const f = flor(t.heavy ? 0.24 : 0.14); const a = j * 2.1 + 2.6; f.position.set(Math.cos(a) * R, alto * (0.35 + 0.25 * j), Math.sin(a) * R); g.add(f); }
      this.vfx.group.add(g);
      this.presos.set(t, { g, u: 0, quitar: () => { this.vfx.group.remove(g); g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); } });
    }
    for (const [t, q] of this.presos) {
      q.u = clamp01(q.u + (dentro.has(t) ? dt / 0.35 : -dt / 0.25));
      if (q.u <= 0 && !dentro.has(t)) { q.quitar(); this.presos.delete(t); continue; }
      q.g.position.copy(t.pos); q.g.position.y = this.p.floorY(t.pos.x, t.pos.z, t.pos.y + 0.5); // las raíces salen del suelo
      q.g.scale.setScalar(1 + 0.05 * Math.sin(this.jt * 9)); // pulso de energía vegetal
      for (const c of q.g.children) if (c.userData.crece) c.userData.crece(ease(q.u)); else c.userData.abre(q.u * 1.4 - 0.4);
      if (Math.random() < dt * 6) chispa(this.g.fx, V(t.pos.x + rnd(-0.4, 0.4), t.pos.y + rnd(0.2, 1), t.pos.z + rnd(-0.4, 0.4)), V(0, rnd(0.6, 1.4), 0), 0xd8ffd0, Math.random() < 0.5 ? 0x2fc050 : 0xff4fa8, 0.6, 0.12);
    }
  }
};

/* ---------------------------------------------------------------------- */
/*  SOLSTICIO DE VERANO                                                    */
/* ---------------------------------------------------------------------- */
const ORO = 0xffb300, FUEGO = 0xff5a00, ROJO = 0xd81e00;
const PUNTAS = ['tail_pink_end', 'tail_blue_end', 'tail_orange_end', 'tail_red_end'];
const solsticio = (Base) => class SolsticioKyra extends Base {
  // los rayos rectos blancos del sol pasan a ser rayos naranjas, y la luz de ambiente blanquea menos
  get v2() {
    if (!this.v2k) {
      const real = this.g.vfx2, P = Object.create(real);
      P.beam = (a, b, o = {}) => rayo(this.vfx, a, b, { color: Math.random() < 0.5 ? FUEGO : ORO, w: (o.r || 0.2) * 0.45, life: o.life || 0.3, jag: 0.12, segs: 5 });
      P.ambience = (o) => real.ambience({ ...o, alpha: (o.alpha || 0.2) * 0.5, exposure: o.exposure ? 1 + (o.exposure - 1) * 0.25 : o.exposure });
      this.v2k = P;
    }
    return this.v2k;
  }
  enterBurst() { super.enterBurst(); if (this.sunFx) this.sunFx.flash = 0.15; }
  tickBurst(dt, k) {
    super.tickBurst(dt, k);
    if (this.ball && this.ball.mesh.visible) this.ball.mesh.scale.setScalar(this.ballS * 1.5 * (1 + 0.5 * Math.min(1, this.popT / 0.3)));
  }
  build() {
    const base = super.build(), self = this;
    this.kp = poser(this);
    // las cuatro colas responden al sol: se apaga la capa que calmaba a las otras tres
    const libres = () => { if (self.p.model) self.p.model.tailFx = null; };
    const presion = (k) => ({ up: 0.3 + 0.5 * k, open: 0.15 + 0.4 * k, arc: 0.5 * k, vib: 0.3 + 1.4 * k });
    // corrientes de energía desde las puntas de las colas hasta el sol
    const corrientes = (k) => {
      const sol = self.ball && self.ball.mesh.position; if (!sol) return;
      for (const n of PUNTAS) {
        const q = hueso(self, n); if (!q || Math.random() > 0.35 + 0.5 * k) continue;
        chispa(self.g.fx, q, sol.clone().sub(q).multiplyScalar(1 / 0.32), 0xfff2a0, Math.random() < 0.5 ? ORO : FUEGO, 0.32, 0.13, 0, 0);
        if (Math.random() < 0.05 * k) rayo(self.vfx, q, sol, { color: Math.random() < 0.5 ? ORO : FUEGO, w: 0.035, life: 0.09, jag: 0.22, segs: 7 });
      }
    };
    const protege = () => { if (Math.random() < 0.08) { const p = self.p; onda(self.vfx, p.pos.x, p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.08, p.pos.z, { r0: 1.5, r1: 0.7, dur: 0.45, color: ORO, ancho: 0.1, opacity: 0.6 }); } };
    return base.map((s) => {
      if (s.name === 'aura-solar') return con(s, {
        enter: () => self.kp.ir('canalizar', 5, presion(0)),
        tick: (dt, k) => { libres(); self.kp.ir('canalizar', 7, presion(k)); corrientes(k); protege(); piernas(self); },
      });
      if (s.name === 'contener') return con(s, {
        enter: () => self.kp.ir('apuntar', 9, presion(1)),
        tick: (dt) => {
          libres(); corrientes(1); protege(); piernas(self);
          const sol = self.ball.mesh.position, f = self.fwd;
          for (let i = 0; i < 2; i++) chispa(self.g.fx, V(sol.x + rnd(-0.4, 0.4), sol.y + rnd(-0.4, 0.4), sol.z + rnd(-0.4, 0.4)), V(f.x * rnd(3, 6), rnd(-0.4, 0.8), f.z * rnd(3, 6)), 0xfff2a0, i ? FUEGO : ORO, 0.4, 0.14);
          if (Math.random() < dt * 4) coronaFuego(self.vfx, V(sol.x, sol.y - 0.2, sol.z), { r: 1.1, life: 0.4, n: 12 });
        },
      });
      if (s.name === 'lanzamiento') return con(s, {
        enter: () => self.kp.ir('lanzar', 26),
        tick: () => {
          libres(); piernas(self);
          const sol = self.ball.mesh.position;
          for (let i = 0; i < (movil() ? 8 : 14); i++) chispa(self.g.fx, V(sol.x + rnd(-0.45, 0.45), sol.y + rnd(-0.45, 0.45), sol.z + rnd(-0.45, 0.45)), V(rnd(-1, 1), rnd(-0.4, 1.6), rnd(-1, 1)), i % 4 ? 0xfff2a0 : ORO, [FUEGO, ORO, ROJO][i % 3], rnd(0.3, 0.6), 0.34);
          if (Math.random() < 0.5) self.g.fx.flame(sol.x, sol.y, sol.z, 1.1, 0.2);
        },
      });
      if (s.name === 'expansion') return con(s, {
        enter: () => {
          self.kp.ir('liberar', 18);
          const at = self.at, R = self.def.radius, suelo = (x, z) => self.p.floorY(x, z, at.y + 1.5), y = suelo(at.x, at.z);
          coronaFuego(self.vfx, at, { r: R, life: 1, n: 42, suelo });
          onda(self.vfx, at.x, y + 0.12, at.z, { r0: 0.5, r1: R, dur: 0.6, color: FUEGO, ancho: 0.3 });
          onda(self.vfx, at.x, y + 0.14, at.z, { r0: 0.3, r1: R * 0.75, dur: 0.5, color: ORO, ancho: 0.45 });
          for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + rnd(-0.2, 0.2); rayo(self.vfx, V(at.x, y + 0.5, at.z), V(at.x + Math.sin(a) * R * 0.85, y + 0.1, at.z + Math.cos(a) * R * 0.85), { color: i % 2 ? ORO : FUEGO, w: 0.13, life: 0.55, jag: 0.6, segs: 8 }); }
          for (let i = 0; i < (movil() ? 40 : 70); i++) { const a = rnd(0, TAU), v = rnd(4, 13); chispa(self.g.fx, V(at.x, y + 0.8, at.z), V(Math.cos(a) * v, rnd(2, 8), Math.sin(a) * v), 0xfff2a0, i % 3 ? FUEGO : ROJO, rnd(0.5, 1), 0.22, 9); }
        },
        tick: () => { libres(); piernas(self); },
      });
      if (s.name === 'recuperacion') return con(s, {
        enter: () => self.kp.soltar(8),
        tick: () => { piernas(self); if (Math.random() < 0.6) { const p = self.p; chispa(self.g.fx, V(p.pos.x + rnd(-1, 1), p.pos.y + rnd(0.5, p.H * 1.2), p.pos.z + rnd(-1, 1)), V(0, rnd(0.2, 0.8), 0), 0xfff2a0, ORO, 0.6, 0.1); } },
        exit: () => self.kp.fin(),
      });
      return s;
    });
  }
};

/* ---------------------------------------------------------------------- */
/*  LAS 4 ESTACIONES                                                       */
/* ---------------------------------------------------------------------- */
// cortinas de aurora en el borde de la zona
function cortinas(vfx, c, R, life, suelo) {
  const g = new THREE.Group(), N = movil() ? 14 : 24;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, geo = new THREE.PlaneGeometry((TAU * R) / N * 1.15, 4.2, 6, 8);
    const P = geo.attributes.position, col = [], C = new THREE.Color();
    for (let j = 0; j < P.count; j++) {
      const v = P.getY(j) / 4.2 + 0.5;
      C.setHex([0x00e890, 0x00c8ff, 0x8a3dff][i % 3]);
      col.push(C.r, C.g, C.b, Math.sin(Math.PI * Math.min(1, v * 1.15)) * 0.6 * (0.55 + 0.45 * Math.sin(P.getX(j) * 4 + i)));
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const x = c.x + Math.sin(a) * R, z = c.z + Math.cos(a) * R;
    m.position.set(x, suelo(x, z) + 2.1, z); m.rotation.y = a; m.userData = { x, z, a, i };
    g.add(m);
  }
  return vivo(vfx, g, life, (k, t) => {
    for (const m of g.children) {
      const u = m.userData, w = Math.sin(t * 2.2 + u.i * 0.9) * 0.3;
      m.position.x = u.x + Math.sin(u.a) * w; m.position.z = u.z + Math.cos(u.a) * w;
      m.scale.y = Math.max(0.001, ease(clamp01(t / 0.6 - u.i * 0.01)));
      m.material.opacity = 1 - clamp01((k - 0.8) / 0.2);
    }
  });
}

const estaciones = (Base) => class EstacionesKyra extends Base {
  build() {
    const self = this;
    const mas = {
      despertar: { tick: (dt, k) => { self.kp.ir(k < 0.55 ? 'concentrar' : 'aurora', 12); self.pose.dy += self.kp.baja; const p = self.p; if (Math.random() < 0.18) onda(self.vfx, p.pos.x, self.gy(p.pos.x, p.pos.z) + 0.08, p.pos.z, { r0: 0.2, r1: 2.2, dur: 0.45, color: [0xff4fa8, 0xff5a1a, 0xff9a10, 0x2aa8ff][Math.floor(Math.random() * 4)], ancho: 0.1 }); } },
      ciclo: { tick: (dt, k) => self.invocacion(dt, k) },
      danza: { tick: () => { self.kp.ir('reunir', 8, { sweep: 0.55 * Math.sin(self.t * 7), up: 0.3 }); self.pose.dy += self.kp.baja; } },
      convergencia: { tick: () => { self.kp.ir('reunir', 7, { up: 0, open: 0 }); self.pose.dy += self.kp.baja; } }, // las colas las guía el núcleo
      nucleo: { enter: () => self.orbitas(self.def.coreT + 0.1), tick: () => { self.kp.ir('reunir', 16, { crouch: 0.75, up: 0, open: 0 }); self.pose.dy += self.kp.baja; } },
      explosion: {
        enter: () => {
          self.kp.ir('estallar', 24);
          const p = self.p, c = p.pos, R = self.def.blastR, y = self.gy(c.x, c.z);
          [0xff4fa8, 0xff4a10, 0xff9a10, 0x1e9dff].forEach((col, i) => onda(self.vfx, c.x, y + 0.1 + i * 0.02, c.z, { r0: 0.3, r1: R * (1 - i * 0.16), dur: 0.6 + i * 0.1, color: col, ancho: 0.17 }));
          coronaFuego(self.vfx, c, { r: R * 0.5, life: 0.7, n: 20, suelo: (x, z) => self.gy(x, z) });
          cristales(self.vfx, c, { n: 26, r0: R * 0.55, r1: R * 0.9, h: 1.4, life: 1.2, suelo: (x, z) => self.gy(x, z) });
        },
        tick: () => { self.pose.dy += self.kp.baja; },
      },
      recuperacion: { enter: () => self.kp.soltar(6), tick: () => { self.pose.dy += self.kp.baja; }, exit: () => self.kp.fin() },
    };
    return super.build().map((s) => (mas[s.name] ? con(s, mas[s.name]) : s));
  }
  enterWake() {
    super.enterWake();
    this.kp = poser(this); // sustituye el movimiento básico de brazos por las poses de cada fase
    this.kp.ir('concentrar', 10);
    this.vista = -1;
  }
  // durante las invocaciones la cámara la mira de tres cuartos DE FRENTE: se leen las poses y las colas quedan detrás
  encuadrar(dt) {
    if (!['despertar', 'ciclo', 'danza'].includes(this.stageName)) return super.encuadrar(dt);
    const ch = this.g.chase, k = Math.min(1, dt * 6), want = this.p.facing + 0.55;
    ch.yaw += Math.atan2(Math.sin(want - ch.yaw), Math.cos(want - ch.yaw)) * k;
    ch.pitch = lerp(ch.pitch, 0.2, k);
  }
  enterCycle() {
    super.enterCycle();
    const c = this.p.pos.clone();
    cortinas(this.vfx, c, this.def.blastR, (this.def.cycleT || 3.2) + 0.5, (x, z) => this.gy(x, z));
  }
  // una pose y un efecto propio por estación
  invocacion(dt, k) {
    const s = Math.min(3, Math.floor(k * 4)), u = k * 4 - s, c = this.c0, R = this.def.blastR, fx = this.g.fx, suelo = (x, z) => this.gy(x, z);
    const extra = [null, null, { sweep: 0.9 + 0.5 * Math.sin(this.t * 9) }, null][s];
    const pose = s === 3 && u > 0.55 ? 'golpeHielo' : ['primavera', 'verano', 'otono', 'invierno'][s];
    this.kp.ir(pose, s === 3 && u > 0.55 ? 24 : 14, extra ? { crouch: 0.6, lean: 0.2, twist: 0.75, side: 0.18, hy: -0.45, stance: 0.28, lf: -0.6, lo: 0.8, lb: 0.6, rf: 1.5, ro: 0.55, open: 0.35, up: 0.25, ...extra } : null);
    this.pose.dy = (s === 1 ? 0.18 * ease(clamp01(u * 2)) : 0) + this.kp.baja;
    if (this.fuse) this.fuse.dance = 0.12; // colas más quietas: se lee la silueta de cada invocación
    if (s !== this.vista) {
      this.vista = s;
      if (s === 0) {
        grietasHielo(this.vfx, c, { n: 12, largo: R * 0.85, life: 0.85, w: 0.14, color: 0x2f9a38, suelo });
        for (let i = 0; i < (movil() ? 12 : 22); i++) {
          const a = rnd(0, TAU), r = rnd(1.4, R * 0.85), f = flor(rnd(0.3, 0.55), i % 3 ? 0xff4fa8 : 0xff8ad0), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, d = rnd(0, 0.3);
          f.position.set(x, suelo(x, z) + 0.25, z);
          vivo(this.vfx, f, 1, (q) => f.userData.abre((q - d) / 0.35, 1 - clamp01((q - 0.78) / 0.22)));
        }
      } else if (s === 1) {
        coronaFuego(this.vfx, c, { r: R * 0.8, life: 0.85, n: 30, suelo });
        onda(this.vfx, c.x, suelo(c.x, c.z) + 0.1, c.z, { r0: 0.4, r1: R, dur: 0.6, color: ORO, ancho: 0.34 });
      } else if (s === 2) {
        viento(this.vfx, V(c.x, suelo(c.x, c.z), c.z), { r: R * 0.85, life: 0.95, n: 18 });
      } else {
        cristales(this.vfx, c, { n: 34, r0: 1.6, r1: R * 0.85, h: 1.7, life: 1, suelo });
        for (const n of PUNTAS) { const q = hueso(this, n); if (!q) continue; const a = Math.atan2(q.x - c.x, q.z - c.z), x = c.x + Math.sin(a) * 4, z = c.z + Math.cos(a) * 4; rayo(this.vfx, q, V(x, suelo(x, z) + 0.1, z), { color: HIELO, w: 0.11, life: 0.45, jag: 0.45, segs: 9 }); }
      }
    }
    const tono = [[0xfff0f8, 0xff4fa8], [0xfff2a0, FUEGO], [0xffd060, 0xd8561a], [FRIO, HIELO]][s];
    for (const n of PUNTAS) { const q = hueso(this, n); if (q && Math.random() < 0.7) chispa(fx, q, V(rnd(-1, 1), rnd(-0.3, 1.2), rnd(-1, 1)), tono[0], tono[1], 0.45, 0.16); }
  }
  // anillos de las cuatro estaciones orbitando el núcleo
  orbitas(life) {
    const g = new THREE.Group();
    [0xff4fa8, 0xff3a10, 0xff9a10, 0x2aa8ff].forEach((col, i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.42 + i * 0.08, 0.02, 8, 48, TAU * 0.75), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.set(i * 0.8, i * 1.4, i); g.add(m);
    });
    vivo(this.vfx, g, life, (k, t, dt) => {
      if (this.core) g.position.copy(this.core);
      g.scale.setScalar(1.3 - 0.5 * ease(k));
      g.children.forEach((m, i) => { m.rotation.z += dt * (8 + i * 2) * (i % 2 ? -1 : 1); m.rotation.x += dt * 2; });
    });
  }
};

export function vestirKyra(SKILLS) {
  return { axe: hacha(SKILLS.axe), seasons: primavera(SKILLS.seasons), solstice: solsticio(SKILLS.solstice), fusion: estaciones(SKILLS.fusion), aurora: aurora(SKILLS.aurora) };
}
