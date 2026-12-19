/* LONG · DRAGÓN VIVO. Animación en tiempo real sobre el esqueleto de long.glb (no usa sus clips):
   · EN TIERRA: las cuatro patas quedan clavadas en el suelo (cinemática inversa) y dan pasos en diagonal al desplazarse;
     el cuerpo respira, cambia el peso, la cola ondula y el cuello y la cabeza siguen al héroe.
   · SE ELEVA solo para sus poderes y ataques, serpenteando; aterriza con impacto.
   El diseño no se toca: aquí solo se mueven huesos. Los huesos no tienen rotación de reposo, así que X = cabecear
   (negativo levanta), Y = girar, Z = ladear; adelante es +Z. */
import * as THREE from 'three';

const PATAS = [
  // a, b: hueso superior e inferior · c: extremo que se apoya · par: diagonal que da el paso a la vez
  { a: 'upper_arm_L', b: 'forearm_L', c: 'hand_L', par: 0 },
  { a: 'thigh_R', b: 'shin_R', c: 'foot_R', par: 0 },
  { a: 'upper_arm_R', b: 'forearm_R', c: 'hand_R', par: 1 },
  { a: 'thigh_L', b: 'shin_L', c: 'foot_L', par: 1 },
];
const COLA = ['tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6'];
const COLA_MAX = Array.from({ length: 12 }, (_, i) => `tail_${i + 1}`); // el dragón serpiente (LONG.glb) tiene hasta 12 eslabones de cola
// Imprescindibles: el cuerpo, la cabeza y al menos 6 eslabones de cola. Las patas son opcionales (el Long serpentino no las tiene).
const NECESARIOS = ['root', 'spine', 'spine2', 'chest', 'neck', 'neck2', 'head', 'head_end', 'jaw', 'hips', ...COLA];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const suave = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const giro = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _e = new THREE.Euler();
const _A = new THREE.Vector3(), _B = new THREE.Vector3(), _C = new THREE.Vector3(), _T = new THREE.Vector3();
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3();

export class LongRig {
  static crear(boss) {
    const B = {};
    boss.model.root.traverse((o) => { if (o.isBone) B[o.name] = o; });
    return NECESARIOS.every((n) => B[n]) ? new LongRig(boss, B) : null;
  }

  constructor(boss, B) {
    this.b = boss; this.B = B;
    this.lista = Object.values(B);
    for (const h of this.lista) h.userData.p0 = h.position.clone();
    // del espacio del esqueleto al del cuerpo (model.body): escala uniforme y desplazamiento
    const body = boss.model.body;
    body.position.set(0, 0, 0); body.rotation.set(0, 0, 0);
    boss.model.root.updateMatrixWorld(true);
    this.pose0();
    const r = body.worldToLocal(B.root.getWorldPosition(new THREE.Vector3()));
    const h = body.worldToLocal(B.head_end.getWorldPosition(new THREE.Vector3()));
    this.s = r.distanceTo(h) / this.pos(B.root, _A).distanceTo(this.pos(B.head_end, _B));
    this.o = r.clone().addScaledVector(this.pos(B.root, _A), -this.s);
    this.kEsc = Math.max(0.8, (boss.S && boss.S.height ? boss.S.height : 5.4) / 5.4); // las alturas de vuelo (m) crecen con el tamaño del jefe
    this.cola = COLA_MAX.filter((n) => B[n]);           // eslabones de cola presentes
    this.serp = !PATAS.every((p) => B[p.a] && B[p.b] && B[p.c]); // sin patas: dragón serpiente (cuerpo enroscado)
    this.patas = PATAS.filter((p) => B[p.a] && B[p.b] && B[p.c]).map((p) => {
      const casa = this.pos(B[p.c], new THREE.Vector3());
      casa.x *= 1.12; // apoyo un poco más abierto: postura firme
      return { ...p, A: B[p.a], Bn: B[p.b], C: B[p.c], casa, plantada: null, paso: null, mano: p.c.startsWith('hand') };
    });
    this.v = { lift: 0, crouch: 0, rear: 0, neck: 0, jaw: 0, lunge: 0, tail: 0, wave: 0, fly: 0, roll: 0, shake: 0, cola: 1, mirar: 1, lado: 0 };
    this.yaw = boss.facing; this.vel = new THREE.Vector3(); this.prev = boss.pos.clone();
    this.t = 0; this.fase = Math.random() * 6; this.mira = { y: 0, p: 0 };
    this.golpe = 0; this.golpeV = 0; this.hundir = 0; this.hundirV = 0; // muelles: sacudida al recibir daño y aterrizaje
    this.grunido = 3; this.enAire = false; this.entrada = 0; this.estado = ''; this.hitPrev = 0; this.punchPrev = 0;
    this.sinPisar = false;
  }

