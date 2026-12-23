/* LA COLA DE KAIRO ALARGADA: el tramo que se estira en el coletazo, con el mismo aspecto que su cola (cresta de
   cristales verdes, vientre negro granulado y bandas doradas), la onda muscular que la recorre, la estela del azote y
   las grietas del impacto. Solo es apariencia: el agarre, el daño y los tiempos son los de siempre. */
import * as THREE from 'three';

const TAU = Math.PI * 2;
const FILAS = 5, ANILLOS = 30, PUAS = FILAS * ANILLOS, RASTRO = 7;
const dorada = (a) => a % 6 === 2 || a % 6 === 3; // cada seis anillos, una banda ancha de placas doradas (como las de su cola)
const rnd = (a, b) => a + Math.random() * (b - a);

// piel: a lo ancho de la textura se da la vuelta a la cola (0,25 = vientre · 0,75 = lomo)
let _piel = null;
function pielTex() {
  if (_piel) return _piel;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#1c100c'; g.fillRect(0, 0, 256, 256);
  // vientre: granos negros con un filo de luz
  for (let y = 0; y <= 20; y++) for (let x = 0; x <= 20; x++) {
    const cx = x * 13 + (y % 2) * 6.5, cy = y * 13;
    g.fillStyle = (x + y) % 3 ? '#2b1a12' : '#3a241a'; g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,190,140,0.14)'; g.beginPath(); g.arc(cx - 1.5, cy - 2, 2.2, 0, TAU); g.fill();
  }
  const hoja = (cx, cy, an, al, color) => { g.fillStyle = color; g.beginPath(); g.moveTo(cx, cy + al); g.lineTo(cx - an, cy - al * 0.2); g.lineTo(cx, cy - al * 0.6); g.lineTo(cx + an, cy - al * 0.2); g.closePath(); g.fill(); };
  // lomo y costados: hojas verdes puntiagudas (dan la vuelta casi entera; debajo queda el vientre)
  for (let y = 0; y <= 14; y++) for (let x = 0; x < 11; x++) {
    const cx = (122 + x * 16 + (y % 2) * 8) % 256, cy = y * 19;
    hoja(cx, cy, 10, 17, ['#23741e', '#3da62e', '#62cc42'][(x + y * 2) % 3]);
  }
  // bandas doradas en ángulo que abrazan la cola
  for (let y = 0; y < 2; y++) for (let x = 0; x <= 16; x++) {
    hoja(x * 16, y * 128 + 40 + Math.abs((x % 8) - 4) * 3, 11, 22, '#b5761a'); hoja(x * 16, y * 128 + 37 + Math.abs((x % 8) - 4) * 3, 7, 15, '#f7bc38');
  }
  _piel = new THREE.CanvasTexture(c);
  _piel.wrapS = _piel.wrapT = THREE.RepeatWrapping; _piel.colorSpace = THREE.SRGBColorSpace;
  return _piel;
}

