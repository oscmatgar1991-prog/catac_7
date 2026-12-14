import * as THREE from 'three';

/* ======================================================================
   RESCATE CON BURBUJAS DE ENERGÍA
   Sustituye al antiguo "cargar a la víctima" (que la colgaba del cuerpo del héroe).
   · Cada víctima rescatada tiene SU PROPIA burbuja: solo la envuelve a ella (el héroe nunca entra; su escudo
     original no se toca, son cosas independientes).
   · Mientras se transporta, la víctima va EN MINIATURA dentro de una burbuja pequeña (radio ≤ 36 cm): la pantalla
     queda despejada. La burbuja nace a tamaño real, encoge y vuela a su puesto.
   · Puestos: a los lados del héroe según la CÁMARA (izquierda/derecha alternando, y hacia arriba si son varios), un
     poco más lejos que él: nunca delante de la cámara ni sobre el centro de la vista. Se calculan relativos al héroe,
     así que correr o volar no las rezaga hacia la cámara.
   · Al entregar en el Centro de Vida la burbuja se expande, se desvanece y suelta a la víctima.
   La lista lógica de rescatados sigue siendo player.carrying (contador, capacidad, portal y entrega igual).
   · Una burbuja puede tener otro DUEÑO (owner = { pos, facing }): el clon rastreador de Bada lleva así a su
     propia víctima; la burbuja le sigue a él (no cuenta en player.carrying).
   ====================================================================== */

const TAU = Math.PI * 2;
const MINI = 0.36;          // radio máximo de la burbuja mientras acompaña al héroe
const MINI_MANY = 0.3;      // con cuatro o más, algo más pequeñas
const SIDE = 1.05;          // separación lateral respecto al héroe

const bubbleGeo = new THREE.SphereGeometry(1, 48, 32);
function bubbleMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uA: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: `uniform float uT; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        vP = position;
        vec3 p = position * (1.0 + 0.012 * sin(uT * 3.0 + position.y * 6.0)); // la superficie respira apenas
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float uT; uniform float uA; uniform float uFlash; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){
        float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.6);
        // reflejos irisados (cian → violeta → dorado) que giran despacio por la superficie
        float h = f * 2.2 + vP.y * 1.5 + uT * 0.25;
        vec3 iri = 0.5 + 0.5 * cos(6.2831 * (h + vec3(0.0, 0.33, 0.67)));
        vec3 c = mix(vec3(0.55, 0.9, 1.0), iri, 0.35) * (0.9 + 0.5 * rim);
        // ondas de energía finas que suben
        float wave = smoothstep(0.92, 1.0, sin(vP.y * 14.0 - uT * 3.0) * 0.5 + 0.5) * 0.25;
        // brillo especular fijo (da volumen de pompa)
        float spec = smoothstep(0.975, 1.0, dot(normalize(vP), normalize(vec3(-0.4, 0.7, 0.55))));
        float a = (0.05 + rim * 0.62 + wave * (0.3 + rim) + spec * 0.55 + uFlash * 0.4) * uA; // centro casi transparente
        gl_FragColor = vec4(c + spec + uFlash * 0.6, clamp(a, 0.0, 0.9));
      }`,
  });
}

export class RescueBubbles {
  constructor(game) {
    this.g = game;
    this.list = [];          // { v, r, h, mesh, mat, off, t, yaw, owner }
  }
  has(v) { return this.list.some((b) => b.v === v); }

