/* NILO · GÉISER DE ENTRADA de la Onda Hidráulica (doble clic en Especial). Solo es visual y de movimiento: un remolino
   bajo sus pies, una columna de agua que lo eleva (el modelo sube; su posición y sus choques no cambian) y, en lo
   más alto, cientos de gotas en que se rompe la columna, que se juntan en sus manos y salen como burbujas con la onda.
   El ataque de burbujas (daño, alcance, captura, duración) es el de siempre. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.min(1, Math.max(0, v));
const suave = (v) => { v = sat(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const MOVIL = () => navigator.maxTouchPoints > 0;
export const ALTURA = 2.8; // metros que sube

const RUIDO = `float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+1.0), f.x), f.y); }
  float aro2(vec2 d){ return ruido(d * 3.0) * 0.65 + ruido(d * 7.0) * 0.35; }`;

let partes = null;
function crear() {
  const col = new THREE.CylinderGeometry(1, 1, 1, MOVIL() ? 24 : 40, MOVIL() ? 24 : 40, true); col.translate(0, 0.5, 0);
  // columna: el radio late con la turbulencia, se abre en la base y en la corona; el agua sube en espiral
  const columna = (grosor, denso) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uOp: { value: 0 }, uRompe: { value: 0 }, uR: { value: grosor }, uDenso: { value: denso } },
    vertexShader: `uniform float uT, uR; varying vec2 vUv; varying vec3 vN, vV; ${RUIDO}
      void main(){ vUv = uv; float y = position.y; vec2 d = normalize(position.xz);
        float turb = aro2(d * 1.3 + vec2(y * 3.0 - uT * 6.0, y * 2.0 - uT * 4.0));
        float forma = 1.0 + 1.1 * pow(1.0 - y, 5.0) + 0.55 * smoothstep(0.82, 1.0, y) + (turb - 0.5) * 0.75;
        float g = y * 5.0 - uT * 7.0;
        vec3 p = vec3(position.x * uR * forma + sin(g) * 0.07, y, position.z * uR * forma + cos(g) * 0.07);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * vec3(d.x, 0.0, d.y)); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uOp, uRompe, uDenso; varying vec2 vUv; varying vec3 vN, vV; ${RUIDO}
      void main(){
        float a = vUv.x * TAU_, y = vUv.y; vec2 d = vec2(cos(a), sin(a));
        float giro = a + y * 5.0 - uT * 5.0;
        float hilos = aro2(vec2(cos(giro), sin(giro)) * 2.2 + vec2(y * 7.0 - uT * 11.0));
        float espuma = smoothstep(0.62, 0.86, hilos) + smoothstep(0.2, 0.0, y) * 0.8 + smoothstep(0.86, 1.0, y) * 0.7;
        float borde = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        vec3 c = mix(vec3(0.01, 0.20, 0.52), vec3(0.10, 0.68, 0.95), hilos);
        c = mix(c, vec3(0.90, 0.99, 1.0), sat_(espuma + borde * 0.75));
        float alfa = (uDenso * (0.45 + 0.55 * hilos) + borde * 0.55 + espuma * 0.45);
        float agujero = aro2(d * 2.0 + vec2(y * 9.0 - uT * 3.0));                 // al romperse, la columna se abre en jirones
        alfa *= 1.0 - smoothstep(agujero - 0.15, agujero + 0.15, uRompe * 1.3 - 0.15);
        gl_FragColor = vec4(c, sat_(alfa) * uOp);
      }`.replace(/TAU_/g, '6.2831853').replace(/sat_\(/g, 'clamp01(').replace('void main(){', 'float clamp01(float v){ return clamp(v, 0.0, 1.0); }\n      void main(){'),
  });
  const plano = new THREE.PlaneGeometry(2, 2); plano.rotateX(-Math.PI / 2);
  const remolino = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    uniforms: { uT: { value: 0 }, uOp: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT, uOp; varying vec2 vP; ${RUIDO}
      void main(){ float r = length(vP); if (r > 1.0) discard;
        float a = atan(vP.y, vP.x), giro = a * 3.0 + r * 11.0 - uT * 9.0;
        float brazo = pow(0.5 + 0.5 * sin(giro), 3.0);
        float grano = aro2(vec2(cos(a + r * 3.0 - uT * 3.0), sin(a + r * 3.0 - uT * 3.0)) * 2.5 + vec2(r * 6.0));
        float anillos = pow(0.5 + 0.5 * sin(r * 26.0 - uT * 12.0), 8.0) * smoothstep(0.45, 0.9, r);
        float espuma = smoothstep(0.45, 0.9, brazo * grano * 1.7) + anillos * 0.6;
        vec3 c = mix(vec3(0.01, 0.16, 0.42), vec3(0.08, 0.62, 0.90), brazo);
        c = mix(c, vec3(0.92, 0.99, 1.0), clamp(espuma, 0.0, 1.0));
        float alfa = (0.35 + 0.45 * brazo + espuma * 0.6) * smoothstep(1.0, 0.72, r) * smoothstep(0.0, 0.16, r);
        gl_FragColor = vec4(c, clamp(alfa, 0.0, 1.0) * uOp); }`,
  });
  // gotas que se vuelven burbujas: macizas al principio, huecas y con brillo después
  const gota = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uBurbuja: { value: 0 }, uOp: { value: 1 } },
    vertexShader: 'varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * instanceMatrix * vec4(position,1.0); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uBurbuja, uOp; varying vec3 vN, vV;
      void main(){ vec3 n = normalize(vN); float borde = pow(1.0 - abs(dot(n, normalize(vV))), 2.0);
        float luz = pow(max(0.0, dot(n, normalize(vec3(-0.4, 0.7, 0.55)))), 24.0);
        vec3 c = mix(vec3(0.16, 0.68, 0.96), vec3(0.85, 0.98, 1.0), borde) + luz;
        gl_FragColor = vec4(c, clamp(mix(0.85, borde * 1.1 + 0.12, uBurbuja) + luz, 0.0, 1.0) * uOp); }`,
  });
  return { col, plano, bola: new THREE.IcosahedronGeometry(1, 1), fuera: columna(0.6, 0.16), dentro: columna(0.34, 0.7), remolino, gota };
}

export function geiserNilo(skill) {
  const S = partes || (partes = crear()), p = skill.p, g = skill.g, fx = g.fx, H = p.H, scene = g.scene;
  // cuánto puede subir sin meterse en un techo
  let alto = ALTURA;
  if (p.fly || p.scripted) alto = 0;
  for (const o of g.world.solidsNear(p.pos.x - 0.6, p.pos.x + 0.6, p.pos.z - 0.6, p.pos.z + 0.6, [])) if (o.y0 > p.pos.y + H * 0.6) alto = Math.min(alto, Math.max(0, o.y0 - p.pos.y - H - 0.2));
  const grupo = new THREE.Group();
  const mk = (geo, mat, orden) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = orden; grupo.add(m); return m; };
  const remolino = mk(S.plano, S.remolino, 6), dentro = mk(S.col, S.dentro, 8), fuera = mk(S.col, S.fuera, 9);
  const N = MOVIL() ? 220 : 420, gotas = new THREE.InstancedMesh(S.bola, S.gota, N), o = new THREE.Object3D();
  gotas.frustumCulled = false; gotas.renderOrder = 10; gotas.visible = false; grupo.add(gotas);
  const D = Array.from({ length: N }, (_, i) => ({ a: rnd(0, TAU), r: rnd(0.2, 0.75), h: (i + Math.random()) / N, v: rnd(0.5, 2.2), ret: rnd(0.08, 0.5), s: rnd(0.02, 0.055), gorda: Math.random() < 0.12, th: rnd(0, TAU), ph: Math.acos(rnd(-1, 1)), sale: rnd(1.4, 4.2) }));
  scene.add(grupo);
  let t = 0, sube = 0, rompeT = -1, ondaT = -1, fin = false, columnaH = 0.01, suelo = p.pos.y;
  const emitir = (n, y, r, vy, vr) => { for (let i = 0; i < n; i++) { const a = rnd(0, TAU); fx.spray(p.pos.x + Math.cos(a) * r, y + rnd(0, 0.25), p.pos.z + Math.sin(a) * r, Math.cos(a) * vr, rnd(vy * 0.5, vy), Math.sin(a) * vr, rnd(0.5, 1)); } };
  return {
    get alto() { return alto; },
    get aire() { return sube; }, // 0 = en el suelo · 1 = en lo más alto
    // `fase`: concentrar · subir · arriba · onda · bajar  ·  k = avance de la fase
    tick(dt, fase, k) {
      if (fin) return;
      t += dt;
      const agua = g.world.waterY;
      suelo = p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5);
      if (agua !== undefined && g.world.hasWater) suelo = Math.max(suelo, agua);
      if (fase === 'subir') sube = 1 - Math.pow(1 - sat(k * 1.15), 3);
      else if (fase === 'arriba' || fase === 'onda') sube = 1;
      else if (fase === 'bajar') sube = 1 - sat(k / 0.85) ** 2;
      const vaiven = fase === 'arriba' || fase === 'onda' ? Math.sin(t * 7) * 0.07 : 0;
      p.pose.dy = fase === 'concentrar' ? -0.07 * suave(k) : alto * sube + vaiven * sat(alto);
      const cima = p.pos.y + alto * sube;
      g.chase.alza = alto * sube * 0.8;
      // remolino de la base
      remolino.position.set(p.pos.x, suelo + 0.06, p.pos.z);
      const gr = fase === 'concentrar' ? suave(k) : fase === 'bajar' ? 1 - suave(k) * 0.4 : 1;
      remolino.scale.setScalar(0.4 + 1.6 * gr);
      S.remolino.uniforms.uT.value = t; S.remolino.uniforms.uOp.value = fase === 'bajar' ? 1 - suave(k) : suave(t / 0.25);
      // columna: nace en el suelo, llega hasta sus botas y, arriba, se rompe en gotas
      const rompe = rompeT >= 0 ? sat((t - rompeT) / 0.32) : 0;
      const ver = fase === 'subir' || (rompe < 1 && fase !== 'concentrar' && fase !== 'bajar');
      if (fase === 'subir' || fase === 'arriba') columnaH = Math.max(0.05, cima + 0.35 - suelo) * (fase === 'subir' ? sat(k * 5) : 1);
      for (const m of [dentro, fuera]) {
        m.visible = ver && alto > 0.3;
        m.position.set(p.pos.x, suelo, p.pos.z); m.scale.set(1, columnaH * (1 - 0.35 * rompe), 1);
        const u = m.material.uniforms; u.uT.value = t; u.uRompe.value = rompe; u.uOp.value = 1 - rompe * rompe;
      }
      // espuma, salpicaduras y presión
      if (fase === 'concentrar') { emitir(3, suelo, lerp(1.6, 0.4, k), 1.2, -1.6 * k); }
      if (fase === 'subir') { emitir(5, suelo, 0.5, 4, 3); emitir(3, cima + 0.1, 0.45, 4.5, 1.6); }
      if (fase === 'arriba' && rompe < 1) emitir(3, cima, 0.5, 2, 2.2);
      if (fase === 'bajar') emitir(2, cima, 0.5, 0.4, 0.8);
      // LA COLUMNA SE FRAGMENTA: cientos de gotas → se reúnen en sus manos → salen como burbujas con la onda
      if (rompeT < 0) return;
      const hx = p.pos.x + Math.sin(p.facing) * H * 0.42, hy = p.pos.y + p.pose.dy + H * 0.6, hz = p.pos.z + Math.cos(p.facing) * H * 0.42;
      const f = sat((t - rompeT) / Math.max(0.2, skill.def.chargeT)), w = ondaT >= 0 ? sat((t - ondaT) / 0.8) : 0;
      gotas.visible = w < 1;
      if (!gotas.visible) return;
      S.gota.uniforms.uBurbuja.value = suave((f - 0.25) / 0.6);
      S.gota.uniforms.uOp.value = 1 - suave((w - 0.55) / 0.45);
      for (let i = 0; i < N; i++) {
        const d = D[i];
        const sx = Math.sin(d.ph) * Math.cos(d.th + t * 3), sy = Math.cos(d.ph), sz = Math.sin(d.ph) * Math.sin(d.th + t * 3);
        if (ondaT < 0) {
          const abre = suave(f / Math.max(0.1, d.ret)), junta = suave((f - d.ret) / (1 - d.ret));
          const r = d.r * (0.6 + abre * d.v);
          const x = p.pos.x + Math.cos(d.a + abre * 1.6) * r, z = p.pos.z + Math.sin(d.a + abre * 1.6) * r;
          const y = suelo + d.h * columnaH + abre * (d.v - 1) * 0.35;
          o.position.set(lerp(x, hx + sx * 0.3, junta), lerp(y, hy + sy * 0.3, junta) + Math.sin(junta * Math.PI) * 0.35, lerp(z, hz + sz * 0.3, junta));
          o.scale.setScalar(d.s * (1 + (d.gorda ? 2.2 : 0.5) * suave((f - 0.3) / 0.5)) * (1 - 0.55 * junta * junta));
        } else {
          const e = 1 - (1 - w) * (1 - w), dist = 0.25 + e * d.sale;
          o.position.set(hx + sx * dist, hy + sy * dist * 0.55 + w * 0.5, hz + sz * dist);
          o.scale.setScalar(d.s * (d.gorda ? 3.2 : 1.3) * (1 - 0.5 * w));
        }
        o.updateMatrix(); gotas.setMatrixAt(i, o.matrix);
      }
      gotas.instanceMatrix.needsUpdate = true;
    },
    romper() { if (rompeT >= 0 || alto <= 0.3) return; rompeT = t; emitir(24, p.pos.y + alto, 0.5, 3, 4); },
    soltar() { if (rompeT >= 0) ondaT = t; },
    aterriza() { emitir(26, suelo, 0.45, 3, 3.5); fx.splash(p.pos.x, suelo + 0.15, p.pos.z, 18, 1.1); skill.vfx.ring(p.pos.x, null, p.pos.z, { r0: 0.3, r1: 2.6, dur: 0.45, color: 0xbfeaff }); },
    fin() { if (fin) return; fin = true; p.pose.dy = 0; g.chase.alza = 0; scene.remove(grupo); gotas.dispose(); },
  };
}
