// VARIANTES DE DOBLE CLIC de las habilidades especiales. No sustituyen nada: el clic simple sigue lanzando la
// habilidad original y estas clases la EXTIENDEN. Se registran desde hero.js (especiales(SKILLS, ...)).
import * as THREE from 'three';
import { OjoDesierto } from './ojodesierto.js';
import { mkSplashFront } from '../eventos.js';
import { GEOS, COLORS } from '../characters/kyratails.js';
import { V, ease, clamp, lerp } from './base.js';
import { Skill } from './base.js';
import { LeafStorm } from './magicfx.js';
import { GroundSwirl } from './swirl.js';
import { glowSprite } from '../blobfx.js';
import { BUTTON_TIMES } from './config.js';
import { Audio3D as audio } from '../audio.js';
import { ui } from '../ui.js';
import { PCT_ATRAPADO } from '../combat.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

// resistencia según la categoría del enemigo (soldado · jefe de soldados · jefe de zona)
export const rango = (t) => (t.heavy ? 'jefe' : t.kind === 'bruto' ? 'capitan' : 'soldado');

/* ---------- CAPTURA: deja a un enemigo retenido (y elevado) sin romper su IA; al soltarlo todo vuelve a su sitio ---------- */
export function retener(combat, t, secs, { lift = 0.9, giro = 0, onUpdate, onRelease } = {}) {
  if (!t || t.prop || t.dead || t.held) return false;
  t.held = true;
  let age = 0, done = false;
  const h = {
    life: secs,
    update(dt) {
      if (done) return; // ya soltado: no volver a levantarlo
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
  };
  combat.linger(h);
  // interrumpe lo que estaba haciendo
  if (t.heavy) { if (['idle', 'recover', 'tg_charge', 'tg_slam', 'guard', 'charge'].includes(t.state) && !(t.introHold > 0)) { t.state = 'stagger'; t.stateT = 0; if (t.ringMesh) t.ringMesh.visible = false; if (t.arrowMesh) t.arrowMesh.visible = false; } }
  else if (t.setState) t.setState('move');
  return h; // poner h.life = 0 lo suelta antes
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
      wall.userData.temp = true;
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
      const core = this.g.cores ? this.g.cores.bubbleCore(() => b.position, R) : null; // núcleo acuático dentro de la burbuja (solo dibujo)
      const ok = retener(this.combat, t, secs, {
        lift: t.heavy ? 0.45 : 1.0, giro: t.heavy ? 0 : 0.7,
        onUpdate: (dt, age, total) => {
          // DAÑO PROGRESIVO mientras dura la burbuja: soldado 100 %, jefe de soldados 50 %, jefe de zona 10 % de su vida máxima, repartido en todo el atrapamiento
          if (t.hpMax > 0) this.combat.drain(t, PCT_ATRAPADO[kind] * t.hpMax * 1.001 * dt / total);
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
          if (this.g.cores) this.g.cores.bubbleRelease(core, b.position.clone(), R);
          fx.splash(t.pos.x, t.pos.y + alto * 0.5, t.pos.z, 24, 1.3);
          vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.3, r1: R * 2.6, dur: 0.45, color: 0xbfeaff });
          salpicadura(this, t.pos.x, t.pos.y, t.pos.z, { h: alto * 1.1, w: R * 1.8, dur: 0.7 });
          audio.splash();
          if (!t.dead) this.combat.slow(t, 0.5, 1.2); // recupera el control poco a poco
          limpiar();
        },
      });
      if (!ok) { if (core) core.kill(0.1); limpiar(); }
    }
  };
}

