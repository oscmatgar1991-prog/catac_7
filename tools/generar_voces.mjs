// Genera con ElevenLabs los audios del guion (public/voces/guion.json). Se ejecuta en tu equipo, nunca en el juego.
//   node tools/generar_voces.mjs             → solo cuenta lo que falta (no gasta nada)
//   node tools/generar_voces.mjs --voces     → lista tus voces y sus identificadores
//   node tools/generar_voces.mjs --generar   → genera lo que falta (gasta créditos de tu cuenta)
//   Opcional: --solo=voya (un personaje) · --idioma=es
// La clave va en el archivo .env (ELEVENLABS_API_KEY=...), que no se sube a GitHub.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const raiz = new URL('..', import.meta.url);
const args = process.argv.slice(2);
const opcion = (n, def) => (args.find((a) => a.startsWith(`--${n}=`)) || `=${def}`).split('=')[1];
const idioma = opcion('idioma', 'es'), solo = opcion('solo', '');
const MODELO = 'eleven_multilingual_v2';

let clave = process.env.ELEVENLABS_API_KEY || '';
if (!clave && existsSync(new URL('.env', raiz))) clave = (readFileSync(new URL('.env', raiz), 'utf8').match(/^ELEVENLABS_API_KEY=(.*)$/m) || [])[1]?.trim() || '';
const pedir = async (url, init = {}) => {
  if (!clave) throw new Error('Falta ELEVENLABS_API_KEY en el archivo .env');
  const r = await fetch(`https://api.elevenlabs.io${url}`, { ...init, headers: { 'xi-api-key': clave, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`ElevenLabs respondió ${r.status}: ${(await r.text()).slice(0, 300)}`);
  return r;
};

if (args.includes('--voces')) {
  const { voices } = await (await pedir('/v1/voices')).json();
  for (const v of voices) console.log(v.voice_id, '·', v.name);
  process.exit(0);
}

const guion = JSON.parse(readFileSync(new URL('public/voces/guion.json', raiz), 'utf8'));
const dir = new URL(`public/voces/${idioma}/`, raiz);
mkdirSync(dir, { recursive: true });
// huella de cada audio (texto + voz): si cambias la frase o la voz, se vuelve a generar
const fichaHuellas = new URL('huellas.json', dir);
const huellas = existsSync(fichaHuellas) ? JSON.parse(readFileSync(fichaHuellas, 'utf8')) : {};
const huella = (texto, voz) => createHash('sha1').update(`${MODELO}|${voz}|${texto}`).digest('hex').slice(0, 12);

const faltan = [];
for (const [quien, p] of Object.entries(guion.personajes)) {
  if (solo && quien !== solo) continue;
  for (const ev of Object.values(p.eventos)) for (const f of ev.frases) {
    if (existsSync(new URL(`${f.id}.mp3`, dir)) && huellas[f.id] === huella(f.texto, p.voz_id)) continue;
    faltan.push({ quien, voz: p.voz_id, ...f });
  }
}
const limpio = (t) => t.replace(/\p{Extended_Pictographic}/gu, '').trim();
console.log(`Faltan ${faltan.length} audios, ${faltan.reduce((n, f) => n + limpio(f.texto).length, 0)} letras.`);
const sinVoz = [...new Set(faltan.filter((f) => !f.voz).map((f) => f.quien))];
if (sinVoz.length) console.log(`Sin voz elegida (voz_id vacío en guion.json): ${sinVoz.join(', ')}`);

const manifiesto = () => writeFileSync(new URL('manifest.json', dir), JSON.stringify({ audios: readdirSync(dir).filter((f) => f.endsWith('.mp3')).map((f) => f.slice(0, -4)).sort() }));
if (args.includes('--generar')) {
  for (const f of faltan.filter((x) => x.voz)) {
    const r = await pedir(`/v1/text-to-speech/${encodeURIComponent(f.voz)}?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: limpio(f.texto), model_id: MODELO }),
    });
    writeFileSync(new URL(`${f.id}.mp3`, dir), Buffer.from(await r.arrayBuffer()));
    huellas[f.id] = huella(f.texto, f.voz);
    writeFileSync(fichaHuellas, JSON.stringify(huellas, null, 1));
    manifiesto();
    console.log('✔', f.id);
  }
}
manifiesto();
