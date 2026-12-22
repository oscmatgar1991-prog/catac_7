/* ⛑ CASCO LEGENDARIO «CORONA DE ÉTER» (universal). Diseño abierto entre las orejas: coraza central de la frente a la nuca, diadema,
   guardas de sien, aletas en abanico y un núcleo de éter en la frente. Se modela sobre el elipsoide del cráneo de cada héroe
   (fit.casco), así que encaja sin aplastar melenas ni orejas y nunca baja hasta los ojos. */
import * as THREE from 'three';
import { V, DEG, PAL, Bag, plate, rbox, cyl, torus, gem, tube, smooth } from './kit.js';

export function buildCasco(fit) {
  const F = fit.casco;
  const g = new THREE.Group();
  const EL = 20 * DEG;                                    // altura angular del borde delantero
  const b = (F.top - F.brow) / (1 - Math.sin(EL)), cy = F.top - b;
  const a = F.w, c = (F.front - F.back) / 2 / Math.cos(EL), cz = (F.front + F.back) / 2;
  const u = Math.min(1.15, (a + b + c) / 0.42);           // tamaño de los detalles según la cabeza
  const C = V(0, cy, cz);
  // punto del elipsoide para una dirección unitaria, y su normal
  const P = (d, off = 0) => { const p = V(d.x * a, d.y * b, d.z * c).add(C); return off ? p.addScaledVector(N(d), off) : p; };
  const N = (d) => V(d.x / a, d.y / b, d.z / c).normalize();
  const azel = (az, el) => V(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));   // vuelta alrededor de la cabeza
  const arco = (lat, mu) => V(Math.sin(lat), Math.cos(lat) * Math.sin(mu), Math.cos(lat) * Math.cos(mu));   // de la frente (mu=0) a la nuca (mu=180)

  const W = PAL.ceramica(), S = PAL.plata(), B = PAL.azul(), K = PAL.negro(), G = PAL.oro(), E = PAL.eter();
  const bag = new Bag();
  const shell = (dir, mat, o) => bag.add(plate((s, t) => P(dir(s, t)), (s, t) => N(dir(s, t)), o), mat);
  const lerp = THREE.MathUtils.lerp;
  const line = (dir, off, r, mat, n = 18) => bag.add(tube(Array.from({ length: n + 1 }, (_, i) => P(dir(i / n), off)), r, n * 2, 6), mat);

  // coraza central (estrecha: deja libres las orejas), en punta sobre la frente
  const muA = (lat) => lerp(30, 44, Math.min(1, Math.abs(lat) / (30 * DEG))) * DEG;
  const crown = (s, t) => { const lat = lerp(-30, 30, s) * DEG * (1 - 0.28 * smooth((t - 0.55) / 0.45)); return arco(lat, lerp(muA(lat), 168 * DEG, t)); };
  shell(crown, W, { nu: 14, nv: 22, lift: 0.004 * u, thick: 0.016 * u, bevel: 0.1 });
  // dos placas azules en relieve a lo largo de la coraza
  for (const s of [-1, 1]) {
    shell((x, t) => arco(s * lerp(9, 22, x) * DEG * (1 - 0.3 * smooth((t - 0.5) / 0.5)), lerp(56, 150, t) * DEG), B, { nu: 6, nv: 16, lift: 0.019 * u, thick: 0.008 * u, bevel: 0.16 });
    line((t) => arco(s * 30.5 * DEG * (1 - 0.28 * smooth((t - 0.55) / 0.45)), lerp(45, 166, t) * DEG), 0.02 * u, 0.0058 * u, G);   // canto dorado
    line((t) => arco(s * 24.5 * DEG * (1 - 0.3 * smooth((t - 0.5) / 0.5)), lerp(62, 144, t) * DEG), 0.029 * u, 0.0032 * u, E);      // vena de éter
  }
  // cresta: hoja plateada escalonada
  for (let i = 0; i < 7; i++) {
    const mu = lerp(62, 142, i / 6) * DEG, d = arco(0, mu), n = N(d), h = (0.028 - Math.abs(i - 2) * 0.0036) * u;
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n.clone().applyAxisAngle(V(1, 0, 0), -0.55).normalize());
    bag.add(rbox(0.011 * u, h * 1.9, 0.034 * u, 0.004 * u), i % 2 ? S : G, { ...pos(P(d, 0.018 * u + h * 0.45)), q });
  }
  // diadema: banda que rodea la frente por encima de los ojos, con pico central
  const band = (az, v) => azel(az, lerp(EL - 2 * DEG, EL + 11 * DEG, v) + 7 * DEG * Math.max(0, 1 - Math.abs(az) / (26 * DEG)) * v + 3 * DEG * smooth((Math.abs(az) - 40 * DEG) / (40 * DEG)));
  shell((s, t) => band(lerp(-84, 84, s) * DEG, t), S, { nu: 28, nv: 5, lift: 0.006 * u, thick: 0.015 * u, bevel: 0.14 });
  line((t) => band(lerp(-84, 84, t) * DEG, 0.0), 0.014 * u, 0.0055 * u, G, 28);
  line((t) => band(lerp(-84, 84, t) * DEG, 1.0), 0.019 * u, 0.004 * u, B, 28);
  // nuca: banda trasera que cierra el conjunto
  shell((s, t) => azel(lerp(118, 242, s) * DEG, lerp(8, 24, t) * DEG), B, { nu: 20, nv: 4, lift: 0.004 * u, thick: 0.012 * u, bevel: 0.16 });
  line((t) => azel(lerp(120, 240, t) * DEG, 8 * DEG), 0.012 * u, 0.0045 * u, G);
  for (const s of [-1, 1]) {
    // unión diadema–nuca
    shell((x, t) => azel(s * lerp(80, 122, x) * DEG, lerp(13, 27, t) * DEG), K, { nu: 6, nv: 4, lift: 0.002 * u, thick: 0.01 * u, bevel: 0.2 });
    // guarda de sien: placa en escudo que baja por detrás de los ojos
    const guard = (x, t) => azel(s * lerp(70, 112, x) * DEG, lerp(lerp(-9, 2, Math.abs(x - 0.4) * 1.7), 24, t) * DEG);
    shell(guard, W, { nu: 9, nv: 8, lift: 0.012 * u, thick: 0.016 * u, bevel: 0.22 });
    // medallón con núcleo de éter
    const d = azel(s * 91 * DEG, 11 * DEG), n = N(d), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n);
    const m = P(d, 0.032 * u);
    bag.add(cyl(0.031 * u, 0.034 * u, 0.012 * u, 20).rotateX(Math.PI / 2), S, { ...pos(m), q });
    bag.add(torus(0.024 * u, 0.0042 * u, 8, 24), G, { ...pos(P(d, 0.04 * u)), q });
    bag.add(gem(0.015 * u), E, { ...pos(P(d, 0.04 * u)), q, sz: 0.55 });
    // aletas en abanico que barren hacia atrás
    for (let k = 0; k < 3; k++) {
      const sh = new THREE.Shape(), L = (0.15 - k * 0.028) * u, H = (0.028 - k * 0.003) * u;
      sh.moveTo(0, -H * 0.5); sh.quadraticCurveTo(L * 0.55, -H * 0.35, L, H * 0.75); sh.quadraticCurveTo(L * 0.45, H * 0.75, 0, H * 0.5); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.006 * u, bevelEnabled: true, bevelSize: 0.0025 * u, bevelThickness: 0.0025 * u, bevelSegments: 1, curveSegments: 10 });
      const dk = azel(s * (98 + k * 5) * DEG, (19 - k * 11) * DEG), o = P(dk, (0.028 + k * 0.004) * u);
      // eje X de la aleta = hacia atrás y arriba, abriéndose un poco
      const X = V(s * 0.3, 0.52 - k * 0.26, -1).normalize(), Zs = N(dk), Y = Zs.clone().cross(X).normalize(); if (Y.y < 0) Y.negate();
      const Z = X.clone().cross(Y).normalize();
      bag.add(geo, k === 1 ? B : S, { ...pos(o), q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)) });
    }
  }
  // núcleo frontal: engaste hexagonal dorado y cristal de éter
  const fd = band(0, 0.62), fn = N(fd), fq = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), fn);
  const fp = P(fd, 0.026 * u);
  bag.add(cyl(0.033 * u, 0.04 * u, 0.014 * u, 6).rotateX(Math.PI / 2), G, { ...pos(fp), q: fq });
  bag.add(cyl(0.024 * u, 0.027 * u, 0.012 * u, 6).rotateX(Math.PI / 2), K, { ...pos(P(fd, 0.033 * u)), q: fq });
  for (const s of [-1, 1]) bag.add(rbox(0.05 * u, 0.012 * u, 0.008 * u), G, { ...pos(P(azel(s * 15 * DEG, EL + 8 * DEG), 0.026 * u)), q: new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), N(azel(s * 15 * DEG, EL + 8 * DEG))) });
  bag.into(g);

  const jewelM = PAL.cristal(0x9ff6ff, 0x2fdcff); jewelM.opacity = 0.95;
  const jewel = new THREE.Mesh(gem(0.022 * u), jewelM); jewel.position.copy(P(fd, 0.042 * u)); jewel.scale.set(0.85, 1.25, 0.6); jewel.quaternion.copy(fq); g.add(jewel);
  const halo = new THREE.Mesh(torus(0.03 * u, 0.003 * u, 6, 24), PAL.brillo(0x45e8ff, 0.5)); halo.position.copy(P(fd, 0.04 * u)); halo.quaternion.copy(fq); g.add(halo);
  // luz frontal (solo en zonas oscuras)
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.11 * u, 0.55, 20, 1, true), PAL.brillo(0xaef2ff, 0.07));
  beam.rotation.x = -Math.PI / 2; beam.position.copy(fp).add(V(0, 0, 0.29)); beam.visible = false; g.add(beam);

  g.userData.tick = (t, power, extra = {}) => {
    const flash = extra.flash || 0;
    E.emissiveIntensity = 1.3 + 0.35 * Math.sin(t * 2.2) + flash * 3;
    jewelM.emissiveIntensity = 0.9 + 0.35 * Math.sin(t * 2.2 + 1) + flash * 3;
    halo.material.opacity = 0.3 + 0.2 * Math.sin(t * 2.2) + flash;
    halo.scale.setScalar(1 + 0.07 * Math.sin(t * 2.2) + flash * 0.8);
    beam.visible = !!extra.beam;
  };
  return g;
}
const pos = (p) => ({ x: p.x, y: p.y, z: p.z });
