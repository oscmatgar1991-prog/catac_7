// Audio sintetizado con WebAudio (sin archivos externos).
let ctx = null;
let master = null;
let muted = false;
let started = false;
let musicGain = null;
let musicBuf = null;
let musicSrc = null;
let musicLoading = false;
// Pistas de música: menú (sounds/music/menu.mp3) y partida (melodía original del juego, /audio/melodia.mp3)
const TRACKS = { menu: { url: '/sounds/music/menu.mp3', vol: 0.5 }, game: { url: '/audio/melodia.mp3', vol: 0.6 } };
let track = 'menu';
const trackBuf = {};
let musicVolScale = 1;
let masterVol = 0.7; // volumen general 0..1 (se guarda en el navegador)
try { const v = parseFloat(localStorage.getItem('catac_vol')); if (v >= 0 && v <= 1) masterVol = v; } catch (e) { /* sin almacenamiento */ }
try { muted = localStorage.getItem('catac_mute') === '1'; } catch (e) { /* sin almacenamiento */ }
let hablando = 0; // frases sonando ahora mismo
const mv = () => TRACKS[track].vol; // volumen de la pista actual

// Crea el contexto y el volumen maestro (idempotente). Se llama desde un gesto del usuario.
function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    return false;
  }
  master = ctx.createGain();
  master.gain.value = muted ? 0 : masterVol;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0;
  musicGain.connect(master);
  return true;
}

/* ---------- SONIDOS DE LOS PODERES ESPECIALES ----------
   El resto del juego sigue sin efectos (solo la melodía). Los poderes especiales tienen su propio canal,
   sintetizado (sin archivos), a volumen moderado para no tapar la música. */
let sfxGain = null;
let noiseBuf = null;
function sfxOut() {
  if (!ensureCtx()) return null;
  if (!sfxGain) { sfxGain = ctx.createGain(); sfxGain.gain.value = 0.5; sfxGain.connect(master); }
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return sfxGain;
}
// ruido filtrado con envolvente (ataque, duración); f1 = frecuencia final del filtro (barrido)
function noise({ dur = 0.5, f0 = 800, f1 = f0, q = 1, type = 'lowpass', vol = 0.4, attack = 0.02, delay = 0 }) {
  const out = sfxOut(); if (!out) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t0, Math.random()); src.stop(t0 + dur + 0.05);
}
function osc({ f0 = 440, f1 = f0, dur = 0.4, type = 'sine', vol = 0.2, attack = 0.01, delay = 0 }) {
  const out = sfxOut(); if (!out) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.05);
}

/* ---------- AMBIENTE DE CUEVA (mina de Rockslide): rumor grave y goteo con eco ---------- */
let cueva = null;
function cuevaSet(on) {
  if (on && !cueva) {
    const out = sfxOut(); if (!out) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(out);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190; src.connect(f); f.connect(g); src.start();
    const o = ctx.createOscillator(); o.frequency.value = 55; const og = ctx.createGain(); og.gain.value = 0.3; o.connect(og); og.connect(g); o.start();
    g.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);
    cueva = { g, src, o };
  } else if (!on && cueva) {
    const c = cueva; cueva = null;
    c.g.gain.setTargetAtTime(0, ctx.currentTime, 0.3); c.src.stop(ctx.currentTime + 1.5); c.o.stop(ctx.currentTime + 1.5);
  }
}

/* ---------- EFECTOS CON ARCHIVOS (carpeta public/sounds, licencia CC0 — ver public/sounds/CREDITOS.txt) ----------
   Se cargan una sola vez (descarga en segundo plano tras el primer gesto), se reproducen con un nodo de ganancia propio y
   tienen: tiempo mínimo entre repeticiones (gap) y máximo de copias a la vez (max), para no saturar ni ralentizar el juego.
   Si un archivo falta, ese sonido simplemente no suena (el juego sigue igual). */
