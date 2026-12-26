/* Nombre del héroe como logotipo (ficha de selección y presentación en partida). Los materiales y la entrada de
   cada uno están en style.css («NOMBRE DEL HÉROE»). Las partículas se ven solo durante la entrada. */
export function pintaNombre(el, heroId, name) {
  let chispas = '';
  for (let i = 0; i < 14; i++) { // reparto fijo (sin azar): a lo largo de las letras, saliendo según cada elemento
    const l = ((i * 37) % 100), t = 25 + ((i * 53) % 60), s = i % 2 ? 1 : -1;
    const [dx, dy, r] = heroId === 'kairo' || heroId === 'nilo' ? [s * 0.1, -0.5 - (i % 3) * 0.15, 0]
      : heroId === 'ambar' || heroId === 'halley' ? [0.7 + (i % 3) * 0.25, s * 0.06, 0]
        : heroId === 'kyra' ? [s * 0.15, 0.4 + (i % 3) * 0.12, 90] : [s * 0.35, ((i % 5) - 2) * 0.2, s * 120];
    chispas += `<i style="--l:${l}%;--t:${t}%;--dx:${dx}em;--dy:${dy}em;--r:${r}deg;--d:${(l / 100 * 0.45).toFixed(2)}s"></i>`;
  }
  el.classList.add('hlogo');
  el.dataset.hero = heroId;
  el.innerHTML = `<b class="hl-t" data-t="${name}">${name}</b><span class="hl-fx" aria-hidden="true">${chispas}</span>`;
  el.classList.remove('entra'); void el.offsetWidth; el.classList.add('entra'); // vuelve a lanzar la entrada al cambiar de héroe
  ajustaNombre(el);
}

// en la ficha, un nombre largo reduce su cuerpo de letra hasta caber en el panel
export function ajustaNombre(el) {
  el.style.fontSize = '';
  const caja = el.closest('.hs-info');
  if (!caja || !el.offsetWidth) return;
  const cs = getComputedStyle(caja), libre = caja.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4;
  const ancho = el.firstElementChild.scrollWidth;
  if (ancho > libre) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * libre / ancho) + 'px';
}
