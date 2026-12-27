import * as THREE from 'three';
import { isEn, onLangChange } from './i18n.js';

/**
 * ============================================================================
 * FILM D'OUVERTURE (35 s) : une journée à Paris, de l'aube à la nuit.
 * Nuages à l'aube -> Notre-Dame -> le fil de la Seine -> sous le pont
 * Alexandre-III au couchant -> la tour Eiffel qui s'illumine.
 * Joué une seule fois au premier lancement, puis à la demande (bouton « Film »).
 * ============================================================================
 */

const SEEN_KEY = 'paris3d-intro';

// [seconde, position de la caméra, point regardé, heure]
const KEYS = [
  [0, [1900, 1050, 2700], [-600, 260, 500], 6.2],
  [5, [1040, 600, 1900], [-250, 60, 900], 7.6],
  [9.5, [430, 185, 1500], [120, 40, 1010], 10.5],
  [13, [-430, 78, 660], [-960, 22, 420], 13.5],
  [16, [-1242, 30, 294], [-1800, 12, 20], 16.5],
  [18.4, [-1858, 17, -2], [-2260, 7, -34], 18.4],
  [20.4, [-2190, 3.4, -37], [-2620, 6, -28], 19.2],
  [21.1, [-2298, 3.0, -33], [-2800, 14, 10], 19.5],
  [22.2, [-2469, 3.0, -26], [-3120, 60, 180], 19.9],
  [24.6, [-2900, 34, -20], [-3640, 120, 520], 20.5],
  [27.5, [-3330, 62, -90], [-3700, 130, 540], 21.2],
  [31.4, [-3528, 25, 42], [-3745, 100, 520], 21.6],
  [35, [-3612, 4, 118], [-3790, 78, 470], 21.8],
];
const DURATION = KEYS[KEYS.length - 1][0];
const END_TARGET = new THREE.Vector3(...KEYS[KEYS.length - 1][2]);

// Courbe cubique passant par toutes les étapes, à vitesse continue
const NODES = KEYS.map(([t, p, l, h]) => ({ t, v: [...p, ...l, h] }));
const SLOPES = NODES.map((k, i) => {
  if (i === 0 || i === NODES.length - 1) return k.v.map(() => 0);
  const a = NODES[i - 1];
  const b = NODES[i + 1];
  const wa = (b.t - k.t) / (b.t - a.t);
  return k.v.map((x, j) => wa * ((x - a.v[j]) / (k.t - a.t)) + (1 - wa) * ((b.v[j] - x) / (b.t - k.t)));
});
function sample(t, out) {
  let i = 0;
  while (i < NODES.length - 2 && t > NODES[i + 1].t) i++;
  const a = NODES[i];
  const b = NODES[i + 1];
  const d = b.t - a.t;
  const s = THREE.MathUtils.clamp((t - a.t) / d, 0, 1);
  const s2 = s * s;
  const s3 = s2 * s;
  for (let j = 0; j < 7; j++) {
    out[j] = (2 * s3 - 3 * s2 + 1) * a.v[j] + (s3 - 2 * s2 + s) * d * SLOPES[i][j]
      + (3 * s2 - 2 * s3) * b.v[j] + (s3 - s2) * d * SLOPES[i + 1][j];
  }
}

function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2;
    const d = Math.sqrt(rnd());
    const x = 128 + Math.cos(a) * d * 82;
    const y = 70 + Math.sin(a) * d * 26;
    const r = 16 + rnd() * 24 * (1.2 - d);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.20)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildClouds() {
  const map = cloudTexture();
  const group = new THREE.Group();
  group.name = 'FilmNuages';
  let seed = 29;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mats = [0xffe3cf, 0xfff2e6, 0xf3d6cc].map((color) => new THREE.SpriteMaterial({
    map, color, transparent: true, depthWrite: false, fog: false, opacity: 0,
  }));
  for (let i = 0; i < 64; i++) {
    const s = new THREE.Sprite(mats[i % 3]);
    const f = rnd();
    s.position.set(1750 - f * 1500 + (rnd() - 0.5) * 1500, 560 + rnd() * 260, 2550 - f * 1250 + (rnd() - 0.5) * 1500);
    const w = 320 + rnd() * 420;
    s.scale.set(w, w * 0.42, 1);
    group.add(s);
  }
  return {
    group,
    setOpacity: (o) => mats.forEach((m) => { m.opacity = o; }),
    dispose() {
      group.removeFromParent();
      map.dispose();
      mats.forEach((m) => m.dispose());
    },
  };
}

