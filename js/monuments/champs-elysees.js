import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';
import { getParisElevation } from '../paris-data.js';

/**
 * ============================================================================
 * AXE HISTORIQUE COMPLET : L'AVENUE DES CHAMPS-ÉLYSÉES (ÉCHELLE RÉELLE 1:1)
 * De l'Arc de Triomphe (-3658, +18, -1156) à la Place de la Concorde (-1741, 0, -245)
 * Longueur : 2 122,5 m • Chaussée pavée 2x4 voies, contre-allées Wilmotte en granit,
 * Publicis, Fouquet's, Louis Vuitton, Ladurée, Galeries Lafayette, Rond-Point,
 * Jardins des Champs-Élysées, Petit Palais, Grand Palais enrichi, Concorde,
 * Obélisque doré, Fontaines Hittorff, Hôtels de Crillon & de la Marine,
 * platanes taillés au carré, candélabres et trafic animé en temps réel.
 * Budget GPU strict : ~16 draw calls max (8 statiques fusionnés + 8 InstancedMesh).
 * ============================================================================
 */

const ARC_X = -3658;
const ARC_Z = -1156;
const CONC_X = -1741;
const CONC_Z = -245;

const AZ_CE = Math.atan2(CONC_Z - ARC_Z, CONC_X - ARC_X);
export const CHAMPS_ROT_Y = Math.PI * 0.5 - AZ_CE;
const COS_R = Math.cos(CHAMPS_ROT_Y);
const SIN_R = Math.sin(CHAMPS_ROT_Y);

export function champsLocalToWorld(lx, lz) {
  return {
    x: ARC_X + lx * COS_R + lz * SIN_R,
    z: ARC_Z - lx * SIN_R + lz * COS_R,
  };
}

export function worldToChampsLocal(wx, wz) {
  const dx = wx - ARC_X;
  const dz = wz - ARC_Z;
  return {
    lx: dx * COS_R - dz * SIN_R,
    lz: dx * SIN_R + dz * COS_R,
  };
}

function elevAt(lx, lz) {
  const { x, z } = champsLocalToWorld(lx, lz);
  return getParisElevation(x, z);
}

// --- TEXTURES PROCÉDURALES ---

function createChampsCobbleRoadTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Pavés parisiens gris-bleuté (granit porphyrique des Champs-Élysées)
  ctx.fillStyle = '#434850';
  ctx.fillRect(0, 0, w, h);

  const rowH = 16;
  const colW = 24;
  for (let row = 0; row < h / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col < w / colW + 1; col++) {
      const n = ((row * 31 + col * 17) & 15) - 8;
      ctx.fillStyle = `rgb(${65 + n}, ${70 + n}, ${78 + n})`;
      ctx.fillRect(col * colW + off + 1, row * rowH + 1, colW - 2, rowH - 2);
    }
  }

  // Bordures de caniveau discrètes
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(0, 0, 8, h);
  ctx.fillRect(w - 8, 0, 8, h);

  // Double ligne axiale centrale séparant les sens Étoile ↔ Concorde
  ctx.fillStyle = 'rgba(235, 232, 224, 0.72)';
  ctx.fillRect(w * 0.5 - 5, 0, 3, h);
  ctx.fillRect(w * 0.5 + 2, 0, 3, h);

  // Pointillés des 2 x 4 voies de circulation
  const laneU = [0.135, 0.255, 0.375, 0.625, 0.745, 0.865];
  ctx.fillStyle = 'rgba(232, 230, 222, 0.58)';
  for (let y = 8; y < h; y += 64) {
    laneU.forEach((u) => {
      ctx.fillRect(u * w - 1.5, y, 3, 28);
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGranitePromenadeTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Granit gris-rosé Wilmotte (1994)
  ctx.fillStyle = '#ccc3b4';
  ctx.fillRect(0, 0, s, s);

  const cell = 32;
  for (let y = 0; y < s; y += cell) {
    for (let x = 0; x < s; x += cell) {
      const v = (((x * 13 + y * 29) >> 4) % 14) - 7;
      ctx.fillStyle = `rgb(${202 + v}, ${193 + v}, ${178 + v})`;
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  // Bande contrastée sombre en bordure de promenade
  ctx.fillStyle = 'rgba(110, 102, 92, 0.14)';
  for (let y = 0; y < s; y += 64) {
    ctx.fillRect(0, y, s, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createChampsGrandFacadeTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Pierre de taille parisienne blonde
  ctx.fillStyle = '#ece2cf';
  ctx.fillRect(0, 0, w, h);

  // Soubassement commercial prestige + entresol (bas de la façade)
  ctx.fillStyle = '#d4c6ae';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);

  // Vitrines de luxe & arcades en rez-de-chaussée
  const cols = 8;
  const colW = w / cols;
  for (let col = 0; col < cols; col++) {
    const gx = col * colW + 8;
    const gw = colW - 16;
    ctx.fillStyle = '#1b222c';
    ctx.fillRect(gx, h * 0.76, gw, h * 0.22);
    ctx.strokeStyle = '#9a7e4a';
    ctx.lineWidth = 2;
    ctx.strokeRect(gx, h * 0.76, gw, h * 0.22);

    // 4 étages nobles + 1 étage de comble percé
    const floors = [0.58, 0.43, 0.28, 0.14];
    floors.forEach((fy, fIdx) => {
      const wy = h * fy;
      const wh = h * 0.105;
      ctx.fillStyle = '#333b46';
      ctx.fillRect(gx + 5, wy, gw - 10, wh);
      ctx.fillStyle = '#efe8da';
      ctx.fillRect(gx + 5, wy, 2, wh);
      ctx.fillRect(gx + gw - 7, wy, 2, wh);

      // Garde-corps en fer forgé sur les balcons des 2e & 5e étages
      if (fIdx === 0 || fIdx === 3) {
        ctx.fillStyle = '#24272c';
        ctx.fillRect(gx + 2, wy + wh - 6, gw - 4, 6);
      }
    });
  }

  // Bandeaux filants horizontaux en pierre sculptée
  [0.72, 0.56, 0.26, 0.08].forEach((ry) => {
    ctx.fillStyle = '#f6eedc';
    ctx.fillRect(0, h * ry, w, 5);
    ctx.fillStyle = 'rgba(110, 96, 74, 0.35)';
    ctx.fillRect(0, h * ry + 5, w, 2);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createChampsEmissiveVitrinesTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  const cols = 8;
  const colW = w / cols;
  for (let col = 0; col < cols; col++) {
    const gx = col * colW + 10;
    const gw = colW - 20;
    // Vitrines du rez-de-chaussée brillamment illuminées la nuit
    const grad = ctx.createLinearGradient(0, h * 0.77, 0, h * 0.97);
    grad.addColorStop(0, '#ffe3a8');
    grad.addColorStop(1, '#e8a84a');
    ctx.fillStyle = grad;
    ctx.fillRect(gx, h * 0.77, gw, h * 0.2);

    // Quelques fenêtres d'étage éclairées
    [0.58, 0.43, 0.28, 0.14].forEach((fy, fIdx) => {
      if ((col * 7 + fIdx * 5) % 3 !== 0) {
        ctx.fillStyle = (col + fIdx) % 2 === 0 ? '#ffd792' : '#ffbf6b';
        ctx.fillRect(gx + 4, h * fy + 3, gw - 8, h * 0.095);
      }
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChampsPaletteTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Grille 4x2 (8 nuances texturées -> 1 seul matériau fusionné)
  const swatches = [
    // Row 0 (haut du canvas)
    { col: 0, row: 0, base: '#a81c24', speckle: '#85131a' }, // Q0: Rouge carmin Fouquet's
    { col: 1, row: 0, base: '#214536', speckle: '#163125' }, // Q1: Bronze vert / kiosques Haussmann
    { col: 2, row: 0, base: '#c99375', speckle: '#ad785b' }, // Q2: Granit rose de Louxor (Obélisque)
    { col: 3, row: 0, base: '#62937e', speckle: '#4f7a68' }, // Q3: Vert céladon Ladurée
    // Row 1 (bas du canvas)
    { col: 0, row: 1, base: '#486d39', speckle: '#3c5c2f' }, // Q4: Gazon des Jardins
    { col: 1, row: 1, base: '#d4c8ae', speckle: '#bfb194' }, // Q5: Allées sablées
    { col: 2, row: 1, base: '#31353b', speckle: '#22262b' }, // Q6: Fonte anthracite
    { col: 3, row: 1, base: '#9c2a2a', speckle: '#7b1e1e' }, // Q7: Tapis rouge / terre cuite
  ];

  swatches.forEach(({ col, row, base, speckle }) => {
    const x0 = col * 128;
    const y0 = row * 128;
    ctx.fillStyle = base;
    ctx.fillRect(x0, y0, 128, 128);
    ctx.fillStyle = speckle;
    for (let i = 0; i < 180; i++) {
      const px = x0 + ((i * 53 + col * 19) % 122) + 3;
      const py = y0 + ((i * 89 + row * 23) % 122) + 3;
      ctx.fillRect(px, py, 3, 2);
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Réaffecte les UVs d'une géométrie dans un swatch précis (col 0..3, row 0..1)
 * avec marge intérieure anti-bavure mipmap.
 */
function assignSwatchUVs(geo, col, row) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  const u0 = col * 0.25 + 0.03;
  const u1 = (col + 1) * 0.25 - 0.03;
  // CanvasTexture flipY = true : row 0 -> haut [0.5, 1.0], row 1 -> bas [0.0, 0.5]
  const v0 = row === 0 ? 0.54 : 0.04;
  const v1 = row === 0 ? 0.96 : 0.46;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, THREE.MathUtils.lerp(u0, u1, uv.getX(i)), THREE.MathUtils.lerp(v0, v1, uv.getY(i)));
  }
  uv.needsUpdate = true;
  return geo;
}

function createMansardPrismGeo(w, h, d, inset = 1.6) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      const sx = Math.sign(pos.getX(i));
      const sz = Math.sign(pos.getZ(i));
      pos.setX(i, pos.getX(i) - sx * Math.min(inset, w * 0.22));
      pos.setZ(i, pos.getZ(i) - sz * Math.min(inset, d * 0.22));
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSlopeRibbonGeo(sStart, sEnd, lxLeft, lxRight, yOffset, uScale = 1, vTileLen = 40, stepLen = 18) {
  const nLen = Math.max(2, Math.ceil((sEnd - sStart) / stepLen));
  const lxCols = [lxLeft, (lxLeft + lxRight) * 0.5, lxRight];
  const nW = lxCols.length;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= nLen; i++) {
    const t = i / nLen;
    const s = THREE.MathUtils.lerp(sStart, sEnd, t);
    const vCoord = (s - sStart) / vTileLen;
    for (let j = 0; j < nW; j++) {
      const lx = lxCols[j];
      const y = elevAt(lx, s) + yOffset;
      positions.push(lx, y, s);
      uvs.push((j / (nW - 1)) * uScale, vCoord);
    }
  }

  for (let i = 0; i < nLen; i++) {
    for (let j = 0; j < nW - 1; j++) {
      const a = i * nW + j;
      const b = a + 1;
      const c = (i + 1) * nW + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSlopeQuadGeo(lxMin, lxMax, sMin, sMax, yOffset, uRep = 2, vRep = 2) {
  return buildSlopeRibbonGeo(sMin, sMax, lxMin, lxMax, yOffset, uRep, (sMax - sMin) / Math.max(1, vRep), 24);
}

// ============================================================================
// CONSTRUCTEUR PRINCIPAL DE L'AVENUE DES CHAMPS-ÉLYSÉES
// ============================================================================

export function buildChampsElyseesAxe(scene) {
  const root = new THREE.Group();
  root.name = 'AvenueChampsElyseesCompletes';
  root.position.set(ARC_X, 0, ARC_Z);
  root.rotation.y = CHAMPS_ROT_Y;
  root.updateMatrixWorld(true);
  scene.add(root);

  const champsStaticGroup = new THREE.Group();
  champsStaticGroup.name = 'ChampsElyseesStatique';
  root.add(champsStaticGroup);

  // --- 8 MATÉRIAUX STATIQUES FUSIONNÉS ---
  const matChampsCobble = new THREE.MeshStandardMaterial({
    map: createChampsCobbleRoadTexture(),
    roughness: 0.86,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const matChampsGranite = new THREE.MeshStandardMaterial({
    map: createGranitePromenadeTexture(),
    roughness: 0.84,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const matChampsHaussmann = new THREE.MeshStandardMaterial({
    map: createChampsGrandFacadeTexture(),
    emissive: new THREE.Color(0xffc978),
    emissiveMap: createChampsEmissiveVitrinesTexture(),
    emissiveIntensity: 0.04,
    roughness: 0.78,
  });

  const matChampsClassicalStone = new THREE.MeshStandardMaterial({
    color: 0xebe2cf,
    roughness: 0.78,
    metalness: 0.03,
    emissive: new THREE.Color(0x000000),
  });

  const matChampsSlateZinc = new THREE.MeshStandardMaterial({
    color: 0x4b5868,
    roughness: 0.48,
    metalness: 0.18,
  });

  const matChampsPalette = new THREE.MeshStandardMaterial({
    map: createChampsPaletteTexture(),
    roughness: 0.82,
    metalness: 0.06,
  });

  const matChampsGold = new THREE.MeshStandardMaterial({
    color: 0xe3b857,
    roughness: 0.28,
    metalness: 0.84,
    emissive: new THREE.Color(0x4a330a),
    emissiveIntensity: 0.05,
  });

  // Granit rose de l'obélisque, éclairé la nuit
  const matObelisque = new THREE.MeshStandardMaterial({ color: 0xc99375, roughness: 0.7, emissive: 0xffa764, emissiveIntensity: 0 });

  const matChampsGlassWater = new THREE.MeshStandardMaterial({
    color: 0x3b8aa0,
    roughness: 0.15,
    metalness: 0.56,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  function addStaticMesh(geo, mat, lx, y, lz, { ry = 0, rx = 0, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(lx, y, lz);
    if (ry) m.rotation.y = ry;
    if (rx) m.rotation.x = rx;
    m.castShadow = cast;
    m.receiveShadow = receive;
    champsStaticGroup.add(m);
    return m;
  }

  function addPaletteBox(w, h, d, col, row, lx, y, lz, opts = {}) {
    const geo = assignSwatchUVs(new THREE.BoxGeometry(w, h, d), col, row);
    return addStaticMesh(geo, matChampsPalette, lx, y, lz, opts);
  }

  function addPaletteCyl(rt, rb, h, seg, col, row, lx, y, lz, opts = {}) {
    const geo = assignSwatchUVs(new THREE.CylinderGeometry(rt, rb, h, seg), col, row);
    return addStaticMesh(geo, matChampsPalette, lx, y, lz, opts);
  }

  function addPaletteCone(r, h, seg, col, row, lx, y, lz, opts = {}) {
    const geo = assignSwatchUVs(new THREE.ConeGeometry(r, h, seg), col, row);
    return addStaticMesh(geo, matChampsPalette, lx, y, lz, opts);
  }

  /**
   * ==========================================================================
   * 1. CHAUSSÉE PAVÉE 2×4 VOIES, TROTTOIRS WILMOTTE & RUES TRANSVERSALES
   * ==========================================================================
   */
  // Chaussée pavée du Haut des Champs-Élysées autour de l'Étoile (s = 82 .. 114). Au-delà, la chaussée, les trottoirs, les
  // passages piétons, les rues transversales et les immeubles viennent de la carte réelle (paris-voirie.bin).
  champsStaticGroup.add(
    (() => {
      const m = new THREE.Mesh(buildSlopeRibbonGeo(82, 114, -15, 15, 0.18, 1, 36, 16), matChampsCobble);
      m.castShadow = false;
      m.receiveShadow = true;
      return m;
    })()
  );
  // Axe réel de la chaussée (Plan de voirie) : il glisse de quelques mètres vers le sud entre l'Étoile et la Concorde
  const axeReel = (s) => -1.2 - 0.0062 * (s - 100);
  // Débouchés réels des rues latérales [début, fin] le long de l'avenue : ni arbre, ni réverbère
  const RUES_NORD = [[156, 198], [254, 284], [338, 370], [484, 506], [602, 616], [840, 856], [890, 894], [920, 964], [988, 992], [1056, 1066], [1152, 1158], [1204, 1256], [1527, 1541]];
  const RUES_SUD = [[164, 200], [354, 368], [440, 446], [464, 498], [518, 536], [612, 620], [688, 716], [776, 780], [818, 834], [898, 930], [950, 986], [1128, 1158], [1204, 1256], [1532, 1603], [1706, 1720], [1964, 1976]];
  const surRue = (lx, s) => (lx > 0 ? RUES_NORD : RUES_SUD).some(([a, b]) => s > a - 3 && s < b + 3);

  // 8 Kiosques à journaux Haussmanniens verts & bancs sur les promenades
  [215, 390, 580, 795, 1010, 1410, 1760, 1920].forEach((kz, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const kx = side * 22.5 + axeReel(kz);
    const ky = elevAt(kx, kz) + 0.1;
    addPaletteCyl(1.45, 1.55, 3.1, 8, 1, 0, kx, ky + 1.55, kz);
    addPaletteCone(1.85, 1.4, 8, 1, 0, kx, ky + 3.8, kz);
    addStaticMesh(new THREE.BoxGeometry(3.2, 0.2, 1.9), matChampsGold, kx, ky + 3.1, kz, { cast: true });

    // Banc parisien juste à côté
    const bx = -side * 22.2 + axeReel(kz);
    const by = elevAt(bx, kz) + 0.1;
    addPaletteBox(0.7, 0.45, 2.4, 2, 1, bx, by + 0.25, kz);
  });

  /**
   * ==========================================================================
   * 2. HAUT DES CHAMPS-ÉLYSÉES (s = 150 .. 1088) + ENSEIGNES EMBLÉMATIQUES
   * ==========================================================================
   */
  // Le Fouquet's (angle George-V) : stores rouge carmin + terrasse vitrée avancée sur la contre-allée
  const fqMid = 455;
  addPaletteBox(2.2, 1.15, 17, 0, 0, -37.7, elevAt(-37.7, fqMid) + 4.4, fqMid);
  addPaletteBox(6.2, 0.38, 15, 0, 0, -35.4, elevAt(-35.4, fqMid) + 3.4, fqMid);
  addStaticMesh(new THREE.BoxGeometry(6.0, 2.8, 14.4), matChampsGlassWater, -35.4, elevAt(-35.4, fqMid) + 1.65, fqMid, { cast: false });

  // Grande rotonde d'angle de la Maison Louis Vuitton à coupole étagée
  const rotElev = elevAt(-40.1, 505.5);
  addStaticMesh(new THREE.CylinderGeometry(7.2, 7.6, 26.5, 18), matChampsClassicalStone, -40.1, rotElev + 12.2, 505.5);
  addStaticMesh(new THREE.CylinderGeometry(7.9, 7.9, 0.9, 18), matChampsGold, -40.1, rotElev + 25.5, 505.5);
  addStaticMesh(new THREE.SphereGeometry(7.1, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), matChampsSlateZinc, -40.1, rotElev + 26.0, 505.5);
  addStaticMesh(new THREE.CylinderGeometry(0.25, 1.4, 3.8, 10), matChampsGold, -40.1, rotElev + 33.4, 505.5);

  // Stores vert céladon de la Maison Ladurée (s = 624..652)
  addPaletteBox(2.2, 1.15, 28, 3, 0, -37.6, elevAt(-37.6, 638) + 4.3, 638);
  addPaletteBox(5.2, 0.35, 24, 3, 0, -35.8, elevAt(-35.8, 638) + 3.3, 638);

  /**
   * ==========================================================================
   * 3. ROND-POINT DES CHAMPS-ÉLYSÉES-MARCEL-DASSAULT (s = 1177,6 m)
   * ==========================================================================
   */

  // 6 bassins du Rond-Point à leurs emplacements réels (OpenStreetMap)
  [[15, 1198.9], [27.7, 1229.3], [14.6, 1259.5], [-32.2, 1199.5], [-45.2, 1229.9], [-32.6, 1260.5]].forEach(([fx, fz]) => {
    const fe = elevAt(fx, fz);
    addStaticMesh(new THREE.CylinderGeometry(7.2, 7.6, 0.85, 20), matChampsClassicalStone, fx, fe + 0.42, fz);
    addStaticMesh(new THREE.CylinderGeometry(6.4, 6.4, 0.2, 20), matChampsGlassWater, fx, fe + 0.82, fz, { cast: false });
    addStaticMesh(new THREE.CylinderGeometry(0.55, 1.3, 3.6, 12), matChampsGold, fx, fe + 2.2, fz);
  });

  /**
   * ==========================================================================
   * 4. JARDINS DES CHAMPS-ÉLYSÉES, WINSTON-CHURCHILL, PETIT & GRAND PALAIS
   * ==========================================================================
   */
  // Carrés verts des Jardins & Allées sablées transversales (posés à y_top=0,030 m SOUS les routes OSM 0,048..0,064 m !)
  // Bornés proprement à |lx| <= 112 pour ne jamais mordre sur l'Avenue Gabriel ni sur le Cours la Reine OSM !
  const gardenZones = [
    { side: 1, s0: 1260, s1: 1532 },
    { side: 1, s0: 1572, s1: 1996 },
    { side: -1, s0: 1260, s1: 1398 },
    { side: -1, s0: 1424, s1: 1532 },
    { side: -1, s0: 1742, s1: 1996 },
  ];
  gardenZones.forEach(({ side, s0, s1 }) => {
    const w = 82;
    const d = s1 - s0;
    const lx = side * (29 + w * 0.5);
    const lz = (s0 + s1) * 0.5;
    addPaletteBox(w, 0.04, d, 0, 1, lx, 0.01, lz, { cast: false });
    // Allée sablée longitudinale + allées croisées + bassin central
    addPaletteBox(7.5, 0.04, Math.max(20, d - 16), 1, 1, lx, 0.018, lz, { cast: false });
    addPaletteBox(w - 16, 0.04, 6.5, 1, 1, lx, 0.018, lz, { cast: false });
    if (d > 140) {
      addStaticMesh(new THREE.CylinderGeometry(6.8, 7.1, 0.65, 18), matChampsClassicalStone, lx, 0.34, lz);
      addStaticMesh(new THREE.CylinderGeometry(5.9, 5.9, 0.18, 18), matChampsGlassWater, lx, 0.64, lz, { cast: false });
    }
  });

  // 4 Pavillons historiques de Hittorff dans les Jardins (calés 1:1 sur leurs coordonnées OSM exactes !)
  [
    { lx: 78, lz: 1481, w: 34, d: 28, h: 12.5, rot: 0, rotunda: true },    // Théâtre Marigny
    { lx: 50, lz: 1620, w: 22, d: 24, h: 11.5, rot: 0, rotunda: false },   // Pavillon Élysée Lenôtre
    { lx: -100, lz: 1790, w: 34, d: 34, h: 13.0, rot: 0, rotunda: false }, // Pavillon Ledoyen
    { lx: 100, lz: 1778, w: 26, d: 46, h: 11.5, rot: 0, rotunda: false },  // Pavillon Gabriel
  ].forEach((p) => {
    if (p.rotunda) {
      addStaticMesh(new THREE.CylinderGeometry(16, 17, p.h, 20), matChampsClassicalStone, p.lx, p.h * 0.5 + 0.1, p.lz);
      addStaticMesh(new THREE.SphereGeometry(15.5, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), matChampsSlateZinc, p.lx, p.h, p.lz);
    } else {
      addStaticMesh(new THREE.BoxGeometry(p.w, p.h, p.d), matChampsClassicalStone, p.lx, p.h * 0.5 + 0.1, p.lz);
      addStaticMesh(createMansardPrismGeo(p.w - 0.8, 3.2, p.d - 0.8, 1.4), matChampsSlateZinc, p.lx, p.h + 1.7, p.lz);
    }
  });

  // L'Avenue Winston-Churchill est désormais 100 % routée par OpenStreetMap en continu entre Champs-Élysées & Pont Alexandre-III !

  // Le Petit Palais est désormais modélisé en haute fidélité dans js/monuments/petit-palais.js (calé 1:1 sur OSM) !

  // Le Grand Palais est désormais modélisé en haute fidélité dans js/monuments/grand-palais.js (calé 1:1 sur OSM) !

  /**
   * ==========================================================================
   * 5. PLACE DE LA CONCORDE (100 % ROUTES OSM CONTINUES), OBÉLISQUE, FONTAINES & PALAIS DE GABRIEL
   * ==========================================================================
   */
  const concZ = 2123.2;
  const concX = -14.9; // Obélisque de Louxor, emprise OpenStreetMap
  // Îlot piéton central en granit strictement à l'intérieur de l'anneau routier OSM (rayon libre 30,9 m -> îlot r = 24 m)
  addStaticMesh(new THREE.CylinderGeometry(21, 21.6, 0.3, 32), matChampsGranite, concX, 0.17, concZ, { cast: false });

  // Obélisque de Louxor (centre exact GPS de la Place de la Concorde)
  addStaticMesh(new THREE.BoxGeometry(11.5, 1.4, 11.5), matChampsGranite, concX, 0.7, concZ);
  addStaticMesh(new THREE.BoxGeometry(6.8, 8.2, 6.8), matChampsClassicalStone, concX, 5.5, concZ);
  addStaticMesh(new THREE.BoxGeometry(7.3, 0.85, 7.3), matChampsClassicalStone, concX, 9.8, concZ);
  // Cartouches dorés sur le piédestal
  addStaticMesh(new THREE.BoxGeometry(3.8, 4.4, 7.05), matChampsGold, concX, 5.5, concZ);
  addStaticMesh(new THREE.BoxGeometry(7.05, 4.4, 3.8), matChampsGold, concX, 5.5, concZ);
  // Fût monolithique en granit rose de Louxor (23 m) + Pyramidion doré (3.6 m)
  addStaticMesh(new THREE.CylinderGeometry(0.88, 1.42, 23.0, 4), matObelisque, concX, 21.7, concZ, { ry: Math.PI * 0.25 });
  addStaticMesh(new THREE.ConeGeometry(0.9, 3.6, 4), matChampsGold, concX, 35.0, concZ, { ry: Math.PI * 0.25 });

  // Deux Fontaines monumentales de Hittorff sur leurs îlots piétons dédiés (Nord & Sud de l'Obélisque, hors chaussée OSM !)
  [64, -64].forEach((fx) => {
    addStaticMesh(new THREE.CylinderGeometry(13.2, 13.8, 0.24, 24), matChampsGranite, concX + fx, 0.12, concZ + 0.6, { cast: false });
    addStaticMesh(new THREE.CylinderGeometry(8.8, 9.4, 1.1, 24), matChampsClassicalStone, concX + fx, 0.6, concZ + 0.6);
    addStaticMesh(new THREE.CylinderGeometry(8.0, 8.0, 0.25, 24), matChampsGlassWater, concX + fx, 1.12, concZ + 0.6, { cast: false });
    addPaletteCyl(1.4, 2.2, 4.2, 14, 1, 0, concX + fx, 3.1, concZ + 0.6);
    addPaletteCyl(4.4, 1.1, 1.3, 18, 1, 0, concX + fx, 5.3, concZ + 0.6);
    addPaletteCyl(2.4, 0.7, 1.1, 16, 1, 0, concX + fx, 7.4, concZ + 0.6);
    addStaticMesh(new THREE.ConeGeometry(1.1, 2.6, 12), matChampsGold, concX + fx, 9.1, concZ + 0.6);
  });

  // 8 Pavillons octogonaux des Villes de France (Gabriel) aux angles extérieurs de la place (hors chaussées OSM !)
  [
    [92, 2011], [16, 2011],
    [-46, 2011], [-96, 2011],
    [116, 2239], [14, 2238],
    [-44, 2236], [-148, 2234],
  ].forEach(([px, pz]) => {
    addStaticMesh(new THREE.CylinderGeometry(5.4, 6.0, 8.8, 8), matChampsClassicalStone, px, 4.5, pz);
    addStaticMesh(new THREE.CylinderGeometry(5.8, 5.8, 0.7, 8), matChampsGold, px, 9.1, pz);
    addStaticMesh(new THREE.BoxGeometry(3.0, 4.0, 3.0), matChampsClassicalStone, px, 11.4, pz);
  });

  // Chevaux de Marly (entrée Champs-Élysées, s = 2002) & Chevaux de Coysevox (entrée Tuileries, s = 2248)
  [2002, 2248].forEach((sz) => {
    [-33, 6].forEach((sx) => {
      addStaticMesh(new THREE.BoxGeometry(4.4, 5.2, 6.2), matChampsClassicalStone, sx, 2.6, sz);
      addStaticMesh(new THREE.BoxGeometry(2.2, 3.4, 4.2), matChampsClassicalStone, sx, 6.9, sz);
      addStaticMesh(new THREE.BoxGeometry(1.3, 2.8, 1.4), matChampsClassicalStone, sx, 9.6, sz + (sz < concZ ? -0.6 : 0.6));
    });
  });

  // Hôtel de Crillon (lz=2066, span 90 m) & Hôtel de la Marine (lz=2183, span 92 m) calés 1:1 sur REL OSM 1060804 / 1060822 !
  // Façades à lx = 160..183 -> dégage 100 % de la chaussée Nord de la Concorde (lx = 131..149) & de la Rue Royale (lz = 2124) !
  [
    { pz: 2066, len: 90 },
    { pz: 2183, len: 92 },
  ].forEach(({ pz, len }) => {
    const px = 171;
    const halfL = len * 0.5;
    // Corps néoclassique de Gabriel tourné vers Place de la Concorde (-X)
    addStaticMesh(new THREE.BoxGeometry(22, 20.5, len), matChampsClassicalStone, px + 2, 10.25, pz);
    addStaticMesh(new THREE.BoxGeometry(24, 0.9, len + 1.5), matChampsClassicalStone, px + 1, 20.8, pz);
    // Pavillons d'angle saillants à frontons & balustrade de toit
    [-halfL + 9, halfL - 9].forEach((dz) => {
      addStaticMesh(new THREE.BoxGeometry(24.5, 22.0, 17.5), matChampsClassicalStone, px + 1, 11.0, pz + dz);
      addStaticMesh(new THREE.ConeGeometry(9.5, 4.8, 4), matChampsClassicalStone, px - 1.5, 24.4, pz + dz, { ry: Math.PI * 0.25 });
    });
    // Colonnade corinthienne géante (12 colonnes) devant la loggia centrale
    for (let cz = -halfL + 18; cz <= halfL - 18; cz += 4.5) {
      addStaticMesh(new THREE.CylinderGeometry(0.55, 0.68, 13.5, 10), matChampsClassicalStone, px - 9.8, 13.5, pz + cz);
    }
    // Arcades de soubassement
    addStaticMesh(new THREE.BoxGeometry(3.5, 6.8, len), matChampsClassicalStone, px - 9.2, 3.4, pz);
  });

  // Fusion statique par matériau -> 8 draw calls exactement !
  mergeStaticGroupByMaterial(champsStaticGroup);

  /**
   * ==========================================================================
   * 6. PLATANES TAILLÉS AU CARRÉ, CANDÉLABRES HISTORIQUES & TRAFIC ANIMÉ (8 DC)
   * ==========================================================================
   */
  // A. Platanes taillés (double allée Haut + quadruple allée Jardins + Winston-Churchill)
  const treeCoords = [];
  // Haut des Champs-Élysées (s = 152 .. 1085)
  for (let s = 152; s <= 1085; s += 26) {
    [-29.5, -17.8, 17.8, 29.5].filter((lx) => !surRue(lx, s)).forEach((lx) => treeCoords.push({ lx: lx + axeReel(s), lz: s, boxTrim: true }));
  }
  // Jardins des Champs-Élysées (s = 1265 .. 1975) — percées nettes aux avenues OSM (Selves, Clemenceau/Winston-Churchill, Dutuit)
  for (let s = 1265; s <= 1975; s += 28) {
    [-33.5, -18.2, 18.2, 33.5].filter((lx) => !surRue(lx, s)).forEach((lx) => treeCoords.push({ lx: lx + axeReel(s), lz: s, boxTrim: false }));
  }
  // Platanes alignés sur les trottoirs de la VRAIE Avenue Winston-Churchill OSM (entre Grand Palais & Petit Palais)
  const wcOsmAx = -73.5, wcOsmAz = 1569.7;
  const wcOsmBx = -345.0, wcOsmBz = 1675.0;
  const wcOsmLen = Math.hypot(wcOsmBx - wcOsmAx, wcOsmBz - wcOsmAz);
  for (let t = 0.08; t <= 0.88; t += 0.13) {
    const wx = THREE.MathUtils.lerp(wcOsmAx, wcOsmBx, t);
    const wz = THREE.MathUtils.lerp(wcOsmAz, wcOsmBz, t);
    const nx = -(wcOsmBz - wcOsmAz) / wcOsmLen;
    const nz = (wcOsmBx - wcOsmAx) / wcOsmLen;
    [-16.8, 16.8].forEach((off) => treeCoords.push({ lx: wx + nx * off, lz: wz + nz * off, boxTrim: false }));
  }

  const champsTrunksInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.36, 4.8, 6), matChampsPalette, treeCoords.length);
  const crownGeo = assignSwatchUVs(new THREE.BoxGeometry(5.2, 4.6, 5.2), 0, 1);
  // Légèrement biseauter/assouplir les sommets supérieurs du feuillage tout en gardant la taille architecturale Champs-Élysées
  const cPos = crownGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    cPos.setX(i, cPos.getX(i) * (cPos.getY(i) > 0 ? 0.88 : 1.0));
    cPos.setZ(i, cPos.getZ(i) * (cPos.getY(i) > 0 ? 0.88 : 1.0));
  }
  crownGeo.computeVertexNormals();
  const trunkGeo = assignSwatchUVs(new THREE.CylinderGeometry(0.24, 0.36, 4.8, 6), 2, 1);
  champsTrunksInst.geometry.dispose();
  champsTrunksInst.geometry = trunkGeo;

  const champsCrownsInst = new THREE.InstancedMesh(crownGeo, matChampsPalette, treeCoords.length);
  champsTrunksInst.castShadow = false;
  champsCrownsInst.castShadow = false;
  champsCrownsInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const leafColor = new THREE.Color();
  treeCoords.forEach((tr, i) => {
    const ty = elevAt(tr.lx, tr.lz) + 0.08;
    const sc = tr.boxTrim ? 0.94 + (i % 4) * 0.04 : 1.08 + (i % 5) * 0.06;
    dummy.rotation.set(0, tr.boxTrim ? 0 : (i * 0.7) % Math.PI, 0);
    dummy.position.set(tr.lx, ty + 2.4, tr.lz);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    champsTrunksInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tr.lx, ty + 6.4, tr.lz);
    dummy.scale.set(sc, sc * (tr.boxTrim ? 0.95 : 1.15), sc);
    dummy.updateMatrix();
    champsCrownsInst.setMatrixAt(i, dummy.matrix);

    const tint = 0.88 + ((i * 19) % 12) * 0.02;
    leafColor.setRGB(tint, tint * 1.06, tint * 0.9);
    champsCrownsInst.setColorAt(i, leafColor);
  });
  champsTrunksInst.instanceMatrix.needsUpdate = true;
  champsCrownsInst.instanceMatrix.needsUpdate = true;
  if (champsCrownsInst.instanceColor) champsCrownsInst.instanceColor.needsUpdate = true;
  root.add(champsTrunksInst, champsCrownsInst);

  // B. Candélabres parisiens historiques (bords de chaussée + Rond-Point + Concorde)
  const lampCoords = [];
  for (let s = 96; s <= 1985; s += 32) {
    [-15.8, 15.8].filter((lx) => !surRue(lx, s)).forEach((lx) => lampCoords.push({ lx: lx + axeReel(s), lz: s }));
  }
  // 8 Colonnes rostrales / candélabres sur le pourtour de l'îlot piéton central de la Concorde (r = 21 m, hors chaussées OSM)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI * 0.125;
    lampCoords.push({ lx: concX + Math.cos(a) * 21.0, lz: concZ + Math.sin(a) * 21.0 });
  }

  const matLampPost = new THREE.MeshStandardMaterial({ color: 0x222726, roughness: 0.45, metalness: 0.55 });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: new THREE.Color(0xffbd58),
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });

  const champsPolesInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.2, 5.2, 7), matLampPost, lampCoords.length);
  const champsGlobesInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 10, 8), matLampGlow, lampCoords.length);
  lampCoords.forEach((lp, i) => {
    const ly = elevAt(lp.lx, lp.lz) + 0.08;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(lp.lx, ly + 2.6, lp.lz);
    dummy.updateMatrix();
    champsPolesInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lp.lx, ly + 5.35, lp.lz);
    dummy.updateMatrix();
    champsGlobesInst.setMatrixAt(i, dummy.matrix);
  });
  champsPolesInst.instanceMatrix.needsUpdate = true;
  champsGlobesInst.instanceMatrix.needsUpdate = true;
  root.add(champsPolesInst, champsGlobesInst);

  // C. Trafic animé fluide des Champs-Élysées (24 véhicules sur 4 InstancedMesh)
  const matVehBody = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.42 });
  const matVehGlass = new THREE.MeshStandardMaterial({ color: 0x243342, roughness: 0.2, metalness: 0.65 });
  const matVehHead = new THREE.MeshStandardMaterial({
    color: 0xfff8de,
    emissive: new THREE.Color(0xffe7a2),
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const matVehTail = new THREE.MeshStandardMaterial({
    color: 0xd92525,
    emissive: new THREE.Color(0xff2929),
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });

  const vehCount = 24;
  const vehBodyInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.9, 1.05, 4.4), matVehBody, vehCount);
  const vehGlassInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.74, 0.56, 2.35), matVehGlass, vehCount);
  const vehHeadInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.52, 0.2, 0.12), matVehHead, vehCount);
  const vehTailInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.52, 0.2, 0.12), matVehTail, vehCount);
  [vehBodyInst, vehGlassInst, vehHeadInst, vehTailInst].forEach((inst) => {
    inst.frustumCulled = false;
    root.add(inst);
  });

  const carPalette = [0x1c222b, 0x2c3e55, 0x70232a, 0x3b4e43, 0x565d68, 0xd8dce0, 0x0f8a75];
  const carColor = new THREE.Color();
  const vehicles = [];

  for (let i = 0; i < vehCount; i++) {
    const dir = i < 12 ? 1 : -1; // dir=+1 (Concorde) à droite lx<0 | dir=-1 (Étoile) à droite lx>0
    const laneIdx = i % 2;
    const lx = dir > 0 ? -(4.4 + laneIdx * 5.2) : 4.4 + laneIdx * 5.2;
    const isBus = i % 7 === 0;
    const startZ = 100 + ((i * 157) % 1840);
    vehicles.push({
      lx,
      z: startZ,
      dir,
      speed: isBus ? 9.5 : 13.5 + (i % 4) * 1.8,
      scaleZ: isBus ? 2.15 : 1.0,
      scaleY: isBus ? 1.85 : 1.0,
      scaleX: isBus ? 1.25 : 1.0,
    });
    carColor.setHex(isBus ? 0x00a88f : carPalette[i % carPalette.length]);
    vehBodyInst.setColorAt(i, carColor);
  }
  if (vehBodyInst.instanceColor) vehBodyInst.instanceColor.needsUpdate = true;

  /**
   * ==========================================================================
   * 7. MISE À JOUR PAR IMAGE (PENTE AUTOMOBILE + ILLUMINATION + CULLING GPU)
   * ==========================================================================
   */
  const nightStoneMats = [matChampsClassicalStone];

  function update(dt, nightFactor = 0.1, cameraPos = null) {
    const clampedDt = Math.min(dt, 0.05);
    matObelisque.emissiveIntensity = THREE.MathUtils.smoothstep(nightFactor, 0.6, 0.95) * 0.42;

    // Distance horizontale de la caméra au segment Étoile -> Concorde
    let distSeg = 0;
    if (cameraPos) {
      const segDx = CONC_X - ARC_X;
      const segDz = CONC_Z - ARC_Z;
      const l2 = segDx * segDx + segDz * segDz || 1;
      const t = Math.max(0, Math.min(1, ((cameraPos.x - ARC_X) * segDx + (cameraPos.z - ARC_Z) * segDz) / l2));
      const px = ARC_X + t * segDx;
      const pz = ARC_Z + t * segDz;
      distSeg = Math.hypot(cameraPos.x - px, cameraPos.z - pz);
    }

    // Masquage intelligent loin (Saint-Eustache = 1758 m, Montmartre > 2800 m) pour maintenir DC << 250
    champsStaticGroup.visible = distSeg < 2450;
    champsPolesInst.visible = distSeg < 950;
    champsGlobesInst.visible = distSeg < 2400;
    const showTraffic = distSeg < 1450;
    vehBodyInst.visible = showTraffic;
    vehGlassInst.visible = showTraffic;
    vehHeadInst.visible = showTraffic;
    vehTailInst.visible = showTraffic;

    // Illumination nocturne des vitrines, façades classiques, candélabres et phares
    const lightsOn = Math.max(0, (nightFactor - 0.18) / 0.82);
    matChampsHaussmann.emissiveIntensity = 0.04 + lightsOn * 1.15;
    matLampGlow.emissiveIntensity = 0.22 + lightsOn * 1.55;
    matVehHead.emissiveIntensity = 0.35 + lightsOn * 3.0;
    matVehTail.emissiveIntensity = 0.3 + lightsOn * 2.5;
    matChampsGold.emissiveIntensity = 0.05 + lightsOn * 0.25;

    nightStoneMats.forEach((m) => {
      m.emissive.setHex(0xc88e42);
      m.emissiveIntensity = lightsOn * 0.22;
    });

    if (!showTraffic) return;

    for (let i = 0; i < vehCount; i++) {
      const v = vehicles[i];
      v.z += v.dir * v.speed * clampedDt;
      if (v.z > 1985) v.z = 92;
      if (v.z < 92) v.z = 1985;
      const lx = v.lx + axeReel(v.z);
      const vy = elevAt(lx, v.z) + 0.09;
      const pitch = -Math.atan((elevAt(lx, v.z + v.dir * 2.0) - elevAt(lx, v.z - v.dir * 2.0)) * 0.25);

      const yaw = v.dir > 0 ? 0 : Math.PI;
      dummy.rotation.set(pitch, yaw, 0, 'YXZ');

      dummy.position.set(lx, vy + 0.65 * v.scaleY, v.z);
      dummy.scale.set(v.scaleX, v.scaleY, v.scaleZ);
      dummy.updateMatrix();
      vehBodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, vy + 1.18 * v.scaleY, v.z - v.dir * 0.15 * v.scaleZ);
      dummy.scale.set(v.scaleX, v.scaleY, v.scaleZ * (v.scaleZ > 1.5 ? 1.5 : 1.0));
      dummy.updateMatrix();
      vehGlassInst.setMatrixAt(i, dummy.matrix);

      const frontZ = v.z + v.dir * 2.22 * v.scaleZ;
      const backZ = v.z - v.dir * 2.22 * v.scaleZ;
      dummy.scale.set(v.scaleX, 1, 1);

      dummy.position.set(lx, vy + 0.65, frontZ);
      dummy.updateMatrix();
      vehHeadInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, vy + 0.7, backZ);
      dummy.updateMatrix();
      vehTailInst.setMatrixAt(i, dummy.matrix);
    }

    vehBodyInst.instanceMatrix.needsUpdate = true;
    vehGlassInst.instanceMatrix.needsUpdate = true;
    vehHeadInst.instanceMatrix.needsUpdate = true;
    vehTailInst.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    update,
  };
}
