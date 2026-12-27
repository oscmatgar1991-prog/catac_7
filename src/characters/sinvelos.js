import * as THREE from 'three';
import BRAZOS from './brazos.json';

/* ======================================================================
   SIN VELOS (Jaglion, Kyra, Dona y Nilo)
   Esos modelos traen en reposo el brazo SOLDADO al costado: al levantarlo, los triángulos que unen las dos partes se
   estiran en láminas. Qué punto es brazo y cuál torso se sabe por la segmentación por piezas de cada modelo
   (brazos.json, generado con tools/brazos_piezas.mjs). Con eso, sin tocar archivos, texturas, esqueleto ni animaciones:
     1) lejos del hombro, cada punto se mueve solo con los huesos de su lado (brazo o cuerpo);
     2) los triángulos que unían los dos lados se reparten a uno (copiando el vértice que sobraba);
   En reposo la forma es idéntica: ningún vértice cambia de sitio.
   ====================================================================== */
const BRAZO = /^(?:upper_arm|forearm|hand|carpo|metacarpo)(?:_end)?_([LR])$|^falange_.*(?:indice|corazon|anular|menique|pulgar)_([LR])$/;
const CUERPO = /^(?:root|spine|chest|neck|thigh_[LR]$|shin_[LR]$)/;

export function sinVelos(model, id, { hombro = 0.11, isla = 120 } = {}) {
  const datos = BRAZOS[id]; if (!datos) return null;
  const total = { cortes: 0 };
  model.traverse((o) => {
    if (!o.isSkinnedMesh || !o.geometry.index) return;
    // MACIZO: donde el corte (o la propia malla) deja un resquicio, se ve la cara de dentro de la tela y no el escenario.
    // Solo en estos materiales; siguen opacos y la sombra se calcula como antes.
    for (const m of [].concat(o.material)) { m.side = THREE.DoubleSide; m.shadowSide = THREE.FrontSide; m.needsUpdate = true; }
    if (o.geometry.userData.sinVelos) { o.userData.sinVelos = o.geometry.userData.sinVelos; return; } // geometría compartida ya corregida
    const n = o.geometry.attributes.position.count;
    // la malla del cuerpo: la que tiene esos vértices (Kyra trae además las tapas del hueco de la cadera, al final)
    const d = datos.find((x) => n === x.verts) || (/^meshes0$/.test(o.name) && datos.find((x) => n > x.verts && n - x.verts < 3000));
    if (!d) return;
    procesar(o, leer(d), hombro, id === 'jago' ? 0 : isla, total);
  });
  return total;
}

function leer({ verts, rle }) {
  const et = new Array(verts); let v = 0;
  for (const [, n, c] of rle.matchAll(/(\d+)([LRcm])/g)) for (let i = 0; i < +n; i++) et[v++] = c === 'c' ? '' : c;
  return et;
}

