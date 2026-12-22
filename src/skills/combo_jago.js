/* ======================================================================
   JAGLION — COMBO CINEMATOGRÁFICO DE OBSIDIANA
   1.º COLMILLO   tajo diagonal con estela que sigue la hoja
   2.º REVÉS      giro completo, estela ancha y esquirlas que salen del arco
   3.º TORMENTA   convoca cristales, forma una hoja gigante prolongando la
                  katana, la descarga y la dispara en cuchillas minerales
   Daño, alcance, ángulo, empuje, coste y recarga: los de siempre
   (hitArc con los mismos valores); solo se aplican en el fotograma de
   contacto. No cambia modelo, cámara ni controles.
   ====================================================================== */
import * as THREE from 'three';
import { cristal } from './obsidiana_tk.js';
import { glintSprite } from './impactfx.js';
import { react } from './remates.js';
import { rnd, TAU } from './attack.js';
import { ease, lerp, V } from './base.js';
import { terrainH } from '../terrain.js';

const sat = (v) => Math.min(1, Math.max(0, v));
const out3 = (k) => 1 - Math.pow(1 - sat(k), 3);
const back = (k) => { const s = 1.4, t = k - 1; return t * t * ((s + 1) * t + s) + 1; };
const MOVIL = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/* ---------- COREOGRAFÍA: tronco, cabeza, brazo libre y piernas ----------
   Se suma DESPUÉS de la animación y de la capa del arma, con giros suaves
   (sin estirar ni escalar huesos). Si nadie la manda, vuelve a cero sola. */
const KEYS = ['twist', 'lean', 'side', 'head', 'off', 'offF', 'legF', 'legB', 'knee'];
function cuerpo(model) {
  let B = model.__combo;
  if (!B) B = model.__combo = { v: Object.fromEntries(KEYS.map((k) => [k, 0])), live: 0 };
  if (model.armFx !== B.wrap) {
    const base = model.armFx;
    B.wrap = (bones, dt, t, fx) => {
      if (base) base(bones, dt, t, fx);
      const v = B.v;
      if (B.live > 0) B.live -= dt; else for (const k of KEYS) v[k] *= Math.exp(-10 * dt);
      if (!KEYS.some((k) => Math.abs(v[k]) > 0.003)) return;
      fx.rot(bones.spine, 0, 1, 0, v.twist * 0.55); fx.rot(bones.chest, 0, 1, 0, v.twist * 0.45);
      fx.rot(bones.spine, 1, 0, 0, v.lean * 0.6); fx.rot(bones.chest, 1, 0, 0, v.lean * 0.4);
      fx.rot(bones.spine, 0, 0, 1, v.side);
      fx.rot(bones.head, 0, 1, 0, -v.twist * 0.6); fx.rot(bones.head, 1, 0, 0, v.head - v.lean * 0.4);
      fx.rot(bones.upper_arm_L, 0, 0, 1, -v.off); fx.rot(bones.upper_arm_L, 1, 0, 0, -v.off * 0.4); fx.rot(bones.forearm_L, 1, 0, 0, -v.offF);
      fx.rot(bones.thigh_L, 1, 0, 0, -v.legF); fx.rot(bones.shin_L, 1, 0, 0, v.legF * 0.8 + v.knee);
      fx.rot(bones.thigh_R, 1, 0, 0, v.legB - v.knee * 0.5); fx.rot(bones.shin_R, 1, 0, 0, v.knee);
    };
    model.armFx = B.wrap;
  }
  return B;
}
// envuelve una etapa del arma para que además mueva el cuerpo
function con(sk, st, to) {
  const e0 = st.enter, t0 = st.tick;
  let from;
  st.enter = () => { const B = cuerpo(sk.p.model); from = { ...B.v }; if (e0) e0(); };
  st.tick = (dt, k) => {
    if (t0) t0(dt, k);
    const B = cuerpo(sk.p.model), e = ease(sat(k * 1.15));
    B.live = 0.1;
    for (const key of KEYS) B.v[key] = lerp(from[key], to[key] || 0, e);
  };
  return st;
}

