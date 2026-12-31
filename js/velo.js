import { tablierA, tabliers } from './ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MONUMENTS, getParisElevation } from './paris-data.js';
import { loadParisRoutingGraph } from './paris-routing.js';
import { installLampLight } from './nuit.js';
import { createTerrain } from './velo-terrain.js?v=20261231a';
import { createMiniCarte } from './velo-carte.js?v=20261231a';
import { t, isEn, onLangChange, getMonumentText } from './i18n.js';

/**
 * ============================================================================
 * BALADE À VÉLO, dans tout Paris
 * On pédale à la première personne et on va où l'on veut : rues, rues piétonnes, places, trottoirs.
 * Seuls les murs, les grilles, l'eau et les voitures arrêtent le vélo (js/velo-terrain.js).
 * En balade tranquille, il suit les rues de data/paris-circulation.bin et choisit sa direction
 * à chaque carrefour, ou va jusqu'au point choisi sur la mini-carte (js/velo-carte.js).
 * Un pont et le quai qui passe dessous se croisent sur la carte : seule compte la voie à la hauteur du vélo.
 * Repère : yaw = atan2(dx, dz), comme les voitures ; tourner à droite fait baisser yaw.
 * ============================================================================
 */

const OEIL = 1.62;
const CELL = 120; // maille de net.roads.grid
const V_MAX = 8.6; // environ 31 km/h
const V_SPRINT = 12.2; // environ 44 km/h, en danseuse
const V_BALADE = 4.8; // environ 17 km/h
const NIVEAU = 2.4; // au-delà de cet écart de hauteur, une voie est au-dessus ou en dessous du vélo
const MARCHE = 2.2; // du sol, un tablier plus bas que cela fait mur ; plus haut, on passe dessous
const RAMPE = 0.1; // pente des tabliers à l'entrée des ponts (paris-osm.js)

// Points de départ : [clé, x, z, cap, nom, name]. Le vélo se pose sur la rue la plus proche.
export const DEPARTS = [
  ['marais', 1400, 766, 1.57, 'Le Marais, vers la place des Vosges', 'Le Marais, towards Place des Vosges'],
  ['halles', -10, 60, 1.57, 'Les Halles, église Saint-Eustache', 'Les Halles, Saint-Eustache church'],
  ['rivoli', -768, 106, -1.2, 'Rue de Rivoli, le long du Louvre', 'Rue de Rivoli, along the Louvre'],
  ['opera', -936, -756, -0.4, 'Avenue de l’Opéra', 'Avenue de l’Opéra'],
  ['champs', -2721, -701, -1.1, 'Champs-Élysées, vers l’Arc de Triomphe', 'Champs-Élysées, towards the Arc de Triomphe'],
  ['eiffel', -3767, 334, 2.6, 'Tour Eiffel, au pied du Trocadéro', 'Eiffel Tower, below the Trocadéro'],
  ['invalides', -2355, 322, 0, 'Esplanade des Invalides', 'Esplanade des Invalides'],
  ['quais', -571, 656, 1.8, 'Quais de Seine, rive gauche', 'Seine riverside, Left Bank'],
  ['cite', 256, 1023, 1.2, 'Notre-Dame et l’île de la Cité', 'Notre-Dame and Île de la Cité'],
  ['latin', -29, 1846, 0, 'Quartier latin, Panthéon', 'Latin Quarter, Panthéon'],
  ['sulpice', -805, 1434, 1.5, 'Saint-Sulpice et Saint-Germain-des-Prés', 'Saint-Sulpice and Saint-Germain-des-Prés'],
  ['montmartre', -366, -2469, 1.5, 'Montmartre, Sacré-Cœur', 'Montmartre, Sacré-Cœur'],
  ['moulin', -878, -2257, 1.5, 'Pigalle et le Moulin Rouge', 'Pigalle and the Moulin Rouge'],
  ['canal', 1463, -901, 3.1, 'Canal Saint-Martin', 'Canal Saint-Martin'],
  ['bastille', 1829, 1079, 1.5, 'Bastille', 'Bastille'],
  ['buttes', 2524, -1623, 1.5, 'Buttes-Chaumont', 'Buttes-Chaumont'],
  ['monceau', -2853, -1657, 1.5, 'Parc Monceau', 'Parc Monceau'],
  ['bnf', 2304, 3214, 2, 'Bercy et la Bibliothèque nationale', 'Bercy and the National Library'],
];
const PREF_DEPART = 'paris3d-velo-depart';

// Positions : adresses de la Base adresse nationale. [x, z, rayon, nom, texte, name, text]
const LIEUX = [
  [1504, 863, 74, 'Place des Vosges', 'Ancienne place Royale, voulue par Henri IV et inaugurée en 1612.', 'Place des Vosges', 'The former Place Royale, commissioned by Henri IV and inaugurated in 1612.'],
  [1546, 954, 30, 'Maison de Victor Hugo', 'L’écrivain a vécu ici, au 6 place des Vosges, de 1832 à 1848.', 'Maison de Victor Hugo', 'The writer lived here, at 6 place des Vosges, from 1832 to 1848.'],
  [1306, 705, 50, 'Musée Carnavalet', 'Le musée de l’histoire de Paris. Madame de Sévigné a habité cet hôtel.', 'Musée Carnavalet', 'The museum of the history of Paris. Madame de Sévigné lived in this mansion.'],
  [1221, 704, 35, 'Hôtel de Lamoignon', 'Hôtel particulier du XVIe siècle, aujourd’hui Bibliothèque historique de la Ville de Paris.', 'Hôtel de Lamoignon', 'A 16th-century mansion, now the Historical Library of the City of Paris.'],
  [1104, 724, 55, 'Rue des Rosiers', 'Le cœur du quartier juif du Marais, connu pour ses librairies et ses falafels.', 'Rue des Rosiers', 'The heart of the Jewish quarter of the Marais, known for its bookshops and falafel.'],
  [1205, 578, 35, 'Musée Cognacq-Jay', 'Les arts du XVIIIe siècle réunis par les fondateurs de la Samaritaine.', 'Musée Cognacq-Jay', '18th-century art collected by the founders of La Samaritaine.'],
  [1281, 422, 50, 'Musée Picasso', 'Installé dans l’hôtel Salé, bâti au XVIIe siècle pour un percepteur de l’impôt sur le sel.', 'Musée Picasso', 'Housed in the Hôtel Salé, built in the 17th century for a collector of the salt tax.'],
  [898, 382, 50, 'Hôtel de Soubise', 'Le palais des princes de Soubise abrite les Archives nationales.', 'Hôtel de Soubise', 'The palace of the princes of Soubise is home to the National Archives.'],
  [777, 272, 40, 'Musée d’art et d’histoire du Judaïsme', 'Dans l’hôtel de Saint-Aignan, construit au XVIIe siècle.', 'Museum of Jewish Art and History', 'In the 17th-century Hôtel de Saint-Aignan.'],
  [1255, 50, 45, 'Marché des Enfants-Rouges', 'Le plus ancien marché couvert de Paris, créé au début du XVIIe siècle.', 'Marché des Enfants-Rouges', 'The oldest covered market in Paris, founded in the early 17th century.'],
  [1248, -120, 55, 'Carreau du Temple', 'Une halle de fer et de verre du XIXe siècle, devenue lieu de culture et de sport.', 'Carreau du Temple', 'A 19th-century iron and glass market hall, now a venue for culture and sport.'],
  [1301, 882, 40, 'Place du Marché-Sainte-Catherine', 'Une petite place piétonne bordée de terrasses.', 'Place du Marché-Sainte-Catherine', 'A small pedestrian square lined with café terraces.'],
  [1368, 1000, 40, 'Hôtel de Sully', 'Hôtel particulier du XVIIe siècle ; son jardin rejoint la place des Vosges.', 'Hôtel de Sully', 'A 17th-century mansion whose garden opens onto the Place des Vosges.'],
  [1225, 961, 45, 'Église Saint-Paul-Saint-Louis', 'Église des Jésuites, au large dôme, élevée au XVIIe siècle sous Louis XIII.', 'Church of Saint-Paul-Saint-Louis', 'A domed Jesuit church built in the 17th century under Louis XIII.'],
  [1037, 1109, 45, 'Hôtel de Sens', 'L’un des rares hôtels médiévaux de Paris, aujourd’hui bibliothèque Forney.', 'Hôtel de Sens', 'One of the few medieval mansions in Paris, now the Forney library.'],
  [828, 951, 40, 'Mémorial de la Shoah', 'Musée et lieu de mémoire. Le Mur des Noms rappelle les Juifs déportés de France.', 'Shoah Memorial', 'Museum and place of remembrance. The Wall of Names honours the Jews deported from France.'],
  [888, 867, 32, 'Rue François-Miron', 'Les maisons à pans de bois des nos 11 et 13 comptent parmi les plus anciennes du quartier.', 'Rue François-Miron', 'The half-timbered houses at nos. 11 and 13 are among the oldest in the area.'],
  [661, 858, 50, 'Église Saint-Gervais', 'Une nef gothique derrière une façade classique. La famille Couperin en a tenu l’orgue.', 'Church of Saint-Gervais', 'A Gothic nave behind a classical façade. The Couperin family were its organists.'],
];

