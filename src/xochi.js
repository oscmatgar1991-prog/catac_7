import * as THREE from 'three';
import { crearXochi } from './xochi_modelo.js';
import { IS_TOUCH } from './platform.js';
import { XochiAura } from './xochi_aura.js';

/* ======================================================================
   XOCHI · la ajolote guía  (modelo AXO.GLB del usuario, aligerado, con esqueleto y animaciones creados en src/xochi_modelo.js)
   El modelo tiene esqueleto y AnimationClips reales (hover, fly, point, talk, celebrate, react, wave, takeoff, land…), que se mezclan
   con AnimationMixer; encima, el desplazamiento por el mundo es procedural:
   · es una COMPAÑERA flotante: se queda a un lado del héroe (visto desde la cámara), algo elevada y un poco por detrás, con una deriva
     lenta e irregular; nunca se coloca delante tapando su cuerpo, su cara o lo que tiene delante (se comprueba en pantalla cada fotograma);
   · si el héroe corre, salta o cambia de dirección, se abre, sube o pasa al otro lado; de vez en cuando se acerca un momento a llamar la
     atención y vuelve; para señalar un botón de la pantalla se coloca a su lado interior, sin taparlo, y lo indica con el brazo y la mirada;
   · el vuelo usa un muelle amortiguado y se inclina como si nadara en el aire;
   · las branquias, la aleta y la cola ondean con sus propios huesos; la mandíbula y los parpadeos se mueven por código al hablar;
   · gestos (saludo, saltito, giro, asentir, negar, señalar, temblor…) que el guía combina con cada frase;
   · aparece y desaparece con un remolino de burbujas mágicas.
   No cuenta con luces propias ni sombras: un solo modelo ligero (~27 000 triángulos, ~25 dibujos) y un destello aditivo.
   ====================================================================== */
export const NOMBRE = 'Emra';
const K_ALTURA = IS_TOUCH ? 0.66 : 0.58;          // ancho de Xochi respecto a la altura del héroe (1,8 m → 0,72 m con las branquias abiertas: cabe en una mano, pero se ven sus gestos)
const ROSA = 0xff9ad5, CIAN = 0x7ee8ff;

const ease = (u) => u * u * (3 - 2 * u);
const back = (u) => { const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };

