/* 💠 NÚCLEO DE REGENERACIÓN (cápsula de resurrección): soporte dorsal, cámara abierta con cristal de vida, tres anillos de contención que
   giran, carcasa mecánica, conductos, indicadores de carga y holograma. Secuencia de activación:
   núcleo → indicadores → anillos → pulso → energía → completado. La mecánica de revivir no cambia (premios.js). */
import * as THREE from 'three';
import { V, PAL, Bag, plate, rbox, cyl, ball, torus, gem, tube, clamp01, smooth, DEG } from './kit.js';

export const CAP_ACT = 2.2;   // s que dura la secuencia de activación

export function buildCapsula(fit) {
  const s = 1.22 * Math.min(1.15, Math.max(0.62, fit.hand));
  const g = new THREE.Group(), body = new THREE.Group(); body.scale.setScalar(s); g.add(body);
  const W = PAL.ceramica(), S = PAL.plata(), K = PAL.negro(), G = PAL.oro(), B = PAL.azul(), V1 = PAL.luz(0x9a6bff, 1.2), E = PAL.eter();
  const bag = new Bag();
  // placa de anclaje (queda contra la espalda: +Z)
  bag.add(rbox(0.11, 0.17, 0.028), K, { z: 0.075 });
  bag.add(rbox(0.07, 0.11, 0.024), S, { z: 0.062 });
  // tapa superior y base
  for (const d of [1, -1]) {
    bag.add(cyl(d > 0 ? 0.048 : 0.072, d > 0 ? 0.072 : 0.048, 0.038, 8), W, { y: d * 0.128 });
    bag.add(cyl(0.077, 0.077, 0.016, 24), K, { y: d * 0.103 });
    bag.add(torus(0.074, 0.006, 8, 32), G, { y: d * 0.095, rx: Math.PI / 2 });
    bag.add(cyl(0.024, 0.03, 0.022, 12), S, { y: d * 0.155 });
    bag.add(gem(0.017), E, { y: d * 0.176 });
    bag.add(rbox(0.045, 0.03, 0.06), S, { y: d * 0.105, z: 0.052 });
  }
  // tres nervios curvos de contención (abiertos por delante para ver el núcleo)
  for (const a of [58, -58, 180]) {
    const dir = V(Math.sin((a + 180) * DEG), 0, Math.cos((a + 180) * DEG));
    const pts = [-0.11, -0.065, 0, 0.065, 0.11].map((y) => dir.clone().multiplyScalar(0.074 + 0.022 * Math.cos(y / 0.11 * Math.PI / 2)).setY(y));
    bag.add(tube(pts, 0.0095, 20, 8), W);
    bag.add(tube(pts.map((p) => p.clone().add(V(p.x, 0, p.z).normalize().multiplyScalar(0.01))), 0.0035, 20, 5), G);
    const mid = dir.clone().multiplyScalar(0.098);
    bag.add(rbox(0.022, 0.05, 0.016), B, { x: mid.x, z: mid.z, ry: Math.atan2(dir.x, dir.z) });
  }
  // conductos hacia la placa
  for (const x of [-1, 1]) {
    bag.add(tube([V(x * 0.05, 0.11, 0.02), V(x * 0.098, 0.07, 0.05), V(x * 0.05, 0.03, 0.074)], 0.007, 18, 6), S);
    bag.add(tube([V(x * 0.05, -0.11, 0.02), V(x * 0.095, -0.06, 0.055), V(x * 0.048, -0.02, 0.074)], 0.0055, 18, 6), G);
  }
  bag.into(body);
  // cámara: vidrio y cristal de vida
  const glass = new THREE.Mesh(cyl(0.056, 0.056, 0.17, 24, true), PAL.cristal(0x6a4bd8, 0x1a0f4a)); glass.material.opacity = 0.16; glass.material.side = THREE.DoubleSide; body.add(glass);
  const coreM = PAL.luz(0x22b8ff, 0.9); coreM.color.set(0x2a6cff); coreM.roughness = 0.08; coreM.flatShading = true;
  const core = new THREE.Mesh(gem(0.029), coreM); core.scale.set(0.85, 1.6, 0.85); body.add(core);
  const shellM = PAL.brillo(0x6a3cff, 0.1);
  const aura = new THREE.Mesh(ball(0.048, 16, 12), shellM); body.add(aura);
  const rings = [[0.052, S, 0.0042], [0.047, G, 0.0036], [0.043, V1, 0.0028]].map(([r, m, t]) => { const x = new THREE.Mesh(torus(r, t, 6, 36), m); body.add(x); return x; });
  // indicadores de carga (se encienden uno a uno)
  const leds = [0, 1, 2, 3, 4].map((i) => { const m = PAL.luz(0x4dffb0, 0.2); const x = new THREE.Mesh(rbox(0.016, 0.014, 0.008), m); x.position.set(-0.064, -0.048 + i * 0.024, -0.055); x.rotation.y = 50 * DEG; body.add(x); return x; });
  // pulso de anillos y holograma
  const pulse = new THREE.Mesh(torus(0.09, 0.006, 6, 48), PAL.brillo(0x7ff4ff, 0.0)); pulse.rotation.x = Math.PI / 2; body.add(pulse);
  const holo = new THREE.Group(); holo.position.y = 0.4; holo.visible = false; g.add(holo);
  const hm = new THREE.MeshBasicMaterial({ color: 0x7ff4ff, transparent: true, opacity: 0.25, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), hm); holo.add(disc);
  const hr = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.2, 48), hm.clone()); hr.material.opacity = 0.9; holo.add(hr);
  const cross = new THREE.Group(); holo.add(cross);
  for (const [w, h] of [[0.045, 0.18], [0.18, 0.045]]) { const m = hm.clone(); m.opacity = 0.85; cross.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)); }
  holo.traverse((o) => { o.renderOrder = 21; });
  g.userData = {
    /* open 0..1 = holograma · act = segundos desde que empezó la activación (o ≥ CAP_ACT si ya terminó) */
    tick(t, open, act = CAP_ACT) {
      const a = clamp01(act / CAP_ACT), on = a < 1;
      const boost = on ? Math.sin(Math.PI * clamp01(a / 0.95)) : 0;
      coreM.emissiveIntensity = 0.75 + 0.35 * Math.sin(t * 3.2) + boost * 2.6 + open * 0.6;
      core.rotation.y = t * (1.1 + boost * 6);
      core.position.y = 0.006 * Math.sin(t * 2);
      shellM.opacity = 0.07 + 0.05 * Math.sin(t * 3.2) + boost * 0.4;
      aura.scale.setScalar(1 + 0.08 * Math.sin(t * 3.2) + boost * 0.5);
      const spin = t * 0.7 + (on ? smooth((a - 0.35) / 0.5) * 9 : 0);
      rings[0].rotation.set(Math.PI / 2 + 0.35 * Math.sin(spin * 0.9), spin, 0);
      rings[1].rotation.set(spin * 1.3, 0.6, spin * 0.4);
      rings[2].rotation.set(0.5, spin * 1.7, Math.PI / 2 + spin);
      leds.forEach((l, i) => { l.material.emissiveIntensity = on ? (a > 0.1 + i * 0.09 ? 2.4 : 0.1) : 1.1 + 0.25 * Math.sin(t * 2 - i * 0.6); });
      E.emissiveIntensity = 1.2 + 0.4 * Math.sin(t * 2.2) + boost * 2;
      V1.emissiveIntensity = 1 + boost * 2.5;
      const pu = clamp01((a - 0.55) / 0.4);
      pulse.visible = on && pu > 0;
      pulse.scale.setScalar(1 + pu * 3.5); pulse.material.opacity = 0.85 * (1 - pu); pulse.position.y = -0.11 + pu * 0.22;
      holo.visible = open > 0.02; holo.scale.setScalar(Math.max(0.01, open)); cross.rotation.z = t * 1.5; hr.rotation.z = -t * 0.8; holo.rotation.y = t * 0.6;
    },
  };
  return g;
}
