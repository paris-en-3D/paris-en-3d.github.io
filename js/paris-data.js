import * as THREE from 'three';
import { reliefParc } from './parcs-relief.js';

/**
 * ============================================================================
 * DONNÉES GÉOGRAPHIQUES DE PARIS À L'ÉCHELLE RÉELLE 1:1 (1 unité = 1 mètre)
 * Origine (0, 0, 0) : Église Saint-Eustache (48.8634° N, 2.3450° E)
 * Axes : +X = Est | -X = Ouest | +Z = Sud | -Z = Nord | +Y = Altitude (m)
 * ============================================================================
 */

export const ORIGIN_GPS = { lat: 48.8634, lon: 2.3450 };
const METERS_PER_DEG_LON = 73150;
const METERS_PER_DEG_LAT = 111195;

export function gpsToMeters(lat, lon) {
  return {
    x: Math.round((lon - ORIGIN_GPS.lon) * METERS_PER_DEG_LON),
    z: Math.round(-(lat - ORIGIN_GPS.lat) * METERS_PER_DEG_LAT),
  };
}

/**
 * Relief doux parisien (Butte Montmartre, Montagne Sainte-Geneviève, Étoile)
 * Garantit 0 m exactement autour de Saint-Eustache, de la Seine et de la Tour Eiffel.
 */
export function getCityElevation(x, z) {
  // Zones strictement plates à y = 0 pour les monuments détaillés et le lit de la Seine
  const dEustache = Math.hypot(x, z);
  if (dEustache < 320) return 0;

  const dEiffel = Math.hypot(x - (-3694), z - 556);
  if (dEiffel < 550) return 0;

  const dGarnier = Math.hypot(x - (-980), z - (-956));
  if (dGarnier < 260) return 0;

  // Atténuation douce près de la Seine pour que les quais restent plats
  const dSeine = distanceToPolyline(x, z, SEINE_POINTS);
  const seineFlatFactor = THREE.MathUtils.smoothstep(dSeine, 120, 320);

  // 1. Butte Montmartre (-139, -2591) : plateau sommital (+90 m, Sacré-Cœur & Place du Tertre) + versant Sud pour Square Louise-Michel
  const mx = x + 139;
  const mz = z + 2591;
  const southFactor = 1.0 + 0.45 * THREE.MathUtils.smoothstep(mz, 56, 260);
  const dMontmartre = Math.hypot((mx + 22) * 0.88, (mz + 2) * southFactor);
  const rMontmartreEff = Math.max(0, dMontmartre - 64);
  const hButte = 90 * Math.exp(-Math.pow(rMontmartreEff / 430, 1.55));
  // La place du Tertre est plate, un peu sous le parvis du Sacré-Cœur
  const dTertre = Math.hypot(x + 307, z + 2571);
  const hMontmartre = THREE.MathUtils.lerp(86.6, hButte, THREE.MathUtils.smoothstep(dTertre, 24, 62));

  // 2. Montagne Sainte-Geneviève (+102, +1913) : plateau sommital nivelé (+26 m sur rayon 98 m pour la Place du Panthéon)
  const dGenevieve = Math.hypot(x - 102, z - 1913);
  const rGenevieveEff = Math.max(0, dGenevieve - 98);
  const hGenevieve = 26 * Math.exp(-(rGenevieveEff * rGenevieveEff) / (2 * 320 ** 2));

  // 3. Butte de l'Étoile (-3658, -1156) : plateau nivelé +18m sur rayon 142m pour le Rond-Point & Hôtels des Maréchaux
  const dEtoile = Math.hypot(x + 3658, z + 1156);
  const rEtoileEff = Math.max(0, dEtoile - 142);
  const hEtoile = 18 * Math.exp(-(rEtoileEff * rEtoileEff) / (2 * 340 ** 2));

  // 4. Colline de Chaillot / Trocadéro (-4110, +160) : +22m hors esplanade immédiate
  const dChaillotSq = (x + 4140) ** 2 + (z - 110) ** 2;
  const hChaillot = 20 * Math.exp(-dChaillotSq / (2 * 300 ** 2));

  const raw = hMontmartre + hGenevieve + hEtoile + hChaillot;
  // Atténuation douce aux abords de Saint-Eustache, Tour Eiffel & Palais Garnier
  const eustacheFactor = THREE.MathUtils.smoothstep(dEustache, 320, 620);
  const eiffelFactor = THREE.MathUtils.smoothstep(dEiffel, 550, 920);
  const garnierFactor = THREE.MathUtils.smoothstep(dGarnier, 260, 480);

  return raw * seineFlatFactor * eustacheFactor * eiffelFactor * garnierFactor;
}

/** Altitude du sol : relief de la ville, plus celui des parcs accidentés (Buttes-Chaumont, Père-Lachaise…). */
export function getParisElevation(x, z) {
  return getCityElevation(x, z) + reliefParc(x, z);
}

/**
 * Polyline GPS convertie en mètres du vrai méandre de la Seine traversant Paris
 * D'Est-Sud-Est (Bercy) à Ouest-Sud-Ouest (Boulogne)
 */
const SEINE_GPS = [
  [48.8360, 2.3820], // Bercy / Tolbiac
  [48.8425, 2.3715], // Pont d'Austerlitz
  [48.8504, 2.3598], // Sully / Île Saint-Louis
  [48.8530, 2.3502], // Île de la Cité / Notre-Dame (Bras Marie & Petit Bras)
  [48.8572, 2.3412], // Pont Neuf
  [48.8588, 2.3340], // Pont des Arts / Louvre
  [48.8615, 2.3220], // Pont Royal / Solférino
  [48.8634, 2.3185], // Pont de la Concorde
  [48.8638, 2.3135], // Pont Alexandre-III
  [48.8635, 2.3018], // Pont de l'Alma
  [48.86266, 2.29737], // Passerelle Debilly (amorce de la courbe)
  [48.86151, 2.29507], // Quai Branly Est / Amont Pont d'Iéna (lx = +270, lz = -220)
  [48.85982, 2.29241], // Pont d'Iéna (axe exact Tour Eiffel <-> Trocadéro, lx = 0, lz = -220)
  [48.85814, 2.28976], // Port de Suffren / Aval Pont d'Iéna (lx = -270, lz = -220)
  [48.85667, 2.28793], // Approche Île aux Cygnes
  [48.85440, 2.28640], // Pont de Bir-Hakeim / Passy
  [48.8495, 2.2800], // Grenelle / Allée des Cygnes
  [48.8415, 2.2660], // Garigliano / Sortie Paris
];

export const SEINE_POINTS = SEINE_GPS.map(([lat, lon]) => gpsToMeters(lat, lon));

export function distanceToPolyline(x, z, pts) {
  let minSq = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i].x;
    const az = pts[i].z;
    const bx = pts[i + 1].x;
    const bz = pts[i + 1].z;
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const dSq = (x - px) ** 2 + (z - pz) ** 2;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

/**
 * Grands ponts sur la Seine (le Pont d'Iéna est modélisé en haute fidélité dans tour-eiffel.js)
 */
export const BRIDGES = [
  { name: 'Pont d\'Austerlitz',  lat: 48.8453, lon: 2.3652, width: 22, span: 158 },
  { name: 'Pont Sully',          lat: 48.8505, lon: 2.3586, width: 20, span: 285 },
  { name: 'Pont Neuf',           lat: 48.8571, lon: 2.3414, width: 21, span: 265 },
  { name: 'Pont des Arts',       lat: 48.8584, lon: 2.3375, width: 11, span: 156, pedestrian: true },
  { name: 'Pont de la Concorde', lat: 48.8634, lon: 2.3196, width: 25, span: 156 },
  { name: 'Pont Alexandre-III',  lat: 48.8639, lon: 2.3136, width: 40, span: 162, ornate: true },
  { name: 'Pont de l\'Alma',     lat: 48.8633, lon: 2.3017, width: 24, span: 152 },
  { name: 'Pont de Bir-Hakeim',  lat: 48.8556, lon: 2.2872, width: 24, span: 168, twoLevel: true },
];

/**
 * Les 63 Monuments & Lieux Emblématiques de Paris à l'échelle 1:1
 * - 7 monuments complets (status: 'detailed') : visite audio-guidée & architecture haute fidélité
 * - 56 monuments découverte (status: 'discovery') : silhouette 3D cliquable + fiche écrite & photos
 */
