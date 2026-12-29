import { dos, sommet } from '../ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * PONTS EMBLÉMATIQUES & QUAIS DE SEINE VIVANTS (CROISIÈRE BATEAU-MOUCHE)
 * ----------------------------------------------------------------------------
 * Conçus pour une lecture architecturale nette depuis le fil de l'eau (3–5 m)
 * tout en restant sous ~10 draw calls grâce à mergeStaticGroupByMaterial
 * et THREE.InstancedMesh :
 *  1. Pont-Neuf : piles à avant-becs, balcons en demi-lune & statue équestre
 *     en bronze d'Henri IV sur son piédestal (terre-plein / Square du Vert-Galant).
 *  2. Pont des Arts : 7 arches métalliques ajourées sous tablier, platelage
 *     en bois, garde-corps fer forgé vert foncé & 14 réverbères Belle Époque.
 *  3. Pont de l'Alma : pile amont sculptée & statue du Zouave face au fleuve.
 *  4. Pont Alexandre-III : 6 arcs métalliques surbaissés bleu-gris sous tablier
 *     + médaillons centraux dorés (Nymphes de la Seine & de la Néva) amont/aval.
 *  5. Quais de Seine vivants : 60 boîtes de Bouquinistes vert wagon (InstancedMesh)
 *     sur les parapets (Quai Malaquais, Quai de Conti, Quai de l'Hôtel de Ville,
 *     Quai de la Tournelle) + réverbères de quai à lueur chaude pilotée par nightFactor.
 * ============================================================================
 */

const QUAY_PARAPET_Y = 0.56;

// Coordonnées exactes OSM extraites de paris-world.js (1 unité = 1 mètre)
const BRIDGE_COORDS = {
  pontNeuf: { ax: -325.8, az: 798.1, bx: -191.7, bz: 558.4, width: 21 },
  pontDesArts: { ax: -567.2, az: 621.4, bx: -519.1, bz: 477.7, width: 11 },
  pontDuCarrousel: { ax: -914.4, az: 518.2, bx: -858.5, bz: 383.4, width: 22 },
  pontRoyal: { ax: -1125.3, az: 425.8, bx: -1082.2, bz: 300.9, width: 17 },
  passerelleSenghor: { ax: -1516.0, az: 242.4, bx: -1455.6, bz: 114.9, width: 11 },
  pontConcorde: { ax: -1817.3, az: -63.5, bx: -1900.7, bz: 68.9, width: 26 },
  pontAlexandre3: { ax: -2307.0, az: 47.5, bx: -2295.0, bz: -101.5, width: 20.1 },
  pontAlma: { ax: -3173.6, az: 65.3, bx: -3154.1, bz: -79.0, width: 26 },
  pontArcole: { ax: 422.4, az: 832.6, bx: 389.0, bz: 918.2, width: 19 },
  pontLouisPhilippe: { ax: 662.7, az: 1104.4, bx: 716.5, bz: 1020.8, width: 16 },
  pontArcheveche: { ax: 465.5, az: 1353.4, bx: 491.7, bz: 1290.1, width: 13 },
  pontTournelle: { ax: 734.5, az: 1472.5, bx: 794.9, bz: 1369.4, width: 18 },
  pontSully: { ax: 875.7, az: 1548.4, bx: 1191.0, bz: 1404.1, width: 20 },
};

