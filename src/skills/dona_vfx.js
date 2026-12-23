import * as THREE from 'three';
import { Nube } from './nube.js';

/* ======================================================================
   DONA — efectos con volumen para Luna de Sangre, Umbra y Penumbra (solo dibujo: daños y alcances no cambian).
   · astro(): el sol y la luna dejan de ser una imagen plana y pasan a ser cuerpos esféricos con relieve.
   · Cinta: tira de luz o de sombra que mira a la cámara, afilada en las puntas y con vetas que corren por ella.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.max(0, Math.min(1, v));
const suave = (v) => { v = sat(v); return v * v * (3 - 2 * v); };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const RUIDO = `
float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm3(vec3 p){ return n3(p) * 0.55 + n3(p * 2.3) * 0.28 + n3(p * 5.1) * 0.17; }`;

// cuerpo celeste esférico colocado donde estaba el disco pintado (sigue su aparición y desaparición)
const ASTROS = {
  blood: { a: 0x3a0204, b: 0xd2170f, c: 0xff8a5a, brilla: 0 },
  moon: { a: 0x55517a, b: 0xc8c4ea, c: 0xf6f4ff, brilla: 0 },
  sun: { a: 0xd8560a, b: 0xffae1a, c: 0xfff0a8, brilla: 1 },
};
export function astro(h, kind, size) {
  const P = ASTROS[kind];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, ca: { value: new THREE.Color(P.a) }, cb: { value: new THREE.Color(P.b) }, cc: { value: new THREE.Color(P.c) }, uSol: { value: P.brilla } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; void main(){ vP = normalize(position); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: RUIDO + `uniform float uT; uniform float uA; uniform vec3 ca; uniform vec3 cb; uniform vec3 cc; uniform float uSol; varying vec3 vP; varying vec3 vN;
      void main(){
        float a = uT * 0.06; vec3 q = vec3(vP.x * cos(a) + vP.z * sin(a), vP.y, vP.z * cos(a) - vP.x * sin(a));
        float mares = smoothstep(0.38, 0.66, fbm3(q * 2.2 + uSol * vec3(uT * 0.25)));
        float crater = (smoothstep(0.66, 0.8, n3(q * 9.0)) - smoothstep(0.8, 0.92, n3(q * 9.0))) * 0.6;
        float grano = fbm3(q * 11.0 + uSol * vec3(0.0, uT * 0.6, 0.0));
        vec3 col = mix(ca, cb, mares * 0.8 + grano * 0.3);
        col = mix(col, cc, crater * 0.55 + uSol * smoothstep(0.55, 0.8, grano));
        float luz = mix(0.06 + 1.15 * smoothstep(-0.15, 0.95, dot(vN, normalize(vec3(-0.75, 0.45, 0.45)))), 1.15, uSol);
        float borde = pow(1.0 - max(0.0, vN.z), 2.5);
        col = col * luz + mix(cb, cc, uSol) * borde * 0.9;
        gl_FragColor = vec4(col, uA);
        #include <colorspace_fragment>
      }`,
  });
  mat.userData.own = true;
  const m = new THREE.Mesh(new THREE.SphereGeometry(size * 0.5, 48, 32), mat);
  m.geometry.userData.own = true;
  m.renderOrder = 8; m.position.z = -0.02;
  m.onBeforeRender = () => { mat.uniforms.uT.value = performance.now() / 1000; mat.uniforms.uA.value = h.k; h.disc.material.opacity = 0; };
  h.group.add(m);
  return h;
}

// corona del eclipse: llamaradas irregulares en vez de un aro liso (respeta la opacidad y el giro que le da el poder)
export function corona(m, size) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uR: { value: size * 0.5 }, uC: { value: m.material.color.clone() } },
    vertexShader: 'varying vec2 vP; uniform float uR; void main(){ vP = position.xy / uR; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: RUIDO + `uniform float uT; uniform float uA; uniform vec3 uC; varying vec2 vP;
      void main(){ float r = length(vP), a = atan(vP.y, vP.x); vec2 d = vP / max(r, 0.001);
        float rayo = fbm3(vec3(d * 5.0, r * 1.4 - uT * 0.7)); float fino = fbm3(vec3(d * 17.0, r * 2.0 - uT * 1.3));
        float largo = 1.05 + rayo * rayo * 2.6;
        float i = smoothstep(largo, 1.0, r) * (0.45 + 0.9 * fino) + smoothstep(1.16, 1.0, r) * 0.9;
        i *= smoothstep(0.93, 1.03, r); // solo por fuera del disco: el centro queda negro
        vec3 c = mix(uC, vec3(1.0, 0.98, 0.9), smoothstep(1.25, 1.0, r));
        gl_FragColor = vec4(c, clamp(i, 0.0, 1.0) * uA);
        #include <colorspace_fragment>
      }`,
  });
  mat.userData.own = true;
  m.geometry.dispose();
  m.geometry = new THREE.PlaneGeometry(size * 2.6, size * 2.6); m.geometry.userData.own = true;
  m.material = mat;
  m.onBeforeRender = () => { mat.uniforms.uT.value = performance.now() / 1000; mat.uniforms.uA.value = mat.opacity; };
  return m;
}

export class Cinta {
  constructor(n, { c0, c1 = c0, add = false, op = 1 } = {}) {
    this.n = n;
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.pos.setUsage(THREE.DynamicDrawUsage);
    const uv = new Float32Array(n * 4), idx = [];
    for (let i = 0; i < n; i++) { uv.set([i / (n - 1), 0, i / (n - 1), 1], i * 4); if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    g.setAttribute('position', this.pos); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uT: { value: 0 }, uA: { value: op }, c0: { value: new THREE.Color(c0) }, c1: { value: new THREE.Color(c1) }, uF: { value: rnd(0, 20) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: RUIDO + `uniform float uT; uniform float uA; uniform vec3 c0; uniform vec3 c1; uniform float uF; varying vec2 vUv;
        void main(){
          float n = fbm3(vec3(vUv.x * 7.0 - uT * 3.0 + uF, vUv.y * 2.5, uF));
          float d = abs(vUv.y - 0.5) * 2.0 + (n - 0.5) * 0.7;
          float cuerpo = smoothstep(1.0, 0.25, d);
          float puntas = smoothstep(0.0, 0.08, vUv.x) * (1.0 - smoothstep(0.65, 1.0, vUv.x));
          vec3 col = mix(c1, c0, smoothstep(0.1, 0.75, d + (n - 0.5)));
          gl_FragColor = vec4(col, cuerpo * puntas * uA);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
    this.pts = Array.from({ length: n }, () => V());
  }
  // fn(u, punto) da el recorrido; el ancho se afila hacia la punta y la tira se orienta hacia la cámara
  trazar(fn, ancho, camara) {
    const n = this.n, P = this.pts;
    for (let i = 0; i < n; i++) fn(i / (n - 1), P[i]);
    const tan = V(), ver = V(), lado = V();
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1), p = P[i];
      tan.subVectors(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]);
      ver.subVectors(camara.position, p);
      lado.crossVectors(tan, ver).normalize().multiplyScalar(ancho * (0.25 + Math.sin(Math.PI * Math.min(1, u * 0.85 + 0.1))) * 0.5);
      this.pos.setXYZ(i * 2, p.x + lado.x, p.y + lado.y, p.z + lado.z);
      this.pos.setXYZ(i * 2 + 1, p.x - lado.x, p.y - lado.y, p.z - lado.z);
    }
    this.pos.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// envoltura común: vive en la escena, se actualiza sola, se apaga con fin() y se libera al cancelar o terminar
function efecto(sk, piezas, tick) {
  const group = new THREE.Group();
  for (const p of piezas) group.add(p.mesh || p.points);
  const E = { t: 0, a: 0, fuera: -1 };
  const it = sk.vfx.add(group, 1e6, (_it, dt) => {
    dt = dt || 1 / 60; E.t += dt;
    E.a = suave(E.t / 0.35) * (E.fuera < 0 ? 1 : 1 - suave((E.t - E.fuera) / 0.5));
    tick(E, dt);
  });
  E.fin = () => { if (E.fuera < 0) E.fuera = E.t; };
  sk.track({ kill: () => { sk.g.vfx.kill(it); for (const p of piezas) p.dispose(); } });
  return E;
}

/* UMBRA: zarcillos de sombra que nacen a sus pies y en sus garras, ondulan y azotan hacia los enemigos */
export function sombras(sk, radio) {
  const p = sk.p, H = p.H;
  const brazos = Array.from({ length: 11 }, (_, i) => new Cinta(26, { c0: 0x3a0e6a, c1: 0x05010c, op: 0.96 }));
  const filo = Array.from({ length: 11 }, () => new Cinta(26, { c0: 0x7a22d8, c1: 0xd08aff, add: true, op: 0.5 }));
  const humo = new Nube(110, { c0: 0x2a0a4a, c1: 0x0b0416, c2: 0x1a0c2a, op: 0.72 });
  humo.points.renderOrder = 6;
  const dest = brazos.map(() => ({ x: 0, z: 0, k: 0 }));
  let azote = -9, ac = 0;
  const E = efecto(sk, [...brazos, ...filo, humo], (E, dt) => {
    const t = E.t, desde = t - azote;
    // el azote: los zarcillos se disparan y luego se recogen a medias
    const ext = desde < 0.6 ? 0.45 + 0.55 * suave(desde / 0.16) - 0.4 * suave((desde - 0.3) / 0.3) : 0.42 + 0.08 * Math.sin(t * 3);
    brazos.forEach((c, i) => {
      const d = dest[i], a = (i / brazos.length) * TAU + 0.6 * Math.sin(t * 0.7 + i);
      const libre = desde > 0.6 || !d.k;
      const tx = libre ? p.pos.x + Math.cos(a) * radio * 0.6 : d.x, tz = libre ? p.pos.z + Math.sin(a) * radio * 0.6 : d.z;
      const ox = p.pos.x, oz = p.pos.z, oy = p.pos.y + H * (i % 3 === 0 ? 0.55 : 0.08), lx = tx - ox, lz = tz - oz, l = Math.hypot(lx, lz) || 1;
      const curva = (u, q) => {
        if (i % 2) { // voluta de sombra que sube en espiral envolviéndola
          const g = i * 2.1 + t * (i % 4 === 1 ? 1.8 : -1.5) + u * 4.2, R = H * (0.3 + 0.75 * Math.sin(u * Math.PI * 0.85) + 0.18 * Math.sin(u * 11 - t * 6 + i));
          q.set(p.pos.x + Math.cos(g) * R * E.a, p.pos.y + u * H * (1.25 + 0.35 * Math.sin(i)) * E.a + 0.05, p.pos.z + Math.sin(g) * R * E.a);
          return;
        }
        const largo = 0.65 + 0.35 * Math.abs(Math.sin(i * 1.9)), s = u * ext * E.a * largo;
        const onda = Math.sin(u * 8 - t * 7 + i * 1.7) * 1.5 * u + Math.sin(u * 19 + t * 5 + i) * 0.4 * u;
        q.set(ox + lx * s - (lz / l) * onda, oy * (1 - u) * (1 - u) + p.pos.y * (1 - (1 - u) * (1 - u)) + Math.max(0, Math.sin(u * 7 - t * 4 + i)) * H * 0.22 + u * u * u * H * 0.5 + 0.08, oz + lz * s + (lx / l) * onda);
      };
      c.trazar(curva, (0.34 - 0.012 * i) * H * (i % 2 ? 1.5 : 1), sk.g.camera);
      filo[i].trazar(curva, H * 0.06, sk.g.camera);
      c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.96 * E.a;
      filo[i].mat.uniforms.uT.value = t * 1.6; filo[i].mat.uniforms.uA.value = 0.5 * E.a;
    });
    ac += dt * 46 * (E.fuera < 0 ? 1 : 0);
    for (; ac >= 1; ac--) { const a = rnd(0, TAU), r = rnd(0.2, 1.5); humo.emit(p.pos.x + Math.cos(a) * r, p.pos.y + rnd(0.05, 0.4), p.pos.z + Math.sin(a) * r, -Math.sin(a) * 1.4, rnd(0.3, 1.4), Math.cos(a) * 1.4, rnd(0.7, 1.3), 0.35, rnd(0.9, 1.5)); }
    humo.update(dt, { drag: 0.8 });
  });
  E.azotar = (enemigos) => {
    azote = E.t;
    dest.forEach((d, i) => {
      const e = enemigos.length ? enemigos[i % enemigos.length] : null;
      const a = (i / dest.length) * TAU + rnd(-0.25, 0.25);
      d.x = e && i < enemigos.length * 2 ? e.pos.x + rnd(-0.4, 0.4) : p.pos.x + Math.cos(a) * radio;
      d.z = e && i < enemigos.length * 2 ? e.pos.z + rnd(-0.4, 0.4) : p.pos.z + Math.sin(a) * radio;
      d.k = 1;
      humo.emit(d.x, p.pos.y + 0.3, d.z, rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1), rnd(0.6, 1), 0.5, 1.8);
    });
  };
  return E;
}

