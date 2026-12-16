/*
   OJO DEL DESIERTO — sello de arena dorada para apuntar el ataque del Feneco.
   Un solo lienzo que se adapta al suelo (rejilla que copia la altura del terreno) con el núcleo, los anillos que
   giran cada uno a su ritmo y el borde que marca el radio real del impacto, más un haz central y arena orbitando.
   Dos estados: dorado normal mientras se apunta y dorado intensificado (uHot = 1) al confirmar.
*/
import * as THREE from 'three';

const SEG = 22;
const MOTES = 70;

const VS = 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const FS = `uniform float uT; uniform float uHot; uniform float uA; varying vec2 vP;
  float ring(float r, float c, float w){ return smoothstep(w, 0.0, abs(r - c)); }
  float teeth(float a, float n, float spin, float fill){ return step(1.0 - fill, fract((a / 6.2831853 + spin) * n)); }
  void main(){
    float r = length(vP); if (r > 1.0) discard;
    float a = atan(vP.y, vP.x), t = uT * (1.0 + uHot * 2.2);
    float v = ring(r, 0.975, 0.025);                                    // borde: radio del impacto
    v += ring(r, 0.90, 0.018) * teeth(a, 36.0, t * 0.05, 0.55);
    v += ring(r, 0.70, 0.030) * teeth(a, 14.0, -t * 0.09, 0.70);
    v += ring(r, 0.66, 0.008);
    v += ring(r, 0.47, 0.022) * teeth(a, 9.0, t * 0.16, 0.45);
    // ojo central: dos arcos que forman el párpado y la pupila
    float lid = 0.17 * (1.0 - pow(min(1.0, abs(vP.x) / 0.36), 2.0));
    v += smoothstep(0.022, 0.0, abs(abs(vP.y) - lid)) * step(abs(vP.x), 0.36);
    v += smoothstep(0.085, 0.05, r);
    v += 0.5 * smoothstep(0.34, 0.0, r);                                // resplandor del núcleo
    // radios que giran y arena que corre por dentro
    v += 0.22 * ring(r, 0.80, 0.09) * pow(abs(sin(a * 8.0 + t * 1.3)), 12.0);
    float grano = fract(sin(dot(floor(vec2(a * 40.0 + t * 6.0, r * 46.0 - t * 3.0)), vec2(12.9898, 78.233))) * 43758.5453);
    v += 0.28 * step(0.90, grano) * smoothstep(0.2, 0.9, r);
    float base = 0.22 + uHot * 0.18;
    float linea = clamp(v, 0.0, 1.0);
    vec3 oro = mix(vec3(0.92, 0.52, 0.02), vec3(1.0, 0.80, 0.10), clamp(uHot + 0.2 * sin(t * 4.0), 0.0, 1.0));
    vec3 col = mix(vec3(0.42, 0.20, 0.02), oro, linea);          // fondo ámbar oscuro y trazos dorados: se lee sobre arena clara
    float pulse = 1.0 + uHot * 0.35 * sin(uT * 26.0);
    gl_FragColor = vec4(col + uHot * 0.35 * linea, clamp((linea * 0.95 + base) * pulse, 0.0, 1.0) * uA);
  }`;

export class OjoDesierto {
  // floorAt(x, z): altura del suelo bajo el sello
  constructor(scene, R, floorAt) {
    this.scene = scene; this.R = R; this.floorAt = floorAt;
    this.group = new THREE.Group();
    this.hot = 0; this.t = 0; this.fade = 0;
    this.at = new THREE.Vector3();
    this.geo = new THREE.PlaneGeometry(R * 2, R * 2, SEG, SEG);
    this.geo.rotateX(-Math.PI / 2);
    this.uni = { uT: { value: 0 }, uHot: { value: 0 }, uA: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
    this.seal = new THREE.Mesh(this.geo, this.mat);
    this.seal.renderOrder = 5; this.seal.frustumCulled = false;
    // haz de energía del núcleo
    this.beamGeo = new THREE.CylinderGeometry(0.25, 0.75, 4.5, 20, 1, true);
    this.beamGeo.translate(0, 2.25, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xff9a10, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    this.beam = new THREE.Mesh(this.beamGeo, this.beamMat);
    // arena que orbita y sube
    this.moteGeo = new THREE.BufferGeometry();
    this.motePos = new Float32Array(MOTES * 3);
    this.moteGeo.setAttribute('position', new THREE.BufferAttribute(this.motePos, 3));
    this.moteMat = new THREE.PointsMaterial({ color: 0xffb21a, size: 0.22, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.motes = new THREE.Points(this.moteGeo, this.moteMat);
    this.motes.frustumCulled = false;
    this.seeds = Array.from({ length: MOTES }, (_, i) => ({ a: (i / MOTES) * Math.PI * 2 * 7, r: 0.2 + Math.random() * 0.82, h: Math.random(), s: 0.6 + Math.random() }));
    this.group.add(this.seal, this.beam, this.motes);
    scene.add(this.group);
    this.fitted = null;
  }

  // copia la altura del terreno en la rejilla (solo cuando el sello se ha movido)
  fit(x, z) {
    if (this.fitted && Math.hypot(x - this.fitted.x, z - this.fitted.z) < 0.15) return;
    this.fitted = { x, z };
    const cy = this.floorAt(x, z), p = this.geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const h = this.floorAt(x + p.getX(i), z + p.getZ(i));
      p.setY(i, (Math.abs(h - cy) > 2.5 ? cy : h) - cy + 0.14); // ni trepa por muros ni cae por barrancos
    }
    p.needsUpdate = true;
  }

  update(dt, x, z, hot) {
    this.t += dt;
    this.fade = Math.min(1, this.fade + dt * 6);
    this.hot += (hot - this.hot) * Math.min(1, dt * 14);
    this.fit(x, z);
    const y = this.floorAt(x, z);
    this.at.set(x, y, z);
    this.group.position.copy(this.at);
    this.seal.position.set(this.fitted.x - x, 0, this.fitted.z - z);
    this.uni.uT.value = this.t; this.uni.uHot.value = this.hot; this.uni.uA.value = this.fade;
    this.beamMat.opacity = (0.14 + this.hot * 0.3) * this.fade;
    this.beam.scale.set(1 + this.hot * 0.5, 1 + this.hot * 0.35, 1 + this.hot * 0.5);
    this.moteMat.opacity = 0.9 * this.fade;
    this.moteMat.size = 0.2 + this.hot * 0.14;
    const spin = this.t * (1.1 + this.hot * 3);
    this.seeds.forEach((s, i) => {
      const a = s.a + spin * s.s, up = (s.h + this.t * 0.35 * s.s) % 1, r = this.R * s.r * (1 - this.hot * 0.45 * up);
      this.motePos[i * 3] = Math.cos(a) * r;
      this.motePos[i * 3 + 1] = 0.2 + up * (1.4 + this.hot * 2);
      this.motePos[i * 3 + 2] = Math.sin(a) * r;
    });
    this.moteGeo.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.group);
    for (const d of [this.geo, this.mat, this.beamGeo, this.beamMat, this.moteGeo, this.moteMat]) d.dispose();
  }
}
