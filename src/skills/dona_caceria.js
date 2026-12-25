/* DONA · UMBRA — MODO DE CACERÍA: se echa a cuatro patas, acecha, corre como un lince (bajo control del jugador),
   frena, se recoge y salta hacia el eclipse. Es una capa temporal sobre sus huesos (no toca modelo ni rig).
   La zancada sale de la DISTANCIA realmente recorrida: la pata apoyada retrocede a la misma velocidad que avanza
   el cuerpo, así que no patina. El desplazamiento y las colisiones son los de siempre (player.js). */
import * as THREE from 'three';
import { Felina } from './dona_felina.js';
import { twoBoneIK } from '../gear/cantimplora.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const { clamp, lerp } = THREE.MathUtils;
const suave = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const PATAS = [ // alto, medio, extremo · lado · delantera · turno al paso · turno al galope (traseras casi a la vez, luego delanteras)
  ['thigh_L', 'shin_L', 'foot_L', 'L', false, 0, 0], ['thigh_R', 'shin_R', 'foot_R', 'R', false, 0.5, 0.1],
  ['upper_arm_L', 'forearm_L', 'hand_L', 'L', true, 0.25, 0.62], ['upper_arm_R', 'forearm_R', 'hand_R', 'R', true, 0.75, 0.5],
];
const _q = new THREE.Quaternion(), _x = V(1, 0, 0);
const frac = (u) => ((u % 1) + 1) % 1;

/* GALOPE DE GUEPARDO (un ciclo, u de 0 a 1): apoyan las traseras (0–0,23) → cuerpo ESTIRADO en el aire (0,35) →
   apoyan las delanteras (0,45–0,68) → cuerpo RECOGIDO en el aire (0,85), con las traseras bajo el vientre. */
const SALIDA = { thigh_L: 0, thigh_R: 0.07, upper_arm_R: 0.45, upper_arm_L: 0.52 }; // momento en que pisa cada pata
// vuelo de cada pata: [momento propio, adelante (+) o atrás (−) del apoyo, altura]
const VUELO = {
  atras: (A) => [[0.36, -A - 0.15, 0.15], [0.56, -0.1, 0.15], [0.8, A + 0.1, 0.11]],
  delante: (A) => [[0.36, -0.1, 0.15], [0.6, -0.03, 0.17], [0.9, A + 0.2, 0.11]],
};
function zancada(u, apoyo, A, delante) { // posición de la pata en su ciclo: [z, altura]
  if (u < apoyo) return [A * (1 - 2 * u / apoyo), 0];                            // apoyada: retrocede con el suelo
  const P = [[apoyo, -A, 0], ...VUELO[delante ? 'delante' : 'atras'](A), [1, A, 0]];
  let i = 0; while (i < P.length - 2 && u > P[i + 1][0]) i++;
  const a = P[i], b = P[i + 1], antes = P[i - 1] || a, luego = P[i + 2] || b, h = b[0] - a[0], t = clamp((u - a[0]) / h, 0, 1);
  const curva = (k) => {                                                          // Catmull-Rom: sin paradas entre claves
    const m0 = (b[k] - antes[k]) / (b[0] - antes[0]) * h, m1 = (luego[k] - a[k]) / (luego[0] - a[0]) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * m1;
  };
  return [curva(1), Math.max(0, curva(2))];
}

export class Caceria extends Felina {
  constructor(skill) {
    super(skill, false);
    this.v = 0; this.g_ = 0; this.fase = 0; this.ciclo = 0; this.comp = 0; this.meneo = 0; this.cabeza = 0;
    this.giroV = 0; this.cara = this.p.facing; this.antes = this.p.pos.clone(); this.apoyada = {};
    this.mezcla = 0; this.q = 1; this.patasW = this.brazosW = 1;
    this.caderaH *= 0.93;
    this.sitio = new Map(); this.flex = 0;
    this.vertebras = ['spine', 'chest'].map((n) => this.m.bones[n]).filter(Boolean);
  }
  restaurar() { super.restaurar(); if (this.sitio) { for (const [b, v] of this.sitio) b.position.copy(v); this.sitio.clear(); } }

