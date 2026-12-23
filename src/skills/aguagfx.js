/* AGUA DE NILO (Blink + Onda Hidráulica, doble clic) — solo el aspecto. La captura, los daños y los tiempos siguen
   en skills/especiales.js. Todo se dibuja con una misma pieza: un CHORRO VIVO (tubo de agua que sigue un camino que
   cambia en cada fotograma), usado para las corrientes alrededor de Nilo, la corriente dirigida al enemigo, el vórtice
   que lo envuelve y las corrientes que circulan por la superficie de la burbuja. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.min(1, Math.max(0, v));
const suave = (v) => { v = sat(v); return v * v * (3 - 2 * v); };
const lerp = (a, b, t) => a + (b - a) * t;
const MOVIL = () => navigator.maxTouchPoints > 0;

const VERT = 'attribute float alfa; varying float vA; varying vec2 vU; varying vec3 vN; varying vec3 vV; void main(){ vA = alfa; vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }';
const FRAG = `uniform float uT; uniform float uA; varying float vA; varying vec2 vU; varying vec3 vN; varying vec3 vV;
  void main(){
    float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
    float v = sin(vU.x * 34.0 - uT * 16.0 + vU.y * 12.566) * 0.5 + 0.5;
    float w = sin(vU.x * 13.0 - uT * 9.0 - vU.y * 6.283) * 0.5 + 0.5;
    float espuma = pow(v * w, 3.0);
    vec3 col = mix(vec3(0.0, 0.36, 0.72), vec3(0.16, 0.86, 0.92), f + 0.35 * w);
    col = mix(col, vec3(0.93, 1.0, 1.0), clamp(espuma * 1.5 + pow(f, 3.0), 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(0.34 + f * 0.55 + espuma * 0.6, 0.0, 1.0) * vA * uA);
  }`;

// CHORRO VIVO: tubo de N tramos; `actualiza(camino, radio, t)` lo reconstruye; camino(u, out) da el punto u∈[0,1]
export function chorro(scene, n = 40, lados = 6) {
  const geo = new THREE.BufferGeometry(), V = (n + 1) * (lados + 1);
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uv = new Float32Array(V * 2), alfa = new Float32Array(V), idx = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= lados; j++) uv.set([i / n, j / lados], (i * (lados + 1) + j) * 2);
  for (let i = 0; i < n; i++) for (let j = 0; j < lados; j++) { const a = i * (lados + 1) + j, b = a + lados + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  geo.setIndex(idx);
  for (const [nombre, arr, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['alfa', alfa, 1]]) geo.setAttribute(nombre, new THREE.BufferAttribute(arr, k));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 1 } }, vertexShader: VERT, fragmentShader: FRAG });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 8; scene.add(mesh);
  const P = Array.from({ length: n + 1 }, () => new THREE.Vector3()), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  return {
    mesh,
    actualiza(camino, radio, t, opacidad = 1) {
      for (let i = 0; i <= n; i++) camino(i / n, P[i]);
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        T.subVectors(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]).normalize();
        A.crossVectors(T, Math.abs(T.y) > 0.95 ? X : arriba).normalize(); B.crossVectors(T, A);
        const punta = Math.pow(Math.sin(Math.PI * sat(u * 0.96 + 0.02)), 0.6);
        const r = radio * punta * (1 + 0.28 * Math.sin(u * 23 - t * 14) + 0.12 * Math.sin(u * 51 - t * 27)); // el agua palpita
        for (let j = 0; j <= lados; j++) {
          const a = (j / lados) * TAU, c = Math.cos(a), s = Math.sin(a), k = i * (lados + 1) + j;
          const nx = A.x * c + B.x * s, ny = A.y * c + B.y * s, nz = A.z * c + B.z * s;
          pos[k * 3] = P[i].x + nx * r; pos[k * 3 + 1] = P[i].y + ny * r; pos[k * 3 + 2] = P[i].z + nz * r;
          nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
          alfa[k] = punta;
        }
      }
      for (const k of ['position', 'normal', 'alfa']) geo.attributes[k].needsUpdate = true;
      mat.uniforms.uT.value = t; mat.uniforms.uA.value = opacidad;
    },
    quitar() { scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

// GOTAS y burbujitas: esferas pequeñas y brillantes; `coloca(i, obj)` fija posición y tamaño de cada una
export function gotas(scene, n, color = 0x9ff0ff, opacidad = 0.7) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.1, emissive: 0x0a7fa8, emissiveIntensity: 0.55, transparent: true, opacity: opacidad, depthWrite: false });
  const m = new THREE.InstancedMesh(geo, mat, n), o = new THREE.Object3D();
  m.frustumCulled = false; m.renderOrder = 8; scene.add(m);
  return {
    n,
    actualiza(coloca) { for (let i = 0; i < n; i++) { o.scale.set(1, 1, 1); o.position.set(0, -99, 0); coloca(i, o); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.instanceMatrix.needsUpdate = true; },
    quitar() { scene.remove(m); geo.dispose(); mat.dispose(); m.dispose(); },
  };
}

/* ---------- 1. NILO concentra el agua y la dirige hacia cada enemigo ----------
   `blancos`: [{ t, llega }] (segundos en que la onda lo alcanza, es decir, cuando empieza la captura) */
