import { adoucis, dos } from '../ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * PONT ROYAL — CHEF-D'ŒUVRE LOUIS XIV (MANSART & GABRIEL, 1689)
 * ----------------------------------------------------------------------------
 * Calé 1:1 sur l'emprise GPS/OSM entre le Louvre et le Musée d'Orsay :
 *   Rive Gauche (Quai Voltaire) A = (-1125.3, 425.8) -> Rive Droite (Tuileries) B = (-1082.2, 300.9)
 *   Longueur = 132,13 m | Largeur = 17,4 m (±8,7 m)
 *   5 arches en plein cintre (piles à t = 0.15, 0.32, 0.68, 0.85) :
 *     - Arche centrale navigable = 47,6 m libre (piles à 22,6 m & 25,0 m du chenal t = 0,491)
 *     - Dessous du tablier >= 6,72 m | Intrados de l'arc >= 6,42 m (zéro collision Croisière !)
 *   12 réverbères historiques parisiens en fonte vert sombre (2 InstancedMesh, 0 PointLight).
 * ============================================================================
 */

const PR_AX = -1125.3;
const PR_AZ = 425.8;
const PR_BX = -1082.2;
const PR_BZ = 300.9;
const PR_DX = PR_BX - PR_AX;
const PR_DZ = PR_BZ - PR_AZ;
const PR_LEN = Math.hypot(PR_DX, PR_DZ); // 132.13 m
const PR_MID_X = (PR_AX + PR_BX) * 0.5;  // -1103.75
const PR_MID_Z = (PR_AZ + PR_BZ) * 0.5;  // 363.35
const PR_YAW = Math.atan2(PR_DX, PR_DZ);

const HALF_W = 8.7; // Largeur historique 17,4 m

function tToZ(t) {
  return (t - 0.5) * PR_LEN;
}

