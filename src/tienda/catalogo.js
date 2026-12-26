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
  { id: 'vfx',      nombre: 'VFX',        icono: '🔮' },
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
const miniatura = (id) => `/img/nexus/${id}.webp`;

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
  jago: ['Rugido del Guardián', 'epico', 'jaguar', 'Acecha agazapado, salta al frente y ruge.'], kyra: ['Salto de Invierno', 'raro', 'invierno', 'Doble pirueta sobre el hielo.'], kairo: ['Pisada Titán', 'raro', 'titan', 'Dos pisotones y golpes en el pecho.'],
  ambar: ['Vuelo de Gala', 'epico', 'vuelo', 'Se eleva batiendo los brazos y planea.'], lira: ['Reverencia del Lince', 'comun', 'lince', 'Estirón felino, zarpazos y reverencia.'], nilo: ['Zambullida Triunfal', 'raro', 'zambullida', 'Nada en el aire y gira en barril.'],
  halley: ['Saludo del Fénec', 'epico', 'fenec', 'La danza de las dunas.'], voya: ['Ascenso Estelar', 'legendario', 'estelar', 'Asciende entre estrellas y aterriza de rodilla.'],
};
const DESTELLO = { jago: '#b98cff', kyra: '#3ad8ff', kairo: '#ff6a1e', ambar: '#4ae0ff', lira: '#9aff5a', nilo: '#2ae8d0', halley: '#ffb020', voya: '#ffd86a' };
const ROPA = { // aspecto 0: armadura · aspecto 1: astral
  jago: ['hombreras y brazales de roca cristalizada', 'corona y abanico de cristales'], kyra: ['hombreras y brazales de hielo', 'tiara y copo de nieve a la espalda'],
  kairo: ['hombreras y brazales con cuernos de magma', 'corona y espinas dorsales'], ambar: ['hombreras y brazales emplumados', 'diadema y alas de energía'],
  lira: ['hombreras y brazales de hojas', 'corona y manto de follaje'], nilo: ['hombreras y brazales de gotas', 'corona y anillo de agua'],
  halley: ['hombreras y brazales solares', 'corona y disco solar'], voya: ['hombreras y brazales estelares', 'halo y estrellas'],
};

const fx = (tipo, color, color2, extra) => ({ tipo, color, color2, ...extra });

export const ARTICULOS = [];
const add = (o) => ARTICULOS.push({ precio: RAREZAS[o.rareza].precio, ...o });

for (const [h, nombre] of HEROES) {
  ASPECTOS[h].forEach(([n, r, p], i) => add({ id: `asp_${h}_${i}`, cat: 'aspecto', hero: h, nombre: n, rareza: r, piel: { ...p, ...(i ? { metal: 0.2, rugo: 0.4 } : { metal: 0.6, rugo: 0.3 }) }, ropa: i, img: miniatura(`asp_${h}_${i}`), desc: `Acabado ${i ? 'astral' : 'de armadura'} para ${nombre}: ${ROPA[h][i]}, con su núcleo de energía.` }));
  const [an, ar, ap] = ARMAS[h];
  add({ id: `arm_${h}`, cat: 'arma', hero: h, nombre: an, rareza: ar, piel: ap, desc: `Diseño estético para el arma de ${nombre}. Mismo daño y alcance.` });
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
G('vfx', 'vfx_destellos', 'Destellos Cósmicos', 'comun', { fx: fx('destellos', '#8ad8ff', '#ffe08a') }, 'Estrellas que aparecen y desaparecen.');
G('vfx', 'vfx_explosiones', 'Pequeñas Novas', 'epico', { fx: fx('explosion', '#ff5ab0', '#6affd8') }, 'Estallidos de partículas en miniatura.');
G('vfx', 'vfx_portal', 'Portal de Aparición', 'legendario', { fx: fx('portal', '#5ad0ff', '#c08aff') }, 'Anillos de teletransporte recorren tu cuerpo.');
G('vfx', 'vfx_fragmentos', 'Fragmentos Elementales', 'raro', { fx: fx('fragmentos', '#6affb0', '#b08aff', { forma: 'cristal' }) }, 'Cristales luminosos en órbita.');
G('gesto', 'ges_saludo', 'Saludo Galáctico', 'comun', { clip: 'saludo' }, 'Saluda con todo el cuerpo. En partida: tecla Y o el botón de gesto.');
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
  ['criaturas', 'Criaturas Galácticas', '#5affc0', 'Las nueve mascotas blob.', ids((a) => a.fx?.tipo === 'mascota')],
  ['frutos', 'Frutos Elementales', '#ff6a8a', 'El emblema frutal de cada héroe.', ids((a) => a.id.startsWith('emb_'))],
  ['esferas', 'Esferas del Universo', '#5ad0ff', 'Estelas y auras de agua, nieve y estrellas.', ['est_esferas', 'aur_cristalina', 'aur_boreal', 'aur_petalos', 'aur_corona', 'mun_ice', 'mun_flood']],
  ['guardianes', 'Guardianes de las Catástrofes', '#ffc040', 'Un recuerdo de cada uno de los nueve mundos.', ids((a) => !!a.mundo)],
  ['primordiales', 'Energías Primordiales', '#ff8a2a', 'Destellos, novas y elementos en movimiento.', ['vfx_destellos', 'vfx_explosiones', 'vfx_portal', 'vfx_fragmentos', 'est_cristales', 'est_fenix', 'est_burbujas', 'aur_brasas']],
  ['apocalipsis', 'Fragmentos del Apocalipsis', '#ff2a6a', 'Lo más oscuro de Apocalia.', ['mun_extreme', 'vfx_extreme', 'aur_eclipse', 'aur_obsidiana', 'emb_voya', 'mun_fire']],
].map(([id, nombre, color, desc, piezas]) => ({ id, nombre, color, desc, piezas }));

export const porId = (id) => ARTICULOS.find((a) => a.id === id) || null;
// casilla de equipamiento: una por héroe en aspecto, arma y pose; una global en lo demás
export const casilla = (a) => (a.cat === 'identidad' ? (a.hero ? `${a.tipo}:${a.hero}` : a.tipo) : a.hero ? `${a.cat}:${a.hero}` : a.cat);
