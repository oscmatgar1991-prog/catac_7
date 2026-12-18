import * as THREE from 'three';

/* ======================================================================
   HELICÓPTERO DE RESCATE (HELICOPTERO_RESCATE.glb): el modelo original es UNA sola malla sin nodos separados.
   Para animar las hélices se reparten sus triángulos en tres mallas nuevas (cuerpo, rotor principal y rotor de cola);
   el archivo original no se toca. Las coordenadas de abajo son las del modelo original (x±50, y 0..54, z±37 · proa hacia -x).
   ====================================================================== */
const NODE = { s: 49.98376274108887, t: [-0.012746810913085938, 26.979171752929688, 0] };   // transformación del nodo (se ve en el .glb)
const ROTOR = { y0: 47.6, hub: [-10, 0] };                       // rotor principal: todo lo que está por encima de y 47,6; eje vertical en (x -10, z 0)
const FAN = { c: [39.7, 34.5], r: 7.4, zr: 6 };                  // rotor de cola (fenestrón): disco en el plano x-y centrado ahí, eje en z

const toOrig = (lx, ly, lz) => [lx * NODE.s + NODE.t[0], ly * NODE.s + NODE.t[1], lz * NODE.s + NODE.t[2]];

// copia compacta de un subconjunto de triángulos (índices de vértice → nuevos), con su centro de giro restado de las posiciones
function subset(geo, tris, pivotLocal) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv, map = new Map();
  const P = [], N = [], U = [], I = [];
  for (const v of tris) {
    let k = map.get(v);
    if (k === undefined) {
      k = P.length / 3; map.set(v, k);
      P.push(pos.getX(v) - pivotLocal[0], pos.getY(v) - pivotLocal[1], pos.getZ(v) - pivotLocal[2]);
      if (nor) N.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      if (uv) U.push(uv.getX(v), uv.getY(v));
    }
    I.push(k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}

// Devuelve true si ha repartido la malla. El modelo `root` (clon) queda con tres mallas: 'heli_cuerpo', 'heli_rotor', 'heli_cola'.
export function splitHeli(root) {
  let mesh = null;
  root.traverse((o) => { if (!mesh && o.isMesh && o.geometry && o.geometry.index) mesh = o; });
  if (!mesh) return false;
  const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index;
  const body = [], rotor = [], tail = [];
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const lx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, ly = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3, lz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    const [ox, oy, oz] = toOrig(lx, ly, lz);
    const dst = oy >= ROTOR.y0 ? rotor : (Math.hypot(ox - FAN.c[0], oy - FAN.c[1]) < FAN.r && Math.abs(oz) < FAN.zr) ? tail : body;
    dst.push(a, b, c);
  }
  if (!rotor.length || !tail.length) return false;
  // el rotor es el mayor grupo de triángulos conectados por encima de esa altura: lo demás (la luz de la deriva) se queda en el cuerpo
  const par0 = new Map(), find = (v) => { while (par0.get(v) !== v) { par0.set(v, par0.get(par0.get(v))); v = par0.get(v); } return v; };
  for (const v of rotor) if (!par0.has(v)) par0.set(v, v);
  for (let i = 0; i < rotor.length; i += 3) { const a = find(rotor[i]), b = find(rotor[i + 1]), c = find(rotor[i + 2]); par0.set(b, a); par0.set(find(c), find(a)); }
  const cnt = new Map(); for (let i = 0; i < rotor.length; i += 3) { const r = find(rotor[i]); cnt.set(r, (cnt.get(r) || 0) + 1); }
  let bestR = null, bestN = 0; for (const [r, n] of cnt) if (n > bestN) { bestN = n; bestR = r; }
  const rotorKeep = [];
  for (let i = 0; i < rotor.length; i += 3) (find(rotor[i]) === bestR ? rotorKeep : body).push(rotor[i], rotor[i + 1], rotor[i + 2]);
  rotor.length = 0; for (const v of rotorKeep) rotor.push(v);
  const hubL = [(ROTOR.hub[0] - NODE.t[0]) / NODE.s, (ROTOR.y0 + 3 - NODE.t[1]) / NODE.s, (ROTOR.hub[1] - NODE.t[2]) / NODE.s];
  const fanL = [(FAN.c[0] - NODE.t[0]) / NODE.s, (FAN.c[1] - NODE.t[1]) / NODE.s, (0 - NODE.t[2]) / NODE.s];
  const mk = (name, tris, pivL) => {
    const m = new THREE.Mesh(subset(geo, tris, pivL), mesh.material);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    // misma transformación que la malla original; el origen de la nueva malla es su eje de giro
    m.scale.copy(mesh.scale); m.quaternion.copy(mesh.quaternion);
    m.position.copy(mesh.position).add(new THREE.Vector3(pivL[0] * mesh.scale.x, pivL[1] * mesh.scale.y, pivL[2] * mesh.scale.z).applyQuaternion(mesh.quaternion));
    return m;
  };
  const par = mesh.parent;
  par.add(mk('heli_cuerpo', body, [0, 0, 0]), mk('heli_rotor', rotor, hubL), mk('heli_cola', tail, fanL));
  par.remove(mesh);
  return true;
}