/** Courbe douce du tablier Louis XIV (raccord 0,08 m aux quais, sommet 7,28 m -> intrados >= 6,42 m) */
function getDeckY(t) {
  const tc = THREE.MathUtils.clamp(t, 0, 1);
  return 0.08 + Math.pow(Math.sin(tc * Math.PI), 0.30) * 7.20;
}

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addTube(parent, pts, radius, tubularSegs, radialSegs, mat) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function mergeParts(parts) {
  const normalized = [];
  for (const raw of parts) {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    normalized.push(g);
    raw.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  return merged;
}

function createLampGeometries() {
  const base = new THREE.CylinderGeometry(0.18, 0.28, 0.92, 7);
  base.translate(0, 0.46, 0);
  const shaft = new THREE.CylinderGeometry(0.08, 0.14, 2.55, 7);
  shaft.translate(0, 2.20, 0);
  const cradle = new THREE.CylinderGeometry(0.24, 0.10, 0.22, 6);
  cradle.translate(0, 3.58, 0);
  const cap = new THREE.ConeGeometry(0.32, 0.34, 6);
  cap.translate(0, 4.34, 0);
  const postGeo = mergeParts([base, shaft, cradle, cap]);

  const globeGeo = new THREE.CylinderGeometry(0.24, 0.18, 0.52, 6);
  globeGeo.translate(0, 3.94, 0);
  return { postGeo, globeGeo };
}

/**
 * Construit le Pont Royal haute fidélité (1689 — Mansart & Gabriel).
 *
 * @param {THREE.Scene} [scene]
 * @returns {{ group: THREE.Group, update: (dt: number, nightFactor?: number) => void }}
 */
export function buildPontRoyalHD(scene) {
  const group = new THREE.Group();
  group.name = 'PontRoyal_HD';
  group.position.set(PR_MID_X, 0, PR_MID_Z);
  group.rotation.y = PR_YAW;

  const mats = {
    stoneLight: new THREE.MeshStandardMaterial({
      name: 'PRStoneLight',
      color: 0xe3d9c5, // Pierre calcaire claire Louis XIV
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.0,
      roughness: 0.82,
      metalness: 0.03,
    }),
    stoneMid: new THREE.MeshStandardMaterial({
      name: 'PRStoneMid',
      color: 0xd2c6ae, // Piles, avant-becs & voussoirs
      emissive: new THREE.Color(0xeec078),
      emissiveIntensity: 0.0,
      roughness: 0.86,
      metalness: 0.03,
    }),
    granite: new THREE.MeshStandardMaterial({
      name: 'PRGranite',
      color: 0xbcb5a8,
      roughness: 0.86,
      metalness: 0.04,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      name: 'PRAsphalt',
      color: 0x3b4048,
      roughness: 0.90,
      metalness: 0.03,
    }),
    laneMark: new THREE.MeshStandardMaterial({
      name: 'PRLaneMark',
      color: 0xe6e1d4,
      roughness: 0.85,
      metalness: 0.02,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      name: 'PRIronDark',
      color: 0x20312a,
      roughness: 0.52,
      metalness: 0.42,
    }),
  };

  const staticGroup = new THREE.Group();
  staticGroup.name = 'PontRoyalStaticMerged';

  // ---- 1. TABLIER LOUIS XIV (CHAUSSÉE + TROTTOIRS GRANIT + PARAPETS MOULURÉS + CORNICHE) ----
  const segs = 26;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const z0 = tToZ(t0);
    const z1 = tToZ(t1);
    const y0 = getDeckY(t0);
    const y1 = getDeckY(t1);
    const zm = (z0 + z1) * 0.5;
    const ym = (y0 + y1) * 0.5;
    const segLen = Math.hypot(z1 - z0, y1 - y0) + 0.14;
    const pitch = -Math.atan2(y1 - y0, z1 - z0);

    addBox(staticGroup, 11.0, 0.56, segLen, 0, ym - 0.28, zm, mats.asphalt, pitch, 0, 0);
    for (const sx of [-7.1, 7.1]) {
      addBox(staticGroup, 3.2, 0.62, segLen, sx, ym - 0.16, zm, mats.granite, pitch, 0, 0);
    }
    for (const xSign of [-1, 1]) {
      // Parapet classique en pierre de taille + bahut couronné + corniche saillante
      addBox(staticGroup, 0.48, 1.04, segLen, xSign * 8.48, ym + 0.62, zm, mats.stoneLight, pitch, 0, 0);
      addBox(staticGroup, 0.64, 0.16, segLen, xSign * 8.48, ym + 1.18, zm, mats.stoneLight, pitch, 0, 0);
      addBox(staticGroup, 0.52, 0.36, segLen, xSign * 8.76, ym - 0.12, zm, mats.stoneMid, pitch, 0, 0);
    }
    if (i % 2 === 0 && t0 > 0.06 && t1 < 0.94) {
      addBox(staticGroup, 0.18, 0.04, segLen * 0.52, 0, ym + 0.03, zm, mats.laneMark, pitch, 0, 0);
    }
  }

  // ---- 2. 4 PILES À AVANT-BECS TRIANGULAIRES (5 ARCHES : ARCHE CENTRALE 47,6 m LIBRE !) ----
  const pierTs = [0.15, 0.32, 0.68, 0.85];
  for (const t of pierTs) {
    const pz = tToZ(t);
    const dy = getDeckY(t);
    const pierH = dy + 2.6;
    const pierMidY = (dy - 2.6) * 0.5;

    addBox(staticGroup, HALF_W * 2 + 1.2, pierH, 3.4, 0, pierMidY, pz, mats.stoneMid).userData.socle = true;
    for (const xSign of [-1, 1]) {
      const cutX = xSign * (HALF_W + 1.35);
      // Avant-bec triangulaire fendant le courant + chaperon pyramidal en pierre
      const prow = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.25, pierH - 1.2, 3), mats.stoneMid);
      prow.position.set(cutX, pierMidY - 0.6, pz);
      prow.rotation.y = xSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      prow.castShadow = true;
      prow.receiveShadow = true;
      staticGroup.add(prow);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.35, 3), mats.stoneLight);
      cap.position.set(cutX, dy - 0.85, pz);
      cap.rotation.y = xSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      cap.castShadow = true;
      cap.receiveShadow = true;
      staticGroup.add(cap);
    }
  }

  // ---- 3. 5 ARCHES EN PLEIN CINTRE LOUIS XIV À VOUSSOIRS & CLEFS DE VOÛTE ----
  const archSpans = [
    [0.01, 0.15],
    [0.15, 0.32],
    [0.32, 0.68], // Grande arche centrale navigable (47,6 m, intrados >= 6,42 m !)
    [0.68, 0.85],
    [0.85, 0.99],
  ];
  for (const [t0, t1] of archSpans) {
    const tMid = (t0 + t1) * 0.5;
    const isCenter = t0 === 0.32 && t1 === 0.68;
    const crownY = getDeckY(tMid) - 0.52; // 6,76 m au centre -> soffite = 6,42 m >= 6,35 m !
    const springY = Math.min(2.1, Math.min(getDeckY(t0), getDeckY(t1)) - 1.7);

    for (const xSign of [-1, 1]) {
      const pts = [];
      const steps = 12;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const t = THREE.MathUtils.lerp(t0, t1, u);
        const archSin = isCenter ? Math.pow(Math.sin(u * Math.PI), 0.52) : Math.sin(u * Math.PI);
        const y = Math.max(0.85, springY) + archSin * Math.max(0.8, crownY - Math.max(0.85, springY));
        pts.push(new THREE.Vector3(xSign * (HALF_W + 0.10), y, tToZ(t)));
      }
      addTube(staticGroup, pts, 0.34, 12, 6, mats.stoneLight);
      // Clef de voûte sculptée à la couronne
      addBox(staticGroup, 0.56, 0.92, 0.72, xSign * (HALF_W + 0.20), crownY + 0.14, tToZ(tMid), mats.stoneLight);
    }
  }

  const douceur = { L: PR_LEN, ancien: (s) => getDeckY(s / PR_LEN), neuf: (s) => 0.08 + dos(s, PR_LEN, 5.6), n: segs, large: HALF_W };
  group.add(staticGroup);
  adoucis(group, douceur);
  mergeStaticGroupByMaterial(staticGroup);
  staticGroup.userData.fixe = true;

  // ---- 4. 12 RÉVERBÈRES HISTORIQUES PARISIENS (6 PAR CÔTÉ, 2 INSTANCEDMESH) ----
  const { postGeo, globeGeo } = createLampGeometries();
  const matRoyalGlobe = new THREE.MeshStandardMaterial({
    name: 'PRLampGlobes',
    color: 0xfff5dc,
    emissive: new THREE.Color(0xffb44c),
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.04,
  });

  const lampSpots = [];
  for (const t of [0.06, 0.22, 0.40, 0.60, 0.78, 0.94]) {
    const z = tToZ(t);
    const dy = getDeckY(t) + 1.22;
    lampSpots.push({ x: -8.48, y: dy, z });
    lampSpots.push({ x: 8.48, y: dy, z });
  }
  const postsInst = new THREE.InstancedMesh(postGeo, mats.ironDark, lampSpots.length);
  postsInst.name = 'PontRoyalLampPosts';
  postsInst.castShadow = true;
  const globesInst = new THREE.InstancedMesh(globeGeo, matRoyalGlobe, lampSpots.length);
  globesInst.name = 'PontRoyalLampGlobes';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < lampSpots.length; i++) {
    const ls = lampSpots[i];
    dummy.position.set(ls.x, ls.y, ls.z);
    dummy.updateMatrix();
    postsInst.setMatrixAt(i, dummy.matrix);
    globesInst.setMatrixAt(i, dummy.matrix);
  }
  postsInst.instanceMatrix.needsUpdate = true;
  globesInst.instanceMatrix.needsUpdate = true;
  group.add(postsInst, globesInst);

  adoucis(group, douceur);

  if (scene) {
    scene.add(group);
  }

  let elapsed = 0;
  function update(dt, nightFactor = 0) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += safeDt;
    const nf = Number.isFinite(nightFactor) ? THREE.MathUtils.clamp(nightFactor, 0, 1) : 0;
    const smoothNf = nf * nf * (3 - 2 * nf);
    const shimmer = 1.0 + Math.sin(elapsed * 2.0) * 0.025;

    matRoyalGlobe.emissiveIntensity = THREE.MathUtils.lerp(0.20, 2.75, smoothNf) * shimmer;
    mats.stoneLight.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.22, smoothNf);
    mats.stoneMid.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.14, smoothNf);
  }

  return { group, update };
}
