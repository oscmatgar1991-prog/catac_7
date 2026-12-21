import * as THREE from 'three';
import { terrainH } from '../terrain.js';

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
const COL = { tabla: 0x6e6a62, poste: 0x6b737c, diagonal: 0x59616a, marco: 0x3a4047, union: 0x2f343a, borde: 0xf0a51e, franja: 0x2a2a2a, hueco: 0x2a2622 };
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

  /* ---------- andamio metálico: SOLO dibujo (las colisiones son las cajas de cada nivel, sin barras que enganchen) ---------- */
  const tuboGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, mobile ? 5 : 8);
  const cajaGeo = new THREE.BoxGeometry(1, 1, 1);
  const acero = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.55 });
  const pintado = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.1, roughness: 0.8 });
  const ARRIBA = new THREE.Vector3(0, 1, 0), V = () => new THREE.Vector3();
  // un lote por sitio: tubos y piezas planas, cada uno una sola malla instanciada (con desgaste: tono propio por pieza)
  const lote = () => {
    const tubos = [], placas = [];
    let n = 0;
    const tono = (c) => new THREE.Color(c).multiplyScalar(0.86 + 0.24 * (((++n) * 0.6180339) % 1));
    return {
      tubo(a, b, r, color) {
        const d = V().subVectors(b, a), largo = d.length();
        if (largo < 0.02) return;
        tubos.push([new THREE.Matrix4().compose(V().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(ARRIBA, d.divideScalar(largo)), new THREE.Vector3(r * 2, largo, r * 2)), tono(color)]);
      },
      placa(c, ry, ancho, alto, fondo, color) {
        placas.push([new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromAxisAngle(ARRIBA, ry), new THREE.Vector3(ancho, alto, fondo)), tono(color)]);
      },
      montar() {
        const g = new THREE.Group(); g.name = 'andamio';
        for (const [lista, geo, mat] of [[tubos, tuboGeo, acero], [placas, cajaGeo, pintado]]) {
          if (!lista.length) continue;
          const m = new THREE.InstancedMesh(geo, mat, lista.length);
          lista.forEach(([mx, col], i) => { m.setMatrixAt(i, mx); m.setColorAt(i, col); });
          m.castShadow = true; m.receiveShadow = true;
          m.computeBoundingSphere();
          g.add(m);
        }
        scene.add(g);
        return g;
      },
    };
  };

  const levantar = (s, idx) => {
    const { n: [nx, nz], t: [tx, tz], niveles, tipo } = s;
    const ry = Math.atan2(nx, nz), ruta = RUTA[tipo];
    const bloque = (p, y0, y1, tag) => {
      const hx = (Math.abs(tx) * TW + Math.abs(nx) * TD) / 2, hz = (Math.abs(tz) * TW + Math.abs(nz) * TD) / 2;
      K.solid(p.x - hx, p.x + hx, y0, y1, p.z - hz, p.z + hz, tag);
    };
    const L = lote();
    // punto en coordenadas del nivel: a = a lo largo de la fachada, f = hacia la calle
    const en = (p, a, f, y) => new THREE.Vector3(p.x + tx * a + nx * f, y, p.z + tz * a + nz * f);
    const hay = (a, f) => ruta.some(([ra, rf]) => ra === a && rf === f);
    const hx = TW / 2 - 0.06, hf = TD / 2 - 0.08;
    const postes = new Map(); // esquinas compartidas entre niveles vecinos: un solo tubo, hasta la altura mayor

    niveles.forEach((p, i) => {
      const fin = i === niveles.length - 1;
      const [a0, f0] = ruta[i];
      bloque(p, i === 0 ? terrainH(p.x, p.z) - 1.3 : p.y - GRUESO, p.y, 'building'); // (igual que antes)

      // lados abiertos: por donde se entra desde la calle y por donde se pasa al nivel contiguo
      const lados = [
        { id: 'fuera', da: 0, df: 1, abierto: hay(a0, f0 + 1) || (i === 0) },
        { id: 'izq', da: -1, df: 0, abierto: hay(a0 - 2, f0) },
        { id: 'der', da: 1, df: 0, abierto: hay(a0 + 2, f0) },
      ];
      const conBaranda = i > 0 || tipo === 'alto';

      // pasarela: bastidor de acero, tablones antideslizantes y rodapié amarillo de seguridad
      for (let k = 0; k < 5; k++) L.placa(en(p, 0, -TD / 2 + TD * (k + 0.5) / 5, p.y - 0.04), ry, TW - 0.08, 0.07, TD / 5 - 0.035, COL.tabla);
      for (const f of [-TD / 2 + 0.03, TD / 2 - 0.03]) L.tubo(en(p, -TW / 2, f, p.y - 0.13), en(p, TW / 2, f, p.y - 0.13), 0.055, COL.marco);
      for (const a of [-TW / 2 + 0.03, 0, TW / 2 - 0.03]) L.tubo(en(p, a, -TD / 2, p.y - 0.13), en(p, a, TD / 2, p.y - 0.13), 0.045, COL.marco);
      L.placa(en(p, 0, TD / 2 - 0.02, p.y - 0.09), ry, TW, 0.13, 0.045, COL.borde);
      for (let k = 0; k < 8; k += 2) L.placa(en(p, -TW / 2 + TW * (k + 0.5) / 8, TD / 2 + 0.006, p.y - 0.09), ry, TW / 8, 0.13, 0.012, COL.franja); // franjas de aviso

      // esquinas
      for (const a of [-1, 1]) for (const f of [-1, 1]) {
        const q = en(p, a * hx, f * hf, 0), k = `${Math.round(q.x * 3)},${Math.round(q.z * 3)}`;
        const alto = p.y + (conBaranda && !fin ? 1.05 : 0);
        const v = postes.get(k);
        if (!v || v.alto < alto) postes.set(k, { x: q.x, z: q.z, alto });
      }
      // largueros horizontales, diagonales en X y abrazaderas en la cara exterior y los costados libres
      const g = terrainH(p.x, p.z), alto = p.y - 0.16 - g, tramos = Math.max(1, Math.round(alto / STEP_UP));
      const caras = [[[-hx, hf], [hx, hf]]];
      if (!hay(a0 - 2, f0)) caras.push([[-hx, -hf], [-hx, hf]]);
      if (!hay(a0 + 2, f0)) caras.push([[hx, -hf], [hx, hf]]);
      for (const [u, w] of caras) {
        for (let k = 0; k < tramos; k++) {
          const y0 = g + alto * k / tramos + 0.22, y1 = g + alto * (k + 1) / tramos - 0.06;
          if (y1 - y0 < 0.6) continue;
          L.tubo(en(p, u[0], u[1], y0), en(p, w[0], w[1], y1), 0.028, COL.diagonal);
          L.tubo(en(p, w[0], w[1], y0), en(p, u[0], u[1], y1), 0.028, COL.diagonal);
          L.tubo(en(p, u[0], u[1], y0), en(p, w[0], w[1], y0), 0.036, COL.poste);
          for (const [ca, cf] of [u, w]) { L.placa(en(p, ca, cf, y0), ry, 0.17, 0.11, 0.17, COL.union); L.placa(en(p, ca, cf, y1), ry, 0.17, 0.11, 0.17, COL.union); }
          L.placa(en(p, (u[0] + w[0]) / 2, (u[1] + w[1]) / 2, (y0 + y1) / 2), ry, 0.13, 0.13, 0.13, COL.union); // cruce de la X
        }
      }
      // anclajes cortos a la fachada
      if (f0 === 0) for (const a of [-hx, hx]) {
        L.tubo(en(p, a, -hf, p.y - 0.34), en(p, a, -TD / 2 - 0.22, p.y - 0.34), 0.035, COL.union);
        L.placa(en(p, a, -TD / 2 - 0.2, p.y - 0.34), ry, 0.2, 0.2, 0.05, COL.marco);
      }
      // barandillas de los niveles intermedios (la del nivel de arriba va aparte: vibra en los seísmos)
      if (conBaranda && !fin) for (const l of lados) if (!l.abierto) baranda(L, p, l, ry, en);

      // escalera metálica apoyada en el canto del nivel siguiente
      if (!fin) {
        const q = niveles[i + 1], [a1, f1] = ruta[i + 1];
        const da = Math.sign(a1 - a0), df = Math.sign(f1 - f0);
        // canto compartido, visto desde este nivel; la escalera va pegada a un extremo para no tapar el paso
        const pie = (lat, sep, y) => da
          ? en(p, da * (TW / 2 - sep), f0 === 1 ? hf - 0.45 + lat : -hf + 0.55 + lat, y)
          : en(p, (a0 > 0 ? hx - 0.5 : -hx + 0.5) + lat, df * (TD / 2 - sep), y);
        for (const lat of [-0.26, 0.26]) {
          L.tubo(pie(lat, 0.3, p.y), pie(lat, 0.04, q.y + 0.05), 0.035, COL.union);
          L.tubo(pie(lat, 0.04, q.y + 0.05), pie(lat, 0.04, q.y + 0.75), 0.03, COL.borde); // asideros
        }
        const peldanos = 8;
        for (let k = 1; k < peldanos; k++) { const u = k / peldanos, y = p.y + (q.y - p.y) * u, sep = 0.3 - 0.26 * u; L.tubo(pie(-0.26, sep, y), pie(0.26, sep, y), 0.024, COL.poste); }
      }
    });

    // montantes: un tubo por esquina, con husillo y placa base sobre el terreno
    for (const v of postes.values()) {
      const g = terrainH(v.x, v.z), pie = new THREE.Vector3(v.x, g + 0.2, v.z);
      L.tubo(pie, new THREE.Vector3(v.x, v.alto, v.z), 0.055, COL.poste);
      L.tubo(new THREE.Vector3(v.x, g, v.z), pie, 0.032, COL.union);
      L.placa(new THREE.Vector3(v.x, g + 0.03, v.z), ry, 0.34, 0.06, 0.34, COL.marco);
      L.placa(new THREE.Vector3(v.x, g + 0.2, v.z), ry, 0.16, 0.05, 0.16, COL.borde);
    }

    const top = niveles[niveles.length - 1];
    // puerta abierta en la fachada, detrás de la persona
    L.placa(en(top, 0, -TD / 2 + 0.04, top.y + 0.95), ry, 1.1, 1.9, 0.07, COL.hueco);
    for (const a of [-0.6, 0.6]) L.placa(en(top, a, -TD / 2 + 0.07, top.y + 0.98), ry, 0.1, 1.96, 0.09, COL.marco);
    L.placa(en(top, 0, -TD / 2 + 0.07, top.y + 1.99), ry, 1.3, 0.12, 0.09, COL.marco);
    L.montar();

    // barandilla de arriba (sin poste en el centro: no tapa a quien espera)
    const R = lote(), [af, ff] = ruta[ruta.length - 1];
    for (const l of [{ id: 'fuera', da: 0, df: 1, abierto: hay(af, ff + 1) }, { id: 'izq', da: -1, df: 0, abierto: hay(af - 2, ff) }, { id: 'der', da: 1, df: 0, abierto: hay(af + 2, ff) }]) {
      if (!l.abierto) baranda(R, top, l, ry, en);
    }
    temblor.push(R.montar());
    K.cand(tipo === 'alto' ? 'alto_plataforma' : 'alto_balcon', top.x, top.y + 0.02, top.z,
      { zone: `${tipo === 'alto' ? 'plataforma' : 'balcón'} ${idx + 1}`, tier: tipo === 'alto' ? 'high' : 'balcony', face: ry });
  };

  // barandilla de un lado: pasamanos y barra intermedia amarillos, con postes solo en las esquinas
  function baranda(L, p, l, ry, en) {
    const hx = TW / 2 - 0.06, hf = TD / 2 - 0.08;
    const u = l.df ? [-hx, hf] : [l.da * hx, -hf], w = l.df ? [hx, hf] : [l.da * hx, hf];
    for (const [a, f] of [u, w]) {
      L.tubo(en(p, a, f, p.y - 0.02), en(p, a, f, p.y + 1.02), 0.042, COL.borde);
      L.placa(en(p, a, f, p.y + 1.02), ry, 0.12, 0.09, 0.12, COL.union);
    }
    L.tubo(en(p, u[0], u[1], p.y + 1.0), en(p, w[0], w[1], p.y + 1.0), 0.042, COL.borde);
    L.tubo(en(p, u[0], u[1], p.y + 0.52), en(p, w[0], w[1], p.y + 0.52), 0.028, COL.borde);
  }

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
