/* ======================================================================
   VFX DE OBSIDIANA (combo de Jaglion)
   Texturas generadas en la GPU (ruido y humo animado), hojas talladas con
   lascas y filos dentados, estelas en dos capas, partículas, grietas y
   marcas de corte. Sin primitivas de librería a la vista.
   ====================================================================== */
import * as THREE from 'three';
import { terrainH } from '../terrain.js';

export const MOVIL = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
export const sat = (v) => Math.min(1, Math.max(0, v));
export const out3 = (k) => 1 - Math.pow(1 - sat(k), 3);
const Z = new THREE.Vector3(0, 0, 1);
const R = (a, b) => a + Math.random() * (b - a);

/* ---------- PALETAS ----------  o: cuerpo oscuro · m: cuerpo medio · a: aristas/hebras · f: filo · f2: filo lejano · b: brillo */
export const OBSIDIANA = { o: [0.018, 0.004, 0.045], m: [0.16, 0.04, 0.38], a: [0.55, 0.22, 1.0], f: [1.0, 0.50, 0.08], f2: [0.95, 0.16, 0.02], b: [1.0, 0.92, 0.80] };
const uPal = (p) => Object.fromEntries(['o', 'm', 'a', 'f', 'f2', 'b'].map((k) => ['c_' + k, { value: new THREE.Vector3(...p[k]) }]));
const PAL = `uniform vec3 c_o, c_m, c_a, c_f, c_f2, c_b;`;

/* ---------- TEXTURAS ---------- */
let TEX = null, escuchando = false;
const VQ = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const RUIDO = `
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); vec2 a = mod(i, per), b = mod(i+1.0, per);
  return mix(mix(h(a), h(vec2(b.x,a.y)), f.x), mix(h(vec2(a.x,b.y)), h(b), f.x), f.y); }
float fbm(vec2 u, float per){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a*vn(u*per, per); per *= 2.0; a *= 0.5; } return s/0.97; }
float crestas(vec2 u, float per){ float s = 0.0, a = 0.55; for (int i = 0; i < 4; i++) { float n = 1.0 - abs(2.0*vn(u*per, per) - 1.0); s += a*n*n; per *= 2.0; a *= 0.48; } return s; }
float celdas(vec2 u, float per){ vec2 p = u*per, i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i+g, per);
    vec2 o = g + vec2(h(c), h(c+19.3)) - f; float d = dot(o, o); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return sqrt(d2) - sqrt(d1); }
void main(){ gl_FragColor = vec4(fbm(vUv, 4.0), crestas(vUv, 6.0), celdas(vUv, 7.0), fbm(vUv + 0.37, 5.0)); }`;
// secuencia 4×4 de una bocanada de humo/polvo: densidad en A, iluminación lateral en R
const HUMO = `
varying vec2 vUv;
float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a*vn(p); p *= 2.03; a *= 0.5; } return s; }
float dens(vec2 p, float t){
  vec2 w = vec2(fbm(vec3(p*1.7, t*1.6)), fbm(vec3(p*1.7 + 5.2, t*1.6))) - 0.48;
  vec2 q = p + w*0.9;
  float d = smoothstep(0.98, 0.15, length(q) + (fbm(vec3(q*3.1, t*2.4 + 3.0)) - 0.48)*1.5);
  d *= smoothstep(t*0.62 - 0.14, t*0.62 + 0.28, fbm(vec3(q*4.2, 7.0 - t*1.8)));
  return d * smoothstep(1.0, 0.7, length(p)); }
void main(){
  vec2 c = floor(vUv*4.0), p = fract(vUv*4.0)*2.0 - 1.0;
  float t = (c.x + c.y*4.0)/16.0;
  float d = dens(p, t), l = dens(p + vec2(-0.13, 0.17), t);
  gl_FragColor = vec4(vec3(clamp(0.5 + (d - l)*1.9, 0.0, 1.0)), d); }`;

