import * as THREE from 'three';
import { getParisElevation } from './paris-data.js';

/**
 * ============================================================================
 * CHAUSSÉES & TROTTOIRS RÉELS DE PARIS (Plan de voirie, Ville de Paris, ODbL)
 * data/paris-voirie.bin : contours exacts des chaussées, trottoirs, terre-pleins,
 * aires mixtes, escaliers et passages piétons, découpés en tuiles de 1200 m.
 * Fichier produit par scripts/carte-ville/
 * Coût : 1 draw call par tuile visible, + 1 pour le marquage au sol à moins de 1,3 km.
 * ============================================================================
 */

const MAGIC = 0x32564f50; // 'POV2'
const TILE = 1200;
const VERT_SCALE = 0.05;
const MARK_SCALE = 0.2;
const MARKS_MAX_DIST = 1300;

// Couleur et hauteur au-dessus du relief : chaussée, trottoir, aire mixte / escalier, pelouse
const LAYERS = [
  { color: new THREE.Color(0x3d4047), y: 0.055 },
  { color: new THREE.Color(0x96928b), y: 0.1 },
  { color: new THREE.Color(0x857c70), y: 0.09 },
  { color: new THREE.Color(0x54703c), y: 0.08 },
];
const MARK_Y = 0.075;
const DASH_LEN = 3;
const DASH_STEP = 10;
const DASH_HALF_W = 0.09;

function createGrainTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f0f0f0';
  ctx.fillRect(0, 0, 128, 128);
  let seed = 7;
  for (let i = 0; i < 1500; i++) {
    seed = (seed * 16807) % 2147483647;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(seed % 128, (seed >> 9) % 128, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Bandes blanches des passages piétons : 0,5 m de blanc, 0,5 m de vide
function createStripeTexture() {
  // Blanc partout, seule l'opacité varie : les bandes restent blanches à distance
  const data = new Uint8Array(64 * 4);
  for (let i = 0; i < 64; i++) data.set([233, 231, 224, i < 32 ? 255 : 0], i * 4);
  const tex = new THREE.DataTexture(data, 64, 1);
  tex.generateMipmaps = true;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function upNormals(count) {
  const n = new Int8Array(count * 3);
  for (let i = 1; i < n.length; i += 3) n[i] = 127;
  return new THREE.BufferAttribute(n, 3, true);
}

export function buildParisVoirieGroup(buffer) {
  const head = new Uint32Array(buffer, 0, 6);
  if (head[0] !== MAGIC) {
    throw new Error(`Format paris-voirie.bin invalide (0x${head[0].toString(16)})`);
  }
  const [, tileCount, crossingCount, lineCount, linePtCount] = head;
  const view = new DataView(buffer);
  const tileHeader = 8 + LAYERS.length * 8;
  let offset = 24 + tileCount * tileHeader;

  const group = new THREE.Group();
  group.name = 'ParisVoirie';

  const matGround = new THREE.MeshStandardMaterial({
    map: createGrainTexture(),
    vertexColors: true,
    roughness: 0.93,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  const markTiles = new Map();
  let triangles = 0;

  for (let t = 0; t < tileCount; t++) {
    const h = 24 + t * tileHeader;
    const x0 = view.getInt32(h, true);
    const z0 = view.getInt32(h + 4, true);
    let nVerts = 0;
    let nTris = 0;
    for (let l = 0; l < LAYERS.length; l++) {
      nVerts += view.getUint32(h + 8 + l * 8, true);
      nTris += view.getUint32(h + 12 + l * 8, true);
    }
    const pos = new Float32Array(nVerts * 3);
    const uv = new Float32Array(nVerts * 2);
    const col = new Uint8Array(nVerts * 3);
    const idx = nVerts > 65535 ? new Uint32Array(nTris * 3) : new Uint16Array(nTris * 3);
    let v = 0;
    let i = 0;
    for (let l = 0; l < LAYERS.length; l++) {
      const { color, y } = LAYERS[l];
      const lv = view.getUint32(h + 8 + l * 8, true);
      const lt = view.getUint32(h + 12 + l * 8, true);
      const q = new Int16Array(buffer, offset, lv * 2);
      offset += lv * 4;
      const tri = new Uint16Array(buffer, offset, lt * 3);
      offset += lt * 6;
      offset += offset % 4;
      const base = v;
      for (let k = 0; k < lv; k++, v++) {
        const lx = q[k * 2] * VERT_SCALE;
        const lz = q[k * 2 + 1] * VERT_SCALE;
        const x = x0 + lx;
        const z = z0 + lz;
        pos[v * 3] = x;
        pos[v * 3 + 1] = getParisElevation(x, z) + y;
        pos[v * 3 + 2] = z;
        uv[v * 2] = lx / 6;
        uv[v * 2 + 1] = lz / 6;
        col[v * 3] = color.r * 255;
        col[v * 3 + 1] = color.g * 255;
        col[v * 3 + 2] = color.b * 255;
      }
      for (let k = 0; k < tri.length; k++) idx[i++] = tri[k] + base;
    }
    triangles += nTris;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', upNormals(nVerts));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, matGround);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  }

  // --- MARQUAGE AU SOL : passages piétons & lignes axiales discontinues ---
  const marksAt = (x, z) => {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    let m = markTiles.get(key);
    if (!m) markTiles.set(key, (m = { pos: [], uv: [] }));
    return m;
  };
  const pushQuad = (c, u0, u1) => {
    const m = marksAt(c[0], c[1]);
    for (let k = 0; k < 4; k++) {
      const x = c[k * 2];
      const z = c[k * 2 + 1];
      m.pos.push(x, getParisElevation(x, z) + MARK_Y, z);
      m.uv.push(k === 1 || k === 2 ? u1 : u0, 0.5);
    }
  };

  const crossings = new Int16Array(buffer, offset, crossingCount * 8);
  offset += crossingCount * 16;
  const c = new Array(8);
  for (let k = 0; k < crossingCount; k++) {
    for (let j = 0; j < 8; j++) c[j] = crossings[k * 8 + j] * MARK_SCALE;
    pushQuad(c, 0, Math.max(2, Math.round(Math.hypot(c[2] - c[0], c[3] - c[1]))));
  }

  const linePts = new Int16Array(buffer, offset, linePtCount * 2);
  offset += linePtCount * 4;
  const lineLens = new Uint16Array(buffer, offset, lineCount);
  let p = 0;
  for (let l = 0; l < lineCount; l++) {
    let next = 0;
    let walked = 0;
    for (let k = 1; k < lineLens[l]; k++) {
      const ax = linePts[(p + k - 1) * 2] * MARK_SCALE;
      const az = linePts[(p + k - 1) * 2 + 1] * MARK_SCALE;
      const dx = linePts[(p + k) * 2] * MARK_SCALE - ax;
      const dz = linePts[(p + k) * 2 + 1] * MARK_SCALE - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) continue;
      const ux = dx / len;
      const uz = dz / len;
      while (next < walked + len) {
        const s = next - walked;
        const e = Math.min(len, s + DASH_LEN);
        const nx = -uz * DASH_HALF_W;
        const nz = ux * DASH_HALF_W;
        pushQuad([
          ax + ux * s - nx, az + uz * s - nz,
          ax + ux * s + nx, az + uz * s + nz,
          ax + ux * e + nx, az + uz * e + nz,
          ax + ux * e - nx, az + uz * e - nz,
        ], 0.25, 0.25);
        next += DASH_STEP;
      }
      walked += len;
    }
    p += lineLens[l];
  }

  const matMarks = new THREE.MeshStandardMaterial({
    map: createStripeTexture(),
    transparent: true,
    depthWrite: false,
    roughness: 0.85,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  const markMeshes = [];
  for (const m of markTiles.values()) {
    const nVerts = m.pos.length / 3;
    const idx = nVerts > 65535 ? new Uint32Array(nVerts * 1.5) : new Uint16Array(nVerts * 1.5);
    for (let q = 0, i = 0; q < nVerts; q += 4) {
      idx[i++] = q;
      idx[i++] = q + 1;
      idx[i++] = q + 2;
      idx[i++] = q;
      idx[i++] = q + 2;
      idx[i++] = q + 3;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', upNormals(nVerts));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, matMarks);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    markMeshes.push(mesh);
  }

  /** Le marquage n'est dessiné qu'à proximité de la caméra : il est illisible au-delà. */
  group.userData.updateLod = (camPos) => {
    for (const mesh of markMeshes) {
      const s = mesh.geometry.boundingSphere;
      const maxDist = MARKS_MAX_DIST + s.radius;
      mesh.visible = s.center.distanceToSquared(camPos) < maxDist * maxDist;
    }
  };

  return { group, tileCount, triangles };
}