export function corrientesNilo(skill, c, blancos, dur) {
  const scene = skill.g.scene, p = skill.p, H = p.H;
  const movil = MOVIL(), seg = movil ? 26 : 44;
  const aros = [0, 1, 2].map((i) => ({ ch: chorro(scene, seg), i }));
  const flujos = blancos.map((b) => ({ ...b, hebras: [0, 1].map(() => chorro(scene, seg)), fase: rnd(0, TAU) }));
  const nG = movil ? 40 : 80, G = gotas(scene, nG);
  const semillas = Array.from({ length: nG }, () => ({ a: rnd(0, TAU), r: rnd(0.6, 2.1), y: rnd(0.1, H * 1.6), v: rnd(1.5, 3.5), s: rnd(0.018, 0.055), d: rnd(0, 0.25) }));
  const mano = new THREE.Vector3(), fin = new THREE.Vector3(), ctrl = new THREE.Vector3(), lat = new THREE.Vector3(), tg = new THREE.Vector3();
  let fuera = false;
  const quitar = () => { if (fuera) return; fuera = true; aros.forEach((a) => a.ch.quitar()); flujos.forEach((f) => f.hebras.forEach((h) => h.quitar())); G.quitar(); };
  let t = 0;
  skill.combat.linger({
    life: dur,
    update(dt) {
      t += dt;
      const entra = suave(t / 0.22), sale = 1 - suave((t - (dur - 0.45)) / 0.45);
      // aros de agua que giran alrededor de su cuerpo, en tres planos inclinados
      for (const { ch, i } of aros) {
        const giro = t * (7 - i * 1.3) * (i === 1 ? -1 : 1) + i * 2.1, R = (0.55 + i * 0.22) * H * 0.62 * (0.5 + 0.5 * entra);
        const alto = c.y + H * (0.28 + i * 0.27) * entra + 0.1, incl = [0.35, -0.5, 0.22][i];
        ch.actualiza((u, out) => { const a = giro + u * TAU * 0.82; out.set(c.x + Math.cos(a) * R, alto + Math.sin(a) * R * incl, c.z + Math.sin(a) * R); }, 0.095 * entra * sale + 0.001, t, entra * sale);
      }
      // corriente dirigida: dos hebras trenzadas que serpentean por el aire y buscan al enemigo (no un chorro recto)
      mano.set(c.x + Math.sin(p.facing) * H * 0.45, c.y + H * 0.62, c.z + Math.cos(p.facing) * H * 0.45);
      for (const f of flujos) {
        const t0 = 0.08, cabeza = Math.pow(sat((t - t0) / Math.max(0.12, f.llega - t0)), 1.5);
        const cola = suave((t - f.llega) / 0.4);
        fin.set(f.t.pos.x, f.t.pos.y + (f.t.liftY || 0) + (f.t.heavy ? f.t.S.height * 0.45 : 0.8), f.t.pos.z);
        lat.set(-(fin.z - mano.z), 0, fin.x - mano.x).normalize();
        ctrl.lerpVectors(mano, fin, 0.45); ctrl.y += 2.1 + Math.sin(f.fase) * 0.4; ctrl.addScaledVector(lat, Math.sin(f.fase + t * 2.2) * 1.5);
        f.hebras.forEach((h, k) => {
          const ver = cabeza > 0.01 && cola < 0.99;
          h.mesh.visible = ver;
          if (!ver) return;
          h.actualiza((u, out) => {
            const s = lerp(cola * cabeza, cabeza, u), m = 1 - s;
            out.set(mano.x * m * m + ctrl.x * 2 * m * s + fin.x * s * s, mano.y * m * m + ctrl.y * 2 * m * s + fin.y * s * s, mano.z * m * m + ctrl.z * 2 * m * s + fin.z * s * s);
            const a = s * 17 - t * 11 + k * Math.PI, amp = 0.26 * Math.sin(Math.PI * s);
            out.addScaledVector(lat, Math.cos(a) * amp); out.y += Math.sin(a) * amp;
          }, 0.14, t, 1 - cola * 0.5);
        });
      }
      // gotas suspendidas que orbitan y suben, y luego caen
      G.actualiza((i, o) => {
        const s = semillas[i], k = sat((t - s.d) / 0.3);
        if (k <= 0) return;
        const a = s.a + t * s.v, R = s.r * (1.25 - 0.35 * suave(t / 0.5));
        o.position.set(c.x + Math.cos(a) * R, c.y + s.y * suave(k) + Math.sin(t * 3 + i) * 0.08 - Math.max(0, t - (dur - 0.4)) * 3, c.z + Math.sin(a) * R);
        o.scale.setScalar(s.s * k * sale + 1e-4);
      });
      if (t < 0.5 && Math.random() < dt * 30) skill.g.fx.sparkle(c.x + rnd(-1.2, 1.2), c.y + rnd(0.2, H * 1.3), c.z + rnd(-1.2, 1.2), Math.random() < 0.5 ? 0x7ff0ff : 0xffffff, 1.2);
    },
    end: quitar,
  });
}

