import { declarePont, dos, sommet } from './ponts-profil.js';
import * as THREE from 'three';
import { getParisElevation } from './paris-data.js';
import { retoucheImmeubles } from './retouches-immeubles.js';
import { balconyFloor, createFacadeMaterials, hasMansard, KIND, ROOF_LAYER, roofColor, SIDE, wallColor, wallGrid } from './facades.js';

/**
 * ============================================================================
 * CHARGEUR HAUTE PERFORMANCE DES DONNÉES OPENSTREETMAP RÉELLES DE PARIS (1:1)
 * - data/paris-osm-water.bin     : vraie Seine, vraies îles (trous), canaux & quais (2 draw calls)
 * - data/paris-osm-buildings.bin : vrais îlots/immeubles parisiens (2 draw calls)
 * - data/paris-osm-streets.bin   : vrai réseau des rues + TOUS les ponts 3D OSM (4 draw calls)
 * ============================================================================
 */

const ROAD_HALF_WIDTHS = [5.6, 4.4, 3.5, 2.7, 2.1];
const BRIDGE_HALF_WIDTHS = [9.2, 7.6, 6.6, 6.0, 5.4];

function createMinorStreetTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Enrobé / pavé parisien de rue de quartier (sans ligne blanche centrale)
  ctx.fillStyle = '#383b42';
  ctx.fillRect(0, 0, 256, 256);

  // Fines bordures de trottoir en granit clair
  ctx.fillStyle = '#9c9486';
  ctx.fillRect(0, 0, 14, 256);
  ctx.fillRect(242, 0, 14, 256);

  for (let i = 0; i < 1400; i++) {
    const x = 16 + ((i * 131) % 224);
    const y = (i * 257) % 256;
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

function createJunctionAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Enrobé parisien uniforme sans pointillés ni bordures pour souder proprement tous les carrefours
  ctx.fillStyle = '#35383f';
  ctx.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 600; i++) {
    const x = (i * 73) % 128;
    const y = (i * 109) % 128;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construit la vraie Seine, les îles (trous), les canaux et tous les quais en pierre 3D
 * à partir de data/paris-osm-water.bin (2 Draw Calls pour tout Paris !).
 */
export function buildOsmWaterGroup(buffer, { waterMat, matQuayStone }) {
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x31574f50) {
    throw new Error(`Format paris-osm-water.bin invalide (0x${magic.toString(16)})`);
  }

  const polyCount = view.getUint32(4, true);
  const totalVerts = view.getUint32(8, true);
  const totalTris = view.getUint32(12, true);

  let offset = 16;
  const metaOffset = offset;
  offset += polyCount * 12;

  let totalRings = 0;
  for (let p = 0; p < polyCount; p++) {
    totalRings += view.getUint8(metaOffset + p * 12);
  }
  const ringCounts = new Uint16Array(buffer, offset, totalRings);
  offset += totalRings * 2;
  const vertsQ = new Int16Array(buffer, offset, totalVerts * 2);
  offset += totalVerts * 4;
  // buffer.slice garantit l'alignement 4 octets requis par Uint32Array même quand totalRings est impair
  const trisArr = new Uint32Array(buffer.slice(offset, offset + totalTris * 12));

  const wPos = new Float32Array(totalVerts * 3);
  const wNorm = new Float32Array(totalVerts * 3);
  const wUv = new Float32Array(totalVerts * 2);
  const wIdx = new Uint32Array(totalTris * 3);

  // Parapets / murs de quai en pierre de taille sur toutes les rives de Seine, îles & canaux (1 Draw Call)
  const qPos = [];
  const qNorm = [];
  const qUv = [];
  const qIdx = [];
  let qvc = 0;

  let ringCursor = 0;
  let vertCursor = 0;
  let triCursor = 0;
  let wi = 0;

  function emitQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, uLen) {
    const base = qvc;
    qPos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    for (let k = 0; k < 4; k++) qNorm.push(nx, ny, nz);
    qUv.push(0, 0, uLen, 0, uLen, 1, 0, 1);
    qIdx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    qvc += 4;
  }

  for (let p = 0; p < polyCount; p++) {
    const mOff = metaOffset + p * 12;
    const ringCount = view.getUint8(mOff);
    const waterKind = view.getUint8(mOff + 1); // 0 = Seine / canal / bassin, 1 = lac / bassin de parc
    const triCount = view.getUint32(mOff + 4, true);
    const vertCount = view.getUint32(mOff + 8, true);

    let yWater = 0.022;
    if (waterKind === 1 && vertCount > 0) {
      let sx = 0;
      let sz = 0;
      const step = Math.max(1, vertCount >> 3);
      let cnt = 0;
      for (let k = 0; k < vertCount; k += step) {
        sx += vertsQ[(vertCursor + k) * 2] * 0.5;
        sz += vertsQ[(vertCursor + k) * 2 + 1] * 0.5;
        cnt++;
      }
      yWater = getParisElevation(sx / cnt, sz / cnt) + 0.05;
    }

    for (let k = 0; k < vertCount; k++) {
      const idx = vertCursor + k;
      const px = vertsQ[idx * 2] * 0.5;
      const pz = vertsQ[idx * 2 + 1] * 0.5;
      wPos[idx * 3] = px;
      wPos[idx * 3 + 1] = yWater;
      wPos[idx * 3 + 2] = pz;
      wNorm[idx * 3] = 0;
      wNorm[idx * 3 + 1] = 1;
      wNorm[idx * 3 + 2] = 0;
      wUv[idx * 2] = px * 0.012;
      wUv[idx * 2 + 1] = pz * 0.012;
    }

    for (let t = 0; t < triCount; t++) {
      const t0 = trisArr[triCursor * 3];
      const t1 = trisArr[triCursor * 3 + 1];
      const t2 = trisArr[triCursor * 3 + 2];
      triCursor++;

      const x0 = vertsQ[(vertCursor + t0) * 2];
      const z0 = vertsQ[(vertCursor + t0) * 2 + 1];
      const x1 = vertsQ[(vertCursor + t1) * 2];
      const z1 = vertsQ[(vertCursor + t1) * 2 + 1];
      const x2 = vertsQ[(vertCursor + t2) * 2];
      const z2 = vertsQ[(vertCursor + t2) * 2 + 1];
      const crossY = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0);
      if (crossY >= 0) {
        wIdx[wi++] = vertCursor + t0;
        wIdx[wi++] = vertCursor + t1;
        wIdx[wi++] = vertCursor + t2;
      } else {
        wIdx[wi++] = vertCursor + t0;
        wIdx[wi++] = vertCursor + t2;
        wIdx[wi++] = vertCursor + t1;
      }
    }

    // Murets / berges en pierre de taille sur tout le pourtour réel (Seine, Île de la Cité, Île Saint-Louis, Canal)
    let localBase = vertCursor;
    for (let r = 0; r < ringCount; r++) {
      const rLen = ringCounts[ringCursor++];
      if (waterKind === 0) {
        const yBot = -0.22;
        const yTop = 0.56;
        const halfThick = 0.42;
        for (let k = 0; k < rLen; k++) {
          const iA = localBase + k;
          const iB = localBase + ((k + 1) % rLen);
          const ax = vertsQ[iA * 2] * 0.5;
          const az = vertsQ[iA * 2 + 1] * 0.5;
          const bx = vertsQ[iB * 2] * 0.5;
          const bz = vertsQ[iB * 2 + 1] * 0.5;

          // Ne ferme pas les coupes artificielles aux bords du cadre Paris (-5300..4700, -4700..4700)
          if (
            (ax <= -5285 && bx <= -5285) ||
            (ax >= 4685 && bx >= 4685) ||
            (az <= -4685 && bz <= -4685) ||
            (az >= 4685 && bz >= 4685)
          ) {
            continue;
          }
          const dx = bx - ax;
          const dz = bz - az;
          const segLen = Math.hypot(dx, dz);
          if (segLen < 0.25) continue;

          const nx = -dz / segLen;
          const nz = dx / segLen;
          const ox = nx * halfThick;
          const oz = nz * halfThick;
          const uLen = segLen / 8.0;

          // Face côté gauche (+N), face côté droit (-N) et couronnement supérieur (+Y)
          emitQuad(
            ax + ox, yBot, az + oz,
            bx + ox, yBot, bz + oz,
            bx + ox, yTop, bz + oz,
            ax + ox, yTop, az + oz,
            nx, 0, nz, uLen
          );
          emitQuad(
            bx - ox, yBot, bz - oz,
            ax - ox, yBot, az - oz,
            ax - ox, yTop, az - oz,
            bx - ox, yTop, bz - oz,
            -nx, 0, -nz, uLen
          );
          emitQuad(
            ax - ox, yTop, az - oz,
            ax + ox, yTop, az + oz,
            bx + ox, yTop, bz + oz,
            bx - ox, yTop, bz - oz,
            0, 1, 0, uLen
          );
        }
      }
      localBase += rLen;
    }

    vertCursor += vertCount;
  }

  const group = new THREE.Group();
  group.name = 'ParisOsmWaterGroup';

  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  waterGeo.setAttribute('normal', new THREE.BufferAttribute(wNorm, 3));
  waterGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
  waterGeo.setIndex(new THREE.BufferAttribute(wIdx.subarray(0, wi), 1));
  waterGeo.computeBoundingSphere();

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'ParisOsmWater';
  waterMesh.frustumCulled = false;
  group.add(waterMesh);

  if (qIdx.length > 0 && matQuayStone) {
    const quayGeo = new THREE.BufferGeometry();
    quayGeo.setAttribute('position', new THREE.Float32BufferAttribute(qPos, 3));
    quayGeo.setAttribute('normal', new THREE.Float32BufferAttribute(qNorm, 3));
    quayGeo.setAttribute('uv', new THREE.Float32BufferAttribute(qUv, 2));
    quayGeo.setIndex(qIdx);
    quayGeo.computeBoundingSphere();

    const quayMesh = new THREE.Mesh(quayGeo, matQuayStone);
    quayMesh.name = 'ParisOsmQuayWalls';
    quayMesh.receiveShadow = true;
    group.add(quayMesh);
  }

  return { group, polyCount, totalTris: wi / 3 };
}