/** Calcule le repère local d'un pont : U (A -> B), N (normal +90° vers l'amont/Est), len, yaw */
function makeBridgeFrame(b) {
  const dx = b.bx - b.ax;
  const dz = b.bz - b.az;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len;
  const uz = dz / len;
  // Si A est Rive Gauche (+Z) et B est Rive Droite (-Z), uz < 0, donc (-uz, ux) pointe vers +X (Amont / Est)
  const nx = -uz;
  const nz = ux;
  const yaw = Math.atan2(ux, uz);

  return {
    ...b,
    dx,
    dz,
    len,
    ux,
    uz,
    nx,
    nz,
    yaw,
    pointAt(t, lat = 0) {
      return {
        x: b.ax + dx * t + nx * lat,
        z: b.az + dz * t + nz * lat,
      };
    },
    // Même courbe que le tablier de paris-osm.js, qui dépasse de 4,5 m à chaque bout
    deckY(t) {
      const L = len + 9;
      return 0.066 + dos(4.5 + THREE.MathUtils.clamp(t, 0, 1) * len, L, sommet(L, b.ax + dx / 2, b.az + dz / 2));
    },
  };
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

function addBeamBetween(parent, p0, p1, w, h, mat) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.02) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
  m.lookAt(p1.x, p1.y, p1.z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** Normalise et fusionne plusieurs BufferGeometry pour construire une pièce d'InstancedMesh */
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

/**
 * ============================================================================
 * 1. PONT-NEUF : DEMI-LUNES EN PIERRE & STATUE ÉQUESTRE D'HENRI IV
 * ============================================================================
 */
function buildPontNeufDetails(staticGroup, mats) {
  const f = makeBridgeFrame(BRIDGE_COORDS.pontNeuf);
  const g = new THREE.Group();
  g.name = 'PontNeufUpgrades';

  const halfDeck = 10.6;
  const pierTs = [
    // Petit Bras (Sud, entre Quai des Grands Augustins et Île de la Cité) — large arche navigable dégagée t ∈ [0.09, 0.28] (52 m, centrée sur t=0.192)
    { t: 0.09, deckY: 5.55 },
    { t: 0.28, deckY: 6.15 },
    { t: 0.37, deckY: 5.65 },
    // Grand Bras (Nord, entre Île de la Cité et Quai du Louvre) — large arche navigable dégagée t ∈ [0.605, 0.77] (45 m, centrée sur t=0.686)
    { t: 0.54, deckY: 5.75 },
    { t: 0.605, deckY: 6.25 },
    { t: 0.77, deckY: 6.25 },
    { t: 0.85, deckY: 5.75 },
    { t: 0.92, deckY: 4.85 },
  ];

  // Piles massives + avant-becs triangulaires + balcons en demi-lune de part et d'autre
  for (const p of pierTs) {
    const center = f.pointAt(p.t, 0);
    const pg = new THREE.Group();
    pg.position.set(center.x, 0, center.z);
    pg.rotation.y = f.yaw;

    const pierH = p.deckY + 2.55;
    const pierMidY = (p.deckY - 2.55) * 0.5;
    // Corps de pile ancré dans le lit de la Seine
    addBox(pg, halfDeck * 2 + 1.4, pierH, 3.6, 0, pierMidY, 0, mats.limestone);

    // Avant-becs & balcons semi-circulaires ("demi-lunes") amont (+X local) et aval (-X local)
    for (const side of [-1, 1]) {
      const cutX = side * (halfDeck + 1.35);

      // Avant-bec triangulaire taillé en pointe face au courant
      const prow = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.35, pierH, 3), mats.limestone);
      prow.position.set(cutX, pierMidY, 0);
      prow.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      prow.castShadow = true;
      prow.receiveShadow = true;
      pg.add(prow);

      // Chapiteau en encorbellement mouluré soutenant la demi-lune
      const capY = p.deckY - 0.38;
      addCyl(pg, 2.55, 1.85, 0.72, 10, cutX, capY, 0, mats.limestone);

      // Dalle de balcon en demi-lune
      const floorY = p.deckY + 0.05;
      addCyl(pg, 2.65, 2.58, 0.28, 12, cutX, floorY, 0, mats.limestone);

      // Parapet semi-circulaire (5 segments courbes autour du demi-cercle extérieur)
      const railR = 2.42;
      const railH = 1.02;
      const segCount = 5;
      for (let s = 0; s < segCount; s++) {
        const a0 = -Math.PI * 0.5 + (s / segCount) * Math.PI;
        const a1 = -Math.PI * 0.5 + ((s + 1) / segCount) * Math.PI;
        const am = (a0 + a1) * 0.5;
        const segW = 2 * railR * Math.sin(Math.PI / (2 * segCount)) + 0.14;
        const rx = cutX + side * Math.cos(am) * railR;
        const rz = Math.sin(am) * railR;
        addBox(pg, 0.42, railH, segW, rx, floorY + railH * 0.5 + 0.1, rz, mats.limestone, 0, -side * am, 0);
        // Tablette de couronnement saillante
        addBox(pg, 0.56, 0.14, segW + 0.04, rx, floorY + railH + 0.16, rz, mats.limestone, 0, -side * am, 0);
      }

      // Banc de pierre intérieur dans la demi-lune
      addBox(pg, 0.55, 0.46, 2.2, cutX + side * 1.45, floorY + 0.34, 0, mats.limestone);

      // Corniche saillante à modillons / mascarons en bronze patiné sous le parapet
      addBox(pg, 0.52, 0.34, 3.8, side * (halfDeck + 0.3), p.deckY - 0.18, 0, mats.limestone);
      addSphere(pg, 0.24, 6, 5, side * (halfDeck + 0.62), p.deckY - 0.22, 0, mats.bronzePatina, 0.7, 1.15, 0.9);
    }

    g.add(pg);
  }

  // Bandeaux d'arches en pierre entre piles (visibles depuis le bateau en passant sous le Pont-Neuf, tirant d'air >= 5,9 m)
  const archSpans = [
    [0.03, 0.09, 5.2], [0.09, 0.28, 6.55], [0.28, 0.37, 5.8], [0.37, 0.42, 5.1],
    [0.50, 0.54, 5.2], [0.54, 0.605, 5.8], [0.605, 0.77, 6.55], [0.77, 0.85, 5.8], [0.85, 0.92, 5.1],
  ];
  for (const [t0, t1, crownY] of archSpans) {
    for (const side of [-1, 1]) {
      const pts = [];
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const t = THREE.MathUtils.lerp(t0, t1, u);
        const p = f.pointAt(t, side * (halfDeck + 0.15));
        const y = 0.65 + Math.sin(u * Math.PI) * (crownY - 1.25);
        pts.push(new THREE.Vector3(p.x, y, p.z));
      }
      addTube(g, pts, 0.34, 10, 6, mats.limestone);
    }
  }

  // ---- Statue équestre en bronze d'Henri IV (Place du Pont-Neuf / pointe Ouest Île de la Cité) ----
  // Positionnée sur le terre-plein aval du Pont-Neuf surplombant le Square du Vert-Galant, tournée vers l'Ouest
  const henriPos = f.pointAt(0.44, -18.5);
  const hg = new THREE.Group();
  hg.position.set(henriPos.x, 0, henriPos.z);
  // Orientée vers l'aval Ouest-Nord-Ouest (vers le Square du Vert-Galant et le Louvre)
  hg.rotation.y = f.yaw + Math.PI * 0.5;

  // Terre-plein octogonal en pierre ancré au niveau de l'île
  addCyl(hg, 7.2, 7.6, 3.1, 8, 0, -0.88, 0, mats.limestone);
  addCyl(hg, 6.2, 6.6, 0.38, 8, 0, 0.84, 0, mats.limestone);

  // Piédestal monumental en pierre de taille (5,1 m) + bas-reliefs en bronze
  addBox(hg, 4.0, 0.75, 5.4, 0, 1.38, 0, mats.limestone); // Embase
  addBox(hg, 3.3, 0.45, 4.7, 0, 1.98, 0, mats.limestone); // Doucine
  addBox(hg, 2.75, 3.15, 4.15, 0, 3.78, 0, mats.limestone); // Dé central
  // 2 bas-reliefs rectangulaires en bronze sur les flancs du piédestal
  addBox(hg, 2.86, 1.45, 2.8, 0, 3.85, 0, mats.bronzePatina);
  // Corniche supérieure saillante + socle de la statue
  addBox(hg, 3.45, 0.52, 4.85, 0, 5.62, 0, mats.limestone);
  addBox(hg, 2.4, 0.34, 3.75, 0, 6.05, 0, mats.limestone);

  // Cheval en bronze patiné (échelle héroïque ~3,5 m au garrot, total statue ~4,9 m)
  const baseY = 6.22;
  // Corps & poitrail
  addCyl(hg, 0.64, 0.68, 2.45, 10, 0, baseY + 1.85, 0.05, mats.bronzePatina, Math.PI * 0.5, 0, 0);
  addSphere(hg, 0.72, 9, 7, 0, baseY + 1.92, 1.12, mats.bronzePatina, 0.92, 1.05, 1.05); // Poitrail
  addSphere(hg, 0.70, 9, 7, 0, baseY + 1.88, -1.05, mats.bronzePatina, 0.94, 1.02, 1.08); // Croupe
  // Encolure galbée & tête fière
  addCyl(hg, 0.34, 0.56, 1.38, 8, 0, baseY + 2.72, 1.48, mats.bronzePatina, 0.42, 0, 0);
  addBox(hg, 0.44, 0.54, 1.02, 0, baseY + 3.24, 1.96, mats.bronzePatina, 0.48, 0, 0);
  // Crinière & queue fluide
  addBox(hg, 0.16, 1.15, 0.26, 0, baseY + 2.82, 1.24, mats.bronzePatina, 0.42, 0, 0);
  addTube(
    hg,
    [
      new THREE.Vector3(0, baseY + 1.92, -1.52),
      new THREE.Vector3(0, baseY + 1.45, -1.96),
      new THREE.Vector3(0, baseY + 0.75, -1.88),
    ],
    0.16,
    8,
    6,
    mats.bronzePatina
  );
  // 4 jambes articulées (antérieur droit levé au pas d'apparat)
  addCyl(hg, 0.17, 0.13, 1.75, 7, -0.36, baseY + 0.88, 1.05, mats.bronzePatina, -0.06, 0, 0); // Antérieur gauche posé
  addCyl(hg, 0.17, 0.14, 0.92, 7, 0.36, baseY + 1.48, 1.35, mats.bronzePatina, 0.72, 0, 0); // Antérieur droit levé (haut)
  addCyl(hg, 0.13, 0.11, 0.82, 7, 0.36, baseY + 1.12, 1.82, mats.bronzePatina, -0.38, 0, 0); // Antérieur droit levé (sabot)
  addCyl(hg, 0.19, 0.14, 1.78, 7, -0.38, baseY + 0.88, -1.08, mats.bronzePatina, 0.12, 0, 0); // Postérieur gauche
  addCyl(hg, 0.19, 0.14, 1.76, 7, 0.38, baseY + 0.88, -0.82, mats.bronzePatina, -0.14, 0, 0); // Postérieur droit

  // Roi Henri IV en armure, manteau royal & panache
  addBox(hg, 0.72, 0.45, 0.85, 0, baseY + 2.55, 0.08, mats.bronzePatina); // Selle & cuisses
  addCyl(hg, 0.32, 0.36, 1.12, 8, 0, baseY + 3.22, 0.10, mats.bronzePatina); // Cuirasse / torse
  addBox(hg, 0.96, 1.25, 0.42, 0, baseY + 3.05, -0.34, mats.bronzePatina, 0.28, 0, 0); // Manteau drapé
  addSphere(hg, 0.25, 8, 6, 0, baseY + 4.02, 0.14, mats.bronzePatina); // Tête barbue
  addCyl(hg, 0.34, 0.28, 0.22, 8, 0, baseY + 4.24, 0.12, mats.bronzePatina); // Chapeau / panache
  // Bras droit tenant le bâton de commandement vers l'avant
  addCyl(hg, 0.11, 0.13, 0.88, 6, 0.44, baseY + 3.45, 0.42, mats.bronzePatina, 0.92, 0, -0.25);
  addCyl(hg, 0.04, 0.04, 0.75, 5, 0.56, baseY + 3.68, 0.86, mats.bronzePatina, 1.15, 0, 0);
  // Bras gauche tenant les rênes
  addCyl(hg, 0.11, 0.13, 0.78, 6, -0.38, baseY + 3.28, 0.48, mats.bronzePatina, 0.82, 0, 0.22);

  g.add(hg);
  staticGroup.add(g);
}

