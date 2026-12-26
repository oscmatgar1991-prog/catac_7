// FÉNIX OSCURO: magma que late en las plumas claras, un filo térmico en el contorno y brasas que suben.
// Todo va colgado del propio modelo, así que se ve igual en Camp Fire y en la Estación Nexus. Sin mallas transparentes.
import * as THREE from 'three';

const tiempo = { value: 0 }, alto = { value: 900 };
const tam = new THREE.Vector2();

function calentar(mat) {
  if (mat.userData.fenix) return;
  mat.userData.fenix = true;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFenix = tiempo;
    s.fragmentShader = 'uniform float uFenix;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float calor = smoothstep(0.1, 0.5, diffuseColor.g) * smoothstep(0.35, 0.8, diffuseColor.r); // amarillos y naranjas
        float late = 0.7 + 0.3 * sin(uFenix * 2.3 + vViewPosition.y * 7.0 + vViewPosition.x * 5.0);
        float filo = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * calor * late * 0.85 + vec3(1.0, 0.2, 0.02) * filo * 0.28;
      }`);
  };
  mat.customProgramCacheKey = () => 'fenix-magma';
  mat.needsUpdate = true;
}

let geo = null, matBrasa = null;
function brasas(caja) {
  if (!geo) {
    const N = 80, p = new Float32Array(N * 3), s = new Float32Array(N * 2);
    const t = caja.getSize(new THREE.Vector3()), c = caja.getCenter(new THREE.Vector3());
    for (let i = 0; i < N; i++) { // más densas junto al cuerpo que en las puntas de las alas
      const u = Math.random() * 2 - 1;
      p.set([c.x + u * Math.abs(u) * t.x * 0.45, caja.min.y + Math.random() * t.y * 0.75, c.z + (Math.random() - 0.5) * t.z * 1.4], i * 3);
      s.set([Math.random(), Math.random()], i * 2);
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('semilla', new THREE.BufferAttribute(s, 2));
    matBrasa = new THREE.ShaderMaterial({
      uniforms: { uT: tiempo, uAlto: alto, uMedida: { value: t.y } },
      vertexShader: `attribute vec2 semilla; uniform float uT, uAlto, uMedida; varying float vVida; varying float vTono;
        void main() {
          float v = fract(uT * (0.22 + semilla.x * 0.3) + semilla.y);
          vec3 p = position; p.y += v * uMedida * 0.3; p.x += sin(uT * 1.7 + semilla.x * 30.0) * uMedida * 0.02 * v;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
          float escala = length(modelMatrix[0].xyz);
          gl_PointSize = uMedida * escala * (0.008 + 0.012 * semilla.x) * projectionMatrix[1][1] * uAlto * 0.5 / -mv.z;
          vVida = sin(v * 3.14159); vTono = semilla.y;
        }`,
      fragmentShader: `varying float vVida; varying float vTono;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard;
          gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.75, 0.25), vTono), (1.0 - d * d) * vVida);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
  }
  const pts = new THREE.Points(geo, matBrasa);
  pts.frustumCulled = false; pts.name = 'brasas_fenix';
  pts.onBeforeRender = (r) => { tiempo.value = performance.now() / 1000; alto.value = r.getDrawingBufferSize(tam).y; };
  return pts;
}

export function encenderFenix(raiz) {
  if (raiz.getObjectByName('brasas_fenix')) return;
  raiz.updateMatrixWorld(true);
  const caja = new THREE.Box3().setFromObject(raiz).applyMatrix4(raiz.matrixWorld.clone().invert());
  raiz.traverse((o) => { if (o.isMesh) [].concat(o.material).forEach(calentar); });
  raiz.add(brasas(caja));
}
