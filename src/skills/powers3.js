import { propModel } from '../props.js';
import * as THREE from 'three';
import { rnd, TAU } from './attack.js';
import { Skill, ease, lerp, clamp, V, boneWorld } from './base.js';
import { terrainH } from '../terrain.js';
import { ui } from '../ui.js';
import { douseFires } from './envreact.js';
import { cloudMat } from './fx3.js';
import { GroundSwirl } from './swirl.js';

/* RAYO DE VERDAD (Tormenta de Ámbar): trayectoria quebrada con ramas, hecha de tubos (núcleo blanco que satura el
   bloom + halo azul aditivo), con el parpadeo real de un relámpago (destello, apagón, segundo destello y se apaga).
   Devuelve también los puntos para colocar luz y chispas. */
const _boltCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf4ff).multiplyScalar(2.2), toneMapped: false });
const _boltGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x6aaaff).multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false });
function jagged(a, b, segs, jag) {
  const pts = [a.clone()], dir = b.clone().sub(a), L = dir.length();
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize(), up = new THREE.Vector3().crossVectors(dir, side).normalize();
  for (let i = 1; i < segs; i++) {
    const u = i / segs, w = Math.sin(u * Math.PI) * jag * L * 0.06;
    pts.push(a.clone().addScaledVector(dir, u).addScaledVector(side, rnd(-1, 1) * w).addScaledVector(up, rnd(-0.5, 0.5) * w));
  }
  pts.push(b.clone());
  return pts;
}
function tubeOf(pts, r) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(pts[i], pts[i + 1]));
  return new THREE.TubeGeometry(path, pts.length * 2, r, 5, false);
}
function realBolt(sk, a, b, { r = 0.07, branches = 3, life = 0.26 } = {}) {
  const g = new THREE.Group(), geos = [];
  const main = jagged(a, b, 22, 1.2);
  const add = (pts, rr) => { const g1 = tubeOf(pts, rr), g2 = tubeOf(pts, rr * 3.2); geos.push(g1, g2); g.add(new THREE.Mesh(g1, _boltCore), new THREE.Mesh(g2, _boltGlow)); };
  add(main, r);
  for (let i = 0; i < branches; i++) { // ramas que salen del rayo principal y se pierden en el aire
    const k = 4 + Math.floor(Math.random() * (main.length - 9)), o = main[k];
    const end = o.clone().add(new THREE.Vector3(rnd(-1, 1), -rnd(0.4, 1), rnd(-1, 1)).multiplyScalar(rnd(1.2, 2.8)));
    add(jagged(o, end, 8, 1.4), r * 0.55);
  }
  sk.vfx.add(g, life, (it) => {
    const u = it.t / life;
    g.visible = u < 0.18 || (u > 0.3 && u < 0.55) || (u >= 0.55 && Math.random() < 1 - u); // destello · apagón · 2.º destello · se apaga
    if (u > 0.97) { for (const gg of geos) gg.dispose(); geos.length = 0; }
  });
  return main;
}

/* ======================================================================
   PODERES NUEVOS (actualización de habilidades)
   · ÁMBAR — Aegis del Trueno (escudo): arco semicircular de energía eléctrica delante de ella.
   · ÁMBAR — Tormenta Eléctrica (botón 2): nube negra que se carga y descarga lluvia y rayos (apaga el fuego).
   · DONA — grietas carmesí de la Luna de Sangre (crackDecal, la usa BloodMoonSkill en powers.js).
   ====================================================================== */

/* ---------- AEGIS DEL TRUENO: arco semicircular de energía (barrera frontal) ----------
   Superficie curva que rodea el frente de Ámbar (arcDeg grados) y cuya silueta, vista de frente, es un ARCO:
   alta en el centro y bajando hasta el suelo en los extremos. Espacio local: +Z = delante, Y = arriba, radio 1,
   altura 1 (se escala en place()). uGrow (0..1) la forma desde los extremos hacia el centro; uBreak (0..1) la
   rompe en fragmentos al final; uHitP / uHitT dibujan la onda eléctrica desde el punto de impacto. */
