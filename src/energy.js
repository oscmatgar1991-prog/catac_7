// ENERGÍA DEL JUGADOR (sistema único y compartido por todos los héroes y mundos; independiente de la vida).
// Empieza cada misión a 100, NO se regenera sola: se gasta al activar de verdad una habilidad y se recupera recogiendo Blobs.
export const ENERGY = {
  max: 100,
  blob: 20,
  // coste según el papel de la habilidad. El arma gasta en cada ataque (no al sacarla). Las herramientas del inventario no gastan.
  cost: { velocidad: 10, poder: 20, escudo: 20, especial: 40, arma: 3 },
  // ARMA: una ejecución completa son tres golpes y gasta 10 en total, golpe a golpe (1.º 3 · 2.º 3 · 3.º 4)
  armaCombo: [3, 3, 4],
  especialDoble: 50,   // habilidad especial de DOS clics: coste total de la activación (no se suma al de un clic)
};

// COSTE POR HABILIDAD de cada héroe (clave = la de skills/config.js; `power` = el poder base de velocidad). Manda sobre el coste
// por papel de arriba. Lo que no esté aquí (arma, vuelo de Ámbar) conserva ese coste por papel.
export const HERO_COST = {
  jago: { rock: 30, obsidian: 30, giant: 30, skill: 10, pillar: 10 },
  kairo: { power: 10, lava: 30, geyser: 30, skill: 10, atrapacola: 10 },
  kyra: { power: 10, fusion: 40, leafward: 20, aurora: 40, slide: 10, solstice: 30, skill: 20 },
  halley: { power: 10, skill: 20, mirage: 0, ears: 10, vueloarena: 30 }, // Fata Morgana: se paga según el clon (CLONE_COST)
  lira: { power: 10, blood: 30, umbra: 20, vision: 20, spring: 10, penumbra: 20 },
  ambar: { power: 20, storm: 40, overload: 20, fusion: 30, flight: 10 }, // flight: despegue (vuelo bajo)
  nilo: { power: 10, tsunami: 30, maelstrom: 30, skill: 10, blinkonda: 40 },
  voya: { power: 5, rift: 30, regen: 30, saturn: 40, fists: 5, trenzas: 30 }, // power: 5 por cada salto de Éter
};

// FATA MORGANA: coste de cada clon (power = azul, haboob combinado · sand = amarillo, arena movediza · rescue = rojo, rastreador)
export const CLONE_COST = { power: 10, sand: 10, rescue: 50 };
export const CLONE_MIN = Math.min(...Object.values(CLONE_COST));
// VUELO DE ÁMBAR: coste total según la altura más alta alcanzada en ese vuelo (bajo · medio · alto)
export const FLIGHT_COST = [10, 20, 30];

export class Energy {
  constructor(ui, audio) { this.ui = ui; this.audio = audio; this.v = ENERGY.max; }
  
  reset() { this.v = ENERGY.max; this.ui.setEnergy(this.v, ENERGY.max); }
  cost(hero, key, role, doble = false) { return HERO_COST[hero]?.[key] ?? (doble && role === 'especial' ? ENERGY.especialDoble : ENERGY.cost[role] ?? 0); }
  // ¿alcanza? Si no, avisa (visual y sonoro) y devuelve false
  require(cost, have = this.v) {
    if (cost <= have) return true;
    this.ui.energyDenied(cost);
    this.audio.tone(170, 0.16, 'sine', 0.09, -60);
    return false;
  }
  spend(cost) {
    if (!cost) return;
    this.v = Math.max(0, this.v - cost);
    this.ui.setEnergy(this.v, ENERGY.max);
  }
  // Devuelve la cantidad realmente recuperada
  gain(n = ENERGY.blob) {
    const was = this.v;
    this.v = Math.min(ENERGY.max, this.v + n);
    this.ui.setEnergy(this.v, ENERGY.max);
    const got = this.v - was;
    if (got > 0) this.ui.energyGain(got, this.v >= ENERGY.max);
    if (got > 0 && this.v >= ENERGY.max) this.audio.tone(660, 0.22, 'triangle', 0.08, 440);
    return got;
  }
}
