import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #9 : LE GRAND PALAIS & PALAIS DE LA DÉCOUVERTE (ÉCHELLE 1:1)
 * - Calé au centimètre sur l'emprise réelle OpenStreetMap (WAY 56185523 & 188108997) :
 *     • Centre exact : (-2400, 0, -306) | Orientation : -0.073 rad (-4,2°, Avenue Winston-Churchill)
 *     • Nef principale & ailes Beaux-Arts : 236 m (N-S) × 126 m (E-O)
 *     • Aile Ouest Palais de la Découverte : 148 m × 48 m (Avenue Franklin-D.-Roosevelt)
 * - Architecture fidèle Exposition universelle de 1900 (Deglane, Louvet, Thomas, Girault) :
 *     • Grande façade Est à colonnade ionique monumentale (36 colonnes) & frise mosaïque polychrome
 *     • Triple porche triomphal ouvert + grand escalier d'entrée face au Petit Palais
 *     • 2 Quadriges monumentaux en bronze vert-de-gris & or de Georges Récipon aux angles
 *     • La Grande Verrière cruciforme (13 500 m², arcs acier vert réséda, coupole 45 m, drapeau animé)
 *     • Palais de la Découverte à l'Ouest avec rotonde vitrée & frontons classiques
 * - Intérieur visitable haute fidélité (mode Piéton & visite guidée) :
 *     • La Grande Nef (190 m × 46 m, hauteur 45 m sous coupole), galeries & balcons Art nouveau vert réséda
 *     • Le Grand Escalier d'Honneur à double volée symétrique en marbre, acier vert et bronze doré
 * ============================================================================
 */

export const GRAND_PALAIS_WORLD_POS = new THREE.Vector3(-2400.0, 0, -306.0);
export const GRAND_PALAIS_ROT_Y = -0.073; // -4.2° exact Avenue Winston-Churchill (OSM)

const COS_GP = Math.cos(GRAND_PALAIS_ROT_Y);
const SIN_GP = Math.sin(GRAND_PALAIS_ROT_Y);

export function grandPalaisLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    GRAND_PALAIS_WORLD_POS.x + lx * COS_GP + lz * SIN_GP,
    GRAND_PALAIS_WORLD_POS.y + ly,
    GRAND_PALAIS_WORLD_POS.z - lx * SIN_GP + lz * COS_GP
  );
}

export function worldToGrandPalaisLocal(wx, wz) {
  const dx = wx - GRAND_PALAIS_WORLD_POS.x;
  const dz = wz - GRAND_PALAIS_WORLD_POS.z;
  return {
    lx: dx * COS_GP - dz * SIN_GP,
    lz: dx * SIN_GP + dz * COS_GP,
  };
}

// ============================================================================
// 1. TEXTURES PROCÉDURALES HAUTE DÉFINITION (PIERRE BEAUX-ARTS, MOSAÏQUE, VERRIÈRE)
// ============================================================================

function createGrandPalaisStoneTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Pierre de taille lutétienne claire Beaux-Arts
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0, '#f3ebda');
  baseGrad.addColorStop(0.55, '#eae0cc');
  baseGrad.addColorStop(1, '#ddd0b7');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Appareil régulier de pierre de taille + bossages en soubassement
  ctx.strokeStyle = 'rgba(130, 114, 92, 0.24)';
  ctx.lineWidth = 1.2;
  for (let y = 0; y < h; y += 28) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    const off = ((y / 28) % 2) * 32;
    for (let x = off; x < w; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 28);
      ctx.stroke();
    }
  }

  // Corniche supérieure sculptée & balustrade de couronnement
  ctx.fillStyle = '#f8f2e4';
  ctx.fillRect(0, 0, w, 40);
  ctx.fillStyle = '#c8baa0';
  ctx.fillRect(0, 40, w, 9);
  ctx.fillStyle = 'rgba(85, 72, 56, 0.35)';
  ctx.fillRect(0, 49, w, 6);
  // Denticules sous corniche
  ctx.fillStyle = '#dfd3bc';
  for (let x = 6; x < w; x += 16) {
    ctx.fillRect(x, 55, 8, 9);
  }

  // Grandes baies cintrées Beaux-Arts + pilastres ioniques rythmés (4 travées par tuile)
  const bays = 4;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const bx = i * bayW;
    const cx = bx + bayW * 0.5;

    // Pilastre vertical cannelé entre les travées
    ctx.fillStyle = '#f5eedf';
    ctx.fillRect(bx + 4, 68, 22, 345);
    ctx.fillStyle = 'rgba(115, 98, 76, 0.28)';
    ctx.fillRect(bx + 26, 68, 4, 345);
    ctx.fillStyle = '#d9ccb4';
    ctx.fillRect(bx + 1, 68, 28, 16); // Chapiteau

    // Grande fenêtre cintrée d'étage noble
    const fw = 54;
    const fx = cx - fw * 0.5;
    ctx.fillStyle = '#c7b89c';
    ctx.fillRect(fx - 7, 108, fw + 14, 210);
    ctx.beginPath();
    ctx.arc(cx, 128, fw * 0.5 + 7, Math.PI, 0);
    ctx.fill();

    // Vitrage sombre aux reflets bleu-gris & meneaux fins
    ctx.fillStyle = '#33404b';
    ctx.fillRect(fx, 126, fw, 186);
    ctx.beginPath();
    ctx.arc(cx, 128, fw * 0.5, Math.PI, 0);
    ctx.fill();

    ctx.strokeStyle = 'rgba(215, 224, 232, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 102);
    ctx.lineTo(cx, 312);
    for (let wy = 148; wy <= 284; wy += 44) {
      ctx.moveTo(fx, wy);
      ctx.lineTo(fx + fw, wy);
    }
    ctx.stroke();

    // Soubassement rustique à bossages & arcades basses
    ctx.fillStyle = '#d3c5aa';
    ctx.fillRect(bx, 412, bayW, 100);
    ctx.fillStyle = '#47423a';
    ctx.fillRect(cx - 22, 434, 44, 78);
    ctx.beginPath();
    ctx.arc(cx, 436, 22, Math.PI, 0);
    ctx.fill();
  }

  // Bandeau intermédiaire séparant le rez-de-chaussée
  ctx.fillStyle = '#f6efe0';
  ctx.fillRect(0, 396, w, 16);
  ctx.fillStyle = 'rgba(92, 78, 60, 0.30)';
  ctx.fillRect(0, 412, w, 5);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGrandPalaisMosaicFriezeTexture() {
  const w = 1024;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Frise céramique & mosaïque d'or d'Édouard Fournier (« Les Grandes Époques de l'Art »)
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#c89e42');
  bg.addColorStop(0.14, '#244769');
  bg.addColorStop(0.55, '#3b6588');
  bg.addColorStop(0.84, '#b88c38');
  bg.addColorStop(1, '#7a5922');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Bordures géométriques dorées & grès émaillé
  ctx.fillStyle = '#e5be62';
  ctx.fillRect(0, 8, w, 16);
  ctx.fillRect(0, h - 24, w, 16);
  ctx.fillStyle = '#8b2f24';
  ctx.fillRect(0, 26, w, 8);
  ctx.fillRect(0, h - 34, w, 8);

  // Scènes allégoriques antiques (Égypte, Grèce, Rome, Renaissance, Art moderne) rythmées en médaillons & figures
  const panels = 8;
  const pw = w / panels;
  const robeColors = ['#d9b672', '#a83c2c', '#e6d8bc', '#3e7868', '#c67d36', '#d8b468', '#963834', '#4a7a88'];
  for (let i = 0; i < panels; i++) {
    const px = i * pw;
    // Colonnette dorée séparant chaque civilisation artistique
    ctx.fillStyle = '#e8c468';
    ctx.fillRect(px + 2, 34, 8, h - 68);
    ctx.fillStyle = '#6f4c16';
    ctx.fillRect(px + 10, 34, 3, h - 68);

    // Paysage / temple d'arrière-plan en tesselles ocre-or
    ctx.fillStyle = 'rgba(232, 198, 118, 0.34)';
    ctx.fillRect(px + 18, 54, pw - 28, 72);
    // Figures drapées classiques
    for (let f = 0; f < 3; f++) {
      const fx = px + 34 + f * 34;
      ctx.fillStyle = robeColors[(i + f) % robeColors.length];
      ctx.beginPath();
      ctx.ellipse(fx, 164, 12, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ebd0a8';
      ctx.beginPath();
      ctx.arc(fx, 118, 8, 0, Math.PI * 2);
      ctx.fill();
      // Auréole / attribut doré
      ctx.strokeStyle = 'rgba(245, 212, 118, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, 118, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Fine grille de tesselles de mosaïque
  ctx.strokeStyle = 'rgba(20, 16, 12, 0.14)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createVerriereTextures() {
  const s = 1024;
  const cMap = document.createElement('canvas');
  const cAlpha = document.createElement('canvas');
  const cRough = document.createElement('canvas');
  const cEmissive = document.createElement('canvas');
  [cMap, cAlpha, cRough, cEmissive].forEach((c) => {
    c.width = s;
    c.height = s;
  });

  const ctxM = cMap.getContext('2d');
  const ctxA = cAlpha.getContext('2d');
  const ctxR = cRough.getContext('2d');
  const ctxE = cEmissive.getContext('2d');

  // 1. Fond vitrage opalin bleu-argenté parisien froid (zéro teinte beige le jour !)
  const g = ctxM.createLinearGradient(0, 0, s, s);
  g.addColorStop(0.0, '#c6dae6');
  g.addColorStop(0.35, '#a8c3d4');
  g.addColorStop(0.7, '#bdd4e2');
  g.addColorStop(1.0, '#d8e6ef');
  ctxM.fillStyle = g;
  ctxM.fillRect(0, 0, s, s);

  // Alpha verre (~92.5 % opaque : solide et métallique de l'extérieur, lumineux de l'intérieur)
  ctxA.fillStyle = 'rgb(236, 236, 236)';
  ctxA.fillRect(0, 0, s, s);

  // Rugosité verre (~0.16 brillant)
  ctxR.fillStyle = 'rgb(42, 42, 42)';
  ctxR.fillRect(0, 0, s, s);

  // Émissive nocturne dorée sur le verre uniquement (les fers resteront 100 % noirs en silhouette)
  ctxE.fillStyle = '#ffd48a';
  ctxE.fillRect(0, 0, s, s);

  // Variations subtiles carreau par carreau (32 × 16 petits-bois)
  const paneW = 32;
  const paneH = 64;
  for (let row = 0; row < s / paneH; row++) {
    for (let col = 0; col < s / paneW; col++) {
      const hVal = ((row * 31 + col * 17 + row * col * 7) % 19) - 9;
      if (hVal !== 0) {
        ctxM.fillStyle = hVal > 0 ? `rgba(255,255,255,${(hVal * 0.011).toFixed(3)})` : `rgba(38,64,78,${(-hVal * 0.012).toFixed(3)})`;
        ctxM.fillRect(col * paneW, row * paneH, paneW, paneH);
      }
      const eTone = 228 + hVal * 2;
      ctxE.fillStyle = `rgb(255, ${Math.min(242, Math.max(185, eTone - 14))}, ${Math.min(185, Math.max(105, eTone - 86))})`;
      ctxE.fillRect(col * paneW + 1, row * paneH + 1, paneW - 2, paneH - 2);
    }
  }

  // Doux reflets diagonaux du ciel parisien sur le vitrage
  ctxM.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = -s; i < s * 2; i += 128) {
    ctxM.beginPath();
    ctxM.moveTo(i, 0);
    ctxM.lineTo(i + 34, 0);
    ctxM.lineTo(i - 165, s);
    ctxM.lineTo(i - 199, s);
    ctxM.closePath();
    ctxM.fill();
  }

  // Helper pour tracer une barre métallique vert réséda sur les 4 cartes simultanément
  const drawSteelBar = (x0, y0, x1, y1, width, colorCore, colorHi) => {
    ctxM.strokeStyle = colorCore;
    ctxM.lineWidth = width;
    ctxM.beginPath();
    ctxM.moveTo(x0, y0);
    ctxM.lineTo(x1, y1);
    ctxM.stroke();
    if (colorHi && width >= 4) {
      ctxM.strokeStyle = colorHi;
      ctxM.lineWidth = Math.max(1.2, width * 0.26);
      ctxM.beginPath();
      ctxM.moveTo(x0 + 1.5, y0 + 1.5);
      ctxM.lineTo(x1 + 1.5, y1 + 1.5);
      ctxM.stroke();
    }
    ctxA.strokeStyle = 'rgb(255, 255, 255)';
    ctxA.lineWidth = width + 0.6;
    ctxA.beginPath();
    ctxA.moveTo(x0, y0);
    ctxA.lineTo(x1, y1);
    ctxA.stroke();

    ctxR.strokeStyle = 'rgb(132, 132, 132)';
    ctxR.lineWidth = width + 0.6;
    ctxR.beginPath();
    ctxR.moveTo(x0, y0);
    ctxR.lineTo(x1, y1);
    ctxR.stroke();

    ctxE.strokeStyle = '#000000';
    ctxE.lineWidth = width + 0.8;
    ctxE.beginPath();
    ctxE.moveTo(x0, y0);
    ctxE.lineTo(x1, y1);
    ctxE.stroke();
  };

  // 2. Fine trame serrée de petits-bois verticaux (32 / tuile) & traverses horizontales (16 / tuile)
  for (let x = 0; x <= s; x += 32) {
    if (x % 128 === 0) continue;
    drawSteelBar(x, 0, x, s, 3.2, '#436051', null);
  }
  for (let y = 0; y <= s; y += 64) {
    if (y % 256 === 0) continue;
    drawSteelBar(0, y, s, y, 5.2, '#3d584a', '#597a68');
  }
  // 3. Fermes principales verticales (8 / tuile) & pannes majeures horizontales (4 / tuile)
  for (let x = 0; x <= s; x += 128) {
    drawSteelBar(x, 0, x, s, 10.0, '#364f42', '#5c7f6c');
  }
  for (let y = 0; y <= s; y += 256) {
    drawSteelBar(0, y, s, y, 10.5, '#364f42', '#5c7f6c');
  }

  const makeTex = (canvas, isSRGB) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 1);
    if (isSRGB) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  return {
    map: makeTex(cMap, true),
    alphaMap: makeTex(cAlpha, false),
    roughnessMap: makeTex(cRough, false),
    emissiveMap: makeTex(cEmissive, true),
  };
}

function scaleGeoUV(geo, uScale, vScale) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uScale, uv.getY(i) * vScale);
  }
  uv.needsUpdate = true;
  return geo;
}

function createSlateRoofTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4f5d6b';
  ctx.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 16) {
    ctx.fillStyle = '#3f4b57';
    ctx.fillRect(x, 0, 2, s);
    ctx.fillStyle = '#607080';
    ctx.fillRect(x + 2, 0, 1.5, s);
  }
  for (let y = 0; y < s; y += 22) {
    ctx.fillStyle = 'rgba(28, 34, 42, 0.22)';
    ctx.fillRect(0, y, s, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createNaveFloorTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Dalles de pierre calcaire claire restaurées (Grand Palais 2024)
  ctx.fillStyle = '#e7dfd0';
  ctx.fillRect(0, 0, s, s);

  const step = 64;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const shade = ((x * 7 + y * 13) % 14) - 7;
      ctx.fillStyle = `rgb(${228 + shade}, ${220 + shade}, ${204 + shade})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  // Filets géométriques d'incrustation marbre gris-beige
  ctx.strokeStyle = 'rgba(145, 134, 118, 0.42)';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, s - 24, s - 24);
  ctx.strokeRect(24, 24, s - 48, s - 48);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createParvisPavingTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d7ccb6';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) {
    const off = ((y / 16) % 2) * 16;
    for (let x = -16; x < s + 16; x += 32) {
      const n = ((x * 11 + y * 17) & 15) - 7;
      ctx.fillStyle = `rgb(${212 + n}, ${201 + n}, ${180 + n})`;
      ctx.fillRect(x + off + 1, y + 1, 30, 14);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 24);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ============================================================================
// 2. CONSTRUCTEUR DU MONUMENT COMPLET #9 : LE GRAND PALAIS
// ============================================================================

export function buildGrandPalaisMonument(scene) {
  const root = new THREE.Group();
  root.name = 'GrandPalaisMonument';
  root.position.copy(GRAND_PALAIS_WORLD_POS);
  root.rotation.y = GRAND_PALAIS_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'GrandPalaisExterior';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'GrandPalaisInterior';
  const envGroup = new THREE.Group();
  envGroup.name = 'GrandPalaisEnvironment';
  const animGroup = new THREE.Group();
  animGroup.name = 'GrandPalaisAnimated';
  root.add(exteriorGroup, interiorGroup, envGroup, animGroup);

  // --- MATÉRIAUX PARTAGÉS (fusionnés par matériau pour < 26 Draw Calls !) ---
  const texStone = createGrandPalaisStoneTexture();
  const texMosaic = createGrandPalaisMosaicFriezeTexture();
  const verriereTex = createVerriereTextures();
  const texSlate = createSlateRoofTexture();
  const texNaveFloor = createNaveFloorTexture();
  const texParvis = createParvisPavingTexture();

  const matFacade = new THREE.MeshStandardMaterial({ map: texStone, roughness: 0.78, metalness: 0.04 });
  const matStoneLight = new THREE.MeshStandardMaterial({ color: 0xf0e7d4, roughness: 0.72, metalness: 0.04 });
  const matStoneWarm = new THREE.MeshStandardMaterial({ color: 0xded2ba, roughness: 0.80, metalness: 0.04 });
  const matStoneDark = new THREE.MeshStandardMaterial({ color: 0xb7a98f, roughness: 0.86, metalness: 0.05 });
  const matSlate = new THREE.MeshStandardMaterial({ map: texSlate, roughness: 0.56, metalness: 0.24 });

  // Couleur emblématique du Grand Palais : acier riveté VERT RÉSÉDA (restauré 2024) !
  const matResedaSteel = new THREE.MeshStandardMaterial({
    color: 0x5c7c6a,
    roughness: 0.44,
    metalness: 0.58,
  });

  // Grande Verrière haute fidélité : fers vert réséda 100 % opaques, verre opalin ~93 % opaque,
  // depthWrite: true (zéro effet fantôme), émissive = 0 le jour et dorée uniquement au crépuscule/nuit !
  const matVerriereGlass = new THREE.MeshStandardMaterial({
    map: verriereTex.map,
    alphaMap: verriereTex.alphaMap,
    roughnessMap: verriereTex.roughnessMap,
    emissiveMap: verriereTex.emissiveMap,
    color: 0xdbe9f2,
    emissive: new THREE.Color(0xffca72),
    emissiveIntensity: 0.0,
    roughness: 1.0,
    metalness: 0.28,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  // Coupole vitrée du Palais de la Découverte (même quadrillage fin vert réséda & opacité réaliste)
  const matAntinDomeGlass = new THREE.MeshStandardMaterial({
    map: verriereTex.map,
    alphaMap: verriereTex.alphaMap,
    roughnessMap: verriereTex.roughnessMap,
    emissiveMap: verriereTex.emissiveMap,
    color: 0xd6e6f0,
    emissive: new THREE.Color(0xffca72),
    emissiveIntensity: 0.0,
    roughness: 1.0,
    metalness: 0.30,
    transparent: true,
    opacity: 0.98,
    side: THREE.DoubleSide,
    depthWrite: true,
  });

  const matMosaicFrieze = new THREE.MeshStandardMaterial({
    map: texMosaic,
    emissive: new THREE.Color(0xffe6b8),
    emissiveMap: texMosaic,
    emissiveIntensity: 0.18,
    roughness: 0.36,
    metalness: 0.14,
  });

  // Charge la vraie photo HD de la mosaïque du Grand Palais (recadrée sur la bande de tesselles & médaillons)
  const gpTexLoader = new THREE.TextureLoader();
  gpTexLoader.load('./photos/grand-palais/gp-frise-mosaique-01.webp', (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.MirroredRepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(1.0, 0.58);
    tex.offset.set(0.0, 0.14);
    tex.anisotropy = 8;
    matMosaicFrieze.map = tex;
    matMosaicFrieze.emissiveMap = tex;
    matMosaicFrieze.needsUpdate = true;
  });

  // Bronze vert-de-gris patiné des Quadriges de Georges Récipon
  const matVerdigrisBronze = new THREE.MeshStandardMaterial({
    color: 0x4c7c6c,
    roughness: 0.38,
    metalness: 0.62,
  });

  const matGold = new THREE.MeshStandardMaterial({
    color: 0xe8bf5a,
    roughness: 0.26,
    metalness: 0.84,
    emissive: new THREE.Color(0x52380c),
    emissiveIntensity: 0.14,
  });

  const matMarble = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.34, metalness: 0.06 });
  const matNaveFloor = new THREE.MeshStandardMaterial({ map: texNaveFloor, roughness: 0.62, metalness: 0.06 });
  const matParvis = new THREE.MeshStandardMaterial({ map: texParvis, roughness: 0.86, metalness: 0.02 });
  const matLawn = new THREE.MeshStandardMaterial({ color: 0x4a753a, roughness: 0.90 });
  const matHedge = new THREE.MeshStandardMaterial({ color: 0x345b2b, roughness: 0.86 });
  const matVelvetRed = new THREE.MeshStandardMaterial({ color: 0x8c1e26, roughness: 0.86 });
  const matDarkIron = new THREE.MeshStandardMaterial({ color: 0x2b3438, roughness: 0.45, metalness: 0.68 });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff2cc,
    emissive: new THREE.Color(0xffcb66),
    emissiveIntensity: 0.38,
    roughness: 0.2,
  });

  // --- HELPERS GÉOMÉTRIQUES ---
  function addBox(w, h, d, x, y, z, mat, parent = exteriorGroup, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (opts.uvRepeatX && geo.attributes.uv) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, uv.getX(i) * opts.uvRepeatX);
      }
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }

  function addCyl(rt, rb, h, seg, x, y, z, mat, parent = exteriorGroup, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }

  function addPediment(span, height, depth, x, y, z, rotY, mat, parent = exteriorGroup) {
    const s = new THREE.Shape();
    s.moveTo(-span * 0.5, 0);
    s.lineTo(span * 0.5, 0);
    s.lineTo(0, height);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    geo.translate(0, 0, -depth * 0.5);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Quadrige monumental sculpté de Georges Récipon (4 chevaux cabrés + char antique + aurige ailé doré !)
  function addQuadrige(qx, qy, qz, facingYaw) {
    const qg = new THREE.Group();
    qg.position.set(qx, qy, qz);
    qg.rotation.y = facingYaw;
    exteriorGroup.add(qg);

    // Grand piédestal Beaux-Arts à volutes
    addBox(10.8, 3.8, 12.2, 0, 1.9, 0, matStoneLight, qg);
    addBox(11.6, 0.75, 13.0, 0, 4.0, 0, matStoneWarm, qg);
    addBox(8.6, 1.1, 10.2, 0, 4.85, 0, matVerdigrisBronze, qg);

    // 4 chevaux de bronze cabrés côte à côte en éventail dynamique (orientés vers +Z local)
    [-2.55, -0.85, 0.85, 2.55].forEach((hx, idx) => {
      const rearPitch = idx === 1 || idx === 2 ? -0.34 : -0.22;
      const spreadYaw = hx * 0.08;
      // Corps & croupe
      addBox(0.95, 1.45, 3.4, hx, 6.7 + (idx % 2) * 0.25, 2.0, matVerdigrisBronze, qg, {
        rotX: rearPitch,
        rotY: spreadYaw,
      });
      // Encolure & tête fière
      addCyl(0.32, 0.48, 1.9, 7, hx + Math.sin(spreadYaw) * 0.4, 8.35 + (idx % 2) * 0.2, 3.35, matVerdigrisBronze, qg, {
        rotX: 0.42,
      });
      addBox(0.55, 0.65, 1.15, hx + Math.sin(spreadYaw) * 0.55, 9.2 + (idx % 2) * 0.2, 4.05, matVerdigrisBronze, qg, {
        rotX: 0.28,
        rotY: spreadYaw,
      });
      // Sabots avant levés
      addCyl(0.14, 0.18, 2.2, 6, hx - 0.25, 6.2, 3.55, matVerdigrisBronze, qg, { rotX: -0.75 });
      addCyl(0.14, 0.18, 2.2, 6, hx + 0.25, 6.0, 3.45, matVerdigrisBronze, qg, { rotX: -0.62 });
      // Pattes arrière en appui
      addCyl(0.16, 0.20, 2.1, 6, hx - 0.24, 5.7, 0.75, matVerdigrisBronze, qg, { rotX: 0.24 });
      addCyl(0.16, 0.20, 2.1, 6, hx + 0.24, 5.7, 0.75, matVerdigrisBronze, qg, { rotX: 0.24 });
      // Crinière & harnais dorés
      addBox(0.18, 0.45, 1.6, hx, 8.5, 3.1, matGold, qg, { rotX: 0.42, cast: false });
    });

    // Char antique en bronze et or à deux roues sculptées
    addBox(3.6, 2.1, 2.8, 0, 6.9, -2.0, matVerdigrisBronze, qg);
    addBox(3.8, 0.35, 3.0, 0, 8.0, -2.0, matGold, qg);
    [-2.05, 2.05].forEach((wx) => {
      addCyl(1.45, 1.45, 0.28, 12, wx, 6.3, -2.1, matGold, qg, { rotZ: Math.PI * 0.5 });
    });

    // Aurige allégorique triomphant debout sur le char (torse bronze + grandes ailes & palme d'or !)
    addCyl(0.45, 0.72, 2.8, 8, 0, 9.3, -2.1, matVerdigrisBronze, qg);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7), matGold);
    head.position.set(0, 11.1, -2.1);
    qg.add(head);
    // Grandes ailes déployées dorées
    [-1, 1].forEach((s) => {
      addBox(2.4, 2.8, 0.22, s * 1.35, 10.6, -2.6, matGold, qg, { rotY: s * -0.35, rotZ: s * 0.28 });
    });
    // Branche d'olivier / couronne levée vers le ciel
    addCyl(0.08, 0.10, 2.6, 6, 0.55, 11.9, -1.6, matGold, qg, { rotZ: -0.25 });
  }

  // ==========================================================================
  // 3. FAÇADE MONUMENTALE EST (AVENUE WINSTON-CHURCHILL, lx = +54 .. +84, 236 m !)
  // ==========================================================================

  // A. Grand Porche Triomphal Central (lz ∈ [-24, +24], lx = +66..+85) — PASSAGE CENTRAL OUVERT VERS LA NEF !
  {
    const px = 77.0;
    // Massifs encadrant les 3 grandes arcades d'entrée (laisse la travée centrale |lz| < 5.2 m libre pour entrer à pied !)
    [-18.5, -8.2, 8.2, 18.5].forEach((pz) => {
      addBox(12.5, 21.5, 5.4, px, 10.75, pz, matStoneLight, exteriorGroup);
      // Paires de colonnes colossales corinthiennes adossées en avant-corps (lx = +84.2)
      [-1.55, 1.55].forEach((oz) => {
        addCyl(0.68, 0.80, 15.2, 12, px + 6.9, 9.2, pz + oz, matStoneLight, exteriorGroup);
        addBox(2.1, 1.25, 2.1, px + 6.9, 1.2, pz + oz, matStoneWarm, exteriorGroup); // Socle
        addBox(2.1, 1.05, 2.1, px + 6.9, 17.2, pz + oz, matGold, exteriorGroup, { cast: false }); // Chapiteau doré
      });
    });
    // Arcades supérieures & linteau colossal au-dessus des 3 porches (y = 14.5 .. 23.2)
    addBox(14.5, 6.2, 46.5, px, 19.6, 0, matStoneLight, exteriorGroup);
    addBox(15.6, 1.35, 48.2, px + 0.5, 23.1, 0, matStoneWarm, exteriorGroup); // Grande corniche
    // Attique monumental sculpté + Fronton triomphal + Cartouche doré "RÉPUBLIQUE FRANÇAISE"
    addBox(11.5, 4.4, 34.0, px + 1.0, 25.8, 0, matStoneLight, exteriorGroup);
    addBox(1.2, 2.2, 18.0, px + 7.0, 25.8, 0, matGold, exteriorGroup, { cast: false });
    addPediment(36.0, 6.2, 6.5, px + 4.8, 27.6, 0, Math.PI * 0.5, matStoneLight, exteriorGroup);
    // Couronnement allégorique doré au sommet du fronton central
    addCyl(0.6, 1.2, 3.8, 8, px + 5.2, 35.2, 0, matGold, exteriorGroup);
    [-11.5, 11.5].forEach((tz) => {
      addCyl(0.45, 0.85, 3.2, 8, px + 5.2, 29.5, tz, matVerdigrisBronze, exteriorGroup);
    });
    // Grilles monumentales en fer forgé & or des deux porches latéraux
    [-13.4, 13.4].forEach((gz) => {
      addBox(0.35, 11.5, 5.2, px + 4.5, 6.2, gz, matDarkIron, exteriorGroup, { cast: false });
      addBox(0.42, 0.45, 5.2, px + 4.5, 11.8, gz, matGold, exteriorGroup, { cast: false });
    });
    // Grand escalier monumental d'accès depuis l'Esplanade Winston-Churchill (lx = +84 .. +93)
    for (let st = 0; st < 5; st++) {
      addBox(1.85, 0.24, 44.0 + st * 1.4, 84.5 + st * 1.75, 1.05 - st * 0.20, 0, matStoneLight, exteriorGroup, { cast: false });
    }
  }

  // B. Doubles Colonnades Ioniques Monumentales Nord & Sud (lz = -92..-24 et +24..+92) + FRISE MOSAÏQUE POLYCHROME !
  [-1, 1].forEach((side) => {
    const cz = side * 58.5;
    // Mur de fond du péristyle (reculé de 6 m derrière les colonnes -> profond jeu d'ombres Beaux-Arts !)
    addBox(14.0, 20.4, 68.0, 65.5, 10.2, cz, matFacade, exteriorGroup, { uvRepeatX: 3.5 });
    // Soubassement continu en pierre à bossages
    addBox(10.5, 3.2, 68.0, 77.5, 1.6, cz, matStoneWarm, exteriorGroup);
    // GRANDE FRISE EN MOSAÏQUE POLYCHROME & OR (y = 14.0 .. 17.6 m, visible derrière la colonnade !)
    addBox(0.35, 3.6, 66.0, 72.7, 15.8, cz, matMosaicFrieze, exteriorGroup, { uvRepeatX: 3.0, cast: false });
    // Entablement continu & corniche à denticules au-dessus des colonnes
    addBox(10.5, 3.6, 68.5, 77.5, 19.6, cz, matStoneLight, exteriorGroup);
    addBox(11.4, 1.1, 69.5, 77.8, 21.8, cz, matStoneWarm, exteriorGroup);
    // Balustrade supérieure sur la corniche
    addBox(1.2, 1.9, 68.0, 82.4, 23.2, cz, matStoneLight, exteriorGroup);
    // Toiture ardoise en retrait sur la galerie Est
    addBox(14.5, 3.2, 68.0, 66.0, 22.4, cz, matSlate, exteriorGroup);

    // 18 Colonnes Ioniques cannelées par aile (36 au total sur la grande façade Est !)
    for (let k = 0; k < 18; k++) {
      const colZ = side * (26.2 + k * 3.8);
      addCyl(0.56, 0.66, 13.8, 10, 81.2, 10.2, colZ, matStoneLight, exteriorGroup);
      addBox(1.65, 0.65, 1.65, 81.2, 3.45, colZ, matStoneWarm, exteriorGroup, { cast: false });
      addBox(1.75, 0.72, 1.75, 81.2, 17.45, colZ, matStoneLight, exteriorGroup, { cast: false });
    }
  });

  // C. Deux Pavillons d'Angle Monumentaux Nord-Est & Sud-Est (lz = ±106, lx = +74) + 2 QUADRIGES DE RÉCIPON !
  [-1, 1].forEach((side) => {
    const pz = side * 105.5;
    addBox(24.0, 23.2, 26.0, 72.5, 11.6, pz, matFacade, exteriorGroup, { uvRepeatX: 1.5 });
    addBox(25.2, 1.3, 27.2, 72.5, 23.6, pz, matStoneLight, exteriorGroup);
    // Avant-corps à colonnes jumelées sur les 2 faces d'angle (Est & Nord/Sud)
    [-5.5, 5.5].forEach((off) => {
      addCyl(0.62, 0.72, 14.5, 10, 84.6, 10.6, pz + off, matStoneLight, exteriorGroup);
      addCyl(0.62, 0.72, 14.5, 10, 72.5 + off, 10.6, pz + side * 13.1, matStoneLight, exteriorGroup);
    });
    // Frontons d'angle
    addPediment(19.0, 4.4, 2.5, 84.2, 23.8, pz, Math.PI * 0.5, matStoneLight, exteriorGroup);
    addPediment(19.0, 4.4, 2.5, 72.5, 23.8, pz + side * 12.6, 0, matStoneLight, exteriorGroup);
    // Quadrige monumental en bronze vert-de-gris & or cabré vers l'extérieur !
    // Sud-Est (+1) : L'Harmonie triomphant de la Discorde ; Nord-Est (-1) : L'Immortalité devançant le Temps
    addQuadrige(78.0, 24.2, pz + side * 3.5, side > 0 ? 0.65 : Math.PI - 0.65);
  });

  // ==========================================================================
  // 4. AILES NORD, SUD, OUEST & GALERIES NATIONALES ENCADRANT LA GRANDE NEF
  // ==========================================================================

  // Façades Nord (Galeries Nationales / Eisenhower, lz = -111) & Sud (Cours la Reine, lz = +111)
  [-1, 1].forEach((side) => {
    const fz = side * 110.0;
    addBox(102.0, 20.6, 16.0, 10.0, 10.3, fz, matFacade, exteriorGroup, { uvRepeatX: 5.0 });
    addBox(103.5, 1.2, 17.2, 10.0, 21.1, fz, matStoneLight, exteriorGroup);
    addBox(100.0, 3.6, 14.0, 10.0, 23.4, fz, matSlate, exteriorGroup);
    // Pavillon central de façade (entrée Galeries Nationales au Nord, façade Cours la Reine au Sud)
    addBox(30.0, 22.8, 19.0, 8.0, 11.4, fz, matStoneLight, exteriorGroup);
    addPediment(24.0, 4.6, 3.0, 8.0, 23.0, fz + side * 9.2, 0, matStoneLight, exteriorGroup);
    for (let cx = -10; cx <= 10; cx += 4) {
      addCyl(0.55, 0.64, 14.0, 10, 8.0 + cx, 10.2, fz + side * 9.8, matStoneLight, exteriorGroup);
    }
    // Pavillons d'angle Ouest de la Nef (lx = -38, lz = ±105)
    addBox(22.0, 22.5, 24.0, -37.0, 11.25, side * 104.5, matFacade, exteriorGroup, { uvRepeatX: 1.5 });
    addBox(20.5, 4.8, 22.5, -37.0, 24.8, side * 104.5, matSlate, exteriorGroup);
  });

  // Ailes Ouest de la Nef (entre la Nef et le Salon d'Honneur / Palais de la Découverte, lx = -38)
  [-1, 1].forEach((side) => {
    addBox(16.0, 20.4, 62.0, -37.0, 10.2, side * 62.0, matFacade, exteriorGroup, { uvRepeatX: 3.0 });
    addBox(14.5, 3.4, 60.0, -37.0, 22.1, side * 62.0, matSlate, exteriorGroup);
  });

  // ==========================================================================
  // 5. LA GRANDE VERRIÈRE CRUCIFORME & COUPOLE (13 500 m², ACIER VERT RÉSÉDA, 45 m !)
  // ==========================================================================
  {
    const NAVE_CX = 8.0; // Centre exact de la Grande Nef (lx ∈ [-28, +56])
    const V_Y = 20.2;    // Naissance de la grande voûte en berceau
    const V_R = 23.5;    // Rayon de la nef (47 m de portée libre -> culminant à 43,7 m !)
    const NAVE_LEN = 186.0;

    // A. Grande voûte vitrée longitudinale Nord–Sud (2 demi-cylindres de part et d'autre de la coupole centrale)
    [-58.5, 58.5].forEach((vz) => {
      const bGeo = scaleGeoUV(new THREE.CylinderGeometry(V_R, V_R, 69.0, 28, 1, true, 0, Math.PI), 4.0, 4.3);
      bGeo.rotateZ(Math.PI * 0.5);
      bGeo.rotateY(Math.PI * 0.5);
      const mesh = new THREE.Mesh(bGeo, matVerriereGlass);
      mesh.position.set(NAVE_CX, V_Y, vz);
      mesh.scale.set(1.0, 0.72, 1.0); // Profil elliptique gracieux du vrai Grand Palais (culmine à ~37 m)
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.userData.noMerge = true;
      exteriorGroup.add(mesh);
    });

    // B. Voûtes vitrées transversales Est & Ouest (arrêtées net au bord de la croisée centrale — zéro débordement interne !)
    [
      { tx: -25.5, len: 22.0, capX: -36.5 },
      { tx: 50.75, len: 40.5, capX: 70.8 },
    ].forEach(({ tx, len, capX }) => {
      const tGeo = scaleGeoUV(new THREE.CylinderGeometry(20.5, 20.5, len, 24, 1, true, 0, Math.PI), 3.5, len / 16.0);
      tGeo.rotateZ(Math.PI * 0.5);
      const tMesh = new THREE.Mesh(tGeo, matVerriereGlass);
      tMesh.position.set(tx, V_Y, 0);
      tMesh.scale.set(1.0, 0.78, 1.0);
      tMesh.castShadow = false;
      tMesh.userData.noMerge = true;
      exteriorGroup.add(tMesh);

      // Fermes cintrées vert réséda & 4 pannes longitudinales strictement dans la portée du transept
      const xStart = tx - len * 0.45;
      const xEnd = tx + len * 0.45;
      for (let rx = xStart; rx <= xEnd + 0.1; rx += 7.5) {
        const trRib = new THREE.Mesh(new THREE.TorusGeometry(20.55, 0.30, 6, 22, Math.PI), matResedaSteel);
        trRib.position.set(rx, V_Y, 0);
        trRib.rotation.y = Math.PI * 0.5;
        trRib.scale.set(1.0, 0.78, 1.0);
        exteriorGroup.add(trRib);
      }
      [-15.5, -8.5, 8.5, 15.5].forEach((oz) => {
        const py = V_Y + 20.5 * 0.78 * Math.sqrt(Math.max(0.05, 1 - (oz / 20.5) ** 2));
        addBox(len, 0.38, 0.38, tx, py, oz, matResedaSteel, exteriorGroup, { cast: false });
      });

      // Tympan vitré demi-circulaire fermant proprement l'extrémité du transept
      const capGeo = scaleGeoUV(new THREE.CircleGeometry(20.4, 24, 0, Math.PI), 2.6, 1.3);
      const capMesh = new THREE.Mesh(capGeo, matVerriereGlass);
      capMesh.position.set(capX, V_Y, 0);
      capMesh.rotation.y = Math.PI * 0.5;
      capMesh.scale.set(1.0, 0.78, 1.0);
      capMesh.userData.noMerge = true;
      exteriorGroup.add(capMesh);
    });

    // B2. Toitures zinc/ardoise fermant hermétiquement les 4 bas-côtés entre la Nef vitrée et les façades pierre !
    [-61.25, 61.25].forEach((sz) => {
      // Bas-côté Est (entre Nef lx=31.0 et Colonnade Est lx=60.0)
      addBox(30.0, 0.9, 83.5, 45.5, V_Y - 0.15, sz, matSlate, exteriorGroup, { cast: false });
      addBox(30.4, 0.45, 84.0, 45.5, V_Y + 0.35, sz, matStoneLight, exteriorGroup, { cast: false });
      // Bas-côté Ouest (entre Aile Ouest lx=-31.0 et Nef lx=-15.0)
      addBox(16.8, 0.9, 83.5, -22.8, V_Y - 0.15, sz, matSlate, exteriorGroup, { cast: false });
      addBox(17.2, 0.45, 84.0, -22.8, V_Y + 0.35, sz, matStoneLight, exteriorGroup, { cast: false });
    });
    // 4 raccords d'angle de toiture autour de la croisée centrale (zéro jour visible)
    [
      [36.5, -22.5, 13.0, 9.0],
      [36.5, 22.5, 13.0, 9.0],
      [-18.8, -22.5, 10.5, 9.0],
      [-18.8, 22.5, 10.5, 9.0],
    ].forEach(([cx, cz, cw, cd]) => {
      addBox(cw, 0.9, cd, cx, V_Y - 0.15, cz, matSlate, exteriorGroup, { cast: false });
    });

    // C. Demi-coupoles vitrées aux 2 extrémités Nord & Sud de la Nef (lz = ±93) + nervures radiales & anneaux
    [-1, 1].forEach((side) => {
      const apseGeo = scaleGeoUV(new THREE.SphereGeometry(V_R, 24, 12, 0, Math.PI, 0, Math.PI * 0.5), 4.0, 2.0);
      const apse = new THREE.Mesh(apseGeo, matVerriereGlass);
      apse.position.set(NAVE_CX, V_Y, side * 93.0);
      apse.rotation.y = side > 0 ? 0 : Math.PI;
      apse.scale.set(1.0, 0.72, 0.65);
      apse.castShadow = false;
      apse.userData.noMerge = true;
      exteriorGroup.add(apse);

      // 7 nervures radiales + 2 anneaux courbes en acier vert réséda sur chaque abside vitrée
      for (let k = 1; k <= 7; k++) {
        const ang = (k / 8) * Math.PI + (side > 0 ? 0 : Math.PI);
        const aRib = new THREE.Mesh(new THREE.TorusGeometry(V_R + 0.1, 0.24, 6, 16, Math.PI * 0.5), matResedaSteel);
        aRib.position.set(NAVE_CX, V_Y, side * 93.0);
        aRib.rotation.y = ang;
        aRib.scale.set(1.0, 0.72, 0.65);
        exteriorGroup.add(aRib);
      }
      [0.35, 0.68].forEach((frac) => {
        const rr = V_R * Math.cos(frac * Math.PI * 0.5);
        const ry = V_Y + V_R * 0.72 * Math.sin(frac * Math.PI * 0.5);
        const aRing = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.24, 6, 20, Math.PI), matResedaSteel);
        aRing.rotation.x = Math.PI * 0.5;
        aRing.rotation.z = side > 0 ? 0 : Math.PI;
        aRing.position.set(NAVE_CX, ry, side * 93.0);
        aRing.scale.set(1.0, 0.65, 1.0);
        exteriorGroup.add(aRing);
      });
    });

    // D. GRANDE COUPOLE CENTRALE DE LA CROISÉE (lx = +8, lz = 0, culminant à 45,5 m !)
    {
      // Tambour métallique ajouré vert réséda + anneau vitré + 24 meneaux verticaux
      const drumGeo = scaleGeoUV(new THREE.CylinderGeometry(23.8, 25.0, 4.8, 28, 1, true), 9.5, 0.35);
      const drum = new THREE.Mesh(drumGeo, matVerriereGlass);
      drum.position.set(NAVE_CX, V_Y + 13.8, 0);
      drum.userData.noMerge = true;
      exteriorGroup.add(drum);
      for (let m = 0; m < 24; m++) {
        const ang = (m / 24) * Math.PI * 2;
        addBox(0.32, 4.9, 0.42, NAVE_CX + Math.cos(ang) * 24.45, V_Y + 13.8, Math.sin(ang) * 24.45, matResedaSteel, exteriorGroup, { rotY: -ang, cast: false });
      }

      // Calotte vitrée monumentale bombée culminant à y = 44,5 m
      const domeGeo = scaleGeoUV(new THREE.SphereGeometry(23.8, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), 9.4, 2.0);
      const dome = new THREE.Mesh(domeGeo, matVerriereGlass);
      dome.position.set(NAVE_CX, V_Y + 15.6, 0);
      dome.scale.set(1.0, 0.44, 1.0);
      dome.userData.noMerge = true;
      exteriorGroup.add(dome);

      // 24 grands arcs méridiens en acier VERT RÉSÉDA sculptant la coupole
      for (let k = 0; k < 24; k++) {
        const ang = (k / 24) * Math.PI * 2;
        const tube = k % 3 === 0 ? 0.34 : 0.22;
        const ribGeo = new THREE.TorusGeometry(23.92, tube, 6, 18, Math.PI * 0.5);
        const rib = new THREE.Mesh(ribGeo, matResedaSteel);
        rib.position.set(NAVE_CX, V_Y + 15.6, 0);
        rib.rotation.y = ang;
        rib.scale.set(1.0, 0.44, 1.0);
        exteriorGroup.add(rib);
      }

      // Anneaux structurels horizontaux vert réséda plaqués mathématiquement sur l'ellipsoïde exacte du dôme !
      [
        { ry: V_Y + 11.5, rRad: 25.1, tube: 0.48 },
        { ry: V_Y + 15.65, rRad: 23.95, tube: 0.44 },
      ].forEach(({ ry, rRad, tube }) => {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rRad, tube, 8, 36), matResedaSteel);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(NAVE_CX, ry, 0);
        exteriorGroup.add(ring);
      });
      [0.32, 0.64, 0.96, 1.28].forEach((phi) => {
        const domeR = 23.92;
        const rRad = domeR * Math.sin(phi);
        const ry = V_Y + 15.6 + domeR * 0.44 * Math.cos(phi);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(rRad, 0.26, 8, 36), matResedaSteel);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.set(NAVE_CX, ry, 0);
        exteriorGroup.add(ring);
      });

      // Lanterneau Art nouveau doré & flèche sommitale (y = 44,5 .. 50 m)
      addCyl(3.8, 5.2, 3.6, 12, NAVE_CX, V_Y + 25.8, 0, matResedaSteel, exteriorGroup);
      addCyl(2.2, 3.8, 2.4, 12, NAVE_CX, V_Y + 28.4, 0, matGold, exteriorGroup);
      addCyl(0.16, 0.24, 9.5, 8, NAVE_CX, V_Y + 33.8, 0, matGold, exteriorGroup); // Mât du drapeau
    }

    // E. FERMES PRINCIPALES (11,5 m) & ARCS SECONDAIRES (5,75 m) VERT RÉSÉDA DE LA NEF
    const archRibGeo = new THREE.TorusGeometry(V_R, 0.42, 6, 28, Math.PI);
    const subArchRibGeo = new THREE.TorusGeometry(V_R + 0.05, 0.22, 5, 24, Math.PI);
    for (let rz = -92; rz <= 92; rz += 5.75) {
      if (Math.abs(rz) < 22) continue;
      const isMain = Math.abs(Math.round(rz / 5.75)) % 2 === 0;
      const arch = new THREE.Mesh(isMain ? archRibGeo : subArchRibGeo, matResedaSteel);
      arch.position.set(NAVE_CX, V_Y, rz);
      arch.scale.set(1.0, 0.72, 1.0);
      exteriorGroup.add(arch);
    }
    // 4 grands arcs transversaux encadrant la croisée centrale
    [-22.5, 22.5].forEach((rz) => {
      const majorArch = new THREE.Mesh(new THREE.TorusGeometry(V_R, 0.65, 8, 28, Math.PI), matResedaSteel);
      majorArch.position.set(NAVE_CX, V_Y, rz);
      majorArch.scale.set(1.0, 0.78, 1.0);
      exteriorGroup.add(majorArch);
    });

    // Crête faîtière dorée & 6 pannes longitudinales en acier vert réséda épousant le profil elliptique
    [-58.5, 58.5].forEach((vz) => {
      addBox(0.95, 1.4, 69.0, NAVE_CX, V_Y + V_R * 0.72 + 0.5, vz, matGold, exteriorGroup, { cast: false });
      [-19.8, -14.2, -7.6, 7.6, 14.2, 19.8].forEach((ox) => {
        const py = V_Y + V_R * 0.72 * Math.sqrt(Math.max(0.05, 1 - (ox / V_R) ** 2));
        addBox(0.42, 0.42, 69.0, NAVE_CX + ox, py, vz, matResedaSteel, exteriorGroup, { cast: false });
      });
    });

    // 4 Pignons vitrés en demi-cercle sur les extrémités des transepts & nefs
    [-37.0, 56.0].forEach((tx) => {
      const trArch = new THREE.Mesh(new THREE.TorusGeometry(20.5, 0.55, 6, 24, Math.PI), matResedaSteel);
      trArch.position.set(tx, V_Y, 0);
      trArch.rotation.y = Math.PI * 0.5;
      trArch.scale.set(1.0, 0.78, 1.0);
      exteriorGroup.add(trArch);
    });
  }

  // Drapeau tricolore français animé flottant au sommet de la coupole (animGroup)
  const flagGroup = new THREE.Group();
  flagGroup.position.set(8.0, 56.8, 0);
  animGroup.add(flagGroup);
  const matFlagBlue = new THREE.MeshStandardMaterial({ color: 0x003299, roughness: 0.7, side: THREE.DoubleSide });
  const matFlagWhite = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.7, side: THREE.DoubleSide });
  const matFlagRed = new THREE.MeshStandardMaterial({ color: 0xd92632, roughness: 0.7, side: THREE.DoubleSide });
  [
    [1.1, matFlagBlue],
    [3.1, matFlagWhite],
    [5.1, matFlagRed],
  ].forEach(([fx, fm]) => {
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 3.4), fm);
    seg.position.set(fx, 0, 0);
    flagGroup.add(seg);
  });

  // ==========================================================================
  // 6. PALAIS DE LA DÉCOUVERTE (AILE OUEST, AVENUE FRANKLIN-D.-ROOSEVELT) & SALON D'HONNEUR
  // ==========================================================================
  {
    // Aile centrale de liaison — Salon d'Honneur (lx ∈ [-74, -44], lz ∈ [-42, +42])
    addBox(30.0, 21.0, 84.0, -59.0, 10.5, 0, matFacade, exteriorGroup, { uvRepeatX: 4.0 });
    addBox(28.5, 4.0, 82.0, -59.0, 23.0, 0, matSlate, exteriorGroup);

    // Grand Palais d'Antin — Palais de la Découverte (lx ∈ [-122, -74], lz ∈ [-78, +68], calé sur WAY 188108997 !)
    addBox(46.0, 19.6, 144.0, -98.0, 9.8, -5.0, matFacade, exteriorGroup, { uvRepeatX: 6.5 });
    addBox(47.2, 1.15, 145.5, -98.0, 20.1, -5.0, matStoneLight, exteriorGroup);
    addBox(44.0, 3.8, 142.0, -98.0, 22.5, -5.0, matSlate, exteriorGroup);

    // Rotonde elliptique d'Antin & Coupole vitrée nervurée du Palais de la Découverte (lx = -98, lz = -5, y = 24..36 m)
    addCyl(18.5, 19.5, 5.2, 24, -98.0, 22.8, -5.0, matStoneLight, exteriorGroup);
    const antinDomeGeo = scaleGeoUV(new THREE.SphereGeometry(18.2, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), 7.5, 1.6);
    const antinDome = new THREE.Mesh(antinDomeGeo, matAntinDomeGlass);
    antinDome.position.set(-98.0, 25.2, -5.0);
    antinDome.scale.set(1.0, 0.52, 1.15);
    antinDome.userData.noMerge = true;
    exteriorGroup.add(antinDome);
    // 16 nervures métalliques méridiennes vert réséda + 3 anneaux structurels sur la coupole d'Antin !
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2;
      const aRib = new THREE.Mesh(new THREE.TorusGeometry(18.35, 0.24, 6, 16, Math.PI * 0.5), matResedaSteel);
      aRib.position.set(-98.0, 25.2, -5.0);
      aRib.rotation.y = ang;
      aRib.scale.set(1.0, 0.52, 1.15);
      exteriorGroup.add(aRib);
    }
    [
      { y: 25.3, r: 18.45, tube: 0.42 },
      { y: 29.8, r: 15.8, tube: 0.26 },
      { y: 33.4, r: 9.2, tube: 0.24 },
    ].forEach(({ y, r, tube }) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 28), matResedaSteel);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(-98.0, y, -5.0);
      ring.scale.set(1.0, 1.15, 1.0);
      exteriorGroup.add(ring);
    });
    addCyl(2.4, 3.2, 2.2, 12, -98.0, 34.8, -5.0, matResedaSteel, exteriorGroup);
    addCyl(1.1, 2.2, 2.4, 12, -98.0, 36.8, -5.0, matGold, exteriorGroup);

    // Portique monumental Ouest du Palais de la Découverte face à l'Avenue Franklin-D.-Roosevelt (lx = -122)
    addBox(8.0, 21.8, 34.0, -121.0, 10.9, -5.0, matStoneLight, exteriorGroup);
    addPediment(30.0, 5.4, 3.2, -124.8, 22.0, -5.0, Math.PI * 0.5, matStoneLight, exteriorGroup);
    for (let pz = -17; pz <= 7; pz += 4.8) {
      addCyl(0.56, 0.66, 14.2, 10, -124.6, 9.8, pz, matStoneLight, exteriorGroup);
    }
    // Marches d'accès côté Franklin-D.-Roosevelt
    for (let s = 0; s < 4; s++) {
      addBox(1.6, 0.22, 28.0 + s * 1.4, -126.2 - s * 1.5, 0.8 - s * 0.18, -5.0, matStoneLight, exteriorGroup, { cast: false });
    }
  }

  // ==========================================================================
  // 7. INTÉRIEUR VISITABLE HAUTE FIDÉLITÉ (LOD === 0)
  //    LA GRANDE NEF (190 m × 46 m), GALERIES VERT RÉSÉDA & GRAND ESCALIER D'HONNEUR
  // ==========================================================================
  {
    const NAVE_CX = 8.0;
    // A. Sol monumental de la Grande Nef (calcaire clair restauré 2024)
    addBox(94.0, 0.24, 198.0, 12.0, 0.12, 0, matNaveFloor, interiorGroup, { cast: false });

    // B. Piliers métalliques jumelés vert réséda & Balcons-Galeries Art nouveau périphériques (y = 8,6 m !)
    [-1, 1].forEach((side) => {
      const bx = NAVE_CX + side * 23.2;
      // Balcon filant Nord & Sud de chaque côté de la Nef (interrompu au transept central |lz| < 21)
      [-60.5, 60.5].forEach((bz) => {
        // Dalle de balcon en pierre & acier
        addBox(6.8, 0.55, 76.0, bx + side * 2.8, 8.6, bz, matStoneLight, interiorGroup, { cast: false });
        // Poutre rive en acier vert réséda & garde-corps Art nouveau à liseré doré
        addBox(0.32, 0.85, 76.0, bx - side * 0.55, 8.65, bz, matResedaSteel, interiorGroup, { cast: false });
        addBox(0.18, 1.15, 76.0, bx - side * 0.55, 9.55, bz, matResedaSteel, interiorGroup, { cast: false });
        addBox(0.24, 0.14, 76.0, bx - side * 0.55, 10.18, bz, matGold, interiorGroup, { cast: false });
      });

      // Colonnes jumelées en fonte vert réséda portant les grands arcs (de y = 0,2 à y = 20,2 m !)
      for (let pz = -92; pz <= 92; pz += 11.5) {
        if (Math.abs(pz) < 22) continue;
        addCyl(0.42, 0.52, 20.0, 8, bx, 10.2, pz, matResedaSteel, interiorGroup, { cast: false });
        addBox(1.5, 1.8, 1.5, bx, 1.1, pz, matStoneWarm, interiorGroup, { cast: false }); // Socle pierre
        addBox(1.3, 0.45, 1.3, bx, 8.6, pz, matGold, interiorGroup, { cast: false });     // Bague dorée balcon
      }
    });

    // 4 Massifs piliers cruciformes de la Grande Croisée sous la Coupole (45 m de haut !)
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const px = NAVE_CX + sx * 22.8;
      const pz = sz * 22.8;
      addBox(3.4, 3.2, 3.4, px, 1.7, pz, matStoneLight, interiorGroup, { cast: false });
      addCyl(0.85, 1.05, 21.5, 10, px, 12.6, pz, matResedaSteel, interiorGroup, { cast: false });
      addBox(2.4, 0.65, 2.4, px, 20.4, pz, matGold, interiorGroup, { cast: false });
    });

    // C. LE GRAND ESCALIER D'HONNEUR ART NOUVEAU (Charles Girault / Louvet — côté Ouest de la Nef, lx = -24, lz = 0 !)
    {
      const ex = -19.5;
      // Grande volée centrale ascendante (marches marbre clair vers -X, y = 0,2 -> 4,6 m)
      for (let s = 0; s < 16; s++) {
        addBox(0.65, 0.28, 9.6, ex - s * 0.55, 0.34 + s * 0.27, 0, matMarble, interiorGroup, { cast: false });
      }
      // Tapis cérémoniel rouge bordeaux au centre des marches
      addBox(8.8, 0.08, 4.6, ex - 4.1, 2.55, 0, matVelvetRed, interiorGroup, { rotZ: -0.455, cast: false });
      // Rampes Art nouveau vert réséda & or encadrant la volée centrale
      [-4.95, 4.95].forEach((rz) => {
        addBox(9.2, 1.05, 0.26, ex - 4.1, 3.05, rz, matResedaSteel, interiorGroup, { rotZ: -0.455, cast: false });
        addBox(9.3, 0.16, 0.32, ex - 4.1, 3.60, rz, matGold, interiorGroup, { rotZ: -0.455, cast: false });
        // Grands lampadaires torchères Art nouveau en pied d'escalier
        addBox(1.1, 1.4, 1.1, ex + 0.8, 0.85, rz, matStoneLight, interiorGroup, { cast: false });
        addCyl(0.14, 0.24, 3.2, 8, ex + 0.8, 3.1, rz, matResedaSteel, interiorGroup, { cast: false });
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), matLampGlow);
        orb.position.set(ex + 0.8, 4.9, rz);
        interiorGroup.add(orb);
      });

      // Grand Palier intermédiaire en marbre & fond monumental du Salon d'Honneur (lx = -28..-34, y = 4,6 m)
      addBox(6.8, 4.6, 17.6, -31.0, 2.35, 0, matStoneLight, interiorGroup, { cast: false });
      addBox(7.0, 0.32, 18.0, -31.0, 4.72, 0, matMarble, interiorGroup, { cast: false });
      // Balustrade arrière de sécurité sur les retours du palier
      [-8.6, 8.6].forEach((bz) => {
        addBox(0.9, 1.25, 0.9, -27.9, 5.45, bz, matStoneLight, interiorGroup, { cast: false });
        addBox(0.95, 0.22, 0.95, -27.9, 6.15, bz, matGold, interiorGroup, { cast: false });
      });

      // Mur d'honneur sculpté du palier : pilastres corinthiens, corniche dorée & frise mosaïque au ratio exact 4:1 !
      addBox(1.6, 13.5, 19.0, -34.4, 11.2, 0, matStoneLight, interiorGroup, { cast: false });
      addBox(2.2, 0.85, 19.8, -34.2, 17.9, 0, matStoneWarm, interiorGroup, { cast: false });
      addBox(2.3, 0.40, 19.6, -34.1, 16.9, 0, matGold, interiorGroup, { cast: false });
      [-7.6, -3.8, 3.8, 7.6].forEach((pz) => {
        addCyl(0.38, 0.46, 11.4, 10, -33.4, 10.6, pz, matMarble, interiorGroup, { cast: false });
        addBox(1.1, 0.55, 1.1, -33.4, 16.5, pz, matGold, interiorGroup, { cast: false });
      });
      // Grande frise horizontale en mosaïque dorée (12,4 m × 3,1 m = ratio 4:1 exact, zéro étirement !)
      addBox(0.35, 3.1, 12.4, -33.45, 12.4, 0, matMosaicFrieze, interiorGroup, { cast: false });
      addBox(0.45, 0.26, 12.8, -33.42, 14.05, 0, matGold, interiorGroup, { cast: false });
      addBox(0.45, 0.26, 12.8, -33.42, 10.75, 0, matGold, interiorGroup, { cast: false });
      // Grande porte cintrée d'apparat sous la frise ouvrant sur le Salon d'Honneur
      addBox(0.40, 5.4, 5.2, -33.45, 7.55, 0, matDarkIron, interiorGroup, { cast: false });
      addBox(0.50, 0.28, 5.6, -33.40, 10.30, 0, matGold, interiorGroup, { cast: false });

      // Deux volées latérales symétriques montant vers le Balcon d'Honneur (lz = ±8,4 -> ±18,2, y = 4,7 -> 8,7 m)
      const upperPitch = Math.atan2(3.92, 9.8); // Pente géométrique exacte (0,380 rad)
      [-1, 1].forEach((side) => {
        for (let s = 0; s < 14; s++) {
          addBox(5.4, 0.30, 0.74, -31.0, 4.82 + s * 0.28, side * (8.4 + s * 0.70), matMarble, interiorGroup, { cast: false });
        }
        // Limon massif incliné sous chaque volée (supprime tout effet d'escalier flottant !)
        addBox(5.2, 1.05, 10.6, -31.0, 6.22, side * 13.3, matStoneLight, interiorGroup, { rotX: side * -upperPitch, cast: false });
        // Balustrades Art nouveau vert réséda & mains courantes dorées parfaitement calées sur la pente
        addBox(0.26, 1.15, 10.6, -28.2, 7.45, side * 13.3, matResedaSteel, interiorGroup, { rotX: side * -upperPitch, cast: false });
        addBox(0.34, 0.18, 10.8, -28.2, 8.06, side * 13.3, matGold, interiorGroup, { rotX: side * -upperPitch, cast: false });
        // Balcon d'arrivée soudé directement aux balcons périphériques de la Nef (lz = ±18 .. ±30, y = 8,6 m)
        addBox(12.5, 0.65, 12.6, -28.0, 8.6, side * 24.0, matStoneLight, interiorGroup, { cast: false });
        addBox(0.24, 1.15, 12.6, -21.9, 9.55, side * 24.0, matResedaSteel, interiorGroup, { cast: false });
        addBox(0.30, 0.16, 12.6, -21.9, 10.18, side * 24.0, matGold, interiorGroup, { cast: false });
      });
    }

    // D. Scénographie centrale d'exposition dans la Grande Nef (hommage Monumenta / JO 2024 & Arts Décoratifs)
    {
      // Estrade circulaire centrale en marbre sous la Grande Coupole (lx = +8, lz = 0)
      addCyl(11.5, 12.2, 0.42, 32, NAVE_CX, 0.38, 0, matMarble, interiorGroup, { cast: false });
      addCyl(11.6, 11.6, 0.12, 32, NAVE_CX, 0.62, 0, matGold, interiorGroup, { cast: false });
      // Arche sculpturale dorée contemporaine (clin d'œil aux grandes installations Monumenta de la Nef !)
      const monArch = new THREE.Mesh(new THREE.TorusGeometry(7.2, 0.45, 10, 28, Math.PI), matGold);
      monArch.position.set(NAVE_CX, 0.6, 0);
      interiorGroup.add(monArch);
      const monArch2 = new THREE.Mesh(new THREE.TorusGeometry(5.0, 0.32, 10, 24, Math.PI), matResedaSteel);
      monArch2.position.set(NAVE_CX, 0.6, 0);
      monArch2.rotation.y = Math.PI * 0.5;
      interiorGroup.add(monArch2);

      // Allées de socles d'exposition & bancs de musée le long de l'axe Nord–Sud de la Nef
      [-52, -32, 32, 52].forEach((sz) => {
        [-11.5, 11.5].forEach((ox) => {
          addBox(2.2, 1.35, 2.2, NAVE_CX + ox, 0.85, sz, matStoneLight, interiorGroup, { cast: false });
          addCyl(0.45, 0.62, 2.2, 10, NAVE_CX + ox, 2.6, sz, matMarble, interiorGroup, { cast: false });
        });
      });
    }
  }

  // ==========================================================================
  // 8. ESPLANADE WINSTON-CHURCHILL, JARDINS & CANDÉLABRES BELLE ÉPOQUE
  // ==========================================================================

  // Grand parvis dallé encadrant le Grand Palais (strictement à l'intérieur des 4 rues OSM !)
  addBox(152.0, 0.20, 242.0, 28.0, 0.04, 0, matParvis, envGroup, { cast: false });
  addBox(64.0, 0.20, 154.0, -96.0, 0.04, -5.0, matParvis, envGroup, { cast: false });

  // Parterres verts paysagers aux abords Nord, Sud & Square Jean-Perrin (sans déborder sur les chaussées !)
  [
    [100.0, -70.0, 14.0, 74.0],
    [100.0, 70.0, 14.0, 74.0],
    [-64.0, -76.0, 28.0, 44.0],
    [-64.0, 72.0, 28.0, 48.0],
  ].forEach(([gx, gz, gw, gd]) => {
    addBox(gw, 0.16, gd, gx, 0.14, gz, matLawn, envGroup, { cast: false });
    addBox(gw + 0.8, 0.45, 0.7, gx, 0.34, gz - gd * 0.5, matHedge, envGroup, { cast: false });
    addBox(gw + 0.8, 0.45, 0.7, gx, 0.34, gz + gd * 0.5, matHedge, envGroup, { cast: false });
  });

  // 28 Candélabres Belle Époque à globes dorés (Esplanade Winston-Churchill + Franklin-D.-Roosevelt + Nef, 2 InstancedMesh)
  const lampCoords = [];
  for (let lz = -104; lz <= 104; lz += 26) {
    lampCoords.push([95.5, lz]);
    if (Math.abs(lz) <= 68) {
      lampCoords.push([-129.5, lz - 4]);
    }
  }
  [-48, -12, 24, 60].forEach((lx) => {
    lampCoords.push([lx, -121.0], [lx, 121.0]);
  });

  const lampPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.20, 4.5, 7), matResedaSteel, lampCoords.length);
  const lampGlobeInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 8, 6), matLampGlow, lampCoords.length);
  const dummy = new THREE.Object3D();
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 2.35, lz);
    dummy.updateMatrix();
    lampPoleInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, 4.82, lz);
    dummy.updateMatrix();
    lampGlobeInst.setMatrixAt(i, dummy.matrix);
  });
  lampPoleInst.instanceMatrix.needsUpdate = true;
  lampGlobeInst.instanceMatrix.needsUpdate = true;
  lampPoleInst.userData.noMerge = true;
  lampGlobeInst.userData.noMerge = true;
  envGroup.add(lampPoleInst, lampGlobeInst);

  // Arbres d'ornement autour du Square Jean-Perrin & Cours la Reine (2 InstancedMesh)
  const treeCoords = [
    [-64, -88], [-64, -64], [-54, -76], [-74, -76],
    [-64, 58], [-64, 84], [-54, 72], [-74, 72],
    [100, -96], [100, -44], [100, 44], [100, 96],
  ];
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x4f3e2e, roughness: 0.92 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x477138, roughness: 0.86 });
  const trunksInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.38, 4.6, 6), matTrunk, treeCoords.length);
  const crownsInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.2, 1), matLeaf, treeCoords.length);
  treeCoords.forEach(([tx, tz], i) => {
    const sc = 0.88 + ((i * 19) % 7) * 0.06;
    dummy.position.set(tx, 2.3 * sc, tz);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(tx, 6.2 * sc, tz);
    dummy.scale.set(sc * 1.15, sc * 0.9, sc * 1.1);
    dummy.updateMatrix();
    crownsInst.setMatrixAt(i, dummy.matrix);
  });
  trunksInst.instanceMatrix.needsUpdate = true;
  crownsInst.instanceMatrix.needsUpdate = true;
  trunksInst.userData.noMerge = true;
  crownsInst.userData.noMerge = true;
  envGroup.add(trunksInst, crownsInst);

  // --- LUMIÈRES INTÉRIEURES & PROJECTEURS NOCTURNES (3 lumières optimisées FPS en LOD 0 / nuit) ---
  const interiorLights = [];
  const lightSpecs = [
    { pos: [8, 24, 0], color: 0xffe0a4, base: 46, night: 145, dist: 120 },     // Cœur lumineux sous la Coupole 45 m
    { pos: [-26, 11, 0], color: 0xffe4b2, base: 30, night: 82, dist: 62 },     // Grand Escalier d'Honneur
    { pos: [88, 18, 0], color: 0xffd488, base: 0, night: 95, dist: 90 },       // Projecteur nocturne Péristyle Est
  ];
  lightSpecs.forEach((sp) => {
    const pt = new THREE.PointLight(sp.color, sp.base, sp.dist, 1.35);
    pt.position.set(...sp.pos);
    pt.castShadow = false;
    animGroup.add(pt);
    interiorLights.push({ light: pt, base: sp.base, night: sp.night });
  });

  // Fusion haute performance par matériau (~24 Draw Calls pour TOUT le Grand Palais !)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(interiorGroup);
  mergeStaticGroupByMaterial(envGroup);

  // ==========================================================================
  // 9. COLLIDERS & SOL VISITABLE EN MODE PIÉTON (FPS)
  // ==========================================================================
  const colliders = [];
  const circleColliders = [];

  function addWallCircles(x1, z1, x2, z2, r = 2.0) {
    const len = Math.hypot(x2 - x1, z2 - z1) || 1;
    const steps = Math.max(1, Math.ceil(len / (r * 1.45)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wp = grandPalaisLocalToWorld(
        THREE.MathUtils.lerp(x1, x2, t),
        0,
        THREE.MathUtils.lerp(z1, z2, t)
      );
      circleColliders.push({ x: wp.x, z: wp.z, r });
    }
  }

  // Murs Nord & Sud de la Grande Nef
  addWallCircles(-36, -104, 68, -104, 3.0);
  addWallCircles(-36, 104, 68, 104, 3.0);
  // Murs Est (laissant la travée centrale |lz| < 6 m grande ouverte pour entrer depuis Winston-Churchill !)
  addWallCircles(68, -104, 68, -7, 3.0);
  addWallCircles(68, 7, 68, 104, 3.0);
  // Murs Ouest (encadrant le Grand Escalier d'Honneur)
  addWallCircles(-35, -104, -35, -18, 3.0);
  addWallCircles(-35, 18, -35, 104, 3.0);
  // Palais de la Découverte (enveloppe extérieure)
  addWallCircles(-120, -76, -120, 66, 3.5);
  addWallCircles(-120, -76, -74, -76, 3.5);
  addWallCircles(-120, 66, -74, 66, 3.5);

  function getFloorHeightAt(wx, wz) {
    const { lx, lz } = worldToGrandPalaisLocal(wx, wz);
    // Grand Escalier d'Honneur (volée centrale lx ∈ [-28, -19.5], |lz| < 5.5)
    if (lx >= -28.5 && lx <= -19.0 && Math.abs(lz) < 5.2) {
      const t = THREE.MathUtils.clamp((-19.0 - lx) / 9.2, 0, 1);
      return 0.24 + t * 4.55;
    }
    // Palier intermédiaire du Grand Escalier d'Honneur
    if (lx >= -34.0 && lx < -28.0 && Math.abs(lz) <= 8.2) {
      return 4.82;
    }
    // Deux volées hautes du Grand Escalier d'Honneur (montée 4.82 -> 8.85 m)
    if (lx >= -34.0 && lx < -28.0 && Math.abs(lz) > 8.2 && Math.abs(lz) <= 18.5) {
      const t = THREE.MathUtils.clamp((Math.abs(lz) - 8.2) / 10.0, 0, 1);
      return 4.82 + t * 4.05;
    }
    // Balcons périphériques supérieurs
    if (lx >= -34.5 && lx <= -27.0 && Math.abs(lz) > 18.5 && Math.abs(lz) <= 30.0) {
      return 8.88;
    }
    // Estrade centrale sous la Coupole
    if (Math.hypot(lx - 8.0, lz) < 11.8) {
      return 0.62;
    }
    // Sol de la Grande Nef
    if (lx >= -36 && lx <= 70 && Math.abs(lz) <= 104) {
      return 0.24;
    }
    // Escaliers du grand porche Est (lx ∈ [84, 93], |lz| < 23)
    if (lx >= 84 && lx <= 93 && Math.abs(lz) < 23) {
      const t = THREE.MathUtils.clamp((93 - lx) / 9.0, 0, 1);
      return 0.14 + t * 0.92;
    }
    return 0.14;
  }

  // ==========================================================================
  // 10. VISITE GUIDÉE AUDIO 360° & 7 POINTS D'INTÉRÊT DU GRAND PALAIS
  // ==========================================================================
  const introChapter = {
    id: 'grand-palais-intro-360',
    title: 'Histoire du Grand Palais — Tour 360°',
    era: '1897 – 1900 • Exposition universelle de Paris',
    location: 'Survol panoramique • Avenue Winston-Churchill, 8e arr.',
    history:
      "Bâti en trois ans à peine par quatre architectes — Henri Deglane, Albert Louvet, Albert Thomas et Charles Girault — pour l'Exposition universelle de 1900, le Grand Palais fut érigé « par la République à la gloire de l'art français » sur l'emplacement de l'ancien Palais de l'Industrie.",
    anecdote:
      "Chef-d'œuvre de synthèse entre académisme Beaux-Arts et prouesse industrielle, sa nef de verre et d'acier vert réséda de 13 500 m² a mobilisé 8 500 tonnes d'acier — plus que la Tour Eiffel ! Entièrement restauré pour les Jeux olympiques de Paris 2024, il retrouve toute sa splendeur originelle.",
    voiceover:
      "Bienvenue au Grand Palais des Champs-Élysées, joyau absolu de l'Exposition universelle de 1900. " +
      "Long de 240 mètres face au Petit Palais et dans l'axe royal du Pont Alexandre-III et des Invalides, il associe une majestueuse façade classique en pierre de taille à la plus grande nef vitrée d'Europe. " +
      "Entièrement restauré pour les Jeux olympiques de Paris 2024, découvrons ensemble ses sept chefs-d'œuvre extérieurs et intérieurs.",
  };

  function makePoi(spec) {
    return {
      ...spec,
      markerPos: grandPalaisLocalToWorld(...spec.localMarker),
      cameraPos: grandPalaisLocalToWorld(...spec.localCam),
      target: grandPalaisLocalToWorld(...spec.localTarget),
      fpsPos: grandPalaisLocalToWorld(...spec.localFps),
    };
  }

  const pois = [
    makePoi({
      id: 'gp-facade-churchill',
      index: 1,
      shortTitle: 'Façade & Péristyle Est',
      title: 'La Grande Façade & le Péristyle Winston-Churchill',
      era: '1897 – 1900 • Henri Deglane (Beaux-Arts)',
      location: 'Façade Est • Avenue Winston-Churchill',
      localMarker: [86, 22, 0],
      localCam: [158, 34, 62],
      localTarget: [76, 15, 0],
      localFps: [106, 1.85, 0],
      history:
        "Déployée sur 240 mètres le long de l'Avenue Winston-Churchill face au Petit Palais, la façade principale conçue par Henri Deglane s'articule autour d'un triple porche triomphal à colonnes corinthiennes jumelées et de deux colonnades ioniques monumentales.",
      anecdote:
        "Le Grand Palais forme avec le Petit Palais et le Pont Alexandre-III l'un des ensembles urbains les plus spectaculaires de Paris, ouvrant une perspective magistrale des Champs-Élysées jusqu'au Dôme doré des Invalides.",
    }),
    makePoi({
      id: 'gp-quadriges',
      index: 2,
      shortTitle: 'Les Quadriges de Récipon',
      title: 'Les Quadriges de Bronze de Georges Récipon',
      era: '1900 • Sculpture monumentale cuivre repoussé & bronze',
      location: 'Angles Nord-Est & Sud-Est • Sommet des pavillons',
      localMarker: [78, 36, 109],
      localCam: [118, 42, 142],
      localTarget: [78, 30, 108],
      localFps: [98, 1.85, 108],
      history:
        "Côté Seine, « L'Harmonie triomphant de la Discorde » ; côté Champs-Élysées, « L'Immortalité devançant le Temps ». Sculptés par Georges Récipon, ces deux chars antiques tirés par quatre chevaux cabrés s'élancent dans le vide au sommet des angles du palais.",
      anecdote:
        "Haut de près de 10 mètres et pesant chacun plus de 12 tonnes, les deux quadriges ont été exécutés en cuivre repoussé sur armature de fer afin de ne pas surcharger les corniches — leur patine vert-de-gris et or dialogue directement avec la verrière.",
    }),
    makePoi({
      id: 'gp-verriere',
      index: 3,
      shortTitle: 'La Grande Verrière (45 m)',
      title: 'La Grande Verrière & la Coupole Vert Réséda',
      era: '1898 – 1900 • 8 500 tonnes d’acier & 13 500 m² de verre',
      location: 'Toiture monumentale • Croisée de la Nef',
      localMarker: [8, 48, 0],
      localCam: [132, 86, -118],
      localTarget: [8, 28, 0],
      localFps: [8, 1.9, 44],
      history:
        "Véritable cathédrale de lumière industrielle cachée derrière les façades classiques, la Grande Verrière couvre 13 500 m² d'un seul tenant sans aucun pilier intermédiaire, culminant à 45 mètres sous sa coupole centrale couronnée du drapeau tricolore.",
      anecdote:
        "Lors de la grande restauration de 2001-2005 puis de 2021-2024, des sondages microscopiques ont retrouvé sa couleur d'origine de 1900 : le célèbre « vert réséda », une teinte gris-vert lumineuse qui s'efface délicatement devant le ciel de Paris.",
    }),
    makePoi({
      id: 'gp-nef',
      index: 4,
      shortTitle: 'La Grande Nef (Intérieur)',
      title: 'La Grande Nef : Cathédrale de Fer & de Lumière',
      era: '1900 & Restauration 2024 • 200 m de long',
      location: 'Intérieur • Rez-de-chaussée de la Nef',
      localMarker: [8, 14, 0],
      localCam: [8, 12.5, 68],
      localTarget: [8, 11.5, -24],
      localFps: [8, 1.9, 52],
      history:
        "Avec ses 200 mètres de long, 45 mètres de hauteur sous coupole et ses balcons périphériques en acier riveté Art nouveau, la Grande Nef a accueilli les salons de l'Automobile et de l'Aviation, les installations Monumenta, Art Basel Paris et les finales olympiques d'escrime et de taekwondo 2024.",
      anecdote:
        "Pendant la Première Guerre mondiale, cette nef grandiose fut transformée en hôpital militaire puis en centre de rééducation pour les soldats blessés, avant de devenir un atelier de sculpture géant !",
    }),
    makePoi({
      id: 'gp-escalier-honneur',
      index: 5,
      shortTitle: 'Grand Escalier d’Honneur',
      title: 'Le Grand Escalier d’Honneur Art Nouveau',
      era: '1900 • Albert Louvet & Charles Girault',
      location: 'Intérieur • Croisée Ouest de la Nef',
      localMarker: [-26, 9, 0],
      localCam: [2, 6.8, 12],
      localTarget: [-28, 5.2, 0],
      localFps: [-8, 1.9, 0],
      history:
        "Faisant face à l'entrée Winston-Churchill, le Grand Escalier d'Honneur marie la majesté du marbre clair aux courbes organiques de l'Art nouveau en acier vert réséda et bronze doré, distribuant les galeries hautes et le Salon d'Honneur.",
      anecdote:
        "C'est au sommet de cet escalier monumental que les escrimeurs et taekwondoïstes des Jeux olympiques de Paris 2024 faisaient leur entrée théâtrale sous les acclamations de 8 000 spectateurs !",
    }),
    makePoi({
      id: 'gp-frise-mosaique',
      index: 6,
      shortTitle: 'Colonnade & Frise Mosaïque',
      title: 'La Colonnade Ionique & la Frise en Mosaïque d’Or',
      era: '1900 • Édouard Fournier & Joseph Blanc',
      location: 'Péristyle Est • Galerie couverte',
      localMarker: [76, 16, -58],
      localCam: [108, 17, -58],
      localTarget: [72, 14, -58],
      localFps: [94, 1.85, -58],
      history:
        "En retrait derrière les 36 colonnes ioniques monumentales de la façade Est se déroule sur 75 mètres la plus longue frise en mosaïque polychrome de Paris, célébrant les grandes civilisations artistiques de l'Égypte antique à l'art moderne.",
      anecdote:
        "Composée de millions de tesselles de grès cérame émaillé et d'émaux de Venise à la feuille d'or, la frise capte les rayons rasants du soleil levant et illumine tout le péristyle d'éclats dorés.",
    }),
    makePoi({
      id: 'gp-palais-decouverte',
      index: 7,
      shortTitle: 'Palais de la Découverte',
      title: 'L’Aile Ouest : Le Palais de la Découverte (Palais d’Antin)',
      era: '1900 / 1937 • Albert Thomas & Jean Perrin',
      location: 'Façade Ouest • Avenue Franklin-D.-Roosevelt',
      localMarker: [-102, 26, -5],
      localCam: [-194, 48, 54],
      localTarget: [-102, 16, -5],
      localFps: [-136, 1.85, -5],
      history:
        "Édifiée par Albert Thomas le long de l'Avenue Franklin-D.-Roosevelt, l'aile Ouest — appelée Palais d'Antin — fut confiée en 1937 au prix Nobel de physique Jean Perrin pour fonder le célèbre Palais de la Découverte et son planétarium sous la rotonde vitrée.",
      anecdote:
        "Son plan légèrement décroché épouse exactement l'angle oblique de l'Avenue du Général-Eisenhower, donnant au Grand Palais sa célèbre silhouette en « H / T » visible depuis le ciel parisien.",
    }),
  ];

  // --- ANIMATION & LOD DYNAMIQUE ---
  let currentLod = 0;
  let flagTime = 0;

  function setLodLevel(level) {
    if (level === currentLod) return;
    currentLod = level;
    interiorGroup.visible = level === 0;
    envGroup.visible = level <= 1;
    animGroup.visible = level === 0;
  }

  function update(dt, nightFactor, glassGlow, isActiveMonument) {
    // Drapeau tricolore ondulant doucement au sommet de la Grande Coupole
    flagTime += dt * 2.4;
    flagGroup.rotation.y = Math.sin(flagTime) * 0.16;

    // Illumination nocturne strictement pilotée par nightFactor : 0 le jour (verre bleu-argenté pur),
    // rayonnement doré chaleureux derrière le fin quadrillage vert réséda au coucher de soleil & de nuit !
    const nightGlow = THREE.MathUtils.smoothstep(nightFactor, 0.15, 0.85);
    matVerriereGlass.emissiveIntensity = nightGlow * 0.65;
    matAntinDomeGlass.emissiveIntensity = nightGlow * 0.55;
    matMosaicFrieze.emissiveIntensity = 0.16 + nightFactor * 0.28;
    matLampGlow.emissiveIntensity = 0.30 + nightFactor * 2.6;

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
      minX: GRAND_PALAIS_WORLD_POS.x - 190,
      maxX: GRAND_PALAIS_WORLD_POS.x + 190,
      minZ: GRAND_PALAIS_WORLD_POS.z - 190,
      maxZ: GRAND_PALAIS_WORLD_POS.z + 190,
    },
    getFloorHeightAt,
    fpsSpawnPos: grandPalaisLocalToWorld(106, 1.85, 0),
    fpsSpawnTarget: grandPalaisLocalToWorld(8, 14, 0),
    setLodLevel,
    update,
  };
}