/** Retrait du haut de toit au sommet b, entre les murs a-b et b-c (reculés de d1 et d2 vers l'intérieur). */
function roofInset(out, ax, az, bx, bz, cx, cz, d1, d2) {
  out[0] = bx;
  out[1] = bz;
  const l1 = Math.hypot(bx - ax, bz - az) || 1;
  const l2 = Math.hypot(cx - bx, cz - bz) || 1;
  // Normales vers l'intérieur
  const n1x = (bz - az) / l1;
  const n1z = -(bx - ax) / l1;
  const n2x = (cz - bz) / l2;
  const n2z = -(cx - bx) / l2;
  const det = n1x * n2z - n1z * n2x;
  let dx;
  let dz;
  if (Math.abs(det) < 0.2) {
    const d = Math.min(d1, d2);
    dx = n1x * d;
    dz = n1z * d;
  } else {
    dx = (d1 * n2z - d2 * n1z) / det;
    dz = (n1x * d2 - n2x * d1) / det;
  }
  const len = Math.hypot(dx, dz);
  const k = len > 2.6 ? 2.6 / len : 1;
  out[0] += dx * k;
  out[1] += dz * k;
}

/**
 * Construit les murs et les toits de tous les immeubles à partir de data/paris-osm-buildings.bin.
 * L'aspect de chaque pan (époque, côté rue ou cour) vient de data/paris-facades.bin.
 */
