/* ======================================================================
   EL CURSO DE EMRA (tutorial progresivo)
   Seis etapas, en orden. Cada paso enseña UNA cosa y, si es una mecánica,
   NO avanza hasta que el jugador la hace de verdad en el juego.
     · practica: `hecho(n, b)` compara los contadores reales (guia.js)
     · explicación: `info: true` → el jugador confirma (Enter / «Entendido»)
     · `cond(c)`: si ahora no se puede practicar, el paso ESPERA y se
       adelanta otro que sí (nunca se enseña lo que no está disponible)
     · `ayuda`: explicación extra si no le sale
   Los textos usan las marcas {…} de guia_controles.js (teclas o botones
   reales de cada plataforma).
   ====================================================================== */
import { IS_TOUCH } from './platform.js';
import { Save } from './save.js';
import { ENERGY } from './energy.js';
import { CLONE_COST } from './energy.js';
import { PRIZE_OF_WORLD, PRIZE_LABEL } from './premios_data.js';
import { need85 } from './mission_rules.js';

export const ETAPAS = ['Bienvenida', 'Movimiento', 'Combate', 'Energía y vida', 'Rescates', 'Objetivos'];

// lecciones antiguas que ahora enseña el curso (no se repiten por separado)
export const BASICAS = new Set(['mover', 'camara', 'saltar', 'correr', 'rescate', 'refugio', 'poder', 'escudo', 'especial', 'arma']);

const rol = (c, r) => c.g.abilities.find((a) => a.role === r && !a.tool);
const hay = (r) => (c) => !!rol(c, r);
const coste = (c, r) => { const a = rol(c, r); if (!a) return 0; if (a.key === 'mirage') return CLONE_COST.power; return c.g.energy.cost(c.g.hero.id, a.key || 'power', a.role); };
// frase sobre la 2.ª habilidad del mismo botón (dos pulsaciones seguidas)
const dos = (c, r) => { const a = rol(c, r), n = a && (a.alt ? a.alt.name : a.dbl && a.dbl.name); return n ? ` Dos pulsaciones seguidas: «${n}».` : ''; };
const conEnergia = (r) => (c) => !!rol(c, r) && c.g.energy.v >= coste(c, r);

