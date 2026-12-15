import * as THREE from 'three';
import { ui } from './ui.js';

/* ======================================================================
   CENTINELA DE XOCHI · el guía que acompaña toda la partida
   Solo OBSERVA el juego (no cambia ninguna mecánica, control ni habilidad) y le pasa a la guía frases cortas:
   · PELIGROS Y EVENTOS: escucha los avisos que el propio juego ya muestra (ui.banner / ui.alert) —rayos, cometas, troncos,
     carámbanos, terremoto, desprendimientos, crecida, lava, setas, jefes…— y los dice con voz de Xochi y con la tecla real del escudo.
   · COMBATE: avisa de soldados y de jefes de soldados cercanos y recomienda qué usar (arma, poder o especial); avisa si te atacan.
   · HUEVOS Y OBJETOS: «¡TE REPITO, HAY UN HUEVO CERCA! ¡BÚSCALO!» con la dirección si no se ve; avisa de bebidas y botiquines.
   · PISTAS: si no se avanza en un buen rato, orienta hacia lo siguiente (rescatables, refugio, huevo).
   · RECORDATORIOS: si hace falta una habilidad y no se usa (escudo, arma), la recuerda.
   Cada mensaje tiene su propio «enfriamiento», así que no se repite sin parar; los urgentes pasan por delante de los consejos.
   Los textos llevan marcas {slot:escudo}… que guia_controles.js convierte en las teclas/botones REALES (si el héroe no tiene esa
   habilidad, se usa la segunda versión del texto, sin la marca).
   ====================================================================== */
const PREFIJO_EMOJI = /^[^\p{L}¡¿0-9]+/u;
const limpia = (t) => String(t || '').replace(/<[^>]*>/g, ' ').replace(PREFIJO_EMOJI, '').replace(/\s+/g, ' ').trim();