export function buildOsmBuildingsGroup(buffer, facades = null, { matWalls: murs = null, matRoofs: toits = null, tuile = 1500 } = {}) {
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x31424f50) {
    throw new Error(`Format paris-osm-buildings.bin invalide (0x${magic.toString(16)})`);
  }

  const bldgCount = view.getUint32(4, true);
  const totalVerts = view.getUint32(8, true);
  const totalRoofTris = view.getUint32(12, true);

  let offset = 16;
  const metaOffset = offset;
  offset += bldgCount * 8;

  let totalRings = 0;
  for (let b = 0; b < bldgCount; b++) {
    totalRings += view.getUint8(metaOffset + b * 8);
  }
  const ringCounts = new Uint16Array(buffer, offset, totalRings);
  offset += totalRings * 2;
  const vertsQ = new Int16Array(buffer, offset, totalVerts * 2);
  offset += totalVerts * 4;
  const roofTris = new Uint16Array(buffer, offset, totalRoofTris * 3);

  // Passe 1 : partitionnement spatial en tuiles 1500 m × 1500 m pour un frustum culling
  // & distance culling GPU ultra-efficace (-75 % à -88 % de triangles soumis au GPU !)
  const TILE_SIZE = tuile;
  const tileMap = new Map();
  const tilesList = [];
  const bldgTileId = new Int16Array(bldgCount);
  const bldgSkip = new Uint8Array(bldgCount);

  // Tronçons de façade : pour chaque sommet, nombre puis (début, époque + côté, graine)
  const runs = facades && facades.vertCount === totalVerts ? facades.runs : null;
  const runStart = new Uint32Array(totalVerts);
  if (runs) {
    for (let i = 0, k = 0; i < totalVerts; i++) {
      runStart[i] = k;
      k += 1 + runs[k] * 3;
    }
  }

  let p1VertCursor = 0;
  for (let b = 0; b < bldgCount; b++) {
    const mOff = metaOffset + b * 8;
    const hBody = view.getUint8(mOff + 1) * 0.5;
    const triCount = view.getUint16(mOff + 4, true);
    const vertCount = view.getUint16(mOff + 6, true);

    let sumX = 0;
    let sumZ = 0;
    let sampleCount = 0;
    const sampleStep = Math.max(1, vertCount >> 3);
    for (let k = 0; k < vertCount; k += sampleStep) {
      sumX += vertsQ[(p1VertCursor + k) * 2] * 0.5;
      sumZ += vertsQ[(p1VertCursor + k) * 2 + 1] * 0.5;
      sampleCount++;
    }
    const bcx = sampleCount > 0 ? sumX / sampleCount : 0;
    const bcz = sampleCount > 0 ? sumZ / sampleCount : 0;

    // Masquer les 2 colonnes de la Barrière du Trône extrudées en tours génériques par OSM
    if (
      sampleCount > 0 &&
      hBody >= 24 &&
      (Math.hypot(bcx - 3913.8, bcz - 1674.8) < 10 || Math.hypot(bcx - 3908.3, bcz - 1715.0) < 10)
    ) {
      bldgSkip[b] = 1;
      bldgTileId[b] = -1;
      p1VertCursor += vertCount;
      continue;
    }

    // Masquer l'îlot OSM des Galeries Lafayette Haussmann (b=23160), remplacé par galeries-lafayette-hd.js
    if (sampleCount > 0 && Math.hypot(bcx - (-945), bcz - (-1163)) < 35) {
      bldgSkip[b] = 1;
      bldgTileId[b] = -1;
      p1VertCursor += vertCount;
      continue;
    }

    // Dégager l'angle Sud-Ouest du bloc OSM (b=23185) pour le Moulin Rouge HD (moulin-rouge-hd.js)
    // sans créer de trou dans le reste de l'îlot Montmartre à l'arrière
    if (sampleCount > 0 && Math.hypot(bcx - (-902.2), bcz - (-2333.7)) < 18) {
      const m0x = -930.0;
      const m0z = -2300.5;
      const mRot = -0.3419;
      const cosM = Math.cos(mRot);
      const sinM = Math.sin(mRot);
      for (let k = 0; k < vertCount; k++) {
        const vi = (p1VertCursor + k) * 2;
        const vx = vertsQ[vi] * 0.5;
        const vz = vertsQ[vi + 1] * 0.5;
        const dx = vx - m0x;
        const dz = vz - m0z;
        const lx = dx * cosM - dz * sinM;
        const lz = dx * sinM + dz * cosM;
        if (lx >= -21.5 && lx <= 21.5 && lz > -13.5) {
          const clampedLz = -13.5;
          const nx = m0x + lx * cosM + clampedLz * sinM;
          const nz = m0z - lx * sinM + clampedLz * cosM;
          vertsQ[vi] = Math.round(nx * 2);
          vertsQ[vi + 1] = Math.round(nz * 2);
        }
      }
    }

    // Dégager la façade Nord Quai de l'Horloge de la Conciergerie dans le multipolygone OSM
    // du Palais de Justice : on recule uniquement les sommets de la bande Nord (lz < 7.5 m)
    // à l'intérieur du volume gothique de seine-landmarks.js, en gardant tout le Palais de Justice intact !
    if (sampleCount > 0 && Math.hypot(bcx - (-36.7), bcz - 853.3) < 28) {
      const c0x = 38.0;
      const c0z = 777.5;
      const cRot = -0.421;
      const cosC = Math.cos(cRot);
      const sinC = Math.sin(cRot);
      for (let k = 0; k < vertCount; k++) {
        const vi = (p1VertCursor + k) * 2;
        const vx = vertsQ[vi] * 0.5;
        const vz = vertsQ[vi + 1] * 0.5;
        const dx = vx - c0x;
        const dz = vz - c0z;
        const lx = dx * cosC - dz * sinC;
        const lz = dx * sinC + dz * cosC;
        if (lx >= -64 && lx <= 66 && lz < 7.5) {
          const clampedLz = 7.5;
          const nx = c0x + lx * cosC + clampedLz * sinC;
          const nz = c0z - lx * sinC + clampedLz * cosC;
          vertsQ[vi] = Math.round(nx * 2);
          vertsQ[vi + 1] = Math.round(nz * 2);
        }
      }
    }

    const tx = Math.floor(bcx / TILE_SIZE);
    const tz = Math.floor(bcz / TILE_SIZE);
    const key = `${tx},${tz}`;
    let tile = tileMap.get(key);
    if (!tile) {
      tile = {
        id: tilesList.length,
        cx: (tx + 0.5) * TILE_SIZE,
        cz: (tz + 0.5) * TILE_SIZE,
        vertTotal: 0,
        runTotal: 0,
        triTotal: 0,
      };
      tileMap.set(key, tile);
      tilesList.push(tile);
    }
    tile.vertTotal += vertCount;
    for (let k = 0; k < vertCount; k++) tile.runTotal += runs ? runs[runStart[p1VertCursor + k]] : 1;
    tile.triTotal += triCount;
    bldgTileId[b] = tile.id;
    p1VertCursor += vertCount;
  }

  // Allocation exacte des TypedArrays par tuile
  for (let i = 0; i < tilesList.length; i++) {
    const t = tilesList[i];
    const wVerts = t.runTotal * 4;
    const rVerts = t.runTotal * 4 + t.vertTotal;
    t.wPos = new Float32Array(wVerts * 3);
    t.wNorm = new Int8Array(wVerts * 4);
    t.wUv = new Float32Array(wVerts * 2);
    t.wCol = new Uint8Array(wVerts * 4);
    t.wFac = new Uint8Array(wVerts * 4);
    t.wIdx = new Uint32Array(t.runTotal * 6);
    t.rPos = new Float32Array(rVerts * 3);
    t.rNorm = new Int8Array(rVerts * 4);
    t.rUv = new Float32Array(rVerts * 2);
    t.rCol = new Uint8Array(rVerts * 4);
    t.rFac = new Uint8Array(rVerts * 4);
    t.rIdx = new Uint32Array(t.runTotal * 6 + t.triTotal * 3);
    t.wv = 0;
    t.wi = 0;
    t.rv = 0;
    t.ri = 0;
  }

  let ringCursor = 0;
  let vertCursor = 0;
  let triCursor = 0;
  const MANSARD_H = 2.65;
  const relief = { balconies: [], chimneys: [] };
  const wallCol = new THREE.Color();
  const inset = [0, 0];
  const setQuad = (attr, at, x, y, z) => {
    for (let q = at * 4; q < at * 4 + 16; q += 4) {
      attr[q] = x;
      attr[q + 1] = y;
      attr[q + 2] = z;
    }
  };
  const setFac = (attr, at, a, b, c, d) => {
    for (let q = at * 4; q < at * 4 + 16; q += 4) {
      attr[q] = a;
      attr[q + 1] = b;
      attr[q + 2] = c;
      attr[q + 3] = d;
    }
  };
  const quadIndex = (idx, i, v) => {
    idx[i] = v;
    idx[i + 1] = v + 1;
    idx[i + 2] = v + 2;
    idx[i + 3] = v;
    idx[i + 4] = v + 2;
    idx[i + 5] = v + 3;
  };

  // Place de chaque immeuble dans sa tuile, pour le voyage dans le temps (temps-ville.js)
  const immeubles = {
    n: bldgCount, tuile: bldgTileId, tuiles: tilesList.length,
    mur: new Uint32Array(bldgCount), murFin: new Uint32Array(bldgCount), toit: new Uint32Array(bldgCount), toitFin: new Uint32Array(bldgCount),
    h: new Uint8Array(bldgCount), kind: new Uint8Array(bldgCount), x: new Float32Array(bldgCount), z: new Float32Array(bldgCount),
  };
  // Passe 2 : remplissage géométrique par tuile
  for (let b = 0; b < bldgCount; b++) {
    const mOff = metaOffset + b * 8;
    const ringCount = view.getUint8(mOff);
    const hByte = view.getUint8(mOff + 1);
    const hBody = hByte * 0.5;
    const triCount = view.getUint16(mOff + 4, true);
    const vertCount = view.getUint16(mOff + 6, true);

    if (bldgSkip[b]) {
      ringCursor += ringCount;
      vertCursor += vertCount;
      triCursor += triCount;
      continue;
    }

    const tile = tilesList[bldgTileId[b]];
    immeubles.mur[b] = tile.wv;
    immeubles.toit[b] = tile.rv;
    const { wPos, wNorm, wUv, wCol, wFac, wIdx, rPos, rNorm, rUv, rCol, rFac, rIdx } = tile;
    let { wv, wi, rv, ri } = tile;

    let minElev = Infinity;
    let maxElev = -Infinity;
    const sampleStep = Math.max(1, vertCount >> 3);
    for (let k = 0; k < vertCount; k += sampleStep) {
      const e = getParisElevation(vertsQ[(vertCursor + k) * 2] * 0.5, vertsQ[(vertCursor + k) * 2 + 1] * 0.5);
      if (e < minElev) minElev = e;
      if (e > maxElev) maxElev = e;
    }
    const baseElev = minElev === Infinity ? 0 : (minElev + maxElev) * 0.5;
    const yBot = minElev - (minElev > 3.2 ? 6.5 : 0.7);
    const yCornice = baseElev + hBody;

    // Contours, longueur des murs et tronçon le plus long (il donne le type de toit)
    const rings = [];
    let start = vertCursor;
    let main = { len: -1, kind: hBody < 13 ? KIND.ANCIEN : KIND.HAUSSMANN, seed: b & 255, ux: 1, uz: 0 };
    for (let r = 0; r < ringCount; r++) {
      const n = ringCounts[ringCursor++];
      rings.push([start, n]);
      for (let k = 0; k < n; k++) {
        const iA = start + k;
        const iB = start + ((k + 1) % n);
        const dx = (vertsQ[iB * 2] - vertsQ[iA * 2]) * 0.5;
        const dz = (vertsQ[iB * 2 + 1] - vertsQ[iA * 2 + 1]) * 0.5;
        const len = Math.hypot(dx, dz);
        if (len <= main.len) continue;
        const k0 = runStart[iA];
        main = {
          len,
          kind: runs ? runs[k0 + 2] & 7 : main.kind,
          seed: runs ? runs[k0 + 3] : main.seed,
          ux: dx / (len || 1),
          uz: dz / (len || 1),
        };
      }
      start += n;
    }
    const mansard = hasMansard(main.kind) && hBody >= 7;
    const yRoofTop = yCornice + (mansard ? MANSARD_H : hBody < 7 ? 0.6 : 0.9);
    const roofCol = roofColor(main.kind, main.seed);

    // Haut du toit en retrait côté rue et côté cour, au droit des voisins mitoyens
    const top = new Float32Array(vertCount * 2);
    for (const [s, n] of rings) {
      for (let k = 0; k < n; k++) {
        const iP = s + ((k + n - 1) % n);
        const iV = s + k;
        const iN = s + ((k + 1) % n);
        const depth = (i) => (mansard && !(runs && (runs[runStart[i] + 2] >> 3) >= SIDE.MITOYEN) ? 1.05 : 0);
        roofInset(
          inset, vertsQ[iP * 2] * 0.5, vertsQ[iP * 2 + 1] * 0.5, vertsQ[iV * 2] * 0.5, vertsQ[iV * 2 + 1] * 0.5,
          vertsQ[iN * 2] * 0.5, vertsQ[iN * 2 + 1] * 0.5, depth(iP), depth(iV),
        );
        top.set(inset, (iV - vertCursor) * 2);
      }
    }
    // Cour ou angle trop étroit pour ce retrait : on garde un mur droit
    if (mansard) {
      for (let pass = 0; pass < 2; pass++) {
        for (let t = 0; t < triCount; t++) {
          const v = [0, 1, 2].map((q) => roofTris[(triCursor + t) * 3 + q]);
          const area = (at) => {
            const [x0, z0, x1, z1, x2, z2] = v.flatMap(at);
            return (x1 - x0) * (z2 - z0) - (z1 - z0) * (x2 - x0);
          };
          const before = area((i) => [vertsQ[(vertCursor + i) * 2] * 0.5, vertsQ[(vertCursor + i) * 2 + 1] * 0.5]);
          if (before * area((i) => [top[i * 2], top[i * 2 + 1]]) > 0) continue;
          for (const i of v) {
            top[i * 2] = vertsQ[(vertCursor + i) * 2] * 0.5;
            top[i * 2 + 1] = vertsQ[(vertCursor + i) * 2 + 1] * 0.5;
          }
        }
      }
    }
    const inside = (x, z) => {
      let hit = false;
      for (const [s, n] of rings) {
        for (let k = 0, j = n - 1; k < n; j = k++) {
          const x0 = vertsQ[(s + k) * 2] * 0.5;
          const z0 = vertsQ[(s + k) * 2 + 1] * 0.5;
          const x1 = vertsQ[(s + j) * 2] * 0.5;
          const z1 = vertsQ[(s + j) * 2 + 1] * 0.5;
          if ((z0 > z) !== (z1 > z) && x < ((x1 - x0) * (z - z0)) / (z1 - z0) + x0) hit = !hit;
        }
      }
      return hit;
    };

    for (const [s, n] of rings) {
      for (let k = 0; k < n; k++) {
        const iA = s + k;
        const iB = s + ((k + 1) % n);
        const ax = vertsQ[iA * 2] * 0.5;
        const az = vertsQ[iA * 2 + 1] * 0.5;
        const dx = vertsQ[iB * 2] * 0.5 - ax;
        const dz = vertsQ[iB * 2 + 1] * 0.5 - az;
        const segLen = Math.hypot(dx, dz);
        if (segLen < 0.08) continue;
        const nx = -dz / segLen;
        const nz = dx / segLen;
        const tax = top[(iA - vertCursor) * 2];
        const taz = top[(iA - vertCursor) * 2 + 1];
        const tdx = top[(iB - vertCursor) * 2] - tax;
        const tdz = top[(iB - vertCursor) * 2 + 1] - taz;
        const back = Math.max(0, (ax - tax) * nx + (az - taz) * nz);
        const slope = Math.hypot(back, yRoofTop - yCornice);

        const count = runs ? runs[runStart[iA]] : 1;
        for (let q = 0; q < count; q++) {
          const at = runStart[iA] + 1 + q * 3;
          const kind = runs ? runs[at + 1] & 7 : main.kind;
          const side = runs ? runs[at + 1] >> 3 : SIDE.RUE;
          const seed = runs ? runs[at + 2] : main.seed;
          const f0 = runs ? runs[at] / 255 : 0;
          const f1 = runs && q + 1 < count ? runs[at + 3] / 255 : 1;
          const len = segLen * (f1 - f0);
          const x0 = ax + dx * f0;
          const z0 = az + dz * f0;
          const x1 = ax + dx * f1;
          const z1 = az + dz * f1;
          const { floors, bays } = wallGrid(kind, hBody, len);
          wallColor(kind, seed, wallCol);
          const shade = side === SIDE.COUR ? 240 : 255;

          if (side !== SIDE.CACHE) {
            wPos.set([x0, yBot, z0, x1, yBot, z1, x1, yCornice, z1, x0, yCornice, z0], wv * 3);
            setQuad(wNorm, wv, nx * 127, 0, nz * 127);
            setQuad(wCol, wv, wallCol.r * shade, wallCol.g * shade, wallCol.b * shade);
            setFac(wFac, wv, floors, hByte, kind | (side << 3), seed);
            // Pan trop court pour une fenêtre : pierre nue (u négatif)
            const u0 = bays ? 0 : -len / 2.7 - 0.001;
            const u1 = bays || -0.001;
            const v0 = yBot - baseElev;
            wUv.set([u0, v0, u1, v0, u1, hBody, u0, hBody], wv * 2);
            quadIndex(wIdx, wi, wv);
            wi += 6;
            wv += 4;
          }

          // Brisis : lucarnes alignées sur les fenêtres
          const zinc = mansard && side < SIDE.MITOYEN;
          rPos.set([
            x0, yCornice, z0, x1, yCornice, z1,
            tax + tdx * f1, yRoofTop, taz + tdz * f1, tax + tdx * f0, yRoofTop, taz + tdz * f0,
          ], rv * 3);
          setQuad(rNorm, rv, (nx * (yRoofTop - yCornice) * 127) / slope, (back * 127) / slope, (nz * (yRoofTop - yCornice) * 127) / slope);
          const col = zinc ? roofColor(kind <= KIND.ENTRE_DEUX_GUERRES ? kind : main.kind, seed) : wallCol;
          setQuad(rCol, rv, col.r * 255, col.g * 255, col.b * 255);
          const dormers = zinc && bays > 0 && kind <= KIND.ENTRE_DEUX_GUERRES && back > 0.5 && seed % 7 !== 0;
          setFac(rFac, rv, zinc ? (dormers ? ROOF_LAYER.LUCARNE : ROOF_LAYER.ZINC) : ROOF_LAYER.ENDUIT, 0, 0, seed);
          const uMax = dormers ? bays : len / 2.7;
          rUv.set([0, 0, uMax, 0, uMax, 1, 0, 1], rv * 2);
          quadIndex(rIdx, ri, rv);
          ri += 6;
          rv += 4;

          if (side !== SIDE.RUE || kind > KIND.ENTRE_DEUX_GUERRES || len < 6) continue;
          const angle = Math.atan2(nx, nz);
          // Souches de cheminées sur les murs mitoyens, perpendiculaires à la rue
          for (let c = 0; mansard && c < 2; c++) {
            if (c === 1 && seed % 3 === 0) break;
            const deep = 3.4 + c * 5.2;
            const cx = x0 + (dx / segLen) * 0.5 - nx * deep;
            const cz = z0 + (dz / segLen) * 0.5 - nz * deep;
            if (!inside(cx, cz) || !inside(cx - nx * 1.8, cz - nz * 1.8)) break;
            relief.chimneys.push({
              x: cx, y: yRoofTop - 0.2, z: cz, angle, h: 1.5 + (seed % 5) * 0.22, len: 2 + ((seed >> 2) % 4) * 0.45, shade: 0.72 + ((seed >> 4) % 4) * 0.09,
            });
          }
          // Balcons filants du 2e et du dernier étage (mêmes règles que la façade dessinée)
          if (kind === KIND.HAUSSMANN && floors > 3 && bays) {
            const high = balconyFloor(seed, floors);
            const fh = (hBody - 4.1) / floors;
            relief.balconies.push({
              x: (x0 + x1) / 2, z: (z0 + z1) / 2, angle, bays, step: len / bays,
              levels: [2, high].map((f) => baseElev + 4.1 + (f - 1) * fh + 0.12), tint: wallCol.clone(),
            });
          }
        }
      }
    }

    // Terrasson : joints du zinc dans le sens du plus long mur
    const capBase = rv;
    for (let k = 0; k < vertCount; k++, rv++) {
      const px = top[k * 2];
      const pz = top[k * 2 + 1];
      rPos.set([px, yRoofTop, pz], rv * 3);
      rNorm[rv * 4 + 1] = 127;
      rCol.set([roofCol.r * 255, roofCol.g * 255, roofCol.b * 255], rv * 4);
      rFac.set([mansard ? ROOF_LAYER.TERRASSON : ROOF_LAYER.GRAVIER, 1, 0, main.seed], rv * 4);
      rUv.set([(px * main.uz - pz * main.ux) / 4.8, (px * main.ux + pz * main.uz) / 4.8], rv * 2);
    }

    for (let t = 0; t < triCount; t++, triCursor++) {
      const t0 = roofTris[triCursor * 3];
      const t1 = roofTris[triCursor * 3 + 1];
      const t2 = roofTris[triCursor * 3 + 2];
      const x0 = vertsQ[(vertCursor + t0) * 2];
      const z0 = vertsQ[(vertCursor + t0) * 2 + 1];
      const x1 = vertsQ[(vertCursor + t1) * 2];
      const z1 = vertsQ[(vertCursor + t1) * 2 + 1];
      const x2 = vertsQ[(vertCursor + t2) * 2];
      const z2 = vertsQ[(vertCursor + t2) * 2 + 1];
      const up = (z1 - z0) * (x2 - x0) - (x1 - x0) * (z2 - z0) >= 0;
      rIdx[ri++] = capBase + t0;
      rIdx[ri++] = capBase + (up ? t1 : t2);
      rIdx[ri++] = capBase + (up ? t2 : t1);
    }

    Object.assign(tile, { wv, wi, rv, ri });
    immeubles.murFin[b] = wv;
    immeubles.toitFin[b] = rv;
    immeubles.h[b] = hByte;
    immeubles.kind[b] = main.kind;
    immeubles.x[b] = vertsQ[vertCursor * 2] * 0.5;
    immeubles.z[b] = vertsQ[vertCursor * 2 + 1] * 0.5;
    vertCursor += vertCount;
  }

  const { walls: matWalls, roofs: matRoofs } = murs ? { walls: murs, roofs: toits } : createFacadeMaterials();
  const toGeometry = (pos, norm, uv, col, fac, idx, nv, ni) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, nv * 3), 3));
    geo.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(norm.slice(0, nv * 4), 4), 3, 0, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv.slice(0, nv * 2), 2));
    geo.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(col.slice(0, nv * 4), 4), 3, 0, true));
    geo.setAttribute('aFac', new THREE.BufferAttribute(fac.slice(0, nv * 4), 4));
    geo.setIndex(new THREE.BufferAttribute(idx.slice(0, ni), 1));
    geo.computeBoundingSphere();
    return geo;
  };

  const group = new THREE.Group();
  group.name = 'ParisOsmBuildings';

  let totalWallTris = 0;
  let totalRoofTrisOut = 0;
  const osmBuildingTiles = [];

  for (let i = 0; i < tilesList.length; i++) {
    const t = tilesList[i];
    if (t.wi === 0 && t.ri === 0) continue;

    let wallsMesh = null;
    if (t.wi > 0) {
      const wallGeo = toGeometry(t.wPos, t.wNorm, t.wUv, t.wCol, t.wFac, t.wIdx, t.wv, t.wi);
      wallsMesh = new THREE.Mesh(wallGeo, matWalls);
      wallsMesh.receiveShadow = true;
      wallsMesh.castShadow = false;
      wallsMesh.frustumCulled = true;
      group.add(wallsMesh);
      totalWallTris += t.wi / 3;
    }

    let roofsMesh = null;
    if (t.ri > 0) {
      const roofGeo = toGeometry(t.rPos, t.rNorm, t.rUv, t.rCol, t.rFac, t.rIdx, t.rv, t.ri);
      roofsMesh = new THREE.Mesh(roofGeo, matRoofs);
      roofsMesh.receiveShadow = false;
      roofsMesh.castShadow = false;
      roofsMesh.frustumCulled = true;
      group.add(roofsMesh);
      totalRoofTrisOut += t.ri / 3;
    }

    osmBuildingTiles.push({ id: t.id, cx: t.cx, cz: t.cz, wallsMesh, roofsMesh });
  }

  group.userData.osmBuildingTiles = osmBuildingTiles;
  group.userData.immeubles = immeubles;
  return { group, matWalls, matRoofs, relief, bldgCount, wallTris: totalWallTris, roofTris: totalRoofTrisOut };
}