function procesar(o, etiquetas, rHombro, isla, total) {
  const geo = o.geometry, P = geo.attributes.position, J = geo.attributes.skinIndex, W = geo.attributes.skinWeight;
  const bones = o.skeleton.bones, names = bones.map((b) => b.name);
  const lado = names.map((nm) => { const m = BRAZO.exec(nm); return m ? (m[1] || m[2]) : ''; });
  if (!lado.includes('L') || !lado.includes('R')) return;
  const n = P.count, I = geo.index.array;

  const M = new THREE.Matrix4();
  const pos = bones.map((b, i) => new THREE.Vector3().setFromMatrixPosition(M.copy(o.skeleton.boneInverses[i]).invert()).applyMatrix4(o.bindMatrixInverse));
  const hijo = bones.map((b) => { const c = b.children.find((h) => h.isBone && names.includes(h.name)); return c ? names.indexOf(c.name) : -1; });
  const box = new THREE.Box3().setFromBufferAttribute(P), H = box.max.y - box.min.y || 1;
  const V = new THREE.Vector3(), seg = new THREE.Line3(), q = new THREE.Vector3();
  const dist = (i) => { if (hijo[i] < 0) return V.distanceTo(pos[i]); seg.set(pos[i], pos[hijo[i]]); return seg.closestPointToPoint(V, true, q).distanceTo(V); };
  const hombros = ['L', 'R'].map((s) => pos[names.indexOf('upper_arm_' + s)]);

  // copias de un mismo vértice (costuras de textura) = un solo punto
  const punto = new Int32Array(n), mapa = new Map();
  for (let v = 0; v < n; v++) {
    const k = `${Math.round(P.getX(v) / H * 4000)},${Math.round(P.getY(v) / H * 4000)},${Math.round(P.getZ(v) / H * 4000)}`;
    if (!mapa.has(k)) mapa.set(k, mapa.size);
    punto[v] = mapa.get(k);
  }
  const np = mapa.size;
  const vec = Array.from({ length: np }, () => new Set());
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const a = punto[I[t + e]], b = punto[I[t + (e + 1) % 3]]; if (a !== b) { vec[a].add(b); vec[b].add(a); } }

  // 1) lado de cada punto según su pieza; los dudosos ('m' o sin dato) toman el de la mayoría de sus vecinos
  const de = new Array(np).fill(null), libre = new Uint8Array(np), rep = new Int32Array(np).fill(-1);
  for (let v = n - 1; v >= 0; v--) rep[punto[v]] = v;
  for (let p = 0; p < np; p++) {
    const e = etiquetas[rep[p]]; if (e !== undefined && e !== 'm') de[p] = e;
    V.fromBufferAttribute(P, rep[p]);
    libre[p] = hombros.some((h) => V.distanceTo(h) < rHombro * H && V.y > h.y - 0.025 * H) ? 1 : 0;
  }
  for (let it = 0; it < 60; it++) {
    const listos = [];
    for (let p = 0; p < np; p++) {
      if (de[p] !== null) continue;
      const c = new Map(); for (const u of vec[p]) if (de[u] !== null) c.set(de[u], (c.get(de[u]) || 0) + 1);
      if (c.size) listos.push([p, [...c].sort((x, y) => y[1] - x[1])[0][0]]);
    }
    if (!listos.length) break;
    for (const [p, s] of listos) de[p] = s;
  }
  for (let p = 0; p < np; p++) if (de[p] === null) de[p] = '';

  for (const s of isla ? ['L', 'R'] : []) { // limpieza de trozos sueltos (no en Jaglion: le quitaba parte del antebrazo)
    const huesos = []; for (let i = 0; i < bones.length; i++) if (lado[i] === s) huesos.push(i);
    const d = new Map();
    for (let p = 0; p < np; p++) { if (de[p] !== s) continue; V.fromBufferAttribute(P, rep[p]); d.set(p, Math.min(...huesos.map(dist))); }
    const orden = [...d.values()].sort((x, y) => x - y), tope = Math.max(0.045 * H, orden[Math.floor(orden.length * 0.8)] * 1.35);
    for (const [p, x] of d) if (x > tope && !libre[p]) de[p] = '';
  }

  for (let ronda = 0; ronda < 3; ronda++) {
    const visto = new Uint8Array(np);
    for (let p0 = 0; p0 < np; p0++) {
      if (visto[p0]) continue;
      const grupo = [p0], fuera = new Map(); visto[p0] = 1;
      for (let k = 0; k < grupo.length; k++) for (const u of vec[grupo[k]]) {
        if (de[u] !== de[p0]) fuera.set(de[u], (fuera.get(de[u]) || 0) + 1);
        else if (!visto[u]) { visto[u] = 1; grupo.push(u); }
      }
      if (grupo.length < isla && fuera.size) { const nuevo = [...fuera].sort((x, y) => y[1] - x[1])[0][0]; for (const p of grupo) de[p] = nuevo; }
    }
  }

  // pesos: fuera del hombro, solo los huesos de su lado. Un punto que se movía casi todo con el OTRO lado copia los
  // pesos de la piel vecina de su propio lado
  const SI = new Uint16Array(n * 4), SW = new Float32Array(n * 4);
  const hecho = new Array(np).fill(null);
  let pendientes = [];
  for (let p = 0; p < np; p++) {
    const v = rep[p], s = de[p], m = new Map(); let suma = 0;
    for (let c = 0; c < 4; c++) {
      const w = W.getComponent(v, c), i = J.getComponent(v, c); if (!(w > 0)) continue;
      if (!libre[p] && lado[i] !== s) continue;
      m.set(i, (m.get(i) || 0) + w); suma += w;
    }
    if (libre[p] || suma > 0.6) { for (const [i, w] of m) m.set(i, w / suma); hecho[p] = m; } else pendientes.push(p);
  }
  for (let vuelta = 0; vuelta < 80 && pendientes.length; vuelta++) {
    const listos = [], quedan = [];
    for (const p of pendientes) {
      const m = new Map(); let k = 0;
      for (const u of vec[p]) { if (!hecho[u] || de[u] !== de[p]) continue; for (const [i, w] of hecho[u]) if (lado[i] === de[p]) { m.set(i, (m.get(i) || 0) + w); k += w; } }
      if (k > 0) { for (const [i, w] of m) m.set(i, w / k); listos.push([p, m]); } else quedan.push(p);
    }
    for (const [p, m] of listos) hecho[p] = m;
    pendientes = quedan; if (!listos.length) break;
  }
  for (const p of pendientes) { // trozo suelto sin vecinos limpios: al hueso más cercano de su lado
    V.fromBufferAttribute(P, rep[p]); const s = de[p]; let mejor = 0, d = 1e9;
    for (let i = 0; i < bones.length; i++) { if (s ? lado[i] !== s : !CUERPO.test(names[i])) continue; const x = dist(i); if (x < d) { d = x; mejor = i; } }
    hecho[p] = new Map([[mejor, 1]]);
  }
  for (let v = 0; v < n; v++) {
    const top = [...hecho[punto[v]]].sort((x, y) => y[1] - x[1]).slice(0, 4), t = top.reduce((u, e) => u + e[1], 0) || 1;
    top.forEach(([i, w], c) => { SI[v * 4 + c] = i; SW[v * 4 + c] = w / t; });
  }

  // 2) triángulos que unen dos lados fuera del hombro
  const origen = []; for (let v = 0; v < n; v++) origen.push(v);
  const pesoDe = origen.slice(), ladoV = origen.map((v) => de[punto[v]]);
  const idx = Array.from(I), copias = new Map(); let cortes = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const tri = [idx[t], idx[t + 1], idx[t + 2]];
    const firmes = tri.filter((v) => !libre[punto[v]]), ss = firmes.map((v) => ladoV[v]);
    if (new Set(ss).size < 2) continue;
    const cuenta = (g) => ss.filter((x) => x === g).length;
    const gana = ss.slice().sort((x, y) => cuenta(y) - cuenta(x) || (x === '' ? -1 : 1))[0];
    const guia = firmes.find((v) => ladoV[v] === gana);
    tri.forEach((v, e) => {
      if (libre[punto[v]] || ladoV[v] === gana) return;
      const k = `${gana}|${v}`;
      let nuevo = copias.get(k);
      if (nuevo === undefined) { nuevo = origen.length; origen.push(v); pesoDe.push(guia); ladoV.push(gana); copias.set(k, nuevo); }
      idx[t + e] = nuevo;
    });
    cortes++;
  }
  if (!cortes) return;

  // 3) cerrar lo que abrió el corte: se sigue cada borde y se rellena de triángulo en triángulo, con el color de la tela vecina
  const habia = new Set(); for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) habia.add(punto[I[t + e]] + '>' + punto[I[t + (e + 1) % 3]]);
  const clave = (v) => `${ladoV[v]}:${punto[origen[v]]}`;
  const hay = new Set(); for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) hay.add(clave(idx[t + e]) + '>' + clave(idx[t + (e + 1) % 3]));
  const sig = new Map();
  for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = idx[t + e], b = idx[t + (e + 1) % 3];
    if (hay.has(clave(b) + '>' + clave(a)) || !habia.has(punto[origen[b]] + '>' + punto[origen[a]])) continue;
    (sig.get(clave(b)) || sig.set(clave(b), []).get(clave(b))).push([b, a]);
  }
  const uvDe = []; // vértices de las tapas: [vértice nuevo, vértice que presta el color]
  const PP = (v) => new THREE.Vector3().fromBufferAttribute(P, origen[v]);
  let tapas = 0;
  for (const inicio of [...sig.keys()]) {
    let k = inicio; const lazo = [];
    while (sig.get(k)?.length && lazo.length < 2000) { const [a, b] = sig.get(k).pop(); lazo.push(a); k = clave(b); if (k === inicio) break; }
    if (k !== inicio || lazo.length < 3) continue;
    const color = lazo[lazo.length >> 1];
    const resto = lazo.map((v) => { const nv = origen.length; origen.push(origen[v]); pesoDe.push(pesoDe[v]); ladoV.push(ladoV[v]); uvDe.push([nv, color]); return nv; });
    while (resto.length >= 3) {
      let mejor = 0, d = 1e18;
      for (let i = 0; i < resto.length; i++) { const x = PP(resto[(i + resto.length - 1) % resto.length]).distanceToSquared(PP(resto[(i + 1) % resto.length])); if (x < d) { d = x; mejor = i; } }
      idx.push(resto[(mejor + resto.length - 1) % resto.length], resto[mejor], resto[(mejor + 1) % resto.length]); tapas++;
      resto.splice(mejor, 1);
    }
  }
  const colorDe = new Map(uvDe.map(([v, c]) => [v, origen[c]]));

  // escribir la geometría nueva
  const total2 = origen.length;
  const fuente = (v) => origen[v];
  for (const nombre of Object.keys(geo.attributes)) {
    if (nombre === 'skinIndex' || nombre === 'skinWeight') continue;
    const a = geo.attributes[nombre], k = a.itemSize, out = new Float32Array(total2 * k);
    for (let v = 0; v < total2; v++) {
        const de0 = nombre.startsWith('uv') && colorDe.has(v) ? colorDe.get(v) : origen[v];
      for (let c = 0; c < k; c++) out[v * k + c] = a.getComponent(de0, c);
    }
    geo.setAttribute(nombre, new THREE.BufferAttribute(out, k));
  }
  for (const nombre of Object.keys(geo.morphAttributes)) {
    geo.morphAttributes[nombre] = geo.morphAttributes[nombre].map((a) => {
      const k = a.itemSize, out = new Float32Array(total2 * k);
      for (let v = 0; v < total2; v++) for (let c = 0; c < k; c++) out[v * k + c] = a.getComponent(fuente(v), c);
      return new THREE.BufferAttribute(out, k);
    });
  }
  const si = new Uint16Array(total2 * 4), sw = new Float32Array(total2 * 4);
  for (let v = 0; v < total2; v++) {
    const f = pesoDe[v];
    for (let c = 0; c < 4; c++) { si[v * 4 + c] = SI[f * 4 + c]; sw[v * 4 + c] = SW[f * 4 + c]; }
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(total2 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  geo.computeBoundingSphere(); geo.computeBoundingBox();
  o.userData.sinVelos = geo.userData.sinVelos = cortes; total.cortes += cortes; total.tapas = (total.tapas || 0) + tapas;
}
