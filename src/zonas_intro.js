/* INDICADORES DE LA PRESENTACIÓN DEL HÉROE.
   Los iconos del mapa (candado = atrapado, «!», gota, vehículo, porcentaje de botiquín) son sprites del mundo y
   podían caer encima del héroe. Mientras dura la presentación el mundo no los dibuja: aparecen UNA sola vez,
   agrupados por tipo con su cantidad («×8»), en un arco a cada lado del héroe. La posición sale de la silueta
   real medida en cada fotograma (vale para cualquier héroe, pose, plano y pantalla) y nunca pisa al héroe, al
   nombre, a las bandas de cine ni a otro indicador. Al terminar, cada icono vuelve a su sitio en el mapa. */
import * as THREE from 'three';

const OCULTA = 31;            // capa que la cámara no dibuja
const MUESTRAS = 1400;        // vértices del héroe que se proyectan por fotograma
const v = new THREE.Vector3();

export class ZonasIntro {
  constructor(game) {
    this.g = game; this.on = false; this.zona = null;
    this.items = new Map();   // sprite -> { visto, capas }
    this.chips = new Map();   // dibujo -> pastilla (icono + cantidad)
    this.claves = new WeakMap(); // textura -> dibujo
  }

  update(activa) {
    if (!activa) { if (this.on) this.off(); return; }
    if (!this.on) this.start();
    const W = window.innerWidth, H = window.innerHeight, cam = this.g.camera;
    cam.updateMatrixWorld();
    this.medirHeroe(W, H);
    if (--this.repaso <= 0) this.buscar(); // los que nazcan a mitad de la presentación tampoco se dibujan dos veces
    const grupos = new Map(), marcas = new Set(Object.values(this.g.markerTex));
    for (const [sp, it] of this.items) {
      let vis = !!sp.parent;
      for (let o = sp; o && vis; o = o.parent) vis = o.visible;
      if (vis && !it.visto) {
        sp.getWorldPosition(v).project(cam);
        it.visto = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1;
      }
      if (!vis || !it.visto) continue;
      const map = sp.material.map;
      let clave = this.claves.get(map);
      if (!clave) { clave = map.image.toDataURL(); this.claves.set(map, clave); } // mismo dibujo = mismo grupo
      const gr = grupos.get(clave);
      if (gr) gr.n++; else grupos.set(clave, { clave, img: map.image, n: 1, principal: marcas.has(map) });
    }
    this.colocar([...grupos.values()].sort((a, b) => (a.clave < b.clave ? -1 : 1)), W, H);
  }

  start() {
    this.on = true; this.zona = null;
    this.capa = document.createElement('div');
    this.capa.id = 'zi-capa';
    this.capa.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:30;overflow:hidden';
    document.body.appendChild(this.capa);
    this.buscar();
  }

  buscar() {
    this.repaso = 20;
    const heroe = this.g.player.model && this.g.player.model.root;
    const rec = (o) => {
      if (o === heroe) return;
      const m = o.isSprite && o.material;
      if (m && m.map && m.map.image && m.map.image.toDataURL && !this.items.has(o) && (o.userData.hud || (m.depthTest === false && m.blending === THREE.NormalBlending))) {
        this.items.set(o, { visto: false, capas: o.layers.mask });
        o.layers.set(OCULTA);
      }
      for (const c of o.children) rec(c);
    };
    rec(this.g.scene);
  }