// avisos del propio juego → frase de Xochi. [expresión, id, textos (con y sin control), gesto, prioridad, enfriamiento (s)]
const REGLAS = [
  [/rayo perseguidor/i, 'rayo', ['¡Rayo! Caerá sobre ti. ¡Muévete rápido o usa el escudo {slot:escudo}!', '¡Rayo! Caerá sobre ti. ¡Muévete rápido o salta!'], 'sorpresa', 3, 14],
  [/llamas volc/i, 'llamas', ['¡Brillan las grietas: saldrá fuego! Aléjate o protégete con {slot:escudo}.', '¡Brillan las grietas: saldrá fuego! Aléjate de ellas.'], 'sorpresa', 3, 20],
  [/r[ií]o de lava/i, 'lava', ['¡Lava! No la pises: sáltala o rodéala.'], 'sorpresa', 3, 25],
  [/peque[nñ]a ola/i, 'ola', ['¡Viene una ola! Salta o apártate.'], 'sorpresa', 2, 25],
  [/emerge del mar|tent[aá]culo/i, 'tentaculo', ['¡Un tentáculo! Aléjate de la marca del suelo.'], 'sorpresa', 3, 25],
  [/caen troncos/i, 'troncos', ['¡Caen troncos! Mira las sombras del suelo y apártate.'], 'sorpresa', 3, 20],
  [/enorme se acerca por detr/i, 'bola', ['¡Una bola de nieve gigante! ¡Corre hacia delante!'], 'temblor', 3, 25],
  [/se abre una grieta/i, 'grieta', ['¡Se abre una grieta a tu espalda! No pares de correr.'], 'temblor', 3, 25],
  [/c?aen carámbanos|carámbanos/i, 'carambanos', ['¡Caen carámbanos! Sal de los círculos azules del suelo.'], 'sorpresa', 3, 20],
  [/flor depredadora/i, 'flor', ['¡Una flor te persigue! Aléjate y salta cuando embista.'], 'sorpresa', 3, 30],
  [/cometa de fuego/i, 'cometa', ['¡Cae un cometa! Sal del círculo rojo del suelo.'], 'sorpresa', 3, 20],
  [/ciudad arde/i, 'ciudad', ['¡Hay llamas en el suelo! No las pises: rodéalas o sáltalas.'], 'sorpresa', 2, 30],
  [/setas explosivas/i, 'setas', ['¡Setas explosivas! Si se hinchan y brillan, aléjate.'], 'sorpresa', 2, 40],
  [/devorador/i, 'devorador', ['¡El Devorador va a escupir fuego! Sal de la franja marcada.'], 'temblor', 3, 25],
  [/g[oó]lem de tierra/i, 'golem', ['¡Un gólem! Salta la onda cuando golpee el suelo.'], 'temblor', 3, 30],
  [/terremoto|r[eé]plica/i, 'terremoto', ['¡Terremoto! Aléjate de edificios y paredes. ¡Protégete!'], 'temblor', 3, 25],
  [/desprendimiento/i, 'rocas', ['¡Caen rocas de las laderas! Sal de los canales y aléjate de las paredes.'], 'sorpresa', 3, 25],
  [/crecida/i, 'crecida', ['¡Sube el agua! Corre a un lugar alto, ¡ya!'], 'temblor', 3, 60],
  [/objeto volando/i, 'volando', ['¡Cuidado, vuela un objeto! Escóndete detrás de un edificio.'], 'sorpresa', 3, 20],
  [/cae una palmera/i, 'palmera', ['¡Cae una palmera! Aléjate; con el hacha {tool:axe} se despeja.', '¡Cae una palmera! Aléjate de ella.'], 'sorpresa', 2, 30],
  [/viento arrecia/i, 'viento', ['El viento aviva el fuego: ¡aléjate de las llamas!'], 'duda', 2, 60],
  [/ojo del hurac/i, 'ojo', ['Estamos en el ojo del huracán: calma engañosa. ¡El viento volverá!'], 'duda', 2, 90],
  [/demasiado calor/i, 'calor', ['¡Demasiado calor! Rodea las llamas, no las cruces.'], 'sorpresa', 2, 40],
  [/tienes fr[ií]o/i, 'frio', ['¡Tienes frío! Acércate a una hoguera o al refugio.'], 'duda', 2, 50],
  [/duna tapa/i, 'duna', ['¡Una duna tapa el camino! El poder de viento {tool:wind} la despeja.', '¡Una duna tapa el camino! Necesitas poder de viento para despejarla.'], 'duda', 1, 60],
  [/remolino/i, 'remolino', ['¡Un remolino! Aléjate del centro.'], 'sorpresa', 3, 20],
  [/queda 1 minuto/i, 'minuto', ['¡Queda un minuto! Lleva a los rescatados al refugio.'], 'sorpresa', 2, 120],
  [/20 segundos/i, 'veinte', ['¡Solo 20 segundos! ¡Corre al refugio!'], 'temblor', 3, 120],
];
// ataques especiales de jefes (ui.alert durante un combate de jefe): se repite el propio aviso del juego, que ya dice cómo esquivar
const JEFE_ALERTA = /(¡.*!|va a|aléjate|ponte|esquiva|cuidado)/i;

export class Centinela {
  constructor(guia) {
    this.G = guia; this.g = guia.g;
    this.t = 0; this.poll = 0; this.vistos = new Set(); this.golpes = []; this.ultEscudo = -99; this.ultArma = -99;
    this.huevoN = 0; this.progT = 0; this.progD = 0; this.pistaT = 0; this.cercaT = 0; this.ultMov = { x: 0, z: 0, d: 0 };
    this.enganchar();
  }

