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

/* ---------- EFECTOS CON ARCHIVOS (carpeta public/sounds, licencia CC0 — ver public/sounds/CREDITOS.txt) ----------
   Se cargan una sola vez (descarga en segundo plano tras el primer gesto), se reproducen con un nodo de ganancia propio y
   tienen: tiempo mínimo entre repeticiones (gap) y máximo de copias a la vez (max), para no saturar ni ralentizar el juego.
   Si un archivo falta, ese sonido simplemente no suena (el juego sigue igual). */
const SAMPLES = {
  click:       { url: 'ui/click.mp3',          vol: 0.7,  max: 3, gap: 0.04 },
  hover:       { url: 'ui/hover.mp3',          vol: 0.35, max: 2, gap: 0.06 },
  jump:        { url: 'player/jump.mp3',       vol: 0.5,  max: 2, gap: 0.12 },
  land:        { url: 'player/land.mp3',       vol: 0.6,  max: 2, gap: 0.12 },
  step1:       { url: 'player/step1.mp3',      vol: 0.35, max: 2, gap: 0.1 },
  step2:       { url: 'player/step2.mp3',      vol: 0.35, max: 2, gap: 0.1 },
  hit:         { url: 'combat/hit.mp3',        vol: 0.7,  max: 3, gap: 0.08 },
  explosion:   { url: 'combat/explosion.mp3',  vol: 0.7,  max: 2, gap: 0.25 },
  victory:     { url: 'reward/victory.mp3',    vol: 0.8,  max: 1, gap: 1 },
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
  setTrack(name) {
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
  // efectos con archivo
  hover() { playSample('hover'); },
  jump() { playSample('jump', 1, 0.95 + Math.random() * 0.1); },
  land(speed = 8) { playSample('land', Math.min(1, 0.4 + speed / 18), 0.95 + Math.random() * 0.1); },
  step(n = 0) { playSample(n % 2 ? 'step1' : 'step2', 0.8 + Math.random() * 0.4, 0.9 + Math.random() * 0.2); },
  victory() { playSample('victory'); },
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
