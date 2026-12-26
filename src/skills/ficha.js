/* ======================================================================
   FICHA DE HABILIDADES del menú de selección
   La lista (qué habilidades hay, su nombre, icono, categoría y activación) sale de la MISMA configuración que usa la
   partida (HERO_BUTTONS, HERO_SKILLS, SPEED_DOUBLE, heroes.js) y las agrupa igual que game.buildAbilities.
   Aquí solo está el texto breve de cada efecto. Al añadir una habilidad, añadir su texto en INFO.
   ====================================================================== */
import { HERO_SKILLS, HERO_BUTTONS, SPEED_DOUBLE } from './config.js';

// nombres cortos e icono SOLO para la ficha (en la partida cada poder conserva el suyo)
const NOMBRE = { obsidian: 'Obsidiana', haboob: 'Haboob', leafward: 'Vórtice de Otoño', fusion: 'Las 4 Estaciones' };
const ICONO = { vueloarena: '🏜️', fusion: '🎡', flight: '🕊️' }; // compartían icono con otra habilidad del mismo héroe

const INFO = {
  jago: {
    rock: 'Se convierte en una geoda que rueda y arrolla. Vuelve a pulsar para recuperar su forma.',
    skill: 'La cola se engancha para balancearse o impulsarse; atrae enemigos ligeros y golpea a los pesados.',
    pillar: 'Una roca lo eleva, salta sobre el enemigo y descarga un latigazo que aturde.',
    obsidian: 'Levanta la obsidiana con la mente y lanza una avalancha de fragmentos.',
    giant: 'Crece en piedra, con protección y golpe al suelo. Transformado, el botón de Arma da puñetazos de roca.',
    katana: 'Tajo rápido en arco delante de él.',
  },
  kairo: {
    power: 'Carrera supersónica: dos cometas de fuego en los pies.',
    lava: 'Un río de lava oscura que quema, frena y deja una zona ardiente.',
    geyser: 'Grietas de magma y columnas volcánicas alrededor.',
    skill: 'Atrae enemigos ligeros, se impulsa hacia los pesados o se balancea desde un punto alto.',
    atrapacola: 'Cometa de Fuego: un géiser lo lanza, atrapa con la cola, arrastra y estrella al enemigo.',
    hammer: 'Salto corto y martillazo que hace temblar el suelo.',
  },
  ambar: {
    power: 'Levanta un ciclón eléctrico con las patas y recorre el escenario.',
    flight: 'Despliega las alas y vuela en tres alturas.',
    storm: 'Nube de tormenta con lluvia y rayos; la lluvia apaga el fuego.',
    overload: 'Arco eléctrico frontal que bloquea proyectiles y devuelve descargas.',
    disc: 'Lanza un disco de fuego que rebota entre enemigos y vuelve.',
    fusion: 'Asciende, apunta con las teclas y pulsa otra vez: picado y zarpazos electrificados.',
  },
  halley: {
    power: 'Se vuelve arena en parte y corre sin hundirse en agua ni dunas.',
    skill: 'Tormenta de arena que empuja, ciega y desvía proyectiles.',
    mirage: 'Tres clones: azul (Haboob doble), amarillo (arenas movedizas) o rojo (rescata).',
    spear: 'Estocada de cerca y cristal que atraviesa a distancia.',
    ears: 'Vuela durante un tiempo usando sus orejas.',
    vueloarena: 'Sube con las orejas, invoca un sello de arena y lo hace estallar.',
  },
  kyra: {
    power: 'Corriente de nieve que la lanza a toda velocidad y congela el agua.',
    slide: 'Crea una pista arcoíris y se desliza sobre ella.',
    fusion: 'Las cuatro colas se unen: la aurora congela y las estaciones estallan.',
    solstice: 'Carga un sol; apunta y pulsa otra vez para lanzarlo. Protege y quema.',
    leafward: 'Remolino de hojas otoñales que la protege.',
    skill: 'Protección de primavera con flores.',
    axe: 'Hachazo de hielo que ralentiza.',
    aurora: 'Zona polar que daña, ralentiza y congela; los jefes solo se frenan.',
  },
  lira: {
    power: 'Se zambulle bajo tierra y emerge más adelante con una explosión de rocas.',
    umbra: 'Cacería y eclipse solar: escudo, pulsos de oscuridad que ciegan y marcan.',
    penumbra: 'Cúpula lunar que la protege, la acelera y frena a los enemigos.',
    scythe: 'Barrido amplio y onda de rayo en media luna.',
    vision: 'Ve enemigos y secretos a través de paredes y detiene el entorno 5 segundos.',
    blood: 'Carga la luna roja y vuelve a pulsar para soltar la onda carmesí.',
  },
  nilo: {
    power: 'Chorros de agua en las botas: corre y salta sobre el agua.',
    tsunami: 'Una ola enorme que arrasa y arrastra hacia delante.',
    maelstrom: 'Flota protegido sobre un remolino que absorbe enemigos.',
    boomerang: 'Sale en arco, golpea a la ida y a la vuelta.',
    skill: 'Desaparece en el agua y reaparece más adelante.',
    blinkonda: 'Onda hidráulica que encierra a los enemigos en burbujas.',
  },
  voya: {
    power: 'Teletransporte corto; vuelve a pulsar para encadenar hasta tres saltos.',
    fists: 'Brazos que se estiran: se cuelga, atrae enemigos o da un puñetazo.',
    rift: 'Eleva enemigos y rocas, los comprime y libera una onda.',
    saturn: 'Levita y expande siete anillos que estallan en Éter.',
    regen: 'Campo protector que recupera su vida.',
    staff: 'Barrido, giro completo y golpe al suelo.',
    trenzas: 'Sus trenzas atrapan, levantan, azotan y lanzan.',
  },
};

/* botones del héroe en el orden de la partida: [{ rol, acciones: [{ key, name, icon, info, como }] }] */
export function fichaHabilidades(hero) {
  const set = HERO_SKILLS[hero.id] || {}, btns = (HERO_BUTTONS[hero.id] || []).filter(([k]) => set[k]);
  const info = INFO[hero.id] || {};
  const accion = (key, como) => ({ key, name: NOMBRE[set[key].id] || set[key].name, icon: ICONO[key] || set[key].icon || '✦', info: info[key] || '', como });
  const base = () => ({ key: 'power', name: hero.power.name, icon: hero.power.icon, info: info.power || '', como: '1 clic' });
  const botones = [];
  const vel = btns.find(([, r]) => r === 'velocidad');
  botones.push({ rol: 'velocidad', acciones: [vel ? accion(vel[0], '1 clic') : base()] });
  for (const [k, rol] of btns) {
    if (vel && k === vel[0]) continue;
    const prev = rol !== 'arma' && botones.find((b) => b.rol === rol && b.acciones.length === 1);
    if (prev) prev.acciones.push(accion(k, '2 clics'));
    else botones.push({ rol, acciones: [accion(k, '1 clic')] });
  }
  for (const b of botones) { // segunda habilidad por doble clic: la del botón VELOCIDAD o la que declara la propia habilidad
    if (b.acciones.length > 1) continue;
    const k1 = b.acciones[0].key, k2 = k1 === 'power' ? (SPEED_DOUBLE[hero.id] || {}).double : ((set[k1] || {}).doubleTap || {}).double;
    if (k2 && set[k2]) b.acciones.push(accion(k2, '2 clics'));
  }
  // ÁMBAR: Vuelo Libre no tiene botón (se activa saltando dos veces; game.js «airJump»)
  if (set.flight) botones[0].acciones.push(accion('flight', 'doble salto'));
  return botones;
}