  // ---------- engancha los avisos del propio juego (solo los escucha; los muestra igual que siempre) ----------
  enganchar() {
    if (ui.__centinela) { ui.__centinela.destino = this; return; }
    const orig = { banner: ui.banner.bind(ui), alert: ui.alert.bind(ui) };
    const ref = { destino: this };
    ui.banner = (cls, title, sub = '') => { orig.banner(cls, title, sub); try { ref.destino.oye('banner', cls, title, sub); } catch (e) { /* nunca rompe el juego */ } };
    ui.alert = (text, ms) => { orig.alert(text, ms); try { ref.destino.oye('alert', '', text, ''); } catch (e) { /* idem */ } };
    ui.__centinela = ref;
  }
  dispose() { if (ui.__centinela && ui.__centinela.destino === this) ui.__centinela.destino = null; }

  oye(tipo, cls, title, sub) {
    const G = this.G, g = this.g;
    if (!g || g.state !== 'playing') return;
    const txt = `${title} ${sub}`;
    // golpe recibido (daño de un enemigo o de un peligro)
    if (/golpe recibido/i.test(txt)) { this.golpe(); return; }
    if (tipo === 'alert' && g.boss && JEFE_ALERTA.test(title)) { G.alerta('jefe:' + limpia(title).slice(0, 24), [`¡Ojo! ${limpia(title)}`], { gesto: 'sorpresa', voz: 'sorpresa', prio: 3, cd: 10 }); return; }
    for (const [re, id, textos, gesto, prio, cd] of REGLAS) {
      if (!re.test(txt)) continue;
      G.alerta(id, textos, { gesto, voz: prio >= 3 ? 'sorpresa' : 'duda', prio, cd, donde: this.donde(id) });
      return;
    }
  }

