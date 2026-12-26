// CATÁLOGO de la Estación Nexus. Solo estética: ningún artículo toca vida, daño, velocidad, energía ni enfriamientos.
// Para añadir una colección basta con añadir entradas aquí.
export const RAREZAS = {
  comun:      { nombre: 'Común',      precio: 2000,  color: '#aab6c8' },
  raro:       { nombre: 'Raro',       precio: 5000,  color: '#3fa9ff' },
  epico:      { nombre: 'Épico',      precio: 10000, color: '#b45cff' },
  legendario: { nombre: 'Legendario', precio: 18000, color: '#ffb52e' },
  mitico:     { nombre: 'Mítico',     precio: 30000, color: '#ff4f8b' },
};

export const CATEGORIAS = [
  { id: 'aspecto',  nombre: 'Aspectos',   icono: '🧬' },
  { id: 'arma',     nombre: 'Armas',      icono: '⚔️' },
  { id: 'aura',     nombre: 'Auras',      icono: '✨' },
  { id: 'estela',   nombre: 'Estelas',    icono: '☄️' },
  { id: 'pose',     nombre: 'Poses',      icono: '🏆' },
  { id: 'gesto',    nombre: 'Gestos',     icono: '👋' },
  { id: 'identidad', nombre: 'Identidad', icono: '🎖️' },
  { id: 'mundos',   nombre: 'Colecciones', icono: '🪐' },
];

export const MUNDOS = [
  ['campfire', 'Camp Fire'], ['sandstorm', 'Dust Storm'], ['quake', 'Earthquake'], ['rockslide', 'Rockslide'], ['hurricane', 'Hurricane'],
  ['flood', 'Tsunami'], ['fire', 'Volcano'], ['ice', 'Glacier'], ['extreme', 'Apocalia'],
];

const HEROES = [['jago', 'Jaglion'], ['kyra', 'Kyra'], ['kairo', 'Kairo'], ['ambar', 'Ámbar'], ['lira', 'Dona'], ['nilo', 'Nilo'], ['halley', 'Bada'], ['voya', 'Voya']];

// aspecto/arma: tonos de sombra → medio → luz (mezcla = cuánto cubre; el resto conserva el color original)
const piel = (a, b, c, mezcla, brillo = 0, barrido = 0, iris = 0) => ({ a, b, c, mezcla, brillo, barrido, iris });

