import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

// versión visible en el menú de pausa: commit (Render lo da en RENDER_GIT_COMMIT) y fecha de publicación
function version() {
  let commit = process.env.RENDER_GIT_COMMIT || '';
  if (!commit) { try { commit = execSync('git rev-parse HEAD').toString().trim(); } catch (e) { commit = 'local'; } }
  const fecha = new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${commit.slice(0, 7)} · ${fecha}`;
}

// Dos páginas: el juego (index.html) y la zona de prueba de escala (escala.html).
export default defineConfig({
  plugins: [{ name: 'version-en-pausa', transformIndexHtml: (html) => html.replace('%VERSION%', version()) }],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        escala: fileURLToPath(new URL('./escala.html', import.meta.url)),
      },
    },
  },
});