/* PENUMBRA: halos de plata y violeta que giran serenos a su alrededor, polvo de luna que sube y bruma violeta */
export function halos(sk) {
  const p = sk.p, H = p.H;
  const arcos = Array.from({ length: 6 }, (_, i) => new Cinta(40, { c0: i % 2 ? 0x8a4ae8 : 0x9aa8d8, c1: i % 2 ? 0xd8b8ff : 0xffffff, add: true, op: 0.8 }));
  const polvo = new Nube(120, { c0: 0xffffff, c1: 0xcabaff, c2: 0x7a4ac8, op: 0.9, add: true, maxPx: 46 });
  const bruma = new Nube(46, { c0: 0x6a4aa8, c1: 0x4a3080, c2: 0x2a1c50, op: 0.34 });
  polvo.points.renderOrder = 8; bruma.points.renderOrder = 5;
  let a1 = 0, a2 = 0;
  return efecto(sk, [...arcos, polvo, bruma], (E, dt) => {
    const t = E.t;
    arcos.forEach((c, i) => {
      const s = i % 2 ? -1 : 1, giro = t * (1.1 + 0.17 * i) * s + i * 1.9, incl = 0.45 * Math.sin(t * 0.6 + i * 1.3), alto = p.pos.y + H * (0.18 + 0.15 * i);
      const R = H * (0.62 + 0.14 * Math.sin(i * 2.1 + t)) * (0.4 + 0.6 * E.a);
      c.trazar((u, q) => { const a = giro + u * 3.9 * s; q.set(p.pos.x + Math.cos(a) * R, alto + Math.sin(a) * R * incl + Math.sin(u * 5 + t * 2) * 0.05, p.pos.z + Math.sin(a) * R); }, H * 0.08, sk.g.camera);
      c.mat.uniforms.uT.value = t * 0.6; c.mat.uniforms.uA.value = 0.6 * E.a;
    });
    const vivo = E.fuera < 0 ? 1 : 0;
    a1 += dt * 44 * vivo; a2 += dt * 16 * vivo;
    for (; a1 >= 1; a1--) { const a = rnd(0, TAU), r = rnd(0.4, 2.6); polvo.emit(p.pos.x + Math.cos(a) * r, p.pos.y + rnd(0, 0.5), p.pos.z + Math.sin(a) * r, -Math.sin(a) * 0.7, rnd(0.5, 1.6), Math.cos(a) * 0.7, rnd(1, 2), 0.14, 0.05); }
    for (; a2 >= 1; a2--) { const a = rnd(0, TAU), r = rnd(1, 3.2); bruma.emit(p.pos.x + Math.cos(a) * r, p.pos.y + 0.15, p.pos.z + Math.sin(a) * r, -Math.sin(a) * 0.9, 0.12, Math.cos(a) * 0.9, rnd(1.4, 2.4), 0.8, 2.2); }
    polvo.update(dt, { drag: 0.3 }); bruma.update(dt, { drag: 0.5 });
  });
}