/* ---------- ESTELA con volumen que sigue la hoja real ---------- */
const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FRAG = `
uniform float uT, uFade, uPow; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float age = vUv.x, y = vUv.y;                     // age: 0 = junto a la hoja · y: 0 empuñadura, 1 punta
  float nz = n(vec2(age*9.0 - uT*7.0, y*5.0))*0.65 + n(vec2(age*23.0 - uT*13.0, y*13.0))*0.35;
  float vida = smoothstep(age*1.05 - 0.15, age*1.05 + 0.1, nz + (1.0-age)*0.55);   // se deshace en jirones
  float cuerpo = smoothstep(0.0, 0.5, y) * (1.0 - smoothstep(0.94, 1.0, y));
  float filo = smoothstep(0.82, 0.92, y) * (1.0 - smoothstep(0.93, 0.99, y));
  float vetas = pow(max(0.0, 1.0 - abs(n(vec2(age*14.0 - uT*5.0, y*9.0)) - 0.5)*7.0), 2.0);
  float a = cuerpo * vida * (1.0 - age*age) * uFade;
  vec3 piedra = mix(vec3(0.015,0.008,0.035), vec3(0.20,0.06,0.42), y*nz*1.4);
  vec3 lava = mix(vec3(1.0,0.22,0.02), vec3(1.0,0.82,0.45), filo*(1.0-age));
  vec3 luz = lava * filo * 1.35 * uPow + vec3(0.62,0.32,1.0) * vetas * 0.9 + vec3(1.0,0.4,0.05) * vetas * y * (1.0-age);
  gl_FragColor = vec4(piedra * a * 0.82 + luz * a, a * 0.78);
}`;
function estela(sk, dur, { ancho = 1, poder = 1, vida = 0.2 } = {}) {
  const MAX = 64, SUB = 4;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(MAX * 2 * 3), uv = new Float32Array(MAX * 2 * 2), idx = [];
  for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uFade: { value: 1 }, uPow: { value: poder } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.renderOrder = 6; m.userData.own = true;
  const hist = [], total = dur + vida;
  const grip = new THREE.Vector3();
  const CR = (a, b, c, d, t, o) => { for (const k of ['x', 'y', 'z']) { const p0 = a[k], p1 = b[k], p2 = c[k], p3 = d[k]; o[k] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); } return o; };
  const ta = new THREE.Vector3(), tb = new THREE.Vector3();
  sk.vfx.add(m, total, (it) => {
    const t = it.t, W = sk.W, pt = W && W.cur && W.cur.parts[0];
    if (t < dur && pt) {
      const tip = W.partTip(0); pt.holder.getWorldPosition(grip);
      const dir = tip.clone().sub(grip);
      hist.unshift({ t, a: grip.clone().addScaledVector(dir, 0.25), b: grip.clone().addScaledVector(dir, 1 + 0.75 * ancho) });
    }
    while (hist.length && t - hist[hist.length - 1].t > vida) hist.pop();
    let n = 0;
    for (let i = 0; i < hist.length - 1 && n < MAX; i++) {
      const p0 = hist[Math.max(0, i - 1)], p1 = hist[i], p2 = hist[i + 1], p3 = hist[Math.min(hist.length - 1, i + 2)];
      for (let s = 0; s < SUB && n < MAX; s++) {
        const u = s / SUB, age = sat((t - lerp(p1.t, p2.t, u)) / vida);
        CR(p0.a, p1.a, p2.a, p3.a, u, ta); CR(p0.b, p1.b, p2.b, p3.b, u, tb);
        pos.set([ta.x, ta.y, ta.z, tb.x, tb.y, tb.z], n * 6); uv.set([age, 0, age, 1], n * 4); n++;
      }
    }
    geo.setDrawRange(0, Math.max(0, n - 1) * 6);
    geo.attributes.position.needsUpdate = true; geo.attributes.uv.needsUpdate = true;
    mat.uniforms.uT.value = t; mat.uniforms.uFade.value = t < dur ? 1 : sat(1 - (t - dur) / vida);
    if (t >= total - 0.001) { geo.dispose(); mat.dispose(); }
  });
}

