/* PANTALLA DE PERFILES. Se crea sola (no depende del HTML del juego): lista de perfiles de este equipo, crear, entrar con código,
   renombrar y borrar. Cambiar de perfil recarga la página: cada perfil arranca con SU partida (src/save.js). */
import { Perfiles, nombreAleatorio, limpiarNombre } from './perfiles.js';
import { Nube } from './nube.js';
import { NubeEstado } from './save.js';

const CSS = `
#pf{position:fixed;inset:0;z-index:9000;display:none;align-items:flex-start;justify-content:center;overflow-y:auto;padding:max(14px,env(safe-area-inset-top)) 12px 28px;background:radial-gradient(circle at 50% 20%,#16324a,#070c14);color:#eaf3ff;font-family:inherit;-webkit-overflow-scrolling:touch}
#pf.on{display:flex}#pf *{box-sizing:border-box}
#pf .pf-box{width:min(560px,100%);margin:auto;padding:18px 16px}
#pf h1{margin:0 0 4px;font-size:26px;text-align:center;letter-spacing:.5px}#pf .pf-sub{margin:0 0 14px;text-align:center;color:#9db4cc;font-size:14px}
#pf .pf-est{margin:0 0 12px;padding:8px 10px;border-radius:10px;font-size:13px;text-align:center;background:rgba(255,255,255,.07)}
#pf .pf-est.mal{background:rgba(255,120,80,.18);color:#ffcbb8}#pf .pf-est.bien{background:rgba(80,220,150,.14);color:#bff5d8}
#pf .pf-card{display:flex;align-items:center;gap:10px;margin:8px 0;padding:10px 12px;border-radius:14px;background:rgba(255,255,255,.08);border:2px solid transparent}
#pf .pf-card.act{border-color:#5ad0ff}
#pf .pf-ava{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:22px;background:linear-gradient(135deg,#ff8a3d,#ffcf5a);color:#2a1500;font-weight:800}
#pf .pf-inf{flex:1;min-width:0}#pf .pf-nom{font-weight:700;font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pf .pf-det{font-size:12.5px;color:#9db4cc;margin-top:2px}
#pf button{font:inherit;cursor:pointer;border:0;border-radius:10px;padding:9px 12px;color:#fff;background:rgba(255,255,255,.14);min-height:40px}
#pf button:hover{background:rgba(255,255,255,.24)}#pf button.main{background:linear-gradient(135deg,#ff7a2f,#ffb02e);color:#2a1500;font-weight:800}
#pf button.ico{padding:8px 10px;min-width:40px}#pf button.peligro:hover{background:#b3392c}
#pf .pf-sec{margin-top:16px;padding:12px;border-radius:14px;background:rgba(255,255,255,.05)}
#pf .pf-sec h2{margin:0 0 8px;font-size:15px;color:#cfe3f7}
#pf .pf-fila{display:flex;gap:8px;flex-wrap:wrap}#pf input{flex:1;min-width:150px;font:inherit;padding:10px 12px;border-radius:10px;border:2px solid rgba(255,255,255,.18);background:rgba(0,0,0,.35);color:#fff;min-height:42px}
#pf .pf-msg{margin-top:8px;font-size:13px;min-height:18px;color:#ffcbb8}
#pf .pf-cod{margin:10px 0;padding:14px;text-align:center;font:800 24px/1.2 ui-monospace,Consolas,monospace;letter-spacing:2px;background:#000a;border:2px dashed #ffcf5a;border-radius:12px;color:#ffe9a6;user-select:all}
#pf .pf-nota{font-size:13px;color:#cfe3f7;line-height:1.45}
#pfchip{position:fixed;left:10px;top:max(10px,env(safe-area-inset-top));z-index:60;display:none;padding:7px 12px;border-radius:999px;font:600 13px inherit;background:rgba(8,16,28,.72);color:#eaf3ff;border:1px solid rgba(255,255,255,.25);cursor:pointer;backdrop-filter:blur(4px);max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;
const $e = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h !== undefined) e.innerHTML = h; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fecha = (t) => { if (!t) return 'sin jugar'; const d = new Date(t); return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };

let root = null, estadoNube = 'comprobando';
function montar() {
  if (root) return root;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = $e('div'); root.id = 'pf'; document.body.appendChild(root);
  return root;
}
function legacyEnv() { // partida local anterior a los perfiles (se adopta al crear el primer perfil)
  try { const raw = localStorage.getItem('gs_save_v2'); if (!raw) return null; const o = JSON.parse(raw); const d = o && o.d ? o.d : o; if (d && (d.completed > 0 || d.score > 0)) return o && o.d ? o : { f: 3, t: Date.now(), d }; } catch (e) { /* ok */ }
  return null;
}
function entrarEn(id) { Perfiles.activar(id); location.reload(); }

function pintar(vista = {}) {
  const r = montar(), act = Perfiles.activoId, lista = Perfiles.lista().sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0));
  const msgEst = estadoNube === 'ok' ? ['bien', '☁️ Conectado: tus partidas se guardan en la nube y puedes jugarlas desde cualquier equipo.']
    : estadoNube === 'sin_sql' ? ['mal', '⚠️ La base de datos aún no está preparada (falta ejecutar supabase/perfiles.sql en Supabase). Mientras tanto puedes jugar sin perfil.']
    : estadoNube === 'sin_red' ? ['mal', '📴 Sin conexión con la nube. Los perfiles de este equipo siguen funcionando y se sincronizarán al volver internet.']
    : ['', 'Comprobando la conexión…'];
  r.innerHTML = `<div class="pf-box"><h1>👤 ¿Quién juega?</h1><p class="pf-sub">Cada perfil tiene su propia partida, guardada en este equipo y en la nube.</p>
  <div class="pf-est ${msgEst[0]}">${msgEst[1]}</div><div id="pf-lista"></div>
  <div class="pf-sec"><h2>➕ Crear un perfil nuevo</h2><div class="pf-fila"><input id="pf-nom" maxlength="24" placeholder="Nombre (máx. 24 letras)" autocomplete="off"><button id="pf-azar" class="ico" title="Nombre aleatorio">🎲</button><button id="pf-crear" class="main">Crear</button></div>
  <div class="pf-msg" id="pf-msg1"></div></div>
  <div class="pf-sec"><h2>🔑 Entrar con un código (otro equipo o navegador)</h2><div class="pf-fila"><input id="pf-cod" maxlength="19" placeholder="XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters"><button id="pf-ent">Entrar</button></div><div class="pf-msg" id="pf-msg2"></div></div>
  <div class="pf-sec"><button id="pf-sin" style="width:100%">Jugar sin perfil (solo en este equipo)</button></div></div>`;
  const L = r.querySelector('#pf-lista');
  if (!lista.length) L.appendChild($e('div', 'pf-nota', 'Aún no hay perfiles en este equipo. Crea uno o entra con un código.'));
  for (const p of lista) {
    const c = $e('div', 'pf-card' + (p.id === act ? ' act' : ''));
    const rs = p.resumen || {};
    c.innerHTML = `<div class="pf-ava">${esc((p.nombre || '?')[0].toUpperCase())}</div><div class="pf-inf"><div class="pf-nom">${esc(p.nombre)}</div><div class="pf-det">Mundos ${rs.completed || 0}/9 · ${rs.score || 0} pts · ${fecha(p.ultimo)}</div></div>`;
    const b = $e('button', 'main', p.id === act ? 'Continuar ▶' : 'Jugar ▶'); b.onclick = () => (p.id === act ? cerrar() : entrarEn(p.id));
    const cod = $e('button', 'ico', '🔑'); cod.title = 'Ver código de acceso'; cod.onclick = () => verCodigo(p);
    const ren = $e('button', 'ico', '✏️'); ren.title = 'Cambiar nombre'; ren.onclick = () => renombrar(p);
    const del = $e('button', 'ico peligro', '🗑'); del.title = 'Borrar perfil'; del.onclick = () => borrar(p);
    c.append(b, cod, ren, del); L.appendChild(c);
  }
  const $ = (s) => r.querySelector(s);
  $('#pf-azar').onclick = () => { $('#pf-nom').value = nombreAleatorio(); };
  $('#pf-crear').onclick = () => crear($('#pf-nom').value, $('#pf-msg1'));
  $('#pf-ent').onclick = () => entrarCodigo($('#pf-cod').value, $('#pf-msg2'));
  $('#pf-sin').onclick = () => { Perfiles.activar(''); if (act) location.reload(); else cerrar(); };
  if (vista.msg) $('#pf-msg1').textContent = vista.msg;
}
function aviso(html, aceptar = 'Entendido') {
  return new Promise((res) => {
    const r = root; const f = $e('div'); f.style.cssText = 'position:fixed;inset:0;z-index:9100;display:grid;place-items:center;background:rgba(0,0,0,.72);padding:14px';
    const bx = $e('div', 'pf-sec'); bx.style.cssText = 'width:min(460px,100%);background:#10233a;color:#eaf3ff'; bx.innerHTML = html + `<div class="pf-fila" style="margin-top:10px"><button class="main" id="av-ok" style="flex:1">${aceptar}</button></div>`;
    f.appendChild(bx); r.appendChild(f); bx.querySelector('#av-ok').onclick = () => { f.remove(); res(true); };
  });
}
function textoCodigo(p) { return `<h2>🔑 Código de acceso de «${esc(p.nombre)}»</h2><div class="pf-cod">${esc(p.codigo)}</div><p class="pf-nota">Apúntalo en un sitio seguro. Con este código entras a tu partida desde <b>cualquier ordenador o móvil</b>. Quien lo tenga puede jugar y modificar esta partida, así que no lo compartas. Si lo pierdes y borras los datos de este navegador, no se puede recuperar.</p>`; }
async function verCodigo(p) { await aviso(textoCodigo(p), 'Cerrar'); }

async function crear(nombre, msg) {
  nombre = limpiarNombre(nombre) || nombreAleatorio();
  msg.style.color = '#cfe3f7'; msg.textContent = 'Creando perfil en la nube…';
  try {
    const primero = !Perfiles.lista().length, env = primero ? legacyEnv() : null;
    const p = await Perfiles.crear(nombre, env || {});
    if (env) { try { localStorage.setItem(Perfiles.claveSave(p.id), JSON.stringify(env)); } catch (e) { /* ok */ } }
    await aviso(textoCodigo(p) + (env ? '<p class="pf-nota">✅ Tu partida anterior de este equipo se ha pasado a este perfil.</p>' : ''), 'Lo he apuntado · Jugar ▶');
    entrarEn(p.id);
  } catch (e) { msg.style.color = '#ffcbb8'; msg.textContent = /Failed to fetch|abort|NetworkError/i.test(e.message) ? 'Sin conexión: para crear un perfil hace falta internet.' : e.sinTabla ? 'La base de datos aún no está preparada (supabase/perfiles.sql).' : e.message; }
}
async function entrarCodigo(cod, msg) {
  msg.style.color = '#cfe3f7'; msg.textContent = 'Buscando perfil…';
  try {
    const { perfil, datos } = await Perfiles.entrarConCodigo(cod);
    if (datos && (datos.d || datos.completed !== undefined)) { try { localStorage.setItem(Perfiles.claveSave(perfil.id), JSON.stringify(datos.d ? datos : { f: 3, t: 0, d: datos })); } catch (e) { /* ok */ } }
    entrarEn(perfil.id);
  } catch (e) { msg.style.color = '#ffcbb8'; msg.textContent = /Failed to fetch|abort/i.test(e.message) ? 'Sin conexión: para entrar con un código hace falta internet.' : e.message; }
}
async function renombrar(p) {
  const n = limpiarNombre(window.prompt('Nuevo nombre del perfil (máx. 24 letras):', p.nombre));
  if (!n || n === p.nombre) return;
  try { await Perfiles.renombrar(p.id, n); pintar(); } catch (e) { pintar({ msg: 'No se pudo cambiar el nombre: ' + e.message }); }
}
async function borrar(p) {
  if (!window.confirm(`¿Borrar el perfil «${p.nombre}»?\n\nSe borra su partida de este equipo y de la nube. No se puede deshacer.`)) return;
  if (!window.confirm(`Última confirmación: se perderá todo el progreso de «${p.nombre}». ¿Borrar de verdad?`)) return;
  try { const eraActivo = Perfiles.activoId === p.id; await Perfiles.borrar(p.id); if (eraActivo) { location.reload(); return; } pintar(); }
  catch (e) { pintar({ msg: 'No se pudo borrar (sin conexión o sin permiso); no se ha borrado nada: ' + e.message }); }
}
function cerrar() { if (root) root.classList.remove('on'); Perfiles.marcarElegido(); chip(); }

let chipEl = null;
function chip() {
  if (!chipEl) { chipEl = $e('button'); chipEl.id = 'pfchip'; chipEl.onclick = () => mostrarPerfiles(); document.body.appendChild(chipEl);
    setInterval(() => { const t = document.getElementById('title'); const vis = t && t.classList.contains('show') && !(root && root.classList.contains('on')); chipEl.style.display = vis ? 'block' : 'none'; refrescarChip(); }, 600); }
  refrescarChip();
}
function refrescarChip() {
  if (!chipEl) return; const p = Perfiles.activo;
  const ic = !p ? '' : NubeEstado.estado === 'ok' ? ' ☁️' : NubeEstado.estado === 'subiendo' ? ' ⏳' : NubeEstado.estado === 'sin_red' ? ' 📴' : '';
  chipEl.textContent = p ? `👤 ${p.nombre}${ic}` : '👤 Sin perfil';
}
export function mostrarPerfiles() {
  montar(); pintar(); root.classList.add('on');
  Nube.estado().then((e) => { estadoNube = e; if (root.classList.contains('on') && !document.activeElement?.matches?.('#pf input')) pintar(); });
}
// al abrir el juego: si no se ha elegido perfil en esta sesión, se muestra la pantalla (a menos que ya haya uno activo)
export function iniciarPerfiles() {
  montar(); chip();
  if (Perfiles.elegidoEnEstaSesion) return;
  if (Perfiles.activo) { Perfiles.marcarElegido(); return; } // ya hay un perfil activo en este equipo: se continúa con él (el chip del título permite cambiar)
  mostrarPerfiles();
}
