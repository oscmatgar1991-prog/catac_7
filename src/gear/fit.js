/* PERFILES DE ANCLAJE POR HÉROE (medidos sobre cada modelo, en centímetros respecto al hueso, con el héroe mirando a +Z).
   El equipo es el mismo para los ocho: solo cambian estas medidas.
   casco  · brow = borde delantero (por encima de ojos y gafas), top = coronilla, w = medio ancho, front/back = fondo (hueso `head`)
   mouth  · [alto, frente] de los labios (hueso `head`)
   torso  · top/bottom = hombros y cintura, w = medio ancho, front/back = superficie del pecho y de la espalda (hueso `chest`)
   limb   · radio de antebrazo, espinilla y hombro · hand = tamaño de la mano (1 = héroe de 1,80 m) */
const P = {
  jago:   { casco: { brow: 25, top: 38, w: 17, front: 18.5, back: -18 }, mouth: [0, 21], torso: { top: 15, bottom: -21, w: 13.5, front: 11, back: -11 }, limb: { arm: 6.2, shin: 8, shoulder: 8.5 }, hand: 1.05 },
  kairo:  { casco: { brow: 15, top: 31, w: 15, front: 21, back: -12 }, mouth: [-4, 20], torso: { top: 19, bottom: -19, w: 20, front: 17.5, back: -16 }, limb: { arm: 9.5, shin: 9, shoulder: 12 }, hand: 1.25 },
  kyra:   { casco: { brow: 17, top: 29, w: 12.5, front: 14.5, back: -12 }, mouth: [-6, 13], torso: { top: 14, bottom: -15, w: 11, front: 11.5, back: -8.5 }, limb: { arm: 5, shin: 6.5, shoulder: 7 }, hand: 0.9, cap: [-19, 4] },
  halley: { casco: { brow: 17, top: 23, w: 9, front: 11, back: -9 }, mouth: [1.5, 11.5], torso: { top: 7, bottom: -10, w: 7.5, front: 6.5, back: -6 }, limb: { arm: 3.6, shin: 4.4, shoulder: 5 }, hand: 0.62 },
  lira:   { casco: { brow: 17, top: 29, w: 13.5, front: 16, back: -14 }, mouth: [-4, 16], torso: { top: 11, bottom: -24, w: 11.5, front: 9.5, back: -9 }, limb: { arm: 5, shin: 6.5, shoulder: 7 }, hand: 0.9 },
  ambar:  { casco: { brow: 16, top: 25, w: 11.5, front: 14, back: -10 }, mouth: [-5, 12.5], torso: { top: 13, bottom: -19, w: 13, front: 11, back: -10 }, limb: { arm: 5.5, shin: 6, shoulder: 8 }, hand: 0.95 },
  nilo:   { casco: { brow: 27, top: 36, w: 18, front: 20, back: -16 }, mouth: [-3, 16], torso: { top: 14, bottom: -23, w: 15.5, front: 13, back: -12 }, limb: { arm: 6, shin: 8, shoulder: 8 }, hand: 0.95 },
  voya:   { casco: { brow: 25, top: 44, w: 17, front: 21, back: -17 }, mouth: [2.5, 16], torso: { top: 14, bottom: -22, w: 19.5, front: 21, back: -18 }, limb: { arm: 7.5, shin: 8.5, shoulder: 11 }, hand: 1.15 },
};
const cm = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / 100]));
const CACHE = {};
export function fitOf(id) {
  if (CACHE[id]) return CACHE[id];
  const f = P[id] || P.jago;
  return (CACHE[id] = { casco: cm(f.casco), mouth: { y: f.mouth[0] / 100, z: f.mouth[1] / 100 }, torso: cm(f.torso), limb: cm(f.limb), hand: f.hand, cap: f.cap && { x: f.cap[0] / 100, y: f.cap[1] / 100 } });
}
