import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * ATMOSPHÈRE VIVANTE DES QUAIS DE SEINE (ÉCHELLE 1:1 GPS / OSM)
 * Conçue pour enrichir la croisière Bateau-Mouche sans coût FPS (~12 draw calls, 0 PointLight) :
 *  1. 12 Péniches & Guinguettes amarrées au ras des quais OSM (marge >= 42 m du chenal)
 *     - Coques bleu marine, bordeaux & vert forêt, cabines crème, terrasses teck
 *     - Guirlandes lumineuses ambrées & hublots chaleureux au coucher de soleil & de nuit
 *  2. Quais bas vivants : ~66 platanes parisiens, bancs & ~48 promeneurs sur les berges
 *  3. 18 Mouettes parisiennes planant et battant des ailes au-dessus du fleuve (masquées la nuit)
 * ============================================================================
 */

// 12 emplacements vérifiés sur paris-osm-water.bin :
// barge (bx, bz) 100 % dans l'eau à 4,2 m du mur de quai ; quay (qx, qz) 100 % sur la berge sèche ;
// tous distants de 42 m à 75 m de la trajectoire du Bateau-Mouche.
const MOORING_SITES = [
  { name: 'Quai de la Tournelle',   bx: 829.3,   bz: 1493.6, qx: 824.8,   qz: 1502.2, rotY: 2.664,  len: 30, hull: 0, guinguette: true,  trees: true },
  { name: 'Quai Malaquais',         bx: -736.3,  bz: 566.8,  qx: -739.3,  qz: 576.0,  rotY: 2.834,  len: 32, hull: 1, guinguette: true,  trees: true },
  { name: 'Port du Louvre',         bx: -877.7,  bz: 393.0,  qx: -874.3,  qz: 383.9,  rotY: 2.791,  len: 34, hull: 2, guinguette: false, trees: true },
  { name: 'Port de Solférino',      bx: -1415.7, bz: 254.6,  qx: -1420.0, qz: 263.3,  rotY: 2.690,  len: 36, hull: 0, guinguette: true,  trees: false },
  { name: 'Port des Tuileries',     bx: -1549.3, bz: 83.0,   qx: -1545.2, qz: 74.2,   rotY: 2.704,  len: 32, hull: 1, guinguette: true,  trees: true },
  { name: 'Port de la Concorde',    bx: -2079.4, bz: -102.1, qx: -2078.7, qz: -111.8, rotY: 3.066,  len: 34, hull: 2, guinguette: true,  trees: true },
  { name: 'Port des Invalides',     bx: -2578.5, bz: 33.8,   qx: -2578.5, qz: 43.5,   rotY: -3.142, len: 36, hull: 0, guinguette: true,  trees: true },
  { name: 'Port des Champs-Élysées',bx: -2698.7, bz: -74.2,  qx: -2699.3, qz: -83.9,  rotY: -3.086, len: 34, hull: 1, guinguette: true,  trees: true },
  { name: 'Port du Gros-Caillou',   bx: -2907.5, bz: 36.8,   qx: -2907.5, qz: 46.5,   rotY: -3.142, len: 30, hull: 2, guinguette: true,  trees: true },
  { name: 'Port de la Conférence',  bx: -3429.4, bz: -9.1,   qx: -3433.0, qz: -18.1,  rotY: -2.764, len: 38, hull: 0, guinguette: true,  trees: true },
  { name: 'Port Debilly',           bx: -3777.2, bz: 184.3,  qx: -3783.8, qz: 177.3,  rotY: -2.383, len: 32, hull: 1, guinguette: true,  trees: true },
  { name: 'Port de Suffren',        bx: -3962.9, bz: 563.4,  qx: -3955.2, qz: 569.3,  rotY: -2.230, len: 34, hull: 2, guinguette: true,  trees: true },
];