  pose0() { for (const h of this.lista) { h.quaternion.identity(); h.position.copy(h.userData.p0); } }
  // posición y orientación de un hueso en el espacio del esqueleto
  pos(h, out) {
    out.copy(h.position);
    for (let p = h.parent; p && p.isBone; p = p.parent) out.applyQuaternion(p.quaternion).add(p.position);
    return out;
  }
  orient(h, out) {
    out.identity();
    for (let p = h; p && p.isBone; p = p.parent) out.premultiply(p.quaternion);
    return out;
  }
  rot(nombre, x = 0, y = 0, z = 0) {
    const h = this.B[nombre]; if (!h) return;
    // serpiente: la cola tiene 12 eslabones encadenados (el giro se acumula): cada uno gira solo una parte
    const k = this.serp && nombre.startsWith('tail_') ? 0.3 : 1;
    h.quaternion.multiply(_q.setFromEuler(_e.set(x * k, y * k, z * k, 'YXZ')));
  }
  // aplica al hueso un giro expresado en el espacio del esqueleto
  girar(h, q) {
    this.orient(h.parent, _q2);
    _qi.copy(_q2).invert();
    h.quaternion.premultiply(_q2).premultiply(q).premultiply(_qi);
  }

  // dos huesos: lleva el extremo C hasta el punto T doblando por donde ya dobla la pata
  ik(pata, T) {
    const { A, Bn, C } = pata;
    this.pos(A, _A); this.pos(Bn, _B); this.pos(C, _C);
    const l1 = _A.distanceTo(_B), l2 = _B.distanceTo(_C);
    const d = clamp(_A.distanceTo(T), Math.abs(l1 - l2) + 0.004, (l1 + l2) * 0.995);
    _u.copy(_A).sub(_B).normalize(); _v.copy(_C).sub(_B).normalize();
    const ahora = Math.acos(clamp(_u.dot(_v), -1, 1)), quiero = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
    _n.crossVectors(_u, _v).normalize();
    if (_n.lengthSq() > 0.5) this.girar(Bn, _q.setFromAxisAngle(_n, quiero - ahora));
    this.pos(C, _C);
    _u.copy(_C).sub(_A).normalize(); _v.copy(T).sub(_A).normalize();
    this.girar(A, _q.setFromUnitVectors(_u, _v));
  }

