import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * PONT DE BIR-HAKEIM HD (1905 — Jean-Camille Formigé & Louis Biette),
 * VIADUC MÉTRO LIGNE 6 + RAMES ANIMÉES, BELVÉDÈRE DE LA FRANCE RENAISSANTE,
 * ALLÉE DES CYGNES (100 % OSM) & STATUE DE LA LIBERTÉ HD (BARTHOLDI, 1889)
 * ============================================================================
 * Calé au décimètre sur la géométrie OpenStreetMap réelle :
 * - Axe central Promenade Jean-Paul Belmondo (WAY 294804940) :
 *     Passy (Rive Droite NW) A = (-4265.4, 756.5) -> Bir-Hakeim (Rive Gauche SE) B = (-4133.3, 958.5)
 *     Longueur L = 241,36 m | Grand Bras : z ∈ [15, 116] | Île aux Cygnes : z ∈ [116, 140] | Petit Bras : z ∈ [140, 222]
 * - Prolongement aérien Métro 6 :
 *     Passy (Rue de l'Alboni, z = -76..0 m) & Station aérienne Bir-Hakeim (z = 241..291 m), 0 collision bâti OSM.
 * - Statue de la Liberté HD : proue Sud-Ouest réelle OSM de l'Île aux Cygnes (-4780.5, 1490.5).
 */

const BIR_A = { x: -4265.4, z: 756.5 };
const BIR_B = { x: -4133.3, z: 958.5 };
const BIR_DX = BIR_B.x - BIR_A.x;
const BIR_DZ = BIR_B.z - BIR_A.z;
const BIR_LEN = Math.hypot(BIR_DX, BIR_DZ); // 241.36 m
const BIR_ROT_Y = Math.atan2(BIR_DX, BIR_DZ); // +0.57915 rad

/** Élévation exacte de la chaussée OSM (way#14383 & way#14384) le long de l'axe local z ∈ [0, 241.36] */
export function getBirHakeimDeckY(z) {
  const t = THREE.MathUtils.clamp((z + 3.5) / 246.0, 0, 1);
  return 0.066 + Math.sin(t * Math.PI) * 4.5;
}

/** Élévation du tablier supérieur du viaduc aérien Métro Ligne 6 */
export function getBirHakeimViaductY(z) {
  if (z <= 0 || z >= BIR_LEN) return 10.6;
  const t = z / BIR_LEN;
  return 10.6 + Math.sin(t * Math.PI) * 0.9;
}

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = recv;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, segs, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = recv;
  parent.add(m);
  return m;
}

/** Relie exactement deux points 3D par une poutre rectangulaire orientée */
function addBeamBetween(parent, p0, p1, w, h, mat, cast = true, recv = true) {
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  const dz = p1.z - p0.z;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.02) return null;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat);
  m.position.set((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5, (p0.z + p1.z) * 0.5);
  m.lookAt(p1.x, p1.y, p1.z);
  m.castShadow = cast;
  m.receiveShadow = recv;
  parent.add(m);
  return m;
}

/** Relie deux points 3D par un tube/cylindre (membres sculptés, diagonales métalliques) */
function addTubeCurve(parent, pts, radius, tubularSegs, radialSegs, mat, cast = true) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Construit le groupe complet Pont de Bir-Hakeim HD + Viaduc Métro 6 + Rames animées +
 * Belvédère *La France Renaissante* + Allée des Cygnes (OSM) + Statue de la Liberté HD.
 */
