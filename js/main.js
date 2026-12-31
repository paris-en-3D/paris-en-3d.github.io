import * as THREE from 'three';
import { MONUMENTS, getMonumentById, getParisElevation } from './paris-data.js';
import { buildParisWorld } from './paris-world.js';
import { fetchParisOsmAssets } from './paris-osm.js';
import { buildSaintEustacheMonument } from './monuments/saint-eustache.js';
import { buildTourEiffelMonument } from './monuments/tour-eiffel.js';
import { buildArcDeTriompheMonument } from './monuments/arc-de-triomphe.js';
import { buildPalaisGarnierMonument } from './monuments/palais-garnier.js';
import { buildNotreDameMonument } from './monuments/notre-dame.js';
import { buildSainteChapelle } from './monuments/sainte-chapelle.js';
import { buildInvalides } from './monuments/invalides.js';
import { buildPalaisRoyal } from './monuments/palais-royal.js';
import { buildPlaceVosges } from './monuments/place-vosges.js';
import { buildPortArsenal } from './monuments/port-arsenal.js';
import { buildGares } from './gares.js';
import { buildTourSaintJacques } from './monuments/tour-saint-jacques.js';
import { buildSaintGermain } from './monuments/saint-germain-des-pres.js';
import { buildSacreCoeurMonument } from './monuments/sacre-coeur.js';
import { buildPantheonMonument } from './monuments/pantheon.js';
import { buildLouvreMonument } from './monuments/louvre.js';
import { buildGrandPalaisMonument } from './monuments/grand-palais.js';
import { buildPompidouMonument } from './monuments/pompidou.js';
import { buildOrsayMonument } from './monuments/orsay.js';
import { buildFondationLVMonument } from './monuments/fondation-lv.js';
import { buildLaDefenseMonument } from './monuments/la-defense.js';
import { buildSaintSulpiceMonument } from './monuments/saint-sulpice.js';
import { buildChampsElyseesAxe } from './monuments/champs-elysees.js';
import { buildSeineBridgesAndQuays } from './monuments/seine-bridges.js';
import { reglerLumieres } from './lumieres-seine.js';
import { buildSeineArches } from './monuments/seine-arches.js?v=20261231a';
import { buildPontAlexandreIII } from './monuments/pont-alexandre-iii.js';
import { buildPontNeufHD } from './monuments/pont-neuf-hd.js';
import { buildPontConcordeHD } from './monuments/pont-concorde-hd.js';
import { buildPontRoyalHD } from './monuments/pont-royal-hd.js';
import { buildPetitPalais } from './monuments/petit-palais.js';
import { buildHotelDeVille } from './monuments/hotel-de-ville.js';
import { buildGrandeMosquee } from './monuments/grande-mosquee.js';
import { buildParcMonceau } from './monuments/parc-monceau.js';
import { buildParcs } from './monuments/parcs.js';
import { buildBanlieue } from './banlieue.js';
import { buildBoisReperes } from './monuments/bois-reperes.js';
import { buildMoulinRougeHD } from './monuments/moulin-rouge-hd.js';
import { buildGaleriesLafayetteHD } from './monuments/galeries-lafayette-hd.js';
import { buildSeineLandmarks } from './monuments/seine-landmarks.js';
import { buildSeineAtmosphere } from './monuments/seine-atmosphere.js';
import { createLightingSystem } from './lighting.js';
import { createCameraController } from './controls.js';
import { createTourSystem } from './tour.js?v=20261231a';
import { createPhotoViewpoint } from './vue-photo.js?v=20261231a';
import { createLivingWorld } from './life.js';
import { createPerfManager } from './perf-manager.js';
import { createFluidite } from './fluide.js';
import { createNightEffects, installLampLight, lampUniforms } from './nuit.js';
import { createCityLife } from './circulation.js?v=20261231a';
import { createStreetLife } from './facades.js';
import { createPhotoMode, createScenePicker } from './photo.js?v=20261231a';
import { tablierA } from './ponts-profil.js';
import { createDiscoveryGame } from './jeu.js';
import { createPasseport } from './passeport.js?v=20261231a';
import { createTimeTravel } from './temps.js?v=20261231a';
import { createBikeMode } from './velo.js?v=20261231a';
import { createDroneMode } from './drone.js?v=20261231a';
import { createWeather } from './meteo.js';
import { createCitySounds } from './sons.js';
import { createAmbiancePanel } from './ambiance.js';
import { createOpeningFilm } from './film-ouverture.js';
import { createItineraryPlanner } from './itinerary-planner.js?v=20261231a';
import { createMetroLayer } from './metro-layer.js';
import { createSeineCruise } from './seine-cruise.js?v=20261229e';
import { initI18n, setLang, getLang, isEn, onLangChange, t, getMonumentText } from './i18n.js';

/**
 * ============================================================================
 * POINT D'ENTRÉE PRINCIPAL — PARIS 3D EXPLORATEUR (ÉCHELLE RÉELLE 1:1)
 * ============================================================================
 */

