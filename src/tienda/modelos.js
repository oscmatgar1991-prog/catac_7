// MODELOS DE LA ESTACIÓN: blobs, frutas y esferas. Caché propia (no la descarta el cambio de mundo).
// Los originales del usuario no se tocan: public/models/nexus/ son copias aligeradas.
import * as THREE from 'three';
import { modelUrl } from '../scale.js';
import { encenderFenix } from '../fenix_fx.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as clonar } from 'three/examples/jsm/utils/SkeletonUtils.js'; // Murci tiene esqueleto: la copia simple lo dejaba invisible

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
// jefe_<nombre>: el mismo modelo del juego (versión ligera en móvil), en miniatura y con su animación de reposo
export const urlModelo = (n) => (n.startsWith('jefe_') ? modelUrl(n === 'jefe_fenix' ? 'fenix_v2.glb' : `${n.slice(5)}.glb`) : /^(esfera_|huevo_|fruta_fuego|fruta_tormenta)/.test(n) ? `/models/nexus/${n}.glb` : `/models/props/frutas/${n}.glb`);
const TINTE = { blueberry: 0x3a55d8 }; // su archivo no trae textura

function cargar(n) {
  if (!cache.has(n)) {
    const p = loader.loadAsync(urlModelo(n)).then((g) => {
      if (TINTE[n]) g.scene.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(TINTE[n]); o.material.roughness = 0.45; o.material.metalness = 0.1; } });
      g.scene.userData.clips = g.animations;
      return g.scene;
    });
    cache.set(n, p);
    p.catch((e) => { console.error('modelo de la tienda', n, e); cache.delete(n); });
  }
  return cache.get(n);
}

// los jefes pesan: al dejar de verse se sueltan de la tarjeta gráfica (three los vuelve a subir si hacen falta)
export function liberar(nombre) {
  cache.get(nombre)?.then((src) => src.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    for (const m of [].concat(o.material)) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); }
  })).catch(() => {});
}

// Murci: las alas son la medida mayor (se iguala por el cuerpo, como en el juego). Mellizos: son dos y cada uno quedaba pequeño
const AJUSTE = { blob_quake: 1.75, blob_campfire: 1.6 };

// copia centrada y de tamaño `lado` (metros) dentro de un grupo; se rellena cuando el archivo llega
export function pieza(nombre, lado) {
  const g = new THREE.Group(); g.userData.nxPieza = nombre;
  cargar(nombre).then((src) => {
    const o = clonar(src); o.updateMatrixWorld(true);
    const caja = new THREE.Box3().setFromObject(o), t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
    // jefes: `lado` es la altura (los muy anchos o alargados se recortan)
    const jefe = nombre.startsWith('jefe_');
    const k = (AJUSTE[nombre] || 1) * lado / Math.max(t.y, t.x * (jefe ? 0.7 : 1), t.z * (jefe ? 0.7 : 1), 1e-4);
    o.traverse((m) => { if (m.isSkinnedMesh) m.frustumCulled = false; });
    if (nombre === 'jefe_fenix') encenderFenix(o);
    const w = new THREE.Group(); w.scale.setScalar(k); o.position.sub(c); w.add(o); g.add(w);
    g.userData.alto = t.y * k; g.userData.clips = src.userData.clips || [];
    const reposo = jefe && src.userData.clips?.find((a) => a.name === 'idle');
    if (reposo) { g.userData.mixer = new THREE.AnimationMixer(o); g.userData.mixer.clipAction(reposo).play(); }
  }).catch(() => {});
  return g;
}
