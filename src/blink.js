import * as THREE from 'three';
import { parpadosNilo } from './parpados_nilo.js';

/* ======================================================================
   PARPADEO DEL MENÚ (los ocho héroes)
   Los modelos no tienen huesos de párpados ni formas morfológicas, así que el parpadeo se crea EN EJECUCIÓN:
   dos párpados (elipsoides finos del color del pelaje) cuelgan del hueso de la cabeza, sobre cada ojo, y bajan desde
   arriba con una línea oscura de pestaña en el borde. No se toca ningún .glb ni ningún material del héroe, y los
   párpados se retiran al cambiar de héroe o salir del menú (en la partida no existen).
   Datos por héroe, medidos sobre el modelo: centro del ojo (p) y normal de la superficie (n) en el espacio del
   hueso 'head'; rx/ry = media anchura/altura de la zona a tapar; color = promedio del pelaje alrededor del ojo.
   ====================================================================== */
const EYES = {
  // Kyra (ojos almendrados e inclinados): antifaz de pelaje violeta grisáceo
  kyra: {
    color: 0x7d719c, lash: 0x0b0614, rx: 0.018, ry: 0.0105, abre: 0.17, pestana: 1.25,
    claro: 1.0, mezcla: 1, saliente: 0.006,
    eyes: [
      { p: [-0.0347, 0.0073, 0.057], n: [-0.2, 0.05, 0.98], giro: -0.55 },
      { p: [0.037, 0.0072, 0.057], n: [0.2, 0.05, 0.98], giro: 0.55 },
    ],
  },
  // Ámbar (ave: ojos rasgados bajo la ceja): plumón color miel
  ambar: {
    color: 0xb98556, lash: 0x1c0d05, rx: 0.018, ry: 0.0105, abre: 0.18, pestana: 0.9,
    claro: 1.2, mezcla: 0.7, saliente: 0.006,
    eyes: [
      { p: [-0.0388, 0.0378, 0.032], n: [-0.3, 0.02, 0.95], rx: 0.0202, ry: 0.0118, giro: -0.65, liso: 0.0065, saliente: 0.009 },
      { p: [0.034, 0.0376, 0.028], n: [0.3, 0.02, 0.95], giro: 0.65 },
    ],
  },
  // Bada (ojos rasgados e inclinados): pelaje color arena
  halley: {
    color: 0xb9783c, lash: 0x1a0c06, rx: 0.025, ry: 0.0145, abre: 0.16, pestana: 1.1,
    claro: 1.36, mezcla: 0.55, saliente: 0.0065,
    eyes: [
      { p: [-0.0353, 0.0546, 0.072], n: [-0.12, 0.05, 0.99], rx: 0.025, ry: 0.0148, giro: -0.28 },
      { p: [0.0628, 0.0702, 0.0715], n: [0.32, 0.05, 0.95], rx: 0.028, ry: 0.0178, saliente: 0.0115, giro: 0.7 },
    ],
  },
  // Kairo (reptil: ojos ovalados muy inclinados y mirando a los lados): párpados de escamas oscuras
  kairo: {
    color: 0x55392f, lash: 0x000000, rx: 0.03, ry: 0.02, abre: 0.18, pestana: 1.6, escamas: true,
    claro: 1.0, mezcla: 1, saliente: 0.008,
    eyes: [
      { p: [-0.0631, 0.0431, 0.067], n: [-0.55, 0.03, 0.83], rx: 0.0305, ry: 0.0205, giro: -0.82, liso: 0.006 },
      { p: [0.0589, 0.0392, 0.06], n: [0.6, 0.03, 0.8], rx: 0.0305, ry: 0.0205, giro: 0.86, liso: 0.006 },
    ],
  },
  // Jaglion (ojos grandes; cada uno con su propia medida): pelaje naranja con motas, como Dona
  jago: {
    color: 0xe4761f, lash: 0x1c0e06, rx: 0.022, ry: 0.0165, abre: 0.16, pestana: 0.85,
    claro: 1.3, mezcla: 0.78, saliente: 0.006, pecas: true,
    eyes: [
      { p: [-0.0474, 0.0455, 0.086], n: [-0.2, 0.05, 0.98], rx: 0.0238, ry: 0.0172, giro: -0.16 },
      { p: [0.037, 0.047, 0.085], n: [0.2, 0.05, 0.98], rx: 0.019, ry: 0.0158, giro: 0.16 },
    ],
  },
  // Voya (ojos rasgados e inclinados): pelaje blanco azulado
  voya: {
    color: 0xdfd6ff, lash: 0x141033, rx: 0.019, ry: 0.011, abre: 0.17, pestana: 1.15,
    claro: 1.18, mezcla: 1, saliente: 0.007,
    eyes: [
      { p: [0.0352, 0.0778, 0.065], n: [0.1, 0.02, 0.99], rx: 0.0205, ry: 0.0112, giro: -0.46 },
      { p: [0.11, 0.0778, 0.048], n: [0.74, 0.02, 0.67], rx: 0.0205, liso: 0.0048, ry: 0.0108, giro: 0.55 },
    ],
  },
  nilo: {
    color: 0x9a7566, lash: 0x2e1c14, rx: 0.037, ry: 0.035, wink: false, // guiño desactivado de momento (poner true para recuperarlo)
    eyes: [
      { p: [-0.0719, 0.0425, 0.0753], n: [-0.133, 0.145, 0.981] },
      { p: [0.0752, 0.0448, 0.0702], n: [0.408, 0.258, 0.876] },
    ],
  },
  // Dona (lince, ojos de distinto color): ojos almendrados e inclinados (giro), pelaje naranja
  lira: {
    color: 0xd0621f, lash: 0x1e1008, rx: 0.0295, ry: 0.0185, abre: 0.17, pestana: 1.05,
    claro: 1.2, mezcla: 0.55, saliente: 0.0055, pecas: true, // pelaje naranja con motas y párpado pegado al ojo
    eyes: [
      { p: [-0.0432, 0.0405, 0.057], n: [-0.3, 0.02, 0.95], giro: -0.5 },
      { p: [0.0585, 0.0378, 0.06], n: [0.12, -0.1, 0.99], giro: 0.52 },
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
  const propios = parpadosNilo(headBone, D); // Nilo y Dona: párpados anatómicos (parpados_nilo.js)
  // set(k) cierra los dos ojos; set(k, i) cierra solo el ojo i (guiño); el otro queda abierto
  const set = (k, only) => propios.set(k, only);
  // temporización: cierra en 0,07 s, mantiene 0,04 s y abre en 0,1 s; cada 2,5–6 s (a veces un doble parpadeo)
  const st = { t: 0, wait: 1.5 + Math.random() * 2, again: 0 };
  const ABRE = D.abre || 0.1, DUR = 0.11 + ABRE; // Dona abre algo más despacio que cierra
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
      const k = u < 0.07 ? u / 0.07 : u < 0.11 ? 1 : Math.max(0, 1 - (u - 0.11) / ABRE);
      set(k * k * (3 - 2 * k));
      if (u >= DUR) {
        st.t = 0; set(0);
        if (!st.again && Math.random() < 0.18) { st.again = 1; st.wait = 0.12; } else { st.again = 0; st.wait = 2.5 + Math.random() * 3.5; }
      }
    },
    pose: set, // (pruebas) fuerza un cierre concreto 0..1
    dispose() {
      propios.dispose();
    },
  };
}
