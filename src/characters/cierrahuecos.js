import * as THREE from 'three';

/* ======================================================================
   CIERRE DE HUECOS EN LA MALLA DEL CUERPO (Kyra)
   El GLB de Kyra trae el cuerpo con un orificio abierto en la cintura/cadera trasera (la raíz de las colas: el
   «agujero» queda tapado por las colas mientras están quietas, pero al correr, girar o saltar el pelo se separa y
   a través de él se ve el escenario). No es un problema de material (opaco, una cara, sin alfa) ni de pesos (todos
   suman 1): es geometría ABIERTA, un borde sin triángulos al otro lado.
   Se corrige en el origen, con geometría real: se localizan los bordes abiertos de la malla de la cadera y se
   cierran con una tapa de triángulos que
     · usa los MISMOS vértices del borde (sin separarse al deformarse),
     · hereda sus pesos de esqueleto, así se mueve exactamente con la cadera, la cintura y las piernas,
     · mira hacia fuera (misma orientación que la superficie vecina) y usa el mismo material y UV,
   No toca el resto del modelo, su diseño, proporciones, texturas ni pelaje.
   ====================================================================== */
const HIP_BONES = /^(root|spine|pelvis|hips|thigh_[LR]|tail.*)$/i;

function boundaryLoops(geo) {
  const P = geo.attributes.position, I = geo.index;
  const key = (i) => `${Math.round(P.getX(i) * 4000)},${Math.round(P.getY(i) * 4000)},${Math.round(P.getZ(i) * 4000)}`;
  const rep = new Map(), edges = new Map(), dir = new Map();
  const id = (i) => { const k = key(i); if (!rep.has(k)) rep.set(k, i); return k; };
  const tri = I.count / 3;
  for (let t = 0; t < tri; t++) {
    const v = [id(I.getX(t * 3)), id(I.getX(t * 3 + 1)), id(I.getX(t * 3 + 2))];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3]; if (a === b) continue;
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      edges.set(k, (edges.get(k) || 0) + 1);
      dir.set(k, [a, b]); // sentido con el que la cara recorre el borde (el último que lo usó)
    }
  }
  const adj = new Map();
  for (const [k, c] of edges) {
    if (c !== 1) continue;
    const [u, v] = k.split('|');
    (adj.get(u) || adj.set(u, []).get(u)).push(v);
    (adj.get(v) || adj.set(v, []).get(v)).push(u);
  }
  const seen = new Set(), loops = [];
  for (const s of adj.keys()) {
    if (seen.has(s)) continue;
    const st = [s], nodes = []; seen.add(s);
    while (st.length) { const x = st.pop(); nodes.push(x); for (const y of adj.get(x)) if (!seen.has(y)) { seen.add(y); st.push(y); } }
    const set = new Set(nodes), es = [];
    for (const [k, c] of edges) if (c === 1) { const [u] = k.split('|'); if (set.has(u)) es.push(dir.get(k)); }
    loops.push({ nodes, edges: es });
  }
  return { loops, rep };
}

