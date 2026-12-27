// VUELO del dron acompañante en la mina (mina.js). Navega con las mismas galerías y obstáculos que el héroe: inercia con
// aceleración y frenada, nunca se mete en la roca, el techo o las vigas, va siempre por encima del personaje, se adelanta
// a explorar cuando este se detiene y vuelve, y lanza pulsos de escaneo que señalan el camino al huevo.
import * as THREE from 'three';
import { brillo } from './interiores.js';

const VIGA = 3.55; // cara inferior de los cabeceros del entibado (mina_arte.js)
const suav = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class VueloDron {
  // plan: { altoEn, suelo, MARCOS, OBJETOS, RUTA, PUERTA_W }
  constructor(M, plan) {
    this.M = M; this.plan = plan;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.roll = 0;
    // tramos de la ruta hasta el huevo (en coordenadas de mina), con su distancia acumulada
    this.tramos = []; let s = 0;
    for (let i = 0; i + 1 < plan.RUTA.length; i++) { const [a, b] = [plan.RUTA[i], plan.RUTA[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); this.tramos.push({ a, b, l, s }); s += l; }
    this.largo = s;
    // marcas luminosas en el suelo: se encienden en orden, desde el héroe hacia el huevo
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.3, -0.26, 0, -0.06, -0.13, 0, -0.16, 0, 0, 0.3, -0.13, 0, -0.16, 0, 0, 0.06, 0, 0, 0.3, 0.13, 0, -0.16, 0.26, 0, -0.06, 0, 0, 0.3, 0, 0, 0.06, 0.13, 0, -0.16], 3));
    this.marcas = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 14);
    this.marcas.frustumCulled = false; M.grupo.add(this.marcas);
    this.luzHuevo = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.55, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.luzHuevo.visible = false; M.grupo.add(this.luzHuevo);
    this.estela = [brillo(0x6fd8ff, 0.3), brillo(0x6fd8ff, 0.22)]; for (const b of this.estela) { b.material.opacity = 0; M.grupo.add(b); }
    this.escaneo = { t: 0, r: 99 };
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.col = new THREE.Color(); this.uno = new THREE.Vector3(1, 1, 1);
  }
  empezar(P) {
    this.pos.set(P.pos.x, P.pos.y + 2.5, P.pos.z); this.vel.set(0, 0, 0); this.yaw = P.facing;
    this.quieto = 0; this.sale = 0; this.espera = 2.5; this.escaneo.t = 1.2; this.escaneo.r = 99;
  }
  // distancia recorrida de la ruta en el punto más cercano a (u, w)
  avance(u, w) {
    let mejor = 1e9, s = 0;
    for (const t of this.tramos) {
      const du = t.b[0] - t.a[0], dw = t.b[1] - t.a[1], k = Math.max(0, Math.min(1, ((u - t.a[0]) * du + (w - t.a[1]) * dw) / (t.l * t.l)));
      const d = Math.hypot(u - t.a[0] - du * k, w - t.a[1] - dw * k);
      if (d < mejor) { mejor = d; s = t.s + t.l * k; }
    }
    return { s, d: mejor };
  }
  enRuta(s) {
    const t = this.tramos.find((x) => s <= x.s + x.l) || this.tramos[this.tramos.length - 1], k = Math.max(0, Math.min(1, (s - t.s) / t.l));
    return { u: t.a[0] + (t.b[0] - t.a[0]) * k, w: t.a[1] + (t.b[1] - t.a[1]) * k, du: (t.b[0] - t.a[0]) / t.l, dw: (t.b[1] - t.a[1]) / t.l };
  }
  // techo utilizable en un punto: el de la roca, o la cara inferior de la viga que haya encima
  techo(u, w) {
    const h = this.plan.altoEn(u, w);
    if (!h) return 0;
    for (const [mu, mw, a, eje] of this.plan.MARCOS) {
      if (eje === 'w' ? Math.abs(w - mw) < 0.55 && Math.abs(u - mu) < a + 0.2 : Math.abs(u - mu) < 0.55 && Math.abs(w - mw) < a + 0.2) return Math.min(h, VIGA);
    }
    return h;
  }
  libre(u, w, m = 0.42) {
    const A = this.plan.altoEn;
    return A(u - m, w - m) && A(u + m, w - m) && A(u - m, w + m) && A(u + m, w + m);
  }
  // saca un punto de paredes, pilares y de la puerta cerrada (se desliza por ellos, sin saltos)
  sacar(p, cerrada, previo) {
    let { u, w } = this.M.local(p.x, p.z);
    if (!this.libre(u, w)) {
      const a = this.M.local(previo.x, previo.z);
      if (this.libre(u, a.w)) w = a.w; else if (this.libre(a.u, w)) u = a.u; else { u = a.u; w = a.w; }
    }
    for (const [tipo, ou, ow, a, b, alto] of this.plan.OBJETOS) {
      if (alto < 2) continue;
      const du = u - ou, dw = w - ow, rx = a + 0.4, rz = b + 0.4;
      if (Math.abs(du) < rx && Math.abs(dw) < rz) { if (rx - Math.abs(du) < rz - Math.abs(dw)) u = ou + Math.sign(du || 1) * rx; else w = ow + Math.sign(dw || 1) * rz; }
    }
    if (cerrada && u > 5.6 && u < 10.4 && w > this.plan.PUERTA_W - 0.7) w = Math.min(w, this.plan.PUERTA_W - 0.7);
    const q = this.M.punto(u, w); p.x = q.x; p.z = q.z;
    return { u, w };
  }

  // o: { dt, t, P, altoHeroe, camara, cerrada, foco (punto al que debe ir), huevo (posición del huevo sin recoger o null) }
  volar(o) {
    const { dt, t, P, altoHeroe, camara, cerrada, foco, huevo } = o, M = this.M, { suelo } = this.plan;
    const h = M.local(P.pos.x, P.pos.z), rapidez = Math.hypot(P.pos.x - (this.ax ?? P.pos.x), P.pos.z - (this.az ?? P.pos.z)) / Math.max(dt, 0.001);
    this.ax = P.pos.x; this.az = P.pos.z;
    this.quieto = rapidez < 0.6 ? this.quieto + dt : 0;
    this.espera -= dt;
    const av = this.avance(h.u, h.w);
    // EXPLORAR: con el héroe parado, se adelanta unos metros por el camino, escanea y vuelve
    if (this.sale <= 0 && this.quieto > 1.6 && this.espera <= 0 && !foco) { this.sale = 4.2; this.espera = 9; }
    if (rapidez > 2.5 && this.sale > 0) this.sale = Math.min(this.sale, 0.01);
    this.sale -= dt;
    let meta = null;
    if (foco) meta = foco.clone();
    else if (this.sale > 0 && huevo && av.d < 7) {
      for (let lejos = 5.5; lejos >= 1.5 && !meta; lejos -= 1) {
        const r = this.enRuta(Math.min(this.largo - 1.2, av.s + lejos));
        const p = M.enMina(r.u, r.w, 0); p.y = P.pos.y + altoHeroe + 0.55;
        if (this.despejado(P.pos, p, cerrada)) meta = p;
      }
    }
    const explorando = !!meta && !foco;
    if (!meta) { // acompaña: encima y un poco por delante de la cabeza
      const lead = Math.min(0.9, rapidez * 0.14);
      meta = new THREE.Vector3(P.pos.x + Math.sin(P.facing) * lead, P.pos.y + altoHeroe + 0.5, P.pos.z + Math.cos(P.facing) * lead);
    }
    // junto al huevo sube, para no ponerse delante de él
    if (!foco && huevo) { const cerca = 1 - Math.min(1, Math.max(0, (Math.hypot(meta.x - huevo.x, meta.z - huevo.z) - 2) / 2.5)); meta.y += cerca * Math.max(0, huevo.y + 2.3 - meta.y); }
    meta.y += Math.sin(t * 2.3) * 0.045 + Math.sin(t * 3.7) * 0.02; // flotación
    // inercia: muelle amortiguado con velocidad y aceleración limitadas (sin tirones ni saltos)
    const previo = this.pos.clone();
    const k = explorando ? 7 : 16, c = 2 * Math.sqrt(k);
    const ac = meta.sub(this.pos).multiplyScalar(k).addScaledVector(this.vel, -c);
    const amax = 26; if (ac.length() > amax) ac.setLength(amax);
    this.vel.addScaledVector(ac, dt);
    const vmax = explorando ? 3.4 : 9.5; if (this.vel.length() > vmax) this.vel.setLength(vmax);
    this.pos.addScaledVector(this.vel, dt);
    const l = this.sacar(this.pos, cerrada, previo);
    // altura: por encima del personaje y por debajo de techo y vigas; cambia de forma continua
    const piso = M.base + suelo(l.w), tope = piso + (this.techo(l.u, l.w) || 3.8) - 0.24;
    const cercaHeroe = Math.hypot(this.pos.x - P.pos.x, this.pos.z - P.pos.z) < 1.4;
    const minimo = cercaHeroe ? P.pos.y + altoHeroe + 0.16 : piso + 1.9;
    if (this.pos.y < minimo) { this.pos.y = suav(this.pos.y, minimo, 12, dt); this.vel.y = Math.max(0, this.vel.y); }
    if (this.pos.y > tope) { this.pos.y = Math.max(tope, this.pos.y - 3 * dt); this.vel.y = Math.min(0, this.vel.y); }
    // nunca pegado a la cámara
    const dc = this.pos.distanceTo(camara);
    if (dc < 1.1) { const q = this.pos.clone().sub(camara).setY(0).setLength((1.1 - dc) * Math.min(1, dt * 6)); this.pos.add(q); this.sacar(this.pos, cerrada, previo); }
    // actitud: mira hacia donde va (o hacia donde mira el héroe), cabecea al acelerar y alabea en los giros
    const vh = Math.hypot(this.vel.x, this.vel.z);
    let quiere = explorando && vh > 0.7 ? Math.atan2(this.vel.x, this.vel.z) : P.facing;
    if (explorando && vh <= 0.7) quiere = this.yaw + Math.sin(t * 1.3) * dt * 1.4; // mira a los lados al detenerse
    if (foco) quiere = Math.atan2(M.d.x, M.d.z);
    const giro = Math.atan2(Math.sin(quiere - this.yaw), Math.cos(quiere - this.yaw)) * (1 - Math.exp(-6 * dt));
    this.yaw += giro;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const adel = this.vel.x * fx + this.vel.z * fz, lado = this.vel.x * fz - this.vel.z * fx;
    this.pitch = suav(this.pitch, 0.08 + Math.max(-0.22, Math.min(0.3, adel * 0.055)), 7, dt);
    this.roll = suav(this.roll, Math.max(-0.3, Math.min(0.3, lado * 0.07 + (giro / Math.max(dt, 0.001)) * 0.05)), 7, dt);
    this.explorando = explorando;
    // propulsores: dos resplandores que crecen con la velocidad
    this.estela.forEach((b, i) => {
      b.position.copy(this.pos).addScaledVector(this.vel, -0.07 * (i + 1)); b.position.y -= 0.05;
      b.material.opacity = Math.min(0.55, this.vel.length() * 0.11) / (i + 1);
    });
  }
  despejado(a, b, cerrada) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
    for (let i = 1; i <= n; i++) {
      const k = i / n, { u, w } = this.M.local(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k);
      if (!this.libre(u, w) || (cerrada && u > 5.6 && u < 10.4 && w > this.plan.PUERTA_W - 0.7)) return false;
    }
    return true;
  }
  // pulsos de escaneo, marcas del camino y haz sobre el huevo
  senalar(o) {
    const { dt, t, P, uni, huevo, cerrada } = o, M = this.M, E = this.escaneo;
    E.t -= dt;
    if (E.t <= 0 && huevo) { E.t = this.explorando ? 2.4 : 5.5; E.r = 0; uni.uScanO.value.copy(this.pos); o.pip(); }
    E.r += dt * 9; uni.uScanR.value = E.r;
    const h = M.local(P.pos.x, P.pos.z), av = this.avance(h.u, h.w);
    const fin = cerrada ? this.avance(8, this.plan.PUERTA_W - 1.6).s : this.largo - 2.2;
    for (let i = 0; i < 14; i++) {
      const s = av.s + 2 + i * 1.25;
      if (!huevo || s > fin || av.d > 9) { this.marcas.setMatrixAt(i, this.m4.makeScale(0, 0, 0)); continue; }
      const r = this.enRuta(s), p = M.enMina(r.u, r.w, 0.14), a = M.enMina(r.u + r.du, r.w + r.dw, 0.14);
      this.q.setFromAxisAngle(this.M.arriba || (this.M.arriba = new THREE.Vector3(0, 1, 0)), Math.atan2(a.x - p.x, a.z - p.z));
      this.marcas.setMatrixAt(i, this.m4.compose(p, this.q, this.uno));
      const onda = Math.max(0, Math.sin(t * 5 - i * 0.7)) ** 4;
      this.marcas.setColorAt(i, this.col.setRGB(0.12, 0.75, 1).multiplyScalar(0.13 + 0.75 * onda + (Math.abs(E.r - (i * 1.25 + 2)) < 1.4 ? 0.5 : 0)));
    }
    this.marcas.instanceMatrix.needsUpdate = true; if (this.marcas.instanceColor) this.marcas.instanceColor.needsUpdate = true;
    // cuando tiene el huevo a la vista, lo marca con un haz (no lo recoge: eso lo hace el jugador)
    const ve = !!huevo && !cerrada && this.pos.distanceTo(huevo) < 12 && M.local(this.pos.x, this.pos.z).w > 44;
    this.luzHuevo.visible = ve;
    if (ve) {
      const v = huevo.clone().sub(this.pos), l = v.length();
      this.luzHuevo.position.copy(this.pos).addScaledVector(v, 0.5);
      this.luzHuevo.quaternion.setFromUnitVectors(this.M.arriba || (this.M.arriba = new THREE.Vector3(0, 1, 0)), v.normalize().negate());
      this.luzHuevo.scale.set(1, l, 1);
      this.luzHuevo.material.opacity = 0.13 + 0.07 * Math.sin(t * 5);
    }
    return ve;
  }
}
