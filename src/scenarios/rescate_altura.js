import * as THREE from 'three';
import { terrainH } from '../terrain.js';
import { M4, unitBox } from '../kit.js';

/* ======================================================================
   RESCATE VERTICAL (mundo Terremoto)
   Andamios y balcones de emergencia ADOSADOS a edificios que ya existen (no se toca ningún edificio).
   · balcón/terraza: 2 niveles (escombrera → balcón, 5,3 m)
   · plataforma alta: 4 niveles en espiral (hasta 10,6 m), solo en los edificios altos
   Cada escalón sube 2,65 m: el héroe lo trepa solo al avanzar contra él (player.js, MANTLE = 2,8).
   Ningún nivel queda encima de otro, así que al trepar nunca se choca con la cabeza.
   ====================================================================== */
const STEP_UP = 2.65;
const TW = 2.4, TD = 2.2;          // ancho (a lo largo de la fachada) y fondo de cada nivel
const GRUESO = 1.9;                // caja de colisión de un nivel colgado: baja lo bastante para que tope también el héroe más bajo
const COL = { losa: 0xa89a86, tabla: 0x9a7a52, poste: 0x565c63, borde: 0xe8a030, grieta: 0x2a2622, escombro: 0x8a7a6a };
// posiciones [a lo largo, fondo]: fondo 0 = pegado a la pared
const RUTA = { balcon: [[-1, 0], [1, 0]], alto: [[-1, 1], [1, 1], [1, 0], [-1, 0]] };
const CARAS = [[0, 1], [1, 0], [-1, 0], [0, -1]];

