// ICONOGRAFÍA PROPIA (SVG original, sin librerías ni licencias de terceros): habilidades e inventario.
// Cada categoría tiene una SILUETA distinta; cada héroe aporta su color y su emblema elemental.
let uid = 0;

const shade = (hex, k) => { // k<0 oscurece, k>0 aclara
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join('')}`;
};
const grad = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
const METAL = (id) => grad(id, '#ffffff', '#c9d6e8', '#6d7f9c');
const GOLD = (id) => grad(id, '#fff6c2', '#ffc53d', '#a86a0c');
const INK = '#0b1220';
const svg = (body, defs) => `<svg class="ico3d" viewBox="0 0 48 48" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
// pieza con volumen: sombra, relleno degradado, borde oscuro
const piece = (d, fill, w = 1.6) => `<path d="${d}" fill="${INK}" opacity=".45" transform="translate(0 2)"/><path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round"/>`;
const shine = (d, o = 0.75) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity="${o}"/>`;

// emblema elemental de cada héroe (dibujado en un cuadro de 16×16 centrado en 0,0)
const EMBLEM = {
  jago: 'M-7 4 -4 -4 0 -7 5 -3 7 4 2 7 -4 6Z',                                                                   // roca
  kairo: 'M0 -8C5 -3 7 0 5 4C4 7 1 8 0 8C-2 8 -6 6 -5 2C-5 -1 -2 -1 -2 -4C0 -3 1 -2 1 0C3 -2 2 -5 0 -8Z',          // fuego
  kyra: 'M-1.4 -8H1.4V-3L5 -6 6.6 -3.6 3 -1 7.5 .2 6.6 3 2.4 2 4 6.4 1.4 7.6 0 3.6 -1.4 7.6 -4 6.4 -2.4 2 -6.6 3 -7.5 .2 -3 -1 -6.6 -3.6 -5 -6 -1.4 -3Z', // hielo
  halley: 'M-6 -8H6V-6L2 0 6 6V8H-6V6L-2 0 -6 -6Z',                                                                // arena
  lira: 'M0 8C-1 3 -1 1 -7 -1C-8 -7 -2 -7 0 -2C1 -8 8 -8 8 -4C5 1 2 1 1 3L1 8Z',                                   // tierra (brote)
  ambar: 'M1 -8 -6 1H-1L-3 8 6 -2H1L4 -8Z',                                                                        // aire / trueno
  nilo: 'M0 -8C4 -2 6 1 6 3A6 5.5 0 1 1 -6 3C-6 1 -4 -2 0 -8Z',                                                    // agua
  voya: 'M0 -8 2 -2 8 0 2 2 0 8 -2 2 -8 0 -2 -2Z',                                                                 // éter
};
const emblem = (hero, x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="${EMBLEM[hero] || EMBLEM.voya}" fill="${fill}" stroke="${INK}" stroke-width="${1.2 / s}" stroke-linejoin="round"/></g>`;

