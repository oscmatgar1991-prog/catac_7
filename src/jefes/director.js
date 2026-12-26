import * as THREE from 'three';
import { terrainH } from '../terrain.js';
import { IS_TOUCH } from '../platform.js';
import { espejismo } from '../mirage.js';
import { Particulas, FORMA as F } from './particulas.js';
import { MARCA, marca, cupula, columna, Estela, rayo, Escombros, puas } from './piezas.js';
import { TEMAS } from './temas.js';
import { firmas } from './firmas.js';

// DIRECTOR DE EFECTOS DE JEFE. Solo MIRA el estado del jefe y dibuja encima: no cambia daño, tiempos, alcances ni IA.
const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;
const CANTIDAD = IS_TOUCH ? 0.5 : 1; // en el teléfono, la mitad de partículas
const ARO = new THREE.RingGeometry(0.975, 1, 72).rotateX(-Math.PI / 2);
const CARRIL = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);

function carril(color) {
  const m = new THREE.Mesh(CARRIL, new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uL: { value: 10 }, uC: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(position.x, position.z); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uK, uL; uniform vec3 uC; varying vec2 vUv;
      void main(){ float x = vUv.x * uL, y = abs(vUv.y) * 2.0;
        float flecha = smoothstep(0.55, 0.8, fract((x + y * 1.1) * 0.42 - uT * 2.6)) * smoothstep(0.95, 0.75, y);
        float borde = smoothstep(0.84, 0.97, y);
        float lleno = step(vUv.x, uK);
        float a = (flecha * 0.55 + borde * 0.9 + 0.1 + lleno * 0.18) * smoothstep(1.0, 0.85, vUv.x) * smoothstep(0.0, 0.06, vUv.x);
        gl_FragColor = vec4(mix(uC * 0.55, uC * 1.5, max(flecha, lleno * 0.6)), min(0.92, a * 1.1)); }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  }));
  m.renderOrder = 6;
  return m;
}

export class EfectosJefe {
  constructor(boss) {
    this.b = boss;
    this.tema = TEMAS[boss.kind] || TEMAS.minotauro;
    this.scene = boss.ctx.scene;
    this.camara = boss.ctx.camera;
    this.aditivas = new Particulas(this.scene, Math.round(2600 * CANTIDAD), true);
    this.opacas = new Particulas(this.scene, Math.round(1800 * CANTIDAD), false);
    const e = this.tema.escombro;
    this.rocas = new Escombros(this.scene, Math.round(90 * CANTIDAD), e.color, { emisivo: e.emisivo, rugoso: e.rugoso });
    this.items = [];
    this.t = 0;
    this.estado = null;
    this.acum = 0;
    this.sig = null; this.etapa = '';
    this.luces = [0, 1].map(() => { const l = new THREE.PointLight(0xffffff, 0, 18, 2); this.scene.add(l); return { l, base: 0, t: 0, vida: 1 }; });
    this.li = 0;
    const R = boss.model.root;
    this.huesos = {};
    R.traverse((o) => { if (o.isBone) this.huesos[o.name] = o; });
    this.estelas = this.tema.estelas.filter(([n]) => this.huesos[n]).map(([n, ancho]) => {
      const s = new Estela(this.tema.vivo, { ancho, n: IS_TOUCH ? 12 : 20, vida: 0.3 });
      this.scene.add(s.mesh);
      return { s, hueso: this.huesos[n] };
    });
    this.firma = firmas[boss.kind];
  }

  gy(x, z) { return terrainH(x, z); }
  // las llamas van en mezcla normal: sumadas sobre un fondo claro se volvían blancas
  luz(p) { (p.forma === F.llama || p.forma === F.esquirla ? this.opacas : this.aditivas).emite(p); }
  mate(p) { this.opacas.emite(p); }
  veces(n) { return Math.max(1, Math.round(n * CANTIDAD)); }

