import * as THREE from 'three';
import { terrainH } from './terrain.js';
import { clamp, damp } from './utils.js';
import { pathDist } from './scenarios/common.js';

/* ======================================================================
   HELICÓPTERO CISTERNA · depósito de agua y descarga cónica (Camp Fire)
   · Tecla N (o el botón 💧 en el móvil) MANTENIDA: el depósito, que cuelga bajo el vientre, suelta agua por una boquilla.
   · El chorro es un cono ancho (semiángulo ≈ 31°): cada gota sale con su propia dirección dentro del cono, hereda la velocidad
     del helicóptero y cae con gravedad real; la zona de impacto en el suelo es un círculo que se calcula con ese mismo
     movimiento, así que el agua «sigue» al helicóptero. A más altura el círculo es más ancho pero el agua llega más dispersa
     (apaga más despacio): hay que bajar y apuntar sobre el foco.
   · Los focos de incendio dentro del círculo se apagan de verdad (hazards.js · sprayWater): encogen mientras les llega agua
     y al final dejan de quemar y de propagarse. Los que están fuera no se tocan.
   · Depósito: 16 s de descarga continua. Se recarga volando bajo sobre el agua del río o del lago (≈ 4,5 s).
   ====================================================================== */
const HALF = 0.55;            // semiángulo del cono (rad)
const V0 = 15;                // velocidad de salida del agua (m/s)
const G = 9;                  // gravedad de las gotas
const DRAIN = 1 / 16;         // fracción del depósito por segundo con la descarga abierta
const FILL_LAKE = 1 / 4.5, FILL_PAD = 1 / 22;
const tmpV = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);

