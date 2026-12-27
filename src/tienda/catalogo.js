// CATÁLOGO de la Estación Nexus. Solo estética: ningún artículo toca vida, daño, velocidad, energía ni enfriamientos.
// Para añadir una colección basta con añadir entradas aquí.
export const RAREZAS = {
  comun:      { nombre: 'Común',      precio: 2000,  color: '#aab6c8' },
  raro:       { nombre: 'Raro',       precio: 5000,  color: '#3fa9ff' },
  epico:      { nombre: 'Épico',      precio: 10000, color: '#b45cff' },
  legendario: { nombre: 'Legendario', precio: 18000, color: '#ffb52e' },
  mitico:     { nombre: 'Mítico',     precio: 30000, color: '#ff4f8b' },
  original:   { nombre: 'Original',   precio: 0,     color: '#36d6ff' }, // diseño propio del héroe: incluido
};

export const CATEGORIAS = [
  { id: 'aspecto',  nombre: 'Aspectos',   icono: '🧬' },
  { id: 'efecto',   nombre: 'VFX',        icono: '💥' },
  { id: 'aura',     nombre: 'Auras',      icono: '✨' },
  { id: 'estela',   nombre: 'Estelas',    icono: '☄️' },
  { id: 'pose',     nombre: 'Poses',      icono: '🏆' },
  { id: 'identidad', nombre: 'Identidad', icono: '🎖️' },
  { id: 'mundos',   nombre: 'Colecciones', icono: '🪐' },
  { id: 'vfx',      nombre: 'Compañeros', icono: '🐾' }, // Compañeros Nexus (el id se conserva por las compras ya hechas)
  { id: 'huevo',    nombre: 'Huevos',     icono: '🥚' },
  { id: 'jefe',     nombre: 'Jefes',      icono: '👑' },
  { id: 'arma',     nombre: 'Armas',      icono: '⚔️' },
  { id: 'gesto',    nombre: 'Gestos',     icono: '👋' },
];

export const MUNDOS = [
  ['campfire', 'Camp Fire'], ['sandstorm', 'Desert Wrath'], ['quake', 'Earthquake'], ['rockslide', 'Rockslide'], ['hurricane', 'Hurricane'],
  ['flood', 'Tsunami'], ['fire', 'Volcano'], ['ice', 'Glacier'], ['extreme', 'Apocalia'],
];

const HEROES = [['jago', 'Jaglion'], ['kyra', 'Kyra'], ['kairo', 'Kairo'], ['ambar', 'Ámbar'], ['lira', 'Dona'], ['nilo', 'Nilo'], ['halley', 'Bada'], ['voya', 'Voya']];

const miniatura = (id) => `/img/nexus/${id}.webp`;

// armas con su nombre y colores originales
const ARMAS = { jago: 'Hoja de Lava y Trueno', kyra: 'Hacha', kairo: 'Martillo', ambar: 'Dos discos', lira: 'Dalle', nilo: 'Bumerán', halley: 'Cañón de Rosetta', voya: 'Cetro de Saturno' };
const POSES = {
  jago: ['Rugido del Guardián', 'epico', 'jaguar', 'Acecha agazapado, salta al frente y ruge.'], kyra: ['Salto de Invierno', 'raro', 'invierno', 'Doble pirueta sobre el hielo.'], kairo: ['Pisada Titán', 'raro', 'titan', 'Dos pisotones y golpes en el pecho.'],
  ambar: ['Vuelo de Gala', 'epico', 'vuelo', 'Se eleva batiendo los brazos y planea.'], lira: ['Reverencia del Lince', 'comun', 'lince', 'Estirón felino, zarpazos y reverencia.'], nilo: ['Zambullida Triunfal', 'raro', 'zambullida', 'Nada en el aire y gira en barril.'],
  halley: ['Saludo del Fénec', 'epico', 'fenec', 'La danza de las dunas.'], voya: ['Ascenso Estelar', 'legendario', 'estelar', 'Asciende entre estrellas y aterriza de rodilla.'],
};
const DESTELLO = { jago: '#b98cff', kyra: '#3ad8ff', kairo: '#ff6a1e', ambar: '#4ae0ff', lira: '#9aff5a', nilo: '#2ae8d0', halley: '#ffb020', voya: '#ffd86a' };

const fx = (tipo, color, color2, extra) => ({ tipo, color, color2, ...extra });

