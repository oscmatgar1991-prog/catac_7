import * as THREE from 'three';

// PARTÍCULAS DE LOS JEFES, calculadas en la tarjeta gráfica: la CPU solo escribe al nacer cada una.
// Las formas se dibujan en el sombreador (sin texturas): no ocupan memoria y no se ven borrosas de cerca.
export const FORMA = { brillo: 0, chispa: 1, humo: 2, llama: 3, esquirla: 4, pluma: 5, gota: 6, cristal: 7, runa: 8, burbuja: 9 };

const VERT = /* glsl */ `
attribute vec3 aP, aV;
attribute vec4 aT;  // nacimiento, vida, freno, gravedad
attribute vec4 aS;  // tamaño inicial, final, forma, giro
attribute vec4 aC0; // color inicial + opacidad
attribute vec4 aC1; // color final + estiramiento
attribute vec3 aW;  // remolino: centro x, z, velocidad angular
uniform float uT, uSuelo;
varying vec2 vQ;
varying vec4 vC;
varying float vK, vForma, vSemilla, vAlto;
void main() {
  float t = uT - aT.x, vida = aT.y;
  if (t < 0.0 || t >= vida) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = t / vida, d = aT.z;
  float e = d > 0.001 ? (1.0 - exp(-d * t)) / d : t;
  vec3 p = aP + aV * e;
  p.y -= 0.5 * aT.w * t * t;
  vec3 vel = aV * (d > 0.001 ? exp(-d * t) : 1.0);
  vel.y -= aT.w * t;
  if (aW.z != 0.0) {
    float a = aW.z * t, c = cos(a), s = sin(a);
    vec2 r = p.xz - aW.xy;
    p.xz = aW.xy + vec2(c * r.x - s * r.y, s * r.x + c * r.y);
    vel.xz = vec2(-r.y, r.x) * aW.z;
  }
  float sem = fract(sin(dot(aP.xz + aV.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float tam = mix(aS.x, aS.y, 1.0 - (1.0 - k) * (1.0 - k));
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vec2 q = position.xy;
  if (aC1.w > 0.0) { // se estira en la dirección en que viaja (chispas, gotas, cortes)
    vec2 dir = (viewMatrix * vec4(vel, 0.0)).xy;
    float l = length(dir);
    dir = l > 0.001 ? dir / l : vec2(0.0, 1.0);
    vec2 lado = vec2(-dir.y, dir.x);
    float largo = 1.0 + aC1.w * min(l * 0.16, 3.0);
    mv.xy += (dir * q.y * largo + lado * q.x * 0.55) * tam;
  } else {
    float g = sem * 6.283 + aS.w * t, c = cos(g), s = sin(g);
    mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y) * tam;
  }
  gl_Position = projectionMatrix * mv;
  vQ = q * 2.0;
  vAlto = p.y + q.y * tam - uSuelo;
  vK = k; vForma = aS.z; vSemilla = sem;
  float entra = smoothstep(0.0, 0.08, k), sale = 1.0 - smoothstep(0.55, 1.0, k);
  vC = vec4(mix(aC0.rgb, aC1.rgb, k), aC0.a * entra * sale);
}`;