const RAW_MONUMENTS = [
  // ==========================================================================
  // 7 MONUMENTS COMPLETS (VISITE AUDIO-GUIDÉE & EXPLORATION HAUTE FIDÉLITÉ)
  // ==========================================================================
  {
    id: 'saint-eustache',
    name: 'Église Saint-Eustache',
    shortName: 'Saint-Eustache',
    district: '1er arr. • Quartier des Halles',
    era: '1532 – 1788 • Gothique & Renaissance',
    status: 'detailed',
    lat: 48.8634,
    lon: 2.3450,
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-92, 33, 42),
    defaultTarget: new THREE.Vector3(-10, 16, 0),
    orbit360Config: { center: new THREE.Vector3(-2, 16, 0), rx: 94, rz: 74, baseHeight: 36, duration: 30, startAngle: Math.PI * 0.82 },
    shadowRadius: 115,
    exclusionRadius: 210,
    summary:
      "Chef-d'œuvre monumental du cœur de Paris mêlant structure gothique flamboyant (33,5 m sous voûte) et décor Renaissance, complété au XVIIIe siècle par une façade classique asymétrique.",
  },
  {
    id: 'tour-eiffel',
    name: 'La Tour Eiffel',
    shortName: 'Tour Eiffel',
    district: '7e arr. • Champ-de-Mars',
    era: '1887 – 1889 • Fer puddlé (330 m)',
    status: 'detailed',
    lat: 48.8584,
    lon: 2.2945,
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-3995, 92, 220),
    defaultTarget: new THREE.Vector3(-3693.6, 138, 573),
    orbit360Config: { center: new THREE.Vector3(-3693.6, 135, 573), rx: 285, rz: 285, baseHeight: 165, duration: 34, startAngle: -Math.PI * 0.65 },
    shadowRadius: 270,
    exclusionRadius: 560,
    summary:
      "Érigée par Gustave Eiffel pour l'Exposition universelle de 1889, la Dame de Fer culmine à 330 mètres de hauteur au bout du Champ-de-Mars face au Pont d'Iéna et au Trocadéro.",
  },
  {
    id: 'arc-de-triomphe',
    name: 'Arc de Triomphe de l\'Étoile',
    shortName: 'Arc de Triomphe',
    district: '8e arr. • Place Charles-de-Gaulle',
    era: '1806 – 1836 • Chalgrin & Rude',
    status: 'detailed',
    lat: 48.8738,
    lon: 2.2950,
    groundY: 18,
    defaultCameraPos: new THREE.Vector3(-3552, 52, -1106),
    defaultTarget: new THREE.Vector3(-3658, 41, -1156),
    orbit360Config: { center: new THREE.Vector3(-3658, 42, -1156), rx: 118, rz: 118, baseHeight: 58, duration: 32, startAngle: 0.44 },
    shadowRadius: 165,
    exclusionRadius: 148,
    summary:
      "Monument emblématique haut de 50 mètres érigé par Jean Chalgrin au sommet des Champs-Élysées, abritant la Flamme du Soldat inconnu et offrant depuis sa terrasse panoramique une vue à 360° sur les douze avenues de l'Étoile.",
  },
  {
    id: 'palais-garnier',
    name: 'Palais Garnier (Opéra)',
    shortName: 'Palais Garnier',
    district: '9e arr. • Place de l’Opéra',
    era: '1861 – 1875 • Second Empire (Charles Garnier)',
    status: 'detailed',
    lat: 48.8720,
    lon: 2.3316,
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-902, 34, -772),
    defaultTarget: new THREE.Vector3(-976, 22, -938),
    orbit360Config: { center: new THREE.Vector3(-980, 26, -952), rx: 142, rz: 148, baseHeight: 54, duration: 32, startAngle: 1.18 },
    shadowRadius: 165,
    exclusionRadius: 175,
    summary:
      "Chef-d'œuvre éclectique de Charles Garnier, couronné d'une grande coupole de cuivre patiné vert-de-gris et de groupes sculptés dorés au cœur des Grands Boulevards.",
  },
  {
    id: 'notre-dame',
    name: 'Cathédrale Notre-Dame de Paris',
    shortName: 'Notre-Dame',
    district: '4e arr. • Île de la Cité',
    era: '1163 – 1345 & 2024 • Gothique & Viollet-le-Duc',
    status: 'detailed',
    lat: 48.8530,
    lon: 2.3499,
    worldPos: { x: 359, z: 1159 },
    groundY: 0.04,
    defaultCameraPos: new THREE.Vector3(244, 34, 1086),
    defaultTarget: new THREE.Vector3(356, 26, 1156),
    orbit360Config: { center: new THREE.Vector3(359, 28, 1159), rx: 148, rz: 132, baseHeight: 58, duration: 34, startAngle: Math.PI * 0.88 },
    shadowRadius: 165,
    exclusionRadius: 165,
    summary:
      "Chef-d'œuvre gothique posé sur l'Île de la Cité et rouvert en décembre 2024 : façade aux trois portails sculptés, tours de 69 m, trois grandes rosaces du XIIIe siècle, arcs-boutants du chœur et flèche de Viollet-le-Duc à 96 m.",
  },
  {
    id: 'sacre-coeur',
    name: 'Basilique du Sacré-Cœur de Montmartre',
    shortName: 'Sacré-Cœur',
    district: '18e arr. • Butte Montmartre',
    era: '1875 – 1914 • Romano-byzantin (Paul Abadie)',
    status: 'detailed',
    lat: 48.8867,
    lon: 2.3431,
    groundY: 90,
    defaultCameraPos: new THREE.Vector3(-74, 126, -2431),
    defaultTarget: new THREE.Vector3(-144, 122, -2598),
    orbit360Config: { center: new THREE.Vector3(-144, 124, -2601), rx: 148, rz: 158, baseHeight: 156, duration: 34, startAngle: 0.92 },
    shadowRadius: 175,
    exclusionRadius: 155,
    summary:
      "Perchée à 130 m d'altitude au sommet de la butte Montmartre, sa silhouette en travertin blanc de Château-Landon couronnée de cinq dômes ovoïdes (83 m) et du campanile de la Savoyarde (84 m) surplombe le square Louise-Michel, le funiculaire et la place du Tertre.",
  },
  {
    id: 'pantheon',
    name: 'Le Panthéon',
    shortName: 'Le Panthéon',
    district: '5e arr. • Montagne Sainte-Geneviève',
    era: '1758 – 1790 • Néoclassicisme (Soufflot)',
    status: 'detailed',
    lat: 48.8462,
    lon: 2.3464,
    groundY: 26,
    defaultCameraPos: new THREE.Vector3(-41, 62, 1894),
    defaultTarget: new THREE.Vector3(80, 60, 1913),
    orbit360Config: { center: new THREE.Vector3(84, 54, 1914), rx: 142, rz: 138, baseHeight: 82, duration: 34, startAngle: 2.62 },
    shadowRadius: 175,
    exclusionRadius: 145,
    summary:
      "Nécropole laïque des grands personnages de la République juchée sur la Montagne Sainte-Geneviève : péristyle corinthien à 22 colonnes, fronton de David d'Angers, dôme à 32 colonnes de 83 m, intérieur visitable avec Pendule de Foucault animé, Place du Panthéon & Saint-Étienne-du-Mont.",
  },

  // ==========================================================================
  // 32 MONUMENTS DÉCOUVERTE (SILHOUETTE 3D CLIQUABLE • FICHE ÉCRITE & PHOTOS)
  // ==========================================================================
  {
    id: 'sainte-chapelle',
    name: 'La Sainte-Chapelle',
    shortName: 'Sainte-Chapelle',
    district: '1er arr. • Île de la Cité',
    era: '1242 – 1248 • Gothique rayonnant',
    status: 'discovery',
    lat: 48.8554,
    lon: 2.3450,
    worldPos: { x: 1.7, z: 890.9 },
    groundY: 0.04,
    pinHeight: 82,
    hitRadius: 34,
    defaultCameraOffset: [-84, 52, 72],
    defaultTargetY: 30,
    shadowRadius: 130,
    exclusionRadius: 0,
    summary:
      "Joyau absolu du gothique rayonnant édifié en moins de sept ans à la demande de Louis IX (Saint Louis) pour abriter les reliques de la Passion, dont la Couronne d'épines. Sa chapelle haute dissout littéralement la pierre en un reliquaire de lumière composé de 15 verrières hautes de 15 mètres et d'une grande rose occidentale.",
    anecdote:
      "Près des deux tiers de ses 1 113 scènes bibliques en vitrail sont d'origine (XIIIe siècle) ! Sa flèche élancée en bois de cèdre recouverte de plomb, reconstruite au XIXe siècle, culmine à 75 mètres au cœur du Palais de la Cité.",
  },
  {
    id: 'invalides',
    name: 'Hôtel national des Invalides & Dôme',
    shortName: 'Les Invalides',
    district: '7e arr. • Esplanade des Invalides',
    era: '1671 – 1706 • Grand Siècle (Bruant & Hardouin-Mansart)',
    status: 'discovery',
    lat: 48.8550,
    lon: 2.3125,
    groundY: 0,
    pinHeight: 112,
    hitRadius: 72,
    defaultCameraOffset: [-72, 44, 178],
    defaultTargetY: 42,
    shadowRadius: 210,
    exclusionRadius: 0,
    summary:
      "Vaste complexe architectural du Grand Siècle commandé par Louis XIV pour accueillir les soldats invalides de ses armées. Prolongé au nord par la grande esplanade arborée jusqu'au pont Alexandre-III, l'ensemble réunit la cour d'Honneur, le musée de l'Armée et la monumentale église du Dôme dessinée par Jules Hardouin-Mansart.",
    anecdote:
      "Culminant à 107 mètres, le Dôme des Invalides fut doré pour la première fois sous Louis XIV puis redoré en 1989 avec 12,65 kg de feuilles d'or pur ! Sous sa coupole repose, depuis 1861, le cercueil en quartzite rouge de Napoléon Ier.",
  },
  {
    id: 'petit-palais',
    name: 'Le Petit Palais',
    shortName: 'Petit Palais',
    district: '8e arr. • Avenue Winston-Churchill',
    era: '1897 – 1900 • Beaux-Arts (Charles Girault)',
    status: 'discovery',
    lat: 48.8660,
    lon: 2.3146,
    worldPos: { x: -2163, z: -252 },
    groundY: 0,
    pinHeight: 46,
    hitRadius: 52,
    defaultCameraOffset: [-118, 42, 92],
    defaultTargetY: 18,
    shadowRadius: 150,
    exclusionRadius: 0,
    summary:
      "Joyau architectural bâti par Charles Girault pour l'Exposition universelle de 1900 face au Grand Palais, devenu le musée des Beaux-Arts de la Ville de Paris. Derrière sa grande façade rythmée par une colonnade ionique et un porche surmonté d'un dôme se cache un havre inattendu : un péristyle semi-circulaire entourant un jardin intérieur aux bassins de mosaïques.",
    anecdote:
      "Son plan en trapèze exploite la lumière naturelle grâce à de larges verrières zénithales et des baies ouvertes sur le jardin exotique central. Sa grille d'entrée monumentale en fer forgé et feuilles d'or est l'une des plus photographiées de Paris.",
  },
  {
    id: 'conciergerie',
    name: 'La Conciergerie',
    shortName: 'La Conciergerie',
    district: '1er arr. • Quai de l’Horloge',
    era: 'XIVe siècle • Palais médiéval de la Cité',
    status: 'discovery',
    lat: 48.8560,
    lon: 2.3455,
    worldPos: { x: 36, z: 799 },
    groundY: 0.04,
    pinHeight: 46,
    hitRadius: 48,
    defaultCameraOffset: [-108, 38, -118],
    defaultTargetY: 18,
    shadowRadius: 130,
    exclusionRadius: 0,
    summary:
      "Spectaculaire vestige médiéval de l'ancien Palais de la Cité — résidence des rois de France du Xe au XIVe siècle — reconnaissable sur les quais de la Seine à ses tours rondes à toits en poivrière (César, d'Argent et Bonbec) et à sa tour carrée de l'Horloge. Transformée en tribunal révolutionnaire et en prison sous la Terreur, elle a conservé la gigantesque salle gothique des Gens d'Armes.",
    anecdote:
      "La reine Marie-Antoinette y vécut ses derniers mois avant d'être conduite place de la Concorde en 1793. À l'angle nord-est, la tour de l'Horloge porte depuis 1371 la toute première horloge publique installée à Paris.",
  },
  {
    id: 'palais-luxembourg',
    name: 'Le Palais du Luxembourg (Sénat)',
    shortName: 'Palais du Luxembourg',
    district: '6e arr. • Jardin du Luxembourg',
    era: '1615 – 1631 • Salomon de Brosse',
    status: 'discovery',
    lat: 48.8483,
    lon: 2.3372,
    worldPos: { x: -578, z: 1778 },
    pinHeight: 38,
    hitRadius: 58,
    defaultCameraOffset: [68, 46, 235],
    defaultTargetY: 16,
    shadowRadius: 180,
    exclusionRadius: 0,
    summary:
      "Édifié pour la reine Marie de Médicis en souvenir du palais Pitti de sa Florence natale, ce palais de pierre à bossages rustiques et pavillons d'angle abrite aujourd'hui le Sénat français. Sa façade méridionale domine l'immense perspective géométrique des parterres fleuris, des terrasses à balustrades et du Grand Bassin octogonal du jardin du Luxembourg.",
    anecdote:
      "Marie de Médicis fit aussi creuser l'aqueduc Médicis long de 13 km depuis Rungis pour alimenter la fontaine Médicis et les bassins du parc, où les enfants poussent encore des voiliers en bois depuis la fin du XIXe siècle.",
  },
  {
    id: 'pont-alexandre-iii',
    name: 'Le Pont Alexandre-III',
    shortName: 'Pont Alexandre-III',
    district: '7e / 8e arr. • Axe Invalides – Grand Palais',
    era: '1896 – 1900 • Beaux-Arts & Acier moulé',
    status: 'discovery',
    lat: 48.8639,
    lon: 2.3136,
    groundY: 0,
    pinHeight: 28,
    hitRadius: 58,
    defaultCameraOffset: [-138, 38, 28],
    defaultTargetY: 10,
    shadowRadius: 150,
    exclusionRadius: 0,
    summary:
      "Inauguré pour l'Exposition universelle de 1900 afin de symboliser l'alliance franco-russe, le pont Alexandre-III est le pont métallique le plus somptueusement ornementé de Paris. Son arche unique surbaissée de 107 mètres de portée préserve intacte la perspective royale entre le Grand Palais et le Dôme doré des Invalides.",
    anecdote:
      "Quatre pylônes monumentaux de 17 mètres encadrent ses rives, chacun surmonté d'une Renommée dorée retenant un Pégase ailé, tandis que 32 candélabres Art nouveau en bronze bordent son tablier large de 40 mètres.",
  },
  {
    id: 'place-concorde',
    name: 'Obélisque de Louxor & Place de la Concorde',
    shortName: 'Place de la Concorde',
    district: '8e arr. • Axe Historique',
    era: '1755 – 1836 • Gabriel, Hittorff & Ramsès II',
    status: 'discovery',
    lat: 48.8656,
    lon: 2.3212,
    worldPos: { x: -1741, z: -245 },
    groundY: 0,
    pinHeight: 44,
    hitRadius: 72,
    defaultCameraOffset: [-124, 44, 138],
    defaultTargetY: 18,
    shadowRadius: 190,
    exclusionRadius: 0,
    summary:
      "Plus vaste place de Paris (8,6 hectares) conçue par Ange-Jacques Gabriel entre le jardin des Tuileries et les Champs-Élysées. En son centre s'élève depuis 1836 le plus ancien monument de la capitale : l'obélisque en granit rose de Louxor, haut de 23 mètres et vieux de 3 300 ans, entouré des deux fontaines monumentales de Hittorff et des colonnades de l'Hôtel de la Marine et de l'Hôtel de Crillon.",
    anecdote:
      "Offert par l'Égypte à la France en 1830, le monolithe de 227 tonnes servit jadis d'aiguille à un cadran solaire géant tracé au sol en chiffres romains — son pyramidion doré fut ajouté en 1998 pour lui rendre son éclat antique.",
  },
  {
    id: 'palais-royal',
    name: 'Palais-Royal & Colonnes de Buren',
    shortName: 'Palais-Royal',
    district: '1er arr. • Cour d’Honneur & Jardin',
    era: '1633 – 1986 • Richelieu, Victor Louis & Daniel Buren',
    status: 'discovery',
    lat: 48.86359,
    lon: 2.33706,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 58,
    defaultCameraOffset: [-62, 46, 66],
    defaultTargetY: 6,
    shadowRadius: 170,
    exclusionRadius: 0,
    summary:
      "Ancien palais du cardinal de Richelieu légué à la Couronne, où grandit le jeune Louis XIV, puis haut lieu d'effervescence littéraire et politique à la veille de la Révolution. Son jardin paisible, entièrement ceinturé de galeries classiques à arcades uniformes, communique au sud avec la cour d'Honneur où dialoguent patrimoine et art contemporain.",
    anecdote:
      "Installée en 1986 dans la cour d'Honneur, l'œuvre « Les Deux Plateaux » de Daniel Buren aligne 260 colonnes octogonales tronquées en marbre blanc et noir de Carrare à des hauteurs différentes, devenues l'un des décors les plus ludiques de Paris.",
  },
  {
    id: 'bourse-commerce',
    name: 'La Bourse de Commerce',
    shortName: 'Bourse de Commerce',
    district: '1er arr. • Quartier des Halles',
    era: '1763 – 1889 & 2021 • Rotonde & Tadao Ando',
    status: 'discovery',
    lat: 48.8628,
    lon: 2.3428,
    worldPos: { x: -112, z: 44 },
    groundY: 0,
    pinHeight: 53,
    hitRadius: 34,
    defaultCameraOffset: [84, 36, 54],
    defaultTargetY: 18,
    shadowRadius: 120,
    exclusionRadius: 0,
    summary:
      "Ancienne Halle aux blés circulaire bâtie au XVIIIe siècle à deux pas de Saint-Eustache, coiffée d'une spectaculaire coupole de métal et de verre de 40 mètres de diamètre peinte d'une fresque panoramique célébrant le commerce mondial. Restaurée en 2021 par l'architecte japonais Tadao Ando pour accueillir la Collection Pinault, elle renferme en son cœur un cylindre minimaliste de béton brut.",
    anecdote:
      "Adossée à la rotonde se dresse encore la colonne Médicis (31 m), unique vestige de l'hôtel de la reine Catherine de Médicis (1574), qui servait autrefois d'observatoire astronomique et astrologique à son conseiller Côme Ruggieri.",
  },
  {
    id: 'hotel-de-ville',
    name: 'L’Hôtel de Ville de Paris',
    shortName: 'Hôtel de Ville',
    district: '4e arr. • Place de l’Hôtel-de-Ville',
    era: '1874 – 1882 • Néo-Renaissance (Ballu & Deperthes)',
    status: 'discovery',
    lat: 48.856426,
    lon: 2.352531,
    groundY: 0,
    pinHeight: 58,
    hitRadius: 72,
    defaultCameraOffset: [-150, 44, -62],
    defaultTargetY: 16,
    shadowRadius: 170,
    exclusionRadius: 92,
    summary:
      "Siège de la municipalité parisienne depuis 1357, ce vaste palais néo-Renaissance aux façades foisonnantes de sculptures, hauts toits d'ardoise et campanile doré domine l'immense parvis piéton de l'ancienne place de Grève. Reconstruit entre 1874 et 1882 après l'incendie de la Commune, il s'inspire du bâtiment Renaissance conçu sous François Ier par le Boccador.",
    anecdote:
      "Pas moins de 136 statues en pied de Parisiens célèbres — artistes, savants, écrivains et bâtisseurs — peuplent les niches de ses façades, et sa somptueuse salle des Fêtes fut pensée comme une réplique républicaine de la galerie des Glaces de Versailles.",
  },
  {
    id: 'place-des-vosges',
    name: 'La Place des Vosges',
    shortName: 'Place des Vosges',
    district: '4e arr. • Le Marais',
    era: '1605 – 1612 • Place Royale d’Henri IV',
    status: 'discovery',
    lat: 48.8556,
    lon: 2.3655,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 65,
    defaultCameraOffset: [-112, 56, 105],
    defaultTargetY: 12,
    shadowRadius: 165,
    exclusionRadius: 0,
    summary:
      "Inaugurée en 1612 sous le nom de place Royale à l'initiative d'Henri IV, la place des Vosges est la plus ancienne place monumentale planifiée de Paris. Son carré parfait de 140 mètres de côté est encadré de 36 pavillons symétriques en brique rouge, pierre blanche et ardoise bleue reposant sur des galeries à arcades, autour du square arboré Louis-XIII.",
    anecdote:
      "En 1800, elle fut rebaptisée en l'honneur du département des Vosges, premier de France à s'être acquitté de l'impôt révolutionnaire ! Victor Hugo vécut seize ans au n° 6, aujourd'hui transformé en musée consacré à l'écrivain.",
  },
  {
    id: 'madeleine',
    name: 'L’Église de la Madeleine',
    shortName: 'La Madeleine',
    district: '8e arr. • Place de la Madeleine',
    era: '1764 – 1842 • Néoclassicisme (Pierre-Alexandre Vignon)',
    status: 'discovery',
    lat: 48.8698,
    lon: 2.3245,
    groundY: 0,
    pinHeight: 40,
    hitRadius: 48,
    defaultCameraOffset: [-45, 44, 148],
    defaultTargetY: 18,
    shadowRadius: 145,
    exclusionRadius: 0,
    summary:
      "Étonnant édifice religieux sans clocher ni croix extérieure, conçu par Pierre-Alexandre Vignon sur le modèle rigoureux d'un temple grec périptère octostyle. Posée sur un haut podium de 7 mètres dans l'axe exact de la rue Royale et du Palais Bourbon, l'église est entièrement ceinturée de 52 colonnes corinthiennes hautes de 20 mètres soutenant un fronton sculpté du Jugement dernier.",
    anecdote:
      "Avant de devenir une église catholique en 1842, le bâtiment faillit être un temple à la gloire de la Grande Armée voulu par Napoléon Ier, puis la première gare ferroviaire de Paris !",
  },
  {
    id: 'saint-sulpice',
    name: 'L’Église Saint-Sulpice',
    shortName: 'Saint-Sulpice',
    district: '6e arr. • Place Saint-Sulpice',
    era: '1646 – 1870 • Classicisme (Servandoni & Chalgrin)',
    status: 'detailed',
    lat: 48.8510,
    lon: 2.3349,
    worldPos: { x: -740.6, z: 1379.8 },
    defaultCameraOffset: [-150, 50, 62],
    defaultTargetY: 30,
    shadowRadius: 165,
    exclusionRadius: 0,
    summary:
      "Deuxième plus grande église de Paris par son volume (113 m de long), Saint-Sulpice impose sa monumentalité classique sur la rive gauche avec sa façade à double colonnade superposée signée Servandoni et ses deux tours asymétriques (73 m au nord, 68 m au sud). Face à elle trône la fontaine des Quatre-Évêques de Visconti sur la place Saint-Sulpice.",
    anecdote:
      "À l'intérieur se cachent deux trésors célèbres : la chapelle des Saints-Anges peinte par Eugène Delacroix (dont « La Lutte de Jacob avec l'Ange ») et un gnomon astronomique en laiton de 1743 permettant de mesurer équinoxes et solstices grâce à un rayon de soleil traversant le transept.",
  },
  {
    id: 'pont-neuf',
    name: 'Le Pont-Neuf',
    shortName: 'Le Pont-Neuf',
    district: '1er / 6e arr. • Pointe de l’Île de la Cité',
    era: '1578 – 1607 • Renaissance & Henri IV',
    status: 'discovery',
    lat: 48.8571,
    lon: 2.3414,
    worldPos: { x: -258, z: 692 },
    groundY: 0,
    pinHeight: 24,
    hitRadius: 56,
    defaultCameraOffset: [-152, 36, -42],
    defaultTargetY: 8,
    shadowRadius: 160,
    exclusionRadius: 0,
    summary:
      "Paradoxalement le plus ancien pont de Paris encore debout, le Pont-Neuf fut inauguré par Henri IV en 1607 en franchissant les deux bras de la Seine à la pointe occidentale de l'île de la Cité. Il fut le tout premier pont parisien en pierre entièrement dépourvu de maisons, doté de trottoirs surélevés et de balcons en demi-lune offrant une promenade sur le fleuve.",
    anecdote:
      "Sa corniche extérieure est ornée de 381 mascarons grotesques sculptés en pierre, tous différents ! Sur son terre-plein central face au square du Vert-Galant se dresse la célèbre statue équestre en bronze d'Henri IV.",
  },
  {
    id: 'tour-saint-jacques',
    name: 'La Tour Saint-Jacques',
    shortName: 'Tour Saint-Jacques',
    district: '4e arr. • Square de la Tour-Saint-Jacques',
    era: '1509 – 1523 • Gothique flamboyant (54 m)',
    status: 'discovery',
    lat: 48.8580,
    lon: 2.3489,
    groundY: 0,
    pinHeight: 62,
    hitRadius: 30,
    defaultCameraOffset: [-88, 46, 82],
    defaultTargetY: 28,
    shadowRadius: 115,
    exclusionRadius: 52,
    summary:
      "Clocher isolé de style gothique flamboyant culminant à 54 mètres au milieu du tout premier square public parisien créé par Haussmann le long de la rue de Rivoli. La tour est l'unique vestige rescapé de l'ancienne église Saint-Jacques-de-la-Boucherie, démolie après la Révolution, qui marquait le point de départ parisien des pèlerins de Saint-Jacques-de-Compostelle.",
    anecdote:
      "C'est au sommet de cette tour que Blaise Pascal reproduisit vers 1648 ses célèbres expériences sur la pression atmosphérique — une statue du savant trône aujourd'hui sous sa voûte ouverte, et une station météo y fonctionne depuis 1891 !",
  },
  {
    id: 'institut-de-france',
    name: 'L’Institut de France',
    shortName: 'Institut de France',
    district: '6e arr. • Quai de Conti',
    era: '1662 – 1688 • Baroque classique (Louis Le Vau)',
    status: 'discovery',
    lat: 48.85685,
    lon: 2.3370,
    groundY: 0,
    pinHeight: 49,
    hitRadius: 48,
    defaultCameraOffset: [40, 46, -154],
    defaultTargetY: 20,
    shadowRadius: 150,
    exclusionRadius: 68,
    summary:
      "Palais baroque au dessin incurvé en demi-lune édifié par Louis Le Vau face au Louvre et au pont des Arts pour abriter le Collège des Quatre-Nations voulu par le cardinal Mazarin. Reconnaissable entre mille à sa grande Coupole surmontée d'un lanternon doré, il est depuis 1805 le siège des cinq Académies françaises, dont la prestigieuse Académie française.",
    anecdote:
      "L'expression « entrer sous la Coupole » désigne encore aujourd'hui la réception solennelle d'un nouvel académicien (les « Immortels »), qui a lieu dans l'ancienne chapelle funéraire de Mazarin transformée en amphithéâtre.",
  },
  {
    id: 'colonne-vendome',
    name: 'La Colonne Vendôme',
    shortName: 'Colonne Vendôme',
    district: '1er arr. • Place Vendôme',
    era: '1806 – 1810 • Empire & Place Mansart',
    status: 'discovery',
    lat: 48.8675,
    lon: 2.3294,
    groundY: 0,
    pinHeight: 52,
    hitRadius: 42,
    defaultCameraOffset: [-85, 44, 92],
    defaultTargetY: 22,
    shadowRadius: 130,
    exclusionRadius: 0,
    summary:
      "Érigée au centre de la somptueuse place octogonale dessinée par Jules Hardouin-Mansart, la colonne Vendôme s'élève à 44 mètres de hauteur à l'image de la colonne Trajane de Rome. Son fût de pierre est entièrement habillé d'une spirale continue de 425 plaques de bronze sculptées en bas-relief célébrant la campagne d'Austerlitz.",
    anecdote:
      "Les plaques de bronze furent fondues à partir des canons pris aux armées autrichienne et russe ! Renversée par les communards en 1871 sous l'impulsion du peintre Gustave Courbet, elle fut intégralement relevée quatre ans plus tard.",
  },
  {
    id: 'colonne-juillet',
    name: 'La Colonne de Juillet (Bastille)',
    shortName: 'Colonne de Juillet',
    district: '4e / 11e / 12e arr. • Place de la Bastille',
    era: '1835 – 1840 • Alavoine, Duc & Dumont',
    status: 'discovery',
    lat: 48.8532,
    lon: 2.3692,
    groundY: 0,
    pinHeight: 56,
    hitRadius: 48,
    defaultCameraOffset: [-115, 48, 102],
    defaultTargetY: 26,
    shadowRadius: 140,
    exclusionRadius: 0,
    summary:
      "Dressée au cœur de la place de la Bastille à l'emplacement de l'ancienne forteresse royale démolie en 1789, cette colonne corinthienne de bronze haute de 50,5 mètres commémore les Journées révolutionnaires des Trois Glorieuses de juillet 1830. À son sommet s'élance sur la pointe d'un seul pied le célèbre Génie de la Liberté, statue de bronze doré ailée brandissant un flambeau et des chaînes brisées.",
    anecdote:
      "Ses soubassements abritent une véritable nécropole où reposent les combattants tombés lors des révolutions de 1830 et de 1848, et le canal Saint-Martin passe discrètement juste sous le monument !",
  },

  // ==========================================================================
  // 5 GRANDS SITES PARISIENS À MODÉLISER EN COMPLET (FICHE & PHOTOS EN ATTENDANT)
  // ==========================================================================
  {
    id: 'louvre',
    name: 'Musée du Louvre & Pyramide',
    shortName: 'Musée du Louvre',
    district: '1er arr. • Cour Napoléon',
    era: 'XIIe – 1989 • Palais royal & I. M. Pei',
    status: 'detailed',
    lat: 48.8606,
    lon: 2.3376,
    worldPos: { x: -599, z: 294 },
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-795, 42, 278),
    defaultTarget: new THREE.Vector3(-641, 14, 278),
    orbit360Config: { center: new THREE.Vector3(-669, 20, 267), rx: 175, rz: 155, baseHeight: 54, duration: 34, startAngle: 2.75 },
    shadowRadius: 245,
    exclusionRadius: 195,
    summary:
      "Forteresse médiévale de Philippe Auguste devenue résidence royale puis musée universel dès 1793, le Louvre déploie ses trois grandes ailes (Sully, Richelieu et Denon), sa Cour Carrée, la Colonnade de Perrault et la Pyramide de verre d'I. M. Pei (1989) au cœur de la Cour Napoléon — avec intérieur visitable (Hall Napoléon, Escalier Hélicoïdal & Salle des États de La Joconde).",
    anecdote:
      "La Pyramide culmine à 21,64 mètres pour une base carrée de 35,4 mètres — exactement les proportions géométriques de la grande pyramide de Khéops — et rassemble 603 losanges et 70 triangles de verre extra-clair.",
  },
  {
    id: 'orsay',
    name: 'Musée d’Orsay',
    shortName: 'Musée d’Orsay',
    district: '7e arr. • Quai Anatole-France',
    era: '1898 – 1900 / 1986 • Beaux-Arts & Verrière',
    status: 'detailed',
    lat: 48.8600,
    lon: 2.3266,
    worldPos: { x: -1351.4, z: 387.1 },
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-1384, 54, 210),
    defaultTarget: new THREE.Vector3(-1351, 18, 387),
    orbit360Config: { center: new THREE.Vector3(-1351, 20, 387), rx: 195, rz: 175, baseHeight: 68, duration: 36, startAngle: -1.75 },
    shadowRadius: 190,
    exclusionRadius: 116,
    summary:
      "Édifiée par Victor Laloux pour l'Exposition universelle de 1900 face aux Tuileries puis transformée en musée par Gae Aulenti (1986), cette gare Beaux-Arts déploie ses sept baies cintrées sur Seine, ses grandes horloges animées, sa verrière de 128 m, le parvis des Continents et ses intérieurs visitables : Grande Nef des sculptures, Grande Horloge dorée et 5e étage des Impressionnistes (Van Gogh, Renoir, Monet).",
    anecdote:
      "Ses deux immenses horloges monumentales — conservées de l'époque où les trains électrifiés partaient vers le Sud-Ouest — offrent depuis le 5e étage l'un des cadrages les plus mythiques de Paris sur la Seine, le Louvre et Montmartre.",
  },
  {
    id: 'grand-palais',
    name: 'Le Grand Palais',
    shortName: 'Grand Palais',
    district: '8e arr. • Champs-Élysées',
    era: '1897 – 1900 • Beaux-Arts & Verrière monumentale',
    status: 'detailed',
    lat: 48.8661,
    lon: 2.3125,
    worldPos: { x: -2400, z: -306 },
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(-2218, 64, -158),
    defaultTarget: new THREE.Vector3(-2392, 24, -306),
    orbit360Config: { center: new THREE.Vector3(-2392, 24, -306), rx: 220, rz: 205, baseHeight: 74, duration: 36, startAngle: 0.72 },
    shadowRadius: 210,
    exclusionRadius: 158,
    summary:
      "Chef-d'œuvre de l'Exposition universelle de 1900 dédié « à la gloire de l'art français », le Grand Palais marie une façade classique de 240 m à colonnade ionique, frise mosaïque d'or et quadriges de bronze à la plus grande nef vitrée d'Europe vert réséda (13 500 m², intérieur & Grand Escalier d'Honneur visitables) ainsi qu'au Palais de la Découverte.",
    anecdote:
      "Sa verrière de 13 500 m² a mobilisé 8 500 tonnes d'acier — plus que la charpente métallique de la Tour Eiffel elle-même ! Entièrement restauré en 2024, il a accueilli les épreuves d'escrime et de taekwondo des Jeux olympiques de Paris.",
  },
  {
    id: 'pompidou',
    name: 'Centre Georges-Pompidou',
    shortName: 'Centre Pompidou',
    district: '4e arr. • Plateau Beaubourg',
    era: '1971 – 1977 • High-Tech (Piano & Rogers)',
    status: 'detailed',
    lat: 48.8606,
    lon: 2.3522,
    worldPos: { x: 544.2, z: 319.8 },
    groundY: 0,
    defaultCameraPos: new THREE.Vector3(399, 52, 334),
    defaultTarget: new THREE.Vector3(536, 22, 320),
    orbit360Config: { center: new THREE.Vector3(544, 22, 320), rx: 185, rz: 175, baseHeight: 72, duration: 36, startAngle: 3.05 },
    shadowRadius: 185,
    exclusionRadius: 112,
    summary:
      "Manifeste révolutionnaire de l'architecture high-tech par Renzo Piano et Richard Rogers : exosquelette d'acier blanc à 168 gerberettes, Chenille d'escalators panoramiques, façade technique colorée (bleu, vert, jaune, rouge), Piazza Beaubourg, Atelier Brancusi, Fontaine Stravinsky animée et intérieurs visitables (Forum, Galerie MNAM Kandinsky / Mondrian & Terrasse du 6e étage).",
    anecdote:
      "Chaque couleur de tuyau a une fonction précise : bleu pour la climatisation, vert pour les fluides et l'eau, jaune pour l'électricité, et rouge pour les ascenseurs et escalators !",
  },
  {
    id: 'fondation-lv',
    name: 'Fondation Louis Vuitton',
    shortName: 'Fondation Louis Vuitton',
    district: '16e arr. • Bois de Boulogne',
    era: '2008 – 2014 • Déconstructivisme (Frank Gehry)',
    status: 'detailed',
    lat: 48.87667,
    lon: 2.26358,
    groundY: 0,
    pinHeight: 52,
    hitRadius: 64,
    defaultCameraOffset: [120, 62, 125],
    defaultTargetY: 18,
    shadowRadius: 175,
    exclusionRadius: 115,
    orbit360Config: {
      center: new THREE.Vector3(-5956, 18, -1476),
      radius: 158,
      height: 62,
      startAngle: -0.78,
      duration: 30,
    },
    summary:
      "Vaisseau contemporain imaginé par l'architecte américano-canadien Frank Gehry au bord du Jardin d'Acclimatation, dans le bois de Boulogne. Autour d'un cœur blanc appelé l'« iceberg » se déploient douze immenses voiles courbes de verre translucide soutenues par des poutres de bois lamellé-collé et d'acier, semblant flotter au-dessus d'un bassin en cascade.",
    anecdote:
      "Ses douze voiles assemblent 3 600 panneaux de verre cintrés sur mesure, presque tous uniques, calculés grâce à des logiciels d'aéronautique pour résister au vent tout en reflétant les nuages et les arbres du bois.",
  },
  {
    id: 'la-defense',
    name: 'La Défense & la Grande Arche',
    shortName: 'La Défense',
    district: 'Ouest Parisien • Axe Historique',
    era: '1958 – 2024 • Grande Arche, CNIT & Skyline',
    status: 'detailed',
    lat: 48.8924,
    lon: 2.2361,
    groundY: 0,
    pinHeight: 118,
    hitRadius: 95,
    defaultCameraOffset: [340, 145, 220],
    defaultTargetY: 56,
    shadowRadius: 240,
    exclusionRadius: 160,
    orbit360Config: {
      center: new THREE.Vector3(-7720, 58, -3105),
      radius: 420,
      height: 168,
      startAngle: 0.45,
      duration: 32,
    },
    summary:
      "Premier quartier d'affaires d'Europe dans le prolongement exact de l'Arc de Triomphe et des Champs-Élysées. Autour de la Grande Arche de marbre blanc (110 m) et de la voûte triangulaire du CNIT s'élève une spectaculaire skyline de gratte-ciels de verre (Tour First 231 m, Hekla 220 m, Majunga, Total Coupole) et un musée d'art moderne à ciel ouvert.",
    anecdote:
      "La Grande Arche de La Défense pourrait contenir la cathédrale Notre-Dame de Paris tout entière dans son vide central, et depuis le bassin Takis l'Axe Historique aligne en ligne droite l'Arc de Triomphe, la Concorde et le Louvre !",
  },

  // ==========================================================================
  // 9 MONUMENTS BONUS EMBLÉMATIQUES DE PARIS (FICHE ÉCRITE & PHOTOS)
  // ==========================================================================
  {
    id: 'palais-bourbon',
    name: 'Palais Bourbon (Assemblée nationale)',
    shortName: 'Palais Bourbon',
    district: '7e arr. • Quai d’Orsay',
    era: '1722 – 1810 • Hôtel classique & Péristyle Empire',
    status: 'discovery',
    lat: 48.8618,
    lon: 2.3186,
    groundY: 0,
    pinHeight: 36,
    hitRadius: 48,
    defaultCameraOffset: [16, 42, -160],
    defaultTargetY: 16,
    shadowRadius: 145,
    exclusionRadius: 68,
    summary:
      "Siège de l'Assemblée nationale française sur la rive gauche de la Seine, directement face au pont et à la place de la Concorde. Bâti au XVIIIe siècle pour la duchesse de Bourbon, il fut doté sous Napoléon Ier par Bernard Poyet de son monumental péristyle à douze colonnes corinthiennes et fronton triangulaire répondant en symétrie parfaite à l'église de la Madeleine.",
    anecdote:
      "Sa bibliothèque historique abrite l'un des plus grands cycles peints par Eugène Delacroix sur ses cinq coupoles, et ses salons renferment l'original du serment du Jeu de paume.",
  },
  {
    id: 'arc-carrousel',
    name: 'Arc de Triomphe du Carrousel',
    shortName: 'Arc du Carrousel',
    district: '1er arr. • Place du Carrousel',
    era: '1806 – 1808 • Percier & Fontaine',
    status: 'discovery',
    lat: 48.86173,
    lon: 2.33291,
    worldPos: { x: -884, z: 186 },
    groundY: 0,
    pinHeight: 26,
    hitRadius: 26,
    defaultCameraOffset: [-80, 26, 30],
    defaultTargetY: 11,
    shadowRadius: 90,
    exclusionRadius: 0,
    summary:
      "Élégant arc de triomphe à trois baies édifié par Percier et Fontaine pour célébrer les victoires de la Grande Armée d'Austerlitz, entre la cour du Louvre et le jardin des Tuileries. Il constitue le point d'articulation historique de la grande perspective parisienne qui file en ligne droite jusqu'à la Concorde, l'Arc de Triomphe de l'Étoile et la Grande Arche de La Défense.",
    anecdote:
      "Son attique porta jusqu'en 1815 les célèbres chevaux antiques de Saint-Marc ramenés de Venise par Napoléon, remplacés sous la Restauration par le quadrige doré de la Paix sculpté par François-Joseph Bosio.",
  },
  {
    id: 'moulin-rouge',
    name: 'Le Moulin Rouge',
    shortName: 'Moulin Rouge',
    district: '18e arr. • Place Blanche (Pigalle)',
    era: '1889 • Belle Époque & Cabaret mythique',
    status: 'discovery',
    lat: 48.8841,
    lon: 2.3322,
    worldPos: { x: -930, z: -2300 },
    pinHeight: 36,
    hitRadius: 36,
    defaultCameraOffset: [-34, 24, 72],
    defaultTargetY: 16,
    shadowRadius: 110,
    exclusionRadius: 52,
    summary:
      "Fondé le 6 octobre 1889 au pied de la butte Montmartre — la même année que la Tour Eiffel — par Joseph Oller et Charles Zidler, le Moulin Rouge est le cabaret le plus célèbre au monde. Reconnaissable de loin à son moulin illuminé de rouge et à ses quatre grandes ailes tournantes, il fut le berceau du French Cancan et de la fête parisienne de la Belle Époque.",
    anecdote:
      "Henri de Toulouse-Lautrec immortalisa ses danseuses — La Goulue, Jane Avril, Valentin le Désossé — dans des affiches lithographiées révolutionnaires qui firent le tour du monde. Dans son jardin trônait à l'origine un éléphant géant en stuc récupéré de l'Exposition universelle !",
  },
  {
    id: 'tour-montparnasse',
    name: 'La Tour Montparnasse',
    shortName: 'Tour Montparnasse',
    district: '15e arr. • Maine-Montparnasse',
    era: '1969 – 1973 • Gratte-ciel (210 m)',
    status: 'discovery',
    lat: 48.8421,
    lon: 2.3219,
    pinHeight: 234,
    hitRadius: 62,
    defaultCameraOffset: [-255, 138, -248],
    defaultTargetY: 108,
    shadowRadius: 190,
    exclusionRadius: 0,
    summary:
      "Seul gratte-ciel de grande hauteur au cœur de Paris intra-muros, la tour Maine-Montparnasse s'élance sur 59 étages et 210 mètres de hauteur au-dessus de l'ancienne gare Montparnasse. Sa silhouette facettée en amande, habillée de verre fumé bronze et de meneaux d'aluminium, constitue un repère visible depuis presque toutes les hauteurs de la capitale.",
    anecdote:
      "Sa construction suscita une telle controverse esthétique que Paris limita aussitôt la hauteur des immeubles neufs dans la ville ! En revanche, son observatoire du 56e étage offre l'un des plus beaux panoramas de Paris… car c'est le seul endroit d'où l'on ne voit pas la Tour Montparnasse !",
  },
  {
    id: 'gare-de-lyon',
    name: 'La Gare de Lyon & sa Tour de l’Horloge',
    shortName: 'Gare de Lyon',
    district: '12e arr. • Place Louis-Armand',
    era: '1895 – 1902 • Beaux-Arts (Marius Toudoire)',
    status: 'discovery',
    lat: 48.84501,
    lon: 2.37348,
    groundY: 0,
    pinHeight: 74,
    hitRadius: 72,
    defaultCameraOffset: [-128, 48, -92],
    defaultTargetY: 28,
    shadowRadius: 180,
    exclusionRadius: 0,
    summary:
      "Inaugurée pour l'Exposition universelle de 1900 par l'architecte Marius Toudoire, la gare de Lyon incarne toute la splendeur ferroviaire de la Belle Époque avec sa longue façade sculptée de 100 mètres, ses grandes halles métalliques vitrées et son célèbre beffroi carré de 67 mètres coiffé d'un dôme à clocheton.",
    anecdote:
      "Chaque face de sa Tour de l'Horloge porte un cadran lumineux de 6,5 mètres de diamètre dont la grande aiguille mesure 4 mètres ! À l'étage se cache le somptueux restaurant « Le Train Bleu », classé monument historique pour ses 41 toiles peintes Belle Époque.",
  },
  {
    id: 'grande-mosquee',
    name: 'La Grande Mosquée de Paris',
    shortName: 'Grande Mosquée',
    district: '5e arr. • Quartier du Jardin des Plantes',
    era: '1922 – 1926 • Style hispano-mauresque',
    status: 'discovery',
    lat: 48.8420,
    lon: 2.3551,
    pinHeight: 42,
    hitRadius: 46,
    defaultCameraOffset: [-92, 56, -66],
    defaultTargetY: 16,
    shadowRadius: 130,
    exclusionRadius: 58,
    summary:
      "Édifiée au lendemain de la Première Guerre mondiale en hommage aux dizaines de milliers de soldats musulmans morts pour la France, la Grande Mosquée de Paris est la plus ancienne mosquée de France métropolitaine. Ses façades blanches, ses toitures de tuiles vert émeraude, ses patios fleuris et son minaret carré de 33 mètres s'inspirent de la mosquée Al Quaraouiyine de Fès et de l'Alhambra de Grenade.",
    anecdote:
      "Durant la Seconde Guerre mondiale, son recteur Si Kaddour Benghabrit abrita et sauva de nombreux Juifs persécutés dans les salles et souterrains de la mosquée. Son salon de thé ombragé au jasmin est aujourd'hui une adresse parisienne incontournable.",
  },
  {
    id: 'buttes-chaumont',
    name: 'Parc des Buttes-Chaumont & Temple de la Sibylle',
    shortName: 'Buttes-Chaumont',
    district: '19e arr. • Nord-Est parisien',
    era: '1864 – 1867 • Alphand & Davioud',
    status: 'discovery',
    lat: 48.8809,
    lon: 2.3828,
    pinHeight: 48,
    hitRadius: 78,
    defaultCameraOffset: [-180, 74, 162],
    defaultTargetY: 22,
    shadowRadius: 210,
    exclusionRadius: 0,
    summary:
      "Aménagé par Jean-Charles Alphand sous le Second Empire sur d'anciennes carrières de gypse à ciel ouvert, le parc des Buttes-Chaumont est le jardin le plus spectaculaire et le plus escarpé de Paris (25 hectares). Ses falaises artificielles, sa grotte à cascade, ses ponts suspendus et son lac encerclent l'île du Belvédère couronnée par le célèbre temple rond de la Sibylle.",
    anecdote:
      "Dessiné par Gabriel Davioud sur le modèle du temple de Vesta à Tivoli près de Rome, le Temple de la Sibylle culmine à 50 mètres au-dessus du lac et offre une vue saisissante en enfilade sur la basilique du Sacré-Cœur de Montmartre !",
  },
  {
    id: 'palais-elysee',
    name: 'Le Palais de l’Élysée',
    shortName: 'Palais de l’Élysée',
    district: '8e arr. • Rue du Faubourg-Saint-Honoré',
    era: '1718 – 1722 • Hôtel d’Évreux (Armand-Claude Mollet)',
    status: 'discovery',
    lat: 48.8704,
    lon: 2.3166,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 54,
    defaultCameraOffset: [108, 48, 110],
    defaultTargetY: 14,
    shadowRadius: 150,
    exclusionRadius: 68,
    summary:
      "Ancien hôtel d'Évreux bâti au début du XVIIIe siècle au nord des jardins des Champs-Élysées, le palais de l'Élysée est la résidence officielle et le lieu de travail du président de la République française depuis 1874. Sa cour d'Honneur semi-circulaire, son perron emblématique et sa façade classique ouvrent au sud sur un vaste parc paysager privé de près de deux hectares.",
    anecdote:
      "Avant la République, le palais appartint successivement à Madame de Pompadour, à Joachim Murat, à Napoléon Ier — qui y signa sa seconde abdication en 1815 — puis à son neveu Louis-Napoléon Bonaparte.",
  },
  {
    id: 'place-republique',
    name: 'La Place de la République',
    shortName: 'Place de la République',
    district: '3e / 10e / 11e arr. • Grands Boulevards',
    era: '1854 – 1883 • Haussmann & Frères Morice',
    status: 'discovery',
    lat: 48.8674,
    lon: 2.3638,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 56,
    defaultCameraOffset: [-108, 46, 102],
    defaultTargetY: 14,
    shadowRadius: 150,
    exclusionRadius: 0,
    summary:
      "Carrefour majeur de l'est parisien à la croisée de sept grands boulevards haussmanniens, la place de la République forme depuis son réaménagement de 2013 la plus vaste esplanade piétonne de Paris. En son cœur trône le Monument à la République de Léopold et Charles Morice (1883), statue de bronze de Marianne haute de 9,5 mètres dressée sur un piédestal de pierre de 15 mètres.",
    anecdote:
      "Autour du socle veillent les trois allégories de la devise républicaine — Liberté, Égalité, Fraternité — tandis qu'à leurs pieds un lion de bronze protège symboliquement une urne du suffrage universel.",
  },

  // ==========================================================================
  // ÉTAPE 2 : 24 NOUVEAUX LIEUX EMBLÉMATIQUES DE PARIS (FICHE ÉCRITE & PHOTOS)
  // ==========================================================================
  {
    id: 'tuileries-orangerie',
    name: 'Jardin des Tuileries & Musée de l’Orangerie',
    shortName: 'Tuileries & Orangerie',
    district: '1er arr. • Entre Louvre et Concorde',
    era: '1564 / 1664 • Le Nôtre & Nymphéas de Monet',
    status: 'discovery',
    lat: 48.8635,
    lon: 2.3275,
    groundY: 0,
    pinHeight: 28,
    hitRadius: 96,
    defaultCameraOffset: [-175, 62, 138],
    defaultTargetY: 12,
    shadowRadius: 210,
    exclusionRadius: 0,
    visitMinutes: 75,
    summary:
      "Plus ancien et vaste jardin public du cœur de Paris (25,5 hectares), le jardin des Tuileries déploie ses perspectives à la française dessinées par André Le Nôtre entre le palais du Louvre et la place de la Concorde. À son extrémité ouest face à la Seine, l'ancienne orangerie du Second Empire abrite le musée de l'Orangerie et ses deux salles ovales baignées de lumière zénithale.",
    anecdote:
      "Conçues selon les indications exactes de Claude Monet lui-même, les deux salles ovales de l'Orangerie présentent en continu huit immenses panneaux des « Nymphéas » (plus de 100 mètres de toile) offerts à la France au lendemain de l'Armistice de 1918.",
  },
  {
    id: 'trocadero',
    name: 'Palais de Chaillot & Esplanade du Trocadéro',
    shortName: 'Trocadéro & Chaillot',
    district: '16e arr. • Colline de Chaillot',
    era: '1937 • Art déco (Carlu, Boileau & Azéma)',
    status: 'discovery',
    lat: 48.8620,
    lon: 2.2877,
    worldPos: { x: -4049, z: 188 },
    groundY: 13.5,
    pinHeight: 42,
    hitRadius: 88,
    defaultCameraOffset: [155, 62, 165],
    defaultTargetY: 18,
    shadowRadius: 210,
    exclusionRadius: 0,
    visitMinutes: 45,
    summary:
      "Édifié pour l'Exposition internationale de 1937 sur la colline de Chaillot, le palais de Chaillot déploie deux grandes ailes courbes en pierre blanche encadrant le célèbre parvis des Droits-de-l'Homme. En contrebas descendent les jardins du Trocadéro et le bassin de Varsovie aux seize puissants canons à eau, offrant le plus fameux belvédère au monde sur la Tour Eiffel.",
    anecdote:
      "C'est au palais de Chaillot que l'Assemblée générale des Nations unies adopta la Déclaration universelle des droits de l'homme le 10 décembre 1948 — et ses pavillons abritent aujourd'hui le musée de l'Homme, le musée national de la Marine et la Cité de l'architecture.",
  },
  {
    id: 'place-nation',
    name: 'La Place de la Nation & Triomphe de la République',
    shortName: 'Place de la Nation',
    district: '11e / 12e arr. • Est parisien',
    era: '1660 / 1899 • Ledoux & Jules Dalou',
    status: 'discovery',
    lat: 48.8484,
    lon: 2.3958,
    groundY: 0,
    pinHeight: 36,
    hitRadius: 72,
    defaultCameraOffset: [-148, 56, 128],
    defaultTargetY: 16,
    shadowRadius: 175,
    exclusionRadius: 0,
    visitMinutes: 25,
    summary:
      "Grande place circulaire d'où rayonnent douze avenues à l'est de Paris — véritable pendant populaire de la place de l'Étoile — la place de la Nation s'ordonne autour d'un vaste jardin central dominé par le monumental groupe en bronze du « Triomphe de la République » de Jules Dalou. À sa sortie orientale se dressent les deux hautes colonnes doriques de la barrière du Trône signées Claude-Nicolas Ledoux.",
    anecdote:
      "Ancienne place du Trône où Louis XIV reçut l'hommage de Paris après son mariage en 1660, elle fut renommée place de la Nation en 1880 lors de la toute première fête nationale du 14 Juillet ; chacune des deux colonnes de Ledoux (28 m) porte un roi de France : Philippe Auguste et Saint Louis !",
  },
  {
    id: 'place-chatelet',
    name: 'Place du Châtelet & Fontaine du Palmier',
    shortName: 'Place du Châtelet',
    district: '1er / 4e arr. • Quai de la Mégisserie',
    era: '1808 – 1862 • Davioud & Théâtres jumeaux',
    status: 'discovery',
    lat: 48.8584,
    lon: 2.3474,
    groundY: 0,
    pinHeight: 40,
    hitRadius: 50,
    defaultCameraOffset: [-98, 42, 92],
    defaultTargetY: 16,
    shadowRadius: 135,
    exclusionRadius: 0,
    visitMinutes: 25,
    summary:
      "Carrefour historique de la rive droite au débouché du pont au Change et du boulevard de Sébastopol, la place du Châtelet est encadrée symétriquement par deux théâtres monumentaux dessinés par Gabriel Davioud sous Haussmann : le Théâtre du Châtelet et le Théâtre de la Ville. En son centre s'élève la fontaine du Palmier (ou de la Victoire), colonne égyptisante haute de 22 mètres couronnée d'une Renommée dorée.",
    anecdote:
      "En 1858, pour aligner exactement la fontaine au milieu de la nouvelle place agrandie par Haussmann, les ingénieurs déplacèrent tout le monument d'un seul bloc de 12 mètres vers l'ouest sur des rails graissés, sans même le démonter !",
  },
  {
    id: 'palais-brongniart',
    name: 'Palais Brongniart (Ancienne Bourse de Paris)',
    shortName: 'Palais Brongniart',
    district: '2e arr. • Place de la Bourse',
    era: '1808 – 1826 • Néoclassicisme (A.-T. Brongniart)',
    status: 'discovery',
    lat: 48.86914,
    lon: 2.34137,
    worldPos: { x: -265.8, z: -638.2 },
    groundY: 0,
    pinHeight: 36,
    hitRadius: 54,
    defaultCameraOffset: [-92, 46, 118],
    defaultTargetY: 18,
    shadowRadius: 145,
    exclusionRadius: 0,
    visitMinutes: 30,
    summary:
      "Commandé par Napoléon Ier à l'architecte Alexandre-Théodore Brongniart pour doter la finance française d'un « temple de la Bourse », cet imposant quadrilatère néoclassique est ceinturé de 64 colonnes corinthiennes hautes de dix mètres posées sur un vaste podium. Pendant plus de 160 ans, sa grande nef à verrière résonna des cris célèbres de la corbeille des agents de change.",
    anecdote:
      "L'expression « la corbeille » vient littéralement de la balustrade circulaire en velours entourant le centre de la nef où se négociaient les titres à la criée jusqu'à l'informatisation complète en 1987 !",
  },
  {
    id: 'denfert-catacombes',
    name: 'Place Denfert-Rochereau & Catacombes de Paris',
    shortName: 'Denfert & Catacombes',
    district: '14e arr. • Barrière d’Enfer',
    era: '1785 – 1880 • Ledoux, Ossuaire & Bartholdi',
    status: 'discovery',
    lat: 48.8343,
    lon: 2.3324,
    pinHeight: 30,
    hitRadius: 56,
    defaultCameraOffset: [-112, 46, 108],
    defaultTargetY: 14,
    shadowRadius: 150,
    exclusionRadius: 0,
    visitMinutes: 75,
    summary:
      "Ancienne barrière d'octroi d'Enfer encadrée par les deux pavillons néoclassiques à frise sculptée de Claude-Nicolas Ledoux (1787), la place Denfert-Rochereau est gardée en son centre par le monumental « Lion de Belfort » en cuivre repoussé d'Auguste Bartholdi. Juste à côté s'ouvre l'entrée des célèbres Catacombes de Paris, labyrinthe souterrain d'anciennes carrières calcaires situées 20 mètres sous les rues.",
    anecdote:
      "À la fin du XVIIIe siècle, lorsque les cimetières parisiens débordèrent (dont celui des Innocents près des Halles), les ossements d'environ six millions de Parisiens furent transférés de nuit dans ces galeries souterraines — et c'est aussi sous cette place que le colonel Rol-Tanguy installa son PC secret lors de la Libération de Paris en août 1944 !",
  },
  {
    id: 'canal-saint-martin',
    name: 'Canal Saint-Martin & Rotonde de la Villette',
    shortName: 'Canal Saint-Martin',
    district: '10e / 19e arr. • Quais de Valmy & Jemmapes',
    era: '1788 / 1825 • Ledoux & Écluses Napoléon',
    status: 'discovery',
    lat: 48.8842,
    lon: 2.3702,
    groundY: 0,
    pinHeight: 42,
    hitRadius: 58,
    defaultCameraOffset: [-126, 52, 118],
    defaultTargetY: 16,
    shadowRadius: 155,
    exclusionRadius: 0,
    visitMinutes: 60,
    summary:
      "Voulu par Napoléon Bonaparte pour alimenter Paris en eau potable et faciliter le transport fluvial entre le bassin de la Villette et la Seine, le canal Saint-Martin serpente sur 4,5 kilomètres entre platanes, neuf écluses et passerelles métalliques en dos d'âne. À son débouché nord, sur la place de la Bataille-de-Stalingrad, trône l'élégante Rotonde de la Villette édifiée par Claude-Nicolas Ledoux en 1788.",
    anecdote:
      "Immortalisé par le film culte « Hôtel du Nord » de Marcel Carné et sa célèbre réplique « Atmosphère ! Atmosphère ! », le canal passe en souterrain sous tout le boulevard Richard-Lenoir et la colonne de Juillet sur près de deux kilomètres voûtés.",
  },
  {
    id: 'pere-lachaise',
    name: 'Le Cimetière du Père-Lachaise',
    shortName: 'Père-Lachaise',
    district: '20e arr. • Colline de Ménilmontant',
    era: '1804 • Jardin-cimetière (A.-T. Brongniart)',
    status: 'discovery',
    lat: 48.8614,
    lon: 2.3934,
    pinHeight: 38,
    hitRadius: 112,
    defaultCameraOffset: [-240, 88, 195],
    defaultTargetY: 16,
    shadowRadius: 230,
    exclusionRadius: 0,
    visitMinutes: 90,
    summary:
      "Plus vaste espace vert de Paris intra-muros (44 hectares et plus de 5 000 arbres), le Père-Lachaise fut dessiné en 1804 par Alexandre-Théodore Brongniart comme un immense parc paysager romantique vallonné peuplé de chapelles gothiques, mausolées et sculptures. C'est aujourd'hui la nécropole la plus visitée au monde.",
    anecdote:
      "Boudé par les Parisiens à son ouverture car jugé trop éloigné du centre, le cimetière ne prit son essor qu'en 1817 lorsque la Ville y transféra avec éclat les restes de Molière, La Fontaine, Héloïse et Abélard ! Depuis y reposent aussi Chopin, Oscar Wilde, Édith Piaf, Jim Morrison, Balzac et Delacroix.",
  },
  {
    id: 'jardin-des-plantes',
    name: 'Jardin des Plantes & Grande Galerie de l’Évolution',
    shortName: 'Jardin des Plantes',
    district: '5e arr. • Muséum d’Histoire naturelle',
    era: '1635 / 1889 • Jardin royal, Buffon & Jules André',
    status: 'discovery',
    lat: 48.8439,
    lon: 2.3598,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 96,
    defaultCameraOffset: [195, 68, -148],
    defaultTargetY: 14,
    shadowRadius: 205,
    exclusionRadius: 0,
    visitMinutes: 90,
    summary:
      "Fondé en 1635 comme Jardin royal des plantes médicinales sous Louis XIII puis développé par Buffon, le Jardin des Plantes réunit sur 24 hectares grandes perspectives botaniques fleuries, grandes serres Art déco, l'une des plus anciennes ménageries du monde et les galeries historiques du Muséum national d'Histoire naturelle. À son extrémité ouest rayonne la monumentale Grande Galerie de l'Évolution (1889).",
    anecdote:
      "Dans le labyrinthe du jardin pousse un cèdre du Liban planté en 1734 par Bernard de Jussieu qui l'aurait rapporté d'Angleterre dans son chapeau ! Et sous la grande nef métallique de la Galerie de l'Évolution défile une spectaculaire caravane de près de 7 000 spécimens naturalisés.",
  },
  {
    id: 'parc-monceau',
    name: 'Le Parc Monceau',
    shortName: 'Parc Monceau',
    district: '8e arr. • Boulevard de Courcelles',
    era: '1778 / 1861 • Carmontelle, Ledoux & Alphand',
    status: 'discovery',
    lat: 48.880109,
    lon: 2.310755,
    groundY: 0,
    pinHeight: 26,
    hitRadius: 90,
    defaultCameraOffset: [-41, 13, 32],
    defaultTargetY: 3,
    shadowRadius: 175,
    exclusionRadius: 0,
    visitMinutes: 45,
    summary:
      "Créé à la fin du XVIIIe siècle par le peintre Carmontelle comme un « pays d'illusions » pour le duc de Chartres, le parc Monceau est l'un des jardins les plus élégants et romantiques de Paris. Bordé d'hôtels particuliers Second Empire, d'une rotonde néoclassique de Ledoux et de grilles dorées monumentales, il abrite d'étonnantes fabriques dont la célèbre Naumachie — bassin ovale encadré d'une colonnade corinthienne antique.",
    anecdote:
      "C'est au-dessus du parc Monceau qu'eut lieu le 22 octobre 1797 le tout premier saut en parachute de l'histoire humaine : André-Jacques Garnerin s'élança d'une montgolfière à près de 1 000 mètres d'altitude devant une foule stupéfaite !",
  },
  {
    id: 'bois-de-boulogne',
    name: 'Le Bois de Boulogne',
    shortName: 'Bois de Boulogne',
    district: '16e arr. • Lac Inférieur',
    era: '1852 – 1858 • Alphand & Davioud',
    status: 'discovery',
    lat: 48.864119,
    lon: 2.261473,
    groundY: 0,
    pinHeight: 34,
    hitRadius: 150,
    defaultCameraOffset: [250, 120, 330],
    defaultTargetY: 6,
    shadowRadius: 260,
    exclusionRadius: 0,
    visitMinutes: 120,
    summary:
      "Ancienne forêt royale, le bois de Boulogne fut transformé en parc à l'anglaise sous Napoléon III par l'ingénieur Alphand et l'architecte Davioud. Sur près de 850 hectares, il réunit lacs, îles et cascades, le parc de Bagatelle et sa roseraie, le Jardin d'Acclimatation, les hippodromes de Longchamp et d'Auteuil, et la Fondation Louis Vuitton.",
    anecdote:
      "Le château de Bagatelle est né d'un pari entre Marie-Antoinette et son beau-frère, le comte d'Artois : il devait être bâti en moins de cent jours. En 1777, il en fallut soixante-quatre !",
  },
  {
    id: 'bois-de-vincennes',
    name: 'Le Bois de Vincennes',
    shortName: 'Bois de Vincennes',
    district: '12e arr. • Lac Daumesnil',
    era: '1860 – 1866 • Alphand & Davioud',
    status: 'discovery',
    lat: 48.830125,
    lon: 2.415403,
    groundY: 0,
    pinHeight: 30,
    hitRadius: 150,
    defaultCameraOffset: [-170, 85, 190],
    defaultTargetY: 6,
    shadowRadius: 260,
    exclusionRadius: 0,
    visitMinutes: 120,
    summary:
      "Plus grand espace vert de Paris avec près de 1 000 hectares, l'ancien domaine de chasse des rois fut aménagé en promenade publique sous Napoléon III. On y trouve quatre lacs, le Parc floral, l'hippodrome, le Parc zoologique et son Grand Rocher de 65 mètres, et la pagode installée dans un pavillon de l'Exposition coloniale de 1931.",
    anecdote:
      "Le Temple romantique du lac Daumesnil, posé sur une grotte artificielle, est l'œuvre de Gabriel Davioud. L'architecte a aussi dessiné la fontaine Saint-Michel et une grande partie des bancs et kiosques parisiens !",
  },
  {
    id: 'chateau-de-vincennes',
    name: 'Le Château de Vincennes',
    shortName: 'Château de Vincennes',
    district: 'Vincennes • Avenue de Paris',
    era: 'XIVe – XVIIe siècle • Charles V, Louis Le Vau',
    status: 'discovery',
    lat: 48.842716,
    lon: 2.435772,
    groundY: 0,
    pinHeight: 62,
    hitRadius: 170,
    defaultCameraOffset: [-190, 85, 240],
    defaultTargetY: 6,
    shadowRadius: 260,
    exclusionRadius: 0,
    visitMinutes: 90,
    summary:
      "Forteresse et résidence des rois de France, le château de Vincennes garde un donjon de 52 mètres élevé au XIVe siècle, une enceinte de plus d'un kilomètre jalonnée de tours, une Sainte-Chapelle gothique flamboyante et les deux pavillons classiques de Louis Le Vau, face au bois.",
    anecdote:
      "Devenu prison d'État, le donjon enferma Diderot en 1749 et le marquis de Sade. Jean-Jacques Rousseau venait de Paris à pied pour rendre visite à Diderot !",
  },
  {
    id: 'gare-du-nord',
    name: 'La Gare du Nord',
    shortName: 'Gare du Nord',
    district: '10e arr. • Rue de Dunkerque',
    era: '1861 – 1865 • Jacques-Ignace Hittorff',
    status: 'discovery',
    lat: 48.88011,
    lon: 2.35486,
    groundY: 0,
    pinHeight: 42,
    hitRadius: 74,
    defaultCameraOffset: [-78, 62, 150],
    defaultTargetY: 18,
    shadowRadius: 175,
    exclusionRadius: 0,
    visitMinutes: 25,
    summary:
      "Première gare ferroviaire d'Europe par sa fréquentation (plus de 220 millions de voyageurs par an, porte de l'Eurostar et du Thalys), la Gare du Nord associe une majestueuse façade monumentale en pierre dessinée par Jacques-Ignace Hittorff à une immense halle métallique de fer, fonte et verre haute de 38 mètres. Neuf grandes baies en arc et vingt-trois statues allégoriques célèbrent les grandes capitales reliées par le réseau du Nord.",
    anecdote:
      "Les neuf statues couronnant le fronton central symbolisent Paris entourée des grandes métropoles internationales desservies dès le XIXe siècle — Londres, Bruxelles, Amsterdam, Vienne, Berlin, Cologne, Francfort et Varsovie — sculptées par les plus grands artistes du Second Empire.",
  },

  // --- 13 NOUVELLES SILHOUETTES 3D RECONNAISSABLES (0 DRAW CALL SUPPLÉMENTAIRE) ---
  {
    id: 'sorbonne',
    name: 'La Sorbonne & Chapelle Sainte-Ursule',
    shortName: 'La Sorbonne',
    district: '5e arr. • Quartier Latin',
    era: '1257 / 1642 • Collège de Sorbon & Richelieu',
    status: 'discovery',
    lat: 48.8486,
    lon: 2.3435,
    pinHeight: 54,
    hitRadius: 52,
    defaultCameraOffset: [-102, 46, 86],
    defaultTargetY: 22,
    shadowRadius: 145,
    exclusionRadius: 48,
    visitMinutes: 35,
    summary:
      "Cœur historique et intellectuel du Quartier Latin fondé en 1257 par Robert de Sorbon, la Sorbonne doit sa silhouette baroque emblématique au cardinal de Richelieu, qui fit édifier entre 1635 et 1642 la chapelle Sainte-Ursule par Jacques Lemercier. Reconnaissable de loin à son tambour octogonal, sa grande coupole d'ardoise à nervures et son lanternon doré, elle domine la place de la Sorbonne face au boulevard Saint-Michel.",
    anecdote:
      "La chapelle Sainte-Ursule abrite le somptueux tombeau en marbre blanc du cardinal de Richelieu sculpté par François Girardon, et le grand amphithéâtre voisin est orné de l'immense fresque « Le Bois sacré » de Puvis de Chavannes.",
  },
  {
    id: 'saint-germain-des-pres',
    name: 'Abbaye de Saint-Germain-des-Prés',
    shortName: 'Saint-Germain-des-Prés',
    district: '6e arr. • Boulevard Saint-Germain',
    era: 'VIe – XIIe s. • Plus ancienne église de Paris',
    status: 'discovery',
    lat: 48.85404,
    lon: 2.33410,
    groundY: 0,
    pinHeight: 62,
    hitRadius: 42,
    defaultCameraOffset: [-92, 40, 74],
    defaultTargetY: 24,
    shadowRadius: 135,
    exclusionRadius: 46,
    visitMinutes: 40,
    summary:
      "Fondée au VIe siècle par le roi mérovingien Childebert Ier, Saint-Germain-des-Prés est la plus ancienne grande église de Paris encore debout. Son puissant clocher-porche roman du XIe siècle coiffé d'une fine flèche d'ardoise domine le cœur littéraire et artistique de la rive gauche, juste face aux terrasses mythiques du Café de Flore et des Deux Magots.",
    anecdote:
      "Longtemps nécropole des rois mérovingiens avant Saint-Denis, l'abbaye renferme aujourd'hui la sépulture du philosophe René Descartes — et sa nef romane, magnifiquement restaurée, a récemment retrouvé ses voûtes bleu nuit constellées d'étoiles d'or peintes par Hippolyte Flandrin !",
  },
  {
    id: 'bnf-mitterrand',
    name: 'BnF François-Mitterrand',
    shortName: 'BnF Mitterrand',
    district: '13e arr. • Quai François-Mauriac',
    era: '1989 – 1995 • Dominique Perrault (4 Tours-Livres)',
    status: 'discovery',
    lat: 48.8336,
    lon: 2.3758,
    groundY: 0,
    pinHeight: 88,
    hitRadius: 112,
    defaultCameraOffset: [-215, 92, -175],
    defaultTargetY: 36,
    shadowRadius: 230,
    exclusionRadius: 120,
    visitMinutes: 60,
    summary:
      "Site contemporain de la Bibliothèque nationale de France conçu par Dominique Perrault sur la rive gauche du 13e arrondissement. Quatre immenses tours de verre et de bois hautes de 79 mètres, dessinées en L comme quatre livres géants entrouverts, encadrent une vaste esplanade de bois d'ipé creusée en son cœur d'un surprenant jardin-forêt de pins sylvestres en contrebas.",
    anecdote:
      "Les quatre tours portent les noms symboliques de Tour des Temps, Tour des Lois, Tour des Nombres et Tour des Lettres — et conservent dans leurs magasins plus de 14 millions de livres et documents, sans oublier les spectaculaires globes géants de Coronelli (4 m de diamètre) offerts à Louis XIV !",
  },
  {
    id: 'opera-bastille',
    name: 'L’Opéra Bastille',
    shortName: 'Opéra Bastille',
    district: '12e arr. • Place de la Bastille',
    era: '1984 – 1989 • Carlos Ott',
    status: 'discovery',
    lat: 48.8525,
    lon: 2.3705,
    groundY: 0,
    pinHeight: 50,
    hitRadius: 62,
    defaultCameraOffset: [-138, 48, 86],
    defaultTargetY: 20,
    shadowRadius: 165,
    exclusionRadius: 62,
    visitMinutes: 45,
    summary:
      "Inauguré le 13 juillet 1989 pour le bicentenaire de la Révolution française face à la colonne de Juillet, l'Opéra Bastille est l'un des plus vastes et modernes opéras d'Europe (2 745 places dans sa grande salle). Dessiné par l'architecte uruguayo-canadien Carlos Ott, ce grand vaisseau contemporain associe façades courbes de verre transparent, granit bleu de Lanhélin, arche d'entrée monumentale et large emmarchement ouvert sur la place.",
    anecdote:
      "Ses coulisses gigantesques — occupant neuf fois le volume de la scène visible ! — disposent de plateaux mobiles géants permettant de permuter intégralement les décors de deux opéras différents en quelques minutes et d'alterner les spectacles tous les soirs.",
  },
  {
    id: 'institut-monde-arabe',
    name: 'L’Institut du Monde Arabe',
    shortName: 'Institut Monde Arabe',
    district: '5e arr. • Quai Saint-Bernard',
    era: '1981 – 1987 • Jean Nouvel & Architecture-Studio',
    status: 'discovery',
    lat: 48.8491,
    lon: 2.3566,
    groundY: 0,
    pinHeight: 42,
    hitRadius: 56,
    defaultCameraOffset: [115, 44, -108],
    defaultTargetY: 18,
    shadowRadius: 150,
    exclusionRadius: 56,
    visitMinutes: 75,
    summary:
      "Chef-d'œuvre fondateur de Jean Nouvel posé sur la rive gauche face à la pointe orientale de l'île Saint-Louis, l'Institut du Monde Arabe dialogue entre tradition orientale et haute technologie occidentale. Tandis que son aile nord courbe épouse le méandre de la Seine, son immense façade sud déploie une paroi géométrique inspirée des moucharabiehs traditionnels.",
    anecdote:
      "La façade sud rassemble 240 panneaux composés de quelque 30 000 diaphragmes métalliques inspirés d'objectifs photographiques conçus pour s'ouvrir et se fermer selon l'ensoleillement — et la terrasse panoramique du 9e étage (accès libre) offre l'une des plus belles vues de Paris sur Notre-Dame !",
  },
  {
    id: 'bir-hakeim',
    name: 'Pont de Bir-Hakeim & Statue de la Liberté',
    shortName: 'Bir-Hakeim & Liberté',
    district: '15e / 16e arr. • Île aux Cygnes',
    era: '1889 / 1905 • Viaduc Métro 6 & Bartholdi',
    status: 'discovery',
    lat: 48.8556,
    lon: 2.2878,
    groundY: 0,
    pinHeight: 28,
    hitRadius: 96,
    defaultCameraOffset: [122, 34, -104],
    defaultTargetY: 9,
    shadowRadius: 210,
    exclusionRadius: 0,
    visitMinutes: 40,
    summary:
      "Célèbre dans le monde entier pour sa spectaculaire double colonnade métallique à deux étages (chaussée routière et promenade piétonne sous le viaduc aérien de la ligne 6 du métro), le pont de Bir-Hakeim enjambe la Seine et s'appuie sur la pointe nord de l'île aux Cygnes. Cette allée arborée longue de 890 mètres mène au sud-ouest jusqu'à la réplique parisienne de la Statue de la Liberté (11,5 m), face au pont de Grenelle.",
    anecdote:
      "Offerte en 1889 par les citoyens américains de Paris pour le centenaire de la Révolution française, la Statue de la Liberté de l'île aux Cygnes a été coulée par Auguste Bartholdi à l'échelle 1/4 et regarde aujourd'hui droit vers l'ouest… en direction de sa grande sœur de New York !",
  },
  {
    id: 'maison-radio',
    name: 'Maison de la Radio et de la Musique',
    shortName: 'Maison de la Radio',
    district: '16e arr. • Avenue du Président-Kennedy',
    era: '1952 – 1963 • Henry Bernard (« Maison Ronde »)',
    status: 'discovery',
    lat: 48.8525,
    lon: 2.2782,
    groundY: 0,
    pinHeight: 76,
    hitRadius: 88,
    defaultCameraOffset: [176, 72, 138],
    defaultTargetY: 28,
    shadowRadius: 185,
    exclusionRadius: 86,
    visitMinutes: 45,
    summary:
      "Surnommée affectueusement la « Maison Ronde », ce monument emblématique des Trente Glorieuses dessiné par Henry Bernard déploie sur la rive droite face à l'île aux Cygnes une couronne circulaire en aluminium et pierre de 500 mètres de circonférence. Au centre de l'anneau surgit une tour prismatique haute de 68 mètres abritant les archives sonores de Radio France.",
    anecdote:
      "Inaugurée en 1963 par le général de Gaulle, la Maison de la Radio abrite depuis 2014 un auditorium symphonique de 1 461 places en bois blond en forme de vignoble — doté d'un monumental orgue de 5 320 tuyaux — et est chauffée depuis l'origine par géothermie profonde puisée à 550 mètres sous Paris !",
  },
  {
    id: 'geode-villette',
    name: 'La Géode, Parc de la Villette & Philharmonie',
    shortName: 'La Géode & Villette',
    district: '19e arr. • Porte de la Villette',
    era: '1985 – 2015 • Fainsilber, Tschumi & Jean Nouvel',
    status: 'discovery',
    lat: 48.8946,
    lon: 2.3886,
    groundY: 0,
    pinHeight: 54,
    hitRadius: 120,
    defaultCameraOffset: [-155, 92, 165],
    defaultTargetY: 16,
    shadowRadius: 235,
    exclusionRadius: 145,
    visitMinutes: 120,
    summary:
      "Plus vaste parc culturel de Paris (55 hectares aménagés sur les anciens abattoirs par Bernard Tschumi et ponctués de ses 26 « Folies » rouge vif), le parc de la Villette réunit la Cité des sciences et de l'industrie, la spectaculaire sphère-miroir de La Géode (36 m de diamètre) et, au sud-est, la silhouette futuriste en aluminium facetté de la Philharmonie de Paris signée Jean Nouvel (2015).",
    anecdote:
      "La coque géodésique de La Géode est recouverte de 6 433 triangles d'acier inoxydable poli miroir assemblés au millimètre près — reflétant le ciel et le parc sans aucune distorsion — et renferme un écran hémisphérique géant de 1 000 m² !",
  },
  {
    id: 'observatoire-paris',
    name: 'L’Observatoire de Paris',
    shortName: 'Observatoire de Paris',
    district: '14e arr. • Avenue de l’Observatoire',
    era: '1667 – 1672 • Claude Perrault & Méridien de Paris',
    status: 'discovery',
    lat: 48.8364,
    lon: 2.3365,
    pinHeight: 42,
    hitRadius: 64,
    defaultCameraOffset: [-112, 48, -118],
    defaultTargetY: 18,
    shadowRadius: 155,
    exclusionRadius: 62,
    visitMinutes: 45,
    summary:
      "Fondé en 1667 par Louis XIV et Colbert sur les plans de Claude Perrault (l'architecte de la Colonnade du Louvre), l'Observatoire de Paris est le plus ancien observatoire astronomique au monde encore en activité. Ses quatre façades sont orientées avec une rigueur mathématique vers les quatre points cardinaux, et sa grande coupole Arago en cuivre vert domine l'avenue de l'Observatoire dans l'axe du palais du Luxembourg.",
    anecdote:
      "La salle Cassini au deuxième étage est traversée au sol par une règle de laiton matérialisant le fameux Méridien de Paris — référence mondiale de la longitude pendant plus de deux siècles avant Greenwich — et c'est ici qu'Urbain Le Verrier découvrit la planète Neptune par le seul calcul mathématique en 1846 !",
  },
  {
    id: 'arenes-lutece',
    name: 'Les Arènes de Lutèce',
    shortName: 'Arènes de Lutèce',
    district: '5e arr. • Rue Monge (Quartier Latin)',
    era: 'Ier siècle ap. J.-C. • Amphithéâtre gallo-romain',
    status: 'discovery',
    lat: 48.8451,
    lon: 2.3529,
    pinHeight: 24,
    hitRadius: 48,
    defaultCameraOffset: [-92, 46, 84],
    defaultTargetY: 8,
    shadowRadius: 130,
    exclusionRadius: 44,
    visitMinutes: 30,
    summary:
      "Témoignage saisissant du Paris antique caché au creux d'un îlot calme du 5e arrondissement, les Arènes de Lutèce constituent avec les thermes de Cluny l'un des deux seuls vestiges monumentaux visibles de la cité gallo-romaine. Cet amphithéâtre-théâtre du Ier siècle mêlait une vaste piste elliptique pour les combats de gladiateurs à un mur de scène de 41 mètres réservé aux représentations théâtrales.",
    anecdote:
      "Oubliées sous la terre durant des siècles, les arènes ne furent redécouvertes qu'en 1869 lors du percement de la rue Monge — et ne doivent leur survie face à un projet de dépôt d'omnibus qu'à l'intervention passionnée de Victor Hugo en 1883 ! Elles pouvaient accueillir jusqu'à 17 000 spectateurs.",
  },
  {
    id: 'galeries-lafayette',
    name: 'Galeries Lafayette Haussmann',
    shortName: 'Galeries Lafayette',
    district: '9e arr. • Boulevard Haussmann',
    era: '1912 • Art nouveau (Ferdinand Chanut & Jacques Grüber)',
    status: 'discovery',
    lat: 48.8738,
    lon: 2.3320,
    groundY: 0,
    pinHeight: 48,
    hitRadius: 52,
    defaultCameraOffset: [-102, 48, 96],
    defaultTargetY: 20,
    shadowRadius: 140,
    exclusionRadius: 50,
    visitMinutes: 50,
    summary:
      "Joyau des grands magasins parisiens inauguré en octobre 1912 juste derrière le Palais Garnier, le bâtiment historique des Galeries Lafayette Haussmann déploie autour de sa grande nef commerciale cinq étages de balcons galbés en ferronnerie dorée conçus par Louis Majorelle. L'ensemble est couronné à 43 mètres de haut par une somptueuse coupole néo-byzantine en vitrail Art nouveau signée du maître verrier Jacques Grüber.",
    anecdote:
      "Sa terrasse panoramique au dernier étage — libre d'accès — offre l'un des plus célèbres points de vue gratuits sur la coupole verte du Palais Garnier et la Tour Eiffel, et en 1919 l'aviateur Jules Védrines réussit l'exploit fou de faire atterrir son biplan sur son toit étroit !",
  },
  {
    id: 'place-des-victoires',
    name: 'La Place des Victoires',
    shortName: 'Place des Victoires',
    district: '1er / 2e arr. • Quartier Bourse / Palais-Royal',
    era: '1685 – 1686 • Place Royale (Jules Hardouin-Mansart)',
    status: 'discovery',
    lat: 48.8657,
    lon: 2.3412,
    groundY: 0,
    pinHeight: 28,
    hitRadius: 42,
    defaultCameraOffset: [-76, 36, 78],
    defaultTargetY: 12,
    shadowRadius: 115,
    exclusionRadius: 0,
    visitMinutes: 20,
    summary:
      "Première place royale circulaire de Paris dessinée en 1685 par Jules Hardouin-Mansart à la gloire des victoires militaires de Louis XIV, la place des Victoires déploie un harmonieux anneau de façades classiques en pierre de taille rythmé par des pilastres ioniques et des arcades au rez-de-chaussée. Au centre s'élève l'imposante statue équestre en bronze de Louis XIV en empereur romain sculptée par François-Joseph Bosio (1822).",
    anecdote:
      "Prouesse d'équilibre pour l'époque : le cheval cabré de Bosio ne repose que sur ses deux pattes arrière et sa queue touchant le piédestal, portant toute la statue de bronze de 12 mètres de haut !",
  },
  {
    id: 'place-dauphine',
    name: 'Place Dauphine & Square du Vert-Galant',
    shortName: 'Place Dauphine',
    district: '1er arr. • Pointe de l’Île de la Cité',
    era: '1607 – 1612 • Henri IV & Île de la Cité',
    status: 'discovery',
    lat: 48.8568,
    lon: 2.3422,
    worldPos: { x: -204, z: 715 },
    groundY: 0.45,
    pinHeight: 28,
    hitRadius: 52,
    defaultCameraOffset: [-112, 42, -74],
    defaultTargetY: 12,
    shadowRadius: 135,
    exclusionRadius: 0,
    visitMinutes: 30,
    summary:
      "Deuxième place royale voulue par Henri IV juste après la place des Vosges et nommée en l'honneur du futur Louis XIII (le Dauphin), la place Dauphine dessine un paisible triangle planté de marronniers au cœur de la pointe ouest de l'île de la Cité. Immédiatement en contrebas derrière la statue d'Henri IV s'avance en proue de navire sur la Seine le romantique square du Vert-Galant.",
    anecdote:
      "L'écrivain surréaliste André Breton appelait la place Dauphine « l'un des lieux les plus profondément retirés qui soient », tandis que Simone Signoret et Yves Montand vécurent ensemble de longues années au n° 15, juste au-dessus des joueurs de pétanque.",
  },
];

