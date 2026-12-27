/* ZONAS PROTEGIDAS de la presentación del héroe.
   Los iconos del mapa (candado, «!», gota, vehículo, porcentaje de botiquín) son sprites del mundo y podían
   caer encima del héroe. Mientras dura la presentación no se dibujan en el mundo: se repiten, con la misma
   imagen, ordenados en columnas en la periferia de la pantalla, fuera de la silueta del héroe (se mide en cada
   fotograma sobre su malla, así que vale para cualquier héroe, pose y plano), del nombre y de las bandas de cine.
   No cambia nada del juego: al terminar, cada icono vuelve a su sitio. */
import * as THREE from 'three';

const OCULTA = 31;            // capa que la cámara no dibuja
const MUESTRAS = 1400;        // vértices del héroe que se proyectan por fotograma
const v = new THREE.Vector3();

export class ZonasIntro {
  constructor(game) {
    this.g = game; this.on = false; this.zona = null;
    this.items = new Map();   // sprite -> { el, map, visto }
  }

  update(activa) {
    if (!activa) { if (this.on) this.off(); return; }
    if (!this.on) this.start();
    const W = window.innerWidth, H = window.innerHeight, cam = this.g.camera;
    cam.updateMatrixWorld();
    this.medirHeroe(W, H);
    const lista = [];
    for (const [sp, it] of this.items) {
      let vis = !!sp.parent;
      for (let o = sp; o && vis; o = o.parent) vis = o.visible;
      if (vis && !it.visto) {
        sp.getWorldPosition(v).project(cam);
        it.visto = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      }
      if (vis && it.visto) lista.push([sp, it]); else it.el.style.display = 'none';
    }
    this.colocar(lista, W, H);
  }

  start() {
    this.on = true; this.zona = null;
    this.capa = document.createElement('div');
    this.capa.id = 'zi-capa';
    this.capa.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:30;overflow:hidden';
    document.body.appendChild(this.capa);
    const heroe = this.g.player.model && this.g.player.model.root;
    const rec = (o) => {
      if (o === heroe) return;
      const m = o.isSprite && o.material;
      if (m && m.map && m.map.image && (o.userData.hud || (m.depthTest === false && m.blending === THREE.NormalBlending))) this.alta(o);
      for (const c of o.children) rec(c);
    };
    rec(this.g.scene);
  }

  alta(sp) {
    const el = document.createElement('canvas');
    el.style.cssText = 'position:absolute;left:0;top:0;display:none';
    this.capa.appendChild(el);
    this.items.set(sp, { el, map: null, visto: false, capas: sp.layers.mask });
    sp.layers.set(OCULTA);
  }

  off() {
    this.on = false; this.zona = null;
    for (const [sp, it] of this.items) sp.layers.mask = it.capas;
    this.items.clear();
    if (this.capa) { this.capa.remove(); this.capa = null; }
    this.subtitulo(false);
  }

