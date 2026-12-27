import * as THREE from 'three';

/* ======================================================================
   OJOS DE LOS HÉROES: acabado de córnea e iris
   Solo sombreado. La textura, los colores, la forma y el tamaño de los ojos de cada uno son los de siempre:
   · profundidad: el iris se hunde ligeramente al mirarlo de lado (paralaje bajo la córnea)
   · más definición de sus propias fibras (enfoque de la textura, sin cambiar el color medio)
   · anillo exterior algo más oscuro y luz refractada en la parte baja del iris
   · córnea abombada y húmeda: reflejo principal nítido, uno secundario tenue y brillo en el borde
   Centro (x, y) y radio de cada iris, medidos sobre la cara en el espacio del hueso 'head'.
   ====================================================================== */
const IRIS = {
  lira: [{ x: -0.0434, y: 0.041, r: 0.0195, n: [-0.3, 0.02, 0.95] }, { x: 0.059, y: 0.041, r: 0.021, n: [0.1, -0.1, 0.99] }],
  nilo: [{ x: -0.0722, y: 0.0405, r: 0.0238, n: [-0.133, 0.145, 0.981] }, { x: 0.072, y: 0.039, r: 0.0255, n: [0.35, 0.2, 0.91] }],
  jago: [{ x: -0.0432, y: 0.0463, r: 0.0143, n: [-0.2, 0.05, 0.98] }, { x: 0.0314, y: 0.0454, r: 0.0134, n: [0.2, 0.05, 0.98] }],
  kairo: [{ x: -0.0606, y: 0.0396, r: 0.0184, n: [-0.2, 0.05, 0.98] }, { x: 0.0571, y: 0.036, r: 0.0178, n: [0.2, 0.05, 0.98] }],
  halley: [{ x: -0.0342, y: 0.0552, r: 0.0143, n: [-0.2, 0.05, 0.98] }, { x: 0.0644, y: 0.0686, r: 0.0143, n: [0.3, 0.05, 0.95] }],
  ambar: [{ x: -0.0352, y: 0.0374, r: 0.0107, n: [-0.1, 0.08, 0.99] }, { x: 0.0321, y: 0.0366, r: 0.0107, n: [0.1, 0.08, 0.99] }],
  kyra: [{ x: -0.0345, y: 0.0072, r: 0.0111, n: [-0.2, 0.05, 0.98] }, { x: 0.0355, y: 0.0075, r: 0.0111, n: [0.2, 0.05, 0.98] }],
  voya: [{ x: 0.036, y: 0.0752, r: 0.011, n: [0.1, 0.02, 0.99] }, { x: 0.1086, y: 0.0743, r: 0.0095, n: [0.55, 0.02, 0.83] }],
};

