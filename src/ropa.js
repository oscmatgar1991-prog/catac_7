/* ROPA TÉCNICA DE LOS PREMIOS: piezas del traje ignífugo (Terremoto), chaleco salvavidas con flotador (Volcán) y la boya de rescate con cuerda.
   Todo se construye con geometría y materiales PBR propios; equipo.js las ancla a los huesos del héroe sin tocar su modelo. */
import * as THREE from 'three';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';

const M = (color, { metal = 0.2, rough = 0.6, emissive = 0, ei = 0 } = {}) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, emissive, emissiveIntensity: ei });
const mesh = (geo, mat, parent, o = {}) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(o.x || 0, o.y || 0, o.z || 0); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  parent.add(m);
  return m;
};

/* ---------- TRAJE IGNÍFUGO: negro grafito, detalles rojos y bandas reflectantes ---------- */
const GRAF = () => M(0x1c1d21, { metal: 0.55, rough: 0.42 });
const RED = () => M(0xd2231a, { metal: 0.3, rough: 0.4, emissive: 0x4a0500, ei: 0.5 });
const REFL = () => M(0xe9edf2, { metal: 0.9, rough: 0.2, emissive: 0x777777, ei: 0.35 });

export function buildTrajePieza(kind) {
  const g = new THREE.Group(), G = GRAF(), R = RED(), F = REFL();
  if (kind === 'pecho') {
    mesh(new THREE.BoxGeometry(0.4, 0.34, 0.11), G, g);
    mesh(new THREE.BoxGeometry(0.11, 0.34, 0.118), R, g, { x: 0.0 });                                  // franja central roja
    mesh(new THREE.BoxGeometry(0.41, 0.035, 0.122), F, g, { y: -0.08 });                               // banda reflectante
    mesh(new THREE.BoxGeometry(0.41, 0.035, 0.122), F, g, { y: 0.07 });
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), M(0x9aa3ad, { metal: 1, rough: 0.2 }), g, { x: 0.14, y: 0.11, z: 0.062, rx: Math.PI / 2 }); // remache
  } else if (kind === 'hombro') {
    mesh(new THREE.SphereGeometry(0.095, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), G, g, { y: 0.0 });
    mesh(new THREE.TorusGeometry(0.095, 0.012, 8, 20), R, g, { rx: Math.PI / 2 });
  } else if (kind === 'brazal') {
    mesh(new THREE.CylinderGeometry(0.072, 0.064, 0.2, 14), G, g);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 14), R, g, { y: 0.07 });
    mesh(new THREE.CylinderGeometry(0.0735, 0.0735, 0.02, 14), F, g, { y: -0.05 });
  } else if (kind === 'guante') {
    mesh(new THREE.CylinderGeometry(0.066, 0.06, 0.1, 12), G, g);
    mesh(new THREE.CylinderGeometry(0.069, 0.069, 0.022, 12), R, g, { y: 0.045 });
  } else if (kind === 'greba') {
    mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.26, 14), G, g);
    mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.03, 14), R, g, { y: 0.09 });
    mesh(new THREE.CylinderGeometry(0.0965, 0.0965, 0.02, 14), F, g, { y: -0.06 });
  } else if (kind === 'bota') {
    mesh(new THREE.BoxGeometry(0.15, 0.1, 0.27), G, g, { z: 0.04 });
    mesh(new THREE.BoxGeometry(0.152, 0.03, 0.28), R, g, { y: -0.04, z: 0.04 });
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}

