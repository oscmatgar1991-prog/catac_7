import { CANOPIES, canopyFree } from './canopy.js';
import * as THREE from 'three';
import { WIND } from './wind.js';
import { clamp, damp, dampAngle, smoothstep, TAU } from './utils.js';
import { CFG, terrainH } from './city.js';
import { HERO_SCALE, cameraFor } from './scale.js';
import { envSpeedMul, recharge } from './skills/config.js';

// Radio y altura del colisionador: por héroe, desde la escala maestra (scale.js). Valores por defecto:
const R_DEF = 0.42;
const H_DEF = 1.8;
const G = 24;
const STEP = 0.5;
// ¿está (x, z), con un margen m, dentro de la planta girada de un sólido con `rect` {cx, cz, fx, fz, a, b}?
const enRect = (s, x, z, m) => { const r = s.rect, dx = x - r.cx, dz = z - r.cz; return Math.abs(dx * r.fz - dz * r.fx) < r.a + m && Math.abs(dx * r.fx + dz * r.fz) < r.b + m; };
const MANTLE = 2.8;

const ETHER_WIN = 0.9; // s para encadenar el siguiente salto de Éter de Voya tras reaparecer

// puntos (delante, costado) en metros, para un héroe de 1,80 m, donde el cuerpo que nada no puede meterse en el terreno
const CUERPO_NADO = [[0, 0], [-0.35, 0], [0.6, 0], [1.2, 0], [1.75, 0], [0, 0.7], [0, -0.7], [0.6, 0.7], [0.6, -0.7], [1.2, 0.6], [1.2, -0.6]];

export class Player {
  constructor(world) {
    this.world = world;
    this.R = R_DEF;
    this.H = H_DEF;
    this.pos = new THREE.Vector3();
    this.vx = 0;
    this.vz = 0;
    this.vy = 0;
    this.facing = 0;
    this.grounded = false;
    this.support = null;
    this.coyote = 0;
    this.jumpBuf = 0;
    this.swimming = false;
    this.wading = false;
    this.depth = 0;
    this.surfT = 0;
    this.dashT = 0;
    this.glideT = 0;
    this.gliding = false;
    this.cd = 0;
    this.cdMax = 1;
    this.powerAnim = 0;
    this.mantleCd = 0;
    this.mantling = 0;
    this.carrying = [];
    this.rescueT = 0;
    this.rescueTarget = null;
    this.celebrate = false;
    this.hero = null;
    this.model = null;
    this.stats = null;
    this.events = [];
    this.speedNow = 0;
    this.locked = false;
    this.onSolid = false;
    this.lastLand = 0;
    this.flow = new THREE.Vector3();
    this.tmp = [];
    this.push = { x: 0, z: 0 };
    this.dirX = 0;
    this.dirZ = 0;
    this.sprint = false;
    this.wallDir = { x: 0, z: 0 };
    this.env = { slip: 1, wind: { x: 0, z: 0 }, speedMul: 1 };
    this.boostT = 0;
    this.grip = false;
    this.scripted = false; this.voidAnim = null;
    this.climbT = 0;
    this.shieldT = 0;
    this.torchT = 0;
    this.swingT = 0;
    this.petrifyT = 0; this.petrifyFade = 1; // petrificado (Grifo, Medusa)
    this.slowT = 0; this.slowF = 1;           // ralentizado (hielo de Cerbero y Fenrir...)
    this.speedBuff = 1;                       // bonus de velocidad (Penumbra del Lince)
    this.driftX = 0; this.driftZ = 0;         // tirón externo por fotograma (remolino del Kraken, vientos del Dragón Long)
    this.evadeT = 0;                          // intocable (esfera de Penumbra del Lince): ignora los golpes
    this.pose = { rx: 0, rz: 0, sy: 1, dy: 0, spin: 0, hidden: false, sc: 1 }; // pose extra de las habilidades (skills/hero.js)
    this.animMul = 1; // ritmo del ciclo de pasos (el gigante da zancadas largas y lentas)
    this._wasHidden = false;
    this.capBonus = 0;
    this.cdMul = 1;
    // VUELO (Águila: vuelo libre · Fénec: vuelo de orejas). Lo activa/termina skills/hero.js.
    // { kind, t, max, speed, climb, sink, ceil, lean, minT, ending }
    this.fly = null;
    this.moveMul = 1; // velocidad extra de una transformación (bola de roca del Jaglion)
    // BOTÓN DE VELOCIDAD: aceleración progresiva (boostT = segundos, boostMax = multiplicador final, boostRamp = s hasta alcanzarlo)
    this.boostMax = 1.5; this.boostRamp = 0.01; this.boostAge = 0; this.boostDur = 1;
    this.airJumps = 0; // doble salto (el águila despega a volar)
    this.powerBuffT = 0;  // botón PODER: segundos de poder aumentado
    this.shieldOwnT = 0;  // el escudo lo dibuja la propia habilidad (no la burbuja genérica)
    this.casting = 0;     // habilidades lanzándose ahora (no bloquean el movimiento)
  }

  setHero(def, model) {
    this.hero = def;
    this.model = model;
    this.stats = def.stats;
    this.cdMax = 5 + recharge(def.id, 'power', 5); // 5 s activa + su recarga
    const S = HERO_SCALE[def.id];
    this.R = S ? S.radius : R_DEF; // colisionador a la medida del héroe (velocidad y poder no cambian)
    this.H = S ? S.height : H_DEF;
    this.cam = cameraFor(this.H);
  }

  reset(x, z) {
    this.pos.set(x, terrainH(x, z) + 0.05, z);
    this.vx = this.vz = this.vy = 0;
    this.facing = Math.PI;
    this.grounded = false;
    this.support = null;
    this.swimming = false;
    this.surfT = 0;
    this.dashT = 0; this.etherChain = null;
    this.glideT = 0;
    this.gliding = false;
    this.cd = 0;
    this.carrying = [];
    this.rescueT = 0;
    this.rescueTarget = null;
    this.celebrate = false;
    this.mantling = 0;
    this.powerAnim = 0;
    this.boostT = 0;
    this.grip = false;
    this.scripted = false;
    this.climbT = 0;
    this.shieldT = 0;
    this.torchT = 0;
    this.swingT = 0;
    this.petrifyT = 0; this.slowT = 0; this.slowF = 1; this.speedBuff = 1; this.evadeT = 0;
    this.driftX = this.driftZ = 0;
    this.env = { slip: 1, wind: { x: 0, z: 0 }, speedMul: 1 };
    this.fly = null;
    this.moveMul = 1;
    this.boostMax = 1.5; this.boostRamp = 0.01; this.boostAge = 0;
    this.powerBuffT = 0; this.shieldOwnT = 0; this.casting = 0; this.preludio = false; this.cazando = false;
  }

