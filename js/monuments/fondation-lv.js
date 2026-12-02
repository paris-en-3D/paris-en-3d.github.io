import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #12 : LA FONDATION LOUIS VUITTON & LE BOIS DE BOULOGNE (1:1)
 * Frank Gehry (2008 – 2014) — 8 Avenue du Mahatma Gandhi, 16e arr.
 *
 * Refonte sculpturale haute fidélité :
 *  - 12 vraies voiles Gehry asymétriques en éventail : nappes de verre clair
 *    nacré à double courbure, bordure métallique fine, arcs en bois lamellé-collé
 *    épousant exactement chaque voile (TubeGeometry) & fines béquilles inox
 *  - L'« Iceberg » blanc pur facetté (volumes trapézoïdaux/inclinés en Ductal),
 *    grandes baies vitrées sombres en retrait, terrasses en bois & escaliers
 *  - Bassin-miroir affleurant le bois + cascade en gradins côté Est
 *  - Intérieur visitable (Hall cathédrale, Auditorium face à la cascade, Galerie)
 *  - Bois de Boulogne luxuriant (~600 arbres variés, allées, Jardin d'Acclimatation, Lac Inférieur)
 * ============================================================================
 */

export const FLV_WORLD_POS = new THREE.Vector3(-5969, 0, -1468);
export const FLV_ROT_Y = 0.28;
const COS_F = Math.cos(FLV_ROT_Y);
const SIN_F = Math.sin(FLV_ROT_Y);

export function flvLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    FLV_WORLD_POS.x + lx * COS_F + lz * SIN_F,
    FLV_WORLD_POS.y + ly,
    FLV_WORLD_POS.z - lx * SIN_F + lz * COS_F
  );
}

export function worldToFlvLocal(wx, wz) {
  const dx = wx - FLV_WORLD_POS.x;
  const dz = wz - FLV_WORLD_POS.z;
  return {
    lx: dx * COS_F - dz * SIN_F,
    lz: dx * SIN_F + dz * COS_F,
  };
}

function createDuctalTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fcfbf8';
  ctx.fillRect(0, 0, 256, 256);

  // Calepinage très fin et lumineux des panneaux de Ductal blanc pur
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const offset = (row % 2) * 16;
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset;
      const tone = 247 + ((row * 5 + col * 11) % 7);
      ctx.fillStyle = `rgb(${tone}, ${tone}, ${tone - 2})`;
      ctx.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  ctx.strokeStyle = 'rgba(180, 184, 190, 0.22)';
  ctx.lineWidth = 1;
  for (let y = 0; y <= 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSailGlassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Verre clair nacré/argenté très lumineux (fidèle aux 3 600 panneaux sérigraphiés blancs de Gehry)
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.5, '#e6f2fc');
  grad.addColorStop(1, '#f7fbff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Quadrillage fin blanc des panneaux vitrés cintrés
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.6;
  for (let x = 0; x <= 256; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(165, 192, 218, 0.55)';
  ctx.lineWidth = 1.2;
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Évalue un point (u, v) in [-1, 1] sur une voile de Frank Gehry :
 * - Silhouette trapézoïdale / en aile effilée aux arêtes vives tendues
 * - Double courbure tendue (vent dans la voile + torsion légère)
 */
function evalSailPoint(u, v, { w, h, bulge, twist, topRatio, skewTop, topSlope }) {
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const widthFactor = THREE.MathUtils.lerp(1.0, topRatio, (v + 1) * 0.5);
  const x = u * halfW * widthFactor + skewTop * (v + 1) * 0.5;
  const y = v * halfH + topSlope * u * ((v + 1) * 0.5);
  // Courbure tendue en voile gonflée (max au milieu, bords nets et fins)
  const archU = 1 - u * u;
  const archV = 1 - 0.55 * v * v;
  const z = bulge * archU * archV + twist * u * v * 1.8;
  return new THREE.Vector3(x, y, z);
}

/**
 * Construit un ensemble Voile complet (Verre + Bordure acier fine + 3 Arcs bois lamellé-collé épousant la courbe).
 */
function buildGehrySailMesh(spec, { matGlass, matFrame, matWood, matSteel }) {
  const grp = new THREE.Group();
  grp.position.set(spec.x, spec.y, spec.z);
  grp.rotation.set(spec.rx, spec.ry, spec.rz);

  const segU = 12;
  const segV = 10;
  const geo = new THREE.PlaneGeometry(2, 2, segU, segV);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // -1..1
    const v = pos.getY(i); // -1..1
    const pt = evalSailPoint(u, v, spec);
    pos.setXYZ(i, pt.x, pt.y, pt.z);
  }
  geo.computeVertexNormals();
  const glassMesh = new THREE.Mesh(geo, matGlass);
  glassMesh.castShadow = true;
  grp.add(glassMesh);

  // Bordure métallique fine suivant exactement les 4 arêtes courbes de la voile
  const addEdgeTube = (pts, radius, mat) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, radius, 5, false), mat);
    grp.add(tube);
  };

  const sampleEdge = (fn) => {
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const t = -1 + (k / 8) * 2;
      pts.push(fn(t));
    }
    return pts;
  };

  // 4 bords fins en acier argenté
  addEdgeTube(sampleEdge((u) => evalSailPoint(u, 1, spec)), 0.16, matFrame);
  addEdgeTube(sampleEdge((u) => evalSailPoint(u, -1, spec)), 0.16, matFrame);
  addEdgeTube(sampleEdge((v) => evalSailPoint(-1, v, spec)), 0.16, matFrame);
  addEdgeTube(sampleEdge((v) => evalSailPoint(1, v, spec)), 0.16, matFrame);

  // 3 arcs fins en bois lamellé-collé doré collés SOUS la voile (z - 0.35), jamais dépassants !
  [-0.52, 0, 0.52].forEach((uVal) => {
    const ribPts = sampleEdge((v) => {
      const p = evalSailPoint(uVal, v * 0.96, spec);
      p.z -= 0.38;
      return p;
    });
    addEdgeTube(ribPts, 0.24, matWood);
  });

  // 1 lisse horizontale cintrée en acier fin à mi-hauteur
  const midPts = sampleEdge((u) => {
    const p = evalSailPoint(u * 0.96, 0, spec);
    p.z -= 0.42;
    return p;
  });
  addEdgeTube(midPts, 0.14, matSteel);

  return grp;
}

