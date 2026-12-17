import * as THREE from 'three';
import { CFG, setTerrain, terrainH, smoothstep, lerp, n2, pathDist, setStartSafe, makeDescriptor, placeSigns, paintRefugeAndStart } from './common.js';
import { modelBatch, placeModel, halfSize, pieceInfo } from './modelos3d.js';
import { buildRockGrid, buildLocalRocks } from './rockgrid.js';
import { createApocaliaNuevoFX } from './apocalia_nuevo_fx.js';

/* ======================================================================
   APOCALIA — MUNDO RECONSTRUIDO CON LOS OBJETOS 3D DEL PROYECTO (sin malla base)
   El mundo ya no parte del modelo único «MUNDO APOCALIA.glb»: el relieve es una función de altura propia y todo lo
   que se ve encima son piezas de la carpeta MUNDOS (edificios, ruinas, catedral, castillo, torre, rocas de lava, árboles
   muertos, el huevo y la nave), colocadas por zonas con un plano de calles. El modelo anterior sigue en
   apocalia.js y public/models/apocalia (para volver a él basta cambiar una línea en scenarios/index.js).

   COMPOSICIÓN (x → este, z → sur; el refugio y el inicio están donde estaban):
   · el OJO VIGILANTE flota sobre la PLATAFORMA DEL OJO (la meseta central, entre arcos de piedra) y se ve desde todo el mapa
   · el HUEVO, en la cima del SANTUARIO (colina al noreste), con el sendero iluminado que sube hasta él
   · la NAVE, aterrizada en la PLAZA DE LA NAVE (explanada llana junto al inicio), con balizas y torres de vigilancia
   · el DISTRITO ALTO (rascacielos y ruinas al norte), la CATEDRAL, el CASTILLO, el CRÁTER DE FUEGO y el barrio del refugio
   · el borde de la isla: acantilado, barrera de energía y rocas flotantes de lava por debajo
   ====================================================================== */

export const seed = 9909;
const VOID_Y = -48;
const IC = { x: -4, z: 0 }, AX = 92, AZ = 80;                      // isla: elipse con bordes irregulares
const DAIS = { x: -2, z: -8, y: 9.5, flat: 12, outer: 30 };         // plataforma del ojo
const MESA = { x: 52, z: -50, y: 14, flat: 9, outer: 36 };          // santuario del huevo
const NAVEP = { x: 12, z: 32, y: 4.3, flat: 15, outer: 25 };        // plaza de la nave
const CRATER = { x: 50, z: 42, r: 15 };                             // cráter de fuego
const SAFE_Y = 4.03;

const look = {
  horizon: 0x6a3a5e, zenith: 0x160e26, cloudLo: [0.16, 0.08, 0.16], cloudHi: [0.7, 0.4, 0.55], cover: 0.78, fog: 0x3e2a44, fogD: 0.0048,
  hemi: [0xc8b0d8, 0x2a2030, 0.85], sun: [0xffc8b0, 1.7], exposure: 1.0, lightning: true,
  precip: { color: [0.62, 0.5, 0.58], alpha: 0.16, speed: 3, len: 0.1, wind: [1.6, 0, 0.6] }, // ceniza y polvo de energía que cae despacio
};

// borde de la isla: >0 dentro. (suma de una elipse y dos ruidos: bahías y penínsulas)
export const edgeAt = (x, z) => {
  const dx = (x - IC.x) / AX, dz = (z - IC.z) / AZ;
  return 1 - (dx * dx + dz * dz) + 0.34 * (n2(x + 90, z - 40, 0.018, 3) - 0.5) + 0.07 * (n2(x - 30, z + 60, 0.07, 2) - 0.5);
};
export const onIsland = (x, z, m = 0.05) => edgeAt(x, z) > m;
// relieve caminable de las rocas flotantes que rodean la isla (se rellena en build(); NaN = no hay roca)
let ROCK = null;
const rockAt = (x, z) => (ROCK ? ROCK.at(x, z) : NaN);
// rocas sueltas de la isla: cada una con su propio mapa de alturas hecho con su malla (en lugar de una caja de colisión)
let SMALL = null;
const smallAt = (x, z) => (SMALL ? SMALL.at(x, z) : NaN);
const ROCK_FILES = new Set(['rocas', 'rock_pile', 'ap_rockw']);

// calles (polilíneas): el plano del mapa. Ningún objeto se coloca sobre ellas.
const RING = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [DAIS.x + Math.cos(a) * 47, DAIS.z + Math.sin(a) * 41]; });
export const ROADS = {
  refugio: [[-70, 19], [-54, 17], [-38, 14], [-22, 14], [-8, 14], [6, 22], [12, 32]],
  ojo: [[-8, 14], [-6, 2], [-2, -8]],
  anillo: RING,
  huevo: [[RING[0][0], RING[0][1]], [56, -14], [58, -30], [56, -42], [MESA.x, MESA.z]],
  oeste: [[-66, 17], [-68, -8], [-58, -30], [-44, -38]],
  nave: [[12, 32], [30, 24], [44, 22]],
  sur: [[12, 32], [14, 46], [-4, 56], [-24, 58]],
  crater: [[30, 24], [40, 36], [50, 42]],
  norte: [[DAIS.x, RING[3][1]], [-4, -64], [-20, -70]],
};
const roadDist = (x, z) => { let d = 1e9; for (const k in ROADS) d = Math.min(d, pathDist(x, z, ROADS[k]).d); return d; };