  /* ---------- qué quiere hacer el cuerpo según el estado del combate ---------- */
  objetivo(dt) {
    const b = this.b, s = b.state, k = b.stateT, t = this.t;
    const o = { lift: 0, crouch: 0.004, rear: 0, neck: 0, jaw: 0.02, lunge: 0, tail: 0, wave: 0, fly: 0, roll: 0, shake: 0, cola: 1, mirar: 1, lado: 0 };
    let ritmo = 6, ritmoAire = 4;
    const rugir = (fuerza) => { o.rear = -0.3 * fuerza; o.neck = -0.3 * fuerza; o.jaw = 0.5 * fuerza; o.shake = 0.5 * fuerza; o.tail = -0.25 * fuerza; o.cola = 1.8; };
    if (b.introHold > 0 && this.entrada > 1.5) { // ya en tierra: rugido de presentación
      const u = this.entrada - 1.5;
      if (u < 0.6) { o.crouch = 0.04; o.neck = 0.2; o.lunge = -0.02; } else if (u < 2.4) rugir(1); else { o.neck = -0.12; o.jaw = 0.1; }
    } else if (s === 'enter' || (b.introHold > 0 && this.entrada <= 1.5)) { // desciende del cielo serpenteando
      const q = 1 - suave(this.entrada / 1.5);
      o.lift = 9 * q; o.fly = q > 0.04 ? 1 : 0; o.wave = q; o.neck = -0.1; o.jaw = 0.25 * q; ritmoAire = 30;
    } else if (s === 'idle' && !b.victory) {
      // nunca quieto: cada pocos segundos agacha la cabeza y gruñe
      this.grunido -= dt;
      if (this.grunido < -1.5) this.grunido = 4 + Math.random() * 4;
      if (this.grunido < 0) { o.neck = 0.3; o.jaw = 0.3 + 0.05 * Math.sin(t * 26); o.lunge = 0.025; o.crouch = 0.03; o.tail = -0.15; o.cola = 1.6; }
    } else if (s === 'tg_charge') { // anticipación: se recoge como un resorte y despega al final
      const dur = 1.1 - (b.phase - 1) * 0.15, p = k / dur;
      o.crouch = 0.085 * suave(p / 0.45) * (1 - suave((p - 0.6) / 0.4)); o.neck = 0.22; o.lunge = -0.05; o.tail = -0.35; o.jaw = 0.2;
      if (p > 0.6) { o.lift = 1.1 * suave((p - 0.6) / 0.4); o.fly = 1; }
      ritmo = 12;
    } else if (s === 'charge') { // picado: estirado y raso
      o.lift = 0.9; o.fly = 1; o.wave = 0.7; o.neck = 0.38; o.rear = 0.1; o.jaw = 0.45; o.lunge = 0.04; ritmoAire = 8;
    } else if (s === 'tg_slam') { // se encabrita y sube para descargar la tormenta
      const p = clamp(k / (0.9 - (b.phase - 1) * 0.1), 0, 1);
      o.rear = -0.55 * suave(p / 0.6); o.neck = -0.28; o.jaw = 0.45 * p; o.lift = 2.4 * suave((p - 0.3) / 0.7); o.fly = p > 0.35 ? 1 : 0; o.wave = 0.4; o.tail = 0.25; ritmo = 10; ritmoAire = 9;
    } else if (s === 'slam') { // cae con todo su peso
      o.crouch = 0.1; o.rear = 0.16; o.neck = 0.3; o.jaw = 0.5; o.shake = 0.3; ritmo = 18; ritmoAire = 16;
    } else if (s === 'sig') { // habilidad de firma: vuela
      const extra = Math.max(0, b.anim.dy); // las nubes le piden subir (metros)
      o.lift = 1.6 + Math.min(4, extra); o.fly = 1; o.wave = 1; o.jaw = 0.25 + 0.1 * Math.sin(t * 7); o.neck = -0.05; o.rear = b.anim.rx * 0.6;
    } else if (s === 'recover') {
      o.crouch = 0.035; o.neck = 0.12; o.jaw = 0.15;
    } else if (s === 'guard') { // se repliega: cabeza baja y cola por delante
      o.crouch = 0.07; o.neck = 0.42; o.lunge = -0.045; o.cola = 0.4; o.lado = 1; o.jaw = 0.18; ritmo = 10;
    } else if (s === 'stagger') { // aturdido: retrocede y sacude la cabeza
      o.rear = -0.22; o.neck = -0.1; o.shake = 1; o.jaw = 0.3; o.crouch = 0.05; o.lunge = -0.06; o.roll = 0.12 * Math.sin(k * 9); o.mirar = 0; ritmo = 14;
    } else if (s === 'enrage') { // cambio de fase: rugido en el aire
      rugir(1); o.lift = 0.8 * Math.sin(clamp(k / 0.9, 0, 1) * Math.PI); o.fly = o.lift > 0.3 ? 1 : 0; o.rear = -0.5; ritmo = 12;
    } else if (b.victory) {
      if ((t % 4) < 2.2) rugir(0.9); else { o.neck = -0.25; o.rear = -0.12; }
    }
    if (s === 'dead') { // se retuerce alzándose, se desploma y queda tendido
      const d = b.deathT; o.mirar = 0;
      if (d < 0.9) { o.lift = 1.9 * suave(d / 0.8); o.fly = 1; o.wave = 1.6; o.rear = -0.7 * suave(d / 0.7); o.neck = -0.35 + 0.3 * Math.sin(d * 13); o.jaw = 0.55; o.shake = 1; o.roll = 0.25 * Math.sin(d * 8); ritmo = 10; ritmoAire = 7; }
      else if (d < 1.5) { o.fly = 1; o.wave = 0.6; o.rear = 0.2; o.neck = 0.35; o.jaw = 0.45; o.roll = 0.2; ritmo = 8; ritmoAire = 10; }
      else { o.crouch = 0.115; o.neck = 0.78; o.jaw = 0.22; o.rear = 0.05; o.roll = 0.3; o.cola = 0.05; o.tail = 0.15; o.lado = 0.5; ritmo = 4; ritmoAire = 20; }
    }
    return { o, ritmo, ritmoAire };
  }

