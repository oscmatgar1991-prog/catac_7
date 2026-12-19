/* GUARDADO EN LA NUBE (Supabase). Solo usa la URL del proyecto y la clave PÚBLICA («publishable»): son públicas por diseño.
   La tabla no se puede leer ni escribir con esa clave; todo pasa por dos funciones SQL (supabase/perfiles.sql).
   La partida se identifica por el nombre de jugador normalizado (sin contraseñas). */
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
    if (!r.ok) { const m = (j && (j.message || j.hint || j.code)) || `HTTP ${r.status}`; const e = new Error(m); e.status = r.status; e.sinTabla = /Could not find the function|does not exist|PGRST202|42883/.test(JSON.stringify(j || '')) || r.status === 404; throw e; }
    return j;
  } finally { clearTimeout(to); }
}

export const Nube = {
  // ¿hay conexión con el servicio y está instalado el SQL? → 'ok' | 'sin_sql' | 'sin_red'
  async estado() {
    try { await rpc('perfil_entrar', { p_clave: '__comprobacion__' }, 8000); return 'ok'; }
    catch (e) { return e.sinTabla ? 'sin_sql' : 'sin_red'; }
  },
  async entrar(clave, ms) { const r = await rpc('perfil_entrar', { p_clave: clave }, ms); return r && r[0] ? r[0] : null; }, // {clave,nombre,datos,actualizado} | null
  guardar: (clave, nombre, datos) => rpc('perfil_guardar', { p_clave: clave, p_nombre: nombre, p_datos: datos }),
  // al cerrar la pestaña: petición «keepalive» que el navegador termina aunque la página ya no exista
  guardarAlCerrar(clave, nombre, datos) {
    fetch(`${NUBE_URL}/rest/v1/rpc/perfil_guardar`, { method: 'POST', keepalive: true, headers: { apikey: CLAVE, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_clave: clave, p_nombre: nombre, p_datos: datos }) }).catch(() => {});
  },
};
