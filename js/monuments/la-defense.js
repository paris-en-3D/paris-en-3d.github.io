import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #13 : LA DÉFENSE & LA GRANDE ARCHE — V2 HAUTE FIDÉLITÉ (1:1)
 * Prolongement exact de l'Axe Historique (Louvre → Concorde → Arc → Grande Arche)
 *
 * Architecture & Intégration urbaine :
 *  - Textures de murs-rideaux 512×1024 ultra-nettes (verre bleu-acier, argent-miroir,
 *    bleu-nuit, bronze Hekla, verre-blanc Majunga) : zéro tache jaune le jour,
 *    illumination nocturne réaliste pilotée par nightFactor.
 *  - Grande Arche (110 m, Spreckelsen 1989) : hypercube creux marbre de Carrare
 *    avec les 4 chanfreins intérieurs à 45°, trame carrée 35 étages, grand escalier,
 *    Nuage translucide haubané, pylône & 2 ascenseurs vitrés animés, toit panoramique.
 *  - CNIT (1958) : grande voûte triangulaire courbe blanche nervurée sur 3 appuis +
 *    façades-rideaux triangulaires vitrées.
 *  - 28 gratte-ciels aux silhouettes authentiques (Tour First en étoile 231 m,
 *    Hekla facettée bronze 220 m, Majunga à strates 194 m, Total Coupole 190 m,
 *    T1 en voile penchée 185 m, Granite triangulaire 184 m, Areva noire 184 m,
 *    Saint-Gobain empilée 178 m, D2 ovoïde à diagrid 171 m, EDF lenticulaire 165 m,
 *    Cœur Défense jumelles arrondies 161 m, Alto évasée 160 m, Carpe Diem, Trinity…)
 *    + Les Quatre Temps & podiums urbains.
 *  - Intégration complète : Boulevard Circulaire, dalle dallée & jardins en terrasses,
 *    ~280 immeubles de couronne (Puteaux, Courbevoie, Neuilly-sur-Seine),
 *    bras de la Seine & Pont de Neuilly, Araignée rouge de Calder, Pouce de César,
 *    Bassin de Takis aux signaux lumineux animés.
 * ============================================================================
 */

// Position GPS exacte de la Grande Arche (48.8924° N, 2.2361° E)
export const DEFENSE_WORLD_POS = new THREE.Vector3(-7966, 0, -3225);
// Orientation exacte de l'Axe Historique : +X pointe droit vers l'Arc de Triomphe (-3658, -1156)
export const DEFENSE_ROT_Y = -0.4478; // -25.65°
const COS_D = Math.cos(DEFENSE_ROT_Y);
const SIN_D = Math.sin(DEFENSE_ROT_Y);

export function defenseLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    DEFENSE_WORLD_POS.x + lx * COS_D + lz * SIN_D,
    DEFENSE_WORLD_POS.y + ly,
    DEFENSE_WORLD_POS.z - lx * SIN_D + lz * COS_D
  );
}

export function worldToDefenseLocal(wx, wz) {
  const dx = wx - DEFENSE_WORLD_POS.x;
  const dz = wz - DEFENSE_WORLD_POS.z;
  return {
    lx: dx * COS_D - dz * SIN_D,
    lz: dx * SIN_D + dz * COS_D,
  };
}

/**
 * Texture mur-rideau architecturale HD (512×1024) :
 * - Jour : verre propre à reflet vertical ciel/horizon, allèges & meneaux fins,
 *   zéro bruit jaune/marron.
 * - Nuit : emissiveMap séparée de bandeaux de bureaux réalistes (off le jour).
 */
function createCurtainWallTextures({
  topHex,
  midHex,
  botHex,
  spandrelHex,
  mullionHex,
  rows = 46,
  cols = 18,
  seedOffset = 1,
}) {
  const w = 512;
  const h = 1024;
  const cColor = document.createElement('canvas');
  cColor.width = w;
  cColor.height = h;
  const ctx = cColor.getContext('2d');

  const cEmissive = document.createElement('canvas');
  cEmissive.width = w;
  cEmissive.height = h;
  const eCtx = cEmissive.getContext('2d');

  // Dégradé architectural ciel/reflet sur le verre
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0.0, topHex);
  g.addColorStop(0.42, midHex);
  g.addColorStop(0.72, botHex);
  g.addColorStop(1.0, topHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Reflets obliques très doux (nuages / immeubles voisins sur le vitrage)
  const refl = ctx.createLinearGradient(0, 0, w, h * 0.7);
  refl.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  refl.addColorStop(0.32, 'rgba(235,245,255,0.14)');
  refl.addColorStop(0.48, 'rgba(255,255,255,0.02)');
  refl.addColorStop(0.75, 'rgba(215,235,255,0.10)');
  refl.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = refl;
  ctx.fillRect(0, 0, w, h);

  // Emissive noire par défaut
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  let s = (7919 * seedOffset + 1337) >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xffff) / 0xffff;
  };

  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    const y = r * cellH;
    // Quelques étages occupés tard le soir (bandes continues de bureaux, pas un damier aléatoire moche)
    const floorLit = rnd() < 0.36;
    const floorWarm = rnd() < 0.65;
    let runLit = floorLit && rnd() < 0.5;

    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      // Très légère variation de luminosité de vitrage (réaliste, sobre)
      const v = rnd();
      if (v > 0.72) {
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(x + 1.5, y + 3, cellW - 3, cellH - 6);
      } else if (v < 0.22) {
        ctx.fillStyle = 'rgba(10,20,35,0.08)';
        ctx.fillRect(x + 1.5, y + 3, cellW - 3, cellH - 6);
      }

      if (floorLit) {
        if (rnd() < 0.28) runLit = !runLit;
        if (runLit) {
          eCtx.fillStyle = floorWarm ? '#ffe8bd' : '#d8ecff';
          eCtx.fillRect(x + 2, y + 4, cellW - 4, cellH - 9);
        }
      }
    }
    // Bandeau d'allège horizontal net
    ctx.fillStyle = spandrelHex;
    ctx.fillRect(0, y, w, Math.max(2.5, cellH * 0.24));
    // Fine ligne lumineuse d'aluminium
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, y + Math.max(2.5, cellH * 0.24), w, 1);
  }

  // Meneaux verticaux fins
  ctx.fillStyle = mullionHex;
  for (let c = 0; c <= cols; c++) {
    ctx.fillRect(c * cellW - 0.8, 0, 1.6, h);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(cEmissive);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  return { map, emissiveMap };
}

function createArcheMarbleTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f3ee';
  ctx.fillRect(0, 0, 512, 512);

  // Subtiles veines de marbre de Carrare
  ctx.strokeStyle = 'rgba(195, 198, 204, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.moveTo(0, (i * 31) % 512);
    ctx.bezierCurveTo(170, ((i * 53) % 512), 340, ((i * 71) % 512), 512, ((i * 29 + 40) % 512));
    ctx.stroke();
  }

  // Trame carrée monumentale iconique de Spreckelsen (panneaux 7×7)
  ctx.strokeStyle = 'rgba(155, 160, 168, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createEsplanadePaverTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfc9be';
  ctx.fillRect(0, 0, 512, 512);

  // Grands carreaux de granit clair avec variations douces
  const step = 32;
  let s = 9182;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xffff) / 0xffff;
  };
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const shade = Math.floor(198 + (rnd() - 0.5) * 14);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  ctx.strokeStyle = 'rgba(110, 108, 102, 0.28)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildLaDefenseMonument(scene) {
  const root = new THREE.Group();
  root.name = 'LaDefenseMonument';
  root.position.copy(DEFENSE_WORLD_POS);
  root.rotation.y = DEFENSE_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  const towersGroup = new THREE.Group();
  const envGroup = new THREE.Group();
  const animGroup = new THREE.Group();
  root.add(exteriorGroup, towersGroup, envGroup, animGroup);

  const colliders = [];
  const circleColliders = [];

  // --- MATÉRIAUX ARCHITECTURAUX ---
  const matMarble = new THREE.MeshStandardMaterial({
    map: createArcheMarbleTexture(),
    color: 0xffffff,
    emissive: new THREE.Color(0xf6f4ec),
    emissiveIntensity: 0.03,
    roughness: 0.36,
    metalness: 0.06,
  });
  const matCnitWhite = new THREE.MeshStandardMaterial({
    color: 0xf4f2ec,
    roughness: 0.44,
    metalness: 0.05,
  });
  const matWhiteConcrete = new THREE.MeshStandardMaterial({
    color: 0xe6e4de,
    roughness: 0.58,
    metalness: 0.06,
  });
  const matEsplanade = new THREE.MeshStandardMaterial({
    map: createEsplanadePaverTexture(),
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
  });
  const matDarkAsphalt = new THREE.MeshStandardMaterial({
    color: 0x2f333a,
    roughness: 0.92,
  });
  const matRoadStripe = new THREE.MeshStandardMaterial({
    color: 0xd8dce2,
    roughness: 0.75,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.24,
    metalness: 0.82,
  });
  const matDarkSteel = new THREE.MeshStandardMaterial({
    color: 0x2d3744,
    roughness: 0.36,
    metalness: 0.75,
  });
  const matBronzeFin = new THREE.MeshStandardMaterial({
    color: 0x8f7456,
    roughness: 0.32,
    metalness: 0.76,
  });
  const matNuage = new THREE.MeshStandardMaterial({
    color: 0xf7fbff,
    emissive: new THREE.Color(0xdaf0ff),
    emissiveIntensity: 0.1,
    roughness: 0.3,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const matCalderRed = new THREE.MeshStandardMaterial({
    color: 0xd9261f,
    roughness: 0.42,
    metalness: 0.2,
  });
  const matCesarBronze = new THREE.MeshStandardMaterial({
    color: 0x7a5e3b,
    roughness: 0.34,
    metalness: 0.74,
  });
  const matWater = new THREE.MeshStandardMaterial({
    color: 0x265474,
    roughness: 0.12,
    metalness: 0.55,
  });
  const matSeineWater = new THREE.MeshStandardMaterial({
    color: 0x2e5874,
    roughness: 0.16,
    metalness: 0.48,
  });
  const matGrass = new THREE.MeshStandardMaterial({
    color: 0x4f7842,
    roughness: 0.9,
  });
  const matRoofCap = new THREE.MeshStandardMaterial({
    color: 0xc2cad2,
    roughness: 0.42,
    metalness: 0.45,
  });

  // 5 familles de murs-rideaux HD (lumineux et cristallins le jour, illuminés la nuit)
  const towerPalettes = [
    // 0 : Verre bleu-acier lumineux (Tour First, T1, Granite, CB21)
    { topHex: '#7da8cc', midHex: '#a5cae6', botHex: '#5d8ab0', spandrelHex: '#436988', mullionHex: '#bdd8ec', rows: 52, cols: 20, seedOffset: 11 },
    // 1 : Verre argent-miroir clair (Cœur Défense, Saint-Gobain, Alto, Majunga)
    { topHex: '#b4c9da', midHex: '#dceaf5', botHex: '#95afc4', spandrelHex: '#748da3', mullionHex: '#eef5fa', rows: 48, cols: 18, seedOffset: 23 },
    // 2 : Verre bleu-nuit / ardoise élégant (Total Coupole, Areva, EDF)
    { topHex: '#435b73', midHex: '#5d7a96', botHex: '#33475c', spandrelHex: '#253546', mullionHex: '#7592ad', rows: 50, cols: 20, seedOffset: 37 },
    // 3 : Verre bronze-champagne métallisé (Hekla, Carpe Diem)
    { topHex: '#9d9589', midHex: '#c2b9aa', botHex: '#7e766b', spandrelHex: '#5e584e', mullionHex: '#d8d0c2', rows: 52, cols: 18, seedOffset: 53 },
    // 4 : Verre bleu-cristal trame Grande Arche & CNIT
    { topHex: '#6388a8', midHex: '#89aecb', botHex: '#4d6f8c', spandrelHex: '#365169', mullionHex: '#b5cde0', rows: 36, cols: 16, seedOffset: 71 },
  ];

  const towerMats = towerPalettes.map((p) => {
    const { map, emissiveMap } = createCurtainWallTextures(p);
    return new THREE.MeshStandardMaterial({
      map,
      emissiveMap,
      emissive: new THREE.Color(0xfff1d2),
      emissiveIntensity: 0.0, // 0 le jour → zéro tache jaune !
      roughness: 0.28,
      metalness: 0.26,
    });
  });

  function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    parent.add(m);
    return m;
  }

  // ==========================================================================
  // 1. LA GRANDE ARCHE DE LA DÉFENSE (110 m × 108 m × 112 m, pivotée de +6°)
  // ==========================================================================
  const archeGroup = new THREE.Group();
  archeGroup.rotation.y = THREE.MathUtils.degToRad(6.3);
  exteriorGroup.add(archeGroup);

  const archeH = 110;
  const archeW = 108; // largeur Z (façade vers Paris)
  const archeD = 112; // profondeur X
  const wallT = 19.2; // épaisseur des deux jambages latéraux
  const baseH = 10.2; // socle surélevé
  const roofH = 13.5; // tablier supérieur abritant le toit-terrasse

  // Socle massif de marbre
  addBox(archeGroup, archeD, baseH, archeW, 0, baseH * 0.5, 0, matMarble);

  // Parois Nord (-Z) & Sud (+Z) en marbre blanc + façades vitrées encastrées
  for (const s of [-1, 1]) {
    const zCenter = s * (archeW * 0.5 - wallT * 0.5);
    addBox(archeGroup, archeD, archeH, wallT, 0, archeH * 0.5, zCenter, matMarble);
    // Grands murs-rideaux extérieurs & intérieurs (verre bleu-cristal encastré)
    addBox(archeGroup, archeD - 14, archeH - 16, 1.0, 0, archeH * 0.5, s * (archeW * 0.5 + 0.35), towerMats[4]);
    addBox(archeGroup, archeD - 16, archeH - baseH - roofH - 4, 1.0, 0, baseH + (archeH - baseH - roofH) * 0.5, s * (archeW * 0.5 - wallT - 0.35), towerMats[4]);
    // Chanfreins intérieurs iconiques à 45° (haut et bas des parois internes)
    addBox(archeGroup, archeD - 2, 10, 10, 0, archeH - roofH - 2, s * (archeW * 0.5 - wallT - 2), matMarble, s * Math.PI * 0.25, 0, 0);
    addBox(archeGroup, archeD - 2, 10, 10, 0, baseH + 2, s * (archeW * 0.5 - wallT - 2), matMarble, -s * Math.PI * 0.25, 0, 0);
  }

  // Tablier supérieur (toit-terrasse panoramique +110 m)
  addBox(archeGroup, archeD, roofH, archeW, 0, archeH - roofH * 0.5, 0, matMarble);
  // Bandeaux vitrés panoramiques du toit + promenade centrale
  addBox(archeGroup, archeD - 12, 3.6, archeW + 0.6, 0, archeH - 5.2, 0, towerMats[4]);
  addBox(archeGroup, archeD - 26, 0.8, archeW - 26, 0, archeH + 0.4, 0, matEsplanade);
  // Garde-corps vitrés périphériques du toit
  addBox(archeGroup, archeD - 18, 1.6, 0.4, 0, archeH + 0.9, archeW * 0.5 - 9, matSteel);
  addBox(archeGroup, archeD - 18, 1.6, 0.4, 0, archeH + 0.9, -(archeW * 0.5 - 9), matSteel);
  addBox(archeGroup, 0.4, 1.6, archeW - 18, archeD * 0.5 - 9, archeH + 0.9, 0, matSteel);
  addBox(archeGroup, 0.4, 1.6, archeW - 18, -(archeD * 0.5 - 9), archeH + 0.9, 0, matSteel);

  // Encadrements biseautés Est & Ouest (le célèbre cadre blanc en creux de Spreckelsen)
  for (const sx of [-1, 1]) {
    addBox(archeGroup, 4.2, archeH, 6.2, sx * (archeD * 0.5 - 1.4), archeH * 0.5, archeW * 0.5 - 3.1, matMarble);
    addBox(archeGroup, 4.2, archeH, 6.2, sx * (archeD * 0.5 - 1.4), archeH * 0.5, -(archeW * 0.5 - 3.1), matMarble);
    addBox(archeGroup, 4.2, 6.2, archeW, sx * (archeD * 0.5 - 1.4), archeH - 3.1, 0, matMarble);
  }

  // Grand emmarchement Est vers le Parvis (32 marches monumentales en marbre)
  for (let i = 0; i < 32; i++) {
    const f = i / 32;
    const stepH = baseH * (1 - f);
    addBox(archeGroup, 1.4, stepH, 74, archeD * 0.5 + i * 1.15 + 0.7, stepH * 0.5, 0, matMarble);
  }

  // Le « Nuage » suspendu (Peter Rice) : double voile tendu translucide + câbles haubanés
  const nuageGeo = new THREE.PlaneGeometry(54, 46, 16, 12);
  nuageGeo.rotateX(-Math.PI * 0.5);
  const nPos = nuageGeo.attributes.position;
  for (let i = 0; i < nPos.count; i++) {
    const x = nPos.getX(i);
    const z = nPos.getZ(i);
    const wave = Math.cos(x * 0.085) * 2.8 + Math.cos(z * 0.095) * 2.2;
    nPos.setY(i, wave);
  }
  nuageGeo.computeVertexNormals();
  const nuageMesh = new THREE.Mesh(nuageGeo, matNuage);
  nuageMesh.position.set(10, 29, 0);
  archeGroup.add(nuageMesh);

  for (const [cx, cz] of [[32, 18], [32, -18], [-12, 18], [-12, -18]]) {
    addBox(archeGroup, 0.35, 36, 0.35, cx, 47, cz, matSteel);
  }

  // Pylône panoramique & 2 cabines d'ascenseurs animées
  const liftAnimRoot = new THREE.Group();
  liftAnimRoot.rotation.y = THREE.MathUtils.degToRad(6.3);
  animGroup.add(liftAnimRoot);

  for (const sz of [-4.2, 4.2]) {
    addBox(archeGroup, 0.75, archeH - baseH - roofH + 2, 0.75, -14, baseH + (archeH - baseH - roofH) * 0.5, sz, matSteel);
  }
  for (let y = 16; y < 95; y += 7.5) {
    addBox(archeGroup, 0.55, 0.55, 9.0, -14, y, 0, matSteel);
  }

  const liftCars = [];
  for (let i = 0; i < 2; i++) {
    const car = new THREE.Group();
    const carMat = new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      emissive: new THREE.Color(0x90c8ff),
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.65,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 5.2, 3.0), carMat);
    car.add(body);
    car.position.set(-14, 30 + i * 40, i === 0 ? -2.0 : 2.0);
    liftAnimRoot.add(car);
    liftCars.push({ group: car, phase: i * Math.PI });
  }

  colliders.push(
    { minX: DEFENSE_WORLD_POS.x - 56, maxX: DEFENSE_WORLD_POS.x + 56, minZ: DEFENSE_WORLD_POS.z - 56, maxZ: DEFENSE_WORLD_POS.z - 34 },
    { minX: DEFENSE_WORLD_POS.x - 56, maxX: DEFENSE_WORLD_POS.x + 56, minZ: DEFENSE_WORLD_POS.z + 34, maxZ: DEFENSE_WORLD_POS.z + 56 }
  );

  // ==========================================================================
  // 2. LE CNIT (1958) — VOÛTE TRIANGULAIRE BLANCHE NERVURÉE SUR 3 APPUIS
  // ==========================================================================
  const cnitGroup = new THREE.Group();
  cnitGroup.position.set(220, 0.6, -162);
  cnitGroup.rotation.y = THREE.MathUtils.degToRad(24);
  exteriorGroup.add(cnitGroup);

  // Vraie coque triangulaire double courbure (paraboloïde sur triangle équilatéral)
  const cnitR = 114;
  const cnitCrownH = 48;
  const cnitVerts = [
    [cnitR, 0],
    [-cnitR * 0.5, cnitR * 0.866],
    [-cnitR * 0.5, -cnitR * 0.866],
  ];
  // 3 grands arcs paraboliques en coque blanche épaisse entre chaque sommet et le dôme central
  const subN = 14;
  const cnitPositions = [];
  const cnitIndices = [];
  const evalCnitH = (u, v, w) => {
    // u,v,w coordonnées barycentriques (somme = 1). Zéro aux 3 sommets, 48 m au centre & 40 m au milieu des arêtes !
    const edgeArc = 4 * (u * v + v * w + w * u);
    const centerDome = 27 * u * v * w;
    return Math.max(0.8, cnitCrownH * (0.76 * Math.pow(edgeArc, 0.72) + 0.24 * centerDome));
  };

  const gridIdx = [];
  let vCount = 0;
  for (let i = 0; i <= subN; i++) {
    gridIdx[i] = [];
    for (let j = 0; j <= subN - i; j++) {
      const k = subN - i - j;
      const u = i / subN, v = j / subN, w = k / subN;
      const px = u * cnitVerts[0][0] + v * cnitVerts[1][0] + w * cnitVerts[2][0];
      const pz = u * cnitVerts[0][1] + v * cnitVerts[1][1] + w * cnitVerts[2][1];
      const py = evalCnitH(u, v, w);
      cnitPositions.push(px, py, pz);
      gridIdx[i][j] = vCount++;
    }
  }
  for (let i = 0; i < subN; i++) {
    for (let j = 0; j < subN - i; j++) {
      const a = gridIdx[i][j];
      const b = gridIdx[i + 1][j];
      const c = gridIdx[i][j + 1];
      cnitIndices.push(a, b, c);
      if (j + 1 < subN - i) {
        const d = gridIdx[i + 1][j + 1];
        cnitIndices.push(b, d, c);
      }
    }
  }
  const cnitShellGeo = new THREE.BufferGeometry();
  cnitShellGeo.setAttribute('position', new THREE.Float32BufferAttribute(cnitPositions, 3));
  cnitShellGeo.setIndex(cnitIndices);
  cnitShellGeo.computeVertexNormals();
  const cnitMatShell = matCnitWhite.clone();
  cnitMatShell.side = THREE.DoubleSide;
  cnitGroup.add(new THREE.Mesh(cnitShellGeo, cnitMatShell));

  // 3 grandes façades-rideaux vitrées paraboliques sous les arcs du CNIT
  for (let e = 0; e < 3; e++) {
    const pA = cnitVerts[e];
    const pB = cnitVerts[(e + 1) % 3];
    const wallPts = [];
    const wallIdx = [];
    const segs = 16;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const x = pA[0] + (pB[0] - pA[0]) * t;
      const z = pA[1] + (pB[1] - pA[1]) * t;
      const h = Math.max(1, cnitCrownH * 0.76 * Math.pow(4 * t * (1 - t), 0.72));
      wallPts.push(x * 0.96, 0, z * 0.96);
      wallPts.push(x * 0.96, h - 0.6, z * 0.96);
    }
    for (let s = 0; s < segs; s++) {
      const i0 = s * 2;
      wallIdx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPts, 3));
    wg.setIndex(wallIdx);
    wg.computeVertexNormals();
    const mGlass = towerMats[4].clone();
    mGlass.side = THREE.DoubleSide;
    cnitGroup.add(new THREE.Mesh(wg, mGlass));
  }
  // 3 culées massives de béton aux pointes du CNIT
  for (const [vx, vz] of cnitVerts) {
    addBox(cnitGroup, 16, 12, 16, vx * 0.96, 5, vz * 0.96, matWhiteConcrete);
  }

  // ==========================================================================
  // 2B. LES QUATRE TEMPS (SOCLE COMMERCIAL BLANC & VERRE AU SUD DU PARVIS)
  // ==========================================================================
  addBox(exteriorGroup, 210, 22, 118, 175, 11.5, 165, matWhiteConcrete);
  addBox(exteriorGroup, 206, 14, 120, 175, 11.5, 165, towerMats[1]);
  // Verrière-dôme de la Clairière des Quatre Temps
  const qtDome = new THREE.Mesh(new THREE.CylinderGeometry(28, 34, 8, 12), matNuage);
  qtDome.position.set(175, 25, 165);
  exteriorGroup.add(qtDome);

  // ==========================================================================
  // 3. SKYLINE ARCHITECTURALE SCULPTÉE — 28 GRATTE-CIELS ICONIQUES
  // ==========================================================================
  function createExtrudedTower(pts, h, mat, x, z, rotY = 0, y0 = 0.6) {
    const shape = new THREE.Shape();
    pts.forEach(([px, pz], idx) => {
      if (idx === 0) shape.moveTo(px, pz);
      else shape.lineTo(px, pz);
    });
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI * 0.5);
    // Normalise les UV pour un mapping mur-rideau ultra-net sans étirement
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      uv.setXY(i, (vx + vz) * 0.016, vy * 0.0085);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y0, z);
    mesh.rotation.y = rotY;
    towersGroup.add(mesh);
    return mesh;
  }

  function addBoxTower(x, z, w, d, h, matIdx, { rot = 0, podium = true, crown = 'flat', trimMat = matSteel } = {}) {
    const mat = towerMats[matIdx % towerMats.length];
    const g = new THREE.Group();
    g.position.set(x, 0.6, z);
    g.rotation.y = rot;

    // Podium / socle urbain au pied de la tour (ancre la tour au sol !)
    if (podium) {
      addBox(g, w + 14, 14, d + 14, 0, 7, 0, matWhiteConcrete);
      addBox(g, w + 14.8, 8, d + 14.8, 0, 6.5, 0, towerMats[2]);
    }

    // Fût principal avec UV proportionnels à la hauteur réelle
    const bodyGeo = new THREE.BoxGeometry(w, h, d);
    const pos = bodyGeo.attributes.position;
    const uv = bodyGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      uv.setXY(i, (vx + vz) * 0.016, (vy + h * 0.5) * 0.0085);
    }
    const body = new THREE.Mesh(bodyGeo, mat);
    body.position.y = h * 0.5;
    g.add(body);

    // Corniche fine supérieure (toiture technique propre)
    addBox(g, w + 0.8, 2.2, d + 0.8, 0, h + 1.1, 0, trimMat);

    if (crown === 'stepped') {
      addBox(g, w * 0.72, 16, d * 0.72, 0, h + 8, 0, mat);
      addBox(g, w * 0.74, 1.5, d * 0.74, 0, h + 16.5, 0, trimMat);
    } else if (crown === 'slant') {
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, Math.max(w, d) * 0.68, 24, 4), mat);
      roof.position.y = h + 12;
      roof.rotation.y = Math.PI * 0.25;
      g.add(roof);
    } else if (crown === 'spire') {
      addBox(g, w * 0.58, 12, d * 0.58, 0, h + 6, 0, mat);
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.6, 26, 8), matSteel);
      sp.position.y = h + 24;
      g.add(sp);
    }
    towersGroup.add(g);
  }

  // --- A. TOUR FIRST (231 m) : plan en étoile à 3 branches + flèche asymétrique ---
  {
    const starPts = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const r = i % 2 === 0 ? 34 : 15;
      starPts.push([Math.cos(ang) * r, Math.sin(ang) * r]);
    }
    createExtrudedTower(starPts, 198, towerMats[0], 680, -172, 0.35);
    createExtrudedTower(starPts.map(([a, b]) => [a * 0.68, b * 0.68]), 26, towerMats[1], 680, -172, 0.35, 198.6);
    const firstSpire = new THREE.Mesh(new THREE.ConeGeometry(4.5, 22, 3), matSteel);
    firstSpire.position.set(680, 232, -172);
    towersGroup.add(firstSpire);
  }

  // --- B. TOUR HEKLA (220 m, Jean Nouvel) : prisme facetté bronze & brise-soleil ---
  {
    const heklaPts = [[-22, -14], [24, -18], [28, 12], [-16, 18]];
    createExtrudedTower(heklaPts, 206, towerMats[3], -78, 178, 0.22);
    createExtrudedTower(heklaPts.map(([a, b]) => [a * 0.78, b * 0.78]), 18, matBronzeFin, -78, 178, 0.22, 206.6);
    // Arêtes métalliques brise-soleil verticales
    for (const [fx, fz] of heklaPts) {
      addBox(towersGroup, 1.4, 220, 1.4, -78 + fx, 110.6, 178 + fz, matBronzeFin);
    }
  }

  // --- C. TOUR MAJUNGA (194 m) : 3 strates verticales décalées en verre clair ---
  {
    addBoxTower(368, 205, 16, 48, 194, 1, { podium: true, trimMat: matWhiteConcrete });
    addBoxTower(382, 198, 15, 42, 180, 0, { podium: false, trimMat: matWhiteConcrete });
    addBoxTower(354, 212, 14, 38, 168, 1, { podium: false, trimMat: matWhiteConcrete });
  }

  // --- D. TOUR TOTAL COUPOLE (190 m) : 5 prismes accolés en gradins bleu-nuit ---
  {
    addBoxTower(355, -245, 24, 24, 190, 2, { crown: 'flat' });
    addBoxTower(377, -236, 20, 22, 168, 2, { podium: false });
    addBoxTower(334, -252, 20, 22, 156, 2, { podium: false });
    addBoxTower(355, -222, 22, 18, 140, 2, { podium: false });
  }

  // --- E. TOUR T1 (185 m) : voile de verre biseautée inclinée ---
  {
    const t1Pts = [[-18, -22], [22, -16], [18, 22], [-20, 16]];
    createExtrudedTower(t1Pts, 170, towerMats[0], 455, -255, -0.18);
    const t1Sail = new THREE.Mesh(new THREE.ConeGeometry(24, 32, 4), towerMats[1]);
    t1Sail.position.set(455, 186, -255);
    t1Sail.rotation.y = 0.6;
    towersGroup.add(t1Sail);
  }

  // --- F. TOUR GRANITE (184 m) : prisme triangulaire effilé ---
  {
    const granPts = [[0, -28], [26, 20], [-26, 20]];
    createExtrudedTower(granPts, 174, towerMats[0], 615, -268, 0.45);
    const granTip = new THREE.Mesh(new THREE.ConeGeometry(16, 22, 3), matSteel);
    granTip.position.set(615, 185, -268);
    granTip.rotation.y = 0.45;
    towersGroup.add(granTip);
  }

  // --- G. TOUR D2 (171 m) : tour ovoïde + exosquelette diagrid blanc ---
  {
    const d2Cyl = new THREE.Mesh(new THREE.CylinderGeometry(19, 21, 171, 20), towerMats[1]);
    d2Cyl.scale.set(1.22, 1, 0.82);
    d2Cyl.position.set(785, 86, -155);
    towersGroup.add(d2Cyl);
    // Anneaux blancs d'exosquelette
    for (let y = 18; y <= 168; y += 22) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(21.2, 0.65, 6, 24), matWhiteConcrete);
      ring.rotation.x = Math.PI * 0.5;
      ring.scale.set(1.22, 0.82, 1);
      ring.position.set(785, y, -155);
      towersGroup.add(ring);
    }
  }

  // --- H. TOUR SAINT-GOBAIN (178 m) : 3 cubes cristallins empilés décalés ---
  {
    addBoxTower(765, -242, 34, 32, 62, 1, { podium: true });
    addBox(towersGroup, 32, 58, 30, 769, 92, -240, towerMats[0], 0, 0.12, 0);
    addBox(towersGroup, 29, 58, 28, 762, 149, -244, towerMats[1], 0, -0.08, 0);
  }

  // --- I. CŒUR DÉFENSE (161 m) : tours jumelles arrondies reliées par atrium ---
  {
    for (const dx of [-17, 17]) {
      const cd = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 161, 16), towerMats[1]);
      cd.scale.set(0.95, 1, 1.35);
      cd.position.set(448 + dx, 81, -134);
      towersGroup.add(cd);
    }
    addBox(towersGroup, 24, 154, 34, 448, 77.6, -134, towerMats[0]);
  }

  // --- J. TOUR EDF (165 m) : forme lenticulaire + auvent circulaire conique ---
  {
    const edf = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 165, 20), towerMats[2]);
    edf.scale.set(1.45, 1, 0.68);
    edf.position.set(492, 83, 134);
    towersGroup.add(edf);
    const edfCanopy = new THREE.Mesh(new THREE.CylinderGeometry(20, 4, 5, 20), matSteel);
    edfCanopy.position.set(492, 14, 114);
    towersGroup.add(edfCanopy);
  }

  // --- K. TOUR ALTO (160 m) : silhouette évasée vers le haut ---
  {
    const alto = new THREE.Mesh(new THREE.CylinderGeometry(24, 15, 160, 16), towerMats[1]);
    alto.scale.set(1.15, 1, 0.85);
    alto.position.set(705, 80.6, -242);
    towersGroup.add(alto);
  }

  // --- L. RESTE DE LA SKYLINE (17 AUTRES TOURS RECONNUES) ---
  const otherTowers = [
    // Nord de l'Esplanade
    [255, -248, 42, 34, 184, 2, { crown: 'flat', trimMat: matDarkSteel }],     // Tour Areva (monolithe noir)
    [540, -142, 36, 32, 162, 3, { crown: 'slant' }],                             // Carpe Diem
    [545, -248, 34, 28, 167, 1, { crown: 'stepped' }],                           // Trinity
    [135, -245, 34, 28, 145, 0, { crown: 'flat' }],                              // Tour Séquoia
    [58,  -228, 30, 26, 138, 1, { crown: 'flat' }],                              // Tour Pacific
    [608, -140, 34, 30, 158, 2, { crown: 'flat' }],                              // Tour Egée
    [682, -118, 34, 28, 148, 0, { crown: 'stepped' }],                           // Tour Adria
    [845, -148, 36, 32, 146, 1, { crown: 'flat' }],                              // Europlaza
    // Sud de l'Esplanade
    [298,  158, 34, 30, 152, 0, { crown: 'flat' }],                              // Tour Ariane
    [418,  148, 32, 28, 142, 1, { crown: 'flat' }],                              // Tour Eqwater
    [572,  146, 38, 34, 187, 0, { crown: 'spire' }],                             // Tour CB21
    [658,  154, 34, 30, 154, 1, { crown: 'stepped' }],                           // Tour Aurore
    [742,  148, 36, 30, 142, 2, { crown: 'flat' }],                              // Tour Manhattan
    [828,  148, 34, 30, 136, 0, { crown: 'flat' }],                              // Tour Gambetta
    [522,  248, 36, 30, 134, 3, { crown: 'flat' }],                              // Tour Michelet
    [632,  252, 38, 32, 136, 1, { crown: 'flat' }],                              // Défense 2000
    [225,  260, 34, 28, 126, 2, { crown: 'flat' }],                              // Tour Franklin
  ];
  for (const [x, z, w, d, h, mIdx, opts] of otherTowers) {
    addBoxTower(x, z, w, d, h, mIdx, opts);
  }

  // ==========================================================================
  // 4. DALLE PIÉTONNE, BOULEVARD CIRCULAIRE, ART MODERNE & BASSIN TAKIS
  // ==========================================================================
  // Grande dalle piétonne texturée (plus de carré beige lisse !)
  addBox(envGroup, 1100, 1.2, 620, 415, 0.0, 0, matEsplanade);

  // Boulevard Circulaire de La Défense (anneau routier bitumé complet autour de la dalle)
  const ringW = 28;
  addBox(envGroup, 1180, 0.35, ringW, 415, 0.18, -324, matDarkAsphalt); // Nord
  addBox(envGroup, 1180, 0.35, ringW, 415, 0.18,  324, matDarkAsphalt); // Sud
  addBox(envGroup, ringW, 0.35, 676, -162, 0.18, 0, matDarkAsphalt);    // Ouest (derrière l'Arche)
  addBox(envGroup, ringW, 0.35, 676,  985, 0.18, 0, matDarkAsphalt);    // Est (vers Seine / Neuilly)
  // Lignes blanches de voies sur le Boulevard Circulaire
  addBox(envGroup, 1160, 0.38, 0.8, 415, 0.2, -324, matRoadStripe);
  addBox(envGroup, 1160, 0.38, 0.8, 415, 0.2,  324, matRoadStripe);

  // Perspective centrale de l'Esplanade : jardins en escaliers + miroirs d'eau
  for (let i = 0; i < 6; i++) {
    const px = 395 + i * 68;
    addBox(envGroup, 50, 0.45, 30, px, 0.72, 0, matGrass);
    // Bordures blanches de parterres
    addBox(envGroup, 52, 0.55, 1.2, px, 0.78, -15.6, matWhiteConcrete);
    addBox(envGroup, 52, 0.55, 1.2, px, 0.78,  15.6, matWhiteConcrete);
  }
  // Miroir d'eau intermédiaire (Fontaine Agam)
  addBox(envGroup, 44, 0.42, 26, 330, 0.7, 0, matWater);

  // --- L'ARAIGNÉE ROUGE DE CALDER (1976, 15 m de haut) ---
  const calder = new THREE.Group();
  calder.position.set(275, 0.6, -12);
  addBox(calder, 2.2, 15.5, 0.8, -5.0, 7.6, 0, matCalderRed, 0, 0, -0.26);
  addBox(calder, 2.2, 15.5, 0.8,  5.0, 7.6, 0, matCalderRed, 0, 0,  0.26);
  addBox(calder, 2.0, 14.5, 0.8, 0, 7.1, -5.2, matCalderRed,  0.28, 0, 0);
  addBox(calder, 2.0, 14.5, 0.8, 0, 7.1,  5.2, matCalderRed, -0.28, 0, 0);
  addBox(calder, 14.5, 2.8, 0.9, 0, 13.8, 0, matCalderRed, 0, 0.25, 0.14);
  exteriorGroup.add(calder);

  // --- LE POUCE DE CÉSAR (1965, 12 m de haut en bronze patiné) ---
  const pouce = new THREE.Group();
  pouce.position.set(175, 0.6, -68);
  const pBase = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 8.8, 16), matCesarBronze);
  pBase.position.y = 4.4;
  const pTip = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 12), matCesarBronze);
  pTip.scale.set(1.0, 1.5, 0.9);
  pTip.position.y = 9.6;
  pouce.add(pBase, pTip);
  exteriorGroup.add(pouce);

  // --- BASSIN DE TAKIS (1987, extrémité Est) + 32 signaux lumineux animés ---
  addBox(envGroup, 76, 0.5, 48, 868, 0.72, 0, matWater);
  addBox(envGroup, 80, 0.65, 2.2, 868, 0.82, -25, matWhiteConcrete);
  addBox(envGroup, 80, 0.65, 2.2, 868, 0.82,  25, matWhiteConcrete);
  const takisOrbs = [];
  const takisColors = [0xff4b4b, 0xffcc33, 0x38d9ff, 0x52ff8f, 0xff66cc];
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 1, 6);
  const orbGeo = new THREE.SphereGeometry(0.75, 10, 8);
  for (let i = 0; i < 32; i++) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const tx = 838 + col * 8.6;
    const tz = -15 + row * 10;
    const ph = 4.5 + ((i * 19) % 45) * 0.11;
    const pole = new THREE.Mesh(poleGeo, matSteel);
    pole.scale.set(1, ph, 1);
    pole.position.set(tx, 0.8 + ph * 0.5, tz);
    envGroup.add(pole);

    const oMat = new THREE.MeshStandardMaterial({
      color: takisColors[i % takisColors.length],
      emissive: new THREE.Color(takisColors[i % takisColors.length]),
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const orb = new THREE.Mesh(orbGeo, oMat);
    orb.position.set(tx, 0.8 + ph + 0.5, tz);
    animGroup.add(orb);
    takisOrbs.push({ mat: oMat, phase: i * 0.62 });
  }

  // ==========================================================================
  // 5. SEINE, PONT DE NEUILLY & COURONNE URBAINE (PUTEAUX / COURBEVOIE / NEUILLY)
  //    Supprime complètement l'effet « plaque beige dans le désert » !
  // ==========================================================================
  // Bras de la Seine passant devant La Défense sous le Pont de Neuilly (lx ≈ 1140)
  const seineSeg = new THREE.Mesh(new THREE.BoxGeometry(155, 0.4, 2400), matSeineWater);
  seineSeg.position.set(1145, -0.05, 80);
  seineSeg.rotation.y = 0.24;
  envGroup.add(seineSeg);
  // Quais maçonnés de la Seine (rive Courbevoie / Puteaux & rive Neuilly)
  for (const s of [-1, 1]) {
    const quai = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 2400), matWhiteConcrete);
    quai.position.set(1145 + s * 84, 0.4, 80);
    quai.rotation.y = 0.24;
    envGroup.add(quai);
  }

  // Pont de Neuilly & Avenue Charles-de-Gaulle reliant La Défense à Porte Maillot / Arc de Triomphe
  addBox(envGroup, 2650, 0.45, 42, 2290, 0.25, 0, matDarkAsphalt);
  addBox(envGroup, 2650, 0.48, 1.0, 2290, 0.28, 0, matRoadStripe);
  // Tablier surélevé + parapets blancs du Pont de Neuilly au-dessus de la Seine
  addBox(envGroup, 220, 2.2, 46, 1145, 1.6, 0, matWhiteConcrete);
  addBox(envGroup, 220, 2.4, 38, 1145, 1.75, 0, matDarkAsphalt);

  // Couronne urbaine dense (~280 immeubles R+5 à R+13 en 2 InstancedMesh = 2 draw calls !)
  const cityBlocks = [];
  let cSeed = 4099;
  const cRnd = () => {
    cSeed = (cSeed * 1664525 + 1013904223) >>> 0;
    return (cSeed & 0xffff) / 0xffff;
  };

  // 1) Couronne Puteaux / Courbevoie / Nanterre autour du Boulevard Circulaire
  for (let i = 0; i < 190; i++) {
    const ang = (i / 190) * Math.PI * 2 + (cRnd() - 0.5) * 0.08;
    const ringLayer = i % 3;
    const rx = 680 + ringLayer * 115 + cRnd() * 65;
    const rz = 415 + ringLayer * 95 + cRnd() * 60;
    const bx = 410 + Math.cos(ang) * rx;
    const bz = Math.sin(ang) * rz;
    // Ne pas bloquer la Seine (lx ~ 1040..1260) ni l'Avenue Charles-de-Gaulle (|bz| < 48 pour bx > 950)
    if (bx > 1020 && bx < 1265) continue;
    if (bx > 920 && Math.abs(bz) < 52) continue;
    const bw = 28 + cRnd() * 34;
    const bd = 24 + cRnd() * 30;
    const bh = 16 + cRnd() * 26;
    cityBlocks.push({ x: bx, z: bz, w: bw, h: bh, d: bd, rot: (cRnd() - 0.5) * 0.22 });
  }

  // 2) Avenue Charles-de-Gaulle à Neuilly-sur-Seine (de la Seine vers Porte Maillot)
  for (let lx = 1320; lx <= 3350; lx += 74) {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++) {
        // Ne pas empiéter dans le Bois de Boulogne au Sud-Est (lx > 1750, side > 0, row === 1)
        if (side > 0 && lx > 1850 && row > 0) continue;
        const bx = lx + (cRnd() - 0.5) * 18;
        const bz = side * (62 + row * 78 + cRnd() * 14);
        const bw = 38 + cRnd() * 24;
        const bd = 28 + cRnd() * 22;
        const bh = 18 + cRnd() * 14;
        cityBlocks.push({ x: bx, z: bz, w: bw, h: bh, d: bd, rot: (cRnd() - 0.5) * 0.08 });
      }
    }
  }

  const matUrbanWall = new THREE.MeshStandardMaterial({ color: 0xe3ddd2, roughness: 0.82 });
  const matUrbanRoof = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.72 });
  const urbanWalls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matUrbanWall, cityBlocks.length);
  const urbanRoofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matUrbanRoof, cityBlocks.length);
  const dummy = new THREE.Object3D();

  cityBlocks.forEach((b, idx) => {
    dummy.position.set(b.x, b.h * 0.5, b.z);
    dummy.rotation.set(0, b.rot, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    urbanWalls.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(b.x, b.h + 0.65, b.z);
    dummy.scale.set(b.w * 0.94, 1.3, b.d * 0.94);
    dummy.updateMatrix();
    urbanRoofs.setMatrixAt(idx, dummy.matrix);
  });
  urbanWalls.instanceMatrix.needsUpdate = true;
  urbanRoofs.instanceMatrix.needsUpdate = true;
  envGroup.add(urbanWalls, urbanRoofs);

  // Double allée d'arbres de l'Esplanade + Avenue de Neuilly (InstancedMesh = 2 draw calls)
  const treeCoords = [];
  for (let x = 285; x <= 935; x += 22) {
    treeCoords.push([x, -44], [x, -56], [x, 44], [x, 56]);
  }
  for (let x = 1280; x <= 3350; x += 44) {
    treeCoords.push([x, -26], [x, 26]);
  }
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x564331, roughness: 0.95 });
  const matCrown = new THREE.MeshStandardMaterial({ color: 0x3b6935, roughness: 0.88 });
  const tTrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.44, 4.4, 6), matTrunk, treeCoords.length);
  const tCrowns = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(3.5, 1), matCrown, treeCoords.length);
  treeCoords.forEach(([tx, tz], i) => {
    const sc = 0.85 + ((i * 23) % 10) * 0.04;
    dummy.position.set(tx, 2.5, tz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(1, sc, 1);
    dummy.updateMatrix();
    tTrunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, 6.4 * sc, tz);
    dummy.scale.set(sc, sc * 1.08, sc);
    dummy.updateMatrix();
    tCrowns.setMatrixAt(i, dummy.matrix);
  });
  tTrunks.instanceMatrix.needsUpdate = true;
  tCrowns.instanceMatrix.needsUpdate = true;
  envGroup.add(tTrunks, tCrowns);

  // Fusion géométrique par matériau (optimisation draw calls)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(towersGroup);
  mergeStaticGroupByMaterial(envGroup);

  // ==========================================================================
  // 6. SOL VISITABLE (PARVIS + GRAND ESCALIER + TOIT PANORAMIQUE +110 m)
  // ==========================================================================
  function getFloorHeightAt(wx, wz, curY = 0) {
    const { lx, lz } = worldToDefenseLocal(wx, wz);
    if (curY > 95 && Math.abs(lx) < 55 && Math.abs(lz) < 53) return 110.2;
    if (Math.abs(lx) < 58 && Math.abs(lz) < 54) return 10.2;
    if (lx >= 56 && lx <= 94 && Math.abs(lz) < 38) {
      const f = THREE.MathUtils.clamp((94 - lx) / 38, 0, 1);
      return 0.6 + f * 9.6;
    }
    return 0.6;
  }

  // ==========================================================================
  // 7. VISITE GUIDÉE AUDIO 360° & 6 ÉTAPES POI (TEXTES IDENTIQUES AUX PISTES AUDIO)
  // ==========================================================================
  const introChapter = {
    id: 'intro-la-defense',
    title: 'La Défense & la Grande Arche — Tour 360°',
    era: '1958 – 2024 • Premier quartier d’affaires d’Europe',
    location: 'Axe Historique • Ouest de Paris',
    history:
      "Située dans le prolongement exact du Louvre, des Champs-Élysées et de l'Arc de Triomphe, La Défense est le premier quartier d'affaires d'Europe. Autour de sa vaste esplanade entièrement piétonne se dressent la Grande Arche de 110 mètres, la voûte du CNIT et près de soixante-dix tours de verre contemporaines.",
    anecdote:
      "La Grande Arche est si colossale qu'elle pourrait abriter la cathédrale Notre-Dame de Paris tout entière dans son vide central ! Elle est volontairement pivotée de 6,3 degrés par rapport à l'Axe Historique pour contourner les tunnels du RER et accentuer sa profondeur visuelle.",
    voiceover:
      "Bienvenue à La Défense, le grand quartier contemporain qui couronne l'Axe Historique de Paris à l'Ouest de l'Arc de Triomphe. " +
      "Dominé par la Grande Arche de marbre blanc haute de 110 mètres, le site réunit la voûte avant-gardiste du CNIT, la tour First culminant à 231 mètres et un véritable musée d'art moderne à ciel ouvert. " +
      "Partons maintenant explorer ses six étapes emblématiques, de la Grande Arche jusqu'au bassin lumineux de Takis.",
  };

  const pois = [
    {
      id: 'def-grande-arche',
      shortTitle: 'La Grande Arche (110 m)',
      title: 'La Grande Arche de la Fraternité',
      era: '1989 • Johan Otto von Spreckelsen',
      location: 'Parvis de La Défense • 110 m de haut',
      history:
        "Inaugurée pour le bicentenaire de la Révolution française en 1989, la Grande Arche est un cube quasi parfait de 110 mètres de côté, habillé de marbre blanc de Carrare et de verre bleu-gris. Ses deux parois latérales abritent 35 étages de bureaux, reliés par un toit-terrasse panoramique.",
      anecdote:
        "L'architecte danois Johan Otto von Spreckelsen l'a imaginée comme une fenêtre ouverte sur le monde — répondant directement à l'Arc de Triomphe, visible à près de cinq kilomètres droit dans l'axe.",
      markerPos: defenseLocalToWorld(64, 34, 0),
      cameraPos: defenseLocalToWorld(235, 76, 105),
      target: defenseLocalToWorld(10, 48, 0),
      fpsPos: defenseLocalToWorld(118, 2.2, 0),
    },
    {
      id: 'def-nuage-ascenseurs',
      shortTitle: 'Le Nuage & Ascenseurs',
      title: 'Le « Nuage » et les Ascenseurs Panoramiques',
      era: '1989 • Peter Rice & Paul Andreu',
      location: 'Vide central de la Grande Arche',
      history:
        "Suspendu à trente mètres au-dessus du grand escalier de marbre, le « Nuage » est un voile léger de fibre de verre et de téflon tendu par des câbles d'acier. Juste derrière s'élance le pylône ajouré des ascenseurs panoramiques tout de verre qui hissent les visiteurs en plein ciel jusqu'au toit à 110 mètres.",
      anecdote:
        "Conçu par l'ingénieur britannique Peter Rice, le Nuage a aussi un rôle très concret : briser les puissants courants d'air qui s'engouffrent sous l'Arche et adoucir l'échelle humaine du parvis.",
      markerPos: defenseLocalToWorld(4, 42, 0),
      cameraPos: defenseLocalToWorld(98, 28, -22),
      target: defenseLocalToWorld(-4, 48, 0),
      fpsPos: defenseLocalToWorld(48, 12.0, 0),
    },
    {
      id: 'def-cnit',
      shortTitle: 'La Voûte du CNIT',
      title: 'Le CNIT : Prouesse de Béton de 1958',
      era: '1958 • Camelot, de Mailly & Zehrfuss',
      location: 'Nord-Est du Parvis',
      history:
        "Premier bâtiment édifié sur le site dès 1958, le Centre des Nouvelles Industries et Technologies déploie la plus grande voûte en béton armé autoportante au monde lors de son inauguration : un triangle équilatéral de 218 mètres de côté reposant uniquement sur trois points d'appui.",
      anecdote:
        "Son immense coque double en béton blanc ne fait que quelques centimètres d'épaisseur par endroits — un exploit de l'ingénieur Nicolas Esquillan inspiré de la coquille d'œuf !",
      markerPos: defenseLocalToWorld(220, 48, -162),
      cameraPos: defenseLocalToWorld(112, 74, -290),
      target: defenseLocalToWorld(220, 22, -162),
      fpsPos: defenseLocalToWorld(148, 2.2, -98),
    },
    {
      id: 'def-skyline-tours',
      shortTitle: 'La Skyline des Tours (231 m)',
      title: 'Tour First, Hekla, Majunga & la Skyline',
      era: '1974 – 2024 • Gratte-ciels de verre',
      location: 'Rives Nord & Sud de l’Esplanade',
      history:
        "De part et d'autre de l'Esplanade s'élève la plus spectaculaire skyline d'Europe continentale : la tour First culminant à 231 mètres, la tour Hekla facettée de Jean Nouvel à 220 mètres, Majunga, Total Coupole, T1, Granite, Saint-Gobain et Cœur Défense.",
      anecdote:
        "À la tombée de la nuit, des dizaines de milliers de bureaux vitrés et les couronnements lumineux des tours transforment La Défense en un véritable Manhattan parisien visible depuis la Tour Eiffel.",
      markerPos: defenseLocalToWorld(520, 145, -40),
      cameraPos: defenseLocalToWorld(1080, 220, 290),
      target: defenseLocalToWorld(440, 88, -15),
      fpsPos: defenseLocalToWorld(560, 2.2, 0),
    },
    {
      id: 'def-calder-cesar',
      shortTitle: 'Calder & Pouce de César',
      title: 'L’Araignée Rouge de Calder & le Pouce de César',
      era: '1965 / 1976 • Musée à ciel ouvert',
      location: 'Place de La Défense',
      history:
        "La Défense abrite près de soixante-dix œuvres monumentales d'art contemporain en plein air. Parmi les plus célèbres trônent le grand stabile d'acier « L'Araignée Rouge » d'Alexander Calder (15 mètres de haut) et le « Pouce » géant en bronze de César (12 mètres).",
      anecdote:
        "Pour sculpter son célèbre Pouce monumental, César a réalisé un moulage exact de son propre pouce avant de l'agrandir au pantographe jusqu'à dix-huit tonnes de bronze !",
      markerPos: defenseLocalToWorld(275, 18, -12),
      cameraPos: defenseLocalToWorld(335, 24, 34),
      target: defenseLocalToWorld(245, 10, -25),
      fpsPos: defenseLocalToWorld(305, 2.2, 10),
    },
    {
      id: 'def-esplanade-takis',
      shortTitle: 'Esplanade & Bassin Takis',
      title: 'L’Esplanade, le Bassin Takis & l’Axe Historique',
      era: '1987 • Perspective vers l’Arc de Triomphe',
      location: 'Extrémité Est • Face à Paris',
      history:
        "Longue de près d'un kilomètre et entièrement piétonne au-dessus des voies routières enterrées, l'Esplanade s'achève par le grand bassin-miroir de l'artiste grec Takis, peuplé de quarante-neuf signaux lumineux colorés qui ondulent au vent face à l'Arc de Triomphe.",
      anecdote:
        "Depuis le bord du bassin Takis, ton regard aligne en une seule ligne droite de huit kilomètres l'Arc de Triomphe, les Champs-Élysées, l'Obélisque de la Concorde et la Pyramide du Louvre !",
      markerPos: defenseLocalToWorld(868, 14, 0),
      cameraPos: defenseLocalToWorld(745, 42, 72),
      target: defenseLocalToWorld(980, 16, 0),
      fpsPos: defenseLocalToWorld(800, 2.2, 0),
    },
  ];

  // ==========================================================================
  // 8. LOD & ANIMATION (ASCENSEURS + TAKIS + ILLUMINATION NOCTURNE DES TOURS)
  // ==========================================================================
  let elapsed = 0;

  function setLodLevel(level) {
    animGroup.visible = level <= 1;
  }

  function update(dt, nightFactor, glassGlow) {
    elapsed += dt;

    if (animGroup.visible) {
      for (let i = 0; i < liftCars.length; i++) {
        const c = liftCars[i];
        c.group.position.y = 54 + Math.sin(elapsed * 0.28 + c.phase) * 34;
      }
      for (let i = 0; i < takisOrbs.length; i++) {
        const o = takisOrbs[i];
        o.mat.emissiveIntensity = 0.4 + nightFactor * 1.45 + Math.sin(elapsed * 2.2 + o.phase) * 0.25;
      }
    }

    // Zéro tache jaune en plein jour ; illumination nocturne progressive dès le crépuscule
    const towerGlow = nightFactor > 0.12 ? (nightFactor * 1.35 + glassGlow * 0.2) : 0.0;
    for (let i = 0; i < towerMats.length; i++) {
      towerMats[i].emissiveIntensity = towerGlow;
    }
    matMarble.emissiveIntensity = 0.03 + nightFactor * 0.16;
    matNuage.emissiveIntensity = 0.1 + nightFactor * 0.65;
  }

  return {
    root,
    exteriorGroup,
    towersGroup,
    envGroup,
    animGroup,
    introChapter,
    pois,
    colliders,
    circleColliders,
    worldBounds: {
      minX: DEFENSE_WORLD_POS.x - 380,
      maxX: DEFENSE_WORLD_POS.x + 1250,
      minZ: DEFENSE_WORLD_POS.z - 460,
      maxZ: DEFENSE_WORLD_POS.z + 460,
    },
    getFloorHeightAt,
    fpsSpawnPos: defenseLocalToWorld(125, 2.2, 0),
    fpsSpawnTarget: defenseLocalToWorld(0, 42, 0),
    setLodLevel,
    update,
  };
}
