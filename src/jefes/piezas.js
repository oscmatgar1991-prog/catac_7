import * as THREE from 'three';

// PIEZAS VISUALES de los jefes: marcas del suelo, cúpulas y columnas de energía, estelas, rayos gruesos,
// escombros y púas que brotan. Solo dibujo: ninguna tiene colisión ni hace daño.

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const COMUN = /* glsl */ `
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.13) * 0.3 + n(p * 4.37) * 0.15; }`;

/* ---------- marcas en el suelo ---------- */
export const MARCA = { grietas: 0, circulo: 1, mancha: 2, ondas: 3, choque: 4, espiral: 5, tierra: 6 };
const MARCA_F = /* glsl */ `
uniform float uT, uK, uA, uSem, uTipo;
uniform vec3 uC0, uC1;
varying vec2 vQ;
${COMUN}
vec2 vor(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = vec2(h(i + g), h(i + g + 19.7)); float d = length(g + o - f);
    if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  return vec2(a, b); }
void main() {
  float r = length(vQ), ang = atan(vQ.y, vQ.x);
  if (r > 1.0) discard;
  int tipo = int(uTipo + 0.5);
  float a = 0.0;
  vec3 col = uC0;
  if (tipo == 0) { // grietas que avanzan desde el centro, con lava o hielo dentro
    vec2 q = vQ * 3.4 + uSem; q += (vec2(fbm(q * 1.7), fbm(q * 1.7 + 5.0)) - 0.5) * 0.7;
    vec2 v = vor(q); float borde = v.y - v.x;
    float frente = smoothstep(uK * 3.2 + 0.05, uK * 3.2 - 0.25, r);
    float hueco = smoothstep(0.13 * (1.1 - r), 0.0, borde);
    float halo = smoothstep(0.34, 0.0, borde) * (1.0 - r);
    float late = 0.75 + 0.25 * sin(uT * 7.0 - r * 9.0);
    col = mix(vec3(0.015), uC0 * 1.8 * late, smoothstep(0.07, 0.0, borde)) + uC1 * halo * 0.5;
    a = max(hueco, halo * 0.55) * frente * smoothstep(1.0, 0.65, r);
  } else if (tipo == 1) { // círculo ritual: aros, radios y signos girando
    float giro = uT * 0.7;
    float aros = smoothstep(0.018, 0.0, abs(r - 0.96)) + smoothstep(0.012, 0.0, abs(r - 0.84)) + smoothstep(0.012, 0.0, abs(r - 0.46)) + smoothstep(0.008, 0.0, abs(r - 0.4));
    float s = (ang + giro) / 6.28318 * 18.0; vec2 c = vec2(fract(s) - 0.5, (r - 0.9) * 16.0);
    float signo = step(abs(c.x), 0.3) * step(abs(c.y), 0.7) * step(0.5, h(floor(vec2(c.x * 5.0, c.y * 3.0)) + floor(s) * 7.0 + uSem));
    float tri = 0.0;
    for (int k = 0; k < 2; k++) { float g = (k == 0 ? -giro : -giro + 1.047); float m = mod(ang + g, 2.0944) - 1.0472; tri += smoothstep(0.012, 0.0, abs(r * cos(m) - 0.42)) * step(r, 0.84); }
    float radios = smoothstep(0.012, 0.0, abs(sin((ang - giro * 0.5) * 6.0)) * r) * step(0.46, r) * step(r, 0.84);
    a = min(1.0, aros + signo * 0.9 + tri + radios * 0.6) + smoothstep(1.0, 0.2, r) * 0.1;
    a *= smoothstep(uK * 1.4, uK * 1.4 - 0.3, r);
    col = mix(uC0, uC1, smoothstep(0.4, 1.0, r)) * 1.7;
  } else if (tipo == 2) { // quemadura, escarcha o charco: mancha irregular con borde encendido
    float m = fbm(vQ * 4.0 + uSem), lim = r + (m - 0.5) * 0.65;
    float cuerpo = smoothstep(0.92, 0.55, lim);
    float borde = smoothstep(0.09, 0.0, abs(lim - 0.78)) * (1.0 - uK * 0.75);
    col = mix(uC1 * (0.5 + m), uC0 * 2.0, borde);
    a = max(cuerpo * (0.5 + 0.4 * m), borde);
  } else if (tipo == 3) { // ondas de agua o de presión
    float w = sin((r * 9.0 - uT * 4.0) * 3.14159 + fbm(vQ * 5.0 + uT) * 3.0);
    a = smoothstep(0.55, 1.0, w) * smoothstep(1.0, 0.5, r) * smoothstep(0.05, 0.3, r) + smoothstep(0.62, 0.95, fbm(vQ * 7.0 - uT * 0.6)) * smoothstep(1.0, 0.2, r) * 0.6;
    col = mix(uC1, uC0, smoothstep(0.5, 1.0, w)) * 1.2;
  } else if (tipo == 4) { // frente de choque que se abre, con cola desgarrada
    float f = 1.0 - (1.0 - uK) * (1.0 - uK) * (1.0 - uK);
    float m = fbm(vec2(ang * 7.0 + uSem, r * 6.0 - uT * 3.0));
    float d = f - r;
    float cresta = smoothstep(0.045, 0.0, abs(d));
    float cola = smoothstep(0.34, 0.0, d) * step(0.0, d) * smoothstep(0.35, 0.8, m);
    col = mix(uC1, uC0, cresta) * (1.2 + cresta * 1.6);
    a = max(cresta, cola * 0.75) * (1.0 - uK * uK);
  } else if (tipo == 6) { // tierra partida: fisuras oscuras, labios de suelo levantado y terrones; nada brilla
    vec2 q = vQ * 3.0 + uSem; q += (vec2(fbm(q * 1.9), fbm(q * 1.9 + 5.0)) - 0.5) * 0.9;
    vec2 v = vor(q); float borde = v.y - v.x;
    float frente = smoothstep(uK * 3.2 + 0.05, uK * 3.2 - 0.25, r);
    float fisura = smoothstep(0.17 * (1.15 - r), 0.0, borde);
    float labio = smoothstep(0.36, 0.14, borde) * (1.0 - fisura) * (1.0 - r);
    float grano = fbm(vQ * 22.0 + uSem);
    col = mix(uC0 * (0.75 + grano * 0.6), uC1 * 0.3, fisura);
    a = max(fisura, max(labio * 0.85, smoothstep(0.62, 0.8, grano) * (1.0 - r) * 0.8)) * frente * smoothstep(1.0, 0.65, r);
  } else { // remolino de brazos
    float s = sin(ang * 5.0 - r * 11.0 + uT * 5.0 + fbm(vQ * 4.0) * 2.5);
    a = smoothstep(0.25, 1.0, s) * smoothstep(1.0, 0.6, r) * smoothstep(0.02, 0.3, r);
    col = mix(uC1, uC0, smoothstep(0.6, 1.0, s)) * 1.5;
  }
  gl_FragColor = vec4(col, a * uA);
}`;
const PLANO = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
export function marca(tipo, c0, c1, { aditiva = true } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uA: { value: 1 }, uSem: { value: rnd(0, 40) }, uTipo: { value: tipo }, uC0: { value: new THREE.Color(c0) }, uC1: { value: new THREE.Color(c1) } },
    vertexShader: 'varying vec2 vQ; void main(){ vQ = vec2(position.x, -position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: MARCA_F,
    transparent: true, depthWrite: false, blending: aditiva ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  const m = new THREE.Mesh(PLANO, mat);
  m.renderOrder = aditiva ? 5 : 2;
  return m;
}