const ui = {
  canvas: document.getElementById('scene-canvas'),
  loadingOverlay: document.getElementById('loading-overlay'),
  loadingProgress: document.getElementById('loading-progress'),
  loadingStatus: document.getElementById('loading-status'),

  btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
  btnCloseSidebar: document.getElementById('btn-close-sidebar'),
  sidebar: document.getElementById('tour-sidebar'),
  topHud: document.querySelector('.top-hud'),
  btnMobileOptions: document.getElementById('btn-mobile-options'),
  hudSecondaryPanel: document.getElementById('hud-secondary-panel'),
  sidebarEyebrow: document.getElementById('sidebar-eyebrow'),
  sidebarTitle: document.getElementById('sidebar-monument-title'),
  sidebarIntro: document.getElementById('sidebar-intro'),
  audioGuideBox: document.getElementById('audio-guide-box'),
  sidebarPracticalDetails: document.getElementById('sidebar-practical-details'),
  sidebarPracticalPill: document.getElementById('sidebar-practical-pill'),
  sidebarPracticalBody: document.getElementById('sidebar-practical-body'),
  sidebarFooter: document.getElementById('sidebar-footer'),

  btnMonumentsMenu: document.getElementById('btn-monuments-menu'),
  currentMonumentLabel: document.getElementById('current-monument-label'),
  btnQuickHop: document.getElementById('btn-quick-hop'),
  monumentsDrawer: document.getElementById('monuments-drawer'),
  btnCloseMonuments: document.getElementById('btn-close-monuments'),
  monumentsSearch: document.getElementById('monuments-search'),
  monumentsList: document.getElementById('monuments-list'),

  btnModeOrbit: document.getElementById('btn-mode-orbit'),
  btnModeFps: document.getElementById('btn-mode-fps'),
  btnPointerLock: document.getElementById('btn-pointer-lock'),
  hintMovement: document.getElementById('hint-movement'),
  crosshair: document.getElementById('crosshair'),

  btnSunPlay: document.getElementById('btn-sun-play'),
  iconPlay: document.getElementById('icon-play'),
  iconPause: document.getElementById('icon-pause'),
  sunSlider: document.getElementById('sun-slider'),
  sunTimeDisplay: document.getElementById('sun-time-display'),
  sunPhaseBadge: document.getElementById('sun-phase-badge'),

  btnToggleMetro: document.getElementById('btn-toggle-metro'),
  btnToggleMarkers: document.getElementById('btn-toggle-markers'),
  langBtns: [...document.querySelectorAll('.lang-btn[data-lang]')],
  qualityBtns: [...document.querySelectorAll('.quality-btn[data-quality]')],
  perfReadout: document.getElementById('perf-readout'),
  zoneText: document.getElementById('zone-text'),

  poiList: document.getElementById('poi-list'),
  tourCounter: document.getElementById('tour-counter'),
  btnPrevPoi: document.getElementById('btn-prev-poi'),
  btnNextPoi: document.getElementById('btn-next-poi'),

  btnTourPlay: document.getElementById('btn-tour-play'),
  tourIconPlay: document.getElementById('tour-icon-play'),
  tourIconPause: document.getElementById('tour-icon-pause'),
  tourPlayLabel: document.getElementById('tour-play-label'),
  btnTourStop: document.getElementById('btn-tour-stop'),
  btnTourMute: document.getElementById('btn-tour-mute'),
  tourIconSoundOn: document.getElementById('tour-icon-sound-on'),
  tourIconSoundOff: document.getElementById('tour-icon-sound-off'),
  tourAudioStatus: document.getElementById('tour-audio-status'),
  tourAudioStatusText: document.getElementById('tour-audio-status-text'),

  poiCard: document.getElementById('poi-card'),
  cardIndex: document.getElementById('poi-card-index'),
  cardEra: document.getElementById('poi-card-era'),
  cardTitle: document.getElementById('poi-card-title'),
  cardLocation: document.getElementById('poi-card-location'),
  poiCardMedia: document.getElementById('poi-card-media'),
  poiCardImg: document.getElementById('poi-card-img'),
  poiPhotoBadge: document.getElementById('poi-photo-badge'),
  poiPhotoPrev: document.getElementById('poi-photo-prev'),
  poiPhotoCounter: document.getElementById('poi-photo-counter'),
  poiPhotoNext: document.getElementById('poi-photo-next'),
  btnPoiZoom: document.getElementById('btn-poi-zoom'),
  poiCardCredit: document.getElementById('poi-card-credit'),
  photoLightbox: document.getElementById('photo-lightbox'),
  lightboxClose: document.getElementById('lightbox-close'),
  lightboxPrev: document.getElementById('lightbox-prev'),
  lightboxImg: document.getElementById('lightbox-img'),
  lightboxNext: document.getElementById('lightbox-next'),
  lightboxBadge: document.getElementById('lightbox-badge'),
  lightboxCaption: document.getElementById('lightbox-caption'),
  lightboxCounter: document.getElementById('lightbox-counter'),
  lightboxCredit: document.getElementById('lightbox-credit'),
  cardHistory: document.getElementById('poi-card-history'),
  cardAnecdote: document.getElementById('poi-card-anecdote'),
  poiPracticalBox: document.getElementById('poi-practical-box'),
  btnCardSpeak: document.getElementById('btn-card-speak'),
  btnCloseCard: document.getElementById('btn-close-card'),
  poiCardActions: document.getElementById('poi-card-actions'),
  cardPrevBtn: document.getElementById('card-prev-btn'),
  cardNextBtn: document.getElementById('card-next-btn'),
  cardEnterFpsBtn: document.getElementById('card-enter-fps-btn'),

  tooltip: document.getElementById('poi-hover-tooltip'),

  btnItineraryMenu: document.getElementById('btn-itinerary-menu'),
  itineraryActivePill: document.getElementById('itinerary-active-pill'),
  btnItineraryToggleVis: document.getElementById('btn-itinerary-toggle-vis'),
  itineraryToggleVisLabel: document.getElementById('itinerary-toggle-vis-label'),
  btnItineraryQuickClear: document.getElementById('btn-itinerary-quick-clear'),
  btnItineraryDrawerVis: document.getElementById('btn-itinerary-drawer-vis'),
  itineraryDrawer: document.getElementById('itinerary-drawer'),
  btnCloseItinerary: document.getElementById('btn-close-itinerary'),
  tabStay: document.getElementById('tab-itinerary-stay'),
  panelStay: document.getElementById('panel-itinerary-stay'),
  tabPresets: document.getElementById('tab-itinerary-presets'),
  tabCustom: document.getElementById('tab-itinerary-custom'),
  panelPresets: document.getElementById('panel-itinerary-presets'),
  panelCustom: document.getElementById('panel-itinerary-custom'),
  itineraryPresetsList: document.getElementById('itinerary-presets-list'),
  itineraryFavoritesBox: document.getElementById('itinerary-favorites-box'),
  itineraryFavoritesList: document.getElementById('itinerary-favorites-list'),
  itineraryDurationBtns: [...document.querySelectorAll('.itinerary-dur-btn[data-duration]')],
  itineraryCountLabel: document.getElementById('itinerary-count-label'),
  itinerarySelectedChips: document.getElementById('itinerary-selected-chips'),
  itineraryOptimizeCheck: document.getElementById('itinerary-optimize-check'),
  itinerarySearch: document.getElementById('itinerary-search'),
  itineraryPickerList: document.getElementById('itinerary-picker-list'),
  btnItineraryCompute: document.getElementById('btn-itinerary-compute'),
  itineraryResultBox: document.getElementById('itinerary-result-box'),
  itinerarySummaryMetrics: document.getElementById('itinerary-summary-metrics'),
  itinerarySuggestionsBox: document.getElementById('itinerary-suggestions-box'),
  itinerarySuggestionsList: document.getElementById('itinerary-suggestions-list'),
  btnItineraryFrame: document.getElementById('btn-itinerary-frame'),
  itineraryStepsList: document.getElementById('itinerary-steps-list'),
  btnItineraryPreview: document.getElementById('btn-itinerary-preview'),
  btnItineraryGmaps: document.getElementById('btn-itinerary-gmaps'),
  btnItineraryFav: document.getElementById('btn-itinerary-fav'),
  btnItineraryShare: document.getElementById('btn-itinerary-share'),
  btnItineraryClear: document.getElementById('btn-itinerary-clear'),
  itineraryStatus: document.getElementById('itinerary-status'),
  itineraryPostcard: document.getElementById('itinerary-postcard'),
  postcardMedia: document.getElementById('postcard-media'),
  postcardImg: document.getElementById('postcard-img'),
  postcardStepBadge: document.getElementById('postcard-step-badge'),
  postcardTitle: document.getElementById('postcard-title'),
  postcardMeta: document.getElementById('postcard-meta'),
  postcardRouteChip: document.getElementById('postcard-route-chip'),
  postcardSummary: document.getElementById('postcard-summary'),
  itineraryPreviewBar: document.getElementById('itinerary-preview-bar'),
  itineraryPreviewClock: document.getElementById('itinerary-preview-clock'),
  itineraryPreviewTitle: document.getElementById('itinerary-preview-title'),
  itineraryPreviewTimeline: document.getElementById('itinerary-preview-timeline'),
  btnItineraryPreviewPause: document.getElementById('btn-itinerary-preview-pause'),
  btnItineraryPreviewSpeed: document.getElementById('btn-itinerary-preview-speed'),
  btnItineraryPreviewMusic: document.getElementById('btn-itinerary-preview-music'),
  btnItineraryPreviewVoice: document.getElementById('btn-itinerary-preview-voice'),
  btnItineraryPreviewStop: document.getElementById('btn-itinerary-preview-stop'),

  btnCruise: document.getElementById('btn-cruise'),
  cruiseBar: document.getElementById('seine-cruise-bar'),
  cruiseSubtitleCard: document.getElementById('seine-cruise-subtitle'),
  cruiseChapterBadge: document.getElementById('cruise-chapter-badge'),
  cruiseChapterTitle: document.getElementById('cruise-chapter-title'),
  cruiseSubtitleMeta: document.getElementById('cruise-subtitle-meta'),
  cruiseSubtitleText: document.getElementById('cruise-subtitle-text'),
  cruiseProgressBar: document.getElementById('cruise-progress-bar'),
  cruiseProgressFill: document.getElementById('cruise-progress-fill'),
  cruiseChaptersTrack: document.getElementById('cruise-chapters-track'),
  btnCruisePlay: document.getElementById('btn-cruise-play'),
  btnCruiseSpeed: document.getElementById('btn-cruise-speed'),
  btnCruiseMute: document.getElementById('btn-cruise-mute'),
  btnCruiseSubtitles: document.getElementById('btn-cruise-subtitles'),
  btnCruiseSubtitleClose: document.getElementById('btn-cruise-subtitle-close'),
  btnCruisePhoto: document.getElementById('btn-cruise-photo'),
  btnCruiseCinema: document.getElementById('btn-cruise-cinema'),
  cruiseCinemaPill: document.getElementById('cruise-cinema-pill'),
  btnCruiseCinemaPhoto: document.getElementById('btn-cruise-cinema-photo'),
  btnCruiseCinemaExit: document.getElementById('btn-cruise-cinema-exit'),
  cruiseShutterFlash: document.getElementById('cruise-shutter-flash'),
  cruisePhotoToast: document.getElementById('cruise-photo-toast'),
  btnCruiseExit: document.getElementById('btn-cruise-exit'),
  cruiseTimeBtns: [...document.querySelectorAll('.cruise-time-btn[data-cruise-time]')],
};

function setLoading(percent, message) {
  if (ui.loadingProgress) ui.loadingProgress.style.width = `${percent}%`;
  if (ui.loadingStatus) ui.loadingStatus.textContent = message;
}

function syncSunSliderUI(lighting) {
  const h = lighting.state.hour;
  const formatted = lighting.formatHour(h);
  const [hh, mm] = formatted.split(/[h:]/);

  ui.sunSlider.value = h.toFixed(2);
  ui.sunSlider.style.setProperty('--attr-min', ui.sunSlider.min || '6');
  ui.sunSlider.style.setProperty('--attr-max', ui.sunSlider.max || '22');
  ui.sunSlider.style.setProperty('--control-value', ui.sunSlider.value);
  ui.sunSlider.setAttribute('aria-valuetext', isEn() ? `${Number(hh)}:${mm}` : `${Number(hh)} heures ${mm}`);

  ui.sunTimeDisplay.textContent = formatted;
  ui.sunPhaseBadge.textContent = lighting.state.phaseLabel;
}