/** Tous les lieux signalés : ceux du Marais, puis les monuments de la visite. */
export const TOUS_LIEUX = [
  ...LIEUX,
  ...MONUMENTS.filter((m) => m.id !== 'place-des-vosges').map((m) => {
    const l = [(m.lon - 2.345) * 73150, -(m.lat - 48.8634) * 111195, Math.max(60, Math.min(150, (m.shadowRadius || 100) * 0.8))];
    const phrase = () => {
      const { summary } = getMonumentText(m);
      return (summary.match(/^.{40,}?[.!?](?=\s+[A-ZÀ-Ü«]|$)/s) || [summary])[0];
    };
    for (const i of [3, 5]) Object.defineProperty(l, i, { get: () => getMonumentText(m).name });
    for (const i of [4, 6]) Object.defineProperty(l, i, { get: phrase });
    return l;
  }),
];

const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** Place libre à gauche et à droite de l'axe, sans les voitures garées (sens de tracé de la rue). */
function largeurs(e) {
  const libre = (w, bit) => Math.max(0.5, w - (e.flags & bit ? 2.1 : 0) - 0.4);
  return { l: libre(e.left, 32), r: libre(e.right, 64) };
}

/** Point d'une rue à la distance s, décalé de lat mètres à droite du sens de marche. */
function pointRue(e, dir, s, lat, out) {
  const d = borne(dir > 0 ? s : e.len - s, 0, e.len);
  let k = 1;
  while (k < e.at.length - 1 && e.at[k] < d) k++;
  const span = e.at[k] - e.at[k - 1] || 1;
  const f = (d - e.at[k - 1]) / span;
  const dx = ((e.pts[k * 2] - e.pts[k * 2 - 2]) / span) * dir;
  const dz = ((e.pts[k * 2 + 1] - e.pts[k * 2 - 1]) / span) * dir;
  out.x = e.pts[k * 2 - 2] + (e.pts[k * 2] - e.pts[k * 2 - 2]) * f - dz * lat;
  out.z = e.pts[k * 2 - 1] + (e.pts[k * 2 + 1] - e.pts[k * 2 - 1]) * f + dx * lat;
  out.yaw = Math.atan2(dx, dz);
  return out;
}

// --- Le vélo ------------------------------------------------------------------------------------

function peint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}
const tube = (points, r, hex, n = 24) =>
  peint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n, r, 10), hex);

const VERT = 0x1f4a3d;
const CUIR = 0x7a4a2a;
const CHROME = 0xc4c8cc;
const OSIER = 0xb48a55;
const MANCHE = 0x2b3a52;
const GANT = 0x3b2a20;

/** Tout ce qui tourne avec le guidon : cintre, mains, panier, garde-boue et roue avant. */
function creeGuidon(materiaux) {
  const mat = [];
  const metal = [];
  for (const c of [-1, 1]) {
    metal.push(tube([[0, 1.1, 0.86], [c * 0.12, 1.12, 0.87], [c * 0.26, 1.12, 0.82], [c * 0.32, 1.1, 0.7], [c * 0.325, 1.09, 0.6]], 0.0125, CHROME));
    metal.push(tube([[c * 0.3, 1.09, 0.8], [c * 0.33, 1.075, 0.75], [c * 0.352, 1.07, 0.66]], 0.006, CHROME, 12));
    mat.push(tube([[c * 0.318, 1.105, 0.735], [c * 0.325, 1.092, 0.6]], 0.02, CUIR, 6));
    // Main fermée sur la poignée, puis l'avant-bras qui sort du champ
    mat.push(peint(new THREE.SphereGeometry(1, 14, 10).scale(0.043, 0.036, 0.055).translate(c * 0.322, 1.118, 0.672), GANT));
    for (let k = 0; k < 4; k++) mat.push(peint(new THREE.CapsuleGeometry(0.0125, 0.04, 3, 8).rotateX(0.35).translate(c * (0.35 + 0.004 * k), 1.098, 0.645 + k * 0.021), GANT));
    mat.push(peint(new THREE.CapsuleGeometry(0.013, 0.045, 3, 8).rotateX(1.35).rotateY(-c * 0.35).translate(c * 0.29, 1.122, 0.71), GANT));
    mat.push(tube([[c * 0.322, 1.122, 0.635], [c * 0.335, 1.11, 0.52], [c * 0.36, 1.06, 0.3]], 0.046, MANCHE, 8));
  }
  metal.push(peint(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 12).rotateX(-0.12).translate(0, 1.02, 0.865), CHROME));
  mat.push(peint(new THREE.CylinderGeometry(0.021, 0.021, 0.3, 12).rotateX(-0.2).translate(0, 0.8, 0.9), VERT));
  // Sonnette, à gauche de la potence (la gauche du cycliste est en +x)
  metal.push(peint(new THREE.SphereGeometry(0.03, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0.17, 1.137, 0.86), 0xe2d6b0));
  metal.push(peint(new THREE.CylinderGeometry(0.031, 0.031, 0.008, 18).translate(0.17, 1.135, 0.86), CHROME));
  // Panier d'osier : montants et liens horizontaux
  const h0 = 0.83;
  const h1 = 1.04;
  const bord = (h) => { const f = (h - h0) / (h1 - h0); return [0.13 + 0.035 * f, 0.09 + 0.025 * f]; };
  const cz = 1.06;
  for (let k = 0; k <= 6; k++) {
    const h = h0 + ((h1 - h0) * k) / 6;
    const [a, b] = bord(h);
    const e = k === 6 ? 0.017 : 0.011;
    for (const c of [-1, 1]) {
      mat.push(peint(new THREE.BoxGeometry(a * 2 + e, e, e).translate(0, h, cz + c * b), k === 6 ? CUIR : OSIER));
      mat.push(peint(new THREE.BoxGeometry(e, e, b * 2).translate(c * a, h, cz), k === 6 ? CUIR : OSIER));
    }
  }
  const montant = (x0, z0, x1, z1) => mat.push(tube([[x0, h0, cz + z0], [x1, h1, cz + z1]], 0.005, OSIER, 1));
  const [a0, b0] = bord(h0);
  const [a1, b1] = bord(h1);
  for (let k = 0; k <= 8; k++) {
    const u = (k / 8) * 2 - 1;
    for (const c of [-1, 1]) montant(a0 * u, b0 * c, a1 * u, b1 * c);
    if (k % 2 === 0) for (const c of [-1, 1]) montant(a0 * c, b0 * u, a1 * c, b1 * u);
  }
  mat.push(peint(new THREE.BoxGeometry(a0 * 2, 0.008, b0 * 2).translate(0, h0, cz), 0x8a6638));
  // Une baguette dans son papier, parce qu'on est à Paris
  const pain = (geo, hex) => mat.push(peint(geo.rotateZ(0.85).rotateX(0.3).translate(-0.06, 1.05, cz + 0.02), hex));
  pain(new THREE.CapsuleGeometry(0.024, 0.4, 6, 12).scale(1, 1, 0.85), 0xb97f3e);
  for (let k = 0; k < 5; k++) pain(new THREE.CapsuleGeometry(0.006, 0.045, 3, 6).rotateZ(0.5).translate(0.004, 0.015 + k * 0.042, -0.018), 0xe6c088);
  pain(new THREE.CylinderGeometry(0.036, 0.03, 0.2, 12).translate(0, -0.1, 0), 0xe9e2d2);
  // Garde-boue et fourche
  mat.push(peint(new THREE.TorusGeometry(0.375, 0.026, 6, 20, 2.1).rotateY(Math.PI / 2).rotateX(0.35).translate(0, 0.35, 1.0), VERT));
  for (const c of [-1, 1]) mat.push(tube([[c * 0.045, 0.72, 0.92], [c * 0.05, 0.35, 1.0]], 0.012, VERT, 2));

  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeGeometries(mat), materiaux.peinture), new THREE.Mesh(mergeGeometries(metal), materiaux.metal));
  const pneu = [peint(new THREE.TorusGeometry(0.335, 0.02, 8, 36), 0x17181a), peint(new THREE.TorusGeometry(0.31, 0.009, 6, 36), CHROME)];
  for (let k = 0; k < 14; k++) pneu.push(peint(new THREE.CylinderGeometry(0.0016, 0.0016, 0.62, 4).rotateZ((k * Math.PI) / 14), CHROME));
  const roue = new THREE.Mesh(mergeGeometries(pneu).rotateY(Math.PI / 2), materiaux.metal);
  roue.position.set(0, 0.35, 1.0);
  g.add(roue);
  g.traverse((o) => { o.frustumCulled = false; });
  return { g, roue };
}

function creeVelo() {
  const root = new THREE.Group();
  root.name = 'VeloBalade';
  root.rotation.order = 'YXZ';
  const materiaux = {
    peinture: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.35 }),
  };
  const { g, roue } = creeGuidon(materiaux);
  // La direction tourne autour de la colonne, juste devant le cycliste
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, 0.88);
  g.position.set(0, 0, -0.88);
  pivot.add(g);
  root.add(pivot);
  // Halo du phare sur la chaussée, la nuit
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d');
  const k = x.createRadialGradient(32, 84, 2, 32, 74, 56);
  k.addColorStop(0, 'rgba(255,226,176,0.34)');
  k.addColorStop(0.45, 'rgba(255,218,165,0.13)');
  k.addColorStop(1, 'rgba(255,210,150,0)');
  x.fillStyle = k;
  x.setTransform(0.5, 0, 0, 1, 16, 0);
  x.fillRect(-32, 0, 128, 128);
  const phare = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0.05, 8.5),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  );
  phare.visible = false;
  root.add(phare);
  root.visible = false;
  installLampLight(root);
  return { root, pivot, roue, phare };
}