export function buildFondationLVMonument(scene) {
  const root = new THREE.Group();
  root.name = 'FondationLVMonument';
  root.position.copy(FLV_WORLD_POS);
  root.rotation.y = FLV_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'FLV_Exterior';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'FLV_Interior';
  const envGroup = new THREE.Group();
  envGroup.name = 'FLV_BoisDeBoulogne';
  const animGroup = new THREE.Group();
  animGroup.name = 'FLV_Animated';
  root.add(exteriorGroup, interiorGroup, envGroup, animGroup);

  // --- MATÉRIAUX ARCHITECTURAUX LUMINEUX ---
  const matDuctal = new THREE.MeshStandardMaterial({
    map: createDuctalTexture(),
    color: 0xffffff,
    emissive: new THREE.Color(0xf6f4ee),
    emissiveIntensity: 0.08,
    roughness: 0.38,
    metalness: 0.02,
  });
  const matDuctalTrim = new THREE.MeshStandardMaterial({
    color: 0xf1efe9,
    roughness: 0.48,
    metalness: 0.04,
  });
  const matSailGlass = new THREE.MeshStandardMaterial({
    map: createSailGlassTexture(),
    color: 0xf0f8ff,
    emissive: new THREE.Color(0xa6d2f7),
    emissiveIntensity: 0.14,
    roughness: 0.10,
    metalness: 0.22,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  const matDarkWindow = new THREE.MeshStandardMaterial({
    color: 0x26384a,
    emissive: new THREE.Color(0x3a5b7a),
    emissiveIntensity: 0.12,
    roughness: 0.15,
    metalness: 0.55,
  });
  const matGlulamWood = new THREE.MeshStandardMaterial({
    color: 0xc99658,
    roughness: 0.58,
    metalness: 0.05,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0xdde3ea,
    roughness: 0.24,
    metalness: 0.78,
  });
  const matPoolWater = new THREE.MeshStandardMaterial({
    color: 0x1e5c78,
    emissive: new THREE.Color(0x0c2c3d),
    emissiveIntensity: 0.16,
    roughness: 0.09,
    metalness: 0.42,
  });
  const matCascadeFoam = new THREE.MeshStandardMaterial({
    color: 0xf2faff,
    emissive: new THREE.Color(0xb8e2ff),
    emissiveIntensity: 0.22,
    roughness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  const matStonePaving = new THREE.MeshStandardMaterial({
    color: 0xe2dcd0,
    roughness: 0.84,
  });
  const matTerraceWood = new THREE.MeshStandardMaterial({
    color: 0xb98d5c,
    roughness: 0.74,
  });
  const matGoldLV = new THREE.MeshStandardMaterial({
    color: 0xe8c266,
    emissive: new THREE.Color(0xb88b32),
    emissiveIntensity: 0.18,
    roughness: 0.24,
    metalness: 0.85,
  });
  const matInteriorFloor = new THREE.MeshStandardMaterial({
    color: 0xefece4,
    roughness: 0.6,
  });
  const matAuditoriumWood = new THREE.MeshStandardMaterial({
    color: 0xa66f3f,
    roughness: 0.68,
  });
  const matLawn = new THREE.MeshStandardMaterial({
    color: 0x457336,
    roughness: 0.92,
  });
  const matForestPath = new THREE.MeshStandardMaterial({
    color: 0xd8cdb8,
    roughness: 0.9,
  });

  const colliders = [];
  const circleColliders = [];

  function addBox(target, w, h, d, x, y, z, mat, { rx = 0, ry = 0, rz = 0, cast = true, recv = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = recv;
    target.add(m);
    return m;
  }

  function addCyl(target, rt, rb, h, segs, x, y, z, mat, { rx = 0, ry = 0, rz = 0, cast = true } = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    target.add(m);
    return m;
  }

  // ==========================================================================
  // 1. BASSIN-MIROIR AFFLEURANT LE BOIS & CASCADE EN 12 GRADINS ANIMÉS
  // ==========================================================================
  // Bassin-miroir (162 m × 76 m) bordé d'une fine margelle blanche épurée (sans grosse dalle beige !)
  addBox(exteriorGroup, 166, 0.7, 80, 2, 0.35, 0, matDuctalTrim, { cast: false });
  addBox(exteriorGroup, 160, 0.55, 74, 2, 0.52, 0, matPoolWater, { cast: false });

  // Parvis d'entrée élégant au Nord-Est uniquement (côté Avenue du Mahatma Gandhi)
  addBox(exteriorGroup, 62, 0.38, 30, 56, 0.24, -48, matStonePaving, { cast: false });
  // Passerelle d'accès franchissant le bassin vers le Hall
  addBox(exteriorGroup, 26, 0.55, 18, 48, 0.88, -28, matStonePaving, { cast: false });

  // Cascade monumentale en 12 marches d'eau descendant côté Est (face à la Grotte & l'Auditorium)
  const cascadeStrips = [];
  for (let st = 0; st < 12; st++) {
    const sx = 38 + st * 2.7;
    const sy = 5.6 - st * 0.40;
    const sw = 2.5;
    const sd = 26 - st * 0.5;
    addBox(exteriorGroup, sw, 0.42, sd, sx, sy, 14, matDuctalTrim, { cast: false });
    const foam = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, sd - 0.5), matCascadeFoam);
    foam.position.set(sx + 1.1, sy + 0.16, 14);
    animGroup.add(foam);
    cascadeStrips.push({ mesh: foam, baseY: sy + 0.16, phase: st * 0.55 });
  }

  // ==========================================================================
  // 2. L'« ICEBERG » BLANC PUR SCULPTURAL (VOLUMES FACETTÉS, INCLINÉS & BAIES)
  // ==========================================================================
  const icebergBlocks = [
    // Socle principal blanc éclatant des galeries Ouest/Centre (s'arrête à x = +16 pour laisser le Hall & l'Auditorium VRAIMENT CREUX à l'Est !)
    { w: 72, h: 11.2, d: 30, x: -20, y: 6.1, z: -1, ry: 0.02, rz: 0 },
    // Proue Ouest dynamique en porte-à-faux au-dessus du bassin
    { w: 32, h: 13.5, d: 21, x: -50, y: 8.6, z: 1, ry: -0.16, rz: 0.08 },
    { w: 20, h: 10.0, d: 15, x: -62, y: 12.6, z: 3, ry: -0.26, rz: 0.13 },
    // Volumes médians inclinés (11 galeries d'art contemporain)
    { w: 58, h: 11.0, d: 22, x: -10, y: 16.8, z: -2, ry: 0.06, rz: -0.03 },
    { w: 30, h: 10.2, d: 17, x: 24, y: 17.8, z: 2, ry: 0.14, rz: -0.05 },
    // Tour-belvédère blanche Ouest-Centre (point haut de l'Iceberg)
    { w: 26, h: 11.5, d: 16, x: -24, y: 26.2, z: -3, ry: -0.10, rz: 0.05 },
    // Galerie haute centrale Sud
    { w: 28, h: 8.6, d: 15, x: 6, y: 23.4, z: 4, ry: -0.07, rz: 0.04 },
  ];

  icebergBlocks.forEach((b) => {
    addBox(exteriorGroup, b.w, b.h, b.d, b.x, b.y, b.z, matDuctal, { ry: b.ry, rz: b.rz });
  });

  // Enveloppe CREUSE du Hall d'Accueil & de l'Auditorium (x = 16..48, z = -11..15) : plafond + mur Sud + grandes baies vitrées !
  addBox(exteriorGroup, 34, 1.1, 26, 32, 12.6, 2, matDuctal); // Plafond du Hall & Auditorium
  addBox(exteriorGroup, 34, 12.2, 0.9, 32, 6.5, 14.8, matDuctal); // Mur Sud de l'Auditorium
  // Grandes baies vitrées translucides ouvrant sur le parvis Nord et sur la Cascade Est
  addBox(exteriorGroup, 32, 11.2, 0.25, 32, 6.4, -10.8, matSailGlass, { cast: false });
  addBox(exteriorGroup, 0.25, 11.2, 24, 48.8, 6.4, 2, matSailGlass, { cast: false });
  // Baies vitrées sombres en retrait sur les galeries hautes
  addBox(exteriorGroup, 28, 6.4, 0.5, -16, 15.8, 9.2, matDarkWindow, { cast: false });
  addBox(exteriorGroup, 24, 6.4, 0.5, -14, 15.8, -13.2, matDarkWindow, { cast: false });

  // Terrasses panoramiques en bois chaud & fins garde-corps acier sur les toits de l'Iceberg
  const terraces = [
    { w: 26, d: 15, x: -24, y: 32.1, z: -3 },
    { w: 26, d: 14, x: 6, y: 27.9, z: 4 },
    { w: 24, d: 16, x: 24, y: 21.7, z: 2 },
    { w: 24, d: 15, x: -50, y: 15.5, z: 1 },
  ];
  terraces.forEach((tr) => {
    addBox(exteriorGroup, tr.w, 0.36, tr.d, tr.x, tr.y, tr.z, matTerraceWood, { cast: false });
    addBox(exteriorGroup, tr.w, 1.05, 0.12, tr.x, tr.y + 0.65, tr.z - tr.d * 0.5, matSteel, { cast: false });
    addBox(exteriorGroup, tr.w, 1.05, 0.12, tr.x, tr.y + 0.65, tr.z + tr.d * 0.5, matSteel, { cast: false });
  });

  // Monogramme architectural doré discret LV au-dessus de l'entrée
  addBox(exteriorGroup, 3.2, 0.45, 0.2, 42, 11.4, -10.6, matGoldLV, { rz: -0.45 });
  addBox(exteriorGroup, 3.2, 0.45, 0.2, 43.9, 11.4, -10.6, matGoldLV, { rz: 0.45 });

  // ==========================================================================
  // 3. LES 12 GRANDES VOILES DE VERRE GEHRY EN ÉVENTAIL ASYMÉTRIQUE !
  //    (Nappes tendues + bordures fines + arcs bois épousant exactement chaque voile)
  // ==========================================================================
  const sailSpecs = [
    // --- A. 4 GRANDES VOILES FLANC SUD (face au bassin, ouvertes en éventail !) ---
    // Voile S1 : proue Ouest élancée et inclinée vers l'avant
    { w: 34, h: 28, bulge: 5.8, twist: 0.65, topRatio: 0.68, skewTop: -6.5, topSlope: 4.5, x: -58, y: 19, z: 22, rx: -0.32, ry: -0.38, rz: 0.18 },
    // Voile S2 : grande voile centrale-Ouest haute (38 m), penchée vers le ciel
    { w: 38, h: 36, bulge: 6.8, twist: -0.55, topRatio: 0.74, skewTop: -3.0, topSlope: -3.5, x: -28, y: 24, z: 25, rx: -0.26, ry: -0.14, rz: 0.08 },
    // Voile S3 : voile maîtresse centrale (43 m), grand pan lumineux s'ouvrant vers l'Est
    { w: 42, h: 38, bulge: 7.4, twist: 0.6, topRatio: 0.78, skewTop: 4.0, topSlope: 5.0, x: 4, y: 26, z: 27, rx: -0.24, ry: 0.12, rz: -0.10 },
    // Voile S4 : grande voile proue Est plongeant vers la cascade !
    { w: 36, h: 29, bulge: 6.0, twist: -0.5, topRatio: 0.65, skewTop: 7.5, topSlope: -4.2, x: 38, y: 19, z: 24, rx: -0.34, ry: 0.36, rz: -0.20 },

    // --- B. 4 GRANDES VOILES FLANC NORD (côté Jardin d'Acclimatation, en quinconce) ---
    { w: 32, h: 27, bulge: 5.6, twist: -0.6, topRatio: 0.70, skewTop: -5.5, topSlope: -4.0, x: -54, y: 18, z: -21, rx: 0.30, ry: Math.PI + 0.35, rz: -0.16 },
    { w: 39, h: 35, bulge: 7.0, twist: 0.55, topRatio: 0.76, skewTop: -2.0, topSlope: 4.2, x: -22, y: 24, z: -25, rx: 0.25, ry: Math.PI + 0.10, rz: -0.07 },
    { w: 40, h: 37, bulge: 7.2, twist: -0.55, topRatio: 0.75, skewTop: 3.5, topSlope: -4.8, x: 10, y: 25, z: -26, rx: 0.24, ry: Math.PI - 0.12, rz: 0.09 },
    { w: 34, h: 26, bulge: 5.5, twist: 0.5, topRatio: 0.64, skewTop: 6.8, topSlope: 3.8, x: 42, y: 17, z: -22, rx: 0.34, ry: Math.PI - 0.38, rz: 0.18 },

    // --- C. 2 VOILES PROUES (Est au-dessus de la cascade & Ouest vers le Lac) ---
    { w: 34, h: 22, bulge: 4.8, twist: 0.45, topRatio: 0.62, skewTop: 4.0, topSlope: 3.0, x: 56, y: 18, z: 4, rx: -0.42, ry: Math.PI * 0.5 + 0.15, rz: -0.12 },
    { w: 32, h: 23, bulge: 5.0, twist: -0.45, topRatio: 0.60, skewTop: -4.5, topSlope: -3.2, x: -72, y: 19, z: 2, rx: -0.38, ry: -Math.PI * 0.5 - 0.12, rz: 0.14 },

    // --- D. 2 GRANDES VOILES-AILES SOMMITALES (canopées obliques flottant au-dessus des terrasses !) ---
    { w: 42, h: 24, bulge: 5.4, twist: 0.4, topRatio: 0.80, skewTop: -4.0, topSlope: 3.5, x: -18, y: 37, z: 6, rx: -0.92, ry: -0.14, rz: 0.12 },
    { w: 38, h: 22, bulge: 5.2, twist: -0.4, topRatio: 0.78, skewTop: 4.5, topSlope: -3.2, x: 18, y: 35, z: -5, rx: 0.90, ry: Math.PI + 0.16, rz: -0.14 },
  ];

  sailSpecs.forEach((sp) => {
    const sailGrp = buildGehrySailMesh(sp, {
      matGlass: matSailGlass,
      matFrame: matSteel,
      matWood: matGlulamWood,
      matSteel,
    });
    exteriorGroup.add(sailGrp);

    // Fines béquilles / tripodes en acier inox reliant la base de la voile à l'Iceberg
    const signZ = sp.z >= 0 ? 1 : -1;
    if (Math.abs(sp.z) > 12) {
      [-0.25, 0.25].forEach((uOff) => {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 14, 6), matSteel);
        strut.position.set(sp.x + uOff * sp.w * 0.5, sp.y - 6.5, sp.z * 0.56);
        strut.rotation.x = signZ * 0.68;
        strut.rotation.z = uOff * 0.4;
        exteriorGroup.add(strut);
      });
    }
  });

  // ==========================================================================
  // 4. INTÉRIEUR VISITABLE (LOD 0) : HALL CATHÉDRALE, AUDITORIUM & ŒUVRES
  // ==========================================================================
  addBox(interiorGroup, 34, 0.3, 26, 32, 1.05, 2, matInteriorFloor, { cast: false });
  // Colonnes sculpturales blanches dans le Hall
  for (let cx = 20; cx <= 44; cx += 8) {
    addCyl(interiorGroup, 0.42, 0.52, 11.2, 10, cx, 6.6, -8.5, matDuctal);
    addCyl(interiorGroup, 0.42, 0.52, 11.2, 10, cx, 6.6, 12.5, matDuctal);
  }
  // Auditorium en 7 gradins bois chaud descendant vers la scène & la baie de la cascade !
  for (let row = 0; row < 7; row++) {
    addBox(interiorGroup, 1.8, 0.55 + row * 0.42, 14, 24 + row * 2.1, 1.3 + (0.55 + row * 0.42) * 0.5, 4.5, matAuditoriumWood, { cast: false });
  }
  // Scène de l'Auditorium face à la grande baie vitrée Est ouvrant sur la cascade
  addBox(interiorGroup, 5.5, 0.85, 16, 43.5, 1.5, 4.5, matTerraceWood, { cast: false });

  // Œuvres d'art contemporain monumentales accrochées sur la cimaise Ouest du Hall (x = 16.6)
  const artColors = [0xd6453a, 0x2b6cb0, 0xe8b931, 0x2f855a];
  artColors.forEach((hex, idx) => {
    const artMat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 });
    addBox(interiorGroup, 0.22, 3.8, 4.4, 16.6, 5.4, -7.2 + idx * 5.6, artMat, { cast: false });
  });

  const interiorLights = [];
  [
    { x: -16, y: 16, z: 0, base: 0.6, night: 4.5, dist: 100 },
    { x: 24, y: 14, z: 4, base: 0.6, night: 4.2, dist: 95 },
    { x: -46, y: 15, z: 2, base: 0.5, night: 3.6, dist: 85 },
  ].forEach((cfg) => {
    const pl = new THREE.PointLight(0xffe7ba, cfg.base, cfg.dist, 1.6);
    pl.position.set(cfg.x, cfg.y, cfg.z);
    interiorGroup.add(pl);
    interiorLights.push({ light: pl, base: cfg.base, night: cfg.night });
  });

  // ==========================================================================
  // 5. LE BOIS DE BOULOGNE LUXURIANT (~620 ARBRES), JARDIN D'ACCLIMATATION & LAC INFÉRIEUR
  // ==========================================================================
  addBox(envGroup, 680, 0.22, 13, 140, 0.14, -74, matForestPath, { cast: false });
  addBox(envGroup, 11, 0.22, 560, -142, 0.14, 80, matForestPath, { cast: false });
  addBox(envGroup, 520, 0.22, 10, -120, 0.14, 165, matForestPath, { ry: 0.22, cast: false });

  // Jardin d'Acclimatation voisin (Nord-Est) : rivière & kiosque
  const jdaRiver = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.28, 24), matPoolWater);
  jdaRiver.scale.set(2.2, 1, 0.55);
  jdaRiver.position.set(172, 0.16, -24);
  envGroup.add(jdaRiver);
  addCyl(envGroup, 9.5, 9.8, 0.8, 12, 186, 0.4, -78, matStonePaving, { cast: false });
  addCyl(envGroup, 8.2, 9.2, 4.2, 12, 186, 6.2, -78, matGoldLV);
  for (let ki = 0; ki < 8; ki++) {
    const ka = (ki / 8) * Math.PI * 2;
    addCyl(envGroup, 0.24, 0.28, 4.6, 6, 186 + Math.cos(ka) * 7.2, 2.8, -78 + Math.sin(ka) * 7.2, matDuctal);
  }

  // Grand Lac Inférieur du Bois de Boulogne (Sud-Ouest) + île boisée
  const lacInf = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 0.3, 28), matPoolWater);
  lacInf.scale.set(1.15, 1, 2.35);
  lacInf.rotation.y = 0.24;
  lacInf.position.set(-340, 0.14, 340);
  envGroup.add(lacInf);
  const lacIsland = new THREE.Mesh(new THREE.CylinderGeometry(38, 42, 1.4, 18), matLawn);
  lacIsland.scale.set(0.85, 1, 2.1);
  lacIsland.rotation.y = 0.24;
  lacIsland.position.set(-340, 0.6, 340);
  envGroup.add(lacIsland);

  // Forêt dense du Bois de Boulogne (~620 arbres variés en 2 InstancedMesh = 2 DC)
  const treeCoords = [];
  let tSeed = 2014;
  const tRnd = () => {
    tSeed = (tSeed * 1664525 + 1013904223) >>> 0;
    return (tSeed & 0xffff) / 0xffff;
  };

  for (let i = 0; i < 780; i++) {
    const tx = -640 + tRnd() * 1080;
    const tz = -400 + tRnd() * 1060;

    // Dégager la Fondation, son bassin et son parvis d'entrée
    if (Math.abs(tx - 2) < 98 && Math.abs(tz) < 54) continue;
    if (tx > 20 && tx < 92 && tz > -66 && tz < -28) continue;
    // Dégager les allées
    if (Math.abs(tz + 74) < 13 && tx > -150 && tx < 440) continue;
    if (Math.abs(tx + 142) < 11 && tz > -160 && tz < 350) continue;
    // Dégager la rivière du Jardin d'Acclimatation et le kiosque
    if (Math.hypot((tx - 172) / 2.2, (tz + 24) / 0.55) < 34) continue;
    if (Math.hypot(tx - 186, tz + 78) < 16) continue;
    // Dégager l'eau du Lac Inférieur (en gardant son île boisée !)
    const dLac = Math.hypot((tx + 340) / 1.15, (tz - 340) / 2.35);
    const dIsl = Math.hypot((tx + 340) / 0.85, (tz - 340) / 2.1);
    if (dLac < 122 && dIsl > 34) continue;

    treeCoords.push({
      x: tx,
      z: tz,
      scale: 0.82 + tRnd() * 0.92,
      tone: tRnd(),
    });
  }

  if (treeCoords.length > 0) {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const trunksInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.52, 6.2, 6), trunkMat, treeCoords.length);
    const crownsInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(4.6, 1), leafMat, treeCoords.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    treeCoords.forEach((tr, idx) => {
      dummy.position.set(tr.x, 3.1 * tr.scale, tr.z);
      dummy.rotation.set(0, idx * 0.9, 0);
      dummy.scale.set(tr.scale, tr.scale, tr.scale);
      dummy.updateMatrix();
      trunksInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tr.x, (6.2 + 3.5) * tr.scale, tr.z);
      dummy.scale.set(tr.scale * 1.12, tr.scale * 0.92, tr.scale * 1.12);
      dummy.updateMatrix();
      crownsInst.setMatrixAt(idx, dummy.matrix);

      if (tr.tone < 0.30) col.setHex(0x2c5c29);
      else if (tr.tone < 0.65) col.setHex(0x3f7334);
      else if (tr.tone < 0.88) col.setHex(0x55883c);
      else col.setHex(0x7e913a);
      crownsInst.setColorAt(idx, col);
    });
    trunksInst.instanceMatrix.needsUpdate = true;
    crownsInst.instanceMatrix.needsUpdate = true;
    if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
    envGroup.add(trunksInst, crownsInst);
  }

  // Fusion géométrique par matériau (garde très peu de draw calls !)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(interiorGroup);

  // ==========================================================================
  // 6. COLLISIONS & SOL VISITABLE
  // ==========================================================================
  function getFloorHeightAt(wx, wz, curY = 0) {
    const { lx, lz } = worldToFlvLocal(wx, wz);
    if (curY > 28 && Math.abs(lx + 24) < 14 && Math.abs(lz + 3) < 9) return 32.3;
    if (curY > 24 && Math.abs(lx - 6) < 14 && Math.abs(lz - 4) < 8) return 28.1;
    if (curY > 19 && Math.abs(lx - 24) < 13 && Math.abs(lz - 2) < 9) return 21.9;
    if (Math.abs(lx - 26) < 24 && Math.abs(lz + 1) < 14) return 1.2;
    return 0.4;
  }

  // ==========================================================================
  // 7. VISITE GUIDÉE AUDIO 360° & 6 ÉTAPES POI
  // ==========================================================================
  const introChapter = {
    id: 'intro-fondation-lv',
    title: 'Fondation Louis Vuitton — Tour 360°',
    era: '2008 – 2014 • Frank Gehry',
    location: 'Bois de Boulogne • Jardin d’Acclimatation',
    history:
      "Inaugurée en octobre 2014 à la lisière du Jardin d'Acclimatation, au cœur du bois de Boulogne, la Fondation Louis Vuitton est un vaisseau de verre et de béton blanc imaginé par l'architecte américano-canadien Frank Gehry. Douze immenses voiles translucides semblent gonflées par le vent autour d'un cœur sculptural appelé l'Iceberg.",
    anecdote:
      "Pour concevoir ses douze voiles composées de 3 600 panneaux de verre cintrés presque tous uniques, les ingénieurs ont adapté des logiciels issus de l'industrie aéronautique et testé la maquette en soufflerie !",
    voiceover:
      "Bienvenue dans le bois de Boulogne, devant la Fondation Louis Vuitton. " +
      "Inauguré en 2014 et imaginé par l'architecte Frank Gehry, ce vaisseau contemporain marie la légèreté du verre à la puissance sculpturale de son cœur blanc appelé l'Iceberg. " +
      "Ses douze grandes voiles translucides reflètent le ciel et la forêt environnante au-dessus d'un vaste bassin en cascade. " +
      "Partons maintenant découvrir ses six étapes clés, des voiles de verre jusqu'aux terrasses panoramiques dominant le bois de Boulogne.",
  };

  const pois = [
    {
      id: 'flv-parvis-cascade',
      shortTitle: 'Parvis, Bassin & Cascade',
      title: 'Le Parvis, le Bassin-Miroir et la Cascade',
      era: '2014 • Eau & Lumière',
      location: 'Façade Nord-Est • Entrée principale',
      history:
        "La Fondation semble flotter sur un vaste bassin-miroir de 150 mètres de long qui double visuellement la hauteur de ses voiles de verre. Côté Est, une cascade monumentale en douze gradins descend de la Grotte vers le parvis d'accueil, animant l'entrée d'un murmure d'eau continu.",
      anecdote:
        "Frank Gehry a voulu que le visiteur traverse littéralement un plan d'eau pour pénétrer dans le musée, comme on embarque à bord d'un grand voilier amarré au bord du bois de Boulogne.",
      markerPos: flvLocalToWorld(56, 12, -16),
      cameraPos: flvLocalToWorld(126, 28, -56),
      target: flvLocalToWorld(32, 10, 4),
      fpsPos: flvLocalToWorld(68, 1.8, -24),
    },
    {
      id: 'flv-douze-voiles',
      shortTitle: 'Les 12 Voiles de Verre',
      title: 'Les Douze Grandes Voiles de Verre',
      era: '3 600 panneaux cintrés • 46 m',
      location: 'Enveloppe extérieure • Bois & Acier',
      history:
        "Déployées sur 13 500 mètres carrés de surface vitrée, les douze voiles de verre translucide s'élèvent jusqu'à 46 mètres de hauteur. Elles reposent sur une spectaculaire charpente mixte mêlant poutres en bois lamellé-collé de mélèze et tripodes en acier inoxydable.",
      anecdote:
        "Chaque panneau de verre est sérigraphié d'une fine trame blanche qui filtre le soleil, protège les œuvres d'art et permet au vaisseau de s'illuminer telle une lanterne nacrée à la tombée de la nuit.",
      markerPos: flvLocalToWorld(-8, 34, 28),
      cameraPos: flvLocalToWorld(-48, 36, 98),
      target: flvLocalToWorld(-4, 22, 6),
      fpsPos: flvLocalToWorld(-20, 1.8, 52),
    },
    {
      id: 'flv-iceberg-ductal',
      shortTitle: 'L’Iceberg en Ductal Blanc',
      title: 'L’Iceberg : Cœur Blanc des 11 Galeries',
      era: '19 000 panneaux Ductal • Béton fibré',
      location: 'Proue Ouest & Volumes centraux',
      history:
        "Sous la transparence des voiles se dresse l'Iceberg : un assemblage facetté de volumes blancs inclinés abritant les onze galeries d'exposition. Ses façades sont habillées de 19 000 panneaux de Ductal, un béton fibré ultra-haute performance moulé sur mesure.",
      anecdote:
        "Aucun des grands murs de l'Iceberg n'est parfaitement identique : cette géométrie fragmentée crée des puits de lumière zénithale et des perspectives inattendues entre chaque salle d'art contemporain.",
      markerPos: flvLocalToWorld(-56, 22, 4),
      cameraPos: flvLocalToWorld(-128, 32, -48),
      target: flvLocalToWorld(-34, 15, 0),
      fpsPos: flvLocalToWorld(-88, 1.8, -16),
    },
    {
      id: 'flv-auditorium-grotte',
      shortTitle: 'Hall & Auditorium de la Grotte',
      title: 'Le Hall d’Accueil et l’Auditorium',
      era: 'Acoustique & Art contemporain',
      location: 'Intérieur • Niveau Bassin',
      history:
        "Le hall cathédrale distribue les escaliers, passerelles et galeries dans une lumière naturelle changeante. Dans son prolongement, l'auditorium modulable de 350 places ouvre par une immense baie vitrée directement sur la cascade et le miroir d'eau.",
      anecdote:
        "L'auditorium accueille aussi bien des récitals de piano classiques que des installations sonores contemporaines, avec une acoustique réglable conçue par le spécialiste japonais Yasuhisa Toyota.",
      markerPos: flvLocalToWorld(32, 8.5, 2),
      cameraPos: flvLocalToWorld(20, 6.4, -6.5),
      target: flvLocalToWorld(38, 3.8, 4.5),
      fpsPos: flvLocalToWorld(22, 2.8, -5),
    },
    {
      id: 'flv-terrasses',
      shortTitle: 'Terrasses Panoramiques',
      title: 'Les Terrasses Panoramiques au Sommet',
      era: 'Belvédères • +32 m de hauteur',
      location: 'Toits de l’Iceberg • Sous les voiles',
      history:
        "Au sommet de l'Iceberg, un jeu de terrasses en bois reliées par des escaliers extérieurs permet de déambuler littéralement au milieu de la charpente des voiles de verre. Le regard embrasse la canopée du bois de Boulogne, La Défense à l'Ouest et la Tour Eiffel à l'Est.",
      anecdote:
        "C'est depuis ces terrasses hautes que l'on comprend le mieux la prouesse structurale de Frank Gehry : on y touche du regard les assemblages de bois lamellé-collé et d'acier tendus vers le ciel.",
      markerPos: flvLocalToWorld(-26, 35, -4),
      cameraPos: flvLocalToWorld(-66, 48, 34),
      target: flvLocalToWorld(-14, 28, -2),
      fpsPos: flvLocalToWorld(-26, 34.3, -4),
    },
    {
      id: 'flv-bois-boulogne',
      shortTitle: 'Bois de Boulogne & Jardin',
      title: 'Le Bois de Boulogne et le Jardin d’Acclimatation',
      era: '846 hectares • Second Empire (Haussmann)',
      location: 'Écrin forestier • 16e arrondissement',
      history:
        "Ancienne forêt royale réaménagée sous Napoléon III par le baron Haussmann et l'ingénieur Alphand, le bois de Boulogne déploie 846 hectares de chênes, de lacs et d'allées cavalières. La Fondation dialogue directement avec le Jardin d'Acclimatation voisin et le grand Lac Inférieur.",
      anecdote:
        "En 1860, Napoléon III inaugura le Jardin d'Acclimatation juste à côté de l'emplacement actuel de la Fondation : plus de 150 ans plus tard, les voiles de verre de Gehry prolongent cette tradition de promenade et de découverte.",
      markerPos: flvLocalToWorld(140, 26, -65),
      cameraPos: flvLocalToWorld(235, 92, -175),
      target: flvLocalToWorld(-20, 14, 30),
      fpsPos: flvLocalToWorld(110, 1.8, -68),
    },
  ];

  // ==========================================================================
  // 8. LOD & ANIMATION (CASCADE + ILLUMINATION NOCTURNE NACRÉE)
  // ==========================================================================
  let currentLod = 0;
  let elapsed = 0;

  function setLodLevel(level) {
    currentLod = level;
    interiorGroup.visible = level === 0;
    animGroup.visible = level <= 1;
  }

  function update(dt, nightFactor, glassGlow, isActiveMonument) {
    elapsed += dt;

    if (animGroup.visible) {
      for (let i = 0; i < cascadeStrips.length; i++) {
        const s = cascadeStrips[i];
        s.mesh.position.y = s.baseY + Math.sin(elapsed * 4.5 - s.phase) * 0.06;
      }
    }

    matSailGlass.emissiveIntensity = 0.14 + glassGlow * 0.78 + (isActiveMonument ? 0.05 : 0);
    matDuctal.emissiveIntensity = 0.08 + nightFactor * 0.16;
    matCascadeFoam.emissiveIntensity = 0.22 + nightFactor * 0.65;
    matGoldLV.emissiveIntensity = 0.18 + nightFactor * 0.55;

    const lightMult = currentLod === 0 ? 1.0 : 0.0;
    for (let i = 0; i < interiorLights.length; i++) {
      const it = interiorLights[i];
      it.light.intensity = THREE.MathUtils.lerp(it.base, it.night, nightFactor) * lightMult;
    }
  }

  return {
    root,
    exteriorGroup,
    interiorGroup,
    envGroup,
    animGroup,
    introChapter,
    pois,
    colliders,
    circleColliders,
    worldBounds: {
      minX: FLV_WORLD_POS.x - 420,
      maxX: FLV_WORLD_POS.x + 360,
      minZ: FLV_WORLD_POS.z - 320,
      maxZ: FLV_WORLD_POS.z + 420,
    },
    getFloorHeightAt,
    fpsSpawnPos: flvLocalToWorld(74, 1.85, -24),
    fpsSpawnTarget: flvLocalToWorld(10, 16, 0),
    setLodLevel,
    update,
  };
}