/* ---------- KYRA: CONGELACIÓN + FUSIÓN DE LAS CUATRO COLAS ---------- */
const ESTACIONES = [['pink', 'spring', 0xff8ad0], ['red', 'summer', 0xff5a2a], ['orange', 'autumn', 0xffa030], ['blue', 'winter', 0x6ad0ff]];
// cinta de luz que deja la punta de una cola: el arco de su color en el aire
function cinta(scene, color, n = 26) {
  const pos = new Float32Array(n * 2 * 3), col = new Float32Array(n * 2 * 3), ix = [], c = new THREE.Color(color), pts = [];
  for (let i = 0; i < n; i++) {
    const a = 1 - i / (n - 1);
    for (let j = 0; j < 2; j++) col.set([c.r * a, c.g * a, c.b * a], (i * 2 + j) * 3);
    if (i < n - 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(ix);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh);
  return {
    add(p, ancho) {
      pts.unshift(p.clone()); if (pts.length > n) pts.pop();
      for (let i = 0; i < n; i++) { const q = pts[Math.min(i, pts.length - 1)], w = ancho * (1 - i / n); pos.set([q.x, q.y - w, q.z, q.x, q.y + w, q.z], i * 6); }
      geo.attributes.position.needsUpdate = true;
    },
    opacidad(o) { mat.opacity = o; },
    kill() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}
// núcleo cristalino de las cuatro estaciones
function nucleo(scene) {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(1, 1).toNonIndexed(), P = geo.attributes.position, col = new Float32Array(P.count * 3), c = new THREE.Color();
  for (let f = 0; f < P.count; f += 3) {
    const a = Math.atan2(P.getZ(f) + P.getZ(f + 1) + P.getZ(f + 2), P.getX(f) + P.getX(f + 1) + P.getX(f + 2));
    c.setHex(ESTACIONES[Math.floor((a / TAU + 0.5) * 4) % 4][2]);
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], (f + k) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const cristal = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.88, toneMapped: false }));
  const jaula = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  jaula.scale.setScalar(1.18);
  const halo = glowSprite(0xfff0e0); halo.scale.setScalar(2.6); halo.material.opacity = 0.55; halo.visible = true;
  const aros = ESTACIONES.map(([, , col], i) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.16, 0.035, 6, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.set(i * 0.8, i * 1.3, 0); g.add(m); return m; });
  g.add(cristal, jaula, halo);
  g.traverse((o) => { o.userData.own = true; });
  scene.add(g);
  return {
    g,
    update(dt, escala) { g.scale.setScalar(Math.max(0.001, escala)); cristal.rotation.y += dt * 3; jaula.rotation.y -= dt * 2; jaula.rotation.x += dt; aros.forEach((m, i) => { m.rotation.x += dt * (2 + i); m.rotation.y += dt * (1.5 + i * 0.7); }); },
    kill() { scene.remove(g); geo.dispose(); cristal.material.dispose(); jaula.material.dispose(); halo.material.dispose(); for (const m of aros) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
// fragmentos cristalinos que estallan al fracturarse el hielo
function fragmentos(vfx, at, n) {
  const inst = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xd8f4ff, emissive: 0x2a86c0, roughness: 0.12, metalness: 0.2 }), n);
  const P = Array.from({ length: n }, () => ({ a: rnd(0, TAU), v: rnd(1.5, 6), vy: rnd(2, 8), s: rnd(0.05, 0.15), w: rnd(4, 12) })), o = new THREE.Object3D(), c = at.clone();
  inst.frustumCulled = false; inst.userData.temp = true;
  vfx.add(inst, 1.1, (it) => {
    const t = it.t;
    P.forEach((q, i) => {
      o.position.set(c.x + Math.cos(q.a) * q.v * t, c.y + q.vy * t - 10 * t * t, c.z + Math.sin(q.a) * q.v * t);
      o.rotation.set(t * q.w, q.a, t * q.w * 0.6); o.scale.set(q.s, q.s * 2, q.s).multiplyScalar(Math.max(0.001, 1 - t / 1.1)); o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
  });
}

function fusionColas(Skill) {
  return class FusionColasSkill extends Skill {
    begin() { this.start(); return true; }
    build() {
      const d = this.def;
      return [
        { name: 'despertar', dur: d.wakeT, enter: this.enterWake, tick: this.tickWake },
        { name: 'ciclo', dur: d.cycleT || 3.2, enter: this.enterCycle, tick: this.tickCycle },
        { name: 'danza', dur: d.danceT, enter: () => this.sfx('shimmer'), tick: this.tickDance },
        { name: 'convergencia', dur: d.convT, enter: this.enterConv, tick: this.tickConv },
        { name: 'nucleo', dur: d.coreT, enter: this.enterCore, tick: this.tickCore },
        { name: 'explosion', dur: d.blastT, enter: this.enterBlast, tick: this.tickBlast },
        { name: 'recuperacion', dur: d.backT, tick: this.tickBack, exit: this.soltar },
      ];
    }
    tips() {
      const kt = this.p.model.kyraTails, p = this.p;
      return ESTACIONES.map(([color], i) => {
        const T = kt && kt.tails.find((t) => t.color === color);
        return T ? T.tip.clone() : V(p.pos.x + Math.cos(i * TAU / 4), p.pos.y + p.H, p.pos.z + Math.sin(i * TAU / 4));
      });
    }
    // punto de unión: detrás y por encima de ella, al alcance de las cuatro colas
    punto() {
      const p = this.p, kt = p.model.kyraTails;
      let L = p.H * 0.7;
      const T = kt && kt.tails[0];
      if (T) { const a = new THREE.Vector3(), b = new THREE.Vector3(); let s = 0; T.chain[0].getWorldPosition(a); for (const bone of [...T.chain.slice(1), T.end]) { bone.getWorldPosition(b); s += a.distanceTo(b); a.copy(b); } if (s > 0.1) L = s; }
      return V(p.pos.x - Math.sin(p.facing) * L * 0.55, p.pos.y + p.H * 0.35 + L * 0.75, p.pos.z - Math.cos(p.facing) * L * 0.55);
    }
    camara(on) {
      const ch = this.g.chase;
      if (on) {
        if (this.distAntes === undefined) { this.distAntes = ch.distTarget; this.pitchAntes = ch.pitch; }
        ch.distTarget = this.p.cam.dist * 0.72;
      } else if (this.distAntes !== undefined) { ch.distTarget = this.distAntes; ch.pitch = this.pitchAntes; this.distAntes = undefined; }
    }
    // giro suave hasta verla de tres cuartos por detrás, donde las cuatro colas se ven enteras
    encuadrar(dt) {
      const ch = this.g.chase, k = Math.min(1, dt * 3.5), want = this.p.facing + Math.PI + 0.75;
      ch.yaw += Math.atan2(Math.sin(want - ch.yaw), Math.cos(want - ch.yaw)) * k;
      ch.pitch = lerp(ch.pitch, 0.22, k);
    }
    enterWake() {
      this.lock(true);
      this.fur = { k: 0.2, col: 0xffffff, rain: true };
      this.fuse = this.p.model.tailFuse = { rise: {}, conv: 0, spin: 0, dance: 0, clock: 0, helix: 0.5, core: null };
      this.woke = 0;
      this.amb = this.v2.ambience({ color: '#3a2a5a', alpha: 0.14, blend: 'multiply', exposure: 0.88, dur: 3.6, fin: 0.4, fout: 0.8 });
      this.cintas = ESTACIONES.map(([, , col]) => this.track(cinta(this.g.scene, col)));
      // brazos ligeramente abiertos, torso y cabeza acompañan
      this.setBones((B, dt, t, fx) => {
        const s = this.stageName, k = ease(this.stageK);
        const abre = s === 'despertar' ? k : s === 'recuperacion' ? 1 - k : s === 'explosion' ? 1.4 : 1;
        fx.rot(B.upper_arm_L, 0, 0, 1, 0.5 * abre); fx.rot(B.upper_arm_R, 0, 0, 1, -0.5 * abre);
        fx.rot(B.chest, 1, 0, 0, s === 'convergencia' ? -0.12 * k : s === 'nucleo' ? -0.12 - 0.08 * k : s === 'explosion' ? 0.18 * (1 - k) : 0);
        fx.rot(B.head, 1, 0, 0, s === 'convergencia' || s === 'nucleo' ? -0.15 : 0);
      });
      this.camara(true);
      this.sfx('shimmer');
    }
    estela(i, at, n = 1) {
      const fx = this.g.fx, col = COLORS[ESTACIONES[i][1]];
      for (let k = 0; k < n; k++) fx.sparkle(at.x + rnd(-0.25, 0.25), at.y + rnd(-0.2, 0.3), at.z + rnd(-0.25, 0.25), col[Math.floor(Math.random() * col.length)], 0.8);
      if (i === 1 && Math.random() < 0.4) fx.flame(at.x, at.y, at.z, 0.5, 0.15);
      if (i === 3 && Math.random() < 0.25) fx.iceShard(at.x, at.y, at.z, 0.5);
    }
    arcos(o = 1) {
      const tips = this.tips();
      this.cintas.forEach((c, i) => { c.add(tips[i], 0.045 * o); c.opacidad(0.75 * o); });
      return tips;
    }
    tickWake(dt, k) {
      this.encuadrar(dt);
      const tips = this.arcos(k);
      ESTACIONES.forEach(([color, , col], i) => {
        const u = ease(clamp(k * 4.6 - i, 0, 1)); // una cola tras otra
        this.fuse.rise[color] = u;
        if (u > 0.3) this.estela(i, tips[i], 1);
        if (u > 0.5 && this.woke === i) { this.woke++; this.vfx.orb(tips[i].clone(), { r: 0.28, color: col, life: 0.3 }); this.sfx('chime'); }
      });
      this.fur.k = 0.25 + 0.3 * k;
      this.pose.dy = 0.08 * k;
    }
    /* ---------- CICLO DE LAS CUATRO ESTACIONES: la cúpula de aurora congela todo el radio y la zona recorre
       primavera → verano → otoño → invierno (el color del terreno, las partículas y el daño cambian en cada una) ---------- */
    enterCycle() {
      const d = this.def, p = this.p, R = d.blastR;
      this.c0 = p.pos.clone(); this.estacion = -1;
      if (this.g.frost) this.g.frost.start((d.cycleT || 3.2) + d.wakeT * 0 + d.danceT + d.convT + d.coreT + 0.4, { fin: 0.5, fout: 0.9, area: { center: () => this.c0, r: R, speed: 16, bossK: 0.4, dmgPct: true, sinJefe: true } });
      // gran cúpula de aurora (verde, cian y violeta) sobre toda la zona
      if (this.v2 && this.v2.shell) this.v2.shell(V(p.pos.x, p.pos.y + 0.2, p.pos.z), { r: R, color: 0x40ffd0, rim: 0xa070ff, opacity: 0.35, life: (d.cycleT || 3.2) + 0.4 });
      [0x3a8cff, 0x40f0ff, 0x40ffd0, 0xa070ff].forEach((col, i) => this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.4, r1: R * (1 - i * 0.05), dur: 0.6 + i * 0.1, color: col, opacity: 0.6 }));
      this.sfx('aurora');
      ui.banner('find', '🌌 Aurora Polar', 'El Ciclo de las Cuatro Estaciones: todo lo que toca la aurora se congela…');
    }
    tickCycle(dt, k) {
      this.encuadrar(dt);
      const d = this.def, p = this.p, R = d.blastR, c = this.c0, fx = this.g.fx, vfx = this.vfx;
      const s = Math.min(3, Math.floor(k * 4)); // 0 primavera · 1 verano · 2 otoño · 3 invierno
      this.fuse.clock += dt; this.fuse.dance = 0.5; this.fur.k = 0.55;
      this.arcos(0.7).forEach((at, i) => this.estela(i, at, 1));
      this.pose.dy = 0.1;
      if (s !== this.estacion) {
        this.estacion = s;
        const T = [['🌸 Primavera', 'Raíces y flores brotan y estallan', '#ff9ad0', 0xff9ad0], ['☀️ Verano', 'Llamas solares y explosiones de sol', '#ffb020', 0xffb020], ['🍂 Otoño', 'Remolinos de hojas y viento', '#c8601a', 0xe07a20], ['❄️ Invierno', 'Tormenta polar y lanzas de hielo', '#8ad0ff', 0x9fe0ff]][s];
        ui.banner('find', T[0], T[1]);
        this.estAmb = this.v2.ambience({ color: T[2], alpha: 0.2, blend: 'multiply', exposure: 0.95, dur: (d.cycleT || 3.2) / 4 + 0.3, fin: 0.25, fout: 0.3 });
        vfx.ring(c.x, null, c.z, { r0: 0.5, r1: R, dur: 0.7, color: T[3], opacity: 0.8 });
        this.shake(0.15); this.sfx('chime');
        // golpe de la estación: a todo lo que haya en el radio
        for (const t of this.combat.inCircle(c.x, c.z, R)) {
          this.hit(t, [3, 3, 3, 4][s]);
          if (!t.prop && !t.dead) { if (s === 0) this.combat.root(t, 1.5); if (s === 2) { const { dx, dz } = this.awayFrom(t, c.x, c.z); this.combat.push(t, -dx, -dz, 4); } }
        }
      }
      // partículas de la estación repartidas por TODA la zona
      const n = navigator.maxTouchPoints > 0 ? 3 : 6;
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r, y = this.gy(x, z);
        if (s === 0) { fx.sparkle(x, y + rnd(0.2, 2.2), z, [0xff9ad0, 0xffffff, 0x7be08a][i % 3], 0.9); if (Math.random() < 0.15) fx.gem(x, y + 0.2, z); }
        else if (s === 1) { fx.flame(x, y + 0.1, z, 0.9, 0.3); if (Math.random() < 0.1) vfx.orb(V(x, y + 0.6, z), { r: 0.3, color: 0xffd060, life: 0.25, grow: 3 }); }
        else if (s === 2) { fx.sparkle(x, y + rnd(0.5, 3), z, [0xe07a20, 0xc84a10, 0xf0b030][i % 3], 2.2); if (Math.random() < 0.2) fx.dustPuff(x, y + 0.2, z, 0.8); }
        else { fx.snow(x, y + rnd(1, 4), z); if (Math.random() < 0.3) fx.iceShard(x, y + 0.3, z, 0.8); if (Math.random() < 0.15) this.v2.beam(V(x, y + 5, z), V(x, y, z), { r: 0.06, color: 0xcfefff, opacity: 0.8, life: 0.2 }); }
      }
    }
    tickDance(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse;
      F.clock += dt; F.dance = ease(clamp(k * 3, 0, 1));
      const tips = this.arcos(1);
      tips.forEach((at, i) => this.estela(i, at, 2));
      this.fur.k = 0.55 + 0.2 * k;
      this.pose.dy = 0.08 + 0.08 * k;
    }
    enterConv() { this.core = this.punto(); this.orbe = this.track(nucleo(this.g.scene)); this.orbe.g.position.copy(this.core); this.orbe.update(0, 0); this.sfx('aurora'); }
    // LAS CUATRO COLAS SE ENROSCAN: la hélice se cierra poco a poco sobre el punto de unión
    tickConv(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse, e = ease(k);
      F.clock += dt; F.dance = 1 - ease(clamp(k * 1.6, 0, 1));
      F.spin += dt * (3 + 9 * e); F.helix = lerp(0.55, 0.05, e) * (this.p.H / 1.5); F.conv = ease(clamp(k * 1.5, 0, 1));
      this.core = this.punto(); F.core = this.core;
      this.orbe.g.position.copy(this.core); this.orbe.update(dt, 0.01 + 0.09 * ease(clamp((k - 0.6) / 0.4, 0, 1)));
      const tips = this.arcos(1);
      if (Math.random() < 0.3) { const i = Math.floor(Math.random() * 4); this.estela(i, tips[i], 1); }
      if (Math.random() < dt * 3 * k) this.vfx.bolt(tips[Math.floor(Math.random() * 4)], this.core, { color: ESTACIONES[Math.floor(Math.random() * 4)][2], life: 0.12, jag: 0.25 });
      this.fur.k = 0.55 - 0.3 * e;
      this.pose.dy = 0.16 + 0.16 * e; this.pose.sy = 1 - 0.06 * e;
    }
    enterCore() {
      this.vfx.orb(this.core.clone(), { r: 0.9, color: 0xffffff, life: 0.25, opacity: 0.8, grow: 2.5 });
      for (const [, , col] of ESTACIONES) this.vfx.ring(this.core.x, this.core.y, this.core.z, { r0: 0.2, r1: 2.2 + Math.random(), dur: 0.35, color: col });
      this.shake(0.2); this.sfx('chime');
    }
    tickCore(dt, k) {
      this.encuadrar(dt);
      const F = this.fuse;
      F.spin += dt * 12; this.core = this.punto(); F.core = this.core;
      this.orbe.g.position.copy(this.core); this.orbe.update(dt, 0.1 + 0.17 * ease(k) + 0.015 * Math.sin(this.t * 34));
      this.arcos(1 - 0.5 * k);
      this.pose.dy = 0.32; this.pose.sy = 0.94 - 0.05 * ease(k);
    }
    enterBlast() {
      const d = this.def, p = this.p, c = p.pos.clone(), R = d.blastR, vfx = this.vfx, frost = this.g.frost;
      const core = this.core || V(c.x, c.y + p.H, c.z);
      this.orbe.kill();
      this.shake(0.6);
      this.sfx('boom');
      this.sfx('aurora');
      this.g.slowT = Math.max(this.g.slowT || 0, 0.08);
      vfx.orb(core.clone(), { r: 1.3, color: 0xffffff, life: 0.3, opacity: 0.9, grow: 5 });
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
      dome.userData.temp = true;
      vfx.add(dome, 1.1, (it) => { const u = clamp(it.t / 1.1, 0, 1), r = 0.6 + (R - 0.6) * (1 - (1 - u) ** 3); dome.scale.set(r, r * 0.5, r); mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - ease(clamp((u - 0.45) / 0.55, 0, 1)); });
      ESTACIONES.forEach(([, , col], i) => vfx.ring(c.x, null, c.z, { r0: 0.4, r1: R * (1 - i * 0.12), dur: 0.55 + i * 0.12, color: col, opacity: 0.85 }));
      // REMOLINO natural: pétalos, destellos, hojas y copos mezclados, en espiral hacia fuera
      const n = navigator.maxTouchPoints > 0 ? 26 : 48, o = new THREE.Object3D(), tmpC = new THREE.Color();
      ESTACIONES.forEach(([, season], i) => {
        const inst = new THREE.InstancedMesh(GEOS[season](), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), n);
        const P = Array.from({ length: n }, (_, j) => ({ a: rnd(0, TAU), r: rnd(0.25, 1), y: rnd(0, 1), s: rnd(0.14, 0.3), w: rnd(3, 6), h: rnd(0.4, 3.2), j }));
        P.forEach((q, j) => inst.setColorAt(j, tmpC.setHex(COLORS[season][j % 4])));
        inst.frustumCulled = false;
        inst.userData.temp = true;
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
      // IMPACTO: una sola vez por enemigo, proporcional a su categoría. A los congelados les estalla el hielo.
      this.fracturas = 0;
      for (const t of this.combat.inCircle(c.x, c.z, R)) {
        const kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
        const root = t.group || (t.model && t.model.root);
        const helado = !t.prop && !!frost && frost.isFrozen(root);
        if (helado) {
          this.fracturas++;
          frost.break(root);
          fragmentos(vfx, V(t.pos.x, t.pos.y + 0.8, t.pos.z), navigator.maxTouchPoints > 0 ? 18 : 34);
          vfx.ring(t.pos.x, null, t.pos.z, { r0: 0.2, r1: 2.4, dur: 0.4, color: 0xd8f4ff });
          this.sfx('snap');
        }
        this.hit(t, Math.round(d.blast[kind] * (helado ? d.frozenMul : 1)), t.heavy && !t.prop ? (helado ? 8 : 12) : null);
        if (t.prop || t.dead) continue;
        this.combat.push(t, dx, dz, kind === 'soldado' ? 11 : 5);
        this.vfx.orb(V(t.pos.x, t.pos.y + 1, t.pos.z), { r: 0.7, color: 0xfff0d0, life: 0.3 });
        if (kind !== 'jefe') retener(this.combat, t, kind === 'soldado' ? 0.9 : 0.55, { lift: kind === 'soldado' ? 0.8 : 0.35, giro: kind === 'soldado' ? 5 : 0 });
      }
    }
    tickBlast(dt, k) {
      const F = this.fuse;
      F.spin += dt * 8 * (1 - k); F.conv = 1 - ease(k); F.helix = 0.05 + 0.8 * ease(k);
      this.arcos(0.5 * (1 - k));
      this.pose.dy = 0.32 * (1 - k); this.pose.sy = lerp(1.1, 1, k);
      this.fur.k = 1 - 0.5 * k;
    }
    // las colas se separan y recuperan su forma, una detrás de otra
    tickBack(dt, k) {
      const F = this.fuse;
      F.conv = 0; F.core = null; F.dance = 0.35 * Math.sin(k * Math.PI);
      F.clock += dt;
      ESTACIONES.forEach(([color], i) => { F.rise[color] = 1 - ease(clamp(k * 1.6 - i * 0.2, 0, 1)); });
      this.cintas.forEach((c) => c.opacidad(0));
      const tips = this.tips();
      if (Math.random() < 1 - k) { const i = Math.floor(Math.random() * 4); this.estela(i, tips[i], 1); }
      this.fur.k = 0.5 * (1 - k);
      if (k > 0.5) { this.camara(false); this.lock(false); }
    }
    soltar() { if (this.fuse && this.p.model.tailFuse === this.fuse) this.p.model.tailFuse = null; }
    cleanup() {
      this.soltar(); this.camara(false);
      this.pose.dy = 0; this.pose.sy = 1;
      if (this.amb && this.amb.kill) this.amb.kill();
    }
  };
}

