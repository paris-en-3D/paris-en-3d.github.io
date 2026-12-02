import * as THREE from 'three';
import { gpsToMeters } from './paris-data.js';
import { mergeStaticGroupByMaterial } from './perf-manager.js';
import { getLang, t, onLangChange } from './i18n.js';

/**
 * ============================================================================
 * CROISIÈRE BATEAU-MOUCHE 3D SUR LA SEINE — D'EST EN OUEST (ÎLE SAINT-LOUIS → BIR-HAKEIM)
 * - Courbe CatmullRomCurve3 calée 100 % sur le chenal navigable OSM de la Seine
 * - Synchronisation exacte durée audio ↔ tronçon [uStart, uEnd] de chaque monument
 * - Caméra chorégraphiée (panoramique cinématique auto-pan) + regard libre 360° souris
 * - Proue & pont panoramique 3D fusionnés par matériau (faible nombre de draw calls)
 * - 8 chapitres audio-guidés bilingues FR (Laurent) / EN (Toby) avec repli Web Speech
 * ============================================================================
 */

export const CRUISE_CHAPTERS = [
  {
    id: '01-depart-saint-louis',
    gps: [48.85135, 2.36034],
    durationSec: { fr: 20.18, en: 23.11 },
    // [t, yaw (+ = gauche/Rive Gauche, - = droite/Rive Droite), pitch (+ = haut)]
    panKeyframes: [
      [0.0, 0.18, 0.05],
      [0.45, 0.06, 0.04],
      [0.82, 0.04, 0.05],
      [1.0, 0.16, 0.07],
    ],
    title: {
      fr: 'Île Saint-Louis & Pont Marie',
      en: 'Île Saint-Louis & Pont Marie',
    },
    shortTitle: {
      fr: 'Île Saint-Louis',
      en: 'Île Saint-Louis',
    },
    meta: {
      fr: 'Départ Est • Bras Marie • 4e arr.',
      en: 'East Departure • Bras Marie • 4th arr.',
    },
    text: {
      fr: "Bienvenue à bord de notre bateau-mouche pour cette croisière sur la Seine, au cœur de Paris ! Nous quittons l'île Saint-Louis, joyau du dix-septième siècle aux hôtels particuliers paisibles, en glissant sous les arches élégantes du pont Marie. Surnommé le pont des amoureux, il marque le début de notre voyage d'est en ouest à travers deux mille ans d'histoire parisienne.",
      en: "Welcome aboard our bateau-mouche for a scenic cruise along the Seine, right through the heart of Paris! We depart from Île Saint-Louis, a seventeenth-century gem of quiet stone mansions, gliding beneath the graceful arches of Pont Marie. Known as the lovers' bridge, it marks the beginning of our east-to-west journey through two thousand years of Parisian history.",
    },
  },
  {
    id: '02-notre-dame',
    gps: [48.85355, 2.35510],
    durationSec: { fr: 21.77, en: 26.20 },
    panKeyframes: [
      [0.0, 0.22, 0.08],
      [0.42, 0.74, 0.23],
      [0.78, 0.60, 0.17],
      [1.0, 0.30, 0.09],
    ],
    title: {
      fr: 'Cathédrale Notre-Dame de Paris',
      en: 'Notre-Dame de Paris Cathedral',
    },
    shortTitle: {
      fr: 'Notre-Dame',
      en: 'Notre-Dame',
    },
    meta: {
      fr: 'Rive gauche • Île de la Cité • 4e arr.',
      en: 'Port side • Île de la Cité • 4th arr.',
    },
    text: {
      fr: "Voici l'île de la Cité, berceau antique de Paris, dominée par la silhouette majestueuse de Notre-Dame. Édifiée à partir de 1163, ce chef-d'œuvre gothique veille sur le fleuve avec ses deux tours carrées, ses arcs-boutants aériens et sa flèche élancée, fièrement restaurée. Depuis l'eau, on admire toute la grâce de son chevet qui semble flotter tel un navire de pierre.",
      en: "Ahead rises Île de la Cité, the ancient cradle of Paris, crowned by the majestic silhouette of Notre-Dame Cathedral. Begun in 1163, this Gothic masterpiece watches over the river with its twin stone towers, delicate flying buttresses, and proudly restored spire. From the water, its sweeping apse looks like a great limestone vessel anchored in the middle of the Seine.",
    },
  },
  {
    id: '03-conciergerie-pont-neuf',
    gps: [48.85595, 2.34900],
    durationSec: { fr: 21.87, en: 25.29 },
    panKeyframes: [
      [0.0, 0.34, 0.10],
      [0.36, 0.80, 0.14],
      [0.72, 0.26, 0.06],
      [1.0, 0.04, 0.05],
    ],
    title: {
      fr: 'La Conciergerie & le Pont-Neuf',
      en: 'The Conciergerie & Pont-Neuf',
    },
    shortTitle: {
      fr: 'Conciergerie',
      en: 'Conciergerie',
    },
    meta: {
      fr: 'Pointe Ouest de la Cité • 1er arr.',
      en: 'West tip of Île de la Cité • 1st arr.',
    },
    text: {
      fr: "Sur la pointe ouest de l'île de la Cité se dressent les tours médiévales de la Conciergerie, ancien palais royal devenu prison de Marie-Antoinette sous la Révolution. Juste devant nous s'étend le Pont-Neuf : malgré son nom, c'est le plus vieux pont de Paris encore debout, inauguré par Henri IV en 1607, célèbre pour ses douze arches et ses balcons en demi-lune.",
      en: "At the western tip of Île de la Cité stand the medieval towers of the Conciergerie, a former royal palace that held Marie-Antoinette during the French Revolution. Just ahead spans the Pont-Neuf: despite its name meaning New Bridge, it is the oldest standing bridge in Paris, inaugurated by King Henry IV in 1607 and famed for its twelve stone arches and semicircular balconies.",
    },
  },
  {
    id: '04-louvre-institut',
    gps: [48.85792, 2.34110],
    durationSec: { fr: 21.81, en: 23.35 },
    panKeyframes: [
      [0.0, -0.14, 0.06],
      [0.28, -0.70, 0.10],
      [0.58, 0.08, 0.05],
      [0.82, 0.72, 0.12],
      [1.0, 0.24, 0.06],
    ],
    title: {
      fr: 'Le Louvre, Pont des Arts & Institut de France',
      en: 'The Louvre, Pont des Arts & Institut de France',
    },
    shortTitle: {
      fr: 'Louvre & Institut',
      en: 'Louvre & Institut',
    },
    meta: {
      fr: 'Rive droite & Rive gauche • 1er / 6e arr.',
      en: 'Right & Left Banks • 1st / 6th arr.',
    },
    text: {
      fr: "À tribord se déploie l'immense façade du palais du Louvre, ancienne résidence des rois de France devenue le plus grand musée du monde. Face à lui, sur la rive gauche, la coupole dorée de l'Institut de France abrite l'Académie française. Entre les deux, la passerelle piétonne du pont des Arts, premier pont métallique de Paris, offre l'une des plus belles perspectives de la capitale.",
      en: "To starboard stretches the grand facade of the Louvre Palace, once home to French monarchs and now the world's largest art museum. Opposite on the Left Bank, the domed Institut de France houses the prestigious Académie française. Linking them is the pedestrian Pont des Arts, Paris's very first iron bridge, framing one of the most celebrated architectural vistas in the capital.",
    },
  },
  {
    id: '05-orsay',
    gps: [48.85945, 2.33245],
    durationSec: { fr: 22.07, en: 24.17 },
    panKeyframes: [
      [0.0, 0.34, 0.04],
      [0.48, 0.74, 0.12],
      [0.82, 0.48, 0.08],
      [1.0, 0.04, 0.05],
    ],
    title: {
      fr: "Musée d'Orsay & Quais des Bouquinistes",
      en: "Musée d'Orsay & Bouquinistes Quays",
    },
    shortTitle: {
      fr: "Musée d'Orsay",
      en: "Musée d'Orsay",
    },
    meta: {
      fr: 'Rive gauche • Quai Anatole-France • 7e arr.',
      en: 'Left Bank • Quai Anatole-France • 7th arr.',
    },
    text: {
      fr: "Nous longeons les célèbres boîtes vertes des bouquinistes, véritables librairies à ciel ouvert inscrites au patrimoine vivant des quais. Sur la rive gauche apparaît la superbe verrière et les deux grandes horloges du musée d'Orsay. Inaugurée comme gare ferroviaire pour l'Exposition universelle de 1900, elle abrite aujourd'hui la plus riche collection impressionniste au monde.",
      en: "We glide past the iconic dark-green stalls of the bouquinistes, open-air booksellers who have lined the stone quays for centuries. On the Left Bank rises the grand Beaux-Arts facade and twin gilded clocks of the Musée d'Orsay. Built as a railway terminal for the 1900 World's Fair, it now houses the finest collection of Impressionist and Post-Impressionist masterpieces on earth.",
    },
  },
  {
    id: '06-concorde-assemblee',
    gps: [48.86220, 2.32365],
    durationSec: { fr: 20.96, en: 24.40 },
    panKeyframes: [
      [0.0, -0.10, 0.05],
      [0.34, -0.66, 0.10],
      [0.70, 0.72, 0.11],
      [1.0, 0.08, 0.06],
    ],
    title: {
      fr: 'Place de la Concorde & Assemblée Nationale',
      en: 'Place de la Concorde & National Assembly',
    },
    shortTitle: {
      fr: 'Concorde',
      en: 'Concorde',
    },
    meta: {
      fr: 'Pont de la Concorde • 7e / 8e arr.',
      en: 'Pont de la Concorde • 7th / 8th arr.',
    },
    text: {
      fr: "Le pont de la Concorde, bâti en partie avec les pierres de la Bastille démolie, relie deux lieux majeurs de la République. À droite s'ouvre la vaste place de la Concorde, où s'élève l'obélisque de Louxor vieux de trois mille trois cents ans. À gauche, le péristyle néoclassique du palais Bourbon, orné de douze colonnes corinthiennes, accueille les députés de l'Assemblée nationale.",
      en: "Pont de la Concorde, built partly from stones of the demolished Bastille fortress, links two monumental landmarks of the Republic. To the right opens vast Place de la Concorde, anchored by the 3,300-year-old Luxor Obelisk. To the left, the neoclassical colonnade of the Palais Bourbon, fronted by twelve Corinthian columns, serves as the seat of France's National Assembly.",
    },
  },
  {
    id: '07-alexandre-iii-grand-palais',
    gps: [48.86365, 2.31820],
    durationSec: { fr: 22.39, en: 25.49 },
    panKeyframes: [
      [0.0, 0.0, 0.07],
      [0.40, -0.64, 0.13],
      [0.76, 0.66, 0.14],
      [1.0, 0.14, 0.06],
    ],
    title: {
      fr: 'Pont Alexandre-III, Grand Palais & Invalides',
      en: 'Pont Alexandre III, Grand Palais & Invalides',
    },
    shortTitle: {
      fr: 'Alexandre-III',
      en: 'Alexandre III',
    },
    meta: {
      fr: 'Perspective Belle Époque • 7e / 8e arr.',
      en: 'Belle Époque Axis • 7th / 8th arr.',
    },
    text: {
      fr: "Voici sans doute le plus somptueux pont de Paris : le pont Alexandre-III, joyau Belle Époque couronné de quatre pylônes aux Pégases dorés et de candélabres Art nouveau. Il trace une perspective royale entre la nef de verre et d'acier du Grand Palais, sur la rive droite, et le dôme doré de l'hôtel des Invalides, sur la rive gauche, où repose Napoléon Bonaparte.",
      en: "Ahead gleams the most opulent bridge in Paris: Pont Alexandre III, a Belle Époque jewel crowned with four towering pylons, gilded winged horses, and ornate Art Nouveau lamps. It frames a royal axis between the sweeping glass-and-iron roof of the Grand Palais on the Right Bank and the golden dome of Les Invalides on the Left Bank, resting place of Napoleon Bonaparte.",
    },
  },
  {
    id: '08-tour-eiffel-bir-hakeim',
    gps: [48.86355, 2.30460],
    durationSec: { fr: 21.93, en: 25.15 },
    panKeyframes: [
      [0.0, -0.26, 0.04],
      [0.20, 0.08, 0.12],
      [0.58, 0.62, 0.34],
      [0.86, 0.22, 0.18],
      [1.0, 0.08, 0.12],
    ],
    title: {
      fr: "Pont de l'Alma, Tour Eiffel & Pont de Bir-Hakeim",
      en: "Pont de l'Alma, Eiffel Tower & Pont de Bir-Hakeim",
    },
    shortTitle: {
      fr: 'Tour Eiffel',
      en: 'Eiffel Tower',
    },
    meta: {
      fr: 'Final Ouest • Champ-de-Mars & Passy • 7e / 16e arr.',
      en: 'West Finale • Champ-de-Mars & Passy • 7th / 16th arr.',
    },
    text: {
      fr: "Après le pont de l'Alma et son célèbre Zouave qui mesure les crues du fleuve, la Dame de Fer s'élève enfin devant nous ! Haute de trois cent trente mètres, la tour Eiffel domine le Champ-de-Mars face aux jardins du Trocadéro. Notre croisière s'achève près des élégantes colonnades métalliques du pont de Bir-Hakeim, offrant un dernier panorama inoubliable sur Paris.",
      en: "Passing Pont de l'Alma and its famous Zouave statue that gauges the river's floods, the Iron Lady finally rises in full glory before us! Standing three hundred and thirty meters tall, the Eiffel Tower commands the Champ-de-Mars opposite the Trocadéro gardens. Our cruise concludes near the graceful iron colonnades of Pont de Bir-Hakeim, offering one last unforgettable view of Paris.",
    },
  },
];