// altura del suelo
function Hbase(x, z) {
  const e = edgeAt(x, z);
  if (e <= 0) return VOID_Y;
  let h = 4 + 2.0 * (n2(x, z, 0.03) - 0.5);
  h -= 1.8 * (1 - smoothstep(0, 0.12, e));                                                              // el borde baja un poco
  const sh = (c, a, b) => smoothstep(c.outer, c.flat, Math.hypot(x - c.x, z - c.z)) * (b - a);
  const dd = Math.hypot(x - DAIS.x, z - DAIS.z);
  h = lerp(h, DAIS.y, smoothstep(DAIS.outer, DAIS.flat, dd));                                             // plataforma del ojo
  h = lerp(h, MESA.y, smoothstep(MESA.outer, MESA.flat, Math.hypot(x - MESA.x, z - MESA.z)));             // santuario del huevo
  h = lerp(h, NAVEP.y, smoothstep(NAVEP.outer, NAVEP.flat, Math.hypot(x - NAVEP.x, z - NAVEP.z)));        // plaza de la nave
  h = lerp(h, 4.08, smoothstep(16, 10, Math.hypot(x - CFG.SAFE.x, z - CFG.SAFE.z)));                      // refugio (sobre su disco)
  const dc = Math.hypot(x - CRATER.x, z - CRATER.z);
  h -= 2.6 * smoothstep(CRATER.r, 3, dc);                                                                 // cráter de fuego
  // las calles aplanan el relieve a lo largo de su recorrido (suave): ruta clara y sin baches
  const rd = roadDist(x, z);
  if (rd < 9) h = lerp(h, lerp(4.4, h, 0.35), smoothstep(9, 3.5, rd) * 0.6 * (1 - smoothstep(0.5, 0, dd / 60)));
  if (e < 0.06) h = lerp(VOID_Y, h, smoothstep(0, 0.06, e));                                              // acantilado
  return h;
}
// suelo de colisión = el mayor entre la isla y el relieve de las formaciones rocosas (que sigue su forma real, sin planos)
const ROCK_LIFT = 0.3;
function rockOver(x, z) { const rk = rockAt(x, z); return rk === rk && rk > Hbase(x, z) + ROCK_LIFT ? rk : NaN; }
function H(x, z) {
  const b = Hbase(x, z), rk = rockAt(x, z);
  let h = rk === rk && rk > b + ROCK_LIFT ? rk : b;
  const sk = smallAt(x, z);
  return sk === sk && sk > h + 0.1 ? sk : h;
}
// cuánto sube una roca suelta el suelo de colisión sobre el terreno dibujado (la malla del terreno sigue la base: la roca se ve por su modelo)
const smallRaise = (x, z) => { const sk = smallAt(x, z); if (sk !== sk) return 0; const r = sk - Hbase(x, z); return r > 0.1 ? r : 0; };