/* ---------- KOMODO: COLETAZO ATRAPADOR ---------- */
// piel de la cola: escamas naranjas sobre fondo oscuro, como las placas de Kairo
let _escamas = null;
function escamasTex() {
  if (_escamas) return _escamas;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2a1608'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) {
    const cx = x * 16 + (y % 2) * 8, cy = y * 16, col = (x * 3 + y * 5) % 7;
    g.fillStyle = col === 0 ? '#3f7a22' : col < 3 ? '#c2560f' : '#e8821c';
    g.beginPath(); g.ellipse(cx, cy, 7, 9, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,210,120,0.35)'; g.beginPath(); g.ellipse(cx - 2, cy - 3, 3, 3, 0, 0, TAU); g.fill();
  }
  _escamas = new THREE.CanvasTexture(c);
  _escamas.wrapS = _escamas.wrapT = THREE.RepeatWrapping; _escamas.colorSpace = THREE.SRGBColorSpace;
  return _escamas;
}
function atrapaCola(Skill) {
  const N = 48;
  return class AtrapaColaSkill extends Skill {
    begin() {
      const d = this.def, p = this.p;
      const t = this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, d.coneDeg * Math.PI / 180, d.range);
      if (!t || t.prop || t.held) { ui.banner('find', '🦎', 'No hay ningún enemigo al alcance de la cola'); return false; }
      this.target = t;
      this.kind = rango(t);
      this.start();
      return true;
    }
    build() {
      const d = this.def;
      return [
        { name: 'preparar', dur: d.prep, enter: this.enterPrep, tick: this.tickPrep },
        { name: 'lanzar', dur: d.throwT, enter: () => { audio.whoosh(); this.sfx('flap'); }, tick: (dt, k) => { this.reach = ease(k); this.wrap = 0; this.dibujar(); } },
        { name: 'atrapar', dur: d.wrapT, enter: this.enterCatch, tick: (dt, k) => { this.reach = 1; this.wrap = ease(k); this.dibujar(); } },
        { name: 'levantar', dur: d.liftT, enter: () => { this.sfx('flap'); }, tick: (dt, k) => { this.alza = ease(k); this.acercar(ease(k)); this.dibujar(); this.pose.rx = -0.3 * ease(k); } },
        // SUSPENSIÓN: el enemigo queda en el aire, visible y retenido, antes del golpe final
        { name: 'suspension', dur: d.holdT, enter: () => { this.sfx('stick'); const t = this.target; this.vfx.ring(t.pos.x, null, t.pos.z, { r0: 2, r1: 0.4, dur: d.holdT, color: 0xbfe070, opacity: 0.6 }); }, tick: (dt, k) => { this.alza = 1 + 0.06 * Math.sin(k * Math.PI * 4); this.dibujar(1 - 0.18 * Math.sin(k * Math.PI)); this.pose.rx = -0.3; } },
        { name: 'torsion', dur: d.twistT, enter: this.enterTwist, tick: this.tickTwist },
        { name: 'azotar', dur: d.slamT, enter: () => audio.whoosh(), tick: (dt, k) => { this.alza = 1 - k * k; this.dibujar(); this.pose.rx = lerp(-0.2, 0.45, k); if (k >= 1) this.impacto(); } },
        { name: 'retraccion', dur: d.retractT, enter: () => this.impacto(), tick: (dt, k) => { this.wrap = 1 - ease(Math.min(1, k * 2)); this.reach = 1 - ease(clamp((k - 0.3) / 0.7, 0, 1)); this.dibujar(); this.pose.spin = lerp(this.spinEnd, TAU, ease(k)); this.pose.rx = 0.45 * (1 - k); } },
        { name: 'recuperacion', dur: d.recover, enter: () => { this.tubo.kill(); this.clearBones(); this.lock(false); }, tick: () => { this.pose.spin = 0; } },
      ];
    }
    enterPrep() {
      const t = this.target, p = this.p;
      this.lock(true);
      this.face(t.pos.x, t.pos.z);
      this.reach = 0; this.wrap = 0; this.alza = 0; this.spinEnd = Math.PI; this.swing = 0;
      this.pts = Array.from({ length: N }, () => new THREE.Vector3());
      const tube = this.v2.tube({ n: N, radial: 9, r0: 0.19, r1: 0.08, rough: 0.7, map: escamasTex(), uvRepeat: 9 });
      // cresta de púas verdes a lo largo de la cola
      const puas = new THREE.InstancedMesh(new THREE.ConeGeometry(0.07, 0.22, 5), new THREE.MeshStandardMaterial({ color: 0x4f9a2a, roughness: 0.6 }), 22);
      puas.frustumCulled = false; puas.visible = false; this.g.scene.add(puas);
      this.puas = puas;
      const scene = this.g.scene;
      this.tubo = { tube, kill() { if (!this.dead) { this.dead = true; tube.kill(); scene.remove(puas); puas.geometry.dispose(); puas.material.dispose(); } } };
      this.track(this.tubo);
      tube.show(false);
      const cadena = this.chain('tail_');
      // la cola del modelo se prepara y apunta: barrido lateral creciente y punta en alto
      this.setBones((bones, dt, time, fx) => cadena.forEach((b, i) => {
        const w = (i + 1) / cadena.length, s = this.stageName;
        const lado = s === 'preparar' ? Math.sin(this.stageK * Math.PI * 1.5) * 0.3 : s === 'torsion' ? 0.3 * Math.sin(this.stageK * Math.PI) : 0;
        const alto = s === 'preparar' ? 0.16 * this.stageK : /lanzar|atrapar|levantar|suspension|torsion/.test(s) ? 0.2 : s === 'azotar' ? 0.2 - 0.34 * this.stageK : 0.05;
        fx.rot(b, 0, 1, 0, lado * w); fx.rot(b, 1, 0, 0, alto * w);
      }));
    }
    tickPrep(dt, k) {
      const t = this.target;
      if (t.dead) return this.abortar();
      this.face(t.pos.x, t.pos.z);
      this.pose.spin = Math.PI * ease(k); // se gira: la cola queda hacia el enemigo
      this.pose.sy = 1 - 0.08 * Math.sin(k * Math.PI);
    }
    abortar() { this.soltar(); this.i = this.stages.length - 2; this.next(); }
    // origen: la punta de la cola real del modelo
    origen() {
      const b = this.p.model && this.p.model.bones && (this.p.model.bones.tail_4 || this.p.model.bones.tail_end);
      if (b) { this.p.model.root.updateMatrixWorld(true); return b.getWorldPosition(new THREE.Vector3()); }
      return this.center(0.35);
    }
    medida() { const t = this.target; return { h: t.heavy ? t.S.height : t.barH || 1.6, r: (t.radius || 0.5) * (t.heavy ? 0.85 : 0.95) + 0.12 }; }
    // traza la cola: arco desde la grupa hasta el enemigo + espiral que lo envuelve
    dibujar(apriete = 1) {
      if (this.tubo.dead) return;
      const t = this.target, { h, r } = this.medida(), o = this.origen(), base = t.pos.y + (t.liftY || 0);
      const ang0 = Math.atan2(o.z - t.pos.z, o.x - t.pos.x), y0 = base + h * (t.heavy ? 0.18 : 0.38);
      const start = V(t.pos.x + Math.cos(ang0) * r, y0, t.pos.z + Math.sin(ang0) * r);
      const end = o.clone().lerp(start, this.reach);
      const c1 = o.clone(), c2 = end.clone(); const L = o.distanceTo(end);
      c1.x -= this.fwd.x * -0.2; c1.y += 0.5 + L * 0.16; c2.y += 0.3 + L * 0.2;
      const nArc = this.wrap > 0.02 ? 24 : N;
      for (let i = 0; i < N; i++) {
        const q = this.pts[i];
        if (i < nArc) {
          const u = i / (nArc - 1), v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, e = u * u * u;
          q.set(o.x * a + c1.x * b + c2.x * c + end.x * e, o.y * a + c1.y * b + c2.y * c + end.y * e, o.z * a + c1.z * b + c2.z * c + end.z * e);
        } else {
          const u = (i - nArc + 1) / (N - nArc), a = ang0 + u * TAU * 2.1 * this.wrap, rr = r * apriete;
          q.set(t.pos.x + Math.cos(a) * rr, y0 + u * h * (t.heavy ? 0.14 : 0.3) * this.wrap, t.pos.z + Math.sin(a) * rr);
        }
      }
      this.tubo.tube.set(this.pts);
      this.tubo.tube.show(this.reach > 0.02);
      const o2 = this._o || (this._o = new THREE.Object3D()), dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), lado = new THREE.Vector3();
      for (let j = 0; j < 22; j++) {
        const i = 1 + j * 2, q = this.pts[i];
        dir.subVectors(this.pts[i + 1], this.pts[i - 1]).normalize();
        lado.copy(up).addScaledVector(dir, -dir.y); if (lado.lengthSq() < 1e-4) lado.set(1, 0, 0); lado.normalize();
        const k = 1 - (i / N) * 0.55;
        o2.position.copy(q).addScaledVector(lado, 0.19 * k); o2.quaternion.setFromUnitVectors(up, lado); o2.scale.setScalar(k); o2.updateMatrix();
        this.puas.setMatrixAt(j, o2.matrix);
      }
      this.puas.instanceMatrix.needsUpdate = true; this.puas.visible = this.reach > 0.02;
    }
    enterCatch() {
      const t = this.target, d = this.def, kind = this.kind;
      if (t.dead) return this.abortar();
      const total = d.wrapT + d.liftT + d.holdT + d.twistT + d.slamT + 0.4;
      this.presa = retener(this.combat, t, total, { lift: 0, onUpdate: () => { t.liftY = d.lift[kind] * this.alza; t.liftSpin = this.swing; } });
      this.sfx('stick'); this.shake(0.12);
      this.vfx.sparks(t.pos.x, t.pos.y + this.medida().h * 0.5, t.pos.z, 0xbfe070, 10, 2);
      t.punch = 1;
    }
    libre(x, z, y) { const w = this.g.world, t = this.target; return !w.solidsNear || !w.solidsNear(x - 0.4, x + 0.4, z - 0.4, z + 0.4, []).some((s) => s.y1 > y + 0.6 && s.y0 < y + (t.barH || 1.6)); }
    mover(x, z) { const t = this.target; if (this.libre(x, z, t.pos.y)) { t.pos.x = x; t.pos.z = z; } }
    // recoge la presa hasta una distancia segura (sin meterse dentro del héroe ni de los muros)
    acercar(k) {
      const t = this.target, p = this.p, d = this.def;
      if (t.heavy || t.dead) return;
      if (!this.from0) this.from0 = { x: t.pos.x, z: t.pos.z };
      const dx = this.from0.x - p.pos.x, dz = this.from0.z - p.pos.z, l = Math.hypot(dx, dz) || 1, to = Math.min(l, d.holdDist);
      const r = lerp(l, to, k);
      this.mover(p.pos.x + (dx / l) * r, p.pos.z + (dz / l) * r);
    }
    enterTwist() {
      const t = this.target, p = this.p;
      this.ang = Math.atan2(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
      this.rad = Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
      this.sfx('snap');
    }
    tickTwist(dt, k) {
      const t = this.target, p = this.p, e = ease(k), giro = t.heavy ? 0 : Math.PI * 0.75;
      this.pose.spin = Math.PI + giro * e; this.spinEnd = this.pose.spin;
      this.pose.rx = -0.2;
      this.alza = 1 + 0.15 * Math.sin(k * Math.PI);
      this.swing = e * (t.heavy ? 0 : 2.6);
      if (!t.heavy && !t.dead) { const a = this.ang + giro * e; this.mover(p.pos.x + Math.sin(a) * this.rad, p.pos.z + Math.cos(a) * this.rad); }
      this.dibujar();
    }
    impacto() {
      if (this.golpe) return;
      this.golpe = true;
      const t = this.target, d = this.def, kind = this.kind;
      this.soltar();
      if (t.dead) return;
      this.shake(kind === 'jefe' ? 0.45 : 0.35);
      audio.noiseBurst(0.45, 300, 0.8, 'lowpass'); this.sfx('boom');
      const x = t.pos.x, z = t.pos.z, y = t.pos.y;
      this.vfx.ring(x, null, z, { r0: 0.3, r1: d.splashR + 0.5, dur: 0.4, color: 0xd8c080 });
      this.vfx.ring(x, null, z, { r0: 0.2, r1: d.splashR * 0.6, dur: 0.3, color: 0xffffff });
      this.vfx.dust(x, y + 0.2, z, 18, 2.2);
      this.hit(t, d.damage[kind]);
      for (const o of this.combat.inCircle(x, z, d.splashR)) {
        if (o === t || o.held) continue;
        this.hit(o, d.splash);
        const { dx, dz } = this.awayFrom(o, x, z);
        this.combat.push(o, dx, dz, 6);
      }
      if (!t.dead && !t.heavy) { const { dx, dz } = this.awayFrom(t, this.p.pos.x, this.p.pos.z); this.combat.push(t, dx, dz, 6); this.combat.root(t, 0.6); }
    }
    soltar() { if (this.presa) { this.presa.life = 0; this.presa.end(); this.presa = null; } }
    cleanup() { this.soltar(); if (this.tubo) this.tubo.kill(); }
  };
}

