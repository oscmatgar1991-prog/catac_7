# Graba las frases de PODERES con las voces en español de Windows (sin ElevenLabs) y les da un tono propio a cada
# héroe con ffmpeg. Se ejecuta en el equipo, nunca en el juego:  python tools/voces_windows.py
# Añade las frases que falten a public/voces/guion.json. Cuando haya voces de ElevenLabs, sustituyen a estas.
import json, os, subprocess, tempfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GUION = os.path.join(RAIZ, 'public', 'voces', 'guion.json')
SALIDA = os.path.join(RAIZ, 'public', 'voces', 'es')

# héroe: (nombre, voz de Windows, semitonos, velocidad, eco)
VOCES = {
    'jago':   ('Jaglion', 'Pablo',  -4, 1.02, 0.10),
    'kairo':  ('Kairo',   'Pablo',  -1, 1.14, 0.00),
    'kyra':   ('Kyra',    'Helena',  1, 1.05, 0.12),
    'halley': ('Bada',    'Laura',   3, 1.16, 0.00),
    'lira':   ('Dona',    'Laura',  -2, 1.00, 0.12),
    'ambar':  ('Ámbar',   'Helena',  2, 1.14, 0.05),
    'nilo':   ('Nilo',    'Pablo',   3, 1.12, 0.00),
    'voya':   ('Voya',    'Pablo',  -5, 0.96, 0.25),
}

# poder (clave de skills/config.js) → frases
FRASES = {
    'jago':   {'rock': ['¡Poder de la roca!'], 'pillar': ['¡Levántate, tierra!'], 'skill': ['¡Te tengo!'],
               'obsidian': ['¡Avalancha de obsidiana!'], 'giant': ['¡Gigante de roca!']},
    'kairo':  {'geyser': ['¡Géiser!'], 'lava': ['¡Lava negra!'], 'skill': ['¡Ven aquí!'], 'atrapacola': ['¡Atrapado!']},
    'kyra':   {'skill': ['¡Primavera!'], 'slide': ['¡Tobogán arcoíris!'], 'special': ['¡Vórtice de hojas!'],
               'aurora': ['¡Aurora polar!'], 'solstice': ['¡Solsticio de verano!'],
               'leafward': ['¡Vórtice otoñal!'], 'fusion': ['¡Convergencia de las estaciones!']},
    'halley': {'skill': ['¡Tormenta de arena!'], 'mirage': ['¡Fata morgana!'], 'ears': ['¡A volar!'], 'vueloarena': ['¡Ojo del desierto!']},
    'lira':   {'spring': ['¡Allá voy!'], 'umbra': ['¡Eclipse solar!'], 'penumbra': ['¡Eclipse lunar!'],
               'blood': ['¡Luna de sangre!'], 'vision': ['Te veo.']},
    'ambar':  {'fusion': ['¡Garras del trueno!'], 'flight': ['¡Al cielo!'], 'overload': ['¡Égida del trueno!'],
               'storm': ['¡Tormenta eléctrica!']},
    'nilo':   {'skill': ['¡Blink acuático!'], 'blinkonda': ['¡Onda hidráulica!'], 'tsunami': ['¡Tsunami!'],
               'maelstrom': ['¡Maelstrom!']},
}
# poderes de doble clic: su frase interrumpe a la del primer clic
DOBLES = {'poder_solstice', 'poder_skill', 'poder_fusion', 'poder_blinkonda', 'poder_vueloarena', 'poder_atrapacola', 'poder_penumbra', 'poder_pillar', 'trenzas'}
VOYA_EVENTOS = ['gravedad', 'trenzas', 'especial', 'escudo']  # ya escritos en el guion

PS = r'''
param($lista)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
foreach ($f in (Get-Content $lista -Raw -Encoding UTF8 | ConvertFrom-Json)) {
  $synth.Voice = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -like "*$($f.voz)*" } | Select-Object -First 1
  $t = $asTask.MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream]).Invoke($null, @($synth.SynthesizeTextToStreamAsync($f.texto)))
  $t.Wait()
  $entrada = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($t.Result)
  $fs = [System.IO.File]::Create($f.wav); $entrada.CopyTo($fs); $fs.Close()
}
'''

guion = json.load(open(GUION, encoding='utf-8'))
for h, (nombre, voz, *_) in VOCES.items():
    p = guion['personajes'].setdefault(h, {'nombre': nombre, 'voz_id': '', 'direccion': '', 'eventos': {}})
    for clave, textos in FRASES.get(h, {}).items():
        p['eventos'][f'poder_{clave}'] = {'prioridad': 2, 'enfriamiento': 1.5,
                                          'frases': [{'id': f'{h}_{clave}_{i + 1}', 'texto': t} for i, t in enumerate(textos)]}
for h in VOCES:
    for nombre_ev, ev in guion['personajes'][h]['eventos'].items():
        if nombre_ev in DOBLES and (nombre_ev != 'poder_skill' or h == 'kyra'):
            ev['prioridad'] = 3
json.dump(guion, open(GUION, 'w', encoding='utf-8', newline='\n'), ensure_ascii=False, indent=1)

os.makedirs(SALIDA, exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    lista = []
    for h, (_, voz, *_r) in VOCES.items():
        for nombre_ev, ev in guion['personajes'][h]['eventos'].items():
            if not (nombre_ev.startswith('poder_') or (h == 'voya' and nombre_ev in VOYA_EVENTOS)):
                continue
            for f in ev['frases']:
                lista.append({'h': h, 'id': f['id'], 'voz': voz, 'texto': f['texto'], 'wav': os.path.join(tmp, f['id'] + '.wav')})
    ps1, js = os.path.join(tmp, 'tts.ps1'), os.path.join(tmp, 'lista.json')
    open(ps1, 'w', encoding='utf-8-sig').write(PS)
    json.dump(lista, open(js, 'w', encoding='utf-8'), ensure_ascii=False)
    subprocess.run(['powershell', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1, js], check=True)
    for f in lista:
        _, _, semi, vel, eco = VOCES[f['h']]
        k = 2 ** (semi / 12)
        # recorta silencios, cambia el tono sin cambiar la duración, ajusta velocidad y nivela el volumen
        filtros = ['silenceremove=start_periods=1:start_threshold=-45dB', 'areverse',
                   'silenceremove=start_periods=1:start_threshold=-45dB', 'areverse',
                   'aresample=44100', f'asetrate={int(44100 * k)}', 'aresample=44100', f'atempo={vel / k:.4f}',
                   'highpass=f=70', 'acompressor=threshold=-18dB:ratio=3']
        if eco:
            filtros.append(f'aecho=0.9:0.85:55|95:{eco}|{eco / 2}')
        filtros.append('loudnorm=I=-15:TP=-1.5')
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f['wav'], '-af', ','.join(filtros), '-ar', '44100', '-ac', '1',
                        '-b:a', '64k', os.path.join(SALIDA, f['id'] + '.mp3')], check=True)

audios = sorted(n[:-4] for n in os.listdir(SALIDA) if n.endswith('.mp3'))
json.dump({'audios': audios}, open(os.path.join(SALIDA, 'manifest.json'), 'w'))
print(len(lista), 'audios grabados;', len(audios), 'en total')