  // Superpone la pose de una habilidad (inclinación, aplastamiento, giro, desaparición) sobre la animación del modelo
  applyPose() {
    const m = this.model;
    if (!m) return;
    const k = this.pose;
    m.root.rotation.order = 'YXZ';
    m.root.rotation.y = this.facing + k.spin;
    // POSTURA AL LANZAR PODERES: inclinar el cuerpo entero hacia atrás desde los pies lo dejaba "de talones", como un
    // maniquí que se cae. Ahora los pies siguen apoyados: el cuerpo apenas se inclina y el resto lo dobla la espalda
    // (columna y hombros), que es como se echa atrás una persona sin perder el equilibrio.
    let rx = k.rx, bend = 0;
    if (rx < -0.08 && !this.fly && this.grounded !== false) { const keep = -0.08 + (rx + 0.08) * 0.2; bend = rx - keep; rx = keep; }
    m.root.rotation.x = rx;
    m.root.rotation.z = k.rz;
    if (bend && m.bones && m.boneTools) {
      const sp = m.bones.spine || m.bones.spine_1, ch = m.bones.spine_2 || m.bones.chest, nk = m.bones.neck;
      m.root.updateMatrixWorld(true);
      if (sp) m.boneTools.rot(sp, 1, 0, 0, bend * (ch ? 0.5 : 0.8));
      if (ch) m.boneTools.rot(ch, 1, 0, 0, bend * 0.35);
      if (nk) m.boneTools.rot(nk, 1, 0, 0, bend * 0.15);
    }
    m.root.position.y += k.dy + (this.introDy || 0); // introDy: altura temporal de la presentación (descenso de Ámbar, emerger de Nilo)
    const xz = 1 / Math.sqrt(Math.max(0.2, k.sy)); // conserva el volumen al aplastar o estirar
    let sy = k.sy;
    // APLASTADO: se achata de golpe y recupera su forma con un pequeño rebote
    if (this.crushT > 0) { const u = 1 - this.crushT / 0.75; sy *= u < 0.15 ? 1 - 0.55 * (u / 0.15) : 0.45 + 0.55 * (1 - Math.pow(1 - (u - 0.15) / 0.85, 3)) + 0.08 * Math.sin(((u - 0.15) / 0.85) * Math.PI); }
    const sc = k.sc || 1; // tamaño (crece desde los pies: no se hunde ni flota)
    const xz2 = sy !== k.sy ? 1 / Math.sqrt(Math.max(0.2, sy)) : xz;
    m.root.scale.set(xz2 * sc, sy * sc, xz2 * sc);
    // OCULTAR AL HÉROE (roca, hidroteletransporte…): se ocultan sus mallas pero NO su luz. Si se ocultara la raíz
    // entera, su luz desaparecería, cambiaría el número de luces de la escena y la tarjeta gráfica tendría que
    // recompilar los sombreadores de todo el escenario → un tirón de 0,1–0,3 s justo al desaparecer y al volver.
    if (!!k.hidden !== !!this._wasHidden || (k.hidden && this._hidRoot !== m.root)) {
      if (this._hidList) for (const o of this._hidList) o.visible = true;
      this._hidList = null; this._hidRoot = null;
      if (k.hidden) {
        this._hidList = []; this._hidRoot = m.root;
        m.root.traverse((o) => { if (o !== m.root && !o.isLight && o.visible && (o.isMesh || o.isSprite || o.isLine || o.isPoints)) { o.visible = false; this._hidList.push(o); } });
      }
      if (!m.root.visible && !k.hidden) m.root.visible = true;
      this._wasHidden = !!k.hidden;
    }
  }

  get capacity() {
    return (this.stats ? this.stats.carry : 2) + this.capBonus;
  }

  // Arranca el botón de velocidad: dura `t` s y acelera hasta `max` × en `ramp` s
  speedBoost(t, max, ramp) { this.boostT = t; this.boostDur = t; this.boostMax = max; this.boostRamp = ramp; this.boostAge = 0; }
  // multiplicador de velocidad actual del botón de velocidad (sube progresivamente y se suaviza al acabar)
  get boostK() {
    if (this.boostT <= 0) return 0;
    const k = Math.min(1, this.boostT / 0.9); // al terminar vuelve GRADUALMENTE a la velocidad normal
    return Math.min(1, this.boostAge / Math.max(0.01, this.boostRamp)) * k * k * (3 - 2 * k);
  }

  get cdMaxEff() {
    return this.cdMax * this.cdMul;
  }

  /* ------------------------ poderes ------------------------ */
  usePower(fx) {
    // VOYA — TELETRANSPORTE ENCADENADO DE ÉTER: mientras la cadena está abierta, el mismo botón de velocidad
    // lanza el 2.º y el 3.er salto (sin gastar otra recarga). Pulsar durante el salto en curso lo deja preparado.
    const ch = this.etherChain;
    if (ch && this.hero.power.type === 'ether' && ch.n < 3 && !this.locked && this.rescueT <= 0 && !this.fly && (ch.win > 0 || this.dashT > 0)) {
      if (this.dashT > 0) { ch.queued = true; return true; }
      this.etherHop();
      return true;
    }
    if (this.cd > 0 || this.locked || this.rescueT > 0 || this.fly) return false;
    const type = this.hero.power.type;
    const w = this.world;
    const depthHere = w.waterY - terrainH(this.pos.x, this.pos.z);
    const dx = this.dirX || Math.sin(this.facing);
    const dz = this.dirZ || Math.cos(this.facing);
    const len = Math.hypot(dx, dz) || 1;
    const moving = Math.hypot(this.dirX, this.dirZ) > 0.1;
    const hid = this.hero.id;
    // ENTORNO NATURAL: en su hábitat (NATURAL_ENV) la velocidad dura el DOBLE (misma velocidad máxima y efectos);
    // la duración se fija en cada activación (no se acumula) y la recarga posterior no cambia
    const sdur = 5 * envSpeedMul(hid, w.sc && w.sc.id);
    this.envBonus = sdur > 5;
    if (type === 'dash' && hid === 'kairo') {
      // Kairo: CARRERA SUPERSÓNICA durante 5 s (aceleración explosiva hasta ×2 de su velocidad), con dos cometas de
      // energía bajo los pies; sin impulso de cohete hacia delante ni salto
      this.speedBoost(sdur, 2, 0.45);
    } else if (type === 'dash') {
      // Jago: embestida pesada
      this.speedBoost(sdur, 1.55, 0.6);
      this.dashT = 0.36;
      this.vx = (dx / len) * 20;
      this.vz = (dz / len) * 20;
      this.vy = Math.max(this.vy, 8.5);
      this.grounded = false;
      this.support = null;
      this.facing = Math.atan2(dx, dz);
    } else if (type === 'ether') {
      // VOYA: DESFASE ÉTER — se convierte en energía y recorre ~10 m en un instante (0,24 s a 40 m/s, con las
      // colisiones normales: no atraviesa paredes), reaparece y sigue corriendo ×1,9 el resto del impulso.
      // Los efectos (cuerpo invisible, partículas, onda al reaparecer) los hace skills/voya.js (speedVoya).
      // Primer salto de la cadena (hasta 3 encadenados: etherHop)
      this.speedBoost(sdur, 1.9, 0.5);
      this.etherChain = { n: 0, win: 0, queued: false };
      this.etherHop(true);
    } else if (type === 'glide') {
      this.vy = 13.5;
      this.glideT = 5.5;
      this.grounded = false;
      this.support = null;
    } else if (type === 'rocket') {
      // Ámbar: arranque explosivo con propulsores de aire en los pies
      this.speedBoost(sdur, 2.2, 0.7);
      this.vx += (dx / len) * 6; this.vz += (dz / len) * 6;
      this.facing = Math.atan2(dx, dz);
    } else if (type === 'pillar') {
      this.speedBoost(sdur, 1.6, 0.8); // SUBTERRANISMO: túnel de tierra (el pilar de roca pasó a Jaglion: doble pulsación de su roca)
    } else {
      // HIELO / SURF: funcionan SIEMPRE. Sobre la inundación añaden su efecto de agua (plataforma de hielo, correr
      // sobre el agua); lejos del agua (o en mundos sin inundación) son un impulso de velocidad normal
      const wet = w.hasWater && !(w.sc && w.sc.id === 'campfire');
      const tx = this.pos.x + (dx / len) * 3.6, tz = this.pos.z + (dz / len) * 3.6;
      if (type === 'ice' && wet && (w.waterY - terrainH(tx, tz) >= 0.15 || depthHere >= 0.15)) {
        w.spawnIce(tx, tz);
        this.speedBoost(sdur, 1.4, 0.5); this.grip = true;
      } else if (type === 'surf' && wet && (depthHere >= 0.2 || this.swimming || this.surfT > 0)) {
        this.surfT = sdur; this.speedBoost(sdur, 1, 0.1);
      } else {
        this.speedBoost(sdur, hid === 'halley' ? 1.7 : hid === 'nilo' ? 1.6 : 1.65, 0.8);
        this.grip = type === 'ice';
      }
    }
    // = 5 s activa + 5 s de recarga (BUTTON_TIMES.velocidad); con duración doble, la recarga posterior sigue siendo la
    // misma (solo si de verdad hubo impulso de velocidad: el pilar de Dona, quieta, no lo tiene)
    const boosted = this.boostAge === 0 && this.boostDur === sdur && this.boostT > 0;
    this.cd = this.cdMax * this.cdMul + (boosted ? sdur - 5 : 0);
    this.powerAnim = 1;
    this.events.push({ type: 'power', power: type });
    return true;
  }

