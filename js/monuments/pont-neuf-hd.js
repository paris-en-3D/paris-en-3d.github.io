import { adoucis, dos } from '../ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * LE PONT-NEUF (1607) & SQUARE DU VERT-GALANT — HAUTE FIDÉLITÉ
 * ----------------------------------------------------------------------------
 * Plus vieux pont de Paris encore debout, calé 1:1 sur l'emprise GPS/OSM :
 *   Rive Gauche (Grands-Augustins) A = (-325.8, 798.1) -> Rive Droite B = (-191.7, 558.4)
 *   Longueur totale = 274,67 m | Largeur = 21,4 m (±10,7 m)
 *   Petit Bras (Sud) : grande arche navigable centrée sur t = 0,192 (54,9 m libre,
 *     piles >= 25,5 m du chenal, intrados >= 6,48 m -> zéro collision Croisière !)
 *   Grand Bras (Nord) : 7 arches classiques en plein cintre.
 *
 * Contient (~12 draw calls au total, 0 PointLight dynamique) :
 *  1. Maçonnerie en pierre lutétienne chaude (#dfd4be / #cfc3ab) : arches moulurées
 *     à clefs de voûte, piles à avant-becs triangulaires & 18 balcons en demi-lune.
 *  2. Corniche sculptée à ~140 mascarons / modillons (InstancedMesh).
 *  3. 26 réverbères historiques parisiens en fonte vert sombre (2 InstancedMesh,
 *     lueur ambrée nocturne pilotée par update(dt, nightFactor)).
 *  4. Terre-plein d'Henri IV (statue équestre en bronze patiné sur piédestal marbre
 *     à bas-reliefs dorés & grille) + Square du Vert-Galant arboré en proue de l'île.
 * ============================================================================
 */

const PN_AX = -325.8;
const PN_AZ = 798.1;
const PN_BX = -191.7;
const PN_BZ = 558.4;
const PN_DX = PN_BX - PN_AX;
const PN_DZ = PN_BZ - PN_AZ;
const PN_LEN = Math.hypot(PN_DX, PN_DZ); // 274.67 m
const PN_HALF_LEN = PN_LEN * 0.5;        // 137.335 m
const PN_MID_X = (PN_AX + PN_BX) * 0.5;  // -258.75
const PN_MID_Z = (PN_AZ + PN_BZ) * 0.5;  // 678.25
const PN_YAW = Math.atan2(PN_DX, PN_DZ);

const HALF_W = 10.7; // Largeur historique ~21,4 m

function tToZ(t) {
  return (t - 0.5) * PN_LEN;
}

/**
 * Profil altimétrique exact du Pont-Neuf (raccord 0,08 m sur les 2 berges,
 * tirant d'air >= 6,55 m sous le tablier au centre du Petit Bras t = 0,192 et du Grand Bras t = 0,72).
 */
function getDeckY(t) {
  const tc = THREE.MathUtils.clamp(t, 0, 1);
  // Courbe douce à deux dos d'âne (Petit Bras t ∈ [0..0.44] & Grand Bras t ∈ [0.50..1.0]), terre-plein central à y ≈ 5,05 m
  if (tc < 0.44) {
    const u = tc / 0.44;
    const base = THREE.MathUtils.lerp(0.08, 5.05, THREE.MathUtils.smoothstep(u, 0.0, 1.0));
    const hump = Math.pow(Math.sin(u * Math.PI), 0.30) * 6.25;
    return Math.max(base, 0.08 + hump + u * 2.45);
  }
  if (tc <= 0.50) {
    return 5.05;
  }
  const u = (tc - 0.50) / 0.50;
  const base = THREE.MathUtils.lerp(5.05, 0.08, THREE.MathUtils.smoothstep(u, 0.0, 1.0));
  const hump = Math.pow(Math.sin(u * Math.PI), 0.30) * 6.15;
  return Math.max(base, 0.08 + hump + (1.0 - u) * 2.45);
}

