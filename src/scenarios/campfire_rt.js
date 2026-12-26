import { Save } from '../save.js';
import { CANOPIES, heroOutline } from '../canopy.js';
import { propModel } from '../props.js';
import * as THREE from 'three';
import { ui } from '../ui.js';
import { Audio3D as audio } from '../audio.js';
import { SEE, enableSeeThrough } from '../seethrough.js';
import { FRUIT_BY_LEVEL, FRUIT_INFO, FruitBatch } from '../fruits.js';
import { BlobFx, blobBob } from '../blobfx.js';

/* ======================================================================
   CAMP FIRE · elementos vivos del nivel
   · Frutas mágicas coleccionables (la fruta propia de cada mundo, ver fruits.js) y medallas de los lugares secretos
   · Descubrimiento de lugares secretos (cueva tras la cascada, casa del árbol, túnel)
   · Troncos flotantes que van y vienen por el río: plataformas móviles sobre las que se viaja
   · Cascada y arroyo animados, luz propia de las cuevas y escenario transparente dentro de ellas
   ====================================================================== */
const TAU = Math.PI * 2;

let GEO = null;
function geos() {
  if (GEO) return GEO;
  GEO = {
    halo: new THREE.PlaneGeometry(1.4, 1.4),
    disc: new THREE.CylinderGeometry(0.42, 0.42, 0.1, 28),
    ring: new THREE.TorusGeometry(0.46, 0.06, 8, 32),
    star: (() => {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.13 : 0.3, a = (i / 10) * TAU + Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
    })(),
    log: new THREE.CylinderGeometry(0.55, 0.55, 3.2, 12),
    logEnd: new THREE.CircleGeometry(0.5, 12),
  };
  GEO.log.rotateZ(Math.PI / 2);
  return GEO;
}
let HALO_TEX = null;
function haloTex() {
  if (HALO_TEX) return HALO_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,230,140,0.9)'); gr.addColorStop(0.4, 'rgba(255,190,60,0.35)'); gr.addColorStop(1, 'rgba(255,170,40,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  HALO_TEX = new THREE.CanvasTexture(c);
  return HALO_TEX;
}

const WATER_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const FALL_FS = `uniform float uT; uniform float uFlow; uniform vec3 uC; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec2 p = vec2(vUv.x * 9.0, vUv.y * 4.0 + uT * uFlow);
  float s = n(p) * 0.6 + n(p * 2.3 + 7.0) * 0.4;
  float streak = smoothstep(0.45, 0.85, s);
  vec3 col = mix(uC, vec3(0.95, 0.99, 1.0), streak);
  float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
  float foam = smoothstep(0.22, 0.0, vUv.y);
  col = mix(col, vec3(1.0), foam * 0.8);
  gl_FragColor = vec4(col, (0.62 + 0.3 * streak + foam * 0.3) * edge);
}`;

// color de la piedra del trono en cada mundo
const THRONE_TINT = {
  campfire: 0xff8a3a, sandstorm: 0xffc23a, quake: 0x6ac43a, rockslide: 0x9aa6b8, hurricane: 0x2f7cff,
  flood: 0x20d0d8, fire: 0xd8321a, ice: 0xcfeaff, extreme: 0x9a4aff,
};

// ANILLO DE FANTASÍA (FANTASY_RING.glb) bajo cada medalla: un color distinto por mundo, solo cambiando el tinte del
// material (la geometría no se toca). Apocalia conserva el violeta cósmico y el negro del modelo original.
const RING_TINT = {
  sandstorm: 0xffb21e,   // Desierto: oro / ámbar
  campfire: 0xe0662a,    // Arena (Camp Fire): cobre anaranjado
  quake: 0x22d27a,       // Tierra: verde esmeralda
  rockslide: 0xc9d2dc,   // Roca: gris plateado metálico
  hurricane: 0x4a6bff,   // Tormenta: violeta eléctrico azulado
  flood: 0x18e0d6,       // Agua: turquesa cristalino
  fire: 0xff2a1a,        // Lava: rojo rubí incandescente
  ice: 0x8fdcff,         // Hielo: azul glaciar
  // extreme (Apocalia): sin tinte, púrpura cósmico original
};
const RING_D = 1.9; // diámetro del anillo (m)

