import * as THREE from 'three';
import { Nube, guijarro } from './nube.js';
import { Cinta } from './dona_vfx.js';

/* ======================================================================
   ESCUDOS POR HÉROE (solo dibujo: la protección, su duración y los daños no cambian).
   · Escudo propio para quienes no tenían uno (Jaglion, Kairo, Bada): roca orbitando, membrana de magma, velo de arena.
   · golpeEscudo(): cada héroe responde al golpe con su materia, desde el lado por el que llega.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.max(0, Math.min(1, v));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// colores de cada héroe: materia (c0, c1, c2) y filo de la onda
const P = {
  jago: { c0: 0xd8cdb0, c1: 0x9a8866, c2: 0x4a3e2c, filo: 0x8aff7a, add: false, grav: 7 },
  kairo: { c0: 0xfff0a0, c1: 0xff7a18, c2: 0x8a1400, filo: 0xffa030, add: true, grav: 3 },
  halley: { c0: 0xf4dcb0, c1: 0xd0806a, c2: 0x7a4a9a, filo: 0xffd8b0, add: false, grav: 4 },
  nilo: { c0: 0xf0fdff, c1: 0x5ac8ff, c2: 0x0a4f96, filo: 0xbfeaff, add: true, grav: 8 },
  kyra: { c0: 0xffd25a, c1: 0xe8661a, c2: 0x7a2410, filo: 0xffb040, add: false, grav: 3 },
  lira: { c0: 0xe0d0ff, c1: 0x8a3ad8, c2: 0x1a0c2a, filo: 0xb47aff, add: false, grav: -1 },
  ambar: { c0: 0xfff4b0, c1: 0xffc61f, c2: 0x16408a, filo: 0x7ab8ff, add: true, grav: 2 },
  voya: { c0: 0xffffff, c1: 0x6a9cff, c2: 0x3a1c90, filo: 0x9ad0ff, add: true, grav: -2 },
};

/* ---------------- golpe contra el escudo ---------------- */
export function golpeEscudo(g, id, from) {
  const C = P[id] || P.voya, p = g.player.pos, H = g.player.H;
  let dx = from ? from.x - p.x : Math.sin(g.player.facing), dz = from ? from.z - p.z : Math.cos(g.player.facing);
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const R = H * 0.72, yc = p.y + H * 0.55, a0 = Math.atan2(dz, dx);
  const group = new THREE.Group(); group.userData.temp = true;
  const chorro = new Nube(70, { c0: C.c0, c1: C.c1, c2: C.c2, op: 0.95, add: C.add });
  // tres frentes de onda curvos sobre la superficie del escudo, que se abren desde el punto de impacto
  const ondas = [-0.45, 0, 0.45].map((h) => ({ h, c: new Cinta(24, { c0: C.c2, c1: C.filo, add: C.add, op: 1 }) }));
  group.add(chorro.points, ...ondas.map((o) => o.c.mesh));
  const hx = p.x + dx * R, hz = p.z + dz * R;
  for (let i = 0; i < 62; i++) {
    const s = rnd(1.5, 6), a = a0 + rnd(-1.2, 1.2);
    chorro.emit(hx + rnd(-0.2, 0.2), yc + rnd(-0.3, 0.3), hz + rnd(-0.2, 0.2), Math.cos(a) * s, rnd(-1, 3.5), Math.sin(a) * s, rnd(0.35, 0.75), rnd(0.3, 0.6), 0.1);
  }
  let t = 0;
  g.vfx.add(group, 0.5, (_it, dt) => {
    t += dt; const k = sat(t / 0.5);
    for (const o of ondas) {
      const abre = 0.25 + 1.5 * Math.sqrt(k), alto = yc + o.h * H * (0.5 + 0.6 * k), r = R * (1 + 0.12 * k) * (o.h ? 0.88 : 1);
      o.c.trazar((u, q) => { const a = a0 + (u - 0.45) * 2 * abre; q.set(p.x + Math.cos(a) * r, alto + Math.sin(u * Math.PI) * 0.12, p.z + Math.sin(a) * r); }, H * (o.h ? 0.14 : 0.26), g.camera);
      o.c.mat.uniforms.uT.value = t * 2; o.c.mat.uniforms.uA.value = 1 - k * k;
    }
    chorro.update(dt, { grav: C.grav, drag: 2 });
  });
}

