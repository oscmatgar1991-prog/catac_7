import * as THREE from 'three';
import { parpadosNilo } from './parpados_nilo.js';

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
    color: 0x9a7566, lash: 0x2e1c14, rx: 0.037, ry: 0.035, wink: true,
    eyes: [
      { p: [-0.0719, 0.0425, 0.0753], n: [-0.133, 0.145, 0.981] },
      { p: [0.0752, 0.0448, 0.0702], n: [0.408, 0.258, 0.876] },
    ],
  },
  // Dona (lince, ojos de distinto color): ojos más pequeños, pelaje naranja
  lira: {
    color: 0xc4642c, lash: 0x1e1008, rx: 0.03, ry: 0.028,
    eyes: [
      { p: [-0.054, 0.0428, 0.0539], n: [-0.381, 0.027, 0.924] },
      { p: [0.0505, 0.0337, 0.061], n: [0.014, -0.252, 0.968] },
    ],
  },
};

export const hasBlink = (id) => !!EYES[id];

const UP = new THREE.Vector3(0, 1, 0);

// opts.autoBlink = false: sin parpadeos espontáneos de los dos ojos.
// opts.autoWink = false: el guiño solo se hace al pedirlo con doWink() (lo usa la presentación del héroe en la partida)
export function makeBlink(id, headBone, opts = {}) {
  const D = EYES[id];
  if (!D || !headBone) return null;
  const propios = id === 'nilo' ? parpadosNilo(headBone, D) : null; // Nilo: párpados anatómicos (parpados_nilo.js)
  const sc = D.rx / 0.037; // los grosores se escalan con el tamaño del ojo (Nilo = 1)
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const lidMat = new THREE.MeshStandardMaterial({ color: D.color, roughness: 0.92, metalness: 0 });
  const lashMat = new THREE.MeshStandardMaterial({ color: D.lash, roughness: 0.8, metalness: 0 });
  const lids = (propios ? [] : D.eyes).map((e) => {
    const n = new THREE.Vector3().fromArray(e.n).normalize();
    const x = new THREE.Vector3().crossVectors(UP, n).normalize(), y = new THREE.Vector3().crossVectors(n, x).normalize();
    const g = new THREE.Group();
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, n));
    g.position.fromArray(e.p).addScaledVector(n, 0.002 * sc);
    const lid = new THREE.Mesh(geo, lidMat), lash = new THREE.Mesh(geo, lashMat);
    lid.frustumCulled = lash.frustumCulled = false;
    lid.renderOrder = lash.renderOrder = 3;
    g.add(lid, lash); g.visible = false;
    headBone.add(g);
    return { g, lid, lash };
  });
  const rz = 0.0085 * sc;
  // set(k) cierra los dos ojos; set(k, i) cierra solo el ojo i (guiño); el otro queda abierto
  const set = (k, only) => {
    if (propios) return propios.set(k, only);
    for (let i = 0; i < lids.length; i++) {
      const L = lids[i];
      const k_ = only === undefined || only === i ? k : 0;
      L.g.visible = k_ > 0.02;
      if (!L.g.visible) continue;
      L.lid.scale.set(D.rx, D.ry * k_, rz);
      L.lid.position.y = D.ry * (1 - k_);                       // el borde superior queda fijo y el inferior baja
      L.lash.scale.set(D.rx * 0.92, (0.0026 + 0.001 * k_) * sc, rz * 1.08);
      L.lash.position.y = D.ry - 2 * D.ry * k_ + 0.0008;        // pestaña en el borde inferior del párpado
      L.lash.visible = k_ > 0.12;
    }
  };
  // temporización: cierra en 0,07 s, mantiene 0,04 s y abre en 0,1 s; cada 2,5–6 s (a veces un doble parpadeo)
  const st = { t: 0, wait: 1.5 + Math.random() * 2, again: 0 };
  const DUR = 0.21;
  // guiño: un solo ojo, cierra en 0,12 s, aguanta 0,55 s y abre en 0,25 s; cada 12–16 s (o al pedirlo). Mientras dura
  // se expone w (0..1) para que el menú incline un poco la cabeza hacia ese lado
  const wk = { t: -1, eye: 0, wait: 6 + Math.random() * 6, w: 0 };
  const WD = 0.12 + 0.55 + 0.25;
  const smooth = (x) => x * x * (3 - 2 * x);
  return {
    get wink() { return wk.w; },
    get winkSide() { return wk.eye === 0 ? -1 : 1; },
    doWink() { if (D.wink && wk.t < 0) { wk.t = 0; wk.eye = Math.random() < 0.5 ? 0 : 1; } },
    update(dt) {
      if (D.wink && opts.autoWink !== false && wk.t < 0) { wk.wait -= dt; if (wk.wait <= 0 && st.t === 0) { wk.t = 0; wk.eye = Math.random() < 0.5 ? 0 : 1; } }
      if (wk.t >= 0) {
        wk.t += dt; const u = wk.t;
        wk.w = u < 0.12 ? smooth(u / 0.12) : u < 0.67 ? 1 : Math.max(0, smooth(1 - (u - 0.67) / 0.25));
        set(wk.w, wk.eye);
        if (u >= WD) { wk.t = -1; wk.w = 0; wk.wait = 12 + Math.random() * 4; set(0); }
        return; // durante el guiño no hay parpadeo
      }
      if (opts.autoBlink === false) return; // (presentación del héroe: el único cierre de ojos es el guiño, de un solo ojo)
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
      propios?.dispose();
      for (const L of lids) headBone.remove(L.g);
      geo.dispose(); lidMat.dispose(); lashMat.dispose();
    },
  };
}
