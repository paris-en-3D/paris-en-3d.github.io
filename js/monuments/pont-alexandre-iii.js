import { adoucis, dos } from '../ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * PONT ALEXANDRE-III — CHEF-D'ŒUVRE BELLE ÉPOQUE (1900)
 * ----------------------------------------------------------------------------
 * Calé au centimètre sur les coordonnées GPS/OSM réelles :
 *   Rive Gauche (Invalides) A = (-2307.0, 47.5) -> Rive Droite (Grand Palais) B = (-2295.0, -101.5)
 *   Longueur totale = 149,48 m | Arche métallique unique = 107 m | Largeur = 40 m (±20 m)
 *   Tirant d'air libre au centre du chenal Croisière >= 6,32 m (zéro collision Bateau-Mouche !)
 *
 * Contient (~11 draw calls au total, 0 PointLight dynamique) :
 *  1. 4 pylônes monumentaux de 17 m en pierre de taille sculptée + 4 Pégases ailés
 *     & Renommées en bronze doré + 4 statues assises des « Frances » + 4 groupes de Lions.
 *  2. Arche surbaissée en acier moulé bleu-gris (8 arcs + contreventements + tympans
 *     ajourés à anneaux & volutes) + 2 médaillons dorés centraux (Nymphes de la Néva
 *     en amont & Nymphes de la Seine en aval) + guirlandes de bronze.
 *  3. Tablier 40 m (chaussée bitumée + marquages parisiens + trottoirs granit +
 *     balustrades bronze & pierre) + 32 candélabres Art nouveau d'Henri Gauquié
 *     à 5 globes opalescents (160 globes lumineux via 2 InstancedMesh).
 * ============================================================================
 */

const A3_AX = -2307.0;
const A3_AZ = 47.5;
const A3_BX = -2295.0;
const A3_BZ = -101.5;
const A3_DX = A3_BX - A3_AX;
const A3_DZ = A3_BZ - A3_AZ;
const A3_LEN = Math.hypot(A3_DX, A3_DZ); // 149.48 m
const A3_HALF_LEN = A3_LEN * 0.5;        // 74.74 m
const A3_MID_X = (A3_AX + A3_BX) * 0.5;  // -2301.0
const A3_MID_Z = (A3_AZ + A3_BZ) * 0.5;  // -27.0
const A3_YAW = Math.atan2(A3_DX, A3_DZ);

const HALF_W = 20.0;      // Largeur totale historique 40 m (±20 m)
const ARCH_HALF = 53.5;   // Portée libre 107 m (z ∈ [-53.5, +53.5])

/** Courbe exacte du tablier (raccord affleurant aux quais à z = ±74,74 m, sommet 7,20 m au centre) */
function getDeckY(z) {
  const u = THREE.MathUtils.clamp((z + A3_HALF_LEN) / A3_LEN, 0, 1);
  return 0.08 + Math.pow(Math.sin(u * Math.PI), 0.30) * 7.12;
}