const CATEGORY = {
  // VELOCIDAD: bota alada lanzada hacia delante, con estelas
  velocidad: (h, c, g) => `<path d="M2 17H15M4 25H13M1 33H12" stroke="${c}" stroke-width="3" stroke-linecap="round"/>
    ${piece('M19 8H31L32 24 43 29C46 31 45 37 42 37H18C15 37 15 33 17 30Z', `url(#${g}m)`)}
    ${piece('M17 37H43L41 42H19Z', `url(#${g}c)`)}
    ${piece('M22 16C16 9 9 9 5 7C7 14 11 16 14 17C10 17 9 18 8 19C12 23 18 23 22 23Z', `url(#${g}c)`, 1.3)}
    ${emblem(h, 26, 27, 0.72, c)}${shine('M22 11H28M35 29 41 32')}`,
  // PODER: estallido dentado con el emblema en el centro
  poder: (h, c, g) => `${piece('M24 2 29 13 41 7 36 19 46 24 35 29 41 42 29 35 24 46 19 35 7 42 13 29 2 24 12 19 7 7 19 13Z', `url(#${g}c)`)}
    <circle cx="24" cy="24" r="11" fill="url(#${g}r)" stroke="${INK}" stroke-width="1.4"/>${emblem(h, 24, 24, 1.05, `url(#${g}m)`)}
    ${shine('M24 7 27 13M11 12 15 17M7 24H11', 0.85)}`,
  // ESCUDO: blasón con marco metálico y gema elemental
  escudo: (h, c, g) => `${piece('M24 3 42 9V23C42 34 34 42 24 46C14 42 6 34 6 23V9Z', `url(#${g}m)`)}
    <path d="M24 8 37 12.5V23C37 31 31.5 37.5 24 41C16.5 37.5 11 31 11 23V12.5Z" fill="url(#${g}c)" stroke="${INK}" stroke-width="1.4"/>
    ${emblem(h, 24, 23, 1.15, '#fff')}<circle cx="24" cy="7" r="2" fill="url(#${g}o)" stroke="${INK}"/>${shine('M13 14 23 10.5M9 12V22', 0.8)}`,
  // ESPECIAL: corona definitiva sobre orbe con halo de rayos
  especial: (h, c, g) => `<circle cx="24" cy="27" r="19" fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="2.5 5" opacity=".9"/>
    <circle cx="24" cy="29" r="14" fill="url(#${g}r)" stroke="${INK}" stroke-width="1.6"/>${emblem(h, 24, 30, 1.15, '#fff')}
    ${piece('M11 17 9 4 17 10 24 2 31 10 39 4 37 17Z', `url(#${g}o)`)}<circle cx="24" cy="11" r="2.4" fill="${c}" stroke="${INK}"/>${shine('M14 24C16 20 19 18 22 17M13 13 12 8', 0.8)}`,
};

// ARMA: el arma característica de cada héroe
const WEAPON = {
  jago: (c, g) => `${piece('M40 3 45 8 21 33 15 27Z', `url(#${g}m)`)}<path d="M39 8 20 29" stroke="${c}" stroke-width="2.4"/>${piece('M11 24 24 37 20 40 8 28Z', `url(#${g}o)`)}${piece('M12 32 16 36 8 45 3 40Z', `url(#${g}c)`)}`,
  kairo: (c, g) => `${piece('M26 18 30 22 12 44 6 38Z', `url(#${g}o)`)}${piece('M24 4 33 3 45 15 44 24 37 27 21 11Z', `url(#${g}m)`)}<path d="M28 9 39 20" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>`,
  kyra: (c, g) => `${piece('M32 7 37 12 12 45 6 40Z', `url(#${g}o)`)}${piece('M26 5C34 1 44 8 46 19C40 17 36 19 34 24L22 13C24 12 26 9 26 5Z', `url(#${g}m)`)}${shine('M30 6C37 6 41 11 43 15')}<circle cx="30" cy="16" r="2.6" fill="${c}" stroke="${INK}"/>`,
  halley: (c, g) => `${piece('M7 30 30 11 39 21 17 39Z', `url(#${g}c)`)}${piece('M30 8 36 3 47 16 41 22Z', `url(#${g}o)`)}${piece('M11 36 18 44 10 46 5 40Z', `url(#${g}m)`)}<circle cx="22" cy="26" r="4.5" fill="url(#${g}o)" stroke="${INK}"/>${shine('M13 28 27 16')}`,
  lira: (c, g) => `${piece('M31 6 35 9 13 46 8 43Z', `url(#${g}o)`)}${piece('M35 4C24 0 10 6 3 19C13 13 23 12 31 14Z', `url(#${g}m)`)}<circle cx="33" cy="9" r="3.6" fill="${c}" stroke="${INK}"/>${shine('M9 13C15 8 22 6 29 6')}`,
  ambar: (c, g) => [[17, 18], [31, 31]].map(([x, y]) => `<circle cx="${x}" cy="${y + 2}" r="13" fill="${INK}" opacity=".4"/><circle cx="${x}" cy="${y}" r="13" fill="url(#${g}m)" stroke="${INK}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="7.5" fill="url(#${g}c)" stroke="${INK}"/>${emblem('ambar', x, y, 0.62, '#fff')}`).join(''),
  nilo: (c, g) => `${piece('M5 10C8 5 14 5 18 9L43 33C46 37 43 43 37 42L23 29 17 41C15 45 8 44 8 39Z', `url(#${g}o)`)}<path d="M11 11 16 16M13 34 15 29M35 36 31 32" stroke="${c}" stroke-width="3.5" stroke-linecap="round"/>${shine('M15 10 39 33')}`,
  voya: (c, g) => `${piece('M22 25 26 28 12 46 7 43Z', `url(#${g}m)`)}<circle cx="29" cy="18" r="10" fill="url(#${g}r)" stroke="${INK}" stroke-width="1.5"/><ellipse cx="29" cy="18" rx="18" ry="5.5" transform="rotate(-25 29 18)" fill="none" stroke="url(#${g}o)" stroke-width="3.2"/>${shine('M24 13C26 11 28 10 31 10')}`,
};

export function abilityIcon(hero, role, color = '#7ad0ff') {
  const g = `ai${++uid}`;
  const c = /^#[0-9a-f]{6}$/i.test(color) ? color : '#7ad0ff';
  const defs = grad(`${g}c`, shade(c, 0.55), c, shade(c, -0.5)) + METAL(`${g}m`) + GOLD(`${g}o`)
    + `<radialGradient id="${g}r" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${shade(c, 0.6)}"/><stop offset=".55" stop-color="${shade(c, -0.15)}"/><stop offset="1" stop-color="${shade(c, -0.7)}"/></radialGradient>`;
  const draw = role === 'arma' ? () => (WEAPON[hero] || WEAPON.jago)(c, g) : () => (CATEGORY[role] || CATEGORY.poder)(hero, c, g);
  return svg(draw(), defs);
}

// distintivo de la SEGUNDA habilidad de un botón (la del doble clic)
const MINI = {
  atrapacola: '<path d="M6 40q18 4 22-10t-8-16q-9 0-8 8t12 8q14 0 18-18" fill="none" stroke="#8fc46a" stroke-width="6" stroke-linecap="round"/>',
  vueloarena: '<path d="M4 38q20-12 40 0" fill="none" stroke="#ffd890" stroke-width="5" stroke-linecap="round"/><path d="M10 44q14-7 28 0" fill="none" stroke="#d8a050" stroke-width="4" stroke-linecap="round"/><path d="M24 4v22m-9-8 9 10 9-10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/>',
  solstice: '<circle cx="24" cy="24" r="9" fill="#ffd040"/><path d="M24 3v8M24 37v8M3 24h8M37 24h8M9 9l6 6M33 33l6 6M39 9l-6 6M15 33l-6 6" stroke="#ff8a1a" stroke-width="5" stroke-linecap="round"/>',
  fusion: '<path d="M24 24 12 6q14-2 12 18z" fill="#ff8ad0"/><path d="M24 24 42 12q2 14-18 12z" fill="#ff5a2a"/><path d="M24 24 36 42q-14 2-12-18z" fill="#ffa030"/><path d="M24 24 6 36q-2-14 18-12z" fill="#6ad0ff"/><circle cx="24" cy="24" r="5" fill="#fff"/>',
  blinkonda: '<circle cx="24" cy="24" r="17" fill="#8ad8ff" fill-opacity=".35" stroke="#e8fbff" stroke-width="4"/><circle cx="17" cy="17" r="4" fill="#fff"/>',
  penumbra: '<path d="M31 8A18 18 0 1 0 40 36A14 14 0 0 1 31 8Z" fill="#cfd8ff"/>',
  skill: '<g fill="#ff8ac8"><circle cx="24" cy="11" r="8"/><circle cx="37" cy="21" r="8"/><circle cx="32" cy="36" r="8"/><circle cx="16" cy="36" r="8"/><circle cx="11" cy="21" r="8"/></g><circle cx="24" cy="25" r="7" fill="#ffe27a"/>',
  slide: '<g fill="none" stroke-width="6"><path d="M4 38A20 20 0 0 1 44 38" stroke="#ff5a6a"/><path d="M10 38A14 14 0 0 1 38 38" stroke="#ffd24a"/><path d="M16 38A8 8 0 0 1 32 38" stroke="#4ac8ff"/></g>',
  pillar: '<path d="M16 6 28 3 35 14 33 42H15L13 18Z" fill="#d8ab72"/><path d="M8 44H42" stroke="#d8ab72" stroke-width="5"/>',
  spring: '<path d="M12 42H36M12 42 34 33 14 25 34 17 18 9" fill="none" stroke="#7ee08a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>',
  fists: '<path d="M9 17C9 12 17 12 17 17C17 10 26 10 26 17C26 11 35 12 35 18C39 15 43 18 42 24L38 40H16L9 29Z" fill="#b6c8ff"/>',
};
export const miniIcon = (key) => svg(MINI[key] || MINI.fists, '');

/* ---------- INVENTARIO: botiquines (maletín con volumen) y pociones (un frasco distinto para cada una) ---------- */
const KIT = { kit25: ['#2ee06a', 1], kit50: ['#3a8cff', 2], kit75: ['#ffc21a', 3], kit100: ['#ff3a3a', 4] };
function kit(c, tier, g) {
  const trim = tier >= 3 ? `url(#${g}o)` : `url(#${g}m)`;
  let body = `<path d="M17 13V8C17 6 18 5 20 5H28C30 5 31 6 31 8V13" fill="none" stroke="${INK}" stroke-width="6"/><path d="M17 13V8C17 6 18 5 20 5H28C30 5 31 6 31 8V13" fill="none" stroke="${trim}" stroke-width="3"/>
    ${piece('M8 13H40C43 13 45 15 45 18V39C45 42 43 44 40 44H8C5 44 3 42 3 39V18C3 15 5 13 8 13Z', `url(#${g}c)`)}
    <path d="M3 22H45" stroke="${INK}" stroke-width="1.2" opacity=".6"/>
    <circle cx="24" cy="29" r="11" fill="url(#${g}m)" stroke="${INK}" stroke-width="1.4"/>
    <path d="M21 22H27V26H31V32H27V36H21V32H17V26H21Z" fill="${tier === 4 ? '#e01c2a' : shade(c, -0.25)}" stroke="${INK}" stroke-width=".8"/>
    ${shine('M7 18C8 16 9 16 12 16H22', 0.85)}`;
  if (tier >= 2) body += `<rect x="7" y="19" width="6" height="7" rx="1.5" fill="${trim}" stroke="${INK}"/><rect x="35" y="19" width="6" height="7" rx="1.5" fill="${trim}" stroke="${INK}"/>`; // cierres
  if (tier >= 3) body += [[7, 40], [41, 40]].map(([x, y]) => `<path d="M${x} ${y - 4}L${x + 3} ${y} ${x} ${y + 3} ${x - 3} ${y}Z" fill="#fff6c2" stroke="${INK}"/>`).join(''); // gemas
  if (tier >= 4) body += `<path d="M24 1 26 5 31 6 27 9 28 13 24 11 20 13 21 9 17 6 22 5Z" fill="url(#${g}o)" stroke="${INK}"/>`; // sello de máxima cura
  return body;
}
const POTION = {
  // fuego: matraz redondo con llama
  pot_fire: ['#ff6a1f', (g) => `${piece('M19 7H29V17C37 19 41 26 41 31C41 40 33 45 24 45C15 45 7 40 7 31C7 26 11 19 19 17Z', `url(#${g}v)`)}<path d="M10 30C16 27 20 34 27 30C32 27 36 29 38 30C38 39 32 42 24 42C16 42 10 39 10 30Z" fill="url(#${g}c)"/>${emblem('kairo', 24, 34, 0.9, '#ffe27a')}`, 'M19 3H29V8H19Z'],
  // huracán: frasco alto en espiral
  pot_hurricane: ['#3fbdf5', (g) => `${piece('M20 9H28V14C36 18 34 23 30 26C38 30 36 40 30 45H18C12 40 10 30 18 26C14 23 12 18 20 14Z', `url(#${g}v)`)}<path d="M15 33C20 39 28 39 33 33C34 38 31 42 29 43H19C17 42 14 38 15 33Z" fill="url(#${g}c)"/><path d="M16 20C22 24 27 23 31 19M15 34C21 39 29 37 33 31M20 29C23 31 26 30 28 28" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".85"/>`, 'M19 4H29V10H19Z'],
  // naturaleza: frasco en forma de gema con enredadera y hoja
  pot_plant: ['#5fd43a', (g) => `${piece('M19 9H29V16L40 28 33 45H15L8 28 19 16Z', `url(#${g}v)`)}<path d="M11 29H37L32 42H16Z" fill="url(#${g}c)"/><path d="M14 22C22 27 26 20 34 24" fill="none" stroke="#2f8a2a" stroke-width="2.4" stroke-linecap="round"/><path d="M30 9C35 1 42 3 44 3C43 10 38 13 30 11Z" fill="url(#${g}c)" stroke="${INK}" stroke-width="1.3"/>${emblem('lira', 24, 35, 0.8, '#eaffd8')}`, 'M19 4H29V10H19Z'],
};
export function itemIcon(type) {
  const g = `it${++uid}`;
  const common = METAL(`${g}m`) + GOLD(`${g}o`);
  if (KIT[type]) {
    const [c, tier] = KIT[type];
    return svg(kit(c, tier, g), common + grad(`${g}c`, shade(c, 0.5), c, shade(c, -0.5)));
  }
  const [c, glass, cork] = POTION[type] || POTION.pot_fire;
  const defs = common + grad(`${g}c`, shade(c, 0.45), c, shade(c, -0.45)) + grad(`${g}v`, '#eaf6ff', shade(c, 0.65), shade(c, 0.1));
  return svg(`<circle cx="24" cy="30" r="17" fill="${c}" opacity=".22"/>${glass(g)}${piece(cork, `url(#${g}o)`, 1.3)}${shine('M14 30C14 26 16 23 19 21', 0.9)}<circle cx="29" cy="33" r="1.6" fill="#fff" opacity=".85"/>`, defs);
}