/* ---------- la superficie de la esfera: agua transparente con ondas, cáusticas, reflejos y el destello del sellado ---------- */
export const ESFERA = new THREE.SphereGeometry(1, 48, 32);
export function pielAgua() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uA: { value: 1 }, uSello: { value: 0 }, uRompe: { value: 0 }, uOla: { value: 1 }, uLat: { value: 0 } },
    vertexShader: `uniform float uT; uniform float uOla; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float o = sin(uT*4.2 + position.y*7.0 + position.x*3.0)*0.030 + sin(uT*6.3 + position.x*9.0 - position.z*5.0)*0.020 + sin(uT*3.1 + position.z*11.0)*0.018;
        vec3 p = position * (1.0 + o * uOla);
        vec4 mv = modelViewMatrix * vec4(p,1.0); vN = normalize(normalMatrix * (normal + position.yzx * o * uOla * 3.0)); vV = -mv.xyz; vP = position; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uSello; uniform float uRompe; uniform float uLat; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      float red(vec3 p, float t){ vec3 q = p*4.2 + vec3(sin(p.y*5.0+t*1.3), sin(p.z*4.0-t*1.1), sin(p.x*6.0+t*0.9))*0.9;
        float v = abs(sin(q.x+t*0.7) + sin(q.y*1.3-t) + sin(q.z*0.9+t*0.5)); return pow(1.0 - clamp(v*0.9, 0.0, 1.0), 4.0); }
      void main(){
        vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
        float f = pow(1.0 - abs(dot(n, v)), 2.2);
        float c = red(vP, uT) + 0.6 * red(vP.zxy * 1.7, -uT * 1.2);
        vec3 r = reflect(-v, n);
        float cielo = smoothstep(-0.2, 0.9, r.y);
        float brillo = pow(max(dot(r, normalize(vec3(-0.5, 0.65, 0.55))), 0.0), 60.0) + 0.6 * pow(max(dot(r, normalize(vec3(0.7, 0.2, 0.6))), 0.0), 30.0);
        vec3 col = mix(vec3(0.0, 0.30, 0.62), vec3(0.10, 0.80, 0.86), 0.5 + 0.5 * vP.y);
        col = mix(col, vec3(0.75, 0.97, 1.0), cielo * f) + c * vec3(0.55, 0.95, 1.0) + brillo * 1.6;
        float linea = abs(sin(vP.x*9.0 + sin(vP.y*13.0)*1.4) + sin(vP.z*11.0 + sin(vP.x*7.0)*1.6));
        float grieta = uRompe * (1.0 - smoothstep(0.0, 0.16, linea));
        col += grieta * vec3(1.2, 1.4, 1.6) + uSello * vec3(0.7, 0.95, 1.0) * (0.35 + f);
        // reflejo ancho que se desliza por la superficie y luz del latido
        float banda = pow(max(0.0, sin(dot(vP, vec3(0.6, 1.0, 0.35)) * 3.2 - uT * 3.0)), 14.0);
        col += banda * vec3(0.55, 0.85, 0.95) + uLat * vec3(0.25, 0.55, 0.7) * (0.3 + f);
        float a = 0.035 + f * 0.62 + c * 0.34 + brillo + grieta + uSello * (0.12 + 0.5 * f) + banda * 0.22 + uLat * (0.05 + 0.25 * f);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uA);
      }`,
  });
  mat.side = THREE.DoubleSide;
  return mat;
}

