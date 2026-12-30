import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getParisElevation } from './paris-data.js';
import { DEPARTS, TOUS_LIEUX } from './velo.js?v=20261230i';
import { createMiniCarte } from './velo-carte.js?v=20261230i';
import { createObstacles } from './drone-obstacles.js?v=20261230i';
import { t, isEn, onLangChange } from './i18n.js';

/**
 * ============================================================================
 * MODE DRONE : survoler Paris aux commandes d'un quadricoptère
 * Le drone n'avance qu'en s'inclinant : il prend de l'élan, garde son inertie, se cabre pour freiner.
 * Manches lâchés, il tient sa position malgré le vent. Ses capteurs le freinent devant un mur
 * (Ciné et Normal) ; en Sport et en Course, c'est au pilote de faire attention.
 * Les obstacles sont les triangles réellement affichés (js/drone-obstacles.js).
 * Repère : yaw = atan2(dx, dz), comme le vélo ; tourner à droite fait baisser yaw.
 * ============================================================================
 */

const G = 9.81;
const RAYON = 0.42;
const PLAFOND = 600; // mètres au-dessus du sol
const SORTIE = 12500; // le modèle s'arrête à peu près là
const rad = Math.PI / 180;

// v : vitesse à plat (m/s) ; haut, bas : montée et descente ; angle : inclinaison ; lacet : rotation (°/s)
const MODES = {
  cine: { v: 5, haut: 2.5, bas: 2, angle: 14, lacet: 38, capteurs: true, roulis: 0.05, fov: 58 },
  normal: { v: 14, haut: 5, bas: 4, angle: 26, lacet: 85, capteurs: true, roulis: 0.18, fov: 64 },
  sport: { v: 26, haut: 8, bas: 6, angle: 36, lacet: 120, capteurs: false, roulis: 0.4, fov: 72 },
  course: { v: 42, haut: 16, bas: 14, angle: 55, lacet: 170, capteurs: false, roulis: 0.6, fov: 84 },
};
const ORDRE = Object.keys(MODES);
const VOL_AUTO = 27;

const TOUCHES = {
  KeyW: 'avant', ArrowUp: 'avant', KeyS: 'arriere', ArrowDown: 'arriere', KeyA: 'gauche', KeyD: 'droite',
  ArrowLeft: 'tourneG', ArrowRight: 'tourneD', Space: 'monte', ShiftLeft: 'descend', ShiftRight: 'descend',
  PageUp: 'camHaut', PageDown: 'camBas',
};

const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const lisse = (dt, vitesse) => 1 - Math.exp(-dt * vitesse);

// --- L'appareil -----------------------------------------------------------------------------------

function peint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < col.length; i += 3) c.toArray(col, i);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Un petit quadricoptère de 45 cm : coque, bras, moteurs, hélices et nacelle. L'avant est en +z. */
function creeAppareil() {
  const root = new THREE.Group();
  root.name = 'DroneBalade';
  root.rotation.order = 'YXZ';
  const GRIS = 0x8f959c;
  const FONCE = 0x33373d;
  const l = [
    peint(new THREE.CapsuleGeometry(0.052, 0.13, 6, 14).rotateX(Math.PI / 2).scale(1.05, 0.72, 1), GRIS),
    peint(new THREE.BoxGeometry(0.075, 0.02, 0.13).translate(0, 0.036, -0.02), FONCE),
    peint(new THREE.BoxGeometry(0.06, 0.018, 0.012).translate(0, 0.006, 0.112), 0x15171a),
  ];
  const MOTEURS = [[-0.165, 0.028, 0.135], [0.165, 0.028, 0.135], [-0.165, 0.028, -0.135], [0.165, 0.028, -0.135]];
  for (const [x, y, z] of MOTEURS) {
    const bras = new THREE.CapsuleGeometry(0.0115, 0.15, 3, 8).rotateX(Math.PI / 2).rotateY(Math.atan2(x * 0.75, z * 0.62));
    l.push(peint(bras.translate(x * 0.62, 0.012, z * 0.68), GRIS));
    l.push(peint(new THREE.CylinderGeometry(0.017, 0.02, 0.036, 14).translate(x, y - 0.004, z), FONCE));
    l.push(peint(new THREE.CylinderGeometry(0.006, 0.004, 0.05, 6).translate(x, y - 0.045, z), FONCE));
  }
  root.add(new THREE.Mesh(mergeGeometries(l), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, emissive: 0x20242a, emissiveIntensity: 0.6 })));

  const helices = [];
  const pale = mergeGeometries([0, Math.PI].map((a) => new THREE.BoxGeometry(0.105, 0.0025, 0.013).rotateX(0.2).translate(0.056, 0, 0).rotateY(a)));
  const matPale = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.6 });
  const matDisque = new THREE.MeshBasicMaterial({ color: 0x5b6168, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const disque = new THREE.CircleGeometry(0.108, 28).rotateX(-Math.PI / 2);
  MOTEURS.forEach(([x, y, z], i) => {
    const h = new THREE.Group();
    h.position.set(x, y + 0.018, z);
    const p = new THREE.Mesh(pale, matPale);
    h.add(p, new THREE.Mesh(disque, matDisque));
    h.userData.sens = i === 0 || i === 3 ? 1 : -1;
    root.add(h);
    helices.push(h);
  });
  const nacelle = new THREE.Group();
  nacelle.position.set(0, -0.03, 0.1);
  nacelle.add(new THREE.Mesh(
    mergeGeometries([peint(new THREE.SphereGeometry(0.026, 14, 10), FONCE), peint(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 14).rotateX(Math.PI / 2).translate(0, 0, 0.022), 0x0b0d12)]),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 })
  ));
  root.add(nacelle);
  // Feux de position : rouges devant, verts derrière
  const feux = MOTEURS.map(([x, y, z]) => {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), new THREE.MeshBasicMaterial({ color: z > 0 ? 0xff3b2e : 0x46ff7a, fog: false }));
    f.position.set(x * 1.04, y - 0.03, z * 1.06);
    root.add(f);
    return f;
  });
  // Ombre douce sous l'appareil
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const k = g2.createRadialGradient(32, 32, 2, 32, 32, 31);
  k.addColorStop(0, 'rgba(0,0,0,0.55)');
  k.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = k;
  g2.fillRect(0, 0, 64, 64);
  const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  ombre.name = 'DroneBaladeOmbre';
  ombre.renderOrder = 2;
  root.visible = false;
  ombre.visible = false;
  return { root, helices, nacelle, feux, ombre, matDisque, tour: 0 };
}