/* ---------------- membrana irregular (magma o velo de arena): solo se ve en el filo y en sus vetas ---------------- */
function membrana(c0, c1, c2, modo) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: 0 }, uM: { value: modo }, c0: { value: new THREE.Color(c0) }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } },
    vertexShader: `uniform float uT; uniform float uHit; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 n = normalize(position);
        float o = sin(n.x * 5.0 + uT * 2.3) * sin(n.y * 6.0 - uT * 3.1) * sin(n.z * 5.0 + uT * 1.7);
        vec3 p = n * (1.0 + o * 0.07 + uHit * 0.06 * sin(n.y * 22.0 - uT * 30.0));
        vP = n; vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * n); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uHit; uniform float uM; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float borde = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec3 q = uM < 0.5 ? vP * 3.2 + vec3(0.0, -uT * 0.9, 0.0)                          // magma: grietas que suben
                          : vec3(vP.x * 2.0, vP.y * 9.0 + sin(vP.x * 3.0 + uT), vP.z * 2.0) + vec3(uT * 1.4, 0.0, -uT); // arena: estratos que giran
        float n = n3(q) * 0.65 + n3(q * 2.7) * 0.35;
        float veta = uM < 0.5 ? pow(1.0 - abs(n * 2.0 - 1.0), 9.0) : smoothstep(0.52, 0.8, n);
        vec3 col = mix(c2, c1, clamp(borde + veta, 0.0, 1.0));
        col = mix(col, c0, clamp(veta * veta + uHit, 0.0, 1.0));
        float a = (borde * 0.75 + veta * (uM < 0.5 ? 0.85 : 0.5) + uHit * 0.25) * uA * smoothstep(-1.0, -0.55, vP.y);
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat);
  m.renderOrder = 6; m.frustumCulled = false;
  return { mesh: m, mat };
}

/* ---------------- los tres escudos ---------------- */
function roca(g) {
  const geos = [guijarro(2), guijarro(9)];
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.95, flatShading: true, emissive: 0x141008 });
  const veta = new THREE.MeshStandardMaterial({ color: 0x3a5a30, roughness: 0.35, flatShading: true, emissive: 0x3acc50, emissiveIntensity: 1.1 });
  const piedras = Array.from({ length: 34 }, (_, i) => {
    const m = new THREE.Mesh(geos[i % 2], i % 7 === 0 ? veta : mat);
    m.userData = { a: i * 2.39996, y: ((i * 0.618) % 1), s: rnd(0.05, 0.12) * (i % 5 ? 1 : 1.7), v: rnd(1.1, 1.9) * (i % 3 ? 1 : -1), r: rnd(0.66, 0.9) };
    m.castShadow = true;
    return m;
  });
  const polvo = new Nube(70, { c0: 0xd8cdb0, c1: 0x9a8866, c2: 0x5a4e3a, op: 0.6 });
  let ac = 0;
  return {
    piezas: [...piedras, polvo.points],
    tick(dt, t, a, golpe) {
      const p = g.player.pos, H = g.player.H;
      for (const m of piedras) {
        const d = m.userData, ang = d.a + t * d.v, R = H * d.r * (0.45 + 0.55 * a + 0.35 * golpe);
        m.position.set(p.x + Math.cos(ang) * R, p.y + H * (0.06 + d.y * 0.95) * a + Math.sin(t * 3 + d.a) * 0.08, p.z + Math.sin(ang) * R);
        m.rotation.set(t * d.v + d.a, d.a, t * 0.7);
        m.scale.setScalar(d.s * H * 0.62 * a);
      }
      ac += dt * 24 * a;
      for (; ac >= 1; ac--) { const an = rnd(0, TAU), R = H * rnd(0.4, 0.85); polvo.emit(p.x + Math.cos(an) * R, p.y + 0.08, p.z + Math.sin(an) * R, -Math.sin(an) * 1.6, rnd(0.1, 0.8), Math.cos(an) * 1.6, rnd(0.5, 1), 0.25, 0.8); }
      polvo.update(dt, { drag: 1 });
    },
    fin() { for (const x of geos) x.dispose(); mat.dispose(); veta.dispose(); polvo.dispose(); },
  };
}

function magma(g) {
  const M = membrana(0xfff2b0, 0xff6a10, 0x5a0800, 0);
  const brasas = new Nube(90, { c0: 0xfff0a0, c1: 0xff7a18, c2: 0x8a1400, op: 0.95, add: true, maxPx: 60 });
  let ac = 0;
  return {
    piezas: [M.mesh, brasas.points],
    tick(dt, t, a, golpe) {
      const p = g.player.pos, H = g.player.H, s = 0.5 + 0.5 * a;
      M.mesh.position.set(p.x, p.y + H * 0.52, p.z);
      M.mesh.scale.set(H * 0.66 * s, H * 0.72 * s, H * 0.66 * s);
      M.mat.uniforms.uT.value = t; M.mat.uniforms.uA.value = a; M.mat.uniforms.uHit.value = golpe;
      ac += dt * 30 * a;
      for (; ac >= 1; ac--) { const an = rnd(0, TAU), R = H * rnd(0.45, 0.75); brasas.emit(p.x + Math.cos(an) * R, p.y + rnd(0.05, H * 0.6), p.z + Math.sin(an) * R, -Math.sin(an) * 0.8, rnd(0.8, 2.4), Math.cos(an) * 0.8, rnd(0.5, 1.1), 0.16, 0.03); }
      brasas.update(dt, { drag: 0.4 });
    },
    fin() { M.mesh.geometry.dispose(); M.mat.dispose(); brasas.dispose(); },
  };
}

function velo(g) {
  // rosa cobrizo + violeta amatista + champán
  const M = membrana(0xfae6c4, 0xc87868, 0x6a3a8c, 1);
  const cintas = [0xc87868, 0x8a54b4, 0xf0d4a4, 0xc87868].map((c) => new Cinta(34, { c0: c, c1: 0xfff0d8, op: 0.8 }));
  const grano = new Nube(90, { c0: 0xfae6c4, c1: 0xd89070, c2: 0x7a4a9a, op: 0.9, maxPx: 50 });
  let ac = 0;
  return {
    piezas: [M.mesh, ...cintas.map((c) => c.mesh), grano.points],
    tick(dt, t, a, golpe) {
      const p = g.player.pos, H = g.player.H, s = 0.5 + 0.5 * a;
      M.mesh.position.set(p.x, p.y + H * 0.52, p.z);
      M.mesh.scale.set(H * 0.68 * s, H * 0.72 * s, H * 0.68 * s);
      M.mat.uniforms.uT.value = t; M.mat.uniforms.uA.value = 0.8 * a; M.mat.uniforms.uHit.value = golpe;
      cintas.forEach((c, i) => {
        const giro = t * (2.4 + 0.3 * i) + i * (TAU / cintas.length), base = i / cintas.length;
        c.trazar((u, q) => {
          const an = giro - u * 3.4, alto = (base + u * 0.45) % 1.1, R = H * (0.74 + 0.12 * Math.sin(u * 5 + t * 3 + i)) * s;
          q.set(p.x + Math.cos(an) * R, p.y + H * (0.08 + alto * 0.95), p.z + Math.sin(an) * R);
        }, H * 0.14, g.camera);
        c.mat.uniforms.uT.value = t; c.mat.uniforms.uA.value = 0.8 * a;
      });
      ac += dt * 30 * a;
      for (; ac >= 1; ac--) { const an = rnd(0, TAU), R = H * rnd(0.6, 0.9); grano.emit(p.x + Math.cos(an) * R, p.y + rnd(0.05, H), p.z + Math.sin(an) * R, -Math.sin(an) * 2.6, rnd(-0.2, 0.6), Math.cos(an) * 2.6, rnd(0.4, 0.8), 0.12, 0.04); }
      grano.update(dt, { drag: 1.2 });
    },
    fin() { M.mesh.geometry.dispose(); M.mat.dispose(); for (const c of cintas) c.dispose(); grano.dispose(); },
  };
}

const PROPIOS = { jago: roca, kairo: magma, halley: velo };

// Director: enciende el escudo del héroe mientras dura su protección y lo deshace al terminar
export class Escudos {
  constructor() { this.e = null; }
  update(dt, g, id) {
    const pl = g.player, on = pl.shieldT > 0 && !!PROPIOS[id];
    let e = this.e;
    if (e && e.id !== id) e = this.quitar();
    if (on && !e) {
      const fx = PROPIOS[id](g), group = new THREE.Group();
      group.add(...fx.piezas); g.scene.add(group);
      e = this.e = { id, fx, group, t: 0, a: 0, golpe: 0 };
    }
    if (!e) { pl.escudoPropio = false; return; }
    if (pl.blockT > 0) e.golpe = 1;
    e.golpe = Math.max(0, e.golpe - dt * 3);
    e.t += dt; e.a = sat(e.a + (on ? dt / 0.35 : -dt / 0.45));
    pl.escudoPropio = on;
    e.fx.tick(dt, e.t, e.a, e.golpe);
    if (!on && e.a <= 0) this.quitar();
  }
  quitar() {
    const e = this.e;
    if (e) { e.group.removeFromParent(); e.fx.fin(); this.e = null; }
    return null;
  }
}
