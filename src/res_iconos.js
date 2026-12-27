// Iconos y celebración de las pantallas de victoria (jefe de zona) y de misión completada. Solo presentación.
const svg = (cuerpo, clase = '') => `<svg class="ri ${clase}" viewBox="0 0 24 24" aria-hidden="true">${cuerpo}</svg>`;
const P = (d) => `<path d="${d}"/>`;
export const ICONO = {
  trofeo: svg(P('M7 3h10v2h4v3a5 5 0 0 1-5 5 5 5 0 0 1-3 2.9V19h4v2H7v-2h4v-3.1A5 5 0 0 1 8 13a5 5 0 0 1-5-5V5h4V3zm0 4H5v1a3 3 0 0 0 2 2.8V7zm10 0v3.8A3 3 0 0 0 19 8V7h-2z')),
  estrella: svg(P('M12 2l2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17l-6 3.3 1.3-6.7-5-4.6 6.8-.8z')),
  espadas: svg(P('M3 3h4l11 11 2-2 1.5 1.5-2.5 2.5 3 3-2 2-3-3-2.5 2.5L13 19l2-2L4 6zM21 3h-4l-4.2 4.2 4 4L21 7zM7.2 12.8 4 16l-.5-.5L2 17l3 3-3 3 2 0 3-3 3 3 1.5-1.5-.5-.5 3.2-3.2z')),
  giro: svg(P('M12 3a9 9 0 1 1-9 9h2.5A6.5 6.5 0 1 0 12 5.500V3zm0 6 1 2.2 2.4.3-1.8 1.6.5 2.4L12 14.300 9.900 15.500l.5-2.4-1.8-1.600 2.400-.3z')),
  corazon: svg(P('M12 21S3 15.500 3 9a4.8 4.8 0 0 1 9-2.6A4.800 4.800 0 0 1 21 9c0 6.500-9 12-9 12z')),
  reloj: svg(P('M9 1h6v2H9zM12 4a9 9 0 1 1 0 18 9 9 0 0 1 0-18zm0 2.5a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM11 8h2v5l3.500 2-1 1.700L11 14.200z')),
  regalo: svg(P('M9.500 2C11 2 12 4 12 5c0-1 1-3 2.500-3a2.500 2.500 0 0 1 1.700 4H21v5H3V6h4.800a2.500 2.500 0 0 1 1.7-4zM4 12h7v9H4zm9 0h7v9h-7z')),
  persona: svg('<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0z"/>'),
  huella: svg('<circle cx="6" cy="10" r="2.400"/><circle cx="10" cy="6" r="2.400"/><circle cx="14" cy="6" r="2.400"/><circle cx="18" cy="10" r="2.400"/><path d="M12 11c3 0 6 4 6 7s-3 2.500-6 2.500S6 21 6 18s3-7 6-7z"/>'),
  eco: svg(P('M20 3c0 9-4 14-11 14l-1.500-.1C7 18.500 7 20 7 21H5c0-4 1-7 5-10-4 1.500-5.500 4-6 6-1-2-1-4 0-6 2-5 9-4 16-8z')),
  bombilla: svg(P('M12 2a7 7 0 0 1 4 12.700V17H8v-2.300A7 7 0 0 1 12 2zM8.500 18.500h7V20h-7zm1.500 3h4V23h-4z')),
};
const POR_EMOJI = { '🏆': 'trofeo', '⭐': 'estrella', '⚔️': 'espadas', '💫': 'giro', '❤️': 'corazon', '⏱️': 'reloj' };
export const iconoDe = (emoji) => (POR_EMOJI[emoji] ? ICONO[POR_EMOJI[emoji]] : `<span class="ri-emoji">${emoji}</span>`);

export const estrellaGrande = (on, i) => `<span class="${on ? 'on' : 'off'}" style="animation-delay:${0.35 + i * 0.45}s"><svg viewBox="0 0 100 96" aria-hidden="true">
<path class="s-borde" d="M50 2l13.500 28.500 31.500 4-23 21.500 6 31.500L50 72 22 87.500 28 56 5 34.500l31.500-4z"/>
<path class="s-cara" d="M50 11l10.600 22.800 25 3.100-18.400 16.900 4.800 24.800L50 66.200 28 78.600l4.800-24.800L14.400 36.900l25-3.1z"/>
<path class="s-luz" d="M50 11l10.600 22.800 25 3.100L50 45 14.400 36.900l25-3.100z"/></svg></span>`;

export const particulas = (n) => Array.from({ length: n }, (_, i) => `<i style="--x:${(i * 61.8) % 100}%;--d:${((i * 0.73) % 6).toFixed(2)}s;--t:${5 + ((i * 1.37) % 5)}s;--s:${3 + (i % 4) * 2}px"></i>`).join('');

// contador que sube hasta el valor exacto; si la pestaña no dibuja, el temporizador lo deja en su valor final
export function contar(el, valor, pintar, retraso = 0, dura = 1100) {
  const fin = () => { el.textContent = pintar(valor); };
  if (!(valor > 0)) { fin(); return; }
  el.textContent = pintar(0);
  clearTimeout(el._fin); cancelAnimationFrame(el._raf);
  let t0 = 0;
  const paso = (t) => { if (!t0) t0 = t + retraso; const k = Math.max(0, Math.min(1, (t - t0) / dura)); el.textContent = pintar(Math.round(valor * (1 - (1 - k) ** 3))); if (k < 1) el._raf = requestAnimationFrame(paso); };
  el._raf = requestAnimationFrame(paso);
  el._fin = setTimeout(() => { cancelAnimationFrame(el._raf); fin(); }, retraso + dura + 250);
}
