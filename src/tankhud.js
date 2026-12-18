/* Indicador de agua del helicóptero cisterna y del zeppelin cisterna (solo visible al conducir).
   - kind 'heli'  : precisión (incendios forestales): litros, % y focos que aún puede apagar.
   - kind 'zep'   : gran capacidad (enfriamiento volcánico): litros, % y descargas amplias restantes.
   Es un panel DOM pequeño abajo a la izquierda, sin tapar los controles; se actualiza con set(). */
const SKIN = {
  heli: { id: 'heli-tank', icon: '💧', title: 'CISTERNA · INCENDIOS', w: 118, ticks: 10, unit: 'focos' },
  zep: { id: 'zep-tank', icon: '🛢️', title: 'DEPÓSITO · LAVA', w: 170, ticks: 6, unit: 'descargas' },
};

// Todos los paneles creados: así se pueden ocultar de una vez al salir de la partida (el juego deja de actualizarse en los menús)
const ALL = new Set();
export function hideAllTankHuds() { for (const h of ALL) h.hide(); }

export function makeTankHud(kind) {
  const S = SKIN[kind];
  const el = document.createElement('div');
  el.id = S.id;
  el.style.cssText = 'position:fixed;left:max(16px,env(safe-area-inset-left));bottom:190px;z-index:20;display:none;flex-direction:column;gap:4px;padding:7px 11px 8px;border-radius:12px;background:rgba(10,24,40,.6);border:1px solid rgba(120,200,255,.5);color:#dff3ff;font:700 12px system-ui,sans-serif;pointer-events:none;backdrop-filter:blur(3px);min-width:' + (S.w + 70) + 'px';
  let ticks = '';
  for (let i = 1; i < S.ticks; i++) ticks += `<i style="position:absolute;top:0;bottom:0;left:${(i / S.ticks) * 100}%;width:1px;background:rgba(10,24,40,.55)"></i>`;
  el.innerHTML =
    `<div style="display:flex;align-items:center;gap:6px;font-size:10px;letter-spacing:.09em;opacity:.8"><span style="font-size:15px;letter-spacing:0">${S.icon}</span><span>${S.title}</span><span class="tk-st" style="margin-left:auto;font-size:10px"></span></div>` +
    `<div style="position:relative;width:${S.w + 70}px;height:${kind === 'zep' ? 12 : 9}px;border-radius:6px;background:rgba(255,255,255,.16);overflow:hidden"><div class="tk-f" style="height:100%;width:100%;border-radius:6px;transition:width .12s"></div>${ticks}</div>` +
    `<div style="display:flex;justify-content:space-between;gap:10px"><span class="tk-l">—</span><span class="tk-n" style="color:#9fe3ff"></span></div>`;
  document.body.appendChild(el);
  const f = el.querySelector('.tk-f'), st = el.querySelector('.tk-st'), l = el.querySelector('.tk-l'), n = el.querySelector('.tk-n');
  let blink = 0;
  const api = {
    el,
    hide() { el.style.display = 'none'; },
    // al retirar el vehículo: quita el panel del documento (no deja restos en pantalla ni acumula copias)
    destroy() { ALL.delete(api); el.remove(); },
    /* lv 0..1, cap litros totales, perUnit litros por "foco"/"descarga", estado: 'recarga' | 'llena' | 'descarga' | '' */
    set(lv, cap, perUnit, estado, dt) {
      el.style.display = 'flex';
      const liters = Math.round(lv * cap), empty = lv <= 0.002, low = lv < 0.2;
      f.style.width = `${Math.round(lv * 100)}%`;
      f.style.background = empty ? '#c0392b' : low ? 'linear-gradient(90deg,#d9822b,#ffb454)' : kind === 'zep' ? 'linear-gradient(90deg,#1f6fd0,#4cc2ff)' : 'linear-gradient(90deg,#2f8fe8,#7fd6ff)';
      l.textContent = `${liters.toLocaleString('es-ES')} / ${cap.toLocaleString('es-ES')} L · ${Math.round(lv * 100)}%`;
      const u = Math.floor(liters / perUnit);
      n.textContent = empty ? '' : `≈ ${u} ${u === 1 ? S.unit.replace(/s$/, '') : S.unit}`;
      blink += dt || 0;
      if (empty) { st.textContent = 'DEPÓSITO VACÍO'; st.style.color = (Math.floor(blink * 3) % 2) ? '#ff8a7a' : '#ffd0c8'; }
      else if (estado === 'recarga') { st.textContent = '⬆ RECARGANDO'; st.style.color = '#7dffb0'; }
      else if (estado === 'llena') { st.textContent = 'LLENO'; st.style.color = '#7dffb0'; }
      else if (estado === 'descarga') { st.textContent = 'DESCARGANDO'; st.style.color = '#7fd6ff'; }
      else { st.textContent = ''; }
    },
  };
  ALL.add(api);
  return api;
}