/**
 * ============================================================================
 * 2. PONT DES ARTS : ARCHES MÉTALLIQUES AJOURÉES, PLATELAGE BOIS, GARDE-CORPS
 * ============================================================================
 */
function buildPontDesArtsDetails(staticGroup, mats, lanternPoints) {
  const f = makeBridgeFrame(BRIDGE_COORDS.pontDesArts);
  const g = new THREE.Group();
  g.name = 'PontDesArtsUpgrades';

  // 5 grandes travées métalliques ajourées (arche centrale t ∈ [0.36, 0.64] = 42,4 m, piles >= 19,7 m du chenal t=0.510 !)
  const pierTs = [0.18, 0.36, 0.64, 0.82];
  const bayEdges = [0, ...pierTs, 1];
  const halfW = 5.35;
  const ribOffsets = [-4.95, -1.65, 1.65, 4.95];

  // 4 piles fines en pierre de taille (ancrées dans le lit de la Seine, loin du chenal central)
  for (const t of pierTs) {
    const p = f.pointAt(t, 0);
    const dy = f.deckY(t);
    const pierTop = dy - 0.65;
    const pierH = pierTop + 2.6;
    const pg = new THREE.Group();
    pg.position.set(p.x, 0, p.z);
    pg.rotation.y = f.yaw;
    addBox(pg, halfW * 2 + 1.2, pierH, 2.2, 0, (pierTop - 2.6) * 0.5, 0, mats.limestone);
    // Avant-becs arrondis fins
    for (const side of [-1, 1]) {
      addCyl(pg, 1.1, 1.25, pierH, 8, side * (halfW + 0.65), (pierTop - 2.6) * 0.5, 0, mats.limestone);
    }
    g.add(pg);
  }

  // 5 arches métalliques ajourées sous le tablier + tympans en treillis
  for (let b = 0; b < bayEdges.length - 1; b++) {
    const t0 = bayEdges[b] + 0.008;
    const t1 = bayEdges[b + 1] - 0.008;
    const tMid = (t0 + t1) * 0.5;
    const crownY = f.deckY(tMid) - 0.55;
    const springY = Math.max(1.2, Math.min(f.deckY(t0), f.deckY(t1)) - 2.45);

    for (const lat of ribOffsets) {
      const pts = [];
      const steps = 10;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const t = THREE.MathUtils.lerp(t0, t1, u);
        const pt = f.pointAt(t, lat);
        const y = springY + Math.sin(u * Math.PI) * (crownY - springY);
        pts.push(new THREE.Vector3(pt.x, y, pt.z));
      }
      addTube(g, pts, 0.16, 10, 6, mats.artsIron);

      // Montants verticaux ajourés du tympan (reliant l'arc au tablier)
      for (const u of [0.18, 0.34, 0.66, 0.82]) {
        const t = THREE.MathUtils.lerp(t0, t1, u);
        const pt = f.pointAt(t, lat);
        const archY = springY + Math.sin(u * Math.PI) * (crownY - springY);
        const topY = f.deckY(t) - 0.68;
        const h = topY - archY;
        if (h > 0.25) {
          addBox(g, 0.14, h, 0.14, pt.x, archY + h * 0.5, pt.z, mats.artsIron, 0, f.yaw, 0);
        }
      }
    }

    // Entretoises transversales sous l'arche (visibles en passant dessous)
    for (const u of [0.25, 0.5, 0.75]) {
      const t = THREE.MathUtils.lerp(t0, t1, u);
      const y = springY + Math.sin(u * Math.PI) * (crownY - springY);
      const pL = f.pointAt(t, -4.95);
      const pR = f.pointAt(t, 4.95);
      addBeamBetween(g, new THREE.Vector3(pL.x, y, pL.z), new THREE.Vector3(pR.x, y, pR.z), 0.14, 0.18, mats.artsIron);
    }
  }

  // Platelage en bois (revêtement chaleureux de la passerelle piétonne suivant la courbe)
  const deckSegs = 28;
  for (let i = 0; i < deckSegs; i++) {
    const t0 = i / deckSegs;
    const t1 = (i + 1) / deckSegs;
    const p0 = f.pointAt(t0, 0);
    const p1 = f.pointAt(t1, 0);
    const y0 = f.deckY(t0) + 0.11;
    const y1 = f.deckY(t1) + 0.11;
    addBeamBetween(
      g,
      new THREE.Vector3(p0.x, y0, p0.z),
      new THREE.Vector3(p1.x, y1, p1.z),
      9.6,
      0.12,
      mats.woodBoardwalk
    );
  }

  // Garde-corps métalliques vert foncé ajourés (mains courantes, lisses & barreaux)
  for (const side of [-1, 1]) {
    const lat = side * halfW;
    const railTopPts = [];
    const railMidPts = [];
    const railBotPts = [];
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = f.pointAt(t, lat);
      const dy = f.deckY(t) + 0.12;
      railTopPts.push(new THREE.Vector3(p.x, dy + 1.08, p.z));
      railMidPts.push(new THREE.Vector3(p.x, dy + 0.56, p.z));
      railBotPts.push(new THREE.Vector3(p.x, dy + 0.14, p.z));
    }
    addTube(g, railTopPts, 0.065, 28, 5, mats.artsIron);
    addTube(g, railMidPts, 0.04, 28, 5, mats.artsIron);
    addTube(g, railBotPts, 0.055, 28, 5, mats.artsIron);

    // Barreaux verticaux réguliers + potelets moulurés au droit des piles
    const postCount = 56;
    for (let i = 1; i < postCount; i++) {
      const t = i / postCount;
      const p = f.pointAt(t, lat);
      const dy = f.deckY(t) + 0.12;
      const isMajor = i % 8 === 0;
      const thickness = isMajor ? 0.14 : 0.055;
      addBox(g, thickness, 1.08, thickness, p.x, dy + 0.56, p.z, mats.artsIron, 0, f.yaw, 0);
    }

    // 7 réverbères Belle Époque par côté (= 14 lanternes sur le Pont des Arts)
    for (let k = 1; k <= 7; k++) {
      const t = k / 8;
      const p = f.pointAt(t, lat);
      const dy = f.deckY(t) + 0.14;
      lanternPoints.push({ x: p.x, y: dy, z: p.z, yaw: f.yaw, scale: 0.92 });
    }
  }

  staticGroup.add(g);
}

