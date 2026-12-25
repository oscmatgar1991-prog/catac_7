/* PREPARACIÓN VISUAL de las burbujas de Nilo: el agua se arremolina en sus manos, converge delante de él, gana
   presión y se libera justo antes de la onda. Solo es una capa añadida: la onda y las burbujas son las de siempre. */
import * as THREE from 'three';
import { chorro, gotas, pielAgua, ESFERA } from './aguagfx.js';
import { glowSprite } from '../blobfx.js';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.min(1, Math.max(0, v));
const suave = (v) => { v = sat(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const MOVIL = () => navigator.maxTouchPoints > 0;
const V = () => new THREE.Vector3();

const brillo = (scene, color) => { const s = glowSprite(color); s.visible = true; s.renderOrder = 9; s.material.opacity = 0; scene.add(s); return s; };
const fuera = (scene, s) => { scene.remove(s); s.material.dispose(); };

// `dur`: segundos hasta la liberación; después, un estallido breve.
export function anticipoAgua(skill, dur) {
  const scene = skill.g.scene, p = skill.p, H = p.H, movil = MOVIL(), SUELTA = 0.5;
  const manos = ['L', 'R'].map((S, s) => ({
    S, s,
    hebras: [0, 1, 2].map(() => chorro(scene, movil ? 20 : 30, 5)),
    orbe: new THREE.Mesh(ESFERA, pielAgua()),
    luz: brillo(scene, 0x35d8ff),
    pos: V(),
  }));
  for (const m of manos) { m.orbe.renderOrder = 9; scene.add(m.orbe); }
  // corrientes que llegan desde alrededor y convergen en las manos
  const afluentes = Array.from({ length: movil ? 4 : 6 }, (_, i, a) => ({ ch: chorro(scene, movil ? 18 : 28, 5), mano: i % 2, a: (i / 6) * TAU + rnd(-0.3, 0.3), r: rnd(1.4, 2.2), y: rnd(0.05, 0.5), ret: rnd(0, 0.22) }));
  const nG = movil ? 36 : 70, G = gotas(scene, nG, 0xbff6ff, 0.85);
  const semillas = Array.from({ length: nG }, (_, i) => ({ mano: i % 2, th: rnd(0, TAU), ph: Math.acos(rnd(-1, 1)), v: rnd(1.6, 3.2), f: rnd(0, 1), s: rnd(0.014, 0.038), vs: rnd(2.5, 6) }));
  const onda = new THREE.Mesh(ESFERA, pielAgua()); onda.renderOrder = 9; onda.visible = false; scene.add(onda);
  const luz = brillo(scene, 0xaef4ff);
  const presionEsf = new THREE.Mesh(ESFERA, pielAgua()); presionEsf.renderOrder = 9; presionEsf.visible = false; scene.add(presionEsf);
  const centro = V(), ini = V(), ctrl = V();
  let t = 0, suelto = false;

  const manoEn = (m, out) => {
    const B = p.model && p.model.bones, b = B && (B[`metacarpo_${m.S}`] || B[`hand_${m.S}`]);
    if (b) { p.model.root.updateMatrixWorld(true); return b.getWorldPosition(out); }
    const lado = m.S === 'L' ? 1 : -1;
    return out.set(p.pos.x + Math.cos(p.facing) * 0.35 * lado, p.pos.y + H * 0.55, p.pos.z - Math.sin(p.facing) * 0.35 * lado);
  };

  skill.combat.linger({
    life: dur + SUELTA,
    update(dt) {
      t += dt;
      const k = sat(t / dur), presion = suave(k), r = sat((t - dur) / SUELTA);
      const visible = !p.pose.hidden;
      for (const m of manos) manoEn(m, m.pos);
      centro.addVectors(manos[0].pos, manos[1].pos).multiplyScalar(0.5);
      centro.set(p.pos.x + Math.sin(p.facing) * H * 0.42, p.pos.y + (p.pose.dy || 0) + H * 0.6, p.pos.z + Math.cos(p.facing) * H * 0.42);
      for (const m of manos) {
        const R = (0.05 + 0.13 * presion) * (1 + 0.1 * Math.sin(t * 22 + m.s * 2)) * (1 - suave(r / 0.35));
        m.orbe.visible = visible && R > 0.005;
        m.orbe.position.copy(m.pos); m.orbe.scale.setScalar(R + 1e-4); m.orbe.rotation.y = t * 5;
        const u = m.orbe.material.uniforms; u.uT.value = t * 2.2; u.uA.value = 1; u.uSello.value = presion * presion * 0.7;
        // tres corrientes que giran apretándose alrededor de cada mano
        m.hebras.forEach((h, j) => {
          const op = presion * (1 - suave(r / 0.3));
          h.mesh.visible = visible && op > 0.02;
          if (!h.mesh.visible) return;
          const gira = t * (9 + j * 2.5) * (m.s ? -1 : 1) + j * 2.1, Rg = lerp(0.62, 0.24, presion) * (1 + j * 0.16);
          h.actualiza((w, out) => {
            const a = gira + w * TAU * 0.78, rr = Rg * (1 - 0.35 * w), c = Math.cos(a) * rr, s = Math.sin(a) * rr;
            const incl = j - 1;
            out.set(m.pos.x + c, m.pos.y + s * 0.6 * incl + (w - 0.5) * 0.18, m.pos.z + s * (incl ? 0.7 : 1));
          }, 0.026 + 0.016 * presion, t, op);
        });
        m.luz.position.copy(m.pos);
        m.luz.scale.setScalar(0.25 + 0.6 * presion + 0.08 * Math.sin(t * 30));
        m.luz.material.opacity = visible ? presion * 0.75 * (1 - suave(r / 0.4)) : 0;
      }
      for (const f of afluentes) {
        const av = sat((t - f.ret) / Math.max(0.15, dur * 0.7)), cola = suave((t - f.ret - dur * 0.45) / (dur * 0.55));
        f.ch.mesh.visible = visible && av > 0.01 && cola < 0.99 && r <= 0;
        if (!f.ch.mesh.visible) continue;
        const fin = centro;
        ini.set(p.pos.x + Math.cos(f.a) * f.r, p.pos.y + f.y, p.pos.z + Math.sin(f.a) * f.r);
        ctrl.set(p.pos.x + Math.cos(f.a + 1.3) * f.r * 0.75, p.pos.y + H * 0.85, p.pos.z + Math.sin(f.a + 1.3) * f.r * 0.75);
        f.ch.actualiza((w, out) => {
          const s = lerp(cola * av, av, w), m = 1 - s;
          out.set(ini.x * m * m + ctrl.x * 2 * m * s + fin.x * s * s, ini.y * m * m + ctrl.y * 2 * m * s + fin.y * s * s, ini.z * m * m + ctrl.z * 2 * m * s + fin.z * s * s);
          out.y += Math.sin(s * 14 - t * 16) * 0.07 * Math.sin(Math.PI * s);
        }, 0.05, t, 0.95);
      }
      // gotas: caen hacia las manos y, al liberarse, salen despedidas
      G.actualiza((i, o) => {
        const s = semillas[i], fin = manos[s.mano].pos;
        if (!visible) return;
        const sx = Math.sin(s.ph) * Math.cos(s.th + t * 2), sy = Math.cos(s.ph), sz = Math.sin(s.ph) * Math.sin(s.th + t * 2);
        if (r > 0) {
          const d = r * SUELTA * s.vs;
          o.position.set(fin.x + sx * d, fin.y + sy * d * 0.6 - 4 * (r * SUELTA) ** 2, fin.z + sz * d);
          o.scale.setScalar(s.s * (1 - r) + 1e-4);
        } else {
          const fase = (s.f + t * s.v) % 1, d = (1 - fase) * lerp(1.1, 0.6, presion);
          o.position.set(fin.x + sx * d, fin.y + sy * d, fin.z + sz * d);
          o.scale.setScalar(s.s * presion * Math.sin(Math.PI * fase) + 1e-4);
        }
      });
      if (visible && r <= 0 && Math.random() < dt * 40 * presion) skill.g.fx.sparkle(centro.x + rnd(-0.6, 0.6), centro.y + rnd(-0.4, 0.5), centro.z + rnd(-0.6, 0.6), Math.random() < 0.6 ? 0x8ff6ff : 0xffffff, 0.9);
      const Rp = (0.04 + 0.17 * presion * presion) * (1 + 0.12 * Math.sin(t * 26)) * (1 - suave(r / 0.25));
      presionEsf.visible = visible && k > 0.2 && Rp > 0.01;
      presionEsf.position.copy(centro); presionEsf.scale.setScalar(Rp + 1e-4); presionEsf.rotation.y = -t * 6;
      { const u = presionEsf.material.uniforms; u.uT.value = t * 2.6; u.uA.value = 1; u.uSello.value = presion * presion * 0.8; }
      // LIBERACIÓN: una cáscara de agua que se abre desde las manos y da paso a la onda y las burbujas
      if (r > 0) {
        if (!suelto) {
          suelto = true;
          skill.g.fx.splash(centro.x, centro.y, centro.z, 16, 0.9);
          skill.vfx.ring(p.pos.x, p.pos.y + H * 0.55, p.pos.z, { r0: 0.3, r1: 2.6, dur: 0.3, color: 0xbff6ff });
        }
        const e = 1 - (1 - r) * (1 - r);
        onda.visible = r < 1; onda.position.copy(centro); onda.scale.setScalar(0.2 + 0.85 * e);
        const u = onda.material.uniforms; u.uT.value = t * 2; u.uA.value = 0.75 * (1 - r) * (1 - r); u.uSello.value = 0.4 * (1 - r);
      }
      luz.position.copy(centro);
      luz.scale.setScalar(r > 0 ? 0.9 + 1.5 * suave(r) : 0.25 + 0.55 * presion);
      luz.material.opacity = !visible ? 0 : r > 0 ? 0.85 * (1 - r) : presion * presion * 0.45;
    },
    end() {
      for (const m of manos) { for (const h of m.hebras) h.quitar(); scene.remove(m.orbe); m.orbe.material.dispose(); fuera(scene, m.luz); }
      for (const f of afluentes) f.ch.quitar();
      G.quitar(); scene.remove(onda); onda.material.dispose(); scene.remove(presionEsf); presionEsf.material.dispose(); fuera(scene, luz);
    },
  });
}
