/* DONA · PENUMBRA — PREPARACIÓN FELINA: carrera breve a cuatro patas, freno e incorporación.
   Es una capa temporal sobre los huesos que ya tiene (no toca el modelo, el rig ni las animaciones): el torso se
   echa hacia delante y las cuatro patas se apoyan en el suelo con cinemática inversa. Antes de cada fotograma los
   huesos vuelven a su sitio, así que al terminar no queda ninguna postura pegada. */
import * as THREE from 'three';
import { addExtra } from './animesp.js';
import { twoBoneIK } from '../gear/cantimplora.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = THREE.MathUtils.clamp;
const suave = (u) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const DIST = 2.2, CICLO = 0.35, APOYO = 0.4;       // metros de carrera · duración de una zancada · fracción en el suelo
const PATAS = [ // hueso alto, medio, extremo · lado · delantera · desfase del galope
  ['thigh_L', 'shin_L', 'foot_L', 'L', false, 0], ['thigh_R', 'shin_R', 'foot_R', 'R', false, 0.09],
  ['upper_arm_L', 'forearm_L', 'hand_L', 'L', true, 0.5], ['upper_arm_R', 'forearm_R', 'hand_R', 'R', true, 0.59],
];
// ACECHO (Umbra): paso de lince, tres apoyos casi siempre: trasera izq → delantera izq → trasera der → delantera der
const PASO = { thigh_L: 0, upper_arm_L: 0.25, thigh_R: 0.5, upper_arm_R: 0.75 }, APOYO_A = 0.68, DIST_A = 1.15, ZANCADAS = 1.6;
const _qp = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _ax = new THREE.Vector3();

export function puedeFelina(p) {
  const B = p.model && p.model.bones;
  return !!(B && B.root && B.thigh_L && B.upper_arm_L && p.grounded && !p.swimming && !p.fly && !p.scripted && !p.locked && p.rescueT <= 0);
}

