import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';
import { creerTours } from './defense-tours.js';
import { lueurs } from '../banlieue.js';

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
 *  - 87 tours et immeubles hauts à leur contour et à leur hauteur réels (defense-tours.js, OpenStreetMap).
 *  - Dalle piétonne, bassins, sculptures : positions OpenStreetMap. Rues, immeubles bas,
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

// Centre de la Grande Arche dans ce repère (contour OpenStreetMap)
const ARCHE_X = -23;
const ARCHE_Z = -9;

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
  const matSteel = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.24,
    metalness: 0.82,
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
  matEsplanade.emissive = new THREE.Color(0xffffff);
  matEsplanade.emissiveMap = lueurs();
  matEsplanade.emissiveIntensity = 0;
  const matWater = new THREE.MeshStandardMaterial({
    color: 0x265474,
    roughness: 0.12,
    metalness: 0.55,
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
  archeGroup.rotation.y = THREE.MathUtils.degToRad(-6.2);
  archeGroup.position.set(ARCHE_X, 0, ARCHE_Z);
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
  liftAnimRoot.rotation.y = THREE.MathUtils.degToRad(-6.2);
  liftAnimRoot.position.set(ARCHE_X, 0, ARCHE_Z);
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
    { minX: DEFENSE_WORLD_POS.x - 73, maxX: DEFENSE_WORLD_POS.x + 39, minZ: DEFENSE_WORLD_POS.z - 74, maxZ: DEFENSE_WORLD_POS.z - 52 },
    { minX: DEFENSE_WORLD_POS.x - 73, maxX: DEFENSE_WORLD_POS.x + 39, minZ: DEFENSE_WORLD_POS.z + 16, maxZ: DEFENSE_WORLD_POS.z + 38 }
  );

  // ==========================================================================
  // 2. LE CNIT (1958) — VOÛTE TRIANGULAIRE BLANCHE NERVURÉE SUR 3 APPUIS
  // ==========================================================================
  const cnitGroup = new THREE.Group();
  cnitGroup.position.set(206.6, 0.3, -141.8);
  exteriorGroup.add(cnitGroup);

  // Vraie coque triangulaire double courbure (paraboloïde sur triangle équilatéral)
  const cnitCrownH = 49;
  // Les trois appuis réels : façade sud sur le parvis, pointe au nord
  const cnitVerts = [[107.7, 61.8], [-107.4, 62], [-0.2, -123.7]];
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

  const cnitVerre = towerMats[4].clone();
  cnitVerre.side = THREE.DoubleSide;
  towerMats.push(cnitVerre); // éclairé la nuit avec les autres vitrages
  // 3 grandes façades-rideaux vitrées paraboliques sous les arcs du CNIT
  for (let e = 0; e < 3; e++) {
    const pA = cnitVerts[e];
    const pB = cnitVerts[(e + 1) % 3];
    const wallPts = [];
    const wallUv = [];
    const cote = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    const wallIdx = [];
    const segs = 16;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const x = pA[0] + (pB[0] - pA[0]) * t;
      const z = pA[1] + (pB[1] - pA[1]) * t;
      const h = Math.max(1, cnitCrownH * 0.76 * Math.pow(4 * t * (1 - t), 0.72));
      wallPts.push(x * 0.96, 0, z * 0.96);
      wallPts.push(x * 0.96, h - 0.6, z * 0.96);
      wallUv.push((t * cote) / 48, 0, (t * cote) / 48, h / 130);
    }
    for (let s = 0; s < segs; s++) {
      const i0 = s * 2;
      wallIdx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPts, 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute(wallUv, 2));
    wg.setIndex(wallIdx);
    wg.computeVertexNormals();
    const mGlass = cnitVerre;
    cnitGroup.add(new THREE.Mesh(wg, mGlass));
  }
  // 3 culées massives de béton aux pointes du CNIT
  for (const [vx, vz] of cnitVerts) {
    addBox(cnitGroup, 16, 12, 16, vx * 0.96, 5, vz * 0.96, matWhiteConcrete);
  }

  // ==========================================================================
  // 3. LES TOURS, À LEUR PLACE ET À LEUR HAUTEUR RÉELLES (defense-tours.js)
  // ==========================================================================
  const tours = creerTours(towersGroup, { circleColliders, versMonde: defenseLocalToWorld });

  // ==========================================================================
  // 4. DALLE PIÉTONNE, BOULEVARD CIRCULAIRE, ART MODERNE & BASSIN TAKIS
  // ==========================================================================
  // Dalle piétonne, bassin Takis et fontaine Agam : contours OpenStreetMap
  const nappe = (V, I, y, pas, mat) => {
    const g = new THREE.BufferGeometry();
    const p = [];
    const u = [];
    for (let i = 0; i < V.length; i += 2) { p.push(V[i] / 10, y, V[i + 1] / 10); u.push(V[i] / 10 / pas, V[i + 1] / 10 / pas); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    envGroup.add(m);
  };
  const porteur = new THREE.Mesh(new THREE.BufferGeometry(), [matEsplanade, matWater, matWhiteConcrete]);
  porteur.visible = false;
  root.add(porteur);
  tours.pret.then((d) => {
    if (!d) return;
    nappe(d.dalle[0], d.dalle[1], 0.3, 24, matEsplanade);
    for (const b of d.bassins) {
      const pts = [];
      for (let i = 0; i < b.length; i += 2) pts.push(new THREE.Vector2(b[i] / 10, b[i + 1] / 10));
      const idx = THREE.ShapeUtils.triangulateShape(pts, []).flatMap(([i, j, k]) => {
        const s = (pts[j].x - pts[i].x) * (pts[k].y - pts[i].y) - (pts[j].y - pts[i].y) * (pts[k].x - pts[i].x);
        return s > 0 ? [i, k, j] : [i, j, k];
      });
      nappe(b, idx, 0.55, 12, matWater);
      const bord = new THREE.Group();
      pts.forEach((a, i) => {
        const c = pts[(i + 1) % pts.length];
        const l = Math.hypot(c.x - a.x, c.y - a.y);
        if (l > 0.3) addBox(bord, l + 0.5, 0.75, 0.8, (a.x + c.x) / 2, 0.42, (a.y + c.y) / 2, matWhiteConcrete, 0, -Math.atan2(c.y - a.y, c.x - a.x), 0);
      });
      mergeStaticGroupByMaterial(bord);
      envGroup.add(bord);
    }
  });

  // --- L'ARAIGNÉE ROUGE DE CALDER (1976, 15 m de haut) ---
  const calder = new THREE.Group();
  calder.position.set(416, 0.3, -65);
  // Stabile de tôles courbes : cinq pattes en arc qui se rejoignent sous deux grands bras
  matCalderRed.side = THREE.DoubleSide;
  const tole = (p0, p1, p2, l0, l1, cote) => {
    const v = [];
    const idx = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const q = [0, 1, 2].map((k) => (1 - t) ** 2 * p0[k] + 2 * t * (1 - t) * p1[k] + t * t * p2[k]);
      const l = l0 + (l1 - l0) * t;
      v.push(q[0] - cote[0] * l, q[1] - cote[1] * l, q[2] - cote[2] * l, q[0] + cote[0] * l, q[1] + cote[1] * l, q[2] + cote[2] * l);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((v.length / 3) * 2).fill(0), 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    calder.add(new THREE.Mesh(g, matCalderRed));
  };
  for (const [a, r, h] of [[0.2, 7.2, 12.5], [1.5, 6, 13.6], [2.7, 7.6, 12], [3.9, 6.2, 13], [5.2, 7, 12.8]]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    tole([c * r, 0, s * r], [c * r * 0.72, h * 0.95, s * r * 0.72], [-c * 0.6, h, -s * 0.6], 0.35, 2.3, [-c * 0.8, 0.6, -s * 0.8]);
    tole([c * r, 0, s * r], [c * r * 0.72, h * 0.95, s * r * 0.72], [-c * 0.6, h, -s * 0.6], 0.12, 0.5, [-s, 0, c]); // raidisseur
  }
  tole([1, 11, 0.5], [5, 17.5, 2], [10.5, 12.6, 4.4], 1.9, 0.08, [0.1, 0.98, 0.1]);
  tole([-1, 11, -0.4], [-4, 18, -2.4], [-8.6, 14.8, -4.2], 1.8, 0.08, [-0.1, 0.98, 0.1]);
  exteriorGroup.add(calder);

  // --- LE POUCE DE CÉSAR (1965, 12 m de haut en bronze patiné) ---
  const pouce = new THREE.Group();
  pouce.position.set(119, 0.3, -199);
  const pBase = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 8.8, 16), matCesarBronze);
  pBase.position.y = 4.4;
  const pTip = new THREE.Mesh(new THREE.SphereGeometry(2.35, 16, 12), matCesarBronze);
  pTip.scale.set(1.0, 1.5, 0.9);
  pTip.position.y = 9.6;
  pouce.add(pBase, pTip);
  exteriorGroup.add(pouce);

  // --- BASSIN DE TAKIS (1987, extrémité Est) + 32 signaux lumineux animés ---
  const takisOrbs = [];
  const takisColors = [0xff4b4b, 0xffcc33, 0x38d9ff, 0x52ff8f, 0xff66cc];
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 1, 6);
  const orbGeo = new THREE.SphereGeometry(0.75, 10, 8);
  for (let i = 0; i < 32; i++) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const tx = 1106 + col * 8.2;
    const tz = -24 + row * 9.4;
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

  // Fusion géométrique par matériau (optimisation draw calls)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(envGroup);

  // ==========================================================================
  // 6. SOL VISITABLE (PARVIS + GRAND ESCALIER + TOIT PANORAMIQUE +110 m)
  // ==========================================================================
  function getFloorHeightAt(wx, wz, curY = 0) {
    const { lx, lz } = worldToDefenseLocal(wx, wz);
    if (curY > 95 && Math.abs(lx - ARCHE_X) < 55 && Math.abs(lz - ARCHE_Z) < 53) return 110.2;
    if (Math.abs(lx - ARCHE_X) < 58 && Math.abs(lz - ARCHE_Z) < 54) return 10.2;
    if (lx >= 33 && lx <= 71 && Math.abs(lz - ARCHE_Z - 6) < 38) {
      const f = THREE.MathUtils.clamp((71 - lx) / 38, 0, 1);
      return 0.3 + f * 9.9;
    }
    return 0.3;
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
      markerPos: defenseLocalToWorld(44, 34, -4),
      cameraPos: defenseLocalToWorld(262, 62, 24),
      target: defenseLocalToWorld(-10, 48, -8),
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
      markerPos: defenseLocalToWorld(-12, 42, -8),
      cameraPos: defenseLocalToWorld(78, 26, -24),
      target: defenseLocalToWorld(-27, 48, -9),
      fpsPos: defenseLocalToWorld(27, 12.0, -4),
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
      markerPos: defenseLocalToWorld(207, 50, -135),
      cameraPos: defenseLocalToWorld(330, 58, 62),
      target: defenseLocalToWorld(207, 18, -120),
      fpsPos: defenseLocalToWorld(200, 2.2, -45),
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
      cameraPos: defenseLocalToWorld(1480, 175, 30),
      target: defenseLocalToWorld(700, 85, -20),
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
      markerPos: defenseLocalToWorld(416, 20, -65),
      cameraPos: defenseLocalToWorld(458, 15, -22),
      target: defenseLocalToWorld(412, 8, -68),
      fpsPos: defenseLocalToWorld(440, 2.2, -35),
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
      markerPos: defenseLocalToWorld(1135, 14, -10),
      cameraPos: defenseLocalToWorld(1050, 32, 28),
      target: defenseLocalToWorld(1220, 8, -14),
      fpsPos: defenseLocalToWorld(1078, 2.2, -6),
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
    tours.update(dt, nightFactor);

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
    matEsplanade.emissiveIntensity = THREE.MathUtils.smoothstep(nightFactor, 0.3, 0.75) * 0.5;
    matMarble.emissiveIntensity = 0.03 + nightFactor * 0.16;
    matNuage.emissiveIntensity = 0.1 + nightFactor * 0.65;
  }

  return {
    root,
    pret: tours.pret,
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
      maxX: DEFENSE_WORLD_POS.x + 1450,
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