export function streakTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 46; i++) {
    const x = Math.random() * 128, w = 1 + Math.random() * 4, y = Math.random() * 256, l = 40 + Math.random() * 120;
    const gr = g.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, `rgba(235,247,255,${0.5 + Math.random() * 0.5})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, l);
    if (y + l > 256) g.fillRect(x, y - 256, w, l);   // continúa por arriba: la textura se repite sin costura
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let hudEl = null;
function hud() {
  if (hudEl) return hudEl;
  hudEl = document.createElement('div');
  hudEl.id = 'heli-tank';
  hudEl.style.cssText = 'position:fixed;left:max(16px,env(safe-area-inset-left));bottom:150px;z-index:20;display:none;align-items:center;gap:8px;padding:6px 10px;border-radius:12px;background:rgba(10,24,40,.55);border:1px solid rgba(120,200,255,.45);color:#dff3ff;font:700 12px system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(3px)';
  hudEl.innerHTML = '<span style="font-size:16px">💧</span><div style="width:92px;height:9px;border-radius:5px;background:rgba(255,255,255,.16);overflow:hidden"><div class="ht-f" style="height:100%;width:100%;border-radius:5px;background:linear-gradient(90deg,#2f8fe8,#7fd6ff);transition:width .12s"></div></div><span class="ht-t" style="min-width:64px">100%</span>';
  document.body.appendChild(hudEl);
  return hudEl;
}

export class HeliTank {
  constructor(veh) {
    this.v = veh;
    this.level = 1;               // 0..1
    this.k = 0;                   // apertura suave del chorro 0..1
    this.t = 0;
    this.hintT = 0; this.fullShown = true; this.refilling = false;
    this.impact = { x: 0, y: 0, z: 0, R: 0, alt: 0 };
    const sc = veh.sys.scene;
    // --- depósito visible bajo el vientre (entre los patines): cápsula translúcida con el agua dentro, que baja con el nivel
    const g = new THREE.Group(); g.name = 'deposito_agua';
    const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 1.9, 6, 14), new THREE.MeshStandardMaterial({ color: 0x9fb4c6, roughness: 0.35, metalness: 0.5, transparent: true, opacity: 0.5 }));
    const fill = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 1.8, 6, 12), new THREE.MeshStandardMaterial({ color: 0x2f8fe8, emissive: 0x0b4a8a, emissiveIntensity: 0.6, roughness: 0.15 }));
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.22, 12), new THREE.MeshStandardMaterial({ color: 0x33414d, roughness: 0.5, metalness: 0.6 }));
    nozzle.position.y = -0.36;
    this.fill = fill; g.add(shell, fill);
    g.rotation.x = Math.PI / 2;               // la cápsula se tumba a lo largo del helicóptero
    this.tankGroup = new THREE.Group(); this.tankGroup.add(g, nozzle);
    this.nozzle = new THREE.Object3D(); this.tankGroup.add(this.nozzle);
    this.tankGroup.position.set(0, veh.H * 0.13, -veh.L * 0.03);
    this.nozzle.position.set(0, -0.48, 0);
    veh.body.add(this.tankGroup);
    // --- cono de agua (volumétrico: cilindro abierto con vetas que corren hacia abajo) y su círculo de impacto
    const geo = new THREE.CylinderGeometry(0.05, 1, 1, 28, 1, true); geo.translate(0, -0.5, 0);
    this.tex = streakTexture(); this.tex.repeat.set(3, 1.2);
    this.cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.tex, color: 0xcfeaff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    this.cone.renderOrder = 6; this.cone.visible = false; this.cone.frustumCulled = false; this.cone.name = 'chorro_agua';
    const ringGeo = new THREE.RingGeometry(0.86, 1, 48); ringGeo.rotateX(-Math.PI / 2);
    const discGeo = new THREE.CircleGeometry(0.86, 40); discGeo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.3, depthWrite: false, depthTest: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ color: 0x4aa8f0, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.ring.visible = this.disc.visible = false; this.ring.renderOrder = this.disc.renderOrder = 6;
    sc.add(this.cone, this.ring, this.disc);
    this.el = hud();
  }

  // posición de la boquilla en el mundo
  nozzleWorld(out) { this.v.group.updateMatrixWorld(true); this.nozzle.updateWorldMatrix(true, false); return out.setFromMatrixPosition(this.nozzle.matrixWorld); }

  // círculo de impacto: dónde y con qué radio llega el agua según la altura y la velocidad del helicóptero
  computeImpact(nz) {
    const v = this.v, I = this.impact;
    let cx = nz.x, cz = nz.z, gy = terrainH(cx, cz), t = 0;
    const vd = Math.max(2, V0 - v.vy);
    for (let i = 0; i < 3; i++) {
      const h = Math.max(0.3, nz.y - gy);
      t = (-vd + Math.sqrt(vd * vd + 2 * G * h)) / G;
      cx = nz.x + v.vx * t; cz = nz.z + v.vz * t; gy = terrainH(cx, cz);
    }
    I.x = cx; I.z = cz; I.y = this.surfaceAt(cx, cz, gy); I.t = t; I.alt = Math.max(0.3, nz.y - I.y);
    I.R = 0.9 + V0 * Math.sin(HALF) * t;
    return I;
  }
  surfaceAt(x, z, gy) {
    const lk = this.v.def && this.v.def.lake;
    if (lk && Math.hypot(x - lk.x, z - lk.z) < lk.r) return lk.y;
    return gy;
  }

  update(dt, inp, driving) {
    const v = this.v, g = v.sys.game;
    this.t += dt;
    const alt = v.pos.y - v.groundY(v.pos.x, v.pos.z, v.pos.y);
    const flying = alt > 0.8;
    // ---- recarga: volando bajo sobre el agua del RÍO o del lago (la base ya no recarga)
    const lk = v.def && v.def.lake, rv = v.def && v.def.river;
    let filling = 0, wy = 0;
    if (rv && v.pos.y - rv.y < 9 && v.pos.y - rv.y > -1 && pathDist(v.pos.x, v.pos.z, rv.pts).d < rv.half) { filling = FILL_LAKE; wy = rv.y; }
    else if (lk && Math.hypot(v.pos.x - lk.x, v.pos.z - lk.z) < lk.r + 1.5 && v.pos.y - lk.y < 9 && v.pos.y - lk.y > -1) { filling = FILL_LAKE; wy = lk.y; }
    this.refilling = filling > 0 && this.level < 0.999;
    if (this.refilling) {
      this.level = Math.min(1, this.level + filling * dt);
      this.fullShown = false;
      if (g.fx && Math.random() < dt * 28) g.fx.splash(v.pos.x + (Math.random() - 0.5) * 5, wy, v.pos.z + (Math.random() - 0.5) * 5, 3, 0.7);   // el rotor levanta agua
    } else if (!this.fullShown && this.level >= 0.999) {
      this.fullShown = true;
      if (driving && g.floatAt) g.floatAt(v.pos, 3, '💧 Depósito lleno', 'small');
    }
    // ---- descarga
    const want = !!(driving && inp.water);
    const can = want && this.level > 0.002 && flying;
    this.k = damp(this.k, can ? 1 : 0, can ? 9 : 6, dt);
    if (want && !can && (this.hintT -= dt) <= 0) {
      this.hintT = 2.5;
      if (g.floatAt) g.floatAt(v.pos, 3, this.level <= 0.002 ? 'Depósito vacío · vuela bajo sobre el río para recargar' : 'Despega para soltar agua', 'small');
    }
    if (this.hintT > 0 && !want) this.hintT = Math.max(0, this.hintT - dt);
    const spraying = can;
    if (spraying) this.level = Math.max(0, this.level - DRAIN * dt);
    // ---- geometría del chorro
    const showAim = driving && flying;
    this.ring.visible = showAim; this.disc.visible = showAim;
    this.cone.visible = this.k > 0.03;
    if (showAim || this.cone.visible) {
      const nz = this.nozzleWorld(tmpV), I = this.computeImpact(nz);
      this.ring.position.set(I.x, I.y + 0.18, I.z); this.ring.scale.set(I.R, 1, I.R);
      this.disc.position.set(I.x, I.y + 0.16, I.z); this.disc.scale.set(I.R, 1, I.R);
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
      this.ring.material.opacity = (this.level > 0.002 ? 0.22 : 0.08) + this.k * 0.4 + (this.k > 0.5 ? 0.12 * pulse : 0);
      this.disc.material.opacity = this.k * 0.22;
      if (this.cone.visible) {
        // cono desde la boquilla hasta el centro del círculo de impacto
        const dx = I.x - nz.x, dy = I.y - nz.y, dz = I.z - nz.z, len = Math.hypot(dx, dy, dz) || 1;
        this.cone.position.copy(nz);
        tmpV.set(dx / len, dy / len, dz / len); tmpQ.setFromUnitVectors(DOWN, tmpV); this.cone.quaternion.copy(tmpQ);
        const rr = Math.max(0.6, I.R * 0.92);
        this.cone.scale.set(rr, len, rr);
        this.cone.material.opacity = 0.55 * this.k;
        this.tex.offset.y += dt * 2.6; this.tex.offset.x += dt * 0.05;
      }
      if (this.k > 0.4 && spraying) this.emitWater(dt, nz, I);
      if (spraying && g.hazards && g.hazards.sprayWater) {
        // el agua llega más concentrada cuanto más cerca del suelo (el círculo es menor): hay que bajar y apuntar
        g.hazards.sprayWater(I.x, I.z, I.R, dt, clamp(5.5 / I.R, 0.55, 1.6) * this.k);
      }
    }
    // ---- depósito: nivel dentro de la cápsula, indicador y sonido
    const lv = clamp(this.level, 0, 1);
    this.fill.scale.set(0.45 + 0.55 * lv, Math.max(0.001, lv), 0.45 + 0.55 * lv); this.fill.visible = lv > 0.01;
    if (driving) {
      this.el.style.display = 'flex';
      const f = this.el.querySelector('.ht-f'), tx = this.el.querySelector('.ht-t');
      f.style.width = `${Math.round(lv * 100)}%`;
      f.style.background = lv < 0.2 ? 'linear-gradient(90deg,#d9822b,#ffb454)' : 'linear-gradient(90deg,#2f8fe8,#7fd6ff)';
      tx.textContent = this.refilling ? 'RECARGANDO' : `${Math.round(lv * 100)}%`;
    } else this.el.style.display = 'none';
    if (g.audio && g.audio.heli) g.audio.heli(driving ? clamp(0.55 + 0.45 * (alt > 0.8 ? 1 : 0) + Math.abs(v.vf || 0) / 80, 0, 1) : 0, driving ? this.k : 0);
  }

  // gotas: cada una sale con su dirección dentro del cono, hereda la velocidad del helicóptero y cae con gravedad
  emitWater(dt, nz, I) {
    const v = this.v, fx = v.sys.game.fx; if (!fx) return;
    let n = 260 * dt * this.k; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const th = HALF * Math.sqrt(Math.random()), ph = Math.random() * Math.PI * 2, s = V0 * (0.9 + Math.random() * 0.2);
      const vx = Math.sin(th) * Math.cos(ph) * s + v.vx, vz = Math.sin(th) * Math.sin(ph) * s + v.vz, vy = -Math.cos(th) * s + v.vy;
      const life = clamp(I.t * 1.04 + 0.08, 0.35, 3.2);
      fx.water.emit(nz.x + (Math.random() - 0.5) * 0.4, nz.y, nz.z + (Math.random() - 0.5) * 0.4, vx, vy, vz, life, 0.35, 0.9 + Math.random() * 0.3, 0xeaf6ff, 0x8fcaf5, 0.9, 0.25, G, 0);
    }
    // impacto: salpicadura, espuma y vapor sobre el círculo de impacto (y el agua que rebota)
    let m = 48 * dt; m = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0);
    for (let i = 0; i < m; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * I.R * 0.95, px = I.x + Math.cos(a) * r, pz = I.z + Math.sin(a) * r;
      fx.spray(px, I.y + 0.25, pz, 0, 2.2, 0, 1);
      if (Math.random() < 0.25) fx.mist(px, I.y + 0.5, pz, 0xe8f4ff, 1.4);
    }
    if (Math.random() < dt * 9) fx.splash(I.x + (Math.random() - 0.5) * I.R, I.y + 0.1, I.z + (Math.random() - 0.5) * I.R, 4, 0.8);
  }

  dispose() {
    const sc = this.v.sys.scene;
    sc.remove(this.cone, this.ring, this.disc);
    this.v.body.remove(this.tankGroup);
    if (this.el) this.el.style.display = 'none';
    const g = this.v.sys.game; if (g.audio && g.audio.heli) g.audio.heli(0, 0);
  }
}