export const ARTICULOS = [];
const add = (o) => ARTICULOS.push({ precio: RAREZAS[o.rareza].precio, ...o });

for (const [h, nombre] of HEROES) {
  add({ id: `asp_${h}_orig`, cat: 'aspecto', hero: h, nombre: `${nombre} original`, rareza: 'original', incluido: true, img: miniatura(`asp_${h}_orig`), desc: `El diseño de ${nombre}, tal como es.` });
  add({ id: `arm_${h}`, cat: 'arma', hero: h, nombre: ARMAS[h], rareza: 'original', incluido: true, desc: `El arma de ${nombre} con sus colores originales.` });
  const [pn, pr, clip, pd] = POSES[h];
  add({ id: `pos_${h}`, cat: 'pose', hero: h, nombre: pn, rareza: pr, clip, destello: DESTELLO[h], img: miniatura(`pos_${h}`), desc: `${pd} Presentación al empezar y pose de victoria de ${nombre}.` });
}
const G = (cat, id, nombre, rareza, extra, desc) => add({ id, cat, nombre, rareza, ...(cat === 'gesto' ? {} : { img: miniatura(id) }), ...extra, desc });
G('aura', 'aur_orbita', 'Órbita Nexus', 'raro', { fx: fx('orbita', '#5ad0ff', '#ffffff', { esferas: ['azul', 'azul', 'azul'] }) }, 'Satélites de luz girando alrededor del héroe.');
G('aura', 'aur_brasas', 'Brasas Eternas', 'comun', { fx: fx('ascenso', '#ff8a2a', '#ffd36a', { forma: 'llama', esferas: ['fire', 'fire'] }) }, 'Brasas que suben desde el suelo.');
G('aura', 'aur_petalos', 'Jardín Astral', 'epico', { fx: fx('espiral', '#ff8ad0', '#9affc8', { forma: 'hoja', esferas: ['arcoiris', 'arcoiris'] }) }, 'Espiral de pétalos luminosos.');
G('aura', 'aur_corona', 'Corona de Soles', 'legendario', { fx: fx('corona', '#ffc83a', '#fff4c0', { forma: 'estrella', esferas: ['arena', 'arena', 'arena'] }) }, 'Un anillo solar sobre la cabeza y un halo a los pies.');
G('aura', 'aur_galaxia', 'Galaxia Viva', 'mitico', { fx: fx('galaxia', '#b06aff', '#5affff', { forma: 'estrella', esferas: ['galaxia', 'galaxia', 'galaxia'] }) }, 'Una galaxia en miniatura te acompaña.');
G('estela', 'est_chispas', 'Chispas Azules', 'comun', { fx: fx('chispas', '#4ab8ff', '#d8f4ff') }, 'Chispas al correr.');
G('estela', 'est_hojas', 'Brisa Verde', 'raro', { fx: fx('hojas', '#5ae070', '#e8ff9a') }, 'Hojas de luz a tu paso.');
G('estela', 'est_cometa', 'Cola de Cometa', 'epico', { fx: fx('cometa', '#7a8cff', '#ffffff') }, 'Una cola brillante como la de un cometa.');
G('estela', 'est_fenix', 'Paso del Fénix', 'legendario', { fx: fx('fuego', '#ff5a1e', '#ffe08a') }, 'Fuego dorado que se apaga tras de ti.');
G('estela', 'est_arcoiris', 'Senda Prismática', 'mitico', { fx: fx('arcoiris', '#ff4f8b', '#5affff') }, 'Todos los colores del Nexus.');
G('aura', 'aur_magma', 'Aura de Magma', 'legendario', { fx: fx('ascenso', '#ff4a10', '#ffc040', { forma: 'llama', esferas: ['magma', 'magma', 'magma'] }) }, 'Rocas de magma en órbita y lenguas de fuego.');
G('aura', 'aur_obsidiana', 'Aura de Obsidiana', 'epico', { fx: fx('orbita', '#8a4ad8', '#c9a8ff', { forma: 'cristal', esferas: ['apocalia', 'apocalia', 'apocalia'] }) }, 'Núcleos oscuros y esquirlas violetas.');
G('aura', 'aur_boreal', 'Aurora Boreal', 'legendario', { fx: fx('espiral', '#3affb0', '#ff7ad8', { esferas: ['agua', 'agua', 'agua'] }) }, 'Luces del norte que ascienden a tu alrededor.');
G('aura', 'aur_tormenta', 'Tormenta Eléctrica', 'epico', { fx: fx('orbita', '#ffe23a', '#6aa8ff', { forma: 'estrella', esferas: ['rayo', 'rayo', 'rayo', 'rayo'] }) }, 'Núcleos de trueno girando con chispas.');
G('aura', 'aur_eclipse', 'Aura de Eclipse', 'mitico', { fx: fx('corona', '#ff8a1e', '#8a2aff', { forma: 'estrella', esferas: ['apocalia', 'fire', 'apocalia', 'fire'] }) }, 'Sombra y fuego: un eclipse te sigue.');
G('aura', 'aur_cristalina', 'Agua Cristalina', 'raro', { fx: fx('ascenso', '#7ad8ff', '#ffffff', { forma: 'burbuja', esferas: ['azul', 'nieve', 'azul'] }) }, 'Burbujas y perlas de agua pura.');
G('estela', 'est_cristales', 'Senda de Cristal', 'epico', { fx: fx('cristal', '#8ae8ff', '#c49aff') }, 'Esquirlas que caen y se apagan.');
G('estela', 'est_burbujas', 'Burbujas de Mar', 'raro', { fx: fx('burbujas', '#8ae0ff', '#ffffff') }, 'Burbujas que suben tras tus pasos.');
G('estela', 'est_esferas', 'Perlas del Universo', 'legendario', { fx: fx('esferas', '#a8b8ff', '#ffffff', { esferas: ['galaxia', 'arcoiris', 'azul', 'rayo', 'magma'] }) }, 'Pequeñas esferas que quedan flotando un instante.');
// frutas de la carpeta FRUITS girando alrededor del héroe
for (const [id, nombre, rareza, fruta, c1, c2] of [
  ['frambuesa', 'Huerto de Frambuesa', 'raro', 'raspberry', '#ff4a6a', '#9aff5a'],
  ['arandano', 'Huerto de Arándano', 'raro', 'blueberry', '#5a7aff', '#c8e0ff'],
  ['fuego', 'Cosecha de Fuego', 'epico', 'fruta_fuego', '#ff6a1e', '#ffd36a'],
  ['tormenta', 'Cosecha de Tormenta', 'epico', 'fruta_tormenta', '#6aa8ff', '#fff27a'],
  ['demonio', 'Fruta Demonio', 'legendario', 'fruta_demonio', '#c060ff', '#ff5a9a'],
]) G('aura', `aur_fru_${id}`, nombre, rareza, { fx: fx('orbita', c1, c2, { forma: 'estrella', frutas: [fruta, fruta, fruta] }), img: miniatura(`m_${fruta}`) }, 'Tres frutas en órbita con chispas de su color.');
const masc = (modelo, color, color2) => fx('mascota', color, color2, { modelo });
for (const [id, nombre, rareza, modelo, c1, c2, desc] of [
  ['flood', 'Gotín', 'raro', 'blob_flood', '#3ab8ff', '#d8f4ff', 'Una gota viva que te sigue a todas partes.'],
  ['ice', 'Escarchín', 'raro', 'blob_ice', '#9fe4ff', '#ffffff', 'Mascota de hielo con orejitas heladas.'],
  ['sandstorm', 'Terrón', 'epico', 'blob_sandstorm', '#ffc060', '#fff0c0', 'Criatura de arena con runas.'],
  ['fire', 'Ascua', 'epico', 'blob_fire', '#ff6a20', '#ffd070', 'Pequeño blob de lava.'],
  ['hurricane', 'Voltio', 'epico', 'blob_hurricane', '#8a7cff', '#e0d8ff', 'Cuernos y rayo: pura energía.'],
  ['quake', 'Murci', 'legendario', 'blob_quake', '#ff7ac8', '#ffd0ec', 'Blob alado que revolotea a tu lado.'],
  ['rockslide', 'Brotecito', 'legendario', 'blob_rockslide', '#8ad84a', '#ffd060', 'Guardián de roca con un brote.'],
  ['campfire', 'Mellizos', 'comun', 'blob_campfire', '#5ae8d0', '#d8fff4', 'Dos gotitas inseparables.'],
  ['extreme', 'Engranaje', 'mitico', 'blob_extreme', '#c060ff', '#ffd060', 'La criatura mecánica de Apocalia.'],
]) G('vfx', `vfx_${id}`, nombre, rareza, { fx: masc(modelo, c1, c2), img: miniatura(`vfx_${id}`) }, desc);
G('efecto', 'vfx_destellos', 'Destellos Cósmicos', 'comun', { fx: fx('destellos', '#8ad8ff', '#ffe08a') }, 'Estrellas que aparecen y desaparecen.');
G('efecto', 'vfx_explosiones', 'Pequeñas Novas', 'epico', { fx: fx('explosion', '#ff5ab0', '#6affd8') }, 'Estallidos de partículas en miniatura.');
G('efecto', 'vfx_portal', 'Portal de Aparición', 'legendario', { fx: fx('portal', '#5ad0ff', '#c08aff') }, 'Anillos de teletransporte recorren tu cuerpo.');
G('efecto', 'vfx_fragmentos', 'Fragmentos Elementales', 'raro', { fx: fx('fragmentos', '#6affb0', '#b08aff', { forma: 'cristal' }) }, 'Cristales luminosos en órbita.');
// huevos de la carpeta EGGS: flotan al otro lado de la mascota (casilla propia)
for (const [id, nombre, rareza, c1, c2, desc] of [
  ['nieve', 'Huevo de Nieve', 'comun', '#bfeaff', '#ffffff', 'Cubierto de carámbanos.'],
  ['roca', 'Huevo de Roca', 'comun', '#8ad84a', '#e8ffb0', 'Piedra con vetas verdes.'],
  ['agua', 'Huevo de Marea', 'raro', '#4ac8ff', '#e0f8ff', 'Olas de agua viva.'],
  ['desierto', 'Huevo del Desierto', 'raro', '#e8b860', '#fff0c0', 'Escamas de arena del desierto.'],
  ['hoja', 'Huevo del Bosque', 'raro', '#7ad83a', '#f0ffd0', 'Envuelto en brotes nuevos.'],
  ['fuego', 'Huevo de Hoguera', 'epico', '#ff6a20', '#ffd070', 'Lleva una llama encendida.'],
  ['trueno', 'Huevo del Trueno', 'epico', '#4ae0e0', '#b08aff', 'Placas con energía dentro.'],
  ['lava', 'Huevo de Magma', 'legendario', '#ff3a1a', '#ffb02a', 'Escamas al rojo vivo.'],
  ['infernal', 'Huevo Infernal', 'legendario', '#ff7a1a', '#ffd070', 'Coraza negra con espinas.'],
  ['eter', 'Huevo de Éter', 'mitico', '#b45cff', '#e8d8ff', 'Grietas de energía violeta.'],
]) G('huevo', `huevo_${id}`, nombre, rareza, { fx: fx('mascota', c1, c2, { modelo: `huevo_${id}`, lado: -1 }) }, desc);
// jefes de zona: se compran para jugar siendo ellos (cambia lo que se ve; poderes y estadísticas, los del héroe)
for (const [id, nombre, rareza, zona, c1, c2] of [
  ['fenix', 'Fénix Oscuro', 'legendario', 'Camp Fire', '#ff3a10', '#ffb02a'],
  ['grifo', 'Grifo', 'legendario', 'Desert Wrath', '#e0b830', '#fff0b0'],
  ['minotauro', 'Minotauro', 'legendario', 'Earthquake', '#c8944c', '#ffe0a0'],
  ['medusa', 'Medusa', 'legendario', 'Rockslide', '#3aff6a', '#d0ffd8'],
  ['long', 'Long', 'legendario', 'Hurricane', '#5ac8ff', '#e0f4ff'],
  ['kraken', 'Kraken', 'legendario', 'Tsunami', '#3a8aff', '#c0e0ff'],
  ['kerberos', 'Kerberos', 'legendario', 'Volcano', '#ff5a1a', '#ffc060'],
  ['fenrir', 'Fenrir', 'legendario', 'Glacier', '#9ad8ff', '#ffffff'],
  ['leviatan', 'Leviatán', 'mitico', 'Apocalia', '#6a80ff', '#c0a0ff'],
]) G('jefe', `jefe_${id}`, nombre, rareza, { fx: fx('jefe', c1, c2, { modelo: `jefe_${id}` }) }, `Jefe de zona de ${zona}. Equípalo y juega siendo él, con los poderes del héroe que elijas.`);
G('gesto', 'ges_saludo', 'Saludo Galáctico', 'comun', { clip: 'saludo', oculto: true }, // retirado de momento: quitar «oculto» para recuperarlo
  'Saluda con todo el cuerpo. En partida: tecla Y o el botón de gesto.');
