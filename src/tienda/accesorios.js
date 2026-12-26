// ASPECTOS: armadura, adornos y núcleos propios de cada héroe. Se cuelgan de los huesos como hijos: siguen las
// animaciones sin cambiar el esqueleto, la geometría ni las proporciones del personaje, y se quitan sin dejar rastro.
import * as THREE from 'three';
import { pieza } from './modelos.js';

const PI2 = Math.PI * 2, V = THREE.Vector3;
// figura propia de cada héroe (todas miden 1 de alto, punta hacia +Y)
const geos = new Map();
function figura(forma) {
  if (geos.has(forma)) return geos.get(forma);
  const extruir = (s, f = 0.14) => { const g = new THREE.ExtrudeGeometry(s, { depth: f, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -f / 2); return g; };
  let g;
  if (forma === 'roca') { g = new THREE.CylinderGeometry(0.02, 0.24, 0.72, 6); g.translate(0, 0.14, 0); }
  else if (forma === 'hielo') { g = new THREE.OctahedronGeometry(0.5); g.scale(0.3, 1, 0.3); }
  else if (forma === 'cuerno') { g = new THREE.ConeGeometry(0.2, 1, 10, 8); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = p.getY(i) + 0.5; p.setZ(i, p.getZ(i) - k * k * 0.42); } g.computeVertexNormals(); }
  else if (forma === 'pluma') { const s = new THREE.Shape(); s.moveTo(0, -0.5); s.quadraticCurveTo(0.2, -0.1, 0.13, 0.2); s.quadraticCurveTo(0.08, 0.42, 0, 0.5); s.quadraticCurveTo(-0.09, 0.3, -0.1, 0); s.quadraticCurveTo(-0.1, -0.3, 0, -0.5); g = extruir(s, 0.05); }
  else if (forma === 'hoja') { const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(0.42, -0.25, 0.36, 0.2, 0, 0.5); s.bezierCurveTo(-0.36, 0.2, -0.42, -0.25, 0, -0.5); g = extruir(s, 0.06); }
  else if (forma === 'gota') { const pts = [[0, -0.5], [0.2, -0.44], [0.3, -0.26], [0.24, -0.02], [0.11, 0.22], [0, 0.5]].map(([x, y]) => new THREE.Vector2(x, y)); g = new THREE.LatheGeometry(pts, 16); }
  else if (forma === 'sol') { const s = new THREE.Shape(); s.moveTo(-0.13, -0.5); s.lineTo(0, 0.5); s.lineTo(0.13, -0.5); s.lineTo(0, -0.36); g = extruir(s, 0.07); }
  else { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.5, a = Math.PI / 2 + (i / 10) * PI2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g = extruir(s, 0.12); }
  geos.set(forma, g); return g;
}

const HEROE = {
  jago:   { forma: 'roca',     metal: 0x6a5a8a, brillo: 0xb98cff, nucleo: 'apocalia' },
  kyra:   { forma: 'hielo',    metal: 0xbfe8ff, brillo: 0x3ad8ff, nucleo: 'nieve' },
  kairo:  { forma: 'cuerno',   metal: 0x3a1a10, brillo: 0xff6a1e, nucleo: 'magma' },
  ambar:  { forma: 'pluma',    metal: 0x7aa8ff, brillo: 0x4ae0ff, nucleo: 'rayo' },
  lira:   { forma: 'hoja',     metal: 0x4f7a2a, brillo: 0x9aff5a, nucleo: 'arcoiris' },
  nilo:   { forma: 'gota',     metal: 0x6ac8e8, brillo: 0x2ae8d0, nucleo: 'agua' },
  halley: { forma: 'sol',      metal: 0xd8a83a, brillo: 0xffb020, nucleo: 'arena' },
  voya:   { forma: 'estrella', metal: 0xf0dc9a, brillo: 0xffd86a, nucleo: 'galaxia' },
};

