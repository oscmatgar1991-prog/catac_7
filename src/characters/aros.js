import * as THREE from 'three';

/* ======================================================================
   PIERCINGS DE LAS OREJAS DE DONA: acabado de joyería
   Solo sombreado: son los mismos aros (misma malla, sitio, forma y azul).
   Se reconocen por dos condiciones a la vez: estar en el borde de las orejas
   (medido en el espacio del hueso 'head') y ser azules en la textura.
   · metal pulido con reflejos nítidos y brillo de borde azulado
   · bordes más definidos (enfoque de su propia textura)
   · sombra de contacto en el pelaje que los toca
   ====================================================================== */
export function mejorarAros(model, id) {
  if (id !== 'lira') return;
  let malla = null;
  model.traverse((o) => { if (o.isSkinnedMesh && !malla && o.skeleton.bones.some((b) => b.name === 'head')) malla = o; });
  if (!malla) return;
  const i = malla.skeleton.bones.findIndex((b) => b.name === 'head');
  const aCabeza = new THREE.Matrix4().multiplyMatrices(malla.skeleton.boneInverses[i], malla.bindMatrix);

  const mat = [].concat(malla.material)[0];
  const antes = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, renderer) => {
    antes?.call(mat, sh, renderer);
    sh.uniforms.uAroM = { value: aCabeza };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform mat4 uAroM; varying vec3 vAro;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vAro = (uAroM * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAro;
        float aroAzul(vec3 c) { return smoothstep(1.25, 1.9, c.b / max(c.r, 0.02)) * smoothstep(0.03, 0.1, c.b); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // zona de las orejas donde cuelgan los aros
        float aroZona = smoothstep(0.085, 0.098, abs(vAro.x)) * smoothstep(0.1, 0.112, vAro.y) * (1.0 - smoothstep(0.215, 0.228, vAro.y));
        float aro = 0.0;
        #ifdef USE_MAP
          if (aroZona > 0.0) {
            vec2 px = 1.3 / vec2(textureSize(map, 0));
            vec3 a = texture2D(map, vMapUv).rgb;
            vec3 b1 = texture2D(map, vMapUv + vec2(px.x, 0.0)).rgb, b2 = texture2D(map, vMapUv - vec2(px.x, 0.0)).rgb;
            vec3 b3 = texture2D(map, vMapUv + vec2(0.0, px.y)).rgb, b4 = texture2D(map, vMapUv - vec2(0.0, px.y)).rgb;
            vec3 medio = (b1 + b2 + b3 + b4) * 0.25;
            aro = aroAzul(a) * aroZona;
            vec3 fino = max(a + (a - medio) * 0.9, 0.0) * diffuse;
            diffuseColor.rgb = mix(diffuseColor.rgb, fino, aro);
            vec2 p2 = px * 3.0;
            float cerca = max(max(aroAzul(texture2D(map, vMapUv + vec2(p2.x, 0.0)).rgb), aroAzul(texture2D(map, vMapUv - vec2(p2.x, 0.0)).rgb)),
                              max(aroAzul(texture2D(map, vMapUv + vec2(0.0, p2.y)).rgb), aroAzul(texture2D(map, vMapUv - vec2(0.0, p2.y)).rgb)));
            diffuseColor.rgb *= 1.0 - 0.3 * cerca * (1.0 - aro) * aroZona;
          }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.22, aro);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.2, aro);`)
      .replace('#include <opaque_fragment>', `if (aro > 0.0) {
          vec3 V = normalize(vViewPosition);
          vec3 rf = reflect(-V, normal);
          float vivo = pow(max(dot(rf, normalize(vec3(-0.42, 0.52, 0.74))), 0.0), 90.0);
          float eco = pow(max(dot(rf, normalize(vec3(0.6, 0.1, 0.79))), 0.0), 40.0);
          float banda = pow(0.5 + 0.5 * sin(rf.y * 7.0 + rf.x * 3.0), 6.0);   // franjas de estudio sobre el metal
          float borde = pow(1.0 - clamp(dot(normal, V), 0.0, 1.0), 3.0);
          outgoingLight = mix(outgoingLight, outgoingLight * clamp(diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(0.3333)), 0.02), 0.0, 1.6), aro * 0.55);  // reflejos teñidos con su propio azul
          outgoingLight += (vec3(0.8, 0.9, 1.0) * vivo * 0.8 + vec3(0.05, 0.4, 1.0) * (eco * 0.22 + borde * 0.14)
            + diffuseColor.rgb * banda * 0.45) * aro;
        }
        #include <opaque_fragment>`);
  };
  const clave = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `aros|${clave ? clave() : ''}`;
  mat.needsUpdate = true;
}