function hornear(renderer, size, frag, opts) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, ...opts });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VQ, fragmentShader: frag, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  m.frustumCulled = false; sc.add(m);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(prev);
  m.geometry.dispose(); m.material.dispose();
  return rt;
}
export function texturas(renderer) {
  if (TEX) return TEX;
  if (!escuchando) { escuchando = true; renderer.domElement.addEventListener('webglcontextrestored', () => { TEX = null; }); }
  const ruido = hornear(renderer, 256, RUIDO, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const humo = hornear(renderer, MOVIL ? 512 : 1024, HUMO, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  TEX = { ruido: ruido.texture, humo: humo.texture };
  return TEX;
}

/* ---------- HOJA DE OBSIDIANA tallada (largo 1 en +Z) ---------- */
function azar(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
function hojaGeo(seed, NS, NT) {
  const rn = azar(seed);
  const lascas = [0, 1].map(() => Array.from({ length: 24 }, () => [rn(), rn() * 2 - 1, 0.7 + rn() * 0.7]));
  const muescas = Array.from({ length: 5 }, () => [0.15 + rn() * 0.7, 0.015 + rn() * 0.025, 0.18 + rn() * 0.3]);
  const pos = [], edge = [], idx = [];
  const ancho = (s, lado) => {
    let w = 0.15 * Math.pow(Math.sin(Math.PI * Math.min(1, s * 0.84 + 0.08)), 0.7);
    if (s > 0.6) w *= 1 - Math.pow((s - 0.6) / 0.4, 1.7);
    if (s < 0.14) w *= 0.45 + (s / 0.14) * 0.55;
    if (lado > 0) { w *= 1.2 * (1 - 0.13 * Math.sqrt(Math.abs(Math.sin(s * 31 + seed)))); for (const [m, a, d] of muescas) w *= 1 - d * sat(1 - Math.abs(s - m) / a); }
    else w *= 0.68 * (1 - 0.07 * Math.sqrt(Math.abs(Math.sin(s * 19 + seed * 3))));
    return w;
  };
  for (let cara = 0; cara < 2; cara++) {
    const base = pos.length / 3, sg = cara ? -1 : 1;
    for (let i = 0; i <= NS; i++) {
      const s = i / NS;
      for (let j = 0; j <= NT; j++) {
        const t = (j / NT) * 2 - 1, w = ancho(s, t >= 0 ? 1 : -1);
        // lascas concoideas: hondo en el centro de cada lasca y arista viva entre lascas, con ondas de fractura
        let d = 9;
        for (const [ls, lt, r] of lascas[cara]) d = Math.min(d, Math.hypot((s - ls) * 5.2, (t - lt) * 1.5) / r);
        const talla = 0.45 + 0.85 * sat(d) + 0.07 * Math.sin(d * 24);
        const th = 0.05 * Math.pow(1 - Math.pow(Math.abs(t), 1.5), 0.9) * Math.min(1, w / 0.09) * talla;
        pos.push(t * w + 0.055 * Math.sin(Math.PI * s) - 0.02, sg * th, s - 0.5);
        edge.push(Math.abs(t));
      }
    }
    for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) {
      const a = base + i * (NT + 1) + j, b = a + 1, c = a + NT + 1, e = c + 1;
      if (cara) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
let HOJAS = null, ASTILLAS = null, MAT = null, matDe = null;
function geometrias() {
  if (HOJAS) return;
  HOJAS = [1, 2, 3].map((s) => hojaGeo(s, MOVIL ? 32 : 52, MOVIL ? 12 : 18));
  ASTILLAS = [4, 5, 6].map((s) => hojaGeo(s, 10, 6));
}
function material(ruido) {
  if (MAT && matDe === ruido) return MAT;
  matDe = ruido;
  MAT = new THREE.MeshStandardMaterial({ color: 0x0a0810, roughness: 0.14, metalness: 0.6, envMapIntensity: 2.6 });
  MAT.onBeforeCompile = (sh) => {
    sh.uniforms.uRuido = { value: ruido };
    sh.vertexShader = 'attribute float aEdge; attribute vec2 aFx; varying float vEdge; varying vec2 vFx; varying vec3 vObj;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEdge = aEdge; vFx = aFx; vObj = position;');
    sh.fragmentShader = 'uniform sampler2D uRuido; varying float vEdge; varying vec2 vFx; varying vec3 vObj;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec4 nz = texture2D(uRuido, vObj.xz*vec2(2.4, 1.3) + vObj.y*2.0);
      float m = nz.r*0.75 + (vObj.z + 0.5)*0.25;
      if (m < vFx.x*1.05) discard;
      float quema = smoothstep(0.09, 0.0, m - vFx.x*1.05) * step(0.005, vFx.x);
      float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.6);
      float veta = smoothstep(0.075, 0.0, texture2D(uRuido, vObj.xz*vec2(1.5, 0.85) + 0.13).b) * (1.0 - vEdge);
      diffuseColor.rgb *= 0.55 + nz.g*1.1;
      totalEmissiveRadiance += vec3(0.28, 0.10, 0.70)*fr*0.9
        + vec3(0.62, 0.36, 1.0)*smoothstep(0.80, 1.0, vEdge)*(0.35 + vFx.y*0.6)
        + vec3(1.0, 0.30, 0.03)*veta*(0.35 + vFx.y*2.4)
        + vec3(1.0, 0.56, 0.20)*quema*2.0;`);
  };
  MAT.customProgramCacheKey = () => 'obsidiana-jago';
  return MAT;
}
/* Grupo de hojas instanciadas. `paso(q, t, dt)` dirige cada pieza: q.pos, q.dir (eje de la hoja),
   q.giro (vuelta sobre su eje), q.largo (m), q.dis (0 entera · 1 deshecha), q.calor. */
export function hojas(sk, n, life, iniciar, paso, { astillas = false, mat = null, geos = null } = {}) {
  geometrias();
  const { ruido } = texturas(sk.g.renderer), src = geos || (astillas ? ASTILLAS : HOJAS);
  mat = mat || material(ruido);
  const g = new THREE.Group(), mallas = [];
  for (let v = 0; v < 3; v++) {
    const cap = Math.ceil(n / 3), geo = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'aEdge']) geo.setAttribute(k, src[v].attributes[k]);
    geo.setIndex(src[v].index);
    const fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    geo.setAttribute('aFx', fx);
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.frustumCulled = false; mallas.push({ m, fx }); g.add(m);
  }
  const Q = Array.from({ length: n }, (_, i) => { const q = { i, pos: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), giro: R(0, 6.3), largo: 1, dis: 0, calor: 0 }; iniciar(q); return q; });
  const o = new THREE.Object3D(), qa = new THREE.Quaternion();
  sk.vfx.add(g, life, (it, dt) => {
    for (const q of Q) {
      paso(q, it.t, dt);
      const { m, fx } = mallas[q.i % 3], k = (q.i / 3) | 0, ver = q.dis < 0.999 && q.largo > 0;
      o.position.copy(q.pos); o.quaternion.setFromUnitVectors(Z, q.dir); o.quaternion.multiply(qa.setFromAxisAngle(Z, q.giro));
      o.scale.setScalar(ver ? q.largo : 1e-5); o.updateMatrix(); m.setMatrixAt(k, o.matrix); fx.setXY(k, q.dis, q.calor);
    }
    for (const { m, fx } of mallas) { m.instanceMatrix.needsUpdate = true; fx.needsUpdate = true; }
    if (it.t >= life - 0.001) for (const { m } of mallas) { m.dispose(); m.geometry.dispose(); }
  });
}
// esquirlas de la misma obsidiana que saltan y caen
export function astillas(sk, at, dir, n, { v = 6, abre = 0.8, largo = 0.2, life = 0.7, sube = 1.1, mat = null, geos = null } = {}) {
  const suelo = terrainH(at.x, at.z);
  hojas(sk, MOVIL ? Math.ceil(n * 0.6) : n, life, (q) => {
    q.pos.copy(at);
    q.vel = new THREE.Vector3(dir.x + R(-abre, abre), R(0.1, sube), dir.z + R(-abre, abre)).normalize().multiplyScalar(R(v * 0.45, v * 1.25));
    q.dir.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(); q.eje = new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(); q.w = R(6, 18); q.l = R(0.5, 1.3) * largo;
  }, (q, t, dt) => {
    q.vel.y -= 13 * dt; q.pos.addScaledVector(q.vel, dt);
    if (q.pos.y < suelo + 0.05) { q.pos.y = suelo + 0.05; q.vel.multiplyScalar(0.3); q.vel.y = Math.abs(q.vel.y); q.w *= 0.4; }
    q.dir.applyAxisAngle(q.eje, q.w * dt);
    q.largo = q.l; q.dis = sat((t - life * 0.55) / (life * 0.45)); q.calor = 0.5 * (1 - sat(t / life));
  }, { astillas: true, mat, geos });
}

/* ---------- PARTÍCULAS: humo/polvo animado y chispas alargadas ---------- */
const PV = `
attribute vec3 iPos, iVel, iColor; attribute vec4 iData; uniform float uEstira;
varying vec2 vUv; varying vec3 vC; varying float vA, vF;
void main(){
  vUv = uv; vC = iColor; vA = iData.z; vF = iData.w;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0); vec2 c = position.xy;
  if (uEstira > 0.5) { vec2 d = (viewMatrix * vec4(iVel, 0.0)).xy; float l = length(d); d = l > 0.001 ? d/l : vec2(1.0, 0.0);
    mv.xy += d*c.x*(iData.x + min(l*0.05, 0.9)) + vec2(-d.y, d.x)*c.y*iData.x*0.6; }
  else { float s = sin(iData.y), k = cos(iData.y); mv.xy += mat2(k, s, -s, k)*c*iData.x; }
  gl_Position = projectionMatrix * mv;
}`;
const PH = `
uniform sampler2D uHumo; varying vec2 vUv; varying vec3 vC; varying float vA, vF;
vec4 cuadro(float f){ return texture2D(uHumo, (clamp(vUv, 0.02, 0.98) + vec2(mod(f, 4.0), floor(f/4.0)))*0.25); }
void main(){ float f = min(vF, 14.999); vec4 t = mix(cuadro(floor(f)), cuadro(floor(f) + 1.0), fract(f));
  float a = t.a*vA; if (a < 0.008) discard; gl_FragColor = vec4(vC*(0.45 + t.r*1.1), a); }`;
const PC = `
varying vec2 vUv; varying vec3 vC; varying float vA, vF;
void main(){ vec2 p = vUv*2.0 - 1.0; float g = exp(-(p.x*p.x*3.0 + p.y*p.y*9.0)); float n = exp(-(p.x*p.x*9.0 + p.y*p.y*50.0));
  gl_FragColor = vec4((vC*g + vec3(n))*vA, 1.0); }`;
export function particulas(sk, life) {
  const { humo } = texturas(sk.g.renderer);
  const g = new THREE.Group(); g.userData.own = false;
  const banco = (N, chispa) => {
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    const at = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
    const A = { pos: at('iPos', 3), vel: at('iVel', 3), col: at('iColor', 3), data: at('iData', 4) };
    geo.instanceCount = N;
    const mat = new THREE.ShaderMaterial({ uniforms: { uHumo: { value: humo }, uEstira: { value: chispa ? 1 : 0 } }, vertexShader: PV, fragmentShader: chispa ? PC : PH, transparent: true, depthWrite: false, blending: chispa ? THREE.AdditiveBlending : THREE.NormalBlending });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = chispa ? 8 : 5; m.userData.own = true; g.add(m);
    return { N, A, geo, mat, P: Array.from({ length: N }, () => ({ t: 1, life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() })), i: 0 };
  };
  const S = banco(MOVIL ? 90 : 170, false), C = banco(MOVIL ? 160 : 320, true);
  const F = banco(MOVIL ? 70 : 140, false);
  F.mat.blending = THREE.AdditiveBlending;
  let edad = 0;
  const nuevo = (B, pos, vel) => { const q = B.P[B.i]; B.i = (B.i + 1) % B.N; q.t = 0; q.p.copy(pos); q.v.copy(vel); return q; };
  const api = {
    vivo: () => !!g.parent && edad < life - 1.6,
    humo(pos, vel, { tam = 0.8, crece = 1.4, life: l = 0.6, color = 0x6a5a86, alfa = 0.8, sube = 0.4, freno = 3 } = {}) {
      const q = nuevo(S, pos, vel); Object.assign(q, { life: l, tam, crece, alfa, sube, freno, rot: R(0, 6.3), w: R(-1.2, 1.2), c: new THREE.Color(color) });
    },
    // lengua de fuego (o de energía): bocanada luminosa que sube y se deshace
    fuego(pos, vel, { tam = 0.6, crece = 0.9, life: l = 0.4, color = 0xff6a14, alfa = 0.9, sube = 1.6, freno = 2.5 } = {}) {
      const q = nuevo(F, pos, vel); Object.assign(q, { life: l, tam, crece, alfa, sube, freno, rot: R(0, 6.3), w: R(-2, 2), c: new THREE.Color(color) });
    },
    chispa(pos, vel, { tam = 0.07, life: l = 0.35, color = 0xffa050, grav = 9, freno = 2, k = 1.6 } = {}) {
      const q = nuevo(C, pos, vel); Object.assign(q, { life: l, tam, grav, freno, c: new THREE.Color(color).multiplyScalar(k) });
    },
  };
  sk.vfx.add(g, life, (it, dt) => {
    edad = it.t;
    for (const B of [S, C, F]) {
      const humoso = B !== C;
      for (let i = 0; i < B.N; i++) {
        const q = B.P[i];
        q.t += dt;
        if (q.t >= q.life) { B.A.data.setXYZW(i, 0, 0, 0, 0); continue; }
        const k = q.t / q.life;
        q.v.multiplyScalar(Math.exp(-q.freno * dt)); q.v.y += (humoso ? q.sube : -q.grav) * dt; q.p.addScaledVector(q.v, dt);
        B.A.pos.setXYZ(i, q.p.x, q.p.y, q.p.z); B.A.vel.setXYZ(i, q.v.x, q.v.y, q.v.z); B.A.col.setXYZ(i, q.c.r, q.c.g, q.c.b);
        if (humoso) { q.rot += q.w * dt; B.A.data.setXYZW(i, q.tam * (1 + q.crece * out3(k)), q.rot, q.alfa * sat(k * 8) * (1 - k * k), k * 15); }
        else B.A.data.setXYZW(i, q.tam * (1 - k * 0.5), 0, (1 - k) * (1 - k * 0.3), 0);
      }
      for (const a of Object.values(B.A)) a.needsUpdate = true;
    }
    if (it.t >= life - 0.001) for (const B of [S, C, F]) { B.geo.dispose(); B.mat.dispose(); }
  });
  return api;
}

/* ---------- ESTELA en dos capas: humo mineral y filamentos de energía ---------- */
// color sumado que además tapa parte del fondo según su alfa: no se lava contra cielo ni hierba
const CUBRE = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const EV = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const EH = `
${PAL}
uniform sampler2D uRuido; uniform float uT, uFade, uPow; varying vec2 vUv;
void main(){
  float e = vUv.x, y = vUv.y;
  float n = texture2D(uRuido, vec2(e*1.1 - uT*1.3, y*0.7)).r;
  float w = texture2D(uRuido, vec2(e*2.0 - uT*2.2, y*1.3 + n*0.8)).a;
  float a = smoothstep(e*0.7 - 0.04, e*0.7 + 0.3, w + (1.0 - e)*0.3)
          * smoothstep(0.02, 0.45, y + (n - 0.5)*0.4) * (1.0 - smoothstep(0.7, 1.0, y + (w - 0.5)*0.8))
          * pow(1.0 - e, 1.8) * uFade;
  vec3 c = mix(c_o, c_m, smoothstep(0.4, 0.75, w));
  gl_FragColor = vec4(c, a*0.95);
}`;
const EF = `
${PAL}
uniform sampler2D uRuido; uniform float uT, uFade, uPow; varying vec2 vUv;
void main(){
  float e = vUv.x, y = vUv.y;
  float warp = texture2D(uRuido, vec2(e*1.4 - uT*1.6, y*0.6)).a - 0.5;
  float h1 = texture2D(uRuido, vec2(e*0.35 - uT*1.4, (y + warp*0.45)*2.6)).g;
  float h2 = texture2D(uRuido, vec2(e*0.6 - uT*2.3, (y - warp*0.3)*4.3 + 0.4)).g;
  float hebras = (pow(h1, 6.0)*1.5 + pow(h2, 8.0)) * smoothstep(0.1, 0.55, y) * (1.0 - smoothstep(0.93, 1.0, y));
  float filo = exp(-pow((y - 0.88 + warp*0.3)*20.0, 2.0)) * smoothstep(0.3, 0.65, texture2D(uRuido, vec2(e*2.6 - uT*3.1, 0.2)).r);
  float vida = pow(1.0 - e, 2.2) * uFade;
  vec3 c = mix(c_a, c_f, smoothstep(0.62, 0.92, y));
  vec3 luz = c*(hebras*1.7 + filo*1.3) + c_b*filo*(1.0 - smoothstep(0.0, 0.25, e))*0.9;
  gl_FragColor = vec4(luz*vida*uPow, clamp(max(hebras, filo)*vida*0.8, 0.0, 1.0));
}`;
// `ab(t, a, b)` rellena los dos bordes en el instante t; devuelve false cuando ya no emite.
// Con `centro(c)` los bordes se interpolan girando alrededor de él: arcos redondos, no tramos rectos.
export function estela(sk, dur, ab, { vida = 0.2, poder = 1, humo = true, centro = null, pal = OBSIDIANA } = {}) {
  const { ruido } = texturas(sk.g.renderer);
  const MAX = 96, SUB = 7;
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 2 * 3), uv = new Float32Array(MAX * 2 * 2), idx = [];
  for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const uniforms = { uRuido: { value: ruido }, uT: { value: R(0, 3) }, uFade: { value: 1 }, uPow: { value: poder }, ...uPal(pal) };
  const g = new THREE.Group(), mats = [];
  const capa = (frag, mezcla, order) => { const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: EV, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...mezcla }); const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.userData.own = true; g.add(m); mats.push(mat); };
  if (humo) capa(EH, { blending: THREE.NormalBlending }, 6);
  capa(EF, CUBRE, 7);
  const hist = [], total = dur + vida, t0 = uniforms.uT.value;
  const CR = (p0, p1, p2, p3, t, o) => { for (const k of ['x', 'y', 'z']) o[k] = 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t); return o; };
  const ta = new THREE.Vector3(), tb = new THREE.Vector3(), c = new THREE.Vector3();
  // radio interpolado entre las dos muestras: la curva no corta por dentro
  const redondea = (o, q1, q2, u) => { if (!centro) return; const r = q1.distanceTo(c) * (1 - u) + q2.distanceTo(c) * u; o.sub(c).setLength(r).add(c); };
  sk.vfx.add(g, total, (it) => {
    const t = it.t;
    if (centro) centro(c);
    if (t < dur) { const a = new THREE.Vector3(), b = new THREE.Vector3(); if (ab(t, a, b)) hist.unshift({ t, a, b }); }
    while (hist.length && t - hist[hist.length - 1].t > vida) hist.pop();
    let n = 0;
    for (let i = 0; i < hist.length - 1 && n < MAX; i++) {
      const p0 = hist[Math.max(0, i - 1)], p1 = hist[i], p2 = hist[i + 1], p3 = hist[Math.min(hist.length - 1, i + 2)];
      for (let s = 0; s < SUB && n < MAX; s++) {
        const u = s / SUB, age = sat((t - (p1.t + (p2.t - p1.t) * u)) / vida);
        CR(p0.a, p1.a, p2.a, p3.a, u, ta); CR(p0.b, p1.b, p2.b, p3.b, u, tb);
        redondea(ta, p1.a, p2.a, u); redondea(tb, p1.b, p2.b, u);
        ta.lerp(tb, age * age * 0.85 + 0.1 * age); // la cola se afila: media luna, no cuña
        pos.set([ta.x, ta.y, ta.z, tb.x, tb.y, tb.z], n * 6); uv.set([age, 0, age, 1], n * 4); n++;
      }
    }
    geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
    uniforms.uT.value = t0 + t; uniforms.uFade.value = t < dur ? 1 : sat(1 - (t - dur) / vida);
    if (t >= total - 0.001) geo.dispose();
  });
}

/* ---------- TAJO EN MEDIA LUNA: arco diseñado, grueso en el centro y afilado en las puntas ---------- */
const TC = `
${PAL}
uniform sampler2D uRuido; uniform float uT, uFade; varying vec2 vUv;
void main(){
  float e = vUv.x, y = vUv.y;            // e: 0 cabeza, 1 cola · y: 0 borde interior, 1 filo
  vec4 n = texture2D(uRuido, vec2(e*1.5 - uT*1.1, y*0.8));
  vec4 m = texture2D(uRuido, vec2(e*3.2 - uT*1.9 + n.r*0.5, y*1.7));
  // cuerpo mineral: placas oscuras con aristas violeta, deshilachado por dentro y en la cola
  float hilo = smoothstep(0.18, 0.62, y + (n.a - 0.5)*0.9 - e*0.45);
  float resto = smoothstep(e*e*0.9 - 0.15, e*e*0.9 + 0.12, m.a);
  float a = hilo * resto * (1.0 - smoothstep(0.9, 1.0, y)) * uFade;
  float arista = smoothstep(0.09, 0.0, m.b);
  vec3 c = mix(c_o, c_m, smoothstep(0.35, 0.8, n.r + y*0.25));
  c += c_a*arista*(1.0 - e)*0.8;
  gl_FragColor = vec4(c, a*0.96);
}`;
const TL = `
${PAL}
uniform sampler2D uRuido; uniform float uT, uFade; varying vec2 vUv;
void main(){
  float e = vUv.x, y = vUv.y;
  float warp = texture2D(uRuido, vec2(e*1.7 - uT*1.5, y*0.6)).a - 0.5;
  float h1 = texture2D(uRuido, vec2(e*0.45 - uT*1.3, (y + warp*0.5)*2.4)).g;
  float h2 = texture2D(uRuido, vec2(e*0.8 - uT*2.2, (y - warp*0.35)*4.6 + 0.3)).g;
  float hebras = (pow(h1, 6.0)*1.3 + pow(h2, 8.0)) * smoothstep(0.15, 0.6, y) * (1.0 - smoothstep(0.92, 1.0, y));
  float roto = texture2D(uRuido, vec2(e*3.0 - uT*2.8, 0.2)).r;
  float filo = exp(-pow((y - 0.86 + warp*0.14)*13.0, 2.0)) * smoothstep(e*0.55, e*0.55 + 0.2, roto + 0.12);
  float blanco = exp(-pow((y - 0.86 + warp*0.14)*34.0, 2.0)) * (1.0 - smoothstep(0.05, 0.6, e));
  float cola = 1.0 - smoothstep(0.55, 1.0, e);
  vec3 c = c_a*hebras*1.6 + mix(c_f, c_f2, e)*filo*1.7 + c_b*blanco*1.3;
  float luz = cola*uFade;
  gl_FragColor = vec4(c*luz, clamp((filo + blanco + hebras*0.6)*luz, 0.0, 0.95));
}`;
/* `forma(s, punto, ancho)`: punto central del arco (s 0..1) y vector a lo ancho (hacia el filo).
   La cabeza recorre el arco en `barrido` segundos y la cola la alcanza deshaciéndose. */
export function tajoArco(sk, forma, { barrido = 0.14, resto = 0.2, grosor = 0.8, retraso = 0, alAvanzar = null, pal = OBSIDIANA, cuerpo = true, orden = 6 } = {}) {
  const { ruido } = texturas(sk.g.renderer);
  const N = 64, geo = new THREE.BufferGeometry(), pos = new Float32Array((N + 1) * 2 * 3), uv = new Float32Array((N + 1) * 2 * 2), idx = [];
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.setDrawRange(0, 0);
  const uniforms = { uRuido: { value: ruido }, uT: { value: R(0, 3) }, uFade: { value: 1 }, ...uPal(pal) };
  const g = new THREE.Group();
  const capa = (frag, mezcla, order) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: EV, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...mezcla })); m.frustumCulled = false; m.renderOrder = order; m.userData.own = true; g.add(m); };
  if (cuerpo) capa(TC, { blending: THREE.NormalBlending }, orden);
  capa(TL, CUBRE, orden + 1);
  const total = retraso + barrido + resto, t0 = uniforms.uT.value;
  const p = new THREE.Vector3(), w = new THREE.Vector3();
  sk.vfx.add(g, total, (it, dt) => {
    const t = it.t - retraso;
    uniforms.uT.value = t0 + it.t;
    if (t <= 0) return;
    const cabeza = 1 - Math.pow(1 - sat(t / barrido), 2.2);
    const cola = Math.pow(sat((t - barrido * 0.45) / (barrido * 0.55 + resto)), 1.3);
    uniforms.uFade.value = 1 - sat((t - barrido - resto * 0.35) / (resto * 0.65));
    const largo = Math.max(0.001, cabeza - cola);
    for (let i = 0; i <= N; i++) {
      const u = i / N, s = cola + largo * u; // u: 0 cola, 1 cabeza
      forma(s, p, w);
      const media = grosor * Math.pow(Math.sin(Math.PI * Math.min(0.995, Math.pow(u, 1.35) * 0.97 + 0.01)), 0.85);
      pos.set([p.x - w.x * media * 0.8, p.y - w.y * media * 0.8, p.z - w.z * media * 0.8, p.x + w.x * media * 0.2, p.y + w.y * media * 0.2, p.z + w.z * media * 0.2], i * 6);
      uv.set([1 - u, 0, 1 - u, 1], i * 4);
    }
    geo.setDrawRange(0, N * 6);
    geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
    if (alAvanzar && t < barrido) { forma(cabeza, p, w); alAvanzar(p, dt); }
    if (it.t >= total - 0.001) geo.dispose();
  });
}

/* ---------- ENERGÍA ADHERIDA a la katana (de la empuñadura más allá de la punta) ---------- */
const AF = `
uniform sampler2D uRuido; uniform float uT, uFade; varying vec2 vUv;
void main(){
  float s = vUv.x, y = vUv.y*2.0 - 1.0;
  float n = texture2D(uRuido, vec2(s*1.6 - uT*2.4, uT*0.3)).a - 0.5;
  float m = texture2D(uRuido, vec2(s*2.8 - uT*3.6, y*0.35 + n)).g;
  float perfil = sin(3.14159*clamp(s*0.92 + 0.04, 0.0, 1.0));
  float d = abs(y + n*0.9*perfil);
  float llama = exp(-d*d*9.0/(perfil*perfil + 0.05)) * pow(m, 3.0)*2.2;
  float nucleo = exp(-pow((y + n*0.35)*13.0, 2.0)) * 0.8;
  float otra = exp(-pow((y - n*1.3*perfil)*16.0, 2.0)) * m;
  vec3 c = vec3(0.42, 0.14, 1.0)*llama + vec3(1.0, 0.75, 0.95)*nucleo + vec3(1.0, 0.38, 0.06)*otra;
  gl_FragColor = vec4(c*perfil*uFade, clamp((llama + nucleo + otra)*perfil*uFade*0.6, 0.0, 1.0));
}`;
export function aura(sk, dur, ejes, { ancho = 0.42 } = {}) {
  const { ruido } = texturas(sk.g.renderer);
  const geo = new THREE.PlaneGeometry(1, 1, 20, 1), base = geo.attributes.position.array.slice();
  const uniforms = { uRuido: { value: ruido }, uT: { value: 0 }, uFade: { value: 0 } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: EV, fragmentShader: AF, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...CUBRE }));
  m.frustumCulled = false; m.renderOrder = 7; m.userData.own = true;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), lado = new THREE.Vector3(), p = new THREE.Vector3();
  sk.vfx.add(m, dur, (it) => {
    const ok = ejes(a, b);
    uniforms.uT.value = it.t; uniforms.uFade.value = ok ? sat(it.t / 0.12) * sat((dur - it.t) / 0.1) : 0;
    if (ok) {
      d.subVectors(b, a); lado.subVectors(sk.g.camera.position, a).cross(d).normalize();
      const at = geo.attributes.position;
      for (let i = 0; i < at.count; i++) { const s = base[i * 3] + 0.5, y = base[i * 3 + 1] * 2; p.copy(a).addScaledVector(d, s).addScaledVector(lado, y * ancho * 0.5); at.setXYZ(i, p.x, p.y, p.z); }
      at.needsUpdate = true;
    }
    if (it.t >= dur - 0.001) geo.dispose();
  });
}

/* ---------- LÁMINAS que miran a la cámara: marca de corte y fogonazo ---------- */
const LV = `uniform float uTam, uRot; varying vec2 vUv;
void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); float s = sin(uRot), c = cos(uRot);
  mv.xy += mat2(c, s, -s, c)*position.xy*uTam; mv.z += 0.6; gl_Position = projectionMatrix * mv; }`;
const CORTE = `
${PAL}
uniform sampler2D uRuido; uniform float uK; varying vec2 vUv;
void main(){
  vec2 p = vUv*2.0 - 1.0;
  float n = texture2D(uRuido, vec2(p.x*0.9, p.y*0.4) + 0.2).a - 0.5;
  float y = p.y - 0.22*p.x*p.x + 0.07 + n*0.07;
  float w = 0.055*pow(max(0.0, 1.0 - p.x*p.x), 1.4)*(1.0 - uK*0.6);
  float cabeza = smoothstep(0.0, 0.2, uK*3.2 - (p.x + 1.0)*0.5);
  float nucleo = smoothstep(w, w*0.2, abs(y)), halo = exp(-pow(y/(w*3.5 + 0.001), 2.0))*0.55;
  float hebra = pow(texture2D(uRuido, vec2(p.x*0.5 - uK, y*3.0)).g, 5.0)*exp(-y*y*30.0)*(1.0 - p.x*p.x);
  float fin = 1.0 - smoothstep(0.4, 1.0, uK);
  vec3 c = c_b*nucleo*1.6 + mix(c_a, c_f, step(y, 0.0))*(halo + hebra*1.5);
  float m = cabeza*fin*smoothstep(1.0, 0.8, abs(p.x));
  gl_FragColor = vec4(c*m, clamp((nucleo + halo + hebra)*m, 0.0, 0.9));
}`;
const FOGO = `
${PAL}
uniform sampler2D uRuido; uniform float uK; varying vec2 vUv;
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.y, p.x)/6.28318;
  float n = texture2D(uRuido, vec2(a*3.0, r*0.35 - uK*0.5)).g;
  float lenguas = pow(n, 4.0)*exp(-r*2.6)*2.2*smoothstep(uK*0.5, uK*0.5 + 0.2, r + 0.1);
  float c0 = exp(-r*r*22.0);
  vec3 c = c_b*c0*1.5 + mix(c_f, c_a, smoothstep(0.1, 0.55, r))*lenguas;
  float m = (1.0 - uK)*(1.0 - uK)*smoothstep(1.0, 0.6, r);
  gl_FragColor = vec4(c*m, clamp((c0 + lenguas)*m*0.6, 0.0, 0.8));
}`;
let QUAD = null;
export function lamina(sk, at, tam, life, frag, rot, crece, pal = OBSIDIANA) {
  const { ruido } = texturas(sk.g.renderer);
  QUAD = QUAD || new THREE.PlaneGeometry(1, 1);
  const uniforms = { uRuido: { value: ruido }, uK: { value: 0 }, uTam: { value: tam }, uRot: { value: rot }, ...uPal(pal) };
  const m = new THREE.Mesh(QUAD, new THREE.ShaderMaterial({ uniforms, vertexShader: LV, fragmentShader: frag, transparent: true, depthWrite: false, ...CUBRE }));
  m.position.copy(at); m.frustumCulled = false; m.renderOrder = 9; m.userData.own = true;
  sk.vfx.add(m, life, (it) => { const k = it.t / life; uniforms.uK.value = k; uniforms.uTam.value = tam * (1 + crece * out3(k)); });
}
export const corte = (sk, at, tam, rot, life = 0.26, pal) => lamina(sk, at, tam, life, CORTE, rot, 0.25, pal);
export const fogonazo = (sk, at, tam, life = 0.2, pal) => lamina(sk, at, tam, life, FOGO, R(0, 6.3), 0.7, pal);

/* ---------- GRIETAS ramificadas sobre el terreno, al rojo y enfriándose ---------- */
const GF = `
${PAL}
uniform sampler2D uRuido; uniform float uK, uArc, uEsc; varying vec2 vUv;
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.x, p.y);
  vec4 w = texture2D(uRuido, p*0.7 + 0.31);
  vec2 q = p*uEsc + (vec2(w.r, w.a) - 0.5)*0.22;
  float c1 = texture2D(uRuido, q*0.5).b, c2 = texture2D(uRuido, q*1.25 + 0.4).b;
  float borde = r + (w.r - 0.5)*0.55;
  float frente = smoothstep(uK*1.25, uK*1.25 - 0.3, borde);
  float zona = frente*smoothstep(uArc + 0.35, uArc - 0.25, abs(a) + (w.a - 0.5)*0.6)*smoothstep(1.0, 0.75, r);
  float g = max(smoothstep(0.11*(1.0 - r*0.8), 0.0, c1), smoothstep(0.06, 0.0, c2)*smoothstep(0.7, 0.2, r)*0.7)*zona;
  float calor = 1.0 - smoothstep(0.5, 0.95, uK);
  vec3 luz = mix(c_m*2.0, mix(c_f2, c_f, g*g), calor)*g*(0.45 + calor*1.3);
  float fin = 1.0 - smoothstep(0.7, 1.0, uK);
  float sombra = max(g*0.9, zona*0.28*w.g*(1.0 - r));
  gl_FragColor = vec4(luz*fin, sombra*fin);
}`;
export function grietas(sk, x, z, facing, radio, arco, life = 0.9, pal = OBSIDIANA) {
  const { ruido } = texturas(sk.g.renderer);
  const geo = new THREE.PlaneGeometry(radio * 2, radio * 2, 16, 16); geo.rotateX(-Math.PI / 2);
  const c = Math.cos(facing), s = Math.sin(facing), p = geo.attributes.position, uv = geo.attributes.uv, y0 = terrainH(x, z);
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), lz = p.getZ(i), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
    p.setY(i, Math.max(-0.8, Math.min(0.8, terrainH(wx, wz) - y0)));
    uv.setXY(i, lx / (radio * 2) + 0.5, lz / (radio * 2) + 0.5); // v = 1 hacia delante
  }
  const uniforms = { uRuido: { value: ruido }, uK: { value: 0 }, uArc: { value: arco }, uEsc: { value: Math.max(0.55, radio * 0.22) }, ...uPal(pal) };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: EV, fragmentShader: GF, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  m.position.set(x, y0 + 0.07, z); m.rotation.y = facing; m.renderOrder = 4; m.userData.own = true;
  sk.vfx.add(m, life, (it) => { const k = it.t / life; uniforms.uK.value = out3(k * 1.9) * 0.6 + k * 0.4; if (it.t >= life - 0.001) geo.dispose(); });
}

export { material as materialObsidiana };
