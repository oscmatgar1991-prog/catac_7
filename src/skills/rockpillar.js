import * as THREE from 'three';
import { Skill, V, lerp, clamp, ease, SKIP_TAGS } from './base.js';
import { Audio3D as audio } from '../audio.js';
import { ui } from '../ui.js';

/* ======================================================================
   JAGLION — ROCA EMERGENTE (doble pulsación del botón de la roca). Secuencia única de principio a fin:
     0,00 anticipación  · se agazapa, el suelo se agrieta
     0,35 ERUPCIÓN      · la roca revienta el suelo (piedras, polvo, energía)
     0,65 ascenso       · sube hasta 8 m manteniendo el equilibrio y adopta una pose poderosa
     1,50 cima          · coge impulso
     1,80 salto         · pose de superhéroe hacia el objetivo, con la cola armada por encima del lomo
     2,15 LATIGAZO      · media vuelta del cuerpo: la cola barre un arco amplio con su estela de roca
     2,58 IMPACTO       · en ese mismo instante: daño, empuje y onda de piedra
     2,95 recuperación  · se incorpora, vuelve a mirar al enemigo y recupera el control (3,45)
   El sólido de la roca lo crea world.js (spawnPillar) y su aspecto está en rocagfx.js.
   ====================================================================== */
const T = { erupcion: 0.35, ascenso: 0.65, cima: 1.5, salto: 1.8, latigazo: 2.15, impacto: 2.58, recupera: 2.95, fin: 3.45 };

// POSE del cuerpo en cada instante (ángulos en el espacio del cuerpo; dy y rx inclinan y bajan el cuerpo entero)
const CERO = { aR: 0, aRz: 0, eR: 0, aL: 0, aLz: 0, eL: 0, tR: 0, tL: 0, tz: 0, sR: 0, sL: 0, pecho: 0, cab: 0, giro: 0, rx: 0, dy: 0 };
const K = (t, o) => ({ ...CERO, ...o, t });
const POSES = [
  K(0, {}),
  K(0.33, { dy: -0.17, rx: 0.12, tR: -0.55, tL: -0.55, sR: 1.0, sL: 1.0, tz: 0.2, aR: 0.45, aRz: 0.5, eR: -0.6, aL: 0.45, aLz: 0.5, eL: -0.6, pecho: 0.2, cab: 0.1 }),
  K(0.62, { dy: -0.22, tR: -0.75, tL: -0.75, sR: 1.25, sL: 1.25, tz: 0.28, aR: -0.2, aRz: 1.0, eR: -0.4, aL: -0.2, aLz: 1.0, eL: -0.4, pecho: 0.16 }),
  K(1.05, { dy: -0.13, tR: -0.3, tL: -0.6, sR: 0.6, sL: 0.85, tz: 0.3, aR: -0.35, aRz: 1.15, eR: -0.45, aL: 0.25, aLz: 1.0, eL: -0.5, pecho: -0.05, giro: -0.15 }),
  K(1.48, { dy: -0.02, tR: 0.05, tL: -0.3, sR: 0.2, sL: 0.35, tz: 0.25, aR: 0.2, aRz: 0.5, eR: -1.9, aL: 0.2, aLz: 0.5, eL: -1.9, pecho: -0.28, cab: 0.1 }),
  K(1.78, { dy: -0.27, rx: 0.25, tR: -0.95, tL: -0.95, sR: 1.55, sL: 1.55, tz: 0.18, aR: 0.95, aRz: 0.3, eR: -0.4, aL: 0.95, aLz: 0.3, eL: -0.4, pecho: 0.32, cab: -0.25 }),
  K(2.0, { rx: 0.34, tR: 0.45, sR: 0.55, tL: -1.1, sL: 1.35, aR: -2.7, aRz: 0.15, eR: -0.1, aL: 0.7, aLz: 0.45, eL: -0.5, pecho: -0.2, cab: -0.18 }),
  K(2.3, { rx: 0.2, tR: -0.7, sR: 1.2, tL: -0.9, sL: 1.4, aR: -0.5, aRz: 1.2, eR: -0.7, aL: -0.9, aLz: 0.4, eL: -1.2, giro: 0.55, pecho: 0.2, cab: -0.2 }),
  K(2.58, { dy: -0.18, rx: 0.42, tR: -0.25, sR: 0.95, tL: -1.0, sL: 1.3, tz: 0.3, aR: 0.5, aRz: 1.2, eR: -0.3, aL: 0.6, aLz: 1.1, eL: -0.4, giro: -0.5, pecho: 0.4, cab: -0.4 }),
  K(2.92, { dy: -0.25, rx: 0.2, tR: -0.95, sR: 1.55, tL: -0.45, sL: 1.05, tz: 0.26, aR: -0.95, aRz: 0.3, eR: -0.5, aL: 0.8, aLz: 0.9, eL: -0.4, pecho: 0.36, cab: -0.35, giro: -0.2 }),
  K(3.25, { dy: -0.05, tR: -0.1, tL: -0.35, sR: 0.35, sL: 0.4, tz: 0.16, aR: -0.6, aRz: 0.3, eR: -1.0, aL: -0.5, aLz: 0.35, eL: -1.1, pecho: 0.08 }),
  K(T.fin, {}),
];
// COLA: dirección del primer y del último tramo (espacio del cuerpo: +z delante, +y arriba) y cuánto manda (w)
const C = (t, w, a, b) => ({ t, w, a, b });
const COLA = [
  C(0, 0, [0, -0.1, -1], [0, 0.2, -1]),
  C(0.35, 0.8, [0, -0.1, -1], [0, 0.35, -1]),
  C(1.0, 1, [0, 0.2, -1], [0.45, 1, -0.4]),
  C(1.5, 1, [0, 0.3, -1], [-0.35, 1, -0.2]),
  C(2.0, 1, [0, 0.6, -0.8], [0, 0.55, 1]),
  C(2.3, 1, [-0.75, 0.35, -0.6], [-1, 0.55, 0.25]),
  C(2.58, 1, [0, -0.2, -1], [0, -0.55, -0.85]),
  C(2.95, 0.9, [0.3, -0.2, -1], [0.8, -0.1, -0.6]),
  C(3.35, 0, [0, -0.1, -1], [0, 0.2, -1]),
];
const tramo = (lista, t) => { let i = 0; while (i < lista.length - 2 && t > lista[i + 1].t) i++; return [lista[i], lista[i + 1], ease(clamp((t - lista[i].t) / (lista[i + 1].t - lista[i].t), 0, 1))]; };

