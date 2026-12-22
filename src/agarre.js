// PUNTOS DE AGARRE SOBRE LA GEOMETRÍA REAL.
// Las cajas de colisión solo sirven para ELEGIR a qué objeto agarrarse; el punto exacto donde acaba la mano, la cola, la lengua
// o la cuerda sale de lanzar rayos contra los triángulos que se ven. El primer triángulo que toca el rayo es, por construcción,
// una superficie exterior y sin nada delante. Si no hay ninguno, no hay agarre.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _inv = new THREE.Matrix4(), _loc = new THREE.Box3();
const _m = new THREE.Matrix4(), _box = new THREE.Box3(), _q = new THREE.Box3();

const sirve = (o) => {
  if (!o.isMesh || o.isSkinnedMesh || o.userData.noAgarre) return false;
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  return !!m && m.visible !== false && !m.isShaderMaterial && m.side !== THREE.BackSide && m.depthWrite !== false && !(m.transparent && m.opacity < 0.9);
};

// triángulos visibles (en coordenadas del mundo) que tocan la caja
export function recoger(scene, caja) {
  const out = [];
  scene.traverseVisible((o) => {
    if (!sirve(o)) return;
    const g = o.geometry, pos = g.attributes.position;
    if (!pos) return;
    if (!g.boundingBox) g.computeBoundingBox();
    const ix = g.index, n = ix ? ix.count : pos.count;
    const inst = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < inst; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, _m); _m.premultiply(o.matrixWorld); } else _m.copy(o.matrixWorld);
      if (!_box.copy(g.boundingBox).applyMatrix4(_m).intersectsBox(caja)) continue;
      // primero se descarta en las coordenadas propias de la malla (mucho más rápido); solo se transforman los que tocan
      _inv.copy(_m).invert(); _loc.copy(caja).applyMatrix4(_inv);
      const { min: lo, max: hi } = _loc;
      const arr = !pos.isInterleavedBufferAttribute && !pos.normalized ? pos.array : null;
      for (let i = 0; i + 2 < n; i += 3) {
        if (arr) {
          const p = 3 * (ix ? ix.array[i] : i), q = 3 * (ix ? ix.array[i + 1] : i + 1), r = 3 * (ix ? ix.array[i + 2] : i + 2);
          if ((arr[p] < lo.x && arr[q] < lo.x && arr[r] < lo.x) || (arr[p] > hi.x && arr[q] > hi.x && arr[r] > hi.x)
            || (arr[p + 2] < lo.z && arr[q + 2] < lo.z && arr[r + 2] < lo.z) || (arr[p + 2] > hi.z && arr[q + 2] > hi.z && arr[r + 2] > hi.z)
            || (arr[p + 1] < lo.y && arr[q + 1] < lo.y && arr[r + 1] < lo.y) || (arr[p + 1] > hi.y && arr[q + 1] > hi.y && arr[r + 1] > hi.y)) continue;
        }
        _a.fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(_m);
        _b.fromBufferAttribute(pos, ix ? ix.getX(i + 1) : i + 1).applyMatrix4(_m);
        _c.fromBufferAttribute(pos, ix ? ix.getX(i + 2) : i + 2).applyMatrix4(_m);
        if (Math.max(_a.x, _b.x, _c.x) < caja.min.x || Math.min(_a.x, _b.x, _c.x) > caja.max.x
          || Math.max(_a.z, _b.z, _c.z) < caja.min.z || Math.min(_a.z, _b.z, _c.z) > caja.max.z
          || Math.max(_a.y, _b.y, _c.y) < caja.min.y || Math.min(_a.y, _b.y, _c.y) > caja.max.y) continue;
        out.push(_a.x, _a.y, _a.z, _b.x, _b.y, _b.z, _c.x, _c.y, _c.z);
      }
    }
  });
  return new Float32Array(out);
}

// primer choque del rayo (Möller–Trumbore, por las dos caras): { punto, normal, t } o null
export function rayo(T, o, d, max) {
  let best = max, hit = -1;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2];
    const ux = T[i + 3] - ax, uy = T[i + 4] - ay, uz = T[i + 5] - az, vx = T[i + 6] - ax, vy = T[i + 7] - ay, vz = T[i + 8] - az;
    const px = d.y * vz - d.z * vy, py = d.z * vx - d.x * vz, pz = d.x * vy - d.y * vx;
    const det = ux * px + uy * py + uz * pz;
    if (det > -1e-9 && det < 1e-9) continue;
    const sx = o.x - ax, sy = o.y - ay, sz = o.z - az;
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux;
    const v = (d.x * qx + d.y * qy + d.z * qz) / det;
    if (v < 0 || u + v > 1) continue;
    const t = (vx * qx + vy * qy + vz * qz) / det;
    if (t > 0.05 && t < best) { best = t; hit = i; }
  }
  if (hit < 0) return null;
  _a.set(T[hit], T[hit + 1], T[hit + 2]); _b.set(T[hit + 3], T[hit + 4], T[hit + 5]); _c.set(T[hit + 6], T[hit + 7], T[hit + 8]);
  const normal = _b.sub(_a).cross(_c.sub(_a)).normalize().clone();
  if (normal.dot(d) > 0) normal.negate(); // siempre hacia quien mira
  return { punto: new THREE.Vector3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best), normal, t: best };
}

