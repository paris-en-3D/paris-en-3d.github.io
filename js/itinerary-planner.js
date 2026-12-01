import * as THREE from 'three';
import { getParisElevation, gpsToMeters } from './paris-data.js';
import { computePedestrianItinerary, findOnTheWaySuggestions, getStopWalkCoords } from './paris-routing.js';
import { findBestMetroAlternative, METRO_LINE_COLORS } from './metro-layer.js';
import {
  getLang,
  isEn,
  onLangChange,
  t,
  getMonumentText,
  getPresetText,
  getLunchSpotText,
} from './i18n.js';

/**
 * Adresses parisiennes emblématiques (brasseries & bistros par quartier) pour la pause déjeuner conseillée.
 */
const PARIS_LUNCH_SPOTS = [
  { id: 'bouillon-pigalle', name: 'Bouillon Pigalle', district: '18e • Place Pigalle', lat: 48.8822, lon: 2.3374, specialty: 'Cuisine de bouillon traditionnel • Œufs mayo & bœuf bourguignon', price: '€' },
  { id: 'le-consulat', name: 'Le Consulat', district: '18e • Butte Montmartre', lat: 48.8866, lon: 2.3398, specialty: 'Bistro historique de la Butte • Soupe à l’oignon & confit', price: '€€' },
  { id: 'cafe-de-la-paix', name: 'Café de la Paix', district: '9e • Place de l’Opéra', lat: 48.8709, lon: 2.3318, specialty: 'Grande brasserie Second Empire face au Palais Garnier', price: '€€€' },
  { id: 'bouillon-chartier', name: 'Bouillon Chartier', district: '9e • Grands Boulevards', lat: 48.8719, lon: 2.3431, specialty: 'Salle 1896 classée • Service éclair et cuisine parisienne', price: '€' },
  { id: 'le-nemours', name: 'Le Nemours', district: '1er • Place Colette / Palais-Royal', lat: 48.8632, lon: 2.3360, specialty: 'Terrasse mythique sous les colonnades du Palais-Royal', price: '€€' },
  { id: 'pied-de-cochon', name: 'Au Pied de Cochon', district: '1er • Les Halles / Saint-Eustache', lat: 48.8632, lon: 2.3461, specialty: 'Brasserie iconique des Halles depuis 1947', price: '€€' },
  { id: 'vieux-paris-arcole', name: 'Au Vieux Paris d’Arcole', district: '4e • Île de la Cité', lat: 48.8543, lon: 2.3502, specialty: 'Maison à colombages & glycine à deux pas de Notre-Dame', price: '€€' },
  { id: 'benoit-paris', name: 'Benoit Paris', district: '4e • Hôtel de Ville / Châtelet', lat: 48.8581, lon: 2.3505, specialty: 'Bistro parisien centenaire • Cuisine bourgeoise', price: '€€€' },
  { id: 'chez-janou', name: 'Chez Janou', district: '3e • Marais / Place des Vosges', lat: 48.8569, lon: 2.3672, specialty: 'Bistro provençal culte & mousse au chocolat à la louche', price: '€€' },
  { id: 'brasserie-bofinger', name: 'Brasserie Bofinger', district: '4e • Bastille', lat: 48.8536, lon: 2.3680, specialty: 'Coupole Art nouveau 1864 & spécialités alsaciennes', price: '€€' },
  { id: 'le-procope', name: 'Le Procope', district: '6e • Odéon / Saint-Germain', lat: 48.8530, lon: 2.3389, specialty: 'Plus ancien café-restaurant de Paris (1686)', price: '€€' },
  { id: 'cafe-de-flore', name: 'Café de Flore', district: '6e • Saint-Germain-des-Prés', lat: 48.8540, lon: 2.3326, specialty: 'Terrasse littéraire mythique du boulevard Saint-Germain', price: '€€€' },
  { id: 'brasserie-balzar', name: 'Brasserie Balzar', district: '5e • Sorbonne / Panthéon', lat: 48.8492, lon: 2.3434, specialty: 'Brasserie traditionnelle du Quartier Latin', price: '€€' },
  { id: 'cafe-campana', name: 'Café Campana', district: '7e • Musée d’Orsay', lat: 48.8599, lon: 2.3266, specialty: 'Brasserie au pied de la grande horloge du Musée d’Orsay', price: '€€' },
  { id: 'mini-palais', name: 'Le Mini Palais', district: '8e • Grand Palais', lat: 48.8659, lon: 2.3132, specialty: 'Terrasse à colonnades sur l’avenue Winston-Churchill', price: '€€€' },
  { id: 'cafe-constant', name: 'Bistro de la Rue Cler', district: '7e • Tour Eiffel / Gros-Caillou', lat: 48.8588, lon: 2.3046, specialty: 'Rue piétonne gourmande à quelques minutes de la Tour Eiffel', price: '€€' },
  { id: 'carette-trocadero', name: 'Carette Trocadéro', district: '16e • Place du Trocadéro', lat: 48.8632, lon: 2.2877, specialty: 'Salon de thé & déjeuner parisien face à la Tour Eiffel', price: '€€' },
  { id: 'la-coupole', name: 'La Coupole', district: '14e • Montparnasse', lat: 48.8421, lon: 2.3278, specialty: 'Grande brasserie Art déco légendaire de 1927', price: '€€' },
].map((spot) => ({ ...spot, pos: gpsToMeters(spot.lat, spot.lon) }));

const DEPARTURE_HOURS = [9.0, 9.5, 10.0, 14.0];
const LUNCH_DURATION_MIN = 75;

/**
 * ============================================================================
 * PLANIFICATEUR D'ITINÉRAIRES TOURISTIQUES 3D (RUE PAR RUE SUR VRAI PARIS OSM)
 * - 6 parcours clés en main (Demi-journée / Journée complète)
 * - Constructeur sur mesure (2 à 6 lieux parmi les 63 monuments de Paris)
 * - Optimisation exacte d'ordre (TSP sur vraies distances piétonnes OSM)
 * - Suggestions intelligentes « Sur votre chemin » (corridor 340 m)
 * - Ruban lumineux doré 3D au-dessus des vraies rues + médaillons numérotés 1..N
 * - Mode « Prévisualiser ma journée en 3D » (survol drone + soleil 9h -> 21h15)
 * - Export Google Maps (à pied) & lien partageable (#itineraire=...)
 * ============================================================================
 */

export const PRESET_ITINERARIES = [
  {
    id: 'coeur-historique',
    title: 'Cœur historique & Île de la Cité',
    durationType: 'half',
    badge: 'Demi-journée',
    tagline: 'Du Louvre aux vitraux de la Sainte-Chapelle et Notre-Dame par le Pont-Neuf.',
    stopIds: ['louvre', 'palais-royal', 'pont-neuf', 'sainte-chapelle', 'notre-dame', 'hotel-de-ville'],
  },
  {
    id: 'axe-royal',
    title: 'Axe Royal & Prestige',
    durationType: 'half',
    badge: 'Demi-journée',
    tagline: 'La grande perspective de l’Arc de Triomphe aux Tuileries par le Pont Alexandre-III.',
    stopIds: ['arc-de-triomphe', 'grand-palais', 'petit-palais', 'pont-alexandre-iii', 'place-concorde', 'tuileries-orangerie'],
  },
  {
    id: 'rive-gauche',
    title: 'Rive Gauche & Quartier Latin',
    durationType: 'half',
    badge: 'Demi-journée',
    tagline: 'De Saint-Germain-des-Prés au Panthéon et aux Arènes de Lutèce par le Luxembourg.',
    stopIds: ['saint-germain-des-pres', 'saint-sulpice', 'palais-luxembourg', 'sorbonne', 'pantheon', 'arenes-lutece'],
  },
  {
    id: 'montmartre-opera',
    title: 'Montmartre & Grands Boulevards',
    durationType: 'half',
    badge: 'Demi-journée',
    tagline: 'De la coupole des Galeries Lafayette et l’Opéra Garnier jusqu’au sommet du Sacré-Cœur.',
    stopIds: ['palais-garnier', 'galeries-lafayette', 'moulin-rouge', 'sacre-coeur'],
  },
  {
    id: 'marais-bastille',
    title: 'Marais, Bastille & Paris Moderne',
    durationType: 'half',
    badge: 'Demi-journée',
    tagline: 'De Beaubourg et la Place des Vosges jusqu’à l’Opéra Bastille et l’Institut du Monde Arabe.',
    stopIds: ['pompidou', 'place-des-vosges', 'colonne-juillet', 'opera-bastille', 'institut-monde-arabe'],
  },
  {
    id: 'grand-classique',
    title: 'Le Grand Classique de Paris',
    durationType: 'full',
    badge: 'Journée complète',
    tagline: 'Les icônes absolues de la capitale, du Trocadéro et la Tour Eiffel jusqu’au Panthéon.',
    stopIds: ['trocadero', 'tour-eiffel', 'arc-de-triomphe', 'place-concorde', 'louvre', 'notre-dame', 'pantheon'],
  },
];

function formatMinutes(totalMin) {
  const m = Math.max(0, Math.round(totalMin));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h === 0) return `${rem} min`;
  if (rem === 0) return `${h}h`;
  return `${h}h${String(rem).padStart(2, '0')}`;
}

function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = (meters / 1000).toFixed(2);
  return isEn() ? `${km} km` : `${km.replace('.', ',')} km`;
}

