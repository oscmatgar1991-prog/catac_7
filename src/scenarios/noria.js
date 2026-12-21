// NORIA FUNCIONAL (Terremoto). El GLB de la noria es UNA sola malla: aquí se reparte en apoyos (fijos), rueda (gira
// sobre su eje) y 18 cabinas (suben y bajan sin volcarse) reutilizando los mismos vértices y el mismo material (solo
// cambian los índices). El jugador sube con E, viaja en la cabina, coge con F el huevo que va en una de ellas y baja
// con E. La rueda nunca se detiene.
import * as THREE from 'three';
import { terrainH } from '../terrain.js';
import { pieceInfo, centerOf } from './modelos3d.js';

// medidas en unidades del modelo normalizado (altura 1): x = plano de la rueda, z = eje de giro
const HUB_Y = 0.562, ELIPSE = 0.955, ZC = 0.03;            // eje; el aro es un poco elíptico (se respeta su forma)
const A = 0.452, B = 0.426, CY = 0.517, N = 18, PASO = Math.PI * 2 / N;
const CENTROS = [[0, 0.091], [0.155, 0.111], [0.281, 0.185], [0.381, 0.297], [0.443, 0.435], [0.45, 0.582], [0.393, 0.722], [0.292, 0.833], [0.155, 0.908],
  [0, 0.943], [-0.156, 0.91], [-0.292, 0.827], [-0.393, 0.721], [-0.452, 0.582], [-0.444, 0.436], [-0.381, 0.298], [-0.281, 0.185], [-0.154, 0.111]];
const DESPEJE_Z = 0.012;          // las cabinas pasan un poco por delante de la caseta, sin rozarla
const OMEGA = Math.PI * 2 / 46;   // una vuelta cada 46 s
const VENTANA = 0.13;             // ± radianes en los que la cabina está al alcance de la plataforma (≈ 1,9 s)
const HUEVO_EN = 5;               // cabina que lleva el huevo

// reparte los triángulos: 0 = fijo, 1 = rueda, 2+k = cabina k, -1 = descartado (resto de la cabina fundida con la caseta)
function repartir(mesh, mw) {
  const g = mesh.geometry, pos = g.attributes.position, uv = g.attributes.uv, idx = g.index.array;
  const map = mesh.material.map, img = map && map.image;
  let px = null, W = 0, H = 0;
  if (img) {
    const c = document.createElement('canvas'); W = c.width = Math.min(1024, img.width); H = c.height = Math.min(1024, img.height);
    const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, W, H); px = cx.getImageData(0, 0, W, H).data;
    map.updateMatrix();
  }
  const V = new Array(pos.count), p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(mw); V[i] = [p.x, p.y, p.z]; }
  const t2 = new THREE.Vector2();
  // los apoyos son turquesa: se reconocen por el color de su textura (las barras cruzan la zona de la rueda)
  const turquesa = (a, b, c) => {
    if (!px || !uv) return false;
    t2.set((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3).applyMatrix3(map.matrix);
    const x = Math.min(W - 1, Math.floor(((t2.x % 1) + 1) % 1 * W)), y = Math.min(H - 1, Math.floor(((t2.y % 1) + 1) % 1 * H)), k = (y * W + x) * 4;
    return px[k + 1] > 90 && px[k + 2] > 90 && px[k] < px[k + 1] * 0.62;
  };
  const grupos = new Map();
  const meter = (k, a, b, c) => { let l = grupos.get(k); if (!l) grupos.set(k, l = []); l.push(a, b, c); };
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2], va = V[a], vb = V[b], vc = V[c];
    const x = (va[0] + vb[0] + vc[0]) / 3, y = (va[1] + vb[1] + vc[1]) / 3, z = (va[2] + vb[2] + vc[2]) / 3;
    const caseta = Math.abs(x) < 0.055 && y > 0.088 && y < 0.15 && z > 0.03 && z < 0.145;
    if (caseta) continue; // parte alta de la cabina fundida: fuera
    if (Math.abs(x) < 0.05 && y > 0.045 && Math.min(va[2], vb[2], vc[2]) > 0.035 && Math.max(va[2], vb[2], vc[2]) < 0.142) { meter(0, a, b, c); continue; }
    const mz = Math.max(Math.abs(va[2] - ZC), Math.abs(vb[2] - ZC), Math.abs(vc[2] - ZC));
    const zr = Math.abs(z - ZC);
    const r = Math.hypot(x / 0.435, (y - HUB_Y) / 0.415); // 1 = aro
    const aro = (zr > 0.05 && r > 0.93 && r < 1.06) || (zr > 0.055 && r <= 0.93);
    // cabina que corresponde a este punto (la más cercana)
    let k = 1, dk = 1e9;
    for (let j = 1; j < N; j++) { const d = Math.hypot(x - CENTROS[j][0], y - CENTROS[j][1]); if (d < dk) { dk = d; k = j; } }
    const enCaja = Math.abs(x - CENTROS[k][0]) < 0.056 && y - CENTROS[k][1] > -0.064 && y - CENTROS[k][1] < 0.072;
    if (!aro && enCaja && zr < 0.066 && y > 0.037) { meter(2 + k, a, b, c); continue; }
    const fijo = y < 0.037 || (y < 0.6 && turquesa(a, b, c)) || (y < 0.14 && (zr > 0.072 || r > 1.02));
    if (fijo) { meter(0, a, b, c); continue; }
    // lo que sobra lejos del eje y fuera del aro también es de una cabina (así nada gira suelto)
    meter(!aro && r > 1.02 ? 2 + k : 1, a, b, c);
  }
  return { grupos, V };
}