export function createOpeningFilm({ scene, camera, controller, lighting, tour, metro, selectMonument, onSyncSunUI, onStart, onEnd }) {
  const layer = document.getElementById('film-ouverture');
  const title = document.getElementById('film-titre');
  const btnSkip = document.getElementById('btn-film-passer');
  const btnPlay = document.getElementById('btn-film');
  const state = { active: false, t: 0 };
  const cur = new Array(7);
  const look = new THREE.Vector3();
  const saved = { pos: new THREE.Vector3(), target: new THREE.Vector3(), hour: 15.5, markers: true, metro: true, sun: false };
  let clouds = null;
  let music = null;
  let shown = '';

  function seen() {
    try {
      return Boolean(localStorage.getItem(SEEN_KEY));
    } catch {
      return true;
    }
  }

  const tryMusic = () => { if (state.active) music?.play().catch(() => {}); };

  function setTitle(key) {
    if (key === shown) return;
    shown = key;
    const en = isEn();
    if (key === 'debut') {
      title.innerHTML = `<strong>Paris</strong><span>${en ? 'One day, from dawn to night' : 'Une journée, de l’aube à la nuit'}</span>`;
    } else if (key === 'fin') {
      title.innerHTML = `<strong>${en ? 'Welcome to Paris' : 'Bienvenue à Paris'}</strong>`;
    }
    title.classList.toggle('visible', key !== '');
  }

  function start() {
    if (state.active) return;
    onStart?.();
    if (controller.state.mode === 'fps') controller.setMode('orbit');
    saved.pos.copy(camera.position);
    saved.target.copy(controller.orbit.target);
    saved.hour = lighting.state.hour;
    saved.sun = lighting.state.isPlaying;
    saved.markers = tour.state.markersVisible;
    saved.metro = metro.state.visible;
    lighting.state.isPlaying = false;
    tour.setMarkersVisible(false);
    metro.setVisible(false);
    controller.setExternalCameraControl(true);
    clouds = buildClouds();
    scene.add(clouds.group);
    state.active = true;
    state.t = 0;
    layer.hidden = false;
    document.body.classList.add('film-actif');
    btnSkip.focus({ preventScroll: true });
    music = new Audio('./audio/cruise-music.mp3');
    music.volume = 0;
    tryMusic(); // le navigateur peut attendre un premier clic
    window.addEventListener('pointerdown', tryMusic);
    try {
      localStorage.setItem(SEEN_KEY, 'vu');
    } catch {
      // Navigation privée : le film sera simplement rejoué
    }
  }

  function finish(skipped) {
    if (!state.active) return;
    state.active = false;
    clouds.dispose();
    clouds = null;
    window.removeEventListener('pointerdown', tryMusic);
    setTitle('');
    layer.hidden = true;
    document.body.classList.remove('film-actif');
    tour.setMarkersVisible(saved.markers);
    metro.setVisible(saved.metro);
    if (skipped) {
      camera.position.copy(saved.pos);
      controller.setExternalCameraControl(false, saved.target);
      lighting.setTimeOfDay(saved.hour);
      lighting.state.isPlaying = saved.sun;
      music.pause();
    } else {
      const pos = camera.position.clone();
      controller.setExternalCameraControl(false);
      selectMonument('tour-eiffel', { immediate: true });
      camera.position.copy(pos);
      controller.orbit.target.copy(END_TARGET);
      controller.orbit.update();
      const m = music;
      const fade = setInterval(() => {
        m.volume = Math.max(0, m.volume - 0.012);
        if (m.volume === 0) {
          m.pause();
          clearInterval(fade);
        }
      }, 100);
    }
    onEnd?.();
    onSyncSunUI?.();
    btnPlay?.blur();
  }

  function update(dt) {
    if (!state.active) return;
    state.t = Math.min(DURATION + 1.5, state.t + Math.min(dt, 0.1));
    const t = state.t;
    sample(Math.min(t, DURATION), cur);
    camera.position.set(cur[0], cur[1], cur[2]);
    camera.lookAt(look.set(cur[3], cur[4], cur[5]));
    lighting.setTimeOfDay(cur[6]);
    clouds.setOpacity(0.85 * (1 - THREE.MathUtils.smoothstep(t, 5, 8)));
    clouds.group.visible = t < 8;
    if (music) music.volume = 0.38 * THREE.MathUtils.smoothstep(t, 0, 3);
    setTitle(t > 1 && t < 5.2 ? 'debut' : t > 31.5 ? 'fin' : '');
    if (t >= DURATION + 1.5) finish(false);
  }

  btnSkip.addEventListener('click', () => finish(true));
  btnPlay?.addEventListener('click', start);
  window.addEventListener('keydown', (e) => {
    if (!state.active) return;
    e.stopImmediatePropagation();
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(true);
  }, true);
  function syncLang() {
    btnSkip.textContent = isEn() ? 'Skip ›' : 'Passer ›';
    if (!btnPlay) return;
    btnPlay.title = isEn() ? 'Replay the opening film' : 'Revoir le film d’ouverture';
    btnPlay.setAttribute('aria-label', btnPlay.title);
  }
  syncLang();
  onLangChange(syncLang);

  return {
    state,
    start,
    skip: () => finish(true),
    update,
    seek: (t) => { state.t = t; },
    /** Premier lancement seulement, jamais sur un lien d'itinéraire partagé ni si l'animation est réduite. */
    autoStart() {
      if (seen() || location.hash.length > 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      start();
    },
  };
}