const DEFAULT_VISIT_MINUTES = {
  'saint-eustache': 40,
  'tour-eiffel': 95,
  'arc-de-triomphe': 50,
  'palais-garnier': 60,
  'notre-dame': 55,
  'sacre-coeur': 55,
  'pantheon': 60,
  'sainte-chapelle': 45,
  'invalides': 90,
  'petit-palais': 60,
  'conciergerie': 45,
  'palais-luxembourg': 45,
  'pont-alexandre-iii': 15,
  'place-concorde': 20,
  'palais-royal': 35,
  'bourse-commerce': 60,
  'hotel-de-ville': 25,
  'place-des-vosges': 35,
  'madeleine': 25,
  'saint-sulpice': 30,
  'pont-neuf': 15,
  'tour-saint-jacques': 20,
  'institut-de-france': 25,
  'colonne-vendome': 15,
  'colonne-juillet': 15,
  'louvre': 150,
  'orsay': 120,
  'grand-palais': 65,
  'pompidou': 90,
  'fondation-lv': 90,
  'palais-bourbon': 25,
  'arc-carrousel': 15,
  'moulin-rouge': 20,
  'tour-montparnasse': 45,
  'gare-de-lyon': 25,
  'grande-mosquee': 45,
  'buttes-chaumont': 60,
  'palais-elysee': 20,
  'place-republique': 20,
};