  /* ---------- efectos del cuerpo contra el suelo ---------- */
  polvo(x, z, n, r, k = 1) {
    const fx = this.b.ctx.fx, gy = this.b.groundY(x, z);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; fx.dustPuff(x + Math.cos(a) * r, gy + 0.2, z + Math.sin(a) * r, k); }
  }
  aterrizaje() {
    const b = this.b, c = b.ctx;
    this.hundirV = 0.9;
    this.polvo(b.pos.x, b.pos.z, 14, b.S.radius * 1.3, 1.5);
    c.game.vfx.ring(b.pos.x, null, b.pos.z, { r0: 0.6, r1: b.S.radius * 3.4, dur: 0.55, color: 0xcfeaff });
    c.chase.shake(0.32);
    c.audio.noiseBurst(0.35, 90, 0.5, 'lowpass');
  }

  update(dt) {
    const b = this.b, V = this.v, root = b.model.root, body = b.model.body;
    if (dt <= 0) return;
    this.t += dt; this.entrada += dt;
    const s = b.state;
    if (s !== this.estado) {
      if (s === 'enrage' || s === 'tg_slam') { b.ctx.audio.noiseBurst(0.7, 180, 0.4, 'lowpass'); }
      this.estado = s;
    }
    // velocidad real y giro visual con inercia (un cuerpo grande no gira de golpe)
    this.vel.lerp(_w.copy(b.pos).sub(this.prev).divideScalar(dt), 1 - Math.exp(-6 * dt)); this.prev.copy(b.pos);
    const tope = (s === 'charge' || s === 'sig' ? 9 : 2.6) * dt;
    const dy = giro(b.facing - this.yaw), paso = clamp(dy * Math.min(1, dt * 7), -tope, tope);
    this.yaw += paso;
    const virando = paso / dt, rapidez = Math.hypot(this.vel.x, this.vel.z);

    const { o, ritmo, ritmoAire } = this.objetivo(dt);
    for (const k in V) V[k] = damp(V[k], o[k], k === 'lift' ? ritmoAire : k === 'fly' || k === 'wave' ? 6 : ritmo, dt);
    const enAire = V.lift > 0.25;
    if (this.enAire && !enAire) { if (s !== 'dead' || b.deathT > 0.9) this.aterrizaje(); }
    else if (!this.enAire && enAire) this.polvo(b.pos.x, b.pos.z, 10, b.S.radius, 1.2);
    this.enAire = enAire;

    // muelles de impacto
    if (b.hitAnimT > this.hitPrev + 0.05) { this.golpeV += 5; }
    if ((b.punch || 0) > this.punchPrev + 0.2) { this.golpeV += 3; }
    this.hitPrev = b.hitAnimT; this.punchPrev = b.punch || 0;
    const h = Math.min(dt, 1 / 30);
    this.golpeV += (-90 * this.golpe - 11 * this.golpeV) * h; this.golpe += this.golpeV * h;
    this.hundirV += (-110 * this.hundir - 13 * this.hundirV) * h; this.hundir = clamp(this.hundir + this.hundirV * h, -0.05, 0.12);

    // transformaciones del modelo completo
    const gy = b.groundY(b.pos.x, b.pos.z);
    const pk = b.punch > 0 ? b.punch * b.punch : 0;
    const flota = V.fly * Math.sin(this.t * 2.1) * 0.22;
    root.position.set(b.pos.x + (b.punchDx || 0) * pk * 0.35, gy + V.lift * this.kEsc + flota - (b.riseY || 0), b.pos.z + (b.punchDz || 0) * pk * 0.35);
    root.rotation.set(0, this.yaw, 0);
    root.scale.setScalar(b.baseScale);
    body.position.set(0, 0, 0);
    body.rotation.set(0, b.anim.spin || 0, V.fly * clamp(-virando * 0.16, -0.3, 0.3));
    root.updateMatrixWorld(true);

    /* ---------- postura ---------- */
    this.pose0();
    const B = this.B, t = this.t, resp = Math.sin(t * 1.9), peso = Math.sin(t * 0.63);
    this.fase += dt * (2.2 + rapidez * 0.5 + V.wave * 3);
    const andar = clamp(rapidez / 3, 0, 1) * (1 - V.fly), trote = Math.sin(t * (4 + rapidez * 1.6));
    // cuerpo: agacharse, peso de una pata a otra, respirar y encabritarse girando sobre la cadera
    const rear = V.rear - this.golpe * 0.05;
    _q.setFromEuler(_e.set(rear, 0, V.roll + peso * 0.025 * (1 - V.fly), 'YXZ'));
    const cadera = _A.copy(B.hips.userData.p0), nuevo = _B.copy(cadera).applyQuaternion(_q).negate().add(cadera);
    B.root.position.add(nuevo);
    const ch = this.serp ? 0.3 : 1; // la serpiente se agacha menos (su base ya descansa en el suelo)
    B.root.position.y += (-V.crouch - this.hundir) * ch + resp * 0.005 + trote * 0.006 * andar;
    B.root.position.x += peso * 0.012 * (1 - V.fly);
    B.root.position.z += V.lunge - this.golpe * 0.02;
    B.root.quaternion.copy(_q);
    // columna: respiración, curva al girar, contoneo al andar y onda de serpiente al volar
    const curva = clamp(virando * 0.09, -0.22, 0.22), contoneo = Math.sin(t * (4 + rapidez * 1.6) * 0.5) * 0.07 * andar;
    const onda = (i) => Math.sin(this.fase * 1.5 - i * 0.85);
    ['spine', 'spine2', 'chest'].forEach((n, i) => this.rot(n, onda(i) * 0.14 * V.wave + resp * 0.012 * (i - 1) - V.crouch * 0.3, curva / 3 + contoneo * (i - 1) + Math.sin(this.fase * 0.75 - i * 0.7) * 0.07 * V.wave));
    // cuello y cabeza: miran al héroe (con sus límites) y lo observan moviéndose despacio
    const obj = b.tpos;
    let my = 0, mp = 0;
    if (obj) {
      const dx = obj.x - b.pos.x, dz = obj.z - b.pos.z, dist = Math.hypot(dx, dz);
      my = clamp(giro(Math.atan2(dx, dz) - this.yaw), -1.1, 1.1);
      mp = clamp(Math.atan2(gy + V.lift + b.S.height * 0.55 - (obj.y + 1), Math.max(2, dist)) * 0.6, -0.3, 0.35);
    }
    const ojeo = (Math.sin(t * 0.8) * 0.16 + Math.sin(t * 1.7) * 0.06) * (s === 'idle' ? 1 : 0.3);
    this.mira.y = damp(this.mira.y, (my + ojeo) * V.mirar, 3.2, dt); this.mira.p = damp(this.mira.p, mp * V.mirar, 3, dt);
    const sacude = V.shake * Math.sin(t * 17), dolor = this.golpe;
    const reparto = { neck: 0.3, neck2: 0.33, head: 0.37 };
    let i = 0;
    for (const n in reparto) {
      const w = reparto[n], cuello = n === 'head' ? -V.neck * 0.45 : V.neck * 0.72; // la cabeza compensa: sigue mirando al frente
      this.rot(n, this.mira.p * w + cuello + Math.sin(t * 1.9 - 0.6 * i) * 0.025 + onda(i + 3) * 0.11 * V.wave - dolor * 0.14, this.mira.y * w + sacude * 0.16 * (i ? 1 : 0.5), Math.sin(t * 0.9 + i) * 0.02 + sacude * 0.07);
      i++;
    }
    this.rot('jaw', clamp(V.jaw + Math.max(0, dolor) * 0.3, 0, 0.5) * 0.62);
    // melena: flota y se arrastra con el movimiento
    const viento = 0.07 + rapidez * 0.02 + V.fly * 0.1;
    ['mane_1', 'mane_2'].forEach((n, j) => this.rot(n, Math.sin(t * 3.1 - j * 1.3) * viento - rapidez * 0.015, Math.sin(t * 2.3 + j) * viento - curva * 0.5 + sacude * 0.2, 0));
    // cola: onda que viaja hacia la punta, contrapeso en los giros y latigazo al enfurecerse
    const amp = 0.1 * V.cola + 0.05 * V.wave, vel = 1.7 + V.cola * 0.7 + rapidez * 0.25;
    this.cola.forEach((n, j) => {
      const base = j === 0 ? -rear * 0.85 : 0; // al encabritarse, la cola sigue apoyada atrás
      this.rot(n, base + V.tail * 0.2 * (j < 3 ? 1 : -0.3) + onda(j + 6) * 0.13 * V.wave + Math.sin(t * vel * 0.6 - j * 0.6) * amp * 0.35,
        Math.sin(t * vel - j * 0.75) * amp * (0.6 + j * 0.16) - curva * 0.35 + V.lado * 0.3);
    });
    this.patasUpdate(dt, V, rapidez, gy);
  }

  patasUpdate(dt, V, rapidez, gy) {
    const b = this.b, body = b.model.body, B = this.B;
    const enTierra = 1 - suave((V.lift - 0.05) / 0.5);
    const lanzando = this.patas.filter((p) => p.paso).map((p) => p.par);
    this.patas.forEach((p, n) => {
      // punto del suelo que le corresponde a esta pata ahora mismo
      const casa = body.localToWorld(_w.copy(p.casa).multiplyScalar(this.s).add(this.o));
      const alto = p.casa.y * this.s * b.baseScale;
      casa.y = b.groundY(casa.x, casa.z) + alto;
      if (enTierra < 0.5 || !p.plantada) { p.plantada = (p.plantada || new THREE.Vector3()).copy(casa); p.paso = null; }
      else if (!p.paso) {
        const lejos = Math.hypot(casa.x - p.plantada.x, casa.z - p.plantada.z);
        const libre = !lanzando.includes(1 - p.par);
        if ((lejos > 0.5 && libre) || lejos > 1.7) {
          p.paso = { u: 0, desde: p.plantada.clone(), dur: clamp(0.34 - rapidez * 0.025, 0.2, 0.34) };
          lanzando.push(p.par);
        }
      }
      let alzar = 0;
      if (p.paso) {
        p.paso.u = Math.min(1, p.paso.u + dt / p.paso.dur);
        const u = suave(p.paso.u), hacia = _T.copy(casa).addScaledVector(this.vel, 0.14); // pisa un poco por delante
        p.plantada.lerpVectors(p.paso.desde, hacia, u);
        p.plantada.y = THREE.MathUtils.lerp(p.paso.desde.y, casa.y, u);
        alzar = Math.sin(p.paso.u * Math.PI) * 0.42;
        if (p.paso.u >= 1) { p.paso = null; this.polvo(p.plantada.x, p.plantada.z, 3, 0.3, 0.6); }
      }
      // en el aire las patas cuelgan sueltas y se balancean
      const vuelo = 1 - enTierra;
      if (vuelo > 0.001) {
        const osc = Math.sin(this.t * 3 + n * 1.7) * 0.12, delante = p.mano;
        this.rot(p.a, (delante ? 0.45 : 0.35) * vuelo + osc * vuelo);
        this.rot(p.b, (delante ? -0.25 : 0.3) * vuelo - osc * 0.6 * vuelo);
        this.rot(p.c, 0.35 * vuelo);
      }
      if (enTierra <= 0.001) return;
      // encabritado: las patas delanteras sueltan el suelo y arañan el aire
      const zarpa = p.mano ? suave((-V.rear - 0.12) / 0.3) : 0;
      if (zarpa > 0.99) { this.rot(p.a, -0.35 + Math.sin(this.t * 8 + n * 2) * 0.18); this.rot(p.b, 0.25); this.rot(p.c, 0.3); return; }
      _T.copy(p.plantada); _T.y += alzar;
      body.worldToLocal(_T).sub(this.o).divideScalar(this.s);
      this.pos(p.C, _C);
      _T.lerp(_C, Math.max(1 - enTierra, zarpa));
      this.ik(p, _T);
      // la zarpa queda plana sobre el suelo (se levanta un poco al dar el paso)
      this.orient(p.C.parent, _q2).invert();
      p.C.quaternion.copy(_q2);
      if (alzar > 0) this.rot(p.c, alzar * 0.9);
      if (zarpa > 0) this.rot(p.c, 0.3 * zarpa);
    });
  }
}
