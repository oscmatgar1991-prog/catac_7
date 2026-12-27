/* PANTALLA DE IDENTIFICACIÓN DEL JUGADOR. Aparece justo DESPUÉS de la intro (nunca antes ni durante) y antes del título.
   Solo pide un nombre: el nombre es la clave de la partida (mismo nombre = recupera su progreso; nombre nuevo = partida nueva).
   Identidad visual tomada del título: acero, azul eléctrico y el naranja del 7; tipografías Teko / Chakra Petch / Exo 2. */
import { Perfiles, normalizar, limpiarNombre, nombreAleatorio } from './perfiles.js';
import { Nube } from './nube.js';
import { NubeEstado } from './save.js';

const CSS = `
#pf{--ink:#04070d;--steel:#e3eaf4;--blue:#2f8cff;--blue2:#7fd2ff;--orange:#ff8a1c;--amber:#ffc04a;--skew:-14deg;
  position:fixed;inset:0;z-index:9000;display:none;overflow:hidden;background:var(--ink);color:var(--steel);isolation:isolate;
  font-family:var(--f-body,'Exo 2',sans-serif);-webkit-tap-highlight-color:transparent}
#pf.on{display:block}#pf *{box-sizing:border-box}
#pf .bg{position:absolute;inset:-6%;z-index:-4;background:url('/video/titulo_logo.webp') 50% 40%/cover no-repeat;filter:blur(18px) brightness(.34) saturate(1.2);transform:scale(1.04);animation:pfKen 26s ease-in-out infinite alternate}
@keyframes pfKen{to{transform:scale(1.16) translate(-1.5%,1%)}}
#pf .fx{position:absolute;inset:0;width:100%;height:100%;z-index:-3;pointer-events:none}
#pf .grade{position:absolute;inset:0;z-index:-2;pointer-events:none;background:radial-gradient(ellipse 70% 62% at 50% 50%,rgba(4,7,13,.15) 25%,rgba(2,4,9,.88) 100%),linear-gradient(to top,rgba(3,6,12,.9),rgba(3,6,12,0) 38%),linear-gradient(to bottom,rgba(3,6,12,.75),rgba(3,6,12,0) 28%)}
#pf .sweep{position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(105deg,transparent 42%,rgba(127,210,255,.10) 50%,transparent 58%) -120% 0/260% 100% no-repeat;animation:pfSweep 9s ease-in-out 1.2s infinite}
@keyframes pfSweep{0%,55%{background-position:-120% 0}100%{background-position:220% 0}}
#pf .frame b{position:absolute;width:clamp(18px,2.4vw,34px);height:clamp(18px,2.4vw,34px);border:0 solid rgba(200,222,255,.4)}
#pf .frame b:nth-child(1){top:14px;left:14px;border-top-width:1.5px;border-left-width:1.5px}#pf .frame b:nth-child(2){top:14px;right:14px;border-top-width:1.5px;border-right-width:1.5px}
#pf .frame b:nth-child(3){bottom:14px;left:14px;border-bottom-width:1.5px;border-left-width:1.5px}#pf .frame b:nth-child(4){bottom:14px;right:14px;border-bottom-width:1.5px;border-right-width:1.5px}
#pf .main{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(12px,2.4vh,24px);padding:max(18px,env(safe-area-inset-top)) 18px max(22px,env(safe-area-inset-bottom));overflow-y:auto}
#pf .kick{font:600 11px var(--f-label,'Chakra Petch',sans-serif);letter-spacing:.55em;color:var(--blue2);text-transform:uppercase;text-align:center;padding-left:.55em}
#pf h1{margin:0;text-align:center;font:600 clamp(40px,7.4vw,92px)/.88 var(--f-display,'Teko',sans-serif);letter-spacing:.1em;text-transform:uppercase;
  background:linear-gradient(180deg,#fff 0%,#dfe8f6 42%,#8d9db4 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 22px rgba(47,140,255,.45))}
#pf h1 em{font-style:normal;background:linear-gradient(180deg,#fff2c9 0%,var(--amber) 38%,var(--orange) 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 18px rgba(255,138,28,.55))}
#pf .line{width:min(420px,70vw);height:2px;background:linear-gradient(90deg,transparent,var(--blue2),var(--orange),transparent);opacity:.85}
#pf .field{position:relative;isolation:isolate;display:flex;align-items:stretch;width:min(560px,100%);height:64px}
#pf .field::before{content:'';position:absolute;inset:0;z-index:-1;transform:skewX(var(--skew));border-radius:3px;background:linear-gradient(180deg,rgba(28,40,60,.86),rgba(7,11,20,.92));border:1px solid rgba(165,195,235,.3);box-shadow:inset 3px 0 0 rgba(47,140,255,.7),inset 0 1px 0 rgba(255,255,255,.1),0 10px 30px rgba(0,0,0,.55);transition:border-color .25s,box-shadow .25s}
#pf .field:focus-within::before{border-color:rgba(127,210,255,.85);box-shadow:inset 3px 0 0 var(--blue2),0 0 0 1px rgba(47,140,255,.3),0 0 34px rgba(47,140,255,.55),0 10px 30px rgba(0,0,0,.55)}
#pf input{flex:1;min-width:0;background:none;border:0;outline:0;color:#fff;padding:0 22px;text-align:center;font:600 28px var(--f-display,'Teko',sans-serif);letter-spacing:.14em;text-transform:uppercase;caret-color:var(--orange)}
#pf input::placeholder{color:rgba(157,178,200,.5);letter-spacing:.2em}
#pf .dado{flex:none;width:64px;border:0;background:none;color:var(--blue2);cursor:pointer;display:grid;place-items:center;transition:color .2s,transform .3s}
#pf .dado:hover,#pf .dado:focus-visible{color:#fff;transform:rotate(90deg) scale(1.1);outline:0}#pf .dado svg{width:30px;height:30px}
#pf .est{min-height:24px;font:500 13px var(--f-label,'Chakra Petch',sans-serif);letter-spacing:.2em;text-transform:uppercase;color:rgba(157,178,200,.8);text-align:center;transition:color .3s}
#pf .est.hay{color:var(--amber)}#pf .est.nuevo{color:var(--blue2)}
#pf .rec{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:560px;min-height:0}
#pf .rec button{font:500 12.5px var(--f-label,'Chakra Petch',sans-serif);letter-spacing:.12em;text-transform:uppercase;color:#cfe0f5;background:rgba(20,32,52,.7);border:1px solid rgba(165,195,235,.28);border-radius:2px;padding:7px 14px;cursor:pointer;transform:skewX(var(--skew));transition:all .2s}
#pf .rec button span{display:inline-block;transform:skewX(14deg)}#pf .rec button:hover{border-color:var(--blue2);color:#fff;background:rgba(40,92,170,.55)}
#pf .go{position:relative;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;gap:14px;width:min(560px,100%);height:70px;border:0;background:none;cursor:pointer;color:#1d0c02;font:600 clamp(26px,3.4vw,36px)/1 var(--f-display,'Teko',sans-serif);letter-spacing:.18em;text-transform:uppercase;transition:translate .25s cubic-bezier(.2,.8,.2,1),scale .12s,opacity .3s}
#pf .go span{padding-top:5px}#pf .go svg{width:22px;height:22px;flex:none;transition:transform .25s}
#pf .go::before{content:'';position:absolute;inset:0;z-index:-1;transform:skewX(var(--skew));border-radius:3px;border:1px solid rgba(255,226,180,.85);
  background:linear-gradient(105deg,transparent 38%,rgba(255,255,255,.6) 48%,transparent 58%) -150% 0/250% 100% no-repeat,linear-gradient(180deg,#ffc867 0%,var(--orange) 50%,#e25a0e 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -4px 0 rgba(110,30,0,.32),0 0 0 1px rgba(0,0,0,.35),0 10px 32px rgba(255,110,20,.38),0 0 46px rgba(255,138,28,.2);animation:pfShine 4.8s ease-in-out 2s infinite}
#pf .go::after{content:'';position:absolute;inset:-6px -8px;z-index:-2;transform:skewX(var(--skew));border-radius:4px;border:1px solid rgba(255,170,80,.55);animation:pfPulse 2.6s ease-out 2s infinite;opacity:0}
@keyframes pfShine{0%,62%{background-position:-150% 0,0 0}100%{background-position:250% 0,0 0}}@keyframes pfPulse{0%{opacity:.9;scale:1}70%,100%{opacity:0;scale:1.06 1.22}}
#pf .go:hover:not(:disabled){translate:0 -2px}#pf .go:hover:not(:disabled) svg{transform:translateX(5px)}#pf .go:active:not(:disabled){scale:.97}
#pf .go:disabled{opacity:.4;cursor:not-allowed;filter:saturate(.5)}#pf .go:disabled::before,#pf .go:disabled::after{animation:none}
#pf .nube{position:absolute;right:clamp(20px,3vw,40px);bottom:clamp(18px,3vh,30px);font:500 10.5px var(--f-label,'Chakra Petch',sans-serif);letter-spacing:.2em;text-transform:uppercase;color:rgba(157,178,200,.6)}
#pf .nube i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:8px;background:#8d9db4;vertical-align:1px}#pf .nube.ok i{background:#4aff9a;box-shadow:0 0 8px #4aff9a}#pf .nube.mal i{background:#ff8a4a}
/* entrada cinematográfica */
#pf.on .kick{animation:pfUp .9s cubic-bezier(.2,.8,.2,1) .15s both}#pf.on h1{animation:pfUp 1s cubic-bezier(.2,.8,.2,1) .3s both}#pf.on .line{animation:pfGrow 1s ease .6s both}
#pf.on .field{animation:pfUp .9s cubic-bezier(.2,.8,.2,1) .75s both}#pf.on .est,#pf.on .rec{animation:pfFade 1s ease 1s both}#pf.on .go{animation:pfUp .9s cubic-bezier(.2,.8,.2,1) 1.05s both}#pf.on .nube{animation:pfFade 1s ease 1.4s both}
@keyframes pfUp{from{opacity:0;transform:translateY(26px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}@keyframes pfFade{from{opacity:0}to{opacity:1}}@keyframes pfGrow{from{opacity:0;transform:scaleX(0)}to{opacity:.85;transform:none}}
#pf.on{animation:pfIn .8s ease both}@keyframes pfIn{from{opacity:0}to{opacity:1}}
#pf.fuera{animation:pfOut .7s ease forwards}@keyframes pfOut{0%{opacity:1;filter:none}35%{filter:brightness(1.9)}100%{opacity:0;filter:brightness(2.4) blur(6px)}}
@media (max-width:600px){#pf .field{height:58px}#pf input{font-size:24px;padding:0 10px;letter-spacing:.1em}#pf .dado{width:52px}#pf .go{height:62px;letter-spacing:.1em;font-size:26px;gap:10px}#pf .kick{letter-spacing:.35em}#pf .nube{position:static;margin-top:4px}}
@media (max-height:520px){#pf .main{justify-content:flex-start;gap:8px}#pf h1{font-size:34px}}
@media (prefers-reduced-motion:reduce){#pf *,#pf{animation-duration:.01s!important;animation-delay:0s!important}}
/* ---- consola AAA: el mismo material que la portada y la pausa ---- */
#pf{--u:clamp(.72px,min(.104vh,.06vw),1.4px);--ff:'Saira Condensed','Chakra Petch',sans-serif;--c:calc(var(--u)*12);
  --corte:polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c))}
#pf .main{gap:calc(var(--u)*18)}
#pf .panel{position:relative;flex:none;display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*18);width:min(100%,max(calc(var(--u)*900),340px));padding:calc(var(--u)*40) calc(var(--u)*52) calc(var(--u)*38);--k:calc(var(--u)*38);
  clip-path:polygon(var(--k) 0,100% 0,100% calc(100% - var(--k)),calc(100% - var(--k)) 100%,0 100%,0 var(--k));
  background:linear-gradient(#5fd0ff,#5fd0ff) 100% 0/110px 3px no-repeat,linear-gradient(#5fd0ff,#5fd0ff) 100% 0/3px 48px no-repeat,linear-gradient(#ff8a1c,#ff8a1c) 0 100%/110px 3px no-repeat,linear-gradient(#ff8a1c,#ff8a1c) 0 100%/3px 48px no-repeat,
    repeating-linear-gradient(0deg,rgba(120,190,255,.04) 0 1px,transparent 1px 4px),radial-gradient(ellipse 80% 46% at 50% 0%,rgba(47,140,255,.24),transparent 70%),linear-gradient(180deg,rgba(15,27,50,.86),rgba(5,10,21,.9))}
#pf.on .panel{animation:pfFade .8s ease .1s both}
#pf .kick{font:italic 800 max(calc(var(--u)*17),11px) var(--ff);color:#6fd0ff}
#pf h1{font:italic 900 max(calc(var(--u)*92),38px)/1 var(--ff);letter-spacing:.05em;padding:0 .14em .04em;background:linear-gradient(180deg,#fff 30%,#c4d5ee 55%,#7f97bd 100%);-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 4px 0 #0d2850) drop-shadow(0 0 22px rgba(70,165,255,.65))}
#pf h1 em{padding:0 .07em;margin:0 -.07em;background:linear-gradient(180deg,#fff2c9 10%,#ffc04a 48%,#ff7a0c 100%);-webkit-background-clip:text;background-clip:text;filter:none}
#pf .line{width:100%;flex:none;opacity:1;background:linear-gradient(90deg,transparent,#2f8cff 30%,#cdeeff 50%,#ff8a1c 72%,transparent)}
#pf .field{flex:none;width:100%;height:max(calc(var(--u)*76),54px);filter:drop-shadow(0 8px 10px rgba(0,0,0,.55));transition:filter .25s}
#pf .field:focus-within{filter:drop-shadow(0 0 14px rgba(70,165,255,.85))}
#pf .field::before,#pf .field:focus-within::before{transform:none;border:0;border-radius:0;box-shadow:none;clip-path:var(--corte);background:linear-gradient(168deg,#e8f2ff,#7d93b4 18%,#2a3852 50%,#15488f 80%,#58c2ff)}
#pf .field::after{content:'';position:absolute;inset:2px;z-index:-1;clip-path:var(--corte);background:linear-gradient(180deg,#050a14,#0d1a31);box-shadow:inset 0 -14px 20px -14px rgba(47,140,255,.9)}
#pf input{font:italic 800 max(calc(var(--u)*36),22px) var(--ff)}
#pf .est{flex:none;font:italic 700 max(calc(var(--u)*17),12px) var(--ff)}
#pf .rec{gap:10px}#pf .rec:empty{display:none}
#pf .rec button,#pf .rec button:hover{transform:none;border:0;border-radius:0;font:italic 800 max(calc(var(--u)*18),13px) var(--ff);padding:8px 20px;--c:8px;clip-path:var(--corte);background:linear-gradient(180deg,#2a3b5a,#0b1322 55%,#0f1d38);box-shadow:inset 0 0 0 1.5px rgba(140,180,235,.45),inset 0 -2px 0 #2f8cff}
#pf .rec button:hover,#pf .rec button:focus-visible{filter:brightness(1.6)}#pf .rec button span{transform:none}
#pf .go{flex:none;width:100%;height:max(calc(var(--u)*86),58px);gap:calc(var(--u)*18);--c:calc(var(--u)*24);color:#fff;font:italic 900 max(calc(var(--u)*44),25px)/1 var(--ff);letter-spacing:.16em;text-shadow:0 2px 0 #a63a00,0 4px 0 #6e2400;
  filter:drop-shadow(0 5px 0 #5c1f00) drop-shadow(0 0 18px rgba(255,124,18,.55)) drop-shadow(0 10px 12px rgba(0,0,0,.6))}
#pf .go span{padding:0}#pf .go svg{width:.55em;height:.55em;filter:drop-shadow(0 3px 0 #8a2c00)}
#pf .go::before{transform:none;border:0;border-radius:0;box-shadow:none;animation:none;z-index:-2;clip-path:var(--corte);background:linear-gradient(170deg,#fff,#c9d6ea 12%,#ffd66a 26%,#9c4508 55%,#ffb13a 82%,#fff1c4)}
#pf .go::after{content:'';position:absolute;inset:calc(var(--u)*4);z-index:-1;transform:none;border:0;border-radius:0;opacity:1;scale:1;clip-path:var(--corte);
  background:linear-gradient(105deg,transparent 39%,rgba(255,255,255,.72) 48%,transparent 57%) -150% 0/250% 100% no-repeat,linear-gradient(180deg,rgba(255,255,255,.65) 0 2px,transparent 2px),radial-gradient(ellipse 60% 70% at 50% 108%,rgba(255,236,150,.75),transparent 70%),linear-gradient(180deg,#ffc44a,#ff9416 46%,#e86300 52%,#ff8610 88%,#c44d00);
  box-shadow:inset 0 -5px 0 rgba(110,32,0,.5);animation:pfForja 4.6s ease-in-out 2s infinite}
@keyframes pfForja{0%,60%{background-position:-150% 0,0 0,0 0,0 0}100%{background-position:250% 0,0 0,0 0,0 0}}
#pf .go:hover:not(:disabled){translate:0 -3px;filter:drop-shadow(0 6px 0 #5c1f00) drop-shadow(0 0 30px rgba(255,150,40,.95))}
#pf .go:disabled{filter:saturate(.45) drop-shadow(0 4px 0 #3a1a08)}
#pf .nube{font:italic 700 max(calc(var(--u)*14),10.5px) var(--ff)}
#pf .frame b{border-color:rgba(127,210,255,.55)}
#pf .dado svg{width:max(calc(var(--u)*30),24px);height:max(calc(var(--u)*30),24px)}
@media (max-width:600px){#pf{--u:.68px}#pf .panel{padding:24px 18px 22px;gap:14px}#pf .go{letter-spacing:.08em;font-size:24px}#pf input{font-size:23px}#pf .kick{letter-spacing:.2em}}
@media (max-height:520px) and (orientation:landscape){#pf{--u:.6px}#pf .main{justify-content:center;gap:4px;padding-top:6px;padding-bottom:6px}#pf .panel{gap:6px;padding:10px 26px 14px;width:min(92vw,560px)}#pf h1{font-size:30px}#pf h1 br{display:none}#pf h1 em{margin-left:.25em}#pf .line{display:none}#pf .field{height:42px}#pf input{font-size:20px}#pf .go{height:46px;font-size:23px}#pf .est{min-height:16px}#pf .rec button{padding:5px 14px}#pf .nube{display:none}}
@media (prefers-reduced-motion:reduce){#pf .go::after{animation:none}}
#pfchip{position:fixed;left:10px;top:max(10px,env(safe-area-inset-top));z-index:60;display:none;padding:7px 14px;font:600 12.5px var(--f-label,'Chakra Petch',sans-serif);letter-spacing:.12em;text-transform:uppercase;color:#dfe8f6;background:rgba(8,16,28,.74);border:1px solid rgba(165,195,235,.3);border-left:3px solid #2f8cff;cursor:pointer;backdrop-filter:blur(4px);max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pfchip:hover{border-color:#7fd2ff;color:#fff}
`;
const ICO_DADO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 2.5 3.5 7.5v9l8.5 5 8.5-5v-9z"/><path d="M3.5 7.5 12 12.5l8.5-5M12 12.5v9.5"/><circle cx="12" cy="7.4" r=".9" fill="currentColor"/><circle cx="8" cy="15" r=".9" fill="currentColor"/><circle cx="16" cy="15" r=".9" fill="currentColor"/></svg>';
const ICO_GO = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3.5v17l14-8.5z"/></svg>';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let root = null, anim = 0, busqueda = 0, ultimaClave = '', nubeInfo = {}, enviando = false;
const q = (s) => root.querySelector(s);