  // tamaño de la burbuja a partir del modelo real de la víctima (en reposo, sin girar)
  // Se mide ya en la postura que tendrá dentro de la burbuja (brazos, bastón...): radio = punto más lejano del
  // cuerpo respecto al eje vertical de la víctima (así girar o balancearse no la saca de la burbuja).
  measure(v) {
    const root = v.root, rot = root.rotation.clone();
    if (v.update) v.update(0); // aplica la postura 'carried'
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    // solo el cuerpo: sin el marcador "!" que flota encima ni otros sprites
    const box = new THREE.Box3(), tmp = new THREE.Box3();
    root.traverse((o) => {
      if (!o.isMesh || o.isSprite || o === v.marker || !o.visible) return;
      for (let q = o; q && q !== root; q = q.parent) if (q === v.marker || q.isSprite) return;
      o.geometry.computeBoundingBox();
      tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
      box.union(tmp);
    });
    const s = box.isEmpty() ? new THREE.Vector3(0.5, v.height || 1, 0.5) : box.getSize(new THREE.Vector3());
    const o = root.getWorldPosition(new THREE.Vector3());
    const cy = box.isEmpty() ? s.y / 2 : (box.min.y + box.max.y) / 2 - o.y; // altura del centro sobre los pies
    let far = 0;
    const p = new THREE.Vector3(), c = new THREE.Vector3(o.x, o.y + cy, o.z);
    root.traverse((m) => {
      if (!m.isMesh || m === v.marker || !m.visible) return;
      for (let q = m; q && q !== root; q = q.parent) if (q === v.marker || q.isSprite) return;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); far = Math.max(far, p.distanceTo(c)); }
    });
    root.rotation.copy(rot);
    const h = cy * 2;
    return { h, r: Math.max(far, s.y * 0.5) + 0.14 }; // 14 cm de margen: el balanceo nunca la saca
  }

  // F junto a una víctima: la burbuja nace alrededor de ella
  add(v, owner = null) {
    if (this.has(v)) return null;
    const { h, r } = this.measure(v);
    const mat = bubbleMat();
    const mesh = new THREE.Mesh(bubbleGeo, mat);
    mesh.renderOrder = 7;
    mesh.frustumCulled = false;
    this.g.scene.attach(v.root); // la víctima es independiente del héroe
    v.root.scale.set(1, 1, 1);
    v.root.rotation.set(0, v.root.rotation.y, 0);
    const base = new THREE.Vector3();
    v.root.getWorldPosition(base);
    const pos = base.clone(); pos.y += h * 0.5 + 0.12;
    mesh.position.copy(pos); mesh.scale.setScalar(0.001);
    this.g.scene.add(mesh);
    const anchor = owner ? owner.pos : this.g.player.pos;
    const b = { v, r, h, mesh, mat, off: pos.clone().sub(anchor), t: 0, yaw: v.root.rotation.y, ph: Math.random() * TAU, owner };
    this.list.push(b);
    // destello de energía al activarse
    const vfx = this.g.vfx, fx = this.g.fx;
    vfx.ring(base.x, base.y + 0.05, base.z, { r0: 0.2, r1: r * 2.2, dur: 0.45, color: 0x9ae8ff, opacity: 0.75 });
    vfx.ring(pos.x, pos.y, pos.z, { r0: 0.1, r1: r * 1.6, dur: 0.35, color: 0xffffff, opacity: 0.5 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; fx.sparkle(pos.x + Math.cos(a) * r, pos.y + (Math.random() - 0.5) * r, pos.z + Math.sin(a) * r, i % 2 ? 0x9ae8ff : 0xffffff, 1.6); }
    return b;
  }

  // entrega: la burbuja se expande, destella y desaparece; la víctima baja al suelo
  release(v, groundY) {
    const i = this.list.findIndex((b) => b.v === v);
    if (i < 0) return;
    const b = this.list[i];
    this.list.splice(i, 1);
    const vfx = this.g.vfx, fx = this.g.fx, p = b.mesh.position.clone(), r = b.mesh.scale.x, mesh = b.mesh, mat = b.mat;
    v.root.scale.setScalar(1);
    v.root.position.set(p.x, groundY, p.z);
    v.root.rotation.set(0, b.yaw, 0);
    vfx.ring(p.x, groundY + 0.05, p.z, { r0: 0.3, r1: r * 2.6, dur: 0.5, color: 0x9ae8ff, opacity: 0.7 });
    for (let k = 0; k < 18; k++) { const a = Math.random() * TAU, e = Math.random() * Math.PI; fx.sparkle(p.x + Math.cos(a) * Math.sin(e) * r, p.y + Math.cos(e) * r, p.z + Math.sin(a) * Math.sin(e) * r, k % 3 ? 0x9ae8ff : 0xffe070, 2.2); }
    // la burbuja ya no sigue a nadie: se hincha y se desvanece en 0,45 s (vfx la retira y libera su material)
    this.g.scene.remove(mesh);
    mesh.userData.own = true;
    const life = 0.45, a0 = mat.uniforms.uA.value;
    vfx.add(mesh, life, (it) => {
      const k = it.t / life;
      mat.uniforms.uT.value += 0.016;
      mat.uniforms.uFlash.value = Math.max(0, 1 - k * 2);
      mat.uniforms.uA.value = a0 * (1 - k * k);
      mesh.scale.setScalar(r * (1 + 0.35 * Math.sin(k * Math.PI * 0.5)));
    });
  }

  // quita la burbuja SIN entregar (el clon desaparece antes de llegar): la víctima queda libre donde estaba
  drop(v) {
    const i = this.list.findIndex((b) => b.v === v);
    if (i < 0) return null;
    const b = this.list[i];
    this.list.splice(i, 1);
    this.g.scene.remove(b.mesh); b.mat.dispose();
    b.v.root.scale.setScalar(1);
    return b.mesh.position.clone();
  }

  clear() {
    for (const b of this.list) { this.g.scene.remove(b.mesh); b.mat.dispose(); }
    for (const b of this.list) b.v.root.scale.setScalar(1);
    this.list.length = 0;
  }

  update(dt) {
    if (!this.list.length) return;
    const cam = this.g.camera.getWorldDirection(this.dir || (this.dir = new THREE.Vector3()));
    const l = Math.hypot(cam.x, cam.z);
    if (l > 0.05) { this.fx = cam.x / l; this.fz = cam.z / l; } // mirando casi en vertical se conserva la última dirección
    const mine = this.list.filter((b) => !b.owner), theirs = this.list.filter((b) => b.owner);
    const pl = this.g.player;
    mine.forEach((b, i) => this.follow(b, i, mine.length, pl.pos, pl.H || 1.6, pl.vehicle ? 1.2 : 0, dt));
    theirs.forEach((b, i) => this.follow(b, i, theirs.length, b.owner.pos, pl.H || 1.6, 0, dt));
  }

  // lleva la burbuja nº i a su puesto junto a `p` (héroe o clon)
  follow(b, i, n, p, H, extra, dt) {
    b.t += dt;
    const fx = this.fx ?? 0, fz = this.fz ?? 1, rx = -fz, rz = fx; // delante y derecha de la cámara
    const side = i % 2 ? 1 : -1, fila = Math.floor(i / 2) % 3, col = Math.floor(i / 6);
    const lat = (SIDE + fila * 0.14 + col * 0.75 + extra) * side, back = 0.35 + fila * 0.1;
    const up = H * 0.62 + fila * 0.66 + extra;
    const tgt = this.tgt || (this.tgt = new THREE.Vector3());
    tgt.set(rx * lat + fx * back, up, rz * lat + fz * back);
    // nace alrededor de la víctima (tamaño real), encoge y vuela a su puesto; después sigue al instante al héroe
    b.off.lerp(tgt, 1 - Math.exp(-(b.t < 0.35 ? 0.5 : 7) * dt));
    if (b.off.lengthSq() > 400) b.off.copy(tgt);
    const mini = Math.min(b.r, n > 3 ? MINI_MANY : MINI);
    const shrink = Math.min(1, Math.max(0, (b.t - 0.3) / 0.5)), e = shrink * shrink * (3 - 2 * shrink);
    b.cur = b.cur === undefined || shrink < 1 ? b.r + (mini - b.r) * e : b.cur + (mini - b.cur) * Math.min(1, dt * 6);
    const k = Math.min(1, b.t / 0.35), grow = k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 4) : 1;
    const bob = Math.sin(b.t * 2.2 + b.ph) * 0.05;
    const x = p.x + b.off.x, y = p.y + b.off.y + bob * 0.5, z = p.z + b.off.z;
    const vx = dt > 0 ? (x - b.mesh.position.x) / dt : 0, vz = dt > 0 ? (z - b.mesh.position.z) / dt : 0;
    b.mesh.position.set(x, y, z);
    b.mesh.scale.setScalar(Math.max(0.001, b.cur * grow * (1 + 0.015 * Math.sin(b.t * 3 + b.ph))));
    b.mat.uniforms.uT.value = b.t;
    b.mat.uniforms.uA.value = Math.min(1, b.t / 0.3) * (1 - 0.2 * e);
    b.mat.uniforms.uFlash.value = Math.max(0, 1 - b.t / 0.4);
    // la víctima flota dentro, centrada y en miniatura; mira suavemente hacia donde avanza
    const sp = Math.hypot(vx, vz);
    if (sp > 0.6 && sp < 60) { const want = Math.atan2(vx, vz); let d = want - b.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); b.yaw += d * Math.min(1, dt * 4); }
    const s = b.cur / b.r, v = b.v;
    v.root.scale.setScalar(s);
    v.root.position.set(x, y - b.h * s * 0.5, z);
    v.root.rotation.set(Math.sin(b.t * 1.7 + b.ph) * 0.06, b.yaw, Math.sin(b.t * 1.3 + b.ph) * 0.05);
  }
}