/* ---------- CRISTALES de obsidiana (los mismos de su telequinesis) ---------- */
let GEO = null, MAT = null, HALO = null, COLA = null, GCOLA = null;
function materiales() {
  if (GEO) return;
  GEO = cristal();
  MAT = new THREE.MeshStandardMaterial({ color: 0x241c3a, emissive: 0x2a0c5c, emissiveIntensity: 0.55, roughness: 0.14, metalness: 0.7, vertexColors: true, flatShading: true });
  HALO = new THREE.MeshBasicMaterial({ color: 0xb266ff, transparent: true, opacity: 0.6, side: THREE.BackSide, depthWrite: false });
  GCOLA = new THREE.ConeGeometry(1, 1, 6, 1, true); GCOLA.rotateX(-Math.PI / 2); GCOLA.translate(0, 0, -0.5);
  COLA = new THREE.MeshBasicMaterial({ color: 0x9a4cff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
}
// enjambre: cada pieza tiene un guion `f(q, t, dt)` que devuelve su escala (0 = no se ve)
function enjambre(sk, n, life, init, f) {
  materiales();
  const g = new THREE.Group(); g.userData.own = false;
  const mk = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; g.add(m); return m; };
  const body = mk(GEO, MAT), halo = mk(GEO, HALO), tail = mk(GCOLA, COLA);
  const Q = Array.from({ length: n }, (_, i) => { const q = { i, pos: new THREE.Vector3(), prev: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), eje: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), giro: rnd(4, 11), tam: rnd(0.065, 0.15), cola: 0, visto: false }; init(q); return q; });
  const o = new THREE.Object3D(), d = new THREE.Vector3(), qa = new THREE.Quaternion();
  sk.vfx.add(g, life, (it, dt) => {
    for (const q of Q) {
      q.cola = 0;
      const s = f(q, it.t, dt);
      d.subVectors(q.pos, q.prev); const paso = d.length(), vel = paso / Math.max(dt, 1e-3);
      if (s > 0 && q.visto && vel > 5) { q.q.setFromUnitVectors(Z, d.divideScalar(paso)); q.cola = Math.min(2.6, vel * 0.07); }
      else if (s > 0) q.q.multiply(qa.setFromAxisAngle(q.eje, q.giro * dt * (q.quieto ? 0.15 : 1)));
      q.prev.copy(q.pos); q.visto = s > 0;
      o.position.copy(q.pos); o.quaternion.copy(q.q);
      o.scale.setScalar(s + 1e-5); o.updateMatrix(); body.setMatrixAt(q.i, o.matrix);
      o.scale.setScalar(s * 1.16 + 1e-5); o.updateMatrix(); halo.setMatrixAt(q.i, o.matrix);
      const c = q.cola > 0 && s > 0 ? s * 0.4 : 0; o.scale.set(c + 1e-5, c + 1e-5, q.cola + 1e-5); o.updateMatrix(); tail.setMatrixAt(q.i, o.matrix);
    }
    body.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true;
    if (it.t >= life - 0.001) { body.dispose(); halo.dispose(); tail.dispose(); }
  });
}
// esquirlas que saltan desde un punto, en una dirección, y caen
function esquirlas(sk, at, dir, n, { v = 6, abre = 0.8, tam = 1, life = 0.7 } = {}) {
  const suelo = terrainH(at.x, at.z);
  enjambre(sk, n, life, (q) => {
    q.pos.copy(at); q.prev.copy(at);
    q.vel.set(dir.x + rnd(-abre, abre), rnd(0.15, 1.1), dir.z + rnd(-abre, abre)).normalize().multiplyScalar(rnd(v * 0.5, v * 1.3));
    q.tam *= tam;
  }, (q, t, dt) => {
    q.vel.y -= 13 * dt; q.pos.addScaledVector(q.vel, dt);
    if (q.pos.y < suelo + 0.08) { q.pos.y = suelo + 0.08; q.vel.multiplyScalar(0.35); q.vel.y = Math.abs(q.vel.y); }
    return q.tam * 0.85 * sat((life - t) / (life * 0.35));
  });
}