/**
 * ============================================================================
 * 3. PONT DE L'ALMA : PILE AMONT & STATUE DU ZOUAVE
 * ============================================================================
 */
function buildPontAlmaZouave(staticGroup, mats) {
  const f = makeBridgeFrame(BRIDGE_COORDS.pontAlma);
  const g = new THREE.Group();
  g.name = 'PontAlmaZouave';

  // Pile en pierre patinée, statue plus claire et éclairée la nuit : le Zouave se détache
  const pierrePile = new THREE.MeshStandardMaterial({ color: 0x6f675a, roughness: 0.92 });
  const pierreZouave = new THREE.MeshStandardMaterial({ color: 0xc2b69c, roughness: 0.85 });
  pierreZouave.defines = { ...pierreZouave.defines, EN_LUMIERE: '0.12' };

  // Pile en rivière décalée côté Rive Droite (t = 0.72, ~24,5 m à tribord du chenal navigable t = 0.551)
  // pour que le Bateau-Mouche longe le Zouave sans jamais entrer en collision avec la pile !
  const pierT = 0.72;
  const pierCenter = f.pointAt(pierT, 0);
  const deckY = f.deckY(pierT);

  const pg = new THREE.Group();
  pg.position.set(pierCenter.x, 0, pierCenter.z);
  pg.rotation.y = f.yaw;

  // Corps de pile sous le tablier (ancré dans le lit de la Seine)
  const pierTop = deckY - 0.65;
  const pierH = pierTop + 2.6;
  addBox(pg, 26.8, pierH, 4.4, 0, (pierTop - 2.6) * 0.5, 0, pierrePile);

  // Avant-bec amont (x = -14.8 local -> (-uz, ux) = plein Est / Amont, dégagé devant le tablier)
  const cutX = -14.8;
  const baseTopY = 0.72;
  const subH = baseTopY + 2.6;
  addCyl(pg, 2.35, 2.65, subH, 10, cutX, (baseTopY - 2.6) * 0.5, 0, pierrePile);
  // Dosseret monumental en pierre reliant le Zouave au flanc amont du pont
  addBox(pg, 2.6, deckY + 0.85, 3.3, -13.4, (deckY + 0.85) * 0.5 - 0.1, 0, pierrePile);

  // Piédestal du Zouave (repère historique des crues de la Seine)
  addBox(pg, 2.1, 0.55, 2.2, cutX - 0.2, baseTopY + 0.28, 0, pierrePile);
  addBox(pg, 1.65, 0.42, 1.75, cutX - 0.2, baseTopY + 0.76, 0, pierrePile);

  // ---- Statue sculptée du Zouave (4,6 m de haut, tourné vers l'amont -X local / Est) ----
  const zg = new THREE.Group();
  zg.position.set(cutX - 0.42, baseTopY + 0.97, 0);
  zg.rotation.y = Math.PI;
  // Dans zg, +X = devant (Amont / Est après rotation PI), +Z = droite du Zouave, -Z = gauche du Zouave

  // Socle fin sous les bottes
  addBox(zg, 1.32, 0.18, 1.28, 0, 0.09, 0, pierreZouave);

  // Bottes & guêtres blanches sculptées
  addCyl(zg, 0.17, 0.19, 0.78, 8, 0.05, 0.55, 0.28, pierreZouave);
  addCyl(zg, 0.17, 0.19, 0.78, 8, -0.04, 0.55, -0.28, pierreZouave);

  // Sarouel (pantalon bouffant plissé caractéristique des Zouaves)
  addSphere(zg, 0.46, 9, 7, 0.02, 1.42, 0.28, pierreZouave, 0.95, 1.48, 0.92);
  addSphere(zg, 0.46, 9, 7, -0.02, 1.42, -0.28, pierreZouave, 0.95, 1.48, 0.92);
  addCyl(zg, 0.48, 0.56, 0.58, 9, 0, 1.88, 0, pierreZouave);

  // Large ceinture de tissu drapée à la taille
  addCyl(zg, 0.46, 0.49, 0.34, 10, 0, 2.22, 0, pierreZouave);

  // Veste courte brodée (boléro) & large buste martial
  addCyl(zg, 0.54, 0.44, 1.05, 10, 0, 2.88, 0, pierreZouave);
  // Épaules sculptées
  addSphere(zg, 0.26, 8, 6, 0, 3.28, 0.54, pierreZouave);
  addSphere(zg, 0.26, 8, 6, 0, 3.28, -0.54, pierreZouave);

  // Cou, tête barbue & chéchia / fez incliné avec gland
  addCyl(zg, 0.18, 0.21, 0.26, 8, 0.02, 3.52, 0, pierreZouave);
  addSphere(zg, 0.29, 9, 7, 0.04, 3.84, 0, pierreZouave, 0.95, 1.08, 0.88);
  // Barbe sculptée
  addBox(zg, 0.22, 0.28, 0.26, 0.22, 3.68, 0, pierreZouave);
  // Chéchia / Fez emblématique légèrement incliné
  addCyl(zg, 0.22, 0.29, 0.36, 9, -0.02, 4.18, -0.02, pierreZouave, 0, 0, 0.14);
  addCyl(zg, 0.06, 0.08, 0.26, 6, -0.18, 4.12, -0.18, pierreZouave, 0, 0, 0.45); // Gland de chéchia

  // Bras droit tenant le long fusil appuyé verticalement sur le socle
  addCyl(zg, 0.15, 0.14, 0.82, 7, 0.16, 2.86, 0.62, pierreZouave, 0.18, 0, -0.22);
  addCyl(zg, 0.13, 0.12, 0.68, 7, 0.34, 2.38, 0.56, pierreZouave, -0.25, 0, -0.35);
  // Fusil vertical (crosse au sol + canon dressé jusqu'à l'épaule)
  addBox(zg, 0.14, 0.55, 0.22, 0.42, 0.46, 0.52, pierreZouave);
  addCyl(zg, 0.065, 0.085, 2.85, 7, 0.42, 2.02, 0.52, pierreZouave);

  // Bras gauche fièrement posé sur la hanche
  addCyl(zg, 0.15, 0.13, 0.72, 7, 0.04, 2.94, -0.68, pierreZouave, -0.35, 0, 0);
  addCyl(zg, 0.13, 0.12, 0.62, 7, 0.16, 2.48, -0.64, pierreZouave, 0.52, 0, -0.15);

  pg.add(zg);
  g.add(pg);

  // ---- LA FLAMME DE LA LIBERTÉ (Place Diana, débouché Rive Droite du Pont de l'Alma : 48.86425°N, 2.30105°E) ----
  // Réplique grandeur nature (3,5 m) de la flamme de la Statue de la Liberté sur piédestal octogonal marbre noir & granit
  // Coordonnées monde exactes : x = (2.30105 - 2.3450)*73150 = -3215.0, z = -(48.86425 - 48.8634)*111195 = -94.5
  const fg = new THREE.Group();
  fg.name = 'FlammeDeLaLiberte';
  fg.position.set(-3215.0, 0.0, -94.5);

  // Socle à degrés en granit sombre & piédestal octogonal en marbre noir/gris foncé (y = 0..3,65 m)
  addCyl(fg, 3.6, 3.9, 0.55, 8, 0, 0.275, 0, mats.artsIron);
  addCyl(fg, 2.8, 3.1, 0.48, 8, 0, 0.78, 0, mats.artsIron);
  addCyl(fg, 1.85, 2.15, 2.15, 8, 0, 2.08, 0, mats.artsIron);
  addCyl(fg, 2.15, 1.92, 0.36, 8, 0, 3.32, 0, mats.limestone);
  // Couronne / coupelle de torche en bronze doré (y = 3,5..4,0 m)
  addCyl(fg, 1.25, 0.85, 0.55, 12, 0, 3.76, 0, mats.gildedBronze);
  // Flamme dorée sculptée de 3,5 m (langues de feu torsadées s'élevant jusqu'à y = 7,35 m)
  addSphere(fg, 1.05, 10, 8, 0, 4.48, 0, mats.gildedBronze, 0.92, 1.25, 0.92);
  addTube(
    fg,
    [
      new THREE.Vector3(0.0, 4.15, 0.0),
      new THREE.Vector3(0.32, 5.15, 0.18),
      new THREE.Vector3(-0.18, 6.25, -0.14),
      new THREE.Vector3(0.08, 7.35, 0.06),
    ],
    0.46,
    12,
    8,
    mats.gildedBronze
  );
  // Langues de feu secondaires enveloppant le cœur de la flamme
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + 0.4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    addTube(
      fg,
      [
        new THREE.Vector3(ca * 0.65, 4.15, sa * 0.65),
        new THREE.Vector3(ca * 0.78, 5.05, sa * 0.78),
        new THREE.Vector3(ca * 0.25, 6.15, sa * 0.25),
      ],
      0.22,
      8,
      6,
      mats.gildedBronze
    );
  }
  g.add(fg);

  staticGroup.add(g);
}

