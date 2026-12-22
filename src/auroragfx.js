// AURORA POLAR: DANZA Y CULMINACIÓN (Kyra). Capa que se AÑADE a la habilidad: la congelación, su alcance y su
// duración siguen en powers.js / freeze.js. Fases: danza de cortinas → envuelven a los alcanzados → justo antes del
// deshielo se curvan y convergen sobre ellos → descarga polar, grietas de luz, fractura y UN daño final.
import * as THREE from 'three';

const TAU = Math.PI * 2;
// soldados y jefes de soldados: la descarga los deja en CERO (su estatua de hielo se rompe en pedazos)
const DANO_FINAL_JEFE = 8; // jefe de zona (%), tope propio en skills/bossbalance.js (auroraFinal)
const PALETA = [[0x00d870, 0x00b8c8], [0x00c0d0, 0x1450ff], [0x1450ff, 0x8420ff], [0x8420ff, 0xd8f0ff], [0x10e880, 0x7030ff]];
const suave = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const rnd = (a, b) => a + Math.random() * (b - a);

const CORTINA_V = `
uniform float uT, uR, uA0, uArc, uH, uTall, uSpeed, uPh, uConv, uRise;
uniform vec3 uC, uDest;
varying vec2 vU;
void main(){
  vU = uv; float u = uv.x, v = uv.y;
  float a = uA0 + u * uArc + uT * uSpeed;
  float r = uR * (1.0 + 0.16 * sin(u * 9.0 + uT * 1.3 + uPh) + 0.07 * sin(u * 23.0 - uT * 2.1));
  vec3 p = uC + vec3(cos(a) * r, uH + u * uRise + 0.35 * sin(u * 7.0 - uT * 1.7 + uPh) + v * uTall * (0.8 + 0.3 * sin(u * 13.0 + uT * 0.9 + uPh)), sin(a) * r);
  p.x += sin(v * 2.5 + uT * 1.5 + u * 11.0) * 0.28 * v; p.z += cos(v * 2.0 - uT * 1.2 + u * 8.0) * 0.28 * v;
  float k = smoothstep(0.0, 1.0, clamp(uConv * 1.6 - (1.0 - u) * 0.6, 0.0, 1.0));
  vec3 d = uDest + vec3(cos(v * 4.0 + uT * 7.0 + u * 6.0) * 0.3 * (1.0 - v), v * 3.6, sin(v * 4.0 + uT * 7.0 + u * 6.0) * 0.3 * (1.0 - v));
  p = mix(p, d, k); p.y += sin(k * 3.14159) * 1.7;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const CORTINA_F = `
