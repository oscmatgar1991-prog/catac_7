import * as THREE from 'three';
import { crearXochi } from './xochi_modelo.js';
import { IS_TOUCH } from './platform.js';

/* ======================================================================
   XOCHI · la ajolote guía  (modelo propio con esqueleto y animaciones: src/xochi_modelo.js, diseño de la imagen de referencia)
   El modelo tiene esqueleto y AnimationClips reales (idle, fly, hover, perch, sit, talk, celebrate, react, wave, takeoff, land…), que se mezclan
   con AnimationMixer; encima, el desplazamiento por el mundo es procedural:
   · es una criatura diminuta (≈ 28 % de la altura del héroe): vuela hasta él, se POSA en su hombro, se SIENTA en su mano o
     se acerca a su cara, siguiendo los huesos del héroe (clavícula, mano, cabeza), así que se adapta a cada héroe y a sus
     animaciones sin atravesarlo; el vuelo usa un muelle amortiguado, y despega y aterriza con su propio gesto;
   · flota con un vaivén suave y se inclina como si nadara en el aire;
   · las branquias, la aleta y la cola ondean con sus propios huesos; la mandíbula y los parpadeos se mueven por código al hablar;
   · gestos (saludo, saltito, giro, asentir, negar, señalar, temblor…) que el guía combina con cada frase;
   · aparece y desaparece con un remolino de burbujas mágicas.
   No cuenta con luces propias ni sombras: un solo modelo ligero (~27 000 triángulos, ~25 dibujos) y un destello aditivo.
   ====================================================================== */
export const NOMBRE = 'Xochi';
const K_ALTURA = IS_TOUCH ? 0.58 : 0.5;          // ancho de Xochi respecto a la altura del héroe (1,8 m → 0,72 m con las branquias abiertas: cabe en una mano, pero se ven sus gestos)
const ROSA = 0xff9ad5, CIAN = 0x7ee8ff;