export function closeBodyHoles(root, { meshName = 'meshes0', minVerts = 24, maxSize = 0.45, label = '' } = {}) {
  let closed = 0;
  root.traverse((o) => {
    if (!o.isSkinnedMesh || o.name !== meshName || o.userData.holesClosed) return;
    const geo = o.geometry, P = geo.attributes.position, W = geo.attributes.skinWeight, J = geo.attributes.skinIndex, N = geo.attributes.normal, UV = geo.attributes.uv;
    if (!geo.index || !W || !J) return;
    const bones = o.skeleton.bones;
    const { loops, rep } = boundaryLoops(geo);
    const pick = [];
    for (const lp of loops) {
      if (lp.nodes.length < minVerts) continue;
      // el borde debe pertenecer a la cadera: sus vértices pesan sobre la raíz, la columna baja, los muslos o las colas
      let hip = 0, mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
      for (const k of lp.nodes) {
        const i = rep.get(k);
        let best = 0, bi = 0;
        for (let c = 0; c < 4; c++) { const w = [W.getX, W.getY, W.getZ, W.getW][c].call(W, i); if (w > best) { best = w; bi = [J.getX, J.getY, J.getZ, J.getW][c].call(J, i); } }
        if (HIP_BONES.test(bones[bi].name)) hip++;
        const p = [P.getX(i), P.getY(i), P.getZ(i)];
        for (let a = 0; a < 3; a++) { mn[a] = Math.min(mn[a], p[a]); mx[a] = Math.max(mx[a], p[a]); }
      }
      const size = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
      if (hip / lp.nodes.length >= 0.6 && size <= maxSize) pick.push(lp);
    }
    if (!pick.length) return;
    // geometría nueva: un vértice central por orificio (media de los del borde) y un triángulo por cada arista abierta
    const pos = [], nor = [], uv = [], si = [], sw = [], idx = [];
    const base = P.count;
    const add = (i) => { pos.push(P.getX(i), P.getY(i), P.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(UV ? UV.getX(i) : 0, UV ? UV.getY(i) : 0); si.push(J.getX(i), J.getY(i), J.getZ(i), J.getW(i)); sw.push(W.getX(i), W.getY(i), W.getZ(i), W.getW(i)); };
    const map = new Map();
    let next = 0;
    for (const lp of pick) {
      // UV de la tapa: UN solo punto de la textura, el del vértice del tejido vecino más cercano al centro del orificio (fuera del
      // borde y de la misma zona del cuerpo). Los UV del propio borde pertenecen a islas distintas del atlas y, interpolados,
      // dibujaban una estrella de otro color; así la tapa toma el color real del traje que la rodea.
      let ccx = 0, ccy = 0, ccz = 0;
      for (const k of lp.nodes) { const i = rep.get(k); ccx += P.getX(i); ccy += P.getY(i); ccz += P.getZ(i); }
      ccx /= lp.nodes.length; ccy /= lp.nodes.length; ccz /= lp.nodes.length;
      const inLoop = new Set(lp.nodes.map((k) => rep.get(k)));
      let bd = 1e9, bi2 = rep.get(lp.nodes[0]);
      for (let i = 0; i < P.count; i++) {
        if (inLoop.has(i)) continue;
        let bw = 0, bb = 0;
        for (let c = 0; c < 4; c++) { const w = [W.getX, W.getY, W.getZ, W.getW][c].call(W, i); if (w > bw) { bw = w; bb = [J.getX, J.getY, J.getZ, J.getW][c].call(J, i); } }
        if (!HIP_BONES.test(bones[bb].name)) continue;
        const d = (P.getX(i) - ccx) ** 2 + (P.getY(i) - ccy) ** 2 + (P.getZ(i) - ccz) ** 2;
        if (d < bd) { bd = d; bi2 = i; }
      }
      const mu = UV ? UV.getX(bi2) : 0, mv = UV ? UV.getY(bi2) : 0;
      for (const k of lp.nodes) if (!map.has(k)) { map.set(k, next++); add(rep.get(k)); uv[uv.length - 2] = mu; uv[uv.length - 1] = mv; }
      // centro: posición, normal y UV promedio; pesos = promedio de los del borde (top 4)
      const acc = new Map(); let cx = 0, cy = 0, cz = 0, nx = 0, ny = 0, nz = 0, u = 0, v = 0;
      for (const k of lp.nodes) {
        const i = rep.get(k);
        cx += P.getX(i); cy += P.getY(i); cz += P.getZ(i); nx += N.getX(i); ny += N.getY(i); nz += N.getZ(i);
        if (UV) { u += UV.getX(i); v += UV.getY(i); }
        for (let c = 0; c < 4; c++) { const w = [W.getX, W.getY, W.getZ, W.getW][c].call(W, i), b = [J.getX, J.getY, J.getZ, J.getW][c].call(J, i); acc.set(b, (acc.get(b) || 0) + w); }
      }
      const n = lp.nodes.length;
      const top = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const tot = top.reduce((s, e) => s + e[1], 0) || 1;
      pos.push(cx / n, cy / n, cz / n);
      const l = Math.hypot(nx, ny, nz) || 1;
      nor.push(nx / l, ny / l, nz / l); uv.push(mu, mv);
      for (let c = 0; c < 4; c++) { si.push(top[c] ? top[c][0] : 0); sw.push(top[c] ? top[c][1] / tot : 0); }
      const ci = next++;
      for (const [a, b] of lp.edges) idx.push(map.get(b), map.get(a), ci); // sentido contrario al de la cara vecina → mira hacia fuera
      // normal plana de la tapa: suma de las normales geométricas de sus triángulos (con ese sentido de giro) → todos los vértices la comparten
      let fx = 0, fy = 0, fz = 0;
      const pv = (j) => [pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]];
      for (const [a, b] of lp.edges) {
        const A = pv(map.get(b)), Bv = pv(map.get(a)), C = pv(ci);
        const e1 = [Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], e2 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
        fx += e1[1] * e2[2] - e1[2] * e2[1]; fy += e1[2] * e2[0] - e1[0] * e2[2]; fz += e1[0] * e2[1] - e1[1] * e2[0];
      }
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      for (const k of lp.nodes) { const j = map.get(k); nor[j * 3] = fx; nor[j * 3 + 1] = fy; nor[j * 3 + 2] = fz; }
      nor[ci * 3] = fx; nor[ci * 3 + 1] = fy; nor[ci * 3 + 2] = fz;
    }
    // los atributos pueden venir cuantizados (enteros normalizados): se reescriben como números reales para no corromperlos
    const cat = (attr, arr, size, Type = Float32Array) => {
      const n0 = attr.count, out = new Type((n0 * size) + arr.length);
      for (let i = 0; i < n0; i++) for (let c = 0; c < size; c++) out[i * size + c] = attr.getComponent(i, c);
      out.set(arr, n0 * size);
      return new THREE.BufferAttribute(out, size, false);
    };
    const nIdx = geo.index.array, IdxT = base + next > 65535 ? Uint32Array : nIdx.constructor;
    const merged = new IdxT(nIdx.length + idx.length); merged.set(nIdx);
    for (let i = 0; i < idx.length; i++) merged[nIdx.length + i] = idx[i] + base;
    geo.setAttribute('position', cat(P, pos, 3));
    geo.setAttribute('normal', cat(N, nor, 3));
    if (UV) geo.setAttribute('uv', cat(UV, uv, 2));
    geo.setAttribute('skinIndex', cat(J, si, 4, J.array.constructor));
    geo.setAttribute('skinWeight', cat(W, sw, 4));
    geo.setIndex(new THREE.BufferAttribute(merged, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    o.userData.holesClosed = pick.length;
    closed += pick.length;
    console.info(`${label || 'modelo'}: ${pick.length} hueco(s) cerrado(s) en «${meshName}» (${idx.length / 3} triángulos de tapa)`);
  });
  return closed;
}
