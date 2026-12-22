/* RETRATO DE EMRA: una foto de su propio modelo 3D (sin rediseñar nada), hecha una sola vez. */
import * as THREE from 'three';

let url = null, intentado = false;

function fotografiar(game, x) {
  const R = game.renderer, root = x.model && x.model.root;
  if (!R || !root) return null;
  const n = 128, rt = new THREE.WebGLRenderTarget(n, n, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const escena = new THREE.Scene();
  escena.add(new THREE.HemisphereLight(0xffffff, 0x6a5a8a, 2.4));
  const luz = new THREE.DirectionalLight(0xffffff, 1.6); luz.position.set(0.5, 1, 2); escena.add(luz);
  const padre = root.parent, pos = root.position.clone(), rot = root.rotation.clone(), vis = root.visible;
  escena.add(root); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.visible = true;
  root.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(root), t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  const alto = Math.max(t.y * 0.62, 0.05);                       // cara y hombros
  cam.position.set(c.x, caja.max.y - alto * 0.5, caja.max.z + alto * 2.1);
  cam.lookAt(c.x, caja.max.y - alto * 0.52, c.z);
  const antes = R.getRenderTarget(), col = new THREE.Color(), a = R.getClearAlpha(); R.getClearColor(col);
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(escena, cam);
  const px = new Uint8Array(n * n * 4); R.readRenderTargetPixels(rt, 0, 0, n, n, px);
  R.setRenderTarget(antes); R.setClearColor(col, a);
  if (padre) padre.add(root); else escena.remove(root);
  root.position.copy(pos); root.rotation.copy(rot); root.visible = vis;
  rt.dispose();
  const lienzo = document.createElement('canvas'); lienzo.width = lienzo.height = n;
  const ctx = lienzo.getContext('2d'), img = ctx.createImageData(n, n);
  for (let y = 0; y < n; y++) img.data.set(px.subarray((n - 1 - y) * n * 4, (n - y) * n * 4), y * n * 4); // la GPU entrega la imagen al revés
  ctx.putImageData(img, 0, 0);
  return lienzo.toDataURL('image/png');
}

export function retratoDe(game, x, cara) {
  if (!url && !intentado && x.model) { intentado = true; try { url = fotografiar(game, x); } catch (e) { url = null; } }
  if (url && cara && !cara.classList.contains('foto')) { cara.textContent = ''; cara.style.backgroundImage = `url(${url})`; cara.classList.add('foto'); }
}
