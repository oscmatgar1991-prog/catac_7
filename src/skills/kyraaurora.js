/* ======================================================================
   KYRA — AURORA POLAR con ICEBERG de apertura y poses. Hereda la habilidad del juego: daño, radio, congelación,
   ralentización, recarga y bono no cambian. Lo único distinto en tiempos es la invocación previa (1,6 s).
   El iceberg es solo dibujo: la congelación sigue siendo la onda de siempre.
   ====================================================================== */
import * as THREE from 'three';
import { rnd, TAU } from './attack.js';
import { V, ease, lerp, clamp } from './base.js';
import { poser } from './kyrapose.js';
import { movil, vivo, chispa, onda, cristales, grietasHielo } from './kyrafx.js';

const PREP = 1.6, c01 = (x) => clamp(x, 0, 1);

// cristal irregular: prisma de pocas caras con punta, con los vértices desplazados
function pico(r, h, seed) {
  const g = new THREE.LatheGeometry([[0.01, 0], [r, h * 0.08], [r * 0.82, h * 0.55], [r * 0.45, h * 0.78], [0.01, h]].map(([x, y]) => new THREE.Vector2(x, y)), 6);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.round(Math.atan2(x, z) / (TAU / 6));
    const k = 1 + 0.32 * Math.sin(((a + 6) % 6) * 2.7 + y * 3.1 + seed);
    P.setXYZ(i, x * k, y, z * k);
  }
  const n = g.toNonIndexed(); g.dispose(); n.computeVertexNormals(); return n;
}

function iceberg() {
  const hielo = new THREE.MeshStandardMaterial({ color: 0x66c8f4, emissive: 0x0b4a86, roughness: 0.12, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.9 });
  const hondo = new THREE.MeshStandardMaterial({ color: 0x2f7fd0, emissive: 0x231a70, roughness: 0.2, flatShading: true, transparent: true, opacity: 0.92 });
  const filo = new THREE.LineBasicMaterial({ color: 0xbdf4ff, transparent: true, opacity: 0.75 });
  const g = new THREE.Group(), trozos = [];
  const pon = (r, h, x, y, z, rx, rz, mat, d) => {
    const geo = pico(r, h, trozos.length * 1.9), m = new THREE.Mesh(geo, mat);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 22), filo));
    m.position.set(x, y, z); m.rotation.set(rx, trozos.length, rz);
    g.add(m); trozos.push({ m, d, base: m.position.clone() });
  };
  pon(1.05, 3.8, 0, 0, 0, 0, 0.04, hielo, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; pon(0.42 + 0.14 * (i % 3), 1.6 + 0.55 * ((i * 2) % 3), Math.cos(a) * 0.82, 0.1, Math.sin(a) * 0.62, Math.sin(a) * 0.45, -Math.cos(a) * 0.45, i % 2 ? hondo : hielo, 1 + i); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; pon(0.55, 0.8, Math.cos(a) * 1.15, -0.05, Math.sin(a) * 0.9, Math.sin(a) * 0.9, -Math.cos(a) * 0.9, hondo, 7 + i); }
  return { g, trozos, mats: [hielo, hondo, filo] };
}