export function rescateVertical(K, scene, { libre, mobile }) {
  const usados = [];               // sitios ya puestos { x, z }
  const temblor = [];              // barandillas sueltas que vibran durante los seísmos

  // ¿cabe un sitio de este tipo contra esta cara del edificio? devuelve las posiciones o null
  const encaja = (b, [nx, nz], tipo) => {
    const tx = -nz, tz = nx, off = (nx ? b.w : b.d) / 2, ruta = RUTA[tipo], fondos = tipo === 'alto' ? 2 : 1;
    const punto = (a, f) => ({ x: b.x + nx * (off + f) + tx * a, z: b.z + nz * (off + f) + tz * a });
    const entrada = punto(ruta[0][0] * TW / 2, fondos * TD + 1);
    const base = terrainH(entrada.x, entrada.z);
    const niveles = ruta.map(([a, f], i) => ({ ...punto(a * TW / 2, f * TD + TD / 2), y: base + STEP_UP * (i + 1) }));
    // todo el hueco (andamio y paso de entrada) debe ser calle llana y libre
    for (let a = -TW; a <= TW; a += 1.2) {
      for (let f = 0.8; f <= fondos * TD + 2; f += 1.1) {
        const p = punto(a, f), g = terrainH(p.x, p.z);
        if (g - base > 0.3 || base - g > 0.3 || !libre(p.x, p.z, b)) return null;
      }
    }
    const g0 = terrainH(niveles[0].x, niveles[0].z);
    if (niveles[0].y - g0 > 2.75 || niveles[0].y - base > 2.75) return null;
    return { b, n: [nx, nz], t: [tx, tz], tipo, base, niveles };
  };

  // elige edificios repartidos: cada vez el que queda más lejos de los ya usados
  const elegir = (lista, tipo, max) => {
    let n = 0;
    const libres = lista.slice();
    while (n < max && libres.length) {
      const lejos = (b) => (usados.length ? Math.min(...usados.map((u) => Math.hypot(u.x - b.x, u.z - b.z))) : Math.hypot(b.x, b.z));
      libres.sort((p, q) => lejos(q) - lejos(p));
      const b = libres.shift();
      if (usados.some((u) => u.b === b)) continue;
      for (const cara of CARAS) {
        const s = encaja(b, cara, tipo);
        if (!s) continue;
        levantar(s, n);
        usados.push({ x: b.x, z: b.z, b, niveles: s.niveles });
        n++;
        break;
      }
    }
    return n;
  };

  const caja = (s, x, y0, z, a, h, f, color, ry = Math.atan2(s.n[0], s.n[1])) => K.box(x, y0, z, a, h, f, color, { solid: false, ry });

  const levantar = (s, idx) => {
    const { n: [nx, nz], t: [tx, tz], niveles, base, tipo } = s;
    const ry = Math.atan2(nx, nz);
    const bloque = (p, y0, y1, tag) => {
      const hx = (Math.abs(tx) * TW + Math.abs(nx) * TD) / 2, hz = (Math.abs(tz) * TW + Math.abs(nz) * TD) / 2;
      K.solid(p.x - hx, p.x + hx, y0, y1, p.z - hz, p.z + hz, tag);
    };
    niveles.forEach((p, i) => {
      const fin = i === niveles.length - 1;
      if (i === 0) {
        // escombrera: losas caídas apiladas (macizo desde el suelo)
        const g = terrainH(p.x, p.z) - 0.3, h = p.y - g;
        bloque(p, g - 1, p.y, 'building');
        caja(s, p.x, g, p.z, TW, h * 0.42, TD, COL.escombro);
        caja(s, p.x + tx * 0.12, g + h * 0.42, p.z + tz * 0.12, TW * 0.9, h * 0.33, TD * 0.92, COL.losa, ry + 0.06);
        caja(s, p.x, g + h * 0.75, p.z, TW, h * 0.25, TD, COL.escombro, ry - 0.03);
        caja(s, p.x, p.y - 0.01, p.z, TW, 0.05, TD, COL.losa);
      } else {
        bloque(p, p.y - GRUESO, p.y, 'building');
        caja(s, p.x, p.y - 0.28, p.z, TW, 0.28, TD, fin ? COL.losa : COL.tabla);
        // postes hasta el suelo por las esquinas exteriores (andamio de emergencia)
        for (const a of [-1, 1]) {
          const px = p.x + tx * a * (TW / 2 - 0.1) + nx * (TD / 2 - 0.1), pz = p.z + tz * a * (TW / 2 - 0.1) + nz * (TD / 2 - 0.1);
          const g = terrainH(px, pz);
          caja(s, px, g - 0.2, pz, 0.14, p.y - g, 0.14, COL.poste);
        }
        caja(s, p.x, p.y - 0.75, p.z, TW, 0.1, 0.1, COL.poste);
        // cruz de refuerzo en la cara exterior (de poste a poste) y vigas de anclaje hacia la pared
        const g = terrainH(p.x, p.z), alto = Math.min(2.4, p.y - 0.75 - g), ancho = TW - 0.2;
        const largo = Math.hypot(ancho, alto), ang = Math.atan2(ancho, alto);
        for (const lado of [-1, 1]) {
          K.batch.add(unitBox, 'flat', M4(p.x + tx * lado * ancho / 2 + nx * (TD / 2 - 0.1), p.y - 0.75 - alto, p.z + tz * lado * ancho / 2 + nz * (TD / 2 - 0.1), 0.07, largo, 0.07, 0, ry, -lado * ang), COL.poste);
          caja(s, p.x + tx * lado * (TW / 2 - 0.15) - nx * 0.45, p.y - 0.46, p.z + tz * lado * (TW / 2 - 0.15) - nz * 0.45, 0.16, 0.18, TD + 0.9, COL.poste);
        }
        // juntas de los tablones
        for (const a of [-0.6, 0, 0.6]) caja(s, p.x + tx * a, p.y - 0.005, p.z + tz * a, 0.035, 0.012, TD - 0.16, COL.grieta);
      }
      // canto naranja: se ve desde la calle por dónde se sube
      caja(s, p.x + nx * (TD / 2 - 0.05), p.y - 0.12, p.z + nz * (TD / 2 - 0.05), TW, 0.14, 0.12, COL.borde);
      // grietas en algunas losas
      if ((i + idx) % 2 === 1) {
        caja(s, p.x - tx * 0.3, p.y, p.z - tz * 0.3, 1.3, 0.025, 0.06, COL.grieta, ry + 0.7);
        caja(s, p.x + tx * 0.25, p.y, p.z + tz * 0.25, 0.8, 0.025, 0.05, COL.grieta, ry - 0.5);
      }
    });
    // cascotes caídos al pie de la escombrera (decorado, no estorban)
    const c0 = niveles[0];
    [[-1.45, 0.5, 0.55], [-1.6, -0.4, 0.35], [1.45, 0.9, 0.4], [0.3, 1.45, 0.3], [-0.7, 1.4, 0.45]].forEach(([a, f, r], k) => {
      const x = c0.x + tx * a + nx * f, z = c0.z + tz * a + nz * f;
      K.batch.add(unitBox, 'flat', M4(x, terrainH(x, z) - 0.08, z, r, r * 0.6, r * 0.8, 0.25 * (k % 2 ? 1 : -1), k * 1.3, 0.2), k % 2 ? COL.losa : COL.escombro);
    });
    const top = niveles[niveles.length - 1];
    // puerta abierta en la fachada, detrás de la persona, y grietas en la pared
    caja(s, top.x - nx * (TD / 2 - 0.04), top.y, top.z - nz * (TD / 2 - 0.04), 1.1, 1.9, 0.08, COL.grieta);
    for (let k = 0; k < 3; k++) caja(s, top.x - nx * (TD / 2 - 0.05) + tx * (0.8 + k * 0.18), top.y - 0.4 - k * 0.55, top.z - nz * (TD / 2 - 0.05) + tz * (0.8 + k * 0.18), 0.07, 0.65, 0.05, COL.grieta);
    temblor.push(barandilla(s, top));
    K.cand(tipo === 'alto' ? 'alto_plataforma' : 'alto_balcon', top.x, top.y + 0.02, top.z,
      { zone: `${tipo === 'alto' ? 'plataforma' : 'balcón'} ${idx + 1}`, tier: tipo === 'alto' ? 'high' : 'balcony', face: ry });
  };

  // barandilla del nivel de arriba (sin colisión): una sola malla instanciada, para poder sacudirla en los seísmos
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: COL.borde });
  const barandilla = (s, p) => {
    const { n: [nx, nz], t: [tx, tz] } = s;
    const ry = Math.atan2(nx, nz), piezas = [];
    const frente = (a, f) => [p.x + tx * a + nx * f, p.z + tz * a + nz * f];
    for (const a of [-1.14, 0, 1.14]) piezas.push([...frente(a, TD / 2 - 0.06), p.y + 0.45, 0.09, 0.9, 0.09]);
    piezas.push([...frente(0, TD / 2 - 0.06), p.y + 0.92, TW, 0.1, 0.1]);
    const mesh = new THREE.InstancedMesh(unit, mat, piezas.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0));
    piezas.forEach(([x, z, y, a, h, f], i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(a, h, f))));
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  };

  const casas = K.buildings.filter((b) => b.kind !== 'casas dañadas' && b.h > 5); // las ladeadas se quedan como están
  const altos = elegir(casas.filter((b) => b.h > 11), 'alto', mobile ? 3 : 4);
  const balcones = elegir(casas, 'balcon', mobile ? 4 : 6);

  return {
    altos, balcones,
    puestos: usados.flatMap((u) => u.niveles),
    // k = fuerza del seísmo (0 = quieto): vibran unos centímetros, sin mover el suelo donde se pisa
    temblor(k, t) {
      for (let i = 0; i < temblor.length; i++) {
        const m = temblor[i];
        m.position.set(k ? Math.sin(t * 37 + i) * 0.05 * k : 0, k ? Math.sin(t * 29 + i * 2) * 0.025 * k : 0, k ? Math.cos(t * 33 + i) * 0.05 * k : 0);
      }
    },
  };
}