/**
 * ============================================================================
 * 4. PONT ALEXANDRE-III : ARCS SURBAISSÉS BLEU-GRIS & MÉDAILLONS DORÉS
 * ============================================================================
 */
function buildPontAlexandre3Details(staticGroup, mats) {
  const f = makeBridgeFrame(BRIDGE_COORDS.pontAlexandre3);
  const g = new THREE.Group();
  g.name = 'PontAlexandre3Upgrades';

  // 6 arcs métalliques surbaissés en acier moulé bleu-gris sous l'arche unique (t = 0.06..0.94)
  const ribLats = [-9.85, -6.0, -2.0, 2.0, 6.0, 9.85];
  const tStart = 0.06;
  const tEnd = 0.94;
  const springY = 1.25;
  const crownY = 6.32;

  for (const lat of ribLats) {
    const isOuter = Math.abs(lat) > 9.0;
    const pts = [];
    const steps = 22;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const t = THREE.MathUtils.lerp(tStart, tEnd, u);
      const p = f.pointAt(t, lat);
      const y = springY + Math.sin(u * Math.PI) * (crownY - springY);
      pts.push(new THREE.Vector3(p.x, y, p.z));
    }
    addTube(g, pts, isOuter ? 0.34 : 0.24, 22, 6, mats.alexSteel);

    // Montants de tympan reliant l'arc métallique au dessous du tablier
    const struts = 11;
    for (let s = 1; s < struts; s++) {
      const u = s / struts;
      const t = THREE.MathUtils.lerp(tStart, tEnd, u);
      const p = f.pointAt(t, lat);
      const archY = springY + Math.sin(u * Math.PI) * (crownY - springY);
      const deckBot = f.deckY(t) - 0.72;
      const h = deckBot - archY;
      if (h > 0.22) {
        addBox(g, 0.22, h, 0.22, p.x, archY + h * 0.5, p.z, mats.alexSteel, 0, f.yaw, 0);
      }
    }
  }

  // Contreventements transversaux sous le tablier (visibles en passant dessous en bateau)
  const crossCount = 13;
  for (let c = 1; c < crossCount; c++) {
    const u = c / crossCount;
    const t = THREE.MathUtils.lerp(tStart, tEnd, u);
    const y = springY + Math.sin(u * Math.PI) * (crownY - springY);
    const pL = f.pointAt(t, -9.85);
    const pR = f.pointAt(t, 9.85);
    addBeamBetween(
      g,
      new THREE.Vector3(pL.x, y, pL.z),
      new THREE.Vector3(pR.x, y, pR.z),
      0.24,
      0.28,
      mats.alexSteel
    );
  }

  // ---- Médaillons centraux dorés ("Nymphes de la Seine" & "Nymphes de la Néva") amont & aval ----
  for (const side of [-1, 1]) {
    const midPt = f.pointAt(0.5, side * 10.48);
    const mg = new THREE.Group();
    mg.position.set(midPt.x, 6.92, midPt.z);
    // Face tournée vers l'amont (+N) ou l'aval (-N)
    mg.rotation.y = f.yaw + (side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);

    // Écusson central doré + couronne de lauriers en relief
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.22, 8, 18), mats.gildedBronze);
    wreath.scale.set(1.18, 0.92, 0.85);
    wreath.castShadow = true;
    wreath.receiveShadow = true;
    mg.add(wreath);

    // Blason central convexe
    addSphere(mg, 1.12, 10, 8, 0, 0, 0.08, mats.gildedBronze, 1.05, 0.88, 0.28);
    // Couronne sommitale rayonnante
    addBox(mg, 1.55, 0.45, 0.32, 0, 1.48, 0.14, mats.gildedBronze);
    addSphere(mg, 0.42, 8, 6, 0, 1.78, 0.14, mats.gildedBronze, 1.4, 0.7, 0.6);
    // Volutes & ailes allégoriques flanquant le médaillon
    for (const sx of [-1, 1]) {
      addBox(mg, 2.35, 0.68, 0.28, sx * 2.55, 0.12, 0.06, mats.gildedBronze, 0, 0, -sx * 0.16);
      addSphere(mg, 0.56, 8, 6, sx * 1.95, -0.35, 0.12, mats.gildedBronze, 1.3, 0.65, 0.55);
    }
    g.add(mg);

    // Guirlandes dorées suspendues le long de l'arc extérieur de part et d'autre du médaillon
    for (const [u0, u1] of [[0.22, 0.34], [0.35, 0.46], [0.54, 0.65], [0.66, 0.78]]) {
      const garlandPts = [];
      for (let k = 0; k <= 6; k++) {
        const s = k / 6;
        const u = THREE.MathUtils.lerp(u0, u1, s);
        const t = THREE.MathUtils.lerp(tStart, tEnd, u);
        const p = f.pointAt(t, side * 10.22);
        const archY = springY + Math.sin(u * Math.PI) * (crownY - springY);
        const sag = -Math.sin(s * Math.PI) * 0.48;
        garlandPts.push(new THREE.Vector3(p.x, archY + 0.52 + sag, p.z));
      }
      addTube(g, garlandPts, 0.11, 8, 5, mats.gildedBronze);
    }
  }

  staticGroup.add(g);
}