const ASPECTOS = {
  jago:   [['Guardia Obsidiana', 'epico', piel('#0b0b14', '#3a3552', '#c9b6ff', .72, .5)], ['Sol de Titanio', 'legendario', piel('#3a2408', '#c98a22', '#fff0b8', .68, .45, .7)]],
  kyra:   [['Aurora Boreal', 'epico', piel('#08203a', '#1fa58c', '#e6fff6', .68, .55)], ['Rosa Nebular', 'raro', piel('#2a0c2c', '#c4438f', '#ffd9ee', .66)]],
  kairo:  [['Selva de Jade', 'raro', piel('#06210f', '#1f8f55', '#d8ffc0', .66)], ['Magma Ancestral', 'mitico', piel('#1a0503', '#b3321a', '#ffd070', .7, .7, .6, .5)]],
  ambar:  [['Plumaje Zafiro', 'raro', piel('#06143a', '#2a6fe0', '#cfe6ff', .66)], ['Ave Cósmica', 'mitico', piel('#10062a', '#6a3ad8', '#aef4ff', .68, .7, .6, .75)]],
  lira:   [['Musgo Ancestral', 'epico', piel('#0a1408', '#4f7a2a', '#e8ffb0', .7, .55)], ['Cuarzo Ahumado', 'raro', piel('#1c1210', '#8a6a5c', '#fff0e4', .64)]],
  nilo:   [['Río Lunar', 'raro', piel('#101826', '#7388ad', '#f0f6ff', .66)], ['Nutria Neón', 'epico', piel('#12051f', '#8a2bd6', '#4dffd0', .66, .55)]],
  halley: [['Duna Escarlata', 'epico', piel('#1c0408', '#b81e3c', '#ffd3b0', .68, .5)], ['Noche del Desierto', 'legendario', piel('#02030a', '#232a66', '#d6dcff', .74, .6, .8)]],
  voya:   [['Éter Dorado', 'legendario', piel('#241a04', '#b9952c', '#fffbe0', .66, .5, .7)], ['Prisma Nexus', 'mitico', piel('#08101c', '#2bb8c8', '#ffc8f4', .62, .65, .6, .8)]],
};
const ARMAS = {
  jago: ['Filo del Vacío', 'epico', piel('#05060f', '#4b2d8f', '#d9c2ff', .85, .9)],
  kyra: ['Hacha Aurora', 'raro', piel('#06241e', '#22b592', '#e8fff8', .82, .45)],
  kairo: ['Martillo Solar', 'legendario', piel('#2a1402', '#d88a10', '#fff2b0', .84, .7, .8)],
  ambar: ['Discos Prisma', 'mitico', piel('#10082a', '#7a4be0', '#b8fff2', .8, .7, .6, .85)],
  lira: ['Guadaña de Raíz Viva', 'raro', piel('#0c1a06', '#5a9a32', '#f0ffd0', .82, .45)],
  nilo: ['Bumerán Neón', 'comun', piel('#052a12', '#22c864', '#e0ffe8', .75)],
  halley: ['Cañón Carmesí', 'epico', piel('#1c0306', '#c01830', '#ffc0a0', .82, .7)],
  voya: ['Cetro Eclipse', 'legendario', piel('#07050c', '#59309c', '#ffd27a', .8, .75, .7)],
};
const POSES = {
  jago: ['Rugido del Guardián', 'epico', 'guerrero'], kyra: ['Salto de Invierno', 'raro', 'salto'], kairo: ['Pisada Titán', 'raro', 'guerrero'],
  ambar: ['Vuelo de Gala', 'epico', 'salto'], lira: ['Reverencia del Lince', 'comun', 'reverencia'], nilo: ['Zambullida Triunfal', 'raro', 'triunfo'],
  halley: ['Saludo del Fénec', 'epico', 'heroica'], voya: ['Ascenso Estelar', 'legendario', 'heroica'],
};

const fx = (tipo, color, color2) => ({ tipo, color, color2 });

export const ARTICULOS = [];
const add = (o) => ARTICULOS.push({ precio: RAREZAS[o.rareza].precio, ...o });

