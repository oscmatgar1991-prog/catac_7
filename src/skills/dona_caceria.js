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

export class Caceria extends Felina {
  constructor(skill) {
    super(skill, false);
    this.v = 0; this.g_ = 0; this.fase = 0; this.ciclo = 0; this.comp = 0; this.meneo = 0; this.cabeza = 0;
    this.giroV = 0; this.cara = this.p.facing; this.antes = this.p.pos.clone(); this.apoyada = {};
    this.mezcla = 0; this.q = 1; this.patasW = this.brazosW = 1;
    this.caderaH *= 0.93;
  }

  // ---- fases (las llama la habilidad; todas pasan por `medir`) ----
  medir(dt) {
    if (!(dt > 0)) return;
    const p = this.p, d = Math.hypot(p.pos.x - this.antes.x, p.pos.z - this.antes.z);
    this.antes.copy(p.pos);
    this.t += dt;
    this.v += ((d < 1 ? d / dt : 0) - this.v) * (1 - Math.exp(-14 * dt));
    this.g_ = suave((this.v - 2.6) / 4.5);                                    // 0 = paso de acecho · 1 = galope
    const hz = lerp(clamp(this.v / 0.75, 1, 3.2), 4.4, this.g_);
    this.hz = hz;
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
    const g = this.g_, t = this.t, c = this.comp, corre = suave(this.v / 1.5);
    const f = this.ciclo * Math.PI * 2, onda = Math.sin(f) * g * w;
    const lado = V(0, 1, 0), eje = V(0, 0, 1);
    const curva = clamp(this.giroV * 0.06, -0.3, 0.3) * w;
    // torso: horizontal; en el galope la columna se recoge y se extiende en cada zancada y se inclina en las curvas
    this.girar(B.root, (this.incl + 0.09 * Math.cos(f) * g) * w);
    this.girarEje(B.root, eje, -curva * 0.6 * corre);
    this.girarEje(B.root, lado, this.meneo * 0.13 * Math.sin(t * 17) * w);    // meneo de cadera antes de saltar
    this.girar(B.spine, (0.16 * (1 - g) + 0.26 * Math.sin(f) * g + 0.24 * c) * w);
    this.girar(B.chest, (-0.1 * Math.sin(f) * g) * w);
    // cabeza baja y estable, mirando al frente (y hacia donde gira)
    const baja = this.cabeza;
    this.girar(B.neck, -this.incl * 0.66 * w + 0.16 * baja - 0.06 * onda);
    this.girar(B.head, -this.incl * 0.52 * w + 0.02 * baja - 0.14 * onda + 0.12 * c);
    this.girarEje(B.head, lado, curva * 0.7);
    this.girarEje(B.neck, lado, curva * 0.4);
    // orejas: hacia la presa al acechar; hacia atrás al esprintar y al cargar
    const oreja = (0.16 * (1 - g) - 0.42 * g - 0.45 * c) * w;
    for (const n of ['ear_L_1', 'ear_R_1']) this.girar(B[n], oreja);
    // hombros de felino: suben con la pata que carga
    const hombro = Math.sin(f) * corre;
    this.girarEje(B.clavicle_L, eje, (0.1 + 0.11 * hombro) * w); this.girarEje(B.clavicle_R, eje, -(0.1 - 0.11 * hombro) * w);
    this.girarEje(B.chest, eje, 0.05 * hombro * (1 - g) * w);
    for (const fu of this.fundas) this.girar(fu, -this.incl * 0.42 * w);                 // el arma viaja tumbada sobre el lomo
    if (w <= 0) return;
    // cadera: su altura de cacería, con la suspensión del galope y el hundimiento al cargar
    const hip = B.thigh_L.getWorldPosition(V()).add(B.thigh_R.getWorldPosition(V())).multiplyScalar(0.5);
    const meta = this.suelo(V(this.cadera.x, 0, this.cadera.z));
    const respira = 0.008 * Math.sin(t * 6) * (1 - corre);
    meta.y += this.caderaH + 0.085 * g * Math.max(0, Math.sin(f + 1.9)) - 0.1 * c + respira;
    const root = B.root, mundo = root.getWorldPosition(V()).add(meta.sub(hip).multiplyScalar(w));
    root.position.copy(root.parent.worldToLocal(mundo)); root.updateMatrixWorld(true);
    this.hombroZ = B.upper_arm_L.getWorldPosition(V()).add(B.upper_arm_R.getWorldPosition(V())).multiplyScalar(0.5).sub(hip.copy(p.pos)).dot(this.dir) - this.cadera.z;
    this.cola(g, c, f, curva, w);
    // las cuatro patas
    const apoyo = lerp(0.66, 0.26, g);
    const A = clamp(this.v * apoyo / (2 * (this.hz || 1)), 0, 0.36) * suave(this.v / 0.35);
    for (const [a, b, cc, lad, delante, paso, galope] of PATAS) {
      const peso = (delante ? this.brazosW : this.patasW) * w;
      if (peso <= 0.001) continue;
      const u = (((this.ciclo + lerp(paso, galope, g)) % 1) + 1) % 1, en = u < apoyo;
      const s = en ? 0 : (u - apoyo) / (1 - apoyo);
      const z = en ? A * (1 - 2 * u / apoyo) : A * (2 * suave(s) - 1) + Math.sin(s * Math.PI) * g * (delante ? 0.17 : -0.05);
      const alto = en || A < 0.02 ? 0 : Math.sin(s * Math.PI) * lerp(0.08, delante ? 0.22 : 0.19, g);
      const base = delante
        ? V(this.rest[a].x * 0.9, this.manoY + alto * 0.75, this.cadera.z + this.hombroZ + 0.07 + z)
        : V(this.rest[cc].x * (1 + 0.12 * c), this.pieY + alto, this.rest[cc].z - 0.17 + z + 0.05 * c);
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
      if (en && this.apoyada[cc] === false && this.v > 3 && p.grounded) this.sk.g.fx.dustPuff(meta2.x, meta2.y - (delante ? this.manoY : this.pieY), meta2.z, 0.16 + 0.12 * g);
      this.apoyada[cc] = en;
    }
    // estela de energía de Umbra a máxima velocidad (discreta)
    if (g > 0.85 && this.v > 7 && Math.random() < 0.5) {
      this.sk.g.fx.spark.emit(p.pos.x - this.dir.x * 0.6 + (Math.random() - 0.5) * 0.3, p.pos.y + 0.3 + Math.random() * 0.4, p.pos.z - this.dir.z * 0.6 + (Math.random() - 0.5) * 0.3, -this.dir.x * 1.5, 0.3, -this.dir.z * 1.5, 0.3, 0.14, 0.02, 0xc9a8ff, 0x4a1a90, 0.7, 0, 0, 1);
    }
  }
  // COLA DE FELINO: en el modelo está enroscada, así que cada tramo se orienta hacia donde debe ir
  // (hacia atrás, algo alzada al acechar; tendida y de contrapeso al correr, con la punta levantada)
  cola(g, c, f, curva, w) {
    const B = this.m.bones, huesos = ['tail_1', 'tail_2', 'tail_3', 'tail_4', 'tail_5', 'tail_6', 'tail_end'].map((n) => B[n]).filter(Boolean);
    const de = new THREE.Vector3(), a = new THREE.Vector3(), meta = new THREE.Vector3(), q = new THREE.Quaternion(), padre = new THREE.Quaternion();
    for (let i = 0; i < huesos.length - 1; i++) {
      const b = huesos[i], k = i / (huesos.length - 2);
      const alza = lerp(lerp(0.7, 0.1, Math.sin(k * Math.PI * 0.8)) + 0.8 * k * k, 0.12 + 0.35 * k * k + 0.3 * Math.sin(f - 1 - i * 0.6), g) - 0.2 * c * (1 - k);
      const vaiven = Math.sin(this.t * (3.6 + 8 * this.meneo) - i * 0.7) * (0.1 + 0.3 * k) * (1 - 0.7 * g) - curva * (1.1 + 1.6 * k);
      meta.set(Math.sin(vaiven) * Math.cos(alza), Math.sin(alza), -Math.cos(vaiven) * Math.cos(alza)).applyQuaternion(this.yaw);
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