/**
 * ============================================================================
 * 5. QUAIS DE SEINE VIVANTS : 60 BOUQUINISTES & RÉVERBÈRES (INSTANCEDMESH)
 * ============================================================================
 */
function createBouquinisteGeometries() {
  // 1) Boîte vert wagon emblématique (~2,45 m × 1,05 m × 0,95 m fermée / ~2,05 m couvercle ouvert)
  // posée fièrement au sommet du parapet pierre (y = 0,95 m) pour être parfaitement lisible depuis la Seine !
  const body = new THREE.BoxGeometry(2.45, 0.92, 1.02);
  body.translate(0, 0.46, 0);

  // Couvercle métallique relevé sur charnières (~68°, haut de 2,02 m au-dessus du parapet)
  const lid = new THREE.BoxGeometry(2.48, 0.10, 1.06);
  lid.translate(0, 0, -0.52);
  lid.rotateX(1.16);
  lid.translate(0, 0.92, 0.48);

  // Béquilles latérales maintenant le couvercle ouvert
  const stayL = new THREE.BoxGeometry(0.06, 0.84, 0.06);
  stayL.rotateX(-0.34);
  stayL.translate(-1.16, 1.24, 0.16);

  const stayR = new THREE.BoxGeometry(0.06, 0.84, 0.06);
  stayR.rotateX(-0.34);
  stayR.translate(1.16, 1.24, 0.16);

  const boxGeo = mergeParts([body, lid, stayL, stayR]);

  // 2) Étals de livres anciens, panneau crème & gravures colorées visibles depuis le quai ET le bateau
  const b1 = new THREE.BoxGeometry(0.68, 0.32, 0.74);
  b1.translate(-0.74, 1.02, 0.0);
  const b2 = new THREE.BoxGeometry(0.66, 0.38, 0.72);
  b2.translate(0.0, 1.05, 0.0);
  const b3 = new THREE.BoxGeometry(0.68, 0.34, 0.74);
  b3.translate(0.74, 1.03, 0.0);
  // Panneau clair d'estampes / affiches épinglées sous le couvercle + bandeau visible côté fleuve
  const printPanel = new THREE.BoxGeometry(2.16, 0.78, 0.06);
  printPanel.rotateX(-0.41);
  printPanel.translate(0, 1.44, 0.24);
  const riverTrim = new THREE.BoxGeometry(2.18, 0.52, 0.05);
  riverTrim.rotateX(-0.41);
  riverTrim.translate(0, 1.46, 0.34);

  const booksGeo = mergeParts([b1, b2, b3, printPanel, riverTrim]);
  return { boxGeo, booksGeo };
}

function createLanternGeometries() {
  // 1) Fût de réverbère parisien Belle Époque en fonte vert foncé (hauteur ~4,2 m)
  const base = new THREE.CylinderGeometry(0.18, 0.28, 0.95, 7);
  base.translate(0, 0.475, 0);

  const collar = new THREE.CylinderGeometry(0.22, 0.18, 0.18, 7);
  collar.translate(0, 1.04, 0);

  const shaft = new THREE.CylinderGeometry(0.075, 0.13, 2.55, 7);
  shaft.translate(0, 2.38, 0);

  const cradle = new THREE.CylinderGeometry(0.24, 0.10, 0.22, 6);
  cradle.translate(0, 3.72, 0);

  const cap = new THREE.ConeGeometry(0.32, 0.34, 6);
  cap.translate(0, 4.46, 0);

  const postGeo = mergeParts([base, collar, shaft, cradle, cap]);

  // 2) Globe / lanterne vitrée hexagonale à lueur chaude
  const globeGeo = new THREE.CylinderGeometry(0.25, 0.18, 0.52, 6);
  globeGeo.translate(0, 4.08, 0);

  return { postGeo, globeGeo };
}

/**
 * Génère les positions de Bouquinistes (~105 boîtes le long des 6 grands quais dont
 * Quai Anatole-France & Quai Voltaire face au Chapitre 5 de la Croisière) et des réverbères.
 */