const ease = (u) => u * u * (3 - 2 * u);
const back = (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

// gestos: cada uno devuelve el desplazamiento de la pose en u (0..1)
const GESTOS = {
  saludo: { dur: 1.1, f: (u) => ({ roll: Math.sin(u * Math.PI * 6) * 0.35 * (1 - u), y: Math.sin(u * Math.PI) * 0.1, yaw: Math.sin(u * Math.PI * 2) * 0.35 }) },
  salto: { dur: 0.7, f: (u) => ({ y: Math.sin(u * Math.PI) * 0.32, sy: 1 + Math.sin(u * Math.PI * 2 + 0.5) * 0.16, sx: 1 - Math.sin(u * Math.PI * 2 + 0.5) * 0.09 }) },
  giro: { dur: 0.9, f: (u) => ({ yaw: ease(u) * Math.PI * 2, y: Math.sin(u * Math.PI) * 0.16, roll: Math.sin(u * Math.PI) * 0.25 }) },
  asentir: { dur: 0.55, f: (u) => ({ pitch: Math.sin(u * Math.PI * 2) * 0.22, y: -Math.sin(u * Math.PI * 2) * 0.03 }) },
  negar: { dur: 0.7, f: (u) => ({ yaw: Math.sin(u * Math.PI * 4) * 0.4 * (1 - u) }) },
  alegria: { dur: 1.5, f: (u) => ({ y: Math.abs(Math.sin(u * Math.PI * 3)) * 0.3, yaw: ease(u) * Math.PI * 4, roll: Math.sin(u * Math.PI * 6) * 0.2, sy: 1 + Math.sin(u * Math.PI * 6) * 0.08 }) },
  sorpresa: { dur: 0.9, f: (u) => ({ y: Math.sin(Math.min(1, u * 2) * Math.PI) * 0.22, pitch: -0.3 * Math.sin(u * Math.PI), sy: 1 + Math.sin(u * Math.PI) * 0.2, sx: 1 - Math.sin(u * Math.PI) * 0.12 }) },
  duda: { dur: 1.1, f: (u) => ({ roll: Math.sin(u * Math.PI) * 0.5, pitch: Math.sin(u * Math.PI) * 0.12 }) },
  temblor: { dur: 0.6, f: (u) => ({ roll: Math.sin(u * 60) * 0.08 * (1 - u), x: Math.sin(u * 55) * 0.02 * (1 - u) }) },
  aterrizar: { dur: 0.45, f: (u) => ({ sy: 1 - Math.sin(u * Math.PI) * 0.2, sx: 1 + Math.sin(u * Math.PI) * 0.12, y: -Math.sin(u * Math.PI) * 0.03 }) },
  despegar: { dur: 0.5, f: (u) => ({ sy: u < 0.4 ? 1 - Math.sin(u / 0.4 * Math.PI) * 0.18 : 1 + Math.sin((u - 0.4) / 0.6 * Math.PI) * 0.12, y: u < 0.4 ? 0 : Math.sin((u - 0.4) / 0.6 * Math.PI) * 0.08 }) },
  senalar: { dur: 1.2, f: (u) => ({ pitch: -0.12 * Math.sin(u * Math.PI), y: Math.sin(u * Math.PI * 2) * 0.05, sy: 1 + Math.sin(u * Math.PI) * 0.06 }) },
  bostezo: { dur: 1.8, f: (u) => ({ pitch: -0.3 * Math.sin(u * Math.PI), sy: 1 + Math.sin(u * Math.PI) * 0.14, sx: 1 - Math.sin(u * Math.PI) * 0.06 }) },
};

let glowTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,190,235,.9)'); g.addColorStop(0.45, 'rgba(160,230,255,.28)'); g.addColorStop(1, 'rgba(160,230,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export class Xochi {
  constructor(game) {
    this.g = game;
    this.root = new THREE.Group();   // posición en el mundo
    this.body = new THREE.Group();   // movimiento y gestos
    this.root.add(this.body);
    this.root.visible = false;
    this.model = null;
    this.loading = null;
    this.estado = 'ausente';         // ausente · entrando · presente · saliendo
    this.modo = 'hombro';            // dónde quiere estar: hombro · mano · cara · flota · fuera
    this.lado = -1;                  // hombro izquierdo (-1) o derecho (1) del héroe
    this.t = 0; this.k = 0; this.gestos = []; this.pulso = 0; this.energia = 1;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.goal = new THREE.Vector3();
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.cr = new THREE.Vector3(); this.cf = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.posada = false; this.vuelo = 0; this.fxT = 0; this.yaw = 0; this.escala = 0.5;
    this.hPrev = new THREE.Vector3(); this.hVel = new THREE.Vector3(); this.aceleracion = new THREE.Vector3();
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    g.scale.setScalar(1.5); g.renderOrder = 8;
    this.halo = g; this.body.add(g);
  }

  // construye el modelo con su esqueleto y sus animaciones (una sola vez; se reutiliza entre mundos)
  cargar() {
    if (this.model) return Promise.resolve(true);
    try {
      const m = crearXochi();
      this.model = m; this.body.add(m.root);
      this.mixer = new THREE.AnimationMixer(m.root);
      this.acc = {};
      for (const [n, c] of Object.entries(m.clips)) { const a = this.mixer.clipAction(c); a.setLoop(c.userData.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !c.userData.loop; this.acc[n] = a; }
      this.base = null; this.unica = null; this.unicaHasta = 0; this.hablaT = 0; this.parpT = 2 + Math.random() * 2; this.parp = 0;
      this.aroOp = m.aros.map((o) => o.material.opacity);
      this.jugar('hover', 0);
      return Promise.resolve(true);
    } catch (e) { console.warn('[Xochi]', e); return Promise.resolve(false); }
  }
  // mezcla suave entre animaciones (fundido); las de una sola vez vuelven solas a la base
  jugar(n, fade = 0.25) {
    const a = this.acc && this.acc[n]; if (!a || this.base === n) return;
    const prev = this.base && this.acc[this.base];
    a.reset().setEffectiveWeight(1).play(); if (prev) prev.crossFadeTo(a, fade, false); this.base = n;
  }
  una(n, dur) { // animación puntual (saludo, sorpresa, salto, aterrizaje, despegue…)
    if (!this.acc || !this.acc[n]) return;
    this.unica = n; this.unicaHasta = this.t + dur; this.base = null; this.jugar(n, 0.12);
  }

  montar(scene) {
    if (this.root.parent !== scene) { if (this.root.parent) this.root.parent.remove(this.root); scene.add(this.root); }
  }
  desmontar() {
    if (this.root.parent) this.root.parent.remove(this.root);
    this.estado = 'ausente'; this.root.visible = false; this.gestos.length = 0; this.posada = false;
  }
  get visible() { return this.estado !== 'ausente'; }

  // ---------- huesos del héroe: dónde están sus hombros, manos y cabeza ----------
  hueso(hero, nombre) {
    const m = hero && hero.model, b = m && m.bones && m.bones[nombre];
    if (!b) return null;
    b.updateWorldMatrix(true, false);              // sin retraso de un fotograma (el héroe se mueve rápido)
    return b.getWorldPosition(this.tmp2);
  }
  // punto de la cámara «derecha» y «adelante» (sobre el suelo)
  ejes(cam) {
    cam.getWorldDirection(this.cf); this.cf.y = 0;
    if (this.cf.lengthSq() < 1e-4) this.cf.set(0, 0, 1);
    this.cf.normalize();
    this.cr.set(-this.cf.z, 0, this.cf.x);        // derecha de la cámara
  }
  // objetivo según el modo; devuelve false si no hay huesos (entonces usa medidas aproximadas)
  objetivo(hero, cam, out) {
    const H = hero.H, S = this.escala, lado = this.lado, p = hero.pos;
    const L = lado < 0 ? 'L' : 'R';
    const roca = (n) => { const q = this.hueso(hero, n); return q ? out.copy(q) : null; };
    switch (this.modo) {
      case 'hombro': {  // sobre el hombro, con la barriga apoyada en la parte alta de la clavícula
        const b = roca(`upper_arm_${L}`) || roca(`clavicle_${L}`);
        if (b) return out.addScaledVector(this.up, S * 0.2 + H * 0.045).addScaledVector(this.cr, lado * H * 0.09).addScaledVector(this.cf, -H * 0.08);
        return out.set(p.x, p.y + H * 0.82 + S * 0.2, p.z).addScaledVector(this.cr, lado * H * 0.2);
      }
      case 'mano': {    // sentada en la palma
        const b = roca(`hand_${L}`);
        if (b) return out.addScaledVector(this.up, S * 0.2).addScaledVector(this.cr, lado * H * 0.12).addScaledVector(this.cf, -H * 0.1);
        return out.set(p.x, p.y + H * 0.45, p.z).addScaledVector(this.cr, lado * H * 0.3);
      }
      case 'cara': {    // a un lado de la cabeza, hacia la cámara, para llamar su atención
        const b = roca('head') || roca('neck');
        const y0 = b ? out.y : p.y + H * 0.9;
        if (!b) out.set(p.x, y0, p.z);
        this.tmp.copy(cam.position).sub(out); this.tmp.y = 0; this.tmp.normalize();
        return out.addScaledVector(this.tmp, H * 0.3).addScaledVector(this.cr, lado * H * 0.2).addScaledVector(this.up, H * 0.1);
      }
      case 'fuera': {   // se marcha hacia arriba y hacia el lado
        return out.copy(this.pos).addScaledVector(this.up, 2.2).addScaledVector(this.cr, lado * 1.4);
      }
      default: {        // flota a su lado, a la altura del pecho
        out.set(p.x, p.y + H * 0.92, p.z);
        return out.addScaledVector(this.cr, lado * H * 0.55).addScaledVector(this.cf, -H * 0.05);
      }
    }
  }

  // aparece con un remolino de burbujas, junto al héroe
  aparecer(hero, cam) {
    if (this.estado === 'presente' || this.estado === 'entrando') return;
    this.ejes(cam); this.escala = THREE.MathUtils.clamp(hero.H * K_ALTURA, 0.55, 1.0);
    this.estado = 'entrando'; this.t = 0; this.k = 0; this.posada = false; this.vuelo = 1; this.unica = null; this.base = null; this.hablaT = 0;
    this.root.visible = true;
    const p = hero.pos;     // nace en el aire, a un lado, un poco por delante de la cámara
    this.pos.set(p.x, p.y + hero.H * 1.15, p.z).addScaledVector(this.cr, this.lado * hero.H * 0.9).addScaledVector(this.cf, -hero.H * 0.25);
    this.vel.set(0, 0, 0);
    this.root.position.copy(this.pos);
    this.magia(true);
  }
  desaparecer() {
    if (this.estado === 'ausente' || this.estado === 'saliendo') return;
    this.estado = 'saliendo'; this.t = 0; this.modo = 'fuera'; this.posada = false;
    this.gesto('despegar');
    this.magia(false);
  }
  magia(entra) {
    const f = this.g.fx, vfx = this.g.vfx, p = this.pos;
    if (vfx) vfx.ring(p.x, p.y, p.z, { r0: 0.05, r1: 0.7, dur: 0.5, color: entra ? ROSA : CIAN, opacity: 0.6 });
    if (f) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; f.sparkle(p.x + Math.cos(a) * 0.3, p.y + (i % 4) * 0.08, p.z + Math.sin(a) * 0.3, i % 2 ? ROSA : CIAN, entra ? 0.9 : 1.6); }
  }
  ir(modo) { if (this.modo === modo) return; if (this.posada) { this.gesto('despegar'); this.posada = false; this.despegue = this.t; } this.modo = modo; }

  gesto(nombre) {
    const d = GESTOS[nombre]; if (!d) return;
    if (this.gestos.length > 3) this.gestos.shift();
    this.gestos.push({ d, t: 0 });
    const C = { saludo: ['wave', 1.2], sorpresa: ['react', 0.8], alegria: ['celebrate', 1.6], salto: ['jump', 0.8], aterrizar: ['land', 0.5], despegar: ['takeoff', 0.6], duda: ['react', 0.8] }[nombre];
    if (C) this.una(C[0], C[1]);
  }
  habla() { this.pulso = 1; this.hablaT = 0.45; }          // una «sílaba»: el cuerpo late un poco
  alegre(on) { this.energia = on ? 2.2 : 1; }

  // elige la animación según lo que hace (posada, volando, celebrando…), la mezcla y mueve boca y ojos
  animar(dt, hero) {
    if (!this.mixer) return;
    const vel = this.vel.length();
    if (this.unica && this.t >= this.unicaHasta) { this.unica = null; this.base = null; }
    if (!this.unica) {
      let n = 'hover';
      if (this.estado === 'saliendo') n = 'fly';
      else if (this.energia > 1.5) n = 'celebrate';
      else if (this.posada) n = this.modo === 'mano' ? 'sit' : 'perch';
      else if (vel > 1.1 || this.estado === 'entrando') n = 'fly';
      this.jugar(n, this.posada ? 0.2 : 0.3);
    }
    // charla: la animación 'talk' (cabeza, gesto del brazo) se superpone mientras habla
    this.hablaT = Math.max(0, this.hablaT - dt);
    const hw = this.acc.talk; const objetivo = this.hablaT > 0 ? 0.75 : 0;
    if (!hw.isRunning()) hw.reset().play();
    hw.setEffectiveWeight(hw.getEffectiveWeight() + (objetivo - hw.getEffectiveWeight()) * Math.min(1, dt * 10));
    this.mixer.update(dt);
    const m = this.model;
    // boca: sonrisa suave; al hablar se abre y se cierra con cada sílaba
    const abre = this.hablaT > 0 ? 0.5 + 0.5 * Math.sin(this.t * 32) : 0;
    m.jaw.scale.y += ((0.62 + abre * 0.95 + this.pulso * 0.4) - m.jaw.scale.y) * Math.min(1, dt * 24);
    // parpadeo
    this.parpT -= dt; if (this.parpT <= 0) { this.parp = 0.14; this.parpT = 2.5 + Math.random() * 3; }
    this.parp = Math.max(0, this.parp - dt); const cierra = this.parp > 0 ? Math.sin((this.parp / 0.14) * Math.PI) : 0;
    m.eyeL.scale.y *= 1 - cierra * 0.9; m.eyeR.scale.y *= 1 - cierra * 0.9;
    // el anillo mágico se encoge y se atenúa cuando está posada (para no atravesar al héroe)
    const k = this.posada ? 0.5 : 1; this.aroK = (this.aroK ?? 1) + (k - (this.aroK ?? 1)) * Math.min(1, dt * 6);
    m.aros.forEach((o, i) => { o.material.opacity = this.aroOp[i] * (0.4 + 0.6 * this.aroK); });
    m.bones.ring.scale.setScalar(this.aroK);
  }

  // hero = { pos, H, model, speed, facing }
  update(dt, cam, hero) {
    if (this.estado === 'ausente') return;
    this.t += dt;
    dt = Math.min(dt, 0.05);
    this.ejes(cam);
    // aceleración del héroe (para el equilibrio sobre el hombro)
    this.tmp.copy(hero.pos).sub(this.hPrev).divideScalar(Math.max(dt, 1e-3)); this.hPrev.copy(hero.pos);
    this.aceleracion.copy(this.tmp).sub(this.hVel).divideScalar(Math.max(dt, 1e-3)); this.hVel.copy(this.tmp);
    this.animar(dt, hero);
    this.escala += (THREE.MathUtils.clamp(hero.H * K_ALTURA, 0.55, 1.0) - this.escala) * Math.min(1, dt * 4);
    // a la mano solo se baja si el héroe está quieto (si corre, se va al hombro)
    const modo = this.modo === 'mano' && hero.speed > 1.2 ? 'hombro' : this.modo;
    const antes = this.modo; this.modo = modo;
    const meta = this.objetivo(hero, cam, this.goal);
    this.modo = antes;
    // vuelo: muelle amortiguado hacia el objetivo (con un poco de rebote); posada = pegada al hueso
    const d = this.pos.distanceTo(meta);
    const apoyo = modo === 'hombro' || modo === 'mano';
    if (apoyo && d < 0.07 && this.vel.length() < 1.6 && this.estado !== 'saliendo') {
      if (!this.posada) { this.posada = true; this.gesto('aterrizar'); this.aterrizo = this.t; const f = this.g.fx; if (f) for (let i = 0; i < 6; i++) f.sparkle(this.pos.x, this.pos.y - 0.1, this.pos.z, i % 2 ? ROSA : CIAN, 0.8); }
    }
    if (this.posada && !apoyo) this.posada = false;
    if (this.posada) { this.pos.copy(meta); this.vel.set(0, 0, 0); }
    else {
      const rig = modo === 'fuera' ? 9 : 75, am = modo === 'fuera' ? 4 : 13;
      this.tmp.copy(meta).sub(this.pos).multiplyScalar(rig);
      this.vel.addScaledVector(this.tmp, dt).multiplyScalar(Math.max(0, 1 - am * dt));
      // si el héroe corre, la sigue sin quedarse atrás
      if (hero.speed > 3 && d > 1.2) this.pos.addScaledVector(this.tmp.copy(meta).sub(this.pos), Math.min(1, dt * 4));
      this.pos.addScaledVector(this.vel, dt);
    }
    this.vuelo = this.posada ? Math.max(0, this.vuelo - dt * 4) : Math.min(1, this.vuelo + dt * 5);
    this.root.position.copy(this.pos);
    // aparición / desaparición
    if (this.estado === 'entrando') { this.k = Math.min(1, this.t / 0.6); if (this.k >= 1) this.estado = 'presente'; }
    else if (this.estado === 'saliendo') { this.k = Math.max(0, 1 - this.t / 1.1); if (this.k <= 0) { this.estado = 'ausente'; this.root.visible = false; return; } }
    const kk = this.estado === 'saliendo' ? ease(this.k) : back(this.k);
    // pose: balanceo sobre el hombro, o inclinación de vuelo
    let y = this.posada ? Math.sin(this.t * 2.2) * 0.008 : Math.sin(this.t * 4.5) * 0.04 * this.vuelo + Math.sin(this.t * 2.2) * 0.03;
    const ax = THREE.MathUtils.clamp(this.aceleracion.dot(this.cr) * 0.012, -0.25, 0.25), af = THREE.MathUtils.clamp(this.aceleracion.dot(this.cf) * 0.01, -0.2, 0.2);
    let roll = Math.sin(this.t * 1.4) * (this.posada ? 0.04 : 0.07) - (this.posada ? ax : 0);
    let pitch = Math.sin(this.t * 1.9) * 0.04 + (this.posada ? -af : 0);
    if (!this.posada) { roll -= THREE.MathUtils.clamp(this.vel.dot(this.cr) * 0.07, -0.35, 0.35); pitch += THREE.MathUtils.clamp(this.vel.dot(this.cf) * 0.06, -0.3, 0.3); }
    let yaw = 0, sx = 1, sy = this.posada ? 0.94 + Math.sin(this.t * 3.1) * 0.02 : 1 + Math.sin(this.t * 3.1) * 0.025, px = 0;
    for (let i = this.gestos.length - 1; i >= 0; i--) {
      const q = this.gestos[i]; q.t += dt;
      const u = q.t / q.d.dur;
      if (u >= 1) { this.gestos.splice(i, 1); continue; }
      const r = q.d.f(u);
      y += r.y || 0; roll += r.roll || 0; pitch += r.pitch || 0; yaw += r.yaw || 0; px += r.x || 0;
      sx *= r.sx || 1; sy *= r.sy || 1;
    }
    this.pulso = Math.max(0, this.pulso - dt * 7);
    sy *= 1 + this.pulso * 0.07; sx *= 1 - this.pulso * 0.035; pitch += this.pulso * 0.05;
    if (this.estado === 'entrando') yaw += (1 - this.k) * 5.5;   // llega girando
    if (this.estado === 'saliendo') yaw += (1 - this.k) * 6;
    // de cara a la cámara (se ven sus gestos), girada hacia el héroe: en el hombro izquierdo mira a su derecha y al revés
    const cx = cam.position.x - this.pos.x, cz = cam.position.z - this.pos.z;
    const base = Math.atan2(cx, cz) + (this.posada ? -this.lado * 0.7 : -this.lado * 0.25);
    this.yaw += (((base - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * (this.posada ? 8 : 5));
    this.root.rotation.y = this.yaw + yaw;
    this.body.position.set(px, y, 0);
    this.body.rotation.set(pitch, 0, roll);
    const E = this.escala * kk;
    this.body.scale.set(E * sx, E * sy, E * sx);
    this.halo.material.opacity = (0.3 + 0.12 * Math.sin(this.t * 2.5)) * Math.min(1, this.k);
    // estela mágica discreta (más en vuelo)
    this.fxT -= dt;
    if (this.fxT <= 0 && this.estado !== 'saliendo' && this.g.fx) {
      this.fxT = (this.vuelo > 0.3 ? 0.07 : 0.3) / Math.max(1, this.energia);
      this.g.fx.sparkle(this.pos.x + (Math.random() - 0.5) * 0.3, this.pos.y - 0.08 + Math.random() * 0.12, this.pos.z + (Math.random() - 0.5) * 0.3, Math.random() < 0.5 ? ROSA : CIAN, 0.5);
    }
  }
}