/** Montée douce depuis chaque quai, dos au milieu de chaque bras, et place du Pont-Neuf à 1,2 m, presque au niveau de l'île. */
const PLACE = 1.2;
function profilDoux(s) {
  const sud = PN_LEN * 0.44;
  const nord = PN_LEN * 0.5;
  const bras = (d, l, h) => (d < l / 2 ? dos(d, l, h) : PLACE + dos(l - d, l, h - PLACE));
  if (s < sud) return 0.08 + bras(s, sud, 5.2);
  if (s <= nord) return 0.08 + PLACE;
  return 0.08 + bras(PN_LEN - s, nord, 5.7);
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

function addCyl(parent, rt, rb, h, segs, x, y, z, mat, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addSphere(parent, r, ws, hs, x, y, z, mat, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat);
  m.position.set(x, y, z);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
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
      if (k !== 'position' && k !== 'normal' && k !== 'uv') {
        g.deleteAttribute(k);
      }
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

function createBridgeLampGeometries() {
  const base = new THREE.CylinderGeometry(0.18, 0.28, 0.95, 7);
  base.translate(0, 0.475, 0);
  const shaft = new THREE.CylinderGeometry(0.08, 0.14, 2.65, 7);
  shaft.translate(0, 2.25, 0);
  const cradle = new THREE.CylinderGeometry(0.24, 0.10, 0.22, 6);
  cradle.translate(0, 3.68, 0);
  const cap = new THREE.ConeGeometry(0.32, 0.34, 6);
  cap.translate(0, 4.44, 0);
  const postGeo = mergeParts([base, shaft, cradle, cap]);

  const globeGeo = new THREE.CylinderGeometry(0.25, 0.18, 0.54, 6);
  globeGeo.translate(0, 4.04, 0);
  return { postGeo, globeGeo };
}

/**
 * Construit le Pont-Neuf haute fidélité (1607) + Statue équestre d'Henri IV + Square du Vert-Galant.
 *
 * @param {THREE.Scene} [scene]
 * @returns {{ group: THREE.Group, update: (dt: number, nightFactor?: number) => void }}
 */
export function buildPontNeufHD(scene) {
  const group = new THREE.Group();
  group.name = 'PontNeuf_HD';
  group.position.set(PN_MID_X, 0, PN_MID_Z);
  group.rotation.y = PN_YAW;

  // Palette pierre lutétienne chaude & harmonisée (0 PointLight dynamique)
  const mats = {
    stoneLight: new THREE.MeshStandardMaterial({
      name: 'PNStoneLight',
      color: 0xdfd4be, // Pierre lutétienne chaude
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.0,
      roughness: 0.84,
      metalness: 0.03,
    }),
    stoneMid: new THREE.MeshStandardMaterial({
      name: 'PNStoneMid',
      color: 0xcfc3ab, // Assises, piles & voussoirs contrastés
      emissive: new THREE.Color(0xeec078),
      emissiveIntensity: 0.0,
      roughness: 0.88,
      metalness: 0.03,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      name: 'PNAsphalt',
      color: 0x3b4048,
      roughness: 0.90,
      metalness: 0.03,
    }),
    laneMark: new THREE.MeshStandardMaterial({
      name: 'PNLaneMark',
      color: 0xe6e1d4,
      roughness: 0.85,
      metalness: 0.02,
    }),
    bronzeVerdigris: new THREE.MeshStandardMaterial({
      name: 'PNBronzeVerdigris',
      color: 0x364e43, // Bronze statuaire patiné vert-de-gris (Henri IV)
      roughness: 0.44,
      metalness: 0.46,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      name: 'PNIronDark',
      color: 0x20312a, // Fonte & grilles fer forgé
      roughness: 0.52,
      metalness: 0.42,
    }),
    goldAccent: new THREE.MeshStandardMaterial({
      name: 'PNGoldAccent',
      color: 0xdcb44c, // Bas-reliefs & pointes dorées du piédestal Henri IV
      emissive: new THREE.Color(0xd4962a),
      emissiveIntensity: 0.05,
      roughness: 0.28,
      metalness: 0.78,
    }),
    lawnOlive: new THREE.MeshStandardMaterial({
      name: 'PNVertGalantLawn',
      color: 0x4d6838, // Vert olive parisien harmonisé (Square du Vert-Galant)
      roughness: 0.90,
      metalness: 0.02,
    }),
    gravelSand: new THREE.MeshStandardMaterial({
      name: 'PNVertGalantGravel',
      color: 0xd8ceb8,
      roughness: 0.92,
      metalness: 0.02,
    }),
  };

  const staticGroup = new THREE.Group();
  staticGroup.name = 'PontNeufStaticMerged';

  // ---- 1. TABLIER CONTINU (CHAUSSÉE + TROTTOIRS + PARAPETS + CORNICHE MOULURÉE) ----
  const segs = 40;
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

    // Chaussée bitumée centrale (13,4 m) + trottoirs en pierre claire (4,0 m chacun)
    addBox(staticGroup, 13.4, 0.56, segLen, 0, ym - 0.28, zm, mats.asphalt, pitch, 0, 0);
    for (const sx of [-8.7, 8.7]) {
      addBox(staticGroup, 4.0, 0.64, segLen, sx, ym - 0.16, zm, mats.stoneLight, pitch, 0, 0);
    }
    // Parapets en pierre de taille + corniche extérieure saillante (x = ±10,55 m)
    for (const xSign of [-1, 1]) {
      addBox(staticGroup, 0.52, 1.05, segLen, xSign * 10.45, ym + 0.64, zm, mats.stoneLight, pitch, 0, 0);
      addBox(staticGroup, 0.68, 0.16, segLen, xSign * 10.45, ym + 1.20, zm, mats.stoneLight, pitch, 0, 0);
      // Bandeau de corniche portant les mascarons
      addBox(staticGroup, 0.55, 0.42, segLen, xSign * 10.82, ym - 0.12, zm, mats.stoneMid, pitch, 0, 0);
    }
    // Marquages de voies parisiens discrets
    if (i % 2 === 0 && t0 > 0.04 && t1 < 0.96) {
      addBox(staticGroup, 0.20, 0.04, segLen * 0.50, 0, ym + 0.03, zm, mats.laneMark, pitch, 0, 0);
    }
  }

  // ---- 2. PILES À AVANT-BECS TRIANGULAIRES & 18 BALCONS EN DEMI-LUNE ----
  // Petit Bras : piles à t = 0.085, 0.285, 0.375 -> arche navigable 54,9 m centrée sur t = 0,192 (>= 25,5 m de chaque pile !)
  // Grand Bras : 6 piles régulières formant les 7 arches classiques du Pont-Neuf
  const pierTs = [0.085, 0.285, 0.375, 0.56, 0.63, 0.70, 0.77, 0.84, 0.915];
  const lampSpots = [];

  for (const t of pierTs) {
    const pz = tToZ(t);
    const dy = getDeckY(t);
    const pierH = dy + 2.8;
    const pierMidY = (dy - 2.8) * 0.5;

    // Corps de pile ancré profondément dans le lit de la Seine
    addBox(staticGroup, HALF_W * 2 + 1.4, pierH, 3.8, 0, pierMidY, pz, mats.stoneMid).userData.socle = true;

    for (const xSign of [-1, 1]) {
      const cutX = xSign * (HALF_W + 1.45);
      // Avant-bec triangulaire fendant le courant
      const prow = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.50, pierH, 3), mats.stoneMid);
      prow.position.set(cutX, pierMidY, pz);
      prow.rotation.y = xSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      prow.castShadow = true;
      prow.receiveShadow = true;
      staticGroup.add(prow);

      // Console en encorbellement moulurée + dalle de balcon en demi-lune
      addCyl(staticGroup, 2.65, 1.90, 0.82, 12, cutX, dy - 0.38, pz, mats.stoneMid);
      addCyl(staticGroup, 2.75, 2.68, 0.28, 14, cutX, dy + 0.08, pz, mats.stoneLight);

      // Parapet semi-circulaire de la demi-lune (5 segments courbes + tablette)
      const railR = 2.48;
      const railH = 1.04;
      const arcSegs = 5;
      for (let s = 0; s < arcSegs; s++) {
        const a0 = -Math.PI * 0.5 + (s / arcSegs) * Math.PI;
        const a1 = -Math.PI * 0.5 + ((s + 1) / arcSegs) * Math.PI;
        const am = (a0 + a1) * 0.5;
        const segW = 2 * railR * Math.sin(Math.PI / (2 * arcSegs)) + 0.14;
        const rx = cutX + xSign * Math.cos(am) * railR;
        const rz = pz + Math.sin(am) * railR;
        addBox(staticGroup, 0.42, railH, segW, rx, dy + 0.14 + railH * 0.5, rz, mats.stoneLight, 0, -xSign * am, 0);
        addBox(staticGroup, 0.58, 0.14, segW + 0.06, rx, dy + 0.18 + railH, rz, mats.stoneLight, 0, -xSign * am, 0);
      }

      // Banc de pierre intérieur semi-circulaire dans chaque demi-lune
      addBox(staticGroup, 0.56, 0.46, 2.4, cutX + xSign * 1.48, dy + 0.38, pz, mats.stoneLight);

      // Réverbère historique monté sur la demi-lune
      lampSpots.push({ x: cutX + xSign * 2.1, y: dy + 1.24, z: pz });
    }
  }
  // 8 réverbères supplémentaires aux extrémités et autour du terre-plein Henri IV (= 26 réverbères au total)
  for (const t of [0.025, 0.43, 0.49, 0.975]) {
    const z = tToZ(t);
    const dy = getDeckY(t);
    lampSpots.push({ x: -10.45, y: dy + 1.24, z });
    lampSpots.push({ x: 10.45, y: dy + 1.24, z });
  }

  // ---- 3. ARCHES EN PLEIN CINTRE MOULURÉES, VOUSSOIRS & CLEFS DE VOÛTE ----
  const archSpans = [
    // Petit Bras (arche centrale navigable t ∈ [0.085, 0.285] : intrados >= 6,48 m !)
    [0.01, 0.085], [0.085, 0.285], [0.285, 0.375], [0.375, 0.425],
    // Grand Bras (7 arches classiques)
    [0.50, 0.56], [0.56, 0.63], [0.63, 0.70], [0.70, 0.77], [0.77, 0.84], [0.84, 0.915], [0.915, 0.985],
  ];
  for (const [t0, t1] of archSpans) {
    const tMid = (t0 + t1) * 0.5;
    const crownY = getDeckY(tMid) - 0.58; // >= 6,62 m au centre du Petit Bras -> soffite >= 6,48 m !
    const springY = Math.min(2.15, Math.min(getDeckY(t0), getDeckY(t1)) - 1.6);
    const isNavigableSouth = t0 === 0.085 && t1 === 0.285;

    for (const xSign of [-1, 1]) {
      const pts = [];
      const steps = 12;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const t = THREE.MathUtils.lerp(t0, t1, u);
        // Courbe surbaissée légèrement plus ample sur la grande arche navigable Sud pour maximiser le tirant d'air
        const archSin = isNavigableSouth ? Math.pow(Math.sin(u * Math.PI), 0.52) : Math.sin(u * Math.PI);
        const y = Math.max(0.85, springY) + archSin * Math.max(0.8, crownY - Math.max(0.85, springY));
        pts.push(new THREE.Vector3(xSign * (HALF_W + 0.12), y, tToZ(t)));
      }
      addTube(staticGroup, pts, 0.36, 12, 6, mats.stoneLight);

      // Clef de voûte sculptée saillante à la couronne de chaque arche
      addBox(staticGroup, 0.62, 0.95, 0.78, xSign * (HALF_W + 0.22), crownY + 0.15, tToZ(tMid), mats.stoneLight);
    }

    // Tympans maçonnés légers aux naissances reliant les arches au tablier (dégagés au centre)
    for (const u of [0.10, 0.90]) {
      const t = THREE.MathUtils.lerp(t0, t1, u);
      const yTop = getDeckY(t) - 0.55;
      const archSin = isNavigableSouth ? Math.pow(Math.sin(u * Math.PI), 0.52) : Math.sin(u * Math.PI);
      const yArch = Math.max(0.85, springY) + archSin * Math.max(0.8, crownY - Math.max(0.85, springY));
      const h = yTop - yArch;
      if (h > 0.35) {
        addBox(staticGroup, HALF_W * 2 - 0.4, h, 2.2, 0, yArch + h * 0.5, tToZ(t), mats.stoneMid).userData.socle = true;
      }
    }
  }

  // ---- 4. TERRE-PLEIN D'HENRI IV & SQUARE DU VERT-GALANT (POINTE OUEST ÎLE DE LA CITÉ) ----
  // Dans le repère local du Pont-Neuf : t = 0.45 -> z = -13,7 m ; +X = aval Ouest (vers le Louvre)
  const tpZ = tToZ(0.455); // -12.36 m
  const henriX = 21.0;

  // Terre-plein octogonal en pierre de taille au niveau du pont (y = 0..5,05 m, ancré à -2,6 m)
  addCyl(staticGroup, 12.2, 13.4, 7.65, 8, henriX, 1.22, tpZ, mats.stoneMid);
  addCyl(staticGroup, 11.4, 11.8, 0.36, 8, henriX, 5.15, tpZ, mats.stoneLight);
  // Parapet périphérique & grille en fer forgé autour du piédestal d'Henri IV
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    addCyl(staticGroup, 0.08, 0.08, 1.45, 5, henriX + Math.cos(a) * 6.4, 6.05, tpZ + Math.sin(a) * 6.4, mats.ironDark);
    addSphere(staticGroup, 0.11, 5, 4, henriX + Math.cos(a) * 6.4, 6.85, tpZ + Math.sin(a) * 6.4, mats.goldAccent);
  }
  const grilleRing = new THREE.Mesh(new THREE.TorusGeometry(6.4, 0.08, 6, 24), mats.ironDark);
  grilleRing.position.set(henriX, 6.65, tpZ);
  grilleRing.rotation.x = Math.PI * 0.5;
  grilleRing.castShadow = true;
  staticGroup.add(grilleRing);

  // Piédestal monumental en marbre & granit d'Henri IV (y = 5,3..10,7 m)
  const hg = new THREE.Group();
  hg.position.set(henriX, 5.32, tpZ);
  // Orienté plein aval Ouest (+X local = vers Square du Vert-Galant & le Louvre !)
  hg.rotation.y = Math.PI * 0.5;

  addBox(hg, 4.4, 0.80, 5.8, 0, 0.40, 0, mats.stoneMid);
  addBox(hg, 3.6, 0.48, 5.0, 0, 1.04, 0, mats.stoneLight);
  addBox(hg, 3.0, 3.35, 4.4, 0, 2.95, 0, mats.stoneLight);
  // 2 bas-reliefs dorés sur les flancs du piédestal
  addBox(hg, 3.14, 1.55, 2.95, 0, 3.05, 0, mats.goldAccent);
  addBox(hg, 3.75, 0.56, 5.15, 0, 4.90, 0, mats.stoneLight);
  addBox(hg, 2.65, 0.38, 4.0, 0, 5.36, 0, mats.stoneMid);

  // Statue équestre en bronze patiné vert-de-gris d'Henri IV (y_base = 5,55 -> sommet ~10,8 m)
  const bY = 5.55;
  // Cheval majestueux au pas d'apparat
  addCyl(hg, 0.68, 0.72, 2.60, 10, 0, bY + 1.95, 0.05, mats.bronzeVerdigris, Math.PI * 0.5, 0, 0);
  addSphere(hg, 0.76, 9, 7, 0, bY + 2.02, 1.20, mats.bronzeVerdigris, 0.92, 1.06, 1.06);
  addSphere(hg, 0.74, 9, 7, 0, bY + 1.98, -1.12, mats.bronzeVerdigris, 0.94, 1.02, 1.08);
  addCyl(hg, 0.36, 0.58, 1.48, 8, 0, bY + 2.88, 1.58, mats.bronzeVerdigris, 0.42, 0, 0);
  addBox(hg, 0.46, 0.56, 1.08, 0, bY + 3.42, 2.08, mats.bronzeVerdigris, 0.48, 0, 0);
  addBox(hg, 0.16, 1.22, 0.28, 0, bY + 2.98, 1.32, mats.bronzeVerdigris, 0.42, 0, 0);
  addTube(
    hg,
    [
      new THREE.Vector3(0, bY + 2.02, -1.62),
      new THREE.Vector3(0, bY + 1.52, -2.08),
      new THREE.Vector3(0, bY + 0.78, -1.98),
    ],
    0.17,
    8,
    6,
    mats.bronzeVerdigris
  );
  // 4 jambes articulées (antérieur droit levé)
  addCyl(hg, 0.18, 0.14, 1.85, 7, -0.38, bY + 0.92, 1.12, mats.bronzeVerdigris, -0.06, 0, 0);
  addCyl(hg, 0.18, 0.15, 0.96, 7, 0.38, bY + 1.56, 1.42, mats.bronzeVerdigris, 0.72, 0, 0);
  addCyl(hg, 0.14, 0.12, 0.86, 7, 0.38, bY + 1.18, 1.92, mats.bronzeVerdigris, -0.38, 0, 0);
  addCyl(hg, 0.20, 0.15, 1.88, 7, -0.40, bY + 0.92, -1.14, mats.bronzeVerdigris, 0.12, 0, 0);
  addCyl(hg, 0.20, 0.15, 1.86, 7, 0.40, bY + 0.92, -0.86, mats.bronzeVerdigris, -0.14, 0, 0);
  // Roi Henri IV en armure, manteau royal & bâton de commandement
  addBox(hg, 0.76, 0.48, 0.90, 0, bY + 2.70, 0.08, mats.bronzeVerdigris);
  addCyl(hg, 0.34, 0.38, 1.18, 8, 0, bY + 3.40, 0.10, mats.bronzeVerdigris);
  addBox(hg, 1.02, 1.32, 0.44, 0, bY + 3.22, -0.36, mats.bronzeVerdigris, 0.28, 0, 0);
  addSphere(hg, 0.26, 8, 6, 0, bY + 4.24, 0.14, mats.bronzeVerdigris);
  addCyl(hg, 0.36, 0.30, 0.24, 8, 0, bY + 4.48, 0.12, mats.bronzeVerdigris);
  addCyl(hg, 0.12, 0.14, 0.92, 6, 0.46, bY + 3.64, 0.44, mats.bronzeVerdigris, 0.92, 0, -0.25);
  addCyl(hg, 0.05, 0.05, 0.82, 5, 0.58, bY + 3.88, 0.90, mats.goldAccent, 1.15, 0, 0);
  addCyl(hg, 0.12, 0.14, 0.82, 6, -0.40, bY + 3.46, 0.50, mats.bronzeVerdigris, 0.82, 0, 0.22);
  staticGroup.add(hg);

  // ---- SQUARE DU VERT-GALANT (proue romantique boisée descendant vers la Seine à l'Ouest d'Henri IV) ----
  // Proue triangulaire en pierre de taille (x = +28..+72 m local) + escaliers descendants + pelouses olive & allées sablées
  const vgShape = new THREE.Shape();
  vgShape.moveTo(28, tpZ - 14.5);
  vgShape.lineTo(74, tpZ - 1.5);
  vgShape.lineTo(74, tpZ + 1.5);
  vgShape.lineTo(28, tpZ + 14.5);
  vgShape.closePath();
  const vgExtrude = new THREE.ExtrudeGeometry(vgShape, { depth: 3.4, bevelEnabled: false });
  vgExtrude.rotateX(Math.PI * 0.5);
  const vgQuay = new THREE.Mesh(vgExtrude, mats.stoneMid);
  vgQuay.position.y = 0.85;
  vgQuay.receiveShadow = true;
  staticGroup.add(vgQuay);

  // Pelouse triangulaire olive harmonisée centrée autour de y=0 en 2D puis posée en z=tpZ (évite le miroir -PI/2 !)
  const vgLawnShape = new THREE.Shape();
  vgLawnShape.moveTo(31, -11.2);
  vgLawnShape.lineTo(68, -1.0);
  vgLawnShape.lineTo(68, 1.0);
  vgLawnShape.lineTo(31, 11.2);
  vgLawnShape.closePath();
  const vgLawnGeo = new THREE.ShapeGeometry(vgLawnShape);
  vgLawnGeo.rotateX(-Math.PI * 0.5);
  const vgLawn = new THREE.Mesh(vgLawnGeo, mats.lawnOlive);
  vgLawn.position.set(0, 0.92, tpZ);
  vgLawn.receiveShadow = true;
  staticGroup.add(vgLawn);

  // Allée sablée axiale & doubles volées d'escaliers pierre reliant le terre-plein au square
  addBox(staticGroup, 36, 0.12, 3.6, 48, 0.94, tpZ, mats.gravelSand);
  for (const sSide of [-1, 1]) {
    for (let st = 0; st < 7; st++) {
      addBox(staticGroup, 1.35, 0.62, 2.8, 29.0 + st * 0.95, 4.75 - st * 0.58, tpZ + sSide * 9.5, mats.stoneLight);
    }
  }

  // Fusion statique par matériau (9 draw calls max)
  const douceur = { L: PN_LEN, ancien: (s) => getDeckY(s / PN_LEN), neuf: profilDoux, n: segs, large: HALF_W, garde: (x) => Math.abs(x) > 33 };
  group.add(staticGroup);
  adoucis(group, douceur);
  mergeStaticGroupByMaterial(staticGroup);
  staticGroup.userData.fixe = true;

  // ---- 5. FRISE DES MASCARONS / MODILLONS SCULPTÉS (~140 pièces, 1 InstancedMesh) ----
  const mascConsole = new THREE.BoxGeometry(0.46, 0.54, 0.36);
  const mascFace = new THREE.SphereGeometry(0.22, 6, 5);
  mascFace.scale(0.85, 1.25, 0.90);
  mascFace.translate(0.18, -0.02, 0);
  const mascaronGeo = mergeParts([mascConsole, mascFace]);

  const mascaronSpots = [];
  for (let i = 2; i <= 72; i++) {
    const t = i / 74;
    const z = tToZ(t);
    const dy = getDeckY(t);
    mascaronSpots.push({ x: -11.08, y: dy - 0.16, z, rotY: Math.PI });
    mascaronSpots.push({ x: 11.08, y: dy - 0.16, z, rotY: 0 });
  }
  const mascInst = new THREE.InstancedMesh(mascaronGeo, mats.stoneLight, mascaronSpots.length);
  mascInst.name = 'PontNeufMascarons';
  mascInst.castShadow = true;
  mascInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < mascaronSpots.length; i++) {
    const ms = mascaronSpots[i];
    dummy.position.set(ms.x, ms.y, ms.z);
    dummy.rotation.set(0, ms.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mascInst.setMatrixAt(i, dummy.matrix);
  }
  mascInst.instanceMatrix.needsUpdate = true;
  group.add(mascInst);

  // ---- 6. 26 RÉVERBÈRES HISTORIQUES PARISIENS (2 InstancedMesh) ----
  const { postGeo, globeGeo } = createBridgeLampGeometries();
  const matBridgeGlobe = new THREE.MeshStandardMaterial({
    name: 'PNBridgeLampGlobes',
    color: 0xfff5dc,
    emissive: new THREE.Color(0xffb44c),
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.04,
  });
  const postsInst = new THREE.InstancedMesh(postGeo, mats.ironDark, lampSpots.length);
  postsInst.name = 'PontNeufLampPosts';
  postsInst.castShadow = true;
  const globesInst = new THREE.InstancedMesh(globeGeo, matBridgeGlobe, lampSpots.length);
  globesInst.name = 'PontNeufLampGlobes';
  for (let i = 0; i < lampSpots.length; i++) {
    const ls = lampSpots[i];
    dummy.position.set(ls.x, ls.y, ls.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postsInst.setMatrixAt(i, dummy.matrix);
    globesInst.setMatrixAt(i, dummy.matrix);
  }
  postsInst.instanceMatrix.needsUpdate = true;
  globesInst.instanceMatrix.needsUpdate = true;
  group.add(postsInst, globesInst);

  // ---- 7. 16 ARBRES DU SQUARE DU VERT-GALANT (saule pleureur en proue + marronniers, 2 InstancedMesh) ----
  const vgTrees = [
    // Emblématique saule pleureur à la pointe Ouest du Square du Vert-Galant
    { x: 69.5, z: tpZ, s: 1.25, ci: 1 },
    { x: 61.5, z: tpZ - 3.2, s: 1.05, ci: 0 },
    { x: 61.5, z: tpZ + 3.2, s: 1.02, ci: 2 },
    { x: 54.0, z: tpZ - 5.2, s: 1.12, ci: 3 },
    { x: 54.0, z: tpZ + 5.2, s: 1.08, ci: 1 },
    { x: 47.0, z: tpZ - 6.8, s: 1.15, ci: 0 },
    { x: 47.0, z: tpZ + 6.8, s: 1.10, ci: 4 },
    { x: 40.5, z: tpZ - 8.2, s: 1.08, ci: 2 },
    { x: 40.5, z: tpZ + 8.2, s: 1.12, ci: 1 },
    { x: 35.0, z: tpZ - 9.2, s: 0.96, ci: 0 },
    { x: 35.0, z: tpZ + 9.2, s: 0.98, ci: 3 },
    { x: 50.5, z: tpZ - 2.2, s: 0.92, ci: 4 },
    { x: 43.5, z: tpZ + 2.4, s: 0.95, ci: 2 },
    { x: 37.5, z: tpZ - 3.0, s: 0.90, ci: 1 },
  ];
  const tTrunkGeo = new THREE.CylinderGeometry(0.20, 0.34, 3.6, 6);
  tTrunkGeo.translate(0, 1.8, 0);
  const tCrownGeo = new THREE.DodecahedronGeometry(3.2, 1);
  tCrownGeo.scale(1.12, 1.05, 1.12);
  tCrownGeo.translate(0, 5.6, 0);
  const matVGTrunk = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 0.92, metalness: 0.02 });
  const matVGCrown = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86, metalness: 0.02 });
  const vgTreePal = [
    new THREE.Color(0x465e35),
    new THREE.Color(0x536b3d),
    new THREE.Color(0x3c522f),
    new THREE.Color(0x637645),
    new THREE.Color(0x5a693b),
  ];
  const vgTrunks = new THREE.InstancedMesh(tTrunkGeo, matVGTrunk, vgTrees.length);
  vgTrunks.castShadow = true;
  const vgCrowns = new THREE.InstancedMesh(tCrownGeo, matVGCrown, vgTrees.length);
  vgCrowns.castShadow = true;
  vgCrowns.receiveShadow = true;
  for (let i = 0; i < vgTrees.length; i++) {
    const tr = vgTrees[i];
    dummy.position.set(tr.x, 0.92, tr.z);
    dummy.rotation.set(0, i * 1.3, 0);
    dummy.scale.set(tr.s, tr.s * (0.94 + (i % 3) * 0.06), tr.s);
    dummy.updateMatrix();
    vgTrunks.setMatrixAt(i, dummy.matrix);
    vgCrowns.setMatrixAt(i, dummy.matrix);
    vgCrowns.setColorAt(i, vgTreePal[tr.ci % vgTreePal.length]);
  }
  vgTrunks.instanceMatrix.needsUpdate = true;
  vgCrowns.instanceMatrix.needsUpdate = true;
  if (vgCrowns.instanceColor) vgCrowns.instanceColor.needsUpdate = true;
  group.add(vgTrunks, vgCrowns);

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
    const shimmer = 1.0 + Math.sin(elapsed * 2.1) * 0.025;

    matBridgeGlobe.emissiveIntensity = THREE.MathUtils.lerp(0.20, 2.75, smoothNf) * shimmer;
    mats.stoneLight.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.24, smoothNf);
    mats.stoneMid.emissiveIntensity = THREE.MathUtils.lerp(0.0, 0.16, smoothNf);
    mats.goldAccent.emissiveIntensity = THREE.MathUtils.lerp(0.05, 0.52, smoothNf);
  }

  return { group, update };
}
