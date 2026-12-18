import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { clamp, damp } from './utils.js';
import { streakTexture } from './helitank.js';

/* ======================================================================
   ZEPPELIN CISTERNA (Lava) · gran depósito, compuertas y descarga de agua
   · Depósito de cobre con bandas, mirilla de nivel y tuberías, colgado bajo la barquilla del zeppelin (no cambia el modelo:
     se monta encima, en el clon de este vehículo). Compuertas dobles en la panza que se abren y cierran con animación.
   · Tecla N MANTENIDA (en el aire): se abren las compuertas (≈ 0,8 s, con golpe mecánico y vapor a presión en las bisagras) y
     cae una cortina ancha de agua que sigue al zeppelin; al soltar se cierran. 14 s de descarga continua.
   · Recarga: posado o muy bajo dentro del aro azul de la ESTACIÓN DE AGUA (bajo el sitio donde espera el zeppelin): 10 s.
   · Efectos en el mundo: el agua que cae sobre lava la enfría y deja islas de roca volcánica transitables unos segundos
     (cenizara_rt.js · cool); también apaga focos de incendio y ralentiza a los enemigos que alcanza.
   · Diferencia con el helicóptero (helitank.js): aquel es de precisión (cono estrecho que apaga focos); este es de gran
     capacidad: una cortina ancha y pesada, que trabaja sobre superficies enteras.
   ====================================================================== */
const V0 = 7, G = 9, SPREAD = 0.26;
const DRAIN = 1 / 14, FILL = 1 / 10;
const RING_R = 8;
const tmpV = new THREE.Vector3();

let hudEl = null;
function hud() {
  if (hudEl) return hudEl;
  hudEl = document.createElement('div');
  hudEl.id = 'zep-tank';
  hudEl.style.cssText = 'position:fixed;left:max(16px,env(safe-area-inset-left));bottom:150px;z-index:20;display:none;align-items:center;gap:8px;padding:6px 10px;border-radius:12px;background:rgba(10,24,40,.55);border:1px solid rgba(120,200,255,.45);color:#dff3ff;font:700 12px system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(3px)';
  hudEl.innerHTML = '<span style="font-size:16px">💧</span><div style="width:110px;height:10px;border-radius:5px;background:rgba(255,255,255,.16);overflow:hidden"><div class="ht-f" style="height:100%;width:100%;border-radius:5px;background:linear-gradient(90deg,#2f8fe8,#7fd6ff);transition:width .12s"></div></div><span class="ht-t" style="min-width:74px">100%</span>';
  document.body.appendChild(hudEl);
  return hudEl;
}

function labelSprite(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,30,52,.78)'; g.strokeStyle = '#7fd6ff'; g.lineWidth = 6;
  g.beginPath(); g.roundRect(6, 14, 500, 100, 26); g.fill(); g.stroke();
  g.fillStyle = '#e6f7ff'; g.font = '700 50px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(4.6, 1.15, 1); s.renderOrder = 7;
  return s;
}

