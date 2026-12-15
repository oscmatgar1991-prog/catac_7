import { IS_TOUCH } from './platform.js';

/* ======================================================================
   LECCIONES DE XOCHI
   Cada lección enseña UNA mecánica real del juego. Los textos llevan marcas {…} que guia_controles.js convierte en las
   teclas (ordenador) o los botones táctiles (móvil) que de verdad existen; si falta alguna (p. ej. el jugador no tiene esa
   herramienta), la lección simplemente no se ofrece.
     orden   · prioridad (menor = antes)
     cuando  · (c) ¿hace falta enseñarlo ahora?  c = contexto del juego (ver Guia.sentir)
     texto   · (c) frase de Xochi
     hecho   · (n, b, c) ¿ya lo ha hecho? n = contadores actuales, b = contadores al empezar la lección. Sin `hecho` es informativa.
     espera  · segundos que aguarda a que lo haga antes de retirarse
     gesto/voz · cómo lo dice
   ====================================================================== */
const sec = (c) => c.t;

export const LECCIONES = [
  { id: 'mover', orden: 10, gesto: 'saludo', voz: 'hola', espera: 30, perch: 'mano',
    cuando: (c) => sec(c) > 3,
    texto: () => '¡Hola! Soy {nombre}, tu guía. Para moverte usa {mover}.',
    hecho: (n, b) => n.dist - b.dist >= 6 },
  { id: 'camara', orden: 20, gesto: 'senalar', voz: 'animo', espera: 30,
    cuando: (c) => c.ya('mover'),
    texto: () => IS_TOUCH ? '¡Muy bien! Para mirar alrededor arrastra el dedo por la parte derecha de la pantalla {camara}.' : '¡Muy bien! Mira alrededor moviendo {camara}. Si no gira, haz clic en la pantalla.',
    hecho: (n, b) => n.yaw - b.yaw >= 1.2 },
  { id: 'saltar', orden: 30, gesto: 'salto', voz: 'animo', espera: 30,
    cuando: (c) => c.ya('camara') && c.hueco(8),
    texto: () => '¡Ahora, a saltar! Pulsa {saltar} para brincar obstáculos y subir a sitios altos.',
    hecho: (n, b) => n.saltos > b.saltos, senala: 'saltar' },
  { id: 'correr', orden: 40, gesto: 'senalar', voz: 'animo', espera: 30,
    cuando: (c) => c.ya('saltar') && c.hueco(8) && c.g.abilities.some((a) => a.role === 'velocidad'),
    texto: () => 'Para ir más rápido usa tu poder de velocidad: {slot:velocidad}.',
    hecho: (n, b) => n.velocidad > b.velocidad, senala: 'slot:velocidad' },

  { id: 'rescate', orden: 50, gesto: 'senalar', voz: 'sorpresa', espera: 35,
    cuando: (c) => !!c.cerca.rescatable && c.llevo < c.g.player.capacity,
    texto: () => '¡Mira! Alguien necesita ayuda. Acércate y pulsa {rescatar} para protegerlo en una cápsula.',
    hecho: (n, b) => n.rescates > b.rescates,
    apunta: (c) => c.cerca.rescatable },
  { id: 'bloqueado', urgente: true, orden: 52, gesto: 'sorpresa', voz: 'sorpresa', espera: 40,
    cuando: (c) => !!c.cerca.bloqueado,
    texto: (c) => {
      const b = c.cerca.bloqueado.blockers && c.cerca.bloqueado.blockers.find((o) => o.alive);
      if (b && b.breakBy === 'wind') return c.tiene('wind') ? '¡Está atrapado! Usa el poder de viento {tool:wind} cerca de él para despejar el camino.' : '¡Está atrapado! Necesitas el poder de viento 🌀: se consigue más adelante, vuelve a por él.';
      return c.tiene('axe')
        ? '¡Atrapado entre escombros! Acércate y golpea con tu arma {slot:arma} o corta con el hacha {tool:axe}.'
        : '¡Atrapado entre escombros! Acércate y golpéalos con tu arma {slot:arma}.';
    },
    hecho: (n, b) => n.escombros > b.escombros || n.rescates > b.rescates,
    apunta: (c) => c.cerca.bloqueado },
  { id: 'sed', urgente: true, orden: 54, gesto: 'duda', voz: 'duda', espera: 35,
    cuando: (c) => !!c.cerca.sed && c.tiene('canteen'),
    texto: () => 'Esa persona tiene mucha sed. Usa la Cantimplora {tool:canteen} cerca de ella.',
    hecho: (n, b, c) => !c.cerca.sed || n.rescates > b.rescates,
    apunta: (c) => c.cerca.sed },
  { id: 'refugio', urgente: true, orden: 56, gesto: 'alegria', voz: 'alegria', espera: 45,
    cuando: (c) => c.llevo > 0 && c.ya('rescate'),
    texto: () => '¡Bien! Ahora llévalos al refugio: sigue la flecha del borde de la pantalla. Se entregan solos al llegar.',
    hecho: (n, b) => n.entregas > b.entregas },

  { id: 'poder', orden: 60, gesto: 'senalar', voz: 'animo', espera: 35,
    cuando: (c) => c.t > 25 && c.ya('rescate') && c.g.abilities.length > 1,
    texto: () => 'Tu héroe tiene poderes. Prueba con {slotpoder}: cada uno tiene su propia recarga.',
    hecho: (n, b) => n.poderes > b.poderes, senala: 'slotpoder' },
  { id: 'escudo', orden: 61, gesto: 'senalar', voz: 'animo', espera: 35,
    cuando: (c) => c.ya('poder') && c.t > 35 && c.g.abilities.some((a) => a.role === 'escudo'),
    texto: (c) => `Tu escudo «${c.g.abilities.find((a) => a.role === 'escudo').name}» te protege del daño un momento. Actívalo con {slot:escudo}.`,
    hecho: (n, b) => n.escudos > b.escudos, senala: 'slot:escudo' },
  { id: 'especial', orden: 63, gesto: 'senalar', voz: 'animo', espera: 35,
    cuando: (c) => c.ya('poder') && c.t > 50 && c.g.abilities.some((a) => a.role === 'especial'),
    texto: (c) => `Esta es tu habilidad especial «${c.g.abilities.find((a) => a.role === 'especial').name}», la más potente de ${c.g.hero.name || 'tu héroe'}. Úsala con {slot:especial}.`,
    hecho: (n, b) => n.especiales > b.especiales, senala: 'slot:especial' },
  { id: 'arma', orden: 62, gesto: 'senalar', voz: 'animo', espera: 35,
    cuando: (c) => c.ya('poder') && c.t > 40 && c.g.abilities.some((a) => a.role === 'arma'),
    texto: () => 'Tu arma sirve contra escombros y enemigos. Sácala con {slot:arma}. Para guardarla: {guardarArma}.',
    hecho: (n, b, c) => !!(c.g.weapons && c.g.weapons.out), senala: 'slot:arma' },
  { id: 'mochila', orden: 64, gesto: 'sorpresa', voz: 'sorpresa', espera: 30,
    cuando: (c) => c.vida < 0.7 && c.bolsa > 0,
    texto: () => '¡Cuidado, vas herido! Tienes pociones guardadas: abre la mochila con {mochila} y toca una.',
    hecho: (n, b, c) => !!c.bolsaAbierta || c.vida > 0.95 },

  { id: 'vehiculo', urgente: true, orden: 70, gesto: 'salto', voz: 'sorpresa', espera: 40,
    cuando: (c) => !!c.cerca.vehiculo && !c.conduce,
    texto: (c) => `¡Un vehículo! ${c.cerca.vehiculo.T.icon} Acércate y pulsa {interactuar} para subir y conducir.`,
    hecho: (n, b, c) => !!c.conduce,
    apunta: (c) => c.cerca.vehiculo.group ? c.cerca.vehiculo.group.position : null },
  { id: 'conducir', urgente: true, orden: 71, gesto: 'senalar', voz: 'animo', espera: 20,
    cuando: (c) => !!c.conduce,
    texto: (c) => {
      const k = c.conduce.T.kind;
      if (IS_TOUCH) {
        if (k === 'car') return '¡A conducir! Mueve el stick para acelerar y girar. Para parar usa FRENO. Para bajar, el botón BAJAR.';
        if (k === 'plane') return '¡A volar! Mueve el stick para acelerar y girar. Sube con {subir} y baja con {bajar}.';
        return '¡A navegar! Mueve el stick para avanzar y girar. Sube con {subir} y baja con {bajar}.';
      }
      if (k === 'car') return '¡A conducir! W y S aceleran y frenan, A y D giran. {subir} es el freno de mano. {interactuar} para bajar.';
      if (k === 'plane') return '¡A volar! W y S aceleran y frenan, A y D giran. {subir} sube y {bajar} baja y aterriza. {interactuar} para bajar.';
      return '¡A navegar! W y S avanzan y frenan, A y D giran, Q y F van de lado. {subir} sube y {bajar} baja. {interactuar} para bajar.';
    },
    hecho: (n, b) => n.conduce - b.conduce >= 8 },
  { id: 'aterrizar', urgente: true, orden: 72, gesto: 'duda', voz: 'duda', espera: 25,
    cuando: (c) => !!c.conduce && ['plane', 'ship'].includes(c.conduce.T.kind) && c.alto > 7,
    texto: () => 'Para aterrizar con calma, mantén {bajar} hasta tocar el suelo. Con {interactuar} bajas del vehículo.',
    hecho: (n, b, c) => !c.conduce || c.alto < 2.5 },

  { id: 'jefe', urgente: true, orden: 80, gesto: 'temblor', voz: 'sorpresa', espera: 30,
    cuando: (c) => c.jefe,
    texto: () => '¡Cuidado, es el jefe de la zona! Esquiva saltando con {saltar} y ataca con tus poderes: {slots}.',
    hecho: (n, b) => n.habilidades > b.habilidades },
];