const ARC_U = 28, ARC_V = 12;
// altura relativa del borde en el punto u (-1..1): vista de frente la silueta es un SEMICÍRCULO exacto
const arcTop = (u, half) => { const x = Math.sin(u * half) / Math.sin(half); return Math.sqrt(Math.max(0, 1 - x * x)); };
let _arcGeo = null, _arcHalf = 0;
function arcGeometry(halfRad) {
  if (_arcGeo && _arcHalf === halfRad) return _arcGeo;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= ARC_V; j++) for (let i = 0; i <= ARC_U; i++) {
    const u = i / ARC_U * 2 - 1, v = j / ARC_V, th = u * halfRad, top = arcTop(u, halfRad);
    pos.push(Math.sin(th), v * top, Math.cos(th));
    uv.push(i / ARC_U, v);
  }
  for (let j = 0; j < ARC_V; j++) for (let i = 0; i < ARC_U; i++) { const a = j * (ARC_U + 1) + i, b = a + 1, c = a + ARC_U + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  _arcGeo = g; _arcHalf = halfRad;
  return g;
}
function aegisArc(halfRad) {
  const U = { uT: { value: 0 }, uK: { value: 0 }, uGrow: { value: 0 }, uBreak: { value: 0 }, uHit: { value: 0 }, uHitT: { value: 0 }, uHitP: { value: new THREE.Vector2(0.5, 0.5) }, uFlash: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `uniform float uT; uniform float uBreak; uniform float uHit; uniform float uHitT; uniform vec2 uHitP; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv; vec3 p = position;
        // DEFORMACIÓN LOCALIZADA: el golpe hunde la superficie en el punto de impacto y una ondulación circular se expande y se recupera
        { float dh = distance(vec2(uv.x * 2.6, uv.y), vec2(uHitP.x * 2.6, uHitP.y)); float life = 1.0 - uHitT;
          p -= normal * uHit * life * (0.16 * exp(-dh * dh * 9.0) * (1.0 - uHitT * 0.6) + 0.05 * sin(dh * 22.0 - uHitT * 26.0) * exp(-dh * 2.2)); }
        // distorsión muy sutil: el aire cargado hace temblar la superficie
        p += normal * (sin(uv.x * 40.0 + uT * 9.0) * sin(uv.y * 23.0 - uT * 7.0) * 0.012 + uBreak * 0.25 * uv.y);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uT; uniform float uK; uniform float uGrow; uniform float uBreak; uniform float uHit; uniform float uHitT; uniform vec2 uHitP; uniform float uFlash;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float x = vUv.x * 2.0 - 1.0, y = vUv.y;
        // se forma desde los extremos (donde nacen los arcos) hacia el centro
        float grow = smoothstep(1.0 - uGrow * 1.08, 1.06 - uGrow * 1.08, 1.0 - abs(x));
        // filamentos eléctricos entrelazados que recorren la superficie (dos familias en diagonales opuestas)
        float f1 = abs(n(vec2(vUv.x * 14.0 + y * 3.0 + uT * 2.2, y * 4.0 - uT * 1.6)) - 0.5);
        float f2 = abs(n(vec2(vUv.x * 10.0 - y * 4.0 - uT * 1.7, y * 5.0 + uT * 2.3) + 7.3) - 0.5);
        float fil = smoothstep(0.045, 0.0, f1) + smoothstep(0.04, 0.0, f2) * 0.8;
        // borde superior del arco y extremos: conexiones más intensas
        float rim = smoothstep(0.86, 1.0, y) * 2.2 + smoothstep(0.8, 1.0, abs(x)) * (1.0 - y) * 1.6;
        float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
        float flick = 0.85 + 0.15 * sin(uT * 23.0) * sin(uT * 13.0);         // varía la intensidad sin parpadeos fuertes
        // ONDA ELÉCTRICA desde el punto de impacto (anillo que se expande por el arco)
        float dh = distance(vec2(vUv.x * 2.6, y), vec2(uHitP.x * 2.6, uHitP.y));
        float wave = uHit * smoothstep(0.09, 0.0, abs(dh - uHitT * 1.6)) * (1.0 - uHitT);
        // al desaparecer, el arco se rompe en fragmentos que se apagan
        float brk = 1.0 - smoothstep(uBreak - 0.12, uBreak, n(vec2(vUv.x * 9.0, y * 6.0)) * 0.9 + 0.05);
        // PLUMAS CELESTIALES: escamas en forma de pluma (filas desfasadas) que brillan en dorado-blanco al recorrerlas la corriente
        vec2 q = vec2(vUv.x * 26.0 + floor(y * 11.0) * 0.5, y * 11.0);
        vec2 cf = fract(q) - 0.5; float pl = smoothstep(0.5, 0.18, length(vec2(cf.x * 0.85, cf.y * 0.62 - 0.12)));
        float edge = smoothstep(0.08, 0.0, abs(length(vec2(cf.x * 0.85, cf.y * 0.62 - 0.12)) - 0.42));
        float run = 0.5 + 0.5 * sin(vUv.x * 9.0 - uT * 3.2 + y * 6.0);               // pulso de energía que sube y recorre el arco
        // PATRÓN HEXAGONAL luminoso que recorre la superficie (la luz viaja por las celdas)
        vec2 hp = vec2(vUv.x * 30.0, y * 9.0 * 1.1547); vec2 hr = vec2(1.0, 1.7320508), hh = hr * 0.5;
        vec2 ga = mod(hp, hr) - hh, gb = mod(hp - hh, hr) - hh; vec2 gv = dot(ga, ga) < dot(gb, gb) ? ga : gb;
        vec2 ag = abs(gv); float hd = max(dot(ag, normalize(vec2(1.0, 1.7320508))), ag.x);
        float hexE = smoothstep(0.06, 0.0, abs(0.5 - hd)); vec2 hid = hp - gv;
        float hexP = pow(0.5 + 0.5 * sin(hid.x * 0.55 + hid.y * 0.8 - uT * 3.0), 4.0);
        // RUNAS giratorias en el borde superior: glifos que desfilan por la corona
        float rc = floor(vUv.x * 34.0 + uT * 1.4), rf = fract(vUv.x * 34.0 + uT * 1.4); float rh = h(vec2(rc, 3.0));
        float glyph = step(0.45, rh) * smoothstep(0.18, 0.3, rf) * smoothstep(0.82, 0.7, rf) * (step(0.5, h(vec2(rc, floor(y * 14.0)))) ) * smoothstep(0.7, 0.8, y) * smoothstep(0.97, 0.9, y);
        float gold = edge * (0.35 + 0.65 * run * run) * (0.5 + 0.5 * y);
        // azul eléctrico profundo, celeste en los filamentos, oro y blanco celestial en plumas y bordes
        vec3 deep = vec3(0.02, 0.16, 0.95), sky = vec3(0.16, 0.62, 1.0), white = vec3(0.92, 0.97, 1.0), aur = vec3(1.0, 0.7, 0.18);
        float hot = clamp(fil * 0.5 + rim * 0.55 + wave * 1.2 + uFlash + hexE * hexP * 0.45, 0.0, 1.0);
        vec3 col = mix(mix(deep, sky, clamp(fil * 0.8 + pl * 0.35, 0.0, 1.0)), white, hot * 0.5);
        // vigas verticales como plumas de ala (estructura de la barrera) y borde superior dorado grueso
        float rib = smoothstep(0.06, 0.0, abs(fract(vUv.x * 12.0) - 0.5) - 0.42) * (0.4 + 0.6 * run);
        float crown = smoothstep(0.9, 0.985, y) * (0.7 + 0.3 * sin(uT * 4.0 + vUv.x * 30.0));
        col = mix(col, aur, clamp(gold * 1.2 + crown * 0.9 + rib * 0.5 + rim * 0.2 + glyph * 0.9, 0.0, 0.92)) * (1.05 + uFlash * 0.8);
        col = mix(col, vec3(0.7, 0.95, 1.0), clamp(hexE * (0.3 + 0.7 * hexP), 0.0, 0.8));
        float a = (0.3 + fr * 0.34 + fil * 0.6 + rim * 0.5 + wave + pl * 0.14 + gold * 0.7 + crown * 0.8 + rib * 0.4 + hexE * (0.25 + 0.6 * hexP) + glyph * 0.7 + uFlash * 0.4) * flick * grow * uK;
        gl_FragColor = vec4(pow(col, vec3(2.0)), clamp(a, 0.0, 0.96) * (uBreak > 0.0 ? brk : 1.0));   // la salida pasa por sRGB: se oscurece antes para que los azules y dorados no salgan lechosos
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  const m = new THREE.Mesh(arcGeometry(halfRad), mat);
  m.renderOrder = 6;
  // HALO EXTERIOR: segunda cáscara aditiva algo mayor con resplandor de borde y cintas de luz que ascienden (da profundidad: no es una burbuja plana)
  const halo = new THREE.Mesh(arcGeometry(halfRad), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position * 1.09, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT; uniform float uK; uniform float uGrow; uniform float uBreak; uniform float uFlash; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ float x = vUv.x * 2.0 - 1.0, y = vUv.y; float grow = smoothstep(1.0 - uGrow * 1.08, 1.06 - uGrow * 1.08, 1.0 - abs(x));
        float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.4);
        float rib = pow(0.5 + 0.5 * sin(vUv.x * 34.0 + sin(y * 6.0 + uT * 1.5) * 1.6 - uT * 2.4), 6.0) * (1.0 - y * 0.6);
        float top = smoothstep(0.78, 1.0, y);
        vec3 col = mix(vec3(0.15, 0.5, 1.0), vec3(1.0, 0.75, 0.3), rib * 0.8 + top * 0.6);
        float a = (fr * 0.9 + rib * 0.5 + top * 0.6 + uFlash * 0.5) * grow * uK * (1.0 - uBreak);
        gl_FragColor = vec4(pow(col * 1.2, vec3(2.0)), a); }`,
  }));
  halo.renderOrder = 7; m.add(halo);
  // ARCO DE RUNAS EN EL SUELO: media corona dorada con marcas que giran lentamente bajo la barrera
  const run = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.04, 72, 1, Math.PI / 2 - halfRad, halfRad * 2), new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uT; uniform float uK; uniform float uGrow; uniform float uBreak; uniform float uFlash; varying vec2 vP;
      void main(){ float r = length(vP), ang = atan(vP.y, vP.x);
        float mark = smoothstep(0.55, 0.9, sin(ang * 46.0 + uT * 0.8)) * smoothstep(0.93, 0.97, r) * smoothstep(1.03, 0.99, r);
        float line = smoothstep(0.02, 0.0, abs(r - 0.9)) + smoothstep(0.02, 0.0, abs(r - 1.04));
        float a = (mark * 0.9 + line * 0.55 + 0.12) * uK * (1.0 - uBreak) * (0.8 + uFlash);
        gl_FragColor = vec4(pow(mix(vec3(1.0, 0.82, 0.45), vec3(0.6, 0.85, 1.0), 0.35 + 0.35 * sin(uT * 2.0 + ang * 3.0)), vec3(2.0)), a); }`,
  }));
  run.rotation.x = Math.PI / 2; run.position.y = 0.03; run.renderOrder = 5; m.add(run);
  return { m, U, mat };
}

/* ======================================================================
   ÁMBAR — AEGIS DEL TRUENO (escudo, botón 3)
   ACTIVACIÓN · abre las alas con fuerza, la corriente recorre sus plumas, pequeño impulso del cuerpo y, delante de
   ella, varios arcos eléctricos que salen de las alas se conectan hasta formar la barrera (de los extremos al centro).
   MANTENIMIENTO · arco semicircular FRONTAL (no una esfera) que la sigue y mira hacia donde mira ella: filamentos en
   movimiento, intensidad que varía un poco, descargas entre segmentos, núcleos de luz en los puntos de conexión y
   extremos más intensos; luz dinámica azul. Ámbar sigue moviéndose con una postura de guardia natural.
   BLOQUEO · los proyectiles que tocan la superficie se destruyen: onda eléctrica circular desde el punto de impacto,
   rayos que recorren el arco y chispas hacia fuera. Los golpes cuerpo a cuerpo también disparan la onda y una
   descarga contra el atacante (la protección total del botón de escudo, 4 s, se mantiene como en todos los escudos).
   DESAPARICIÓN · los arcos se separan y se deshacen en partículas azules y blancas; la electricidad vuelve a las alas.
   ====================================================================== */
export class OverloadShieldSkill extends Skill {
  begin() { this.start(); return true; }
  build() {
    const d = this.def, pose = this.pose;
    return [
      { name: 'activacion', dur: d.prep, enter: this.enterCharge, tick: this.tickCharge },
      { name: 'escudo', dur: d.exec, enter: () => { this.formed = true; }, tick: this.tickShield },
      { name: 'desaparicion', dur: d.recover, enter: this.enterFade, tick: this.tickFade },
    ];
  }
  // geometría del arco en el mundo
  get arcR() { return this.def.arcR * (this.p.H / 1.9); }
  get arcH() { return this.def.arcH * this.p.H; }
  // punto del arco (u = -1..1 a lo largo, v = 0..1 de altura) en el mundo
  arcPoint(u, v) {
    const p = this.p, th = u * this.half, R = this.arcR, top = arcTop(u, this.half), f = this.yaw;
    const lx = Math.sin(th) * R, lz = Math.cos(th) * R, cs = Math.cos(f), sn = Math.sin(f);
    return V(p.pos.x + lx * cs + lz * sn, p.pos.y + 0.05 + v * top * this.arcH, p.pos.z - lx * sn + lz * cs);
  }
  wingTips() {
    const out = [];
    for (const n of ['wing_L_3', 'wing_R_3', 'wing_L_2', 'wing_R_2']) { const w = boneWorld(this, n); if (w) out.push(w); if (out.length === 2) break; }
    if (out.length < 2) { const c = this.center(0.7), f = this.fwd; out.length = 0; out.push(V(c.x - f.z * 0.6, c.y, c.z + f.x * 0.6), V(c.x + f.z * 0.6, c.y, c.z - f.x * 0.6)); }
    return out;
  }
  enterCharge() {
    const d = this.def;
    this.half = (d.arcDeg / 2) * Math.PI / 180;
    this.yaw = this.p.facing;
    this.sh = aegisArc(this.half);
    this.prop(this.sh.m);
    // REMOLINO ELÉCTRICO bajo sus pies (se añade al Aegis, no lo sustituye): dorado, amarillo y azul eléctrico con chispas en espiral
    this.swirl = new GroundSwirl(this.g.scene, this.p.pos.x, this.p.pos.z, { r: this.arcR * 1.25, colors: [0x16408a, 0xffc61f, 0xfff4b0], flow: -1, spin: 1, arms: 4, shape: 'dot', n: 80, rise: 0.7, strength: 0.9, hf: (x, z) => terrainH(x, z) });
    this.track({ kill: () => this.swirl.dispose() });
    this.light = new THREE.PointLight(0x6ab4ff, 0, 7, 1.8);
    this.prop(this.light);
    this.zapT = 0; this.arcT = 0; this.hitK = 0; this.wingK = 0; this.formed = false;
    this.sfx('crack');
    this.p.elecGuard = { hit: (from) => this.burst(from, 1) };
    // ALAS DE ENERGÍA detrás del escudo: dos alas translúcidas y sutiles con plumas de luz que se abren con la activación
    { const wm = (sg) => new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), new THREE.ShaderMaterial({
        uniforms: { uT: { value: 0 }, uA: { value: 0 }, uS: { value: sg } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uT; uniform float uA; varying vec2 vUv;
          void main(){ vec2 q = vec2(vUv.x, vUv.y * 2.0 - 1.0);                       // x: 0 en el hombro → 1 en la punta
            float env = (1.0 - q.x) * 0.55 + 0.08 + q.x * 0.1; float inW = smoothstep(env, env - 0.05, abs(q.y - q.x * 0.35));
            float feather = pow(0.5 + 0.5 * sin((q.y - q.x * 0.35) * 26.0 + q.x * 3.0), 3.0);
            float spine = smoothstep(0.03, 0.0, abs(q.y - q.x * 0.35));
            float run = pow(0.5 + 0.5 * sin(q.x * 9.0 - uT * 4.0), 3.0);
            vec3 col = mix(vec3(0.15, 0.55, 1.0), vec3(1.0, 0.85, 0.5), q.x * 0.7 + feather * 0.2);
            float a = inW * (0.1 + feather * 0.35 + spine * 0.5 + run * 0.15) * (1.0 - q.x * 0.5) * uA;
            gl_FragColor = vec4(pow(col, vec3(2.0)), a); }` }));
      this.wingL = wm(1); this.wingR = wm(-1); this.wingL.renderOrder = this.wingR.renderOrder = 4;
      this.wingL.frustumCulled = this.wingR.frustumCulled = false; this.prop(this.wingL); this.prop(this.wingR); }
    // ONDA DE ACTIVACIÓN: dos anillos (azul y dorado) salen del suelo y una lluvia de chispas celestiales sube con la barrera
    { const gy = terrainH(this.p.pos.x, this.p.pos.z) + 0.1;
      this.vfx.ring(this.p.pos.x, gy, this.p.pos.z, { r0: 0.6, r1: this.arcR * 1.9, dur: 0.55, color: 0x7ab8ff, opacity: 0.85 });
      this.vfx.ring(this.p.pos.x, gy + 0.02, this.p.pos.z, { r0: 0.3, r1: this.arcR * 1.3, dur: 0.8, color: 0xffd98a, opacity: 0.7 });
      this.g.fx.sparkle(this.p.pos.x, this.p.pos.y + this.p.H * 0.6, this.p.pos.z, 0xffe9b0, 3); this.shake(0.12); }
    // ALAS: se abren con fuerza (activación), guardia natural con las alas algo adelantadas (mantenimiento) y se
    // recogen al final (la electricidad vuelve a ellas)
    this.setBones((B, dt, t, fx) => {
      const k = this.wingK || 0, flut = Math.sin(t * 30) * 0.03 * k;
      for (const [S, sg] of [['L', 1], ['R', -1]]) {
        for (let i = 1; i <= 4; i++) { const b = B[`wing_${S}_${i}`]; if (!b) continue; fx.rot(b, 0, 0, 1, sg * (0.55 * k + flut) * (i === 1 ? 1 : 0.4)); fx.rot(b, 0, 1, 0, -sg * 0.35 * k * (i === 1 ? 1 : 0.5)); }
      }
      if (B.chest) fx.rot(B.chest, 1, 0, 0, -0.1 * k); // pecho abierto: postura de guardia
    });
  }
  // coloca las alas de energía detrás de Ámbar (abren con wingK; a = opacidad)
  placeWings(a) {
    if (!this.wingL) return;
    const p = this.p, f = this.yaw, fx = Math.sin(f), fz = Math.cos(f), sx = fz, sz = -fx;      // adelante y lado izquierdo
    const open = this.wingK || 0, len = p.H * (0.9 + 0.7 * open), flap = Math.sin(this.t * 3.2) * 0.06;
    for (const [m, sg] of [[this.wingL, 1], [this.wingR, -1]]) {
      m.material.uniforms.uA.value = a; m.material.uniforms.uT.value = this.t;
      const sp = 0.55 + 0.45 * open + flap;                               // cuánto se abre hacia el lado (el resto va hacia atrás)
      const dx = sx * sg * sp - fx * (1 - sp * 0.6), dz = sz * sg * sp - fz * (1 - sp * 0.6), dl = Math.hypot(dx, dz) || 1;
      const ux = dx / dl, uz = dz / dl;
      m.position.set(p.pos.x + sx * sg * 0.12 - fx * 0.1 + ux * len * 0.5, p.pos.y + p.H * 0.72 + 0.08 * open, p.pos.z + sz * sg * 0.12 - fz * 0.1 + uz * len * 0.5);
      m.rotation.set(0, Math.atan2(-uz, ux), sg * 0.18);
      m.scale.set(len, len * 0.7, 1);
    }
  }
  tickCharge(dt, k) {
    const p = this.p, pose = this.pose;
    this.placeWings(0.9 * ease(k));
    // alas que se abren con un movimiento potente (sobrepasa un poco y se asienta) + pequeño impulso del cuerpo
    this.wingK = k < 0.55 ? ease(k / 0.55) * 1.15 : lerp(1.15, 1, ease((k - 0.55) / 0.45));
    pose.sy = 1 + 0.06 * Math.sin(Math.min(1, k * 1.6) * Math.PI); pose.rx = -0.12 * Math.sin(k * Math.PI);
    this.place(k > 0.3 ? ease((k - 0.3) / 0.7) : 0, dt);
    this.sh.U.uGrow.value = k > 0.3 ? ease((k - 0.3) / 0.7) : 0;
    // la corriente recorre sus plumas
    const W = this.wingTips(), c = this.center(0.7);
    if (Math.random() < 0.8) for (const w of W) this.vfx.bolt(c, w, { color: Math.random() < 0.5 ? 0x5aa8ff : 0xcfeaff, life: 0.06, jag: 0.12, segs: 6 });
    // varios arcos salen de las alas y se conectan delante, de los extremos hacia el centro, hasta cerrar la barrera
    if (k > 0.3) {
      const g = ease((k - 0.3) / 0.7);
      for (const [i, w] of W.entries()) { const u = (i ? 1 : -1) * (1 - g); if (Math.random() < 0.7) this.vfx.bolt(w, this.arcPoint(u, rnd(0.4, 1)), { color: 0x9fd0ff, life: 0.07, jag: 0.25, segs: 8 }); }
    }
  }
  enterFade() {
    this.formed = false;
    this.sfx('crack');
    if (this.p.elecGuard) this.p.elecGuard = null;
    this.vfx.ring(this.p.pos.x, terrainH(this.p.pos.x, this.p.pos.z) + 0.1, this.p.pos.z, { r0: this.arcR * 0.9, r1: this.arcR * 2.2, dur: 0.6, color: 0xbfe0ff, opacity: 0.55 });
    // anillo final que se encoge y se apaga bajo sus patas
    this.vfx.ring(this.p.pos.x, terrainH(this.p.pos.x, this.p.pos.z) + 0.12, this.p.pos.z, { r0: this.arcR * 1.1, r1: 0.25, dur: Math.max(0.5, this.def.recover), color: 0xffe2a0, opacity: 0.8 });
  }
  tickFade(dt, k) {
    // los arcos se separan y se deshacen en partículas azules y blancas; la energía vuelve a las alas
    this.sh.U.uBreak.value = ease(k);
    this.place(1 - k * k, dt);
    this.placeWings(0.9 * (1 - ease(k)));
    this.wingK = 1 - ease(k);
    const W = this.wingTips(), fx = this.g.fx;
    for (let i = 0; i < 7; i++) {
      const q = this.arcPoint(rnd(-1, 1), rnd(0.1, 1)), w = i % 3 ? W[i % W.length] : this.center(0.6), s = 2.2;
      fx.spark.emit(q.x, q.y, q.z, (w.x - q.x) * s, (w.y - q.y) * s, (w.z - q.z) * s, rnd(0.3, 0.45), 0.06, 0.02, Math.random() < 0.5 ? 0xffffff : 0x9fd0ff, 0x3a8cff, 0.9, 0, 0, 1);
    }
    if (Math.random() < 0.5 * (1 - k)) { const w = W[Math.random() < 0.5 ? 0 : 1]; this.vfx.bolt(this.arcPoint(rnd(-1, 1), rnd(0.3, 1)), w, { color: 0x9fd0ff, life: 0.06, jag: 0.2, segs: 6 }); }
  }
  cleanup() { if (this.p.elecGuard) this.p.elecGuard = null; }
  // coloca el arco delante de Ámbar: sigue su posición y gira con suavidad hacia donde mira
  place(k, dt = 1 / 60) {
    const p = this.p, S = this.sh;
    if (!S) return;
    if (this.swirl) { this.swirl.moveTo(p.pos.x, p.pos.z); this.swirl.update(dt, clamp(k, 0, 1), clamp(0.3 + k * 0.8, 0.2, 1)); }
    const da = Math.atan2(Math.sin(p.facing - this.yaw), Math.cos(p.facing - this.yaw));
    this.yaw += da * Math.min(1, dt * 12);
    S.m.position.set(p.pos.x, p.pos.y + 0.05, p.pos.z);
    S.m.rotation.set(0, this.yaw, 0);
    S.m.scale.set(this.arcR, this.arcH, this.arcR);
    S.U.uT.value = this.t; S.U.uK.value = k;
    this.hitK = Math.max(0, this.hitK - dt * 2.2);
    S.U.uHit.value = this.hitK > 0 ? 1 : 0; S.U.uHitT.value = 1 - this.hitK;
    S.U.uFlash.value = this.hitK > 0.65 ? (this.hitK - 0.65) / 0.35 * 0.55 : 0;                   // todo el escudo destella al recibir un impacto
    // luz dinámica que acompaña al escudo (y destella con cada impacto)
    const c = this.arcPoint(0, 0.5);
    this.light.position.copy(c);
    this.light.intensity = k * (2.2 + 0.4 * Math.sin(this.t * 17)) + this.hitK * 6;
  }
  tickShield(dt) {
    const p = this.p, d = this.def, pose = this.pose;
    this.wingK = 1;
    this.place(1, dt);
    this.placeWings(0.8);
    this.sh.U.uGrow.value = 1;
    pose.sy = 1.02 + 0.01 * Math.sin(this.t * 9); // respiración de guardia (sin quedarse rígida)
    // DESCARGAS ENTRE SEGMENTOS del arco y en los extremos (pocas: no tapan a los enemigos)
    this.arcT -= dt;
    if (this.arcT <= 0) {
      this.arcT = 0.06;
      const u = rnd(-0.95, 0.95), v = rnd(0.3, 1);
      this.vfx.bolt(this.arcPoint(u, v), this.arcPoint(clamp(u + rnd(-0.35, 0.35), -1, 1), clamp(v + rnd(-0.3, 0.3), 0.1, 1)), { color: Math.random() < 0.5 ? 0x5aa8ff : 0xdff0ff, life: 0.06, jag: 0.12, segs: 6 });
      if (Math.random() < 0.5) { const e = Math.random() < 0.5 ? -1 : 1; this.vfx.bolt(this.arcPoint(e, 0.02), this.arcPoint(e * 0.88, 0.55), { color: 0xcfeaff, life: 0.07, jag: 0.15, segs: 6 }); }
    }
    // PLUMAS DE LUZ: motas doradas y blancas que ascienden despacio desde la superficie, como energía celestial
    if (Math.random() < 0.55) { const q = this.arcPoint(rnd(-0.95, 0.95), rnd(0.05, 0.7)); this.g.fx.spark.emit(q.x, q.y, q.z, rnd(-0.2, 0.2), rnd(0.7, 1.5), rnd(-0.2, 0.2), rnd(0.7, 1.1), 0.07, 0.01, Math.random() < 0.6 ? 0xffe2a0 : 0xffffff, 0x6ab4ff, 0.85, 0, 0, 1); }
    // NÚCLEOS LUMINOSOS en los puntos de conexión (extremos y cima)
    if (Math.random() < 0.4) for (const u of [-1, 0, 1]) { const q = this.arcPoint(u * 0.98, u ? 0.04 : 1); this.vfx.orb(q, { r: 0.06 + 0.03 * Math.random(), color: 0xbfe4ff, opacity: 0.4, life: 0.08 }); }
    this.blockProjectiles();
    // chispazos a los enemigos que se acercan por delante
    this.zapT -= dt;
    if (this.zapT <= 0) {
      this.zapT = 0.45;
      for (const t of this.combat.inCircle(p.pos.x, p.pos.z, d.radius)) {
        if (!this.inFront(t.pos.x, t.pos.z)) continue;
        this.vfx.bolt(this.arcPoint(this.uOf(t.pos.x, t.pos.z), 0.5), V(t.pos.x, t.pos.y + 0.7, t.pos.z), { color: 0x6ab4ff, life: 0.1, jag: 0.35, segs: 9 });
        this.hit(t, d.damage);
        const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z);
        this.combat.push(t, dx, dz, d.push);
      }
    }
  }
  // ¿está el punto dentro del ángulo que cubre el arco? y su posición a lo largo del arco (-1..1)
  angleOf(x, z) { const a = Math.atan2(x - this.p.pos.x, z - this.p.pos.z); return Math.atan2(Math.sin(a - this.yaw), Math.cos(a - this.yaw)); }
  inFront(x, z) { return Math.abs(this.angleOf(x, z)) <= this.half; }
  uOf(x, z) { return clamp(this.angleOf(x, z) / this.half, -1, 1); }
  // PROYECTILES: los que tocan la superficie del arco se destruyen y hacen saltar la onda desde ese punto
  blockProjectiles() {
    const p = this.p, R = this.arcR, list = this.combat.projectiles || [];
    for (const pr of list) {
      if (pr.dead || pr.owner !== 'boss') continue;
      const dx = pr.pos.x - p.pos.x, dz = pr.pos.z - p.pos.z, dist = Math.hypot(dx, dz);
      if (Math.abs(dist - R) > pr.radius + 0.45 || !this.inFront(pr.pos.x, pr.pos.z)) continue;
      const u = this.uOf(pr.pos.x, pr.pos.z), top = arcTop(u, this.half) * this.arcH, hy = pr.pos.y - p.pos.y;
      if (hy < -0.2 || hy > top + pr.radius) continue;
      this.combat.killProjectile(pr);
      this.impact(u, clamp(hy / Math.max(0.1, top), 0, 1), 0.7);
      this.sfx('crack');
      if (this.g.floatAt) this.g.floatAt(p.pos, p.H + 0.4, '🛡️ ¡BLOQUEADO!', 'block');
    }
  }
  // impacto en el arco: onda circular desde el punto, rayos que recorren el arco y chispas hacia fuera
  impact(u, v, k = 1) {
    const S = this.sh; if (!S) return;
    this.hitK = 1;
    S.U.uHitP.value.set((u + 1) / 2, v);
    const q = this.arcPoint(u, v), p = this.p, out = V(q.x - p.pos.x, 0, q.z - p.pos.z).normalize();
    for (let i = 0; i < 4; i++) { const u2 = clamp(u + rnd(-0.7, 0.7), -1, 1); this.vfx.bolt(q, this.arcPoint(u2, clamp(v + rnd(-0.4, 0.4), 0.05, 1)), { color: i % 2 ? 0x5aa8ff : 0xffffff, life: 0.1, jag: 0.25, segs: 8 }); }
    for (let i = 0; i < 8; i++) this.g.fx.spark.emit(q.x, q.y, q.z, out.x * rnd(2, 4) + rnd(-1, 1), rnd(-0.5, 2), out.z * rnd(2, 4) + rnd(-1, 1), rnd(0.2, 0.35), 0.05, 0.015, 0xffffff, 0x4a9cff, 0.9, 0, -2, 1);
    for (let i = 0; i < 6; i++) this.g.fx.spark.emit(q.x, q.y, q.z, out.x * rnd(1.5, 3.5) + rnd(-1, 1), rnd(0.5, 2.5), out.z * rnd(1.5, 3.5) + rnd(-1, 1), rnd(0.3, 0.5), 0.06, 0.01, 0xffdf9a, 0xff9a3a, 0.9, 0, -1.5, 1);
    this.vfx.orb(q, { r: 0.28 * k, color: 0xeaf4ff, opacity: 0.6, life: 0.14, grow: 1.4 });
    this.vfx.ring(q.x, terrainH(q.x, q.z) + 0.1, q.z, { r0: 0.2, r1: 1.7 * k + 0.6, dur: 0.35, color: 0x9fd0ff, opacity: 0.7 });   // onda de protección que corre por el suelo
    this.shake(0.07 * k);
  }
  // golpe recibido (escudo del botón): la onda nace en el punto del arco que mira al atacante y una descarga le responde
  burst(from, k = 1) {
    const p = this.p;
    if (!this.sh) return;
    const u = from ? this.uOf(from.x, from.z) : 0;
    this.impact(u, 0.5, k);
    this.g.fx.sparkle(p.pos.x, p.pos.y + p.H * 0.6, p.pos.z, 0xcfeaff, 2);
    if (from) {
      this.sfx('crack');
      const q = this.arcPoint(u, 0.5);
      this.vfx.bolt(q, V(from.x, (from.y ?? p.pos.y) + 0.7, from.z), { color: 0xcfe6ff, life: 0.12, jag: 0.4, segs: 10 });
      for (const t of this.combat.inCircle(from.x, from.z, 2.5)) { this.hit(t, this.def.damage * 2); const { dx, dz } = this.awayFrom(t, p.pos.x, p.pos.z); this.combat.push(t, dx, dz, this.def.push * 1.5); }
    }
  }
}