// escarcha del terreno: disco con vetas que avanza desde Kyra hasta el radio real del poder
function escarchaSuelo(R) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 72), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uG: { value: 0 }, uA: { value: 0 }, uR: { value: R } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uG; uniform float uA; uniform float uR; varying vec2 vP;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
      void main(){ float r = length(vP); vec2 q = vP * uR;
        float borde = uG * (0.9 + 0.16 * n(q * 1.7)); if (r > borde) discard;
        float veta = pow(1.0 - abs(n(q * 1.3 + n(q * 0.6) * 2.0) * 2.0 - 1.0), 6.0);
        float frente = smoothstep(borde - 0.09, borde, r);
        vec3 c = mix(vec3(0.45, 0.78, 0.98), vec3(0.86, 0.98, 1.0), max(veta, frente));
        gl_FragColor = vec4(c, (0.04 + 0.42 * veta + 0.6 * frente) * uA); }`,
  }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
  return m;
}

export const aurora = (Base) => class AuroraKyra extends Base {
  build() {
    this.def = { ...this.def, prep: PREP };
    const [a, b, c] = super.build(), self = this;
    return [
      { ...a, enter() { a.enter.call(this); self.kp = poser(self); self.kp.ir('invocarHielo', 9); self.abreHielo(); },
        tick(dt, k) {
          a.tick.call(this, dt, k);
          const t = k * PREP;
          if (t > 1.3) self.kp.ir('lanzarHielo', 22); else if (t > 1.05) self.kp.ir('impulsoHielo', 14); else if (t > 0.5) self.kp.ir('alzarHielo', 6);
          self.pose.rx = 0; self.pose.dy = self.kp.baja;
        } },
      { ...b, enter() { b.enter.call(this); self.ondaEscarcha(); },
        tick(dt, k) { b.tick.call(this, dt, k); const t = k * self.def.exec; if (t > 0.45) self.kp.ir('dominio', 4, { hx: -0.45 + 0.08 * Math.sin(t * 2), side: 0.05 * Math.sin(t * 1.7) }); self.pose.dy = self.kp.baja; } },
      { ...c, enter() { c.enter.call(this); self.kp.soltar(6); self.esperaDescarga(); }, tick(dt, k) { c.tick.call(this, dt, k); self.pose.rx = 0; self.pose.dy = 0; },
        exit() { self.kp.fin(); } },
    ];
  }
  undo() { super.undo(); for (const it of [this.berg, this.escarcha, this.gesto]) if (it) this.vfx.kill(it); }
  suelo(x, z) { return this.p.floorY(x, z, this.p.pos.y + 1.5); }

  // APARICIÓN (brota punta primero) → SE ELEVA → LANZAMIENTO en arco → IMPACTO y fractura parcial
  abreHielo() {
    const p = this.p, c = p.pos.clone(), f = this.fwd, g = this.g;
    const A = V(c.x + f.x * 3, 0, c.z + f.z * 3), B = V(c.x + f.x * 5.4, 0, c.z + f.z * 5.4);
    A.y = this.suelo(A.x, A.z); B.y = this.suelo(B.x, B.z);
    const ice = iceberg(), obj = ice.g; obj.position.copy(A).y -= 4; obj.rotation.y = p.facing;
    grietasHielo(this.vfx, V(c.x, this.suelo(c.x, c.z) + 0.06, c.z), { n: 9, largo: 3.4, dir: p.facing, abanico: 2.2, life: 2.4, color: 0x1ec8ff, suelo: (x, z) => this.suelo(x, z) });
    let golpe = false;
    this.berg = vivo(this.vfx, obj, PREP + 2.6, (k, t) => {
      if (t < 0.95) { // emerge
        const u = ease(c01((t - 0.15) / 0.8));
        obj.position.set(A.x + rnd(-0.03, 0.03), A.y - 4 * (1 - u), A.z + rnd(-0.03, 0.03));
        for (const q of ice.trozos) q.m.scale.setScalar(Math.max(0.01, ease(c01((t - 0.15 - q.d * 0.03) / 0.5))));
        if (Math.random() < 0.8) { const a = rnd(0, TAU), r = rnd(0.8, 1.8), P = V(A.x + Math.cos(a) * r, A.y + 0.1, A.z + Math.sin(a) * r); g.fx.iceShard(P.x, P.y, P.z, rnd(0.6, 1.3)); g.fx.mist(P.x, P.y + 0.2, P.z, 0xdff6ff, 0.35); }
      } else if (t < 1.2) { // se eleva, cargado de energía
        const u = ease(c01((t - 0.95) / 0.25));
        obj.position.set(A.x, A.y + 1.5 * u, A.z); obj.rotation.x = -0.25 * u;
        chispa(g.fx, V(A.x + rnd(-1, 1), A.y + rnd(0, 1.5), A.z + rnd(-1, 1)), V(0, rnd(-1.5, -0.3), 0), 0xe8fbff, 0x30a0ff, 0.5, 0.14);
      } else if (t < PREP) { // lanzamiento
        const u = c01((t - 1.2) / (PREP - 1.2)), e = u * u;
        obj.position.lerpVectors(A, B, e); obj.position.y = lerp(A.y + 1.5, B.y - 0.3, e) + Math.sin(Math.PI * e) * 1.8;
        obj.rotation.x = lerp(-0.25, 0.55, e);
        for (let i = 0; i < (movil() ? 4 : 8); i++) {
          const P = V(obj.position.x + rnd(-0.9, 0.9), obj.position.y + rnd(0.2, 2.6), obj.position.z + rnd(-0.9, 0.9));
          chispa(g.fx, P, V(-f.x * rnd(3, 7), rnd(-0.5, 1), -f.z * rnd(3, 7)), 0xffffff, i % 3 ? 0x40d8ff : 0x8a6aff, rnd(0.3, 0.6), rnd(0.1, 0.22));
          if (i % 2) g.fx.iceShard(P.x, P.y, P.z, 0.9);
        }
      } else {
        if (!golpe) { golpe = true; this.impactoHielo(B); }
        const u = t - PREP;
        obj.position.y = B.y - 0.3 - 0.7 * ease(c01(u / 0.2)) - 2.6 * ease(c01((u - 1.1) / 1.5));
        obj.rotation.x = 0.55 - 0.3 * ease(c01(u / 0.2));
        ice.trozos.forEach((q) => { // los cristales exteriores se desprenden; el cuerpo central aguanta
          if (!q.d) return;
          const d = q.base.clone().setY(0).normalize(), v = 1.6 + (q.d % 4) * 0.7, s = Math.min(u, 0.9);
          q.m.position.copy(q.base).addScaledVector(d, v * s); q.m.position.y += 4 * s - 6 * s * s;
          q.m.rotation.x += 0.03; q.m.scale.setScalar(Math.max(0.01, 1 - c01((u - 0.45) / 0.55)));
        });
        const a = 1 - c01((u - 1.2) / 1.3);
        ice.mats[0].opacity = 0.9 * a; ice.mats[1].opacity = 0.92 * a; ice.mats[2].opacity = 0.75 * a;
      }
    });
    this.sfx('shatter');
  }
  impactoHielo(B) {
    const sobre = (x, z) => this.suelo(x, z);
    for (const [r, col, d] of [[4, 0x30d8ff, 0.5], [6, 0x40ffc0, 0.7], [3, 0x9a70ff, 0.4]]) onda(this.vfx, B.x, B.y + 0.1, B.z, { r0: 0.5, r1: r, dur: d, color: col, ancho: 0.45 });
    cristales(this.vfx, B, { n: movil() ? 14 : 26, r0: 0.9, r1: 3, h: 1.4, life: 1.9, color: 0x50c8ff, suelo: sobre });
    grietasHielo(this.vfx, V(B.x, B.y + 0.06, B.z), { n: 11, largo: 4, life: 2.6, color: 0x22e0d0, suelo: sobre });
    for (let i = 0; i < 40; i++) { const a = rnd(0, TAU); this.g.fx.iceShard(B.x + Math.cos(a) * rnd(0.3, 2), B.y + rnd(0.2, 2), B.z + Math.sin(a) * rnd(0.3, 2), rnd(0.8, 1.6)); }
    this.sfx('shatter'); this.shake(0.35);
  }
  ondaEscarcha() {
    const d = this.def, c = this.c0 || this.p.pos, m = escarchaSuelo(d.radius), llega = d.radius / d.waveSpeed;
    const total = llega + (d.freezeIn ?? 0.45) + (d.freezeHold ?? 5) + (d.freezeOut ?? 0.9);
    m.position.set(c.x, this.suelo(c.x, c.z) + 0.045, c.z); m.scale.setScalar(d.radius);
    this.escarcha = vivo(this.vfx, m, total + 1, (k, t) => {
      m.material.uniforms.uG.value = c01(t / llega);
      m.material.uniforms.uA.value = 1 - c01((t - (total - 1)) / 2);
    });
  }
  // gesto final sincronizado con la fractura (solo si ninguna otra habilidad está usando el cuerpo)
  esperaDescarga() {
    const GOLPE = (this.def.freezeOut ?? 0.9) + 0.12, p = this.p, g = this.g, marca = new THREE.Group();
    let kp = null, paso = 0, t0 = 0;
    marca.userData.alMorir = () => { if (kp) kp.fin(); };
    this.gesto = vivo(this.vfx, marca, 12, (k, t) => {
      const m = p.model, F = g.frost;
      if (!m || !F || paso > 2) return;
      if (!paso && F.T > 0 && F.T <= GOLPE + 0.45) { paso = 1; if (!m.boneFx) { kp = poser({ p }); kp.ir('cerrarHielo', 9); } }
      else if (paso === 1 && F.T <= GOLPE) { paso = 2; t0 = t; if (kp) kp.ir('estallar', 24); }
      else if (paso === 2 && t - t0 > 0.6) { if (kp) kp.soltar(7); if (t - t0 > 1.3) { paso = 3; if (kp) kp.fin(); } }
    });
  }
};