// Zones de vol des 18 mouettes parisiennes (au-dessus du fleuve, y = 15..28 m)
const SEAGULL_ZONES = [
  { cx: 360,   cz: 1210, r: 46, yBase: 19, count: 4 }, // Notre-Dame / Petit Bras
  { cx: -610,  cz: 530,  r: 52, yBase: 17, count: 5 }, // Pont des Arts / Louvre
  { cx: -2300, cz: -30,  r: 55, yBase: 21, count: 5 }, // Pont Alexandre-III
  { cx: -3850, cz: 390,  r: 58, yBase: 23, count: 4 }, // Pont d'Iéna / Tour Eiffel
];

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function buildSeineAtmosphere(scene) {
  const group = new THREE.Group();
  group.name = 'SeineAtmosphereGroup';

  const staticGroup = new THREE.Group();
  staticGroup.name = 'SeineAtmosphereStatic';
  group.add(staticGroup);

  // --- Matériaux partagés ---
  const hullMats = [
    new THREE.MeshStandardMaterial({ name: 'Peniche_HullNavy',     color: 0x1e3046, roughness: 0.56, metalness: 0.22 }),
    new THREE.MeshStandardMaterial({ name: 'Peniche_HullBurgundy', color: 0x61222d, roughness: 0.58, metalness: 0.18 }),
    new THREE.MeshStandardMaterial({ name: 'Peniche_HullForest',   color: 0x224436, roughness: 0.58, metalness: 0.18 }),
  ];
  const matCream = new THREE.MeshStandardMaterial({
    name: 'Peniche_CreamCabin',
    color: 0xf2ead9,
    roughness: 0.72,
    metalness: 0.04,
    emissive: new THREE.Color(0xffd28c),
    emissiveIntensity: 0.0,
  });
  const matTeak = new THREE.MeshStandardMaterial({
    name: 'Peniche_TeakWood',
    color: 0x9b6e44,
    roughness: 0.78,
    metalness: 0.04,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({
    name: 'Peniche_DarkMetal',
    color: 0x252a30,
    roughness: 0.48,
    metalness: 0.72,
  });
  const matCabinWindow = new THREE.MeshStandardMaterial({
    name: 'Peniche_CabinWindow',
    color: 0x263848,
    roughness: 0.22,
    metalness: 0.45,
    emissive: new THREE.Color(0xffbe5c),
    emissiveIntensity: 0.12,
  });
  const matFairyBulb = new THREE.MeshStandardMaterial({
    name: 'Peniche_FairyBulb',
    color: 0xfff5d6,
    roughness: 0.25,
    metalness: 0.0,
    emissive: new THREE.Color(0xffbd52),
    emissiveIntensity: 0.30,
  });
  const matTreeTrunk = new THREE.MeshStandardMaterial({
    name: 'Quay_PlaneTrunk',
    color: 0x6b5c4c,
    roughness: 0.92,
  });
  const matTreeCanopy = new THREE.MeshStandardMaterial({
    name: 'Quay_PlaneCanopy',
    color: 0x5c7248,
    roughness: 0.86,
  });
  const matStroller = new THREE.MeshStandardMaterial({
    name: 'Quay_Stroller',
    color: 0x3b4452,
    roughness: 0.80,
  });
  const matSeagull = new THREE.MeshStandardMaterial({
    name: 'Seine_Seagull',
    color: 0xf7f8fa,
    roughness: 0.55,
    metalness: 0.04,
  });

  // ==========================================================================
  // 1. 12 PÉNICHES & GUINGUETTES AMARRÉES + GUIRLANDES LUMINEUSES
  // ==========================================================================
  const fairyBulbPositions = [];
  const tmpWorldPos = new THREE.Vector3();

  MOORING_SITES.forEach((site, idx) => {
    const bg = new THREE.Group();
    bg.position.set(site.bx, 0.05, site.bz);
    bg.rotation.y = site.rotY;

    const L = site.len;
    const W = 5.2;
    const hullMat = hullMats[site.hull % hullMats.length];

    // Coque principale de péniche Freycinet + proue & poupe effilées
    addBox(bg, L * 0.82, 1.55, W, 0, 0.72, 0, hullMat);
    addBox(bg, L * 0.11, 1.50, W * 0.78, L * 0.45, 0.75, 0, hullMat);
    addBox(bg, L * 0.11, 1.50, W * 0.78, -L * 0.45, 0.75, 0, hullMat);
    // Liston crème & plat-bord teck
    addBox(bg, L * 0.84, 0.18, W + 0.16, 0, 1.48, 0, matCream, 0, 0, 0, false);
    addBox(bg, L * 0.80, 0.12, W - 0.35, 0, 1.55, 0, matTeak, 0, 0, 0, false);

    // Superstructure / cabine centrale crème + timonerie arrière
    const cabinLen = L * 0.50;
    addBox(bg, cabinLen, 1.55, W - 1.0, -L * 0.06, 2.32, 0, matCream);
    addBox(bg, cabinLen + 0.2, 0.14, W - 0.8, -L * 0.06, 3.12, 0, matTeak);
    // Timonerie (poste de pilotage)
    addBox(bg, 3.8, 1.95, W - 1.5, -L * 0.36, 2.55, 0, matCream);
    addBox(bg, 4.1, 0.14, W - 1.3, -L * 0.36, 3.56, 0, hullMat);
    addBox(bg, 3.4, 0.72, W - 1.42, -L * 0.36, 2.95, 0, matCabinWindow, 0, 0, 0, false);

    // Rangées de hublots & grandes baies lumineuses de cabine (des 2 côtés)
    const winCount = 5;
    for (let w = 0; w < winCount; w++) {
      const wx = -L * 0.06 - cabinLen * 0.38 + (w / (winCount - 1)) * (cabinLen * 0.76);
      [-1, 1].forEach((side) => {
        addBox(bg, 1.75, 0.78, 0.12, wx, 2.42, side * ((W - 1.0) * 0.5 + 0.03), matCabinWindow, 0, 0, 0, false);
      });
    }

    // Garde-corps métal sombre sur la terrasse avant
    [-1, 1].forEach((side) => {
      addBox(bg, L * 0.30, 0.08, 0.08, L * 0.28, 2.35, side * (W * 0.44), matDarkMetal, 0, 0, 0, false);
    });

    // Poteaux & guirlandes lumineuses de guinguette au-dessus du pont et de la terrasse
    const postXs = [-L * 0.34, -L * 0.06, L * 0.22, L * 0.40];
    postXs.forEach((px) => {
      [-1, 1].forEach((side) => {
        addCyl(bg, 0.045, 0.055, 2.6, 5, px, 2.85, side * (W * 0.43), matDarkMetal, 0, 0, 0, false);
      });
    });

    bg.updateMatrixWorld(true);
    if (site.guinguette) {
      // 18 ampoules de guirlande en chaînette douce sur chaque péniche-guinguette
      for (let seg = 0; seg < postXs.length - 1; seg++) {
        const x0 = postXs[seg];
        const x1 = postXs[seg + 1];
        for (let b = 0; b < 6; b++) {
          const u = (b + 0.5) / 6;
          const lx = x0 + (x1 - x0) * u;
          const sag = Math.sin(u * Math.PI) * 0.48;
          const ly = 4.05 - sag;
          const sideSign = (seg + idx) % 2 === 0 ? (b % 2 === 0 ? 1 : -1) : (b % 2 === 0 ? -1 : 1);
          const lz = sideSign * (W * 0.36);
          tmpWorldPos.set(lx, ly, lz).applyMatrix4(bg.matrixWorld);
          fairyBulbPositions.push(tmpWorldPos.clone());
        }
      }
    }

    staticGroup.add(bg);
  });

  // 1 seul InstancedMesh pour toutes les ampoules de guirlandes (~198 ampoules -> 1 Draw Call !)
  const fairyMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 7, 6), matFairyBulb, fairyBulbPositions.length);
  fairyMesh.castShadow = false;
  fairyMesh.receiveShadow = false;
  const dummy = new THREE.Object3D();
  fairyBulbPositions.forEach((pt, i) => {
    dummy.position.copy(pt);
    dummy.scale.setScalar(1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    fairyMesh.setMatrixAt(i, dummy.matrix);
  });
  fairyMesh.instanceMatrix.needsUpdate = true;
  group.add(fairyMesh);

  // ==========================================================================
  // 2. QUAIS BAS VIVANTS : ~66 PLATANES PARISIENS, BANCS & ~48 PROMENEURS
  // ==========================================================================
  const treeMatrices = [];
  const canopyMatrices = [];
  const canopyColors = [];
  const strollerMatrices = [];
  const strollerColors = [];
  const benchGroup = staticGroup;

  const leafPalette = [
    new THREE.Color(0x556e43),
    new THREE.Color(0x637a4c),
    new THREE.Color(0x4b623c),
    new THREE.Color(0x738252),
  ];
  const coatPalette = [
    new THREE.Color(0x2d3748),
    new THREE.Color(0x5a3e36),
    new THREE.Color(0x3a4d3f),
    new THREE.Color(0x7b5e4b),
    new THREE.Color(0x2b3c58),
    new THREE.Color(0x6e353d),
  ];

  MOORING_SITES.forEach((site, sIdx) => {
    // Vecteur tangent le long du quai
    const tx = Math.cos(-site.rotY);
    const tz = Math.sin(-site.rotY);
    // Vecteur normal pointant vers la terre ferme (de barge -> quay)
    const ndx = site.qx - site.bx;
    const ndz = site.qz - site.bz;
    const nLen = Math.hypot(ndx, ndz) || 1;
    const nx = ndx / nLen;
    const nz = ndz / nLen;

    // 6 platanes par quai plantable (~66 arbres, jamais devant Orsay/Conciergerie/Institut)
    if (site.trees) {
      for (let i = 0; i < 6; i++) {
        const along = -56 + i * 22.5 + ((sIdx * 7 + i * 3) % 5) - 2;
        const inland = 2.8 + ((i + sIdx) % 2) * 1.4;
        const px = site.qx + tx * along + nx * inland;
        const pz = site.qz + tz * along + nz * inland;
        const h = 7.4 + ((sIdx * 5 + i * 11) % 5) * 0.75;
        const r = 3.2 + ((sIdx + i * 3) % 4) * 0.42;

        dummy.position.set(px, h * 0.5, pz);
        dummy.rotation.set(0, (sIdx + i) * 0.9, 0);
        dummy.scale.set(1, h / 8.0, 1);
        dummy.updateMatrix();
        treeMatrices.push(dummy.matrix.clone());

        dummy.position.set(px, h + r * 0.55, pz);
        dummy.rotation.set(0, (sIdx * 2 + i) * 1.1, 0);
        dummy.scale.set(r, r * 0.86, r);
        dummy.updateMatrix();
        canopyMatrices.push(dummy.matrix.clone());
        canopyColors.push(leafPalette[(sIdx + i) % leafPalette.length]);
      }
    }

    // 2 bancs parisiens en bois & fonte sur la berge par zone
    [-18, 18].forEach((along) => {
      const bx = site.qx + tx * along + nx * 0.4;
      const bz = site.qz + tz * along + nz * 0.4;
      addBox(benchGroup, 2.2, 0.14, 0.58, bx, 0.52, bz, matTeak, 0, site.rotY, 0, false);
      addBox(benchGroup, 2.2, 0.45, 0.10, bx + nx * 0.26, 0.82, bz + nz * 0.26, matTeak, 0, site.rotY, 0, false);
      addBox(benchGroup, 2.1, 0.48, 0.48, bx, 0.24, bz, matDarkMetal, 0, site.rotY, 0, false);
    });

    // 4 promeneurs stylisés admirant la Seine le long de chaque berge (48 au total)
    for (let p = 0; p < 4; p++) {
      const along = -34 + p * 22 + ((sIdx * 13 + p * 7) % 7) - 3;
      const inland = -0.8 + (p % 2) * 1.4;
      const sx = site.qx + tx * along + nx * inland;
      const sz = site.qz + tz * along + nz * inland;
      const personH = 1.62 + ((sIdx + p) % 3) * 0.09;
      dummy.position.set(sx, personH * 0.5, sz);
      dummy.rotation.set(0, site.rotY + Math.PI * 0.5 + (p - 1.5) * 0.25, 0);
      dummy.scale.set(1, personH / 1.7, 1);
      dummy.updateMatrix();
      strollerMatrices.push(dummy.matrix.clone());
      strollerColors.push(coatPalette[(sIdx * 3 + p) % coatPalette.length]);
    }
  });

  // InstancedMeshes Platanes (2 Draw Calls)
  const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.36, 8.0, 7), matTreeTrunk, treeMatrices.length);
  trunkInst.castShadow = false;
  trunkInst.receiveShadow = true;
  treeMatrices.forEach((m, i) => trunkInst.setMatrixAt(i, m));
  trunkInst.instanceMatrix.needsUpdate = true;

  const canopyInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.0, 1), matTreeCanopy, canopyMatrices.length);
  canopyInst.castShadow = false;
  canopyInst.receiveShadow = true;
  canopyMatrices.forEach((m, i) => {
    canopyInst.setMatrixAt(i, m);
    canopyInst.setColorAt(i, canopyColors[i]);
  });
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;

  // InstancedMesh Promeneurs (1 Draw Call : silhouette capsule élégante)
  const strollerInst = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.24, 1.22, 5, 8), matStroller, strollerMatrices.length);
  strollerInst.castShadow = false;
  strollerInst.receiveShadow = true;
  strollerMatrices.forEach((m, i) => {
    strollerInst.setMatrixAt(i, m);
    strollerInst.setColorAt(i, strollerColors[i]);
  });
  strollerInst.instanceMatrix.needsUpdate = true;
  if (strollerInst.instanceColor) strollerInst.instanceColor.needsUpdate = true;

  group.add(trunkInst, canopyInst, strollerInst);

  // Fusion géométrique statique des 12 péniches et bancs (~6 draw calls !)
  mergeStaticGroupByMaterial(staticGroup);

  // ==========================================================================
  // 3. 18 MOUETTES PARISIENNES PLANANTES & ANIMÉES (2 InstancedMesh = 2 DC)
  // ==========================================================================
  const gulls = [];
  SEAGULL_ZONES.forEach((z, zIdx) => {
    for (let i = 0; i < z.count; i++) {
      const idx = gulls.length;
      gulls.push({
        cx: z.cx,
        cz: z.cz,
        rx: z.r * (0.78 + ((idx * 17) % 10) * 0.045),
        rz: z.r * (0.62 + ((idx * 23) % 10) * 0.045),
        yBase: z.yBase + ((idx * 13) % 9) - 3.5,
        speed: (0.24 + ((idx * 7) % 5) * 0.04) * (zIdx % 2 === 0 ? 1 : -1),
        phase: (i / z.count) * Math.PI * 2 + zIdx * 1.1,
        flapFreq: 4.8 + (idx % 4) * 0.65,
        flapPhase: idx * 1.37,
        scale: 0.92 + (idx % 3) * 0.14,
      });
    }
  });

  const gullBodyGeo = new THREE.ConeGeometry(0.14, 0.85, 6);
  gullBodyGeo.rotateX(Math.PI * 0.5);
  const gullBodyInst = new THREE.InstancedMesh(gullBodyGeo, matSeagull, gulls.length);
  gullBodyInst.frustumCulled = false;

  // Aile articulée (pivotée à l'épaule : 2 instances par mouette -> 36 ailes)
  const wingGeo = new THREE.BoxGeometry(0.95, 0.045, 0.28);
  wingGeo.translate(0.475, 0, 0);
  const gullWingInst = new THREE.InstancedMesh(wingGeo, matSeagull, gulls.length * 2);
  gullWingInst.frustumCulled = false;

  group.add(gullBodyInst, gullWingInst);

  if (scene) {
    scene.add(group);
  }

  // Matrices temporaires (zéro allocation par frame)
  const gPos = new THREE.Vector3();
  const gDummy = new THREE.Object3D();
  const wDummy = new THREE.Object3D();
  let animTime = 0;

  function update(dt = 0, nightFactor = 0, boatPos = null) {
    void boatPos;
    const clampedDt = Math.min(Math.max(dt || 0, 0), 0.05);
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    animTime += clampedDt;

    // Illumination chaleureuse des guirlandes & hublots de péniches au coucher de soleil et la nuit
    matCream.emissiveIntensity = nf * 0.14;
    matCabinWindow.emissiveIntensity = 0.10 + nf * 1.35;
    matFairyBulb.emissiveIntensity = 0.25 + nf * 2.25;

    // Mouettes planantes (masquées en pleine nuit : nightFactor > 0.78)
    const showGulls = nf <= 0.78;
    gullBodyInst.visible = showGulls;
    gullWingInst.visible = showGulls;

    if (showGulls) {
      for (let i = 0; i < gulls.length; i++) {
        const g = gulls[i];
        const a = g.phase + animTime * g.speed;
        const x = g.cx + Math.cos(a) * g.rx;
        const z = g.cz + Math.sin(a) * g.rz;
        const y = g.yBase + Math.sin(animTime * 0.9 + g.phase) * 1.4;

        // Tangente de trajectoire
        const vx = -Math.sin(a) * g.rx * g.speed;
        const vz = Math.cos(a) * g.rz * g.speed;
        const heading = Math.atan2(vx, vz);
        const bank = g.speed > 0 ? -0.22 : 0.22;

        gPos.set(x, y, z);
        gDummy.position.copy(gPos);
        gDummy.rotation.set(0, heading, bank);
        gDummy.scale.setScalar(g.scale);
        gDummy.updateMatrix();
        gullBodyInst.setMatrixAt(i, gDummy.matrix);

        // Battement doux alternant plané et battements d'ailes
        const glideMix = 0.45 + 0.55 * Math.max(0, Math.sin(animTime * 0.55 + g.flapPhase));
        const flap = Math.sin(animTime * g.flapFreq + g.flapPhase) * 0.52 * glideMix;

        // Aile droite
        wDummy.position.copy(gPos);
        wDummy.rotation.set(0, heading, bank + flap);
        wDummy.scale.set(g.scale, g.scale, g.scale);
        wDummy.updateMatrix();
        gullWingInst.setMatrixAt(i * 2, wDummy.matrix);

        // Aile gauche (miroir X)
        wDummy.position.copy(gPos);
        wDummy.rotation.set(0, heading, bank - flap);
        wDummy.scale.set(-g.scale, g.scale, g.scale);
        wDummy.updateMatrix();
        gullWingInst.setMatrixAt(i * 2 + 1, wDummy.matrix);
      }
      gullBodyInst.instanceMatrix.needsUpdate = true;
      gullWingInst.instanceMatrix.needsUpdate = true;
    }
  }

  // Initialiser les positions dès la première frame
  update(0.016, 0.0, null);

  return { group, update };
}
