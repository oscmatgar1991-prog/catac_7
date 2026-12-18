import * as THREE from 'three';
import { propModelRig } from './props.js';
import { golemBones, poseGolem } from './golemrig.js';

/* ======================================================================
   VOLCÁN · FURIA DEL DEVORADOR DE MAGMA (GOLEM_MAGMA.glb)
   Una bestia que vive en el río de lava de Cenizara. Dura 6 s: el río despierta (0-1), emerge (1-2), carga y
   escupe magma en línea recta (2-4) y se sumerge (4-6). La dirección del aliento se fija al empezar (no persigue):
   se esquiva saliendo de la franja. Un solo golpe, leve, que nunca mata.
   Esqueleto propio (tools/rig_golem.mjs): abre y cierra la mandíbula, mueve la cabeza y las patas.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };

const H = 6.6;          // alto del gólem (m)
const YAW = 0;          // giro para que el frente del modelo mire a +Z
const MOUTH_Y = 0.3, MOUTH_Z = 0.56; // boca respecto a su alto (base en 0)
const UP = -0.02;       // cuánto queda hundido al asomar (parte del cuerpo bajo la lava)
const HALF = 1.7;       // media anchura de la franja de peligro
const DMG = 0.3;        // 30 % de la vida máxima, una sola vez

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const NOISE = `float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }`;
const mat = (fs, extra = {}) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: VS,
  uniforms: { uT: { value: 0 }, uOp: { value: 0 } },
  fragmentShader: 'uniform float uT; uniform float uOp; varying vec2 vUv;' + NOISE + 'void main(){' + fs + '}', ...extra,
});

// gólem: copia con material propio; los ojos y las grietas (lo claro de su textura) brillan sin cambiar sus colores
function makeGolem() {
  const m = propModelRig('ev_golem');
  if (!m) return null;
  const mats = [];
  m.traverse((o) => {
    if (!o.isMesh) return;
    o.userData.shared = true; o.geometry.userData.shared = true;
    const c = o.material.clone(); c.userData.shared = true; // se libera a mano en kill()
    if (c.map) {
      c.emissive = new THREE.Color(0xffffff); c.emissiveMap = c.map; c.emissiveIntensity = 0.2;
      c.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep(0.18, 0.55, max(emissiveColor.r, emissiveColor.g));');
      };
      c.customProgramCacheKey = () => 'golemMagma';
    }
    o.material = c; o.frustumCulled = false; mats.push(c);
  });
  return { m, mats, B: golemBones(m) };
}

export const devorador = (Base) => class DevoradorMagma extends Base {
  constructor(ctx) {
    super(ctx, { first: [16, 24], gap: [38, 55] });
    this.light = new THREE.PointLight(0xff6a1a, 0, 30, 1.4); this.group.add(this.light);
    const flat = (g) => g.rotateX(-Math.PI / 2);
    this.ringGeo = flat(new THREE.RingGeometry(0.8, 1, 40)); this.discGeo = flat(new THREE.CircleGeometry(1, 28));
    this.bubGeo = new THREE.SphereGeometry(1, 10, 8);
    // chorro: cono abierto de +z = 0 (boca) a z = 1 (impacto)
    this.jetGeo = new THREE.CylinderGeometry(1, 0.22, 1, 20, 14, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
    for (const g of [this.ringGeo, this.discGeo, this.bubGeo, this.jetGeo]) g.userData.shared = true;
  }

  get lava() { const s = this.ctx.game.world && this.ctx.game.world.sc; return s && s.cenizara && s.cenizara.lava; }
  riverZ(x) {
    const P = this.lava.riverPts;
    for (let i = 0; i < P.length - 1; i++) if (x <= P[i + 1][0]) return P[i][1] + (P[i + 1][1] - P[i][1]) * clamp((x - P[i][0]) / (P[i + 1][0] - P[i][0]));
    return P[P.length - 1][1];
  }
  // tramo de río despejado (sin puentes, escaleras ni balsas que el gólem atravesaría)
  libre(x, z) {
    const L = this.lava, W = this.ctx.game.world, y = L.riverY;
    const s = W.solidsNear(x - 4.8, x + 4.8, z - 4, z + 4, []) || [];
    if (s.some((o) => o.y1 > y + 0.15 && o.y0 < y + H && o.x1 > x - 4.8 && o.x0 < x + 4.8 && o.z1 > z - 4 && o.z0 < z + 4)) return false;
    const plat = (W.sc.cenizara.platforms || []);
    return !plat.some((p) => Math.abs(p.z - z) < 9 && Math.abs(p.x - x) < p.w / 2 + (p.axis === 'x' ? p.amp : 0) + 4.4);
  }
  // ¿Se ve el gólem en (x, z) desde la cámara? Cabeza y pecho sin terreno ni construcciones por medio
  // (desde las terrazas altas el acantilado tapa el río: allí no asoma)
  visible(x, z) {
    const P = this.P, W = this.ctx.game.world, y = this.lava.riverY;
    const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz) || 1;
    const ojo = { x: P.x - (dx / l) * 8, y: P.y + 4.5, z: P.z - (dz / l) * 8 }; // cámara de juego mirando hacia él
    const near = [];
    return [0.4, 0.75].every((k) => {
      const tx = x, ty = y + H * k, tz = z, n = Math.ceil(Math.hypot(tx - ojo.x, ty - ojo.y, tz - ojo.z) / 0.6);
      for (let i = 1; i < n; i++) {
        const u = i / n, px = ojo.x + (tx - ojo.x) * u, py = ojo.y + (ty - ojo.y) * u, pz = ojo.z + (tz - ojo.z) * u;
        if (Math.hypot(px - x, pz - z) < 2.5) break; // ya es su propio hueco en la lava
        if (W.groundY(px, pz) > py) return false;
        W.solidsNear(px - 0.05, px + 0.05, pz - 0.05, pz + 0.05, near);
        if (near.some((o) => o.y0 < py && o.y1 > py)) return false;
      }
      return true;
    });
  }
  // sitio para asomar cerca del héroe, sin elegir nunca uno imposible
  sitio() {
    const P = this.P, L = this.lava;
    if (!L || Math.abs(P.z - this.riverZ(P.x)) > 24 || this.inSafe(P.x, P.z, 2)) return null;
    // solo delante de la cámara (±60°), para que el jugador lo vea asomar
    const mira = this.ctx.game.camera.getWorldDirection(new THREE.Vector3()), ml = Math.hypot(mira.x, mira.z) || 1;
    const delante = (x, z) => ((x - P.x) * mira.x + (z - P.z) * mira.z) / (ml * (Math.hypot(x - P.x, z - P.z) || 1)) > 0.5;
    const off = [-7, 7, -11, 11, -4, 4, -15, 15, -19, 19, 0].sort(() => Math.random() - 0.5);
    for (const d of off) {
      const x = P.x + d, z = this.riverZ(x), dist = Math.hypot(P.x - x, P.z - z);
      if (Math.abs(x) > 125 || dist < 8 || dist > 24 || this.inSafe(x, z, 8) || !this.libre(x, z) || !delante(x, z) || !this.visible(x, z)) continue;
      return { x, z, dist };
    }
    return null;
  }

  update(dt) {
    super.update(dt);
    if (this.failed) { this.failed = false; this.next = 4; } // lejos del río: se vuelve a mirar en unos segundos
  }

  launch() {
    const s = this.sitio();
    if (!s) { this.failed = true; return null; }
    const golem = makeGolem();
    if (!golem) { this.failed = true; return null; }
    const P = this.P, y = this.lava.riverY;
    const dir = new THREE.Vector2(P.x - s.x, P.z - s.z).normalize();
    const yaw = Math.atan2(dir.x, dir.y);
    const root = new THREE.Group(); root.position.set(s.x, y, s.z); root.rotation.y = yaw; this.group.add(root);
    const body = new THREE.Group(), pivot = new THREE.Group();
    golem.m.scale.multiplyScalar(H); golem.m.rotation.y = YAW;
    pivot.add(golem.m); body.add(pivot); body.position.y = -H - 0.6; root.add(body);

    // franja del aliento: se fija ahora y no cambia
    const d0 = H * MOUTH_Z + 1.2, reach = clamp(s.dist + 6, d0 + 6, 27), pts = [];
    for (let d = d0; d <= reach; d += 1.5) {
      const x = s.x + dir.x * d, z = s.z + dir.y * d, gy = Math.max(this.ground(x, z), y);
      if (this.inSafe(x, z, 1.5) || this.nearVictim(x, z, 2.5) || gy > Math.max(P.y, y) + 2.2) break;
      pts.push({ d, x, y: gy, z });
    }

    const jetM = mat(`float v = n(vec2(vUv.x * 18.0, vUv.y * 7.0 - uT * 11.0)), w = n(vec2(vUv.x * 40.0 + 3.0, vUv.y * 16.0 - uT * 17.0));
      float f = v * 0.65 + w * 0.35;
      vec3 c = mix(vec3(0.75, 0.08, 0.0), vec3(1.0, 0.5, 0.03), smoothstep(0.3, 0.6, f)); c = mix(c, vec3(1.0, 0.92, 0.45), smoothstep(0.62, 0.85, f) + (1.0 - vUv.y) * 0.45);
      gl_FragColor = vec4(c * 1.35, clamp((0.45 + f) * uOp * smoothstep(1.0, 0.8, vUv.y), 0.0, 1.0));`);
    const jets = [new THREE.Mesh(this.jetGeo, jetM), new THREE.Mesh(this.jetGeo, jetM)];
    for (const j of jets) { j.visible = false; j.frustumCulled = false; j.renderOrder = 6; this.group.add(j); }
    // suelo: aviso de la franja (antes del chorro) y brasas ardiendo (después)
    const burnM = mat(`vec2 p = vUv * 2.0 - 1.0; float r = length(p) + (n(vUv * 6.0 + uT * 0.8) - 0.5) * 0.5;
      float f = n(vUv * 9.0 - uT * 1.6); vec3 c = mix(vec3(0.16, 0.04, 0.02), vec3(1.0, 0.45, 0.04), smoothstep(0.45, 0.75, f));
      gl_FragColor = vec4(c * 1.3, smoothstep(1.0, 0.55, r) * uOp);`);
    const warnM = mat(`float borde = smoothstep(0.62, 0.95, abs(vUv.x * 2.0 - 1.0)); float flecha = step(0.55, fract(vUv.y * 9.0 + abs(vUv.x - 0.5) * 2.0 - uT * 2.5));
      gl_FragColor = vec4(1.0, 0.25 + 0.3 * flecha, 0.02, (0.18 + borde * 0.6 + flecha * 0.22) * uOp);`);
    const warn = this.tira(pts, warnM);
    const burns = pts.map((p) => { const m = new THREE.Mesh(this.discGeo, burnM); m.position.set(p.x + rnd(-0.3, 0.3), p.y + 0.12, p.z + rnd(-0.3, 0.3)); m.scale.setScalar(0.01); m.renderOrder = 3; m.visible = false; this.group.add(m); return m; });
    // ondas y burbujas sobre el río
    const ringM = new THREE.MeshBasicMaterial({ color: 0xffb03a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const rings = Array.from({ length: 5 }, (_, i) => { const m = new THREE.Mesh(this.ringGeo, ringM.clone()); m.position.set(s.x, y + 0.08 + i * 0.01, s.z); m.visible = false; this.group.add(m); return m; });
    ringM.dispose();
    const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a14).multiplyScalar(1.7), toneMapped: false });
    const bubs = Array.from({ length: 14 }, () => { const m = new THREE.Mesh(this.bubGeo, glowM); m.visible = false; this.group.add(m); return { m, t: rnd(-0.5, 0), x: 0, z: 0, r: 0 }; });
    const orbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc040).multiplyScalar(2), transparent: true, opacity: 0.92, toneMapped: false });
    const orb = new THREE.Mesh(this.bubGeo, orbM); orb.visible = false; this.group.add(orb);

    this.say('devorador', '🌋 ¡FURIA DEL DEVORADOR DE MAGMA!', 'Sal de la franja antes de que escupa', true);
    this.sfx('rumble');
    this.ctx.chase.shake(0.12);
    this.light.position.set(s.x, y + 2, s.z);
    return { t: 0, x: s.x, y, z: s.z, dir, yaw, golem, root, body, pivot, pts, jets, jetM, warn, warnM, burns, burnM, rings, bubs, glowM, orb, orbM, hit: false, cue: 0, front: 0 };
  }

  // cinta pegada al suelo que marca la franja de peligro
  tira(pts, material) {
    if (pts.length < 2) return null;
    const pos = [], uv = [], idx = [], nx = -(pts[pts.length - 1].z - pts[0].z), nz = pts[pts.length - 1].x - pts[0].x, l = Math.hypot(nx, nz) || 1;
    pts.forEach((p, i) => {
      for (const s of [-1, 1]) pos.push(p.x + (nx / l) * HALF * s, p.y + 0.14, p.z + (nz / l) * HALF * s);
      const v = i / (pts.length - 1); uv.push(0, v, 1, v);
      if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, material); m.renderOrder = 4; m.frustumCulled = false; this.group.add(m);
    return m;
  }

  // efectos de la tabla SFX de audio.js (los que sí suenan)
  sfx(name) { const a = this.ctx.audio; if (a && a.sfx) a.sfx(name); }

  salpica(e, n, r, up) {
    const fx = this.ctx.fx;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), d = rnd(0.4, 1) * r, x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d;
      fx.spark.emit(x, e.y + 0.2, z, Math.cos(a) * rnd(1, 4), rnd(0.5, 1) * up, Math.sin(a) * rnd(1, 4), rnd(0.5, 1.1), rnd(0.18, 0.42), 0.04, i % 3 ? 0xff8a1a : 0xffd860, 0xa81800, 1, 9, 0, 1);
      if (i % 5 === 0) fx.smokePuff(x, e.y + 0.8, z, 1.8, 0x2e2220);
      if (i % 4 === 0) fx.flame(x, e.y + 0.2, z, 1.4, 0.3);
    }
  }

  tick(e, dt) {
    e.t += dt;
    const t = e.t, ctx = this.ctx, fx = ctx.fx;
    const cue = (i, at, fn) => { if (e.cue === i && t >= at) { e.cue++; fn(); } };

    // --- postura ---
    const rise = smooth((t - 0.95) / 0.95), sink = smooth((t - 4.35) / 1.2);
    const over = Math.sin(clamp((t - 1.5) / 0.55) * Math.PI) * 0.35;       // rebote al asomar
    e.body.position.y = (-H - 0.6) + (H + 0.6 + H * UP) * rise + over - (H + 0.6 + H * UP) * sink;
    const roar = Math.sin(clamp((t - 1.7) / 0.6) * Math.PI);                // alza la cabeza y ruge
    const charge = smooth((t - 2.0) / 0.5) * (1 - smooth((t - 2.5) / 0.2)); // se echa atrás para cargar
    const spit = smooth((t - 2.5) / 0.2) * (1 - smooth((t - 3.9) / 0.3));   // se vuelca hacia delante al escupir
    e.pivot.rotation.x = -0.6 * (1 - rise) - 0.22 * roar - 0.2 * charge + 0.06 * spit + 0.25 * smooth((t - 4.0) / 0.5) + Math.sin(t * 3) * 0.015;
    const shake = (roar + spit * 0.7) * 0.05;
    e.pivot.position.set(rnd(-shake, shake), 0, rnd(-shake, shake) * 0.6 - 0.35 * charge + 0.3 * spit);
    e.pivot.rotation.z = Math.sin(t * 2.1) * 0.035 * (1 - sink) + 0.1 * Math.sin(t * 9) * sink;
    e.body.visible = t > 0.9 && t < 5.65;
    const hot = 0.25 + 0.9 * roar + 1.5 * smooth((t - 2) / 0.5) * (1 - smooth((t - 4) / 0.6));
    for (const m of e.golem.mats) m.emissiveIntensity = hot;

    // huesos: la mandíbula se cierra al salir, se abre al rugir, se cierra al cargar y se abre del todo al escupir
    const jaw = -0.22 * (1 - roar) * (1 - spit) + 0.34 * roar + 0.42 * spit - 0.12 * charge + (spit ? 0.04 * Math.sin(t * 26) * spit : 0);
    poseGolem(e.golem.B, { t, jaw, head: -0.28 * roar - 0.14 * charge + 0.1 * spit + 0.3 * sink, headY: Math.sin(t * 2.4) * 0.1 * (1 - spit) * (1 - sink),
      spine: -0.08 * roar + 0.05 * spit, front: -0.45 * (1 - rise) - 0.25 * charge + 0.3 * sink, rear: 0.3 * (1 - rise), curl: 0.1 * spit,
      walk: (1 - smooth((t - 1.7) / 0.3)) * rise * 0.35 });

    // boca en el mundo
    e.root.updateMatrixWorld(true);
    const mouth = e.pivot.localToWorld(new THREE.Vector3(0, H * MOUTH_Y, H * MOUTH_Z));

    // --- sonidos ---
    cue(0, 0.5, () => this.sfx('roar'));
    cue(1, 1.0, () => { this.sfx('eruption'); ctx.chase.shake(0.25); this.salpica(e, 46, 2.8, 9); });
    cue(2, 1.75, () => { this.sfx('roar'); ctx.chase.shake(0.3); });
    cue(3, 2.55, () => { this.sfx('eruption'); this.sfx('hiss'); ctx.chase.shake(0.22); });
    cue(4, 4.35, () => { this.sfx('rumble'); });
    cue(5, 5.45, () => { this.sfx('boom'); ctx.chase.shake(0.28); this.salpica(e, 70, 3.2, 11); });

    // --- río: ondas, burbujas y resplandor ---
    const stir = t < 2 ? 1 : t < 4.3 ? 0.35 : t < 5.6 ? 1 : clamp((6.2 - t) / 0.6);
    e.rings.forEach((r, i) => {
      const boom = t > 5.45, k = boom ? clamp((t - 5.45 - i * 0.09) / 0.55) : (t * 1.5 + i * 0.2) % 1;
      r.visible = stir > 0 && k > 0 && k < 1;
      r.scale.setScalar(0.6 + k * (boom ? 9 : 4.6));
      r.material.opacity = (1 - k) * 0.85 * (boom ? 1 : stir);
    });
    for (const b of e.bubs) {
      b.t += dt * 2.3;
      if (b.t >= 1 && t < 5.4) { b.t = 0; b.x = e.x + rnd(-3, 3); b.z = e.z + rnd(-3, 3); b.r = rnd(0.18, 0.55) * (t < 2 ? 1 : 0.6); }
      b.m.visible = b.t > 0 && b.t < 1 && b.r > 0;
      if (b.m.visible) { b.m.position.set(b.x, e.y - 0.05 + b.t * 0.35, b.z); b.m.scale.setScalar(b.r * Math.sin(b.t * Math.PI * 0.85)); }
    }
    if (Math.random() < 14 * dt * stir) fx.ember(e.x + rnd(-3, 3), e.y + 0.3, e.z + rnd(-3, 3), 1.6);
    if (Math.random() < 5 * dt * stir) fx.flame(e.x + rnd(-2.6, 2.6), e.y + 0.15, e.z + rnd(-2.6, 2.6), 1.1, 0.3);
    if (e.body.visible) for (let i = 0; i < 2; i++) if (Math.random() < 10 * dt) fx.ember(e.x + rnd(-2.2, 2.2), e.y + rnd(0.5, H * 0.6), e.z + rnd(-2.2, 2.2), 1); // magma que escurre
    if (rise > 0.05 && rise < 0.98) for (let i = 0; i < 3; i++) if (Math.random() < 20 * dt) this.salpica(e, 2, 2.6, 6);

    // --- carga ---
    const ball = smooth((t - 2.0) / 0.5) * (1 - smooth((t - 3.8) / 0.25));
    e.orb.visible = ball > 0.02;
    if (e.orb.visible) { e.orb.position.copy(mouth); e.orb.scale.setScalar((0.2 + 0.55 * ball) * (1 + 0.12 * Math.sin(t * 40))); }
    if (t > 2.0 && t < 2.55) for (let i = 0; i < 3; i++) {
      const a = rnd(0, TAU), r = rnd(1.6, 3), oy = rnd(-1.4, 1.4);
      fx.spark.emit(mouth.x + Math.cos(a) * r, mouth.y + oy, mouth.z + Math.sin(a) * r, -Math.cos(a) * r * 2.6, -oy * 2.6, -Math.sin(a) * r * 2.6, 0.36, 0.24, 0.05, 0xffc040, 0xff4a00, 1, 0, 0, 1);
    }

    // --- aviso en el suelo y aliento ---
    const n = e.pts.length;
    if (e.warn) { e.warnM.uniforms.uT.value = t; e.warnM.uniforms.uOp.value = smooth((t - 1.2) / 0.5) * (1 - smooth((t - 3.6) / 0.4)); e.warn.visible = e.warnM.uniforms.uOp.value > 0.01; }
    e.jetM.uniforms.uT.value = t; e.burnM.uniforms.uT.value = t;
    const breathing = t > 2.55 && t < 4.0 && n > 0;
    for (const j of e.jets) j.visible = breathing;
    if (breathing) {
      const k = clamp((t - 2.55) / 1.15); // el chorro avanza por la franja
      const i = Math.min(n - 1, Math.floor(k * n)), p = e.pts[i], end = new THREE.Vector3(p.x, p.y + 0.25, p.z);
      e.front = Math.max(e.front, i + 1);
      const len = mouth.distanceTo(end), pow = smooth((t - 2.55) / 0.15) * (1 - smooth((t - 3.75) / 0.25));
      e.jetM.uniforms.uOp.value = pow;
      e.jets.forEach((j, q) => {
        const w = (q ? 0.6 : 1.45) * (0.5 + 0.5 * pow) * (1 + 0.1 * Math.sin(t * 31 + q * 2));
        j.position.copy(mouth); j.lookAt(end); j.rotateZ(t * (q ? -9 : 5)); j.scale.set(w, w, len);
      });
      for (let q = 0; q < 6; q++) {
        const u = Math.random(), x = mouth.x + (end.x - mouth.x) * u, y = mouth.y + (end.y - mouth.y) * u, z = mouth.z + (end.z - mouth.z) * u;
        fx.spark.emit(x + rnd(-0.5, 0.5) * u * 2, y + rnd(-0.4, 0.4), z + rnd(-0.5, 0.5) * u * 2, e.dir.x * rnd(4, 11), rnd(-1, 2.5), e.dir.y * rnd(4, 11), rnd(0.25, 0.55), rnd(0.25, 0.6), 0.05, q % 2 ? 0xff9a20 : 0xffdc70, 0xb01c00, 0.95, 4, 0, 1);
      }
      for (let q = 0; q < 2; q++) fx.flame(end.x + rnd(-1.2, 1.2), end.y, end.z + rnd(-1.2, 1.2), 1.5, 0.4);
      if (Math.random() < 14 * dt) fx.smokePuff(end.x + rnd(-1, 1), end.y + 1, end.z + rnd(-1, 1), 2.2, 0x2a1e1a);
    }
    // zonas ardientes: aparecen tras el chorro y se apagan antes de que acabe el evento
    const out = 1 - smooth((t - 4.8) / 1.1);
    e.burnM.uniforms.uOp.value = 0.92 * out;
    e.burns.forEach((m, i) => {
      if (i >= e.front) return;
      m.visible = out > 0.01;
      m.scale.setScalar(Math.min(HALF * 1.05, m.scale.x + dt * 9));
      if (Math.random() < 2.2 * dt * out) fx.flame(m.position.x + rnd(-1, 1), m.position.y, m.position.z + rnd(-1, 1), 0.8, 0.3);
      if (Math.random() < 0.7 * dt) fx.smokePuff(m.position.x, m.position.y + 0.5, m.position.z, 1.2, 0x33261f); // aire caliente y humo
    });
    this.light.intensity = 10 * stir + 55 * e.jetM.uniforms.uOp.value * (breathing ? 1 : 0) + 18 * ball;
    this.light.position.copy(breathing || ball > 0.1 ? mouth : new THREE.Vector3(e.x, e.y + 2, e.z));

    // --- daño: una sola vez, mientras la franja arde; saltando por encima no alcanza ---
    if (!e.hit && e.front && t < 4.6) {
      const P = this.P;
      for (let i = 0; i < e.front; i++) {
        const p = e.pts[i], dx = P.x - p.x, dz = P.z - p.z;
        const along = dx * e.dir.x + dz * e.dir.y, side = Math.abs(dx * e.dir.y - dz * e.dir.x);
        if (Math.abs(along) > 1 || side > HALF || P.y - p.y > 1.6 || p.y - P.y > 1.6) continue;
        const res = this.golpePct(e.x, e.z, DMG, '🔥 ¡Aliento de magma!', 'Sal de la franja que marca el suelo');
        if (res) {
          e.hit = true;
          if (res === 'hit') {
            const s = dx * e.dir.y - dz * e.dir.x >= 0 ? 1 : -1; // retroceso corto, hacia fuera de la franja
            this.push(e.dir.y * s + e.dir.x * 0.4, -e.dir.x * s + e.dir.y * 0.4, 7);
          }
        }
        break;
      }
    }
    return t > 6.2;
  }

  kill(e) {
    this.group.remove(e.root);
    for (const m of e.golem.mats) m.dispose();
    for (const m of [...e.jets, ...e.burns, ...e.rings, e.orb, ...e.bubs.map((b) => b.m)]) this.group.remove(m);
    if (e.warn) { this.group.remove(e.warn); e.warn.geometry.dispose(); }
    for (const m of [e.jetM, e.warnM, e.burnM, e.glowM, e.orbM, ...e.rings.map((r) => r.material)]) m.dispose();
    this.light.intensity = 0;
  }
};