export function build(K, { scene, mobile }) {
  setStartSafe({ x: 29.75, z: 21.25 }, { x: -73.75, z: 18.25, y: SAFE_Y, r: 8 });
  setTerrain(H);
  const T = CFG.START, S = CFG.SAFE;
  const R = K.rng, rr = (a, b) => R.range(a, b);
  const M = modelBatch();
  const rockInst = [];                                  // rocas sueltas colocadas (para su mapa de alturas)
  const Mnull = { add: () => true };                    // pieza retirada: se recorre igual (mismas tiradas, el resto del mapa no se mueve) pero no se dibuja ni tiene colisión
  const Mrec = { add: (f, pc, t) => { const ok = M.add(f, pc, t); if (ok && ROCK_FILES.has(f)) rockInst.push({ file: f, piece: pc, ...t }); return ok; } };
  const placed = [];
  const arenaC = { x: S.x + 16 * ((T.x - S.x) / Math.hypot(T.x - S.x, T.z - S.z)), z: S.z + 16 * ((T.z - S.z) / Math.hypot(T.x - S.x, T.z - S.z)) };

  /* ---------- sitio libre para un objeto ---------- */
  const free = (x, z, r, o = {}) => {
    const e = edgeAt(x, z);
    if (e < (o.rim ? 0.02 : 0.13 + r / 120)) return false;
    if (Math.hypot(x - S.x, z - S.z) < 17 + r || Math.hypot(x - T.x, z - T.z) < 13 + r || Math.hypot(x - arenaC.x, z - arenaC.z) < 15 + r) return false;
    if (!o.road && roadDist(x, z) < 4.2 + r * 0.45) return false;
    if (!o.dais && Math.hypot(x - DAIS.x, z - DAIS.z) < DAIS.flat + 2 + r) return false;
    if (!o.mesa && Math.hypot(x - MESA.x, z - MESA.z) < MESA.flat + 3 + r) return false;
    if (!o.nave && Math.hypot(x - NAVEP.x, z - NAVEP.z) < NAVEP.flat + 3 + r) return false;
    if (Math.hypot(x - CRATER.x, z - CRATER.z) < 4 + r * 0.5 && !o.crater) return false;
    if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + (o.gap ?? 1.5))) return false;
    // suelo casi llano bajo la huella
    let lo = H(x, z), hi = lo;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, h = H(x + Math.cos(a) * r, z + Math.sin(a) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > Math.max(1.4, r * (o.slope ?? 0.35))) return false; return true;
  };
  // coloca `file` (altura h) en el sitio (x, z) si cabe; si no, lo busca a su alrededor (hasta `tries` intentos)
  const put = (file, h, x, z, o = {}) => {
    const ry = o.ry ?? rr(0, Math.PI * 2);
    const r = (halfSize(file, '*', h, ry) || h * 0.4) * (o.solid === false ? 0.6 : 1) + 0.3;
    for (let i = 0; i < (o.tries ?? 30) * 3; i++) {
      const g = 1 + Math.min(i, 60) / 10, px = x + (i ? rr(-1, 1) * (o.spread ?? 7) * g : 0), pz = z + (i ? rr(-1, 1) * (o.spread ?? 7) * g : 0);
      if (!free(px, pz, r, o)) continue;
      const yaw = o.face ? Math.atan2(o.face.x - px, o.face.z - pz) + (o.faceAdd || 0) : ry;
      const res = placeModel(K, o.hide ? Mnull : Mrec, file, '*', { x: px, z: pz, h, ry: yaw, sink: o.sink ?? 0.15, solidK: o.solidK ?? 0.78, topK: o.topK ?? 0.95, solid: o.solid !== false && !ROCK_FILES.has(file) && !o.hide, tag: o.tag || 'building' });   // (las rocas no llevan caja: su suelo sale de su malla)
      if (res) { placed.push({ x: px, z: pz, r }); return { ...res, r, ry: yaw }; }
      return null;
    }
    // piezas imprescindibles: búsqueda en espiral alrededor del punto deseado hasta encontrar hueco
    if (o.must && !o._spiral) {
      for (let d = 4; d <= 90; d += 3) for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2 + d, r2 = put(file, h, x + Math.cos(a) * d, z + Math.sin(a) * d, { ...o, tries: 1, _spiral: true, must: false });
        if (r2) return r2;
      }
    }
    return null;
  };
  const have = (f) => !!pieceInfo(f, '*');

  /* ---------- 1. EL OJO: arcos de piedra rodeando la plataforma central ---------- */
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2, x = DAIS.x + Math.cos(a) * 18, z = DAIS.z + Math.sin(a) * 18;
    if (have('ap_puerta')) put('ap_puerta', 10, x, z, { dais: true, face: { x: DAIS.x, z: DAIS.z }, solidK: 0.6, topK: 0.9, spread: 2, tries: 6, hide: true });   // (los arcos de piedra de la plataforma del Ojo se retiraron a petición)
    else put('stone_ruins', 9.5, x, z, { dais: true, face: { x: DAIS.x, z: DAIS.z }, solidK: 0.6, topK: 0.9, spread: 2, tries: 6, hide: true });
  }

  /* ---------- 2. DISTRITO ALTO (norte): rascacielos y ruinas de la ciudad ---------- */
  const N0 = { x: -34, z: -52 };
  for (let i = 0; i < 5; i++) put('edificios', rr(24, 32), N0.x + rr(-24, 28), N0.z + rr(-16, 12), { face: { x: DAIS.x, z: DAIS.z }, faceAdd: rr(-0.5, 0.5), tries: 40, spread: 10 });
  for (let i = 0; i < 4; i++) put('edificio2', rr(16, 22), N0.x + rr(-26, 30), N0.z + rr(-16, 14), { face: { x: DAIS.x, z: DAIS.z }, faceAdd: rr(-0.4, 0.4), tries: 40, spread: 10 });
  // (las ruinas de arcos de piedra ya no se dibujan; su sitio sigue reservado. En el primer hueco del norte va un CASTILLO más,
  //  del mismo modelo que el del sur: solo uno aquí y otro en el oeste, para no cargar el mundo)
  const extraCastles = [];                               // sitios reservados para castillos extra (se resuelven tras el castillo principal)
  for (let i = 0; i < 5; i++) {
    const x = N0.x + rr(-30, 36), z = N0.z + rr(-20, 16);
    if (i === 0 && have('castillo_fantasia')) { extraCastles.push({ x, z, sizes: [15, 12, 9.5] }); continue; }
    put(have('ap_ruinas') ? 'ap_ruinas' : 'casa_ruinas', rr(9, 12), x, z, { tries: 40, spread: 10, hide: true });
  }   // (las ruinas de arcos de piedra se retiraron a petición)
  put('hospital', 13, -48, -16, { must: true, face: { x: -20, z: -12 }, tries: 40, spread: 8 });
  put('catedral', 27, -6, -46, { must: true, face: { x: DAIS.x, z: DAIS.z }, solidK: 0.7, tries: 40, spread: 6 });

  /* ---------- 3. OESTE (refugio) y SUR: ruinas bajas, castillo ---------- */
  for (let i = 0; i < 4; i++) {
    const x = -58 + rr(-10, 10), z = -2 + rr(-18, 22);
    if (i === 0 && have('castillo_fantasia')) { extraCastles.push({ x, z, sizes: [14, 11, 9] }); continue; }
    put(have('ap_ruinas') ? 'ap_ruinas' : 'casa_ruinas', rr(8, 11), x, z, { tries: 40, hide: true });
  }
  put('stone_ruins', 8, -52, 38, { tries: 30, hide: true });
  const bigCastle = put('castillo_fantasia', 22, -22, 52, { must: true, face: { x: -8, z: 14 }, tries: 40, spread: 8 });
  // dos castillos más (mismo modelo, algo más pequeños) en el sitio de las ruinas retiradas; si no caben, ese sitio queda reservado como antes
  for (const ec of extraCastles) {
    const ok = ec.sizes.some((h) => put('castillo_fantasia', h, ec.x, ec.z, { face: { x: DAIS.x, z: DAIS.z }, tries: 80, spread: 22 }));
    if (!ok) put(have('ap_ruinas') ? 'ap_ruinas' : 'casa_ruinas', 9, ec.x, ec.z, { tries: 40, spread: 10, hide: true });
  }
  // el castillo grande podía quedar con la base sobre el abismo (enterrado a -48 m y sin verse): se busca un sitio firme, sin tocar el azar del resto del mapa
  if (have('castillo_fantasia') && (!bigCastle || bigCastle.y < 0)) {
    let done = false;
    for (const hh of [22, 19, 16, 13]) {
      const rb = (halfSize('castillo_fantasia', '*', hh, 0) || hh * 0.5) + 0.3; let best = null, bd = 1e9;
      for (let x = -90; x <= 90; x += 3) for (let z = -90; z <= 90; z += 3) {
        const d = Math.hypot(x + 22, z - 52); if (d >= bd || !free(x, z, rb, {})) continue;
        const cc = H(x, z); let ok = true;
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) if (H(x + a * rb * 0.9, z + b * rb * 0.9) < cc - 6) { ok = false; break; }
        if (ok) { bd = d; best = { x, z }; }
      }
      if (best && put('castillo_fantasia', hh, best.x, best.z, { ry: 0, face: { x: DAIS.x, z: DAIS.z }, tries: 1 })) { done = true; break; }
    }
  }
  for (let i = 0; i < 3; i++) put('edificio2', rr(14, 18), rr(-20, 20), rr(52, 62), { face: { x: 0, z: 20 }, tries: 40, spread: 10 });
  put('templo', 11, 64, 4, { face: { x: DAIS.x, z: DAIS.z }, tries: 30 });

  /* ---------- 4. PLAZA DE LA NAVE: torres de vigilancia y restos ---------- */
  for (const [dx, dz] of [[-17, -8], [17, -8], [-15, 14], [18, 14]]) put('torre_roca', rr(9, 11), NAVEP.x + dx, NAVEP.z + dz, { nave: true, face: { x: NAVEP.x, z: NAVEP.z }, tries: 10, spread: 3, solidK: 0.6 });
  // coches de policía con sus cuatro RUEDAS de RUEDA.glb (la carrocería las traía fundidas y deformes): se colocan sobre los pasos de rueda
  const conRuedas = (res) => {
    if (!res || !have('ap_coche') || !have('rueda')) return res;
    const Hc = res.h, dia = 0.37 * Hc, c = Math.cos(res.ry), sn = Math.sin(res.ry);
    for (const [lx, lz] of [[0.47, -0.75], [-0.47, -0.75], [0.47, 0.9], [-0.47, 0.9]]) {
      M.add('rueda', '*', { x: res.x + (lx * c + lz * sn) * Hc, y: res.y + 0.18 * Hc - dia / 2, z: res.z + (-lx * sn + lz * c) * Hc, h: dia, ry: res.ry + Math.PI / 2 });
    }
    return res;
  };
  conRuedas(put(have('ap_coche') ? 'ap_coche' : 'camion', 4.4, NAVEP.x - 30, NAVEP.z - 6, { must: true, tries: 20 }));
  conRuedas(put(have('ap_coche') ? 'ap_coche' : 'camion', 4.4, NAVEP.x - 8, NAVEP.z - 40, { tries: 20, spread: 6 }));
  put(have('ap_heli') ? 'ap_heli' : 'helicoptero', 6, NAVEP.x + 32, NAVEP.z + 22, { tries: 20 });
  // pórticos de cristal: marcan las tres entradas importantes (refugio → mundo, plaza de la nave, ascenso al huevo); sin colisión, se cruzan andando
  const gate = (pts, d, h) => {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      if (acc + l >= d) {
        for (const dd of [0, 5, -5, 10, -10, 15, -15]) { const t = Math.max(0, Math.min(1, (d + dd - acc) / l)), x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (put('ap_portal', h, x, z, { road: true, solid: false, ry: Math.atan2(bx - ax, bz - az), tries: 1, gap: 0, slope: 0.6 })) return true; }
        return null;
      }
      acc += l;
    }
    return null;
  };
  if (have('ap_portal')) { gate(ROADS.nave, 34, 12); gate(ROADS.huevo, 60, 12); gate(ROADS.refugio, 30, 12); }
  // el casco de Cerbero, vigilante mecánico de la ciudad, junto a la plataforma del ojo
  if (have('ap_cerbero')) {
    // la cabeza de Cerbero se ve ENTERA: en campo abierto, lejos del borde y de las paredes de roca (antes quedaba pegada a un acantilado)
    const r0 = (halfSize('ap_cerbero', '*', 13, 0) || 6) + 1.5, A = { x: DAIS.x + 22, z: DAIS.z + 12 };
    let best = null, bd = 1e9;
    for (let x = -80; x <= 80; x += 2) for (let z = -80; z <= 80; z += 2) {
      if (edgeAt(x, z) < 0.38) continue;
      const d = Math.hypot(x - A.x, z - A.z);
      if (d < bd && free(x, z, r0, {})) { bd = d; best = { x, z }; }
    }
    const spot = best || A;
    put('ap_cerbero', 13, spot.x, spot.z, { must: true, face: { x: DAIS.x, z: DAIS.z }, tries: 4, spread: 2, solidK: 0.6, sink: -0.35 });
  }
  // torres de orbe azul: faros del mundo
  if (have('ap_torre')) for (const [x, z] of [[20, -40], [-70, -44], [70, -12], [-20, 62]]) put('ap_torre', 17, x, z, { must: true, face: { x: DAIS.x, z: DAIS.z }, tries: 30, spread: 10, solidK: 0.55 });
  // muros de runas azules: ruinas bajas que cierran espacios de combate sin tapar las rutas
  if (have('ap_muros')) for (let i = 0; i < Math.round(14 * K.density); i++) put('ap_muros', rr(4, 6), rr(-90, 86), rr(-76, 76), { tries: 20, spread: 6, solidK: 0.5 });

  /* ---------- 5. CRÁTER DE FUEGO: rocas de lava y árboles ardiendo ---------- */
  for (let i = 0; i < 9; i++) { const a = rr(0, 6.28), d = rr(9, 19); put('rocas', rr(3, 6), CRATER.x + Math.cos(a) * d, CRATER.z + Math.sin(a) * d, { crater: true, slope: 0.9, tries: 8, spread: 3, solidK: 0.6 }); }
  for (let i = 0; i < 6; i++) { const a = rr(0, 6.28), d = rr(14, 26); put('arbolfuego', rr(6, 9), CRATER.x + Math.cos(a) * d, CRATER.z + Math.sin(a) * d, { tries: 8, spread: 4, solid: true, solidK: 0.25, topK: 0.7, tag: 'tree' }); }

  /* ---------- 6. SANTUARIO DEL HUEVO: rocas y árbol mágico ---------- */
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + rr(-0.2, 0.2), d = MESA.flat + rr(10, 17); put('rocas', rr(3, 5), MESA.x + Math.cos(a) * d, MESA.z + Math.sin(a) * d, { mesa: true, slope: 0.9, tries: 8, spread: 3, solidK: 0.6 }); }
  if (have('arbol_encantado')) put('arbol_encantado', 15, MESA.x - 22, MESA.z + 10, { must: true, mesa: true, tries: 20, solidK: 0.2, topK: 0.6, tag: 'tree' });

  /* ---------- 7. árboles muertos, rocas y escombros por todo el mapa ---------- */
  const sprinkle = (file, n, hMin, hMax, o) => {
    for (let i = 0; i < Math.round(n * K.density); i++) {
      for (let t = 0; t < 14; t++) {
        const x = rr(-96, 90), z = rr(-82, 82);
        if (put(file, rr(hMin, hMax), x, z, { tries: 1, ...o })) break;
      }
    }
  };
  sprinkle('arbolseco', 22, 6, 10, { solidK: 0.25, topK: 0.7, tag: 'tree' });
  if (have('arbol_seco_fantasia')) sprinkle('arbol_seco_fantasia', 10, 7, 11, { solidK: 0.25, topK: 0.7, tag: 'tree' });
  sprinkle('rock_pile', 18, 2.2, 4, { solidK: 0.7 });
  sprinkle('rocas', 6, 2.5, 4.5, { solidK: 0.6 });
  if (have('ap_rockw')) sprinkle('ap_rockw', 14, 3, 5.5, { solidK: 0.6 });
  // rocas pegadas al borde (sin colisión: la barrera ya impide el paso) para que el acantilado no quede desnudo
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rr(-0.1, 0.1);
    for (let d = 150; d > 40; d -= 2) {
      const x = IC.x + Math.cos(a) * d * (AX / 100), z = IC.z + Math.sin(a) * d * (AZ / 100);
      if (edgeAt(x, z) > 0.07) { put(i % 3 === 0 && have('ap_rockw') ? 'ap_rockw' : i % 2 ? 'rocas' : 'rock_pile', rr(4, 8), x, z, { rim: true, road: false, tries: 2, spread: 1, solid: false, sink: 0.4 }); break; }
    }
  }

  /* ---------- 8. ROCAS FLOTANTES DE LAVA (MONTANA.glb) bajo y alrededor de la isla ---------- */
  const rockItems = [];
  if (have('montana')) {
    const rm = R;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + rm.range(-0.15, 0.15), d = rm.range(1.12, 1.6);
      const x = IC.x + Math.cos(a) * AX * d, z = IC.z + Math.sin(a) * AZ * d, h = rm.range(26, 56);
      const it = { x, y: rm.range(-34, -4), z, h, ry: rm.range(0, 6.28) };
      M.add('montana', '*', it); rockItems.push(it);
    }
    // bajo la propia isla (se ven desde el borde)
    for (let i = 0; i < 6; i++) { const a = rm.range(0, 6.28), d = rm.range(0.4, 0.75), h = rm.range(34, 52); M.add('montana', '*', { x: IC.x + Math.cos(a) * AX * d, y: -14 - h, z: IC.z + Math.sin(a) * AZ * d, h, ry: rm.range(0, 6.28) }); }
    // RELIEVE CAMINABLE: la cara de arriba de cada formación (las mallas que se ven) pasa a ser terreno de colisión
    ROCK = buildRockGrid('montana', '*', rockItems, { x0: -176, z0: -176, size: 352 });
    // lo ya construido sobre la isla (edificios, ruinas, rocas y piezas colocadas) conserva su suelo: la roca no sube bajo sus pies
    if (ROCK) {
      // (solo la huella exacta de cada sólido: fuera de ella el suelo sigue a la roca que se ve, así el personaje nunca queda metido dentro de un saliente)
      for (const sd of K.solids) if (sd.tag !== 'static' && sd.y1 > 0) ROCK.carve(sd.x0 + 0.5, sd.x1 - 0.5, sd.z0 + 0.5, sd.z1 - 0.5);
    }
  }

  // MAPA DE ALTURAS DE CADA ROCA SUELTA (con su propia malla)
  SMALL = buildLocalRocks(rockInst);

  /* ---------- 9. BARRERA DEL BORDE: sólidos invisibles (nadie cae al abismo) ---------- */
  {
    // (donde una formación rocosa sigue el borde de la isla el muro se abre: se pasa andando de la isla a la roca)
    const inB = (i, j) => { const e = edgeAt(i + 0.5, j + 0.5); if (!(e <= 0.02 && e > -0.1)) return false; const rk = rockOver(i + 0.5, j + 0.5); return !(rk === rk); };
    for (let j = -104; j < 100; j++) {
      let run = null;
      for (let i = -112; i <= 104; i++) {
        const b = inB(i, j);
        if (b && !run) run = i;
        if ((!b || i === 104) && run !== null) { K.solid(run, i, VOID_Y - 5, 60, j, j + 1, 'abyss_wall'); run = null; }   // (etiqueta propia: no se puede pisar su parte de arriba y la nave la ignora)
      }
    }
  }

  /* ---------- 10. rescates, escondites y puntos de interés ---------- */
  const zoneOf = (x, z) => Math.hypot(x - DAIS.x, z - DAIS.z) < 30 ? 'plataforma del ojo' : Math.hypot(x - NAVEP.x, z - NAVEP.z) < 24 ? 'plaza de la nave' : Math.hypot(x - MESA.x, z - MESA.z) < 32 ? 'santuario del huevo' : Math.hypot(x - CRATER.x, z - CRATER.z) < 28 ? 'cráter de fuego' : x < -45 ? 'barrio del refugio' : z < -30 ? 'distrito alto' : z > 40 ? 'ciudad sur' : 'avenida del anillo';
  const cands = [];
  for (const k in ROADS) {
    const pts = ROADS[k];
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const n = Math.max(2, Math.round(len / 15));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      let d = t * len, q = pts[0];
      for (let s = 1; s < pts.length; s++) { const l = Math.hypot(pts[s][0] - pts[s - 1][0], pts[s][1] - pts[s - 1][1]); if (d <= l) { const u = d / l; q = [lerp(pts[s - 1][0], pts[s][0], u), lerp(pts[s - 1][1], pts[s][1], u)]; break; } d -= l; }
      const x = q[0] + rr(-3, 3), z = q[1] + rr(-3, 3);
      if (!onIsland(x, z, 0.14) || Math.hypot(x - S.x, z - S.z) < 15 || Math.hypot(x - T.x, z - T.z) < 6 || Math.hypot(x - arenaC.x, z - arenaC.z) < 13) continue;
      if (cands.some((c) => Math.hypot(c[0] - x, c[1] - z) < 9)) continue;
      cands.push([x, z]);
    }
  }
  for (const [x, z] of cands) K.cand('street', x, H(x, z), z, { zone: zoneOf(x, z), type: 'ground' });
  // repisas con herramienta (cuerda o piolet): la azotea de los edificios altos
  let li = 0;
  for (const s of K.solids) {
    if (s.tag !== 'building' || li >= 8 || s.y1 - s.y0 < 6 || s.y1 - s.y0 > 14) continue;
    const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
    if (!onIsland(cx, cz, 0.15) || cands.some((c) => Math.hypot(c[0] - cx, c[1] - cz) < 6)) continue;
    K.cand('ledge', cx, s.y1 + 0.02, cz, { zone: 'azoteas en ruinas', needsTool: li % 2 ? 'rope' : 'piolet' }); li++;
  }
  cands.forEach(([x, z], i) => { if (i % 3 === 0) K.site('road', x, z, (i * 1.7) % 3.14); });
  placeSigns(K, [[-60, 17], [-36, 12], [-8, 14], [14, 30], [44, 20], [56, -22]]);

  /* ---------- 11. EL HUEVO (santuario) y LA NAVE (plaza) ---------- */
  const eggY = MESA.y + 1.5;
  const medals = [{ x: MESA.x, y: eggY, z: MESA.z, kind: 'medal', secret: 'base', solid: true }];
  const vehicles = [{ type: 'ship', x: NAVEP.x, z: NAVEP.z, ry: Math.atan2(S.x - NAVEP.x, S.z - NAVEP.z) + Math.PI / 2 }];
  placed.push({ x: NAVEP.x, z: NAVEP.z, r: 9 });

  M.flush(scene);

  /* ---------- 12. minimapa y suelo pintado ---------- */
  const edgeBand = (x, z) => edgeAt(x, z) < 0.07;
  const paint = () => K.paintGround({
    colorAt: (x, z, h, sl) => {
      const e = edgeAt(x, z);
      if (e <= 0) return [24, 14, 34];
      const v = n2(x, z, 0.09), w = n2(x + 50, z, 0.2);
      if (e < 0.06 || sl > 1.5) return [46 + 14 * v, 38 + 10 * v, 54 + 10 * v];                          // acantilado de roca oscura
      let c = [70 + 16 * v, 62 + 12 * v, 84 + 14 * v];                                                    // ceniza violeta
      const dd = Math.hypot(x - DAIS.x, z - DAIS.z), dn = Math.hypot(x - NAVEP.x, z - NAVEP.z), dm = Math.hypot(x - MESA.x, z - MESA.z), dc = Math.hypot(x - CRATER.x, z - CRATER.z);
      const rd = roadDist(x, z);
      if (rd < 4.2) c = [104 + 10 * w, 100 + 10 * w, 118 + 10 * w];                                       // calzada
      if (rd > 4.2 && rd < 4.55) c = [160, 154, 176];                                                      // línea de borde
      if (dd < DAIS.flat + 1) c = [118 + 8 * w, 112 + 8 * w, 138];                                         // plataforma del ojo
      if (dn < NAVEP.flat) c = [84 + 8 * w, 86 + 8 * w, 104 + 6 * w];                                     // plaza de la nave
      if (dm < MESA.flat) c = [96 + 10 * w, 74, 124];                                                     // santuario
      if (dc < CRATER.r) { const k = dc / CRATER.r; c = [lerp(150, 64, k) + 10 * v, lerp(58, 34, k) + 6 * v, lerp(30, 38, k)]; }
      if (dc < 4.5) c = [214, 96, 34];                                                                    // núcleo fundido
      if (n2(x - 70, z + 30, 0.05) > 0.7 && rd > 5) c = [c[0] * 0.62, c[1] * 0.6, c[2] * 0.66];           // hollín
      return c;
    },
    draw: (g, px, sz) => {
      const ring = (x, z, r, col, lw, dash = null) => { g.strokeStyle = col; g.lineWidth = sz(lw); g.setLineDash(dash ? dash.map(sz) : []); g.beginPath(); g.arc(px(x), px(z), sz(r), 0, 6.283); g.stroke(); g.setLineDash([]); };
      // runas: plataforma del ojo, santuario y plaza de la nave
      ring(DAIS.x, DAIS.z, DAIS.flat - 1, 'rgba(176,106,255,.9)', 0.35); ring(DAIS.x, DAIS.z, DAIS.flat - 4, 'rgba(89,216,255,.7)', 0.25, [1.4, 0.8]); ring(DAIS.x, DAIS.z, 3, 'rgba(255,90,60,.9)', 0.5);
      ring(MESA.x, MESA.z, MESA.flat - 1, 'rgba(176,106,255,.9)', 0.3); ring(MESA.x, MESA.z, 4.5, 'rgba(89,216,255,.8)', 0.25, [1, 0.7]);
      ring(NAVEP.x, NAVEP.z, 11, 'rgba(89,216,255,.9)', 0.4); ring(NAVEP.x, NAVEP.z, 8.2, 'rgba(176,106,255,.8)', 0.3, [1.6, 1]);
      g.fillStyle = 'rgba(89,216,255,.85)'; g.font = `bold ${sz(7)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', px(NAVEP.x), px(NAVEP.z));
      // grietas de energía (calientes) alrededor del cráter y en rincones del mapa
      const crack = (x, z, n, step) => {
        let a = rr(0, 6.28); g.beginPath(); g.moveTo(px(x), px(z));
        for (let i = 0; i < n; i++) { a += rr(-0.7, 0.7); x += Math.cos(a) * step; z += Math.sin(a) * step; g.lineTo(px(x), px(z)); }
        g.stroke();
      };
      for (const [col, lw] of [['rgba(255,70,30,.28)', 1.5], ['rgba(255,150,60,.9)', 0.35]]) {
        g.strokeStyle = col; g.lineWidth = sz(lw); g.lineCap = 'round';
        for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; crack(CRATER.x + Math.cos(a) * 5, CRATER.z + Math.sin(a) * 5, 7, 3.4); }
        for (const [x, z] of [[-46, 46], [-26, -24], [30, -34], [-70, -44], [70, -8], [-8, 70], [26, 6]]) for (let k = 0; k < 3; k++) crack(x, z, 6, 3);
      }
      paintRefugeAndStart(g, px, sz, '#8a7a9a');
    },
  });

  /* ---------- 13. lo que se ve (ojo, abismo, barrera, humo, escaleras de luz) ---------- */
  const fireSeedPool = [[44, 34], [56, 48], [40, 46], [-58, 36], [-40, -20], [-24, -44], [30, -34], [-10, 44]];
  const fx = createApocaliaNuevoFX(scene, K, { DAIS, MESA, NAVEP, CRATER, edgeAt, H, ROADS, safe: S, eggY, fire: fireSeedPool, onIsland });

  return makeDescriptor(K, scene, {
    id: 'extreme', look, paint, refugeStyle: 'apocalia', mapView: { cx: -4, cz: 0, half: 108 }, windAmp: 1.4, windCover: false,
    water: { mode: 'none' },
    extra: {
      terrainDrop: (x, z) => (!Number.isNaN(rockOver(x, z)) ? 220 : edgeAt(x, z) <= 0.02 ? 34 : smallRaise(x, z)),   // fuera de la isla se hunde bajo el abismo; donde hay roca el suelo de colisión es la propia roca del modelo (el terreno dibujado no asoma)
      tick: fx.tick,
      climbLimit: true,                                           // a pie no se sube por paredes casi verticales de roca (player.js)
      airLimit: 165,                                              // la nave puede salir sobre el mar morado más allá del borde habitual del mapa (vehicles.js)
      customPlan: true,                                           // (nuevos3d.js: la nave y el huevo ya están colocados aquí)
      vehicles, medals, eggPad: { x: MESA.x, z: MESA.z, top: MESA.y, hw: MESA.flat },
      rubbleSites: [[-40, -34], [-20, -24], [-56, 6], [20, -44], [26, 6], [-24, 40], [0, 50], [60, 30], [-30, 8], [44, -24]],
      fireSeedPool,
      void: (x, z) => !onIsland(x, z, 0.06),
      noSpawn: (x, z) => !onIsland(x, z, 0.1) || smallAt(x, z) === smallAt(x, z),
      orcCamps: [{ x: -40, z: -38 }, { x: 40, z: -16 }, { x: 28, z: 54 }, { x: -26, z: 38 }],
      decorSpots: { tower: { x: -62, z: -34 }, crystals: [[MESA.x + 12, MESA.z + 10], [MESA.x - 12, MESA.z + 10], [MESA.x, MESA.z - 14], [DAIS.x + 22, DAIS.z + 4], [DAIS.x - 22, DAIS.z + 4], [NAVEP.x - 12, NAVEP.z - 14], [NAVEP.x + 14, NAVEP.z - 12], [CRATER.x - 16, CRATER.z - 8], [-40, 36], [-70, -20]].map(([x, z]) => ({ x, z })), towerH: 22 },
    },
  });
}
