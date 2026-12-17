import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/* ======================================================================
   NÚCLEOS DE ENERGÍA (VFX_BOLA_EFECTO.GLB) — CAPA VISUAL INDEPENDIENTE
   Aquí NO hay lógica de juego: ningún poder lee nada de este archivo, ni cambia su daño, alcance, duración,
   recarga o animación por culpa de él. Los poderes solo AVISAN («aquí empieza / aquí termina un efecto») y esta
   capa dibuja el núcleo, su halo y sus partículas, y los recoge solos al acabar.

   El GLB original trae 5 núcleos fundidos en una sola malla de 100 mil triángulos y tres texturas de 4096 px.
   `public/models/props/vfx/nucleos_vfx.glb` es una COPIA derivada (el original no se toca): una malla por núcleo,
   cada una centrada y a radio 1, simplificada (2,5–5 mil triángulos) y con una sola textura de 1024 px.
     fuego · electrico · oscuro (cósmico/roca) · agua · espejismo
   Una sola geometría y una sola textura por núcleo, compartidas por todas las apariciones (no se duplica nada).
   Si el archivo no carga, los poderes funcionan igual (simplemente no hay núcleos).
   ====================================================================== */

const KINDS = ['fuego', 'electrico', 'oscuro', 'agua', 'espejismo'];
const MAX_ACTIVE = 14;                       // tope de núcleos a la vez (varios enemigos + varios poderes)
const URL = (import.meta.env.BASE_URL || '/') + 'models/props/vfx/nucleos_vfx.glb';
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (k) => k * k * (3 - 2 * k);
const back = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

let haloTex = null;
function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c); haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}

