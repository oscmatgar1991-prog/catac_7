import * as THREE from 'three';
import { Nube } from './nube.js';
import { Cinta } from './dona_vfx.js';
import { espejismo } from '../mirage.js';
import { glowSprite } from '../blobfx.js';

/* ======================================================================
   FATA MORGANA · ESCUDO DE ESPEJISMO (solo dibujo; la protección la decide la habilidad).
   En reposo la envoltura es casi invisible: un filo champán, aire ondulando (refracción), corrientes finas de
   arena y motas doradas. Al bloquear un golpe se enciende en oro, con una onda que nace en el punto de contacto
   y recorre toda la superficie. Al confirmar el clon se deshace en luz dorada que viaja hasta él.
   Paleta de Bada: champán, oro, rosa cobrizo y violeta amatista.
   ====================================================================== */
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.max(0, Math.min(1, v));
const ORO = { c0: 0xfff1c8, c1: 0xffc45a, c2: 0xc87868 };
const MOTAS = 110;

function envoltura() {
  const uni = { uT: { value: 0 }, uA: { value: 0 }, uHit: { value: 0 }, uOnda: { value: 9 }, uDir: { value: new THREE.Vector3(0, 0, 1) } };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    vertexShader: `uniform float uT; uniform float uHit; uniform float uOnda; uniform vec3 uDir; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 n = normalize(position);
        float aire = sin(n.x * 4.0 + uT * 1.9) * sin(n.y * 7.0 - uT * 2.7) * sin(n.z * 4.0 + uT * 1.3);
        float d = acos(clamp(dot(n, uDir), -1.0, 1.0));
        float onda = exp(-pow((d - uOnda) * 5.0, 2.0)) * uHit;
        vec3 p = n * (1.0 + aire * 0.06 + onda * 0.11);
        vP = n; vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * n); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uHit; uniform float uOnda; uniform vec3 uDir; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        float borde = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.8);
        // estratos de aire caliente que suben: solo se insinúan
        float n = n3(vec3(vP.x * 2.2, vP.y * 7.0 - uT * 1.5 + sin(vP.x * 4.0 + uT), vP.z * 2.2));
        float calima = smoothstep(0.58, 0.82, n);
        float d = acos(clamp(dot(vP, uDir), -1.0, 1.0));
        float onda = exp(-pow((d - uOnda) * 6.0, 2.0));
        float eco = exp(-pow((d - uOnda + 0.55) * 8.0, 2.0)) * 0.6;
        float foco = smoothstep(0.85, 0.0, d);
        float golpe = uHit * clamp(onda + eco + foco * 0.9, 0.0, 1.0);
        vec3 iris = mix(vec3(0.54, 0.33, 0.71), vec3(0.98, 0.90, 0.77), clamp(borde + 0.25 * sin(vP.y * 5.0 + uT * 2.0), 0.0, 1.0));
        vec3 oro = mix(vec3(1.0, 0.66, 0.16), vec3(1.0, 0.95, 0.72), golpe);
        vec3 col = mix(iris, oro, clamp(uHit * 0.85 + golpe, 0.0, 1.0));
        float a = borde * 0.34 + calima * (0.045 + borde * 0.12) + golpe * 0.9 + uHit * (0.14 + borde * 0.55 + calima * 0.3);
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.96) * uA * smoothstep(-1.0, -0.6, vP.y));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 36), mat);
  mesh.renderOrder = 6; mesh.frustumCulled = false;
  return { mesh, mat, uni };
}

export class EscudoEspejismo {
  constructor(g) {
    this.g = g; this.t = 0; this.a = 0; this.hit = 0; this.onda = 9; this.lente = 0; this.muerto = false;
    this.env = envoltura();
    this.corrientes = [0xfae6c4, 0xc87868, 0x8a54b4].map((c) => new Cinta(30, { c0: c, c1: 0xfff1c8, op: 0.5 }));
    this.motas = new Nube(MOTAS, { ...ORO, op: 0.95, add: true, maxPx: 26 });
    this.semillas = Array.from({ length: MOTAS }, () => ({ a: rnd(0, TAU), y: rnd(-0.55, 0.95), v: rnd(0.5, 1.5), f: Math.random(), s: rnd(0.035, 0.085) }));
    this.destello = glowSprite(0xffc45a); this.destello.material.opacity = 0;
    this.group = new THREE.Group();
    this.group.add(this.env.mesh, ...this.corrientes.map((c) => c.mesh), this.motas.points, this.destello);
    g.scene.add(this.group);
  }
  centro() { const p = this.g.player; return new THREE.Vector3(p.pos.x, p.pos.y + p.H * 0.55 + (p.pose.dy || 0), p.pos.z); }
  radios() { const H = this.g.player.H, s = 0.55 + 0.45 * (1 - (1 - this.a) ** 3); return [H * 0.82 * s, H * 0.86 * s]; }
  // golpe desde `from`: se enciende y la onda arranca en el punto de contacto
  golpe(from) {
    const c = this.centro(), [R] = this.radios(), d = this.env.uni.uDir.value;
    if (from) d.set(from.x - c.x, 0.15, from.z - c.z); else d.set(Math.sin(this.g.player.facing), 0.15, Math.cos(this.g.player.facing));
    d.normalize();
    this.hit = 1; this.onda = 0;
    const q = c.clone().addScaledVector(d, R);
    this.destello.position.copy(q);
    espejismo({ pos: () => this.centro(), r: R * 0.3, crece: R * 1.9, fuerza: 1.1, vida: 0.45, onda: true });
    const chispas = new Nube(60, { ...ORO, op: 1, add: true, maxPx: 34 });
    for (let i = 0; i < 60; i++) chispas.emit(q.x, q.y, q.z, d.x * rnd(0.5, 3.5) + rnd(-1.6, 1.6), rnd(-0.8, 2.6), d.z * rnd(0.5, 3.5) + rnd(-1.6, 1.6), rnd(0.35, 0.8), rnd(0.07, 0.16), 0.02);
    suelta(this.g.vfx, chispas.points, 0.85, (it, dt) => chispas.update(dt, { grav: 3.5, drag: 2.2 }), () => chispas.dispose());
  }
  update(dt) {
    if (this.muerto) return;
    const g = this.g, p = g.player, t = (this.t += dt);
    this.a = sat(this.a + dt / 0.4);
    this.hit = Math.max(0, this.hit - dt * 1.5);
    this.onda += dt * 6;
    const c = this.centro(), [R, Ry] = this.radios(), U = this.env.uni;
    this.env.mesh.position.copy(c); this.env.mesh.scale.set(R, Ry, R);
    U.uT.value = t; U.uA.value = this.a; U.uHit.value = Math.min(1, this.hit * 1.3); U.uOnda.value = this.onda;
    this.corrientes.forEach((cinta, i) => { // corrientes de arena que recorren la superficie, cada una en su plano
      const giro = t * (1.5 + i * 0.35) * (i === 1 ? -1 : 1) + i * 2.1, incl = 0.35 + i * 0.3;
      cinta.trazar((u, q) => {
        const an = giro + u * 2.6, lat = Math.sin(an + i) * incl + Math.sin(u * 6 + t * 3) * 0.05;
        q.set(c.x + Math.cos(an) * Math.cos(lat) * R * 1.02, c.y + Math.sin(lat) * Ry * 1.02, c.z + Math.sin(an) * Math.cos(lat) * R * 1.02);
      }, p.H * (0.035 + this.hit * 0.05), g.camera);
      cinta.mat.uniforms.uT.value = t; cinta.mat.uniforms.uA.value = this.a * (0.34 + this.hit * 0.6);
    });
    this.semillas.forEach((s, i) => {
      const y = ((s.y + 0.55 + t * 0.12 * s.v) % 1.5) - 0.55, an = s.a + t * s.v * 0.9, r = Math.sqrt(Math.max(0, 1 - y * y));
      this.motas.put(i, c.x + Math.cos(an) * r * R, c.y + y * Ry, c.z + Math.sin(an) * r * R, s.s * p.H * (1 + this.hit) * this.a, 0.15 + 0.5 * ((s.f + t * 0.4) % 1), an);
    });
    this.motas.flush();
    this.destello.material.opacity = this.hit * this.hit;
    this.destello.visible = this.hit > 0.02;
    this.destello.scale.setScalar(p.H * (0.5 + (1 - this.hit) * 1.3));
    this.lente -= dt; // calima continua: refracta lo que hay detrás
    if (this.lente <= 0) { this.lente = 0.45; espejismo({ pos: () => this.centro(), r: R * 1.05, crece: R * 1.15, fuerza: 0.3, vida: 0.7 }); }
  }
  // CONFIRMADO: la envoltura se descompone en motas doradas que vuelan en arco hasta el clon elegido
  disolver(destino) {
    if (this.muerto) return;
    const c = this.centro(), [R, Ry] = this.radios(), H = this.g.player.H, N = 240;
    const fin = destino ? new THREE.Vector3(destino.x, destino.y + H * 0.6, destino.z) : c.clone().setY(c.y + H);
    const nube = new Nube(N, { ...ORO, op: 1, add: true, maxPx: 30 });
    const P = Array.from({ length: N }, () => {
      const y = rnd(-0.6, 1), an = rnd(0, TAU), r = Math.sqrt(1 - y * y);
      const a = new THREE.Vector3(c.x + Math.cos(an) * r * R, c.y + y * Ry, c.z + Math.sin(an) * r * R);
      const m = a.clone().sub(c).multiplyScalar(rnd(0.5, 1.4)).add(a).lerp(fin, 0.25); m.y += rnd(0.1, 0.9);
      return { a, m, z: fin.clone().add(new THREE.Vector3(rnd(-0.3, 0.3), rnd(-0.5, 0.5), rnd(-0.3, 0.3))), t0: rnd(0, 0.25), d: rnd(0.55, 0.9), s: rnd(0.05, 0.13) * H, w: rnd(0, TAU) };
    });
    const q = new THREE.Vector3(), q2 = new THREE.Vector3(), tmp = new THREE.Vector3();
    let paso = 0;
    suelta(this.g.vfx, nube.points, 1.25, (it) => {
      P.forEach((s, i) => {
        const k = sat((it.t - s.t0) / s.d), e = k * k * (3 - 2 * k);
        q.copy(s.a).lerp(s.m, e); q2.copy(s.m).lerp(s.z, e); q.lerp(q2, e);
        nube.put(i, q.x, q.y, q.z, k >= 1 ? 0 : s.s, 0.12 + k * 0.6, s.w + it.t * 3);
      });
      nube.flush();
      // distorsión óptica que se desplaza de Bada al clon: une la protección con la ilusión
      if (it.t > paso * 0.18 && paso < 5) { const k = paso / 4; paso++; espejismo({ pos: tmp.copy(c).lerp(fin, k).clone(), r: H * 0.3, crece: H * 0.75, fuerza: 0.9, vida: 0.4, onda: paso === 5 }); }
    }, () => nube.dispose());
    this.dispose();
  }
  dispose() {
    if (this.muerto) return;
    this.muerto = true;
    this.g.scene.remove(this.group);
    this.env.mesh.geometry.dispose(); this.env.mat.dispose();
    for (const c of this.corrientes) c.dispose();
    this.motas.dispose(); this.destello.material.dispose();
  }
}

// efecto suelto en la escena: vive `dur` s y libera sus recursos también si el juego limpia los efectos
function suelta(vfx, obj, dur, tick, fin) {
  const g = new THREE.Group(); g.add(obj);
  let libre = false;
  g.userData.alMorir = () => { if (!libre) { libre = true; fin(); } };
  g.userData.temp = true;
  vfx.add(g, dur, (it, dt) => tick(it, dt || 1 / 60));
}