G('gesto', 'ges_baile', 'Baile Antigravedad', 'raro', { clip: 'baile' }, 'Ritmo de la estación. Tecla Y o botón de gesto.');
G('gesto', 'ges_giro', 'Tornado de Alegría', 'epico', { clip: 'salto' }, 'Salto con giro completo. Tecla Y o botón de gesto.');
G('gesto', 'ges_triunfo', 'Celebración Estelar', 'legendario', { clip: 'triunfo' }, 'Puños al cielo y saltos. Tecla Y o botón de gesto.');
const ID = (tipo, id, nombre, rareza, extra, desc) => add({ id, cat: 'identidad', tipo, nombre, rareza, img: miniatura(id), ...extra, desc });
ID('avatar', 'ava_cometa', 'Emblema Cometa', 'comun', { emblema: '☄️' }, 'Avatar para tu panel.');
ID('avatar', 'ava_planeta', 'Emblema Saturnal', 'raro', { emblema: '🪐' }, 'Avatar para tu panel.');
ID('avatar', 'ava_alien', 'Visitante', 'epico', { emblema: '👽' }, 'Avatar para tu panel.');
ID('insignia', 'ins_escudo', 'Protector del Nexus', 'raro', { emblema: '🛡️' }, 'Insignia junto a tu nombre.');
ID('insignia', 'ins_estrella', 'Estrella de Rescate', 'epico', { emblema: '🌟' }, 'Insignia junto a tu nombre.');
ID('marco', 'mar_titanio', 'Marco de Titanio', 'comun', { color: '#c8d4e8' }, 'Marco metálico para tu panel.');
ID('marco', 'mar_plasma', 'Marco de Plasma', 'epico', { color: '#b45cff' }, 'Marco de energía para tu panel.');
ID('marco', 'mar_solar', 'Marco Solar', 'legendario', { color: '#ffb52e' }, 'Marco dorado animado.');
ID('titulo', 'tit_viajero', 'Viajero Estelar', 'comun', {}, 'Título bajo tu nombre.');
ID('titulo', 'tit_guardian', 'Guardián de los Nueve', 'epico', {}, 'Título bajo tu nombre.');
ID('titulo', 'tit_leyenda', 'Leyenda CATAC', 'mitico', {}, 'Título bajo tu nombre.');