/* ---------- FENECO: VUELO DE OREJAS + IMPACTO DE ARENA AL ATERRIZAR (el vuelo es el mismo) ---------- */
function vueloArena(FlightSkill) {
  return class VueloArenaSkill extends FlightSkill {
    build() {
      const d = this.def;
      const stages = super.build();
      stages.pop(); // el aterrizaje original se sustituye por el Ojo del Desierto
      return [...stages,
        { name: 'apuntar', dur: d.aimT, enter: this.enterAim, tick: this.tickAim },
        { name: 'concentrar', dur: d.gatherT, enter: this.enterGather, tick: this.tickRecoger },
        { name: 'caida', dur: d.strikeT, enter: this.enterDive, tick: this.tickDive, exit: this.golpear },
        { name: 'aterrizaje', dur: d.settleT, tick: (dt, k) => { this.pose.sy = k < 0.3 ? 0.74 : lerp(0.74, 1, ease((k - 0.3) / 0.7)); this.pose.rx = 0.35 * (1 - ease(k)); this.pose.dy = 0; } },
      ];
    }
    // EL VUELO ES EL MISMO: solo al agotarse (cuando empezaría a bajar, o si ya ha tocado suelo) pasa a apuntar
    tickFly(dt) {
      const p = this.p, f = p.fly;
      if (!f || f.t >= f.max - 0.05 || f.ending) { this.endStage(); return; }
      super.tickFly(dt);
    }
    suelo(x, z) { const p = this.p; return p.floorY(x, z, p.pos.y); }
    enterAim() {
      const p = this.p, ch = this.g.chase;
      p.fly = null; this.dash = null;
      this.script(true);
      this.lock(true);
      const gy = this.suelo(p.pos.x, p.pos.z);
      this.hover = gy + Math.min(6, Math.max(4, p.pos.y - gy)); // se suspende a buena altura
      this.origin = { x: p.pos.x, z: p.pos.z };
      const d = this.def;
      this.aim = { x: p.pos.x, z: p.pos.z };
      for (let r = 6; r > 0; r -= 1.5) { const q = { x: p.pos.x + Math.sin(p.facing) * r, z: p.pos.z + Math.cos(p.facing) * r }; if (this.libre(q.x, q.z)) { this.aim = q; break; } }
      this.seal = new OjoDesierto(this.g.scene, d.blastR, (x, z) => this.suelo(x, z));
      this.camWas = this.camWas || { dist: ch.distTarget };
      ch.distTarget = p.cam.dist + 7;
      this.pitchAntes = ch.pitch;
      this.saltoAntes = true; this.aimT = 0;
      ui.banner('find', '👁️', 'Ojo del Desierto: mueve el sello · pulsa Especial para atacar · Saltar cancela');
      this.sfx('shimmer');
    }
    // ¿puede ir ahí el sello? dentro del alcance, con suelo alcanzable y sin una pared entre el Feneco y el punto
    libre(x, z) {
      const o = this.origin, W = this.g.world;
      const dx = x - o.x, dz = z - o.z, L = Math.hypot(dx, dz);
      if (L > this.def.range) return false;
      let prev = this.suelo(o.x, o.z);
      const n = Math.max(1, Math.ceil(L / 0.8)), box = [];
      for (let i = 1; i <= n; i++) {
        const px = o.x + dx * (i / n), pz = o.z + dz * (i / n), h = this.suelo(px, pz);
        if (Math.abs(h - prev) > 2.5) return false; // muro de terreno o barranco
        prev = h;
        for (const s of W.solidsNear(px - 0.2, px + 0.2, pz - 0.2, pz + 0.2, box)) if (px > s.x0 && px < s.x1 && pz > s.z0 && pz < s.z1 && s.y0 < h + 2 && s.y1 > h + 1.3) return false;
      }
      return true;
    }
    saltoPulsado() { const i = this.g.input; return !!(i && (i.keys.has('Space') || i.touch.jumpHeld || i.pad.jump)); }
    flotar(dt) {
      const p = this.p;
      p.pos.y += (this.hover - p.pos.y) * Math.min(1, dt * 5);
      p.vx = p.vz = p.vy = 0;
      this.pose.dy = 0.06 * Math.sin(this.t * 4);
      this.flapRate = 1.3;
      this.face(this.aim.x, this.aim.z);
    }
    tickAim(dt) {
      const d = this.def;
      this.aimT += dt;
      const p0 = this.p.pos, dir = this.inputDir();
      if (dir) {
        // por ejes: si un lado está tapado, el sello resbala por el otro
        const sx = this.aim.x + dir.x * d.aimSpeed * dt, sz = this.aim.z + dir.z * d.aimSpeed * dt;
        if (this.libre(sx, sz)) { this.aim.x = sx; this.aim.z = sz; }
        else if (this.libre(sx, this.aim.z)) this.aim.x = sx;
        else if (this.libre(this.aim.x, sz)) this.aim.z = sz;
      }
      this.flotar(dt);
      // cámara alta y detrás del Feneco, mirando al sello: se ve entero el círculo y a quién alcanza
      const ch = this.g.chase, k = Math.min(1, dt * 4), dx = this.aim.x - p0.x, dz = this.aim.z - p0.z;
      ch.pitch = lerp(ch.pitch, 0.95, k);
      if (Math.hypot(dx, dz) > 2) { const want = Math.atan2(-dx, -dz), d = Math.atan2(Math.sin(want - ch.yaw), Math.cos(want - ch.yaw)); if (!dir) ch.yaw += d * k * 0.6; }
      // en el último segundo el sello se intensifica: va a atacar solo
      this.seal.update(dt, this.aim.x, this.aim.z, this.aimT > d.aimT - 1.1 ? 1 : 0);
      const salto = this.saltoPulsado();
      if (salto && !this.saltoAntes) this.cancelar();
      this.saltoAntes = salto;
    }
    cancelar() {
      this.cancelled = true;
      for (const s of this.stages) if (s.name === 'concentrar' || s.name === 'caida' || s.name === 'aterrizaje') s.dur = 0.001;
      this.quitarSello(); this.script(false); this.lock(false); this.restoreCam(); this.clearBones();
      ui.banner('find', '👁️', 'Ataque cancelado');
      this.endStage();
    }
    quitarSello() {
      if (this.seal) { this.seal.dispose(); this.seal = null; }
      if (this.pitchAntes !== undefined) { this.g.chase.pitch = this.pitchAntes; this.pitchAntes = undefined; }
    }
    cleanup() { this.quitarSello(); }
    get canRecast() { return this.stageName === 'apuntar' || super.canRecast; }
    recast() {
      if (this.stageName !== 'apuntar') return super.recast();
      this.endStage(); // confirmado
      return true;
    }
    enterGather() {
      if (this.cancelled) return;
      const ears = this.earB;
      this.sfx('wind'); this.sfx('shimmer');
      if (ears) this.setBones((bones, dt, t, fx) => {
        const s = this.stageName, k = this.stageK, q = s === 'concentrar' ? ease(k) : s === 'caida' ? 1 : 1 - ease(k);
        [...ears.L, ...ears.R].forEach((b, i) => fx.rot(b, 1, 0, 0, 0.55 * q * (i % ears.L.length === 0 ? 1 : 0.4)));
      });
    }
    // remolino de arena que se cierra sobre el Feneco antes de caer (el sello, intensificado)
    tickRecoger(dt, k) {
      if (this.cancelled) return;
      const p = this.p, fx = this.g.fx;
      this.flotar(dt);
      this.pose.sy = 1 - 0.14 * Math.sin(k * Math.PI); this.pose.rx = -0.2 * k;
      this.seal.update(dt, this.aim.x, this.aim.z, 1);
      for (let i = 0; i < 5; i++) { const a = this.t * 14 + (i / 5) * TAU, r = 2.2 * (1 - k) + 0.4; fx.sparkle(p.pos.x + Math.cos(a) * r, p.pos.y + 0.3 + i * 0.22, p.pos.z + Math.sin(a) * r, 0xffd36a, 1.4); if (i % 2) fx.dustPuff(p.pos.x + Math.cos(a) * r, p.pos.y + 0.2, p.pos.z + Math.sin(a) * r, 0.6); }
    }
    enterDive() {
      if (this.cancelled) return;
      this.from = this.p.pos.clone();
      this.to = new THREE.Vector3(this.aim.x, this.suelo(this.aim.x, this.aim.z), this.aim.z);
      this.sfx('wind');
    }
    tickDive(dt, k) {
      if (this.cancelled) return;
      const p = this.p, fx = this.g.fx;
      p.pos.lerpVectors(this.from, this.to, k * k);
      p.pos.y += Math.sin(k * Math.PI) * 1.4;
      this.pose.rx = 0.55 * k; this.pose.sy = 1.12; this.pose.dy = 0;
      this.seal.update(dt, this.aim.x, this.aim.z, 1);
      for (let i = 0; i < 5; i++) fx.sparkle(p.pos.x + rnd(-0.4, 0.4), p.pos.y + rnd(0.2, 1.6), p.pos.z + rnd(-0.4, 0.4), i % 2 ? 0xffd36a : 0xfff0c0, 1.6);
      fx.dustPuff(p.pos.x, p.pos.y + 0.5, p.pos.z, 0.9);
    }
    golpear() {
      if (this.cancelled) return;
      const p = this.p, vfx = this.vfx;
      p.pos.copy(this.to);
      this.quitarSello();
      this.script(false);
      p.grounded = true;
      this.restoreCam();
      vfx.sand(p.pos.x, p.pos.y + 0.1, p.pos.z, 24);
      for (let i = 0; i < 18; i++) this.g.fx.dustPuff(p.pos.x + rnd(-0.8, 0.8), p.pos.y + i * 0.22, p.pos.z + rnd(-0.8, 0.8), 1.6); // columna de polvo
      // cráter temporal: mancha oscura que se borra poco a poco
      const crater = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ color: 0x5a3c1c, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      crater.rotation.x = -Math.PI / 2; crater.position.set(p.pos.x, p.pos.y + 0.07, p.pos.z);
      crater.userData.temp = true;
      vfx.add(crater, 2.6, (it) => { crater.material.opacity = 0.55 * Math.min(1, (2.6 - it.t) / 1.6); });
      this.impacto();
    }
    impacto() {
      const d = this.def, p = this.p, c = p.pos.clone(), R = d.blastR, vfx = this.vfx, fx = this.g.fx;
      this.shake(0.4);
      this.sfx('boom'); audio.noiseBurst(0.6, 700, 0.7, 'lowpass');
      this.lock(false);
      // ANILLO DE ARENA que se levanta y avanza
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float uT; uniform float uA; varying vec2 vU;
          float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
          void main(){ float top = 0.62 + sin(vU.x*88.0 + uT*7.0)*0.14 + sin(vU.x*37.0 - uT*5.0)*0.16; if (vU.y > top) discard;
            float g = h(floor(vec2(vU.x*260.0 - uT*30.0, vU.y*22.0 - uT*16.0)));
            vec3 col = mix(vec3(0.72,0.5,0.22), vec3(1.0,0.86,0.55), g);
            gl_FragColor = vec4(col, (0.3 + 0.5*g) * (1.0 - vU.y/top*0.6) * uA); }`,
      });
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.18, 1, 64, 1, true), mat);
      wall.position.set(c.x, c.y, c.z); wall.renderOrder = 6;
      wall.userData.temp = true;
      vfx.add(wall, 0.85, (it) => { const u = clamp(it.t / 0.7, 0, 1), r = 0.6 + (R - 0.6) * (1 - (1 - u) * (1 - u)), h = 1.9 * (1 - 0.6 * u); wall.scale.set(r, h, r); wall.position.y = c.y + h * 0.5; mat.uniforms.uT.value = it.t; mat.uniforms.uA.value = 1 - ease(clamp((it.t - 0.4) / 0.45, 0, 1)); });
      // calima: cúpula tenue que ondula (simula la distorsión del aire caliente)
      const haze = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 12, 0, TAU, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }));
      haze.position.copy(c);
      haze.userData.temp = true;
      vfx.add(haze, 0.9, (it) => { const u = it.t / 0.9, r = 0.5 + R * 0.8 * ease(Math.min(1, u)); haze.scale.set(r * (1 + 0.04 * Math.sin(it.t * 40)), r * 0.35 * (1 + 0.15 * Math.sin(it.t * 31)), r * (1 + 0.04 * Math.cos(it.t * 37))); haze.material.opacity = 0.2 * (1 - u); });
      for (let i = 0; i < 3; i++) vfx.ring(c.x, null, c.z, { r0: 0.3, r1: R * (1 - i * 0.22), dur: 0.45 + i * 0.12, color: [0xffe8b0, 0xd8a050, 0xfff6d8][i], opacity: 0.8 });
      // PIEDRECILLAS que saltan y vuelven a caer
      const N = 34, rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.95, flatShading: true }), N), o = new THREE.Object3D();
      const P = Array.from({ length: N }, () => ({ a: rnd(0, TAU), v: rnd(3, R * 1.3), up: rnd(3, 7), s: rnd(0.07, 0.2), w: rnd(4, 12) }));
      rocks.frustumCulled = false;
      rocks.userData.temp = true;
      vfx.add(rocks, 1.3, (it) => {
        P.forEach((q, i) => {
          const t = it.t, air = Math.min(t, q.up / 9), y = Math.max(0.05, q.up * t - 9 * t * t);
          o.position.set(c.x + Math.cos(q.a) * (0.6 + q.v * air), c.y + y, c.z + Math.sin(q.a) * (0.6 + q.v * air));
          o.rotation.set(air * q.w, air * q.w * 0.7, 0); o.scale.setScalar(q.s * (1 - clamp((t - 0.9) / 0.4, 0, 1)) + 1e-4); o.updateMatrix();
          rocks.setMatrixAt(i, o.matrix);
        });
        rocks.instanceMatrix.needsUpdate = true;
      });
      for (let i = 0; i < 28; i++) { const a = i * TAU / 28 + rnd(-0.1, 0.1), r = rnd(1, R * 0.75), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; fx.dustPuff(x, p.floorY(x, z, c.y + 1.5) + 0.2, z, rnd(1.4, 2.6)); }
      vfx.sand(c.x, c.y + 0.2, c.z, 14);
      // DAÑO y EMPUJE una sola vez por enemigo, según su categoría
      for (const t of this.combat.inCircle(c.x, c.z, R)) {
        const kind = rango(t), { dx, dz } = this.awayFrom(t, c.x, c.z);
        this.hit(t, d.blast[kind]);
        fx.dustPuff(t.pos.x, t.pos.y + 0.6, t.pos.z, 1.8);
        if (t.prop || t.dead || kind === 'jefe') continue;
        this.combat.push(t, dx, dz, kind === 'soldado' ? 12 : 6);
        retener(this.combat, t, kind === 'soldado' ? 0.8 : 0.45, { lift: kind === 'soldado' ? 0.9 : 0.3, giro: kind === 'soldado' ? 7 : 0 });
      }
    }
  };
}

/* ---------- KYRA · ESCUDO: VÓRTICE DE HOJAS OTOÑALES ----------
   Las hojas suben desde el suelo y giran a su alrededor (ella se mueve libre). Al recibir un golpe o un proyectil se
   compactan un instante en una barrera, estallan y vuelven al remolino. Al acabar se van en espiral ascendente. */
// ENVOLVENTE DEL VÓRTICE: cúpula ámbar casi transparente (solo el borde brilla) con vetas que suben; al recibir un
// golpe, una onda recorre su superficie desde el punto de impacto
export function leafDome(r) {
  const uni = { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: 1 }, uDir: { value: new THREE.Vector3(1, 0, 0) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying vec3 vO; void main(){ vO = normalize(position); vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform float uT; uniform float uA; uniform float uHit; uniform vec3 uDir; varying vec3 vN; varying vec3 vV; varying vec3 vO;
      void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float veta = pow(abs(sin(atan(vO.z, vO.x)*7.0 + vO.y*9.0 - uT*3.2)), 14.0) * 0.5 + pow(abs(sin(atan(vO.z, vO.x)*5.0 - vO.y*13.0 + uT*2.1)), 18.0) * 0.4;
        float ang = acos(clamp(dot(vO, uDir), -1.0, 1.0));
        float onda = smoothstep(0.3, 0.0, abs(ang - uHit*3.3)) * (1.0 - uHit);
        float foco = smoothstep(0.9, 0.0, ang) * (1.0 - uHit) * (1.0 - uHit);
        vec3 col = mix(vec3(0.95,0.42,0.05), vec3(1.0,0.85,0.35), clamp(f + onda, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(f*0.62 + veta*0.16 + onda*0.85 + foco*0.5, 0.0, 1.0) * uA); }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 24), mat);
  mesh.scale.set(1, 1.12, 1); mesh.renderOrder = 6;
  return { mesh, uni, dispose() { mesh.geometry.dispose(); mat.dispose(); } };
}

export class LeafWardSkill extends Skill {
  static background = true;
  begin() { this.start(); return true; }
  build() {
    const d = this.def;
    return [
      { name: 'alzar', dur: d.rise, enter: this.enterRise, tick: (dt, k) => this.girar(dt, 0.6 + (d.radius - 0.6) * ease(k), 0.4 + 2.2 * ease(k), ease(k), 0) },
      { name: 'escudo', dur: Math.max(0.5, BUTTON_TIMES.escudo.act - d.rise), tick: (dt) => this.girar(dt, d.radius, 2.6, 1, 0) },
      { name: 'dispersar', dur: d.leave, enter: () => { this.open = false; this.g.onShieldBlock = null; this.sfx('shimmer'); }, tick: (dt, k) => this.girar(dt, d.radius + 1.6 * k, 2.6 + 2.5 * k, 1 - ease(k), 3.2 * k * k) },
    ];
  }
  enterRise() {
    const mob = navigator.maxTouchPoints > 0, p = this.p;
    this.storm = new LeafStorm(this.g.scene, { n: mob ? 240 : 420, spare: mob ? 140 : 240, height: 2.6 });
    // BARRERA: las mismas hojas apretadas en una pared alrededor de ella (solo se ve al recibir un golpe)
    const N = 150, mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7, emissive: 0x6a3000, emissiveIntensity: 0.6, transparent: true });
    const wall = new THREE.InstancedMesh(GEOS.autumn(), mat, N), o = new THREE.Object3D(), col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996, y = (i + 0.5) / N * 2.2, r = this.def.radius * (0.82 + 0.1 * Math.sin((y / 2.2) * Math.PI));
      o.position.set(Math.cos(a) * r, y + 0.1, Math.sin(a) * r); o.rotation.set(rnd(-0.5, 0.5), -a + Math.PI / 2, rnd(-1.4, 1.4)); o.scale.setScalar(rnd(0.11, 0.18)); o.updateMatrix();
      wall.setMatrixAt(i, o.matrix); wall.setColorAt(i, col.setHex(COLORS.autumn[i % 4]));
    }
    wall.frustumCulled = false; wall.visible = false; this.g.scene.add(wall);
    this.wall = wall; this.hard = 0; this.open = true;
    const storm = this.storm, scene = this.g.scene;
    // ENVOLVENTE y dos CINTURONES de hojas inclinados que giran en sentidos opuestos: capas y profundidad
    const dome = leafDome(this.def.radius * 0.96);
    scene.add(dome.mesh);
    const rings = [[1, 0.34], [-1, -0.42]].map(([dir, tilt]) => {
      const M = mob ? 34 : 56, rm = mat.clone(), ring = new THREE.InstancedMesh(wall.geometry, rm, M);
      for (let i = 0; i < M; i++) {
        const a = (i / M) * TAU, r = this.def.radius * rnd(0.98, 1.12);
        o.position.set(Math.cos(a) * r, rnd(-0.14, 0.14), Math.sin(a) * r); o.rotation.set(rnd(-0.6, 0.6), -a, rnd(-0.6, 0.6)); o.scale.setScalar(rnd(0.07, 0.13)); o.updateMatrix();
        ring.setMatrixAt(i, o.matrix); ring.setColorAt(i, col.setHex(COLORS.autumn[(i + (dir > 0 ? 0 : 2)) % 4]));
      }
      const pivot = new THREE.Group(); pivot.add(ring); pivot.rotation.z = tilt; ring.frustumCulled = false; scene.add(pivot);
      return { pivot, ring, mat: rm, dir };
    });
    this.dome = dome; this.rings = rings; this.domeT = 0;
    // REMOLINO DE HOJAS EN EL SUELO: brazos en espiral rojos, naranjas y dorados con hojas que giran hacia ella
    this.swirl = new GroundSwirl(scene, p.pos.x, p.pos.z, { r: this.def.radius * 1.25, colors: [0x7a2410, 0xe8661a, 0xffd25a], flow: -1, spin: 1, arms: 3, shape: 'leaf', n: 70, rise: 0.9, strength: 0.9 });
    this.track({ kill: () => this.swirl.dispose() });
    this.track({ kill: () => {
      storm.dispose(); scene.remove(wall, dome.mesh); dome.dispose();
      for (const R of rings) { scene.remove(R.pivot); R.mat.dispose(); R.ring.dispose(); }
      wall.geometry.dispose(); mat.dispose(); wall.dispose();
    } });
    this.g.onShieldBlock = (from) => this.golpe(from);
    this.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: this.def.radius * 1.3, dur: 0.6, color: 0xffb040 });
    this.sfx('wind'); audio.whoosh();
  }
  // golpe recibido o proyectil desviado: las hojas se compactan, estallan hacia el atacante y regresan
  golpe(from) {
    if (!this.open || this.hard > 0.25) return;
    this.hard = 0.45;
    const p = this.p, c = p.pos;
    let dx = from ? from.x - c.x : rnd(-1, 1), dz = from ? from.z - c.z : rnd(-1, 1);
    const l = Math.hypot(dx, dz) || 1, x = c.x + (dx / l) * this.def.radius, z = c.z + (dz / l) * this.def.radius;
    this.storm.burst(x, c.y + 1, z, 34, 0.9);
    this.dome.uni.uDir.value.set(dx / l, 0.05, dz / l).normalize(); this.dome.uni.uHit.value = 0; // onda desde el impacto
    for (let i = 0; i < 14; i++) { const ox = x + rnd(-0.8, 0.8), oy = c.y + rnd(0.3, 2), oz = z + rnd(-0.8, 0.8); this.g.fx.spark.emit(ox, oy, oz, (c.x - ox) * 3.2, (c.y + 1 - oy) * 3.2, (c.z - oz) * 3.2, 0.3, 0.09, 0.02, 0xffe08a, 0xff8a20, 0.9, 0, 0, 1); } // ABSORCIÓN
    this.vfx.orb(V(x, c.y + 1, z), { r: 0.45, color: 0xffd86a, life: 0.25 });
    for (let i = 0; i < 12; i++) this.g.fx.sparkle(x + rnd(-0.5, 0.5), c.y + rnd(0.3, 1.8), z + rnd(-0.5, 0.5), 0xffd86a, 1.1);
    this.shake(0.08); this.sfx('stick');
  }
  girar(dt, r, h, k, sube) {
    const p = this.p, c = V(p.pos.x, p.pos.y + sube, p.pos.z);
    this.hard = Math.max(0, (this.hard || 0) - dt);
    const comp = clamp(this.hard / 0.3, 0, 1);
    this.storm.update(dt, c, { r: r * (1 - 0.12 * comp), h: h * (1 - 0.1 * comp), k: k * (1 - 0.35 * comp) });
    for (const m of this.storm.cores) m.material.opacity *= 0.45; // el embudo, tenue: Kyra se sigue viendo
    this.swirl.moveTo(p.pos.x, p.pos.z); this.swirl.update(dt, clamp(k * 1.3, 0, 1), clamp(r / this.def.radius, 0.2, 1.3));
    const U = this.dome.uni, grow = 1 + sube * 0.18;
    U.uT.value += dt; U.uA.value = k; U.uHit.value = Math.min(1, U.uHit.value + dt * 2.2);
    this.dome.mesh.position.set(c.x, c.y + p.H * 0.5, c.z);
    this.dome.mesh.scale.set(grow * (1 - 0.08 * comp), grow * 1.12, grow * (1 - 0.08 * comp));
    for (const R of this.rings) {
      R.pivot.position.set(c.x, c.y + p.H * (0.5 + R.dir * 0.12) + sube * 0.3 * R.dir, c.z);
      R.ring.rotation.y += dt * R.dir * (2.4 + comp * 4);
      R.pivot.scale.setScalar(Math.max(0.01, (0.35 + 0.65 * k) * (1 + sube * 0.3) * (1 - 0.1 * comp)));
      R.mat.opacity = Math.min(1, k * 1.4);
    }
    this.wall.visible = comp > 0.01;
    this.wall.position.set(p.pos.x, p.pos.y, p.pos.z); this.wall.rotation.y += dt * 2.5;
    this.wall.material.opacity = comp; this.wall.scale.setScalar(1 + 0.25 * (1 - comp));
    if (this.open) {
      const n = this.combat.projectiles.filter((q) => q.owner === 'boss' && !q.dead && Math.hypot(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < this.def.radius + 0.4);
      if (n.length) this.golpe(n[0].pos);
      this.combat.deflect(p.pos.x, p.pos.z, this.def.radius);
    }
    if (Math.random() < 0.5 * k) { const a = rnd(0, TAU), rr = r * rnd(0.5, 1); this.g.fx.sparkle(c.x + Math.cos(a) * rr, c.y + rnd(0.2, h), c.z + Math.sin(a) * rr, 0xffd86a, 0.8); }
  }
  cleanup() { this.g.onShieldBlock = null; }
}

export function especiales(S, base) {
  return { blinkonda: blinkOnda(base.BlinkSkill), fusion: fusionColas(base.Skill), atrapacola: atrapaCola(base.Skill), vueloarena: vueloArena(base.FlightSkill) };
}