function montar() {
  if (root) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  root = document.createElement('div'); root.id = 'pf'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Identificación del jugador');
  root.innerHTML = `<div class="bg"></div><canvas class="fx"></canvas><div class="grade"></div><div class="sweep"></div><div class="frame"><b></b><b></b><b></b><b></b></div>
  <div class="main"><div class="panel"><div class="kick">CATAC 7 · Guardianes elementales</div><h1>¿Cómo te llamas,<br><em>guardián</em>?</h1><div class="line"></div>
  <div class="field"><input id="pf-nom" maxlength="24" placeholder="TU NOMBRE" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="go" aria-label="Nombre de jugador"><button class="dado" type="button" title="Nombre aleatorio" aria-label="Nombre aleatorio">${ICO_DADO}</button></div>
  <div class="est" id="pf-est" aria-live="polite"></div><div class="rec" id="pf-rec"></div>
  <button class="go" id="pf-go" type="button" disabled>${ICO_GO}<span>Comenzar aventura</span></button></div><div class="nube" id="pf-nube"><i></i><b>Nube</b></div></div>`;
  document.body.appendChild(root);
  const inp = q('#pf-nom');
  inp.addEventListener('input', alEscribir);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); comenzar(); } });
  q('.dado').onclick = () => { inp.value = nombreAleatorio(); alEscribir(); inp.focus(); };
  q('#pf-go').onclick = comenzar;
}

