/* GEODA (Jaglion) — solo el aspecto. Reutiliza la malla y las texturas de roca.glb: se deforma en una silueta
   irregular con estratos y protuberancias, se le abren cavidades y dentro crecen cristales minerales.
   La física (rodar, velocidad, golpes) sigue en RockSkill; aquí solo se sabe además por dónde apoya en el suelo. */
import * as THREE from 'three';
import { propModel } from './props.js';

const TAU = Math.PI * 2;
const sat = (v) => Math.min(1, Math.max(0, v));
const suave = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function azar(s) { return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k);
  const c = (a, b, d) => hash(i + a, j + b, k + d), l = THREE.MathUtils.lerp;
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

// cavidades: dirección, apertura (rad) y profundidad (en radios)
const HUECOS = [
  [V(0.55, 0.45, 0.70), 0.50, 0.30], [V(-0.85, 0.05, 0.25), 0.42, 0.27], [V(0.20, -0.55, -0.80), 0.46, 0.28],
  [V(-0.15, 0.90, -0.40), 0.36, 0.23], [V(0.90, -0.30, -0.30), 0.34, 0.22], [V(-0.35, -0.70, 0.62), 0.32, 0.2],
].map(([d, a, p]) => ({ d: d.normalize(), a, p }));
// bultos grandes que rompen la esfera
const BULTOS = [[V(1, 0.2, 0), 0.19], [V(-0.4, 0.6, 0.7), 0.16], [V(0, -0.2, -1), 0.14], [V(-0.5, -0.6, -0.5), 0.17], [V(0.3, 1, 0.2), -0.09], [V(-0.7, 0.3, -0.6), -0.07], [V(0.2, -1, 0.3), -0.08]].map(([d, h]) => ({ d: d.normalize(), h }));

// radio y cuánto de cavidad hay en la dirección n (con el borde quebrado)
function relieve(n) {
  let r = 0.97, cav = 0, borde = 0;
  for (const b of BULTOS) r += b.h * 0.22 * Math.pow(Math.max(0, n.dot(b.d)), 5); // apenas se nota: la geoda es redonda
  const n1 = ruido(n.x * 2.4 + 3, n.y * 2.4, n.z * 2.4), n2 = ruido(n.x * 5.5, n.y * 5.5 + 9, n.z * 5.5);
  r += n1 * 0.022 + Math.max(0, n2) * 0.016;
  const capa = (n.y * 0.8 + n.x * 0.3 + n1 * 0.18) * 5.5; // estratos: escalones geológicos
  r += (suave(0.35, 0.65, capa - Math.floor(capa)) - 0.5) * 0.018;
  r += (1 - Math.abs(ruido(n.x * 4, n.y * 4, n.z * 4 + 5))) ** 6 * -0.022; // fracturas
  for (const h of HUECOS) {
    const ang = Math.acos(THREE.MathUtils.clamp(n.dot(h.d), -1, 1)) * (1 + 0.32 * ruido(n.x * 9, n.y * 9, n.z * 9));
    const dentro = 1 - suave(h.a * 0.55, h.a, ang);
    if (dentro > 0) { r -= h.p * dentro; cav = Math.max(cav, dentro); }
    const labio = Math.exp(-(((ang - h.a * 1.05) / (h.a * 0.18)) ** 2));
    r += 0.022 * labio; borde = Math.max(borde, labio);
  }
  return { r, cav, borde };
}