// distancia de un punto a la superficie más cercana (para comprobar agarres)
const _tri = new THREE.Triangle(), _p = new THREE.Vector3();
export function distancia(T, punto, max = 9) {
  let best = max;
  for (let i = 0; i < T.length; i += 9) {
    _tri.a.set(T[i], T[i + 1], T[i + 2]); _tri.b.set(T[i + 3], T[i + 4], T[i + 5]); _tri.c.set(T[i + 6], T[i + 7], T[i + 8]);
    best = Math.min(best, _tri.closestPointToPoint(punto, _p).distanceTo(punto));
  }
  return best;
}

/* Punto de agarre real sobre el objeto cuya caja de colisión es `s`, visto desde `origen` (pecho, boca u hombros).
   `ideal` = dónde lo habría puesto la caja; se busca lo más cerca posible de ahí. `minY` = altura mínima que debe tener.
   Devuelve un Vector3 sobre la superficie (con .normal, .solido y .base) o null si no hay nada que tocar. */
export function puntoAgarre(scene, origen, s, ideal, { minY = -Infinity } = {}) {
  const arbol = s.tag === 'tree', hol = arbol ? 6 : 0.6;
  const zona = new THREE.Box3(
    new THREE.Vector3(s.x0 - hol, Math.max(s.y0, minY) - 0.5, s.z0 - hol),
    new THREE.Vector3(s.x1 + hol, s.y1 + (arbol ? 6 : 0.8), s.z1 + hol));
  _q.copy(zona).expandByPoint(origen).expandByScalar(0.3); // incluye todo lo que pueda tapar la vista
  const T = recoger(scene, _q);
  const objetivos = [];
  const xs = [0.5, 0.2, 0.8].map((k) => s.x0 + (s.x1 - s.x0) * k), zs = [0.5, 0.2, 0.8].map((k) => s.z0 + (s.z1 - s.z0) * k);
  const ys = arbol ? [1.5, 2.5, 0.6, -0.4, -1.5, -3.5, -5.5] : [-0.1, -0.45, -1, -1.9, 0.25];
  objetivos.push(ideal.clone());
  for (const dy of ys) {
    objetivos.push(new THREE.Vector3(ideal.x, s.y1 + dy, ideal.z));
    for (const x of xs) for (const z of zs) objetivos.push(new THREE.Vector3(x, s.y1 + dy, z));
  }
  // primero los más parecidos a lo pedido (la altura pesa más: agarrarse arriba)
  const nota = (p) => Math.hypot(p.x - ideal.x, p.z - ideal.z) + Math.abs(p.y - ideal.y) * 1.6;
  objetivos.sort((a, b) => nota(a) - nota(b));
  const d = new THREE.Vector3();
  const probar = (desde, hacia, largo) => {
    const h = rayo(T, desde, d.subVectors(hacia, desde).normalize(), largo);
    return h && h.punto.y >= minY && zona.containsPoint(h.punto) ? h : null;
  };
  for (const o of objetivos) {
    const h = probar(origen, o, origen.distanceTo(o) + 1.2);
    if (!h) continue;
    const p = h.punto;
    p.normal = h.normal; p.solido = s; p.base = new THREE.Vector3((s.x0 + s.x1) / 2, s.y1, (s.z0 + s.z1) / 2);
    return p;
  }
  return null;
}

const caeSobre = (scene, to) => { // suelo real justo bajo un punto
  const T = recoger(scene, new THREE.Box3(new THREE.Vector3(to.x - 0.5, to.y - 3, to.z - 0.5), new THREE.Vector3(to.x + 0.5, to.y + 1.4, to.z + 0.5)));
  const h = rayo(T, new THREE.Vector3(to.x, to.y + 1.3, to.z), new THREE.Vector3(0, -1, 0), 4);
  return h && h.punto;
};

// PLATAFORMA (campanario, mirador...): la cuerda, la cola y la lengua se sujetan a su borde real
export function agarreBorde(scene, origen, led) {
  const s = led.solid;
  const borde = new THREE.Vector3(Math.max(s.x0, Math.min(s.x1, led.edge.x)), s.y1 - 0.05, Math.max(s.z0, Math.min(s.z1, led.edge.z)));
  return puntoAgarre(scene, origen, s, borde, { minY: s.y1 - 2 }) || caeSobre(scene, led.to) || borde;
}

// cuerdas de recorrido fijo: el extremo se apoya en la superficie que haya bajo el punto de llegada
export const agarreSuelo = (scene, to) => caeSobre(scene, to) || new THREE.Vector3(to.x, to.y, to.z);

// DOS MANOS (brazos de Voya): cada puño busca su propio apoyo a los lados del punto de agarre
export function dosManos(scene, origen, p, sep = 0.22) {
  const T = recoger(scene, new THREE.Box3().setFromCenterAndSize(p, new THREE.Vector3(3, 3, 3)));
  const lado = new THREE.Vector3(p.z - origen.z, 0, origen.x - p.x).normalize();
  if (p.normal) lado.addScaledVector(p.normal, -lado.dot(p.normal)).normalize(); // a lo largo de la superficie
  const d = new THREE.Vector3(), t = new THREE.Vector3();
  return [1, -1].map((sg) => {
    for (const k of [1, 0.6, 0.3]) {
      t.copy(p).addScaledVector(lado, sg * sep * k);
      const h = rayo(T, origen, d.subVectors(t, origen).normalize(), origen.distanceTo(t) + 0.8);
      if (h && h.punto.distanceTo(p) < 0.6) return h.punto;
    }
    return p.clone();
  });
}

// objetos en movimiento: el punto de agarre viaja con su objeto
export function seguir(p) {
  const s = p && p.solido;
  if (!s || !s.dyn) return p;
  const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2;
  p.x += x - p.base.x; p.y += s.y1 - p.base.y; p.z += z - p.base.z;
  p.base.set(x, s.y1, z);
  return p;
}
