// LUCES PUNTUALES CON NÚMERO FIJO.
// Three.js compila los sombreadores para una cantidad exacta de luces: si un poder encendía una más, se recompilaban
// TODOS los materiales del mundo y el juego se congelaba varios segundos. Aquí el motor ve siempre las mismas N luces;
// en cada fotograma copian a las luces del juego que más cuentan (las que alcanzan al héroe). Las originales siguen
// en su sitio, con su código de siempre: solo se sacan de la capa que dibuja la cámara.
import * as THREE from 'three';

const FUERA = 31; // capa que ninguna cámara dibuja
const pos = new THREE.Vector3();

export function crearLuces(scene, n) {
  const pool = Array.from({ length: n }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 1, 2);
    l.userData.pool = true;
    l.userData.arenaKeep = true;
    scene.add(l);
    return l;
  });
  const lista = [], libres = [];
  const recoger = (o) => {
    if (!o.isPointLight || o.userData.pool) return;
    o.layers.set(FUERA);
    if (o.intensity <= 0) return;
    const e = libres[lista.length] || (libres[lista.length] = { l: null, fuera: 0, peso: 0 });
    e.l = o;
    lista.push(e);
  };
  const orden = (a, b) => a.fuera - b.fuera || b.peso - a.peso;

  const centro = new THREE.Vector3();
  function actualizar(foco) {
    if (foco) centro.copy(foco);
    lista.length = 0;
    scene.traverseVisible(recoger);
    for (const e of lista) {
      const l = e.l;
      l.getWorldPosition(pos);
      const d = pos.distanceTo(centro);
      // las luces grandes del paisaje (la del volcán) van siempre; después, las que llegan al héroe
      e.fuera = l.distance >= 100 ? -1 : l.distance > 0 ? Math.max(0, d - l.distance) : 0; // metros que le faltan para llegar al héroe
      e.peso = l.intensity / (1 + d * d * 0.05);
    }
    lista.sort(orden);
    for (let i = 0; i < n; i++) {
      const p = pool[i], e = lista[i];
      if (!e) { p.intensity = 0; continue; }
      const l = e.l;
      l.getWorldPosition(p.position);
      p.color.copy(l.color);
      p.intensity = l.intensity;
      p.distance = l.distance;
      p.decay = l.decay;
    }
  }
  scene.userData.luces = actualizar; // quien precompile sombreadores la llama antes (skills/hero.js)
  return actualizar;
}