/* ---------- CHALECO SALVAVIDAS: naranja y blanco, bandas reflectantes, hebillas, flotador que se infla y luces de emergencia ---------- */
export function buildChaleco() {
  const g = new THREE.Group();
  const OR = M(0xff6a14, { metal: 0.05, rough: 0.7, emissive: 0x401400, ei: 0.2 }), WH = M(0xf4f1ea, { rough: 0.7 }), RF = REFL(), MT = M(0xa7b0ba, { metal: 1, rough: 0.2 });
  const body = new THREE.Group(); g.add(body);
  mesh(new THREE.BoxGeometry(0.4, 0.3, 0.07), OR, body, { z: 0.14 });                                    // panel delantero
  mesh(new THREE.BoxGeometry(0.4, 0.3, 0.07), OR, body, { z: -0.14 });                                   // panel trasero
  mesh(new THREE.BoxGeometry(0.405, 0.035, 0.075), RF, body, { y: 0.03, z: 0.14 });                       // bandas reflectantes
  mesh(new THREE.BoxGeometry(0.405, 0.035, 0.075), RF, body, { y: 0.03, z: -0.14 });
  mesh(new THREE.BoxGeometry(0.09, 0.3, 0.078), WH, body, { z: 0.14 });                                   // franja blanca central
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(0.07, 0.05, 0.3), OR, body, { x: s * 0.15, y: 0.15 });                    // tirantes sobre los hombros
    mesh(new THREE.BoxGeometry(0.03, 0.045, 0.02), MT, body, { x: s * 0.07, y: -0.04, z: 0.182 });       // hebillas metálicas
  }
  // flotador de collar (se infla): toro a la altura de los hombros
  const collar = new THREE.Group(); collar.position.y = 0.16; g.add(collar);
  const tor = mesh(new THREE.TorusGeometry(0.2, 0.06, 12, 26), OR, collar, { rx: Math.PI / 2 });
  mesh(new THREE.TorusGeometry(0.2, 0.062, 8, 26, 0.9), WH, collar, { rx: Math.PI / 2, rz: -0.45 });
  collar.scale.setScalar(0.12);
  // luces de emergencia
  const lm = M(0x111111, { emissive: 0xffe9a0, ei: 0 });
  const lights = [-1, 1].map((s) => mesh(new THREE.SphereGeometry(0.022, 10, 8), lm.clone(), body, { x: s * 0.17, y: 0.13, z: 0.18 }));
  g.userData = {
    /* infl: 0 plegado … 1 inflado · lights: parpadeo de emergencia */
    tick(t, infl, light) {
      const k = infl * infl * (3 - 2 * infl);
      collar.scale.setScalar(0.12 + 0.88 * k);
      body.scale.set(1 + 0.08 * k, 1, 1 + 0.12 * k);
      lights.forEach((l, i) => { l.material.emissiveIntensity = light ? 0.2 + 2.6 * (0.5 + 0.5 * Math.sin(t * 9 + i * Math.PI)) : 0.0; });
    },
  };
  return g;
}

/* ---------- BOYA DE RESCATE: aro naranja y blanco con cuerda; se lanza, rescata y vuelve ---------- */
function buildBoya() {
  const g = new THREE.Group();
  const OR = M(0xff5a10, { rough: 0.55, emissive: 0x401000, ei: 0.3 }), WH = M(0xffffff, { rough: 0.5 });
  mesh(new THREE.TorusGeometry(0.3, 0.1, 12, 24), OR, g);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; mesh(new THREE.BoxGeometry(0.16, 0.21, 0.21), WH, g, { x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, rz: a }); }
  const lamp = mesh(new THREE.SphereGeometry(0.045, 8, 6), M(0x111111, { emissive: 0xffe08a, ei: 2 }), g, { y: 0.3 });
  g.userData.lamp = lamp;
  return g;
}

export const SALVA = { throws: 2, range: 16, fly: 0.9, hold: 0.5, back: 1.0 };

