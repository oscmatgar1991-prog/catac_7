import * as THREE from 'three';

/* ======================================================================
   IDENTIDAD VISUAL DE LOS BLOBS
   Capas añadidas alrededor de cada Blob: halo, anillo en el suelo, motas, contorno de luz y destello al recogerlo.
   No toca el modelo, sus materiales ni su escala: todo son mallas aparte que se pueden quitar.
   Halo, anillo y motas son una sola llamada de dibujo cada una para todo el mapa y se animan en la GPU.
   ====================================================================== */

// color de la señal en cada mundo: elegido para contrastar con su suelo y sus efectos (no es el color del Blob)
const AURA = {
  campfire: 0x2fd8ff,    // bosque e incendio → cian
  sandstorm: 0x10e6d0,   // arena y Haboob → turquesa
  quake: 0xff3fd0,       // hierba y tierra → magenta
  rockslide: 0x33e4ff,   // roca gris y parda → cian eléctrico
  hurricane: 0xffd21f,   // vegetación y tormenta azul → oro
  flood: 0xffc21a,       // agua y manglar → oro
  fire: 0x45f0ff,        // lava, fuego y ceniza → cian hielo
  ice: 0xc02cff,         // nieve y hielo → violeta intenso
  extreme: 0x8dff2a,     // ciudad morada → verde lima
};

/* Niveles visuales. Hoy todos los Blobs valen lo mismo y usan «comun»; si un día un coleccionable trae
   `tier: 'especial'` o `'legendario'`, se ve distinto sin tocar nada más (no se asigna ninguno al azar). */
export const BLOB_TIERS = { comun: 0, especial: 1, legendario: 2 };
const MOTES = 7;          // motas por Blob (las 3 últimas solo al acercarse o en niveles superiores)
const OUTLINE_MAX = 14;   // contornos a la vez: solo los Blobs cercanos y a la vista

/* flotación suave: la misma fórmula aquí y en los sombreadores */
export const blobBob = (t, ph) => Math.sin(t * 1.7 + ph) * 0.13 + Math.sin(t * 0.83 + ph * 2.3) * 0.035;

const HEAD = /* glsl */`
  uniform float uT; uniform vec3 uPlayer;
  attribute vec3 aCenter; attribute float aFloor; attribute float aPh; attribute float aTier; attribute float aAlive;
  float bob(){ return sin(uT*1.7 + aPh)*0.13 + sin(uT*0.83 + aPh*2.3)*0.035; }
  float cerca(){ return 1.0 - smoothstep(1.5, 7.0, distance(uPlayer.xz, aCenter.xz)); }
  vec4 oculto(){ return vec4(2.0, 2.0, 2.0, 1.0); }
`;

const HALO_VS = HEAD + /* glsl */`
  varying vec2 vP; varying float vN; varying float vA; varying float vTier;
  void main(){
    vec4 mv = viewMatrix * vec4(aCenter + vec3(0.0, bob(), 0.0), 1.0);
    float dist = -mv.z, n = cerca();
    vA = aAlive * (1.0 - smoothstep(75.0, 100.0, dist)); vN = n; vTier = aTier; vP = position.xy * 2.0;
    float s = (1.95 + 0.2*aTier) * (1.0 + 0.1*n + 0.04*sin(uT*2.1 + aPh));
    s = max(s, dist * 0.028);                        // de lejos no se reduce a un punto
    mv.xy += position.xy * s;
    mv.xyz *= 1.0 + 0.32 / max(length(mv.xyz), 0.5); // detrás de la cara del modelo sin hundirse en el suelo
    gl_Position = vA > 0.0 ? projectionMatrix * mv : oculto();
  }`;
const HALO_FS = /* glsl */`
  uniform vec3 uColor; uniform float uT; varying vec2 vP; varying float vN; varying float vA; varying float vTier;
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float aro = exp(-pow((r - 0.56) / 0.17, 2.0));
    float a = (aro * 0.55 + (1.0 - smoothstep(0.2, 1.0, r)) * 0.3) * (1.0 + 0.45*vN + 0.18*vTier);
    vec3 col = mix(uColor, vec3(1.0), aro * 0.28 + 0.15*vN);
    if (vTier > 1.5) a += exp(-pow(abs(sin(atan(vP.y, vP.x)*3.0 + uT)), 2.0) * 30.0) * (1.0 - r) * 0.7;   // legendario: rayos
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.95) * vA);
    #include <colorspace_fragment>
  }`;