export class Nucleos {
  constructor(game) {
    this.g = game;
    this.geo = {};                // kind → BufferGeometry (compartida)
    this.map = null;              // textura compartida
    this.items = [];
    this.group = new THREE.Group(); this.group.name = 'nucleos_vfx';
    game.scene.add(this.group);
    this.loading = null;
    this.ready = false;
    this.haloMat = {};            // color → material del halo (compartido)
    this.camV = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    // se carga en un hueco libre tras arrancar (no compite con el mundo ni con los héroes)
    const go = () => this.load();
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 6000 }); else setTimeout(go, 3000);
  }

  load() {
    if (this.loading) return this.loading;
    this.loading = new GLTFLoader().loadAsync(URL).then((gltf) => {
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        const k = KINDS.find((n) => o.name === 'nucleo_' + n || (o.parent && o.parent.name === 'nucleo_' + n));
        if (!k) return;
        this.geo[k] = o.geometry;
        if (!this.map && o.material && o.material.map) this.map = o.material.map;
      });
      this.ready = KINDS.every((k) => this.geo[k]) && !!this.map;
      if (!this.ready) console.warn('[nucleos] el GLB no tiene los cinco núcleos esperados');
    }).catch((e) => { console.warn('[nucleos] no se pudo cargar el GLB (los poderes siguen igual):', e && e.message); });
    return this.loading;
  }

  haloMaterial(color) {
    let m = this.haloMat[color];
    if (!m) {
      m = this.haloMat[color] = new THREE.SpriteMaterial({ map: halo(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    }
    return m;
  }

  /* Crea un núcleo.
     kind     'fuego' | 'electrico' | 'oscuro' | 'agua' | 'espejismo'
     at       Vector3 fijo o función () => Vector3 (se sigue cada fotograma)
     r        radio del núcleo en metros
     life     segundos de vida (el núcleo se apaga solo)  ·  fin/fout: aparición y desaparición
     haloColor, haloK   resplandor aditivo que lo envuelve
     spin     vueltas por segundo · pulse: amplitud del latido · grow: 1 = nace pequeño y crece (con rebote)
     rise     metros que sube durante su vida · avoid: true = se aclara si tapa al héroe desde la cámara
     emit(dt, c)  partículas propias (se llama cada fotograma)
     Devuelve un mando { kill(fout), set(at), flash(k), alive } */
  spawn(kind, o = {}) {
    if (!this.ready || !this.geo[kind]) return null;
    if (this.items.length >= MAX_ACTIVE) { // ya hay muchos: se retira el más viejo (nunca se acumulan)
      const old = this.items[0]; old.kill(0.1);
    }
    const mat = new THREE.MeshBasicMaterial({ map: this.map, color: new THREE.Color(1.25, 1.25, 1.25), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const mesh = new THREE.Mesh(this.geo[kind], mat);
    mesh.renderOrder = 8; mesh.frustumCulled = false; mesh.userData.own = true;
    if (o.see) { mat.depthTest = false; mesh.renderOrder = 10; }   // se ve a través del cuerpo del enemigo que contiene (energía dentro de la burbuja)
    const spr = new THREE.Sprite(this.haloMaterial(o.haloColor ?? 0xffffff).clone());
    spr.material.opacity = 0; spr.renderOrder = 9; spr.userData.own = true;
    this.group.add(mesh, spr);
    const c = {
      kind, mesh, spr, mat, t: 0, dead: false, killT: -1, fout0: 0,
      at: o.at, r: o.r ?? 0.6, life: Math.min(o.life ?? 1.2, 14), fin: o.fin ?? 0.22, fout: o.fout ?? 0.35,
      haloK: o.haloK ?? 2.6, spin: o.spin ?? 0.35, pulse: o.pulse ?? 0.06, grow: o.grow ?? 1, rise: o.rise ?? 0, avoid: !!o.avoid, see: !!o.see,
      emit: o.emit || null, tilt: rnd(-0.3, 0.3), ph: rnd(0, TAU), flashT: 0, base: null, op: o.opacity ?? 1, hop: o.haloOpacity ?? 0.7,
      alive: true,
      kill: (f) => { if (c.dead || c.killT >= 0) return; c.killT = c.t; c.fout0 = f ?? c.fout; },
      set: (at) => { c.at = at; },
      flash: (k = 1) => { c.flashT = 0.22; c.flashK = k; },
    };
    c.pos = V(0, 0, 0);
    this.items.push(c);
    this.place(c);
    return c;
  }

  place(c) {
    const a = typeof c.at === 'function' ? c.at() : c.at;
    if (a) c.pos.copy(a);
    if (!c.base) c.base = c.pos.clone();
  }

  update(dt) {
    if (!this.items.length) return;
    const cam = this.g.camera.position, pl = this.g.player;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const c = this.items[i];
      c.t += dt;
      this.place(c);
      const ending = c.killT >= 0 ? clamp((c.t - c.killT) / Math.max(0.02, c.fout0), 0, 1) : (c.t > c.life - c.fout ? clamp((c.t - (c.life - c.fout)) / c.fout, 0, 1) : 0);
      if (ending >= 1 || c.t >= c.life + 0.05) { this.free(c, i); continue; }
      const k = clamp(c.t / Math.max(0.02, c.fin), 0, 1);
      const appear = c.grow ? back(k) : ease(k);
      c.flashT = Math.max(0, c.flashT - dt);
      const flash = c.flashT > 0 ? 1 + (c.flashK || 1) * 0.35 * (c.flashT / 0.22) : 1;
      const beat = 1 + c.pulse * Math.sin(c.t * 7.5 + c.ph);
      const sc = Math.max(0.001, c.r * Math.max(0, appear) * beat * flash * (1 - 0.55 * ease(ending)));
      // se aclara si queda entre la cámara y el héroe (nunca tapa la visión del jugador)
      let vis = 1;
      if (c.avoid && pl) {
        const hy = pl.pos.y + (pl.H || 1.6) * 0.55;
        const a = cam, b = this.tmp.set(pl.pos.x, hy, pl.pos.z), ab = this.tmp2.subVectors(b, a), L2 = ab.lengthSq() || 1;
        const u = clamp(this.camV.subVectors(c.pos, a).dot(ab) / L2, 0, 1);
        const px = a.x + ab.x * u, py = a.y + ab.y * u, pz = a.z + ab.z * u;
        const d = Math.hypot(c.pos.x - px, c.pos.y - py, c.pos.z - pz);
        if (u < 0.98) vis = clamp((d - c.r * 0.6) / (c.r * 1.6), 0.18, 1);
      }
      const op = c.op * Math.min(1, k * 1.6) * (1 - ease(ending)) * vis;
      c.mat.opacity = op;
      c.mesh.visible = op > 0.01;
      c.mesh.position.set(c.pos.x, c.pos.y + c.rise * clamp(c.t / c.life, 0, 1), c.pos.z);
      c.mesh.scale.setScalar(sc);
      c.mesh.rotation.set(c.tilt, c.t * c.spin * TAU, c.tilt * 0.5);
      c.spr.position.copy(c.mesh.position);
      c.spr.scale.setScalar(sc * c.haloK * (1 + 0.1 * Math.sin(c.t * 5 + c.ph)));
      c.spr.material.opacity = c.hop * Math.min(1, k * 1.4) * (1 - ease(ending)) * (0.8 + 0.2 * flash) * Math.min(1, vis + 0.3);
      c.spr.visible = c.spr.material.opacity > 0.01;
      if (c.emit) c.emit(dt, c, sc);
    }
  }

  free(c, i) {
    this.group.remove(c.mesh, c.spr);
    c.mat.dispose(); c.spr.material.dispose();   // (la geometría y la textura son compartidas: no se tocan)
    c.dead = true; c.alive = false;
    this.items.splice(i, 1);
  }

  clear() { for (let i = this.items.length - 1; i >= 0; i--) this.free(this.items[i], i); }

  /* ====================================================================
     RECETAS POR PODER (cada una usa el mismo núcleo de forma distinta)
     ==================================================================== */
  get fx() { return this.g.fx; }
  spark(x, y, z, sp, col0, col1, life = 0.6, s0 = 0.07, up = 1) {
    const a = rnd(0, TAU), e = rnd(0.2, 1);
    this.fx.spark.emit(x, y, z, Math.cos(a) * sp * e, rnd(-0.3, 1) * up * sp * 0.6, Math.sin(a) * sp * e, life, s0, 0.02, col0, col1, 1, 0, 0, 1);
  }

  // NILO · núcleo ACUÁTICO dentro de la burbuja que contiene al enemigo. `getCenter()` devuelve el centro de la burbuja.
  bubbleCore(getCenter, R) {
    const c = this.spawn('agua', {
      at: getCenter, r: Math.max(0.3, R * 0.42), life: 12, fin: 0.5, fout: 0.3, spin: 0.25, pulse: 0.09, haloColor: 0x58c8ff, haloK: 2.3, haloOpacity: 0.4, opacity: 0.85, see: true,
      emit: (dt, k, sc) => {
        if (Math.random() < dt * 14) { const a = rnd(0, TAU), rr = R * rnd(0.55, 0.95); this.fx.spark.emit(k.pos.x + Math.cos(a) * rr, k.pos.y + rnd(-R, R) * 0.7, k.pos.z + Math.sin(a) * rr, 0, rnd(0.2, 0.7), 0, rnd(0.5, 0.9), 0.05, 0.015, 0xbff0ff, 0x2a9aff, 0.9, 0, 0, 1); }
      },
    });
    return c;
  }
  // al soltar al enemigo: el núcleo estalla en agua
  bubbleRelease(c, pos, R) {
    if (c) c.kill(0.12);
    if (!this.ready) return;
    for (let i = 0; i < 16; i++) this.spark(pos.x, pos.y, pos.z, rnd(2.5, 5), 0xd8f6ff, 0x3aa6ff, rnd(0.4, 0.8), 0.07, 0.8);
    const f = this.spawn('agua', { at: pos.clone(), r: Math.max(0.28, R * 0.34), life: 0.45, fin: 0.04, fout: 0.4, spin: 1.2, pulse: 0.0, haloColor: 0x9fe4ff, haloK: 3.2, haloOpacity: 0.8, grow: 0 });
    if (f) f.rise = 0.3;
  }

  // BADA · núcleo de ESPEJISMO sobre la arena movediza, unido por hilos de energía a cada enemigo atrapado.
  sandTrap(at, y0, R, life) {
    const base = V(at.x, y0, at.z);
    const links = [];
    const c = this.spawn('espejismo', {
      at: () => this.tmp.set(base.x, base.y + 1.7 + 0.12 * Math.sin(performance.now() * 0.002), base.z), r: Math.min(0.85, 0.5 + R * 0.05), life, fin: 0.7, fout: 0.8, spin: -0.18, pulse: 0.05,
      haloColor: 0xb070ff, haloK: 2.2, haloOpacity: 0.5, avoid: true,
      emit: (dt, k) => {
        // arena suspendida que gira alrededor del núcleo y energía oscura que sube de la arena
        if (Math.random() < dt * 22) { const a = k.t * 1.6 + rnd(0, TAU), rr = rnd(0.5, 1.5); this.fx.spark.emit(base.x + Math.cos(a) * rr, base.y + rnd(0.3, 2.0), base.z + Math.sin(a) * rr, -Math.sin(a) * 0.9, rnd(0.1, 0.6), Math.cos(a) * 0.9, rnd(0.7, 1.3), 0.06, 0.015, 0xe8c070, 0xb88a3a, 0.8, 0, 0, 0.6); }
        if (Math.random() < dt * 8) this.fx.spark.emit(base.x + rnd(-R, R) * 0.5, base.y + 0.1, base.z + rnd(-R, R) * 0.5, 0, rnd(0.8, 1.6), 0, rnd(0.8, 1.4), 0.07, 0.02, 0xc090ff, 0x3a1a6a, 0.8, 0, 0, 0.4);
        // hilos: del núcleo a los pies de cada atrapado (cada pocos fotogramas, ligeramente quebrados)
        k.linkT = (k.linkT || 0) - dt;
        if (k.linkT <= 0 && links.length) {
          k.linkT = 0.12;
          for (const t of links) {
            if (!t || t.dead || !t.pos) continue;
            const a = k.mesh.position, b = V(t.pos.x, t.pos.y + 0.25, t.pos.z);
            this.g.vfx.bolt(a.clone(), b, { color: 0xb070ff, life: 0.16, jag: 0.22, segs: 5 });
            this.fx.spark.emit(b.x, b.y + 0.2, b.z, rnd(-0.4, 0.4), rnd(0.4, 1.2), rnd(-0.4, 0.4), 0.5, 0.05, 0.01, 0xe8c070, 0x8a5a20, 0.9, 0, 0, 0.5);
          }
        }
      },
    });
    if (c) { c.links = links; c.link = (t) => { if (!links.includes(t)) { links.push(t); c.flash(1); } }; c.unlinkAll = () => { links.length = 0; }; }
    return c;
  }
  // distorsión: un destello de espejismo cuando la arena se suelta
  sandRelease(c) { if (c) { c.unlinkAll && c.unlinkAll(); c.flash(2); c.kill(0.5); } }

  // VOYA · núcleo CÓSMICO en los teletransportes. Siempre fuera del cuerpo (detrás de ella o sobre la cabeza).
  voyaDepart(center, lvl) {
    const c = this.spawn('oscuro', {
      at: center.clone(), r: 0.5 + 0.08 * lvl, life: 0.42, fin: 0.06, fout: 0.34, spin: 1.4, pulse: 0.0, grow: 0, haloColor: 0x7aa8ff, haloK: 3.2, haloOpacity: 0.85,
      emit: (dt, k, sc) => {   // las partículas CONVERGEN en el punto de partida: el espacio se pliega
        for (let i = 0; i < 2; i++) { const a = rnd(0, TAU), rr = 1.8 * (1 - clamp(k.t / 0.42, 0, 1)) + 0.2, y = rnd(-0.8, 0.8); this.fx.spark.emit(k.pos.x + Math.cos(a) * rr, k.pos.y + y, k.pos.z + Math.sin(a) * rr, -Math.cos(a) * 3, -y * 2, -Math.sin(a) * 3, 0.25, 0.06, 0.01, 0xd8e8ff, 0x4a6aff, 1, 0, 0, 0); }
      },
    });
    return c;
  }
  voyaArrive(center, back, lvl) {   // `back`: dirección contraria a la marcha (el núcleo queda detrás: nunca atraviesa su cuerpo)
    const p = center.clone().addScaledVector(back, 1.15); p.y += 0.1;
    this.spawn('oscuro', {
      at: p, r: 0.42 + 0.07 * lvl, life: 0.7, fin: 0.1, fout: 0.5, spin: 1.1, pulse: 0.04, haloColor: 0x9ec0ff, haloK: 3.0, haloOpacity: 0.8, rise: 0.25,
      emit: (dt, k) => { if (Math.random() < dt * 40) { const a = rnd(0, TAU); this.fx.spark.emit(k.pos.x, k.pos.y, k.pos.z, Math.cos(a) * 2.5 + back.x * 2, rnd(-0.3, 0.9), Math.sin(a) * 2.5 + back.z * 2, 0.5, 0.06, 0.01, 0xe8f0ff, 0x5a7aff, 1, 0, 0, 1); } },
    });
  }
  voyaBurst(center, H) {   // al completar los tres saltos: núcleo sobre su cabeza que se abre en una onda cósmica
    const p = center.clone(); p.y += H * 0.5 + 1.7;
    const c = this.spawn('oscuro', {
      at: p, r: 0.9, life: 1.05, fin: 0.16, fout: 0.55, spin: 0.9, pulse: 0.08, haloColor: 0xbcd4ff, haloK: 3.6, haloOpacity: 0.9, avoid: true,
      emit: (dt, k) => { if (Math.random() < dt * 60) { const a = rnd(0, TAU), sp = rnd(3, 7); this.fx.spark.emit(k.pos.x, k.pos.y, k.pos.z, Math.cos(a) * sp, rnd(-1.5, 1.5), Math.sin(a) * sp, 0.7, 0.08, 0.01, 0xffffff, 0x4a6aff, 1, 0, 0, 1.5); } },
    });
    if (c) c.flash(2.5);
  }

  // KYRA · núcleo ELÉCTRICO sobre el centro de la Aurora Polar. Flota sobre la zona y descarga a los enemigos congelados.
  aurora(center, life, radius) {
    const base = center.clone();
    const c = this.spawn('electrico', {
      at: () => this.tmp.set(base.x, base.y + 3.1 + 0.15 * Math.sin(performance.now() * 0.0015), base.z), r: 0.85, life, fin: 0.9, fout: 1.0, spin: 0.22, pulse: 0.07,
      haloColor: 0x6ad8ff, haloK: 2.8, haloOpacity: 0.55, avoid: true, opacity: 0.95,
      emit: (dt, k) => {
        const m = k.mesh.position;
        if (Math.random() < dt * 5) {   // arco eléctrico del núcleo al hielo del suelo
          const a = rnd(0, TAU), rr = rnd(0.25, 1) * radius * 0.8, x = base.x + Math.cos(a) * rr, z = base.z + Math.sin(a) * rr;
          this.g.vfx.bolt(m.clone(), V(x, base.y + 0.15, z), { color: 0x9ae8ff, life: 0.18, jag: 0.5, segs: 6 });
          this.fx.ice.emit && this.fx.ice.emit(x, base.y + 0.3, z, rnd(-0.3, 0.3), rnd(0.5, 1.4), rnd(-0.3, 0.3), 0.8, 0.12, 0.02, 0xe8fbff, 0x6ad0ff, 0.9, 0, 0, 0.5);
        }
        if (Math.random() < dt * 16) { const a = rnd(0, TAU); this.fx.spark.emit(m.x + Math.cos(a) * 0.6, m.y + rnd(-0.5, 0.5), m.z + Math.sin(a) * 0.6, Math.cos(a) * 0.8, rnd(-0.4, 0.4), Math.sin(a) * 0.8, 0.6, 0.06, 0.01, 0xe8fbff, 0x4aa8ff, 1, 0, 0, 1); }
      },
    });
    if (c) c.zap = (target) => { // descarga hacia un enemigo que acaba de congelarse
      const m = c.mesh.position, t = target.pos;
      this.g.vfx.bolt(m.clone(), V(t.x, t.y + (target.heavy ? 1.6 : 1.0), t.z), { color: 0xcff4ff, life: 0.24, jag: 0.45, segs: 7 });
      c.flash(1);
    };
    return c;
  }

  // KAIRO · núcleo de FUEGO en el corazón de cada géiser: late dentro de la columna y la alimenta
  geyser(x, y, z, life, h) {
    this.spawn('fuego', {
      at: V(x, y + 0.85, z), r: 0.62, life, fin: 0.18, fout: 0.5, spin: 0.6, pulse: 0.14, haloColor: 0xff8a2a, haloK: 3.0, haloOpacity: 0.7, rise: Math.min(1.6, h * 0.18), avoid: true,
      emit: (dt, k) => {
        if (Math.random() < dt * 26) this.fx.spark.emit(k.pos.x + rnd(-0.3, 0.3), k.mesh.position.y, k.pos.z + rnd(-0.3, 0.3), rnd(-0.6, 0.6), rnd(2, 5), rnd(-0.6, 0.6), rnd(0.6, 1.1), 0.08, 0.015, 0xffe08a, 0xff4a10, 1, 0, -1.5, 0.3);
        if (Math.random() < dt * 5) this.fx.ember(k.pos.x + rnd(-0.4, 0.4), k.mesh.position.y + 0.3, k.pos.z + rnd(-0.4, 0.4), 1);
      },
    });
  }

  // AMBAR · núcleo ELÉCTRICO: corazón de la tormenta (late con cada rayo) y destello del picado
  stormHeart(getAt, life) {
    return this.spawn('electrico', {
      at: getAt, r: 1.0, life, fin: 0.6, fout: 0.7, spin: 0.35, pulse: 0.09, haloColor: 0xfff0a0, haloK: 2.6, haloOpacity: 0.5, opacity: 0.85, avoid: true,
      emit: (dt, k) => { if (Math.random() < dt * 14) { const m = k.mesh.position, a = rnd(0, TAU); this.fx.spark.emit(m.x + Math.cos(a) * 0.8, m.y + rnd(-0.4, 0.4), m.z + Math.sin(a) * 0.8, Math.cos(a), rnd(-1, 0.2), Math.sin(a), 0.5, 0.06, 0.01, 0xfffbd0, 0xffc830, 1, 0, 0.5, 1); } },
    });
  }
  diveImpact(p, H = 1.6) {   // sobre la cabeza de Ámbar (nunca dentro de su cuerpo)
    const c = this.spawn('electrico', {
      at: V(p.x, p.y + H + 0.9, p.z), r: 0.7, life: 0.8, fin: 0.07, fout: 0.55, spin: 1.3, pulse: 0.0, haloColor: 0xfff0a0, haloK: 3.4, haloOpacity: 0.85, grow: 0, avoid: true,
      emit: (dt, k) => { if (Math.random() < dt * 50) { const a = rnd(0, TAU), sp = rnd(3, 8); this.fx.spark.emit(k.pos.x, k.pos.y, k.pos.z, Math.cos(a) * sp, rnd(0, 2), Math.sin(a) * sp, 0.55, 0.07, 0.01, 0xffffff, 0xffc030, 1, 0, 0, 1.5); } },
    });
    if (c) c.flash(2);
  }

  // JAGLION · núcleo de FUEGO bajo la obsidiana: la grieta de magma que alimenta el pincho final
  obsidian(x, y, z) {
    this.spawn('fuego', {
      at: V(x, y + 0.7, z), r: 0.7, life: 1.2, fin: 0.12, fout: 0.7, spin: 0.5, pulse: 0.1, haloColor: 0xc060ff, haloK: 2.8, haloOpacity: 0.6, rise: 0.8, avoid: true,
      emit: (dt, k) => { if (Math.random() < dt * 24) this.fx.spark.emit(k.pos.x + rnd(-0.4, 0.4), k.mesh.position.y, k.pos.z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(1.5, 4), rnd(-1, 1), 0.7, 0.07, 0.015, 0xffc070, 0x5a1a9a, 1, 0, -2, 0.4); },
    });
  }

  // DONA · núcleo TERRESTRE (oscuro, rocoso) al abrirse y cerrarse el túnel de tierra
  earthBurst(x, y, z, k, col, bx = 0, bz = 0) {   // detrás de ella (a su espalda), no dentro del cuerpo
    const c = this.spawn('oscuro', {
      at: V(x - bx * 1.0, y + 0.5 * k, z - bz * 1.0), r: 0.38 + 0.2 * k, life: 0.55, fin: 0.06, fout: 0.42, spin: 1.5, pulse: 0.0, grow: 0, haloColor: col, haloK: 3.0, haloOpacity: 0.6, rise: 0.5 + 0.4 * k,
      emit: (dt, kk) => { if (Math.random() < dt * 40) { const a = rnd(0, TAU), sp = rnd(1.5, 4.5) * (0.6 + 0.4 * k); this.fx.spark.emit(kk.pos.x, kk.mesh.position.y, kk.pos.z, Math.cos(a) * sp, rnd(1, 4), Math.sin(a) * sp, 0.6, 0.07, 0.015, col, 0x3a2a14, 0.9, 0, -6, 0.3); } },
    });
    if (c) c.flash(1);
  }
}