/* ---------- IMPACTO: estallido en estrella y abanico de grietas ---------- */
function destello(sk, at, tam, color = 0xffb070, life = 0.18) {
  const s = glintSprite(color);
  s.visible = true; s.position.copy(at); s.userData.own = true; s.material.depthTest = false; s.renderOrder = 9;
  sk.vfx.add(s, life, (it) => { const k = it.t / life; s.scale.setScalar(tam * (0.5 + out3(k))); s.material.opacity = (1 - k) * (1 - k); s.material.rotation = k * 0.9; if (it.t >= life - 0.001) s.material.dispose(); });
}
const FRAGS = `
uniform float uK, uArc; varying vec2 vUv;
float h(float x){ return fract(sin(x*91.7)*43758.5); }
float n(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i+1.0), f*f*(3.0-2.0*f)); }
void main(){
  vec2 p = vUv*2.0 - 1.0; float r = length(p), a = atan(p.x, p.y);   // a = 0 hacia delante
  float abre = 1.0 - smoothstep(uArc*0.7, uArc, abs(a));
  float borde = uK*0.95 + (n(a*9.0) - 0.5)*0.22 + (n(a*31.0) - 0.5)*0.08;
  float frente = smoothstep(borde - 0.16, borde, r) * (1.0 - smoothstep(borde, borde + 0.035, r));
  float grieta = 0.0;
  for (int i = 0; i < 7; i++) { float g = -uArc + (float(i) + 0.5)*uArc*2.0/7.0; float z = (n(r*11.0 + float(i)*7.0) - 0.5)*0.22;
    grieta = max(grieta, 1.0 - smoothstep(0.0, 0.03*(1.1 - r), abs(a - g - z)*r)); }
  grieta *= step(r, borde) * smoothstep(0.05, 0.2, r);
  float fin = 1.0 - smoothstep(0.45, 1.0, uK);
  float al = (frente*0.85 + grieta) * abre * fin;
  vec3 c = mix(vec3(1.0,0.28,0.02), vec3(1.0,0.85,0.5), frente*grieta) + vec3(0.35,0.1,0.8)*frente;
  float quemado = step(r, borde) * abre * fin * 0.3 * (1.0 - r);
  gl_FragColor = vec4(c*al*1.05, min(1.0, al*0.55 + quemado));
}`;
function grietas(sk, x, z, facing, radio, arco, life = 0.9) {
  const geo = new THREE.PlaneGeometry(radio * 2, radio * 2, 14, 14); geo.rotateX(-Math.PI / 2); geo.rotateY(Math.PI);
  const c = Math.cos(facing), s = Math.sin(facing), p = geo.attributes.position, y0 = terrainH(x, z);
  for (let i = 0; i < p.count; i++) { const lx = p.getX(i), lz = p.getZ(i), wx = x + lx * c + lz * s, wz = z - lx * s + lz * c; p.setY(i, Math.max(-0.8, Math.min(0.8, terrainH(wx, wz) - y0))); }
  // tras girar el plano, el «delante» de la textura (v=1) queda hacia +z local
  const mat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uArc: { value: arco } }, vertexShader: VERT, fragmentShader: FRAGS.replace('atan(p.x, p.y)', 'atan(-p.x, -p.y)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y0 + 0.07, z); m.rotation.y = facing; m.renderOrder = 4; m.userData.own = true;
  sk.vfx.add(m, life, (it) => { const k = it.t / life; mat.uniforms.uK.value = out3(k * 1.8) * 0.55 + k * 0.45; if (it.t >= life - 0.001) { geo.dispose(); mat.dispose(); } });
}