uniform float uT, uA, uPh; uniform vec3 uColA, uColB; varying vec2 vU;
void main(){
  float u = vU.x, v = vU.y;
  float rayos = 0.55 + 0.45 * sin(u * 110.0 + sin(u * 17.0 + uT + uPh) * 4.0 + uT * 0.7);
  float onda = 0.65 + 0.35 * sin(u * 12.0 - uT * 2.4 + v * 4.0 + uPh);
  float borde = exp(-pow((v - 0.09) * 11.0, 2.0));
  float cae = pow(1.0 - v, 1.3) * smoothstep(0.0, 0.07, v);
  float puntas = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);
  float a = (cae * (0.35 + 0.65 * rayos) * onda + borde * 0.6) * puntas * uA;
  vec3 col = mix(uColA, uColB, smoothstep(0.05, 0.85, v + 0.18 * sin(u * 5.0 + uT * 0.8)));
  col = mix(col, vec3(0.9, 1.0, 1.0), borde * 0.35);
  gl_FragColor = vec4(col * a, a * 0.88);
}`;

function cortina(geo, colA, colB, o) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      uT: { value: 0 }, uR: { value: o.r }, uA0: { value: o.a0 }, uArc: { value: o.arc }, uH: { value: o.h }, uTall: { value: o.tall },
      uSpeed: { value: o.speed }, uPh: { value: o.ph }, uConv: { value: 0 }, uRise: { value: o.rise || 0 }, uA: { value: 0 },
      uC: { value: new THREE.Vector3() }, uDest: { value: new THREE.Vector3() }, uColA: { value: new THREE.Color(colA) }, uColB: { value: new THREE.Color(colB) },
    },
    vertexShader: CORTINA_V, fragmentShader: CORTINA_F,
  });
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 6;
  return m;
}

// partículas suspendidas de varios tamaños que giran despacio por toda la zona
function polvoPolar(c, R) {
  const N = 240, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), tam = new Float32Array(N), ph = new Float32Array(N);
  const q = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R;
    pos.set([Math.cos(a) * r, rnd(0.2, 5.5), Math.sin(a) * r], i * 3);
    q.setHex(PALETA[i % PALETA.length][i % 2]).toArray(col, i * 3);
    tam[i] = i % 17 === 0 ? rnd(0.2, 0.32) : rnd(0.04, 0.13); ph[i] = rnd(0, TAU);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aTam', new THREE.BufferAttribute(tam, 1));
  geo.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uPx: { value: innerHeight } },
    vertexShader: `attribute vec3 aCol; attribute float aTam, aPh; uniform float uT, uPx; varying vec3 vC; varying float vB;
      void main(){ vec3 p = position; float s = sin(uT * 0.25), co = cos(uT * 0.25); p.xz = mat2(co, -s, s, co) * p.xz; p.y += 0.3 * sin(uT * 1.1 + aPh);
        vC = aCol; vB = 0.6 + 0.4 * sin(uT * 3.0 + aPh * 3.0); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aTam * uPx / max(1.0, -mv.z); }`,
    fragmentShader: `uniform float uA; varying vec3 vC; varying float vB;
      void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d) * vB * uA; gl_FragColor = vec4(mix(vC, vec3(1.0), smoothstep(0.5, 0.0, d)), a); }`,
  });
  const p = new THREE.Points(geo, mat); p.position.copy(c); p.frustumCulled = false; p.renderOrder = 7;
  return p;
}

// reflejo de la aurora sobre el suelo y el hielo (sin luces nuevas: no obliga a recompilar el escenario)
function reflejo(c, R, heightAt) {
  const geo = new THREE.PlaneGeometry(R * 2, R * 2, 28, 28); geo.rotateX(-Math.PI / 2);
  const P = geo.attributes.position;
  for (let i = 0; i < P.count; i++) P.setY(i, heightAt(c.x + P.getX(i), c.z + P.getZ(i)) - c.y + 0.12);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uT, uA; varying vec2 vU;
      void main(){ float r = length(vU); float a = atan(vU.y, vU.x);
        float b = 0.5 + 0.5 * sin(a * 3.0 + r * 9.0 - uT * 1.4 + sin(a * 5.0 + uT) * 1.5);
        vec3 col = mix(vec3(0.05, 0.9, 0.55), vec3(0.45, 0.3, 1.0), 0.5 + 0.5 * sin(r * 4.0 - uT * 0.8 + a));
        gl_FragColor = vec4(col, pow(b, 2.0) * smoothstep(1.0, 0.55, r) * 0.28 * uA); }`,
  });
  const m = new THREE.Mesh(geo, mat); m.position.copy(c); m.renderOrder = 4;
  return m;
}

// GRIETAS DE LUZ sobre el cuerpo congelado: copia de cada malla (mismo esqueleto) que solo dibuja las fracturas
function materialGrietas() {
  const u = { uGrow: { value: 0 }, uT: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = `varying vec3 vW; uniform float uGrow, uT;
      vec3 h3(vec3 p){ return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
      ` + s.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      vec3 q = vW * 3.4, i = floor(q), f = fract(q); float d1 = 8.0, d2 = 8.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 g = vec3(float(x), float(y), float(z)); float d = length(g + h3(i + g) - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      float linea = 1.0 - smoothstep(0.015, 0.09 + 0.05 * uGrow, d2 - d1);
      float avance = step(h3(floor(vW * 1.6)).x * 0.7 + 0.3 * fract(vW.y * 0.6), uGrow);
      vec3 col = mix(vec3(0.3, 1.0, 0.75), vec3(0.65, 0.5, 1.0), 0.5 + 0.5 * sin(vW.y * 3.0 + uT * 4.0));
      gl_FragColor = vec4(mix(col, vec3(1.0), linea * uGrow * 0.6), linea * avance);`);
  };
  mat.customProgramCacheKey = () => 'aurora-grietas';
  mat.userData.u = u;
  return mat;
}
function agrietar(root, mat) {
  const copias = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.visible || o.userData.frost || !o.geometry || (o.material && o.material.transparent && o.material.opacity < 0.5)) return;
    let m;
    if (o.isSkinnedMesh && o.skeleton) { m = new THREE.SkinnedMesh(o.geometry, mat); m.bind(o.skeleton, o.bindMatrix); m.bindMode = o.bindMode; }
    else m = new THREE.Mesh(o.geometry, mat);
    m.userData.frost = true; m.renderOrder = 9; m.frustumCulled = false;
    copias.push({ padre: o, m });
  });
  for (const c of copias) c.padre.add(c.m);
  return copias;
}

// ESTATUA DE HIELO: el cuerpo entero se convierte en hielo opaco, subiendo de los pies a la cabeza
function materialHielo() {
  const u = { uY: { value: -1e4 } };
  const mat = new THREE.MeshStandardMaterial({ color: 0x8fd4ff, emissive: 0x135a9c, emissiveIntensity: 0.55, roughness: 0.06, metalness: 0.4, flatShading: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'varying vec3 vH;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vH = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'varying vec3 vH; uniform float uY;\n' + s.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n float frente = uY + 0.06 * sin(vH.x * 23.0) * sin(vH.z * 19.0); if (vH.y > frente) discard;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float canto = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.0);
        gl_FragColor.rgb += vec3(0.55, 0.85, 1.0) * canto * 0.8 + vec3(0.9, 1.0, 1.0) * (1.0 - smoothstep(0.0, 0.14, frente - vH.y));`);
  };
  mat.customProgramCacheKey = () => 'aurora-estatua';
  mat.userData.u = u;
  return mat;
}