// copia del material del trono teñida con el color del mundo (conserva el relieve y el sombreado de su textura)
function tintedStone(src, color, [gain, base] = [2.2, 0.06]) {
  const mat = src.clone();
  const uTint = { value: new THREE.Color(color) }, uGain = { value: new THREE.Vector2(gain, base) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTint = uTint;
    sh.uniforms.uGain = uGain;
    sh.fragmentShader = 'uniform vec3 uTint;\nuniform vec2 uGain;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, uTint * (lum * uGain.x + uGain.y), 0.8); }`);
  };
  mat.customProgramCacheKey = () => 'trono_tintado';
  return mat;
}

/* HUEVOS COLECCIONABLES (sustituyen a las medallas): un huevo por mundo, flotando sobre el anillo de fantasía.
   Acabado común para que la colección sea coherente: el huevo emite luz propia (su propia textura como emisivo) y un
   neón del color de su mundo lo rodea. El huevo de Terremoto (rojo) y el de Hurricane (morado) se afinan además hacia
   la paleta de su mundo (tierra cálida y azul eléctrico) conservando su dibujo. */
const EGG = {
  campfire: { neon: 0x46ff7a, emi: 0.5 },
  flood: { neon: 0x2ad8ff, emi: 0.5 },
  rockslide: { neon: 0xd5dde8, emi: 0.55 },
  sandstorm: { neon: 0xffb21e, emi: 0.5 },
  quake: { neon: 0xff8a2a, emi: 0.42, tint: 0xd9782a, amt: 0.32 },
  extreme: { neon: 0xb06aff, emi: 0.5 },
  fire: { neon: 0xff4a1a, emi: 0.5 },
  ice: { neon: 0x9fe6ff, emi: 0.5 },
  hurricane: { neon: 0x5f86ff, emi: 0.45, tint: 0x4f7dff, amt: 0.3 },
};
const EGG_H = 1.15; // altura del huevo (m)
function eggMaterial(src, cfg) {
  const mat = src.clone();
  mat.emissive = new THREE.Color(0xffffff);
  mat.emissiveMap = mat.map || null;      // luz propia con el dibujo del propio huevo
  mat.emissiveIntensity = cfg.emi;
  mat.roughness = Math.min(mat.roughness ?? 1, 0.55);
  if (cfg.tint) { // afinado de color hacia el mundo (mezcla suave: conserva el relieve y el dibujo)
    const uTint = { value: new THREE.Color(cfg.tint) }, uAmt = { value: cfg.amt };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTint = uTint; sh.uniforms.uAmt = uAmt;
      sh.fragmentShader = 'uniform vec3 uTint;\nuniform float uAmt;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = mix(diffuseColor.rgb, uTint * (lum * 1.7 + 0.08), uAmt); }`);
    };
    mat.customProgramCacheKey = () => 'huevo_afinado_' + cfg.tint;
  }
  return mat;
}

export class CampFireRuntime {
  constructor(game, cfg, levelId) {
    this.g = game;
    // Blobs (éter): contador hasta 100 (se reparten de forma pareja por todo el mapa); lugares secretos (llaves) desactivados
    const cones = cfg.collectibles.filter((c) => c.kind === 'cone'), MAXB = 100;
    const keep = cones.length > MAXB ? new Set(Array.from({ length: MAXB }, (_, i) => cones[Math.floor((i * cones.length) / MAXB)])) : null;
    this.cfg = { ...cfg, collectibles: cfg.collectibles.filter((c) => c.kind !== 'cone' || !keep || keep.has(c)), secrets: [] };
    this.levelId = levelId;
    this.throneMats = [];
    this.solids = [];
    // fruta mágica de este mundo (sustituye a la antigua piña dorada)
    this.fruit = FRUIT_BY_LEVEL[levelId] || 'dragon_fruit';
    this.fInfo = FRUIT_INFO[this.fruit];
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.items = [];
    this.found = new Set();
    this.got = 0;
    this.medals = 0;
    this.totalCones = this.cfg.collectibles.filter((c) => c.kind === 'cone').length;
    this.totalMedals = this.cfg.collectibles.filter((c) => c.kind === 'medal' && !c.decor).length;
    this.t = 0;
    this.buildCollectibles();
    this.buildLogs();
    this.buildWater();
    this.buildCaves();
    if (cfg.seeThrough !== false) enableSeeThrough(game.world.mats); // (cuevas: el techo se vuelve transparente)
    this.hud();
  }

