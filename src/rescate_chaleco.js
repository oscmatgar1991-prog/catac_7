/* RESCATE CON CHALECO SALVAVIDAS (solo Tsunami Strike)
   Tres personas se ahogan en agua honda. El héroe llega nadando con el chaleco puesto, se lo quita, se lo entrega y la persona se lo pone:
   deja de ahogarse, pasa de rojo a amarillo y queda lista para el rescate de siempre (no cuenta como salvada hasta llevarla al refugio).
   El chaleco que viste la persona es el mismo objeto que llevaba el héroe; entregarlo gasta ese uso y empieza su recarga. */
import * as THREE from 'three';
import { ui } from './ui.js';
import { Audio3D as audio } from './audio.js';
import { Save } from './save.js';
import { terrainH, CFG } from './terrain.js';
import { addExtra } from './skills/animesp.js';
import { twoBoneIK } from './gear/cantimplora.js';
import { fitOf } from './gear/fit.js';
import { dispose } from './gear/kit.js';

const KINDS = ['hombre', 'nina_rizos', 'nino_rojo'];      // los que se ven limpios manoteando: en los demás, al mover los brazos se estira la ropa como un velo
const REACH = 3.1;                                        // distancia máxima para poder entregarlo
const DEEP = 2.6, MARGIN = 12;                            // fondo mínimo bajo quien se ahoga (m) y distancia mínima a cualquier bajío u orilla
const T_TAKE = 0.7, T_HOLD = 1.7, T_OFFER = 2.8, T_ON = 3.9; // tocar el chaleco · quitárselo · tenderlo · puesto
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function bonesOf(root) {
  const B = {};
  root.traverse((o) => { if (o.isBone && !B[o.name]) B[o.name] = o; });
  return B;
}
/* lleva las manos a dos puntos del mundo (peso w). `yaw` = hacia dónde mira el cuerpo, para que los codos salgan hacia fuera */
function hands(B, left, right, w, yaw) {
  if (w <= 0) return;
  for (const [s, k, t] of [['L', 1, left], ['R', -1, right]]) {
    const up = B['upper_arm_' + s], fo = B['forearm_' + s], hand = B['hand_' + s];
    if (up && fo && hand) twoBoneIK(up, fo, hand, t, w, V(k * 0.75, -1, -0.15).applyAxisAngle(V(0, 1, 0), yaw).normalize());
  }
}

export class RescateChaleco {
  constructor(g) {
    this.g = g;
    this.list = [];      // personas de esta partida
    this.act = null;     // entrega en curso
  }

  reset() {
    this.cancel(true);
    for (const e of this.list) { if (e.vest) dispose(e.vest); }
    this.list = [];
  }

  setup(level) {
    this.reset();
    const g = this.g;
    if (level.id !== 'flood' || !Save.hasPrize('salvavidas')) return; // sin el chaleco conseguido no aparecen (no se podrían salvar)
    const spots = this.findSpots(KINDS.length);
    spots.forEach((s, i) => {
      const before = g.victims.length;
      g.spawnVictims([{ kind: KINDS[i], x: s.x, z: s.z, y: s.y, blockers: [], zone: 'agua' }]);
      const v = g.victims[before];
      v.id = before; v.state = 'drowning'; v.urgent = true;
      this.list.push({ v, B: bonesOf(v.root), vest: null, x: s.x, z: s.z, ph: i * 2.1 });
    });
  }

  /* puntos en mar abierto o laguna honda: nada de orillas ni bajíos. Se mide con el agua del principio (en este mundo solo sube) */
  findSpots(n) {
    const g = this.g, w = g.world, sea = w.waterY, out = [];
    const hondo = (x, z) => sea - terrainH(x, z) >= DEEP;
    const libre = (x, z, m) => {                       // todo el círculo de radio m es agua honda y sin nada que asome o quede a poca profundidad
      for (let r = 2; r <= m; r += 2) for (let a = 0; a < 16; a++) if (!hondo(x + Math.sin(a * Math.PI / 8) * r, z + Math.cos(a * Math.PI / 8) * r)) return false;
      return !(w.solidsNear && w.solidsNear(x - 4, x + 4, z - 4, z + 4, []).some((s) => s.y1 > sea - 1.8));
    };
    for (const margen of [MARGIN, 8, 6]) {             // si el mapa no diera para tres con el margen ideal, se afloja el margen, nunca la profundidad
      const cand = [];
      for (let x = -84; x <= 84; x += 4) for (let z = -84; z <= 84; z += 4) {
        if (hondo(x, z) && Math.hypot(x - CFG.START.x, z - CFG.START.z) >= 18 && libre(x, z, margen)) cand.push({ x, z, y: terrainH(x, z) });
      }
      for (let k = cand.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [cand[k], cand[j]] = [cand[j], cand[k]]; }
      for (const sep of [45, 28, 12]) {
        for (const c of cand) { if (out.length >= n) break; if (out.every((o) => Math.hypot(o.x - c.x, o.z - c.z) > sep)) out.push(c); }
        if (out.length >= n) return out;
      }
    }
    return out;
  }