const FRAG = /* glsl */ `
uniform float uT;
varying vec2 vQ;
varying vec4 vC;
varying float vK, vForma, vSemilla, vAlto;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n(p) * 0.55 + n(p * 2.13) * 0.3 + n(p * 4.37) * 0.15; }
void main() {
  float r = length(vQ), a = 0.0;
  vec3 col = vC.rgb;
  int f = int(vForma + 0.5);
  if (f == 0) { a = exp(-r * r * 4.0); col += vec3(0.6) * exp(-r * r * 22.0); }
  else if (f == 1) { float d = length(vQ * vec2(2.6, 1.0)); a = smoothstep(1.0, 0.0, d); col += vec3(0.8) * smoothstep(0.45, 0.0, d); }
  else if (f == 2) { float m = fbm(vQ * 1.7 + vSemilla * 31.0 + vec2(0.0, -vK * 1.6)); a = smoothstep(1.0, 0.25, r + (0.55 - m) * 0.9) * (0.45 + m * 0.75);
    col *= 0.72 + 0.55 * smoothstep(-0.7, 0.9, vQ.y + m - 0.5); }
  else if (f == 3) { vec2 q = vQ; q.x *= 1.25 + max(q.y, 0.0) * 0.9; float m = fbm(vec2(q.x * 2.2, q.y * 1.5 - uT * 3.2) + vSemilla * 19.0);
    a = smoothstep(1.0, 0.15, length(q) + (0.55 - m) * 1.3); col = mix(col, vec3(1.6, 1.35, 0.75), smoothstep(0.55, 0.0, length(q + vec2(0.0, 0.25))) * (1.0 - vK)); }
  else if (f == 4) { float d = abs(vQ.x) * (1.2 + vSemilla) + abs(vQ.y) * 0.9 + (n(vQ * 3.0 + vSemilla * 9.0) - 0.5) * 0.45; a = smoothstep(0.95, 0.82, d);
    col *= 0.55 + 0.75 * step(0.0, vQ.x * 0.6 + vQ.y); }
  else if (f == 5) { float w = 0.34 * sqrt(max(0.0, 1.0 - vQ.y * vQ.y)) * (1.0 - 0.35 * vQ.y); float barba = 0.8 + 0.2 * sin((vQ.y - abs(vQ.x)) * 34.0);
    a = smoothstep(w, w * 0.55, abs(vQ.x)) * barba; col += vec3(0.7) * smoothstep(0.05, 0.0, abs(vQ.x)); }
  else if (f == 6) { float d = length(vQ * vec2(1.7, 1.0)); a = smoothstep(1.0, 0.7, d) * (0.5 + 0.5 * smoothstep(0.2, 1.0, d)); col += vec3(0.6) * smoothstep(0.35, 0.0, length(vQ - vec2(-0.12, 0.3))); }
  else if (f == 7) { float d = abs(vQ.x) * 2.6 + abs(vQ.y); a = smoothstep(1.0, 0.85, d); col *= 0.7 + 0.9 * step(0.0, vQ.x) + 0.8 * smoothstep(0.4, 0.0, d);
    a += exp(-r * r * 7.0) * 0.35; }
  else if (f == 8) { float ang = atan(vQ.y, vQ.x); float aro = smoothstep(0.09, 0.0, abs(r - 0.72)) * step(0.25, fract(ang * 0.955 + vSemilla));
    float trazo = smoothstep(0.08, 0.0, abs(vQ.x + 0.25 * sin(vQ.y * 6.0 + vSemilla * 20.0))) * step(abs(vQ.y), 0.5); a = max(aro, trazo) + exp(-r * r * 5.0) * 0.25; }
  else { a = smoothstep(0.1, 0.0, abs(r - 0.78)) + 0.12 * smoothstep(0.8, 0.0, r); col += vec3(0.8) * smoothstep(0.25, 0.0, length(vQ - vec2(-0.35, 0.4))); }
  a *= vC.a;
  if (f == 2) a *= smoothstep(-0.1, 0.55, vAlto); // el humo se funde con el suelo en vez de cortarse
  if (a < 0.006) discard;
  gl_FragColor = vec4(col, a);
}`;

const _a = new THREE.Color(), _b = new THREE.Color();

export class Particulas {
  constructor(scene, max, aditiva) {
    this.max = max;
    this.i = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.a = [at('aP', 3), at('aV', 3), at('aT', 4), at('aS', 4), at('aC0', 4), at('aC1', 4), at('aW', 3)];
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uT: { value: 0 }, uSuelo: { value: 0 } },
      transparent: true, depthWrite: false, blending: aditiva ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = aditiva ? 22 : 16;
    this.scene = scene;
    scene.add(this.mesh);
    this.desde = -1; this.n = 0;
  }
  // p: {x,y,z, vx,vy,vz, vida, s0,s1, forma, c0, c1, a, k (brillo HDR), freno, grav, giro, estira, cx,cz,w, espera}
  emite(p) {
    const i = this.i;
    this.i = (i + 1) % this.max;
    const [P, V, T, S, C0, C1, W] = this.a;
    P.array.set([p.x, p.y, p.z], i * 3);
    V.array.set([p.vx || 0, p.vy || 0, p.vz || 0], i * 3);
    T.array.set([this.mat.uniforms.uT.value + (p.espera || 0), p.vida, p.freno || 0, p.grav || 0], i * 4);
    S.array.set([p.s0, p.s1 ?? p.s0, p.forma || 0, p.giro || 0], i * 4);
    const k = p.k || 1;
    _a.set(p.c0); _b.set(p.c1 ?? p.c0);
    C0.array.set([_a.r * k, _a.g * k, _a.b * k, p.a ?? 1], i * 4);
    C1.array.set([_b.r * k, _b.g * k, _b.b * k, p.estira || 0], i * 4);
    W.array.set([p.cx || 0, p.cz || 0, p.w || 0], i * 3);
    if (this.desde < 0) this.desde = i;
    this.n++;
  }
  update(dt, suelo) {
    this.mat.uniforms.uT.value += dt;
    this.mat.uniforms.uSuelo.value = suelo;
    if (!this.n) return;
    // solo se sube a la tarjeta el tramo recién escrito
    const vuelta = this.n >= this.max || this.desde + this.n > this.max;
    for (const a of this.a) {
      a.clearUpdateRanges();
      if (!vuelta) a.addUpdateRange(this.desde * a.itemSize, this.n * a.itemSize);
      a.needsUpdate = true;
    }
    this.desde = -1; this.n = 0;
  }
  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