/* ======================================================================
   ÁMBAR — TORMENTA ELÉCTRICA (botón 2, poder)
   FASE 1 · Ámbar alza un brazo al cielo: sobre ella se forma una gran nube negra que acumula electricidad, con
   relámpagos internos cada vez más intensos que iluminan el entorno.
   FASE 2 · La nube descarga: lluvia y rayos que caen sobre la zona (buscan a los enemigos), con destellos,
   truenos y luz. La lluvia APAGA EL FUEGO de la zona (poder de Ámbar contra el fuego: Tormenta Eléctrica).
   ====================================================================== */
const _flashCol = new THREE.Color(0xcfe2ff);
const _scorchGeo = new THREE.CircleGeometry(0.9, 18);
let _cloudGeo = null;
export class ElectricStormSkill extends Skill {
  begin() {
    const p = this.p, f = this.fwd, d = this.def;
    this.c = V(p.pos.x + f.x * d.ahead, 0, p.pos.z + f.z * d.ahead);
    this.c.y = terrainH(this.c.x, this.c.z);
    this.start();
    return true;
  }
  build() {
    const d = this.def;
    return [
      { name: 'acumular', dur: d.prep, enter: this.enterCharge, tick: this.tickCharge },
      { name: 'tormenta', dur: d.exec, enter: this.enterStorm, tick: this.tickStorm },
      { name: 'disipar', dur: d.recover, tick: (dt, k) => { this.armK = 1 - ease(k); this.cloudAt(1 - ease(k), 0.2 * (1 - k)); } },
    ];
  }
  cloudTop() { return this.p.pos.y + this.def.height; }
  enterCharge() {
    const d = this.def;
    if (!_cloudGeo) _cloudGeo = new THREE.SphereGeometry(1, 28, 18);
    // NUBE DE TORMENTA VOLUMÉTRICA: tres capas con el sombreador de nube (ruido fbm, bordes suaves, sin facetas):
    // base negra y densa, cúmulos que se levantan encima (algo más claros) y jirones colgantes por debajo. Cada
    // relámpago la ilumina desde dentro (uLight se acerca al azul blanco).
    const mk = (dark, light, op, sc, rise, swirl, puff) => cloudMat({ dark, light, opacity: op, scale: sc, rise, swirl, puff, vertical: false, rim: 0.12 });
    this.mats = [mk(0x07080c, 0x2a3040, 0.96, 2.2, 0.04, 0.12, 0.45), mk(0x0c0e14, 0x4a5468, 0.9, 2.8, 0.09, -0.16, 0.55), mk(0x0a0b10, 0x323a4c, 0.7, 3.4, -0.05, 0.25, 0.3)];
    this.light0 = this.mats.map((m) => m.uniforms.uLight.value.clone());
    this.mat = { opacity: 1 }; // (compatibilidad con el cálculo anterior de opacidad)
    this.cloud = new THREE.Group();
    this.puffs = [];
    const add = (mat, x, y, z, sx, sy, sz, delay) => { const m = new THREE.Mesh(_cloudGeo, mat); m.position.set(x, y, z); m.userData.s = new THREE.Vector3(sx, sy, sz); m.userData.d = delay; m.userData.ph = rnd(0, TAU); m.scale.setScalar(0.001); m.renderOrder = 5; this.cloud.add(m); this.puffs.push(m); };
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + rnd(-0.2, 0.2), r = i < 3 ? rnd(0, 1.5) : rnd(1.5, d.radius * 0.62); add(this.mats[0], Math.cos(a) * r, rnd(-0.3, 0.3), Math.sin(a) * r, rnd(2.4, 3.6), rnd(1.0, 1.5), rnd(2.4, 3.6), r / d.radius * 0.5); }
    for (let i = 0; i < 9; i++) { const a = rnd(0, TAU), r = rnd(0, d.radius * 0.45); add(this.mats[1], Math.cos(a) * r, rnd(1.0, 2.2), Math.sin(a) * r, rnd(1.8, 2.8), rnd(1.4, 2.2), rnd(1.8, 2.8), 0.25 + r / d.radius * 0.4); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = rnd(1, d.radius * 0.5); add(this.mats[2], Math.cos(a) * r, rnd(-1.3, -0.9), Math.sin(a) * r, rnd(1.2, 2), rnd(0.5, 0.8), rnd(1.2, 2), 0.45); }
    // NUBE_OSCURA (modelo): el cuerpo visible de la nube, con varias copias alrededor para que se vea desde cualquier lado
    this.models = []; const own = [];
    for (let i = 0; i < 5; i++) {
      const m = propModel('ev_nube_oscura');
      if (!m) break;
      const a = (i / 4) * TAU, r = i === 4 ? 0 : d.radius * 0.42, sc = i === 4 ? 6.4 : 4;
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.material = o.material.clone(); own.push(o.material);
        o.material.color.setHex(0x8b93ad); o.material.roughness = 1;
        o.material.emissive = new THREE.Color(0x000000); o.material.emissiveMap = o.material.map;
        o.geometry.userData.shared = true;
      });
      m.position.set(i === 4 ? 0 : Math.cos(a) * r, i === 4 ? -3.2 : -1.8, i === 4 ? 0 : Math.sin(a) * r);
      m.userData.sc = sc; m.userData.center = i === 4; m.scale.setScalar(0.001);
      this.cloud.add(m); this.models.push(m);
    }
    this.modelMats = own;
    this.track({ kill: () => { for (const m of this.mats) m.dispose(); for (const m of own) m.dispose(); } });
    this.cloudK = 0;
    this.cloud.scale.setScalar(1);
    this.prop(this.cloud);
    // luz de los relámpagos: ilumina el escenario con cada descarga
    this.light = new THREE.PointLight(0x9fc8ff, 0, d.radius * 3.5, 1.6);
    this.prop(this.light);
    this.dark = this.v2.ambience({ color: '#1a2238', alpha: 0.35, blend: 'multiply', exposure: 0.85, dur: d.prep + d.exec + d.recover, fin: d.prep * 0.8, fout: d.recover });
    this.flashK = 0; this.innerT = 0;
    this.armK = 0;
    this.sfx('wind');
    // un brazo alzado hacia el cielo, el otro algo abierto
    this.setBones((B, dt, t, fx) => {
      const e = this.armK;
      fx.rot(B.upper_arm_R, 1, 0, 0, -2.7 * e); fx.rot(B.upper_arm_R, 0, 0, 1, -0.25 * e);
      fx.rot(B.forearm_R, 1, 0, 0, -0.2 * e);
      fx.rot(B.upper_arm_L, 0, 0, 1, 0.45 * e);
      fx.rot(B.wing_R_1, 0, 0, 1, -0.5 * e); fx.rot(B.wing_L_1, 0, 0, 1, 0.3 * e);
      fx.rot(B.head, 1, 0, 0, -0.35 * e);  // mira a la nube
    });
    ui.banner('find', '⛈️ Tormenta Eléctrica', 'La nube se carga de electricidad…');
  }
  // nube encima de Ámbar (sigue a la heroína) con su tamaño k y brillo interno g
  cloudAt(k, g) {
    const p = this.p, H = this.cloudTop();
    this.cloud.position.set(lerp(p.pos.x, this.c.x, 0.5), H, lerp(p.pos.z, this.c.z, 0.5));
    // FORMACIÓN: cada masa crece a su ritmo (de dentro afuera y de abajo arriba) y luego hierve despacio
    this.cloudK = k;
    const tt = this.t;
    for (const m of this.puffs) {
      const e = clamp((k - m.userData.d * 0.6) / 0.55, 0, 1), ee = e * e * (3 - 2 * e), s = m.userData.s, b = 1 + 0.06 * Math.sin(tt * 1.3 + m.userData.ph);
      m.scale.set(Math.max(0.001, s.x * ee * b), Math.max(0.001, s.y * ee * (2 - b)), Math.max(0.001, s.z * ee * b));
    }
    this.cloud.rotation.y += 0.0035;
    // las copias del modelo miran a la cámara (el modelo es poco profundo) y crecen con la nube
    const cam = this.g.camera.position;
    for (const m of this.models || []) {
      const e = clamp(k * 1.25 - (m.userData.center ? 0 : 0.2), 0, 1), pulse = 1 + 0.04 * Math.sin(tt * 2 + m.userData.sc);
      m.scale.setScalar(Math.max(0.001, m.userData.sc * e * pulse));
      m.rotation.y = Math.atan2(cam.x - this.cloud.position.x, cam.z - this.cloud.position.z) - this.cloud.rotation.y;
    }
    this.flashK = Math.max(0, this.flashK - 1 / 60 * 6);
    // nube negra: solo se ilumina por dentro con los relámpagos (y un leve resplandor mientras se carga)
    const fl = this.flashK * this.flashK, glow = g * 0.12 + fl;
    this.mats.forEach((m, i) => { m.uniforms.uT.value = tt; m.uniforms.uLight.value.copy(this.light0[i]).lerp(_flashCol, Math.min(1, glow * (i === 2 ? 0.9 : 0.75))); m.uniforms.uOp.value = [0.96, 0.9, 0.7][i] * Math.min(1, k * 1.6); });
    for (const m of this.modelMats || []) m.emissive.setRGB(0.05 + fl * 0.75 + g * 0.08, 0.07 + fl * 0.85 + g * 0.1, 0.14 + fl + g * 0.16);
    this.boltLight = Math.max(0, (this.boltLight || 0) - 1 / 60 * 7);
    if (this.boltLight <= 0.01) this.light.position.copy(this.cloud.position).y -= 1;
    this.light.intensity = (g * 3 + this.flashK * 26 + this.boltLight * 40) * k;
  }
  innerBolt(power) {
    const o = this.cloud.position, R = this.def.radius * 0.5;
    const a = V(o.x + rnd(-R, R), o.y + rnd(-0.6, 0.4), o.z + rnd(-R, R)), b = V(o.x + rnd(-R, R), o.y + rnd(-0.8, 0.3), o.z + rnd(-R, R));
    this.vfx.bolt(a, b, { color: 0xbfe0ff, life: 0.09, jag: 0.6, segs: 10 });
    this.flashK = Math.max(this.flashK, 0.35 * power);
  }
  tickCharge(dt, k) {
    this.armK = ease(Math.min(1, k * 2.5));
    this.cloudAt(ease(Math.min(1, k * 1.4)), 0.15 + 0.6 * k);
    this.innerT -= dt;
    if (this.innerT <= 0) { this.innerT = lerp(0.35, 0.06, k); this.innerBolt(k); if (Math.random() < k * 0.5) this.sfx('crack'); }
    // energía que sube del brazo alzado a la nube
    const h = boneWorld(this, 'hand_R') || this.center(1.05);
    if (Math.random() < 0.3 + 0.5 * k) this.g.fx.spark.emit(h.x, h.y, h.z, rnd(-0.5, 0.5), rnd(3, 6), rnd(-0.5, 0.5), rnd(0.3, 0.6), 0.06, 0.02, 0xdff0ff, 0x3a8cff, 0.9, 0, -4, 1);
    if (k > 0.55 && Math.random() < 0.08) this.vfx.bolt(h, V(this.cloud.position.x, this.cloud.position.y - 1, this.cloud.position.z), { color: 0x8ac4ff, life: 0.08, jag: 0.8, segs: 10 });
  }
  enterStorm() {
    this.strikeT = 0; this.douseT = 0;
    this.doused = 0;
    this.sfx('boom');
    this.shake(0.15);
    if (this.g.cores) { const cp = this.cloud.position, hp = new THREE.Vector3(); this.heart = this.g.cores.stormHeart(() => hp.set(cp.x, cp.y - 1.1, cp.z), this.def.exec + this.def.recover); } // núcleo eléctrico en el corazón de la nube (solo dibujo)
    ui.banner('find', '⛈️ ¡Tormenta!', 'Lluvia y rayos sobre la zona');
  }
  strike(at) {
    if (this.heart && this.heart.alive) this.heart.flash(1); // el núcleo late con cada rayo (solo dibujo)
    const top = V(this.cloud.position.x + rnd(-1.5, 1.5), this.cloud.position.y - 0.8, this.cloud.position.z + rnd(-1.5, 1.5));
    realBolt(this, top, at, { r: 0.13, branches: 2 + Math.floor(Math.random() * 3) });
    // luz del relámpago en el punto de impacto (ilumina al enemigo y al suelo) y marca quemada que se enfría
    this.light.position.set(at.x, at.y + 2, at.z); this.boltLight = 1;
    const sc = new THREE.Mesh(_scorchGeo, new THREE.MeshBasicMaterial({ color: 0x0a0a12, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    sc.rotation.x = -Math.PI / 2; sc.position.set(at.x, terrainH(at.x, at.z) + 0.04, at.z); sc.scale.setScalar(rnd(0.9, 1.4)); sc.userData.own = true;
    this.vfx.add(sc, 2.4, (it) => { sc.material.opacity = 0.55 * (1 - it.t / 2.4); if (it.t > 2.35) sc.material.dispose(); });
    this.vfx.ring(at.x, null, at.z, { r0: 0.3, r1: 2.6, dur: 0.35, color: 0x9fd0ff });
    this.vfx.orb(V(at.x, at.y + 0.3, at.z), { r: 0.8, color: 0xdff0ff, opacity: 0.8, life: 0.12 });
    this.vfx.sparks(at.x, at.y + 0.2, at.z, 0xcfe6ff, 8, 3.5);
    this.flashK = 1;
    if (Math.random() < 0.6) this.sfx('crack');
    this.shake(0.06);
    if (Math.random() < 0.35) this.v2.ambience({ color: '#ffffff', alpha: 0.22, blend: 'screen', exposure: 1, dur: 0.06, fin: 0.01, fout: 0.12 }); // destello del relámpago
    for (const t of this.combat.inCircle(at.x, at.z, this.def.strikeR)) {
      this.hit(t, this.def.boltDamage);
      const { dx, dz } = this.awayFrom(t, at.x, at.z);
      this.combat.push(t, dx, dz, 4);
    }
  }
  tickStorm(dt, k) {
    const d = this.def, fx = this.g.fx;
    this.armK = 1;
    this.cloudAt(1, 0.7);
    const o = this.cloud.position, R = d.radius;
    // LLUVIA: gotas que caen de la nube sobre toda la zona
    for (let i = 0; i < 26; i++) {
      const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
      fx.water.emit(x, o.y - 0.8 - rnd(0, 2), z, rnd(-0.3, 0.3), -rnd(14, 18), rnd(-0.3, 0.3), rnd(0.35, 0.6), 0.035, 0.03, 0xbfd8ff, 0x8ab0e0, 0.6, 0, 0, 0);
    }
    if (Math.random() < 0.5) { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; this.g.fx.splash(x, terrainH(x, z), z, 2, 0.3); }
    // RAYOS: buscan a los enemigos de la zona; si no hay, caen repartidos
    this.strikeT -= dt;
    if (this.strikeT <= 0) {
      this.strikeT = 1 / d.boltsPerSec * rnd(0.6, 1.4);
      const foes = this.combat.inCircle(o.x, o.z, R + 1);
      const t = foes.length && Math.random() < 0.7 ? foes[Math.floor(Math.random() * foes.length)] : null;
      let at;
      if (t) at = V(t.pos.x, t.pos.y + 0.2, t.pos.z);
      else { const a = rnd(0, TAU), r = Math.sqrt(Math.random()) * R; at = V(o.x + Math.cos(a) * r, 0, o.z + Math.sin(a) * r); at.y = terrainH(at.x, at.z); }
      this.strike(at);
    }
    this.innerT -= dt;
    if (this.innerT <= 0) { this.innerT = 0.12; this.innerBolt(0.6); }
    // la lluvia apaga el fuego de la zona
    this.douseT -= dt;
    if (this.douseT <= 0) { this.douseT = 0.4; this.doused += douseFires(this.g, o.x, o.z, R); }
  }
}

/* ======================================================================
   DONA — GRIETAS CARMESÍ (Luna de Sangre, fase de carga)
   Mancha plana en el suelo con un dibujo de grietas ramificadas; un sombreador las va revelando desde el centro
   (uReveal 0 → 1) y hace latir la energía roja que sale de ellas. Devuelve también puntos sobre las grietas
   para que broten partículas de ellas.
   ====================================================================== */
let _crackTex = null, _crackPts = null;
function crackTexture() {
  if (_crackTex) return _crackTex;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  _crackPts = [];
  const branch = (x, y, a, len, w, depth) => {
    let cx = x, cy = y;
    const steps = Math.round(len / 10);
    for (let i = 0; i < steps; i++) {
      a += rnd(-0.45, 0.45);
      const nx = cx + Math.cos(a) * 10, ny = cy + Math.sin(a) * 10;
      g.strokeStyle = '#fff'; g.lineWidth = Math.max(1, w * (1 - i / steps * 0.7)); g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(nx, ny); g.stroke();
      if (i % 3 === 0) _crackPts.push([(nx / S - 0.5) * 2, (ny / S - 0.5) * 2]);
      if (depth < 3 && Math.random() < 0.13) branch(nx, ny, a + (Math.random() < 0.5 ? 1 : -1) * rnd(0.5, 1.1), len * rnd(0.3, 0.55), w * 0.6, depth + 1);
      cx = nx; cy = ny;
      if (Math.hypot(cx - S / 2, cy - S / 2) > S * 0.48) break;
    }
  };
  for (let i = 0; i < 9; i++) branch(S / 2, S / 2, (i / 9) * TAU + rnd(-0.2, 0.2), S * rnd(0.4, 0.5), 7, 0);
  _crackTex = new THREE.CanvasTexture(c);
  return _crackTex;
}
export function crackDecal(radius) {
  const tex = crackTexture();
  const U = { uMap: { value: tex }, uReveal: { value: 0 }, uT: { value: 0 }, uOp: { value: 1 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D uMap; uniform float uReveal; uniform float uT; uniform float uOp; varying vec2 vUv;
      void main(){
        float c = texture2D(uMap, vUv).r;
        float d = length(vUv - 0.5) * 2.0;
        float shown = smoothstep(uReveal + 0.03, uReveal - 0.05, d);        // se extiende desde el centro
        float front = smoothstep(0.12, 0.0, abs(d - uReveal)) * step(d, uReveal + 0.03);
        float pulse = 0.7 + 0.3 * sin(uT * 9.0 - d * 14.0);
        vec3 col = mix(vec3(0.35, 0.0, 0.02), vec3(1.0, 0.18, 0.1), c) * (pulse + front * 1.5);
        float a = c * shown * (0.75 + 0.25 * pulse) + front * c;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0) * uOp);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -4,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = 3;
  m.userData.own = true;
  return { m, U, mat, pts: _crackPts, radius, dispose() { m.geometry.dispose(); mat.dispose(); } };
}

export const POWER3_CLASSES = { overload: OverloadShieldSkill, estorm: ElectricStormSkill };
