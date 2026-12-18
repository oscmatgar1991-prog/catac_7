import * as THREE from 'three';
import { propModelRig } from './props.js';
import { golemBones, poseGolem } from './golemrig.js';

/* ======================================================================
   TERREMOTO · ENCUENTRO SÍSMICO: EL GÓLEM DE TIERRA (GOLEM_TIERRA.glb)
   Evento aparte de la grieta que persigue (esa sigue igual). Dura 6,2 s: el suelo se resquebraja (0-1,2),
   el gólem emerge (1,2-2,4), alza el cuerpo y golpea (2,4-3), la onda se expande (3-4,3) y tras una última
   sacudida se hunde (4,8-6,2). La onda se esquiva saltando; un solo golpe leve que nunca mata.
   Esqueleto propio (tools/rig_golem.mjs): patas, cabeza y mandíbula. Las rocas son efecto visual (sin colisión).
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

const H = 6;              // alto del gólem (m)
const YAW = 0;            // giro para que el frente del modelo mire a +Z
const WAVE_R = 17;        // alcance de la onda (m)
const WAVE_T = 2.95;      // instante del golpe
const WAVE_D = 1.3;       // lo que tarda la onda en llegar al final
const DMG = 0.3;          // 30 % de la vida máxima, una sola vez
const ROCKS = 36, SPIKES = 26, CRACKS = 9;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export const terraGolem = (Base) => class GolemSismico extends Base {
  // otro: el evento de la grieta; el gólem no empieza mientras ella está en marcha
  constructor(ctx, otro) {
    super(ctx, { first: [34, 46], gap: [50, 70] });
    this.otro = otro;
    this.light = new THREE.PointLight(0xffa030, 0, 24, 1.5); this.group.add(this.light);
    this.rockGeo = new THREE.DodecahedronGeometry(1, 0);
    this.spikeGeo = new THREE.ConeGeometry(0.75, 1.7, 5).translate(0, 0.45, 0);
    this.ringGeo = new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2);
    for (const g of [this.rockGeo, this.spikeGeo, this.ringGeo]) g.userData.shared = true;
  }

  floor(x, z, y) { const P = this.ctx.player; return P.floorY ? P.floorY(x, z, y + 1.5) : this.ground(x, z); }

  // suelo despejado y llano, a media distancia y a ser posible por delante del héroe
  sitio() {
    const P = this.P, W = this.ctx.game.world, h = this.hdg;
    if (this.inSafe(P.x, P.z, 3)) return null;
    const base = Math.atan2(h.x, h.z);
    for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI]) for (const d of [11, 9, 14]) {
      const x = P.x + Math.sin(base + da) * d, z = P.z + Math.cos(base + da) * d;
      if (this.inSafe(x, z, 8) || this.nearVictim(x, z, 4)) continue;
      const y = this.floor(x, z, P.y);
      if (Math.abs(y - P.y) > 1.5) continue;
      const near = W.solidsNear(x - 2.8, x + 2.8, z - 2.8, z + 2.8, []) || [];
      if (near.some((o) => o.x1 > x - 2.8 && o.x0 < x + 2.8 && o.z1 > z - 2.8 && o.z0 < z + 2.8 && o.y1 > y + 0.5 && o.y0 < y + H)) continue;
      return { x, y, z };
    }
    return null;
  }

  update(dt) {
    super.update(dt);
    if (this.failed) { this.failed = false; this.next = 4; }
  }

  launch() {
    const s = !(this.otro && this.otro.evs.length) && this.sitio();
    const model = s && propModelRig('ev_golem_tierra');
    if (!model) { this.failed = true; return null; }
    const P = this.P;
    model.traverse((o) => { if (o.isMesh) { o.userData.shared = true; o.geometry.userData.shared = true; o.material.userData.shared = true; o.frustumCulled = false; } });
    const root = new THREE.Group(); root.position.set(s.x, s.y, s.z); root.rotation.y = Math.atan2(P.x - s.x, P.z - s.z); this.group.add(root);
    const body = new THREE.Group(), pivot = new THREE.Group();
    model.scale.multiplyScalar(H); model.rotation.y = YAW;
    pivot.add(model); body.add(pivot); body.position.y = -H - 0.5; body.visible = false; root.add(body);

    // grietas luminosas: cintas en zigzag que siguen el suelo y se abren desde el centro
    const crackM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa42a).multiplyScalar(1.5), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    const darkM = new THREE.MeshBasicMaterial({ color: 0x1a0d06, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const cracks = [];
    for (let i = 0; i < CRACKS; i++) {
      let a = (i / CRACKS) * TAU + rnd(-0.2, 0.2), x = s.x, z = s.z, y = s.y;
      const pts = [{ x, y, z }], len = rnd(7, 11);
      for (let d = 1.1; d <= len; d += 1.1) {
        const b = a + rnd(-0.5, 0.5);
        x += Math.sin(b) * 1.1; z += Math.cos(b) * 1.1;
        const gy = this.floor(x, z, y);
        if (Math.abs(gy - y) > 0.9) break;
        y = gy; pts.push({ x, y, z });
      }
      if (pts.length > 2) cracks.push(this.cinta(pts, 0.34, darkM, 0.05), this.cinta(pts, 0.13, crackM, 0.08));
    }
    const rockM = new THREE.MeshStandardMaterial({ color: 0x8a6a4a, roughness: 1, flatShading: true });
    const rocks = new THREE.InstancedMesh(this.rockGeo, rockM, ROCKS), spikes = new THREE.InstancedMesh(this.spikeGeo, rockM, SPIKES);
    for (const m of [rocks, spikes]) { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(m); }
    // piedras sueltas alrededor (saltan con el golpe) y elevaciones del terreno en dos coronas
    const stones = Array.from({ length: ROCKS }, () => {
      const a = rnd(0, TAU), d = rnd(2.8, 11), x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, y = this.floor(x, z, s.y);
      return { x, y, z, floor: y, vx: 0, vy: 0, vz: 0, r: rnd(0.14, 0.42), rx: rnd(0, TAU), ry: rnd(0, TAU), fly: false, d };
    });
    const bumps = Array.from({ length: SPIKES }, (_, i) => {
      const d = i < 10 ? 5 : 10.5, a = (i < 10 ? i / 10 : (i - 10) / 16) * TAU + rnd(-0.15, 0.15);
      const x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, y = this.floor(x, z, s.y);
      const skip = Math.abs(y - s.y) > 1.5 || this.inSafe(x, z, 1) || this.nearVictim(x, z, 2);
      return { x, y, z, d, h: skip ? 0 : rnd(0.45, 0.95), ry: rnd(0, TAU), tx: rnd(-0.3, 0.3), tz: rnd(-0.3, 0.3) };
    });
    const ringM = new THREE.MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const rings = [new THREE.Mesh(this.ringGeo, ringM), new THREE.Mesh(this.ringGeo, ringM)];
    for (const r of rings) { r.position.set(s.x, s.y + 0.18, s.z); r.visible = false; r.frustumCulled = false; this.group.add(r); }

    this.say('golemtierra', '⛰️ ¡El Gólem de Tierra despierta!', 'Salta la onda cuando golpee el suelo', true);
    this.sfx('rumble');
    this.ctx.chase.shake(0.1);
    this.light.position.set(s.x, s.y + 1.5, s.z);
    const e = { bones: golemBones(model), t: 0, x: s.x, y: s.y, z: s.z, root, body, pivot, cracks, crackM, darkM, rocks, spikes, rockM, stones, bumps, rings, ringM, hit: false, cue: 0, wave: 0 };
    this.colocar(e);
    return e;
  }

  cinta(pts, half, material, lift) {
    const pos = [], idx = [];
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const w = half * (1 - (i / pts.length) * 0.85);
      pos.push(p.x - (-dz / l) * w, p.y + lift, p.z - (dx / l) * w, p.x + (-dz / l) * w, p.y + lift, p.z + (dx / l) * w);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, material); m.renderOrder = lift > 0.06 ? 4 : 3; m.frustumCulled = false; m.userData.n = idx.length; this.group.add(m);
    return m;
  }

  // matrices de piedras y elevaciones
  colocar(e) {
    e.stones.forEach((r, i) => e.rocks.setMatrixAt(i, _m.compose(_p.set(r.x, r.y + r.r * 0.5, r.z), _q.setFromEuler(_e.set(r.rx, r.ry, 0)), _s.setScalar(r.r))));
    const down = smooth((e.t - 4.9) / 1.1);
    e.bumps.forEach((b, i) => {
      const k = b.h ? smooth((e.wave - b.d) / 1.6) * (1 - down) : 0;
      e.spikes.setMatrixAt(i, _m.compose(_p.set(b.x, b.y - (1 - k) * 0.6, b.z), _q.setFromEuler(_e.set(b.tx, b.ry, b.tz)), _s.set(b.h * k, b.h * k * 1.2, b.h * k)));
    });
    e.rocks.instanceMatrix.needsUpdate = true; e.spikes.instanceMatrix.needsUpdate = true;
  }

  sfx(name) { const a = this.ctx.audio; if (a && a.sfx) a.sfx(name); }

  polvo(e, n, r, up) {
    const fx = this.ctx.fx;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), d = rnd(0.5, 1) * r, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d;
      fx.rock(x, e.y + 0.3, z);
      if (i % 2 === 0) fx.dustPuff(x, e.y + rnd(0.3, up), z, 1.8);
    }
  }

  tick(e, dt) {
    e.t += dt;
    const t = e.t, ctx = this.ctx, fx = ctx.fx;
    const cue = (i, at, fn) => { if (e.cue === i && t >= at) { e.cue++; fn(); } };

    // --- postura: emerge, se alza, golpea, se hunde ---
    const rise = smooth((t - 1.2) / 1.1), sink = smooth((t - 4.95) / 1.2);
    const lift = smooth((t - 2.35) / 0.4) * (1 - smooth((t - 2.8) / 0.15)); // alza el cuerpo antes del golpe
    const slam = smooth((t - 2.8) / 0.15) * (1 - smooth((t - 3.5) / 0.6));
    e.body.visible = t > 1.15 && t < 6.15;
    e.body.position.y = (-H - 0.5) + (H + 0.4) * rise - (H + 0.4) * sink + lift * 1.1;
    e.pivot.rotation.x = -0.45 * (1 - rise) - 0.3 * lift + 0.3 * slam + Math.sin(t * 2.6) * 0.012;
    const shake = (t > 1.2 && t < 2.3 ? 0.06 : 0) + sink * 0.08;
    e.pivot.position.set(rnd(-shake, shake), 0, rnd(-shake, shake) + slam * 0.5);
    e.pivot.rotation.z = Math.sin(t * 1.9) * 0.03 * (1 - sink) + sink * 0.12 * Math.sin(t * 11);

    // huesos: sale encogido y trepando, levanta las patas delanteras, las descarga y ruge antes de hundirse
    const alza = smooth((t - 2.35) / 0.4) * (1 - smooth((t - 2.82) / 0.12)), ruge = Math.sin(clamp((t - 3.7) / 1.1) * Math.PI);
    poseGolem(e.bones, { t, jaw: -0.15 + 0.4 * alza + 0.3 * slam + 0.45 * ruge, head: 0.35 * (1 - rise) - 0.3 * alza + 0.2 * slam - 0.3 * ruge + 0.35 * sink,
      headY: Math.sin(t * 1.8) * 0.16 * (1 - sink), spine: -0.1 * alza + 0.08 * slam, front: -0.75 * alza + 0.12 * slam - 0.3 * (1 - rise),
      rear: 0.25 * (1 - rise), curl: 0.14 * slam + 0.12 * sink, walk: (t > 1.2 && t < 2.3 ? 0.4 : 0) + sink * 0.4 });

    cue(0, 1.2, () => { this.sfx('crack'); ctx.chase.shake(0.22); this.polvo(e, 22, 3, 2.5); });
    cue(1, 2.25, () => { this.sfx('roar'); ctx.chase.shake(0.15); });
    cue(2, WAVE_T, () => { this.sfx('boom'); this.sfx('shatter'); ctx.chase.shake(0.42); this.polvo(e, 34, 3.6, 2);
      for (const r of e.stones) { const k = 1 - r.d / 18; r.fly = true; r.vy = rnd(4, 8) * k + 2; r.vx = (r.x - e.x) / r.d * rnd(1, 3); r.vz = (r.z - e.z) / r.d * rnd(1, 3); } });
    cue(3, 4.55, () => { this.sfx('rumble'); ctx.chase.shake(0.3); this.polvo(e, 14, 6, 1.5); });
    cue(4, 5.0, () => { this.sfx('crack'); this.polvo(e, 26, 3, 3); });
    if (t < 1.2 && Math.random() < 16 * dt) { const a = rnd(0, TAU), d = rnd(0, 4); fx.dustPuff(e.x + Math.cos(a) * d, e.y + 0.3, e.z + Math.sin(a) * d, 1.2); fx.rock(e.x + Math.cos(a) * d, e.y + 0.1, e.z + Math.sin(a) * d); }
    if ((rise > 0.05 && rise < 0.95) || (sink > 0.05 && sink < 0.95)) if (Math.random() < 30 * dt) this.polvo(e, 2, 3, 2);

    // --- grietas, piedras ---
    const open = clamp(t / 1.3) * 0.6 + smooth((t - WAVE_T) / 0.3) * 0.4, out = 1 - smooth((t - 5.2) / 0.9);
    for (const c of e.cracks) c.geometry.setDrawRange(0, Math.floor((c.userData.n / 6) * open) * 6);
    e.crackM.opacity = out * (0.75 + 0.25 * Math.sin(t * 9)); e.darkM.opacity = 0.85 * out;
    for (const r of e.stones) {
      if (t < WAVE_T) { r.y = r.floor + (Math.sin(t * 34 + r.d) > 0.7 ? 0.07 : 0); continue; }
      if (!r.fly) continue;
      r.vy -= 18 * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt; r.rx += dt * 7; r.ry += dt * 5;
      if (r.y <= r.floor) { r.y = r.floor; if (r.vy < -3) { r.vy *= -0.3; r.vx *= 0.5; r.vz *= 0.5; fx.dustPuff(r.x, r.y + 0.2, r.z, 0.8); } else { r.fly = false; } }
    }
    if (t > 5.2) for (const r of e.stones) r.y = r.floor - smooth((t - 5.2) / 0.9) * r.r * 2;

    // --- onda expansiva ---
    const k = clamp((t - WAVE_T) / WAVE_D);
    const prev = e.wave;
    e.wave = t < WAVE_T ? 0 : k * WAVE_R + (k >= 1 ? 2 : 0);
    const on = t >= WAVE_T && k < 1;
    e.rings.forEach((r, i) => { r.visible = on; r.scale.setScalar(Math.max(0.1, e.wave * (i ? 0.82 : 1))); });
    e.ringM.opacity = (1 - k) * 0.85;
    if (on) for (let i = 0; i < 3; i++) if (Math.random() < 24 * dt) { const a = rnd(0, TAU); fx.dustPuff(e.x + Math.cos(a) * e.wave, e.y + 0.3, e.z + Math.sin(a) * e.wave, 1.1); }
    this.colocar(e);
    this.light.intensity = out * (6 + 30 * slam);

    // --- daño: cuando el frente de la onda cruza al héroe; saltando o fuera de alcance no golpea ---
    if (!e.hit && on) {
      const P = this.P, d = Math.hypot(P.x - e.x, P.z - e.z);
      if (d > prev - 0.6 && d <= e.wave + 0.6 && Math.abs(P.y - this.floor(P.x, P.z, P.y - 1)) < 0.7 && Math.abs(P.y - e.y) < 2.5) {
        const res = this.golpePct(e.x, e.z, DMG, '⛰️ ¡Onda sísmica!', 'Salta justo cuando el gólem golpee');
        if (res) { e.hit = true; if (res === 'hit') this.push(P.x - e.x, P.z - e.z, 7); }
      }
    }
    return t > 6.3;
  }

  kill(e) {
    this.group.remove(e.root, e.rocks, e.spikes, ...e.rings);
    for (const c of e.cracks) { this.group.remove(c); c.geometry.dispose(); }
    e.rocks.dispose(); e.spikes.dispose();
    for (const m of [e.crackM, e.darkM, e.rockM, e.ringM]) m.dispose();
    this.light.intensity = 0;
  }
};