export const MONUMENTS = RAW_MONUMENTS.map((m) => {
  const coords = m.worldPos || gpsToMeters(m.lat, m.lon);
  const groundY = m.groundY !== undefined ? m.groundY : getParisElevation(coords.x, coords.z);
  const pos = new THREE.Vector3(coords.x, groundY, coords.z);
  const camOff = m.defaultCameraOffset || [-125, 58, 115];
  const targetY = m.defaultTargetY !== undefined ? m.defaultTargetY : 22;
  const defaultCameraPos = m.defaultCameraPos || new THREE.Vector3(coords.x + camOff[0], groundY + camOff[1], coords.z + camOff[2]);
  const defaultTarget = m.defaultTarget || new THREE.Vector3(coords.x, groundY + targetY, coords.z);
  const orbit360Config = m.orbit360Config || {
    center: new THREE.Vector3(coords.x, groundY + targetY, coords.z),
    rx: 135,
    rz: 120,
    baseHeight: groundY + 56,
    duration: 28,
    startAngle: Math.PI * 0.75,
  };
  const visitMinutes = m.visitMinutes || DEFAULT_VISIT_MINUTES[m.id] || 35;
  return {
    ...m,
    visitMinutes,
    groundY,
    pos,
    defaultCameraPos,
    defaultTarget,
    orbit360Config,
  };
});

export function getMonumentById(id) {
  return MONUMENTS.find((m) => m.id === id) || MONUMENTS[0];
}