  off() {
    this.on = false; this.zona = null;
    for (const [sp, it] of this.items) sp.layers.mask = it.capas;
    this.items.clear(); this.chips.clear();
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

  // pastilla de un tipo de indicador: su icono y cuántos hay
  chip(gr, tam) {
    let c = this.chips.get(gr.clave);
    if (!c) {
      const el = document.createElement('div'), ico = document.createElement('canvas'), num = document.createElement('b');
      el.className = 'zi-chip';
      el.style.cssText = 'position:absolute;left:0;top:0;display:flex;align-items:center;justify-content:center;box-sizing:border-box;border-radius:999px;background:rgba(9,14,30,.62);border:1px solid rgba(190,225,255,.34);box-shadow:0 4px 14px rgba(0,0,0,.28);white-space:nowrap;color:#fff;font-family:Fredoka,system-ui,sans-serif';
      ico.width = gr.img.width; ico.height = gr.img.height;
      ico.getContext('2d').drawImage(gr.img, 0, 0);
      el.append(ico, num); this.capa.appendChild(el);
      c = { el, ico, num };
      this.chips.set(gr.clave, c);
    }
    const ancho = gr.img.width > gr.img.height ? tam * 1.25 : tam; // los porcentajes son apaisados
    const texto = gr.n > 1 ? `×${gr.n}` : '';
    c.ancho = Math.round(ancho + (texto ? tam * 0.82 : 0) + tam * 0.24);
    c.alto = Math.round(tam * 1.12);
    Object.assign(c.el.style, { display: 'flex', width: `${c.ancho}px`, height: `${c.alto}px` });
    Object.assign(c.ico.style, { width: `${ancho}px`, height: `${ancho * gr.img.height / gr.img.width}px`, flex: 'none' });
    if (c.num.textContent !== texto) c.num.textContent = texto;
    Object.assign(c.num.style, { display: texto ? 'block' : 'none', width: `${tam * 0.82}px`, fontSize: `${Math.round(tam * 0.46)}px`, textAlign: 'center' });
    return c;
  }

  // el hueco libre más cercano al sitio ideal (el propio sitio si ya está libre)
  hueco(px, py, w, h, area, prohibido, paso) {
    const libre = (x, y) => x >= area.x0 && y >= area.y0 && x + w <= area.x1 && y + h <= area.y1
      && !prohibido.some((r) => x < r.x1 && x + w > r.x0 && y < r.y1 && y + h > r.y0);
    const x = Math.max(area.x0, Math.min(area.x1 - w, px)), y = Math.max(area.y0, Math.min(area.y1 - h, py));
    if (libre(x, y)) return [x, y];
    let mejor = null, d = Infinity;
    for (let yy = area.y0; yy + h <= area.y1; yy += paso) {
      for (let xx = area.x0; xx + w <= area.x1; xx += paso) {
        const q = (xx - px) ** 2 + (yy - py) ** 2;
        if (q < d && libre(xx, yy)) { d = q; mejor = [xx, yy]; }
      }
    }
    return mejor;
  }

  colocar(grupos, W, H) {
    this.subtitulo(true);
    const banda = H * 0.09 + 6, area = { x0: 8, y0: banda, x1: W - 8, y1: H - banda };
    for (const c of this.chips.values()) c.el.style.display = 'none';
    const z = this.zona;
    if (!z) return;
    const fijos = [z];
    const nombre = document.querySelector('#reveal-title .rv-name');
    if (nombre) { const r = nombre.getBoundingClientRect(); fijos.push({ x0: r.left - 12, y0: r.top - 12, x1: r.right + 12, y1: r.bottom + 12 }); }
    // a la derecha, a quién hay que rescatar; a la izquierda, vehículo y botiquines (equilibrados si falta uno)
    const lados = [grupos.filter((g) => g.principal), grupos.filter((g) => !g.principal)];
    for (const [a, b] of [[0, 1], [1, 0]]) while (lados[a].length > lados[b].length + 2) lados[b].push(lados[a].pop());
    let tam = Math.round(Math.max(28, Math.min(54, Math.min(W, H) * 0.064))), puestos;
    for (;; tam = Math.floor(tam * 0.88)) {
      const prohibido = [...fijos];
      puestos = [];
      let todos = true;
      lados.forEach((lista, lado) => {
        const sep = tam * 0.42, curva = tam * 0.75, pasoY = tam * 1.12 + Math.max(6, tam * 0.3), n = lista.length;
        let centro = z.y0 + (z.y1 - z.y0) * 0.46;
        // la columna izquierda sube lo justo para quedar entera por encima del nombre (sin deshacer el arco)
        if (lado === 1 && fijos[1]) centro = Math.min(centro, fijos[1].y0 - (n / 2) * pasoY - 4);
        lista.forEach((gr, i) => {
          const c = this.chip(gr, tam), k = n > 1 ? i / (n - 1) - 0.5 : 0;
          const comba = curva * Math.cos(k * Math.PI);             // arco: el del medio se abre un poco más
          const px = lado === 0 ? z.x1 + sep + comba : z.x0 - sep - comba - c.ancho;
          const py = centro + (i - (n - 1) / 2) * pasoY - c.alto / 2;
          const p = this.hueco(px, py, c.ancho, c.alto, area, prohibido, Math.max(8, tam / 4));
          if (!p) { todos = false; c.el.style.display = 'none'; return; }
          prohibido.push({ x0: p[0] - 4, y0: p[1] - 4, x1: p[0] + c.ancho + 4, y1: p[1] + c.alto + 4 });
          puestos.push([c, p]);
        });
      });
      if (todos || tam <= 22) break;
    }
    // plano tan cerrado que no queda hueco: antes que tapar al héroe, ese indicador espera
    for (const [c, p] of puestos) c.el.style.transform = `translate(${Math.round(p[0])}px, ${Math.round(p[1])}px)`;
  }
}
