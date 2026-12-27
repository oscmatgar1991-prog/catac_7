// ESTACIÓN NEXUS — MERCADO GALÁCTICO: interfaz holográfica e inspección 3D sobre el escenario de héroes.
import * as THREE from 'three';
import { HEROES, ELEMENTS, getHeroModel } from '../heroes.js';
import { heroTheme } from '../herothemes.js';
import { WEAPONS } from '../weapons/models.js';
import { RAREZAS, CATEGORIAS, ARTICULOS, COLECCIONES, porId, casilla } from './catalogo.js';
import { creditos, tiene, equipado, estaEquipado, comprar, equipar, retirar } from './inventario.js';
import { CLIPS, Coreografia, avanzarReloj } from './efectos.js';
import { Estela, Vfx, crearAura } from './vfx.js';
import { pieza, liberar } from './modelos.js';
import './tienda.css';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('es-ES');
const nombreHeroe = (id) => HEROES.find((h) => h.id === id)?.name || id;
const ICONO_CAT = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c.icono]));
const CLASICAS = ['arma', 'gesto']; // estas dos se quedan exactamente como estaban

// giro con el que se presenta cada jefe (radianes; 0.3 = casi de frente, -PI/2 = perfil mirando a la izquierda)
const GIRO_JEFE = { jefe_long: -Math.PI / 2, jefe_leviatan: -0.6 };

export class Tienda {
  constructor({ stage, audio, onSalir }) {
    this.stage = stage; this.audio = audio; this.onSalir = onSalir;
    this.cat = 'aspecto'; this.hero = 'jago'; this.coleccion = COLECCIONES[0].id; this.mios = false; this.sel = null;
    this.coreo = new Coreografia(); this.deco = null; this.aura = null; this.estela = null; this.vfx = null; this.huevo = null; this.jefeVista = null; this.destello = null; this.arma = null; this.model = null;
    this.t = 0;
    this.dom();
  }