// Chenal navigable vérifié 100 % dans l'eau OSM réelle (Île Saint-Louis → Bir-Hakeim)
const CRUISE_GPS_WAYPOINTS = [
  [48.85135, 2.36034], // Pointe Est Île Saint-Louis
  [48.85197, 2.35965], // Entrée Bras Marie
  [48.85294, 2.35685], // Pont Marie (arche navigable)
  [48.85357, 2.35507], // Pont Louis-Philippe
  [48.85418, 2.35328], // Entre Île Saint-Louis & Île de la Cité (Notre-Dame)
  [48.85492, 2.35161], // Pont d'Arcole
  [48.85590, 2.34925], // Pont Notre-Dame
  [48.85666, 2.34668], // Pont au Change (Conciergerie Tour de l'Horloge)
  [48.85714, 2.34495], // Façade Conciergerie
  [48.85755, 2.34313], // Approche Pont-Neuf
  [48.85788, 2.34132], // Pont-Neuf (arche Nord)
  [48.85829, 2.33946], // Square du Vert-Galant / Louvre
  [48.85848, 2.33753], // Pont des Arts (Louvre & Institut de France)
  [48.85887, 2.33499], // Pont du Carrousel
  [48.85943, 2.33254], // Quai du Louvre
  [48.86007, 2.33012], // Pont Royal
  [48.86076, 2.32802], // Tuileries / Quais des Bouquinistes
  [48.86149, 2.32597], // Passerelle Senghor / Musée d'Orsay
  [48.86214, 2.32385], // Quai Anatole-France
  [48.86274, 2.32171], // Approche Concorde
  [48.86340, 2.31960], // Pont de la Concorde (Concorde & Assemblée)
  [48.86381, 2.31765], // Quai d'Orsay
  [48.86374, 2.31560], // Approche Pont Alexandre-III
  [48.86369, 2.31359], // Pont Alexandre-III (Grand Palais & Invalides)
  [48.86363, 2.31125], // Pont des Invalides
  [48.86363, 2.30889], // Port des Champs-Élysées
  [48.86359, 2.30653], // Port du Gros-Caillou
  [48.86354, 2.30416], // Approche Pont de l'Alma
  [48.86353, 2.30179], // Pont de l'Alma (Zouave)
  [48.86322, 2.29886], // Coude Alma → Debilly
  [48.86249, 2.29634], // Passerelle Debilly
  [48.86148, 2.29405], // Coude Debilly → Tour Eiffel
  [48.86004, 2.29211], // Pont d'Iéna (Tour Eiffel & Trocadéro)
  [48.85872, 2.29041], // Port de Suffren
  [48.85738, 2.28885], // Approche Bir-Hakeim
  [48.85614, 2.28714], // Pont de Bir-Hakeim (arche navigable Grand Bras)
  [48.85485, 2.28538], // Final panoramique en aval de Bir-Hakeim
];

