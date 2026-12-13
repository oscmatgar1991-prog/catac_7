import * as THREE from 'three';

/* ======================================================================
   PLATAFORMAS A LAS QUE SE SUBE (sólidos con etiqueta 'ledge': campanario de TIERRA, plataforma del bosque...)
   La cuerda, la cola de Jaglion y la lengua del Komodo comparten esto: detectan la plataforma y suben al héroe
   entero hasta ARRIBA, pasando por delante del borde (nunca a través de la tabla) y dejándolo de pie encima.
   ====================================================================== */
const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

export function findLedge(world, p, range = 16, maxRise = 18) {
  const P = p.pos, fx = Math.sin(p.facing), fz = Math.cos(p.facing);
  let best = null, bs = Infinity;
  for (const s of world.solidsNear(P.x - range, P.x + range, P.z - range, P.z + range, [])) {
    if (s.tag !== 'ledge') continue;
    const rise = s.y1 - P.y;
    if (rise < 1.6 || rise > maxRise) continue;
    const nx = clamp(P.x, s.x0, s.x1), nz = clamp(P.z, s.z0, s.z1), dist = Math.hypot(nx - P.x, nz - P.z);
    if (dist > range) continue;
    const dot = dist > 0.1 ? ((nx - P.x) * fx + (nz - P.z) * fz) / dist : 1;
    if (dist > 4 && dot < 0.25) continue; // mirando hacia ella (salvo que esté casi encima)
    const sc = dist - dot * 4;
    if (sc < bs) { bs = sc; best = s; }
  }
  if (!best) return null;
  const s = best;
  // punto de llegada: sobre la plataforma, en la vertical más próxima al héroe
  const to = new THREE.Vector3(clamp(P.x, s.x0 + 0.5, s.x1 - 0.5), s.y1 + 0.02, clamp(P.z, s.z0 + 0.5, s.z1 - 0.5));
  // borde por el que se sube: la cara libre (sin pared detrás) más cercana al héroe
  const faces = [[to.x, s.z1 + 0.75], [to.x, s.z0 - 0.75], [s.x1 + 0.75, to.z], [s.x0 - 0.75, to.z]];
  let edge = null, bd = Infinity;
  for (const [x, z] of faces) {
    const tapado = world.solidsNear(x - 0.3, x + 0.3, z - 0.3, z + 0.3, []).some((q) => q !== s && x > q.x0 - 0.3 && x < q.x1 + 0.3 && z > q.z0 - 0.3 && z < q.z1 + 0.3 && q.y1 > s.y1 - 1 && q.y0 < s.y1 + 1.5);
    const d = Math.hypot(x - P.x, z - P.z) + (tapado ? 1000 : 0);
    if (d < bd) { bd = d; edge = new THREE.Vector3(x, s.y1 + 0.8, z); }
  }
  // el camino hasta el borde no puede atravesar un edificio (p. ej. estando detrás de la torre)
  for (let i = 1; i < 16; i++) {
    const x = P.x + (edge.x - P.x) * i / 16, y = P.y + (edge.y - P.y) * i / 16 + 0.5, z = P.z + (edge.z - P.z) * i / 16;
    if (world.solidsNear(x - 0.1, x + 0.1, z - 0.1, z + 0.1, []).some((q) => q !== s && q.tag === 'building' && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && y > q.y0 && y < q.y1)) return null;
  }
  return { solid: s, to, edge };
}

// ¿hay alguien esperando rescate encima de esa plataforma?
export function ledgeVictim(g, led) {
  const s = led.solid;
  return g.victims.some((v) => v.state === 'waiting' && !v.hidden && v.wpos.x > s.x0 - 1 && v.wpos.x < s.x1 + 1 && v.wpos.z > s.z0 - 1 && v.wpos.z < s.z1 + 1 && Math.abs(v.wpos.y - s.y1) < 1.5);
}

// posición en la subida (k de 0 a 1): primero hasta asomar por el borde, después adentro y de pie
export function ledgePos(from, led, k, out = new THREE.Vector3()) {
  const A = 0.72;
  if (k < A) {
    const u = k / A, e = u * u * (3 - 2 * u);
    return out.lerpVectors(from, led.edge, e);
  }
  const u = (k - A) / (1 - A);
  out.lerpVectors(led.edge, led.to, u);
  out.y += Math.sin(u * Math.PI) * 0.35;
  return out;
}