/** Courbe de l'arc surbaissé à 3 articulations (naissances y = 1,75 m à ±53,5 m, clé y = 6,64 m -> intrados >= 6,34 m) */
function getArchY(z) {
  const s = THREE.MathUtils.clamp((z + ARCH_HALF) / (ARCH_HALF * 2), 0, 1);
  return 1.75 + Math.sin(s * Math.PI) * (6.64 - 1.75);
}

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, segs, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addSphere(parent, r, ws, hs, x, y, z, mat, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.position.set(x, y, z);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addTube(parent, pts, radius, tubularSegs, radialSegs, mat) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addBeamBetween(parent, p0, p1, w, h, mat) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.02) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
  m.lookAt(p1.x, p1.y, p1.z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Normalise et fusionne plusieurs géométries primitives pour un InstancedMesh composite */
function mergeParts(parts) {
  const normalized = [];
  for (const raw of parts) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    normalized.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

/**
 * Construit un des 4 pylônes monumentaux de 17 m + Pégase ailé & Renommée en bronze doré
 * + statue assise de la France (côté Seine) + groupe de Lion sculpté (côté approche).
 */
function buildMonumentalPylon(parent, xSign, zSign, mats) {
  const pg = new THREE.Group();
  pg.position.set(xSign * HALF_W, 0, zSign * 54.8);
  pg.userData.fixe = true;
  // Orienté vers le centre du fleuve (-zSign)
  pg.rotation.y = zSign > 0 ? Math.PI : 0;

  // 1. Socle en granit & pierre à bossages (ancré sous l'eau jusqu'à y = -2,4 m)
  addBox(pg, 7.6, 4.8, 7.6, 0, 0.0, 0, mats.granite);
  addBox(pg, 6.8, 2.2, 6.8, 0, 3.5, 0, mats.limestoneDark);
  addBox(pg, 6.2, 0.65, 6.2, 0, 4.9, 0, mats.limestoneLight);

  // 2. Fût monumental sculpté (niches, pilastres d'angle, guirlandes & écussons dorés)
  addBox(pg, 4.9, 9.6, 4.9, 0, 10.0, 0, mats.limestoneLight);
  // 4 pilastres cannelés en ressaut aux angles du pylône
  for (const sx of [-2.35, 2.35]) {
    for (const sz of [-2.35, 2.35]) {
      addBox(pg, 0.72, 9.4, 0.72, sx, 10.0, sz, mats.limestoneDark);
    }
  }
  // 4 écussons & guirlandes en bronze doré sur les 4 faces du fût
  addBox(pg, 2.4, 1.35, 5.18, 0, 13.5, 0, mats.gildedBronze);
  addBox(pg, 5.18, 1.35, 2.4, 0, 13.5, 0, mats.gildedBronze);
  addSphere(pg, 0.68, 8, 6, 0, 10.6, 2.52, mats.gildedBronze, 1.0, 1.35, 0.35);
  addSphere(pg, 0.68, 8, 6, 0, 10.6, -2.52, mats.gildedBronze, 1.0, 1.35, 0.35);

  // 3. Entablement classique, corniche à denticules & attique sommital (sommet y = 17,4 m)
  addBox(pg, 5.6, 0.75, 5.6, 0, 15.1, 0, mats.limestoneDark);
  addBox(pg, 6.3, 0.95, 6.3, 0, 15.95, 0, mats.limestoneLight);
  addBox(pg, 5.8, 0.35, 5.8, 0, 16.58, 0, mats.gildedBronze); // Frise / crête dorée
  addBox(pg, 4.4, 0.95, 4.4, 0, 17.15, 0, mats.limestoneLight);

  // 4. PÉGASE AILÉ CABRÉ & RENOMMÉE EN BRONZE DORÉ (y = 17,6..23,4 m — silhouette majestueuse !)
  const sg = new THREE.Group();
  sg.position.set(0, 17.65, 0);
  // Base sculptée dorée
  addBox(sg, 3.2, 0.42, 3.6, 0, 0.21, 0, mats.gildedBronze);
  // Corps cabré de Pégase (tourné vers le fleuve +Z local)
  addCyl(sg, 0.56, 0.66, 2.55, 10, 0, 2.05, 0.25, mats.gildedBronze, -0.48, 0, 0);
  addSphere(sg, 0.68, 9, 7, 0, 2.52, 1.15, mats.gildedBronze, 0.92, 1.08, 1.05); // Poitrail puissant
  addSphere(sg, 0.64, 9, 7, 0, 1.55, -0.78, mats.gildedBronze, 0.95, 1.0, 1.08); // Croupe
  // Encolure galbée & tête fière + crinière
  addCyl(sg, 0.30, 0.50, 1.48, 8, 0, 3.42, 1.58, mats.gildedBronze, 0.28, 0, 0);
  addBox(sg, 0.42, 0.48, 1.05, 0, 4.08, 1.98, mats.gildedBronze, 0.52, 0, 0);
  // 2 antérieurs cabrés vers le ciel + 2 postérieurs ancrés
  addCyl(sg, 0.14, 0.11, 1.35, 6, -0.34, 2.55, 1.88, mats.gildedBronze, 1.05, 0, 0);
  addCyl(sg, 0.14, 0.11, 1.42, 6, 0.34, 2.82, 1.82, mats.gildedBronze, 1.28, 0, 0);
  addCyl(sg, 0.17, 0.13, 1.62, 6, -0.36, 0.92, -0.92, mats.gildedBronze, -0.18, 0, 0);
  addCyl(sg, 0.17, 0.13, 1.62, 6, 0.36, 0.92, -0.68, mats.gildedBronze, 0.12, 0, 0);
  // Queue fluide en bronze doré
  addTube(
    sg,
    [
      new THREE.Vector3(0, 1.55, -1.25),
      new THREE.Vector3(0, 1.15, -1.78),
      new THREE.Vector3(0, 0.48, -1.72),
    ],
    0.15,
    7,
    5,
    mats.gildedBronze
  );
  // GRANDES AILES DÉPLOYÉES MULTI-PLUMES (3 rangées de rémiges par aile, envergure ~4,8 m !)
  for (const ws of [-1, 1]) {
    // Rémiges primaires supérieures (grand arc élancé)
    addBox(sg, 0.18, 2.95, 1.15, ws * 1.45, 3.85, 0.22, mats.gildedBronze, -0.38, ws * 0.28, -ws * 0.52);
    // Rémiges médianes
    addBox(sg, 0.16, 2.45, 1.35, ws * 1.22, 3.22, -0.45, mats.gildedBronze, -0.52, ws * 0.36, -ws * 0.42);
    // Plumes secondaires inférieures
    addBox(sg, 0.16, 1.85, 1.25, ws * 0.92, 2.58, -0.95, mats.gildedBronze, -0.62, ws * 0.42, -ws * 0.32);
  }
  // Figure allégorique de la Renommée tenant la couronne de laurier / trompette dorée
  addCyl(sg, 0.32, 0.56, 2.35, 8, -0.15, 1.42, -1.25, mats.gildedBronze);
  addSphere(sg, 0.28, 8, 6, -0.15, 2.84, -1.25, mats.gildedBronze);
  addCyl(sg, 0.10, 0.12, 1.15, 6, 0.25, 3.25, -1.10, mats.gildedBronze, 0.2, 0, -0.45);
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.07, 6, 12), mats.gildedBronze);
  wreath.position.set(0.55, 3.78, -0.95);
  wreath.castShadow = true;
  wreath.receiveShadow = true;
  sg.add(wreath);
  pg.add(sg);

  // 5. STATUE ASSISE DE LA « FRANCE » (côté fleuve, pied intérieur du pylône)
  const frZ = 4.4;
  addBox(pg, 2.9, 2.6, 2.5, 0, 5.4, frZ, mats.limestoneDark);
  addBox(pg, 2.3, 0.45, 2.0, 0, 6.9, frZ, mats.limestoneLight);
  // Figure assise en pierre calcaire (drapé, buste, tête couronnée, bouclier)
  addBox(pg, 1.45, 1.35, 1.35, 0, 7.75, frZ, mats.limestoneLight);
  addCyl(pg, 0.38, 0.52, 1.55, 8, 0, 9.05, frZ - 0.15, mats.limestoneLight);
  addSphere(pg, 0.32, 8, 6, 0, 10.05, frZ - 0.10, mats.limestoneLight);
  addCyl(pg, 0.45, 0.45, 0.16, 10, 0.65, 8.3, frZ + 0.35, mats.gildedBronze, Math.PI * 0.5, 0, 0);

  // 6. GROUPE DE LION SCULPTÉ (côté approche extérieure, z = -12,5 local)
  const lionZ = -12.5;
  addBox(pg, 3.4, 3.2, 4.6, 0, 2.2, lionZ, mats.limestoneDark);
  addBox(pg, 2.8, 0.45, 4.0, 0, 4.0, lionZ, mats.limestoneLight);
  // Corps de lion couché majestueux + crinière + tête tournée vers la place
  addBox(pg, 1.35, 1.25, 2.6, 0, 4.85, lionZ, mats.limestoneLight);
  addSphere(pg, 0.72, 8, 6, 0, 5.45, lionZ - 1.15, mats.limestoneLight, 1.05, 1.12, 1.05);
  addBox(pg, 0.58, 0.58, 0.72, 0, 5.38, lionZ - 1.65, mats.limestoneLight);
  // Enfant / Génie accompagnant le lion
  addCyl(pg, 0.24, 0.32, 1.35, 7, 0.45, 5.65, lionZ + 0.55, mats.limestoneLight);
  addSphere(pg, 0.24, 7, 5, 0.45, 6.52, lionZ + 0.55, mats.limestoneLight);

  parent.add(pg);
}

