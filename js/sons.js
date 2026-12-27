import { SEINE_POINTS, distanceToPolyline } from './paris-data.js';

/**
 * ============================================================================
 * SONS DE LA VILLE, entièrement fabriqués par le navigateur (aucun fichier à charger).
 * Pluie, vent, clapotis de la Seine, circulation, oiseaux, mouettes, cloches et pas :
 * chaque son dépend de l'endroit, de l'altitude, de l'heure et de la météo.
 * ============================================================================
 */

const PREF_KEY = 'paris3d-sons';

// [x, z, rayon] : jardins où chantent les oiseaux
const PARCS = [
  [-1300, -30, 380], [-900, 190, 160], [-3420, 880, 420], [-4050, 230, 190], [-590, 1850, 360], [-110, 90, 150],
  [-2640, -1760, 200], [2760, -1750, 380], [1090, 2200, 330], [1520, 870, 90], [-6900, -200, 1500], [-2250, -480, 260],
];
// [x, z, note fondamentale en Hz, coups] : clochers
const CLOCHERS = [
  [360, 1156, 92.5, 5], [-144, -2597, 65.4, 4], [-740, 1380, 110, 4], [0, 0, 123.5, 3], [-839, 1062, 146.8, 3],
];
const PORTEE_CLOCHE = 750;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function noiseBuffer(ctx, seconds, kind) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let b = 0;
  let p0 = 0;
  let p1 = 0;
  let p2 = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'brun') {
      b = (b + 0.02 * w) / 1.02;
      d[i] = b * 3.2;
    } else {
      p0 = 0.99765 * p0 + w * 0.099046;
      p1 = 0.963 * p1 + w * 0.2965164;
      p2 = 0.57 * p2 + w * 1.0526913;
      d[i] = (p0 + p1 + p2 + w * 0.1848) * 0.16;
    }
  }
  // Raccord sans clic entre la fin et le début de la boucle
  const f = Math.floor(ctx.sampleRate * 0.25);
  for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[n - f + i] * (1 - i / f);
  const out = ctx.createBuffer(1, n - f, ctx.sampleRate);
  out.copyToChannel(d.subarray(0, n - f), 0);
  return out;
}

// Petits événements semés au hasard dans une boucle : gouttes, clapotis
function grainBuffer(ctx, seconds, count, fMin, fMax, length, glide) {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let k = 0; k < count; k++) {
    const start = Math.floor(Math.random() * n);
    const f0 = fMin * (fMax / fMin) ** Math.random();
    const len = Math.floor(ctx.sampleRate * length * (0.5 + Math.random()));
    const amp = 0.15 + 0.85 * Math.random() ** 3;
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      phase += (2 * Math.PI * f0 * (1 + glide * t)) / ctx.sampleRate;
      d[(start + i) % n] += Math.sin(phase) * amp * Math.min(1, i / 40) * (1 - t) ** 3;
    }
  }
  return buf;
}

