// ENERGÍA DEL JUGADOR (sistema único y compartido por todos los héroes y mundos; independiente de la vida).
// Empieza cada misión a 100, NO se regenera sola: se gasta al activar de verdad una habilidad y se recupera recogiendo Blobs.
export const ENERGY = {
  max: 100,
  blob: 10,
  // coste según el papel de la habilidad. Las armas (ataques básicos) y las herramientas del inventario no gastan.
  cost: { velocidad: 20, poder: 20, escudo: 30, especial: 50, arma: 0 },
  // habilidades cuya naturaleza no coincide con su botón
  role: { 'kyra:skill': 'escudo' }, // Primavera es el Escudo de Primavera aunque esté en un botón de poder
};

export class Energy {
  constructor(ui, audio) { this.ui = ui; this.audio = audio; this.v = ENERGY.max; }
  reset() { this.v = ENERGY.max; this.ui.setEnergy(this.v, ENERGY.max); }
  cost(hero, key, role) { return ENERGY.cost[ENERGY.role[`${hero}:${key}`] || role] ?? 0; }
  // ¿alcanza? Si no, avisa (visual y sonoro) y devuelve false
  require(cost) {
    if (cost <= this.v) return true;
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
