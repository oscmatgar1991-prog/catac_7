/* EJÉRCITO DE CADA MUNDO: soldado y jefe de soldados. Lo usan los campamentos (orcs.js), la guardia del huevo
   (guardia.js) y los soldados que acompañan al jefe de zona (combat.js). Los JEFES DE ZONA no se definen aquí.
   Cada entrada: [modelo, altura en metros, opciones]. El jefe usa la misma altura que el soldado y su categoría lo
   escala ×1,25, así que siempre es un 25 % más alto. opts.down: cuánto bajan los brazos (0 = ya vienen caídos). */
const ORCO = { soldier: ['soldado', 1.4, { down: 0, arma: 'L' }], boss: ['jefe_orco', 1.4, {}], names: ['Orco', 'Orco jefe'] };
const CANGREJO = ['cangrejo', 1.2, {}];
// el pulpo de cristal (SOLDADOS/JEFE_AGUA.glb) es el soldado del huracán; el jefe de las aguas es el modelo de SOLDADOS/JEFE_AGUA.zip
const PULPO = ['pulpo', 1.2, {}];
export const EJERCITO = {
  campfire: { soldier: ['soldado_camp', 1.4, { down: 0 }], boss: ['jefe_lava', 1.4, {}], names: ['Guerrero de fuego', 'Jefe de lava'] },
  quake: ORCO,
  flood: { soldier: CANGREJO, boss: ['jefe_agua', 1.45, { down: 0 }], names: ['Cangrejo del Kraken', 'Jefe de las aguas'] },
  hurricane: { soldier: PULPO, boss: ['jefe_hurricane', 1.2, { down: 0 }], names: ['Pulpo de la tormenta', 'Jefe del huracán'] },
  fire: { soldier: ['jefe_lava', 1.4, {}], boss: ['jefe_fuego', 1.4, { down: 0 }], names: ['Guerrero de lava', 'Jefe de fuego'] },
  rockslide: { soldier: ['soldado_roca', 1.4, {}], boss: ['jefe_roca', 1.4, { down: 0 }], names: ['Soldado de roca', 'Jefe de roca'] },
  sandstorm: { soldier: ['escorpion', 1.0, {}], boss: ['tortuga_arena', 1.0, { down: 0 }], names: ['Escorpión', 'Tortuga de arena'] },
  ice: { soldier: ['jeti', 1.4, {}], boss: ['jefe_jeti', 1.4, {}], names: ['Jeti', 'Jefe jeti'] },
  // Apocalia conserva su selección: alienígenas y monstruos con el jefe de Apocalia
  extreme: { soldier: [['alien', 1.8, { down: 0.9 }], ['monstruo', 1.2, { down: 0 }]], boss: ['jefe_apocalia', 1.25, {}], guard: ['monstruo', 1.2, { down: 0 }], names: ['Orco', 'Orco jefe'] },
};
let n = 0;
export function modeloEnemigo(mundo, jefe) {
  const e = EJERCITO[mundo];
  if (!e) return null;
  if (jefe) return e.boss;
  return Array.isArray(e.soldier[0]) ? e.soldier[n++ % e.soldier.length] : e.soldier;
}