export function mejorarOjos(model, id) {
  const datos = IRIS[id];
  if (!datos) return;
  let malla = null;
  model.traverse((o) => { if (o.isSkinnedMesh && !malla && o.skeleton.bones.some((b) => b.name === 'head')) malla = o; });
  if (!malla) return;
  const i = malla.skeleton.bones.findIndex((b) => b.name === 'head');
  // del espacio de la cabeza al de la malla en reposo (el que ve el sombreador en `position`)
  const aCabeza = new THREE.Matrix4().multiplyMatrices(malla.skeleton.boneInverses[i], malla.bindMatrix), aMalla = aCabeza.clone().invert();
  const P = malla.geometry.attributes.position, v = new THREE.Vector3(), cerca = datos.map(() => []);
  for (let k = 0; k < P.count; k++) {
    v.fromBufferAttribute(P, k).applyMatrix4(aCabeza);
    datos.forEach((e, n) => { if (Math.hypot(v.x - e.x, v.y - e.y) < e.r && v.z > 0.02) cerca[n].push(v.z); });
  }
  const C = [], X = [], Y = [], N = [], R = [];
  datos.forEach((e, n) => {
    const z = cerca[n].sort((a, b) => a - b)[Math.floor(cerca[n].length * 0.75)] ?? 0.06;
    const c = new THREE.Vector3(e.x, e.y, z), nn = new THREE.Vector3().fromArray(e.n).normalize();
    const x = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), nn).normalize(), y = new THREE.Vector3().crossVectors(nn, x);
    const enMalla = (d) => d.clone().add(c).applyMatrix4(aMalla).sub(C[n]);
    C.push(c.clone().applyMatrix4(aMalla));
    const ex = enMalla(x.multiplyScalar(e.r));
    R.push(ex.length());
    X.push(ex.normalize()); Y.push(enMalla(y.multiplyScalar(e.r)).normalize()); N.push(enMalla(nn.multiplyScalar(e.r)).normalize());
  });
  const uniforms = { uOjoC: { value: C }, uOjoX: { value: X }, uOjoY: { value: Y }, uOjoN: { value: N }, uOjoR: { value: new THREE.Vector2(R[0], R[1]) } };

  const mat = [].concat(malla.material)[0];
  const antes = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    antes?.call(mat, sh, renderer);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uOjoC[2]; uniform vec3 uOjoX[2]; uniform vec3 uOjoY[2]; uniform vec3 uOjoN[2]; uniform vec2 uOjoR;
        varying vec3 vOjo; varying vec3 vOjoX; varying vec3 vOjoY; varying vec3 vOjoN;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        {
          int k = distance(position, uOjoC[0]) < distance(position, uOjoC[1]) ? 0 : 1;
          vec3 d = position - uOjoC[k];
          vOjo = vec3(dot(d, uOjoX[k]), dot(d, uOjoY[k]), dot(d, uOjoN[k])) / (k == 0 ? uOjoR.x : uOjoR.y);
          mat3 giro = mat3(1.0);
          #ifdef USE_SKINNING
            giro = mat3(skinMatrix);
          #endif
          vOjoX = normalMatrix * (giro * uOjoX[k]); vOjoY = normalMatrix * (giro * uOjoY[k]); vOjoN = normalMatrix * (giro * uOjoN[k]);
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vOjo; varying vec3 vOjoX; varying vec3 vOjoY; varying vec3 vOjoN;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ojoR = length(vOjo.xy), ojoZ = 1.0 - smoothstep(1.2, 1.8, abs(vOjo.z));
        float ojoIris = (1.0 - smoothstep(0.86, 1.08, ojoR)) * ojoZ;
        float ojoCornea = (1.0 - smoothstep(0.95, 1.25, ojoR)) * ojoZ;
        #ifdef USE_MAP
          if (ojoIris > 0.0) {
            // paralaje: cuánto se mueve la textura al mirar «a través» de la córnea
            vec3 p1 = dFdx(-vViewPosition), p2 = dFdy(-vViewPosition); vec2 t1 = dFdx(vMapUv), t2 = dFdy(vMapUv);
            float g11 = dot(p1, p1), g12 = dot(p1, p2), g22 = dot(p2, p2), det = max(g11 * g22 - g12 * g12, 1e-20);
            vec3 V = normalize(vViewPosition), n = normalize(vOjoN);
            vec3 lado = V - n * dot(V, n);
            float radio = sqrt(g11 + g22) / max(length(fwidth(vOjo.xy)), 1e-5); // radio del iris en unidades de vista
            vec3 mover = -lado * radio * 0.22 * max(0.0, 1.0 - ojoR * ojoR);
            vec2 s = vec2(g22 * dot(mover, p1) - g12 * dot(mover, p2), g11 * dot(mover, p2) - g12 * dot(mover, p1)) / det;
            vec2 uv = vMapUv + clamp(t1 * s.x + t2 * s.y, vec2(-0.006), vec2(0.006));
            vec3 base = texture2D(map, uv).rgb;
            vec2 px = 1.3 / vec2(textureSize(map, 0));
            vec3 medio = (texture2D(map, uv + vec2(px.x, 0.0)).rgb + texture2D(map, uv - vec2(px.x, 0.0)).rgb + texture2D(map, uv + vec2(0.0, px.y)).rgb + texture2D(map, uv - vec2(0.0, px.y)).rgb) * 0.25;
            vec3 fino = max(base + (base - medio) * 0.9, 0.0);
            fino *= 1.0 - 0.28 * smoothstep(0.7, 0.93, ojoR) * (1.0 - smoothstep(0.93, 1.08, ojoR));          // anillo exterior
            fino *= 1.0 + 0.32 * smoothstep(0.0, -0.65, vOjo.y) * smoothstep(0.3, 0.6, ojoR);                 // luz que atraviesa la córnea
            diffuseColor.rgb = mix(diffuseColor.rgb, fino * diffuse, ojoIris);
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.2, ojoCornea);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 ojoCurva = normalize(vOjoN + (vOjoX * vOjo.x + vOjoY * vOjo.y) * 0.62);
        normal = normalize(mix(normal, ojoCurva, ojoCornea * 0.7));`)
      .replace('#include <opaque_fragment>', `{
          vec3 V = normalize(vViewPosition);
          vec3 rf = reflect(-V, ojoCurva);
          float vivo = pow(max(dot(rf, normalize(vec3(-0.42, 0.52, 0.74))), 0.0), 260.0);
          float suave = pow(max(dot(rf, normalize(vec3(-0.42, 0.52, 0.74))), 0.0), 28.0);
          float eco = pow(max(dot(rf, normalize(vec3(0.46, -0.34, 0.82))), 0.0), 120.0);
          float borde = pow(1.0 - clamp(dot(ojoCurva, V), 0.0, 1.0), 4.0);
          outgoingLight += (vec3(1.0) * (vivo * 0.85 + suave * 0.05) + vec3(0.8, 0.88, 1.0) * (eco * 0.16 + borde * 0.12)) * ojoCornea;
        }
        #include <opaque_fragment>`);
  };
  const clave = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `ojos-${id}|${clave ? clave() : ''}`;
  mat.needsUpdate = true;
}