// recordatorio cuando el jugador se atasca repetidamente: lección → fallo que lo provoca
export const ATASCOS = { rescate: 'rescate', bloqueado: 'bloqueado', sed: 'sed' };

// frases de celebración (aleatorias, para que no suenen siempre igual)
export const CELEBRA = [
  '¡Bien hecho! ✨', '¡Eso es! Lo sabía.', '¡Genial! Eres rapidísimo.', '¡Sí, sí, sí! ¡Qué bien!', '¡Perfecto! Me encanta ver cómo juegas.',
  '¡Lo has pillado a la primera!', '¡Así se hace, héroe!',
];
export const ENTREGA = [
  '¡Uno más a salvo! 💖', '¡Misión cumplida en el refugio!', '¡Gracias, héroe! ¡Qué buen trabajo!', '¡A salvo! Me dan ganas de dar volteretas.',
  '¡Eso es un rescate de campeones!',
];
export const HERIDO = ['¡Ay! Eso ha dolido hasta a mí. ¡Ten cuidado!', '¡Uy! Aléjate del peligro un momento.'];
export const ANIMO = ['¡Tú puedes! Yo te animo desde aquí.', '¡Un poquito más! Ya casi.', '¡Qué valiente eres!'];
// bromas para los ratos tranquilos (poco frecuentes)
export const CHISTES = [
  { t: '¿Sabías que los ajolotes regeneran sus patas? Yo regenero el buen humor.', g: 'giro', v: 'risa' },
  { t: 'No es que flote… ¡es que nado en el aire! Hay una diferencia.', g: 'salto', v: 'risa' },
  { t: 'Mis branquias son preciosas, ¿verdad? No, no, no me las toques.', g: 'giro', v: 'alegria' },
  { t: 'Si ves una burbuja brillante, tranquilo: ¡soy yo, practicando!', g: 'salto', v: 'risa' },
  { t: 'Tengo hambre de gusanitos… pero primero, ¡a salvar gente!', g: 'bostezo', v: 'zzz' },
  { t: 'Shhh… ¿oyes eso? Es el sonido de un héroe concentrado.', g: 'asentir', v: 'duda' },
  { t: 'Me llamo Emra, ¡un guardián mágico que aparece justo cuando hace falta ayuda!', g: 'alegria', v: 'alegria' },
];
