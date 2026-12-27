import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';
import { ARBRES } from './arbres-quartiers.js';
import { buildArbres } from './arbres.js';

/**
 * ============================================================================
 * QUARTIER DES HALLES AUTOUR DE SAINT-EUSTACHE
 * Les rues, trottoirs, pelouses et immeubles viennent de la carte réelle
 * (data/paris-voirie.bin et data/paris-osm-buildings.bin). Ce module n'ajoute que
 * les repères du quartier, à leur vraie place, en coordonnées monde :
 * Bourse de Commerce, colonne Médicis, Canopée des Halles, sculpture « Écoute »,
 * arbres réels du jardin Nelson-Mandela, bassins, réverbères et bancs.
 * ============================================================================
 */

// Contours OpenStreetMap des deux ailes de la Canopée
const CANOPEE_AILES = [
  [[214.1, 178.1], [189, 168.2], [156.6, 123.1], [115, 107.5], [114.9, 99.3], [122.5, 78], [230.1, 115.1], [236.8, 119.6], [238.7, 125.1], [236.6, 137.7], [228.4, 160.4], [217.2, 177.5]],
  [[203.6, 208.9], [205.2, 212.2], [203.9, 229.6], [200.1, 242.5], [193.6, 252.6], [186.7, 255.3], [74.6, 214.8], [77.6, 207.3], [81.9, 203.8], [123.9, 217.8], [180.8, 201.4]],
];
// Bord du grand toit qui couvre les deux ailes et le patio
const CANOPEE_TOIT = [[122.5, 78], [230.1, 115.1], [238.7, 125.1], [236.6, 137.7], [217.2, 177.5], [205.2, 212.2], [200.1, 242.5], [186.7, 255.3], [74.6, 214.8], [96, 158]];
// Bassins du jardin : [x, z, largeur, profondeur]
const BASSINS = [[53.5, 117, 13, 11], [82.5, 105.5, 15, 8], [67, 132.5, 18, 8], [60.5, 154, 8, 9]];