// --- Sons ---------------------------------------------------------------------------------------

/** Roulement des pneus, roue libre et sonnette. Suit le réglage « Sons de la ville ». */
function creeSons(reglage) {
  let ctx = null;
  let sortie = null;
  let pneus = null;
  let filtre = null;
  let bruit = null;
  let clic = 0;
  let vent = null;
  let gomme = null;
  function ouvre() {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    if (!ctx) {
      ctx = new Ctor();
      sortie = ctx.createGain();
      sortie.connect(ctx.destination);
      bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = bruit.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = bruit;
      src.loop = true;
      filtre = ctx.createBiquadFilter();
      filtre.type = 'bandpass';
      filtre.Q.value = 0.6;
      pneus = ctx.createGain();
      pneus.gain.value = 0;
      src.connect(filtre).connect(pneus).connect(sortie);
      const voie = (type, frequence, q) => {
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        f.type = type;
        f.frequency.value = frequence;
        f.Q.value = q;
        g.gain.value = 0;
        src.connect(f).connect(g).connect(sortie);
        return g;
      };
      vent = voie('bandpass', 620, 0.4);
      gomme = voie('bandpass', 1500, 2.2);
      src.start();
    }
    ctx.resume();
  }
  const actif = () => ctx?.state === 'running' && reglage.on;
  function sonne() {
    if (!actif()) return;
    for (const debut of [0, 0.17]) {
      for (const [f, a, duree] of [[2050, 0.16, 1.1], [3420, 0.08, 0.7], [5560, 0.045, 0.4]]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const t0 = ctx.currentTime + debut;
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(a, t0 + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + duree);
        osc.connect(g).connect(sortie);
        osc.start(t0);
        osc.stop(t0 + duree + 0.05);
      }
    }
  }
  function choc(force) {
    if (!actif()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.14);
    g.gain.setValueAtTime(0.32 * force, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(sortie);
    osc.start(now);
    osc.stop(now + 0.2);
  }
  function update(v, pedale, dt, glisse) {
    if (!ctx) return;
    const now = ctx.currentTime;
    sortie.gain.setTargetAtTime(reglage.on ? reglage.volume : 0, now, 0.05);
    if (!actif()) return;
    pneus.gain.setTargetAtTime(0.11 * borne(v / V_MAX, 0, 1) ** 1.3, now, 0.12);
    filtre.frequency.setTargetAtTime(320 + v * 95, now, 0.15);
    vent.gain.setTargetAtTime(0.16 * borne((v - 3) / 9, 0, 1) ** 2, now, 0.25);
    gomme.gain.setTargetAtTime(0.3 * glisse, now, 0.04);
    // Cliquetis de roue libre quand on ne pédale plus
    clic = pedale || v < 0.6 ? 0 : clic + dt * v * 5;
    if (clic < 1) return;
    clic = 0;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    const h = ctx.createBiquadFilter();
    h.type = 'highpass';
    h.frequency.value = 3800;
    s.buffer = bruit;
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.014);
    s.connect(h).connect(g).connect(sortie);
    s.start(now, Math.random() * 1.8, 0.02);
  }
  return { ouvre, sonne, choc, update, coupe: () => ctx?.suspend() };
}

// --- Mode ---------------------------------------------------------------------------------------

const TOUCHES = {
  ArrowUp: 'haut', KeyW: 'haut', ArrowDown: 'bas', KeyS: 'bas',
  ArrowLeft: 'gauche', KeyA: 'gauche', ArrowRight: 'droite', KeyD: 'droite',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};