const RING_VS = HEAD + /* glsl */`
  varying vec2 vP; varying float vN; varying float vA; varying float vTier; varying float vPh;
  void main(){
    float n = cerca();
    float s = 0.86 * (1.0 + 0.1*aTier) * (1.0 + 0.06*sin(uT*(2.0 + 3.0*n) + aPh) + 0.12*n);
    vec3 p = vec3(aCenter.x + position.x*2.0*s, aFloor + 0.07, aCenter.z - position.y*2.0*s);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vA = aAlive * (1.0 - smoothstep(48.0, 65.0, -mv.z)); vN = n; vTier = aTier; vPh = aPh; vP = position.xy * 2.0;
    mv.xyz *= 1.0 - 0.22 / max(length(mv.xyz), 0.5);  // se dibuja por encima de las irregularidades del suelo
    gl_Position = vA > 0.0 ? projectionMatrix * mv : oculto();
  }`;
const RING_FS = /* glsl */`
  uniform vec3 uColor; uniform float uT; varying vec2 vP; varying float vN; varying float vA; varying float vTier; varying float vPh;
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float ang = atan(vP.y, vP.x);
    float trazos = smoothstep(-0.35, 0.15, sin(ang*3.0 + uT*1.6 + vPh));
    float aro = (1.0 - smoothstep(0.045, 0.085, abs(r - 0.76))) * (0.5 + 0.5*trazos);
    float fino = (1.0 - smoothstep(0.015, 0.04, abs(r - 0.52))) * (0.45 + 0.3*vN);
    if (vTier > 1.5) fino += (1.0 - smoothstep(0.02, 0.05, abs(r - 0.93))) * step(0.0, sin(ang*9.0 - uT*3.0));
    float sombra = (1.0 - smoothstep(0.55, 1.0, r)) * 0.3;          // base oscura: contraste sobre nieve y arena
    float luz = clamp(aro*(0.85 + 0.15*vN) + fino, 0.0, 1.0);
    vec3 col = mix(vec3(0.02, 0.02, 0.05), mix(uColor, vec3(1.0), 0.12 + 0.25*vN), luz / max(luz + sombra*(1.0 - luz), 0.001));
    gl_FragColor = vec4(col, (luz + sombra*(1.0 - luz)) * vA);
    #include <colorspace_fragment>
  }`;

const MOTE_VS = HEAD + /* glsl */`
  attribute float aK; varying vec2 vP; varying float vA;
  void main(){
    float n = cerca();
    float h = fract(aK*0.618 + aPh*0.37), v = fract(uT*(0.16 + 0.1*h) + h*7.0);
    float a = aK*2.4 + aPh + uT*(0.5 + h*0.6);
    float rad = 0.55 + 0.25*h;
    vec3 p = aCenter + vec3(cos(a)*rad, bob() - 0.55 + v*1.25, sin(a)*rad);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    float extra = aK < 4.0 ? 1.0 : max(n, min(aTier, 1.0));          // más motas al acercarse
    float destello = pow(max(0.0, sin(uT*2.3 + aK*4.0 + aPh*3.0)), 12.0);
    vA = aAlive * extra * sin(v*3.14159) * (1.0 - smoothstep(28.0, 42.0, -mv.z));
    vP = position.xy * 2.0;
    mv.xy += position.xy * (0.13 + 0.05*n + 0.16*destello);
    gl_Position = vA > 0.01 ? projectionMatrix * mv : oculto();
  }`;
const MOTE_FS = /* glsl */`
  uniform vec3 uColor; varying vec2 vP; varying float vA;
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float estrella = max(0.0, 1.0 - 14.0*abs(vP.x*vP.y) - r);
    float nucleo = 1.0 - smoothstep(0.0, 0.55, r);
    gl_FragColor = vec4(mix(uColor, vec3(1.0), nucleo), clamp(nucleo + estrella, 0.0, 1.0) * vA);
    #include <colorspace_fragment>
  }`;

/* contorno: casco del propio modelo, algo mayor y por detrás (no cambia su material) */
const LINE_VS = /* glsl */`
  uniform float uW;
  void main(){
    vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position + normalize(normal)*uW, 1.0);
    mv.xyz *= 1.0 + 0.95 / max(length(mv.xyz), 0.5);   // más lejos sin moverse en pantalla: nunca pinta sobre el modelo
    gl_Position = projectionMatrix * mv;
  }`;
const LINE_FS = /* glsl */`
  uniform vec3 uColor;
  void main(){ gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.25), 0.85);
    #include <colorspace_fragment>
  }`;