export function buildParisEnvironment(root, { matStoneFacade, matStoneTrim, matLead, matWoodOrgan, matGold, circleColliders, streetLampEmissives }) {
  root.updateMatrix();
  const envGroup = new THREE.Group();
  envGroup.name = 'QuartierDesHallesParis';
  // L'église est tournée sur son plan réel : ce groupe annule sa rotation pour travailler en coordonnées monde
  root.matrix.clone().invert().decompose(envGroup.position, envGroup.quaternion, envGroup.scale);
  root.add(envGroup);

  const microPropsGroup = new THREE.Group();
  microPropsGroup.name = 'SaintEustacheMicroProps';
  microPropsGroup.userData.keepGroup = true;
  envGroup.add(microPropsGroup);
  envGroup.userData.microPropsGroup = microPropsGroup;

  // Les obstacles du piéton sont exprimés dans le repère de l'église
  const toRoot = root.matrix.clone().invert();
  function addCircleCollider(x, z, r) {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(toRoot);
    circleColliders.push({ x: p.x, z: p.z, r });
  }

  function addMesh(geo, x, y, z, mat, { cast = true, receive = true, parent = envGroup } = {}) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  }
  const addBox = (w, h, d, x, y, z, mat, opts) => addMesh(new THREE.BoxGeometry(w, h, d), x, y, z, mat, opts);
  const addCylinder = (rt, rb, h, seg, x, y, z, mat, opts) => addMesh(new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, mat, opts);

  const matIron = new THREE.MeshStandardMaterial({ color: 0x1e2423, roughness: 0.44, metalness: 0.74 });
  const matParisGreen = new THREE.MeshStandardMaterial({ color: 0x1e4a38, roughness: 0.42, metalness: 0.56 });
  const matZincRoof = new THREE.MeshStandardMaterial({ color: 0x5f6b78, roughness: 0.48, metalness: 0.52 });
  const matWater = new THREE.MeshStandardMaterial({
    color: 0x2a5166,
    roughness: 0.1,
    metalness: 0.68,
    transparent: true,
    opacity: 0.88,
  });
  const matCanopeeGold = new THREE.MeshStandardMaterial({
    color: 0xe6d394,
    emissive: new THREE.Color(0x524018),
    emissiveIntensity: 0.22,
    roughness: 0.24,
    metalness: 0.35,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });
  const matGlassModern = new THREE.MeshStandardMaterial({
    color: 0x7fa4bc,
    roughness: 0.14,
    metalness: 0.68,
    transparent: true,
    opacity: 0.64,
  });

  // --- A. BOURSE DE COMMERCE (rotonde réelle de 67 m de diamètre) & COLONNE MÉDICIS ---
  const bourseGroup = new THREE.Group();
  bourseGroup.position.set(-159.3, 0, 64.8);
  bourseGroup.rotation.y = -0.35;
  bourseGroup.scale.set(1.58, 0.86, 1.58);
  envGroup.add(bourseGroup);
  // Rotonde principale en pierre de taille + corniche haute + pilastres verticaux
  addCylinder(20, 20.6, 20, 32, 0, 10, 0, matStoneFacade, { parent: bourseGroup });
  addCylinder(21.2, 21.2, 1.4, 32, 0, 20.6, 0, matStoneTrim, { parent: bourseGroup });
  addCylinder(19.6, 20.1, 1.8, 32, 0, 21.9, 0, matStoneTrim, { parent: bourseGroup });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const pil = new THREE.Mesh(new THREE.BoxGeometry(1.1, 19.6, 0.9), matStoneTrim);
    pil.position.set(Math.cos(a) * 20.3, 10, Math.sin(a) * 20.3);
    pil.rotation.y = -a;
    pil.receiveShadow = true;
    bourseGroup.add(pil);
  }
  // Avant-corps & péristyle d'entrée classique côté Est (+X vers Saint-Eustache)
  addBox(4.2, 19.6, 13.5, 20.4, 9.8, 0, matStoneFacade, { parent: bourseGroup });
  [-4.8, -1.6, 1.6, 4.8].forEach((cz) => {
    addCylinder(0.48, 0.55, 13.5, 10, 22.8, 12.6, cz, matStoneTrim, { parent: bourseGroup });
  });
  addBox(3.4, 1.4, 14.2, 21.8, 20.0, 0, matStoneTrim, { parent: bourseGroup });

  // Coupole réaliste de la Bourse de Commerce :
  // 1) Base opaque en zinc parisien (partie basse de la coupole, phi ∈ [0.26π, 0.50π])
  const bourseLowerDome = new THREE.Mesh(
    new THREE.SphereGeometry(18.2, 32, 12, 0, Math.PI * 2, Math.PI * 0.26, Math.PI * 0.24),
    matZincRoof
  );
  bourseLowerDome.position.y = 21.6;
  bourseLowerDome.castShadow = true;
  bourseLowerDome.receiveShadow = true;
  bourseGroup.add(bourseLowerDome);

  // 2) Voûte intérieure opaque sous la verrière (évite de voir les immeubles derrière à travers la coupole !)
  const bourseInnerBacking = new THREE.Mesh(
    new THREE.SphereGeometry(17.5, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.29),
    matStoneTrim
  );
  bourseInnerBacking.position.y = 21.6;
  bourseGroup.add(bourseInnerBacking);

  // 3) Verrière zénithale supérieure métallique + nervures méridiennes et anneaux concentriques
  const bourseGlassCap = new THREE.Mesh(
    new THREE.SphereGeometry(18.1, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.27),
    matGlassModern
  );
  bourseGlassCap.position.y = 21.6;
  bourseGroup.add(bourseGlassCap);

  // Anneaux horizontaux de la charpente métallique (transition zinc/verrière + couronne haute)
  [0.265, 0.17, 0.085].forEach((phiFrac) => {
    const phi = Math.PI * phiFrac;
    const rRing = Math.sin(phi) * 18.25;
    const yRing = 21.6 + Math.cos(phi) * 18.25;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rRing, 0.22, 8, 32), matLead);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = yRing;
    bourseGroup.add(ring);
  });

  // 12 nervures méridiennes métalliques de la coupole (arc de la corniche jusqu'au lanterneau)
  const ribGeo = new THREE.TorusGeometry(18.25, 0.19, 6, 18, Math.PI * 0.44);
  for (let r = 0; r < 12; r++) {
    const rib = new THREE.Mesh(ribGeo, matLead);
    rib.position.y = 21.6;
    rib.rotation.y = (r / 12) * Math.PI * 2;
    rib.rotation.z = Math.PI * 0.03;
    bourseGroup.add(rib);
  }

  // Lanterneau sommital assis sur la couronne métallique + épi doré
  addCylinder(2.9, 3.3, 1.4, 16, 0, 39.6, 0, matStoneTrim, { parent: bourseGroup });
  addCylinder(2.1, 2.3, 2.6, 16, 0, 41.4, 0, matZincRoof, { parent: bourseGroup });
  const bourseLanternCap = new THREE.Mesh(new THREE.ConeGeometry(2.5, 2.2, 16), matLead);
  bourseLanternCap.position.y = 43.8;
  bourseGroup.add(bourseLanternCap);
  addCylinder(0.12, 0.28, 2.2, 8, 0, 45.8, 0, matGold, { parent: bourseGroup });

  addCylinder(1.5, 1.7, 28, 16, -147, 14, 97, matStoneFacade);
  addCylinder(2.1, 2.1, 1.1, 16, -147, 28.4, 97, matStoneTrim);
  addCylinder(1.35, 1.5, 1.8, 12, -147, 29.8, 97, matLead);

  // --- B. CANOPÉE DES HALLES : deux ailes vitrées et grand toit ondulé couleur sable ---
  const shapeOf = (pts) => new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const extrude = (pts, h, y, mat) => {
    const geo = new THREE.ExtrudeGeometry(shapeOf(pts), { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI * 0.5);
    return addMesh(geo, 0, y, 0, mat);
  };
  CANOPEE_AILES.forEach((aile) => {
    extrude(aile, 0.5, 0, matStoneTrim);
    extrude(aile, 9.6, 0.5, matGlassModern);
    extrude(aile, 0.5, 5, matStoneTrim);
    extrude(aile, 0.6, 10.1, matStoneTrim);
    aile.forEach(([ax, az], i) => {
      const [bx, bz] = aile[(i + 1) % aile.length];
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 6));
      for (let k = 0; k < n; k++) addBox(0.35, 10, 0.35, ax + ((bx - ax) * k) / n, 5, az + ((bz - az) * k) / n, matLead, { cast: false });
    });
  });
  // Toit : bandes parallèles séparées par des fentes, comme les ventelles réelles
  const toitPos = [];
  const [ux, uz] = [0.945, 0.326]; // direction est-ouest de la Canopée
  const inter = (v) => {
    // Portion du toit coupée par la droite « distance v le long de la normale »
    const cuts = [];
    CANOPEE_TOIT.forEach(([ax, az], i) => {
      const [bx, bz] = CANOPEE_TOIT[(i + 1) % CANOPEE_TOIT.length];
      const da = ax * ux + az * uz - v;
      const db = bx * ux + bz * uz - v;
      if (da * db >= 0) return;
      const t = da / (da - db);
      cuts.push((ax + (bx - ax) * t) * -uz + (az + (bz - az) * t) * ux);
    });
    return cuts.length < 2 ? null : [Math.min(...cuts), Math.max(...cuts)];
  };
  const vs = CANOPEE_TOIT.map(([x, z]) => x * ux + z * uz);
  const [v0, v1] = [Math.min(...vs), Math.max(...vs)];
  for (let v = v0 + 1; v < v1 - 2; v += 4.4) {
    const s = inter(v + 1.8);
    if (!s) continue;
    const n = 14;
    for (let k = 0; k < n; k++) {
      const q = [[v, k], [v + 3.7, k], [v + 3.7, k + 1], [v, k + 1]].map(([a, j]) => {
        const f = j / n;
        const w = s[0] + (s[1] - s[0]) * f;
        const y = 12.2 + Math.sin(f * Math.PI) * 2.6 + Math.sin(((a - v0) / (v1 - v0)) * Math.PI) * 1.6;
        return [a * ux - w * uz, y, a * uz + w * ux];
      });
      toitPos.push(...q[0], ...q[2], ...q[1], ...q[0], ...q[3], ...q[2]);
    }
  }
  const toitGeo = new THREE.BufferGeometry();
  toitGeo.setAttribute('position', new THREE.Float32BufferAttribute(toitPos, 3));
  toitGeo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((toitPos.length / 3) * 2), 2));
  toitGeo.computeVertexNormals();
  addMesh(toitGeo, 0, 0, 0, matCanopeeGold);

  // --- C. SCULPTURE « ÉCOUTE » (Henri de Miller, 1986), place René-Cassin ---
  const ecouteGroup = new THREE.Group();
  ecouteGroup.position.set(-59, 0.1, 17.3);
  ecouteGroup.rotation.y = 0.48;
  envGroup.add(ecouteGroup);
  const matSandstone = new THREE.MeshStandardMaterial({ color: 0x9b9284, roughness: 0.88, metalness: 0.04 });
  addCylinder(3.1, 3.3, 0.24, 24, 0, 0.12, 0, matStoneTrim, { parent: ecouteGroup });
  const ecouteHead = new THREE.Mesh(new THREE.SphereGeometry(1.75, 22, 18), matSandstone);
  ecouteHead.scale.set(1.12, 0.92, 0.88);
  ecouteHead.position.set(-0.35, 1.65, 0);
  ecouteHead.rotation.z = -0.35;
  ecouteHead.castShadow = true;
  ecouteHead.receiveShadow = true;
  ecouteGroup.add(ecouteHead);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.45), matSandstone);
  nose.position.set(-0.4, 1.62, 1.48);
  nose.rotation.x = -0.22;
  ecouteGroup.add(nose);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.35, 0.62), matSandstone);
  palm.position.set(1.35, 1.02, 0.72);
  palm.rotation.set(0.2, -0.45, 0.25);
  palm.castShadow = true;
  ecouteGroup.add(palm);
  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.95, 6, 10), matSandstone);
    finger.position.set(1.05 + f * 0.26, 1.78 - f * 0.1, 1.05 - f * 0.12);
    finger.rotation.set(0.32, -0.35, 0.42);
    finger.castShadow = true;
    ecouteGroup.add(finger);
  }
  addCircleCollider(-59, 17.3, 3.3);

  // --- D. JARDIN NELSON-MANDELA : arbres réels, bassins, bancs & réverbères ---
  const arbres = buildArbres(ARBRES.halles);
  envGroup.add(arbres);
  ARBRES.halles.forEach(([x, z]) => {
    if (Math.hypot(x, z) < 130) addCircleCollider(x, z, 0.45);
  });

  BASSINS.forEach(([x, z, w, d]) => {
    addBox(w, 0.36, d, x, 0.12, z, matStoneTrim, { cast: false }).rotation.y = -0.35;
    addBox(w - 1, 0.1, d - 1, x, 0.32, z, matWater, { cast: false }).rotation.y = -0.35;
  });

  const lampGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: new THREE.Color(0xffb454),
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });
  streetLampEmissives.push(lampGlobeMat);
  // Le long des allées réelles du jardin (allée Saint-John-Perse, place René-Cassin, allée centrale)
  [
    [-88, 24], [-66, 32], [-44, 40], [-22, 48], [0, 52], [22, 58],
    [-20, 66], [-26, 84], [-32, 102], [-38, 120],
    [-104, 88], [-82, 95], [-60, 102], [-46, 108], [-10, 122], [12, 130],
    [50, 66], [44, 86], [36, 106], [30, 126], [23, 146],
  ].forEach(([lx, lz]) => {
    addCylinder(0.08, 0.17, 4.7, 8, lx, 2.35, lz, matIron);
    addMesh(new THREE.SphereGeometry(0.28, 10, 8), lx, 4.95, lz, lampGlobeMat);
    addMesh(new THREE.ConeGeometry(0.36, 0.35, 8), lx, 5.3, lz, matIron);
  });

  [[-55, 34, 0.35], [-33, 42, 0.35], [-10, 48, 0.35], [-24, 76, 1.9], [-30, 94, 1.9], [-70, 100, 0.35], [40, 98, 1.9], [33, 118, 1.9]].forEach(([bx, bz, rotY]) => {
    const b = new THREE.Group();
    b.position.set(bx, 0.1, bz);
    b.rotation.y = -rotY;
    addBox(2.2, 0.09, 0.52, 0, 0.46, 0, matWoodOrgan, { parent: b });
    addBox(2.2, 0.42, 0.08, 0, 0.74, -0.22, matWoodOrgan, { parent: b });
    [-0.85, 0.85].forEach((x) => addBox(0.1, 0.46, 0.5, x, 0.23, 0, matIron, { parent: b }));
    microPropsGroup.add(b);
  });

  mergeStaticGroupByMaterial(microPropsGroup);
  return envGroup;
}
