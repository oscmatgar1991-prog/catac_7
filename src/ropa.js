/* BOYA DE RESCATE con cuerda (se lanza desde el chaleco salvavidas). El traje, el chaleco y el resto del equipo están en src/gear/. */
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
      if (v.state !== 'waiting' || v.hidden || g.isBlocked(v) || v.thirsty || g.prem.needsHeal(v)) continue;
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