function buildBouquinistesAndLanterns(rootGroup, staticGroup, mats, bridgeLanterns) {
  // 6 quais historiques de Bouquinistes (grappes contiguës de 5 boîtes posées sur parapet pierre)
  const bouquinisteQuays = [
    {
      name: 'Quai Anatole-France',
      ax: BRIDGE_COORDS.passerelleSenghor.ax,
      az: BRIDGE_COORDS.passerelleSenghor.az,
      bx: BRIDGE_COORDS.pontRoyal.ax,
      bz: BRIDGE_COORDS.pontRoyal.az,
      inlandOffset: 1.5, // Bord exact du parapet Rive Gauche (face Chapitre 5 / Orsay)
      clusters: 4,
      perCluster: 5,
    },
    {
      name: 'Quai Voltaire',
      ax: BRIDGE_COORDS.pontRoyal.ax,
      az: BRIDGE_COORDS.pontRoyal.az,
      bx: BRIDGE_COORDS.pontDuCarrousel.ax,
      bz: BRIDGE_COORDS.pontDuCarrousel.az,
      inlandOffset: 1.5, // Bord exact du parapet Rive Gauche (face Chapitre 5)
      clusters: 4,
      perCluster: 5,
    },
    {
      name: 'Quai Malaquais',
      ax: BRIDGE_COORDS.pontDuCarrousel.ax,
      az: BRIDGE_COORDS.pontDuCarrousel.az,
      bx: BRIDGE_COORDS.pontDesArts.ax,
      bz: BRIDGE_COORDS.pontDesArts.az,
      inlandOffset: 1.5, // Vers le Sud (Rive Gauche)
      clusters: 4,
      perCluster: 5,
    },
    {
      name: 'Quai de Conti',
      ax: BRIDGE_COORDS.pontDesArts.ax,
      az: BRIDGE_COORDS.pontDesArts.az,
      bx: BRIDGE_COORDS.pontNeuf.ax,
      bz: BRIDGE_COORDS.pontNeuf.az,
      inlandOffset: 1.5, // Vers le Sud (Rive Gauche)
      clusters: 3,
      perCluster: 5,
    },
    {
      name: "Quai de l'Hôtel de Ville",
      ax: BRIDGE_COORDS.pontArcole.ax,
      az: BRIDGE_COORDS.pontArcole.az,
      bx: BRIDGE_COORDS.pontLouisPhilippe.bx,
      bz: BRIDGE_COORDS.pontLouisPhilippe.bz,
      inlandOffset: -1.5, // Vers le Nord (Rive Droite)
      clusters: 3,
      perCluster: 5,
    },
    {
      name: 'Quai de la Tournelle',
      ax: BRIDGE_COORDS.pontArcheveche.ax,
      az: BRIDGE_COORDS.pontArcheveche.az,
      bx: BRIDGE_COORDS.pontTournelle.ax,
      bz: BRIDGE_COORDS.pontTournelle.az,
      inlandOffset: 1.5, // Vers le Sud (Rive Gauche)
      clusters: 3,
      perCluster: 5,
    },
  ];

  const BOUQ_BASE_Y = 0.96; // Au sommet du muret-parapet en pierre visible depuis l'eau
  const bouquinistePlacements = [];
  const lanternPlacements = [...bridgeLanterns];

  for (const q of bouquinisteQuays) {
    const dx = q.bx - q.ax;
    const dz = q.bz - q.az;
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len;
    const uz = dz / len;
    // Normal vers la droite du segment (A->B allant vers +X : (-uz, ux) pointe vers +Z = Sud)
    const nx = -uz;
    const nz = ux;
    const faceSign = q.inlandOffset >= 0 ? 1 : -1;
    // Orientation : couvercle ouvert vers la Seine (-faceSign) pour montrer livres & gravures depuis le bateau !
    const yaw = Math.atan2(-nx * faceSign, -nz * faceSign);
    const parapetYaw = Math.atan2(ux, uz);

    // Regroupement authentique par grappes contiguës de 5 boîtes + socle parapet en pierre sous chaque grappe
    const clusters = q.clusters || 4;
    const perCluster = q.perCluster || 5;
    const step = 2.65;
    for (let c = 0; c < clusters; c++) {
      const centerT = 0.12 + (c / Math.max(1, clusters - 1)) * 0.76;
      const cx = q.ax + dx * centerT + nx * q.inlandOffset;
      const cz = q.az + dz * centerT + nz * q.inlandOffset;

      // Muret-parapet en pierre de taille (y = 0..0,96 m) sur lequel reposent fièrement les boîtes vertes
      addBox(staticGroup, 1.15, 0.96, perCluster * step + 1.2, cx, 0.48, cz, mats.limestone, 0, parapetYaw, 0);

      for (let j = 0; j < perCluster; j++) {
        const along = (j - (perCluster - 1) * 0.5) * step;
        bouquinistePlacements.push({
          x: cx + ux * along,
          y: BOUQ_BASE_Y,
          z: cz + uz * along,
          yaw,
        });
      }
    }

    // Réverbères de quai espacés régulièrement le long du parapet
    const lampCount = 7;
    for (let l = 0; l < lampCount; l++) {
      const t = 0.08 + (l / (lampCount - 1)) * 0.84;
      lanternPlacements.push({
        x: q.ax + dx * t + nx * (q.inlandOffset * 2.1),
        y: QUAY_PARAPET_Y,
        z: q.az + dz * t + nz * (q.inlandOffset * 2.1),
        yaw,
        scale: 1.0,
      });
    }
  }

  // Quais supplémentaires le long de la croisière Bateau-Mouche (Orsay, Tuileries, Conférence) pour les réverbères
  const extraLanternQuays = [
    // Quai Anatole-France / Quai d'Orsay (Rive Gauche, A->B vers l'Ouest => normal (-uz, ux) pointe Nord/fleuve, donc -3.0 = Sud/terre)
    {
      ax: BRIDGE_COORDS.pontRoyal.ax,
      az: BRIDGE_COORDS.pontRoyal.az,
      bx: BRIDGE_COORDS.pontConcorde.bx,
      bz: BRIDGE_COORDS.pontConcorde.bz,
      inlandOffset: -3.0,
      count: 10,
    },
    {
      ax: BRIDGE_COORDS.pontConcorde.bx,
      az: BRIDGE_COORDS.pontConcorde.bz,
      bx: BRIDGE_COORDS.pontAlexandre3.ax,
      bz: BRIDGE_COORDS.pontAlexandre3.az,
      inlandOffset: -3.0,
      count: 8,
    },
    // Quai d'Orsay (Pont Alexandre-III -> Pont de l'Alma, vers l'Ouest => -3.0 = Sud/terre)
    {
      ax: BRIDGE_COORDS.pontAlexandre3.ax,
      az: BRIDGE_COORDS.pontAlexandre3.az,
      bx: BRIDGE_COORDS.pontAlma.ax,
      bz: BRIDGE_COORDS.pontAlma.az,
      inlandOffset: -3.0,
      count: 12,
    },
    // Port de la Conférence / Cours la Reine (Rive Droite, Pont de l'Alma -> Pont Alexandre-III)
    {
      ax: BRIDGE_COORDS.pontAlma.bx,
      az: BRIDGE_COORDS.pontAlma.bz,
      bx: BRIDGE_COORDS.pontAlexandre3.bx,
      bz: BRIDGE_COORDS.pontAlexandre3.bz,
      inlandOffset: -3.0,
      count: 12,
    },
    // Quai des Tuileries (Rive Droite, Pont Royal -> Pont du Carrousel)
    {
      ax: BRIDGE_COORDS.pontRoyal.bx,
      az: BRIDGE_COORDS.pontRoyal.bz,
      bx: BRIDGE_COORDS.pontDuCarrousel.bx,
      bz: BRIDGE_COORDS.pontDuCarrousel.bz,
      inlandOffset: -3.0,
      count: 6,
    },
  ];

  for (const eq of extraLanternQuays) {
    const dx = eq.bx - eq.ax;
    const dz = eq.bz - eq.az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    for (let i = 0; i < eq.count; i++) {
      const t = 0.06 + (i / Math.max(1, eq.count - 1)) * 0.88;
      lanternPlacements.push({
        x: eq.ax + dx * t + nx * eq.inlandOffset,
        y: QUAY_PARAPET_Y,
        z: eq.az + dz * t + nz * eq.inlandOffset,
        yaw: 0,
        scale: 1.0,
      });
    }
  }

  // ---- InstancedMesh des 60 Bouquinistes (2 draw calls : boîtes + livres/gravures) ----
  const { boxGeo, booksGeo } = createBouquinisteGeometries();
  const matBouquinisteGreen = new THREE.MeshStandardMaterial({
    color: 0x26633a, // Vert wagon parisien franc et lisible depuis la Seine
    roughness: 0.54,
    metalness: 0.14,
  });
  const matBouquinisteBooks = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
  });

  const bCount = bouquinistePlacements.length;
  const boxesInst = new THREE.InstancedMesh(boxGeo, matBouquinisteGreen, bCount);
  boxesInst.name = 'BouquinistesBoxes';
  boxesInst.castShadow = true;
  boxesInst.receiveShadow = true;

  const booksInst = new THREE.InstancedMesh(booksGeo, matBouquinisteBooks, bCount);
  booksInst.name = 'BouquinistesBooks';
  booksInst.receiveShadow = true;

  const bookPalette = [
    new THREE.Color(0xe6d3ad), // Papier ancien ivoire
    new THREE.Color(0xc9965c), // Reliure cuir ocre
    new THREE.Color(0x9e3b33), // Reliure bordeaux
    new THREE.Color(0x3a5a78), // Estampe bleu prusse
    new THREE.Color(0xd8c39e), // Parchemin crème
  ];

  const dummy = new THREE.Object3D();
  for (let i = 0; i < bCount; i++) {
    const bp = bouquinistePlacements[i];
    dummy.position.set(bp.x, bp.y, bp.z);
    dummy.rotation.set(0, bp.yaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    boxesInst.setMatrixAt(i, dummy.matrix);
    booksInst.setMatrixAt(i, dummy.matrix);
    booksInst.setColorAt(i, bookPalette[i % bookPalette.length]);
  }
  boxesInst.instanceMatrix.needsUpdate = true;
  booksInst.instanceMatrix.needsUpdate = true;
  if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
  rootGroup.add(boxesInst, booksInst);

  // ---- InstancedMesh des réverbères de quais & Pont des Arts (2 draw calls : fûts + globes) ----
  const { postGeo, globeGeo } = createLanternGeometries();
  const matLanternPost = new THREE.MeshStandardMaterial({
    color: 0x1c3128, // Fonte parisienne vert très sombre
    roughness: 0.56,
    metalness: 0.32,
  });
  const matLanternGlobe = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    emissive: new THREE.Color(0xffb44c),
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.04,
  });

  const lCount = lanternPlacements.length;
  const postsInst = new THREE.InstancedMesh(postGeo, matLanternPost, lCount);
  postsInst.name = 'SeineLanternPosts';
  postsInst.castShadow = true;
  postsInst.receiveShadow = true;

  const globesInst = new THREE.InstancedMesh(globeGeo, matLanternGlobe, lCount);
  globesInst.name = 'SeineLanternGlobes';

  for (let i = 0; i < lCount; i++) {
    const lp = lanternPlacements[i];
    dummy.position.set(lp.x, lp.y, lp.z);
    dummy.rotation.set(0, lp.yaw || 0, 0);
    const s = lp.scale || 1.0;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    postsInst.setMatrixAt(i, dummy.matrix);
    globesInst.setMatrixAt(i, dummy.matrix);
  }
  postsInst.instanceMatrix.needsUpdate = true;
  globesInst.instanceMatrix.needsUpdate = true;
  rootGroup.add(postsInst, globesInst);

  return { matLanternGlobe };
}

