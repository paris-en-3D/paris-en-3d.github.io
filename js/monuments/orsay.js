import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #11 : LE MUSÉE D'ORSAY (ÉCHELLE RÉELLE 1:1)
 * Ancienne Gare d'Orsay — Victor Laloux (1898–1900) / Gae Aulenti (1986)
 * Calé 1:1 sur OpenStreetMap (WAY 63178753 : 188 m × 77 m, rot -24,1°).
 *
 * Contenu haute fidélité (~26 draw calls après fusion par matériau) :
 *  - Façade monumentale Beaux-Arts sur la Seine : 7 grandes baies cintrées vitrées,
 *    pilastres corinthiens jumelés, médaillons ferroviaires, balustrade & statues de toit
 *  - 2 Pavillons d'angle coiffés de combles mansardés ardoise-zinc, crêtes dorées
 *    & les 2 grandes horloges monumentales (6,4 m) aux aiguilles animées
 *  - Grande Verrière métallique en berceau (128 m × 38 m, 13 fermes cintrées,
 *    lanterneau faîtier & pignons vitrés en éventail) au-dessus d'une nef réellement creuse
 *  - Façade Sud Rue de Lille (ancien Hôtel du Palais d'Orsay) & Marquise 1900 Ouest
 *  - Parvis Bellechasse : les 6 allégories des Continents, Rhinocéros, Cheval & Éléphant
 *  - Intérieurs visitables :
 *      • La Grande Nef (138 m × 38 m × 33 m), galeries en pierre de Gae Aulenti,
 *        Allée Centrale des Sculptures, grand emmarchement Est & Grande Horloge dorée (7,4 m)
 *      • Le 5e étage — Galerie des Impressionnistes & Salle de l'Horloge translucide ouvrant
 *        sur la Seine, avec 4 VRAIES TOILES DOMAINE PUBLIC (Van Gogh ×2, Renoir, Monet)
 *  - 7 Points d'intérêt guidés + survol intro 360° + illumination nocturne dorée
 * ============================================================================
 */

// Calage exact 1:1 OpenStreetMap (WAY 63178753 'Musée d'Orsay')
export const ORSAY_WORLD_POS = new THREE.Vector3(-1351.4, 0, 387.1);
export const ORSAY_ROT_Y = -0.4203; // -24.1° : axe +X vers Pont Royal / Louvre, -Z face à la Seine
const COS_O = Math.cos(ORSAY_ROT_Y);
const SIN_O = Math.sin(ORSAY_ROT_Y);

export function orsayLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    ORSAY_WORLD_POS.x + lx * COS_O + lz * SIN_O,
    ORSAY_WORLD_POS.y + ly,
    ORSAY_WORLD_POS.z - lx * SIN_O + lz * COS_O
  );
}

export function worldToOrsayLocal(wx, wz) {
  const dx = wx - ORSAY_WORLD_POS.x;
  const dz = wz - ORSAY_WORLD_POS.z;
  return {
    lx: dx * COS_O - dz * SIN_O,
    lz: dx * SIN_O + dz * COS_O,
  };
}

// --- TEXTURES PROCÉDURALES ---

function createOrsayLimestoneTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e4d5ba';
  ctx.fillRect(0, 0, w, h);

  const rowH = 32;
  const colW = 64;
  for (let row = 0; row < h / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= w / colW; col++) {
      const x = col * colW + off;
      const y = row * rowH;
      const v = ((row * 19 + col * 29) & 15) - 7;
      ctx.fillStyle = `rgb(${227 + v}, ${212 + v}, ${184 + v})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }
  ctx.strokeStyle = 'rgba(130, 110, 82, 0.25)';
  ctx.lineWidth = 1.5;
  for (let y = 0; y <= h; y += rowH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createOrsayHotelFacadeTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e2d2b5';
  ctx.fillRect(0, 0, w, h);

  // Bandeaux horizontaux Beaux-Arts
  ctx.fillStyle = '#cbb795';
  [120, 245, 370, 488].forEach((y) => ctx.fillRect(0, y, w, 10));

  // Baies classiques à frontons & balcons
  const cols = 4;
  const cellW = w / cols;
  const rows = [32, 152, 276, 396];
  rows.forEach((ry, rIdx) => {
    const winH = rIdx === 3 ? 78 : 74;
    for (let i = 0; i < cols; i++) {
      const wx = i * cellW + 30;
      const ww = cellW - 60;
      // Encadrement pierre
      ctx.fillStyle = '#f0e4cc';
      ctx.fillRect(wx - 6, ry - 6, ww + 12, winH + 12);
      // Vitrage sombre chaleureux
      const g = ctx.createLinearGradient(0, ry, 0, ry + winH);
      g.addColorStop(0, '#36434f');
      g.addColorStop(1, '#586772');
      ctx.fillStyle = g;
      ctx.fillRect(wx, ry, ww, winH);
      // Croisillons
      ctx.strokeStyle = '#d8ccb6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, ry);
      ctx.lineTo(wx + ww * 0.5, ry + winH);
      ctx.moveTo(wx, ry + winH * 0.45);
      ctx.lineTo(wx + ww, ry + winH * 0.45);
      ctx.stroke();
      // Garde-corps fer forgé
      ctx.fillStyle = '#2b2d30';
      ctx.fillRect(wx - 2, ry + winH - 14, ww + 4, 14);
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createOrsayVaultGlassTexture() {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#d2e2ec');
  g.addColorStop(0.5, '#b6cedc');
  g.addColorStop(1, '#9ab6c8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Petits bois & pannes métalliques 1900
  ctx.strokeStyle = 'rgba(56, 66, 74, 0.58)';
  ctx.lineWidth = 4;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.lineWidth = 2.5;
  for (let y = 0; y <= h; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOrsayTravertineTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ddd0b7';
  ctx.fillRect(0, 0, w, h);
  const step = 64;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      const v = ((x * 7 + y * 13) & 15) - 7;
      ctx.fillStyle = `rgb(${220 + v}, ${205 + v}, ${178 + v})`;
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
    }
  }
  ctx.strokeStyle = 'rgba(130, 112, 85, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= w; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createOrsayParvisTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d3cbbd';
  ctx.fillRect(0, 0, w, h);
  const s = 48;
  for (let y = 0; y < h; y += s) {
    for (let x = 0; x < w; x += s) {
      const v = ((x * 5 + y * 11) & 15) - 7;
      ctx.fillStyle = `rgb(${210 + v}, ${202 + v}, ${188 + v})`;
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Cadran monumental d'Orsay :
 *  - translucent = false : cadran émail crème & or (horloge de la Nef + pavillon Est)
 *  - translucent = true  : vitrail-horloge translucide du 5e étage ouvrant sur la Seine !
 */
function createOrsayClockFaceTexture(translucent = false) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.46;

  ctx.clearRect(0, 0, size, size);

  if (translucent) {
    // Verre opalin clair légèrement translucide permettant de voir Paris dehors !
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgba(232, 242, 250, 0.28)');
    g.addColorStop(0.76, 'rgba(222, 236, 246, 0.34)');
    g.addColorStop(1, 'rgba(180, 165, 130, 0.72)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#fffdf4');
    g.addColorStop(0.78, '#f5ebd1');
    g.addColorStop(1, '#d8c290');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Anneaux dorés / bronze
  ctx.strokeStyle = translucent ? '#2a241c' : '#c69a34';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = translucent ? '#3d3324' : '#8a6922';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.66, 0, Math.PI * 2);
  ctx.stroke();

  // Structure radiale 12 rayons pour la grande verrière-horloge translucide
  if (translucent) {
    ctx.strokeStyle = 'rgba(42, 36, 28, 0.78)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r * 0.16), cy + Math.sin(a) * (r * 0.16));
      ctx.lineTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.stroke();
    }
  }

  // Minuterie 60 crans
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
    const major = i % 5 === 0;
    const r0 = major ? r * 0.84 : r * 0.89;
    const r1 = r * 0.94;
    ctx.strokeStyle = translucent ? '#1e1b18' : '#262119';
    ctx.lineWidth = major ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Chiffres romains monumentaux I à XII
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = translucent ? '#181512' : '#1b1712';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    const tr = r * 0.75;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillText(romans[i], 0, 0);
    ctx.restore();
  }

  // Rosace centrale dorée
  ctx.fillStyle = translucent ? '#2a241c' : '#d2a43a';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const museumTexLoader = new THREE.TextureLoader();

function createMuseumPhotoMaterial(url) {
  const tex = museumTexLoader.load(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.42,
    metalness: 0.04,
    emissive: new THREE.Color(0xfff5e4),
    emissiveMap: tex,
    emissiveIntensity: 0.16,
  });
}

/**
 * Construit une arche / voûte en berceau extrudée PROPREMENT le long de l'axe X
 * (aucune rotation Euler composée !).
 */
function createBarrelVaultAlongX(spanZ, riseY, lengthX, thickness, segments = 28) {
  const rx = spanZ * 0.5;
  const ry = riseY;
  const shape = new THREE.Shape();
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI;
    const px = Math.cos(t) * rx;
    const py = Math.sin(t) * ry;
    if (i === 0) shape.moveTo(px, py);
    else shape.lineTo(px, py);
  }
  const rxIn = Math.max(0.2, rx - thickness);
  const ryIn = Math.max(0.2, ry - thickness);
  for (let i = segments; i >= 0; i--) {
    const t = (i / segments) * Math.PI;
    shape.lineTo(Math.cos(t) * rxIn, Math.sin(t) * ryIn);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: lengthX,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // ExtrudeGeometry extrude le long de +Z, profil dans XY -> rotation +90° autour de Y :
  //  - ancien X (span) -> -Z (span le long de Z !)
  //  - ancien Z (depth lengthX) -> +X (extrudé le long de X !)
  geo.rotateY(Math.PI * 0.5);
  geo.translate(-lengthX * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Façade pierres percée d'un arc en plein cintre (spandrel + piédroits) dans le plan XY,
 * épaisseur `depthZ`, prête à être posée le long de la Seine (-Z).
 */
function createArchedWallBayGeo(bayW, wallH, archHalfW, archSpringY, depthZ) {
  const hw = bayW * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(-archHalfW, 0);
  shape.lineTo(-archHalfW, archSpringY);
  shape.absarc(0, archSpringY, archHalfW, Math.PI, 0, true);
  shape.lineTo(archHalfW, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, wallH);
  shape.lineTo(-hw, wallH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: false,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Mur percé d'une baie circulaire (pour encadrer la grande horloge translucide du 5e étage !).
 */
function createCircularWindowWallGeo(wallW, wallH, holeR, holeCy, depthZ) {
  const hw = wallW * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, wallH);
  shape.lineTo(-hw, wallH);
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, holeCy, holeR, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: depthZ,
    bevelEnabled: false,
    curveSegments: 28,
  });
  geo.translate(0, 0, -depthZ * 0.5);
  geo.computeVertexNormals();
  return geo;
}

export function buildOrsayMonument(scene) {
  const root = new THREE.Group();
  root.name = 'MuseeOrsayRoot';
  root.position.copy(ORSAY_WORLD_POS);
  root.rotation.y = ORSAY_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'OrsayExterior';
  root.add(exteriorGroup);

  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'OrsayInterior';
  root.add(interiorGroup);

  const envGroup = new THREE.Group();
  envGroup.name = 'OrsayParvisEnv';
  root.add(envGroup);

  const animGroup = new THREE.Group();
  animGroup.name = 'OrsayAnim';
  root.add(animGroup);

  const colliders = [];
  const circleColliders = [];
  const interiorLights = [];

  function registerLocalBoxCollider(cx, cz, hx, hz) {
    const c = orsayLocalToWorld(cx, 0, cz);
    const rx = Math.abs(hx * COS_O) + Math.abs(hz * SIN_O);
    const rz = Math.abs(hx * SIN_O) + Math.abs(hz * COS_O);
    colliders.push({ minX: c.x - rx, maxX: c.x + rx, minZ: c.z - rz, maxZ: c.z + rz });
  }

  // --- MATÉRIAUX ---
  const matLimestone = new THREE.MeshStandardMaterial({
    map: createOrsayLimestoneTexture(),
    color: 0xf4ead8,
    roughness: 0.78,
    metalness: 0.03,
  });
  const matLimestoneTrim = new THREE.MeshStandardMaterial({
    color: 0xe6d6b8,
    roughness: 0.72,
    metalness: 0.04,
  });
  const matHotelFacade = new THREE.MeshStandardMaterial({
    map: createOrsayHotelFacadeTexture(),
    color: 0xf4ead8,
    roughness: 0.76,
    metalness: 0.04,
  });
  const matMansardSlate = new THREE.MeshStandardMaterial({
    color: 0x3b444f,
    roughness: 0.56,
    metalness: 0.34,
  });
  const matIronDark = new THREE.MeshStandardMaterial({
    color: 0x2c333a,
    roughness: 0.45,
    metalness: 0.62,
  });
  const matIronCream = new THREE.MeshStandardMaterial({
    color: 0xd8cbb2,
    roughness: 0.55,
    metalness: 0.25,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xdca936,
    roughness: 0.24,
    metalness: 0.86,
    emissive: 0x4e3508,
    emissiveIntensity: 0.14,
  });
  const matBronze = new THREE.MeshStandardMaterial({
    color: 0x7b6647,
    roughness: 0.34,
    metalness: 0.62,
    emissive: 0x241b10,
    emissiveIntensity: 0.16,
  });
  const matBronzeVerdigris = new THREE.MeshStandardMaterial({
    color: 0x5c6e5c,
    roughness: 0.40,
    metalness: 0.54,
    emissive: 0x121c14,
    emissiveIntensity: 0.12,
  });
  const matIvory = new THREE.MeshStandardMaterial({
    color: 0xf2e6cc,
    roughness: 0.32,
    metalness: 0.06,
  });
  const matBenchLeather = new THREE.MeshStandardMaterial({
    color: 0x4b3526,
    roughness: 0.54,
    metalness: 0.08,
  });
  const matMarble = new THREE.MeshStandardMaterial({
    color: 0xf7f2e8,
    roughness: 0.28,
    metalness: 0.04,
    emissive: 0x241e16,
    emissiveIntensity: 0.08,
  });
  const matVaultGlass = new THREE.MeshStandardMaterial({
    map: createOrsayVaultGlassTexture(),
    color: 0xcbe0ee,
    roughness: 0.16,
    metalness: 0.24,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    emissive: 0xffd592,
    emissiveIntensity: 0.08,
  });
  const matArchGlass = new THREE.MeshStandardMaterial({
    color: 0xa2c1d6,
    roughness: 0.14,
    metalness: 0.30,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    emissive: 0xffd188,
    emissiveIntensity: 0.10,
  });
  const matGableGlass = new THREE.MeshStandardMaterial({
    color: 0xe6f2fa,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide,
    emissive: 0xfff0d2,
    emissiveIntensity: 0.36,
  });
  const matTravertine = new THREE.MeshStandardMaterial({
    map: createOrsayTravertineTexture(),
    color: 0xf2e8d6,
    roughness: 0.44,
    metalness: 0.06,
  });
  const matGalleryWall = new THREE.MeshStandardMaterial({
    color: 0xf3f0e8,
    roughness: 0.86,
    metalness: 0.02,
  });
  const matGalleryParquet = new THREE.MeshStandardMaterial({
    color: 0xb78f5c,
    roughness: 0.48,
    metalness: 0.06,
  });
  const matParvis = new THREE.MeshStandardMaterial({
    map: createOrsayParvisTexture(),
    color: 0xe6dfd2,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matClockOpaque = new THREE.MeshStandardMaterial({
    map: createOrsayClockFaceTexture(false),
    roughness: 0.32,
    metalness: 0.12,
    emissive: 0xffe4ad,
    emissiveIntensity: 0.22,
  });
  const matClockTranslucent = new THREE.MeshStandardMaterial({
    map: createOrsayClockFaceTexture(true),
    roughness: 0.22,
    metalness: 0.10,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    emissive: 0xffe2a8,
    emissiveIntensity: 0.16,
  });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: 0xffd382,
    emissiveIntensity: 0.45,
    roughness: 0.2,
  });

  // 4 VRAIES TOILES DOMAINE PUBLIC DU MUSÉE D'ORSAY (5e étage Galerie des Impressionnistes)
  const matNuitEtoilee = createMuseumPhotoMaterial('./photos/orsay/vangogh-nuit-rhone.webp');
  const matMoulinGalette = createMuseumPhotoMaterial('./photos/orsay/renoir-moulin-galette.webp');
  const matCoquelicots = createMuseumPhotoMaterial('./photos/orsay/monet-coquelicots.webp');
  const matManetDejeuner = createMuseumPhotoMaterial('./photos/orsay/manet-dejeuner.webp');

  // Helpers géométrie
  function addBox(w, h, d, x, y, z, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.recv !== false;
    if (opts.noMerge) m.userData.noMerge = true;
    (opts.parent || exteriorGroup).add(m);
    return m;
  }

  function addCyl(rt, rb, h, seg, x, y, z, mat, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    if (opts.rx) m.rotation.x = opts.rx;
    if (opts.ry) m.rotation.y = opts.ry;
    if (opts.rz) m.rotation.z = opts.rz;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.recv !== false;
    (opts.parent || exteriorGroup).add(m);
    return m;
  }

  // Dimensions générales (emprise exacte dans WAY 63178753 : 176 m × 71 m)
  const HALF_X = 88.0; // X ∈ [-88, +88] (West Parvis -> East Pont Royal)
  const HALF_Z = 35.5; // Z ∈ [-35.5, +35.5] (-Z = Seine, +Z = Rue de Lille)
  const NAVE_HALF_X = 63.0; // Grande Nef creuse X ∈ [-63, +63]
  const NAVE_HALF_Z = 19.0; // Largeur Nef Z ∈ [-19, +19]
  const EAVE_Y = 20.6; // Corniche Beaux-Arts de la façade Seine

  // ==========================================================================
  // 1. FAÇADE MONUMENTALE SUR LA SEINE (-Z) : 7 GRANDES BAIES CINTRÉES
  // ==========================================================================
  const NUM_BAYS = 7;
  const CENTRAL_SPAN = 108.0; // x ∈ [-54, +54]
  const BAY_W = CENTRAL_SPAN / NUM_BAYS; // ~15.43 m par travée
  const archBayGeo = createArchedWallBayGeo(BAY_W, 19.6, 5.2, 12.2, 2.2);

  for (let i = 0; i < NUM_BAYS; i++) {
    const bx = -CENTRAL_SPAN * 0.5 + (i + 0.5) * BAY_W;
    // Mur percé d'une grande baie cintrée Beaux-Arts
    const bayMesh = new THREE.Mesh(archBayGeo, matLimestone);
    bayMesh.position.set(bx, 1.0, -HALF_Z + 1.1);
    bayMesh.castShadow = true;
    bayMesh.receiveShadow = true;
    exteriorGroup.add(bayMesh);

    // Grand vitrage cintré translucide + meneaux métalliques 1900 dans chaque baie
    addBox(10.6, 17.2, 0.24, bx, 9.8, -HALF_Z + 1.15, matArchGlass, { cast: false });
    [-3.1, 0, 3.1].forEach((mx) => {
      addBox(0.24, 17.0, 0.42, bx + mx, 9.7, -HALF_Z + 0.9, matIronDark, { cast: false });
    });
    [5.8, 10.6, 14.2].forEach((my) => {
      addBox(10.4, 0.24, 0.42, bx, my, -HALF_Z + 0.9, matIronDark, { cast: false });
    });

    // Clé de voûte sculptée + médaillon doré ferroviaire (ORLÉANS, TOURS, BORDEAUX...)
    addBox(1.5, 2.1, 1.0, bx, 18.6, -HALF_Z - 0.1, matLimestoneTrim);
    addCyl(1.1, 1.1, 0.35, 14, bx, 21.6, -HALF_Z - 0.35, matGold, { rx: Math.PI * 0.5 });

    // Statue / trophée allégorique sur la balustrade au-dessus de chaque trumeau
    if (i < NUM_BAYS - 1) {
      const px = bx + BAY_W * 0.5;
      // Pilastres corinthiens jumelés monumentaux entre les baies
      addBox(1.15, 18.8, 1.35, px - 1.15, 10.6, -HALF_Z - 0.35, matLimestoneTrim);
      addBox(1.15, 18.8, 1.35, px + 1.15, 10.6, -HALF_Z - 0.35, matLimestoneTrim);
      addBox(3.8, 1.1, 1.85, px, 20.1, -HALF_Z - 0.45, matLimestoneTrim);
      // Socle pierre couronnant la corniche sur Seine (statue classique ajoutée ci-dessous)
      addBox(2.4, 1.8, 1.5, px, 23.6, -HALF_Z - 0.1, matLimestoneTrim);
    }
  }

  // Socle bossagé continu, grande corniche dentelée & balustrade de couronnement côté Seine
  addBox(CENTRAL_SPAN + 4, 1.2, 3.0, 0, 0.6, -HALF_Z + 0.8, matLimestoneTrim);
  addBox(CENTRAL_SPAN + 6, 1.35, 3.6, 0, EAVE_Y + 0.5, -HALF_Z + 0.4, matLimestoneTrim);
  addBox(CENTRAL_SPAN + 4, 1.9, 0.85, 0, EAVE_Y + 2.1, -HALF_Z - 0.1, matLimestone);

  // Toiture plate / verrière de l'aile basse Nord entre façade Seine (-35.5) et Grande Nef (-19)
  addBox(CENTRAL_SPAN + 16, 1.0, 16.5, 0, 19.6, -27.2, matMansardSlate);
  addBox(CENTRAL_SPAN + 8, 1.2, 8.5, 0, 20.4, -27.2, matVaultGlass, { cast: false });

  // ==========================================================================
  // 2. DEUX PAVILLONS D'ANGLE MONUMENTAUX (OUEST -71 & EST +71) + 2 HORLOGES SEINE
  // ==========================================================================
  const clockHandRigs = [];

  function buildClockHandsRig(x, y, z, radius, rotY) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    animGroup.add(g);

    const hourPivot = new THREE.Group();
    const hourHand = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.11, radius * 0.54, 0.14), matIronDark);
    hourHand.position.y = radius * 0.22;
    hourPivot.add(hourHand);
    g.add(hourPivot);

    const minPivot = new THREE.Group();
    minPivot.position.z = 0.08;
    const minHand = new THREE.Mesh(new THREE.BoxGeometry(radius * 0.075, radius * 0.78, 0.12), matIronDark);
    minHand.position.y = radius * 0.34;
    minPivot.add(minHand);
    g.add(minPivot);

    const boss = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.1, radius * 0.1, 0.28, 12), matGold);
    boss.rotation.x = Math.PI * 0.5;
    boss.position.z = 0.12;
    g.add(boss);

    clockHandRigs.push({ hourPivot, minPivot });
  }

  // Pavillon Nord-Est (+71) et Pavillon Nord-Ouest (-71, avec SALLE DE L'HORLOGE CREUSE AU 5E ÉTAGE !)
  [-71.0, 71.0].forEach((px, pIdx) => {
    const isWestClockRoom = pIdx === 0;
    const pavW = 34.0;
    const zFront = -HALF_Z - 1.2; // -36.7 m (léger avant-corps sur Seine)

    // Soubassement + niveau principal jusqu'à la corniche (y = 0..22 m)
    // Pour le pavillon Ouest, le 5e étage (y = 22..31 m) est CREUX (Galerie des Impressionnistes !)
    addBox(pavW, 22.0, 3.2, px, 11.0, zFront + 1.6, matHotelFacade);
    // Murs latéraux extérieurs : côté Ouest on laisse le porche central z ∈ [-11.5, +11.5] totalement libre !
    if (isWestClockRoom) {
      addBox(2.4, 22.0, 24.0, -HALF_X + 1.2, 11.0, -23.5, matHotelFacade);
      addBox(2.4, 22.0, 24.0, -HALF_X + 1.2, 11.0, 23.5, matHotelFacade);
    } else {
      addBox(2.6, 22.0, 71.0, HALF_X - 1.3, 11.0, 0, matHotelFacade);
    }
    // Murs retour vers la Nef (s'arrêtent à |z| = 19 pour laisser la Nef ouverte, sauf au bout ±63)
    addBox(2.4, 22.0, 17.5, px + (isWestClockRoom ? 15.8 : -15.8), 11.0, -27.2, matLimestone);
    addBox(2.4, 22.0, 17.5, px + (isWestClockRoom ? 15.8 : -15.8), 11.0, 27.2, matLimestone);

    // Colonnes corinthiennes monumentales ancrées sur socles en pierre de taille
    [-13.5, -6.8, 6.8, 13.5].forEach((dx) => {
      addBox(2.2, 4.2, 2.0, px + dx, 2.1, zFront - 0.55, matLimestoneTrim);
      addCyl(0.74, 0.84, 16.2, 12, px + dx, 12.2, zFront - 0.55, matLimestoneTrim);
      addBox(2.1, 1.0, 2.0, px + dx, 20.6, zFront - 0.55, matLimestoneTrim);
    });

    // Grande corniche haute du pavillon (y = 22.0 m)
    addBox(pavW + 2.4, 1.5, 4.2, px, 22.0, zFront + 1.2, matLimestoneTrim);

    // Fronton / lucarne monumentale d'horloge (y = 22.0..32.0 m) PERCÉE D'UNE BAIE CIRCULAIRE !
    // Largeur 17.4 m (> 16.4 m de la salle du 5e étage) : aucune fente noire latérale !
    const clockWallGeo = createCircularWindowWallGeo(17.4, 9.6, 3.15, 4.3, 1.35);
    const clockWall = new THREE.Mesh(clockWallGeo, matLimestone);
    clockWall.position.set(px, 22.2, zFront + 0.65);
    clockWall.castShadow = true;
    clockWall.receiveShadow = true;
    exteriorGroup.add(clockWall);

    // Couronnement sculpté doré & fronton cintré au-dessus de l'horloge
    addBox(18.2, 1.1, 1.9, px, 32.1, zFront + 0.55, matLimestoneTrim);
    addCyl(2.4, 2.8, 1.2, 16, px, 33.4, zFront + 0.55, matGold, { rx: Math.PI * 0.5 });

    // Anneau mouluré en bronze doré de la grande horloge (Ø 6,4 m !)
    const clockTorus = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.34, 10, 32), matGold);
    clockTorus.position.set(px, 26.5, zFront - 0.05);
    exteriorGroup.add(clockTorus);

    // Cadran d'horloge : TRANSLUCIDE pour le pavillon Nord-Ouest (5e étage visitable !), opaque doré à l'Est
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(3.15, 32),
      isWestClockRoom ? matClockTranslucent : matClockOpaque
    );
    clockFace.position.set(px, 26.5, zFront + (isWestClockRoom ? 0.55 : -0.18));
    clockFace.rotation.y = Math.PI; // Face vers -Z (la Seine !)
    clockFace.userData.noMerge = true;
    exteriorGroup.add(clockFace);

    // UN SEUL jeu d'aiguilles animées sur l'horloge translucide (visible net dehors ET dedans, zéro dédoublement !)
    buildClockHandsRig(px, 26.5, zFront + (isWestClockRoom ? 0.28 : -0.25), 3.0, Math.PI);

    // Comble mansardé parisien en ardoise-zinc coiffant le pavillon (laissant le centre Ouest ET la Grande Nef creux !)
    if (isWestClockRoom) {
      // Pans latéraux & toit du pavillon Nord-Ouest autour de la Salle de l'Horloge (y = 22..32 m)
      addBox(7.4, 9.6, 2.0, px - 12.4, 26.8, zFront + 1.0, matMansardSlate);
      addBox(7.4, 9.6, 2.0, px + 12.4, 26.8, zFront + 1.0, matMansardSlate);
      addBox(1.8, 9.6, 36.0, px - 15.6, 26.8, -18.5, matMansardSlate);
      addBox(1.8, 9.6, 36.0, px + 15.6, 26.8, -18.5, matMansardSlate);
      // Plafond / toit plat zinc + crête dorée au sommet (y = 32.2 m)
      addBox(pavW - 1.5, 1.4, 30.0, px, 32.4, -20.5, matMansardSlate);
      addBox(pavW - 4.0, 0.9, 0.55, px, 33.4, -20.5, matGold);
      // Partie Sud du pavillon Ouest (plein, au-dessus des bureaux & entrée)
      addBox(pavW - 2.0, 10.2, 36.0, px, 27.1, 16.0, matMansardSlate);
      addBox(pavW - 5.0, 0.9, 0.55, px, 32.6, 16.0, matGold);
    } else {
      // Pavillon Est : volume principal derrière le mur Est de la Nef (x ∈ [+64.6, +87.4]) — NE PÉNÈTRE JAMAIS LA NEF !
      addBox(22.8, 10.4, 68.0, 76.0, 27.2, 0, matMansardSlate);
      // Retours mansardés Nord & Sud hors Nef (|z| > 19.5)
      addBox(32.0, 10.4, 15.5, px, 27.2, -27.6, matMansardSlate);
      addBox(32.0, 10.4, 15.5, px, 27.2, 27.6, matMansardSlate);
      // Fines crêtes dorées parisiennes de faîtage (au lieu d'une dalle pleine)
      addBox(0.65, 0.9, 60.0, 76.0, 32.8, 0, matGold);
      addBox(26.0, 0.9, 0.55, px, 32.8, -27.6, matGold);
      addBox(26.0, 0.9, 0.55, px, 32.8, 27.6, matGold);
    }
  });

  // ==========================================================================
  // 3. GRANDE VERRIÈRE MÉTALLIQUE EN BERCEAU (128 m × 38 m, 13 FERMES CINTRÉES)
  // ==========================================================================
  const VAULT_LEN = NAVE_HALF_X * 2; // 126 m (X ∈ [-63, +63])
  const VAULT_SPAN = NAVE_HALF_Z * 2; // 38 m (Z ∈ [-19, +19])
  const VAULT_RISE = 13.4; // Sommet intérieur à y = 19.6 + 13.4 = 33.0 m !

  // Coque vitrée translucide extrudée proprement le long de X
  const vaultGlassGeo = createBarrelVaultAlongX(VAULT_SPAN, VAULT_RISE, VAULT_LEN, 0.35, 30);
  const vaultGlassMesh = new THREE.Mesh(vaultGlassGeo, matVaultGlass);
  vaultGlassMesh.position.set(0, 19.6, 0);
  vaultGlassMesh.castShadow = false;
  vaultGlassMesh.receiveShadow = false;
  exteriorGroup.add(vaultGlassMesh);

  // 13 Fermes métalliques monumentales (arceaux structuraux + retombées crème à caissons)
  const ribGeo = createBarrelVaultAlongX(VAULT_SPAN + 0.7, VAULT_RISE + 0.55, 0.95, 0.85, 28);
  const innerRibGeo = createBarrelVaultAlongX(VAULT_SPAN - 0.4, VAULT_RISE - 0.35, 0.55, 0.55, 24);
  for (let i = 0; i < 13; i++) {
    const rx = -NAVE_HALF_X + (i / 12) * VAULT_LEN;
    const rib = new THREE.Mesh(ribGeo, matIronDark);
    rib.position.set(rx, 19.55, 0);
    rib.castShadow = true;
    exteriorGroup.add(rib);

    const innerRib = new THREE.Mesh(innerRibGeo, matIronCream);
    innerRib.position.set(rx, 19.45, 0);
    exteriorGroup.add(innerRib);
  }

  // Pannes longitudinales sur toute la longueur de la verrière
  for (let k = 1; k <= 7; k++) {
    const ang = (k / 8) * Math.PI;
    const pz = Math.cos(ang) * (NAVE_HALF_Z + 0.2);
    const py = 19.6 + Math.sin(ang) * (VAULT_RISE + 0.2);
    addBox(VAULT_LEN, 0.42, 0.42, 0, py, pz, matIronDark, { cast: false });
  }

  // Lanterneau faîtier vitré surélevé & crête sommitale dorée (y = 33..35.4 m)
  addBox(VAULT_LEN - 8, 1.8, 5.2, 0, 33.9, 0, matVaultGlass, { cast: false });
  addBox(VAULT_LEN - 6, 0.45, 6.2, 0, 34.95, 0, matIronDark);
  addBox(VAULT_LEN - 10, 0.55, 0.45, 0, 35.45, 0, matGold);

  // Grands pignons vitrés en éventail rétro-éclairés fermant les deux extrémités hautes de la Nef (x = ±63 m)
  [-NAVE_HALF_X, NAVE_HALF_X].forEach((gx) => {
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-NAVE_HALF_Z, 0);
    for (let i = 0; i <= 24; i++) {
      const t = Math.PI - (i / 24) * Math.PI;
      gableShape.lineTo(Math.cos(t) * NAVE_HALF_Z, Math.sin(t) * VAULT_RISE);
    }
    gableShape.closePath();
    const gableGeo = new THREE.ShapeGeometry(gableShape);
    gableGeo.rotateY(Math.PI * 0.5);
    const gable = new THREE.Mesh(gableGeo, matGableGlass);
    gable.position.set(gx, 19.6, 0);
    exteriorGroup.add(gable);

    // 7 rayons métalliques crème en éventail Beaux-Arts sur la verrière de pignon !
    for (let r = 1; r <= 7; r++) {
      const ang = (r / 8) * Math.PI;
      const tipZ = Math.cos(ang) * (NAVE_HALF_Z - 0.6);
      const tipY = Math.sin(ang) * (VAULT_RISE - 0.4);
      const rLen = Math.hypot(tipZ, tipY);
      const rRotX = Math.atan2(tipZ, tipY);
      addBox(0.32, rLen, 0.34, gx + (gx > 0 ? -0.18 : 0.18), 19.6 + tipY * 0.5, tipZ * 0.5, matIronCream, {
        rx: rRotX,
        cast: false,
      });
    }
  });

  // ==========================================================================
  // 4. FAÇADE SUD RUE DE LILLE (+Z), FAÇADE EST & ENTRÉE OUEST (MARQUISE 1900)
  // ==========================================================================
  // Aile Sud (ancien Hôtel du Palais d'Orsay, z ∈ [+19, +35.5], x ∈ [-56, +56])
  addBox(112.0, 22.0, 16.5, 0, 11.0, 27.25, matHotelFacade);
  addBox(114.0, 1.4, 17.5, 0, 22.4, 27.25, matLimestoneTrim);
  addBox(110.0, 7.6, 14.8, 0, 26.8, 27.25, matMansardSlate);
  addBox(106.0, 0.7, 0.5, 0, 31.0, 27.25, matGold);

  // Avant-corps monumental d'entrée Ouest (Parvis Bellechasse, z ∈ [-11.5, +11.5], zéro chevauchement !)
  addBox(2.6, 13.0, 23.0, -HALF_X + 1.2, 15.5, 0, matHotelFacade);
  addBox(3.4, 1.4, 25.0, -HALF_X + 0.8, 22.2, 0, matLimestoneTrim);
  // 4 grands pilastres corinthiens encadrant les 3 portails vitrés d'entrée
  [-11.0, -4.0, 4.0, 11.0].forEach((pz) => {
    addBox(1.5, 21.8, 1.6, -HALF_X - 0.1, 10.9, pz, matLimestoneTrim);
  });
  // 3 grandes portes vitrées d'entrée du Musée d'Orsay sous la Marquise 1900
  addBox(0.35, 9.0, 21.0, -HALF_X + 1.2, 4.5, 0, matArchGlass, { cast: false });

  // Célèbre Marquise 1900 en fer forgé & verre sur le Parvis Bellechasse (x = -88..-95 m)
  addBox(7.2, 0.38, 48.0, -HALF_X - 3.6, 7.6, 0, matVaultGlass, { rz: 0.08, cast: false });
  addBox(7.4, 0.45, 48.6, -HALF_X - 3.6, 7.85, 0, matIronDark, { rz: 0.08 });
  [-22, -13, -4.5, 4.5, 13, 22].forEach((mz) => {
    addCyl(0.26, 0.34, 7.4, 10, -HALF_X - 6.6, 3.7, mz, matIronDark);
    addBox(6.8, 0.32, 0.28, -HALF_X - 3.4, 7.35, mz, matIronDark);
  });

  // Corniche Est (mur principal déjà posé sur le Pavillon Est, zéro doublon !)
  addBox(3.4, 1.5, 72.5, HALF_X - 1.3, 22.4, 0, matLimestoneTrim);

  // ==========================================================================
  // 5. PARVIS BELLECHASSE & PROMENADE SEINE : 6 CONTINENTS + 3 BRONZES ANIMALIERS SCULPTÉS
  // ==========================================================================
  // Esplanade granit (y_top = 0.032 m < asphalte OSM à 0.055 m : zéro z-fighting !)
  addBox(32.0, 0.064, 74.0, -HALF_X - 16.0, 0.0, 0, matParvis, { parent: envGroup, cast: false });
  addBox(182.0, 0.064, 7.5, 0, 0.0, -HALF_Z - 3.9, matParvis, { parent: envGroup, cast: false });

  // --- OUTILS DE SCULPTURE ORGANIQUE ANATOMIQUE (fusionnés par matériau : 0 draw call en plus !) ---
  const drapedRobeGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.48, 0.0),
      new THREE.Vector2(0.45, 0.18),
      new THREE.Vector2(0.36, 0.55),
      new THREE.Vector2(0.30, 0.92),
      new THREE.Vector2(0.21, 1.24),
      new THREE.Vector2(0.27, 1.56),
      new THREE.Vector2(0.23, 1.76),
      new THREE.Vector2(0.10, 1.84),
    ],
    14
  );

  function addSculptEllipsoid(parent, x, y, z, rx, ry, rz, mat, { rotX = 0, rotY = 0, rotZ = 0 } = {}) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), mat);
    m.position.set(x, y, z);
    m.scale.set(rx, ry, rz);
    if (rotX) m.rotation.x = rotX;
    if (rotY) m.rotation.y = rotY;
    if (rotZ) m.rotation.z = rotZ;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addSculptTube(parent, pts, radius, mat, tubularSegs = 12, radialSegs = 8) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addMoldedPedestal(parent, x, yBase, z, w, h, d, ry = 0) {
    const g = new THREE.Group();
    g.position.set(x, yBase, z);
    g.rotation.y = ry;
    parent.add(g);
    addBox(w + 0.48, 0.28, d + 0.48, 0, 0.14, 0, matLimestone, { parent: g });
    addBox(w + 0.24, 0.18, d + 0.24, 0, 0.36, 0, matLimestoneTrim, { parent: g });
    addBox(w, Math.max(0.4, h - 0.72), d, 0, 0.45 + Math.max(0.4, h - 0.72) * 0.5, 0, matLimestoneTrim, { parent: g });
    addBox(w + 0.36, 0.26, d + 0.36, 0, h - 0.14, 0, matLimestone, { parent: g });
    addBox(w - 0.08, 0.10, d - 0.08, 0, h + 0.04, 0, matBronze, { parent: g, cast: false });
    return yBase + h + 0.09;
  }

  /**
   * Figure classique sculptée anatomique (drapée en LatheGeometry OU athlétique contrapposto type Rodin)
   * Pieds à y = 0, hauteur ~2.25 m avant scale.
   */
  function addClassicalFigure(parent, x, y, z, mat, {
    scale = 1.0,
    ry = 0,
    draped = true,
    pose = 'torch',
    wings = false,
    accentMat = matGold,
  } = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.scale.setScalar(scale);
    parent.add(g);

    if (draped) {
      const robe = new THREE.Mesh(drapedRobeGeo, mat);
      robe.castShadow = true;
      robe.receiveShadow = true;
      g.add(robe);
      // Drapé en écharpe oblique sculptée sur le buste
      addSculptTube(g, [[-0.24, 1.66, 0.12], [0.02, 1.38, 0.22], [0.28, 1.06, 0.10], [0.34, 0.42, -0.05]], 0.085, mat, 10, 7);
    } else {
      // Corps athlétique contrapposto (type L'Âge d'Airain de Rodin)
      addSculptEllipsoid(g, 0, 1.02, 0, 0.24, 0.17, 0.18, mat); // bassin
      addSculptEllipsoid(g, 0, 1.44, 0.02, 0.27, 0.28, 0.18, mat); // torse / poitrine
      addSculptEllipsoid(g, 0, 1.21, 0.01, 0.20, 0.16, 0.15, mat); // taille
      // Jambe d'appui (gauche) & jambe en appui léger avancé (droite)
      addSculptTube(g, [[0.11, 0.96, 0.0], [0.13, 0.52, -0.04], [0.12, 0.05, -0.02]], 0.095, mat, 8, 8);
      addSculptTube(g, [[-0.12, 0.96, 0.02], [-0.15, 0.54, 0.14], [-0.16, 0.05, 0.20]], 0.09, mat, 8, 8);
    }

    // Épaules, cou, tête classique ovale & chignon sculpté
    addSculptEllipsoid(g, 0.28, 1.64, 0.0, 0.11, 0.11, 0.11, mat);
    addSculptEllipsoid(g, -0.28, 1.64, 0.0, 0.11, 0.11, 0.11, mat);
    addCyl(0.075, 0.095, 0.22, 8, 0, 1.82, 0.02, mat, { parent: g });
    addSculptEllipsoid(g, 0, 2.02, 0.04, 0.14, 0.17, 0.15, mat);
    addSculptEllipsoid(g, 0, 2.08, -0.06, 0.12, 0.11, 0.11, mat); // chignon / couronne

    // Bras articulés en courbes organiques selon la pose
    if (pose === 'torch') {
      addSculptTube(g, [[-0.28, 1.64, 0], [-0.46, 1.98, 0.16], [-0.38, 2.38, 0.22]], 0.068, mat, 8, 7);
      addSculptTube(g, [[0.28, 1.64, 0], [0.40, 1.32, 0.14], [0.22, 1.18, 0.26]], 0.068, mat, 8, 7);
      addCyl(0.11, 0.05, 0.36, 8, -0.38, 2.54, 0.24, accentMat, { parent: g });
    } else if (pose === 'raiseBoth') {
      addSculptTube(g, [[-0.28, 1.64, 0], [-0.46, 1.98, 0.12], [-0.26, 2.36, 0.08]], 0.068, mat, 8, 7);
      addSculptTube(g, [[0.28, 1.64, 0], [0.46, 1.98, 0.12], [0.26, 2.36, 0.08]], 0.068, mat, 8, 7);
    } else if (pose === 'rodin') {
      // Main droite portée vers le front (L'Âge d'Airain), bras gauche tendu expressif
      addSculptTube(g, [[-0.28, 1.64, 0], [-0.48, 1.88, 0.18], [-0.14, 2.12, 0.16]], 0.07, mat, 8, 7);
      addSculptTube(g, [[0.28, 1.64, 0], [0.44, 1.42, 0.24], [0.36, 1.56, 0.44]], 0.07, mat, 8, 7);
    } else if (pose === 'dance') {
      addSculptTube(g, [[-0.28, 1.64, 0], [-0.52, 1.96, 0.08], [-0.42, 2.34, 0.14]], 0.066, mat, 8, 7);
      addSculptTube(g, [[0.28, 1.64, 0], [0.54, 1.72, 0.16], [0.68, 1.86, 0.28]], 0.066, mat, 8, 7);
    } else {
      // Pose allégorique classique (bras tenant couronne / attribut)
      addSculptTube(g, [[-0.28, 1.64, 0], [-0.44, 1.40, 0.18], [-0.30, 1.48, 0.38]], 0.068, mat, 8, 7);
      addSculptTube(g, [[0.28, 1.64, 0], [0.42, 1.30, 0.06], [0.32, 1.05, 0.12]], 0.068, mat, 8, 7);
    }

    // Grandes ailes emplumées sculptées (Victoire ailée / Génie de la Danse)
    if (wings) {
      [-1, 1].forEach((side) => {
        addSculptEllipsoid(g, side * 0.46, 1.98, -0.34, 0.14, 0.78, 0.36, mat, { rotX: -0.38, rotZ: -side * 0.42 });
        addSculptEllipsoid(g, side * 0.68, 2.32, -0.52, 0.10, 0.62, 0.24, mat, { rotX: -0.52, rotZ: -side * 0.58 });
      });
    }
    return g;
  }

  /**
   * Cheval sculpté réaliste en bronze patiné (utilisé pour « Le Cheval à la herse » du Parvis
   * ET la statue équestre de la Grande Nef !). Face vers -X.
   */
  function addSculptedHorse(parent, x, y, z, mat, { scale = 1.0, ry = 0, rearing = false } = {}) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    g.scale.setScalar(scale);
    if (rearing) g.rotation.z = -0.36;
    parent.add(g);

    // Corps équin galbé (poitrail musculeux, flancs élancés, croupe arrondie)
    addSculptEllipsoid(g, -0.68, 1.48, 0, 0.56, 0.48, 0.38, mat); // poitrail
    addSculptEllipsoid(g, 0.02, 1.46, 0, 0.62, 0.42, 0.35, mat); // ventre/dos
    addSculptEllipsoid(g, 0.72, 1.50, 0, 0.54, 0.46, 0.38, mat); // croupe
    // Encolure galbée en S + crinière sculptée
    addSculptTube(g, [[-0.86, 1.56, 0], [-1.18, 1.98, 0], [-1.32, 2.38, 0]], 0.22, mat, 10, 10);
    addSculptTube(g, [[-0.72, 1.78, 0], [-1.02, 2.15, 0], [-1.20, 2.48, 0]], 0.09, mat, 8, 6); // crinière
    // Tête fine ciselée + museau + 2 oreilles dressées
    addSculptEllipsoid(g, -1.42, 2.36, 0, 0.28, 0.19, 0.16, mat, { rotZ: 0.42 });
    addSculptEllipsoid(g, -1.68, 2.14, 0, 0.24, 0.13, 0.12, mat, { rotZ: 0.62 });
    addCyl(0.02, 0.06, 0.22, 6, -1.32, 2.58, -0.09, mat, { parent: g, rz: -0.2 });
    addCyl(0.02, 0.06, 0.22, 6, -1.32, 2.58, 0.09, mat, { parent: g, rz: -0.2 });
    // Queue longue ondoyante en courbe gracieuse
    addSculptTube(g, [[1.16, 1.54, 0], [1.46, 1.24, 0.04], [1.52, 0.68, 0.06], [1.44, 0.28, 0.04]], 0.11, mat, 10, 8);
    // 4 membres articulés (cuisses, genoux, canons fins & sabots — antérieur gauche fièrement levé !)
    addSculptTube(g, [[-0.76, 1.28, -0.24], [-0.82, 0.72, -0.24], [-0.86, 0.05, -0.24]], 0.095, mat, 8, 8); // ant. droit
    addSculptTube(g, [[-0.76, 1.28, 0.24], [-1.18, 1.02, 0.24], [-1.10, 0.56, 0.24]], 0.095, mat, 8, 8); // ant. gauche levé !
    addSculptTube(g, [[0.78, 1.32, -0.24], [0.96, 0.78, -0.24], [0.84, 0.05, -0.24]], 0.105, mat, 8, 8); // post. droit
    addSculptTube(g, [[0.72, 1.32, 0.24], [0.68, 0.74, 0.24], [0.58, 0.05, 0.24]], 0.105, mat, 8, 8); // post. gauche
    return g;
  }

  // Les 6 Allégories des Continents alignées sur la Promenade Nord (sculptures drapées classiques !)
  const continentPoses = ['torch', 'allegory', 'raiseBoth', 'torch', 'allegory', 'dance'];
  [-62, -46, -30, -14, 2, 18].forEach((cx, ci) => {
    const topY = addMoldedPedestal(envGroup, cx, 0.03, -HALF_Z - 5.2, 2.0, 2.25, 2.0, 0);
    addClassicalFigure(envGroup, cx, topY, -HALF_Z - 5.2, ci % 2 === 0 ? matBronze : matBronzeVerdigris, {
      scale: 1.28,
      ry: Math.PI, // face à la Seine (-Z)
      draped: true,
      pose: continentPoses[ci],
      accentMat: matGold,
    });
  });

  // Les 6 statues allégoriques en pierre sculptée couronnant la balustrade de la façade Seine !
  for (let i = 0; i < NUM_BAYS - 1; i++) {
    const px = -CENTRAL_SPAN * 0.5 + (i + 1) * BAY_W;
    addClassicalFigure(exteriorGroup, px, 24.48, -HALF_Z - 0.1, matLimestoneTrim, {
      scale: 1.48,
      ry: Math.PI,
      draped: true,
      pose: continentPoses[i],
      wings: i === 2 || i === 3,
      accentMat: matGold,
    });
  }

  // Les 3 célèbres Bronzes Animaliers du Parvis Bellechasse (x = -101.5, face au Parvis -X !)
  // 1) LE RHINOCÉROS (Henri Alfred Jacquemart, 1878) — volumes musculaires, plaques d'armure & double corne courbe
  {
    const rx = -101.5;
    const rz = -14.0;
    const topY = addMoldedPedestal(envGroup, rx, 0.03, rz, 3.7, 1.75, 2.1, 0);
    const rg = new THREE.Group();
    rg.position.set(rx, topY, rz);
    envGroup.add(rg);
    // Corps massif blindé en 3 volumes anatomiques + 2 plis d'armure en relief
    addSculptEllipsoid(rg, -0.68, 1.24, 0, 0.68, 0.62, 0.56, matBronze); // épaules & garrot
    addSculptEllipsoid(rg, 0.10, 1.18, 0, 0.78, 0.58, 0.58, matBronze); // abdomen massif
    addSculptEllipsoid(rg, 0.84, 1.16, 0, 0.58, 0.54, 0.50, matBronze); // croupe
    addCyl(0.59, 0.59, 0.14, 14, -0.32, 1.20, 0, matBronze, { parent: rg, rz: Math.PI * 0.5 });
    addCyl(0.55, 0.55, 0.14, 14, 0.52, 1.18, 0, matBronze, { parent: rg, rz: Math.PI * 0.5 });
    // Tête lourde baissée, museau effilé, oreilles pointues & DOUBLE CORNE COURBE caractéristique !
    addSculptEllipsoid(rg, -1.35, 1.16, 0, 0.52, 0.36, 0.34, matBronze, { rotZ: 0.25 });
    addSculptEllipsoid(rg, -1.78, 1.02, 0, 0.34, 0.24, 0.25, matBronze, { rotZ: 0.15 });
    addSculptTube(rg, [[-1.88, 1.16, 0], [-2.06, 1.48, 0], [-2.02, 1.84, 0]], 0.095, matBronze, 8, 8); // grande corne avant
    addCyl(0.02, 0.09, 0.34, 8, -1.58, 1.46, 0, matBronze, { parent: rg, rz: 0.22 }); // seconde corne
    addCyl(0.03, 0.08, 0.26, 6, -1.16, 1.50, -0.22, matBronze, { parent: rg, rz: -0.25, rx: -0.3 });
    addCyl(0.03, 0.08, 0.26, 6, -1.16, 1.50, 0.22, matBronze, { parent: rg, rz: -0.25, rx: 0.3 });
    // 4 pattes massives articulées + sabots & queue tombante
    [[-0.86, -0.36], [-0.72, 0.36], [0.84, -0.36], [0.96, 0.36]].forEach(([lx, lz]) => {
      addSculptEllipsoid(rg, lx, 0.78, lz, 0.24, 0.32, 0.22, matBronze);
      addCyl(0.16, 0.19, 0.72, 10, lx, 0.36, lz, matBronze, { parent: rg });
    });
    addSculptTube(rg, [[1.35, 1.12, 0], [1.54, 0.86, 0], [1.50, 0.54, 0]], 0.055, matBronze, 6, 6);
  }

  // 2) LE CHEVAL À LA HERSE (Pierre Louis Rouillard, 1878) — étalon galbé en bronze patiné
  {
    const hx = -101.5;
    const hz = 0.0;
    const topY = addMoldedPedestal(envGroup, hx, 0.03, hz, 3.7, 1.75, 2.1, 0);
    addSculptedHorse(envGroup, hx + 0.12, topY, hz, matBronze, { scale: 1.02, ry: 0, rearing: false });
  }

  // 3) JEUNE ÉLÉPHANT PRIS AU PIÈGE (Emmanuel Frémiet, 1878) — dôme crânien, grandes oreilles, trompe en S & défenses !
  {
    const ex = -101.5;
    const ez = 14.0;
    const topY = addMoldedPedestal(envGroup, ex, 0.03, ez, 3.7, 1.75, 2.1, 0);
    const eg = new THREE.Group();
    eg.position.set(ex, topY, ez);
    envGroup.add(eg);
    // Dos bombé, ventre rond et croupe organiques
    addSculptEllipsoid(eg, -0.36, 1.48, 0, 0.78, 0.72, 0.62, matBronze);
    addSculptEllipsoid(eg, 0.56, 1.38, 0, 0.68, 0.64, 0.56, matBronze);
    // Crâne haut bombé + 2 grandes oreilles en éventail déployées vers l'arrière !
    addSculptEllipsoid(eg, -1.16, 1.72, 0, 0.48, 0.52, 0.44, matBronze);
    addSculptEllipsoid(eg, -0.96, 1.68, -0.58, 0.14, 0.58, 0.44, matBronze, { rotY: 0.45, rotX: -0.18 });
    addSculptEllipsoid(eg, -0.96, 1.68, 0.58, 0.14, 0.58, 0.44, matBronze, { rotY: -0.45, rotX: 0.18 });
    // Grande trompe dressée en S dynamique (TubeGeometry !)
    addSculptTube(eg, [[-1.52, 1.56, 0], [-1.88, 1.42, 0], [-2.12, 1.78, 0], [-1.96, 2.24, 0.04]], 0.15, matBronze, 12, 10);
    // 2 défenses recourbées en ivoire / bronze clair !
    addSculptTube(eg, [[-1.44, 1.38, -0.22], [-1.80, 1.30, -0.30], [-2.06, 1.48, -0.34]], 0.055, matIvory, 8, 7);
    addSculptTube(eg, [[-1.44, 1.38, 0.22], [-1.80, 1.30, 0.30], [-2.06, 1.48, 0.34]], 0.055, matIvory, 8, 7);
    // 4 pattes puissantes en colonne légèrement en marche + queue
    [[-0.72, -0.38], [-0.52, 0.38], [0.68, -0.38], [0.84, 0.38]].forEach(([lx, lz]) => {
      addCyl(0.22, 0.24, 1.15, 10, lx, 0.58, lz, matBronze, { parent: eg });
      addSculptEllipsoid(eg, lx, 0.09, lz, 0.25, 0.12, 0.25, matBronze);
    });
    addSculptTube(eg, [[1.18, 1.32, 0], [1.44, 0.96, 0], [1.40, 0.56, 0]], 0.055, matBronze, 6, 6);
  }

  // 10 Candélabres parisiens 1900 bordant le parvis & le quai
  [
    [-108, -24], [-108, -8], [-108, 8], [-108, 24],
    [-76, -HALF_Z - 5.5], [-40, -HALF_Z - 5.5], [0, -HALF_Z - 5.5], [40, -HALF_Z - 5.5], [76, -HALF_Z - 5.5],
  ].forEach(([lx, lz]) => {
    addCyl(0.11, 0.22, 4.6, 8, lx, 2.3, lz, matIronDark, { parent: envGroup });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 8), matLampGlow);
    globe.position.set(lx, 4.78, lz);
    envGroup.add(globe);
  });

  // ==========================================================================
  // 6. INTÉRIEURS VISITABLES (LOD 0) : GRANDE NEF, HORLOGE DORÉE & 5E ÉTAGE
  // ==========================================================================

  // --- 6A. LA GRANDE NEF D'ORSAY (126 m × 38 m × 33 m sous la verrière !) ---
  // Sol monumental en pierre de Bourgogne / travertin poli
  addBox(148.0, 0.52, 40.0, -6.0, 0.04, 0, matTravertine, { parent: interiorGroup, cast: false });

  // Architecture intérieure emblématique de Gae Aulenti :
  // Deux majestueuses galeries latérales en pierre calcaire + terrasses mezzanines (y = 8.4 m)
  [-1, 1].forEach((side) => {
    const gz = side * 14.8;
    // Murs-piliers rythmés des salles basses de sculptures (avec ouvertures entre chaque travée)
    for (let i = 0; i < 8; i++) {
      const px = -52 + i * 13.2;
      addBox(5.2, 8.2, 6.4, px, 4.4, gz, matLimestone, { parent: interiorGroup });
      // Bandeau mouluré & parapet pierre Gae Aulenti + lisse bronze de la terrasse moyenne (y = 8.4 m)
      addBox(13.2, 0.65, 7.6, px, 8.5, gz - side * 0.4, matLimestoneTrim, { parent: interiorGroup });
      addBox(13.2, 0.95, 0.36, px, 9.28, gz - side * 3.95, matLimestone, { parent: interiorGroup, cast: false });
      addBox(13.2, 0.14, 0.42, px, 9.82, gz - side * 3.95, matBronze, { parent: interiorGroup, cast: false });
    }
    // Murs hauts des galeries supérieures refermant proprement les côtés de la Nef
    addBox(126.0, 10.6, 1.2, 0, 14.4, side * 19.2, matLimestone, { parent: interiorGroup });
  });

  // Grand emmarchement Est menant au Chœur surélevé de la Nef (x = +38..+63 m, y = 0.3..3.1 m)
  for (let s = 0; s < 7; s++) {
    addBox(1.8, 0.42 * (s + 1), 22.0, 38.0 + s * 1.8, 0.21 * (s + 1) + 0.25, 0, matTravertine, { parent: interiorGroup });
  }
  addBox(15.0, 3.0, 24.0, 56.5, 1.65, 0, matTravertine, { parent: interiorGroup });
  // Deux tours-pylônes sculptées en pierre encadrant l'escalier Est (signature Gae Aulenti !)
  [-10.2, 10.2].forEach((tz) => {
    addBox(5.4, 11.2, 4.8, 36.5, 5.8, tz, matLimestoneTrim, { parent: interiorGroup });
  });

  // Mur fond Est de la Grande Nef (x = +63 m) portant la CÉLÈBRE GRANDE HORLOGE DORÉE D'ORSAY !
  addBox(1.6, 19.8, 38.0, NAVE_HALF_X + 0.4, 9.9, 0, matLimestone, { parent: interiorGroup });
  // Grande arcade sculptée sous l'horloge + moulures dorées
  addBox(1.2, 1.4, 34.0, NAVE_HALF_X - 0.5, 11.4, 0, matLimestoneTrim, { parent: interiorGroup });
  [-11.5, -5.5, 5.5, 11.5].forEach((pz) => {
    addCyl(0.62, 0.72, 11.0, 12, NAVE_HALF_X - 0.6, 6.2, pz, matLimestoneTrim, { parent: interiorGroup });
  });

  // LA GRANDE HORLOGE DORÉE DE LA NEF (Ø 7,4 m, x = +62.0, y = 17.5, face -X dans l'axe de la Nef !)
  {
    const ncx = NAVE_HALF_X - 0.85;
    const ncy = 17.6;
    // Cartouche baroque doré rayonnant & couronne sommitale
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.85, 0.42, 12, 36), matGold);
    outerRing.position.set(ncx, ncy, 0);
    outerRing.rotation.y = -Math.PI * 0.5;
    interiorGroup.add(outerRing);

    const sunburst = new THREE.Mesh(new THREE.CylinderGeometry(4.45, 4.45, 0.35, 16), matGold);
    sunburst.position.set(ncx + 0.35, ncy, 0);
    sunburst.rotation.z = Math.PI * 0.5;
    interiorGroup.add(sunburst);

    // Couronnement doré + guirlandes latérales
    addBox(0.7, 2.2, 3.2, ncx + 0.1, ncy + 4.4, 0, matGold, { parent: interiorGroup });
    addBox(0.7, 1.6, 2.6, ncx + 0.1, ncy - 4.3, 0, matGold, { parent: interiorGroup });

    // Cadran émail & chiffres romains face -X (visible de toute la Grande Nef !)
    const naveClockFace = new THREE.Mesh(new THREE.CircleGeometry(3.62, 36), matClockOpaque);
    naveClockFace.position.set(ncx - 0.16, ncy, 0);
    naveClockFace.rotation.y = -Math.PI * 0.5;
    naveClockFace.userData.noMerge = true;
    interiorGroup.add(naveClockFace);

    // Aiguilles animées géantes sur la Grande Horloge de la Nef !
    buildClockHandsRig(ncx - 0.34, ncy, 0, 3.4, -Math.PI * 0.5);
  }

  // L'ALLÉE CENTRALE DES SCULPTURES (14 VRAIES COMPOSITIONS DU XIXe SIÈCLE : Carpeaux, Rodin, Barrias, Frémiet !)
  const sculptureXs = [-44, -32, -20, -8, 4, 16, 28];
  const sculptureTypes = [
    ['quatre-parties', 'la-danse'],
    ['age-airain', 'nature-voilee'],
    ['victoire-ailee', 'equestre'],
    ['ugolin', 'la-danse'],
    ['nature-voilee', 'ugolin'],
    ['age-airain', 'quatre-parties'],
    ['victoire-ailee', 'equestre'],
  ];

  sculptureXs.forEach((sx, idx) => {
    [-5.8, 5.8].forEach((sz, sIdx) => {
      const kind = sculptureTypes[idx][sIdx];
      const faceCenter = sz < 0 ? 0 : Math.PI; // orientée vers l'allée centrale !
      const pedW = kind === 'equestre' ? 3.0 : 2.55;
      const topY = addMoldedPedestal(interiorGroup, sx, 0.28, sz, pedW, 1.45, 2.55, 0);

      if (kind === 'quatre-parties') {
        // « Les Quatre Parties du Monde soutenant la Sphère Céleste » (Jean-Baptiste Carpeaux)
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + 0.4;
          addClassicalFigure(interiorGroup, sx + Math.cos(ang) * 0.44, topY, sz + Math.sin(ang) * 0.44, matBronze, {
            scale: 0.92,
            ry: -ang + Math.PI * 0.5,
            draped: true,
            pose: 'raiseBoth',
          });
        }
        // Grande sphère armillaire céleste en bronze doré portée à bout de bras !
        const cy = topY + 2.72;
        addSculptEllipsoid(interiorGroup, sx, cy, sz, 0.34, 0.34, 0.34, matBronzeVerdigris);
        [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((ry) => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.065, 8, 22), matGold);
          ring.position.set(sx, cy, sz);
          ring.rotation.y = ry;
          interiorGroup.add(ring);
        });
        const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.07, 8, 22), matGold);
        eqRing.position.set(sx, cy, sz);
        eqRing.rotation.x = Math.PI * 0.5 + 0.32;
        interiorGroup.add(eqRing);
      } else if (kind === 'la-danse') {
        // « La Danse » (Jean-Baptiste Carpeaux) : Génie ailé bondissant entouré de 3 bacchantes en ronde !
        addClassicalFigure(interiorGroup, sx, topY + 0.55, sz, matMarble, {
          scale: 1.12,
          ry: faceCenter,
          draped: false,
          pose: 'torch',
          wings: true,
          accentMat: matMarble,
        });
        for (let k = 0; k < 3; k++) {
          const ang = (k / 3) * Math.PI * 2 + faceCenter;
          addClassicalFigure(interiorGroup, sx + Math.cos(ang) * 0.66, topY, sz + Math.sin(ang) * 0.66, matMarble, {
            scale: 0.94,
            ry: -ang + Math.PI * 0.35,
            draped: true,
            pose: 'dance',
          });
        }
      } else if (kind === 'age-airain') {
        // « L'Âge d'Airain » / « Saint Jean-Baptiste » (Auguste Rodin) — bronze athlétique contrapposto
        addSculptEllipsoid(interiorGroup, sx, topY + 0.14, sz, 0.68, 0.22, 0.62, matBronze);
        addClassicalFigure(interiorGroup, sx, topY + 0.22, sz, matBronze, {
          scale: 1.24,
          ry: faceCenter + (sz < 0 ? -0.35 : 0.35),
          draped: false,
          pose: 'rodin',
        });
      } else if (kind === 'nature-voilee') {
        // « La Nature se dévoilant devant la Science » (Louis-Ernest Barrias) — marbre & grand voile doré !
        addClassicalFigure(interiorGroup, sx, topY, sz, matMarble, {
          scale: 1.24,
          ry: faceCenter,
          draped: true,
          pose: 'raiseBoth',
        });
        // Grand voile doré fluide soulevé en arc au-dessus de la tête
        addSculptTube(
          interiorGroup,
          [
            [sx - 0.62, topY + 0.95, sz + (sz < 0 ? -0.18 : 0.18)],
            [sx - 0.58, topY + 2.45, sz],
            [sx, topY + 3.05, sz + (sz < 0 ? -0.12 : 0.12)],
            [sx + 0.58, topY + 2.45, sz],
            [sx + 0.62, topY + 0.95, sz + (sz < 0 ? -0.18 : 0.18)],
          ],
          0.11,
          matGold,
          14,
          8
        );
      } else if (kind === 'victoire-ailee') {
        // « Victoire Ailée » — marbre blanc lumineux à grandes ailes déployées & flambeau doré
        addClassicalFigure(interiorGroup, sx, topY, sz, matMarble, {
          scale: 1.25,
          ry: faceCenter,
          draped: true,
          pose: 'torch',
          wings: true,
          accentMat: matGold,
        });
      } else if (kind === 'equestre') {
        // Statue équestre héroïque en bronze patiné vert-de-gris & cavalier !
        addSculptEllipsoid(interiorGroup, sx, topY + 0.16, sz, 0.95, 0.24, 0.65, matBronzeVerdigris);
        const hRot = sz < 0 ? -Math.PI * 0.42 : Math.PI * 0.42;
        addSculptedHorse(interiorGroup, sx, topY + 0.18, sz, matBronzeVerdigris, { scale: 0.82, ry: hRot, rearing: true });
        addClassicalFigure(interiorGroup, sx, topY + 1.48, sz, matBronze, {
          scale: 0.72,
          ry: hRot - Math.PI * 0.5,
          draped: false,
          pose: 'torch',
          accentMat: matGold,
        });
      } else {
        // « Ugolin et ses fils » (Carpeaux) — figure tragique assise sur rocher entourée de 2 fils
        addSculptEllipsoid(interiorGroup, sx, topY + 0.52, sz, 0.68, 0.56, 0.62, matBronze); // rocher
        addClassicalFigure(interiorGroup, sx, topY + 0.45, sz, matMarble, {
          scale: 1.10,
          ry: faceCenter,
          draped: true,
          pose: 'rodin',
        });
        addClassicalFigure(interiorGroup, sx - 0.58, topY, sz + (sz < 0 ? 0.35 : -0.35), matMarble, {
          scale: 0.68,
          ry: faceCenter + 0.6,
          draped: true,
          pose: 'allegory',
        });
        addClassicalFigure(interiorGroup, sx + 0.58, topY, sz + (sz < 0 ? 0.35 : -0.35), matMarble, {
          scale: 0.66,
          ry: faceCenter - 0.6,
          draped: true,
          pose: 'allegory',
        });
      }
    });
  });

  // --- VISITEURS PARISIENS DANS LA GRANDE NEF & AU 5E ÉTAGE (InstancedMesh : 6 DC au total !) ---
  const orsayVisitors = [
    // 14 visiteurs admirant les sculptures dans la Grande Nef
    { x: -38, y: 0.30, z: -2.2, yaw: -2.6, s: 1.0, bag: true },
    { x: -35, y: 0.30, z: 2.8, yaw: 0.6, s: 0.95, bag: false },
    { x: -26, y: 0.30, z: -1.8, yaw: -2.9, s: 1.02, bag: true },
    { x: -24, y: 0.30, z: 3.1, yaw: 0.3, s: 0.94, bag: true },
    { x: -14, y: 0.30, z: -2.5, yaw: -2.4, s: 0.98, bag: false },
    { x: -12, y: 0.30, z: 1.9, yaw: 0.9, s: 1.04, bag: true },
    { x: -2, y: 0.30, z: -2.8, yaw: -2.8, s: 0.96, bag: true },
    { x: 1, y: 0.30, z: 2.6, yaw: 0.4, s: 1.01, bag: false },
    { x: 10, y: 0.30, z: -2.0, yaw: -2.5, s: 0.97, bag: true },
    { x: 12, y: 0.30, z: 2.2, yaw: 0.7, s: 0.93, bag: true },
    { x: 22, y: 0.30, z: -1.5, yaw: 1.4, s: 1.02, bag: false },
    { x: 24, y: 0.30, z: 1.8, yaw: 1.6, s: 0.96, bag: true },
    // 2 visiteurs sur les terrasses mezzanines de Gae Aulenti (y = 8.85 m)
    { x: -16, y: 8.85, z: -11.6, yaw: 0.1, s: 1.0, bag: true },
    { x: 6, y: 8.85, z: 11.6, yaw: 3.05, s: 0.96, bag: false },
    // 4 visiteurs au 5e étage devant l'Horloge translucide & Van Gogh / Renoir !
    { x: -73.2, y: 22.0, z: -31.8, yaw: Math.PI, s: 0.98, bag: true },
    { x: -69.6, y: 22.0, z: -31.5, yaw: Math.PI - 0.15, s: 1.02, bag: false },
    { x: -75.6, y: 22.0, z: -25.8, yaw: -Math.PI * 0.5, s: 0.95, bag: true },
    { x: -66.2, y: 22.0, z: -25.5, yaw: Math.PI * 0.5, s: 1.0, bag: true },
  ];
  {
    const nV = orsayVisitors.length;
    const matVis = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04 });
    const vHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.125, 10, 8), matVis, nV);
    const vHair = new THREE.InstancedMesh(new THREE.SphereGeometry(0.136, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), matVis, nV);
    const vTorso = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.155, 0.185, 0.62, 10), matVis, nV);
    const vLegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.068, 0.052, 0.86, 8), matVis, nV * 2);
    const vArms = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 7), matVis, nV * 2);
    const vBag = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.32, 0.13), matVis, nV);

    const skins = [0xf2d2b6, 0xe2b690, 0xc78e66, 0x8f5d3e, 0xf7dec9];
    const hairs = [0x1f1a17, 0x52341e, 0x8d6840, 0xbf9f6b, 0x9e9c98];
    const coats = [0x223859, 0xc9a87c, 0x8c2432, 0x2f5440, 0x454a56, 0x7c4a73, 0xd85c3a, 0x2e6d8a, 0xd99b26];
    const pants = [0x232936, 0x353c4a, 0x40362e, 0x1d2026];
    const col = new THREE.Color();
    const pObj = new THREE.Object3D();
    const cObj = new THREE.Object3D();
    const mTmp = new THREE.Matrix4();

    function placePart(inst, idx, px, py, pz, rx, ry, rz, sx, sy, sz) {
      cObj.position.set(px, py, pz);
      cObj.rotation.set(rx, ry, rz);
      cObj.scale.set(sx, sy, sz);
      cObj.updateMatrix();
      mTmp.multiplyMatrices(pObj.matrix, cObj.matrix);
      inst.setMatrixAt(idx, mTmp);
    }

    orsayVisitors.forEach((v, i) => {
      pObj.position.set(v.x, v.y, v.z);
      pObj.rotation.set(0, v.yaw, 0);
      pObj.scale.setScalar(v.s);
      pObj.updateMatrix();

      placePart(vLegs, i * 2, 0.085, 0.43, 0.02, 0, 0, 0, 1, 1, 1);
      placePart(vLegs, i * 2 + 1, -0.085, 0.43, -0.02, 0, 0, 0, 1, 1, 1);
      placePart(vTorso, i, 0, 1.15, 0, 0, 0, 0, 1.18, 1.0, 0.72);
      placePart(vArms, i * 2, 0.225, 1.12, 0.02, -0.14, 0, -0.1, 1, 1, 1);
      placePart(vArms, i * 2 + 1, -0.225, 1.12, 0.02, -0.14, 0, 0.1, 1, 1, 1);
      placePart(vHead, i, 0, 1.60, 0.02, 0, 0, 0, 1, 1, 1);
      placePart(vHair, i, 0, 1.635, -0.01, -0.22, 0, 0, 1, 1, 1);
      if (v.bag) placePart(vBag, i, 0, 1.18, -0.17, 0.08, 0, 0, 1, 1, 1);
      else placePart(vBag, i, 0, -20, 0, 0, 0, 0, 0, 0, 0);

      vHead.setColorAt(i, col.setHex(skins[i % skins.length]));
      vHair.setColorAt(i, col.setHex(hairs[(i * 2 + 1) % hairs.length]));
      const ch = coats[(i * 5 + 1) % coats.length];
      vTorso.setColorAt(i, col.setHex(ch));
      vArms.setColorAt(i * 2, col.setHex(ch));
      vArms.setColorAt(i * 2 + 1, col.setHex(ch));
      const ph = pants[(i * 3) % pants.length];
      vLegs.setColorAt(i * 2, col.setHex(ph));
      vLegs.setColorAt(i * 2 + 1, col.setHex(ph));
      vBag.setColorAt(i, col.setHex(0x282624));
    });

    [vHead, vHair, vTorso, vLegs, vArms, vBag].forEach((im) => {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.userData.noMerge = true;
      interiorGroup.add(im);
    });
  }

  // --- 6B. LE 5E ÉTAGE : SALLE DE L'HORLOGE TRANSLUCIDE & GALERIE DES IMPRESSIONNISTES ---
  // Située exactement dans le Pavillon Nord-Ouest derrière la grande horloge vitrée sur Seine !
  // x ∈ [-79.2, -62.8] (centrée sur x = -71.0 !), z ∈ [-35.2, -11.5], sol à y = 22.0 m
  {
    const gy = 22.0;
    const roomCx = -71.0;
    const halfRoomW = 8.2; // x ∈ [-79.2, -62.8] -> largeur 16.4 m idéale pour embrasser horloge + toiles !
    const zNorth = -HALF_Z - 0.1; // -35.6 m (juste derrière le mur d'horloge translucide !)
    const zSouth = -11.5;
    const roomLen = zSouth - zNorth;
    const roomCz = (zNorth + zSouth) * 0.5;

    // Parquet chêne chaleureux & plafond lumineux de la Galerie des Impressionnistes
    addBox(halfRoomW * 2 + 1.0, 0.45, roomLen + 1.5, roomCx, gy - 0.22, roomCz, matGalleryParquet, {
      parent: interiorGroup,
      cast: false,
    });
    addBox(halfRoomW * 2 + 1.0, 0.45, roomLen + 1.5, roomCx, gy + 9.2, roomCz, matGalleryWall, {
      parent: interiorGroup,
      cast: false,
    });

    // Cimaises latérales Ouest (-79.2) & Est (-62.8) + mur Sud de fermeture (-11.5)
    addBox(0.55, 9.2, roomLen + 1.0, roomCx - halfRoomW, gy + 4.6, roomCz, matGalleryWall, { parent: interiorGroup });
    addBox(0.55, 9.2, roomLen + 1.0, roomCx + halfRoomW, gy + 4.6, roomCz, matGalleryWall, { parent: interiorGroup });
    addBox(halfRoomW * 2 + 1.0, 9.2, 0.55, roomCx, gy + 4.6, zSouth, matGalleryWall, { parent: interiorGroup });

    // Banquettes muséales en cuir cognac chaleureux (devant l'horloge et au centre)
    addBox(5.6, 0.32, 1.2, roomCx, gy + 0.42, -30.4, matBenchLeather, { parent: interiorGroup });
    addBox(5.0, 0.26, 0.85, roomCx, gy + 0.13, -30.4, matLimestoneTrim, { parent: interiorGroup });
    addBox(1.25, 0.32, 4.4, roomCx, gy + 0.42, -22.2, matBenchLeather, { parent: interiorGroup });
    addBox(0.95, 0.26, 3.8, roomCx, gy + 0.13, -22.2, matLimestoneTrim, { parent: interiorGroup });

    // Helper accrochage toile réelle avec cadre doré mouluré (userData.noMerge = true !)
    function hangOrsayPainting(mat, w, h, wallSide, zPos) {
      // wallSide = -1 -> mur Ouest (-79.2) face +X ; wallSide = +1 -> mur Est (-62.8) face -X
      const wx = roomCx + wallSide * (halfRoomW - 0.36);
      const py = gy + 3.25;
      // Cadre doré Beaux-Arts
      addBox(0.18, h + 0.36, w + 0.36, wx, py, zPos, matGold, { parent: interiorGroup, cast: false });
      const canvas = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      canvas.rotation.y = wallSide < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      canvas.position.set(wx - wallSide * 0.11, py, zPos);
      canvas.userData.noMerge = true;
      interiorGroup.add(canvas);
    }

    // 1) Vincent van Gogh — La Nuit étoilée sur le Rhône (1888, ratio 800/620 = 1.29) — Mur Ouest
    hangOrsayPainting(matNuitEtoilee, 4.6, 3.56, -1, -26.4);
    // 2) Édouard Manet — Le Déjeuner sur l'herbe (1863, ratio 800/631 = 1.27) — Mur Ouest
    hangOrsayPainting(matManetDejeuner, 4.42, 3.48, -1, -19.2);
    // 3) Pierre-Auguste Renoir — Bal du moulin de la Galette (1876, ratio 800/596 = 1.34) — Mur Est
    hangOrsayPainting(matMoulinGalette, 4.8, 3.58, 1, -26.4);
    // 4) Claude Monet — Les Coquelicots (1873, ratio 800/610 = 1.31) — Mur Est
    hangOrsayPainting(matCoquelicots, 4.5, 3.44, 1, -19.2);
  }

  // Éclairage intérieur dynamique (3 lumières locales actives uniquement en LOD 0)
  const naveLightW = new THREE.PointLight(0xfff1d2, 2.2, 95, 1.3);
  naveLightW.position.set(-22, 16.5, 0);
  interiorGroup.add(naveLightW);
  interiorLights.push({ light: naveLightW, base: 1.5, night: 3.6 });

  const naveLightE = new THREE.PointLight(0xffe7ba, 2.2, 95, 1.3);
  naveLightE.position.set(36, 16.5, 0);
  interiorGroup.add(naveLightE);
  interiorLights.push({ light: naveLightE, base: 1.5, night: 3.8 });

  const impLight = new THREE.PointLight(0xfff8ec, 2.2, 42, 1.4);
  impLight.position.set(-71.0, 29.2, -23.5);
  interiorGroup.add(impLight);
  interiorLights.push({ light: impLight, base: 2.0, night: 3.2 });

  // Colliders murs extérieurs (passage piéton libre côté Parvis Bellechasse -X, z ∈ [-9, +9] !)
  registerLocalBoxCollider(0, -HALF_Z + 1.2, HALF_X, 2.2);
  registerLocalBoxCollider(0, HALF_Z - 1.2, HALF_X, 2.2);
  registerLocalBoxCollider(HALF_X - 1.5, 0, 2.5, HALF_Z);
  registerLocalBoxCollider(-HALF_X + 1.5, -23.5, 2.5, 12.0);
  registerLocalBoxCollider(-HALF_X + 1.5, 23.5, 2.5, 12.0);

  // Fusion statique par matériau (garde le nombre de draw calls minimal !)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(interiorGroup);
  mergeStaticGroupByMaterial(envGroup);

  function getFloorHeightAt(wx, wz) {
    const { lx, lz } = worldToOrsayLocal(wx, wz);
    if (Math.abs(lx) < HALF_X - 2 && Math.abs(lz) < NAVE_HALF_Z) {
      if (lx > 50) return 3.15;
      if (lx > 38) return 0.30 + ((lx - 38) / 12) * 2.85;
      return 0.30;
    }
    return 0.04;
  }

  // ==========================================================================
  // 7. VISITE GUIDÉE AUDIO 360° & 7 POINTS D'INTÉRÊT DU MUSÉE D'ORSAY
  // ==========================================================================
  const introChapter = {
    id: 'orsay-intro-360',
    title: "Histoire du Musée d'Orsay — Tour 360°",
    era: '1898 – 1900 (Victor Laloux) • 1986 (Gae Aulenti)',
    location: 'Survol panoramique • Quai Anatole-France, 7e arr.',
    history:
      "Inaugurée pour l'Exposition universelle de 1900 par l'architecte Victor Laloux, la gare d'Orsay fut le premier terminus ferroviaire électrifié du monde. Sauvé de la démolition dans les années 1970 et métamorphosé en 1986 par Gae Aulenti, ce palais Beaux-Arts abrite aujourd'hui la plus riche collection impressionniste et post-impressionniste au monde.",
    anecdote:
      "Pour s'harmoniser avec le Louvre juste en face de la Seine, Victor Laloux habilla l'immense charpente métallique de 12 000 tonnes de la gare d'une somptueuse façade en pierre de taille — plus lourde en métal que la Tour Eiffel !",
    voiceover:
      "Bienvenue au Musée d'Orsay, joyau de l'architecture Beaux-Arts posé face au Jardin des Tuileries et au Louvre sur la rive gauche de la Seine. " +
      "Ancienne gare ferroviaire inaugurée pour l'Exposition universelle de 1900, sa spectaculaire nef vitrée de 138 mètres abrite aujourd'hui les plus grands chefs-d'œuvre de Van Gogh, Renoir, Monet, Degas et Rodin. " +
      "Découvrons ensemble ses sept grands points d'intérêt, du parvis des Continents jusqu'à la célèbre horloge translucide du 5e étage.",
  };

  function makePoi(spec) {
    return {
      ...spec,
      markerPos: orsayLocalToWorld(...spec.localMarker),
      cameraPos: orsayLocalToWorld(...spec.localCam),
      target: orsayLocalToWorld(...spec.localTarget),
      fpsPos: orsayLocalToWorld(...spec.localFps),
    };
  }

  const pois = [
    makePoi({
      id: 'orsay-facade-seine',
      index: 1,
      shortTitle: 'Façade Seine & Horloges',
      title: 'La Façade Beaux-Arts sur la Seine & les Horloges Monumentales',
      era: '1898 – 1900 • Victor Laloux',
      location: 'Façade Nord • Quai Anatole-France',
      localMarker: [0, 22, -37],
      localCam: [-94, 42, -124],
      localTarget: [-4, 16, -12],
      localFps: [-26, 1.85, -42],
      history:
        "Longue de 176 mètres face au Louvre, la façade sur Seine rythme sept immenses baies cintrées vitrées encadrées de pilastres corinthiens et flanquées de deux pavillons mansardés arborant les célèbres horloges monumentales dorées.",
      anecdote:
        "Regardez sous la corniche : les grands médaillons gravés au-dessus des arches rappellent toujours les destinations historiques de la compagnie Paris-Orléans — Orléans, Tours, Bordeaux, Nantes et Toulouse !",
    }),
    makePoi({
      id: 'orsay-parvis-statues',
      index: 2,
      shortTitle: 'Parvis, Marquise & Continents',
      title: 'Le Parvis Bellechasse, la Marquise 1900 & les Statues de Bronze',
      era: '1878 (Exposition universelle) • 1900 (Marquise)',
      location: 'Parvis Ouest • Esplanade Valéry-Giscard-d’Estaing',
      localMarker: [-101, 5, 0],
      localCam: [-136, 18, -56],
      localTarget: [-88, 7, -4],
      localFps: [-110, 1.85, -18],
      history:
        "Devant l'élégante marquise 1900 en fer forgé et verre, l'esplanade rassemble les six allégories des Continents et le trio animalier en bronze — le Rhinocéros de Jacquemart, le Cheval de Rouillard et le Jeune Éléphant de Frémiet.",
      anecdote:
        "Ces neuf bronzes monumentaux ne datent pas de la gare d'Orsay : ils avaient été coulés pour la grande cascade du Palais du Trocadéro lors de l'Exposition universelle de 1878 !",
    }),
    makePoi({
      id: 'orsay-verriere',
      index: 3,
      shortTitle: 'Grande Verrière 1900',
      title: 'La Grande Verrière Métallique en Berceau (35 000 m² de verre)',
      era: '1900 • 12 000 tonnes de charpente métallique',
      location: 'Toiture • Surplombant la Grande Nef',
      localMarker: [0, 35, 0],
      localCam: [108, 62, -96],
      localTarget: [0, 22, 0],
      localFps: [-72, 2.0, -40],
      history:
        "Longue de 128 mètres pour 38 mètres de portée et 33 mètres de hauteur sous clé, l'immense voûte en berceau d'Orsay baigne l'ancienne halle ferroviaire d'une lumière naturelle zénithale idéale pour admirer la sculpture du XIXe siècle.",
      anecdote:
        "On utilisait alors 12 000 tonnes de métal pour édifier cette gare, soit presque deux fois le poids de la charpente métallique de la Tour Eiffel (7 300 tonnes) construite onze ans plus tôt !",
    }),
    makePoi({
      id: 'orsay-grande-nef',
      index: 4,
      shortTitle: 'La Grande Nef (Intérieur)',
      title: 'La Grande Nef & l’Allée Centrale des Sculptures',
      era: '1900 / 1986 • Scénographie de Gae Aulenti',
      location: 'Intérieur • Rez-de-chaussée de la Nef (138 m)',
      localMarker: [-10, 8, 0],
      localCam: [-52, 8.8, 1.5],
      localTarget: [42, 11.5, 0],
      localFps: [-44, 1.9, 0],
      history:
        "À l'emplacement exact des seize anciennes voies ferrées, l'architecte italienne Gae Aulenti a sculpté en 1986 une majestueuse avenue muséale en pierre de Bourgogne bordée de galeries latérales et peuplée des grands marbres et bronzes de Carpeaux, Rodin et Rude.",
      anecdote:
        "Chaque jour, plus de 10 000 visiteurs parcourent cette nef baignée de lumière — l'un des espaces muséaux intérieurs les plus spectaculaires du monde !",
    }),
    makePoi({
      id: 'orsay-horloge-nef',
      index: 5,
      shortTitle: 'Grande Horloge Dorée (Nef)',
      title: 'La Grande Horloge Dorée de la Nef (7,4 m de diamètre)',
      era: '1900 • Décor Beaux-Arts de Victor Laloux',
      location: 'Intérieur • Fond Est de la Grande Nef',
      localMarker: [61, 18, 0],
      localCam: [20, 14.5, -9.5],
      localTarget: [62, 17.5, 0],
      localFps: [30, 1.9, 0],
      history:
        "Perchée à près de dix-huit mètres au-dessus de l'escalier monumental Est, la somptueuse horloge dorée de la nef guidait jadis les voyageurs en partance vers le Sud-Ouest ; son cartouche rayonnant reste l'emblème absolu du musée.",
      anecdote:
        "Au sommet de son cadran monumental, les chiffres romains et les aiguilles en fer forgé rythment toujours le temps exact de Paris au cœur de la nef !",
    }),
    makePoi({
      id: 'orsay-galerie-horloge',
      index: 6,
      shortTitle: '5e Étage : L’Horloge sur Seine',
      title: 'Salle de l’Horloge Translucide — Vue sur la Seine & les Tuileries',
      era: '1900 / 1986 • 5e étage (Pavillon Nord-Ouest)',
      location: 'Intérieur • 5e étage, Galerie des Impressionnistes',
      localMarker: [-71, 26.5, -34],
      localCam: [-71.0, 25.4, -14.2],
      localTarget: [-71.0, 26.2, -35.0],
      localFps: [-71.0, 23.8, -18.0],
      history:
        "Au 5e étage, la célèbre verrière-horloge translucide du Pavillon Nord-Ouest offre l'un des cadrages les plus photographiés de Paris : ses chiffres romains en contre-jour découpent la Seine, le Jardin des Tuileries, le Louvre et jusqu'au Sacré-Cœur au loin !",
      anecdote:
        "Cette salle baignée de lumière du Nord constitue le cœur de la Galerie des Impressionnistes, encadrée par les toiles mythiques de Vincent van Gogh, Auguste Renoir et Claude Monet.",
    }),
    makePoi({
      id: 'orsay-impressionnistes',
      index: 7,
      shortTitle: 'Chefs-d’œuvre (Van Gogh / Renoir)',
      title: 'Galerie des Impressionnistes : Van Gogh, Renoir & Monet',
      era: '1873 – 1889 • Impressionnisme & Post-Impressionnisme',
      location: 'Intérieur • 5e étage, Cimaises des Chefs-d’œuvre',
      localMarker: [-78.5, 25.5, -24],
      localCam: [-66.8, 25.2, -23.0],
      localTarget: [-79.0, 25.2, -23.4],
      localFps: [-69.0, 23.8, -23.0],
      history:
        "Les cimaises du 5e étage réunissent des icônes absolues de l'histoire de l'art : La Nuit étoilée sur le Rhône (1888) et l'Autoportrait (1889) de Vincent van Gogh dialoguent face au Bal du moulin de la Galette (1876) de Renoir et aux Coquelicots (1873) de Claude Monet.",
      anecdote:
        "En 1874, lorsque Monet, Renoir, Degas et Pissarro exposèrent pour la première fois hors du Salon officiel, un critique moqueur baptisa leur mouvement « impressionnisme » — aujourd'hui la collection la plus admirée d'Orsay !",
    }),
  ];

  // --- ANIMATION & LOD DYNAMIQUE ---
  let currentLod = 0;
  let animTime = 0;

  function setLodLevel(level) {
    if (level === currentLod) return;
    currentLod = level;
    interiorGroup.visible = level === 0;
    envGroup.visible = level <= 1;
    animGroup.visible = level === 0;
  }

  function update(dt, nightFactor, glassGlow, isActiveMonument) {
    animTime += Math.min(dt, 0.05);

    if (animGroup.visible) {
      // Heure réelle fluide + légère avance continue pour un cadran vivant
      const now = new Date();
      const minutes = now.getMinutes() + (now.getSeconds() + animTime * 0.25) / 60;
      const hours = (now.getHours() % 12) + minutes / 60;
      const minAngle = -(minutes / 60) * Math.PI * 2;
      const hourAngle = -(hours / 12) * Math.PI * 2;
      for (let i = 0; i < clockHandRigs.length; i++) {
        clockHandRigs[i].minPivot.rotation.z = minAngle;
        clockHandRigs[i].hourPivot.rotation.z = hourAngle;
      }
    }

    // Illumination nocturne dorée de la grande verrière et des 3 horloges
    matVaultGlass.emissiveIntensity = 0.06 + glassGlow * 0.58 + (isActiveMonument ? 0.05 : 0);
    matArchGlass.emissiveIntensity = 0.08 + glassGlow * 0.65;
    matClockOpaque.emissiveIntensity = 0.22 + nightFactor * 1.15;
    matClockTranslucent.emissiveIntensity = 0.16 + nightFactor * 0.95;
    matGold.emissiveIntensity = 0.12 + nightFactor * 0.35;
    matLampGlow.emissiveIntensity = 0.40 + nightFactor * 2.4;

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
      minX: ORSAY_WORLD_POS.x - 140,
      maxX: ORSAY_WORLD_POS.x + 130,
      minZ: ORSAY_WORLD_POS.z - 110,
      maxZ: ORSAY_WORLD_POS.z + 110,
    },
    getFloorHeightAt,
    fpsSpawnPos: orsayLocalToWorld(-110, 1.85, -18),
    fpsSpawnTarget: orsayLocalToWorld(-60, 14, -4),
    setLodLevel,
    update,
  };
}