// ---- anatomía en la pose de reposo (no depende de la animación que esté sonando) ----
function reposo(model) {
  if (model._nxAnat) return model._nxAnat;
  const root = model.root, B = model.bones || {};
  const mundo = (o) => { // matriz de `o` respecto a la raíz del modelo, con los huesos en reposo
    const m = new THREE.Matrix4();
    for (let n = o; n && n !== root; n = n.parent) { const u = n.userData; m.premultiply(new THREE.Matrix4().compose(u.p0 || n.position, u.q0 || n.quaternion, u.s0 || n.scale)); }
    return m;
  };
  const cajas = {}, todo = new THREE.Box3(), v = new V();
  root.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const pos = o.geometry.attributes.position, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight, sk = o.skeleton;
    const mats = sk.bones.map((b, i) => mundo(b).multiply(sk.boneInverses[i]).multiply(o.bindMatrix));
    const paso = Math.max(1, Math.floor(pos.count / 5000));
    for (let i = 0; i < pos.count; i += paso) {
      let j = 0, w = -1; for (let c = 0; c < 4; c++) { const x = sw.getComponent(i, c); if (x > w) { w = x; j = si.getComponent(i, c); } }
      v.fromBufferAttribute(pos, i).applyMatrix4(mats[j]);
      (cajas[sk.bones[j].name] || (cajas[sk.bones[j].name] = new THREE.Box3())).expandByPoint(v);
      todo.expandByPoint(v);
    }
  });
  const de = (n) => (B[n] ? new V().setFromMatrixPosition(mundo(B[n])) : null);
  return (model._nxAnat = { mundo, cajas, todo, de, B });
}

// devuelve un grupo colocado en `p` (coordenadas del modelo en reposo, sin giro ni escala) y unido al hueso
function anclar(model, A, hueso, p, lista) {
  const b = A.B[hueso]; if (!b) return null;
  const g = new THREE.Group(); g.userData.nxRopa = true;
  A.mundo(b).invert().multiply(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)).decompose(g.position, g.quaternion, g.scale);
  b.add(g); lista.push(g); return g;
}

