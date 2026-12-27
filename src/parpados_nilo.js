import * as THREE from 'three';

/* ======================================================================
   PÁRPADOS DE NILO
   Párpado superior e inferior que copian la curva real del ojo (medida sobre la malla de la cabeza), con el color del
   pelaje de encima y de debajo del ojo (leído de su propia textura), pliegue en sombra y línea de pestaña afinada en
   las puntas. Con el ojo abierto no se ven: el modelo, sus ojos y su expresión quedan tal cual.
   ====================================================================== */
const NU = 26, NV = 10;

function mallaDeCabeza(hueso) {
  let n = hueso, malla = null;
  while (n && !malla) { n = n.parent; n?.traverse((o) => { if (!malla && o.isSkinnedMesh && o.skeleton.bones.includes(hueso)) malla = o; }); }
  return malla;
}

function lectorDeTextura(mapa) {
  try {
    const img = mapa.image, W = 512, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data;
    return (u, v) => { const x = Math.min(W - 1, Math.max(0, Math.floor((u - Math.floor(u)) * W))), y = Math.min(H - 1, Math.max(0, Math.floor((v - Math.floor(v)) * H))), i = (y * W + x) * 4; return [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; };
  } catch (e) { return null; } // (móvil: la imagen ya se soltó tras subirla a la gráfica)
}

// mechones cortos, como los del resto de su cara (se multiplican por el color del pelaje)
function texturaPelo(pecas) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = 'rgb(232,232,232)'; g.fillRect(0, 0, 256, 128);
  let z = 7; const azar = () => ((z = (z * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1100; i++) {
    const x = azar() * 256, y = azar() * 128, largo = 6 + azar() * 10, v = azar() < 0.5 ? 150 + azar() * 50 : 245 + azar() * 10, caida = (x / 256 - 0.5) * 9;
    g.strokeStyle = `rgba(${v},${v * 0.97},${v * 0.94},0.75)`; g.lineWidth = 0.8 + azar() * 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + caida, y + largo); g.stroke();
  }
  if (pecas) for (let i = 0; i < 26; i++) { // motas como las de su frente
    g.fillStyle = 'rgba(70,45,35,0.55)'; g.beginPath(); g.ellipse(azar() * 256, azar() * 128, 3 + azar() * 4, 4 + azar() * 6, azar() - 0.5, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// escamas pequeñas (Kairo): filas de placas redondeadas con su borde en sombra
function texturaEscamas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = 'rgb(120,120,120)'; g.fillRect(0, 0, 256, 128);
  let z = 11; const azar = () => ((z = (z * 16807) % 2147483647) / 2147483647);
  for (let f = 0, y = 0; y < 144; y += 17, f++) for (let x = (f % 2) * 11; x < 280; x += 22) {
    const v = 190 + azar() * 60, d = g.createRadialGradient(x - 3, y - 3, 1, x, y, 13);
    d.addColorStop(0, `rgb(${v},${v},${v})`); d.addColorStop(1, `rgb(${v * 0.6},${v * 0.6},${v * 0.6})`);
    g.fillStyle = d; g.beginPath(); g.ellipse(x, y, 11.5, 9.2, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function parpadosNilo(hueso, D) {
  const malla = mallaDeCabeza(hueso);
  let cerca = [], leer = null;
  if (malla) {
    const P = malla.geometry.attributes.position, UVs = malla.geometry.attributes.uv;
    const M = new THREE.Matrix4().multiplyMatrices(malla.skeleton.boneInverses[malla.skeleton.bones.indexOf(hueso)], malla.bindMatrix);
    const v = new THREE.Vector3(), centros = D.eyes.map((e) => new THREE.Vector3().fromArray(e.p));
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(M);
      if (centros.some((c) => c.distanceTo(v) < 0.1)) cerca.push({ p: v.clone(), u: UVs ? UVs.getX(i) : 0, v: UVs ? UVs.getY(i) : 0 });
    }
    const mapa = [].concat(malla.material)[0]?.map; if (mapa && !D.escamas) leer = lectorDeTextura(mapa);
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: D.escamas ? 0.42 : 0.93, metalness: 0, side: THREE.DoubleSide });
  const matPelo = mat.clone(); matPelo.map = D.escamas ? texturaEscamas() : texturaPelo(D.pecas);
  const geos = [];
  const base = new THREE.Color(D.color), oscuro = new THREE.Color(D.lash);

  const ojos = D.eyes.map((e) => {
    const rx = (e.rx || D.rx) * 1.14, ry = (e.ry || D.ry) * 1.16; // cada ojo puede tener su propia medida
    const n = new THREE.Vector3().fromArray(e.n).normalize();
    const x = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n).normalize(), y = new THREE.Vector3().crossVectors(n, x).normalize();
    if (e.giro) { x.applyAxisAngle(n, e.giro); y.applyAxisAngle(n, e.giro); } // ojo almendrado e inclinado (Dona)
    const c = new THREE.Vector3().fromArray(e.p);
    const local = cerca.map((q) => { const d = q.p.clone().sub(c); return { a: d.dot(x), b: d.dot(y), d: d.dot(n), u: q.u, v: q.v }; });

    // relieve del ojo: lo más saliente de la malla junto a cada punto de una rejilla, suavizado; con respaldo abombado
    const G = 17, rej = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const a = (i / (G - 1) * 2 - 1) * rx, b = (j / (G - 1) * 2 - 1) * ry; let m = -1e9;
      for (const q of local) if (Math.abs(q.a - a) < 0.006 && Math.abs(q.b - b) < 0.006 && Math.abs(q.d) < 0.03) m = Math.max(m, q.d);
      rej[j * G + i] = m > -1e8 ? m : 0.006 * Math.max(0, 1 - (a / rx) ** 2 - (b / ry) ** 2);
    }
    for (let it = 0; it < 3; it++) {
      const s = rej.slice();
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
        let t = 0, k = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const I = i + di, J = j + dj; if (I >= 0 && J >= 0 && I < G && J < G) { t += s[J * G + I]; k++; } }
        rej[j * G + i] = Math.max(t / k, s[j * G + i]); // nunca por debajo del ojo: no asoma a través del párpado
      }
    }
    // las pestañas pintadas sobresalen en la malla: sin tope, el párpado quedaría abultado
    const tope = e.saliente || D.saliente; // (cada ojo puede tener su tope)
    if (tope) for (let k = 0; k < rej.length; k++) rej[k] = Math.min(rej[k], tope);
    // ojo muy de lado y con poca malla (Voya, el derecho): curvatura lisa en vez de copiar sus picos
    if (e.liso) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) rej[j * G + i] = e.liso * Math.max(0, 1 - 0.6 * (i / (G - 1) * 2 - 1) ** 2 - 0.6 * (j / (G - 1) * 2 - 1) ** 2);
    const relieve = (a, b) => {
      const fi = Math.min(G - 1.001, Math.max(0, (a / rx + 1) / 2 * (G - 1))), fj = Math.min(G - 1.001, Math.max(0, (b / ry + 1) / 2 * (G - 1)));
      const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
      return (rej[j * G + i] * (1 - u) + rej[j * G + i + 1] * u) * (1 - v) + (rej[(j + 1) * G + i] * (1 - u) + rej[(j + 1) * G + i + 1] * u) * v;
    };

    // color del pelaje: franja justo encima (párpado superior) y justo debajo del ojo (inferior)
    const franja = (signo) => Array.from({ length: NU + 1 }, (_, i) => {
      const a = (i / NU * 2 - 1) * rx, t = [0, 0, 0]; let k = 0;
      if (leer) for (const q of local) { const h = q.b * signo; if (Math.abs(q.a - a) < 0.012 && h > ry * 1.02 && h < ry * 1.6) { const col = leer(q.u, q.v); if (col[0] > 0.3 && col[0] >= col[2]) { t[0] += col[0]; t[1] += col[1]; t[2] += col[2]; k++; } } }
      return k > 2 ? new THREE.Color().setRGB(t[0] / k, t[1] / k, t[2] / k, THREE.SRGBColorSpace) : base.clone();
    });
    const suavizar = (l) => l.map((col, i) => { const o = new THREE.Color(0, 0, 0); let k = 0; for (let d = -3; d <= 3; d++) if (l[i + d]) { o.add(l[i + d]); k++; } return o.multiplyScalar(1 / k * (D.claro || 1.34)).lerp(base, D.mezcla || 0.1); });
    const arriba = suavizar(franja(1)), abajo = suavizar(franja(-1));

    const g = new THREE.Group(); g.visible = false; hueso.add(g);
    const lamina = (filas, material = matPelo) => {
      const geo = new THREE.BufferGeometry(), pos = new Float32Array((NU + 1) * (filas + 1) * 3), col = new Float32Array(pos.length), idx = [];
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      for (let j = 0; j < filas; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c2 = a + NU + 1, d = c2 + 1; idx.push(a, c2, b, b, c2, d); }
      const uv = new Float32Array((NU + 1) * (filas + 1) * 2);
      for (let j = 0; j <= filas; j++) for (let i = 0; i <= NU; i++) uv.set([i / NU, 1 - j / NV], (j * (NU + 1) + i) * 2);
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geos.push(geo);
      const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.renderOrder = 3; g.add(m);
      return geo;
    };
    const sup = lamina(NV), inf = lamina(NV), pestana = lamina(2, mat);
    const V = new THREE.Vector3(), tono = new THREE.Color();
    const poner = (geo, k, a, b, sube, col) => {
      V.copy(c).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(n, relieve(a, b) + sube);
      geo.attributes.position.setXYZ(k, V.x, V.y, V.z); geo.attributes.color.setXYZ(k, col.r, col.g, col.b);
    };
    const set = (k) => {
      g.visible = k > 0.02; if (!g.visible) return;
      for (let i = 0; i <= NU; i++) {
        const s = i / NU * 2 - 1, a = s * rx, ovalo = Math.sqrt(Math.max(0, 1 - s * s));
        const alto = ry * ovalo, linea = -0.42 * ry * (1 - s * s); // línea de cierre: un arco suave, como ojo relajado
        const bordeS = alto + (linea - alto) * k, bordeI = -alto + (linea + alto) * k;
        for (let j = 0; j <= NV; j++) {
          const f = j / NV, abombado = 0.0016 * Math.sin(f * Math.PI) + 0.0012 * f;
          // superior: del contorno del ojo al borde móvil; se sombrea hacia el pliegue y el borde
          tono.copy(arriba[i]).lerp(oscuro, 0.3 * Math.pow(f, 4) + 0.1 * Math.max(0, 1 - Math.abs(f - 0.3) * 6));
          poner(sup, j * (NU + 1) + i, a, alto + (bordeS - alto) * f, 0.0012 + abombado, tono);
          tono.copy(abajo[i]).lerp(arriba[i], 0.45).lerp(oscuro, 0.18 * Math.pow(f, 4));
          poner(inf, j * (NU + 1) + i, a, -alto + (bordeI + alto) * f, 0.0009 + abombado * 0.7, tono);
        }
        const grosor = (e.ry || D.ry) * (0.05 + 0.09 * ovalo) * (D.pestana || 1) * Math.min(1, k * 1.6); // pestaña afinada en las puntas
        for (let j = 0; j <= 2; j++) poner(pestana, j * (NU + 1) + i, a * 0.97, bordeS + grosor * (j - 1), 0.0036 + (j === 1 ? 0.0008 : 0), oscuro);
      }
      for (const geo of [sup, inf, pestana]) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; geo.computeVertexNormals(); }
    };
    return { g, set };
  });

  return {
    set: (k, solo) => ojos.forEach((o, i) => o.set(solo === undefined || solo === i ? k : 0)),
    dispose() { for (const o of ojos) hueso.remove(o.g); for (const g of geos) g.dispose(); mat.dispose(); matPelo.map.dispose(); matPelo.dispose(); },
  };
}