/**
 * Construit les améliorations architecturales haute fidélité des ponts emblématiques
 * et des quais de Seine le long de la croisière Bateau-Mouche.
 *
 * @param {THREE.Scene} [scene]
 * @returns {{ group: THREE.Group, update: (dt: number, nightFactor?: number) => void }}
 */
export function buildSeineBridgesAndQuays(scene) {
  const group = new THREE.Group();
  group.name = 'SeineBridgesAndQuaysGroup';

  // Matériaux partagés (6 matériaux statiques -> 6 draw calls après mergeStaticGroupByMaterial)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      name: 'SeineBridgeLimestone',
      color: 0xdcd1bc, // Pierre de taille parisienne claire
      roughness: 0.85,
      metalness: 0.04,
    }),
    bronzePatina: new THREE.MeshStandardMaterial({
      name: 'SeineStatueBronze',
      color: 0x3b5246, // Bronze statuaire patiné vert-brun (Henri IV)
      roughness: 0.46,
      metalness: 0.42,
    }),
    artsIron: new THREE.MeshStandardMaterial({
      name: 'PontDesArtsIron',
      color: 0x264439, // Fer forgé vert foncé parisien (Pont des Arts)
      roughness: 0.54,
      metalness: 0.34,
    }),
    woodBoardwalk: new THREE.MeshStandardMaterial({
      name: 'PontDesArtsWood',
      color: 0x9c7b57, // Platelage bois chaud patiné
      roughness: 0.88,
      metalness: 0.02,
    }),
    alexSteel: new THREE.MeshStandardMaterial({
      name: 'PontAlexandre3Steel',
      color: 0x5c727e, // Acier moulé bleu-gris du Pont Alexandre-III
      roughness: 0.52,
      metalness: 0.36,
    }),
    gildedBronze: new THREE.MeshStandardMaterial({
      name: 'PontAlexandre3Gold',
      color: 0xe8be56, // Bronze doré à la feuille (Flamme de la Liberté & accents)
      emissive: new THREE.Color(0xd99628),
      emissiveIntensity: 0.08,
      roughness: 0.26,
      metalness: 0.78,
    }),
  };

  const staticGroup = new THREE.Group();
  staticGroup.name = 'SeineBridgesStaticMerged';
  const bridgeLanternPoints = [];

  // (1. Pont-Neuf désormais modélisé en haute fidélité dans js/monuments/pont-neuf-hd.js)

  // 2. Pont des Arts : arches ajourées, platelage bois, garde-corps & 14 lanternes
  buildPontDesArtsDetails(staticGroup, mats, bridgeLanternPoints);

  // 3. Pont de l'Alma : pile amont & statue du Zouave
  buildPontAlmaZouave(staticGroup, mats);

  // (Pont Alexandre-III désormais modélisé en haute fidélité Belle Époque dans js/monuments/pont-alexandre-iii.js)

  // 5. Quais de Seine vivants : ~105 Bouquinistes (parapets pierre fusionnés) + réverbères (4 draw calls InstancedMesh)
  const { matLanternGlobe } = buildBouquinistesAndLanterns(group, staticGroup, mats, bridgeLanternPoints);

  // Fusion géométrique statique par matériau (~6 draw calls)
  mergeStaticGroupByMaterial(staticGroup);
  group.add(staticGroup);

  if (scene) {
    scene.add(group);
  }

  let elapsed = 0;
  function update(dt, nightFactor = 0) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += safeDt;
    const nf = Number.isFinite(nightFactor) ? THREE.MathUtils.clamp(nightFactor, 0, 1) : 0;
    // Rampe douce de la lueur ambrée des lanternes de quai, du Pont des Arts et de la Flamme de la Liberté à la tombée de la nuit
    const shimmer = 1.0 + Math.sin(elapsed * 2.1) * 0.03;
    const smoothNf = nf * nf * (3 - 2 * nf);
    matLanternGlobe.emissiveIntensity = THREE.MathUtils.lerp(0.18, 2.65, smoothNf) * shimmer;
    mats.gildedBronze.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.85, smoothNf) * shimmer;
  }

  return { group, update };
}
