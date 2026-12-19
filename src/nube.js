/* GUARDADO EN LA NUBE (Supabase). Solo usa la URL del proyecto y la clave PÚBLICA («publishable»): son públicas por diseño.
   La tabla de perfiles no se puede leer con esa clave; todo pasa por funciones SQL que exigen el código de acceso secreto
   de cada perfil (supabase/perfiles.sql). Ninguna clave privada vive en el juego. */
export const NUBE_URL = 'https://oxuexsgzmjfawinxkzae.supabase.co';
const CLAVE = 'sb_publishable_Ckiu1nxdf3kFbpvNSNmADg_YyrB_9wA';

async function rpc(fn, args, ms = 12000) {
  const ac = new AbortController(), to = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(`${NUBE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', signal: ac.signal,
      headers: { apikey: CLAVE, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { /* no JSON */ }
    if (!r.ok) { const m = (j && (j.message || j.hint || j.code)) || `HTTP ${r.status}`; const e = new Error(m); e.status = r.status; e.sinTabla = /Could not find the function|does not exist|PGRST202|42883/.test(JSON.stringify(j || '')); throw e; }
    return j;
  } finally { clearTimeout(to); }
}

export const Nube = {
  // ¿hay conexión con el servicio y está instalado el SQL? → 'ok' | 'sin_sql' | 'sin_red'
  async estado() {
    try { await rpc('perfil_entrar', { p_codigo: 'comprobacion-sin-perfil' }, 8000); return 'ok'; }
    catch (e) { return e.sinTabla ? 'sin_sql' : 'sin_red'; }
  },
  crear: (nombre, codigo, datos) => rpc('perfil_crear', { p_nombre: nombre, p_codigo: codigo, p_datos: datos }), // → uuid
  async entrar(codigo) { const r = await rpc('perfil_entrar', { p_codigo: codigo }); return r && r[0] ? r[0] : null; },
  guardar: (id, codigo, datos) => rpc('perfil_guardar', { p_id: id, p_codigo: codigo, p_datos: datos }),
  // al cerrar la pestaña: petición «keepalive» que el navegador termina aunque la página ya no exista
  guardarAlCerrar(id, codigo, datos) {
    fetch(`${NUBE_URL}/rest/v1/rpc/perfil_guardar`, { method: 'POST', keepalive: true, headers: { apikey: CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: id, p_codigo: codigo, p_datos: datos }) }).catch(() => {});
  },
  renombrar: (id, codigo, nombre) => rpc('perfil_renombrar', { p_id: id, p_codigo: codigo, p_nombre: nombre }),
  borrar: (id, codigo) => rpc('perfil_borrar', { p_id: id, p_codigo: codigo }),
};
