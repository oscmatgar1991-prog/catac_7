/* ROCA EMERGENTE (Jaglion) — solo el aspecto. La colisión y la física siguen en world.js (spawnPillar).
   Una columna de piedra estratificada que sube desde debajo del terreno, agujas a su alrededor que brotan escalonadas,
   losas de tierra que se levantan en la base, pedruscos, grietas en el suelo y lascas que caen. Al hundirse, todo se recoge. */
import * as THREE from 'three';
import { terrainH } from './terrain.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { v = clamp01(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

/* ---------- ruido ---------- */
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
  const c = (a, b, d) => hash(i + a, j + b, k + d);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

/* ---------- texturas y materiales (se crean una vez) ---------- */
let CACHE = null;
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }
// dibuja repetido en los bordes para que la textura no tenga costura
function wrap(n, x, y, fn) { for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) fn(x + dx, y + dy); }
function textures() {
  const N = 512, col = canvas(N), hei = canvas(N), g = col.getContext('2d'), h = hei.getContext('2d');
  g.fillStyle = '#948270'; g.fillRect(0, 0, N, N);
  h.fillStyle = '#808080'; h.fillRect(0, 0, N, N);
  const blob = (ctx, x, y, r, style) => wrap(N, x, y, (px, py) => { const gr = ctx.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, style); gr.addColorStop(1, style.replace(/[\d.]+\)$/, '0)')); ctx.fillStyle = gr; ctx.fillRect(px - r, py - r, r * 2, r * 2); });
  const tonos = ['rgba(72,58,46,0.55)', 'rgba(176,152,120,0.5)', 'rgba(120,96,72,0.5)', 'rgba(150,146,138,0.45)', 'rgba(182,134,84,0.35)'];
  for (let i = 0; i < 380; i++) blob(g, Math.random() * N, Math.random() * N, 8 + Math.random() * 60, tonos[i % tonos.length]);
  for (let i = 0; i < 260; i++) blob(h, Math.random() * N, Math.random() * N, 6 + Math.random() * 40, i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)');
  for (let i = 0; i < 9000; i++) { // grano
    const x = Math.random() * N, y = Math.random() * N, s = 1 + Math.random() * 2.2, luz = Math.random() < 0.5;
    g.fillStyle = luz ? 'rgba(220,206,180,0.45)' : 'rgba(40,30,22,0.45)'; g.fillRect(x, y, s, s);
    h.fillStyle = luz ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)'; h.fillRect(x, y, s, s);
  }
  for (let i = 0; i < 26; i++) { // grietas quebradas, con un borde claro al lado
    let x = Math.random() * N, y = Math.random() * N, a = Math.random() * TAU;
    const pts = [[x, y]], seg = 5 + Math.floor(Math.random() * 9), w = 1 + Math.random() * 3;
    for (let k = 0; k < seg; k++) { a += (Math.random() - 0.5) * 1.3; x += Math.cos(a) * (8 + Math.random() * 16); y += Math.sin(a) * (8 + Math.random() * 16); pts.push([x, y]); }
    const trazo = (ctx, style, lw, off) => wrap(N, off, off, (ox, oy) => { ctx.strokeStyle = style; ctx.lineWidth = lw; ctx.lineJoin = 'bevel'; ctx.beginPath(); pts.forEach((p, k) => (k ? ctx.lineTo(p[0] + ox, p[1] + oy) : ctx.moveTo(p[0] + ox, p[1] + oy))); ctx.stroke(); });
    trazo(g, 'rgba(214,194,164,0.3)', w * 0.8, 2.5); trazo(g, 'rgba(34,25,18,0.6)', w * 0.8, 0);
    trazo(h, 'rgba(0,0,0,0.9)', w + 1.5, 0); trazo(h, 'rgba(255,255,255,0.5)', w, 3);
  }
  const t = (c, srgb) => { const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
  return { color: t(col, true), alto: t(hei, false) };
}
/* piedra con la textura proyectada por las tres caras (sin estiramientos) y relieve a partir del mapa de alturas */
function piedra(tex, tint, rough, bump) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: rough, metalness: 0, flatShading: true, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.tRoca = { value: tex.color }; s.uniforms.tAlto = { value: tex.alto };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTP = position; vTN = objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tRoca; uniform sampler2D tAlto; varying vec3 vTP; varying vec3 vTN;
      vec4 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy + vec2(0.37, 0.11)) * w.x + texture2D(t, p.xz + vec2(0.71, 0.53)) * w.y + texture2D(t, p.xy) * w.z; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec3 tw = pow(abs(normalize(vTN)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
      diffuseColor.rgb *= mix(tri(tRoca, vTP * 0.43, tw).rgb, tri(tRoca, vTP.zxy * 0.17 + 0.29, tw.zxy).rgb, 0.45) * 2.3;
      float alto = tri(tAlto, vTP * 0.43, tw).r;
      diffuseColor.rgb *= mix(0.62, 1.12, smoothstep(0.15, 0.75, alto));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 sp = -vViewPosition, sx = dFdx(sp), sy = dFdy(sp);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 grad = sign(det) * (dFdx(alto) * r1 + dFdy(alto) * r2) * ${bump.toFixed(3)};
        normal = normalize(abs(det) * normal - grad);
      }`);
  };
  m.customProgramCacheKey = () => 'roca' + bump;
  return m;
}
function grietasTex() {
  const N = 512, c = canvas(N), g = c.getContext('2d');
  const rama = (x, y, a, len, w) => {
    g.lineCap = 'round';
    for (let k = 0; k < 7 && w > 0.6; k++) {
      const nx = x + Math.cos(a) * len, ny = y + Math.sin(a) * len;
      g.strokeStyle = 'rgba(30,20,12,0.92)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (Math.random() < 0.35) rama(nx, ny, a + (Math.random() < 0.5 ? -0.9 : 0.9), len * 0.7, w * 0.55);
      x = nx; y = ny; a += (Math.random() - 0.5) * 0.8; w *= 0.78;
    }
  };
  const gr = g.createRadialGradient(N / 2, N / 2, 20, N / 2, N / 2, N * 0.34);
  gr.addColorStop(0, 'rgba(52,36,22,0.85)'); gr.addColorStop(0.6, 'rgba(70,50,32,0.4)'); gr.addColorStop(1, 'rgba(70,50,32,0)');
  g.fillStyle = gr; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + Math.random() * 0.4; rama(N / 2 + Math.cos(a) * 50, N / 2 + Math.sin(a) * 50, a, 26 + Math.random() * 10, 8); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function polvoTex() {
  const c = canvas(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function cache() {
  if (CACHE) return CACHE;
  const tex = textures();
  CACHE = {
    roca: piedra(tex, 0xb19274, 0.84, 0.11),
    tierra: piedra(tex, 0x7a5c40, 0.97, 0.06),
    grietas: grietasTex(),
    polvo: polvoTex(),
  };
  return CACHE;
}

/* ---------- geometría ---------- */
// colores por vértice: sombra en la base, vetas horizontales y la cara de arriba más clara
function pinta(geo, fn) {
  const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(c, p.getX(i), p.getY(i), p.getZ(i)); col.set([c.r, c.g, c.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
/* bloque tallado: un cilindro deformado. La cima queda exactamente a la altura `alto` (ahí pisa el héroe) */
function columna({ alto, hondo, r0, r1, seg, filas, semilla, lados }) {
  const H = alto + hondo, geo = new THREE.CylinderGeometry(1, 1, H, seg, filas);
  geo.translate(0, alto - H / 2, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), z = p.getZ(i), y = p.getY(i);
    const rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const ux = x / rad, uz = z / rad, a = Math.atan2(uz, ux), k = clamp01(y / alto);
    const facetas = Math.cos(a * lados + semilla) * 0.07 + noise(ux * 2.2 + semilla, y * 0.45, uz * 2.2) * 0.2;   // prismas verticales
    const estrato = Math.floor((y + noise(ux * 1.5, semilla, uz * 1.5) * 0.25) * 2.6);
    const repisa = (hash(estrato, semilla, 3) - 0.5) * 0.17;                                                      // capas que sobresalen o se hunden
    const rugoso = noise(ux * 6, y * 4 + semilla, uz * 6) * 0.075;
    const cintura = -Math.sin(k * Math.PI) * 0.1;
    const r = rad * (lerp(r0, r1, smooth(k * 1.25)) * (1 + facetas + repisa * (k > 0.93 ? 0.3 : 1) + rugoso + cintura));
    if (y < alto - 0.01) y += noise(ux * 4, y * 3, uz * 4 + semilla) * 0.09;
    else if (rad > 0.99) y -= Math.max(0, noise(ux * 5 + semilla, 1, uz * 5)) * 0.14;                             // borde de la cima mellado (hacia abajo)
    p.setXYZ(i, ux * r, y, uz * r);
  }
  const plano = geo.toNonIndexed(); geo.dispose();
  plano.computeVertexNormals();
  return pinta(plano, (c, x, y, z) => {
    const sombra = lerp(0.45, 1, smooth(y / (alto * 0.65)));
    const veta = 0.86 + hash(Math.floor((y + noise(x, semilla, z) * 0.2) * 2.6), semilla, 9) * 0.3;
    const cima = y > alto - 0.16 ? 1.18 : 1;
    c.setRGB(sombra * veta * cima, sombra * veta * cima * (0.98 + 0.03 * noise(x * 3, y, z * 3)), sombra * veta * cima * 0.95);
  });
}
function pedrusco(semilla, aplasta = 1) {
  const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + noise(v.x * 1.7 + semilla, v.y * 1.7, v.z * 1.7) * 0.45;
    p.setXYZ(i, v.x * k, v.y * k * aplasta, v.z * k);
  }
  geo.computeVertexNormals();
  return pinta(geo, (c, x, y) => { const s = lerp(0.6, 1.1, clamp01(y / aplasta * 0.5 + 0.5)); c.setRGB(s, s * 0.98, s * 0.95); });
}

/* ---------- la formación ---------- */
export function crearRoca(scene, x, z, base, alto) {
  const M = cache(), g = new THREE.Group(), semilla = Math.random() * 40;
  g.position.set(x, base, z);
  scene.add(g);
  const geos = [], sombra = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
  const malla = (geo, mat) => { geos.push(geo); const m = sombra(new THREE.Mesh(geo, mat)); g.add(m); return m; };
  const suelo = (dx, dz) => terrainH(x + dx, z + dz) - base;

  // 1) columna principal y dos contrafuertes pegados a ella
  const tronco = malla(columna({ alto, hondo: 0.5, r0: 1.55, r1: 1.19, seg: 34, filas: Math.round(alto * 9), semilla, lados: 7 }), M.roca);
  const agujas = [];
  const aguja = (a, dist, h, r, incl, retraso) => {
    const m = malla(columna({ alto: h, hondo: 0.5, r0: r, r1: r * 0.34, seg: 14, filas: Math.max(5, Math.round(h * 7)), semilla: semilla + agujas.length * 3.7 + 1, lados: 5 }), M.roca);
    const dx = Math.cos(a) * dist, dz = Math.sin(a) * dist;
    m.rotation.set(Math.sin(a) * incl, Math.random() * TAU, -Math.cos(a) * incl, 'XZY');
    agujas.push({ m, dx, dz, y: suelo(dx, dz), h, retraso });
  };
  for (let i = 0; i < 10; i++) {
    const a = semilla + (i / 10) * TAU + (Math.random() - 0.5) * 0.45, grande = i % 3 === 0;
    aguja(a, grande ? 1.28 : 1.55 + Math.random() * 0.3, alto * (grande ? 0.5 + Math.random() * 0.26 : 0.18 + Math.random() * 0.2), grande ? 0.66 : 0.42, grande ? 0.09 : 0.2 + Math.random() * 0.2, Math.random() * 0.34);
  }

  // 2) losas de tierra levantadas y pedruscos en la base (tapan la unión con el suelo)
  const nube = (n, geo, mat) => { geos.push(geo); const m = sombra(new THREE.InstancedMesh(geo, mat, n)); m.frustumCulled = false; g.add(m); return m; };
  const esparce = (n, r0, r1, s0, s1) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + Math.random() * 0.5, d = lerp(r0, r1, Math.random()), dx = Math.cos(a) * d, dz = Math.sin(a) * d;
    return { a, dx, dz, y: suelo(dx, dz), s: lerp(s0, s1, Math.random() * Math.random()), giro: Math.random() * TAU, retraso: Math.random() * 0.4, incl: 0.3 + Math.random() * 0.5 };
  });
  const losas = esparce(13, 1.55, 1.95, 0.34, 0.66), rocas = esparce(30, 1.6, 2.7, 0.09, 0.34);
  const mLosas = nube(losas.length, pedrusco(semilla + 7, 0.28), M.tierra), mRocas = nube(rocas.length, pedrusco(semilla + 2, 0.8), M.roca);

  // 3) grietas en el suelo, ajustadas al terreno y reveladas desde el centro
  const plano = new THREE.PlaneGeometry(8, 8, 24, 24); plano.rotateX(-Math.PI / 2); geos.push(plano);
  const pp = plano.attributes.position;
  for (let i = 0; i < pp.count; i++) pp.setY(i, suelo(pp.getX(i), pp.getZ(i)) + 0.05);
  const radio = { value: 0 };
  const matG = new THREE.MeshBasicMaterial({ map: M.grietas, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, opacity: 0 });
  matG.onBeforeCompile = (s) => {
    s.uniforms.uRadio = radio;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRadio;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(uRadio - 0.08, uRadio, distance(vMapUv, vec2(0.5)));');
  };
  matG.customProgramCacheKey = () => 'roca-grietas';
  const grietas = new THREE.Mesh(plano, matG); grietas.renderOrder = 3; g.add(grietas);

  // 4) lascas que caen y polvo suave
  const N = 36, mLascas = nube(N, pedrusco(semilla + 11, 0.7), M.roca);
  const lascas = Array.from({ length: N }, () => ({ t: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0 }));
  const polvos = Array.from({ length: 16 }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.polvo, color: 0xb6a48c, transparent: true, depthWrite: false, opacity: 0 }));
    sp.visible = false; g.add(sp);
    return { sp, t: 1, dur: 1, v: new THREE.Vector3() };
  });
  let li = 0, pi = 0;
  const lasca = (y) => {
    const l = lascas[li++ % N], a = Math.random() * TAU, d = 1.3 + Math.random() * 0.3;
    l.p.set(Math.cos(a) * d, y, Math.sin(a) * d); l.v.set(Math.cos(a) * (0.3 + Math.random()), 0.4 + Math.random() * 1.2, Math.sin(a) * (0.3 + Math.random()));
    l.s = 0.035 + Math.random() * 0.07; l.t = 1.1 + Math.random() * 0.6;
  };
  const polvo = () => {
    const q = polvos[pi++ % polvos.length], a = Math.random() * TAU, d = 1.6 + Math.random() * 0.7;
    q.sp.position.set(Math.cos(a) * d, suelo(Math.cos(a) * d, Math.sin(a) * d) + 0.2, Math.sin(a) * d);
    q.v.set(Math.cos(a) * 0.7, 0.35 + Math.random() * 0.4, Math.sin(a) * 0.7); q.t = 0; q.dur = 0.9 + Math.random() * 0.8; q.sp.visible = true;
  };

  const o = new THREE.Object3D();
  const coloca = (mesh, lista, fn) => { lista.forEach((e, i) => { fn(o, e); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; };
  let edad = 0, cuentaL = 0, cuentaP = 0, anterior = 0;

  function update(altura, hundiendo, dt) {
    edad += dt;
    const k = clamp01(altura / alto), moviendo = Math.abs(altura - anterior) > 1e-4;
    anterior = altura;
    // la columna sube desde debajo del terreno (su cima coincide siempre con la superficie que pisa el héroe)
    tronco.position.y = altura - alto;
    for (const s of agujas) {
      const q = smooth((k - s.retraso) / (1 - s.retraso));
      s.m.visible = q > 0.001;
      s.m.position.set(s.dx, s.y - s.h * (1 - q) - 0.12, s.dz);
    }
    coloca(mLosas, losas, (d, e) => {
      const q = smooth(k * 2.4 - e.retraso);
      d.position.set(e.dx, e.y - 0.25 * (1 - q) + 0.02, e.dz);
      d.rotation.set(0, -e.a, e.incl * q, 'YZX');       // se levantan por el lado de la roca hacia fuera
      d.scale.setScalar(e.s * Math.min(1, q * 1.5) + 1e-4);
    });
    coloca(mRocas, rocas, (d, e) => {
      const q = smooth((k - e.retraso) * 2.2);
      d.position.set(e.dx, e.y - e.s * (1.2 - 1.55 * q), e.dz);
      d.rotation.set(e.giro * 0.3 + (1 - q) * 1.4, e.giro, e.giro * 0.2);
      d.scale.setScalar(e.s * Math.min(1, q * 2) + 1e-4);
    });
    // grietas: se abren antes que la roca y se desvanecen al final
    if (!hundiendo) { radio.value = Math.min(0.58, edad * 1.3); matG.opacity = Math.min(0.62, edad * 4); }
    else matG.opacity = 0.62 * smooth(k * 1.6);
    if (moviendo) {
      cuentaL += dt * (hundiendo ? 12 : 30); cuentaP += dt * (hundiendo ? 11 : 12);
      while (cuentaL >= 1) { cuentaL--; lasca(Math.max(0.1, altura * (0.25 + Math.random() * 0.7))); }
      while (cuentaP >= 1) { cuentaP--; polvo(); }
    }
    coloca(mLascas, lascas, (d, l) => {
      if (l.t > 0) {
        l.t -= dt; l.v.y -= 9.8 * dt; l.p.addScaledVector(l.v, dt);
        const y = suelo(l.p.x, l.p.z) + l.s * 0.4;
        if (l.p.y < y) { l.p.y = y; l.v.multiplyScalar(0.35); l.v.y = Math.abs(l.v.y) * 0.3; }
      }
      d.position.copy(l.p); d.rotation.set(l.t * 7, l.t * 5, 0); d.scale.setScalar(l.s * clamp01(l.t * 3) + 1e-5);
    });
    for (const q of polvos) {
      if (!q.sp.visible) continue;
      q.t += dt;
      const u = q.t / q.dur;
      if (u >= 1) { q.sp.visible = false; continue; }
      q.sp.position.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - dt * 1.4);
      q.sp.scale.setScalar(0.5 + u * 1.5);
      q.sp.material.opacity = 0.42 * Math.sin(Math.PI * Math.min(1, u * 1.15));
    }
  }
  function dispose() {
    scene.remove(g);
    for (const x2 of geos) x2.dispose();
    matG.dispose();
    for (const q of polvos) q.sp.material.dispose();
    for (const m of [mLosas, mRocas, mLascas]) m.dispose();
  }
  update(0.1, false, 0);
  return { g, update, dispose };
}