let FLASH = null;
function flashTex() {
  if (FLASH) return FLASH;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  gr.addColorStop(0.68, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.8, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  FLASH = new THREE.CanvasTexture(c);
  return FLASH;
}

// halo suelto para los Blobs que sueltan los enemigos (blobdrops.js)
export function glowSprite(color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex(), color, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.renderOrder = 4; s.visible = false;
  return s;
}

export class BlobFx {
  // items: los Blobs del mapa ({x,y,z,ph,fi,tier}); batch: su lote instanciado; floorAt(it): altura del suelo
  constructor(levelId, items, batch, floorAt) {
    this.items = items;
    this.batch = batch;
    this.color = new THREE.Color(AURA[levelId] ?? 0x2fd8ff);
    this.group = new THREE.Group();
    this.uni = { uT: { value: 0 }, uPlayer: { value: new THREE.Vector3(0, 0, 1e5) }, uColor: { value: this.color } };
    this.own = [];
    this.alive = [];
    const n = items.length;
    const floors = items.map(floorAt);
    const quad = new THREE.PlaneGeometry(1, 1);
    const layer = (vs, fs, per, order) => {
      const g = new THREE.InstancedBufferGeometry();
      g.index = quad.index; g.setAttribute('position', quad.attributes.position);
      const total = n * per;
      const arr = { aCenter: new Float32Array(total * 3), aFloor: new Float32Array(total), aPh: new Float32Array(total), aTier: new Float32Array(total), aAlive: new Float32Array(total), aK: new Float32Array(total) };
      items.forEach((it, i) => {
        for (let k = 0; k < per; k++) {
          const j = i * per + k;
          arr.aCenter.set([it.x, it.y, it.z], j * 3);
          arr.aFloor[j] = floors[i]; arr.aPh[j] = it.ph; arr.aTier[j] = BLOB_TIERS[it.tier] ?? 0; arr.aAlive[j] = 1; arr.aK[j] = k;
        }
      });
      for (const [name, a] of Object.entries(arr)) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, name === 'aCenter' ? 3 : 1));
      g.instanceCount = total;
      const m = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false });
      const mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.renderOrder = order;
      this.group.add(mesh);
      this.own.push(g, m);
      this.alive.push({ attr: g.attributes.aAlive, per });
    };
    layer(RING_VS, RING_FS, 1, 1);
    layer(HALO_VS, HALO_FS, 1, 2);
    layer(MOTE_VS, MOTE_FS, MOTES, 3);
    // contorno de luz (comparte la geometría del Blob; solo se crea el material)
    const src = batch.parts[0];
    const lm = new THREE.ShaderMaterial({ uniforms: { uColor: this.uni.uColor, uW: { value: 0.14 } }, vertexShader: LINE_VS, fragmentShader: LINE_FS, side: THREE.BackSide, transparent: true });
    this.line = new THREE.InstancedMesh(src.geometry, lm, OUTLINE_MAX);
    this.line.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.line.frustumCulled = false; this.line.count = 0;
    this.group.add(this.line);
    this.own.push(lm);
    // destellos de recogida (reutilizados)
    this.flashes = Array.from({ length: 4 }, () => {
      const m = new THREE.SpriteMaterial({ map: flashTex(), color: this.color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(m); s.visible = false; s.userData.t = 0; s.renderOrder = 4;
      this.group.add(s); this.own.push(m);
      return s;
    });
    this.fi = 0;
    this.frustum = new THREE.Frustum();
    this.pv = new THREE.Matrix4();
    this.m = new THREE.Matrix4();
    this.sphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
  }

  // recogido: se apagan sus capas y salta el destello en su sitio
  take(it, y) {
    const i = this.items.indexOf(it);
    if (i < 0) return;
    for (const L of this.alive) { L.attr.array.fill(0, i * L.per, (i + 1) * L.per); L.attr.needsUpdate = true; }
    const s = this.flashes[this.fi++ % this.flashes.length];
    s.position.set(it.x, y, it.z); s.userData.t = 0.34; s.visible = true;
  }

  // después de colocar el lote en este fotograma
  update(dt, t, player, camera) {
    this.uni.uT.value = t;
    this.uni.uPlayer.value.copy(player);
    for (const s of this.flashes) {
      if (!s.visible) continue;
      s.userData.t -= dt;
      const k = 1 - Math.max(0, s.userData.t) / 0.34;
      s.scale.setScalar(0.9 + k * 2.4);
      s.material.opacity = (1 - k) * (1 - k);
      if (s.userData.t <= 0) s.visible = false;
    }
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.pv);
    const near = [];
    for (const it of this.items) {
      if (it.taken) continue;
      const d = (it.x - camera.position.x) ** 2 + (it.z - camera.position.z) ** 2;
      if (d > 40 * 40) continue;
      this.sphere.center.set(it.x, it.y, it.z);
      if (this.frustum.intersectsSphere(this.sphere)) near.push([d, it.fi]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const c = Math.min(near.length, OUTLINE_MAX);
    for (let k = 0; k < c; k++) { this.batch.parts[0].getMatrixAt(near[k][1], this.m); this.line.setMatrixAt(k, this.m); }
    this.line.count = c;
    this.line.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    for (const o of this.own) o.dispose();
    this.line.dispose();
  }
}