const SAMPLES = {
  click:       { url: 'ui/click.mp3',          vol: 0.7,  max: 3, gap: 0.04 },
  hover:       { url: 'ui/hover.mp3',          vol: 0.35, max: 2, gap: 0.06 },
  land:        { url: 'player/land.mp3',       vol: 0.6,  max: 2, gap: 0.12 },
  step1:       { url: 'player/step1.mp3',      vol: 0.35, max: 2, gap: 0.1 },
  step2:       { url: 'player/step2.mp3',      vol: 0.35, max: 2, gap: 0.1 },
  hit:         { url: 'combat/hit.mp3',        vol: 0.7,  max: 3, gap: 0.08 },
  explosion:   { url: 'combat/explosion.mp3',  vol: 0.7,  max: 2, gap: 0.25 },
  victory:     { url: 'reward/victory.mp3',    vol: 0.8,  max: 1, gap: 1 },
  bossWin:     { url: 'reward/boss_victory.mp3', vol: 0.7, max: 1, gap: 8 },
  defeat:      { url: 'reward/defeat.mp3',     vol: 0.8,  max: 1, gap: 1 },
  coin:        { url: 'reward/coin.mp3',       vol: 0.6,  max: 3, gap: 0.05 },
  reward:      { url: 'reward/reward.mp3',     vol: 0.7,  max: 2, gap: 0.15 },
  achievement: { url: 'reward/achievement.mp3', vol: 0.7, max: 1, gap: 0.6 },
  power:       { url: 'power/power.mp3',       vol: 0.6,  max: 2, gap: 0.15 },
};
const sampleBuf = {};
let sampleGain = null;
let samplesLoading = false;
const live = {}; // copias sonando por sonido
const lastT = {}; // último instante de cada sonido
function loadSamples() {
  if (samplesLoading || !ensureCtx()) return;
  samplesLoading = true;
  const names = Object.keys(SAMPLES);
  let i = 0;
  const next = () => { // de uno en uno: no compite con la carga del juego
    if (i >= names.length) return;
    const n = names[i++];
    fetch('/sounds/' + SAMPLES[n].url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((ab) => ctx.decodeAudioData(ab)).then((b) => { sampleBuf[n] = b; })
      .catch(() => { /* archivo ausente o no descodificable: sin ese sonido */ }).then(next);
  };
  next();
}
function playSample(name, vol = 1, rate = 1) {
  const d = SAMPLES[name], b = sampleBuf[name];
  if (muted || !d || !b || !ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (t - (lastT[name] || -9) < d.gap || (live[name] || 0) >= d.max) return;
  lastT[name] = t; live[name] = (live[name] || 0) + 1;
  if (!sampleGain) { sampleGain = ctx.createGain(); sampleGain.gain.value = 1; sampleGain.connect(master); }
  const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
  const g = ctx.createGain(); g.gain.value = d.vol * vol;
  src.connect(g); g.connect(sampleGain);
  src.onended = () => { live[name]--; g.disconnect(); };
  src.start();
}
let blobN = 0;
const SFX = {
  // DONA · TAPETUM LUCIDUM: carga, apertura de los ojos (grave), eco al revelar, latido y regreso del tiempo
  tapetumCarga: () => { osc({ f0: 220, f1: 660, dur: 0.25, vol: 0.1, type: 'triangle' }); },
  tapetum: () => { osc({ f0: 110, f1: 38, dur: 1.4, vol: 0.34 }); osc({ f0: 880, f1: 1320, dur: 0.35, vol: 0.08, type: 'triangle' }); noise({ dur: 0.6, f0: 300, f1: 2400, type: 'bandpass', vol: 0.1 }); },
  tapetumEco: () => { osc({ f0: 1400, f1: 1050, dur: 0.14, vol: 0.05 }); },
  latido: () => { osc({ f0: 74, f1: 40, dur: 0.16, vol: 0.3 }); osc({ f0: 66, f1: 36, dur: 0.18, vol: 0.2, delay: 0.21 }); },
  tapetumFin: () => { osc({ f0: 420, f1: 990, dur: 0.5, vol: 0.09, type: 'triangle' }); noise({ dur: 0.45, f0: 2600, f1: 500, type: 'bandpass', vol: 0.08 }); },
  // GAME OVER por caída al vacío (una sola vez): tono grave descendente que se hunde, golpe cinematográfico a 1,7 s con su eco,
  // cierre descendente en acorde menor grave y, después, un silencio de casi un segundo antes de «MISIÓN FALLIDA»
  // ZEPPELIN CISTERNA: golpe mecánico de las compuertas (abrir = grave y pesado, cerrar = seco) y chorro de vapor a presión
  zepValve: () => {
    osc({ f0: 120, f1: 55, dur: 0.35, type: 'square', vol: 0.18, attack: 0.005 });
    osc({ f0: 760, f1: 300, dur: 0.12, type: 'sawtooth', vol: 0.07, attack: 0.002, delay: 0.04 });
    noise({ dur: 0.5, f0: 2600, f1: 700, q: 0.8, type: 'bandpass', vol: 0.12, attack: 0.01, delay: 0.06 });
  },
  zepValveClose: () => {
    osc({ f0: 90, f1: 48, dur: 0.28, type: 'square', vol: 0.16, attack: 0.004 });
    noise({ dur: 0.25, f0: 1800, f1: 500, q: 1, type: 'bandpass', vol: 0.08, attack: 0.005 });
  },
  vacio: () => {
    osc({ f0: 330, f1: 46, dur: 1.8, type: 'sine', vol: 0.3, attack: 0.05 });
    osc({ f0: 165, f1: 40, dur: 1.8, type: 'sawtooth', vol: 0.07, attack: 0.1 });
    noise({ dur: 1.7, f0: 3000, f1: 160, type: 'lowpass', vol: 0.14, attack: 0.2 });
    // golpe
    noise({ dur: 1.5, f0: 380, f1: 32, vol: 0.95, attack: 0.003, delay: 1.7 });
    osc({ f0: 88, f1: 24, dur: 1.5, type: 'sine', vol: 0.8, attack: 0.003, delay: 1.7 });
    noise({ dur: 0.35, f0: 5000, f1: 900, type: 'highpass', vol: 0.3, attack: 0.002, delay: 1.7 });
    noise({ dur: 1.2, f0: 220, f1: 36, vol: 0.28, attack: 0.02, delay: 2.4 });
    // cierre: tres notas que descienden y un acorde menor grave sostenido que se apaga
    [[196, 1.95], [175, 2.2], [147, 2.45]].forEach(([f, d]) => osc({ f0: f, f1: f * 0.985, dur: 0.5, type: 'triangle', vol: 0.2, attack: 0.01, delay: d }));
    [73.4, 87.3, 110].forEach((f) => osc({ f0: f, f1: f * 0.97, dur: 1.5, type: 'sawtooth', vol: 0.06, attack: 0.04, delay: 2.7 }));
  },
  rumble: () => { noise({ dur: 1.4, f0: 160, f1: 60, vol: 0.55, attack: 0.25 }); osc({ f0: 55, f1: 38, dur: 1.4, vol: 0.25, attack: 0.3 }); },
  // rugido grave de la bestia de magma (Volcán)
  roar: () => { noise({ dur: 1.1, f0: 420, f1: 110, type: 'bandpass', q: 1.4, vol: 0.6, attack: 0.08 }); osc({ f0: 130, f1: 55, dur: 1.1, type: 'sawtooth', vol: 0.22, attack: 0.1 }); osc({ f0: 97, f1: 44, dur: 1.2, type: 'sawtooth', vol: 0.18, attack: 0.15 }); },
  blob: () => { const f = 880 * [1, 1.122, 1.26, 1.498, 1.682][blobN++ % 5]; osc({ f0: f, dur: 0.16, type: 'triangle', vol: 0.16, attack: 0.004 }); osc({ f0: f * 1.5, f1: f * 2, dur: 0.28, vol: 0.13, attack: 0.004, delay: 0.06 }); noise({ dur: 0.18, f0: 6500, f1: 3500, type: 'highpass', vol: 0.05 }); },
  eruption: () => { noise({ dur: 0.9, f0: 300, f1: 2200, type: 'bandpass', q: 0.7, vol: 0.5, attack: 0.03 }); noise({ dur: 1.2, f0: 120, f1: 50, vol: 0.5 }); },
  hiss: () => noise({ dur: 1.3, f0: 3500, f1: 1200, type: 'highpass', vol: 0.18, attack: 0.08 }),
  lava: () => { noise({ dur: 1.6, f0: 260, f1: 90, q: 3, vol: 0.4, attack: 0.1 }); for (let i = 0; i < 6; i++) noise({ dur: 0.08, f0: 900, f1: 500, type: 'bandpass', q: 4, vol: 0.2, delay: 0.15 + i * 0.2 * Math.random() + i * 0.1 }); },
  slurp: () => { osc({ f0: 300, f1: 1100, dur: 0.18, type: 'triangle', vol: 0.22 }); noise({ dur: 0.2, f0: 1800, f1: 600, type: 'bandpass', q: 2, vol: 0.2 }); },
  snap: () => { osc({ f0: 900, f1: 180, dur: 0.22, type: 'triangle', vol: 0.25 }); noise({ dur: 0.12, f0: 2500, type: 'highpass', vol: 0.2 }); },
  stick: () => { noise({ dur: 0.15, f0: 700, f1: 300, type: 'bandpass', q: 3, vol: 0.3 }); osc({ f0: 160, f1: 90, dur: 0.18, vol: 0.25 }); },
  boom: () => { noise({ dur: 1.0, f0: 200, f1: 40, vol: 0.7, attack: 0.005 }); osc({ f0: 90, f1: 30, dur: 0.9, vol: 0.4, attack: 0.005 }); },
  dark: () => { osc({ f0: 110, f1: 55, dur: 2.2, type: 'sawtooth', vol: 0.08, attack: 0.6 }); osc({ f0: 165, f1: 82, dur: 2.2, vol: 0.12, attack: 0.6 }); noise({ dur: 2, f0: 400, f1: 120, vol: 0.2, attack: 0.8 }); },
  chime: () => { [880, 1175, 1568, 1760].forEach((f, i) => osc({ f0: f, dur: 1.6, vol: 0.09, attack: 0.02, delay: i * 0.09 })); },
  moon: () => { [440, 554, 659].forEach((f, i) => osc({ f0: f, f1: f * 0.98, dur: 2.4, vol: 0.08, attack: 0.4, delay: i * 0.15 })); noise({ dur: 2, f0: 5000, f1: 2500, type: 'highpass', vol: 0.05, attack: 0.6 }); },
  blood: () => { osc({ f0: 70, f1: 45, dur: 3, type: 'sawtooth', vol: 0.12, attack: 1 }); [220, 233, 311].forEach((f, i) => osc({ f0: f, dur: 2.6, type: 'triangle', vol: 0.06, attack: 0.9, delay: i * 0.2 })); },
  blast: () => { noise({ dur: 1.4, f0: 1200, f1: 80, vol: 0.6, attack: 0.01 }); osc({ f0: 140, f1: 40, dur: 1.2, vol: 0.35, attack: 0.01 }); },
  shimmer: () => { for (let i = 0; i < 5; i++) osc({ f0: 1200 + Math.random() * 1400, dur: 0.5, vol: 0.05, delay: i * 0.06 }); noise({ dur: 0.6, f0: 6000, f1: 3000, type: 'highpass', vol: 0.06 }); },
  warp: () => { osc({ f0: 1400, f1: 200, dur: 0.25, type: 'sine', vol: 0.18 }); noise({ dur: 0.3, f0: 3000, f1: 400, type: 'bandpass', q: 2, vol: 0.2 }); },
  flap: () => noise({ dur: 0.14, f0: 700, f1: 250, type: 'bandpass', q: 1.2, vol: 0.28 }),
  wind: () => noise({ dur: 1.5, f0: 500, f1: 1400, type: 'bandpass', q: 0.8, vol: 0.22, attack: 0.3 }),
  land: () => { noise({ dur: 0.35, f0: 400, f1: 90, vol: 0.4 }); },
  crack: () => { for (let i = 0; i < 4; i++) noise({ dur: 0.09, f0: 2400, f1: 900, type: 'bandpass', q: 3, vol: 0.3, delay: i * 0.05 }); osc({ f0: 120, f1: 60, dur: 0.3, vol: 0.3 }); },
  roll: () => noise({ dur: 0.5, f0: 140, f1: 110, q: 2, vol: 0.25, attack: 0.05 }),
  avalanche: () => { noise({ dur: 2.4, f0: 250, f1: 70, vol: 0.6, attack: 0.2 }); for (let i = 0; i < 10; i++) noise({ dur: 0.1, f0: 1800, f1: 700, type: 'bandpass', q: 3, vol: 0.18, delay: 0.2 + i * 0.18 }); },
  wave: () => { noise({ dur: 2.6, f0: 300, f1: 1400, type: 'bandpass', q: 0.6, vol: 0.45, attack: 0.9 }); noise({ dur: 1.2, f0: 900, f1: 150, vol: 0.5, delay: 2.2 }); },
  vortex: () => { noise({ dur: 3.5, f0: 200, f1: 700, type: 'bandpass', q: 2, vol: 0.35, attack: 0.6 }); osc({ f0: 60, f1: 120, dur: 3.5, type: 'sawtooth', vol: 0.06, attack: 1 }); },
  // hielo que se rompe: tintineo cristalino agudo + crujido breve
  shatter: () => { for (let i = 0; i < 7; i++) osc({ f0: 1800 + Math.random() * 2600, f1: 1500 + Math.random() * 1800, dur: 0.25 + Math.random() * 0.35, vol: 0.07, attack: 0.002, delay: i * 0.035 }); noise({ dur: 0.18, f0: 5200, f1: 2400, type: 'highpass', vol: 0.28, attack: 0.002 }); noise({ dur: 0.12, f0: 900, f1: 300, type: 'bandpass', q: 2, vol: 0.18 }); },
  aurora: () => { [523, 659, 784, 988, 1175].forEach((f, i) => osc({ f0: f, f1: f * 1.01, dur: 3.2, vol: 0.06, attack: 0.8, delay: i * 0.25 })); },
  sun: () => { osc({ f0: 220, f1: 880, dur: 1.2, type: 'triangle', vol: 0.12, attack: 0.4 }); noise({ dur: 1.4, f0: 600, f1: 3000, type: 'bandpass', q: 0.8, vol: 0.25, attack: 0.5 }); },
};


/* ---------- SONIDOS DE LOS EVENTOS DINÁMICOS DE LOS MUNDOS ----------
   Cada evento tiene su propia identidad sonora (tag_nombre). Se sintetizan con el mismo motor que los poderes y los golpes
   fuertes se refuerzan con las muestras CC0 (explosión/golpe) a distinta velocidad para dar peso. Todo pasa por el volumen
   general y el silencio, y cada sonido tiene un tiempo mínimo entre repeticiones para que no se amontonen. */
const sm = (n, v = 1, r = 1) => playSample(n, v, r);
const bubbles = (n, f = 220, d = 1) => { for (let i = 0; i < n; i++) osc({ f0: f * (0.8 + Math.random() * 0.8), f1: f * 2.2, dur: 0.09, type: 'sine', vol: 0.07, attack: 0.004, delay: d * Math.random() }); };
const EV = {
  // —— Tormenta / rayo (Huracán, Tormenta eléctrica) ——
  thunder: () => { noise({ dur: 2.6, f0: 260, f1: 60, vol: 0.34, attack: 0.25, delay: 0.1 + Math.random() * 0.3 }); noise({ dur: 1.1, f0: 900, f1: 120, q: 0.8, type: 'bandpass', vol: 0.16, attack: 0.05, delay: 0.05 }); },
  rayo_wind: () => { osc({ f0: 90, f1: 150, dur: 1.1, type: 'sawtooth', vol: 0.05, attack: 0.5 }); noise({ dur: 1.1, f0: 600, f1: 1800, type: 'bandpass', q: 1, vol: 0.1, attack: 0.5 }); },
  rayo_shimmer: () => { for (let i = 0; i < 7; i++) noise({ dur: 0.05, f0: 3000 + i * 500, type: 'highpass', vol: 0.12, delay: i * 0.07 + Math.random() * 0.03 }); osc({ f0: 500, f1: 2400, dur: 0.5, type: 'square', vol: 0.03, attack: 0.1 }); },
  rayo_boom: () => { noise({ dur: 0.35, f0: 6000, f1: 900, type: 'highpass', vol: 0.45, attack: 0.002 }); sm('explosion', 0.55, 1.5); },
  rayo_blast: () => { noise({ dur: 2.2, f0: 300, f1: 55, vol: 0.4, attack: 0.05, delay: 0.18 }); sm('hit', 0.6, 0.6); },
  // —— Volcán (llamas, erupción, lava) ——
  llama_rumble: () => { noise({ dur: 1.3, f0: 170, f1: 60, vol: 0.4, attack: 0.3 }); osc({ f0: 52, f1: 40, dur: 1.3, vol: 0.18, attack: 0.3 }); },
  llama_hiss: () => { noise({ dur: 1.0, f0: 4200, f1: 1800, type: 'highpass', vol: 0.12, attack: 0.15 }); },
  llama_eruption: () => { sm('explosion', 0.75, 0.85); noise({ dur: 1.0, f0: 500, f1: 2400, type: 'bandpass', q: 0.7, vol: 0.28, attack: 0.05 }); for (let i = 0; i < 5; i++) noise({ dur: 0.06, f0: 1500, f1: 700, type: 'bandpass', q: 4, vol: 0.12, delay: 0.2 + i * 0.13 }); },
  flujo_rumble: () => { noise({ dur: 2.2, f0: 150, f1: 55, vol: 0.45, attack: 0.5 }); osc({ f0: 46, f1: 38, dur: 2.2, vol: 0.2, attack: 0.5 }); },
  flujo_eruption: () => { sm('explosion', 0.5, 0.7); noise({ dur: 1.6, f0: 260, f1: 90, q: 3, vol: 0.3, attack: 0.1 }); bubbles(6, 160, 1.2); },
  flujo_hiss: () => { noise({ dur: 1.4, f0: 3800, f1: 1400, type: 'highpass', vol: 0.15, attack: 0.1 }); bubbles(3, 300, 1); },
  // —— Tsunami: olas y tentáculos ——
  olas_wave: () => { noise({ dur: 2.4, f0: 260, f1: 1500, type: 'bandpass', q: 0.6, vol: 0.34, attack: 1.0 }); noise({ dur: 2.0, f0: 120, f1: 300, vol: 0.2, attack: 0.9 }); },
  olas_hiss: () => { noise({ dur: 1.1, f0: 2600, f1: 900, type: 'bandpass', q: 0.8, vol: 0.14, attack: 0.3 }); },
  olas_hit: () => { noise({ dur: 0.9, f0: 1200, f1: 200, vol: 0.4, attack: 0.02 }); sm('hit', 0.5, 0.7); },
  olas_rumble: () => { osc({ f0: 75, f1: 44, dur: 1.5, vol: 0.22, attack: 0.3 }); noise({ dur: 1.5, f0: 220, f1: 90, vol: 0.3, attack: 0.3 }); bubbles(8, 200, 1.3); },
  olas_swing: () => { noise({ dur: 0.9, f0: 160, f1: 700, type: 'bandpass', q: 1.2, vol: 0.28, attack: 0.5 }); osc({ f0: 70, f1: 110, dur: 0.9, type: 'triangle', vol: 0.1, attack: 0.5 }); },
  olas_slam: () => { sm('explosion', 0.9, 0.55); sm('hit', 0.7, 0.5); noise({ dur: 1.3, f0: 380, f1: 70, vol: 0.45, attack: 0.004 }); osc({ f0: 70, f1: 28, dur: 1.0, vol: 0.4, attack: 0.004 }); noise({ dur: 0.8, f0: 3000, f1: 700, type: 'highpass', vol: 0.18, attack: 0.01, delay: 0.05 }); },
  olas_sink: () => { noise({ dur: 1.4, f0: 900, f1: 150, vol: 0.22, attack: 0.1 }); osc({ f0: 90, f1: 40, dur: 1.4, vol: 0.14, attack: 0.1 }); bubbles(7, 180, 1.2); },
  // —— Desierto: plantas rodadoras y flor negra (Haboob) ——
  plantas_wind: () => { noise({ dur: 1.5, f0: 500, f1: 1400, type: 'bandpass', q: 0.8, vol: 0.2, attack: 0.5 }); },
  flor_rumble: () => { osc({ f0: 55, f1: 48, dur: 2.4, vol: 0.16, attack: 0.8 }); osc({ f0: 82, f1: 77, dur: 2.4, type: 'triangle', vol: 0.09, attack: 1.0 }); osc({ f0: 311, f1: 294, dur: 2.2, type: 'sine', vol: 0.03, attack: 1.0, delay: 0.3 }); noise({ dur: 2, f0: 300, f1: 100, vol: 0.12, attack: 0.9 }); },
  flor_hiss: () => { noise({ dur: 1.2, f0: 1500, f1: 5200, type: 'highpass', vol: 0.1, attack: 0.5 }); },
  flor_crack: () => { for (let i = 0; i < 3; i++) noise({ dur: 0.08, f0: 1800, f1: 600, type: 'bandpass', q: 3, vol: 0.22, delay: i * 0.07 }); osc({ f0: 140, f1: 70, dur: 0.3, vol: 0.15 }); },
  flor_snap: () => { noise({ dur: 0.12, f0: 3200, f1: 900, type: 'bandpass', q: 2, vol: 0.4, attack: 0.002 }); sm('hit', 0.5, 1.3); },
  flor_wind: () => { noise({ dur: 0.7, f0: 400, f1: 1600, type: 'bandpass', q: 1, vol: 0.2, attack: 0.2 }); },
  flor_boom: () => { sm('hit', 0.85, 0.65); noise({ dur: 0.8, f0: 300, f1: 70, vol: 0.4, attack: 0.004 }); },
  // —— Camp Fire: troncos y setas explosivas ——
  troncos_crack: () => { for (let i = 0; i < 4; i++) noise({ dur: 0.07, f0: 900 + Math.random() * 500, f1: 400, type: 'bandpass', q: 5, vol: 0.2, delay: i * 0.09 + Math.random() * 0.04 }); osc({ f0: 190, f1: 110, dur: 0.45, type: 'sawtooth', vol: 0.05, attack: 0.05 }); },
  troncos_snap: () => { noise({ dur: 0.1, f0: 2600, f1: 800, type: 'bandpass', q: 3, vol: 0.35, attack: 0.002 }); osc({ f0: 320, f1: 120, dur: 0.15, vol: 0.12 }); },
  troncos_wind: () => { noise({ dur: 0.9, f0: 1200, f1: 300, type: 'bandpass', q: 1, vol: 0.14, attack: 0.15 }); },
  troncos_boom: () => { sm('hit', 0.9, 0.55); noise({ dur: 0.7, f0: 250, f1: 60, vol: 0.45, attack: 0.004 }); },
  seta_snap: () => { osc({ f0: 280, f1: 950, dur: 0.12, type: 'triangle', vol: 0.15, attack: 0.004 }); noise({ dur: 0.08, f0: 2400, type: 'highpass', vol: 0.12 }); },
  seta_boom: () => { sm('explosion', 0.7, 1.25); noise({ dur: 0.5, f0: 1800, f1: 300, vol: 0.3, attack: 0.003 }); osc({ f0: 160, f1: 50, dur: 0.5, vol: 0.3, attack: 0.003 }); },
  // —— Avalancha de rocas ——
  rock_warn: () => { noise({ dur: 1.6, f0: 180, f1: 70, vol: 0.4, attack: 0.4 }); for (let i = 0; i < 6; i++) noise({ dur: 0.07, f0: 900, f1: 400, type: 'bandpass', q: 4, vol: 0.14, delay: 0.2 + i * 0.17 + Math.random() * 0.05 }); },
  rock_break: () => { sm('hit', 0.75, 0.65 + Math.random() * 0.2); noise({ dur: 0.5, f0: 700, f1: 180, vol: 0.28, attack: 0.004 }); for (let i = 0; i < 3; i++) noise({ dur: 0.05, f0: 1400, f1: 600, type: 'bandpass', q: 4, vol: 0.1, delay: 0.1 + i * 0.07 }); },
  // —— Nieve: gran bola de nieve ——
  bola_wind: () => { noise({ dur: 1.2, f0: 300, f1: 900, type: 'bandpass', q: 0.8, vol: 0.14, attack: 0.5 }); },
  bola_avalanche: () => { noise({ dur: 2.0, f0: 200, f1: 90, vol: 0.38, attack: 0.5 }); noise({ dur: 1.8, f0: 2500, f1: 1200, type: 'bandpass', q: 0.7, vol: 0.08, attack: 0.7 }); },
  bola_roll: () => { noise({ dur: 1.6, f0: 130, f1: 100, q: 2, vol: 0.34, attack: 0.3 }); osc({ f0: 48, f1: 44, dur: 1.6, vol: 0.16, attack: 0.4 }); },
  bola_boom: () => { sm('explosion', 0.8, 0.7); noise({ dur: 1.2, f0: 220, f1: 60, vol: 0.4, attack: 0.004 }); noise({ dur: 0.6, f0: 4000, f1: 1800, type: 'highpass', vol: 0.14, delay: 0.05 }); },
  // —— Terremoto: grietas y fracturas ——
  grieta_rumble: () => { noise({ dur: 1.8, f0: 140, f1: 55, vol: 0.45, attack: 0.3 }); osc({ f0: 44, f1: 36, dur: 1.8, vol: 0.22, attack: 0.3 }); },
  grieta_crack: () => { for (let i = 0; i < 5; i++) noise({ dur: 0.09, f0: 2200 - i * 250, f1: 700, type: 'bandpass', q: 3, vol: 0.28, delay: i * 0.06 }); sm('hit', 0.6, 0.7); noise({ dur: 0.8, f0: 250, f1: 70, vol: 0.3, attack: 0.01, delay: 0.1 }); },
  // —— Hielo: carámbanos ——
  carambano_crack: () => { for (let i = 0; i < 4; i++) osc({ f0: 2200 + Math.random() * 1200, f1: 1600, dur: 0.07, vol: 0.06, attack: 0.002, delay: i * 0.05 }); noise({ dur: 0.1, f0: 5000, f1: 2500, type: 'highpass', vol: 0.18 }); },
  carambano_wind: () => { osc({ f0: 2600, f1: 1500, dur: 0.5, vol: 0.04, attack: 0.05 }); noise({ dur: 0.5, f0: 3500, f1: 1800, type: 'bandpass', q: 2, vol: 0.1 }); },
  carambano_shatter: () => { SFX.shatter(); sm('hit', 0.35, 1.6); },
  // —— Tobogán Arcoíris (Kyra): surf ligero y mágico ——
  slide_start: () => { noise({ dur: 0.6, f0: 500, f1: 3200, type: 'bandpass', q: 1.2, vol: 0.2, attack: 0.15 }); for (let i = 0; i < 5; i++) osc({ f0: 880 * Math.pow(1.26, i), f1: 880 * Math.pow(1.26, i) * 1.02, dur: 0.35, type: 'sine', vol: 0.045, attack: 0.01, delay: i * 0.055 }); },
  slide_sparkle: () => { const f = 1600 + Math.random() * 1800; osc({ f0: f, f1: f * 1.04, dur: 0.22, type: 'sine', vol: 0.035, attack: 0.005 }); osc({ f0: f * 1.5, f1: f * 1.5, dur: 0.16, type: 'triangle', vol: 0.018, attack: 0.005, delay: 0.04 }); },
  slide_carve: () => { noise({ dur: 0.35, f0: 900, f1: 2600, type: 'bandpass', q: 1.5, vol: 0.12, attack: 0.08 }); },
  slide_end: () => { noise({ dur: 0.7, f0: 2600, f1: 500, type: 'bandpass', q: 1, vol: 0.16, attack: 0.05 }); for (let i = 0; i < 4; i++) osc({ f0: 1480 / Math.pow(1.26, i), f1: 1480 / Math.pow(1.26, i), dur: 0.4, vol: 0.04, attack: 0.01, delay: i * 0.07 }); },
  // —— Apocalia: cometas y meteoritos ——
  cometa_wind: () => { osc({ f0: 2000, f1: 320, dur: 2.4, vol: 0.07, attack: 0.3 }); noise({ dur: 2.4, f0: 3000, f1: 400, type: 'bandpass', q: 1.5, vol: 0.14, attack: 0.5 }); },
  cometa_rumble: () => { noise({ dur: 2.4, f0: 90, f1: 150, vol: 0.28, attack: 1.5 }); },
  cometa_boom: () => { sm('explosion', 1, 0.75); noise({ dur: 0.4, f0: 5000, f1: 800, type: 'highpass', vol: 0.3, attack: 0.002 }); },
  cometa_blast: () => { noise({ dur: 2.4, f0: 300, f1: 45, vol: 0.5, attack: 0.01 }); osc({ f0: 80, f1: 24, dur: 2.0, vol: 0.4, attack: 0.01 }); sm('explosion', 0.6, 0.55); },
  llamasA_wind: () => { noise({ dur: 1.4, f0: 400, f1: 1500, type: 'bandpass', q: 0.8, vol: 0.2, attack: 0.4 }); },
};
const evLast = {};
function evPlay(tag, name) {
  const key = tag + '_' + name, f = EV[key] || EV[name] || SFX[name];
  if (!f || muted) return;
  const t = performance.now();
  if (t - (evLast[key] || 0) < 160) return; // no se amontona el mismo sonido
  evLast[key] = t;
  f();
}

/* ---------- CAPAS CONTINUAS (olas, bola de nieve, avalancha...) ----------
   Ruido filtrado en bucle cuyo nivel fija el evento en cada fotograma (0..1). Si el evento deja de llamarlo (termina, se
   reinicia la misión, se sale al menú), baja solo a cero en unos instantes: nunca queda sonando. */
const BEDS = {
  wave:   { type: 'bandpass', f: 520, q: 0.6, vol: 0.5, wob: 0.35 },
  snow:   { type: 'lowpass',  f: 260, q: 2.0, vol: 0.5, wob: 0.6 },
  rock:   { type: 'lowpass',  f: 320, q: 1.5, vol: 0.55, wob: 0.8 },
  quake:  { type: 'lowpass',  f: 110, q: 2.5, vol: 0.55, wob: 0.5 },
  sand:   { type: 'bandpass', f: 900, q: 0.7, vol: 0.35, wob: 0.4 },
  sea:    { type: 'bandpass', f: 420, q: 0.5, vol: 0.3, wob: 0.5 },
  surf:   { type: 'bandpass', f: 1300, q: 0.9, vol: 0.3, wob: 0.3 },
  lava:   { type: 'lowpass',  f: 180, q: 3.0, vol: 0.4, wob: 0.7 },
};
const beds = {};
let bedTimer = null;
function bedSet(name, lvl, pitch = 1) {
  const d = BEDS[name]; if (!d || muted || !sfxOut()) return;
  let b = beds[name];
  if (!b) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = d.type; f.frequency.value = d.f; f.Q.value = d.q;
    const g = ctx.createGain(); g.gain.value = 0;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.5 + Math.random() * 0.7; lg.gain.value = d.f * d.wob * 0.5; lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    src.connect(f); f.connect(g); g.connect(sfxGain); src.start(0, Math.random());
    b = beds[name] = { g, f, ts: 0, on: true };
  }
  b.ts = ctx.currentTime;
  if (pitch !== 1) b.f.frequency.setTargetAtTime(d.f * pitch, ctx.currentTime, 0.15); // el tono sube con la velocidad
  b.g.gain.setTargetAtTime(Math.max(0, Math.min(1, lvl)) * d.vol, ctx.currentTime, 0.18);
  if (!bedTimer) bedTimer = setInterval(() => {
    if (!ctx) return;
    for (const k in beds) if (ctx.currentTime - beds[k].ts > 0.4) beds[k].g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
  }, 200);
}

/* ---------- VOZ DE XOCHI (la ajolote guía) ----------
   Voz sintetizada de «burbujitas»: cada sílaba es un «glup» agudo que sube de tono, con un eco grave redondo. El tono de
   cada letra cambia un poco (así «habla»), y tiene sus propios sonidos: saludo, alegría, sorpresa, risita, «ay» y bostezo. */
const bl = (f, d = 0.075, v = 0.11, delay = 0, up = 1.22) => { osc({ f0: f, f1: f * up, dur: d, type: 'sine', vol: v, attack: 0.006, delay }); osc({ f0: f * 0.5, f1: f * 0.5 * up, dur: d * 1.2, type: 'triangle', vol: v * 0.45, attack: 0.008, delay }); };
const VOZ = {
  hola: () => { osc({ f0: 500, f1: 1250, dur: 0.22, type: 'sine', vol: 0.12, attack: 0.02 }); bl(980, 0.08, 0.1, 0.2); bl(1240, 0.1, 0.1, 0.3); noise({ dur: 0.18, f0: 5000, f1: 2500, type: 'highpass', vol: 0.04, delay: 0.05 }); },
  adios: () => { bl(1240, 0.09, 0.1); bl(930, 0.12, 0.1, 0.1, 0.8); osc({ f0: 1500, f1: 400, dur: 0.25, type: 'sine', vol: 0.07, delay: 0.18 }); },
  alegria: () => { [880, 1100, 1320, 1760].forEach((f, i) => bl(f, 0.09, 0.11, i * 0.075, 1.12)); osc({ f0: 1760, f1: 2093, dur: 0.5, type: 'triangle', vol: 0.06, attack: 0.05, delay: 0.3 }); },
  sorpresa: () => { osc({ f0: 600, f1: 1900, dur: 0.14, type: 'sine', vol: 0.13, attack: 0.01 }); bl(1500, 0.08, 0.09, 0.15); },
  risa: () => { for (let i = 0; i < 4; i++) bl(i % 2 ? 1180 : 980, 0.06, 0.09, i * 0.085, 1.1); },
  ay: () => { osc({ f0: 1100, f1: 420, dur: 0.22, type: 'sine', vol: 0.12, attack: 0.01 }); bl(520, 0.1, 0.07, 0.18, 0.85); },
  zzz: () => { [420, 380, 340].forEach((f, i) => osc({ f0: f, f1: f * 0.9, dur: 0.4, type: 'sine', vol: 0.07, attack: 0.1, delay: i * 0.5 })); },
  duda: () => { bl(760, 0.1, 0.1); bl(1180, 0.16, 0.1, 0.14, 1.3); },
  animo: () => { bl(740, 0.08, 0.1); bl(990, 0.08, 0.1, 0.09); bl(1480, 0.14, 0.11, 0.18, 1.1); },
  burbuja: () => { osc({ f0: 300, f1: 1100, dur: 0.1, type: 'sine', vol: 0.1, attack: 0.004 }); },
};
// efectos sintetizados del juego que además suenan con una muestra: nombre -> [muestra, volumen]
const SAMPLE_OF = { boom: ['explosion', 0.9], blast: ['explosion', 0.8], eruption: ['explosion', 0.6], snap: ['hit', 0.8], crack: ['hit', 0.8], stick: ['hit', 0.6], land: ['land', 0.8], shimmer: ['power', 0.7], chime: ['reward', 0.8], warp: ['power', 0.6] };
const VOZ_BASE = [740, 820, 900, 980, 1060, 1150, 880, 960, 1040];

export const Audio3D = {
  // VOCES grabadas (src/voces/director.js): pasan por el mismo volumen maestro y bajan la música mientras suenan
  descodificar(ab) { return ensureCtx() ? ctx.decodeAudioData(ab) : Promise.reject(new Error('sin audio')); },
  hablar(buffer, vol = 1) {
    if (muted || !ensureCtx()) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer; g.gain.value = vol * 1.3;
    src.connect(g); g.connect(master);
    hablando++;
    if (musicSrc) musicGain.gain.setTargetAtTime(mv() * 0.3, ctx.currentTime, 0.12);
    src.onended = () => { hablando--; if (!hablando && musicSrc) musicGain.gain.setTargetAtTime(mv(), ctx.currentTime, 0.5); g.disconnect(); };
    src.start();
    return src;
  },
  // voz de Xochi: sonidos propios (VOZ) y una «sílaba» por letra (la letra decide el tono; humor: 0 normal, 1 pregunta, 2 exclamación)
  voz(name) { try { if (!muted && VOZ[name]) VOZ[name](); } catch (e) { /* sin audio */ } },
  vozLetra(code, humor = 0) {
    try {
      if (muted) return;
      const f = VOZ_BASE[code % VOZ_BASE.length] * (humor === 2 ? 1.12 : humor === 1 ? 1.06 : 1);
      bl(f, 0.07, 0.085, 0, humor === 1 ? 1.3 : 1.2);
    } catch (e) { /* sin audio */ }
  },
  // sonido de un poder especial (ver SFX)
  sfx(name) {
    try {
      if (name === 'blob' && this.onBlob) this.onBlob();
      if (name === 'blob') playSample('coin', 1, 0.9 + (blobN % 5) * 0.07);
      else if (SAMPLE_OF[name]) playSample(...SAMPLE_OF[name]);
      if (!muted && SFX[name]) SFX[name]();
    } catch (e) { /* sin audio */ }
  },
  // Melodía de fondo en bucle (intro y todos los niveles). Idempotente: se puede llamar en cada gesto.
  // Música en bucle. Pista 'menu' (menús) o 'game' (partida); setTrack cambia con fundido cruzado
  startMusic() {
    if (!ensureCtx()) return;
    loadSamples();
    if (musicSrc || musicLoading) return;
    const want = track;
    const play = () => {
      if (musicSrc || want !== track) return;
      musicSrc = ctx.createBufferSource();
      musicSrc.buffer = trackBuf[want];
      musicSrc.loop = true;
      musicSrc.connect(musicGain);
      musicSrc.start();
      musicGain.gain.setTargetAtTime(mv(), ctx.currentTime, 1.2); // entrada suave
    };
    if (trackBuf[want]) return play();
    musicLoading = true;
    fetch(TRACKS[want].url)
      .then((r) => r.arrayBuffer())
      .then((ab) => ctx.decodeAudioData(ab))
      .then((buf) => { trackBuf[want] = buf; musicLoading = false; if (want !== track) this.startMusic(); else play(); })
      .catch((e) => { musicLoading = false; console.warn('[música]', e); });
  },
  setTrack(name) { if (name === 'menu') cuevaSet(false);
    if (!TRACKS[name] || name === track) return;
    track = name;
    if (!musicSrc) return; // si aún no suena nada, startMusic usará la nueva pista
    const old = musicSrc; musicSrc = null;
    if (musicGain) musicGain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    setTimeout(() => { try { old.stop(); } catch (e) { /* */ } old.disconnect(); this.startMusic(); }, 700);
  },
  get track() { return track; },
  // Volumen general 0..1 (guardado) y silencio
  setVolume(v) {
    masterVol = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('catac_vol', String(masterVol)); } catch (e) { /* */ }
    if (master) master.gain.setTargetAtTime(muted ? 0 : masterVol, ctx.currentTime, 0.03);
  },
  get volume() { return masterVol; },
  // eventos dinámicos de los mundos: ev('rayo','boom') · bed('wave', 0..1) (capa continua)
  ev(tag, name) { try { evPlay(tag, name); } catch (e) { /* sin audio */ } },
  // portón del castillo: cadenas, madera que cruje y golpe pesado al llegar al tope
  porton() {
    try {
      for (let i = 0; i < 16; i++) { const d = i * 0.085 + Math.random() * 0.03; noise({ dur: 0.06, f0: 2600 + Math.random() * 1800, f1: 1500, q: 7, type: 'bandpass', vol: 0.22, delay: d }); }
      noise({ dur: 1.9, f0: 320, f1: 170, q: 9, type: 'bandpass', vol: 0.4, attack: 0.3, delay: 1.3 });
      osc({ f0: 110, f1: 62, dur: 1.8, type: 'sawtooth', vol: 0.05, attack: 0.3, delay: 1.3 });
      osc({ f0: 90, f1: 36, dur: 0.6, vol: 0.45, delay: 3.2 }); noise({ dur: 0.45, f0: 300, f1: 60, vol: 0.4, delay: 3.2 });
    } catch (e) { /* sin audio */ }
  },
  cueva(on) { try { cuevaSet(on); } catch (e) { /* sin audio */ } },
  gota() { try { const f = 1200 + Math.random() * 600; osc({ f0: f, f1: f * 0.45, dur: 0.12, vol: 0.16 }); osc({ f0: f, f1: f * 0.45, dur: 0.16, vol: 0.06, delay: 0.23 }); } catch (e) { /* sin audio */ } },
  bed(name, lvl, pitch) { try { bedSet(name, lvl, pitch); } catch (e) { /* sin audio */ } },
  stopBeds() { for (const k in beds) beds[k].g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
  // efectos con archivo
  hover() { playSample('hover'); },
  // salto: golpe suave de impulso + silbido de aire ascendente + brillo corto; el tono varía un poco en cada salto (no cansa)
  jump() {
    if (muted) return;
    const t = performance.now(); if (t - (this._jt || 0) < 110) return; this._jt = t;
    const k = 0.94 + Math.random() * 0.12;
    osc({ f0: 150 * k, f1: 85 * k, dur: 0.09, type: 'sine', vol: 0.16, attack: 0.004 });
    osc({ f0: 330 * k, f1: 760 * k, dur: 0.16, type: 'triangle', vol: 0.085, attack: 0.008 });
    osc({ f0: 990 * k, f1: 1480 * k, dur: 0.12, type: 'sine', vol: 0.028, attack: 0.01, delay: 0.03 });
    noise({ dur: 0.2, f0: 700 * k, f1: 3000 * k, type: 'bandpass', q: 1.1, vol: 0.09, attack: 0.03 });
  },
  land(speed = 8) { playSample('land', Math.min(1, 0.4 + speed / 18), 0.95 + Math.random() * 0.1); },
  step(n = 0) { playSample(n % 2 ? 'step1' : 'step2', 0.8 + Math.random() * 0.4, 0.9 + Math.random() * 0.2); },
  victory() { playSample('victory'); },
  // JEFE DE ZONA derrotado: fanfarria propia (distinta de la del huevo); la melodía baja mientras suena
  bossWin() {
    playSample('bossWin');
    if (!sampleBuf.bossWin) return;
    this.duck(true); clearTimeout(this.bossT); this.bossT = setTimeout(() => this.duck(false), 6800);
  },
  defeat() { playSample('defeat'); },
  coin() { playSample('coin', 1, 0.95 + Math.random() * 0.1); },
  reward() { playSample('reward'); },
  achievement() { playSample('achievement'); },
  // Detiene la melodía (por ejemplo, para ver la intro cinematográfica); startMusic la vuelve a poner
  // música de fondo: baja casi a cero (derrota) o vuelve a su volumen
  duck(on) { try { if (ctx && musicGain && musicSrc) musicGain.gain.setTargetAtTime(on ? mv() * 0.05 : mv(), ctx.currentTime, on ? 0.15 : 0.6); } catch (e) { /* sin audio */ } },
  // HELICÓPTERO (bucle continuo mientras se pilota): golpeteo grave del rotor (ruido filtrado modulado a ~13 Hz) + zumbido de turbina.
  // power 0..1 = régimen del rotor (0 apaga el sonido); water 0..1 = chorro de agua (siseo agudo). Se llama cada fotograma.
  heli(power, water = 0) {
    try {
      if (!ensureCtx()) return;
      if (!this._heli) {
        const out = sfxOut(); if (!out) return;
        const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.8;
        const thump = ctx.createGain(); thump.gain.value = 0;
        const lfo = ctx.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 12;
        const lfoG = ctx.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG); lfoG.connect(thump.gain);
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(lp); lp.connect(thump); thump.connect(g); g.connect(out);
        const tur = ctx.createOscillator(); tur.type = 'triangle'; tur.frequency.value = 90;
        const tg = ctx.createGain(); tg.gain.value = 0; tur.connect(tg); tg.connect(out);
        const hs = ctx.createBufferSource(); hs.buffer = noiseBuf; hs.loop = true;
        const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3200; hp.Q.value = 0.6;
        const wg = ctx.createGain(); wg.gain.value = 0; hs.connect(hp); hp.connect(wg); wg.connect(out);
        src.start(0, Math.random()); lfo.start(); tur.start(); hs.start(0, Math.random());
        this._heli = { g, tg, wg, lfo, tur, lp };
      }
      const h = this._heli, t = ctx.currentTime, on = muted ? 0 : power;
      h.g.gain.setTargetAtTime(on * 0.55, t, 0.15);
      h.tg.gain.setTargetAtTime(on * 0.035, t, 0.2);
      h.lfo.frequency.setTargetAtTime(7 + on * 7, t, 0.3);
      h.tur.frequency.setTargetAtTime(70 + on * 60, t, 0.3);
      h.lp.frequency.setTargetAtTime(260 + on * 300, t, 0.3);
      h.wg.gain.setTargetAtTime(muted ? 0 : water * 0.16, t, 0.08);
    } catch (e) { /* sin audio */ }
  },
  // ZEPPELIN CISTERNA (bucle): estruendo de agua cayendo (ruido grave filtrado). amount 0..1; se llama cada fotograma.
  zepWater(amount) {
    try {
      if (!ensureCtx()) return;
      if (!this._zw) {
        const out = sfxOut(); if (!out) return;
        const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 0.6;
        const g = ctx.createGain(); g.gain.value = 0; src.connect(f); f.connect(g); g.connect(out); src.start(0, Math.random());
        this._zw = { g, f };
      }
      const t = ctx.currentTime;
      this._zw.g.gain.setTargetAtTime(muted ? 0 : amount * 0.5, t, 0.12);
      this._zw.f.frequency.setTargetAtTime(500 + amount * 900, t, 0.2);
    } catch (e) { /* sin audio */ }
  },
  stopMusic() {
    if (!musicSrc) return;
    try { musicSrc.stop(); } catch (e) { /* */ }
    musicSrc.disconnect();
    musicSrc = null;
    if (musicGain) musicGain.gain.value = 0;
  },
  init() {
    if (!ensureCtx()) return;
    if (started) return;
    started = true;

    // Sin sonido ambiente (ni lluvia ni viento): el fondo sonoro es solo la melodía (startMusic).
  },
  setMuted(m) {
    muted = m;
    try { localStorage.setItem('catac_mute', m ? '1' : '0'); } catch (e) { /* */ }
    if (master) master.gain.value = m ? 0 : masterVol;
  },
  get muted() {
    return muted;
  },
  get musicPlaying() {
    return !!musicSrc && !!ctx && ctx.state === 'running';
  },
  setIntensity() {
    // sin ambiente que regular (se quitaron la lluvia y el viento)
  },
  // Efectos de sonido eliminados: solo suena la melodía. Se conservan las funciones (las llama el juego)
  // como no-ops para no tocar el resto del código; para devolver un efecto basta con reimplementar tone/noiseBurst.
  tone() {},
  // golpes y explosiones: los estampidos fuertes de todo el juego usan las muestras (con límite de repetición)
  noiseBurst(dur = 0.3, freq = 200, vol = 0.3, type = 'lowpass') {
    if (type !== 'lowpass' || vol < 0.3) return;
    if (vol >= 0.5 && dur >= 0.45) playSample('explosion', Math.min(1, vol + 0.2), 0.9 + Math.random() * 0.2);
    else playSample('hit', Math.min(1, vol + 0.3), 0.9 + Math.random() * 0.2);
  },
  thunder() {},
  rumble() {
    this.noiseBurst(2.5, 140, 0.6, 'lowpass');
  },
  splash() {
    this.noiseBurst(0.25, 1400, 0.12, 'bandpass');
  },
  whoosh() {
    this.noiseBurst(0.35, 1800, 0.18, 'bandpass');
  },
  click() { playSample('click'); },
  found() { playSample('coin'); },
  pick() { playSample('reward'); },
  success() { playSample('reward'); },
  alert() {
    for (let i = 0; i < 3; i++) this.tone(440, 0.22, 'sawtooth', 0.14, -120, i * 0.3);
  },
  power(type) {
    if (type === 'ice') this.tone(1400, 0.6, 'sine', 0.14, -900);
    else if (type === 'pillar') this.noiseBurst(0.6, 220, 0.6, 'lowpass');
    else if (type === 'surf') this.tone(300, 0.5, 'sine', 0.14, 500);
    else this.tone(220, 0.45, 'sawtooth', 0.12, 600);
    playSample('power');
    this.whoosh();
  },
  tip() {
    this.tone(880, 0.1, 'sine', 0.1);
  },
};
