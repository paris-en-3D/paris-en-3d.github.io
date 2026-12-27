import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * LE PETIT PALAIS — MUSÉE DES BEAUX-ARTS DE LA VILLE DE PARIS (1897–1900)
 * Architecte : Charles Girault (Exposition universelle de 1900)
 * Calé 1:1 face au Grand Palais sur l'Avenue Winston-Churchill :
 *   • Centre : (-2163, 0, -252) | Rotation : -0.073 rad (-4,2° axe Grand Palais)
 *   • Plan trapézoïdal Beaux-Arts : façade Ouest monumentale (128 m) à colonnade
 *     ionique, porche triomphal central & célèbre grille dorée en soleil levant
 *   • Tambour octogonal fenestré & dôme côtelé ardoise-et-or à lanternon (46,8 m)
 *   • 3 ailes trapézoïdales (Nord, Sud, Est) à verrières zénithales entourant le
 *     péristyle semi-circulaire, le jardin intérieur et ses deux bassins mosaïques
 *   • Illumination nocturne dorée pilotée par update(dt, nightFactor) (0 PointLight)
 * ============================================================================
 */

export const PETIT_PALAIS_WORLD_POS = new THREE.Vector3(-2163.0, 0, -252.0);
export const PETIT_PALAIS_ROT_Y = -0.073; // -4.2° exact Avenue Winston-Churchill

// ----------------------------------------------------------------------------
// TEXTURES PROCÉDURALES
// ----------------------------------------------------------------------------

function createBeauxArtsStoneTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ebe3d2';
  ctx.fillRect(0, 0, w, h);

  const rowH = 32;
  const colW = 64;
  for (let row = 0; row < h / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= w / colW; col++) {
      const v = ((row * 17 + col * 29) & 15) - 7;
      ctx.fillStyle = `rgb(${235 + v}, ${226 + v}, ${208 + v})`;
      ctx.fillRect(col * colW + off + 1, row * rowH + 1, colW - 2, rowH - 2);
    }
  }

  ctx.strokeStyle = 'rgba(130, 114, 88, 0.20)';
  ctx.lineWidth = 1.4;
  for (let y = 0; y <= h; y += rowH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSlateRoofTexture() {
  if (typeof document === 'undefined') return null;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#3b4755';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 16) {
    ctx.fillStyle = '#2d3743';
    ctx.fillRect(x, 0, 2, s);
    ctx.fillStyle = '#4c5b6c';
    ctx.fillRect(x + 2, 0, 1.5, s);
  }
  for (let y = 0; y < s; y += 24) {
    ctx.fillStyle = 'rgba(20, 26, 34, 0.22)';
    ctx.fillRect(0, y, s, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ----------------------------------------------------------------------------
// HELPERS GÉOMÉTRIQUES STATIQUES
// ----------------------------------------------------------------------------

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

function addCone(parent, r, h, seg, x, y, z, mat, ry = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Toit pavillon / comble mansardé tronqué à 4 pans (Beaux-Arts)
 */
function addHippedRoof(parent, w, h, d, x, y, z, mat, topRatio = 0.56) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const tw = hw * topRatio;
  const td = hd * topRatio;

  const b0 = [-hw, 0, hd];
  const b1 = [hw, 0, hd];
  const b2 = [hw, 0, -hd];
  const b3 = [-hw, 0, -hd];
  const t0 = [-tw, h, td];
  const t1 = [tw, h, td];
  const t2 = [tw, h, -td];
  const t3 = [-tw, h, -td];

  const pos = [];
  const uv = [];
  const quad = (a, b, c, dPt) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...dPt);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  quad(b0, b1, t1, t0);
  quad(b1, b2, t2, t1);
  quad(b2, b3, t3, t2);
  quad(b3, b0, t0, t3);
  quad(t0, t1, t2, t3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Colonne ionique Beaux-Arts (socle + base + fût + volutes dorées + tailloir)
 */
function addIonicColumn(parent, x, baseY, z, shaftH, radius, mats) {
  addBox(parent, radius * 2.55, 0.55, radius * 2.55, x, baseY + 0.275, z, mats.lightStone);
  addCyl(parent, radius * 1.15, radius * 1.28, 0.42, 12, x, baseY + 0.76, z, mats.lightStone);
  addCyl(parent, radius * 0.90, radius, shaftH, 14, x, baseY + 0.97 + shaftH * 0.5, z, mats.lightStone);
  addBox(parent, radius * 2.45, 0.58, radius * 2.05, x, baseY + 0.97 + shaftH + 0.28, z, mats.gold);
  addBox(parent, radius * 2.50, 0.36, radius * 2.50, x, baseY + 0.97 + shaftH + 0.74, z, mats.lightStone);
}

/**
 * Aile trapézoïdale reliée entre deux points (x0, z0) -> (x1, z1) avec
 * soubassement, fenêtres cintrées, corniche, balustrade, toit ardoise & verrière zénithale.
 */
function addTrapezoidWing(parent, x0, z0, x1, z1, depth, mats, windowCount = 6) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const angle = -Math.atan2(dz, dx);

  const wg = new THREE.Group();
  wg.position.set((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5);
  wg.rotation.y = angle;

  // Soubassement rustiqué + élévation pierre Beaux-Arts
  addBox(wg, len, 4.2, depth + 0.6, 0, 2.1, 0, mats.darkStone);
  addBox(wg, len, 12.2, depth, 0, 10.3, 0, mats.limestone);
  addBox(wg, len + 0.6, 1.05, depth + 1.1, 0, 16.85, 0, mats.lightStone);

  // Balustrades continues sur les deux faces (extérieure & cour intérieure)
  [-depth * 0.5 + 0.35, depth * 0.5 - 0.35].forEach((bz) => {
    addBox(wg, len, 1.25, 0.62, 0, 17.95, bz, mats.lightStone);
  });

  // Rythme de pilastres et grandes baies cintrées sur les deux façades
  const step = len / (windowCount + 1);
  for (let i = 1; i <= windowCount; i++) {
    const wx = -len * 0.5 + i * step;
    [-1, 1].forEach((side) => {
      const fz = side * (depth * 0.5 + 0.12);
      addBox(wg, 3.2, 7.6, 0.35, wx, 10.4, fz, mats.lightStone);
      addBox(wg, 2.3, 6.5, 0.42, wx, 10.3, fz + side * 0.08, mats.windowGlow);
      addBox(wg, 3.5, 0.45, 0.55, wx, 14.35, fz + side * 0.12, mats.lightStone);
      // Baie de rez-de-chaussée
      addBox(wg, 2.2, 2.4, 0.38, wx, 2.2, fz + side * 0.28, mats.windowGlow);
    });
  }
  for (let i = 0; i <= windowCount; i++) {
    const px = -len * 0.5 + (i + 0.5) * step;
    [-1, 1].forEach((side) => {
      const fz = side * (depth * 0.5 + 0.18);
      addBox(wg, 0.95, 11.8, 0.55, px, 10.3, fz, mats.lightStone);
    });
  }

  // Comble ardoise + grande verrière zénithale éclairant les galeries du musée
  addHippedRoof(wg, len - 1.5, 4.4, depth - 1.2, 0, 17.3, 0, mats.slate, 0.68);
  addBox(wg, len * 0.72, 1.35, 5.2, 0, 21.85, 0, mats.windowGlow);
  addBox(wg, len * 0.73, 0.22, 5.4, 0, 22.6, 0, mats.gold);

  parent.add(wg);
}

// ----------------------------------------------------------------------------
// POINT D'ENTRÉE PRINCIPAL
// ----------------------------------------------------------------------------

export function buildPetitPalais(scene) {
  const group = new THREE.Group();
  group.name = 'PetitPalaisGroup';

  const root = new THREE.Group();
  root.name = 'PetitPalaisRoot';
  root.position.copy(PETIT_PALAIS_WORLD_POS);
  root.rotation.y = PETIT_PALAIS_ROT_Y;
  group.add(root);

  const stoneTex = createBeauxArtsStoneTexture();
  const slateTex = createSlateRoofTexture();

  // Palette partagée (~11 matériaux -> ~12 draw calls total après fusion !)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_Limestone',
      color: 0xebe3d2,
      map: stoneTex,
      roughness: 0.80,
      metalness: 0.04,
      emissive: new THREE.Color(0xffd088),
      emissiveIntensity: 0.0,
    }),
    lightStone: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_LightStone',
      color: 0xf4ede0,
      roughness: 0.75,
      metalness: 0.04,
      emissive: new THREE.Color(0xffdba0),
      emissiveIntensity: 0.0,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_DarkStone',
      color: 0xc9bfa9,
      roughness: 0.86,
      metalness: 0.05,
      emissive: new THREE.Color(0xe5b870),
      emissiveIntensity: 0.0,
    }),
    slate: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_Slate',
      color: 0x3b4755,
      map: slateTex,
      roughness: 0.56,
      metalness: 0.22,
    }),
    gold: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_Gold',
      color: 0xe8be54,
      roughness: 0.26,
      metalness: 0.86,
      emissive: new THREE.Color(0xffcb5e),
      emissiveIntensity: 0.08,
    }),
    iron: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_WroughtIron',
      color: 0x22262c,
      roughness: 0.44,
      metalness: 0.78,
    }),
    windowGlow: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_WindowGlow',
      color: 0x2a3b4c,
      roughness: 0.22,
      metalness: 0.46,
      emissive: new THREE.Color(0xffc368),
      emissiveIntensity: 0.06,
    }),
    uplightBulb: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_UplightBulb',
      color: 0xfff3d4,
      roughness: 0.28,
      metalness: 0.0,
      emissive: new THREE.Color(0xffd27e),
      emissiveIntensity: 0.24,
    }),
    paving: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_Paving',
      color: 0xd2c9b8,
      roughness: 0.88,
      metalness: 0.02,
    }),
    lawn: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_Lawn',
      color: 0x566e46,
      roughness: 0.92,
      metalness: 0.0,
    }),
    poolWater: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_PoolWater',
      color: 0x3b687c,
      roughness: 0.18,
      metalness: 0.35,
      emissive: new THREE.Color(0x284d5e),
      emissiveIntensity: 0.04,
    }),
    treeTrunk: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_TreeTrunk',
      color: 0x5c4734,
      roughness: 0.92,
    }),
    treeLeaf: new THREE.MeshStandardMaterial({
      name: 'PetitPalais_TreeLeaf',
      color: 0x4f6d3e,
      roughness: 0.84,
    }),
  };

  // ==========================================================================
  // 1. PARVIS WINSTON-CHURCHILL & SOCLE TRAPÉZOÏDAL
  // ==========================================================================
  addBox(root, 120, 0.26, 146, -6, 0.13, 0, mats.paving, 0, 0, 0, false);

  // ==========================================================================
  // 2. FAÇADE OUEST MONUMENTALE (128 m, face au Grand Palais, lx = -48)
  // ==========================================================================
  // Deux ailes à colonnade ionique encadrant le porche triomphal (lz = -46..-16 et +16..+46)
  [-31, 31].forEach((wz) => {
    const sign = Math.sign(wz);
    // Corps de galerie Ouest
    addBox(root, 16.5, 4.4, 34.0, -40.5, 2.2, wz, mats.darkStone);
    addBox(root, 15.8, 12.6, 33.4, -40.5, 10.7, wz, mats.limestone);
    addBox(root, 17.2, 1.15, 34.6, -40.5, 17.5, wz, mats.lightStone);
    // Balustrade continue + urnes sculptées
    addBox(root, 0.72, 1.35, 33.8, -48.6, 18.7, wz, mats.lightStone);
    [-12, -4, 4, 12].forEach((uz) => {
      addCyl(root, 0.38, 0.28, 1.15, 8, -48.6, 19.85, wz + uz, mats.lightStone);
    });

    // Colonnade ionique monumentale (8 colonnes par aile face au Grand Palais)
    for (let i = 0; i < 8; i++) {
      const cz = wz - 13.6 + (i / 7) * 27.2;
      addIonicColumn(root, -48.2, 4.4, cz, 10.6, 0.56, mats);
    }
    // 5 grandes baies cintrées de galerie derrière la colonnade
    for (let i = 0; i < 5; i++) {
      const gz = wz - 11.2 + (i / 4) * 22.4;
      addBox(root, 0.45, 7.8, 3.2, -46.8, 10.6, gz, mats.lightStone);
      addBox(root, 0.52, 6.7, 2.3, -46.9, 10.5, gz, mats.windowGlow);
      // Baie rustiquée du rez-de-chaussée
      addBox(root, 0.48, 2.6, 2.4, -48.7, 2.2, gz, mats.windowGlow);
    }

    // Comble ardoise + verrière zénithale derrière la balustrade
    addHippedRoof(root, 14.2, 4.5, 32.0, -40.5, 18.0, wz, mats.slate, 0.65);
    addBox(root, 5.2, 1.3, 24.0, -40.5, 22.5, wz, mats.windowGlow);
    addBox(root, 5.4, 0.22, 24.4, -40.5, 23.25, wz, mats.gold);

    // --- 2 Pavillons d'angle Ouest monumentaux (lz = ±56, 22 m × 22 m × 19.2 m) ---
    const pz = sign * 56.5;
    addBox(root, 22.8, 4.5, 22.8, -42.0, 2.25, pz, mats.darkStone);
    addBox(root, 22.0, 14.6, 22.0, -42.0, 11.8, pz, mats.limestone);
    addBox(root, 23.4, 1.2, 23.4, -42.0, 19.5, pz, mats.lightStone);
    addBox(root, 0.76, 1.3, 22.4, -53.2, 20.7, pz, mats.lightStone);
    // Pilastres d'angle & grande baie monumentale face Ouest
    [-7.8, -4.4, 4.4, 7.8].forEach((oz) => {
      addBox(root, 1.15, 14.2, 1.15, -53.0, 11.8, pz + oz, mats.lightStone);
    });
    addBox(root, 0.55, 8.8, 5.8, -53.05, 11.4, pz, mats.lightStone);
    addBox(root, 0.62, 7.5, 4.4, -53.15, 11.2, pz, mats.windowGlow);
    addBox(root, 0.65, 1.2, 6.6, -53.1, 16.2, pz, mats.gold);
    // Grand comble pavillon ardoise-zinc + crête dorée & épis
    addHippedRoof(root, 21.8, 6.8, 21.8, -42.0, 20.0, pz, mats.slate, 0.42);
    addBox(root, 8.8, 0.65, 8.8, -42.0, 27.0, pz, mats.gold);
    addCyl(root, 0.16, 0.42, 2.8, 8, -42.0, 28.6, pz, mats.gold);
  });

  // ==========================================================================
  // 3. PORCHE TRIOMPHAL CENTRAL, GRAND ESCALIER & GRILLE DORÉE (lx = -51..-34)
  // ==========================================================================
  // Corps central du porche (32 m × 19.4 m × 24 m)
  addBox(root, 22.0, 19.0, 31.0, -40.5, 9.5, 0, mats.limestone);
  addBox(root, 23.6, 1.3, 32.6, -40.5, 19.4, 0, mats.lightStone);

  // Grand escalier cérémoniel face au Grand Palais (10 marches de pierre claire)
  const stepCount = 10;
  for (let s = 0; s < stepCount; s++) {
    const sx = -59.8 + s * 0.88;
    const sy = 0.26 + s * 0.26;
    const sw = 24.4 - s * 0.25;
    addBox(root, 1.05, 0.28, sw, sx, sy + 0.14, 0, mats.lightStone);
  }
  addBox(root, 8.0, 2.85, 22.5, -52.5, 1.42, 0, mats.darkStone);
  // Limons d'escalier & torchères en bronze doré
  [-12.6, 12.6].forEach((lz) => {
    addBox(root, 9.5, 2.9, 1.8, -55.2, 1.45, lz, mats.lightStone);
    addCyl(root, 0.34, 0.48, 2.4, 10, -59.0, 4.1, lz, mats.gold);
    addCyl(root, 0.42, 0.42, 0.65, 10, -59.0, 5.55, lz, mats.uplightBulb);
  });

  // 4 paires de colonnes monumentales encadrant le grand arc triomphal
  [-13.4, -9.8, 9.8, 13.4].forEach((cz) => {
    addBox(root, 2.4, 2.8, 2.4, -52.2, 4.2, cz, mats.lightStone);
    addIonicColumn(root, -52.2, 5.6, cz, 11.4, 0.72, mats);
  });

  // Grand arc triomphal mouluré & cartouche sculpté de la Ville de Paris
  const portalArch = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.85, 10, 28, Math.PI), mats.lightStone);
  portalArch.rotation.y = Math.PI * 0.5;
  portalArch.position.set(-51.6, 11.4, 0);
  portalArch.castShadow = true;
  portalArch.receiveShadow = true;
  root.add(portalArch);

  const portalArchGold = new THREE.Mesh(new THREE.TorusGeometry(5.65, 0.22, 8, 26, Math.PI), mats.gold);
  portalArchGold.rotation.y = Math.PI * 0.5;
  portalArchGold.position.set(-51.75, 11.4, 0);
  root.add(portalArchGold);

  // Tympan & blason doré au-dessus du grand porche
  addBox(root, 2.4, 3.4, 31.8, -51.4, 19.6, 0, mats.lightStone);
  addBox(root, 2.8, 2.6, 6.4, -51.9, 21.8, 0, mats.lightStone);
  addCyl(root, 1.45, 1.45, 0.65, 16, -53.1, 21.6, 0, mats.gold, 0, 0, Math.PI * 0.5);

  // --- CÉLÈBRE GRILLE DORÉE EN FER FORGÉ & SOLEIL LEVANT DU PETIT PALAIS ---
  // Vestibule vitré lumineux derrière la grille
  addBox(root, 0.5, 11.6, 11.2, -50.2, 8.6, 0, mats.windowGlow);
  // Deux vantaux ouvragés en fer forgé sombre + ornements feuilles d'or
  addBox(root, 0.24, 8.4, 10.8, -51.1, 7.0, 0, mats.iron);
  for (let gz = -4.8; gz <= 4.81; gz += 0.96) {
    addCyl(root, 0.06, 0.06, 8.4, 6, -51.28, 7.0, gz, mats.gold);
  }
  [3.4, 6.8, 10.8].forEach((gy) => {
    addBox(root, 0.34, 0.36, 11.0, -51.25, gy, 0, mats.gold);
  });
  // Imposte semi-circulaire rayonnante en soleil doré (13 rayons + demi-cercle d'or)
  const sunRing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.16, 8, 20, Math.PI), mats.gold);
  sunRing.rotation.y = Math.PI * 0.5;
  sunRing.position.set(-51.35, 11.2, 0);
  root.add(sunRing);
  addCyl(root, 1.15, 1.15, 0.35, 14, -51.35, 11.2, 0, mats.gold, 0, 0, Math.PI * 0.5);
  for (let r = 0; r <= 12; r++) {
    const a = (r / 12) * Math.PI;
    const len = 5.3;
    const ry = 11.2 + Math.sin(a) * (len * 0.5);
    const rz = Math.cos(a) * (len * 0.5);
    addBox(root, 0.16, len, 0.16, -51.35, ry, rz, mats.gold, a - Math.PI * 0.5, 0, 0);
  }

  // ==========================================================================
  // 4. TAMBOUR OCTOGONAL & DÔME CÔTELÉ ARDOISE-ET-OR À LANTERNON (46,8 m)
  // ==========================================================================
  const domeX = -42.5;
  // Socle carré attique + 4 urnes d'angle
  addBox(root, 23.0, 3.2, 23.0, domeX, 21.0, 0, mats.lightStone);
  [[-10.4, -10.4], [10.4, -10.4], [-10.4, 10.4], [10.4, 10.4]].forEach(([ux, uz]) => {
    addCyl(root, 0.62, 0.46, 2.2, 8, domeX + ux, 23.7, uz, mats.gold);
  });

  // Tambour octogonal en pierre (y = 22.4 .. 29.8 m)
  addCyl(root, 10.6, 11.0, 7.6, 8, domeX, 26.2, 0, mats.limestone, 0, Math.PI / 8, 0);
  addCyl(root, 11.3, 11.1, 0.95, 8, domeX, 22.8, 0, mats.lightStone, 0, Math.PI / 8, 0);
  addCyl(root, 11.5, 11.0, 1.15, 8, domeX, 30.1, 0, mats.lightStone, 0, Math.PI / 8, 0);

  // 8 grandes fenêtres cintrées + pilastres dorés sur les 8 faces du tambour
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fg = new THREE.Group();
    fg.position.set(domeX, 26.2, 0);
    fg.rotation.y = a;
    addBox(fg, 3.1, 5.2, 0.48, 0, 0.0, -10.05, mats.lightStone);
    addBox(fg, 2.2, 4.3, 0.56, 0, 0.0, -10.16, mats.windowGlow);
    const ca = Math.PI / 8;
    const px = Math.sin(ca) * 10.8;
    const pz = -Math.cos(ca) * 10.8;
    addBox(fg, 1.1, 7.2, 1.0, px, 0, pz, mats.lightStone, 0, -ca, 0);
    addBox(fg, 1.3, 0.65, 1.2, px, 3.6, pz, mats.gold, 0, -ca, 0);
    root.add(fg);
  }

  // Dôme Beaux-Arts côtelé en ardoise-zinc & côtes dorées
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.slate
  );
  dome.scale.set(1, 1.16, 1);
  dome.position.set(domeX, 30.2, 0);
  dome.castShadow = true;
  dome.receiveShadow = true;
  root.add(dome);

  // 8 côtes dorées saillantes + œils-de-bœuf dorés
  for (let r = 0; r < 4; r++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(10.55, 0.28, 6, 24, Math.PI), mats.gold);
    rib.scale.set(1, 1.16, 1);
    rib.position.set(domeX, 30.2, 0);
    rib.rotation.y = (r / 4) * Math.PI;
    root.add(rib);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ox = domeX + Math.sin(a) * 10.1;
    const oz = -Math.cos(a) * 10.1;
    addCyl(root, 0.95, 0.95, 0.55, 12, ox, 32.3, oz, mats.gold, Math.PI * 0.5, 0, -a);
    addCyl(root, 0.62, 0.62, 0.62, 10, ox, 32.3, oz, mats.windowGlow, Math.PI * 0.5, 0, -a);
  }

  // Lanternon ajouré doré & flèche sommitale (46,8 m)
  addCyl(root, 2.35, 2.85, 1.2, 8, domeX, 42.1, 0, mats.gold);
  addCyl(root, 1.15, 1.15, 3.0, 8, domeX, 44.1, 0, mats.uplightBulb);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCyl(root, 0.18, 0.20, 3.1, 6, domeX + Math.sin(a) * 1.8, 44.2, -Math.cos(a) * 1.8, mats.gold);
  }
  addCone(root, 1.95, 2.6, 8, domeX, 46.8, 0, mats.gold);
  addCyl(root, 0.10, 0.26, 2.4, 8, domeX, 49.0, 0, mats.gold);

  // ==========================================================================
  // 5. LES 3 AILES TRAPÉZOÏDALES (NORD, SUD, EST) & PAVILLONS D'ANGLE EST
  // ==========================================================================
  // Aile Nord : (-42, -56.5) -> (+36, -40)
  addTrapezoidWing(root, -40, -56.5, 36, -40.0, 15.6, mats, 6);
  // Aile Sud  : (-42, +56.5) -> (+36, +40)
  addTrapezoidWing(root, -40, 56.5, 36, 40.0, 15.6, mats, 6);
  // Aile Est  : (+36, -40) -> (+36, +40) (80 m, face aux jardins des Champs-Élysées)
  addTrapezoidWing(root, 36, -40.0, 36, 40.0, 15.6, mats, 6);

  // 2 Pavillons d'angle Est (Nord-Est & Sud-Est)
  [-40.0, 40.0].forEach((ez) => {
    addBox(root, 19.6, 4.4, 19.6, 36.0, 2.2, ez, mats.darkStone);
    addBox(root, 18.8, 13.8, 18.8, 36.0, 11.3, ez, mats.limestone);
    addBox(root, 20.0, 1.1, 20.0, 36.0, 18.6, ez, mats.lightStone);
    addHippedRoof(root, 18.6, 5.8, 18.6, 36.0, 19.1, ez, mats.slate, 0.45);
    addBox(root, 6.8, 0.55, 6.8, 36.0, 25.1, ez, mats.gold);
  });

  // ==========================================================================
  // 6. PÉRISTYLE SEMI-CIRCULAIRE & JARDIN INTÉRIEUR AUX BASSINS MOSAÏQUES
  // ==========================================================================
  // Cour intérieure dallée en mosaïque claire + pelouses olive-sauge
  addBox(root, 62, 0.22, 68, -2, 0.25, 0, mats.paving, 0, 0, 0, false);

  // Péristyle semi-circulaire emblématique (arc embrassant le jardin à l'Est du porche)
  const periCenterX = 2.0;
  const periR = 30.0;
  const periCols = 14;
  for (let i = 0; i <= periCols; i++) {
    const a = -Math.PI * 0.46 + (i / periCols) * (Math.PI * 0.92);
    const cx = periCenterX - Math.cos(a) * periR;
    const cz = Math.sin(a) * periR;
    // Colonnes jumelées du péristyle sur la cour
    addIonicColumn(root, cx, 0.35, cz, 8.2, 0.42, mats);
    if (i < periCols) {
      const aNext = -Math.PI * 0.46 + ((i + 1) / periCols) * (Math.PI * 0.92);
      const aMid = (a + aNext) * 0.5;
      const segLen = periR * (aNext - a) + 0.6;
      const mx = periCenterX - Math.cos(aMid) * (periR + 2.2);
      const mz = Math.sin(aMid) * (periR + 2.2);
      // Couverture du péristyle + corniche dorée intérieure
      addBox(root, 5.2, 1.25, segLen, mx, 10.4, mz, mats.lightStone, 0, -aMid, 0);
      addBox(root, 0.45, 0.35, segLen, periCenterX - Math.cos(aMid) * periR, 10.1, Math.sin(aMid) * periR, mats.gold, 0, -aMid, 0);
    }
  }

  // Deux bassins mosaïques bleu ardoise en croissant & pelouses intérieures
  [-11.5, 11.5].forEach((bz) => {
    // Pelouse olive-sauge encadrant le bassin
    addCyl(root, 11.5, 11.8, 0.24, 18, 2.0, 0.34, bz, mats.lawn, 0, 0, 0, false);
    // Margelle pierre claire + miroir d'eau bleu ardoise
    addCyl(root, 6.4, 6.7, 0.55, 20, 2.0, 0.55, bz, mats.lightStone);
    addCyl(root, 5.7, 5.7, 0.32, 20, 2.0, 0.70, bz, mats.poolWater, 0, 0, 0, false);
    // Vasque centrale dorée
    addCyl(root, 0.95, 0.55, 1.35, 10, 2.0, 1.35, bz, mats.gold);
  });

  // Arbres & palmiers ornementaux du jardin intérieur (visibles en vue Drone / aérienne)
  const treeSpots = [
    [-12, -16], [-12, 16], [14, -18], [14, 18],
    [18, -6], [18, 6], [-18, -6], [-18, 6],
    [2, -23], [2, 23],
  ];
  treeSpots.forEach(([tx, tz], idx) => {
    const h = 4.6 + (idx % 3) * 0.9;
    addCyl(root, 0.22, 0.32, h, 7, tx, 0.35 + h * 0.5, tz, mats.treeTrunk);
    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3 + (idx % 2) * 0.45, 1), mats.treeLeaf);
    crown.scale.set(1.0, 0.78, 1.0);
    crown.position.set(tx, 0.35 + h + 1.1, tz);
    crown.castShadow = true;
    crown.receiveShadow = true;
    root.add(crown);
  });

  // Fusion géométrique statique par matériau (~12–13 draw calls total, 0 PointLight !)
  mergeStaticGroupByMaterial(group);

  if (scene) {
    scene.add(group);
  }

  function update(dt = 0, nightFactor = 0) {
    void dt;
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);

    // Illumination nocturne Beaux-Arts (galeries vitrées dorées, grille & dôme scintillants)
    mats.limestone.emissiveIntensity = nf * 0.15;
    mats.lightStone.emissiveIntensity = nf * 0.21;
    mats.darkStone.emissiveIntensity = nf * 0.08;
    mats.gold.emissiveIntensity = 0.08 + nf * 0.42;
    mats.windowGlow.emissiveIntensity = 0.06 + nf * 1.15;
    mats.uplightBulb.emissiveIntensity = 0.24 + nf * 1.95;
    mats.poolWater.emissiveIntensity = 0.04 + nf * 0.14;
  }

  return { group, update };
}