// Positions GPS des ponts traversés (abaissement doux sous les arches basses)
const CRUISE_BRIDGES_CLEARANCE = [
  { gps: [48.85294, 2.35685], low: true },  // Pont Marie
  { gps: [48.85357, 2.35507], low: true },  // Pont Louis-Philippe
  { gps: [48.85492, 2.35161], low: true },  // Pont d'Arcole
  { gps: [48.85590, 2.34925], low: true },  // Pont Notre-Dame
  { gps: [48.85666, 2.34668], low: true },  // Pont au Change
  { gps: [48.85788, 2.34132], low: false }, // Pont-Neuf
  { gps: [48.85848, 2.33753], low: false }, // Pont des Arts
  { gps: [48.85887, 2.33499], low: false }, // Pont du Carrousel
  { gps: [48.86007, 2.33012], low: false }, // Pont Royal
  { gps: [48.86149, 2.32597], low: false }, // Passerelle Senghor
  { gps: [48.86340, 2.31960], low: false }, // Pont de la Concorde
  { gps: [48.86369, 2.31359], low: false }, // Pont Alexandre-III
  { gps: [48.86363, 2.31125], low: false }, // Pont des Invalides
  { gps: [48.86353, 2.30179], low: false }, // Pont de l'Alma
  { gps: [48.86249, 2.29634], low: false }, // Passerelle Debilly
  { gps: [48.86004, 2.29211], low: false }, // Pont d'Iéna
  { gps: [48.85614, 2.28714], low: false }, // Pont de Bir-Hakeim
];

function createTeakDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9c6e44';
  ctx.fillRect(0, 0, 256, 256);

  const plankW = 16;
  for (let x = 0; x < 256; x += plankW) {
    const shade = ((x * 13) % 18) - 9;
    ctx.fillStyle = `rgb(${156 + shade}, ${108 + shade}, ${66 + Math.round(shade * 0.6)})`;
    ctx.fillRect(x + 1, 0, plankW - 2, 256);
    ctx.fillStyle = '#2b2016';
    ctx.fillRect(x, 0, 1.5, 256);
  }
  ctx.fillStyle = 'rgba(60, 35, 16, 0.12)';
  for (let i = 0; i < 180; i++) {
    const gx = (i * 37) % 256;
    const gy = (i * 71) % 256;
    ctx.fillRect(gx, gy, 2, 26);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWakeFoamTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, 'rgba(230, 245, 255, 0.0)');
  grad.addColorStop(0.14, 'rgba(235, 248, 255, 0.55)');
  grad.addColorStop(0.55, 'rgba(215, 238, 250, 0.28)');
  grad.addColorStop(1.0, 'rgba(200, 230, 245, 0.0)');

  ctx.strokeStyle = grad;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.quadraticCurveTo(86, 170, 18, 495);
  ctx.moveTo(128, 12);
  ctx.quadraticCurveTo(170, 170, 238, 495);
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.moveTo(128, 24);
  ctx.lineTo(54, 460);
  ctx.moveTo(128, 24);
  ctx.lineTo(202, 460);
  ctx.stroke();

  for (let i = 0; i < 240; i++) {
    const tNorm = (i * 19.3) % 1;
    const spread = 12 + tNorm * 92;
    const side = i % 2 === 0 ? 1 : -1;
    const x = 128 + side * (spread * (0.65 + ((i * 7) % 10) * 0.04));
    const y = 24 + tNorm * 460;
    const r = 1.5 + (1 - tNorm) * 4.2;
    ctx.fillStyle = `rgba(240, 250, 255, ${(1 - tNorm) * 0.32})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construit la proue panoramique 3D du Bateau-Mouche visible depuis le pont supérieur.
 * Géométrie statique fusionnée par matériau (~8 draw calls au total).
 */
function buildCruiseBoatMesh() {
  const root = new THREE.Group();
  root.name = 'SeineCruiseBateauMouche';

  const staticParts = new THREE.Group();
  root.add(staticParts);

  const matHullNavy = new THREE.MeshStandardMaterial({ color: 0x162840, roughness: 0.42, metalness: 0.18 });
  const matHullWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.36, metalness: 0.08 });
  const matTeak = new THREE.MeshStandardMaterial({ map: createTeakDeckTexture(), roughness: 0.62, metalness: 0.04 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xdcb466, roughness: 0.28, metalness: 0.82 });
  const matChrome = new THREE.MeshStandardMaterial({ color: 0xd9e1e8, roughness: 0.22, metalness: 0.85 });
  // Verre panoramique léger sans `transmission` (évite une 2e passe complète de rendu WebGL par frame !)
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0x8cc2dc,
    roughness: 0.12,
    metalness: 0.28,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const matSearchlight = new THREE.MeshStandardMaterial({
    color: 0xfff6dc,
    emissive: new THREE.Color(0xffdfa0),
    emissiveIntensity: 0.6,
    roughness: 0.15,
  });
  const matBeam = new THREE.MeshBasicMaterial({
    color: 0xffe8b0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const matNavRed = new THREE.MeshStandardMaterial({ color: 0xe63946, emissive: 0xd92638, emissiveIntensity: 0.9 });
  const matNavGreen = new THREE.MeshStandardMaterial({ color: 0x2ec474, emissive: 0x1ea85c, emissiveIntensity: 0.9 });

  // Coque effilée
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 13.4);
  hullShape.quadraticCurveTo(2.4, 11.4, 3.05, 6.4);
  hullShape.lineTo(3.12, -5.8);
  hullShape.lineTo(-3.12, -5.8);
  hullShape.lineTo(-3.05, 6.4);
  hullShape.quadraticCurveTo(-2.4, 11.4, 0, 13.4);

  const lowerHullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.55, bevelEnabled: false });
  lowerHullGeo.rotateX(Math.PI * 0.5);
  const lowerHull = new THREE.Mesh(lowerHullGeo, matHullNavy);
  lowerHull.position.y = 0.42;
  staticParts.add(lowerHull);

  const upperHullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.46, bevelEnabled: false });
  upperHullGeo.rotateX(Math.PI * 0.5);
  const upperHull = new THREE.Mesh(upperHullGeo, matHullWhite);
  upperHull.position.y = 0.88;
  staticParts.add(upperHull);

  const trimGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false });
  trimGeo.rotateX(Math.PI * 0.5);
  const trim = new THREE.Mesh(trimGeo, matBrass);
  trim.scale.set(1.015, 1, 1.006);
  trim.position.y = 0.91;
  staticParts.add(trim);

  const deckGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false });
  deckGeo.rotateX(Math.PI * 0.5);
  const teakDeck = new THREE.Mesh(deckGeo, matTeak);
  teakDeck.scale.set(0.93, 1, 0.97);
  teakDeck.position.y = 0.94;
  staticParts.add(teakDeck);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 9.6), matTeak);
  upperDeck.position.set(0, 1.12, 0.4);
  staticParts.add(upperDeck);

  const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.07, 0.08), matBrass);
  shieldFrame.position.set(0, 1.66, 5.25);
  staticParts.add(shieldFrame);

  const shieldGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 0.52), matGlass);
  shieldGlass.position.set(0, 1.42, 5.18);
  shieldGlass.rotation.x = -0.26;
  root.add(shieldGlass);

  for (const sx of [-2.52, -1.25, 0, 1.25, 2.52]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.56, 8), matChrome);
    post.position.set(sx, 1.4, 5.2);
    post.rotation.x = -0.22;
    staticParts.add(post);
  }

  const railPts = [
    new THREE.Vector3(-2.85, 1.46, 5.2),
    new THREE.Vector3(-2.65, 1.44, 7.6),
    new THREE.Vector3(-1.95, 1.42, 10.3),
    new THREE.Vector3(-0.85, 1.42, 12.2),
    new THREE.Vector3(0.0, 1.44, 13.05),
    new THREE.Vector3(0.85, 1.42, 12.2),
    new THREE.Vector3(1.95, 1.42, 10.3),
    new THREE.Vector3(2.65, 1.44, 7.6),
    new THREE.Vector3(2.85, 1.46, 5.2),
  ];
  const railCurve = new THREE.CatmullRomCurve3(railPts);
  const railTube = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 32, 0.035, 8, false), matBrass);
  staticParts.add(railTube);

  const midRailPts = railPts.map((p) => new THREE.Vector3(p.x, p.y - 0.24, p.z));
  const midRailTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midRailPts), 28, 0.02, 6, false),
    matChrome
  );
  staticParts.add(midRailTube);

  railPts.forEach((p) => {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.55, 6), matChrome);
    stanchion.position.set(p.x, 1.18, p.z);
    staticParts.add(stanchion);
  });

  const beamMeshes = [];
  for (const sx of [-1.45, 1.45]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 10), matBrass);
    housing.rotation.x = Math.PI * 0.5;
    housing.position.set(sx, 1.12, 10.8);
    staticParts.add(housing);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), matSearchlight);
    lens.position.set(sx, 1.12, 10.96);
    staticParts.add(lens);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 16, 14, 1, true), matBeam);
    cone.rotation.x = -Math.PI * 0.5 - 0.04;
    cone.position.set(sx, 0.88, 19.0);
    cone.visible = false;
    root.add(cone);
    beamMeshes.push(cone);
  }

  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matNavRed);
  portLight.position.set(2.72, 1.48, 6.2);
  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matNavGreen);
  stbdLight.position.set(-2.72, 1.48, 6.2);
  staticParts.add(portLight, stbdLight);

  const bowStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.05, 8), matBrass);
  bowStaff.position.set(0, 1.46, 13.15);
  bowStaff.rotation.x = 0.22;
  staticParts.add(bowStaff);

  mergeStaticGroupByMaterial(staticParts);

  const flagGroup = new THREE.Group();
  flagGroup.position.set(0, 1.88, 13.26);
  const flagColors = [0x0055a4, 0xffffff, 0xef4135];
  flagColors.forEach((col, i) => {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.26, 0.16),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
    );
    stripe.position.set(0, 0, -0.08 - i * 0.16);
    flagGroup.add(stripe);
  });
  root.add(flagGroup);

  const wakeTex = createWakeFoamTexture();
  const matWake = new THREE.MeshBasicMaterial({
    map: wakeTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const bowWakeGeo = new THREE.PlaneGeometry(14, 34);
  bowWakeGeo.rotateX(-Math.PI * 0.5);
  const bowWake = new THREE.Mesh(bowWakeGeo, matWake);
  bowWake.position.set(0, 0.05, -2.5);
  root.add(bowWake);

  root.visible = false;
  return {
    root,
    flagGroup,
    wakeTex,
    matSearchlight,
    matBeam,
    beamMeshes,
  };
}

/**
 * Évalue le panoramique cinématique (yaw, pitch) interpolé en smoothstep sur les keyframes du chapitre.
 */
function samplePanKeyframes(keyframes, localT, out) {
  const tClamped = THREE.MathUtils.clamp(localT, 0, 1);
  if (!keyframes || keyframes.length === 0) {
    out.yaw = 0;
    out.pitch = 0.05;
    return out;
  }
  if (tClamped <= keyframes[0][0]) {
    out.yaw = keyframes[0][1];
    out.pitch = keyframes[0][2];
    return out;
  }
  const last = keyframes[keyframes.length - 1];
  if (tClamped >= last[0]) {
    out.yaw = last[1];
    out.pitch = last[2];
    return out;
  }
  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (tClamped >= a[0] && tClamped <= b[0]) {
      const span = Math.max(1e-5, b[0] - a[0]);
      const raw = (tClamped - a[0]) / span;
      const s = raw * raw * (3 - 2 * raw); // smoothstep C1
      out.yaw = a[1] + (b[1] - a[1]) * s;
      out.pitch = a[2] + (b[2] - a[2]) * s;
      return out;
    }
  }
  out.yaw = last[1];
  out.pitch = last[2];
  return out;
}

// Instance audio unique au niveau module (garantit qu'il n'y a jamais 2 pistes croisière superposées)
let sharedCruiseAudio = null;
function getSharedCruiseAudio() {
  if (!sharedCruiseAudio) {
    sharedCruiseAudio = new Audio();
    sharedCruiseAudio.preload = 'auto';
  }
  return sharedCruiseAudio;
}

/**
 * Moteur musical Web Audio API autonome : Valse parisienne 3/4 romantique (102 BPM, accordéon musette doux,
 * contrebasse feutrée, arpèges guitare/Rhodes & léger clapotis de la Seine) avec ducking automatique sous la voix off.
 */
function createParisianWaltzEngine() {
  const AudioCtx = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
  let ctx = null;
  let masterGain = null;
  let musicBus = null;
  let dryGain = null;
  let delayNode = null;
  let waterSource = null;
  let waterGain = null;
  let schedulerTimer = null;
  let running = false;
  let targetGain = 0;
  let isDucked = false;
  let nextBeatTime = 0;
  let stepIndex = 0; // 48 temps = 16 mesures × 3 temps

  const BEAT_SEC = 60 / 102; // 102 BPM (valse parisienne posée)

  const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // Progression romantique 16 mesures (Am7 → Dm7 → G7 → Cmaj7 → Fmaj7 → E7 → Am)
  const MEASURES = [
    { bass: 45, chord: [60, 64, 67], mel: [69, null, 72] }, // 1. Am7
    { bass: 45, chord: [60, 64, 67], mel: [76, null, 74] }, // 2. Am7
    { bass: 50, chord: [65, 69, 72], mel: [72, 69, 65] },   // 3. Dm7
    { bass: 50, chord: [65, 69, 72], mel: [69, null, null] }, // 4. Dm7
    { bass: 43, chord: [59, 62, 65], mel: [71, null, 74] }, // 5. G7
    { bass: 48, chord: [60, 64, 67], mel: [76, 74, 72] },   // 6. Cmaj7
    { bass: 41, chord: [57, 60, 64], mel: [69, null, 72] }, // 7. Fmaj7
    { bass: 40, chord: [56, 59, 62], mel: [71, null, null] }, // 8. E7
    { bass: 45, chord: [60, 64, 67], mel: [76, null, 79] }, // 9. Am7
    { bass: 50, chord: [65, 69, 72], mel: [77, 76, 74] },   // 10. Dm7
    { bass: 43, chord: [59, 62, 65], mel: [74, null, 71] }, // 11. G7
    { bass: 48, chord: [60, 64, 67], mel: [72, null, 76] }, // 12. Cmaj7
    { bass: 41, chord: [57, 60, 64], mel: [74, 72, 69] },   // 13. Fmaj7
    { bass: 50, chord: [65, 69, 72], mel: [69, 72, 74] },   // 14. Dm7
    { bass: 40, chord: [56, 59, 62], mel: [71, 74, 76] },   // 15. E7
    { bass: 45, chord: [60, 64, 69], mel: [69, null, null] }, // 16. Am
  ];

  function ensureContext() {
    if (!AudioCtx) return false;
    if (ctx) return true;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      // Filtre maître chaleureux (évite toute brillance agressive)
      const warmLP = ctx.createBiquadFilter();
      warmLP.type = 'lowpass';
      warmLP.frequency.value = 2150;
      warmLP.Q.value = 0.55;
      warmLP.connect(masterGain);

      musicBus = ctx.createGain();
      musicBus.gain.value = 0.72;
      dryGain = ctx.createGain();
      dryGain.gain.value = 0.85;
      musicBus.connect(dryGain);
      dryGain.connect(warmLP);

      // Douce réverbération / écho de salon parisien
      delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.31;
      const delayLP = ctx.createBiquadFilter();
      delayLP.type = 'lowpass';
      delayLP.frequency.value = 1150;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.26;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.25;
      musicBus.connect(delayNode);
      delayNode.connect(delayLP);
      delayLP.connect(feedback);
      feedback.connect(delayNode);
      delayLP.connect(wetGain);
      wetGain.connect(warmLP);

      // Léger clapotis doux de la Seine (bruit filtré en boucle continue)
      const noiseLen = Math.floor(ctx.sampleRate * 3.0);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < noiseLen; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.025 * white) / 1.025;
        data[i] = lastOut * 2.8;
      }
      waterSource = ctx.createBufferSource();
      waterSource.buffer = noiseBuf;
      waterSource.loop = true;
      const waterBP = ctx.createBiquadFilter();
      waterBP.type = 'bandpass';
      waterBP.frequency.value = 390;
      waterBP.Q.value = 0.65;
      waterGain = ctx.createGain();
      waterGain.gain.value = 0.042;
      waterSource.connect(waterBP);
      waterBP.connect(waterGain);
      waterGain.connect(masterGain);
      waterSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function playBass(midi, time) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(380, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.24, time + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, time + BEAT_SEC * 1.15);
    osc.connect(lp);
    lp.connect(g);
    g.connect(musicBus);
    osc.start(time);
    osc.stop(time + BEAT_SEC * 1.25);
  }

  function playChord(notes, time, accent) {
    for (let i = 0; i < notes.length; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToHz(notes[i]), time);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1050, time);
      const tNote = time + i * 0.012; // léger arpège guitare/Rhodes
      g.gain.setValueAtTime(0.0001, tNote);
      g.gain.linearRampToValueAtTime(accent * 0.068, tNote + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0008, tNote + BEAT_SEC * 0.62);
      osc.connect(lp);
      lp.connect(g);
      g.connect(musicBus);
      osc.start(tNote);
      osc.stop(tNote + BEAT_SEC * 0.68);
    }
  }

  function playMusetteLead(midi, time, durBeats) {
    const dur = BEAT_SEC * durBeats;
    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    // Timbre accordéon musette doux (triangle + légère voix céleste désaccordée +7 cents)
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, time);
    osc2.detune.setValueAtTime(7.5, time);

    const mix2 = ctx.createGain();
    mix2.gain.value = 0.16;

    // Vibrato expressif très léger (5.1 Hz, ±4.5 cents)
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.1, time);
    lfoGain.gain.setValueAtTime(4.5, time);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.detune);
    lfoGain.connect(osc2.detune);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1280, time);
    lp.Q.value = 0.7;

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.115, time + 0.065);
    g.gain.setValueAtTime(0.10, time + Math.max(0.08, dur * 0.65));
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur * 0.96);

    osc1.connect(lp);
    osc2.connect(mix2);
    mix2.connect(lp);
    lp.connect(g);
    g.connect(musicBus);

    lfo.start(time);
    osc1.start(time);
    osc2.start(time);
    lfo.stop(time + dur + 0.04);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  function scheduleAhead() {
    if (!running || !ctx || ctx.state !== 'running') return;
    while (nextBeatTime < ctx.currentTime + 0.24) {
      const mIdx = Math.floor(stepIndex / 3) % MEASURES.length;
      const beatInBar = stepIndex % 3;
      const m = MEASURES[mIdx];

      if (beatInBar === 0) {
        playBass(m.bass, nextBeatTime);
      } else {
        playChord(m.chord, nextBeatTime, beatInBar === 1 ? 1.0 : 0.76);
      }

      const melNote = m.mel[beatInBar];
      if (melNote !== null) {
        let hold = 1;
        if (beatInBar < 2 && m.mel[beatInBar + 1] === null) {
          hold = beatInBar === 0 && m.mel[2] === null ? 2.6 : 1.75;
        }
        playMusetteLead(melNote, nextBeatTime, hold);
      }

      nextBeatTime += BEAT_SEC;
      stepIndex = (stepIndex + 1) % (MEASURES.length * 3);
    }
  }

  function start() {
    if (!ensureContext()) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!running) {
      running = true;
      nextBeatTime = ctx.currentTime + 0.08;
      if (schedulerTimer) clearInterval(schedulerTimer);
      schedulerTimer = setInterval(scheduleAhead, 110);
    }
  }

  function setLevel(gainValue, ducked = false, timeConstant = 0.45) {
    const nextDucked = Boolean(ducked);
    if (Math.abs(gainValue - targetGain) < 0.001 && isDucked === nextDucked) return;
    targetGain = gainValue;
    isDucked = nextDucked;
    if (!ctx || !masterGain) return;
    try {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(Math.max(0.0001, gainValue), now, timeConstant);
    } catch {
      // Ignore
    }
  }

  function stop() {
    running = false;
    isDucked = false;
    targetGain = 0;
    if (schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
    if (ctx && masterGain) {
      try {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.0001, now, 0.08);
      } catch {
        // Ignore
      }
    }
  }

  return {
    start,
    stop,
    setLevel,
    getState: () => ({ running, targetGain: +targetGain.toFixed(3), isDucked }),
  };
}

export function createSeineCruise({
  scene,
  camera,
  domElement,
  controller,
  lighting,
  ui,
  onSyncSunUI = () => {},
  onEnterCruise = () => {},
  onExitCruise = () => {},
}) {
  // 1. Courbe navigable 3D sur la Seine (y = 0.03 m, niveau de l'eau OSM)
  const WATER_Y = 0.03;
  const curvePts = CRUISE_GPS_WAYPOINTS.map(([lat, lon]) => {
    const p = gpsToMeters(lat, lon);
    return new THREE.Vector3(p.x, WATER_Y, p.z);
  });
  const riverCurve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.5);
  const totalCurveLen = riverCurve.getLength(); // ~6 050 m

  const bridgeWorldPts = CRUISE_BRIDGES_CLEARANCE.map((b) => {
    const p = gpsToMeters(b.gps[0], b.gps[1]);
    return { x: p.x, z: p.z, low: b.low };
  });

  // Projection exacte de chaque chapitre [uStart, uEnd] sur la courbe
  const SAMPLE_N = 450;
  const curveSamples = [];
  for (let i = 0; i <= SAMPLE_N; i++) {
    const u = i / SAMPLE_N;
    curveSamples.push({ u, pt: riverCurve.getPointAt(u) });
  }
  const chapters = CRUISE_CHAPTERS.map((ch, idx) => {
    if (idx === 0) return { ...ch, u: 0.0, uEnd: 0.12 };
    const target = gpsToMeters(ch.gps[0], ch.gps[1]);
    let bestU = idx / CRUISE_CHAPTERS.length;
    let bestD2 = Infinity;
    for (let i = 0; i < curveSamples.length; i++) {
      const s = curveSamples[i];
      const d2 = (s.pt.x - target.x) ** 2 + (s.pt.z - target.z) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestU = s.u;
      }
    }
    return { ...ch, u: bestU, uEnd: 1.0 };
  });
  for (let i = 0; i < chapters.length; i++) {
    chapters[i].uEnd = i < chapters.length - 1 ? chapters[i + 1].u : 1.0;
  }

  // 2. Bateau-Mouche 3D visible
  const boat = buildCruiseBoatMesh();
  scene.add(boat.root);

  // 3. État de la croisière
  const AUTO_PAN_RESUME_DELAY = 4.0; // secondes après relâchement manuel avant reprise douce de l'auto-pan
  const CHAPTER_BREATHING_PAD_SEC = 1.25; // courte respiration entre la fin de la voix et le chapitre suivant

  const state = {
    active: false,
    paused: false,
    speed: 1, // 1 | 2
    muted: false,
    subtitlesVisible: true,
    progress: 0, // [0..1]
    chapterIndex: -1,
    chapterAudioFinished: false,
    activeAudioDuration: 0, // durée réelle audioEl.duration si chargée, sinon fallback manifeste
    currentSpeedMps: 13.0,
    targetSpeedMps: 13.0,
    waveTime: 0,
    lookYaw: 0.18,
    lookPitch: 0.05,
    targetFov: 56,
    isDragging: false,
    manualOverride: false,
    lastManualTime: -100,
    lastPointerX: 0,
    lastPointerY: 0,
    savedCameraPos: new THREE.Vector3(),
    savedOrbitTarget: new THREE.Vector3(),
    savedFov: 55,
    savedMode: 'orbit',
    lastShadowFocusPos: new THREE.Vector3(1e9, 0, 1e9),
  };

  // 4. Moteur Audio singleton (MP3 Laurent FR / Toby EN + repli Web Speech API) + Valse parisienne
  const audioEl = getSharedCruiseAudio();
  const waltzMusic = createParisianWaltzEngine();
  let audioRequestToken = 0;

  audioEl.onloadedmetadata = () => {
    if (Number.isFinite(audioEl.duration) && audioEl.duration > 4) {
      state.activeAudioDuration = audioEl.duration;
    }
  };

  function getEffectiveChapterDuration(idx) {
    const ch = chapters[idx];
    if (!ch) return 22.0;
    const lang = getLang();
    const fallback = ch.durationSec?.[lang] || ch.durationSec?.fr || 22.0;
    const base = state.activeAudioDuration > 4 ? state.activeAudioDuration : fallback;
    return base + CHAPTER_BREATHING_PAD_SEC;
  }

  function stopNarration({ resetSrc = true } = {}) {
    audioRequestToken++;
    audioEl.onerror = null;
    audioEl.onended = null;
    try {
      audioEl.pause();
      if (resetSrc) {
        audioEl.removeAttribute('src');
        audioEl.load();
      }
    } catch {
      // Ignore
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }

  function speakFallback(text, lang, token) {
    if (token !== audioRequestToken || state.muted || !state.active) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = lang === 'en' ? 'en-US' : 'fr-FR';
      utt.rate = state.speed === 2 ? 1.25 : 1.0;
      const voices = window.speechSynthesis.getVoices() || [];
      const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
      if (match) utt.voice = match;
      window.speechSynthesis.speak(utt);
    } catch {
      // Ignore TTS errors
    }
  }

  function playChapterAudio(idx) {
    stopNarration({ resetSrc: false });
    state.activeAudioDuration = 0;
    state.chapterAudioFinished = false;
    if (idx < 0 || idx >= chapters.length) return;
    const ch = chapters[idx];
    const lang = getLang();
    state.activeAudioDuration = ch.durationSec?.[lang] || ch.durationSec?.fr || 22.0;

    if (state.muted || !state.active) return;
    const url = lang === 'en' ? `./audio/en/cruise/${ch.id}.mp3` : `./audio/laurent/cruise/${ch.id}.mp3`;
    const token = ++audioRequestToken;
    let fallbackTriggered = false;

    const triggerFallback = () => {
      if (fallbackTriggered || token !== audioRequestToken || !state.active || state.muted) return;
      fallbackTriggered = true;
      speakFallback(ch.text[lang] || ch.text.fr, lang, token);
    };

    audioEl.onended = () => {
      if (token === audioRequestToken) {
        state.chapterAudioFinished = true;
      }
    };
    audioEl.onerror = () => {
      if (token !== audioRequestToken || !audioEl.getAttribute('src')) return;
      triggerFallback();
    };
    audioEl.src = url;
    audioEl.playbackRate = state.speed === 2 ? 1.45 : 1.0;

    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        if (token !== audioRequestToken || !state.active || state.muted) return;
        if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
        triggerFallback();
      });
    }
  }

  // 5. Construction dynamique des repères de chapitres dans la barre de progression
  const chapterBtns = [];
  function buildChapterTrackUI() {
    if (!ui.cruiseChaptersTrack) return;
    ui.cruiseChaptersTrack.innerHTML = '';
    chapterBtns.length = 0;

    const lang = getLang();
    chapters.forEach((ch, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cruise-chapter-dot';
      btn.style.left = `${(ch.u * 100).toFixed(2)}%`;
      btn.dataset.chapterIndex = String(idx);
      const label = `${idx + 1}. ${ch.title[lang] || ch.title.fr}`;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = `<span class="cruise-dot-num">${idx + 1}</span><span class="cruise-dot-label">${ch.shortTitle[lang] || ch.shortTitle.fr}</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        jumpToChapter(idx);
      });
      ui.cruiseChaptersTrack.appendChild(btn);
      chapterBtns.push(btn);
    });
  }

  function syncCruiseUI() {
    if (!ui.cruiseBar) return;
    const lang = getLang();
    const idx = Math.max(0, state.chapterIndex);
    const ch = chapters[idx] || chapters[0];

    if (ui.cruiseChapterBadge) {
      ui.cruiseChapterBadge.textContent = `${idx + 1} / ${chapters.length}`;
    }
    if (ui.cruiseChapterTitle) {
      ui.cruiseChapterTitle.textContent = ch.title[lang] || ch.title.fr;
    }
    if (ui.cruiseSubtitleMeta) {
      ui.cruiseSubtitleMeta.textContent = ch.meta[lang] || ch.meta.fr;
    }
    if (ui.cruiseSubtitleText) {
      ui.cruiseSubtitleText.textContent = ch.text[lang] || ch.text.fr;
    }
    if (ui.cruiseProgressFill) {
      ui.cruiseProgressFill.style.width = `${(state.progress * 100).toFixed(2)}%`;
    }
    chapterBtns.forEach((btn, i) => {
      btn.classList.toggle('active', i === idx);
      btn.classList.toggle('passed', i < idx);
    });

    if (ui.btnCruisePlay) {
      ui.btnCruisePlay.setAttribute('aria-pressed', String(!state.paused));
      ui.btnCruisePlay.textContent = state.paused ? `▶ ${t('cruiseResume')}` : `⏸ ${t('cruisePause')}`;
    }
    if (ui.btnCruiseSpeed) {
      ui.btnCruiseSpeed.textContent = `${state.speed}×`;
      ui.btnCruiseSpeed.classList.toggle('active', state.speed > 1);
    }
    if (ui.btnCruiseMute) {
      ui.btnCruiseMute.classList.toggle('active', !state.muted);
      ui.btnCruiseMute.setAttribute('aria-pressed', String(!state.muted));
      const span = ui.btnCruiseMute.querySelector('span');
      if (span) span.textContent = state.muted ? t('cruiseMuted') : t('cruiseAudio');
    }
    if (ui.btnCruiseSubtitles) {
      ui.btnCruiseSubtitles.classList.toggle('active', state.subtitlesVisible);
      ui.btnCruiseSubtitles.setAttribute('aria-pressed', String(state.subtitlesVisible));
    }
    if (ui.cruiseSubtitleCard && state.active) {
      ui.cruiseSubtitleCard.hidden = !state.subtitlesVisible;
    }

    syncTimePresetButtons();
  }

  function syncTimePresetButtons() {
    if (!ui.cruiseTimeBtns || !lighting) return;
    const h = lighting.state.hour;
    ui.cruiseTimeBtns.forEach((btn) => {
      const presetH = parseFloat(btn.dataset.cruiseTime);
      btn.classList.toggle('active', Math.abs(h - presetH) < 0.75);
    });
  }

  function setChapter(idx, { playAudio = true } = {}) {
    if (idx === state.chapterIndex) return;
    state.chapterIndex = idx;
    syncCruiseUI();
    if (playAudio && !state.paused) {
      playChapterAudio(idx);
    } else {
      const ch = chapters[idx];
      const lang = getLang();
      state.activeAudioDuration = ch?.durationSec?.[lang] || ch?.durationSec?.fr || 22.0;
    }
  }

  function jumpToChapter(idx) {
    const clamped = THREE.MathUtils.clamp(idx, 0, chapters.length - 1);
    state.progress = chapters[clamped].u;
    state.chapterIndex = -1;
    state.manualOverride = false;
    setChapter(clamped, { playAudio: true });
    updateBoatAndCamera(0);
  }

  // 6. Contrôle souris 360° libre + zoom FOV léger + reprise douce de l'auto-pan
  function onPointerDown(e) {
    if (!state.active || e.button !== 0) return;
    state.isDragging = true;
    state.manualOverride = true;
    state.lastManualTime = state.waveTime;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
  }

  function onPointerMove(e) {
    if (!state.active || !state.isDragging) return;
    const dx = e.clientX - state.lastPointerX;
    const dy = e.clientY - state.lastPointerY;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
    state.lastManualTime = state.waveTime;

    state.lookYaw -= dx * 0.0042;
    state.lookPitch = THREE.MathUtils.clamp(state.lookPitch - dy * 0.0034, -0.38, 0.78);
  }

  function onPointerUp() {
    if (state.isDragging) {
      state.isDragging = false;
      state.lastManualTime = state.waveTime;
    }
  }

  function onWheel(e) {
    if (!state.active) return;
    state.targetFov = THREE.MathUtils.clamp(state.targetFov + Math.sign(e.deltaY) * 2.5, 38, 68);
  }

  function onDoubleClick() {
    if (!state.active) return;
    state.manualOverride = false;
    state.targetFov = 56;
  }

  function onKeyDown(e) {
    if (!state.active) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') {
      stop();
    } else if (e.key === ' ') {
      e.preventDefault();
      // À la fin de la croisière (progress >= 1), Espace ne relance jamais le chapitre 1 par surprise
      if (state.progress >= 0.998) return;
      togglePause();
    }
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: true });
  domElement.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('keydown', onKeyDown);

  // 7. Branchement des boutons du HUD Croisière (blur() systématique pour éviter tout double déclenchement Espace/Entrée)
  if (ui.btnCruise) {
    ui.btnCruise.addEventListener('click', () => {
      ui.btnCruise.blur();
      if (state.active) stop();
      else start();
    });
  }
  if (ui.btnCruisePlay) {
    ui.btnCruisePlay.addEventListener('click', () => {
      ui.btnCruisePlay.blur();
      togglePause({ allowRestartAtEnd: true });
    });
  }
  if (ui.btnCruiseSpeed) {
    ui.btnCruiseSpeed.addEventListener('click', () => {
      ui.btnCruiseSpeed.blur();
      state.speed = state.speed === 1 ? 2 : 1;
      try {
        audioEl.playbackRate = state.speed === 2 ? 1.45 : 1.0;
      } catch {
        // Ignore
      }
      syncCruiseUI();
    });
  }
  if (ui.btnCruiseMute) {
    ui.btnCruiseMute.addEventListener('click', () => {
      ui.btnCruiseMute.blur();
      state.muted = !state.muted;
      if (state.muted) {
        stopNarration();
      } else if (!state.paused && !state.chapterAudioFinished && state.progress < 0.998) {
        playChapterAudio(Math.max(0, state.chapterIndex));
      }
      syncCruiseUI();
    });
  }
  function setSubtitlesVisible(visible) {
    state.subtitlesVisible = Boolean(visible);
    if (ui.cruiseSubtitleCard && state.active) {
      ui.cruiseSubtitleCard.hidden = !state.subtitlesVisible;
    }
    if (ui.btnCruiseSubtitles) {
      ui.btnCruiseSubtitles.classList.toggle('active', state.subtitlesVisible);
      ui.btnCruiseSubtitles.setAttribute('aria-pressed', String(state.subtitlesVisible));
    }
  }

  if (ui.btnCruiseSubtitles) {
    ui.btnCruiseSubtitles.addEventListener('click', () => {
      ui.btnCruiseSubtitles.blur();
      setSubtitlesVisible(!state.subtitlesVisible);
    });
  }
  if (ui.btnCruiseSubtitleClose) {
    ui.btnCruiseSubtitleClose.addEventListener('click', () => {
      ui.btnCruiseSubtitleClose.blur();
      setSubtitlesVisible(false);
    });
  }
  if (ui.btnCruiseExit) {
    ui.btnCruiseExit.addEventListener('click', () => {
      ui.btnCruiseExit.blur();
      stop();
    });
  }
  if (ui.cruiseTimeBtns) {
    ui.cruiseTimeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.blur();
        const hour = parseFloat(btn.dataset.cruiseTime);
        if (!Number.isFinite(hour)) return;
        lighting.state.isPlaying = false;
        lighting.setTimeOfDay(hour);
        onSyncSunUI();
        syncTimePresetButtons();
      });
    });
  }
  if (ui.cruiseProgressBar) {
    ui.cruiseProgressBar.addEventListener('click', (e) => {
      const rect = ui.cruiseProgressBar.getBoundingClientRect();
      const ratio = THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 0.999);
      state.progress = ratio;
      let targetIdx = 0;
      for (let i = chapters.length - 1; i >= 0; i--) {
        if (ratio >= chapters[i].u) {
          targetIdx = i;
          break;
        }
      }
      state.manualOverride = false;
      setChapter(targetIdx, { playAudio: true });
      updateBoatAndCamera(0);
    });
  }

  onLangChange(() => {
    buildChapterTrackUI();
    if (state.active) {
      syncCruiseUI();
      if (!state.paused && !state.muted) {
        playChapterAudio(Math.max(0, state.chapterIndex));
      }
    }
  });

  // 8. Positionnement 3D du bateau & de la caméra panoramique (zéro allocation par frame)
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpCamLocal = new THREE.Vector3();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpBoatQuat = new THREE.Quaternion();
  const tmpLookQuat = new THREE.Quaternion();
  const tmpAutoPan = { yaw: 0, pitch: 0.05 };

  function computeBridgeDip(x, z) {
    let maxDip = 0;
    for (let i = 0; i < bridgeWorldPts.length; i++) {
      const b = bridgeWorldPts[i];
      const dx = x - b.x;
      const dz = z - b.z;
      const radius = b.low ? 34 : 28;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq);
        const k = 0.5 * (1 + Math.cos((d / radius) * Math.PI));
        const dip = k * (b.low ? 0.56 : 0.30);
        if (dip > maxDip) maxDip = dip;
      }
    }
    return maxDip;
  }

  function updateBoatAndCamera(dt) {
    const uClamped = THREE.MathUtils.clamp(state.progress, 0, 1);
    riverCurve.getPointAt(uClamped, tmpPos);
    riverCurve.getTangentAt(uClamped, tmpTan);

    const headingYaw = Math.atan2(tmpTan.x, tmpTan.z);
    const tW = state.waveTime;
    const bobY = Math.sin(tW * 1.45) * 0.042 + Math.sin(tW * 2.35) * 0.016;
    const roll = Math.sin(tW * 1.05) * 0.011;
    const pitch = Math.cos(tW * 1.35) * 0.005;

    boat.root.position.set(tmpPos.x, WATER_Y + bobY, tmpPos.z);
    boat.root.rotation.set(pitch, headingYaw, roll, 'YXZ');

    // Animation pavillon & sillage
    boat.flagGroup.rotation.y = Math.sin(tW * 5.2) * 0.16;
    if (!state.paused && dt > 0) {
      boat.wakeTex.offset.y -= dt * (0.65 * state.speed);
    }

    // Éclairage nocturne des projecteurs de proue
    const nf = lighting ? lighting.state.nightFactor : 0;
    boat.matSearchlight.emissiveIntensity = 0.55 + nf * 2.6;
    const beamOpacity = Math.max(0, (nf - 0.3) / 0.7) * 0.14;
    boat.matBeam.opacity = beamOpacity;
    const showBeam = beamOpacity > 0.005;
    for (let i = 0; i < boat.beamMeshes.length; i++) {
      boat.beamMeshes[i].visible = showBeam;
    }

    // Chorégraphie cinématique auto-pan (reprise douce après 4 s d'inactivité manuelle)
    if (!state.isDragging) {
      if (state.manualOverride && (state.waveTime - state.lastManualTime) >= AUTO_PAN_RESUME_DELAY) {
        state.manualOverride = false;
      }
      if (!state.manualOverride) {
        const chIdx = Math.max(0, state.chapterIndex);
        const ch = chapters[chIdx] || chapters[0];
        const chSpan = Math.max(1e-5, ch.uEnd - ch.u);
        const localT = THREE.MathUtils.clamp((uClamped - ch.u) / chSpan, 0, 1);
        samplePanKeyframes(ch.panKeyframes, localT, tmpAutoPan);

        // Normalise l'écart angulaire dans [-PI, PI] pour éviter un tour complet après un drag 360°
        let yawDiff = tmpAutoPan.yaw - state.lookYaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        const blend = dt > 0 ? (1 - Math.exp(-dt * 2.1)) : 1;
        state.lookYaw += yawDiff * blend;
        state.lookPitch = THREE.MathUtils.lerp(state.lookPitch, tmpAutoPan.pitch, blend);
      }
    }

    // Caméra sur le pont supérieur panoramique (dégagement propre sous chaque arche de pont)
    const dip = computeBridgeDip(tmpPos.x, tmpPos.z);
    const deckEyeY = 2.65 - dip;
    tmpCamLocal.set(0, deckEyeY, 1.4);
    tmpCamLocal.applyEuler(boat.root.rotation);
    camera.position.set(
      boat.root.position.x + tmpCamLocal.x,
      boat.root.position.y + tmpCamLocal.y,
      boat.root.position.z + tmpCamLocal.z
    );

    // Orientation caméra : cap du bateau + panoramique auto-pan ou regard libre 360°
    tmpEuler.set(pitch * 0.45, headingYaw + Math.PI, roll * 0.35, 'YXZ');
    tmpBoatQuat.setFromEuler(tmpEuler);
    tmpEuler.set(state.lookPitch, state.lookYaw, 0, 'YXZ');
    tmpLookQuat.setFromEuler(tmpEuler);
    camera.quaternion.copy(tmpBoatQuat).multiply(tmpLookQuat);

    // Lissage FOV
    if (Math.abs(camera.fov - state.targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, state.targetFov, Math.min(1, dt * 8 + 0.15));
      camera.updateProjectionMatrix();
    }
  }

  // 9. Démarrer / Pause / Quitter (strictement mono-instance & idempotent)
  function start(startChapterIndex = 0) {
    const clampedIdx = THREE.MathUtils.clamp(startChapterIndex, 0, chapters.length - 1);
    stopNarration({ resetSrc: false });

    if (!state.active) {
      onEnterCruise();
      state.savedCameraPos.copy(camera.position);
      state.savedOrbitTarget.copy(controller.orbit.target);
      state.savedFov = camera.fov;
      state.savedMode = controller.state.mode;
    }

    state.active = true;
    state.paused = false;
    state.manualOverride = false;
    state.targetFov = 56;
    state.progress = chapters[clampedIdx]?.u || 0;
    state.chapterIndex = -1;
    state.currentSpeedMps = 12.5 * state.speed;
    state.targetSpeedMps = 12.5 * state.speed;
    lastProgressUiPct = -1;
    state.lastShadowFocusPos.set(1e9, 0, 1e9);

    const startKf = chapters[clampedIdx]?.panKeyframes?.[0];
    state.lookYaw = startKf ? startKf[1] : 0.15;
    state.lookPitch = startKf ? startKf[2] : 0.05;

    controller.setExternalCameraControl(true);
    boat.root.visible = true;

    buildChapterTrackUI();
    // Sur très petit écran / mobile, masque le bloc texte par défaut pour dégager 85%+ de la vue 3D
    const isTinyViewport = typeof window !== 'undefined' && (window.innerWidth <= 768 || window.innerHeight <= 620);
    state.subtitlesVisible = !isTinyViewport;
    if (ui.cruiseBar) ui.cruiseBar.hidden = false;
    if (ui.cruiseSubtitleCard) ui.cruiseSubtitleCard.hidden = !state.subtitlesVisible;
    if (ui.btnCruise) {
      ui.btnCruise.classList.add('active');
      ui.btnCruise.setAttribute('aria-pressed', 'true');
    }

    setChapter(clampedIdx, { playAudio: true });
    waltzMusic.start();
    waltzMusic.setLevel(state.muted ? 0 : 0.14, !state.muted, 0.35);
    updateBoatAndCamera(0);
  }

  function togglePause({ allowRestartAtEnd = false } = {}) {
    if (!state.active) return;
    if (state.paused && state.progress >= 0.998 && !allowRestartAtEnd) return;

    state.paused = !state.paused;
    if (state.paused) {
      try {
        audioEl.pause();
      } catch {
        // Ignore
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.pause();
        } catch {
          // Ignore
        }
      }
    } else {
      if (state.progress >= 0.998) {
        state.progress = 0;
        state.chapterIndex = -1;
        state.chapterAudioFinished = false;
        state.manualOverride = false;
        setChapter(0, { playAudio: true });
      } else if (!state.muted && !state.chapterAudioFinished) {
        // Ne relance JAMAIS une piste audio déjà terminée (`audioEl.ended`) lors d'une simple reprise !
        const hasPendingAudio =
          Boolean(audioEl.getAttribute('src')) &&
          !audioEl.ended &&
          (!Number.isFinite(audioEl.duration) || audioEl.currentTime < audioEl.duration - 0.15);
        if (hasPendingAudio) {
          const p = audioEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.paused) {
          try {
            window.speechSynthesis.resume();
          } catch {
            // Ignore
          }
        }
      }
    }
    syncCruiseUI();
  }

  function stop({ restoreCamera = true } = {}) {
    const wasActive = state.active;
    state.active = false;
    state.paused = false;
    state.isDragging = false;
    state.manualOverride = false;
    stopNarration({ resetSrc: true });
    waltzMusic.stop();

    boat.root.visible = false;
    if (ui.cruiseBar) ui.cruiseBar.hidden = true;
    if (ui.cruiseSubtitleCard) ui.cruiseSubtitleCard.hidden = true;
    if (ui.btnCruise) {
      ui.btnCruise.classList.remove('active');
      ui.btnCruise.setAttribute('aria-pressed', 'false');
    }

    if (!wasActive) return;

    camera.fov = state.savedFov;
    camera.updateProjectionMatrix();
    if (restoreCamera) {
      camera.position.copy(state.savedCameraPos);
      controller.setExternalCameraControl(false, state.savedOrbitTarget);
      if (state.savedMode === 'fps') {
        controller.setMode('fps', { preservePosition: true });
      }
    } else {
      controller.setExternalCameraControl(false);
    }
    onExitCruise();
  }

  let lastProgressUiPct = -1;

  function computeTargetSpeedMps(idx) {
    const ch = chapters[idx] || chapters[0];
    const chSpan = Math.max(0.005, ch.uEnd - ch.u);
    const localT = THREE.MathUtils.clamp((state.progress - ch.u) / chSpan, 0, 1);
    const remainMeters = Math.max(0, (ch.uEnd - state.progress) * totalCurveLen);

    // Plage panoramique détendue (1× : ~10–17 m/s ; ralentissement doux au cœur du monument)
    const inHeroWindow = localT > 0.22 && localT < 0.78;
    const scenicCap = (inHeroWindow ? 14.5 : 17.5) * state.speed;
    const minGlide = 4.2 * state.speed;
    const postAudioGlide = 17.5 * state.speed;

    const audioActive =
      !state.muted &&
      !audioEl.paused &&
      !audioEl.ended &&
      Number.isFinite(audioEl.duration) &&
      audioEl.duration > 4;

    if (audioActive) {
      const rate = Math.max(0.5, audioEl.playbackRate || 1);
      const audioRemainSec = Math.max(0, (audioEl.duration - audioEl.currentTime) / rate);
      if (audioRemainSec > 0.25) {
        // Ne jamais dépasser le monument tant que le narrateur parle : glisse doucement (~4–6 m/s) si on approche de uEnd
        const desiredMps = remainMeters / (audioRemainSec + 0.9);
        return THREE.MathUtils.clamp(desiredMps, minGlide, scenicCap);
      }
      return postAudioGlide;
    }

    // Si muet ou audio non démarré : utilise la durée du chapitre en respectant le plafond panoramique
    const chDur = getEffectiveChapterDuration(idx);
    const fallbackMps = ((chSpan * totalCurveLen) / chDur) * state.speed;
    return THREE.MathUtils.clamp(fallbackMps, 10.5 * state.speed, scenicCap);
  }

  function update(dt) {
    if (!state.active) return;
    const clampedDt = Math.min(dt, 0.05);
    state.waveTime += clampedDt;

    if (!state.paused) {
      const idx = Math.max(0, state.chapterIndex);
      state.targetSpeedMps = computeTargetSpeedMps(idx);
      // Lissage exponentiel fluide de la vitesse (aucun à-coup)
      const speedBlend = 1 - Math.exp(-clampedDt * 2.4);
      state.currentSpeedMps += (state.targetSpeedMps - state.currentSpeedMps) * speedBlend;

      const du = (state.currentSpeedMps * clampedDt) / totalCurveLen;
      state.progress = Math.min(1, state.progress + du);

      // Détection du changement de chapitre
      let nextIdx = 0;
      for (let i = chapters.length - 1; i >= 0; i--) {
        if (state.progress >= chapters[i].u) {
          nextIdx = i;
          break;
        }
      }
      if (nextIdx !== state.chapterIndex) {
        lastProgressUiPct = -1;
        setChapter(nextIdx, { playAudio: true });
      } else if (ui.cruiseProgressFill) {
        const pct = Math.round(state.progress * 500) * 0.2;
        if (pct !== lastProgressUiPct) {
          lastProgressUiPct = pct;
          ui.cruiseProgressFill.style.width = `${pct.toFixed(1)}%`;
        }
      }

      if (state.progress >= 1) {
        state.progress = 1;
        state.paused = true;
        syncCruiseUI();
      }
    }

    // Ducking automatique de la valse parisienne : douce sous la voix off (0.14), ample entre les chapitres (0.42)
    if (state.paused || state.muted) {
      waltzMusic.setLevel(0.0, false, 0.12);
    } else {
      const voiceSpeaking =
        (!audioEl.paused && !audioEl.ended && Number.isFinite(audioEl.duration) && audioEl.duration > 1) ||
        (typeof window !== 'undefined' && window.speechSynthesis?.speaking);
      waltzMusic.setLevel(voiceSpeaking ? 0.14 : 0.42, Boolean(voiceSpeaking), voiceSpeaking ? 0.35 : 0.72);
    }

    updateBoatAndCamera(clampedDt);
  }

  function getTelemetry() {
    return {
      active: state.active,
      paused: state.paused,
      speedMultiplier: state.speed,
      chapterIndex: state.chapterIndex,
      progress: +state.progress.toFixed(4),
      currentSpeedMps: +state.currentSpeedMps.toFixed(2),
      targetSpeedMps: +state.targetSpeedMps.toFixed(2),
      totalCurveLen: Math.round(totalCurveLen),
      music: waltzMusic.getState(),
      chapters: chapters.map((c) => ({
        id: c.id,
        uStart: +c.u.toFixed(4),
        uEnd: +c.uEnd.toFixed(4),
        segMeters: Math.round((c.uEnd - c.u) * totalCurveLen),
      })),
    };
  }

  return {
    state,
    chapters,
    isActive: () => state.active,
    getBoatPosition: () => (state.active ? boat.root.position : null),
    getTelemetry,
    setSubtitlesVisible,
    start,
    stop,
    togglePause,
    jumpToChapter,
    update,
  };
}
