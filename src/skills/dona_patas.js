/* DONA · UMBRA — PATAS ENCENDIDAS: la señal de que el ataque está a punto de salir. La luz va sobre la propia malla
   (una segunda capa que usa su geometría y su esqueleto, solo en brazos y piernas): nace en garras y botas y sube
   hacia las articulaciones según crece la anticipación; cada pisada da un pulso. No toca su material ni su modelo. */
import * as THREE from 'three';

const NIVEL = [[/^(foot|hand)_/, 1], [/^(shin|forearm)_/, 0.62], [/^(thigh|upper_arm)_/, 0.28]];
const PATA = { thigh_L: 0, shin_L: 0, foot_L: 0, thigh_R: 1, shin_R: 1, foot_R: 1, upper_arm_L: 2, forearm_L: 2, hand_L: 2, upper_arm_R: 3, forearm_R: 3, hand_R: 3 };

// cuánto pertenece cada vértice a una pata (x: 1 garra/bota · 0 cuerpo) y a cuál (y), a partir de sus pesos de hueso
function atributo(malla) {
  const geo = malla.geometry;
  if (geo.userData.aPata !== undefined) return geo.userData.aPata;
  const huesos = malla.skeleton.bones.map((b) => {
    for (let o = b; o && o.isBone; o = o.parent) for (const [re, n] of NIVEL) if (re.test(o.name)) return [n, PATA[o.name] ?? 0]; // dedos: cuentan como su mano
    return [0, 0];
  });
  const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, n = geo.attributes.position.count, a = new Float32Array(n * 2);
  let hay = false;
  for (let i = 0; i < n; i++) {
    let v = 0, mejor = 0, cual = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw.getComponent(i, k); if (!w) continue;
      const [nivel, pata] = huesos[si.getComponent(i, k)] || [0, 0];
      v += w * nivel; if (w * nivel > mejor) { mejor = w * nivel; cual = pata; }
    }
    a[i * 2] = v; a[i * 2 + 1] = cual; if (v > 0.2) hay = true;
  }
  if (hay) geo.setAttribute('aPata', new THREE.BufferAttribute(a, 2));
  return (geo.userData.aPata = hay);
}

const VERT = `#include <common>
#include <skinning_pars_vertex>
attribute vec2 aPata; uniform vec4 uPisa; uniform float uGrueso;
varying vec3 vN, vV, vL; varying float vPata, vPisa;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vN = normalize(normalMatrix * objectNormal);
  vL = position; vPata = aPata.x;
  vPisa = aPata.y < 0.5 ? uPisa.x : aPata.y < 1.5 ? uPisa.y : aPata.y < 2.5 ? uPisa.z : uPisa.w;
  #include <begin_vertex>
  transformed += normal * uGrueso;
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform float uA, uT, uEsc; varying vec3 vN, vV, vL; varying float vPata, vPisa;
float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float r(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  float umbral = 0.95 - 0.85 * uA;                                        // la luz sube de la garra a las articulaciones
  float zona = smoothstep(umbral, umbral + 0.18, vPata);
  if (zona * uA < 0.004) discard;
  vec3 q = vL * uEsc;
  float n = r(q * 9.0 + vec3(0.0, -uT * 4.0, 0.0));
  float hilo = pow(1.0 - abs(n * 2.0 - 1.0), 9.0);                        // filamentos de energía que recorren la pata
  float borde = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8);
  float frente = 1.0 - smoothstep(0.0, 0.2, vPata - umbral);              // filo más vivo por donde va subiendo
  float a = zona * uA * (0.16 + 0.55 * borde + 0.85 * hilo + 0.35 * frente * (1.0 - uA) + 0.55 * vPisa);
  vec3 c = mix(vec3(0.42, 0.10, 1.0), vec3(0.85, 0.62, 1.0), clamp(hilo + vPisa * 0.6, 0.0, 1.0));
  c = mix(c, vec3(1.0, 0.76, 0.30), smoothstep(0.7, 1.0, uA) * (0.35 + 0.65 * max(hilo, borde)));  // al máximo: oro del eclipse
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.92));
}`;

let material = null;
export class PatasEnergia {
  constructor(modelo) {
    this.copias = []; this.pisa = [0, 0, 0, 0]; this.t = 0;
    const mat = this.mat = material || (material = new THREE.ShaderMaterial({
      uniforms: { uA: { value: 0 }, uT: { value: 0 }, uEsc: { value: 1 }, uGrueso: { value: 0 }, uPisa: { value: new THREE.Vector4() } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mat.uniforms.uA.value = 0;
    const mallas = [];
    modelo.root.traverse((o) => { if (o.isSkinnedMesh && o.visible && o.geometry.attributes.skinWeight && atributo(o)) mallas.push(o); });
    let alto = 0;
    for (const o of mallas) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox; alto = Math.max(alto, b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
      const c = new THREE.SkinnedMesh(o.geometry, mat); c.bind(o.skeleton, o.bindMatrix);
      c.frustumCulled = false; c.renderOrder = 7; c.castShadow = c.receiveShadow = false;
      o.add(c); this.copias.push(c);
    }
    // medidas de la malla en sus propias unidades
    mat.uniforms.uEsc.value = alto ? 2 / alto : 1; mat.uniforms.uGrueso.value = alto * 0.004;
  }
  pisada(i) { this.pisa[i] = 1; }
  set(a, dt) {
    this.t += dt;
    for (let i = 0; i < 4; i++) this.pisa[i] = Math.max(0, this.pisa[i] - dt * 6);
    const u = this.mat.uniforms;
    u.uA.value = a; u.uT.value = this.t; u.uPisa.value.fromArray(this.pisa);
    for (const c of this.copias) c.visible = a > 0.005;
  }
  fin() { for (const c of this.copias) c.removeFromParent(); this.copias.length = 0; }
}
