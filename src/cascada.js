// CASCADA y ENTRADA SECRETA: pared de roca natural con una cavidad arqueada escondida tras una cortina de agua opaca.
// Desde fuera no se ve nada del santuario; se cruza el agua andando. El huevo y la cueva no se mueven.
import * as THREE from 'three';
import { brillo } from './interiores.js';
import { terrainH } from './terrain.js';

const ZC = 24, BOCA = 4.3, ALTO_BOCA = 4.2, FX = -86.9, DENTRO = -88.4;
const ruido = (a, b) => Math.sin(a * 1.3 + b * 0.6) * 0.5 + Math.sin(a * 0.7 - b * 1.9) * 0.3 + Math.sin(a * 3.3 + b * 2.9) * 0.2;
const medio = (y) => (y - 0.4 >= ALTO_BOCA ? 0 : 2.7 * Math.sqrt(1 - Math.pow(Math.max(0, y - 0.4) / ALTO_BOCA, 2)) + 0.25 * ruido(y * 3, 2));

export function cascada(K, scene, { floor, waterY }) {
  const G = new THREE.Group(); G.name = 'cascada'; scene.add(G);
  const roca = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  const malla = (P, C) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, roca); m.receiveShadow = true; G.add(m); return m;
  };
  const col = new THREE.Color();
  const tinte = (y, z, x, interior) => {
    const k = ruido(z * 1.7, y * 2.3), veta = Math.sin(y * 3.1 + ruido(z, y) * 2);
    if (interior) col.setHSL(0.6, 0.12, 0.11 + 0.05 * k + 0.02 * veta);
    else if (y < 2 && ruido(z * 2.1, x) > 0.15) col.setHSL(0.25, 0.35, 0.22 + 0.05 * k);        // musgo húmedo abajo
    else if (ruido(z * 0.9 + 4, y * 1.4) > 0.42) col.setHSL(0.26, 0.38, 0.27 + 0.05 * k);     // manchas de vegetación
    else col.setHSL(0.075, 0.28, 0.27 + 0.07 * k + 0.05 * veta);
    return [col.r, col.g, col.b];
  };
  // cara de dentro de la pared, con la boca arqueada recortada
  const rejilla = (z0, z1, y1, fx, interior) => {
    const nz = Math.round((z1 - z0) / 0.34), ny = Math.round((y1 + 0.6) / 0.34), P = [], C = [];
    const v = (i, j) => {
      const z = z0 + ((z1 - z0) * i) / nz + 0.1 * ruido(i * 7.1, j * 3.3), y = -0.6 + ((y1 + 0.6) * j) / ny + 0.1 * ruido(j * 5.7, i * 2.9);
      return [fx(z, y), y, z];
    };
    for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) {
      const zc = z0 + ((z1 - z0) * (i + 0.5)) / nz, yc = -0.6 + ((y1 + 0.6) * (j + 0.5)) / ny;
      if (Math.abs(zc - ZC) < medio(yc)) continue;
      const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1);
      for (const t of [[a, c, b], [b, c, d]]) { const color = tinte(t[0][1], t[0][2], t[0][0], interior); for (const p of t) { P.push(...p); C.push(...color); } }
    }
    malla(P, C);
  };
  // ROCA DE FUERA: caras planas (low-poly) con EL MATERIAL DEL TERRENO, el de las montañas del mapa (campfire_rt.js
  // se lo pone al arrancar). Estratos, grietas, contrafuertes y peñascos; cada vértice toma la textura del acantilado.
  const suave = THREE.MathUtils.smoothstep;
  const TONO = [1.16, 1.1, 1.08]; // ajustado midiendo en pantalla la ladera de al lado
  const azar = (n) => { const v = Math.sin(n * 91.7 + 13.3) * 43758.5453; return v - Math.floor(v); };
  const uvAcantilado = (y, z) => {
    const zs = z < ZC ? 15 : 33;
    let x = -84; while (x > -104 && terrainH(x, zs) < y) x -= 0.25;
    return [(x + 128 + 0.6 * ruido(z * 0.9, y * 0.7)) / 256, (128 - (zs + (z - ZC) * 0.12)) / 256];
  };
  const P = [], C = [], Uv = [];
  const vert = (p, tono) => {
    const k = suave(p[1], 5, 15) * 0.7;
    const mojado = 1 - 0.22 * (1 - suave(p[1], 0.2, 2.2)) * (1 - suave(Math.abs(p[2] - ZC), 5, 8));
    P.push(...p); Uv.push(...uvAcantilado(p[1], p[2]));
    C.push(TONO[0] * (1 - 0.34 * k) * tono * mojado, TONO[1] * (1 - 0.34 * k) * tono * mojado, TONO[2] * (1 - 0.34 * k) * tono * mojado);
  };
  const tri = (a, b, c, tono) => { vert(a, tono); vert(b, tono); vert(c, tono); };
  // contrafuertes [z, ancho, saliente, altura]: pilares que terminan en repisas a distinta altura
  const PILARES = [[14.4, 1.5, 1.7, 9.5], [17.7, 1.25, 2.1, 5.6], [18.9, 0.8, 1.2, 13.4], [29.3, 0.85, 1.25, 14.6], [30.9, 1.45, 2.3, 7.2], [33.6, 1.1, 1.3, 11.8], [16.2, 0.7, 0.8, 15.2]];
  const GRIETAS = [16.4, 28.4, 32.2];
  const estrato = (z, y) => y * 0.42 + 0.3 * ruido(z * 0.3, 3) + 0.045 * (z - ZC); // bancos algo inclinados
  const grieta = (z, y) => GRIETAS.reduce((m, g) => Math.max(m, Math.exp(-(((z - g + 0.4 * Math.sin(y * 1.2 + g)) / 0.3) ** 2))), 0);
  const frente = (z, y) => {
    const d = Math.abs(z - ZC), e = estrato(z, y), n = Math.floor(e);
    let r = 0.9 * azar(n) + 0.4 * (1 - (e - n));                   // cada estrato sobresale distinto
    r += 0.18 * ruido(z * 1.1, y * 0.7) + 0.05 * ruido(z * 3.1, y * 3.2);
    for (const [z0, w, s, h] of PILARES) r += s * Math.exp(-(((z - z0 + 0.45 * Math.sin(y * 0.6 + z0)) / w) ** 2)) * (1 - suave(y + 0.6 * ruido(z * 2, z0), h - 0.7, h + 0.5));
    r -= 0.8 * grieta(z, y);
    if (d < 5) r = Math.min(r, 0.3 + suave(d, 4, 5) * 2);          // nada asoma por delante del agua
    const borde = suave(d + 1.6 * ruido(y * 0.75, z < ZC ? 2 : 9), 8.4, 11.3) * 2.8 + suave(y + ruido(z * 0.8, 2), 14.6, 17) * 0.7;
    return FX + 0.1 + r - borde;
  };
  const ladera = () => {
    const z0 = 12.5, z1 = 35.5, y0 = -0.8, y1 = 15.6, nz = 29, ny = 23;
    const v = (i, j) => {
      const borde = i === 0 || i === nz;
      const z = z0 + ((z1 - z0) * i) / nz + (borde ? 0 : 0.22 * ruido(i * 7.1, j * 3.3));
      let y = y0 + ((y1 - y0) * j) / ny + (j ? 0.1 * ruido(j * 5.7, i * 2.9) : 0);
      if (j === ny) y += 1.1 * ruido(z * 1.6, 5);                  // cresta quebrada
      return [frente(z, y), y, z];
    };
    for (let i = 0; i < nz; i++) {
      for (let j = 0; j < ny; j++) {
        const zc = z0 + ((z1 - z0) * (i + 0.5)) / nz, yc = y0 + ((y1 - y0) * (j + 0.5)) / ny;
        if (Math.abs(zc - ZC) < medio(yc)) continue;
        const tono = (0.82 + 0.32 * azar(Math.floor(estrato(zc, yc)) + 7)) * (1 - 0.22 * grieta(zc, yc));
        const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1);
        if ((i + j) % 2) { tri(a, c, b, tono); tri(b, c, d, tono * 0.97); } else { tri(a, c, d, tono); tri(a, d, b, tono * 0.97); }
      }
      // tapa de arriba, hacia el acantilado
      const a = v(i, ny), b = v(i + 1, ny), c = [-88.7, a[1] + 0.2, a[2]], d = [-88.7, b[1] + 0.2, b[2]];
      tri(a, c, b, 1); tri(b, c, d, 1);
    }
  };
  // PEÑASCOS irregulares: [x, y, z, radio x, radio y, radio z]
  const penasco = ([x, y, z, rx, ry, rz], semilla) => {
    const g = new THREE.IcosahedronGeometry(1, rx > 0.8 ? 1 : 0), q = g.attributes.position;
    for (let i = 0; i < q.count; i += 3) {
      const t = [0, 1, 2].map((k) => {
        const vx = q.getX(i + k), vy = q.getY(i + k), vz = q.getZ(i + k);
        const f = 1 + 0.28 * ruido(vx * 3.1 + semilla, vy * 2.7 + vz * 1.9);
        return [x + vx * rx * f, y + vy * ry * f, z + vz * rz * f];
      });
      tri(t[0], t[1], t[2], 0.9 + 0.16 * azar(semilla + Math.floor(i / 12)));
    }
    g.dispose();
  };
  ladera();
  const BOCA_ALTA = [ // de donde nace el agua: rocas desiguales con una hendidura en medio
    [-87.1, 15.7, 20.9, 1.2, 1.15, 1.5], [-87.45, 15.3, 24.3, 1.0, 0.5, 1.5], [-87.15, 15.95, 27.3, 1.15, 1.35, 1.5],
    [-86.9, 14.5, 18.7, 1.0, 1.5, 1.2], [-86.95, 14.0, 29.4, 0.9, 1.7, 1.1], [-87.3, 16.3, 22.6, 0.8, 0.7, 0.9],
    [-87.2, 16.7, 17.4, 1.3, 1.7, 1.8], [-87.5, 16.0, 15.2, 1.1, 1.1, 1.5]]; // más alto y macizo a un lado: no son gemelos
  const PIE = [[-85.9, 0.1, 17.9, 1.2, 1.5, 1.3], [-84.8, -0.4, 16.6, 0.9, 0.9, 1.0], [-86.1, 0.2, 30.1, 1.1, 1.8, 1.2], [-84.9, -0.4, 31.5, 1.0, 1.0, 1.1], [-86.0, 0, 14.6, 1.4, 1.9, 1.6], [-86.1, 0.2, 33.7, 1.4, 2.3, 1.5]];
  const REPISAS = [[-86.0, 5.4, 17.5, 0.85, 0.55, 1.2], [-86.2, 7.2, 31.0, 0.9, 0.65, 1.1], [-86.5, 11.3, 18.4, 0.65, 0.5, 0.95], [-86.7, 10.4, 29.6, 0.6, 0.9, 0.7],
    [-86.95, 3.2, 12.9, 0.9, 1.5, 1.3], [-87.0, 8.8, 35.1, 0.9, 1.7, 1.2], [-87.1, 11.6, 13.1, 0.9, 1.2, 1.2], [-86.6, 2.4, 34.9, 1.2, 1.6, 1.4]]; // rompen los cantos rectos
  [...BOCA_ALTA, ...PIE, ...REPISAS].forEach((b, i) => penasco(b, i * 3 + 1));
  for (const [x, y, z, rx, ry, rz] of PIE) K.solid(x - rx * 0.65, x + rx * 0.65, -2, y + ry * 0.7, z - rz * 0.65, z + rz * 0.65, 'static');
  // piedras de la orilla del estanque, medio hundidas
  [[-83.4, 19.3, 0.75], [-80.6, 19.9, 0.5], [-78.3, 20.6, 0.85], [-76.2, 22.9, 0.45], [-75.6, 27.8, 0.6], [-85.2, 29.0, 0.55], [-82.3, 19.2, 0.35], [-77.2, 21.4, 0.35], [-84.3, 19.0, 0.4]]
    .forEach(([x, z, r], i) => penasco([x, terrainH(x, z) + r * 0.15, z, r, r * 0.65, r * 1.1], 40 + i));
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.computeVertexNormals();
    // la luz como en las laderas del mapa (menos verticales): normales inclinadas hacia arriba, sin tocar la forma
    const N = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < N.count; i++) { v.fromBufferAttribute(N, i); v.y += 0.36; v.normalize(); N.setXYZ(i, v.x, v.y, v.z); }
    const m = new THREE.Mesh(g, roca); m.receiveShadow = true; // no proyecta sombra, igual que el terreno
    m.userData.terreno = true; G.add(m);
  }
  rejilla(18, 30, 6.2, (z, y) => DENTRO - 0.2 * Math.abs(ruido(z * 2, y * 2)), true);
  // bóveda de la boca: une las dos caras, con bordes irregulares
  {
    const P = [], C = [], N = 22, M = 4;
    const v = (i, j) => {
      const a = (i / N) * Math.PI, k = j / M, x = FX + 0.1 + (DENTRO - FX - 0.1) * k, r = 1 + 0.1 * ruido(i * 2.3, j * 4);
      return [x, 0.4 + ALTO_BOCA * Math.sin(a) * r, ZC + 2.7 * Math.cos(a) * r];
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1);
      for (const t of [[a, b, c], [b, d, c]]) { const color = tinte(t[0][1], t[0][2], t[0][0], j > 0); for (const p of t) { P.push(...p); C.push(...color); } }
    }
    malla(P, C);
  }
  // colisiones: pared a los lados de la boca y dintel
  for (const s of [-1, 1]) {
    K.solid(DENTRO - 0.2, FX + 0.1, -1, 6.2, Math.min(ZC + s * 2.6, ZC + s * 5), Math.max(ZC + s * 2.6, ZC + s * 5), 'static');
    K.solid(FX, FX + 1.2, -1, 6.2, Math.min(ZC + s * 4.4, ZC + s * 7), Math.max(ZC + s * 4.4, ZC + s * 7), 'static');
  }
  K.solid(DENTRO, FX, floor + ALTO_BOCA, 6.2, ZC - 2.6, ZC + 2.6, 'static');

  // CORTINA DE AGUA: opaca frente a la boca (no deja ver nada), bordes irregulares, casi transparente desde dentro.
  // Los colores son LOS DEL RÍO: campfire_rt.js enlaza aquí los mismos uniforms de la superficie del agua.
  const U = { uT: { value: 0 }, uShallow: { value: new THREE.Color(0x46b4d0) }, uDeep: { value: new THREE.Color(0x15607a) }, uMud: { value: new THREE.Color(0x6aa090) } };
  G.userData.agua = U;
  const RUIDO = `float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }`;
  const agua = (x, ancho, vel, corte) => {
    const g = new THREE.PlaneGeometry(ancho, 15.4 - (waterY - 0.3), 40, 60), p = g.attributes.position, alto = g.parameters.height;
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) / alto + 0.5;
      p.setZ(i, 0.14 * Math.sin(p.getX(i) * 3.2) + 0.1 * Math.sin(p.getX(i) * 7.7 + p.getY(i) * 0.4)
        + 0.55 * (1 - v) * (1 - v) - 0.75 * THREE.MathUtils.smoothstep(v, 0.9, 1)); // sale de la hendidura y se abre al caer
    }
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...U, uVel: { value: vel }, uCorte: { value: corte } },
      transparent: true, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; uniform float uVel; uniform float uCorte; uniform vec3 uShallow, uDeep, uMud; varying vec2 vUv;
        ${RUIDO}
        void main(){
          float t = uT * uVel;
          float hilos = n(vec2(vUv.x * 30.0, vUv.y * 3.0 + t)) * 0.55 + n(vec2(vUv.x * 74.0 + 3.0, vUv.y * 9.0 + t * 1.7)) * 0.45;
          float velo = n(vec2(vUv.x * 8.0, vUv.y * 2.2 + t * 0.8));
          float chorro = n(vec2(vUv.x * 13.0 + 5.0, vUv.y * 0.7 + t * 0.35));      // columnas de agua: dan volumen
          vec3 col = mix(uDeep, uShallow, 0.4 + 0.6 * smoothstep(0.2, 0.75, velo * 0.6 + chorro * 0.55));
          col = mix(col, uMud, 0.15);
          col = mix(col, vec3(0.95, 0.99, 1.0), smoothstep(0.55, 0.86, hilos + (chorro - 0.5) * 0.3));
          float espuma = smoothstep(0.2, 0.02, vUv.y + 0.09 * (n(vec2(vUv.x * 20.0, uT * 3.0)) - 0.5));
          col = mix(col, vec3(1.0), max(espuma, smoothstep(0.965, 1.0, vUv.y) * 0.8));
          // silueta: estrecha arriba (la hendidura), se abre al caer y con los bordes rotos
          float medio = mix(0.47, 0.34, smoothstep(0.55, 1.0, vUv.y)) + 0.09 * (n(vec2(vUv.y * 9.0 + t * 0.5, step(0.5, vUv.x) * 7.0)) - 0.5)
            + 0.035 * (n(vec2(vUv.y * 30.0 + t * 2.0, vUv.x * 3.0)) - 0.5);
          float lado = medio - abs(vUv.x - 0.5);
          if (lado < 0.0) discard;
          float centro = smoothstep(0.05, 0.11, lado);
          float a = gl_FrontFacing ? mix(smoothstep(0.0, 0.07, lado) * (0.45 + 0.55 * hilos), 1.0, centro) : 0.16;
          if (uCorte > 0.5) a *= smoothstep(0.45, 0.75, hilos);
          gl_FragColor = vec4(col, a);
        }`,
    }));
    m.rotation.y = Math.PI / 2; m.position.set(x, (15.4 + waterY - 0.3) / 2, ZC); m.renderOrder = 6; G.add(m);
    return m;
  };
  const lamina = agua(-86.15, 9.8, 0.55, 0);
  lamina.onBeforeRender = () => { U.uT.value = performance.now() / 1000; };
  agua(-85.9, 8.2, 0.9, 1); // hilos sueltos por delante: volumen
  // ondas y espuma sobre el estanque, donde golpea el agua
  {
    const g = new THREE.PlaneGeometry(8, 12); g.rotateX(-Math.PI / 2);
    const ondas = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: U.uT }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uT; varying vec3 vP; ${RUIDO}
        void main(){
          vec2 q = vec2(vP.x + 85.9, vP.z - ${ZC}.0);
          float d = length(vec2(q.x, max(abs(q.y) - 3.6, 0.0))) + 0.6 * (n(q * 1.3 + uT * 0.3) - 0.5);
          float onda = smoothstep(0.75, 1.0, sin(d * 5.0 - uT * 4.5)) * (1.0 - smoothstep(1.0, 4.5, d));
          float espuma = smoothstep(1.7, 0.2, d) * smoothstep(0.3, 0.75, n(q * 3.0 + vec2(uT * 1.6, uT)) * 0.7 + n(q * 7.0 - uT * 2.0) * 0.4);
          float a = max(onda * 0.45, espuma);
          if (a < 0.02 || q.x < -0.2) discard;
          gl_FragColor = vec4(0.94, 0.99, 1.0, a);
        }`,
    }));
    ondas.position.set(-82.2, waterY + 0.09, ZC); ondas.renderOrder = 7; G.add(ondas);
  }
  // espuma que salta al pie
  for (let i = 0; i < 18; i++) {
    const z = ZC - 4.4 + (i / 17) * 8.8, s = brillo(0xf2fdff, 1.5), k = i * 1.7;
    s.position.set(-85.5 + 0.35 * Math.sin(k), waterY + 0.25, z); s.renderOrder = 8;
    s.onBeforeRender = () => { const t = performance.now() / 1000; s.material.opacity = 0.3 + 0.18 * Math.sin(t * 3 + k); s.scale.setScalar(1.25 + 0.5 * Math.sin(t * 2.3 + k * 2)); };
    G.add(s);
  }
  // VEGETACIÓN: matojos que salen de las repisas y grietas, lianas colgando y juncos en la orilla húmeda
  {
    const hojas = [], juncos = [], o = new THREE.Object3D();
    const pon = (lista, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz); o.updateMatrix(); lista.push(o.matrix.clone()); };
    const mata = (x, y, z, r, s) => { for (let i = 0; i < 7; i++) { const a = azar(s + i), b = azar(s + i + 30), c = azar(s + i + 60); pon(hojas, x + (a - 0.4) * r * 0.7, y + (b - 0.45) * r * 0.7, z + (c - 0.5) * r * 2.2, r * (0.35 + 0.3 * b), r * (0.28 + 0.2 * c), r * (0.4 + 0.3 * a), a, b * 6, c); } };
    [[-85.9, 6.0, 17.6, 0.75], [-86.1, 7.85, 30.9, 0.7], [-86.4, 11.8, 18.3, 0.55], [-86.5, 15.3, 18.9, 0.7], [-86.6, 15.5, 29.0, 0.65], [-85.7, 1.65, 30.0, 0.6], [-85.6, 1.45, 18.0, 0.55]].forEach(([x, y, z, r], i) => mata(x, y, z, r, i * 11));
    for (const [z, y] of [[16.4, 4.2], [16.3, 9.6], [28.6, 6.0], [32.1, 3.6], [32.3, 10.2]]) mata(frente(z, y) + 0.2, y, z, 0.45, z * y);
    for (const [z, y, largo] of [[18.9, 14.3, 3.2], [29.3, 13.6, 2.6], [17.4, 5.6, 2.0], [31.4, 7.4, 2.4], [28.9, 13.9, 1.6]]) {
      for (let k = 0; k < largo / 0.15; k++) { const a = azar(k + z * 7), b = azar(k + y * 3), yy = y - k * 0.15, zz = z + 0.22 * Math.sin(k * 0.5 + z) + (a - 0.5) * 0.3, t = 1 - 0.5 * (k * 0.15) / largo; pon(hojas, Math.max(frente(zz, yy), -86.55) + 0.12 + 0.1 * b, yy, zz, 0.1 * t, (0.12 + 0.08 * a) * t, (0.14 + 0.1 * b) * t, a, k, b - 0.5); }
    }
    [[-85.3, 19.4], [-83.9, 18.7], [-79.4, 20.1], [-77.4, 20.9], [-75.9, 28.5], [-85.4, 29.4], [-81.4, 19.5]].forEach(([x, z], j) => {
      for (let i = 0; i < 8; i++) { const a = azar(j * 9 + i), b = azar(j * 9 + i + 50), h = 0.5 + 0.55 * b; const px = x + (a - 0.5) * 0.7, pz = z + (b - 0.5) * 0.7; pon(juncos, px, terrainH(px, pz) + h / 2, pz, 0.05, h, 0.05, (a - 0.5) * 0.5, 0, (b - 0.5) * 0.5); }
    });
    const sembrar = (geo, lista, color) => {
      const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true }), lista.length), c = new THREE.Color(color);
      lista.forEach((mm, i) => { m.setMatrixAt(i, mm); m.setColorAt(i, c.clone().multiplyScalar(0.8 + 0.4 * azar(i))); });
      m.material.color.set(0xffffff); m.receiveShadow = true; G.add(m);
    };
    sembrar(new THREE.IcosahedronGeometry(1, 0), hojas, 0x6f9326);
    sembrar(new THREE.ConeGeometry(1, 1, 4), juncos, 0x86a838);
  }
}

// ESTANQUE: contorno irregular (dos charcas unidas). La honda tiene la misma profundidad que el río; junto a la
// cortina queda somero para seguir entrando a pie en la cueva. Fuera se mantiene el recorte de altura de siempre.
export function fondoPoza(x, z) {
  const suave = THREE.MathUtils.smoothstep;
  const q = (cx, cz, rx, rz) => { const a = Math.atan2(z - cz, x - cx); return Math.hypot((x - cx) / rx, (z - cz) / rz) / (1 + 0.2 * Math.sin(3 * a + 1) + 0.12 * Math.sin(5 * a + 2)); };
  const a = q(-80, 25, 4.8, 4.6), b = q(-84.8, 24.2, 3.4, 4.8);
  let h = 9.3;
  if (a < 1.1) h = Math.min(h, -2.6 + 2.9 * suave(a, 0.45, 1.08));
  if (b < 1.1) h = Math.min(h, -0.95 + 1.25 * suave(b, 0.7, 1.08));
  return h;
}