/* ---------- cúpula de choque y columna de energía ---------- */
const CUPULA = new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, Math.PI / 2);
const COLUMNA = new THREE.CylinderGeometry(1, 1, 1, 32, 8, true).translate(0, 0.5, 0);
const VOL_V = `varying vec3 vN, vV; varying vec2 vUv; varying vec3 vL;
void main(){ vUv = uv; vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
function volumen(geo, frag, c0, c1) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uA: { value: 1 }, uSem: { value: rnd(0, 40) }, uC0: { value: new THREE.Color(c0) }, uC1: { value: new THREE.Color(c1) } },
    vertexShader: VOL_V, fragmentShader: `uniform float uT, uA, uSem; uniform vec3 uC0, uC1; varying vec3 vN, vV, vL; varying vec2 vUv;\n${COMUN}\n${frag}`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, // mezcla normal: sobre fondos claros conserva el color
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 18;
  return m;
}
export const cupula = (c0, c1) => volumen(CUPULA, `void main(){
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float m = fbm(vec2(atan(vL.z, vL.x) * 5.0 + uSem, vL.y * 6.0 - uT * 4.0));
  float base = smoothstep(0.3, 0.0, vL.y);
  float a = (f * (0.55 + m) + base * smoothstep(0.35, 0.8, m)) * uA;
  gl_FragColor = vec4(mix(uC1, uC0, f * f) * 1.25, min(0.85, a)); }`, c0, c1);
export const columna = (c0, c1) => volumen(COLUMNA, `void main(){
  float ang = vUv.x * 6.28318;
  float m = fbm(vec2(cos(ang) * 3.0 + sin(ang) * 2.0 + uSem, vUv.y * 4.0 - uT * 3.6));
  float borde = pow(abs(dot(normalize(vN), normalize(vV))), 1.4);
  float a = smoothstep(0.28, 0.78, m + (1.0 - vUv.y) * 0.35 - 0.2) * smoothstep(1.0, 0.35, vUv.y) * smoothstep(0.0, 0.06, vUv.y) * (0.35 + borde) * uA;
  gl_FragColor = vec4(mix(uC1, uC0, smoothstep(0.55, 0.9, m)) * 1.35, min(0.9, a * 1.3)); }`, c0, c1);

/* ---------- estela: cinta que sigue a un hueso o a un punto ---------- */
export class Estela {
  constructor(color, { n = 18, ancho = 0.5, vida = 0.28 } = {}) {
    this.n = n; this.ancho = ancho; this.vida = vida;
    this.puntos = [];
    this.pos = new Float32Array(n * 2 * 3);
    this.col = new Float32Array(n * 2 * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.color = new THREE.Color(color).multiplyScalar(1.8);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 19;
    this.t = 0;
  }
  update(dt, p, camara) {
    this.t += dt;
    if (p) {
      const u = this.puntos[0];
      if (u && u.p.distanceToSquared(p) > 36) this.puntos.length = 0; // salto brusco (reaparición): no se une
      this.puntos.unshift({ p: p.clone(), t: this.t });
    }
    while (this.puntos.length && (this.puntos.length > this.n || this.t - this.puntos[this.puntos.length - 1].t > this.vida)) this.puntos.pop();
    const L = this.puntos.length;
    this.mesh.visible = L > 1;
    if (L < 2) return;
    const d = _d, v = _v, lado = _l;
    for (let i = 0; i < this.n; i++) {
      const j = Math.min(i, L - 1), a = this.puntos[j].p, b = this.puntos[Math.min(j + 1, L - 1)].p, c = this.puntos[Math.max(j - 1, 0)].p;
      d.subVectors(c, b); v.subVectors(camara.position, a); lado.crossVectors(d, v);
      if (lado.lengthSq() < 1e-8) lado.set(0, 1, 0);
      const k = Math.max(0, 1 - (this.t - this.puntos[j].t) / this.vida) * (1 - j / this.n);
      lado.normalize().multiplyScalar(this.ancho * 0.5 * k);
      this.pos.set([a.x + lado.x, a.y + lado.y, a.z + lado.z, a.x - lado.x, a.y - lado.y, a.z - lado.z], i * 6);
      const c4 = [this.color.r, this.color.g, this.color.b, i < L ? k * 0.85 : 0];
      this.col.set(c4, i * 8); this.col.set(c4, i * 8 + 4);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  limpia() { this.puntos.length = 0; this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const _d = new THREE.Vector3(), _v = new THREE.Vector3(), _l = new THREE.Vector3();

/* ---------- rayo grueso con ramas (cintas orientadas a la cámara) ---------- */
function cintaRayo(pts, ancho, camara, pos, idx) {
  const base = pos.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], d = _d.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]);
    const lado = _l.crossVectors(d, _v.subVectors(camara.position, a)).normalize().multiplyScalar(ancho * 0.5 * (1 - 0.6 * (i / pts.length)));
    pos.push(a.x + lado.x, a.y + lado.y, a.z + lado.z, a.x - lado.x, a.y - lado.y, a.z - lado.z);
    if (i < pts.length - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
}
function zigzag(a, b, n, j) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = new THREE.Vector3().lerpVectors(a, b, i / n);
    if (i && i < n) p.add(new THREE.Vector3(rnd(-j, j), rnd(-j, j) * 0.5, rnd(-j, j)));
    out.push(p);
  }
  return out;
}
export function rayo(a, b, camara, color, ancho = 0.35, jag = 0.8) {
  const posN = [], idxN = [], posH = [], idxH = [];
  const tronco = zigzag(a, b, 14, jag);
  cintaRayo(tronco, ancho * 0.3, camara, posN, idxN);
  cintaRayo(tronco, ancho, camara, posH, idxH);
  for (let r = 0; r < 4; r++) {
    const i = 2 + Math.floor(Math.random() * 10), o = tronco[i];
    const fin = o.clone().add(new THREE.Vector3(rnd(-2.2, 2.2), rnd(-2, 0.4), rnd(-2.2, 2.2)));
    cintaRayo(zigzag(o, fin, 6, jag * 0.5), ancho * 0.35, camara, posH, idxH);
  }
  const haz = (pos, idx, col, op) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.renderOrder = 21; m.frustumCulled = false;
    m.userData.op = op;
    return m;
  };
  const g = new THREE.Group();
  g.add(haz(posH, idxH, new THREE.Color(color).multiplyScalar(1.6), 0.55), haz(posN, idxN, new THREE.Color(3, 3, 3.4), 1));
  return g;
}

/* ---------- escombros con gravedad y rebote ---------- */
export class Escombros {
  constructor(scene, max, color, { emisivo = 0x000000, geo = new THREE.DodecahedronGeometry(1, 0), rugoso = 0.9 } = {}) {
    this.max = max; this.i = 0; this.vivos = 0;
    this.d = Array.from({ length: max }, () => ({ t: 0, vida: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0 }));
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, emissive: emisivo, roughness: rugoso, flatShading: true }), max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const cero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = 0; k < max; k++) this.mesh.setMatrixAt(k, cero);
    scene.add(this.mesh);
    this.scene = scene;
  }
  lanza(x, y, z, vx, vy, vz, s, vida = 1.6) {
    const d = this.d[this.i];
    this.i = (this.i + 1) % this.max;
    d.p.set(x, y, z); d.v.set(vx, vy, vz); d.s = s; d.vida = vida; d.t = 0;
    d.r.set(rnd(0, TAU), rnd(0, TAU), rnd(0, TAU)); d.w.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
    this.vivos = Math.max(this.vivos, 1);
  }
  update(dt, suelo) {
    if (!this.vivos) return;
    let vivos = 0;
    for (let k = 0; k < this.max; k++) {
      const d = this.d[k];
      if (d.vida <= 0) continue;
      d.t += dt;
      let e = 0;
      if (d.t < d.vida) {
        vivos++;
        d.v.y -= 18 * dt;
        d.p.addScaledVector(d.v, dt);
        const piso = suelo(d.p.x, d.p.z) + d.s * 0.6;
        if (d.p.y < piso) { d.p.y = piso; d.v.y *= -0.35; d.v.x *= 0.55; d.v.z *= 0.55; d.w.multiplyScalar(0.4); }
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
        e = d.s * Math.min(1, (d.vida - d.t) * 3);
      } else d.vida = 0;
      _m.compose(d.p, _q.setFromEuler(d.r), _s.setScalar(e));
      this.mesh.setMatrixAt(k, _m);
    }
    this.vivos = vivos;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

/* ---------- púas que brotan del suelo en corona y vuelven a hundirse ---------- */
export function puas(n, radio, alto, color, emisivo, suelo, cx, cz) {
  const geo = new THREE.ConeGeometry(1, 1, 5, 1).translate(0, 0.5, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, emissive: emisivo, roughness: 0.55, flatShading: true }), n);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const lista = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + rnd(-0.12, 0.12), r = radio * rnd(0.78, 1.05), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    return { p: new THREE.Vector3(x, suelo(x, z) - 0.05, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * rnd(0.2, 0.5), rnd(0, TAU), -Math.cos(a) * rnd(0.2, 0.5))), h: alto * rnd(0.55, 1.15), w: alto * rnd(0.13, 0.22), d: rnd(0, 0.12) };
  });
  mesh.userData.anima = (t, vida) => {
    lista.forEach((s, i) => {
      const sube = Math.min(1, Math.max(0, (t - s.d) / 0.14)), baja = Math.min(1, Math.max(0, (vida - t) / 0.45));
      const e = (1 - (1 - sube) * (1 - sube)) * baja;
      _m.compose(s.p, s.q, _s.set(s.w * Math.min(1, e * 1.6), s.h * e, s.w * Math.min(1, e * 1.6)));
      mesh.setMatrixAt(i, _m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  mesh.userData.anima(0, 1);
  return mesh;
}