export function vestir(model, art) {
  if (!model?.bones) return;
  const id = art?.id || null;
  if ((model._nxRopa?.id || null) === id) return;
  if (model._nxRopa) { for (const g of model._nxRopa.grupos) g.removeFromParent(); for (const m of model._nxRopa.mats) m.dispose(); model._nxRopa = null; }
  if (!art || art.ropa == null || !HEROE[art.hero]) return;
  const h = HEROE[art.hero], A = reposo(model), grupos = [];
  if (A.todo.isEmpty()) return;
  const H = A.todo.max.y - A.todo.min.y;
  const metal = new THREE.MeshStandardMaterial({ color: h.metal, metalness: 0.75, roughness: 0.28, emissive: h.brillo, emissiveIntensity: 0.18 });
  const gema = new THREE.MeshStandardMaterial({ color: h.brillo, metalness: 0.2, roughness: 0.12, emissive: h.brillo, emissiveIntensity: 0.75 });
  const nuevo = (padre, forma, mat, alto, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(figura(forma), mat); m.scale.setScalar(alto); m.position.set(x, y, z); padre.add(m); return m; };
  const caja = (n, alt) => A.cajas[n] || alt;
  const pecho = A.de('chest') || new V(0, H * 0.6, 0);
  const cp = caja('chest', caja('spine', new THREE.Box3(new V(-H * 0.12, pecho.y - H * 0.1, -H * 0.1), new V(H * 0.12, pecho.y + H * 0.1, H * 0.1))));
  const cabeza = A.de('head') || new V(0, H * 0.78, 0);
  const cc = caja('head', new THREE.Box3(new V(-H * 0.15, cabeza.y, -H * 0.12), new V(H * 0.15, H, H * 0.12)));

  // núcleo de pecho: una de las esferas
  const n = anclar(model, A, 'chest', new V(0, (cp.min.y + cp.max.y) / 2, cp.max.z + H * 0.012), grupos);
  if (n) { const aro = new THREE.Mesh(new THREE.TorusGeometry(H * 0.042, H * 0.008, 8, 24), metal); n.add(aro); n.add(pieza(`esfera_${h.nucleo}`, H * 0.07)); }

  if (art.ropa === 0) { // ARMADURA: hombreras y brazales
    for (const [lado, s] of [['L', 1], ['R', -1]]) {
      const brazo = A.de(`upper_arm_${lado}`), ante = A.de(`forearm_${lado}`), mano = A.de(`hand_${lado}`);
      if (!brazo) continue;
      const dx = Math.sign(brazo.x) || s;
      const cb = caja(`upper_arm_${lado}`, null);
      const hombro = anclar(model, A, `upper_arm_${lado}`, new V(brazo.x + dx * H * 0.025, (cb ? Math.min(cb.max.y, brazo.y + H * 0.07) : brazo.y + H * 0.045), brazo.z), grupos);
      if (hombro) {
        const placa = new THREE.Mesh(new THREE.SphereGeometry(H * 0.074, 18, 10, 0, PI2, 0, Math.PI * 0.55), metal); placa.scale.set(1, 0.72, 1.05); placa.rotation.z = -dx * 0.45; hombro.add(placa);
        for (let i = -1; i <= 1; i++) { const m = nuevo(hombro, h.forma, gema, H * (i ? 0.085 : 0.125), dx * H * 0.025, H * 0.075 - Math.abs(i) * H * 0.012, i * H * 0.04); m.rotation.set(i * 0.5, 0, -dx * 0.6); }
      }
      if (ante && mano) { // brazal alrededor del antebrazo, alineado con él
        const eje = mano.clone().sub(ante), medio = ante.clone().addScaledVector(eje, 0.62);
        const cf = caja(`forearm_${lado}`, null), t = cf ? cf.getSize(new V()) : null;
        const radio = t ? Math.min(t.x, t.y, t.z) * 0.56 : H * 0.045;
        const b = anclar(model, A, `forearm_${lado}`, medio, grupos);
        if (b) {
          b.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), eje.normalize()));
          const tubo = new THREE.Mesh(new THREE.CylinderGeometry(radio * 1.03, radio * 0.92, H * 0.075, 20, 1, true), metal); tubo.material.side = THREE.DoubleSide; b.add(tubo);
          for (const y of [-0.037, 0.037]) { const r = new THREE.Mesh(new THREE.TorusGeometry(radio * (y > 0 ? 1.04 : 0.93), H * 0.007, 6, 24), gema); r.rotation.x = Math.PI / 2; r.position.y = y * H; b.add(r); }
        }
      }
    }
  } else { // ASTRAL: corona flotante y pieza de espalda
    const corona = anclar(model, A, 'head', new V(0, cc.max.y + H * 0.05, (cc.min.z + cc.max.z) / 2), grupos);
    if (corona) {
      const r = H * 0.13;
      const aro = new THREE.Mesh(new THREE.TorusGeometry(r, H * 0.007, 8, 40), gema); aro.rotation.x = Math.PI / 2; corona.add(aro);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * PI2; const m = nuevo(corona, h.forma, i % 2 ? metal : gema, H * (i % 2 ? 0.055 : 0.085), Math.sin(a) * r, H * 0.035, Math.cos(a) * r); m.rotation.y = a; }
    }
    const atras = anclar(model, A, 'chest', new V(0, (cp.min.y + cp.max.y) / 2 + H * 0.05, cp.min.z - H * 0.12), grupos);
    if (atras) {
      const radial = (cuantas, radio, alto, desde, hasta) => { for (let i = 0; i < cuantas; i++) { const a = desde + (hasta - desde) * (i / Math.max(1, cuantas - 1)); const m = nuevo(atras, h.forma, i % 2 ? metal : gema, H * alto, Math.sin(a) * H * radio, Math.cos(a) * H * radio, 0); m.rotation.z = -a; } };
      if (h.forma === 'pluma') for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const m = nuevo(atras, 'pluma', i % 2 ? gema : metal, H * (0.36 - i * 0.032), s * H * (0.17 + i * 0.012), H * (0.11 - i * 0.052), -i * H * 0.004); m.rotation.z = -s * (0.75 + i * 0.27); }
      else if (h.forma === 'cuerno') for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const m = nuevo(atras, 'cuerno', i % 2 ? gema : metal, H * (0.2 - Math.abs(i - 2) * 0.025), s * H * (0.09 + i * 0.008), H * (0.17 - i * 0.085), H * 0.04); m.rotation.set(-0.5, 0, -s * 0.9); }
      else if (h.forma === 'sol') { radial(14, 0.24, 0.16, 0, PI2 * 13 / 14); const d = new THREE.Mesh(new THREE.TorusGeometry(H * 0.15, H * 0.012, 8, 40), metal); atras.add(d); }
      else if (h.forma === 'hielo') { radial(6, 0.17, 0.27, 0, PI2 * 5 / 6); radial(6, 0.26, 0.1, PI2 / 12, PI2 * 11 / 12); }
      else if (h.forma === 'hoja') radial(9, 0.25, 0.2, -2.1, 2.1);
      else if (h.forma === 'gota') { radial(10, 0.24, 0.1, 0, PI2 * 9 / 10); const d = new THREE.Mesh(new THREE.TorusGeometry(H * 0.19, H * 0.007, 8, 48), gema); atras.add(d); }
      else if (h.forma === 'roca') radial(7, 0.22, 0.24, -1.9, 1.9);
      else { radial(5, 0.27, 0.14, -2.3, 2.3); const d = new THREE.Mesh(new THREE.TorusGeometry(H * 0.27, H * 0.005, 6, 64, Math.PI * 1.5), gema); d.rotation.z = -Math.PI / 4; atras.add(d); }
    }
  }
  model._nxRopa = { id, grupos, mats: [metal, gema] };
}
