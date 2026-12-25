/* NAVEGACIÓN DE ENEMIGOS: cuando el camino recto está cortado, buscan una ruta por una rejilla local (A*) usando las
   mismas reglas con las que caminan (`tramo`): sólidos, laderas, muros y desniveles. No atraviesan ni se teletransportan. */
const C = 0.6, ALCANCE = 34, VECINOS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// recorre la línea recta a trozos, siguiendo el suelo: devuelve la altura al llegar, o null si está cortada
function recorre(ag, x0, z0, x1, z1, piso, trozo = 0.3) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / trozo));
  let x = x0, z = z0;
  for (let i = 1; i <= n; i++) {
    const nx = x0 + ((x1 - x0) * i) / n, nz = z0 + ((z1 - z0) * i) / n;
    piso = ag.tramo(x, z, nx, nz, piso);
    if (piso === null) return null;
    x = nx; z = nz;
  }
  return piso;
}
export const despejado = (ag, x0, z0, x1, z1, piso) => recorre(ag, x0, z0, x1, z1, piso) !== null;

// ruta desde la posición del agente hasta (gx, gz): lista de puntos; si no se llega, hasta lo más cerca posible
export function buscarRuta(ag, gx, gz, max = 700) {
  const it = explorar(ag, gx, gz, max);
  for (;;) { const r = it.next(); if (r.done) return r.value; }
}
// la misma búsqueda, por tandas: así un rodeo largo se reparte en varios fotogramas y no da tirones
function* explorar(ag, gx, gz, max) {
  const x0 = ag.pos.x, z0 = ag.pos.z, h = (x, z) => Math.hypot(gx - x, gz - z);
  const inicio = { i: 0, j: 0, x: x0, z: z0, piso: ag.pisoActual(), g: 0, f: h(x0, z0), de: null };
  const monton = [inicio], nodos = new Map([['0,0', inicio]]);
  const sube = (n) => { monton.push(n); let k = monton.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (monton[p].f <= n.f) break; monton[k] = monton[p]; k = p; } monton[k] = n; };
  const baja = () => {
    const top = monton[0], u = monton.pop();
    if (monton.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= monton.length) break; if (c + 1 < monton.length && monton[c + 1].f < monton[c].f) c++; if (monton[c].f >= u.f) break; monton[k] = monton[c]; k = c; } monton[k] = u; }
    return top;
  };
  let mejor = inicio, llega = false, abiertos = 0;
  while (monton.length && abiertos++ < max) {
    const n = baja();
    if (n.cerrado) continue;
    n.cerrado = true;
    if (abiertos % 160 === 0) yield;
    if (h(n.x, n.z) < h(mejor.x, mejor.z)) mejor = n;
    if (h(n.x, n.z) < 0.85) { mejor = n; llega = true; break; }
    for (const [di, dj] of VECINOS) {
      const i = n.i + di, j = n.j + dj, clave = i + ',' + j;
      if (Math.abs(i) > ALCANCE || Math.abs(j) > ALCANCE) continue;
      const g = n.g + (di && dj ? 1.414 : 1) * C, ya = nodos.get(clave);
      if (ya && (ya.cerrado || ya.g <= g)) continue;
      const x = x0 + i * C, z = z0 + j * C;
      if (ag.dentro && !ag.dentro(x, z)) continue;
      const piso = recorre(ag, n.x, n.z, x, z, n.piso, 0.45);
      if (piso === null) continue;
      const nuevo = { i, j, x, z, piso, g, f: g + h(x, z) * 1.15, de: n };
      nodos.set(clave, nuevo); sube(nuevo);
    }
  }
  const puntos = [];
  for (let n = mejor; n && n.de; n = n.de) puntos.push(n);
  puntos.reverse();
  return { puntos, llega, gx, gz };
}

/* Dirección en la que debe caminar el agente hacia (gx, gz): recta si está despejado; si no, siguiendo su ruta.
   Devuelve { x, z, dist } del siguiente punto. */
export function guiar(ag, gx, gz, dt) {
  const n = ag.nav || (ag.nav = { t: Math.random() * 0.25, edad: 9, ruta: null, quieto: 0, x: ag.pos.x, z: ag.pos.z });
  n.t -= dt; n.edad += dt; n.quieto += dt;
  if (n.busq) { // rodeo largo en curso: avanza una tanda por fotograma
    const r = n.busq.next();
    if (r.done) { n.busq = null; n.ruta = r.value; n.edad = 0; if (!n.ruta.llega && ag.slot != null) ag.slot += 1.3; } // ese puesto no se alcanza: prueba por otro lado
  }
  let atascado = false;
  if (n.quieto >= 1) { // en un segundo casi no ha avanzado aunque quiere ir lejos
    atascado = Math.hypot(ag.pos.x - n.x, ag.pos.z - n.z) < 0.35 && Math.hypot(gx - ag.pos.x, gz - ag.pos.z) > 1.2;
    n.quieto = 0; n.x = ag.pos.x; n.z = ag.pos.z;
  }
  if (!n.busq && (n.t <= 0 || atascado)) {
    n.t = 0.25 + Math.random() * 0.1;
    const lejos = Math.hypot(gx - ag.pos.x, gz - ag.pos.z), k = Math.min(1, 14 / Math.max(lejos, 1e-3));
    const recto = !atascado && (lejos < 0.9 || despejado(ag, ag.pos.x, ag.pos.z, ag.pos.x + (gx - ag.pos.x) * k, ag.pos.z + (gz - ag.pos.z) * k, ag.pisoActual()));
    if (recto) n.ruta = null;
    else if (n.edad > 0.8 && (!n.ruta || !n.ruta.puntos.length || atascado || Math.hypot(gx - n.ruta.gx, gz - n.ruta.gz) > 2.5 || n.edad > (n.ruta.llega ? 6 : 2.5))) {
      // una ruta que llega se sigue hasta el final (sin cambiar de idea a medio rodeo)
      n.ruta = buscarRuta(ag, gx, gz); n.edad = 0;
      if (!n.ruta.llega) n.busq = explorar(ag, gx, gz, 2600); // no basta una búsqueda corta: busca el rodeo largo
    }
  }
  const P = n.ruta && n.ruta.puntos;
  if (P) while (P.length && Math.hypot(P[0].x - ag.pos.x, P[0].z - ag.pos.z) < 0.18) P.shift();
  const meta = P && P.length ? P[0] : { x: gx, z: gz };
  const dx = meta.x - ag.pos.x, dz = meta.z - ag.pos.z, d = Math.hypot(dx, dz) || 1e-4;
  return { x: dx / d, z: dz / d, dist: d }; // (mira solo hasta el siguiente punto: no se sale de la ruta)
}
