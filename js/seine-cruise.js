import * as THREE from 'three';
import { gpsToMeters } from './paris-data.js';
import { getLang, isEn, t, onLangChange } from './i18n.js';

/**
 * ============================================================================
 * CROISIÈRE BATEAU-MOUCHE 3D SUR LA SEINE — D'EST EN OUEST (ÎLE SAINT-LOUIS → BIR-HAKEIM)
 * - Courbe CatmullRomCurve3 calée 100 % sur le chenal navigable OSM de la Seine
 * - Proue & pont panoramique 3D visibles (bois teck, verre, projecteurs, pavillon, sillage)
 * - Caméra sur le pont supérieur avec tangage doux + regard libre 360° à la souris
 * - 8 chapitres audio-guidés bilingues FR (Laurent) / EN (Toby) avec repli Web Speech
 * - Barre HUD flottante glassmorphique (Lecture/Pause, 1×/2×, Jour/Coucher/Nuit, Mute, Chapitres)
 * ============================================================================
 */

export const CRUISE_CHAPTERS = [
  {
    id: '01-depart-saint-louis',
    gps: [48.85205, 2.35935],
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
    gps: [48.85420, 2.35320],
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
    gps: [48.85675, 2.34635],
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
    gps: [48.85838, 2.33850],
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
    gps: [48.86065, 2.32840],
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
    gps: [48.86295, 2.32090],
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
    gps: [48.86372, 2.31520],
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
    gps: [48.86342, 2.30260],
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

// Positions GPS des ponts traversés (pour abaisser délicatement l'œil sous les arches basses)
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
    // Joint noir de calfatage marin
    ctx.fillStyle = '#2b2016';
    ctx.fillRect(x, 0, 1.5, 256);
  }
  // Veines de bois subtiles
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

  // V d'écume lumineuse sur les deux flancs + remous central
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

  // Petits remous blancs
  for (let i = 0; i < 240; i++) {
    const t = (i * 19.3) % 1;
    const spread = 12 + t * 92;
    const side = i % 2 === 0 ? 1 : -1;
    const x = 128 + side * (spread * (0.65 + ((i * 7) % 10) * 0.04));
    const y = 24 + t * 460;
    const r = 1.5 + (1 - t) * 4.2;
    ctx.fillStyle = `rgba(240, 250, 255, ${(1 - t) * 0.32})`;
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
 * Repère local : +Z = avant (étrave), +Y = haut, eau à y = 0.02 m.
 */
function buildCruiseBoatMesh() {
  const root = new THREE.Group();
  root.name = 'SeineCruiseBateauMouche';

  const matHullNavy = new THREE.MeshStandardMaterial({ color: 0x162840, roughness: 0.42, metalness: 0.18 });
  const matHullWhite = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.36, metalness: 0.08 });
  const matTeak = new THREE.MeshStandardMaterial({ map: createTeakDeckTexture(), roughness: 0.62, metalness: 0.04 });
  const matBrass = new THREE.MeshStandardMaterial({ color: 0xdcb466, roughness: 0.28, metalness: 0.82 });
  const matChrome = new THREE.MeshStandardMaterial({ color: 0xd9e1e8, roughness: 0.22, metalness: 0.85 });
  const matGlass = new THREE.MeshPhysicalMaterial({
    color: 0x8cc2dc,
    roughness: 0.08,
    metalness: 0.1,
    transmission: 0.55,
    transparent: true,
    opacity: 0.46,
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

  // Coque effilée (extrusion symétrique de la poupe z=-6 à l'étrave z=+13.5)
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
  root.add(lowerHull);

  const upperHullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.46, bevelEnabled: false });
  upperHullGeo.rotateX(Math.PI * 0.5);
  const upperHull = new THREE.Mesh(upperHullGeo, matHullWhite);
  upperHull.position.y = 0.88;
  root.add(upperHull);

  // Liston doré ceinturant la coque
  const trimGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false });
  trimGeo.rotateX(Math.PI * 0.5);
  const trim = new THREE.Mesh(trimGeo, matBrass);
  trim.scale.set(1.015, 1, 1.006);
  trim.position.y = 0.91;
  root.add(trim);

  // Pont avant en bois de teck verni (visible sous la caméra)
  const deckGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false });
  deckGeo.rotateX(Math.PI * 0.5);
  const teakDeck = new THREE.Mesh(deckGeo, matTeak);
  teakDeck.scale.set(0.93, 1, 0.97);
  teakDeck.position.y = 0.94;
  root.add(teakDeck);

  // Pont panoramique surélevé (plancher sous nos pieds + banquette avant)
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 9.6), matTeak);
  upperDeck.position.set(0, 1.12, 0.4);
  root.add(upperDeck);

  // Pare-brise panoramique vitré légèrement incliné à l'avant du pont supérieur
  const shieldFrame = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.07, 0.08), matBrass);
  shieldFrame.position.set(0, 1.66, 5.25);
  root.add(shieldFrame);

  const shieldGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 0.52), matGlass);
  shieldGlass.position.set(0, 1.42, 5.18);
  shieldGlass.rotation.x = -0.26;
  root.add(shieldGlass);

  for (const sx of [-2.52, -1.25, 0, 1.25, 2.52]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.56, 8), matChrome);
    post.position.set(sx, 1.4, 5.2);
    post.rotation.x = -0.22;
    root.add(post);
  }

  // Main courante élégante autour de la proue (suivant la courbe de l'étrave)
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
  root.add(railTube);

  const midRailPts = railPts.map((p) => new THREE.Vector3(p.x, p.y - 0.24, p.z));
  const midRailTube = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(midRailPts), 28, 0.02, 6, false),
    matChrome
  );
  root.add(midRailTube);

  railPts.forEach((p) => {
    const stanchion = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.55, 6), matChrome);
    stanchion.position.set(p.x, 1.18, p.z);
    root.add(stanchion);
  });

  // Deux projecteurs avant emblématiques des Bateaux-Mouches + faisceaux nocturnes
  const beamMeshes = [];
  for (const sx of [-1.45, 1.45]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 10), matBrass);
    housing.rotation.x = Math.PI * 0.5;
    housing.position.set(sx, 1.12, 10.8);
    root.add(housing);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), matSearchlight);
    lens.position.set(sx, 1.12, 10.96);
    root.add(lens);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 16, 14, 1, true), matBeam);
    cone.rotation.x = -Math.PI * 0.5 - 0.04;
    cone.position.set(sx, 0.88, 19.0);
    root.add(cone);
    beamMeshes.push(cone);
  }

  // Feux de navigation bâbord (rouge, +X) et tribord (vert, -X)
  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matNavRed);
  portLight.position.set(2.72, 1.48, 6.2);
  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), matNavGreen);
  stbdLight.position.set(-2.72, 1.48, 6.2);
  root.add(portLight, stbdLight);

  // Mât de proue + petit pavillon tricolore animé
  const bowStaff = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 1.05, 8), matBrass);
  bowStaff.position.set(0, 1.46, 13.15);
  bowStaff.rotation.x = 0.22;
  root.add(bowStaff);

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

  // Sillage d'écume animé autour de la coque et à l'arrière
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
  const totalCurveLen = riverCurve.getLength(); // ~5950 m

  // Pré-calcul des positions monde des ponts pour le dégagement caméra
  const bridgeWorldPts = CRUISE_BRIDGES_CLEARANCE.map((b) => {
    const p = gpsToMeters(b.gps[0], b.gps[1]);
    return { x: p.x, z: p.z, low: b.low };
  });

  // Projection exacte de chaque chapitre sur la courbe (u dans [0, 1])
  const SAMPLE_N = 400;
  const curveSamples = [];
  for (let i = 0; i <= SAMPLE_N; i++) {
    const u = i / SAMPLE_N;
    curveSamples.push({ u, pt: riverCurve.getPointAt(u) });
  }
  const chapters = CRUISE_CHAPTERS.map((ch, idx) => {
    if (idx === 0) return { ...ch, u: 0.0 };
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
    return { ...ch, u: bestU };
  });

  // 2. Bateau-Mouche 3D visible
  const boat = buildCruiseBoatMesh();
  scene.add(boat.root);

  // 3. État de la croisière
  const state = {
    active: false,
    paused: false,
    speed: 1, // 1 | 2
    muted: false,
    progress: 0, // [0..1]
    chapterIndex: -1,
    waveTime: 0,
    userYaw: 0,
    userPitch: 0.05,
    targetFov: 56,
    isDragging: false,
    lastPointerX: 0,
    lastPointerY: 0,
    savedCameraPos: new THREE.Vector3(),
    savedOrbitTarget: new THREE.Vector3(),
    savedFov: 55,
    savedMode: 'orbit',
    lastShadowFocusPos: new THREE.Vector3(1e9, 0, 1e9),
    subtitleCollapsed: false,
  };

  // Vitesse de croisière : ~21 m/s à 1× (~280 s pour 5,95 km = ~35 s par chapitre)
  const BASE_SPEED_MPS = 21.0;

  // 4. Moteur Audio (MP3 Laurent FR / Toby EN + repli Web Speech API)
  const audioEl = new Audio();
  audioEl.preload = 'auto';
  let activeSpeechUtterance = null;
  let audioRequestToken = 0;

  function stopNarration() {
    audioRequestToken++;
    try {
      audioEl.pause();
      audioEl.currentTime = 0;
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
    activeSpeechUtterance = null;
  }

  function speakFallback(text, lang) {
    if (state.muted || !state.active) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = lang === 'en' ? 'en-US' : 'fr-FR';
      utt.rate = state.speed === 2 ? 1.15 : 1.0;
      const voices = window.speechSynthesis.getVoices() || [];
      const match = voices.find((v) => v.lang.toLowerCase().startsWith(lang));
      if (match) utt.voice = match;
      activeSpeechUtterance = utt;
      window.speechSynthesis.speak(utt);
    } catch {
      // Ignore TTS errors
    }
  }

  function playChapterAudio(idx) {
    stopNarration();
    if (state.muted || !state.active || idx < 0 || idx >= chapters.length) return;
    const ch = chapters[idx];
    const lang = getLang();
    const url = lang === 'en' ? `./audio/en/cruise/${ch.id}.mp3` : `./audio/laurent/cruise/${ch.id}.mp3`;
    const token = ++audioRequestToken;

    audioEl.src = url;
    audioEl.playbackRate = state.speed === 2 ? 1.18 : 1.0;

    const handleFallback = () => {
      if (token !== audioRequestToken || !state.active || state.muted) return;
      speakFallback(ch.text[lang] || ch.text.fr, lang);
    };

    audioEl.onerror = handleFallback;
    const p = audioEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(handleFallback);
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
        jumpToChapter(idx);
      });
      ui.cruiseChaptersTrack.appendChild(btn);
      chapterBtns.push(btn);
    });
  }

  function syncCruiseUI() {
    if (!ui.cruiseBar) return;
    const lang = getLang();
    const ch = chapters[Math.max(0, state.chapterIndex)] || chapters[0];
    const idx = Math.max(0, state.chapterIndex);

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
    }
  }

  function jumpToChapter(idx) {
    const clamped = THREE.MathUtils.clamp(idx, 0, chapters.length - 1);
    state.progress = chapters[clamped].u;
    state.chapterIndex = -1; // force l'annonce audio
    setChapter(clamped, { playAudio: true });
    updateBoatAndCamera(0);
  }

  // 6. Contrôle souris 360° libre + zoom FOV léger sur le canvas pendant la croisière
  function onPointerDown(e) {
    if (!state.active || e.button !== 0) return;
    state.isDragging = true;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;
  }

  function onPointerMove(e) {
    if (!state.active || !state.isDragging) return;
    const dx = e.clientX - state.lastPointerX;
    const dy = e.clientY - state.lastPointerY;
    state.lastPointerX = e.clientX;
    state.lastPointerY = e.clientY;

    state.userYaw -= dx * 0.0042;
    state.userPitch = THREE.MathUtils.clamp(state.userPitch - dy * 0.0034, -0.38, 0.78);
  }

  function onPointerUp() {
    state.isDragging = false;
  }

  function onWheel(e) {
    if (!state.active) return;
    state.targetFov = THREE.MathUtils.clamp(state.targetFov + Math.sign(e.deltaY) * 2.5, 38, 68);
  }

  function onDoubleClick() {
    if (!state.active) return;
    state.userYaw = 0;
    state.userPitch = 0.05;
    state.targetFov = 56;
  }

  function onKeyDown(e) {
    if (!state.active) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') {
      stop();
    } else if (e.key === ' ') {
      e.preventDefault();
      togglePause();
    }
  }

  domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: true });
  domElement.addEventListener('dblclick', onDoubleClick);
  window.addEventListener('keydown', onKeyDown);

  // 7. Branchement des boutons du HUD Croisière
  if (ui.btnCruise) {
    ui.btnCruise.addEventListener('click', () => {
      if (state.active) stop();
      else start();
    });
  }
  if (ui.btnCruisePlay) {
    ui.btnCruisePlay.addEventListener('click', () => togglePause());
  }
  if (ui.btnCruiseSpeed) {
    ui.btnCruiseSpeed.addEventListener('click', () => {
      state.speed = state.speed === 1 ? 2 : 1;
      try {
        audioEl.playbackRate = state.speed === 2 ? 1.18 : 1.0;
      } catch {
        // Ignore
      }
      syncCruiseUI();
    });
  }
  if (ui.btnCruiseMute) {
    ui.btnCruiseMute.addEventListener('click', () => {
      state.muted = !state.muted;
      if (state.muted) {
        stopNarration();
      } else if (!state.paused) {
        playChapterAudio(Math.max(0, state.chapterIndex));
      }
      syncCruiseUI();
    });
  }
  if (ui.btnCruiseExit) {
    ui.btnCruiseExit.addEventListener('click', () => stop());
  }
  if (ui.cruiseTimeBtns) {
    ui.cruiseTimeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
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

  // 8. Positionnement 3D du bateau & de la caméra panoramique
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpCamLocal = new THREE.Vector3();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpBoatQuat = new THREE.Quaternion();
  const tmpLookQuat = new THREE.Quaternion();

  function computeBridgeDip(x, z) {
    let maxDip = 0;
    for (let i = 0; i < bridgeWorldPts.length; i++) {
      const b = bridgeWorldPts[i];
      const d = Math.hypot(x - b.x, z - b.z);
      const radius = b.low ? 36 : 30;
      if (d < radius) {
        const k = 0.5 * (1 + Math.cos((d / radius) * Math.PI));
        const dip = k * (b.low ? 0.62 : 0.36);
        if (dip > maxDip) maxDip = dip;
      }
    }
    return maxDip;
  }

  function updateBoatAndCamera(dt) {
    riverCurve.getPointAt(THREE.MathUtils.clamp(state.progress, 0, 1), tmpPos);
    riverCurve.getTangentAt(THREE.MathUtils.clamp(state.progress, 0, 1), tmpTan);

    const headingYaw = Math.atan2(tmpTan.x, tmpTan.z);
    const tW = state.waveTime;
    const bobY = Math.sin(tW * 1.45) * 0.045 + Math.sin(tW * 2.35) * 0.018;
    const roll = Math.sin(tW * 1.05) * 0.012;
    const pitch = Math.cos(tW * 1.35) * 0.006;

    boat.root.position.set(tmpPos.x, WATER_Y + bobY, tmpPos.z);
    boat.root.rotation.set(pitch, headingYaw, roll, 'YXZ');

    // Animation pavillon & sillage
    boat.flagGroup.rotation.y = Math.sin(tW * 5.2) * 0.16;
    if (!state.paused) {
      boat.wakeTex.offset.y -= dt * (0.65 * state.speed);
    }

    // Éclairage nocturne des projecteurs de proue
    const nf = lighting ? lighting.state.nightFactor : 0;
    boat.matSearchlight.emissiveIntensity = 0.55 + nf * 2.6;
    const beamOpacity = Math.max(0, (nf - 0.3) / 0.7) * 0.14;
    boat.matBeam.opacity = beamOpacity;
    boat.beamMeshes.forEach((m) => {
      m.visible = beamOpacity > 0.005;
    });

    // Caméra sur le pont supérieur panoramique (dégagement propre sous chaque arche de pont)
    const dip = computeBridgeDip(tmpPos.x, tmpPos.z);
    const deckEyeY = 2.68 - dip;
    tmpCamLocal.set(0, deckEyeY, 1.4);
    tmpCamLocal.applyEuler(boat.root.rotation);
    camera.position.set(
      boat.root.position.x + tmpCamLocal.x,
      boat.root.position.y + tmpCamLocal.y,
      boat.root.position.z + tmpCamLocal.z
    );

    // Orientation caméra : cap du bateau + regard 360° libre de l'utilisateur
    // Note : en repère Three.js, la caméra regarde vers -Z, tandis que le bateau avance vers +Z -> +PI
    tmpEuler.set(pitch * 0.45, headingYaw + Math.PI, roll * 0.35, 'YXZ');
    tmpBoatQuat.setFromEuler(tmpEuler);
    tmpEuler.set(state.userPitch, state.userYaw, 0, 'YXZ');
    tmpLookQuat.setFromEuler(tmpEuler);
    camera.quaternion.copy(tmpBoatQuat).multiply(tmpLookQuat);

    // Lissage FOV
    if (Math.abs(camera.fov - state.targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, state.targetFov, Math.min(1, dt * 8 + 0.15));
      camera.updateProjectionMatrix();
    }

    // Recentrer le frustum d'ombres dynamiques tous les ~55 m le long de la Seine
    if (lighting && tmpPos.distanceTo(state.lastShadowFocusPos) > 55) {
      state.lastShadowFocusPos.copy(tmpPos);
      lighting.setFocusCenter(tmpPos);
    }
  }

  // 9. Démarrer / Pause / Quitter
  function start(startChapterIndex = 0) {
    if (state.active) return;
    onEnterCruise();

    state.savedCameraPos.copy(camera.position);
    state.savedOrbitTarget.copy(controller.orbit.target);
    state.savedFov = camera.fov;
    state.savedMode = controller.state.mode;

    state.active = true;
    state.paused = false;
    state.userYaw = 0;
    state.userPitch = 0.06;
    state.targetFov = 56;
    state.progress = chapters[startChapterIndex]?.u || 0;
    state.chapterIndex = -1;
    state.lastShadowFocusPos.set(1e9, 0, 1e9);

    controller.setExternalCameraControl(true);
    boat.root.visible = true;

    buildChapterTrackUI();
    if (ui.cruiseBar) ui.cruiseBar.hidden = false;
    if (ui.cruiseSubtitleCard) ui.cruiseSubtitleCard.hidden = false;
    if (ui.btnCruise) {
      ui.btnCruise.classList.add('active');
      ui.btnCruise.setAttribute('aria-pressed', 'true');
    }

    updateBoatAndCamera(0);
    setChapter(startChapterIndex, { playAudio: true });
  }

  function togglePause() {
    if (!state.active) return;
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
        setChapter(0, { playAudio: true });
      } else if (!state.muted) {
        const p = audioEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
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

  function stop() {
    if (!state.active) return;
    state.active = false;
    state.paused = false;
    state.isDragging = false;
    stopNarration();

    boat.root.visible = false;
    if (ui.cruiseBar) ui.cruiseBar.hidden = true;
    if (ui.cruiseSubtitleCard) ui.cruiseSubtitleCard.hidden = true;
    if (ui.btnCruise) {
      ui.btnCruise.classList.remove('active');
      ui.btnCruise.setAttribute('aria-pressed', 'false');
    }

    camera.fov = state.savedFov;
    camera.updateProjectionMatrix();
    camera.position.copy(state.savedCameraPos);
    controller.setExternalCameraControl(false, state.savedOrbitTarget);
    if (state.savedMode === 'fps') {
      controller.setMode('fps', { preservePosition: true });
    }
    onExitCruise();
  }

  function update(dt) {
    if (!state.active) return;
    const clampedDt = Math.min(dt, 0.05);
    state.waveTime += clampedDt;

    if (!state.paused) {
      const du = (BASE_SPEED_MPS * state.speed * clampedDt) / totalCurveLen;
      state.progress = Math.min(1, state.progress + du);

      // Détection du changement de chapitre
      let currentIdx = 0;
      for (let i = chapters.length - 1; i >= 0; i--) {
        if (state.progress >= chapters[i].u) {
          currentIdx = i;
          break;
        }
      }
      if (currentIdx !== state.chapterIndex) {
        setChapter(currentIdx, { playAudio: true });
      } else if (ui.cruiseProgressFill) {
        ui.cruiseProgressFill.style.width = `${(state.progress * 100).toFixed(2)}%`;
      }

      if (state.progress >= 1) {
        state.paused = true;
        syncCruiseUI();
      }
    }

    updateBoatAndCamera(clampedDt);
  }

  return {
    state,
    chapters,
    start,
    stop,
    togglePause,
    jumpToChapter,
    update,
  };
}
