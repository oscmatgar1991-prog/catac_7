/* TELEQUINESIS DE OBSIDIANA (Jaglion) — solo el aspecto; el daño y sus tiempos siguen en ObsidianSkill (powers.js).
   Cada fragmento es siempre la misma pieza: brota envuelto en energía oscura, queda SUSPENDIDO, se orienta hacia su
   blanco y sale disparado con la mente, acelerando. Los que van contra un enemigo llegan en el mismo instante en que
   el poder le aplica el daño; el resto barre el recorrido y se rompe al tocar el suelo o a quien encuentre. */
import * as THREE from 'three';
import { terrainH } from '../terrain.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const sat = (v) => Math.min(1, Math.max(0, v));
const Z = new THREE.Vector3(0, 0, 1);

// fragmento de obsidiana: roca astillada con volumen (20 caras), alargada en la dirección de vuelo y con cada cara
// de un tono distinto para que se lean sus aristas aunque sea casi negra
export function cristal() {
  const g = new THREE.IcosahedronGeometry(1, 0), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const azar = (a, b, c) => { const h = Math.sin(a * 91.7 + b * 37.3 + c * 53.1) * 43758.5; return h - Math.floor(h); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.65 + azar(+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)) * 0.75;
    p.setXYZ(i, x * k * 0.62, y * k * 0.5, z * k * (z > 0 ? 1.6 : 0.95));
  }
  for (let f = 0; f < p.count; f += 3) {
    const tono = 0.45 + azar(f, 2, 7) * 1.1, brillo = f % 15 === 0 ? 3.2 : 1;
    for (let j = 0; j < 3; j++) col.set([tono * brillo, tono * brillo * 0.92, tono * brillo * 1.15], (f + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export class ObsidianaTK {
  constructor(sk, ease) {
    const d = sk.def, g = sk.g, movil = navigator.maxTouchPoints > 0;
    this.sk = sk; this.ease = ease;
    this.salida = d.prep + (d.fistT || 0.3); // momento en que empieza a avanzar el poder
    const n = (this.n = movil ? 48 : 76), vida = this.salida + d.exec + d.recover + 0.5;
    this.h = sk.track(sk.v2.shards(n, { obsidian: true, life: vida }));
    this.geo = cristal(); this.h.mesh.geometry = this.geo;
    const M = this.h.mesh.material; M.vertexColors = true; M.needsUpdate = true; M.color.setHex(0x1c1630); M.emissive.setHex(0x1c0848); M.emissiveIntensity = 0.35; M.roughness = 0.16; M.metalness = 0.65;
    // halo violeta (la misma pieza, un poco mayor y vista por dentro): la separa del fondo sin taparla
    this.matHalo = new THREE.MeshBasicMaterial({ color: 0xa860ff, transparent: true, opacity: 0.55, side: THREE.BackSide, depthWrite: false });
    this.halo = new THREE.InstancedMesh(this.geo, this.matHalo, n);
    // estela: huso que queda detrás de cada pieza en vuelo
    this.geoCola = new THREE.ConeGeometry(1, 1, 6, 1, true); this.geoCola.rotateX(-Math.PI / 2); this.geoCola.translate(0, 0, -0.5);
    this.matCola = new THREE.MeshBasicMaterial({ color: 0x9a5aff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
    this.cola = new THREE.InstancedMesh(this.geoCola, this.matCola, n);
    for (const m of [this.halo, this.cola]) { m.frustumCulled = false; g.scene.add(m); }
    sk.track({ kill: () => this.quitar() });

    const p = sk.p, c = p.pos, ux = sk.dir.x, uz = sk.dir.z, base = Math.atan2(ux, uz);
    this.centro = new THREE.Vector3(c.x, c.y + p.H * 0.6, c.z);
    this.piezas = Array.from({ length: n }, (_, i) => {
      // abanico a los lados y por encima: deja libre el frente y a Jaglion a la vista
      const lado = i % 2 ? 1 : -1, a = base + lado * rnd(0.75, 2.75), R = rnd(1.7, 3.9), y = rnd(0.7, 3.4) + (R < 2.4 ? 0.9 : 0);
      const casa = new THREE.Vector3(c.x + Math.sin(a) * R, 0, c.z + Math.cos(a) * R);
      const suelo = terrainH(casa.x, casa.z);
      casa.y = Math.max(suelo + 0.5, c.y + y);
      return {
        casa, suelo, tam: i % 9 === 0 ? rnd(0.28, 0.35) : rnd(0.13, 0.21), nace: rnd(0, 0.12), fase: rnd(0, 6.28), ritmo: rnd(1.6, 3.2),
        giro: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-1.2, 1.2), rnd(0, 6.28), rnd(-1.2, 1.2))),
        eje: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), vel: rnd(0.5, 1.6) * (Math.random() < 0.5 ? -1 : 1),
        pos: new THREE.Vector3(), q: new THREE.Quaternion(), ini: null, ctrl: null, obj: null, fin: new THREE.Vector3(), D: 0, H: 0, rota: false,
      };
    });
    this.blancos = new Set();
    this.o = new THREE.Object3D(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.qa = new THREE.Quaternion();
    this.apuntarEnemigos(0);
    // el resto de piezas barre el recorrido en oleadas, después del instante de suspensión
    let k = 0;
    for (const q of this.piezas) {
      if (q.obj) continue;
      const al = rnd(5, d.length), s = rnd(-0.48, 0.48) * d.width, x = sk.o.x + ux * al - uz * s, z = sk.o.z + uz * al + ux * s;
      q.fin.set(x, terrainH(x, z) + rnd(0.1, 1.1), z);
      q.D = this.salida + 0.03 + (k++ % 30) * 0.045 + rnd(0, 0.04);
      q.H = q.D + rnd(0.42, 0.62);
    }
  }

  // cuándo llegará el frente del poder a una distancia dada (la misma curva que usa el daño)
  momentoGolpe(along) {
    const d = this.sk.def, meta = sat((along - 1) / d.length);
    let a = 0, b = 1;
    for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (this.ease(m) < meta) a = m; else b = m; }
    return this.salida + b * d.exec;
  }
  // asigna una ráfaga a cada enemigo del recorrido, para que llegue justo cuando recibe el golpe
  apuntarEnemigos(T) {
    const sk = this.sk, d = sk.def, ux = sk.dir.x, uz = sk.dir.z;
    for (const t of sk.combat.targets()) {
      if (t.dead || this.blancos.has(t) || (sk.hitSet && sk.hitSet.has(t))) continue;
      const px = t.pos.x - sk.o.x, pz = t.pos.z - sk.o.z, along = px * ux + pz * uz, lat = Math.abs(-px * uz + pz * ux);
      if (along < 0 || along > d.length + 1 || lat > d.width * 0.5 + t.radius) continue;
      this.blancos.add(t);
      const H = Math.max(this.momentoGolpe(along), T + 0.18);
      const libres = this.piezas.filter((q) => !q.obj && !q.rota && (!q.ini));
      libres.sort((a, b) => a.casa.distanceToSquared(t.pos) - b.casa.distanceToSquared(t.pos));
      const cuantas = Math.min(libres.length, t.heavy ? 12 : 6);
      for (let i = 0; i < cuantas; i++) {
        const q = libres[(i * 3) % libres.length];
        if (q.obj) continue;
        q.obj = t;
        q.H = H - rnd(0, 0.05);
        q.D = Math.max(T, q.nace + 0.3, q.H - rnd(0.3, 0.45));
        if (q.H - q.D < 0.14) q.D = q.H - 0.14;
        q.desvio = new THREE.Vector3(rnd(-0.35, 0.35), rnd(-0.3, 0.4), rnd(-0.35, 0.35));
      }
    }
  }

  meta(q, out) {
    if (!q.obj) return out.copy(q.fin);
    if (!q.obj.dead) q.fin.set(q.obj.pos.x, q.obj.pos.y + (q.obj.heavy ? 1.5 : 0.8), q.obj.pos.z).add(q.desvio); // corrige la puntería en vuelo
    return out.copy(q.fin);
  }

  romper(q, fuerte) {
    q.rota = true;
    const sk = this.sk, v = q.pos;
    if (sk.debris) sk.debris.burst(v.x, v.y, v.z, fuerte ? 2 : 1, fuerte ? 0.9 : 0.6, q.tam * 0.4);
    sk.vfx.sparks(v.x, v.y, v.z, 0xd8c0ff, fuerte ? 5 : 2, 2.6);
    if (fuerte && Math.random() < 0.35) sk.vfx.orb(v.clone(), { r: 0.28, color: 0xa060ff, opacity: 0.7, life: 0.12, grow: 2.4 });
  }

  // T = segundos desde que empezó el poder
  update(dt, T) {
    const sk = this.sk, o = this.o, v = this.v, w = this.w, qa = this.qa, fx = sk.g.fx;
    this.apuntarEnemigos(T);
    const mano = this.centro;
    for (let i = 0; i < this.n; i++) {
      const q = this.piezas[i];
      let esc = q.tam, cola = 0;
      if (q.rota || T < q.nace) esc = 0;
      else if (T < q.D) {
        // BROTA envuelta en energía oscura y queda SUSPENDIDA: flota, se balancea y acaba apuntando a su blanco
        const sube = 1 - Math.pow(1 - sat((T - q.nace) / 0.28), 3);
        const flota = Math.sin(T * q.ritmo + q.fase);
        q.pos.set(q.casa.x + Math.cos(T * 1.3 + q.fase) * 0.07, q.suelo + (q.casa.y - q.suelo) * sube + flota * 0.1 * sube, q.casa.z + Math.sin(T * 1.1 + q.fase) * 0.07);
        qa.setFromAxisAngle(q.eje, T * q.vel);
        q.q.copy(q.giro).multiply(qa);
        const apunta = sat((T - 0.2) / 0.22);
        if (apunta > 0) {
          this.meta(q, w).sub(q.pos).normalize();
          qa.setFromUnitVectors(Z, w);
          q.q.slerp(qa, apunta * apunta);
          const tira = sat(1 - (q.D - T) / 0.14); // la mente la tensa hacia atrás justo antes de soltarla
          q.pos.addScaledVector(w, -0.3 * tira);
        }
        esc *= sat((T - q.nace) / 0.14);
        if (T - q.nace < 0.2 && Math.random() < dt * 14) fx.spark.emit(q.pos.x, q.pos.y - 0.2, q.pos.z, rnd(-0.3, 0.3), rnd(0.6, 1.8), rnd(-0.3, 0.3), rnd(0.3, 0.6), 0.22, 0.04, 0x3a1470, 0x08030f, 0.9, 0, 0, 0);
        else if (Math.random() < dt * 1.6) sk.vfx.sparks(q.pos.x, q.pos.y, q.pos.z, 0xb080ff, 1, 0.5);
      } else {
        // LANZAMIENTO: curva propia con aceleración progresiva
        if (!q.ini) {
          q.ini = q.pos.clone();
          q.ctrl = q.ini.clone().sub(mano).multiplyScalar(0.45).add(q.ini).setY(q.ini.y + rnd(0.2, 1.3));
        }
        const dur = Math.max(0.12, q.H - q.D), u = sat((T - q.D) / dur), e = Math.pow(u, 2.2), m = 1 - e;
        this.meta(q, w);
        v.copy(q.pos);
        q.pos.set(q.ini.x * m * m + q.ctrl.x * 2 * m * e + w.x * e * e, q.ini.y * m * m + q.ctrl.y * 2 * m * e + w.y * e * e, q.ini.z * m * m + q.ctrl.z * 2 * m * e + w.z * e * e);
        v.subVectors(q.pos, v);
        const paso = v.length();
        if (paso > 1e-4) { q.q.setFromUnitVectors(Z, v.divideScalar(paso)); cola = Math.min(3.2, (paso / Math.max(dt, 1e-3)) * 0.075) * sat(u * 3); }
        if (u >= 1) { this.romper(q, !!q.obj); esc = 0; cola = 0; }
        else if (!q.obj) { // una pieza suelta nunca atraviesa a nadie
          for (const t of this.sk.combat.targets()) if (!t.dead && Math.abs(t.pos.x - q.pos.x) < t.radius + 0.15 && Math.abs(t.pos.z - q.pos.z) < t.radius + 0.15 && q.pos.y > t.pos.y - 0.2 && q.pos.y < t.pos.y + (t.heavy ? 3.2 : 1.8)) { this.romper(q, true); esc = 0; cola = 0; break; }
        }
      }
      o.position.copy(q.pos); o.quaternion.copy(q.q);
      o.scale.setScalar(esc + 1e-5); o.updateMatrix(); this.h.mesh.setMatrixAt(i, o.matrix);
      o.scale.setScalar(esc * 1.14 + 1e-5); o.updateMatrix(); this.halo.setMatrixAt(i, o.matrix);
      o.scale.set(esc * 0.34 * (cola > 0 ? 1 : 0) + 1e-5, esc * 0.34 * (cola > 0 ? 1 : 0) + 1e-5, cola + 1e-5); o.updateMatrix(); this.cola.setMatrixAt(i, o.matrix);
    }
    this.h.commit(); this.halo.instanceMatrix.needsUpdate = true; this.cola.instanceMatrix.needsUpdate = true;
    // hilos de fuerza mental mientras las sostiene
    if (T > 0.12 && T < this.salida + 0.35 && Math.random() < dt * 22) {
      const q = this.piezas[Math.floor(Math.random() * this.n)];
      if (!q.rota && !q.ini) sk.vfx.bolt(new THREE.Vector3(mano.x, mano.y + 0.5, mano.z), q.pos.clone(), { color: 0x9a5aff, life: 0.08, jag: 0.12, segs: 8 });
    }
  }

  quitar() {
    if (!this.halo) return;
    for (const m of [this.halo, this.cola]) { this.sk.g.scene.remove(m); m.dispose(); }
    this.matHalo.dispose(); this.matCola.dispose(); this.geoCola.dispose(); this.geo.dispose();
    this.halo = this.cola = null;
  }
  kill() {
    if (this.h) this.h.kill();
    this.h = null;
    this.quitar();
  }
}