// partículas de ascuas y chispas azules (muy ligeras; solo corren mientras la pantalla está a la vista)
function ascuas() {
  const cv = q('.fx'), cx = cv.getContext('2d'); let W = 0, H = 0, P = [];
  const ajustar = () => { const d = Math.min(devicePixelRatio || 1, 1.5); W = cv.width = innerWidth * d; H = cv.height = innerHeight * d; };
  ajustar(); addEventListener('resize', ajustar);
  const n = innerWidth < 700 ? 38 : 80;
  const nueva = (ini) => ({ x: Math.random() * W, y: ini ? Math.random() * H : H + 10, r: (0.6 + Math.random() * 2.2) * (W / 1400 + 0.6), v: 18 + Math.random() * 46, dx: (Math.random() - 0.5) * 14, f: Math.random() * 6, az: Math.random() < 0.3 });
  for (let i = 0; i < n; i++) P.push(nueva(true));
  let t0 = performance.now();
  const paso = (t) => {
    if (!root.classList.contains('on')) { anim = 0; return; }
    const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; cx.clearRect(0, 0, W, H);
    for (const p of P) {
      p.y -= p.v * dt * (H / 800); p.x += (p.dx + Math.sin(t / 900 + p.f) * 10) * dt; if (p.y < -10) Object.assign(p, nueva(false));
      const a = Math.max(0, Math.min(1, p.y / H * 1.4)) * 0.8, c = p.az ? '127,210,255' : '255,160,60';
      const g = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(1, `rgba(${c},0)`);
      cx.fillStyle = g; cx.beginPath(); cx.arc(p.x, p.y, p.r * 4, 0, 6.3); cx.fill();
    }
    anim = requestAnimationFrame(paso);
  };
  if (!anim) anim = requestAnimationFrame(paso);
}