/**
 * Construit les géométries composites des 32 candélabres Art nouveau d'Henri Gauquié
 * (socle cannelé, volutes chérubins, 4 bras courbes + 5 globes opalescents = 160 globes !).
 */
function createArtNouveauCandelabraGeometries() {
  const bodyParts = [];
  const globeParts = [];

  // Piédestal mouluré & fût cannelé Art nouveau (hauteur 4,65 m au-dessus du parapet)
  const base = new THREE.CylinderGeometry(0.32, 0.46, 0.85, 8);
  base.translate(0, 0.425, 0);
  bodyParts.push(base);

  const cherubBelt = new THREE.CylinderGeometry(0.42, 0.34, 0.45, 8);
  cherubBelt.translate(0, 1.05, 0);
  bodyParts.push(cherubBelt);

  const shaft = new THREE.CylinderGeometry(0.12, 0.22, 2.55, 8);
  shaft.translate(0, 2.52, 0);
  bodyParts.push(shaft);

  const crownCradle = new THREE.CylinderGeometry(0.30, 0.14, 0.35, 8);
  crownCradle.translate(0, 3.92, 0);
  bodyParts.push(crownCradle);

  // Globe central sommital (plus grand)
  const topGlobe = new THREE.SphereGeometry(0.36, 10, 7);
  topGlobe.translate(0, 4.42, 0);
  globeParts.push(topGlobe);

  // 4 bras recourbés Art nouveau portant chacun un globe opalescent
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx * 0.14, 3.25, cz * 0.14),
      new THREE.Vector3(cx * 0.58, 3.42, cz * 0.58),
      new THREE.Vector3(cx * 0.78, 3.82, cz * 0.78),
    ]);
    bodyParts.push(new THREE.TubeGeometry(armCurve, 6, 0.048, 5, false));

    const cup = new THREE.CylinderGeometry(0.14, 0.08, 0.14, 6);
    cup.translate(cx * 0.78, 3.88, cz * 0.78);
    bodyParts.push(cup);

    const sideGlobe = new THREE.SphereGeometry(0.24, 8, 6);
    sideGlobe.translate(cx * 0.78, 4.14, cz * 0.78);
    globeParts.push(sideGlobe);
  }

  return {
    bodyGeo: mergeParts(bodyParts),
    globesGeo: mergeParts(globeParts),
  };
}