  // ---------- dónde: dirección respecto a la cámara ----------
  rumbo(x, z) {
    const g = this.g, p = g.player.pos, cam = g.camera;
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
    const f = new THREE.Vector3(); cam.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
    const fw = (dx * f.x + dz * f.z) / d, rt = (dx * -f.z + dz * f.x) / d;
    const a = Math.atan2(rt, fw) * 180 / Math.PI; // 0 = delante, +90 = derecha
    const txt = Math.abs(a) < 30 ? 'delante de ti' : Math.abs(a) > 150 ? 'detrás de ti' : a > 0 ? (a < 70 ? 'delante, a tu derecha' : a < 115 ? 'a tu derecha' : 'detrás, a tu derecha') : (a > -70 ? 'delante, a tu izquierda' : a > -115 ? 'a tu izquierda' : 'detrás, a tu izquierda');
    return { txt, d, visible: this.enPantalla(x, p.y + 1, z) };
  }
  enPantalla(x, y, z) { const v = new THREE.Vector3(x, y, z).project(this.g.camera); return v.z < 1 && Math.abs(v.x) < 0.95 && v.y > -0.9 && v.y < 0.9; }
  // si el evento tiene un punto de impacto conocido (x, z) cerca del héroe, dice por dónde; si no, devuelve null
  donde() {
    const ev = this.g.hazards && this.g.hazards.evento; if (!ev) return null;
    const lista = ev.list || [ev], p = this.g.player.pos; let mejor = null, md = 45;
    const mira = (o) => { if (o && Number.isFinite(o.x) && Number.isFinite(o.z)) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < md && d > 2) { md = d; mejor = o; } } };
    for (const e of lista) for (const s of e.evs || []) { mira(s); for (const q of s.S || []) mira(q); for (const q of s.items || []) mira(q); }
    return mejor ? this.rumbo(mejor.x, mejor.z) : null;
  }

  golpe() {
    const G = this.G; this.golpes.push(this.t); this.golpes = this.golpes.filter((t) => this.t - t < 25);
    const tieneEscudo = this.g.abilities.some((a) => a.role === 'escudo');
    if (this.golpes.length >= 3 && tieneEscudo && this.t - this.ultEscudo > 20) {
      G.alerta('recuerda_escudo', ['¡Te están dando! Activa tu escudo con {slot:escudo}: bloquea el daño.'], { gesto: 'sorpresa', voz: 'sorpresa', prio: 4, cd: 60 });
    } else {
      G.alerta('te_atacan', ['¡Te atacan! Defiéndete con {slot:escudo} o contraataca con {slot:arma}.', '¡Te atacan! Contraataca con {slot:arma} o aléjate.', '¡Te atacan! Aléjate o contraataca.'], { gesto: 'sorpresa', voz: 'sorpresa', prio: 4, cd: 18 });
    }
  }
  notaHabilidad(ab) { if (!ab) return; if (ab.role === 'escudo') this.ultEscudo = this.t; if (ab.role === 'arma') this.ultArma = this.t; }

  // ---------- observación periódica ----------
  update(dt) {
    const g = this.g, G = this.G, p = g.player; this.t += dt;
    if (!p || g.state !== 'playing' || g.ended) return;
    this.poll -= dt; if (this.poll > 0) return; this.poll = 0.4;
    // progreso (para las pistas): distancia, rescates, entregas
    const n = G.n, prog = n.rescates + n.entregas * 3 + n.escombros + (this.huevoN ? 1 : 0) + (g.combat ? 0 : 0);
    if (prog !== this.progD || n.dist - this.ultMov.d > 14) { this.progD = prog; this.ultMov.d = n.dist; this.progT = this.t; }
    this.enemigos(p); this.huevos(p); this.objetos(p); this.jefe(); this.pista(p);
  }

  enemigos(p) {
    const g = this.g, G = this.G, c = g.combat; if (!c) return;
    const lista = [...(c.orcs || []), ...(c.minions || [])].filter((o) => o && !o.dead && o.pos);
    const cerca = lista.filter((o) => Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 26);
    if (!cerca.length) { this.enemigoT = this.t; return; }
    const o = cerca.reduce((a, b) => (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) ? a : b));
    const dist = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z), jefe = o.kind === 'bruto' || /jefe/i.test((o.cat && o.cat.name) || '');
    const r = this.rumbo(o.pos.x, o.pos.z), nombre = (o.cat && o.cat.name) || 'enemigo';
    const muchos = cerca.length >= 3, tieneEsp = g.abilities.some((a) => a.role === 'especial'), tienePod = g.abilities.some((a) => a.role === 'poder');
    const armaFuera = !!(g.weapons && g.weapons.out);
    if (jefe) {
      G.alerta('jefe_soldados', [`¡${nombre}! Es el jefe de los soldados: ¡derrótalo! Está ${r.txt}. Usa {slot:arma}${tieneEsp ? ' y tu especial {slot:especial}' : ''}.`, `¡${nombre}! Es el jefe de los soldados: ¡derrótalo! Está ${r.txt}.`], { gesto: 'temblor', voz: 'sorpresa', prio: 4, cd: 45 });
    } else if (!this.vistos.has('sold') || this.t - (this.ultSold || -99) > 70) {
      this.vistos.add('sold'); this.ultSold = this.t;
      const uso = muchos && tieneEsp ? 'Son varios: usa tu especial {slot:especial}.' : dist > 9 && tienePod ? 'Atácalo desde lejos con tu poder {slot:poder}.' : 'Atácalo con tu arma {slot:arma}.';
      G.alerta('soldado', [`¡Soldado enemigo ${r.visible ? 'ahí delante' : r.txt}! ${uso}`, `¡Soldado enemigo ${r.txt}! ¡Atácalo!`], { gesto: 'senalar', voz: 'sorpresa', prio: 3, cd: 70 });
    }
    // lleva un rato cerca de enemigos sin el arma fuera: recordatorio
    if (this.t - (this.enemigoT || this.t) > 6 && dist < 12 && !armaFuera && this.t - this.ultArma > 30 && g.abilities.some((a) => a.role === 'arma')) {
      G.alerta('recuerda_arma', ['Tienes enemigos cerca: saca tu arma con {slot:arma} y ataca.'], { gesto: 'senalar', voz: 'animo', prio: 2, cd: 45, senala: 'slot:arma' });
    }
    if (this.enemigoT === undefined) this.enemigoT = this.t;
  }

  huevos(p) {
    const g = this.g, G = this.G, rt = g.levelRt; if (!rt) return;
    // ¡huevo recogido! celebración (solo cuando de verdad se acaba de coger)
    this.huevosTom = this.huevosTom || new Map();
    for (const it of rt.items || []) {
      if (it.kind !== 'medal' || it.decor) continue;
      const antes = this.huevosTom.get(it); this.huevosTom.set(it, !!it.taken);
      if (antes === false && it.taken) { G.alerta('huevo_ok', ['¡Lo lograste, tienes el huevo! ¡Qué alegría!'], { gesto: 'alegria', voz: 'alegria', prio: 4, cd: 5, alegre: true }); return; }
    }
    for (const it of rt.items || []) {
      if (it.kind !== 'medal' || it.taken || it.decor) continue;
      const d = Math.hypot(it.x - p.pos.x, it.z - p.pos.z); if (d > 42) continue;
      const r = this.rumbo(it.x, it.z), oculto = !r.visible;
      const guardado = g.guard && !g.guard.cleared;
      const donde = oculto ? ` Está ${r.txt}, a unos ${Math.round(d)} metros.` : '';
      const guardia = guardado ? ' Eso sí, tiene guardia: derrota primero a los soldados.' : '';
      G.alerta('huevo', [`¡TE REPITO, HAY UN HUEVO CERCA! ¡BÚSCALO!${donde}${guardia}`], { gesto: 'alegria', voz: 'sorpresa', prio: 3, cd: oculto ? 40 : 75, max: 6 });
      return;
    }
  }

  objetos(p) {
    const g = this.g, G = this.G;
    for (const it of (g.pickups && g.pickups.items) || []) {
      if (!it.alive) continue;
      if (Math.hypot(it.x - p.pos.x, it.z - p.pos.z) > 13) continue;
      const r = this.rumbo(it.x, it.z);
      G.alerta('objeto', [`¡Hay un objeto útil ${r.visible ? 'cerca' : r.txt}! Pasa por encima para recogerlo.`], { gesto: 'senalar', voz: 'animo', prio: 1, cd: 90, max: 5 });
      return;
    }
  }

  jefe() {
    const g = this.g, G = this.G, hp = g.hpRef; if (!g.boss || !hp || !hp.max) return;
    if (hp.hp / hp.max < 0.3 && g.bag && Object.values(g.bag.n).reduce((a, b) => a + b, 0) > 0) G.alerta('poca_vida', ['¡Te queda poca vida! Abre la mochila con {mochila} y bebe una poción.'], { gesto: 'sorpresa', voz: 'sorpresa', prio: 3, cd: 60 });
  }

  // si no hay avance en un buen rato: una pista hacia lo siguiente
  pista(p) {
    const g = this.g, G = this.G;
    if (g.boss || this.t - this.progT < 100 || this.t - this.pistaT < 150) return;
    this.pistaT = this.t;
    let txt = null;
    if (p.carrying && p.carrying.length) txt = 'Llevas gente contigo: ¡al refugio! Sigue la flecha del borde de la pantalla.';
    else {
      let mejor = null, md = 1e9;
      for (const v of g.victims || []) { if (v.state !== 'waiting' || v.hidden || !v.wpos) continue; const d = Math.hypot(v.wpos.x - p.pos.x, v.wpos.z - p.pos.z); if (d < md) { md = d; mejor = v; } }
      if (mejor) { const r = this.rumbo(mejor.wpos.x, mejor.wpos.z); txt = `Pista: alguien necesita ayuda ${r.txt}, a unos ${Math.round(md)} metros. Las flechas del borde te guían.`; }
      else txt = 'Pista: explora el mapa, siguiendo las flechas del borde. ¡Quizá haya un huevo escondido!';
    }
    G.alerta('pista', [txt], { gesto: 'duda', voz: 'duda', prio: 1, cd: 60 });
  }
}
