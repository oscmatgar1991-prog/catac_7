import * as THREE from 'three';

/* ======================================================================
   COLAS QUE NO ATRAVIESAN EL CUERPO (Kyra, Dona y Voya)
   Capa de física secundaria sobre el rig: cada brazo, mano, pierna y el torso son una cápsula que acompaña a sus
   huesos; si un tramo de cola entra en una, se gira el hueso anterior lo justo para sacarlo (de preferencia hacia
   atrás) y los tramos siguientes lo acompañan. La corrección entra y sale suavizada, así que vale para cualquier
   gesto, salto o giro. No cambia modelos, animaciones guardadas ni la posición de la base de la cola.
   ====================================================================== */
const CADENAS = {
  kyra: ['pink', 'blue', 'orange', 'red'].map((c) => [1, 2, 3, 4, 5, 'end'].map((i) => `tail_${c}_${i}`)),
  lira: [[1, 2, 3, 4, 5, 6, 'end'].map((i) => 'tail_' + i)],
  voya: [[1, 2, 3, 4, 5, 'end'].map((i) => 'tail_' + i)],
};
// [hueso inicial, hueso final, holgura extra sobre el grosor medido (m)]
const CUERPO = [['spine', 'chest', 0], ['chest', 'neck', 0]];
for (const s of ['L', 'R']) CUERPO.push(['upper_arm_' + s, 'forearm_' + s, 0.02], ['forearm_' + s, 'hand_' + s, 0.035], ['hand_' + s, 'hand_end_' + s, 0.05], ['thigh_' + s, 'shin_' + s, 0.01], ['shin_' + s, 'foot_' + s, 0.01], ['foot_' + s, 'toe_' + s, 0]);

const v = new THREE.Vector3(), A = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), N = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), G = new THREE.Vector3();
const giro = new THREE.Quaternion(), qm = new THREE.Quaternion(), qp = new THREE.Quaternion(), qb = new THREE.Quaternion(), qi = new THREE.Quaternion();
const linea = new THREE.Line3(), atras = new THREE.Vector3(), esc = new THREE.Vector3();
// saca el punto N de la cápsula c (grosor de la cola: g); con «mitad», también vigila el centro del tramo desde A
function apartar(c, N, g, mitad) {
  const min = c.r + g * (c.tronco ? 0.5 : 1);
  linea.set(c.a, c.b);
  for (let paso = 0; paso < (mitad ? 2 : 1); paso++) {
    const f = paso ? 0.5 : 1; // si solo entra la mitad, la punta tiene que apartarse el doble
    M.copy(A).lerp(N, f);
    linea.closestPointToPoint(M, true, Q);
    const d = M.distanceTo(Q);
    if (d >= min) continue;
    D.copy(M).sub(Q).normalize().addScaledVector(atras, 0.7).normalize();
    N.addScaledVector(D, (min - d) / f);
  }
}
const percentil = (l, p, def) => (l.length > 8 ? l.sort((x, y) => x - y)[Math.floor(l.length * p)] : def);

// grosor de cada pieza, medido una vez sobre la propia malla (en unidades del modelo, no dependen de la pose)
function medir(model, cadenas) {
  const B = model.bones, mallas = [];
  model.root.updateMatrixWorld(true);
  model.root.traverse((o) => { if (o.isSkinnedMesh) mallas.push(o); });
  const escala = model.root.getWorldScale(esc).x || 1;
  const tramos = new Map(); // hueso → línea del tramo, para medir la distancia de sus vértices
  const tramo = (a, b) => { if (B[a] && B[b]) tramos.set(a, { l: new THREE.Line3(B[a].getWorldPosition(new THREE.Vector3()), B[b].getWorldPosition(new THREE.Vector3())), d: [] }); };
  for (const [a, b] of CUERPO) tramo(a, b);
  for (const c of cadenas) for (let i = 0; i < c.length - 1; i++) tramo(c[i], c[i + 1]);
  for (const o of mallas) {
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i += 2) {
      let hueso = 0, peso = 0;
      for (let k = 0; k < 4; k++) if (sw.getComponent(i, k) > peso) { peso = sw.getComponent(i, k); hueso = si.getComponent(i, k); }
      const n = o.skeleton.bones[hueso].name;
      // los dedos cuentan como mano
      const t = tramos.get(n) || (/^(carpo|metacarpo|falange_(proximal|media|distal)_(indice|corazon|anular|menique|pulgar))_([LR])/.test(n) ? tramos.get('hand_' + n.slice(-1)) : null);
      if (!t || peso < 0.6) continue;
      o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
      t.d.push(t.l.closestPointToPoint(v, true, Q).distanceTo(v) / escala);
    }
  }
  const r = (n, p, def) => percentil(tramos.get(n)?.d || [], p, def);
  return {
    cuerpo: CUERPO.filter(([a, b]) => B[a] && B[b]).map(([a, b, holgura]) => ({ a: B[a], b: B[b], r: r(a, 0.6, 0.05) + holgura, tronco: a === 'spine' || a === 'chest' })),
    // el pelo es esponjoso: se toma algo menos que su borde
    colas: cadenas.map((c) => c.filter((n) => B[n])).filter((c) => c.length > 2).map((c) => ({ huesos: c.map((n) => B[n]), r: c.map((n, i) => r(c[Math.max(0, i - 1)], 0.6, 0.05)) })),
  };
}

