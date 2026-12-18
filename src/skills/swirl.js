import * as THREE from 'three';
import { terrainH } from '../terrain.js';

/* ------------------------------------------------------------------ */
/*  REMOLINO DE SUELO reutilizable (inspirado en el Maelstrom de Nilo)   */
/* ------------------------------------------------------------------ */
// Disco a ras de suelo (sigue el relieve, no flota) con brazos en espiral, ondas concentricas y borde brillante en TRES colores,
// más partículas que giran en espiral (hacia el centro o hacia fuera). Cada poder lo viste con su paleta y su tipo de partícula.
//   const s = new GroundSwirl(scene, x, z, { r: 2.6, colors: [c1, c2, c3], flow: -1, shape: 'leaf' });
//   s.update(dt, alpha 0..1, grow 0..1)   ·   s.moveTo(x, z)   ·   s.dispose()
// Es solo visual: no cambia ninguna mecánica. El centro queda más transparente para que se vean el personaje y los enemigos.

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

const NOISE = /* glsl */`
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1,0)), u.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
`;

export class GroundSwirl {
  constructor(scene, x, z, {
    r = 2.6,                 // radio del remolino
    colors = [0x6a3000, 0xff8a1e, 0xffe08a], // oscuro · medio · claro (brazos, cuerpo y espuma/brillo)
    flow = -1,               // -1: gira y se cierra hacia el centro · +1: se abre hacia fuera
    spin = 1,                // sentido de giro (1 / -1)
    arms = 3,                // brazos de la espiral
    shape = 'dot',           // partículas: 'dot' (chispa/arena), 'leaf' (hoja)
    n = 90,                  // partículas
    rise = 0.5,              // cuánto suben las partículas
    strength = 0.9,         // opacidad máxima del disco
    hf = terrainH,
  } = {}) {
    this.scene = scene; this.r = r; this.hf = hf; this.flow = flow; this.spin = spin; this.rise = rise;
    this.x = x; this.z = z; this.t = Math.random() * 10; this.a = 0; this.grow = 0;
    const mob = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    n = mob ? Math.round(n * 0.6) : n;
    this.group = new THREE.Group();
    this.group.userData.own = true;
    const y0 = hf(x, z); this.y0 = y0;

    // ---- disco ----
    const C = colors.map((c) => new THREE.Color(c));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uT: { value: 0 }, uA: { value: 0 }, uG: { value: 0 }, uR: { value: r }, uF: { value: flow }, uS: { value: spin }, uArms: { value: arms }, uMax: { value: strength },
        uC0: { value: C[0] }, uC1: { value: C[1] }, uC2: { value: C[2] } },
      vertexShader: `varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: NOISE + `uniform float uT, uA, uG, uR, uF, uS, uArms, uMax; uniform vec3 uC0, uC1, uC2; varying vec2 vP;
        void main(){
          float r = length(vP) / uR, a = atan(vP.y, vP.x);
          if (r > uG) discard;                                                   // se extiende desde el centro
          float sw = a * uArms * uS + log(r + 0.12) * 5.5 - uT * 3.2 * uS * (-uF);   // brazos en espiral
          float arm = smoothstep(0.2, 0.8, 0.5 + 0.5 * sin(sw));  // brazos nítidos
          float n = fbm(vec2(a * 2.0 * uS + uT * 0.8, r * 5.0 + uT * 0.6 * uF));
          float ring = 0.5 + 0.5 * sin(r * 24.0 + uT * 6.0 * uF);                // ondas concentricas que entran/salen
          vec3 c = mix(uC0, uC1, smoothstep(0.15, 0.85, arm * 0.7 + n * 0.5));
          c = mix(c, uC2, smoothstep(0.78, 1.0, arm) * (0.45 + n * 0.6));        // crestas claras (espuma)
          c = mix(c, uC2, smoothstep(0.88, 1.0, ring) * 0.35 * smoothstep(0.2, 0.9, r));
          float edge = smoothstep(uG - 0.16, uG - 0.02, r);
          c = mix(c, uC2, edge * 0.8);                                            // anillo de borde brillante
          float body = (0.28 + arm * 0.62 + ring * 0.12) * smoothstep(0.06, 0.4, r); // centro despejado
          float al = (body + edge * 0.5) * (1.0 - smoothstep(uG - 0.05, uG, r) * 0.6) * (0.8 + 0.2 * n);
          gl_FragColor = vec4(c, clamp(al, 0.0, 1.0) * uA * uMax);
        }`,
    });
    const segR = 18, segA = 48, pos = [], idx = [];
    this.segR = segR; this.segA = segA;
    for (let i = 0; i <= segR; i++) for (let j = 0; j <= segA; j++) {
      pos.push(0, 0, 0);
      if (i < segR && j < segA) { const b = i * (segA + 1) + j; idx.push(b, b + segA + 1, b + 1, b + 1, b + segA + 1, b + segA + 2); }
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.geo.setIndex(idx);
    this.bake(x, z);
    this.disc = new THREE.Mesh(this.geo, this.mat); this.disc.renderOrder = 3; this.disc.frustumCulled = false;
    this.group.add(this.disc);

    // ---- partículas en espiral ----
    this.N = n;
    this.pd = [];
    const col = new Float32Array(n * 3), sz = new Float32Array(n), ang = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const c = [C[1], C[2], C[2], C[0]][i % 4].clone().lerp(C[2], Math.random() * 0.25);
      col.set([c.r, c.g, c.b], i * 3);
      sz[i] = shape === 'leaf' ? rnd(0.22, 0.4) : rnd(0.1, 0.22);
      ang[i] = rnd(0, TAU);
      this.pd.push({ a: rnd(0, TAU), k: Math.random(), sp: rnd(0.7, 1.3), h: rnd(0.3, 1), tw: rnd(0, TAU) });
    }
    this.pos = new Float32Array(n * 3);
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    pg.setAttribute('size', new THREE.BufferAttribute(sz, 1));
    pg.setAttribute('ang', new THREE.BufferAttribute(ang, 1));
    this.pgeo = pg;
    this.pmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      blending: shape === 'leaf' ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: { uA: { value: 0 }, uScale: { value: 520 }, uLeaf: { value: shape === 'leaf' ? 1 : 0 } },
      vertexShader: `attribute float size; attribute float ang; attribute vec3 color; varying vec3 vC; varying float vAng; uniform float uScale;
        void main(){ vC = color; vAng = ang; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uA; uniform float uLeaf; varying vec3 vC; varying float vAng;
        void main(){
          vec2 p = gl_PointCoord - 0.5;
          float al;
          if (uLeaf > 0.5) { float c = cos(vAng), s = sin(vAng); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
            float e = length(vec2(p.x * 1.0, p.y * 2.6)); al = 1.0 - smoothstep(0.34, 0.5, e); al *= 0.55 + 0.45 * smoothstep(-0.25, 0.25, p.y + 0.05 * sin(p.x * 18.0)); }
          else { al = 1.0 - smoothstep(0.15, 0.5, length(p)); }
          if (al < 0.02) discard;
          gl_FragColor = vec4(vC, al * uA);
        }`,
    });
    this.points = new THREE.Points(pg, this.pmat); this.points.frustumCulled = false; this.points.renderOrder = 5;
    this.scene.add(this.points);
    this.group.position.set(x, y0, z);
    scene.add(this.group);
    this.update(0, 0, 0);
  }

  // Pega el disco al relieve alrededor de (x, z); se repite si el remolino se desplaza (sigue al personaje sin flotar)
  bake(x, z) {
    const { segR, segA, r, hf } = this, P = this.geo.attributes.position, y0 = hf(x, z);
    this.y0 = y0; this.bx = x; this.bz = z;
    let k = 0;
    for (let i = 0; i <= segR; i++) for (let j = 0; j <= segA; j++, k++) {
      const rr = (i / segR) * r, aa = (j / segA) * TAU, px = Math.cos(aa) * rr, pz = Math.sin(aa) * rr;
      P.setXYZ(k, px, hf(x + px, z + pz) - y0 + 0.08, pz);
    }
    P.needsUpdate = true;
  }
  moveTo(x, z) {
    this.x = x; this.z = z;
    if (Math.hypot(x - this.bx, z - this.bz) > 0.5) this.bake(x, z);
  }

  // a: opacidad 0..1 · grow: extensión 0..1 (aparece desde el centro)
  update(dt, a = 1, grow = 1) {
    this.t += dt; this.a = a; this.grow = grow;
    const U = this.mat.uniforms; U.uT.value = this.t; U.uA.value = a; U.uG.value = Math.max(0.001, grow);
    this.pmat.uniforms.uA.value = Math.min(1, a * 1.1);
    const R = this.r * Math.max(0.05, grow), P = this.pos, x = this.x, z = this.z;
    this.group.position.set(x, this.y0, z);
    for (let i = 0; i < this.N; i++) {
      const d = this.pd[i];
      // k: avance a lo largo de la espiral (0 = borde, 1 = centro si flow < 0)
      d.k += dt * 0.22 * d.sp;
      if (d.k > 1) { d.k -= 1; d.a = rnd(0, TAU); }
      const f = this.flow < 0 ? 1 - d.k : d.k;               // 1 = borde exterior
      const rr = R * (0.12 + 0.88 * f);
      d.a += dt * this.spin * (1.2 + 2.4 * (1 - f)) * d.sp;  // gira más rápido cerca del centro
      const px = x + Math.cos(d.a) * rr, pz = z + Math.sin(d.a) * rr;
      const hh = this.rise * d.h * (0.25 + Math.sin(d.k * Math.PI) * 0.75) + 0.12;
      P[i * 3] = px; P[i * 3 + 1] = this.hf(px, pz) + hh; P[i * 3 + 2] = pz;
    }
    this.pgeo.attributes.position.needsUpdate = true;
    this.points.visible = a > 0.01;
    this.disc.visible = a > 0.01;
  }

  dispose() {
    this.scene.remove(this.group); this.scene.remove(this.points);
    this.geo.dispose(); this.mat.dispose(); this.pgeo.dispose(); this.pmat.dispose();
  }
}