const EMBLEMAS = { // fruta y distintivo elemental de cada héroe
  jago: ['higo', 'Higo de Piedra', '#b98cff', '⬢', 'Roca'], kyra: ['cloudberry', 'Baya de Nube', '#3ad8ff', '❄', 'Hielo'], kairo: ['fruta_fuego', 'Fruta de Fuego', '#ff6a1e', '▲', 'Fuego'], ambar: ['fruta_tormenta', 'Fruta de Tormenta', '#6aa8ff', '⚡', 'Aire'],
  lira: ['raspberry', 'Frambuesa Salvaje', '#7ad83a', '❦', 'Tierra'], nilo: ['blueberry', 'Arándano Marino', '#2ae8d0', '≋', 'Agua'], halley: ['starfruit', 'Estrella del Desierto', '#ffb020', '☀', 'Arena'], voya: ['fruta_demonio', 'Fruta del Vacío', '#e06aff', '✦', 'Éter'],
};
const distintivo = (c, g) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#101830"/></linearGradient></defs><path d="M50 4 90 27v46L50 96 10 73V27Z" fill="url(#g)" stroke="#fff" stroke-width="4"/><path d="M50 14 81 32v36L50 86 19 68V32Z" fill="none" stroke="${c}" stroke-width="2"/><text x="50" y="67" font-size="46" text-anchor="middle" fill="#fff">${g}︎</text></svg>`);
for (const [h, nombre] of HEROES) {
  const [fruta, nf, color, glifo, elemento] = EMBLEMAS[h];
  add({ id: `emb_${h}`, cat: 'identidad', tipo: 'avatar', hero: h, nombre: nf, rareza: 'epico', img: miniatura(`m_${fruta}`), desc: `Emblema de ${nombre} para su panel.` });
  add({ id: `sim_${h}`, cat: 'identidad', tipo: 'insignia', hero: h, nombre: `Sello de ${elemento}`, rareza: 'raro', img: distintivo(color, glifo), desc: `Distintivo elemental de ${nombre}, junto a su nombre.` });
}