export function separadorDeColas(model, id) {
  const cadenas = CADENAS[id];
  if (!cadenas) return null;
  let datos = null;
  const estados = {}; // una memoria por capa (animación base y gesto) para que no se sumen entre sí
  return {
    // guardar: lista donde dejar la rotación anterior de cada hueso tocado (para poder deshacerla)
    separar(dt, capa, guardar) {
      datos ||= medir(model, cadenas);
      if (!datos.colas.length) return;
      const st = (estados[capa] ||= datos.colas.map((c) => c.huesos.map(() => new THREE.Vector3())));
      model.root.updateMatrixWorld(true);
      const escala = model.root.getWorldScale(esc).x || 1;
      model.root.getWorldQuaternion(qb); qi.copy(qb).invert();
      atras.set(0, 0, -1).applyQuaternion(qb);
      const capsulas = datos.cuerpo.map((c) => ({ a: c.a.getWorldPosition(new THREE.Vector3()), b: c.b.getWorldPosition(new THREE.Vector3()), r: c.r * escala, tronco: c.tronco }));
      const sube = 1 - Math.exp(-22 * Math.min(dt, 0.05)), baja = 1 - Math.exp(-6 * Math.min(dt, 0.05));
      datos.colas.forEach((cola, n) => {
        // desde el tercer punto: la base va unida a la cadera y no se mueve
        for (let i = 2; i < cola.huesos.length; i++) {
          const hueso = cola.huesos[i - 1], punta = cola.huesos[i];
          hueso.getWorldPosition(A); punta.getWorldPosition(P);
          N.copy(P);
          for (let paso = 0; paso < 2; paso++) for (const c of capsulas) apartar(c, N, cola.r[i] * escala, true);
          // si lo que entra es un tramo más allá (la punta rizada), este hueso ayuda a sacarlo: arrastra todo lo que cuelga de él
          let mayor = 0; E.set(0, 0, 0);
          for (let k = i + 1; k < cola.huesos.length; k++) {
            cola.huesos[k].getWorldPosition(F);
            G.copy(F);
            for (const c of capsulas) apartar(c, G, cola.r[k] * escala, false);
            G.sub(F);
            if (G.length() > mayor) { mayor = G.length(); E.copy(G); }
          }
          N.addScaledVector(E, 0.6);
          const memoria = st[n][i];
          D.copy(N).sub(P).applyQuaternion(qi).divideScalar(escala); // en el espacio del personaje: gira con él
          memoria.lerp(D, D.lengthSq() > memoria.lengthSq() ? sube : baja);
          if (memoria.lengthSq() < 1e-6) continue;
          N.copy(memoria).multiplyScalar(escala).applyQuaternion(qb).add(P);
          P.sub(A).normalize(); N.sub(A).normalize();
          giro.setFromUnitVectors(P, N);
          const ang = 2 * Math.acos(Math.min(1, Math.abs(giro.w)));
          if (ang > 0.6) giro.slerp(qm.identity(), 1 - 0.6 / ang); // nunca un quiebro brusco
          if (guardar) guardar(hueso);
          hueso.getWorldQuaternion(qm).premultiply(giro);
          hueso.quaternion.copy(hueso.parent.getWorldQuaternion(qp).invert().multiply(qm));
          hueso.updateWorldMatrix(false, true);
        }
      });
    },
  };
}
