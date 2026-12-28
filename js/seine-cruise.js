import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from './perf-manager.js';
import { getLang, t, onLangChange } from './i18n.js';
import { createParcours } from './seine-parcours.js?v=20261229e';

/**
 * ============================================================================
 * CROISIÈRE BATEAU-MOUCHE 3D SUR LA SEINE — D'EST EN OUEST (ÎLE SAINT-LOUIS → BIR-HAKEIM)
 * - Trajet, horaire et regards calés phrase par phrase sur la voix off : js/seine-parcours.js
 * - Caméra guidée vers ce que la voix décrit + regard libre 360° à la souris
 * - Proue & pont panoramique 3D fusionnés par matériau (faible nombre de draw calls)
 * - 8 chapitres audio-guidés bilingues FR (Laurent) / EN (Toby) avec repli Web Speech
 * ============================================================================
 */

export const CRUISE_CHAPTERS = [
  {
    id: '01-depart-saint-louis',
    durationSec: { fr: 20.18, en: 23.11 },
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
      en: 'East Departure • Marie Arm • 4th arr.',
    },
    text: {
      fr: "Bienvenue à bord de notre bateau-mouche pour cette croisière sur la Seine, au cœur de Paris ! Nous quittons l'île Saint-Louis, joyau du dix-septième siècle aux hôtels particuliers paisibles, en glissant sous les arches élégantes du pont Marie. Surnommé le pont des amoureux, il marque le début de notre voyage d'est en ouest à travers deux mille ans d'histoire parisienne.",
      en: "Welcome aboard our bateau-mouche for a scenic cruise along the Seine, right through the heart of Paris! We depart from Île Saint-Louis, a seventeenth-century gem of quiet stone mansions, gliding beneath the graceful arches of Pont Marie. Known as the lovers' bridge, it marks the beginning of our east-to-west journey through two thousand years of Parisian history.",
    },
  },
  {
    id: '02-notre-dame',
    durationSec: { fr: 21.77, en: 26.20 },
    title: {
      fr: 'Cathédrale Notre-Dame de Paris',
      en: 'Notre-Dame de Paris Cathedral',
    },
    shortTitle: {
      fr: 'Notre-Dame',
      en: 'Notre-Dame',
    },
    meta: {
      fr: 'Chevet & flanc sud • Petit Bras • Île de la Cité',
      en: 'Apse & south side • Small Arm • Île de la Cité',
    },
    text: {
      fr: "Voici l'île de la Cité, berceau antique de Paris, dominée par la silhouette majestueuse de Notre-Dame. Édifiée à partir de 1163, ce chef-d'œuvre gothique veille sur le fleuve avec ses deux tours carrées, ses arcs-boutants aériens et sa flèche élancée, fièrement restaurée. Depuis l'eau, on admire toute la grâce de son chevet qui semble flotter tel un navire de pierre.",
      en: "Ahead rises Île de la Cité, the ancient cradle of Paris, crowned by the majestic silhouette of Notre-Dame Cathedral. Begun in 1163, this Gothic masterpiece watches over the river with its twin stone towers, delicate flying buttresses, and proudly restored spire. From the water, its sweeping apse looks like a great limestone vessel anchored in the middle of the Seine.",
    },
  },
  {
    id: '03-conciergerie-pont-neuf',
    durationSec: { fr: 21.87, en: 25.29 },
    title: {
      fr: 'La Conciergerie & le Pont-Neuf',
      en: 'The Conciergerie & Pont-Neuf',
    },
    shortTitle: {
      fr: 'Conciergerie',
      en: 'Conciergerie',
    },
    meta: {
      fr: 'Grand Bras • Pointe Ouest de la Cité • 1er arr.',
      en: 'Main Arm • West tip of Île de la Cité • 1st arr.',
    },
    text: {
      fr: "Sur la pointe ouest de l'île de la Cité se dressent les tours médiévales de la Conciergerie, ancien palais royal devenu prison de Marie-Antoinette sous la Révolution. Juste devant nous s'étend le Pont-Neuf : malgré son nom, c'est le plus vieux pont de Paris encore debout, inauguré par Henri IV en 1607, célèbre pour ses douze arches et ses balcons en demi-lune.",
      en: "At the western tip of Île de la Cité stand the medieval towers of the Conciergerie, a former royal palace that held Marie-Antoinette during the French Revolution. Just ahead spans the Pont-Neuf: despite its name meaning New Bridge, it is the oldest standing bridge in Paris, inaugurated by King Henry IV in 1607 and famed for its twelve stone arches and semicircular balconies.",
    },
  },
  {
    id: '04-louvre-institut',
    durationSec: { fr: 21.81, en: 23.35 },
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
    durationSec: { fr: 22.07, en: 24.17 },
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
    durationSec: { fr: 20.96, en: 24.40 },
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
    durationSec: { fr: 22.39, en: 25.49 },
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
    durationSec: { fr: 21.93, en: 25.15 },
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

function createWakeRibbonTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  // Bande d'écume principale adoucie latéralement (alpha-feathered) pour ruban de sillage en V
  const horizGrad = ctx.createLinearGradient(0, 0, 256, 0);
  horizGrad.addColorStop(0.0, 'rgba(235, 248, 255, 0.0)');
  horizGrad.addColorStop(0.24, 'rgba(240, 250, 255, 0.36)');
  horizGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.84)');
  horizGrad.addColorStop(0.76, 'rgba(238, 249, 255, 0.34)');
  horizGrad.addColorStop(1.0, 'rgba(225, 244, 255, 0.0)');
  ctx.fillStyle = horizGrad;
  ctx.fillRect(0, 0, 256, 512);

  // Ondulations longitudinales d'écume qui bouclent parfaitement sur Y (0..512)
  for (let i = 0; i < 6; i++) {
    const xBase = 58 + i * 28;
    ctx.strokeStyle = i === 2 || i === 3 ? 'rgba(255, 255, 255, 0.58)' : 'rgba(225, 245, 255, 0.32)';
    ctx.lineWidth = i === 2 || i === 3 ? 6 : 3.5;
    ctx.beginPath();
    for (let y = 0; y <= 512; y += 16) {
      const wave = Math.sin((y / 512) * Math.PI * 4 + i * 1.1) * 10;
      if (y === 0) ctx.moveTo(xBase + wave, y);
      else ctx.lineTo(xBase + wave, y);
    }
    ctx.stroke();
  }

  // Bulles & embruns d'écume répétés de façon homogène
  for (let i = 0; i < 220; i++) {
    const tNorm = ((i * 37.7) % 1000) / 1000;
    const xJitter = ((((i * 19.3) % 100) / 100) - 0.5) * 168;
    const x = 128 + xJitter;
    const y = tNorm * 512;
    const r = 1.4 + ((i * 7) % 5) * 1.05;
    const edgeFade = Math.max(0, 1 - Math.abs(xJitter) / 96);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.22 + edgeFade * 0.45).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBowSprayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Croissant d'écume douce devant l'étrave du Bateau-Mouche
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.filter = 'blur(4px)';
  ctx.beginPath();
  ctx.moveTo(32, 210);
  ctx.quadraticCurveTo(128, 18, 224, 210);
  ctx.stroke();
  ctx.filter = 'none';

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(46, 200);
  ctx.quadraticCurveTo(128, 34, 210, 200);
  ctx.stroke();

  for (let i = 0; i < 70; i++) {
    const a = (i / 70) * Math.PI;
    const x = 128 + Math.cos(a) * (74 + ((i * 11) % 24));
    const y = 188 - Math.sin(a) * (135 + ((i * 7) % 18));
    const r = 1.6 + (i % 4) * 1.1;
    ctx.fillStyle = `rgba(245, 252, 255, ${(0.28 + (i % 3) * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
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

  for (const sx of [-1.45, 1.45]) {
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 10), matBrass);
    housing.rotation.x = Math.PI * 0.5;
    housing.position.set(sx, 1.12, 10.8);
    staticParts.add(housing);

    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), matSearchlight);
    lens.position.set(sx, 1.12, 10.96);
    staticParts.add(lens);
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

  // Guirlande d'ampoules le long du bastingage, et chapelet au ras du pont
  const matAmpoule = new THREE.MeshStandardMaterial({ color: 0xffdfae, emissive: 0xff9538, emissiveIntensity: 0.2, roughness: 0.4 });
  const guirlande = [];
  for (let i = 0; i <= 64; i++) {
    const p = railCurve.getPointAt(i / 64);
    guirlande.push(new THREE.Vector3(p.x, p.y + 0.02 - 0.09 * Math.abs(Math.sin((i / 64) * Math.PI * 8)), p.z));
  }
  for (let i = 0; i <= 22; i++) guirlande.push(new THREE.Vector3(-2.5 + (i / 22) * 5, 1.60 - 0.07 * Math.abs(Math.sin((i / 22) * Math.PI * 4)), 5.31));
  const ampoules = new THREE.InstancedMesh(new THREE.SphereGeometry(0.030, 8, 6), matAmpoule, guirlande.length);
  guirlande.forEach((p, i) => ampoules.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
  ampoules.frustumCulled = false;
  root.add(ampoules);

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

  // Sillage en V animé : 2 rubans latéraux d'écume + remous central arrière + embrun d'étrave (y = 0.08 m)
  const wakeTex = createWakeRibbonTexture();
  const matWakeRibbon = new THREE.MeshBasicMaterial({
    map: wakeTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Géométrie ruban effilé à l'avant & évasé à l'arrière avec fondu alpha naturel aux extrémités
  const makeWakeRibbonGeo = (len, wFront, wBack) => {
    const geo = new THREE.PlaneGeometry(1, len, 2, 16);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const yLocal = pos.getY(i); // +len/2 (avant) -> -len/2 (arrière)
      const tBack = (len * 0.5 - yLocal) / len; // 0 avant -> 1 arrière
      const w = wFront + (wBack - wFront) * tBack;
      pos.setX(i, pos.getX(i) * w);
      const fade = Math.sin(Math.min(1, tBack * 5.0) * Math.PI * 0.5) * Math.pow(Math.max(0, 1 - tBack), 0.75);
      colors[i * 3] = fade;
      colors[i * 3 + 1] = fade;
      colors[i * 3 + 2] = fade;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.rotateX(-Math.PI * 0.5);
    return geo;
  };

  matWakeRibbon.vertexColors = true;
  const sideRibbonGeo = makeWakeRibbonGeo(42, 1.45, 5.4);
  const portWake = new THREE.Mesh(sideRibbonGeo, matWakeRibbon);
  portWake.position.set(6.8, 0.08, -7.2);
  portWake.rotation.y = -0.26;
  root.add(portWake);

  const stbdWake = new THREE.Mesh(sideRibbonGeo, matWakeRibbon);
  stbdWake.position.set(-6.8, 0.08, -7.2);
  stbdWake.rotation.y = 0.26;
  root.add(stbdWake);

  const sternRibbonGeo = makeWakeRibbonGeo(28, 3.2, 6.2);
  const sternWake = new THREE.Mesh(sternRibbonGeo, matWakeRibbon);
  sternWake.position.set(0, 0.075, -18.5);
  root.add(sternWake);

  const bowSprayTex = createBowSprayTexture();
  const matBowSpray = new THREE.MeshBasicMaterial({
    map: bowSprayTex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bowSprayGeo = new THREE.PlaneGeometry(7.6, 6.6);
  bowSprayGeo.rotateX(-Math.PI * 0.5);
  const bowSpray = new THREE.Mesh(bowSprayGeo, matBowSpray);
  bowSpray.position.set(0, 0.095, 11.4);
  root.add(bowSpray);

  root.visible = false;
  /** Pavillon, sillage et lumières du bateau */
  function update(dt, { temps, vitesse, nuit }) {
    const file = vitesse > 0.2;
    flagGroup.rotation.y = Math.sin(temps * 5.2) * 0.16;
    if (dt > 0) wakeTex.offset.y -= dt * vitesse * 0.085;
    const speedNorm = THREE.MathUtils.clamp(vitesse / 12.5, 0, 2.2);
    matWakeRibbon.opacity = (file ? 0.58 + Math.min(0.24, speedNorm * 0.14) : 0.18) * (1 - nuit * 0.52);
    matBowSpray.opacity = (file ? 0.62 : 0.12) * (0.9 + Math.sin(temps * 4.2) * 0.1) * (1 - nuit * 0.5);
    matAmpoule.emissiveIntensity = 0.15 + nuit * 1.25 + Math.sin(temps * 2.3) * 0.08 * nuit;
    const sprayScale = 0.94 + Math.sin(temps * 3.8) * 0.05;
    bowSpray.scale.set(sprayScale, 1, 0.95 + speedNorm * 0.06);
    matSearchlight.emissiveIntensity = 0.55 + nuit * 2.6;
  }

  return { root, update };
}

// Instances audio uniques au niveau module (voix off + musique piano acoustique Erik Satie)
let sharedCruiseAudio = null;
function getSharedCruiseAudio() {
  if (!sharedCruiseAudio) {
    sharedCruiseAudio = new Audio();
    sharedCruiseAudio.preload = 'none';
    sharedCruiseAudio.loop = false;
    sharedCruiseAudio.autoplay = false;
  }
  return sharedCruiseAudio;
}

let sharedCruiseMusic = null;
function getSharedCruiseMusic() {
  if (!sharedCruiseMusic) {
    sharedCruiseMusic = new Audio('./audio/cruise-music.mp3');
    sharedCruiseMusic.loop = true;
    sharedCruiseMusic.preload = 'auto';
    sharedCruiseMusic.volume = 0;
  }
  return sharedCruiseMusic;
}

/**
 * Lecteur musical acoustique pour la Croisière Seine (Erik Satie — Gymnopédie n°1, piano de concert)
 * avec ducking automatique fluide sous la voix off de Laurent / Toby.
 */
function createCruiseMusicPlayer() {
  const el = getSharedCruiseMusic();
  let running = false;
  let targetGain = 0;
  let currentGain = 0;
  let isDucked = false;

  function start() {
    running = true;
    if (el.paused) {
      el.volume = Math.max(0, Math.min(1, currentGain));
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function setLevel(gainValue, ducked = false) {
    targetGain = Math.max(0, Math.min(1, gainValue));
    isDucked = Boolean(ducked);
    if (running && targetGain > 0.002 && el.paused) {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function tick(dt) {
    if (!running) return;
    const rate = targetGain < currentGain ? 3.8 : 1.9;
    const blend = 1 - Math.exp(-Math.min(dt, 0.05) * rate);
    currentGain += (targetGain - currentGain) * blend;
    if (Math.abs(targetGain - currentGain) < 0.002) currentGain = targetGain;

    try {
      el.volume = Math.max(0, Math.min(1, currentGain));
      if (targetGain <= 0.001 && currentGain <= 0.003 && !el.paused) {
        el.pause();
      }
    } catch {
      // Ignore
    }
  }

  function stop() {
    running = false;
    isDucked = false;
    targetGain = 0;
    currentGain = 0;
    try {
      el.pause();
      el.currentTime = 0;
      el.volume = 0;
    } catch {
      // Ignore
    }
  }

  return {
    start,
    stop,
    setLevel,
    tick,
    getState: () => ({
      running,
      targetGain: +targetGain.toFixed(3),
      currentGain: +currentGain.toFixed(3),
      isDucked,
      paused: el.paused,
      track: 'Erik Satie — Gymnopédie No. 1',
    }),
  };
}

export function createSeineCruise({
  scene,
  camera,
  renderer = null,
  domElement,
  controller,
  lighting,
  ui,
  onSyncSunUI = () => {},
  onEnterCruise = () => {},
  onExitCruise = () => {},
}) {
  // 1. Parcours et horaire (y = 0.03 m, niveau de l'eau OSM)
  const WATER_Y = 0.03;
  const parcours = createParcours(CRUISE_CHAPTERS.map((c) => c.durationSec));
  const horaires = { fr: parcours.buildTimeline('fr'), en: parcours.buildTimeline('en') };
  const horaire = () => horaires[getLang()] || horaires.fr;
  const chapters = CRUISE_CHAPTERS.map((ch) => ({ ...ch, u: 0, uEnd: 1 }));
  function syncChapterPositions() {
    const tl = horaire();
    chapters.forEach((c, i) => {
      c.u = tl.ch[i].s0 / parcours.total;
      c.uEnd = i < chapters.length - 1 ? tl.ch[i + 1].s0 / parcours.total : 1;
    });
  }
  syncChapterPositions();

  // Voile noir du passage d'un bras à l'autre, sous le pont au Double
  const voile = document.createElement('div');
  voile.style.cssText = 'position:fixed;inset:0;background:#05070c;opacity:0;pointer-events:none;z-index:1;display:none';
  domElement.after(voile);

  // 2. Bateau-Mouche 3D visible
  const boat = buildCruiseBoatMesh();
  scene.add(boat.root);

  // 3. État de la croisière
  const AUTO_PAN_RESUME_DELAY = 4.0; // secondes après relâchement manuel avant reprise douce de l'auto-pan

  const state = {
    active: false,
    paused: false,
    speed: 1, // 1 | 2
    muted: false,
    subtitlesVisible: true,
    cinemaMode: false,
    progress: 0, // [0..1], position sur le fleuve
    temps: 0, // horloge du parcours (s) : toute la position en découle
    allure: 1,
    attente: null, // null | 'en-cours' | 'passee' : la voix attend un lieu, dans un silence entre deux phrases
    demandeAudio: 0,
    heureAuto: true, // du crépuscule à la nuit
    heurePosee: null,
    chapterIndex: -1,
    chapterAudioFinished: false,
    currentSpeedMps: 10,
    waveTime: 0,
    smoothedHeadingYaw: null,
    lookYaw: 0.18,
    lookPitch: 0.05,
    targetFov: 56,
    fovLibre: false,
    isDragging: false,
    manualOverride: false,
    lastManualTime: -100,
    lastPointerX: 0,
    lastPointerY: 0,
    savedCameraPos: new THREE.Vector3(),
    savedOrbitTarget: new THREE.Vector3(),
    savedFov: 55,
    savedMode: 'orbit',
    savedSunHour: null,
    savedSunPlaying: false,
    lastShadowFocusPos: new THREE.Vector3(1e9, 0, 1e9),
  };

  // 4. Moteur Audio singleton (MP3 Laurent FR / Toby EN + repli Web Speech API) + Piano acoustique Satie
  const audioEl = getSharedCruiseAudio();
  const musicEl = getSharedCruiseMusic();
  const waltzMusic = createCruiseMusicPlayer();
  const playedChapters = new Set();
  let audioRequestToken = 0;

  // Coupe-circuit matériel natif : rend physiquement impossible toute lecture audio croisière
  // quand la croisière est inactive, en pause ou muette (bloque aussi Media Session / reprise navigateur).
  const enforceInactiveSilence = (el, stripSrcWhenInactive = true) => {
    if (!state.active || state.paused || state.muted) {
      try {
        el.muted = true;
        el.pause();
        if (!state.active && stripSrcWhenInactive && el.getAttribute('src')) {
          el.removeAttribute('src');
          el.load();
        }
      } catch {
        // Ignore
      }
    }
  };
  audioEl.addEventListener('play', () => enforceInactiveSilence(audioEl, true));
  audioEl.addEventListener('playing', () => enforceInactiveSilence(audioEl, true));
  musicEl.addEventListener('play', () => enforceInactiveSilence(musicEl, false));
  musicEl.addEventListener('playing', () => enforceInactiveSilence(musicEl, false));

  function stopNarration({ resetSrc = true } = {}) {
    audioRequestToken++;
    audioEl.onerror = null;
    audioEl.onended = null;
    try {
      audioEl.muted = true;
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
    if (token !== audioRequestToken || !state.active || state.paused || state.muted) return;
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

  function playChapterAudio(idx, { force = false, from = 0 } = {}) {
    // Verrou strict : impossible de lancer une voix off si la croisière est inactive, en pause, muette, ou chapitre déjà joué
    if (!state.active || state.paused || state.muted || idx < 0 || idx >= chapters.length) return;
    if (!force && playedChapters.has(idx)) return;

    stopNarration({ resetSrc: false });
    playedChapters.add(idx);
    state.chapterAudioFinished = false;
    state.demandeAudio = state.waveTime;

    const ch = chapters[idx];
    const lang = getLang();

    const url = lang === 'en' ? `./audio/en/cruise/${ch.id}.mp3` : `./audio/laurent/cruise/${ch.id}.mp3`;
    const token = ++audioRequestToken;
    let fallbackTriggered = false;

    const triggerFallback = () => {
      if (fallbackTriggered || token !== audioRequestToken || !state.active || state.paused || state.muted) return;
      fallbackTriggered = true;
      speakFallback(ch.text[lang] || ch.text.fr, lang, token);
    };

    audioEl.onended = () => {
      if (token === audioRequestToken) {
        state.chapterAudioFinished = true;
      }
    };
    audioEl.onerror = () => {
      if (token !== audioRequestToken || !state.active || !audioEl.getAttribute('src')) return;
      triggerFallback();
    };
    const lancer = () => {
      audioEl.muted = false;
      audioEl.playbackRate = state.speed === 2 ? 1.45 : 1.0;
      const p = audioEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          // Si stop() / pause() / mute() / changement de chapitre a eu lieu pendant le chargement, coupe immédiatement
          if (token !== audioRequestToken || !state.active || state.paused || state.muted) {
            audioEl.muted = true;
            audioEl.pause();
          }
        }).catch((err) => {
          if (token !== audioRequestToken || !state.active || state.paused || state.muted) return;
          if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
          triggerFallback();
        });
      }
    };

    if (from < 0.05) {
      audioEl.src = url;
      lancer();
      return;
    }
    // Reprise en cours de phrase : fichier chargé en entier, car certains serveurs locaux ne savent pas en lire un morceau
    audioEl.removeAttribute('src');
    fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((blob) => {
      if (token !== audioRequestToken || !state.active || state.paused || state.muted) return;
      const local = URL.createObjectURL(blob);
      audioEl.addEventListener('loadedmetadata', () => {
        URL.revokeObjectURL(local);
        if (token === audioRequestToken) audioEl.currentTime = voixIci() ?? from;
      }, { once: true });
      audioEl.src = local;
      lancer();
    }).catch(() => {
      if (token === audioRequestToken) triggerFallback();
    });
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
    if (ui.btnCruiseCinema) {
      ui.btnCruiseCinema.classList.toggle('active', state.cinemaMode);
      ui.btnCruiseCinema.setAttribute('aria-pressed', String(state.cinemaMode));
      ui.btnCruiseCinema.title = t('cruiseCinema');
      ui.btnCruiseCinema.setAttribute('aria-label', t('cruiseCinema'));
    }
    if (ui.btnCruisePhoto) {
      ui.btnCruisePhoto.title = t('cruisePhoto');
      ui.btnCruisePhoto.setAttribute('aria-label', t('cruisePhoto'));
    }
    if (ui.btnCruiseCinemaPhoto) {
      ui.btnCruiseCinemaPhoto.title = t('cruisePhoto');
      ui.btnCruiseCinemaPhoto.setAttribute('aria-label', t('cruisePhoto'));
    }
    if (ui.cruiseCinemaPill) {
      ui.cruiseCinemaPill.hidden = !(state.active && state.cinemaMode);
    }

    syncTimePresetButtons();
  }

  function syncTimePresetButtons() {
    if (!ui.cruiseTimeBtns || !lighting) return;
    const h = lighting.state.hour;
    ui.cruiseTimeBtns.forEach((btn) => {
      const presetH = parseFloat(btn.dataset.cruiseTime);
      btn.classList.toggle('active', Number.isNaN(presetH) ? state.heureAuto : !state.heureAuto && Math.abs(h - presetH) < 0.4);
    });
  }

  function setChapter(idx, { playAudio = true, forceAudio = false } = {}) {
    if (idx === state.chapterIndex) return;
    state.chapterIndex = idx;
    syncCruiseUI();
    if (playAudio && state.active && !state.paused) {
      playChapterAudio(idx, { force: forceAudio });
    }
  }

  /** Instant de la voix (s dans l'enregistrement) à l'heure du parcours ; null pendant une respiration musicale */
  function voixIci() {
    const c = horaire().ch[Math.max(0, state.chapterIndex)];
    let v = state.temps - c.T0;
    if (c.hold && v > c.hold.t) v = Math.max(c.hold.t, v - c.hold.duree);
    return v >= 0 && v < c.voix - 0.4 ? v : null;
  }

  /** Place le bateau à l'instant T et lance la voix au bon endroit */
  function allerA(T, { forceAudio = true } = {}) {
    const tl = horaire();
    state.temps = THREE.MathUtils.clamp(T, 0, tl.Tfin - 0.5);
    let idx = tl.ch.length - 1;
    while (idx > 0 && state.temps < tl.ch[idx].T0 - 1e-6) idx--;
    const c = tl.ch[idx];
    const v = state.temps - c.T0;
    state.attente = c.hold && v >= c.hold.t ? (v < c.hold.t + c.hold.duree ? 'en-cours' : 'passee') : null;
    state.progress = tl.posAt(state.temps) / parcours.total;
    state.chapterIndex = idx;
    state.manualOverride = false;
    state.smoothedHeadingYaw = null;
    lastProgressUiPct = -1;
    playedChapters.delete(idx);
    state.chapterAudioFinished = false;
    stopNarration({ resetSrc: false });
    syncCruiseUI();
    const from = voixIci();
    if (from === null) state.chapterAudioFinished = true;
    else if (state.attente !== 'en-cours') playChapterAudio(idx, { force: forceAudio, from });
    updateBoatAndCamera(0);
  }

  function jumpToChapter(idx, { userInitiated = true } = {}) {
    if (!state.active) return;
    const clamped = THREE.MathUtils.clamp(idx, 0, chapters.length - 1);
    void userInitiated;
    allerA(horaire().ch[clamped].T0);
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
    state.fovLibre = true;
    state.targetFov = THREE.MathUtils.clamp(state.targetFov + Math.sign(e.deltaY) * 2.5, 38, 68);
  }

  function onDoubleClick() {
    if (!state.active) return;
    state.manualOverride = false;
    state.fovLibre = false;
    state.targetFov = 56;
  }

  function onKeyDown(e) {
    if (!state.active) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') {
      if (state.cinemaMode) {
        setCinemaMode(false);
      } else {
        stop();
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      // À la fin de la croisière (progress >= 1), Espace ne relance jamais le chapitre 1 par surprise
      if (arrivee()) return;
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
      if (!state.active) return;
      state.muted = !state.muted;
      musicEl.muted = state.muted;
      if (state.muted) {
        stopNarration();
      } else if (!state.paused && !state.chapterAudioFinished && !arrivee()) {
        reprendreVoix();
      }
      syncCruiseUI();
    });
  }
  function reprendreVoix() {
    const from = voixIci();
    if (from !== null && state.attente !== 'en-cours') playChapterAudio(Math.max(0, state.chapterIndex), { force: true, from });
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
  function setCinemaMode(enabled) {
    const next = Boolean(enabled) && state.active;
    state.cinemaMode = next;
    document.body.classList.toggle('cruise-cinema-mode', next);
    if (ui.cruiseCinemaPill) {
      ui.cruiseCinemaPill.hidden = !next;
    }
    if (ui.btnCruiseCinema) {
      ui.btnCruiseCinema.classList.toggle('active', next);
      ui.btnCruiseCinema.setAttribute('aria-pressed', String(next));
    }
  }

  let photoToastTimer = null;
  function capturePostcard() {
    if (!state.active) return false;
    const lang = getLang();
    const idx = Math.max(0, state.chapterIndex);
    const ch = chapters[idx] || chapters[0];
    const chTitle = ch?.title?.[lang] || ch?.title?.fr || 'Croisière sur la Seine';
    const chSlug = ch?.id || 'seine';

    // Flash obturateur 180 ms
    if (ui.cruiseShutterFlash) {
      ui.cruiseShutterFlash.classList.add('flashing');
      requestAnimationFrame(() => {
        setTimeout(() => {
          ui.cruiseShutterFlash?.classList.remove('flashing');
        }, 30);
      });
    }

    // Toast discret de confirmation
    if (ui.cruisePhotoToast) {
      ui.cruisePhotoToast.textContent = t('cruisePhotoSaved');
      ui.cruisePhotoToast.hidden = false;
      if (photoToastTimer) clearTimeout(photoToastTimer);
      photoToastTimer = setTimeout(() => {
        if (ui.cruisePhotoToast) ui.cruisePhotoToast.hidden = true;
      }, 2400);
    }

    try {
      if (renderer && typeof renderer.render === 'function') {
        renderer.render(scene, camera);
      }
      const srcCanvas = renderer?.domElement || domElement;
      const w = srcCanvas?.width || window.innerWidth || 1280;
      const h = srcCanvas?.height || window.innerHeight || 720;
      const offscreen = document.createElement('canvas');
      offscreen.width = w;
      offscreen.height = h;
      const ctx = offscreen.getContext('2d');
      if (!ctx || !srcCanvas) return false;

      ctx.drawImage(srcCanvas, 0, 0, w, h);

      // Filigrane élégant en bas à droite : « Paris 3D • <Titre du chapitre> »
      const watermark = `Paris 3D • ${chTitle}`;
      const fontSize = Math.max(14, Math.round(h * 0.022));
      ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif`;
      const textW = ctx.measureText(watermark).width;
      const padX = Math.round(fontSize * 0.9);
      const padY = Math.round(fontSize * 0.5);
      const boxW = textW + padX * 2;
      const boxH = fontSize + padY * 2;
      const margin = Math.max(18, Math.round(w * 0.02));
      const bx = w - boxW - margin;
      const by = h - boxH - margin;
      const r = Math.round(boxH * 0.5);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx + r, by);
      ctx.arcTo(bx + boxW, by, bx + boxW, by + boxH, r);
      ctx.arcTo(bx + boxW, by + boxH, bx, by + boxH, r);
      ctx.arcTo(bx, by + boxH, bx, by, r);
      ctx.arcTo(bx, by, bx + boxW, by, r);
      ctx.closePath();
      ctx.fillStyle = 'rgba(10, 14, 24, 0.58)';
      ctx.fill();
      ctx.lineWidth = Math.max(1, fontSize * 0.07);
      ctx.strokeStyle = 'rgba(229, 185, 108, 0.55)';
      ctx.stroke();

      ctx.fillStyle = 'rgba(248, 240, 224, 0.94)';
      ctx.textBaseline = 'middle';
      ctx.fillText(watermark, bx + padX, by + boxH * 0.5 + 1);
      ctx.restore();

      const dataUrl = offscreen.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `paris-3d-croisiere-${chSlug}.png`;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    } catch {
      return false;
    }
  }

  if (ui.btnCruiseCinema) {
    ui.btnCruiseCinema.addEventListener('click', () => {
      ui.btnCruiseCinema.blur();
      setCinemaMode(!state.cinemaMode);
    });
  }
  if (ui.btnCruiseCinemaExit) {
    ui.btnCruiseCinemaExit.addEventListener('click', () => {
      ui.btnCruiseCinemaExit.blur();
      setCinemaMode(false);
    });
  }
  if (ui.btnCruisePhoto) {
    ui.btnCruisePhoto.addEventListener('click', () => {
      ui.btnCruisePhoto.blur();
      capturePostcard();
    });
  }
  if (ui.btnCruiseCinemaPhoto) {
    ui.btnCruiseCinemaPhoto.addEventListener('click', () => {
      ui.btnCruiseCinemaPhoto.blur();
      capturePostcard();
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
        state.heureAuto = btn.dataset.cruiseTime === 'auto';
        if (state.heureAuto) {
          lighting.state.isPlaying = false;
          suivreHeure(true);
          syncTimePresetButtons();
          return;
        }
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
      if (!state.active) return;
      const rect = ui.cruiseProgressBar.getBoundingClientRect();
      const ratio = THREE.MathUtils.clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 0.999);
      allerA(horaire().timeAt(ratio * parcours.total));
    });
  }

  onLangChange(() => {
    syncChapterPositions();
    buildChapterTrackUI();
    if (state.active) {
      // On reste au même endroit du fleuve ; la voix reprend dans l'autre langue, à ce qu'elle dit de ce lieu
      const enPause = state.paused;
      if (!arrivee()) allerA(horaire().timeAt(state.progress * parcours.total));
      if (enPause) stopNarration();
      syncCruiseUI();
    }
  });

  /** Voyage terminé (le bateau finit si lentement que la distance ne suffit pas à le dire) */
  function arrivee() {
    return state.temps >= horaire().Tfin - 0.05;
  }

  // 8. Positionnement 3D du bateau & de la caméra panoramique (zéro allocation par frame)
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpTan2 = new THREE.Vector3();
  const tmpTan3 = new THREE.Vector3();
  const tmpCamLocal = new THREE.Vector3();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpBoatQuat = new THREE.Quaternion();
  const tmpLookQuat = new THREE.Quaternion();
  const regard = { yaw: 0, pitch: 0.05, fov: 56 };
  let derniereS = 0;

  function updateBoatAndCamera(dt) {
    const tl = horaire();
    const s = THREE.MathUtils.clamp(state.progress, 0, 1) * parcours.total;
    // Passage d'un bras à l'autre (dans le noir) ou saut de chapitre : on repart sans inertie
    const saut = dt <= 0 || (s >= parcours.coupe) !== (derniereS >= parcours.coupe);
    derniereS = s;
    parcours.pointAt(s, tmpPos);
    // Cap anticipé et lissé : virages doux d'un vrai Bateau-Mouche
    parcours.tangentAt(s, tmpTan);
    parcours.tangentAt(parcours.ahead(s, 14), tmpTan2);
    parcours.tangentAt(parcours.ahead(s, 28), tmpTan3);
    tmpTan.addScaledVector(tmpTan2, 0.85).addScaledVector(tmpTan3, 0.55).normalize();

    const targetHeadingYaw = Math.atan2(tmpTan.x, tmpTan.z);
    let vire = 0;
    if (saut || state.smoothedHeadingYaw === null) {
      state.smoothedHeadingYaw = targetHeadingYaw;
    } else {
      const hDiff = ecartAngle(targetHeadingYaw - state.smoothedHeadingYaw);
      state.smoothedHeadingYaw += hDiff * (1 - Math.exp(-dt * 2.6));
      vire = THREE.MathUtils.clamp(hDiff, -0.4, 0.4);
    }
    const headingYaw = state.smoothedHeadingYaw;
    const tW = state.waveTime;
    const bobY = Math.sin(tW * 1.45) * 0.042 + Math.sin(tW * 2.35) * 0.016;
    const roll = Math.sin(tW * 1.05) * 0.011 + vire * 0.05;
    const pitch = Math.cos(tW * 1.35) * 0.005;

    boat.root.position.set(tmpPos.x, WATER_Y + bobY, tmpPos.z);
    boat.root.rotation.set(pitch, headingYaw, roll, 'YXZ');

    const nf = lighting ? lighting.state.nightFactor : 0;
    boat.update(dt, { temps: tW, vitesse: state.paused ? 0 : state.currentSpeedMps, nuit: nf });

    const deckEyeY = 2.65;
    tmpCamLocal.set(0, deckEyeY, 1.4);
    tmpCamLocal.applyEuler(boat.root.rotation);
    camera.position.copy(boat.root.position).add(tmpCamLocal);

    // Regard guidé par la voix (reprise douce après 4 s sans toucher la souris)
    if (!state.isDragging) {
      if (state.manualOverride && (state.waveTime - state.lastManualTime) >= AUTO_PAN_RESUME_DELAY) {
        state.manualOverride = false;
      }
      if (!state.manualOverride) {
        parcours.lookAt(tl, state.temps, s, camera.position, regard);
        const yawDiff = ecartAngle(regard.yaw - headingYaw - state.lookYaw);
        const blend = saut ? 1 : (1 - Math.exp(-dt * 3.0));
        state.lookYaw += yawDiff * blend;
        state.lookPitch = THREE.MathUtils.lerp(state.lookPitch, regard.pitch, blend);
        if (!state.fovLibre) state.targetFov = regard.fov;
      }
    }

    // Orientation caméra : cap du bateau + regard
    tmpEuler.set(pitch * 0.45, headingYaw + Math.PI, roll * 0.35, 'YXZ');
    tmpBoatQuat.setFromEuler(tmpEuler);
    tmpEuler.set(state.lookPitch, state.lookYaw, 0, 'YXZ');
    tmpLookQuat.setFromEuler(tmpEuler);
    camera.quaternion.copy(tmpBoatQuat).multiply(tmpLookQuat);

    if (Math.abs(camera.fov - state.targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, state.targetFov, saut ? 1 : Math.min(1, dt * 2.5));
      camera.updateProjectionMatrix();
    }

    const noir = parcours.fondu(tl, state.temps);
    voile.style.display = noir > 0 ? 'block' : 'none';
    voile.style.opacity = noir.toFixed(3);
  }

  function ecartAngle(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  /** Du crépuscule (20h10) à la nuit (22h) au fil du trajet, tant qu'aucune autre heure n'est choisie */
  function suivreHeure(force = false) {
    if (!lighting || !state.heureAuto) return;
    if (!force && state.heurePosee !== null && Math.abs(lighting.state.hour - state.heurePosee) > 0.004) {
      state.heureAuto = false; // l'heure a été réglée à la main
      syncTimePresetButtons();
      return;
    }
    const h = Math.min(22, 20.15 + 1.85 * (1 - Math.exp(-(state.temps / horaire().Tfin) * 3.2)) / (1 - Math.exp(-3.2)));
    if (force || state.heurePosee === null || Math.abs(h - state.heurePosee) >= 0.02) {
      state.heurePosee = h;
      lighting.setTimeOfDay(h);
      onSyncSunUI();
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
      if (lighting) {
        state.savedSunHour = lighting.state.hour;
        state.savedSunPlaying = Boolean(lighting.state.isPlaying);
        lighting.state.isPlaying = false;
        state.heureAuto = true; // départ au crépuscule, arrivée de nuit
      }
    }

    state.active = true;
    state.paused = false;
    state.manualOverride = false;
    playedChapters.clear();
    state.chapterAudioFinished = false;
    state.targetFov = 56;
    state.fovLibre = false;
    state.temps = horaire().ch[clampedIdx].T0;
    state.progress = chapters[clampedIdx].u;
    state.attente = null;
    state.allure = state.speed;
    state.chapterIndex = -1;
    state.currentSpeedMps = 10;
    state.smoothedHeadingYaw = null;
    lastProgressUiPct = -1;
    state.lastShadowFocusPos.set(1e9, 0, 1e9);
    suivreHeure(true);

    controller.setExternalCameraControl(true);
    boat.root.visible = true;

    buildChapterTrackUI();
    // Sur mobile (portrait ou paysage), masque le bloc texte par défaut pour dégager 80%+ de la vue 3D
    const isTinyViewport = typeof window !== 'undefined' && (window.innerWidth <= 960 || window.innerHeight <= 520);
    state.subtitlesVisible = !isTinyViewport;
    if (ui.cruiseBar) ui.cruiseBar.hidden = false;
    if (ui.cruiseSubtitleCard) ui.cruiseSubtitleCard.hidden = !state.subtitlesVisible;
    if (ui.btnCruise) {
      ui.btnCruise.classList.add('active');
      ui.btnCruise.setAttribute('aria-pressed', 'true');
    }

    setChapter(clampedIdx, { playAudio: true });
    musicEl.muted = false;
    waltzMusic.start();
    waltzMusic.setLevel(state.muted ? 0 : 0.13, !state.muted);
    updateBoatAndCamera(0);
  }

  function togglePause({ allowRestartAtEnd = false } = {}) {
    if (!state.active) return;
    if (state.paused && arrivee() && !allowRestartAtEnd) return;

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
      if (arrivee()) {
        playedChapters.clear();
        allerA(0);
      } else if (!state.muted && !state.chapterAudioFinished && state.attente !== 'en-cours') {
        // Ne relance JAMAIS une piste audio déjà terminée (`audioEl.ended`) lors d'une simple reprise !
        const hasPendingAudio =
          Boolean(audioEl.getAttribute('src')) &&
          !audioEl.ended &&
          audioEl.currentTime > 0 &&
          (!Number.isFinite(audioEl.duration) || audioEl.currentTime < audioEl.duration - 0.15);
        if (hasPendingAudio) {
          audioEl.muted = false;
          const p = audioEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (!audioEl.getAttribute('src')) {
          reprendreVoix();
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
    if (!state.paused && !state.muted) {
      musicEl.muted = false;
    }
    syncCruiseUI();
  }

  function stop({ restoreCamera = true } = {}) {
    const wasActive = state.active;
    state.active = false;
    state.paused = false;
    state.isDragging = false;
    state.manualOverride = false;
    setCinemaMode(false);
    stopNarration({ resetSrc: true });
    waltzMusic.stop();
    musicEl.muted = true;

    // Empêche Windows / Chrome Media Session de relancer l'audio croisière après l'arrêt
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.setActionHandler('play', null);
      } catch {
        // Ignore
      }
    }

    boat.root.visible = false;
    voile.style.display = 'none';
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
    if (lighting && state.savedSunHour !== null) {
      lighting.setTimeOfDay(state.savedSunHour);
      lighting.state.isPlaying = state.savedSunPlaying;
      onSyncSunUI();
      state.savedSunHour = null;
      state.savedSunPlaying = false;
    }
    onExitCruise();
  }

  let lastProgressUiPct = -1;

  /** Avance l'horloge du parcours : elle suit la voix à la phrase près, et file seule pendant la musique */
  function avancerTemps(dt) {
    const tl = horaire();
    const c = tl.ch[Math.max(0, state.chapterIndex)];
    const v = state.temps - c.T0;

    // La voix attend, dans un silence entre deux phrases, que l'on arrive au lieu suivant
    if (c.hold) {
      if (!state.attente && (v >= c.hold.t + 0.6 || audioEl.currentTime >= c.hold.t) && v >= c.hold.t - 1.5) {
        state.attente = 'en-cours';
        state.temps = Math.max(state.temps, c.T0 + c.hold.t);
        audioEl.pause();
      } else if (state.attente === 'en-cours' && v >= c.hold.t + c.hold.duree) {
        state.attente = 'passee';
        if (!state.muted) {
          if (audioEl.getAttribute('src') && !audioEl.ended && Math.abs(audioEl.currentTime - c.hold.t) < 1) {
            audioEl.muted = false;
            audioEl.play()?.catch?.(() => {});
          } else {
            playChapterAudio(state.chapterIndex, { force: true, from: c.hold.t });
          }
        }
      }
    }

    const enVoix = !state.muted && !state.chapterAudioFinished && state.attente !== 'en-cours' && state.temps < c.fin;
    const voulu = state.speed === 2 ? (enVoix ? 1.45 : 2) : 1;
    state.allure += (voulu - state.allure) * (1 - Math.exp(-dt * 2));
    let pas = dt * state.allure;

    if (enVoix && audioEl.getAttribute('src') && !audioEl.error) {
      const joue = !audioEl.paused && !audioEl.ended && audioEl.currentTime > 0;
      const cible = c.T0 + audioEl.currentTime + (state.attente === 'passee' ? c.hold.duree : 0);
      if (joue) {
        // Petit écart rattrapé en douceur, sans à-coup ni marche arrière
        pas = Math.max(0, pas + THREE.MathUtils.clamp(cible - state.temps, -1, 4) * Math.min(1, dt * 1.6));
      } else if (state.waveTime - state.demandeAudio < 4) {
        pas *= state.temps - cible < 0.3 ? 1 : 0.15; // l'enregistrement se charge : on l'attend un instant
      }
    }
    state.temps = Math.min(tl.Tfin, state.temps + pas);
    return tl;
  }

  function update(dt) {
    if (!state.active) return;
    const clampedDt = Math.min(dt, 0.25);
    state.waveTime += clampedDt;

    if (!state.paused) {
      const avant = state.progress * parcours.total;
      const tl = avancerTemps(clampedDt);
      const s = tl.posAt(state.temps);
      if (clampedDt > 0) state.currentSpeedMps = (s - avant) / clampedDt;
      state.progress = s / parcours.total;
      suivreHeure();

      const suivant = state.chapterIndex + 1;
      if (suivant < tl.ch.length && state.temps >= tl.ch[suivant].T0) {
        lastProgressUiPct = -1;
        state.attente = null;
        setChapter(suivant, { playAudio: true });
      } else if (ui.cruiseProgressFill) {
        const pct = Math.round(state.progress * 500) * 0.2;
        if (pct !== lastProgressUiPct) {
          lastProgressUiPct = pct;
          ui.cruiseProgressFill.style.width = `${pct.toFixed(1)}%`;
        }
      }

      if (state.temps >= tl.Tfin) {
        state.progress = 1;
        state.paused = true;
        syncCruiseUI();
      }
    }

    // Ducking automatique du piano acoustique (Satie) : doux sous la voix off (0.13), ample entre les chapitres (0.46)
    if (state.paused || state.muted) {
      waltzMusic.setLevel(0.0, false);
    } else {
      const voiceSpeaking =
        (!audioEl.paused && !audioEl.ended && Number.isFinite(audioEl.duration) && audioEl.duration > 1) ||
        (typeof window !== 'undefined' && window.speechSynthesis?.speaking);
      waltzMusic.setLevel(voiceSpeaking ? 0.13 : 0.46, Boolean(voiceSpeaking));
    }
    waltzMusic.tick(clampedDt);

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
      temps: +state.temps.toFixed(2),
      attente: state.attente,
      totalCurveLen: Math.round(parcours.total),
      music: waltzMusic.getState(),
      chapters: chapters.map((c) => ({
        id: c.id,
        uStart: +c.u.toFixed(4),
        uEnd: +c.uEnd.toFixed(4),
        segMeters: Math.round((c.uEnd - c.u) * parcours.total),
      })),
    };
  }

  return {
    state,
    chapters,
    isActive: () => state.active,
    getBoatPosition: () => (state.active ? boat.root.position : null),
    getTelemetry,
    _debugGetAudioElements: () => ({ narration: audioEl, music: musicEl }),
    setSubtitlesVisible,
    setCinemaMode,
    capturePostcard,
    start,
    stop,
    togglePause,
    jumpToChapter,
    allerA,
    horaire,
    update,
  };
}
