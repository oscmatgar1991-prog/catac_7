/* Animación por huesos de los gólems de los eventos (esqueleto de tools/rig_golem.mjs). Los huesos no tienen
   rotación de reposo: X = cabecear (+ baja el morro / la mandíbula), Y = girar, Z = ladear. */
export function golemBones(model) {
  const B = {};
  model.traverse((o) => { if (o.isBone) B[o.name] = o; });
  return B.jaw ? B : null;
}

// p: { jaw, head, headY, spine, front, rear, curl, t, walk }
export function poseGolem(B, p) {
  if (!B) return;
  const t = p.t || 0, s = Math.sin(t * 2.3);
  B.spine.rotation.x = (p.spine || 0) + s * 0.015;               // respira
  B.head.rotation.x = (p.head || 0) - s * 0.02;
  B.head.rotation.y = p.headY || 0;
  B.jaw.rotation.x = p.jaw || 0;
  for (const [n, k] of [['L', 1], ['R', -1]]) {
    const paso = (p.walk || 0) * Math.sin(t * 7 + (k > 0 ? 0 : Math.PI));
    B[`upper_arm_${n}`].rotation.set((p.front || 0) + paso, 0, k * (p.curl || 0));
    B[`forearm_${n}`].rotation.x = -(p.front || 0) * 0.6 + Math.max(0, paso) * 0.5;
    B[`thigh_${n}`].rotation.set((p.rear || 0) - paso * 0.7, 0, k * (p.curl || 0) * 0.6);
    B[`shin_${n}`].rotation.x = -(p.rear || 0) * 0.6;
  }
}