export class Boya {
  constructor(g) {
    this.g = g;
    this.obj = buildBoya(); this.obj.visible = false;
    const pts = new Float32Array(14 * 3);
    this.rope = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0xf3efe6 }));
    this.rope.frustumCulled = false; this.rope.visible = false;
    this.root = new THREE.Group(); this.root.add(this.obj, this.rope); g.scene.add(this.root);
    this.state = 'idle'; this.t = 0; this.throws = SALVA.throws; this.v = null;
    this.from = new THREE.Vector3(); this.to = new THREE.Vector3(); this.pos = new THREE.Vector3();
  }
  reset() { this.state = 'idle'; this.obj.visible = false; this.rope.visible = false; this.throws = SALVA.throws; this.v = null; }
  get busy() { return this.state !== 'idle'; }
  hand() { const p = this.g.player; return this.from.set(p.pos.x, p.pos.y + p.H * 0.6, p.pos.z); }

  /* víctima a tiro: esperando, visible, sin escombros, a menos de SALVA.range y con sitio en los brazos del héroe */
  target() {
    const g = this.g, p = g.player;
    let best = null, bd = SALVA.range;
    for (const v of g.victims) {
      if (v.state !== 'waiting' || v.hidden || g.isBlocked(v) || v.thirsty) continue;
      const d = Math.hypot(v.wpos.x - p.pos.x, v.wpos.z - p.pos.z);
      if (d < bd && Math.abs(v.wpos.y - p.pos.y) < 6) { bd = d; best = v; }
    }
    return best;
  }
  canThrow() { return !this.busy && this.throws > 0 && this.g.state === 'playing' && this.g.player.carrying.length < this.g.player.capacity; }
  throwAt(v) {
    if (!this.canThrow() || !v) return false;
    this.v = v; this.state = 'fly'; this.t = 0; this.throws--;
    this.to.set(v.wpos.x, v.wpos.y + (v.height || 1) * 0.5, v.wpos.z);
    this.hand(); this.obj.visible = this.rope.visible = true;
    audio.tone(300, 0.12, 'triangle', 0.07);
    return true;
  }
  update(dt) {
    if (!this.busy) return;
    const g = this.g;
    if (g.state !== 'playing') { this.reset(); return; }
    this.t += dt;
    this.hand();
    const arc = (a, b, u, h) => this.pos.lerpVectors(a, b, u).setY(THREE.MathUtils.lerp(a.y, b.y, u) + Math.sin(u * Math.PI) * h);
    if (this.state === 'fly') {
      const u = Math.min(1, this.t / SALVA.fly);
      arc(this.from, this.to, u, 2.2);
      this.obj.rotation.set(this.t * 6, this.t * 4, 0);
      if (u >= 1) {
        this.state = 'hold'; this.t = 0;
        g.fx.sparkle(this.to.x, this.to.y, this.to.z, 0xffa060, 2.4);
        audio.splash();
      }
    } else if (this.state === 'hold') {
      this.pos.copy(this.to);
      this.obj.rotation.set(Math.PI / 2, 0, 0);
      if (this.t >= SALVA.hold) {
        const v = this.v;
        if (v && v.state === 'waiting' && !g.bubbles.has(v) && g.player.carrying.length < g.player.capacity) {
          g.pickup(v);                                          // el mismo rescate de siempre: cuentas, burbuja, puntos
          ui.banner('good', '🛟 ¡Rescatado con la boya!', `${this.throws} lanzamiento${this.throws === 1 ? '' : 's'} restante${this.throws === 1 ? '' : 's'}`);
        }
        this.state = 'back'; this.t = 0; this.to.copy(this.pos);
      }
    } else if (this.state === 'back') {
      const u = Math.min(1, this.t / SALVA.back), e = u * u;
      arc(this.to, this.from, e, 0.8);
      this.obj.rotation.set(Math.PI / 2 + this.t * 5, 0, 0);
      if (u >= 1) { this.state = 'idle'; this.obj.visible = this.rope.visible = false; return; }
    }
    this.obj.position.copy(this.pos);
    // cuerda con catenaria sencilla entre la mano y la boya
    const a = this.rope.geometry.attributes.position, n = a.count, sag = 0.5 * Math.min(1, this.from.distanceTo(this.pos) / 8) + 0.1;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      a.setXYZ(i, this.from.x + (this.pos.x - this.from.x) * u, this.from.y + (this.pos.y - this.from.y) * u - Math.sin(u * Math.PI) * sag, this.from.z + (this.pos.z - this.from.z) * u);
    }
    a.needsUpdate = true;
    this.obj.userData.lamp.material.emissiveIntensity = 1 + 1.5 * Math.sin(g.clock ? g.clock.elapsedTime * 10 : this.t * 10);
  }
}

/* ---------- CÁPSULA DE RESURRECCIÓN PORTÁTIL: cilindro blanco y turquesa a la espalda; al desplegarse proyecta un panel holográfico ---------- */
export function buildCapsulaDev() {
  const g = new THREE.Group();
  const WH = M(0xe8f2f0, { metal: 0.4, rough: 0.35 }), TQ = M(0x2fe6b8, { metal: 0.3, rough: 0.3, emissive: 0x0a8f70, ei: 1.1 }), DK = M(0x23303a, { metal: 0.8, rough: 0.4 });
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 16), WH, g);
  mesh(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), WH, g, { y: 0.15 });
  mesh(new THREE.SphereGeometry(0.07, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), DK, g, { y: -0.15 });
  const ring = mesh(new THREE.TorusGeometry(0.072, 0.011, 8, 20), TQ, g, { rx: Math.PI / 2, y: 0.05 });
  mesh(new THREE.BoxGeometry(0.03, 0.14, 0.03), TQ, g, { z: 0.068 });                                  // cruz de vida
  mesh(new THREE.BoxGeometry(0.1, 0.03, 0.03), TQ, g, { z: 0.068, y: 0.02 });
  // holograma: disco proyectado sobre la cápsula con un anillo giratorio
  const holo = new THREE.Group(); holo.position.y = 0.55; holo.visible = false; g.add(holo);
  const hm = new THREE.MeshBasicMaterial({ color: 0x7affc8, transparent: true, opacity: 0.35, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const disc = mesh(new THREE.CircleGeometry(0.34, 32), hm, holo); disc.renderOrder = 20;
  const hr = mesh(new THREE.RingGeometry(0.3, 0.34, 40), hm.clone(), holo); hr.material.opacity = 0.9; hr.renderOrder = 21;
  const cross = new THREE.Group(); holo.add(cross); cross.renderOrder = 22;
  for (const [w, h] of [[0.08, 0.3], [0.3, 0.08]]) { const c = mesh(new THREE.PlaneGeometry(w, h), hm.clone(), cross); c.material.opacity = 0.85; c.renderOrder = 22; }
  g.userData = { tick(t, open) { holo.visible = open > 0.02; holo.scale.setScalar(Math.max(0.01, open)); cross.rotation.z = t * 1.5; hr.rotation.z = -t * 0.8; ring.material.emissiveIntensity = 0.8 + 0.6 * Math.sin(t * 4) + open * 1.5; holo.rotation.y = t * 0.6; } };
  return g;
}