  /* ---------- piezas con vida propia ---------- */
  pone(obj, vida, paso) {
    this.scene.add(obj);
    const it = { obj, vida, t: 0, paso };
    this.items.push(it);
    return it;
  }
  quita(it) {
    if (!it || it.fuera) return;
    it.fuera = true;
    this.scene.remove(it.obj);
    it.obj.traverse((o) => {
      if (o.material) o.material.dispose();
      if (o.geometry && o.userData.op !== undefined) o.geometry.dispose(); // geometría propia de los rayos
      if (o.isInstancedMesh) { o.geometry.dispose(); o.dispose(); }
    });
  }
  marca(x, z, R, tipo, c0, c1, vida, { aditiva = tipo === MARCA.choque, alto = 0.09 } = {}) {
    const m = marca(tipo, c0, c1, { aditiva });
    m.position.set(x, this.gy(x, z) + alto, z);
    m.scale.setScalar(R);
    return this.pone(m, vida, (it, k) => {
      const u = m.material.uniforms;
      u.uT.value = it.t; u.uK.value = Math.min(1, k * (tipo === MARCA.choque ? 1 : 3.5));
      u.uA.value = tipo === MARCA.choque ? 1 : Math.min(1, (1 - k) * 2.2);
    });
  }
  cupula(x, z, r0, r1, vida, c0 = this.tema.brillo, c1 = this.tema.vivo) {
    const m = cupula(c0, c1);
    m.position.set(x, this.gy(x, z), z);
    this.pone(m, vida, (it, k) => {
      const e = 1 - Math.pow(1 - k, 3);
      m.scale.setScalar(r0 + (r1 - r0) * e);
      m.scale.y *= 0.62;
      m.material.uniforms.uT.value = it.t; m.material.uniforms.uA.value = (1 - k) * (1 - k);
    });
  }
  columna(x, z, r, alto, vida, c0 = this.tema.brillo, c1 = this.tema.vivo) {
    const m = columna(c0, c1);
    m.position.set(x, this.gy(x, z), z);
    this.pone(m, vida, (it, k) => {
      const sube = Math.min(1, k * 5);
      m.scale.set(r * (0.5 + 0.6 * sube + 0.3 * k), alto * sube, r * (0.5 + 0.6 * sube + 0.3 * k));
      m.material.uniforms.uT.value = it.t; m.material.uniforms.uA.value = Math.min(1, (1 - k) * 1.8);
    });
  }
  puas(x, z, R, alto, n, color, emisivo, vida) {
    const m = puas(this.veces(n), R, alto, color, emisivo, (a, c) => this.gy(a, c), x, z);
    this.pone(m, vida, (it) => m.userData.anima(it.t, vida));
  }
  rayo(a, b, color, { ancho = 0.45, jag = 0.8, vida = 0.22, espera = 0 } = {}) {
    let g = rayo(a, b, this.camara, color, ancho, jag);
    g.visible = espera <= 0;
    this.pone(g, vida + espera, (it) => {
      g.visible = it.t >= espera;
      const k = Math.max(0, (it.t - espera) / vida), parpadeo = 0.55 + 0.45 * Math.sin(it.t * 95);
      for (const h of g.children) h.material.opacity = h.userData.op * (1 - k) * parpadeo;
    });
  }
  rayoCielo(x, z, color, espera = 0) {
    const y = this.gy(x, z);
    this.rayo(new THREE.Vector3(x + rnd(-2, 2), y + 13, z + rnd(-2, 2)), new THREE.Vector3(x, y + 0.1, z), color, { ancho: 0.6, jag: 0.9, vida: 0.26, espera });
    this.marca(x, z, 1.7, MARCA.mancha, color, 0x05060c, 0.9 + espera);
    for (let i = 0; i < this.veces(10); i++) this.luz({ x, y: y + 0.2, z, vx: rnd(-6, 6), vy: rnd(1, 7), vz: rnd(-6, 6), grav: 12, vida: rnd(0.3, 0.7), s0: 0.16, s1: 0.04, forma: F.chispa, estira: 1.6, c0: 0xffffff, c1: color, k: 2, espera });
  }
  chispazo(x, y, z, color) {
    this.rayo(new THREE.Vector3(x, y, z), new THREE.Vector3(x + rnd(-1.6, 1.6), y + rnd(-1.4, 1), z + rnd(-1.6, 1.6)), color, { ancho: 0.14, jag: 0.35, vida: 0.14 });
  }
  destello(x, y, z, color, fuerza = 30, vida = 0.5) {
    const L = this.luces[this.li];
    this.li = (this.li + 1) % this.luces.length;
    L.l.position.set(x, y, z); L.l.color.set(color); L.base = fuerza; L.t = 0; L.vida = vida;
  }
  onda(x, y, z, r, crece, fuerza = 1, vida = 0.45) {
    espejismo({ pos: new THREE.Vector3(x, y, z), r, crece, fuerza, vida, onda: true, tinte: 0 });
  }

