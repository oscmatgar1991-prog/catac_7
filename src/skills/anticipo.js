/* PREPARACIÓN VISUAL previa a dos ataques (capa añadida: no cambia tiempos, daños ni los efectos originales).
   KAIRO, Coletazo Atrapador: la cola se carga de magma, la energía sigue al latigazo y estalla en el impacto.
   NILO, Blink + Onda: el agua se concentra en sus manos, gana presión y se libera justo antes de las burbujas. */
import * as THREE from 'three';
import { Nube } from './nube.js';
import { Cinta } from './dona_vfx.js';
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

// punto a lo largo de una línea quebrada (u de 0 a 1)
function sobre(pts, u, out) {
  const n = pts.length - 1, f = sat(u) * n, i = Math.min(n - 1, Math.floor(f));
  return out.lerpVectors(pts[i], pts[i + 1], f - i);
}

/* ---------- KAIRO ---------- */
export function anticipoFuego(skill) {
  const scene = skill.g.scene, camara = skill.g.camera, movil = MOVIL();
  const llamas = new Nube(movil ? 90 : 170, { c0: 0xffb414, c1: 0xf23c00, c2: 0x5a0800, op: 0.9 });
  const ascuas = new Nube(movil ? 70 : 130, { c0: 0xffe070, c1: 0xff7a00, c2: 0xb01400, op: 1 });
  const calor = new Nube(movil ? 24 : 44, { c0: 0x6a2a14, c1: 0x2a1410, c2: 0x100c0c, op: 0.3 });
  scene.add(calor.points, llamas.points, ascuas.points);
  const corrientes = [0, 1, 2].map(() => new Cinta(30, { c0: 0xffc21a, c1: 0xd81c00, op: 0 }));
  const estela = new Cinta(22, { c0: 0xff9a10, c1: 0xa80c00, op: 0 });
  for (const c of [...corrientes, estela]) scene.add(c.mesh);
  const punta = brillo(scene, 0xff4a08), golpe = brillo(scene, 0xff9a40);

  const hueso = V(), p = V(), q = V(), dir = V(), lado = V(), arriba = V();
  const cola = [], rastro = [];
  let t = 0, carga = 0, corta = false, tCorte = 0, tGolpe = -1, emite = 0, hecho = false;
  const centroGolpe = V();

  // la cola del modelo (mientras se prepara) o el tubo que sale disparado (durante el coletazo)
  const trayecto = () => {
    if (skill.tubo && !skill.tubo.dead && skill.reach > 0.05) return skill.pts;
    const huesos = skill.chain('tail_'), m = skill.p.model, fin = m && m.bones && m.bones.tail_end;
    if (fin) huesos.push(fin);
    cola.length = 0;
    if (huesos.length < 2) return null;
    m.root.updateMatrixWorld(true);
    for (const b of huesos) cola.push(b.getWorldPosition(V()));
    return cola;
  };

  const estallido = () => {
    const o = skill.target.pos;
    centroGolpe.set(o.x, o.y + 0.25, o.z); tGolpe = 0;
    const n = movil ? 26 : 48;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd(-0.2, 0.2), v = rnd(3.5, 8.5);
      llamas.emit(o.x + Math.cos(a) * 0.4, o.y + rnd(0.1, 0.4), o.z + Math.sin(a) * 0.4, Math.cos(a) * v, rnd(0.4, 2.6), Math.sin(a) * v, rnd(0.3, 0.6), 0.35, 1.35);
      ascuas.emit(o.x, o.y + 0.3, o.z, Math.cos(a) * rnd(2, 7), rnd(2.5, 7.5), Math.sin(a) * rnd(2, 7), rnd(0.5, 1.1), 0.16, 0.05);
      if (i % 3 === 0) calor.emit(o.x + Math.cos(a) * 0.7, o.y + 0.2, o.z + Math.sin(a) * 0.7, Math.cos(a) * 2, rnd(0.6, 1.6), Math.sin(a) * 2, rnd(0.6, 1), 0.6, 1.9);
    }
    skill.vfx.ring(o.x, null, o.z, { r0: 0.3, r1: 4.4, dur: 0.42, color: 0xff7a18 });
    skill.vfx.ring(o.x, null, o.z, { r0: 0.2, r1: 2.6, dur: 0.55, color: 0xffd060, opacity: 0.6 });
  };

  const fx = {
    life: 8,
    corta() { if (!corta) { corta = true; tCorte = t; } },
    update(dt) {
      t += dt;
      const etapa = skill.stageName, activo = !corta && !skill.golpe;
      if (skill.golpe && !hecho) { hecho = true; if (!skill.target.dead || tGolpe < 0) estallido(); }
      carga = etapa === 'preparar' ? suave(skill.stageK) : 1;
      const pts = activo ? trayecto() : null;
      const fuerza = pts ? carga : 0;
      if (pts) {
        // fuego y chispas que recorren la cola hacia la punta, cada vez más densos
        emite += dt * (movil ? 55 : 110) * (0.45 + 0.55 * carga);
        while (emite >= 1) {
          emite -= 1;
          const u = Math.random();
          sobre(pts, u, p); sobre(pts, u + 0.08, q); dir.subVectors(q, p).normalize().multiplyScalar(rnd(1, 3.2));
          llamas.emit(p.x + rnd(-0.12, 0.12), p.y + rnd(-0.08, 0.12), p.z + rnd(-0.12, 0.12), dir.x, dir.y + rnd(0.3, 1.3), dir.z, rnd(0.2, 0.4), 0.26 + 0.2 * carga, 0.65 + 0.3 * carga);
          if (Math.random() < 0.5) ascuas.emit(p.x, p.y, p.z, rnd(-0.9, 0.9), rnd(0.6, 2.4), rnd(-0.9, 0.9), rnd(0.35, 0.7), 0.11, 0.03);
          if (Math.random() < 0.12) calor.emit(p.x, p.y + 0.15, p.z, rnd(-0.3, 0.3), rnd(0.7, 1.4), rnd(-0.3, 0.3), 0.7, 0.3, 0.9);
        }
        // tres hilos de lava que se enroscan alrededor de la cola
        corrientes.forEach((c, k) => {
          c.trazar((u, out) => {
            sobre(pts, u, out); sobre(pts, u + 0.04, q); sobre(pts, u - 0.04, p); dir.subVectors(q, p).normalize();
            lado.set(-dir.z, 0, dir.x); if (lado.lengthSq() < 1e-4) lado.set(1, 0, 0); lado.normalize(); arriba.crossVectors(dir, lado);
            const a = u * 9 - t * 13 + (k * TAU) / 3, r = (0.3 - 0.14 * u) * (1.25 - 0.45 * carga);
            out.addScaledVector(lado, Math.cos(a) * r).addScaledVector(arriba, Math.sin(a) * r);
          }, 0.11 + 0.08 * carga, camara);
          c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.35 + 0.65 * carga;
        });
        // estela del recorrido real de la punta
        rastro.unshift(pts[pts.length - 1].clone()); if (rastro.length > 14) rastro.pop();
        // destello en la punta, que late como lava
        // fogonazos de lava que revientan en puntos sueltos de la cola
        if (Math.random() < dt * 14 * carga) { sobre(pts, Math.random(), p); skill.vfx.orb(p, { r: 0.07 + 0.08 * carga, color: 0xff6a10, opacity: 0.85, life: 0.14, grow: 1.6 }); }
        punta.position.copy(pts[pts.length - 1]);
        punta.scale.setScalar(0.2 + 0.55 * carga + 0.1 * Math.sin(t * 34) * carga);
      }
      if (!pts || etapa === 'preparar') { if (rastro.length) rastro.pop(); }
      for (const c of corrientes) if (!pts) c.mat.uniforms.uA.value *= Math.exp(-14 * dt);
      punta.material.opacity = fuerza * (0.4 + 0.3 * Math.random());
      const verEstela = rastro.length > 2 && etapa !== 'preparar';
      estela.mesh.visible = verEstela;
      if (verEstela) {
        estela.trazar((u, out) => sobre(rastro, u, out), 0.75, camara);
        estela.mat.uniforms.uT.value = t; estela.mat.uniforms.uA.value = activo ? 0.8 : 0.4;
      }
      // fogonazo del impacto
      if (tGolpe >= 0) {
        tGolpe += dt;
        const k = sat(tGolpe / 0.28);
        golpe.position.copy(centroGolpe); golpe.position.y += 0.5;
        golpe.scale.setScalar(1 + 4.5 * suave(k)); golpe.material.opacity = (1 - k) * 0.95;
      }
      llamas.update(dt, { grav: -1.2, drag: 3 });
      ascuas.update(dt, { grav: 6, drag: 1.1 });
      calor.update(dt, { grav: -0.8, drag: 1.6 });
      // se retira solo cuando ya no queda nada encendido
      if ((corta && t - tCorte > 1.3) || t > 7) this.life = 0;
    },
    end() {
      for (const n of [llamas, ascuas, calor]) { scene.remove(n.points); n.dispose(); }
      for (const c of [...corrientes, estela]) { scene.remove(c.mesh); c.geo.dispose(); c.mat.dispose(); }
      fuera(scene, punta); fuera(scene, golpe);
    },
  };
  skill.combat.linger(fx);
  return fx;
}