/* ====================================================================== */
/*  El combo                                                               */
/* ====================================================================== */
export function installComboJago(KatanaSkill) {
  KatanaSkill.prototype.build = function () {
    const sk = this, d = this.def, extra = this.drawn ? 0.1 : 0;
    const ctx = () => ({ g: sk.g, p: sk.p, vfx: sk.vfx });
    let hecho = false;
    // golpe en el fotograma de contacto: mismo hitArc que antes (alcance, ángulo, daño y empuje)
    const golpe = (rango, arco, dmg, fuerza, alTocar) => {
      if (hecho) return 0;
      hecho = true;
      return sk.hitArc(rango, arco, dmg, fuerza, alTocar);
    };
    const choque = (t, k, reaccion) => {
      sk.impactAt(t, k);
      const at = V(t.pos.x, t.pos.y + (t.heavy ? t.S.height * 0.45 : 0.85), t.pos.z), f = sk.fwd;
      destello(sk, at, 1.5 * k, 0xffa860);
      destello(sk, at, 0.9 * k, 0xc090ff, 0.26);
      esquirlas(sk, at, f, Math.round((MOVIL ? 7 : 12) * k), { v: 6 * k, abre: 0.7, tam: 0.75 });
      for (let i = 0; i < 5; i++) sk.g.fx.ember(at.x + rnd(-0.3, 0.3), at.y, at.z + rnd(-0.3, 0.3), 1.2);
      react(ctx(), t, reaccion);
    };
    const tajo = (paso) => () => {
      const arco = d.arcDeg;
      const n = golpe(d.range, arco, d.damage * sk.mul, d.force, (t) => choque(t, paso ? 1.15 : 0.85, paso ? { height: 0.55, spin: -0.6, dur: 0.45 } : { height: 0.18, dur: 0.3 }));
      const f = sk.fwd, p = sk.p, tip = sk.tipPos();
      // esquirlas desprendidas del filo, siguiendo el recorrido del arma
      esquirlas(sk, tip.clone(), V(f.x + f.z * (paso ? -0.8 : 0.8), 0, f.z - f.x * (paso ? -0.8 : 0.8)), MOVIL ? (paso ? 12 : 6) : (paso ? 22 : 10), { v: paso ? 8 : 5.5, abre: 0.45, tam: paso ? 1 : 0.7 });
      if (paso) grietas(sk, p.pos.x + f.x * 0.6, p.pos.z + f.z * 0.6, p.facing, d.range * 0.95, 1.15, 0.6);
      if (n) { sk.shake(paso ? 0.16 : 0.1); sk.g.chase.fovKick = Math.max(sk.g.chase.fovKick || 0, 2); sk.g.slowT = Math.max(sk.g.slowT || 0, paso ? 0.05 : 0.03); }
    };
    // etapa de corte: estela desde el inicio y contacto a mitad del recorrido
    const corte = (nombre, dur, brazo, giro, paso, estiloEstela) => {
      const hacer = tajo(paso);
      return sk.stage(nombre, dur, brazo, { ...giro, easeFn: back,
        enter: () => { hecho = false; sk.W.swing(d.swing + 0.16); sk.sfx('snap'); estela(sk, dur * 1.25, estiloEstela); },
        tick: (dt, k) => { sk.lunge(2.2 * (1 - k), dt); if (k >= 0.45) hacer(); },
        exit: hacer });
    };

    if (this.step === 0) return [
      con(sk, sk.stage('guardia', d.prep + 0.05 + extra, { x: -2.3, y: -0.8, f: -0.7, w: 0.4, r: 1.0 }, { spin: -0.45, rx: -0.04 }), { twist: -0.45, lean: -0.1, side: 0.08, off: 0.5, offF: 0.7, legF: 0.3, knee: 0.15 }),
      con(sk, corte('tajo', d.swing + 0.04, { x: -0.55, y: 1.25, f: -0.15, w: -0.4, r: 1.0 }, { spin: 0.7, rx: 0.18 }, 0, { ancho: 1.1, poder: 1.1, vida: 0.2 }), { twist: 0.55, lean: 0.3, side: -0.1, off: 0.95, offF: 0.2, legF: 0.55, legB: 0.3, knee: 0.2, head: 0.06 }),
      sk.recover(d.recover),
    ];

    if (this.step === 1) return [
      con(sk, sk.stage('giro', 0.13 + extra, { x: -1.3, y: 1.3, f: -0.9, w: 0, r: 0.3 }, { spin: 0.95, dy: -0.07, sy: 0.96 }), { twist: 0.75, lean: 0.12, off: 0.2, offF: 1.1, legB: 0.35, knee: 0.45 }),
      con(sk, corte('reves', d.swing + 0.05, { x: -1.45, y: -1.35, f: -0.1, w: 0.35, r: 0.3 }, { spin: -1.35, dy: 0.04, sy: 1.02 }, 1, { ancho: 1.2, poder: 0.9, vida: 0.2 }), { twist: -0.85, lean: 0.12, side: 0.12, off: 1.25, offF: 0.1, legF: 0.6, legB: 0.45, knee: 0.15 }),
      sk.recover(d.recover + 0.04),
    ];

    /* ---------- 3.º TORMENTA DE OBSIDIANA ---------- */
    const N = MOVIL ? 46 : 74, HOJA = MOVIL ? 30 : 48;
    const CONVOCA = 0.28, ALZA = 0.12, CAE = 0.12; // contacto hacia los 0,47 s
    const contacto = CONVOCA + extra + ALZA + CAE * 0.55;
    let T = 0, golpeT = -1, blancos = [];
    const mano = new THREE.Vector3(), punta = new THREE.Vector3(), eje = new THREE.Vector3(), lado = new THREE.Vector3();
    // se desvanece solo lo que queda bastante por delante de Jaglion, hacia la cámara (la cámara no se toca)
    const pecho = new THREE.Vector3();
    const lejos = (at) => { const c = sk.g.chase.camera.position; pecho.copy(sk.p.pos); pecho.y += 1; return sat((c.distanceTo(at) - (c.distanceTo(pecho) - 2.6)) / 1.6); };
    const arrancar = () => {
      T = 0; golpeT = -1;
      sk.sfx('warp'); sk.sfx('rumble');
      const p = sk.p;
      enjambre(sk, N, contacto + 1.15, (q) => {
        const a = rnd(0, TAU), r = rnd(1.1, 3.2);
        q.ang = a; q.rad = r; q.alto = rnd(0.25, 2.2); q.nace = rnd(0, 0.08);
        q.base = V(p.pos.x + Math.sin(a) * r, 0, p.pos.z + Math.cos(a) * r); q.base.y = terrainH(q.base.x, q.base.z);
        q.pos.copy(q.base); q.prev.copy(q.base);
        q.enHoja = q.i < HOJA;
        if (q.enHoja) { q.u = q.i / HOJA; q.off = rnd(-1, 1); q.tam = lerp(0.19, 0.1, q.u) * rnd(0.85, 1.25); }
      }, (q, t, dt) => {
        if (t < q.nace) return 0;
        const sube = out3((t - q.nace) / 0.14);
        // A) brotan del suelo y orbitan cerrándose alrededor de Jaglion
        const giro = q.ang + t * t * 12 + t * 3, r = lerp(q.rad, 1.35, sat((t - 0.08) / (CONVOCA - 0.06)));
        const orb = V(p.pos.x + Math.sin(giro) * r, lerp(q.base.y, p.pos.y + q.alto, sube), p.pos.z + Math.cos(giro) * r);
        let k = 0;
        if (golpeT < 0) {
          // B) se ordenan prolongando la katana: una hoja gigante de cristales que sigue el arma
          k = q.enHoja ? ease(sat((t - (CONVOCA - 0.15) - q.u * 0.06) / 0.13)) : 0;
          if (k > 0) {
            const ancho = Math.sin(Math.min(1, q.u * 1.15 + 0.08) * Math.PI) * 0.4;
            const dest = V(mano.x, mano.y, mano.z).addScaledVector(eje, 0.8 + q.u * 2.1).addScaledVector(lado, q.off * ancho);
            q.pos.lerpVectors(orb, dest, k);
            q.quieto = k > 0.9;
            if (q.quieto) { q.q.setFromUnitVectors(Z, eje); q.visto = false; }
          } else q.pos.copy(orb);
          // pequeños al orbitar (no tapan a Jaglion) y se desvanecen si se acercan a la cámara
          return q.tam * (q.enHoja ? lerp(0.6, 1, k) : 0.6) * sat((t - q.nace) / 0.08) * lejos(q.pos);
        }
        // C) contacto: la hoja se rompe en cuchillas que salen disparadas
        if (!q.disparo) {
          q.disparo = true; q.quieto = false;
          const f = sk.fwd;
          const obj = blancos.length && q.i % 3 !== 0 ? blancos[q.i % blancos.length] : null;
          if (obj) q.vel.set(obj.pos.x - q.pos.x + rnd(-0.4, 0.4), obj.pos.y + rnd(0.3, 1.4) - q.pos.y, obj.pos.z - q.pos.z + rnd(-0.4, 0.4)).normalize().multiplyScalar(rnd(17, 24));
          else q.vel.set(f.x + rnd(-0.55, 0.55), rnd(-0.05, 0.55), f.z + rnd(-0.55, 0.55)).normalize().multiplyScalar(rnd(9, 19));
          q.fin = golpeT + rnd(0.28, 0.75);
        }
        q.vel.y -= (t - golpeT > 0.18 ? 14 : 2) * dt; q.vel.multiplyScalar(Math.pow(0.35, dt));
        q.pos.addScaledVector(q.vel, dt);
        const g = terrainH(q.pos.x, q.pos.z) + 0.06;
        if (q.pos.y < g) { q.pos.y = g; q.vel.multiplyScalar(Math.pow(0.001, dt)); q.vel.y = 0; }
        return q.tam * sat((q.fin - t) / 0.2) * lejos(q.pos);
      });
      // reloj propio del remate y eje vivo de la katana (la hoja de cristales va unida a él)
      sk.vfx.add(new THREE.Group(), contacto + 0.6, (it) => {
        T = it.t;
        const W = sk.W, pt = W && W.cur && W.cur.parts[0];
        if (!pt || golpeT >= 0) return;
        pt.holder.getWorldPosition(mano); punta.copy(W.partTip(0));
        eje.subVectors(punta, mano).normalize();
        lado.crossVectors(eje, UP); if (lado.lengthSq() < 0.01) lado.crossVectors(eje, V(sk.fwd.x, 0, sk.fwd.z)); lado.normalize();
        if (T < CONVOCA && Math.random() < 0.9) { const a = rnd(0, TAU); sk.vfx.bolt(punta.clone(), V(p.pos.x + Math.sin(a) * rnd(1, 2.2), p.pos.y + rnd(0.1, 1.4), p.pos.z + Math.cos(a) * rnd(1, 2.2)), { color: 0xa860ff, life: 0.07, jag: 0.16, segs: 7 }); }
        if (T < CONVOCA && Math.random() < 0.6) sk.g.fx.dustPuff(p.pos.x + rnd(-2, 2), p.pos.y + 0.05, p.pos.z + rnd(-2, 2), 0.9);
      });
      grietas(sk, p.pos.x, p.pos.z, p.facing, 3, 3.2, CONVOCA + 0.35);
    };
    const impacto = () => {
      if (hecho) return;
      const p = sk.p, f = sk.fwd;
      blancos = [...sk.combat.inCone(p.pos.x, p.pos.z, p.facing, 40 * Math.PI / 180, d.range * 2.4)].filter((t) => !t.dead && !t.prop);
      const n = golpe(d.range * 1.4, 40, d.damage * sk.mul, d.force * 1.6, (t) => choque(t, 1.7, { height: 1.7, spin: 2.6, dur: 0.95 }));
      golpeT = T;
      const x = p.pos.x + f.x * d.range, z = p.pos.z + f.z * d.range, y = terrainH(x, z);
      const at = V(x, y + 0.6, z);
      destello(sk, at, 5, 0xffc080, 0.22);
      destello(sk, at, 3.2, 0xb070ff, 0.4);
      grietas(sk, p.pos.x + f.x * 0.7, p.pos.z + f.z * 0.7, p.facing, d.range * 2.3, 0.85, 1.25);
      esquirlas(sk, V(x, y + 0.2, z), f, MOVIL ? 20 : 36, { v: 11, abre: 0.9, tam: 1.25, life: 1.05 });
      for (let i = 0; i < 18; i++) sk.g.fx.ember(x + rnd(-1.2, 1.2), y + rnd(0.1, 0.8), z + rnd(-1.2, 1.2), 1.6);
      for (let i = 0; i < 10; i++) sk.g.fx.dustPuff(x + rnd(-1.5, 1.5), y + 0.15, z + rnd(-1.5, 1.5), 1.6);
      sk.sfx('boom'); sk.sfx('crack');
      sk.shake(n ? 0.3 : 0.18);
      sk.g.chase.fovKick = Math.max(sk.g.chase.fovKick || 0, 5);
      sk.g.slowT = Math.max(sk.g.slowT || 0, 0.12); // parón del remate
    };
    return [
      con(sk, sk.stage('convocar', CONVOCA + extra, { x: -0.35, y: -1.15, f: -1.25, w: 0.2, r: 0.9 }, { spin: -0.75, rx: 0.12, dy: -0.16, sy: 0.92, enter: () => { hecho = false; sk.lock(true); arrancar(); } }), { twist: -0.7, lean: 0.3, off: 1.1, offF: 0.9, legF: 0.75, legB: 0.45, knee: 0.75, head: 0.18 }),
      con(sk, sk.stage('alzar', ALZA, { x: -2.85, y: -0.15, f: -0.5, w: 0.1, r: 0.6 }, { spin: -0.2, rx: -0.3, dy: 0.55, sy: 1.06, easeFn: out3 }), { twist: -0.25, lean: -0.45, off: 1.35, offF: 0.5, legF: 0.5, legB: -0.15, knee: 0.9, head: -0.25 }),
      con(sk, sk.stage('descarga', CAE, { x: -0.45, y: 0.35, f: -0.05, w: -0.35, r: 0.8 }, { spin: 0.25, rx: 0.34, dy: -0.12, sy: 0.93, easeFn: (k) => k * k,
        enter: () => { sk.W.swing(0.35); sk.sfx('snap'); estela(sk, CAE + 0.08, { ancho: 1.35, poder: 1.05, vida: 0.24 }); },
        tick: (dt, k) => { sk.lunge(6 * (1 - k), dt); if (k >= 0.55) impacto(); }, exit: impacto }), { twist: 0.35, lean: 0.65, off: 0.6, offF: 0.2, legF: 0.85, legB: 0.55, knee: 0.55, head: -0.2 }),
      con(sk, sk.stage('asentar', 0.07, { x: -0.5, y: 0.4, f: -0.15, w: -0.3, r: 0.8 }, { spin: 0.25, rx: 0.26, dy: -0.12, sy: 0.94, exit: () => sk.lock(false) }), { twist: 0.3, lean: 0.5, off: 0.55, legF: 0.8, legB: 0.5, knee: 0.55 }),
      con(sk, sk.recover(d.recover), {}),
    ];
  };
}