  near() {
    const p = this.g.player.pos;
    let best = null, bd = REACH;
    for (const e of this.list) {
      if (e.v.state !== 'drowning') continue;
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  prompt(KEY) {
    if (this.act) return '🛟 Entregando el chaleco…';
    if (!this.near()) return null;
    const g = this.g;
    if (!g.player.swimming) return '🛟 Acércate nadando';
    return g.prem.t.salvavidas > 0 ? `${KEY('E', '🛟')} Entregar tu chaleco` : '🛟 Se ahoga · ponte el chaleco (mochila)';
  }

  /* E: empieza la entrega. Devuelve true si ha gastado la pulsación */
  tryStart() {
    const g = this.g, p = g.player, e = this.near();
    if (!e || g.state !== 'playing' || p.locked || p.scripted) return false;
    if (this.act) return true;
    if (!p.swimming) { ui.banner('find', '🛟', 'Acércate nadando'); return true; }
    if (!(g.prem.t.salvavidas > 0)) { ui.banner('find', '🛟 ¡Se está ahogando!', 'Ponte el chaleco salvavidas desde la mochila'); return true; }
    const item = g.equipo && g.equipo.takeVest();
    if (!item) return true;
    const vest = item.obj, m = p.model;
    const dx = p.pos.x - e.x, dz = p.pos.z - e.z, d = Math.hypot(dx, dz) || 1;
    const a = this.act = { e, item, vest, t: 0, from: p.pos.clone(), dir: V(dx / d, 0, dz / d), dry: 0 };
    a.yaw = Math.atan2(-a.dir.x, -a.dir.z);
    // postura de partida del chaleco, relativa al héroe (así sigue con él mientras se coloca)
    const face = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.facing), inv = face.clone().invert();
    a.wornOff = vest.position.clone().sub(p.pos).applyQuaternion(inv);
    a.wornQ = inv.clone().multiply(vest.quaternion);
    a.fit = fitOf((m.def && m.def.id) || (p.def && p.def.id)).torso;
    p.locked = true; p.vx = p.vz = 0;
    const B = m.bones;
    a.saved = new Map();
    a.off = addExtra(m, () => this.poseHero(B));
    audio.splash();
    return true;
  }

  /* brazos del héroe (se aplica después de su animación de nado) */
  poseHero(B) {
    const a = this.act;
    if (!a) return;
    for (const n of ['upper_arm_L', 'upper_arm_R', 'forearm_L', 'forearm_R', 'hand_L', 'hand_R']) {
      const b = B[n]; if (!b) continue;
      const k = a.saved.get(b);
      if (!k) a.saved.set(b, b.quaternion.clone()); else k.copy(b.quaternion);
    }
    // los héroes bajitos flotan casi hundidos: durante la entrega suben hasta asomar hombros y brazos
    const root = this.g.player.model.root;
    root.updateMatrixWorld(true);
    const hombro = B.upper_arm_L ? B.upper_arm_L.getWorldPosition(new THREE.Vector3()).y : this.g.world.waterY;
    a.lift = Math.max(0, this.g.world.waterY + 0.14 - hombro) * smooth(a.t / 0.5) * (1 - smooth((a.t - 3.3) / 0.6));
    root.position.y += a.lift;
    root.updateMatrixWorld(true);
    const w = smooth(a.t / T_TAKE) * (1 - smooth((a.t - T_OFFER) / 0.6));
    hands(B, this.grip(a, 1), this.grip(a, -1), w, this.g.player.facing);
  }
  // punto del mundo donde una mano agarra el chaleco (lado k)
  grip(a, k) {
    const T = a.fit;
    a.vest.updateMatrixWorld(true);
    return a.vest.localToWorld(V(k * T.w * 0.85, (T.top + T.bottom) * 0.5, T.front * 0.5));
  }

  /* postura que tiene el chaleco puesto en la persona: hombros y cintura de su esqueleto */
  vestOn(e, fit) {
    const v = e.v, B = e.B, h = v.height;
    const p = (b, alt) => (b ? b.getWorldPosition(new THREE.Vector3()) : alt.clone());
    const base = v.root.getWorldPosition(new THREE.Vector3());
    const chest = p(B.chest || B.spine, base.clone().add(V(0, h * 0.6, 0)));
    const l = p(B.upper_arm_L, chest.clone().add(V(h * 0.12, h * 0.1, 0))), r = p(B.upper_arm_R, chest.clone().add(V(-h * 0.12, h * 0.1, 0)));
    const sx = Math.max(l.distanceTo(r) * 0.52, h * 0.11) / fit.w, sy = (h * 0.32) / (fit.top - fit.bottom);
    const pos = V(chest.x, (l.y + r.y) / 2 + h * 0.03 - fit.top * sy, chest.z);
    return { pos, q: v.root.getWorldQuaternion(new THREE.Quaternion()), s: V(sx, sy, sx) };
  }

  cancel(silent) {
    const a = this.act;
    if (!a) return;
    this.release(a);
    const g = this.g;
    a.vest.scale.setScalar(1);
    if (g.equipo) g.equipo.returnVest(a.item);
    this.act = null;
    if (!silent) ui.banner('find', '🛟 Entrega interrumpida', 'Sigues con el chaleco puesto');
  }
  release(a) {
    const g = this.g;
    a.off();
    for (const [b, q] of a.saved) b.quaternion.copy(q);
    g.player.locked = false;
  }

  deliver(a) {
    const g = this.g, e = a.e, v = e.v;
    this.release(a);
    this.act = null;
    v.vest = true; v.urgent = false; v.state = 'waiting'; v.baseY = -30; // desde ahora flota siempre con el agua
    v.root.rotation.x = v.root.rotation.z = 0;
    v.root.attach(a.vest);
    e.vest = a.vest;
    g.equipo.giveVest();
    g.prem.endUse('salvavidas');
    g.refreshMissionHud();
    ui.banner('good', '🛟 ¡Ya flota!', `${v.info.label} está a salvo del agua. Ahora rescátale · tu chaleco: recarga ${g.prem.cdur('salvavidas')} s`);
    audio.success();
  }

  update(dt) {
    const g = this.g;
    if (!this.list.length) return;
    const sea = g.world.waterY, hide = g.arena && g.arena.active;
    for (const e of this.list) {
      const v = e.v, h = v.height, t = v.t;
      if (v.state === 'drowning') {
        v.root.visible = !hide; v.marker.visible = !hide;
        const helped = this.act && this.act.e === e;
        const calm = helped ? smooth(this.act.t / T_TAKE) : 0;
        // se hunde y sale a respirar; al recibir ayuda se calma y asoma más
        v.root.position.set(e.x + Math.sin(t * 1.3 + e.ph) * 0.12 * (1 - calm), sea - h * (0.76 - 0.1 * calm) + Math.sin(t * 3.1 + e.ph) * h * 0.06 * (1 - calm), e.z + Math.cos(t * 1.1 + e.ph) * 0.12 * (1 - calm));
        const p = g.player.pos;
        if (helped || Math.hypot(p.x - e.x, p.z - e.z) < 12) v.root.rotation.y = Math.atan2(p.x - e.x, p.z - e.z);
        v.root.rotation.x = -0.22 * (1 - calm);
        v.root.rotation.z = Math.sin(t * 2.4 + e.ph) * 0.18 * (1 - calm);
        v.setMode('wave');
        v.root.getWorldPosition(v.wpos);
        const k = Math.min(6.5, Math.max(1, Math.hypot(g.camera.position.x - v.wpos.x, g.camera.position.z - v.wpos.z) * 0.05)) * (1 + 0.14 * Math.sin(t * 9));
        v.marker.material.map = g.markerTex.urgent;
        v.marker.scale.set(k, k, 1);
        v.marker.position.y = v.markerBase + k * 0.25;
        if (Math.random() < dt * 7 * (1 - calm)) g.fx.sparkle(e.x + (Math.random() - 0.5) * 0.9, sea + 0.05, e.z + (Math.random() - 0.5) * 0.9, 0xcfefff, 2);
        this.poseVictim(e, t);
      } else if (v.state === 'waiting' && v.vest) {
        this.poseVictim(e, t);
      }
    }
    const a = this.act;
    if (!a) return;
    const p = g.player, e = a.e, move = g.lastMove || {};
    if (g.state !== 'playing') { this.cancel(true); return; }
    a.dry = p.swimming ? 0 : a.dry + dt;
    if (a.t < T_OFFER && (Math.hypot(move.x || 0, move.y || 0) > 0.5 || move.jump || p.hurtAnim > 0 || a.dry > 0.4)) { this.cancel(); return; }
    a.t += dt;
    g.prem.t.salvavidas = Math.max(g.prem.t.salvavidas, 1);   // no se desinfla a mitad de la entrega
    // el héroe se coloca de frente, a un brazo de distancia (nadando, sin saltos)
    const k = smooth(a.t / T_HOLD), want = V(e.x + a.dir.x * 0.95, 0, e.z + a.dir.z * 0.95);
    p.pos.x = THREE.MathUtils.lerp(a.from.x, want.x, k); p.pos.z = THREE.MathUtils.lerp(a.from.z, want.z, k);
    p.facing = a.yaw; p.vx = p.vz = 0;
    // recorrido del chaleco: puesto → en las manos → tendido sobre la persona → puesto en ella
    const face = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), p.facing);
    const worn = a.wornOff.clone().applyQuaternion(face).add(p.pos).add(V(0, a.lift || 0, 0)), wornQ = face.clone().multiply(a.wornQ);
    const fwd = V(0, 0, 1).applyQuaternion(face);
    const held = worn.clone().addScaledVector(fwd, 0.45);
    held.y = Math.max(worn.y + 0.1, g.world.waterY + 0.24);      // en las manos, por encima del agua: se ve el traspaso
    const on = this.vestOn(e, a.fit);
    const over = on.pos.clone().add(V(0, e.v.height * 0.34, 0));
    const one = V(1, 1, 1);
    const vest = a.vest;
    vest.visible = true;
    if (a.t < T_TAKE) { vest.position.copy(worn); vest.quaternion.copy(wornQ); vest.scale.copy(one); }
    else if (a.t < T_HOLD) { const u = smooth((a.t - T_TAKE) / (T_HOLD - T_TAKE)); vest.position.lerpVectors(worn, held, u); vest.quaternion.copy(wornQ); vest.scale.copy(one); }
    else if (a.t < T_OFFER) {
      const u = smooth((a.t - T_HOLD) / (T_OFFER - T_HOLD));
      vest.position.lerpVectors(held, over, u).y += Math.sin(u * Math.PI) * 0.12;
      vest.quaternion.copy(wornQ).slerp(on.q, u);
      vest.scale.lerpVectors(one, on.s, u);
    } else { const u = smooth((a.t - T_OFFER) / (T_ON - T_OFFER)); vest.position.lerpVectors(over, on.pos, u); vest.quaternion.copy(on.q); vest.scale.copy(on.s); }
    if (vest.userData.tick) vest.userData.tick(a.t, 1, true);
    if (a.t >= T_ON) this.deliver(a);
  }

  /* brazos de la persona: manotea mientras se ahoga, recoge el chaleco, se lo pone y flota tranquila */
  poseVictim(e, t) {
    const v = e.v, B = e.B, h = v.height, a = this.act && this.act.e === e ? this.act : null;
    if (!B.upper_arm_L || !B.upper_arm_R) return;
    v.root.updateMatrixWorld(true);
    const yaw = v.root.rotation.y;
    const at = (bone, x, y, z) => bone.getWorldPosition(new THREE.Vector3()).add(V(x, y, z).applyAxisAngle(V(0, 1, 0), yaw));
    let L, R;
    if (v.vest) {                                                            // flotando: brazos abiertos sobre el agua
      L = at(B.upper_arm_L, h * 0.17, -h * 0.1 + Math.sin(t * 1.7) * h * 0.02, h * 0.14);
      R = at(B.upper_arm_R, -h * 0.17, -h * 0.1 + Math.sin(t * 1.7 + 1.5) * h * 0.02, h * 0.14);
    } else {                                                                 // ahogándose: manotazos por encima de la cabeza
      L = at(B.upper_arm_L, h * (0.24 + 0.1 * Math.cos(t * 5.3)), h * (0.12 + 0.2 * Math.sin(t * 7.1)), h * 0.12 * Math.cos(t * 6.2));
      R = at(B.upper_arm_R, -h * (0.24 + 0.1 * Math.sin(t * 4.7)), h * (0.12 + 0.2 * Math.sin(t * 6.3 + 2.4)), h * 0.12 * Math.sin(t * 5.6));
      if (a) {
        const u = smooth((a.t - T_HOLD) / 0.6);
        L.lerp(this.grip(a, -1), u); R.lerp(this.grip(a, 1), u);              // están frente a frente: su izquierda agarra la derecha del héroe
      }
    }
    hands(B, L, R, 1, yaw);
  }
}
