import * as THREE from 'three';

/* ======================================================================
   PERFILES DE ESPERA (IDLE) DEL MENÚ DE SELECCIÓN — uno por héroe
   Se suman (rotaciones aditivas y pequeñas, 0,05–0,25 rad) al movimiento sutil que ya tiene el menú (balanceo de cola,
   sacudidas de orejas, miradas, respiración). No se modifica ningún modelo, hueso, material ni animación del juego:
   en cada fotograma el menú devuelve los huesos a su pose de reposo y estas rotaciones se vuelven a calcular encima.
   Cada héroe tiene:
     · un movimiento CONTINUO propio, de personalidad (se nota siempre, muy suave);
     · un GESTO FIRMA que ocurre cada 8–12 s (con subida y bajada suaves, nunca de golpe).
   ====================================================================== */
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), _q = new THREE.Quaternion();
const rot = (b, axis, ang) => { if (b && ang) b.quaternion.multiply(_q.setFromAxisAngle(axis, ang)); };
const sm = (x) => x * x * (3 - 2 * x);
const env = (p) => (p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p));                 // 0 → 1 → 0 suave
const SIDES = ['L', 'R'];

const chainOf = (B, re) => Object.keys(B).filter((n) => re.test(n)).sort((a, b) => Number(a.match(/(\d+)$/)[1]) - Number(b.match(/(\d+)$/)[1])).map((n) => B[n]);

// duración (s) de cada gesto firma por héroe
const SIG = { jago: 3.2, kairo: 3.0, ambar: 1.6, halley: 1.2, kyra: 5.0, lira: 4.5, nilo: 2.4, voya: 4.2 };
// escala del balanceo base de la cola (el de herostage): Voya casi quieta; Dona mueve solo la punta
// giro de cabeza del movimiento base del menú (miradas y ladeos): en estos héroes la cara se deforma si gira mucho, así que se reduce
export const HEAD_K = { jago: 0.3, kairo: 0.3, ambar: 0.3, kyra: 0.3, lira: 0.3 };
// separación fija (rad) de la raíz de cada cola de Kyra [rosa, azul, naranja, roja]: las dos de abajo se apartan de las piernas
const KY_BASE = [0, 0, -0.3, 0.1];
export const TAIL_K = { voya: 0.35, lira: 0.35 };

