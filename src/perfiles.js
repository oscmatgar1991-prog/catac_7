/* PERFILES DE JUGADOR. Cada perfil tiene un id único (UUID creado en la nube), un nombre editable y un CÓDIGO DE ACCESO
   secreto con el que se entra desde otro ordenador o navegador. Aquí solo se guarda la lista de perfiles de ESTE equipo
   (id, nombre, código y un resumen del progreso); la partida de cada perfil vive en su propia clave (save.js) y en la nube. */
import { Nube } from './nube.js';

const LS_LISTA = 'gs_perfiles', LS_ACTIVO = 'gs_perfil_activo', LS_VISTO = 'gs_perfil_ok';
const leerLista = () => { try { const l = JSON.parse(localStorage.getItem(LS_LISTA) || '[]'); return Array.isArray(l) ? l.filter((p) => p && p.id && p.codigo) : []; } catch (e) { return []; } };
const guardarLista = (l) => { try { localStorage.setItem(LS_LISTA, JSON.stringify(l)); } catch (e) { /* sin almacenamiento */ } };

const ALF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin 0/O/1/I para no confundir al teclearlo
export function nuevoCodigo() {
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  const s = Array.from(b, (v) => ALF[v % ALF.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}
export const normalizarCodigo = (c) => { const s = String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === 16 ? `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}` : ''; };

// nombres aleatorios del universo del juego (guardianes, animales, mundos de fuego, hielo, tormenta…)
const A = ['Ceniza', 'Brasa', 'Aurora', 'Trueno', 'Escarcha', 'Marea', 'Ventisca', 'Ámbar', 'Obsidiana', 'Cometa', 'Relámpago', 'Rubí', 'Niebla', 'Sol', 'Luna', 'Tormenta', 'Coral', 'Jade', 'Volcán', 'Estrella'];
const B = ['Guardián', 'Zorro', 'León', 'Dragón', 'Fénix', 'Lince', 'Halcón', 'Lobo', 'Jaguar', 'Ajolote', 'Grifo', 'Pantera', 'Centinela', 'Explorador', 'Domador', 'Rescatista'];
const C = ['de Camp Fire', 'del Glaciar', 'del Desierto', 'de Apocalia', 'del Éter', 'de las Cuatro Estaciones', 'del Volcán', 'de Huravela', 'Salvaje', 'Valiente', 'Eterno', 'Estelar'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function nombreAleatorio() {
  for (let i = 0; i < 8; i++) {
    const n = Math.random() < 0.5 ? `${pick(B)} ${pick(A)}` : `${pick(B)} ${pick(C)}`;
    if (n.length <= 24) return n;
  }
  return `${pick(B)} ${pick(A)}`.slice(0, 24);
}
export const limpiarNombre = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 24);

export const Perfiles = {
  lista: leerLista,
  get activoId() { try { return localStorage.getItem(LS_ACTIVO) || ''; } catch (e) { return ''; } },
  get(id) { return leerLista().find((p) => p.id === id) || null; },
  get activo() { return this.get(this.activoId); },
  activar(id) { try { if (id) localStorage.setItem(LS_ACTIVO, id); else localStorage.removeItem(LS_ACTIVO); sessionStorage.setItem(LS_VISTO, '1'); } catch (e) { /* ok */ } },
  get elegidoEnEstaSesion() { try { return sessionStorage.getItem(LS_VISTO) === '1'; } catch (e) { return false; } },
  marcarElegido() { try { sessionStorage.setItem(LS_VISTO, '1'); } catch (e) { /* ok */ } },
  claveSave: (id) => (id ? `gs_save_v3_${id}` : 'gs_save_v2'),

  // resumen visible en la lista (se actualiza en cada guardado de la partida activa)
  resumen(id, r) {
    const l = leerLista(), p = l.find((x) => x.id === id); if (!p) return;
    p.resumen = { ...(p.resumen || {}), ...r }; p.ultimo = Date.now(); guardarLista(l);
  },
  agregar(p) { const l = leerLista().filter((x) => x.id !== p.id); l.push(p); guardarLista(l); },

  // CREAR (necesita la nube: el id único lo genera el servidor). datos = envoltorio de partida inicial
  async crear(nombre, datos) {
    nombre = limpiarNombre(nombre); if (!nombre) throw new Error('Escribe un nombre');
    const codigo = nuevoCodigo();
    const id = await Nube.crear(nombre, codigo, datos);
    const p = { id, nombre, codigo, creado: Date.now(), ultimo: Date.now(), resumen: {}, nube: 'ok' };
    this.agregar(p);
    return p;
  },
  // ENTRAR desde otro equipo con el código de acceso: baja la partida de la nube
  async entrarConCodigo(codigoCrudo) {
    const codigo = normalizarCodigo(codigoCrudo); if (!codigo) throw new Error('El código tiene 16 letras y números (XXXX-XXXX-XXXX-XXXX)');
    const r = await Nube.entrar(codigo); if (!r) throw new Error('No existe ningún perfil con ese código');
    const p = { id: r.id, nombre: r.nombre, codigo, creado: Date.now(), ultimo: Date.now(), resumen: {}, nube: 'ok' };
    this.agregar(p);
    return { perfil: p, datos: r.datos };
  },
  async renombrar(id, nombre) {
    nombre = limpiarNombre(nombre); if (!nombre) throw new Error('Escribe un nombre');
    const p = this.get(id); if (!p) return;
    await Nube.renombrar(id, p.codigo, nombre);
    const l = leerLista(); l.find((x) => x.id === id).nombre = nombre; guardarLista(l);
  },
  // BORRAR: primero en la nube (si falla no se borra nada) y luego los datos locales de ese perfil
  async borrar(id) {
    const p = this.get(id); if (!p) return;
    await Nube.borrar(id, p.codigo);
    guardarLista(leerLista().filter((x) => x.id !== id));
    for (const suf of ['', '_bak']) { try { localStorage.removeItem(this.claveSave(id) + suf); } catch (e) { /* ok */ } }
    try { indexedDB.deleteDatabase(`guardianes_salvajes_${id}`); } catch (e) { /* ok */ }
    if (this.activoId === id) { try { localStorage.removeItem(LS_ACTIVO); } catch (e) { /* ok */ } }
  },
};