// geometría que comparte los atributos del modelo y solo cambia los índices
function subGeo(src, indices) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
  g.setIndex(indices);
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (const i of indices) box.expandByPoint(p.fromBufferAttribute(src.attributes.position, i));
  g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return g;
}

export function montarNoria(K, sc, scene, { x, z, h, ry, mobile }) {
  const info = pieceInfo('noria', '*');
  if (!info) return null;
  const proto = info.proto;
  proto.updateMatrixWorld(true);
  let src = null;
  proto.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src || !src.geometry.index) return null;
  const mw = src.matrixWorld.clone();
  const { grupos } = repartir(src, mw);

  const co = centerOf(info, h, ry);
  let lo = 1e9;
  for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) lo = Math.min(lo, terrainH(x + dx * h * 0.14, z + dz * h * 0.14));
  const gy = lo - 0.1;
  const root = new THREE.Group(); root.name = 'noria';
  root.position.set(x - co.ox, gy, z - co.oz); root.rotation.y = ry; root.scale.setScalar(h);
  const malla = (indices, sombra) => {
    const m = new THREE.Mesh(subGeo(src.geometry, indices), src.material);
    m.matrixAutoUpdate = false; m.matrix.copy(mw);
    m.castShadow = sombra; m.receiveShadow = true;
    return m;
  };
  root.add(malla(grupos.get(0) || [], true));
  // rueda: T(eje) · S(elipse) · giro · S(1/elipse) · T(-eje) → gira conservando la forma del aro
  const eje = new THREE.Group(); eje.position.set(0, HUB_Y, 0); eje.scale.set(1, ELIPSE, 1);
  const giro = new THREE.Group(); eje.add(giro);
  const base = new THREE.Group(); base.scale.set(1, 1 / ELIPSE, 1); base.position.set(0, -HUB_Y / ELIPSE, 0); giro.add(base);
  base.add(malla(grupos.get(1) || [], true));
  root.add(eje);
  const cabinas = [];
  for (let k = 0; k < N; k++) {
    const origen = k === 0 ? 9 : k; // la de abajo venía fundida con la caseta: copia de la de arriba
    const g = new THREE.Group();
    const m = malla(grupos.get(2 + origen) || [], !mobile);
    g.add(m); root.add(g);
    cabinas.push({ g, origen, a: -Math.PI / 2 + k * PASO });
  }
  scene.add(root);
  root.updateMatrixWorld(true);

  const cos = Math.cos(ry), sin = Math.sin(ry);
  const mundo = (lx, ly, lz, out = new THREE.Vector3()) => out.set(root.position.x + (lx * cos + lz * sin) * h, gy + ly * h, root.position.z + (-lx * sin + lz * cos) * h);
  // ---- colisiones: la plataforma se pisa, la caseta y el pie de los apoyos chocan ----
  const bloque = (lx, lz, half, y1, tag) => { const p = mundo(lx, 0, lz); return K.solid(p.x - half, p.x + half, gy - 1, gy + y1 * h, p.z - half, p.z + half, tag); };
  const paso = 1.1 / h;
  for (let lx = -0.11; lx <= 0.111; lx += paso) for (let lz = -0.15; lz <= 0.075; lz += paso) bloque(lx, lz, 0.6, 0.036, 'mundo');
  for (const lx of [-0.035, 0.035]) bloque(lx, -0.075, 0.85, 0.086, 'mundo');
  for (const sx of [-1, 1]) for (const lz of [ZC - 0.088, ZC + 0.09]) for (let t = 0; t <= 0.25; t += 0.05) {
    const s = bloque(sx * (0.232 - t * 0.39), lz + (ZC - lz) * t * 0.5, 0.42, Math.min(0.56 * (t + 0.06), 0.18), 'mundo');
    if (s) s.round = 0.42;
  }

  const salida = mundo(0, 0, 0.15);
  salida.y = Math.max(terrainH(salida.x, salida.z), gy);
  const centro = (k, th, out) => { const a = cabinas[k].a + th; return out.set(A * Math.cos(a), CY + B * Math.sin(a), ZC + DESPEJE_Z); };
  const tmp = new THREE.Vector3(), w = new THREE.Vector3();
  const angAbajo = (k, th) => { const d = cabinas[k].a + th + Math.PI / 2; return Math.atan2(Math.sin(d), Math.cos(d)); };

  const N3 = {
    root, salida, th: 0, rider: -1, t: 0,
    reset(game) {
      this.rider = -1;
      if (game.player.noria) { game.player.noria = false; game.player.locked = false; }
    },
    // cabina más cercana a la plataforma si está dentro de la ventana
    enEstacion() {
      let best = 0, bd = 9;
      for (let k = 0; k < N; k++) { const d = Math.abs(angAbajo(k, this.th)); if (d < bd) { bd = d; best = k; } }
      return bd < VENTANA ? best : -1;
    },
    posCabina(k, out = new THREE.Vector3()) { centro(k, this.th, tmp); return mundo(tmp.x, tmp.y, tmp.z, out); },
    cerca(p) { return Math.hypot(p.pos.x - salida.x, p.pos.z - salida.z) < 5.5 && Math.abs(p.pos.y - salida.y) < 3; },
    huevo(game) { return game.levelRt && game.levelRt.items.find((it) => it.noria && !it.taken); },
    update(dt, game) {
      this.th = (this.th + OMEGA * dt) % (Math.PI * 2);
      giro.rotation.z = this.th;
      for (let k = 0; k < N; k++) {
        const c = cabinas[k], o = CENTROS[c.origen];
        centro(k, this.th, tmp);
        c.g.position.set(tmp.x - o[0], tmp.y - o[1], DESPEJE_Z);
      }
      const it = this.huevo(game);
      if (it) {
        this.posCabina(HUEVO_EN, w);
        it.x = w.x + sin * 0.55; it.y = w.y + 0.12; it.z = w.z + cos * 0.55; // en la ventana delantera de su cabina
      }
      const P = game.player;
      // si la misión termina o empieza el jefe en pleno viaje, el héroe baja a la plataforma (no se queda atrapado)
      if (this.rider >= 0 && (game.boss || game.state !== 'playing')) this.bajar(game);
      if (this.rider >= 0) {
        this.posCabina(this.rider, w);
        P.pos.set(w.x - sin * 0.2, w.y - 0.03 * h, w.z - cos * 0.2);
        P.vx = P.vy = P.vz = 0;
        P.grounded = true;
        P.facing = ry;
        if (P.model) { P.model.root.position.copy(P.pos); P.model.root.rotation.y = P.facing; }
      }
    },
    bajar(game) {
      const P = game.player;
      this.rider = -1; P.noria = false; P.locked = false;
      if (this.camAntes) game.chase.distTarget = this.camAntes;
      P.pos.copy(salida); P.pos.y += 0.05; P.vx = P.vy = P.vz = 0; P.support = null;
      if (P.model) P.model.root.position.copy(P.pos);
    },
    interact(game) { // E
      const P = game.player;
      if (this.rider >= 0) {
        if (Math.abs(angAbajo(this.rider, this.th)) > VENTANA * 1.4) { game.noriaAviso('🎡 Espera a llegar abajo para bajar'); return true; }
        this.bajar(game);
        return true;
      }
      if (!this.cerca(P) || P.locked || P.scripted || P.rescueT > 0) return false;
      const k = this.enEstacion();
      if (k < 0) { game.noriaAviso('🎡 Espera a que la cabina llegue abajo'); return true; }
      this.rider = k; P.noria = true; P.locked = true; P.support = null; P.fly = null;
      const ch = game.chase; // la cámara mira la rueda de frente: de canto, las otras cabinas taparían la tuya
      this.camAntes = ch.distTarget; ch.yaw = ry; ch.pitch = 0.2; ch.distTarget = 11;
      return true;
    },
    rescatar(game) { // F
      if (this.rider < 0) return false;
      const it = this.huevo(game);
      if (it && this.rider === HUEVO_EN) {
        if (game.guard && game.guard.blocked()) { game.noriaAviso('🛡️ Vence antes a los guardianes del huevo'); return true; }
        game.levelRt.collect(it);
      }
      return true;
    },
    prompt(game, KEY) {
      const P = game.player, it = this.huevo(game);
      if (this.rider >= 0) {
        if (it && this.rider === HUEVO_EN) return `${KEY('F', '🥚')} Rescatar huevo`;
        if (Math.abs(angAbajo(this.rider, this.th)) <= VENTANA * 1.4) return `${KEY('E', '🎡')} Bajar de la noria`;
        return '🎡 Dando la vuelta…';
      }
      if (!this.cerca(P)) return null;
      const k = this.enEstacion();
      if (k < 0) return it ? '🎡 Fíjate en la cabina del huevo y súbete cuando llegue abajo' : '🎡 Espera a la siguiente cabina';
      return `${KEY('E', '🎡')} Subir a la noria${it && k === HUEVO_EN ? ' · ¡es la cabina del huevo!' : ''}`;
    },
  };
  sc.noria = N3;
  return N3;
}