/**
 * Construit les BufferGeometry fusionnés du vrai réseau routier & des ponts 3D OSM de Paris
 * (grands boulevards/avenues + rues de quartier/piétonnes + pastilles carrefours + tabliers & parapets pierre des ponts).
 */
export function buildOsmStreetsGroup(buffer, { matMajorRoad, matBridgeStone = null }) {
  const view = new DataView(buffer);
  const magic = view.getUint32(0, true);
  if (magic !== 0x31534f50) {
    throw new Error(`Format paris-osm-streets.bin invalide (0x${magic.toString(16)})`);
  }

  const wayCount = view.getUint32(4, true);
  const totalPts = view.getUint32(8, true);

  let offset = 16;
  const hdrOffset = offset;
  offset += wayCount * 4;
  const ptsQ = new Int16Array(buffer, offset, totalPts * 2);

  const major = { pos: [], uv: [], idx: [], vc: 0 };
  const minor = { pos: [], uv: [], idx: [], vc: 0 };
  const stone = { pos: [], norm: [], uv: [], idx: [], vc: 0 };
  // Registre des nœuds de carrefours & jonctions en T pour souder proprement tout le réseau en 1 seul draw call
  const junctions = new Map();

  // Masque de l'octogone Place de la Concorde (voirie ordonnée & esplanade granit gérées dans paris-world.js)
  const CONC_CX = -1738.3;
  const CONC_CZ = -248.3;
  const CONC_COS = Math.cos(-0.442);
  const CONC_SIN = Math.sin(-0.442);
  function isInsideConcordeOctagon(x, z) {
    const dx = x - CONC_CX;
    const dz = z - CONC_CZ;
    const lx = Math.abs(dx * CONC_COS - dz * CONC_SIN);
    const lz = Math.abs(dx * CONC_SIN + dz * CONC_COS);
    return lx < 120 && lz < 106 && (lx + lz) < 192;
  }

  function emitStoneQuad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, uLen) {
    const base = stone.vc;
    stone.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
    for (let k = 0; k < 4; k++) stone.norm.push(nx, ny, nz);
    stone.uv.push(0, 0, uLen, 0, uLen, 1, 0, 1);
    stone.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    stone.vc += 4;
  }

  let ptCursor = 0;
  let bridgeCount = 0;
  const pontsOsm = []; // axe et hauteur des tabliers, pour les arches (seine-arches.js)
  for (let w = 0; w < wayCount; w++) {
    const ptCount = view.getUint16(hdrOffset + w * 4, true);
    const rcls = view.getUint8(hdrOffset + w * 4 + 2);
    const flags = view.getUint8(hdrOffset + w * 4 + 3);
    const isBridge = Boolean(flags & 1);
    const isOneway = Boolean(flags & 2);
    if (isBridge) bridgeCount++;
    const baseHalfW = isBridge
      ? (BRIDGE_HALF_WIDTHS[rcls] || 6.2)
      : (ROAD_HALF_WIDTHS[rcls] || 2.8) * (isOneway ? 0.78 : 1.0);
    const halfW = baseHalfW;
    // Seuls les grands boulevards & avenues primaires (rcls === 0) portent les pointillés blancs ;
    // toutes les rues secondaires / courbes serrées / ponts portent un enrobé parisien uniforme sans cassure !
    const isMajor = rcls === 0 && !isBridge;
    const bucket = isMajor ? major : minor;
    const yOff = isBridge ? 0.066 : isMajor ? 0.064 : rcls === 1 ? 0.056 : 0.048;
    const uvScale = isMajor ? 26.0 : 18.0;

    // Extraire les sommets d'origine du tronçon
    const origPts = [];
    for (let k = 0; k < ptCount; k++) {
      const qx = ptsQ[(ptCursor + k) * 2];
      const qz = ptsQ[(ptCursor + k) * 2 + 1];
      origPts.push({ qx, qz, x: qx * 0.5, z: qz * 0.5 });
    }
    ptCursor += ptCount;

    if (origPts.length < 2) continue;
    // Passerelle Senghor : tronçons isolés au milieu du fleuve, sans culée ; le tablier entier est tracé par ailleurs
    if (isBridge && [origPts[0], origPts[origPts.length - 1]].every((p) => Math.hypot(p.x + 1486, p.z - 166) < 42)) continue;

    // Prolonge la chaussée des 2 culées de +4,5 m dans le quai (zéro trou d'eau), tout en arrêtant les parapets pierre exactement au bord du quai !
    const extPts = origPts.slice();
    if (isBridge) {
      const p0 = origPts[0];
      const p1 = origPts[1];
      const d0 = Math.hypot(p1.x - p0.x, p1.z - p0.z) || 1;
      const sx0 = p0.x - ((p1.x - p0.x) / d0) * 4.5;
      const sz0 = p0.z - ((p1.z - p0.z) / d0) * 4.5;
      extPts.unshift({
        x: sx0,
        z: sz0,
        qx: Math.round(sx0 * 2),
        qz: Math.round(sz0 * 2),
      });
      const pn = origPts[origPts.length - 1];
      const pm = origPts[origPts.length - 2];
      const dn = Math.hypot(pn.x - pm.x, pn.z - pm.z) || 1;
      const sx1 = pn.x + ((pn.x - pm.x) / dn) * 4.5;
      const sz1 = pn.z + ((pn.z - pm.z) / dn) * 4.5;
      extPts.push({
        x: sx1,
        z: sz1,
        qx: Math.round(sx1 * 2),
        qz: Math.round(sz1 * 2),
      });
    }

    // Subdiviser les ponts finement (<= 9 m pour arche courbe fluide) et les rues longues (<= 30 m pour collines)
    const maxStep = isBridge ? 9.0 : 30.0;
    const raw = [];
    for (let k = 0; k < extPts.length; k++) {
      const { qx, qz, x: px, z: pz } = extPts[k];

      // Enregistrer carrefours, raccords en T ET virages intérieurs > 20° (pour souder chaque courbe sans encoche !)
      const isEnd = k === 0 || k === extPts.length - 1;
      let isSharpBend = false;
      if (!isEnd && !isBridge) {
        const prevP = extPts[k - 1];
        const nextP = extPts[k + 1];
        const ax = px - prevP.x;
        const az = pz - prevP.z;
        const bx = nextP.x - px;
        const bz = nextP.z - pz;
        const la = Math.hypot(ax, az);
        const lb = Math.hypot(bx, bz);
        if (la > 0.1 && lb > 0.1 && (ax * bx + az * bz) / (la * lb) < 0.94) {
          isSharpBend = true;
        }
      }
      if (!isBridge || isEnd) {
        const jKey = (qx + 32768) * 65536 + (qz + 32768);
        let jEntry = junctions.get(jKey);
        if (!jEntry) {
          jEntry = { x: px, z: pz, count: isSharpBend ? 2 : 1, maxHalfW: halfW, isMajor, isEnd };
          junctions.set(jKey, jEntry);
        } else {
          jEntry.count += isSharpBend ? 2 : 1;
          if (halfW > jEntry.maxHalfW) jEntry.maxHalfW = halfW;
          if (isMajor) jEntry.isMajor = true;
          if (isEnd) jEntry.isEnd = true;
        }
      }

      if (k > 0) {
        const prev = raw[raw.length - 1];
        const segLen = Math.hypot(px - prev.x, pz - prev.z);
        if (segLen > maxStep) {
          const steps = Math.ceil(segLen / maxStep);
          for (let s = 1; s < steps; s++) {
            const t = s / steps;
            raw.push({ x: prev.x + (px - prev.x) * t, z: prev.z + (pz - prev.z) * t });
          }
        }
      }
      raw.push({ x: px, z: pz });
    }

    if (raw.length < 2) continue;
    // Petit pont du parc Monceau : modélisé dans monuments/parc-monceau.js
    if (isBridge && Math.hypot(raw[0].x + 2555, raw[0].z + 1814) < 14) continue;

    // Longueur totale du pont pour calculer son arche parabolique douce (raccord 100 % affleurant à t=0 et t=1 !)
    let totalBridgeLen = 0;
    if (isBridge) {
      for (let i = 1; i < raw.length; i++) {
        totalBridgeLen += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
      }
    }
    const maxArch = isBridge ? (totalBridgeLen >= 22 ? 7.1 : 1.8) : 0; // ancien profil, sur lequel les hauteurs de circulation ont été relevées
    const milieuPont = raw[raw.length >> 1];
    const hautPont = isBridge ? sommet(totalBridgeLen, milieuPont.x, milieuPont.z) : 0;
    const profils = { ancien: [], neuf: [] };

    // Calcul des normales moyennées avec compensation d'onglet maîtrisée (miter <= 1,16× + pastille arrondie aux virages)
    const nPts = raw.length;
    const vStart = bucket.vc;
    let accum = 0;
    const bridgeFrames = isBridge ? [] : null;

    for (let i = 0; i < nPts; i++) {
      const p = raw[i];
      if (i > 0) accum += Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z);

      let t0x = 0;
      let t0z = 0;
      let t1x = 0;
      let t1z = 0;
      let hasPrev = false;
      let hasNext = false;
      if (i > 0) {
        const dx = p.x - raw[i - 1].x;
        const dz = p.z - raw[i - 1].z;
        const l = Math.hypot(dx, dz);
        if (l > 1e-4) {
          t0x = dx / l;
          t0z = dz / l;
          hasPrev = true;
        }
      }
      if (i < nPts - 1) {
        const dx = raw[i + 1].x - p.x;
        const dz = raw[i + 1].z - p.z;
        const l = Math.hypot(dx, dz);
        if (l > 1e-4) {
          t1x = dx / l;
          t1z = dz / l;
          hasNext = true;
        }
      }
      const tx = t0x + t1x;
      const tz = t0z + t1z;
      const tl = Math.hypot(tx, tz);
      let nx = 0;
      let nz = 1;
      let miterScale = 1.0;
      if (tl > 1e-4) {
        nx = -tz / tl;
        nz = tx / tl;
        if (hasPrev && hasNext) {
          const dot = Math.max(-0.5, Math.min(1.0, t0x * t1x + t0z * t1z));
          const cosHalf = Math.sqrt(Math.max(0.25, (1.0 + dot) * 0.5));
          miterScale = Math.min(1.16, 1.0 / cosHalf);
        }
      } else if (hasPrev) {
        nx = -t0z;
        nz = t0x;
      } else if (hasNext) {
        nx = -t1z;
        nz = t1x;
      }

      const wOff = halfW * miterScale;
      const lx = p.x - nx * wOff;
      const lz = p.z - nz * wOff;
      const rx = p.x + nx * wOff;
      const rz = p.z + nz * wOff;

      const uBridge = isBridge && totalBridgeLen > 1 ? Math.max(0, Math.min(1, accum / totalBridgeLen)) : 0;
      const archLift = isBridge && totalBridgeLen > 1 ? dos(accum, totalBridgeLen, hautPont) : 0;
      const yL = getParisElevation(lx, lz) + yOff + archLift;
      const yR = getParisElevation(rx, rz) + yOff + archLift;

      bucket.pos.push(lx, yL, lz, rx, yR, rz);
      const vCoord = accum / uvScale;
      bucket.uv.push(0, vCoord, 1, vCoord);

      if (bridgeFrames) {
        const sol = (yL + yR) * 0.5 - archLift;
        profils.ancien.push([accum, sol + Math.pow(Math.max(0, Math.sin(uBridge * Math.PI)), 0.30) * maxArch]);
        profils.neuf.push([accum, sol + archLift]);
        bridgeFrames.push({
          x: p.x,
          z: p.z,
          nx,
          nz,
          wIn: halfW * miterScale,
          wParIn: (halfW + 0.55) * miterScale,
          wOut: (halfW + 1.15) * miterScale,
          y: (yL + yR) * 0.5,
        });
      }

      if (i < nPts - 1) {
        const nextP = raw[i + 1];
        const midX = (p.x + nextP.x) * 0.5;
        const midZ = (p.z + nextP.z) * 0.5;
        const skipConcorde = !isBridge && isInsideConcordeOctagon(midX, midZ);
        const skipAlex3Deck = isBridge && Math.hypot(midX + 2301, midZ + 27) < 76;
        const skipConcordeBridgeDeck = isBridge && Math.hypot(midX + 1859, midZ - 2.7) < 76;
        const skipPontNeufDeck = isBridge && Math.hypot(midX + 258.75, midZ - 678.25) < 145;
        const skipPontRoyalDeck = isBridge && Math.hypot(midX + 1103.75, midZ - 363.35) < 68;
        if (!skipConcorde && !skipAlex3Deck && !skipConcordeBridgeDeck && !skipPontNeufDeck && !skipPontRoyalDeck) {
          const base = vStart + i * 2;
          bucket.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        }
      }
    }
    bucket.vc += nPts * 2;
    if (isBridge) declarePont({ axe: raw.map((p) => [p.x, p.z]), ...profils, large: halfW + 1.15 });

    // Tablier 3D en pierre + trottoirs + doubles parapets sur toute l'arche du pont OSM (arrêtés proprement au bord du quai !)
    // Exceptions : Bir-Hakeim (bir-hakeim.js), Alexandre-III (pont-alexandre-iii.js), Pont de la Concorde (pont-concorde-hd.js)
    // et Pont-Neuf (pont-neuf-hd.js) possèdent leur propre architecture haute fidélité.
    const midBridgeFrame = bridgeFrames && bridgeFrames.length ? bridgeFrames[bridgeFrames.length >> 1] : null;
    const isBirHakeimBridge = midBridgeFrame && Math.hypot(midBridgeFrame.x + 4200, midBridgeFrame.z - 857) < 42;
    const isAlexandre3Bridge = midBridgeFrame && Math.hypot(midBridgeFrame.x + 2301, midBridgeFrame.z + 27) < 42;
    const isConcordeBridge = midBridgeFrame && Math.hypot(midBridgeFrame.x + 1859, midBridgeFrame.z - 2.7) < 42;
    const isPontNeufBridge = midBridgeFrame && Math.hypot(midBridgeFrame.x + 258.75, midBridgeFrame.z - 678.25) < 145;
    const isPontRoyalBridge = midBridgeFrame && Math.hypot(midBridgeFrame.x + 1103.75, midBridgeFrame.z - 363.35) < 42;
    if (bridgeFrames && matBridgeStone && !isBirHakeimBridge && !isAlexandre3Bridge && !isConcordeBridge && !isPontNeufBridge && !isPontRoyalBridge) {
      pontsOsm.push(bridgeFrames);
      const deckThick = 0.78;
      const parapetH = rcls === 4 ? 0.88 : 1.02;
      const iStart = bridgeFrames.length >= 4 ? 1 : 0;
      const iEnd = bridgeFrames.length >= 4 ? bridgeFrames.length - 2 : bridgeFrames.length - 1;
      for (let i = iStart; i < iEnd; i++) {
        const A = bridgeFrames[i];
        const B = bridgeFrames[i + 1];
        const segLen = Math.hypot(B.x - A.x, B.z - A.z);
        if (segLen < 0.15) continue;
        const uLen = segLen / 8.0;
        const fnx = (A.nx + B.nx) * 0.5;
        const fnz = (A.nz + B.nz) * 0.5;
        const fl = Math.hypot(fnx, fnz) || 1;
        const ux = fnx / fl;
        const uz = fnz / fl;

        for (const side of [-1, 1]) {
          const axIn = A.x + side * A.nx * A.wIn;
          const azIn = A.z + side * A.nz * A.wIn;
          const bxIn = B.x + side * B.nx * B.wIn;
          const bzIn = B.z + side * B.nz * B.wIn;

          const axPI = A.x + side * A.nx * A.wParIn;
          const azPI = A.z + side * A.nz * A.wParIn;
          const bxPI = B.x + side * B.nx * B.wParIn;
          const bzPI = B.z + side * B.nz * B.wParIn;

          const axOut = A.x + side * A.nx * A.wOut;
          const azOut = A.z + side * A.nz * A.wOut;
          const bxOut = B.x + side * B.nx * B.wOut;
          const bzOut = B.z + side * B.nz * B.wOut;

          const ayDeck = A.y - 0.03;
          const byDeck = B.y - 0.03;
          const ayBot = A.y - deckThick;
          const byBot = B.y - deckThick;
          const ayTop = A.y + parapetH;
          const byTop = B.y + parapetH;

          // Bande trottoir pierre entre chaussée et parapet
          emitStoneQuad(
            axIn, ayDeck, azIn,
            axPI, ayDeck, azPI,
            bxPI, byDeck, bzPI,
            bxIn, byDeck, bzIn,
            0, 1, 0, uLen
          );
          // Couronnement supérieur du parapet
          emitStoneQuad(
            axPI, ayTop, azPI,
            axOut, ayTop, azOut,
            bxOut, byTop, bzOut,
            bxPI, byTop, bzPI,
            0, 1, 0, uLen
          );
          // Flanc extérieur continu (tablier + parapet)
          emitStoneQuad(
            axOut, ayBot, azOut,
            bxOut, byBot, bzOut,
            bxOut, byTop, bzOut,
            axOut, ayTop, azOut,
            side * ux, 0, side * uz, uLen
          );
          // Flanc intérieur du parapet
          emitStoneQuad(
            bxPI, byDeck, bzPI,
            axPI, ayDeck, azPI,
            axPI, ayTop, azPI,
            bxPI, byTop, bzPI,
            -side * ux, 0, -side * uz, uLen
          );
        }
      }
    }
  }

  // Construction des pastilles d'enrobé soudant tous les carrefours & raccords en T (1 seul draw call pour tout Paris)
  const junc = { pos: [], uv: [], idx: [], vc: 0 };
  const DISC_SEGS = 10;
  const discCos = new Float32Array(DISC_SEGS);
  const discSin = new Float32Array(DISC_SEGS);
  for (let s = 0; s < DISC_SEGS; s++) {
    const a = (s / DISC_SEGS) * Math.PI * 2;
    discCos[s] = Math.cos(a);
    discSin[s] = Math.sin(a);
  }

  for (const j of junctions.values()) {
    const isCross = j.count >= 2;
    if (!isCross && !j.isEnd) continue;
    if (isInsideConcordeOctagon(j.x, j.z)) continue;
    const rad = isCross ? j.maxHalfW * 0.99 : j.maxHalfW * 0.92;
    const yOff = isCross ? 0.068 : (j.isMajor ? 0.066 : 0.054);
    const cy = getParisElevation(j.x, j.z) + yOff;
    const cIdx = junc.vc;

    junc.pos.push(j.x, cy, j.z);
    junc.uv.push(0.5, 0.5);
    for (let s = 0; s < DISC_SEGS; s++) {
      const vx = j.x + discCos[s] * rad;
      const vz = j.z + discSin[s] * rad;
      const vy = getParisElevation(vx, vz) + yOff;
      junc.pos.push(vx, vy, vz);
      junc.uv.push(0.5 + discCos[s] * 0.5, 0.5 + discSin[s] * 0.5);
    }
    for (let s = 0; s < DISC_SEGS; s++) {
      const next = (s + 1) % DISC_SEGS;
      junc.idx.push(cIdx, cIdx + 1 + next, cIdx + 1 + s);
    }
    junc.vc += 1 + DISC_SEGS;
  }

  const group = new THREE.Group();
  group.name = 'ParisOsmStreets';
  group.userData.ponts = pontsOsm;

  if (major.idx.length > 0) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(major.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(major.uv, 2));
    geo.setIndex(major.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, matMajorRoad);
    mesh.name = 'ParisOsmMajorRoads';
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (minor.idx.length > 0) {
    const matMinorRoad = new THREE.MeshStandardMaterial({
      map: createMinorStreetTexture(),
      roughness: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(minor.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(minor.uv, 2));
    geo.setIndex(minor.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, matMinorRoad);
    mesh.name = 'ParisOsmMinorRoads';
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (junc.idx.length > 0) {
    const matJunctionRoad = new THREE.MeshStandardMaterial({
      map: createJunctionAsphaltTexture(),
      roughness: 0.9,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -3,
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(junc.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(junc.uv, 2));
    geo.setIndex(junc.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, matJunctionRoad);
    mesh.name = 'ParisOsmJunctions';
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  if (stone.idx.length > 0 && matBridgeStone) {
    const matDoubleStone = matBridgeStone.clone();
    matDoubleStone.side = THREE.DoubleSide;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(stone.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(stone.norm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(stone.uv, 2));
    geo.setIndex(stone.idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, matDoubleStone);
    mesh.name = 'ParisOsmBridgeStone';
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return { group, wayCount, bridgeCount };
}

/**
 * Télécharge en parallèle les 3 fichiers binaires OSM de Paris (bâtiments, rues/ponts & Seine/eau).
 */
export async function fetchParisOsmAssets() {
  const [bldgRes, stRes, watRes, voirieRes, lampesRes, facadesRes] = await Promise.all([
    fetch('./data/paris-osm-buildings.bin'),
    fetch('./data/paris-osm-streets.bin'),
    fetch('./data/paris-osm-water.bin').catch(() => null),
    fetch('./data/paris-voirie.bin?v=20261229g').catch(() => null),
    fetch('./data/paris-lampes.bin?v=20261231a').catch(() => null),
    fetch('./data/paris-facades.bin').catch(() => null),
  ]);
  if (!bldgRes.ok || !stRes.ok) {
    throw new Error(`Impossible de charger les données OSM (${bldgRes.status} / ${stRes.status})`);
  }
  const [buildingsBuf, streetsBuf, waterBuf, voirieBuf, lampesBuf, facadesBuf] = await Promise.all([
    bldgRes.arrayBuffer(),
    stRes.arrayBuffer(),
    watRes && watRes.ok ? watRes.arrayBuffer() : Promise.resolve(null),
    voirieRes && voirieRes.ok ? voirieRes.arrayBuffer() : Promise.resolve(null),
    lampesRes && lampesRes.ok ? lampesRes.arrayBuffer() : Promise.resolve(null),
    facadesRes && facadesRes.ok ? facadesRes.arrayBuffer() : Promise.resolve(null),
  ]);
  return { buildingsBuf: retoucheImmeubles(buildingsBuf), streetsBuf, waterBuf, voirieBuf, lampesBuf, facadesBuf };
}