// fragmentos de cristal que saltan al romperse el hielo
function fragmentos(puntos, suelo) {
  const POR = 34, N = puntos.length * POR;
  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x2a9ac8, emissiveIntensity: 0.6, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.92, flatShading: true }), N);
  const d = [], q = new THREE.Color(), o = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    const b = puntos[Math.floor(i / POR)], a = rnd(0, TAU), v = rnd(1, 4.5);
    d.push({ x: b.x + rnd(-0.3, 0.3), y: b.y + rnd(-0.6, 0.6), z: b.z + rnd(-0.3, 0.3), vx: Math.cos(a) * v, vy: rnd(1, 5.5), vz: Math.sin(a) * v, s: i % 7 === 0 ? rnd(0.16, 0.26) : rnd(0.05, 0.12), g: rnd(3, 9), suelo: suelo(b.x, b.z) });
    q.setHex(PALETA[i % PALETA.length][(i >> 1) % 2]).lerp(new THREE.Color(0xffffff), 0.45); mesh.setColorAt(i, q);
  }
  mesh.frustumCulled = false;
  return {
    mesh,
    set(t) {
      for (let i = 0; i < N; i++) {
        const p = d[i], y = Math.max(p.suelo + 0.05, p.y + p.vy * t - p.g * t * t * 0.5), k = Math.max(0.001, 1 - suave((t - 0.8) / 0.8));
        o.position.set(p.x + p.vx * t * (1 - t * 0.2), y, p.z + p.vz * t * (1 - t * 0.2));
        o.rotation.set(t * p.vx * 2 + i, t * p.vz * 2, i); o.scale.set(p.s * 0.55 * k, p.s * 1.5 * k, p.s * 0.55 * k); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** sk: AuroraSkill · c0: centro de la zona · heightAt: altura del suelo · onda: muro de luz ya existente */
export function auroraShow(sk, c0, heightAt, onda) {
  const g = sk.g, d = sk.def, F = g.frost, R = d.radius;
  if (!F) return null;
  const fout = d.freezeOut ?? 0.9, GOLPE = fout + 0.12; // segundos ANTES de que acabe la congelación
  const grupo = new THREE.Group();
  const geo = new THREE.PlaneGeometry(1, 1, 110, 10);
  // cinco cortinas: distintas alturas, radios, velocidades, sentidos y transparencias (profundidad)
  const capas = [
    { r: R * 0.92, a0: 0.2, arc: 2.6, h: 3.0, tall: 4.6, speed: 0.22, ph: 0, op: 0.85 },
    { r: R * 0.66, a0: 2.3, arc: 2.3, h: 3.8, tall: 3.8, speed: -0.3, ph: 1.7, op: 0.7 },
    { r: R * 0.8, a0: 4.2, arc: 2.5, h: 2.6, tall: 5.4, speed: 0.16, ph: 3.1, op: 0.75 },
    { r: R * 1.12, a0: 1.2, arc: 3.4, h: 4.4, tall: 6.0, speed: -0.12, ph: 4.4, op: 0.5 },
    { r: R * 0.45, a0: 5.2, arc: 3.0, h: 4.8, tall: 2.8, speed: 0.42, ph: 5.6, op: 0.55 },
  ].map((o, i) => { const m = cortina(geo, PALETA[i][0], PALETA[i][1], o); m.userData.o = o; m.material.uniforms.uC.value.copy(c0); m.material.uniforms.uDest.value.set(c0.x, c0.y + 0.3, c0.z); grupo.add(m); return m; });
  const polvo = polvoPolar(c0, R), suelo = reflejo(c0, R, heightAt);
  grupo.add(polvo, suelo);

  const espirales = [], vistos = new Set(), grietasMat = materialGrietas(), estatuas = [];
  const quitarEstatuas = () => { for (const e of estatuas) { for (const c of e.copias) c.padre.remove(c.m); for (const q of e.it.overlays) q.m.visible = true; e.mat.dispose(); } estatuas.length = 0; };
  let grietas = null, dianas = [], golpe = -1, frag = null, centros = [], hecho = false;
  const cCol = F.cMat.emissive.getHex(), tono = new THREE.Color();
  const enemigoCongelado = () => {
    const vivos = new Set(sk.combat.enemies()), out = [];
    for (const [root, it] of F.items) if (it.ent && vivos.has(it.ent) && !it.ent.dead) out.push({ root, it, ent: it.ent });
    return out;
  };
  const centro = (x) => { const b = x.it.box; return new THREE.Vector3(x.ent.pos.x, (b.min.y + b.max.y) / 2, x.ent.pos.z); };

  const limpiar = () => {
    if (hecho) return;
    hecho = true;
    F.cMat.emissive.setHex(cCol);
    if (grietas) for (const c of grietas) c.padre.remove(c.m);
    grietas = null; grietasMat.dispose(); geo.dispose();
    quitarEstatuas();
    for (const m of [...capas, ...espirales]) m.material.dispose();
    for (const m of [polvo, suelo]) { m.geometry.dispose(); m.material.dispose(); }
    if (frag) { frag.mesh.geometry.dispose(); frag.mesh.material.dispose(); }
    grupo.removeFromParent();
  };

  // DESCARGA POLAR + FRACTURA + DAÑO FINAL (una sola vez por objetivo alcanzado)
  const descargar = (t) => {
    golpe = t;
    const alc = enemigoCongelado();
    centros = alc.map(centro);
    if (onda) onda(sk, c0, R, 0.45);
    [0x30f0a0, 0x30e8ff, 0x3a7cff, 0xa060ff, 0xeaffff].forEach((col, i) => sk.vfx.ring(c0.x, null, c0.z, { r0: 0.5, r1: R * (1.05 - i * 0.07), dur: 0.5 + i * 0.09, color: col, opacity: 0.7 }));
    for (const x of alc) {
      const p = centro(x);
      sk.vfx.orb(p, { r: 0.7, color: 0x6affe0, life: 0.22, opacity: 0.6 });
      for (const [i, col] of [0x40ffc0, 0x60a0ff, 0xb070ff].entries()) sk.vfx.ring(p.x, null, p.z, { r0: 0.3, r1: 1.8 + i * 0.6, dur: 0.4 + i * 0.12, color: col, opacity: 0.8 });
      for (let i = 0; i < 16; i++) { g.fx.sparkle(p.x + rnd(-0.4, 0.4), p.y + rnd(-0.6, 0.6), p.z + rnd(-0.4, 0.4), PALETA[i % 5][i % 2], 3.5); g.fx.iceShard(p.x, p.y + rnd(-0.5, 0.5), p.z, 1.1); }
      F.shatter(x.root); // el bloque de hielo se rompe; su tiempo sigue congelado hasta el deshielo de siempre
      const e = x.ent;
      if (e === g.boss) sk.combat.damage(e, (DANO_FINAL_JEFE / 100) * e.hpMax, { cast: { def: { id: 'auroraFinal' } }, pct: DANO_FINAL_JEFE });
      else if (e.hp > 0) sk.combat.drain(e, e.hp + 1); // a cero: al estar congelado se rompe y desaparece
    }
    if (grietas) for (const c of grietas) c.padre.remove(c.m);
    grietas = null;
    if (centros.length) { frag = fragmentos(centros, heightAt); frag.set(0); grupo.add(frag.mesh); }
    sk.sfx('shatter');
  };

  const item = sk.vfx.add(grupo, 0, (it) => {
    const t = it.t, queda = F.T;
    if (golpe < 0 && queda <= 0) { limpiar(); sk.vfx.kill(it); return; } // cambio de nivel o hielo cancelado
    const abre = suave(t / 1.1);
    const conv = golpe < 0 ? suave((GOLPE + 1.25 - queda) / 1.25) : 1;
    const fin = golpe < 0 ? 0 : t - golpe;
    // nuevos alcanzados: la aurora los envuelve en espiral
    for (const x of enemigoCongelado()) {
      if (vistos.has(x.ent) || golpe >= 0) continue;
      vistos.add(x.ent); dianas.push(x);
      if (!x.ent.heavy) { // soldados y jefes de soldados se convierten en hielo (el jefe de zona no)
        const mat = materialHielo();
        for (const q of x.it.overlays) q.m.visible = false;
        estatuas.push({ it: x.it, mat, born: t, copias: agrietar(x.root, mat) });
      }
      if (espirales.length < 8) {
        const b = x.it.box, k = espirales.length % PALETA.length;
        const m = cortina(geo, PALETA[k][0], PALETA[k][1], { r: Math.max(0.6, (x.ent.radius || 0.5) + 0.3), a0: rnd(0, TAU), arc: TAU * 1.5, h: 0, tall: 0.55, speed: 2.6, ph: k, rise: Math.max(1.2, b.max.y - b.min.y) });
        m.userData.born = t; m.userData.x = x; grupo.add(m); espirales.push(m);
      }
    }
    for (const [i, m] of capas.entries()) {
      const u = m.material.uniforms, o = m.userData.o;
      u.uT.value = t; u.uR.value = o.r * (0.25 + 0.75 * abre); u.uConv.value = conv;
      u.uA.value = o.op * suave(t / 0.7) * (golpe < 0 ? 1 : 1 - suave(fin / 0.5));
      const x = dianas.length ? dianas[i % dianas.length] : null;
      if (x && x.ent.pos) u.uDest.value.set(x.ent.pos.x, x.it.box.min.y + 0.1, x.ent.pos.z);
    }
    for (const m of espirales) {
      const u = m.material.uniforms, a = t - m.userData.born, p = m.userData.x.ent.pos;
      u.uT.value = t; u.uC.value.set(p.x, m.userData.x.it.box.min.y, p.z);
      u.uA.value = golpe >= 0 ? 0 : Math.max(suave(a / 0.3) * (1 - suave((a - 1.4) / 0.6)), suave(conv * 1.5) * 0.9);
    }
    // el hielo refleja los colores de la aurora
    for (const [, x] of F.items) {
      tono.setHSL(0.42 + 0.34 * (0.5 + 0.5 * Math.sin(t * 1.3 + x.box.min.x)), 0.85, 0.5);
      if (x.mat) x.mat.emissive.copy(tono);
      if (x.shell) x.shell.material.emissive.copy(tono);
    }
    F.cMat.emissive.copy(tono);
    for (const e of estatuas) {
      const b = e.it.box;
      e.mat.userData.u.uY.value = b.min.y - 0.1 + (b.max.y - b.min.y + 0.5) * suave((t - e.born) / 1.1);
      if (e.it.shell) e.it.shell.material.opacity *= 0.3; // bloque más tenue: que se vea el cuerpo de hielo
    }
    // grietas luminosas que se extienden antes de romperse
    const crece = golpe < 0 ? suave((GOLPE + 0.85 - queda) / 0.8) : 0;
    grietasMat.userData.u.uGrow.value = crece; grietasMat.userData.u.uT.value = t;
    if (crece > 0 && !grietas) grietas = enemigoCongelado().flatMap((x) => agrietar(x.root, grietasMat));
    if (golpe < 0 && queda <= GOLPE) descargar(t);
    const vida = golpe < 0 ? 1 : 1 - suave((t - golpe - 0.4) / 1.0);
    polvo.material.uniforms.uT.value = t; polvo.material.uniforms.uA.value = suave(t / 0.8) * vida;
    suelo.material.uniforms.uT.value = t; suelo.material.uniforms.uA.value = suave(t / 0.8) * vida * (golpe >= 0 && fin < 0.25 ? 2.2 : 1);
    if (frag) frag.set(t - golpe);
    if (golpe >= 0 && t - golpe > 1.7) { limpiar(); sk.vfx.kill(it); }
  });
  return { item, kill() { limpiar(); sk.vfx.kill(item); } };
}