export function makeProfile(id, B) {
  if (!SIG[id]) return null;
  const tail = chainOf(B, /^tail_\d+$/);
  const ears = { L: chainOf(B, /^ear_L_\d+$/), R: chainOf(B, /^ear_R_\d+$/) };
  const wings = { L: chainOf(B, /^wing_L_\d+$/), R: chainOf(B, /^wing_R_\d+$/) };
  const kt = ['pink', 'blue', 'orange', 'red'].map((c) => chainOf(B, new RegExp('^tail_' + c + '_\\d+$')));
  const extra = [...wings.L, ...wings.R, B.forearm_R, B.forearm_L, B.upper_arm_R, B.upper_arm_L].filter(Boolean);
  const st = { wait: 4 + Math.random() * 3, t: -1, dir: Math.random() < 0.5 ? -1 : 1, snapT: 1.5, snap: 0, snapTo: 0 };
  const dur = SIG[id];
  let phase = 0;

  return {
    id, extra, wink: id === 'nilo',
    play(x = 0) { st.t = x * dur; },                       // lanza el gesto firma ahora (x = punto de partida 0..1); también sirve para pruebas
    // añade el movimiento de personalidad; devuelve nada. t = reloj del menú, dt = delta
    update(dt, t) {
      // reloj del gesto firma
      if (st.t < 0) { st.wait -= dt; if (st.wait <= 0) { st.t = 0; st.dir = Math.random() < 0.5 ? -1 : 1; } }
      else { st.t += dt; if (st.t >= dur) { st.t = -1; st.wait = 8 + Math.random() * 4; } }
      const p = st.t < 0 ? 0 : st.t / dur, e = env(p), es = sm(e);  // es: envolvente suavizada
      const n = tail.length;

      if (id === 'jago') {
        // vigilante: las orejas se orientan de forma independiente y, en el gesto, gira la cabeza despacio mientras la cola se enrosca
        SIDES.forEach((s, k) => ears[s].forEach((b) => { const sg = s === 'L' ? 1 : -1; rot(b, Y, sg * 0.06 * Math.sin(t * 0.45 + k * 2.1)); rot(b, X, 0.03 * Math.sin(t * 0.6 + k)); }));
        tail.forEach((b, i) => rot(b, Y, st.dir * 0.17 * es * ((i + 1) / n)));      // la cola se enrosca hacia un lado y se suelta
        if (B.head) rot(B.head, Y, st.dir * 0.05 * es);
        if (B.neck) rot(B.neck, Y, st.dir * 0.015 * es);
        ears.L.concat(ears.R).forEach((b) => rot(b, X, 0.1 * es));                    // orejas atentas durante el gesto
      } else if (id === 'kairo') {
        // reptil: ondulación lenta de la cola y, en el gesto, olfateo (cabeza que va de lado a lado con pequeños picos)
        tail.forEach((b, i) => rot(b, Y, 0.05 * Math.sin(t * 0.7 - i * 0.7)));
        const sn = Math.sin(p * Math.PI * 4) * es;
        if (B.head) { rot(B.head, Y, 0.05 * sn); rot(B.head, X, 0.02 * Math.abs(Math.sin(p * Math.PI * 9)) * es - 0.015 * es); }
        if (B.neck) rot(B.neck, Y, 0.015 * sn);
      } else if (id === 'ambar') {
        // ave: giros bruscos de cabeza (saltan y se quedan quietos) y, en el gesto, las alas se sacuden como plumas
        st.snapT -= dt;
        if (st.snapT <= 0) { st.snapT = 1.8 + Math.random() * 2.6; st.snapTo = Math.random() < 0.3 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.025 + Math.random() * 0.03); }
        st.snap += (st.snapTo - st.snap) * (1 - Math.exp(-dt * 13));
        if (B.head) { rot(B.head, Y, st.snap); rot(B.head, Z, -st.snap * 0.2); }
        if (B.neck) rot(B.neck, Y, st.snap * 0.2);
        const rf = Math.sin(p * Math.PI * 9) * es;
        SIDES.forEach((s) => { const sg = s === 'L' ? 1 : -1; wings[s].forEach((b, i) => { rot(b, Z, sg * (0.1 * rf * (0.5 + i * 0.25) + 0.07 * es)); }); });
        if (B.chest) rot(B.chest, X, -0.03 * Math.sin(t * 1.7));                       // respiración más marcada
      } else if (id === 'halley') {
        // independiente: cada oreja gira por su cuenta (fases distintas) y, en el gesto, latigazo corto de cola con las orejas hacia atrás
        SIDES.forEach((s, k) => ears[s].forEach((b, i) => {
          const sg = s === 'L' ? 1 : -1, w = 0.5 + 0.12 * k;
          rot(b, Y, sg * 0.1 * Math.sin(t * w + k * 3.1 + i * 0.4));
          rot(b, X, 0.05 * Math.sin(t * (w + 0.2) + k * 1.7 + i * 0.5));
        }));
        const lash = Math.sin(p * Math.PI * 3) * es;
        tail.forEach((b, i) => rot(b, Y, st.dir * 0.28 * lash * ((i + 1) / n)));
        ears.L.concat(ears.R).forEach((b) => rot(b, X, -0.12 * es));
      } else if (id === 'kyra') {
        // cada cola (rosa, azul, naranja, roja) con su propia fase; en el gesto se abren en abanico, despacio, y vuelven
        const spread = [-1.5, -0.5, 0.5, 1.5];
        kt.forEach((ch, c) => ch.forEach((b, i) => {
          const m = ch.length, k = (i + 1) / m;
          rot(b, Y, 0.09 * Math.sin(t * 0.55 + c * 1.6 - i * 0.6) * (0.5 + 0.5 * k));
          rot(b, X, 0.04 * Math.sin(t * 0.8 + c * 2.3 - i * 0.5));
          rot(b, Y, spread[c] * 0.11 * es * (i === 0 ? 1 : 0.5));
          if (i === 0) rot(b, Y, KY_BASE[c]); // las colas naranja y roja nacen algo separadas de las piernas para no taparlas
        }));
        if (B.head) rot(B.head, Z, st.dir * 0.015 * es);
      } else if (id === 'lira') {
        // atenta: solo se mueve la punta de la cola; la cabeza sigue algo imaginario (barrido lento de lado a lado) y las orejas lo siguen
        tail.forEach((b, i) => { const k = i >= n - 2 ? 1 : 0.15; rot(b, Y, 0.16 * k * Math.sin(t * 1.1 - i * 0.5)); });
        const sw = Math.sin(p * Math.PI * 2) * es;
        if (B.head) { rot(B.head, Y, 0.05 * sw * st.dir); rot(B.head, X, -0.01 * es); }
        if (B.neck) rot(B.neck, Y, 0.015 * sw * st.dir);
        SIDES.forEach((s, k) => ears[s].forEach((b) => rot(b, Y, (s === 'L' ? 1 : -1) * 0.05 * Math.sin(t * 0.9 + k) + 0.06 * sw * st.dir)));
      } else if (id === 'nilo') {
        // juguetón: la cola menea con ritmo vivo y, en el gesto, ladea un poco la cabeza y echa las orejas atrás (sin levantar el brazo; el guiño está en blink.js)
        tail.forEach((b, i) => rot(b, Y, 0.09 * Math.sin(t * 2.4 - i * 0.65) * (0.4 + 0.6 * (i + 1) / n)));
        if (B.head) rot(B.head, Z, 0.07 * es);
        ears.L.concat(ears.R).forEach((b) => rot(b, X, -0.1 * es));
      } else if (id === 'voya') {
        // majestuoso: respiración profunda y lenta; en el gesto el pecho se hincha, los hombros se abren y la cabeza se alza
        phase += dt;
        const br = es;
        if (B.chest) rot(B.chest, X, 0.05 * br + 0.01 * Math.sin(t * 0.9));
        if (B.spine) rot(B.spine, X, 0.025 * br);
        if (B.neck) rot(B.neck, X, -0.03 * br);
        if (B.head) rot(B.head, X, -0.045 * br);
        if (B.upper_arm_L) rot(B.upper_arm_L, Z, 0.05 * br);
        if (B.upper_arm_R) rot(B.upper_arm_R, Z, -0.05 * br);
      }
    },
  };
}