// --- Son des rotors ---------------------------------------------------------------------------------

function creeSons(reglage) {
  let ctx = null;
  let sortie;
  let voix = [];
  let souffle;
  let bruit;
  function ouvre() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    if (!ctx) {
      ctx = new Ctor();
      sortie = ctx.createGain();
      sortie.gain.value = 0;
      sortie.connect(ctx.destination);
      const doux = ctx.createBiquadFilter();
      doux.type = 'lowpass';
      doux.frequency.value = 1500;
      doux.connect(sortie);
      // Quatre moteurs jamais tout à fait accordés : c'est ce battement qui fait le bourdonnement
      voix = [1, 1.013, 0.988, 1.021].map((r) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sawtooth';
        g.gain.value = 0.028;
        o.connect(g).connect(doux);
        o.start();
        return { o, r };
      });
      bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = bruit.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = bruit;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 0.5;
      souffle = ctx.createGain();
      souffle.gain.value = 0;
      src.connect(f).connect(souffle).connect(sortie);
      src.start();
    }
    ctx.resume();
  }
  function choc(force) {
    if (ctx?.state !== 'running' || !reglage.on) return;
    const now = ctx.currentTime;
    const s = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    s.buffer = bruit;
    f.type = 'bandpass';
    f.frequency.value = 1900;
    g.gain.setValueAtTime(0.5 * force, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    s.connect(f).connect(g).connect(sortie);
    s.start(now, Math.random(), 0.2);
  }
  function update(regime, vitesse) {
    if (!ctx) return;
    const now = ctx.currentTime;
    sortie.gain.setTargetAtTime(reglage.on && regime > 0.02 ? reglage.volume * 0.55 : 0, now, 0.08);
    voix.forEach(({ o, r }) => o.frequency.setTargetAtTime(40 + 150 * regime * r, now, 0.07));
    souffle.gain.setTargetAtTime(0.03 * regime + 0.22 * borne(vitesse / 40, 0, 1) ** 1.6, now, 0.2);
  }
  return { ouvre, choc, update, coupe: () => ctx?.suspend() };
}

// --- Le mode -----------------------------------------------------------------------------------------

