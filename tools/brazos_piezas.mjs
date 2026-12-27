// QUÉ PUNTOS SON BRAZO: lee la segmentación por piezas de Tripo (solo lectura) y anota, para cada vértice de la malla
// de juego (PC y móvil), si es brazo izquierdo (L), derecho (R), cuerpo (c) o pieza dudosa (m).
// Uso: node tools/brazos_piezas.mjs  → src/characters/brazos.json (lo usa characters/sinvelos.js)
import fs from 'node:fs';
const base = 'file:///C:/Users/acero/AppData/Local/npm-cache/_npx/a6797f7ff67bb1f2/node_modules/';
const { NodeIO } = await import(base + '@gltf-transform/core/dist/index.js');
const { ALL_EXTENSIONS } = await import(base + '@gltf-transform/extensions/dist/index.js');
const { MeshoptDecoder } = await import(base + 'meshoptimizer/index.js');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const SEG = 'C:/Users/acero/OneDrive/Desktop/MATEO/JUEGO MATEO/imagenes para crear 3D/3D/SEGMENTACIÓN';
const HEROES = { nilo: 'NILO', lira: 'DONA', jago: 'JAGLION', kyra: 'KYRA' };
const BRAZO = /^(?:ARM|FOREARM|SHOULDER|HAND)_([LR])$/;

const salida = {};
for (const [id, carpeta] of Object.entries(HEROES)) {
  const cfg = JSON.parse(fs.readFileSync(`tools/reskin/${id}.json`, 'utf8'));
  const seg = await io.read(`${SEG}/${carpeta}/${carpeta} 3d model.glb`);
  const C = 0.01, grid = new Map(), parts = [];
  for (const nd of seg.getRoot().listNodes()) {
    const m = nd.getMesh(); if (!m) continue;
    const pid = +nd.getName().replace('tripo_part_', '');
    const a = m.listPrimitives()[0].getAttribute('POSITION'), P = new Float32Array(a.getCount() * 3), e = [0, 0, 0];
    for (let v = 0; v < a.getCount(); v++) { a.getElement(v, e); P.set(e, v * 3); }
    parts[pid] = P;
    for (const pp of cfg.posePieces || []) if (pp.pieces.includes(pid)) { // Nilo: brazos en T, bajados como en el juego
      const [px, py] = pp.pivot, c = Math.cos(pp.angle), s = Math.sin(pp.angle);
      for (let v = 0; v < P.length; v += 3) { const dx = P[v] - px, dy = P[v + 1] - py; P[v] = px + dx * c - dy * s; P[v + 1] = py + dx * s + dy * c; }
    }
    for (let v = 0; v < P.length; v += 3) { const k = `${Math.floor(P[v] / C)},${Math.floor(P[v + 1] / C)},${Math.floor(P[v + 2] / C)}`; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(pid, v); }
  }
  console.log(id, 'piezas', parts.filter(Boolean).length, '· configuradas', Object.keys(cfg.parts).length);
  const cerca = (x, y, z) => {
    const cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C); let best = 1e9, bp = -1, extra = 0;
    for (let r = 1; r <= 8 && extra < 2; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
        if (r > 1 && Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) < r) continue;
        const L = grid.get(`${cx + a},${cy + b},${cz + c}`); if (!L) continue;
        for (let k = 0; k < L.length; k += 2) { const P = parts[L[k]], v = L[k + 1], d = (P[v] - x) ** 2 + (P[v + 1] - y) ** 2 + (P[v + 2] - z) ** 2; if (d < best) { best = d; bp = L[k]; } }
      }
      if (bp >= 0) extra++;
    }
    return [bp, Math.sqrt(best)];
  };
  const etiqueta = (pid) => {
    const q = cfg.parts[pid]; if (typeof q !== 'string') return 'c';
    if (q.startsWith('MIXED')) return 'c'; // pieza de cadera junto a la mano colgando: es cuerpo
    const m = BRAZO.exec(q); return m ? m[1] : 'c';
  };

  salida[id] = [];
  for (const archivo of [`public/models/${id}.glb`, `public/models/m/${id}.glb`]) {
    const doc = await io.read(archivo), root = doc.getRoot(), skin = root.listSkins()[0], joints = skin.listJoints();
    const ibm = skin.getInverseBindMatrices().getArray();
    const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
    const bind = joints.map((j, i) => mul(j.getWorldMatrix(), Array.from(ibm.slice(i * 16, i * 16 + 16))));
    const prim = root.listMeshes()[0].listPrimitives()[cfg.prim || 0];
    const PA = prim.getAttribute('POSITION'), JA = prim.getAttribute('JOINTS_0'), WA = prim.getAttribute('WEIGHTS_0'), n = PA.getCount();
    const p = [0, 0, 0], jj = [0, 0, 0, 0], ww = [0, 0, 0, 0], et = []; let lejos = 0;
    for (let v = 0; v < n; v++) {
      PA.getElement(v, p); JA.getElement(v, jj); WA.getElement(v, ww);
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < 4; k++) { if (!ww[k]) continue; const M = bind[jj[k]]; x += ww[k] * (M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]); y += ww[k] * (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]); z += ww[k] * (M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]); }
      const [pid, d] = cerca(x, y, z);
      if (pid < 0 || d > 0.02) { et.push('m'); lejos++; } else et.push(etiqueta(pid));
    }
    let rle = '', k = 0;
    while (k < n) { let j = k; while (j < n && et[j] === et[k]) j++; rle += (j - k) + et[k]; k = j; }
    const cuenta = et.reduce((o, e) => (o[e] = (o[e] || 0) + 1, o), {});
    console.log(' ', archivo, 'vértices', n, JSON.stringify(cuenta), 'sin pieza clara', lejos);
    salida[id].push({ verts: n, rle });
  }
}
fs.writeFileSync('src/characters/brazos.json', JSON.stringify(salida));
console.log('-> src/characters/brazos.json', fs.statSync('src/characters/brazos.json').size, 'bytes');
