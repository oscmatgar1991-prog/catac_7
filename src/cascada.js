// CASCADA y ENTRADA SECRETA: pared de roca natural con una cavidad arqueada escondida tras una cortina de agua opaca.
// Desde fuera no se ve nada del santuario; se cruza el agua andando. El huevo y la cueva no se mueven.
import * as THREE from 'three';
import { brillo } from './interiores.js';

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
  // PARED: una rejilla con relieve y la boca arqueada recortada (cara de fuera y cara de dentro)
  const frente = (z, y) => {
    const d = Math.abs(z - ZC);
    const marco = THREE.MathUtils.smoothstep(d, 3.6, 5.4) * (1 - THREE.MathUtils.smoothstep(y, 11, 16)) * 1.25; // flancos que abrazan el agua
    const borde = THREE.MathUtils.smoothstep(d, 8, 11.5) * 2.4 + THREE.MathUtils.smoothstep(y, 14, 16) * 1.2;
    const relieve = (ruido(z * 1.4, y * 1.1) * 0.55 + ruido(z * 3.1, y * 3.4) * 0.16) * (d < 4.8 ? 0.4 : 1);
    return FX + relieve + marco - borde;
  };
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
  rejilla(12.5, 35.5, 16, frente, false);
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

  // PARAPETO de roca dentro: se rodea para llegar al huevo (nada se ve de frente desde la boca)
  const bloque = (x, y, z, sx, sy, sz, semilla) => {
    const g = new THREE.IcosahedronGeometry(1, 2).toNonIndexed(), p = g.attributes.position, C = [];
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.22 * ruido(p.getX(i) * 3 + semilla, p.getY(i) * 3 + p.getZ(i) * 2);
      p.setXYZ(i, x + p.getX(i) * k * sx, y + p.getY(i) * k * sy, z + p.getZ(i) * k * sz);
    }
    for (let i = 0; i < p.count; i += 3) { const c = tinte(p.getY(i), p.getZ(i), semilla, true); C.push(...c, ...c, ...c); }
    malla(p.array, C).castShadow = true;
  };
  for (const [z, alto, sz, s] of [[22.9, 1.45, 1.1, 1], [24.2, 1.9, 1.15, 5], [25.3, 1.3, 0.9, 9]]) bloque(-90.65, floor + alto * 0.45, z, 0.6, alto * 0.65, sz, s);
  K.solid(-91.1, -90.2, floor - 1, floor + 2.4, 22.2, 25.9, 'tree').noMantle = true; // no se trepa: se rodea

  // CORTINA DE AGUA: opaca por fuera (no deja ver nada), casi transparente vista desde dentro
  const U = { uT: { value: 0 } };
  const agua = (x, ancho, vel, corte) => {
    const g = new THREE.PlaneGeometry(ancho, 15.4 - (waterY - 0.3), 40, 60), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.14 * Math.sin(p.getX(i) * 3.2) + 0.1 * Math.sin(p.getX(i) * 7.7 + p.getY(i) * 0.4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uVel: { value: vel }, uCorte: { value: corte } },
      transparent: true, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uT; uniform float uVel; uniform float uCorte; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){
          float t = uT * uVel;
          float hilos = n(vec2(vUv.x * 34.0, vUv.y * 3.0 + t)) * 0.55 + n(vec2(vUv.x * 80.0 + 3.0, vUv.y * 9.0 + t * 1.7)) * 0.45;
          float velo = n(vec2(vUv.x * 7.0, vUv.y * 2.2 + t * 0.8));
          vec3 col = mix(vec3(0.16, 0.45, 0.60), vec3(0.52, 0.80, 0.90), velo);
          col = mix(col, vec3(0.97, 1.0, 1.0), smoothstep(0.50, 0.82, hilos));
          float espuma = smoothstep(0.17, 0.02, vUv.y + 0.05 * n(vec2(vUv.x * 20.0, uT * 3.0)));
          col = mix(col, vec3(1.0), max(espuma, smoothstep(0.96, 1.0, vUv.y)));
          float lado = min(vUv.x, 1.0 - vUv.x) + 0.035 * (n(vec2(vUv.y * 24.0 + t * 2.0, vUv.x * 3.0)) - 0.5);
          if (lado < 0.012) discard;
          float a = gl_FrontFacing ? smoothstep(0.012, 0.075, lado) : 0.16;
          if (uCorte > 0.5) a *= smoothstep(0.45, 0.75, hilos);
          gl_FragColor = vec4(col, a);
        }`,
    }));
    m.rotation.y = Math.PI / 2; m.position.set(x, (15.4 + waterY - 0.3) / 2, ZC); m.renderOrder = 4; G.add(m);
    return m;
  };
  const lamina = agua(-86.15, 9.6, 0.55, 0);
  lamina.onBeforeRender = () => { U.uT.value = performance.now() / 1000; };
  agua(-85.95, 8.4, 0.9, 1); // hilos sueltos por delante: volumen
  // espuma que hierve al pie
  for (let i = 0; i < 16; i++) {
    const z = ZC - 4.6 + (i / 15) * 9.2, s = brillo(0xf2fdff, 1.5), k = i * 1.7;
    s.position.set(-85.6, waterY + 0.25, z); s.renderOrder = 5;
    s.onBeforeRender = () => { const t = performance.now() / 1000; s.material.opacity = 0.32 + 0.16 * Math.sin(t * 3 + k); s.scale.setScalar(1.35 + 0.35 * Math.sin(t * 2.3 + k * 2)); };
    G.add(s);
  }
  // HELECHOS y matas en los flancos y la cornisa (sin piedras sueltas)
  {
    const P = [], C = [];
    let n = 7; const az = () => (n = (n * 16807) % 2147483647) / 2147483647;
    const mata = (z, y, r) => {
      const x = frente(z, y) + 0.05;
      for (let k = 0; k < 11; k++) {
        const a = (k / 11) * 6.283 + az(), l = r * (0.7 + az() * 0.6);
        const punta = [x + 0.25 + 0.35 * az() * r, y + Math.sin(a) * l * 0.55 - 0.2 * l, z + Math.cos(a) * l];
        col.setHSL(0.27 + az() * 0.05, 0.45, 0.25 + az() * 0.14);
        for (const p of [[x, y - 0.09, z], punta, [x, y + 0.09, z + 0.08]]) { P.push(...p); C.push(col.r, col.g, col.b); }
      }
    };
    for (const [z, y, r] of [[18.3, 0.7, 0.9], [17.2, 3.4, 0.7], [18.8, 7.5, 0.8], [15.8, 10.5, 0.9], [29.9, 0.7, 0.9], [31.2, 3, 0.75], [29.3, 6.4, 0.7], [32, 9.6, 0.9], [19.6, 13.6, 0.7], [28.6, 14.2, 0.8]]) mata(z, y, r);
    malla(P, C);
  }
}
