// VARIANTES DE DOBLE CLIC de las habilidades especiales. No sustituyen nada: el clic simple sigue lanzando la
// habilidad original y estas clases la EXTIENDEN. Se registran desde hero.js (especiales(SKILLS, ...)).
import * as THREE from 'three';
import { mkSplashFront } from '../eventos.js';
import { GEOS, COLORS } from '../characters/kyratails.js';
import { V, ease, clamp, lerp } from './base.js';
import { Audio3D as audio } from '../audio.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// resistencia según la categoría del enemigo (soldado · jefe de soldados · jefe de zona)
export const rango = (t) => (t.heavy ? 'jefe' : t.kind === 'bruto' ? 'capitan' : 'soldado');

/* ---------- CAPTURA: deja a un enemigo retenido (y elevado) sin romper su IA; al soltarlo todo vuelve a su sitio ---------- */
export function retener(combat, t, secs, { lift = 0.9, giro = 0, onUpdate, onRelease } = {}) {
  if (!t || t.prop || t.dead || t.held) return false;
  t.held = true;
  let age = 0, done = false;
  combat.linger({
    life: secs,
    update(dt) {
      if (t.dead) { this.life = 0; return; }
      age += dt;
      const up = ease(clamp(age / 0.45, 0, 1)), down = ease(clamp((secs - age) / 0.25, 0, 1));
      t.liftY = lift * up * down + Math.sin(age * 4) * 0.06 * up;
      t.liftSpin = (t.liftSpin || 0) + giro * dt;
      t.st.root = Math.max(t.st.root, 0.15);
      // jefe de zona: se queda TAMBALEÁNDOSE (la misma reacción que ya tiene a un golpe fuerte); no pierde ninguna mecánica
      if (t.heavy && t.state === 'stagger') t.stateT = Math.min(t.stateT, 0.1);
      if (onUpdate) onUpdate(dt, age, secs);
    },
    end() {
      if (done) return;
      done = true;
      t.held = false; t.liftY = 0; t.liftSpin = 0;
      if (onRelease) onRelease();
    },
  });
  // interrumpe lo que estaba haciendo
  if (t.heavy) { if (['idle', 'recover', 'tg_charge', 'tg_slam', 'guard', 'charge'].includes(t.state) && !(t.introHold > 0)) { t.state = 'stagger'; t.stateT = 0; if (t.ringMesh) t.ringMesh.visible = false; if (t.arrowMesh) t.arrowMesh.visible = false; } }
  else if (t.setState) t.setState('move');
  return true;
}

/* ---------- BURBUJA de agua: borde brillante, cáusticas que se mueven y grietas luminosas al romperse ---------- */
const BUBBLE_GEO = new THREE.SphereGeometry(1, 28, 20);
function burbuja() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCrack: { value: 0 } },
    vertexShader: `uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec3 p = position * (1.0 + 0.035*sin(uT*5.0 + position.y*6.0) + 0.025*sin(uT*7.0 + position.x*8.0));
        vec4 mv = modelViewMatrix * vec4(p,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uCrack; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float c = pow(abs(sin(vP.x*7.0 + uT*2.0 + sin(vP.y*5.0)) * sin(vP.z*6.0 - uT*1.7 + sin(vP.x*4.0))), 6.0);
        vec3 col = mix(vec3(0.15,0.55,0.95), vec3(0.85,0.97,1.0), f + c*0.6);
        float spec = pow(max(dot(normalize(vN), normalize(vec3(-0.4,0.7,0.6))),0.0), 40.0);
        float g = abs(sin(vP.x*9.0 + sin(vP.y*13.0)*1.4) + sin(vP.z*11.0 + sin(vP.x*7.0)*1.6));
        float crack = uCrack * (1.0 - smoothstep(0.0, 0.16, g));
        gl_FragColor = vec4(col + spec + crack*vec3(1.2,1.4,1.6), clamp(0.05 + f*0.65 + c*0.18 + spec + crack, 0.0, 1.0) * uA); }`,
  });
  const m = new THREE.Mesh(BUBBLE_GEO, mat);
  m.renderOrder = 7;
  return m;
}