/* LUNA DE SANGRE: ríos de energía carmesí que bajan de la luna a sus manos, vaho rojo y estallido al soltarla */
export function sangre(sk, luna, manos) {
  const p = sk.p, H = p.H;
  const rios = Array.from({ length: 5 }, (_, i) => new Cinta(34, { c0: 0x6a0006, c1: i ? 0xf01808 : 0xff9070, op: 0.95 }));
  const vaho = new Nube(130, { c0: 0xc01018, c1: 0x5a0308, c2: 0x240004, op: 0.6 });
  const chispa = new Nube(170, { c0: 0xffc0a0, c1: 0xff2a18, c2: 0x8a0006, op: 0.95, add: true, maxPx: 70 });
  vaho.points.renderOrder = 6; chispa.points.renderOrder = 8;
  for (const c of rios) c.mesh.renderOrder = 9; // por delante de la luna, para que se vean salir de ella
  let a1 = 0, a2 = 0, suelta = 1e9;
  const E = efecto(sk, [...rios, vaho, chispa], (E, dt) => {
    const t = E.t, m = luna.position, h = manos(), tirando = t - suelta;
    const rio = tirando < 0 ? 1 : 1 - suave(tirando / 0.35);
    rios.forEach((c, i) => {
      const a = (i / rios.length) * TAU + t * 1.3;
      c.trazar((u, q) => {
        // del astro a sus manos: cae en arco y se enrosca cada vez más cerca de ella
        const s = 1 - u, r = Math.sin(u * Math.PI) * (4.5 + i * 0.8), g = a + u * 7;
        q.set(m.x * (1 - u) + h.x * u + Math.cos(g) * r * 0.55, m.y * s * s + (2 * s * u) * (h.y + 5) + h.y * u * u + Math.sin(g) * r * 0.4, m.z * (1 - u) + h.z * u + Math.sin(g) * r * 0.55);
      }, H * (i ? 0.42 : 0.8), sk.g.camera);
      c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.95 * E.a * rio;
    });
    const vivo = E.fuera < 0 && tirando < 0 ? 1 : 0;
    a1 += dt * 24 * vivo; a2 += dt * 40 * vivo;
    for (; a1 >= 1; a1--) { const a = rnd(0, TAU), r = rnd(0.5, 1.8); vaho.emit(p.pos.x + Math.cos(a) * r, p.pos.y + 0.1, p.pos.z + Math.sin(a) * r, -Math.cos(a) * r * 0.5 - Math.sin(a), rnd(0.7, 1.8), -Math.sin(a) * r * 0.5 + Math.cos(a), rnd(0.8, 1.4), 0.3, 1.2); }
    for (; a2 >= 1; a2--) { const a = rnd(0, TAU), r = rnd(0.7, 1.7), y = rnd(-0.6, 1); chispa.emit(h.x + Math.cos(a) * r, h.y + y, h.z + Math.sin(a) * r, -Math.cos(a) * r * 1.9, -y * 1.9, -Math.sin(a) * r * 1.9, 0.5, 0.18, 0.05); }
    vaho.update(dt, { drag: 0.6 }); chispa.update(dt, { drag: 0.4 });
  });
  // al soltarla: la energía revienta desde sus manos y barre el suelo en corona
  E.estallar = (radio) => {
    suelta = E.t;
    for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU + rnd(-0.05, 0.05), v = radio * rnd(1.5, 2.1); vaho.emit(p.pos.x, p.pos.y + 0.35, p.pos.z, Math.cos(a) * v, rnd(0.4, 2.4), Math.sin(a) * v, rnd(0.8, 1.2), 0.7, rnd(1.8, 2.8)); }
    for (let i = 0; i < 110; i++) { const a = rnd(0, TAU), e = rnd(0, 1.1), v = rnd(7, 16), h = manos(); chispa.emit(h.x, h.y, h.z, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v * 0.7, Math.sin(a) * Math.cos(e) * v, rnd(0.5, 1), 0.45, 0.08); }
  };
  // descarga sobre un punto: penacho de energía (en lugar de una columna recta)
  E.penacho = (x, y, z) => {
    for (let i = 0; i < 9; i++) vaho.emit(x + rnd(-0.3, 0.3), y + 0.2, z + rnd(-0.3, 0.3), rnd(-1, 1), rnd(4, 11), rnd(-1, 1), rnd(0.5, 0.9), 0.5, 1.6);
    for (let i = 0; i < 10; i++) chispa.emit(x, y + 0.2, z, rnd(-3, 3), rnd(3, 12), rnd(-3, 3), rnd(0.4, 0.8), 0.4, 0.06);
  };
  return E;
}