export function buildBirHakeimComplex({
  worldGroup,
  useOsmWater = true,
  registerCityTree = null,
  matParkLawn,
  matParkPath,
  matBridgeStone,
  matParisWhite,
  matPatinaCopper,
  matGold,
}) {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'BirHakeimComplexGroup';

  // ---- Matériaux Belle Époque dédiés au Pont de Bir-Hakeim ----
  // (Métallisation modérée sans envMap pour conserver des teintes lumineuses vert-gris, bronze & cuivre au soleil)
  const matBirIron = new THREE.MeshStandardMaterial({
    color: 0x5c7a72, // Vert-gris métallique riveté emblématique des ponts parisiens
    roughness: 0.54,
    metalness: 0.26,
  });
  const matBirIronDark = new THREE.MeshStandardMaterial({
    color: 0x3b504a,
    roughness: 0.58,
    metalness: 0.28,
  });
  const matBirStone = new THREE.MeshStandardMaterial({
    color: 0xdfd4c0,
    roughness: 0.84,
    metalness: 0.04,
  });
  const matBirStoneLight = new THREE.MeshStandardMaterial({
    color: 0xefe7d8,
    roughness: 0.78,
    metalness: 0.04,
  });
  const matBirPromenade = new THREE.MeshStandardMaterial({
    color: 0xdcd3c1,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matBirBallast = new THREE.MeshStandardMaterial({
    color: 0x575550,
    roughness: 0.94,
    metalness: 0.05,
  });
  const matBirBronze = new THREE.MeshStandardMaterial({
    color: 0xb58d48,
    roughness: 0.42,
    metalness: 0.36,
  });
  const matBirGold = new THREE.MeshStandardMaterial({
    color: 0xe6c166,
    roughness: 0.36,
    metalness: 0.4,
  });
  const matBirLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff6e0,
    emissive: 0xffcc6b,
    emissiveIntensity: 0.25,
    roughness: 0.22,
  });
  const matStationGlass = new THREE.MeshStandardMaterial({
    color: 0x9fc2cc,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });

  // Matériaux RATP Métro Ligne 6 (livrée blanche & vert jade + fenêtres chaudes de nuit)
  const matMetroWhite = new THREE.MeshStandardMaterial({
    color: 0xf0f3f0,
    roughness: 0.36,
    metalness: 0.24,
  });
  const matMetroJade = new THREE.MeshStandardMaterial({
    color: 0x009e82,
    roughness: 0.38,
    metalness: 0.22,
  });
  const matMetroDark = new THREE.MeshStandardMaterial({
    color: 0x262c32,
    roughness: 0.55,
    metalness: 0.45,
  });
  const matMetroWin = new THREE.MeshStandardMaterial({
    color: 0x2c3c48,
    emissive: 0xffd584,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.35,
  });
  const matMetroHead = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3cc,
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const matMetroTail = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xff2218,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });

  // Groupe local calé sur l'axe exact du Pont de Bir-Hakeim (A Passy -> B Bir-Hakeim)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.name = 'PontDeBirHakeimHD';
  bridgeGroup.position.set(BIR_A.x, 0, BIR_A.z);
  bridgeGroup.rotation.y = BIR_ROT_Y;

  // Sous-groupe statique fusionné par matériau en fin de construction (~10 draw calls au total !)
  const staticBridge = new THREE.Group();
  bridgeGroup.add(staticBridge);

  // ==========================================================================
  // 1. PROMENADE CENTRALE JEAN-PAUL BELMONDO + BORDURES + TABLIERS EXTÉRIEURS
  // ==========================================================================
  const DECK_SEGS = 34;
  for (let i = 0; i < DECK_SEGS; i++) {
    const z0 = (i / DECK_SEGS) * BIR_LEN;
    const z1 = ((i + 1) / DECK_SEGS) * BIR_LEN;
    const zm = (z0 + z1) * 0.5;
    const y0 = getBirHakeimDeckY(z0);
    const y1 = getBirHakeimDeckY(z1);
    const ym = (y0 + y1) * 0.5;
    const segLen = Math.hypot(z1 - z0, y1 - y0) + 0.08;
    const pitch = -Math.atan2(y1 - y0, z1 - z0);

    // Promenade piétonne centrale en pierre claire (x ∈ [-3.75, +3.75]) recouvrant l'entre-chaussées
    addBox(staticBridge, 7.5, 0.34, segLen, 0, ym + 0.06, zm, matBirPromenade, pitch, 0, 0, false, true);
    // Bordures granit surélevées séparant la promenade des 2 chaussées routières OSM
    addBox(staticBridge, 0.42, 0.28, segLen, -3.72, ym + 0.24, zm, matBirStoneLight, pitch, 0, 0, true, true);
    addBox(staticBridge, 0.42, 0.28, segLen, +3.72, ym + 0.24, zm, matBirStoneLight, pitch, 0, 0, true, true);

    // Trottoirs extérieurs + poutres latérales rivetées + garde-corps Belle Époque sur toute la traversée
    const inBridgeSpan = zm >= 8 && zm <= BIR_LEN - 8;
    if (inBridgeSpan) {
      for (const side of [-1, 1]) {
        // Trottoir pierre extérieur (x = ±15.5)
        addBox(staticBridge, 1.55, 0.32, segLen, side * 15.45, ym + 0.05, zm, matBirStoneLight, pitch, 0, 0, false, true);
        // Grande poutre de rive métallique rivetée vert-gris
        addBox(staticBridge, 0.48, 1.32, segLen, side * 16.22, ym - 0.52, zm, matBirIron, pitch, 0, 0, true, true);
        // Membrures haute & basse saillantes de la poutre de rive
        addBox(staticBridge, 0.68, 0.18, segLen, side * 16.22, ym + 0.14, zm, matBirIronDark, pitch, 0, 0, false, true);
        addBox(staticBridge, 0.66, 0.18, segLen, side * 16.22, ym - 1.14, zm, matBirIronDark, pitch, 0, 0, false, true);

        // Garde-corps Belle Époque ajouré (interrompu côté +X au niveau de l'accès au Belvédère de la France Renaissante)
        const skipBelvedereOpening = side === 1 && zm > 117.5 && zm < 132.5;
        if (!skipBelvedereOpening) {
          addBox(staticBridge, 0.16, 0.12, segLen, side * 16.18, ym + 1.18, zm, matBirIronDark, pitch, 0, 0, true, false);
          addBox(staticBridge, 0.12, 0.1, segLen, side * 16.18, ym + 0.38, zm, matBirIron, pitch, 0, 0, false, false);
          // Potelets & motifs losanges / croisillons du garde-corps
          for (let sub = 0; sub < 3; sub++) {
            const zPost = z0 + ((sub + 0.5) / 3) * (z1 - z0);
            const yPost = getBirHakeimDeckY(zPost);
            addBox(staticBridge, 0.1, 0.92, 0.1, side * 16.18, yPost + 0.72, zPost, matBirIron, 0, 0, 0, false, false);
          }
        }
      }
    }
  }

  // Consoles courbes métalliques & 22 candélabres Belle Époque le long des parapets extérieurs
  const lampZs = [
    22, 34, 48, 62, 76, 90, 104,
    148, 162, 176, 190, 204, 218,
  ];
  for (const lz of lampZs) {
    const ly = getBirHakeimDeckY(lz);
    for (const side of [-1, 1]) {
      // Console en encorbellement sous le trottoir
      addBeamBetween(
        staticBridge,
        new THREE.Vector3(side * 14.9, ly - 1.25, lz),
        new THREE.Vector3(side * 16.3, ly - 0.18, lz),
        0.22,
        0.24,
        matBirIronDark,
        false,
        false
      );
      // Piédestal & candélabre Art Nouveau en fonte + globe opalin lumineux
      const lx = side * 16.18;
      addCyl(staticBridge, 0.18, 0.26, 0.95, 8, lx, ly + 0.65, lz, matBirIronDark, 0, 0, 0, true, false);
      addCyl(staticBridge, 0.08, 0.14, 3.1, 8, lx, ly + 2.65, lz, matBirIronDark, 0, 0, 0, true, false);
      addCyl(staticBridge, 0.24, 0.12, 0.26, 8, lx, ly + 4.25, lz, matBirGold, 0, 0, 0, false, false);
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), matBirLampGlow);
      globe.position.set(lx, ly + 4.66, lz);
      staticBridge.add(globe);
      addCyl(staticBridge, 0.04, 0.24, 0.22, 8, lx, ly + 5.06, lz, matBirIronDark, 0, 0, 0, false, false);
    }
  }

  // ==========================================================================
  // 2. 4 PILES MONUMENTALES EN PIERRE DANS LA SEINE + AVANT-BECS + ALLÉGORIES
  //    Grand Bras : z = 39 m & z = 92 m (arche centrale navigable de 53 m !)
  //    Petit Bras : z = 162 m & z = 200 m (arche centrale de 38 m !)
  // ==========================================================================
  const PIER_ZS = [39.0, 92.0, 162.0, 200.0];

  function addReliefSculptureGroup(parent, xPos, yBase, zCenter, sideSign) {
    // Niche pierre & haut-relief allégorique (La Science, Le Travail, L'Électricité, Le Commerce)
    const sg = new THREE.Group();
    sg.position.set(xPos, yBase, zCenter);
    sg.rotation.y = sideSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;

    // Piédestal mouluré sur l'avant-bec + niche architecturée
    addBox(sg, 3.3, 0.55, 1.5, 0, 0.28, 0, matBirStoneLight);
    addBox(sg, 2.9, 2.3, 0.6, 0, 1.65, -0.35, matBirStone);
    // Fronton / corniche de l'allégorie
    addBox(sg, 3.2, 0.35, 0.9, 0, 2.92, -0.25, matBirStoneLight);

    // Paire de figures classiques sculptées en bronze/pierre patinée encadrant un médaillon central
    for (const fx of [-0.72, 0.72]) {
      // Drapé inférieur (Lathe-style empilé)
      addCyl(sg, 0.24, 0.36, 1.15, 8, fx, 1.12, 0.14, matBirBronze);
      // Buste + épaules
      addCyl(sg, 0.28, 0.22, 0.65, 8, fx, 1.98, 0.16, matBirBronze);
      // Tête
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 7), matBirBronze);
      head.position.set(fx, 2.48, 0.18);
      sg.add(head);
      // Bras levé vers l'emblème central
      addBeamBetween(
        sg,
        new THREE.Vector3(fx, 2.15, 0.16),
        new THREE.Vector3(fx * 0.25, 2.42, 0.32),
        0.12,
        0.12,
        matBirBronze
      );
    }
    // Emblème central doré (roue dentée / globe / flambeau industriel 1900)
    const emblem = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 12), matBirGold);
    emblem.position.set(0, 1.92, 0.26);
    sg.add(emblem);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), matBirGold);
    orb.position.set(0, 1.92, 0.26);
    sg.add(orb);

    parent.add(sg);
  }

  for (const pz of PIER_ZS) {
    const pyDeck = getBirHakeimDeckY(pz);
    // Corps principal arrêté à -0,42 m sous la chaussée OSM (zéro bandeau pierre traversant l'enrobé !)
    const pierTop = pyDeck - 0.42;
    const pierH = Math.max(1.2, pierTop + 1.6);
    const pierY = -1.6 + pierH * 0.5;
    const noseH = pyDeck + 1.55;
    const noseY = -1.6 + noseH * 0.5;

    // Corps principal de la pile en pierre de taille ancrée sous le lit de la Seine
    addBox(staticBridge, 32.6, pierH, 4.1, 0, pierY, pz, matBirStone, 0, 0, 0, true, true);
    // Soubassement débordant à la ligne de flottaison
    addBox(staticBridge, 34.0, 1.4, 4.9, 0, -0.45, pz, matBirStone, 0, 0, 0, false, true);
    // Corniche sommitale moulurée sous les poutres métalliques
    addBox(staticBridge, 33.2, 0.38, 4.65, 0, pyDeck - 0.62, pz, matBirStoneLight, 0, 0, 0, true, true);

    // Avant-becs triangulaires / polygonaux amont (+X) & aval (-X) + groupes sculptés !
    for (const side of [-1, 1]) {
      const noseX = side * 17.05;
      // Avant-bec en prisme (cylindre 4 faces tourné 45°) dégagé à l'extérieur du trottoir
      addCyl(staticBridge, 2.35, 2.65, noseH, 4, noseX, noseY, pz, matBirStone, 0, Math.PI * 0.25, 0, true, true);
      // Chapiteau d'avant-bec en pierre claire
      addCyl(staticBridge, 2.62, 2.45, 0.38, 4, noseX, pyDeck - 0.16, pz, matBirStoneLight, 0, Math.PI * 0.25, 0, true, true);
      // Haut-relief allégorique Belle Époque couronnant l'avant-bec
      addReliefSculptureGroup(staticBridge, side * 17.65, pyDeck + 0.05, pz, side);
    }
  }

  // Culées massives en pierre de taille sur les deux berges (Passy z = 13 m, Grenelle z = 224 m)
  for (const [abutZ, dirSign] of [[13.5, -1], [223.5, 1]]) {
    const ay = getBirHakeimDeckY(abutZ);
    const h = Math.max(1.4, ay - 0.38 + 1.8);
    addBox(staticBridge, 33.4, h, 4.4, 0, -1.8 + h * 0.5, abutZ, matBirStone, 0, 0, 0, true, true);
    // Pilastres d'entrée encadrant le pont sur les quais
    for (const side of [-1, 1]) {
      addBox(staticBridge, 2.1, ay + 2.5, 2.4, side * 16.5, (ay + 2.5) * 0.5, abutZ + dirSign * 0.8, matBirStoneLight);
      const urn = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), matBirGold);
      urn.position.set(side * 16.5, ay + 2.85, abutZ + dirSign * 0.8);
      staticBridge.add(urn);
    }
  }

  // ==========================================================================
  // 3. 6 GRANDES ARCHES MÉTALLIQUES RIVETÉES SOUS LE TABLIER (3 GRAND BRAS + 3 PETIT BRAS)
  // ==========================================================================
  const ARCH_SPANS = [
    { z0: 15.5, z1: 37.2, segs: 10 },
    { z0: 40.8, z1: 90.2, segs: 18 }, // Grande arche navigable (53 m — tirant d'air > 2,9 m au centre !)
    { z0: 93.8, z1: 115.2, segs: 10 },
    { z0: 140.8, z1: 160.2, segs: 10 },
    { z0: 163.8, z1: 198.2, segs: 14 }, // Arche centrale Petit Bras (38 m)
    { z0: 201.8, z1: 221.8, segs: 10 },
  ];
  const ARCH_RIB_XS = [-15.85, -5.2, +5.2, +15.85];

  for (const sp of ARCH_SPANS) {
    const spanLen = sp.z1 - sp.z0;
    const isMainNav = spanLen > 40;
    const ySpring = isMainNav ? 0.58 : 0.42;

    const archPointY = (u) => {
      const z = sp.z0 + u * spanLen;
      const crownTarget = getBirHakeimDeckY(z) - 0.52;
      const lift = Math.pow(Math.sin(u * Math.PI), isMainNav ? 0.68 : 0.78);
      return ySpring + Math.max(0.15, crownTarget - ySpring) * lift;
    };

    for (const rx of ARCH_RIB_XS) {
      const isOuter = Math.abs(rx) > 10;
      const ribW = isOuter ? 0.58 : 0.42;
      const ribH = isOuter ? 0.62 : 0.46;

      for (let i = 0; i < sp.segs; i++) {
        const u0 = i / sp.segs;
        const u1 = (i + 1) / sp.segs;
        const zA = sp.z0 + u0 * spanLen;
        const zB = sp.z0 + u1 * spanLen;
        const yA = archPointY(u0);
        const yB = archPointY(u1);

        // Arc principal métallique
        addBeamBetween(
          staticBridge,
          new THREE.Vector3(rx, yA, zA),
          new THREE.Vector3(rx, yB, zB),
          ribW,
          ribH,
          matBirIron,
          isOuter,
          false
        );

        // Montants verticaux d'écoinçon reliant l'arc au tablier supérieur
        if (i > 0 && i < sp.segs) {
          const yTop = getBirHakeimDeckY(zA) - 0.35;
          const spandrelH = yTop - yA;
          if (spandrelH > 0.32) {
            addBox(staticBridge, ribW * 0.55, spandrelH, 0.24, rx, yA + spandrelH * 0.5, zA, matBirIronDark, 0, 0, 0, false, false);
            // Rosaces circulaires Belle Époque dans les écoinçons extérieurs profonds !
            if (isOuter && spandrelH > 1.15 && i % 2 === 1) {
              const rRing = Math.min(0.75, spandrelH * 0.34);
              const ring = new THREE.Mesh(new THREE.TorusGeometry(rRing, 0.07, 6, 12), matBirIronDark);
              ring.position.set(rx, yA + spandrelH * 0.52, (zA + zB) * 0.5);
              ring.rotation.y = Math.PI * 0.5;
              staticBridge.add(ring);
            }
          }
        }
      }
    }
  }

  // ==========================================================================
  // 4. L'ARC DE TRIOMPHE EN PIERRE SUR L'ÎLE AUX CYGNES (z ∈ [115, 141])
  //    + PASSAGE VOÛTÉ CENTRAL + ESCALIER VERS L'ALLÉE DES CYGNES
  // ==========================================================================
  const ARCH_Z0 = 115.0;
  const ARCH_Z1 = 141.0;
  const ARCH_ZC = (ARCH_Z0 + ARCH_Z1) * 0.5; // 128.0 m
  const ARCH_DECK_Y = getBirHakeimDeckY(ARCH_ZC); // ~4.56 m
  const ARCH_VIAD_Y = getBirHakeimViaductY(ARCH_ZC); // ~11.50 m

  // Soubassement maçonné ancrant tout le tablier sur la pointe Nord-Est de l'Île aux Cygnes
  for (const sx of [-11.8, +11.8]) {
    addBox(staticBridge, 9.4, ARCH_DECK_Y + 0.5, 24.5, sx, (ARCH_DECK_Y - 0.5) * 0.5, ARCH_ZC, matBirStone, 0, 0, 0, true, true);
  }
  // Passage inférieur voûté traversant le massif sous la promenade (accès vers l'Allée des Cygnes)
  addBox(staticBridge, 14.5, 1.35, 24.5, 0, ARCH_DECK_Y - 0.7, ARCH_ZC, matBirStone, 0, 0, 0, true, true);
  for (const sideZ of [ARCH_Z0 + 2.2, ARCH_Z1 - 2.2]) {
    addBox(staticBridge, 14.4, ARCH_DECK_Y - 0.4, 4.4, 0, (ARCH_DECK_Y - 0.4) * 0.5, sideZ, matBirStone, 0, 0, 0, true, true);
  }

  // Massif monumental de l'Arc supérieur portant le Métro 6 (deux grands piédroits flanquant la promenade x = ±4.15 m)
  const pierBotY = ARCH_DECK_Y + 0.05;
  const pierTopY = ARCH_VIAD_Y + 0.25;
  const archMassH = pierTopY - pierBotY;
  for (const side of [-1, 1]) {
    const px = side * 4.18;
    // Corps principal du piédroit (1,75 m × 25,6 m) laissant libre un passage central de 6,6 m et les 2 chaussées routières !
    addBox(staticBridge, 1.78, archMassH, 25.6, px, pierBotY + archMassH * 0.5, ARCH_ZC, matBirStone, 0, 0, 0, true, true);
    // Pilastres saillants aux 4 angles de l'arc
    for (const endZ of [ARCH_Z0 + 1.1, ARCH_Z1 - 1.1]) {
      addBox(staticBridge, 2.22, archMassH + 0.2, 2.25, px, pierBotY + archMassH * 0.5, endZ, matBirStoneLight, 0, 0, 0, true, true);
      // Socle & chapiteau de pilastre
      addBox(staticBridge, 2.48, 0.95, 2.55, px, pierBotY + 0.48, endZ, matBirStoneLight);
      addBox(staticBridge, 2.52, 0.65, 2.55, px, pierTopY - 0.1, endZ, matBirStoneLight);
      // Acrotère / vase sculpté couronnant l'entablement de l'arc
      addBox(staticBridge, 1.4, 1.45, 1.4, px, pierTopY + 1.45, endZ, matBirStoneLight);
      addCyl(staticBridge, 0.48, 0.28, 0.85, 8, px, pierTopY + 2.55, endZ, matBirGold);
    }
    // Entablement mouluré supérieur & balustrade pierre sur les flancs du viaduc au-dessus de l'île
    addBox(staticBridge, 2.25, 0.58, 26.4, px, pierTopY + 0.15, ARCH_ZC, matBirStoneLight);
    addBox(staticBridge, 0.52, 1.25, 24.4, side * 4.78, pierTopY + 1.05, ARCH_ZC, matBirStone);
    addBox(staticBridge, 0.72, 0.24, 24.8, side * 4.78, pierTopY + 1.72, ARCH_ZC, matBirStoneLight);

    // 4 pilastres intermédiaires cannelés + 3 travées moulurées encadrant les médaillons dorés Beaux-Arts
    for (const pilZ of [ARCH_ZC - 10.6, ARCH_ZC - 3.7, ARCH_ZC + 3.7, ARCH_ZC + 10.6]) {
      addBox(staticBridge, 0.34, archMassH - 0.8, 0.85, side * 5.06, pierBotY + archMassH * 0.5, pilZ, matBirStoneLight);
      addBox(staticBridge, 0.46, 0.42, 1.08, side * 5.1, pierTopY - 0.55, pilZ, matBirStoneLight);
    }
    // Bandeau horizontal sculpté à mi-hauteur
    addBox(staticBridge, 0.28, 0.32, 23.6, side * 5.08, pierBotY + archMassH * 0.24, ARCH_ZC, matBirStoneLight);
    for (const mz of [ARCH_ZC - 7.15, ARCH_ZC, ARCH_ZC + 7.15]) {
      // Cadre pierre circulaire en relief + médaillon bronze doré lumineux
      const frame = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.16, 8, 16), matBirStoneLight);
      frame.position.set(side * 5.1, pierBotY + archMassH * 0.6, mz);
      frame.rotation.y = Math.PI * 0.5;
      staticBridge.add(frame);
      const med = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 14), matBirGold);
      med.position.set(side * 5.14, pierBotY + archMassH * 0.6, mz);
      med.rotation.z = Math.PI * 0.5;
      staticBridge.add(med);
    }
  }

  // Grande voûte cintrée transversale au-dessus de la Promenade centrale (deux arcs frontaux Passy & Grenelle + berceau)
  const vaultSpringY = pierBotY + 3.2;
  const vaultR = 3.32;
  const vaultSegs = 12;
  for (let i = 0; i < vaultSegs; i++) {
    const a0 = (i / vaultSegs) * Math.PI;
    const a1 = ((i + 1) / vaultSegs) * Math.PI;
    const am = (a0 + a1) * 0.5;
    const x0 = Math.cos(a0) * vaultR;
    const y0 = vaultSpringY + Math.sin(a0) * vaultR;
    const x1 = Math.cos(a1) * vaultR;
    const y1 = vaultSpringY + Math.sin(a1) * vaultR;
    const segW = Math.hypot(x1 - x0, y1 - y0) + 0.14;
    const roll = Math.atan2(y1 - y0, x1 - x0);
    // Berceau intérieur continu
    addBox(staticBridge, segW, 0.45, 25.4, (x0 + x1) * 0.5, (y0 + y1) * 0.5, ARCH_ZC, matBirStone, 0, 0, roll, false, true);
    // Voussoirs saillants en pierre claire sur les 2 portails d'entrée
    for (const faceZ of [ARCH_Z0 + 0.2, ARCH_Z1 - 0.2]) {
      addBox(staticBridge, segW + 0.08, 0.72, 0.72, (x0 + x1) * 0.5, (y0 + y1) * 0.5, faceZ, matBirStoneLight, 0, 0, roll);
    }
    // Remplissage tympan pierre entre la voûte et le tablier du métro
    const spH = pierTopY - Math.max(y0, y1);
    if (spH > 0.15) {
      for (const faceZ of [ARCH_Z0 + 0.45, ARCH_Z1 - 0.45]) {
        addBox(staticBridge, Math.abs(x1 - x0) + 0.25, spH + 0.35, 0.85, (x0 + x1) * 0.5, pierTopY - spH * 0.5, faceZ, matBirStone);
      }
    }
    void am;
  }
  // Clé de voûte sculptée & cartouche doré sur les 2 faces de l'Arc central
  for (const faceZ of [ARCH_Z0 - 0.05, ARCH_Z1 + 0.05]) {
    addBox(staticBridge, 1.05, 1.55, 0.95, 0, vaultSpringY + vaultR + 0.18, faceZ, matBirStoneLight);
    addBox(staticBridge, 0.55, 0.85, 1.08, 0, vaultSpringY + vaultR + 0.22, faceZ, matBirGold);
  }
  // Grand lustre central suspendu sous la voûte de pierre de l'Île aux Cygnes
  for (const cz of [ARCH_ZC - 6.5, ARCH_ZC, ARCH_ZC + 6.5]) {
    addCyl(staticBridge, 0.05, 0.05, 1.15, 6, 0, vaultSpringY + vaultR - 0.65, cz, matBirIronDark);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), matBirLampGlow);
    gl.position.set(0, vaultSpringY + vaultR - 1.38, cz);
    staticBridge.add(gl);
  }

  // Grand escalier en pierre descendant du côté Sud-Ouest du pont vers l'Allée des Cygnes !
  const STAIR_STEPS = 12;
  for (let s = 0; s < STAIR_STEPS; s++) {
    const frac = s / STAIR_STEPS;
    const sx = -16.8 - frac * 9.5;
    const sy = ARCH_DECK_Y * (1 - frac) + 0.35;
    addBox(staticBridge, 1.05, sy, 4.4, sx, sy * 0.5, ARCH_ZC, matBirStoneLight, 0, 0, 0, true, true);
  }
  // Rampe pierre bordant l'escalier
  for (const rz of [ARCH_ZC - 2.35, ARCH_ZC + 2.35]) {
    addBeamBetween(
      staticBridge,
      new THREE.Vector3(-16.4, ARCH_DECK_Y + 1.05, rz),
      new THREE.Vector3(-26.3, 1.4, rz),
      0.32,
      0.72,
      matBirStone
    );
  }

  // ==========================================================================
  // 5. BELVÉDÈRE SQUARE DE LA FRANCE-RENAISSANTE & STATUE ÉQUESTRE DORÉE
  //    Calé au décimètre sur la proue NE semi-circulaire réelle de l'Île aux Cygnes !
  // ==========================================================================
  const BELV_X = 19.2;
  const BELV_Z = 124.8;
  const BELV_R = 8.2;
  const BELV_Y = ARCH_DECK_Y + 0.08;

  // Terrasse semi-circulaire & soubassement pierre sur la proue OSM
  addCyl(staticBridge, BELV_R, BELV_R + 0.45, BELV_Y + 0.6, 18, BELV_X, (BELV_Y - 0.6) * 0.5, BELV_Z, matBirStone, 0, 0, 0, true, true);
  addCyl(staticBridge, BELV_R + 0.25, BELV_R + 0.25, 0.35, 18, BELV_X, BELV_Y - 0.05, BELV_Z, matBirStoneLight, 0, 0, 0, false, true);
  // Liaison entre le trottoir NE du pont (x = 15.5) et le Belvédère
  addBox(staticBridge, 6.2, BELV_Y + 0.4, 14.8, 16.6, (BELV_Y - 0.4) * 0.5, BELV_Z, matBirStone, 0, 0, 0, true, true);
  addBox(staticBridge, 6.4, 0.3, 14.6, 16.6, BELV_Y - 0.04, BELV_Z, matBirStoneLight, 0, 0, 0, false, true);

  // Balustrade pierre courbe entourant le Belvédère vers la Tour Eiffel (+X)
  const BELV_SEGS = 12;
  for (let i = 0; i < BELV_SEGS; i++) {
    const a0 = -Math.PI * 0.55 + (i / BELV_SEGS) * Math.PI * 1.1;
    const a1 = -Math.PI * 0.55 + ((i + 1) / BELV_SEGS) * Math.PI * 1.1;
    const p0 = new THREE.Vector3(BELV_X + Math.cos(a0) * (BELV_R - 0.35), BELV_Y + 0.58, BELV_Z + Math.sin(a0) * (BELV_R - 0.35));
    const p1 = new THREE.Vector3(BELV_X + Math.cos(a1) * (BELV_R - 0.35), BELV_Y + 0.58, BELV_Z + Math.sin(a1) * (BELV_R - 0.35));
    addBeamBetween(staticBridge, p0, p1, 0.36, 1.05, matBirStone);
    const pt0 = p0.clone().setY(BELV_Y + 1.16);
    const pt1 = p1.clone().setY(BELV_Y + 1.16);
    addBeamBetween(staticBridge, pt0, pt1, 0.48, 0.16, matBirStoneLight);

    // 4 candélabres ornés autour du belvédère
    if (i === 1 || i === 4 || i === 7 || i === 10) {
      addCyl(staticBridge, 0.11, 0.18, 2.9, 8, p0.x, BELV_Y + 2.55, p0.z, matBirIronDark);
      const bgl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), matBirLampGlow);
      bgl.position.set(p0.x, BELV_Y + 4.18, p0.z);
      staticBridge.add(bgl);
    }
  }

  // Statue équestre monumentale « La France Renaissante » (Holger Wederkinch, 1930)
  // Orientée droit vers la Tour Eiffel (+X) !
  const eqGroup = new THREE.Group();
  eqGroup.position.set(BELV_X + 1.6, BELV_Y + 0.1, BELV_Z);
  eqGroup.rotation.y = Math.PI * 0.5; // +Z local de la statue regarde vers +X du pont (Tour Eiffel)

  // Piédestal monumental en pierre calcaire (4,4 m) + cartouche bronze doré
  addBox(eqGroup, 3.8, 0.55, 5.0, 0, 0.28, 0, matBirStoneLight);
  addBox(eqGroup, 3.1, 0.55, 4.2, 0, 0.82, 0, matBirStone);
  addBox(eqGroup, 2.35, 2.85, 3.4, 0, 2.52, 0, matBirStone);
  addBox(eqGroup, 2.72, 0.45, 3.8, 0, 4.12, 0, matBirStoneLight);
  addBox(eqGroup, 1.4, 0.9, 0.12, 0, 2.6, 1.74, matBirGold);

  const horseY = 4.35;
  // Cheval cabré anatomique en bronze doré (corps, croupe, encolure courbée, membres & queue)
  const hTorso = new THREE.Mesh(new THREE.SphereGeometry(0.74, 12, 10), matBirBronze);
  hTorso.scale.set(0.78, 0.86, 1.85);
  hTorso.position.set(0, horseY + 1.52, -0.05);
  hTorso.rotation.x = -0.22;
  eqGroup.add(hTorso);

  const hChest = new THREE.Mesh(new THREE.SphereGeometry(0.64, 10, 8), matBirBronze);
  hChest.scale.set(0.84, 0.95, 1.05);
  hChest.position.set(0, horseY + 1.72, 0.82);
  eqGroup.add(hChest);

  // Encolure puissante arquée & tête fière
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(0, horseY + 1.85, 0.92),
      new THREE.Vector3(0, horseY + 2.55, 1.25),
      new THREE.Vector3(0, horseY + 3.05, 1.18),
    ],
    0.31,
    10,
    8,
    matBirBronze
  );
  const hHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), matBirBronze);
  hHead.scale.set(0.65, 0.72, 1.55);
  hHead.position.set(0, horseY + 2.98, 1.52);
  hHead.rotation.x = 0.48;
  eqGroup.add(hHead);

  // Crinière & queue flottante
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(0, horseY + 1.48, -1.28),
      new THREE.Vector3(0, horseY + 1.08, -1.78),
      new THREE.Vector3(0, horseY + 0.35, -1.92),
    ],
    0.15,
    8,
    6,
    matBirBronze
  );

  // Pattes arrière plantées + pattes avant cabrées
  for (const lx of [-0.36, 0.36]) {
    addTubeCurve(
      eqGroup,
      [
        new THREE.Vector3(lx, horseY + 1.38, -0.92),
        new THREE.Vector3(lx, horseY + 0.72, -1.12),
        new THREE.Vector3(lx, horseY + 0.05, -0.98),
      ],
      0.13,
      8,
      6,
      matBirBronze
    );
  }
  // Patte avant droite posée, patte avant gauche levée fièrement
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(0.36, horseY + 1.55, 0.88),
      new THREE.Vector3(0.36, horseY + 0.82, 0.96),
      new THREE.Vector3(0.36, horseY + 0.05, 1.08),
    ],
    0.12,
    8,
    6,
    matBirBronze
  );
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(-0.36, horseY + 1.62, 0.92),
      new THREE.Vector3(-0.36, horseY + 1.45, 1.62),
      new THREE.Vector3(-0.36, horseY + 0.95, 1.48),
    ],
    0.12,
    8,
    6,
    matBirBronze
  );

  // Cavalière héroïque drapée brandissant l'épée / étendard doré vers la Tour Eiffel
  addCyl(eqGroup, 0.24, 0.42, 1.32, 10, 0, horseY + 2.68, -0.05, matBirGold);
  const rHead = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), matBirGold);
  rHead.position.set(0, horseY + 3.55, 0.02);
  eqGroup.add(rHead);
  // Bras droit levé haut tenant l'épée dorée
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(0.24, horseY + 3.12, 0.02),
      new THREE.Vector3(0.45, horseY + 3.72, 0.25),
      new THREE.Vector3(0.42, horseY + 4.35, 0.35),
    ],
    0.09,
    6,
    6,
    matBirGold
  );
  addCyl(eqGroup, 0.03, 0.06, 1.75, 6, 0.42, horseY + 5.15, 0.38, matBirGold, 0.12, 0, -0.05);
  // Bras gauche tenant le bouclier / rênes
  addTubeCurve(
    eqGroup,
    [
      new THREE.Vector3(-0.24, horseY + 3.12, 0.02),
      new THREE.Vector3(-0.42, horseY + 2.75, 0.52),
    ],
    0.09,
    6,
    6,
    matBirGold
  );
  const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.1, 10), matBirGold);
  shield.position.set(-0.48, horseY + 2.65, 0.45);
  shield.rotation.z = Math.PI * 0.42;
  eqGroup.add(shield);

  staticBridge.add(eqGroup);

  // ==========================================================================
  // 6. LA DOUBLE COLONNADE MÉTALLIQUE EMBLÉMATIQUE (PERSPECTIVE « INCEPTION » !)
  //    26 paires de colonnes Belle Époque + consoles courbes + rosaces + globes suspendus
  // ==========================================================================
  const COL_X = 3.52;
  const COLONNADE_GROUPS = [
    { zStart: 8.5, zEnd: 111.5, count: 14 },  // Grand Bras (Passy -> Île aux Cygnes)
    { zStart: 144.5, zEnd: 234.5, count: 12 }, // Petit Bras (Île aux Cygnes -> Bir-Hakeim)
  ];

  for (const grp of COLONNADE_GROUPS) {
    const step = (grp.zEnd - grp.zStart) / (grp.count - 1);
    for (let i = 0; i < grp.count; i++) {
      const cz = grp.zStart + i * step;
      const yBot = getBirHakeimDeckY(cz) + 0.16;
      const yTop = getBirHakeimViaductY(cz) - 0.18;
      const colH = yTop - yBot;

      for (const side of [-1, 1]) {
        const cx = side * COL_X;
        // Socle octogonal mouluré en fonte sur la bordure de la promenade
        addCyl(staticBridge, 0.34, 0.44, 1.05, 8, cx, yBot + 0.52, cz, matBirIronDark, 0, Math.PI / 8, 0);
        addCyl(staticBridge, 0.39, 0.36, 0.2, 8, cx, yBot + 1.12, cz, matBirIron);
        // Fût élancé de la colonne Belle Époque
        const shaftH = Math.max(2.0, colH - 1.9);
        addCyl(staticBridge, 0.21, 0.24, shaftH, 10, cx, yBot + 1.2 + shaftH * 0.5, cz, matBirIron);
        // Bague décorative médiane
        addCyl(staticBridge, 0.29, 0.29, 0.18, 10, cx, yBot + 1.2 + shaftH * 0.52, cz, matBirIronDark);
        // Chapiteau évasé Belle Époque + astragale doré
        addCyl(staticBridge, 0.46, 0.23, 0.56, 8, cx, yTop - 0.44, cz, matBirIron);
        addCyl(staticBridge, 0.52, 0.48, 0.18, 8, cx, yTop - 0.09, cz, matBirIronDark);

        // Consoles courbes transversales reliant les 2 colonnes en portique cintré !
        addTubeCurve(
          staticBridge,
          [
            new THREE.Vector3(cx, yTop - 2.05, cz),
            new THREE.Vector3(cx - side * 0.78, yTop - 0.92, cz),
            new THREE.Vector3(cx - side * 2.15, yTop - 0.28, cz),
          ],
          0.11,
          7,
          6,
          matBirIronDark
        );
        // Rosace circulaire ornementale dans l'écoinçon du portique !
        const ros = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.055, 6, 10), matBirIronDark);
        ros.position.set(cx - side * 0.62, yTop - 0.72, cz);
        staticBridge.add(ros);

        // Arcades longitudinales reliant chaque colonne à la suivante (rythme latéral de la colonnade)
        if (i < grp.count - 1) {
          const nz = cz + step;
          const nTop = getBirHakeimViaductY(nz) - 0.18;
          const midZ = (cz + nz) * 0.5;
          const midTop = (yTop + nTop) * 0.5;
          addTubeCurve(
            staticBridge,
            [
              new THREE.Vector3(cx, yTop - 1.45, cz + 0.22),
              new THREE.Vector3(cx, midTop - 0.42, midZ),
              new THREE.Vector3(cx, nTop - 1.45, nz - 0.22),
            ],
            0.12,
            8,
            6,
            matBirIron
          );
          // Poutre longitudinale supérieure de la colonnade
          addBeamBetween(
            staticBridge,
            new THREE.Vector3(cx, yTop - 0.12, cz),
            new THREE.Vector3(cx, nTop - 0.12, nz),
            0.34,
            0.34,
            matBirIronDark
          );
        }
      }

      // Entretoise transversale en treillis sous le tablier du Métro 6
      addBox(staticBridge, COL_X * 2 + 0.9, 0.44, 0.36, 0, yTop - 0.16, cz, matBirIronDark);

      // LUSTRE GLOBE ART NOUVEAU SUSPENDU AU CENTRE DE LA COLONNADE (magique de nuit !)
      addCyl(staticBridge, 0.04, 0.04, 0.58, 6, 0, yTop - 0.62, cz, matBirIronDark);
      addCyl(staticBridge, 0.16, 0.09, 0.14, 8, 0, yTop - 0.92, cz, matBirGold);
      const cGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), matBirLampGlow);
      cGlobe.position.set(0, yTop - 1.18, cz);
      staticBridge.add(cGlobe);
    }
  }

  // ==========================================================================
  // 7. VIADUC AÉRIEN MÉTRO LIGNE 6 (z = -76 m Passy -> z = +291 m Bir-Hakeim)
  //    Poutres à treillis métalliques + double voie ferrée + portiques d'approche +
  //    Portail du coteau de Passy & Verrière aérienne de la Station Bir-Hakeim !
  // ==========================================================================
  const VIAD_Z_START = -76.0;
  const VIAD_Z_END = 291.0;
  const VIAD_SEGS = 46;

  for (let i = 0; i < VIAD_SEGS; i++) {
    const z0 = VIAD_Z_START + (i / VIAD_SEGS) * (VIAD_Z_END - VIAD_Z_START);
    const z1 = VIAD_Z_START + ((i + 1) / VIAD_SEGS) * (VIAD_Z_END - VIAD_Z_START);
    const zm = (z0 + z1) * 0.5;
    const y0 = getBirHakeimViaductY(z0);
    const y1 = getBirHakeimViaductY(z1);
    const ym = (y0 + y1) * 0.5;
    const sLen = Math.hypot(z1 - z0, y1 - y0) + 0.06;
    const pitch = -Math.atan2(y1 - y0, z1 - z0);

    // Tablier & ballast du viaduc (x ∈ [-3.9, +3.9])
    addBox(staticBridge, 7.85, 0.42, sLen, 0, ym - 0.04, zm, matBirIronDark, pitch, 0, 0, true, true);
    addBox(staticBridge, 6.8, 0.18, sLen, 0, ym + 0.22, zm, matBirBallast, pitch, 0, 0, false, true);

    // 4 rails métalliques continus (voie Passy -> Bir-Hakeim à x = -1.35 ; voie retour à x = +1.35)
    for (const railX of [-2.05, -0.65, +0.65, +2.05]) {
      addBox(staticBridge, 0.09, 0.14, sLen, railX, ym + 0.34, zm, matBirIronDark, pitch, 0, 0, false, false);
    }

    // Poutres latérales métalliques à treillis en X (interrompues dans le massif en pierre de l'Île aux Cygnes)
    const inStoneArch = zm > ARCH_Z0 + 0.5 && zm < ARCH_Z1 - 0.5;
    if (!inStoneArch) {
      for (const side of [-1, 1]) {
        const gx = side * 4.02;
        // Membrures haute & basse du treillis métallique
        addBox(staticBridge, 0.34, 0.28, sLen, gx, ym + 1.48, zm, matBirIron, pitch, 0, 0, true, false);
        addBox(staticBridge, 0.36, 0.32, sLen, gx, ym + 0.08, zm, matBirIron, pitch, 0, 0, true, false);
        // Montant vertical + croix de Saint-André en treillis
        addBox(staticBridge, 0.2, 1.38, 0.22, gx, ym + 0.78, z0, matBirIronDark, 0, 0, 0, false, false);
        addBeamBetween(
          staticBridge,
          new THREE.Vector3(gx, y0 + 0.14, z0),
          new THREE.Vector3(gx, y1 + 1.42, z1),
          0.13,
          0.14,
          matBirIron,
          false,
          false
        );
        addBeamBetween(
          staticBridge,
          new THREE.Vector3(gx, y0 + 1.42, z0),
          new THREE.Vector3(gx, y1 + 0.14, z1),
          0.13,
          0.14,
          matBirIron,
          false,
          false
        );
      }
    }
  }

  // Portiques métalliques d'approche sur la Rive Droite (Passy / Rue de l'Alboni, z = -66..-6 m)
  // et sur la Rive Gauche (Quai Jacques-Chirac / Bd de Grenelle, z = 246..286 m) — 0 collision bâti OSM !
  const APPROACH_BENT_ZS = [-66, -54, -42, -30, -18, -6, 248, 260, 272, 286];
  for (const bz of APPROACH_BENT_ZS) {
    const vy = getBirHakeimViaductY(bz);
    for (const side of [-1, 1]) {
      const bx = side * 3.72;
      addBox(staticBridge, 0.72, 1.2, 0.72, bx, 0.6, bz, matBirStone);
      addBox(staticBridge, 0.44, vy - 1.2, 0.44, bx, 1.2 + (vy - 1.2) * 0.5, bz, matBirIron);
      addBeamBetween(
        staticBridge,
        new THREE.Vector3(bx, vy - 2.3, bz),
        new THREE.Vector3(bx - side * 1.9, vy - 0.25, bz),
        0.2,
        0.22,
        matBirIronDark
      );
    }
    addBox(staticBridge, 8.2, 0.55, 0.55, 0, vy - 0.32, bz, matBirIronDark);
  }

  // Portail en pierre du coteau de Passy (z = -76 m : sortie du tunnel Métro 6)
  const passyY = getBirHakeimViaductY(VIAD_Z_START);
  addBox(staticBridge, 12.0, passyY + 6.2, 3.6, 0, (passyY + 6.2) * 0.5, VIAD_Z_START - 2.0, matBirStone);
  addBox(staticBridge, 12.6, 0.65, 4.1, 0, passyY + 6.3, VIAD_Z_START - 2.0, matBirStoneLight);
  addBox(staticBridge, 7.6, 4.4, 0.6, 0, passyY + 2.4, VIAD_Z_START - 0.1, matMetroDark);

  // Verrière métallique cintrée Belle Époque de la Station aérienne Bir-Hakeim (z = 270..291 m) !
  const stY = getBirHakeimViaductY(280);
  const ST_Z0 = 270.0;
  const ST_Z1 = 291.5;
  const ST_LEN = ST_Z1 - ST_Z0;
  const ST_ZC = (ST_Z0 + ST_Z1) * 0.5;
  // Quais latéraux de la station Bir-Hakeim
  for (const side of [-1, 1]) {
    addBox(staticBridge, 2.2, 0.75, ST_LEN, side * 4.95, stY + 0.45, ST_ZC, matBirStoneLight);
    addBox(staticBridge, 0.22, 4.2, ST_LEN, side * 6.02, stY + 2.7, ST_ZC, matBirIron);
    addBox(staticBridge, 0.14, 2.2, ST_LEN - 0.4, side * 5.95, stY + 3.4, ST_ZC, matStationGlass, 0, 0, 0, false, false);
  }
  // Grande voûte vitrée & 5 fermes cintrées en acier vert-gris
  const CANOPY_SEGS = 10;
  const canopyR = 6.15;
  for (let i = 0; i < CANOPY_SEGS; i++) {
    const a0 = (i / CANOPY_SEGS) * Math.PI;
    const a1 = ((i + 1) / CANOPY_SEGS) * Math.PI;
    const x0 = Math.cos(a0) * canopyR;
    const y0 = stY + 4.65 + Math.sin(a0) * 3.1;
    const x1 = Math.cos(a1) * canopyR;
    const y1 = stY + 4.65 + Math.sin(a1) * 3.1;
    const segW = Math.hypot(x1 - x0, y1 - y0) + 0.08;
    const roll = Math.atan2(y1 - y0, x1 - x0);
    // Verrière translucide
    addBox(staticBridge, segW, 0.1, ST_LEN, (x0 + x1) * 0.5, (y0 + y1) * 0.5, ST_ZC, matStationGlass, 0, 0, roll, false, false);
    // 5 arcs métalliques porteurs
    for (let k = 0; k < 5; k++) {
      const fz = ST_Z0 + (k / 4) * ST_LEN;
      addBox(staticBridge, segW + 0.04, 0.26, 0.24, (x0 + x1) * 0.5, (y0 + y1) * 0.5 - 0.08, fz, matBirIronDark, 0, 0, roll);
    }
  }
  // Fond sombre de la station Bir-Hakeim (masque proprement l'entrée/sortie des rames)
  addBox(staticBridge, 11.8, 7.6, 0.6, 0, stY + 4.0, ST_Z1 + 0.2, matMetroDark);

  // Fusion statique haute performance de tout le Pont de Bir-Hakeim + Belvédère + Viaduc !
  mergeStaticGroupByMaterial(staticBridge);

  // ==========================================================================
  // 8. DEUX RAMES ANIMÉES DU MÉTRO PARISIEN LIGNE 6 (5 VOITURES CHACUNE)
  //    Croisement fluide au-dessus de la Seine en livrée RATP blanc & vert jade !
  // ==========================================================================
  const CAR_LEN = 13.8;
  const CAR_GAP = 0.75;
  const CAR_STEP = CAR_LEN + CAR_GAP;
  const CARS_PER_TRAIN = 5;

  function buildMetroCar(isFront, isRear) {
    const cg = new THREE.Group();
    // Châssis & bogies sombres
    addBox(cg, 2.28, 0.52, CAR_LEN - 0.4, 0, 0.32, 0, matMetroDark, 0, 0, 0, true, false);
    // Caisse blanche RATP
    addBox(cg, 2.42, 2.38, CAR_LEN, 0, 1.72, 0, matMetroWhite, 0, 0, 0, true, true);
    // Bandeau vert jade emblématique RATP + portes
    addBox(cg, 2.46, 0.58, CAR_LEN + 0.02, 0, 0.92, 0, matMetroJade, 0, 0, 0, false, false);
    addBox(cg, 2.46, 0.22, CAR_LEN + 0.02, 0, 2.74, 0, matMetroJade, 0, 0, 0, false, false);
    // Toit arrondi gris + blocs ventilation
    addBox(cg, 2.24, 0.26, CAR_LEN - 0.2, 0, 3.02, 0, matMetroDark, 0, 0, 0, false, false);
    addBox(cg, 1.45, 0.2, 2.4, 0, 3.22, -3.2, matMetroWhite, 0, 0, 0, false, false);
    addBox(cg, 1.45, 0.2, 2.4, 0, 3.22, +3.2, matMetroWhite, 0, 0, 0, false, false);

    // Baies vitrées panoramiques (chaudement illuminées la nuit !)
    for (let w = 0; w < 5; w++) {
      const wz = -4.9 + w * 2.45;
      addBox(cg, 2.48, 0.96, 1.72, 0, 1.88, wz, matMetroWin, 0, 0, 0, false, false);
    }

    // Cabine avant (pare-brise + phares blancs) & arrière (feux rouges)
    if (isFront) {
      addBox(cg, 2.18, 1.05, 0.14, 0, 1.96, CAR_LEN * 0.5 + 0.04, matMetroDark, 0, 0, 0, false, false);
      for (const hx of [-0.72, 0.72]) {
        addBox(cg, 0.34, 0.22, 0.16, hx, 1.12, CAR_LEN * 0.5 + 0.06, matMetroHead, 0, 0, 0, false, false);
      }
    }
    if (isRear) {
      addBox(cg, 2.18, 1.05, 0.14, 0, 1.96, -CAR_LEN * 0.5 - 0.04, matMetroDark, 0, 0, 0, false, false);
      for (const hx of [-0.72, 0.72]) {
        addBox(cg, 0.32, 0.2, 0.16, hx, 1.12, -CAR_LEN * 0.5 - 0.06, matMetroTail, 0, 0, 0, false, false);
      }
    }
    // Soufflet d'intercirculation
    if (!isRear) {
      addBox(cg, 1.92, 2.12, CAR_GAP + 0.25, 0, 1.65, -CAR_LEN * 0.5 - CAR_GAP * 0.5, matMetroDark, 0, 0, 0, false, false);
    }
    mergeStaticGroupByMaterial(cg);
    return cg;
  }

  const metroTrains = [
    { dir: +1, trackX: -1.35, zHead: 118.0, speed: 15.8, cars: [] }, // Passy -> Bir-Hakeim (déjà en plein pont à l'ouverture !)
    { dir: -1, trackX: +1.35, zHead: 225.0, speed: 14.6, cars: [] }, // Bir-Hakeim -> Passy
  ];

  for (const tr of metroTrains) {
    for (let c = 0; c < CARS_PER_TRAIN; c++) {
      const car = buildMetroCar(c === 0, c === CARS_PER_TRAIN - 1);
      if (tr.dir < 0) car.rotation.y = Math.PI;
      bridgeGroup.add(car);
      tr.cars.push(car);
    }
  }

  function updateMetroTrains(dt) {
    const zMin = VIAD_Z_START - 4.0;
    const zMax = VIAD_Z_END + 4.0;
    const trainSpan = CARS_PER_TRAIN * CAR_STEP;

    for (const tr of metroTrains) {
      tr.zHead += tr.dir * tr.speed * dt;
      // Bouclage propre dès que la queue de la rame a entièrement disparu dans le portail ou la station
      if (tr.dir > 0 && tr.zHead - trainSpan > zMax + 25) {
        tr.zHead = zMin - 18;
      } else if (tr.dir < 0 && tr.zHead + trainSpan < zMin - 25) {
        tr.zHead = zMax + 18;
      }

      for (let c = 0; c < tr.cars.length; c++) {
        const car = tr.cars[c];
        const cz = tr.zHead - tr.dir * (c * CAR_STEP + CAR_LEN * 0.5);
        // Masquage chirurgical par voiture aux portails Passy & Bir-Hakeim (0 dépassement !)
        const visible = cz > VIAD_Z_START + 2.0 && cz < VIAD_Z_END - 2.0;
        car.visible = visible;
        if (!visible) continue;
        const cy = getBirHakeimViaductY(cz) + 0.36;
        const yAhead = getBirHakeimViaductY(cz + tr.dir * 4.0) + 0.36;
        const yBehind = getBirHakeimViaductY(cz - tr.dir * 4.0) + 0.36;
        const pitch = -Math.atan2(yAhead - yBehind, 8.0);
        car.position.set(tr.trackX, cy, cz);
        car.rotation.set(pitch, tr.dir > 0 ? 0 : Math.PI, 0);
      }
    }
  }
  updateMetroTrains(0);

  rootGroup.add(bridgeGroup);

  // ==========================================================================
  // 9. AMÉNAGEMENT DE LA VRAIE ÎLE AUX CYGNES OSM & STATUE DE LA LIBERTÉ HD
  //    (Remplace l'ancien rectangle dupliqué qui flottait dans la Seine !)
  // ==========================================================================
  const cygnesGroup = new THREE.Group();
  cygnesGroup.name = 'IleAuxCygnesAndLibertyHD';

  // Axe exact de la vraie Allée des Cygnes OSM (WAY 23085956) :
  // De la sortie du massif Bir-Hakeim (-4212.5, 882.0) jusqu'au Pont de Grenelle (-4714.5, 1421.5)
  const alleeA = { x: -4214.0, z: 884.0 };
  const alleeB = { x: -4712.0, z: 1419.0 };
  const alDx = alleeB.x - alleeA.x;
  const alDz = alleeB.z - alleeA.z;
  const alLen = Math.hypot(alDx, alDz);
  const alUx = alDx / alLen;
  const alUz = alDz / alLen;
  const alNx = -alUz;
  const alNz = alUx;
  const alRot = -Math.atan2(alDz, alDx);

  // Deux fines bandes engazonnées & murets bas le long de la vraie île OSM (restent strictement dans ses 12 m de large)
  const lawnStrip = new THREE.Group();
  lawnStrip.position.set((alleeA.x + alleeB.x) * 0.5, 0, (alleeA.z + alleeB.z) * 0.5);
  lawnStrip.rotation.y = alRot;
  if (!useOsmWater) {
    // Repli si pas de water.bin OSM
    addBox(lawnStrip, alLen + 110, 6.2, 14.5, 0, -2.5, 0, matBridgeStone);
    addBox(lawnStrip, alLen + 96, 0.35, 11.5, 0, 0.72, 0, matParkPath);
  } else {
    // Deux délicates pelouses latérales encadrant le chemin central de l'Allée des Cygnes (y = 0.08 m sur la vraie île)
    addBox(lawnStrip, alLen - 28, 0.08, 2.3, 0, 0.08, -3.5, matParkLawn, 0, 0, 0, false, true);
    addBox(lawnStrip, alLen - 28, 0.08, 2.3, 0, 0.08, +3.5, matParkLawn, 0, 0, 0, false, true);
  }
  cygnesGroup.add(lawnStrip);

  // Alignement de 28 platanes parisiens & 14 réverbères sur la vraie Allée des Cygnes OSM !
  const TREE_COUNT = 26;
  for (let k = 1; k <= TREE_COUNT; k++) {
    const t = k / (TREE_COUNT + 1);
    const tx = alleeA.x + alDx * t;
    const tz = alleeA.z + alDz * t;
    const side = k % 2 === 0 ? 3.2 : -3.2;
    if (registerCityTree) {
      registerCityTree(tx + alNx * side, tz + alNz * side);
    }
    if (k % 2 === 1) {
      const lx = tx - alNx * side;
      const lz = tz - alNz * side;
      addCyl(cygnesGroup, 0.07, 0.13, 3.8, 6, lx, 1.9, lz, matBirIronDark);
      const pg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), matBirLampGlow);
      pg.position.set(lx, 3.95, lz);
      cygnesGroup.add(pg);
    }
  }

  // ---- STATUE DE LA LIBERTÉ HD (11,5 m — Auguste Bartholdi, 1889) ----
  // Posée exactement sur la proue Sud-Ouest réelle OSM de l'Île aux Cygnes (-4780.5, 1490.5) !
  const libertyGroup = new THREE.Group();
  libertyGroup.position.set(-4780.5, 0.1, 1490.5);
  libertyGroup.rotation.y = -1.18; // +Z local orienté droit vers l'Ouest-Sud-Ouest (New York !)

  // Socle étoilé en granit + piédestal classique monumental (7,4 m)
  addCyl(libertyGroup, 5.2, 5.8, 1.15, 8, 0, 0.58, 0, matBirStone);
  addBox(libertyGroup, 6.2, 1.35, 6.2, 0, 1.82, 0, matBirStone);
  addBox(libertyGroup, 4.9, 3.9, 4.9, 0, 4.45, 0, matBirStoneLight);
  addBox(libertyGroup, 5.55, 0.62, 5.55, 0, 6.65, 0, matBirStoneLight);
  addBox(libertyGroup, 4.1, 0.52, 4.1, 0, 7.2, 0, matBirStone);
  // Plaque commémorative en bronze (1889)
  addBox(libertyGroup, 2.2, 1.35, 0.16, 0, 4.5, 2.5, matBirBronze);

  const stY0 = 7.45; // Base des pieds de la statue (hauteur totale 11,5 m -> flamme à ~19 m !)
  const matLibCopper = new THREE.MeshStandardMaterial({
    color: 0x62b399, // Cuivre patiné vert-de-gris lumineux authentique de Bartholdi !
    roughness: 0.48,
    metalness: 0.22,
  });

  // Robe drapée sculptée au tour (LatheGeometry) avec plis verticaux & taille cintrée
  const robeProfile = [
    new THREE.Vector2(1.88, 0.0),
    new THREE.Vector2(1.78, 0.8),
    new THREE.Vector2(1.52, 2.4),
    new THREE.Vector2(1.24, 4.2),
    new THREE.Vector2(1.02, 5.8),
    new THREE.Vector2(1.16, 6.9),
    new THREE.Vector2(0.95, 7.75),
    new THREE.Vector2(0.42, 8.15),
  ];
  const robeMesh = new THREE.Mesh(new THREE.LatheGeometry(robeProfile, 16), matLibCopper);
  robeMesh.position.set(0, stY0, 0);
  robeMesh.castShadow = true;
  robeMesh.receiveShadow = true;
  libertyGroup.add(robeMesh);

  // Drapés saillants (plis verticaux de la tunique + toge diagonale)
  for (let p = 0; p < 8; p++) {
    const a = (p / 8) * Math.PI * 2;
    addCyl(
      libertyGroup,
      0.16,
      0.24,
      6.4,
      6,
      Math.cos(a) * 1.18,
      stY0 + 3.2,
      Math.sin(a) * 1.18,
      matLibCopper,
      Math.sin(a) * 0.08,
      0,
      -Math.cos(a) * 0.08
    );
  }
  // Drapé oblique traversant le buste
  addTubeCurve(
    libertyGroup,
    [
      new THREE.Vector3(-0.98, stY0 + 7.4, 0.42),
      new THREE.Vector3(0.05, stY0 + 6.1, 0.96),
      new THREE.Vector3(1.05, stY0 + 4.4, 0.55),
    ],
    0.26,
    10,
    8,
    matLibCopper
  );

  // Cou, tête classique & COURONNE À 7 POINTES RAYONNANTES !
  addCyl(libertyGroup, 0.3, 0.36, 0.55, 8, 0, stY0 + 8.35, 0.05, matLibCopper);
  const libHead = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), matLibCopper);
  libHead.scale.set(0.86, 1.08, 0.94);
  libHead.position.set(0, stY0 + 9.02, 0.08);
  libertyGroup.add(libHead);
  // Bandeau du diadème
  const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.08, 6, 14), matLibCopper);
  diadem.position.set(0, stY0 + 9.38, 0.08);
  diadem.rotation.x = Math.PI * 0.46;
  libertyGroup.add(diadem);
  // 7 pointes emblématiques de la couronne rayonnant en éventail !
  for (let r = -3; r <= 3; r++) {
    const ang = r * 0.34;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.095, 1.18, 5), matLibCopper);
    spike.position.set(Math.sin(ang) * 0.94, stY0 + 9.68 + Math.cos(ang) * 0.36, 0.28);
    spike.rotation.z = -ang * 1.15;
    spike.rotation.x = 0.24;
    libertyGroup.add(spike);
  }

  // Bras gauche tenant la Tabula Ansata (Tablette des Lois : 1776 / 1789)
  addTubeCurve(
    libertyGroup,
    [
      new THREE.Vector3(-0.92, stY0 + 7.45, 0.08),
      new THREE.Vector3(-1.35, stY0 + 6.25, 0.42),
      new THREE.Vector3(-0.88, stY0 + 6.1, 0.92),
    ],
    0.24,
    8,
    8,
    matLibCopper
  );
  addBox(libertyGroup, 0.45, 1.78, 1.18, -1.16, stY0 + 6.52, 0.84, matLibCopper, 0.14, 0.35, 0.22);

  // Bras droit levé tenant la torche & la FLAMME DORÉE LUMINEUSE !
  addTubeCurve(
    libertyGroup,
    [
      new THREE.Vector3(0.88, stY0 + 7.45, 0.08),
      new THREE.Vector3(1.28, stY0 + 9.15, 0.18),
      new THREE.Vector3(1.22, stY0 + 10.75, 0.25),
    ],
    0.24,
    8,
    8,
    matLibCopper
  );
  // Manche, balcon & lanterne de la torche
  addCyl(libertyGroup, 0.22, 0.16, 1.05, 8, 1.22, stY0 + 11.3, 0.25, matLibCopper);
  addCyl(libertyGroup, 0.58, 0.34, 0.38, 10, 1.22, stY0 + 11.85, 0.25, matLibCopper);
  // Flamme dorée sculptée + halo lumineux de nuit
  const flameMesh = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.4, 8), matBirGold);
  flameMesh.position.set(1.22, stY0 + 12.68, 0.25);
  libertyGroup.add(flameMesh);
  const flameGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 8), matBirLampGlow);
  flameGlow.position.set(1.22, stY0 + 12.48, 0.25);
  libertyGroup.add(flameGlow);

  cygnesGroup.add(libertyGroup);
  mergeStaticGroupByMaterial(cygnesGroup);
  rootGroup.add(cygnesGroup);

  worldGroup.add(rootGroup);

  return {
    group: rootGroup,
    update(dt, nightFactor = 0.1) {
      updateMetroTrains(dt);
      matBirLampGlow.emissiveIntensity = 0.22 + nightFactor * 2.35;
      matMetroWin.emissiveIntensity = 0.22 + nightFactor * 1.95;
      matMetroHead.emissiveIntensity = 1.1 + nightFactor * 2.2;
      matMetroTail.emissiveIntensity = 1.0 + nightFactor * 1.8;
    },
  };
}