export const PASOS = [
  { id: 'bienvenida', etapa: 0, info: true, bienvenida: true, gesto: 'saludo', voz: 'hola', perch: 'mano',
    texto: () => '¡Hola! Soy {nombre}. En CATAC 7 tus héroes sobreviven a los desastres y rescatan personas y animales. ¿Te enseño a jugar?' },

  /* ---------- MOVIMIENTO ---------- */
  { id: 'mover', etapa: 1, titulo: 'Caminar', gesto: 'senalar',
    texto: () => 'Para caminar usa {mover}. Da unos pasos.',
    ayuda: () => IS_TOUCH ? 'Pon el dedo en la parte izquierda de la pantalla y empújalo hacia donde quieras ir.' : 'Mantén pulsada la W para avanzar; A y D te llevan a los lados y S hacia atrás.',
    hecho: (n, b) => n.dist - b.dist >= 6 },
  { id: 'camara', etapa: 1, titulo: 'Mirar', gesto: 'senalar',
    texto: () => IS_TOUCH ? 'Para mirar alrededor arrastra el dedo por la derecha {camara}.' : 'Mira alrededor con el {camara} (o las flechas del teclado).',
    ayuda: () => IS_TOUCH ? 'Arrastra de lado a lado por la mitad derecha, lejos de los botones.' : 'Haz un clic en el juego para capturar el ratón y muévelo de lado a lado.',
    hecho: (n, b) => n.yaw - b.yaw >= 1.2 },
  { id: 'correr', etapa: 1, titulo: 'Correr', gesto: 'senalar',
    texto: () => IS_TOUCH ? 'Para correr toca {correr} o empuja el stick hasta el fondo.' : 'Para correr mantén {correr} mientras caminas.',
    ayuda: () => IS_TOUCH ? 'Toca el botón » una vez y luego mueve el stick.' : 'Las dos a la vez: Shift pulsado y W para avanzar.',
    hecho: (n, b) => n.corre - b.corre >= 6 },
  { id: 'saltar', etapa: 1, titulo: 'Saltar', gesto: 'salto', senala: 'saltar',
    texto: () => '¡Vamos a practicar! Pulsa {saltar} para saltar.',
    ayuda: () => 'Salta desde el suelo, sin nada encima de la cabeza.',
    hecho: (n, b) => n.saltos > b.saltos },
  { id: 'velocidad', etapa: 1, titulo: 'Poder de velocidad', gesto: 'senalar', senala: 'slot:velocidad', cond: conEnergia('velocidad'),
    texto: (c) => `Cada héroe tiene un impulso de velocidad. El tuyo es «${rol(c, 'velocidad').name}»: {slot:velocidad}.${dos(c, 'velocidad')}`,
    ayuda: () => IS_TOUCH ? 'Toca ese botón en la barra de arriba.' : 'Pulsa el número del hueco señalado (arriba del teclado o en el teclado numérico, con Bloq Num).',
    hecho: (n, b) => n.velocidad > b.velocidad },
  { id: 'bucear', etapa: 1, titulo: 'Bucear', gesto: 'salto', opcional: true, cond: (c) => !!c.g.player.swimming,
    texto: () => IS_TOUCH ? 'Estás en el agua. El botón 🤿 te sumerge y te saca.' : 'Estás en el agua. Pulsa {bucear} para sumergirte.',
    hecho: (n, b) => n.buceos > b.buceos },

  /* ---------- COMBATE ---------- */
  { id: 'arma', etapa: 2, titulo: 'Ataque básico', gesto: 'senalar', senala: 'slot:arma', cond: conEnergia('arma'),
    texto: () => 'Tu ataque básico es el arma: {slot:arma}. La primera pulsación la saca; la segunda ataca.',
    ayuda: () => IS_TOUCH ? 'Toca ARMA una vez, espera a que aparezca en la mano y tócalo otra vez.' : 'Pulsa el número, espera a ver el arma y vuelve a pulsarlo. Después también atacas con clic izquierdo o Q. G la guarda.',
    hecho: (n, b) => n.ataques > b.ataques },
  { id: 'combo', etapa: 2, titulo: 'Combo de tres golpes', gesto: 'alegria', senala: 'slot:arma', cond: conEnergia('arma'),
    texto: () => 'Ahora encadena TRES golpes seguidos con {slot:arma}: el tercero es el remate.',
    ayuda: () => 'Pulsa otra vez justo cuando termina cada golpe. Si esperas demasiado, el combo vuelve a empezar.',
    hecho: (n, b) => n.remates > b.remates },
  { id: 'poder', etapa: 2, titulo: 'Poder', gesto: 'senalar', senala: 'slot:poder', cond: conEnergia('poder'),
    texto: (c) => `Tu poder «${rol(c, 'poder').name}» ataca a distancia o en grupo: {slot:poder}. Cuesta ${coste(c, 'poder')} de energía.${dos(c, 'poder')}`,
    ayuda: () => 'Si el botón está recargando, espera a que termine el círculo y vuelve a pulsar.',
    hecho: (n, b) => n.poderes > b.poderes },
  { id: 'escudo', etapa: 2, titulo: 'Escudo', gesto: 'senalar', senala: 'slot:escudo', cond: conEnergia('escudo'),
    texto: (c) => `El botón de escudo es tu defensa. El tuyo es «${rol(c, 'escudo').name}»: {slot:escudo}. Cuesta ${coste(c, 'escudo')}.${dos(c, 'escudo')}`,
    ayuda: () => 'Actívalo cuando veas venir el golpe.',
    hecho: (n, b) => n.escudos > b.escudos },
  { id: 'especial', etapa: 2, titulo: 'Habilidad especial', gesto: 'senalar', senala: 'slot:especial', cond: conEnergia('especial'),
    texto: (c) => `La especial «${rol(c, 'especial').name}» es la más fuerte y la más cara: {slot:especial}. Cuesta ${coste(c, 'especial')}.${dos(c, 'especial')}`,
    ayuda: () => 'Si no sale, mira tu energía: recoge Blobs y vuelve a intentarlo.',
    hecho: (n, b) => n.especiales > b.especiales },

  /* ---------- ENERGÍA Y VIDA ---------- */
  { id: 'vida', etapa: 3, titulo: 'Barra de vida', info: true, senala: 'css:#hp',
    texto: () => 'Esta barra es tu vida ❤. Baja cuando te golpean. Las pociones de la mochila {mochila} la recuperan.' },
  { id: 'energia', etapa: 3, titulo: 'Energía', info: true, senala: 'css:#power-btn',
    texto: () => `El círculo de tu héroe es la energía (máximo ${ENERGY.max}). No se recarga sola: cada habilidad gasta una parte y el arma ${ENERGY.armaCombo.join(', ')} por golpe.` },
  { id: 'blob', etapa: 3, titulo: 'Blobs de energía', gesto: 'salto', opcional: true, cond: (c) => c.blobs > 0,
    texto: () => `Hay un Blob cerca. Pasa por encima para recogerlo: te da ${ENERGY.blob} de energía.`,
    ayuda: () => 'Son las criaturitas brillantes. Camina justo por encima.',
    hecho: (n, b) => n.blobs > b.blobs },

  /* ---------- RESCATES ---------- */
  { id: 'rescate', etapa: 4, titulo: 'Rescatar', gesto: 'senalar', voz: 'sorpresa', cond: (c) => !!c.cerca.rescatable && c.llevo < c.g.player.capacity, apunta: (c) => c.cerca.rescatable,
    texto: () => '¡Mira! Alguien necesita ayuda. Acércate y pulsa {rescatar}.',
    ayuda: () => 'Ponte muy cerca, casi tocando, y pulsa entonces.',
    hecho: (n, b) => n.rescates > b.rescates },
  { id: 'refugio', etapa: 4, titulo: 'Llevar al refugio', gesto: 'alegria', cond: (c) => c.llevo > 0,
    texto: () => 'Ahora llévalo al refugio: sigue la flecha del borde de la pantalla. Se entrega solo al llegar.',
    ayuda: () => 'El refugio también aparece en el minimapa.',
    hecho: (n, b) => n.entregas > b.entregas },
  { id: 'huevo', etapa: 4, titulo: 'El huevo', info: true, senala: 'css:#obj-egg',
    texto: () => 'Cada mundo esconde un huevo. Cógelo al pasar por encima: hace falta para las 3 estrellas. A veces lo vigilan soldados.' },
  { id: 'progreso', etapa: 4, titulo: 'Tu progreso', info: true, senala: 'css:#obj-people',
    texto: (c) => `Arriba ves cuántas personas, animales y huevos llevas, y el tiempo. Aquí hay ${c.g.total} personas.` },

  /* ---------- OBJETIVOS ---------- */
  { id: 'objetivo', etapa: 5, titulo: 'Objetivo del mundo', info: true,
    texto: (c) => `En ${c.g.mission.name || 'este mundo'} rescata personas antes de que se acabe el tiempo. Los animales suman, pero las estrellas cuentan personas.` },
  { id: 'estrellas', etapa: 5, titulo: 'Estrellas', info: true, senala: 'css:#obj-people',
    texto: (c) => `⭐⭐⭐ todas las personas y el huevo. ⭐⭐ todas, o al menos ${need85(c.g.total)} y el huevo. Con menos, 1 estrella y el mundo no se supera.` },
  { id: 'premios', etapa: 5, titulo: 'Premios y mundos', info: true,
    texto: (c) => {
      const p = PRIZE_LABEL[PRIZE_OF_WORLD[c.g.mission.id]];
      return `Con 2 estrellas superas el mundo y se abre el siguiente.${p ? ` Aquí ganas: ${p.icon} ${p.name}.` : ''}`;
    } },
  { id: 'fin', etapa: 5, titulo: '¡Listo!', info: true, gesto: 'alegria', voz: 'alegria',
    texto: () => IS_TOUCH ? '¡Ya sabes jugar! En pausa tienes mi Manual para repasar lo que quieras.' : '¡Ya sabes jugar! En pausa (Esc) tienes mi Manual para repasar lo que quieras.' },
];

