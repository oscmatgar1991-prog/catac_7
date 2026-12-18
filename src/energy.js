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

export class Energy {
  constructor(ui, audio) { this.ui = ui; this.audio = audio; this.v = ENERGY.max; }
  
  reset() { this.v = ENERGY.max; this.ui.setEnergy(this.v, ENERGY.max); }
  cost(hero, key, role, doble = false) { return doble && role === 'especial' ? ENERGY.especialDoble : ENERGY.cost[role] ?? 0; }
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
