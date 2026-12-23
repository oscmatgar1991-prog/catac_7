import * as THREE from 'three';

/* ======================================================================
   NUBE — partículas volumétricas: cada una es un jirón de ruido (no un círculo liso) que gira, crece y cambia de
   color con la edad. Sirve para magma, humo y arena. Las que quedan pegadas a la cámara se desvanecen para no
   tapar la vista. Un solo dibujo por nube.
   ====================================================================== */
let TEX = null;
function jiron() {
  if (TEX) return TEX;
  const N = 128, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d'), img = g.createImageData(N, N);
  const h = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const ruido = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    return (h(ix, iy) * (1 - u) + h(ix + 1, iy) * u) * (1 - v) + (h(ix, iy + 1) * (1 - u) + h(ix + 1, iy + 1) * u) * v;
  };
  const fbm = (x, y) => ruido(x, y) * 0.55 + ruido(x * 2.1, y * 2.1) * 0.3 + ruido(x * 4.3, y * 4.3) * 0.15;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const px = (x / N) * 2 - 1, py = (y / N) * 2 - 1, n = fbm(x / 17, y / 17);
    const r = Math.hypot(px, py) + (n - 0.5) * 0.85; // borde desgarrado
    const a = Math.max(0, Math.min(1, (0.95 - r) / 0.6)) * (0.45 + 0.75 * fbm(x / 9 + 7, y / 9 + 3));
    const luz = Math.max(0, Math.min(1, fbm(x / 13 + 3, y / 13 + 11) * 1.3 - py * 0.22)), i = (y * N + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = luz * 255; img.data[i + 3] = Math.min(1, a) * 255;
  }
  g.putImageData(img, 0, 0);
  TEX = new THREE.CanvasTexture(c);
  return TEX;
}

const _tam = new THREE.Vector2();
export class Nube {
  constructor(max, { c0, c1 = c0, c2 = c1, op = 1, add = false, maxPx = 420 } = {}) {
    this.max = max; this.i = 0;
    const g = this.geo = new THREE.BufferGeometry();
    const attr = (name, n) => { const a = new THREE.BufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.pos = attr('position', 3); this.s = attr('aS', 1); this.k = attr('aK', 1); this.r = attr('aR', 1);
    this.p = Array.from({ length: max }, () => ({ on: false }));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uMap: { value: jiron() }, uPx: { value: 600 }, uMax: { value: maxPx }, uOp: { value: op }, c0: { value: new THREE.Color(c0) }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } },
      vertexShader: `attribute float aS; attribute float aK; attribute float aR; uniform float uPx; uniform float uMax; varying float vK; varying float vR; varying float vA;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = aS <= 0.0 ? 0.0 : min(aS * uPx / max(0.1, -mv.z), uMax);
          vK = aK; vR = aR; vA = smoothstep(0.0, 0.12, aK) * (1.0 - smoothstep(0.6, 1.0, aK)) * smoothstep(1.0, 4.5, -mv.z); }`,
      fragmentShader: `uniform sampler2D uMap; uniform float uOp; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; varying float vK; varying float vR; varying float vA;
        void main(){ vec2 p = gl_PointCoord - 0.5; float s = sin(vR), c = cos(vR); p = mat2(c, -s, s, c) * p + 0.5;
          vec4 t = texture2D(uMap, clamp(p, 0.0, 1.0));
          vec3 col = vK < 0.45 ? mix(c0, c1, vK / 0.45) : mix(c1, c2, (vK - 0.45) / 0.55);
          gl_FragColor = vec4(col * (0.6 + 0.8 * t.r), t.a * vA * uOp);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.onBeforeRender = (renderer, scene, camera) => { renderer.getDrawingBufferSize(_tam); this.mat.uniforms.uPx.value = _tam.y * camera.projectionMatrix.elements[5] * 0.5; };
  }
  set opacity(v) { this.mat.uniforms.uOp.value = v; }
  // colocación directa (quien la usa mueve cada jirón)
  put(i, x, y, z, size, age, rot) { this.pos.setXYZ(i, x, y, z); this.s.setX(i, size); this.k.setX(i, age); this.r.setX(i, rot); }
  // o emisión con velocidad: nace, sube/cae y se apaga sola
  emit(x, y, z, vx, vy, vz, life, s0, s1) {
    const i = this.i = (this.i + 1) % this.max, p = this.p[i];
    Object.assign(p, { on: true, x, y, z, vx, vy, vz, life, s0, s1, t: 0, rot: Math.random() * 6.3, giro: (Math.random() - 0.5) * 2.4 });
  }
  update(dt, { grav = 0, drag = 0 } = {}) {
    const f = Math.exp(-drag * dt);
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (p.on) { p.t += dt; if (p.t >= p.life) p.on = false; }
      if (!p.on) { this.s.setX(i, 0); continue; }
      p.vy -= grav * dt; p.vx *= f; p.vz *= f; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.giro * dt;
      const k = p.t / p.life;
      this.put(i, p.x, p.y, p.z, p.s0 + (p.s1 - p.s0) * Math.sqrt(k), k, p.rot);
    }
    this.flush();
  }
  flush() { this.pos.needsUpdate = this.s.needsUpdate = this.k.needsUpdate = this.r.needsUpdate = true; }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// piedra menuda irregular (no un poliedro): esfera deformada y aplastada, con normales suaves
export function guijarro(seed = 1) {
  const g = new THREE.SphereGeometry(1, 9, 7), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) * Math.sin(v.z * 3.7 + seed * 3), m = Math.sin(v.x * 7.9 + v.z * 6.1 + seed) * Math.sin(v.y * 8.7);
    v.multiplyScalar(1 + n * 0.55 + m * 0.18); v.y *= 0.65; v.x *= 1.2;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