async function initApp() {
  await initI18n();
  ui.langBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setLang(btn.dataset.lang);
    });
  });

  setLoading(14, isEn() ? 'Initializing Paris 3D WebGL engine…' : 'Initialisation du moteur WebGL Paris 3D…');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: ui.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    setLoading(100, 'Impossible d’initialiser WebGL sur ce navigateur.');
    console.error('Erreur WebGL:', err);
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.35));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    55,
    window.innerWidth / window.innerHeight,
    0.45,
    11500
  );

  // 1. Socle Paris 3D 1:1 (Données OpenStreetMap réelles : rues + vrais îlots, Seine, ponts, parcs, 32 Découverte)
  setLoading(24, 'Chargement du plan OpenStreetMap réel de Paris (rues & îlots)…');
  let osmAssets = null;
  try {
    osmAssets = await fetchParisOsmAssets();
  } catch (err) {
    console.warn('Données OSM indisponibles, repli sur la trame procédurale :', err);
  }

  setLoading(40, 'Tracé de la Seine, des vraies rues et des îlots haussmanniens de Paris…');
  const parisWorld = buildParisWorld(scene, osmAssets);

  // 2. Monument complet #1 : Église Saint-Eustache (0, 0, 0)
  setLoading(56, 'Édification de l’église Saint-Eustache et du quartier des Halles…');
  const saintEustache = buildSaintEustacheMonument(scene);

  // 3. Monument complet #2 : La Tour Eiffel (-3694, 0, +556)
  setLoading(68, 'Assemblage de la Tour Eiffel (330 m), du Champ-de-Mars et du Trocadéro…');
  const tourEiffel = buildTourEiffelMonument(scene);

  // 4. Monument complet #3 : L'Arc de Triomphe & Place de l'Étoile (-3658, +18, -1156)
  setLoading(74, "Érection de l'Arc de Triomphe (50 m) et de la Place Charles-de-Gaulle…");
  const arcDeTriomphe = buildArcDeTriompheMonument(scene);

  // 4b. Monument complet #4 : Le Palais Garnier & Place de l'Opéra (-980, 0, -956)
  setLoading(78, "Édification du Palais Garnier, du Grand Escalier et de la Place de l'Opéra…");
  const palaisGarnier = buildPalaisGarnierMonument(scene);

  // 4c. Monument complet #5 : Cathédrale Notre-Dame de Paris (+358, +0.45, +1156)
  setLoading(80, 'Élévation de Notre-Dame de Paris, de sa flèche à 96 m et de l’Île de la Cité…');
  const notreDame = buildNotreDameMonument(scene);

  // 4d. Monument complet #6 : Basilique du Sacré-Cœur & Butte Montmartre (-139, +90, -2591)
  setLoading(83, 'Sculpture du Sacré-Cœur de Montmartre, du square Louise-Michel et du funiculaire…');
  const sacreCoeur = buildSacreCoeurMonument(scene);

  // 4e. Monument complet #7 : Le Panthéon & Place du Panthéon (+102, +26, +1913)
  setLoading(84, 'Édification du Panthéon, de la triple coupole, du Pendule de Foucault et du Quartier Latin…');
  const pantheon = buildPantheonMonument(scene);

  // 4f. Monument complet #8 : Le Musée du Louvre, Cour Carrée, Colonnade de Perrault & Grande Pyramide
  setLoading(86, 'Érection du Musée du Louvre, de la Pyramide de verre et de la Salle des États…');
  const louvre = buildLouvreMonument(scene);

  // 4f2. Monument complet #9 : Le Grand Palais, Grande Verrière Vert Réséda, Quadriges & Palais de la Découverte
  setLoading(87, 'Assemblage du Grand Palais, de sa Grande Verrière (45 m) et du Grand Escalier d’Honneur…');
  const grandPalais = buildGrandPalaisMonument(scene);

  // 4f3. Monument complet #10 : Le Centre Georges-Pompidou, Chenille, Tubes & Fontaine Stravinsky
  setLoading(89, 'Montage du Centre Georges-Pompidou, de la Chenille vitrée et de la Galerie MNAM…');
  const pompidou = buildPompidouMonument(scene);

  // 4f4. Monument complet #11 : Le Musée d'Orsay, Façade Seine, Horloges, Grande Nef & Impressionnistes
  setLoading(91, 'Érection du Musée d’Orsay, de ses horloges monumentales et de la Galerie des Impressionnistes…');
  const orsay = buildOrsayMonument(scene);

  // 4f5. Monument complet #12 : La Fondation Louis Vuitton (Frank Gehry) & Le Bois de Boulogne
  setLoading(92, 'Déploiement de la Fondation Louis Vuitton, de ses 12 voiles de verre et du Bois de Boulogne…');
  const fondationLV = buildFondationLVMonument(scene);

  // 4f6. Monument complet #13 : La Défense, Grande Arche (110 m), CNIT & Skyline des gratte-ciels
  setLoading(93, 'Élévation de la Grande Arche de La Défense, du CNIT et de la skyline des tours…');
  const laDefense = buildLaDefenseMonument(scene);

  // 4f7. Monument complet #14 : L'Église Saint-Sulpice, sa nef, son grand orgue & la fontaine des Quatre-Évêques
  const saintSulpice = buildSaintSulpiceMonument(scene);

  // 4g. Axe Historique complet : Avenue des Champs-Élysées → Rond-Point → Jardins, Palais & Concorde
  setLoading(93, "Déploiement de l'Avenue des Champs-Élysées jusqu'à la Concorde…");
  const champsElysees = buildChampsElyseesAxe(scene);

  // 4h. Ponts emblématiques & Quais de Seine vivants (Bouquinistes, Henri IV, Zouave, lanternes)
  const seineBridges = buildSeineBridgesAndQuays(scene);
  const seineArches = buildSeineArches(scene, scene.getObjectByName('ParisOsmStreets')?.userData.ponts || []);

  // 4h-bis. Ponts & Palais haute fidélité (Alexandre-III, Pont-Neuf, Pont de la Concorde, Pont Royal, Petit Palais)
  const pontAlexandreIII = buildPontAlexandreIII(scene);
  const pontNeufHD = buildPontNeufHD(scene);
  const pontConcordeHD = buildPontConcordeHD(scene);
  const pontRoyalHD = buildPontRoyalHD(scene);
  const petitPalais = buildPetitPalais(scene);
  const hotelDeVille = buildHotelDeVille(scene);
  const grandeMosquee = buildGrandeMosquee(scene);
  const sainteChapelle = buildSainteChapelle(scene);
  const invalides = buildInvalides(scene);
  const saintJacques = buildTourSaintJacques(scene);
  const saintGermain = buildSaintGermain(scene);
  const palaisRoyal = buildPalaisRoyal(scene);
  const placeVosges = buildPlaceVosges(scene);
  const portArsenal = buildPortArsenal(scene);
  const parcMonceau = buildParcMonceau(scene);
  let qualiteParcs = () => 'balanced';
  const parcs = buildParcs(scene, { qualite: () => qualiteParcs() });
  const banlieue = buildBanlieue(scene, parisWorld.osmBldg, { qualite: () => qualiteParcs() });
  const boisReperes = buildBoisReperes(scene, { qualite: () => qualiteParcs() });
  const moulinRougeHD = buildMoulinRougeHD(scene);
  const galeriesLafayetteHD = buildGaleriesLafayetteHD(scene);

  // 4i. Grands monuments riverains de la Seine & Vie fluviale (péniches, guinguettes, platanes, mouettes)
  const seineLandmarks = buildSeineLandmarks(scene);
  const seineAtmosphere = buildSeineAtmosphere(scene);

  const detailedModules = {
    'saint-eustache': saintEustache,
    'tour-eiffel': tourEiffel,
    'arc-de-triomphe': arcDeTriomphe,
    'palais-garnier': palaisGarnier,
    'notre-dame': notreDame,
    'sacre-coeur': sacreCoeur,
    'pantheon': pantheon,
    'louvre': louvre,
    'grand-palais': grandPalais,
    'pompidou': pompidou,
    'orsay': orsay,
    'fondation-lv': fondationLV,
    'la-defense': laDefense,
    'saint-sulpice': saintSulpice,
  };

  // 4. Système solaire & ombres dynamiques
  setLoading(86, 'Calibration du cycle solaire et du ciel parisien…');
  const lighting = createLightingSystem(scene);
  syncSunSliderUI(lighting);

  // Référence anticipée du planificateur d'itinéraires & Croisière Seine
  let itinerary = null;
  let seineCruise = null;

  // Bloque le raccourci clavier C (bascule Drone/Piéton) AVANT l'enregistrement des listeners de controls.js
  window.addEventListener('keydown', (e) => {
    if (!seineCruise?.isActive?.()) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.code === 'KeyC' || e.key === 'c' || e.key === 'C') {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  }, true);

  // 5. Contrôleur de caméra & collisions multi-monuments
  const controller = createCameraController({
    camera,
    domElement: ui.canvas,
    onModeChange(mode) {
      const isFps = mode === 'fps';
      ui.btnModeOrbit.classList.toggle('active', !isFps);
      ui.btnModeOrbit.setAttribute('aria-pressed', String(!isFps));
      ui.btnModeFps.classList.toggle('active', isFps);
      ui.btnModeFps.setAttribute('aria-pressed', String(isFps));
      ui.btnPointerLock.hidden = !isFps;
      ui.hintMovement.innerHTML = isFps
        ? (isEn() ? '<kbd>WASD</kbd> • <kbd>Shift</kbd> • <kbd>Drag</kbd>' : '<kbd>ZQSD</kbd>/<kbd>WASD</kbd> • <kbd>Shift</kbd> • <kbd>Glisser</kbd>')
        : `<kbd>C</kbd> ${t('shortcutCamera')}`;
    },
    onPointerLockChange(locked) {
      ui.crosshair.hidden = !locked;
      ui.btnPointerLock.classList.toggle('active', locked);
      ui.btnPointerLock.querySelector('span').textContent = locked
        ? (isEn() ? 'Esc to exit' : 'Échap pour libérer')
        : t('btnImmersion');
    },
  });

  function clearActiveItineraryForTour() {
    if (seineCruise?.isActive?.()) {
      seineCruise.stop({ restoreCamera: false });
    }
    if (!itinerary) return;
    if (itinerary.state.activeRoute || itinerary.state.preview?.active) {
      itinerary.setOpen(false);
      itinerary.clearItinerary();
    }
  }

  // 6. Visite guidée dynamique + audio-guide 360° + 32 monuments Découverte cliquables en 3D
  let vuePhoto = null;
  const tour = createTourSystem({
    scene,
    camera,
    domElement: ui.canvas,
    controller,
    ui,
    monuments: MONUMENTS,
    onSelectDiscoveryMonument(monumentId) {
      setMonumentsDrawerOpen(false);
      selectMonument(monumentId, { from3DClick: true });
    },
    onGuidedTourActivity: clearActiveItineraryForTour,
    onVoirVue: (id) => vuePhoto?.montre(id),
  });

  // 7. Vie parisienne (Halles + Tour Eiffel / Champ-de-Mars) & Calque 3D Métro (265 stations)
  const livingWorld = createLivingWorld(scene);
  const metro = createMetroLayer({ scene, camera, domElement: ui.canvas, controller, ui });

  // 7b. Balises 3D dorées cliquables pour les 13 Grands Monuments (visibles en vue carte, masquées sur le monument actif / Croisière / Repères off)
  const GRAND_BEACON_HEIGHTS = {
    'saint-eustache': 74,
    'tour-eiffel': 352,
    'arc-de-triomphe': 86,
    'palais-garnier': 74,
    'notre-dame': 114,
    'sacre-coeur': 192,
    'pantheon': 126,
    'louvre': 66,
    'grand-palais': 72,
    'pompidou': 68,
    'orsay': 64,
    'fondation-lv': 72,
    'la-defense': 136,
    'saint-sulpice': 98,
  };
  const grandBeaconsGroup = new THREE.Group();
  grandBeaconsGroup.name = 'GrandMonumentBeacons3D';
  scene.add(grandBeaconsGroup);

  const beaconDiamondGeo = new THREE.OctahedronGeometry(4.8, 0);
  const beaconRingGeo = new THREE.TorusGeometry(7.2, 0.55, 8, 28);
  const beaconHitGeo = new THREE.SphereGeometry(14.5, 8, 6);
  const beaconGoldMat = new THREE.MeshStandardMaterial({
    color: 0xf7cf74,
    emissive: new THREE.Color(0xd99b2e),
    emissiveIntensity: 0.72,
    roughness: 0.24,
    metalness: 0.78,
  });
  const beaconRingMat = new THREE.MeshStandardMaterial({
    color: 0xffe49e,
    emissive: new THREE.Color(0xe5b357),
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.7,
  });
  const beaconHitMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const grandBeacons = [];
  const grandBeaconHitMeshes = [];
  MONUMENTS.filter((m) => m.status === 'detailed').forEach((mon, idx) => {
    const baseY = GRAND_BEACON_HEIGHTS[mon.id] ?? ((mon.groundY || 0) + 72);
    const holder = new THREE.Group();
    holder.position.set(mon.pos.x, baseY, mon.pos.z);

    const diamond = new THREE.Mesh(beaconDiamondGeo, beaconGoldMat);
    diamond.scale.set(0.85, 1.35, 0.85);
    const ring = new THREE.Mesh(beaconRingGeo, beaconRingMat);
    ring.rotation.x = Math.PI * 0.36;
    const hitMesh = new THREE.Mesh(beaconHitGeo, beaconHitMat);
    hitMesh.userData.grandMonumentId = mon.id;

    holder.add(diamond, ring, hitMesh);
    grandBeaconsGroup.add(holder);
    grandBeacons.push({ id: mon.id, mon, holder, diamond, ring, baseY, phase: idx * 0.65 });
    grandBeaconHitMeshes.push(hitMesh);
  });

  const beaconRaycaster = new THREE.Raycaster();
  const beaconPointer = new THREE.Vector2();
  let hoveredGrandBeaconId = null;
  let beaconClock = 0;

  function pickGrandBeacon(clientX, clientY) {
    if (!tour.state.markersVisible || seineCruise?.isActive?.() || controller.pointerLock.isLocked) return null;
    const rect = ui.canvas.getBoundingClientRect();
    beaconPointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    beaconPointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    beaconRaycaster.setFromCamera(beaconPointer, camera);
    const activeHits = grandBeaconHitMeshes.filter((m) => m.parent?.visible);
    const hits = beaconRaycaster.intersectObjects(activeHits, false);
    if (hits.length > 0 && hits[0].object?.userData?.grandMonumentId) {
      return hits[0].object.userData.grandMonumentId;
    }
    return null;
  }

  ui.canvas.addEventListener('pointermove', (e) => {
    if (e.buttons !== 0) return;
    const hitId = pickGrandBeacon(e.clientX, e.clientY);
    if (hitId) {
      hoveredGrandBeaconId = hitId;
      const mon = getMonumentById(hitId);
      if (mon && ui.tooltip) {
        const mt = getMonumentText(mon);
        const badge = isEn() ? '3D Tour' : 'Visite 3D';
        ui.tooltip.textContent = `★ ${mt.name} • ${badge}`;
        ui.tooltip.style.left = `${e.clientX}px`;
        ui.tooltip.style.top = `${e.clientY}px`;
        ui.tooltip.hidden = false;
      }
      ui.canvas.classList.add('pointer-hover');
    } else if (hoveredGrandBeaconId) {
      hoveredGrandBeaconId = null;
      if (ui.tooltip) ui.tooltip.hidden = true;
      ui.canvas.classList.remove('pointer-hover');
    }
  });

  ui.canvas.addEventListener('click', (e) => {
    if (controller.wasDragGesture()) return;
    const hitId = pickGrandBeacon(e.clientX, e.clientY);
    if (hitId) {
      hoveredGrandBeaconId = null;
      if (ui.tooltip) ui.tooltip.hidden = true;
      setMonumentsDrawerOpen(false);
      selectMonument(hitId);
    }
  });

  function updateGrandBeacons(dt, nightFactor) {
    const showGroup = Boolean(tour.state.markersVisible) && !seineCruise?.isActive?.();
    grandBeaconsGroup.visible = showGroup;
    if (!showGroup) return;

    beaconClock += Math.min(dt, 0.05);
    beaconGoldMat.emissiveIntensity = 0.65 + nightFactor * 0.85;
    beaconRingMat.emissiveIntensity = 0.78 + nightFactor * 0.95;

    for (let i = 0; i < grandBeacons.length; i++) {
      const b = grandBeacons[i];
      if (b.id === activeMonumentId) {
        b.holder.visible = false;
        continue;
      }
      const dist = camera.position.distanceTo(b.holder.position);
      if (dist < 95) {
        b.holder.visible = false;
        continue;
      }
      b.holder.visible = true;
      const hoverMul = b.id === hoveredGrandBeaconId ? 1.24 : 1.0;
      const s = THREE.MathUtils.clamp(dist * 0.0022, 0.78, 3.0) * hoverMul;
      b.holder.scale.setScalar(s);
      b.holder.position.y = b.baseY + Math.sin(beaconClock * 2.1 + b.phase) * 2.4;
      b.diamond.rotation.y = beaconClock * 1.15 + b.phase;
      b.ring.rotation.z = -beaconClock * 0.85 + b.phase;
    }
  }

  // 8. Moteur de performance (LOD 3 niveaux, ombres adaptatives, profils Éco / Équilibré / Ultra)
  const perfManager = createPerfManager({
    renderer,
    scene,
    camera,
    lighting,
    parisWorld,
    saintEustache,
    tourEiffel,
    arcDeTriomphe,
    palaisGarnier,
    notreDame,
    sacreCoeur,
    pantheon,
    louvre,
    grandPalais,
    pompidou,
    orsay,
    fondationLV,
    laDefense,
    saintSulpice,
    livingWorld,
    ui,
  });
  qualiteParcs = () => perfManager.getQuality();

  ui.qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      perfManager.setQuality(btn.dataset.quality);
    });
  });

  // --- GESTION MOBILE (<= 960px ou hauteur <= 520px — zéro impact sur desktop) ---
  function isMobileViewport() {
    return window.innerWidth <= 960 || window.innerHeight <= 520;
  }

  function setMobileOptionsOpen(open) {
    if (!ui.topHud || !ui.btnMobileOptions) return;
    const next = Boolean(open);
    ui.topHud.classList.toggle('mobile-options-open', next);
    ui.btnMobileOptions.setAttribute('aria-expanded', String(next));
  }

  if (ui.btnMobileOptions) {
    ui.btnMobileOptions.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = !ui.topHud?.classList.contains('mobile-options-open');
      if (next) {
        setMonumentsDrawerOpen(false);
        if (itinerary?.state?.isOpen) itinerary.setOpen(false);
        if (isMobileViewport()) {
          ui.sidebar.classList.add('collapsed');
          ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
        }
      }
      setMobileOptionsOpen(next);
    });
  }

  document.addEventListener('pointerdown', (e) => {
    if (!ui.topHud?.classList.contains('mobile-options-open')) return;
    if (ui.hudSecondaryPanel?.contains(e.target) || ui.btnMobileOptions?.contains(e.target)) return;
    setMobileOptionsOpen(false);
  });

  // Empêche tout chevauchement entre la fiche POI et la barre latérale sur mobile
  if (ui.poiCard && typeof MutationObserver === 'function') {
    const poiCardObs = new MutationObserver(() => {
      if (ui.poiCard.open && isMobileViewport()) {
        ui.sidebar.classList.add('collapsed');
        ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
        setMobileOptionsOpen(false);
      }
    });
    poiCardObs.observe(ui.poiCard, { attributes: true, attributeFilter: ['open'] });
  }

  // --- GESTION DU MONUMENT ACTIF & SÉLECTEUR PARIS ---
  let activeMonumentId = 'saint-eustache';
  const monumentButtons = new Map();

  function setMonumentsDrawerOpen(open) {
    if (open) setMobileOptionsOpen(false);
    ui.monumentsDrawer.hidden = !open;
    ui.btnMonumentsMenu.setAttribute('aria-expanded', String(open));
    if (open && ui.monumentsSearch) {
      ui.monumentsSearch.value = '';
      renderMonumentsMenu('');
      if (!isMobileViewport()) {
        ui.monumentsSearch.focus();
      }
    }
  }

  function normalizeSearchText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function renderMonumentsMenu(query = '') {
    ui.monumentsList.innerHTML = '';
    monumentButtons.clear();
    const q = normalizeSearchText(query).trim();
    const en = isEn();

    const matches = (m) => {
      if (!q) return true;
      const mt = getMonumentText(m);
      const hay = normalizeSearchText(`${m.name} ${m.shortName} ${m.district} ${m.era} ${mt.name} ${mt.shortName} ${mt.district} ${mt.era}`);
      return hay.includes(q);
    };

    const flagshipItems = MONUMENTS.filter((m) => (m.status === 'detailed' || m.plannedFull) && matches(m));
    const discoveryItems = MONUMENTS.filter((m) => m.status !== 'detailed' && !m.plannedFull && matches(m));
    const doneCount = flagshipItems.filter((m) => m.status === 'detailed').length;
    const todoCount = flagshipItems.filter((m) => m.plannedFull).length;

    const groups = [
      {
        title: en
          ? (todoCount > 0
              ? `Flagship Monuments — Guided Tours (${doneCount} complete • ${todoCount} planned)`
              : `Flagship Monuments — Guided Tours (${doneCount})`)
          : (todoCount > 0
              ? `Grands Monuments — Visites Guidées (${doneCount} complets • ${todoCount} à modéliser)`
              : `Grands Monuments — Visites Guidées (${doneCount} complets)`),
        cls: 'detailed',
        items: flagshipItems,
      },
      {
        title: en
          ? `Paris Landmarks & Squares (Discovery Cards & Photos) • ${discoveryItems.length}`
          : `Monuments & Lieux de Paris (Fiches écrites & Photos) • ${discoveryItems.length}`,
        cls: 'discovery',
        items: discoveryItems,
      },
    ];

    let totalRendered = 0;
    groups.forEach((grp) => {
      if (!grp.items.length) return;
      totalRendered += grp.items.length;

      const sec = document.createElement('div');
      const heading = document.createElement('h3');
      heading.className = `monuments-section-title ${grp.cls}`;
      heading.textContent = grp.title;
      sec.appendChild(heading);

      const ul = document.createElement('ul');
      ul.className = 'monuments-list';

      grp.items.forEach((m) => {
        const mt = getMonumentText(m);
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'monument-card-btn';
        if (m.id === activeMonumentId) btn.classList.add('active');
        btn.dataset.monumentId = m.id;
        const isDetailed = m.status === 'detailed';
        const isPlanned = Boolean(m.plannedFull);
        const badgeClass = isDetailed ? 'detailed' : isPlanned ? 'planned' : 'discovery';
        const badgeLabel = en
          ? (isDetailed ? '3D Tour' : isPlanned ? 'Planned' : 'Card & Photos')
          : (isDetailed ? 'Visite 3D' : isPlanned ? 'À modéliser' : 'Fiche & Photos');
        btn.innerHTML = `
          <div class="monument-card-top">
            <span class="monument-card-name">${mt.shortName}</span>
            <span class="monument-badge ${badgeClass}">${badgeLabel}</span>
          </div>
          <span class="monument-card-district">${mt.district}</span>
        `;
        btn.addEventListener('click', () => {
          setMonumentsDrawerOpen(false);
          selectMonument(m.id);
        });
        li.appendChild(btn);
        ul.appendChild(li);
        monumentButtons.set(m.id, btn);
      });

      sec.appendChild(ul);
      ui.monumentsList.appendChild(sec);
    });

    if (totalRendered === 0) {
      const empty = document.createElement('p');
      empty.className = 'monuments-empty';
      empty.textContent = t('monumentsNoResults', { q: query });
      ui.monumentsList.appendChild(empty);
    }
  }

  if (ui.monumentsSearch) {
    ui.monumentsSearch.addEventListener('input', () => {
      renderMonumentsMenu(ui.monumentsSearch.value);
    });
  }

  const QUICK_HOP_NEXT = {
    'saint-eustache': 'tour-eiffel',
    'tour-eiffel': 'arc-de-triomphe',
    'arc-de-triomphe': 'palais-garnier',
    'palais-garnier': 'notre-dame',
    'notre-dame': 'sacre-coeur',
    'sacre-coeur': 'pantheon',
    'pantheon': 'louvre',
    'louvre': 'grand-palais',
    'grand-palais': 'pompidou',
    'pompidou': 'orsay',
    'orsay': 'fondation-lv',
    'fondation-lv': 'la-defense',
    'la-defense': 'saint-sulpice',
    'saint-sulpice': 'saint-eustache',
  };

  function syncActiveMonumentLabels() {
    const mon = getMonumentById(activeMonumentId);
    if (!mon) return;
    ui.currentMonumentLabel.textContent = getMonumentText(mon).shortName;
    if (ui.btnQuickHop) {
      const nextId = QUICK_HOP_NEXT[mon.id] || 'saint-eustache';
      const nextMon = getMonumentById(nextId);
      const nextLabel = nextMon ? getMonumentText(nextMon).shortName : 'Saint-Eustache';
      ui.btnQuickHop.querySelector('span').textContent = `⇄ ${nextLabel}`;
    }
  }

  let fluidite = null; // prépare la destination pour que l'image ne se fige pas
  function selectMonument(id, { immediate = false, from3DClick = false, keepItinerary = false, surPlace = false } = {}) {
    vuePhoto?.quitte();
    // Arrête systématiquement la croisière Seine avant toute navigation vers un monument
    if (seineCruise?.isActive?.()) {
      seineCruise.stop({ restoreCamera: false });
    }
    if (!immediate && !keepItinerary) {
      clearActiveItineraryForTour();
      if (itinerary?.state?.isOpen) {
        itinerary.setOpen(false);
      }
      setMobileOptionsOpen(false);
      if (isMobileViewport()) {
        ui.sidebar.classList.add('collapsed');
        ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
      } else {
        ui.sidebar.classList.remove('collapsed');
        ui.btnToggleSidebar.setAttribute('aria-expanded', 'true');
      }
    }
    const mon = getMonumentById(id);
    activeMonumentId = mon.id;
    const detail = detailedModules[mon.id] || null;
    const isDiscovery = mon.status === 'discovery';

    // Mise à jour menu monuments + bouton rapide
    monumentButtons.forEach((btn, btnId) => {
      btn.classList.toggle('active', btnId === mon.id);
    });
    syncActiveMonumentLabels();

    // Ombres haute précision centrées sur le monument choisi (sans écraser le rayon du profil qualité)
    lighting.setFocusCenter(mon.pos);

    // Contexte physique & sol du monument
    if (detail) {
      controller.setActiveMonumentContext({
        id: mon.id,
        colliders: detail.colliders,
        circleColliders: detail.circleColliders,
        worldBounds: detail.worldBounds,
        collisionFrame: detail.collisionFrame,
        getFloorHeightAt: detail.getFloorHeightAt,
        fpsSpawnPos: detail.fpsSpawnPos,
        fpsSpawnTarget: detail.fpsSpawnTarget,
      });
    } else {
      controller.setActiveMonumentContext({
        id: mon.id,
        colliders: [],
        circleColliders: [{ x: mon.pos.x, z: mon.pos.z, r: Math.min(28, (mon.hitRadius || 36) * 0.5) }],
        worldBounds: { minX: mon.pos.x - 320, maxX: mon.pos.x + 320, minZ: mon.pos.z - 320, maxZ: mon.pos.z + 320 },
        getFloorHeightAt: (x, z) => getParisElevation(x, z),
        fpsSpawnPos: new THREE.Vector3(mon.pos.x - 95, mon.groundY + 1.75, mon.pos.z + 95),
        fpsSpawnTarget: new THREE.Vector3(mon.pos.x, mon.groundY + 24, mon.pos.z),
      });
    }

    // Visite guidée adaptée au monument (ou mode Fiche Découverte sans audio)
    tour.setMonumentTour({
      monument: mon,
      introChapter: detail ? detail.introChapter : null,
      pois: detail ? detail.pois : [],
    });

    // Déjà sur place (arrivée en drone) : la fiche change, la vue ne bouge pas
    if (surPlace) return;

    if (immediate) {
      camera.position.copy(mon.defaultCameraPos);
      controller.orbit.target.copy(mon.defaultTarget);
      controller.orbit.update();
    } else {
      fluidite?.vers(mon.pos.x, mon.pos.z);
      const dist = camera.position.distanceTo(mon.defaultCameraPos);
      if (isDiscovery && (from3DClick || dist < 520)) {
        controller.flyTo(mon.defaultCameraPos, mon.defaultTarget, { duration: dist < 260 ? 1.25 : 1.7 });
      } else {
        controller.flyArcTo(mon.defaultCameraPos, mon.defaultTarget);
      }
    }

    // Pour les 32 monuments Découverte : ouvre immédiatement la fiche écrite + photos (pas de visite guidée)
    if (isDiscovery && !immediate) {
      tour.openDiscoveryCard(mon);
    }
  }

  renderMonumentsMenu();
  selectMonument('saint-eustache', { immediate: true });
  if (isMobileViewport()) {
    ui.sidebar.classList.add('collapsed');
    ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
  }

  // --- CONNEXION DES CONTRÔLES HUD ---
  ui.btnMonumentsMenu.addEventListener('click', () => {
    const nextOpen = ui.monumentsDrawer.hidden;
    if (nextOpen) {
      itinerary.stopDayPreview({ restoreDrawer: false });
      itinerary.setOpen(false);
    }
    setMonumentsDrawerOpen(nextOpen);
  });
  ui.btnCloseMonuments.addEventListener('click', () => setMonumentsDrawerOpen(false));
  ui.btnQuickHop.addEventListener('click', () => {
    setMonumentsDrawerOpen(false);
    selectMonument(QUICK_HOP_NEXT[activeMonumentId] || 'saint-eustache');
  });

  ui.btnModeOrbit.addEventListener('click', () => {
    if (seineCruise?.isActive?.()) return;
    controller.setMode('orbit');
  });
  ui.btnModeFps.addEventListener('click', () => {
    if (seineCruise?.isActive?.()) return;
    controller.setMode('fps');
  });
  ui.btnPointerLock.addEventListener('click', () => {
    if (seineCruise?.isActive?.()) return;
    controller.requestPointerLock();
  });

  function setCameraModeButtonsDisabled(disabled) {
    const off = Boolean(disabled);
    const wrap = ui.btnModeOrbit?.closest('.segmented-control');
    if (wrap) wrap.classList.toggle('cruise-disabled', off);
    if (ui.btnModeOrbit) {
      ui.btnModeOrbit.disabled = off;
      ui.btnModeOrbit.setAttribute('aria-disabled', String(off));
    }
    if (ui.btnModeFps) {
      ui.btnModeFps.disabled = off;
      ui.btnModeFps.setAttribute('aria-disabled', String(off));
    }
    if (off) {
      ui.btnModeOrbit?.classList.remove('active');
      ui.btnModeOrbit?.setAttribute('aria-pressed', 'false');
      ui.btnModeFps?.classList.remove('active');
      ui.btnModeFps?.setAttribute('aria-pressed', 'false');
      if (ui.btnPointerLock) ui.btnPointerLock.hidden = true;
    } else {
      const isFps = controller.state.mode === 'fps';
      ui.btnModeOrbit?.classList.toggle('active', !isFps);
      ui.btnModeOrbit?.setAttribute('aria-pressed', String(!isFps));
      ui.btnModeFps?.classList.toggle('active', isFps);
      ui.btnModeFps?.setAttribute('aria-pressed', String(isFps));
      if (ui.btnPointerLock) ui.btnPointerLock.hidden = !isFps;
    }
  }

  ui.sunSlider.addEventListener('input', () => {
    const val = parseFloat(ui.sunSlider.value);
    lighting.setTimeOfDay(val);
    syncSunSliderUI(lighting);
  });

  function updatePlayButtonUI() {
    const playing = lighting.state.isPlaying;
    ui.btnSunPlay.setAttribute('aria-pressed', String(playing));
    ui.iconPlay.hidden = playing;
    ui.iconPause.hidden = !playing;
  }

  ui.btnSunPlay.addEventListener('click', () => {
    lighting.state.isPlaying = !lighting.state.isPlaying;
    updatePlayButtonUI();
  });

  ui.btnToggleSidebar.addEventListener('click', () => {
    const collapsed = ui.sidebar.classList.toggle('collapsed');
    ui.btnToggleSidebar.setAttribute('aria-expanded', String(!collapsed));
    if (!collapsed) {
      setMobileOptionsOpen(false);
      if (isMobileViewport()) {
        setMonumentsDrawerOpen(false);
        if (ui.poiCard?.open) ui.poiCard.close();
      }
      if (seineCruise?.isActive?.()) {
        seineCruise.stop({ restoreCamera: false });
      }
    }
  });

  if (ui.btnTourPlay) {
    ui.btnTourPlay.addEventListener('click', () => {
      if (seineCruise?.isActive?.()) {
        seineCruise.stop({ restoreCamera: false });
      }
    }, true);
  }

  if (ui.btnCloseSidebar) {
    ui.btnCloseSidebar.addEventListener('click', () => {
      ui.sidebar.classList.add('collapsed');
      ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
    });
  }

  if (ui.btnToggleMetro) {
    ui.btnToggleMetro.addEventListener('click', () => {
      const next = !metro.state.visible;
      metro.setVisible(next);
      ui.btnToggleMetro.classList.toggle('active', next);
      ui.btnToggleMetro.setAttribute('aria-pressed', String(next));
    });
  }

  ui.btnToggleMarkers.addEventListener('click', () => {
    const next = !tour.state.markersVisible;
    tour.setMarkersVisible(next);
    ui.btnToggleMarkers.classList.toggle('active', next);
    ui.btnToggleMarkers.setAttribute('aria-pressed', String(next));
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });

  // 9. Planificateur d'itinéraires touristiques 3D sur vraies rues OpenStreetMap
  itinerary = createItineraryPlanner({
    scene,
    camera,
    controller,
    lighting,
    monuments: MONUMENTS,
    ui,
    onFlyToMonument(monumentId) {
      selectMonument(monumentId, { from3DClick: true, keepItinerary: true });
    },
    onSyncSunUI() {
      syncSunSliderUI(lighting);
      updatePlayButtonUI();
    },
    onCloseOtherPanels() {
      if (seineCruise?.isActive?.()) {
        seineCruise.stop({ restoreCamera: false });
      }
      setMonumentsDrawerOpen(false);
      tour.stopAutoTour();
      ui.sidebar.classList.add('collapsed');
      ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
    },
  });

  // 10. Croisière Bateau-Mouche 3D sur la Seine (8 chapitres audio-guidés FR/EN)
  seineCruise = createSeineCruise({
    scene,
    camera,
    renderer,
    domElement: ui.canvas,
    controller,
    lighting,
    ui,
    onSyncSunUI() {
      syncSunSliderUI(lighting);
      updatePlayButtonUI();
    },
    onEnterCruise() {
      setMobileOptionsOpen(false);
      setMonumentsDrawerOpen(false);
      tour.stopAutoTour();
      if (ui.poiCard?.open) ui.poiCard.close();
      if (ui.photoLightbox?.open) ui.photoLightbox.close();
      if (ui.tooltip) ui.tooltip.hidden = true;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      if (itinerary?.state?.preview?.active) {
        itinerary.stopDayPreview({ restoreDrawer: false });
      }
      if (itinerary?.state?.isOpen) {
        itinerary.setOpen(false);
      }
      ui.sidebar.classList.add('collapsed');
      ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
      document.body.classList.add('cruise-active');
      setCameraModeButtonsDisabled(true);
      perfManager.setCruiseMode(true);
    },
    onExitCruise() {
      document.body.classList.remove('cruise-active');
      setCameraModeButtonsDisabled(false);
      perfManager.setCruiseMode(false);
    },
  });

  // 10b. Balcons, cheminées, boutiques et terrasses autour du visiteur
  const facades = parisWorld.facades ? createStreetLife({ scene, camera, perf: perfManager, ...parisWorld.facades }) : null;

  // 11. Nuit : vrais réverbères, reflets dans la Seine et halos
  const gares = await buildGares(scene, { eco: perfManager.getQuality() === 'eco' }).catch((e) => { console.warn('Gares indisponibles', e); return null; });
  const nuit = createNightEffects({ renderer, scene, camera, perf: perfManager, lampesBuf: osmAssets?.lampesBuf });

  // 11b. Météo : beau temps, pluie, brume, neige
  const meteo = createWeather({ renderer, scene, camera, lighting, perf: perfManager, lampUniforms });

  // 11b bis. Circulation et passants dans toutes les rues ; ils remplacent les anciens véhicules des monuments
  const cityLife = createCityLife({ scene, camera, perf: perfManager, lighting, meteo, onReady: () => livingWorld.hideTraffic() });

  // 11c. Sons de la ville, plus discrets pendant une narration
  const sons = createCitySounds({
    camera,
    controller,
    lighting,
    meteo,
    isBusy: () => film.state.active || tour.state.isSpeaking || Boolean(seineCruise?.isActive?.()) || Boolean(itinerary?.state?.preview?.active),
  });
  const ambiance = createAmbiancePanel({
    meteo,
    sons,
    onOpen() {
      setMonumentsDrawerOpen(false);
      setMobileOptionsOpen(false);
    },
  });

  // 12. Film d'ouverture (premier lancement, puis bouton « Film »)
  let weatherBeforeFilm = 'clair';
  const film = createOpeningFilm({
    scene,
    camera,
    controller,
    lighting,
    tour,
    metro,
    selectMonument,
    onSyncSunUI() {
      syncSunSliderUI(lighting);
      updatePlayButtonUI();
    },
    onStart() {
      perfManager.setFilmMode(true);
      weatherBeforeFilm = meteo.state.kind;
      meteo.setWeather('clair', { immediate: true });
      ambiance.setOpen(false);
      if (seineCruise?.isActive?.()) seineCruise.stop({ restoreCamera: false });
      if (itinerary?.state?.preview?.active) itinerary.stopDayPreview({ restoreDrawer: false });
      if (itinerary?.state?.isOpen) itinerary.setOpen(false);
      setMobileOptionsOpen(false);
      setMonumentsDrawerOpen(false);
      tour.stopAutoTour();
      if (ui.poiCard?.open) ui.poiCard.close();
    },
    onEnd() {
      perfManager.setFilmMode(false);
      meteo.setWeather(weatherBeforeFilm, { immediate: true });
    },
  });

  // --- MODE PHOTO, JEU DE DÉCOUVERTE ET BALADE À VÉLO ---
  // Tous masquent l'interface et les repères, puis remettent tout comme avant
  const avantPleinEcran = { markers: true, metro: true };
  function enterFullScene() {
    vuePhoto?.quitte();
    ambiance.setOpen(false);
    if (seineCruise?.isActive?.()) seineCruise.stop({ restoreCamera: false });
    if (itinerary?.state?.preview?.active) itinerary.stopDayPreview({ restoreDrawer: false });
    if (itinerary?.state?.isOpen) itinerary.setOpen(false);
    setMobileOptionsOpen(false);
    setMonumentsDrawerOpen(false);
    tour.stopAutoTour();
    if (ui.poiCard?.open) ui.poiCard.close();
    avantPleinEcran.markers = tour.state.markersVisible;
    avantPleinEcran.metro = metro.state.visible;
    tour.setMarkersVisible(false);
    metro.setVisible(false);
  }
  function leaveFullScene() {
    tour.setMarkersVisible(avantPleinEcran.markers);
    metro.setVisible(avantPleinEcran.metro);
  }
  const syncSun = () => {
    syncSunSliderUI(lighting);
    updatePlayButtonUI();
  };
  vuePhoto = createPhotoViewpoint({
    controller, lighting, tour, metro, ui,
    onSyncSunUI: syncSun,
    onRetour: (id) => selectMonument(id),
    occupe: () => seineCruise?.isActive?.() || itinerary?.state?.preview?.active || itinerary?.state?.isOpen || tour.state.isAutoTour,
  });
  const pick = createScenePicker({ renderer, scene, camera });
  const photo = createPhotoMode({
    renderer,
    scene,
    camera,
    controller,
    lighting,
    meteo,
    nuit,
    perf: perfManager,
    pick,
    onSyncSunUI: syncSun,
    onStart: enterFullScene,
    onEnd: leaveFullScene,
  });
  const jeu = createDiscoveryGame({
    scene,
    camera,
    controller,
    lighting,
    monuments: MONUMENTS,
    canvas: ui.canvas,
    pick,
    onSyncSunUI: syncSun,
    onStart: enterFullScene,
    onEnd: leaveFullScene,
  });

  const velo = createBikeMode({ scene, camera, controller, canvas: ui.canvas, cityLife, lighting, sons, assets: osmAssets, onStart: enterFullScene, onEnd: leaveFullScene });

  /** La visite guidée suit le drone : on affiche le monument où il s'est arrêté. */
  function arriveeDrone() {
    leaveFullScene();
    const vise = controller.orbit.target;
    let proche = null;
    let ecart = Infinity;
    for (const m of MONUMENTS) {
      const d = Math.min(Math.hypot(m.pos.x - camera.position.x, m.pos.z - camera.position.z), Math.hypot(m.pos.x - vise.x, m.pos.z - vise.z));
      if (d < ecart) { ecart = d; proche = m; }
    }
    if (!proche || proche.id === activeMonumentId) return;
    const ouvert = !ui.sidebar.classList.contains('collapsed');
    selectMonument(proche.id, { surPlace: true });
    // Rien à visiter tout près : le panneau se referme
    if (!ouvert || ecart > 350) {
      ui.sidebar.classList.add('collapsed');
      ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
    }
  }
  const drone = createDroneMode({ scene, camera, controller, canvas: ui.canvas, cityLife, lighting, meteo, sons, photo, onSyncSunUI: syncSun, prendTerrain: velo.prendTerrain, onStart: enterFullScene, onEnd: arriveeDrone });

  const temps = createTimeTravel({ scene, camera, controller, canvas: ui.canvas, lighting, parisWorld, assets: osmAssets, parcs, cityLife, nuit, perf: perfManager, onSyncSunUI: syncSun, onStart: enterFullScene, onEnd: leaveFullScene });

  const passeport = createPasseport({
    camera,
    controller,
    velo,
    croisiere: seineCruise,
    occupe: () => drone.state.active || temps.state.active || jeu.state.active || photo.state?.active || film.state?.active || itinerary.state.preview.active,
    onPied(lieu) {
      if (velo.state.active) velo.stop();
      if (seineCruise.isActive()) seineCruise.stop({ restoreCamera: false });
      if (lieu.monument) {
        selectMonument(lieu.id, { immediate: true });
        controller.setMode('fps');
      } else {
        // Un pont : on se retrouve au milieu du tablier, tourné vers l'aval
        controller.setActiveMonumentContext({
          id: null,
          worldBounds: { minX: lieu.x - 320, maxX: lieu.x + 320, minZ: lieu.z - 320, maxZ: lieu.z + 320 },
          getFloorHeightAt: (x, z) => tablierA(x, z) ?? getParisElevation(x, z),
        });
        controller.enterFpsAt(new THREE.Vector3(lieu.x, 12, lieu.z), new THREE.Vector3(lieu.x - 200, 12, lieu.z));
      }
    },
    async onVelo(lieu) {
      await velo.start();
      const d = velo.departs.reduce((a, b) => (Math.hypot(b[1] - lieu.x, b[2] - lieu.z) < Math.hypot(a[1] - lieu.x, a[2] - lieu.z) ? b : a));
      velo.vaA(d[0]);
      velo.choisitBut(lieu.x, lieu.z);
      velo.setAuto(true);
    },
  });

  // --- BOUCLE D'ANIMATION PRINCIPALE ---
  fluidite = createFluidite({ renderer, scene, camera });
  scene.userData.fluidite = fluidite;
  const clock = new THREE.Clock();
  let lastZoneCheck = 0;

  setLoading(96, 'Rendu initial de Paris 3D…');
  lighting.syncToCamera(camera.position);
  perfManager.beforeRender(0.016);
  fluidite.update(0);
  renderer.render(scene, camera);
  perfManager.afterRender(0.016);
  setLoading(100, 'Bienvenue dans Paris 3D !');
  requestAnimationFrame(() => {
    ui.loadingOverlay.classList.add('fade-out');
  });

  function animate() {
    requestAnimationFrame(animate);
    const dt = clock.getDelta();

    if (lighting.update(dt)) {
      syncSunSliderUI(lighting);
    }

    controller.update(dt);
    seineCruise.update(dt);
    film.update(dt);
    jeu.update(dt);
    velo.update(dt);
    drone.update(dt);
    passeport.update(dt);
    temps.update(dt);
    lighting.syncToCamera(camera.position);
    tour.update(dt);
    metro.update(dt);
    itinerary.update(dt);

    // Adaptation dynamique du near-plane selon l'altitude pour maximiser la précision du z-buffer (Seine / reflets)
    const targetNear = velo.state.active ? 0.55 : drone.state.active ? THREE.MathUtils.clamp(0.4 + camera.position.y * 0.006, 0.4, 0.9) : THREE.MathUtils.clamp(0.55 + Math.max(0, camera.position.y - 18) * 0.014, 0.55, 2.8);
    if (Math.abs(camera.near - targetNear) > 0.05) {
      camera.near = targetNear;
      camera.updateProjectionMatrix();
    }

    photo.beforeFrame(dt);
    perfManager.beforeRender(dt);

    const nf = lighting.state.nightFactor;
    const gg = lighting.state.glassGlow;
    const sunDir = lighting.getSunDirection();
    // Les projecteurs modernes s'éteignent quand on remonte le temps
    const nm = nf * temps.eclat;
    const gm = gg * temps.eclat;
    if (saintEustache.root?.visible !== false) saintEustache.update(dt, nm, gm, activeMonumentId === 'saint-eustache');
    tourEiffel.update(dt, nf, sunDir);
    if (arcDeTriomphe.root?.visible !== false) arcDeTriomphe.update(dt, nm);
    if (palaisGarnier.root?.visible !== false) palaisGarnier.update(dt, nm, activeMonumentId === 'palais-garnier');
    if (notreDame.root?.visible !== false && notreDame.regleHD?.(camera, perfManager.getQuality() === 'eco', installLampLight)) renderer.shadowMap.needsUpdate = true;
    if (sainteChapelle.update(camera, nm, perfManager.getQuality() === 'eco', installLampLight)) renderer.shadowMap.needsUpdate = true;
    if (invalides.update(camera, nm, perfManager.getQuality() === 'eco', installLampLight)) renderer.shadowMap.needsUpdate = true;
    portArsenal.update(camera, nm, perfManager.getQuality() === 'eco', dt);
    gares?.update(camera, nm, perfManager.getQuality() === 'eco', dt);
    for (const m of [saintJacques, saintGermain, palaisRoyal, placeVosges]) if (m.update(camera, nm, perfManager.getQuality() === 'eco', installLampLight)) renderer.shadowMap.needsUpdate = true;
    if (notreDame.root?.visible !== false) notreDame.update(dt, nm, gm, activeMonumentId === 'notre-dame');
    if (sacreCoeur.root?.visible !== false) sacreCoeur.update(dt, nm, gm, activeMonumentId === 'sacre-coeur');
    if (pantheon.root?.visible !== false) pantheon.update(dt, nm, gm, activeMonumentId === 'pantheon');
    if (louvre.root?.visible !== false) louvre.update(dt, nm, gm, activeMonumentId === 'louvre');
    if (grandPalais.root?.visible !== false) grandPalais.update(dt, nm, gm, activeMonumentId === 'grand-palais');
    if (pompidou.root?.visible !== false) pompidou.update(dt, nm, gm, activeMonumentId === 'pompidou');
    if (orsay.root?.visible !== false) orsay.update(dt, nm, gm, activeMonumentId === 'orsay');
    if (fondationLV.root?.visible !== false) fondationLV.update(dt, nm, gm, activeMonumentId === 'fondation-lv');
    if (laDefense.root?.visible !== false) laDefense.update(dt, nm, gm, activeMonumentId === 'la-defense');
    if (saintSulpice.root?.visible !== false) saintSulpice.update(dt, nm);
    champsElysees.update(dt, nm, camera.position);
    seineBridges.update(dt, nm);
    seineArches.update(nm);
    pontAlexandreIII.update(dt, nm);
    pontNeufHD.update(dt, nm);
    pontConcordeHD.update(dt, nm);
    pontRoyalHD.update(dt, nm);
    petitPalais.update(dt, nm);
    hotelDeVille.update(dt, nm, camera.position);
    grandeMosquee.update(dt, nm, camera.position);
    parcMonceau.update(dt, nm, camera.position);
    parcs.update(dt, nm, camera.position);
    banlieue.update(dt, nm, camera.position);
    boisReperes.update(dt, nm, camera.position);
    moulinRougeHD.update(dt, nm);
    galeriesLafayetteHD.update(dt, nm);
    seineLandmarks.update(dt, nm);
    seineAtmosphere.update(dt, nm, seineCruise.getBoatPosition());
    updateGrandBeacons(dt, nf);
    parisWorld.update(dt, nf, sunDir, scene.fog.color, scene.fog.density);
    if (livingWorld.root?.visible !== false) livingWorld.update(dt, nf, activeMonumentId);

    lastZoneCheck += dt;
    if (lastZoneCheck > 0.25) {
      lastZoneCheck = 0;
      ui.zoneText.textContent = controller.getZoneName();
    }

    meteo.update(dt);
    sons.update(dt);
    facades?.update(nf);
    cityLife.update(dt, nf);
    reglerLumieres(nf, seineCruise.getBoatPosition(), seineCruise.state.smoothedHeadingYaw || 0, temps.eclat);
    nuit.beforeRender(dt, nf);
    fluidite.update(dt);
    if (!photo.render(nf)) renderer.render(scene, camera);
    perfManager.afterRender(dt);
    nuit.afterRender(nf);
    photo.afterFrame();
  }

  animate();
  itinerary.restoreFromUrlHash();
  film.autoStart();

  onLangChange(() => {
    renderMonumentsMenu(ui.monumentsSearch ? ui.monumentsSearch.value : '');
    syncActiveMonumentLabels();
    lighting.setTimeOfDay(lighting.state.hour);
    syncSunSliderUI(lighting);
  });

  window.__paris3d = {
    scene,
    camera,
    renderer,
    lighting,
    controller,
    tour,
    metro,
    itinerary,
    seineCruise,
    grandMonumentBeacons: grandBeacons.map((b) => ({ id: b.id, holder: b.holder, baseY: b.baseY })),
    perf: perfManager,
    parcs,
    banlieue,
    boisReperes,
    laDefense,
    nuit,
    facades,
    cityLife,
    meteo,
    sons,
    film,
    photo,
    jeu,
    velo,
    drone,
    fluidite,
    passeport,
    temps,
    pick,
    selectMonument,
    setLang,
    getLang,
    MONUMENTS,
  };
}

initApp();