export function colaKairo(skill, N) {
  const scene = skill.g.scene, v2 = skill.v2;
  const tube = v2.tube({ n: N, radial: 12, r0: 0.2, r1: 0.11, rough: 0.55, map: pielTex(), uvRepeat: 6 });
  // ONDA MUSCULAR: un abultamiento que recorre la cola; `apoyo` la engorda entera al apretar o golpear
  let onda = -1, apoyo = 0;
  const grosor = (u) => (0.2 - 0.09 * u) * (1 + apoyo + (onda < 0 ? 0 : 0.6 * Math.exp(-(((u - onda) / 0.085) ** 2))));
  tube.radius = grosor;

  const gPua = new THREE.ConeGeometry(0.075, 0.25, 4); gPua.translate(0, 0.09, 0); gPua.scale(1, 1, 0.45);
  const mPua = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x161204, flatShading: true });
  const puas = new THREE.InstancedMesh(gPua, mPua, PUAS);
  const verdes = [0x2f8f22, 0x4cb830, 0x7ad84a, 0x237a1c].map((h) => new THREE.Color(h));
  const oro = new THREE.Color(0xffc21a);
  for (let j = 0; j < PUAS; j++) puas.setColorAt(j, dorada(Math.floor(j / FILAS)) ? oro : verdes[(j * 7) % verdes.length]);
  puas.frustumCulled = false; puas.visible = false; puas.castShadow = true; scene.add(puas);

  // ESTELA del azote: copias tenues de la cola unos fotogramas por detrás
  const eco = v2.tube({ n: N, radial: 6, r0: 0.16, r1: 0.08, color: 0xc8ff7a, emissive: 0x5a9a10 });
  eco.mat.transparent = true; eco.mat.depthWrite = false; eco.mat.opacity = 0; eco.show(false);
  const rastro = [];

  const o = new THREE.Object3D(), dir = new THREE.Vector3(), arriba = new THREE.Vector3(0, 1, 0), lomo = new THREE.Vector3(), lado = new THREE.Vector3(), n = new THREE.Vector3();
  let muerta = false;
  return {
    get dead() { return muerta; },
    set(pts, { pulso = -1, firme = 0, estela = 0, visible = true } = {}) {
      if (muerta) return;
      onda = pulso; apoyo = firme;
      tube.set(pts); tube.show(visible);
      const marco = (i) => { // dirección de la cola en i, su "lomo" (hacia arriba) y su costado
        dir.subVectors(pts[Math.min(N - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
        lomo.copy(arriba).addScaledVector(dir, -dir.y); if (lomo.lengthSq() < 1e-4) lomo.set(1, 0, 0); lomo.normalize();
        lado.crossVectors(dir, lomo);
      };
      // cresta: cinco hileras de cristales inclinados hacia la punta; al paso de la onda se erizan
      for (let j = 0; j < PUAS; j++) {
        const anillo = Math.floor(j / FILAS), fila = (j % FILAS) - (FILAS - 1) / 2;
        const u = 0.012 + (anillo / ANILLOS) * 0.96 + (fila % 2 ? 0.014 : 0);
        const i = Math.min(N - 2, Math.floor(u * (N - 1))), f = u * (N - 1) - i;
        marco(i);
        const eriza = onda < 0 ? 0 : Math.exp(-(((u - onda) / 0.1) ** 2));
        n.copy(lomo).multiplyScalar(Math.cos(fila * 0.72)).addScaledVector(lado, Math.sin(fila * 0.72));
        o.position.lerpVectors(pts[i], pts[i + 1], f).addScaledVector(n, grosor(u) * 0.84);
        const oroAqui = dorada(anillo);
        n.addScaledVector(dir, (oroAqui ? 1.7 : 1) - 0.8 * eriza).normalize(); // las placas doradas van más pegadas
        o.quaternion.setFromUnitVectors(arriba, n);
        const t = (1 - Math.abs(fila) * 0.13) * (1 - u * 0.45) * (1 + 0.55 * eriza);
        o.scale.set(t * (oroAqui ? 1.6 : 1), t * (oroAqui ? 0.8 : 1), t * (oroAqui ? 1.6 : 1)); o.updateMatrix(); puas.setMatrixAt(j, o.matrix);
      }
      puas.instanceMatrix.needsUpdate = true;
      puas.visible = visible;

      const copia = rastro.length >= RASTRO ? rastro.shift() : pts.map(() => new THREE.Vector3());
      pts.forEach((p, i) => copia[i].copy(p)); rastro.push(copia);
      const ver = visible && estela > 0.02 && rastro.length > 3;
      if (ver) { eco.set(rastro[Math.max(0, rastro.length - 5)]); eco.mat.opacity = 0.4 * estela; }
      eco.show(ver);
    },
    kill() {
      if (muerta) return;
      muerta = true; tube.kill(); eco.kill();
      scene.remove(puas); puas.geometry.dispose(); puas.material.dispose();
    },
  };
}

// GRIETAS en el suelo donde azota: aparecen de golpe y se van apagando, con cascotes que saltan
let _grieta = null;
function grietaTex() {
  if (_grieta) return _grieta;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.lineCap = 'round';
  const rama = (x, y, a, largo, w) => {
    for (let i = 0; i < 6 && w > 0.6; i++) {
      const nx = x + Math.cos(a) * largo / 6, ny = y + Math.sin(a) * largo / 6;
      g.strokeStyle = '#2a1b10'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      x = nx; y = ny; a += rnd(-0.5, 0.5); w *= 0.76;
      if (i === 2 && w > 1.4) rama(x, y, a + (Math.random() < 0.5 ? -0.9 : 0.9), largo * 0.45, w * 0.7);
    }
  };
  for (let k = 0; k < 9; k++) rama(128, 128, (k / 9) * TAU + rnd(-0.2, 0.2), rnd(85, 120), rnd(8, 12));
  _grieta = new THREE.CanvasTexture(c); _grieta.colorSpace = THREE.SRGBColorSpace;
  return _grieta;
}

export function grietas(skill, x, y, z, radio) {
  const grupo = skill.vfx.group;
  const mat = new THREE.MeshBasicMaterial({ map: grietaTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const suelo = new THREE.Mesh(new THREE.PlaneGeometry(radio * 2, radio * 2), mat);
  suelo.rotation.set(-Math.PI / 2, 0, rnd(0, TAU)); suelo.position.set(x, y + 0.05, z);
  const roca = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.9, flatShading: true });
  const geo = new THREE.IcosahedronGeometry(0.13, 0);
  const cascotes = Array.from({ length: 14 }, (_, i) => {
    const m = new THREE.Mesh(geo, roca), a = (i / 14) * TAU + rnd(-0.2, 0.2), v = rnd(2, 4.5);
    m.position.set(x, y + 0.15, z); m.scale.setScalar(rnd(0.5, 1.3));
    m.userData.v = new THREE.Vector3(Math.cos(a) * v, rnd(3, 6), Math.sin(a) * v);
    grupo.add(m); return m;
  });
  grupo.add(suelo);
  const vida = 2.4;
  let t = 0;
  skill.linger({
    life: vida,
    update: (dt) => {
      t += dt;
      suelo.scale.setScalar(Math.min(1, 0.4 + t * 8));
      mat.opacity = Math.min(1, (vida - t) / 1.2);
      for (const m of cascotes) {
        const v = m.userData.v; v.y -= 18 * dt;
        m.position.addScaledVector(v, dt); m.rotation.x += dt * 9; m.rotation.z += dt * 7;
        if (m.position.y < y + 0.06) { m.position.y = y + 0.06; v.set(0, 0, 0); m.rotation.set(0, 0, 0); }
      }
    },
    end: () => { grupo.remove(suelo, ...cascotes); suelo.geometry.dispose(); mat.dispose(); geo.dispose(); roca.dispose(); },
  });
}