  // rectángulo en pantalla de todo lo que se ve del héroe (melena, orejas, colas y arma incluidas)
  medirHeroe(W, H) {
    const m = this.g.player.model, mallas = [];
    let total = 0;
    if (m && m.root) m.root.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry.attributes.position) return;
      const mt = [].concat(o.material)[0];
      if (!mt || !mt.visible || (mt.transparent && (mt.blending === THREE.AdditiveBlending || mt.opacity < 0.5))) return;
      mallas.push(o); total += o.geometry.attributes.position.count;
    });
    const paso = Math.max(1, Math.floor(total / MUESTRAS));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const o of mallas) {
      for (let i = 0, n = o.geometry.attributes.position.count; i < n; i += paso) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).project(this.g.camera);
        if (v.z > 1) continue;
        const x = (v.x + 1) * W / 2, y = (1 - v.y) * H / 2;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < x0) { this.zona = null; return; }
    const aire = Math.min(W, H) * 0.035, dentro = (n, max) => Math.max(0, Math.min(max, n));
    const z = { x0: dentro(x0 - aire, W), y0: dentro(y0 - aire, H), x1: dentro(x1 + aire, W), y1: dentro(y1 + aire, H) };
    // crece al instante (nunca queda un icono encima) y encoge poco a poco (los iconos no bailan con la animación);
    // en un corte de plano se toma la medida nueva sin arrastrar la anterior
    const a = this.zona, corte = a && (Math.abs(z.x0 + z.x1 - a.x0 - a.x1) > W * 0.25 || (a.x1 - a.x0) > (z.x1 - z.x0) * 1.5);
    const baja = (nueva, vieja) => Math.min(nueva, vieja + Math.max(1.5, (nueva - vieja) * 0.08));
    const sube = (nueva, vieja) => Math.max(nueva, vieja - Math.max(1.5, (vieja - nueva) * 0.08));
    this.zona = a && !corte ? { x0: baja(z.x0, a.x0), y0: baja(z.y0, a.y0), x1: sube(z.x1, a.x1), y1: sube(z.y1, a.y1) } : z;
  }

  // los subtítulos salían a la altura de la cabeza: durante la presentación van en la banda negra de abajo
  subtitulo(dentro) {
    const s = document.getElementById('subtitulo');
    if (!s) return;
    if (dentro && s.dataset.zi !== '1') {
      s.dataset.zi = '1';
      Object.assign(s.style, { top: 'auto', bottom: '1vh', maxWidth: '92vw', width: 'max-content', boxSizing: 'border-box', zIndex: 41 });
    } else if (!dentro && s.dataset.zi === '1') {
      delete s.dataset.zi;
      Object.assign(s.style, { top: '29vh', bottom: '', maxWidth: 'min(560px,70vw)', width: '', boxSizing: '', zIndex: 40 });
    }
  }

  // huecos sin nada debajo, por lado [derecha, izquierda]: de la columna de fuera hacia dentro y de arriba abajo
  celdasLibres(tam, W, H, banda, lado, prohibido) {
    const paso = tam + 2, filas = Math.floor((H - 2 * banda) / paso), lados = [[], []];
    for (let k = 0; lado + k * paso + tam <= W / 2; k++) {
      [W - lado - tam - k * paso, lado + k * paso].forEach((x, i) => {
        for (let f = 0; f < filas; f++) {
          const y = banda + f * paso;
          if (!prohibido.some((r) => x < r.x1 && x + tam > r.x0 && y < r.y1 && y + tam > r.y0)) lados[i].push([x, y]);
        }
      });
    }
    return lados;
  }

  colocar(lista, W, H) {
    this.subtitulo(true);
    const banda = H * 0.09 + 6, lado = 8;
    const prohibido = [];
    if (this.zona) prohibido.push(this.zona);
    const nombre = document.querySelector('#reveal-title .rv-name');
    if (nombre) { const r = nombre.getBoundingClientRect(); prohibido.push({ x0: r.left - 12, y0: r.top - 12, x1: r.right + 12, y1: r.bottom + 12 }); }
    // Jerarquía: las personas y animales por rescatar (candado, «!», gota) van en la columna derecha; lo demás
    // (vehículo, botiquines) en la izquierda. Si un lado se llena o el héroe lo ocupa, se usa el otro.
    const marcas = new Set(Object.values(this.g.markerTex));
    const grupo = ([sp]) => (marcas.has(sp.material.map) ? 0 : 1);
    lista.sort((a, b) => grupo(a) - grupo(b) || a[0].material.map.id - b[0].material.map.id || a[0].id - b[0].id);
    let tam = Math.round(Math.max(30, Math.min(52, Math.min(W, H) * 0.065))), puestos;
    for (;; tam = Math.floor(tam * 0.88)) {
      const libres = this.celdasLibres(tam, W, H, banda, lado, prohibido);
      puestos = lista.map((e) => (libres[grupo(e)].shift() || libres[1 - grupo(e)].shift()));
      if (puestos.every(Boolean) || tam <= 20) break;
    }
    lista.forEach(([sp, it], i) => {
      const c = puestos[i], el = it.el, map = sp.material.map, img = map.image;
      if (!c) { el.style.display = 'none'; return; } // plano tan cerrado que no queda hueco: antes que tapar al héroe, espera
      if (it.map !== map) {
        it.map = map; el.width = img.width; el.height = img.height;
        el.getContext('2d').drawImage(img, 0, 0);
      }
      const alto = tam * img.height / img.width;
      el.style.display = 'block';
      el.style.width = `${tam}px`; el.style.height = `${alto}px`;
      el.style.transform = `translate(${c[0]}px, ${c[1] + (tam - alto) / 2}px)`;
    });
  }
}