// colecciones de los nueve mundos: un recuerdo de cada uno
const COL = [
  ['campfire', 'aura', 'Luciérnagas del Bosque', 'raro', { fx: fx('ascenso', '#c8ff5a', '#fff6a0') }],
  ['sandstorm', 'estela', 'Arenas del Desierto', 'raro', { fx: fx('arena', '#e8b860', '#fff0c0') }],
  ['quake', 'aura', 'Pulso Sísmico', 'epico', { fx: fx('corona', '#d09a5a', '#ffe8c0', { forma: 'cristal' }) }],
  ['rockslide', 'aura', 'Cristales de la Mina', 'epico', { fx: fx('orbita', '#4fd8ff', '#9a6bff', { forma: 'cristal' }) }],
  ['hurricane', 'estela', 'Ojo del Huracán', 'epico', { fx: fx('hojas', '#9ad8ff', '#ffffff') }],
  ['flood', 'aura', 'Burbujas del Arrecife', 'raro', { fx: fx('ascenso', '#5ae8ff', '#e0ffff', { forma: 'burbuja', esferas: ['agua', 'agua'] }) }],
  ['fire', 'estela', 'Lava Viva', 'legendario', { fx: fx('fuego', '#ff2a0a', '#ffb02a') }],
  ['ice', 'aura', 'Nevada del Glaciar', 'epico', { fx: fx('espiral', '#bfeaff', '#ffffff', { forma: 'estrella', esferas: ['nieve', 'nieve'] }) }],
  ['extreme', 'aura', 'Grieta de Apocalia', 'mitico', { fx: fx('galaxia', '#ff2a6a', '#8a2aff', { forma: 'cristal', esferas: ['apocalia', 'apocalia'] }) }],
];
for (const [mundo, cat, n, r, extra] of COL) add({ id: `mun_${mundo}`, img: miniatura(`mun_${mundo}`), cat, mundo, nombre: n, rareza: r, ...extra, desc: `Colección ${MUNDOS.find((m) => m[0] === mundo)[1]}.` });

