import * as THREE from 'three';

/* ======================================================================
   PARPADEO DEL MENÚ (Nilo y Dona; el resto de héroes aún no)
   Los modelos no tienen huesos de párpados ni formas morfológicas, así que el parpadeo se crea EN EJECUCIÓN:
   dos párpados (elipsoides finos del color del pelaje) cuelgan del hueso de la cabeza, sobre cada ojo, y bajan desde
   arriba con una línea oscura de pestaña en el borde. No se toca ningún .glb ni ningún material del héroe, y los
   párpados se retiran al cambiar de héroe o salir del menú (en la partida no existen).
   Datos por héroe, medidos sobre el modelo: centro del ojo (p) y normal de la superficie (n) en el espacio del
   hueso 'head'; rx/ry = media anchura/altura de la zona a tapar; color = promedio del pelaje alrededor del ojo.
   ====================================================================== */
const EYES = {
  nilo: {
    color: 0x9a7566, lash: 0x2e1c14, rx: 0.043, ry: 0.038, uvk: 0.24,
    eyes: [
      { p: [-0.0739, 0.0425, 0.0753], n: [-0.133, 0.145, 0.981], uv: [0.0955, 0.7241] },
      { p: [0.0772, 0.0448, 0.0702], n: [0.408, 0.258, 0.876], uv: [0.051, 0.7067] },
    ],
  },
  // Dona (lince, ojos de distinto color): ojos más pequeños, pelaje naranja
  lira: {
    color: 0xc4642c, lash: 0x1e1008, rx: 0.032, ry: 0.033, flat: true,
    eyes: [
      { p: [-0.055, 0.0405, 0.0539], n: [-0.381, 0.027, 0.924], uv: [0.8676, 0.3973] },
      { p: [0.0505, 0.0337, 0.061], n: [0.014, -0.252, 0.968], uv: [0.0969, 0.8213] },
    ],
  },
};

export const hasBlink = (id) => !!EYES[id];

const UP = new THREE.Vector3(0, 1, 0);

export function makeBlink(id, headBone, bodyMat) {
  const D = EYES[id];
  if (!D || !headBone) return null;
  const sc = D.rx / 0.04; // los grosores se escalan con el tamaño del ojo (Nilo = 1)
  // los párpados usan una COPIA del material del propio héroe (misma textura, luces y brillo) y toman su pelo de un
  // parche de textura junto al ojo: así el párpado cerrado se ve como el pelaje que lo rodea y no como un disco liso
  const base = Array.isArray(bodyMat) ? bodyMat[0] : bodyMat;
  const lidMat = base && base.map && !D.flat ? base.clone() : new THREE.MeshStandardMaterial({ color: D.color, roughness: 0.92, metalness: 0 });
  if (lidMat.map) { lidMat.roughness = 1; lidMat.metalness = 0; lidMat.envMapIntensity = (lidMat.envMapIntensity ?? 1) * 0.35; } // sin brillo de "cúpula"
  lidMat.transparent = false; lidMat.opacity = 1; lidMat.alphaTest = 0; lidMat.alphaMap = null; lidMat.depthWrite = true; lidMat.depthTest = true; lidMat.side = THREE.FrontSide;
  const lashMat = new THREE.MeshStandardMaterial({ color: D.lash, roughness: 0.8, metalness: 0 });
  const lashGeo = new THREE.SphereGeometry(1, 14, 10);
  const geos = [];
  const lids = D.eyes.map((e) => {
    const n = new THREE.Vector3().fromArray(e.n).normalize();
    const x = new THREE.Vector3().crossVectors(UP, n).normalize(), y = new THREE.Vector3().crossVectors(n, x).normalize();
    const g = new THREE.Group();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
    g.position.fromArray(e.p).addScaledVector(n, 0.004 * sc);
    const geo = new THREE.SphereGeometry(1, 20, 14);
    if (lidMat.map && e.uv) { // ventana de textura: el parche de pelo (centro e.uv, tamaño ≈ el del ojo)
      const uv = geo.attributes.uv, half = D.rx * D.uvk;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, e.uv[0] + (uv.getX(i) - 0.5) * 2 * half, e.uv[1] + (uv.getY(i) - 0.5) * 2 * half);
    }
    geos.push(geo);
    const up = new THREE.Mesh(geo, lidMat), low = new THREE.Mesh(geo, lidMat), lash = new THREE.Mesh(lashGeo, lashMat);
    up.frustumCulled = low.frustumCulled = lash.frustumCulled = false;
    up.renderOrder = low.renderOrder = lash.renderOrder = 3;
    g.add(up, low, lash); g.visible = false;
    headBone.add(g);
    return { g, up, low, lash };
  });
  const rz = 0.0085 * sc, UPF = 0.78, LOF = 1 - UPF; // el párpado de arriba hace casi todo el cierre; el de abajo sube un poco
  const set = (k) => {
    for (const L of lids) {
      L.g.visible = k > 0.02;
      if (!L.g.visible) continue;
      L.up.scale.set(D.rx, D.ry * UPF * k, rz);
      L.up.position.y = D.ry * (1 - UPF * k);                   // borde superior fijo, el inferior baja
      L.low.scale.set(D.rx * 0.98, D.ry * LOF * k + 1e-5, rz);
      L.low.position.y = -D.ry * (1 - LOF * k);                 // borde inferior fijo, el superior sube
      const yj = D.ry * (1 - 2 * UPF * k);                       // línea donde se juntan
      L.lash.scale.set(D.rx * 0.9, (0.0017 + 0.0009 * k) * sc, rz * 1.1);
      L.lash.position.y = yj;
      L.lash.visible = k > 0.1;
    }
  };
  // temporización: cierra en 0,07 s, mantiene 0,04 s y abre en 0,1 s; cada 2,5–6 s (a veces un doble parpadeo)
  const st = { t: 0, wait: 1.5 + Math.random() * 2, again: 0 };
  const DUR = 0.21;
  return {
    update(dt) {
      if (st.t === 0) { st.wait -= dt; if (st.wait > 0) return; st.t = 0.0001; }
      st.t += dt;
      const u = st.t;
      const k = u < 0.07 ? u / 0.07 : u < 0.11 ? 1 : Math.max(0, 1 - (u - 0.11) / 0.1);
      set(k * k * (3 - 2 * k));
      if (u >= DUR) {
        st.t = 0; set(0);
        if (!st.again && Math.random() < 0.18) { st.again = 1; st.wait = 0.12; } else { st.again = 0; st.wait = 2.5 + Math.random() * 3.5; }
      }
    },
    pose: set, // (pruebas) fuerza un cierre concreto 0..1
    dispose() {
      for (const L of lids) headBone.remove(L.g);
      geos.forEach((q) => q.dispose()); lashGeo.dispose(); lidMat.dispose(); lashMat.dispose();
    },
  };
}