/* ---------- 2-4. VÓRTICE, burbuja, sellado y rotura de un enemigo ----------
   `fuerte`: jefes de soldados y de zona (más corrientes, más burbujas y un sellado más potente).
   actualiza(dt, { x, y (suelo del enemigo), z, cy (centro de la burbuja), edad, total }) · quitar() */
export function prisionAgua(skill, R, alto, fuerte) {
  const scene = skill.g.scene, fx = skill.g.fx, vfx = skill.vfx, movil = MOVIL();
  const grupo = new THREE.Group(); scene.add(grupo);
  const piel = pielAgua(), esfera = new THREE.Mesh(ESFERA, piel); esfera.renderOrder = 9; grupo.add(esfera);
  // en PC, además, una lámina que REFRACTA de verdad lo que hay dentro y detrás (en móvil sería demasiado caro)
  let lente = null;
  if (!movil) {
    lente = new THREE.Mesh(ESFERA, new THREE.MeshPhysicalMaterial({ color: 0xe4fdff, transmission: 1, thickness: 0.45, ior: 1.17, roughness: 0.04, metalness: 0, attenuationColor: 0x57d8f0, attenuationDistance: 7, envMapIntensity: 0.4, depthWrite: false }));
    lente.scale.setScalar(0.975); grupo.add(lente);
  }
  const seg = movil ? 24 : 40;
  const vortice = Array.from({ length: fuerte ? 5 : 3 }, () => chorro(scene, seg));
  const surcos = Array.from({ length: fuerte ? 4 : 2 }, (_, i) => ({ ch: chorro(scene, seg, 5), eje: new THREE.Vector3(rnd(-1, 1), rnd(0.2, 1), rnd(-1, 1)).normalize(), v: rnd(2.2, 3.6) * (i % 2 ? -1 : 1), f: rnd(0, TAU) }));
  const sellos = Array.from({ length: fuerte ? 2 : 1 }, () => chorro(scene, seg, 5));
  const nG = (fuerte ? 60 : 34) * (movil ? 0.6 : 1) | 0, G = gotas(scene, nG), nB = movil ? 26 : 52, B = gotas(scene, nB, 0xffffff, 0.75);
  const semillas = Array.from({ length: nG }, () => ({ a: rnd(0, TAU), r: rnd(0.9, 1.8), y: rnd(0, 1.2), v: rnd(3, 6), s: rnd(0.018, 0.055) }));
  const burbujas = Array.from({ length: nB }, () => ({ a: rnd(0, TAU), r: Math.sqrt(Math.random()) * 0.82, y: rnd(0, 1), v: rnd(0.25, 0.6), s: rnd(0.012, 0.055) }));
  const u1 = new THREE.Vector3(), u2 = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let sellado = false, fuera = false;
  return {
    actualiza(dt, { x, y, z, cy, edad, total }) {
      const cierra = suave((edad - 0.15) / 0.45);             // la corriente se concentra en esfera
      const rompe = suave((edad - (total - 0.7)) / 0.6);
      const sello = edad > 0.6 ? Math.max(0, 1 - (edad - 0.6) / 0.45) : 0;
      grupo.position.set(x, cy, z);
      const late = 1 + 0.02 * Math.sin(edad * 5) - 0.09 * sello * Math.sin((edad - 0.6) * 22); // el sellado la aprieta y rebota
      grupo.scale.setScalar(Math.max(0.001, R * (0.25 + 0.75 * cierra) * late * (1 + rompe * 0.06)));
      piel.uniforms.uT.value = edad; piel.uniforms.uA.value = suave((edad - 0.12) / 0.3) * (fuerte ? 0.75 : 1); // burbuja grande: más clara, para que se vea bien al jefe
      piel.uniforms.uSello.value = sello * (fuerte ? 1.3 : 0.9); piel.uniforms.uRompe.value = rompe; piel.uniforms.uOla.value = 2.2 - 1.4 * suave((edad - 0.6) / 0.5) + rompe * 2;
      // LATIDO mientras retiene, y gelatina al cerrarse: se estira y encoge hasta asentarse
      const latido = edad > 1.1 && rompe < 0.05 ? Math.pow(Math.max(0, Math.sin((edad - 1.1) * 7.5)), 10) : 0;
      piel.uniforms.uLat.value = latido;
      const gel = edad > 0.45 ? Math.sin((edad - 0.45) * 15) * Math.exp(-(edad - 0.45) * 3.2) * 0.2 : 0;
      const aprieta = 1 - 0.2 * suave((edad - (total - 0.24)) / 0.22); // justo antes de reventar se comprime
      const radio = grupo.scale.x * (1 + 0.055 * latido) * aprieta;
      grupo.scale.set(radio * (1 - gel * 0.6), radio * (1 + gel), radio * (1 - gel * 0.6));
      if (lente) lente.visible = cierra > 0.6;
      // VÓRTICE: corrientes que suben en espiral desde el suelo, lo envuelven y se funden con la esfera
      const vida = 1 - suave((edad - 0.55) / 0.4);
      vortice.forEach((ch, i) => {
        ch.mesh.visible = vida > 0.01;
        if (!ch.mesh.visible) return;
        const fase = (i / vortice.length) * TAU, sube = suave(edad / 0.4);
        ch.actualiza((u, out) => {
          const h = u * sube, ancho = R * (1.55 - 0.45 * h - 0.55 * cierra * Math.sin(Math.PI * h) * 0.3) * (1 - 0.25 * cierra);
          const a = fase + h * (fuerte ? 8.5 : 7) - edad * (fuerte ? 13 : 11);
          out.set(x + Math.cos(a) * ancho, lerp(y + 0.05, cy + R * 0.95, h), z + Math.sin(a) * ancho);
        }, (fuerte ? 0.16 : 0.11) * Math.max(0.6, R) * vida, edad, vida);
      });
      // corrientes que circulan por la superficie
      for (const s of surcos) {
        u1.crossVectors(s.eje, Y).normalize(); u2.crossVectors(s.eje, u1);
        const k = suave((edad - 0.5) / 0.35) * (1 - rompe);
        s.ch.mesh.visible = k > 0.01;
        if (!s.ch.mesh.visible) continue;
        const giro = s.f + edad * s.v, rr = grupo.scale.x * 1.025;
        s.ch.actualiza((u, out) => { const a = giro + u * 3.6, w = 1 + 0.035 * Math.sin(u * 19 + edad * 8); out.set(x, cy, z).addScaledVector(u1, Math.cos(a) * rr * w).addScaledVector(u2, Math.sin(a) * rr * w); }, 0.05 * Math.max(0.7, R) * k, edad, 0.9 * k);
      }
      // SELLADO: un anillo de agua que se cierra de golpe alrededor de la esfera
      sellos.forEach((ch, i) => {
        const k = sat((edad - 0.42 - i * 0.1) / 0.28);
        ch.mesh.visible = k > 0 && k < 1;
        if (!ch.mesh.visible) return;
        const rr = R * lerp(2.3, 1.0, k * k), yy = cy + (i ? R * 0.55 * (1 - k) : 0);
        ch.actualiza((u, out) => { const a = u * TAU * 0.98 + edad * 9; out.set(x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr); }, (fuerte ? 0.13 : 0.08) * Math.max(0.7, R) * (0.4 + k), edad, 1);
      });
      if (!sellado && edad >= 0.7) {
        sellado = true;
        vfx.ring(x, null, z, { r0: R * 2.4, r1: R * 0.6, dur: 0.3, color: 0x9af4ff, opacity: 0.8 });
        if (fuerte) { vfx.ring(x, null, z, { r0: 0.4, r1: R * 3.4, dur: 0.55, color: 0xffffff, opacity: 0.7 }); fx.splash(x, cy - R, z, 30, 1.6); skill.shake(0.18); }
        for (let i = 0; i < (fuerte ? 26 : 12); i++) { const a = rnd(0, TAU), e = rnd(-1, 1), rr = Math.sqrt(1 - e * e) * R; fx.sparkle(x + Math.cos(a) * rr, cy + e * R, z + Math.sin(a) * rr, i % 2 ? 0x8af4ff : 0xffffff, 1.6); }
      }
      // gotas arrastradas por el remolino, que acaban orbitando la prisión
      G.actualiza((i, o) => {
        const s = semillas[i], k = suave(edad / 0.45);
        const a = s.a + edad * s.v * (1.6 - cierra), rr = R * lerp(s.r * 1.5, 1.14 + 0.22 * s.r, k);
        o.position.set(x + Math.cos(a) * rr, lerp(y + 0.1, cy + (s.y - 0.6) * R * 1.7, k) + Math.sin(edad * 4 + i) * 0.06, z + Math.sin(a) * rr);
        o.scale.setScalar(s.s * (1 - rompe) + 1e-4);
      });
      // burbujitas que suben por dentro
      B.actualiza((i, o) => {
        if (cierra < 0.5) return;
        const s = burbujas[i], h = ((s.y + edad * s.v) % 1) * 2 - 1, rr = Math.sqrt(Math.max(0, 1 - h * h)) * s.r * R;
        o.position.set(x + Math.cos(s.a + edad) * rr, cy + h * R * 0.9, z + Math.sin(s.a + edad) * rr);
        o.scale.setScalar(s.s * Math.max(0.8, R) * (1 - rompe) + 1e-4);
      });
    },
    quitar() {
      if (fuera) return; fuera = true;
      scene.remove(grupo); piel.dispose(); if (lente) lente.material.dispose();
      vortice.forEach((c) => c.quitar()); surcos.forEach((s) => s.ch.quitar()); sellos.forEach((c) => c.quitar()); G.quitar(); B.quitar();
    },
  };
}