/**
 * Construit le Pont Alexandre-III haute fidélité (1900 — Résal, Alby, Cassien-Bernard & Cousin).
 *
 * @param {THREE.Scene} [scene]
 * @returns {{ group: THREE.Group, update: (dt: number, nightFactor?: number) => void }}
 */
export function buildPontAlexandreIII(scene) {
  const group = new THREE.Group();
  group.name = 'PontAlexandreIII_HD';
  group.position.set(A3_MID_X, 0, A3_MID_Z);
  group.rotation.y = A3_YAW;

  // Palette Belle Époque harmonisée (zéro PointLight dynamique — émissifs pilotés dans update())
  const mats = {
    limestoneLight: new THREE.MeshStandardMaterial({
      name: 'A3LimestoneLight',
      color: 0xe6ddcc,
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.0,
      roughness: 0.80,
      metalness: 0.04,
    }),
    limestoneDark: new THREE.MeshStandardMaterial({
      name: 'A3LimestoneDark',
      color: 0xd4c8b2,
      emissive: new THREE.Color(0xeec078),
      emissiveIntensity: 0.0,
      roughness: 0.84,
      metalness: 0.04,
    }),
    granite: new THREE.MeshStandardMaterial({
      name: 'A3Granite',
      color: 0xbcb5a8,
      roughness: 0.86,
      metalness: 0.05,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      name: 'A3Asphalt',
      color: 0x3b4048,
      roughness: 0.90,
      metalness: 0.03,
    }),
    laneMark: new THREE.MeshStandardMaterial({
      name: 'A3LaneMark',
      color: 0xe6e1d4,
      roughness: 0.85,
      metalness: 0.02,
    }),
    archSteel: new THREE.MeshStandardMaterial({
      name: 'A3ArchSteel',
      color: 0x5e7682, // Acier moulé bleu-gris-vert Belle Époque
      roughness: 0.46,
      metalness: 0.42,
    }),
    bronzeDark: new THREE.MeshStandardMaterial({
      name: 'A3BronzeDark',
      color: 0x2a4038, // Bronze patiné sombre (balustrades & candélabres)
      roughness: 0.44,
      metalness: 0.52,
    }),
    gildedBronze: new THREE.MeshStandardMaterial({
      name: 'A3GildedBronze',
      color: 0xe8be56, // Or à la feuille (Pégases, Renommées, Nymphes & guirlandes)
      emissive: new THREE.Color(0xd99b2e),
      emissiveIntensity: 0.06,
      roughness: 0.24,
      metalness: 0.85,
    }),
  };

  const staticGroup = new THREE.Group();
  staticGroup.name = 'PontAlexandreIIIStaticMerged';

  // ---- 1. TABLIER 40 m (CHAUSSÉE + MARQUAGES + TROTTOIRS GRANIT + CULÉES PIERRE) ----
  const deckSegs = 26;
  for (let i = 0; i < deckSegs; i++) {
    const z0 = THREE.MathUtils.lerp(-A3_HALF_LEN, A3_HALF_LEN, i / deckSegs);
    const z1 = THREE.MathUtils.lerp(-A3_HALF_LEN, A3_HALF_LEN, (i + 1) / deckSegs);
    const y0 = getDeckY(z0);
    const y1 = getDeckY(z1);
    const zm = (z0 + z1) * 0.5;
    const ym = (y0 + y1) * 0.5;
    const segLen = Math.hypot(z1 - z0, y1 - y0) + 0.14;
    const pitch = -Math.atan2(y1 - y0, z1 - z0);

    // Chaussée bitumée centrale (22 m de large)
    addBox(staticGroup, 22.0, 0.56, segLen, 0, ym - 0.26, zm, mats.asphalt, pitch, 0, 0);
    // Larges trottoirs en granit clair (9 m chacun, x ∈ [±11, ±20])
    for (const sx of [-15.5, 15.5]) {
      addBox(staticGroup, 9.0, 0.64, segLen, sx, ym - 0.14, zm, mats.granite, pitch, 0, 0);
    }
    // Corniche extérieure moulurée en acier/pierre encadrant les deux flancs (x = ±20,15 m)
    for (const sx of [-20.1, 20.1]) {
      addBox(staticGroup, 0.55, 0.72, segLen, sx, ym - 0.10, zm, mats.archSteel, pitch, 0, 0);
    }
    // Marquages au sol parisiens discrets (pointillés sur 3 lignes)
    if (i % 2 === 0 && Math.abs(zm) < 66) {
      for (const lx of [-5.5, 0, 5.5]) {
        addBox(staticGroup, 0.22, 0.04, segLen * 0.52, lx, ym + 0.04, zm, mats.laneMark, pitch, 0, 0);
      }
    }
  }

  // Culées massives en pierre de taille sur les 2 berges (z ∈ [±53, ±74], ancrées à y = -2,8 m)
  for (const zSign of [-1, 1]) {
    const abutZ = zSign * 63.5;
    addBox(staticGroup, 41.6, 5.6, 21.0, 0, 0.0, abutZ, mats.limestoneDark).userData.socle = true;
    // Chaînages d'angle & bandeaux moulurés face à la Seine
    addBox(staticGroup, 42.2, 0.9, 1.8, 0, 2.2, zSign * 53.2, mats.limestoneLight);
    // Garde-corps en pierre sur les approches (entre pylônes z = ±55 et lions z = ±68)
    for (const xSign of [-1, 1]) {
      addBox(staticGroup, 0.85, 1.15, 15.0, xSign * 19.8, 3.6, zSign * 65.5, mats.limestoneLight).userData.pose = 3.1;
    }
  }

  // ---- 2. ARCHE UNIQUE SURBAISSÉE EN ACIER MOULÉ (107 m) + TYMPANS AJOURÉS ----
  const ribXs = [-19.75, -14.2, -8.2, -2.5, 2.5, 8.2, 14.2, 19.75];
  for (const rx of ribXs) {
    const isOuter = Math.abs(rx) > 19.0;
    const pts = [];
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const z = THREE.MathUtils.lerp(-ARCH_HALF, ARCH_HALF, i / steps);
      pts.push(new THREE.Vector3(rx, getArchY(z), z));
    }
    addTube(staticGroup, pts, isOuter ? 0.36 : 0.24, 26, 6, mats.archSteel);

    // Montants verticaux de tympan reliant l'arc au dessous du tablier
    const bayCount = isOuter ? 24 : 12;
    for (let b = 1; b < bayCount; b++) {
      const z = THREE.MathUtils.lerp(-ARCH_HALF, ARCH_HALF, b / bayCount);
      const ay = getArchY(z);
      const topY = getDeckY(z) - 0.45;
      const h = topY - ay;
      if (h > 0.25) {
        addBox(staticGroup, isOuter ? 0.24 : 0.18, h, 0.22, rx, ay + h * 0.5, z, mats.archSteel);
        // Anneaux ajourés Belle Époque dans les tympans extérieurs (superbe en contre-jour au coucher de soleil !)
        if (isOuter && h > 1.05 && Math.abs(z) > 6) {
          const ringR = Math.min(1.15, h * 0.36);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(ringR, 0.09, 6, 12), mats.archSteel);
          ring.position.set(rx, ay + h * 0.5, z);
          ring.rotation.y = Math.PI * 0.5;
          ring.castShadow = true;
          ring.receiveShadow = true;
          staticGroup.add(ring);
        }
      }
    }
  }

  // Contreventements transversaux sous l'arche (visibles en passant dessous sur le Bateau-Mouche !)
  for (let c = 1; c < 15; c++) {
    const z = THREE.MathUtils.lerp(-ARCH_HALF, ARCH_HALF, c / 15);
    const ay = getArchY(z);
    addBeamBetween(
      staticGroup,
      new THREE.Vector3(-19.75, ay + 0.16, z),
      new THREE.Vector3(19.75, ay + 0.16, z),
      0.22,
      0.24,
      mats.archSteel
    );
  }

  // ---- 3. BALUSTRADES AJOURÉES BRONZE & PIERRE + GUIRLANDES & MÉDAILLONS DORÉS ----
  for (const xSign of [-1, 1]) {
    const bx = xSign * 19.75;
    // Main courante & lisse inférieure en bronze patiné suivant la courbe du tablier
    const topPts = [];
    const midPts = [];
    for (let i = 0; i <= 24; i++) {
      const z = THREE.MathUtils.lerp(-51.5, 51.5, i / 24);
      const dy = getDeckY(z) + 0.18;
      topPts.push(new THREE.Vector3(bx, dy + 1.08, z));
      midPts.push(new THREE.Vector3(bx, dy + 0.22, z));
    }
    addTube(staticGroup, topPts, 0.10, 24, 6, mats.bronzeDark);
    addTube(staticGroup, midPts, 0.12, 24, 6, mats.limestoneLight);

    // Barreaux ajourés & rosaces dorées le long du garde-corps
    const postSteps = 44;
    for (let p = 0; p <= postSteps; p++) {
      const z = THREE.MathUtils.lerp(-51.0, 51.0, p / postSteps);
      const dy = getDeckY(z) + 0.18;
      const isPierPost = p % 4 === 0;
      addBox(staticGroup, isPierPost ? 0.36 : 0.08, 0.92, isPierPost ? 0.36 : 0.08, bx, dy + 0.62, z, isPierPost ? mats.limestoneLight : mats.bronzeDark);
      if (isPierPost && Math.abs(z) > 6) {
        // Rosace / macaron doré sur la corniche extérieure
        addSphere(staticGroup, 0.28, 7, 5, xSign * 20.42, dy - 0.15, z, mats.gildedBronze, 0.4, 1.0, 1.0);
      }
    }

    // 6 guirlandes de bronze doré drapées le long de la face extérieure de l'arc
    for (const [z0, z1] of [[-46, -34], [-32, -20], [-18, -7], [7, 18], [20, 32], [34, 46]]) {
      const gPts = [];
      for (let k = 0; k <= 6; k++) {
        const s = k / 6;
        const z = THREE.MathUtils.lerp(z0, z1, s);
        const sag = -Math.sin(s * Math.PI) * 0.58;
        gPts.push(new THREE.Vector3(xSign * 20.32, getDeckY(z) - 0.35 + sag, z));
      }
      addTube(staticGroup, gPts, 0.12, 8, 5, mats.gildedBronze);
    }

    // MÉDAILLON CENTRAL DORÉ À LA CLÉ DE L'ARCHE (Amont -X : Nymphes de la Néva / Aval +X : Nymphes de la Seine)
    const mg = new THREE.Group();
    mg.position.set(xSign * 20.48, 6.95, 0);
    mg.rotation.y = xSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Couronne ovale de lauriers sculptée
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.26, 8, 22), mats.gildedBronze);
    wreath.scale.set(1.22, 0.92, 0.85);
    wreath.castShadow = true;
    wreath.receiveShadow = true;
    mg.add(wreath);
    // Écusson central convexe rayonnant + couronne impériale
    addSphere(mg, 1.38, 12, 8, 0, 0, 0.12, mats.gildedBronze, 1.08, 0.88, 0.30);
    addBox(mg, 1.95, 0.55, 0.36, 0, 1.78, 0.18, mats.gildedBronze);
    addSphere(mg, 0.52, 8, 6, 0, 2.15, 0.18, mats.gildedBronze, 1.45, 0.72, 0.65);
    // Ailes allégoriques & volutes des Nymphes flanquant le médaillon
    for (const sx of [-1, 1]) {
      addBox(mg, 2.85, 0.82, 0.32, sx * 3.05, 0.18, 0.08, mats.gildedBronze, 0, 0, -sx * 0.16);
      addSphere(mg, 0.68, 8, 6, sx * 2.35, -0.42, 0.16, mats.gildedBronze, 1.35, 0.65, 0.55);
      addBox(mg, 1.85, 0.42, 0.24, sx * 4.45, -0.15, 0.04, mats.gildedBronze, 0, 0, sx * 0.22);
    }
    staticGroup.add(mg);
  }

  // ---- 4. LES 4 PYLÔNES MONUMENTAUX DE 17 m + PÉGASES DORÉS + FRANCES + LIONS ----
  buildMonumentalPylon(staticGroup, -1, -1, mats);
  buildMonumentalPylon(staticGroup, 1, -1, mats);
  buildMonumentalPylon(staticGroup, -1, 1, mats);
  buildMonumentalPylon(staticGroup, 1, 1, mats);

  // Fusion géométrique statique par matériau (8 draw calls exactement !)
  const douceur = { L: A3_LEN, ancien: (s) => getDeckY(s - A3_HALF_LEN), neuf: (s) => 0.08 + dos(s, A3_LEN, 6.0), n: 26, large: 20 };
  group.add(staticGroup);
  adoucis(group, douceur);
  mergeStaticGroupByMaterial(staticGroup);
  staticGroup.userData.fixe = true;

  // ---- 5. 32 CANDÉLABRES ART NOUVEAU D'HENRI GAUQUIÉ (160 GLOBES OPALESCENTS, 2 INSTANCEDMESH) ----
  const { bodyGeo, globesGeo } = createArtNouveauCandelabraGeometries();
  const matOpalescentGlobe = new THREE.MeshStandardMaterial({
    name: 'A3OpalescentGlobes',
    color: 0xfff8ea,
    emissive: new THREE.Color(0xffbe5c),
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.04,
  });

  const candelabraSpots = [];
  // 14 candélabres par côté sur le parapet de l'arche + 2 sur les approches extérieures = 32 candélabres (160 globes)
  for (const xSign of [-1, 1]) {
    for (let k = 0; k < 14; k++) {
      const z = THREE.MathUtils.lerp(-47.5, 47.5, k / 13);
      candelabraSpots.push({ x: xSign * 19.65, y: getDeckY(z) + 1.15, z });
    }
    for (const zOff of [-62.0, 62.0]) {
      candelabraSpots.push({ x: xSign * 19.65, y: getDeckY(zOff) + 1.15, z: zOff });
    }
  }

  const cCount = candelabraSpots.length;
  const candelabraBodyInst = new THREE.InstancedMesh(bodyGeo, mats.bronzeDark, cCount);
  candelabraBodyInst.name = 'A3CandelabraBodies';
  candelabraBodyInst.castShadow = true;
  candelabraBodyInst.receiveShadow = true;

  const candelabraGlobesInst = new THREE.InstancedMesh(globesGeo, matOpalescentGlobe, cCount);
  candelabraGlobesInst.name = 'A3CandelabraGlobes';

  const dummy = new THREE.Object3D();
  for (let i = 0; i < cCount; i++) {
    const sp = candelabraSpots[i];
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    candelabraBodyInst.setMatrixAt(i, dummy.matrix);
    candelabraGlobesInst.setMatrixAt(i, dummy.matrix);
  }
  candelabraBodyInst.instanceMatrix.needsUpdate = true;
  candelabraGlobesInst.instanceMatrix.needsUpdate = true;
  group.add(candelabraBodyInst, candelabraGlobesInst);

  // Tablier, arche, culées et sculptures ramenés sur une montée douce
  adoucis(group, douceur);

  if (scene) {
    scene.add(group);
  }

  let elapsed = 0;
  function update(dt, nightFactor = 0) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += safeDt;
    const nf = Number.isFinite(nightFactor) ? THREE.MathUtils.clamp(nightFactor, 0, 1) : 0;
    const smoothNf = nf * nf * (3 - 2 * nf);
    const shimmer = 1.0 + Math.sin(elapsed * 2.0) * 0.025;

    // 160 globes opalescents Art nouveau : lueur ambre-ivoire chaleureuse au coucher de soleil & de nuit
    matOpalescentGlobe.emissiveIntensity = THREE.MathUtils.lerp(0.24, 2.85, smoothNf) * shimmer;
    // Pégases dorés & médaillons centraux Nymphes : éclats dorés chauds au crépuscule et de nuit
    mats.gildedBronze.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.68, smoothNf);
    // Pylônes & statues en pierre de taille : léger éclairage architectural champagne-or nocturne
    mats.limestoneLight.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.30, smoothNf);
    mats.limestoneDark.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.22, smoothNf);
  }

  return { group, update };
}