export function createBikeMode({ scene, camera, controller, canvas, cityLife, lighting, sons, assets, onStart, onEnd }) {
  const $ = (id) => document.getElementById(id);
  const hud = $('velo-hud');
  const btnOuvrir = $('btn-velo');
  const state = {
    active: false, auto: false, souris: false, x: 0, y: 0, z: 0, yaw: 0, v: 0, cap: 0, braquage: 0, penche: 0, derape: 0,
    pedale: false, pente: 0, rue: '', lieu: null, distance: 0, temps: 0,
  };
  // Ce que voient les voitures et les passants (js/circulation.js)
  const presence = { x: 0, y: 0, z: 0, yaw: 0, v: 0, sonne: 0 };
  const touches = { haut: false, bas: false, gauche: false, droite: false, sprint: false };
  const pointeur = { id: null, x: 0, y: 0, axe: 0, boutons: 0 };
  const regard = { yaw: 0, pitch: 0, repos: 0 };
  const P = { x: 0, z: 0, yaw: 0 };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const audio = creeSons(sons.state);
  let velo = null;
  let terrain = null;
  let carte = null;
  let but = null; // destination choisie sur la carte : { x, z, file: [[rue, sens]…] }
  let trace = [];
  const secousse = { h: 0, v: 0 };
  let surRoute = true;
  let dernierChoc = 0;
  let noyade = 0;
  let avant = null;
  let graphe = null;
  let proches = [];
  let ponts = [];
  let portes = [];
  let sol = null; // carrefours et chemins au sol
  let tousDecks = null; // tabliers des ponts, relevés une fois
  const ancre = { x: Infinity, z: 0 };
  let horloge = 0;
  let lecture = 0;
  let rafraichit = 0;
  const arret = { x: 0, z: 0, t: 0 };
  let bloque = 0;
  let trajet = null; // balade tranquille : { file: [[rue, sens]…], s, carrefour, vus, amorce }
  let finMessage = 0;
  let finLieu = 0;
  let tablier = null; // pont sous les roues : { h, … } ou null

  // --- Chaussée ---

  function ruesAutour(x, z) {
    if (Math.hypot(x - ancre.x, z - ancre.z) < 12) return proches;
    Object.assign(ancre, { x, z });
    const reseau = cityLife.getNetwork();
    const { grid } = reseau.roads;
    const vues = new Set();
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const e of grid.get(`${cx + a},${cz + b}`) || []) if (!e.eau) vues.add(e);
    proches = [];
    ponts = [];
    portes = [];
    const passerelles = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const e of reseau.paths.grid.get(`${cx + a},${cz + b}`) || []) if (!e.interdit && enHauteur(e)) passerelles.add(e);
    const voisins = decks().filter((e) => Math.hypot(e.x - x, e.z - z) < e.len / 2 + 150);
    /** Un pont dessiné couvre déjà cette voie : son tablier fait foi. */
    const couvert = (e) => voisins.some((q) => {
      // Une rue qui quitte le pont par le côté garde sa propre rampe
      for (let k = 0; k < e.pts.length; k += 2) if (surAxe(q, e.pts[k], e.pts[k + 1]) > q.large - 1) return false;
      return true;
    });
    for (const e of vues) {
      const double = enHauteur(e) && couvert(e);
      for (let k = 1; k < e.at.length; k++) {
        const s = { e, k, ax: e.pts[k * 2 - 2], az: e.pts[k * 2 - 1], bx: e.pts[k * 2], bz: e.pts[k * 2 + 1], l: e.left, r: e.right };
        const m = 45;
        if (Math.min(s.ax, s.bx) - m < x && Math.max(s.ax, s.bx) + m > x && Math.min(s.az, s.bz) - m < z && Math.max(s.az, s.bz) + m > z) proches.push(s);
        if (e.haut && !double) ponts.push(s);
      }
    }
    for (const e of voisins) {
      portes.push(...e.portes);
      for (let k = 1; k < e.at.length; k++) ponts.push({ e, k, ax: e.pts[k * 2 - 2], az: e.pts[k * 2 - 1], bx: e.pts[k * 2], bz: e.pts[k * 2 + 1], l: e.left, r: e.left });
    }
    for (const e of passerelles) {
      if (couvert(e)) continue;
      for (let k = 1; k < e.at.length; k++) ponts.push({ e, k, ax: e.pts[k * 2 - 2], az: e.pts[k * 2 - 1], bx: e.pts[k * 2], bz: e.pts[k * 2 + 1], l: 0.6, r: 0.6 });
    }
    for (const e of [...vues, ...passerelles]) if (e.haut && !couvert(e)) portes.push(...entrees(e, reseau));
    return proches;
  }
  /** Distance d'un point à l'axe d'une voie. */
  function surAxe(e, x, z) {
    let d = Infinity;
    for (let k = 2; k < e.pts.length; k += 2) {
      const dx = e.pts[k] - e.pts[k - 2];
      const dz = e.pts[k + 1] - e.pts[k - 1];
      const f = borne(((x - e.pts[k - 2]) * dx + (z - e.pts[k - 1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      d = Math.min(d, Math.hypot(x - e.pts[k - 2] - dx * f, z - e.pts[k - 1] - dz * f));
    }
    return d;
  }
  /** Tabliers des ponts tels qu'ils sont dessinés, y compris là où aucune rue n'est relevée (passerelles, pont d'Iéna…). */
  function decks() {
    if (tousDecks) return tousDecks;
    tousDecks = [];
    for (const { pts, L, large, milieu: [x, z, h] } of tabliers()) {
      if (h < 0.6 || Math.abs((tablierA(x, z) ?? -9) - h) > 0.1) continue; // ponceau plat, ou doublé par un pont modélisé à la main
      const e = { pts: [], at: [0], heights: [], len: L, left: Math.max(0.6, large - 3.1), large, x, z, haut: true };
      pts.forEach(([px, pz, y], i) => {
        e.pts.push(px, pz);
        e.heights.push(y);
        if (i) e.at.push(e.at[i - 1] + Math.hypot(px - pts[i - 1][0], pz - pts[i - 1][1]));
      });
      const n = pts.length;
      e.portes = [[0, 1], [n - 1, n - 2]].map(([i, j]) => {
        const l = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) || 1;
        return { x: pts[i][0], z: pts[i][1], h: pts[i][2], ux: (pts[j][0] - pts[i][0]) / l, uz: (pts[j][1] - pts[i][1]) / l, large: e.left + 1.5 };
      });
      tousDecks.push(e);
    }
    return tousDecks;
  }
  function enHauteur(e) {
    if (e.haut === undefined) e.haut = Boolean(e.heights) && !e.eau && Math.max(...e.heights) > 1.2;
    return e.haut;
  }
  /** Entrées d'un pont : bouts du tablier reliés à une rue au sol. (ux, uz) pointe vers le tablier. */
  function entrees(e, reseau) {
    if (e.portes) return e.portes;
    e.portes = [];
    const route = reseau.roads.edges[e.id] === e;
    if (!sol) {
      sol = { roads: new Set(), paths: new Set() };
      for (const n of ['roads', 'paths']) {
        for (const f of reseau[n].edges) {
          if (f.eau) continue;
          const auSol = (i) => !f.heights || !enHauteur(f) || f.heights[i] - getParisElevation(f.pts[i * 2], f.pts[i * 2 + 1]) < 0.8;
          if (auSol(0)) sol[n].add(f.a);
          if (auSol(f.at.length - 1)) sol[n].add(f.b);
        }
      }
    }
    const n = e.at.length;
    for (const [noeud, i, j] of [[e.a, 0, 1], [e.b, n - 1, n - 2]]) {
      const h = e.heights[i];
      const x = e.pts[i * 2];
      const z = e.pts[i * 2 + 1];
      if (!sol[route ? 'roads' : 'paths'].has(noeud)) continue;
      const l = Math.hypot(e.pts[j * 2] - x, e.pts[j * 2 + 1] - z) || 1;
      e.portes.push({ x, z, h, ux: (e.pts[j * 2] - x) / l, uz: (e.pts[j * 2 + 1] - z) / l, large: (route ? Math.max(e.left, e.right) : 0.6) + 1.5 });
    }
    return e.portes;
  }

  /** Tablier de pont à la hauteur du vélo. d : distance hors du tablier, (bx, bz) : le point du bord. */
  function tablierSous(x, z) {
    ruesAutour(x, z);
    let mieux = null;
    // Du sol, on ne monte que par les bouts ; une fois sur le tablier, on y reste
    const sol0 = getParisElevation(state.x, state.z);
    const permis = state.y - sol0 > 1.2 ? NIVEAU : MARCHE;
    for (const s of ponts) {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const f0 = ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1);
      const f = borne(f0, 0, 1);
      const h = s.e.heights[s.k - 1] + (s.e.heights[s.k] - s.e.heights[s.k - 1]) * f;
      if (h - state.y > permis || state.y - h > 6) continue;
      const px = s.ax + dx * f;
      const pz = s.az + dz * f;
      const m = Math.hypot(x - px, z - pz);
      const large = ((x - px) * -dz + (z - pz) * dx > 0 ? s.r : s.l) + 1.5;
      // Au-delà du bout du pont, on n'est plus dessus
      const bout = (f0 < 0 && s.k === 1) || (f0 > 1 && s.k === s.e.at.length - 1);
      const long = bout ? Math.abs(f0 - f) * Math.hypot(dx, dz) : 0;
      const d = Math.hypot(long, Math.max(0, Math.sqrt(Math.max(0, m * m - long * long)) - large));
      const bas = h - sol0 < 0.5 ? 1 : 0;
      if (!mieux || d < mieux.d - 1e-6 || (d < mieux.d + 1e-6 && (bas < mieux.bas || (bas === mieux.bas && m < mieux.m)))) {
        const g = Math.min(1, large / (m || 1));
        mieux = { h, d, m, bas, axe: Math.atan2(dx, dz), bx: px + (x - px) * g, bz: pz + (z - pz) * g };
      }
    }
    return mieux;
  }
  /** Vrai à l'entrée d'un pont, quand on roule dans son axe : là, pas de parapet. */
  function auBout(x, z) {
    return portes.some((p) => Math.abs((p.x - x) * p.ux + (p.z - z) * p.uz) < 8
      && Math.abs((x - p.x) * p.uz - (z - p.z) * p.ux) < p.large + 1
      && Math.abs(Math.sin(state.cap) * p.ux + Math.cos(state.cap) * p.uz) > 0.7);
  }
  /** Hauteur de la rampe qui monte à l'entrée d'un pont, ou null. Celui qui la coupe en travers reste au sol. */
  function rampe(x, z) {
    let haut = null;
    for (const p of portes) {
      const long = (p.x - x) * p.ux + (p.z - z) * p.uz; // distance avant l'entrée
      const cote = Math.abs((x - p.x) * p.uz - (z - p.z) * p.ux);
      const g = getParisElevation(x, z);
      const L = (p.h - g) / RAMPE;
      if (long < 0 || long > L || cote > p.large) continue;
      const axe = Math.abs(Math.sin(state.yaw) * p.ux + Math.cos(state.yaw) * p.uz);
      const h = p.h - (p.h - g) * (long / L);
      if (axe < 0.55 && state.y - g < 1) continue;
      if (haut === null || h > haut) haut = h;
    }
    return haut;
  }

  /** Rue la plus proche ; depasse > 0 si le point est hors de toute chaussée, avec le point du bord. L'axe est en (px, pz). */
  function chaussee(x, z, partout = false) {
    let dedans = null;
    let bord = null;
    for (const s of ruesAutour(x, z)) {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const l2 = dx * dx + dz * dz || 1;
      const f = borne(((x - s.ax) * dx + (z - s.az) * dz) / l2, 0, 1);
      const px = s.ax + dx * f;
      const pz = s.az + dz * f;
      const d = Math.hypot(x - px, z - pz);
      if (!partout && Math.abs((s.e.haut ? s.e.heights[s.k - 1] + (s.e.heights[s.k] - s.e.heights[s.k - 1]) * f : getParisElevation(px, pz)) - state.y) > NIVEAU) continue;
      const aDroite = (x - px) * -dz + (z - pz) * dx > 0;
      const large = f > 0 && f < 1 ? (aDroite ? s.r : s.l) : Math.min(s.l, s.r);
      const depasse = d - large;
      if (depasse <= 0) {
        if (!dedans || d < dedans.d) dedans = { s, f, d, depasse: 0, x, z, px, pz };
      } else if (!dedans && (!bord || depasse < bord.depasse)) {
        bord = { s, f, d, depasse, px, pz, x: px + ((x - px) / d) * large, z: pz + ((z - pz) / d) * large };
      }
    }
    return dedans || bord;
  }

  function hauteur(c, x, z) {
    if (tablier && tablier.d < 0.5) return tablier.h;
    const r = rampe(x, z);
    if (r !== null) return r;
    const h = c && c.depasse < 3 && !c.s.e.haut ? c.s.e.heights : null; // petit pont presque plat
    return h ? h[c.s.k - 1] + (h[c.s.k] - h[c.s.k - 1]) * c.f : getParisElevation(x, z);
  }
  /** Pente de la rue dans l'axe du vélo, en radians ; > 0 : ça monte. */
  function penteRue() {
    const sx = Math.sin(state.yaw) * 0.9;
    const sz = Math.cos(state.yaw) * 0.9;
    return Math.atan2(getParisElevation(state.x + sx, state.z + sz) - getParisElevation(state.x - sx, state.z - sz), 1.8);
  }
  /** Pose le vélo sur la voie c, à la bonne hauteur. */
  function pose(c, yaw) {
    const axe = Math.atan2(c.s.bx - c.s.ax, c.s.bz - c.s.az);
    const cap = Math.cos(ecart(axe, yaw)) >= 0 ? axe : axe + Math.PI;
    Object.assign(state, { x: c.px, z: c.pz, yaw: cap, cap, v: 0, braquage: 0, pente: 0 });
    const h = c.s.e.haut ? c.s.e.heights : null;
    state.y = h ? h[c.s.k - 1] + (h[c.s.k] - h[c.s.k - 1]) * c.f : getParisElevation(c.px, c.pz);
    tablier = tablierSous(c.px, c.pz);
    state.y = hauteur(c, c.px, c.pz) + 0.05;
    if (!h) state.pente = borne(penteRue(), -0.6, 0.6);
  }

  /** En balade tranquille, distance libre devant la roue : voitures, et passants qui ne se sont pas écartés. */
  function devant() {
    const sx = Math.sin(state.yaw);
    const sz = Math.cos(state.yaw);
    let libre = Infinity;
    for (const c of cityLife.cars) {
      if (!c.alive || Math.abs(c.y - state.y) > NIVEAU) continue;
      const dx = c.x - state.x;
      const dz = c.z - state.z;
      if (Math.abs(dx) > 16 || Math.abs(dz) > 16) continue;
      const long = dx * sx + dz * sz;
      const cote = Math.abs(dx * sz - dz * sx);
      const align = Math.abs(Math.cos(c.yaw - state.yaw));
      const profond = c.half * align + 0.9 * (1 - align);
      const large = 0.9 * align + c.half * (1 - align) + 0.25;
      if (long > 0 && cote < large) libre = Math.min(libre, long - profond - 1.5);
    }
    for (const w of cityLife.walkers) {
      if (!w.alive || Math.abs(w.y - state.y) > NIVEAU) continue;
      const dx = w.x - state.x;
      const dz = w.z - state.z;
      const long = dx * sx + dz * sz;
      if (long > 0 && long < 10 && Math.abs(dx * sz - dz * sx) < 0.6) libre = Math.min(libre, long - 1.7);
    }
    return libre;
  }

  // --- Balade tranquille ---

  const finDe = ([e, dir]) => (dir > 0 ? e.b : e.a);
  function sorties(pas) {
    return cityLife.getNetwork().roads.out[finDe(pas)].filter(([e]) => e !== pas[0] && !e.eau);
  }
  const virage = (de, vers) => {
    const a = pointRue(de[0], de[1], de[0].len, 0, P).yaw;
    return -ecart(pointRue(vers[0], vers[1], 0, 0, P).yaw, a); // > 0 : à droite
  };
  function attrait(de, vers) {
    const e = vers[0];
    return (Math.cos(virage(de, vers)) + 1.25)
      * [0.35, 0.5, 0.9, 1.2, 0.05][e.kind]
      * (sorties(vers).length ? 1 : 0.02) * (trajet.vus.has(e) ? 0.05 : 1)
      * (0.35 + Math.random());
  }
  /** Prévoit la route jusqu'après le prochain vrai carrefour. */
  function prevoit(choix = null) {
    const { file } = trajet;
    if (choix !== null) {
      file.length = trajet.carrefour + 1;
      but = null;
    }
    trajet.carrefour = -1;
    for (let i = 0; i < 24; i++) {
      if (i + 1 >= file.length) {
        const de = file[i];
        const options = sorties(de);
        if (!options.length) {
          file.push([de[0], -de[1]]); // impasse : demi-tour
        } else if (choix !== null && options.length > 1) {
          const visee = { gauche: -Math.PI / 2, droit: 0, droite: Math.PI / 2 }[choix];
          file.push(options.reduce((a, b) => (Math.abs(ecart(virage(de, b), visee)) < Math.abs(ecart(virage(de, a), visee)) ? b : a)));
          choix = null;
        } else {
          file.push(options.map((o) => [o, attrait(de, o)]).reduce((a, b) => (b[1] > a[1] ? b : a))[0]);
        }
      }
      if (sorties(file[i]).length > 1) {
        trajet.carrefour = i;
        break;
      }
    }
    afficheSuite();
  }
  /** Rue où l'on est, sens le plus proche du cap, et distance déjà parcourue dessus. */
  function rueActuelle() {
    const c = chaussee(state.x, state.z);
    if (!c) return null;
    const { e, k } = c.s;
    const s = e.at[k - 1] + (e.at[k] - e.at[k - 1]) * c.f;
    const dir = Math.cos(ecart(pointRue(e, 1, s, 0, P).yaw, state.yaw)) >= 0 ? 1 : -1;
    return { c, e, dir, s: dir > 0 ? s : e.len - s };
  }
  function commenceTrajet() {
    const ici = rueActuelle();
    if (!ici) return;
    let file = [[ici.e, ici.dir]];
    let { s } = ici;
    if (but) {
      calculeRoute();
      if (but.file.length) {
        file = but.file.slice();
        if (file[0][0] === ici.e && file[0][1] !== ici.dir) s = ici.e.len - s;
      }
    }
    trajet = { file, s, carrefour: -1, vus: new Set([ici.e]), amorce: null };
    // Loin de toute rue (place, rue piétonne) : rejoindre d'abord la chaussée par les chemins piétons
    if (ici.c.depasse > 5 && graphe) {
      const pts = graphe.routeBetweenPoints(state.x, state.z, ici.c.px, ici.c.pz).points;
      if (pts?.length > 1) trajet.amorce = { pts: [...pts, { x: ici.c.px, z: ici.c.pz }], k: 0 };
    }
    prevoit();
  }

  // --- Destination choisie sur la carte ---

  let voisins = null;
  /** Plus court chemin par les rues, dans les deux sens : à vélo, on remonte les sens uniques. */
  function calculeRoute() {
    const ici = rueActuelle();
    if (!ici || !but) return;
    const { roads } = cityLife.getNetwork();
    if (!voisins) {
      voisins = roads.out.map(() => []);
      for (const e of roads.edges) {
        if (e.eau) continue;
        voisins[e.a].push([e, 1]);
        voisins[e.b].push([e, -1]);
      }
    }
    const cout = new Map();
    const venu = new Map();
    const tas = [];
    const pousse = (c, n) => {
      let i = tas.push([c, n]) - 1;
      while (i > 0 && tas[(i - 1) >> 1][0] > tas[i][0]) {
        [tas[i], tas[(i - 1) >> 1]] = [tas[(i - 1) >> 1], tas[i]];
        i = (i - 1) >> 1;
      }
    };
    const tire = () => {
      const tete = tas[0];
      const fin = tas.pop();
      if (tas.length) {
        tas[0] = fin;
        for (let i = 0; ;) {
          let m = i;
          for (const j of [2 * i + 1, 2 * i + 2]) if (j < tas.length && tas[j][0] < tas[m][0]) m = j;
          if (m === i) break;
          [tas[i], tas[m]] = [tas[m], tas[i]];
          i = m;
        }
      }
      return tete;
    };
    const depart = (n, c, pas) => {
      if (c >= (cout.get(n) ?? Infinity)) return;
      cout.set(n, c);
      venu.set(n, [pas, -1]);
      pousse(c, n);
    };
    const { e, dir, s } = ici;
    // Un demi-tour au départ coûte un petit détour
    depart(finDe([e, dir]), e.len - s, [e, dir]);
    depart(finDe([e, -dir]), s + 25, [e, -dir]);
    const { rue } = but;
    but.file = [];
    if (rue === e) {
      but.file = [[e, but.s > (dir > 0 ? s : e.len - s) ? 1 : -1]];
      return;
    }
    let arrivee = -1;
    while (tas.length) {
      const [c, n] = tire();
      if (c > cout.get(n)) continue;
      if (n === rue.a || n === rue.b) {
        arrivee = n;
        break;
      }
      for (const [r2, d2] of voisins[n]) {
        const m = d2 > 0 ? r2.b : r2.a;
        const total = c + r2.len * [1.25, 1.1, 1, 1, 1.6][r2.kind];
        if (total < (cout.get(m) ?? Infinity)) {
          cout.set(m, total);
          venu.set(m, [[r2, d2], n]);
          pousse(total, m);
        }
      }
    }
    if (arrivee < 0) return;
    const file = [[rue, arrivee === rue.a ? 1 : -1]];
    for (let n = arrivee; n >= 0;) {
      const [pas, avantN] = venu.get(n);
      if (pas[0] !== rue) file.unshift(pas);
      n = avantN;
    }
    but.file = file;
  }
  /** Rue la plus proche d'un point quelconque ; au milieu d'un parc ou du fleuve, cherche de plus en plus loin. */
  function rueProche(x, z, max) {
    let mieux = null;
    for (let r = 0; !mieux && r <= max; r += 60) {
      for (let a = 0; a < (r ? 6.28 : 0.1); a += 0.785) {
        ancre.x = Infinity;
        const c = chaussee(x + Math.cos(a) * r, z + Math.sin(a) * r, true);
        if (!c) continue;
        const d = Math.hypot(c.px - x, c.pz - z);
        if (!mieux || d < mieux.loin) mieux = { ...c, loin: d };
      }
    }
    ancre.x = Infinity;
    return mieux;
  }
  function choisitBut(x, z) {
    const c = rueProche(x, z, 240);
    if (!c) {
      message(t('bikeNoStreet'), 4);
      return;
    }
    const { e, k } = c.s;
    but = { x: c.px, z: c.pz, rue: e, s: e.at[k - 1] + (e.at[k] - e.at[k - 1]) * c.f, file: [] };
    calculeRoute();
    if (!but.file.length) {
      but = null;
      message(t('bikeNoStreet'), 4);
      return;
    }
    if (state.auto) commenceTrajet();
    message(t(state.auto ? 'bikeGoalAuto' : 'bikeGoal', { d: longueurRoute() }), 6);
  }
  function longueurRoute() {
    const pts = pointsRoute();
    let l = 0;
    for (let i = 2; i < pts.length; i += 2) l += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
    return l < 1000 ? `${Math.round(l / 10) * 10} m` : `${(l / 1000).toFixed(1).replace('.', isEn() ? '.' : ',')} km`;
  }
  /** Tracé bleu de la carte : du vélo jusqu'au but, ou jusqu'après le prochain carrefour en balade tranquille. */
  function pointsRoute() {
    const file = but ? but.file : state.auto && trajet ? trajet.file.slice(0, trajet.carrefour + 2) : null;
    const pts = [state.x, state.z];
    if (!file?.length) return pts;
    const ici = chaussee(state.x, state.z);
    file.forEach(([e, dir], i) => {
      const n = e.at.length;
      let de = 0;
      let a = e.len;
      if (i === 0) {
        const s = ici && ici.s.e === e ? e.at[ici.s.k - 1] + (e.at[ici.s.k] - e.at[ici.s.k - 1]) * ici.f : dir > 0 ? 0 : e.len;
        if (dir > 0) de = s;
        else a = s;
      }
      if (but && i === file.length - 1) {
        if (dir > 0) a = but.s;
        else de = but.s;
      }
      for (let j = 0; j < n; j++) {
        const k = dir > 0 ? j : n - 1 - j;
        if (e.at[k] >= de && e.at[k] <= a) pts.push(e.pts[k * 2], e.pts[k * 2 + 1]);
      }
    });
    if (but) pts.push(but.x, but.z);
    return pts;
  }
  function suitRoute() {
    if (!but) return;
    if (Math.hypot(but.x - state.x, but.z - state.z) < 11) {
      but = null;
      if (state.auto) {
        state.auto = false;
        trajet = null;
        syncBoutons();
      }
      message(t('bikeArrived'), 6);
      return;
    }
    // Avance dans la liste, ou recalcule si l'on a pris un autre chemin
    const c = chaussee(state.x, state.z);
    if (!c || c.depasse > 8) return;
    const i = but.file.slice(0, 4).findIndex(([e]) => e === c.s.e);
    if (i > 0) but.file.splice(0, i);
    else if (i < 0 && c.d < 6 && !state.auto) calculeRoute();
  }

  /** Le lièvre : un point qui reste quelques mètres devant le vélo, sur sa route. */
  function lievre() {
    const avance = 2.6 + state.v * 0.55;
    const { amorce } = trajet;
    if (amorce) {
      while (amorce.k < amorce.pts.length && Math.hypot(amorce.pts[amorce.k].x - state.x, amorce.pts[amorce.k].z - state.z) < 3.2) amorce.k++;
      if (amorce.k < amorce.pts.length) return amorce.pts[amorce.k];
      trajet.amorce = null;
      const ici = rueActuelle();
      if (ici && !but) Object.assign(trajet, { file: [[ici.e, ici.dir]], s: ici.s });
      prevoit();
    }
    for (let i = 0; i < 60; i++) {
      const [e, dir] = trajet.file[0];
      const w = largeurs(e);
      const [g, d] = dir > 0 ? [w.l, w.r] : [w.r, w.l];
      const lat = e.oneway ? borne((d - g) / 2 + 0.3, -g, d) : Math.max(0.2, d - 0.35);
      pointRue(e, dir, trajet.s, lat, P);
      if (Math.hypot(P.x - state.x, P.z - state.z) >= avance) return P;
      trajet.s += 0.3;
      if (trajet.s > e.len) {
        trajet.s = 0;
        trajet.file.shift();
        trajet.vus.add(trajet.file[0]?.[0]);
        if (trajet.vus.size > 60) trajet.vus.delete(trajet.vus.values().next().value);
        prevoit();
      }
    }
    return P;
  }

  // --- Conduite ---

  function commandes() {
    const c = { gaz: touches.haut, frein: touches.bas, sprint: touches.sprint, tourne: (touches.droite ? 1 : 0) - (touches.gauche ? 1 : 0) };
    if (state.souris) {
      c.gaz ||= Boolean(pointeur.boutons & 1);
      c.frein ||= Boolean(pointeur.boutons & 2);
      const a = Math.abs(pointeur.axe) < 0.04 ? 0 : pointeur.axe;
      if (!c.tourne) c.tourne = borne(Math.sign(a) * Math.abs(a) ** 1.3 * 1.7, -1, 1);
    }
    return c;
  }

  function roule(dt) {
    let { gaz, frein, sprint, tourne } = commandes();
    let glisse = false;
    if (state.auto) {
      const libre = devant();
      bloque = libre < 0.4 || (state.v < 0.4 && !trajet.rouge) ? bloque + dt : Math.max(0, bloque - dt * 0.5);
      // Face à face dans une rue étroite : passer doucement plutôt que rester coincé
      const plafond = bloque > 5 ? 1.2 : libre < Infinity ? (libre <= 0.1 ? 0 : Math.sqrt(2 * 3 * libre)) : Infinity;
      const p = lievre();
      const d = ecart(Math.atan2(p.x - state.x, p.z - state.z), state.yaw);
      tourne = borne(-d * 2.2, -1, 1);
      let vise = Math.min(V_BALADE * (1 - 0.6 * Math.min(1, Math.abs(d) / 0.9)), plafond);
      const [e, dir] = trajet.file[0];
      const reste = e.len - trajet.s;
      trajet.rouge = !trajet.amorce && reste > 1.5 && reste < 16 && Boolean(trajet.file[1]) && cityLife.isRedAt(e, dir, Math.abs(virage(trajet.file[0], trajet.file[1])));
      if (trajet.rouge) vise = Math.min(vise, reste < 3 ? 0 : Math.sqrt(2 * 1.6 * (reste - 3)));
      gaz = vise > state.v - 0.1 && state.v > 0.2;
      state.v += borne(vise - state.v, -4 * dt, 1.8 * dt);
    } else {
      bloque = 0;
      const max = sprint ? V_SPRINT : V_MAX;
      // Freiner en tournant fait chasser la roue arrière
      glisse = frein && state.v > 3.2 && Math.abs(tourne) > 0.4;
      if (gaz && !frein) {
        if (state.v < max) state.v += (state.v < 0 ? 6 : (sprint ? 4.6 : 3.7) * (1 - Math.max(0, state.v) / (max * 1.04)) + 0.12) * dt;
        else state.v -= 1.1 * dt;
      } else if (frein) state.v = state.v > 0 ? Math.max(0, state.v - (glisse ? 3 : 7.5) * dt) : Math.max(-1.6, state.v - 2.4 * dt);
      else state.v = state.v > 0 ? Math.max(0, state.v - (0.14 + 0.009 * state.v * state.v) * dt) : Math.min(0, state.v + 3 * dt);
      // Le relief se sent : on file en descente, on peine en montée
      if (Math.abs(state.v) > 0.5) {
        const sx = Math.sin(state.cap);
        const sz = Math.cos(state.cap);
        const pente = (getParisElevation(state.x + sx * 4, state.z + sz * 4) - getParisElevation(state.x - sx * 4, state.z - sz * 4)) / 8;
        state.v -= borne(pente, -0.12, 0.12) * 5 * dt;
      }
    }
    state.pedale = gaz && !frein;
    state.derape += ((glisse ? 1 : 0) - state.derape) * (1 - Math.exp(-dt * 9));

    // Le guidon répond tout de suite ; plus on roule vite, plus le virage s'élargit
    state.braquage += (tourne - state.braquage) * (1 - Math.exp(-dt * (tourne ? 8.5 : 11)));
    const allure = Math.abs(state.v);
    // À l'arrêt, on pose le pied et on oriente le vélo sur place
    const cadence = Math.min(2, 7.4 / Math.max(1, allure)) * (0.72 + 0.28 * Math.min(1, allure / 2));
    const rotation = -state.braquage * cadence * (1 + state.derape * 0.9) * (state.v < -0.05 ? -1 : 1);
    state.yaw += rotation * dt;
    // Le vélo va où pointe la roue ; en dérapage, il continue un instant sur sa lancée
    state.cap += ecart(state.yaw, state.cap) * (1 - Math.exp(-dt * (16 - 13.4 * state.derape)));

    const vx = Math.sin(state.cap);
    const vz = Math.cos(state.cap);
    const c0 = chaussee(state.x, state.z);
    const enHaut = Boolean(tablier) && tablier.d < 0.5;
    const pont = enHaut || state.y - getParisElevation(state.x, state.z) > 0.6 || (Boolean(c0) && c0.depasse < (c0.s.e.heights ? 3 : 0));
    const n = terrain.deplace(state.x + vx * state.v * dt, state.z + vz * state.v * dt, state, cityLife.getNetwork(), state.auto ? null : cityLife.cars, pont && { haut: enHaut && state.y - getParisElevation(state.x, state.z) > 0.3 });
    // Sur un pont, le parapet retient le vélo ; on n'en descend que par ses bouts
    const suivant = tablierSous(n.x, n.z);
    const deBiais = Boolean(suivant) && Math.abs(Math.cos(suivant.axe - state.cap)) < 0.7;
    if (!enHaut && suivant && suivant.d < 0.5 && suivant.h - state.y > (deBiais ? 0.6 : 1.3)) {
      // Contre le flanc du pont, là où il est trop bas pour passer dessous
      const l = Math.hypot(n.x - state.x, n.z - state.z) || 1;
      Object.assign(n, { x: state.x, z: state.z, nx: (state.x - n.x) / l, nz: (state.z - n.z) / l, choc: true });
    } else if (enHaut && suivant?.d > 0 && state.y - getParisElevation(n.x, n.z) > 0.6 && !(auBout(n.x, n.z) && (!terrain.dansEau(n.x, n.z) || chaussee(n.x, n.z)?.depasse <= 0))) {
      const l = Math.hypot(suivant.bx - n.x, suivant.bz - n.z) || 1;
      if (l < 3) Object.assign(n, { x: suivant.bx, z: suivant.bz, nx: (suivant.bx - n.x) / l, nz: (suivant.bz - n.z) / l, choc: true });
    }
    if (n.choc) {
      const face = -(vx * n.nx + vz * n.nz) * Math.sign(state.v || 1);
      if (face > 0.72 && allure > 1) {
        // De face : on rebondit un peu
        const force = borne(allure / V_MAX, 0.2, 1);
        if (dernierChoc <= 0) audio.choc(force);
        dernierChoc = 0.35;
        secousse.v += 0.35 * force;
        state.v *= -0.22;
      } else if (face > 0) {
        // De biais : on glisse le long, la roue se remet dans l'axe du mur
        const le = Math.atan2(vx + n.nx * face * Math.sign(state.v || 1), vz + n.nz * face * Math.sign(state.v || 1));
        const tour = ecart(le, state.cap) * Math.min(1, dt * 9);
        state.yaw += tour;
        state.cap += tour;
        state.v *= Math.exp(-dt * 1.6 * face);
      }
    }
    dernierChoc -= dt;
    // Tombé à l'eau depuis un pont : on repart de la rue la plus proche
    noyade = !pont && terrain.dansEau(state.x, state.z) ? noyade + dt : 0;
    if (noyade > 1.5) {
      noyade = 0;
      replace();
      return;
    }
    const dx = n.x - state.x;
    const dz = n.z - state.z;
    state.x = n.x;
    state.z = n.z;
    state.distance += Math.hypot(dx, dz);

    // Petite secousse en montant ou en descendant du trottoir
    tablier = tablierSous(state.x, state.z);
    const c = chaussee(state.x, state.z);
    const route = Boolean(c) && c.depasse <= 0;
    if (route !== surRoute) {
      surRoute = route;
      if (allure > 1.2) secousse.v += (route ? -0.16 : 0.2) * Math.min(1, allure / 5);
    }
    secousse.v += (-secousse.h * 260 - secousse.v * 17) * dt;
    secousse.h += secousse.v * dt;
    const y = hauteur(c, state.x, state.z) + (route ? 0.05 : 0.1);
    const monte = borne((y - state.y) * (1 - Math.exp(-dt * 14)), -10 * dt, 12 * dt);
    state.y += monte;
    const pas = Math.hypot(dx, dz);
    // Le vélo se cale sur la pente : celle de la rue, même à l'arrêt, ou celle de la rampe du pont que l'on monte
    const surRue = state.y - getParisElevation(state.x, state.z) < 0.4;
    const pente = surRue ? penteRue() : pas > 0.005 ? Math.atan2(monte, pas) * (state.v < 0 ? -1 : 1) : state.pente;
    state.pente += (borne(pente, -0.6, 0.6) - state.pente) * (1 - Math.exp(-dt * 9));
    const penche = Math.atan((-rotation * state.v) / 9.8) * 0.8 - state.derape * state.braquage * -0.12;
    state.penche += (penche - state.penche) * (1 - Math.exp(-dt * 7));

    // Trace orange sur la carte
    const m = trace.length;
    if (!m || Math.hypot(trace[m - 2] - state.x, trace[m - 1] - state.z) > 6) trace.push(state.x, state.z);
    if (trace.length > 1600) trace.splice(0, 200);
  }

  function poseCamera(dt) {
    horloge += dt * (state.pedale ? 1.1 + state.v * 0.45 : 0);
    const effort = state.pedale ? Math.min(1, state.v / 2) : 0;
    const danseuse = borne((state.v - V_MAX) / (V_SPRINT - V_MAX), 0, 1) * effort;
    const roulis = Math.sin(horloge * 3) * (0.006 + 0.02 * danseuse) * effort;
    const nuit = lighting.state.nightFactor;
    velo.root.position.set(state.x, state.y + secousse.h * 0.6, state.z);
    velo.root.rotation.set(-secousse.h * 0.5 - state.pente, state.yaw, state.penche + roulis * 2);
    velo.pivot.rotation.y = -state.braquage * (0.42 - 0.24 * Math.min(1, Math.abs(state.v) / V_MAX)) + state.derape * state.braquage * 0.5;
    velo.roue.rotation.x += (state.v * dt) / 0.35;
    velo.phare.visible = nuit > 0.35;
    velo.phare.material.opacity = nuit;

    regard.repos += dt;
    if (pointeur.id === null && regard.repos > 1.6 && Math.abs(state.v) > 0.8) {
      const k = Math.exp(-dt * 2.2);
      regard.yaw *= k;
      regard.pitch *= k;
    }
    const haut = OEIL + 0.05 * danseuse + Math.sin(horloge * 6) * 0.006 * effort + secousse.h;
    const lean = state.penche;
    // L'œil suit l'inclinaison du vélo (la droite est en -cos, +sin)
    camera.position.set(state.x - Math.cos(state.yaw) * Math.sin(lean) * haut, state.y + Math.cos(lean) * haut, state.z + Math.sin(state.yaw) * Math.sin(lean) * haut);
    // Le regard plonge dans le virage
    euler.set(-0.13 + state.pente * 0.8 + regard.pitch, state.yaw + Math.PI + regard.yaw - state.braquage * 0.14 * Math.min(1, Math.abs(state.v) / 3), -(lean * 0.7 + roulis));
    camera.quaternion.setFromEuler(euler);
    // La vue s'élargit avec la vitesse
    const fov = 64 + 13 * borne((state.v - 3) / (V_SPRINT - 3), 0, 1);
    if (Math.abs(fov - camera.fov) > 0.05) {
      camera.fov += (fov - camera.fov) * Math.min(1, dt * 4 + 0.01);
      camera.updateProjectionMatrix();
    }
  }

  // --- Affichage ---

  function message(texte, duree = 6) {
    $('velo-message').textContent = texte;
    $('velo-message').hidden = !texte;
    finMessage = horlogeMur() + duree;
  }
  const horlogeMur = () => performance.now() / 1000;

  function afficheSuite() {
    const zone = $('velo-suite');
    zone.hidden = !state.auto || !trajet || trajet.carrefour < 0;
    if (zone.hidden) return;
    const a = virage(trajet.file[trajet.carrefour], trajet.file[trajet.carrefour + 1]);
    const sens = a > 0.5 ? 'droite' : a < -0.5 ? 'gauche' : 'droit';
    zone.querySelectorAll('[data-sens]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sens === sens)));
  }
  function afficheLieu(l) {
    state.lieu = l;
    $('velo-lieu').hidden = !l;
    if (!l) return;
    const i = isEn() ? 5 : 3;
    $('velo-lieu-nom').textContent = l[i];
    $('velo-lieu-texte').textContent = l[i + 1];
  }
  function affiche() {
    $('velo-vitesse').textContent = Math.round(Math.abs(state.v) * 3.6);
    if (graphe) state.rue = graphe.nearestStreetName(state.x, state.z, state.yaw) || state.rue;
    $('velo-rue').textContent = state.rue || t('bikeStreetUnknown');
    const now = horlogeMur();
    if (!$('velo-message').hidden && now > finMessage) $('velo-message').hidden = true;
    let choisi = null;
    let part = 1;
    for (const l of TOUS_LIEUX) {
      const d = Math.hypot(l[0] - state.x, l[1] - state.z) / l[2];
      if (d < part) {
        part = d;
        choisi = l;
      }
    }
    if (choisi && choisi !== state.lieu) {
      afficheLieu(choisi);
      finLieu = now + 10;
    } else if (choisi) finLieu = Math.max(finLieu, now + 3);
    else if (state.lieu && now > finLieu) afficheLieu(null);
    // Balade tranquille qui n'avance plus depuis 12 secondes, hors feu rouge : rendre la main
    if (!state.auto || trajet?.rouge || Math.hypot(state.x - arret.x, state.z - arret.z) > 1.5) Object.assign(arret, { x: state.x, z: state.z, t: state.temps });
    else if (state.temps - arret.t > 12) {
      setAuto(false);
      message(t('bikeStuck'), 7);
    }
  }
  function syncBoutons() {
    $('velo-auto').setAttribute('aria-pressed', String(state.auto));
    $('velo-souris').setAttribute('aria-pressed', String(state.souris));
    canvas.classList.toggle('velo-souris', state.souris);
    afficheSuite();
  }

  /** Repose le vélo au milieu de la rue la plus proche. */
  function replace() {
    const c = chaussee(state.x, state.z) || chaussee(state.x, state.z, true);
    if (!c) return;
    pose(c, state.yaw);
    if (state.auto) commenceTrajet();
  }

  function setAuto(on) {
    if (on === state.auto) return;
    bloque = 0;
    state.auto = on;
    if (on) commenceTrajet();
    if (on && !trajet) state.auto = false;
    if (!on) trajet = null;
    message(t(state.auto ? 'bikeAutoOn' : 'bikeAutoOff'), 5);
    syncBoutons();
  }
  function setSouris(on) {
    state.souris = on;
    pointeur.boutons = 0;
    pointeur.id = null;
    if (on) message(t('bikeMouseHelp'), 7);
    syncBoutons();
  }
  function sonne() {
    presence.sonne = 1.6;
    audio.sonne();
  }

  // --- Point de départ ---

  const choix = $('velo-depart');
  function remplitDeparts() {
    const ici = choix.value;
    choix.replaceChildren(new Option(t('bikeStartChoose'), ''), new Option(t('bikeStartView'), 'vue'), ...DEPARTS.map((d) => new Option(d[isEn() ? 5 : 4], d[0])));
    choix.value = ici;
  }
  /** Pose le vélo à un départ de la liste, ou là où regardait la vue aérienne (« vue »). */
  function vaA(cle) {
    const d = DEPARTS.find((p) => p[0] === cle);
    const [x, z, yaw] = d ? [d[1], d[2], d[3]] : cle === 'vue' && avant ? [avant.cible.x, avant.cible.z, Math.atan2(avant.cible.x - avant.pos.x, avant.cible.z - avant.pos.z)] : DEPARTS[0].slice(1, 4);
    const c = rueProche(x, z, 600);
    if (!c) return false;
    pose(c, yaw);
    trace = [];
    but = null;
    state.rue = '';
    state.distance = 0;
    Object.assign(secousse, { h: 0, v: 0 });
    Object.assign(regard, { yaw: 0, pitch: 0, repos: 9 });
    surRoute = true;
    bloque = 0;
    afficheLieu(null);
    if (state.auto) commenceTrajet();
    try {
      if (d) localStorage.setItem(PREF_DEPART, cle);
    } catch {
      // Navigation privée : le départ n'est pas retenu
    }
    return true;
  }
  choix.addEventListener('change', () => {
    if (choix.value && !vaA(choix.value)) message(t('bikeNoStreet'), 5);
    choix.value = '';
    choix.blur();
  });

  // --- Entrée et sortie ---

  /** Contours de la ville, partagés avec le drone. */
  function prendTerrain() {
    terrain ||= createTerrain(assets);
    return terrain;
  }

  async function start() {
    if (state.active) return;
    if (!cityLife.getNetwork()) {
      btnOuvrir.disabled = true;
      for (let k = 0; k < 100 && !cityLife.getNetwork(); k++) await new Promise((r) => setTimeout(r, 200));
      btnOuvrir.disabled = false;
      if (!cityLife.getNetwork() || state.active) return;
    }
    onStart?.();
    if (controller.state.mode === 'fps') controller.setMode('orbit');
    controller.cancelFlight();
    avant = { pos: camera.position.clone(), cible: controller.orbit.target.clone(), fov: camera.fov };
    controller.setExternalCameraControl(true);
    if (!velo) {
      velo = creeVelo();
      scene.add(velo.root);
    }
    ancre.x = Infinity;
    if (!carte) {
      prendTerrain();
      carte = createMiniCarte({ canvas: $('velo-carte'), terrain, network: cityLife.getNetwork(), lieux: TOUS_LIEUX, onChoix: choisitBut });
    }
    Object.assign(state, { active: true, auto: false, souris: false, penche: 0, derape: 0 });
    let depart = null;
    try {
      depart = localStorage.getItem(PREF_DEPART);
    } catch {
      // Départ habituel
    }
    if (!vaA(depart)) vaA(DEPARTS[0][0]);
    Object.keys(touches).forEach((k) => { touches[k] = false; });
    trajet = null;
    bloque = 0;
    velo.root.visible = true;
    cityLife.state.velo = presence;
    camera.fov = 64;
    camera.updateProjectionMatrix();
    hud.hidden = false;
    document.body.classList.add('velo-actif');
    document.activeElement?.blur?.();
    afficheLieu(null);
    audio.ouvre();
    message(t(matchMedia('(pointer: coarse)').matches ? 'bikeHelpTouch' : 'bikeHelp'), 12);
    syncBoutons();
    poseCamera(0);
    if (!graphe) {
      loadParisRoutingGraph().then((g) => { graphe = g; }).catch((err) => console.warn('Noms de rues indisponibles :', err));
    }
  }

  function stop() {
    if (!state.active) return;
    Object.assign(state, { active: false, auto: false, souris: false });
    trajet = null;
    syncBoutons();
    velo.root.visible = false;
    cityLife.state.velo = null;
    audio.coupe();
    hud.hidden = true;
    document.body.classList.remove('velo-actif');
    camera.fov = avant.fov;
    camera.updateProjectionMatrix();
    camera.position.copy(avant.pos);
    controller.setExternalCameraControl(false, avant.cible);
    controller.orbit.update();
    onEnd?.();
    btnOuvrir.focus({ preventScroll: true });
  }

  function update(dt) {
    if (!state.active) return;
    // Pas de calcul courts, pour garder la même conduite quand l'image ralentit
    const total = Math.min(dt, 0.2);
    const pas = Math.max(1, Math.ceil(total / 0.034));
    for (let i = 0; i < pas; i++) roule(total / pas);
    suitRoute();
    state.temps += total;
    Object.assign(presence, { x: state.x, y: state.y, z: state.z, yaw: state.yaw, v: state.v, sonne: Math.max(0, presence.sonne - total) });
    poseCamera(total);
    audio.update(Math.abs(state.v), state.pedale, total, state.derape * Math.min(1, state.v / 4));
    // Vingt images par seconde suffisent à la carte
    rafraichit -= dt;
    if (rafraichit <= 0) {
      rafraichit = 0.05;
      carte.dessine(state, { trace, route: but || state.auto ? pointsRoute() : null, but: but && [but.x, but.z], graphe });
    }
    lecture -= dt;
    if (lecture <= 0) {
      lecture = 0.25;
      affiche();
    }
  }

  // En capture : les flèches et les lettres ne doivent pas déclencher les autres raccourcis du site
  window.addEventListener('keydown', (e) => {
    if (!state.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && e.target?.closest?.('#velo-hud button'))) return;
    if (e.target === choix && e.key !== 'Escape') return;
    e.stopImmediatePropagation();
    const touche = TOUCHES[e.code];
    if (touche) {
      e.preventDefault();
      touches[touche] = true;
      if (state.auto && touche !== 'sprint') setAuto(false);
    } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') carte.zoome(1.25);
    else if (e.key === '-' || e.code === 'NumpadSubtract') carte.zoome(0.8);
    else if (e.repeat) {
      if (e.code === 'Space') e.preventDefault();
    } else if (e.code === 'Space') {
      e.preventDefault();
      sonne();
    } else if (e.code === 'KeyT') setAuto(!state.auto);
    else if (e.code === 'KeyR') replace();
    else if (e.key?.toLowerCase() === 'm') agranditCarte();
    else if (e.key === 'Escape') {
      if (carte.etat.grande) agranditCarte();
      else stop();
    }
  }, true);
  window.addEventListener('keyup', (e) => {
    const touche = TOUCHES[e.code];
    if (touche) touches[touche] = false;
  }, true);
  window.addEventListener('blur', () => {
    Object.keys(touches).forEach((k) => { touches[k] = false; });
    pointeur.boutons = 0;
    pointeur.id = null;
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state.active) return;
    pointeur.boutons = e.pointerType === 'mouse' ? e.buttons : 1;
    pointeur.axe = (e.clientX / window.innerWidth) * 2 - 1;
    if (state.souris && state.auto) setAuto(false);
    if (state.souris) return;
    Object.assign(pointeur, { id: e.pointerId, x: e.clientX, y: e.clientY });
  });
  window.addEventListener('pointermove', (e) => {
    if (!state.active) return;
    pointeur.axe = (e.clientX / window.innerWidth) * 2 - 1;
    if (e.pointerType === 'mouse' && state.souris) pointeur.boutons = e.buttons;
    if (pointeur.id !== e.pointerId) return;
    regard.yaw = borne(regard.yaw - (e.clientX - pointeur.x) * 0.0038, -2.7, 2.7);
    regard.pitch = borne(regard.pitch - (e.clientY - pointeur.y) * 0.003, -0.7, 1.2);
    regard.repos = 0;
    Object.assign(pointeur, { x: e.clientX, y: e.clientY });
  });
  const lache = () => {
    pointeur.id = null;
    pointeur.boutons = 0;
  };
  window.addEventListener('pointerup', lache);
  window.addEventListener('pointercancel', lache);
  canvas.addEventListener('contextmenu', (e) => {
    if (state.active) e.preventDefault();
  });

  function agranditCarte() {
    carte.bascule();
    $('velo-carte-cadre').classList.toggle('grande', carte.etat.grande);
    $('velo-carte-taille').setAttribute('aria-pressed', String(carte.etat.grande));
  }
  btnOuvrir.addEventListener('click', start);
  // Le clavier reste au vélo après un clic sur un bouton du bandeau
  const bouton = (id, action) => $(id).addEventListener('click', (e) => {
    action();
    if (e.detail) e.currentTarget.blur();
  });
  bouton('velo-auto', () => setAuto(!state.auto));
  bouton('velo-souris', () => setSouris(!state.souris));
  bouton('velo-sonnette', sonne);
  bouton('velo-replacer', replace);
  bouton('velo-quitter', stop);
  bouton('velo-carte-plus', () => carte.zoome(1.4));
  bouton('velo-carte-moins', () => carte.zoome(1 / 1.4));
  bouton('velo-carte-taille', agranditCarte);
  bouton('velo-carte-nord', () => {
    carte.oriente();
    $('velo-carte-nord').setAttribute('aria-pressed', String(carte.etat.nord));
  });
  $('velo-suite').querySelectorAll('[data-sens]').forEach((b) => b.addEventListener('click', (e) => {
    if (trajet?.carrefour >= 0) prevoit(b.dataset.sens);
    if (e.detail) b.blur();
  }));
  function syncLang() {
    btnOuvrir.title = t('bikeButton');
    remplitDeparts();
    if (state.active) afficheLieu(state.lieu);
  }
  onLangChange(syncLang);
  syncLang();

  return { state, start, stop, update, prendTerrain, setAuto, setSouris, sonne, vaA, departs: DEPARTS, tablier: () => tablier, touches, chaussee, regard, replace, choisitBut, trajet: () => trajet, but: () => but, carte: () => carte, terrain: () => terrain };
}