function resumenTxt(rs) { return rs && rs.completed !== undefined ? `Mundos ${rs.completed || 0}/9${rs.score ? ' · ' + rs.score + ' pts' : ''}` : ''; }
function pintarEstado(clave, nombre) {
  const e = q('#pf-est'), go = q('#pf-go');
  if (!clave) { e.className = 'est'; e.textContent = nombre ? 'Usa al menos 2 letras o números' : ''; go.disabled = true; return; }
  go.disabled = false;
  const loc = Perfiles.get(clave);
  if (loc) { e.className = 'est hay'; e.textContent = `✦ Partida encontrada · ${resumenTxt(loc.resumen) || 'continuarás donde lo dejaste'}`; return; }
  const n = nubeInfo[clave];
  if (n === undefined) { e.className = 'est'; e.textContent = 'Buscando…'; return; }
  if (n && n.datos) { const d = n.datos.d || n.datos; e.className = 'est hay'; e.textContent = `☁ Partida encontrada en la nube · ${resumenTxt({ completed: d.completed, score: d.score }) || 'recuperarás tu progreso'}`; return; }
  e.className = 'est nuevo'; e.textContent = n === null ? '✦ Nueva aventura' : '✦ Sin conexión · aventura nueva en este equipo';
}
function alEscribir() {
  const v = q('#pf-nom').value, clave = normalizar(v); ultimaClave = clave;
  pintarEstado(clave, v.trim());
  clearTimeout(busqueda);
  if (clave && !Perfiles.get(clave) && nubeInfo[clave] === undefined) {
    busqueda = setTimeout(async () => {
      try { nubeInfo[clave] = await Nube.entrar(clave, 6000); } catch (e) { nubeInfo[clave] = false; }
      if (ultimaClave === clave) pintarEstado(clave, v.trim());
    }, 450);
  }
}
function pintarRecientes() {
  const L = Perfiles.lista().sort((a, b) => (b.ultimo || 0) - (a.ultimo || 0)).slice(0, 4), box = q('#pf-rec'); box.innerHTML = '';
  for (const p of L) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${esc(p.nombre)}</span>`; b.onclick = () => { q('#pf-nom').value = p.nombre; alEscribir(); }; box.appendChild(b); }
}
function estadoNube() {
  const el = q('#pf-nube'); const ok = NubeEstado.estado === 'ok', mal = NubeEstado.estado === 'sin_red';
  Nube.estado().then((e) => { el.className = 'nube ' + (e === 'ok' ? 'ok' : 'mal'); el.querySelector('b').textContent = e === 'ok' ? 'Nube conectada' : e === 'sin_sql' ? 'Nube sin preparar' : 'Sin conexión'; });
  el.className = 'nube ' + (ok ? 'ok' : mal ? 'mal' : ''); el.querySelector('b').textContent = 'Nube';
}
function legacyEnv() { // partida local anterior a los jugadores: la adopta el primer nombre que se cree (no se pierde nada)
  try { const raw = localStorage.getItem('gs_save_v2'); if (!raw) return null; const o = JSON.parse(raw); const d = o && o.d ? o.d : o; if (d && (d.completed > 0 || d.score > 0)) return o && o.d ? o : { f: 3, t: Date.now(), d }; } catch (e) { /* ok */ }
  return null;
}

async function comenzar() {
  if (enviando) return;
  const nombre = limpiarNombre(q('#pf-nom').value), clave = normalizar(nombre);
  if (!clave) return;
  enviando = true; const go = q('#pf-go'); go.disabled = true; q('#pf-est').className = 'est'; q('#pf-est').textContent = 'Preparando tu partida…';
  const yaActivo = Perfiles.activoId === clave;
  if (!yaActivo) {
    // ¿existe ya en la nube? Se trae su progreso (si no hay conexión se sigue en local y se sincroniza al volver)
    let nube = nubeInfo[clave];
    if (!Perfiles.get(clave) && (nube === undefined || nube === false)) { try { nube = await Nube.entrar(clave, 6000); } catch (e) { nube = false; } }
    const local = Perfiles.get(clave);
    let nombreFinal = local ? local.nombre : (nube && nube.nombre) || nombre;
    if (!local) {
      const primero = !Perfiles.lista().length;
      let env = nube && nube.datos && (nube.datos.d || nube.datos.completed !== undefined) ? (nube.datos.d ? nube.datos : { f: 3, t: 0, d: nube.datos }) : null;
      if (!env && primero && nube !== false) env = legacyEnv(); // el primer jugador hereda la partida que ya había en este equipo
      if (!env && primero && nube === false) env = legacyEnv();
      if (env) { try { localStorage.setItem(Perfiles.claveSave(clave), JSON.stringify(env)); } catch (e) { /* ok */ } }
      if (nube === null) Nube.guardar(clave, nombreFinal, {}).catch(() => {}); // nombre nuevo: se reserva en la nube
    }
    Perfiles.registrar(clave, nombreFinal);
    Perfiles.activar(clave, nombreFinal);
    try { sessionStorage.setItem('gs_intro_hecho', '1'); } catch (e) { /* ok */ } // al recargar no se repite la intro
    root.classList.add('fuera'); setTimeout(() => location.reload(), 650);
    return;
  }
  Perfiles.activar(clave, Perfiles.get(clave) ? Perfiles.get(clave).nombre : nombre);
  cerrar();
}
function cerrar() {
  root.classList.add('fuera');
  setTimeout(() => { root.classList.remove('on', 'fuera'); enviando = false; Perfiles.marcarElegido(); chip(); }, 650);
}

let chipEl = null;
function chip() {
  if (!chipEl) {
    chipEl = document.createElement('button'); chipEl.id = 'pfchip'; chipEl.type = 'button'; chipEl.title = 'Cambiar de jugador'; chipEl.onclick = () => mostrarPerfiles(); document.body.appendChild(chipEl);
    setInterval(() => { const t = document.getElementById('title'); const vis = t && t.classList.contains('show') && !(root && root.classList.contains('on')); chipEl.style.display = vis ? 'block' : 'none'; refrescarChip(); }, 600);
  }
  refrescarChip();
}
function refrescarChip() {
  if (!chipEl) return; const p = Perfiles.activo;
  const ic = !p ? '' : NubeEstado.estado === 'ok' ? ' ☁' : NubeEstado.estado === 'subiendo' ? ' ⏳' : NubeEstado.estado === 'sin_red' ? ' ✕' : '';
  chipEl.textContent = p ? `👤 ${p.nombre}${ic}` : '👤 Jugador';
}
export function mostrarPerfiles() {
  montar(); enviando = false; nubeInfo = {};
  const inp = q('#pf-nom'); inp.value = (Perfiles.activo && Perfiles.activo.nombre) || Perfiles.ultimoNombre || '';
  q('#pf-go').disabled = true; pintarRecientes(); alEscribir(); estadoNube();
  root.classList.remove('fuera'); root.classList.add('on'); ascuas();
  if (matchMedia('(hover:hover)').matches) setTimeout(() => { inp.focus(); inp.select(); }, 1300); // en móvil no se abre el teclado solo
}
// La pantalla se pide DESPUÉS de la intro (o al abrir, si la intro no se reproduce). Si ya se eligió jugador en esta sesión no vuelve a salir.
export function pedirPerfil() { montar(); chip(); if (!Perfiles.elegidoEnEstaSesion) mostrarPerfiles(); }
export function iniciarPerfiles({ introPrevista }) { montar(); chip(); if (!introPrevista) pedirPerfil(); }