export class Felina {
  constructor(skill, acecho = false) {
    this.acecho = acecho; this.sig = 0; this.fase = 0; this.recorrido = 0;
    this.sk = skill; const p = this.p = skill.p, m = this.m = p.model;
    this.saved = new Map();
    this.t = 0; this.q = 0; this.mezcla = 0; this.patasW = 1; this.brazosW = 1; this.freno = null;
    p.preludio = true; p.vx = p.vz = 0; m.felina = true;
    this.dir = V(Math.sin(p.facing), 0, Math.cos(p.facing));
    this.yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.facing);
    // medidas tomadas de la postura de pie (en el espacio del personaje)
    m.root.updateMatrixWorld(true);
    const inv = this.yaw.clone().invert(), W = (n) => m.bones[n].getWorldPosition(V()), L = (n) => W(n).sub(p.pos).applyQuaternion(inv);
    this.rest = {}; this.giro = {};
    for (const [a, b, c] of PATAS) { this.rest[a] = L(a); this.rest[c] = L(c); this.giro[c] = inv.clone().multiply(m.bones[c].getWorldQuaternion(new THREE.Quaternion())); }
    const largo = (a, b, c) => W(a).distanceTo(W(b)) + W(b).distanceTo(W(c));
    const cadera = this.rest.thigh_L.clone().add(this.rest.thigh_R).multiplyScalar(0.5), hombro = this.rest.upper_arm_L.clone().add(this.rest.upper_arm_R).multiplyScalar(0.5);
    const pierna = largo('thigh_L', 'shin_L', 'foot_L'), brazo = largo('upper_arm_L', 'forearm_L', 'hand_L'), torso = cadera.distanceTo(hombro);
    this.cadera = cadera; this.pieY = this.rest.foot_L.y; this.manoY = this.pieY * 0.8;
    // mandan sus brazos, mucho más cortos que las piernas: los hombros bajan hasta que las manos pisan y la cadera
    // queda apenas por encima, con las patas traseras recogidas como las de un felino
    const hombroH = brazo * 0.93 + this.manoY;
    this.caderaH = Math.min(hombroH + torso * 0.03, this.pieY + pierna * 0.85);
    this.incl = Math.acos(clamp((hombroH - this.caderaH) / torso, -0.4, 0.9)); // cuánto se echa el torso hacia delante
    // que la carrera no la lleve contra una pared, al agua ni por un desnivel
    let d = 0;
    const largoCarrera = acecho ? DIST_A : DIST;
    for (let s = 0.4; s <= largoCarrera + 0.9; s += 0.3) {
      const x = p.pos.x + this.dir.x * s, z = p.pos.z + this.dir.z * s, y = p.floorY(x, z, p.pos.y + 0.6);
      if (Math.abs(y - p.pos.y) > 0.55 || (p.world.hasWater && y < p.world.waterY - 0.25)) break;
      if (p.world.solidsNear(x - 0.35, x + 0.35, z - 0.35, z + 0.35, []).some((o) => o.y1 > y + 0.55 && o.y0 < y + p.H && x > o.x0 - 0.35 && x < o.x1 + 0.35 && z > o.z0 - 0.35 && z < o.z1 + 0.35)) break;
      d = s - 0.7;
    }
    this.dist = clamp(d, 0, largoCarrera);
    if (acecho) { this.caderaH *= 0.93; this.incl = Math.acos(clamp((hombroH - this.caderaH) / torso, -0.4, 0.9)); } // más pegada al suelo
    // el arma enfundada gira con el torso y le cruzaría la cara: durante la carrera se mantiene a su espalda
    this.fundas = []; m.root.traverse((o) => { if (o.name.startsWith('funda_')) this.fundas.push(o); });
    this.atras = () => this.restaurar();
    (m.preAnim || (m.preAnim = new Set())).add(this.atras);
    this.quitar = addExtra(m, () => this.pose());
  }

  // ---- estado (lo llama la habilidad) ----
  carrera(dt, k) {
    const p = this.p;
    this.t += dt; this.mezcla = suave(this.t / 0.13); this.q = 1;
    const FIN = 0.74, v = this.dist / (this.sk.durCarrera * (FIN + (1 - FIN) / 2));
    const paso = v * (k < FIN ? 1 : Math.max(0, (1 - k) / (1 - FIN))) * dt;
    this.vel = v;
    if (paso > 0) { p.moveAxis(this.dir.x * paso, this.dir.z * paso); p.slideTrunks(); p.pos.y = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.6); }
    if (k >= FIN && !this.freno) { // FRENO: cada pata busca su apoyo y ya no se mueve de ahí
      const queda = v * (1 - FIN) * this.sk.durCarrera / 2;
      this.freno = { t: 0, punto: {}, desde: {} };
      for (const [a, , c, , delante] of PATAS) {
        const base = delante ? V(this.rest[a].x * 0.85, this.manoY, this.cadera.z + this.hombroZ + 0.07) : V(this.rest[c].x, this.pieY, this.rest[c].z);
        this.freno.punto[c] = this.mundo(base).addScaledVector(this.dir, queda);
        this.freno.desde[c] = (this.ultimo && this.ultimo[c] ? this.ultimo[c] : this.freno.punto[c]).clone();
      }
    }
    if (this.freno) this.freno.t += dt;
  }
  // ACECHO: baja poco a poco a cuatro patas…
  descender(dt, k) { this.t += dt; this.q = 1; this.mezcla = suave(k); this.sig = suave(k); this.alza = Math.sin(clamp(k, 0, 1) * Math.PI) * 0.05; }
  // …y avanza en silencio: arranca suave, frena antes de saltar; las zancadas van ligadas a la distancia (no patina)
  acechar(dt, k) {
    const p = this.p;
    this.t += dt; this.alza = 0; this.mezcla = 1; this.q = 1; this.sig = 1;
    const s = this.dist * (k * k * (3 - 2 * k) * 0.6 + k * 0.4), paso = Math.max(0, s - this.recorrido);
    this.recorrido = s;
    if (paso > 0) { p.moveAxis(this.dir.x * paso, this.dir.z * paso); p.slideTrunks(); p.pos.y = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.6); }
    if (this.dist > 0.3) this.fase = s / (this.dist / ZANCADAS);
  }
  incorporar(dt, k) {
    this.t += dt;
    if (this.freno) this.freno.t += dt;
    const sube = suave((k - 0.14) / 0.82);                         // primero asienta el peso; luego levanta el torso
    this.q = 1 - sube;
    this.brazosW = suave((this.q - 0.35) / 0.5);                     // las patas delanteras se despegan del suelo
    this.patasW = 1 - suave((k - 0.9) / 0.1);
    this.asiento = Math.sin(clamp(k / 0.3, 0, 1) * Math.PI) * 0.06;  // transferencia de peso al frenar
  }

  // ---- capa de huesos ----
  mundo(local) {
    const w = local.clone().applyQuaternion(this.yaw).add(this.p.pos);
    w.y = this.p.floorY(w.x, w.z, this.p.pos.y + 0.6) + local.y;
    return w;
  }
  guardar(b) { if (!this.saved.has(b)) this.saved.set(b, b.quaternion.clone()); }
  restaurar() { for (const [b, q] of this.saved) b.quaternion.copy(q); this.saved.clear(); }
  girar(b, ang) { // gira el hueso sobre el eje lateral del personaje (positivo = hacia delante)
    if (!b || !ang) return;
    this.guardar(b);
    _ax.set(1, 0, 0).applyQuaternion(this.yaw); _qa.setFromAxisAngle(_ax, ang);
    b.parent.getWorldQuaternion(_qp);
    b.quaternion.premultiply(_qp).premultiply(_qa).premultiply(_qp.invert());
    b.updateMatrixWorld(true);
  }
  pose() {
    const B = this.m.bones, p = this.p, w = this.mezcla, q = this.q * w;
    if (w <= 0) return;
    const A = this.acecho;
    const fase = A ? this.fase : this.t / CICLO, corre = A ? 0.3 : this.freno ? Math.max(0, 1 - this.freno.t / 0.12) : 1;
    this.m.root.updateMatrixWorld(true);
    // torso al frente, columna que acompaña la zancada, cabeza mirando adelante y cola de contrapeso
    const onda = Math.sin(fase * Math.PI * 2) * corre;
    this.girar(B.root, this.incl * q);
    this.girar(B.spine, 0.2 * onda * q);
    this.girar(B.neck, -this.incl * (A ? 0.56 : 0.68) * q);       // en el acecho la cabeza va más baja y adelantada
    this.girar(B.head, -this.incl * (A ? 0.4 : 0.42) * q - 0.1 * onda * q);
    this.girar(B.tail_1, (-this.incl * (A ? 0.75 : 0.62) + 0.3 * Math.sin(fase * Math.PI * 2 - 1) * corre) * q);
    if (A) {
      for (const n of ['ear_L_1', 'ear_R_1']) this.girar(B[n], -0.34 * q);
      this.girar(B.tail_2, 0.5 * q); this.girar(B.tail_3, 0.55 * q); this.girar(B.tail_4, 0.35 * q); // la cola se desenrosca y queda extendida, baja
      const t = this.t * 4.2; // cola extendida y baja con un vaivén lento; los hombros suben con la pata que carga
      [B.tail_1, B.tail_2, B.tail_3, B.tail_4].forEach((b, i) => this.girarEje(b, V(0, 1, 0), 0.16 * Math.sin(t - i * 0.8) * q));
      const hombro = Math.sin(fase * Math.PI * 2) * q;
      this.girarEje(B.clavicle_L, V(0, 0, 1), (0.1 + 0.09 * hombro)); this.girarEje(B.clavicle_R, V(0, 0, 1), -(0.1 - 0.09 * hombro));
      this.girarEje(B.chest, V(0, 0, 1), 0.045 * hombro);
    }
    this.girar(B.tail_3, 0.22 * Math.sin(fase * Math.PI * 2 - 2) * corre * q);
    for (const f of this.fundas) this.girar(f, -this.incl * 0.85 * q);
    // la cadera baja hasta su altura de carrera (rebote incluido)
    const hip = B.thigh_L.getWorldPosition(V()).add(B.thigh_R.getWorldPosition(V())).multiplyScalar(0.5);
    const meta = this.mundo(V(this.cadera.x, 0, this.cadera.z));
    meta.y += THREE.MathUtils.lerp(this.cadera.y, this.caderaH + 0.05 * Math.abs(onda), this.q) - (this.asiento || 0);
    const root = B.root, mundo = root.getWorldPosition(V()).add(meta.sub(hip).multiplyScalar(w));
    root.position.copy(root.parent.worldToLocal(mundo)); root.updateMatrixWorld(true);
    this.hombroZ = B.upper_arm_L.getWorldPosition(V()).add(B.upper_arm_R.getWorldPosition(V())).multiplyScalar(0.5).sub(hip.set(p.pos.x, p.pos.y, p.pos.z)).dot(this.dir) - this.cadera.z;
    // las cuatro patas
    const apoyo = A ? APOYO_A : APOYO;
    const zancada = A ? (this.dist > 0.3 ? this.dist / ZANCADAS * APOYO_A / 2 : 0) : (this.vel || 0) * CICLO * APOYO / 2;
    this.ultimo = this.ultimo || {};
    for (const [a, b, c, lado, delante, desfase] of PATAS) {
      const peso = (delante ? this.brazosW : this.patasW) * w;
      if (peso <= 0.001) continue;
      let t;
      const u = (((fase + (A ? PASO[a] : desfase)) % 1) + 1) % 1, enSuelo = u < apoyo;
      const z = (enSuelo ? zancada * (1 - 2 * u / apoyo) : zancada * (2 * suave((u - apoyo) / (1 - apoyo)) - 1)) * (A ? this.sig : 1);
      const alto = A ? (enSuelo || !zancada ? 0 : Math.sin(((u - apoyo) / (1 - apoyo)) * Math.PI) * 0.09) * this.sig + (this.alza || 0)
        : enSuelo ? 0 : Math.sin(((u - apoyo) / (1 - apoyo)) * Math.PI) * (delante ? 0.2 : 0.17);
      const zd = A ? z : z * 0.7;
      const base = delante ? V(this.rest[a].x * 0.85, this.manoY + alto * 0.6, this.cadera.z + this.hombroZ + 0.05 + zd) : V(this.rest[c].x, this.pieY + alto, this.rest[c].z - 0.17 + z);
      t = this.mundo(base);
      if (this.freno) t = this.freno.desde[c].clone().lerp(this.freno.punto[c], suave(this.freno.t / 0.1));
      else {
        this.ultimo[c] = t.clone();
        if (!A && enSuelo && !this.huella?.[c]) this.destello(t); // el acecho es silencioso, sin efectos
        (this.huella || (this.huella = {}))[c] = enSuelo;
      }
      const alta = B[a], media = B[b], punta = B[c];
      this.guardar(alta); this.guardar(media); this.guardar(punta);
      const codo = (delante ? V(lado === 'L' ? 0.25 : -0.25, 0, -1) : V(0, 0, 1)).applyQuaternion(this.yaw).normalize();
      twoBoneIK(alta, media, punta, t, peso, codo);
      // la planta queda apoyada (las manos se doblan para pisar como patas)
      const giro = this.yaw.clone().multiply(this.giro[c]);
      if (delante) giro.premultiply(_qa.setFromAxisAngle(_ax.set(1, 0, 0).applyQuaternion(this.yaw), -1.25 * this.q));
      punta.quaternion.slerp(punta.parent.getWorldQuaternion(_qp).invert().multiply(giro), peso);
      punta.updateMatrixWorld(true);
    }
  }
  girarEje(b, eje, ang) { // como girar(), sobre un eje cualquiera del personaje
    if (!b || !ang) return;
    this.guardar(b);
    _qa.setFromAxisAngle(_ax.copy(eje).applyQuaternion(this.yaw), ang);
    b.parent.getWorldQuaternion(_qp);
    b.quaternion.premultiply(_qp).premultiply(_qa).premultiply(_qp.invert());
    b.updateMatrixWorld(true);
  }
  destello(t) { // estela plateada y violeta, muy sutil, bajo la pata que apoya
    const fx = this.sk.g.fx;
    for (let i = 0; i < 4; i++) fx.spark.emit(t.x + (Math.random() - 0.5) * 0.18, t.y - 0.03, t.z + (Math.random() - 0.5) * 0.18, -this.dir.x * 0.8, 0.25 + Math.random() * 0.5, -this.dir.z * 0.8, 0.35, 0.09, 0.02, 0xe6dcff, 0x7a4ad8, 0.75, 0, 0, 1);
  }
  fin() {
    if (!this.quitar) return;
    this.restaurar();
    this.quitar(); this.quitar = null;
    this.m.preAnim.delete(this.atras);
    this.p.preludio = false; this.m.felina = false;
  }
}