/** Graphe audio. Séparé du reste pour pouvoir être rendu hors ligne lors des contrôles. */
export function createSoundEngine(ctx, destination) {
  const master = ctx.createGain();
  master.gain.value = 0;
  const muffle = ctx.createBiquadFilter(); // neige et intérieurs : aigus étouffés
  muffle.type = 'lowpass';
  muffle.frequency.value = 18000;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  muffle.connect(master).connect(limiter).connect(destination);

  const brown = noiseBuffer(ctx, 9, 'brun');
  const pink = noiseBuffer(ctx, 7, 'rose');
  const beds = {};
  function bed(name, buffer, filters, { rate = 1, lfo = 0, lfoHz = 0.1 } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.playbackRate.value = rate;
    let node = src;
    filters.forEach(([type, frequency, Q = 0.7]) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = frequency;
      f.Q.value = Q;
      node = node.connect(f);
    });
    if (lfo > 0) {
      const g = ctx.createGain();
      g.gain.value = 1 - lfo;
      const osc = ctx.createOscillator();
      osc.frequency.value = lfoHz;
      const depth = ctx.createGain();
      depth.gain.value = lfo;
      osc.connect(depth).connect(g.gain);
      osc.start();
      node = node.connect(g);
    }
    const gain = ctx.createGain();
    gain.gain.value = 0;
    node.connect(gain).connect(muffle);
    src.start();
    beds[name] = gain;
  }
  bed('pluie', pink, [['highpass', 700], ['lowpass', 7500]]);
  bed('gouttes', grainBuffer(ctx, 5, 420, 1400, 4200, 0.02, 0.4), [['lowpass', 6000]]);
  bed('vent', brown, [['bandpass', 420, 0.6]], { rate: 0.8, lfo: 0.4, lfoHz: 0.13 });
  bed('eau', brown, [['lowpass', 720], ['highpass', 90]], { rate: 1.2, lfo: 0.35, lfoHz: 0.31 });
  bed('clapotis', grainBuffer(ctx, 11, 60, 260, 620, 0.09, 0.9), [['lowpass', 1500]]);
  bed('ville', brown, [['lowpass', 520], ['highpass', 55]], { rate: 1, lfo: 0.15, lfoHz: 0.07 });

  function out(volume, pan) {
    const g = ctx.createGain();
    g.gain.value = volume;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p).connect(muffle);
    } else {
      g.connect(muffle);
    }
    return g;
  }

  // Cloche : partiels inharmoniques, les graves s'éteignent en dernier
  const PARTIELS = [[0.5, 0.7, 1], [1, 1, 0.75], [1.19, 0.6, 0.6], [1.5, 0.35, 0.45], [2, 0.75, 0.42], [2.51, 0.3, 0.26], [3.01, 0.26, 0.2], [4.17, 0.16, 0.12]];
  function cloche(t, hz, volume, pan) {
    const dest = out(volume, pan);
    const dur = 7.5;
    PARTIELS.forEach(([ratio, amp, life]) => {
      const o = ctx.createOscillator();
      o.frequency.value = hz * 2 * ratio;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * 0.22, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0002, t + dur * life + 0.5);
      o.connect(g).connect(dest);
      o.start(t);
      o.stop(t + dur * life + 0.6);
    });
  }

  function siffle(t, f0, f1, length, dest, type = 'sine') {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + length * 0.2);
    g.gain.linearRampToValueAtTime(0, t + length);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + length + 0.02);
  }
  function oiseau(t, volume, pan) {
    const dest = out(volume, pan);
    const base = 2600 + Math.random() * 1800;
    const n = 3 + Math.floor(Math.random() * 6);
    let at = t;
    for (let i = 0; i < n; i++) {
      const f = base * (0.85 + Math.random() * 0.35);
      const len = 0.05 + Math.random() * 0.09;
      siffle(at, f, f * (0.75 + Math.random() * 0.6), len, dest);
      at += len + 0.03 + Math.random() * 0.09;
    }
  }
  function mouette(t, volume, pan) {
    const dest = out(volume, pan);
    const soft = ctx.createBiquadFilter();
    soft.type = 'bandpass';
    soft.frequency.value = 1700;
    soft.Q.value = 1.1;
    soft.connect(dest);
    let at = t;
    for (let i = 0, n = 2 + Math.floor(Math.random() * 3); i < n; i++) {
      const f = 1250 + Math.random() * 250;
      siffle(at, f, f * 0.66, 0.3, soft, 'sawtooth');
      at += 0.38 + Math.random() * 0.1;
    }
  }
  function bruit(t, buffer, length, type, hz, volume, pan0, pan1, attack) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + length * attack);
    g.gain.linearRampToValueAtTime(0, t + length);
    let node = src.connect(f).connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(pan0, t);
      p.pan.linearRampToValueAtTime(pan1, t + length);
      node = node.connect(p);
    }
    node.connect(muffle);
    src.start(t, Math.random() * 3);
    src.stop(t + length + 0.05);
  }
  function voiture(t, volume, mouille) {
    const side = Math.random() < 0.5 ? -0.8 : 0.8;
    const len = 3.2 + Math.random() * 2;
    bruit(t, brown, len, 'lowpass', 700, volume, side, -side, 0.5);
    if (mouille > 0.05) bruit(t, pink, len, 'bandpass', 2600, volume * 0.55 * mouille, side, -side, 0.5);
  }
  function pas(t, volume, neige) {
    if (neige > 0.4) bruit(t, pink, 0.17, 'bandpass', 1500, volume * 0.9, 0, 0, 0.35);
    else bruit(t, brown, 0.08, 'lowpass', 900, volume * 1.3, 0, 0, 0.08);
  }

  return {
    setLevels(levels, tau = 0.8) {
      for (const k in beds) beds[k].gain.setTargetAtTime(levels[k] || 0, ctx.currentTime, tau);
    },
    setMaster: (v, tau = 0.4) => master.gain.setTargetAtTime(v, ctx.currentTime, tau),
    setMuffle: (hz) => muffle.frequency.setTargetAtTime(hz, ctx.currentTime, 0.6),
    cloche, oiseau, mouette, voiture, pas,
  };
}

/** Niveaux de fond pour un endroit, une heure et une météo donnés. */
export function mixFor({ x, y, z, hour, weather }) {
  const dSeine = distanceToPolyline(x, z, SEINE_POINTS);
  const sol = 1 - smooth(20, 260, y);
  const haut = smooth(60, 500, y);
  const jour = smooth(6, 8, hour) * (1 - smooth(20.5, 22, hour) * 0.65);
  const fleuve = (1 - smooth(45, 190, dSeine)) * (1 - smooth(8, 90, y));
  let parc = 0;
  for (const [px, pz, r] of PARCS) parc = Math.max(parc, 1 - smooth(r * 0.75, r * 1.25, Math.hypot(x - px, z - pz)));
  const calme = 1 - weather.neige * 0.65;
  return {
    beds: {
      pluie: weather.pluie * (0.10 + 0.12 * sol),
      gouttes: weather.pluie * 0.055 * sol,
      vent: 0.05 + 0.30 * haut + 0.05 * weather.pluie + 0.05 * weather.neige,
      eau: fleuve * 0.22,
      clapotis: fleuve * 0.10,
      ville: (0.10 + 0.22 * sol) * (0.35 + 0.65 * jour) * (1 - parc * 0.5) * calme,
    },
    sol,
    jour,
    fleuve,
    parc,
    calme,
  };
}