  dom() {
    const s = document.createElement('section');
    s.id = 'nexus'; s.className = 'screen nx';
    s.innerHTML = `
      <div class="nx-marco-pantalla"><i></i><i></i><i></i><i></i></div>
      <div class="nx-escaneo"></div>
      <header class="nx-top">
        <div class="nx-marca"><span class="nx-logo">◈</span><div><small>CATAC 7 · MERCADO GALÁCTICO</small><h1>ESTACIÓN NEXUS</h1></div></div>
        <div class="nx-creditos" title="Ganas créditos con los puntos que consigues jugando"><small>CRÉDITOS CATAC</small><b id="nx-saldo">0</b></div>
        <button id="nx-inv" class="nx-btn" type="button">🎒 Mi inventario</button>
        <button id="nx-salir" class="nx-btn" type="button">✕ Salir</button>
      </header>
      <nav class="nx-cats">${CATEGORIAS.map((c) => `<button type="button" data-cat="${c.id}"><span>${c.icono}</span><em>${c.nombre}</em></button>`).join('')}</nav>
      <div class="nx-visor" id="nx-visor"><p class="nx-pista">Arrastra para girar · rueda o dos dedos para acercar</p><div id="nx-tarjeta" class="nx-tarjeta-id"></div></div>
      <aside class="nx-ficha" id="nx-ficha"></aside>
      <footer class="nx-pie">
        <div class="nx-filtros" id="nx-filtros"></div>
        <div class="nx-progreso" id="nx-progreso"></div>
        <div class="nx-lista" id="nx-lista"></div>
      </footer>
      <div class="nx-modal" id="nx-modal"><div class="nx-dialogo"><h3>Confirmar compra</h3><p id="nx-modal-texto"></p><div><button id="nx-no" class="nx-btn" type="button">Cancelar</button><button id="nx-si" class="nx-btn main" type="button">Comprar</button></div></div></div>`;
    document.getElementById('app').appendChild(s);
    this.el = s;
    s.querySelectorAll('.nx-cats button').forEach((b) => { b.onclick = () => { this.audio.click(); this.cat = b.dataset.cat; this.sel = null; this.render(); }; });
    $('nx-inv').onclick = () => { this.audio.click(); this.mios = !this.mios; this.sel = null; this.render(); };
    $('nx-salir').onclick = () => { this.audio.click(); this.onSalir(); };
    $('nx-no').onclick = () => $('nx-modal').classList.remove('on');
    $('nx-si').onclick = () => {
      $('nx-modal').classList.remove('on');
      const a = this.pendiente; this.pendiente = null;
      if (!a) return;
      const r = comprar(a.id, this.pendienteHeroe);
      if (!r.ok) this.aviso(r.motivo);
      else { this.audio.click(); this.aviso(a.cat === 'gesto' ? `¡${a.nombre} ya es de ${nombreHeroe(this.pendienteHeroe)}!` : `¡${a.nombre} es tuyo!`); this.el.classList.remove('nx-compra'); void this.el.offsetWidth; this.el.classList.add('nx-compra'); }
      this.render();
    };
    // girar y acercar
    const v = $('nx-visor'), dedos = new Map();
    let dist = 0;
    v.addEventListener('pointerdown', (e) => { v.setPointerCapture(e.pointerId); dedos.set(e.pointerId, [e.clientX, e.clientY]); dist = 0; });
    v.addEventListener('pointermove', (e) => {
      const d = dedos.get(e.pointerId); if (!d) return;
      if (dedos.size === 1) this.stage().drag(e.clientX - d[0]);
      dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (dedos.size === 2) { const [a, b] = [...dedos.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]); if (dist) this.acercar(dist / n); dist = n; }
    });
    const fin = (e) => { dedos.delete(e.pointerId); dist = 0; if (!dedos.size) this.stage().endDrag(); };
    v.addEventListener('pointerup', fin); v.addEventListener('pointercancel', fin);
    v.addEventListener('wheel', (e) => { e.preventDefault(); this.acercar(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  }
  acercar(k) { const st = this.stage(); st.zoom = Math.min(1.5, Math.max(0.45, (st.zoom || 1) * k)); }
  aviso(t) {
    let a = $('nx-aviso');
    if (!a) { a = document.createElement('div'); a.id = 'nx-aviso'; this.el.appendChild(a); }
    a.textContent = t; a.classList.remove('on'); void a.offsetWidth; a.classList.add('on');
  }

  /* ---------- entrar y salir ---------- */
  abrir(hero) {
    this.hero = hero || this.hero; this.sel = null; this.mios = false;
    this.abierta = true;
    this.montarEscenario();
    this.render();
  }
  cerrar() {
    this.abierta = false;
    this.limpiarVista();
    this.vista = null; this.vistaHeroe = null;
    if (this.deco) { this.deco.removeFromParent(); this.deco = null; this.lujo = null; }
    const st = this.stage(); st.zoom = 1;
    $('nx-modal').classList.remove('on');
  }
  // arquitectura de la estación alrededor de la plataforma (solo mientras la tienda está abierta)
  montarEscenario() {
    const g = new THREE.Group(); g.name = 'estacion_nexus';
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a3350, metalness: 0.85, roughness: 0.35 });
    const luz = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let i = 0; i < 3; i++) { // arcos de la compuerta
      const arco = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 0.9, 0.09, 8, 48, Math.PI), metal);
      arco.position.set(0, 0.1, -2.2 - i * 1.6); g.add(arco);
      const filo = new THREE.Mesh(new THREE.TorusGeometry(2.46 + i * 0.9, 0.018, 6, 64, Math.PI), luz(i % 2 ? 0xb45cff : 0x36d6ff, 0.8));
      filo.position.copy(arco.position); g.add(filo);
    }
    this.anillos = [1.15, 1.45].map((r, i) => {
      const a = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.025, 72, 1, 0, Math.PI * 1.6), luz(i ? 0xb45cff : 0x36d6ff, 0.7));
      a.rotation.x = -Math.PI / 2; a.position.y = 0.03 + i * 0.01; a.material.side = THREE.DoubleSide; g.add(a); return a;
    });
    const n = 140, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 16, Math.random() * 7, -3 - Math.random() * 9], i * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfe6ff, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false, fog: false })));
    // plataforma e iluminación de las categorías renovadas
    const l = new THREE.Group();
    this.lujoAros = [1.02, 1.3, 1.62].map((r, i) => { const a = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 6, 96, Math.PI * (i === 1 ? 1.3 : 2)), luz(['#8ae8ff', '#c08aff', '#ffd27a'][i], 0.75)); a.rotation.x = Math.PI / 2; a.position.y = 0.02 + i * 0.015; l.add(a); return a; });
    const haz = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.05, 3.4, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x3a7aff, transparent: true, opacity: 0.03, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    haz.position.y = 1.7; l.add(haz);
    for (const [c, x, y, z, f] of [[0xffffff, 1.8, 2.6, 2.4, 4], [0x5ad0ff, -2.4, 1.8, -1.2, 9], [0xc070ff, 2.4, 1.2, -1.4, 8]]) { const p = new THREE.PointLight(c, f, 9, 2); p.position.set(x, y, z); l.add(p); }
    this.lujo = l; g.add(l);
    this.deco = g; this.stage().scene.add(g);
  }

  /* ---------- lista y ficha ---------- */
  articulos() {
    return ARTICULOS.filter((a) => {
      if (a.oculto) return false;
      if (this.mios && (a.incluido || !tiene(a.id, this.hero))) return false;
      if (this.cat === 'mundos') return COLECCIONES.find((c) => c.id === this.coleccion).piezas.includes(a.id);
      if (a.cat !== this.cat) return false;
      return !a.hero || a.hero === this.hero;
    });
  }
  render() {
    $('nx-saldo').textContent = fmt(creditos());
    $('nx-inv').classList.toggle('on', this.mios);
    this.el.querySelectorAll('.nx-cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === this.cat));
    const porHeroe = ['aspecto', 'arma', 'pose', 'identidad', 'gesto'].includes(this.cat), premium = !CLASICAS.includes(this.cat);
    this.el.classList.toggle('premium', premium);
    if (this.lujo) this.lujo.visible = premium;
    const chips = porHeroe ? HEROES.map((h) => [h.id, h.name, this.hero]) : this.cat === 'mundos' ? COLECCIONES.map((c) => [c.id, c.nombre, this.coleccion]) : [];
    $('nx-filtros').innerHTML = chips.map(([i, n, act]) => `<button type="button" data-f="${i}" class="${i === act ? 'on' : ''}">${n}</button>`).join('');
    $('nx-filtros').querySelectorAll('button').forEach((b) => { b.onclick = () => { this.audio.click(); if (porHeroe) this.hero = b.dataset.f; else this.coleccion = b.dataset.f; this.sel = null; this.render(); }; });
    const col = this.cat === 'mundos' ? COLECCIONES.find((c) => c.id === this.coleccion) : null, pr = $('nx-progreso');
    if (col) { const n = col.piezas.filter(tiene).length; pr.style.setProperty('--col', col.color); pr.innerHTML = `<div><b>${col.nombre}</b><small>${col.desc}</small></div><span><i style="width:${(n / col.piezas.length) * 100}%"></i></span><em>${n} / ${col.piezas.length}</em>`; }
    pr.classList.toggle('on', !!col);
    const l = this.articulos();
    if (!this.sel || !l.some((a) => a.id === this.sel)) this.sel = l[0]?.id || null;
    $('nx-lista').innerHTML = l.length ? l.map((a, i) => {
      const r = RAREZAS[a.rareza];
      const estado = a.incluido ? 'Incluido' : estaEquipado(a, this.hero) ? '✔ Equipado' : tiene(a.id, this.hero) ? 'En inventario' : `◈ ${fmt(a.precio)}`;
      return `<button type="button" data-id="${a.id}" class="nx-item r-${a.rareza}${a.id === this.sel ? ' on' : ''}" style="--r:${r.color};--i:${i}">
        ${premium && a.img ? `<span class="nx-foto"><img src="${a.img}" alt="" loading="lazy" decoding="async"></span>` : `<span class="nx-ico">${a.emblema || ICONO_CAT[a.cat]}</span>`}<b>${a.nombre}</b><small>${r.nombre}</small><em>${estado}</em></button>`;
    }).join('') : '<p class="nx-vacio">Aún no tienes artículos en esta sección.</p>';
    $('nx-lista').querySelectorAll('.nx-item').forEach((b) => { b.onclick = () => { this.audio.click(); this.sel = b.dataset.id; this.render(); }; });
    this.ficha();
    this.mostrar();
  }
  ficha() {
    const a = porId(this.sel), f = $('nx-ficha');
    f.classList.toggle('vacia', !a);
    if (!a) { f.innerHTML = ''; return; }
    const r = RAREZAS[a.rareza], mio = tiene(a.id, this.hero), puesto = estaEquipado(a, this.hero), falta = a.precio - creditos();
    const anim = a.clip || a.cat === 'estela';
    f.style.setProperty('--r', r.color);
    f.className = `nx-ficha r-${a.rareza}`;
    f.innerHTML = `<small class="nx-rareza">${r.nombre}</small><h2>${a.nombre}</h2>
      ${a.hero || a.cat === 'gesto' ? `<p class="nx-para">Para ${nombreHeroe(a.hero || this.hero)}</p>` : CLASICAS.includes(a.cat) ? '' : '<p class="nx-para">Compatible con los 8 héroes</p>'}<p>${a.desc}</p>
      <p class="nx-nota">Solo estético: no cambia vida, daño, velocidad, energía ni enfriamientos.</p>
      <div class="nx-precio">${a.incluido ? 'Incluido' : mio ? 'Adquirido' : `◈ ${fmt(a.precio)}`}</div>
      <div class="nx-acciones">${a.clip ? '<button type="button" class="nx-btn" id="nx-anim">▶ Reproducir animación</button>' : ''}
      ${a.incluido ? '' : !mio ? `<button type="button" class="nx-btn main" id="nx-comprar" ${falta > 0 ? 'disabled' : ''}>${falta > 0 ? `Te faltan ${fmt(falta)}` : 'Comprar'}</button>`
        : puesto ? '<button type="button" class="nx-btn" id="nx-retirar">Retirar</button>' : '<button type="button" class="nx-btn main" id="nx-equipar">Equipar</button>'}</div>`;
    const on = (id, fn) => { const b = $(id); if (b) b.onclick = () => { this.audio.click(); fn(); }; };
    on('nx-comprar', () => { this.pendiente = a; this.pendienteHeroe = this.hero; $('nx-modal-texto').innerHTML = `¿Comprar <b>${a.nombre}</b>${a.cat === 'gesto' ? ` para <b>${nombreHeroe(this.hero)}</b>` : ''} por <b>◈ ${fmt(a.precio)}</b>?<br>Te quedarán ◈ ${fmt(creditos() - a.precio)}.`; $('nx-modal').classList.add('on'); });
    on('nx-equipar', () => { equipar(a.id, this.hero); this.render(); });
    on('nx-retirar', () => { retirar(a.id, this.hero); this.render(); });
    on('nx-anim', () => { if (this.model) this.coreo.iniciar(this.model, a.clip); });
    void anim;
  }

  /* ---------- vista 3D ---------- */
  limpiarVista() {
    this.coreo.parar();
    if (this.aura) { this.aura.dispose(); this.aura = null; }
    if (this.efecto) { this.efecto.dispose(); this.efecto = null; }
    if (this.estela) { this.estela.dispose(); this.estela = null; }
    if (this.vfx) { this.vfx.dispose(); this.vfx = null; }
    if (this.huevo) { this.huevo.dispose(); this.huevo = null; }
    if (this.jefeVista) { this.jefeVista.removeFromParent(); liberar(this.jefeVista.userData.nxPieza); this.jefeVista = null; }
    if (this.destello) { this.destello.dispose(); this.destello = null; }
    if (this.arma) { this.arma.removeFromParent(); this.arma = null; }
  }
  mostrar() {
    const a = porId(this.sel), st = this.stage();
    const heroId = a?.hero || this.hero;
    const clave = `${a?.id || ''}|${heroId}`;
    $('nx-tarjeta').innerHTML = '';
    if (a?.cat === 'identidad') this.tarjeta(a, heroId);
    if (clave === this.vista) return;
    const antes = this.vistaHeroe;
    this.vista = clave;
    this.limpiarVista();
    if (a?.cat === 'arma') { // el arma sola, sobre la plataforma
      st.release(); this.model = null; this.vistaHeroe = null;
      const w = WEAPONS[a.hero].build();
      const caja = new THREE.Box3().setFromObject(w.group), t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
      const k = 1.3 / Math.max(t.x, t.y, t.z, 0.01);
      w.group.position.sub(c);
      const soporte = new THREE.Group(); soporte.add(w.group); soporte.scale.setScalar(k); soporte.position.y = 1.25;
      this.arma = soporte; st.scene.add(soporte);
      st.setColor(ELEMENTS[HEROES.find((h) => h.id === a.hero).element].color);
      return;
    }
    if (a?.cat === 'jefe') { // el jefe de zona, en el centro de la plataforma, en lugar del héroe
      st.release(); this.model = null; this.vistaHeroe = null;
      this.jefeVista = pieza(a.fx.modelo, 1.95); this.jefeVista.position.y = 1.22; st.scene.add(this.jefeVista);
      st.setColor(a.fx.color);
      // al elegirlo aparece en su posición de presentación; después se gira y se acerca libremente
      if (this.giroDe !== a.id) { this.giroDe = a.id; st.yaw = GIRO_JEFE[a.fx.modelo] ?? 0.3; st.yawV = 0; st.zoom = 1; }
      return;
    }
    this.giroDe = null;
    const def = HEROES.find((h) => h.id === heroId);
    const model = getHeroModel(def.id);
    if (antes !== def.id || !this.model) {
      model.resetToRest();
      st.setHero(model, ELEMENTS[def.element].color, { entrance: true, theme: heroTheme(def.id) });
    } else st.restPose(model);
    this.model = model; this.vistaHeroe = def.id;
    // lo equipado + lo que se está probando
    const de = (slot) => (a && casilla(a) === slot ? a : equipado(slot));
    const aura = de('aura'), efecto = de('efecto'), estela = a?.cat === 'estela' ? a : null, vfx = de('vfx');
    if (vfx) { this.vfx = new Vfx(vfx.fx); st.scene.add(this.vfx.g); }
    const huevo = de('huevo');
    if (huevo) { this.huevo = new Vfx(huevo.fx); st.scene.add(this.huevo.g); }
    if (aura) { this.aura = crearAura(aura.fx); st.scene.add(this.aura.g); }
    if (efecto) { this.efecto = crearAura(efecto.fx); st.scene.add(this.efecto.g); }
    if (estela) { this.estela = new Estela(estela.fx); st.scene.add(this.estela.g); }
    if (a?.clip && a.cat !== 'pose') this.coreo.iniciar(model, a.clip);
  }
  tarjeta(a, heroId) {
    const de = (tipo) => (a.tipo === tipo ? a : equipado(`${tipo}:${heroId}`) || equipado(tipo));
    const av = de('avatar'), ins = de('insignia'), mar = de('marco'), tit = de('titulo');
    $('nx-tarjeta').innerHTML = `<div class="nx-id${mar ? ' marco' : ''}" style="--nx-marco:${mar?.color || '#36d6ff'}"><span>${av ? av.emblema || `<img src="${av.img}" alt="">` : '👤'}</span><div><b>${nombreHeroe(heroId)}</b><small>${ins && !ins.emblema ? `<img src="${ins.img}" alt="">` : ''}${[ins?.emblema, tit?.nombre].filter(Boolean).join(' ')}</small></div></div>`;
  }

  /* ---------- fotograma ---------- */
  antes() { this.coreo.restaurar(); }
  despues(dt) {
    this.t += dt; avanzarReloj(dt);
    const st = this.stage();
    if (this.anillos) this.anillos.forEach((r, i) => { r.rotation.z += dt * (i ? -0.35 : 0.5); });
    if (this.lujo?.visible) this.lujoAros.forEach((r, i) => { r.rotation.z += dt * (i % 2 ? -0.5 : 0.25); });
    if (this.arma) { this.arma.rotation.y = st.yaw + this.t * 0.6; this.arma.position.y = 1.25 + Math.sin(this.t * 1.4) * 0.05; }
    const j = this.jefeVista;
    if (j?.children.length) { j.userData.mixer?.update(dt); j.rotation.y = st.yaw; j.position.y = 0.26 + j.userData.alto / 2; }
    const m = this.model;
    if (!m) return;
    const alto = m.height || 1.8;
    if (this.aura) this.aura.update(dt, m.root.position, alto);
    if (this.efecto) this.efecto.update(dt, m.root.position, alto);
    if (this.estela) { // en la tienda la estela se enseña dando vueltas alrededor del héroe
      const a = this.t * 3.4, p = { x: Math.cos(a) * 0.95, y: m.root.position.y, z: Math.sin(a) * 0.95 };
      this.estela.update(dt, p, 6, alto);
    }
    const art = porId(this.sel);
    if (this.vfx) this.vfx.update(dt, m.root.position, alto, m.root.rotation.y, true);
    if (this.huevo) this.huevo.update(dt, m.root.position, alto, m.root.rotation.y, true);
    this.coreo.aplicar(dt);
    const brilla = art?.cat === 'pose' && this.coreo.activa && this.coreo.clip === CLIPS[art.clip];
    if (brilla && !this.destello) { this.destello = new Vfx({ tipo: 'explosion', color: art.destello, color2: '#ffffff' }); st.scene.add(this.destello.g); }
    if (this.destello) { this.destello.g.visible = brilla; this.destello.update(dt, m.root.position, alto); }
    if (art?.clip && art.cat !== 'pose' && !this.coreo.activa) { this.espera = (this.espera || 0) + dt; if (this.espera > 1.4) { this.espera = 0; this.coreo.iniciar(m, art.clip); } }
  }
  // hueco libre de la pantalla donde encuadrar al héroe
  hueco() {
    const r = $('nx-visor').getBoundingClientRect(), W = window.innerWidth || 1, H = window.innerHeight || 1;
    return { left: r.left / W, right: r.right / W, top: r.top / H, bottom: r.bottom / H };
  }
}