function normalizeSearch(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createStepBadgeTexture(stepNum, label) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  // Halo extérieur doré doux
  const glow = ctx.createRadialGradient(128, 114, 34, 128, 114, 108);
  glow.addColorStop(0, 'rgba(244, 208, 140, 0.55)');
  glow.addColorStop(0.55, 'rgba(229, 179, 87, 0.22)');
  glow.addColorStop(1, 'rgba(229, 179, 87, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Médaillon principal bleu nuit cerclé d'or
  ctx.beginPath();
  ctx.arc(128, 114, 68, 0, Math.PI * 2);
  ctx.fillStyle = '#0f1626';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#f4d08c';
  ctx.stroke();

  // Numéro d'étape net
  ctx.fillStyle = '#fff5dc';
  ctx.font = '700 84px Cinzel, Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(stepNum), 128, 117);

  // Petite cartouche titre en bas du badge
  if (label) {
    const short = label.length > 18 ? `${label.slice(0, 17)}…` : label;
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    const tw = Math.min(236, ctx.measureText(short).width + 26);
    const rx = 128 - tw * 0.5;
    const ry = 196;
    ctx.fillStyle = 'rgba(11, 16, 28, 0.92)';
    ctx.strokeStyle = 'rgba(244, 208, 140, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(rx, ry, tw, 40, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8f2e4';
    ctx.fillText(short, 128, ry + 21);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createItineraryPlanner({
  scene,
  camera,
  controller,
  lighting,
  monuments,
  ui,
  onFlyToMonument,
  onSyncSunUI,
  onCloseOtherPanels,
}) {
  const monumentById = new Map(monuments.map((m) => [m.id, m]));

  // --- GROUPE 3D DU TRACÉ & MÉDAILLONS NUMÉROTÉS ---
  const routeGroup = new THREE.Group();
  routeGroup.name = 'ParisItinerary3D';
  scene.add(routeGroup);

  const matRouteCore = new THREE.MeshStandardMaterial({
    color: 0xffd275,
    emissive: new THREE.Color(0xffb43b),
    emissiveIntensity: 0.78,
    roughness: 0.25,
    metalness: 0.15,
  });

  const matRouteHalo = new THREE.MeshBasicMaterial({
    color: 0xffc65c,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const matBeacon = new THREE.MeshBasicMaterial({
    color: 0xf4d08c,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  const matComet = new THREE.MeshBasicMaterial({
    color: 0xfff5d6,
    transparent: true,
    opacity: 0.95,
  });

  let routeSampledPts = []; // THREE.Vector3[] le long du tracé 3D complet
  let routeCumDist = [];
  let routeTotal3DLen = 0;
  let routeRibbonMeta = null;
  let stepSprites = [];
  let walkerCouple = null;
  let walkerProgress = 0;
  let walkerPhase = 0;
  let walkerYaw = 0;
  let walkerLastPos = new THREE.Vector3();
  let disposableGeos = [];
  let disposableTexs = [];
  let disposableMats = [];

  /**
   * Construit un petit couple de promeneurs parisiens articulés marchant côte à côte
   * (avec balancement naturel des jambes/bras & halo doré discret au sol pour le repérage aérien).
   */
  function buildWalkingCoupleGroup() {
    const group = new THREE.Group();
    group.name = 'ItineraryWalkingCouple';

    const matSkin = new THREE.MeshStandardMaterial({ color: 0xf0c29e, roughness: 0.72 });
    const matHairDark = new THREE.MeshStandardMaterial({ color: 0x261d18, roughness: 0.8 });
    const matHairAuburn = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.76 });
    const matCoatHim = new THREE.MeshStandardMaterial({ color: 0x233b5c, roughness: 0.65 });
    const matPantsHim = new THREE.MeshStandardMaterial({ color: 0x8f826d, roughness: 0.78 });
    const matCoatHer = new THREE.MeshStandardMaterial({ color: 0xc23846, roughness: 0.6 });
    const matPantsHer = new THREE.MeshStandardMaterial({ color: 0x272c36, roughness: 0.76 });
    const matBag = new THREE.MeshStandardMaterial({ color: 0xf4e4c4, roughness: 0.65 });
    const matShoe = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.7 });
    const matHalo = new THREE.MeshBasicMaterial({
      color: 0xffdc8a,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    disposableMats.push(matSkin, matHairDark, matHairAuburn, matCoatHim, matPantsHim, matCoatHer, matPantsHer, matBag, matShoe, matHalo);

    // Halo doré discret au sol sous leurs pieds
    const haloGeo = new THREE.RingGeometry(1.9, 3.05, 24);
    haloGeo.rotateX(-Math.PI * 0.5);
    disposableGeos.push(haloGeo);
    const halo = new THREE.Mesh(haloGeo, matHalo);
    halo.position.y = 0.14;
    halo.renderOrder = 4;
    group.add(halo);

    function createWalker({ offsetX, heightScale, coatMat, pantsMat, hairMat, withBag }) {
      const root = new THREE.Group();
      root.position.set(offsetX, 0, 0);
      root.scale.setScalar(heightScale);

      const legGeo = new THREE.BoxGeometry(0.18, 0.78, 0.2);
      const shoeGeo = new THREE.BoxGeometry(0.19, 0.12, 0.3);
      const armGeo = new THREE.BoxGeometry(0.14, 0.62, 0.16);
      const torsoGeo = new THREE.BoxGeometry(0.46, 0.68, 0.28);
      const headGeo = new THREE.SphereGeometry(0.19, 10, 8);
      const hairGeo = new THREE.SphereGeometry(0.205, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
      disposableGeos.push(legGeo, shoeGeo, armGeo, torsoGeo, headGeo, hairGeo);

      // Jambes articulées autour des hanches (y = 0.84)
      const legL = new THREE.Group();
      legL.position.set(-0.12, 0.84, 0);
      const legLMesh = new THREE.Mesh(legGeo, pantsMat);
      legLMesh.position.y = -0.39;
      const shoeL = new THREE.Mesh(shoeGeo, matShoe);
      shoeL.position.set(0, -0.78, 0.05);
      legL.add(legLMesh, shoeL);

      const legR = new THREE.Group();
      legR.position.set(0.12, 0.84, 0);
      const legRMesh = new THREE.Mesh(legGeo, pantsMat);
      legRMesh.position.y = -0.39;
      const shoeR = new THREE.Mesh(shoeGeo, matShoe);
      shoeR.position.set(0, -0.78, 0.05);
      legR.add(legRMesh, shoeR);

      // Buste + tête + coiffure
      const torso = new THREE.Mesh(torsoGeo, coatMat);
      torso.position.y = 1.18;
      const head = new THREE.Mesh(headGeo, matSkin);
      head.position.y = 1.72;
      const hair = new THREE.Mesh(hairGeo, hairMat);
      hair.position.y = 1.75;
      hair.rotation.x = -0.18;

      // Bras articulés autour des épaules (y = 1.44)
      const armL = new THREE.Group();
      armL.position.set(-0.31, 1.44, 0);
      const armLMesh = new THREE.Mesh(armGeo, coatMat);
      armLMesh.position.y = -0.28;
      armL.add(armLMesh);

      const armR = new THREE.Group();
      armR.position.set(0.31, 1.44, 0);
      const armRMesh = new THREE.Mesh(armGeo, coatMat);
      armRMesh.position.y = -0.28;
      armR.add(armRMesh);

      if (withBag) {
        const bagGeo = new THREE.BoxGeometry(0.14, 0.28, 0.24);
        disposableGeos.push(bagGeo);
        const bag = new THREE.Mesh(bagGeo, matBag);
        bag.position.set(0.06, -0.52, 0.04);
        armR.add(bag);
      }

      root.add(legL, legR, torso, head, hair, armL, armR);
      group.add(root);
      return { root, legL, legR, armL, armR };
    }

    // Couple côte à côte (échelle ~3,2× pour rester lisible d'en haut sans écraser les rues !)
    const him = createWalker({ offsetX: -0.92, heightScale: 3.3, coatMat: matCoatHim, pantsMat: matPantsHim, hairMat: matHairDark, withBag: false });
    const her = createWalker({ offsetX: +0.92, heightScale: 3.1, coatMat: matCoatHer, pantsMat: matPantsHer, hairMat: matHairAuburn, withBag: true });

    return { group, him, her, halo };
  }

  // --- MOTEUR AUDIO & PHOTOS DU MODE CINÉMA (CHARGEMENT PARESSEUX) ---
  const PREVIEW_SPEEDS = [1, 1.5, 2];
  const MUSIC_VOL_NORMAL = 0.36;
  const MUSIC_VOL_DUCKED = 0.10;
  const hasSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  let musicAudio = null;
  let musicVolumeCurrent = 0;
  const voiceManifestCache = { fr: null, en: null };
  const voiceManifestPromise = { fr: null, en: null };
  let romaneVoiceAudio = null;
  let photoManifestCache = null;
  let photoManifestPromise = null;
  let preferredCinemaVoice = null;
  let speechToken = 0;
  let speechSafetyTimer = null;
  let speechNextDelayTimer = null;
  let activeUtterance = null; // Référence forte : empêche le GC Chromium de couper la voix off !
  let pendingCinemaLine = null; // File sans coupure si une phrase finit pendant une transition de phase

  function pickCinemaVoice() {
    if (!hasSpeech) return null;
    const voices = window.speechSynthesis.getVoices() || [];
    if (isEn()) {
      const en = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('en'));
      if (!en.length) return null;
      return (
        en.find((v) => /natural|online|neural|google/i.test(v.name) && /en[-_](us|gb)/i.test(v.lang)) ||
        en.find((v) => /natural|online|neural|google/i.test(v.name)) ||
        en.find((v) => /en[-_]us/i.test(v.lang)) ||
        en[0]
      );
    }
    const fr = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('fr'));
    if (!fr.length) return null;
    return (
      fr.find((v) => /natural|online|neural|google/i.test(v.name) && /fr[-_]fr/i.test(v.lang)) ||
      fr.find((v) => /natural|online|neural|google/i.test(v.name)) ||
      fr.find((v) => /denise|henri|vivienne|remy|r[ée]my|paul|am[ée]lie|thomas|hortense/i.test(v.name)) ||
      fr.find((v) => v.lang.toLowerCase() === 'fr-fr') ||
      fr[0]
    );
  }

  if (hasSpeech) {
    preferredCinemaVoice = pickCinemaVoice();
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      preferredCinemaVoice = pickCinemaVoice();
    });
  }

  function ensurePhotoManifest() {
    if (photoManifestCache) return Promise.resolve(photoManifestCache);
    if (photoManifestPromise) return photoManifestPromise;
    if (typeof fetch !== 'function') return Promise.resolve(null);
    photoManifestPromise = fetch('./photos/manifest.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.steps) photoManifestCache = data;
        return photoManifestCache;
      })
      .catch(() => null);
    return photoManifestPromise;
  }

  function resolveMonumentPhoto(monumentId) {
    if (!photoManifestCache || !photoManifestCache.steps) return null;
    const steps = photoManifestCache.steps;
    const intro = steps[`${monumentId}/intro`];
    if (Array.isArray(intro) && intro.length > 0) {
      const modern = intro.find((p) => p && p.file && !/^archive/i.test(p.badge || ''));
      return modern || intro.find((p) => p && p.file) || null;
    }
    const prefix = `${monumentId}/`;
    const fallbackKey = Object.keys(steps).find((k) => k.startsWith(prefix) && Array.isArray(steps[k]) && steps[k].length > 0);
    return fallbackKey ? steps[fallbackKey][0] : null;
  }

  function ensureVoiceManifest(lang = getLang()) {
    const key = lang === 'en' ? 'en' : 'fr';
    if (voiceManifestCache[key] !== null) return Promise.resolve(voiceManifestCache[key] || null);
    if (voiceManifestPromise[key]) return voiceManifestPromise[key];
    if (typeof fetch !== 'function') return Promise.resolve(null);
    const url = key === 'en' ? './audio/en/itinerary/manifest.json' : './audio/romane/manifest.json';
    voiceManifestPromise[key] = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        voiceManifestCache[key] = data && data.tracks ? data : false;
        return voiceManifestCache[key] || null;
      })
      .catch(() => {
        voiceManifestCache[key] = false;
        return null;
      });
    return voiceManifestPromise[key];
  }

  function resolveRomaneTrackKey(kind, route, plan, idx) {
    if (kind === 'stop') {
      const stop = route?.stops?.[idx];
      return stop ? `stop/${stop.id}` : null;
    }
    if (kind === 'leg') {
      const lunch = plan?.schedule?.lunchBreak;
      if (lunch && lunch.afterStopIdx === idx && lunch.spot?.id) {
        return `lunch/${lunch.spot.id}`;
      }
      const leg = route?.legs?.[idx];
      if (leg?.crossesBridge) {
        return `transition/bridge-${idx % 2}`;
      }
      return `transition/walk-${idx % 6}`;
    }
    return null;
  }

  function ensureMusicAudio() {
    if (musicAudio || typeof Audio === 'undefined') return musicAudio;
    // Chargement strictement à la demande : 0 octet téléchargé tant que le mode Cinéma n'est pas lancé
    musicAudio = new Audio();
    musicAudio.preload = 'none';
    musicAudio.loop = true;
    musicAudio.src = './audio/paris-promenade.mp3';
    musicAudio.volume = 0;
    musicVolumeCurrent = 0;
    return musicAudio;
  }

  // --- ÉTAT DU PLANIFICATEUR ---
  const state = {
    isOpen: false,
    activeTab: 'presets', // 'presets' | 'custom'
    activePresetId: null,
    customStopIds: ['louvre', 'notre-dame', 'pantheon'],
    durationMode: 'half', // 'half' (4h = 240m) | 'full' (8h = 480m)
    startHour: 9.5, // 09h30 par défaut (horaires réalistes cumulés)
    includeLunch: true, // Pause déjeuner conseillée (1h15) dès que le parcours croise midi
    lunchChoiceIdx: 0, // Permet de basculer entre les 3 meilleures brasseries proches
    autoOptimize: true,
    includedSuggestionIds: new Set(),
    activeRoute: null,
    activeSchedule: null,
    routeVisible: true,
    suggestions: [],
    isLoadingGraph: false,
    preview: {
      active: false,
      paused: false,
      phase: 'stop', // 'stop' | 'travel'
      stopIdx: 0,
      legIdx: 0,
      t: 0,
      stopElapsed: 0,
      stopRealElapsed: 0,
      travelSecCurrent: 5.5,
      speedIdx: 0,
      musicMuted: false,
      voiceMuted: false,
      isSpeaking: false,
      drawerWasOpen: false,
      blendInRemaining: 0,
      plan: null,
      lastPostcardIdx: -1,
      postcardVisible: false,
      camPosSmooth: new THREE.Vector3(),
      lookTargetSmooth: new THREE.Vector3(),
    },
  };

  /**
   * Calcule l'emploi du temps RÉEL cumulé (visites + marche réelle + pause déjeuner conseillée 1h15 si le créneau croise midi).
   */
  function computeItinerarySchedule(route) {
    if (!route || !route.stops || route.stops.length === 0) return null;
    const stops = route.stops;
    const legs = route.legs || [];
    const startH = state.startHour;
    const stopTimes = [];
    let clockH = startH;
    let lunchBreak = null;

    for (let i = 0; i < stops.length; i++) {
      const visitMin = stops[i].visitMinutes || 45;
      const arriveH = clockH;
      const departH = arriveH + visitMin / 60;
      stopTimes.push({ arriveH, departH, visitMin });
      clockH = departH;

      if (i < legs.length) {
        const walkMin = legs[i].walkMinutes || 10;
        const nextVisitMin = stops[i + 1].visitMinutes || 45;
        const nextDepartIfNoLunch = clockH + (walkMin + nextVisitMin) / 60;

        // Insère une vraie pause déjeuner (1h15) au créneau le plus naturel autour de midi (11h30–14h00)
        const shouldInsertLunch =
          state.includeLunch &&
          !lunchBreak &&
          startH <= 13.0 &&
          ((clockH >= 11.7 && clockH <= 14.0) || (clockH >= 11.15 && nextDepartIfNoLunch >= 13.15));

        if (shouldInsertLunch) {
          const curWalkPos = getStopWalkCoords(stops[i]).pos;
          const nxtWalkPos = getStopWalkCoords(stops[i + 1]).pos;
          const refX = curWalkPos.x * 0.65 + nxtWalkPos.x * 0.35;
          const refZ = curWalkPos.z * 0.65 + nxtWalkPos.z * 0.35;

          const ranked = PARIS_LUNCH_SPOTS
            .map((spot) => {
              const d = Math.hypot(spot.pos.x - refX, spot.pos.z - refZ);
              return { ...spot, distM: Math.round(d), walkMin: Math.max(1, Math.round(d / 75)) };
            })
            .sort((a, b) => a.distM - b.distM)
            .slice(0, 3);

          const picked = ranked[state.lunchChoiceIdx % ranked.length] || ranked[0];
          const lunchStartH = clockH;
          const lunchEndH = lunchStartH + LUNCH_DURATION_MIN / 60;
          lunchBreak = {
            afterStopIdx: i,
            startH: lunchStartH,
            endH: lunchEndH,
            durationMin: LUNCH_DURATION_MIN,
            spot: picked,
            alternatives: ranked,
          };
          clockH = lunchEndH;
        }

        clockH += walkMin / 60;
      }
    }

    const endH = stopTimes[stopTimes.length - 1]?.departH || startH;
    const totalRealMinutes = Math.round((endH - startH) * 60);
    return {
      startH,
      endH,
      stopTimes,
      lunchBreak,
      totalRealMinutes,
    };
  }

  function syncRouteVisibilityUI() {
    const hasRoute = Boolean(state.activeRoute);
    const vis = hasRoute && state.routeVisible;
    routeGroup.visible = vis;

    if (ui.itineraryActivePill) {
      ui.itineraryActivePill.hidden = !hasRoute;
      ui.itineraryActivePill.classList.toggle('is-muted', !vis);
    }
    if (ui.btnItineraryToggleVis) {
      ui.btnItineraryToggleVis.setAttribute('aria-pressed', String(vis));
      ui.btnItineraryToggleVis.title = vis
        ? (isEn() ? 'Hide 3D route without losing your itinerary' : 'Masquer le tracé 3D sans perdre ton itinéraire')
        : (isEn() ? 'Show 3D route on Paris' : 'Réafficher le tracé 3D sur Paris');
    }
    if (ui.itineraryToggleVisLabel) {
      ui.itineraryToggleVisLabel.textContent = vis ? t('itinHideRoute') : t('itinShowRoute');
    }
    if (ui.btnItineraryDrawerVis) {
      ui.btnItineraryDrawerVis.setAttribute('aria-pressed', String(vis));
      ui.btnItineraryDrawerVis.textContent = vis ? t('itinHide') : t('itinShow');
    }
  }

  function setRouteVisible(visible) {
    state.routeVisible = Boolean(visible);
    syncRouteVisibilityUI();
    if (state.activeRoute) {
      announceStatus(
        state.routeVisible
          ? (isEn() ? '3D route shown on Paris.' : 'Tracé 3D affiché sur Paris.')
          : (isEn() ? '3D route hidden (itinerary kept).' : 'Tracé 3D masqué (itinéraire conservé).')
      );
    }
  }

  function clear3DRoute() {
    while (routeGroup.children.length > 0) {
      routeGroup.remove(routeGroup.children[0]);
    }
    disposableGeos.forEach((g) => g.dispose());
    disposableTexs.forEach((t) => t.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableGeos = [];
    disposableTexs = [];
    disposableMats = [];
    routeSampledPts = [];
    routeCumDist = [];
    routeTotal3DLen = 0;
    routeRibbonMeta = null;
    stepSprites = [];
    walkerCouple = null;
  }

  function setRibbonDrawFraction(frac) {
    if (!routeRibbonMeta) return;
    const { coreGeo, haloGeo, tubularSegs, radialSegs } = routeRibbonMeta;
    if (frac === null || frac === undefined || frac >= 0.999) {
      coreGeo.setDrawRange(0, Infinity);
      haloGeo.setDrawRange(0, Infinity);
      return;
    }
    const clamped = THREE.MathUtils.clamp(frac, 0.012, 1);
    const segs = Math.max(1, Math.min(tubularSegs, Math.round(clamped * tubularSegs)));
    const count = segs * radialSegs * 6;
    coreGeo.setDrawRange(0, count);
    haloGeo.setDrawRange(0, count);
  }

  function buildBeveledStreetPolyline(rawPts2D, bevelM = 3.0) {
    if (rawPts2D.length <= 2) return rawPts2D.slice();
    const out = [rawPts2D[0]];
    for (let i = 1; i < rawPts2D.length - 1; i++) {
      const a = rawPts2D[i - 1];
      const b = rawPts2D[i];
      const c = rawPts2D[i + 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const bcx = c.x - b.x;
      const bcz = c.z - b.z;
      const lenAB = Math.hypot(abx, abz);
      const lenBC = Math.hypot(bcx, bcz);
      if (lenAB < 2.0 || lenBC < 2.0) {
        out.push(b);
        continue;
      }
      const dot = (abx * bcx + abz * bcz) / (lenAB * lenBC);
      // Si l'angle est quasi-droit (> 15° de virage), crée un micro-chanfrein de 3 m sans jamais dépasser sur un immeuble !
      if (dot < 0.96) {
        const cut = Math.min(bevelM, lenAB * 0.32, lenBC * 0.32);
        const onBr = Boolean(b.onBridge);
        out.push({ x: b.x - (abx / lenAB) * cut, z: b.z - (abz / lenAB) * cut, onBridge: onBr || Boolean(a.onBridge) });
        out.push({ x: b.x + (bcx / lenBC) * cut, z: b.z + (bcz / lenBC) * cut, onBridge: onBr || Boolean(c.onBridge) });
      } else {
        out.push(b);
      }
    }
    out.push(rawPts2D[rawPts2D.length - 1]);
    return out;
  }

  function build3DRoute(routeResult) {
    clear3DRoute();
    if (!routeResult || !routeResult.stops || routeResult.stops.length < 2) return;

    // 1. Rassembler la polyligne 3D strictement centrée sur les vraies rues OSM (avec surélévation nette sur les ponts)
    const pts3D = [];
    const legPtEndIdx = [];
    const push3D = (x, z, onBridge = false) => {
      const y = onBridge ? 4.88 : getParisElevation(x, z) + 0.62;
      const last = pts3D[pts3D.length - 1];
      if (!last || Math.hypot(x - last.x, z - last.z) > 0.8) {
        pts3D.push(new THREE.Vector3(x, y, z));
      }
    };

    for (let l = 0; l < routeResult.legs.length; l++) {
      const beveled = buildBeveledStreetPolyline(routeResult.legs[l].points, 2.2);
      for (let i = 0; i < beveled.length; i++) {
        const cur = beveled[i];
        if (i > 0) {
          const prev = beveled[i - 1];
          const segLen = Math.hypot(cur.x - prev.x, cur.z - prev.z);
          if (segLen > 24) {
            const steps = Math.ceil(segLen / 22);
            const segBridge = Boolean(prev.onBridge && cur.onBridge);
            for (let s = 1; s < steps; s++) {
              const f = s / steps;
              push3D(prev.x + (cur.x - prev.x) * f, prev.z + (cur.z - prev.z) * f, segBridge);
            }
          }
        }
        push3D(cur.x, cur.z, Boolean(cur.onBridge));
      }
      legPtEndIdx.push(Math.max(0, pts3D.length - 1));
    }

    if (pts3D.length >= 2) {
      // CurvePath de segments linéaires exacts : le ruban doré épouse 100 % la chaussée réelle sans jamais couper un coin d'immeuble !
      const pathCurve = new THREE.CurvePath();
      for (let i = 0; i < pts3D.length - 1; i++) {
        if (pts3D[i].distanceToSquared(pts3D[i + 1]) > 0.04) {
          pathCurve.add(new THREE.LineCurve3(pts3D[i], pts3D[i + 1]));
        }
      }
      const tubularSegs = Math.min(1400, Math.max(140, Math.round(routeResult.totalDistanceM / 8)));
      const radialSegs = 8;

      // Ruban doré élégant posé au ras des vraies rues (rayon 1,25 m + halo doux 2,6 m)
      const coreGeo = new THREE.TubeGeometry(pathCurve, tubularSegs, 1.25, radialSegs, false);
      const haloGeo = new THREE.TubeGeometry(pathCurve, tubularSegs, 2.6, radialSegs, false);
      disposableGeos.push(coreGeo, haloGeo);

      const coreMesh = new THREE.Mesh(coreGeo, matRouteCore);
      coreMesh.renderOrder = 3;
      const haloMesh = new THREE.Mesh(haloGeo, matRouteHalo);
      haloMesh.renderOrder = 2;
      routeGroup.add(haloMesh, coreMesh);

      // Petit couple de promeneurs parisiens articulés marchant côte à côte le long des rues !
      walkerCouple = buildWalkingCoupleGroup();
      walkerCouple.group.position.copy(pts3D[0]);
      walkerLastPos.copy(pts3D[0]);
      walkerPhase = 0;
      routeGroup.add(walkerCouple.group);

      // Pré-échantillonnage uniforme pour le couple marcheur & le tracé progressif en Mode Cinéma
      routeSampledPts = pts3D;
      routeCumDist = [0];
      let acc = 0;
      for (let i = 1; i < pts3D.length; i++) {
        acc += pts3D[i].distanceTo(pts3D[i - 1]);
        routeCumDist.push(acc);
      }
      routeTotal3DLen = acc;
      walkerProgress = 0;

      const legFracs = [];
      let prevFrac = 0;
      for (let l = 0; l < legPtEndIdx.length; l++) {
        const endFrac = routeTotal3DLen > 0 ? routeCumDist[legPtEndIdx[l]] / routeTotal3DLen : (l + 1) / legPtEndIdx.length;
        legFracs.push({ start: prevFrac, end: endFrac });
        prevFrac = endFrac;
      }
      routeRibbonMeta = { coreGeo, haloGeo, tubularSegs, radialSegs, legFracs };
    }

    // 2. Médaillons numérotés 1..N + faisceaux lumineux dorés verticaux sur chaque étape
    routeResult.stops.forEach((stop, idx) => {
      const baseH = stop.pinHeight || (stop.id === 'tour-eiffel' ? 345 : 78);
      const badgeY = stop.pos.y + Math.max(46, Math.min(baseH + 34, 155));
      const beamH = Math.max(30, badgeY - stop.pos.y - 12);
      const beamGeo = new THREE.CylinderGeometry(0.9, 2.2, beamH, 8, 1, true);
      disposableGeos.push(beamGeo);
      const beam = new THREE.Mesh(beamGeo, matBeacon);
      beam.position.set(stop.pos.x, stop.pos.y + beamH * 0.5 + 2, stop.pos.z);
      routeGroup.add(beam);

      // Anneau lumineux posé proprement au ras de la rue (ancre OSM) pour raccorder net le ruban au monument
      const anchor =
        idx === 0
          ? routeResult.legs[0]?.startAnchor || stop.pos
          : routeResult.legs[idx - 1]?.endAnchor || stop.pos;
      const anchorY = getParisElevation(anchor.x, anchor.z);
      const ringGeo = new THREE.RingGeometry(5.2, 7.8, 28);
      ringGeo.rotateX(-Math.PI * 0.5);
      disposableGeos.push(ringGeo);
      const ring = new THREE.Mesh(ringGeo, matRouteCore);
      ring.position.set(anchor.x, anchorY + 0.42, anchor.z);
      routeGroup.add(ring);

      const tex = createStepBadgeTexture(idx + 1, getMonumentText(stop).shortName);
      const spMat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      disposableTexs.push(tex);
      disposableMats.push(spMat);

      const sprite = new THREE.Sprite(spMat);
      sprite.position.set(stop.pos.x, badgeY + 12, stop.pos.z);
      sprite.scale.set(78, 78, 1);
      sprite.renderOrder = 20;
      routeGroup.add(sprite);
      stepSprites.push({ sprite, baseY: badgeY + 12, stopIdx: idx });
    });
  }

  function samplePointAtDist(d) {
    if (routeSampledPts.length === 0) return new THREE.Vector3();
    if (d <= 0) return routeSampledPts[0].clone();
    if (d >= routeTotal3DLen) return routeSampledPts[routeSampledPts.length - 1].clone();
    let lo = 0;
    let hi = routeCumDist.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (routeCumDist[mid] <= d) lo = mid;
      else hi = mid;
    }
    const seg = routeCumDist[hi] - routeCumDist[lo] || 1;
    const f = (d - routeCumDist[lo]) / seg;
    return routeSampledPts[lo].clone().lerp(routeSampledPts[hi], f);
  }

  /**
   * Cadre automatiquement la caméra Drone pour englober tout l'itinéraire lumineux sur Paris.
   */
  function frameWholeItinerary(routeResult = state.activeRoute) {
    if (!routeResult || !routeResult.stops || routeResult.stops.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    const consider = (x, z) => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    };

    routeResult.stops.forEach((s) => consider(s.pos.x, s.pos.z));
    routeResult.legs.forEach((leg) => leg.points.forEach((p) => consider(p.x, p.z)));

    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const span = Math.max(420, Math.hypot(maxX - minX, maxZ - minZ));
    const camAlt = THREE.MathUtils.clamp(span * 0.52, 230, 1480);
    const camDist = THREE.MathUtils.clamp(span * 0.78, 340, 2100);

    // Légèrement décalé vers le Sud-Ouest + compensation visuelle pour le panneau gauche ouvert
    const leftBiasX = state.isOpen ? -span * 0.14 : 0;
    const target = new THREE.Vector3(cx + leftBiasX, getParisElevation(cx, cz) + 22, cz);
    const camPos = new THREE.Vector3(cx + leftBiasX - camDist * 0.34, camAlt, cz + camDist * 0.78);
    controller.setMode('orbit');
    controller.flyArcTo(camPos, target, 1.55);
  }

  // --- MOTEUR CINÉMA : SPLINES LISSEÉS, MUSIQUE + DUCKING, VOIX OFF FR & CARTE POSTALE ---
  const _tmpCamA = new THREE.Vector3();
  const _tmpLookA = new THREE.Vector3();
  const _tmpCamB = new THREE.Vector3();
  const _tmpLookB = new THREE.Vector3();
  const _tmpMidCam = new THREE.Vector3();
  const _tmpMidLook = new THREE.Vector3();
  const _desiredCam = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();

  function smootherstep(t) {
    const x = THREE.MathUtils.clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  }

  function prefersReducedMotion() {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  function getPreviewSpeed() {
    return PREVIEW_SPEEDS[state.preview.speedIdx] || 1;
  }

  function firstSentence(text, maxLen = 420) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    // Conserve la première phrase COMPLÈTE (sans jamais tronquer brutalement en milieu de phrase !)
    const m = clean.match(/^.+?[.!?](?=\s|$)/);
    let s = m ? m[0].trim() : clean;
    if (s.length > maxLen) {
      s = `${s.slice(0, maxLen - 1).replace(/\s+\S*$/, '')}…`;
    }
    return s;
  }

  function formatSpokenHour(hourFloat) {
    const totalMin = Math.round(hourFloat * 60 / 5) * 5;
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (isEn()) {
      return m === 0 ? `${h} o'clock` : `${h}:${String(m).padStart(2, '0')}`;
    }
    if (m === 0) return `${h} heures`;
    return `${h} heures ${m}`;
  }

  function splitCinemaSentences(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const matches = clean.match(/[^.!?]+[.!?…]*/g);
    if (!matches) return [clean];
    return matches.map((s) => s.trim()).filter(Boolean);
  }

  function cancelCinemaSpeech() {
    speechToken++;
    pendingCinemaLine = null;
    activeUtterance = null;
    if (romaneVoiceAudio) {
      try {
        romaneVoiceAudio.pause();
        romaneVoiceAudio.onended = null;
        romaneVoiceAudio.onerror = null;
      } catch {
        // Ignore
      }
    }
    if (speechSafetyTimer) {
      clearTimeout(speechSafetyTimer);
      speechSafetyTimer = null;
    }
    if (speechNextDelayTimer) {
      clearTimeout(speechNextDelayTimer);
      speechNextDelayTimer = null;
    }
    state.preview.isSpeaking = false;
    if (hasSpeech) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  function speakCinemaLine(text, { interrupt = true, trackKey = null } = {}) {
    const pv = state.preview;
    if ((!text && !trackKey) || pv.voiceMuted || !pv.active || pv.paused) return;

    // Sans coupure lors d'une transition automatique : si une phrase parle encore, on la laisse finir !
    if (!interrupt && pv.isSpeaking) {
      pendingCinemaLine = { text, trackKey };
      return;
    }

    cancelCinemaSpeech();
    const token = speechToken;

    const finishAll = () => {
      if (token !== speechToken) return;
      activeUtterance = null;
      if (speechSafetyTimer) {
        clearTimeout(speechSafetyTimer);
        speechSafetyTimer = null;
      }
      pv.isSpeaking = false;
      if (pendingCinemaLine && pv.active && !pv.paused && !pv.voiceMuted) {
        const queued = pendingCinemaLine;
        pendingCinemaLine = null;
        speechNextDelayTimer = setTimeout(() => {
          speechNextDelayTimer = null;
          if (token === speechToken && pv.active && !pv.paused && !pv.voiceMuted) {
            speakCinemaLine(queued.text, { interrupt: true, trackKey: queued.trackKey });
          }
        }, 280);
      }
    };

    // 1. Priorité absolue : voix naturelle Gradium pré-enregistrée (FR: Romane / EN: Everly)
    const activeVoiceManifest = voiceManifestCache[getLang()];
    const romaneTrack = trackKey && activeVoiceManifest && activeVoiceManifest.tracks ? activeVoiceManifest.tracks[trackKey] : null;
    if (romaneTrack && romaneTrack.file && typeof Audio !== 'undefined') {
      if (!romaneVoiceAudio) {
        romaneVoiceAudio = new Audio();
      }
      const rel = String(romaneTrack.file).replace(/^\.?\//, '');
      romaneVoiceAudio.src = `./${rel}`;
      const spd = getPreviewSpeed();
      romaneVoiceAudio.playbackRate = spd >= 2 ? 1.15 : spd >= 1.5 ? 1.07 : 1.0;
      romaneVoiceAudio.volume = 0.96;
      pv.isSpeaking = true;

      let settled = false;
      const doneAudio = () => {
        if (settled || token !== speechToken) return;
        settled = true;
        finishAll();
      };
      romaneVoiceAudio.onended = doneAudio;
      romaneVoiceAudio.onerror = doneAudio;
      speechSafetyTimer = setTimeout(doneAudio, Math.max(12000, ((romaneTrack.duration || 10) + 4) * 1000));
      romaneVoiceAudio.play().catch(doneAudio);
      return;
    }

    // 2. Repli Web Speech API si la piste n'est pas encore générée
    if (!text || !hasSpeech) return;
    if (!preferredCinemaVoice) {
      preferredCinemaVoice = pickCinemaVoice();
    }

    const sentences = splitCinemaSentences(text);
    if (!sentences.length) return;

    let idx = 0;
    pv.isSpeaking = true;

    const speakNext = () => {
      if (token !== speechToken || !pv.active || pv.paused || pv.voiceMuted) {
        finishAll();
        return;
      }
      if (idx >= sentences.length) {
        finishAll();
        return;
      }

      const sentence = sentences[idx];
      const utt = new SpeechSynthesisUtterance(sentence);
      utt.lang = isEn() ? 'en-US' : 'fr-FR';
      const spd = getPreviewSpeed();
      utt.rate = spd >= 2 ? 1.15 : spd >= 1.5 ? 1.07 : 1.0;
      utt.pitch = 1.0;
      if (preferredCinemaVoice) utt.voice = preferredCinemaVoice;

      // Référence forte pour éviter le garbage-collection Chromium en pleine phrase !
      activeUtterance = utt;

      let settled = false;
      const doneOne = () => {
        if (settled || token !== speechToken) return;
        settled = true;
        if (speechSafetyTimer) {
          clearTimeout(speechSafetyTimer);
          speechSafetyTimer = null;
        }
        idx++;
        speakNext();
      };

      utt.onstart = () => {
        if (token === speechToken) pv.isSpeaking = true;
      };
      utt.onend = doneOne;
      utt.onerror = doneOne;

      // Garde-fou très généreux (ne coupe jamais une voix française normale en train de parler)
      speechSafetyTimer = setTimeout(doneOne, Math.max(10500, sentence.length * 175));

      try {
        window.speechSynthesis.speak(utt);
      } catch {
        doneOne();
      }
    };

    speakNext();
  }

  function buildStopNarration(route, plan, stopIdx) {
    const stop = route.stops[stopIdx];
    const mt = getMonumentText(stop);
    const hour = plan.stopHours[stopIdx];
    const spokenTime = formatSpokenHour(hour);
    const teaser = firstSentence(mt.summary);
    const isFirst = stopIdx === 0;
    const isLast = stopIdx === route.stops.length - 1;

    if (isEn()) {
      if (isFirst) return `${spokenTime}: your day in Paris begins at ${mt.name}. ${teaser}`;
      if (isLast && hour >= 19.6) return `${spokenTime}: night falls over Paris as the lights glow around ${mt.name}. ${teaser}`;
      if (hour >= 18.0 && hour < 19.8) return `${spokenTime}, golden hour: arriving at ${mt.name}. ${teaser}`;
      return `${spokenTime}: arriving at ${mt.name}. ${teaser}`;
    }

    if (isFirst) {
      return `${spokenTime} : début de ta journée à Paris devant ${mt.name}. ${teaser}`;
    }
    if (isLast && hour >= 19.6) {
      return `${spokenTime} : la nuit tombe sur Paris et les illuminations s’allument devant ${mt.name}. ${teaser}`;
    }
    if (hour >= 18.0 && hour < 19.8) {
      return `${spokenTime}, à l’heure dorée : arrivée à ${mt.name}. ${teaser}`;
    }
    return `${spokenTime} : arrivée à ${mt.name}. ${teaser}`;
  }

  function buildLegNarration(route, plan, legIdx) {
    const leg = route.legs[legIdx];
    const nextStop = route.stops[legIdx + 1];
    if (!leg || !nextStop) return '';
    const nextMt = getMonumentText(nextStop);

    const namedStreets = (leg.streets || []).filter((s) => s && s.length > 2).slice(0, 2);
    const lunch = plan?.schedule?.lunchBreak;

    if (isEn()) {
      const walkTxt = leg.walkMinutes <= 1 ? 'a short stroll' : `${leg.walkMinutes} minutes on foot`;
      const lunchPrefix =
        lunch && lunch.afterStopIdx === legIdx
          ? `After a recommended lunch break at ${getLunchSpotText(lunch.spot).name}, `
          : '';
      if (namedStreets.length >= 2) {
        const via = `${namedStreets[0]} and ${namedStreets[1]}`;
        const body = leg.crossesBridge
          ? `we cross the Seine towards ${nextMt.shortName} via ${via}, ${walkTxt}.`
          : `heading to ${nextMt.shortName} via ${via}, ${walkTxt}.`;
        return lunchPrefix ? `${lunchPrefix}${body}` : body.charAt(0).toUpperCase() + body.slice(1);
      }
      const fallback = `on our way to ${nextMt.shortName}, ${walkTxt}.`;
      return lunchPrefix ? `${lunchPrefix}${fallback}` : fallback.charAt(0).toUpperCase() + fallback.slice(1);
    }

    const walkTxt = leg.walkMinutes <= 1 ? 'quelques pas' : `${leg.walkMinutes} minutes à pied`;
    const lunchPrefix =
      lunch && lunch.afterStopIdx === legIdx
        ? `Après une pause déjeuner conseillée au ${lunch.spot.name} (${formatSpokenHour(lunch.startH)} à ${formatSpokenHour(lunch.endH)}), `
        : '';

    if (namedStreets.length >= 2) {
      const via = `${namedStreets[0]} et ${namedStreets[1]}`;
      const body = leg.crossesBridge
        ? `on traverse la Seine vers ${nextMt.shortName} par ${via}, ${walkTxt}.`
        : `cap sur ${nextMt.shortName} par ${via}, ${walkTxt}.`;
      return lunchPrefix ? `${lunchPrefix}${body}` : body.charAt(0).toUpperCase() + body.slice(1);
    }
    if (namedStreets.length === 1) {
      const body = leg.crossesBridge
        ? `traversée de la Seine vers ${nextMt.shortName} par ${namedStreets[0]}, ${walkTxt}.`
        : `en route vers ${nextMt.shortName} par ${namedStreets[0]}, ${walkTxt}.`;
      return lunchPrefix ? `${lunchPrefix}${body}` : body.charAt(0).toUpperCase() + body.slice(1);
    }
    const fallback = `en route vers ${nextMt.shortName}, à ${walkTxt}.`;
    return lunchPrefix ? `${lunchPrefix}${fallback}` : fallback.charAt(0).toUpperCase() + fallback.slice(1);
  }

  function buildSmoothedLegCurve(leg) {
    const raw = leg.points || [];
    if (raw.length < 2) {
      const p0 = new THREE.Vector3(leg.from.pos.x, getParisElevation(leg.from.pos.x, leg.from.pos.z) + 5, leg.from.pos.z);
      const p1 = new THREE.Vector3(leg.to.pos.x, getParisElevation(leg.to.pos.x, leg.to.pos.z) + 5, leg.to.pos.z);
      return new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.5), p1], false, 'centripetal', 0.5);
    }

    // 1. Ré-échantillonnage régulier (~38 m) pour lisser les virages serrés à 90° en courbes aériennes douces
    const resampled = [{ x: raw[0].x, z: raw[0].z }];
    let acc = 0;
    const stepM = 38;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const seg = Math.hypot(b.x - a.x, b.z - a.z);
      if (seg < 1e-3) continue;
      let d = stepM - acc;
      while (d <= seg) {
        const f = d / seg;
        resampled.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f });
        d += stepM;
      }
      acc = seg - (d - stepM);
    }
    const lastRaw = raw[raw.length - 1];
    const lastRes = resampled[resampled.length - 1];
    if (Math.hypot(lastRaw.x - lastRes.x, lastRaw.z - lastRes.z) > 8) {
      resampled.push({ x: lastRaw.x, z: lastRaw.z });
    } else {
      resampled[resampled.length - 1] = { x: lastRaw.x, z: lastRaw.z };
    }

    // 2. Trois passes de lissage Laplacien sur les points intérieurs (extrémités ancrées)
    let pts = resampled;
    for (let pass = 0; pass < 3; pass++) {
      if (pts.length <= 2) break;
      const next = [pts[0]];
      for (let i = 1; i < pts.length - 1; i++) {
        next.push({
          x: pts[i - 1].x * 0.25 + pts[i].x * 0.5 + pts[i + 1].x * 0.25,
          z: pts[i - 1].z * 0.25 + pts[i].z * 0.5 + pts[i + 1].z * 0.25,
        });
      }
      next.push(pts[pts.length - 1]);
      pts = next;
    }

    const vecs = pts.map((p) => new THREE.Vector3(p.x, getParisElevation(p.x, p.z) + 5, p.z));
    return new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
  }

  function buildPreviewPlan(route) {
    const stops = route.stops;
    const legs = route.legs;
    const reduced = prefersReducedMotion();

    // 1. Courbes lissées par tronçon
    const legCurves = legs.map((leg) => buildSmoothedLegCurve(leg));

    // 2. Spécifications de cadrage orbital par monument (sans saut à l'arrivée)
    const stopSpecs = stops.map((stop, idx) => {
      const isEiffel = stop.id === 'tour-eiffel';
      const isTall = ['sacre-coeur', 'arc-de-triomphe', 'notre-dame', 'pantheon', 'palais-garnier', 'invalides', 'louvre'].includes(stop.id);
      const radius = isEiffel ? 395 : isTall ? 205 : 172;
      const orbitHeight = isEiffel ? 235 : isTall ? 124 : 108;
      const targetHeight = isEiffel ? 125 : Math.min(38, Math.max(18, (stop.pinHeight || 42) * 0.44));

      let entryAngle;
      if (idx === 0 && stop.defaultCameraPos) {
        entryAngle = Math.atan2(stop.defaultCameraPos.z - stop.pos.z, stop.defaultCameraPos.x - stop.pos.x);
      } else if (idx > 0 && legCurves[idx - 1]) {
        const curve = legCurves[idx - 1];
        const pTail = curve.getPointAt(0.84);
        const pHead = curve.getPointAt(1.0);
        const dx = pHead.x - pTail.x;
        const dz = pHead.z - pTail.z;
        entryAngle = Math.hypot(dx, dz) > 1 ? Math.atan2(-dz, -dx) - 0.42 : 0.75;
      } else {
        entryAngle = 0.75;
      }

      const sweepRad = reduced ? 0.14 : 0.58;
      return { radius, orbitHeight, targetHeight, entryAngle, sweepRad };
    });

    // 3. Emploi du temps RÉEL cumulé (vraies durées de visite + vraie marche + pause déjeuner conseillée !)
    const schedule = state.activeSchedule || computeItinerarySchedule(route);
    const stopHours = schedule
      ? schedule.stopTimes.map((st) => st.arriveH)
      : stops.map((_, i) => state.startHour + i * 1.15);
    const stopDepartHours = schedule
      ? schedule.stopTimes.map((st) => st.departH)
      : stopHours.map((h, i) => h + (stops[i].visitMinutes || 45) / 60);

    return { legCurves, stopSpecs, stopHours, stopDepartHours, schedule, reduced };
  }

  function evaluateStopPose(route, plan, stopIdx, progress01, outCam, outLook) {
    const stop = route.stops[stopIdx];
    const spec = plan.stopSpecs[stopIdx];
    const p = THREE.MathUtils.clamp(progress01, 0, 1);
    const ang = spec.entryAngle + spec.sweepRad * p;
    const yWave = Math.sin(p * Math.PI) * (plan.reduced ? 1.8 : 7.5);
    outCam.set(
      stop.pos.x + Math.cos(ang) * spec.radius,
      stop.pos.y + spec.orbitHeight + yWave,
      stop.pos.z + Math.sin(ang) * spec.radius
    );
    outLook.set(stop.pos.x, stop.pos.y + spec.targetHeight, stop.pos.z);
  }

  function evaluateLegPose(route, plan, legIdx, rawT, outCam, outLook) {
    const leg = route.legs[legIdx];
    const curve = plan.legCurves[legIdx];
    const s = smootherstep(rawT);

    // Poses exactes de sortie de l'étape précédente et d'entrée de l'étape suivante (continuité C2)
    evaluateStopPose(route, plan, legIdx, 1.0, _tmpCamA, _tmpLookA);
    evaluateStopPose(route, plan, legIdx + 1, 0.0, _tmpCamB, _tmpLookB);

    const groundPt = curve.getPointAt(s);
    const aheadPt = curve.getPointAt(Math.min(1, s + 0.14));
    const behindPt = curve.getPointAt(Math.max(0, s - 0.06));
    const dx = aheadPt.x - behindPt.x;
    const dz = aheadPt.z - behindPt.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const ux = dx / dLen;
    const uz = dz / dLen;

    const groundY = getParisElevation(groundPt.x, groundPt.z);
    const arcLift = Math.sin(Math.PI * s) * THREE.MathUtils.clamp(leg.distanceM * 0.048, 32, 92);
    const sideSign = legIdx % 2 === 0 ? 1 : -1;

    _tmpMidCam.set(
      groundPt.x - ux * 168 - uz * 56 * sideSign,
      groundY + 122 + arcLift,
      groundPt.z - uz * 168 + ux * 56 * sideSign
    );
    _tmpMidLook.set(groundPt.x + ux * 92, groundY + 24, groundPt.z + uz * 92);

    const wStart = 1 - THREE.MathUtils.smoothstep(s, 0.0, 0.28);
    const wEnd = THREE.MathUtils.smoothstep(s, 0.72, 1.0);
    const wMid = Math.max(0, 1 - wStart - wEnd);
    const wSum = wStart + wMid + wEnd || 1;

    outCam
      .set(0, 0, 0)
      .addScaledVector(_tmpCamA, wStart / wSum)
      .addScaledVector(_tmpMidCam, wMid / wSum)
      .addScaledVector(_tmpCamB, wEnd / wSum);

    outLook
      .set(0, 0, 0)
      .addScaledVector(_tmpLookA, wStart / wSum)
      .addScaledVector(_tmpMidLook, wMid / wSum)
      .addScaledVector(_tmpLookB, wEnd / wSum);

    const minSafeY = getParisElevation(outCam.x, outCam.z) + 52;
    if (outCam.y < minSafeY) outCam.y = minSafeY;
  }

  function updatePostcardContent(stopIdx) {
    if (!ui.itineraryPostcard || !state.activeRoute || !state.preview.plan) return;
    const route = state.activeRoute;
    const plan = state.preview.plan;
    const stop = route.stops[stopIdx];
    if (!stop) return;

    state.preview.lastPostcardIdx = stopIdx;
    const total = route.stops.length;
    const timeStr = lighting.formatHour(plan.stopHours[stopIdx]);
    const mt = getMonumentText(stop);

    if (ui.postcardStepBadge) {
      ui.postcardStepBadge.textContent = t('itinPostcardStep', { i: stopIdx + 1, n: total, time: timeStr });
    }
    if (ui.postcardTitle) {
      ui.postcardTitle.textContent = mt.name;
    }
    if (ui.postcardMeta) {
      ui.postcardMeta.textContent = `${mt.district} • ${t('itinVisitMin', { m: stop.visitMinutes })}`;
    }
    if (ui.postcardRouteChip) {
      if (stopIdx === 0) {
        ui.postcardRouteChip.textContent = t('itinDayStart');
      } else {
        const prevLeg = route.legs[stopIdx - 1];
        const via =
          prevLeg && prevLeg.streets && prevLeg.streets.length > 0
            ? t('itinVia', { streets: prevLeg.streets.slice(0, 2).join(' → ') })
            : t('itinWalkAway', { m: prevLeg?.walkMinutes || 10 });
        ui.postcardRouteChip.textContent = via;
      }
    }
    if (ui.postcardSummary) {
      ui.postcardSummary.textContent = firstSentence(mt.summary);
    }

    const photo = resolveMonumentPhoto(stop.id);
    if (ui.postcardMedia && ui.postcardImg) {
      if (photo && photo.file) {
        const rel = String(photo.file).replace(/^\.?\//, '');
        ui.postcardImg.src = `./${rel}`;
        ui.postcardImg.alt = `Photo de ${stop.name}`;
        ui.postcardMedia.hidden = false;
      } else {
        ui.postcardMedia.hidden = true;
        ui.postcardImg.removeAttribute('src');
      }
    }

    // Pré-chargement discret de la photo de l'étape suivante pour une transition instantanée
    const nextStop = route.stops[stopIdx + 1];
    if (nextStop && typeof Image !== 'undefined') {
      const nextPhoto = resolveMonumentPhoto(nextStop.id);
      if (nextPhoto && nextPhoto.file) {
        const img = new Image();
        img.src = `./${String(nextPhoto.file).replace(/^\.?\//, '')}`;
      }
    }
  }

  function setPostcardVisible(visible) {
    if (!ui.itineraryPostcard) return;
    if (state.preview.postcardVisible === visible) return;
    state.preview.postcardVisible = visible;
    if (visible) {
      ui.itineraryPostcard.hidden = false;
      requestAnimationFrame(() => {
        if (state.preview.postcardVisible) {
          ui.itineraryPostcard.classList.add('is-visible');
        }
      });
    } else {
      ui.itineraryPostcard.classList.remove('is-visible');
      if (prefersReducedMotion()) {
        ui.itineraryPostcard.hidden = true;
      } else {
        setTimeout(() => {
          if (!state.preview.postcardVisible && ui.itineraryPostcard) {
            ui.itineraryPostcard.hidden = true;
          }
        }, 320);
      }
    }
  }

  function renderPreviewTimeline() {
    if (!ui.itineraryPreviewTimeline || !state.activeRoute) return;
    ui.itineraryPreviewTimeline.innerHTML = '';
    const stops = state.activeRoute.stops;

    stops.forEach((stop, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preview-step-dot';
      btn.dataset.stopIdx = String(idx);
      btn.textContent = String(idx + 1);
      btn.setAttribute('aria-label', `Étape ${idx + 1} : ${stop.shortName}`);
      btn.title = `${idx + 1}. ${stop.shortName}`;
      btn.addEventListener('click', () => {
        jumpToPreviewStop(idx);
      });
      li.appendChild(btn);
      ui.itineraryPreviewTimeline.appendChild(li);
    });
  }

  function syncPreviewTimelineState() {
    if (!ui.itineraryPreviewTimeline || !state.activeRoute) return;
    const pv = state.preview;
    const activeIdx = pv.phase === 'stop' ? pv.stopIdx : Math.min(state.activeRoute.stops.length - 1, pv.legIdx + 1);
    const buttons = ui.itineraryPreviewTimeline.querySelectorAll('.preview-step-dot');
    buttons.forEach((btn, idx) => {
      const isActive = idx === activeIdx;
      const isDone = idx < activeIdx;
      btn.classList.toggle('active', isActive);
      btn.classList.toggle('done', isDone);
      if (isActive) {
        btn.setAttribute('aria-current', 'step');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  }

  function updateAudioDucking(dt) {
    if (!musicAudio) return;
    const pv = state.preview;
    const wantAudio = pv.active && !pv.paused && !pv.musicMuted;
    const targetVol = !wantAudio
      ? 0
      : pv.isSpeaking && !pv.voiceMuted
        ? MUSIC_VOL_DUCKED
        : MUSIC_VOL_NORMAL;

    const rate = targetVol < musicVolumeCurrent ? 5.8 : 2.1;
    const alpha = 1 - Math.exp(-rate * Math.min(dt, 0.05));
    musicVolumeCurrent = THREE.MathUtils.lerp(musicVolumeCurrent, targetVol, alpha);
    if (Math.abs(musicVolumeCurrent - targetVol) < 0.002) {
      musicVolumeCurrent = targetVol;
    }
    musicAudio.volume = THREE.MathUtils.clamp(musicVolumeCurrent, 0, 1);

    if (!wantAudio && musicVolumeCurrent <= 0.003 && !musicAudio.paused) {
      musicAudio.pause();
    } else if (wantAudio && musicAudio.paused) {
      musicAudio.play().catch(() => {});
    }
  }

  function getRibbonFractionForState() {
    const pv = state.preview;
    if (!routeRibbonMeta || !state.activeRoute) return 1;
    const fracs = routeRibbonMeta.legFracs;
    if (!fracs.length) return 1;
    if (pv.phase === 'stop') {
      if (pv.stopIdx <= 0) return 0.002;
      const legInfo = fracs[Math.min(fracs.length - 1, pv.stopIdx - 1)];
      return legInfo ? legInfo.end : 1;
    }
    const legInfo = fracs[Math.min(fracs.length - 1, pv.legIdx)];
    if (!legInfo) return 1;
    const s = smootherstep(pv.t);
    // Arrêt exact sur legInfo.end (ZÉRO dépassement +0,035 et ZÉRO retour arrière à l'arrivée !)
    return THREE.MathUtils.clamp(THREE.MathUtils.lerp(legInfo.start, legInfo.end, s), 0.002, 1);
  }

  function jumpToPreviewStop(targetIdx) {
    const pv = state.preview;
    if (!pv.active || !state.activeRoute || !pv.plan) return;
    const clamped = THREE.MathUtils.clamp(targetIdx, 0, state.activeRoute.stops.length - 1);

    cancelCinemaSpeech();
    pv.phase = 'stop';
    pv.stopIdx = clamped;
    pv.legIdx = clamped;
    pv.t = 0;
    pv.stopElapsed = 0;
    pv.stopRealElapsed = 0;
    pv.blendInRemaining = 0.95;

    // Synchronise la caméra de départ du blend depuis la position actuelle
    pv.camPosSmooth.copy(camera.position);
    pv.lookTargetSmooth.copy(controller.orbit.target);

    if (state.isOpen) {
      state.isOpen = false;
      if (ui.itineraryDrawer) ui.itineraryDrawer.hidden = true;
      if (ui.btnItineraryMenu) {
        ui.btnItineraryMenu.classList.remove('active');
        ui.btnItineraryMenu.setAttribute('aria-expanded', 'false');
      }
    }
    pv.pausedByDrawer = false;
    if (pv.paused) {
      pv.paused = false;
      controller.setExternalCameraControl(true);
    }

    const hour = pv.plan.stopHours[clamped];
    lighting.setTimeOfDay(hour);
    onSyncSunUI?.();
    setRibbonDrawFraction(getRibbonFractionForState());
    updatePostcardContent(clamped);
    setPostcardVisible(true);
    updatePreviewHUD();
    speakCinemaLine(buildStopNarration(state.activeRoute, pv.plan, clamped), {
      trackKey: resolveRomaneTrackKey('stop', state.activeRoute, pv.plan, clamped),
    });
  }

  // --- PRÉVISUALISATION CINÉMA 3D + MUSIQUE + VOIX OFF + SOLEIL (9h00 -> 21h09) ---
  function startDayPreview() {
    if (!state.activeRoute || state.activeRoute.stops.length < 2) return;
    const pv = state.preview;

    if (pv.active && pv.paused) {
      togglePauseDayPreview();
      return;
    }

    controller.setMode('orbit');
    controller.cancelFlight();
    lighting.state.isPlaying = false;

    const plan = buildPreviewPlan(state.activeRoute);
    pv.plan = plan;
    pv.active = true;
    pv.paused = false;
    pv.phase = 'stop';
    pv.stopIdx = 0;
    pv.legIdx = 0;
    pv.t = 0;
    pv.stopElapsed = 0;
    pv.stopRealElapsed = 0;
    pv.blendInRemaining = 1.15;
    pv.lastPostcardIdx = -1;
    pv.drawerWasOpen = state.isOpen;

    // Mode Cinéma plein écran : masque le tiroir itinéraire, la barre latérale & les fiches
    document.body.classList.add('cinema-preview-active');
    if (ui.itineraryDrawer) ui.itineraryDrawer.hidden = true;
    if (ui.btnItineraryMenu) {
      ui.btnItineraryMenu.classList.remove('active');
      ui.btnItineraryMenu.setAttribute('aria-expanded', 'false');
    }
    state.isOpen = false;
    onCloseOtherPanels?.();
    if (ui.poiCard && ui.poiCard.open) {
      try {
        ui.poiCard.close();
      } catch {
        // Ignore
      }
    }

    // Active le contrôle caméra exclusif sans interférence d'OrbitControls
    pv.camPosSmooth.copy(camera.position);
    pv.lookTargetSmooth.copy(controller.orbit.target);
    controller.setExternalCameraControl(true);

    // Démarre à l'heure réelle de départ devant la 1re étape (ruban prêt à se dérouler sans dépassement)
    setRouteVisible(true);
    lighting.setTimeOfDay(plan.stopHours[0]);
    onSyncSunUI?.();
    setRibbonDrawFraction(0.002);

    // Lance la bande-son parisienne (lazy-loaded) avec fondu d'entrée progressif
    const audio = ensureMusicAudio();
    if (audio && !pv.musicMuted) {
      audio.currentTime = 0;
      audio.volume = 0;
      musicVolumeCurrent = 0;
      audio.play().catch(() => {});
    }

    renderPreviewTimeline();
    updatePreviewHUD();

    // Charge le manifeste photo si nécessaire puis révèle la Carte Postale #1
    ensurePhotoManifest().then(() => {
      if (!state.preview.active) return;
      updatePostcardContent(state.preview.phase === 'stop' ? state.preview.stopIdx : Math.min(state.activeRoute.stops.length - 1, state.preview.legIdx + 1));
      setPostcardVisible(true);
    });
    updatePostcardContent(0);
    setPostcardVisible(true);

    // Voix off guide touristique (FR: Romane / EN: Everly Gradium si disponible, sinon voix navigateur)
    ensureVoiceManifest(getLang()).finally(() => {
      if (!state.preview.active || state.preview.stopIdx !== 0 || state.preview.phase !== 'stop') return;
      speakCinemaLine(buildStopNarration(state.activeRoute, plan, 0), {
        trackKey: resolveRomaneTrackKey('stop', state.activeRoute, plan, 0),
      });
    });
  }

  function togglePauseDayPreview() {
    const pv = state.preview;
    if (!pv.active) return;
    pv.paused = !pv.paused;
    pv.pausedByDrawer = false;
    if (pv.paused) {
      cancelCinemaSpeech();
      // Libère OrbitControls pendant la pause pour explorer librement le panorama
      controller.setExternalCameraControl(false, pv.lookTargetSmooth);
    } else {
      // Referme automatiquement le tiroir Itinéraires lorsqu'on reprend l'aperçu 3D plein écran
      if (state.isOpen) {
        state.isOpen = false;
        if (ui.itineraryDrawer) ui.itineraryDrawer.hidden = true;
        if (ui.btnItineraryMenu) {
          ui.btnItineraryMenu.classList.remove('active');
          ui.btnItineraryMenu.setAttribute('aria-expanded', 'false');
        }
      }
      pv.camPosSmooth.copy(camera.position);
      pv.lookTargetSmooth.copy(controller.orbit.target);
      pv.blendInRemaining = 0.85;
      controller.setExternalCameraControl(true);
      if (musicAudio && !pv.musicMuted) {
        musicAudio.play().catch(() => {});
      }
    }
    updatePreviewHUD();
  }

  function cyclePreviewSpeed() {
    const pv = state.preview;
    pv.speedIdx = (pv.speedIdx + 1) % PREVIEW_SPEEDS.length;
    updatePreviewHUD();
  }

  function togglePreviewMusic() {
    const pv = state.preview;
    pv.musicMuted = !pv.musicMuted;
    if (!pv.musicMuted && pv.active && !pv.paused) {
      const audio = ensureMusicAudio();
      audio?.play().catch(() => {});
    }
    updatePreviewHUD();
  }

  function togglePreviewVoice() {
    const pv = state.preview;
    pv.voiceMuted = !pv.voiceMuted;
    if (pv.voiceMuted) {
      cancelCinemaSpeech();
    }
    updatePreviewHUD();
  }

  function stopDayPreview({ restoreDrawer = true } = {}) {
    const pv = state.preview;
    if (!pv.active) return;
    pv.active = false;
    pv.paused = false;
    pv.plan = null;
    cancelCinemaSpeech();

    if (musicAudio) {
      musicAudio.pause();
      musicAudio.volume = 0;
      musicVolumeCurrent = 0;
    }

    setRibbonDrawFraction(1);
    controller.setExternalCameraControl(false, pv.lookTargetSmooth);
    document.body.classList.remove('cinema-preview-active');
    setPostcardVisible(false);
    if (ui.itineraryPostcard) ui.itineraryPostcard.hidden = true;

    if (restoreDrawer && pv.drawerWasOpen) {
      setOpen(true);
    }
    updatePreviewHUD();
  }

  function updatePreviewHUD() {
    if (!ui.itineraryPreviewBar) return;
    const pv = state.preview;
    ui.itineraryPreviewBar.hidden = !pv.active;
    if (ui.btnItineraryPreview) {
      ui.btnItineraryPreview.classList.toggle('active', pv.active);
      ui.btnItineraryPreview.querySelector('span').textContent = !pv.active
        ? t('itinPreviewStart')
        : pv.paused
          ? t('itinPreviewResume')
          : t('itinPreviewStop');
    }
    if (!pv.active || !state.activeRoute) return;

    const stops = state.activeRoute.stops;
    const stopIdx = Math.min(stops.length - 1, pv.phase === 'stop' ? pv.stopIdx : pv.legIdx + 1);
    const curStop = stops[stopIdx];
    const curMt = getMonumentText(curStop);
    const timeStr = lighting.formatHour(lighting.state.hour);

    if (ui.itineraryPreviewClock) {
      ui.itineraryPreviewClock.textContent = timeStr;
    }
    if (ui.itineraryPreviewTitle) {
      ui.itineraryPreviewTitle.textContent =
        pv.phase === 'stop'
          ? t('itinStepTitle', { i: stopIdx + 1, n: stops.length, name: curMt.shortName })
          : t('itinOnTheWay', { name: curMt.shortName });
    }
    if (ui.btnItineraryPreviewPause) {
      ui.btnItineraryPreviewPause.textContent = pv.paused ? t('itinResume') : t('itinPause');
    }
    if (ui.btnItineraryPreviewSpeed) {
      const spd = getPreviewSpeed();
      const label = isEn() ? `${spd}×` : `${String(spd).replace('.', ',')}×`;
      ui.btnItineraryPreviewSpeed.textContent = label;
      ui.btnItineraryPreviewSpeed.setAttribute('aria-label', isEn() ? `Playback speed ${label}` : `Vitesse de lecture ${label}`);
    }
    if (ui.btnItineraryPreviewMusic) {
      const musicOn = !pv.musicMuted;
      ui.btnItineraryPreviewMusic.classList.toggle('active', musicOn);
      ui.btnItineraryPreviewMusic.setAttribute('aria-pressed', String(musicOn));
    }
    if (ui.btnItineraryPreviewVoice) {
      const voiceOn = !pv.voiceMuted;
      ui.btnItineraryPreviewVoice.classList.toggle('active', voiceOn);
      ui.btnItineraryPreviewVoice.setAttribute('aria-pressed', String(voiceOn));
    }

    syncPreviewTimelineState();
  }

  function update(dt) {
    const clampedDt = Math.min(dt, 0.05);
    const pv = state.preview;

    // 0. Fondu / ducking audio fluide à chaque image
    updateAudioDucking(clampedDt);

    // 0b. Mise à l'échelle adaptative des médaillons 1..N (lisibles de loin, jamais géants de près en Mode Cinéma)
    if (stepSprites.length > 0) {
      for (let i = 0; i < stepSprites.length; i++) {
        const entry = stepSprites[i];
        const dist = camera.position.distanceTo(entry.sprite.position);
        const cinemaFactor = pv.active ? 0.68 : 1.0;
        const size = THREE.MathUtils.clamp(dist * 0.125 * cinemaFactor, 24, 84);
        entry.sprite.scale.set(size, size, 1);
      }
    }

    // 1. Petit couple de promeneurs parisiens marchant côte à côte le long du tracé 3D !
    if (walkerCouple && routeTotal3DLen > 10) {
      let curDist = 0;
      let isWalking = false;

      if (pv.active) {
        curDist = getRibbonFractionForState() * routeTotal3DLen;
        isWalking = pv.phase === 'travel' && !pv.paused;
      } else {
        const patrolSpeed = Math.max(42, Math.min(95, routeTotal3DLen / 24));
        walkerProgress = (walkerProgress + patrolSpeed * clampedDt) % routeTotal3DLen;
        curDist = walkerProgress;
        isWalking = true;
      }

      const posNow = samplePointAtDist(curDist);
      const posAhead = samplePointAtDist(Math.min(routeTotal3DLen, curDist + 4.0));
      walkerCouple.group.position.set(posNow.x, posNow.y - 0.55, posNow.z);

      let targetYaw = walkerYaw;
      if (isWalking && Math.hypot(posAhead.x - posNow.x, posAhead.z - posNow.z) > 0.2) {
        targetYaw = Math.atan2(posAhead.x - posNow.x, posAhead.z - posNow.z);
      } else if (pv.active && pv.phase === 'stop' && state.activeRoute?.stops?.[pv.stopIdx]) {
        // À l'arrêt devant un monument : le couple se tourne ensemble pour l'admirer !
        const st = state.activeRoute.stops[pv.stopIdx];
        targetYaw = Math.atan2(st.pos.x - posNow.x, st.pos.z - posNow.z);
      }

      // Lissage angulaire propre (plus court chemin sur [-PI, PI])
      let dYaw = targetYaw - walkerYaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      walkerYaw += dYaw * (1 - Math.exp(-8.5 * clampedDt));
      walkerCouple.group.rotation.y = walkerYaw;

      const movedM = posNow.distanceTo(walkerLastPos);
      walkerLastPos.copy(posNow);

      const animatePerson = (person, phaseOff, active) => {
        if (active) {
          const swing = Math.sin(walkerPhase + phaseOff) * 0.62;
          person.legL.rotation.x = swing;
          person.legR.rotation.x = -swing;
          person.armL.rotation.x = -swing * 0.72;
          person.armR.rotation.x = swing * 0.72;
          person.root.position.y = Math.abs(Math.sin(walkerPhase + phaseOff)) * 0.24;
        } else {
          const relax = 1 - Math.exp(-9 * clampedDt);
          person.legL.rotation.x = THREE.MathUtils.lerp(person.legL.rotation.x, 0, relax);
          person.legR.rotation.x = THREE.MathUtils.lerp(person.legR.rotation.x, 0, relax);
          person.armL.rotation.x = THREE.MathUtils.lerp(person.armL.rotation.x, 0, relax);
          person.armR.rotation.x = THREE.MathUtils.lerp(person.armR.rotation.x, 0, relax);
          person.root.position.y = THREE.MathUtils.lerp(person.root.position.y, 0, relax);
        }
      };

      if (isWalking) {
        const strideStep = movedM > 0.01 && movedM < 40 ? movedM * 0.55 : clampedDt * 8.0;
        walkerPhase += strideStep;
      }
      animatePerson(walkerCouple.him, 0, isWalking);
      animatePerson(walkerCouple.her, 0.55, isWalking);

      const haloPulse = 1.0 + Math.sin(performance.now() * 0.005) * 0.12;
      walkerCouple.halo.scale.setScalar(haloPulse);
    }

    // 2. Moteur Cinéma (survol spline lissé + orbite douce + soleil + carte postale + voix off)
    if (!pv.active || pv.paused || !state.activeRoute || !pv.plan) return;

    const route = state.activeRoute;
    const plan = pv.plan;
    const totalLegs = route.legs.length;
    if (totalLegs === 0) {
      stopDayPreview();
      return;
    }

    const speed = getPreviewSpeed();
    const scaledDt = clampedDt * speed;
    if (pv.blendInRemaining > 0) {
      pv.blendInRemaining = Math.max(0, pv.blendInRemaining - clampedDt);
    }

    if (pv.phase === 'stop') {
      const minStopSec = 5.0;
      const maxRealVoiceWaitSec = 32.0;
      pv.stopElapsed += scaledDt;
      pv.stopRealElapsed += clampedDt;

      // Attend TOUJOURS la fin naturelle de la voix off (en temps réel non accéléré !) — zéro coupure en milieu de phrase
      const waitVoice = (pv.isSpeaking || Boolean(pendingCinemaLine)) && !pv.voiceMuted && pv.stopRealElapsed < maxRealVoiceWaitSec;
      const orbitProg = Math.min(1, pv.stopElapsed / minStopSec);

      evaluateStopPose(route, plan, pv.stopIdx, orbitProg, _desiredCam, _desiredLook);

      // Lissage exponentiel continu indépendant du framerate (zéro saccade)
      const damp = pv.blendInRemaining > 0 ? 3.2 : 5.4;
      const alpha = 1 - Math.exp(-damp * clampedDt);
      pv.camPosSmooth.lerp(_desiredCam, alpha);
      pv.lookTargetSmooth.lerp(_desiredLook, alpha);
      camera.position.copy(pv.camPosSmooth);
      camera.lookAt(pv.lookTargetSmooth);
      controller.orbit.target.copy(pv.lookTargetSmooth);

      // Évolution solaire réaliste pendant la durée exacte de la visite (arriveH -> departH)
      const curArriveH = plan.stopHours[pv.stopIdx];
      const curDepartH = plan.stopDepartHours ? plan.stopDepartHours[pv.stopIdx] : curArriveH + 0.75;
      const holdHour = THREE.MathUtils.lerp(curArriveH, curDepartH, orbitProg);
      lighting.setTimeOfDay(holdHour);
      onSyncSunUI?.();
      if (ui.itineraryPreviewClock) {
        ui.itineraryPreviewClock.textContent = lighting.formatHour(lighting.state.hour);
      }

      setRibbonDrawFraction(getRibbonFractionForState());

      if (pv.stopElapsed >= minStopSec && !waitVoice) {
        if (pv.stopIdx >= totalLegs) {
          stopDayPreview({ restoreDrawer: true });
          frameWholeItinerary(route);
          announceStatus(t('itinPreviewDone'));
          return;
        }
        pv.phase = 'travel';
        pv.legIdx = pv.stopIdx;
        pv.t = 0;
        const legText = buildLegNarration(route, plan, pv.legIdx);
        const legDistSec = THREE.MathUtils.clamp(route.legs[pv.legIdx].distanceM / 180, 4.8, 8.6);
        // Donne au vol au moins le temps confortable de prononcer la phrase de liaison
        const estSpeechSec = pv.voiceMuted ? 0 : Math.min(9.5, legText.length * 0.068 + 0.9);
        pv.travelSecCurrent = Math.max(legDistSec, estSpeechSec * speed);
        updatePreviewHUD();
        speakCinemaLine(legText, {
          interrupt: false,
          trackKey: resolveRomaneTrackKey('leg', route, plan, pv.legIdx),
        });
      }
      return;
    }

    // Phase 'travel' : glisse sur la spline lissée au-dessus des vraies rues OSM
    const travelSec = pv.travelSecCurrent || THREE.MathUtils.clamp(route.legs[pv.legIdx].distanceM / 180, 4.8, 8.6);
    pv.t = Math.min(1, pv.t + scaledDt / travelSec);

    evaluateLegPose(route, plan, pv.legIdx, pv.t, _desiredCam, _desiredLook);

    const damp = pv.blendInRemaining > 0 ? 3.4 : 5.8;
    const alpha = 1 - Math.exp(-damp * clampedDt);
    pv.camPosSmooth.lerp(_desiredCam, alpha);
    pv.lookTargetSmooth.lerp(_desiredLook, alpha);
    camera.position.copy(pv.camPosSmooth);
    camera.lookAt(pv.lookTargetSmooth);
    controller.orbit.target.copy(pv.lookTargetSmooth);

    // Tracé doré 3D qui se déploie en direct sous le couple de promeneurs !
    setRibbonDrawFraction(getRibbonFractionForState());

    // Progression solaire fluide entre le départ réel de l'étape précédente et l'arrivée à la suivante (incluant la pause déjeuner)
    const h0 = plan.stopDepartHours ? plan.stopDepartHours[pv.legIdx] : plan.stopHours[pv.legIdx];
    const h1 = plan.stopHours[pv.legIdx + 1];
    lighting.setTimeOfDay(THREE.MathUtils.lerp(h0, h1, smootherstep(pv.t)));
    onSyncSunUI?.();
    if (ui.itineraryPreviewClock) {
      ui.itineraryPreviewClock.textContent = lighting.formatHour(lighting.state.hour);
    }

    // Carte postale : s'efface en plein vol pour libérer Paris, puis apparaît à l'approche de l'étape suivante
    if (pv.t > 0.16 && pv.t < 0.78) {
      setPostcardVisible(false);
    } else if (pv.t >= 0.78) {
      const upcomingIdx = pv.legIdx + 1;
      if (pv.lastPostcardIdx !== upcomingIdx) {
        updatePostcardContent(upcomingIdx);
      }
      setPostcardVisible(true);
    }

    if (pv.t >= 1) {
      pv.stopIdx = pv.legIdx + 1;
      pv.phase = 'stop';
      pv.stopElapsed = 0;
      pv.stopRealElapsed = 0;
      if (pv.lastPostcardIdx !== pv.stopIdx) {
        updatePostcardContent(pv.stopIdx);
      }
      setPostcardVisible(true);
      updatePreviewHUD();
      // interrupt: false -> si la phrase de trajet finit son dernier mot, elle termine proprement avant la phrase d'arrivée !
      speakCinemaLine(buildStopNarration(route, plan, pv.stopIdx), {
        interrupt: false,
        trackKey: resolveRomaneTrackKey('stop', route, plan, pv.stopIdx),
      });
    }
  }

  // --- EXPORT GOOGLE MAPS & LIEN PARTAGEABLE ---
  function buildGoogleMapsWalkingUrl(stops) {
    if (!stops || stops.length < 2) return null;
    const coordStr = (m) => {
      const w = getStopWalkCoords(m);
      return `${w.lat.toFixed(5)},${w.lon.toFixed(5)}`;
    };
    const origin = encodeURIComponent(coordStr(stops[0]));
    const destination = encodeURIComponent(coordStr(stops[stops.length - 1]));
    const mid = stops.slice(1, -1).map(coordStr).join('|');
    let url = `https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=${origin}&destination=${destination}`;
    if (mid) url += `&waypoints=${encodeURIComponent(mid)}`;
    return url;
  }

  function updateUrlHash(stops) {
    if (!stops || stops.length < 2) {
      if (window.location.hash.startsWith('#itineraire=')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      return;
    }
    const ids = stops.map((s) => s.id).join(',');
    history.replaceState(null, '', `#itineraire=${ids}`);
  }

  function announceStatus(msg) {
    if (!ui.itineraryStatus) return;
    ui.itineraryStatus.textContent = msg;
  }

  // --- CALCUL D'ITINÉRAIRE SUR VRAIES RUES OSM ---
  async function computeAndDisplayRoute(stopIds, { optimize = false, frameCamera = true, syncHash = true } = {}) {
    stopDayPreview({ restoreDrawer: false });
    const stopsRaw = stopIds.map((id) => monumentById.get(id)).filter(Boolean);
    if (stopsRaw.length < 2) {
      state.activeRoute = null;
      state.suggestions = [];
      clear3DRoute();
      syncRouteVisibilityUI();
      renderResultSection();
      return;
    }

    state.isLoadingGraph = true;
    renderResultSection();
    announceStatus('Calcul du trajet piéton en direct (Valhalla / OSRM OpenStreetMap)…');

    try {
      const result = await computePedestrianItinerary(stopsRaw, { optimize });

      state.activeRoute = result;
      state.lunchChoiceIdx = 0;
      state.activeSchedule = computeItinerarySchedule(result);
      state.routeVisible = true;
      state.suggestions = findOnTheWaySuggestions(result, monuments, new Set(), 340, 6);
      state.isLoadingGraph = false;

      build3DRoute(result);
      syncRouteVisibilityUI();
      if (syncHash) updateUrlHash(result.stops);
      renderResultSection();
      if (frameCamera) frameWholeItinerary(result);

      const srcTag = result.engine === 'osm-3d'
        ? (isEn() ? 'OSM 3D Streets' : 'Rues 3D OSM')
        : result.engine === 'valhalla'
          ? (isEn() ? 'Valhalla Walk' : 'Valhalla Piéton')
          : (isEn() ? 'OSRM Walk' : 'OSRM Piéton');
      const totalDisplayMin = state.activeSchedule ? state.activeSchedule.totalRealMinutes : result.totalMinutes;
      announceStatus(
        t('itinReadyStatus', {
          src: srcTag,
          n: result.stops.length,
          dist: formatDistance(result.totalDistanceM),
          dur: formatMinutes(totalDisplayMin),
        })
      );
    } catch (err) {
      console.error('Erreur routage Paris 3D:', err);
      state.isLoadingGraph = false;
      renderResultSection();
      announceStatus(isEn() ? 'Unable to compute walking route in Paris.' : 'Impossible de calculer le trajet piéton dans Paris.');
    }
  }

  function recomputeCustomItinerary({ frameCamera = false } = {}) {
    state.activePresetId = null;
    const allIds = [...new Set([...state.customStopIds, ...state.includedSuggestionIds])];
    renderCustomStopsUI();
    renderPresetsList();
    if (allIds.length >= 2) {
      computeAndDisplayRoute(allIds, {
        optimize: state.autoOptimize,
        frameCamera,
        syncHash: true,
      });
    } else {
      state.activeRoute = null;
      state.suggestions = [];
      clear3DRoute();
      syncRouteVisibilityUI();
      updateUrlHash([]);
      renderResultSection();
    }
  }

  // --- RENDU UI DU TIROIR ITINÉRAIRES ---
  function setActiveTab(tabName) {
    state.activeTab = tabName;
    const isPresets = tabName === 'presets';

    ui.tabPresets.setAttribute('aria-selected', String(isPresets));
    ui.tabCustom.setAttribute('aria-selected', String(!isPresets));
    ui.tabPresets.tabIndex = isPresets ? 0 : -1;
    ui.tabCustom.tabIndex = !isPresets ? 0 : -1;

    ui.panelPresets.hidden = !isPresets;
    ui.panelCustom.hidden = isPresets;

    if (!isPresets) {
      renderCustomStopsUI();
      renderCustomPicker(ui.itinerarySearch ? ui.itinerarySearch.value : '');
    }
  }

  function renderPresetsList() {
    if (!ui.itineraryPresetsList) return;
    ui.itineraryPresetsList.innerHTML = '';

    PRESET_ITINERARIES.forEach((preset) => {
      const lp = getPresetText(preset);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `preset-route-card${state.activePresetId === preset.id ? ' active' : ''}`;
      btn.dataset.presetId = preset.id;

      const stopsNames = preset.stopIds
        .map((id) => {
          const mon = monumentById.get(id);
          return mon ? getMonumentText(mon).shortName : null;
        })
        .filter(Boolean)
        .join(' → ');

      btn.innerHTML = `
        <div class="preset-route-top">
          <span class="preset-route-title">${escapeHtml(lp.title)}</span>
          <span class="preset-duration-pill ${preset.durationType}">${escapeHtml(lp.badge)}</span>
        </div>
        <p class="preset-route-tagline">${escapeHtml(lp.tagline)}</p>
        <p class="preset-route-stops">${escapeHtml(stopsNames)}</p>
      `;

      btn.addEventListener('click', () => {
        state.activePresetId = preset.id;
        state.durationMode = preset.durationType;
        state.includedSuggestionIds.clear();
        renderPresetsList();
        syncDurationButtons();
        computeAndDisplayRoute(preset.stopIds, { optimize: false, frameCamera: true, syncHash: true }).then(() => {
          ui.itineraryResultBox?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      ui.itineraryPresetsList.appendChild(btn);
    });
  }

  function syncDurationButtons() {
    ui.itineraryDurationBtns.forEach((btn) => {
      const active = btn.dataset.duration === state.durationMode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderCustomStopsUI() {
    if (!ui.itinerarySelectedChips) return;
    ui.itinerarySelectedChips.innerHTML = '';

    const combinedIds = [...new Set([...state.customStopIds, ...state.includedSuggestionIds])];
    if (ui.itineraryCountLabel) {
      ui.itineraryCountLabel.textContent = t('itinCountLabel', { n: state.customStopIds.length });
    }

    if (combinedIds.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'itinerary-empty-hint';
      empty.textContent = t('itinEmptyHint');
      ui.itinerarySelectedChips.appendChild(empty);
      return;
    }

    combinedIds.forEach((id) => {
      const m = monumentById.get(id);
      if (!m) return;
      const mt = getMonumentText(m);
      const isBonus = !state.customStopIds.includes(id);
      const chip = document.createElement('span');
      chip.className = `selected-stop-chip${isBonus ? ' bonus' : ''}`;
      chip.innerHTML = `
        <span>${escapeHtml(mt.shortName)}</span>
        <button type="button" class="chip-remove-btn" aria-label="${isEn() ? 'Remove' : 'Retirer'} ${escapeHtml(mt.shortName)}" title="${isEn() ? 'Remove' : 'Retirer'}">×</button>
      `;
      chip.querySelector('button').addEventListener('click', () => {
        state.customStopIds = state.customStopIds.filter((x) => x !== id);
        state.includedSuggestionIds.delete(id);
        renderCustomPicker(ui.itinerarySearch ? ui.itinerarySearch.value : '');
        recomputeCustomItinerary({ frameCamera: false });
      });
      ui.itinerarySelectedChips.appendChild(chip);
    });
  }

  function renderCustomPicker(query = '') {
    if (!ui.itineraryPickerList) return;
    ui.itineraryPickerList.innerHTML = '';

    const q = normalizeSearch(query).trim();
    const list = monuments.filter((m) => {
      if (!q) return true;
      const mt = getMonumentText(m);
      const hay = normalizeSearch(`${m.name} ${m.shortName} ${m.district} ${mt.name} ${mt.shortName} ${mt.district}`);
      return hay.includes(q);
    });

    const maxReached = state.customStopIds.length >= 6;

    list.forEach((m) => {
      const mt = getMonumentText(m);
      const isPicked = state.customStopIds.includes(m.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `picker-monument-row${isPicked ? ' selected' : ''}`;
      btn.disabled = !isPicked && maxReached;
      btn.innerHTML = `
        <span class="picker-check-dot" aria-hidden="true">${isPicked ? '✓' : '+'}</span>
        <span class="picker-monument-main">
          <strong>${escapeHtml(mt.shortName)}</strong>
          <small>${escapeHtml(mt.district)}</small>
        </span>
        <span class="picker-visit-time">${m.visitMinutes} min</span>
      `;
      btn.addEventListener('click', () => {
        if (isPicked) {
          state.customStopIds = state.customStopIds.filter((x) => x !== m.id);
        } else if (state.customStopIds.length < 6) {
          state.customStopIds.push(m.id);
          state.includedSuggestionIds.delete(m.id);
        }
        renderCustomPicker(ui.itinerarySearch ? ui.itinerarySearch.value : '');
        recomputeCustomItinerary({ frameCamera: state.customStopIds.length >= 2 });
      });
      ui.itineraryPickerList.appendChild(btn);
    });
  }

  function renderResultSection() {
    if (!ui.itineraryResultBox) return;

    if (state.isLoadingGraph) {
      ui.itineraryResultBox.hidden = false;
      ui.itinerarySummaryMetrics.innerHTML = `<p class="itinerary-loading-msg">${escapeHtml(t('itinLoadingGraph'))}</p>`;
      ui.itineraryStepsList.innerHTML = '';
      ui.itinerarySuggestionsBox.hidden = true;
      return;
    }

    const r = state.activeRoute;
    if (!r) {
      ui.itineraryResultBox.hidden = true;
      return;
    }

    const sched = computeItinerarySchedule(r);
    state.activeSchedule = sched;
    const totalRealMin = sched ? sched.totalRealMinutes : r.totalMinutes;
    const scheduleSpanLabel = sched
      ? `${lighting.formatHour(sched.startH)} → ${lighting.formatHour(sched.endH)}`
      : '';

    ui.itineraryResultBox.hidden = false;

    // 1. Jauge de durée sémantique (<progress>), KPIs réels + sélecteur d'heure de départ & pause déjeuner
    const budgetMin = state.durationMode === 'full' ? 540 : 300;
    const isOver = totalRealMin > budgetMin + 30;
    const budgetLabel = state.durationMode === 'full' ? t('itinBudgetFull') : t('itinBudgetHalf');

    const departBtnsHtml = DEPARTURE_HOURS.map((h) => {
      const active = Math.abs(state.startHour - h) < 0.05;
      return `<button type="button" class="itinerary-time-pill${active ? ' active' : ''}" data-start-hour="${h}" aria-pressed="${active}">${lighting.formatHour(h)}</button>`;
    }).join('');

    ui.itinerarySummaryMetrics.innerHTML = `
      <div class="itinerary-kpi-grid">
        <div class="itinerary-kpi">
          <span class="kpi-val">${formatDistance(r.totalDistanceM)}</span>
          <span class="kpi-lbl">${escapeHtml(t('itinKpiWalk'))}</span>
        </div>
        <div class="itinerary-kpi">
          <span class="kpi-val">${formatMinutes(r.totalWalkMinutes)}</span>
          <span class="kpi-lbl">${escapeHtml(t('itinKpiWalkTime'))}</span>
        </div>
        <div class="itinerary-kpi">
          <span class="kpi-val">${formatMinutes(totalRealMin)}</span>
          <span class="kpi-lbl">${escapeHtml(scheduleSpanLabel || t('itinKpiTotal'))}</span>
        </div>
      </div>
      <div class="itinerary-schedule-bar">
        <div class="itinerary-time-group">
          <span class="itinerary-time-lbl">${escapeHtml(t('itinDepart'))}</span>
          <div class="itinerary-time-pills">${departBtnsHtml}</div>
        </div>
        <label class="itinerary-lunch-toggle">
          <input type="checkbox" class="itinerary-checkbox itinerary-lunch-cb" ${state.includeLunch ? 'checked' : ''} />
          <span>${escapeHtml(t('itinLunchToggle'))}</span>
        </label>
      </div>
      <div class="itinerary-gauge-row">
        <div class="itinerary-gauge-meta">
          <label for="itinerary-duration-progress">${escapeHtml(t('itinPaceLabel', { budget: budgetLabel }))}</label>
          <span class="${isOver ? 'gauge-over' : 'gauge-ok'}">${formatMinutes(totalRealMin)} / ${formatMinutes(budgetMin)}</span>
        </div>
        <progress id="itinerary-duration-progress" class="itinerary-progress${isOver ? ' over' : ''}" value="${Math.min(budgetMin * 1.25, totalRealMin)}" max="${budgetMin}"></progress>
      </div>
    `;

    ui.itinerarySummaryMetrics.querySelectorAll('.itinerary-time-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const h = Number(btn.dataset.startHour);
        if (Number.isFinite(h)) {
          state.startHour = h;
          renderResultSection();
        }
      });
    });
    const lunchCb = ui.itinerarySummaryMetrics.querySelector('.itinerary-lunch-cb');
    lunchCb?.addEventListener('change', () => {
      state.includeLunch = lunchCb.checked;
      renderResultSection();
    });

    // 2. Suggestions intelligentes « Sur votre chemin » (avec cases à cocher accessibles)
    const sugToDisplay = state.suggestions.filter((s) => !state.customStopIds.includes(s.monument.id));
    if (sugToDisplay.length > 0 || state.includedSuggestionIds.size > 0) {
      ui.itinerarySuggestionsBox.hidden = false;
      ui.itinerarySuggestionsList.innerHTML = '';

      // Affiche les bonus déjà cochés + les nouvelles suggestions sur le corridor
      const renderedIds = new Set();
      const items = [];
      state.includedSuggestionIds.forEach((id) => {
        const mon = monumentById.get(id);
        if (mon) {
          renderedIds.add(id);
          items.push({ monument: mon, distM: 0, betweenLabel: 'Ajouté à ton itinéraire', checked: true });
        }
      });
      sugToDisplay.forEach((s) => {
        if (!renderedIds.has(s.monument.id)) {
          renderedIds.add(s.monument.id);
          items.push({ ...s, checked: false });
        }
      });

      items.forEach((item) => {
        const label = document.createElement('label');
        label.className = `suggestion-check-row${item.checked ? ' checked' : ''}`;
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'itinerary-checkbox';
        cb.checked = item.checked;
        cb.addEventListener('change', () => {
          if (cb.checked) {
            state.includedSuggestionIds.add(item.monument.id);
          } else {
            state.includedSuggestionIds.delete(item.monument.id);
          }
          const baseIds = state.activePresetId
            ? PRESET_ITINERARIES.find((p) => p.id === state.activePresetId)?.stopIds || state.customStopIds
            : state.customStopIds;
          const nextIds = [...new Set([...baseIds, ...state.includedSuggestionIds])];
          renderCustomStopsUI();
          computeAndDisplayRoute(nextIds, {
            optimize: true,
            frameCamera: false,
            syncHash: true,
          });
        });

        const textWrap = document.createElement('span');
        textWrap.className = 'suggestion-text';
        const sugMt = getMonumentText(item.monument);
        const distNote = item.checked
          ? t('itinAddedNote', { m: item.monument.visitMinutes })
          : t('itinSuggestNote', { d: item.distM, between: item.betweenLabel, m: item.monument.visitMinutes });
        textWrap.innerHTML = `
          <strong>${escapeHtml(sugMt.shortName)}</strong>
          <small>${escapeHtml(distNote)}</small>
        `;
        label.append(cb, textWrap);
        ui.itinerarySuggestionsList.appendChild(label);
      });
    } else {
      ui.itinerarySuggestionsBox.hidden = true;
    }

    // 3. Feuille de route détaillée étape par étape + horaires réels + pause déjeuner conseillée + vraies rues OSM
    ui.itineraryStepsList.innerHTML = '';
    r.stops.forEach((stop, idx) => {
      const mt = getMonumentText(stop);
      const stTime = sched?.stopTimes?.[idx];
      const timeBadge = stTime
        ? `<span class="route-step-time">${lighting.formatHour(stTime.arriveH)} – ${lighting.formatHour(stTime.departH)}</span>`
        : '';

      const stopRow = document.createElement('button');
      stopRow.type = 'button';
      stopRow.className = 'route-step-row';
      stopRow.innerHTML = `
        <span class="route-step-num">${idx + 1}</span>
        <span class="route-step-info">
          <span class="route-step-head">
            <strong>${escapeHtml(mt.name)}</strong>
            ${timeBadge}
          </span>
          <small>${escapeHtml(mt.district)} • ${escapeHtml(t('itinVisitMin', { m: stop.visitMinutes }))}</small>
        </span>
      `;
      stopRow.addEventListener('click', () => {
        if (state.preview.active) {
          jumpToPreviewStop(idx);
        } else {
          onFlyToMonument?.(stop.id);
        }
      });
      ui.itineraryStepsList.appendChild(stopRow);

      // Carte Pause déjeuner conseillée (si l'itinéraire croise le créneau de midi après cette étape)
      if (sched?.lunchBreak && sched.lunchBreak.afterStopIdx === idx) {
        const lb = sched.lunchBreak;
        const ls = getLunchSpotText(lb.spot);
        const lunchCard = document.createElement('div');
        lunchCard.className = 'route-lunch-card';
        lunchCard.innerHTML = `
          <div class="route-lunch-top">
            <span class="route-lunch-badge">${escapeHtml(t('itinLunchBadge', { start: lighting.formatHour(lb.startH), end: lighting.formatHour(lb.endH) }))}</span>
            <button type="button" class="route-lunch-swap" title="${isEn() ? 'Suggest another nearby brasserie' : 'Proposer une autre brasserie proche'}">${escapeHtml(t('itinLunchSwap'))}</button>
          </div>
          <div class="route-lunch-name">${escapeHtml(ls.name)} <span class="route-lunch-price">${escapeHtml(lb.spot.price)}</span></div>
          <p class="route-lunch-meta">${escapeHtml(ls.district)} • ${escapeHtml(t('itinWalkAway', { m: lb.spot.walkMin }))}</p>
          <p class="route-lunch-spec">${escapeHtml(ls.specialty)}</p>
        `;
        lunchCard.querySelector('.route-lunch-swap')?.addEventListener('click', () => {
          state.lunchChoiceIdx = (state.lunchChoiceIdx + 1) % Math.max(1, lb.alternatives.length);
          renderResultSection();
        });
        ui.itineraryStepsList.appendChild(lunchCard);
      }

      if (idx < r.legs.length) {
        const leg = r.legs[idx];
        const legDiv = document.createElement('div');
        legDiv.className = 'route-leg-connector';

        const metroAlt = leg.walkMinutes >= 15
          ? findBestMetroAlternative(leg.from.pos, leg.to.pos, leg.walkMinutes)
          : null;
        const metroBadge = !metroAlt && leg.suggestMetro
          ? `<span class="leg-metro-badge" title="${isEn() ? 'Leg longer than 15 min walk' : 'Tronçon supérieur à 15 min à pied'}">${escapeHtml(t('itinMetroBadge', { m: leg.metroMinutes }))}</span>`
          : '';
        const bridgeBadge = leg.crossesBridge ? `<span class="leg-bridge-badge">${escapeHtml(t('itinBridgeBadge'))}</span>` : '';
        const streetsText = leg.streets.length > 0 ? leg.streets.slice(0, 7).join(' → ') : t('itinViaDefault');

        let metroAltHtml = '';
        if (metroAlt) {
          const pill = (line) => {
            const c = METRO_LINE_COLORS[line] || { bg: '#153466', fg: '#ffffff' };
            return `<span class="metro-line-pill" style="background:${c.bg};color:${c.fg}">${escapeHtml(line)}</span>`;
          };
          const linesHtml = metroAlt.isDirect
            ? pill(metroAlt.directLine)
            : `${pill(metroAlt.depLine)}<span class="metro-alt-arrow">→</span>${pill(metroAlt.arrLine)}`;
          const modeLabel = metroAlt.isDirect
            ? (isEn() ? 'Direct metro' : 'Métro direct')
            : (isEn() ? 'Metro (1 transfer)' : 'Métro (1 corresp.)');
          metroAltHtml = `
            <div class="leg-metro-alt">
              <span class="metro-m-icon" aria-hidden="true">M</span>
              <span class="leg-metro-alt-lines">${linesHtml}</span>
              <span class="leg-metro-alt-text">
                <strong>${escapeHtml(metroAlt.dep.name)} → ${escapeHtml(metroAlt.arr.name)}</strong>
                <small>${escapeHtml(modeLabel)} • ~${metroAlt.totalMin} min</small>
              </span>
            </div>
          `;
        }

        legDiv.innerHTML = `
          <div class="leg-header-line">
            <span class="leg-walk-pill">${escapeHtml(t('itinWalkPill', { dist: formatDistance(leg.distanceM), m: leg.walkMinutes }))}</span>
            ${metroBadge}
            ${bridgeBadge}
          </div>
          <p class="leg-streets-list">${escapeHtml(t('itinVia', { streets: streetsText }))}</p>
          ${metroAltHtml}
        `;
        ui.itineraryStepsList.appendChild(legDiv);
      }
    });

    // 4. Synchroniser le lien Google Maps & le bouton Favori
    if (ui.btnItineraryGmaps) {
      const gmapsUrl = buildGoogleMapsWalkingUrl(r.stops);
      ui.btnItineraryGmaps.href = gmapsUrl || '#';
      ui.btnItineraryGmaps.setAttribute('aria-disabled', String(!gmapsUrl));
    }
    syncFavoriteButtonUI();
  }

  // --- FAVORIS LOCAUX (localStorage, sans compte utilisateur) ---
  const FAVORITES_STORAGE_KEY = 'paris3d_favorite_itineraries';

  function loadFavorites() {
    try {
      const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((f) => f && Array.isArray(f.stopIds) && f.stopIds.length >= 2) : [];
    } catch {
      return [];
    }
  }

  function saveFavorites(list) {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage quota errors
    }
  }

  function getRouteKey(stopsOrIds) {
    if (!Array.isArray(stopsOrIds)) return '';
    return stopsOrIds.map((s) => (typeof s === 'string' ? s : s.id)).join(',');
  }

  function isCurrentRouteFavorited() {
    if (!state.activeRoute?.stops?.length) return false;
    const key = getRouteKey(state.activeRoute.stops);
    return loadFavorites().some((f) => getRouteKey(f.stopIds) === key);
  }

  function syncFavoriteButtonUI() {
    if (!ui.btnItineraryFav) return;
    const saved = isCurrentRouteFavorited();
    ui.btnItineraryFav.classList.toggle('active', saved);
    ui.btnItineraryFav.setAttribute('aria-pressed', String(saved));
    ui.btnItineraryFav.textContent = saved ? t('itinFavSaved') : t('itinFavAdd');
  }

  function toggleCurrentFavorite() {
    if (!state.activeRoute?.stops?.length) return;
    const stopIds = state.activeRoute.stops.map((s) => s.id);
    const key = getRouteKey(stopIds);
    const list = loadFavorites();
    const existingIdx = list.findIndex((f) => getRouteKey(f.stopIds) === key);

    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
      saveFavorites(list);
      syncFavoriteButtonUI();
      renderFavoritesList();
      announceStatus(t('itinFavRemovedStatus'));
      return;
    }

    const preset = state.activePresetId ? PRESET_ITINERARIES.find((p) => p.id === state.activePresetId) : null;
    list.unshift({
      id: key,
      presetId: preset ? preset.id : null,
      stopIds,
      startHour: state.startHour,
      includeLunch: state.includeLunch,
      durationMode: state.durationMode,
      savedAt: Date.now(),
    });
    saveFavorites(list.slice(0, 12));
    syncFavoriteButtonUI();
    renderFavoritesList();
    announceStatus(t('itinFavAddedStatus'));
  }

  function renderFavoritesList() {
    if (!ui.itineraryFavoritesBox || !ui.itineraryFavoritesList) return;
    const favs = loadFavorites();
    if (favs.length === 0) {
      ui.itineraryFavoritesBox.hidden = true;
      ui.itineraryFavoritesList.innerHTML = '';
      return;
    }

    ui.itineraryFavoritesBox.hidden = false;
    ui.itineraryFavoritesList.innerHTML = '';
    const activeKey = state.activeRoute?.stops ? getRouteKey(state.activeRoute.stops) : '';

    favs.forEach((fav) => {
      const favKey = getRouteKey(fav.stopIds);
      const stopsMons = fav.stopIds.map((id) => monumentById.get(id)).filter(Boolean);
      if (stopsMons.length < 2) return;

      const preset = fav.presetId ? PRESET_ITINERARIES.find((p) => p.id === fav.presetId) : null;
      const title = preset
        ? getPresetText(preset).title
        : `${getMonumentText(stopsMons[0]).shortName} → ${getMonumentText(stopsMons[stopsMons.length - 1]).shortName}`;
      const stopsLine = stopsMons.map((m) => getMonumentText(m).shortName).join(' → ');
      const metaLine = `${t('itinFavStopsCount', { n: stopsMons.length })} • ${lighting.formatHour(fav.startHour ?? 9.5)}`;

      const row = document.createElement('div');
      row.className = `favorite-route-row${activeKey === favKey ? ' active' : ''}`;
      row.innerHTML = `
        <button type="button" class="favorite-route-main">
          <div class="favorite-route-top">
            <span class="favorite-route-title">★ ${escapeHtml(title)}</span>
            <span class="favorite-route-meta">${escapeHtml(metaLine)}</span>
          </div>
          <p class="favorite-route-stops">${escapeHtml(stopsLine)}</p>
        </button>
        <button type="button" class="favorite-remove-btn" aria-label="${isEn() ? 'Remove favorite' : 'Supprimer ce favori'}" title="${isEn() ? 'Remove favorite' : 'Supprimer ce favori'}">×</button>
      `;

      row.querySelector('.favorite-route-main').addEventListener('click', () => {
        state.activePresetId = fav.presetId || null;
        state.startHour = Number.isFinite(fav.startHour) ? fav.startHour : 9.5;
        state.includeLunch = fav.includeLunch !== false;
        state.durationMode = fav.durationMode || 'half';
        state.includedSuggestionIds.clear();
        renderPresetsList();
        syncDurationButtons();
        computeAndDisplayRoute(fav.stopIds, { optimize: false, frameCamera: true, syncHash: true }).then(() => {
          renderFavoritesList();
          ui.itineraryResultBox?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });

      row.querySelector('.favorite-remove-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        const next = loadFavorites().filter((f) => getRouteKey(f.stopIds) !== favKey);
        saveFavorites(next);
        syncFavoriteButtonUI();
        renderFavoritesList();
        announceStatus(t('itinFavRemovedStatus'));
      });

      ui.itineraryFavoritesList.appendChild(row);
    });
  }

  // --- OUVERTURE / FERMETURE DU TIROIR ---
  function setOpen(open, { keepTab = false } = {}) {
    const pv = state.preview;
    if (open && pv.active) {
      // Met en pause la prévisualisation au lieu de la couper pour pouvoir consulter le parcours détaillé puis reprendre !
      if (!pv.paused) {
        pv.paused = true;
        pv.pausedByDrawer = true;
        cancelCinemaSpeech();
        controller.setExternalCameraControl(false, pv.lookTargetSmooth);
        updatePreviewHUD();
      }
    }
    state.isOpen = open;
    if (ui.itineraryDrawer) ui.itineraryDrawer.hidden = !open;
    if (ui.btnItineraryMenu) {
      ui.btnItineraryMenu.classList.toggle('active', open);
      ui.btnItineraryMenu.setAttribute('aria-expanded', String(open));
    }
    if (open) {
      onCloseOtherPanels?.();
      if (!keepTab) {
        setActiveTab('presets');
      }
      renderFavoritesList();
      renderPresetsList();
      renderCustomStopsUI();
      renderCustomPicker(ui.itinerarySearch ? ui.itinerarySearch.value : '');
    } else if (pv.active && pv.paused && pv.pausedByDrawer) {
      // Si l'utilisateur referme le tiroir après avoir consulté la feuille de route, reprend exactement là où il en était !
      togglePauseDayPreview();
    }
  }

  function clearItinerary() {
    stopDayPreview({ restoreDrawer: false });
    state.activePresetId = null;
    state.activeRoute = null;
    state.routeVisible = true;
    state.suggestions = [];
    state.includedSuggestionIds.clear();
    clear3DRoute();
    syncRouteVisibilityUI();
    updateUrlHash([]);
    renderPresetsList();
    renderCustomStopsUI();
    renderResultSection();
    announceStatus(t('itinClearedStatus'));
  }

  // --- LIAISON DES ÉVÉNEMENTS DOM ---
  function bindEvents() {
    ui.btnItineraryMenu?.addEventListener('click', () => {
      setOpen(!state.isOpen);
    });

    ui.btnCloseItinerary?.addEventListener('click', () => {
      setOpen(false);
    });

    // Navigation par onglets (conforme WAI-ARIA tabs + flèches clavier)
    const tabs = [ui.tabPresets, ui.tabCustom].filter(Boolean);
    tabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => {
        setActiveTab(idx === 0 ? 'presets' : 'custom');
      });
      tab.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
          e.preventDefault();
          const nextIdx =
            e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (idx + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
          setActiveTab(nextIdx === 0 ? 'presets' : 'custom');
          tabs[nextIdx].focus();
        }
      });
    });

    ui.itineraryDurationBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        state.durationMode = btn.dataset.duration || 'half';
        syncDurationButtons();
        renderResultSection();
      });
    });

    if (ui.itineraryOptimizeCheck) {
      ui.itineraryOptimizeCheck.checked = state.autoOptimize;
      ui.itineraryOptimizeCheck.addEventListener('change', () => {
        state.autoOptimize = ui.itineraryOptimizeCheck.checked;
        if (state.activeTab === 'custom' && state.customStopIds.length >= 2) {
          recomputeCustomItinerary({ frameCamera: false });
        }
      });
    }

    ui.itinerarySearch?.addEventListener('input', () => {
      renderCustomPicker(ui.itinerarySearch.value);
    });

    ui.btnItineraryCompute?.addEventListener('click', () => {
      recomputeCustomItinerary({ frameCamera: true });
    });

    ui.btnItineraryFrame?.addEventListener('click', () => {
      stopDayPreview();
      frameWholeItinerary();
    });

    ui.btnItineraryPreview?.addEventListener('click', () => {
      if (state.preview.active && state.preview.paused) {
        togglePauseDayPreview();
      } else if (state.preview.active) {
        stopDayPreview();
      } else {
        startDayPreview();
      }
    });

    ui.btnItineraryPreviewPause?.addEventListener('click', () => togglePauseDayPreview());
    ui.btnItineraryPreviewSpeed?.addEventListener('click', () => cyclePreviewSpeed());
    ui.btnItineraryPreviewMusic?.addEventListener('click', () => togglePreviewMusic());
    ui.btnItineraryPreviewVoice?.addEventListener('click', () => togglePreviewVoice());
    ui.btnItineraryPreviewStop?.addEventListener('click', () => stopDayPreview());

    ui.btnItineraryFav?.addEventListener('click', toggleCurrentFavorite);

    ui.btnItineraryShare?.addEventListener('click', async () => {
      if (!state.activeRoute) return;
      updateUrlHash(state.activeRoute.stops);
      const shareUrl = window.location.href;
      try {
        await navigator.clipboard.writeText(shareUrl);
        announceStatus(t('itinCopiedStatus'));
      } catch {
        announceStatus(isEn() ? `Link ready in address bar (${window.location.hash}).` : `Lien prêt dans la barre d’adresse (${window.location.hash}).`);
      }
    });

    ui.btnItineraryClear?.addEventListener('click', clearItinerary);
    ui.btnItineraryQuickClear?.addEventListener('click', clearItinerary);
    ui.btnItineraryToggleVis?.addEventListener('click', () => {
      if (!state.activeRoute) return;
      setRouteVisible(!state.routeVisible);
    });
    ui.btnItineraryDrawerVis?.addEventListener('click', () => {
      if (!state.activeRoute) return;
      setRouteVisible(!state.routeVisible);
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (state.preview.active) {
          stopDayPreview();
          return;
        }
        if (state.isOpen) {
          setOpen(false);
        }
      } else if (e.key === ' ' && state.preview.active) {
        const tag = e.target?.tagName;
        if (!['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag)) {
          e.preventDefault();
          togglePauseDayPreview();
        }
      }
    });
  }

  /**
   * Restaure automatiquement un itinéraire partagé depuis le hash URL (#itineraire=louvre,notre-dame,...).
   */
  function restoreFromUrlHash() {
    const hash = window.location.hash || '';
    const match = hash.match(/^#itineraire=([a-z0-9,-]+)$/i);
    if (!match) return false;
    const ids = match[1]
      .split(',')
      .map((s) => s.trim())
      .filter((id) => monumentById.has(id));
    if (ids.length < 2) return false;

    state.customStopIds = ids.slice(0, 6);
    setOpen(true, { keepTab: true });
    setActiveTab('custom');
    computeAndDisplayRoute(ids, { optimize: false, frameCamera: true, syncHash: false });
    return true;
  }

  onLangChange((lang) => {
    preferredCinemaVoice = pickCinemaVoice();
    ensureVoiceManifest(lang);
    cancelCinemaSpeech();
    renderFavoritesList();
    renderPresetsList();
    renderCustomStopsUI();
    renderCustomPicker(ui.itinerarySearch ? ui.itinerarySearch.value : '');
    renderResultSection();
    syncRouteVisibilityUI();
    syncFavoriteButtonUI();
    if (state.preview.active && state.activeRoute) {
      updatePreviewHUD();
      if (state.preview.lastPostcardIdx >= 0) {
        updatePostcardContent(state.preview.lastPostcardIdx);
      }
    }
  });

  bindEvents();
  renderFavoritesList();
  renderPresetsList();
  syncDurationButtons();

  return {
    state,
    setOpen,
    update,
    computeAndDisplayRoute,
    frameWholeItinerary,
    startDayPreview,
    togglePauseDayPreview,
    jumpToPreviewStop,
    cyclePreviewSpeed,
    togglePreviewMusic,
    togglePreviewVoice,
    stopDayPreview,
    setRouteVisible,
    clearItinerary,
    restoreFromUrlHash,
  };
}