function corteza(src) {
  const g0 = src.geometry, p0 = g0.attributes.position, n = p0.count;
  const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), cav = new Float32Array(n * 2), v = new THREE.Vector3();
  src.updateWorldMatrix(true, false);
  for (let i = 0; i < n; i++) v.fromBufferAttribute(p0, i).applyMatrix4(src.matrixWorld).toArray(pos, i * 3);
  const c = new THREE.Box3().setFromArray(pos).getCenter(new THREE.Vector3());
  let media = 0;
  for (let i = 0; i < n; i++) media += v.fromArray(pos, i * 3).sub(c).length();
  media /= n;
  for (let i = 0; i < n; i++) {
    v.fromArray(pos, i * 3).sub(c).divideScalar(media);
    const rel = v.length(), dir = v.clone().divideScalar(rel || 1), R = relieve(dir);
    dir.multiplyScalar(R.r * (1 + (rel - 1) * 0.25 * (1 - 0.6 * R.cav))).toArray(pos, i * 3); // conserva el grano del original
    cav[i * 2] = R.cav; cav[i * 2 + 1] = R.borde;
    uv[i * 2] = g0.attributes.uv.getX(i); uv[i * 2 + 1] = g0.attributes.uv.getY(i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aCav', new THREE.BufferAttribute(cav, 2));
  g.setIndex(Array.from(g0.index.array));
  g.computeVertexNormals();
  // las costuras de la textura duplican vértices: se igualan sus normales para que no se vea la junta
  const nor = g.attributes.normal, suma = new Map(), clave = (i) => `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`;
  for (let i = 0; i < n; i++) { const k = clave(i), s = suma.get(k) || [0, 0, 0]; s[0] += nor.getX(i); s[1] += nor.getY(i); s[2] += nor.getZ(i); suma.set(k, s); }
  for (let i = 0; i < n; i++) { v.fromArray(suma.get(clave(i))).normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
  g.computeBoundingSphere();
  return g;
}

/* piedra volcánica y mineral sobre las texturas originales: estratos gris-carbón-marrón, grietas y sombra en los huecos */
function matCorteza(sm, U) {
  const m = new THREE.MeshStandardMaterial({ map: sm.map, normalMap: sm.normalMap, roughnessMap: sm.roughnessMap, roughness: 1, metalness: 0 });
  if (sm.normalScale) m.normalScale.copy(sm.normalScale).multiplyScalar(1.5);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCav; varying vec2 vCav; varying vec3 vGP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCav = aCav; vGP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uPulso, uT; varying vec2 vCav; varying vec3 vGP;
      float gH(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float gN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(gH(i), gH(i+vec3(1,0,0)), f.x), mix(gH(i+vec3(0,1,0)), gH(i+vec3(1,1,0)), f.x), f.y),
                   mix(mix(gH(i+vec3(0,0,1)), gH(i+vec3(1,0,1)), f.x), mix(gH(i+vec3(0,1,1)), gH(i+vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float lum = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11));
        float n1 = gN(vGP*2.3), n2 = gN(vGP*7.0), grano = gN(vGP*24.0);
        float capa = fract((vGP.y*0.8 + vGP.x*0.3 + n1*0.3) * 2.75);
        vec3 roca = mix(vec3(0.055,0.051,0.050), vec3(0.145,0.134,0.128), n1);            // carbón → gris oscuro
        roca = mix(roca, vec3(0.168,0.098,0.052), smoothstep(0.45,0.85,n2) * 0.9);       // marrón mineral
        roca = mix(roca, vec3(0.215,0.195,0.170), smoothstep(0.0,0.06,capa) * (1.0 - smoothstep(0.1,0.17,capa)) * 0.75); // veta clara del estrato
        roca *= (0.55 + 2.6*lum) * (0.82 + 0.36*grano);
        float grieta = 1.0 - smoothstep(0.0, 0.028, abs(gN(vGP*3.4+7.0) - 0.5));
        roca *= 1.0 - 0.6*grieta;
        float hueco = smoothstep(0.05, 0.6, vCav.x);
        roca = mix(roca, roca*vec3(0.45,0.3,0.25), hueco);                                // sombra propia de la cavidad
        roca = mix(roca, vec3(0.30,0.26,0.22), vCav.y * (0.25 + 0.5*n2));                  // canto roto, más claro
        diffuseColor.rgb = roca;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(0.72 + 0.35*n2 - 0.45*vCav.x, 0.3, 1.0);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float late = 0.75 + 0.25*sin(uT*2.6 + vGP.y*5.0 + vGP.x*3.0);
        float fondo = smoothstep(0.55, 1.0, vCav.x);
        float veta = grieta * smoothstep(0.0, 0.25, max(vCav.y, vCav.x)) * (1.0 - fondo);
        totalEmissiveRadiance += (vec3(0.8,0.26,0.02)*fondo*(0.08 + 0.5*n2*n2) + vec3(1.0,0.55,0.12)*veta*0.55) * late * uPulso;`);
  };
  m.customProgramCacheKey = () => 'geoda';
  return m;
}

/* racimos de cristales (prismas hexagonales irregulares con punta) en el fondo de cada cavidad */
function cristales(geo) {
  const r = azar(7), pos = [], col = [];
  const base = new THREE.Color(0x3a1a04), medio = new THREE.Color(0xd8901c), punta = new THREE.Color(0xfff0b8);
  const tri = (a, ca, b, cb, c, cc) => { pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); for (const k of [ca, cb, cc]) col.push(k.r, k.g, k.b); };
  const prisma = (p, eje, l, g) => {
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), eje), giro = r() * TAU;
    const aro = (h, k) => Array.from({ length: 6 }, (_, i) => { const a = giro + (i / 6) * TAU, rr = g * k * (0.85 + 0.3 * r()); return V(Math.cos(a) * rr, h, Math.sin(a) * rr).applyQuaternion(q).add(p); });
    const A = aro(0, 1), B = aro(l * 0.72, 0.86), T = V((r() - 0.5) * g * 0.5, l, (r() - 0.5) * g * 0.5).applyQuaternion(q).add(p);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; tri(A[i], base, A[j], base, B[j], medio.clone().multiplyScalar(0.6 + 0.85 * ((i * 0.381) % 1))); tri(A[i], base, B[j], medio.clone().multiplyScalar(0.6 + 0.85 * ((i * 0.381) % 1)), B[i], medio.clone().multiplyScalar(0.6 + 0.85 * ((i * 0.381) % 1))); tri(B[i], medio.clone().multiplyScalar(0.6 + 0.85 * ((i * 0.381) % 1)), B[j], medio.clone().multiplyScalar(0.6 + 0.85 * ((i * 0.381) % 1)), T, punta.clone().multiplyScalar(0.55 + 0.6 * ((i * 0.618) % 1))); }
  };
  const P = geo.attributes.position, v = new THREE.Vector3();
  const sup = (dir) => { let mejor = -2, rad = 0.7; for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i); const l = v.length(), d = v.dot(dir) / l; if (d > mejor) { mejor = d; rad = l; } } return rad; };
  for (const h of HUECOS) {
    const lado = V(h.d.y, h.d.z, h.d.x).cross(h.d).normalize(), otro = h.d.clone().cross(lado);
    const n = Math.round(h.a * 30);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, s = Math.sqrt(r()) * Math.sin(h.a * 0.62), dir = h.d.clone().addScaledVector(lado, Math.cos(a) * s).addScaledVector(otro, Math.sin(a) * s).normalize();
      const fondo = sup(dir), eje = h.d.clone().multiplyScalar(0.7).addScaledVector(dir.clone().sub(h.d), 1.6).add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.55)).normalize();
      const l = h.p * (0.45 + r() * 0.75) * (i < 2 ? 1.6 : 1);
      prisma(dir.multiplyScalar(fondo - 0.035), eje, l, 0.022 + l * 0.17);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

// puntos más salientes en muchas direcciones: con ellos se calcula dónde apoya la roca en cada giro
function apoyos(geo) {
  const P = geo.attributes.position, set = new Set(), v = new THREE.Vector3(), n = 220;
  for (let k = 0; k < n; k++) {
    const y = 1 - (2 * (k + 0.5)) / n, s = Math.sqrt(1 - y * y), a = k * 2.39996, d = V(Math.cos(a) * s, y, Math.sin(a) * s);
    let m = -1e9, im = 0;
    for (let i = 0; i < P.count; i++) { const q = v.fromBufferAttribute(P, i).dot(d); if (q > m) { m = q; im = i; } }
    set.add(im);
  }
  return [...set].map((i) => new THREE.Vector3().fromBufferAttribute(P, i));
}

let CACHE = null;
export function crearGeoda() {
  if (!CACHE) {
    const real = propModel('roca');
    if (!real) return null;
    let src = null;
    real.updateMatrixWorld(true);
    real.traverse((o) => { if (o.isMesh && !src) src = o; });
    const U = { uPulso: { value: 1 }, uT: { value: 0 } };
    const geo = corteza(src);
    const mat = matCorteza(src.material, U);
    const matC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.2, flatShading: true, emissive: 0xa85408, emissiveIntensity: 0.4 });
    const astilla = new THREE.IcosahedronGeometry(1, 1), a = astilla.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); v.multiplyScalar(0.75 + 0.55 * Math.abs(ruido(v.x * 2.3, v.y * 2.3, v.z * 2.3 + 4))); a.setXYZ(i, v.x, v.y * 0.75, v.z); }
    astilla.computeVertexNormals();
    const matA = new THREE.MeshStandardMaterial({ map: src.material.map, color: 0x6a605a, roughness: 0.95, flatShading: true });
    CACHE = { geo, mat, matC, gc: cristales(geo), apoyo: apoyos(geo), U, astilla, matA };
  }
  const C = CACHE, group = new THREE.Group();
  for (const [g, m] of [[C.geo, C.mat], [C.gc, C.matC]]) { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; group.add(o); }
  const _v = new THREE.Vector3();
  return {
    group, astilla: C.astilla, matAstilla: C.matA, huecos: HUECOS,
    pulso(t, k) { C.U.uT.value = t; C.U.uPulso.value = k; C.matC.emissiveIntensity = 0.2 + 0.35 * k * (0.8 + 0.2 * Math.sin(t * 2.6)); },
    // distancia del centro al punto más bajo (en las unidades del grupo) con el giro, la escala y la inclinación actuales
    apoyo(giro, escala, inclina) { let m = 0; for (const p of C.apoyo) { _v.copy(p).applyQuaternion(giro).multiply(escala).applyEuler(inclina); if (-_v.y > m) m = -_v.y; } return m; },
  };
}