export class ZeppelinTank {
  constructor(veh) {
    this.v = veh;
    this.level = 1; this.open = 0; this.flow = 0; this.t = 0; this.wasOpen = false; this.hintT = 0; this.fullShown = true; this.refilling = false;
    this.impact = { x: 0, y: 0, z: 0, R: 3, t: 0 };
    const sc = veh.sys.scene;
    // ---- depósito: barril de cobre con bandas, cúpulas en los extremos, mirilla con el nivel y tuberías
    const cu = new THREE.MeshStandardMaterial({ color: 0xa8683a, roughness: 0.42, metalness: 0.75 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.55, metalness: 0.7 });
    const T = new THREE.Group(); T.name = 'deposito_cisterna';
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 4.4, 24), cu); barrel.rotation.x = Math.PI / 2;
    T.add(barrel);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cu);
      cap.rotation.x = s * Math.PI / 2; cap.position.z = s * 2.2; T.add(cap);
    }
    for (const z of [-1.6, -0.55, 0.55, 1.6]) { const b = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 8, 28), iron); b.position.z = z; T.add(b); }
    // mirilla de nivel (cristal con el agua dentro) a cada lado
    this.glass = []; this.fills = [];
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 3.1), iron); frame.position.set(s * 0.8, 0.05, 0); T.add(frame);
      const gl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 2.95), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.45, roughness: 0.05 })); gl.position.set(s * 0.835, 0.05, 0); T.add(gl);
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 2.9), new THREE.MeshStandardMaterial({ color: 0x2f8fe8, emissive: 0x0f5fb8, emissiveIntensity: 0.7, roughness: 0.2 }));
      fl.position.set(s * 0.835, 0.05, 0); fl.geometry.translate(0, 0.39, 0); fl.position.y = -0.34; T.add(fl);
      this.fills.push(fl);
    }
    // tuberías de presión sobre el lomo
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.6, 8), iron); p.rotation.x = Math.PI / 2; p.position.set(s * 0.45, 0.82, 0); T.add(p); }
    // compuertas dobles de la panza (bisagra en el borde exterior de cada una)
    this.flaps = [];
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group(); hinge.position.set(s * 0.62, -0.74, 0);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.07, 3.3), iron); flap.position.x = -s * 0.33;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.075, 0.22), new THREE.MeshStandardMaterial({ color: 0xf2b330, roughness: 0.5 }));
      stripe.position.set(-s * 0.33, 0, 1.2); const stripe2 = stripe.clone(); stripe2.position.z = -1.2;
      hinge.add(flap, stripe, stripe2); T.add(hinge); this.flaps.push({ hinge, s });
    }
    // luz de «presión»: halo azul alrededor de la panza mientras circula el agua
    this.glow = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 3.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x59b8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.glow.rotation.x = Math.PI / 2; T.add(this.glow);
    this.tank = T;
    T.position.set(0, 0.55, 0);
    veh.body.add(T);
    this.slot = new THREE.Object3D(); this.slot.position.set(0, -0.8, 0); T.add(this.slot);   // por aquí sale el agua
    // ---- cortina de agua: cilindro abierto cuyos anillos (arriba en la rendija, abajo en el impacto) se recolocan cada fotograma
    const SEG = 28;
    const geo = new THREE.CylinderGeometry(1, 1, 1, SEG, 1, true);
    this.SEG = SEG; this.cGeo = geo;
    this.tex = streakTexture(); this.tex.repeat.set(4, 1.4);
    this.curtain = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, color: 0xd6efff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.curtain.frustumCulled = false; this.curtain.renderOrder = 6; this.curtain.visible = false; this.curtain.name = 'cortina_agua';
    const ringGeo = new THREE.RingGeometry(0.88, 1, 48); ringGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.3, depthWrite: false, depthTest: false }));
    this.ring.renderOrder = 6; this.ring.visible = false;
    sc.add(this.curtain, this.ring);
    // ---- estación de agua: aro azul en el suelo bajo el punto de espera, con columna de luz y rótulo
    const home = veh.home || veh.pos;
    this.st = { x: home.x, z: home.z, y: terrainH(home.x, home.z) };
    const sg = new THREE.Group();
    const sr = new THREE.Mesh(ringGeo.clone(), new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    sr.scale.set(RING_R, 1, RING_R); sr.position.y = 0.22;
    const sd = new THREE.Mesh(new THREE.CircleGeometry(RING_R * 0.88, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x2a86d8, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    sd.position.y = 0.2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(RING_R * 0.85, RING_R * 0.85, 7, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0x59b8ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    col.position.y = 3.5;
    const lb = labelSprite('💧 RECARGA DE AGUA'); lb.position.y = 9;
    sg.add(sr, sd, col, lb); sg.position.set(this.st.x, this.st.y, this.st.z);
    sc.add(sg); this.stGroup = sg; this.stRing = sr; this.stCol = col;
    this.el = hud();
  }

  nozzleWorld(out) { this.v.group.updateMatrixWorld(true); this.slot.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.slot.matrixWorld); }

  computeImpact(nz) {
    const v = this.v, I = this.impact;
    let cx = nz.x, cz = nz.z, gy = terrainH(cx, cz), t = 0;
    const vd = Math.max(2, V0 - v.vy);
    for (let i = 0; i < 3; i++) {
      const h = Math.max(0.3, nz.y - gy);
      t = (-vd + Math.sqrt(vd * vd + 2 * G * h)) / G;
      cx = nz.x + v.vx * t; cz = nz.z + v.vz * t; gy = terrainH(cx, cz);
    }
    I.x = cx; I.z = cz; I.t = t; I.alt = Math.max(0.3, nz.y - gy);
    // superficie sobre la que cae: lava (a su nivel), isla ya enfriada (sobre ella) o el suelo
    const rt = v.sys.game.levelRt2;
    const s = rt && rt.lavaSurface ? rt.lavaSurface(cx, cz) : null;
    I.y = s ? s.y : gy; I.lava = !!s;
    I.R = 2.5 + V0 * Math.sin(SPREAD) * t;
    return I;
  }

  update(dt, inp, driving) {
    const v = this.v, g = v.sys.game;
    this.t += dt;
    const gnd = v.groundY(v.pos.x, v.pos.z, v.pos.y), alt = v.pos.y - gnd, flying = alt > 1.2;
    // ---- recarga en la estación
    const inSt = Math.hypot(v.pos.x - this.st.x, v.pos.z - this.st.z) < RING_R && v.pos.y - this.st.y < 7;
    this.refilling = inSt && this.level < 0.999 && this.open < 0.1;
    if (this.refilling) { this.level = Math.min(1, this.level + FILL * dt); this.fullShown = false; if (g.fx && Math.random() < dt * 12) g.fx.mist(this.st.x + (Math.random() - 0.5) * 8, this.st.y + 0.5, this.st.z + (Math.random() - 0.5) * 8, 0xbfe6ff, 1.2); }
    else if (!this.fullShown && this.level >= 0.999) { this.fullShown = true; if (driving && g.floatAt) g.floatAt(v.pos, 4, '💧 Depósito lleno', 'small'); }
    // ---- compuertas
    const want = !!(driving && inp.water);
    const can = want && this.level > 0.002 && flying;
    if (want && !can && (this.hintT -= dt) <= 0) {
      this.hintT = 2.5;
      if (g.floatAt) g.floatAt(v.pos, 4, this.level <= 0.002 ? 'Depósito vacío · vuelve al aro azul para recargar' : 'Despega para abrir las compuertas', 'small');
    }
    if (!want && this.hintT > 0) this.hintT = Math.max(0, this.hintT - dt);
    const prev = this.open;
    this.open = clamp(this.open + (can ? 1 : -1.3) * dt / 0.8, 0, 1);
    const kOpen = this.open * this.open * (3 - 2 * this.open);
    for (const f of this.flaps) f.hinge.rotation.z = -f.s * kOpen * 1.25;
    if (prev < 0.02 && this.open >= 0.02 && can && g.audio) g.audio.sfx('zepValve');
    if (prev > 0.05 && this.open <= 0.05 && g.audio) g.audio.sfx('zepValveClose');
    this.flow = this.open > 0.7 && can ? clamp((this.open - 0.7) / 0.3, 0, 1) : (this.open > 0.7 ? this.flow * 0.9 : 0);
    if (this.flow > 0.02) this.level = Math.max(0, this.level - DRAIN * dt * this.flow);
    // vapor a presión en las bisagras mientras se abren
    if (this.open > 0.05 && this.open < 0.95 && g.fx && Math.random() < dt * 40) {
      this.v.group.updateMatrixWorld(true);
      for (const f of this.flaps) { f.hinge.updateWorldMatrix(true, false); tmpV.setFromMatrixPosition(f.hinge.matrixWorld); g.fx.smokePuff(tmpV.x, tmpV.y, tmpV.z, 0.8, 0xf2f6f8); }
    }
    // ---- cortina de agua + impacto
    const showAim = driving && flying;
    this.ring.visible = showAim;
    this.curtain.visible = this.flow > 0.03;
    if (showAim || this.curtain.visible) {
      const nz = this.nozzleWorld(tmpV), I = this.computeImpact(nz);
      this.ring.position.set(I.x, I.y + 0.2, I.z); this.ring.scale.set(I.R, 1, I.R);
      this.ring.material.opacity = (this.level > 0.002 ? 0.2 : 0.07) + this.flow * 0.35;
      if (this.curtain.visible) this.updateCurtain(nz, I, dt);
      if (this.flow > 0.3) this.emitWater(dt, nz, I);
      if (this.flow > 0.3) this.affectWorld(dt, I);
    }
    // ---- aspecto del depósito
    const lv = clamp(this.level, 0, 1);
    for (const f of this.fills) { f.scale.y = Math.max(0.001, lv); f.visible = lv > 0.01; }
    this.glow.material.opacity = this.flow * (0.18 + 0.1 * Math.sin(this.t * 14));
    this.stRing.material.opacity = (this.refilling ? 0.85 : 0.5) + 0.12 * Math.sin(this.t * 3);
    this.stCol.material.opacity = this.refilling ? 0.2 : 0.09;
    if (driving) {
      this.el.style.display = 'flex';
      const f = this.el.querySelector('.ht-f'), tx = this.el.querySelector('.ht-t');
      f.style.width = `${Math.round(lv * 100)}%`;
      f.style.background = lv < 0.2 ? 'linear-gradient(90deg,#d9822b,#ffb454)' : 'linear-gradient(90deg,#2f8fe8,#7fd6ff)';
      tx.textContent = this.refilling ? 'RECARGANDO' : this.open > 0.05 ? 'DESCARGA' : `${Math.round(lv * 100)}%`;
    } else this.el.style.display = 'none';
    if (g.audio && g.audio.zepWater) g.audio.zepWater(driving ? this.flow : 0);
  }

  // anillos de la cortina: arriba (rendija, 0,5 × 1,5 m) y abajo (círculo del impacto), en coordenadas del mundo
  updateCurtain(nz, I, dt) {
    const pos = this.cGeo.attributes.position, S = this.SEG, yaw = this.v.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw);
    const k = this.flow;
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // arriba: elipse alineada con el casco (ancho 0,4, largo 1,6)
      const tx = ca * 0.75 * k, tz = sa * 1.9 * k;
      pos.setXYZ(i, nz.x + tx * cy + tz * sy, nz.y, nz.z - tx * sy + tz * cy);
      // abajo: círculo del impacto
      pos.setXYZ(i + S + 1, I.x + ca * I.R * 0.95, I.y + 0.1, I.z + sa * I.R * 0.95);
    }
    pos.needsUpdate = true; this.cGeo.computeBoundingSphere();
    this.curtain.material.opacity = 0.9 * this.flow;
    this.tex.offset.y += dt * 2.2; this.tex.offset.x += dt * 0.03;
  }

  // agua abundante: gotas desde la rendija, cascada de espuma y vapor/salpicaduras en el impacto
  emitWater(dt, nz, I) {
    const v = this.v, fx = v.sys.game.fx; if (!fx) return;
    let n = 520 * dt * this.flow; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    for (let i = 0; i < n; i++) {
      const lx = (Math.random() - 0.5) * 0.8, lz = (Math.random() - 0.5) * 3.0;
      const th = SPREAD * Math.sqrt(Math.random()), ph = Math.random() * Math.PI * 2, s = V0 * (0.9 + Math.random() * 0.3);
      const vx = Math.sin(th) * Math.cos(ph) * s + v.vx, vz = Math.sin(th) * Math.sin(ph) * s + v.vz, vy = -Math.cos(th) * s + v.vy;
      const life = clamp(I.t * 1.05 + 0.1, 0.4, 3.4);
      fx.water.emit(nz.x + lx * cy + lz * sy, nz.y, nz.z - lx * sy + lz * cy, vx, vy, vz, life, 0.5, 1.5 + Math.random() * 0.6, 0xf2faff, 0x8fcaf5, 0.9, 0.25, G, 0);
    }
    let m = 70 * dt; m = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0);
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * I.R * 0.95, px = I.x + Math.cos(a) * r, pz = I.z + Math.sin(a) * r;
      fx.spray(px, I.y + 0.3, pz, 0, 3.5, 0, 1.4);
      if (Math.random() < 0.4) fx.mist(px, I.y + 0.6, pz, 0xe8f4ff, 2);
    }
    if (Math.random() < dt * 14) fx.splash(I.x + (Math.random() - 0.5) * I.R, I.y + 0.1, I.z + (Math.random() - 0.5) * I.R, 5, 1.1);
    if (I.lava) {   // agua sobre lava: columnas de vapor blanco que suben, evaporación y chisporroteo
      let q = 26 * dt; q = Math.floor(q) + (Math.random() < q % 1 ? 1 : 0);
      for (let i = 0; i < q; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * I.R * 0.8, px = I.x + Math.cos(a) * r, pz = I.z + Math.sin(a) * r;
        fx.smoke.emit(px, I.y + 0.3, pz, (Math.random() - 0.5) * 1.2, 5 + Math.random() * 4, (Math.random() - 0.5) * 1.2, 2.2 + Math.random(), 1.2, 5 + Math.random() * 2.5, 0xffffff, 0xdfe6ea, 0.6, 0, -0.5, 0.2);
        if (Math.random() < 0.35) fx.ember(px, I.y + 0.4, pz, 1);
      }
    }
  }

  // consecuencias: enfría lava, apaga focos y ralentiza enemigos dentro del círculo de impacto
  affectWorld(dt, I) {
    const g = this.v.sys.game;
    const rt = g.levelRt2;
    if (rt && rt.cool && I.lava) rt.cool(I.x, I.z, I.R, dt);
    if (g.hazards && g.hazards.sprayWater) g.hazards.sprayWater(I.x, I.z, I.R, dt, 2.2);
    if (g.combat && (this._slowT = (this._slowT || 0) - dt) <= 0) {
      this._slowT = 0.3;
      for (const t of g.combat.inCircle(I.x, I.z, I.R)) {
        if (t.prop || !t.st) continue;
        g.combat.slow(t, 0.5, 2.2);
        if (g.fx) g.fx.smokePuff(t.pos.x, t.pos.y + 1, t.pos.z, 1.6, 0xf2f6f8);   // vapor al alcanzar a un enemigo de lava
      }
    }
  }

  dispose() {
    const sc = this.v.sys.scene;
    sc.remove(this.curtain, this.ring, this.stGroup);
    this.v.body.remove(this.tank);
    if (this.el) this.el.style.display = 'none';
    const g = this.v.sys.game; if (g.audio && g.audio.zepWater) g.audio.zepWater(0);
  }
}