export class RockPillarSkill extends Skill {
  begin() {
    const p = this.p, w = this.g.world, d = this.def;
    if (!w || !w.spawnPillar || p.fly || p.swimming || p.interior || p.noria || p.driving || !p.grounded) {
      if (!p.grounded) ui.banner('find', '🪨', 'Necesitas estar en el suelo para levantar la roca');
      return false;
    }
    const q = p.pos;
    this.suelo = p.floorY(q.x, q.z, q.y + 0.5);
    // si hay un techo encima, sube solo hasta donde cabe
    let alto = d.height;
    for (const s of w.solidsNear(q.x - 1.2, q.x + 1.2, q.z - 1.2, q.z + 1.2, [])) if (!SKIP_TAGS.has(s.tag) && s.y0 > this.suelo + 1) alto = Math.min(alto, s.y0 - this.suelo - p.H - 0.3);
    if (alto < 2.5) { ui.banner('find', '🪨', 'Aquí no hay altura para la roca'); return false; }
    this.alto = alto;
    this.dur = T.fin;
    this.start();
    return true;
  }
  build() { return [{ name: 'roca-emergente', dur: T.fin, enter: this.enter, tick: this.tick }]; }

  // primero el enemigo que tiene delante; si no, el más cercano; si no hay, salta hacia delante
  buscar() {
    const p = this.p, d = this.def;
    const cerca = (t) => Math.hypot(t.pos.x - p.pos.x, t.pos.z - p.pos.z);
    return this.combat.aimTarget(p.pos.x, p.pos.z, p.facing, 1.4, d.range) || this.combat.enemies().filter((t) => !t.dead && cerca(t) < d.range).sort((a, b) => cerca(a) - cerca(b))[0] || null;
  }

