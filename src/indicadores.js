/* INDICADORES DEL MAPA (candado, «!», gota, vehículo, porcentaje de botiquín).
   Van en una capa propia de la cámara: durante la presentación de cine no se dibujan y al entregar el control
   vuelven solos, en su sitio y con su tamaño. No toca la lógica del juego ni su visibilidad habitual. */
export const CAPA_INDICADORES = 2;

export const esIndicador = (o) => o.layers.set(CAPA_INDICADORES);

export const verIndicadores = (camera, si) => (si ? camera.layers.enable(CAPA_INDICADORES) : camera.layers.disable(CAPA_INDICADORES));

// los subtítulos salían a la altura de la cabeza del héroe: durante su presentación van en la banda negra de abajo
export function subtituloEnBanda(dentro) {
  const s = document.getElementById('subtitulo');
  if (!s) return;
  if (dentro && s.dataset.banda !== '1') {
    s.dataset.banda = '1';
    Object.assign(s.style, { top: 'auto', bottom: '1vh', maxWidth: '92vw', width: 'max-content', boxSizing: 'border-box', zIndex: 41 });
  } else if (!dentro && s.dataset.banda === '1') {
    delete s.dataset.banda;
    Object.assign(s.style, { top: '29vh', bottom: '', maxWidth: 'min(560px,70vw)', width: '', boxSizing: '', zIndex: 40 });
  }
}
