import * as THREE from 'three';
import { propModel } from '../props.js';
import { makeRng } from '../utils.js';
import { lightUp, abyssMaterial } from './apocalia_fx.js';

/* ======================================================================
   APOCALIA RECONSTRUIDA — LO QUE SE VE (el relieve y las piezas están en apocalia_nuevo.js)
   · el OJO VIGILANTE sobre la plataforma central, con tres aros girando a su alrededor y una columna de energía hasta el suelo
   · faros de luz del HUEVO (violeta) y de la NAVE (cian): se ven desde cualquier punto de la isla
   · el ABISMO de energía bajo la isla, restos flotantes y rascacielos derrumbados en el vacío
   · la barrera de energía del borde, humo y brasas en los incendios, balizas de la plaza de la nave y del sendero del huevo
   Pocas luces dinámicas (cinco puntuales en total) y todo lo demás con materiales sin luz o instanciado.
   ====================================================================== */

const COL = { red: 0xff3a24, orange: 0xff8a2a, purple: 0x9a4cff, blue: 0x3aa8ff, cyan: 0x59d8ff, violet: 0xb06aff, metal: 0x4a4e58 };

export function createApocaliaNuevoFX(scene, K, C) {
  const { DAIS, MESA, NAVEP, CRATER, edgeAt, H, ROADS, safe, eggY, fire, onIsland } = C;
  const R = makeRng(4417), rr = (a, b) => a + R.next() * (b - a);
  const root = new THREE.Group(); root.name = 'apocalia-nuevo'; scene.add(root);
  const uT = { value: 0 };
  const ticks = [];
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const beamMat = (color, k = 0.5) => new THREE.ShaderMaterial({
    uniforms: { uT, uC: { value: new THREE.Color(color) }, uK: { value: k } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uT; uniform vec3 uC; uniform float uK; varying vec2 vUv;
      void main(){ float v = vUv.y; float a = (1. - v) * (0.55 + 0.45 * sin(v * 18. - uT * 2.4 + vUv.x * 6.)) * uK; gl_FragColor = vec4(uC, a * smoothstep(0., .04, v)); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
  });
  const beam = (x, y, z, r, h, color, k) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r, h, 20, 1, true), beamMat(color, k)); m.position.set(x, y + h / 2, z); m.frustumCulled = false; root.add(m); return m; };

  /* ---------- 1. el OJO VIGILANTE ---------- */
  const EYE_H = 15, eyeC = new THREE.Vector3(DAIS.x, DAIS.y + 28, DAIS.z);
  const eye = new THREE.Group(); eye.position.copy(eyeC); root.add(eye);
  const eyeModel = propModel('ojo');
  if (eyeModel) {
    eyeModel.scale.setScalar(EYE_H); eyeModel.position.y = -EYE_H * 0.5;
    eyeModel.traverse((o) => { if (o.isMesh) { o.material = lightUp(o.material, uT, 1.4); o.castShadow = false; } });
    eye.add(eyeModel);
  } else console.warn('Apocalia: no se encontró el modelo ojo.glb; el ojo vigilante no se muestra');
  // tres aros metálicos con luz violeta giran a su alrededor (como un giroscopio) y una columna de energía lo une a la plataforma
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x2a2640, metalness: 0.8, roughness: 0.35, emissive: 0x6a2cff, emissiveIntensity: 0.9 });
  const rings = [0, 1, 2].map((i) => { const g = new THREE.Group(); g.position.copy(eyeC); const t = new THREE.Mesh(new THREE.TorusGeometry(11 + i * 2.6, 0.32 + i * 0.05, 8, 72), ringMat); g.add(t); root.add(g); return g; });
  ticks.push((dt, t) => { rings[0].rotation.set(Math.PI / 2, t * 0.12, 0); rings[1].rotation.set(0.9, t * -0.09, t * 0.05); rings[2].rotation.set(-0.7, t * 0.07, 1.2); });
  beam(DAIS.x, DAIS.y, DAIS.z, 3.2, 28 - EYE_H * 0.5, COL.violet, 0.5);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: COL.purple, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.setScalar(EYE_H * 3.2); halo.position.copy(eyeC); root.add(halo);
  const irisGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: COL.red, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  irisGlow.scale.setScalar(EYE_H * 0.9); root.add(irisGlow);
  const eyeLight = new THREE.PointLight(COL.red, 0, 90, 1.4); root.add(eyeLight);
  const look = new THREE.Vector3(eyeC.x, eyeC.y - 20, eyeC.z + 60), want = new THREE.Vector3(), fwd = new THREE.Vector3();
  const qTo = new THREE.Quaternion(), mtx = new THREE.Matrix4();
  let watch = 0;
  ticks.push((dt, t, cam, player) => {
    const near = player && Math.hypot(player.x - eyeC.x, player.z - eyeC.z) < 78;
    if (near) want.set(player.x, player.y + 1.2, player.z); else { const a = t * 0.12; want.set(eyeC.x + Math.cos(a) * 80, eyeC.y - 28, eyeC.z + Math.sin(a) * 80); }
    watch += ((near ? 1 : 0) - watch) * Math.min(1, dt * 1.5);
    look.lerp(want, Math.min(1, dt * (near ? 2.6 : 0.6)));
    mtx.lookAt(look, eyeC, eye.up); qTo.setFromRotationMatrix(mtx);
    eye.quaternion.slerp(qTo, Math.min(1, dt * 4));
    fwd.set(0, 0, 1).applyQuaternion(eye.quaternion);
    irisGlow.position.copy(eyeC).addScaledVector(fwd, EYE_H * 0.5);
    irisGlow.material.opacity = 0.25 + 0.5 * watch + 0.08 * Math.sin(t * 6);
    eyeLight.position.copy(eyeC).addScaledVector(fwd, EYE_H * 0.9);
    eyeLight.intensity = 30 + 220 * watch;
    halo.material.opacity = 0.4 + 0.15 * Math.sin(t * 0.9) + 0.2 * watch;
  });

  /* ---------- 2. el HUEVO: santuario con faro violeta y sendero de balizas ---------- */
  beam(MESA.x, eggY, MESA.z, 2.4, 70, COL.violet, 0.45);
  const eggL = new THREE.PointLight(COL.violet, 9, 34, 1.6); eggL.position.set(MESA.x, eggY + 2, MESA.z); root.add(eggL);
  const lampM = new THREE.MeshBasicMaterial({ color: COL.violet, toneMapped: false }), lampB = new THREE.MeshStandardMaterial({ color: 0x24203a, metalness: 0.7, roughness: 0.4 });
  const postsAt = (pts, every, side, color) => {
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l;
      for (let d = (every - acc) % every; d < l; d += every) for (const s of [-1, 1]) {
        const x = ax + ux * d - uz * side * s, z = az + uz * d + ux * side * s;
        if (!onIsland(x, z, 0.08)) continue;
        const g = H(x, z), post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.5, 6), lampB); post.position.set(x, g + 0.75, z); root.add(post);
        const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mat); bulb.position.set(x, g + 1.75, z); root.add(bulb);
      }
      acc = (acc + l) % every;
    }
  };
  postsAt(ROADS.huevo.slice(1), 8, 4.6, COL.violet);                       // el sendero que sube al huevo
  postsAt(ROADS.nave, 9, 4.6, COL.cyan); postsAt(ROADS.refugio.slice(-3), 9, 4.6, COL.cyan);
  // anillos de luz del santuario
  for (const [r, c] of [[MESA.flat - 1.2, COL.violet], [4.6, COL.cyan]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.09, 6, 64), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); t.rotation.x = Math.PI / 2; t.position.set(MESA.x, MESA.y + 0.08, MESA.z); root.add(t); }

  /* ---------- 3. la NAVE: plaza con anillos de aterrizaje, balizas y faro cian ---------- */
  for (const [r, c, w] of [[11, COL.cyan, 0.12], [8.2, COL.violet, 0.09]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 72), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); t.rotation.x = Math.PI / 2; t.position.set(NAVEP.x, NAVEP.y + 0.1, NAVEP.z); root.add(t); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, x = NAVEP.x + Math.cos(a) * 12.6, z = NAVEP.z + Math.sin(a) * 12.6, g = H(x, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.2, 6), lampB); post.position.set(x, g + 0.6, z); root.add(post);
    const bulb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), new THREE.MeshBasicMaterial({ color: i % 2 ? COL.cyan : COL.violet, toneMapped: false })); bulb.position.set(x, g + 1.4, z); root.add(bulb);
  }
  beam(NAVEP.x, NAVEP.y, NAVEP.z + 14, 1.2, 46, COL.cyan, 0.32);
  const naveL = new THREE.PointLight(COL.cyan, 7, 34, 1.6); naveL.position.set(NAVEP.x, NAVEP.y + 8, NAVEP.z); root.add(naveL);

  /* ---------- 4. el ABISMO DE ENERGÍA ---------- */
  const abyssMat = abyssMaterial(uT, -8, 4);
  const abyss = new THREE.Mesh(new THREE.CircleGeometry(900, 64).rotateX(-Math.PI / 2), abyssMat);
  abyss.position.y = -72; abyss.renderOrder = -1; root.add(abyss);
  ticks.push(() => { if (scene.fog) abyssMat.uniforms.uFog.value.copy(scene.fog.color); });
  const under = new THREE.DirectionalLight(0xb070ff, 0.7); under.position.set(-8, -80, 4); under.target.position.set(-8, 0, 4);
  root.add(under, under.target);

  /* ---------- 5. restos flotantes y rascacielos derrumbados en el vacío ---------- */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x1c1a20, roughness: 0.95, metalness: 0.05, flatShading: true, emissive: 0x3a0a08, emissiveIntensity: 0.6 });
  const N_ROCK = 60, rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), rockMat, N_ROCK);
  const rockData = [], dm = new THREE.Object3D();
  for (let i = 0; i < N_ROCK; i++) { const a = rr(0, Math.PI * 2), d = rr(130, 300), s = rr(1, 7); rockData.push({ x: -8 + Math.cos(a) * d, z: 4 + Math.sin(a) * d, y: rr(-55, 30), s, sx: rr(0.6, 1.4), sy: rr(0.5, 1.2), rs: rr(-0.15, 0.15), ph: rr(0, 6.28), ry: rr(0, 6.28) }); }
  rocks.castShadow = false; rocks.frustumCulled = false; root.add(rocks);
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#2a2a32'; g.fillRect(0, 0, 64, 256);
    for (let y = 4; y < 256; y += 10) for (let x = 4; x < 64; x += 10) { const r = R.next(); g.fillStyle = r < 0.12 ? '#ff7a2a' : r < 0.2 ? '#ff3a24' : r < 0.25 ? '#6ab8ff' : '#15151a'; g.fillRect(x, y, 6, 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x8a8e98, map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.55 });
  const N_T = 14, towers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), towerMat, N_T);
  for (let i = 0; i < N_T; i++) {
    const a = (i / N_T) * Math.PI * 2 + rr(-0.15, 0.15), d = rr(150, 260), h = rr(40, 90), w = rr(8, 14);
    dm.position.set(-8 + Math.cos(a) * d, -72 + h * 0.35, 4 + Math.sin(a) * d); dm.rotation.set(rr(-0.35, 0.35), rr(0, 6.28), rr(-0.35, 0.35)); dm.scale.set(w, h, w * rr(0.7, 1.1)); dm.updateMatrix(); towers.setMatrixAt(i, dm.matrix);
  }
  towers.frustumCulled = false; root.add(towers);
  ticks.push((dt, t) => {
    for (let i = 0; i < N_ROCK; i++) { const r = rockData[i]; dm.position.set(r.x, r.y + Math.sin(t * 0.3 + r.ph) * 1.5, r.z); dm.rotation.set(t * r.rs, r.ry + t * r.rs * 0.7, 0); dm.scale.set(r.s * r.sx, r.s * r.sy, r.s); dm.updateMatrix(); rocks.setMatrixAt(i, dm.matrix); }
    rocks.instanceMatrix.needsUpdate = true;
  });

  /* ---------- 6. barrera de energía del borde ---------- */
  {
    const P = [];
    for (let k = 0; k < 180; k++) {
      const a = (k / 180) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      let r = 30; while (r < 160 && edgeAt(-4 + c * r * 1.15, s * r) > 0.02) r += 0.5;
      const x = -4 + c * r * 1.15, z = s * r;
      P.push([x, z, Math.max(H(x - c * 3, z - s * 3), 3)]);
    }
    const n = P.length, pos = [], uv = [], idx = []; let L = 0;
    for (let i = 0; i <= n; i++) {
      const p = P[i % n], q = P[(i + n - 1) % n];
      if (i) L += Math.hypot(p[0] - q[0], p[1] - q[1]);
      pos.push(p[0], p[2] - 1.2, p[1], p[0], p[2] + 3.4, p[1]); uv.push(L, 0, L, 1);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { uT },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uT; varying vec2 vUv;
        void main(){
          float v = vUv.y, fade = smoothstep(0., .25, v) * (1. - smoothstep(.55, 1., v));
          float hex = abs(sin(vUv.x * 1.6 + v * 6.) * sin(vUv.x * 0.9 - v * 5.));
          float scan = smoothstep(.9, 1., sin(vUv.x * 0.08 - uT * 1.4));
          vec3 c = mix(vec3(0.6, 0.3, 1.), vec3(0.25, 0.7, 1.), hex);
          gl_FragColor = vec4(c, fade * (0.16 + 0.22 * hex + 0.45 * scan));
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    });
    root.add(new THREE.Mesh(g, m));
  }

  /* ---------- 7. humo y brasas sobre los incendios ---------- */
  const sites = fire.map(([x, z]) => [x, H(x, z), z]);
  const NS = sites.length * 22, sp = new Float32Array(NS * 3), sd = new Float32Array(NS * 2);
  for (let i = 0; i < NS; i++) { const s = sites[i % sites.length]; sp.set([s[0] + rr(-2, 2), s[1], s[2] + rr(-2, 2)], i * 3); sd[i * 2] = rr(0, 1); sd[i * 2 + 1] = rr(0, 1); }
  const smoke = (size, color, add, speed, height, spread) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(sp, 3)); g.setAttribute('aD', new THREE.BufferAttribute(sd, 2));
    const m = new THREE.ShaderMaterial({
      uniforms: { uT, uC: { value: new THREE.Color(color) } },
      vertexShader: `uniform float uT; attribute vec2 aD; varying float vA;
        void main(){
          float k = fract(aD.x + uT * ${speed.toFixed(3)});
          vec3 p = position + vec3(sin(aD.y * 40. + k * 3.) * ${spread.toFixed(1)} * k + k * 4., k * ${height.toFixed(1)}, cos(aD.y * 33. + k * 2.) * ${spread.toFixed(1)} * k);
          vA = sin(k * 3.1416);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = ${size.toFixed(1)} * (0.6 + k) * 300. / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; gl_FragColor = vec4(uC, vA * (1. - r * 2.) * ${add ? '0.9' : '0.32'}); }`,
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const p = new THREE.Points(g, m); p.frustumCulled = false; root.add(p);
  };
  smoke(9, 0x3a3038, false, 0.05, 26, 3); smoke(0.5, COL.orange, true, 0.16, 14, 2);
  const lava = new THREE.PointLight(COL.orange, 22, 30, 2); lava.position.set(CRATER.x, H(CRATER.x, CRATER.z) + 3, CRATER.z); root.add(lava);
  ticks.push((dt, t) => { lava.intensity = 20 + 5 * Math.sin(t * 3.1) * Math.sin(t * 1.7); });
  // núcleo fundido del cráter: un disco que brilla
  const core = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false })); core.position.set(CRATER.x, H(CRATER.x, CRATER.z) + 0.06, CRATER.z); root.add(core);
  ticks.push((dt, t) => { core.material.color.setRGB(1, 0.42 + 0.12 * Math.sin(t * 2.2), 0.12); });

  /* ---------- 8. pilares tecnológicos junto al refugio (sin tocar su portal) ---------- */
  const pylonMat = new THREE.MeshStandardMaterial({ color: COL.metal, metalness: 0.75, roughness: 0.4 }), coreMat = new THREE.MeshBasicMaterial({ color: COL.blue });
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2, x = safe.x + Math.cos(a) * (safe.r + 3.5), z = safe.z + Math.sin(a) * (safe.r + 3.5), g = H(x, z);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 5, 6), pylonMat); p.position.set(x, g + 2.5, z); p.castShadow = true; root.add(p);
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), coreMat); c.position.set(x, g + 5.6, z); root.add(c);
    ticks.push((dt, t) => { c.rotation.y = t * 1.5 + i; c.position.y = g + 5.6 + Math.sin(t * 2 + i) * 0.15; });
    K.solid(x - 0.5, x + 0.5, g - 1, g + 5, z - 0.5, z + 0.5, 'static');
  }

  /* ---------- 9. red de seguridad: nadie se queda en el abismo ---------- */
  const lastGood = new THREE.Vector3(safe.x, safe.y + 0.5, safe.z);
  const voidFall = (why) => { const g = window.__g && window.__g.game; if (g && g.voidFall) g.voidFall(why, { ultimoSueloSeguro: [lastGood.x, lastGood.y, lastGood.z].map((n) => Math.round(n * 10) / 10) }); };
  let goodT = 0, overT = 0;
  ticks.push((dt, t, cam, player) => {
    if (!player || player.y > 45) return; // (arena del jefe, a 60 m)
    goodT -= dt;   // (isla o formación rocosa: lo que no es abismo)
    if (player.y > -20 && H(player.x, player.z) > -30 && Math.abs(player.y - H(player.x, player.z)) < 0.8 && edgeAt(player.x, player.z) > 0.05) { if (goodT <= 0) { lastGood.copy(player); goodT = 0.5; } }
    else if (player.y < -14 && H(player.x, player.z) < -30) { voidFall('Apocalia: cayendo al abismo (y < -14)'); return; }
    // sobre el abismo o bajo las rocas lejanas, fuera de la isla, más de 2,2 s sin estar en el aire por encima: ya no hay vuelta atrás
    // (caída al vacío: derrota). Volando o planeando por encima del abismo (y > 2) no cuenta.
    const drv = window.__g && window.__g.game && window.__g.game.vehicles && window.__g.game.vehicles.driving;
    const lost = ((H(player.x, player.z) < -30 || edgeAt(player.x, player.z) < -0.08) && player.y < 2 && !drv) || player.y < -8;
    if (lost && player.y < 60) overT += dt; else overT = Math.max(0, overT - dt * 2);
    if (overT > 2.2) { voidFall('Apocalia: fuera de la isla o bajo el suelo (H=' + H(player.x, player.z).toFixed(1) + ', borde=' + edgeAt(player.x, player.z).toFixed(2) + ')'); overT = 0; }
  });

  return { root, eye, tick(dt, t, cam, player) { uT.value = t; for (const f of ticks) f(dt, t, cam, player); } };
}
