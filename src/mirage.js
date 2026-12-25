/* ESPEJISMO — refracción de aire caliente en pantalla (solo visual). Hasta 4 «lentes» a la vez: ondulan lo que
   hay detrás y tiñen muy levemente de rosa-violeta. El pase del compositor solo se activa mientras hay alguna. */
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const N = 4;
const lentes = [];
const v = new THREE.Vector3(), lado = new THREE.Vector3();

/* pos: Vector3 o función que lo devuelve · r: radio (m) · crece: radio final (m) · onda: true = anillo que se abre */
export function espejismo({ pos, r = 0.8, crece = r, fuerza = 1, vida = 0.4, onda = false, tinte = 1 }) {
  const l = { pos, r, crece, fuerza, vida, onda, tinte, t: 0 };
  lentes.push(l);
  if (lentes.length > N) lentes.shift();
  return l;
}

export function pasoEspejismo() {
  const p = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uAsp: { value: 1 }, uL: { value: Array.from({ length: N }, () => new THREE.Vector4()) }, uK: { value: new Float32Array(N) }, uTinte: { value: new Float32Array(N) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uAsp; uniform vec4 uL[${N}]; uniform float uK[${N}]; uniform float uTinte[${N}]; varying vec2 vUv;
      void main(){ vec2 off = vec2(0.0); float velo = 0.0;
        for (int i = 0; i < ${N}; i++) { vec4 L = uL[i]; if (L.z <= 0.0) continue;
          vec2 d = (vUv - L.xy) * vec2(uAsp, 1.0); float q = length(d) / L.z; if (q >= 1.0) continue;
          float m = uK[i] > 0.5 ? exp(-pow((q - 0.72) * 5.5, 2.0)) : 1.0 - smoothstep(0.25, 1.0, q); // anillo u óvalo suave
          m *= L.w;
          off += vec2(sin(d.y * 95.0 - uT * 17.0) + 0.6 * sin((d.x + d.y) * 61.0 + uT * 11.0), cos(d.x * 83.0 + uT * 13.0)) * 0.0026 * m;
          off -= normalize(d + 1e-5) * 0.0065 * m * (uK[i] > 0.5 ? 1.0 : 0.0);
          velo += m * uTinte[i]; }
        vec4 c = texture2D(tDiffuse, vUv + off);
        c.r = mix(c.r, texture2D(tDiffuse, vUv + off * 1.35).r, min(velo * 4.0, 1.0) * 0.7); // leve irisación
        c.rgb += vec3(0.03, 0.01, 0.034) * min(velo, 1.0);
        gl_FragColor = c; }`,
  });
  p.enabled = false;
  return p;
}

export function actualizaEspejismo(pass, camera, dt) {
  const u = pass.uniforms;
  u.uT.value += dt; u.uAsp.value = camera.aspect;
  for (let i = lentes.length - 1; i >= 0; i--) { lentes[i].t += dt; if (lentes[i].t >= lentes[i].vida) lentes.splice(i, 1); }
  let alguna = false;
  for (let i = 0; i < N; i++) {
    const l = lentes[i], L = u.uL.value[i];
    L.set(0, 0, 0, 0);
    if (!l) continue;
    const at = typeof l.pos === 'function' ? l.pos() : l.pos;
    if (!at) continue;
    const q = l.t / l.vida, radio = l.r + (l.crece - l.r) * (1 - (1 - q) ** 2);
    v.copy(at).project(camera);
    if (v.z > 1) continue;
    lado.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(radio).add(at).project(camera);
    L.set((v.x + 1) / 2, (v.y + 1) / 2, Math.min(0.6, Math.abs(lado.y - v.y) / 2), l.fuerza * 0.9 * Math.min(1, q * 8, (1 - q) * 2.5));
    u.uK.value[i] = l.onda ? 1 : 0;
    u.uTinte.value[i] = l.tinte;
    alguna = true;
  }
  pass.enabled = alguna;
}