/* ---------- salpicadura con el MODELO ORIGINAL (AGUA_SALPICADURA): brota, se abre y se hunde; null si no está cargado ---------- */
export function salpicadura(skill, x, y, z, { h = 2.2, w = 1.8, dur = 0.9, delay = 0 } = {}) {
  const g = mkSplashFront(w, h, 1);
  if (!g) return null;
  const water = skill.g.world.waterY;
  g.position.set(x, Math.max(y, water ?? y), z); // nace en la superficie del agua si la hay
  g.rotation.y = rnd(0, TAU);
  g.visible = false;
  skill.vfx.add(g, dur + delay, (it) => {
    const u = (it.t - delay) / dur;
    g.visible = u > 0 && u < 1;
    if (!g.visible) return;
    const rise = u < 0.35 ? ease(u / 0.35) : 1 - ease((u - 0.35) / 0.65);
    g.scale.set(0.45 + 0.85 * ease(u), 0.05 + rise, 0.45 + 0.85 * ease(u));
    g.rotation.y += 0.02;
  });
  return g;
}

/* ---------- NILO: BLINK + ONDA HIDRÁULICA ---------- */
function blinkOnda(BlinkSkill) {
  return class BlinkOndaSkill extends BlinkSkill {
    build() {
      const d = this.def, pose = this.pose;
      const stages = super.build();
      stages.pop(); // la recuperación va después de la onda
      return [...stages,
        { name: 'cargar', dur: d.chargeT, enter: () => { pose.hidden = false; pose.sc = 1; audio.whoosh(); }, tick: (dt, k) => {
          // recoge el agua a su alrededor: se agacha y las gotas convergen en espiral
          pose.sy = 1 - 0.14 * ease(k); pose.rx = 0.18 * ease(k);
          const c = this.p.pos;
          for (let i = 0; i < 4; i++) { const a = this.t * 12 + i * TAU / 4, r = 2.2 * (1 - k) + 0.4; this.g.fx.spray(c.x + Math.cos(a) * r, c.y + 0.2 + k * 1.1, c.z + Math.sin(a) * r, -Math.cos(a) * r * 2, 0.6, -Math.sin(a) * r * 2, 0.9); }
        } },
        { name: 'onda', dur: d.waveT, enter: this.enterOnda, tick: this.tickOnda },
        { name: 'recuperacion', dur: d.recover, tick: (dt, k) => { pose.sy = lerp(1.08, 1, k); pose.rx = 0; } },
      ];
    }
    enterOnda() {
      const d = this.def, c = this.p.pos.clone();
      this.origin = c; this.done = new Set();
      this.shake(0.28);
      audio.splash(); audio.noiseBurst(0.5, 500, 0.6, 'lowpass');
      // muro de agua circular con espuma en la cresta
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uT; uniform float uA; varying vec2 vU;
          void main(){ float wob = sin(vU.x*75.0 + uT*9.0)*0.07 + sin(vU.x*31.0 - uT*6.0)*0.09;
            float top = 0.82 + wob; if (vU.y > top) discard;
            float foam = smoothstep(top-0.22, top, vU.y);
            vec3 col = mix(vec3(0.1,0.45,0.85), vec3(0.95,0.99,1.0), foam);
            gl_FragColor = vec4(col, (0.16 + 0.6*foam) * uA); }`,
      });
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.12, 1, 64, 1, true), mat);
      wall.position.set(c.x, c.y + 0.7, c.z); wall.renderOrder = 6;
      this.vfx.add(wall, d.waveT + 0.25, (it) => {
        const u = clamp(it.t / d.waveT, 0, 1), r = 0.6 + (d.waveR - 0.6) * (1 - (1 - u) * (1 - u));
        wall.scale.set(r, 1.2 * (1 - 0.6 * u), r); wall.position.y = c.y + wall.scale.y * 0.5;
        mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - ease(clamp((it.t - d.waveT * 0.6) / (d.waveT * 0.4 + 0.25), 0, 1));
      });
      for (let i = 0; i < 2; i++) this.vfx.ring(c.x, null, c.z, { r0: 0.4, r1: d.waveR * (1 - i * 0.25), dur: d.waveT + i * 0.2, color: i ? 0x49b8ff : 0xe8fbff });
      // corona de salpicaduras (modelo original) que brota al paso de la onda
      for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 7; i++) {
        const a = (i + ring * 0.5) / 7 * TAU, r = d.waveR * (ring ? 0.85 : 0.45), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        salpicadura(this, x, this.p.floorY(x, z, c.y + 1.5), z, { h: ring ? 1.5 : 2.2, w: 2, delay: d.waveT * (ring ? 0.55 : 0.2), dur: 0.75 });
      }
    }
    tickOnda(dt, k) {
      const d = this.def, c = this.origin, r = 0.6 + (d.waveR - 0.6) * (1 - (1 - k) * (1 - k));
      this.pose.sy = lerp(0.86, 1.1, ease(Math.min(1, k * 2.5))); this.pose.rx = 0;
      for (let i = 0; i < 6; i++) { const a = rnd(0, TAU); this.g.fx.spray(c.x + Math.cos(a) * r, c.y + rnd(0.2, 1.4), c.z + Math.sin(a) * r, Math.cos(a) * 3, rnd(1, 4), Math.sin(a) * 3, 1); }
      for (const t of this.combat.inCircle(c.x, c.z, r)) {
        if (this.done.has(t)) continue; // una sola vez por enemigo
        this.done.add(t);
        this.atrapar(t, c);
      }
    }
    atrapar(t, c) {
      const d = this.def, kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
      this.hit(t, d.damage[kind]);
      if (t.prop || t.dead) return;
      this.combat.push(t, dx, dz, 4);
      const secs = d.hold[kind], alto = t.heavy ? t.S.height : t.barH || 1.6, R = alto * (t.heavy ? 0.6 : 0.56);
      const b = burbuja(), fx = this.g.fx, vfx = this.vfx;
      b.scale.setScalar(0.01);
      this.g.scene.add(b);
      const rings = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 6, 40), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xffffff : 0x6ad0ff, transparent: true, opacity: 0.8, depthWrite: false })); m.rotation.x = Math.PI / 2; this.g.scene.add(m); return m; });
      const limpiar = () => { this.g.scene.remove(b); b.material.dispose(); for (const m of rings) { this.g.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } };
      let destello = false;
      const ok = retener(this.combat, t, secs, {
        lift: t.heavy ? 0.45 : 1.0, giro: t.heavy ? 0 : 0.7,
        onUpdate: (dt, age, total) => {
          const grow = ease(clamp((age - 0.15) / 0.45, 0, 1)), crack = ease(clamp((age - (total - 0.7)) / 0.6, 0, 1));
          const gy = t.pos.y + (t.liftY || 0), cy = gy + alto * 0.5;
          const vib = crack * 0.07;
          b.position.set(t.pos.x + rnd(-vib, vib), t.pos.y + lerp(0.1, (t.liftY || 0) + alto * 0.5, grow), t.pos.z + rnd(-vib, vib));
          b.scale.setScalar(R * (0.15 + 0.85 * grow));
          b.material.uniforms.uT.value = age; b.material.uniforms.uCrack.value = crack;
          rings.forEach((m, i) => { const u = (age * 0.9 + i / 3) % 1; m.position.set(t.pos.x, t.pos.y + 0.1 + u * alto * 1.1, t.pos.z); m.scale.setScalar(R * (1.15 - 0.6 * u)); m.material.opacity = 0.8 * (1 - u) * (1 - ease(clamp((age - 0.9) / 0.4, 0, 1))); });
          if (!destello && grow >= 1) { destello = true; vfx.orb(V(t.pos.x, cy, t.pos.z), { r: R * 0.9, color: 0xeafaff, life: 0.18 }); audio.sfx('chime'); }
          if (Math.random() < 0.25) fx.spray(t.pos.x + rnd(-R, R) * 0.7, t.pos.y + 0.15, t.pos.z + rnd(-R, R) * 0.7, 0, rnd(0.5, 2), 0, 0.6);
        },
        onRelease: () => {
          fx.splash(t.pos.x, t.pos.y + alto * 0.5, t.pos.z, 24, 1.3);
          vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: R * 2.6, dur: 0.45, color: 0xbfeaff });
          salpicadura(this, t.pos.x, t.pos.y, t.pos.z, { h: alto * 1.1, w: R * 1.8, dur: 0.7 });
          audio.splash();
          if (!t.dead) this.combat.slow(t, 0.5, 1.2); // recupera el control poco a poco
          limpiar();
        },
      });
      if (!ok) limpiar();
    }
  };
}

/* ---------- KYRA: CONGELACIÓN + FUSIÓN DE LAS CUATRO COLAS ---------- */
const ESTACIONES = [['pink', 'spring', 0xff8ad0], ['red', 'summer', 0xff5a2a], ['orange', 'autumn', 0xffa030], ['blue', 'winter', 0x6ad0ff]];
function fusionColas(AuroraSkill) {
  return class FusionColasSkill extends AuroraSkill {
    build() {
      const d = this.def;
      return [
        { name: 'despertar', dur: d.wakeT, enter: this.enterWake, tick: this.tickWake },
        { name: 'convergencia', dur: d.convT, tick: this.tickConv },
        { name: 'explosion', dur: d.blastT, enter: this.enterBlast, tick: this.tickBlast },
        ...super.build(),
      ];
    }
    tips() {
      const kt = this.p.model.kyraTails, p = this.p;
      return ESTACIONES.map(([color], i) => {
        const T = kt && kt.tails.find((t) => t.color === color);
        return T ? T.tip : V(p.pos.x + Math.cos(i * TAU / 4), p.pos.y + p.H, p.pos.z + Math.sin(i * TAU / 4));
      });
    }
    enterWake() {
      this.lock(true);
      this.fur = { k: 0.2, col: 0xffffff, rain: true };
      this.fuse = this.p.model.tailFuse = { rise: {}, conv: 0, spin: 0 };
      this.woke = 0; this.orbe = null;
      this.sfx('shimmer');
    }
    estela(i, at, n = 1) {
      const fx = this.g.fx, col = COLORS[ESTACIONES[i][1]];
      for (let k = 0; k < n; k++) fx.sparkle(at.x + rnd(-0.25, 0.25), at.y + rnd(-0.2, 0.3), at.z + rnd(-0.25, 0.25), col[Math.floor(Math.random() * col.length)], 0.8);
      if (i === 1 && Math.random() < 0.4) fx.flame(at.x, at.y, at.z, 0.5, 0.15);
      if (i === 3 && Math.random() < 0.25) fx.iceShard(at.x, at.y, at.z, 0.5);
    }
    tickWake(dt, k) {
      const tips = this.tips();
      ESTACIONES.forEach(([color, , col], i) => {
        const u = ease(clamp(k * 4.6 - i, 0, 1)); // una cola tras otra
        this.fuse.rise[color] = u;
        if (u > 0.3) this.estela(i, tips[i], 1);
        if (u > 0.5 && this.woke === i) { this.woke++; this.vfx.orb(tips[i].clone(), { r: 0.28, color: col, life: 0.3 }); this.sfx('chime'); }
      });
      this.fur.k = 0.25 + 0.45 * k;
      this.pose.dy = 0.08 * k;
    }
    tickConv(dt, k) {
      const p = this.p, e = ease(k), tips = this.tips(), F = this.fuse;
      F.conv = e; F.spin += dt * (5 + 14 * e);
      this.fur.k = 0.7 + 0.3 * e;
      this.pose.dy = 0.08 + 0.22 * e; this.pose.sy = 1 - 0.08 * e;
      // punto de unión: detrás y por encima de ella; las cuatro energías viajan hasta él
      const core = V(p.pos.x - Math.sin(p.facing) * 0.55, p.pos.y + p.H * 1.25, p.pos.z - Math.cos(p.facing) * 0.55);
      this.core = core;
      ESTACIONES.forEach(([, , col], i) => {
        const a = F.spin + i * TAU / 4, u = (this.t * 2.4 + i * 0.25) % 1, at = tips[i].clone().lerp(core, u), r = 0.35 * Math.sin(u * Math.PI);
        at.x += Math.cos(a) * r; at.y += Math.sin(a) * r;
        this.estela(i, at, 2);
        if (Math.random() < dt * 14) this.vfx.bolt(tips[i], core, { color: col, life: 0.12, jag: 0.25 });
      });
      if (Math.random() < dt * 16) this.vfx.orb(core.clone(), { r: 0.12 + 0.4 * e, color: ESTACIONES[Math.floor(Math.random() * 4)][2], life: 0.18, opacity: 0.6 });
    }
    enterBlast() {
      const d = this.def, p = this.p, c = p.pos.clone(), R = d.blastR, vfx = this.vfx;
      const core = this.core || V(c.x, c.y + p.H, c.z);
      this.shake(0.55);
      this.sfx('boom');
      this.sfx('aurora');
      vfx.orb(core.clone(), { r: 1.3, color: 0xffffff, life: 0.35, opacity: 0.95, grow: 6 });
      // ONDA ÚNICA de cuatro colores entrelazados (cúpula que gira)
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
        fragmentShader: `uniform float uT; uniform float uA; varying vec3 vP; varying vec3 vN; varying vec3 vV;
          void main(){ float ang = atan(vP.z, vP.x) / 6.2831853; float h = fract(ang + vP.y * 0.55 - uT * 1.3) * 4.0;
            vec3 a = vec3(1.0,0.4,0.72), b = vec3(1.0,0.22,0.08), c = vec3(1.0,0.58,0.08), e = vec3(0.3,0.75,1.0);
            float f = fract(h); vec3 col = h < 1.0 ? mix(a,b,f) : h < 2.0 ? mix(b,c,f) : h < 3.0 ? mix(c,e,f) : mix(e,a,f);
            float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
            float braid = pow(0.5 + 0.5*sin(vP.y*22.0 + ang*37.7 - uT*12.0), 6.0);
            gl_FragColor = vec4(col, (rim*0.55 + braid*0.45) * uA); }`,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2), mat);
      dome.position.set(c.x, c.y, c.z); dome.renderOrder = 7;
      vfx.add(dome, 1.1, (it) => { const u = clamp(it.t / 1.1, 0, 1), r = 0.6 + (R - 0.6) * (1 - (1 - u) ** 3); dome.scale.set(r, r * 0.5, r); mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - ease(clamp((u - 0.45) / 0.55, 0, 1)); });
      ESTACIONES.forEach(([, , col], i) => {
        vfx.ring(c.x, null, c.z, { r0: 0.4, r1: R * (1 - i * 0.12), dur: 0.55 + i * 0.12, color: col, opacity: 0.85 });
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 6, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        hoop.position.set(c.x, c.y + p.H * 0.6, c.z);
        vfx.add(hoop, 1.2, (it) => { const u = it.t / 1.2; hoop.scale.setScalar(0.5 + (R * 0.6) * ease(Math.min(1, u))); hoop.rotation.set(Math.PI / 2 + 0.55 * Math.sin(i * 1.7 + it.t * 3), i * TAU / 4 + it.t * 4, 0); hoop.material.opacity = 0.9 * (1 - u); });
      });
      // REMOLINO natural: pétalos, llamas, hojas y copos mezclados, en espiral hacia fuera
      const n = navigator.maxTouchPoints > 0 ? 26 : 48, o = new THREE.Object3D(), tmpC = new THREE.Color();
      ESTACIONES.forEach(([, season], i) => {
        const inst = new THREE.InstancedMesh(GEOS[season](), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), n);
        const P = Array.from({ length: n }, (_, j) => ({ a: rnd(0, TAU), r: rnd(0.25, 1), y: rnd(0, 1), s: rnd(0.14, 0.3), w: rnd(3, 6), h: rnd(0.4, 3.2), j }));
        P.forEach((q, j) => inst.setColorAt(j, tmpC.setHex(COLORS[season][j % 4])));
        inst.frustumCulled = false;
        vfx.add(inst, 2.0, (it) => {
          const u = it.t / 2;
          for (const q of P) {
            const a = q.a + it.t * q.w * (1 - u * 0.5), r = 0.4 + R * q.r * ease(Math.min(1, it.t / 0.9));
            o.position.set(c.x + Math.cos(a) * r, c.y + 0.2 + q.y * q.h * ease(Math.min(1, it.t / 0.6)) + Math.sin(a * 2 + i) * 0.25, c.z + Math.sin(a) * r);
            o.rotation.set(a * 1.3, a, q.j + it.t * q.w); o.scale.setScalar(q.s * Math.max(0.001, 1 - ease(clamp((u - 0.6) / 0.4, 0, 1)))); o.updateMatrix();
            inst.setMatrixAt(q.j, o.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
        });
      });
      for (let i = 0; i < 10; i++) { const a = i * TAU / 10, x = c.x + Math.cos(a) * R * 0.55, z = c.z + Math.sin(a) * R * 0.55; this.g.fx.iceShard(x, p.floorY(x, z, c.y + 1.5) + 0.3, z, 1.4); this.g.fx.flame(x, c.y + 0.3, z, 1.1, 0.3); }
      // IMPACTO: una sola vez por enemigo, proporcional a su categoría
      for (const t of this.combat.inCircle(c.x, c.z, R)) {
        const kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
        this.hit(t, d.blast[kind]);
        if (t.prop || t.dead) continue;
        this.combat.push(t, dx, dz, kind === 'soldado' ? 9 : 5);
        this.vfx.orb(V(t.pos.x, t.pos.y + 1, t.pos.z), { r: 0.7, color: 0xfff0d0, life: 0.3 });
        if (kind !== 'jefe') retener(this.combat, t, kind === 'soldado' ? 0.9 : 0.55, { lift: kind === 'soldado' ? 0.8 : 0.35, giro: kind === 'soldado' ? 5 : 0 });
      }
    }
    tickBlast(dt, k) {
      const F = this.fuse;
      F.spin += dt * 8 * (1 - k); F.conv = 1 - ease(k);
      for (const [color] of ESTACIONES) F.rise[color] = 1 - ease(k);
      this.pose.dy = 0.3 * (1 - k); this.pose.sy = lerp(1.1, 1, k);
      this.fur.k = 1 - 0.6 * k;
      if (k >= 1) this.soltar();
    }
    tickCall(dt, k) { this.soltar(); this.fur.k = 0.4; return super.tickCall(dt, k); }
    tickZone(dt) { if (this.fur) this.fur.k = Math.max(0, this.fur.k - dt * 0.14); return super.tickZone(dt); }
    soltar() { if (this.fuse && this.p.model.tailFuse === this.fuse) this.p.model.tailFuse = null; }
    cleanup() { this.soltar(); if (super.cleanup) super.cleanup(); }
  };
}

export function especiales(S, base) {
  return { blinkonda: blinkOnda(base.BlinkSkill), fusion: fusionColas(base.AuroraSkill) };
}