for (const [h, nombre] of HEROES) {
  ASPECTOS[h].forEach(([n, r, p], i) => add({ id: `asp_${h}_${i}`, cat: 'aspecto', hero: h, nombre: n, rareza: r, piel: p, desc: `Acabado exclusivo para ${nombre}. Cambia solo sus colores y brillos.` }));
  const [an, ar, ap] = ARMAS[h];
  add({ id: `arm_${h}`, cat: 'arma', hero: h, nombre: an, rareza: ar, piel: ap, desc: `Diseño estético para el arma de ${nombre}. Mismo daño y alcance.` });
  const [pn, pr, clip] = POSES[h];
  add({ id: `pos_${h}`, cat: 'pose', hero: h, nombre: pn, rareza: pr, clip, desc: `Presentación al empezar y pose de victoria de ${nombre}.` });
}
const G = (cat, id, nombre, rareza, extra, desc) => add({ id, cat, nombre, rareza, ...extra, desc });
G('aura', 'aur_orbita', 'Órbita Nexus', 'raro', { fx: fx('orbita', '#5ad0ff', '#ffffff') }, 'Satélites de luz girando alrededor del héroe.');
G('aura', 'aur_brasas', 'Brasas Eternas', 'comun', { fx: fx('ascenso', '#ff8a2a', '#ffd36a') }, 'Brasas que suben desde el suelo.');
G('aura', 'aur_petalos', 'Jardín Astral', 'epico', { fx: fx('espiral', '#ff8ad0', '#9affc8') }, 'Espiral de pétalos luminosos.');
G('aura', 'aur_corona', 'Corona de Soles', 'legendario', { fx: fx('corona', '#ffc83a', '#fff4c0') }, 'Un anillo solar sobre la cabeza y un halo a los pies.');
G('aura', 'aur_galaxia', 'Galaxia Viva', 'mitico', { fx: fx('galaxia', '#b06aff', '#5affff') }, 'Una galaxia en miniatura te acompaña.');
G('estela', 'est_chispas', 'Chispas Azules', 'comun', { fx: fx('chispas', '#4ab8ff', '#d8f4ff') }, 'Chispas al correr.');
G('estela', 'est_hojas', 'Brisa Verde', 'raro', { fx: fx('hojas', '#5ae070', '#e8ff9a') }, 'Hojas de luz a tu paso.');
G('estela', 'est_cometa', 'Cola de Cometa', 'epico', { fx: fx('cometa', '#7a8cff', '#ffffff') }, 'Una cola brillante como la de un cometa.');
G('estela', 'est_fenix', 'Paso del Fénix', 'legendario', { fx: fx('cometa', '#ff5a1e', '#ffe08a') }, 'Fuego dorado que se apaga tras de ti.');
G('estela', 'est_arcoiris', 'Senda Prismática', 'mitico', { fx: fx('arcoiris', '#ff4f8b', '#5affff') }, 'Todos los colores del Nexus.');
G('gesto', 'ges_saludo', 'Saludo Galáctico', 'comun', { clip: 'saludo' }, 'Saluda con todo el cuerpo. En partida: tecla Y o el botón de gesto.');
G('gesto', 'ges_baile', 'Baile Antigravedad', 'raro', { clip: 'baile' }, 'Ritmo de la estación. Tecla Y o botón de gesto.');
G('gesto', 'ges_giro', 'Tornado de Alegría', 'epico', { clip: 'salto' }, 'Salto con giro completo. Tecla Y o botón de gesto.');
G('gesto', 'ges_triunfo', 'Celebración Estelar', 'legendario', { clip: 'triunfo' }, 'Puños al cielo y saltos. Tecla Y o botón de gesto.');
const ID = (tipo, id, nombre, rareza, extra, desc) => add({ id, cat: 'identidad', tipo, nombre, rareza, ...extra, desc });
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

// colecciones de los nueve mundos: un recuerdo de cada uno
const COL = [
  ['campfire', 'aura', 'Luciérnagas del Bosque', 'raro', { fx: fx('ascenso', '#c8ff5a', '#fff6a0') }],
  ['sandstorm', 'estela', 'Arenas del Desierto', 'raro', { fx: fx('chispas', '#e8b860', '#fff0c0') }],
  ['quake', 'aura', 'Pulso Sísmico', 'epico', { fx: fx('corona', '#d09a5a', '#ffe8c0') }],
  ['rockslide', 'aura', 'Cristales de la Mina', 'epico', { fx: fx('orbita', '#4fd8ff', '#9a6bff') }],
  ['hurricane', 'estela', 'Ojo del Huracán', 'epico', { fx: fx('hojas', '#9ad8ff', '#ffffff') }],
  ['flood', 'aura', 'Burbujas del Arrecife', 'raro', { fx: fx('ascenso', '#5ae8ff', '#e0ffff') }],
  ['fire', 'estela', 'Lava Viva', 'legendario', { fx: fx('cometa', '#ff2a0a', '#ffb02a') }],
  ['ice', 'aura', 'Nevada del Glaciar', 'epico', { fx: fx('espiral', '#bfeaff', '#ffffff') }],
  ['extreme', 'aura', 'Grieta de Apocalia', 'mitico', { fx: fx('galaxia', '#ff2a6a', '#8a2aff') }],
];
for (const [mundo, cat, n, r, extra] of COL) add({ id: `mun_${mundo}`, cat, mundo, nombre: n, rareza: r, ...extra, desc: `Colección ${MUNDOS.find((m) => m[0] === mundo)[1]}.` });

export const porId = (id) => ARTICULOS.find((a) => a.id === id) || null;
// casilla de equipamiento: una por héroe en aspecto, arma y pose; una global en lo demás
export const casilla = (a) => (a.hero ? `${a.cat}:${a.hero}` : a.cat === 'identidad' ? a.tipo : a.cat);