export function createDroneMode({ scene, camera, controller, canvas, cityLife, lighting, meteo, sons, photo, onSyncSunUI, prendTerrain, onStart, onEnd }) {
  const $ = (id) => document.getElementById(id);
  const hud = $('drone-hud');
  const btnOuvrir = $('btn-drone');
  const choix = $('drone-depart');
  const state = {
    active: false, mode: 'normal', vue: 'camera', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, lacet: 0,
    tangage: 0, roulis: 0, nacelle: -14 * rad, regime: 0, pose: false, auto: null, alerte: Infinity, lieu: null, chute: 0, panne: '',
  };
  const touches = {};
  const manche = { avance: 0, cote: 0, monte: 0, tourne: 0 }; // positions lissées, de -1 à 1
  const tactile = { g: [0, 0], d: [0, 0] };
  const pointeur = { id: null, x: 0, y: 0, dx: 0 };
  const audio = creeSons(sons.state);
  const obstacles = createObstacles(scene);
  let appareil = null;
  let terrain = null;
  let carte = null;
  let avant = null;
  let tient = null; // point tenu quand les manches sont lâchés
  let maison = { x: 0, y: 0, z: 0, yaw: 0 };
  let sur = { x: 0, y: 0, z: 0 }; // dernière position tranquille
  let trace = [];
  let horloge = 0;
  let recul = 0; // distance de la caméra derrière le drone
  let presente = 0; // secondes de présentation au décollage, vu de derrière
  let angleVue = 0;
  let dernierChoc = 0;
  let finMessage = 0;
  let rafraichit = 0;
  let lecture = 0;
  let boutonsAvant = [];
  const P = new THREE.Vector3();
  const V1 = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  const sol = (x, z) => Math.max(getParisElevation(x, z), 0.05);
  const inclinaisons = { t: 0, r: 0, vt: 0, vr: 0 };

  // --- Commandes ---

  function manette() {
    const p = [...(navigator.getGamepads?.() || [])].find((g) => g?.connected && g.axes.length >= 4);
    if (!p) return null;
    const a = (i) => (Math.abs(p.axes[i]) < 0.09 ? 0 : (p.axes[i] - Math.sign(p.axes[i]) * 0.09) / 0.91);
    const b = (i) => p.buttons[i]?.value || 0;
    const presse = (i) => b(i) > 0.5 && !boutonsAvant[i];
    if (presse(3)) changeVue();
    if (presse(1)) rentre();
    if (presse(2)) tourneAutour();
    if (presse(4)) setMode(ORDRE[Math.max(0, ORDRE.indexOf(state.mode) - 1)]);
    if (presse(5)) setMode(ORDRE[Math.min(3, ORDRE.indexOf(state.mode) + 1)]);
    boutonsAvant = p.buttons.map((q) => q.value > 0.5);
    // Comme une vraie radiocommande : montée et rotation à gauche, déplacement à droite
    return { tourne: a(0), monte: -a(1), cote: a(2), avance: -a(3), nacelle: b(7) - b(6) };
  }

  function litManches(dt) {
    const k = (n) => (touches[n] ? 1 : 0);
    const m = manette();
    const vise = {
      avance: k('avant') - k('arriere') + (m?.avance || 0) + tactile.d[1],
      cote: k('droite') - k('gauche') + (m?.cote || 0) + tactile.d[0],
      monte: k('monte') - k('descend') + (m?.monte || 0) + tactile.g[1],
      tourne: k('tourneD') - k('tourneG') + (m?.tourne || 0) + tactile.g[0],
    };
    if (state.auto && Object.values(vise).some((v) => Math.abs(v) > 0.15)) finAuto(t('droneManual'));
    for (const n in vise) {
      const c = borne(vise[n], -1, 1);
      // Le clavier est tout ou rien : la commande monte en douceur, comme un pouce sur un manche
      manche[n] += (c - manche[n]) * lisse(dt, c === 0 ? 11 : 5.5);
      if (Math.abs(manche[n]) < 0.004) manche[n] = 0;
    }
    state.nacelle = borne(state.nacelle + (k('camHaut') - k('camBas') + (m?.nacelle || 0)) * 0.9 * dt, -Math.PI / 2, 0.5);
  }

  // --- Vols automatiques : destination, retour, tour d'un monument ---

  function lieuProche(x, z, max) {
    let mieux = null;
    let d = max;
    for (const l of TOUS_LIEUX) {
      const e = Math.hypot(l[0] - x, l[1] - z);
      if (e < d) { d = e; mieux = l; }
    }
    return mieux;
  }
  function setAuto(a, texte) {
    state.auto = a;
    tient = null;
    message(texte, 6);
    syncBoutons();
  }
  function finAuto(texte) {
    if (!state.auto) return;
    state.auto = null;
    tient = null;
    if (texte) message(texte, 4);
    syncBoutons();
  }
  const metres = (d) => (d < 950 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toLocaleString(isEn() ? 'en' : 'fr', { maximumFractionDigits: 1 })} km`);
  function vaVers(x, z) {
    if (state.chute) return;
    if (Math.hypot(x, z) > SORTIE) return;
    setAuto({ type: 'va', x, z, y: Math.max(state.y, sol(x, z) + 70) }, t('droneGoto', { d: metres(Math.hypot(x - state.x, z - state.z)) }));
  }
  function rentre() {
    if (state.chute) return;
    if (state.auto?.type === 'maison') return finAuto(t('droneManual'));
    setAuto({ type: 'maison', x: maison.x, z: maison.z, y: Math.max(state.y, maison.y, sol(maison.x, maison.z) + 60) }, t('droneHome'));
  }
  function tourneAutour() {
    if (state.chute) return;
    if (state.auto?.type === 'tour') return finAuto(t('droneManual'));
    // Le lieu visé par la caméra compte plus que celui d'à côté
    const ux = Math.sin(state.yaw);
    const uz = Math.cos(state.yaw);
    let l = null;
    let note = 900;
    for (const p of TOUS_LIEUX) {
      const dx = p[0] - state.x;
      const dz = p[1] - state.z;
      const d = Math.hypot(dx, dz);
      const n = d * (1.6 - (d > 1 ? (dx * ux + dz * uz) / d : 1));
      if (d < 900 && n < note) { note = n; l = p; }
    }
    if (!l) return message(t('droneNoPlace'), 4);
    const d = Math.hypot(l[0] - state.x, l[1] - state.z);
    const r = borne(d, Math.max(70, l[2] * 0.95), 420);
    setAuto({ type: 'tour', x: l[0], z: l[1], r, y: Math.max(state.y, sol(l[0], l[1]) + 45), angle: Math.atan2(state.x - l[0], state.z - l[1]), l }, t('droneOrbiting', { p: l[isEn() ? 5 : 3] }));
  }

  /** Vitesse voulue par le pilote automatique, et cap à tenir. */
  function pilote(dt, out) {
    const a = state.auto;
    let cx = a.x;
    let cz = a.z;
    let v = VOL_AUTO;
    let y = a.y;
    if (a.type === 'tour') {
      a.angle += (7.5 / a.r) * dt;
      cx = a.x + Math.sin(a.angle) * a.r;
      cz = a.z + Math.cos(a.angle) * a.r;
      out.cap = Math.atan2(a.x - state.x, a.z - state.z);
      const cible = sol(a.x, a.z) + Math.min(35, state.y * 0.35);
      state.nacelle += (borne(Math.atan2(cible - state.y, Math.hypot(a.x - state.x, a.z - state.z)), -1.2, 0.2) - state.nacelle) * lisse(dt, 1.2);
    }
    const dx = cx - state.x;
    const dz = cz - state.z;
    const d = Math.hypot(dx, dz);
    if (a.type !== 'tour') {
      if (d > 6) out.cap = Math.atan2(dx, dz);
      // D'abord prendre de la hauteur, puis avancer
      if (state.y < y - 12) v *= borne(1 - (y - 12 - state.y) / 25, 0, 1);
      if (d < 3 && a.type === 'maison') y = maison.y;
      if (d < 3 && Math.abs(state.y - y) < 1.5) {
        finAuto(t(a.type === 'maison' ? 'droneBack' : 'droneArrived'));
        return;
      }
    }
    v = Math.min(v, d * 0.55 + 0.2);
    if (a.type !== 'tour' && d > 6) v *= borne(1.2 - Math.abs(ecart(out.cap, state.yaw)), 0.1, 1);
    out.x = d > 0.1 ? (dx / d) * v : 0;
    out.z = d > 0.1 ? (dz / d) * v : 0;
    out.y = borne((y - state.y) * 0.8, -5, 7);
    // Un toit, une tour, une colline sur la route : on passe au-dessus
    if (v > 1) {
      const libre = obstacles.devant(state.x, state.y - 1, state.z, out.x / v, 0, out.z / v, 60);
      const relief = sol(state.x + (dx / d) * 40, state.z + (dz / d) * 40) + 14 - state.y;
      if (libre < 58 || relief > 0) {
        out.y = 7;
        const f = borne((Math.min(libre, relief > 0 ? 25 : 60) - 8) / 60, 0, 1);
        out.x *= f;
        out.z *= f;
        if (a.type !== 'maison' || d > 3) a.y = Math.max(a.y, state.y + 6);
      }
    }
  }

  // --- Physique ---

  const bruitVent = (s, k) => Math.sin(s * 0.7 + k) * 0.5 + Math.sin(s * 1.9 + k * 2.3) * 0.3 + Math.sin(s * 4.3 + k * 1.7) * 0.2;
  const VENT = { clair: 0.5, brume: 0.3, neige: 0.8, pluie: 1.3 };

  function vole(dt) {
    horloge += dt;
    const M = MODES[state.mode];
    const auto = Boolean(state.auto);
    const amax = G * Math.tan((auto ? 30 : M.angle) * rad);
    const vmax = auto ? 30 : M.v;
    const frein = (amax * 0.42) / vmax; // traînée de l'air

    if (state.chute > 0) return tombe(dt);

    // Moteurs : ils montent en régime avant le décollage, s'arrêtent une fois posé
    if (state.pose) {
      Object.assign(state, { vx: 0, vy: 0, vz: 0 });
      const veut = manche.monte > 0.2 || auto;
      state.regime += ((veut ? 1 : 0) - state.regime) * lisse(dt, veut ? 2.6 : 1.1);
      inclinaisons.t *= 1 - lisse(dt, 8);
      inclinaisons.r *= 1 - lisse(dt, 8);
      state.tangage = inclinaisons.t;
      state.roulis = inclinaisons.r;
      if (state.regime > 0.72) {
        state.pose = false;
        tient = null;
      }
      return;
    }

    const s = Math.sin(state.yaw);
    const c = Math.cos(state.yaw);
    // L'avant est (s, c) ; la droite du pilote est (-c, s)
    const veut = { x: 0, y: 0, z: 0, cap: null };
    const expo = (v) => v * (0.45 + 0.55 * Math.abs(v)); // fin au centre, franc au bout
    if (auto) pilote(dt, veut);
    if (!state.auto) {
      const f = expo(manche.avance);
      const l = expo(manche.cote);
      const n = Math.max(1, Math.hypot(f, l));
      veut.x = ((s * f - c * l) / n) * M.v;
      veut.z = ((c * f + s * l) / n) * M.v;
      veut.y = manche.monte > 0 ? manche.monte * M.haut : manche.monte * M.bas;
    }
    const plat = Math.hypot(veut.x, veut.z);

    // Manches lâchés : le GPS retient le drone au même point
    const libre = !state.auto && plat < 0.05;
    if (libre && Math.hypot(state.vx, state.vz) < 0.7) {
      tient ||= { x: state.x, z: state.z, y: state.y };
      veut.x = borne((tient.x - state.x) * 1.1, -1.5, 1.5);
      veut.z = borne((tient.z - state.z) * 1.1, -1.5, 1.5);
    } else if (tient) tient = null;
    if (Math.abs(manche.monte) < 0.02 && !state.auto) {
      if (tient) veut.y = borne((tient.y - state.y) * 1.4, -1, 1);
    } else if (tient) tient.y = state.y;

    // Capteurs : la vitesse permise est celle qui laisse le temps de s'arrêter
    state.alerte = Infinity;
    const v3 = Math.hypot(state.vx, state.vy, state.vz);
    const w3 = Math.hypot(veut.x, veut.y, veut.z);
    if (M.capteurs || state.auto) {
      const regarde = (vx, vy, vz, n) => {
        const d = obstacles.devant(state.x, state.y, state.z, vx / n, vy / n, vz / n, 42);
        // Un second rayon, de côté, pour les poteaux et les arêtes
        const cx = -vz / n * 0.5;
        const cz = vx / n * 0.5;
        const e = Math.min(d, obstacles.devant(state.x + cx, state.y, state.z + cz, vx / n, vy / n, vz / n, 42), obstacles.devant(state.x - cx, state.y, state.z - cz, vx / n, vy / n, vz / n, 42));
        if (e < 42) state.alerte = Math.min(state.alerte, e);
        if (e >= 42) return Infinity;
        // Trop près : le drone recule de lui-même
        return e < 2.2 ? (e - 2.2) * 0.9 : Math.sqrt(2 * 3.2 * (e - 2.2));
      };
      if (w3 > 0.4) {
        const f = Math.min(1, regarde(veut.x, veut.y, veut.z, w3) / w3);
        veut.x *= f;
        veut.z *= f;
        if (veut.y > 0 || plat > 0.4) veut.y *= f;
      }
      if (v3 > 2.5) {
        const vmaxi = Math.max(0, regarde(state.vx, state.vy, state.vz, v3));
        if (vmaxi < v3) {
          const f = vmaxi / v3;
          // Freine franchement sur l'axe du mouvement
          veut.x = Math.abs(veut.x) > Math.abs(state.vx * f) ? state.vx * f : veut.x;
          veut.z = Math.abs(veut.z) > Math.abs(state.vz * f) ? state.vz * f : veut.z;
        }
      }
    }
    const hauteur = state.y - sol(state.x, state.z);
    // Ralentit à l'approche du sol ou d'un toit, pour se poser en douceur
    if (veut.y < 0) veut.y = Math.max(veut.y, -0.45 - Math.max(0, Math.min(hauteur, obstacles.devant(state.x, state.y, state.z, 0, -1, 0, 20)) - 0.9) * 0.9);
    if (hauteur > PLAFOND && veut.y > 0) veut.y = 0;
    if (Math.hypot(state.x, state.z) > SORTIE) {
      const n = Math.hypot(state.x, state.z);
      veut.x = (-state.x / n) * 6;
      veut.z = (-state.z / n) * 6;
      message(t('droneEdge'), 3);
    }

    // Pour avancer, il faut s'incliner : accélération voulue, puis angle, puis accélération réelle
    const force = VENT[meteo.state.kind] ?? 0.5;
    const haut = borne(hauteur / 60, 0.35, 1.4);
    const wx = bruitVent(horloge, 1) * force * haut;
    const wz = bruitVent(horloge, 4) * force * haut;
    const gain = state.mode === 'cine' && !state.auto ? 1.1 : 1.9;
    let ax = (veut.x - state.vx) * gain + state.vx * frein;
    let az = (veut.z - state.vz) * gain + state.vz * frein;
    const n = Math.hypot(ax, az);
    if (n > amax) { ax *= amax / n; az *= amax / n; }
    const versAvant = ax * s + az * c;
    const versDroite = -ax * c + az * s;
    // Le corps suit avec un petit retard et un léger dépassement
    const ressort = (cle, vit, cible) => {
      const w = state.mode === 'cine' ? 6 : 10;
      inclinaisons[vit] += ((cible - inclinaisons[cle]) * w * w - inclinaisons[vit] * 1.5 * w) * dt;
      inclinaisons[cle] += inclinaisons[vit] * dt;
    };
    ressort('t', 'vt', Math.atan(versAvant / G));
    ressort('r', 'vr', Math.atan(versDroite / G));
    state.tangage = inclinaisons.t;
    state.roulis = inclinaisons.r;
    const fa = G * Math.tan(inclinaisons.t);
    const fd = G * Math.tan(inclinaisons.r);
    state.vx += (s * fa - c * fd - state.vx * frein + wx) * dt;
    state.vz += (c * fa + s * fd - state.vz * frein + wz) * dt;
    const ay = borne((veut.y - state.vy) * 3.2, -7, state.mode === 'course' ? 14 : 8);
    state.vy += (ay + bruitVent(horloge, 9) * force * 0.25) * dt;
    state.regime += (borne(0.72 + ay * 0.035 + Math.abs(inclinaisons.t) * 0.25 + Math.abs(inclinaisons.r) * 0.2, 0.4, 1.3) - state.regime) * lisse(dt, 9);

    // Rotation
    let tourne = -manche.tourne * Math.abs(manche.tourne) ** 0.4 * M.lacet * rad;
    if (pointeur.dx) {
      tourne += (pointeur.dx * 0.0021) / Math.max(dt, 0.008);
      pointeur.dx = 0;
    }
    if (veut.cap !== null) tourne = borne(ecart(veut.cap, state.yaw) * 1.8, -1.1, 1.1);
    state.lacet += (tourne - state.lacet) * lisse(dt, 8);
    state.yaw = ecart(state.yaw + state.lacet * dt, 0);

    deplace(dt);
  }

  /** Avance par petits pas, sans traverser les murs. */
  function deplace(dt) {
    const v = Math.hypot(state.vx, state.vy, state.vz);
    const pas = Math.max(1, Math.ceil((v * dt) / (RAYON * 0.7)));
    for (let i = 0; i < pas; i++) {
      P.set(state.x + (state.vx * dt) / pas, state.y + (state.vy * dt) / pas, state.z + (state.vz * dt) / pas);
      const contact = obstacles.repousse(P, RAYON);
      const bas = sol(P.x, P.z) + 0.12;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      if (contact) [nx, ny, nz] = [contact.x, contact.y, contact.z];
      if (P.y < bas) {
        P.y = bas;
        [nx, ny, nz] = [0, 1, 0];
      }
      state.x = P.x;
      state.y = P.y;
      state.z = P.z;
      if (!nx && !ny && !nz) continue;
      const vn = state.vx * nx + state.vy * ny + state.vz * nz;
      if (vn >= 0) continue;
      // Posé en douceur sur le sol ou sur un toit
      if (ny > 0.75 && vn > -2.2) {
        state.vy = 0;
        if (Math.hypot(state.vx, state.vz) < 1.2 && (manche.monte < -0.1 || state.auto?.type === 'maison')) {
          if (state.auto) finAuto();
          state.pose = true;
          tient = null;
          message(t('droneLanded'), 4);
        }
        return;
      }
      const rebond = contact?.arbre ? 1.1 : 1.35;
      state.vx -= nx * vn * rebond;
      state.vy -= ny * vn * rebond;
      state.vz -= nz * vn * rebond;
      inclinaisons.vt += (Math.random() - 0.5) * Math.min(9, -vn);
      inclinaisons.vr += (Math.random() - 0.5) * Math.min(9, -vn);
      if (horloge - dernierChoc > 0.35 && vn < -0.8) {
        dernierChoc = horloge;
        audio.choc(borne(-vn / 9, 0.15, 1));
      }
      if (vn < -9) return casse();
    }
    if (v < 3 && !state.pose && state.alerte > 4) Object.assign(sur, { x: state.x, y: state.y, z: state.z });
  }

  /** Choc violent : hélices brisées, le drone tombe, puis un autre décolle. */
  function casse() {
    finAuto();
    state.chute = 2.6;
    state.regime = 0;
    message(t('droneCrash'), 4);
    syncBoutons();
  }
  function tombe(dt) {
    state.chute -= dt;
    state.vy -= G * dt;
    state.vx *= 1 - 0.4 * dt;
    state.vz *= 1 - 0.4 * dt;
    P.set(state.x + state.vx * dt, state.y + state.vy * dt, state.z + state.vz * dt);
    const contact = obstacles.repousse(P, RAYON * 0.6);
    const bas = sol(P.x, P.z) + 0.1;
    if (contact || P.y < bas) {
      P.y = Math.max(P.y, bas);
      state.vx *= 0.5;
      state.vz *= 0.5;
      state.vy = Math.abs(state.vy) > 2 ? Math.abs(state.vy) * 0.25 : 0;
    } else {
      inclinaisons.t += 5.5 * dt;
      inclinaisons.r += 3.4 * dt;
    }
    state.tangage = inclinaisons.t;
    state.roulis = inclinaisons.r;
    Object.assign(state, { x: P.x, y: P.y, z: P.z });
    if (state.chute > 0) return;
    // Un drone de rechange, un peu au-dessus de la dernière position tranquille
    pose(sur.x, Math.max(sur.y, sol(sur.x, sur.z) + 8), sur.z, state.yaw);
    message(t('droneSpare'), 4);
  }

  /** Place le drone en vol, moteurs lancés, hors de tout bâtiment. */
  function pose(x, y, z, yaw) {
    Object.assign(state, { x, y: Math.max(y, sol(x, z) + 2), z, yaw, vx: 0, vy: 0, vz: 0, lacet: 0, pose: false, chute: 0, regime: 0.72, auto: null, alerte: Infinity });
    Object.assign(inclinaisons, { t: 0, r: 0, vt: 0, vr: 0 });
    Object.keys(manche).forEach((k) => { manche[k] = 0; });
    tient = null;
    obstacles.suit(state.x, state.y, state.z, true);
    // Pris dans un immeuble : on remonte à l'air libre
    for (let i = 0; i < 40; i++) {
      const haut = obstacles.devant(state.x, state.y, state.z, 0, 1, 0, 70);
      P.set(state.x, state.y, state.z);
      if (haut >= 70 && !obstacles.repousse(P, 1.5)) break;
      state.y += haut < 70 ? haut + 2.5 : 2.5;
      if (i % 5 === 4) obstacles.suit(state.x, state.y, state.z, true);
    }
    Object.assign(sur, { x: state.x, y: state.y, z: state.z });
    angleVue = yaw;
  }

  // --- Image ---

  function poseCamera(dt) {
    const M = MODES[state.mode];
    const derriere = state.vue === 'suivi' || state.chute > 0 || presente > 0;
    presente = Math.max(0, presente - dt);
    recul += ((derriere ? 1 : 0) - recul) * lisse(dt, derriere ? 5 : 3.2);
    if (derriere && recul > 0.995) recul = 1;
    if (!derriere && recul < 0.02) recul = 0;
    const course = state.mode === 'course' && !state.auto;
    const roulis = state.chute > 0 ? 0 : state.roulis * (state.auto ? 0.1 : M.roulis) * (1 - recul * 0.8);
    // Nacelle stabilisée ; en Course, la caméra est vissée au châssis, un peu relevée
    const fixe = course && !recul ? -state.tangage * 0.35 + 16 * rad : 0;
    const pitch = state.nacelle + fixe;
    const secoue = state.regime > 0.1 ? Math.sin(horloge * 31) * 0.0005 * (1 + Math.hypot(state.vx, state.vz) * 0.05) : 0;

    const { root, helices, nacelle, feux, ombre, matDisque } = appareil;
    root.position.set(state.x, state.y, state.z);
    root.rotation.set(state.tangage, state.yaw, state.roulis);
    nacelle.rotation.x = -state.nacelle - state.tangage;
    appareil.tour += state.regime * 62 * dt;
    helices.forEach((h) => { h.rotation.y = appareil.tour * h.userData.sens; });
    matDisque.opacity = 0.3 * borne(state.regime, 0, 1);
    const clignote = (horloge % 1.2) < 0.12;
    feux.forEach((f, i) => f.scale.setScalar(i > 1 && clignote ? 2.2 : 1));

    angleVue += ecart(state.yaw, angleVue) * lisse(dt || 1, 3.4);
    let d = 0;
    if (recul) {
      // Vue de derrière : la caméra se rapproche s'il y a un mur dans son dos
      const s = Math.sin(angleVue);
      const c = Math.cos(angleVue);
      const incl = borne(0.3 - state.nacelle * 0.5, 0.05, 1.3);
      V1.set(-s * Math.cos(incl), Math.sin(incl), -c * Math.cos(incl));
      const loin = (1.75 + Math.hypot(state.vx, state.vz) * 0.018) * recul;
      d = Math.min(loin, Math.max(0, obstacles.devant(state.x, state.y, state.z, V1.x, V1.y, V1.z, loin + 0.5) - 0.4));
      V1.multiplyScalar(d);
    } else V1.set(0, 0, 0);
    camera.position.set(state.x + V1.x, state.y + V1.y, state.z + V1.z);
    camera.position.y = Math.max(camera.position.y, sol(camera.position.x, camera.position.z) + 0.25);
    const cap = angleVue * recul + (state.yaw + ecart(angleVue, state.yaw) * recul) * (1 - recul);
    euler.set(borne(pitch, -Math.PI / 2 + 0.001, 1.2) + secoue, (recul > 0.99 ? angleVue : recul ? cap : state.yaw) + Math.PI, -roulis);
    camera.quaternion.setFromEuler(euler);
    root.visible = d > 0.85;
    root.children[0].material.emissiveIntensity = 0.6 + (lighting.state.nightFactor || 0) * 1.6;
    const h = state.y - sol(state.x, state.z);
    ombre.visible = root.visible && h < 14 && !lighting.state.nightFactor;
    if (ombre.visible) {
      ombre.position.set(state.x, sol(state.x, state.z) + 0.06, state.z);
      ombre.scale.setScalar(0.55 + h * 0.06);
      ombre.material.opacity = borne(1 - h / 14, 0, 1);
    }
    const fov = M.fov + (state.auto ? 0 : Math.hypot(state.vx, state.vz) * 0.12);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov += (fov - camera.fov) * lisse(dt, 4);
      camera.updateProjectionMatrix();
    }
  }

  // --- Affichage ---

  function message(texte, duree = 6) {
    $('drone-message').textContent = texte;
    $('drone-message').hidden = !texte;
    finMessage = performance.now() + duree * 1000;
  }
  function afficheLieu(l) {
    if (l === state.lieu && l) return;
    state.lieu = l;
    $('drone-lieu').hidden = !l;
    if (!l) return;
    $('drone-lieu-nom').textContent = l[isEn() ? 5 : 3];
    $('drone-lieu-texte').textContent = l[isEn() ? 6 : 4];
  }
  function affiche() {
    const h = Math.max(0, state.y - sol(state.x, state.z));
    const v = Math.hypot(state.vx, state.vz) * 3.6;
    $('drone-alt').textContent = h < 9.95 ? h.toFixed(1).replace('.', isEn() ? '.' : ',') : Math.round(h);
    $('drone-vitesse').textContent = Math.round(v);
    $('drone-distance').textContent = metres(Math.hypot(state.x - maison.x, state.z - maison.z));
    const a = $('drone-alerte');
    const pres = state.alerte < 11 && !state.pose && !state.chute;
    a.hidden = !pres;
    if (pres) {
      a.textContent = `⚠ ${t('droneObstacle')} ${Math.round(state.alerte)} m`;
      a.classList.toggle('proche', state.alerte < 5);
    }
    if (finMessage && performance.now() > finMessage) {
      $('drone-message').hidden = true;
      finMessage = 0;
    }
    afficheLieu(state.auto?.type === 'tour' ? state.auto.l : h < 260 ? lieuProche(state.x, state.z, 190) : null);
    syncHeure();
    const n = trace.length;
    if (!n || Math.hypot(trace[n - 2] - state.x, trace[n - 1] - state.z) > 12) {
      trace.push(state.x, state.z);
      if (trace.length > 1600) trace.splice(0, 400);
    }
  }
  function syncBoutons() {
    document.querySelectorAll('[data-drone-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.droneMode === state.mode)));
    $('drone-vue').setAttribute('aria-pressed', String(state.vue === 'suivi'));
    $('drone-tour').setAttribute('aria-pressed', String(state.auto?.type === 'tour'));
    $('drone-retour').setAttribute('aria-pressed', String(state.auto?.type === 'maison'));
  }
  function setMode(m) {
    if (!MODES[m] || m === state.mode) return;
    state.mode = m;
    message(t(`droneMode_${m}`), 5);
    syncBoutons();
  }
  function changeVue() {
    presente = 0;
    state.vue = state.vue === 'camera' ? 'suivi' : 'camera';
    syncBoutons();
  }
  function agranditCarte() {
    carte.bascule();
    $('drone-carte-cadre').classList.toggle('grande', carte.etat.grande);
    $('drone-carte-taille').setAttribute('aria-pressed', String(carte.etat.grande));
  }

  // --- Photo et heure ---

  /** L'image enregistrée est recalculée en haute définition, sans les boutons. */
  function prendPhoto() {
    photo.instantane((texte) => message(texte, 5));
    hud.classList.remove('eclair');
    void hud.offsetWidth;
    hud.classList.add('eclair');
  }
  const champHeure = $('drone-heure');
  let heureJour = 15;
  function regleHeure(h) {
    lighting.state.isPlaying = false;
    lighting.setTimeOfDay(h);
    onSyncSunUI?.();
    syncHeure();
  }
  function syncHeure() {
    const h = lighting.state.hour;
    const m = String(Math.floor((h % 1) * 60 + 0.01)).padStart(2, '0');
    champHeure.value = h;
    $('drone-heure-val').textContent = isEn() ? `${Math.floor(h)}:${m}` : `${Math.floor(h)} h ${m}`;
    $('drone-soleil').textContent = lighting.state.isPlaying ? '❚❚' : '▶';
    $('drone-soleil').setAttribute('aria-pressed', String(Boolean(lighting.state.isPlaying)));
  }
  function jourNuit() {
    const nuit = lighting.state.hour >= 20;
    if (!nuit) heureJour = lighting.state.hour;
    regleHeure(nuit ? heureJour : 21.5);
    message(t(nuit ? 'droneDay' : 'droneNight'), 3);
  }
  champHeure.addEventListener('input', () => regleHeure(Number(champHeure.value)));
  champHeure.addEventListener('change', () => champHeure.blur());

  // --- Départs ---

  function remplitDeparts() {
    choix.replaceChildren(new Option(t('droneStartChoose'), ''), ...DEPARTS.map((d) => new Option(d[isEn() ? 5 : 4], d[0])));
    choix.value = '';
  }
  /** Décolle d'un quartier, face au monument le plus proche. */
  function vaA(cle) {
    const d = DEPARTS.find((p) => p[0] === cle);
    if (!d) return;
    const l = lieuProche(d[1], d[2], 1500);
    decolle(d[1], sol(d[1], d[2]) + 32, d[2], l ? Math.atan2(l[0] - d[1], l[1] - d[2]) : d[3]);
  }
  function decolle(x, y, z, yaw) {
    pose(x, y, z, yaw);
    maison = { x: state.x, y: state.y, z: state.z, yaw };
    trace = [];
    recul = 1;
    presente = 2.4;
    state.nacelle = -14 * rad;
    afficheLieu(null);
    syncBoutons();
  }
  choix.addEventListener('change', () => {
    if (choix.value) vaA(choix.value);
    choix.value = '';
    choix.blur();
  });

  async function start() {
    if (state.active) return;
    if (!cityLife.getNetwork()) {
      btnOuvrir.disabled = true;
      for (let k = 0; k < 100 && !cityLife.getNetwork(); k++) await new Promise((r) => setTimeout(r, 200));
      btnOuvrir.disabled = false;
      if (!cityLife.getNetwork() || state.active) return;
    }
    onStart?.();
    if (controller.state.mode === 'fps') controller.setMode('orbit', { preservePosition: true });
    controller.cancelFlight();
    avant = { fov: camera.fov };
    // On décolle de là où l'on regardait, sans changer d'endroit
    const dir = camera.getWorldDirection(V1);
    const cible = controller.orbit.target;
    const h = camera.position.y - sol(camera.position.x, camera.position.z);
    let depart = [camera.position.x, camera.position.y, camera.position.z];
    if (h > 260) {
      const f = Math.min(1, 160 / Math.max(1, Math.hypot(camera.position.x - cible.x, camera.position.z - cible.z)));
      const x = cible.x + (camera.position.x - cible.x) * f;
      const z = cible.z + (camera.position.z - cible.z) * f;
      depart = [x, sol(x, z) + 110, z];
    } else if (h < 12) depart[1] += 12;
    const yaw = Math.hypot(dir.x, dir.z) > 0.05 ? Math.atan2(dir.x, dir.z) : 0;
    controller.setExternalCameraControl(true);
    if (!appareil) {
      appareil = creeAppareil();
      scene.add(appareil.root, appareil.ombre);
    }
    if (!terrain) {
      terrain = prendTerrain();
      carte = createMiniCarte({ canvas: $('drone-carte'), terrain, network: cityLife.getNetwork(), lieux: TOUS_LIEUX, onChoix: vaVers, PREF: 'paris3d-drone-carte', depart: 0.26 });
    }
    Object.keys(touches).forEach((k) => { touches[k] = false; });
    Object.assign(state, { active: true, mode: 'normal', vue: 'camera' });
    hud.hidden = false;
    document.body.classList.add('drone-actif');
    document.activeElement?.blur?.();
    audio.ouvre();
    decolle(...depart, yaw);
    message(t(matchMedia('(pointer: coarse)').matches ? 'droneHelpTouch' : 'droneHelp'), 14);
    poseCamera(0);
    affiche();
  }

  function stop() {
    if (!state.active) return;
    state.active = false;
    state.auto = null;
    appareil.root.visible = false;
    appareil.ombre.visible = false;
    audio.coupe();
    hud.hidden = true;
    document.body.classList.remove('drone-actif');
    camera.fov = avant.fov;
    camera.updateProjectionMatrix();
    // La vue aérienne reprend là où le drone s'est arrêté
    const s = Math.sin(state.yaw);
    const c = Math.cos(state.yaw);
    camera.position.set(state.x, Math.max(state.y, sol(state.x, state.z) + 25), state.z);
    const loin = borne((camera.position.y - sol(state.x, state.z)) * 2, 60, 300);
    const cible = new THREE.Vector3(state.x + s * loin, sol(state.x + s * loin, state.z + c * loin) + 10, state.z + c * loin);
    camera.lookAt(cible);
    controller.setExternalCameraControl(false, cible);
    controller.orbit.update();
    onEnd?.();
    btnOuvrir.focus({ preventScroll: true });
  }

  function update(dt) {
    if (!state.active) return;
    const total = Math.min(dt, 0.12);
    litManches(total);
    const pas = Math.max(1, Math.ceil(total / 0.017));
    for (let i = 0; i < pas; i++) vole(total / pas);
    obstacles.suit(state.x, state.y, state.z);
    poseCamera(total);
    audio.update(state.regime, Math.hypot(state.vx, state.vy, state.vz));
    rafraichit -= dt;
    if (rafraichit <= 0) {
      rafraichit = 0.06;
      terrain.releve(state.x, state.z, cityLife.getNetwork());
      const a = state.auto;
      carte.dessine(state, { trace, route: a && a.type !== 'tour' ? [state.x, state.z, a.x, a.z] : null, but: a ? [a.x, a.z] : null });
    }
    lecture -= dt;
    if (lecture <= 0) {
      lecture = 0.12;
      affiche();
    }
  }

  // --- Clavier, souris, doigts ---

  window.addEventListener('keydown', (e) => {
    if (!state.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab' || (e.key === 'Enter' && e.target?.closest?.('#drone-hud button'))) return;
    if (e.target === choix && e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    const touche = TOUCHES[e.code];
    if (touche) {
      e.preventDefault();
      touches[touche] = true;
    } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') carte.zoome(1.25);
    else if (e.key === '-' || e.code === 'NumpadSubtract') carte.zoome(0.8);
    else if (e.repeat) return;
    else if (/^(Digit|Numpad)[1-4]$/.test(e.code)) setMode(ORDRE[e.code.at(-1) - 1]);
    else if (e.code === 'KeyV') changeVue();
    else if (e.code === 'KeyP') prendPhoto();
    else if (e.code === 'KeyN') jourNuit();
    else if (e.code === 'KeyO') tourneAutour();
    else if (e.code === 'KeyR') rentre();
    else if (e.key?.toLowerCase() === 'm') agranditCarte();
    else if (e.key === 'Escape') {
      if (carte.etat.grande) agranditCarte();
      else stop();
    }
  }, true);
  window.addEventListener('keyup', (e) => {
    const touche = TOUCHES[e.code];
    if (!touche) return;
    touches[touche] = false;
    // Sinon la barre d'espace appuierait aussi sur le dernier bouton cliqué
    if (state.active && e.code === 'Space') e.preventDefault();
  }, true);
  const lacheTout = () => {
    Object.keys(touches).forEach((k) => { touches[k] = false; });
    pointeur.id = null;
  };
  window.addEventListener('blur', lacheTout);

  canvas.addEventListener('pointerdown', (e) => {
    if (state.active) Object.assign(pointeur, { id: e.pointerId, x: e.clientX, y: e.clientY });
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.active || pointeur.id !== e.pointerId) return;
    if (state.auto?.type !== 'tour') {
      if (!state.auto && !state.chute) pointeur.dx -= e.clientX - pointeur.x;
      state.nacelle = borne(state.nacelle - (e.clientY - pointeur.y) * 0.0032, -Math.PI / 2, 0.5);
    }
    Object.assign(pointeur, { x: e.clientX, y: e.clientY });
  });
  const lache = (e) => { if (pointeur.id === e.pointerId) pointeur.id = null; };
  window.addEventListener('pointerup', lache);
  window.addEventListener('pointercancel', lache);
  canvas.addEventListener('wheel', (e) => {
    if (!state.active) return;
    e.preventDefault();
    state.nacelle = borne(state.nacelle - Math.sign(e.deltaY) * 0.07, -Math.PI / 2, 0.5);
  }, { passive: false });

  // Deux manches sous les pouces, sur téléphone et tablette
  hud.querySelectorAll('[data-manche]').forEach((zone) => {
    const valeur = tactile[zone.dataset.manche];
    const bille = zone.firstElementChild;
    let doigt = null;
    const bouge = (e) => {
      if (doigt !== e.pointerId) return;
      const b = zone.getBoundingClientRect();
      const r = b.width / 2;
      let x = (e.clientX - b.left - r) / (r * 0.75);
      let y = -(e.clientY - b.top - r) / (r * 0.75);
      const n = Math.max(1, Math.hypot(x, y));
      x /= n;
      y /= n;
      valeur[0] = Math.abs(x) < 0.12 ? 0 : x;
      valeur[1] = Math.abs(y) < 0.12 ? 0 : y;
      bille.style.transform = `translate(${x * r * 0.6}px, ${-y * r * 0.6}px)`;
    };
    zone.addEventListener('pointerdown', (e) => {
      doigt = e.pointerId;
      zone.setPointerCapture(doigt);
      bouge(e);
    });
    zone.addEventListener('pointermove', bouge);
    for (const n of ['pointerup', 'pointercancel']) {
      zone.addEventListener(n, () => {
        doigt = null;
        valeur[0] = valeur[1] = 0;
        bille.style.transform = '';
      });
    }
  });

  btnOuvrir.addEventListener('click', start);
  const bouton = (el, action) => el.addEventListener('click', (e) => {
    action();
    if (e.detail) e.currentTarget.blur();
  });
  document.querySelectorAll('[data-drone-mode]').forEach((b) => bouton(b, () => setMode(b.dataset.droneMode)));
  bouton($('drone-vue'), changeVue);
  bouton($('drone-tour'), tourneAutour);
  bouton($('drone-retour'), rentre);
  bouton($('drone-photo'), prendPhoto);
  bouton($('drone-soleil'), () => {
    lighting.state.isPlaying = !lighting.state.isPlaying;
    onSyncSunUI?.();
    syncHeure();
  });
  bouton($('drone-quitter'), stop);
  bouton($('drone-carte-plus'), () => carte.zoome(1.4));
  bouton($('drone-carte-moins'), () => carte.zoome(1 / 1.4));
  bouton($('drone-carte-taille'), agranditCarte);
  bouton($('drone-carte-nord'), () => {
    carte.oriente();
    $('drone-carte-nord').setAttribute('aria-pressed', String(carte.etat.nord));
  });
  function syncLang() {
    btnOuvrir.title = t('droneButton');
    choix.setAttribute('aria-label', t('droneStartChoose'));
    $('drone-soleil').title = t('droneSunPlay');
    $('drone-soleil').setAttribute('aria-label', t('droneSunPlay'));
    remplitDeparts();
    if (state.active) {
      const l = state.lieu;
      state.lieu = null;
      afficheLieu(l);
    }
  }
  onLangChange(syncLang);
  syncLang();

  return { state, start, stop, update, setMode, changeVue, tourneAutour, rentre, vaVers, vaA, pose, touches, obstacles, inclinaisons, carte: () => carte, maison: () => maison };
}
