import * as THREE from 'three';
import { isEn, onLangChange } from './i18n.js';
import { getParisElevation } from './paris-data.js';
import { EPOQUES, TX } from './temps-textes.js?v=20261230i';

/**
 * ============================================================================
 * VOYAGE DANS LE TEMPS : le curseur, les lieux à voir et leurs textes
 * La ville ancienne (temps-monde.js) n'est téléchargée et construite qu'au premier voyage.
 * ============================================================================
 */

const el = (tag, cls = '', ...enfants) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...enfants.filter((x) => x !== null && x !== undefined));
  return e;
};
const tx = (k, v = {}) => (TX[isEn() ? 'en' : 'fr'][k] || k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? '');
const textes = (e) => e[isEn() ? 'en' : 'fr'];

export function createTimeTravel({ scene, camera, controller, canvas, lighting, parisWorld, assets, parcs, cityLife, nuit, perf, onSyncSunUI, onStart, onEnd }) {
  const btn = document.getElementById('btn-temps');
  const hud = document.getElementById('temps-hud');
  const state = { active: false, epoque: null, lieu: null, compare: false, occupe: false, reduit: false };
  let monde = null;
  let heureAvant = null;
  let avant = null; // point de vue à retrouver en sortant
  let etiquettes = [];

  const bouton = (cls, texte, f) => {
    const b = el('button', cls, texte);
    b.type = 'button';
    b.addEventListener('click', f);
    return b;
  };
  const voile = el('div', 'temps-voile');
  voile.setAttribute('role', 'status');
  const calque = el('div', 'temps-etiquettes');
  const panneau = el('section', 'temps-panneau');
  hud.append(calque, panneau, voile);

  const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

  // --- Le voyage ------------------------------------------------------------------------------------
  async function voyage(an, { vole = true } = {}) {
    if (state.occupe || !state.active) return;
    state.occupe = true;
    tais();
    const de = state.compare || !state.epoque ? 2026 : state.epoque;
    const vers = an ?? 2026;
    const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
    voile.replaceChildren(el('strong', '', String(de)), el('span', '', tx('charge', { a: an ?? tx('aujourdhui') })));
    voile.classList.add('la');
    const chiffre = voile.firstChild;
    if (!calme) for (let i = 1; i <= 9; i++) { chiffre.textContent = Math.round(de + (vers - de) * (i / 9) ** 1.6); await pause(38); }
    chiffre.textContent = an ?? tx('aujourdhui');
    await pause(60); // laisse l'écran s'afficher avant le calcul
    try {
      if (!monde) {
        const { creeMonde } = await import('./temps-monde.js?v=20261230i');
        monde = creeMonde({ scene, parisWorld, assets, parcs, cityLife, nuit, perf });
      }
      await monde.prepare();
      for (let k = 0; k < 200 && !cityLife.state.ready; k++) await pause(50);
      if (!state.active) return;
      monde.va(an);
      if (an) state.epoque = an;
      state.compare = an === null;
      if (an && vole) {
        const e = EPOQUES.find((x) => x.id === an);
        state.lieu = null;
        contexte();
        vers3D(e.vue.cam, e.vue.cible, 0.1);
      }
      affiche();
      await pause(80);
    } catch (e) {
      console.warn('Voyage dans le temps :', e);
      voile.replaceChildren(el('span', '', tx('erreur')));
      await pause(3500);
      state.occupe = false;
      voile.classList.remove('la');
      if (!monde || !state.epoque) sort();
      return;
    } finally {
      state.occupe = false;
    }
    voile.classList.remove('la');
  }

  function contexte() {
    controller.setActiveMonumentContext({
      id: null,
      worldBounds: { minX: -8200, maxX: 7800, minZ: -5200, maxZ: 5600 },
      getFloorHeightAt: (x, z, y) => tablier(x, z, y) ?? getParisElevation(x, z),
    });
  }
  /** Sol des ponts anciens : on marche entre les maisons. */
  function tablier(x, z) {
    if (state.epoque !== 1420 || state.compare) return null;
    for (const [x0, z0, x1, z1, w] of [[108, 822, 164, 680, 17], [128, 1158, 158, 1086, 13], [-50, 1076, -4, 1003, 14], [238, 874, 294, 733, 17]]) {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const t = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / (L * L);
      if (t < 0 || t > 1) continue;
      if (Math.abs(((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / L) < w / 2) return 2.2 + 1.6 * Math.sin(Math.PI * t);
    }
    return null;
  }
  function vers3D(cam, cible, duration = 1.9) {
    if (controller.state.mode === 'fps') controller.setMode('orbit');
    controller.flyTo(new THREE.Vector3(...cam), new THREE.Vector3(...cible), { duration });
  }

  function choisis(l) {
    tais();
    state.lieu = l;
    vers3D(l.cam, l.cible);
    affiche();
    panneau.querySelector('.temps-lieu.actif')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function marche() {
    const l = state.lieu;
    if (!l?.pied) return;
    if (controller.state.mode === 'fps') { choisis(l); return; }
    const [x, z, a, b] = l.pied;
    controller.enterFpsAt(new THREE.Vector3(x, 0, z), new THREE.Vector3(a, getParisElevation(a, b) + 7, b));
    affiche();
  }

  // --- Voix du navigateur ----------------------------------------------------------------------------
  let parle = false;
  function tais() {
    if (parle) window.speechSynthesis?.cancel();
    parle = false;
  }
  function ecoute() {
    if (parle) { tais(); affiche(); return; }
    const e = EPOQUES.find((x) => x.id === state.epoque);
    const t = state.lieu ? textes(state.lieu).join('. ') : `${textes(e).titre}. ${textes(e).texte}`;
    window.speechSynthesis.cancel();
    const phrases = t.match(/[^.!?]+[.!?]+/g) || [t];
    const langue = isEn() ? 'en' : 'fr';
    const voix = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith(langue) && /natural|google|online/i.test(v.name)) || window.speechSynthesis.getVoices().find((v) => v.lang.startsWith(langue));
    parle = true;
    phrases.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.trim());
      u.lang = isEn() ? 'en-GB' : 'fr-FR';
      u.rate = 0.95;
      if (voix) u.voice = voix;
      if (i === phrases.length - 1) u.onend = () => { parle = false; if (state.active) affiche(); };
      window.speechSynthesis.speak(u);
    });
    affiche();
  }

  // --- Panneau ----------------------------------------------------------------------------------------
  function affiche() {
    const focus = panneau.contains(document.activeElement) ? document.activeElement.dataset.cle : null;
    const e = EPOQUES.find((x) => x.id === state.epoque);
    const T = e && textes(e);
    const l = state.lieu && textes(state.lieu);
    const ligne = el('div', 'temps-ligne');
    ligne.setAttribute('role', 'group');
    ligne.setAttribute('aria-label', tx('curseur'));
    [...EPOQUES.map((x) => [x.id, textes(x).court]), [null, tx('aujourdhui')]].forEach(([an, nom]) => {
      const actif = an === null ? state.compare : !state.compare && state.epoque === an;
      const b = bouton(`temps-arret${actif ? ' actif' : ''}`, '', () => { if (!actif) voyage(an, { vole: !(an === state.epoque && state.compare) }); });
      b.append(el('i'), el('span', '', nom));
      b.setAttribute('aria-pressed', String(actif));
      b.dataset.cle = `an-${an}`;
      ligne.append(b);
    });
    const outil = (cle, icone, texte, f, plein = false) => {
      const b = bouton(`nav-btn${plein ? ' primary' : ''}`, '', f);
      const i = el('span', '', icone);
      i.setAttribute('aria-hidden', 'true');
      b.append(i, el('span', '', texte));
      b.dataset.cle = cle;
      return b;
    };
    const outils = !e ? null : el('div', 'temps-outils',
      outil('compare', '⇄', state.compare ? tx('retour', { a: T.court }) : tx('comparer'), () => voyage(state.compare ? state.epoque : null, { vole: false }), true),
      state.lieu?.pied && !state.compare ? outil('marche', '🚶', controller.state.mode === 'fps' ? tx('survoler') : tx('marcher'), marche) : null,
      window.speechSynthesis ? outil('voix', parle ? '⏹' : '🔊', parle ? tx('stop') : tx('ecouter'), ecoute) : null,
      outil('nuit', lighting.state.nightFactor > 0.5 ? '☀️' : '🌙', lighting.state.nightFactor > 0.5 ? tx('jour') : tx('nuit'), () => { lighting.setTimeOfDay(lighting.state.nightFactor > 0.5 ? 15 : 21.6); onSyncSunUI(); setTimeout(affiche, 60); }));
    const lieux = !e ? null : el('div', 'temps-lieux', ...[
      (() => { const b = bouton(`temps-lieu${state.lieu ? '' : ' actif'}`, tx('ensemble'), () => { tais(); state.lieu = null; vers3D(e.vue.cam, e.vue.cible); affiche(); }); b.dataset.cle = 'ensemble'; return b; })(),
      ...e.lieux.map((x) => { const b = bouton(`temps-lieu${state.lieu === x ? ' actif' : ''}`, textes(x)[0], () => choisis(x)); b.dataset.cle = x.id; b.setAttribute('aria-pressed', String(state.lieu === x)); return b; }),
    ]);
    const quitte = bouton('icon-btn close-btn', '×', () => sort());
    quitte.title = tx('quitter');
    quitte.setAttribute('aria-label', tx('quitter'));
    quitte.dataset.cle = 'quitte';
    const plie = bouton('icon-btn temps-plie', state.reduit ? '▴' : '▾', () => { state.reduit = !state.reduit; affiche(); });
    plie.setAttribute('aria-label', state.reduit ? tx('agrandir') : tx('reduire'));
    plie.title = plie.getAttribute('aria-label');
    plie.setAttribute('aria-expanded', String(!state.reduit));
    plie.dataset.cle = 'plie';
    panneau.className = `temps-panneau${state.reduit ? ' reduit' : ''}`;
    panneau.setAttribute('aria-label', tx('titre'));
    panneau.replaceChildren(...[
      el('header', '', el('div', '', el('h2', '', l ? l[0] : T ? T.titre : tx('titre')), el('small', '', state.compare ? tx('present') : l ? T.titre : T ? T.sous : '')), plie, quitte),
      T && !state.reduit ? el('p', 'temps-texte', l ? l[1] : T.texte) : null,
      state.reduit ? null : outils, state.reduit ? null : lieux, ligne,
      T && !state.reduit ? el('p', 'temps-note', tx('limite')) : null,
    ].filter(Boolean));
    if (focus) panneau.querySelector(`[data-cle="${focus}"]`)?.focus({ preventScroll: true });
    poseEtiquettes();
  }

  // --- Étiquettes au-dessus des lieux --------------------------------------------------------------
  const P = new THREE.Vector3();
  const R = new THREE.Vector3();
  const D = new THREE.Vector3();
  function poseEtiquettes() {
    const e = EPOQUES.find((x) => x.id === state.epoque);
    calque.replaceChildren();
    etiquettes = !e || state.compare ? [] : e.lieux.map((l) => {
      const b = bouton(`temps-etiquette${state.lieu === l ? ' actif' : ''}`, textes(l)[0], () => choisis(l));
      b.tabIndex = -1; // les mêmes lieux sont dans le panneau
      calque.append(b);
      return { b, p: new THREE.Vector3(...l.ancre), l };
    });
    placeEtiquettes();
  }
  function placeEtiquettes() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const places = [];
    const pied = controller.state.mode === 'fps';
    etiquettes.map((x) => ({ ...x, d: x.p.distanceTo(camera.position) })).sort((a, b) => a.d - b.d).forEach(({ b, p, d }) => {
      const devant = R.copy(p).sub(camera.position).dot(camera.getWorldDirection(D)) > 1;
      P.copy(p).project(camera);
      const x = ((P.x + 1) / 2) * w;
      const y = ((1 - P.y) / 2) * h;
      const vu = devant && x > 40 && x < w - 40 && y > 30 && y < h - 60 && d < (pied ? 500 : 5200) && !places.some((q) => Math.abs(q[0] - x) < 150 && Math.abs(q[1] - y) < 30);
      b.hidden = !vu;
      if (!vu) return;
      places.push([x, y]);
      b.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  // --- Entrée, sortie ---------------------------------------------------------------------------------
  async function start(an = 1420) {
    if (state.active) return;
    state.active = true;
    onStart();
    heureAvant = lighting.state.hour;
    const c = controller.context;
    avant = { mode: controller.state.mode, pos: camera.position.clone(), quat: camera.quaternion.clone(), cible: controller.orbit.target.clone(), contexte: { ...c, id: c.monumentId } };
    if (lighting.state.nightFactor > 0.5) { lighting.setTimeOfDay(15); onSyncSunUI(); }
    document.body.classList.add('temps-actif');
    hud.hidden = false;
    state.epoque = null;
    state.compare = false;
    state.lieu = null;
    state.reduit = innerWidth < 700;
    affiche();
    await voyage(an);
    panneau.querySelector('.temps-arret.actif')?.focus({ preventScroll: true });
  }
  function sort() {
    if (!state.active || state.occupe) return;
    tais();
    monde?.va(null);
    monde?.oublie();
    state.active = false;
    state.epoque = null;
    calque.replaceChildren();
    etiquettes = [];
    voile.classList.remove('la');
    hud.hidden = true;
    document.body.classList.remove('temps-actif');
    if (Math.abs(lighting.state.hour - heureAvant) > 0.01) { lighting.setTimeOfDay(heureAvant); onSyncSunUI(); }
    controller.setActiveMonumentContext(avant.contexte);
    controller.setMode('orbit', { preservePosition: true });
    controller.state.flyAnim = null;
    camera.position.copy(avant.pos);
    camera.quaternion.copy(avant.quat);
    controller.orbit.target.copy(avant.cible);
    if (avant.mode === 'fps') controller.setMode('fps', { preservePosition: true });
    onEnd();
    btn.focus({ preventScroll: true });
  }
  btn.addEventListener('click', () => start());
  window.addEventListener('keydown', (e) => {
    if (state.active && e.key === 'Escape' && !document.pointerLockElement) sort();
  });
  hud.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  const syncBouton = () => { btn.title = tx('bouton'); };
  onLangChange(() => { syncBouton(); if (state.active) affiche(); });
  syncBouton();

  let mode = '';
  return {
    state,
    start,
    stop: sort,
    voyage,
    choisis: (id) => choisis(EPOQUES.find((x) => x.id === state.epoque).lieux.find((l) => l.id === id)),
    marche,
    get monde() { return monde; },
    /** Part des projecteurs d'aujourd'hui : 1 au présent. */
    get eclat() { return monde?.an ? (monde.an === 1889 ? 0.3 : 0) : 1; },
    update(dt) {
      if (!state.active) return;
      monde?.update(dt, lighting.state.nightFactor);
      placeEtiquettes();
      if (controller.state.mode !== mode) { mode = controller.state.mode; affiche(); }
    },
  };
}