  // ---- fases (las llama la habilidad; todas pasan por `medir`) ----
  medir(dt) {
    if (!(dt > 0)) return;
    const p = this.p, d = Math.hypot(p.pos.x - this.antes.x, p.pos.z - this.antes.z), ch = this.sk.g.chase;
    // a esta velocidad la cámara se quedaba atrás: mientras caza acompaña parte del avance (solo aquí)
    if (p.cazando && ch && ch.pos && d < 1) { ch.pos.x += (p.pos.x - this.antes.x) * 0.55; ch.pos.z += (p.pos.z - this.antes.z) * 0.55; }
    if (p.cazando && ch && ch.dist > 4.6) ch.dist -= (ch.dist - 4.6) * Math.min(1, 8 * dt); // y un poco más cerca, para ver la zancada
    this.antes.copy(p.pos);
    this.t += dt;
    this.v += ((d < 1 ? d / dt : 0) - this.v) * (1 - Math.exp(-14 * dt));
    this.g_ = suave((this.v - 2.6) / 4.5) * (1 - (this.gu || 0));                 // 0 = paso de acecho · 1 = galope
    const hz = lerp(clamp(this.v / 0.75, 1, 3.2), 3.1, this.g_);                  // galope: zancada larga, no rápida y corta
    this.hz = hz;
    this.golpe = Math.max(0, (this.golpe || 0) - dt * 4);
    if (this.v > 0.2) this.ciclo += dt * hz;
    let giro = Math.atan2(Math.sin(p.facing - this.cara), Math.cos(p.facing - this.cara)) / dt;
    this.cara = p.facing;
    this.giroV += (clamp(giro, -8, 8) - this.giroV) * (1 - Math.exp(-8 * dt));
  }
  // 1 · primero baja la cabeza y fija la mirada; luego flexiona, echa el peso delante y apoya las manos
  bajar(dt, k) { this.medir(dt); this.cabeza = suave(k / 0.4); this.mezcla = suave((k - 0.12) / 0.88); }
  // 2 · acecho: pegada al suelo, calculando el salto (meneo de cadera)
  acechar(dt, k) { this.medir(dt); this.mezcla = this.cabeza = 1; this.meneo = Math.sin(Math.PI * clamp(k, 0, 1)); }
  // 3 · cacería: el jugador manda
  cazar(dt) { this.medir(dt); this.mezcla = 1; this.meneo = 0; }
  // 4 · frenada y 5 · carga
  frenar(dt, k) { this.medir(dt); this.mezcla = 1; this.comp = 0.45 * suave(k); }
  cargar(dt, k) { this.medir(dt); this.mezcla = 1; this.comp = 0.45 + 0.55 * suave(k); }
  // PENUMBRA: la carrera de Umbra (misma aceleración y velocidad punta) en línea recta, sin mando del jugador
  embestir(dt) {
    const p = this.p;
    this.corrido = (this.corrido || 0) + dt;
    const v = lerp(5, p.stats.speed * 1.75, suave(this.corrido / 0.8));
    const ax = p.pos.x + this.dir.x * 0.9, az = p.pos.z + this.dir.z * 0.9, ay = p.floorY(ax, az, p.pos.y + 0.6);
    const corta = Math.abs(ay - p.pos.y) > 0.9 || (p.world.hasWater && ay < p.world.waterY - 0.25); // desnivel o agua: se planta
    if (!corta && dt > 0) { p.moveAxis(this.dir.x * v * dt, this.dir.z * v * dt); p.slideTrunks(); p.pos.y = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.6); }
    this.medir(dt);
    this.mezcla = 1; this.meneo = 0;
  }
  // PENUMBRA · GUARDIA LUNAR: agazapada sobre las cuatro patas, manos abiertas, pecho y cabeza altos.
  // `gu` cuánto ha pasado del galope a la guardia · `peso` cuánto manda la postura sobre la locomoción normal
  guardia(dt, gu, peso) {
    this.medir(dt);
    this.gu = suave(gu); this.meneo = 0; this.comp = 0.45 * (1 - suave(gu));
    this.mezcla = this.cabeza = this.patasW = this.brazosW = peso;
    this.m.felina = peso > 0.5;
  }
  // PENUMBRA · ESCUDO: a cuatro patas todo el tiempo. Corriendo, el galope de Umbra (según su velocidad real);
  // quieta (`q` = 1), la Guardia Lunar. `peso` solo baja al terminar el escudo (se incorpora) o si nada/vuela.
  patrulla(dt, q, peso) {
    this.medir(dt);
    this.gu = suave(q); this.meneo = 0; this.comp = 0;
    this.mezcla = this.cabeza = this.patasW = this.brazosW = peso;
    this.m.felina = peso > 0.5;
  }
  // 6 · salta desde la postura recogida hacia la invocación (se desenrosca mientras se eleva)
  saltar(dt, k) { this.medir(dt); this.mezcla = 1 - suave(k); this.patasW = this.brazosW = 1 - suave(k * 1.3); this.comp = 1 - suave(k * 2); }

  suelo(local) { // punto del suelo bajo una posición del personaje (si se despega, las patas no se estiran al vacío)
    const w = local.clone().applyQuaternion(this.yaw).add(this.p.pos);
    w.y = Math.max(this.p.floorY(w.x, w.z, this.p.pos.y + 0.6), this.p.pos.y - 0.22) + (this.p.grounded ? 0 : this.p.pos.y - this.p.floorY(w.x, w.z, this.p.pos.y + 0.6) > 0.22 ? 0.12 : 0) + local.y;
    return w;
  }

  pose() {
    const B = this.m.bones, p = this.p, w = this.mezcla;
    this.yaw.setFromAxisAngle(V(0, 1, 0), p.facing);
    this.dir.set(Math.sin(p.facing), 0, Math.cos(p.facing));
    if (w <= 0 && this.cabeza <= 0) return;
    this.m.root.updateMatrixWorld(true);
    const av = this.aviso || 0;                                                     // SEÑAL DE ATAQUE: 0 = nada · 1 = a punto de saltar
    const gu = this.gu || 0, g = this.g_, t = this.t, c = this.comp + 0.35 * (this.golpe || 0) + 0.08 * av * (1 - g), corre = suave(this.v / 1.5) * (1 - gu);
    // en guardia: la grupa baja y el torso se levanta (los hombros siguen a la altura de sus manos)
    const torso = this.torso || (this.torso = this.cadera.distanceTo(this.rest.upper_arm_L.clone().add(this.rest.upper_arm_R).multiplyScalar(0.5)));
    const inclG = Math.acos(clamp(Math.cos(this.incl) + (0.22 * this.caderaH - 0.03) / torso, -0.4, 0.96));
    const incl = lerp(this.incl, inclG, gu);
    const f = this.ciclo * Math.PI * 2, u0 = frac(this.ciclo);
    const flex = -Math.cos((u0 - 0.35) * Math.PI * 2) * g * w * (1 - c);          // +1 columna recogida · −1 estirada
    const onda = flex;
    const lado = V(0, 1, 0), eje = V(0, 0, 1);
    const curva = clamp(this.giroV * 0.06, -0.3, 0.3) * w;
    // COLUMNA DE GUEPARDO: tres tramos (pelvis, lomo, pecho). Recogida: la grupa se mete bajo el vientre y el lomo
    // se arquea. Estirada: el lomo se abre y el pecho sale hacia delante. Las vértebras además se juntan o separan
    // un poco (solo las del tronco: patas, brazos y cabeza conservan su tamaño).
    for (const b of this.vertebras) {
      if (!flex) continue;
      this.sitio.set(b, b.position.clone());
      b.position.multiplyScalar(1 - (flex > 0 ? 0.2 : 0.3) * flex);
    }
    const arco = flex > 0 ? flex : flex * 0.55;                                    // hacia atrás se dobla menos
    this.girar(B.root, (incl - 0.42 * arco - 0.14 * c * g) * w);
    this.girarEje(B.root, eje, -curva * 0.6 * corre);
    this.girarEje(B.root, lado, this.meneo * 0.13 * Math.sin(t * 17) * w);    // meneo de cadera antes de saltar
    this.girar(B.spine, (0.16 * (1 - g) * (1 - gu) - 0.1 * gu + 0.55 * arco + 0.24 * c) * w);
    this.girar(B.chest, (0.4 * arco + 0.03 * av) * w);
    // cabeza baja y estable, mirando al frente (y hacia donde gira)
    const baja = this.cabeza;
    this.girar(B.neck, -incl * 0.66 * w + 0.16 * baja * (1 - gu) - 0.1 * gu * w - 0.28 * arco);          // compensa el lomo: la cabeza no cabecea
    this.girar(B.neck, 0.12 * av * w); this.girar(B.head, -0.12 * av * w);          // cabeza baja, mirada fija al frente
    this.girar(B.head, -incl * 0.52 * w + 0.02 * baja - 0.1 * gu * w - 0.25 * arco + 0.12 * c);
    this.girarEje(B.head, lado, curva * 0.7);
    this.girarEje(B.neck, lado, curva * 0.4);
    // orejas: hacia la presa al acechar; hacia atrás al esprintar y al cargar
    const oreja = lerp(lerp(0.16 * (1 - g) - 0.42 * g - 0.45 * c, 0.3, av), 0.26, gu) * w;
    for (const n of ['ear_L_1', 'ear_R_1']) this.girar(B[n], oreja);
    // hombros de felino: suben con la pata que carga
    const hombro = Math.sin(f) * corre;
    this.girarEje(B.clavicle_L, eje, (0.1 + 0.11 * hombro + 0.16 * av) * w); this.girarEje(B.clavicle_R, eje, -(0.1 - 0.11 * hombro + 0.16 * av) * w);
    this.girarEje(B.clavicle_L, lado, -0.22 * av * w); this.girarEje(B.clavicle_R, lado, 0.22 * av * w); // hombros adelantados
    this.girarEje(B.chest, eje, 0.05 * hombro * (1 - g) * w);
    for (const fu of this.fundas) this.girar(fu, -incl * 0.42 * w);                 // el arma viaja tumbada sobre el lomo
    if (w <= 0) return;
    // cadera: su altura de cacería, con la suspensión del galope y el hundimiento al cargar
    const hip = B.thigh_L.getWorldPosition(V()).add(B.thigh_R.getWorldPosition(V())).multiplyScalar(0.5);
    const meta = this.suelo(V(this.cadera.x, 0, this.cadera.z));
    const respira = 0.008 * Math.sin(t * 6) * (1 - corre);
    const vuelo = 0.085 * Math.max(0, -flex) + 0.06 * Math.max(0, flex);             // las dos suspensiones del galope
    meta.y += this.caderaH * (1 - 0.22 * gu) + vuelo - 0.1 * c + respira;
    const root = B.root, mundo = root.getWorldPosition(V()).add(meta.sub(hip).multiplyScalar(w));
    root.position.copy(root.parent.worldToLocal(mundo)); root.updateMatrixWorld(true);
    this.hombroZ = B.upper_arm_L.getWorldPosition(V()).add(B.upper_arm_R.getWorldPosition(V())).multiplyScalar(0.5).sub(hip.copy(p.pos)).dot(this.dir) - this.cadera.z;
    this.cola(g, c, f, curva, w);
    // las cuatro patas
    const hz = this.hz || 1, apoyoG = clamp(0.6 * hz / Math.max(this.v, 1), 0.14, 0.28);
    const A = clamp(this.v * 0.66 / (2 * hz), 0, 0.3) * suave(this.v / 0.35), AG = clamp(this.v * apoyoG / (2 * hz), 0.12, 0.3);
    for (const [a, b, cc, lad, delante, paso, galope] of PATAS) {
      const peso = (delante ? this.brazosW : this.patasW) * w;
      if (peso <= 0.001) continue;
      // paso de acecho
      const u = frac(this.ciclo + paso), enP = u < 0.66, sP = enP ? 0 : (u - 0.66) / 0.34;
      let z = enP ? A * (1 - 2 * u / 0.66) : A * (2 * suave(sP) - 1), alto = enP || A < 0.02 ? 0 : Math.sin(sP * Math.PI) * 0.08;
      let en = enP, sv = sP;
      if (g > 0) { // galope de guepardo
        const ug = frac(this.ciclo - SALIDA[a]), [zg, yg] = zancada(ug, apoyoG, AG, delante);
        z = lerp(z, zg, g); alto = lerp(alto, yg, g);
        if (g > 0.5) { en = ug < apoyoG; sv = en ? 0 : (ug - apoyoG) / (1 - apoyoG); }
      }
      const s = sv;
      const base = delante
        ? V(this.rest[a].x * (0.9 + 0.45 * gu + 0.3 * av * (1 - g)), this.manoY + alto * 0.75, this.cadera.z + this.hombroZ + 0.07 + 0.05 * gu + 0.12 * av * (1 - g) + z) // manos firmes por delante
        : V(this.rest[cc].x * (1 + 0.12 * c + 0.28 * gu), this.pieY + alto, this.rest[cc].z - 0.17 - 0.08 * gu + z + 0.05 * c);
      const punta = B[cc], alta = B[a], media = B[b];
      this.guardar(alta); this.guardar(media); this.guardar(punta);
      const meta2 = this.suelo(base);
      const codo = (delante ? V(lad === 'L' ? 0.25 : -0.25, 0, -1) : V(0, 0, 1)).applyQuaternion(this.yaw).normalize();
      twoBoneIK(alta, media, punta, meta2, peso, codo);
      const giro = this.yaw.clone().multiply(this.giro[cc]);
      if (delante) giro.premultiply(_q.setFromAxisAngle(_x.set(1, 0, 0).applyQuaternion(this.yaw), -1.25 + (en ? 0 : -0.45 * Math.sin(s * Math.PI) * g)));
      punta.quaternion.slerp(punta.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(giro), peso);
      punta.updateMatrixWorld(true);
      // polvo al pisar mientras corre
      if (en && this.apoyada[cc] === false && this.v > 3 && p.grounded) {
        const fx = this.sk.g.fx, y = meta2.y - (delante ? this.manoY : this.pieY);
        fx.dustPuff(meta2.x, y, meta2.z, 0.1 + 0.07 * g);
        for (let i = 0; i < 3; i++) fx.spark.emit(meta2.x, y + 0.04, meta2.z, (Math.random() - 0.5) * 0.9 - this.dir.x, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.9 - this.dir.z, 0.28, 0.09, 0.02, 0xd8c0ff, 0x5a22a8, 0.8, 0, 0, 1);
      }
      this.apoyada[cc] = en;
    }
    this.estela(g, flex);
  }
  // ENERGÍA DE UMBRA: se concentra en el lomo al recogerse y sale en estela al estirarse; la cola deja un hilo
  estela(g, flex) {
    const p = this.p, B = this.m.bones, fx = this.sk.g.fx, chase = this.sk.g.chase;
    const antes = this.flex; this.flex = flex;
    if (g < 0.6 || this.v < 5) return;
    const al = () => (Math.random() - 0.5);
    const lomo = B.spine.getWorldPosition(V());
    if (flex > 0.5) {                                                              // recogida: partículas que acuden al lomo
      const x = al() * 0.7, y = al() * 0.5, z = al() * 0.7;
      fx.spark.emit(lomo.x + x, lomo.y + y, lomo.z + z, -x * 4 + p.vx * 0.9, -y * 4, -z * 4 + p.vz * 0.9, 0.2, 0.09, 0.02, 0xc9a8ff, 0x4a1a90, 0.8, 0, 0, 1);
    }
    if (antes > 0 && flex <= 0) {                                                  // arranca la extensión: la energía se libera
      for (let i = 0; i < 10; i++) fx.spark.emit(lomo.x + al() * 0.25, lomo.y + al() * 0.25, lomo.z + al() * 0.25, -this.dir.x * (2 + Math.random() * 3), al() * 0.8, -this.dir.z * (2 + Math.random() * 3), 0.35, 0.13, 0.02, 0xe2d0ff, 0x4a1a90, 0.75, 0, 0, 1);
    }
    if (this.v > 7) {
      for (let i = 0; i < 3; i++) { const atras = 0.4 + i * 0.3; fx.spark.emit(p.pos.x - this.dir.x * atras + al() * 0.3, p.pos.y + 0.2 + Math.random() * 0.45, p.pos.z - this.dir.z * atras + al() * 0.3, -this.dir.x * 1.2, 0.1, -this.dir.z * 1.2, 0.34, 0.17 - i * 0.03, 0.02, 0xc9a8ff, 0x4a1a90, 0.65, 0, 0, 1); }
      if (B.tail_end) { const c = B.tail_end.getWorldPosition(V()); fx.spark.emit(c.x, c.y, c.z, 0, 0.1, 0, 0.3, 0.07, 0.01, 0xd8c0ff, 0x3a1470, 0.55, 0, 0, 1); }
      if (chase) chase.fovKick = Math.max(chase.fovKick, 4 * g);                  // ligera sensación de velocidad
    }
  }
  // COLA DE FELINO: en el modelo está enroscada, así que cada tramo se orienta hacia donde debe ir
  // (hacia atrás, algo alzada al acechar; tendida y de contrapeso al correr, con la punta levantada)
  cola(g, c, f, curva, w) {
    const B = this.m.bones, huesos = ['tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6', 'tail_end'].map((n) => B[n]).filter(Boolean);
    const de = new THREE.Vector3(), a = new THREE.Vector3(), meta = new THREE.Vector3(), q = new THREE.Quaternion(), padre = new THREE.Quaternion();
    for (let i = 0; i < huesos.length - 1; i++) {
      const b = huesos[i], k = i / (huesos.length - 2);
      const alza = lerp(lerp(lerp(0.7, 0.1, Math.sin(k * Math.PI * 0.8)) + 0.8 * k * k, 0.15 + 0.35 * k * k - 0.3 * Math.cos(f - 0.35 * Math.PI * 2 - i * 0.5), g) - 0.2 * c * (1 - k), 0.2 + 0.7 * k * k, this.gu || 0);
      const av = this.aviso || 0, tensa = lerp(alza, 0.42 + 0.3 * k, av * 0.85);   // al anticipar, la cola se tensa
      const vaiven = Math.sin(this.t * (3.6 + 8 * this.meneo + 14 * av) - i * 0.7) * (0.1 + 0.3 * k) * (1 - 0.7 * g) * (1 - 0.85 * av) - curva * (1.1 + 1.6 * k);
      meta.set(Math.sin(vaiven) * Math.cos(tensa), Math.sin(tensa), -Math.cos(vaiven) * Math.cos(tensa)).applyQuaternion(this.yaw);
      b.getWorldPosition(de); huesos[i + 1].getWorldPosition(a).sub(de);
      if (a.lengthSq() < 1e-8) continue;
      q.setFromUnitVectors(a.normalize(), meta);
      this.guardar(b);
      b.parent.getWorldQuaternion(padre);
      const local = padre.clone().invert().multiply(q).multiply(padre).multiply(b.quaternion);
      b.quaternion.slerp(local, 0.3 * Math.min(1, w));                    // solo en parte: estirada del todo, la malla se deforma
      b.updateMatrixWorld(true);
    }
  }
  girarEje(b, eje, ang) { // como girar(), sobre un eje cualquiera del personaje
    if (!b || !ang) return;
    this.guardar(b);
    const q = new THREE.Quaternion().setFromAxisAngle(eje.clone().applyQuaternion(this.yaw), ang), padre = b.parent.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.premultiply(padre).premultiply(q).premultiply(padre.invert());
    b.updateMatrixWorld(true);
  }
  fin() { if (this.p) { this.p.cazando = false; this.p.moveMul = 1; } super.fin(); }
}