// gestos: cada uno devuelve el desplazamiento de la pose en u (0..1)
const GESTOS = {
  saludo: { dur: 1.1, f: (u) => ({ roll: Math.sin(u * Math.PI * 6) * 0.35 * (1 - u), y: Math.sin(u * Math.PI) * 0.1, yaw: Math.sin(u * Math.PI * 2) * 0.35 }) },
  despedida: { dur: 0.9, f: (u) => ({ y: Math.sin(u * Math.PI) * 0.05, roll: Math.sin(u * Math.PI * 5) * 0.06 * (1 - u) }) },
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
    this.modo = 'flota';             // flota (compañera, a un lado y algo elevada) · cara (se acerca un momento) · ui (junto a un botón) · fuera
    this.lado = -1;                  // hombro izquierdo (-1) o derecho (1) del héroe
    this.t = 0; this.k = 0; this.gestos = []; this.pulso = 0; this.energia = 1;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.goal = new THREE.Vector3();
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.cr = new THREE.Vector3(); this.cf = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.posada = false; this.despeje = 0; this.ladoT = -99; this.visitaHasta = -1; this.dialogo = false; this.foco = null; this.mira = new THREE.Vector3();
    this.hp3 = new THREE.Vector3(); this.v1 = new THREE.Vector3(); this.v2 = new THREE.Vector3(); this.s1 = new THREE.Vector3(); this.s2 = new THREE.Vector3(); this.s3 = new THREE.Vector3();
    this.vuelo = 0; this.fxT = 0; this.yaw = 0; this.escala = 0.5;
    this.hPrev = new THREE.Vector3(); this.hVel = new THREE.Vector3(); this.aceleracion = new THREE.Vector3();
    const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
    g.scale.setScalar(1.5); g.renderOrder = 8;
    this.halo = g; this.body.add(g);
    this.aura = new XochiAura();      // aura mágica: efecto aparte que solo sigue su posición
  }

  // carga AXO.GLB (copia aligerada), le crea el esqueleto y las animaciones (una sola vez; se reutiliza entre mundos)
  cargar() {
    if (this.model) return Promise.resolve(true);
    if (this.loading) return this.loading;
    this.loading = crearXochi().then((m) => {
      this.model = m; this.body.add(m.root);
      this.mixer = new THREE.AnimationMixer(m.root);
      this.acc = {};
      for (const [n, c] of Object.entries(m.clips)) { const a = this.mixer.clipAction(c); a.setLoop(c.userData.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !c.userData.loop; this.acc[n] = a; }
      this.base = null; this.unica = null; this.unicaHasta = 0; this.hablaT = 0; this.parpT = 2 + Math.random() * 2; this.parp = 0;
      this.aroOp = m.aros.map((o) => o.material.opacity);
      this.jugar('hover', 0);
      return true;
    }).catch((e) => { console.warn('[Xochi]', e); this.loading = null; return false; });
    return this.loading;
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
    if (this.aura.group.parent !== scene) scene.add(this.aura.group);
  }
  desmontar() {
    if (this.root.parent) this.root.parent.remove(this.root);
    if (this.aura.group.parent) this.aura.group.parent.remove(this.aura.group);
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
  // proyecta un punto del mundo a píxeles de pantalla; devuelve la profundidad (distancia delante de la cámara) en .z de `out`
  px(v, cam, out) {
    out.copy(v).applyMatrix4(cam.matrixWorldInverse); const prof = -out.z;
    out.applyMatrix4(cam.projectionMatrix); out.x = (out.x + 1) / 2 * innerWidth; out.y = (1 - out.y) / 2 * innerHeight; out.z = prof; return out;
  }
  /* DÓNDE SE QUEDA
     · flota: COMPAÑERA. A un lado del héroe (visto desde la cámara), por encima de su cabeza y un poco más atrás que él, con una
       deriva lenta e irregular (nunca una órbita). Si el héroe corre o salta se abre más y sube para dejar la vista libre.
     · cara: se acerca un momento (por un lado, hacia la cámara) para llamar la atención y luego vuelve a flotar.
     · ui: junto a un botón de la pantalla (al lado interior, sin taparlo) para señalarlo.
     Después de calcular el punto se comprueba en PANTALLA que no cae sobre la silueta del héroe ni entre la cámara y él. */
  objetivo(hero, cam, out) {
    const H = hero.H, S = this.escala, p = hero.pos, t = this.t, side = this.lado, d = this.despeje;
    const base = this.v1.set(p.x, p.y + H * 0.92, p.z);
    let modo = this.modo; if (modo === 'flota' && this.t < this.visitaHasta) modo = 'cara';
    switch (modo) {
      case 'ui': return this.objetivoUI(cam, out);
      case 'fuera': return out.copy(this.pos).addScaledVector(this.up, 2.2).addScaledVector(this.cr, side * 1.4);
      case 'cara': {
        this.tmp.copy(cam.position).sub(base); this.tmp.y = 0; this.tmp.normalize();
        out.copy(base).addScaledVector(this.cr, side * (H * 0.72 + S * 0.4)).addScaledVector(this.tmp, H * 0.35).addScaledVector(this.up, H * 0.14);
        break;
      }
      default: {
        const lat = (H * 0.66 + S * 0.35) * (1 + 0.4 * d) + Math.sin(t * 0.37) * H * 0.09 + Math.sin(t * 0.91 + 1.3) * H * 0.04;
        const alt = H * (0.34 + 0.14 * d) + Math.sin(t * 0.53 + 2) * H * 0.07 + Math.sin(t * 1.3) * H * 0.025;
        const fon = H * (0.14 + 0.25 * d) + Math.sin(t * 0.29 + 4) * H * 0.1;   // + = más lejos de la cámara que el héroe
        out.copy(base).addScaledVector(this.cr, side * lat).addScaledVector(this.up, alt).addScaledVector(this.cf, fon);
      }
    }
    return this.enPantalla(cam, this.despejar(hero, cam, out), hero);
  }
  // comprobación en pantalla: fuera de la silueta del héroe (elipse cabeza-pies con margen) y no entre la cámara y él
  despejar(hero, cam, out) {
    const H = hero.H, p = hero.pos;
    const a = this.px(this.v2.set(p.x, p.y + H * 1.0, p.z), cam, this.s1), b = this.px(this.v2.set(p.x, p.y, p.z), cam, this.s2);
    const alto = Math.abs(a.y - b.y); if (!(alto > 4) || a.z <= 0.2) return out;
    const hh = alto * 0.58, hw = alto * 0.32, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, r = this.escala * 0.45 * alto / H;
    const dh = (a.z + b.z) / 2;
    for (let i = 0; i < 8; i++) {
      const g = this.px(out, cam, this.s3);
      const ex = (g.x - cx) / (hw + r * 1.1), ey = (g.y - cy) / (hh + r * 1.1);
      if (ex * ex + ey * ey >= 1) break;
      out.addScaledVector(this.cr, this.lado * H * 0.14).addScaledVector(this.up, H * 0.04);
      if (g.z < dh) out.addScaledVector(this.cf, H * 0.1);                 // si estaba por delante del héroe, se echa hacia atrás
    }
    return out;
  }
  // siempre dentro de la pantalla: si la cámara está muy cerca del héroe y el punto cae fuera (o detrás de la cámara), se acerca al borde visible
  enPantalla(cam, out, hero) {
    const W = innerWidth, Hh = innerHeight, g = this.px(out, cam, this.s3);
    const x0 = 64, x1 = W - 64, y0 = IS_TOUCH ? 128 : 150, y1 = Hh - 110;
    let x = g.x, y = g.y, prof = g.z; const dh = Math.max(1.5, cam.position.distanceTo(hero.pos) * 0.9);
    if (prof < 0.8) { x = this.lado > 0 ? x1 : x0; y = Hh * 0.4; prof = dh; }
    const cx = Math.min(x1, Math.max(x0, x)), cy = Math.min(y1, Math.max(y0, y));
    if (cx === x && cy === y && prof === g.z) return out;
    this.s3.set(cx / W * 2 - 1, 1 - cy / Hh * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    return out.copy(cam.position).addScaledVector(this.s3, Math.max(prof, dh));
  }
  // junto a un botón de la interfaz: en su lado interior (hacia el centro de la pantalla), nunca encima de él, de otros botones ni del héroe
  objetivoUI(cam, out) {
    const el = this.foco, W = innerWidth, Hh = innerHeight;
    const r = el && el.isConnected ? el.getBoundingClientRect() : null;
    if (!r || !r.width) { this.modo = 'flota'; return out.copy(this.pos); }
    if (!this.uiPos || this.t - this.uiT > 0.3) { this.uiT = this.t; this.uiPos = this.elegirUI(r, el, cam); }
    const [sx, sy] = this.uiPos, ex = r.left + r.width / 2, ey = r.top + r.height / 2;
    const hp = this.heroRef, hc = this.px(this.v2.set(hp.pos.x, hp.pos.y + hp.H * 0.5, hp.pos.z), cam, this.s1);
    const dist = cam.position.distanceTo(this.hp3.set(hp.pos.x, hp.pos.y + 1, hp.pos.z)) * 0.8;
    const rayo = (x, y) => this.s3.set(x / W * 2 - 1, 1 - y / Hh * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    out.copy(cam.position).addScaledVector(rayo(sx, sy), dist);
    this.mira.copy(cam.position).addScaledVector(rayo(ex, ey), dist);
    this.lado = hc.x < sx ? 1 : -1;            // la tarjeta de texto queda del lado contrario al héroe
    return out;
  }
  // prueba posiciones alrededor del botón (primero hacia el interior de la pantalla) y elige la primera libre
  elegirUI(r, el, cam) {
    const W = innerWidth, Hh = innerHeight, hp = this.heroRef, H = hp.H, p = hp.pos;
    const ex = r.left + r.width / 2, ey = r.top + r.height / 2, rx = IS_TOUCH ? 40 : 46;
    const a = this.px(this.v2.set(p.x, p.y + H, p.z), cam, this.s1), b = this.px(this.v2.set(p.x, p.y, p.z), cam, this.s2);
    const alto = Math.abs(a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
    const obs = [...document.querySelectorAll('#touch .tbtn, #skillbar .skill, .weaponchip, #weaponchip')].filter((e) => e !== el && !el.contains(e) && !e.contains(el)).map((e) => e.getBoundingClientRect()).filter((q) => q.width > 0 && q.height > 0);
    const tocaRect = (x, y, q) => { const dx = Math.max(q.left - x, 0, x - q.right), dy = Math.max(q.top - y, 0, y - q.bottom); return dx * dx + dy * dy < rx * rx; };
    const sep = Math.max(r.width, r.height) / 2 + (IS_TOUCH ? 74 : 88);
    const base = Math.atan2(Hh * 0.55 - ey, W / 2 - ex);
    let mejor = null, mejorS = 1e9;
    for (const rad of [sep, sep * 1.45]) for (let k = 0; k < 16; k++) {
      const da = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.42, ang = base + da;
      const x = Math.min(W - 64, Math.max(64, ex + Math.cos(ang) * rad)), y = Math.min(Hh - 70, Math.max(116, ey + Math.sin(ang) * rad));
      let sc = Math.abs(da) * 10 + (rad > sep ? 18 : 0);
      if (alto > 4) { const u = (x - cx) / (alto * 0.32 + rx), v = (y - cy) / (alto * 0.58 + rx); if (u * u + v * v < 1) sc += 500; }   // sobre el héroe
      for (const q of obs) if (tocaRect(x, y, q)) sc += 150;                                                                    // sobre otro botón
      if (Math.hypot(x - ex, y - ey) < Math.max(r.width, r.height) / 2 + rx * 0.8) sc += 300;                                   // sobre el propio botón
      if (sc < mejorS) { mejorS = sc; mejor = [x, y]; }
    }
    return mejor;
  }
  // una visita breve: se acerca por un lado, se hace notar y vuelve a su sitio
  visita(seg = 2.2, gesto = 'saludo') { if (this.estado !== 'presente' || this.modo !== 'flota') return; this.visitaHasta = this.t + seg; if (gesto) this.gesto(gesto); }
  // señala un elemento de la pantalla (botón, barra…) o deja de señalarlo
  senalar(el) { this.foco = el || null; this.uiPos = null; if (el) this.modo = 'ui'; else if (this.modo === 'ui') this.modo = 'flota'; }

  // aparece con un remolino de burbujas, junto al héroe
  aparecer(hero, cam) {
    if (this.estado === 'presente' || this.estado === 'entrando') return;
    this.ejes(cam); this.escala = THREE.MathUtils.clamp(hero.H * K_ALTURA, 0.6, 1.1);
    this.estado = 'entrando'; this.t = 0; this.k = 0; this.posada = false; this.vuelo = 1; this.despide = false; this.visitaHasta = -1; this.foco = null; this.despeje = 0; this.unica = null; this.base = null; this.hablaT = 0;
    this.root.visible = true;
    // se materializa justo donde va a quedarse (un poco más abajo y hacia el héroe) y sube mientras toma forma
    this.root.position.copy(this.pos); this.estado = 'entrando';
    this.objetivo(hero, cam, this.goal); this.pos.copy(this.goal).addScaledVector(this.up, -0.25).addScaledVector(this.cr, -this.lado * 0.2);
    this.vel.set(0, 0.6, 0);
    this.root.position.copy(this.pos);
    this.una('appear', 0.9);
    this.magia(true);
  }
  // despedida: se queda un momento diciendo adiós con la mano y una reverencia (0,9 s) y luego se deshace entre destellos mientras asciende
  desaparecer() {
    if (this.estado === 'ausente' || this.estado === 'saliendo') return;
    this.estado = 'saliendo'; this.t = 0; this.posada = false; this.despide = true; this.foco = null;
    if (this.modo === 'ui' || this.modo === 'cara') this.modo = 'flota';
    this.gesto('despedida'); this.una('bye', 0.9);
  }
  magia(entra) {
    const f = this.g.fx, vfx = this.g.vfx, p = this.pos;
    this.aura.burst(p, entra ? 'in' : 'out', this.escala);
    if (vfx) vfx.ring(p.x, p.y, p.z, { r0: 0.05, r1: 0.7, dur: 0.5, color: entra ? ROSA : CIAN, opacity: 0.6 });
    if (f) for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; f.sparkle(p.x + Math.cos(a) * 0.3, p.y + (i % 4) * 0.08, p.z + Math.sin(a) * 0.3, i % 2 ? ROSA : CIAN, entra ? 0.9 : 1.6); }
  }
  // 'hombro' y 'mano' (de la versión anterior) ahora son simplemente «compañera»
  ir(modo) { if (modo === 'hombro' || modo === 'mano') modo = 'flota'; if (this.modo === modo) return; if (modo !== 'ui') this.foco = null; this.modo = modo; }

  gesto(nombre) {
    const d = GESTOS[nombre]; if (!d) return;
    if (this.gestos.length > 3) this.gestos.shift();
    this.gestos.push({ d, t: 0 });
    const C = { saludo: ['wave', 1.2], sorpresa: ['react', 0.8], alegria: ['celebrate', 1.6], salto: ['jump', 0.8], aterrizar: ['land', 0.5], despegar: ['takeoff', 0.6], duda: ['react', 0.8] }[nombre];
    if (C && this.estado !== 'entrando') this.una(C[0], C[1]);   // mientras se materializa manda su propia animación
  }
  habla() { this.pulso = 1; this.hablaT = 0.45; }          // una «sílaba»: el cuerpo late un poco
  alegre(on) { if (on && this.energia < 1.5 && this.estado !== 'ausente') this.aura.burst(this.pos, 'fiesta', this.escala); this.energia = on ? 2.2 : 1; }

  // elige la animación según lo que hace (posada, volando, celebrando…), la mezcla y mueve boca y ojos
  animar(dt, hero) {
    if (!this.mixer) return;
    const vel = this.vel.length();
    if (this.unica && this.t >= this.unicaHasta) { this.unica = null; this.base = null; }
    if (!this.unica) {
      let n = 'hover';
      if (this.estado === 'saliendo') n = 'fly';
      else if (this.estado === 'entrando') n = 'appear';
      else if (this.energia > 1.5) n = 'celebrate';
      else if (this.modo === 'ui' && this.posada) n = 'point';
      else if (vel > 1.1 || this.estado === 'entrando') n = 'fly';
      this.jugar(n, 0.3);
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
    const k = 1; this.aroK = (this.aroK ?? 1) + (k - (this.aroK ?? 1)) * Math.min(1, dt * 6);
    m.aros.forEach((o, i) => { o.material.opacity = this.aroOp[i] * (0.4 + 0.6 * this.aroK); });
    m.bones.ring.scale.setScalar(this.aroK);
  }

  // hero = { pos, H, model, speed, facing }
  update(dt, cam, hero) {
    if (this.estado === 'ausente') { if (this.aura.group.visible) this.aura.update(dt, this.t, cam, this.pos, this.escala, 0, 0, true); return; }
    this.heroRef = hero; this.t += dt;
    dt = Math.min(dt, 0.05);
    this.ejes(cam);
    // velocidad y aceleración del héroe
    this.tmp.copy(hero.pos).sub(this.hPrev).divideScalar(Math.max(dt, 1e-3)); this.hPrev.copy(hero.pos);
    this.aceleracion.copy(this.tmp).sub(this.hVel).divideScalar(Math.max(dt, 1e-3)); this.hVel.copy(this.tmp);
    // despeje: si el héroe corre o salta, se abre y sube para dejarle la vista libre
    const veloz = Math.hypot(this.hVel.x, this.hVel.z), saltando = Math.abs(this.hVel.y) > 2.5 ? 0.6 : 0;
    const dest = Math.min(1, Math.max(Math.max(0, (veloz - 2.2) / 3.5), saltando)) * (this.dialogo ? 0.7 : 1);
    this.despeje += (dest - this.despeje) * Math.min(1, dt * 2);
    // si el héroe se desplaza hacia su lado, pasa al contrario (queda detrás de la marcha, nunca delante)
    const vl = this.hVel.dot(this.cr);
    if (this.modo === 'flota' && Math.abs(vl) > 2.4 && this.t - this.ladoT > (this.dialogo ? 6 : 3.5)) { const nl = vl > 0 ? -1 : 1; if (nl !== this.lado) { this.lado = nl; this.ladoT = this.t; } }
    this.animar(dt, hero);
    this.escala += (THREE.MathUtils.clamp(hero.H * K_ALTURA, 0.6, 1.1) * (1 - 0.12 * this.despeje) - this.escala) * Math.min(1, dt * 4);
    const meta = this.objetivo(hero, cam, this.goal);
    // vuelo: muelle amortiguado hacia el objetivo (suave, con un pelín de rebote)
    const d = this.pos.distanceTo(meta);
    this.posada = (this.modo === 'flota' || this.modo === 'ui') && d < 0.5 && this.vel.length() < 1.8 && this.estado !== 'saliendo' && this.t >= this.visitaHasta;
    const rig = this.modo === 'fuera' ? 9 : this.modo === 'ui' ? 40 : 26, am = this.modo === 'fuera' ? 4 : 8;
    this.tmp.copy(meta).sub(this.pos).multiplyScalar(rig);
    this.vel.addScaledVector(this.tmp, dt).multiplyScalar(Math.max(0, 1 - am * dt));
    // si el héroe corre mucho, la sigue sin quedarse atrás
    if (veloz > 3 && d > 1.4) this.pos.addScaledVector(this.tmp.copy(meta).sub(this.pos), Math.min(1, dt * 3));
    this.pos.addScaledVector(this.vel, dt);
    // aunque la cámara dé un giro brusco, nunca sale de la pantalla (ni queda detrás de la cámara) mientras acompaña
    if (this.estado === 'presente' && this.modo !== 'fuera') this.enPantalla(cam, this.pos, hero);
    this.vuelo = Math.min(1, this.vuelo + dt * 5);
    this.root.position.copy(this.pos);
    // aparición / desaparición
    if (this.estado === 'entrando') { this.k = Math.min(1, this.t / 0.8); if (this.k >= 1) this.estado = 'presente'; }
    else if (this.estado === 'saliendo') {
      if (this.despide && this.t >= 0.9) { this.despide = false; this.modo = 'fuera'; this.magia(false); }   // termina el adiós: empieza a deshacerse
      this.k = this.t < 0.9 ? 1 : Math.max(0, 1 - (this.t - 0.9) / 0.9);
      if (this.k <= 0) { this.estado = 'ausente'; this.root.visible = false; return; }
    }
    const kk = this.estado === 'saliendo' ? ease(this.k) : back(this.k);
    // pose: balanceo de flotación e inclinación según se mueve
    let y = Math.sin(this.t * 2.2) * 0.035;
    let roll = Math.sin(this.t * 1.4) * 0.06 - THREE.MathUtils.clamp(this.vel.dot(this.cr) * 0.07, -0.35, 0.35);
    let pitch = Math.sin(this.t * 1.9) * 0.04 + THREE.MathUtils.clamp(this.vel.dot(this.cf) * 0.06, -0.3, 0.3);
    let yaw = 0, sx = 1, sy = 1 + Math.sin(this.t * 3.1) * 0.02, px = 0;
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
    if (this.estado === 'entrando') yaw += (1 - this.k) * 4.5;   // se materializa girando
    if (this.estado === 'saliendo') yaw += (1 - this.k) * 4;
    // mira a la cámara (se ven sus gestos), algo girada hacia el héroe; si señala un botón, gira hacia él
    let base;
    if (this.modo === 'ui' && this.posada) base = Math.atan2(this.mira.x - this.pos.x, this.mira.z - this.pos.z);
    else base = Math.atan2(cam.position.x - this.pos.x, cam.position.z - this.pos.z) - this.lado * 0.3;
    this.yaw += (((base - this.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 5);
    this.root.rotation.y = this.yaw + yaw;
    this.body.position.set(px, y, 0);
    this.body.rotation.set(pitch, 0, roll);
    const E = this.escala * kk;
    this.body.scale.set(E * sx, E * sy, E * sx);
    this.halo.material.opacity = (0.22 + 0.1 * Math.sin(this.t * 2.5)) * Math.min(1, this.k);
    { const w = this.g.world, sy = w && w.groundY ? w.groundY(this.pos.x, this.pos.z) : this.pos.y - 2; this.aura.update(dt, this.t, cam, this.pos, E, this.k, sy, !this.root.visible); }
    // estela mágica discreta
    this.fxT -= dt;
    if (this.fxT <= 0 && this.estado !== 'saliendo' && this.g.fx) {
      this.fxT = (this.vel.length() > 1 ? 0.08 : 0.35) / Math.max(1, this.energia);
      this.g.fx.sparkle(this.pos.x + (Math.random() - 0.5) * 0.3, this.pos.y - 0.08 + Math.random() * 0.12, this.pos.z + (Math.random() - 0.5) * 0.3, Math.random() < 0.5 ? ROSA : CIAN, 0.5);
    }
  }
}
