/* JUGADORES. El NOMBRE normalizado (sin mayúsculas, tildes ni símbolos) es la clave de la partida: mismo nombre = misma partida,
   nombre nuevo = partida nueva. Aquí solo se guarda la lista de jugadores de ESTE equipo y cuál está activo; cada partida
   vive en su propia clave (save.js) y se sincroniza con la nube (nube.js). No hay contraseñas. */
const LS_LISTA = 'gs_perfiles', LS_ACTIVO = 'gs_perfil_activo', LS_ELEGIDO = 'gs_perfil_ok', LS_ULTIMO = 'gs_ultimo_nombre';
const leerLista = () => { try { const l = JSON.parse(localStorage.getItem(LS_LISTA) || '[]'); return Array.isArray(l) ? l.filter((p) => p && p.clave) : []; } catch (e) { return []; } };
const guardarLista = (l) => { try { localStorage.setItem(LS_LISTA, JSON.stringify(l)); } catch (e) { /* sin almacenamiento */ } };

export const limpiarNombre = (n) => String(n || '').replace(/[<>"&]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
// «Ceniza  del Éter» y «ceniza del eter» son el mismo jugador
export function normalizar(n) {
  const s = limpiarNombre(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ ]+/g, '').trim().replace(/\s+/g, '_');
  return s.length >= 2 ? s.slice(0, 40) : '';
}

// nombres aleatorios del universo del juego (guardianes, animales, elementos y mundos)
const A = ['Ceniza', 'Brasa', 'Aurora', 'Trueno', 'Escarcha', 'Marea', 'Ventisca', 'Ámbar', 'Obsidiana', 'Cometa', 'Relámpago', 'Rubí', 'Niebla', 'Sol', 'Luna', 'Tormenta', 'Coral', 'Jade', 'Volcán', 'Estrella', 'Zafiro', 'Ráfaga'];
const B = ['Guardián', 'Zorro', 'León', 'Dragón', 'Fénix', 'Lince', 'Halcón', 'Lobo', 'Jaguar', 'Ajolote', 'Grifo', 'Pantera', 'Centinela', 'Explorador', 'Domador', 'Rescatista', 'Titán'];
const C = ['de Camp Fire', 'del Glaciar', 'del Desierto', 'de Apocalia', 'del Éter', 'de las Cuatro Estaciones', 'del Volcán', 'de Huravela', 'Salvaje', 'Valiente', 'Eterno', 'Estelar'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function nombreAleatorio() {
  for (let i = 0; i < 10; i++) { const n = Math.random() < 0.5 ? `${pick(B)} ${pick(A)}` : `${pick(B)} ${pick(C)}`; if (n.length <= 24) return n; }
  return `${pick(B)} ${pick(A)}`;
}

export const Perfiles = {
  lista: leerLista,
  get activoId() { try { return localStorage.getItem(LS_ACTIVO) || ''; } catch (e) { return ''; } },
  get(clave) { return leerLista().find((p) => p.clave === clave) || null; },
  get activo() { return this.get(this.activoId); },
  get ultimoNombre() { try { return localStorage.getItem(LS_ULTIMO) || ''; } catch (e) { return ''; } },
  activar(clave, nombre) { try { localStorage.setItem(LS_ACTIVO, clave); if (nombre) localStorage.setItem(LS_ULTIMO, nombre); sessionStorage.setItem(LS_ELEGIDO, '1'); } catch (e) { /* ok */ } },
  get elegidoEnEstaSesion() { try { return sessionStorage.getItem(LS_ELEGIDO) === '1'; } catch (e) { return false; } },
  marcarElegido() { try { sessionStorage.setItem(LS_ELEGIDO, '1'); } catch (e) { /* ok */ } },
  claveSave: (clave) => (clave ? `gs_save_v3_${clave}` : 'gs_save_v2'),
  // registra al jugador en este equipo (si ya existía conserva su nombre original)
  registrar(clave, nombre) {
    const l = leerLista(); let p = l.find((x) => x.clave === clave);
    if (!p) { p = { clave, nombre, creado: Date.now(), resumen: {} }; l.push(p); }
    p.ultimo = Date.now(); guardarLista(l); return p;
  },
  resumen(clave, r) { const l = leerLista(), p = l.find((x) => x.clave === clave); if (!p) return; p.resumen = { ...(p.resumen || {}), ...r }; p.ultimo = Date.now(); guardarLista(l); },
};
