/* Colisión horizontal de enemigos y compañeros con los sólidos del escenario (el héroe tiene la suya en player.js):
   se les empuja fuera de árboles, rocas, casas y arbustos, y suben los escalones bajos en vez de atravesarlos. */
const ESCALON = 0.6;
const lista = [];

// ¿este sólido corta el paso a la altura del cuerpo? → desplazamiento [dx, dz] para salir, o null
function salida(s, x, z, r, y, h) {
  if (s.y1 <= y + ESCALON || s.y0 >= y + h) return null;
  if (s.round) {
    const dx = x - (s.x0 + s.x1) / 2, dz = z - (s.z0 + s.z1) / 2, d = Math.hypot(dx, dz), min = r + s.round;
    if (d >= min) return null;
    return d > 1e-3 ? [(dx / d) * (min - d), (dz / d) * (min - d)] : [min, 0];
  }
  if (s.rect) { // caja girada
    const q = s.rect, dx = x - q.cx, dz = z - q.cz, a = dx * q.fz - dz * q.fx, b = dx * q.fx + dz * q.fz;
    const pa = q.a + r - Math.abs(a), pb = q.b + r - Math.abs(b);
    if (pa <= 0 || pb <= 0) return null;
    if (pa < pb) { const k = (Math.sign(a) || 1) * pa; return [q.fz * k, -q.fx * k]; }
    const k = (Math.sign(b) || 1) * pb; return [q.fx * k, q.fz * k];
  }
  const px = x < (s.x0 + s.x1) / 2 ? x + r - s.x0 : -(s.x1 - (x - r)), pz = z < (s.z0 + s.z1) / 2 ? z + r - s.z0 : -(s.z1 - (z - r));
  if (x + r <= s.x0 || x - r >= s.x1 || z + r <= s.z0 || z - r >= s.z1) return null;
  return Math.abs(px) < Math.abs(pz) ? [-px, 0] : [0, -pz];
}

export function empujar(world, pos, r, h, omitir) {
  if (!world || !world.solidsNear) return false;
  let tocado = false;
  for (let k = 0; k < 3; k++) {
    let mov = false;
    for (const s of world.solidsNear(pos.x - r, pos.x + r, pos.z - r, pos.z + r, lista)) {
      if (omitir && s.tag === omitir) continue;
      const d = salida(s, pos.x, pos.z, r, pos.y, h);
      if (d) { pos.x += d[0]; pos.z += d[1]; mov = tocado = true; }
    }
    if (!mov) break;
  }
  return tocado;
}

export function bloquea(world, x, z, r, y, h) {
  if (!world || !world.solidsNear) return false;
  return world.solidsNear(x - r, x + r, z - r, z + r, lista).some((s) => salida(s, x, z, r, y, h));
}

// cuánto se mete el cuerpo en lo que hay ahí (0 = libre o solo rozando)
export function hundido(world, x, z, r, y, h) {
  if (!world || !world.solidsNear) return 0;
  let n = 0;
  for (const s of world.solidsNear(x - r, x + r, z - r, z + r, lista)) { const d = salida(s, x, z, r, y, h); if (d) n = Math.max(n, Math.hypot(d[0], d[1])); }
  return n;
}

// suelo bajo los pies: el terreno o un escalón, losa o plataforma que ya tenga a su altura
export function apoyo(world, x, z, r, y, suelo) {
  let alto = suelo;
  if (!world || !world.solidsNear) return alto;
  for (const s of world.solidsNear(x - r * 0.6, x + r * 0.6, z - r * 0.6, z + r * 0.6, lista)) {
    if (s.round || s.rect) continue;
    if (s.y1 > alto && s.y1 <= y + ESCALON) alto = s.y1;
  }
  return alto;
}