export function createCitySounds({ camera, controller, lighting, meteo, isBusy }) {
  const state = { on: true, volume: 0.7, started: false };
  try {
    const saved = JSON.parse(localStorage.getItem(PREF_KEY) || 'null');
    if (saved) Object.assign(state, { on: saved.on !== false, volume: clamp01(Number(saved.volume)) });
  } catch {
    // Réglage illisible : valeurs par défaut
  }
  let ctx = null;
  let engine = null;
  let tick = 0;
  const next = { oiseau: 0, mouette: 0, voiture: 0, cloche: new Map() };
  const walked = { x: 0, z: 0, d: 0 };
  const E = camera.matrixWorld.elements;

  function start() {
    if (engine || !state.on) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    engine = createSoundEngine(ctx, ctx.destination);
    state.started = true;
  }
  // Le navigateur n'autorise le son qu'après un geste
  function wake() {
    if (!state.on) return;
    start();
    if (ctx?.state === 'suspended' && !document.hidden) ctx.resume();
  }
  window.addEventListener('pointerdown', wake);
  window.addEventListener('keydown', wake);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (state.on) ctx.resume();
  });

  function save() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ on: state.on, volume: state.volume }));
    } catch {
      // Stockage indisponible : le réglage vaut pour cette visite
    }
  }
  function setOn(on) {
    state.on = Boolean(on);
    if (state.on) wake();
    else if (engine) engine.setMaster(0, 0.15);
    save();
  }
  function setVolume(v) {
    state.volume = clamp01(v);
    save();
  }

  const panTo = (x, z) => {
    const p = camera.position;
    const d = Math.hypot(x - p.x, z - p.z) || 1;
    return (((x - p.x) * E[0] + (z - p.z) * E[2]) / d) * 0.7;
  };

  function update(dt) {
    if (!engine || ctx.state !== 'running') return;
    const p = camera.position;
    const now = ctx.currentTime;

    // Pas du visiteur
    const step = Math.hypot(p.x - walked.x, p.z - walked.z);
    walked.x = p.x;
    walked.z = p.z;
    if (state.on && controller.state.mode === 'fps' && step < 2) {
      walked.d += step;
      if (walked.d > 0.85) {
        walked.d = 0;
        engine.pas(now, 0.3, meteo.levels.neige);
      }
    }

    tick -= dt;
    if (tick > 0) return;
    tick = 0.25;
    const weather = meteo.levels;
    const mix = mixFor({ x: p.x, y: p.y, z: p.z, hour: lighting.state.hour, weather });
    engine.setMaster(state.on ? state.volume * (isBusy() ? 0.28 : 1) : 0);
    engine.setMuffle(18000 * (1 - weather.neige * 0.72));
    engine.setLevels(mix.beds);
    if (!state.on) return;

    const sec = weather.pluie < 0.3 && weather.neige < 0.3;
    if (now > next.oiseau) {
      next.oiseau = now + 0.9 + Math.random() * (5 - 3 * mix.parc);
      const v = (0.15 + 0.85 * mix.parc) * mix.sol * mix.jour * (sec ? 1 : 0.12);
      if (lighting.state.hour < 20.6 && v > 0.04) engine.oiseau(now, 0.11 * v, Math.random() * 1.6 - 0.8);
    }
    if (now > next.mouette) {
      next.mouette = now + 7 + Math.random() * 14;
      if (mix.fleuve > 0.15 && mix.jour > 0.4) engine.mouette(now, 0.16 * mix.fleuve, Math.random() * 1.6 - 0.8);
    }
    if (now > next.voiture) {
      next.voiture = now + 3 + Math.random() * 6 + (1 - mix.jour) * 8;
      const v = mix.sol * (1 - mix.parc * 0.8) * mix.calme * (0.4 + 0.6 * mix.jour);
      if (v > 0.06) engine.voiture(now, 0.26 * v, weather.pluie);
    }
    CLOCHERS.forEach(([cx, cz, hz, coups], i) => {
      const d = Math.hypot(cx - p.x, cz - p.z, Math.max(0, p.y - 60));
      if (d > PORTEE_CLOCHE) {
        if (d > PORTEE_CLOCHE * 1.3) next.cloche.delete(i);
        return;
      }
      if (!next.cloche.has(i)) next.cloche.set(i, now + 3);
      if (now < next.cloche.get(i)) return;
      const gap = hz < 100 ? 2.6 : 2;
      for (let k = 0; k < coups; k++) engine.cloche(now + k * gap, hz, 0.42 * (1 - d / PORTEE_CLOCHE) ** 1.4, panTo(cx, cz));
      next.cloche.set(i, now + coups * gap + 80 + Math.random() * 60);
    });
  }

  return { state, setOn, setVolume, update };
}
