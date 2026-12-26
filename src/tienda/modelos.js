// MODELOS DE LA ESTACIÓN: blobs, frutas y esferas. Caché propia (no la descarta el cambio de mundo).
// Los originales del usuario no se tocan: public/models/nexus/ son copias aligeradas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
export const urlModelo = (n) => (/^(esfera_|fruta_fuego|fruta_tormenta)/.test(n) ? `/models/nexus/${n}.glb` : `/models/props/frutas/${n}.glb`);
const TINTE = { blueberry: 0x3a55d8 }; // su archivo no trae textura

function cargar(n) {
  if (!cache.has(n)) {
    const p = loader.loadAsync(urlModelo(n)).then((g) => {
      if (TINTE[n]) g.scene.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color.set(TINTE[n]); o.material.roughness = 0.45; o.material.metalness = 0.1; } });
      return g.scene;
    });
    cache.set(n, p);
    p.catch((e) => { console.error('modelo de la tienda', n, e); cache.delete(n); });
  }
  return cache.get(n);
}

// copia centrada y de tamaño `lado` (metros) dentro de un grupo; se rellena cuando el archivo llega
export function pieza(nombre, lado) {
  const g = new THREE.Group(); g.userData.nxPieza = nombre;
  cargar(nombre).then((src) => {
    const o = src.clone(true), caja = new THREE.Box3().setFromObject(o), t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
    const k = lado / Math.max(t.x, t.y, t.z, 1e-4);
    const w = new THREE.Group(); w.scale.setScalar(k); o.position.sub(c); w.add(o); g.add(w);
  }).catch(() => {});
  return g;
}
