// INVENTARIO DE AVENTURA: centro de operaciones (pantalla aparte de la Estación Nexus). Solo consulta.
import { CATEGORIAS, monedas, rescates, fmt } from './datos.js';
import './aventura.css';

let cat = 'recursos', sel = null, alNexus = null;
const $ = (id) => document.getElementById(id);

export function abrir({ onNexus }) {
  alNexus = onNexus; sel = null;
  const s = $('inventory');
  if (!s.firstElementChild) {
    s.innerHTML = `<div class="av-caja">
      <header class="av-top">
        <div class="av-marca"><small>CATAC 7 · CENTRO DE OPERACIONES</small><h2>INVENTARIO DE AVENTURA</h2></div>
        <div class="av-saldo"><small>CRÉDITOS CATAC</small><b id="av-saldo"></b></div>
        <button id="av-cerrar" type="button" class="av-btn">✕ Cerrar</button>
      </header>
      <nav class="av-cats">${CATEGORIAS.map((c) => `<button type="button" data-cat="${c.id}"><span>${c.icono}</span><em>${c.nombre}</em></button>`).join('')}</nav>
      <div class="av-datos" id="av-datos"></div>
      <div class="av-cuerpo"><div class="av-lista" id="av-lista"></div><aside class="av-ficha" id="av-ficha"></aside></div>
    </div>`;
    s.querySelectorAll('.av-cats button').forEach((b) => { b.onclick = () => { cat = b.dataset.cat; sel = null; pintar(); }; });
    $('av-cerrar').onclick = () => s.classList.remove('show');
  }
  pintar();
}

function pintar() {
  const m = monedas(), r = rescates();
  $('av-saldo').textContent = `◈ ${fmt(m.saldo)}`;
  $('av-datos').innerHTML = `<span>🌍 Mundos ${r.mundos}/${r.total}</span><span>❤️ ${fmt(r.personas)} personas</span><span>🐾 ${fmt(r.animales)} animales</span><span>🌱 ${fmt(r.eco)} eco</span>`;
  $('inventory').querySelectorAll('.av-cats button').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
  const lista = $('av-lista'), ficha = $('av-ficha'), c = CATEGORIAS.find((x) => x.id === cat);
  ficha.hidden = !c.grupos;
  lista.scrollTop = 0;
  if (!c.grupos) { // monedas
    lista.innerHTML = `<div class="av-moneda">
      <span class="av-gema">◈</span><div><small>SALDO DISPONIBLE</small><b>${fmt(m.saldo)}</b><p>Los créditos CATAC son los puntos que ganas jugando. Se gastan solo en la Estación Nexus. No son éter ni materiales.</p></div>
      <dl><div><dt>Ganados jugando</dt><dd>${fmt(m.ganados)}</dd></div><div><dt>Gastados en la tienda</dt><dd>${fmt(m.gastados)}</dd></div></dl>
      <button type="button" class="av-btn main" id="av-nexus">◈ Ir a la Estación Nexus</button></div>
      <h3>Últimas compras</h3>${m.compras.length ? `<ul class="av-compras">${m.compras.map((x) => `<li><span>${x.nombre}</span><b>−${fmt(x.precio)}</b></li>`).join('')}</ul>` : '<p class="av-nota">Todavía no has comprado nada.</p>'}`;
    $('av-nexus').onclick = () => alNexus();
    return;
  }
  const grupos = c.grupos(), todas = grupos.flatMap((g) => g.fichas);
  if (!todas.some((f) => f.id === sel)) sel = todas[0]?.id;
  lista.innerHTML = grupos.map((g) => `<h3>${g.titulo}<small>${g.fichas.filter((f) => f.clase === 'si').length} / ${g.fichas.length}</small></h3>${g.nota ? `<p class="av-nota">${g.nota}</p>` : ''}
    <div class="av-rejilla">${g.fichas.map((f) => `<button type="button" class="av-item ${f.clase}" data-id="${f.id}"><span class="av-arte">${f.arte}</span><b>${f.nombre}</b><em>${f.cifra ?? ''}</em></button>`).join('')}</div>`).join('');
  const detalle = () => {
    const f = todas.find((x) => x.id === sel);
    lista.querySelectorAll('.av-item').forEach((b) => b.classList.toggle('on', b.dataset.id === sel));
    ficha.innerHTML = `<span class="av-arte grande ${f.clase}">${f.arte}</span><div><h4>${f.nombre}</h4><p class="av-estado ${f.clase}">${f.estado}${/\d/.test(f.cifra) ? ` · ${f.cifra}` : ''}</p><p>${f.desc}</p>${f.extra ? `<p class="av-nota">${f.extra}</p>` : ''}${f.donde ? `<p class="av-donde">📍 ${f.donde}</p>` : ''}</div>`;
  };
  lista.querySelectorAll('.av-item').forEach((b) => { b.onclick = () => { sel = b.dataset.id; detalle(); }; });
  detalle();
}