// COLECCIONES temáticas: solo agrupan artículos existentes (se compran una vez, estén en las que estén)
const ids = (f) => ARTICULOS.filter(f).map((a) => a.id);
export const COLECCIONES = [
  ['nucleos', 'Núcleos Cósmicos', '#b06aff', 'Auras con las esferas como núcleos de energía.', ['aur_orbita', 'aur_galaxia', 'aur_tormenta', 'aur_magma', 'aur_obsidiana', 'aur_eclipse']],
  ['criaturas', 'Criaturas Galácticas', '#5affc0', 'Las nueve mascotas blob.', ids((a) => a.cat === 'vfx')],
  ['frutos', 'Frutos Elementales', '#ff6a8a', 'Emblemas y auras de fruta.', ids((a) => a.id.startsWith('emb_') || !!a.fx?.frutas)],
  ['esferas', 'Esferas del Universo', '#5ad0ff', 'Estelas y auras de agua, nieve y estrellas.', ['est_esferas', 'aur_cristalina', 'aur_boreal', 'aur_petalos', 'aur_corona', 'mun_ice', 'mun_flood']],
  ['guardianes', 'Guardianes de las Catástrofes', '#ffc040', 'Un recuerdo de cada uno de los nueve mundos.', ids((a) => !!a.mundo)],
  ['primordiales', 'Energías Primordiales', '#ff8a2a', 'Destellos, novas y elementos en movimiento.', ['vfx_destellos', 'vfx_explosiones', 'vfx_portal', 'vfx_fragmentos', 'est_cristales', 'est_fenix', 'est_burbujas', 'aur_brasas']],
  ['apocalipsis', 'Fragmentos del Apocalipsis', '#ff2a6a', 'Lo más oscuro de Apocalia.', ['mun_extreme', 'vfx_extreme', 'aur_eclipse', 'aur_obsidiana', 'emb_voya', 'mun_fire']],
].map(([id, nombre, color, desc, piezas]) => ({ id, nombre, color, desc, piezas }));

export const porId = (id) => ARTICULOS.find((a) => a.id === id) || null;
// casilla de equipamiento: una por héroe en aspecto, arma y pose; una global en lo demás
export const casilla = (a) => (a.cat === 'identidad' ? (a.hero ? `${a.tipo}:${a.hero}` : a.tipo) : a.hero ? `${a.cat}:${a.hero}` : a.cat);
