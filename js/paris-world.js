import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from './perf-manager.js';
import { buildOsmBuildingsGroup, buildOsmStreetsGroup, buildOsmWaterGroup } from './paris-osm.js';
import { buildBirHakeimComplex } from './monuments/bir-hakeim.js';
import {
  MONUMENTS,
  SEINE_POINTS,
  BRIDGES,
  gpsToMeters,
  getParisElevation,
  distanceToPolyline,
} from './paris-data.js';

/**
 * ============================================================================
 * SOCLE PARIS 3D À L'ÉCHELLE RÉELLE 1:1
 * - Terrain topographique de Paris (16 km × 14 km) avec relief naturel
 * - La Seine et ses quais + Île de la Cité & Île Saint-Louis + 8 grands ponts
 * - Axe historique Louvre – Tuileries – Concorde – Champs-Élysées – Étoile
 * - Jardin du Luxembourg & Bois de Boulogne
 * - ~2 200 îlots Haussmanniens simplifiés via 2 THREE.InstancedMesh (60 FPS)
 * - Silhouettes LOD reconnaissables des 10 monuments parisiens à venir
 * - 5 Bateaux-Mouches animés naviguant sur la Seine
 * ============================================================================
 */

function createCityHaussmannLODTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Pierre de taille lutétienne claire et lumineuse
  ctx.fillStyle = '#e8dfc9';
  ctx.fillRect(0, 0, w, h);

  // Assises horizontales fines
  ctx.fillStyle = 'rgba(110, 96, 76, 0.14)';
  for (let y = 0; y < h - 80; y += 18) {
    ctx.fillRect(0, y, w, 1.5);
  }

  // Rez-de-chaussée commerçant parisien
  ctx.fillStyle = '#3b342d';
  ctx.fillRect(0, h - 78, w, 78);
  for (let col = 0; col < 5; col++) {
    const sx = col * 100 + 14;
    ctx.fillStyle = '#252c34';
    ctx.fillRect(sx, h - 66, 76, 62);
    ctx.fillStyle = 'rgba(220, 185, 128, 0.28)';
    ctx.fillRect(sx + 6, h - 60, 64, 34);
  }

  // 5 étages de fenêtres françaises encadrées de pierre claire + balcons filants
  const rows = 5;
  const cols = 8;
  const cw = w / cols;
  for (let r = 0; r < rows; r++) {
    const fy = 20 + r * 80;
    ctx.fillStyle = '#d4c9b2';
    ctx.fillRect(0, fy + 66, w, 4);
    for (let col = 0; col < cols; col++) {
      const fx = col * cw + 14;
      ctx.fillStyle = '#f3ede2';
      ctx.fillRect(fx - 3, fy - 3, cw - 22, 60);
      ctx.fillStyle = '#293949';
      ctx.fillRect(fx, fy, cw - 28, 54);
      ctx.fillStyle = '#e5ded0';
      ctx.fillRect(fx + (cw - 28) * 0.5 - 1, fy, 2, 54);
      ctx.fillRect(fx, fy + 22, cw - 28, 2);
      ctx.fillStyle = '#262a2e';
      ctx.fillRect(fx - 1, fy + 44, cw - 26, 9);
    }
    if (r === 0 || r === 3) {
      ctx.fillStyle = '#262a2e';
      ctx.fillRect(0, fy + 48, w, 6);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCityHaussmannEmissiveTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, w, h);

  // Vitrines commerçantes chaudes (60 % allumées)
  for (let col = 0; col < 5; col++) {
    if (col % 5 === 2) continue;
    const sx = col * 100 + 20;
    ctx.fillStyle = col % 2 === 0 ? '#ffd89c' : '#ffba66';
    ctx.fillRect(sx, h - 60, 64, 34);
  }

  // ~38 % des fenêtres d'appartements illuminées la nuit
  const rows = 5;
  const cols = 8;
  const cw = w / cols;
  const glowTones = ['#ffd89c', '#ffba66', '#ffe9c4'];
  for (let r = 0; r < rows; r++) {
    const fy = 20 + r * 80;
    for (let col = 0; col < cols; col++) {
      const hVal = (r * 17 + col * 31 + r * col * 7) % 13;
      if (hVal >= 5) continue;
      const fx = col * cw + 14;
      ctx.fillStyle = glowTones[hVal % glowTones.length];
      ctx.fillRect(fx + 2, fy + 3, cw - 32, 40);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createZincMansardTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Zinc gris-bleu parisien lumineux à joints debout
  ctx.fillStyle = '#7c8d9e';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 16) {
    ctx.fillStyle = '#637384';
    ctx.fillRect(x, 0, 2, s);
    ctx.fillStyle = '#93a4b5';
    ctx.fillRect(x + 2, 0, 1.5, s);
  }

  // Bande faîtière claire en haut (V ≈ 0.82..1.0)
  ctx.fillStyle = '#9aaabc';
  ctx.fillRect(0, 0, s, 44);
  ctx.fillStyle = '#5e6d7d';
  ctx.fillRect(0, 44, s, 4);

  // Petites lucarnes parisiennes stylisées sur le brisis
  for (let col = 0; col < 6; col++) {
    const lx = col * 42 + 12;
    ctx.fillStyle = '#d7ccb8';
    ctx.fillRect(lx - 2, 130, 18, 28);
    ctx.fillStyle = '#2d3b49';
    ctx.fillRect(lx + 1, 134, 12, 20);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMansardRoofGeometry() {
  const b = 0.5;
  const tx = 0.34;
  const tz = 0.28;
  const b0 = [-b, -0.5, b];
  const b1 = [b, -0.5, b];
  const b2 = [b, -0.5, -b];
  const b3 = [-b, -0.5, -b];
  const t0 = [-tx, 0.5, tz];
  const t1 = [tx, 0.5, tz];
  const t2 = [tx, 0.5, -tz];
  const t3 = [-tx, 0.5, -tz];

  const pos = [];
  const uv = [];
  const pushQuad = (a, bPt, cPt, dPt, ua, va, ub, vb, uc, vc, ud, vd) => {
    pos.push(...a, ...bPt, ...cPt, ...a, ...cPt, ...dPt);
    uv.push(ua, va, ub, vb, uc, vc, ua, va, uc, vc, ud, vd);
  };

  // 4 pans brisis inclinés (CCW vus de l'extérieur) + terrasson supérieur
  pushQuad(b0, b1, t1, t0, 0, 0, 1, 0, 0.85, 0.78, 0.15, 0.78);
  pushQuad(b1, b2, t2, t1, 0, 0, 1, 0, 0.85, 0.78, 0.15, 0.78);
  pushQuad(b2, b3, t3, t2, 0, 0, 1, 0, 0.85, 0.78, 0.15, 0.78);
  pushQuad(b3, b0, t0, t3, 0, 0, 1, 0, 0.85, 0.78, 0.15, 0.78);
  pushQuad(t0, t1, t2, t3, 0, 0.84, 1, 0.84, 1, 1, 0, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function createParisGroundTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Texture minérale homogène de pierre / granit urbain parisien (aucune fausse route peinte)
  ctx.fillStyle = '#b7b0a2';
  ctx.fillRect(0, 0, size, size);

  const cell = 32;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const n = (((x * 17 + y * 31) >> 4) % 10) - 5;
      ctx.fillStyle = `rgb(${182 + n}, ${176 + n}, ${163 + n})`;
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    }
  }

  for (let i = 0; i < 4200; i++) {
    const x = (i * 197) % size;
    const y = (i * 353 + Math.floor(i / 25) * 11) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.055)' : 'rgba(35,32,28,0.055)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(96, 84);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createRiverRoadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#33363c';
  ctx.fillRect(0, 0, 256, 512);

  // Bordures claires de trottoir
  ctx.fillStyle = '#a8a090';
  ctx.fillRect(0, 0, 14, 512);
  ctx.fillRect(242, 0, 14, 512);

  // Ligne médiane discontinue
  ctx.fillStyle = 'rgba(235, 232, 224, 0.72)';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(125, y, 6, 32);
  }

  // Grain asphalte
  for (let i = 0; i < 1600; i++) {
    const x = (i * 131) % 256;
    const y = (i * 257) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMontparnasseTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Façades verre fumé bronze-ardoise avec léger dégradé de reflet céleste (jamais noir pur à l'ombre)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
  bgGrad.addColorStop(0, '#5a6a7d');
  bgGrad.addColorStop(0.45, '#465260');
  bgGrad.addColorStop(1, '#363f4b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 256, 512);

  // 32 niveaux par tuile (allèges bronze-anthracite + bandeaux vitrés bleutés)
  const floorH = 16;
  for (let row = 0; row < 32; row++) {
    const y = row * floorH;
    const isTechFloor = row === 9 || row === 22;
    // Allège structurelle sombre
    ctx.fillStyle = isTechFloor ? '#262d36' : '#2e3640';
    ctx.fillRect(0, y, 256, isTechFloor ? 10 : 5);
    // Bandeau de fenêtres avec reflets de ciel nuancés par travée
    if (!isTechFloor) {
      for (let col = 0; col < 16; col++) {
        const x = col * 16;
        const shine = ((row * 13 + col * 29) % 7) / 7;
        const r = Math.round(78 + shine * 34);
        const g = Math.round(96 + shine * 42);
        const b = Math.round(118 + shine * 48);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(x + 2, y + 6, 12, 9);
      }
    }
  }

  // Meneaux verticaux métalliques en aluminium brossé (signature visuelle de la Tour Montparnasse)
  for (let col = 0; col < 16; col++) {
    const x = col * 16;
    ctx.fillStyle = col % 4 === 0 ? '#788492' : '#5e6a76';
    ctx.fillRect(x, 0, col % 4 === 0 ? 2 : 1.2, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMontparnasseEmissiveTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 256, 512);

  const floorH = 16;
  for (let row = 0; row < 32; row++) {
    if (row === 9 || row === 22) continue;
    const y = row * floorH;
    const isTopDeck = row === 0 || row === 1;
    const floorLitProb = isTopDeck ? 0.92 : ((row * 19) % 5 === 0 ? 0.65 : 0.24);
    for (let col = 0; col < 16; col++) {
      const h = ((row * 37 + col * 73 + row * col * 11) % 100) / 100;
      if (h < floorLitProb) {
        ctx.fillStyle = isTopDeck ? '#ffe8b6' : (col % 3 === 0 ? '#ffd28e' : '#fff0cf');
        ctx.fillRect(col * 16 + 2, y + 6, 12, 8);
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function computeSplineNormals(points) {
  const normals = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    normals.push({ nx: -tz / len, nz: tx / len });
  }
  return normals;
}

// Crée un ruban horizontal continu entre offsetA et offsetB le long d'une polyline 2D
function createOffsetRibbonGeometry(points, offsetAFn, offsetBFn, yLevel, uvVScale = 24) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const normals = computeSplineNormals(points);

  let accumDist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const { nx, nz } = normals[i];
    if (i > 0) {
      accumDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    }
    const oa = typeof offsetAFn === 'function' ? offsetAFn(i, p) : offsetAFn;
    const ob = typeof offsetBFn === 'function' ? offsetBFn(i, p) : offsetBFn;

    positions.push(p.x + nx * oa, yLevel, p.z + nz * oa);
    positions.push(p.x + nx * ob, yLevel, p.z + nz * ob);
    uvs.push(0, accumDist / uvVScale);
    uvs.push(1, accumDist / uvVScale);

    if (i < points.length - 1) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// Crée un ruban de boulevard épousant le relief topographique de Paris (optionnellement en 2 bordures hors chaussée si innerHalfWidth > 0)
function createTerrainRibbonGeometry(points, halfWidth, yOffset = 0.02, uvVScale = 26, innerHalfWidth = 0) {
  const subdivided = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(segLen / 30));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      subdivided.push({ x: THREE.MathUtils.lerp(a.x, b.x, t), z: THREE.MathUtils.lerp(a.z, b.z, t) });
    }
  }
  subdivided.push(points[points.length - 1]);

  const positions = [];
  const uvs = [];
  const indices = [];
  const normals = computeSplineNormals(subdivided);
  const bands = innerHalfWidth > 0
    ? [[-halfWidth, -innerHalfWidth], [innerHalfWidth, halfWidth]]
    : [[-halfWidth, halfWidth]];

  let vStart = 0;
  for (let bIdx = 0; bIdx < bands.length; bIdx++) {
    const [offA, offB] = bands[bIdx];
    let accumDist = 0;
    for (let i = 0; i < subdivided.length; i++) {
      const p = subdivided[i];
      const { nx, nz } = normals[i];
      if (i > 0) accumDist += Math.hypot(p.x - subdivided[i - 1].x, p.z - subdivided[i - 1].z);

      const ax = p.x + nx * offA;
      const az = p.z + nz * offA;
      const bx = p.x + nx * offB;
      const bz = p.z + nz * offB;
      positions.push(ax, getParisElevation(ax, az) + yOffset, az);
      positions.push(bx, getParisElevation(bx, bz) + yOffset, bz);
      uvs.push(0, accumDist / uvVScale, 1, accumDist / uvVScale);

      if (i < subdivided.length - 1) {
        const base = vStart + i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    vStart += subdivided.length * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// Crée une ellipse/parc subdivisée épousant exactement le relief de Paris (zéro découpe sur les pentes !)
function createTerrainEllipseGeometry(cx, cz, rx, rz, rotY = 0, yOffset = 0.14, rings = 7, segs = 28) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const positions = [];
  const uvs = [];
  const indices = [];

  positions.push(cx, getParisElevation(cx, cz) + yOffset, cz);
  uvs.push(0.5, 0.5);

  for (let r = 1; r <= rings; r++) {
    const frac = r / rings;
    // Bord légèrement abaissé pour fondre l'herbe dans le relief sans marche ni z-fighting
    const edgeOff = r === rings ? yOffset * 0.45 : yOffset;
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const lx = Math.cos(a) * rx * frac;
      const lz = Math.sin(a) * rz * frac;
      const wx = cx + lx * cosR + lz * sinR;
      const wz = cz - lx * sinR + lz * cosR;
      positions.push(wx, getParisElevation(wx, wz) + edgeOff, wz);
      uvs.push(0.5 + 0.5 * frac * Math.cos(a), 0.5 + 0.5 * frac * Math.sin(a));
    }
  }

  for (let s = 0; s < segs; s++) {
    const cur = 1 + s;
    const next = 1 + ((s + 1) % segs);
    indices.push(0, next, cur);
  }
  for (let r = 1; r < rings; r++) {
    const r0 = 1 + (r - 1) * segs;
    const r1 = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const sNext = (s + 1) % segs;
      const i00 = r0 + s;
      const i01 = r0 + sNext;
      const i10 = r1 + s;
      const i11 = r1 + sNext;
      indices.push(i00, i01, i10, i01, i11, i10);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Crée un rectangle subdivisé épousant le relief (squares de quartier & cours jardins sur collines)
function createTerrainRectGeometry(cx, cz, w, d, rotY = 0, yOffset = 0.14, segs = 4) {
  const cosR = Math.cos(rotY);
  const sinR = Math.sin(rotY);
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz <= segs; iz++) {
    const vz = iz / segs;
    const lz = (vz - 0.5) * d;
    for (let ix = 0; ix <= segs; ix++) {
      const vx = ix / segs;
      const lx = (vx - 0.5) * w;
      const wx = cx + lx * cosR + lz * sinR;
      const wz = cz - lx * sinR + lz * cosR;
      positions.push(wx, getParisElevation(wx, wz) + yOffset, wz);
      uvs.push(vx, vz);
    }
  }
  const stride = segs + 1;
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const p00 = iz * stride + ix;
      const p10 = p00 + 1;
      const p01 = p00 + stride;
      const p11 = p01 + 1;
      indices.push(p00, p01, p10, p01, p11, p10);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Crée un mur de quai en 3D (paroi verticale immergée jusqu'à yBottom + trottoir plat jusqu'à outerOffset)
function createEmbankmentSideGeometry(points, innerFn, outerFn, yBottom, yTop, sideSign) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const normals = computeSplineNormals(points);

  let accumDist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const { nx, nz } = normals[i];
    if (i > 0) {
      accumDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    }
    const iw = (typeof innerFn === 'function' ? innerFn(i, p) : innerFn) * sideSign;
    const ow = (typeof outerFn === 'function' ? outerFn(i, p) : outerFn) * sideSign;
    const footW = iw - sideSign * 1.2;
    const skirtW = ow + sideSign * 2.0;

    // 4 sommets par station : pied immergé -> arête haute parapet -> bord extérieur quai -> jupe enfouie
    positions.push(p.x + nx * footW, yBottom, p.z + nz * footW);
    positions.push(p.x + nx * iw, yTop, p.z + nz * iw);
    positions.push(p.x + nx * ow, yTop, p.z + nz * ow);
    positions.push(p.x + nx * skirtW, -0.85, p.z + nz * skirtW);

    const vCoord = accumDist / 40;
    uvs.push(0.0, vCoord, 0.2, vCoord, 0.9, vCoord, 1.0, vCoord);

    if (i < points.length - 1) {
      const b0 = i * 4;
      const b1 = (i + 1) * 4;
      for (let k = 0; k < 3; k++) {
        indices.push(b0 + k, b0 + k + 1, b1 + k);
        indices.push(b0 + k + 1, b1 + k + 1, b1 + k);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// Crée une île fidèle à son vrai polygone GPS (dalle supérieure horizontale + murs de quai verticaux immergés)
function createPolygonIslandGeometry(ringPts, yBottom, yTop) {
  const shape = new THREE.Shape();
  ringPts.forEach((p, idx) => {
    // ShapeGeometry tournée de -PI/2 autour de X projette (x, y) -> (x, 0, -y)
    if (idx === 0) shape.moveTo(p.x, -p.z);
    else shape.lineTo(p.x, -p.z);
  });
  shape.closePath();

  const topGeo = new THREE.ShapeGeometry(shape);
  topGeo.rotateX(-Math.PI * 0.5);
  const topPos = topGeo.attributes.position;
  for (let i = 0; i < topPos.count; i++) {
    topPos.setY(i, yTop);
  }
  topGeo.computeVertexNormals();

  // Murs de quai verticaux périphériques (yBottom -> yTop)
  const wPos = [];
  const wUv = [];
  const wIdx = [];
  let accum = 0;
  const n = ringPts.length;
  for (let i = 0; i < n; i++) {
    const a = ringPts[i];
    const b = ringPts[(i + 1) % n];
    const segLen = Math.hypot(b.x - a.x, b.z - a.z);
    const base = i * 4;
    wPos.push(
      a.x, yBottom, a.z,
      b.x, yBottom, b.z,
      b.x, yTop, b.z,
      a.x, yTop, a.z
    );
    wUv.push(0, accum / 40, 0, (accum + segLen) / 40, 1, (accum + segLen) / 40, 1, accum / 40);
    wIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    accum += segLen;
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  wallGeo.setAttribute('uv', new THREE.Float32BufferAttribute(wUv, 2));
  wallGeo.setIndex(wIdx);
  wallGeo.computeVertexNormals();

  return { topGeo, wallGeo };
}


// Crée une île (Île de la Cité / Île Saint-Louis) avec parois verticales immergées tout autour
function createIslandWithWallsGeometry(points, halfWidthFn, yBottom, yTop) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const normals = computeSplineNormals(points);

  let accumDist = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const { nx, nz } = normals[i];
    if (i > 0) {
      accumDist += Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z);
    }
    const hw = typeof halfWidthFn === 'function' ? halfWidthFn(i, p) : halfWidthFn;
    // 4 sommets par coupe : pied gauche (-hw), quai gauche (-hw), quai droit (+hw), pied droit (+hw)
    positions.push(p.x - nx * (hw + 0.8), yBottom, p.z - nz * (hw + 0.8));
    positions.push(p.x - nx * hw, yTop, p.z - nz * hw);
    positions.push(p.x + nx * hw, yTop, p.z + nz * hw);
    positions.push(p.x + nx * (hw + 0.8), yBottom, p.z + nz * (hw + 0.8));

    const vCoord = accumDist / 40;
    uvs.push(0.0, vCoord, 0.15, vCoord, 0.85, vCoord, 1.0, vCoord);

    if (i < points.length - 1) {
      const b0 = i * 4;
      const b1 = (i + 1) * 4;
      for (let k = 0; k < 3; k++) {
        indices.push(b0 + k, b0 + k + 1, b1 + k);
        indices.push(b0 + k + 1, b1 + k + 1, b1 + k);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// Crée la géométrie d'eau de la Seine (u lateral 0..1 pour connaître la proximité des berges dans le shader)
function createRiverRibbonGeometry(points, halfWidthFn, yLevel) {
  return createOffsetRibbonGeometry(
    points,
    (i, p) => -(typeof halfWidthFn === 'function' ? halfWidthFn(i, p) : halfWidthFn),
    (i, p) => +(typeof halfWidthFn === 'function' ? halfWidthFn(i, p) : halfWidthFn),
    yLevel,
    120
  );
}

export function buildParisWorld(scene, osmAssets = null) {
  const useOsmCity = Boolean(osmAssets && osmAssets.buildingsBuf && osmAssets.streetsBuf);
  const useOsmWater = Boolean(useOsmCity && osmAssets.waterBuf);
  const worldGroup = new THREE.Group();
  worldGroup.name = 'ParisWorld1to1';
  scene.add(worldGroup);

  const emissiveNightMaterials = [];

  // Matériaux partagés Paris
  const matGround = new THREE.MeshStandardMaterial({
    map: createParisGroundTexture(),
    roughness: 0.94,
    metalness: 0.02,
  });

  // Shader GLSL animé de la Seine (vagues multi-octaves, Fresnel, reflet solaire & nocturne sans scintillement)
  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.45).normalize() },
      uNightFactor: { value: 0.0 },
      uSkyHorizon: { value: new THREE.Color(0xa6c4db) },
      uSkyZenith: { value: new THREE.Color(0x4779a8) },
      uFogColor: { value: new THREE.Color(0xcfdce8) },
      uFogDensity: { value: 0.00018 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uNightFactor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uFogColor;
      uniform float uFogDensity;

      varying vec3 vWorldPos;
      varying vec2 vUv;

      void main() {
        vec3 p = vWorldPos;
        float t = uTime;
        float camDist = length(cameraPosition - p);
        float detailFade = 1.0 - smoothstep(180.0, 2400.0, camDist);

        float w1 = sin(p.x * 0.16 + p.z * 0.11 + t * 1.35) * cos(p.z * 0.14 - t * 1.05);
        float w2 = sin(p.x * 0.38 - p.z * 0.27 + t * 2.1);
        float nxW = cos(p.x * 0.16 + p.z * 0.11 + t * 1.35) * 0.042 + cos(p.x * 0.38 - p.z * 0.27 + t * 2.1) * 0.026;
        float nzW = cos(p.x * 0.13 + p.z * 0.22 - t * 1.25) * 0.042 - cos(p.x * 0.38 - p.z * 0.27 + t * 2.1) * 0.024;
        vec3 N = normalize(vec3(nxW * detailFade, 1.0, nzW * detailFade));

        vec3 V = normalize(cameraPosition - p);
        float NoV = max(dot(N, V), 0.0);
        float fresnel = clamp(pow(1.0 - NoV, 3.2) * 0.85 + 0.06, 0.0, 1.0);

        vec3 R = reflect(-V, N);
        float rSky = clamp(R.y, 0.0, 1.0);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, pow(rSky, 0.65));

        float edgeDist = 0.58 + 0.36 * sin(p.x * 0.018 - p.z * 0.014);
        vec3 dayShallow = vec3(0.09, 0.24, 0.27);
        vec3 dayDeep = vec3(0.07, 0.19, 0.26);
        vec3 waterDay = mix(dayShallow, dayDeep, edgeDist) + vec3(0.015, 0.025, 0.025) * w1 * detailFade;
        vec3 waterNight = vec3(0.018, 0.04, 0.065);
        vec3 waterBody = mix(waterDay, waterNight, uNightFactor);

        vec3 col = mix(waterBody, skyRefl, fresnel * 0.72);

        vec3 L = normalize(uSunDir);
        float sunVis = smoothstep(-0.04, 0.15, L.y);
        float specPow = mix(115.0, 36.0, 1.0 - detailFade);
        float spec = pow(max(dot(R, L), 0.0), specPow);
        vec3 sunCol = mix(vec3(1.0, 0.68, 0.36), vec3(1.0, 0.96, 0.88), clamp(L.y * 2.6, 0.0, 1.0));
        col += sunCol * spec * sunVis * 1.15 * (0.45 + 0.55 * detailFade);

        // Reflets chauds des réverbères parisiens le long des quais la nuit
        float bankShimmer = (1.0 - edgeDist * 0.7) * uNightFactor * (0.45 + 0.55 * clamp(w1 + w2 * 0.5, 0.0, 1.0));
        col += vec3(1.0, 0.68, 0.3) * bankShimmer * 0.42;

        float fogFactor = clamp(1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist), 0.0, 1.0);
        col = mix(col, uFogColor, fogFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const matQuayStone = new THREE.MeshStandardMaterial({
    color: 0xbeb5a4,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  const matRiverRoad = new THREE.MeshStandardMaterial({
    map: createRiverRoadTexture(),
    roughness: 0.88,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const matRoadJunction = new THREE.MeshStandardMaterial({
    color: 0x33363c,
    roughness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
  });
  const matBridgeStone = new THREE.MeshStandardMaterial({
    color: 0xd9cfbc,
    roughness: 0.8,
  });
  const matParkLawn = new THREE.MeshStandardMaterial({
    color: 0x4b6e3b,
    roughness: 0.92,
  });
  const matParkPath = new THREE.MeshStandardMaterial({
    color: 0xd3c8b2,
    roughness: 0.88,
  });
  const matCanalWater = new THREE.MeshStandardMaterial({
    color: 0x24586a,
    roughness: 0.22,
    metalness: 0.32,
  });
  const matAvenueAsphalt = new THREE.MeshStandardMaterial({
    color: 0x3b3e44,
    roughness: 0.9,
  });
  const matParisWhite = new THREE.MeshStandardMaterial({
    color: 0xefeae0,
    roughness: 0.72,
  });
  const matLimestone = new THREE.MeshStandardMaterial({
    color: 0xded3be,
    roughness: 0.82,
  });
  const matSlate = new THREE.MeshStandardMaterial({
    color: 0x343e4c,
    roughness: 0.6,
    metalness: 0.2,
  });
  const matPatinaCopper = new THREE.MeshStandardMaterial({
    color: 0x4d7e6f,
    roughness: 0.48,
    metalness: 0.35,
  });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xd9a84e,
    roughness: 0.3,
    metalness: 0.82,
  });
  const matGlassLOD = new THREE.MeshStandardMaterial({
    color: 0x8db6cf,
    roughness: 0.16,
    metalness: 0.55,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
  });
  const matParisBrick = new THREE.MeshStandardMaterial({
    color: 0xa64434,
    roughness: 0.76,
    metalness: 0.04,
  });

  // Textures architecturales partagées pour enrichir les 51 monuments Découverte (+3 Draw Calls au total grâce à la fusion !)
  function createMonumentClassicalFacadeTexture() {
    const w = 512;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#f0e7d6');
    g.addColorStop(0.55, '#e5d9c3');
    g.addColorStop(1, '#d6c8ae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Assises de pierre & corniche supérieure
    ctx.strokeStyle = 'rgba(118, 104, 84, 0.22)';
    ctx.lineWidth = 1.2;
    for (let y = 0; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(0, 0, w, 34);
    ctx.fillStyle = '#bfb096';
    ctx.fillRect(0, 34, w, 8);
    // 4 travées classiques à 3 niveaux de fenêtres cintrées & pilastres
    const cols = 4;
    const cw = w / cols;
    const rowY = [70, 200, 348];
    const rowH = [96, 102, 118];
    for (let i = 0; i < cols; i++) {
      const bx = i * cw;
      const cx = bx + cw * 0.5;
      // Pilastre vertical clair
      ctx.fillStyle = '#f5eee0';
      ctx.fillRect(bx + 4, 46, 16, h - 54);
      ctx.fillStyle = 'rgba(98, 86, 68, 0.25)';
      ctx.fillRect(bx + 20, 46, 3, h - 54);
      for (let r = 0; r < 3; r++) {
        const fw = r === 2 ? 48 : 44;
        const fy = rowY[r];
        const fh = rowH[r];
        ctx.fillStyle = '#c9baa0';
        ctx.fillRect(cx - fw * 0.5 - 5, fy - 4, fw + 10, fh + 8);
        ctx.fillStyle = '#2e3844';
        ctx.fillRect(cx - fw * 0.5, fy + 14, fw, fh - 14);
        ctx.beginPath();
        ctx.arc(cx, fy + 16, fw * 0.5, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(215, 224, 232, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, fy);
        ctx.lineTo(cx, fy + fh);
        ctx.moveTo(cx - fw * 0.5, fy + fh * 0.48);
        ctx.lineTo(cx + fw * 0.5, fy + fh * 0.48);
        ctx.stroke();
      }
    }
    // Bandeaux d'étage
    ctx.fillStyle = '#f4ecdc';
    ctx.fillRect(0, 178, w, 12);
    ctx.fillRect(0, 322, w, 14);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function createGothicStainedGlassTexture() {
    const w = 256;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e5dbc7';
    ctx.fillRect(0, 0, w, h);
    const bays = 4;
    const bw = w / bays;
    for (let i = 0; i < bays; i++) {
      const bx = i * bw;
      const cx = bx + bw * 0.5;
      // Vitrail rayonnant bleu cobalt, rubis & or (type Sainte-Chapelle / Tour Saint-Jacques)
      const vg = ctx.createLinearGradient(0, 48, 0, h - 56);
      vg.addColorStop(0, '#d8a63c');
      vg.addColorStop(0.22, '#2448a8');
      vg.addColorStop(0.50, '#9c2238');
      vg.addColorStop(0.78, '#1e3e94');
      vg.addColorStop(1, '#c89432');
      ctx.fillStyle = vg;
      ctx.fillRect(bx + 10, 72, bw - 20, h - 128);
      ctx.beginPath();
      ctx.moveTo(bx + 10, 74);
      ctx.quadraticCurveTo(bx + 10, 36, cx, 24);
      ctx.quadraticCurveTo(bx + bw - 10, 36, bx + bw - 10, 74);
      ctx.closePath();
      ctx.fill();
      // Meneaux de pierre & résille plomb
      ctx.strokeStyle = '#d9ceb8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx, 32);
      ctx.lineTo(cx, h - 56);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(20, 18, 28, 0.45)';
      ctx.lineWidth = 1.5;
      for (let y = 92; y < h - 60; y += 34) {
        ctx.beginPath();
        ctx.moveTo(bx + 10, y);
        ctx.lineTo(bx + bw - 10, y);
        ctx.stroke();
      }
      // Petite rose en haut de lancette
      ctx.fillStyle = '#f2c85c';
      ctx.beginPath();
      ctx.arc(cx, 54, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Soubassement pierre en bas
    ctx.fillStyle = '#d4c7ae';
    ctx.fillRect(0, h - 56, w, 56);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  const texMonumentFacade = createMonumentClassicalFacadeTexture();
  const matMonumentFacade = new THREE.MeshStandardMaterial({
    map: texMonumentFacade,
    roughness: 0.78,
    metalness: 0.04,
  });
  const texGothicStained = createGothicStainedGlassTexture();
  const matGothicStainedGlass = new THREE.MeshStandardMaterial({
    map: texGothicStained,
    emissive: new THREE.Color(0x5268a8),
    emissiveMap: texGothicStained,
    emissiveIntensity: 0.35,
    roughness: 0.32,
    metalness: 0.15,
  });
  const matMoulinNeonRed = new THREE.MeshStandardMaterial({
    color: 0xd4222a,
    emissive: new THREE.Color(0xff2a36),
    emissiveIntensity: 0.35,
    roughness: 0.38,
    metalness: 0.12,
  });
  emissiveNightMaterials.push(matGothicStainedGlass, matMoulinNeonRed);

  function createPlaceDesVosgesFacadeTexture() {
    const w = 512;
    const h = 512;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    // Brique rosée / terre cuite douce Louis XIII (lumineuse & chaleureuse, jamais rouge sombre !)
    ctx.fillStyle = '#c8866e';
    ctx.fillRect(0, 0, w, h);
    // Assises subtiles de briques
    ctx.strokeStyle = 'rgba(240, 224, 206, 0.22)';
    ctx.lineWidth = 1;
    for (let y = 32; y < h * 0.72; y += 12) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Corniche supérieure en pierre blonde + bandeaux d'étage
    ctx.fillStyle = '#f2e8d5';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#cbbba0';
    ctx.fillRect(0, 28, w, 6);
    ctx.fillStyle = '#ede3cf';
    ctx.fillRect(0, 192, w, 14);
    ctx.fillRect(0, 356, w, 16);
    // Rez-de-chaussée : galerie complète en pierre blonde à arcades voûtées ouvertes !
    ctx.fillStyle = '#ebe1cc';
    ctx.fillRect(0, 368, w, h - 368);
    const bays = 4;
    const bw = w / bays;
    for (let i = 0; i < bays; i++) {
      const bx = i * bw;
      const cx = bx + bw * 0.5;
      // Chaînage vertical en pierre de taille (harpages Louis XIII aux angles de chaque travée)
      ctx.fillStyle = '#efe5d2';
      for (let qy = 36; qy < 356; qy += 28) {
        const qw = (qy / 28) % 2 === 0 ? 18 : 12;
        ctx.fillRect(bx, qy, qw, 24);
        ctx.fillRect(bx + bw - qw, qy, qw, 24);
      }
      // 2 étages nobles : hautes fenêtres françaises lumineuses à petits carreaux blancs & encadrement pierre
      [54, 218].forEach((fy) => {
        const fw = 52;
        const fh = 122;
        ctx.fillStyle = '#efe5d2';
        ctx.fillRect(cx - fw * 0.5 - 7, fy - 6, fw + 14, fh + 12);
        // Vitrage gris-bleu lumineux (reflet du ciel parisien)
        const wg = ctx.createLinearGradient(0, fy, 0, fy + fh);
        wg.addColorStop(0, '#5a6f85');
        wg.addColorStop(1, '#3b4b5e');
        ctx.fillStyle = wg;
        ctx.fillRect(cx - fw * 0.5, fy, fw, fh);
        // Meneaux blancs fins (petits carreaux Louis XIII)
        ctx.strokeStyle = '#f5efe2';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(cx, fy);
        ctx.lineTo(cx, fy + fh);
        ctx.moveTo(cx - fw * 0.5, fy + fh * 0.34);
        ctx.lineTo(cx + fw * 0.5, fy + fh * 0.34);
        ctx.moveTo(cx - fw * 0.5, fy + fh * 0.67);
        ctx.lineTo(cx + fw * 0.5, fy + fh * 0.67);
        ctx.stroke();
      });
      // Grande arcade voûtée en plein cintre au rez-de-chaussée
      const aw = 78;
      ctx.fillStyle = '#383430';
      ctx.fillRect(cx - aw * 0.5, 422, aw, h - 422);
      ctx.beginPath();
      ctx.arc(cx, 424, aw * 0.5, Math.PI, 0);
      ctx.fill();
      // Clef de voûte & voussoirs en pierre claire
      ctx.strokeStyle = '#d5c7ae';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, 424, aw * 0.5 + 3, Math.PI, 0);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  const texVosgesFacade = createPlaceDesVosgesFacadeTexture();
  const matVosgesFacade = new THREE.MeshStandardMaterial({
    map: texVosgesFacade,
    roughness: 0.78,
    metalness: 0.04,
  });
  const matVosgesSlate = new THREE.MeshStandardMaterial({
    color: 0x5c6e84,
    roughness: 0.62,
    metalness: 0.16,
  });

  // Voûte en berceau plein-cintre orientée vers +Y et extrudée exactement le long de Z (zéro erreur de rotation Euler !)
  function createArchVaultGeo(radius, length, segments = 16) {
    const s = new THREE.Shape();
    s.absarc(0, 0, radius, 0, Math.PI, false);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false, curveSegments: segments });
    geo.translate(0, 0, -length * 0.5);
    return geo;
  }

  // Helpers géométriques partagés pour façades à répétition UV 1:1, toits mansardés, frontons & statues équestres
  function createTiledBoxGeo(w, h, d, tileW = 24) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    const repD = Math.max(1, Math.round(d / tileW));
    const repW = Math.max(1, Math.round(w / tileW));
    // Faces 0,1 (+X/-X) : largeur = d ; Faces 2,3 (+Y/-Y) : pierre neutre ; Faces 4,5 (+Z/-Z) : largeur = w
    for (let i = 0; i < 8; i++) uv.setX(i, uv.getX(i) * repD);
    for (let i = 8; i < 16; i++) uv.setXY(i, 0.08, 0.96);
    for (let i = 16; i < 24; i++) uv.setX(i, uv.getX(i) * repW);
    uv.needsUpdate = true;
    return geo;
  }

  function createTiledCylGeo(rt, rb, h, seg, tileW = 24) {
    const geo = new THREE.CylinderGeometry(rt, rb, h, seg);
    const uv = geo.attributes.uv;
    const rep = Math.max(1, Math.round((2 * Math.PI * Math.max(rt, rb)) / tileW));
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * rep);
    uv.needsUpdate = true;
    return geo;
  }

  function addMonumentGableRoof(parent, w, h, d, x, y, z, mat, axis = 'x') {
    const s = new THREE.Shape();
    const span = axis === 'x' ? d : w;
    const len = axis === 'x' ? w : d;
    s.moveTo(-span * 0.5, 0);
    s.lineTo(span * 0.5, 0);
    s.lineTo(0, h);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
    if (axis === 'x') {
      geo.rotateY(Math.PI * 0.5);
      geo.translate(-len * 0.5, 0, 0);
    } else {
      geo.translate(0, 0, -len * 0.5);
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addEquestrianMonument(parent, x, y, z, rotY, matPed, matStat, scale = 1.0) {
    const eg = new THREE.Group();
    eg.position.set(x, y, z);
    eg.rotation.y = rotY;
    eg.scale.setScalar(scale);
    // Piédestal à gradins
    const b0 = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.2, 4.4), matPed);
    b0.position.y = 0.6;
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(5.0, 3.4, 3.2), matPed);
    b1.position.y = 2.9;
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.55, 3.6), matPed);
    b2.position.y = 4.8;
    // Cheval sculpté + cavalier royal
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 1.05), matStat);
    body.position.set(0, 6.45, 0);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 1.45, 7), matStat);
    neck.position.set(1.45, 7.45, 0);
    neck.rotation.z = -0.38;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 0.45), matStat);
    head.position.set(1.95, 7.95, 0);
    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.48, 1.9, 8), matStat);
    rider.position.set(-0.1, 7.85, 0);
    const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), matStat);
    rHead.position.set(-0.05, 9.0, 0);
    [[-1.1, -0.35], [-1.1, 0.35], [1.1, -0.35], [1.25, 0.35]].forEach(([lx, lz], idx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.45, 6), matStat);
      leg.position.set(lx, idx === 3 ? 5.9 : 5.65, lz);
      if (idx === 3) leg.rotation.z = -0.45;
      eg.add(leg);
    });
    eg.add(b0, b1, b2, body, neck, head, rider, rHead);
    parent.add(eg);
    return eg;
  }

  // Élargissement naturel autour de l'Île Saint-Louis (2), Île de la Cité (3) et Pont Neuf (4)
  const seineWidthFn = (i) => (i === 2 ? 146 : i === 3 ? 174 : i === 4 ? 142 : 74);

  // Bras Nord navigable (Bras Marie + Grand Bras entre Hôtel de Ville, Île Saint-Louis et Île de la Cité)
  const BRAS_MARIE_POINTS = [
    gpsToMeters(48.85135, 2.36034), // Pointe Est Île Saint-Louis
    gpsToMeters(48.85294, 2.35685), // Pont Marie
    gpsToMeters(48.85357, 2.35507), // Pont Louis-Philippe
    gpsToMeters(48.85492, 2.35161), // Pont d'Arcole / Hôtel de Ville
    gpsToMeters(48.85590, 2.34925), // Pont Notre-Dame
    gpsToMeters(48.85666, 2.34668), // Pont au Change
    gpsToMeters(48.85788, 2.34132), // Pont-Neuf (arche Nord)
  ];

  function getSeineDistAndHalfWidth(wx, wz) {
    let minSq = Infinity;
    let bestHw = 74;
    for (let i = 0; i < SEINE_POINTS.length - 1; i++) {
      const a = SEINE_POINTS[i];
      const b = SEINE_POINTS[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((wx - a.x) * dx + (wz - a.z) * dz) / lenSq));
      const px = a.x + t * dx;
      const pz = a.z + t * dz;
      const dSq = (wx - px) ** 2 + (wz - pz) ** 2;
      if (dSq < minSq) {
        minSq = dSq;
        bestHw = THREE.MathUtils.lerp(seineWidthFn(i), seineWidthFn(i + 1), t);
      }
    }
    return { dist: Math.sqrt(minSq), hw: bestHw };
  }

  /**
   * ==========================================================================
   * 1. GRAND TERRAIN TOPOGRAPHIQUE DE PARIS (16 000 m × 14 000 m) + LIT CREUSÉ
   * ==========================================================================
   */
  const tourEiffelCenter = gpsToMeters(48.8584, 2.2945); // (-3694, +556)
  const eiffelInvRot = -Math.atan2(136, 141);
  const cosEI = Math.cos(eiffelInvRot);
  const sinEI = Math.sin(eiffelInvRot);

  const garnierCenter = gpsToMeters(48.8720, 2.3316); // (-980, -956)
  const garnierInvRot = -Math.atan2(58, 178);
  const cosGI = Math.cos(garnierInvRot);
  const sinGI = Math.sin(garnierInvRot);
  const toGarnierLocal = (x, z) => {
    const dx = x - garnierCenter.x;
    const dz = z - garnierCenter.z;
    return {
      lx: dx * cosGI + dz * sinGI,
      lz: -dx * sinGI + dz * cosGI,
    };
  };

  const notreDameCenter = gpsToMeters(48.8530, 2.3499); // (+358, +1156)
  const ndRot = -0.6727;
  const cosND = Math.cos(ndRot);
  const sinND = Math.sin(ndRot);
  const toNotreDameLocal = (x, z) => {
    const dx = x - notreDameCenter.x;
    const dz = z - notreDameCenter.z;
    return {
      lx: dx * cosND - dz * sinND,
      lz: dx * sinND + dz * cosND,
    };
  };

  const segX = 320;
  const segZ = 280;
  const groundGeo = new THREE.PlaneGeometry(22000, 16000, segX, segZ);
  groundGeo.rotateX(-Math.PI * 0.5);
  const posAttr = groundGeo.attributes.position;
  const vCount = posAttr.count;
  const rawElevArr = new Float32Array(vCount);
  const jdpCenter = gpsToMeters(48.8439, 2.3598);
  const cosJdp = Math.cos(0.36);
  const sinJdp = Math.sin(0.36);

  const baseElevArr = new Float32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const wx = vx - 1800;
    const wz = vz - 200;

    const rawElev = getParisElevation(wx, wz);
    rawElevArr[i] = rawElev;
    // -0,09 m sur Paris plat (séparation nette sous l'eau OSM à +0,022 m et les rues OSM à +0,048..0,068 m)
    const slopeDip = 0.22 * THREE.MathUtils.smoothstep(rawElev, 0.20, 3.6);
    let elev = rawElev - 0.09 - slopeDip;

    // Dépression locale à -0,38 m (avec transition 18 m) sous les dalles basses Saint-Eustache, Tour Eiffel & Palais Garnier
    const eustRectD = Math.max(
      Math.min(
        Math.max(-144 - wx, wx - 140, -116 - wz, wz - 146),
        Math.max(-20 - wx, wx - 92, -156 - wz, wz + 116)
      ),
      0
    );
    const eustBlend = 1.0 - THREE.MathUtils.smoothstep(eustRectD, 0, 18);

    const edx = wx - tourEiffelCenter.x;
    const edz = wz - tourEiffelCenter.z;
    const elx = edx * cosEI + edz * sinEI;
    const elz = -edx * sinEI + edz * cosEI;
    const eiffRectD = Math.max(Math.abs(elx) - 248, -648 - elz, elz - 895, 0);
    const eiffBlend = 1.0 - THREE.MathUtils.smoothstep(eiffRectD, 0, 18);

    const { lx: glx, lz: glz } = toGarnierLocal(wx, wz);
    const garnierRectD = Math.max(Math.abs(glx - 6.5) - 46, -72 - glz, glz - 84, 0);
    const garnierBlend = 1.0 - THREE.MathUtils.smoothstep(garnierRectD, 0, 12);

    const localDepress = Math.max(eustBlend, eiffBlend, garnierBlend);
    elev = THREE.MathUtils.lerp(elev, rawElev - 0.38, localDepress);

    // Plateau plat sous tout le Jardin des Plantes (annule la pente Sainte-Geneviève côté Ouest -> zéro percée beige)
    const jdx = wx - jdpCenter.x;
    const jdz = wz - jdpCenter.z;
    const jlx = jdx * cosJdp - jdz * sinJdp;
    const jlz = jdx * sinJdp + jdz * cosJdp;
    const jdpRectD = Math.max(Math.abs(jlx - 6) - 210, Math.abs(jlz) - 148, 0);
    const jdpFlatBlend = 1.0 - THREE.MathUtils.smoothstep(jdpRectD, 0, 52);
    if (jdpFlatBlend > 0) {
      elev = THREE.MathUtils.lerp(elev, -0.32, jdpFlatBlend);
    }

    const { dist, hw } = getSeineDistAndHalfWidth(wx, wz);
    const dBrasMarie = distanceToPolyline(wx, wz, BRAS_MARIE_POINTS);
    if (!useOsmWater) {
      const inMain = dist < hw + 4;
      const inBras = dBrasMarie < 44;
      if (inMain || inBras) {
        elev = -5.8;
      } else {
        const bMain = dist < hw + 24 ? THREE.MathUtils.smoothstep(dist, hw + 4, hw + 24) : 1.0;
        const bBras = dBrasMarie < 66 ? THREE.MathUtils.smoothstep(dBrasMarie, 44, 66) : 1.0;
        const blend = Math.min(bMain, bBras);
        if (blend < 1.0) {
          elev = THREE.MathUtils.lerp(-5.8, elev, blend);
        }
      }
    } else {
      // En mode OSM, garantit qu'AUCUN sommet/triangle du terrain (notamment Bras Marie / Hôtel de Ville
      // influencé par le pied de la Montagne Sainte-Geneviève) ne perce jamais la surface d'eau OSM (+0,022 m)
      const bMain = THREE.MathUtils.smoothstep(dist, hw + 55, hw + 95);
      const bBras = THREE.MathUtils.smoothstep(dBrasMarie, 115, 160);
      const waterBlend = Math.min(bMain, bBras);
      if (waterBlend < 1.0) {
        elev = Math.min(elev, THREE.MathUtils.lerp(-0.18, elev, waterBlend));
      }
    }
    baseElevArr[i] = elev;
  }

  // Garde mathématique anti-convexité : garantit qu'AUCUN triangle du terrain ne remonte jamais au-dessus
  // de getParisElevation(x,z) au pied des collines (Quai de Montebello / Sainte-Geneviève, Montmartre, Étoile, Chaillot) !
  const cols = segX + 1;
  const convexDip = new Float32Array(vCount);
  for (let iz = 0; iz < segZ; iz++) {
    const row0 = iz * cols;
    const row1 = (iz + 1) * cols;
    for (let ix = 0; ix < segX; ix++) {
      const i00 = row0 + ix;
      const i10 = i00 + 1;
      const i01 = row1 + ix;
      const i11 = i01 + 1;
      if (rawElevArr[i00] + rawElevArr[i10] + rawElevArr[i01] + rawElevArr[i11] < 0.02) continue;

      const x00 = posAttr.getX(i00) - 1800;
      const z00 = posAttr.getZ(i00) - 200;
      const x11 = posAttr.getX(i11) - 1800;
      const z11 = posAttr.getZ(i11) - 200;
      const cx = (x00 + x11) * 0.5;
      const cz = (z00 + z11) * 0.5;

      const y00 = baseElevArr[i00];
      const y10 = baseElevArr[i10];
      const y01 = baseElevArr[i01];
      const y11 = baseElevArr[i11];

      let maxOver = 0;
      const oDiag = 0.5 * (y10 + y01) - (getParisElevation(cx, cz) - 0.06);
      if (oDiag > maxOver) maxOver = oDiag;
      const oTop = 0.5 * (y00 + y10) - (getParisElevation(cx, z00) - 0.06);
      if (oTop > maxOver) maxOver = oTop;
      const oBot = 0.5 * (y01 + y11) - (getParisElevation(cx, z11) - 0.06);
      if (oBot > maxOver) maxOver = oBot;
      const oLeft = 0.5 * (y00 + y01) - (getParisElevation(x00, cz) - 0.06);
      if (oLeft > maxOver) maxOver = oLeft;
      const oRight = 0.5 * (y10 + y11) - (getParisElevation(x11, cz) - 0.06);
      if (oRight > maxOver) maxOver = oRight;

      if (maxOver > 0) {
        if (maxOver > convexDip[i00]) convexDip[i00] = maxOver;
        if (maxOver > convexDip[i10]) convexDip[i10] = maxOver;
        if (maxOver > convexDip[i01]) convexDip[i01] = maxOver;
        if (maxOver > convexDip[i11]) convexDip[i11] = maxOver;
      }
    }
  }
  for (let i = 0; i < vCount; i++) {
    posAttr.setY(i, baseElevArr[i] - convexDip[i]);
  }
  groundGeo.computeVertexNormals();
  const parisGround = new THREE.Mesh(groundGeo, matGround);
  parisGround.position.set(-1800, 0, -200);
  parisGround.receiveShadow = true;
  worldGroup.add(parisGround);

  /**
   * ==========================================================================
   * 2. LA SEINE, QUAIS 3D, VOIES SUR BERGES, ÎLES MURÉES & GRANDS PONTS
   * ==========================================================================
   */
  const staticCityLandmarks = new THREE.Group();
  staticCityLandmarks.name = 'ParisStaticCityLandmarks';
  worldGroup.add(staticCityLandmarks);

  const citePts = [
    gpsToMeters(48.8576, 2.3408), // Square du Vert-Galant (pointe Ouest)
    gpsToMeters(48.8555, 2.3455), // Palais de Justice / Sainte-Chapelle
    gpsToMeters(48.8530, 2.3499), // Parvis & Notre-Dame
    gpsToMeters(48.8516, 2.3528), // Square Jean-XXIII (pointe Est)
  ];
  const stLouisPts = [
    { x: 665, z: 1274 },
    { x: 915, z: 1378 },
    { x: 1150, z: 1515 },
  ];

  if (useOsmWater) {
    // Vraie Seine, vraies îles (Île de la Cité, Île Saint-Louis, Île aux Cygnes), Canal Saint-Martin,
    // Bassin de l'Arsenal, Bassin de la Villette & tous les quais pierre 100 % OpenStreetMap 1:1 (2 Draw Calls !)
    const osmWater = buildOsmWaterGroup(osmAssets.waterBuf, { waterMat, matQuayStone });
    worldGroup.add(osmWater.group);

    // 4 pylônes monumentaux de 17 m + Pégases ailés dorés + 14 candélabres Belle Époque du Pont Alexandre-III
    // Calés au centimètre sur le vrai tablier OSM (way 14307 : (-2307.0, 47.5) -> (-2295.0, -101.5), halfW=9.2, parapet=±10.05 m)
    const a3Ax = -2307.0;
    const a3Az = 47.5;
    const a3Bx = -2295.0;
    const a3Bz = -101.5;
    const a3Dx = a3Bx - a3Ax;
    const a3Dz = a3Bz - a3Az;
    const a3Len = Math.hypot(a3Dx, a3Dz) || 1;
    const a3Ux = a3Dx / a3Len;
    const a3Uz = a3Dz / a3Len;
    const a3Nx = -a3Uz;
    const a3Nz = a3Ux;
    const a3Yaw = Math.atan2(a3Ux, a3Uz);
    [
      [a3Ax + a3Ux * 4.5 + a3Nx * 12.6, a3Az + a3Uz * 4.5 + a3Nz * 12.6, a3Yaw],
      [a3Ax + a3Ux * 4.5 - a3Nx * 12.6, a3Az + a3Uz * 4.5 - a3Nz * 12.6, a3Yaw],
      [a3Bx - a3Ux * 4.5 + a3Nx * 12.6, a3Bz - a3Uz * 4.5 + a3Nz * 12.6, a3Yaw + Math.PI],
      [a3Bx - a3Ux * 4.5 - a3Nx * 12.6, a3Bz - a3Uz * 4.5 - a3Nz * 12.6, a3Yaw + Math.PI],
    ].forEach(([px, pz, pyaw]) => {
      const pg = new THREE.Group();
      pg.position.set(px, 0, pz);
      pg.rotation.y = pyaw;
      // Socle rustique + fût cannelé 17 m + chapiteau corinthien + guirlandes dorées
      const b0 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.8, 5.2), matBridgeStone);
      b0.position.y = 1.9;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.4, 11.8, 3.4), matParisWhite);
      shaft.position.y = 9.6;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 4.4), matParisWhite);
      cap.position.y = 16.0;
      const frieze = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 3.8), matGold);
      frieze.position.y = 14.6;
      // Pégase ailé cabré & Renommée en bronze doré (4,8 m au sommet du pylône !)
      const pBody = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, 3.2), matGold);
      pBody.position.set(0, 18.2, 0.3);
      pBody.rotation.x = -0.35;
      const pNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.46, 1.7, 7), matGold);
      pNeck.position.set(0, 19.6, 1.4);
      pNeck.rotation.x = 0.45;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 2.6), matGold);
      wingL.position.set(-1.1, 19.6, -0.2);
      wingL.rotation.set(-0.25, -0.35, 0.42);
      const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 2.6), matGold);
      wingR.position.set(1.1, 19.6, -0.2);
      wingR.rotation.set(-0.25, 0.35, -0.42);
      const fame = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 2.5, 8), matGold);
      fame.position.set(0, 18.4, -1.2);
      pg.add(b0, shaft, cap, frieze, pBody, pNeck, wingL, wingR, fame);
      staticCityLandmarks.add(pg);
    });
    // 14 candélabres Art nouveau dorés posés exactement sur les 2 parapets en pierre du Pont Alexandre-III (±10,05 m)
    for (let k = 1; k <= 7; k++) {
      const t = k / 8;
      const archY = 1.05 + Math.pow(Math.sin(t * Math.PI), 0.30) * 7.1;
      [-10.05, 10.05].forEach((lat) => {
        const lx = a3Ax + a3Dx * t + a3Nx * lat;
        const lz = a3Az + a3Dz * t + a3Nz * lat;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 4.2, 6), matPatinaCopper);
        pole.position.set(lx, archY + 2.1, lz);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), matGold);
        globe.position.set(lx, archY + 4.4, lz);
        staticCityLandmarks.add(pole, globe);
      });
    }
  } else {
  // Berges 3D rive droite & rive gauche (repli procédural sans paris-osm-water.bin)
  [-1, 1].forEach((sideSign) => {
    const bankGeo = createEmbankmentSideGeometry(
      SEINE_POINTS,
      seineWidthFn,
      (i) => seineWidthFn(i) + 25,
      -5.8,
      0.20,
      sideSign
    );
    const bankMesh = new THREE.Mesh(bankGeo, matQuayStone);
    bankMesh.receiveShadow = true;
    staticCityLandmarks.add(bankMesh);

    // Voies sur berges courbes continues longeant les deux rives à niveau avec les avenues (y = +0,28 m)
    const roadGeo = createOffsetRibbonGeometry(
      SEINE_POINTS,
      (i) => sideSign * (seineWidthFn(i) + 5.5),
      (i) => sideSign * (seineWidthFn(i) + 19.5),
      0.28,
      22
    );
    const roadMesh = new THREE.Mesh(roadGeo, matRiverRoad);
    roadMesh.receiveShadow = true;
    staticCityLandmarks.add(roadMesh);
  });

  // Eau animée de la Seine nettement séparée du lit (-5,8 m) et des quais (+0,45 m)
  const riverGeo = createRiverRibbonGeometry(SEINE_POINTS, seineWidthFn, -2.2);
  const riverMesh = new THREE.Mesh(riverGeo, waterMat);
  riverMesh.frustumCulled = false;
  worldGroup.add(riverMesh);

  // Île de la Cité (repli procédural)
  const citeRingPts = [
    gpsToMeters(48.8577, 2.3396), // Pointe Ouest Vert-Galant
    gpsToMeters(48.8567, 2.3411), // Pont-Neuf sud
    gpsToMeters(48.8550, 2.3426), // Quai des Orfèvres Ouest
    gpsToMeters(48.8537, 2.3451), // Quai des Orfèvres / Pont Saint-Michel
    gpsToMeters(48.8533, 2.3471), // Quai du Marché-Neuf / Petit-Pont
    gpsToMeters(48.8523, 2.3497), // Parvis / Pont au Double
    gpsToMeters(48.8514, 2.3530), // Square Jean-XXIII / Pointe Est
    gpsToMeters(48.8528, 2.3524), // Quai aux Fleurs Est
    gpsToMeters(48.8542, 2.3495), // Quai aux Fleurs / Pont d'Arcole (laisse le Bras Marie ouvert !)
    gpsToMeters(48.8556, 2.3466), // Quai de la Corse / Pont Notre-Dame & Pont au Change
    gpsToMeters(48.8569, 2.3435), // Quai de l'Horloge / Conciergerie
    gpsToMeters(48.8578, 2.3416), // Pont-Neuf nord
  ];
  const { topGeo: citeTopGeo, wallGeo: citeWallGeo } = createPolygonIslandGeometry(citeRingPts, -5.8, 0.45);
  const citeMesh = new THREE.Mesh(citeTopGeo, matQuayStone);
  citeMesh.receiveShadow = true;
  const citeWallMesh = new THREE.Mesh(citeWallGeo, matQuayStone);
  citeWallMesh.receiveShadow = true;
  staticCityLandmarks.add(citeMesh, citeWallMesh);

  const stLouisGeo = createIslandWithWallsGeometry(stLouisPts, (i) => (i === 1 ? 60 : 32), -5.8, 0.45);
  const stLouisMesh = new THREE.Mesh(stLouisGeo, matQuayStone);
  stLouisMesh.receiveShadow = true;
  staticCityLandmarks.add(stLouisMesh);

  // Tous les ponts de Paris alignés au mètre près sur leurs vraies extrémités GPS OpenStreetMap
  // (le Pont d'Iéna est modélisé en haute fidélité dans tour-eiffel.js)
  const birHakeimC = gpsToMeters(48.8556, 2.2872);
  const OSM_EXACT_BRIDGES = [
    { name: 'Pont de Bercy',                  ax: 2254.8, az: 2775.0, bx: 2104.0, bz: 2884.1, width: 24 },
    { name: 'Pont Charles-de-Gaulle',         ax: 1677.2, az: 2376.5, bx: 1845.7, bz: 2252.6, width: 24 },
    { name: "Pont d'Austerlitz",              ax: 1475.6, az: 2116.4, bx: 1619.2, bz: 1992.0, width: 22 },
    { name: 'Pont de Sully',                  ax:  875.7, az: 1548.4, bx: 1191.0, bz: 1404.1, width: 20 },
    { name: 'Pont de la Tournelle',           ax:  734.5, az: 1472.5, bx:  794.9, bz: 1369.4, width: 18 },
    { name: 'Pont Marie',                     ax:  885.8, az: 1211.8, bx:  930.7, bz: 1131.0, width: 16 },
    { name: 'Pont Louis-Philippe',            ax:  662.7, az: 1104.4, bx:  716.5, bz: 1020.8, width: 16, iron: true },
    { name: 'Pont Saint-Louis',               ax:  534.8, az: 1193.5, bx:  601.7, bz: 1171.1, width: 14, pedestrian: true },
    { name: "Pont de l'Archevêché",           ax:  465.5, az: 1353.4, bx:  491.7, bz: 1290.1, width: 13 },
    { name: 'Pont au Double',                 ax:  243.8, az: 1218.0, bx:  259.9, bz: 1184.9, width: 15, pedestrian: true, iron: true },
    { name: "Pont d'Arcole",                  ax:  422.4, az:  832.6, bx:  389.0, bz:  918.2, width: 19, iron: true },
    { name: 'Petit-Pont - Cardinal-Lustiger', ax:  149.9, az: 1103.5, bx:  136.1, bz: 1140.5, width: 18 },
    { name: 'Pont Notre-Dame',                ax:  246.9, az:  854.7, bx:  280.0, bz:  750.6, width: 19 },
    { name: 'Pont Saint-Michel',              ax:  -51.9, az: 1057.2, bx:   -4.6, bz: 1018.8, width: 22 },
    { name: 'Pont au Change',                 ax:  156.5, az:  698.8, bx:  106.0, bz:  791.5, width: 22 },
    { name: 'Pont-Neuf',                      ax: -325.8, az:  798.1, bx: -191.7, bz:  558.4, width: 21 },
    { name: 'Pont des Arts',                  ax: -567.2, az:  621.4, bx: -519.1, bz:  477.7, width: 11, pedestrian: true, iron: true },
    { name: 'Pont du Carrousel',              ax: -914.4, az:  518.2, bx: -858.5, bz:  383.4, width: 22 },
    { name: 'Pont Royal',                     ax: -1125.3, az: 425.8, bx: -1082.2, bz: 300.9, width: 17 },
    { name: 'Passerelle Léopold-Sédar-Senghor', ax: -1516.0, az: 242.4, bx: -1455.6, bz: 114.9, width: 11, pedestrian: true, iron: true },
    { name: 'Pont de la Concorde',            ax: -1817.3, az: -63.5, bx: -1900.7, bz:  68.9, width: 26 },
    { name: 'Pont Alexandre-III',             ax: -2306.9, az:  47.4, bx: -2278.6, bz: -106.8, width: 40, ornate: true },
    { name: 'Pont des Invalides',             ax: -2528.8, az:  54.9, bx: -2541.9, bz: -93.6, width: 18 },
    { name: "Pont de l'Alma",                 ax: -3173.6, az:  65.3, bx: -3154.1, bz: -79.0, width: 26 },
    { name: 'Passerelle Debilly',             ax: -3483.8, az: 155.5, bx: -3548.9, bz:  31.1, width: 9, pedestrian: true, iron: true },
    {
      name: 'Pont de Bir-Hakeim',
      ax: birHakeimC.x - 62, az: birHakeimC.z - 58,
      bx: birHakeimC.x + 62, bz: birHakeimC.z + 58,
      width: 24,
      iron: true,
    },
  ];

  function isPointInCiteRing(x, z) {
    let inside = false;
    for (let i = 0, j = citeRingPts.length - 1; i < citeRingPts.length; j = i++) {
      const xi = citeRingPts[i].x;
      const zi = citeRingPts[i].z;
      const xj = citeRingPts[j].x;
      const zj = citeRingPts[j].z;
      const hit = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
      if (hit) inside = !inside;
    }
    return inside;
  }

  function isDryForBridge(x, z) {
    if (isPointInCiteRing(x, z)) return true;
    const { dist, hw } = getSeineDistAndHalfWidth(x, z);
    return dist >= hw + 5.0;
  }

  OSM_EXACT_BRIDGES.forEach((b) => {
    const rawDx = b.bx - b.ax;
    const rawDz = b.bz - b.az;
    const rawLen = Math.hypot(rawDx, rawDz) || 1;
    const ux = rawDx / rawLen;
    const uz = rawDz / rawLen;

    // Prolonge automatiquement chaque culée le long de l'axe GPS réel du pont jusqu'à la berge / île sèche (zéro vide d'eau !)
    let extA = 0;
    while (extA < 68 && !isDryForBridge(b.ax - ux * extA, b.az - uz * extA)) extA += 2;
    let extB = 0;
    while (extB < 68 && !isDryForBridge(b.bx + ux * extB, b.bz + uz * extB)) extB += 2;

    const ax = b.ax - ux * (extA + 6);
    const az = b.az - uz * (extA + 6);
    const bx = b.bx + ux * (extB + 6);
    const bz = b.bz + uz * (extB + 6);

    const dx = bx - ax;
    const dz = bz - az;
    const span = Math.hypot(dx, dz);
    const isShort = span < 88;
    const rotY = Math.atan2(dx, dz);
    const mx = (ax + bx) * 0.5;
    const mz = (az + bz) * 0.5;
    const deckY = isShort ? 6.50 : 6.65; // Dessous du tablier >= +5,82 m (>= 8,0 m au-dessus de l'eau -2,2 m)
    const roadY = deckY + 0.72;
    const stoneMat = b.iron ? matSlate : matBridgeStone;

    const bg = new THREE.Group();
    bg.position.set(mx, 0.0, mz);
    bg.rotation.y = rotY;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 1.35, span), stoneMat);
    deck.position.y = deckY;
    deck.castShadow = true;
    deck.receiveShadow = true;
    bg.add(deck);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(b.width - 3.0, 0.24, span + 1.0),
      b.pedestrian ? matParkPath : matAvenueAsphalt
    );
    road.position.y = roadY;
    bg.add(road);

    // Parapets latéraux
    [-b.width * 0.47, b.width * 0.47].forEach((ox) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.92, span), stoneMat);
      rail.position.set(ox, deckY + 1.08, 0);
      bg.add(rail);
    });

    // Courtes rampes d'approche aux extrémités rejoignant les quais / îles
    const rampSpan = isShort ? 8 : 13;
    const rampDrop = Math.max(0.4, roadY - 0.35);
    const rampLen = Math.hypot(rampSpan, rampDrop);
    const rampPitch = Math.atan2(rampDrop, rampSpan);
    [-1, 1].forEach((endSign) => {
      const zCenter = endSign * (span * 0.5 + rampSpan * 0.5);
      const rStone = new THREE.Mesh(new THREE.BoxGeometry(b.width, 1.05, rampLen), stoneMat);
      rStone.position.set(0, deckY - rampDrop * 0.5, zCenter);
      rStone.rotation.x = endSign * rampPitch;
      rStone.receiveShadow = true;
      bg.add(rStone);

      const rRoad = new THREE.Mesh(
        new THREE.BoxGeometry(b.width - 3.0, 0.22, rampLen + 0.4),
        b.pedestrian ? matParkPath : matAvenueAsphalt
      );
      rRoad.position.set(0, roadY - rampDrop * 0.5, zCenter);
      rRoad.rotation.x = endSign * rampPitch;
      bg.add(rRoad);
    });

    // Piliers ancrés dans le lit de la Seine — nombre impair d'arches (AUCUN pilier au centre t=0.5 !)
    const pierOffsets = isShort
      ? []
      : span < 130
        ? [-span * 0.24, span * 0.24]
        : [-span * 0.34, -span * 0.17, span * 0.17, span * 0.34];
    const pierH = deckY + 5.3;
    const pierMidY = (deckY - 0.5 - 5.8) * 0.5;
    pierOffsets.forEach((pz) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(b.width + 2.0, pierH, 4.4), matBridgeStone);
      pier.position.set(0, pierMidY, pz);
      bg.add(pier);
    });

    // Pont Alexandre-III : 4 pylônes dorés emblématiques
    if (b.ornate) {
      [[-b.width * 0.45, -span * 0.44], [b.width * 0.45, -span * 0.44], [-b.width * 0.45, span * 0.44], [b.width * 0.45, span * 0.44]].forEach(
        ([px, pz]) => {
          const pylon = new THREE.Mesh(new THREE.BoxGeometry(3.2, 14, 3.2), matBridgeStone);
          pylon.position.set(px, 9.0, pz);
          bg.add(pylon);
          const pegasus = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.8, 6), matGold);
          pegasus.position.set(px, 17.7, pz);
          bg.add(pegasus);
        }
      );
    }

    staticCityLandmarks.add(bg);
  });
  } // fin if (!useOsmWater)

  /**
   * ==========================================================================
   * 3. GRANDS PARCS & AXE HISTORIQUE (TUILERIES, CHAMPS-ÉLYSÉES, LUXEMBOURG, BOULOGNE)
   * ==========================================================================
   */
  function addFlatZone(w, d, cx, cz, mat, rotY = 0, y = 0.01) {
    // Épaisseur fine (0,04 m) pour rester strictement SOUS le niveau des routes OSM (0,048..0,064 m) !
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, d), mat);
    m.position.set(cx, y, cz);
    m.rotation.y = rotY;
    m.receiveShadow = true;
    staticCityLandmarks.add(m);
    return m;
  }

  // Jardin des Tuileries & Place de la Concorde (modélisés en haute fidélité dans buildConcordeAndTuileries ci-dessous)
  const tuileriesCenter = gpsToMeters(48.8635, 2.3275); // ~(-1280, -11)
  const axeAngle = Math.atan2(-240 - 240, -1960 - (-800)); // ~ -0.39 rad (~22° WNW)

  // Place de la Concorde & Obélisque de Louxor (modélisés en détail dans champs-elysees.js)
  const concorde = gpsToMeters(48.8656, 2.3212);

  // Repères géométriques de l'Avenue des Champs-Élysées (modélisée en détail dans champs-elysees.js)
  const arcCoords = gpsToMeters(48.8738, 2.2950);
  const rondPointCE = gpsToMeters(48.8692, 2.3095);
  const champsLen = Math.hypot(arcCoords.x - concorde.x, arcCoords.z - concorde.z);
  const champsAngle = Math.atan2(arcCoords.z - concorde.z, arcCoords.x - concorde.x);

  // Jardin du Luxembourg (à l'Ouest du Panthéon — pelouse conformée à la pente de Sainte-Geneviève + Palais du Sénat & Grand Bassin)
  const luxPos = gpsToMeters(48.8462, 2.3371);
  const luxLawn = new THREE.Mesh(createTerrainRectGeometry(luxPos.x, luxPos.z + 20, 420, 440, 0, 0.16, 12), matParkLawn);
  luxLawn.receiveShadow = true;
  staticCityLandmarks.add(luxLawn);
  const luxPathA = new THREE.Mesh(
    createTerrainRibbonGeometry([{ x: luxPos.x - 195, z: luxPos.z + 20 }, { x: luxPos.x + 195, z: luxPos.z + 20 }], 6, 0.24, 22),
    matParkPath
  );
  staticCityLandmarks.add(luxPathA);
  const luxPathB = new THREE.Mesh(
    createTerrainRibbonGeometry([{ x: luxPos.x, z: luxPos.z - 185 }, { x: luxPos.x, z: luxPos.z + 225 }], 6, 0.24, 22),
    matParkPath
  );
  staticCityLandmarks.add(luxPathB);
  const luxBasin = new THREE.Mesh(
    createTerrainEllipseGeometry(luxPos.x, luxPos.z + 15, 36, 36, 0, 0.28, 3, 8),
    matCanalWater
  );
  staticCityLandmarks.add(luxBasin);
  {
    // Palais du Luxembourg (Sénat — Salomon de Brosse, 1625) : façades classiques à bossages, 4 pavillons d'angle mansardés & Dôme Médicis !
    const senatY = getParisElevation(luxPos.x, luxPos.z - 135);
    const sg = new THREE.Group();
    sg.position.set(luxPos.x, senatY, luxPos.z - 135);
    // Corps principal & ailes en U en pierre de taille fenestrée
    const senatMain = new THREE.Mesh(createTiledBoxGeo(96, 20, 26, 22), matMonumentFacade);
    senatMain.position.set(0, 10, 0);
    sg.add(senatMain);
    addMonumentGableRoof(sg, 94, 6.2, 24, 0, 20, 0, matSlate, 'x');
    [-40, 40].forEach((wx) => {
      const wing = new THREE.Mesh(createTiledBoxGeo(18, 18.5, 56, 22), matMonumentFacade);
      wing.position.set(wx, 9.25, -20);
      sg.add(wing);
      addMonumentGableRoof(sg, 17, 5.2, 54, wx, 18.5, -20, matSlate, 'z');
    });
    // 4 Pavillons d'angle saillants à hauts toits d'ardoise à crête dorée
    [[-46, 12], [46, 12], [-46, -46], [46, -46]].forEach(([px, pz]) => {
      const pav = new THREE.Mesh(createTiledBoxGeo(20, 22.5, 20, 22), matMonumentFacade);
      pav.position.set(px, 11.25, pz);
      const pRoof = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 13.8, 8.8, 4), matSlate);
      pRoof.rotation.y = Math.PI * 0.25;
      pRoof.position.set(px, 26.8, pz);
      const pCrest = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.8, 1.2), matGold);
      pCrest.position.set(px, 31.4, pz);
      sg.add(pav, pRoof, pCrest);
    });
    // Pavillon central de l'Horloge (côté Jardin +Z) + Dôme octogonal Médicis & lanternon doré (40 m)
    const centPav = new THREE.Mesh(new THREE.BoxGeometry(24, 24.5, 30), matParisWhite);
    centPav.position.set(0, 12.25, 0);
    const ped = new THREE.Mesh(new THREE.ConeGeometry(12, 5.5, 3), matParisWhite);
    ped.position.set(0, 26.8, 14.5);
    ped.scale.set(1.2, 1, 0.25);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.5, 6.5, 8), matParisWhite);
    drum.position.set(0, 27.2, 0);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(8.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), matSlate);
    dome.scale.set(1, 1.22, 1);
    dome.position.set(0, 30.2, 0);
    const lant = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 5.5, 8), matGold);
    lant.position.set(0, 41.2, 0);
    // Galerie d'entrée côté rue de Vaugirard (-Z) + Grand Jet d'eau dans le Bassin octogonal
    const vaug = new THREE.Mesh(new THREE.BoxGeometry(68, 11, 8), matParisWhite);
    vaug.position.set(0, 5.5, -48);
    sg.add(centPav, ped, drum, dome, lant, vaug);
    staticCityLandmarks.add(sg);

    // Balustrade, miroir d'eau & jet central du Grand Bassin octogonal du Luxembourg
    const bY = getParisElevation(luxPos.x, luxPos.z + 15);
    const bRim = new THREE.Mesh(new THREE.CylinderGeometry(37.5, 38.5, 1.1, 8), matParisWhite);
    bRim.position.set(luxPos.x, bY + 0.55, luxPos.z + 15);
    const bWater = new THREE.Mesh(new THREE.CylinderGeometry(34.5, 34.5, 0.35, 8), matCanalWater);
    bWater.position.set(luxPos.x, bY + 1.02, luxPos.z + 15);
    const bJet = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 6.5, 8), matGlassLOD);
    bJet.position.set(luxPos.x, bY + 3.8, luxPos.z + 15);
    staticCityLandmarks.add(bRim, bWater, bJet);
  }

  // Bois de Boulogne (grand tapis forestier à l'extrême Ouest autour de la Fondation Louis Vuitton)
  const flvPos = gpsToMeters(48.8766, 2.2634);
  addFlatZone(1900, 2800, flvPos.x - 250, flvPos.z + 400, matParkLawn, 0, 0.01);

  // --- GRANDS BOULEVARDS, AVENUES RAYONNANTES, PLACES & ESPLANADE DES INVALIDES ---
  const boulevardSegments = [];
  const cityPlaces = [];
  const cityTreeCoords = [];

  function registerCityTree(tx, tz) {
    cityTreeCoords.push([tx, tz]);
  }

  function addCityBoulevard(pts, width, { trees = true } = {}) {
    addTerrainRibbon(pts, width, { trees });
  }

  function addTerrainRibbon(pts, width, { trees = true } = {}) {
    if (!useOsmCity) {
      const roadGeo = createTerrainRibbonGeometry(pts, width * 0.5, 0.05, 24);
      const rdMesh = new THREE.Mesh(roadGeo, matRiverRoad);
      rdMesh.receiveShadow = true;
      staticCityLandmarks.add(rdMesh);

      // Disques d'intersection sans pointillés aux sommets des boulevards (raccords lisses en coude / carrefour)
      for (let i = 0; i < pts.length; i++) {
        const pt = pts[i];
        const jDisc = new THREE.Mesh(
          new THREE.CylinderGeometry(width * 0.5, width * 0.5, 0.04, 18),
          matRoadJunction
        );
        jDisc.position.set(pt.x, getParisElevation(pt.x, pt.z) + 0.04, pt.z);
        jDisc.castShadow = false;
        jDisc.receiveShadow = true;
        staticCityLandmarks.add(jDisc);
      }
    }

    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const angle = Math.atan2(dz, dx);
      boulevardSegments.push({
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        dx,
        dz,
        lenSq: dx * dx + dz * dz || 1,
        halfW: width * 0.5,
        angle,
      });

      if (!useOsmCity && trees && len > 46) {
        const nx = -dz / len;
        const nz = dx / len;
        const treeOff = width * 0.5 + 2.4;
        const steps = Math.floor(len / 36);
        for (let k = 1; k < steps; k++) {
          const t = k / steps;
          if (t * len < 22 || (1 - t) * len < 22) continue;
          const mx = a.x + dx * t;
          const mz = a.z + dz * t;
          registerCityTree(mx + nx * treeOff, mz + nz * treeOff);
          registerCityTree(mx - nx * treeOff, mz - nz * treeOff);
        }
      }
    }
  }

  const trocaderoRingWorld = { x: -4088, z: 147 };
  const concBaseAngle = Math.atan2(concorde.z - arcCoords.z, concorde.x - arcCoords.x);
  const etoileSpoke = (k, dest, dist = 250) => {
    const th = concBaseAngle + k * (Math.PI / 6);
    const start = { x: Math.round(arcCoords.x + Math.cos(th) * 82), z: Math.round(arcCoords.z + Math.sin(th) * 82) };
    const mid = { x: Math.round(arcCoords.x + Math.cos(th) * dist), z: Math.round(arcCoords.z + Math.sin(th) * dist) };
    return [start, mid, dest];
  };
  const GRAND_AXES = [
    // Rue de Rivoli & Rue Saint-Antoine (du coin NE de Concorde jusqu'à Bastille)
    {
      width: 22,
      trees: false,
      pts: [
        { x: -1594, z: -304 },
        { x: -1220, z: -145 },
        { x: -480, z: 175 },
        { x: 185, z: 490 },
        gpsToMeters(48.8555, 2.3605),
        gpsToMeters(48.8532, 2.3692),
      ],
    },
    // Boulevard de Sébastopol & Boulevard de Strasbourg
    {
      width: 28,
      trees: true,
      pts: [gpsToMeters(48.8763, 2.3585), gpsToMeters(48.8665, 2.3522), gpsToMeters(48.8584, 2.3474)],
    },
    // Boulevard Saint-Michel (Rive Gauche : Saint-Michel -> Luxembourg -> Observatoire)
    {
      width: 26,
      trees: true,
      pts: [
        gpsToMeters(48.8532, 2.3440),
        gpsToMeters(48.8498, 2.3432),
        gpsToMeters(48.8458, 2.3418),
        gpsToMeters(48.8395, 2.3368),
      ],
    },
    // Les Grands Boulevards (Madeleine -> Opéra -> Bonne-Nouvelle -> République -> Bastille)
    {
      width: 30,
      trees: true,
      pts: [
        gpsToMeters(48.8698, 2.3245),
        gpsToMeters(48.8704, 2.3324),
        gpsToMeters(48.8722, 2.3405),
        gpsToMeters(48.8698, 2.3505),
        gpsToMeters(48.8674, 2.3638),
        gpsToMeters(48.8532, 2.3692),
      ],
    },
    // Boulevard Haussmann
    {
      width: 26,
      trees: true,
      pts: [gpsToMeters(48.8752, 2.3185), gpsToMeters(48.8732, 2.3320), gpsToMeters(48.8722, 2.3405)],
    },
    // Avenue de l'Opéra (raccordée jusqu'à Rivoli) & Rue Royale
    { width: 24, trees: false, pts: [gpsToMeters(48.8704, 2.3324), { x: -480, z: 175 }] },
    { width: 24, trees: true, pts: [gpsToMeters(48.8664, 2.3218), gpsToMeters(48.8698, 2.3245)] },
    // Rue de Turbigo (prolongement continu à 35° sans cassure depuis Saint-Eustache vers République)
    {
      width: 14,
      trees: true,
      pts: [{ x: 72, z: -138 }, { x: 86, z: -148 }, { x: 220, z: -242 }, { x: 527, z: -345 }, gpsToMeters(48.8674, 2.3638)],
    },
    // Axes sortants de Saint-Eustache / Quartier des Halles raccordés aux boulevards (zéro cul-de-sac)
    { width: 13, trees: false, pts: [{ x: 140, z: -36 }, { x: 407, z: -36 }, { x: 680, z: -36 }] },               // Rambuteau -> Sébastopol & Pompidou
    { width: 13, trees: false, pts: [{ x: 140, z: 112 }, { x: 349, z: 112 }] },                                   // Berger -> Sébastopol
    { width: 13, trees: false, pts: [{ x: 72, z: -138 }, { x: 155, z: -802 }] },                                  // Saint-Denis Nord -> Grands Boulevards
    { width: 13, trees: false, pts: [{ x: 72, z: 140 }, { x: 118, z: 458 }, gpsToMeters(48.8584, 2.3474)] },       // Saint-Denis / Pierre-Lescot Sud -> Rivoli & Châtelet
    { width: 13, trees: false, pts: [{ x: -74, z: -108 }, { x: -165, z: -460 }, { x: -255, z: -952 }] },          // Montmartre Nord -> Grands Boulevards
    { width: 13, trees: false, pts: [{ x: -74, z: 140 }, { x: -130, z: 341 }, gpsToMeters(48.8571, 2.3414)] },    // Rue du Jour -> Rivoli & Pont Neuf
    { width: 15, trees: true, pts: [{ x: -329, z: -979 }, { x: -140, z: -108 }, { x: -140, z: 112 }, { x: -204, z: 306 }, { x: -263, z: 640 }] }, // Rue du Louvre -> Bourse -> Pont Neuf
    { width: 13, trees: false, pts: [{ x: -140, z: -36 }, { x: -480, z: 175 }] },                                 // Coquillière -> Palais-Royal / Rivoli
    // Boulevard Magenta & Boulevard Voltaire
    {
      width: 26,
      trees: true,
      pts: [gpsToMeters(48.8802, 2.3555), gpsToMeters(48.8674, 2.3638), gpsToMeters(48.8560, 2.3820)],
    },
    // Les 11 avenues rayonnantes de l'Étoile (démarrant au bord r = 82 m hors du rond-point pavé ; Champs-Élysées modélisés dans champs-elysees.js)
    { width: 22, trees: true, pts: etoileSpoke(1, gpsToMeters(48.8648, 2.3075)) },  // Marceau
    { width: 24, trees: true, pts: etoileSpoke(2, gpsToMeters(48.8644, 2.3012)) },  // Iéna
    { width: 26, trees: true, pts: etoileSpoke(3, trocaderoRingWorld) },              // Kléber -> Trocadéro
    { width: 24, trees: true, pts: etoileSpoke(4, gpsToMeters(48.8682, 2.2805)) },  // Victor-Hugo
    { width: 32, trees: true, pts: etoileSpoke(5, gpsToMeters(48.8716, 2.2755)) },  // Foch
    { width: 36, trees: true, pts: etoileSpoke(6, gpsToMeters(48.8782, 2.2800)) },  // Grande-Armée
    { width: 22, trees: true, pts: etoileSpoke(7, gpsToMeters(48.8805, 2.2882)) },  // Carnot
    { width: 22, trees: true, pts: etoileSpoke(8, gpsToMeters(48.8825, 2.2962)) },  // Mac-Mahon
    { width: 26, trees: true, pts: etoileSpoke(9, gpsToMeters(48.8835, 2.3035)) },  // Wagram
    { width: 24, trees: true, pts: etoileSpoke(10, gpsToMeters(48.8794, 2.3088)) }, // Hoche
    { width: 26, trees: true, pts: etoileSpoke(11, gpsToMeters(48.8752, 2.3185)) }, // Friedland
    // Boulevard Saint-Germain (Rive Gauche)
    {
      width: 26,
      trees: true,
      pts: [
        gpsToMeters(48.8615, 2.3188),
        gpsToMeters(48.8588, 2.3248),
        gpsToMeters(48.8540, 2.3335),
        gpsToMeters(48.8515, 2.3425),
        gpsToMeters(48.8495, 2.3545),
      ],
    },
    // Boulevard Raspail & Rue Soufflot
    {
      width: 26,
      trees: true,
      pts: [gpsToMeters(48.8542, 2.3268), gpsToMeters(48.8425, 2.3295), gpsToMeters(48.8345, 2.3325)],
    },
    // Rue Soufflot : perspective rectiligne du Jardin du Luxembourg (Place Edmond-Rostand) jusqu'à la Place du Panthéon
    { width: 24, trees: true, pts: [gpsToMeters(48.8472, 2.3401), { x: -18, z: 1881 }] },
    // Avenue de Breteuil (au Sud du Dôme des Invalides)
    { width: 42, trees: true, pts: [gpsToMeters(48.8522, 2.3122), gpsToMeters(48.8435, 2.3115)] },
    // --- GRANDES PERCÉES HAUSSMANNIENNES, CEINTURES & DIAGONALES PARISIENNES (GPS 1:1) ---
    // Ceinture Extérieure Nord : Courcelles -> Batignolles -> Clichy -> Pigalle -> Anvers -> Barbès -> Chapelle -> Stalingrad
    {
      width: 28,
      trees: true,
      pts: [
        gpsToMeters(48.8794, 2.3088),
        gpsToMeters(48.8825, 2.3202),
        gpsToMeters(48.8837, 2.3274),
        gpsToMeters(48.8822, 2.3374),
        gpsToMeters(48.8830, 2.3435),
        gpsToMeters(48.8838, 2.3496),
        gpsToMeters(48.8842, 2.3595),
        gpsToMeters(48.8842, 2.3702),
      ],
    },
    // Avenue de Clichy & Avenue de Saint-Ouen (fourche Nord-Ouest depuis Place de Clichy)
    { width: 22, trees: true, pts: [gpsToMeters(48.8837, 2.3274), gpsToMeters(48.8942, 2.3155)] },
    { width: 22, trees: true, pts: [gpsToMeters(48.8837, 2.3274), gpsToMeters(48.8965, 2.3288)] },
    // Boulevard Barbès & Boulevard Ornano (axe Nord-Sud à l'Est de la Butte Montmartre)
    { width: 24, trees: true, pts: [gpsToMeters(48.8838, 2.3496), gpsToMeters(48.8920, 2.3474), gpsToMeters(48.8992, 2.3448)] },
    // Boulevard Malesherbes (Madeleine -> Saint-Augustin -> Parc Monceau -> Porte d'Asnières)
    {
      width: 26,
      trees: true,
      pts: [
        gpsToMeters(48.8698, 2.3245),
        gpsToMeters(48.8754, 2.3198),
        gpsToMeters(48.8825, 2.3105),
        gpsToMeters(48.8915, 2.3015),
      ],
    },
    // Rue Lafayette (grande diagonale Rive Droite : Chaussée d'Antin -> Gare du Nord -> Stalingrad -> La Villette)
    {
      width: 22,
      trees: false,
      pts: [
        gpsToMeters(48.8738, 2.3365),
        gpsToMeters(48.8768, 2.3472),
        gpsToMeters(48.8798, 2.3568),
        gpsToMeters(48.8842, 2.3702),
        gpsToMeters(48.8895, 2.3855),
      ],
    },
    // Ceinture Est : Boulevard de la Villette -> Belleville -> Ménilmontant -> Père-Lachaise
    {
      width: 26,
      trees: true,
      pts: [
        gpsToMeters(48.8842, 2.3702),
        gpsToMeters(48.8722, 2.3768),
        gpsToMeters(48.8648, 2.3835),
        gpsToMeters(48.8575, 2.3885),
      ],
    },
    // Avenue de la République (République -> Père-Lachaise) & Faubourg Saint-Antoine (Bastille -> Nation)
    { width: 26, trees: true, pts: [gpsToMeters(48.8674, 2.3638), gpsToMeters(48.8648, 2.3835)] },
    { width: 22, trees: false, pts: [gpsToMeters(48.8532, 2.3692), gpsToMeters(48.8510, 2.3818), gpsToMeters(48.8484, 2.3958)] },
    // Boulevard Voltaire prolongé -> Nation & Boulevard Diderot -> Gare de Lyon -> Nation
    { width: 26, trees: true, pts: [gpsToMeters(48.8560, 2.3820), gpsToMeters(48.8484, 2.3958)] },
    { width: 24, trees: true, pts: [gpsToMeters(48.8448, 2.3735), gpsToMeters(48.8468, 2.3845), gpsToMeters(48.8484, 2.3958)] },
    // Boulevard du Montparnasse -> Place du 18-Juin-1940 -> Port-Royal -> Saint-Marcel (grande transversale Rive Gauche)
    {
      width: 28,
      trees: true,
      pts: [
        gpsToMeters(48.8470, 2.3168),
        gpsToMeters(48.8432, 2.3228),
        gpsToMeters(48.8404, 2.3338),
        gpsToMeters(48.8384, 2.3498),
        gpsToMeters(48.8422, 2.3632),
      ],
    },
    // Rue de Rennes -> Place du 18-Juin-1940 -> Avenue du Maine (contourne proprement l'esplanade Tour Montparnasse)
    {
      width: 22,
      trees: false,
      pts: [
        gpsToMeters(48.8540, 2.3335),
        gpsToMeters(48.8432, 2.3228),
        gpsToMeters(48.8423, 2.3202),
        gpsToMeters(48.8315, 2.3178),
      ],
    },
    // Avenue des Gobelins -> Place d'Italie & Avenue Denfert-Rochereau / Général-Leclerc
    { width: 26, trees: true, pts: [gpsToMeters(48.8384, 2.3498), gpsToMeters(48.8316, 2.3556)] },
    { width: 26, trees: true, pts: [gpsToMeters(48.8404, 2.3338), gpsToMeters(48.8343, 2.3324), gpsToMeters(48.8235, 2.3268)] },
    // Boulevard de Grenelle -> Garibaldi -> Pasteur -> Place du 18-Juin-1940 (axe ligne 6 Rive Gauche)
    {
      width: 26,
      trees: true,
      pts: [
        gpsToMeters(48.8556, 2.2872),
        gpsToMeters(48.8492, 2.2982),
        gpsToMeters(48.8458, 2.3075),
        gpsToMeters(48.8432, 2.3228),
      ],
    },
    // Rue de Vaugirard (longue diagonale du 15e) & Avenue Mozart / Passy (16e)
    { width: 20, trees: false, pts: [gpsToMeters(48.8485, 2.3345), gpsToMeters(48.8435, 2.3125), gpsToMeters(48.8365, 2.2925)] },
    { width: 22, trees: true, pts: [gpsToMeters(48.8588, 2.2812), gpsToMeters(48.8520, 2.2712), gpsToMeters(48.8435, 2.2620)] },
  ];
  GRAND_AXES.forEach((ax) => addCityBoulevard(ax.pts, ax.width, { trees: ax.trees }));

  // Segment directeur Champs-Élysées pour orienter les îlots haussmanniens voisins sur l'Axe Historique
  {
    const dx = arcCoords.x - concorde.x;
    const dz = arcCoords.z - concorde.z;
    boulevardSegments.push({
      ax: concorde.x,
      az: concorde.z,
      bx: arcCoords.x,
      bz: arcCoords.z,
      dx,
      dz,
      lenSq: dx * dx + dz * dz || 1,
      halfW: 54,
      angle: Math.atan2(dz, dx),
    });
  }

  // Grandes Places parisiennes
  function addCircularPlaza({ lat, lon, r, ornament = 'statue' }) {
    const pos = gpsToMeters(lat, lon);
    const py = getParisElevation(pos.x, pos.z);
    cityPlaces.push({ x: pos.x, z: pos.z, r });

    if (!useOsmCity) {
      // En mode procédural pur (sans OSM), on dessine le rond-point d'asphalte & le grand terre-plein
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 2, 0.24, 32), matAvenueAsphalt);
      ring.position.set(pos.x, py + 0.14, pos.z);
      ring.receiveShadow = true;
      staticCityLandmarks.add(ring);

      const island = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.64, 0.28, 28), matParkPath);
      island.position.set(pos.x, py + 0.22, pos.z);
      island.receiveShadow = true;
      staticCityLandmarks.add(island);
    } else if (ornament !== 'temple') {
      // En mode OSM réel : les vraies rues et ronds-points OpenStreetMap entourent la place ;
      // on ne pose qu'un parvis piéton compact au pied du monument central (zéro conflit avec la chaussée OSM !)
      const plinthR = ornament === 'rotunda' ? 24 : ornament === 'fountain' ? 16 : 15;
      const island = new THREE.Mesh(new THREE.CylinderGeometry(plinthR, plinthR + 0.8, 0.26, 24), matParkPath);
      island.position.set(pos.x, py + 0.16, pos.z);
      island.receiveShadow = true;
      staticCityLandmarks.add(island);
    }

    if (ornament === 'column-gold' || ornament === 'column-bronze' || ornament === 'palmier') {
      if (ornament === 'palmier') {
        // Fontaine du Palmier (Place du Châtelet, 1808) : bassin octogonal à gradins, 4 sphinx & colonne-palmier dorée (22 m)
        const fRim = new THREE.Mesh(new THREE.CylinderGeometry(11.0, 11.8, 1.4, 8), matParisWhite);
        fRim.position.set(pos.x, py + 0.8, pos.z);
        const fWat = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 9.8, 0.8, 8), matCanalWater);
        fWat.position.set(pos.x, py + 1.25, pos.z);
        const fBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.2, 4.0, 8), matParisWhite);
        fBase.position.set(pos.x, py + 3.2, pos.z);
        const fShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 16.5, 14), matLimestone);
        fShaft.position.set(pos.x, py + 13.0, pos.z);
        const fCap = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 1.3, 1.8, 12), matGold);
        fCap.position.set(pos.x, py + 21.8, pos.z);
        const fVic = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 3.6, 8), matGold);
        fVic.position.set(pos.x, py + 24.4, pos.z);
        staticCityLandmarks.add(fRim, fWat, fBase, fShaft, fCap, fVic);
        for (let r = 0; r < 4; r++) {
          const band = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.52, 0.55, 12), matGold);
          band.position.set(pos.x, py + 8.0 + r * 3.4, pos.z);
          const a = (r / 4) * Math.PI * 2 + Math.PI * 0.25;
          const sphinx = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.8, 1.2), matPatinaCopper);
          sphinx.position.set(pos.x + Math.cos(a) * 5.8, py + 2.3, pos.z + Math.sin(a) * 5.8);
          sphinx.rotation.y = -a;
          staticCityLandmarks.add(band, sphinx);
        }
      } else if (ornament === 'column-gold') {
        // Colonne de Juillet (Place de la Bastille, 50 m) : socle circulaire, piédestal bronze & Génie de la Liberté ailé doré !
        const pCirc = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.6, 3.6, 20), matParisWhite);
        pCirc.position.set(pos.x, py + 1.8, pos.z);
        const ped = new THREE.Mesh(new THREE.BoxGeometry(8.6, 9.2, 8.6), matLimestone);
        ped.position.set(pos.x, py + 8.0, pos.z);
        const pedTrim = new THREE.Mesh(new THREE.BoxGeometry(9.4, 1.2, 9.4), matPatinaCopper);
        pedTrim.position.set(pos.x, py + 12.8, pos.z);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.25, 31.5, 16), matPatinaCopper);
        col.position.set(pos.x, py + 28.8, pos.z);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.0, 2.8, 16), matPatinaCopper);
        cap.position.set(pos.x, py + 45.6, pos.z);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 10), matGold);
        globe.position.set(pos.x, py + 48.2, pos.z);
        // Génie de la Liberté ailé doré brandissant le flambeau
        const genie = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.65, 3.8, 8), matGold);
        genie.position.set(pos.x, py + 51.0, pos.z);
        const wL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.22), matGold);
        wL.position.set(pos.x - 1.3, py + 51.6, pos.z);
        wL.rotation.z = 0.42;
        const wR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 0.22), matGold);
        wR.position.set(pos.x + 1.3, py + 51.6, pos.z);
        wR.rotation.z = -0.42;
        staticCityLandmarks.add(pCirc, ped, pedTrim, col, cap, globe, genie, wL, wR);
        for (let k = 0; k < 4; k++) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.16, 6, 16), matGold);
          ring.rotation.x = Math.PI * 0.5;
          ring.position.set(pos.x, py + 18 + k * 7.2, pos.z);
          staticCityLandmarks.add(ring);
        }
      } else {
        // Colonne Vendôme (44 m) : piédestal à bas-reliefs, fût en bronze des canons d'Austerlitz à frise spirale & statue de Napoléon
        const pStep = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.2, 10.8), matParisWhite);
        pStep.position.set(pos.x, py + 1.1, pos.z);
        const ped = new THREE.Mesh(new THREE.BoxGeometry(7.6, 7.8, 7.6), matPatinaCopper);
        ped.position.set(pos.x, py + 6.0, pos.z);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 2.15, 30.5, 16), matPatinaCopper);
        col.position.set(pos.x, py + 25.0, pos.z);
        const gal = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 5.6), matPatinaCopper);
        gal.position.set(pos.x, py + 40.8, pos.z);
        const nap = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.78, 3.8, 8), matPatinaCopper);
        nap.position.set(pos.x, py + 43.4, pos.z);
        staticCityLandmarks.add(pStep, ped, col, gal, nap);
        for (let s = 0; s < 10; s++) {
          const spiralBand = new THREE.Mesh(new THREE.TorusGeometry(2.08 - s * 0.025, 0.14, 6, 14), matGold);
          spiralBand.rotation.set(Math.PI * 0.5 + 0.12, 0, 0);
          spiralBand.position.set(pos.x, py + 11.8 + s * 2.8, pos.z);
          staticCityLandmarks.add(spiralBand);
        }
      }
    } else if (ornament === 'temple') {
      // Temple périptère corinthien (La Madeleine & Palais Brongniart) : grand perron, 52 colonnes, double fronton sculpté & portes bronze !
      const isMadeleine = lat > 48.8695;
      const tW = isMadeleine ? 43 : 48;
      const tD = isMadeleine ? 86 : 64;
      const podium = new THREE.Mesh(new THREE.BoxGeometry(tW, 5.2, tD), matBridgeStone);
      podium.position.set(pos.x, py + 2.6, pos.z);
      // Grand escalier monumental en gradins sur la façade Sud (+Z)
      for (let st = 0; st < 5; st++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(tW * 0.72, 0.9, 2.2), matParisWhite);
        step.position.set(pos.x, py + 4.6 - st * 0.9, pos.z + tD * 0.5 + 1.2 + st * 1.8);
        staticCityLandmarks.add(step);
      }
      const cella = new THREE.Mesh(createTiledBoxGeo(tW - 14, 19.0, tD - 20, 22), matMonumentFacade);
      cella.position.set(pos.x, py + 14.5, pos.z);
      const door = new THREE.Mesh(new THREE.BoxGeometry(8.5, 11.5, 0.8), matPatinaCopper);
      door.position.set(pos.x, py + 11.0, pos.z + (tD - 20) * 0.5 + 0.3);
      staticCityLandmarks.add(podium, cella, door);
      // Péristyle complet de colonnes corinthiennes périphériques
      const halfX = tW * 0.5 - 2.4;
      const halfZ = tD * 0.5 - 2.8;
      for (let cx = -halfX; cx <= halfX + 0.1; cx += (halfX * 2) / 7) {
        [-halfZ, halfZ].forEach((cz) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.80, 19.0, 8), matParisWhite);
          col.position.set(pos.x + cx, py + 14.7, pos.z + cz);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.9, 1.9), matGold);
          cap.position.set(pos.x + cx, py + 24.1, pos.z + cz);
          staticCityLandmarks.add(col, cap);
        });
      }
      const sideSteps = isMadeleine ? 14 : 10;
      for (let k = 1; k < sideSteps; k++) {
        const cz = -halfZ + (k / sideSteps) * (halfZ * 2);
        [-halfX, halfX].forEach((cx) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.80, 19.0, 8), matParisWhite);
          col.position.set(pos.x + cx, py + 14.7, pos.z + cz);
          staticCityLandmarks.add(col);
        });
      }
      const entab = new THREE.Mesh(new THREE.BoxGeometry(tW - 1, 3.4, tD - 2), matParisWhite);
      entab.position.set(pos.x, py + 26.0, pos.z);
      staticCityLandmarks.add(entab);
      // Toiture ardoise + 2 frontons triangulaires sculptés en pierre claire Nord & Sud
      addMonumentGableRoof(staticCityLandmarks, tW - 2.5, 7.6, tD - 4.5, pos.x, py + 27.6, pos.z, matSlate, 'z');
      [-halfZ - 0.6, halfZ + 0.6].forEach((fz) => {
        addMonumentGableRoof(staticCityLandmarks, tW - 0.8, 7.8, 2.0, pos.x, py + 27.6, pos.z + fz, matParisWhite, 'z');
      });
    } else if (ornament === 'brongniart') {
      // PALAIS BRONGNIART (Ancienne Bourse de Paris, 1808–1826 / Cavel 1902)
      // Calé 1:1 sur WAY OSM 54657155 : centre (-265.8, -638.2), rot -17.6°, plan cruciforme 68×49 m + 42×77 m !
      const bg = new THREE.Group();
      bg.position.set(pos.x, py, pos.z);
      bg.rotation.y = -0.3078;
      staticCityLandmarks.add(bg);

      const mainW = 68.0; // X (Ouest-Est)
      const mainD = 48.8; // Z (Nord-Sud)
      const wingW = 41.6; // Ailes croisées Nord & Sud (1902)
      const wingD = 76.8;

      // Soubassement / podium cruciforme en pierre de taille
      const pod1 = new THREE.Mesh(new THREE.BoxGeometry(mainW, 3.2, mainD), matBridgeStone);
      pod1.position.set(0, 1.6, 0);
      const pod2 = new THREE.Mesh(new THREE.BoxGeometry(wingW, 3.2, wingD), matBridgeStone);
      pod2.position.set(0, 1.6, 0);
      bg.add(pod1, pod2);

      // Grand perron monumental sur la façade OUEST (-X, face au grand parvis de la Place de la Bourse — zéro débordement sur la rue !)
      for (let st = 0; st < 6; st++) {
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.54, 34.0), matParisWhite);
        step.position.set(-mainW * 0.5 - 0.8 - st * 1.15, 2.95 - st * 0.52, 0);
        bg.add(step);
      }
      // 4 piédestaux & statues allégoriques encadrant le perron Ouest (Commerce, Justice, Industrie, Agriculture)
      [-19.5, 19.5].forEach((sz) => {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(8.2, 3.3, 3.2), matParisWhite);
        cheek.position.set(-mainW * 0.5 - 4.0, 1.65, sz);
        const stat = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.92, 3.4, 8), matLimestone);
        stat.position.set(-mainW * 0.5 - 6.8, 4.9, sz);
        const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.48, 8, 6), matLimestone);
        sHead.position.set(-mainW * 0.5 - 6.8, 6.9, sz);
        bg.add(cheek, stat, sHead);
      });

      // Corps central néoclassique cruciforme (arcades vitrées derrière la colonnade)
      const cella1 = new THREE.Mesh(createTiledBoxGeo(mainW - 10.5, 15.8, mainD - 10.5, 22), matMonumentFacade);
      cella1.position.set(0, 11.1, 0);
      const cella2 = new THREE.Mesh(createTiledBoxGeo(wingW - 10.5, 15.8, wingD - 10.5, 22), matMonumentFacade);
      cella2.position.set(0, 11.1, 0);
      bg.add(cella1, cella2);

      // Péristyle complet des 64 colonnes corinthiennes ceinturant les façades & ailes croisées
      const addBrongCol = (cx, cz) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 15.6, 8), matParisWhite);
        col.position.set(cx, 11.0, cz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 1.55), matLimestone);
        cap.position.set(cx, 19.0, cz);
        bg.add(col, cap);
      };
      // Façades Ouest & Est (14 colonnes chacune)
      const hxM = mainW * 0.5 - 1.9;
      const hzM = mainD * 0.5 - 1.9;
      for (let i = 0; i <= 11; i++) {
        const cz = -hzM + (i / 11) * (hzM * 2);
        addBrongCol(-hxM, cz);
        addBrongCol(hxM, cz);
      }
      // Façades Nord & Sud des ailes avancées (10 colonnes chacune) + retours latéraux
      const hxW = wingW * 0.5 - 1.9;
      const hzW = wingD * 0.5 - 1.9;
      for (let i = 0; i <= 9; i++) {
        const cx = -hxW + (i / 9) * (hxW * 2);
        addBrongCol(cx, -hzW);
        addBrongCol(cx, hzW);
      }
      for (let i = 1; i <= 3; i++) {
        const f = i / 4;
        const oz = hzM + f * (hzW - hzM);
        addBrongCol(-hxW, -oz);
        addBrongCol(hxW, -oz);
        addBrongCol(-hxW, oz);
        addBrongCol(hxW, oz);
        const ox = hxW + f * (hxM - hxW);
        addBrongCol(-ox, -hzM);
        addBrongCol(-ox, hzM);
        addBrongCol(ox, -hzM);
        addBrongCol(ox, hzM);
      }

      // Entablement plat classique & balustrade d'attique (PAS de fronton grec !)
      const ent1 = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.6, 2.8, mainD + 0.6), matParisWhite);
      ent1.position.set(0, 20.6, 0);
      const ent2 = new THREE.Mesh(new THREE.BoxGeometry(wingW + 0.6, 2.8, wingD + 0.6), matParisWhite);
      ent2.position.set(0, 20.6, 0);
      const att1 = new THREE.Mesh(new THREE.BoxGeometry(mainW - 1.2, 1.5, mainD - 1.2), matLimestone);
      att1.position.set(0, 22.7, 0);
      const att2 = new THREE.Mesh(new THREE.BoxGeometry(wingW - 1.2, 1.5, wingD - 1.2), matLimestone);
      att2.position.set(0, 22.7, 0);
      bg.add(ent1, ent2, att1, att2);

      // Toitures plates zinc-ardoise périphériques + GRANDE VERRIÈRE CENTRALE SURÉLEVÉE de la Corbeille !
      const roof1 = new THREE.Mesh(new THREE.BoxGeometry(mainW - 3.6, 1.2, mainD - 3.6), matSlate);
      roof1.position.set(0, 23.6, 0);
      const roof2 = new THREE.Mesh(new THREE.BoxGeometry(wingW - 3.6, 1.2, wingD - 3.6), matSlate);
      roof2.position.set(0, 23.6, 0);
      const clerestory = new THREE.Mesh(new THREE.BoxGeometry(36.0, 2.8, 22.0), matLimestone);
      clerestory.position.set(0, 25.4, 0);
      const vGeo = createArchVaultGeo(10.7, 35.4, 16);
      vGeo.rotateY(Math.PI * 0.5);
      const glassRoof = new THREE.Mesh(vGeo, matGlassLOD);
      glassRoof.scale.set(1, 0.44, 1);
      glassRoof.position.set(0, 26.7, 0);
      bg.add(roof1, roof2, clerestory, glassRoof);
      // Fermes métalliques rythmées sur la grande verrière centrale
      for (let gx = -16.5; gx <= 16.5; gx += 5.5) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(10.8, 0.22, 6, 18, Math.PI), matSlate);
        rib.rotation.y = Math.PI * 0.5;
        rib.scale.set(1, 0.44, 1);
        rib.position.set(gx, 26.7, 0);
        bg.add(rib);
      }
    } else if (ornament === 'statue') {
      // Monument républicain (Place de la République / Nation / Clichy) : socle à gradins, 3 allégories & Marianne de bronze (25 m)
      const baseStep = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 9.6, 2.2, 16), matParisWhite);
      baseStep.position.set(pos.x, py + 1.1, pos.z);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.4, 11.5, 16), matParisWhite);
      ped.position.set(pos.x, py + 7.8, pos.z);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(5.0, 4.6, 1.4, 16), matLimestone);
      rim.position.set(pos.x, py + 13.8, pos.z);
      // 3 statues allégoriques (Liberté, Égalité, Fraternité) autour du piédestal
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const all = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.15, 4.2, 8), matLimestone);
        all.position.set(pos.x + Math.cos(a) * 5.8, py + 4.3, pos.z + Math.sin(a) * 5.8);
        staticCityLandmarks.add(all);
      }
      // Grande Marianne en bronze brandissant le rameau d'olivier doré
      const marianne = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.95, 9.2, 10), matPatinaCopper);
      marianne.position.set(pos.x, py + 19.0, pos.z);
      const mHead = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), matPatinaCopper);
      mHead.position.set(pos.x, py + 24.2, pos.z);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 4.2, 6), matPatinaCopper);
      arm.position.set(pos.x + 1.2, py + 23.4, pos.z);
      arm.rotation.z = -0.45;
      const olive = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 6), matGold);
      olive.position.set(pos.x + 2.1, py + 25.4, pos.z);
      staticCityLandmarks.add(baseStep, ped, rim, marianne, mHead, arm, olive);
    } else if (ornament === 'fountain') {
      const lawnR = useOsmCity ? 13.5 : r * 0.56;
      const lawn = new THREE.Mesh(new THREE.CylinderGeometry(lawnR, lawnR + 0.6, 0.32, 24), matParkLawn);
      lawn.position.set(pos.x, py + 0.24, pos.z);
      staticCityLandmarks.add(lawn);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.2, 1.3, 20), matParisWhite);
      rim.position.set(pos.x, py + 0.85, pos.z);
      staticCityLandmarks.add(rim);
      const pool = new THREE.Mesh(new THREE.CylinderGeometry(9.4, 9.4, 0.9, 20), matCanalWater);
      pool.position.set(pos.x, py + 1.05, pos.z);
      staticCityLandmarks.add(pool);
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 2.2, 2.6, 14), matParisWhite);
      tier1.position.set(pos.x, py + 2.4, pos.z);
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.2, 3.2, 12), matParisWhite);
      tier2.position.set(pos.x, py + 5.2, pos.z);
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.2, 3.6, 8), matGlassLOD);
      jet.position.set(pos.x, py + 8.0, pos.z);
      staticCityLandmarks.add(tier1, tier2, jet);
    } else if (ornament === 'rotunda') {
      // Rotonde de la Villette (Claude-Nicolas Ledoux, Place de Stalingrad) : péristyle dorique sur socle carré + tambour à colonnade
      const base = new THREE.Mesh(new THREE.BoxGeometry(28, 11.5, 28), matMonumentFacade);
      base.position.set(pos.x, py + 5.75, pos.z);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 13, 20), matParisWhite);
      drum.position.set(pos.x, py + 17.8, pos.z);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(12.6, 5.2, 20), matSlate);
      cap.position.set(pos.x, py + 26.8, pos.z);
      staticCityLandmarks.add(base, drum, cap);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const c = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 11.5, 7), matParisWhite);
        c.position.set(pos.x + Math.cos(a) * 12.6, py + 17.5, pos.z + Math.sin(a) * 12.6);
        staticCityLandmarks.add(c);
      }
    } else if (ornament === 'dome') {
      // Église Saint-Augustin (Baltard, 1868) : façade néo-byzantine, tambour & haute coupole de 80 m
      const body = new THREE.Mesh(new THREE.BoxGeometry(28, 22, 40), matMonumentFacade);
      body.position.set(pos.x, py + 11, pos.z);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 11.5, 18, 18), matParisWhite);
      drum.position.set(pos.x, py + 31, pos.z);
      const cup = new THREE.Mesh(new THREE.SphereGeometry(10.6, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
      cup.scale.set(1, 1.35, 1);
      cup.position.set(pos.x, py + 39.5, pos.z);
      const lant = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.2, 8.5, 10), matGold);
      lant.position.set(pos.x, py + 56.5, pos.z);
      staticCityLandmarks.add(body, drum, cup, lant);
    } else if (ornament === 'lion') {
      // Lion de Belfort sculpté (Auguste Bartholdi, Place Denfert-Rochereau) : piédestal classique & grand lion couché en bronze !
      const lg = new THREE.Group();
      lg.position.set(pos.x, py, pos.z);
      const p0 = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.6, 7.8), matBridgeStone);
      p0.position.y = 0.8;
      const ped = new THREE.Mesh(new THREE.BoxGeometry(10.2, 5.4, 6.2), matParisWhite);
      ped.position.y = 4.2;
      const pTop = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.7, 6.8), matLimestone);
      pTop.position.y = 7.2;
      // Corps puissant du lion couché + crinière + tête fière redressée + pattes avant allongées
      const lBack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.6, 2.6), matPatinaCopper);
      lBack.position.set(-1.1, 8.8, 0);
      const lMane = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), matPatinaCopper);
      lMane.scale.set(1.15, 1.12, 0.95);
      lMane.position.set(1.8, 10.2, 0);
      const lHead = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.5), matPatinaCopper);
      lHead.position.set(3.2, 10.5, 0);
      [-0.85, 0.85].forEach((pz) => {
        const paw = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.95, 0.85), matPatinaCopper);
        paw.position.set(3.2, 8.0, pz);
        lg.add(paw);
      });
      lg.add(p0, ped, pTop, lBack, lMane, lHead);
      staticCityLandmarks.add(lg);
    }

    // Couronne d'arbres autour des grandes places rondes (calée sur le parvis compact en mode OSM pour rester hors chaussée)
    if (r >= 56 && ornament !== 'temple') {
      const treeR = useOsmCity ? (ornament === 'rotunda' ? 21 : 12.5) : r * 0.52;
      const nTrees = useOsmCity ? 6 : Math.min(14, Math.floor(r / 5.5));
      for (let t = 0; t < nTrees; t++) {
        const a = (t / nTrees) * Math.PI * 2;
        registerCityTree(pos.x + Math.cos(a) * treeR, pos.z + Math.sin(a) * treeR);
      }
    }
  }

  addCircularPlaza({ lat: 48.8674, lon: 2.3638, r: 68, ornament: 'statue' });        // Place de la République
  addCircularPlaza({ lat: 48.8532, lon: 2.3692, r: 66, ornament: 'column-gold' });   // Place de la Bastille
  addCircularPlaza({ lat: 48.8675, lon: 2.3294, r: 56, ornament: 'column-bronze' }); // Place Vendôme
  addCircularPlaza({ lat: 48.8698, lon: 2.3245, r: 64, ornament: 'temple' });        // Place de la Madeleine
  addCircularPlaza({ lat: 48.8584, lon: 2.3474, r: 52, ornament: 'palmier' });       // Place du Châtelet (Fontaine du Palmier)
  addCircularPlaza({ lat: 48.8837, lon: 2.3274, r: 54, ornament: 'statue' });        // Place de Clichy
  addCircularPlaza({ lat: 48.8822, lon: 2.3374, r: 44, ornament: 'fountain' });      // Place Pigalle
  addCircularPlaza({ lat: 48.8484, lon: 2.3958, r: 84, ornament: 'none' });          // Place de la Nation (Triomphe de la République dans buildMonumentLOD)
  addCircularPlaza({ lat: 48.8316, lon: 2.3556, r: 70, ornament: 'fountain' });      // Place d'Italie
  addCircularPlaza({ lat: 48.8343, lon: 2.3324, r: 62, ornament: 'lion' });          // Place Denfert-Rochereau
  addCircularPlaza({ lat: 48.8842, lon: 2.3702, r: 58, ornament: 'rotunda' });       // Stalingrad / Rotonde de la Villette
  addCircularPlaza({ lat: 48.8754, lon: 2.3198, r: 48, ornament: 'dome' });          // Place Saint-Augustin
  addCircularPlaza({ lat: 48.8509, lon: 2.3335, r: 52, ornament: 'fountain' });      // Place Saint-Sulpice
  addCircularPlaza({ lat: 48.8696, lon: 2.2852, r: 44, ornament: 'fountain' });      // Place Victor-Hugo
  addCircularPlaza({ lat: 48.86914, lon: 2.34137, r: 54, ornament: 'brongniart' });    // Place de la Bourse (Palais Brongniart — calé OSM WAY 54657155)
  addCircularPlaza({ lat: 48.8782, lon: 2.2828, r: 56, ornament: 'fountain' });      // Place de la Porte-Maillot

  // --- CANAL SAINT-MARTIN (à ciel ouvert au Nord de République -> Bassin de la Villette) & PORT DE L'ARSENAL (au Sud de Bastille -> Seine) ---
  // (Entre Bastille et République, le canal passe en tunnel souterrain sous le Boulevard Richard-Lenoir !)
  const canalPts = [
    gpsToMeters(48.8690, 2.3672), // Début à ciel ouvert (Quai de Valmy / Jemmapes, Nord de République)
    gpsToMeters(48.8768, 2.3652), // Écluses Saint-Martin
    gpsToMeters(48.8842, 2.3702), // Stalingrad / Rotonde
    gpsToMeters(48.8918, 2.3822), // Bassin de la Villette
  ];
  const arsenalPts = [
    gpsToMeters(48.8515, 2.3688), // Port de l'Arsenal (juste au Sud de la Place de la Bastille)
    gpsToMeters(48.8468, 2.3665), // Embouchure Seine (Morland / Pont d'Austerlitz)
  ];
  if (!useOsmWater) {
  [canalPts, arsenalPts].forEach((waterPts) => {
    const cGeo = createTerrainRibbonGeometry(waterPts, 15, 0.08, 22);
    const cMesh = new THREE.Mesh(cGeo, matCanalWater);
    cMesh.receiveShadow = true;
    staticCityLandmarks.add(cMesh);
    const qGeo = createTerrainRibbonGeometry(waterPts, 21, 0.04, 22);
    const qMesh = new THREE.Mesh(qGeo, matParkPath);
    qMesh.receiveShadow = true;
    staticCityLandmarks.add(qMesh);
    for (let i = 0; i < waterPts.length - 1; i++) {
      const a = waterPts[i];
      const b = waterPts[i + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const nx = -(b.z - a.z) / len;
      const nz = (b.x - a.x) / len;
      const steps = Math.floor(len / 34);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        const mx = THREE.MathUtils.lerp(a.x, b.x, t);
        const mz = THREE.MathUtils.lerp(a.z, b.z, t);
        registerCityTree(mx + nx * 19, mz + nz * 19);
        registerCityTree(mx - nx * 19, mz - nz * 19);
      }
    }
  });
  }

  // Références d'éclairage nocturne (Buttes-Chaumont, La Villette, IMA, Jardin des Plantes, Concorde & Tuileries)
  let matButtesLanternGlobe = null;
  let matButtesSibylleGlow = null;
  let matVilletteLanternGlobe = null;
  let matVilletteWarmGlow = null;
  let matVilletteGeodeRim = null;
  let matImaMoucharabieh = null;
  let matImaAtriumGlow = null;
  let matJdpLanternGlobe = null;
  let matJdpWarmGlow = null;
  let matConcordeRostralGlobe = null;
  let matConcordeWarmGlow = null;
  let matTuileriesLanternGlobe = null;
  let matTuileriesWarmGlow = null;

  /**
   * Parc des Buttes-Chaumont haute fidélité (jardin à l'anglaise d'Alphand & Davioud) :
   * - Collines vallonnées verdoyantes (vertex-color, zéro ovale plat, zéro allée en croix)
   * - Lac organique bleu-vert scintillant & promenade courbe sablée en bord de rive
   * - Île du Belvédère en strates de calcaire pâle/gypse (#c6bdb0, #aea596, #8e8679) + cascade écumeuse
   * - Temple de la Sibylle (socle, balustrade, 8 colonnes corinthiennes, coupole, éclairage nocturne)
   * - Pont suspendu de Gustave Eiffel (pylônes pierre, câbles paraboliques, suspentes verticales)
   * - Pont des Suicidés (haut pont en maçonnerie à grande arche cintrée)
   * - ~250 arbres multi-tons (InstancedMesh) & 24 lanternes de parc chaleureuses (InstancedMesh)
   */
  function buildButtesChaumontPark({ lat, lon, rx, rz }) {
    const pos = gpsToMeters(lat, lon);
    const py = getParisElevation(pos.x, pos.z);
    cityParks.push({ x: pos.x, z: pos.z, rx, rz });

    const buttesRoot = new THREE.Group();
    buttesRoot.name = 'ParcButtesChaumontGroup';
    buttesRoot.position.set(pos.x, py, pos.z);
    worldGroup.add(buttesRoot);

    // Rayon organique du lac (forme naturelle en haricot autour de l'Île du Belvédère)
    function lakeRadiusAt(angle) {
      return 68 + 11 * Math.sin(angle * 2 + 0.55) + 7.5 * Math.cos(angle * 3 - 0.85) + 4.5 * Math.sin(angle - 0.4);
    }

    // Relief vallonné naturel du parc à l'anglaise (cuvette du lac au centre, collines douces en couronne, raccord 0 au bord)
    function getButtesHillY(dx, dz) {
      const rNorm = Math.hypot(dx / rx, dz / rz);
      if (rNorm >= 1.0) return 0.04;

      const angle = Math.atan2(dz, dx);
      const dist = Math.hypot(dx, dz);
      const rLake = lakeRadiusAt(angle);

      // Cuvette immergée du lac (strictement sous yLake = 0,48 m -> zéro z-fighting)
      if (dist < rLake - 5) {
        return -1.25;
      }

      // Transition douce berge -> collines
      const shoreBlend = THREE.MathUtils.smoothstep(dist, rLake - 5, rLake + 18);
      // Raccord affleurant aux rues périphériques de Paris (rNorm -> 1)
      const outerFade = 1.0 - THREE.MathUtils.smoothstep(rNorm, 0.72, 0.99);

      // Collines asymétriques réalistes (butte Est pour Pont suspendu ~11,5 m, butte Sud/SW pour Pont des Suicidés ~13,5 m, butte Nord ~14 m)
      const hillEast = 12.2 * Math.exp(-((dx - 118) ** 2 / (2 * 52 ** 2) + (dz + 6) ** 2 / (2 * 56 ** 2)));
      const hillSouth = 14.4 * Math.exp(-((dx + 18) ** 2 / (2 * 56 ** 2) + (dz - 112) ** 2 / (2 * 48 ** 2)));
      const hillNorth = 15.2 * Math.exp(-((dx + 22) ** 2 / (2 * 68 ** 2) + (dz + 115) ** 2 / (2 * 46 ** 2)));
      const hillWest = 10.5 * Math.exp(-((dx + 135) ** 2 / (2 * 55 ** 2) + (dz - 14) ** 2 / (2 * 58 ** 2)));
      const gentleUndul = 2.6 + 1.45 * Math.sin(dx * 0.028 + 0.6) * Math.cos(dz * 0.031 - 0.4);

      const ridgeH = (gentleUndul + hillEast + hillSouth + hillNorth + hillWest) * outerFade;
      return THREE.MathUtils.lerp(-1.25, Math.max(0.18, ridgeH), shoreBlend);
    }

    // 1. TERRAIN VALLONNÉ VERT NATUREL (maillage radial lissé avec dégradé vertex-color prairies/berges)
    const radialSegs = 64;
    const ringSegs = 24;
    const tPos = [];
    const tCol = [];
    const tUv = [];
    const tIdx = [];

    const colBasin = new THREE.Color(0x3a4e5c);
    const colShore = new THREE.Color(0xaba48e);
    const colMeadowLow = new THREE.Color(0x4d6838);
    const colMeadowMid = new THREE.Color(0x5a7342);
    const colMeadowHigh = new THREE.Color(0x647c4a);
    const tmpCol = new THREE.Color();

    // Sommet central
    tPos.push(0, -1.25, 0);
    tCol.push(colBasin.r, colBasin.g, colBasin.b);
    tUv.push(0.5, 0.5);

    for (let r = 1; r <= ringSegs; r++) {
      const f = r / ringSegs;
      for (let s = 0; s < radialSegs; s++) {
        const a = (s / radialSegs) * Math.PI * 2;
        const dx = Math.cos(a) * rx * f;
        const dz = Math.sin(a) * rz * f;
        const y = getButtesHillY(dx, dz);
        tPos.push(dx, y, dz);
        tUv.push(0.5 + (dx / (rx * 2)), 0.5 + (dz / (rz * 2)));

        if (y < 0.15) {
          tmpCol.copy(colBasin);
        } else if (y < 0.85) {
          tmpCol.copy(colShore).lerp(colMeadowLow, THREE.MathUtils.smoothstep(y, 0.15, 0.85));
        } else if (y < 7.5) {
          tmpCol.copy(colMeadowLow).lerp(colMeadowMid, THREE.MathUtils.smoothstep(y, 0.85, 7.5));
        } else {
          tmpCol.copy(colMeadowMid).lerp(colMeadowHigh, THREE.MathUtils.smoothstep(y, 7.5, 15.5));
        }
        // Légère variation organique d'herbe ensoleillée
        const tint = 0.95 + 0.09 * Math.sin(dx * 0.045 + dz * 0.038);
        tCol.push(tmpCol.r * tint, tmpCol.g * tint, tmpCol.b * tint);
      }
    }

    for (let s = 0; s < radialSegs; s++) {
      const next = (s + 1) % radialSegs;
      tIdx.push(0, 1 + next, 1 + s);
    }
    for (let r = 1; r < ringSegs; r++) {
      const rowA = 1 + (r - 1) * radialSegs;
      const rowB = 1 + r * radialSegs;
      for (let s = 0; s < radialSegs; s++) {
        const next = (s + 1) % radialSegs;
        tIdx.push(rowA + s, rowA + next, rowB + next);
        tIdx.push(rowA + s, rowB + next, rowB + s);
      }
    }

    const hillGeo = new THREE.BufferGeometry();
    hillGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    hillGeo.setAttribute('color', new THREE.Float32BufferAttribute(tCol, 3));
    hillGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
    hillGeo.setIndex(tIdx);
    hillGeo.computeVertexNormals();

    const matButtesTerrain = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });
    const hillMesh = new THREE.Mesh(hillGeo, matButtesTerrain);
    hillMesh.receiveShadow = true;
    buttesRoot.add(hillMesh);

    // Groupe statique fusionné par matériau pour tout le bâti, lac, falaise, ponts & promenade
    const bStatic = new THREE.Group();
    bStatic.name = 'ButtesChaumontStatic';

    const matLimestonePale = new THREE.MeshStandardMaterial({ color: 0xc6bdb0, roughness: 0.88, metalness: 0.03 });
    const matLimestoneMid = new THREE.MeshStandardMaterial({ color: 0xaea596, roughness: 0.90, metalness: 0.03 });
    const matLimestoneDeep = new THREE.MeshStandardMaterial({ color: 0x8e8679, roughness: 0.92, metalness: 0.04 });
    const matMossLedge = new THREE.MeshStandardMaterial({ color: 0x4a6336, roughness: 0.90, metalness: 0.02 });
    const matLakeSparkle = new THREE.MeshStandardMaterial({
      color: 0x274b63,
      roughness: 0.18,
      metalness: 0.26,
    });
    const matWaterfallFoam = new THREE.MeshStandardMaterial({
      color: 0xeef7ff,
      emissive: new THREE.Color(0x9ecbe0),
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.04,
    });
    const matPromenadeSand = new THREE.MeshStandardMaterial({ color: 0xdccca9, roughness: 0.92, metalness: 0.02 });
    const matSibylleStone = new THREE.MeshStandardMaterial({ color: 0xe7dfd0, roughness: 0.78, metalness: 0.04 });
    const matBridgeIronDark = new THREE.MeshStandardMaterial({ color: 0x2c3c36, roughness: 0.52, metalness: 0.45 });
    matButtesSibylleGlow = new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: new THREE.Color(0xffb854),
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.05,
    });

    function addBPart(geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0, sx = 1, sy = 1, sz = 1) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx0 || ry0 || rz0) m.rotation.set(rx0, ry0, rz0);
      if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
      m.castShadow = true;
      m.receiveShadow = true;
      bStatic.add(m);
      return m;
    }

    // 2. LAC ORGANIQUE SCINTILLANT (strictement au-dessus de la cuvette -1,25 m et de l'eau OSM 0,05 m)
    const lakeY = 0.48;
    const lakeSegs = 56;
    const lPos = [0, lakeY, 0];
    const lUv = [0.5, 0.5];
    const lIdx = [];
    for (let s = 0; s < lakeSegs; s++) {
      const a = (s / lakeSegs) * Math.PI * 2;
      const r = lakeRadiusAt(a) + 3.5;
      const lx = Math.cos(a) * r;
      const lz = Math.sin(a) * r;
      lPos.push(lx, lakeY, lz);
      lUv.push(0.5 + lx / 180, 0.5 + lz / 180);
    }
    for (let s = 0; s < lakeSegs; s++) {
      const next = (s + 1) % lakeSegs;
      lIdx.push(0, 1 + next, 1 + s);
    }
    const lakeGeo = new THREE.BufferGeometry();
    lakeGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
    lakeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lUv, 2));
    lakeGeo.setIndex(lIdx);
    lakeGeo.computeVertexNormals();
    const lakeMesh = new THREE.Mesh(lakeGeo, matLakeSparkle);
    lakeMesh.receiveShadow = true;
    bStatic.add(lakeMesh);

    // Enrochements calcaires naturels bordant les rives du lac
    for (let b = 0; b < 32; b++) {
      const a = (b / 32) * Math.PI * 2 + 0.12;
      const r = lakeRadiusAt(a) + 1.2 + (b % 3) * 1.1;
      const bx = Math.cos(a) * r;
      const bz = Math.sin(a) * r;
      const bMat = b % 3 === 0 ? matLimestonePale : b % 3 === 1 ? matLimestoneMid : matLimestoneDeep;
      addBPart(
        new THREE.DodecahedronGeometry(1.5 + (b % 4) * 0.45, 0),
        bMat,
        bx,
        lakeY + 0.25,
        bz,
        b * 0.4,
        b * 0.9,
        0,
        1.35,
        0.55,
        1.15
      );
    }

    // 3. PROMENADE COURBE SABLÉE CEINTURANT LE LAC (ne traverse JAMAIS l'eau !)
    const pathSegs = 72;
    const pPos = [];
    const pUv = [];
    const pIdx = [];
    const pathHalfW = 2.6;
    const lanternSpots = [];

    for (let i = 0; i <= pathSegs; i++) {
      const a = (i / pathSegs) * Math.PI * 2;
      const rCenter = lakeRadiusAt(a) + 13.5 + 3.5 * Math.sin(a * 4 + 0.3);
      const rIn = rCenter - pathHalfW;
      const rOut = rCenter + pathHalfW;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      const ix = cosA * rIn;
      const iz = sinA * rIn;
      const ox = cosA * rOut;
      const oz = sinA * rOut;
      const iy = Math.max(lakeY + 0.35, getButtesHillY(ix, iz) + 0.24);
      const oy = Math.max(lakeY + 0.35, getButtesHillY(ox, oz) + 0.24);

      pPos.push(ix, iy, iz, ox, oy, oz);
      pUv.push(0, i * 0.25, 1, i * 0.25);

      if (i < pathSegs) {
        const base = i * 2;
        pIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
      // 24 réverbères de parc espacés le long de la rive extérieure de la promenade
      if (i < pathSegs && i % 3 === 0) {
        const lx = cosA * (rOut + 1.4);
        const lz = sinA * (rOut + 1.4);
        lanternSpots.push({ x: lx, y: Math.max(lakeY + 0.35, getButtesHillY(lx, lz)), z: lz });
      }
    }
    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.Float32BufferAttribute(pPos, 3));
    pathGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUv, 2));
    pathGeo.setIndex(pIdx);
    pathGeo.computeVertexNormals();
    const pathMesh = new THREE.Mesh(pathGeo, matPromenadeSand);
    pathMesh.receiveShadow = true;
    bStatic.add(pathMesh);

    // 4. ÎLE DU BELVÉDÈRE : STRATES SCULPTÉES DE CALCAIRE PÂLE / GYPSE + CASCADE ÉCUMEUSE
    const cliffStrata = [
      // Base large en strates de gypse & calcaire pâle
      { x: 0, z: 0, rt: 13.5, rb: 25.5, h: 9.0, y: 4.0, segs: 9, mat: matLimestoneDeep, rot: 0.2 },
      { x: -2, z: 2, rt: 12.2, rb: 19.5, h: 8.5, y: 12.0, segs: 8, mat: matLimestoneMid, rot: 0.7 },
      { x: 1, z: -1, rt: 10.6, rb: 14.5, h: 7.5, y: 19.2, segs: 8, mat: matLimestonePale, rot: 1.3 },
      { x: 0, z: 0, rt: 11.4, rb: 12.2, h: 3.2, y: 23.8, segs: 12, mat: matLimestonePale, rot: 0.4 },
      // Contreforts rocheux escarpés asymétriques (falaise naturelle découpée)
      { x: -13, z: 7, rt: 6.2, rb: 14.5, h: 16.5, y: 7.8, segs: 7, mat: matLimestonePale, rot: 0.9 },
      { x: 14, z: -6, rt: 6.4, rb: 14.0, h: 15.5, y: 7.4, segs: 7, mat: matLimestoneMid, rot: 1.8 },
      { x: 9, z: 12, rt: 5.5, rb: 13.2, h: 14.0, y: 6.6, segs: 7, mat: matLimestonePale, rot: 2.3 },
      { x: -10, z: -12, rt: 6.0, rb: 13.8, h: 15.0, y: 7.1, segs: 7, mat: matLimestoneDeep, rot: 2.9 },
      { x: -19, z: -3, rt: 4.0, rb: 9.8, h: 9.2, y: 4.2, segs: 6, mat: matLimestonePale, rot: 0.5 },
      { x: 19, z: 4, rt: 4.4, rb: 10.4, h: 10.2, y: 4.7, segs: 6, mat: matLimestoneMid, rot: 1.6 },
      { x: -4, z: 19, rt: 4.8, rb: 11.2, h: 12.8, y: 6.0, segs: 7, mat: matLimestonePale, rot: 3.0 },
      { x: 3, z: -18, rt: 4.2, rb: 10.5, h: 9.6, y: 4.4, segs: 6, mat: matLimestoneMid, rot: 0.8 },
    ];
    for (const c of cliffStrata) {
      addBPart(new THREE.CylinderGeometry(c.rt, c.rb, c.h, c.segs), c.mat, c.x, c.y, c.z, 0, c.rot, 0);
    }

    // Replats mousseux & arbustes accrochés aux strates de la falaise
    const mossLedges = [
      [-14, 9, 15.5, 4.4], [14, -8, 14.8, 4.2], [11, 13, 13.0, 3.8],
      [-11, -13, 14.2, 4.3], [-19, -3, 8.6, 3.6], [19, 5, 9.6, 3.7],
      [-7, 17, 11.8, 3.6], [4, -17, 8.8, 3.8], [9, 6, 19.6, 3.4], [-9, -6, 19.4, 3.6],
    ];
    for (const [mx, mz, my, mr] of mossLedges) {
      addBPart(new THREE.DodecahedronGeometry(mr, 1), matMossLedge, mx, my, mz, 0, mx * 0.2, 0, 1.35, 0.52, 1.2);
    }

    // Cascade blanche écumeuse en 3 ressauts dévalant le flanc Sud-Ouest (face caméra par défaut !)
    addBPart(new THREE.BoxGeometry(3.4, 7.2, 1.1), matWaterfallFoam, -9.8, 16.2, 10.2, 0.36, -0.72, 0);
    addBPart(new THREE.BoxGeometry(4.2, 8.0, 1.2), matWaterfallFoam, -12.6, 9.8, 13.0, 0.44, -0.72, 0);
    addBPart(new THREE.BoxGeometry(4.8, 6.2, 1.3), matWaterfallFoam, -15.4, 3.6, 15.8, 0.52, -0.72, 0);
    // Bassin d'écume blanche au pied de la cascade sur le lac
    addBPart(new THREE.CylinderGeometry(5.2, 5.8, 0.16, 14), matWaterfallFoam, -17.8, lakeY + 0.10, 18.2);
    addBPart(new THREE.TorusGeometry(4.2, 0.45, 6, 16), matWaterfallFoam, -17.8, lakeY + 0.16, 18.2, Math.PI * 0.5, 0, 0);

    // 5. TEMPLE DE LA SIBYLLE (belvédère + balustrade + 8 colonnes corinthiennes + coupole pierre + lueur nocturne)
    addBPart(new THREE.CylinderGeometry(11.4, 12.0, 1.4, 20), matSibylleStone, 0, 25.4, 0);
    // Balustrade périphérique du belvédère
    addBPart(new THREE.TorusGeometry(10.8, 0.24, 6, 28), matSibylleStone, 0, 27.15, 0, Math.PI * 0.5, 0, 0);
    for (let bi = 0; bi < 16; bi++) {
      const ba = (bi / 16) * Math.PI * 2;
      addBPart(new THREE.CylinderGeometry(0.18, 0.22, 1.1, 6), matSibylleStone, Math.cos(ba) * 10.8, 26.6, Math.sin(ba) * 10.8);
    }
    // Socle circulaire à degrés du temple
    addBPart(new THREE.CylinderGeometry(7.3, 8.0, 1.4, 18), matSibylleStone, 0, 26.7, 0);
    addBPart(new THREE.CylinderGeometry(6.6, 7.1, 1.2, 18), matSibylleStone, 0, 27.9, 0);
    // Noyau intérieur + halo d'éclairage nocturne chaleureux entre les colonnes
    addBPart(new THREE.CylinderGeometry(3.6, 3.8, 7.6, 16), matLimestonePale, 0, 32.3, 0);
    addBPart(new THREE.CylinderGeometry(3.75, 3.75, 5.4, 14), matButtesSibylleGlow, 0, 32.1, 0);
    // 8 colonnes corinthiennes élancées (base + fût + chapiteau)
    for (let ci = 0; ci < 8; ci++) {
      const ca = (ci / 8) * Math.PI * 2;
      const cx = Math.cos(ca) * 5.65;
      const cz = Math.sin(ca) * 5.65;
      addBPart(new THREE.CylinderGeometry(0.46, 0.54, 0.5, 8), matSibylleStone, cx, 28.75, cz);
      addBPart(new THREE.CylinderGeometry(0.30, 0.36, 7.0, 10), matSibylleStone, cx, 32.5, cz);
      addBPart(new THREE.CylinderGeometry(0.54, 0.32, 0.65, 8), matSibylleStone, cx, 36.2, cz);
    }
    // Entablement mouluré, coupole classique en pierre claire & fleuron doré
    addBPart(new THREE.CylinderGeometry(6.55, 6.35, 1.35, 18), matSibylleStone, 0, 37.1, 0);
    addBPart(new THREE.SphereGeometry(5.85, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54), matSibylleStone, 0, 37.65, 0);
    addBPart(new THREE.CylinderGeometry(0.22, 0.58, 2.4, 8), matGold, 0, 44.1, 0);

    // 6A. PONT SUSPENDU DE GUSTAVE EIFFEL (Est : relie la falaise x=+18 à la colline Est x=+88)
    const eiffX0 = 17.5;
    const eiffX1 = 88.5;
    const eiffLen = eiffX1 - eiffX0;
    const eiffMidX = (eiffX0 + eiffX1) * 0.5;
    const eiffZ = -2.5;
    const eiffDeckY = 11.4;

    // Tablier & garde-corps fer forgé vert sombre
    addBPart(new THREE.BoxGeometry(eiffLen, 0.55, 2.8), matLimestoneMid, eiffMidX, eiffDeckY, eiffZ);
    for (const sz of [-1.32, 1.32]) {
      addBPart(new THREE.BoxGeometry(eiffLen, 0.95, 0.12), matBridgeIronDark, eiffMidX, eiffDeckY + 0.72, eiffZ + sz);
    }
    // 2 portiques / pylônes en pierre de taille
    const pylonXs = [eiffX0 + 4.5, eiffX1 - 4.5];
    for (const px of pylonXs) {
      for (const sz of [-1.65, 1.65]) {
        addBPart(new THREE.BoxGeometry(1.5, 17.6, 1.25), matSibylleStone, px, 8.8, eiffZ + sz);
      }
      addBPart(new THREE.BoxGeometry(1.75, 1.35, 4.7), matSibylleStone, px, 17.5, eiffZ);
    }
    // Câbles porteurs paraboliques + suspentes verticales reliées au tablier
    for (const sz of [-1.45, 1.45]) {
      const cablePts = [];
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const cx = THREE.MathUtils.lerp(pylonXs[0], pylonXs[1], u);
        const cy = 17.2 - 4 * u * (1 - u) * 5.0;
        cablePts.push(new THREE.Vector3(cx, cy, eiffZ + sz));
        // Suspentes verticales métalliques
        if (s > 0 && s < steps) {
          const rodH = cy - (eiffDeckY + 0.25);
          if (rodH > 0.3) {
            addBPart(new THREE.CylinderGeometry(0.055, 0.055, rodH, 5), matBridgeIronDark, cx, eiffDeckY + 0.25 + rodH * 0.5, eiffZ + sz);
          }
        }
      }
      const cGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 18, 0.14, 6, false);
      addBPart(cGeo, matBridgeIronDark, 0, 0, 0);
    }

    // 6B. PONT DES SUICIDÉS (haut pont en maçonnerie à grande arche cintrée : colline Sud/SW -> falaise Sud)
    const suicP0 = new THREE.Vector3(-4.0, 13.6, 20.5);
    const suicP1 = new THREE.Vector3(-14.5, 13.6, 86.5);
    const suicDx = suicP1.x - suicP0.x;
    const suicDz = suicP1.z - suicP0.z;
    const suicLen = Math.hypot(suicDx, suicDz);
    const suicYaw = Math.atan2(suicDx, suicDz);
    const suicGroup = new THREE.Group();
    suicGroup.position.set((suicP0.x + suicP1.x) * 0.5, 0, (suicP0.z + suicP1.z) * 0.5);
    suicGroup.rotation.y = suicYaw;

    // Tablier, corniche & hauts parapets en pierre de taille
    const sgDeck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, suicLen + 2), matLimestonePale);
    sgDeck.position.set(0, 13.5, 0);
    sgDeck.castShadow = true;
    sgDeck.receiveShadow = true;
    suicGroup.add(sgDeck);
    for (const sx of [-1.92, 1.92]) {
      const parap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.25, suicLen + 2), matSibylleStone);
      parap.position.set(sx, 14.5, 0);
      parap.castShadow = true;
      parap.receiveShadow = true;
      suicGroup.add(parap);
    }
    // 2 culées massives ancrées sur la falaise et la colline Sud
    for (const endSign of [-1, 1]) {
      const abut = new THREE.Mesh(new THREE.BoxGeometry(5.2, 14.5, 11.5), matLimestoneMid);
      abut.position.set(0, 6.4, endSign * (suicLen * 0.5 - 3.5));
      abut.castShadow = true;
      abut.receiveShadow = true;
      suicGroup.add(abut);
    }
    // Grande arche en plein cintre en maçonnerie (voussoirs + tympans ajourés)
    const archSpan = suicLen - 16;
    const archSegs = 14;
    for (let k = 0; k < archSegs; k++) {
      const u0 = k / archSegs;
      const u1 = (k + 1) / archSegs;
      const um = (u0 + u1) * 0.5;
      const z0 = (u0 - 0.5) * archSpan;
      const z1 = (u1 - 0.5) * archSpan;
      const zm = (z0 + z1) * 0.5;
      const y0 = 1.6 + Math.sin(u0 * Math.PI) * 10.6;
      const y1 = 1.6 + Math.sin(u1 * Math.PI) * 10.6;
      const ym = (y0 + y1) * 0.5;
      const segL = Math.hypot(z1 - z0, y1 - y0) + 0.25;
      const pitch = -Math.atan2(y1 - y0, z1 - z0);
      const voussoir = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.25, segL), matLimestonePale);
      voussoir.position.set(0, ym, zm);
      voussoir.rotation.x = pitch;
      voussoir.castShadow = true;
      voussoir.receiveShadow = true;
      suicGroup.add(voussoir);

      // Tympan plein reliant l'extrados de l'arche au tablier
      const spandrelH = 13.05 - (ym + 0.45);
      if (spandrelH > 0.35) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(3.6, spandrelH, Math.abs(z1 - z0) + 0.15), matLimestoneMid);
        sp.position.set(0, ym + 0.45 + spandrelH * 0.5, zm);
        sp.castShadow = true;
        sp.receiveShadow = true;
        suicGroup.add(sp);
      }
    }
    bStatic.add(suicGroup);

    // Fusionne toute l'architecture statique du parc par matériau
    mergeStaticGroupByMaterial(bStatic);
    buttesRoot.add(bStatic);

    // 7A. ~250 ARBRES VARIÉS MULTI-TONS SUR LES COLLINES (2 InstancedMesh : troncs + houppiers)
    const treePlacements = [];
    let seed = 1867;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const targetTrees = 255;
    let attempts = 0;
    while (treePlacements.length < targetTrees && attempts < 1400) {
      attempts++;
      const a = rand() * Math.PI * 2;
      const rLake = lakeRadiusAt(a);
      const rMax = 1.0 / Math.hypot(Math.cos(a) / (rx * 0.94), Math.sin(a) / (rz * 0.94));
      const rMin = rLake + 18.5;
      if (rMax <= rMin + 4) continue;
      const r = rMin + Math.sqrt(rand()) * (rMax - rMin);
      const tx = Math.cos(a) * r;
      const tz = Math.sin(a) * r;
      // Garde les approches des 2 ponts dégagées
      if (tx > 14 && tx < 96 && Math.abs(tz - eiffZ) < 7.5) continue;
      if (tz > 18 && tz < 96 && Math.abs(tx + 9.5) < 9.5) continue;
      const ty = getButtesHillY(tx, tz);
      if (ty < lakeY + 0.45) continue;
      treePlacements.push({
        x: tx,
        y: ty - 0.15,
        z: tz,
        scale: 0.78 + rand() * 0.72,
        rotY: rand() * Math.PI * 2,
        colorIdx: Math.floor(rand() * 5),
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.8, 6);
    trunkGeo.translate(0, 1.9, 0);
    const foliageGeo = new THREE.DodecahedronGeometry(3.4, 1);
    foliageGeo.scale(1.0, 1.18, 1.0);
    foliageGeo.translate(0, 6.2, 0);

    const matBTreeTrunk = new THREE.MeshStandardMaterial({ color: 0x5d4632, roughness: 0.92, metalness: 0.02 });
    const matBTreeFoliage = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
    const treePalette = [
      new THREE.Color(0x465e35), // Vert olive parisien
      new THREE.Color(0x536b3d), // Vert sauge naturel
      new THREE.Color(0x3c522f), // Feuillage profond
      new THREE.Color(0x637645), // Vert ocre doux
      new THREE.Color(0x5a693b), // Vert tilleul feutré
    ];

    const tCount = treePlacements.length;
    const trunksInst = new THREE.InstancedMesh(trunkGeo, matBTreeTrunk, tCount);
    trunksInst.castShadow = true;
    trunksInst.receiveShadow = true;
    const crownsInst = new THREE.InstancedMesh(foliageGeo, matBTreeFoliage, tCount);
    crownsInst.castShadow = true;
    crownsInst.receiveShadow = true;

    const bDummy = new THREE.Object3D();
    for (let i = 0; i < tCount; i++) {
      const tp = treePlacements[i];
      bDummy.position.set(tp.x, tp.y, tp.z);
      bDummy.rotation.set(0, tp.rotY, 0);
      bDummy.scale.set(tp.scale, tp.scale * (0.9 + (i % 3) * 0.1), tp.scale);
      bDummy.updateMatrix();
      trunksInst.setMatrixAt(i, bDummy.matrix);
      crownsInst.setMatrixAt(i, bDummy.matrix);
      crownsInst.setColorAt(i, treePalette[tp.colorIdx]);
    }
    trunksInst.instanceMatrix.needsUpdate = true;
    crownsInst.instanceMatrix.needsUpdate = true;
    if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
    buttesRoot.add(trunksInst, crownsInst);

    // 7B. 24 LANTERNES DE PARC CHALEUREUSES AUTOUR DU LAC (2 InstancedMesh : fûts + globes émissifs)
    const lPostGeo = new THREE.CylinderGeometry(0.09, 0.18, 3.8, 6);
    lPostGeo.translate(0, 1.9, 0);
    const lGlobeGeo = new THREE.SphereGeometry(0.32, 8, 6);
    lGlobeGeo.translate(0, 4.05, 0);

    matButtesLanternGlobe = new THREE.MeshStandardMaterial({
      color: 0xfff4d6,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.22,
      roughness: 0.25,
      metalness: 0.04,
    });

    const lCount = lanternSpots.length;
    const lPostsInst = new THREE.InstancedMesh(lPostGeo, matBridgeIronDark, lCount);
    const lGlobesInst = new THREE.InstancedMesh(lGlobeGeo, matButtesLanternGlobe, lCount);
    for (let i = 0; i < lCount; i++) {
      const lp = lanternSpots[i];
      bDummy.position.set(lp.x, lp.y, lp.z);
      bDummy.rotation.set(0, 0, 0);
      bDummy.scale.set(1, 1, 1);
      bDummy.updateMatrix();
      lPostsInst.setMatrixAt(i, bDummy.matrix);
      lGlobesInst.setMatrixAt(i, bDummy.matrix);
    }
    lPostsInst.instanceMatrix.needsUpdate = true;
    lGlobesInst.instanceMatrix.needsUpdate = true;
    buttesRoot.add(lPostsInst, lGlobesInst);
  }

  // --- GRANDS PARCS, CIMETIÈRES BOISÉS, GARES PARISIENNES & TOUR MONTPARNASSE (GPS 1:1) ---
  const cityParks = [];
  function addParisPark({ lat, lon, rx, rz, trees = 32, hasLake = false, hasSibylle = false, hasGreenhouse = false, rotY = 0 }) {
    if (hasSibylle) {
      buildButtesChaumontPark({ lat, lon, rx, rz });
      return;
    }
    const pos = gpsToMeters(lat, lon);
    const py = getParisElevation(pos.x, pos.z);
    cityParks.push({ x: pos.x, z: pos.z, rx, rz });

    // Pelouse elliptique subdivisée épousant exactement le relief (aucune découpe sur Montmartre / Sainte-Geneviève)
    const lawn = new THREE.Mesh(
      createTerrainEllipseGeometry(pos.x, pos.z, rx, rz, rotY, 0.16, 8, 28),
      matParkLawn
    );
    lawn.receiveShadow = true;
    staticCityLandmarks.add(lawn);

    // Allées sablées en croix conformées au relief à travers le parc
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const pA0 = { x: pos.x - rx * 0.90 * cosR, z: pos.z + rx * 0.90 * sinR };
    const pA1 = { x: pos.x + rx * 0.90 * cosR, z: pos.z - rx * 0.90 * sinR };
    const pB0 = { x: pos.x - rz * 0.90 * sinR, z: pos.z - rz * 0.90 * cosR };
    const pB1 = { x: pos.x + rz * 0.90 * sinR, z: pos.z + rz * 0.90 * cosR };
    const pathA = new THREE.Mesh(createTerrainRibbonGeometry([pA0, pA1], 4.2, 0.24, 18), matParkPath);
    pathA.receiveShadow = true;
    staticCityLandmarks.add(pathA);
    const pathB = new THREE.Mesh(createTerrainRibbonGeometry([pB0, pB1], 4.2, 0.24, 18), matParkPath);
    pathB.receiveShadow = true;
    staticCityLandmarks.add(pathB);

    if (hasLake) {
      const lake = new THREE.Mesh(
        createTerrainEllipseGeometry(pos.x, pos.z, rx * 0.36, rz * 0.36, rotY, 0.28, 4, 22),
        matCanalWater
      );
      staticCityLandmarks.add(lake);
    }

    if (hasGreenhouse) {
      const gx = pos.x + rx * 0.22;
      const gz = pos.z - rz * 0.2;
      const gy = getParisElevation(gx, gz);
      const serre = new THREE.Mesh(new THREE.BoxGeometry(46, 15, 22), matGlassLOD);
      serre.position.set(gx, gy + 7.5, gz);
      staticCityLandmarks.add(serre);
    }

    for (let t = 0; t < trees; t++) {
      const a = (t / trees) * Math.PI * 2 + (t % 3) * 0.27;
      const frac = 0.48 + ((t * 17) % 10) * 0.044;
      registerCityTree(pos.x + Math.cos(a) * rx * frac, pos.z + Math.sin(a) * rz * frac);
    }
  }

  addParisPark({ lat: 48.8809, lon: 2.3828, rx: 220, rz: 185, trees: 78, hasLake: true, hasSibylle: true }); // Parc des Buttes-Chaumont
  addParisPark({ lat: 48.8614, lon: 2.3934, rx: 245, rz: 215, trees: 54 });                                   // Cimetière du Père-Lachaise
  addParisPark({ lat: 48.8878, lon: 2.3302, rx: 145, rz: 170, trees: 36 });                                   // Cimetière de Montmartre (Ouest du Sacré-Cœur !)
  // Jardin des Plantes : exclu des îlots génériques (modélisé en détail à la française dans case 'jardin-des-plantes')
  {
    const jdpP = gpsToMeters(48.8439, 2.3598);
    cityParks.push({ x: jdpP.x, z: jdpP.z, rx: 185, rz: 125 });
  }
  addParisPark({ lat: 48.8648, lon: 2.3375, rx: 64,  rz: 108, trees: 20 });                                   // Jardin du Palais-Royal
  addParisPark({ lat: 48.8902, lon: 2.3168, rx: 140, rz: 120, trees: 28, hasLake: true });                    // Parc Martin-Luther-King (Batignolles)
  addParisPark({ lat: 48.8222, lon: 2.3382, rx: 185, rz: 150, trees: 38, hasLake: true });                    // Parc Montsouris
  addParisPark({ lat: 48.8415, lon: 2.2750, rx: 165, rz: 128, trees: 28, hasGreenhouse: true });              // Parc André-Citroën

  // 4 Grandes Gares Parisiennes (façades Beaux-Arts 1:1, doubles halles verrières à arcs alignés, quais & trains, Beffroi Gare de Lyon)
  function addParisTrainStation({ lat, lon, w, d, rotY = 0, hasClockTower = false }) {
    const pos = gpsToMeters(lat, lon);
    const py = getParisElevation(pos.x, pos.z);
    cityParks.push({ x: pos.x, z: pos.z, rx: Math.max(w, d) * 0.62, rz: Math.max(w, d) * 0.62 });
    const g = new THREE.Group();
    g.position.set(pos.x, py, pos.z);
    g.rotation.y = rotY;
    // Socle parvis fin (y_top = 0,030 m -> laisse 100 % des rues OSM périphériques visibles sans aucun recouvrement !)
    const parvis = new THREE.Mesh(new THREE.BoxGeometry(w + 18, 0.04, d + 14), matParkPath);
    parvis.position.y = 0.01;
    parvis.receiveShadow = true;
    g.add(parvis);

    const headZ = d * 0.5 - 12;
    const shedLen = d - 26;
    const shedCenterZ = -13;
    const hallR = w * 0.235;

    // 1. Bâtiment voyageurs Beaux-Arts fenestré (côté parvis +Z) + toit pentu d'ardoise bleutée
    const head = new THREE.Mesh(createTiledBoxGeo(w, 22, 24, 22), matMonumentFacade);
    head.position.set(0, 11, headZ);
    g.add(head);
    addMonumentGableRoof(g, w + 1, 6.0, 23, 0, 22, headZ, matVosgesSlate, 'x');
    // Avant-corps central monumental fenestré, corniche, fronton classique triangulaire & grande horloge dorée
    const cent = new THREE.Mesh(createTiledBoxGeo(w * 0.34, 25.5, 27, 20), matMonumentFacade);
    cent.position.set(0, 12.75, headZ + 0.5);
    const centCornice = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 1.8, 28.4), matParisWhite);
    centCornice.position.set(0, 25.6, headZ + 0.5);
    g.add(cent, centCornice);
    addMonumentGableRoof(g, w * 0.36, 6.8, 5.2, 0, 26.5, d * 0.5 + 1.0, matParisWhite, 'z');
    // Grande horloge de fronton (cercle doré + cadran blanc lumineux)
    const frontClkRim = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.7, 16), matGold);
    frontClkRim.rotation.x = Math.PI * 0.5;
    frontClkRim.position.set(0, 29.2, d * 0.5 + 3.6);
    const frontClkFace = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.85, 16), matParisWhite);
    frontClkFace.rotation.x = Math.PI * 0.5;
    frontClkFace.position.set(0, 29.2, d * 0.5 + 3.65);
    g.add(frontClkRim, frontClkFace);
    // 3 grandes verrières d'entrée cintrées sur la façade principale
    [-w * 0.28, 0, w * 0.28].forEach((ax) => {
      const archGlass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, 13.5, 1.2), matGlassLOD);
      archGlass.position.set(ax, 8.2, d * 0.5 + 0.6);
      g.add(archGlass);
    });

    // 2. Murs latéraux Beaux-Arts (Est & Ouest) + colonnade centrale supportant les 2 grandes halles ferroviaires !
    [-w * 0.485, w * 0.485].forEach((sx) => {
      const sideWall = new THREE.Mesh(createTiledBoxGeo(4.2, 12.5, shedLen, 22), matMonumentFacade);
      sideWall.position.set(sx, 6.25, shedCenterZ);
      const sideCap = new THREE.Mesh(new THREE.BoxGeometry(5.0, 1.2, shedLen + 1), matParisWhite);
      sideCap.position.set(sx, 12.7, shedCenterZ);
      g.add(sideWall, sideCap);
    });
    for (let pz = -d * 0.46; pz <= d * 0.28; pz += 22) {
      const midCol = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 12.5, 8), matSlate);
      midCol.position.set(0, 6.25, pz);
      g.add(midCol);
    }

    // 3. Double grande halle verrière courbée (ExtrudeGeometry plein-cintre orientée +Y le long de Z -> 100 % collée aux arcs !)
    const vaultGeo = createArchVaultGeo(hallR, shedLen, 16);
    [-w * 0.24, w * 0.24].forEach((hx) => {
      const hall = new THREE.Mesh(vaultGeo, matGlassLOD);
      hall.position.set(hx, 12.2, shedCenterZ);
      g.add(hall);
      for (let rz = -d * 0.48; rz <= d * 0.28; rz += 20) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(hallR + 0.35, 0.55, 6, 18, Math.PI), matSlate);
        rib.position.set(hx, 12.2, rz);
        g.add(rib);
      }
      // Poutre faîtière vitrée courant au sommet de chaque nef
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, shedLen + 0.8), matParisWhite);
      ridge.position.set(hx, 12.2 + hallR + 0.4, shedCenterZ);
      g.add(ridge);
    });

    // 4. Quais voyageurs surélevés, voies ferrées sombres & 3 rames de trains stylisées sous les halles !
    const railBed = new THREE.Mesh(new THREE.BoxGeometry(w - 10, 0.14, shedLen), matSlate);
    railBed.position.set(0, 0.12, shedCenterZ);
    g.add(railBed);
    [-w * 0.34, -w * 0.11, w * 0.11, w * 0.34].forEach((qx, qi) => {
      const plat = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.15, shedLen - 8), matParisWhite);
      plat.position.set(qx, 0.65, shedCenterZ + 2);
      g.add(plat);
      if (qi < 3) {
        const trainX = qx + w * 0.115;
        const trainBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.6, shedLen * 0.62), matParisWhite);
        trainBody.position.set(trainX, 2.0, shedCenterZ + 6 - (qi % 2) * 14);
        const trainStripe = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.9, shedLen * 0.62), matVosgesSlate);
        trainStripe.position.set(trainX, 2.7, shedCenterZ + 6 - (qi % 2) * 14);
        g.add(trainBody, trainStripe);
      }
    });

    if (hasClockTower) {
      // Beffroi / Tour de l'Horloge de la Gare de Lyon (67 m) avec ses 4 grands cadrans blancs cerclés d'or & coupole ardoise !
      const tx = -w * 0.43;
      const tz = d * 0.5 - 6;
      const tower = new THREE.Mesh(createTiledBoxGeo(11.4, 54, 11.4, 14), matMonumentFacade);
      tower.position.set(tx, 27, tz);
      const tBalc = new THREE.Mesh(new THREE.BoxGeometry(13.6, 2.0, 13.6), matParisWhite);
      tBalc.position.set(tx, 53.5, tz);
      const tTop = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.5, 9.6), matParisWhite);
      tTop.position.set(tx, 57.0, tz);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(6.8, 10.5, 4), matVosgesSlate);
      spire.position.set(tx, 65.0, tz);
      spire.rotation.y = Math.PI * 0.25;
      const tFin = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.8, 3.8, 8), matGold);
      tFin.position.set(tx, 71.5, tz);
      g.add(tower, tBalc, tTop, spire, tFin);
      // 4 grands cadrans lumineux blancs à cerclage doré (Nord, Sud, Est, Ouest)
      [[0, 5.85, Math.PI * 0.5, 0], [0, -5.85, Math.PI * 0.5, 0], [5.85, 0, 0, Math.PI * 0.5], [-5.85, 0, 0, Math.PI * 0.5]].forEach(([dx, dz, rx, rz]) => {
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.45, 16), matGold);
        rim.rotation.set(rx, 0, rz);
        rim.position.set(tx + dx, 44.5, tz + dz);
        const face = new THREE.Mesh(new THREE.CylinderGeometry(2.75, 2.75, 0.62, 16), matParisWhite);
        face.rotation.set(rx, 0, rz);
        face.position.set(tx + dx, 44.5, tz + dz);
        g.add(rim, face);
      });
    }
    staticCityLandmarks.add(g);
  }

  addParisTrainStation({ lat: 48.8809, lon: 2.3553, w: 118, d: 155, rotY: 0.14 });                      // Gare du Nord
  addParisTrainStation({ lat: 48.8768, lon: 2.3592, w: 108, d: 145, rotY: 0.08 });                      // Gare de l'Est
  addParisTrainStation({ lat: 48.8760, lon: 2.3252, w: 122, d: 135, rotY: -0.22 });                     // Gare Saint-Lazare
  addParisTrainStation({ lat: 48.8448, lon: 2.3735, w: 112, d: 152, rotY: -0.68, hasClockTower: true }); // Gare de Lyon (Beffroi 67 m)

  // Tour Montparnasse (210 m — mur-rideau verre bronze & aluminium brossé, socle Maine-Montparnasse & terrasse panoramique)
  const matMontparnasse = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createMontparnasseTexture(),
    emissive: new THREE.Color(0xffc978),
    emissiveMap: createMontparnasseEmissiveTexture(),
    emissiveIntensity: 0.08,
    roughness: 0.34,
    metalness: 0.32,
  });
  {
    const mpPos = gpsToMeters(48.8421, 2.3219);
    const mpY = getParisElevation(mpPos.x, mpPos.z);
    cityParks.push({ x: mpPos.x, z: mpPos.z, rx: 86, rz: 86 });
    const mpGroup = new THREE.Group();
    mpGroup.position.set(mpPos.x, mpY, mpPos.z);
    mpGroup.rotation.y = 0.46;

    // Parvis minéral & socle commercial Maine-Montparnasse
    const mpBase = new THREE.Mesh(new THREE.BoxGeometry(108, 0.35, 96), matParkPath);
    mpBase.position.y = 0.12;
    mpBase.receiveShadow = true;
    mpGroup.add(mpBase);
    const mpPodium = new THREE.Mesh(new THREE.BoxGeometry(82, 14, 52), matLimestone);
    mpPodium.position.set(0, 7, 16);
    mpGroup.add(mpPodium);
    const mpPodiumGlass = new THREE.Mesh(new THREE.BoxGeometry(83, 6.5, 48), matGlassLOD);
    mpPodiumGlass.position.set(0, 7.5, 16);
    mpGroup.add(mpPodiumGlass);

    // Silhouette en amande / facettée de 59 étages (210 m) à double corps croisé pour des UV parfaitement nets
    const mpCoreMain = new THREE.Mesh(new THREE.BoxGeometry(42, 210, 36), matMontparnasse);
    mpCoreMain.position.set(0, 105, -2);
    mpCoreMain.castShadow = true;
    mpGroup.add(mpCoreMain);
    const mpCoreWings = new THREE.Mesh(new THREE.BoxGeometry(58, 210, 22), matMontparnasse);
    mpCoreWings.position.set(0, 105, -2);
    mpCoreWings.castShadow = true;
    mpGroup.add(mpCoreWings);

    // Couronnement terrasse panoramique 59e étage + garde-corps métallique + mât technique
    const mpCrown = new THREE.Mesh(new THREE.BoxGeometry(59.5, 3.6, 23.5), matSlate);
    mpCrown.position.set(0, 211.5, -2);
    mpGroup.add(mpCrown);
    const mpCrownCenter = new THREE.Mesh(new THREE.BoxGeometry(43.5, 3.6, 37.5), matSlate);
    mpCrownCenter.position.set(0, 211.5, -2);
    mpGroup.add(mpCrownCenter);
    const mpPenthouse = new THREE.Mesh(new THREE.BoxGeometry(24, 5.5, 16), matBridgeStone);
    mpPenthouse.position.set(0, 215.5, -2);
    mpGroup.add(mpPenthouse);
    const mpMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 14, 8), matBridgeStone);
    mpMast.position.set(0, 224.5, -2);
    mpGroup.add(mpMast);

    staticCityLandmarks.add(mpGroup);
  }

  // Église Saint-Sulpice (façade classique de Servandoni à double colonnade superposée & 2 tours asymétriques 73 m / 68 m)
  {
    const ssPos = gpsToMeters(48.8509, 2.3348);
    const ssY = getParisElevation(ssPos.x, ssPos.z);
    cityParks.push({ x: ssPos.x, z: ssPos.z, rx: 64, rz: 48 });
    const ssG = new THREE.Group();
    ssG.position.set(ssPos.x, ssY, ssPos.z);
    // Grande nef classique, bas-côtés & toit à double pente
    const ssBody = new THREE.Mesh(createTiledBoxGeo(88, 27, 46, 22), matMonumentFacade);
    ssBody.position.set(28, 13.5, 0);
    ssG.add(ssBody);
    addMonumentGableRoof(ssG, 86, 8.5, 34, 28, 27, 0, matSlate, 'x');
    const ssApse = new THREE.Mesh(createTiledCylGeo(16, 16, 25, 14, 22), matMonumentFacade);
    ssApse.position.set(72, 12.5, 0);
    const ssApseCap = new THREE.Mesh(new THREE.ConeGeometry(16.4, 7.5, 14), matSlate);
    ssApseCap.position.set(72, 28.5, 0);
    ssG.add(ssApse, ssApseCap);
    // Double péristyle superposé de Servandoni (ordre dorique en bas, ionique à l'étage, loggia & balustrade !)
    const ssPortico = new THREE.Mesh(new THREE.BoxGeometry(10, 31, 34), matParisWhite);
    ssPortico.position.set(-15, 15.5, 0);
    const ssCorniceMid = new THREE.Mesh(new THREE.BoxGeometry(13.5, 1.8, 48), matParisWhite);
    ssCorniceMid.position.set(-17.5, 15.2, 0);
    const ssCorniceTop = new THREE.Mesh(new THREE.BoxGeometry(13.8, 2.4, 48), matParisWhite);
    ssCorniceTop.position.set(-17.5, 30.8, 0);
    ssG.add(ssPortico, ssCorniceMid, ssCorniceTop);
    for (let cz = -12; cz <= 12; cz += 4.0) {
      const colLow = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.74, 13.5, 8), matParisWhite);
      colLow.position.set(-22.2, 7.2, cz);
      const colHigh = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.62, 13.5, 8), matParisWhite);
      colHigh.position.set(-22.2, 22.8, cz);
      ssG.add(colLow, colHigh);
    }
    // Tour Nord (73 m, achevée par Chalgrin : étage octogonal à colonnes + coupole) & Tour Sud (68 m, inachevée à couronnement plat)
    [-20, 20].forEach((tz, ti) => {
      const isNorth = ti === 0;
      const baseT = new THREE.Mesh(new THREE.BoxGeometry(13.0, 48, 13.0), matMonumentFacade);
      baseT.position.set(-15, 24, tz);
      const midRing = new THREE.Mesh(new THREE.BoxGeometry(14.0, 1.6, 14.0), matParisWhite);
      midRing.position.set(-15, 48.2, tz);
      ssG.add(baseT, midRing);
      if (isNorth) {
        const oct1 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 13.5, 8), matParisWhite);
        oct1.position.set(-15, 55.5, tz);
        const oct2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.8, 8.5, 8), matParisWhite);
        oct2.position.set(-15, 66.2, tz);
        const capN = new THREE.Mesh(new THREE.SphereGeometry(4.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), matSlate);
        capN.position.set(-15, 70.2, tz);
        ssG.add(oct1, oct2, capN);
      } else {
        const topS = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 6.0, 18.5, 8), matLimestone);
        topS.position.set(-15, 58.0, tz);
        const flatRim = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.0, 1.2, 8), matParisWhite);
        flatRim.position.set(-15, 67.6, tz);
        ssG.add(topS, flatRim);
      }
    });
    staticCityLandmarks.add(ssG);
  }

  // Parc Monceau (grand parc vert arboré conformé au relief)
  const monceauPos = gpsToMeters(48.8794, 2.3088);
  cityPlaces.push({ x: monceauPos.x, z: monceauPos.z, r: 115 });
  const monceauLawn = new THREE.Mesh(
    createTerrainEllipseGeometry(monceauPos.x, monceauPos.z, 113, 113, 0, 0.12, 6, 30),
    matParkLawn
  );
  monceauLawn.receiveShadow = true;
  staticCityLandmarks.add(monceauLawn);
  for (let a = 0; a < 54; a++) {
    const ang = (a / 54) * Math.PI * 2 + (a % 3) * 0.14;
    const rad = 20 + ((a * 37) % 82);
    registerCityTree(monceauPos.x + Math.cos(ang) * rad, monceauPos.z + Math.sin(ang) * rad);
  }

  // Place des Vosges (Henri IV, 1612 — 36 pavillons Louis XIII en brique rosée douce, chaînages pierre blonde,
  // arcades ouvertes, fenêtres à meneaux, toits ardoise bleutée à lucarnes, Pavillons du Roi & de la Reine ajourés & Square Louis-XIII)
  const vosgesPos = gpsToMeters(48.8556, 2.3655);
  cityPlaces.push({ x: vosgesPos.x, z: vosgesPos.z, r: 86 });
  {
    const vg = new THREE.Group();
    vg.position.set(vosgesPos.x, 0, vosgesPos.z);
    vg.rotation.y = -0.23; // Alignement exact sur la trame OSM du Marais (Rue de Birague / Francs-Bourgeois) !

    // Chaussée & promenade sablée périphérique (y_top = 0,03 m) + Square Louis-XIII verdoyant à allées en croix
    const vPlaza = new THREE.Mesh(new THREE.BoxGeometry(132, 0.04, 132), matParkPath);
    vPlaza.position.y = 0.01;
    vPlaza.receiveShadow = true;
    const vLawn = new THREE.Mesh(new THREE.BoxGeometry(88, 0.04, 88), matParkLawn);
    vLawn.position.y = 0.025;
    vLawn.receiveShadow = true;
    const vPathX = new THREE.Mesh(new THREE.BoxGeometry(92, 0.04, 9.5), matParkPath);
    vPathX.position.y = 0.036;
    const vPathZ = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.04, 92), matParkPath);
    vPathZ.position.y = 0.036;
    const vRing = new THREE.Mesh(new THREE.CylinderGeometry(14, 14.5, 0.06, 20), matParkPath);
    vRing.position.y = 0.042;
    vg.add(vPlaza, vLawn, vPathX, vPathZ, vRing);

    // 4 ailes de pavillons Louis XIII (brique douce + pierre blonde + arcades + fenêtres 1:1) avec passages ouverts !
    // Ailes Ouest & Est (continuées entre les angles, interrompues doucement aux rues d'angle)
    [-58, 58].forEach((ox) => {
      const wing = new THREE.Mesh(createTiledBoxGeo(13.5, 14.8, 108, 18), matVosgesFacade);
      wing.position.set(ox, 7.4, 0);
      vg.add(wing);
      addMonumentGableRoof(vg, 13.8, 4.6, 108, ox, 14.8, 0, matVosgesSlate, 'z');
      // Lucarnes en pierre blanche & cheminées rythmant les toits d'ardoise
      for (let kz = -44; kz <= 44; kz += 14.6) {
        const dorm = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.5, 2.2), matParisWhite);
        dorm.position.set(ox, 16.4, kz);
        const chim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 2.6), matParisWhite);
        chim.position.set(ox, 19.8, kz + 5);
        vg.add(dorm, chim);
      }
    });
    // Ailes Nord & Sud : divisées de part et d'autre des Pavillons de la Reine (Nord) & du Roi (Sud) à grandes arches ouvertes !
    [-58, 58].forEach((oz) => {
      [-35, 35].forEach((sx) => {
        const wing = new THREE.Mesh(createTiledBoxGeo(48, 14.8, 13.5, 18), matVosgesFacade);
        wing.position.set(sx, 7.4, oz);
        vg.add(wing);
        addMonumentGableRoof(vg, 48, 4.6, 13.8, sx, 14.8, oz, matVosgesSlate, 'x');
        for (let kx = -18; kx <= 18; kx += 12) {
          const dorm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.5, 11.6), matParisWhite);
          dorm.position.set(sx + kx, 16.4, oz);
          const chim = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 1.6), matParisWhite);
          chim.position.set(sx + kx + 4, 19.8, oz);
          vg.add(dorm, chim);
        }
      });
      // Pavillon du Roi (Sud) & Pavillon de la Reine (Nord) : 2 piles latérales + passage central ouvert en arche !
      [-7.8, 7.8].forEach((px) => {
        const pier = new THREE.Mesh(createTiledBoxGeo(6.4, 17.5, 15.6, 12), matVosgesFacade);
        pier.position.set(px, 8.75, oz);
        vg.add(pier);
      });
      const pavUpper = new THREE.Mesh(createTiledBoxGeo(22, 11.2, 15.6, 14), matVosgesFacade);
      pavUpper.position.set(0, 12.6, oz);
      const pavCornice = new THREE.Mesh(new THREE.BoxGeometry(23.2, 1.2, 16.6), matParisWhite);
      pavCornice.position.set(0, 18.4, oz);
      const pavRoof = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 13.4, 7.8, 4), matVosgesSlate);
      pavRoof.rotation.y = Math.PI * 0.25;
      pavRoof.position.set(0, 22.8, oz);
      const pavCrest = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.7, 0.8), matGold);
      pavCrest.position.set(0, 26.9, oz);
      vg.add(pavUpper, pavCornice, pavRoof, pavCrest);
    });

    // 4 fontaines monumentales sculptées (bassins octogonaux + vasques blanches + jets d'eau) + Statue équestre Louis XIII
    [[-24, -24], [24, -24], [-24, 24], [24, 24]].forEach(([fx, fz]) => {
      const fRim = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.9, 12), matParisWhite);
      fRim.position.set(fx, 0.48, fz);
      const fWat = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.3, 12), matCanalWater);
      fWat.position.set(fx, 0.85, fz);
      const fVasq = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 0.6, 2.2, 10), matParisWhite);
      fVasq.position.set(fx, 1.9, fz);
      const fJet = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.8, 2.4, 8), matGlassLOD);
      fJet.position.set(fx, 3.8, fz);
      vg.add(fRim, fWat, fVasq, fJet);
    });
    addEquestrianMonument(vg, 0, 0.08, 0, 0, matParisWhite, matParisWhite, 1.05);
    staticCityLandmarks.add(vg);

    // Tilleuls alignés selon le même angle du Marais (-0.23 rad)
    const cV = Math.cos(-0.23);
    const sV = Math.sin(-0.23);
    for (let vx = -36; vx <= 36; vx += 18) {
      for (let vz = -36; vz <= 36; vz += 18) {
        if (Math.abs(vx) < 12 || Math.abs(vz) < 12) continue;
        if (Math.abs(Math.abs(vx) - 24) < 7 && Math.abs(Math.abs(vz) - 24) < 7) continue;
        registerCityTree(vosgesPos.x + vx * cV + vz * sV, vosgesPos.z - vx * sV + vz * cV);
      }
    }
  }

  // ==========================================================================
  // 3B. PLACE DE LA CONCORDE & JARDIN DES TUILERIES HD (PALETTE PARISIENNE HARMONISÉE)
  // - Place de la Concorde : esplanade octogonale en granit clair recouvrant
  //   proprement les voies OSM enchevêtrées, anneau routier périphérique net,
  //   balustrades & fossés de Gabriel, jets d'eau Hittorff, 20 colonnes rostrales
  // - Jardin des Tuileries (Le Nôtre) : Grand Bassin Octogonal + Grand Bassin
  //   Rond, Grande Allée sablée, parterres fleuris doux, Orangerie & Jeu de Paume
  //   néoclassiques, ~280 arbres de bosquets (InstancedMesh) & 24 lanternes
  // ==========================================================================
  function buildConcordeAndTuileries() {
    const AXE_ROT = -0.442; // Alignement exact Axe Historique (Louvre <-> Tuileries <-> Concorde <-> Étoile)

    const matCTGranite = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.86, metalness: 0.04 });
    const matCTRoad = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.90, metalness: 0.03 });
    const matCTStone = new THREE.MeshStandardMaterial({ color: 0xe2d8c5, roughness: 0.82, metalness: 0.04 });
    const matCTSlate = new THREE.MeshStandardMaterial({ color: 0x3f4a54, roughness: 0.62, metalness: 0.24 });
    const matCTLawn = new THREE.MeshStandardMaterial({ color: 0x4d6838, roughness: 0.90, metalness: 0.02 });
    const matCTLawnLight = new THREE.MeshStandardMaterial({ color: 0x5a7342, roughness: 0.88, metalness: 0.02 });
    const matCTHedge = new THREE.MeshStandardMaterial({ color: 0x3b522c, roughness: 0.90, metalness: 0.02 });
    const matCTGravel = new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.92, metalness: 0.02 });
    const matCTWater = new THREE.MeshStandardMaterial({ color: 0x274b63, roughness: 0.17, metalness: 0.26 });
    const matCTFoam = new THREE.MeshStandardMaterial({
      color: 0xeaf4fa,
      emissive: new THREE.Color(0x9ec4d8),
      emissiveIntensity: 0.18,
      roughness: 0.24,
      metalness: 0.04,
    });
    const matCTBronze = new THREE.MeshStandardMaterial({ color: 0x294438, roughness: 0.44, metalness: 0.50 });
    const matCTGold = new THREE.MeshStandardMaterial({ color: 0xdcb44c, roughness: 0.30, metalness: 0.72 });
    const matCTFlowerRose = new THREE.MeshStandardMaterial({ color: 0xb37880, roughness: 0.90 });
    const matCTFlowerLav = new THREE.MeshStandardMaterial({ color: 0x8980a3, roughness: 0.90 });
    const matCTFlowerCream = new THREE.MeshStandardMaterial({ color: 0xdfd5be, roughness: 0.90 });
    const matCTFlowerOchre = new THREE.MeshStandardMaterial({ color: 0xc29f64, roughness: 0.90 });

    matConcordeWarmGlow = new THREE.MeshStandardMaterial({
      color: 0xffefd0,
      emissive: new THREE.Color(0xffb84e),
      emissiveIntensity: 0.20,
      roughness: 0.30,
      metalness: 0.08,
    });
    matTuileriesWarmGlow = new THREE.MeshStandardMaterial({
      color: 0xffefd0,
      emissive: new THREE.Color(0xffb84e),
      emissiveIntensity: 0.18,
      roughness: 0.30,
      metalness: 0.08,
    });

    // ---- PARTIE A : PLACE DE LA CONCORDE (centre GPS exact Obélisque : -1738.3, -248.3) ----
    const concRoot = new THREE.Group();
    concRoot.name = 'PlaceConcordeHD';
    concRoot.position.set(-1738.3, 0, -248.3);
    concRoot.rotation.y = AXE_ROT;
    worldGroup.add(concRoot);

    const concStatic = new THREE.Group();
    const addCPart = (geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx0 || ry0 || rz0) m.rotation.set(rx0, ry0, rz0);
      m.castShadow = true;
      m.receiveShadow = true;
      concStatic.add(m);
      return m;
    };

    // 1. Grande esplanade octogonale en granit clair (y = 0,28 m -> masque 100 % les voies OSM enchevêtrées à 0,06..0,22 m)
    const octShape = new THREE.Shape();
    const ox = 122;
    const oz = 108;
    const chamf = 34;
    octShape.moveTo(-ox + chamf, -oz);
    octShape.lineTo(ox - chamf, -oz);
    octShape.lineTo(ox, -oz + chamf);
    octShape.lineTo(ox, oz - chamf);
    octShape.lineTo(ox - chamf, oz);
    octShape.lineTo(-ox + chamf, oz);
    octShape.lineTo(-ox, oz - chamf);
    octShape.lineTo(-ox, -oz + chamf);
    octShape.closePath();
    const octGeo = new THREE.ExtrudeGeometry(octShape, { depth: 0.34, bevelEnabled: false });
    octGeo.rotateX(Math.PI * 0.5);
    const octPlaza = new THREE.Mesh(octGeo, matCTGranite);
    octPlaza.position.y = 0.28;
    octPlaza.receiveShadow = true;
    concStatic.add(octPlaza);

    // 2. Voirie périphérique parisienne ordonnée & symétrique (y = 0,305 m : anneau extérieur + 4 débouchés nets)
    const addConcRoad = (w, d, x, z, ry = 0) => {
      const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), matCTRoad);
      r.position.set(x, 0.305, z);
      if (ry) r.rotation.y = ry;
      r.receiveShadow = true;
      concStatic.add(r);
    };
    // Cadre routier propre ceinturant l'esplanade centrale (laissant l'Obélisque et les 2 Fontaines sur un grand îlot unifié)
    addConcRoad(216, 15, 0, -96);   // Chaussée Nord (devant Crillon & Marine)
    addConcRoad(216, 15, 0, 96);    // Chaussée Sud (côté Seine / Pont de la Concorde)
    addConcRoad(15, 192, -108, 0);  // Chaussée Ouest (débouché Champs-Élysées)
    addConcRoad(15, 192, 108, 0);   // Chaussée Est (devant la Grille des Tuileries)
    // Anneau central circulaire propre autour de l'îlot de l'Obélisque (r = 25..36 m)
    const obRingGeo = new THREE.RingGeometry(24.6, 35.8, 36);
    obRingGeo.rotateX(-Math.PI * 0.5);
    const obRing = new THREE.Mesh(obRingGeo, matCTRoad);
    obRing.position.y = 0.312;
    obRing.receiveShadow = true;
    concStatic.add(obRing);
    // Îlot central granit surélevé sous l'Obélisque & 2 îlots piétons sous les Fontaines Hittorff (affleurants à 0,32 m)
    const obIsland = new THREE.Mesh(new THREE.CylinderGeometry(24.4, 24.8, 0.14, 32), matCTGranite);
    obIsland.position.set(0, 0.32, 0);
    obIsland.receiveShadow = true;
    concStatic.add(obIsland);
    [-54, 52].forEach((fz) => {
      const fIsland = new THREE.Mesh(new THREE.CylinderGeometry(13.6, 14.0, 0.14, 24), matCTGranite);
      fIsland.position.set(8, 0.32, fz);
      fIsland.receiveShadow = true;
      concStatic.add(fIsland);
    });
    // 4 raccords routiers axiaux propres (Champs-Élysées Ouest, Rue Royale Nord, Pont de la Concorde Sud)
    addConcRoad(76, 16, -72, 0);    // Axe Champs-Élysées -> Anneau Obélisque
    addConcRoad(15, 64, 0, -66);    // Axe Rue Royale (entre Crillon & Marine)
    addConcRoad(16, 64, 0, 66);     // Axe Pont de la Concorde

    // 3. Balustrades octogonales & Fossés de Gabriel (parterres verts bordés de pierre aux 4 pans coupés)
    const balustradeSegs = [
      [-86, -108, -22, -108], [22, -108, 86, -108],
      [-86, 108, -22, 108],   [22, 108, 86, 108],
      [-122, -74, -122, -22], [-122, 22, -122, 74],
      [122, -74, 122, -22],   [122, 22, 122, 74],
      [-122, -74, -86, -108], [86, -108, 122, -74],
      [-122, 74, -86, 108],   [86, 108, 122, 74],
    ];
    for (const [x0, z0, x1, z1] of balustradeSegs) {
      const l = Math.hypot(x1 - x0, z1 - z0);
      const ang = -Math.atan2(z1 - z0, x1 - x0);
      addCPart(new THREE.BoxGeometry(l, 1.15, 0.72), matCTStone, (x0 + x1) * 0.5, 0.86, (z0 + z1) * 0.5, 0, ang, 0);
      addCPart(new THREE.BoxGeometry(l + 0.2, 0.18, 0.96), matCTStone, (x0 + x1) * 0.5, 1.50, (z0 + z1) * 0.5, 0, ang, 0);
    }
    // 4 pelouses géométriques des anciens fossés de Gabriel dans les angles de la place
    [[-92, -82], [92, -82], [-92, 82], [92, 82]].forEach(([gx, gz]) => {
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(22, 0.14, 16), matCTLawn);
      lawn.position.set(gx, 0.34, gz);
      lawn.receiveShadow = true;
      concStatic.add(lawn);
    });

    // 4. Jets d'eau écumeux & lueur dorée sur les 2 Fontaines de Hittorff (Nord z = -54, Sud z = +52)
    [-54, 52].forEach((fz) => {
      // Bassin d'eau ardoise raffiné + couronne de 8 jets blancs jaillissants
      const wDisk = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.2, 0.28, 24), matCTWater);
      wDisk.position.set(8, 1.16, fz);
      wDisk.receiveShadow = true;
      concStatic.add(wDisk);
      addCPart(new THREE.TorusGeometry(6.8, 0.22, 6, 20), matCTFoam, 8, 1.32, fz, Math.PI * 0.5, 0, 0);
      addCPart(new THREE.CylinderGeometry(0.18, 0.65, 3.6, 8), matCTFoam, 8, 10.6, fz);
      addCPart(new THREE.CylinderGeometry(3.2, 4.2, 0.45, 16), matCTFoam, 8, 5.1, fz);
      addCPart(new THREE.TorusGeometry(4.5, 0.18, 6, 16), matConcordeWarmGlow, 8, 1.38, fz, Math.PI * 0.5, 0, 0);
    });
    // Éclairage nocturne subtil au pied de l'Obélisque de Louxor & des colonnades Gabriel
    addCPart(new THREE.TorusGeometry(8.2, 0.22, 6, 24), matConcordeWarmGlow, 0, 0.32, 0, Math.PI * 0.5, 0, 0);
    [-58, 58].forEach((gx) => {
      addCPart(new THREE.BoxGeometry(82, 0.55, 1.2), matConcordeWarmGlow, gx, 7.2, -162);
    });

    mergeStaticGroupByMaterial(concStatic);
    concRoot.add(concStatic);

    // 5. 20 COLONNES ROSTRALES BRONZE & OR CEINTURANT LA PLACE (2 InstancedMesh)
    const rostralCoords = [
      [-86, -104], [-44, -104], [44, -104], [86, -104],
      [-86, 104],  [-44, 104],  [44, 104],  [86, 104],
      [-118, -72], [-118, -28], [-118, 28], [-118, 72],
      [118, -72],  [118, -28],  [118, 28],  [118, 72],
      [-26, -34],  [26, -34],   [-26, 34],  [26, 34],
    ];
    const rPostGeo = new THREE.CylinderGeometry(0.24, 0.44, 7.2, 8);
    rPostGeo.translate(0, 3.6, 0);
    const rGlobeGeo = new THREE.SphereGeometry(0.54, 8, 6);
    rGlobeGeo.translate(0, 7.55, 0);
    matConcordeRostralGlobe = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.22,
      roughness: 0.24,
      metalness: 0.04,
    });
    const rPostsInst = new THREE.InstancedMesh(rPostGeo, matCTBronze, rostralCoords.length);
    const rGlobesInst = new THREE.InstancedMesh(rGlobeGeo, matConcordeRostralGlobe, rostralCoords.length);
    const cDummy = new THREE.Object3D();
    for (let i = 0; i < rostralCoords.length; i++) {
      cDummy.position.set(rostralCoords[i][0], 0.28, rostralCoords[i][1]);
      cDummy.rotation.set(0, 0, 0);
      cDummy.scale.set(1, 1, 1);
      cDummy.updateMatrix();
      rPostsInst.setMatrixAt(i, cDummy.matrix);
      rGlobesInst.setMatrixAt(i, cDummy.matrix);
    }
    rPostsInst.instanceMatrix.needsUpdate = true;
    rGlobesInst.instanceMatrix.needsUpdate = true;
    concRoot.add(rPostsInst, rGlobesInst);

    // ---- PARTIE B : JARDIN DES TUILERIES HD (Le Nôtre, aligné sur l'Axe Historique) ----
    const tuilRoot = new THREE.Group();
    tuilRoot.name = 'JardinTuileriesHD';
    tuilRoot.position.set(tuileriesCenter.x, 0, tuileriesCenter.z);
    tuilRoot.rotation.y = AXE_ROT;
    worldGroup.add(tuilRoot);

    const tuilStatic = new THREE.Group();
    const addTPart = (geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx0 || ry0 || rz0) m.rotation.set(rx0, ry0, rz0);
      m.castShadow = true;
      m.receiveShadow = true;
      tuilStatic.add(m);
      return m;
    };

    // 1. Socle du jardin à la française (804 × 214 m, vert olive parisien harmonisé) + Grande Allée sablée
    const tBase = new THREE.Mesh(new THREE.BoxGeometry(804, 0.16, 214), matCTLawn);
    tBase.position.set(0, 0.08, 0);
    tBase.receiveShadow = true;
    tuilStatic.add(tBase);

    const addTGravel = (w, d, x, z) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), matCTGravel);
      p.position.set(x, 0.14, z);
      p.receiveShadow = true;
      tuilStatic.add(p);
    };
    addTGravel(800, 26, 0, 0);         // Grande Allée centrale de Le Nôtre
    addTGravel(780, 12, 0, -96);       // Terrasse des Feuillants (Nord, Rue de Rivoli)
    addTGravel(780, 12, 0, 96);        // Terrasse du Bord-de-l'Eau (Sud, Seine)
    addTGravel(12, 196, -275, 0);      // Esplanade Grand Bassin Octogonal
    addTGravel(10, 196, -75, 0);       // Allée transversale Ouest
    addTGravel(10, 196, 85, 0);        // Allée transversale Est
    addTGravel(14, 196, 235, 0);       // Esplanade Grand Bassin Rond
    addTGravel(110, 110, -275, 0);     // Parvis autour du Grand Bassin Octogonal
    addTGravel(92, 92, 235, 0);        // Parvis autour du Grand Bassin Rond

    // Murs de soutènement & balustrades pierre des Terrasses Nord (Feuillants) & Sud (Bord-de-l'Eau)
    for (const tz of [-106, 106]) {
      addTPart(new THREE.BoxGeometry(790, 1.35, 1.1), matCTStone, 0, 0.72, tz);
    }
    // Grille Royale & piliers d'entrée Ouest face à la Place de la Concorde (x = -396)
    [-22, 22].forEach((pz) => {
      addTPart(new THREE.BoxGeometry(3.8, 7.2, 3.8), matCTStone, -396, 3.6, pz);
      addTPart(new THREE.BoxGeometry(2.6, 3.6, 3.4), matCTStone, -396, 8.8, pz);
    });
    // Exèdres courbes en pierre encadrant le Grand Bassin Octogonal
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const a = -0.75 + (k / 4) * 1.5;
        const ex = -275 + Math.cos(a) * side * 56;
        const ez = Math.sin(a) * 56;
        addTPart(new THREE.BoxGeometry(1.2, 1.4, 16), matCTStone, ex, 0.85, ez, 0, -a, 0);
      }
    }

    // 2. GRAND BASSIN OCTOGONAL (Ouest, x = -275, z = 0)
    addTPart(new THREE.CylinderGeometry(35.0, 36.2, 0.95, 8), matCTStone, -275, 0.52, 0, 0, Math.PI / 8, 0);
    const octWater = new THREE.Mesh(new THREE.CylinderGeometry(32.8, 32.8, 0.42, 8), matCTWater);
    octWater.position.set(-275, 0.82, 0);
    octWater.rotation.y = Math.PI / 8;
    octWater.receiveShadow = true;
    tuilStatic.add(octWater);
    addTPart(new THREE.CylinderGeometry(0.45, 2.2, 6.2, 10), matCTFoam, -275, 3.9, 0);
    addTPart(new THREE.TorusGeometry(4.2, 0.25, 6, 16), matCTFoam, -275, 1.06, 0, Math.PI * 0.5, 0, 0);

    // 3. GRAND BASSIN ROND (Est, x = +235, z = 0) + 4 PARTERRES FLEURIS LE NÔTRE
    addTPart(new THREE.CylinderGeometry(24.5, 25.4, 0.9, 28), matCTStone, 235, 0.50, 0);
    const rndWater = new THREE.Mesh(new THREE.CylinderGeometry(22.6, 22.6, 0.40, 28), matCTWater);
    rndWater.position.set(235, 0.78, 0);
    rndWater.receiveShadow = true;
    tuilStatic.add(rndWater);
    addTPart(new THREE.CylinderGeometry(0.38, 1.8, 5.2, 10), matCTFoam, 235, 3.4, 0);

    // 4 grands parterres fleuris symétriques à la française (autour du Bassin Rond & côté Louvre, x = +155 & +325)
    const tFlowers = [matCTFlowerRose, matCTFlowerLav, matCTFlowerCream, matCTFlowerOchre];
    [152, 328].forEach((px, pIdx) => {
      [-48, 48].forEach((pz, sIdx) => {
        const bw = 96;
        const bd = 54;
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.16, bd), matCTLawnLight);
        lawn.position.set(px, 0.18, pz);
        lawn.receiveShadow = true;
        tuilStatic.add(lawn);
        // Haies basses de buis taillé encadrant chaque parterre
        addTPart(new THREE.BoxGeometry(bw + 0.8, 0.58, 0.75), matCTHedge, px, 0.44, pz - bd * 0.5);
        addTPart(new THREE.BoxGeometry(bw + 0.8, 0.58, 0.75), matCTHedge, px, 0.44, pz + bd * 0.5);
        addTPart(new THREE.BoxGeometry(0.75, 0.58, bd), matCTHedge, px - bw * 0.5, 0.44, pz);
        addTPart(new THREE.BoxGeometry(0.75, 0.58, bd), matCTHedge, px + bw * 0.5, 0.44, pz);
        // Broderies florales douces (3 rubans parallèles + médaillon central + statue blanche)
        for (let fi = -1; fi <= 1; fi++) {
          const fm = tFlowers[(pIdx + sIdx + Math.abs(fi)) % tFlowers.length];
          const strip = new THREE.Mesh(new THREE.BoxGeometry(bw - 14, 0.22, 4.2), fm);
          strip.position.set(px, 0.24, pz + fi * 14);
          strip.receiveShadow = true;
          tuilStatic.add(strip);
        }
        addTPart(new THREE.CylinderGeometry(1.1, 1.3, 2.2, 8), matCTStone, px, 1.25, pz);
        addTPart(new THREE.CylinderGeometry(0.45, 0.55, 2.4, 8), matCTStone, px, 3.45, pz);
      });
    });

    // 4. MUSÉE DE L'ORANGERIE (Sud-Ouest, lx = -333, lz = +124) & JEU DE PAUME (Nord-Ouest, lx = -336, lz = -125)
    [
      { lx: -333, lz: 124, len: 92, d: 18 },
      { lx: -336, lz: -125, len: 78, d: 17 },
    ].forEach(({ lx, lz, len, d }) => {
      // Terrasse haute en pierre + corps néoclassique à grandes baies cintrées
      addTPart(new THREE.BoxGeometry(len + 10, 2.6, d + 8), matCTStone, lx, 1.3, lz);
      addTPart(new THREE.BoxGeometry(len, 12.2, d), matCTStone, lx, 8.6, lz);
      // Toiture ardoise en croupe + fronton classique côté Tuileries (+X)
      addMonumentGableRoof(tuilStatic, len - 1, 4.2, d - 0.5, lx, 14.7, lz, matCTSlate, 'x');
      addTPart(new THREE.BoxGeometry(12, 12.6, d + 1.8), matCTStone, lx + len * 0.5 - 5, 8.8, lz);
      addMonumentGableRoof(tuilStatic, 12.5, 3.4, d + 2.0, lx + len * 0.5 - 5, 15.1, lz, matCTStone, 'x');
      // Colonnes corinthiennes du portique Est & grandes baies lumineuses le soir
      for (const cz of [-6.2, -2.1, 2.1, 6.2]) {
        addTPart(new THREE.CylinderGeometry(0.42, 0.48, 10.6, 8), matCTStone, lx + len * 0.5 + 1.4, 8.0, lz + cz);
      }
      for (let wx = -len * 0.42; wx <= len * 0.34; wx += 9.5) {
        addTPart(new THREE.BoxGeometry(4.2, 6.8, d + 0.35), matTuileriesWarmGlow, lx + wx, 8.8, lz);
      }
    });

    mergeStaticGroupByMaterial(tuilStatic);
    tuilRoot.add(tuilStatic);

    // 5. ~280 ARBRES DES BOSQUETS LE NÔTRE (2 InstancedMesh : troncs + houppiers 5 tons harmonisés)
    const tuilTrees = [];
    // Grilles denses des Grands Bosquets (Nord & Sud entre Grand Bassin Octogonal et Grand Bassin Rond)
    for (let tx = -198; tx <= 98; tx += 15.5) {
      if (Math.abs(tx + 75) < 9 || Math.abs(tx - 85) < 9) continue;
      for (const tz of [-82, -64, -46, -28, 28, 46, 64, 82]) {
        // Clairière de la Grande Roue des Tuileries (local -221, -108) dégagée !
        if (Math.hypot(tx + 221, tz + 108) < 42) continue;
        tuilTrees.push({ x: tx, z: tz, s: 0.90 + ((Math.abs(tx + tz) * 7) % 10) * 0.032, ci: Math.abs(Math.round(tx + tz)) % 5 });
      }
    }
    // Doubles allées de marronniers sur les Terrasses Nord (Feuillants) & Sud (Bord-de-l'Eau)
    for (let tx = -360; tx <= 370; tx += 22) {
      for (const tz of [-100, 100]) {
        if (Math.hypot(tx + 221, tz + 108) < 44) continue;
        if (tx < -280 && Math.abs(tz) > 95) continue; // Dégage Orangerie & Jeu de Paume
        tuilTrees.push({ x: tx, z: tz, s: 0.96 + ((Math.abs(tx) * 3) % 8) * 0.03, ci: Math.abs(Math.round(tx)) % 5 });
      }
    }
    // Bosquets encadrant les parterres Est près du Louvre
    for (let tx = 112; tx <= 378; tx += 19) {
      for (const tz of [-86, 86]) {
        tuilTrees.push({ x: tx, z: tz, s: 0.92, ci: (Math.abs(Math.round(tx)) + 2) % 5 });
      }
    }

    const tTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 4.0, 6);
    tTrunkGeo.translate(0, 2.0, 0);
    const tCrownGeo = new THREE.DodecahedronGeometry(3.3, 1);
    tCrownGeo.scale(1.0, 1.14, 1.0);
    tCrownGeo.translate(0, 6.2, 0);
    const matTTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, metalness: 0.02 });
    const matTCrown = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
    const tTreePal = [
      new THREE.Color(0x465e35),
      new THREE.Color(0x536b3d),
      new THREE.Color(0x3c522f),
      new THREE.Color(0x637645),
      new THREE.Color(0x5a693b),
    ];

    const ttCount = tuilTrees.length;
    const ttTrunks = new THREE.InstancedMesh(tTrunkGeo, matTTrunk, ttCount);
    ttTrunks.castShadow = true;
    ttTrunks.receiveShadow = true;
    const ttCrowns = new THREE.InstancedMesh(tCrownGeo, matTCrown, ttCount);
    ttCrowns.castShadow = true;
    ttCrowns.receiveShadow = true;
    for (let i = 0; i < ttCount; i++) {
      const t = tuilTrees[i];
      cDummy.position.set(t.x, 0.16, t.z);
      cDummy.rotation.set(0, i * 1.19, 0);
      cDummy.scale.set(t.s, t.s * (0.94 + (i % 3) * 0.06), t.s);
      cDummy.updateMatrix();
      ttTrunks.setMatrixAt(i, cDummy.matrix);
      ttCrowns.setMatrixAt(i, cDummy.matrix);
      ttCrowns.setColorAt(i, tTreePal[t.ci % tTreePal.length]);
    }
    ttTrunks.instanceMatrix.needsUpdate = true;
    ttCrowns.instanceMatrix.needsUpdate = true;
    if (ttCrowns.instanceColor) ttCrowns.instanceColor.needsUpdate = true;
    tuilRoot.add(ttTrunks, ttCrowns);

    // 6. 24 LAMPADAIRES PARISIENS LE LONG DE LA GRANDE ALLÉE & DES 2 BASSINS (2 InstancedMesh)
    const tuilLanterns = [];
    for (let lx = -355; lx <= 360; lx += 65) {
      tuilLanterns.push({ x: lx, z: -14.5 });
      tuilLanterns.push({ x: lx, z: 14.5 });
    }
    const tlPostGeo = new THREE.CylinderGeometry(0.08, 0.16, 4.2, 6);
    tlPostGeo.translate(0, 2.1, 0);
    const tlGlobeGeo = new THREE.SphereGeometry(0.32, 8, 6);
    tlGlobeGeo.translate(0, 4.45, 0);
    matTuileriesLanternGlobe = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.20,
      roughness: 0.24,
      metalness: 0.04,
    });
    const tlPosts = new THREE.InstancedMesh(tlPostGeo, matCTBronze, tuilLanterns.length);
    const tlGlobes = new THREE.InstancedMesh(tlGlobeGeo, matTuileriesLanternGlobe, tuilLanterns.length);
    for (let i = 0; i < tuilLanterns.length; i++) {
      cDummy.position.set(tuilLanterns[i].x, 0.16, tuilLanterns[i].z);
      cDummy.rotation.set(0, 0, 0);
      cDummy.scale.set(1, 1, 1);
      cDummy.updateMatrix();
      tlPosts.setMatrixAt(i, cDummy.matrix);
      tlGlobes.setMatrixAt(i, cDummy.matrix);
    }
    tlPosts.instanceMatrix.needsUpdate = true;
    tlGlobes.instanceMatrix.needsUpdate = true;
    tuilRoot.add(tlPosts, tlGlobes);
  }
  buildConcordeAndTuileries();

  // Arbres des grands parcs parisiens (Luxembourg, Invalides — les bosquets des Tuileries sont gérés par buildConcordeAndTuileries)
  for (let lx = -165; lx <= 165; lx += 44) {
    for (let lz = -175; lz <= 175; lz += 44) {
      if (Math.abs(lx) < 42 && Math.abs(lz) < 42) continue;
      registerCityTree(luxPos.x + lx, luxPos.z + 20 + lz);
    }
  }

  // Esplanade des Invalides & Hôtel National des Invalides (Dôme doré 107 m dans l'axe du Pont Alexandre-III)
  const invEsplanadeN = gpsToMeters(48.8622, 2.3134);
  const invEsplanadeS = gpsToMeters(48.8572, 2.3128);
  const invPos = gpsToMeters(48.8550, 2.3125);
  const invMidX = (invEsplanadeN.x + invEsplanadeS.x) * 0.5;
  const invMidZ = (invEsplanadeN.z + invEsplanadeS.z) * 0.5;
  const invLen = Math.hypot(invEsplanadeS.x - invEsplanadeN.x, invEsplanadeS.z - invEsplanadeN.z);
  const invRot = Math.atan2(invEsplanadeS.x - invEsplanadeN.x, invEsplanadeS.z - invEsplanadeN.z);
  addFlatZone(220, invLen, invMidX, invMidZ, matParkLawn, invRot, 0.01);
  if (!useOsmCity) {
    addFlatZone(32, invLen + 40, invMidX, invMidZ, matAvenueAsphalt, invRot, 0.03);
  }
  for (let s = -invLen * 0.46; s <= invLen * 0.46; s += 40) {
    [-26, 26, -86, 86].forEach((lat) => {
      registerCityTree(
        invMidX + lat * Math.cos(invRot) + s * Math.sin(invRot),
        invMidZ - lat * Math.sin(invRot) + s * Math.cos(invRot)
      );
    });
  }

  const invGroup = new THREE.Group();
  invGroup.position.set(invPos.x, 0, invPos.z);
  invGroup.rotation.y = invRot;
  const invCour = new THREE.Mesh(new THREE.BoxGeometry(220, 0.25, 210), matParkPath);
  invCour.position.y = 0.08;
  invCour.receiveShadow = true;
  invGroup.add(invCour);
  // Grande façade Nord classique de Libéral Bruant (196 m, avant-corps central à fronton cintré & lucarnes)
  const invFacade = new THREE.Mesh(createTiledBoxGeo(196, 22, 24, 22), matMonumentFacade);
  invFacade.position.set(0, 11, -78);
  invFacade.castShadow = true;
  invFacade.receiveShadow = true;
  invGroup.add(invFacade);
  addMonumentGableRoof(invGroup, 194, 6.2, 22, 0, 22, -78, matSlate, 'x');
  // Avant-corps central triomphal (Louis XIV à cheval dans son tympan cintré face Nord -Z) & 2 pavillons d'angle Nord
  const invEntry = new THREE.Mesh(new THREE.BoxGeometry(28, 25, 28), matParisWhite);
  invEntry.position.set(0, 12.5, -79);
  const invPortal = new THREE.Mesh(new THREE.BoxGeometry(9.5, 11.5, 1.4), matSlate);
  invPortal.position.set(0, 5.75, -93.1);
  const invArcShape = new THREE.Shape();
  invArcShape.absarc(0, 0, 12.0, 0, Math.PI, false);
  invArcShape.closePath();
  const invEntryArc = new THREE.Mesh(new THREE.ExtrudeGeometry(invArcShape, { depth: 4.5, bevelEnabled: false }), matParisWhite);
  invEntryArc.position.set(0, 24.5, -93.2);
  const invRelief = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.8, 16), matGold);
  invRelief.rotation.x = Math.PI * 0.5;
  invRelief.position.set(0, 28.5, -93.4);
  invGroup.add(invEntry, invPortal, invEntryArc, invRelief);
  [-92, 92].forEach((px) => {
    const pav = new THREE.Mesh(createTiledBoxGeo(22, 24, 28, 22), matMonumentFacade);
    pav.position.set(px, 12, -78);
    const pavR = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 15.5, 7.5, 4), matSlate);
    pavR.rotation.y = Math.PI * 0.25;
    pavR.position.set(px, 27.6, -78);
    invGroup.add(pav, pavR);
  });
  [[-66, -18], [66, -18], [0, 32]].forEach(([ox, oz]) => {
    const w = oz > 0 ? 148 : 22;
    const d = oz > 0 ? 28 : 112;
    const block = new THREE.Mesh(createTiledBoxGeo(w, 22, d, 22), matMonumentFacade);
    block.position.set(ox, 11, oz);
    invGroup.add(block);
    addMonumentGableRoof(invGroup, w - 2, 5.5, d - 2, ox, 22, oz, matSlate, oz > 0 ? 'x' : 'z');
  });
  // Église du Dôme des Invalides (Jules Hardouin-Mansart, 107 m) : péristyle 2 étages, tambour à 24 colonnes & coupole à 12 côtes d'or !
  const domeBase = new THREE.Mesh(createTiledBoxGeo(54, 28, 54, 22), matMonumentFacade);
  domeBase.position.set(0, 14, 62);
  const domeCornice = new THREE.Mesh(new THREE.BoxGeometry(56.5, 1.8, 56.5), matParisWhite);
  domeCornice.position.set(0, 28.4, 62);
  invGroup.add(domeBase, domeCornice);
  // Péristyle classique Sud (+Z) à double rangée de colonnes & fronton triangulaire
  for (let cx = -16; cx <= 16; cx += 4.0) {
    const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 13, 8), matParisWhite);
    c1.position.set(cx, 6.8, 90.5);
    const c2 = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 12, 8), matParisWhite);
    c2.position.set(cx, 20.5, 90.0);
    invGroup.add(c1, c2);
  }
  addMonumentGableRoof(invGroup, 34, 6.2, 4.5, 0, 27.5, 89.5, matParisWhite, 'z');
  // Tambour cylindrique majestueux entouré de 20 colonnes jumelées
  const domeDrum = new THREE.Mesh(new THREE.CylinderGeometry(18.2, 19.6, 26, 24), matParisWhite);
  domeDrum.position.set(0, 41, 62);
  const drumAttic = new THREE.Mesh(new THREE.CylinderGeometry(17.4, 18.2, 7.0, 24), matParisWhite);
  drumAttic.position.set(0, 56.5, 62);
  invGroup.add(domeDrum, drumAttic);
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    const dc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 22, 7), matParisWhite);
    dc.position.set(Math.cos(a) * 20.6, 40.5, 62 + Math.sin(a) * 20.6);
    invGroup.add(dc);
  }
  // Coupole dorée à 12 côtes sculptées + lanternon à colonnettes + haute flèche obélisque & croix (107 m !)
  const domeCupola = new THREE.Mesh(
    new THREE.SphereGeometry(18.0, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    matGold
  );
  domeCupola.scale.set(1, 1.38, 1);
  domeCupola.position.set(0, 59, 62);
  invGroup.add(domeCupola);
  for (let r = 0; r < 12; r++) {
    const a = (r / 12) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(18.2, 0.48, 6, 16, Math.PI * 0.52), matGold);
    rib.position.set(0, 59, 62);
    rib.rotation.y = a;
    rib.scale.set(1, 1.38, 1);
    invGroup.add(rib);
  }
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 10.5, 12), matGold);
  lantern.position.set(0, 86.5, 62);
  const domeSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 2.4, 17, 8), matGold);
  domeSpire.position.set(0, 99.0, 62);
  const crossH = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.45), matGold);
  crossH.position.set(0, 106.5, 62);
  invGroup.add(lantern, domeSpire, crossH);
  staticCityLandmarks.add(invGroup);

  /**
   * ==========================================================================
   * 4. TRAME HAUSSMANNIENNE ALIGNÉE (STEP = 104 m), TEST 9 POINTS & RUES 3D
   * ==========================================================================
   */
  function isInsideCorridor(x, z, ax, az, bx, bz, halfWidth) {
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = ((x - ax) * dx + (z - az) * dz) / lenSq;
    if (t < -0.05 || t > 1.05) return false;
    const px = ax + t * dx;
    const pz = az + t * dz;
    return Math.hypot(x - px, z - pz) < halfWidth;
  }

  function minBoulevardDistance(x, z) {
    let minD = Infinity;
    for (let i = 0; i < boulevardSegments.length; i++) {
      const seg = boulevardSegments[i];
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.lenSq));
      const d = Math.hypot(x - (seg.ax + t * seg.dx), z - (seg.az + t * seg.dz));
      if (d < minD) minD = d;
    }
    return minD;
  }

  function isNearBoulevard(x, z, extraMargin = 34) {
    for (let i = 0; i < boulevardSegments.length; i++) {
      const seg = boulevardSegments[i];
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.lenSq));
      const px = seg.ax + t * seg.dx;
      const pz = seg.az + t * seg.dz;
      if (Math.hypot(x - px, z - pz) < seg.halfW + extraMargin) return true;
    }
    return false;
  }

  const ceDx = concorde.x - arcCoords.x;
  const ceDz = concorde.z - arcCoords.z;
  const ceLen = Math.hypot(ceDx, ceDz) || 1;
  const ceUx = ceDx / ceLen;
  const ceUz = ceDz / ceLen;
  const CHAMPS_CROSS_Z = [135, 310, 485, 675, 865];

  function toChampsLocal(x, z) {
    const dx = x - arcCoords.x;
    const dz = z - arcCoords.z;
    return {
      lx: dx * ceUz - dz * ceUx,
      lz: dx * ceUx + dz * ceUz,
    };
  }

  function isInsideDetailedDistrict(x, z) {
    // Saint-Eustache / Les Halles / Bourse de Commerce / Turbigo (emprise bâtie exacte)
    if (x > -146 && x < 144 && z > -114 && z < 146) return true;
    if (x > -78 && x < 92 && z >= -152 && z <= -36) return true;

    // Tour Eiffel + Champ-de-Mars + École Militaire + Trocadéro
    const edx = x - tourEiffelCenter.x;
    const edz = z - tourEiffelCenter.z;
    const elx = edx * cosEI + edz * sinEI;
    const elz = -edx * sinEI + edz * cosEI;
    if (Math.abs(elx) < 204 && elz > -148 && elz < 880) return true;
    if (Math.abs(elx) < 228 && elz >= 735 && elz < 895) return true;
    if (Math.abs(elx) < 248 && elz < -292 && elz > -648) return true;

    // Place de l'Étoile & Hôtels des Maréchaux (Arc de Triomphe complet)
    if (Math.hypot(x - arcCoords.x, z - arcCoords.z) < 146) return true;

    // Palais Garnier & Place de l'Opéra (modélisé en haute fidélité dans palais-garnier.js)
    const { lx: glx, lz: glz } = toGarnierLocal(x, z);
    if (Math.abs(glx) < 100 && glz > -106 && glz < 194) return true;
    if (Math.abs(glx) < 80 && glz >= 194 && glz < 226) return true;

    // Cathédrale Notre-Dame, Parvis & Square Jean-XXIII sur l'Île de la Cité
    const { lx: ndx, lz: ndz } = toNotreDameLocal(x, z);
    if (ndx > -168 && ndx < 155 && Math.abs(ndz) < 82) return true;

    // Basilique du Sacré-Cœur, Parvis, Square Louise-Michel, Funiculaire, Rue Ronsard & Place du Tertre (Butte Montmartre)
    const slx = x - (-139);
    const slz = z - (-2591);
    if (slx > -148 && slx < 134 && slz > -74 && slz < 292) return true;

    // Le Panthéon, Place du Panthéon, Faculté de Droit, Mairie du 5e, Bibliothèque Sainte-Geneviève, Saint-Étienne-du-Mont & Henri-IV
    const pdx = x - 102;
    const pdz = z - 1913;
    const plx = pdx * 0.9656 - pdz * (-0.2600);
    const plz = pdx * (-0.2600) + pdz * 0.9656;
    if (plx > -126 && plx < 122 && Math.abs(plz) < 98) return true;

    // Axe complet des Champs-Élysées -> Rond-Point -> Jardins & Palais -> Concorde
    const { lx, lz } = toChampsLocal(x, z);
    if (lz >= 142 && lz <= 1105 && Math.abs(lx) < 64) return true;
    if (lz > 1105 && lz <= 1265 && Math.hypot(lx, lz - 1177.6) < 114) return true;
    if (lz > 1265 && lz <= 1988) {
      if (Math.abs(lx) < 134) return true;
      if (lx > -270 && lx < -78 && lz > 1625 && lz < 1795) return true;
    }
    if (lz > 1988 && lz <= 2265 && lx > -128 && lx < 178) return true;
    return false;
  }

  const louvrePos = { x: -599, z: 294 };
  const cosLouvre = Math.cos(-0.37);
  const sinLouvre = Math.sin(-0.37);
  function isInsideLouvre(px, pz, margin = 0) {
    const dx = px - louvrePos.x;
    const dz = pz - louvrePos.z;
    const lx = dx * cosLouvre - dz * sinLouvre;
    const lz = dx * sinLouvre + dz * cosLouvre;
    return lx > -226 - margin && lx < 164 + margin && Math.abs(lz) < 126 + margin;
  }

  const orsayPos = gpsToMeters(48.8600, 2.3266);
  const cosOrsay = Math.cos(-0.43);
  const sinOrsay = Math.sin(-0.43);
  function isInsideOrsay(px, pz, margin = 0) {
    const dx = px - orsayPos.x;
    const dz = pz - orsayPos.z;
    const lx = dx * cosOrsay - dz * sinOrsay;
    const lz = dx * sinOrsay + dz * cosOrsay;
    return Math.abs(lx) < 116 + margin && Math.abs(lz) < 66 + margin;
  }

  function isPointBlockedForBuilding(px, pz) {
    if (isInsideDetailedDistrict(px, pz)) return true;
    if (isInsideLouvre(px, pz, 14) || isInsideOrsay(px, pz, 10)) return true;
    // Zone radiale de l'Étoile (r = 146 .. 442 m) : urbanisée ci-dessous en îlots trapézoïdaux concentriques
    if (Math.hypot(px - arcCoords.x, pz - arcCoords.z) < 442) return true;

    // Marges Champs-Élysées / rues transversales / Grand & Petit Palais / Concorde
    const { lx, lz } = toChampsLocal(px, pz);
    if (lz >= 100 && lz <= 920 && Math.abs(lx) < 126) {
      for (let i = 0; i < CHAMPS_CROSS_Z.length; i++) {
        if (Math.abs(lz - CHAMPS_CROSS_Z[i]) < 26) return true;
      }
    }
    if (lz > 1240 && lz <= 2005 && Math.abs(lx) < 138) return true;
    if (lz > 1385 && lz < 1805 && lx > -306 && lx < -74) return true;
    if (lz > 1975 && lz <= 2275 && lx > -134 && lx < 182) return true;

    // La Seine + Quais + Voies sur berges (marge 25 m au-delà du lit) & Canal Saint-Martin
    const { dist, hw } = getSeineDistAndHalfWidth(px, pz);
    if (dist < hw + 25) return true;
    if (distanceToPolyline(px, pz, canalPts) < 32) return true;

    // Grands boulevards, Grandes places, Parcs, Cimetières & Gares parisiennes
    if (isNearBoulevard(px, pz, 5.5)) return true;
    for (let i = 0; i < cityPlaces.length; i++) {
      const pl = cityPlaces[i];
      if (Math.hypot(px - pl.x, pz - pl.z) < pl.r + 8) return true;
    }
    for (let i = 0; i < cityParks.length; i++) {
      const pk = cityParks[i];
      const dx = (px - pk.x) / (pk.rx + 12);
      const dz = (pz - pk.z) / (pk.rz + 12);
      if (dx * dx + dz * dz < 1.0) return true;
    }

    // Parcs parisiens & Axe Tuileries / Invalides
    if (isInsideCorridor(px, pz, -800, 120, concorde.x, concorde.z, 150)) return true;
    if (isInsideCorridor(px, pz, -2312, 120, -2390, 1080, 130)) return true;
    if (Math.abs(px - luxPos.x) < 215 && Math.abs(pz - luxPos.z - 20) < 225) return true;
    if (px < -4920) return true;

    // Empreintes des monuments Découverte autonomes (excluant les 7 complets et les monuments sans exclusionRadius)
    for (let i = 0; i < MONUMENTS.length; i++) {
      const m = MONUMENTS[i];
      if (m.status === 'detailed' || !m.exclusionRadius) continue;
      if (Math.hypot(px - m.pos.x, pz - m.pos.z) < Math.max(44, m.exclusionRadius - 14)) return true;
    }
    return false;
  }

  function canPlaceBlock(cx, cz, bw, bd, rotY) {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const hx = bw * 0.5;
    const hz = bd * 0.5;
    const offsets = [
      [0, 0],
      [-hx, -hz],
      [hx, -hz],
      [-hx, hz],
      [hx, hz],
      [-hx, 0],
      [hx, 0],
      [0, -hz],
      [0, hz],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const [ox, oz] = offsets[i];
      const px = cx + ox * cosR + oz * sinR;
      const pz = cz - ox * sinR + oz * cosR;
      if (isPointBlockedForBuilding(px, pz)) return false;
    }
    return true;
  }

  function findNearestUrbanOrientation(x, z, fallbackAngle) {
    let bestDist = 210;
    let bestAngle = fallbackAngle;

    for (let i = 0; i < boulevardSegments.length; i++) {
      const seg = boulevardSegments[i];
      const t = Math.max(0, Math.min(1, ((x - seg.ax) * seg.dx + (z - seg.az) * seg.dz) / seg.lenSq));
      const d = Math.hypot(x - (seg.ax + t * seg.dx), z - (seg.az + t * seg.dz));
      if (d < bestDist) {
        bestDist = d;
        bestAngle = -seg.angle;
      }
    }

    for (let i = 0; i < SEINE_POINTS.length - 1; i++) {
      const a = SEINE_POINTS[i];
      const b = SEINE_POINTS[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const l2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
      const d = Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
      if (d < bestDist) {
        bestDist = d;
        bestAngle = -Math.atan2(dz, dx);
      }
    }
    return bestAngle;
  }

  const STEP = 104;
  const COL_MIN = -50;
  const COL_MAX = 42;
  const ROW_MIN = -44;
  const ROW_MAX = 44;
  const occupiedCells = new Set();

  const wingTransforms = [];
  let seed = 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (!useOsmCity) {
    for (let col = COL_MIN; col <= COL_MAX; col++) {
    for (let row = ROW_MIN; row <= ROW_MAX; row++) {
      const x = col * STEP + STEP * 0.5;
      const z = row * STEP + STEP * 0.5;

      // Forme complète de Paris intra-muros (Nord Montmartre, Est Nation/Père-Lachaise, Sud Montparnasse/Denfert/Italie/Montsouris, Ouest 16e)
      const rx = x < 0 ? x / 5250 : x / 4350;
      const rz = z < 0 ? z / 4450 : z / 4550;
      if (rx * rx + rz * rz > 1.06) continue;

      const dBlvd = minBoulevardDistance(x, z);
      const { dist: dSeine } = getSeineDistAndHalfWidth(x, z);
      const nearDiag = dBlvd < 225 || dSeine < 195;

      // Orientation organique par secteur parisien (casse l'effet damier uniforme !)
      const sectorAngle =
        x < -2200 && z > 200
          ? -0.22 // 15e / 16e Sud-Ouest
          : x > 650 && z < -450
            ? 0.16 // 10e / 19e Canal & Villette
            : x > 650 && z > 350
              ? -0.14 // 11e / 12e Bastille / Nation
              : z > 950
                ? 0.11 // Rive Gauche 5e / 13e / 14e
                : z < -1500
                  ? -0.09 // Nord 17e / 18e Montmartre
                  : 0.0;
      const rotY = nearDiag ? findNearestUrbanOrientation(x, z, sectorAngle) : sectorAngle;
      const bw = nearDiag ? 52 + rand() * 8 : 66 + rand() * 9;
      const bd = nearDiag ? 48 + rand() * 7 : 64 + rand() * 9;

      if (!canPlaceBlock(x, z, bw, bd, rotY)) continue;
      occupiedCells.add(`${col},${row}`);

      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);

      const elev = getParisElevation(x, z);
      const montmartreFactor = Math.max(0, Math.min(1, (elev - 28) / 55));
      const hBase = (18.0 + rand() * 6.2) * (1 - montmartreFactor * 0.24) + 0.5;

      // ~4 % d'îlots ordinaires deviennent de charmants squares parisiens arborés de quartier !
      const typoRoll = rand();
      if (typoRoll < 0.042 && dBlvd > 48 && Math.hypot(x, z) > 420) {
        const sqLawn = new THREE.Mesh(createTerrainRectGeometry(x, z, bw * 0.9, bd * 0.9, rotY, 0.14, 3), matParkLawn);
        sqLawn.receiveShadow = true;
        staticCityLandmarks.add(sqLawn);
        const sqPathA = new THREE.Mesh(createTerrainRectGeometry(x, z, bw * 0.92, 5.2, rotY, 0.22, 3), matParkPath);
        staticCityLandmarks.add(sqPathA);
        const sqPathB = new THREE.Mesh(createTerrainRectGeometry(x, z, 5.2, bd * 0.92, rotY, 0.22, 3), matParkPath);
        staticCityLandmarks.add(sqPathB);
        [[-0.28, -0.28], [0.28, -0.28], [-0.28, 0.28], [0.28, 0.28], [0, 0]].forEach(([fx, fz]) => {
          const tx = x + (fx * bw) * cosR + (fz * bd) * sinR;
          const tz = z - (fx * bw) * sinR + (fz * bd) * cosR;
          registerCityTree(tx, tz);
        });
        continue;
      }

      const wingD = nearDiag ? 12.6 + rand() * 2.4 : 14.2 + rand() * 2.8;
      const innerSpan = Math.max(12, bd - wingD * 2);
      const stoneBase = Math.floor(rand() * 8);
      const roofBase = Math.floor(rand() * 8);
      const localWings = [];

      // 6 Typologies architecturales parisiennes variées (casse la répétition de carrés identiques !)
      if (typoRoll < 0.36) {
        // Typo 1 : Îlot découpé en 6 immeubles mitoyens de hauteurs & teintes variées (vrai parcellaire parisien !)
        const hw = bw * 0.48;
        const hd = bd * 0.48;
        localWings.push(
          [-bw * 0.25, -(bd - wingD) * 0.5, hw, wingD, (rand() - 0.5) * 4.2, stoneBase, roofBase],
          [+bw * 0.25, -(bd - wingD) * 0.5, hw, wingD, (rand() - 0.5) * 4.5, (stoneBase + 2) % 8, (roofBase + 1) % 8],
          [-bw * 0.25, +(bd - wingD) * 0.5, hw, wingD, (rand() - 0.5) * 4.4, (stoneBase + 3) % 8, (roofBase + 3) % 8],
          [+bw * 0.25, +(bd - wingD) * 0.5, hw, wingD, (rand() - 0.5) * 4.0, (stoneBase + 1) % 8, (roofBase + 2) % 8],
          [-(bw - wingD) * 0.5, 0, wingD, hd, (rand() - 0.5) * 3.8, (stoneBase + 4) % 8, (roofBase + 4) % 8],
          [+(bw - wingD) * 0.5, 0, wingD, hd, (rand() - 0.5) * 3.8, (stoneBase + 5) % 8, (roofBase + 5) % 8]
        );
      } else if (typoRoll < 0.56) {
        // Typo 2 : Grand îlot Haussmannien fermé classique + arbre de cour intérieure
        localWings.push(
          [0, -(bd - wingD) * 0.5, bw, wingD, 0.2, stoneBase, roofBase],
          [0, +(bd - wingD) * 0.5, bw, wingD, 0.8, stoneBase, roofBase],
          [-(bw - wingD) * 0.5, 0, wingD, innerSpan, -0.6, (stoneBase + 1) % 8, roofBase],
          [+(bw - wingD) * 0.5, 0, wingD, innerSpan, 0.4, (stoneBase + 1) % 8, (roofBase + 1) % 8]
        );
        if (rand() < 0.55) registerCityTree(x, z);
      } else if (typoRoll < 0.72) {
        // Typo 3 : Îlot en U ouvert sur jardin intérieur verdoyant (orienté selon 4 directions)
        const openSide = Math.floor(rand() * 4);
        if (openSide !== 0) localWings.push([0, -(bd - wingD) * 0.5, bw, wingD, 0.4, stoneBase, roofBase]);
        if (openSide !== 1) localWings.push([0, +(bd - wingD) * 0.5, bw, wingD, -0.5, (stoneBase + 2) % 8, (roofBase + 1) % 8]);
        if (openSide !== 2) localWings.push([-(bw - wingD) * 0.5, 0, wingD, innerSpan, 0.6, stoneBase, roofBase]);
        if (openSide !== 3) localWings.push([+(bw - wingD) * 0.5, 0, wingD, innerSpan, -0.3, (stoneBase + 1) % 8, (roofBase + 2) % 8]);
        const cLawn = new THREE.Mesh(createTerrainRectGeometry(x, z, bw * 0.46, bd * 0.46, rotY, 0.13, 2), matParkLawn);
        staticCityLandmarks.add(cLawn);
        registerCityTree(x, z);
      } else if (typoRoll < 0.86) {
        // Typo 4 : Double barre parisienne séparée par une cité / passage piéton arboré
        const verticalBars = rand() < 0.5;
        if (verticalBars) {
          localWings.push(
            [-(bw * 0.30), 0, wingD * 1.15, bd, (rand() - 0.5) * 3.0, stoneBase, roofBase],
            [+(bw * 0.30), 0, wingD * 1.15, bd, (rand() - 0.5) * 3.5, (stoneBase + 3) % 8, (roofBase + 2) % 8]
          );
        } else {
          localWings.push(
            [0, -(bd * 0.30), bw, wingD * 1.15, (rand() - 0.5) * 3.0, stoneBase, roofBase],
            [0, +(bd * 0.30), bw, wingD * 1.15, (rand() - 0.5) * 3.5, (stoneBase + 4) % 8, (roofBase + 3) % 8]
          );
        }
        registerCityTree(x, z);
      } else {
        // Typo 5 : Îlot en L + immeuble d'angle indépendant (pan coupé) + jardin d'angle
        localWings.push(
          [0, -(bd - wingD) * 0.5, bw, wingD, 0.8, stoneBase, roofBase],
          [-(bw - wingD) * 0.5, wingD * 0.5, wingD, bd - wingD, -0.8, (stoneBase + 1) % 8, (roofBase + 1) % 8],
          [+bw * 0.24, +bd * 0.24, bw * 0.42, bd * 0.42, 2.2, (stoneBase + 5) % 8, (roofBase + 4) % 8]
        );
        registerCityTree(x - bw * 0.14 * cosR + bd * 0.14 * sinR, z + bw * 0.14 * sinR + bd * 0.14 * cosR);
      }

      for (let wi = 0; wi < localWings.length; wi++) {
        const [lx, lz, ww, wd, dh, sSeed, rSeed] = localWings[wi];
        const wx = x + lx * cosR + lz * sinR;
        const wz = z - lx * sinR + lz * cosR;
        // Chaque aile épouse exactement la pente locale de Montmartre avec fondation profonde (zéro bâtiment dans le vide !)
        const wingElev = getParisElevation(wx, wz);
        const sink = wingElev > 3.5 ? 6.5 : 0.65;
        wingTransforms.push({
          x: wx,
          y: wingElev - sink,
          z: wz,
          w: ww,
          d: wd,
          h: Math.max(11.5, hBase + dh) + (sink - 0.65),
          rotY,
          stoneSeed: sSeed,
          roofSeed: rSeed,
        });
      }
    }
  }
  }

  /**
   * ==========================================================================
   * URBANISME COMPLET DE L'ÎLE DE LA CITÉ & DE L'ÎLE SAINT-LOUIS
   * Monuments historiques (Sainte-Chapelle, Conciergerie, Palais de Justice,
   * Tribunal de Commerce, Préfecture), Place Dauphine, Île Saint-Louis & 7 ponts
   * ==========================================================================
   */
  const islandTreeCoords = [];
  const samplePolylineSeg = (pts, segIdx, t, lat = 0) => {
    const a = pts[segIdx];
    const b = pts[segIdx + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    return {
      x: a.x + dx * t + nx * lat,
      z: a.z + dz * t + nz * lat,
      rotY: -Math.atan2(dz, dx),
    };
  };
  const addIslandBox = (pts, segIdx, t, lat, w, h, d, yBase, mat) => {
    const p = samplePolylineSeg(pts, segIdx, t, lat);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(p.x, yBase + h * 0.5, p.z);
    m.rotation.y = p.rotY;
    m.castShadow = h > 4;
    m.receiveShadow = true;
    staticCityLandmarks.add(m);
    return m;
  };
  const addIslandCyl = (pts, segIdx, t, lat, rt, rb, h, seg, yBase, mat) => {
    const p = samplePolylineSeg(pts, segIdx, t, lat);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(p.x, yBase + h * 0.5, p.z);
    m.rotation.y = p.rotY;
    m.castShadow = h > 4;
    m.receiveShadow = true;
    staticCityLandmarks.add(m);
    return m;
  };
  const addIslandWing = (pts, segIdx, t, lat, w, d, h, stoneSeed = 0, roofSeed = 0) => {
    const p = samplePolylineSeg(pts, segIdx, t, lat);
    wingTransforms.push({ x: p.x, y: 0.45, z: p.z, w, d, h, rotY: p.rotY, stoneSeed, roofSeed });
  };
  const addIslandTree = (pts, segIdx, t, lat) => {
    const p = samplePolylineSeg(pts, segIdx, t, lat);
    islandTreeCoords.push([p.x, p.z, 0.46]);
  };
  const addIslandBridgeSpan = (pts, segIdx, t, latFrom, latTo, width, style = 'stone') => {
    const latMid = (latFrom + latTo) * 0.5;
    const span = Math.abs(latTo - latFrom);
    const p = samplePolylineSeg(pts, segIdx, t, latMid);
    const deckY = 1.65;
    const stoneMat = style === 'iron' ? matSlate : matBridgeStone;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 1.35, span), stoneMat);
    deck.position.set(p.x, deckY, p.z);
    deck.rotation.y = p.rotY;
    deck.castShadow = true;
    deck.receiveShadow = true;
    staticCityLandmarks.add(deck);
    const road = new THREE.Mesh(new THREE.BoxGeometry(width - 2.6, 0.24, span + 2), matAvenueAsphalt);
    road.position.set(p.x, deckY + 0.72, p.z);
    road.rotation.y = p.rotY;
    staticCityLandmarks.add(road);
    [-width * 0.47, width * 0.47].forEach((ox) => {
      const pp = samplePolylineSeg(pts, segIdx, t, latMid);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.95, span), stoneMat);
      rail.position.set(pp.x + ox * Math.cos(pp.rotY), deckY + 1.15, pp.z - ox * Math.sin(pp.rotY));
      rail.rotation.y = pp.rotY;
      staticCityLandmarks.add(rail);
    });
  };

  if (useOsmWater) {
    // En mode 100 % OSM, 100 % des îlots réels de l'Île de la Cité & de l'Île Saint-Louis (Palais de Justice,
    // Conciergerie, Tribunal de Commerce, Préfecture, Hôtel-Dieu, Place Dauphine, Île Saint-Louis) viennent d'OSM !
    // On place uniquement la silhouette sculptée emblématique de la Sainte-Chapelle à sa position exacte OSM (REL 3344870) !
    const scGroup = new THREE.Group();
    scGroup.position.set(1.7, 0.04, 890.9);
    // La Sainte-Chapelle haute fidélité (joyau gothique rayonnant : vitraux lumineux, 12 contreforts à pinacles, rose & flèche 75 m !)
    scGroup.rotation.y = -0.5122;
    const scBase = new THREE.Mesh(new THREE.BoxGeometry(36, 9, 13.0), matParisWhite);
    scBase.position.y = 4.5;
    const scGlass = new THREE.Mesh(createTiledBoxGeo(34.5, 22, 12.2, 16), matGothicStainedGlass);
    scGlass.position.y = 19.5;
    const scApse = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.2, 30, 7), matGothicStainedGlass);
    scApse.position.set(17.5, 15.0, 0);
    const scApseCap = new THREE.Mesh(new THREE.ConeGeometry(6.6, 11.5, 7), matSlate);
    scApseCap.position.set(17.5, 36.2, 0);
    // 12 contreforts gothiques extérieurs coiffés de pinacles élancés
    for (let bx = -14; bx <= 14; bx += 5.6) {
      [-6.5, 6.5].forEach((bz) => {
        const but = new THREE.Mesh(new THREE.BoxGeometry(1.1, 31.5, 1.6), matParisWhite);
        but.position.set(bx, 15.75, bz);
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.65, 5.2, 4), matParisWhite);
        pin.position.set(bx, 34.0, bz);
        scGroup.add(but, pin);
      });
    }
    // Façade Ouest avec grande rose rayonnante & 2 tourelles d'escalier
    const scWest = new THREE.Mesh(new THREE.BoxGeometry(2.6, 32, 13.6), matParisWhite);
    scWest.position.set(-17.8, 16, 0);
    const scRose = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.5, 16), matGothicStainedGlass);
    scRose.rotation.z = Math.PI * 0.5;
    scRose.position.set(-19.2, 23.5, 0);
    [-6.8, 6.8].forEach((tz) => {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 36, 8), matParisWhite);
      tur.position.set(-18.2, 18, tz);
      const tCap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 6.2, 8), matSlate);
      tCap.position.set(-18.2, 39, tz);
      scGroup.add(tur, tCap);
    });
    // Haute toiture d'ardoise à pignon aigu + crête faîtière dorée + flèche gothique 75 m (plomb & or)
    addMonumentGableRoof(scGroup, 36.5, 12.2, 13.4, 0, 30.5, 0, matSlate, 'x');
    const scRidge = new THREE.Mesh(new THREE.BoxGeometry(36.0, 1.1, 0.45), matGold);
    scRidge.position.set(0, 43.0, 0);
    const scSpireBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 9.5, 8), matSlate);
    scSpireBase.position.set(4.0, 46.5, 0);
    const scSpire = new THREE.Mesh(new THREE.ConeGeometry(2.0, 26.5, 8), matGold);
    scSpire.position.set(4.0, 64.5, 0);
    scGroup.add(scBase, scGlass, scApse, scApseCap, scWest, scRose, scRidge, scSpireBase, scSpire);
    staticCityLandmarks.add(scGroup);

    // La Conciergerie : les 4 célèbres tours médiévales le long du vrai Quai de l'Horloge OSM (Tour de l'Horloge + César + Argent + Bonbec !)
    [
      { lat: 48.85658, lon: 2.34460, r: 5.0, h: 27, coneH: 11.5 }, // Tour Bonbec
      { lat: 48.85644, lon: 2.34506, r: 5.2, h: 28, coneH: 12.0 }, // Tour d'Argent
      { lat: 48.85636, lon: 2.34529, r: 5.2, h: 28, coneH: 12.0 }, // Tour de César
    ].forEach((tw) => {
      const p = gpsToMeters(tw.lat, tw.lon);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(tw.r, tw.r * 1.05, tw.h, 14), matLimestone);
      cyl.position.set(p.x, tw.h * 0.5, p.z);
      const mach = new THREE.Mesh(new THREE.CylinderGeometry(tw.r * 1.12, tw.r * 1.02, 2.2, 14), matParisWhite);
      mach.position.set(p.x, tw.h + 0.8, p.z);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(tw.r * 1.15, tw.coneH, 14), matSlate);
      cone.position.set(p.x, tw.h + 1.8 + tw.coneH * 0.5, p.z);
      const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 3.2, 6), matGold);
      fin.position.set(p.x, tw.h + 1.8 + tw.coneH + 1.4, p.z);
      staticCityLandmarks.add(cyl, mach, cone, fin);
    });
    // Tour de l'Horloge carrée médiévale (angle Quai de l'Horloge / Bd du Palais, 47 m + célèbre cadran bleu & or 1371 !)
    {
      const thPos = gpsToMeters(48.85605, 2.34618);
      const thG = new THREE.Group();
      thG.position.set(thPos.x, 0, thPos.z);
      thG.rotation.y = -0.51;
      const thBody = new THREE.Mesh(new THREE.BoxGeometry(10.2, 33, 10.2), matLimestone);
      thBody.position.y = 16.5;
      const thRoof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 11.5, 4), matSlate);
      thRoof.rotation.y = Math.PI * 0.25;
      thRoof.position.y = 38.5;
      const thLantern = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 4.8, 8), matGold);
      thLantern.position.y = 45.2;
      const thDial = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.6, 16), matGold);
      thDial.rotation.z = Math.PI * 0.5;
      thDial.position.set(5.15, 20.5, 0);
      thG.add(thBody, thRoof, thLantern, thDial);
      staticCityLandmarks.add(thG);
    }
    // Coupole octogonale vert-de-gris du Tribunal de Commerce (45 m, repère emblématique face au Châtelet !)
    {
      const tcPos = gpsToMeters(48.85555, 2.34715);
      const tcDrum = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 10, 16), matParisWhite);
      tcDrum.position.set(tcPos.x, 26.5, tcPos.z);
      const tcDome = new THREE.Mesh(new THREE.SphereGeometry(8.2, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
      tcDome.scale.set(1, 1.35, 1);
      tcDome.position.set(tcPos.x, 31.2, tcPos.z);
      const tcLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.8, 6.2, 8), matGold);
      tcLantern.position.set(tcPos.x, 44.5, tcPos.z);
      staticCityLandmarks.add(tcDrum, tcDome, tcLantern);
    }

    // Statue équestre sculptée d'Henri IV au terre-plein du Pont-Neuf (48.8571° N, 2.3409° E)
    const h4Pos = gpsToMeters(48.8571, 2.3409);
    addEquestrianMonument(staticCityLandmarks, h4Pos.x, 0.2, h4Pos.z, -0.45, matParisWhite, matPatinaCopper, 1.12);
  } else {
  // --- 1. POINTE OUEST : SQUARE DU VERT-GALANT, HENRI IV & PLACE DAUPHINE ---
  addIslandBox(citePts, 0, 0.08, 0, 56, 0.25, 34, 0.42, matParkLawn);
  addIslandBox(citePts, 0, 0.08, 0, 48, 0.28, 6, 0.43, matParkPath);
  [0.03, 0.06, 0.09, 0.12].forEach((t) => {
    addIslandTree(citePts, 0, t, -13);
    addIslandTree(citePts, 0, t, 13);
  });
  // Statue équestre d'Henri IV au terre-plein du Pont Neuf
  addIslandBox(citePts, 0, 0.16, 0, 8.5, 4.2, 5.5, 0.45, matBridgeStone);
  addIslandBox(citePts, 0, 0.16, 0, 4.2, 3.2, 2.2, 4.65, matPatinaCopper);

  // Place Dauphine : deux ailes triangulaires Louis XIII & mail planté central
  addIslandBox(citePts, 0, 0.31, 0, 74, 0.24, 34, 0.43, matParkPath);
  addIslandWing(citePts, 0, 0.30, -24, 68, 12.5, 16.5, 1, 1);
  addIslandWing(citePts, 0, 0.30, 24, 68, 12.5, 16.5, 1, 1);
  addIslandWing(citePts, 0, 0.40, -18, 12, 24, 16.5, 0, 2);
  addIslandWing(citePts, 0, 0.40, 18, 12, 24, 16.5, 0, 2);
  [0.24, 0.29, 0.34, 0.39].forEach((t) => {
    addIslandTree(citePts, 0, t, -11);
    addIslandTree(citePts, 0, t, 11);
  });

  // --- 2. PALAIS DE JUSTICE, CONCIERGERIE & SAINTE-CHAPELLE ---
  // Quadrilatère du Palais de Justice & Cour du Mai
  addIslandBox(citePts, 0, 0.69, -4, 138, 0.25, 118, 0.44, matParkPath);
  addIslandBox(citePts, 0, 0.50, -4, 18, 22, 82, 0.45, matParisWhite);
  addIslandBox(citePts, 0, 0.50, -4, 19, 5, 83, 22.45, matSlate);
  addIslandBox(citePts, 0, 0.72, -32, 116, 20, 18, 0.45, matLimestone);
  addIslandBox(citePts, 0, 0.72, -32, 117, 4.8, 19, 20.45, matSlate);
  addIslandBox(citePts, 0, 0.72, 28, 116, 20, 18, 0.45, matLimestone);
  addIslandBox(citePts, 0, 0.72, 28, 117, 4.8, 19, 20.45, matSlate);
  addIslandWing(citePts, 0, 0.64, 52, 86, 15, 20, 0, 0);
  addIslandWing(citePts, 0, 0.85, 52, 58, 15, 20, 2, 1);
  // Aile Est sur le Boulevard du Palais (Cour du Mai & grille dorée)
  addIslandBox(citePts, 0, 0.94, 24, 14, 21, 56, 0.45, matParisWhite);
  addIslandBox(citePts, 0, 0.94, 24, 15, 5.5, 57, 21.45, matSlate);
  addIslandBox(citePts, 0, 0.95, -4, 1.2, 4.5, 42, 0.45, matGold);
  // Pavillon central en coupole du Palais de Justice
  addIslandBox(citePts, 0, 0.68, -4, 26, 26, 26, 0.45, matParisWhite);
  addIslandBox(citePts, 0, 0.68, -4, 20, 9, 20, 26.45, matSlate);
  addIslandCyl(citePts, 0, 0.68, -4, 0.8, 2.2, 6, 8, 35.45, matGold);

  // La Conciergerie (façade gothique sur Quai de l'Horloge + 3 tours poivrières + Tour de l'Horloge)
  addIslandBox(citePts, 0, 0.74, -56, 128, 22, 19, 0.45, matLimestone);
  addIslandBox(citePts, 0, 0.74, -56, 129, 7, 17, 22.45, matSlate);
  [0.62, 0.72, 0.82].forEach((tt) => {
    addIslandCyl(citePts, 0, tt, -66, 4.6, 4.9, 25, 12, 0.45, matLimestone);
    addIslandCyl(citePts, 0, tt, -66, 0.25, 5.2, 9.5, 12, 25.45, matSlate);
  });
  // Tour de l'Horloge (angle NE, 37 m + horloge dorée)
  addIslandBox(citePts, 0, 0.96, -62, 9.5, 31, 9.5, 0.45, matLimestone);
  addIslandBox(citePts, 0, 0.96, -62, 5.5, 8.5, 5.5, 31.45, matSlate);
  addIslandCyl(citePts, 0, 0.975, -62, 1.8, 1.8, 10.2, 12, 20.0, matGold);

  // La Sainte-Chapelle (joyau gothique rayonnant & flèche de 75 m !)
  addIslandBox(citePts, 0, 0.81, 14, 38, 33, 13.5, 0.45, matParisWhite);
  addIslandBox(citePts, 0, 0.81, 14, 34, 24, 14.2, 6.0, matGlassLOD);
  addIslandBox(citePts, 0, 0.81, 14, 38.6, 10.5, 12.6, 33.45, matSlate);
  addIslandCyl(citePts, 0, 0.81, 14, 0.3, 2.2, 32, 8, 42.5, matGold);

  // --- 3. SECTEUR CENTRAL : BOULEVARD DU PALAIS, TRIBUNAL DE COMMERCE, MARCHÉ AUX FLEURS & PRÉFECTURE ---
  if (!useOsmCity) {
    addIslandBox(citePts, 1, 0.04, 0, 18, 0.26, 210, 0.44, matAvenueAsphalt);
    addIslandBox(citePts, 1, 0.62, 0, 16, 0.26, 200, 0.44, matAvenueAsphalt);
    // Quais périphériques (Quai de la Corse Nord, Quai des Orfèvres / Marché-Neuf Sud)
    addIslandBox(citePts, 0, 0.56, -98, 355, 0.26, 11, 0.44, matAvenueAsphalt);
    addIslandBox(citePts, 0, 0.56, 98, 355, 0.26, 11, 0.44, matAvenueAsphalt);
    addIslandBox(citePts, 1, 0.33, -98, 250, 0.26, 11, 0.44, matAvenueAsphalt);
    addIslandBox(citePts, 1, 0.33, 98, 250, 0.26, 11, 0.44, matAvenueAsphalt);
  }

  // Tribunal de Commerce (quadrilatère + Dôme de 45 m côté Seine)
  addIslandWing(citePts, 1, 0.14, -40, 14, 52, 19.5, 2, 0);
  addIslandWing(citePts, 1, 0.30, -40, 14, 52, 19.5, 2, 0);
  addIslandWing(citePts, 1, 0.22, -16, 62, 14, 19.5, 0, 1);
  addIslandWing(citePts, 1, 0.22, -60, 62, 16, 20.5, 2, 2);
  addIslandCyl(citePts, 1, 0.22, -62, 7.6, 8.2, 11, 16, 20.5, matParisWhite);
  addIslandCyl(citePts, 1, 0.22, -62, 2.6, 7.8, 12.5, 16, 31.5, matPatinaCopper);
  addIslandCyl(citePts, 1, 0.22, -62, 0.3, 1.5, 6.5, 8, 43.5, matGold);

  // Place Louis-Lépine & Marché aux Fleurs Reine-Elizabeth-II
  addIslandBox(citePts, 1, 0.46, -42, 72, 0.24, 58, 0.44, matParkPath);
  [[-55, 0.40], [-32, 0.40], [-55, 0.52], [-32, 0.52]].forEach(([lat, tt]) => {
    addIslandBox(citePts, 1, tt, lat, 22, 4.2, 11, 0.45, matPatinaCopper);
    addIslandBox(citePts, 1, tt, lat, 23, 1.4, 12, 4.65, matSlate);
  });
  [0.39, 0.46, 0.53].forEach((tt) => {
    addIslandTree(citePts, 1, tt, -21);
    addIslandTree(citePts, 1, tt, -66);
  });

  // Cour d'Appel / Bâtiments Sud-Ouest (Quai du Marché-Neuf) & Caserne de la Cité / Préfecture de Police
  addIslandWing(citePts, 1, 0.19, 40, 56, 42, 19.5, 1, 2);
  // Préfecture de Police (fermant tout le côté Ouest du Parvis Notre-Dame !)
  addIslandWing(citePts, 1, 0.44, 54, 108, 16, 20.5, 0, 1);
  addIslandWing(citePts, 1, 0.44, 4, 108, 16, 20.5, 0, 1);
  addIslandWing(citePts, 1, 0.33, 29, 16, 48, 20.5, 2, 0);
  addIslandWing(citePts, 1, 0.55, 29, 16, 48, 21.5, 2, 0);
  [[0.33, 5], [0.55, 5], [0.33, 53], [0.55, 53]].forEach(([tt, lat]) => {
    addIslandBox(citePts, 1, tt, lat, 18, 22.5, 18, 0.45, matParisWhite);
    addIslandBox(citePts, 1, tt, lat, 18.8, 5.5, 18.8, 22.95, matSlate);
  });

  // --- 4. ÎLE SAINT-LOUIS (Rue Saint-Louis-en-l'Île, Hôtels particuliers, Église & Square Barye) ---
  addIslandBox(stLouisPts, 0, 0.52, 0, 260, 0.25, 11, 0.44, matAvenueAsphalt);
  addIslandBox(stLouisPts, 1, 0.48, 0, 240, 0.25, 11, 0.44, matAvenueAsphalt);
  // Quais & rangées d'arbres sur l'Île Saint-Louis
  addIslandBox(stLouisPts, 0, 0.52, -40, 240, 0.25, 8, 0.44, matAvenueAsphalt);
  addIslandBox(stLouisPts, 0, 0.52, 40, 240, 0.25, 8, 0.44, matAvenueAsphalt);
  addIslandBox(stLouisPts, 1, 0.44, -40, 210, 0.25, 8, 0.44, matAvenueAsphalt);
  addIslandBox(stLouisPts, 1, 0.44, 40, 210, 0.25, 8, 0.44, matAvenueAsphalt);

  [0.24, 0.46, 0.68, 0.88].forEach((tt, bi) => {
    addIslandWing(stLouisPts, 0, tt, -23, 44, 24, 17.5 + (bi % 2) * 1.4, bi % 4, bi % 3);
    addIslandWing(stLouisPts, 0, tt, 23, 44, 24, 17.8 + ((bi + 1) % 2) * 1.2, (bi + 1) % 4, (bi + 2) % 3);
  });
  [0.14, 0.36, 0.58].forEach((tt, bi) => {
    addIslandWing(stLouisPts, 1, tt, -22, 42, 23, 17.4 + (bi % 2) * 1.3, (bi + 2) % 4, bi % 3);
    if (bi !== 1) {
      addIslandWing(stLouisPts, 1, tt, 22, 42, 23, 17.6, (bi + 3) % 4, (bi + 1) % 3);
    }
  });
  // Église Saint-Louis-en-l'Île & flèche ajourée (42 m)
  addIslandBox(stLouisPts, 1, 0.36, 22, 34, 18, 16, 0.45, matLimestone);
  addIslandBox(stLouisPts, 1, 0.36, 22, 35, 5, 14, 18.45, matSlate);
  addIslandCyl(stLouisPts, 1, 0.33, 22, 0.2, 2.2, 20, 8, 23.0, matLimestone);
  // Square Barye à la pointe Est de l'Île Saint-Louis
  addIslandBox(stLouisPts, 1, 0.84, 0, 56, 0.28, 34, 0.44, matParkLawn);
  for (let s = 0; s < 7; s++) {
    const t0 = 0.16 + s * 0.12;
    addIslandTree(stLouisPts, 0, t0, -48);
    addIslandTree(stLouisPts, 0, t0, 48);
    if (t0 < 0.90) {
      addIslandTree(stLouisPts, 1, t0, -45);
      addIslandTree(stLouisPts, 1, t0, 45);
    }
  }
  [0.78, 0.86, 0.92].forEach((tt) => {
    addIslandTree(stLouisPts, 1, tt, -12);
    addIslandTree(stLouisPts, 1, tt, 12);
  });

  // Pointe Est de l'Île de la Cité : Mémorial des Martyrs de la Déportation & arbres
  addIslandBox(citePts, 2, 0.84, 0, 46, 0.28, 34, 0.44, matParkLawn);
  addIslandBox(citePts, 2, 0.92, 0, 18, 1.8, 18, 0.45, matLimestone);
  [0.68, 0.78, 0.88].forEach((tt) => {
    addIslandTree(citePts, 2, tt, -22);
    addIslandTree(citePts, 2, tt, 22);
  });
  } // fin if (!useOsmWater) Île de la Cité & Saint-Louis

  // --- 5. PONTS DES DEUX ÎLES : tous désormais 100 % OpenStreetMap 1:1 ! ---

  /**
   * ==========================================================================
   * URBANISME RADIAL DU QUARTIER DE L'ÉTOILE (r = 146 .. 442 m)
   * 2 avenues circulaires concentriques + îlots haussmanniens en trapèzes
   * dans les 12 secteurs + pelouses & contre-allées de l'Avenue Foch
   * ==========================================================================
   */
  const etoileSpokeClearance = [60, 17, 18, 19, 18, 30, 24, 17, 17, 19, 18, 19];

  // 1. Avenues circulaires concentriques suivies sur le relief (R2 = 238 m, R3 = 342 m)
  const addEtoileRingRoad = (ringR, halfW) => {
    const segs = 72;
    const rPos = [];
    const rUV = [];
    const rIdx = [];
    let vc = 0;
    for (let i = 0; i < segs; i++) {
      const th0 = concBaseAngle + (i / segs) * Math.PI * 2;
      const th1 = concBaseAngle + ((i + 1) / segs) * Math.PI * 2;
      const thM = (th0 + th1) * 0.5;
      const mx = arcCoords.x + Math.cos(thM) * ringR;
      const mz = arcCoords.z + Math.sin(thM) * ringR;
      const ce = toChampsLocal(mx, mz);
      // Laisse la chaussée & contre-allées des Champs-Élysées intactes (s = 135..1000)
      if (ce.lz > 85 && Math.abs(ce.lx) < 38) continue;

      const c0 = Math.cos(th0);
      const s0 = Math.sin(th0);
      const c1 = Math.cos(th1);
      const s1 = Math.sin(th1);
      const pts4 = [
        [arcCoords.x + c0 * (ringR - halfW), arcCoords.z + s0 * (ringR - halfW)],
        [arcCoords.x + c0 * (ringR + halfW), arcCoords.z + s0 * (ringR + halfW)],
        [arcCoords.x + c1 * (ringR - halfW), arcCoords.z + s1 * (ringR - halfW)],
        [arcCoords.x + c1 * (ringR + halfW), arcCoords.z + s1 * (ringR + halfW)],
      ];
      pts4.forEach(([px, pz]) => {
        rPos.push(px, getParisElevation(px, pz) + 0.036, pz);
      });
      rUV.push(0, i, 1, i, 0, i + 1, 1, i + 1);
      rIdx.push(vc, vc + 2, vc + 1, vc + 1, vc + 2, vc + 3);
      vc += 4;
    }
    if (rIdx.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(rUV, 2));
      geo.setIndex(rIdx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, matRiverRoad);
      mesh.receiveShadow = true;
      staticCityLandmarks.add(mesh);
    }
  };
  if (!useOsmCity) {
    addEtoileRingRoad(238, 6.2);
    addEtoileRingRoad(342, 6.2);
  }

  // 2. Pelouses & contre-allées arborées de l'Avenue Foch (repli procédural uniquement : en mode OSM l'axe réel diffère)
  if (!useOsmCity) {
    const thFoch = concBaseAngle + 5 * (Math.PI / 6);
    const fxU = Math.cos(thFoch);
    const fzU = Math.sin(thFoch);
    const nx = -fzU;
    const nz = fxU;
    const segs = 14;
    const r0 = 96;
    const r1 = 620;
    const lPos = [];
    const lIdx = [];
    let vc = 0;
    [-22.5, 22.5].forEach((lat) => {
      const halfLawn = 5.2;
      for (let s = 0; s < segs; s++) {
        const d0 = r0 + (s / segs) * (r1 - r0);
        const d1 = r0 + ((s + 1) / segs) * (r1 - r0);
        const pts4 = [
          [arcCoords.x + fxU * d0 + nx * (lat - halfLawn), arcCoords.z + fzU * d0 + nz * (lat - halfLawn)],
          [arcCoords.x + fxU * d0 + nx * (lat + halfLawn), arcCoords.z + fzU * d0 + nz * (lat + halfLawn)],
          [arcCoords.x + fxU * d1 + nx * (lat - halfLawn), arcCoords.z + fzU * d1 + nz * (lat - halfLawn)],
          [arcCoords.x + fxU * d1 + nx * (lat + halfLawn), arcCoords.z + fzU * d1 + nz * (lat + halfLawn)],
        ];
        pts4.forEach(([px, pz]) => lPos.push(px, getParisElevation(px, pz) + 0.04, pz));
        lIdx.push(vc, vc + 2, vc + 1, vc + 1, vc + 2, vc + 3);
        vc += 4;
      }
      for (let d = 112; d <= 590; d += 34) {
        const tx = arcCoords.x + fxU * d + nx * lat;
        const tz = arcCoords.z + fzU * d + nz * lat;
        islandTreeCoords.push([tx, tz, getParisElevation(tx, tz)]);
      }
    });
    const fochGeo = new THREE.BufferGeometry();
    fochGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
    fochGeo.setIndex(lIdx);
    fochGeo.computeVertexNormals();
    const fochMesh = new THREE.Mesh(fochGeo, matParkLawn);
    fochMesh.receiveShadow = true;
    staticCityLandmarks.add(fochMesh);
  }

  // 3. Îlots haussmanniens trapézoïdaux à cours dans les 12 secteurs (3 couronnes : 154..224, 250..328, 354..432 m)
  const addEtoileWingIfSafe = (wx, wz, ww, wd, h, rotY, stoneSeed, roofSeed) => {
    const cosR = Math.cos(rotY);
    const sinR = Math.sin(rotY);
    const hx = ww * 0.5;
    const hz = wd * 0.5;
    let minElev = Infinity;
    const corners = [
      [0, 0],
      [-hx, -hz],
      [hx, -hz],
      [-hx, hz],
      [hx, hz],
    ];
    for (let i = 0; i < corners.length; i++) {
      const [ox, oz] = corners[i];
      const px = wx + ox * cosR + oz * sinR;
      const pz = wz - ox * sinR + oz * cosR;
      const ce = toChampsLocal(px, pz);
      // Protège l'emprise Champs-Élysées + ses rues transversales s = 135, 310, 485
      if (ce.lz > 100 && Math.abs(ce.lx) < 60) return;
      for (let c = 0; c < CHAMPS_CROSS_Z.length; c++) {
        if (Math.abs(ce.lx) < 108 && Math.abs(ce.lz - CHAMPS_CROSS_Z[c]) < 15.5) return;
      }
      if (isNearBoulevard(px, pz, 2.2)) return;
      minElev = Math.min(minElev, getParisElevation(px, pz));
    }
    wingTransforms.push({
      x: wx,
      y: minElev - 0.85,
      z: wz,
      w: ww,
      d: wd,
      h,
      rotY,
      stoneSeed,
      roofSeed,
    });
  };

  const etoileBands = [
    { rIn: 156, rOut: 222, wingD: 13.0 },
    { rIn: 252, rOut: 326, wingD: 14.5 },
    { rIn: 356, rOut: 432, wingD: 15.0 },
  ];

  for (let k = 0; !useOsmCity && k < 12; k++) {
    const kNext = (k + 1) % 12;
    const th0 = concBaseAngle + k * (Math.PI / 6);
    const th1 = concBaseAngle + (k + 1) * (Math.PI / 6);
    const midTh = (th0 + th1) * 0.5;
    const clr0 = etoileSpokeClearance[k];
    const clr1 = etoileSpokeClearance[kNext];

    const u0x = Math.cos(th0);
    const u0z = Math.sin(th0);
    const n0x = -u0z;
    const n0z = u0x; // Pointe vers l'intérieur du secteur depuis l'avenue k

    const u1x = Math.cos(th1);
    const u1z = Math.sin(th1);
    const n1x = u1z;
    const n1z = -u1x; // Pointe vers l'intérieur du secteur depuis l'avenue k+1

    etoileBands.forEach((band, bIdx) => {
      const rMid = (band.rIn + band.rOut) * 0.5;
      const chordSpan = rMid * 2 * Math.sin(Math.PI / 12);
      const clearSpan = chordSpan - clr0 - clr1;
      const radialLen = band.rOut - band.rIn;
      const stoneSeed = (k * 3 + bIdx) % 4;
      const roofSeed = (k + bIdx * 2) % 4;
      const hBase = 19.6 + ((k + bIdx) % 3) * 1.1;

      if (clearSpan < 14) return;

      // Aile alignée côté avenue k (quand la largeur entre avenues permet deux rives ou au moins une aile dédiée)
      const sideD = Math.min(band.wingD, clearSpan * 0.42);
      const lat0 = clr0 + sideD * 0.5;
      addEtoileWingIfSafe(
        arcCoords.x + u0x * rMid + n0x * lat0,
        arcCoords.z + u0z * rMid + n0z * lat0,
        radialLen - 4,
        sideD,
        hBase,
        -th0,
        stoneSeed,
        roofSeed
      );

      // Aile alignée côté avenue k+1 (en symétrie si suffisamment large)
      if (clearSpan >= 30) {
        const lat1 = clr1 + sideD * 0.5;
        addEtoileWingIfSafe(
          arcCoords.x + u1x * rMid + n1x * lat1,
          arcCoords.z + u1z * rMid + n1z * lat1,
          radialLen - 4,
          sideD,
          hBase + 0.6,
          -th1,
          (stoneSeed + 1) % 4,
          roofSeed
        );
      }

      // Ailes transversales avant/arrière bordant les boulevards circulaires (ferment la cour intérieure)
      if (clearSpan >= 42) {
        const capW = Math.min(clearSpan - sideD * 1.85, rMid * 0.34);
        const capD = Math.min(13.5, radialLen * 0.28);
        const cU = Math.cos(midTh);
        const cS = Math.sin(midTh);
        const offTan = (clr0 - clr1) * 0.32;
        const tNx = -cS;
        const tNz = cU;
        if (capW >= 14) {
          addEtoileWingIfSafe(
            arcCoords.x + cU * (band.rIn + capD * 0.5) + tNx * offTan,
            arcCoords.z + cS * (band.rIn + capD * 0.5) + tNz * offTan,
            capW,
            capD,
            hBase + 0.3,
            -midTh + Math.PI * 0.5,
            (stoneSeed + 2) % 4,
            roofSeed
          );
          addEtoileWingIfSafe(
            arcCoords.x + cU * (band.rOut - capD * 0.5) + tNx * offTan,
            arcCoords.z + cS * (band.rOut - capD * 0.5) + tNz * offTan,
            capW,
            capD,
            hBase - 0.3,
            -midTh + Math.PI * 0.5,
            stoneSeed,
            (roofSeed + 1) % 4
          );
        }
        // Arbres dans la cour intérieure de l'îlot & bord de boulevard circulaire
        const treeX = arcCoords.x + cU * rMid + tNx * offTan;
        const treeZ = arcCoords.z + cS * rMid + tNz * offTan;
        islandTreeCoords.push([treeX, treeZ, getParisElevation(treeX, treeZ)]);
      }
    });
  }

  /**
   * Réseau de rues secondaires 3D aligné exactement sur la trame STEP = 104 m,
   * fusionné en géométrie statique avec carrefours propres (0 draw call supplémentaire).
   */
  function keepSecondaryRoadSegment(mx, mz) {
    const { dist: dS, hw: hwS } = getSeineDistAndHalfWidth(mx, mz);
    if (dS < hwS + 11) return false;
    if (isNearBoulevard(mx, mz, -5)) return false;
    if (isInsideLouvre(mx, mz, 6) || isInsideOrsay(mx, mz, 5)) return false;

    // Intérieur des quartiers détaillés & parcs (s'arrête net sur les rues bordantes sans trou ni intrusion)
    if (mx > -136 && mx < 134 && mz > -104 && mz < 136) return false;
    if (mx > -68 && mx < 78 && mz >= -138 && mz <= -36) return false;

    const edx = mx - tourEiffelCenter.x;
    const edz = mz - tourEiffelCenter.z;
    const elx = edx * cosEI + edz * sinEI;
    const elz = -edx * sinEI + edz * cosEI;
    if (Math.abs(elx) < 204 && elz > -635 && elz < 880) return false;
    if (Math.hypot(mx - arcCoords.x, mz - arcCoords.z) < 442) return false;

    const { lx: glx, lz: glz } = toGarnierLocal(mx, mz);
    if (Math.abs(glx) < 98 && glz > -104 && glz < 222) return false;

    const { lx: ndx, lz: ndz } = toNotreDameLocal(mx, mz);
    if (ndx > -168 && ndx < 155 && Math.abs(ndz) < 82) return false;

    const slx = mx - (-139);
    const slz = mz - (-2591);
    if (slx > -148 && slx < 134 && slz > -74 && slz < 292) return false;

    const pdx = mx - 102;
    const pdz = mz - 1913;
    const plx = pdx * 0.9656 - pdz * (-0.2600);
    const plz = pdx * (-0.2600) + pdz * 0.9656;
    if (plx > -126 && plx < 122 && Math.abs(plz) < 98) return false;

    if (distanceToPolyline(mx, mz, canalPts) < 28) return false;
    for (let i = 0; i < cityParks.length; i++) {
      const pk = cityParks[i];
      const dx = (mx - pk.x) / (pk.rx + 8);
      const dz = (mz - pk.z) / (pk.rz + 8);
      if (dx * dx + dz * dz < 1.0) return false;
    }

    const { lx, lz } = toChampsLocal(mx, mz);
    if (lz >= 130 && lz <= 1105 && Math.abs(lx) < 52) return false;
    if (lz > 1105 && lz <= 1265 && Math.hypot(lx, lz - 1177.6) < 92) return false;
    if (lz > 1265 && lz <= 1988) {
      if (Math.abs(lx) < 124) return false;
      if (lx > -280 && lx < -74 && lz > 1405 && lz < 1795) return false;
    }
    if (lz > 1988 && lz <= 2255 && lx > -118 && lx < 136) return false;

    if (isInsideCorridor(mx, mz, -800, 120, concorde.x, concorde.z, 134)) return false;
    if (isInsideCorridor(mx, mz, -2312, 120, -2390, 1080, 114)) return false;
    if (Math.abs(mx - luxPos.x) < 206 && Math.abs(mz - luxPos.z - 20) < 216) return false;
    if (mx < -4920) return false;

    for (let i = 0; i < cityPlaces.length; i++) {
      const pl = cityPlaces[i];
      if (Math.hypot(mx - pl.x, mz - pl.z) < pl.r - 2) return false;
    }
    for (let i = 0; i < MONUMENTS.length; i++) {
      const m = MONUMENTS[i];
      if (m.status === 'detailed' || !m.exclusionRadius) continue;
      if (Math.hypot(mx - m.pos.x, mz - m.pos.z) < Math.max(34, m.exclusionRadius - 22)) return false;
    }
    return true;
  }

  function buildNeighborhoodRoadsMesh() {
    const rPos = [];
    const rUV = [];
    const rIdx = [];
    let rVerts = 0;

    const jPos = [];
    const jUV = [];
    const jIdx = [];
    let jVerts = 0;

    const halfRoad = 4.9;
    const subLen = STEP / 4; // 26 m
    const nodeMask = new Map(); // nodeKey -> bitmask (1 = N/S vertical, 2 = E/O horizontal)
    const markNode = (nx, nz, bit) => {
      const k = `${nx},${nz}`;
      nodeMask.set(k, (nodeMask.get(k) || 0) | bit);
    };

    const pushRoadQuad = (xA, zA, xB, zB, xC, zC, xD, zD, v0, v1) => {
      const yA = getParisElevation(xA, zA) + 0.028;
      const yB = getParisElevation(xB, zB) + 0.028;
      const yC = getParisElevation(xC, zC) + 0.028;
      const yD = getParisElevation(xD, zD) + 0.028;
      rPos.push(xA, yA, zA, xB, yB, zB, xC, yC, zC, xD, yD, zD);
      rUV.push(0, v0, 1, v0, 0, v1, 1, v1);
      rIdx.push(rVerts, rVerts + 2, rVerts + 1, rVerts + 1, rVerts + 2, rVerts + 3);
      rVerts += 4;
    };

    // Arêtes verticales (x = col * STEP, z ∈ [row * STEP, (row + 1) * STEP])
    for (let col = COL_MIN; col <= COL_MAX + 1; col++) {
      const x = col * STEP;
      for (let row = ROW_MIN; row <= ROW_MAX; row++) {
        if (!occupiedCells.has(`${col - 1},${row}`) && !occupiedCells.has(`${col},${row}`)) continue;
        const zBase = row * STEP;
        for (let s = 0; s < 4; s++) {
          const z0 = zBase + s * subLen;
          const z1 = z0 + subLen;
          const mz = (z0 + z1) * 0.5;
          if (!keepSecondaryRoadSegment(x, mz)) continue;
          pushRoadQuad(x - halfRoad, z0, x + halfRoad, z0, x - halfRoad, z1, x + halfRoad, z1, z0 / 24, z1 / 24);
          if (s === 0) markNode(col, row, 1);
          if (s === 3) markNode(col, row + 1, 1);
        }
      }
    }

    // Arêtes horizontales (z = row * STEP, x ∈ [col * STEP, (col + 1) * STEP])
    for (let row = ROW_MIN; row <= ROW_MAX + 1; row++) {
      const z = row * STEP;
      for (let col = COL_MIN; col <= COL_MAX; col++) {
        if (!occupiedCells.has(`${col},${row - 1}`) && !occupiedCells.has(`${col},${row}`)) continue;
        const xBase = col * STEP;
        for (let s = 0; s < 4; s++) {
          const x0 = xBase + s * subLen;
          const x1 = x0 + subLen;
          const mx = (x0 + x1) * 0.5;
          if (!keepSecondaryRoadSegment(mx, z)) continue;
          pushRoadQuad(x0, z + halfRoad, x0, z - halfRoad, x1, z + halfRoad, x1, z - halfRoad, x0 / 24, x1 / 24);
          if (s === 0) markNode(col, row, 2);
          if (s === 3) markNode(col + 1, row, 2);
        }
      }
    }

    // Carrés d'intersection sans pointillés uniquement où s'entrecroisent voies X et Z
    const jHalf = 6.3;
    nodeMask.forEach((mask, key) => {
      if (mask !== 3) return;
      const [cStr, rStr] = key.split(',');
      const nx = Number(cStr) * STEP;
      const nz = Number(rStr) * STEP;
      const yA = getParisElevation(nx - jHalf, nz - jHalf) + 0.035;
      const yB = getParisElevation(nx + jHalf, nz - jHalf) + 0.035;
      const yC = getParisElevation(nx - jHalf, nz + jHalf) + 0.035;
      const yD = getParisElevation(nx + jHalf, nz + jHalf) + 0.035;
      jPos.push(
        nx - jHalf, yA, nz - jHalf,
        nx + jHalf, yB, nz - jHalf,
        nx - jHalf, yC, nz + jHalf,
        nx + jHalf, yD, nz + jHalf
      );
      jUV.push(0, 0, 1, 0, 0, 1, 1, 1);
      jIdx.push(jVerts, jVerts + 2, jVerts + 1, jVerts + 1, jVerts + 2, jVerts + 3);
      jVerts += 4;
    });

    if (rIdx.length > 0) {
      const roadGridGeo = new THREE.BufferGeometry();
      roadGridGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
      roadGridGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUV, 2));
      roadGridGeo.setIndex(rIdx);
      roadGridGeo.computeVertexNormals();
      const roadGridMesh = new THREE.Mesh(roadGridGeo, matRiverRoad);
      roadGridMesh.receiveShadow = true;
      staticCityLandmarks.add(roadGridMesh);
    }

    if (jIdx.length > 0) {
      const juncGeo = new THREE.BufferGeometry();
      juncGeo.setAttribute('position', new THREE.Float32BufferAttribute(jPos, 3));
      juncGeo.setAttribute('uv', new THREE.Float32BufferAttribute(jUV, 2));
      juncGeo.setIndex(jIdx);
      juncGeo.computeVertexNormals();
      const juncMesh = new THREE.Mesh(juncGeo, matRoadJunction);
      juncMesh.receiveShadow = true;
      staticCityLandmarks.add(juncMesh);
    }
  }

  if (!useOsmCity) {
    buildNeighborhoodRoadsMesh();
  }

  const count = wingTransforms.length;
  const matHaussLOD = new THREE.MeshStandardMaterial({
    map: createCityHaussmannLODTexture(),
    emissive: new THREE.Color(0xffc470),
    emissiveMap: createCityHaussmannEmissiveTexture(),
    emissiveIntensity: 0.04,
    roughness: 0.84,
  });
  const matZincLOD = new THREE.MeshStandardMaterial({
    map: createZincMansardTexture(),
    color: 0xe6eff8,
    roughness: 0.44,
    metalness: 0.12,
  });

  // --- VRAI PARIS OPENSTREETMAP (VRAIES RUES + TOUS LES PONTS 3D + VRAIS ÎLOTS PARISIENS 1:1) ---
  let osmWallsMat = null;
  if (useOsmCity) {
    const osmBldg = buildOsmBuildingsGroup(osmAssets.buildingsBuf, { matHaussLOD, matZincLOD });
    osmWallsMat = osmBldg.matWalls;
    worldGroup.add(osmBldg.group);
    const osmStreets = buildOsmStreetsGroup(osmAssets.streetsBuf, { matMajorRoad: matRiverRoad, matBridgeStone });
    worldGroup.add(osmStreets.group);
  }

  const bodyInstanced = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), matHaussLOD, count);
  const roofInstanced = new THREE.InstancedMesh(createMansardRoofGeometry(), matZincLOD, count);
  bodyInstanced.receiveShadow = true;
  roofInstanced.receiveShadow = false;

  const stonePalette = [
    new THREE.Color(0xf6efe2), // Pierre de taille lutétienne claire
    new THREE.Color(0xede0c8), // Pierre blonde chaude Haussmann
    new THREE.Color(0xfaf4e8), // Calcaire ivoire lumineux
    new THREE.Color(0xdfd3be), // Pierre grise patinée
    new THREE.Color(0xead4b8), // Enduit faubourg ocre-sable
    new THREE.Color(0xdcc2b2), // Brique & pierre rosée (10e/11e/18e)
    new THREE.Color(0xe6dfd3), // Pierre claire moderne
    new THREE.Color(0xd6c7ae), // Pierre ancienne du Marais
  ];
  const roofPalette = [
    new THREE.Color(0x7c8d9e), // Zinc gris-bleu classique
    new THREE.Color(0x5f6d7d), // Ardoise d'Angers sombre
    new THREE.Color(0x95a4b2), // Zinc clair argenté
    new THREE.Color(0x4b5664), // Ardoise anthracite
    new THREE.Color(0x8e5642), // Tuile brun-rouge faubourg / Montmartre
    new THREE.Color(0x6b7f7c), // Zinc patiné gris-vert
    new THREE.Color(0xa6b2bc), // Zinc perle lumineux
    new THREE.Color(0x705c54), // Tuile brune ancienne
  ];

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const b = wingTransforms[i];
    dummy.position.set(b.x, b.y + b.h * 0.5, b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.updateMatrix();
    bodyInstanced.setMatrixAt(i, dummy.matrix);
    bodyInstanced.setColorAt(i, stonePalette[b.stoneSeed]);

    const roofH = 3.2 + (i % 3) * 0.45;
    dummy.position.set(b.x, b.y + b.h + roofH * 0.5, b.z);
    dummy.scale.set(b.w + 0.5, roofH, b.d + 0.5);
    dummy.updateMatrix();
    roofInstanced.setMatrixAt(i, dummy.matrix);
    roofInstanced.setColorAt(i, roofPalette[b.roofSeed]);
  }
  bodyInstanced.instanceMatrix.needsUpdate = true;
  if (bodyInstanced.instanceColor) bodyInstanced.instanceColor.needsUpdate = true;
  roofInstanced.instanceMatrix.needsUpdate = true;
  if (roofInstanced.instanceColor) roofInstanced.instanceColor.needsUpdate = true;
  worldGroup.add(bodyInstanced);
  worldGroup.add(roofInstanced);

  // --- ARBRES DES GRANDS BOULEVARDS & PARCS VIA 2 InstancedMesh (2 DRAW CALLS) ---
  const filteredTrees = cityTreeCoords.filter(([tx, tz]) => {
    if (isInsideDetailedDistrict(tx, tz)) return false;
    if (isInsideLouvre(tx, tz, 4) || isInsideOrsay(tx, tz, 4)) return false;
    if (distanceToPolyline(tx, tz, SEINE_POINTS) < 82) return false;
    if (isNearBoulevard(tx, tz, -0.8)) return false;
    if (Math.hypot(tx - invPos.x, tz - invPos.z) < 92) return false;
    for (let i = 0; i < MONUMENTS.length; i++) {
      const m = MONUMENTS[i];
      if (m.status === 'detailed' || !m.exclusionRadius) continue;
      if (Math.hypot(tx - m.pos.x, tz - m.pos.z) < Math.min(58, m.exclusionRadius * 0.72)) return false;
    }
    return true;
  });

  // Pont de Bir-Hakeim HD (double étage, colonnade métallique, viaduc & rames animées Métro 6,
  // belvédère La France Renaissante, vraie Allée des Cygnes arborée OSM & Statue de la Liberté HD)
  const birHakeimComplex = buildBirHakeimComplex({
    worldGroup,
    useOsmWater,
    registerCityTree: (tx, tz) => islandTreeCoords.push([tx, tz, 0.12]),
    matParkLawn,
    matParkPath,
    matBridgeStone,
    matParisWhite,
    matPatinaCopper,
    matGold,
  });

  const allTreePlacements = [
    ...filteredTrees.map(([tx, tz]) => [tx, tz, getParisElevation(tx, tz)]),
    ...islandTreeCoords,
  ];

  if (allTreePlacements.length > 0) {
    const matCityTrunk = new THREE.MeshStandardMaterial({ color: 0x534030, roughness: 0.92 });
    const matCityLeaf = new THREE.MeshStandardMaterial({ color: 0x527a3f, roughness: 0.85 });
    const cityTrunksInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.24, 0.38, 4.6, 6), matCityTrunk, allTreePlacements.length);
    const cityCrownsInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.0, 1), matCityLeaf, allTreePlacements.length);
    cityTrunksInst.castShadow = false;
    cityCrownsInst.castShadow = false;
    cityCrownsInst.receiveShadow = true;

    const leafTint = new THREE.Color();
    allTreePlacements.forEach(([tx, tz, ty], idx) => {
      const sc = 0.88 + ((idx * 17) % 7) * 0.06;
      dummy.rotation.set(0, (idx * 1.1) % (Math.PI * 2), 0);
      dummy.position.set(tx, ty + 2.2 * sc, tz);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      cityTrunksInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tx, ty + 5.8 * sc, tz);
      dummy.scale.set(sc * 1.15, sc * 0.92, sc * 1.12);
      dummy.updateMatrix();
      cityCrownsInst.setMatrixAt(idx, dummy.matrix);

      const sTone = 0.86 + ((idx * 23) % 14) * 0.018;
      leafTint.setRGB(sTone * 0.92, sTone * 1.05, sTone * 0.82);
      cityCrownsInst.setColorAt(idx, leafTint);
    });
    cityTrunksInst.instanceMatrix.needsUpdate = true;
    cityCrownsInst.instanceMatrix.needsUpdate = true;
    if (cityCrownsInst.instanceColor) cityCrownsInst.instanceColor.needsUpdate = true;
    worldGroup.add(cityTrunksInst);
    worldGroup.add(cityCrownsInst);
  }

  /**
   * ==========================================================================
   * 5. SILHOUETTES LOD RECONNAISSABLES DES 10 AUTRES MONUMENTS (ÉCHELLE 1:1)
   * ==========================================================================
   */
  function addLODBox(parent, w, h, d, x, y, z, mat) {
    const geo = mat === matMonumentFacade
      ? createTiledBoxGeo(w, h, d, 22)
      : mat === matGothicStainedGlass
        ? createTiledBoxGeo(w, h, d, 14)
        : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addLODCyl(parent, rt, rb, h, seg, x, y, z, mat) {
    const geo = mat === matMonumentFacade
      ? createTiledCylGeo(rt, rb, h, seg, 22)
      : mat === matGothicStainedGlass
        ? createTiledCylGeo(rt, rb, h, seg, 14)
        : new THREE.CylinderGeometry(rt, rb, h, seg);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function buildMonumentLOD(m) {
    const g = new THREE.Group();
    g.position.copy(m.pos);
    g.name = `LOD_${m.id}`;

    switch (m.id) {
      case 'pompidou': {
        // Centre Georges-Pompidou (Piano & Rogers, 1977) : Piazza Beaubourg, exosquelette treillis blanc,
        // grosses gaines tubulaires bleu/vert/jaune/rouge, cheminées d'aération & célèbre Chenille vitrée en zigzag !
        const piazza = new THREE.Mesh(new THREE.BoxGeometry(112, 0.25, 178), matParkPath);
        piazza.position.set(-20, 0.05, 0);
        piazza.receiveShadow = true;
        g.add(piazza);
        addLODBox(g, 54, 41, 158, 0, 20.5, 0, matGlassLOD);
        addLODBox(g, 58, 2.8, 162, 0, 42.2, 0, matParisWhite);
        // Exosquelette métallique blanc : portiques + poutres horizontales d'étage + croisillons en X
        for (let z = -72; z <= 72; z += 18) {
          addLODBox(g, 60.5, 43, 1.35, 0, 21.5, z, matParisWhite);
        }
        for (let y = 8; y <= 36; y += 7) {
          addLODBox(g, 61.5, 1.0, 162, 0, y, 0, matParisWhite);
        }
        [-29.2, 29.2].forEach((fx) => {
          for (let z = -63; z <= 63; z += 18) {
            for (let y = 11.5; y <= 32.5; y += 14) {
              const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 21.5), matParisWhite);
              b1.position.set(fx, y, z);
              b1.rotation.x = 0.62;
              const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 21.5), matParisWhite);
              b2.position.set(fx, y, z);
              b2.rotation.x = -0.62;
              g.add(b1, b2);
            }
          }
        });
        // Tubes emblématiques cylindriques sur la façade Est (Rue du Renard) + gros manchons de ventilation sur le toit
        const matBlue = new THREE.MeshStandardMaterial({ color: 0x1e66cc, roughness: 0.38 });
        const matYellow = new THREE.MeshStandardMaterial({ color: 0xf0be26, roughness: 0.38 });
        const matGreen = new THREE.MeshStandardMaterial({ color: 0x229958, roughness: 0.38 });
        const addHorizPipe = (rad, len, x, y, z, mat) => {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 10), mat);
          p.rotation.x = Math.PI * 0.5;
          p.position.set(x, y, z);
          p.castShadow = true;
          g.add(p);
        };
        addHorizPipe(2.1, 152, 31.2, 35.5, 0, matBlue);
        addHorizPipe(1.8, 152, 31.2, 28.5, 0, matBlue);
        addHorizPipe(1.9, 152, 31.2, 21.5, 0, matGreen);
        addHorizPipe(1.7, 152, 31.2, 14.5, 0, matYellow);
        [-48, -16, 16, 48].forEach((vz) => {
          addLODCyl(g, 2.0, 2.0, 42, 10, 31.6, 21, vz, matBlue);
          addLODCyl(g, 2.4, 2.4, 9.5, 10, 12, 47.5, vz, matParisWhite);
          addLODCyl(g, 2.8, 2.2, 4.2, 10, 12, 53.2, vz, matBlue);
        });
        // Tours d'ascenseurs & circulations rouge vif (réutilise matMoulinNeonRed partagé)
        addLODBox(g, 5.2, 42, 6.2, 31.2, 21, -28, matMoulinNeonRed);
        addLODBox(g, 5.2, 42, 6.2, 31.2, 21, 28, matMoulinNeonRed);
        // CÉLÈBRE CHENILLE VITRÉE EN ESCALIER SUR LA PIAZZA OUEST (segments obliques vitrés + paliers soulignés de rouge !)
        for (let seg = 0; seg < 5; seg++) {
          const zStart = -54 + seg * 26;
          const yStart = 5.5 + seg * 7.0;
          const tube = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 28, 10), matGlassLOD);
          tube.position.set(-31.8, yStart + 3.5, zStart + 13);
          tube.rotation.x = Math.PI * 0.5 - 0.27;
          g.add(tube);
          const redUnder = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.3, 27), matMoulinNeonRed);
          redUnder.position.set(-31.8, yStart + 1.3, zStart + 13);
          redUnder.rotation.x = -0.27;
          g.add(redUnder);
          // Palier horizontal vitré & cadre rouge
          addLODBox(g, 6.0, 4.8, 7.0, -31.8, yStart + 7.0, zStart + 26, matGlassLOD);
          addLODBox(g, 6.4, 1.2, 7.6, -31.8, yStart + 4.4, zStart + 26, matMoulinNeonRed);
        }
        break;
      }

      case 'notre-dame': {
        // Cathédrale Notre-Dame de Paris (127m de long, 2 tours Ouest 69m, flèche 96m) + Parvis
        g.rotation.y = -0.22;
        const ndParvis = new THREE.Mesh(new THREE.BoxGeometry(190, 0.25, 110), matParkPath);
        ndParvis.position.set(-34, 0.5, 0);
        ndParvis.receiveShadow = true;
        g.add(ndParvis);
        addLODBox(g, 118, 34, 44, 0, 17, 0, matLimestone);
        addLODBox(g, 110, 14, 24, 4, 41, 0, matSlate);
        // Transept
        addLODBox(g, 18, 35, 62, 8, 17.5, 0, matLimestone);
        // Deux tours occidentales (69m)
        [-14, 14].forEach((tz) => {
          addLODBox(g, 16, 69, 16, -54, 34.5, tz, matLimestone);
        });
        // Flèche de Viollet-le-Duc (culminant à 96m)
        addLODCyl(g, 0.4, 3.5, 48, 8, 8, 72, 0, matLeadFromWorld());
        break;
      }

      case 'orsay': {
        // Musée d'Orsay (Victor Laloux, 1900) : grande nef Beaux-Arts voûtée à arcs métalliques,
        // pavillons mansardés côté Seine & 2 célèbres Horloges dorées géantes !
        g.rotation.y = -0.43;
        const orsayParvis = new THREE.Mesh(new THREE.BoxGeometry(200, 0.25, 98), matParkPath);
        orsayParvis.position.set(0, 0.05, 0);
        orsayParvis.receiveShadow = true;
        g.add(orsayParvis);
        // Corps principal Beaux-Arts fenestré + corniche blanche + grande balustrade côté Seine
        addLODBox(g, 175, 23, 72, 0, 11.5, 0, matMonumentFacade);
        addLODBox(g, 178, 2.2, 74.5, 0, 23.6, 0, matParisWhite);
        // 7 grandes baies vitrées cintrées longeant la façade Seine (-Z)
        for (let bx = -60; bx <= 60; bx += 20) {
          addLODBox(g, 11, 14.5, 1.4, bx, 10.5, -36.2, matGlassLOD);
        }
        // Grande nef verrière courbée + 10 arcs doubleaux métalliques sombres + pignons vitrés Est & Ouest
        const vault = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 152, 18, 1, false, 0, Math.PI), matGlassLOD);
        vault.rotation.z = Math.PI * 0.5;
        vault.position.set(0, 23.5, 0);
        g.add(vault);
        for (let rx = -70; rx <= 70; rx += 17.5) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(24.3, 0.65, 6, 18, Math.PI), matSlate);
          rib.rotation.y = Math.PI * 0.5;
          rib.position.set(rx, 23.5, 0);
          g.add(rib);
        }
        // 2 Pavillons d'angle monumentaux côté Seine à toits mansardés, crêtes dorées & GRANDES HORLOGES DORÉES D'ORSAY !
        [-74, 74].forEach((px) => {
          addLODBox(g, 28, 29, 26, px, 14.5, -24, matParisWhite);
          addMonumentGableRoof(g, 27, 8.5, 24, px, 29, -24, matSlate, 'x');
          addLODBox(g, 22, 1.0, 0.8, px, 37.8, -24, matGold);
          // Grand cadran d'horloge Beaux-Arts face à la Seine (-Z)
          const clkRim = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 1.0, 18), matGold);
          clkRim.rotation.x = Math.PI * 0.5;
          clkRim.position.set(px, 28.5, -37.2);
          const clkFace = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 1.2, 18), matParisWhite);
          clkFace.rotation.x = Math.PI * 0.5;
          clkFace.position.set(px, 28.5, -37.3);
          g.add(clkRim, clkFace);
        });
        // Horloge monumentale du grand pignon Ouest (Parvis Bellechasse)
        const westClk = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 1.1, 18), matGold);
        westClk.rotation.z = Math.PI * 0.5;
        westClk.position.set(-88.2, 34, 0);
        g.add(westClk);
        break;
      }

      case 'palais-garnier': {
        // Palais Garnier : façade Second Empire + grande coupole verte + fronton doré + Place de l'Opéra
        const opParvis = new THREE.Mesh(new THREE.BoxGeometry(156, 0.25, 188), matParkPath);
        opParvis.position.set(0, 0.05, 12);
        opParvis.receiveShadow = true;
        g.add(opParvis);
        addLODBox(g, 98, 28, 135, 0, 14, 0, matLimestone);
        addLODCyl(g, 24, 26, 12, 24, 0, 34, -8, matLimestone);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(23.5, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
        dome.position.set(0, 39, -8);
        g.add(dome);
        // Fronton scène & Apollon doré
        addLODBox(g, 48, 18, 24, 0, 37, -36, matLimestone);
        addLODCyl(g, 0.8, 1.5, 7, 8, 0, 52, -8, matGold);
        break;
      }

      case 'pantheon': {
        // Le Panthéon sur la Montagne Sainte-Geneviève (+26m) + Place du Panthéon
        const panthParvis = new THREE.Mesh(new THREE.BoxGeometry(200, 0.4, 148), matParkPath);
        panthParvis.position.set(-22, -0.05, 0);
        panthParvis.receiveShadow = true;
        g.add(panthParvis);
        addLODBox(g, 110, 24, 84, 0, 12, 0, matLimestone);
        // Péristyle Ouest à fronton
        addLODBox(g, 16, 26, 42, -60, 13, 0, matLimestone);
        // Tambour à colonnade + grande coupole culminant à 83m
        addLODCyl(g, 18, 19, 24, 24, 0, 36, 0, matLimestone);
        const pDome = new THREE.Mesh(new THREE.SphereGeometry(18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), matSlate);
        pDome.position.set(0, 48, 0);
        g.add(pDome);
        addLODCyl(g, 2.8, 3.6, 14, 12, 0, 72, 0, matLimestone);
        break;
      }

      case 'grand-palais': {
        // Grand Palais : immense nef à verrière courbée vert-de-gris + Parvis Winston-Churchill
        g.rotation.y = -0.45;
        const gpParvis = new THREE.Mesh(new THREE.BoxGeometry(230, 0.25, 145), matParkPath);
        gpParvis.position.set(0, 0.05, 0);
        gpParvis.receiveShadow = true;
        g.add(gpParvis);
        addLODBox(g, 185, 22, 86, 0, 11, 0, matLimestone);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(32, 32, 168, 20, 1, false, 0, Math.PI), matGlassLOD);
        barrel.rotation.z = Math.PI * 0.5;
        barrel.position.set(0, 22, 0);
        g.add(barrel);
        addLODBox(g, 38, 18, 110, 0, 18, 0, matGlassLOD);
        break;
      }

      case 'arc-de-triomphe': {
        // Arc de Triomphe de l'Étoile (50m × 45m × 22m) au sommet de la Place de l'Étoile (+18m)
        g.rotation.y = champsAngle + Math.PI * 0.5;
        // 4 piliers formant la grande voûte centrale & voûte transversale
        addLODBox(g, 14, 38, 22, -15.5, 19, 0, matLimestone);
        addLODBox(g, 14, 38, 22, +15.5, 19, 0, matLimestone);
        addLODBox(g, 45, 12, 22, 0, 44, 0, matLimestone);
        addLODBox(g, 48, 3, 25, 0, 38.5, 0, matBridgeStone);
        // Rond-point de l'Étoile (anneau chaussée + esplanade pierre au-dessus des avenues)
        const etoileRoad = new THREE.Mesh(new THREE.CylinderGeometry(126, 126, 0.30, 40), matAvenueAsphalt);
        etoileRoad.position.y = 0.12;
        etoileRoad.receiveShadow = true;
        g.add(etoileRoad);
        const plaza = new THREE.Mesh(new THREE.CylinderGeometry(72, 72, 0.36, 36), matParkPath);
        plaza.position.y = 0.18;
        plaza.receiveShadow = true;
        g.add(plaza);
        break;
      }

      case 'sacre-coeur': {
        // Basilique du Sacré-Cœur de Montmartre + Parvis + Square Louise-Michel en gradins verts
        const scParvis = new THREE.Mesh(new THREE.BoxGeometry(120, 0.5, 140), matParkPath);
        scParvis.position.set(0, -0.2, 6);
        scParvis.receiveShadow = true;
        g.add(scParvis);
        for (let t = 0; t < 4; t++) {
          const terr = new THREE.Mesh(new THREE.BoxGeometry(118, 2.2, 24), matParkLawn);
          terr.position.set(0, -5.0 - t * 4.5, 78 + t * 22);
          terr.receiveShadow = true;
          g.add(terr);
        }
        addLODBox(g, 64, 24, 88, 0, 12, 0, matParisWhite);
        // Dôme central ovoïde (hauteur totale ~83m au-dessus du parvis de la butte)
        addLODCyl(g, 11, 13, 18, 20, 0, 33, 0, matParisWhite);
        const mainDome = new THREE.Mesh(new THREE.SphereGeometry(11.5, 22, 14), matParisWhite);
        mainDome.scale.set(1, 1.55, 1);
        mainDome.position.set(0, 46, 0);
        g.add(mainDome);
        addLODCyl(g, 2.2, 3.0, 14, 12, 0, 68, 0, matParisWhite);
        // 4 coupoles satellites
        [[-16, 18], [16, 18], [-16, -18], [16, -18]].forEach(([dx, dz]) => {
          const sd = new THREE.Mesh(new THREE.SphereGeometry(6.5, 14, 10), matParisWhite);
          sd.scale.set(1, 1.4, 1);
          sd.position.set(dx, 30, dz);
          g.add(sd);
        });
        // Campanile au Nord
        addLODBox(g, 14, 62, 14, 0, 31, -48, matParisWhite);
        const campDome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 14, 10), matParisWhite);
        campDome.scale.set(1, 1.5, 1);
        campDome.position.set(0, 66, -48);
        g.add(campDome);
        break;
      }

      case 'fondation-lv': {
        // Monument complet #12 modélisé en haute fidélité dans js/monuments/fondation-lv.js
        break;
      }

      case 'palais-royal': {
        // Palais-Royal : galeries classiques fenestrées à toits d'ardoise + bassin central du jardin + Cour d'Honneur & Colonnes de Buren rayées !
        [-54, 54].forEach((ox) => {
          addLODBox(g, 14, 17, 196, ox, 8.5, -14, matMonumentFacade);
          addMonumentGableRoof(g, 14.4, 5.2, 196, ox, 17, -14, matSlate, 'z');
          // Galerie d'arcades côté jardin
          for (let az = -96; az <= 68; az += 14) {
            addLODCyl(g, 0.48, 0.55, 6.5, 7, ox + (ox > 0 ? -7.6 : 7.6), 3.25, az, matParisWhite);
          }
        });
        addLODBox(g, 122, 17, 15, 0, 8.5, -106, matMonumentFacade);
        addMonumentGableRoof(g, 122, 5.2, 15.4, 0, 17, -106, matSlate, 'x');
        // Grand Bassin circulaire & jet d'eau au cœur du Jardin du Palais-Royal
        addLODCyl(g, 13.5, 14.2, 1.0, 20, 0, 0.5, -22, matParisWhite);
        addLODCyl(g, 12.2, 12.2, 0.5, 20, 0, 0.8, -22, matCanalWater);
        addLODCyl(g, 0.4, 1.6, 4.2, 10, 0, 3.0, -22, matGlassLOD);
        // Galerie d'Orléans & Cour d'Honneur au Sud (z = +54..+96)
        const courFloor = new THREE.Mesh(new THREE.BoxGeometry(98, 0.28, 56), matParkPath);
        courFloor.position.set(0, 0.18, 76);
        courFloor.receiveShadow = true;
        g.add(courFloor);
        addLODBox(g, 96, 18, 16, 0, 9, 106, matMonumentFacade);
        addMonumentGableRoof(g, 96, 5.5, 16.4, 0, 18, 106, matSlate, 'x');
        // Colonnes de Buren (Les Deux Plateaux) : cylindres tronqués à rayures alternées noir & blanc !
        for (let bx = -24; bx <= 24; bx += 8) {
          for (let bz = 58; bz <= 90; bz += 8) {
            const rings = 2 + ((Math.abs(bx + bz) * 3) % 4);
            for (let r = 0; r < rings; r++) {
              addLODCyl(g, 0.92, 0.92, 0.85, 8, bx, 0.72 + r * 0.85, bz, r % 2 === 0 ? matSlate : matParisWhite);
            }
          }
        }
        break;
      }

      case 'hotel-de-ville': {
        // Hôtel de Ville de Paris : grand parvis Ouest à 2 fontaines + palais néo-Renaissance à toits mansardés,
        // crêtes dorées, grand cadran d'horloge & campanile doré (48 m) !
        g.rotation.y = -0.35;
        const parvis = new THREE.Mesh(new THREE.BoxGeometry(156, 0.28, 120), matParkPath);
        parvis.position.set(-28, 0.14, 0);
        parvis.receiveShadow = true;
        g.add(parvis);
        // 2 Fontaines monumentales symétriques sur le Parvis de l'Hôtel de Ville
        [-26, 26].forEach((fz) => {
          addLODCyl(g, 7.2, 7.8, 1.0, 16, -72, 0.5, fz, matParisWhite);
          addLODCyl(g, 6.2, 6.2, 0.45, 16, -72, 0.85, fz, matCanalWater);
          addLODCyl(g, 0.9, 1.5, 3.8, 10, -72, 2.7, fz, matPatinaCopper);
          addLODCyl(g, 2.6, 1.0, 0.7, 12, -72, 3.9, fz, matPatinaCopper);
        });
        // Corps principal Ouest & Est + 2 ailes latérales fenestrées & hauts toits pentus à crêtes dorées
        addLODBox(g, 18, 22, 108, -22, 11, 0, matMonumentFacade);
        addMonumentGableRoof(g, 17, 9.5, 106, -22, 22, 0, matSlate, 'z');
        addLODBox(g, 0.8, 1.1, 104, -22, 31.8, 0, matGold);
        addLODBox(g, 18, 22, 108, 26, 11, 0, matMonumentFacade);
        addMonumentGableRoof(g, 17, 9.5, 106, 26, 22, 0, matSlate, 'z');
        addLODBox(g, 0.8, 1.1, 104, 26, 31.8, 0, matGold);
        [-45, 45].forEach((oz) => {
          addLODBox(g, 64, 21, 18, 2, 10.5, oz, matMonumentFacade);
          addMonumentGableRoof(g, 62, 8.8, 17, 2, 21, oz, matSlate, 'x');
          addLODBox(g, 60, 1.0, 0.8, 2, 30.0, oz, matGold);
        });
        // 4 pavillons d'angle saillants à hauts toits en pavillon & épis de faîtage dorés
        [[-23, -46], [-23, 46], [27, -46], [27, 46]].forEach(([px, pz]) => {
          addLODBox(g, 21.5, 25, 21.5, px, 12.5, pz, matMonumentFacade);
          addLODBox(g, 22.6, 1.6, 22.6, px, 25.0, pz, matParisWhite);
          const pRoof = new THREE.Mesh(new THREE.ConeGeometry(14.5, 13.5, 4), matSlate);
          pRoof.position.set(px, 32.0, pz);
          pRoof.rotation.y = Math.PI * 0.25;
          g.add(pRoof);
          addLODCyl(g, 0.25, 0.8, 3.6, 6, px, 40.0, pz, matGold);
        });
        // Pavillon central de l'Horloge (façade Ouest) + Cadran doré + Campanile néo-Renaissance à 2 étages (48 m)
        addLODBox(g, 23, 27, 24, -23, 13.5, 0, matParisWhite);
        const hRoof = new THREE.Mesh(new THREE.ConeGeometry(15.2, 13, 4), matSlate);
        hRoof.position.set(-23, 33.2, 0);
        hRoof.rotation.y = Math.PI * 0.25;
        g.add(hRoof);
        // Grand cadran d'horloge doré face au parvis (-X)
        const hdvClk = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.9, 16), matGold);
        hdvClk.rotation.z = Math.PI * 0.5;
        hdvClk.position.set(-34.7, 24.5, 0);
        g.add(hdvClk);
        // Campanile élancé à lanternon octogonal & flèche dorée
        addLODCyl(g, 3.0, 3.6, 7.5, 8, -23, 41.2, 0, matParisWhite);
        addLODCyl(g, 1.8, 2.4, 5.0, 8, -23, 46.8, 0, matGold);
        const campSpire = new THREE.Mesh(new THREE.ConeGeometry(1.7, 7.2, 8), matGold);
        campSpire.position.set(-23, 52.8, 0);
        g.add(campSpire);
        break;
      }

      case 'tour-saint-jacques': {
        // Tour Saint-Jacques : square arboré + clocher gothique flamboyant (54 m) à hautes baies vitrées gothiques,
        // contreforts étagés à pinacles & statue dorée de Saint-Jacques au sommet !
        const sqLawn = new THREE.Mesh(new THREE.BoxGeometry(64, 0.22, 64), matParkLawn);
        sqLawn.position.y = 0.11;
        sqLawn.receiveShadow = true;
        g.add(sqLawn);
        const sqPath = new THREE.Mesh(new THREE.BoxGeometry(28, 0.28, 28), matParkPath);
        sqPath.position.y = 0.16;
        sqPath.receiveShadow = true;
        g.add(sqPath);
        // Fût carré principal gothique + cordons de pierre horizontaux aux 3 niveaux
        addLODBox(g, 11.2, 52, 11.2, 0, 26, 0, matLimestone);
        [14, 28, 41, 51.5].forEach((cy) => {
          addLODBox(g, 12.6, 1.4, 12.6, 0, cy, 0, matParisWhite);
        });
        // Hautes lancettes gothiques vitrées lumineuses sur les 4 faces (2 registres superposés !)
        [21, 35.5].forEach((ly) => {
          addLODBox(g, 6.2, 10.5, 11.6, 0, ly, 0, matGothicStainedGlass);
          addLODBox(g, 11.6, 10.5, 6.2, 0, ly, 0, matGothicStainedGlass);
        });
        // 4 contreforts d'angle gothiques étagés + pinacles ciselés
        [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]].forEach(([bx, bz]) => {
          addLODBox(g, 2.8, 53.5, 2.8, bx, 26.75, bz, matParisWhite);
          addLODBox(g, 3.6, 18, 3.6, bx * 1.06, 9, bz * 1.06, matParisWhite);
          addLODCyl(g, 0.2, 1.25, 5.6, 6, bx, 56.3, bz, matParisWhite);
        });
        // Couronnement ajouré flamboyant + tourelle d'angle NO (58 m) & statue dorée de Saint-Jacques
        addLODBox(g, 12.8, 2.6, 12.8, 0, 53.2, 0, matParisWhite);
        addLODCyl(g, 1.7, 2.2, 9.5, 8, -4.5, 55.8, -4.5, matParisWhite);
        addLODCyl(g, 0.45, 0.65, 3.6, 8, -4.5, 62.2, -4.5, matGold);
        break;
      }

      case 'institut-de-france': {
        // Institut de France (Le Vau, Quai de Conti face au Pont des Arts) : demi-lune baroque fenestrée,
        // portique corinthien à fronton triangulaire & célèbre Coupole côtelée à lanternon doré (42 m) !
        g.rotation.y = -0.32;
        const forecourt = new THREE.Mesh(new THREE.BoxGeometry(102, 0.28, 48), matParkPath);
        forecourt.position.set(0, 0.14, 2);
        forecourt.receiveShadow = true;
        g.add(forecourt);
        // Corps central sous la Coupole + péristyle corinthien à 6 colonnes + fronton triangulaire face à la Seine (-Z)
        addLODBox(g, 34, 19, 28, 0, 9.5, 6, matMonumentFacade);
        for (let cx = -10; cx <= 10; cx += 4) {
          addLODCyl(g, 0.55, 0.65, 14, 8, cx, 7.5, -9, matParisWhite);
          addLODBox(g, 1.4, 0.7, 1.4, cx, 14.5, -9, matGold);
        }
        addLODBox(g, 26, 2.6, 5.5, 0, 15.8, -9, matParisWhite);
        addMonumentGableRoof(g, 26.5, 4.8, 5.0, 0, 17.1, -9, matParisWhite, 'z');
        // Ailes latérales incurvées en quart-de-cercle & 2 pavillons d'angle à toits pentus d'ardoise
        [-34, 34].forEach((sx) => {
          const wingG = new THREE.Group();
          wingG.position.set(sx * 0.88, 0, -4);
          wingG.rotation.y = sx > 0 ? -0.32 : 0.32;
          addLODBox(wingG, 36, 16.5, 15, 0, 8.25, 0, matMonumentFacade);
          addMonumentGableRoof(wingG, 36, 4.8, 15.4, 0, 16.5, 0, matSlate, 'x');
          g.add(wingG);
          addLODBox(g, 20, 19, 20, sx * 1.28, 9.5, -14, matMonumentFacade);
          const pCap = new THREE.Mesh(new THREE.ConeGeometry(13.8, 8.5, 4), matSlate);
          pCap.position.set(sx * 1.28, 23.2, -14);
          pCap.rotation.y = Math.PI * 0.25;
          g.add(pCap);
          addLODCyl(g, 0.2, 0.6, 2.4, 6, sx * 1.28, 28.4, -14, matGold);
        });
        // Tambour à pilastres + Coupole baroque côtelée en ardoise + lanternon doré (42 m)
        addLODCyl(g, 11.5, 12.2, 10, 16, 0, 24, 6, matParisWhite);
        const instDome = new THREE.Mesh(new THREE.SphereGeometry(11.4, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matSlate);
        instDome.scale.set(1, 1.22, 1);
        instDome.position.set(0, 28.5, 6);
        g.add(instDome);
        // 12 côtes sculptées sur la Coupole de l'Académie française
        for (let r = 0; r < 6; r++) {
          const rib = new THREE.Mesh(new THREE.TorusGeometry(11.55, 0.28, 5, 22, Math.PI), matParisWhite);
          rib.scale.set(1, 1.22, 1);
          rib.position.set(0, 28.5, 6);
          rib.rotation.y = (r / 6) * Math.PI;
          g.add(rib);
        }
        addLODCyl(g, 1.6, 2.2, 4.8, 10, 0, 44.2, 6, matParisWhite);
        addLODCyl(g, 0.35, 1.4, 4.5, 10, 0, 48.2, 6, matGold);
        break;
      }

      case 'palais-bourbon': {
        // Palais Bourbon (Assemblée nationale) : grand escalier cérémoniel, 4 statues assises,
        // péristyle à 12 colonnes corinthiennes & fronton sculpté face au Pont de la Concorde !
        g.rotation.y = 0.22;
        const pbCourt = new THREE.Mesh(new THREE.BoxGeometry(108, 0.28, 96), matParkPath);
        pbCourt.position.y = 0.14;
        pbCourt.receiveShadow = true;
        g.add(pbCourt);
        // Palais principal fenestré + toits ardoise + rotonde arrière de l'Hémicycle
        addLODBox(g, 82, 18.5, 62, 0, 9.25, 10, matMonumentFacade);
        addMonumentGableRoof(g, 80, 6.2, 56, 0, 18.5, 10, matSlate, 'x');
        addLODCyl(g, 18, 18.5, 16, 18, 0, 8, 34, matMonumentFacade);
        // Haut podium & grand escalier cérémoniel de 6 volées face Nord (-Z vers Concorde)
        addLODBox(g, 48, 4.5, 16, 0, 2.25, -24, matBridgeStone);
        for (let st = 0; st < 6; st++) {
          addLODBox(g, 42, 0.75, 2.2, 0, 0.4 + st * 0.72, -41.5 + st * 1.9, matParisWhite);
        }
        // 4 Statues allégoriques assises sur piédestaux (Sully, Colbert, L'Hospital, d'Aguesseau)
        [-24, -14, 14, 24].forEach((sx) => {
          addLODBox(g, 2.6, 3.6, 2.6, sx, 1.8, -38.5, matParisWhite);
          addLODCyl(g, 0.75, 1.05, 2.6, 8, sx, 4.9, -38.5, matParisWhite);
        });
        // Colonnade corinthienne de 12 colonnes à chapiteaux dorés + grand fronton triangulaire
        for (let cx = -21; cx <= 21; cx += 3.81) {
          addLODCyl(g, 0.6, 0.72, 15.5, 8, cx, 12.2, -29, matParisWhite);
          addLODBox(g, 1.5, 0.85, 1.5, cx, 19.9, -29, matGold);
        }
        addLODBox(g, 48, 3.0, 12, 0, 21.2, -24, matParisWhite);
        addMonumentGableRoof(g, 48.6, 6.6, 12.2, 0, 22.7, -24, matParisWhite, 'z');
        break;
      }

      case 'arc-carrousel': {
        // Arc de Triomphe du Carrousel (Percier & Fontaine, 1808) : 3 arches, 8 colonnes corinthiennes
        // en marbre rose saillantes à chapiteaux dorés & Quadrige doré à 4 chevaux !
        g.rotation.y = -0.43 + Math.PI * 0.5;
        const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 18), matParkPath);
        cPlinth.position.y = 0.12;
        g.add(cPlinth);
        // 4 piles formant 3 arches + entablement & attique
        [-7.5, -2.8, 2.8, 7.5].forEach((px, pi) => {
          addLODBox(g, pi === 0 || pi === 3 ? 3.2 : 2.6, 11.2, 6.8, px, 5.6, 0, matLimestone);
          // 8 colonnes corinthiennes détachées en marbre rose (faces Est & Ouest) à chapiteaux & bases dorés
          [-4.0, 4.0].forEach((cz) => {
            addLODBox(g, 1.4, 1.8, 1.4, px, 0.9, cz, matParisWhite);
            addLODCyl(g, 0.42, 0.48, 8.2, 8, px, 5.9, cz, matParisBrick);
            addLODBox(g, 1.25, 0.8, 1.25, px, 10.3, cz, matGold);
          });
        });
        addLODBox(g, 20.4, 1.2, 9.2, 0, 11.5, 0, matParisWhite);
        addLODBox(g, 19.5, 2.8, 7.2, 0, 13.4, 0, matLimestone);
        addLODBox(g, 12.8, 2.2, 5.8, 0, 15.8, 0, matParisWhite);
        // Quadrige doré de la Paix sculpté (char + 4 chevaux de bronze doré + Victoire ailée)
        addLODBox(g, 3.6, 1.8, 2.6, 0, 17.8, -0.8, matGold);
        [-1.8, -0.6, 0.6, 1.8].forEach((hx) => {
          addLODBox(g, 0.65, 1.6, 2.4, hx, 18.0, 1.3, matGold);
          addLODCyl(g, 0.22, 0.32, 1.2, 6, hx, 19.2, 2.2, matGold);
        });
        addLODCyl(g, 0.35, 0.55, 2.4, 8, 0, 19.8, -0.6, matGold);
        break;
      }

      case 'moulin-rouge': {
        // Modélisé en haute fidélité avec ailes tournantes & enseigne néon lumineuse (section 6C ci-dessous)
        break;
      }

      case 'grande-mosquee': {
        // Grande Mosquée de Paris (1926) : enceinte blanche hispano-mauresque, toits pentus vert émeraude,
        // patio à fontaine turquoise & Minaret carré ciselé de 33 m à jamour doré !
        g.rotation.y = -0.18;
        const gmCourt = new THREE.Mesh(new THREE.BoxGeometry(72, 0.3, 72), matParkLawn);
        gmCourt.position.y = 0.15;
        g.add(gmCourt);
        // Patio central dallé & fontaine octogonale turquoise
        const gmPatio = new THREE.Mesh(new THREE.BoxGeometry(34, 0.36, 34), matParkPath);
        gmPatio.position.y = 0.18;
        g.add(gmPatio);
        addLODCyl(g, 5.2, 5.6, 1.0, 8, 0, 0.55, 0, matParisWhite);
        addLODCyl(g, 4.3, 4.3, 0.45, 8, 0, 0.88, 0, matCanalWater);
        // Quadrilatère blanc à galeries & toits pentus en tuiles vert émeraude
        [[-30, 0, 12, 68, 'z'], [30, 0, 12, 68, 'z'], [0, -30, 68, 12, 'x'], [0, 30, 68, 12, 'x']].forEach(([ox, oz, w, d, axis]) => {
          addLODBox(g, w, 10.5, d, ox, 5.25, oz, matParisWhite);
          addMonumentGableRoof(g, w + 1.0, 3.8, d + 1.0, ox, 10.5, oz, matPatinaCopper, axis);
        });
        // Coupole verte de la salle de prière + Minaret carré hispano-mauresque (33 m) avec frise verte, balcon & jamour doré
        const gmDome = new THREE.Mesh(new THREE.SphereGeometry(7.6, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
        gmDome.position.set(0, 12.5, -24);
        g.add(gmDome);
        addLODCyl(g, 0.15, 0.55, 2.2, 8, 0, 21.2, -24, matGold);
        addLODBox(g, 6.4, 27, 6.4, 26, 13.5, 24, matParisWhite);
        addLODBox(g, 6.8, 2.4, 6.8, 26, 22.5, 24, matPatinaCopper);
        addLODBox(g, 7.6, 1.5, 7.6, 26, 27.2, 24, matParisWhite);
        addLODBox(g, 4.2, 5.2, 4.2, 26, 30.4, 24, matParisWhite);
        const minCap = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.8, 4), matPatinaCopper);
        minCap.position.set(26, 34.4, 24);
        minCap.rotation.y = Math.PI * 0.25;
        g.add(minCap);
        // Jamour doré à 3 boules au sommet du minaret
        [36.4, 37.5, 38.4].forEach((jy, ji) => {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.62 - ji * 0.14, 8, 6), matGold);
          orb.position.set(26, jy, 24);
          g.add(orb);
        });
        break;
      }

      case 'palais-elysee': {
        // Palais de l'Élysée : Cour d'Honneur semi-circulaire, hôtel classique fenestré à toits d'ardoise,
        // avant-corps central à fronton sur le grand jardin & porche monumental Rue du Faubourg-Saint-Honoré !
        g.rotation.y = -0.26;
        const elGarden = new THREE.Mesh(new THREE.BoxGeometry(92, 0.25, 118), matParkLawn);
        elGarden.position.set(0, 0.12, 28);
        elGarden.receiveShadow = true;
        g.add(elGarden);
        const elCourt = new THREE.Mesh(new THREE.BoxGeometry(68, 0.28, 46), matParkPath);
        elCourt.position.set(0, 0.16, -34);
        elCourt.receiveShadow = true;
        g.add(elCourt);
        // Corps principal classique fenestré + avant-corps central à fronton & toits pentus d'ardoise
        addLODBox(g, 64, 17, 22, 0, 8.5, -4, matMonumentFacade);
        addMonumentGableRoof(g, 63, 5.4, 21.5, 0, 17, -4, matSlate, 'x');
        addLODBox(g, 20, 19, 26, 0, 9.5, -4, matParisWhite);
        addMonumentGableRoof(g, 20.5, 4.2, 26.4, 0, 19, -4, matParisWhite, 'z');
        // Ailes latérales encadrant la cour d'honneur
        [-28, 28].forEach((ox) => {
          addLODBox(g, 14, 14, 44, ox, 7, -30, matMonumentFacade);
          addMonumentGableRoof(g, 14, 4.0, 43.5, ox, 14, -30, matSlate, 'z');
        });
        // Porche d'entrée monumental sur la Rue du Faubourg-Saint-Honoré (Nord) avec arche centrale
        addLODBox(g, 22, 8.5, 4.5, -16, 4.25, -55, matParisWhite);
        addLODBox(g, 22, 8.5, 4.5, 16, 4.25, -55, matParisWhite);
        addLODBox(g, 16, 4.2, 5.2, 0, 9.2, -55, matParisWhite);
        addMonumentGableRoof(g, 16.5, 3.0, 5.2, 0, 11.3, -55, matParisWhite, 'z');
        break;
      }

      // ======================================================================
      // ÉTAPE 2 : 13 NOUVELLES SILHOUETTES 3D RECONNAISSABLES + 4 ENRICHISSEMENTS
      // ======================================================================
      case 'tuileries-orangerie': {
        // Modélisé en haute fidélité dans buildConcordeAndTuileries() (Grand Bassin Octogonal & Rond, parterres Le Nôtre, Orangerie, Jeu de Paume, ~280 arbres & 24 lanternes)
        break;
      }

      case 'place-nation': {
        // Le Triomphe de la République (Jules Dalou, 1899) au centre de la place + 2 Colonnes & Pavillons Ledoux de la Barrière du Trône !
        // Bassin circulaire & groupe statuaire central (char tiré par 2 lions + Marianne brandissant le flambeau)
        addLODCyl(g, 18.5, 19.5, 1.1, 24, 0, 0.55, 0, matParisWhite);
        addLODCyl(g, 17.2, 17.2, 0.45, 24, 0, 0.92, 0, matCanalWater);
        addLODBox(g, 11.5, 3.8, 8.2, 0, 2.6, 0, matLimestone);
        addLODBox(g, 8.6, 2.8, 5.6, 0, 5.6, 0, matParisWhite);
        // Char de bronze + 2 lions sculptés à l'avant + Marianne debout sur le globe
        addLODBox(g, 5.0, 2.4, 3.4, -0.8, 8.1, 0, matPatinaCopper);
        [-1.3, 1.3].forEach((lz) => {
          addLODBox(g, 2.8, 1.6, 1.0, 3.2, 7.8, lz, matPatinaCopper);
          addLODCyl(g, 0.65, 0.72, 1.2, 8, 4.4, 8.5, lz, matPatinaCopper);
        });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(1.45, 12, 8), matPatinaCopper);
        globe.position.set(-0.6, 10.2, 0);
        g.add(globe);
        addLODCyl(g, 0.55, 0.85, 3.8, 10, -0.6, 13.0, 0, matPatinaCopper);
        addLODCyl(g, 0.25, 0.45, 1.4, 8, -0.3, 15.6, 0, matGold);
        // Les 2 Colonnes monumentales de la Barrière du Trône (Ledoux, 28 m — Saint Louis au Nord, Philippe Auguste au Sud)
        // Posées exactement sur l'emprise OSM des 2 guérites carrées qui encadrent les deux voies de l'Avenue du Trône !
        [
          { ox: 197.8, oz: 6.8 },
          { ox: 192.3, oz: 47.0 },
        ].forEach(({ ox, oz }) => {
          const colGrp = new THREE.Group();
          colGrp.position.set(ox, 0, oz);
          colGrp.rotation.y = -0.135;
          // Guérite-piédestal néoclassique carrée de Ledoux (~10,8 m)
          addLODBox(colGrp, 10.8, 8.6, 10.8, 0, 4.3, 0, matMonumentFacade);
          addLODBox(colGrp, 11.6, 1.2, 11.6, 0, 9.0, 0, matParisWhite);
          // Haute colonne dorique (20 m) + tailloir + statue royale en bronze patiné
          addLODCyl(colGrp, 2.0, 2.4, 20.0, 14, 0, 19.6, 0, matParisWhite);
          addLODBox(colGrp, 5.4, 1.3, 5.4, 0, 30.1, 0, matParisWhite);
          addLODCyl(colGrp, 0.75, 1.1, 4.3, 10, 0, 32.8, 0, matPatinaCopper);
          g.add(colGrp);
        });
        break;
      }

      case 'jardin-des-plantes': {
        // ====================================================================
        // LE JARDIN DES PLANTES & MUSÉUM NATIONAL D'HISTOIRE NATURELLE
        // - Grande Perspective rectangulaire à la française (palette olive/sauge
        //   harmonisée, parterres fleuris doux, haies taillées, 2 bassins pierre)
        // - Grande Galerie de l'Évolution (Beaux-Arts, fronton, verrière 1889)
        // - Les Grandes Serres (serre voûtée XIXe + serre Art déco à gradins)
        // - Le Labyrinthe boisé en spirale & la Gloriette de Buffon
        // - ~185 platanes & arbres (InstancedMesh) + 20 lampadaires (InstancedMesh)
        // ====================================================================
        g.rotation.y = 0.36;

        const jdpStatic = new THREE.Group();
        jdpStatic.name = 'JardinDesPlantesStatic';

        const matJdpLawn = new THREE.MeshStandardMaterial({ color: 0x4d6838, roughness: 0.90, metalness: 0.02 });
        const matJdpLawnLight = new THREE.MeshStandardMaterial({ color: 0x5a7342, roughness: 0.88, metalness: 0.02 });
        const matJdpHedge = new THREE.MeshStandardMaterial({ color: 0x3b522c, roughness: 0.90, metalness: 0.02 });
        const matJdpGravel = new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.92, metalness: 0.02 });
        const matJdpWater = new THREE.MeshStandardMaterial({ color: 0x274b63, roughness: 0.17, metalness: 0.26 });
        const matJdpLimestone = new THREE.MeshStandardMaterial({ color: 0xe2d8c5, roughness: 0.82, metalness: 0.04 });
        const matJdpSlate = new THREE.MeshStandardMaterial({ color: 0x3f4a54, roughness: 0.62, metalness: 0.26 });
        const matJdpIron = new THREE.MeshStandardMaterial({ color: 0x2b4036, roughness: 0.50, metalness: 0.44 });
        const matJdpGlass = new THREE.MeshStandardMaterial({
          color: 0x9ab8c8,
          roughness: 0.16,
          metalness: 0.42,
          transparent: true,
          opacity: 0.46,
          depthWrite: false,
        });
        const matJdpWindowDark = new THREE.MeshStandardMaterial({ color: 0x2a3b4a, roughness: 0.24, metalness: 0.45 });
        const matJdpTropical = new THREE.MeshStandardMaterial({ color: 0x3d5c32, roughness: 0.88, metalness: 0.02 });
        // Bandes florales botaniques douces & harmonisées (rose poudré, lavande, crème, ocre)
        const matFlowerRose = new THREE.MeshStandardMaterial({ color: 0xb37880, roughness: 0.90 });
        const matFlowerLav = new THREE.MeshStandardMaterial({ color: 0x8980a3, roughness: 0.90 });
        const matFlowerCream = new THREE.MeshStandardMaterial({ color: 0xdfd5be, roughness: 0.90 });
        const matFlowerOchre = new THREE.MeshStandardMaterial({ color: 0xc29f64, roughness: 0.90 });

        matJdpWarmGlow = new THREE.MeshStandardMaterial({
          color: 0xffeec9,
          emissive: new THREE.Color(0xffb44c),
          emissiveIntensity: 0.18,
          roughness: 0.30,
          metalness: 0.08,
        });

        function addJPart(geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0, sx = 1, sy = 1, sz = 1) {
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(x, y, z);
          if (rx0 || ry0 || rz0) mesh.rotation.set(rx0, ry0, rz0);
          if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          jdpStatic.add(mesh);
          return mesh;
        }

        // ---- 1. GRANDE PERSPECTIVE À LA FRANÇAISE (rectangulaire, allées sablées, parterres & 2 bassins) ----
        const jdpBase = new THREE.Mesh(new THREE.BoxGeometry(326, 0.24, 214), matJdpLawn);
        jdpBase.position.set(6, 0.12, 0);
        jdpBase.receiveShadow = true;
        jdpStatic.add(jdpBase);

        // Grande allée centrale sablée + 2 allées latérales parallèles + 4 allées transversales
        const addGravelPath = (w, d, x, z) => {
          const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.20, d), matJdpGravel);
          p.position.set(x, 0.24, z);
          p.receiveShadow = true;
          jdpStatic.add(p);
        };
        addGravelPath(268, 16, 22, 0);        // Allée centrale de la Grande Perspective
        addGravelPath(264, 8.5, 22, -44);     // Allée Nord (Platanes & Grandes Serres)
        addGravelPath(264, 8.5, 22, 44);      // Allée Sud (Platanes & École de Botanique)
        addGravelPath(12, 186, -98, 0);       // Parvis Est de la Grande Galerie de l'Évolution
        addGravelPath(8, 102, -20, 0);        // Allée transversale Ouest
        addGravelPath(8, 102, 56, 0);         // Allée transversale Est
        addGravelPath(10, 186, 148, 0);       // Esplanade Place Valhubert (Est)

        // 6 parterres fleuris symétriques encadrés de haies de buis taillées
        const flowerMats = [matFlowerRose, matFlowerLav, matFlowerCream, matFlowerOchre];
        const bedXs = [-59, 18, 96];
        for (let bi = 0; bi < bedXs.length; bi++) {
          const bx = bedXs[bi];
          for (const side of [-1, 1]) {
            const bz = side * 22;
            const bw = 62;
            const bd = 24;
            // Pelouse sauge intérieure du parterre
            const bedLawn = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.22, bd), matJdpLawnLight);
            bedLawn.position.set(bx, 0.25, bz);
            bedLawn.receiveShadow = true;
            jdpStatic.add(bedLawn);
            // Bordure basse en buis taillé sur les 4 côtés
            addJPart(new THREE.BoxGeometry(bw + 0.8, 0.62, 0.75), matJdpHedge, bx, 0.52, bz - bd * 0.5);
            addJPart(new THREE.BoxGeometry(bw + 0.8, 0.62, 0.75), matJdpHedge, bx, 0.52, bz + bd * 0.5);
            addJPart(new THREE.BoxGeometry(0.75, 0.62, bd), matJdpHedge, bx - bw * 0.5, 0.52, bz);
            addJPart(new THREE.BoxGeometry(0.75, 0.62, bd), matJdpHedge, bx + bw * 0.5, 0.52, bz);
            // Bandes florales botaniques subtiles (3 rubans parallèles par parterre)
            for (let fi = -1; fi <= 1; fi++) {
              const fMat = flowerMats[(bi + Math.abs(fi) + (side > 0 ? 1 : 0)) % flowerMats.length];
              const strip = new THREE.Mesh(new THREE.BoxGeometry(bw - 8, 0.28, 3.4), fMat);
              strip.position.set(bx, 0.34, bz + fi * 6.4);
              strip.receiveShadow = true;
              jdpStatic.add(strip);
            }
          }
        }

        // 2 bassins d'eau ornementaux en pierre sur l'axe central de la Grande Perspective
        [-20, 56].forEach((bx) => {
          addJPart(new THREE.CylinderGeometry(8.8, 9.2, 0.55, 24), matJdpLimestone, bx, 0.42, 0);
          const waterDisk = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 7.9, 0.42, 24), matJdpWater);
          waterDisk.position.set(bx, 0.56, 0);
          waterDisk.receiveShadow = true;
          jdpStatic.add(waterDisk);
          // Vasque centrale sculptée en pierre
          addJPart(new THREE.CylinderGeometry(1.1, 1.6, 1.5, 10), matJdpLimestone, bx, 1.15, 0);
          addJPart(new THREE.CylinderGeometry(2.3, 0.9, 0.65, 12), matJdpLimestone, bx, 2.05, 0);
        });

        // ---- 2. GRANDE GALERIE DE L'ÉVOLUTION (extrémité Ouest, x = -132, face à l'Est) ----
        const ggX = -132;
        // Grand corps Beaux-Arts en pierre calcaire + perron d'entrée
        addJPart(new THREE.BoxGeometry(36, 21.5, 94), matJdpLimestone, ggX, 10.9, 0);
        addJPart(new THREE.BoxGeometry(6.5, 1.1, 24), matJdpLimestone, ggX + 20.5, 0.6, 0);
        // Avant-corps central monumental avec fronton triangulaire & 6 pilastres
        addJPart(new THREE.BoxGeometry(39.5, 24.0, 26), matJdpLimestone, ggX + 1.0, 12.1, 0);
        for (const pz of [-10.5, -6.3, -2.1, 2.1, 6.3, 10.5]) {
          addJPart(new THREE.CylinderGeometry(0.48, 0.56, 15.5, 8), matJdpLimestone, ggX + 21.0, 12.8, pz);
        }
        // Fronton triangulaire classique au-dessus de l'avant-corps
        addMonumentGableRoof(jdpStatic, 39.8, 6.4, 26.5, ggX + 1.0, 24.1, 0, matJdpSlate, 'x');
        // Rythme de grandes baies vitrées cintrées sur la façade Est + lueur intérieure nocturne
        for (let wz = -41; wz <= 41.1; wz += 8.2) {
          if (Math.abs(wz) < 12) continue;
          addJPart(new THREE.BoxGeometry(0.6, 11.5, 3.8), matJdpWindowDark, ggX + 18.1, 12.2, wz);
          addJPart(new THREE.BoxGeometry(0.35, 10.6, 3.0), matJdpWarmGlow, ggX + 18.25, 12.2, wz);
        }
        // Grandes baies de l'avant-corps central
        for (const wz of [-8.2, 0, 8.2]) {
          addJPart(new THREE.BoxGeometry(0.6, 12.5, 4.4), matJdpWarmGlow, ggX + 20.85, 12.6, wz);
        }
        // Toiture mansardée en ardoise + grande nef verrière 1889 (lueur dorée nocturne)
        addJPart(new THREE.BoxGeometry(34.5, 3.6, 92), matJdpSlate, ggX, 23.3, 0);
        const naveCore = new THREE.Mesh(createArchVaultGeo(11.5, 78, 12), matJdpWarmGlow);
        naveCore.position.set(ggX, 21.8, 0);
        jdpStatic.add(naveCore);
        const naveGlass = new THREE.Mesh(createArchVaultGeo(13.2, 82, 14), matJdpGlass);
        naveGlass.position.set(ggX, 21.8, 0);
        jdpStatic.add(naveGlass);

        // ---- 3. LES GRANDES SERRES (flanc Nord-Ouest, z = -76) ----
        // 3A. Grande Serre voûtée XIXe (Rohault de Fleury) : x = -54, z = -76
        const s1X = -54;
        const s1Z = -76;
        addJPart(new THREE.BoxGeometry(38, 2.2, 18), matJdpLimestone, s1X, 1.2, s1Z);
        addJPart(new THREE.BoxGeometry(34, 8.2, 14), matJdpWarmGlow, s1X, 6.2, s1Z);
        // Silhouettes de végétation tropicale visibles à l'intérieur
        for (const tx of [-11, -3, 5, 12]) {
          addJPart(new THREE.DodecahedronGeometry(3.2, 1), matJdpTropical, s1X + tx, 6.4, s1Z, 0, tx, 0, 1.0, 1.35, 0.9);
        }
        addJPart(new THREE.BoxGeometry(37.2, 7.6, 17.2), matJdpGlass, s1X, 6.1, s1Z);
        const s1Vault = new THREE.Mesh(createArchVaultGeo(8.6, 37.2, 12), matJdpGlass);
        s1Vault.rotation.y = Math.PI * 0.5;
        s1Vault.position.set(s1X, 9.8, s1Z);
        jdpStatic.add(s1Vault);
        // Nervures en fer forgé vert sombre
        for (let rx = -18; rx <= 18.1; rx += 6) {
          addJPart(new THREE.BoxGeometry(0.45, 10.2, 17.8), matJdpIron, s1X + rx, 6.8, s1Z);
        }

        // 3B. Grande Serre Art déco à gradins (René Berger, 1937) : x = -10, z = -76
        const s2X = -10;
        const s2Z = -76;
        addJPart(new THREE.BoxGeometry(36, 2.2, 20), matJdpLimestone, s2X, 1.2, s2Z);
        // 3 gradins vitrés Art déco + cœur lumineux + végétation tropicale intérieure
        addJPart(new THREE.BoxGeometry(31, 9.5, 15.5), matJdpWarmGlow, s2X, 7.0, s2Z);
        for (const tx of [-9, 0, 9]) {
          addJPart(new THREE.DodecahedronGeometry(3.6, 1), matJdpTropical, s2X + tx, 8.2, s2Z, 0, tx, 0, 1.0, 1.45, 0.95);
        }
        addJPart(new THREE.BoxGeometry(35.0, 9.0, 19.2), matJdpGlass, s2X, 6.8, s2Z);
        addJPart(new THREE.BoxGeometry(27.0, 4.2, 14.5), matJdpGlass, s2X, 13.4, s2Z);
        addJPart(new THREE.BoxGeometry(18.0, 3.0, 9.6), matJdpGlass, s2X, 17.0, s2Z);
        // Cadres & meneaux verticaux Art déco en fer vert sombre
        addJPart(new THREE.BoxGeometry(35.6, 0.45, 19.8), matJdpIron, s2X, 11.4, s2Z);
        addJPart(new THREE.BoxGeometry(27.6, 0.45, 15.0), matJdpIron, s2X, 15.5, s2Z);
        addJPart(new THREE.BoxGeometry(18.6, 0.45, 10.0), matJdpIron, s2X, 18.6, s2Z);
        for (let rx = -16; rx <= 16.1; rx += 6.4) {
          addJPart(new THREE.BoxGeometry(0.42, 9.6, 19.6), matJdpIron, s2X + rx, 6.9, s2Z);
        }

        // ---- 4. LE LABYRINTHE BOISÉ EN SPIRALE & LA GLORIETTE DE BUFFON (x = -96, z = -76) ----
        const labX = -96;
        const labZ = -76;
        // Colline verdoyante en 3 gradins doux + chemin sablé en spirale gravissant la butte
        addJPart(new THREE.CylinderGeometry(20, 26, 4.4, 18), matJdpLawn, labX, 2.3, labZ);
        addJPart(new THREE.CylinderGeometry(13.5, 19.5, 4.4, 16), matJdpLawnLight, labX, 6.5, labZ);
        addJPart(new THREE.CylinderGeometry(8.5, 13.0, 3.8, 16), matJdpLawn, labX, 10.4, labZ);
        const spiralPts = [];
        for (let s = 0; s <= 24; s++) {
          const u = s / 24;
          const ang = u * Math.PI * 3.4;
          const rad = THREE.MathUtils.lerp(24.5, 7.6, u);
          spiralPts.push(new THREE.Vector3(labX + Math.cos(ang) * rad, 0.5 + u * 11.9, labZ + Math.sin(ang) * rad));
        }
        const spiralGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiralPts), 32, 0.95, 5, false);
        addJPart(spiralGeo, matJdpGravel, 0, 0, 0);

        // Gloriette de Buffon (kiosque circulaire en fer forgé, 1788) au sommet de la colline (y = 12,4 m)
        const gloY = 12.4;
        addJPart(new THREE.CylinderGeometry(5.2, 5.8, 0.85, 14), matJdpLimestone, labX, gloY + 0.42, labZ);
        addJPart(new THREE.CylinderGeometry(1.1, 1.1, 3.2, 10), matJdpWarmGlow, labX, gloY + 2.6, labZ);
        for (let ci = 0; ci < 8; ci++) {
          const ca = (ci / 8) * Math.PI * 2;
          addJPart(new THREE.CylinderGeometry(0.14, 0.16, 4.6, 6), matJdpIron, labX + Math.cos(ca) * 4.4, gloY + 3.1, labZ + Math.sin(ca) * 4.4);
        }
        addJPart(new THREE.TorusGeometry(4.4, 0.22, 6, 18), matJdpIron, labX, gloY + 5.4, labZ, Math.PI * 0.5, 0, 0);
        addJPart(new THREE.SphereGeometry(4.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), matJdpIron, labX, gloY + 5.5, labZ);
        addJPart(new THREE.CylinderGeometry(0.12, 0.35, 1.6, 6), matGold, labX, gloY + 10.5, labZ);

        // Fusion statique par matériau
        mergeStaticGroupByMaterial(jdpStatic);
        g.add(jdpStatic);

        // ---- 5. ~185 PLATANES & ARBRES (2 InstancedMesh) + 20 LAMPADAIRES (2 InstancedMesh) ----
        const jdpTrees = [];
        // Doubles allées formelles de platanes encadrant la Grande Perspective (Nord & Sud)
        for (let tx = -86; tx <= 138; tx += 12.5) {
          if (Math.abs(tx + 20) < 6 || Math.abs(tx - 56) < 6) continue;
          jdpTrees.push({ x: tx, y: 0.22, z: -38.5, s: 0.96, ci: Math.abs(Math.round(tx)) % 4 });
          jdpTrees.push({ x: tx, y: 0.22, z: -50.0, s: 0.94, ci: (Math.abs(Math.round(tx)) + 1) % 4 });
          jdpTrees.push({ x: tx, y: 0.22, z: 38.5, s: 0.96, ci: (Math.abs(Math.round(tx)) + 2) % 4 });
          jdpTrees.push({ x: tx, y: 0.22, z: 50.0, s: 0.94, ci: (Math.abs(Math.round(tx)) + 3) % 4 });
        }
        // Couronne boisée sur les pentes du Labyrinthe
        for (let k = 0; k < 18; k++) {
          const a = (k / 18) * Math.PI * 2;
          const r = 14 + (k % 3) * 4.5;
          const ty = r > 18 ? 3.8 : 7.5;
          jdpTrees.push({ x: labX + Math.cos(a) * r, y: ty, z: labZ + Math.sin(a) * r, s: 0.72 + (k % 3) * 0.12, ci: k % 5 });
        }
        // Bosquets périphériques (côté Ménagerie Nord-Est & École de Botanique Sud)
        let jSeed = 1635;
        const jRand = () => {
          jSeed = (jSeed * 1664525 + 1013904223) >>> 0;
          return jSeed / 4294967296;
        };
        let jTries = 0;
        while (jdpTrees.length < 186 && jTries < 1200) {
          jTries++;
          const tx = -92 + jRand() * 246;
          const tz = (jRand() < 0.5 ? -1 : 1) * (58 + jRand() * 42);
          // Garde les Grandes Serres et le Labyrinthe dégagés
          if (tz < -52 && tx > -126 && tx < 16) continue;
          if (Math.abs(tx - 148) < 9) continue;
          jdpTrees.push({ x: tx, y: 0.22, z: tz, s: 0.78 + jRand() * 0.58, ci: Math.floor(jRand() * 5) });
        }

        const jTrunkGeo = new THREE.CylinderGeometry(0.22, 0.36, 3.8, 6);
        jTrunkGeo.translate(0, 1.9, 0);
        const jCrownGeo = new THREE.DodecahedronGeometry(3.1, 1);
        jCrownGeo.scale(1.0, 1.12, 1.0);
        jCrownGeo.translate(0, 5.9, 0);
        const matJTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, metalness: 0.02 });
        const matJCrown = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
        const jTreePal = [
          new THREE.Color(0x465e35),
          new THREE.Color(0x536b3d),
          new THREE.Color(0x3c522f),
          new THREE.Color(0x637645),
          new THREE.Color(0x5a693b),
        ];

        const jtCount = jdpTrees.length;
        const jtTrunks = new THREE.InstancedMesh(jTrunkGeo, matJTrunk, jtCount);
        jtTrunks.castShadow = true;
        jtTrunks.receiveShadow = true;
        const jtCrowns = new THREE.InstancedMesh(jCrownGeo, matJCrown, jtCount);
        jtCrowns.castShadow = true;
        jtCrowns.receiveShadow = true;

        const jDummy = new THREE.Object3D();
        for (let i = 0; i < jtCount; i++) {
          const t = jdpTrees[i];
          jDummy.position.set(t.x, t.y, t.z);
          jDummy.rotation.set(0, i * 1.13, 0);
          jDummy.scale.set(t.s, t.s * (0.94 + (i % 3) * 0.06), t.s);
          jDummy.updateMatrix();
          jtTrunks.setMatrixAt(i, jDummy.matrix);
          jtCrowns.setMatrixAt(i, jDummy.matrix);
          jtCrowns.setColorAt(i, jTreePal[t.ci % jTreePal.length]);
        }
        jtTrunks.instanceMatrix.needsUpdate = true;
        jtCrowns.instanceMatrix.needsUpdate = true;
        if (jtCrowns.instanceColor) jtCrowns.instanceColor.needsUpdate = true;
        g.add(jtTrunks, jtCrowns);

        // 20 lampadaires parisiens le long de la Grande Perspective & des bassins
        const jdpLanterns = [];
        for (let lx = -90; lx <= 135; lx += 25) {
          jdpLanterns.push({ x: lx, z: -9.2 });
          jdpLanterns.push({ x: lx, z: 9.2 });
        }
        const jlPostGeo = new THREE.CylinderGeometry(0.08, 0.16, 4.0, 6);
        jlPostGeo.translate(0, 2.0, 0);
        const jlGlobeGeo = new THREE.SphereGeometry(0.30, 8, 6);
        jlGlobeGeo.translate(0, 4.25, 0);
        matJdpLanternGlobe = new THREE.MeshStandardMaterial({
          color: 0xfff5dc,
          emissive: new THREE.Color(0xffb44c),
          emissiveIntensity: 0.20,
          roughness: 0.25,
          metalness: 0.04,
        });

        const jlCount = jdpLanterns.length;
        const jlPosts = new THREE.InstancedMesh(jlPostGeo, matJdpIron, jlCount);
        const jlGlobes = new THREE.InstancedMesh(jlGlobeGeo, matJdpLanternGlobe, jlCount);
        for (let i = 0; i < jlCount; i++) {
          jDummy.position.set(jdpLanterns[i].x, 0.28, jdpLanterns[i].z);
          jDummy.rotation.set(0, 0, 0);
          jDummy.scale.set(1, 1, 1);
          jDummy.updateMatrix();
          jlPosts.setMatrixAt(i, jDummy.matrix);
          jlGlobes.setMatrixAt(i, jDummy.matrix);
        }
        jlPosts.instanceMatrix.needsUpdate = true;
        jlGlobes.instanceMatrix.needsUpdate = true;
        g.add(jlPosts, jlGlobes);
        break;
      }

      case 'parc-monceau': {
        // La Naumachie (bassin ovale + colonnade corinthienne semi-circulaire reliée par son entablement antique) & Rotonde de Chartres
        const naumWater = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.45, 24), matCanalWater);
        naumWater.scale.set(1.25, 1, 0.8);
        naumWater.position.set(22, 0.35, -34);
        g.add(naumWater);
        let prevX = null;
        let prevZ = null;
        for (let i = 0; i < 11; i++) {
          const a = Math.PI * 0.1 + (i / 10) * Math.PI * 0.85;
          const cx = 22 + Math.cos(a) * 28;
          const cz = -34 - Math.sin(a) * 19;
          addLODCyl(g, 0.58, 0.68, 9.5, 8, cx, 4.9, cz, matParisWhite);
          if (prevX !== null) {
            const dx = cx - prevX;
            const dz = cz - prevZ;
            const segL = Math.hypot(dx, dz) + 0.5;
            const beam = new THREE.Mesh(new THREE.BoxGeometry(segL, 1.35, 1.5), matParisWhite);
            beam.position.set((cx + prevX) * 0.5, 10.1, (cz + prevZ) * 0.5);
            beam.rotation.y = -Math.atan2(dz, dx);
            g.add(beam);
          }
          prevX = cx;
          prevZ = cz;
        }
        // Rotonde de Chartres (Claude-Nicolas Ledoux) à colonnade périphérique à l'entrée Nord du parc
        addLODCyl(g, 8.2, 8.6, 12.5, 16, 6, 6.25, -92, matMonumentFacade);
        for (let ri = 0; ri < 12; ri++) {
          const ra = (ri / 12) * Math.PI * 2;
          addLODCyl(g, 0.42, 0.48, 11.2, 7, 6 + Math.cos(ra) * 9.8, 5.6, -92 + Math.sin(ra) * 9.8, matParisWhite);
        }
        addLODCyl(g, 10.4, 10.4, 1.4, 16, 6, 12.0, -92, matParisWhite);
        const rotDome = new THREE.Mesh(new THREE.SphereGeometry(8.8, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), matSlate);
        rotDome.position.set(6, 12.6, -92);
        g.add(rotDome);
        break;
      }

      case 'sorbonne': {
        // La Sorbonne & Chapelle baroque Sainte-Ursule (Jacques Lemercier, 1642 — coupole côtelée 46 m & fronton)
        g.rotation.y = -0.22;
        const sorbBase = new THREE.Mesh(new THREE.BoxGeometry(82, 0.4, 78), matParkPath);
        sorbBase.position.y = 0.14;
        sorbBase.receiveShadow = true;
        g.add(sorbBase);
        // Quadrilatère universitaire fenestré autour de la Cour d'Honneur
        [[-34, 0, 14, 74, 'z'], [34, 0, 14, 74, 'z'], [0, -32, 74, 14, 'x'], [0, 32, 74, 14, 'x']].forEach(([ox, oz, w, d, axis]) => {
          addLODBox(g, w, 19, d, ox, 7.5, oz, matMonumentFacade);
          addMonumentGableRoof(g, w, 5.0, d, ox, 17.0, oz, matSlate, axis);
        });
        // Chapelle Sainte-Ursule (façade à colonnes & fronton Ouest + tambour + grande coupole côtelée + lanternon doré)
        addLODBox(g, 42, 22, 24, -6, 9, 10, matMonumentFacade);
        for (let cz = -7; cz <= 7; cz += 3.5) {
          addLODCyl(g, 0.48, 0.55, 14, 8, -28, 7.5, 10 + cz, matParisWhite);
        }
        addLODBox(g, 4.5, 2.4, 18, -28, 15.6, 10, matParisWhite);
        addMonumentGableRoof(g, 4.5, 4.2, 18.5, -28, 16.8, 10, matParisWhite, 'x');
        addLODCyl(g, 10.2, 10.8, 11.5, 16, -4, 24.5, 10, matParisWhite);
        const sorbDome = new THREE.Mesh(new THREE.SphereGeometry(10.0, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matSlate);
        sorbDome.scale.set(1, 1.32, 1);
        sorbDome.position.set(-4, 30.0, 10);
        g.add(sorbDome);
        for (let sr = 0; sr < 4; sr++) {
          const sRib = new THREE.Mesh(new THREE.TorusGeometry(10.15, 0.25, 5, 20, Math.PI), matParisWhite);
          sRib.scale.set(1, 1.32, 1);
          sRib.position.set(-4, 30.0, 10);
          sRib.rotation.y = (sr / 4) * Math.PI;
          g.add(sRib);
        }
        addLODCyl(g, 1.3, 2.2, 7.5, 10, -4, 45.2, 10, matGold);
        break;
      }

      case 'saint-germain-des-pres': {
        // Abbaye de Saint-Germain-des-Prés : clocher-porche roman XIe s. + haute flèche ardoise (55 m)
        // + nef gothique à vitraux lumineux & contreforts !
        g.rotation.y = 0.14;
        const sgParvis = new THREE.Mesh(new THREE.BoxGeometry(74, 0.3, 46), matParkPath);
        sgParvis.position.set(2, 0.12, 0);
        sgParvis.receiveShadow = true;
        g.add(sgParvis);
        // Nef principale, vitraux gothiques latéraux, contreforts & toit à double pente
        addLODBox(g, 52, 21, 21, 6, 10.5, 0, matMonumentFacade);
        addLODBox(g, 42, 8.5, 21.5, 6, 13.5, 0, matGothicStainedGlass);
        for (let bx = -14; bx <= 26; bx += 8) {
          addLODBox(g, 1.8, 19.5, 24.4, bx, 9.75, 0, matParisWhite);
        }
        addMonumentGableRoof(g, 52.4, 8.8, 21.6, 6, 21, 0, matSlate, 'x');
        // Transept & abside orientale
        addLODBox(g, 14, 22, 34, 8, 11, 0, matMonumentFacade);
        addMonumentGableRoof(g, 14.4, 7.5, 34.4, 8, 22, 0, matSlate, 'z');
        addLODCyl(g, 9.5, 9.8, 20, 12, 32, 10, 0, matMonumentFacade);
        const sgApseCap = new THREE.Mesh(new THREE.ConeGeometry(9.8, 7.5, 12), matSlate);
        sgApseCap.position.set(32, 23.8, 0);
        g.add(sgApseCap);
        // Puissant clocher-porche carré roman (Ouest) avec baies géminées + haute flèche octogonale ardoise culminant à 55 m !
        addLODBox(g, 11.5, 34, 11.5, -24, 17, 0, matParisWhite);
        addLODBox(g, 12.4, 1.6, 12.4, -24, 22.0, 0, matLimestone);
        addLODBox(g, 12.6, 2.2, 12.6, -24, 34.2, 0, matLimestone);
        addLODBox(g, 5.2, 6.0, 11.9, -24, 28.0, 0, matSlate);
        addLODBox(g, 11.9, 6.0, 5.2, -24, 28.0, 0, matSlate);
        const sgSpire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 20.5, 8), matSlate);
        sgSpire.position.set(-24, 45.2, 0);
        g.add(sgSpire);
        addLODCyl(g, 0.16, 0.35, 3.2, 6, -24, 56.5, 0, matGold);
        break;
      }

      case 'bnf-mitterrand': {
        // BnF François-Mitterrand (Dominique Perrault) : esplanade de bois, jardin-forêt encaissé & 4 Tours-Livres (79 m)
        g.rotation.y = 0.62;
        // Grande esplanade surélevée en bois d'ipé + marches d'accès
        addLODBox(g, 218, 4.2, 152, 0, 2.1, 0, matBridgeStone);
        addLODBox(g, 210, 0.6, 144, 0, 4.4, 0, matParkPath);
        // Jardin-forêt central encaissé de pins sylvestres (arbres 3D fusionnés directement dans le groupe)
        addLODBox(g, 104, 1.0, 56, 0, 4.35, 0, matParkLawn);
        for (let tx = -38; tx <= 38; tx += 19) {
          for (let tz = -16; tz <= 16; tz += 16) {
            addLODCyl(g, 0.35, 0.5, 4.5, 6, tx, 6.8, tz, matBridgeStone);
            const pine = new THREE.Mesh(new THREE.ConeGeometry(4.2, 10.5, 7), matParkLawn);
            pine.position.set(tx, 12.2, tz);
            g.add(pine);
          }
        }
        // Les 4 Tours en L en forme de livres ouverts (79 m de hauteur !) aux 4 angles de l'esplanade
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
          const cx = sx * 76;
          const cz = sz * 46;
          // Branche longue (parallèle à X, tournée vers le centre)
          addLODBox(g, 42, 76, 12.5, cx - sx * 14, 42, cz, matGlassLOD);
          addLODBox(g, 40, 74, 9.2, cx - sx * 14, 42, cz, matParisWhite);
          // Branche perpendiculaire (parallèle à Z, formant l'équerre en L)
          addLODBox(g, 12.5, 76, 34, cx, 42, cz - sz * 11, matGlassLOD);
          addLODBox(g, 9.2, 74, 32, cx, 42, cz - sz * 11, matParisWhite);
          // Couronnement technique supérieur
          addLODBox(g, 42.6, 2.2, 13.0, cx - sx * 14, 80.5, cz, matSlate);
          addLODBox(g, 13.0, 2.2, 34.6, cx, 80.5, cz - sz * 11, matSlate);
        });
        break;
      }

      case 'opera-bastille': {
        // Opéra Bastille (Carlos Ott, 1989) : escalier monumental, arche ouverte, tambour courbe verre & granit + cage de scène
        g.rotation.y = -0.62;
        const obParvis = new THREE.Mesh(new THREE.BoxGeometry(118, 0.35, 96), matParkPath);
        obParvis.position.set(0, 0.14, 0);
        obParvis.receiveShadow = true;
        g.add(obParvis);
        // Grand escalier d'entrée en gradins face à la place de la Bastille (-X)
        for (let st = 0; st < 4; st++) {
          addLODBox(g, 14 - st * 2.5, 1.0, 48, -42 + st * 2.5, 0.5 + st * 0.9, 0, matBridgeStone);
        }
        // Grande façade courbe transparente (verre bleu + ossature claire) & arche monumentale
        addLODCyl(g, 32, 32, 26, 22, -16, 13, 0, matGlassLOD);
        addLODCyl(g, 29.5, 29.5, 25, 20, -16, 13, 0, matParisWhite);
        addLODBox(g, 14, 31, 40, -38, 15.5, 0, matParisWhite);
        addLODBox(g, 14.5, 18, 24, -38, 9.0, 0, matGlassLOD);
        // Corps arrière en granit & haute cage de scène (42 m)
        addLODBox(g, 64, 28, 72, 22, 14, 0, matLimestone);
        addLODBox(g, 34, 42, 42, 26, 21, 0, matSlate);
        break;
      }

      case 'institut-monde-arabe': {
        // ====================================================================
        // INSTITUT DU MONDE ARABE (Jean Nouvel & Architecture-Studio, 1987)
        // - Façade Sud : 240 moucharabiehs géométriques argentés (canvas 512×256
        //   + emissiveMap dorée nocturne rayonnant par les diaphragmes)
        // - Aile Nord courbe (côté Seine / Quai Saint-Bernard) en verre clair
        // - Faille centrale lumineuse révélant la Tour des Livres en spirale
        // - Terrasse panoramique du 9e étage à garde-corps argentés
        // - Emprise calibrée strictement dans la parcelle (zéro débordement route)
        // ====================================================================
        g.rotation.y = -0.58;

        // Générateur procédural 512×256 des 240 moucharabiehs (24 × 10 diaphragmes octogonaux)
        const mW = 512;
        const mH = 256;
        const diffC = document.createElement('canvas');
        diffC.width = mW;
        diffC.height = mH;
        const dCtx = diffC.getContext('2d');

        const emisC = document.createElement('canvas');
        emisC.width = mW;
        emisC.height = mH;
        const eCtx = emisC.getContext('2d');

        dCtx.fillStyle = '#c4ccd4'; // Cadre aluminium brossé argenté
        dCtx.fillRect(0, 0, mW, mH);
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(0, 0, mW, mH);

        const cols = 24;
        const rows = 10;
        const cw = mW / cols;
        const ch = mH / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x0 = c * cw;
            const y0 = r * ch;
            const cx = x0 + cw * 0.5;
            const cy = y0 + ch * 0.5;
            const rad = Math.min(cw, ch) * 0.36;

            // Encadrement carré métallique & ombre fine
            dCtx.strokeStyle = '#5a6672';
            dCtx.lineWidth = 1.2;
            dCtx.strokeRect(x0 + 0.8, y0 + 0.8, cw - 1.6, ch - 1.6);

            // Fond vitré sombre derrière le diaphragme
            dCtx.fillStyle = '#2c3c4b';
            dCtx.fillRect(x0 + 2.2, y0 + 2.2, cw - 4.4, ch - 4.4);

            // Rosace métallique géométrique (croix + diagonales + anneau)
            dCtx.strokeStyle = '#d4dce3';
            dCtx.lineWidth = 1.1;
            dCtx.beginPath();
            dCtx.moveTo(x0 + 2.5, cy); dCtx.lineTo(x0 + cw - 2.5, cy);
            dCtx.moveTo(cx, y0 + 2.5); dCtx.lineTo(cx, y0 + ch - 2.5);
            dCtx.moveTo(x0 + 3, y0 + 3); dCtx.lineTo(x0 + cw - 3, y0 + ch - 3);
            dCtx.moveTo(x0 + cw - 3, y0 + 3); dCtx.lineTo(x0 + 3, y0 + ch - 3);
            dCtx.stroke();

            // Iris / diaphragme octogonal central (ouverture variable subtil)
            const openFrac = 0.58 + 0.24 * Math.sin(c * 0.7 + r * 1.1);
            const rIris = rad * openFrac;
            const drawOctagon = (ctx, rx, ry, radius) => {
              ctx.beginPath();
              for (let k = 0; k < 8; k++) {
                const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
                const px = rx + Math.cos(a) * radius;
                const py = ry + Math.sin(a) * radius;
                if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
              }
              ctx.closePath();
            };

            drawOctagon(dCtx, cx, cy, rad);
            dCtx.strokeStyle = '#dce3ea';
            dCtx.lineWidth = 1.3;
            dCtx.stroke();

            drawOctagon(dCtx, cx, cy, rIris);
            dCtx.fillStyle = '#536c82';
            dCtx.fill();

            // Lueur dorée nocturne traversant l'iris octogonal + 4 petits ajours d'angle
            drawOctagon(eCtx, cx, cy, rIris * 0.92);
            eCtx.fillStyle = '#ffd070';
            eCtx.fill();
            const cornerOff = rad * 0.78;
            eCtx.fillStyle = '#c88d3a';
            for (const sx of [-1, 1]) {
              for (const sy of [-1, 1]) {
                eCtx.fillRect(cx + sx * cornerOff - 1.1, cy + sy * cornerOff - 1.1, 2.2, 2.2);
              }
            }
          }
        }

        const imaDiffTex = new THREE.CanvasTexture(diffC);
        imaDiffTex.colorSpace = THREE.SRGBColorSpace;
        imaDiffTex.anisotropy = 4;
        const imaEmisTex = new THREE.CanvasTexture(emisC);
        imaEmisTex.colorSpace = THREE.SRGBColorSpace;

        const imaStatic = new THREE.Group();
        imaStatic.name = 'InstitutMondeArabeStatic';

        const matImaPlaza = new THREE.MeshStandardMaterial({ color: 0xded9ce, roughness: 0.86, metalness: 0.04 });
        const matImaAlu = new THREE.MeshStandardMaterial({ color: 0xc5cdd5, roughness: 0.34, metalness: 0.62 });
        const matImaSteelDark = new THREE.MeshStandardMaterial({ color: 0x384552, roughness: 0.48, metalness: 0.52 });
        const matImaNorthGlass = new THREE.MeshStandardMaterial({ color: 0x7da0b8, roughness: 0.16, metalness: 0.58 });
        const matImaAtriumGlass = new THREE.MeshStandardMaterial({
          color: 0x8bb0c8,
          roughness: 0.14,
          metalness: 0.45,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        });
        const matImaBookStone = new THREE.MeshStandardMaterial({ color: 0xe3dac8, roughness: 0.80, metalness: 0.04 });
        matImaAtriumGlow = new THREE.MeshStandardMaterial({
          color: 0xffefd0,
          emissive: new THREE.Color(0xffb652),
          emissiveIntensity: 0.20,
          roughness: 0.32,
          metalness: 0.06,
        });
        matImaMoucharabieh = new THREE.MeshStandardMaterial({
          map: imaDiffTex,
          emissive: new THREE.Color(0xffc966),
          emissiveMap: imaEmisTex,
          emissiveIntensity: 0.25,
          roughness: 0.30,
          metalness: 0.58,
        });

        function addImaPart(geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0) {
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(x, y, z);
          if (rx0 || ry0 || rz0) mesh.rotation.set(rx0, ry0, rz0);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          imaStatic.add(mesh);
          return mesh;
        }

        // 1. Parvis minéral clair (Place Mohammed V, reculé proprement par rapport au Quai Saint-Bernard)
        const imaParvis = new THREE.Mesh(new THREE.BoxGeometry(92, 0.26, 54), matImaPlaza);
        imaParvis.position.set(0, 0.14, 4.5);
        imaParvis.receiveShadow = true;
        imaStatic.add(imaParvis);

        // 2. Aile Sud rectiligne (h = 30 m) & célèbre Façade Sud aux 240 moucharabiehs (côté +Z)
        addImaPart(new THREE.BoxGeometry(78, 30.0, 12.5), matImaAlu, 0, 15.1, 11.2);
        // Panneau continu des 240 moucharabiehs sur la face Sud (+Z = 17.65)
        const mouchPlane = new THREE.Mesh(new THREE.PlaneGeometry(76.4, 26.8), matImaMoucharabieh);
        mouchPlane.position.set(0, 15.2, 17.62);
        mouchPlane.castShadow = false;
        mouchPlane.receiveShadow = true;
        imaStatic.add(mouchPlane);
        // Cadre périmétrique en aluminium brossé + poteaux verticaux rythmant la façade Sud
        addImaPart(new THREE.BoxGeometry(78.6, 1.3, 13.0), matImaAlu, 0, 29.8, 11.2);
        addImaPart(new THREE.BoxGeometry(78.6, 2.2, 13.0), matImaSteelDark, 0, 1.2, 11.2);
        for (let sx = -38.5; sx <= 38.6; sx += 19.25) {
          addImaPart(new THREE.BoxGeometry(0.75, 29.5, 0.65), matImaAlu, sx, 15.2, 17.55);
        }

        // 3. Aile Nord courbe (côté Seine / Quai Saint-Bernard, -Z) : 10 facettes galbées en verre argent-bleu
        const curveSegs = 10;
        const northSpan = 78;
        for (let i = 0; i < curveSegs; i++) {
          const u0 = i / curveSegs;
          const u1 = (i + 1) / curveSegs;
          const x0 = (u0 - 0.5) * northSpan;
          const x1 = (u1 - 0.5) * northSpan;
          const z0 = -7.8 - Math.sin(u0 * Math.PI) * 4.6;
          const z1 = -7.8 - Math.sin(u1 * Math.PI) * 4.6;
          const segW = Math.hypot(x1 - x0, z1 - z0) + 0.35;
          const yaw = -Math.atan2(z1 - z0, x1 - x0);
          const mx = (x0 + x1) * 0.5;
          const mz = (z0 + z1) * 0.5;
          // Volume principal vitré argent-bleu
          addImaPart(new THREE.BoxGeometry(segW, 27.6, 8.6), matImaNorthGlass, mx, 13.9, mz, 0, yaw, 0);
          // Meneaux horizontaux aluminium + poteau vertical de jonction
          for (const hy of [4.5, 9.5, 14.5, 19.5, 24.5, 27.7]) {
            addImaPart(new THREE.BoxGeometry(segW + 0.1, 0.42, 9.0), matImaAlu, mx, hy, mz, 0, yaw, 0);
          }
          addImaPart(new THREE.BoxGeometry(0.45, 27.8, 9.1), matImaSteelDark, x0, 14.0, z0, 0, yaw, 0);
        }

        // 4. Faille centrale lumineuse (La Faille) entre Aile Nord & Aile Sud + Tour des Livres en spirale
        // Verrière haute de la Faille + noyau lumineux nocturne visible par les fentes Est & Ouest
        addImaPart(new THREE.BoxGeometry(74, 24.5, 2.2), matImaAtriumGlow, -4, 12.6, 0.5);
        addImaPart(new THREE.BoxGeometry(75, 26.5, 5.2), matImaAtriumGlass, -4, 13.5, 0.5);
        // Passerelles intérieures traversant la Faille
        for (const by of [8.5, 16.5, 23.5]) {
          addImaPart(new THREE.BoxGeometry(4.2, 0.6, 9.2), matImaAlu, -12, by, 0.5);
          addImaPart(new THREE.BoxGeometry(4.2, 0.6, 9.2), matImaAlu, 8, by, 0.5);
        }
        // Tour des Livres cylindrique en spirale (à l'extrémité Est de l'atrium, x = +24, z = -1.2)
        addImaPart(new THREE.CylinderGeometry(6.4, 6.4, 26.8, 18), matImaAtriumGlass, 24, 13.6, -1.2);
        addImaPart(new THREE.CylinderGeometry(2.0, 2.0, 25.5, 12), matImaAtriumGlow, 24, 13.0, -1.2);
        // 7 plateaux hélicoïdaux de la bibliothèque visibles dans le cylindre vitré
        for (let k = 0; k < 7; k++) {
          const ty = 3.2 + k * 3.2;
          addImaPart(new THREE.CylinderGeometry(5.6, 5.6, 0.55, 16), matImaBookStone, 24, ty, -1.2, 0.08, k * 0.65, 0);
        }
        addImaPart(new THREE.CylinderGeometry(6.7, 6.7, 0.9, 18), matImaAlu, 24, 27.2, -1.2);

        // 5. Terrasse panoramique du 9e étage (garde-corps argentés + pavillon café belvédère)
        addImaPart(new THREE.BoxGeometry(76, 0.35, 11.8), matImaPlaza, 0, 30.45, 11.2);
        for (const rz of [5.5, 16.9]) {
          addImaPart(new THREE.BoxGeometry(76.4, 0.14, 0.14), matImaAlu, 0, 31.65, rz);
          addImaPart(new THREE.BoxGeometry(76.4, 0.10, 0.10), matImaAlu, 0, 31.10, rz);
        }
        for (let rxp = -37; rxp <= 37.5; rxp += 6.2) {
          addImaPart(new THREE.BoxGeometry(0.14, 1.2, 0.14), matImaAlu, rxp, 31.05, 5.5);
          addImaPart(new THREE.BoxGeometry(0.14, 1.2, 0.14), matImaAlu, rxp, 31.05, 16.9);
        }
        // Pavillon vitré panoramique du 9e étage (Café Zyriab)
        addImaPart(new THREE.BoxGeometry(18, 3.6, 7.6), matImaAtriumGlow, -18, 32.3, 11.2);
        addImaPart(new THREE.BoxGeometry(18.6, 3.9, 8.2), matImaAtriumGlass, -18, 32.4, 11.2);
        addImaPart(new THREE.BoxGeometry(19.6, 0.45, 9.0), matImaAlu, -18, 34.45, 11.2);

        mergeStaticGroupByMaterial(imaStatic);
        g.add(imaStatic);
        break;
      }

      case 'bir-hakeim': {
        // Modélisé en haute fidélité dans js/monuments/bir-hakeim.js (double étage, colonnade, viaduc & rames Métro 6,
        // belvédère La France Renaissante, vraie Allée des Cygnes OSM & Statue de la Liberté HD)
        break;
      }

      case 'maison-radio': {
        // Maison de la Radio et de la Musique (« Maison Ronde », Henry Bernard, 1963) : couronne Ø 156 m + tour centrale 68 m
        const mrBase = new THREE.Mesh(new THREE.CylinderGeometry(84, 85, 0.35, 36), matParkPath);
        mrBase.position.y = 0.14;
        mrBase.receiveShadow = true;
        g.add(mrBase);
        // Grande couronne périphérique blanche & vitrée (24 segments épousant le cercle de 500 m de circonférence !)
        const segs = 24;
        const outerR = 74;
        const innerR = 45;
        const segLenOut = (2 * Math.PI * outerR) / segs + 1.2;
        const segLenIn = (2 * Math.PI * innerR) / segs + 1.0;
        for (let i = 0; i < segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ox = Math.cos(a) * outerR;
          const oz = Math.sin(a) * outerR;
          const wall = new THREE.Mesh(new THREE.BoxGeometry(14, 23, segLenOut), matParisWhite);
          wall.position.set(ox, 11.5, oz);
          wall.rotation.y = -a;
          g.add(wall);
          const band = new THREE.Mesh(new THREE.BoxGeometry(14.6, 9.5, segLenOut - 0.5), matGlassLOD);
          band.position.set(ox, 14.5, oz);
          band.rotation.y = -a;
          g.add(band);
          // Anneau intérieur des studios
          const ix = Math.cos(a) * innerR;
          const iz = Math.sin(a) * innerR;
          const inWall = new THREE.Mesh(new THREE.BoxGeometry(12, 16, segLenIn), matLimestone);
          inWall.position.set(ix, 8, iz);
          inWall.rotation.y = -a;
          g.add(inWall);
        }
        // Grande tour centrale prismatique des archives (68 m de hauteur !)
        addLODBox(g, 34, 68, 17, 0, 34, 0, matParisWhite);
        addLODBox(g, 34.6, 56, 13, 0, 34, 0, matGlassLOD);
        addLODBox(g, 35, 3.2, 18, 0, 68.5, 0, matSlate);
        break;
      }

      case 'geode-villette': {
        // ====================================================================
        // PARC DE LA VILLETTE HD : La Géode (facettée miroir 36 m), Cité des
        // Sciences & 3 Serres bioclimatiques, Grande Halle Baltard, Philharmonie
        // de Paris (Jean Nouvel), Canal de l'Ourcq + passerelles, 7 Folies
        // sculpturales rouge vif de Tschumi, ~220 arbres & 24 lanternes
        // ====================================================================
        const vilStatic = new THREE.Group();
        vilStatic.name = 'ParcVilletteStatic';

        const matVilMeadow = new THREE.MeshStandardMaterial({ color: 0x4d6838, roughness: 0.90, metalness: 0.02 });
        const matVilPrairie = new THREE.MeshStandardMaterial({ color: 0x5c7544, roughness: 0.88, metalness: 0.02 });
        const matVilPath = new THREE.MeshStandardMaterial({ color: 0xd8ceb8, roughness: 0.90, metalness: 0.02 });
        const matVilWater = new THREE.MeshStandardMaterial({ color: 0x294f68, roughness: 0.17, metalness: 0.26 });
        const matVilQuay = new THREE.MeshStandardMaterial({ color: 0xd8d0c2, roughness: 0.85, metalness: 0.04 });
        const matVilSteel = new THREE.MeshStandardMaterial({ color: 0xb8c2cc, roughness: 0.38, metalness: 0.56 });
        const matVilSteelDark = new THREE.MeshStandardMaterial({ color: 0x32404d, roughness: 0.48, metalness: 0.48 });
        const matVilTrussBlue = new THREE.MeshStandardMaterial({ color: 0x296ca8, roughness: 0.44, metalness: 0.42 });
        const matVilGlassBlue = new THREE.MeshStandardMaterial({ color: 0x3b6f96, roughness: 0.16, metalness: 0.52 });
        const matVilGlassTrans = new THREE.MeshStandardMaterial({
          color: 0x5d95bd,
          roughness: 0.14,
          metalness: 0.46,
          transparent: true,
          opacity: 0.44,
          depthWrite: false,
        });
        const matVilFolieRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42, metalness: 0.24 });
        const matVilPhilAlu = new THREE.MeshStandardMaterial({ color: 0xbec7d1, roughness: 0.30, metalness: 0.68, flatShading: true });
        const matVilPhilSlate = new THREE.MeshStandardMaterial({ color: 0x55606c, roughness: 0.44, metalness: 0.54, flatShading: true });
        const matVilWhite = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.42, metalness: 0.18 });
        const matGeodeMirror = new THREE.MeshStandardMaterial({
          color: 0xeaf2f8,
          roughness: 0.11,
          metalness: 0.88,
          flatShading: true,
        });
        matVilletteWarmGlow = new THREE.MeshStandardMaterial({
          color: 0xffeec9,
          emissive: new THREE.Color(0xffb44c),
          emissiveIntensity: 0.20,
          roughness: 0.28,
          metalness: 0.12,
        });
        matVilletteGeodeRim = new THREE.MeshStandardMaterial({
          color: 0xdff6ff,
          emissive: new THREE.Color(0x6fd4ff),
          emissiveIntensity: 0.22,
          roughness: 0.25,
          metalness: 0.10,
        });

        function addVPart(geo, mat, x, y, z, rx0 = 0, ry0 = 0, rz0 = 0, sx = 1, sy = 1, sz = 1, parent = vilStatic) {
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(x, y, z);
          if (rx0 || ry0 || rz0) mesh.rotation.set(rx0, ry0, rz0);
          if (sx !== 1 || sy !== 1 || sz !== 1) mesh.scale.set(sx, sy, sz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          parent.add(mesh);
          return mesh;
        }

        // ---- 1. PAYSAGISME : PRAIRIES VERTES, PRAIRIE DU CERCLE & ALLÉES COURBES ----
        const baseLawn = new THREE.Mesh(new THREE.BoxGeometry(312, 0.24, 276), matVilMeadow);
        baseLawn.position.set(10, 0.12, 22);
        baseLawn.receiveShadow = true;
        vilStatic.add(baseLawn);

        // Prairie du Cercle (grande pelouse circulaire ensoleillée au Sud du Canal)
        const prairieCircle = new THREE.Mesh(new THREE.CylinderGeometry(42, 43, 0.26, 36), matVilPrairie);
        prairieCircle.position.set(10, 0.20, 108);
        prairieCircle.receiveShadow = true;
        vilStatic.add(prairieCircle);

        // Pelouse Est & Ouest plus claires
        const prairieW = new THREE.Mesh(new THREE.CylinderGeometry(28, 29, 0.22, 28), matVilPrairie);
        prairieW.position.set(-88, 0.18, 6);
        prairieW.receiveShadow = true;
        vilStatic.add(prairieW);

        // Allée circulaire autour de la Prairie du Cercle + Promenade Cinématique sinueuse
        const circlePathGeo = new THREE.RingGeometry(42.5, 47.0, 40);
        circlePathGeo.rotateX(-Math.PI * 0.5);
        const circlePath = new THREE.Mesh(circlePathGeo, matVilPath);
        circlePath.position.set(10, 0.30, 108);
        circlePath.receiveShadow = true;
        vilStatic.add(circlePath);

        // Parvis minéral autour de La Géode et de la Cité des Sciences
        const geodePlaza = new THREE.Mesh(new THREE.BoxGeometry(116, 0.22, 74), matVilPath);
        geodePlaza.position.set(0, 0.22, -6);
        geodePlaza.receiveShadow = true;
        vilStatic.add(geodePlaza);

        // Allée nord-sud Galerie de la Villette (axe historique de Bernard Tschumi)
        const axisPath = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.20, 260), matVilPath);
        axisPath.position.set(-44, 0.26, 22);
        axisPath.receiveShadow = true;
        vilStatic.add(axisPath);

        // ---- 2. LA GÉODE (Ø 36 m, sphère géodésique miroir facettée + bassin miroir) ----
        const geoPool = new THREE.Mesh(new THREE.CylinderGeometry(28.5, 29.0, 0.38, 36), matVilWater);
        geoPool.position.set(0, 0.28, 0);
        geoPool.receiveShadow = true;
        vilStatic.add(geoPool);
        // Margelle en granit clair + anneau lumineux rasant l'eau
        addVPart(new THREE.TorusGeometry(28.9, 0.55, 6, 36), matVilQuay, 0, 0.52, 0, Math.PI * 0.5, 0, 0);
        addVPart(new THREE.TorusGeometry(27.8, 0.18, 6, 36), matVilletteGeodeRim, 0, 0.50, 0, Math.PI * 0.5, 0, 0);
        // Socle immergé & passerelle d'accès vitrée vers la Cité des Sciences
        addVPart(new THREE.CylinderGeometry(8.5, 10.5, 2.2, 16), matVilSteelDark, 0, 1.1, 0);
        addVPart(new THREE.BoxGeometry(6.8, 0.55, 24), matVilQuay, 0, 1.4, -22);
        addVPart(new THREE.BoxGeometry(7.0, 1.0, 0.14), matVilSteelDark, -3.3, 2.0, -22, 0, Math.PI * 0.5, 0);
        // Sphère géodésique facettée en acier inoxydable poli miroir (IcosahedronGeometry(18, 2), flatShading)
        const geodeSphere = new THREE.Mesh(new THREE.IcosahedronGeometry(18, 2), matGeodeMirror);
        geodeSphere.position.set(0, 18.4, 0);
        geodeSphere.castShadow = true;
        geodeSphere.receiveShadow = true;
        // Ajoutée directement à g pour garantir flatShading intact hors fusion non-indexed
        g.add(geodeSphere);

        // ---- 3. CITÉ DES SCIENCES ET DE L'INDUSTRIE + 3 SERRES BIOCLIMATIQUES + DOUVES ----
        // Douves en eau ceinturant le bâtiment
        const moat = new THREE.Mesh(new THREE.BoxGeometry(156, 0.30, 68), matVilWater);
        moat.position.set(0, 0.24, -68);
        moat.receiveShadow = true;
        vilStatic.add(moat);
        // 3 passerelles piétonnes franchissant la douve Sud
        [-38, 0, 38].forEach((bx) => {
          addVPart(new THREE.BoxGeometry(6.4, 0.5, 14), matVilQuay, bx, 0.85, -34);
        });
        // Volume principal haute technologie (acier brossé + verre bleu + trame de meneaux)
        addVPart(new THREE.BoxGeometry(138, 30, 48), matVilSteel, 0, 15.2, -70);
        addVPart(new THREE.BoxGeometry(139.2, 21, 45), matVilGlassBlue, 0, 16.5, -70);
        // Meneaux structurels verticaux & corniches techniques
        for (let mx = -64; mx <= 64; mx += 16) {
          addVPart(new THREE.BoxGeometry(1.1, 30.8, 49.2), matVilSteelDark, mx, 15.4, -70);
        }
        addVPart(new THREE.BoxGeometry(141, 1.8, 50.5), matVilSteelDark, 0, 30.8, -70);
        // 2 grandes poutres treillis bleu roi emblématiques sur le toit + 2 coupoles zénithales
        for (const tz of [-80, -60]) {
          addVPart(new THREE.BoxGeometry(134, 1.2, 2.2), matVilTrussBlue, 0, 36.2, tz);
          addVPart(new THREE.BoxGeometry(134, 1.0, 2.0), matVilTrussBlue, 0, 32.0, tz);
          for (let tx = -62; tx <= 62; tx += 12.4) {
            addVPart(new THREE.BoxGeometry(0.9, 4.4, 1.8), matVilTrussBlue, tx, 34.1, tz);
          }
        }
        for (const sx of [-32, 32]) {
          addVPart(new THREE.CylinderGeometry(8.2, 9.0, 2.6, 16), matVilGlassBlue, sx, 32.4, -70);
        }
        // 3 Serres bioclimatiques vitrées en saillie sur la façade Sud (avec lueur chaude nocturne visible à travers le verre)
        [-38, 0, 38].forEach((sx) => {
          // Noyau lumineux intérieur
          addVPart(new THREE.BoxGeometry(20.5, 21.5, 11.5), matVilletteWarmGlow, sx, 11.4, -40);
          // Enveloppe vitrée translucide + ossature acier externe
          addVPart(new THREE.BoxGeometry(23.2, 23.6, 14.2), matVilGlassTrans, sx, 12.0, -40);
          // Cadre acier horizontal & vertical en relief sur la face Sud
          for (const fy of [4, 12, 20, 23.8]) {
            addVPart(new THREE.BoxGeometry(23.8, 0.55, 14.8), matVilSteelDark, sx, fy, -40);
          }
          for (const fx of [-11.5, -3.8, 3.8, 11.5]) {
            addVPart(new THREE.BoxGeometry(0.55, 24.0, 14.8), matVilSteelDark, sx + fx, 12.0, -40);
          }
        });

        // ---- 4. CANAL DE L'OURCQ, QUAIS EN PIERRE & 2 PASSERELLES PIÉTONNES ----
        const ourcq = new THREE.Mesh(new THREE.BoxGeometry(316, 0.34, 26), matVilWater);
        ourcq.position.set(10, 0.28, 48);
        ourcq.receiveShadow = true;
        vilStatic.add(ourcq);
        // Quais en pierre de taille sur les rives Nord & Sud du canal
        for (const qz of [33.5, 62.5]) {
          addVPart(new THREE.BoxGeometry(316, 0.72, 3.2), matVilQuay, 10, 0.42, qz);
        }
        // 2 Passerelles piétonnes blanches & acier enjambant le Canal de l'Ourcq
        [-44, 34].forEach((px) => {
          const pSteps = 10;
          for (let s = 0; s < pSteps; s++) {
            const u0 = s / pSteps;
            const u1 = (s + 1) / pSteps;
            const z0 = THREE.MathUtils.lerp(31, 65, u0);
            const z1 = THREE.MathUtils.lerp(31, 65, u1);
            const y0 = 0.78 + Math.sin(u0 * Math.PI) * 3.6;
            const y1 = 0.78 + Math.sin(u1 * Math.PI) * 3.6;
            const segL = Math.hypot(z1 - z0, y1 - y0) + 0.15;
            const pitch = -Math.atan2(y1 - y0, z1 - z0);
            addVPart(new THREE.BoxGeometry(4.4, 0.42, segL), matVilWhite, px, (y0 + y1) * 0.5, (z0 + z1) * 0.5, pitch, 0, 0);
          }
          // 2 arcs tubulaires métalliques blancs de part et d'autre de la passerelle
          for (const ox of [-2.15, 2.15]) {
            const arcPts = [];
            for (let k = 0; k <= 10; k++) {
              const u = k / 10;
              arcPts.push(new THREE.Vector3(px + ox, 1.35 + Math.sin(u * Math.PI) * 4.8, THREE.MathUtils.lerp(31.5, 64.5, u)));
            }
            const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 14, 0.22, 6, false);
            addVPart(arcGeo, matVilWhite, 0, 0, 0);
          }
        });

        // ---- 5. GRANDE HALLE DE LA VILLETTE (architecture Baltard fonte & verre, Sud-Ouest) ----
        const ghX = -82;
        const ghZ = 112;
        const ghW = 86;
        const ghD = 38;
        // Socle minéral + noyau lumineux doré intérieur (rayonne à travers la nef vitrée le soir)
        addVPart(new THREE.BoxGeometry(ghW + 8, 0.6, ghD + 8), matVilQuay, ghX, 0.35, ghZ);
        addVPart(new THREE.BoxGeometry(ghW - 6, 12.0, ghD - 6), matVilletteWarmGlow, ghX, 6.6, ghZ);
        // Façades vitrées translucides & portiques en fonte vert-gris (11 travées)
        addVPart(new THREE.BoxGeometry(ghW, 13.0, ghD), matVilGlassTrans, ghX, 7.1, ghZ);
        for (let bx = -ghW * 0.5; bx <= ghW * 0.5 + 0.1; bx += ghW / 10) {
          addVPart(new THREE.BoxGeometry(0.95, 14.0, ghD + 1.2), matVilSteelDark, ghX + bx, 7.4, ghZ);
        }
        // Toiture à double pente Baltard + lanterneau zénithal surélevé
        const ghPitch = 0.28;
        for (const side of [-1, 1]) {
          addVPart(new THREE.BoxGeometry(ghW + 2.4, 0.55, ghD * 0.56), matVilSteelDark, ghX, 15.8, ghZ + side * (ghD * 0.26), side * ghPitch, 0, 0);
          addVPart(new THREE.BoxGeometry(ghW - 2.0, 0.35, ghD * 0.28), matVilGlassBlue, ghX, 16.4, ghZ + side * (ghD * 0.18), side * ghPitch, 0, 0);
        }
        // Lanterneau central lumineux au faîtage
        addVPart(new THREE.BoxGeometry(ghW - 8, 2.4, 7.5), matVilletteWarmGlow, ghX, 19.2, ghZ);
        addVPart(new THREE.BoxGeometry(ghW - 6, 0.65, 8.8), matVilSteelDark, ghX, 20.6, ghZ);

        // ---- 6. PHILHARMONIE DE PARIS (Jean Nouvel, 2015 — volume facetté aluminium & ardoise) ----
        const phil = new THREE.Group();
        phil.position.set(100, 0, 108);
        phil.rotation.y = -0.32;
        // Socle vitré translucide & foyer lumineux panoramique
        addVPart(new THREE.BoxGeometry(66, 9.5, 48), matVilletteWarmGlow, 0, 5.0, 0, 0, 0, 0, 1, 1, 1, phil);
        addVPart(new THREE.BoxGeometry(68, 9.8, 50), matVilGlassTrans, 0, 5.1, 0, 0, 0, 0, 1, 1, 1, phil);
        // Volume sculptural facetté principal en aluminium brossé & tuiles d'oiseaux gris-ardoise
        addVPart(new THREE.BoxGeometry(72, 16, 46), matVilPhilSlate, -2, 16.5, 0, 0, 0.08, 0.04, 1, 1, 1, phil);
        addVPart(new THREE.BoxGeometry(58, 12, 42), matVilPhilAlu, 6, 25.5, -2, -0.06, -0.10, -0.08, 1, 1, 1, phil);
        // Proue en porte-à-faux oblique côté parc (signature de Jean Nouvel)
        addVPart(new THREE.CylinderGeometry(10, 26, 20, 5), matVilPhilAlu, -24, 21.0, 4, 0.18, 0.4, 0.36, 1.35, 1, 0.9, phil);
        // Plans de toiture pliés asymétriques & grand aileron-belvédère en aluminium culminant à 44 m
        addVPart(new THREE.BoxGeometry(54, 1.8, 36), matVilPhilAlu, 4, 33.2, -3, 0.16, 0.05, -0.18, 1, 1, 1, phil);
        addVPart(new THREE.CylinderGeometry(3.2, 22, 18, 4), matVilPhilAlu, 18, 36.5, -8, -0.10, 0.55, 0.14, 1.5, 1, 0.55, phil);
        addVPart(new THREE.BoxGeometry(4.5, 24, 14), matVilPhilSlate, 22, 31.0, -10, 0, 0.25, -0.14, 1, 1, 1, phil);
        // Rampe promenade oblique gravissant la façade vers le belvédère
        addVPart(new THREE.BoxGeometry(44, 1.4, 5.5), matVilPhilAlu, -8, 16.0, 24.5, 0, 0.08, 0.32, 1, 1, 1, phil);
        vilStatic.add(phil);

        // ---- 7. 7 FOLIES SCULPTURALES ROUGE VIF DE BERNARD TSCHUMI (cadres ouverts, porte-à-faux, rampes) ----
        const folieCoords = [
          [-76, 20, 0.0],
          [-16, 22, Math.PI * 0.5],
          [76, 18, Math.PI],
          [128, 22, -Math.PI * 0.5],
          [-26, 76, 0.0],
          [52, 74, Math.PI * 0.5],
          [14, 138, Math.PI],
        ];
        for (const [fx, fz, frot] of folieCoords) {
          const fg = new THREE.Group();
          fg.position.set(fx, 0.25, fz);
          fg.rotation.y = frot;
          // Ossature cubique ouverte en acier rouge (4 poteaux d'angle + 3 niveaux de poutres)
          const halfF = 4.8;
          for (const sx of [-halfF, halfF]) {
            for (const sz of [-halfF, halfF]) {
              addVPart(new THREE.BoxGeometry(0.65, 12.4, 0.65), matVilFolieRed, sx, 6.2, sz, 0, 0, 0, 1, 1, 1, fg);
            }
          }
          for (const fy of [4.2, 8.4, 12.2]) {
            addVPart(new THREE.BoxGeometry(10.2, 0.55, 0.55), matVilFolieRed, 0, fy, -halfF, 0, 0, 0, 1, 1, 1, fg);
            addVPart(new THREE.BoxGeometry(10.2, 0.55, 0.55), matVilFolieRed, 0, fy, halfF, 0, 0, 0, 1, 1, 1, fg);
            addVPart(new THREE.BoxGeometry(0.55, 0.55, 10.2), matVilFolieRed, -halfF, fy, 0, 0, 0, 0, 1, 1, 1, fg);
            addVPart(new THREE.BoxGeometry(0.55, 0.55, 10.2), matVilFolieRed, halfF, fy, 0, 0, 0, 0, 1, 1, 1, fg);
          }
          // Noyau vitré en retrait + auvent rouge en porte-à-faux + rampe diagonale extérieure
          addVPart(new THREE.BoxGeometry(6.2, 8.0, 6.2), matVilSteelDark, -0.6, 4.0, -0.6, 0, 0, 0, 1, 1, 1, fg);
          addVPart(new THREE.BoxGeometry(13.8, 0.65, 5.2), matVilFolieRed, 2.2, 13.0, 1.4, 0, 0, 0.08, 1, 1, 1, fg);
          addVPart(new THREE.BoxGeometry(1.4, 12.0, 2.2), matVilFolieRed, 5.4, 5.4, 0.8, 0, 0, -0.52, 1, 1, 1, fg);
          vilStatic.add(fg);
        }

        // Fusion géométrique de toute l'architecture statique de La Villette par matériau
        mergeStaticGroupByMaterial(vilStatic);
        g.add(vilStatic);

        // ---- 8. ~220 ARBRES VARIÉS (2 InstancedMesh) + 24 LANTERNES DE PARC (2 InstancedMesh) ----
        const vilTrees = [];
        // Doubles alignements de platanes le long des quais Nord & Sud du Canal de l'Ourcq
        for (let tx = -132; tx <= 152; tx += 13.5) {
          if (Math.abs(tx + 44) < 6 || Math.abs(tx - 34) < 6) continue; // Passage des 2 passerelles
          vilTrees.push({ x: tx, z: 29.0, s: 0.92 + ((Math.abs(tx) * 7) % 10) * 0.035, ci: Math.abs(Math.round(tx)) % 4 });
          vilTrees.push({ x: tx, z: 66.5, s: 0.92 + ((Math.abs(tx) * 11) % 10) * 0.035, ci: (Math.abs(Math.round(tx)) + 1) % 4 });
        }

        // Bosquets d'arbres variés encadrant les pelouses, la Grande Halle et la Philharmonie
        let vSeed = 1986;
        const vRand = () => {
          vSeed = (vSeed * 1664525 + 1013904223) >>> 0;
          return vSeed / 4294967296;
        };
        let vTries = 0;
        while (vilTrees.length < 224 && vTries < 1600) {
          vTries++;
          const tx = -138 + vRand() * 296;
          const tz = -106 + vRand() * 256;
          // Exclusions strictes : eau du canal, bassin Géode, Cité/douves, Grande Halle, Philharmonie, Prairie du Cercle, Folies
          if (tz > 24 && tz < 71) continue;
          if (Math.hypot(tx, tz) < 35) continue;
          if (tx > -84 && tx < 84 && tz > -106 && tz < -24) continue;
          if (tx > -130 && tx < -34 && tz > 86 && tz < 138) continue;
          if (tx > 58 && tx < 142 && tz > 74 && tz < 142) continue;
          if (Math.hypot(tx - 10, tz - 108) < 47) continue;
          if (Math.abs(tx + 44) < 7.5) continue;
          let nearFolie = false;
          for (const [fx, fz] of folieCoords) {
            if (Math.hypot(tx - fx, tz - fz) < 11.5) { nearFolie = true; break; }
          }
          if (nearFolie) continue;
          vilTrees.push({ x: tx, z: tz, s: 0.80 + vRand() * 0.65, ci: Math.floor(vRand() * 5) });
        }

        const vTrunkGeo = new THREE.CylinderGeometry(0.22, 0.38, 3.8, 6);
        vTrunkGeo.translate(0, 1.9, 0);
        const vCrownGeo = new THREE.DodecahedronGeometry(3.2, 1);
        vCrownGeo.scale(1.0, 1.15, 1.0);
        vCrownGeo.translate(0, 6.0, 0);
        const matVTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, metalness: 0.02 });
        const matVCrown = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
        const vTreePal = [
          new THREE.Color(0x465e35),
          new THREE.Color(0x536b3d),
          new THREE.Color(0x3c522f),
          new THREE.Color(0x637645),
          new THREE.Color(0x5a693b),
        ];

        const vtCount = vilTrees.length;
        const vtTrunks = new THREE.InstancedMesh(vTrunkGeo, matVTrunk, vtCount);
        vtTrunks.castShadow = true;
        vtTrunks.receiveShadow = true;
        const vtCrowns = new THREE.InstancedMesh(vCrownGeo, matVCrown, vtCount);
        vtCrowns.castShadow = true;
        vtCrowns.receiveShadow = true;

        const vDummy = new THREE.Object3D();
        for (let i = 0; i < vtCount; i++) {
          const t = vilTrees[i];
          vDummy.position.set(t.x, 0.22, t.z);
          vDummy.rotation.set(0, i * 1.17, 0);
          vDummy.scale.set(t.s, t.s * (0.92 + (i % 3) * 0.08), t.s);
          vDummy.updateMatrix();
          vtTrunks.setMatrixAt(i, vDummy.matrix);
          vtCrowns.setMatrixAt(i, vDummy.matrix);
          vtCrowns.setColorAt(i, vTreePal[t.ci % vTreePal.length]);
        }
        vtTrunks.instanceMatrix.needsUpdate = true;
        vtCrowns.instanceMatrix.needsUpdate = true;
        if (vtCrowns.instanceColor) vtCrowns.instanceColor.needsUpdate = true;
        g.add(vtTrunks, vtCrowns);

        // 24 lanternes contemporaines de parc le long du Canal de l'Ourcq & Prairie du Cercle
        const vilLanterns = [];
        for (let lx = -115; lx <= 135; lx += 31.25) {
          vilLanterns.push({ x: lx, z: 33.2 });
          vilLanterns.push({ x: lx, z: 62.8 });
        }
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          vilLanterns.push({ x: 10 + Math.cos(a) * 46.2, z: 108 + Math.sin(a) * 46.2 });
        }

        const vlPostGeo = new THREE.CylinderGeometry(0.08, 0.14, 4.4, 6);
        vlPostGeo.translate(0, 2.2, 0);
        const vlGlobeGeo = new THREE.SphereGeometry(0.32, 8, 6);
        vlGlobeGeo.translate(0, 4.65, 0);
        matVilletteLanternGlobe = new THREE.MeshStandardMaterial({
          color: 0xfff5dc,
          emissive: new THREE.Color(0xffb44c),
          emissiveIntensity: 0.22,
          roughness: 0.24,
          metalness: 0.04,
        });

        const vlCount = vilLanterns.length;
        const vlPosts = new THREE.InstancedMesh(vlPostGeo, matVilSteelDark, vlCount);
        const vlGlobes = new THREE.InstancedMesh(vlGlobeGeo, matVilletteLanternGlobe, vlCount);
        for (let i = 0; i < vlCount; i++) {
          vDummy.position.set(vilLanterns[i].x, 0.28, vilLanterns[i].z);
          vDummy.rotation.set(0, 0, 0);
          vDummy.scale.set(1, 1, 1);
          vDummy.updateMatrix();
          vlPosts.setMatrixAt(i, vDummy.matrix);
          vlGlobes.setMatrixAt(i, vDummy.matrix);
        }
        vlPosts.instanceMatrix.needsUpdate = true;
        vlGlobes.instanceMatrix.needsUpdate = true;
        g.add(vlPosts, vlGlobes);
        break;
      }

      case 'observatoire-paris': {
        // Observatoire de Paris (Claude Perrault, 1667) : orienté plein Nord-Sud sur le Méridien de Paris + Coupole Arago
        const obsGarden = new THREE.Mesh(new THREE.BoxGeometry(108, 0.3, 112), matParkLawn);
        obsGarden.position.y = 0.12;
        obsGarden.receiveShadow = true;
        g.add(obsGarden);
        const obsPath = new THREE.Mesh(new THREE.BoxGeometry(36, 0.34, 114), matParkPath);
        obsPath.position.y = 0.16;
        g.add(obsPath);
        // Corps principal classique fenestré + avant-corps central + pavillons octogonaux latéraux & balustrade
        addLODBox(g, 62, 22, 28, 0, 9.5, 0, matMonumentFacade);
        addLODBox(g, 64, 1.5, 30, 0, 21.0, 0, matParisWhite);
        addLODBox(g, 20, 23, 34, 0, 10, 0, matParisWhite);
        [-32, 32].forEach((ox) => {
          addLODCyl(g, 11, 11.4, 22, 8, ox, 9.5, 0, matMonumentFacade);
          addLODCyl(g, 11.6, 11.6, 1.4, 8, ox, 21.0, 0, matParisWhite);
        });
        // Grande Coupole Arago (cuivre patiné vert-de-gris + trappe d'observation) sur le pavillon Est (+X)
        addLODCyl(g, 7.6, 8.0, 5.5, 16, 32, 23.2, 0, matParisWhite);
        const aragoDome = new THREE.Mesh(new THREE.SphereGeometry(7.6, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
        aragoDome.position.set(32, 25.8, 0);
        g.add(aragoDome);
        const aragoSlit = new THREE.Mesh(new THREE.TorusGeometry(7.68, 0.38, 6, 16, Math.PI * 0.52), matSlate);
        aragoSlit.position.set(32, 25.8, 0);
        g.add(aragoSlit);
        break;
      }

      case 'arenes-lutece': {
        // Les Arènes de Lutèce (Ier siècle ap. J.-C.) : amphithéâtre gallo-romain à gradins en pierre & mur de scène
        g.rotation.y = 0.42;
        const arLawn = new THREE.Mesh(new THREE.CylinderGeometry(44, 44, 0.3, 28), matParkLawn);
        arLawn.position.y = 0.12;
        arLawn.receiveShadow = true;
        g.add(arLawn);
        // Piste elliptique sablée au centre
        const arena = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.4, 28), matParkPath);
        arena.scale.set(1.18, 1, 0.88);
        arena.position.y = 0.22;
        arena.receiveShadow = true;
        g.add(arena);
        // 4 volées de gradins gallo-romains semi-circulaires en pierre calcaire (côté Ouest/Nord/Sud)
        for (let tier = 0; tier < 4; tier++) {
          const rT = 25.5 + tier * 3.1;
          const hT = 1.6 + tier * 1.45;
          const steps = 16;
          for (let s = 0; s < steps; s++) {
            const a = Math.PI * 0.46 + (s / (steps - 1)) * Math.PI * 1.08;
            const segW = (rT * 1.15 * Math.PI * 1.08) / steps + 0.5;
            const bx = Math.cos(a) * rT * 1.12;
            const bz = Math.sin(a) * rT * 0.88;
            const blk = new THREE.Mesh(new THREE.BoxGeometry(3.2, hT, segW), matBridgeStone);
            blk.position.set(bx, hT * 0.5, bz);
            blk.rotation.y = -a;
            g.add(blk);
          }
        }
        // Mur de scène gallo-romain (proscenium long de 41 m côté Est)
        addLODBox(g, 3.6, 5.2, 41, 24, 2.6, 0, matBridgeStone);
        [-14, 0, 14].forEach((nz) => {
          addLODBox(g, 4.6, 6.2, 4.2, 24.4, 3.1, nz, matLimestone);
        });
        break;
      }

      case 'galeries-lafayette': {
        // En mode OSM, le vrai îlot Galeries Lafayette Haussmann vient 100 % d'OSM (calé au cm sur Haussmann / Chaussée-d'Antin / Mogador) !
        // On pose uniquement sa célèbre Coupole Art nouveau en vitrail bleu & or sur le vrai toit OSM !
        if (!useOsmCity) {
          g.rotation.y = 0.22;
          const glBase = new THREE.Mesh(new THREE.BoxGeometry(84, 0.3, 66), matParkPath);
          glBase.position.y = 0.14;
          g.add(glBase);
          addLODBox(g, 76, 24, 58, 0, 12, 0, matLimestone);
          addLODBox(g, 74, 5.2, 56, 0, 26.6, 0, matSlate);
        }
        // Grande Coupole néo-byzantine Art nouveau (vitrail bleu/or à 10 nervures dorées culminant à 43 m sur le vrai toit OSM !)
        addLODCyl(g, 14.5, 15.2, 5.2, 20, 0, 27.5, 0, matParisWhite);
        const lafDome = new THREE.Mesh(new THREE.SphereGeometry(14.3, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), matGlassLOD);
        lafDome.position.set(0, 30.0, 0);
        g.add(lafDome);
        for (let lr = 0; lr < 5; lr++) {
          const lRib = new THREE.Mesh(new THREE.TorusGeometry(14.42, 0.28, 5, 22, Math.PI), matGold);
          lRib.position.set(0, 30.0, 0);
          lRib.rotation.y = (lr / 5) * Math.PI;
          g.add(lRib);
        }
        addLODCyl(g, 1.3, 3.0, 6.0, 12, 0, 44.5, 0, matGold);
        break;
      }

      case 'place-des-victoires': {
        // Place des Victoires (Jules Hardouin-Mansart, 1685) : place royale circulaire & statue équestre sculptée de Louis XIV
        if (!useOsmCity) {
          const pvRoad = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 0.24, 32), matAvenueAsphalt);
          pvRoad.position.y = 0.14;
          pvRoad.receiveShadow = true;
          g.add(pvRoad);
        }
        const pvIsl = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 0.34, 24), matParkPath);
        pvIsl.position.y = 0.22;
        g.add(pvIsl);
        // Statue équestre sculptée de Louis XIV en bronze (François-Joseph Bosio, 1822)
        addEquestrianMonument(g, 0, 0.38, 0, Math.PI * 0.25, matParisWhite, matPatinaCopper, 1.32);
        break;
      }

      case 'pere-lachaise': {
        // Cimetière du Père-Lachaise : Crématorium néo-byzantin à coupole de cuivre, Chapelle, mur d'enceinte,
        // allées pavées, ~400 chapelles funéraires, tombeaux, obélisques & cyprès élancés (4 InstancedMesh = 4 DC !)
        const plCourt = new THREE.Mesh(new THREE.BoxGeometry(66, 0.35, 66), matParkPath);
        plCourt.position.y = 0.16;
        g.add(plCourt);
        addLODBox(g, 34, 13, 34, 0, 6.5, 0, matMonumentFacade);
        addLODCyl(g, 10.5, 11.2, 8, 16, 0, 16.5, 0, matParisWhite);
        const plDome = new THREE.Mesh(new THREE.SphereGeometry(10.4, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), matPatinaCopper);
        plDome.position.set(0, 20.5, 0);
        g.add(plDome);
        addLODCyl(g, 0.4, 1.4, 3.8, 8, 0, 32.0, 0, matGold);
        // 2 ailes d'arcades du Columbarium
        [-24, 24].forEach((cx) => {
          addLODBox(g, 10, 9.5, 48, cx, 4.75, 4, matLimestone);
          addMonumentGableRoof(g, 10.4, 3.0, 48, cx, 9.5, 4, matSlate, 'z');
        });

        // Chapelle du Père-Lachaise (néoclassique à fronton & croix, côté Ouest)
        addLODBox(g, 14, 9.5, 18, -78, 4.75, 0, matParisWhite);
        addMonumentGableRoof(g, 14.6, 3.6, 18.4, -78, 9.5, 0, matSlate, 'z');

        // Allée circulaire intérieure & 2 allées diagonales pavées structurant les divisions
        const ringPathGeo = new THREE.RingGeometry(118, 124, 36);
        ringPathGeo.rotateX(-Math.PI * 0.5);
        const ringPath = new THREE.Mesh(ringPathGeo, matParkPath);
        ringPath.scale.set(1.12, 1, 0.96);
        ringPath.position.y = 0.28;
        g.add(ringPath);

        [-Math.PI * 0.25, Math.PI * 0.25].forEach((ang) => {
          const diag = new THREE.Mesh(new THREE.BoxGeometry(370, 0.24, 4.0), matParkPath);
          diag.rotation.y = ang;
          diag.position.y = 0.26;
          g.add(diag);
        });

        // Mur d'enceinte en pierre ceinturant le cimetière + Portail monumental côté Boulevard de Ménilmontant (Ouest)
        const wallSegs = 32;
        const wallRx = 238;
        const wallRz = 208;
        for (let wi = 0; wi < wallSegs; wi++) {
          const a0 = (wi / wallSegs) * Math.PI * 2;
          const a1 = ((wi + 1) / wallSegs) * Math.PI * 2;
          const x0 = Math.cos(a0) * wallRx;
          const z0 = Math.sin(a0) * wallRz;
          const x1 = Math.cos(a1) * wallRx;
          const z1 = Math.sin(a1) * wallRz;
          // Laisse l'ouverture pour le grand portail Ouest
          if (Math.abs(a0 - Math.PI) < 0.12) continue;
          const segLen = Math.hypot(x1 - x0, z1 - z0);
          const wall = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.6, 3.4, 0.9), matLimestone);
          wall.position.set((x0 + x1) * 0.5, 1.7, (z0 + z1) * 0.5);
          wall.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
          g.add(wall);
        }
        // Grand portail néoclassique Ouest (2 pavillons + grilles)
        [-11, 11].forEach((gz) => {
          addLODBox(g, 5.5, 6.2, 5.5, -wallRx + 2, 3.1, gz, matParisWhite);
        });
        addLODBox(g, 1.2, 4.2, 16, -wallRx + 2, 2.1, 0, matSlate);

        // --- PEUPLEMENT DU CIMETIÈRE : CHAPELLES FUNÉRAIRES, TOMBES, OBÉLISQUES & CYPRÈS (4 DRAW CALLS) ---
        const chapels = [];
        const tombs = [];
        const obelisks = [];
        const cypresses = [];

        let seed = 1804;
        const rnd = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return (seed & 0xffff) / 0xffff;
        };

        // Grille organique dense de divisions couvrant tout l'ovale du Père-Lachaise
        for (let gx = -212; gx <= 212; gx += 12.5) {
          for (let gz = -182; gz <= 182; gz += 11.5) {
            const normR = (gx * gx) / (218 * 218) + (gz * gz) / (188 * 188);
            if (normR > 0.92) continue;
            // Exclure le Columbarium central, la Chapelle Ouest et les allées principales/diagonales/anneau
            if (Math.abs(gx) < 42 && Math.abs(gz) < 42) continue;
            if (Math.hypot(gx + 78, gz) < 18) continue;
            if (Math.abs(gx) < 7.5 || Math.abs(gz) < 7.5) continue;
            if (Math.abs(gx - gz) < 8.5 || Math.abs(gx + gz) < 8.5) continue;
            const ringDist = Math.hypot(gx / 1.12, gz / 0.96);
            if (Math.abs(ringDist - 121) < 8.5) continue;

            const jx = gx + (rnd() - 0.5) * 3.8;
            const jz = gz + (rnd() - 0.5) * 3.4;
            const pick = rnd();

            if (pick < 0.34) {
              // Chapelle funéraire familiale en pierre (néogothique / néoclassique)
              chapels.push({ x: jx, z: jz, rotY: (Math.floor(rnd() * 4)) * (Math.PI * 0.5), s: 0.85 + rnd() * 0.42 });
            } else if (pick < 0.86) {
              // Tombeau / dalle en granit ou marbre + stèle
              tombs.push({ x: jx, z: jz, rotY: (Math.floor(rnd() * 4)) * (Math.PI * 0.5), s: 0.8 + rnd() * 0.45, tone: rnd() });
            } else if (pick < 0.93) {
              // Obélisque ou monument funéraire remarquable
              obelisks.push({ x: jx, z: jz, s: 0.85 + rnd() * 0.5 });
            } else {
              // Grand cyprès élancé vert sombre
              cypresses.push({ x: jx, z: jz, s: 0.85 + rnd() * 0.55 });
            }
          }
        }

        // Cyprès supplémentaires bordant l'anneau et les allées principales
        for (let ci = 0; ci < 36; ci++) {
          const a = (ci / 36) * Math.PI * 2;
          const cx = Math.cos(a) * 134 * 1.12;
          const cz = Math.sin(a) * 134 * 0.96;
          if (Math.abs(cx) > 10 && Math.abs(cz) > 10) {
            cypresses.push({ x: cx, z: cz, s: 1.05 + (ci % 3) * 0.18 });
          }
        }

        const dummyPL = new THREE.Object3D();
        const colPL = new THREE.Color();

        // 1. Chapelles funéraires (InstancedMesh)
        if (chapels.length > 0) {
          const chapelMat = new THREE.MeshStandardMaterial({ color: 0xd2cdc2, roughness: 0.88 });
          const chapelInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.7, 3.8, 3.6), chapelMat, chapels.length);
          const chapelRoofMat = new THREE.MeshStandardMaterial({ color: 0x676d75, roughness: 0.82 });
          const chapelRoofInst = new THREE.InstancedMesh(new THREE.ConeGeometry(2.35, 1.5, 4), chapelRoofMat, chapels.length);
          chapels.forEach((c, idx) => {
            dummyPL.position.set(c.x, 1.9 * c.s, c.z);
            dummyPL.rotation.set(0, c.rotY, 0);
            dummyPL.scale.set(c.s, c.s, c.s);
            dummyPL.updateMatrix();
            chapelInst.setMatrixAt(idx, dummyPL.matrix);
            const shade = 0.82 + (idx % 5) * 0.05;
            chapelInst.setColorAt(idx, colPL.setRGB(shade, shade * 0.98, shade * 0.94));

            dummyPL.position.set(c.x, (3.8 + 0.72) * c.s, c.z);
            dummyPL.rotation.set(0, c.rotY + Math.PI * 0.25, 0);
            dummyPL.updateMatrix();
            chapelRoofInst.setMatrixAt(idx, dummyPL.matrix);
          });
          chapelInst.instanceMatrix.needsUpdate = true;
          if (chapelInst.instanceColor) chapelInst.instanceColor.needsUpdate = true;
          chapelRoofInst.instanceMatrix.needsUpdate = true;
          g.add(chapelInst, chapelRoofInst);
        }

        // 2. Tombes & dalles funéraires (InstancedMesh)
        if (tombs.length > 0) {
          const tombMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 });
          const tombInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 1.25, 3.4), tombMat, tombs.length);
          tombs.forEach((tb, idx) => {
            dummyPL.position.set(tb.x, 0.65 * tb.s, tb.z);
            dummyPL.rotation.set(0, tb.rotY, 0);
            dummyPL.scale.set(tb.s, tb.s, tb.s);
            dummyPL.updateMatrix();
            tombInst.setMatrixAt(idx, dummyPL.matrix);
            // Variété réaliste : pierre grise, marbre clair, granit anthracite
            if (tb.tone < 0.25) colPL.setHex(0x5b6068);
            else if (tb.tone < 0.65) colPL.setHex(0xb8b2a6);
            else colPL.setHex(0xdcd7cc);
            tombInst.setColorAt(idx, colPL);
          });
          tombInst.instanceMatrix.needsUpdate = true;
          if (tombInst.instanceColor) tombInst.instanceColor.needsUpdate = true;
          g.add(tombInst);
        }

        // 3. Obélisques & mausolées (InstancedMesh)
        if (obelisks.length > 0) {
          const obMat = new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.82 });
          const obInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 1.15, 7.2, 4), obMat, obelisks.length);
          obelisks.forEach((ob, idx) => {
            dummyPL.position.set(ob.x, 3.6 * ob.s, ob.z);
            dummyPL.rotation.set(0, Math.PI * 0.25, 0);
            dummyPL.scale.setScalar(ob.s);
            dummyPL.updateMatrix();
            obInst.setMatrixAt(idx, dummyPL.matrix);
          });
          obInst.instanceMatrix.needsUpdate = true;
          g.add(obInst);
        }

        // 4. Cyprès élancés vert sombre (InstancedMesh)
        if (cypresses.length > 0) {
          const cypMat = new THREE.MeshStandardMaterial({ color: 0x244225, roughness: 0.92 });
          const cypInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1.55, 11.5, 7), cypMat, cypresses.length);
          cypresses.forEach((cy, idx) => {
            dummyPL.position.set(cy.x, 5.75 * cy.s, cy.z);
            dummyPL.rotation.set(0, idx * 0.7, 0);
            dummyPL.scale.setScalar(cy.s);
            dummyPL.updateMatrix();
            cypInst.setMatrixAt(idx, dummyPL.matrix);
          });
          cypInst.instanceMatrix.needsUpdate = true;
          g.add(cypInst);
        }
        break;
      }

      default:
        break;
    }

    staticCityLandmarks.add(g);
  }

  const matLeadShared = new THREE.MeshStandardMaterial({ color: 0x525a64, roughness: 0.48, metalness: 0.45 });
  function matLeadFromWorld() {
    return matLeadShared;
  }
  const matChromeShared = new THREE.MeshStandardMaterial({
    color: 0xe6eef6,
    roughness: 0.24,
    metalness: 0.28,
    emissive: new THREE.Color(0x3a4d60),
    emissiveIntensity: 0.28,
  });
  function matChromeMirror() {
    return matChromeShared;
  }

  MONUMENTS.filter((m) => m.status === 'discovery').forEach(buildMonumentLOD);

  // Fusion statique des quais, ponts, parcs et 10 monuments LOD en ~12 draw calls sans aucune perte visuelle
  mergeStaticGroupByMaterial(staticCityLandmarks);

  /**
   * ==========================================================================
   * 6. FLOTTE PARISIENNE ANIMÉE SUR LA SEINE :
   *    3 VRAIES PÉNICHES FREYCINET + 2 BATEAUX-MOUCHES PANORAMIQUES (TIRANT D'AIR <= 2,15 m)
   * ==========================================================================
   */
  const boats = [];
  const matBoatCabin = new THREE.MeshStandardMaterial({
    color: 0x3b5166,
    emissive: new THREE.Color(0xffc768),
    emissiveIntensity: 0.22,
    roughness: 0.22,
    metalness: 0.28,
  });
  emissiveNightMaterials.push(matBoatCabin);

  const matBoatSearchlight = new THREE.MeshStandardMaterial({
    color: 0xfff8e6,
    emissive: new THREE.Color(0xffe29c),
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });
  const matBoatHullDark = new THREE.MeshStandardMaterial({ color: 0x1c232b, roughness: 0.52, metalness: 0.28 });
  const matBoatHullNavy = new THREE.MeshStandardMaterial({ color: 0x1c3a5c, roughness: 0.46, metalness: 0.22 });
  const matBoatHullGreen = new THREE.MeshStandardMaterial({ color: 0x1d3b2d, roughness: 0.48, metalness: 0.2 });
  const matBoatRed = new THREE.MeshStandardMaterial({ color: 0x9c2c24, roughness: 0.46, metalness: 0.18 });
  const matBoatBlue = new THREE.MeshStandardMaterial({ color: 0x265c87, roughness: 0.44, metalness: 0.2 });
  const matBoatOrange = new THREE.MeshStandardMaterial({ color: 0xe85a24, roughness: 0.42, metalness: 0.1 });
  const matBoatWhite = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.4, metalness: 0.12 });
  const matBoatMetalHatch = new THREE.MeshStandardMaterial({ color: 0xb4bcc2, roughness: 0.46, metalness: 0.32 });
  const matBoatTeak = new THREE.MeshStandardMaterial({ color: 0x8f5b34, roughness: 0.68, metalness: 0.06 });
  const matBoatSand = new THREE.MeshStandardMaterial({ color: 0xd6b57c, roughness: 0.92, metalness: 0.02 });
  const matBoatNavRed = new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff2218, emissiveIntensity: 0.9, roughness: 0.25 });
  const matBoatNavGreen = new THREE.MeshStandardMaterial({ color: 0x24d168, emissive: 0x18c45c, emissiveIntensity: 0.9, roughness: 0.25 });
  const matBoatPlant = new THREE.MeshStandardMaterial({ color: 0x457338, roughness: 0.82 });

  /** Coque navale effilée 3D (+Z = proue avant, -Z = poupe arrière, +Y = 0..height) */
  function createBoatHullGeo(halfW, halfLen, height, bowTaper, sternTaper) {
    const s = new THREE.Shape();
    s.moveTo(0, -halfLen);
    s.bezierCurveTo(halfW * 0.68, -halfLen + bowTaper * 0.16, halfW, -halfLen + bowTaper * 0.58, halfW, -halfLen + bowTaper);
    s.lineTo(halfW, halfLen - sternTaper);
    s.bezierCurveTo(halfW, halfLen - sternTaper * 0.28, halfW * 0.62, halfLen, 0, halfLen);
    s.bezierCurveTo(-halfW * 0.62, halfLen, -halfW, halfLen - sternTaper * 0.28, -halfW, halfLen - sternTaper);
    s.lineTo(-halfW, -halfLen + bowTaper);
    s.bezierCurveTo(-halfW, -halfLen + bowTaper * 0.58, -halfW * 0.68, -halfLen + bowTaper * 0.16, 0, -halfLen);
    const geo = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: false, curveSegments: 10 });
    geo.rotateX(-Math.PI * 0.5);
    return geo;
  }

  /** Sillage en V réaliste (écume d'hélice + ondes de Kelvin adoucies) */
  function createBoatWakeTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 256);

    // Remous central d'hélice
    const centerGrad = ctx.createLinearGradient(0, 0, 0, 256);
    centerGrad.addColorStop(0.0, 'rgba(245, 252, 255, 0.52)');
    centerGrad.addColorStop(0.45, 'rgba(232, 246, 255, 0.24)');
    centerGrad.addColorStop(1.0, 'rgba(232, 246, 255, 0.0)');
    ctx.fillStyle = centerGrad;
    ctx.beginPath();
    ctx.moveTo(52, 0);
    ctx.lineTo(76, 0);
    ctx.lineTo(96, 250);
    ctx.lineTo(32, 250);
    ctx.closePath();
    ctx.fill();

    // Deux bras d'écume en V
    for (const dir of [-1, 1]) {
      const armGrad = ctx.createLinearGradient(0, 0, 0, 256);
      armGrad.addColorStop(0.0, 'rgba(255, 255, 255, 0.58)');
      armGrad.addColorStop(0.6, 'rgba(235, 248, 255, 0.22)');
      armGrad.addColorStop(1.0, 'rgba(235, 248, 255, 0.0)');
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(64 + dir * 12, 4);
      ctx.quadraticCurveTo(64 + dir * 32, 110, 64 + dir * 56, 248);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function addBoatPart(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addFrenchSternFlag(parent, yBase, zPos) {
    addBoatPart(parent, new THREE.CylinderGeometry(0.025, 0.035, 0.95, 6), matBoatWhite, 0, yBase + 0.45, zPos, -0.32, 0, 0);
    addBoatPart(parent, new THREE.BoxGeometry(0.04, 0.34, 0.24), matBoatBlue, 0, yBase + 0.78, zPos - 0.22);
    addBoatPart(parent, new THREE.BoxGeometry(0.04, 0.34, 0.24), matBoatWhite, 0, yBase + 0.78, zPos - 0.46);
    addBoatPart(parent, new THREE.BoxGeometry(0.04, 0.34, 0.24), matBoatRed, 0, yBase + 0.78, zPos - 0.7);
  }

  /** Construit une vraie Péniche Freycinet parisienne (34 m × 5,2 m, tirant d'air 2,12 m) */
  function buildPenicheFreycinet(variant) {
    const boat = new THREE.Group();
    const parts = new THREE.Group();

    const hullMat = variant === 0 ? matBoatHullDark : variant === 1 ? matBoatHullNavy : matBoatHullGreen;
    const accentMat = variant === 0 ? matBoatRed : variant === 1 ? matBoatBlue : matBoatWhite;

    // 1. Coque Freycinet effilée à proue & poupe arrondies (y = -0,32..+0,66 m)
    addBoatPart(parts, createBoatHullGeo(2.62, 17.0, 0.98, 4.2, 3.2), hullMat, 0, -0.32, 0);
    // Bandeau de flottaison / pavois peint & liston blanc périphérique
    addBoatPart(parts, createBoatHullGeo(2.68, 17.08, 0.16, 4.25, 3.25), accentMat, 0, 0.48, 0);
    addBoatPart(parts, createBoatHullGeo(2.71, 17.12, 0.08, 4.28, 3.28), matBoatWhite, 0, 0.64, 0);
    // Pont intérieur (passavants latéraux & plage avant)
    addBoatPart(parts, createBoatHullGeo(2.42, 16.5, 0.08, 4.0, 3.0), matBoatTeak, 0, 0.64, 0);

    // 2. Plage avant (pavois relevé, bittes d'amarrage, treuil d'ancre, petit mât de proue)
    addBoatPart(parts, new THREE.BoxGeometry(1.4, 0.28, 1.0), matBoatHullDark, 0, 0.84, 13.6);
    for (const bx of [-1.25, 1.25]) {
      addBoatPart(parts, new THREE.CylinderGeometry(0.11, 0.13, 0.36, 7), matBoatWhite, bx, 0.88, 14.2);
      addBoatPart(parts, new THREE.CylinderGeometry(0.11, 0.13, 0.36, 7), matBoatWhite, bx, 0.88, -14.8);
    }
    addBoatPart(parts, new THREE.CylinderGeometry(0.04, 0.06, 1.15, 6), matBoatWhite, 0, 1.28, 15.6);

    // 3. Cale centrale / pont selon la variante de péniche
    if (variant === 0) {
      // Péniche cargo classique : surbau rouge + 6 panneaux d'écoutilles courbes en tôle gris-argent !
      addBoatPart(parts, new THREE.BoxGeometry(3.85, 0.42, 15.8), accentMat, 0, 0.9, 3.4);
      for (let h = 0; h < 6; h++) {
        const hz = -3.1 + h * 2.58;
        const hatch = new THREE.Mesh(
          new THREE.CylinderGeometry(1.94, 1.94, 2.46, 12, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
          matBoatMetalHatch
        );
        hatch.rotation.x = -Math.PI * 0.5;
        hatch.scale.set(1.0, 1.0, 0.34);
        hatch.position.set(0, 0.84, hz);
        hatch.castShadow = true;
        hatch.receiveShadow = true;
        parts.add(hatch);
        // Nervure métallique entre panneaux d'écoutille
        addBoatPart(parts, new THREE.BoxGeometry(3.75, 0.14, 0.12), matBoatWhite, 0, 1.48, hz + 1.25);
      }
    } else if (variant === 1) {
      // Péniche sablière parisienne : cale ouverte remplie de tas de sable doré de Seine !
      addBoatPart(parts, new THREE.BoxGeometry(3.95, 0.48, 15.8), accentMat, 0, 0.92, 3.4);
      addBoatPart(parts, new THREE.BoxGeometry(3.45, 0.16, 15.1), matBoatHullDark, 0, 0.96, 3.4);
      for (const sz of [-1.2, 3.4, 8.0]) {
        const mound = new THREE.Mesh(new THREE.SphereGeometry(1.75, 10, 7), matBoatSand);
        mound.scale.set(0.95, 0.42, 1.48);
        mound.position.set(0, 1.02, sz);
        parts.add(mound);
      }
    } else {
      // Péniche-terrasse / guinguette parisienne : salon bas vitré + terrasse arborée à l'avant !
      addBoatPart(parts, new THREE.BoxGeometry(3.9, 0.78, 11.4), matBoatCabin, 0, 1.12, 1.2);
      addBoatPart(parts, new THREE.BoxGeometry(4.15, 0.14, 11.8), matBoatWhite, 0, 1.56, 1.2);
      for (let p = -4.2; p <= 6.2; p += 2.6) {
        for (const sx of [-1.98, 1.98]) {
          addBoatPart(parts, new THREE.BoxGeometry(0.1, 0.82, 0.12), matBoatWhite, sx, 1.12, p);
        }
      }
      // Terrasse avant avec bacs fleuris & petits arbustes verts
      for (const pz of [8.2, 10.2, 12.0]) {
        for (const px of [-1.55, 1.55]) {
          addBoatPart(parts, new THREE.BoxGeometry(0.55, 0.34, 0.55), matBoatTeak, px, 0.88, pz);
          const bush = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), matBoatPlant);
          bush.position.set(px, 1.26, pz);
          parts.add(bush);
        }
      }
    }

    // Garde-corps latéraux & 4 bouées de sauvetage orange
    for (const sx of [-2.42, 2.42]) {
      addBoatPart(parts, new THREE.BoxGeometry(0.06, 0.06, 22.0), matBoatWhite, sx, 1.16, 0.5);
      for (let rz = -9.5; rz <= 11.0; rz += 3.4) {
        addBoatPart(parts, new THREE.BoxGeometry(0.05, 0.52, 0.05), matBoatWhite, sx, 0.9, rz);
      }
      for (const bz of [-6.0, 9.0]) {
        const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 6, 10), matBoatOrange);
        buoy.position.set(sx + (sx > 0 ? 0.08 : -0.08), 1.02, bz);
        buoy.rotation.y = Math.PI * 0.5;
        parts.add(buoy);
      }
    }

    // 4. Logement du marinier (marquise arrière) + Timonerie vitrée panoramique + cheminée !
    addBoatPart(parts, new THREE.BoxGeometry(3.8, 0.72, 7.6), matBoatWhite, 0, 1.06, -9.8);
    addBoatPart(parts, new THREE.BoxGeometry(3.96, 0.12, 7.85), accentMat, 0, 1.46, -9.8);
    // Hublots lumineux latéraux du logement
    for (const hz of [-12.2, -10.5, -8.8]) {
      for (const sx of [-1.92, 1.92]) {
        addBoatPart(parts, new THREE.BoxGeometry(0.08, 0.34, 0.82), matBoatCabin, sx, 1.14, hz);
      }
    }
    // Timonerie en bois verni & vitrage panoramique (sommet y = 2,10 m -> passe sous TOUS les ponts !)
    addBoatPart(parts, new THREE.BoxGeometry(2.55, 0.42, 3.0), matBoatTeak, 0, 1.32, -6.7);
    addBoatPart(parts, new THREE.BoxGeometry(2.38, 0.54, 2.72), matBoatCabin, 0, 1.74, -6.7);
    addBoatPart(parts, new THREE.BoxGeometry(2.78, 0.1, 3.25), matBoatWhite, 0, 2.05, -6.7);
    // Cheminée peinte derrière la timonerie
    addBoatPart(parts, new THREE.CylinderGeometry(0.18, 0.22, 0.58, 8), accentMat, 0.65, 1.78, -9.2);
    addBoatPart(parts, new THREE.CylinderGeometry(0.19, 0.19, 0.12, 8), matBoatHullDark, 0.65, 2.08, -9.2);

    // Feux de navigation (bâbord rouge / tribord vert) & pavillon français à la poupe
    addBoatPart(parts, new THREE.SphereGeometry(0.11, 6, 6), matBoatNavRed, 1.42, 1.94, -5.6);
    addBoatPart(parts, new THREE.SphereGeometry(0.11, 6, 6), matBoatNavGreen, -1.42, 1.94, -5.6);
    addFrenchSternFlag(parts, 0.72, -16.1);

    mergeStaticGroupByMaterial(parts);
    boat.add(parts);
    return boat;
  }

  /** Construit un vrai Bateau-Mouche panoramique parisien (36 m × 6,8 m, tirant d'air 2,14 m) */
  function buildBateauMouche() {
    const boat = new THREE.Group();
    const parts = new THREE.Group();

    // 1. Coque blanche élancée à étrave pointue & liseré marine/doré (y = -0,32..+0,64 m)
    addBoatPart(parts, createBoatHullGeo(3.4, 18.0, 0.52, 6.4, 3.6), matBoatHullNavy, 0, -0.32, 0);
    addBoatPart(parts, createBoatHullGeo(3.44, 18.06, 0.44, 6.45, 3.65), matBoatWhite, 0, 0.2, 0);
    addBoatPart(parts, createBoatHullGeo(3.49, 18.12, 0.08, 6.5, 3.68), matGold, 0, 0.54, 0);
    addBoatPart(parts, createBoatHullGeo(3.52, 18.14, 0.09, 6.52, 3.7), matBoatHullDark, 0, 0.18, 0);

    // 2. Salon principal panoramique entièrement vitré (y = 0,64..1,50 m)
    addBoatPart(parts, createBoatHullGeo(3.02, 13.8, 0.86, 3.2, 2.2), matBoatCabin, 0, 0.64, -0.6);
    // Montants blancs structurant les 10 grandes baies panoramiques
    for (let zRib = -11.2; zRib <= 9.8; zRib += 2.32) {
      for (const sx of [-3.04, 3.04]) {
        addBoatPart(parts, new THREE.BoxGeometry(0.12, 0.9, 0.14), matBoatWhite, sx, 1.07, zRib);
      }
    }

    // 3. Pont supérieur panoramique à ciel ouvert + rangées de bancs parisiens !
    addBoatPart(parts, createBoatHullGeo(3.16, 14.0, 0.12, 3.2, 2.2), matBoatWhite, 0, 1.48, -0.6);
    // Garde-corps tubulaire blanc ceinturant le pont supérieur (sommet y = 2,06 m)
    for (const sx of [-3.02, 3.02]) {
      addBoatPart(parts, new THREE.BoxGeometry(0.07, 0.07, 21.8), matBoatWhite, sx, 2.02, -0.8);
      for (let pz = -11.4; pz <= 10.2; pz += 2.7) {
        addBoatPart(parts, new THREE.BoxGeometry(0.06, 0.46, 0.06), matBoatWhite, sx, 1.78, pz);
      }
    }
    addBoatPart(parts, new THREE.BoxGeometry(5.6, 0.07, 0.07), matBoatWhite, 0, 2.02, -11.6);

    // 2 rangées de 9 banquettes panoramiques (bleu marine & crème) visibles d'en haut !
    for (let row = 0; row < 9; row++) {
      const rz = -10.2 + row * 2.12;
      for (const bx of [-1.52, 1.52]) {
        addBoatPart(parts, new THREE.BoxGeometry(2.15, 0.2, 0.56), matBoatHullNavy, bx, 1.7, rz);
        addBoatPart(parts, new THREE.BoxGeometry(2.15, 0.28, 0.12), matBoatWhite, bx, 1.88, rz - 0.24);
      }
    }

    // 4. Poste de pilotage vitré bas à l'avant du pont supérieur (sommet y = 2,14 m)
    addBoatPart(parts, new THREE.BoxGeometry(2.4, 0.44, 2.1), matBoatCabin, 0, 1.82, 10.4);
    addBoatPart(parts, new THREE.BoxGeometry(2.58, 0.08, 2.32), matBoatWhite, 0, 2.08, 10.4);

    // 5. Proue panoramique avant + DEUX PROJECTEURS LUMINEUX EMBLÉMATIQUES DES BATEAUX-MOUCHES !
    for (const sx of [-1.25, 1.25]) {
      addBoatPart(parts, new THREE.CylinderGeometry(0.24, 0.28, 0.36, 8), matBoatWhite, sx, 0.86, 15.2, Math.PI * 0.5, 0, 0);
      addBoatPart(parts, new THREE.SphereGeometry(0.22, 8, 6), matBoatSearchlight, sx, 0.86, 15.42);
    }
    // Garde-corps de proue + feux de navigation + pavillon français à l'arrière
    addBoatPart(parts, new THREE.BoxGeometry(0.06, 0.42, 0.06), matBoatWhite, 0, 0.88, 17.5);
    addBoatPart(parts, new THREE.SphereGeometry(0.12, 6, 6), matBoatNavRed, 3.06, 1.98, 9.8);
    addBoatPart(parts, new THREE.SphereGeometry(0.12, 6, 6), matBoatNavGreen, -3.06, 1.98, 9.8);
    addFrenchSternFlag(parts, 0.72, -16.8);

    mergeStaticGroupByMaterial(parts);
    boat.add(parts);
    return boat;
  }

  // Trajectoire réelle de navigation des Péniches & Bateaux-Mouches (56 jalons vérifiés 100 % dans l'eau OSM réelle,
  // marge minimale >= +11,6 m des quais & îles sur les 9,6 km de Bercy au Pont Mirabeau — y compris le grand coude Alma / Iéna !)
  const SEINE_BOAT_POINTS = [
    gpsToMeters(48.83613, 2.37688), // Bercy
    gpsToMeters(48.83762, 2.37515),
    gpsToMeters(48.83919, 2.37355),
    gpsToMeters(48.84066, 2.37177),
    gpsToMeters(48.84206, 2.36987),
    gpsToMeters(48.84344, 2.36796),
    gpsToMeters(48.84482, 2.36604), // Pont d'Austerlitz
    gpsToMeters(48.84610, 2.36443),
    gpsToMeters(48.84736, 2.36274),
    gpsToMeters(48.84858, 2.36093),
    gpsToMeters(48.84986, 2.36049), // Approche Est Pont de Sully
    gpsToMeters(48.85053, 2.36041), // Arche Nord Pont de Sully
    gpsToMeters(48.85116, 2.36040), // Contournement Est Île Saint-Louis
    gpsToMeters(48.85165, 2.36022),
    gpsToMeters(48.85197, 2.35965), // Entrée Bras Marie
    gpsToMeters(48.85294, 2.35685), // Bras Marie (Nord Île Saint-Louis)
    gpsToMeters(48.85357, 2.35507),
    gpsToMeters(48.85418, 2.35328),
    gpsToMeters(48.85492, 2.35161), // Bras Nord (Pont d'Arcole)
    gpsToMeters(48.85590, 2.34925),
    gpsToMeters(48.85666, 2.34668), // Pont au Change
    gpsToMeters(48.85714, 2.34495),
    gpsToMeters(48.85755, 2.34313),
    gpsToMeters(48.85788, 2.34132), // Pont-Neuf (arche Nord)
    gpsToMeters(48.85829, 2.33946),
    gpsToMeters(48.85848, 2.33753), // Pont des Arts
    gpsToMeters(48.85887, 2.33499),
    gpsToMeters(48.85943, 2.33254),
    gpsToMeters(48.86007, 2.33012), // Pont Royal
    gpsToMeters(48.86076, 2.32802),
    gpsToMeters(48.86149, 2.32597), // Passerelle Senghor / Orsay
    gpsToMeters(48.86214, 2.32385),
    gpsToMeters(48.86274, 2.32171),
    gpsToMeters(48.86340, 2.31960), // Pont de la Concorde
    gpsToMeters(48.86381, 2.31765),
    gpsToMeters(48.86374, 2.31560),
    gpsToMeters(48.86369, 2.31359), // Pont Alexandre-III
    gpsToMeters(48.86363, 2.31125), // Pont des Invalides
    gpsToMeters(48.86363, 2.30889),
    gpsToMeters(48.86359, 2.30653),
    gpsToMeters(48.86354, 2.30416),
    gpsToMeters(48.86353, 2.30179), // Pont de l'Alma
    gpsToMeters(48.86322, 2.29886), // Coude Alma -> Debilly (100 % au milieu du fleuve !)
    gpsToMeters(48.86249, 2.29634), // Passerelle Debilly
    gpsToMeters(48.86148, 2.29405), // Coude Debilly -> Tour Eiffel
    gpsToMeters(48.86004, 2.29211), // Pont d'Iéna
    gpsToMeters(48.85872, 2.29041),
    gpsToMeters(48.85738, 2.28885),
    gpsToMeters(48.85614, 2.28714), // Pont de Bir-Hakeim (centre arche navigable Grand Bras !)
    gpsToMeters(48.85476, 2.28525),
    gpsToMeters(48.85338, 2.28334),
    gpsToMeters(48.85201, 2.28144),
    gpsToMeters(48.85065, 2.27951), // Pont de Grenelle (centre Grand Bras Nord-Ouest Île aux Cygnes)
    gpsToMeters(48.84921, 2.27844),
    gpsToMeters(48.84797, 2.27686),
    gpsToMeters(48.84667, 2.27543), // Pont Mirabeau
  ];
  const riverSegLengths = [];
  let totalRiverLen = 0;
  for (let i = 0; i < SEINE_BOAT_POINTS.length - 1; i++) {
    const l = Math.hypot(SEINE_BOAT_POINTS[i + 1].x - SEINE_BOAT_POINTS[i].x, SEINE_BOAT_POINTS[i + 1].z - SEINE_BOAT_POINTS[i].z);
    riverSegLengths.push(l);
    totalRiverLen += l;
  }

  function sampleRiverAt(distAlong, lateralOffset) {
    let d = ((distAlong % totalRiverLen) + totalRiverLen) % totalRiverLen;
    for (let i = 0; i < riverSegLengths.length; i++) {
      const segLen = riverSegLengths[i];
      if (d <= segLen || i === riverSegLengths.length - 1) {
        const t = d / segLen;
        const p0 = SEINE_BOAT_POINTS[i];
        const p1 = SEINE_BOAT_POINTS[i + 1];
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const nx = -dz / segLen;
        const nz = dx / segLen;
        return {
          x: THREE.MathUtils.lerp(p0.x, p1.x, t) + nx * lateralOffset,
          z: THREE.MathUtils.lerp(p0.z, p1.z, t) + nz * lateralOffset,
          yaw: Math.atan2(dx, dz),
        };
      }
      d -= segLen;
    }
    return { x: SEINE_BOAT_POINTS[0].x, z: SEINE_BOAT_POINTS[0].z, yaw: 0 };
  }

  const matWake = new THREE.MeshBasicMaterial({
    map: createBoatWakeTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const wakeGeo = new THREE.PlaneGeometry(13.5, 30);
  wakeGeo.rotateX(-Math.PI * 0.5);
  wakeGeo.rotateY(Math.PI);

  // Flotte variée de 5 navires parisiens (3 Péniches Freycinet distinctes + 2 Bateaux-Mouches panoramiques)
  const FLEET_SPECS = [
    { kind: 'peniche', variant: 0, dir: +1, speed: 6.2, lateral: +7.5, startFrac: 0.56 }, // Péniche cargo bordeaux (vers Tuileries/Orsay)
    { kind: 'mouche',  variant: 0, dir: -1, speed: 8.6, lateral: -7.5, startFrac: 0.585 }, // Bateau-Mouche (croisement Tuileries/Senghor)
    { kind: 'peniche', variant: 1, dir: +1, speed: 5.8, lateral: +7.5, startFrac: 0.28 }, // Péniche sablière bleue (vers Notre-Dame/Louvre)
    { kind: 'mouche',  variant: 1, dir: -1, speed: 8.4, lateral: -7.5, startFrac: 0.82 }, // Bateau-Mouche (vers Tour Eiffel/Bir-Hakeim)
    { kind: 'peniche', variant: 2, dir: +1, speed: 6.0, lateral: +7.5, startFrac: 0.08 }, // Péniche-terrasse verte (vers Bercy/Saint-Louis)
  ];

  for (let b = 0; b < FLEET_SPECS.length; b++) {
    const spec = FLEET_SPECS[b];
    const boat = spec.kind === 'mouche' ? buildBateauMouche() : buildPenicheFreycinet(spec.variant);
    const wake = new THREE.Mesh(wakeGeo, matWake);
    wake.position.set(0, 0.04, spec.kind === 'mouche' ? -30.5 : -29.5);
    boat.add(wake);
    worldGroup.add(boat);

    boats.push({
      mesh: boat,
      dist: spec.startFrac * totalRiverLen,
      dir: spec.dir,
      speed: spec.speed,
      lateral: spec.lateral,
      phase: b * 1.4,
    });
  }

  let activeBoatCount = boats.length;

  function setMaxBoats(n) {
    activeBoatCount = THREE.MathUtils.clamp(n, 0, boats.length);
    for (let i = 0; i < boats.length; i++) {
      boats[i].mesh.visible = i < activeBoatCount;
    }
  }

  /**
   * ==========================================================================
   * 6B. LA GRANDE ROUE DU JARDIN DES TUILERIES (60 m, ANIMÉE & ILLUMINÉE !)
   * Implantée sur la Terrasse des Feuillants (entre Jeu de Paume & Rue de Castiglione),
   * parallèle à l'Axe Historique (rot -25,4°), avec 24 nacelles pendulaires horizontales.
   * ==========================================================================
   */
  const wheelRoot = new THREE.Group();
  wheelRoot.name = 'GrandeRoueTuileries';
  wheelRoot.position.set(-1434.0, 0, -203.0);
  wheelRoot.rotation.y = -0.443;
  worldGroup.add(wheelRoot);

  const WHEEL_HUB_Y = 31.8;
  const WHEEL_R = 26.0;
  const WHEEL_CABINS = 24;

  const matWheelWhite = new THREE.MeshStandardMaterial({ color: 0xf6f5f0, roughness: 0.36, metalness: 0.32 });
  const matWheelSteel = new THREE.MeshStandardMaterial({ color: 0xc8ced6, roughness: 0.42, metalness: 0.55 });
  const matWheelRed = new THREE.MeshStandardMaterial({ color: 0xc6242c, roughness: 0.42, metalness: 0.16 });
  const matWheelBlue = new THREE.MeshStandardMaterial({ color: 0x1e4d8c, roughness: 0.40, metalness: 0.20 });
  const matWheelGlow = new THREE.MeshStandardMaterial({
    color: 0xfff8e2,
    emissive: new THREE.Color(0xffd268),
    emissiveIntensity: 0.30,
    roughness: 0.18,
  });
  const matWheelCabinGlass = new THREE.MeshStandardMaterial({
    color: 0xd6ebf5,
    emissive: new THREE.Color(0xffd47a),
    emissiveIntensity: 0.14,
    roughness: 0.16,
    metalness: 0.25,
    transparent: true,
    opacity: 0.78,
  });

  const upAxis = new THREE.Vector3(0, 1, 0);
  function addWheelStrut(parent, pA, pB, r, mat) {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    if (len < 0.01) return;
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
    m.position.copy(pA).add(pB).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(upAxis, dir.normalize());
    m.castShadow = true;
    parent.add(m);
  }

  // 1) Base d'embarquement foraine parisienne & 4 grands piliers obliques en A
  const wheelSupportGroup = new THREE.Group();
  wheelRoot.add(wheelSupportGroup);
  {
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(28.0, 2.35, 13.5), matParisWhite);
    baseDeck.position.set(0, 1.18, 0);
    baseDeck.receiveShadow = true;
    wheelSupportGroup.add(baseDeck);
    // Bandeau festif rouge & or ceinturant la plateforme d'embarquement
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(28.3, 0.55, 13.8), matWheelRed);
    fascia.position.set(0, 2.25, 0);
    wheelSupportGroup.add(fascia);
    // Escalier d'accès & petit pavillon billetterie côté Jardin (+Z)
    for (let s = 0; s < 4; s++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.45, 1.1), matLimestone);
      st.position.set(0, 2.0 - s * 0.52, 7.2 + s * 0.95);
      wheelSupportGroup.add(st);
    }
    const kiosk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 3.0), matWheelWhite);
    kiosk.position.set(-9.5, 3.9, 5.2);
    const kioskRoof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.55, 3.5), matWheelRed);
    kioskRoof.position.set(-9.5, 5.65, 5.2);
    wheelSupportGroup.add(kiosk, kioskRoof);

    // 4 grands montants d'acier blanc formant les 2 chevalets en A (de part et d'autre du rotor z = ±3.2)
    [-1, 1].forEach((side) => {
      const topPt = new THREE.Vector3(0, WHEEL_HUB_Y, side * 3.15);
      const footL = new THREE.Vector3(-12.2, 2.0, side * 5.2);
      const footR = new THREE.Vector3(12.2, 2.0, side * 5.2);
      addWheelStrut(wheelSupportGroup, footL, topPt, 0.52, matWheelWhite);
      addWheelStrut(wheelSupportGroup, footR, topPt, 0.52, matWheelWhite);
      // Entretoises horizontales rigidifiant le chevalet
      addWheelStrut(
        wheelSupportGroup,
        new THREE.Vector3(-7.6, 13.5, side * 4.42),
        new THREE.Vector3(7.6, 13.5, side * 4.42),
        0.26,
        matWheelSteel
      );
      addWheelStrut(
        wheelSupportGroup,
        new THREE.Vector3(-4.2, 22.0, side * 3.85),
        new THREE.Vector3(4.2, 22.0, side * 3.85),
        0.22,
        matWheelSteel
      );
    });
    // Moyeu central horizontal traversant l'axe
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 7.2, 16), matWheelSteel);
    axle.rotation.x = Math.PI * 0.5;
    axle.position.set(0, WHEEL_HUB_Y, 0);
    wheelSupportGroup.add(axle);
    // 2 rosaces dorées lumineuses au centre de la roue (face Rivoli & face Tuileries)
    [-3.65, 3.65].forEach((hz) => {
      const med = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.35, 24), matWheelGlow);
      med.rotation.x = Math.PI * 0.5;
      med.position.set(0, WHEEL_HUB_Y, hz);
      const medRim = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.32, 8, 28), matGold);
      medRim.position.set(0, WHEEL_HUB_Y, hz);
      wheelSupportGroup.add(med, medRim);
    });
  }
  mergeStaticGroupByMaterial(wheelSupportGroup);

  // 2) Grand Rotor tournant (jantes blanches, 24 rayons, croisillons & guirlandes lumineuses !)
  const wheelRotorGroup = new THREE.Group();
  wheelRotorGroup.position.set(0, WHEEL_HUB_Y, 0);
  wheelRoot.add(wheelRotorGroup);
  {
    [-1.65, 1.65].forEach((rz) => {
      // Jante extérieure principale + 2 anneaux intermédiaires en acier blanc
      const outerRim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R, 0.34, 8, 48), matWheelWhite);
      outerRim.position.z = rz;
      const midRim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R - 2.6, 0.22, 6, 42), matWheelSteel);
      midRim.position.z = rz;
      const innerRim = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_R * 0.54, 0.18, 6, 36), matWheelWhite);
      innerRim.position.z = rz;
      wheelRotorGroup.add(outerRim, midRim, innerRim);
    });

    // 24 rayons radiaux + traverses porte-nacelles + ampoules dorées scintillantes !
    for (let i = 0; i < WHEEL_CABINS; i++) {
      const a = (i / WHEEL_CABINS) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ox = ca * WHEEL_R;
      const oy = sa * WHEEL_R;
      // 2 rayons par nacelle (face Nord & face Sud)
      [-1.65, 1.65].forEach((rz) => {
        addWheelStrut(
          wheelRotorGroup,
          new THREE.Vector3(ca * 2.2, sa * 2.2, rz),
          new THREE.Vector3(ox, oy, rz),
          0.14,
          matWheelWhite
        );
        // Ampoules festives dorées sur la jante extérieure & à mi-rayon
        const bulbOut = new THREE.Mesh(new THREE.SphereGeometry(0.42, 7, 6), matWheelGlow);
        bulbOut.position.set(ca * (WHEEL_R + 0.35), sa * (WHEEL_R + 0.35), rz);
        const bulbMid = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), matWheelGlow);
        bulbMid.position.set(ca * (WHEEL_R * 0.54), sa * (WHEEL_R * 0.54), rz);
        wheelRotorGroup.add(bulbOut, bulbMid);
      });
      // Axe transversal de suspension reliant les deux jantes pour chaque nacelle
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8), matWheelSteel);
      pin.rotation.x = Math.PI * 0.5;
      pin.position.set(ox, oy, 0);
      wheelRotorGroup.add(pin);
    }
  }
  mergeStaticGroupByMaterial(wheelRotorGroup);

  // 3) 24 Nacelles parisiennes pendulaires (3 InstancedMesh = 3 DC total, restent TOUJOURS verticales !)
  const cabinBodyInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.35, 1.35, 2.35), matWheelWhite, WHEEL_CABINS);
  const cabinGlassInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.22, 1.35, 2.22), matWheelCabinGlass, WHEEL_CABINS);
  const cabinRoofInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.65, 1.65, 0.65, 4), matWheelBlue, WHEEL_CABINS);
  [cabinBodyInst, cabinGlassInst, cabinRoofInst].forEach((im) => {
    im.frustumCulled = false;
    wheelRoot.add(im);
  });
  const cabinPalette = [0xf7f5ef, 0x1e4d8c, 0xc6242c, 0xf7f5ef];
  const cabCol = new THREE.Color();
  for (let i = 0; i < WHEEL_CABINS; i++) {
    cabinBodyInst.setColorAt(i, cabCol.setHex(cabinPalette[i % cabinPalette.length]));
  }
  if (cabinBodyInst.instanceColor) cabinBodyInst.instanceColor.needsUpdate = true;

  const wCabDummy = new THREE.Object3D();
  let wheelAngle = 0;
  let wheelSwayTime = 0;

  function updateTuileriesWheel(dt) {
    wheelAngle += dt * 0.095; // Rotation lente majestueuse (~1 tour/minute)
    wheelSwayTime += dt;
    wheelRotorGroup.rotation.z = wheelAngle;

    for (let i = 0; i < WHEEL_CABINS; i++) {
      const a = (i / WHEEL_CABINS) * Math.PI * 2 + wheelAngle;
      const px = Math.cos(a) * WHEEL_R;
      const py = WHEEL_HUB_Y + Math.sin(a) * WHEEL_R;
      const sway = Math.sin(wheelSwayTime * 1.1 + i * 0.9) * 0.025;

      // Bas de cabine coloré (pend sous l'axe à -2.55 m -> affleure la plateforme à y=2.6 m en bas !)
      wCabDummy.position.set(px, py - 2.45, 0);
      wCabDummy.rotation.set(0, 0, sway);
      wCabDummy.scale.set(1, 1, 1);
      wCabDummy.updateMatrix();
      cabinBodyInst.setMatrixAt(i, wCabDummy.matrix);

      // Partie vitrée panoramique
      wCabDummy.position.set(px, py - 1.15, 0);
      wCabDummy.rotation.set(0, 0, sway);
      wCabDummy.updateMatrix();
      cabinGlassInst.setMatrixAt(i, wCabDummy.matrix);

      // Pavillon / toiture de cabine pyramidale bleue
      wCabDummy.position.set(px, py - 0.18, 0);
      wCabDummy.rotation.set(0, Math.PI * 0.25, sway);
      wCabDummy.updateMatrix();
      cabinRoofInst.setMatrixAt(i, wCabDummy.matrix);
    }
    cabinBodyInst.instanceMatrix.needsUpdate = true;
    cabinGlassInst.instanceMatrix.needsUpdate = true;
    cabinRoofInst.instanceMatrix.needsUpdate = true;
  }
  updateTuileriesWheel(0);

  /**
   * ==========================================================================
   * 6C. LE MOULIN ROUGE HD (82 BOULEVARD DE CLICHY — PLACE BLANCHE, 1889)
   * Calé 1:1 sur la vraie façade Sud-Sud-Ouest OSM (bldg#23185 : -959.5,-2311 -> -900.5,-2290, rot -0.342 rad)
   * Façade Belle Époque cramoisie, marquise illuminée, enseigne néon « MOULIN ROUGE »,
   * tour rouge à galerie blanche & 4 GRANDES AILES ROUGES TOURNANTES ANIMÉES !
   * ==========================================================================
   */
  const moulinRoot = new THREE.Group();
  moulinRoot.name = 'MoulinRougeHD';
  const MR_X = -930.0;
  const MR_Z = -2300.5;
  const MR_BASE_Y = getParisElevation(MR_X, MR_Z);
  moulinRoot.position.set(MR_X, MR_BASE_Y, MR_Z);
  moulinRoot.rotation.y = -Math.atan2(21.0, 59.0); // -0.342 rad : parfaitement parallèle au Boulevard de Clichy !
  worldGroup.add(moulinRoot);

  function createMoulinSignTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#3c060c';
    ctx.fillRect(0, 0, 1024, 256);

    // Cadre doré lumineux Belle Époque
    ctx.strokeStyle = '#ffd670';
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 1000, 232);
    ctx.strokeStyle = '#ff3640';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, 976, 208);

    // Rangées d'ampoules chaudes sur les bords haut & bas
    for (let bx = 44; bx <= 980; bx += 36) {
      for (const by of [38, 218]) {
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Typographie mythique néon rouge & contour doré « MOULIN ROUGE »
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 104px Georgia, "Times New Roman", serif';
    ctx.shadowColor = '#ff1c28';
    ctx.shadowBlur = 24;
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#ffd67a';
    ctx.strokeText('MOULIN ROUGE', 512, 126);
    ctx.fillStyle = '#ff2836';
    ctx.fillText('MOULIN ROUGE', 512, 126);

    ctx.shadowBlur = 6;
    ctx.font = '600 28px Georgia, serif';
    ctx.fillStyle = '#ffe4a3';
    ctx.fillText('★  BAL  •  CABARET  •  FRENCH CANCAN  •  DEPUIS 1889  ★', 512, 186);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }

  const matMrCrimson = new THREE.MeshStandardMaterial({ color: 0x8d111a, roughness: 0.48, metalness: 0.12 });
  const matMrDarkRed = new THREE.MeshStandardMaterial({ color: 0x520910, roughness: 0.54, metalness: 0.15 });
  const matMrCream = new THREE.MeshStandardMaterial({ color: 0xf1e8d6, roughness: 0.72, metalness: 0.04 });
  const matMrGold = new THREE.MeshStandardMaterial({ color: 0xe6be5c, roughness: 0.36, metalness: 0.42 });
  const matMrBulb = new THREE.MeshStandardMaterial({
    color: 0xfff8de,
    emissive: new THREE.Color(0xffcf6e),
    emissiveIntensity: 0.42,
    roughness: 0.18,
  });
  const matMrLobby = new THREE.MeshStandardMaterial({
    color: 0xffd699,
    emissive: new THREE.Color(0xff9e3d),
    emissiveIntensity: 0.45,
    roughness: 0.22,
  });
  const mrSignTex = createMoulinSignTexture();
  const matMrSign = new THREE.MeshStandardMaterial({
    map: mrSignTex,
    emissiveMap: mrSignTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  const mrStatic = new THREE.Group();
  const addMrBox = (w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    mrStatic.add(m);
    return m;
  };
  const addMrCyl = (rt, rb, h, segs, x, y, z, mat, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(x, y, z);
    if (rx || ry || rz) m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    mrStatic.add(m);
    return m;
  };

  // 1. Façade Belle Époque cramoisie & pierre crème plaquée proprement sur la vraie façade OSM (34 m × 19,8 m)
  addMrBox(34.0, 19.8, 1.4, 0, 9.9, 0.25, matMrCrimson);
  // Bandeau supérieur en pierre parisienne claire & corniche dorée s'intégrant dans l'alignement Haussmann
  addMrBox(34.4, 7.6, 1.52, 0, 15.8, 0.28, matMrCream);
  addMrBox(35.0, 0.65, 1.85, 0, 19.75, 0.42, matMrGold);
  addMrBox(34.8, 0.55, 1.75, 0, 11.95, 0.4, matMrGold);
  // 6 pilastres cannelés encadrant la façade + 5 baies hautes éclairées
  for (let i = 0; i < 6; i++) {
    const px = -15.2 + i * 6.08;
    addMrBox(0.95, 19.6, 0.55, px, 9.8, 1.02, matMrGold);
    if (i < 5) {
      const wx = px + 3.04;
      addMrBox(2.8, 3.6, 0.25, wx, 15.6, 1.06, matMrLobby);
      addMrBox(3.15, 0.32, 0.42, wx, 17.55, 1.12, matMrGold);
      addMrBox(3.15, 0.28, 0.38, wx, 13.7, 1.12, matMrGold);
    }
  }

  // 2. Entrée vitrée illuminée, tapis rouge sur le trottoir & affiches Toulouse-Lautrec
  addMrBox(16.0, 4.5, 0.45, 0, 2.25, 0.96, matMrLobby);
  addMrBox(10.5, 0.08, 3.4, 0, 0.06, 2.6, matMrCrimson); // Tapis rouge sur le trottoir Place Blanche
  for (const ax of [-12.2, -9.2, 9.2, 12.2]) {
    addMrBox(1.85, 2.85, 0.22, ax, 2.3, 1.04, matMrGold);
    addMrBox(1.55, 2.5, 0.26, ax, 2.3, 1.06, matMrLobby);
  }

  // 3. Grande marquise Belle Époque en encorbellement sur le trottoir (z = +0,9..+3,4 m) + guirlande d'ampoules !
  addMrBox(29.0, 1.55, 2.8, 0, 5.45, 2.15, matMrDarkRed);
  addMrBox(29.5, 0.32, 3.05, 0, 6.28, 2.2, matMrGold);
  addMrBox(29.4, 0.24, 3.0, 0, 4.65, 2.18, matMrGold);
  for (let bx = -13.8; bx <= 13.8; bx += 1.38) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), matMrBulb);
    bulb.position.set(bx, 5.45, 3.62);
    mrStatic.add(bulb);
  }

  // 4. ENSEIGNE LUMINEUSE GÉANTE « MOULIN ROUGE » (22 m × 4,8 m au-dessus de la marquise !)
  addMrBox(22.4, 5.0, 0.55, 0, 9.15, 1.25, matMrDarkRed);
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(21.8, 4.6), matMrSign);
  signPlane.position.set(0, 9.15, 1.56);
  mrStatic.add(signPlane);

  // 5. TOUR ROUGE EMBLÉMATIQUE DU MOULIN (posée sur la toiture Place Blanche, y = 19,6..34,2 m)
  const TOWER_Z = -1.1;
  // Socle carré & galerie circulaire blanche à balustrade
  addMrBox(10.8, 1.8, 10.8, 0, 20.4, TOWER_Z, matMrCream);
  addMrCyl(5.6, 5.9, 1.15, 16, 0, 21.7, TOWER_Z, matMrCream);
  addMrCyl(5.75, 5.75, 0.24, 16, 0, 22.35, TOWER_Z, matMrGold);
  // Fût tronconique rouge carmin du moulin + 8 nervures néon verticales
  addMrCyl(3.05, 4.45, 10.6, 16, 0, 27.3, TOWER_Z, matMoulinNeonRed);
  for (let r = 0; r < 8; r++) {
    const a = (r / 8) * Math.PI * 2;
    addMrBox(0.24, 10.4, 0.24, Math.cos(a) * 3.85, 27.3, TOWER_Z + Math.sin(a) * 3.85, matMrGold, 0, -a, 0);
  }
  // Balcon supérieur doré + calotte conique ardoise + girouette dorée
  addMrCyl(3.55, 3.25, 0.65, 16, 0, 32.7, TOWER_Z, matMrGold);
  const mrCap = new THREE.Mesh(new THREE.ConeGeometry(3.55, 3.8, 16), matSlate);
  mrCap.position.set(0, 34.85, TOWER_Z);
  mrCap.castShadow = true;
  mrStatic.add(mrCap);
  addMrCyl(0.08, 0.14, 1.9, 6, 0, 37.5, TOWER_Z, matMrGold);

  mergeStaticGroupByMaterial(mrStatic);
  moulinRoot.add(mrStatic);

  // 6. QUATRE GRANDES AILES ROUGES À CLAIRE-VOIE ANIMÉES (Ø 19,6 m, néons & ampoules tournants !)
  const moulinSailsRotor = new THREE.Group();
  moulinSailsRotor.position.set(0, 27.2, TOWER_Z + 4.35);
  moulinRoot.add(moulinSailsRotor);

  // Moyeu central doré + arbre d'entraînement
  const mrHubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 2.1, 12), matMrGold);
  mrHubShaft.rotation.x = Math.PI * 0.5;
  mrHubShaft.position.z = -0.65;
  moulinSailsRotor.add(mrHubShaft);
  const mrHubCap = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 10), matMrBulb);
  mrHubCap.position.z = 0.45;
  moulinSailsRotor.add(mrHubCap);

  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Group();
    blade.rotation.z = (b * Math.PI) * 0.5 + Math.PI * 0.25;

    // Grande vergue centrale (longeron principal de 9,8 m)
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 9.8, 0.36), matMrGold);
    spar.position.set(0, 4.9, 0);
    blade.add(spar);

    // Cadre latéral rouge néon de l'aile à claire-voie (largeur 2,4 m, de y = 1,8 m à 9,7 m)
    for (const bx of [-1.18, 1.18]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.9, 0.28), matMoulinNeonRed);
      rail.position.set(bx, 5.75, -0.05);
      blade.add(rail);
    }
    // 8 barreaux blancs transversaux + 2 lisses rouges intérieures + rangée d'ampoules lumineuses !
    for (let k = 0; k < 8; k++) {
      const by = 2.0 + k * 1.08;
      const rung = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.22, 0.22), matMrCream);
      rung.position.set(0, by, -0.08);
      blade.add(rung);
      if (k % 2 === 0) {
        for (const lx of [-1.18, 1.18]) {
          const lb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), matMrBulb);
          lb.position.set(lx, by, 0.16);
          blade.add(lb);
        }
      }
    }
    // Traverses rouges longitudinales donnant la silhouette rouge vif iconique
    for (const bx of [-0.62, 0.62]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 7.7, 0.18), matMoulinNeonRed);
      strip.position.set(bx, 5.75, -0.1);
      blade.add(strip);
    }
    moulinSailsRotor.add(blade);
  }
  mergeStaticGroupByMaterial(moulinSailsRotor);

  const dayHoriz = new THREE.Color(0xa6c4db);
  const nightHoriz = new THREE.Color(0x0c1628);
  const dayZen = new THREE.Color(0x4779a8);
  const nightZen = new THREE.Color(0x050a14);

  function update(dt, nightFactor = 0.1, sunDir = null, fogColor = null, fogDensity = null) {
    const clampedDt = Math.min(dt, 0.05);
    waterMat.uniforms.uTime.value += clampedDt;
    waterMat.uniforms.uNightFactor.value = nightFactor;
    if (sunDir) waterMat.uniforms.uSunDir.value.copy(sunDir);
    if (fogColor) waterMat.uniforms.uFogColor.value.copy(fogColor);
    if (fogDensity !== null) waterMat.uniforms.uFogDensity.value = fogDensity;
    waterMat.uniforms.uSkyHorizon.value.copy(dayHoriz).lerp(nightHoriz, nightFactor);
    waterMat.uniforms.uSkyZenith.value.copy(dayZen).lerp(nightZen, nightFactor);

    matBoatCabin.emissiveIntensity = 0.18 + nightFactor * 1.85;
    matBoatSearchlight.emissiveIntensity = 0.35 + nightFactor * 2.6;
    matGothicStainedGlass.emissiveIntensity = 0.24 + nightFactor * 1.35;
    matMoulinNeonRed.emissiveIntensity = 0.38 + nightFactor * 1.85;
    matMrBulb.emissiveIntensity = 0.42 + nightFactor * 2.4;
    matMrLobby.emissiveIntensity = 0.35 + nightFactor * 1.8;
    matMrSign.emissiveIntensity = 0.45 + nightFactor * 1.65;
    moulinSailsRotor.rotation.z -= clampedDt * 0.28;
    const cityWindowGlow = Math.max(0, (nightFactor - 0.14) / 0.86) * 0.95;
    matHaussLOD.emissiveIntensity = cityWindowGlow;
    if (osmWallsMat) osmWallsMat.emissiveIntensity = cityWindowGlow;
    matMontparnasse.emissiveIntensity = 0.06 + Math.max(0, (nightFactor - 0.12) / 0.88) * 1.15;

    const riverClock = waterMat.uniforms.uTime.value;
    const cruiseBoatPos = typeof window !== 'undefined' ? window.__paris3d?.seineCruise?.getBoatPosition?.() : null;
    for (let i = 0; i < boats.length; i++) {
      const bt = boats[i];
      if (i >= activeBoatCount) {
        bt.mesh.visible = false;
        continue;
      }
      bt.dist += bt.dir * bt.speed * clampedDt;
      // En mode Croisière, écarte légèrement les péniches sur le côté dans le large chenal Ouest
      // et masque tout navire ambiant dans un rayon de 85 m autour du Bateau-Mouche (zéro collision)
      const normDist = ((bt.dist % totalRiverLen) + totalRiverLen) % totalRiverLen;
      const laneOffset = cruiseBoatPos && normDist > 2600 ? Math.sign(bt.lateral || 1) * 14.5 : bt.lateral;
      const sample = sampleRiverAt(bt.dist, laneOffset);
      if (cruiseBoatPos) {
        const dxC = sample.x - cruiseBoatPos.x;
        const dzC = sample.z - cruiseBoatPos.z;
        if (dxC * dxC + dzC * dzC < 85 * 85) {
          bt.mesh.visible = false;
          continue;
        }
      }
      bt.mesh.visible = true;
      const bob = Math.sin(riverClock * 1.6 + (bt.phase || 0)) * 0.03;
      const roll = Math.sin(riverClock * 1.1 + (bt.phase || 0)) * 0.014;
      bt.mesh.position.set(sample.x, (useOsmWater ? 0.04 : -2.18) + bob, sample.z);
      bt.mesh.rotation.set(0, bt.dir > 0 ? sample.yaw : sample.yaw + Math.PI, roll);
    }

    // Animation & illumination nocturne de la Grande Roue du Jardin des Tuileries & Buttes-Chaumont
    updateTuileriesWheel(clampedDt);
    matWheelGlow.emissiveIntensity = 0.25 + nightFactor * 2.4;
    matWheelCabinGlass.emissiveIntensity = 0.12 + nightFactor * 1.75;
    if (matButtesLanternGlobe) matButtesLanternGlobe.emissiveIntensity = 0.20 + nightFactor * 2.55;
    if (matButtesSibylleGlow) matButtesSibylleGlow.emissiveIntensity = 0.15 + nightFactor * 1.95;
    if (matVilletteLanternGlobe) matVilletteLanternGlobe.emissiveIntensity = 0.20 + nightFactor * 2.55;
    if (matVilletteWarmGlow) matVilletteWarmGlow.emissiveIntensity = 0.16 + nightFactor * 1.95;
    if (matVilletteGeodeRim) matVilletteGeodeRim.emissiveIntensity = 0.18 + nightFactor * 1.85;
    if (matImaMoucharabieh) matImaMoucharabieh.emissiveIntensity = 0.14 + nightFactor * 2.15;
    if (matImaAtriumGlow) matImaAtriumGlow.emissiveIntensity = 0.15 + nightFactor * 1.95;
    if (matJdpLanternGlobe) matJdpLanternGlobe.emissiveIntensity = 0.20 + nightFactor * 2.55;
    if (matJdpWarmGlow) matJdpWarmGlow.emissiveIntensity = 0.15 + nightFactor * 1.95;
    if (matConcordeRostralGlobe) matConcordeRostralGlobe.emissiveIntensity = 0.22 + nightFactor * 2.65;
    if (matConcordeWarmGlow) matConcordeWarmGlow.emissiveIntensity = 0.16 + nightFactor * 2.05;
    if (matTuileriesLanternGlobe) matTuileriesLanternGlobe.emissiveIntensity = 0.20 + nightFactor * 2.55;
    if (matTuileriesWarmGlow) matTuileriesWarmGlow.emissiveIntensity = 0.15 + nightFactor * 1.95;

    // Animation des rames Métro Ligne 6 & candélabres Belle Époque du Pont de Bir-Hakeim
    birHakeimComplex.update(clampedDt, nightFactor);
  }

  return {
    worldGroup,
    setMaxBoats,
    update,
  };
}
