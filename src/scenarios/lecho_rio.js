// LECHO DEL RÍO de Camp Fire (agua dulce): arena fluvial, sedimento, grava, cantos rodados, hierbas y ramas hundidas.
// Todo es decorado encima del terreno: no cambia el cauce, la profundidad ni el agua, y no tiene colisiones.
import * as THREE from 'three';
import { propInstances } from '../props.js';
import { terrainH, smoothstep, n2, pathDist, pathPoint } from './common.js';

const tiempo = { value: 0 };

// luz que se quiebra en la superficie: destellos ondulantes y una leve distorsión del dibujo del fondo
function mojar(mat, clave, extra = '') {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = tiempo;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nuniform float uT;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + extra)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vW = (modelMatrix * wp).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;\nuniform float uT;')
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        vec2 onda = vec2(sin(vW.z * 1.7 + uT * 1.3), cos(vW.x * 1.5 + uT * 1.1)) * 0.018;
        diffuseColor *= texture2D(map, vMapUv + onda);
      #endif`)
      .replace('#include <opaque_fragment>', `
        float c = sin(vW.x * 2.1 + uT * 1.2 + sin(vW.z * 1.3 - uT * 0.7)) + sin(vW.z * 2.4 - uT * 1.0 + sin(vW.x * 1.1 + uT * 0.8));
        outgoingLight *= 1.0 + 0.3 * pow(max(0.0, 1.0 - abs(c)), 3.0) - 0.05;
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => clave;
  return mat;
}

// textura de grano y piedrecitas (gris claro: el color lo ponen los vértices)
function texturaGrava(rng) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#d6d6d6';
  g.fillRect(0, 0, 512, 512);
  const elipse = (x, y, rx, ry, a, col) => {
    g.fillStyle = col;
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { // sin costuras al repetirse
      if (x + dx < -20 || x + dx > 532 || y + dy < -20 || y + dy > 532) continue;
      g.beginPath(); g.ellipse(x + dx, y + dy, rx, ry, a, 0, 7); g.fill();
    }
  };
  for (let i = 0; i < 5000; i++) elipse(rng.range(0, 512), rng.range(0, 512), rng.range(1, 2.5), rng.range(1, 2.5), 0, rng.chance(0.5) ? 'rgba(255,255,255,.35)' : 'rgba(80,70,55,.25)');
  for (let i = 0; i < 420; i++) {
    const x = rng.range(0, 512), y = rng.range(0, 512), r = rng.range(3, 11), a = rng.range(0, 3.1), v = Math.round(rng.range(140, 235));
    elipse(x + 2, y + 3, r, r * 0.72, a, 'rgba(40,30,20,.35)');
    elipse(x, y, r, r * 0.72, a, `rgb(${v},${v - 6},${v - 16})`);
    elipse(x - r * 0.25, y - r * 0.25, r * 0.45, r * 0.3, a, 'rgba(255,255,255,.3)');
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// canto rodado: esfera achatada y algo irregular
function canto(detalle) {
  const g = new THREE.IcosahedronGeometry(1, detalle);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.16 * Math.sin(v.x * 2.3 + v.y * 1.7) + 0.12 * Math.cos(v.z * 3.1 - v.x);
    p.setXYZ(i, v.x * k, v.y * k * 0.55, v.z * k);
    v.fromBufferAttribute(p, i).normalize();
    g.attributes.normal.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

// mata de hierba sumergida: cintas finas que se cimbrean con la corriente
function mata(rng) {
  const pos = [], col = [], nor = [];
  for (let h = 0; h < 9; h++) {
    const a = rng.range(0, 6.28), r = rng.range(0, 0.22), alto = rng.range(0.55, 1), cae = rng.range(0.15, 0.45), an = rng.range(0.025, 0.045);
    const bx = Math.cos(a) * r, bz = Math.sin(a) * r, ux = Math.cos(a), uz = Math.sin(a);
    const punto = (t, lado) => [bx + ux * cae * t * t - uz * an * (1 - t * 0.8) * lado, alto * t, bz + uz * cae * t * t + ux * an * (1 - t * 0.8) * lado];
    for (let s = 0; s < 4; s++) {
      const t0 = s / 4, t1 = (s + 1) / 4;
      for (const [t, l] of [[t0, -1], [t0, 1], [t1, 1], [t0, -1], [t1, 1], [t1, -1]]) {
        pos.push(...punto(t, l));
        nor.push(0, 1, 0);
        col.push(0.55 + 0.45 * t, 0.6 + 0.4 * t, 0.45 + 0.3 * t);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// altura de la MALLA visible del terreno (rejilla de 1 m, misma diagonal que buildTerrain): así el manto no la atraviesa
function suelo(x, z) {
  const a = Math.floor(x), b = Math.floor(z), u = x - a, v = z - b;
  const h10 = terrainH(a + 1, b), h01 = terrainH(a, b + 1);
  if (u + v <= 1) { const h = terrainH(a, b); return h + (h10 - h) * u + (h01 - h) * v; }
  const h = terrainH(a + 1, b + 1);
  return h + (h01 - h) * (1 - u) + (h10 - h) * (1 - v);
}

export function lechoRio({ river, waterY, rng, mobile }) {
  const grupo = new THREE.Group();
  grupo.name = 'lechoRio';
  const x0 = -84, x1 = 118, ancho = 7.6;
  const eje = []; // z del centro del cauce cada 0,5 m
  for (let i = 0; i <= 3000; i++) { const q = pathPoint(river, i / 3000); const k = Math.round((q[0] - x0) * 2); if (k >= 0 && k <= (x1 - x0) * 2) eje[k] = q[1]; }
  for (let k = 0; k <= (x1 - x0) * 2; k++) if (eje[k] === undefined) eje[k] = eje[k - 1] ?? river[0][1];
  const zEje = (x) => eje[Math.max(0, Math.min(eje.length - 1, Math.round((x - x0) * 2)))];
  const hundido = (x, z) => { const h = suelo(x, z); return h < waterY - 0.25 && pathDist(x, z, river).d < ancho ? h : null; };
  // relieve suave: solo montículos hacia arriba (las hondonadas son el fondo original, oscurecido)
  const loma = (x, z) => Math.max(0, n2(x + 17, z - 5, 0.23) - 0.45) * 0.45;

  /* ---- manto del cauce: arena clara, sedimento, grava y sombras ---- */
  const COL = { arena: new THREE.Color(0xc9ab74), tierra: new THREE.Color(0x7d6441), grava: new THREE.Color(0x8d877a), limo: new THREE.Color(0x66603f) };
  const PASO = mobile ? 1 : 0.5, TRAMO = 34; // divisores de 1 m: coincide con la malla del terreno
  const mMat = mojar(new THREE.MeshStandardMaterial({ map: texturaGrava(rng), vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'lecho-manto');
  const c = new THREE.Color();
  for (let a = x0; a < x1; a += TRAMO) {
    const largo = Math.min(TRAMO, x1 - a);
    let zA = Infinity, zB = -Infinity;
    for (let x = a; x <= a + largo; x++) { zA = Math.min(zA, zEje(x)); zB = Math.max(zB, zEje(x)); }
    zA = Math.floor(zA - ancho); zB = Math.ceil(zB + ancho);
    const nx = Math.round(largo / PASO), nz = Math.round((zB - zA) / PASO);
    const pos = [], col = [], uv = [], idx = [], ok = [];
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = a + i * PASO, z = zA + j * PASO, h = suelo(x, z);
      const dentro = h < waterY - 0.25 && Math.abs(z - zEje(x)) <= ancho;
      ok.push(dentro);
      const l = dentro ? loma(x, z) : 0;
      pos.push(x, h + 0.03 + l, z);
      uv.push(x / 4.2, (z + Math.sign(z - zEje(x)) * Math.max(0, h + 6.5)) / 4.2); // en las paredes la altura cuenta: el grano no se estira
      c.copy(COL.arena);
      c.lerp(COL.tierra, smoothstep(0.45, 0.62, n2(x, z, 0.11)));
      c.lerp(COL.grava, smoothstep(0.5, 0.64, n2(x + 90, z + 31, 0.17)));
      c.lerp(COL.limo, smoothstep(0.55, 0.72, n2(x - 40, z + 77, 0.08)) * 0.85);
      const sombra = 1 - 0.34 * smoothstep(0.5, 0.3, n2(x + 17, z - 5, 0.23)) + l * 0.6; // hondonadas en sombra, lomas claras
      col.push(c.r * sombra, c.g * sombra, c.b * sombra);
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const p = i * (nz + 1) + j, q = p + nz + 1;
      if (ok[p] && ok[p + 1] && ok[q] && ok[q + 1]) idx.push(p, p + 1, q, p + 1, q + 1, q); // misma diagonal que el terreno
    }
    if (!idx.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mMat);
    m.receiveShadow = true;
    grupo.add(m);
  }

  /* ---- piedras, grava, hierbas (repartidas en grupos, con claros de arena entre ellos) ---- */
  const sitio = (nucleo) => {
    for (let k = 0; k < 30; k++) {
      let x, z;
      if (nucleo) { const a = rng.range(0, 6.28), d = rng.range(0, nucleo[2]); x = nucleo[0] + Math.cos(a) * d; z = nucleo[1] + Math.sin(a) * d; }
      else { x = rng.range(x0, x1); z = zEje(x) + rng.range(-ancho, ancho); }
      const h = hundido(x, z);
      if (h !== null) return [x, h + loma(x, z) + 0.04, z];
    }
    return null;
  };
  const nucleos = (n, r0, r1) => { const l = []; for (let i = 0; i < n; i++) { const p = sitio(); if (p) l.push([p[0], p[2], rng.range(r0, r1)]); } return l; };
  const sembrar = (geo, mat, list, tonos) => {
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
    for (let a = x0; a < x1; a += TRAMO) { // por tramos: lo que no se ve no se dibuja
      const l = list.filter((q) => q.x >= a - 4 && q.x < a + TRAMO - 4 || (a === x0 && q.x < a - 4) || (a + TRAMO >= x1 && q.x >= a + TRAMO - 4));
      if (!l.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, l.length);
      l.forEach((q, i) => {
        M.compose(P.set(q.x, q.y, q.z), Q.setFromEuler(E.set(q.rx || 0, q.ry, q.rz || 0)), S.set(q.s * q.sx, q.s * q.sy, q.s));
        im.setMatrixAt(i, M);
        im.setColorAt(i, c.setHex(tonos[q.t % tonos.length]));
      });
      im.computeBoundingSphere();
      im.receiveShadow = true;
      grupo.add(im);
    }
  };
  const piedras = (n, grupos, s0, s1, alza) => {
    const l = [];
    for (let i = 0; i < n; i++) {
      const p = sitio(rng.chance(0.8) ? grupos[Math.floor(rng.range(0, grupos.length))] : null);
      if (!p) continue;
      const s = s0 + (s1 - s0) * rng.next() ** 2;
      l.push({ x: p[0], y: p[1] + s * alza, z: p[2], s, sx: rng.range(0.8, 1.35), sy: rng.range(0.7, 1.2), rx: rng.range(-0.25, 0.25), ry: rng.range(0, 6.28), rz: rng.range(-0.25, 0.25), t: Math.floor(rng.range(0, 99)) });
    }
    return l;
  };
  const roca = mojar(new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0x17140e }), 'lecho-roca');
  const TONOS = [0x99917f, 0xad9873, 0x7d766a, 0xb3a383, 0x8a7358, 0xa09a8c, 0x6f6e60];
  sembrar(canto(0), roca, piedras(mobile ? 1100 : 2600, nucleos(70, 0.8, 2.6), 0.04, 0.13, 0.25), TONOS);   // grava
  sembrar(canto(1), roca, piedras(mobile ? 260 : 560, nucleos(55, 0.6, 1.8), 0.14, 0.42, 0.2), TONOS);      // cantos rodados

  const hoja = mojar(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), 'lecho-hoja',
    'float alt = position.y; transformed.x += sin(uT * 1.6 + instanceMatrix[3].x * 0.7 + alt * 2.0) * 0.16 * alt * alt;');
  sembrar(mata(rng), hoja, piedras(mobile ? 260 : 600, nucleos(46, 0.6, 1.9), 0.35, 0.95, -0.02).map((q) => ({ ...q, sx: 1, sy: rng.range(0.8, 1.25), rx: 0, rz: 0 })),
    [0x5f8a34, 0x7a9a3c, 0x4a7040, 0x8a8f3a]);

  /* ---- modelos de la carpeta MUNDOS (copias del proyecto): grupos de rocas de cauce y troncos hundidos ---- */
  // las piezas grandes solo en el fondo llano: en el talud quedarían incrustadas
  const llano = () => { for (let k = 0; k < 60; k++) { const p = sitio(); if (p && [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([a, b]) => Math.abs(suelo(p[0] + a, p[2] + b) - suelo(p[0], p[2])) < 0.3)) return p; } return null; };
  const lista = (n, f) => { const l = []; for (let i = 0; i < n; i++) { const p = llano(); if (p) l.push(f(p)); } return l; };
  const poner = (nombre, list) => {
    const g = propInstances(nombre, list, { shadow: false });
    if (!g) return;
    g.traverse((o) => { if (o.isMesh) o.material = mojar(o.material.clone(), 'lecho-' + nombre); });
    grupo.add(g);
  };
  poner('rock_pile', lista(mobile ? 4 : 7, ([x, y, z]) => ({ x, y: y - 0.15, z, h: rng.range(0.5, 0.85), ry: rng.range(0, 6.28), c: 0xc08c80 })));
  poner('arbol_caido', lista(mobile ? 3 : 6, ([x, y, z]) => ({ x, y: y - 0.12, z, h: rng.range(0.9, 1.3), ry: rng.range(0, 6.28), c: 0xb09476 })));

  grupo.children[0].onBeforeRender = () => { tiempo.value = performance.now() / 1000; };
  return grupo;
}