/* ---------- NILO ----------
   `dur`: segundos hasta la liberación (reconstrucción del cuerpo + carga); después, un estallido breve. */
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
      centro.x += Math.sin(p.facing) * 0.12; centro.z += Math.cos(p.facing) * 0.12;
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
        const fin = manos[f.mano].pos;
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
      // LIBERACIÓN: una cáscara de agua que se abre desde las manos y da paso a la onda y las burbujas
      if (r > 0) {
        if (!suelto) {
          suelto = true;
          skill.g.fx.splash(centro.x, centro.y, centro.z, 16, 0.9);
          skill.vfx.ring(p.pos.x, p.pos.y + H * 0.55, p.pos.z, { r0: 0.3, r1: 2.6, dur: 0.3, color: 0xbff6ff });
        }
        const e = 1 - (1 - r) * (1 - r);
        onda.visible = r < 1; onda.position.copy(centro); onda.scale.setScalar(0.2 + 1.5 * e);
        const u = onda.material.uniforms; u.uT.value = t * 2; u.uA.value = 0.75 * (1 - r) * (1 - r); u.uSello.value = 0.4 * (1 - r);
      }
      luz.position.copy(centro);
      luz.scale.setScalar(r > 0 ? 1.2 + 2.8 * suave(r) : 0.3 + 0.7 * presion);
      luz.material.opacity = !visible ? 0 : r > 0 ? 0.85 * (1 - r) : presion * presion * 0.45;
    },
    end() {
      for (const m of manos) { for (const h of m.hebras) h.quitar(); scene.remove(m.orbe); m.orbe.material.dispose(); fuera(scene, m.luz); }
      for (const f of afluentes) f.ch.quitar();
      G.quitar(); scene.remove(onda); onda.material.dispose(); fuera(scene, luz);
    },
  });
}