/* ---------- EL ESTALLIDO: corona de agua que salta, gotas que caen y un charco que se va secando ---------- */
export function reventon(skill, x, y, suelo, z, R, fuerte) {
  const scene = skill.g.scene, grupo = skill.vfx.group;
  const n = MOVIL() ? 50 : 100, G = gotas(scene, n, 0x35c4f5, 0.72);
  const P = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + rnd(-0.15, 0.15), corona = i % 2 === 0;
    return { x: x + Math.cos(a) * R * 0.7, y: y + rnd(-0.5, 0.5) * R, z: z + Math.sin(a) * R * 0.7, vx: Math.cos(a) * rnd(2.5, corona ? 4 : 7), vy: corona ? rnd(5, 8) : rnd(0.5, 4), vz: Math.sin(a) * rnd(2.5, corona ? 4 : 7), s: rnd(0.018, fuerte ? 0.075 : 0.055) };
  });
  const mat = new THREE.MeshStandardMaterial({ color: 0x2fb6ee, emissive: 0x08557f, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0, depthWrite: false });
  const geo = new THREE.CircleGeometry(1, 36), P0 = geo.attributes.position;
  for (let i = 1; i < P0.count; i++) { const k = 1 + 0.07 * Math.sin((i / 36) * TAU * 3) + 0.04 * Math.sin((i / 36) * TAU * 5); P0.setXY(i, P0.getX(i) * k, P0.getY(i) * k); }
  const charco = new THREE.Mesh(geo, mat); charco.rotation.x = -Math.PI / 2; charco.position.set(x, suelo + 0.04, z); grupo.add(charco);
  const vida = 2.6;
  let t = 0;
  skill.linger({
    life: vida,
    update: (dt) => {
      t += dt;
      charco.scale.setScalar(R * (0.4 + 1.3 * suave(t / 0.3)));
      mat.opacity = 0.62 * suave(t / 0.12) * sat((vida - t) / 1.4);
      G.actualiza((i, o) => {
        const q = P[i], py = q.y + q.vy * t - 9 * t * t, cae = py <= suelo + 0.05;
        o.position.set(q.x + q.vx * t * (cae ? 0.8 : 1), cae ? suelo + 0.05 : py, q.z + q.vz * t * (cae ? 0.8 : 1));
        const s = q.s * sat((1.3 - t) / 0.6);
        o.scale.set(s, s * (cae ? 0.25 : 1.9), s).addScalar(1e-4);
      });
    },
    end: () => { G.quitar(); grupo.remove(charco); geo.dispose(); mat.dispose(); },
  });
}