  // Un salto de Éter: ~10 m en 0,24 s hacia donde apunta el jugador (con las colisiones normales: no atraviesa
  // paredes). Al reaparecer se abre una ventana de ritmo (ETHER_WIN) para encadenar el siguiente.
  etherHop(first = false) {
    const ch = this.etherChain;
    const dx = this.dirX || Math.sin(this.facing), dz = this.dirZ || Math.cos(this.facing);
    const len = Math.hypot(dx, dz) || 1;
    ch.n++; ch.win = 0; ch.queued = false; ch.armed = true;
    this.dashT = 0.24;
    this.vx = (dx / len) * 40; this.vz = (dz / len) * 40;
    this.vy = Math.max(this.vy, 0);
    this.facing = Math.atan2(dx, dz);
    this.etherHopN = (this.etherHopN || 0) + 1; // contador que lee el efecto (skills/voya.js)
    if (!first) { this.powerAnim = 1; this.events.push({ type: 'power', power: 'ether' }); }
  }

  /* ------------------------ rescate ------------------------ */
  startRescue(victim) {
    this.rescueT = 0.001;
    this.rescueTarget = victim;
    this.events.push({ type: 'rescueStart', victim });
  }

  /* ------------------------ actualización ------------------------ */
  update(dt, inp, camYaw) {
    const w = this.world;
    const st = this.stats;
    const pos = this.pos;
    // (los eventos se vacían en game.js DESPUÉS de procesarlos: así no se pierden los que lanza usePower entre fotogramas)
    this.petrifyT = Math.max(0, this.petrifyT - dt);
    this.slowT = Math.max(0, this.slowT - dt);
    if (this.slowT <= 0) this.slowF = 1;
    if (this.petrifyT > 0) inp = { ...inp, x: 0, y: 0, jump: false, jumpPressed: false, sprint: false }; // piedra: no se mueve ni salta
    this.cd = Math.max(0, this.cd - dt);
    this.mantleCd = Math.max(0, this.mantleCd - dt);
    this.mantling = Math.max(0, this.mantling - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    const ech = this.etherChain;
    if (ech) { // cadena de Éter: al terminar cada salto se abre la ventana de ritmo para el siguiente
      if (ech.armed && this.dashT <= 0) { ech.armed = false; ech.win = ech.n < 3 ? ETHER_WIN : 0; if (ech.queued && ech.n < 3) this.etherHop(); }
      else if (ech.win > 0) { ech.win -= dt; if (ech.win <= 0) this.etherChain = null; }
      else if (!ech.armed && ech.n >= 3) this.etherChain = null;
    }
    this.glideT = Math.max(0, this.glideT - dt);
    this.surfT = Math.max(0, this.surfT - dt);
    this.boostT = Math.max(0, this.boostT - dt);
    this.boostAge += dt;
    this.climbT = Math.max(0, this.climbT - dt);
    this.shieldT = Math.max(0, this.shieldT - dt);
    this.shieldOwnT = Math.max(0, this.shieldOwnT - dt);
    this.powerBuffT = Math.max(0, this.powerBuffT - dt);
    this.blockT = Math.max(0, (this.blockT || 0) - dt);
    this.crushT = Math.max(0, (this.crushT || 0) - dt);
    this.evadeT = Math.max(0, this.evadeT - dt);
    this.torchT = Math.max(0, this.torchT - dt);
    this.swingT = Math.max(0, this.swingT - dt);
    if (this.boostT <= 0) this.grip = false;
    this.powerAnim = Math.max(0, this.powerAnim - dt * 1.6);
    this.coyote -= dt;
    this.jumpBuf -= dt;

    // CONDUCIENDO (vehicles.js): el vehículo ya ha colocado al héroe en el asiento; aquí solo se anima sentado
    if (this.driving) {
      if (this.model) {
        this.model.root.position.copy(pos);
        this.model.update(dt, { speed: 0, grounded: true, vy: 0, power: 0, carrying: 0 });
        this.applyPose();
        this.driving.sys.poseRider(this);
      }
      return;
    }
    // dentro del FARO o bajo la ESFINGE (interiores.js): se mueve con las colisiones propias del interior
    if (this.interior) { this.interior.mover(this, dt, inp, camYaw); return; }
    // en la NORIA (scenarios/noria.js): camina DENTRO de la cabina (this.cabina, en coordenadas de la propia cabina);
    // la noria compone después la posición en el mundo, así viaja con ella como un pasajero
    if (this.noria) {
      const c = this.cabina;
      let hs = 0;
      if (c && !c.fijo) hs = this.walkCabina(dt, c, inp, camYaw);
      if (this.model) {
        this.model.root.position.copy(pos);
        this.model.update(dt, { speed: hs / st.speed, grounded: !c || c.y <= 0.001, vy: c ? c.vy : 0, power: 0, carrying: 0 });
        this.applyPose();
      }
      return;
    }
    // movimiento guiado (cuerda): solo se anima el modelo
    if (this.scripted) {
      if (this.model) {
        this.model.root.position.copy(pos);
        this.model.root.rotation.y = this.facing;
        this.model.update(dt, this.scriptAnim ? this.scriptAnim : this.voidAnim ? { speed: 0, grounded: false, vy: -22, power: 0, carrying: 0 } : { speed: 0, grounded: false, vy: 4, power: 0.6, carrying: 0 }); // (caída al vacío: pose de caída libre, brazos abiertos) // los rescatados van en burbujas: el héroe no los lleva encima
        this.applyPose();
      }
      return;
    }
    // plataformas móviles
    if (this.support && this.support.dyn) {
      pos.x += this.support.dx;
      pos.y += this.support.dy;
      pos.z += this.support.dz;
    }

    // rescate en curso: el héroe queda quieto
    if (this.rescueT > 0) {
      this.rescueT += dt / 0.95;
      if (this.rescueT >= 0.55 && this.rescueTarget) {
        this.events.push({ type: 'pickup', victim: this.rescueTarget });
        this.rescueTarget = null;
      }
      if (this.rescueT >= 1) this.rescueT = 0;
    }
    const frozen = this.rescueT > 0 || this.locked || this.preludio; // preludio: preparación felina de Dona

    // dirección deseada
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    const fx = -sy, fz = -cy;
    const rx = cy, rz = -sy;
    let mx = frozen ? 0 : inp.x, mz = frozen ? 0 : inp.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    let dx = fx * mz + rx * mx;
    let dz = fz * mz + rz * mx;
    this.dirX = dx;
    this.dirZ = dz;
    const moving = Math.hypot(dx, dz) > 0.05;

    // estado de agua
    const surfaceY = this.floorY(pos.x, pos.z, pos.y);
    this.depth = w.waterY - surfaceY;
    // NADAR o PISAR: según la estatura de cada héroe. Con suelo firme al alcance de los pies (agua hasta el pecho) se
    // anda, no se nada; el margen entre entrar (80 %) y salir (75 %) evita que parpadee en el límite
    let deep = this.depth > this.H * (this._wasSwim ? 0.75 : 0.8);
    // en una orilla empinada el cuerpo tumbado llega a tierra antes que los pies: se pone de pie en cuanto lo de delante es bajo
    if (deep && this.depth < this.H && !this.diveOn && !this.fly && this.vy < 4) {
      const d = 1.1 * this.H / 1.8;
      if (w.waterY - this.floorY(pos.x + Math.sin(this.facing) * d, pos.z + Math.cos(this.facing) * d, pos.y + 0.8) < this.H * 0.5) deep = false;
    }
    const surfing = this.surfT > 0 && this.depth > 0.1;
    this.swimming = deep && !surfing;
    // al salir nadando se apoya directamente en el suelo (sin «caída» intermedia); lo visual baja suave (stepY)
    if (this._wasSwim && !this.swimming && !surfing && !this.fly && this.vy < 4) { // (vy ≥ 4 = ha saltado)
      const alto = pos.y - surfaceY;
      if (alto > -1 && alto < 1.4) { this.stepY = alto; pos.y = surfaceY; this.vy = 0; this.grounded = true; this.coyote = 0.11; }
    }
    this.wading = !this.swimming && !surfing && this.depth > 0.3;
    this.surfing = surfing;
    if (!this.swimming) this.diveOn = this.diving = false;
    this.canDive = !!(this.swimming && w.sc && w.sc.dive && (this.depth > 2.2 || this.diveOn)); // botón táctil 🤿
    if (this.swimming !== !!this._wasSwim) { this.events.push({ type: this.swimming ? 'swimIn' : 'swimOut' }); this._wasSwim = this.swimming; } // salpicadura al entrar/salir nadando

    // velocidad objetivo
    let maxSpeed = st.speed * (inp.sprint ? 1.3 : 1);
    // el agua no frena: nadando o vadeando, cada héroe conserva su velocidad propia (st.speed)
    if (surfing) maxSpeed = st.speed * (this.hero.id === 'halley' ? 1.8 : 1.55);
    if (this.carrying.length) maxSpeed *= 1 - Math.min(0.08 * this.carrying.length, 0.2);
    maxSpeed *= this.env.speedMul * (1 + (this.boostMax - 1) * this.boostK) * (this.slowT > 0 ? this.slowF : 1) * this.speedBuff * (this.prizeMul || 1);
    if (w.slowAt && this.grounded) maxSpeed *= w.slowAt(pos.x, pos.z);
    if (this.dashT > 0) maxSpeed = 20;
    if (this.gliding) maxSpeed = st.speed * 1.6;
    const fly = this.fly;
    if (fly) maxSpeed = fly.speed * (inp.sprint ? 1.4 : 1) * (this.slowT > 0 ? this.slowF : 1);
    maxSpeed *= this.moveMul;
    const tvx = dx * maxSpeed + this.driftX, tvz = dz * maxSpeed + this.driftZ; // drift: tirón externo (remolino, viento) que se aplica cada fotograma
    this.driftX = this.driftZ = 0;
    const slip = this.grip || this.climbT > 0 ? 1 : this.env.slip;
    const accel = this.dashT > 0 ? 0 : fly ? 5.5 : this.grounded ? 16 * slip : this.swimming ? 14 : 4.5;
    if (this.dashT <= 0) {
      this.vx = damp(this.vx, tvx, accel, dt);
      this.vz = damp(this.vz, tvz, accel, dt);
    }
    // orientación
    const hs = Math.hypot(this.vx, this.vz);
    if (moving || this.dashT > 0) {
      const tgt = this.dashT > 0 ? Math.atan2(this.vx, this.vz) : Math.atan2(dx, dz);
      this.facing = dampAngle(this.facing, tgt, this.swimming ? 8 : 14, dt);
    }
    this.speedNow = hs;

    // salto
    if (inp.jumpPressed && !this.preludio && !this.cazando) this.jumpBuf = 0.14;
    const canJump = !frozen && (this.grounded || this.coyote > 0 || this.swimming);
    if (this.grounded || this.swimming) this.airJumps = 0;
    else if (inp.jumpPressed && !canJump && !this.fly && !frozen && this.airJumps === 0 && this.hero.id === 'ambar') {
      this.airJumps = 1;
      this.events.push({ type: 'airJump' }); // el juego la hace despegar (Vuelo Libre)
    }
    if (this.jumpBuf > 0 && canJump) {
      this.vy = this.swimming ? 6.8 : st.jump;
      if (this.surfing) this.vy = st.jump * 0.9;
      this.grounded = false;
      this.support = null;
      this.coyote = 0;
      this.jumpBuf = 0;
      this.events.push({ type: 'jump', water: this.swimming });
      this.diveOn = false; // saltar también saca a flote
    }
    // planeo
    this.gliding = !frozen && this.glideT > 0 && !this.grounded && !this.swimming && inp.jump && this.vy < 3;

    // vertical
    if (fly && fly.levels) {
      // ÁGUILA — TRES NIVELES DE VUELO: SALTAR sube un nivel, V (o Ctrl) baja un nivel y desde el nivel 1 aterriza.
      // La altura objetivo se alcanza con una transición suave; al aterrizar vuelve al movimiento normal en el suelo.
      fly.t += dt;
      if (fly.t >= fly.max && !fly.ending) { fly.ending = true; this.events.push({ type: 'flyLevel', level: 0 }); } // se acaba el tiempo: aterriza
      if (!frozen && fly.t > 0.3 && !fly.ending) {
        if (inp.jumpPressed && fly.level < fly.levels.length) { fly.level++; this.events.push({ type: 'flyLevel', level: fly.level }); }
        else if (inp.landPressed) { fly.ending = true; this.events.push({ type: 'flyLevel', level: 0 }); } // L: aterriza ya, desde cualquier altura
        else if (inp.downPressed) { if (fly.level > 1) fly.level--; else fly.ending = true; this.events.push({ type: 'flyLevel', level: fly.ending ? 0 : fly.level }); }
      }
      const floor = this.floorY(pos.x, pos.z, pos.y), alt = pos.y - floor;
      const want = fly.ending ? -1 : fly.levels[fly.level - 1];
      let tv = clamp((want - alt) * 1.6, fly.ending ? -9 : -7, fly.climb * 1.3);
      if (fly.t < 0.45 && !fly.ending) tv = Math.max(tv, fly.climb); // despegue
      this.vy = damp(this.vy, tv, 3.2, dt);
    } else if (fly) {
      fly.t += dt;
      if (fly.t >= fly.max) fly.ending = true; // se acaba el tiempo: desciende suave hasta aterrizar
      const alt = pos.y - this.floorY(pos.x, pos.z, pos.y);
      // al acabarse el tiempo baja suave pero sin eternizarse: más deprisa en lo alto y frenando cerca del suelo
      // SEGUNDO NIVEL DE VUELO (orejas de Bada): el nivel 1 es el de siempre (mantén SALTAR para subir hasta su techo y
      // al soltar baja despacio). Pulsando SALTAR otra vez cerca de ese techo sube al nivel 2, más alto, donde se
      // mantiene planeando; V o Ctrl la devuelven al nivel 1. La subida y la bajada son suaves (muelle de velocidad).
      if (fly.ceil2 && !fly.ending && !frozen) {
        if (!fly.lvl2 && inp.jumpPressed && alt > fly.ceil - 0.8) { fly.lvl2 = true; this.events.push({ type: 'flyLevel', level: 2, ears: true }); }
        else if (fly.lvl2 && inp.downPressed) { fly.lvl2 = false; this.events.push({ type: 'flyLevel', level: 1, ears: true }); }
      }
      if (fly.ending) fly.lvl2 = false;
      let tv = fly.lvl2 ? clamp((fly.ceil2 - alt) * 1.4, -4, fly.climb * 1.2)
        : !frozen && inp.jump && !fly.ending ? fly.climb : fly.ending ? -Math.min(6, Math.max(fly.sink * 2.2, 1.2 + alt * 0.8)) : -fly.sink;
      if (!fly.lvl2 && alt > fly.ceil && tv > 0) tv = Math.min(tv, (fly.ceil - alt) * 2); // techo del nivel 1
      if (fly.t < 0.45) tv = Math.max(tv, fly.climb * 1.2); // despegue
      this.vy = damp(this.vy, tv, 4, dt);
    } else if (this.swimming && this.mantling <= 0 && this.vy < 4) {
      let target = w.waterY - 1.05;
      // BUCEO (laguna de Agua): nadando dentro de la zona de buceo y con ⇧ / V / » pulsado, el héroe baja hasta el fondo;
      // al soltar, o con salto, vuelve a la superficie. Fuera de esa zona nada cambia.
      // En Camp Fire y Tsunamia (sc.dive) la V alterna sumergirse / salir en CUALQUIER agua honda; saltar también sale.
      // (en la laguna del huevo se mantiene además el «mantener ⇧» de siempre)
      const dz = w.sc && w.sc.diveZone;
      const hondo = this.depth > 2.2;
      if (inp.jumpPressed || this.depth < 1.8) this.diveOn = false;
      else if (inp.downPressed && w.sc.dive && (hondo || this.diveOn)) this.diveOn = !this.diveOn;
      const laguna = !!(dz && (inp.down || inp.sprint) && Math.hypot(pos.x - dz.x, pos.z - dz.z) < dz.r);
      this.diving = !frozen && !!(this.diveOn || laguna);
      if (this.diving) target = Math.min(target, Math.max(surfaceY + 0.95, w.waterY - 16));
      // con un talud bajo la cabeza o los pies no se baja más: el cuerpo queda por encima, nunca dentro
      if (w.sc && w.sc.dive) target = Math.max(target, Math.min(this.wallH(pos.x, pos.z) + 0.7, w.waterY - (this.diving ? 1.05 : 0.5)));
      this.vy = damp(this.vy, (target - pos.y) * 6, 9, dt);
    } else if (this.gliding) {
      this.vy = Math.max(this.vy - G * dt * 0.35, -2.4);
    } else if (this.dashT > 0) {
      this.vy -= G * dt * 0.3;
    } else {
      this.vy -= G * dt;
    }
    if (this.vy < -40) this.vy = -40;

    // sitio antes de desplazarse: paredes y taludes sumergidos (ver más abajo)
    const x0 = pos.x, z0 = pos.z;

    // deriva por corriente
    // solo en agua profunda la corriente arrastra un poco (suave); vadeando no altera el movimiento
    if (this.swimming && !surfing) {
      const f = w.flowAt(pos.x, pos.z);
      const k = 0.5;
      this.flow.set(f.x * k, 0, f.z * k);
      dx += 0;
      pos.x += this.flow.x * dt;
      pos.z += this.flow.z * dt;
    } else this.flow.set(0, 0, 0);
    // viento (tormenta de hielo)
    if (this.env.wind && (this.env.wind.x || this.env.wind.z) && !this.rescueT && WIND.k > 0) {
      const wk = (this.grounded ? 1 : 1.6) * WIND.k;
      // (Apocalia, isla sobre el abismo: el viento empuja con las colisiones normales, así la barrera del borde lo detiene)
      if (w.city && w.city.void) { this.moveAxis(this.env.wind.x * dt * wk, 0); this.moveAxis(0, this.env.wind.z * dt * wk); }
      else {
      pos.x += this.env.wind.x * dt * wk;
      pos.z += this.env.wind.z * dt * wk;
      }
    }
    // empuje de escombros
    w.pushAt(pos.x, pos.z, this.R, this.push);
    if (this.push.x || this.push.z) {
      pos.x += this.push.x * dt;
      pos.z += this.push.z * dt;
      if (this.push.hit) this.events.push({ type: 'debris' });
      this.push.hit = null;
    }

    // movimiento horizontal con colisión
    this.moveAxis(this.vx * dt, 0);
    this.moveAxis(0, this.vz * dt);
    this.slideTrunks();
    // PAREDES SUMERGIDAS (Camp Fire y Tsunamia): el talud no se atraviesa. Se mira todo el cuerpo (cabeza, pies y costados),
    // no solo el centro, después de TODO lo que desplaza (nado, corriente, viento, impulsos). Cada eje por separado: se resbala.
    if (this.swimming && !this.fly && w.sc && w.sc.dive) {
      // buceando, ningún terreno por encima del cuerpo; a flote solo frenan los acantilados (la orilla se sigue pisando)
      const lim = this.diving ? pos.y - 0.5 : w.waterY + 2.5;
      const hunde = (x, z) => Math.max(0, this.wallH(x, z) - lim);
      const tx = pos.x, tz = pos.z;
      pos.x = x0; pos.z = z0;
      if (hunde(tx, z0) <= hunde(x0, z0) + 1e-3) pos.x = tx; else this.vx *= 0.2;
      if (hunde(pos.x, tz) <= hunde(pos.x, z0) + 1e-3) pos.z = tz; else this.vz *= 0.2;
      // si al sumergirse (o al girar) queda medio cuerpo contra la pared, se separa suavemente hacia el agua libre
      if (this.diving) {
        const [ax, az] = this.paredCerca(pos.x, pos.z, pos.y - 0.5);
        if (ax || az) { pos.x += ax * 4.5 * dt; pos.z += az * 4.5 * dt; }
      }
    }

    // movimiento vertical
    this.moveVertical(dt, surfing);
    this.unstick(dt);

    // aterrizaje: tras el despegue, tocar el suelo descendiendo termina el vuelo
    if (fly && this.fly === fly && (this.grounded || this.swimming) && fly.t > (fly.minT || 0.8) && (fly.levels ? fly.ending : !(inp.jump && !fly.ending))) {
      this.fly = null;
      this.events.push({ type: 'flyEnd', kind: fly.kind });
    }

    // límites del mundo
    pos.x = clamp(pos.x, -120, 120);
    pos.z = clamp(pos.z, this.world.sc.zMin ? this.world.sc.zMin(pos.x) : -120, 120); // (Nieve: el castillo llega más al norte)

    // animación
    if (this.model) {
      const m = this.model;
      m.root.position.copy(pos);
      if (this.stepY) { m.root.position.y += this.stepY; this.stepY = Math.abs(this.stepY) < 0.01 ? 0 : damp(this.stepY, 0, 12, dt); }
      m.root.rotation.y = this.facing;
      const runRef = st.speed;
      m.update(dt, {
        speed: this.swimming ? clamp(hs / st.swim, 0, 1.2) : Math.max((hs / runRef) * (this.animMul || 1), this.introWalk || 0),
        grounded: this.grounded && !this.introAir,
        floorAt: this.hero && this.hero.id === 'kyra' ? this._floorAt || (this._floorAt = (x, z, y) => this.floorY(x, z, y)) : undefined, // suelo real (con props) para que las colas de Kyra no se hundan
        swimming: this.swimming,
        wading: this.wading, depth: this.depth,
        vy: this.vy,
        gliding: this.gliding || (this.introAir && !this.introFlare) || (this.glideT > 0 && !this.grounded && this.hero.id === 'ambar'),
        flying: !!fly, flyLean: fly ? fly.lean * Math.min(1, hs / Math.max(1, fly.speed)) : 0,
        dashing: this.dashT > 0,
        surfing: this.surfing,
        carrying: 0, // los rescatados van en sus burbujas: el héroe ya no adopta la postura de cargar
        rescue: this.rescueT,
        power: Math.max(this.powerAnim, this.swingT > 0 ? 0.5 : 0),
        celebrate: this.celebrate,
        // solo para elegir animaciones (no cambian nada del juego)
        sprint: this.boostT > 0, role: this.skillRole || null, hurt: (this.hurtAnim || 0) > 0,
      });
      if (this.hurtAnim > 0) this.hurtAnim = Math.max(0, this.hurtAnim - dt);
      this.applyPose();
    }
  }

  /* ------------------------ dentro de una cabina ------------------------ */
  // c = { x, z (desde el centro del suelo, ejes de la cabina: u,v), y (altura sobre el suelo), vx, vz, vy,
  //       a, b (semiejes transitables), techo, cos, sin, obst: [{u, v, r}] }
  walkCabina(dt, c, inp, camYaw) {
    const sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    let mx = inp.x, mz = inp.y;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    const dx = -sy * mz + cy * mx, dz = -cy * mz - sy * mx; // dirección en el mundo (mismos controles que en el suelo)
    const tope = inp.sprint ? 3.4 : 2.4; // paso corto: la cabina es pequeña
    c.vx = damp(c.vx, (dx * c.cos - dz * c.sin) * tope, 16, dt);
    c.vz = damp(c.vz, (dx * c.sin + dz * c.cos) * tope, 16, dt);
    if (Math.hypot(dx, dz) > 0.05) this.facing = dampAngle(this.facing, Math.atan2(dx, dz), 14, dt);
    if (inp.jumpPressed && c.y <= 0.001) { c.vy = 4.2; this.events.push({ type: 'jump', water: false }); }
    c.vy -= G * dt;
    c.y += c.vy * dt;
    if (c.y <= 0) { c.y = 0; c.vy = 0; }
    if (c.y > c.techo) { c.y = c.techo; c.vy = Math.min(c.vy, 0); }
    let x = c.x + c.vx * dt, z = c.z + c.vz * dt;
    for (const o of c.obst) { // soporte del huevo: se rodea
      const ex = x - o.u, ez = z - o.v, d = Math.hypot(ex, ez), min = o.r + this.R;
      if (d < min && d > 1e-4) { x = o.u + (ex / d) * min; z = o.v + (ez / d) * min; }
    }
    const e = Math.hypot(x / c.a, z / c.b); // paredes: elipse interior, al llegar se desliza por el borde
    if (e > 1) { x /= e; z /= e; }
    const hs = dt > 0 ? Math.hypot(x - c.x, z - c.z) / dt : 0;
    c.x = x; c.z = z;
    return hs;
  }

  /* ------------------------ colisiones ------------------------ */
  floorY(x, z, feet) {
    let y = terrainH(x, z);
    const near = this.world.solidsNear(x - this.R * 0.8, x + this.R * 0.8, z - this.R * 0.8, z + this.R * 0.8, this.tmp);
    for (const s of near) {
      if (s.rect && !enRect(s, x, z, this.R * 0.8)) continue; // caja girada (losa y sellos de la Esfinge)
      if (s.y1 <= feet + (s.step || STEP) + 0.02 && s.y1 > y) y = s.y1;
    }
    return y;
  }

  // TRONCOS: empuje radial hasta rozar la corteza; al avanzar en diagonal o casi de frente, el héroe los rodea solo
  slideTrunks() {
    const pos = this.pos, R = this.R;
    for (let k = 0; k < 2; k++) {
      for (const s of this.world.solidsNear(pos.x - R, pos.x + R, pos.z - R, pos.z + R, this.tmp)) {
        if (!s.round || s.y1 <= pos.y + 0.001 || s.y0 >= pos.y + this.H) continue;
        const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, dx = pos.x - cx, dz = pos.z - cz, d = Math.hypot(dx, dz), min = R + s.round;
        if (d >= min) continue;
        if (d < 1e-3) { pos.x = cx + min; continue; }
        pos.x = cx + (dx / d) * min; pos.z = cz + (dz / d) * min;
        // de frente justo al centro: un empujoncito de lado para que no se quede parado contra el árbol
        const l = Math.hypot(this.dirX, this.dirZ);
        if (l > 0.1) { const lado = this.dirX * dz - this.dirZ * dx >= 0 ? 1 : -1; if ((this.dirX * dx + this.dirZ * dz) / (l * d) < -0.96) { pos.x += (dz / d) * lado * 0.04; pos.z -= (dx / d) * lado * 0.04; } }
      }
    }
  }

  // terreno más alto bajo el cuerpo tumbado al nadar (centro, delante, detrás y costados)
  wallH(x, z) {
    const s = Math.sin(this.facing), c = Math.cos(this.facing), k = this.H / 1.8;
    let h = -Infinity;
    for (const [a, b] of CUERPO_NADO) h = Math.max(h, terrainH(x + (s * a + c * b) * k, z + (c * a - s * b) * k));
    return h;
  }

  // dirección (unitaria) que aleja del terreno que invade el cuerpo por encima de `lim`; [0, 0] si está libre
  paredCerca(x, z, lim) {
    const s = Math.sin(this.facing), c = Math.cos(this.facing), k = this.H / 1.8;
    let ax = 0, az = 0;
    for (const [a, b] of CUERPO_NADO) {
      const ox = (s * a + c * b) * k, oz = (c * a - s * b) * k, m = terrainH(x + ox, z + oz) - lim;
      if (m > 0) { ax -= ox * m; az -= oz * m; }
    }
    const l = Math.hypot(ax, az);
    return l > 1e-4 ? [ax / l, az / l] : [0, 0];
  }

  moveAxis(dx, dz) {
    if (dx === 0 && dz === 0) return;
    const pos = this.pos;
    const nx = pos.x + dx, nz = pos.z + dz;
    const near = this.world.solidsNear(nx - this.R, nx + this.R, nz - this.R, nz + this.R, this.tmp);
    let blocked = null;
    let stepTo = -Infinity;
    for (const s of near) {
      if (s.round) continue; // troncos redondos: se resuelven en slideTrunks()
      if (s.rect && !enRect(s, nx, nz, this.R)) continue;
      if (s.y1 <= pos.y + 0.001 || s.y0 >= pos.y + this.H) continue;
      // si ya estamos metidos en él (una roca que cayó encima, un empujón), se puede SALIR: solo bloquea lo que nos hunda más
      if (this.inside(s, pos.x, pos.z) && Math.hypot(nx - (s.x0 + s.x1) / 2, nz - (s.z0 + s.z1) / 2) >= Math.hypot(pos.x - (s.x0 + s.x1) / 2, pos.z - (s.z0 + s.z1) / 2)) continue;
      const rise = s.y1 - pos.y;
      if (rise <= (s.step || STEP) && this.vy <= 2) {
        stepTo = Math.max(stepTo, s.y1);
        continue;
      }
      if (!blocked || s.y1 < blocked.y1) blocked = s;
    }
    if (blocked) {
      const rise = blocked.y1 - pos.y;
      const wantsIn = Math.hypot(this.dirX, this.dirZ) > 0.1 || this.dashT > 0;
      if (wantsIn && rise > STEP && rise <= (this.climbT > 0 ? 6.5 : MANTLE) && this.mantleCd <= 0 && blocked.tag !== 'tree' && !blocked.noMantle && this.rescueT <= 0) {
        const clearance = this.headClear(blocked, nx, nz);
        if (clearance) {
          this.vy = Math.max(this.vy, Math.sqrt(2 * G * (rise + 0.45)));
          this.mantling = 0.5;
          this.mantleCd = 0.55;
          this.grounded = false;
          this.support = null;
          this.events.push({ type: 'mantle' });
        }
      }
      if (dx !== 0) this.vx *= 0.2; else this.vz *= 0.2;
      return;
    }
    // laderas casi verticales de roca (mundos con climbLimit): el terreno no se sube como una escalera; se necesita saltar o rodear
    if (this.world.climbLimit && !this.swimming) {
      const hN = terrainH(nx, nz);
      if (hN > pos.y + 0.1 + 0.9 * Math.hypot(dx, dz)) { if (dx !== 0) this.vx *= 0.2; else this.vz *= 0.2; return; }
    }
    if (this.world.muro && !this.swimming && this.world.muro(nx, nz, pos.y, dx, dz)) { if (dx !== 0) this.vx *= 0.2; else this.vz *= 0.2; return; }
    pos.x = nx;
    pos.z = nz;
    if (stepTo > pos.y && this.vy <= 2) {
      pos.y = stepTo;
      if (this.vy < 0) this.vy = 0;
    }
  }

  inside(s, x, z) { if (s.rect) return enRect(s, x, z, this.R); if (s.round) return Math.hypot(x - (s.x0 + s.x1) / 2, z - (s.z0 + s.z1) / 2) < this.R + s.round - 0.01; return x + this.R > s.x0 && x - this.R < s.x1 && z + this.R > s.z0 && z - this.R < s.z1; }
  // ¿se puede dar un paso hacia algún lado?
  canStep(x, y, z) {
    for (let i = 0; i < 8; i++) {
      const nx = x + Math.sin(i * Math.PI / 4) * 0.45, nz = z + Math.cos(i * Math.PI / 4) * 0.45;
      const hit = this.world.solidsNear(nx - this.R, nx + this.R, nz - this.R, nz + this.R, this.tmp).some((s) => this.inside(s, nx, nz) && s.y1 > y + STEP && s.y0 < y + this.H && !this.inside(s, x, z));
      if (!hit) return true;
    }
    return false;
  }
  // RESCATE DE ATASCOS: si el héroe queda encajonado sin poder dar un paso hacia ningún lado, vuelve al último sitio libre
  unstick(dt) {
    const pos = this.pos;
    if (this.canStep(pos.x, pos.y, pos.z)) {
      this.trapT = 0;
      if (this.grounded && !this.support?.dyn) (this.lastFree || (this.lastFree = pos.clone())).copy(pos);
      return;
    }
    if (Math.hypot(this.dirX, this.dirZ) < 0.1) return;
    this.trapT = (this.trapT || 0) + dt;
    if (this.trapT > 0.8 && this.lastFree) { pos.copy(this.lastFree); this.vx = this.vy = this.vz = 0; this.trapT = 0; }
  }

  headClear(solid, nx, nz) {
    return true;
  }

  moveVertical(dt, surfing) {
    const pos = this.pos;
    const w = this.world;
    const prevFeet = pos.y;
    pos.y += this.vy * dt;
    let floor = terrainH(pos.x, pos.z);
    let sup = null;
    const near = w.solidsNear(pos.x - this.R * 0.8, pos.x + this.R * 0.8, pos.z - this.R * 0.8, pos.z + this.R * 0.8, this.tmp);
    for (const s of near) {
      if (s.tag === 'abyss_wall') continue;   // el muro invisible del borde del abismo: nunca es suelo ni techo (no se puede quedar nadie «de pie» sobre él)
      if (this.vy <= 0) {
        if (s.y1 <= prevFeet + STEP + 0.02 && s.y1 > floor - 1e-4 && s.y1 >= floor) {
          if (s.y1 >= floor) { floor = s.y1; sup = s; }
        }
      } else if (s.y0 >= prevFeet + this.H - 0.15 && s.y0 < pos.y + this.H && s.y1 > s.y0) {
        // golpe de cabeza
        pos.y = s.y0 - this.H;
        this.vy = Math.min(this.vy, 0);
      }
    }
    // superficie del agua al surfear
    let waterFloor = -Infinity;
    if (surfing && w.waterY > floor + 0.05) waterFloor = w.waterY + 0.02;
    const eff = Math.max(floor, waterFloor);
    const wasGrounded = this.grounded;
    if (pos.y <= eff + 0.001 && this.vy <= 0) {
      if (!wasGrounded && this.vy < -6) this.events.push({ type: 'land', speed: -this.vy, water: waterFloor > floor });
      pos.y = eff;
      this.vy = 0;
      this.grounded = true;
      this.support = waterFloor > floor ? null : sup;
      this.coyote = 0.11;
      // laderas casi verticales (mundos con climbLimit): no se puede quedar quieto sobre ellas, se resbala cuesta abajo
      if ((w.climbLimit || (w.muro && w.muro(pos.x, pos.z, -Infinity, 1, 0))) && !sup) {
        const gx = terrainH(pos.x + 0.4, pos.z) - terrainH(pos.x - 0.4, pos.z), gz = terrainH(pos.x, pos.z + 0.4) - terrainH(pos.x, pos.z - 0.4), gl = Math.hypot(gx, gz) / 0.8;
        if (gl > 1.05) { const k = Math.min(1, (gl - 1.05) * 2) * 5 * dt / (gl * 0.8); pos.x -= gx * k; pos.z -= gz * k; }
      }
    } else if (wasGrounded && this.vy <= 0 && pos.y - eff < 0.28 && pos.y - eff > 0) {
      pos.y = eff;
      this.vy = 0;
      this.grounded = true;
      this.support = waterFloor > floor ? null : sup;
      this.coyote = 0.11;
    } else {
      if (wasGrounded) this.coyote = 0.11;
      this.grounded = false;
      this.support = null;
    }
    // en agua profunda flotamos (el resorte mantiene la altura); se considera "sobre el agua"
    if (this.swimming) {
      this.grounded = false;
      this.support = null;
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Cámara en tercera persona con colisión                             */
/* ------------------------------------------------------------------ */
export class ChaseCam {
  // bajo los árboles: la cámara baja para mirar por debajo de las copas y, si aún tapan, se acerca (nada se vuelve transparente)
  dodgeCanopy(tgt, desired, dt, snap) {
    const off = this.tmpC || (this.tmpC = new THREE.Vector3());
    const d = off.copy(desired).sub(tgt).length();
    if (d < 0.1) return;
    const pitch = Math.asin(clamp((desired.y - tgt.y) / d, -1, 1)), hl = Math.cos(pitch) || 1;
    const ux = (desired.x - tgt.x) / (d * hl), uz = (desired.z - tgt.z) / (d * hl);
    let bestP = pitch, bestF = -1;
    for (const p of [pitch, Math.min(pitch, 0.16), Math.min(pitch, 0.02)]) {
      const f = canopyFree(tgt.x, tgt.y, tgt.z, ux * Math.cos(p) * d, Math.sin(p) * d, uz * Math.cos(p) * d) * d;
      if (f > bestF + 0.6 || (bestF < 2.4 && f >= bestF - 0.1)) { bestF = f; bestP = p; } // si todo tapa, la vista más baja
      if (f >= Math.min(4.2, d)) break;
    }
    const len = Math.max(Math.min(2.4, d), Math.min(d, bestF - 0.15));
    // entra deprisa y sale despacio, para que no dé tirones al pasar entre árboles
    const dp = bestP - pitch, dl = len / d;
    this.cP = snap || this.cP === undefined ? dp : damp(this.cP, dp, dp < this.cP ? 7 : 2.5, dt);
    this.cL = snap || this.cL === undefined ? dl : damp(this.cL, dl, dl < this.cL ? 9 : 2, dt);
    const a = pitch + this.cP, L = d * this.cL;
    desired.set(tgt.x + ux * Math.cos(a) * L, tgt.y + Math.sin(a) * L, tgt.z + uz * Math.cos(a) * L);
  }

  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.yaw = 0;
    this.pitch = 0.32;
    this.dist = 6.4;
    this.distTarget = 6.4;
    this.aim = 1.55; // altura (sobre los pies) a la que mira la cámara; la fija cada héroe
    this.pos = new THREE.Vector3(0, 5, 10);
    this.look = new THREE.Vector3();
    this.shakeAmt = 0;
    this.fovBase = 62;
    this.fovKick = 0;
    this.slowmo = 0;
    this.tmp = [];
    this.override = null;
    this.tmpV = new THREE.Vector3();
    this.tmpD = new THREE.Vector3();
    this.side = 0;   // desplazamiento lateral (cámara al hombro al apuntar)
    this.sideTarget = 0;
    this.zoomFov = 0; // grados que se cierra el campo de visión (mira)
    this.zoomTarget = 0;
  }

  shake(a) {
    this.shakeAmt = Math.max(this.shakeAmt, a);
  }

  snap(target, yaw) {
    if (yaw !== undefined) this.yaw = yaw;
    this.updateCore(0.0001, target, true);
  }

  update(dt, target, look) {
    // look: {dx, dy}
    this.manualT = (this.manualT || 0) + dt;
    if (look && (Math.abs(look.dx) > 1e-4 || Math.abs(look.dy) > 1e-4)) this.manualT = 0; // el jugador mueve la cámara
    if (look) {
      this.yaw -= look.dx;
      this.pitch = clamp(this.pitch + look.dy, -0.35, 1.25);
    }
    if (look && look.zoom) this.distTarget = clamp(this.distTarget + look.zoom, 3.2, 12);
    this.updateCore(dt, target, false);
  }

  updateCore(dt, target, snap) {
    const cam = this.camera;
    this.dist = damp(this.dist, this.distTarget, 6, dt);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const off = this.tmpV.set(Math.sin(this.yaw) * cp, sp, Math.cos(this.yaw) * cp).multiplyScalar(this.dist);
    this.alzaK = damp(this.alzaK || 0, this.alza || 0, 9, dt || 0.016); // un poder eleva al héroe (géiser de Nilo): la mirada sube con él
    const tgt = this.tmpD.set(target.x, target.y + this.aim + this.alzaK, target.z);
    // CÁMARA DE VUELO (Ámbar): sigue el CUERPO y su trayectoria (nunca la cabeza); objetivo suavizado (sin
    // vibraciones del aleteo), ligera anticipación hacia donde vuela y, si el jugador no mueve la cámara, se coloca
    // poco a poco detrás de la trayectoria. El terreno no se interpone entre la cámara y el águila.
    const F = this.flight;
    this.flightK = damp(this.flightK || 0, F ? 1 : 0, 3, dt || 0.016);
    if (F && !snap) {
      const vx = F.vx || 0, vz = F.vz || 0, sp = Math.hypot(vx, vz);
      const lead = Math.min(3.2, sp * 0.22), lx = sp > 0.5 ? (vx / sp) * lead : 0, lz = sp > 0.5 ? (vz / sp) * lead : 0;
      this.fLead = this.fLead || new THREE.Vector3();
      this.fLead.x = damp(this.fLead.x, lx, 2.2, dt); this.fLead.z = damp(this.fLead.z, lz, 2.2, dt);
      this.fY = this.fY === undefined ? tgt.y : damp(this.fY, tgt.y, 6, dt);
      tgt.x += this.fLead.x; tgt.z += this.fLead.z; tgt.y = this.fY;
      if (sp > 2 && this.manualT > 1.2) this.yaw = dampAngle(this.yaw, Math.atan2(-vx, -vz), 1.4 * Math.min(1, (sp - 2) / 6), dt);
    } else { this.fY = undefined; if (this.fLead) this.fLead.set(0, 0, 0); }
    // CÁMARA DE CONDUCCIÓN (vehicles.js): detrás del vehículo, acompaña los giros sin brusquedad; si el jugador mueve la
    // cámara, la respeta un momento y luego vuelve detrás
    const Vh = this.vehicle;
    if (Vh && !snap) {
      const spd = Math.abs(Vh.vf || 0);
      if (this.manualT > 1.2) this.yaw = dampAngle(this.yaw, (Vh.vf < -1.5 ? Vh.yaw : Vh.yaw + Math.PI), 1.2 + Math.min(2.2, spd * 0.15), dt);
      this.pitch = damp(this.pitch, Vh.T.cam.pitch, this.manualT > 1.2 ? 1.5 : 0, dt);
      this.distTarget = Vh.T.cam.dist + Math.min(3, spd * 0.12);           // se aleja un poco con la velocidad
    }
    this.side = damp(this.side, this.sideTarget, 8, dt);
    if (Math.abs(this.side) > 0.001) { tgt.x += Math.cos(this.yaw) * this.side; tgt.z -= Math.sin(this.yaw) * this.side; } // al hombro
    const desired = new THREE.Vector3().copy(tgt).add(off);
    // colisión de la cámara: rayo del objetivo a la posición deseada
    let tHit = 1;
    const x0 = Math.min(tgt.x, desired.x) - 0.5, x1 = Math.max(tgt.x, desired.x) + 0.5;
    const z0 = Math.min(tgt.z, desired.z) - 0.5, z1 = Math.max(tgt.z, desired.z) + 0.5;
    const near = this.world.solidsNear(x0, x1, z0, z1, this.tmp);
    const ox = tgt.x, oy = tgt.y, oz = tgt.z;
    const ddx = desired.x - ox, ddy = desired.y - oy, ddz = desired.z - oz;
    for (const s of near) {
      if (s.tag === 'tree' || s.tag === 'deco' || this.libre) continue; // ('deco': arbustos y rocas pequeñas no acercan la cámara)
      let tmin = 0, tmax = 1;
      const slab = (o, d, mn, mx) => {
        if (Math.abs(d) < 1e-6) return o >= mn && o <= mx;
        let t1 = (mn - o) / d, t2 = (mx - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        return tmin <= tmax;
      };
      if (slab(ox, ddx, s.x0 - 0.2, s.x1 + 0.2) && slab(oy, ddy, s.y0 - 0.2, s.y1 + 0.2) && slab(oz, ddz, s.z0 - 0.2, s.z1 + 0.2)) {
        if (tmin > 0.02) tHit = Math.min(tHit, tmin);
      }
    }
    for (const u of [0.3, 0.5, 0.7, 0.85, 1]) { // línea de visión con el terreno
      if (u >= tHit) break;
      if (terrainH(ox + ddx * u, oz + ddz * u) + 0.35 > oy + ddy * u) { tHit = Math.max(0.05, u - 0.12); break; }
    }
    tHit = Math.max(tHit, Math.min(1, 1.6 / Math.max(this.dist, 0.1)));
    desired.set(ox + ddx * tHit, oy + ddy * tHit, oz + ddz * tHit);
    if (this.world.camCaja) this.world.camCaja(tgt, desired); // recintos (santuario): la cámara no se sale
    if (CANOPIES.length && !F && !Vh) this.dodgeCanopy(tgt, desired, dt, snap);
    const gy = terrainH(desired.x, desired.z) + 0.5;
    if (desired.y < gy) desired.y = gy;
    if (this.flightK > 0.01) { // en vuelo: que ni una ladera ni una duna tapen al águila (línea de visión libre)
      let need = 0;
      for (const u of [0.25, 0.5, 0.75, 1]) {
        const x = ox + (desired.x - ox) * u, z = oz + (desired.z - oz) * u, ly = oy + (desired.y - oy) * u;
        need = Math.max(need, (terrainH(x, z) + 1.2 - ly) / u);
      }
      if (need > 0) desired.y += need * this.flightK;
    }
    if (snap) this.pos.copy(desired);
    else {
      const k = (tHit < 1 ? 20 : 12) * (1 - 0.45 * this.flightK); // en vuelo, seguimiento más suave (cinematográfico)
      this.pos.x = damp(this.pos.x, desired.x, k, dt);
      this.pos.y = damp(this.pos.y, desired.y, k, dt);
      this.pos.z = damp(this.pos.z, desired.z, k, dt);
    }
    this.look.set(tgt.x, tgt.y + 0.1, tgt.z);
    this.shakeAmt = damp(this.shakeAmt, 0, 3, dt);
    cam.position.copy(this.pos);
    if (this.shakeAmt > 0.002) {
      // temblor suave: ondas de baja frecuencia (sin ruido aleatorio fotograma a fotograma, que se ve como vibración/desenfoque) y con tope
      this.shakeT = (this.shakeT || 0) + dt;
      const a = Math.min(this.shakeAmt, 0.22) * 0.8, s = this.shakeT;
      cam.position.x += a * (Math.sin(s * 23.1) * 0.6 + Math.sin(s * 37.7 + 1.3) * 0.4);
      cam.position.y += a * (Math.sin(s * 19.3 + 2.1) * 0.6 + Math.sin(s * 41.3 + 0.4) * 0.4);
      cam.position.z += a * (Math.sin(s * 27.9 + 4.2) * 0.6 + Math.sin(s * 33.1 + 2.7) * 0.4);
    }
    cam.lookAt(this.look);
    this.fovKick = damp(this.fovKick, 0, 4, dt);
    this.zoomFov = damp(this.zoomFov, this.zoomTarget, 8, dt);
    const fov = this.fovBase + this.fovKick - this.zoomFov;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