  /* ---------- coleccionables ---------- */
  buildCollectibles() {
    const G = geos();
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc23a, emissive: 0xff9a10, emissiveIntensity: 0.3, metalness: 0.6, roughness: 0.3 });
    const haloM = new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 });
    const medalM = new THREE.MeshStandardMaterial({ color: 0x7ae0ff, emissive: 0x2aa0ff, emissiveIntensity: 0.9, metalness: 0.5, roughness: 0.25 });
    // frutas mágicas: un único lote instanciado para todo el mapa (ver fruits.js)
    this.batch = new FruitBatch(this.fruit, Math.max(1, this.totalCones));
    this.group.add(this.batch.group);
    let fi = 0;
    for (const c of this.cfg.collectibles) {
      if (c.decor) { this.throne(c); continue; } // solo el trono (el huevo de este mundo está en otro sitio)
      if (c.kind === 'cone') {
        this.items.push({ ...c, fi: fi++, rotY: Math.random() * TAU, sc: 1, taken: false, ph: Math.random() * TAU, pop: 0 });
        continue;
      }
      const root = new THREE.Group();
      root.position.set(c.x, c.y, c.z);
      const body = new THREE.Group();
      root.add(body);
      const eggCfg = c.kind === 'medal' ? EGG[this.levelId] : null;
      const egg = eggCfg ? propModel('huevo_' + this.levelId) : null; // el huevo del mundo (si no cargó, queda la medalla de antes)
      if (egg) {
        egg.scale.setScalar(EGG_H);
        egg.position.y = -EGG_H * 0.5; // el centro del huevo en el origen: gira sobre sí mismo
        egg.traverse((o) => { if (o.isMesh) { o.material = eggMaterial(o.material, eggCfg); this.throneMats.push(o.material); o.castShadow = false; } });
        body.add(egg);
      } else {
        const d = new THREE.Mesh(G.disc, medalM); d.rotation.x = Math.PI / 2; body.add(d);
        body.add(new THREE.Mesh(G.ring, gold));
        for (const s of [1, -1]) { const st = new THREE.Mesh(G.star, gold); st.position.z = s * 0.05 - (s < 0 ? 0.06 : 0); body.add(st); }
        body.scale.setScalar(1.25);
      }
      // aureola de neón del huevo (del color de su mundo)
      let hm = haloM;
      if (egg) { hm = haloM.clone(); hm.color = new THREE.Color(eggCfg.neon); hm.opacity = 0.6; this.throneMats.push(hm); }
      const halo = new THREE.Mesh(G.halo, hm);
      halo.scale.setScalar(c.kind === 'medal' ? (egg ? 2.6 : 2) : 0.8);
      root.add(halo);
      this.group.add(root);
      const item = { ...c, root, body, halo, taken: false, ph: Math.random() * TAU, pop: 0, egg: eggCfg && egg ? eggCfg : null };
      this.items.push(item);
      if (c.noria && egg) { root.scale.setScalar(0.72); }
      if (c.kind === 'medal' && !c.noria && !c.interior && !c.castillo) { // faro y Esfinge ya traen su propio soporte
        const W = this.g.world;
        if (c.pedestal) W.dynSolids = W.dynSolids.filter((s) => !s.pedestal);
        const seatTop = this.throne(c);
        if (c.pedestal) W.dynSolids.push({ ...c.pedestal, tag: 'static', noMantle: true, pedestal: true });
        // el anillo va justo debajo de la medalla, centrado sobre el asiento del trono; la medalla se eleva lo justo
        // para que su borde inferior (con el vaivén) quede por encima del anillo
        const ringH = this.ring(c, seatTop);
        if (ringH) { const lift = Math.max(0, seatTop + ringH + 0.05 + 0.7 - c.y); item.y = c.y + lift; root.position.y = item.y; }
      }
    }
    // posición inicial de cada fruta (antes del primer fotograma)
    for (const it of this.items) if (it.fi !== undefined) this.batch.set(it.fi, it.x, it.y, it.z, it.rotY, 1, 0, it.ph, this.g.camera.quaternion);
    this.batch.commit();
    // identidad visual de los Blobs (halo, anillo, motas, contorno): capas aparte, el modelo no se toca
    const blobs = this.items.filter((it) => it.fi !== undefined);
    if (blobs.length) {
      const P = this.g.player, W = this.g.world;
      this.blobFx = new BlobFx(this.levelId, blobs, this.batch, (it) => {
        let f = P.floorY(it.x, it.z, it.y - 0.3);
        if (W.waterY !== undefined && W.waterY > f && W.waterY < it.y) f = W.waterY;
        return it.y - f > 2.4 || f > it.y ? it.y - 0.8 : f;
      });
      this.group.add(this.blobFx.group);
    }
  }

  // TRONO DE ROCA (TRONO_ROCA.glb) como pedestal de cada medalla: el asiento queda centrado bajo ella y por debajo, y el
  // respaldo detrás (mira hacia el lado despejado). Es solo visual: no estorba para recoger la medalla.
  throne(c) {
    const m = propModel('trono_roca');
    if (!m) return null;
    const color = THRONE_TINT[this.levelId];
    if (color !== undefined) m.traverse((o) => { if (o.isMesh) { o.material = tintedStone(o.material, color, this.levelId === 'ice' ? [4.5, 0.3] : undefined); this.throneMats.push(o.material); } });
    m.name = 'trono_medalla';
    const g = this.g, P = g.player;
    if (c.throne) { // trono grande con sitio fijo (Roca): sus colisiones las pone el escenario
      m.scale.setScalar(c.throne.h);
      m.rotation.y = c.throne.yaw;
      m.position.set(c.throne.x, c.throne.y, c.throne.z);
      this.group.add(m);
      return c.throne.y + 0.44 * c.throne.h;
    }
    const floor = P.floorY(c.x, c.z, c.y - 0.4);
    // medidas del modelo normalizado (altura 1): asiento a 0,44 de alto, 0,48 por delante del centro
    const SEAT_H = 0.44, SEAT_X = -0.05, SEAT_Z = 0.48;
    const s = Math.min(1.6, Math.max(0.6, (c.y - floor - 0.72) / SEAT_H));
    const near = [];
    // hacia dónde mira: la dirección con más camino libre delante
    let yaw = 0, best = -1;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      let free = 0;
      for (let d = 1; d <= 5; d++) {
        const x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
        g.world.solidsNear(x - 0.3, x + 0.3, z - 0.3, z + 0.3, near);
        if (near.some((o) => o.x0 < x && o.x1 > x && o.z0 < z && o.z1 > z && o.y0 < floor + 1.4 && o.y1 > floor + 0.5)) break;
        if (Math.abs(P.floorY(x, z, floor + 0.6) - floor) > 1) break;
        free++;
      }
      if (free > best) { best = free; yaw = a; }
    }
    const cos = Math.cos(yaw), sin = Math.sin(yaw), ox = SEAT_X * s, oz = SEAT_Z * s;
    m.scale.setScalar(s);
    m.rotation.y = yaw;
    m.position.set(c.x - (ox * cos + oz * sin), floor - 0.04, c.z - (-ox * sin + oz * cos));
    this.group.add(m);
    if (c.solid) { // asiento (se sube solo al caminar hacia él) y respaldo
      this.addSolid(c.x, c.z, 0.45 * s, floor, floor + SEAT_H * s);
      this.addSolid(c.x - sin * 0.75 * s, c.z - cos * 0.75 * s, 0.45 * s, floor, floor + 0.9 * s);
    }
    return floor - 0.04 + SEAT_H * s;
  }

  // anillo bajo la medalla: apoyado en el asiento (seatTop), centrado en la vertical de la medalla. Devuelve su altura.
  ring(c, seatTop) {
    if (seatTop == null) return 0;
    const m = propModel('fantasy_ring');
    if (!m) return 0;
    const color = RING_TINT[this.levelId];
    if (color !== undefined) m.traverse((o) => { if (o.isMesh) { o.material = tintedStone(o.material, color, [3.0, 0.14]); o.material.customProgramCacheKey = () => 'anillo_tintado'; this.throneMats.push(o.material); } });
    const k = RING_D / 1.97;                    // pieza normalizada: altura 1, ancho 1,97
    m.scale.setScalar(k);
    m.position.set(c.x, seatTop - 0.02, c.z);   // la base del modelo está en y = 0
    m.name = 'anillo_medalla';
    this.group.add(m);
    // LUZ DE NEÓN: el propio material brilla con el color del mundo, un aro de luz aditivo lo rodea, un halo en el suelo
    // y una única luz puntual del mismo color (una por mundo) lo hacen destacar sin quemar la escena
    const neonC = new THREE.Color(color !== undefined ? color : 0xb06aff);
    m.traverse((o) => { if (o.isMesh && o.material) { o.material.emissive = neonC.clone(); o.material.emissiveMap = o.material.map || null; o.material.emissiveIntensity = 0.85; } });
    const mk = (geo, op) => { const mat = new THREE.MeshBasicMaterial({ color: neonC, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }); this.throneMats.push(mat); return new THREE.Mesh(geo, mat); };
    const halo = mk(new THREE.TorusGeometry(RING_D * 0.5, 0.045, 8, 48), 0.95); halo.rotation.x = Math.PI / 2; halo.position.set(c.x, seatTop + k * 0.5, c.z);
    const wide = mk(new THREE.TorusGeometry(RING_D * 0.5, 0.2, 8, 48), 0.22); wide.rotation.x = Math.PI / 2; wide.position.copy(halo.position);
    const floor = mk(new THREE.CircleGeometry(RING_D * 1.5, 40), 0.2); floor.rotation.x = -Math.PI / 2; floor.position.set(c.x, seatTop + 0.03, c.z);
    const light = new THREE.PointLight(neonC, 3.2, 11, 1.6); light.position.set(c.x, seatTop + k * 0.9, c.z);
    for (const o of [halo, wide, floor, light]) { this.group.add(o); }
    (this.neon = this.neon || []).push({ halo, wide, floor, light, mats: [], ph: Math.random() * 6 });
    return k;
  }

  addSolid(x, z, r, floor, top) {
    const s = { x0: x - r, x1: x + r, y0: floor - 1, y1: top, z0: z - r, z1: z + r, tag: 'rock', dyn: true, dx: 0, dy: 0, dz: 0, _q: 0 };
    this.g.world.dynSolids.push(s);
    this.solids.push(s);
  }

  /* ---------- troncos flotantes ---------- */
  buildLogs() {
    const G = geos();
    const W = this.g.world;
    const bark = new THREE.MeshStandardMaterial({ color: 0x7a5030, roughness: 0.9 });
    const ring = new THREE.MeshStandardMaterial({ color: 0xd8b078, roughness: 0.8 });
    this.logs = this.cfg.logs.map((L) => {
      const m = new THREE.Group();
      const body = new THREE.Mesh(G.log, bark); body.castShadow = true; m.add(body);
      for (const s of [1, -1]) { const e = new THREE.Mesh(G.logEnd, ring); e.position.x = s * 1.61; e.rotation.y = s * Math.PI / 2; m.add(e); }
      this.group.add(m);
      const top = L.y + 0.5;
      const solid = { x0: L.x - 1.6, x1: L.x + 1.6, y0: top - 1.0, y1: top, z0: L.z - 0.55, z1: L.z + 0.55, tag: 'log', dyn: true, dx: 0, dy: 0, dz: 0, _q: 0 };
      W.dynSolids.push(solid);
      return { ...L, m, solid, cx: L.x, top };
    });
  }

  /* ---------- cascada y arroyo ---------- */
  buildWater() {
    const wf = this.cfg.waterfall, st = this.cfg.stream;
    if (!wf || !st) return; // escenarios sin cascada (Cenizara usa solo coleccionables y secretos)
    // la roca que rodea la cascada usa el mismo material que las montañas (el del terreno)
    let suelo = null; this.g.scene.traverse((o) => { if (!suelo && o.isMesh && o.geometry.attributes.position.count === 257 * 257) suelo = o; });
    if (suelo) this.g.scene.getObjectByName('cascada')?.traverse((o) => { if (o.userData.terreno) o.material = suelo.material; });
    // la cascada propia usa los colores del río: los mismos objetos que la superficie del agua
    let rio = null; this.g.scene.traverse((o) => { if (!rio && o.material?.uniforms?.uShallow && o.material.uniforms.uMud) rio = o.material.uniforms; });
    const propio = this.g.scene.getObjectByName('cascada')?.userData.agua;
    if (rio && propio) this.g.scene.getObjectByName('cascada').traverse((o) => { const u = o.material?.uniforms; if (u && u.uShallow) { u.uShallow = rio.uShallow; u.uDeep = rio.uDeep; u.uMud = rio.uMud; } });
    const azul = rio ? rio.uShallow.value.clone().lerp(rio.uDeep.value, 0.35).lerp(rio.uMud.value, 0.15) : new THREE.Color(0.35, 0.72, 0.9);
    this.fallU = { uT: { value: 0 }, uFlow: { value: -2.2 }, uC: { value: azul } };
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(wf.z1 - wf.z0, wf.y1 - wf.y0), new THREE.ShaderMaterial({ uniforms: this.fallU, vertexShader: WATER_VS, fragmentShader: FALL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    fall.rotation.y = Math.PI / 2;
    fall.position.set(wf.x, (wf.y0 + wf.y1) / 2, (wf.z0 + wf.z1) / 2);
    fall.renderOrder = 4;
    if (!wf.propia) this.group.add(fall); // con cascada propia (cascada.js) solo se usan el arroyo y la bruma
    // segunda cortina algo separada para dar volumen
    const fall2 = fall.clone(); fall2.material = fall.material.clone(); fall2.material.uniforms = { uT: this.fallU.uT, uFlow: { value: -2.8 }, uC: this.fallU.uC };
    fall2.position.x += 0.5; fall2.scale.set(0.92, 1, 1);
    if (!wf.propia) this.group.add(fall2);
    this.streamU = { uT: this.fallU.uT, uFlow: { value: -0.9 }, uC: this.fallU.uC };
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(st.w, st.x1 - st.x0), new THREE.ShaderMaterial({ uniforms: this.streamU, vertexShader: WATER_VS, fragmentShader: FALL_FS, transparent: true, depthWrite: false }));
    stream.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    stream.position.set((st.x0 + st.x1) / 2, st.y, st.z);
    this.group.add(stream);
    this.mistAcc = 0;
  }

  buildCaves() {
    this.caveLights = this.cfg.caves.map((c) => {
      const [x, y, z, col] = c.light;
      const l = new THREE.PointLight(col, 2.2, 16, 1.4);
      l.position.set(x, y, z);
      this.group.add(l);
      return l;
    });
  }

  /* ---------- HUD ---------- */
  hud() {
    let el = document.getElementById('cf-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cf-hud';
      el.className = 'panel cf-hud';
      (document.getElementById('hud-center') || document.getElementById('hud') || document.body).appendChild(el);
    }
    el.style.display = '';
    this.el = el;
    this.refresh();
  }
  refresh() {
    if (this.el) this.el.innerHTML = `<span title="${this.fInfo.plural}"><i class="cf-fruit" style="background:#${this.fInfo.glow.toString(16).padStart(6, '0')}"></i> <b>${this.got}</b>/${this.totalCones}</span>${this.cfg.secrets.length ? `<span title="Lugares secretos">🗝️ <b>${this.found.size}</b>/${this.cfg.secrets.length}</span>` : ''}`;
  }

  /* ---------- actualización ---------- */
  update(dt, playing) {
    const g = this.g, p = g.player.pos;
    this.t += dt;
    const t = this.t;
    for (const n of this.neon || []) { const pu = 0.82 + 0.18 * Math.sin(t * 2.4 + n.ph); n.halo.material.opacity = 0.95 * pu; n.wide.material.opacity = 0.22 * pu; n.floor.material.opacity = 0.2 * pu; n.light.intensity = 3.2 * pu; }
    // frutas mágicas y medallas: giran, flotan y se recogen al tocarlas
    const B = this.batch, camQ = g.camera.quaternion;
    for (const it of this.items) {
      if (it.fi !== undefined) { // fruta (lote instanciado)
        if (it.taken) { // absorción: vuela en arco hasta el personaje mientras encoge
          if (it.pop > 0) {
            it.pop -= dt;
            const k = Math.min(1, 1 - it.pop / 0.42), e = k * k, arco = Math.sin(k * Math.PI);
            if (it.pop <= 0) { B.hide(it.fi); for (let j = 0; j < 5; j++) g.fx.sparkle(p.x, p.y + 1.0, p.z, j % 2 ? 0xffffff : this.blobFx.color, 1.6); }
            else B.set(it.fi, it.x + (p.x - it.x) * e, it.cy + (p.y + 1.0 - it.cy) * e + arco * 0.7, it.z + (p.z - it.z) * e, it.rotY + k * 9, Math.max(0.01, (1 + arco * 0.3) * (1 - e * 0.85)), t, it.ph, camQ);
          }
          continue;
        }
        it.rotY += dt * 0.9;
        const px = p.x - it.x, pz = p.z - it.z, d2 = px * px + pz * pz;
        // al acercarse el jugador el Blob crece un poco y late (halo, anillo y motas reaccionan en la GPU)
        const near = d2 < 49 ? 1 - Math.sqrt(d2) / 7 : 0;
        B.set(it.fi, it.x, it.y + blobBob(t, it.ph) + near * 0.08, it.z, it.rotY, 1 + near * (0.1 + 0.05 * Math.sin(t * 7)), t, it.ph, camQ);
        if (!playing) continue;
        const dx = p.x - it.x, dz = p.z - it.z, dy = p.y + 0.9 - it.y;
        if (dx * dx + dz * dz < 1.5 && Math.abs(dy) < 1.7) this.collect(it);
        continue;
      }
      if (it.taken) {
        if (it.pop > 0) {
          it.pop -= dt;
          const k = 1 - it.pop / 0.35;
          it.root.position.y = it.y + k * 1.4;
          it.root.scale.setScalar(Math.max(0.01, 1 + k * 0.6 - k * k * 1.5));
          if (it.pop <= 0) it.root.visible = false;
        }
        continue;
      }
      it.body.rotation.y += dt * 1.6;
      if (it.noria) it.root.position.set(it.x, it.y, it.z); // fijo en su cabina de la noria
      else it.root.position.y = it.y + Math.sin(t * 2.2 + it.ph) * 0.12;
      it.halo.quaternion.copy(g.camera.quaternion);
      if (it.egg) { // neón que respira y chispas de energía suaves (solo si el jugador está cerca)
        it.halo.material.opacity = 0.5 + 0.2 * Math.sin(t * 2.4 + it.ph);
        const near = (p.x - it.x) ** 2 + (p.z - it.z) ** 2 < 55 * 55;
        if (near && Math.random() < dt * 3) g.fx.sparkle(it.x + (Math.random() - 0.5) * 0.7, it.root.position.y + (Math.random() - 0.3) * 0.7, it.z + (Math.random() - 0.5) * 0.7, it.egg.neon, 1);
      }
      if (!playing || it.noria || (it.interior && !g.player.interior)) continue; // el de un interior solo se coge desde dentro
      const dx = p.x - it.x, dz = p.z - it.z, dy = p.y + 0.9 - it.y;
      if (dx * dx + dz * dz < (it.alcance ? it.alcance * it.alcance : it.kind === 'medal' ? 2.2 : 1.5) && Math.abs(dy) < (it.alto || 1.7) && !(it.kind === 'medal' && g.guard && g.guard.blocked())) this.collect(it);
    }
    B.commit();
    if (this.blobFx) this.blobFx.update(dt, t, p, g.camera);
    // troncos flotantes
    for (const L of this.logs) {
      const nx = L.cx + Math.sin(t * L.sp + L.ph) * L.amp;
      const bob = Math.sin(t * 1.7 + L.ph) * 0.05;
      const s = L.solid;
      s.dx = nx - L.x; s.dy = 0; s.dz = 0;
      L.x = nx;
      s.x0 = nx - 1.6; s.x1 = nx + 1.6;
      L.m.position.set(nx, L.top - 0.5 + bob, L.z);
      L.m.rotation.x = Math.sin(t * 1.3 + L.ph) * 0.06; // se balancea sobre el agua
      if (Math.abs(p.x - nx) < 3 && Math.abs(p.z - L.z) < 2 && Math.random() < dt * 3) g.fx.splash(nx + Math.sign(s.dx) * 1.6, g.world.waterY, L.z, 3, 0.4);
    }
    // cascada: agua que cae y bruma en la poza
    const wf = this.cfg.waterfall;
    if (this.fallU) this.fallU.uT.value = t;
    this.mistAcc += dt;
    if (wf && this.mistAcc > 0.12 && Math.hypot(p.x - wf.x, p.z - (wf.z0 + wf.z1) / 2) < 70) {
      this.mistAcc = 0;
      const z = wf.z0 + Math.random() * (wf.z1 - wf.z0);
      g.fx.mist(wf.x + 0.6 + Math.random() * 2, g.world.waterY + 0.3, z, 0xeaf8ff, 2.2);
      if (Math.random() < 0.5) g.fx.spray(wf.x + 0.8, g.world.waterY + 0.2, z, 1.5 + Math.random() * 2, 2.5, (Math.random() - 0.5) * 2, 0.8);
    }
    // Agua: aviso de buceo la primera vez que se nada en la laguna
    if (playing && !this.diveHint && g.world.sc.dive && g.player.canDive) {
      this.diveHint = true; ui.banner('find', '🤿 ¡Aquí se puede bucear!', 'Pulsa V (o 🤿 en el móvil) para sumergirte y otra vez para salir');
    }
    // lugares secretos
    if (playing) {
      for (const s of this.cfg.secrets) {
        if (this.found.has(s.id)) continue;
        if (p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1 && p.y > s.y0 && p.y < s.y1) {
          this.found.add(s.id);
          ui.banner('good', '🗝️ ¡Lugar secreto descubierto!', `${s.name} · +150 puntos`);
          g.addScore(150);
          audio.found();
          g.fx.confetti(p.x, p.y + 1.8, p.z);
          this.refresh();
        }
      }
    }
    // bajo las copas: silueta nítida de la parte del héroe que tapen las hojas (los árboles no cambian)
    const tapado = g.mission && g.mission.id === 'campfire' && !g.boss && CANOPIES.some((k) => Math.abs(k.x - p.x) < 9 && Math.abs(k.z - p.z) < 9); // en el bosque (solo se pinta donde algo lo tape)
    heroOutline(g.player.model && g.player.model.root, !!tapado);
    // dentro de una cueva: luz cercana y el techo se vuelve transparente si tapa al héroe
    let inCave = null;
    for (const c of this.cfg.caves) if (p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && p.y < c.y1) inCave = c;
    if (inCave) {
      SEE.uSeeOn.value = 1;
      SEE.uSeeCam.value.copy(g.camera.position);
      SEE.uSeeA.value.set(p.x, p.y + 1.0, p.z);
      SEE.uSeeB.value.set(p.x, p.y + 1.6, p.z);
      this.seeOn = true;
    } else if (this.seeOn && !g.boss) {
      SEE.uSeeOn.value = 0;
      this.seeOn = false;
    }
  }

  collect(it) {
    const g = this.g;
    it.taken = true;
    it.pop = it.fi !== undefined ? 0.42 : 0.35;
    const { x, y, z } = it;
    if (it.fi !== undefined) {
      it.cy = y + blobBob(this.t, it.ph);
      this.blobFx.take(it, it.cy);
    }
    for (let i = 0; i < 8; i++) g.fx.sparkle(x, y, z, it.kind === 'medal' ? (it.egg ? it.egg.neon : 0x7ae0ff) : this.blobFx.color, 3);
    if (it.kind === 'medal') {
      this.medals++;
      Save.markEgg(this.levelId);
      g.addScore(250);
      g.fx.confetti(x, y + 0.5, z);
      ui.banner('good', it.egg ? '🥚 ¡Huevo secreto!' : '🏅 ¡Medalla secreta!', `${this.medals}/${this.totalMedals} · +250 puntos`);
      audio.success();
      g.evaluate(); // el huevo puede ser lo último que faltaba
    } else {
      this.got++;
      Save.countBlob(this.levelId);
      g.addScore(10);
      audio.sfx('blob');
      // ENERGÍA: cada Blob devuelve 20 puntos; una estela de luz vuela del Blob al héroe
      if (g.energy.gain() > 0) { const P = g.player.pos; for (let i = 0; i < 10; i++) { const k = 2.6 + Math.random() * 1.2; g.fx.spark.emit(x, y, z, (P.x - x) * k, (P.y + 1.1 - y) * k + Math.random(), (P.z - z) * k, 0.3, 0.09, 0.02, i % 2 ? 0xffffff : 0x7ad8ff, 0x2a7aff, 0.95, 0, 0, 1); } }
      if (this.got === this.totalCones) {
        g.addScore(500);
        ui.banner('good', `✨ ¡Todas las ${this.fInfo.plural}!`, '+500 puntos de bonus');
        audio.success();
      } else if (this.got % 10 === 0) ui.alert(`✨ ${this.got} ${this.fInfo.plural}`, 1800);
    }
    this.refresh();
  }

  dispose() {
    const W = this.g.world;
    for (const s of [...this.logs.map((L) => L.solid), ...this.solids]) { const i = W.dynSolids.indexOf(s); if (i >= 0) W.dynSolids.splice(i, 1); }
    for (const n of this.neon || []) { n.halo.geometry.dispose(); n.wide.geometry.dispose(); n.floor.geometry.dispose(); }
    for (const m of this.throneMats) m.dispose();
    if (this.blobFx) this.blobFx.dispose();
    if (this.group.parent) this.group.parent.remove(this.group);
    if (this.seeOn && !this.g.boss) SEE.uSeeOn.value = 0;
    if (this.el) this.el.style.display = 'none';
  }
}
