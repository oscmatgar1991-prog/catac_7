/* RELOJ DEL TIEMPO DETENIDO (Tapetum Lucidum): el mismo reloj en el suelo alrededor de Dona, con acabado de precisión.
   Todo se dibuja en un único sombreador (una sola pieza, material compilado una vez): 60 divisiones, 12 marcas,
   cinco arcos que se apagan segundo a segundo, aguja que salta cada segundo, aguja continua y pulso en cada salto. */
import * as THREE from 'three';

const R = 2.55; // metros (el anterior medía 2,2)
let partes = null;
function crear() {
  const geo = new THREE.PlaneGeometry(R * 2, R * 2); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uT: { value: 0 }, uSec: { value: 5 }, uOp: { value: 0 }, uAbre: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform float uT, uSec, uOp, uAbre; varying vec2 vP;
      const float TAU = 6.2831853;
      float aro(float r, float c, float a){ return 1.0 - smoothstep(a, a + 0.008, abs(r - c)); }
      float marcas(float giro, float n, float ancho, float r){ float d = abs(fract(giro * n + 0.5) - 0.5) / n * TAU * r; return 1.0 - smoothstep(ancho, ancho + 0.008, d); }
      float tramo(float r, float a, float b){ return smoothstep(a - 0.008, a, r) * (1.0 - smoothstep(b, b + 0.008, r)); }
      float aguja(vec2 p, float ang, float largo, float ancho){ vec2 d = vec2(sin(ang), -cos(ang)); float s = clamp(dot(p, d), -0.12, largo); float w = ancho * (1.0 - 0.75 * max(s, 0.0) / largo); return 1.0 - smoothstep(w, w + 0.012, length(p - d * s)); }
      void pinta(inout vec4 o, vec3 c, float a){ a = clamp(a, 0.0, 1.0); o.rgb = mix(o.rgb, c, a); o.a = a + o.a * (1.0 - a); }
      void main(){
        float r = length(vP) / ${R.toFixed(2)};
        if (r > 1.0) discard;
        float giro = fract(atan(vP.x, -vP.y) / TAU);
        vec3 esm = vec3(0.04, 0.95, 0.52), zaf = vec3(0.10, 0.42, 1.0), plata = vec3(0.86, 0.93, 1.0);
        vec3 tono = mix(esm, zaf, 0.5 - 0.5 * cos(giro * TAU));
        float seg = floor(uT), f = uT - seg, latido = exp(-f * 6.0) * step(0.5, uT);
        vec4 o = vec4(0.0);
        pinta(o, vec3(0.01, 0.05, 0.09), tramo(r, 0.56, 0.985) * 0.38);                       // base oscura: se lee sobre nieve y arena
        pinta(o, plata, aro(r, 0.978, 0.007) * 0.95);
        pinta(o, tono, aro(r, 0.945, 0.004) * 0.9);
        pinta(o, plata, marcas(giro, 60.0, 0.008, r * ${R.toFixed(2)}) * tramo(r, 0.885, 0.928) * 0.8);
        pinta(o, mix(plata, tono, 0.35), marcas(giro, 12.0, 0.034, r * ${R.toFixed(2)}) * tramo(r, 0.81, 0.928));
        // cinco arcos = cinco segundos: el que corre se vacía y los pasados quedan apagados
        float k = giro * 5.0, i = floor(k), dentro = fract(k);
        float arco = tramo(r, 0.715, 0.775) * smoothstep(0.012, 0.035, dentro) * (1.0 - smoothstep(0.965, 0.988, dentro));
        float vivo = i > seg ? 1.0 : (i < seg ? 0.0 : step(f, dentro));
        pinta(o, mix(vec3(0.20, 0.30, 0.40), tono + 0.15, vivo), arco * mix(0.35, 0.95, vivo));
        // engranaje de precisión que gira a saltos y otro que se desliza en sentido contrario
        float paso = (seg + smoothstep(0.0, 0.16, f)) / 60.0;
        pinta(o, zaf + 0.15, marcas(giro + paso, 36.0, 0.022, r * ${R.toFixed(2)}) * tramo(r, 0.64, 0.675) * 0.85);
        pinta(o, esm, aro(r, 0.64, 0.004) * 0.8);
        float guion = step(0.45, fract((giro - uT * 0.035) * 24.0));
        pinta(o, plata, aro(r, 0.575, 0.004) * guion * 0.6);
        // reflejo plateado que recorre la esfera y estela de la aguja continua
        float brillo = pow(max(0.0, cos((giro - uT * 0.32) * TAU)), 40.0);
        pinta(o, plata, brillo * tramo(r, 0.93, 0.99) * 0.8);
        float estela = fract(uT * 0.2 - giro);
        pinta(o, tono, (1.0 - smoothstep(0.0, 0.12, estela)) * tramo(r, 0.18, 0.56) * 0.16);
        // agujas: la larga salta una vez por segundo, la fina avanza continua (una vuelta = los 5 s)
        float salto = (seg + clamp(f * 8.0, 0.0, 1.0)) / 12.0 * TAU;
        vec2 p = vP / ${R.toFixed(2)};
        pinta(o, plata, aguja(p, salto, 0.80, 0.022));
        pinta(o, esm + 0.25, aguja(p, uT / 5.0 * TAU, 0.70, 0.008));
        pinta(o, zaf + 0.35, aguja(p, uT * 0.12, 0.45, 0.028) * 0.9);
        pinta(o, plata, (1.0 - smoothstep(0.035, 0.045, r)));
        // pulso: un anillo de luz sale del centro en cada segundo
        pinta(o, tono + 0.2, aro(r, 0.1 + f * 0.9, 0.006) * latido * 1.6 * step(1.0, uT));
        // apertura cinematográfica: se dibuja girando desde las doce
        float abierto = 1.0 - smoothstep(uAbre * 1.08 - 0.08, uAbre * 1.08, giro);
        float filo = exp(-pow((giro - uAbre) * 60.0, 2.0)) * step(uAbre, 0.999);
        o.rgb += plata * filo; o.a = max(o.a * abierto, filo * tramo(r, 0.2, 0.98) * 0.7);
        gl_FragColor = vec4(o.rgb * (1.0 + 0.25 * latido), o.a * uOp);
      }`,
  });
  return { geo, mat };
}

export function relojTiempo(juego, sec) {
  const { geo, mat } = partes || (partes = crear()), u = mat.uniforms, p = juego.player;
  const g = new THREE.Group(), disco = new THREE.Mesh(geo, mat);
  disco.frustumCulled = false; disco.renderOrder = 6; g.add(disco);
  u.uSec.value = sec; u.uT.value = 0; u.uOp.value = 0; u.uAbre.value = 0;
  juego.vfx.add(g, sec, (it) => {
    const t = it.t, entra = Math.min(1, t / 0.55), sale = Math.min(1, Math.max(0, (sec - t) / 0.45));
    const e = 1 - Math.pow(1 - entra, 3);
    g.position.set(p.pos.x, p.floorY(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.07, p.pos.z);
    g.scale.setScalar((0.55 + 0.45 * e) * (0.6 + 0.4 * sale * (2 - sale))); // al terminar se recoge hacia ella
    u.uT.value = t; u.uAbre.value = e; u.uOp.value = sale;
  });
  return g;
}