  /* ---------- ráfagas ---------- */
  estallido(x, y, z, n, { forma = F.chispa, s = 0.2, v = 8, grav = 6, c0 = this.tema.brillo, c1 = this.tema.vivo, vida = 0.8, k = 2, giro = 0, estira = forma === F.chispa ? 1.6 : 0 } = {}) {
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, e = rnd(-0.15, 1), h = Math.sqrt(1 - e * e), vv = v * rnd(0.35, 1);
      this.luz({ x, y, z, vx: Math.cos(a) * h * vv, vy: e * vv, vz: Math.sin(a) * h * vv, freno: 1.2, grav, vida: vida * rnd(0.6, 1.2), s0: s * rnd(0.7, 1.3), s1: s * 0.3, forma, giro: giro * rnd(-1, 1), estira, c0, c1, k });
    }
  }
  anillo(x, z, r, n, f) {
    const m = this.veces(n);
    for (let i = 0; i < m; i++) { const a = (i / m) * TAU + rnd(-0.1, 0.1), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; f(px, this.gy(px, pz) + 0.15, pz); }
  }
  polvo(x, z, r, n, v = 7) {
    const T = this.tema, y = this.gy(x, z);
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, rr = r * rnd(0.15, 0.55);
      this.mate({ x: x + Math.cos(a) * rr, y: y + rnd(0.1, 0.5), z: z + Math.sin(a) * rr, vx: Math.cos(a) * v * rnd(0.5, 1.2), vy: rnd(0.2, 1.6), vz: Math.sin(a) * v * rnd(0.5, 1.2), freno: 2.4, vida: rnd(0.9, 1.7), s0: rnd(0.8, 1.3), s1: rnd(2.2, 3.4), forma: F.humo, giro: rnd(-0.6, 0.6), c0: T.humo, c1: T.humo, a: 0.5 });
    }
  }
  geiser(x, z, k = 1, espera = 0) {
    const y = this.gy(x, z);
    for (let i = 0; i < this.veces(5); i++) this.mate({ x: x + rnd(-0.3, 0.3), y, z: z + rnd(-0.3, 0.3), vx: rnd(-0.8, 0.8), vy: rnd(5, 11) * k, vz: rnd(-0.8, 0.8), grav: 16, vida: rnd(0.7, 1.1), s0: rnd(0.2, 0.35) * k, s1: 0.1, forma: F.gota, estira: 1.4, c0: 0xf0fbff, c1: this.tema.vivo, a: 0.95, espera });
    this.mate({ x, y: y + 0.4, z, vy: rnd(3, 5) * k, freno: 2.6, vida: rnd(0.8, 1.2), s0: 0.9 * k, s1: 2 * k, forma: F.humo, c0: 0xe8f8ff, c1: this.tema.vivo, a: 0.45, espera });
    this.luz({ x, y: y + 0.5, z, vy: rnd(4, 7) * k, freno: 2, vida: 0.6, s0: 0.8 * k, s1: 0.2, forma: F.brillo, c0: this.tema.vivo, c1: this.tema.hondo, a: 0.6, espera });
  }
  tornado(x, z, r, alto, n, forma, c0, c1, aditiva) {
    const y = this.gy(x, z);
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, h = Math.random(), rr = r * (0.3 + 0.7 * h);
      const p = { x: x + Math.cos(a) * rr, y: y + h * alto * 0.45, z: z + Math.sin(a) * rr, vy: rnd(1.5, 4.5), vida: rnd(0.8, 1.5), cx: x, cz: z, w: rnd(5, 9), espera: rnd(0, 0.25), forma, c0, c1 };
      if (forma === F.humo) Object.assign(p, { s0: rnd(0.7, 1.2), s1: rnd(1.6, 2.6), a: 0.42 });
      else Object.assign(p, { s0: 0.18, s1: 0.08, estira: 2.2, k: 2 });
      if (aditiva) this.luz(p); else this.mate(p);
    }
  }
  // chorro de tierra: terrones y polvo que saltan hacia arriba
  surtidorTierra(x, z, r, n) {
    const y = this.gy(x, z);
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, rr = r * Math.random(), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      this.mate({ x: px, y, z: pz, vx: Math.cos(a) * rnd(0.5, 3), vy: rnd(5, 12), vz: Math.sin(a) * rnd(0.5, 3), grav: 15, vida: rnd(0.8, 1.2), s0: rnd(0.14, 0.34), forma: F.esquirla, giro: rnd(-7, 7), c0: 0x8a6438, c1: 0x4a3018 });
      if (i % 2 === 0) this.mate({ x: px, y: y + 0.3, z: pz, vy: rnd(2, 6), freno: 2, vida: rnd(1, 1.7), s0: 1, s1: rnd(2.4, 3.4), forma: F.humo, c0: 0x9a7a54, c1: 0x5a4430, a: 0.55 });
    }
  }
  lluviaEscombros(x, z, r, n, v = 8) {
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, rr = r * rnd(0.2, 1), px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr;
      this.rocas.lanza(px, this.gy(px, pz) + 0.2, pz, Math.cos(a) * rnd(1, 4), rnd(v * 0.5, v), Math.sin(a) * rnd(1, 4), rnd(0.1, 0.32), rnd(1.2, 2));
    }
  }

  /* ---------- momentos comunes, con la identidad de cada jefe ---------- */
  impacto(x, z, R, fuerte = 1) {
    const T = this.tema, y = this.gy(x, z);
    this.marca(x, z, R * 1.12, MARCA.choque, T.brillo, T.vivo, 0.55);
    this.marca(x, z, R * 0.8, T.suelo, T.vivo, T.hondo, 2.2 * fuerte);
    if (T.tierra) { this.surtidorTierra(x, z, R * 0.45, 22 * fuerte); this.polvo(x, z, R, 30 * fuerte, R * 1.6); this.lluviaEscombros(x, z, R * 0.6, 16 * fuerte, 7); this.onda(x, y + 1, z, 1, R * 1.4, 1.2); return; }
    this.marca(x, z, R * 0.55, MARCA.mancha, T.hondo, 0x08060a, 3.2, { aditiva: false, alto: 0.06 });
    this.cupula(x, z, 0.8, R * 0.95, 0.5);
    this.polvo(x, z, R, 26 * fuerte, R * 1.6);
    this.estallido(x, y + 0.6, z, 50 * fuerte, { v: R * 1.9, s: 0.22 });
    this.luz({ x, y: y + 1.2, z, vida: 0.22, s0: 3, s1: R * 1.2, forma: F.brillo, c0: T.brillo, c1: T.vivo, k: 1.6, a: 0.85 });
    this.lluviaEscombros(x, z, R * 0.6, 12 * fuerte, 7);
    this.destello(x, y + 2.2, z, T.vivo, 55 * fuerte, 0.6);
    this.onda(x, y + 1, z, 1, R * 1.4, 1.2);
  }
  golpe(x, z, R) { this.impacto(x, z, R); this.tema.golpe(this, x, z, R); }
  furia() {
    const b = this.b, T = this.tema, x = b.pos.x, z = b.pos.z, R = b.S.radius;
    if (T.tierra) this.surtidorTierra(x, z, R * 1.6, 60); else this.columna(x, z, R * 1.15, b.S.height * 2.4, 1.3);
    this.marca(x, z, R * 3.4, MARCA.circulo, T.vivo, T.brillo, 1.8);
    for (let i = 0; i < 3; i++) this.pone(new THREE.Group(), i * 0.22 + 0.01, (it, k) => {
      if (k < 1) return;
      this.cupula(x, z, R, R * (3.5 + i), 0.55);
      this.marca(x, z, R * (4 + i), MARCA.choque, T.brillo, T.vivo, 0.6);
      this.onda(x, this.gy(x, z) + b.S.height * 0.6, z, 1, R * (4 + i), 1.3);
      this.polvo(x, z, R * 2.5, 16, 10);
    });
    if (!T.tierra) this.estallido(x, this.gy(x, z) + b.S.height * 0.6, z, 70, { v: 14, grav: 2, vida: 1.2 });
    this.lluviaEscombros(x, z, R * 2.2, 22, 11);
    this.destello(x, this.gy(x, z) + b.S.height, z, T.vivo, 90, 1.2);
    b.ctx.chase.shake(0.3);
  }
  hueso(nombre, salida) {
    const h = this.huesos[nombre];
    return h ? h.getWorldPosition(salida) : null;
  }
  boca(salida) {
    const b = this.b;
    if (this.hueso('head', salida)) return salida;
    return salida.set(b.pos.x + Math.sin(b.facing) * b.S.radius, this.gy(b.pos.x, b.pos.z) + b.flyHeight + b.S.height * 0.75, b.pos.z + Math.cos(b.facing) * b.S.radius);
  }
  // energía que converge en un punto mientras carga (anticipación)
  absorbe(p, radio, n, color = this.tema.vivo) {
    for (let i = 0; i < this.veces(n); i++) {
      const a = Math.random() * TAU, e = rnd(-0.6, 1), h = Math.sqrt(1 - e * e), d = radio * rnd(0.6, 1.1), vida = rnd(0.28, 0.45);
      const ox = Math.cos(a) * h * d, oy = e * d, oz = Math.sin(a) * h * d;
      this.luz({ x: p.x + ox, y: p.y + oy, z: p.z + oz, vx: -ox / vida, vy: -oy / vida, vz: -oz / vida, vida, s0: 0.1, s1: 0.22, ...(this.tema.tierra ? { forma: F.esquirla, giro: 6, c0: color, c1: this.tema.hondo } : { forma: F.chispa, estira: 1.2, c0: color, c1: this.tema.brillo, k: 2 }) });
    }
  }

  /* ---------- bucle ---------- */
  cambia(de, a) {
    const b = this.b, T = this.tema;
    if (de === 'tg_slam') { this.quita(this.aviso); this.quita(this.aro); this.aviso = this.aro = null; }
    if (de === 'tg_charge') { this.quita(this.via); this.via = null; }
    if (de === 'charge') { // frenazo: estallido donde termina la embestida
      this.impacto(b.pos.x, b.pos.z, b.hitDist + 1.6, 0.7);
      b.ctx.chase.shake(0.12);
    }
    if (a === 'tg_slam') {
      const R = b.slamBase + (b.phase - 1) * 0.6; // el mismo radio que golpea (bosses.js)
      this.aviso = this.marca(b.pos.x, b.pos.z, R, MARCA.circulo, T.vivo, T.hondo, 99, { aditiva: false });
      const m = new THREE.Mesh(ARO, new THREE.MeshBasicMaterial({ color: new THREE.Color(T.vivo), transparent: true, depthWrite: false }));
      m.position.set(b.pos.x, this.gy(b.pos.x, b.pos.z) + 0.12, b.pos.z);
      m.scale.setScalar(R);
      this.aro = this.pone(m, 99);
      this.avisoR = R;
    }
    if (a === 'tg_charge') {
      const m = carril(T.vivo);
      this.via = this.pone(m, 99);
    }
    if (a === 'slam') this.golpe(b.pos.x, b.pos.z, b.slamRadius);
    if (a === 'charge') {
      this.impacto(b.pos.x, b.pos.z, b.S.radius + 1.4, 0.5);
      this.huella = 0;
    }
    if (a === 'enrage') this.furia();
    if (a === 'stagger' && !T.tierra) this.estallido(b.pos.x, this.gy(b.pos.x, b.pos.z) + b.S.height * 0.8, b.pos.z, 45, { c0: 0xfff6c0, c1: 0xffa020, v: 9 });
    if (de === 'enter' && a === 'idle') { this.impacto(b.pos.x, b.pos.z, b.S.radius * 2.4, 1); if (!T.tierra) this.columna(b.pos.x, b.pos.z, b.S.radius, b.S.height * 2, 1.2); b.ctx.chase.shake(0.25); }
    if (a === 'dead') {
      this.quita(this.aviso); this.quita(this.aro); this.quita(this.via);
      this.muerte = 0;
      this.furia();
    }
  }
  tickEstado(dt) {
    const b = this.b, s = b.state, x = b.pos.x, z = b.pos.z, y = this.gy(x, z), T = this.tema;
    const k = this.acum >= 1 / 30;
    if (s === 'tg_slam') {
      const p = Math.min(1, b.stateT / Math.max(0.2, 0.9 - (b.phase - 1) * 0.1));
      if (this.aviso && !this.aviso.fuera) {
        const u = this.aviso.obj.material.uniforms;
        this.aviso.obj.position.set(x, y + 0.09, z); this.aro.obj.position.set(x, y + 0.12, z);
        this.aviso.t = 0.01; u.uK.value = p; u.uA.value = 0.35 + 0.65 * p;
      }
      if (k) {
        _p.set(x, y + b.flyHeight + b.S.height * 0.6, z);
        this.absorbe(_p, this.avisoR * 0.7, 8);
        if (!T.tierra) this.luz({ x, y: _p.y, z, vida: 0.12, s0: b.S.radius * (0.6 + p * 1.6), forma: F.brillo, c0: T.vivo, c1: T.hondo, a: 0.4 * p });
      }
      this.destello(x, y + b.S.height * 0.7, z, T.vivo, 6 + 28 * p, 0.12);
    }
    if (s === 'tg_charge' && this.via) {
      const ang = Math.atan2(b.targetPos.x - x, b.targetPos.z - z), dx = Math.sin(ang), dz = Math.cos(ang);
      let L = 14 * 1.3; // recorrido máximo de la embestida, recortado por el borde de la arena
      const ox = x - b.arena.x, oz = z - b.arena.z, pr = ox * dx + oz * dz, dis = pr * pr - (ox * ox + oz * oz - b.arena.r * b.arena.r);
      if (dis > 0) L = Math.min(L, -pr + Math.sqrt(dis));
      const m = this.via.obj, u = m.material.uniforms;
      m.position.set(x, y + 0.11, z); m.rotation.y = ang - Math.PI / 2; m.scale.set(Math.max(2, L), 1, b.hitDist * 2);
      u.uL.value = Math.max(2, L); u.uT.value = this.t; u.uK.value = Math.min(1, b.stateT / 0.9);
      this.via.t = 0.01;
      if (k) {
        this.boca(_p);
        this.absorbe(_p, b.S.radius * 1.4, 5);
        this.mate({ x: x - dx * b.S.radius + rnd(-0.6, 0.6), y: y + 0.2, z: z - dz * b.S.radius + rnd(-0.6, 0.6), vx: -dx * rnd(2, 5), vy: rnd(0.6, 2), vz: -dz * rnd(2, 5), freno: 2, vida: 0.8, s0: 0.5, s1: 1.6, forma: F.humo, c0: T.humo, c1: T.humo, a: 0.55 });
        if (!b.model.flies && Math.random() < 0.5) this.rocas.lanza(x - dx * b.S.radius, y + 0.2, z - dz * b.S.radius, -dx * rnd(2, 5) + rnd(-1, 1), rnd(2, 5), -dz * rnd(2, 5) + rnd(-1, 1), rnd(0.07, 0.16), 1);
      }
    }
    if (s === 'charge' && k) {
      const d = b.chargeDir, yc = y + b.flyHeight;
      for (let i = 0; i < this.veces(9); i++) {
        const px = x + rnd(-1, 1) * b.S.radius, pz = z + rnd(-1, 1) * b.S.radius;
        this.luz({ x: px, y: yc + rnd(0.3, b.S.height), z: pz, vx: -d.x * rnd(5, 14), vz: -d.z * rnd(5, 14), freno: 2, vida: rnd(0.2, 0.45), s0: rnd(0.12, 0.24), s1: 0.05, ...(T.tierra ? { forma: F.esquirla, giro: 7, c0: 0x8a6438, c1: 0x4a3018 } : { forma: F.chispa, estira: 3, c0: T.brillo, c1: T.vivo, k: 2 }) });
      }
      if (!T.tierra) this.luz({ x: x + d.x * b.S.radius, y: yc + b.S.height * 0.5, z: z + d.z * b.S.radius, vida: 0.14, s0: b.S.radius * 2.2, forma: F.brillo, c0: T.vivo, c1: T.hondo, a: 0.45 });
      this.polvo(x, z, b.S.radius * 1.4, 3, 4);
      if (Math.hypot(x - (this.hx ?? 1e9), z - (this.hz ?? 1e9)) > 1.6) { // surco que queda por donde pasa
        this.hx = x; this.hz = z;
        this.marca(x, z, b.S.radius * 1.15, T.suelo === MARCA.circulo ? MARCA.mancha : T.suelo, T.vivo, T.hondo, 1.4);
      }
      this.destello(x, yc + 2, z, T.vivo, 30, 0.2);
    }
    if (s === 'dead') {
      this.muerte += dt;
      if (k && this.muerte < 2.6) {
        for (let i = 0; i < this.veces(7); i++) this.luz({ x: x + rnd(-1.5, 1.5), y: y + rnd(0, b.S.height), z: z + rnd(-1.5, 1.5), vy: rnd(1.5, 5), vida: rnd(0.8, 1.8), s0: rnd(0.14, 0.34), s1: 0.03, forma: F.brillo, c0: T.brillo, c1: T.vivo, k: 2, cx: x, cz: z, w: rnd(1, 3) });
      }
    }
  }
  update(dt) {
    const b = this.b;
    this.t += dt;
    this.acum += dt;
    // se ocultan el cono y el disco planos de antes: los sustituyen el carril y el círculo (mismas medidas)
    b.ringMesh.material.visible = false;
    b.arrowMesh.material.visible = false;
    if (this.estado !== b.state) { const de = this.estado; this.estado = b.state; this.cambia(de, b.state); }
    this.tickEstado(dt);
    if (b.state === 'sig' && b.sig && this.firma) {
      const nueva = b.sig !== this.sig || b.sig.stageName !== this.etapa;
      if (b.sig !== this.sig) { this.sig = b.sig; this.memo = {}; }
      this.etapa = b.sig.stageName;
      this.firma(this, b.sig, dt, this.etapa, nueva, this.acum >= 1 / 30);
    } else this.sig = null;

    // aura propia: más densa en cada fase
    if (this.acum >= 1 / 30) {
      this.acum %= 1 / 30;
      if (b.state !== 'dead') {
        const H = b.S.height, R = b.S.radius, base = this.gy(b.pos.x, b.pos.z) + b.flyHeight;
        const n = (b.phase + (b.phase === 3 ? 1 : 0)) * CANTIDAD;
        for (let i = 0; i < n; i++) if (n >= 1 || Math.random() < n) { const a = Math.random() * TAU, r = R * rnd(0.3, 1.15); this.tema.aura(this, b.pos.x + Math.cos(a) * r, base + rnd(0.1, H * 0.85), b.pos.z + Math.sin(a) * r); }
        if (this.tema.cabezas) for (const [n2, c] of this.tema.cabezas) if (this.hueso(n2, _p)) this.luz({ x: _p.x, y: _p.y, z: _p.z, vy: rnd(0.5, 1.5), vida: 0.4, s0: 0.5, s1: 0.1, forma: F.llama, c0: c, c1: c, a: 0.6, k: 1.5 });
      }
    }

    // estelas de garras, alas y colas cuando se mueve con fuerza
    const activo = b.state !== 'dead' && (this.tema.siempre || b.moving > 2.5 || ['charge', 'slam', 'tg_slam', 'sig', 'enrage'].includes(b.state));
    for (const e of this.estelas) e.s.update(dt, activo ? e.hueso.getWorldPosition(_p) : null, this.camara);

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (it.fuera) { this.items.splice(i, 1); continue; }
      it.t += dt;
      if (it.paso) it.paso(it, Math.min(1, it.t / it.vida));
      if (it.t >= it.vida) { this.quita(it); this.items.splice(i, 1); }
    }
    for (const L of this.luces) { L.t += dt; L.l.intensity = L.t < L.vida ? L.base * (1 - L.t / L.vida) ** 2 : 0; }
    const suelo = this.gy(b.arena.x, b.arena.z);
    this.aditivas.update(dt, suelo);
    this.opacas.update(dt, suelo);
    this.rocas.update(dt, (x, z) => this.gy(x, z));
  }
  dispose() {
    for (const it of this.items) this.quita(it);
    this.items.length = 0;
    for (const e of this.estelas) { this.scene.remove(e.s.mesh); e.s.dispose(); }
    for (const L of this.luces) this.scene.remove(L.l);
    this.aditivas.dispose(); this.opacas.dispose(); this.rocas.dispose();
  }
}
const _p = new THREE.Vector3();
