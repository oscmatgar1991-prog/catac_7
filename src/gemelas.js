/* LLAMAS GEMELAS (evento de lava). Las dos criaturas de LLAMAS_GEMELAS_ANIMADAS.glb (nodos gemela_A y gemela_B; el
   archivo original no trae animaciones) se animan aquí: saltan fuera de la grieta, giran una frente a la otra
   alrededor del fuego central, brincan alternadas, chocan juntas en el aire y se despiden en un remolino.
   Los pies nunca bajan del suelo y la escala es uniforme salvo un estiramiento leve al brincar. */
import * as THREE from 'three';
import { propModel } from './props.js';

const T = { value: 0 };
let MAT = null, MAP = null;
// material propio compartido: la textura brilla como brasa y el contorno arde (sin mallas ni luces extra)
function material(src) {
  if (MAT && MAP === src.map) return MAT;
  MAP = src.map;
  MAT = src.clone();
  MAT.emissive = new THREE.Color(0xffffff); MAT.emissiveMap = src.map; MAT.emissiveIntensity = 0.12;
  MAT.userData.shared = true;
  MAT.onBeforeCompile = (sh) => {
    sh.uniforms.uT = T;
    sh.fragmentShader = 'uniform float uT;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float borde = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
      totalEmissiveRadiance += vec3(1.0, 0.42, 0.03) * borde * (0.55 + 0.25 * sin(uT * 9.0 + vViewPosition.y * 6.0));`);
  };
  return MAT;
}

// una gemela lista para animar: 1 de alto, con el origen entre sus pies
function criatura(model, name) {
  const part = model.getObjectByName(name);
  if (!part) return null;
  const box = new THREE.Box3().setFromObject(part), c = box.getCenter(new THREE.Vector3());
  part.matrixWorld.decompose(part.position, part.quaternion, part.scale);
  part.position.x -= c.x; part.position.y -= box.min.y; part.position.z -= c.z;
  part.traverse((o) => {
    if (!o.isMesh) return;
    o.material = material(o.material);
    o.userData.shared = true; o.geometry.userData.shared = true; // compartidos con la caché: no se liberan al apagarse
    o.castShadow = o.receiveShadow = false; o.frustumCulled = false;
    o.onBeforeRender = () => { T.value = performance.now() / 1000; };
  });
  const norm = new THREE.Group(); norm.add(part); norm.scale.setScalar(1 / Math.max(1e-4, box.max.y - box.min.y));
  const piv = new THREE.Group(); piv.add(norm); piv.rotation.order = 'YXZ';
  return piv;
}

// devuelve el par (o null si el modelo no está cargado: el evento usa entonces su llama sencilla)
export function mkGemelas(h, r) {
  const m = propModel('ev_gemelas');
  if (!m) return null;
  m.updateMatrixWorld(true);
  const a = criatura(m, 'gemela_A'), b = criatura(m, 'gemela_B');
  if (!a || !b) return null;
  const group = new THREE.Group(); group.add(a, b);
  return { group, twins: [a, b], H: Math.min(3, Math.max(1.25, h * 0.5)), r, a0: Math.random() * Math.PI * 2, choque: false };
}

const easeBack = (k) => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);

// t: segundos desde la erupción · live: cuánto dura · ground(x, z) · P: el héroe · fx: partículas del juego
export function animaGemelas(G, { x, z, t, live, ground, P, fx }) {
  const ent = Math.min(1, t / 0.45), sal = Math.max(0, Math.min(1, (t - (live - 0.45)) / 0.45));
  const tam = Math.max(0.001, easeBack(ent) * (1 - sal * sal));
  // cada 1,15 s las dos saltan a la vez hacia el centro y "chocan" en el aire
  const u = (t % 1.15) / 1.15, choque = ent >= 1 && !sal && u > 0.6 ? Math.sin(((u - 0.6) / 0.4) * Math.PI) : 0;
  const orbita = (G.r * 0.9 + G.H * 0.16) * ent * (1 - sal) * (1 - 0.45 * choque);
  const giro = G.a0 + t * 2.3 + sal * sal * 7;
  G.twins.forEach((p, i) => {
    const a = giro + i * Math.PI, px = x + Math.cos(a) * orbita, pz = z + Math.sin(a) * orbita;
    const paso = Math.abs(Math.sin(t * 6.5 + i * Math.PI / 2)), brinco = paso * G.H * 0.2 * (1 - choque);
    const y = ground(px, pz) + brinco + Math.sin(ent * Math.PI) * G.H * 0.55 + choque * G.H * 0.6 + sal * G.H * 0.9;
    const estira = (paso - 0.55) * 0.12, s = G.H * tam;
    p.position.set(px, y, pz);
    p.scale.set(s * (1 - estira * 0.5), s * (1 + estira), s * (1 - estira * 0.5));
    p.rotation.set(-0.28 * choque + 0.1 * paso, Math.atan2(P.x - px, P.z - pz) + sal * 9 * (i ? -1 : 1), Math.sin(t * 6.5 + i * Math.PI) * 0.15);
    if (Math.random() < 0.16 * (1 - sal)) fx.flame(px, y - 0.1, pz, 0.3 * (G.H / 2 + 0.4), G.H * 0.14); // estela baja: no las tapa
    if (Math.random() < 0.2) fx.ember(px, y + G.H * 0.7, pz, 0.8);
  });
  if (choque > 0.9 && !G.choque) {
    G.choque = true;
    const cy = ground(x, z) + G.H * 1.1;
    for (let q = 0; q < 10; q++) fx.ember(x + (Math.random() - 0.5) * G.H, cy + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * G.H, 1.4);
  } else if (choque < 0.2) G.choque = false;
}