  enter() {
    const p = this.p, q = p.pos;
    this.ini = V(q.x, this.suelo, q.z);
    this.hecho = {};
    this.objetivo = this.buscar();
    if (this.objetivo) this.face(this.objetivo.pos.x, this.objetivo.pos.z);
    this.dir = p.facing;
    this.script(true);
    p.grounded = true;
    this.anim = { speed: 0, grounded: true, vy: 0, power: 0, carrying: 0 };
    p.scriptAnim = this.anim;
    this.estela = this.crearEstela();
    const ch = this.g.chase;
    if (ch) { this.distAntes = ch.distTarget; ch.distTarget = Math.max(ch.distTarget, p.cam.dist + 4); }
    this.setBones((B, dt, t, fx) => this.huesos(B, fx));
    audio.sfx('rumble');
  }

  /* ---------- cuerpo y cola ---------- */
  huesos(B, fx) {
    const P = this.P;
    if (!P) return;
    fx.rot(B.spine, 0, 1, 0, P.giro * 0.45); fx.rot(B.chest, 0, 1, 0, P.giro * 0.55);
    fx.rot(B.chest, 1, 0, 0, P.pecho); fx.rot(B.head, 1, 0, 0, P.cab); fx.rot(B.head, 0, 1, 0, -P.giro * 0.6);
    fx.rot(B.upper_arm_R, 1, 0, 0, P.aR); fx.rot(B.upper_arm_R, 0, 0, 1, -P.aRz); fx.rot(B.forearm_R, 1, 0, 0, P.eR);
    fx.rot(B.upper_arm_L, 1, 0, 0, P.aL); fx.rot(B.upper_arm_L, 0, 0, 1, P.aLz); fx.rot(B.forearm_L, 1, 0, 0, P.eL);
    fx.rot(B.thigh_R, 1, 0, 0, P.tR); fx.rot(B.thigh_R, 0, 0, 1, -P.tz); fx.rot(B.shin_R, 1, 0, 0, P.sR);
    fx.rot(B.thigh_L, 1, 0, 0, P.tL); fx.rot(B.thigh_L, 0, 0, 1, P.tz); fx.rot(B.shin_L, 1, 0, 0, P.sL);
    this.colaA(B, fx);
    this.muestreaEstela(B);
  }
  // la cola se apunta tramo a tramo (cada hueso gira hacia la dirección pedida): curva continua sin estirar el modelo
  colaA(B, fx) {
    const cadena = this.chain('tail_').filter((b) => b !== B.tail_end);
    const cuerpo = this.p.model && this.p.model.body;
    if (cadena.length < 2 || !cuerpo || !B.tail_end) return;
    const [x, y, u] = tramo(COLA, this.t), w = lerp(x.w, y.w, u);
    if (w < 0.001) return;
    const a = V(...x.a).lerp(V(...y.a), u), b = V(...x.b).lerp(V(...y.b), u);
    const qc = cuerpo.getWorldQuaternion(new THREE.Quaternion()), giro = new THREE.Quaternion(), qp = new THREE.Quaternion();
    const desde = V(0, 0, 0), hasta = V(0, 0, 0);
    for (let i = 0; i < cadena.length; i++) {
      const hueso = cadena[i], hijo = cadena[i + 1] || B.tail_end, k = i / (cadena.length - 1);
      fx.rot(hueso, 1, 0, 0, 1e-5); // lo marca para que la animación original lo recupere al terminar
      hueso.updateWorldMatrix(true, false); hijo.updateWorldMatrix(true, false);
      desde.setFromMatrixPosition(hueso.matrixWorld); hasta.setFromMatrixPosition(hijo.matrixWorld).sub(desde).normalize();
      const quiero = a.clone().lerp(b, k).normalize();
      quiero.x += Math.sin(this.t * 7 - k * 3) * 0.12 * k; // onda viva que recorre la cola
      quiero.normalize().applyQuaternion(qc);
      giro.setFromUnitVectors(hasta, quiero);
      giro.slerp(new THREE.Quaternion(), 1 - w);
      hueso.parent.getWorldQuaternion(qp);
      hueso.quaternion.premultiply(qp).premultiply(giro).premultiply(qp.invert());
    }
  }