export class Curso {
  constructor() { this.base = {}; this.cola = null; this.espera = 0; }
  get datos() { const g = Save.guide; return (g.curso ||= { hecho: {}, saltado: false, pausado: false, heroes: {} }); }
  // partidas anteriores a este curso: quien ya dominaba lo básico no tiene que hacerlo (puede activarlo en el Manual)
  migrar() {
    const g = Save.guide;
    if (g.curso) return;
    this.datos.saltado = g.plays >= 3 && Object.keys(g.taught).length >= 5;
    Save.saveGuide();
  }
  nuevaMision() { this.base = {}; this.cola = null; this.espera = 0; }
  get terminado() { return PASOS.every((p) => p.opcional || this.datos.hecho[p.id]); }
  get activo() { const d = this.datos; return !d.saltado && !d.pausado && !this.terminado; }
  hecho(id) { this.datos.hecho[id] = 1; delete this.base[id]; Save.saveGuide(); }
  saltar() { this.datos.saltado = true; this.cola = null; Save.saveGuide(); }
  pausar(v) { this.datos.pausado = v; if (!v) this.datos.saltado = false; Save.saveGuide(); }
  reiniciar() { Object.assign(this.datos, { hecho: {}, saltado: false, pausado: false, heroes: {} }); this.base = {}; Save.saveGuide(); }
  repetir(id) { this.cola = id; }
  // progreso dentro de la etapa: "Movimiento 2/4"
  progreso(p) {
    const et = PASOS.filter((q) => q.etapa === p.etapa && !q.opcional);
    const i = et.indexOf(p);
    return { etapa: ETAPAS[p.etapa], n: i < 0 ? et.length : i + 1, total: et.length };
  }
  // el paso que toca ahora (o null)
  siguiente(c) {
    const vale = (p) => { try { return !p.cond || p.cond(c); } catch (e) { return false; } };
    if (this.cola) { const p = PASOS.find((q) => q.id === this.cola); if (p && vale(p)) return p; this.cola = null; }
    if (!this.activo) return null;
    const d = this.datos.hecho;
    if (!d.bienvenida) return PASOS[0];
    const fin = PASOS[PASOS.length - 1];
    for (const p of PASOS) if (!d[p.id] && p !== fin && vale(p)) return p;
    return PASOS.every((p) => p === fin || p.opcional || d[p.id]) ? fin : null;
  }
}