  /* ---------- estela de roca y energía de la cola ---------- */
  crearEstela() {
    const N = 26, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    geo.setAttribute('alfa', new THREE.BufferAttribute(new Float32Array(N * 2), 1));
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float alfa; varying float vA; varying vec3 vP; void main(){ vA = alfa; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; varying vec3 vP; void main(){ float veta = 0.7 + 0.3 * sin(vP.x * 9.0 + vP.y * 13.0 + vP.z * 7.0); gl_FragColor = vec4(mix(vec3(0.55, 0.22, 0.04), vec3(1.0, 0.72, 0.28), vA), vA * veta * 0.75); }',
    });
    const malla = new THREE.Mesh(geo, mat); malla.frustumCulled = false; malla.renderOrder = 6;
    this.vfx.group.add(malla);
    return { malla, geo, mat, N, pts: [] };
  }
  muestreaEstela(B) {
    const E = this.estela;
    if (!E || !B.tail_end || this.t < T.latigazo - 0.1 || this.t > T.impacto + 0.08) return;
    B.tail_end.updateWorldMatrix(true, false);
    const punta = V(0, 0, 0).setFromMatrixPosition(B.tail_end.matrixWorld), centro = V(this.p.pos.x, this.p.pos.y + this.p.H * 0.4, this.p.pos.z);
    const fuera = punta.clone().sub(centro).normalize().multiplyScalar(0.75).add(punta);
    // se guarda respecto al cuerpo: así dibuja el ARCO de la cola y no la caída del salto
    E.pts.unshift({ a: punta.clone().sub(this.p.pos), b: fuera.clone().sub(this.p.pos), t: this.t });
    if (E.pts.length > E.N) E.pts.length = E.N;
    if (Math.random() < 0.8) { this.g.fx.sparkle(fuera.x, fuera.y, fuera.z, 0xffa53a, 1.2); this.g.fx.rock(punta.x, punta.y - 0.4, punta.z); }
  }
  pintaEstela() {
    const E = this.estela;
    if (!E) return;
    const pos = E.geo.attributes.position, al = E.geo.attributes.alfa;
    for (let i = 0; i < E.N; i++) {
      const s = E.pts[Math.min(i, E.pts.length - 1)];
      const v = s ? clamp(1 - (this.t - s.t) / 0.34, 0, 1) * (1 - i / E.N) : 0;
      const c = this.p.pos;
      if (s) { pos.setXYZ(i * 2, c.x + s.a.x, c.y + s.a.y, c.z + s.a.z); pos.setXYZ(i * 2 + 1, c.x + s.b.x, c.y + s.b.y, c.z + s.b.z); }
      al.setX(i * 2, v); al.setX(i * 2 + 1, 0);
    }
    pos.needsUpdate = true; al.needsUpdate = true;
  }

  /* ---------- la secuencia ---------- */
  tick(dt) {
    const t = this.t, p = this.p, g = this.g, q = this.ini, H = this.hecho;
    // pose del instante
    const [x, y, u] = tramo(POSES, t);
    this.P = {};
    for (const k in CERO) this.P[k] = lerp(x[k], y[k], u);
    this.pose.rx = this.P.rx; this.pose.dy = this.P.dy;

    if (t < T.erupcion) { // anticipación: polvo y energía que se concentran bajo sus patas
      if (Math.random() < dt * 30) g.fx.dustPuff(q.x + (Math.random() - 0.5) * 2.6, q.y + 0.05, q.z + (Math.random() - 0.5) * 2.6, 0.6);
      if (Math.random() < dt * 25) g.fx.sparkle(q.x + (Math.random() - 0.5) * 2, q.y + 0.1, q.z + (Math.random() - 0.5) * 2, 0xffa53a, 1);
    }
    if (t >= T.erupcion && !H.erupcion) { H.erupcion = true; this.erupciona(); }
    // LA ROCA: revienta el suelo de golpe (con un ligero rebote) y luego sube con peso hasta lo alto
    const R = this.roca;
    if (R && !H.suelta) {
      let h = 0;
      if (t < T.ascenso) { const k = clamp((t - T.erupcion) / (T.ascenso - T.erupcion), 0, 1) - 1; h = this.alto * 0.3 * (1 + 2.7 * k * k * k + 1.7 * k * k); }
      else h = lerp(this.alto * 0.3, this.alto, ease(clamp((t - T.ascenso) / (T.cima - T.ascenso), 0, 1)));
      R.height = Math.max(0.1, q.y - R.base + h);
      R.solid.y1 = R.base + R.height;
      R.gfx.update(R.height, false, dt);
      if (t < T.salto) p.pos.set(q.x, Math.max(q.y, R.base + R.height), q.z);
      if (t < T.cima) { // fragmentos y energía que acompañan la subida
        for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { const a = Math.random() * Math.PI * 2, r = 1.4 + Math.random() * 0.5; g.fx.rock(q.x + Math.cos(a) * r, q.y + Math.random() * h, q.z + Math.sin(a) * r); }
        if (Math.random() < dt * 45) { const a = t * 9 + Math.random(); g.fx.sparkle(q.x + Math.cos(a) * 1.8, q.y + Math.random() * h + 0.3, q.z + Math.sin(a) * 1.8, 0xffb13a, 0.8); }
      }
    }
    if (t >= T.salto) this.vuela(t);
    if (t >= T.impacto && !H.impacto) { H.impacto = true; this.golpea(); }
    if (t >= T.recupera) this.devuelveCamara();
    // giro del latigazo (media vuelta: la cola llega al enemigo en el impacto) y vuelta a mirarlo al incorporarse
    if (t >= T.latigazo) {
      const ida = ease(clamp((t - T.latigazo) / (T.impacto - T.latigazo), 0, 1)), vuelta = ease(clamp((t - T.recupera) / (T.fin - 0.08 - T.recupera), 0, 1));
      this.pose.spin = Math.PI * (ida + vuelta);
    }
    this.pintaEstela();
  }

  erupciona() {
    const g = this.g, q = this.ini;
    this.roca = g.world.spawnPillar(q.x, q.z, q.y, { height: this.alto, life: 60, manual: true });
    for (let i = 0; i < 34; i++) { const a = Math.random() * Math.PI * 2, r = 0.8 + Math.random() * 1.6; g.fx.rock(q.x + Math.cos(a) * r, q.y + 0.2, q.z + Math.sin(a) * r); g.fx.dustPuff(q.x + Math.cos(a) * r, q.y + 0.1, q.z + Math.sin(a) * r, 1.6); }
    this.cascotes(q, 46, 9, 0.26);
    this.vfx.ring(q.x, null, q.z, { r0: 0.8, r1: 5.5, dur: 0.5, color: 0x9a7248, opacity: 0.75 });
    this.vfx.ring(q.x, null, q.z, { r0: 0.5, r1: 3.2, dur: 0.35, color: 0xffa53a, opacity: 0.8 });
    // quien esté pegado sale apartado (sin daño) para no quedar dentro de la roca
    for (const t of this.combat.inCircle(q.x, q.z, 2.4)) { const { dx, dz } = this.awayFrom(t, q.x, q.z); this.combat.push(t, dx, dz, 9); }
    audio.sfx('boom'); audio.sfx('avalanche');
  }

  // destino del salto: detrás de la punta de la cola queda el enemigo; nunca atraviesa paredes ni cae a un vacío
  aterrizaje() {
    const d = this.def, p = this.p, w = this.g.world, q = this.ini, o = this.objetivo;
    let dist = d.leap;
    if (o && !o.dead) { const dx = o.pos.x - q.x, dz = o.pos.z - q.z; this.dir = Math.atan2(dx, dz); dist = clamp(Math.hypot(dx, dz) - d.reach, 4.5, d.range); } // como mínimo salva la propia roca
    const fx = Math.sin(this.dir), fz = Math.cos(this.dir), alto = q.y + this.alto;
    for (;;) {
      const x = q.x + fx * dist, z = q.z + fz * dist, y = p.floorY(x, z, q.y + 2.5);
      let libre = y > q.y - 6;
      for (let i = 1; libre && i <= 10; i++) {
        const u = i / 10, px = q.x + fx * dist * u, pz = q.z + fz * dist * u, py = alto + (y - alto) * u * u + 5 * u * (1 - u);
        for (const s of w.solidsNear(px - 0.5, px + 0.5, pz - 0.5, pz + 0.5, [])) if (s.tag !== 'pillar' && !SKIP_TAGS.has(s.tag) && px > s.x0 && px < s.x1 && pz > s.z0 && pz < s.z1 && py + 0.3 > s.y0 && py + 0.3 < s.y1) libre = false;
      }
      if (libre || dist <= 1) return V(libre ? x : q.x, libre ? y : q.y, libre ? z : q.z);
      dist = Math.max(1, dist - 1.5);
    }
  }
  vuela(t) {
    const p = this.p, H = this.hecho;
    if (!H.salto) {
      H.salto = true;
      if (!this.objetivo || this.objetivo.dead) this.objetivo = this.buscar();
      this.desde = p.pos.clone();
      p.scriptAnim = null; p.grounded = false; // en el aire: animación base de salto
      audio.sfx('jump');
      for (let i = 0; i < 16; i++) { this.g.fx.rock(p.pos.x, p.pos.y, p.pos.z); this.g.fx.dustPuff(p.pos.x, p.pos.y, p.pos.z, 1.1); }
      // la roca queda libre y se recoge poco a poco
      const R = this.roca;
      if (R) { H.suelta = true; R.manual = false; R.life = 0.08; R.sinkSpeed = 13;
        this.cascotes(V(this.ini.x, this.ini.y + this.alto * 0.45, this.ini.z), 36, 5, 0.34, this.ini.y); R.solid.dy = 0; }
    }
    if (t < T.latigazo) this.hasta = this.aterrizaje(); // corrige la puntería hasta que empieza el latigazo
    // hacia dónde va la cola: al enemigo desde el punto de caída (aunque el salto lo haya sobrepasado)
    const o = this.objetivo;
    if (t < T.impacto) this.dirGolpe = o && !o.dead && Math.hypot(o.pos.x - this.hasta.x, o.pos.z - this.hasta.z) > 0.6 ? Math.atan2(o.pos.x - this.hasta.x, o.pos.z - this.hasta.z) : this.dir;
    const gira = Math.atan2(Math.sin(this.dirGolpe - this.dir), Math.cos(this.dirGolpe - this.dir));
    p.facing = this.dir + gira * ease(clamp((t - 2.0) / (T.impacto - 2.1), 0, 1));
    if (t < T.impacto) {
      const u = (t - T.salto) / (T.impacto - T.salto), a = this.desde, b = this.hasta;
      p.pos.set(lerp(a.x, b.x, u), a.y + (b.y - a.y) * u * u + 5 * u * (1 - u), lerp(a.z, b.z, u));
      if (Math.random() < 0.5) this.g.fx.sparkle(p.pos.x, p.pos.y + p.H * 0.4, p.pos.z, 0xffb13a, 1.2);
    } else {
      p.pos.copy(this.hasta);
      if (!H.pisa) { H.pisa = true; p.grounded = true; p.scriptAnim = this.anim; }
    }
  }

  // IMPACTO: la cola golpea el suelo; en este mismo fotograma salen el daño, el empuje y la onda
  golpea() {
    const d = this.def, p = this.p, g = this.g;
    p.pos.copy(this.hasta);
    const o = this.objetivo, lejos = o && !o.dead ? Math.min(d.reach, Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z)) : d.reach;
    const x = p.pos.x + Math.sin(this.dirGolpe) * lejos, z = p.pos.z + Math.cos(this.dirGolpe) * lejos, y = p.floorY(x, z, p.pos.y + 1.5);
    this.punto = V(x, y, z);
    for (const t of this.combat.inCircle(x, z, d.radius)) {
      if (Math.abs(t.pos.y - y) > 5) continue;
      this.hit(t, d.damage);
      const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z);
      this.combat.push(t, dx, dz, d.force);
      this.combat.root(t, d.stun);
      this.vfx.orb(V(t.pos.x, t.pos.y + 0.9, t.pos.z), { r: 0.3, color: 0xffa53a, opacity: 0.55, life: 0.14, grow: 1.6 });
      for (let i = 0; i < 10; i++) g.fx.rock(t.pos.x, t.pos.y + 0.4, t.pos.z);
    }
    [[d.radius, 0.42, 0xffb24a, 0.9], [d.radius * 1.25, 0.6, 0x9a7248, 0.7], [d.radius * 0.6, 0.3, 0xfff0cc, 0.8]].forEach(([r, dur, color, opacity]) => this.vfx.ring(x, null, z, { r0: 0.4, r1: r, dur, color, opacity }));
    for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * d.radius; g.fx.dustPuff(x + Math.cos(a) * r, y + 0.15, z + Math.sin(a) * r, 1.8); if (i % 2) g.fx.rock(x + Math.cos(a) * r, y + 0.2, z + Math.sin(a) * r); }
    this.cascotes(this.punto, 40, 8, 0.22);
    this.puas(this.punto, d.radius);
    audio.sfx('boom'); audio.sfx('land');
    this.shake(0.14);
  }

  // cascotes en 3D que saltan, rebotan y se deshacen (con sombra)
  cascotes(c, n, vel, tam, piso = c.y) {
    const geo = new THREE.DodecahedronGeometry(1, 0), mat = new THREE.MeshStandardMaterial({ color: 0x8a7158, roughness: 0.95, flatShading: true });
    const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
    m.userData.temp = true; m.castShadow = true; m.frustumCulled = false;
    const l = Array.from({ length: n }, () => { const a = Math.random() * Math.PI * 2, v = Math.random() * vel; return { x: c.x, y: c.y + 0.2, z: c.z, vx: Math.cos(a) * v * 0.7, vy: 2 + Math.random() * vel, vz: Math.sin(a) * v * 0.7, s: tam * (0.25 + Math.random() * Math.random()), g: Math.random() * 6 }; });
    this.vfx.add(m, 1.5, (it, dt) => {
      const d = dt || 1 / 60;
      l.forEach((e, i) => {
        e.vy -= 18 * d; e.x += e.vx * d; e.y += e.vy * d; e.z += e.vz * d;
        if (e.y < piso + e.s * 0.5) { e.y = piso + e.s * 0.5; e.vy = Math.abs(e.vy) * 0.3; e.vx *= 0.6; e.vz *= 0.6; }
        o.position.set(e.x, e.y, e.z); o.rotation.set(e.g + it.t * e.vx, it.t * 4, e.g); o.scale.setScalar(e.s * clamp((1.5 - it.t) / 0.4, 0, 1) + 1e-4); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    });
  }
  // corona de piedra que brota del suelo alrededor del golpe, de dentro hacia fuera, y se hunde
  puas(c, R) {
    const n = 30, geo = new THREE.ConeGeometry(0.34, 1, 7, 4), v = geo.attributes.position, mat = new THREE.MeshStandardMaterial({ color: 0x6e5844, roughness: 0.92, flatShading: true });
    for (let i = 0; i < v.count; i++) { // caras quebradas: mismo desplazamiento para los vértices que coinciden
      const x = v.getX(i), y = v.getY(i), z = v.getZ(i), ruido = Math.sin(x * 41 + y * 17) * Math.cos(z * 33 - y * 23);
      v.setXYZ(i, x * (1 + ruido * 0.55), y + ruido * 0.05, z * (1 + ruido * 0.55));
    }
    geo.computeVertexNormals();
    const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
    m.userData.temp = true; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    this.vfx.add(m, 1.4, (it) => {
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996, k = i / n, r = 0.8 + (R - 1) * k, u = clamp((it.t - k * 0.16) / 0.09, 0, 1) * (1 - ease(clamp((it.t - 0.85) / 0.5, 0, 1)));
        const h = (0.5 + (i % 4) * 0.22) * (1 - k * 0.4) * u;
        o.position.set(c.x + Math.cos(a) * r, c.y + h * 0.4, c.z + Math.sin(a) * r);
        o.rotation.set(Math.sin(a) * 0.45, a, -Math.cos(a) * 0.45);
        o.scale.set(u + 1e-4, h + 1e-4, u + 1e-4); o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    });
  }

  devuelveCamara() {
    if (this.distAntes === undefined) return;
    this.g.chase.distTarget = this.distAntes; this.distAntes = undefined;
  }

  cleanup() {
    const p = this.p;
    this.devuelveCamara();
    if (this.estela) { this.vfx.group.remove(this.estela.malla); this.estela.geo.dispose(); this.estela.mat.dispose(); this.estela = null; }
    if (this.roca && this.roca.manual) { this.roca.manual = false; this.roca.life = 0; this.roca.solid.dy = 0; }
    p.scriptAnim = null;
    this.clearBones();
    if (this._script) this.script(false);
  }
}
