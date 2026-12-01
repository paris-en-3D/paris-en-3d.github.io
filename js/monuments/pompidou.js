import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #10 : LE CENTRE GEORGES-POMPIDOU (ÉCHELLE RÉELLE 1:1)
 * Renzo Piano, Richard Rogers & Gianfranco Franchini (1971–1977)
 * Calé 1:1 sur OpenStreetMap (WAY 55503397 : 166 m × 60 m × 42 m, rot -19,7°).
 *
 * Contenu haute fidélité (~24 draw calls après fusion par matériau) :
 *  - Exosquelette d'acier blanc : 14 portiques (13 travées de 12,8 m), 168 gerberettes
 *    en fonte d'acier, tirants périphériques, croisillons en X & poutres treillis
 *  - La Chenille (façade Ouest Piazza) : 5 volées vitrées obliques à arceaux blancs,
 *    sous-faces rouge vif, 6 paliers panoramiques & escalators animés
 *  - Façade technique Est (Rue du Renard) : gaines cylindriques codées par couleur
 *    (Bleu climatisation + 8 cheminées courbes de toit, Vert eau, Jaune électricité,
 *    Rouge 3 cages d'ascenseurs vitrées avec cabines animées)
 *  - Piazza Beaubourg pavée, Atelier Brancusi (calé OSM), 3 trompes d'aération blanches
 *    & Fontaine Stravinsky (automates polychromes Niki de Saint Phalle / Tinguely animés)
 *  - Intérieurs visitables : Le Forum (double hauteur, gaines colorées au plafond),
 *    Galerie MNAM (vraies toiles domaine public : Kandinsky & Mondrian, Brancusi)
 *    & Terrasse panoramique du 6e étage (Le Georges)
 *  - 7 Points d'intérêt guidés + survol intro 360° + éclairage nocturne réaliste
 * ============================================================================
 */

// Calage exact 1:1 OpenStreetMap (WAY 55503397 'Centre Georges Pompidou')
export const POMPIDOU_WORLD_POS = new THREE.Vector3(544.2, 0, 319.8);
export const POMPIDOU_ROT_Y = -0.3434; // -19.7° : axe +Z aligné sur Rue du Renard / Rue Beaubourg
const COS_P = Math.cos(POMPIDOU_ROT_Y);
const SIN_P = Math.sin(POMPIDOU_ROT_Y);

export function pompidouLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    POMPIDOU_WORLD_POS.x + lx * COS_P + lz * SIN_P,
    POMPIDOU_WORLD_POS.y + ly,
    POMPIDOU_WORLD_POS.z - lx * SIN_P + lz * COS_P
  );
}

export function worldToPompidouLocal(wx, wz) {
  const dx = wx - POMPIDOU_WORLD_POS.x;
  const dz = wz - POMPIDOU_WORLD_POS.z;
  return {
    lx: dx * COS_P - dz * SIN_P,
    lz: dx * SIN_P + dz * COS_P,
  };
}

// --- TEXTURES PROCÉDURALES ---

function createPiazzaCobbleTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cfc8bc';
  ctx.fillRect(0, 0, w, h);
  const pw = 32;
  const ph = 16;
  for (let row = 0; row < h / ph; row++) {
    const off = (row % 2) * (pw * 0.5);
    for (let col = -1; col <= w / pw; col++) {
      const x = col * pw + off;
      const y = row * ph;
      const v = ((row * 17 + col * 31) & 15) - 7;
      ctx.fillStyle = `rgb(${204 + v}, ${196 + v}, ${184 + v})`;
      ctx.fillRect(x + 1, y + 1, pw - 2, ph - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createPompidouGlassTexture() {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#a6c4d8');
  g.addColorStop(0.5, '#82a9c4');
  g.addColorStop(1, '#688ea8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Trame de meneaux acier finement quadrillée
  ctx.strokeStyle = 'rgba(235, 240, 244, 0.52)';
  ctx.lineWidth = 3;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createForumFloorTexture() {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dddad3';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(130, 126, 118, 0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= w; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createForumBannerMaterial(bgHex, accentHex, title, subtitle, artStyle = 0) {
  const w = 256;
  const h = 420;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  // Composition graphique d'art moderne inspirée des affiches du Centre Pompidou
  if (artStyle === 0) {
    // Géométrie Kandinsky
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(140, 155, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d9262c';
    ctx.fillRect(42, 118, 68, 96);
    ctx.strokeStyle = '#15181e';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(36, 224);
    ctx.lineTo(222, 86);
    ctx.stroke();
  } else if (artStyle === 1) {
    // Grille tubulaire Beaubourg
    ctx.fillStyle = accentHex;
    ctx.fillRect(28, 72, 200, 148);
    ctx.fillStyle = '#1854a8';
    ctx.fillRect(46, 92, 164, 24);
    ctx.fillStyle = '#1f964e';
    ctx.fillRect(46, 128, 164, 24);
    ctx.fillStyle = '#f2be1a';
    ctx.fillRect(46, 164, 164, 24);
  } else {
    // Silhouette organique Brancusi
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.ellipse(128, 148, 28, 84, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5f2ea';
    ctx.fillRect(86, 224, 84, 18);
  }

  // Bandeau typographique muséal net en bas
  ctx.fillStyle = '#15181e';
  ctx.fillRect(0, 276, w, 144);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, w * 0.5, 330);
  ctx.fillStyle = accentHex;
  ctx.font = 'bold 16px Inter, Arial, sans-serif';
  ctx.fillText(subtitle, w * 0.5, 368);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.55,
    metalness: 0.04,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: 0.16,
    side: THREE.DoubleSide,
  });
}

function createForumSignMaterial(label, bgHex = '#171b22', fgHex = '#ffffff', accentHex = '#f2be1a') {
  const w = 512;
  const h = 96;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, w, 10);
  ctx.fillRect(0, h - 10, w, 10);
  ctx.fillStyle = fgHex;
  ctx.font = 'bold 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.35,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: tex,
    emissiveIntensity: 0.28,
    side: THREE.DoubleSide,
  });
}

function createMuseumPhotoMaterial(imageUrl, fallbackHex = 0xddd6c8) {
  const mat = new THREE.MeshStandardMaterial({
    color: fallbackHex,
    roughness: 0.42,
    metalness: 0.04,
  });
  const loader = new THREE.TextureLoader();
  loader.load(
    imageUrl,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      mat.color.setHex(0xffffff);
      mat.map = tex;
      mat.needsUpdate = true;
    },
    undefined,
    () => {
      // Garde la couleur de repli si image indisponible
    }
  );
  return mat;
}

export function buildPompidouMonument(scene) {
  const root = new THREE.Group();
  root.name = 'CentrePompidouHD';
  root.position.copy(POMPIDOU_WORLD_POS);
  root.rotation.y = POMPIDOU_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'PompidouExterieur';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'PompidouInterieur';
  const envGroup = new THREE.Group();
  envGroup.name = 'PompidouEnvironnement';
  const animGroup = new THREE.Group();
  animGroup.name = 'PompidouAnimations';
  root.add(exteriorGroup, interiorGroup, envGroup, animGroup);

  const colliders = [];
  const circleColliders = [];
  const interiorLights = [];

  function registerLocalBoxCollider(cx, cz, halfW, halfD) {
    const corners = [
      pompidouLocalToWorld(cx - halfW, 0, cz - halfD),
      pompidouLocalToWorld(cx + halfW, 0, cz - halfD),
      pompidouLocalToWorld(cx + halfW, 0, cz + halfD),
      pompidouLocalToWorld(cx - halfW, 0, cz + halfD),
    ];
    colliders.push({
      minX: Math.min(...corners.map((p) => p.x)),
      maxX: Math.max(...corners.map((p) => p.x)),
      minZ: Math.min(...corners.map((p) => p.z)),
      maxZ: Math.max(...corners.map((p) => p.z)),
    });
  }

  // --- MATÉRIAUX PARTAGÉS (palette Piano & Rogers authentique) ---
  const matSteelWhite = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.42, metalness: 0.32 });
  const matSteelLight = new THREE.MeshStandardMaterial({ color: 0xd8dee4, roughness: 0.48, metalness: 0.36 });
  const matSteelDark = new THREE.MeshStandardMaterial({ color: 0x363d47, roughness: 0.52, metalness: 0.48 });
  const matPipeBlue = new THREE.MeshStandardMaterial({
    color: 0x1860c4,
    emissive: new THREE.Color(0x0c3474),
    emissiveIntensity: 0.08,
    roughness: 0.34,
    metalness: 0.24,
  });
  const matPipeGreen = new THREE.MeshStandardMaterial({
    color: 0x1b9654,
    emissive: new THREE.Color(0x0b4c28),
    emissiveIntensity: 0.08,
    roughness: 0.36,
    metalness: 0.22,
  });
  const matPipeYellow = new THREE.MeshStandardMaterial({
    color: 0xf2bf24,
    emissive: new THREE.Color(0x6e4e08),
    emissiveIntensity: 0.08,
    roughness: 0.34,
    metalness: 0.22,
  });
  const matPipeRed = new THREE.MeshStandardMaterial({
    color: 0xd9262c,
    emissive: new THREE.Color(0x6e1014),
    emissiveIntensity: 0.14,
    roughness: 0.34,
    metalness: 0.2,
  });
  const matPompidouGlass = new THREE.MeshStandardMaterial({
    map: createPompidouGlassTexture(),
    color: 0xcfe4f2,
    emissive: new THREE.Color(0xffdfa8),
    emissiveIntensity: 0.08,
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matChenilleGlass = new THREE.MeshStandardMaterial({
    color: 0xdaf0fa,
    emissive: new THREE.Color(0xffe7bc),
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.22,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matPiazza = new THREE.MeshStandardMaterial({
    map: createPiazzaCobbleTexture(),
    roughness: 0.88,
    metalness: 0.02,
  });
  const matForumFloor = new THREE.MeshStandardMaterial({
    map: createForumFloorTexture(),
    roughness: 0.62,
    metalness: 0.08,
  });
  const matGalleryWall = new THREE.MeshStandardMaterial({ color: 0xf6f5f0, roughness: 0.82, metalness: 0.02 });
  const matGoldArt = new THREE.MeshStandardMaterial({ color: 0xe6b94c, roughness: 0.24, metalness: 0.88 });
  const matStravWater = new THREE.MeshStandardMaterial({
    color: 0x0e2a38,
    roughness: 0.10,
    metalness: 0.68,
    transparent: true,
    opacity: 0.90,
  });
  const matStravBasinFloor = new THREE.MeshStandardMaterial({
    color: 0x121820,
    roughness: 0.72,
    metalness: 0.12,
  });
  const matStravGranite = new THREE.MeshStandardMaterial({
    color: 0xbcb8b0,
    roughness: 0.76,
    metalness: 0.06,
  });
  const matStravBlackIron = new THREE.MeshStandardMaterial({
    color: 0x1e2126,
    roughness: 0.36,
    metalness: 0.72,
  });
  const matStravMagenta = new THREE.MeshStandardMaterial({
    color: 0xe52b6c,
    roughness: 0.26,
    metalness: 0.12,
  });
  const matStravOrange = new THREE.MeshStandardMaterial({
    color: 0xf26b1d,
    roughness: 0.28,
    metalness: 0.12,
  });
  const matStravTurquoise = new THREE.MeshStandardMaterial({
    color: 0x16a4b8,
    roughness: 0.28,
    metalness: 0.16,
  });
  const matStravJet = new THREE.MeshStandardMaterial({
    color: 0xeef9ff,
    emissive: new THREE.Color(0x9bd8f4),
    emissiveIntensity: 0.32,
    roughness: 0.10,
    metalness: 0.10,
    transparent: true,
    opacity: 0.72,
  });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff4d4,
    emissive: new THREE.Color(0xffcb78),
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // Vraies toiles domaine public du Musée National d'Art Moderne (MNAM)
  const matKandinsky = createMuseumPhotoMaterial('photos/pompidou/kandinsky-jaune-rouge-bleu.jpg', 0x3b6ea5);
  const matMondrian = createMuseumPhotoMaterial('photos/pompidou/mondrian-composition.jpg', 0xe5d9c0);

  // Helpers géométriques
  function addBox(w, h, d, x, y, z, mat, { parent = exteriorGroup, rx = 0, ry = 0, rz = 0, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  function addCyl(rt, rb, h, seg, x, y, z, mat, { parent = exteriorGroup, rx = 0, ry = 0, rz = 0, cast = true, receive = true } = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = cast;
    m.receiveShadow = receive;
    parent.add(m);
    return m;
  }

  // ==========================================================================
  // 1. EXOSQUELETTE STRUCTURAL PIANO & ROGERS (14 PORTIQUES, 168 GERBERETTES, X-BRACING)
  // ==========================================================================
  const BAY_COUNT = 13;
  const BAY_LEN = 12.6; // 13 × 12.6 = 163.8 m (calé dans WAY OSM 168 m)
  const HALF_Z = (BAY_COUNT * BAY_LEN) * 0.5; // 81.9 m
  const FLOOR_YS = [7.0, 14.0, 21.0, 28.0, 35.0, 42.0]; // 6 niveaux de 7 m = 42 m

  // Socle structural & toiture technique
  addBox(58, 0.45, HALF_Z * 2 + 4, 0, 0.22, 0, matSteelLight, { cast: false });
  addBox(49, 0.9, HALF_Z * 2 + 1, 0, 42.2, 0, matSteelLight);

  // 14 portiques transversaux (colonnes principales à x=±23.8, tirants extérieurs à x=±30.2, gerberettes & poutres treillis)
  for (let b = 0; b <= BAY_COUNT; b++) {
    const bz = -HALF_Z + b * BAY_LEN;
    [-23.8, 23.8].forEach((cx) => {
      // Grande colonne tubulaire blanche principale (Ø 0,85 m, 43,5 m de haut)
      addCyl(0.44, 0.48, 43.2, 10, cx, 21.6, bz, matSteelWhite);
      // Tirant extérieur vertical plus fin à l'extrémité des gerberettes (x = ±30.2)
      const tieX = cx > 0 ? 30.2 : -30.2;
      addCyl(0.18, 0.18, 42.8, 8, tieX, 21.4, bz, matSteelWhite);
    });

    // 6 niveaux de gerberettes moulées en porte-à-faux + poutres-treillis de plancher traversant 48 m sans pilier !
    // Au niveau y = 7 m, le Forum est en double hauteur (14 m) : pas de poutres traversantes dans le vide du hall !
    FLOOR_YS.forEach((fy) => {
      if (fy > 7.5 || b === 0 || b === BAY_COUNT) {
        // Poutre-treillis principale supérieure & inférieure (hauteur 1,8 m)
        addBox(48.0, 0.48, 0.72, 0, fy - 0.25, bz, matSteelWhite);
        addBox(48.0, 0.36, 0.58, 0, fy - 1.55, bz, matSteelLight);
      }
      // 2 Gerberettes emblématiques en porte-à-faux (x = ±23,8 -> ±30,8) avec console effilée
      [-1, 1].forEach((side) => {
        addBox(7.6, 1.05, 0.78, side * 27.3, fy - 0.55, bz, matSteelWhite);
        addBox(4.8, 0.55, 0.65, side * 26.2, fy - 1.25, bz, matSteelLight, { rz: side * 0.18 });
        // Rotule cylindrique de liaison colonne-gerberette
        addCyl(0.56, 0.56, 1.25, 10, side * 23.8, fy - 0.6, bz, matSteelLight, { rx: Math.PI * 0.5 });
      });
    });
  }

  // Lisses longitudinales filantes sur les deux grandes façades (x = ±30.2) + croisillons en X (contreventement)
  FLOOR_YS.forEach((fy) => {
    [-30.2, 30.2].forEach((fx) => {
      addBox(0.55, 0.65, HALF_Z * 2 + 0.6, fx, fy - 0.45, 0, matSteelWhite);
    });
    // Passerelles extérieures de maintenance sur toute la façade Ouest (Piazza) et Est (Renard)
    addBox(5.2, 0.26, HALF_Z * 2, -27.2, fy - 0.15, 0, matSteelLight, { cast: false });
    addBox(5.2, 0.26, HALF_Z * 2, 27.2, fy - 0.15, 0, matSteelLight, { cast: false });
    // Garde-corps métalliques fins le long des passerelles
    addBox(0.16, 1.1, HALF_Z * 2, -29.8, fy + 0.55, 0, matSteelWhite, { cast: false });
  });

  // Croisillons diagonaux en X sur les deux grandes façades (motif iconique de Beaubourg !)
  [-30.2, 30.2].forEach((fx) => {
    for (let b = 0; b < BAY_COUNT; b++) {
      const zMid = -HALF_Z + (b + 0.5) * BAY_LEN;
      for (let f = 0; f < FLOOR_YS.length; f++) {
        // Alternance fidèle aux travées contreventées du Centre Pompidou
        if ((b + f) % 2 !== 0 && b !== 0 && b !== BAY_COUNT - 1) continue;
        const yMid = f * 7.0 + 3.5;
        const diagLen = Math.hypot(BAY_LEN, 7.0) - 0.8;
        const diagAng = Math.atan2(7.0, BAY_LEN);
        addBox(0.24, 0.24, diagLen, fx, yMid, zMid, matSteelWhite, { rx: diagAng, cast: false });
        addBox(0.24, 0.24, diagLen, fx, yMid, zMid, matSteelWhite, { rx: -diagAng, cast: false });
      }
    }
  });

  // Pignons Nord & Sud contreventés en X (z = ±HALF_Z)
  [-HALF_Z, HALF_Z].forEach((fz) => {
    FLOOR_YS.forEach((fy) => {
      addBox(60.6, 0.62, 0.62, 0, fy - 0.45, fz, matSteelWhite);
    });
    [-16, -8, 0, 8, 16].forEach((px) => {
      addCyl(0.32, 0.34, 42.4, 8, px, 21.2, fz, matSteelWhite);
    });
    for (let f = 0; f < FLOOR_YS.length; f++) {
      const yMid = f * 7.0 + 3.5;
      [-12, 12].forEach((cx) => {
        addBox(16.8, 0.24, 0.24, cx, yMid, fz, matSteelWhite, { rz: 0.42, cast: false });
        addBox(16.8, 0.24, 0.24, cx, yMid, fz, matSteelWhite, { rz: -0.42, cast: false });
      });
    }
  });

  // Murs-rideaux vitrés en retrait à x = ±22.4 (translucides pour laisser voir l'intérieur du Forum & des galeries !)
  [-22.4, 22.4].forEach((gx) => {
    addBox(0.35, 41.2, HALF_Z * 2 - 2, gx, 20.8, 0, matPompidouGlass, { cast: false, receive: false });
  });
  [-HALF_Z + 1.2, HALF_Z - 1.2].forEach((gz) => {
    addBox(44.8, 41.2, 0.35, 0, 20.8, gz, matPompidouGlass, { cast: false, receive: false });
  });

  // ==========================================================================
  // 2. LA CHENILLE (FAÇADE OUEST PIAZZA) : 5 VOLÉES VITRÉES, SOUS-FACE ROUGE & ESCALATORS
  // ==========================================================================
  const chenilleSegments = [];
  for (let seg = 0; seg < 5; seg++) {
    const z0 = 56 - seg * 25.2;
    const z1 = z0 - 20.4;
    const y0 = 2.6 + seg * 7.0;
    const y1 = y0 + 7.0;
    const zMid = (z0 + z1) * 0.5;
    const yMid = (y0 + y1) * 0.5;
    const dz = z1 - z0;
    const dy = y1 - y0;
    const runLen = Math.hypot(dz, dy);
    const pitch = Math.atan2(dy, -dz); // monte vers -Z (Nord)
    const cx = -28.0;

    // Tube cylindrique vitré transparent de la Chenille
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, runLen, 14, 1, true), matChenilleGlass);
    tube.position.set(cx, yMid + 1.15, zMid);
    tube.rotation.x = Math.PI * 0.5 + pitch;
    exteriorGroup.add(tube);

    // 6 arceaux circulaires blancs entourant le tube vitré
    for (let h = 0; h <= 5; h++) {
      const f = h / 5;
      const hz = THREE.MathUtils.lerp(z0, z1, f);
      const hy = THREE.MathUtils.lerp(y0, y1, f) + 1.15;
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.42, 0.14, 6, 16), matSteelWhite);
      hoop.position.set(cx, hy, hz);
      hoop.rotation.x = pitch;
      exteriorGroup.add(hoop);
    }

    // Caisson porteur rouge vif sous l'escalator (signature chromatique de Beaubourg !)
    addBox(3.4, 1.15, runLen + 0.6, cx, yMid - 0.55, zMid, matPipeRed, { rx: pitch });
    // Marches sombres & doubles mains courantes d'escalator
    addBox(1.8, 0.22, runLen, cx, yMid + 0.18, zMid, matSteelDark, { rx: pitch, cast: false });
    [-0.92, 0.92].forEach((hx) => {
      addBox(0.11, 0.12, runLen, cx + hx, yMid + 1.12, zMid, matSteelDark, { rx: pitch, cast: false });
      addBox(0.06, 0.78, runLen, cx + hx, yMid + 0.68, zMid, matChenilleGlass, { rx: pitch, cast: false });
    });

    // Palier horizontal panoramique en haut de chaque volée (relié au bâtiment par passerelle)
    const palZ = z1 - 2.4;
    const palY = y1;
    addBox(5.2, 4.4, 5.4, cx, palY + 1.35, palZ, matChenilleGlass, { cast: false });
    addBox(5.5, 0.95, 5.8, cx, palY - 0.72, palZ, matPipeRed);
    addBox(5.5, 0.42, 5.8, cx, palY + 3.65, palZ, matSteelWhite);
    // Passerelle de raccordement vers le mur-rideau (-22.4)
    addBox(6.4, 0.75, 4.4, -24.8, palY - 0.35, palZ, matPipeRed);

    chenilleSegments.push({ cx, y0, y1, z0, z1 });
  }

  // Palier bas d'embarquement (Forum -> 1er étage, z = +59)
  addBox(5.6, 1.1, 6.2, -28.0, 2.0, 58.6, matPipeRed);
  addBox(6.8, 0.75, 5.0, -24.8, 2.0, 58.6, matPipeRed);

  // ==========================================================================
  // 3. FAÇADE TECHNIQUE EST (RUE DU RENARD) : TUBES BLEU / VERT / JAUNE / ROUGE & CHEMINÉES
  // ==========================================================================
  const addEastPipe = (rad, len, x, y, z, mat) =>
    addCyl(rad, rad, len, 10, x, y, z, mat, { rx: Math.PI * 0.5 });

  // BLEU — Climatisation : 2 énormes collecteurs horizontaux + 7 colonnes montantes + 8 CHEMINÉES COURBES SUR LE TOIT !
  addEastPipe(1.85, 154, 28.4, 37.2, 0, matPipeBlue);
  addEastPipe(1.55, 154, 28.4, 31.2, 0, matPipeBlue);
  addEastPipe(1.15, 154, 25.8, 34.4, 0, matPipeBlue);
  for (let i = -3; i <= 3; i++) {
    const pz = i * 22.0;
    addCyl(1.45, 1.45, 38.5, 10, 28.8, 19.6, pz, matPipeBlue);
    // Colliers de serrage blancs autour des gros tubes bleus
    [10, 22, 34].forEach((cy) => {
      addCyl(1.62, 1.62, 0.45, 10, 28.8, cy, pz, matSteelWhite);
    });
  }
  // 8 célèbres cheminées courbes d'aération sur la toiture (trompes blanc & bleu orientées vers l'Est)
  for (let k = 0; k < 8; k++) {
    const cz = -66 + k * 18.8;
    const cx = k % 2 === 0 ? 12.5 : 19.5;
    addCyl(1.9, 2.1, 6.8, 12, cx, 45.8, cz, matSteelWhite);
    // Coude incurvé + pavillon bleu caractéristique
    const elbow = new THREE.Mesh(new THREE.TorusGeometry(2.6, 1.85, 8, 12, Math.PI * 0.52), matPipeBlue);
    elbow.position.set(cx + 2.6, 49.0, cz);
    elbow.rotation.z = Math.PI * 0.5;
    exteriorGroup.add(elbow);
    addCyl(2.25, 1.9, 1.6, 12, cx + 4.4, 51.4, cz, matSteelWhite, { rz: -Math.PI * 0.5 });
  }

  // VERT — Fluides / Eau : 2 conduites longitudinales + risers
  addEastPipe(1.35, 154, 28.5, 23.4, 0, matPipeGreen);
  addEastPipe(0.95, 154, 26.2, 19.8, 0, matPipeGreen);
  [-56, -18, 18, 56].forEach((pz) => {
    addCyl(0.95, 0.95, 25.5, 8, 26.2, 13.0, pz, matPipeGreen);
  });

  // JAUNE — Électricité : chemins de câbles & gaines jaunes
  addEastPipe(1.15, 154, 28.5, 15.2, 0, matPipeYellow);
  addBox(1.8, 1.25, 154, 26.5, 9.4, 0, matPipeYellow);
  [-44, 0, 44].forEach((pz) => {
    addBox(1.4, 16.5, 1.4, 26.4, 8.5, pz, matPipeYellow);
  });

  // ROUGE — Circulations verticales : 3 tours d'ascenseurs panoramiques sur la façade Est
  const elevatorShaftZs = [-42, 0, 42];
  elevatorShaftZs.forEach((ez) => {
    addBox(4.8, 42.6, 5.4, 30.8, 21.3, ez, matChenilleGlass, { cast: false });
    // Ossature rouge vif des 4 angles de chaque cage d'ascenseur + couronnement machinerie rouge
    [[-2.3, -2.6], [2.3, -2.6], [-2.3, 2.6], [2.3, 2.6]].forEach(([ox, oz]) => {
      addBox(0.55, 43.2, 0.55, 30.8 + ox, 21.6, ez + oz, matPipeRed);
    });
    addBox(5.6, 3.4, 6.2, 30.8, 44.2, ez, matPipeRed);
  });

  // ==========================================================================
  // 4. PIAZZA BEAUBOURG, ATELIER BRANCUSI, TROMPES BLANCHES & FONTAINE STRAVINSKY
  // ==========================================================================
  // Grande Piazza Beaubourg pavée en pente douce (y_top = 0,032 m -> sous les rues OSM périphériques !)
  addBox(56, 0.04, 178, -56, 0.012, 0, matPiazza, { parent: envGroup, cast: false });

  // 3 célèbres grosses trompes d'aération blanches / bleues plantées en bordure de Piazza (x = -36)
  [-62, -46, 68].forEach((tz, ti) => {
    const colMat = ti === 1 ? matPipeBlue : matSteelWhite;
    addCyl(1.4, 1.5, 5.8, 10, -37.5, 2.9, tz, colMat, { parent: envGroup });
    const horn = new THREE.Mesh(new THREE.TorusGeometry(1.9, 1.35, 8, 12, Math.PI * 0.55), colMat);
    horn.position.set(-39.4, 5.6, tz);
    horn.rotation.z = 0;
    envGroup.add(horn);
    addCyl(1.7, 1.4, 1.1, 10, -40.8, 7.3, tz, matSteelDark, { parent: envGroup, rz: Math.PI * 0.5 });
  });

  // Atelier Brancusi (calé sur WAY OSM 55503399, angle Nord-Ouest de la Piazza : lx = -58, lz = -74)
  {
    const brX = -58;
    const brZ = -74;
    addBox(23.5, 5.8, 22.0, brX, 2.9, brZ, matGalleryWall, { parent: envGroup });
    // Sheds vitrés en dents de scie sur la toiture (architecture Renzo Piano 1997)
    for (let s = -7.5; s <= 7.5; s += 5.0) {
      addBox(22.2, 1.8, 2.6, brX, 6.5, brZ + s, matPompidouGlass, { parent: envGroup, rx: 0.35, cast: false });
      addBox(22.6, 0.4, 1.2, brX, 7.3, brZ + s - 0.8, matSteelWhite, { parent: envGroup });
    }
    // Vitrine panoramique donnant sur la Piazza (+X) + 2 sculptures dorées de Brancusi visibles
    addBox(0.35, 4.4, 16.0, brX + 11.8, 2.6, brZ, matPompidouGlass, { parent: envGroup, cast: false });
    addCyl(0.45, 0.52, 3.2, 10, brX + 9.2, 2.2, brZ - 3.5, matGoldArt, { parent: envGroup });
    addCyl(0.35, 0.42, 2.8, 10, brX + 9.2, 2.0, brZ + 3.5, matGoldArt, { parent: envGroup });
    registerLocalBoxCollider(brX, brZ, 12.2, 11.4);
  }

  // ==========================================================================
  // 4B. LA VRAIE FONTAINE STRAVINSKY (PLACE IGOR-STRAVINSKY, FACE À L'IRCAM !)
  // Calée au décimètre sur le vrai bassin OSM WAY 88301107 :
  // centre local (-26.7, +132.7), dimensions 18.2 m × 33.4 m, coins arrondis R=3.0 m, rot -0.145 rad.
  // ==========================================================================
  const STRAV_CX = -26.7;
  const STRAV_CZ = 132.7;
  const STRAV_ROT = -0.145;
  const STRAV_W = 19.2;
  const STRAV_L = 34.8;

  const stravGroup = new THREE.Group();
  stravGroup.position.set(STRAV_CX, 0, STRAV_CZ);
  stravGroup.rotation.y = STRAV_ROT;
  envGroup.add(stravGroup);

  const stravAnimGroup = new THREE.Group();
  stravAnimGroup.position.set(STRAV_CX, 0, STRAV_CZ);
  stravAnimGroup.rotation.y = STRAV_ROT;
  animGroup.add(stravAnimGroup);

  function createRoundedRectShape(w, l, r) {
    const hw = w * 0.5;
    const hl = l * 0.5;
    const rr = Math.min(r, hw - 0.1, hl - 0.1);
    const s = new THREE.Shape();
    s.moveTo(-hw + rr, -hl);
    s.lineTo(hw - rr, -hl);
    s.absarc(hw - rr, -hl + rr, rr, -Math.PI * 0.5, 0, false);
    s.lineTo(hw, hl - rr);
    s.absarc(hw - rr, hl - rr, rr, 0, Math.PI * 0.5, false);
    s.lineTo(-hw + rr, hl);
    s.absarc(-hw + rr, hl - rr, rr, Math.PI * 0.5, Math.PI, false);
    s.lineTo(-hw, -hl + rr);
    s.absarc(-hw + rr, -hl + rr, rr, Math.PI, Math.PI * 1.5, false);
    return s;
  }

  // Margelle granit sculptée à coins arrondis + fond ardoise noir + miroir d'eau sombre
  {
    const outerShape = createRoundedRectShape(STRAV_W + 0.8, STRAV_L + 0.8, 1.5);
    const innerHole = createRoundedRectShape(STRAV_W - 1.2, STRAV_L - 1.2, 1.0);
    outerShape.holes.push(innerHole);
    const copingGeo = new THREE.ExtrudeGeometry(outerShape, { depth: 0.68, bevelEnabled: false, curveSegments: 14 });
    copingGeo.rotateX(-Math.PI * 0.5);
    const coping = new THREE.Mesh(copingGeo, matStravGranite);
    coping.position.y = 0.02;
    coping.castShadow = true;
    coping.receiveShadow = true;
    stravGroup.add(coping);

    // Fond sombre du bassin (au-dessus de l'eau OSM à y=0.08 pour éviter tout z-fighting)
    const floorShape = createRoundedRectShape(STRAV_W - 0.9, STRAV_L - 0.9, 1.0);
    const floorGeo = new THREE.ExtrudeGeometry(floorShape, { depth: 0.14, bevelEnabled: false, curveSegments: 12 });
    floorGeo.rotateX(-Math.PI * 0.5);
    const floorMesh = new THREE.Mesh(floorGeo, matStravBasinFloor);
    floorMesh.position.y = 0.14;
    floorMesh.receiveShadow = true;
    stravGroup.add(floorMesh);

    // Nappe d'eau miroir sombre translucide
    const waterGeo = new THREE.ShapeGeometry(floorShape, 12);
    waterGeo.rotateX(-Math.PI * 0.5);
    const waterMesh = new THREE.Mesh(waterGeo, matStravWater);
    waterMesh.position.y = 0.46;
    waterMesh.receiveShadow = true;
    stravGroup.add(waterMesh);
  }

  // Helpers locaux dans le repère du bassin Stravinsky (u = largeur ±8.5, v = longueur ±16)
  function sBox(w, h, d, u, y, v, mat, { parent = stravGroup, rx = 0, ry = 0, rz = 0, cast = true } = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(u, y, v);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function sCyl(rt, rb, h, seg, u, y, v, mat, { parent = stravGroup, rx = 0, ry = 0, rz = 0, cast = true } = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(u, y, v);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = cast;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function sSphere(r, u, y, v, mat, { parent = stravGroup, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
    m.position.set(u, y, v);
    m.scale.set(sx, sy, sz);
    if (rx) m.rotation.x = rx;
    if (ry) m.rotation.y = ry;
    if (rz) m.rotation.z = rz;
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  function sJetArc(u0, y0, v0, u1, y1, v1, peakY) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(u0, y0, v0),
      new THREE.Vector3((u0 + u1) * 0.5, peakY, (v0 + v1) * 0.5),
      new THREE.Vector3(u1, y1, v1)
    );
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.085, 6, false), matStravJet);
    tube.castShadow = false;
    stravGroup.add(tube);
  }

  // 1) L'OISEAU DE FEU (Niki de Saint Phalle — sculpture monumentale polychrome au Nord du bassin !)
  {
    const u = 1.6;
    const v = -9.6;
    // Socle-trépied mécanique noir Tinguely
    sCyl(0.28, 0.45, 1.8, 8, u, 1.15, v, matStravBlackIron);
    sBox(2.2, 0.22, 0.26, u, 0.8, v, matStravBlackIron, { ry: 0.4 });
    // Corps turquoise & bleu cobalt galbé
    sSphere(1.15, u, 2.65, v, matPipeBlue, { sx: 0.9, sy: 1.35, sz: 0.85 });
    // Grandes ailes déployées jaune d'or, orange & rouge vermillon
    sBox(3.4, 1.55, 0.34, u - 2.1, 3.65, v + 0.1, matPipeYellow, { ry: 0.25, rz: 0.38 });
    sBox(3.4, 1.55, 0.34, u + 2.1, 3.65, v - 0.1, matPipeYellow, { ry: -0.25, rz: -0.38 });
    sBox(2.8, 1.15, 0.38, u - 1.85, 4.15, v + 0.15, matStravOrange, { ry: 0.25, rz: 0.48 });
    sBox(2.8, 1.15, 0.38, u + 1.85, 4.15, v - 0.15, matStravOrange, { ry: -0.25, rz: -0.48 });
    sBox(2.0, 0.72, 0.42, u - 1.5, 4.55, v + 0.18, matPipeRed, { ry: 0.25, rz: 0.56 });
    sBox(2.0, 0.72, 0.42, u + 1.5, 4.55, v - 0.18, matPipeRed, { ry: -0.25, rz: -0.56 });
    // Tête dorée + bec rouge + crête radieuse
    sSphere(0.58, u, 4.25, v - 0.25, matGoldArt);
    sCyl(0.05, 0.24, 0.9, 6, u, 4.2, v - 0.9, matPipeRed, { rx: -Math.PI * 0.48 });
    sBox(0.22, 0.95, 1.15, u, 4.95, v - 0.1, matStravMagenta);
    // Queue en éventail polychrome
    sBox(2.2, 1.6, 0.28, u, 2.3, v + 1.1, matStravTurquoise, { rx: 0.38 });
    sJetArc(u, 4.15, v - 1.25, u, 0.48, v - 4.4, 4.7);
  }

  // 2) LA CLEF DE SOL (ANIMÉE : grande clef dorée & fer noir tournant au Nord-Ouest !)
  const stravClefSpin = new THREE.Group();
  stravClefSpin.position.set(-4.2, 0.45, -11.4);
  stravAnimGroup.add(stravClefSpin);
  {
    sCyl(0.18, 0.36, 1.2, 8, -4.2, 0.85, -11.4, matStravBlackIron);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.6, 8), matGoldArt);
    mast.position.y = 2.45;
    const loopBig = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.22, 10, 20), matGoldArt);
    loopBig.position.set(0.15, 2.15, 0);
    const loopTop = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.18, 8, 16), matGoldArt);
    loopTop.position.set(-0.1, 3.85, 0);
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), matPipeRed);
    curl.position.set(-0.6, 0.9, 0);
    stravClefSpin.add(mast, loopBig, loopTop, curl);
  }

  // 3) ROUE-MOULIN « RAGTIME » DE JEAN TINGUELY (ANIMÉE — rotation horizontale Nord-Est !)
  const stravHorizontalWheel = new THREE.Group();
  stravHorizontalWheel.position.set(4.8, 1.35, -12.6);
  stravAnimGroup.add(stravHorizontalWheel);
  {
    sCyl(0.24, 0.36, 1.25, 8, 4.8, 0.8, -12.6, matStravBlackIron);
    const hRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.14, 8, 22), matStravBlackIron);
    hRing.rotation.x = Math.PI * 0.5;
    const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.16), matStravBlackIron);
    const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 3.5), matStravBlackIron);
    const cup1 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 0.45, 8), matPipeYellow);
    cup1.position.set(1.7, 0.2, 0);
    const cup2 = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 0.45, 8), matPipeRed);
    cup2.position.set(-1.7, 0.2, 0);
    stravHorizontalWheel.add(hRing, hBar1, hBar2, cup1, cup2);
  }

  // 4) LES LÈVRES ROUGES / LA BOUCHE (Niki de Saint Phalle — rouge laqué vif)
  {
    const u = 4.6;
    const v = -3.4;
    sCyl(0.42, 0.55, 0.9, 10, u, 0.72, v, matStravBlackIron);
    // Lèvre supérieure & inférieure sculptées en relief
    sSphere(1.15, u - 0.55, 2.05, v, matPipeRed, { sx: 1.05, sy: 0.62, sz: 0.78, rz: 0.22 });
    sSphere(1.15, u + 0.55, 2.05, v, matPipeRed, { sx: 1.05, sy: 0.62, sz: 0.78, rz: -0.22 });
    sSphere(1.45, u, 1.48, v + 0.08, matStravMagenta, { sx: 1.25, sy: 0.55, sz: 0.82 });
    sJetArc(u, 1.85, v, u - 3.6, 0.48, v + 0.8, 3.4);
  }

  // 5) L'ÉLÉPHANT TURQUOISE (Niki de Saint Phalle — trompe levée arrosant le bassin !)
  {
    const u = -4.6;
    const v = -4.0;
    sCyl(0.3, 0.45, 0.9, 8, u, 0.65, v, matStravBlackIron);
    sSphere(1.32, u, 2.0, v, matStravTurquoise, { sx: 1.2, sy: 1.0, sz: 0.95 });
    sSphere(0.78, u + 1.25, 2.45, v, matPipeBlue);
    // Oreilles & trompe courbée vers le haut
    sSphere(0.65, u + 0.85, 2.5, v - 0.75, matPipeYellow, { sx: 0.35, sy: 1.0, sz: 0.9 });
    sSphere(0.65, u + 0.85, 2.5, v + 0.75, matPipeYellow, { sx: 0.35, sy: 1.0, sz: 0.9 });
    sCyl(0.16, 0.28, 1.45, 8, u + 1.95, 2.95, v, matStravTurquoise, { rz: -0.75 });
    sJetArc(u + 2.45, 3.5, v, u + 5.6, 0.48, v + 1.2, 4.3);
  }

  // 6) LA SIRÈNE / NANA DORÉE (au cœur du bassin !)
  {
    const u = -0.2;
    const v = -0.8;
    sCyl(0.35, 0.48, 0.95, 10, u, 0.7, v, matStravBlackIron);
    // Courbes généreuses Nana dorée + queue turquoise ondulée
    sSphere(0.95, u, 1.85, v, matGoldArt, { sx: 1.05, sy: 0.95, sz: 0.95 });
    sSphere(0.72, u, 2.85, v - 0.15, matGoldArt, { sx: 1.1, sy: 0.85, sz: 0.95 });
    sSphere(0.45, u, 3.65, v - 0.2, matGoldArt);
    sBox(1.8, 0.45, 0.95, u, 1.35, v + 1.15, matStravTurquoise, { rx: 0.25 });
    sBox(1.3, 0.28, 1.15, u, 1.75, v + 2.15, matPipeBlue, { rx: 0.65 });
  }

  // 7) GRANDE MACHINE CINÉTIQUE DE JEAN TINGUELY (ANIMÉE : grande roue + roue engrenage + bielle rouge !)
  const tinguelyWheelGroup = new THREE.Group();
  tinguelyWheelGroup.position.set(-4.0, 2.55, 3.2);
  stravAnimGroup.add(tinguelyWheelGroup);
  const tinguelyGearGroup = new THREE.Group();
  tinguelyGearGroup.position.set(-2.35, 1.95, 4.4);
  stravAnimGroup.add(tinguelyGearGroup);
  {
    // Bâti mécano-soudé en fer noir Tinguely
    sBox(0.28, 2.4, 0.28, -4.0, 1.35, 2.5, matStravBlackIron);
    sBox(0.28, 2.4, 0.28, -4.0, 1.35, 3.9, matStravBlackIron);
    sBox(2.2, 0.24, 2.0, -3.2, 0.9, 3.6, matStravBlackIron);
    // Grande roue à rayons noire
    const tRing = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.16, 8, 24), matStravBlackIron);
    const tSpoke1 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.14, 0.14), matStravBlackIron);
    const tSpoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.0, 0.14), matStravBlackIron);
    const tSpoke3 = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.12, 0.12), matStravBlackIron);
    tSpoke3.rotation.z = Math.PI * 0.25;
    const tHub = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.55, 10), matPipeRed);
    tHub.rotation.x = Math.PI * 0.5;
    const tArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.65, 0.22), matPipeRed);
    tArm.position.set(1.2, 0.6, 0.25);
    tinguelyWheelGroup.add(tRing, tSpoke1, tSpoke2, tSpoke3, tHub, tArm);

    // Roue satellite contre-rotative
    const gRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.14, 8, 18), matStravBlackIron);
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.14), matPipeYellow);
    tinguelyGearGroup.add(gRing, gBar);
    sJetArc(-4.0, 4.4, 3.2, -0.4, 0.48, 3.6, 5.0);
  }

  // 8) LE SERPENT / LA SPIRALE (vert émeraude & anneaux dorés)
  {
    const u = 4.6;
    const v = 3.6;
    const c1 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.36, 10, 18, Math.PI * 1.55), matPipeGreen);
    c1.position.set(u, 1.15, v);
    c1.rotation.x = Math.PI * 0.42;
    stravGroup.add(c1);
    const c2 = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.32, 10, 16, Math.PI * 1.5), matPipeYellow);
    c2.position.set(u - 0.1, 2.05, v);
    c2.rotation.x = Math.PI * 0.46;
    c2.rotation.z = 1.2;
    stravGroup.add(c2);
    sSphere(0.55, u - 0.5, 2.95, v - 0.4, matPipeGreen, { sx: 1.3, sy: 0.85, sz: 0.95 });
    sJetArc(u - 0.9, 2.95, v - 0.4, u - 4.2, 0.48, v - 1.0, 3.8);
  }

  // 9) LE CHAPEAU DU CLOWN (ANIMÉ — cône multicolore tournant au centre Sud)
  const stravClownSpin = new THREE.Group();
  stravClownSpin.position.set(0.6, 0.55, 6.2);
  stravAnimGroup.add(stravClownSpin);
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.65, 0.45, 14), matPipeBlue);
    base.position.y = 0.65;
    const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 1.25, 14), matPipeYellow);
    mid.position.y = 1.48;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.72, 1.35, 14), matPipeRed);
    tip.position.y = 2.75;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), matGoldArt);
    pom.position.y = 3.55;
    stravClownSpin.add(base, mid, tip, pom);
  }

  // 10) LE CŒUR ROUGE & MAGENTA (Sud-Est du bassin)
  {
    const u = 4.4;
    const v = 10.2;
    sCyl(0.24, 0.34, 1.6, 8, u, 1.05, v, matStravBlackIron);
    sSphere(0.88, u - 0.58, 2.75, v, matStravMagenta);
    sSphere(0.88, u + 0.58, 2.75, v, matStravMagenta);
    sCyl(1.18, 0.08, 1.65, 8, u, 1.85, v, matPipeRed);
    sJetArc(u, 3.45, v, u - 3.4, 0.48, v + 0.6, 4.1);
  }

  // 11) LE RENARD ORANGE (Sud-Ouest du bassin)
  {
    const u = -4.5;
    const v = 9.8;
    sCyl(0.28, 0.4, 1.0, 8, u, 0.75, v, matStravBlackIron);
    sBox(1.85, 1.15, 0.95, u, 1.85, v, matStravOrange, { ry: 0.35 });
    sSphere(0.68, u + 0.95, 2.45, v - 0.25, matStravOrange);
    sCyl(0.05, 0.22, 0.65, 6, u + 0.85, 3.1, v - 0.5, matPipeYellow);
    sCyl(0.05, 0.22, 0.65, 6, u + 1.05, 3.1, v + 0.0, matPipeYellow);
    sBox(1.35, 0.48, 0.48, u - 1.25, 2.15, v + 0.35, matGalleryWall, { rz: 0.45 });
  }

  // 12) LA GRENOUILLE VERTE & LE CRÂNE IVOIRE (extrémité Sud face à l'IRCAM !)
  {
    const u = 0.8;
    const v = 13.0;
    sCyl(0.32, 0.45, 0.85, 8, u, 0.68, v, matStravBlackIron);
    sSphere(0.95, u, 1.55, v, matPipeGreen, { sx: 1.25, sy: 0.85, sz: 1.1 });
    sSphere(0.28, u - 0.45, 2.18, v - 0.45, matPipeYellow);
    sSphere(0.28, u + 0.45, 2.18, v - 0.45, matPipeYellow);
    sJetArc(u, 1.75, v - 0.8, u - 0.6, 0.48, v - 4.4, 3.1);

    // Le Crâne (La Mort — sculpture ivoire sur tige noire Tinguely)
    const su = -3.8;
    const sv = 13.4;
    sCyl(0.18, 0.28, 1.9, 8, su, 1.2, sv, matStravBlackIron);
    sSphere(0.75, su, 2.55, sv, matGalleryWall, { sx: 0.95, sy: 1.1, sz: 1.0 });
    sBox(0.72, 0.48, 0.68, su, 1.98, sv - 0.18, matGalleryWall);
    sSphere(0.18, su - 0.26, 2.6, sv - 0.68, matStravBlackIron);
    sSphere(0.18, su + 0.26, 2.6, sv - 0.68, matStravBlackIron);
  }

  // Collider sur le vrai bassin Stravinsky (Place Igor-Stravinsky)
  registerLocalBoxCollider(STRAV_CX, STRAV_CZ, STRAV_W * 0.55, STRAV_L * 0.55);

  // Lampadaires contemporains de la Piazza Beaubourg
  for (let lz = -64; lz <= 64; lz += 25.6) {
    addCyl(0.1, 0.16, 6.2, 7, -42.5, 3.1, lz, matSteelDark, { parent: envGroup });
    addCyl(0.45, 0.45, 0.55, 8, -42.5, 6.4, lz, matLampGlow, { parent: envGroup, cast: false });
  }

  // ==========================================================================
  // 5. INTÉRIEURS VISITABLES : LE FORUM (RDC), GALERIE MNAM (4e) & TERRASSE LE GEORGES (6e)
  // ==========================================================================
  // Dalles intérieures des 6 plateaux ouverts (avec trémie centrale double-hauteur au Forum !)
  addBox(44.6, 0.32, HALF_Z * 2 - 4, 0, 0.42, 0, matForumFloor, { parent: interiorGroup, cast: false });
  // 1er étage (y = 7) : 2 mezzanines Nord & Sud laissant un immense Forum double-hauteur au centre (z ∈ [-26, +26]) !
  addBox(44.2, 0.38, 52, 0, 7.0, -54, matForumFloor, { parent: interiorGroup, cast: false });
  addBox(44.2, 0.38, 52, 0, 7.0, 54, matForumFloor, { parent: interiorGroup, cast: false });
  // Plateaux 2e (14m), 3e (21m), 4e (28m — MNAM), 5e (35m — Terrasse Le Georges)
  [14.0, 21.0, 28.0, 35.0].forEach((fy) => {
    addBox(44.2, 0.38, HALF_Z * 2 - 4, 0, fy, 0, matForumFloor, { parent: interiorGroup, cast: false });
  });

  // Plafond technique du Forum (gaines colorées bleu / vert / jaune / rouge + rampes LED suspendues !)
  addCyl(0.75, 0.75, 140, 8, -10, 12.6, 0, matPipeBlue, { parent: interiorGroup, rx: Math.PI * 0.5, cast: false });
  addCyl(0.65, 0.65, 140, 8, -4, 12.6, 0, matPipeGreen, { parent: interiorGroup, rx: Math.PI * 0.5, cast: false });
  addCyl(0.55, 0.55, 140, 8, 4, 12.6, 0, matPipeYellow, { parent: interiorGroup, rx: Math.PI * 0.5, cast: false });
  addCyl(0.65, 0.65, 140, 8, 10, 12.6, 0, matPipeRed, { parent: interiorGroup, rx: Math.PI * 0.5, cast: false });
  [-15, -7, 0, 7, 15].forEach((lx) => {
    addBox(0.35, 0.18, 56, lx, 11.75, 0, matLampGlow, { parent: interiorGroup, cast: false });
  });

  // --- AMÉNAGEMENT VIVANT DU FORUM (RDC DOUBLE HAUTEUR, z ∈ [-28, +28]) ---
  const matForumWood = new THREE.MeshStandardMaterial({ color: 0xc29b6b, roughness: 0.58, metalness: 0.04 });
  const matForumSignAccueil = createForumSignMaterial('ACCUEIL  •  BILLETTERIE', '#171b22', '#ffffff', '#f2be1a');
  const matForumSignLibrairie = createForumSignMaterial('LIBRAIRIE  •  BOUTIQUE', '#171b22', '#ffffff', '#d9262c');
  const matBanner1 = createForumBannerMaterial('#1854a8', '#f2be1a', 'KANDINSKY', 'MNAM • 4e ÉTAGE', 0);
  const matBanner2 = createForumBannerMaterial('#d9262c', '#ffffff', 'POMPIDOU', 'FORUM • EXPOSITIONS', 1);
  const matBanner3 = createForumBannerMaterial('#242933', '#e6b94c', 'BRANCUSI', 'ATELIER • SCULPTURES', 2);

  // 1) Garde-corps vitrés & mains courantes des mezzanines Nord (z=-28) et Sud (z=+28)
  [-28.0, 28.0].forEach((mz) => {
    addBox(44.2, 1.15, 0.14, 0, 7.75, mz, matChenilleGlass, { parent: interiorGroup, cast: false });
    addBox(44.2, 0.12, 0.24, 0, 8.35, mz, matSteelWhite, { parent: interiorGroup, cast: false });
    for (let px = -20; px <= 20; px += 4.0) {
      addBox(0.12, 1.25, 0.14, px, 7.75, mz, matSteelDark, { parent: interiorGroup, cast: false });
    }
  });

  // 2) Grande banque d'Accueil & Billetterie incurvée (x = +3.5, z = -7.5)
  {
    const ax = 3.5;
    const az = -7.5;
    // Comptoir circulaire blanc + plateau noir + gorge lumineuse
    addCyl(4.6, 4.8, 1.12, 24, ax, 1.12, az, matGalleryWall, { parent: interiorGroup });
    addCyl(4.85, 4.85, 0.12, 24, ax, 1.72, az, matSteelDark, { parent: interiorGroup });
    addCyl(3.3, 3.3, 1.18, 20, ax, 1.16, az, matForumFloor, { parent: interiorGroup, cast: false });
    // 4 postes / écrans d'accueil inclinés sur le comptoir
    [0, 1, 2, 3].forEach((k) => {
      const ang = (k / 4) * Math.PI * 2 + 0.55;
      addBox(0.65, 0.45, 0.08, ax + Math.cos(ang) * 3.8, 2.02, az + Math.sin(ang) * 3.8, matSteelDark, {
        parent: interiorGroup,
        ry: -ang + Math.PI * 0.5,
      });
    });
    // Halo suspendu lumineux « ACCUEIL • BILLETTERIE » au-dessus du comptoir (y = 4.9 m)
    const signBoard1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 0.22), matForumSignAccueil);
    signBoard1.position.set(ax, 4.9, az + 2.4);
    signBoard1.rotation.y = -0.35;
    signBoard1.userData.noMerge = true;
    interiorGroup.add(signBoard1);
    [-2.8, 2.8].forEach((dx) => {
      addCyl(0.04, 0.04, 7.4, 6, ax + dx * 0.9, 8.8, az + 2.4 - dx * 0.3, matSteelDark, { parent: interiorGroup, cast: false });
    });
    // Potelets de file d'attente à sangle rouge Beaubourg devant la billetterie
    const stanchionPts = [[-2.2, -1.5], [-0.2, 0.2], [1.8, 1.2], [4.2, 1.4], [6.4, 0.4]];
    for (let s = 0; s < stanchionPts.length; s++) {
      const [sx, sz] = stanchionPts[s];
      addCyl(0.06, 0.08, 1.0, 8, sx, 1.05, sz, matSteelDark, { parent: interiorGroup });
      addCyl(0.22, 0.22, 0.08, 10, sx, 0.60, sz, matSteelDark, { parent: interiorGroup, cast: false });
      if (s < stanchionPts.length - 1) {
        const [nx, nz] = stanchionPts[s + 1];
        const bLen = Math.hypot(nx - sx, nz - sz);
        addBox(0.06, 0.09, bLen, (sx + nx) * 0.5, 1.38, (sz + nz) * 0.5, matPipeRed, {
          parent: interiorGroup,
          ry: Math.atan2(nx - sx, nz - sz),
          cast: false,
        });
      }
    }
  }

  // 3) Librairie-Boutique Flammarion du Centre Pompidou (côté Est x = +12..+20, z = -18..+10)
  {
    // Tapis bois architectural délimitant la librairie
    addBox(8.8, 0.08, 27.5, 15.6, 0.60, -3.5, matForumWood, { parent: interiorGroup, cast: false });
    const bookMats = [matPipeRed, matPipeBlue, matPipeYellow, matStravMagenta, matStravTurquoise, matGalleryWall, matStravOrange];
    // 5 grandes tables-îlots de livres d'art & catalogues multicolores
    [-13.0, -7.8, -2.6, 2.6, 7.8].forEach((tz, ti) => {
      addBox(3.4, 0.88, 2.2, 14.5, 1.05, tz, matGalleryWall, { parent: interiorGroup });
      addBox(3.5, 0.08, 2.3, 14.5, 1.52, tz, matForumWood, { parent: interiorGroup });
      // Piles de livres d'art aux couvertures vives posées sur chaque table
      for (let bx = -1.2; bx <= 1.2; bx += 0.62) {
        for (let bz = -0.65; bz <= 0.65; bz += 0.65) {
          const bH = 0.14 + ((ti * 5 + Math.round((bx + 2) * 3) + Math.round((bz + 1) * 2)) % 4) * 0.07;
          const bMat = bookMats[(ti * 3 + Math.round((bx + 2) * 2) + Math.round((bz + 2) * 3)) % bookMats.length];
          addBox(0.46, bH, 0.52, 14.5 + bx, 1.56 + bH * 0.5, tz + bz, bMat, { parent: interiorGroup, cast: false });
        }
      }
    });
    // Rayonnages bibliothèques hauts le long de la baie Est (x = +19.2)
    [-12, -4, 4].forEach((sz, si) => {
      addBox(1.1, 3.6, 6.4, 19.2, 2.4, sz, matGalleryWall, { parent: interiorGroup });
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = 1.15 + shelf * 0.78;
        addBox(1.2, 0.08, 6.3, 19.1, sy, sz, matSteelDark, { parent: interiorGroup, cast: false });
        for (let k = -2.4; k <= 2.4; k += 0.8) {
          const bm = bookMats[(si * 5 + shelf * 3 + Math.round(k + 3)) % bookMats.length];
          addBox(0.42, 0.52, 0.66, 18.85, sy + 0.30, sz + k, bm, { parent: interiorGroup, cast: false });
        }
      }
    });
    // Enseigne suspendue « LIBRAIRIE • BOUTIQUE » face au Forum (-X)
    const signLib = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 6.6), matForumSignLibrairie);
    signLib.position.set(11.8, 4.6, -2.5);
    signLib.userData.noMerge = true;
    interiorGroup.add(signLib);
  }

  // 4) Espace Café & Lounge Pop (côté Nord-Ouest x = -14..-4, z = -22..-8) + bancs muséaux
  {
    const chairMats = [matPipeRed, matPipeYellow, matPipeBlue, matSteelDark];
    [[-11.5, -18.5], [-6.5, -19.5], [-11.5, -13.0], [-6.8, -13.5], [-12.5, -6.0]].forEach(([tx, tz], ti) => {
      addCyl(0.95, 0.95, 0.08, 14, tx, 1.38, tz, matGalleryWall, { parent: interiorGroup });
      addCyl(0.10, 0.14, 0.78, 8, tx, 0.96, tz, matSteelDark, { parent: interiorGroup });
      [0, 1.6, 3.2, 4.8].forEach((ang, ci) => {
        const cx = tx + Math.cos(ang) * 1.25;
        const cz = tz + Math.sin(ang) * 1.25;
        const cMat = chairMats[(ti + ci) % chairMats.length];
        addBox(0.55, 0.09, 0.55, cx, 1.05, cz, cMat, { parent: interiorGroup, ry: -ang });
        addBox(0.55, 0.52, 0.09, cx + Math.cos(ang) * 0.24, 1.32, cz + Math.sin(ang) * 0.24, cMat, { parent: interiorGroup, ry: -ang });
        addCyl(0.05, 0.05, 0.48, 6, cx, 0.79, cz, matSteelDark, { parent: interiorGroup, cast: false });
      });
    });
    // Comptoir Café sous la mezzanine Nord (z = -25.5)
    addBox(9.5, 1.15, 1.8, -8.5, 1.15, -25.5, matSteelDark, { parent: interiorGroup });
    addBox(9.6, 0.12, 1.9, -8.5, 1.76, -25.5, matForumWood, { parent: interiorGroup });
    addBox(9.2, 0.14, 0.4, -8.5, 3.6, -25.8, matLampGlow, { parent: interiorGroup, cast: false });
  }

  // 5) Œuvre d'Art Contemporain monumentale au premier plan Ouest (x = -8.2, z = +6.2) + bancs & totems !
  {
    const sx = -8.2;
    const sz = 6.2;
    addBox(4.2, 0.75, 4.2, sx, 0.95, sz, matGalleryWall, { parent: interiorGroup });
    // Sculpture polychrome contemporaine inspirée de Niki de Saint Phalle / Jean Arp / Koons
    const core = new THREE.Mesh(new THREE.TorusKnotGeometry(1.15, 0.34, 42, 10), matPipeRed);
    core.position.set(sx, 2.85, sz);
    core.castShadow = true;
    interiorGroup.add(core);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.68, 14, 12), matGoldArt);
    orb.position.set(sx + 1.1, 2.0, sz - 0.8);
    interiorGroup.add(orb);
    // Bancs blancs modernes autour de l'atrium
    addBox(1.1, 0.55, 4.8, -14.2, 0.85, 6.2, matGalleryWall, { parent: interiorGroup });
    addBox(4.6, 0.55, 1.1, -6.0, 0.85, 14.5, matGalleryWall, { parent: interiorGroup });
    // 2 Totems noirs de signalétique Beaubourg rétro-éclairés
    [[-1.8, 12.2], [7.8, 9.2]].forEach(([tx, tz], ti) => {
      addBox(0.95, 3.2, 0.28, tx, 2.18, tz, matSteelDark, { parent: interiorGroup, ry: ti === 0 ? 0.3 : -0.35 });
      addBox(0.82, 0.18, 0.32, tx, 3.45, tz, ti === 0 ? matPipeYellow : matPipeBlue, {
        parent: interiorGroup,
        ry: ti === 0 ? 0.3 : -0.35,
        cast: false,
      });
      addBox(0.74, 1.65, 0.30, tx, 2.35, tz, matLampGlow, {
        parent: interiorGroup,
        ry: ti === 0 ? 0.3 : -0.35,
        cast: false,
      });
    });
  }

  // 6) 3 Grandes Bannières d'Expositions suspendues dans la double hauteur du Forum (y = 8.4 m, z = -19.5 m)
  [
    [-11.5, matBanner1],
    [-1.0, matBanner2],
    [9.5, matBanner3],
  ].forEach(([bx, bMat]) => {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 5.6), bMat);
    banner.position.set(bx, 8.6, -19.5);
    banner.userData.noMerge = true;
    interiorGroup.add(banner);
    addBox(3.8, 0.14, 0.14, bx, 11.45, -19.5, matSteelDark, { parent: interiorGroup, cast: false });
    addBox(3.8, 0.12, 0.12, bx, 5.75, -19.5, matSteelDark, { parent: interiorGroup, cast: false });
  });

  // 7) Vrais escalators intérieurs rouges (avec marches sombres, garde-corps vitrés & mains courantes !)
  [21.5, -21.5].forEach((ez) => {
    const dir = ez > 0 ? -1 : 1;
    const rx = dir * 0.44;
    addBox(2.8, 0.95, 16.0, 9.5, 3.7, ez, matPipeRed, { parent: interiorGroup, rx });
    addBox(1.85, 0.24, 15.8, 9.5, 4.25, ez, matSteelDark, { parent: interiorGroup, rx, cast: false });
    [-1.05, 1.05].forEach((ox) => {
      addBox(0.08, 0.92, 15.8, 9.5 + ox, 4.78, ez, matChenilleGlass, { parent: interiorGroup, rx, cast: false });
      addBox(0.14, 0.12, 15.8, 9.5 + ox, 5.28, ez, matSteelDark, { parent: interiorGroup, rx, cast: false });
    });
  });

  // 8) Mobile cinétique géant inspiré d'Alexander Calder suspendu au centre de la double hauteur (ANIMÉ !)
  const forumMobileGroup = new THREE.Group();
  forumMobileGroup.position.set(-4.0, 10.6, 1.5);
  animGroup.add(forumMobileGroup);
  {
    const mStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 6), matSteelDark);
    mStem.position.y = 1.2;
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 0.08), matSteelDark);
    arm1.rotation.z = 0.06;
    const discRed = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.08, 16), matPipeRed);
    discRed.position.set(-4.0, -0.35, 0);
    discRed.rotation.x = 0.28;
    const discYellow = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 14), matPipeYellow);
    discYellow.position.set(4.0, 0.25, 0);
    discYellow.rotation.z = -0.35;
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 6.4), matSteelDark);
    arm2.position.y = -1.25;
    const discBlue = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 16), matPipeBlue);
    discBlue.position.set(0, -1.25, 3.2);
    discBlue.rotation.z = 0.3;
    const discBlack = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 14), matSteelDark);
    discBlack.position.set(0, -1.25, -3.2);
    discBlack.rotation.x = -0.25;
    forumMobileGroup.add(mStem, arm1, discRed, discYellow, arm2, discBlue, discBlack);
  }

  // Grande Galerie du Musée National d'Art Moderne — MNAM (4e étage, y = 28.2 m)
  // Cimaises blanches lumineuses + VRAIES TOILES DOMAINE PUBLIC (Kandinsky 1925 & Mondrian 1930) + Brancusi !
  {
    const gy = 28.2;
    // Cimaises d'exposition épurées (blanc muséal)
    addBox(0.55, 4.6, 18.0, 6.0, gy + 2.3, 0, matGalleryWall, { parent: interiorGroup });
    addBox(14.0, 4.6, 0.55, -2.0, gy + 2.3, -16.0, matGalleryWall, { parent: interiorGroup });
    addBox(14.0, 4.6, 0.55, -2.0, gy + 2.3, 16.0, matGalleryWall, { parent: interiorGroup });

    // 1) Wassily Kandinsky — Jaune-Rouge-Bleu (1925, MNAM Centre Pompidou — ratio 1.57:1) sur la cimaise centrale face Ouest
    const kandW = 5.5;
    const kandH = 3.5;
    addBox(0.14, kandH + 0.24, kandW + 0.24, 5.66, gy + 2.55, 0, matSteelDark, { parent: interiorGroup, cast: false });
    const kandCanvas = new THREE.Mesh(new THREE.PlaneGeometry(kandW, kandH), matKandinsky);
    kandCanvas.rotation.y = -Math.PI * 0.5;
    kandCanvas.position.set(5.57, gy + 2.55, 0);
    kandCanvas.userData.noMerge = true;
    interiorGroup.add(kandCanvas);

    // 2) Piet Mondrian — Composition II en rouge, bleu et jaune (1930 — ratio 1:1) sur la cimaise Nord face Sud
    const mondSize = 3.4;
    addBox(mondSize + 0.22, mondSize + 0.22, 0.14, -2.0, gy + 2.55, -15.66, matSteelDark, { parent: interiorGroup, cast: false });
    const mondCanvas = new THREE.Mesh(new THREE.PlaneGeometry(mondSize, mondSize), matMondrian);
    mondCanvas.position.set(-2.0, gy + 2.55, -15.57);
    mondCanvas.userData.noMerge = true;
    interiorGroup.add(mondCanvas);

    // 3) Hommage sculptural Brancusi (L'Oiseau dans l'espace en bronze poli or) sur socle blanc central
    addBox(1.8, 1.5, 1.8, -5.0, gy + 0.75, 0, matGalleryWall, { parent: interiorGroup });
    const bird = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), matGoldArt);
    bird.scale.set(0.55, 3.6, 0.55);
    bird.position.set(-5.0, gy + 3.1, 0);
    interiorGroup.add(bird);

    // Bancs de musée minimalistes en cuir sombre
    addBox(1.1, 0.55, 4.6, -1.5, gy + 0.28, 4.5, matSteelDark, { parent: interiorGroup });
    addBox(1.1, 0.55, 4.6, -1.5, gy + 0.28, -6.5, matSteelDark, { parent: interiorGroup });
  }

  // Terrasse panoramique du 6e étage (y = 35.2 m) : coques organiques aluminium « Le Georges » & belvédère Ouest
  {
    const ty = 35.2;
    [-34, 0, 34].forEach((bz) => {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(8.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), matSteelLight);
      pod.scale.set(1.2, 0.65, 1.45);
      pod.position.set(4, ty, bz);
      interiorGroup.add(pod);
    });
    // Garde-corps panoramique face à tout Paris (Tour Eiffel, Notre-Dame, Saint-Eustache)
    addBox(0.25, 1.3, 146, -22.0, ty + 0.65, 0, matChenilleGlass, { parent: interiorGroup, cast: false });
  }

  // Éclairage intérieur dynamique (3 lumières locales activées uniquement en LOD 0)
  const forumLight = new THREE.PointLight(0xfff4df, 2.8, 95, 1.3);
  forumLight.position.set(-4, 11.2, 6);
  interiorGroup.add(forumLight);
  interiorLights.push({ light: forumLight, base: 2.2, night: 3.8 });

  const forumLightN = new THREE.PointLight(0xfff1d6, 2.6, 90, 1.3);
  forumLightN.position.set(6, 10.8, -14);
  interiorGroup.add(forumLightN);
  interiorLights.push({ light: forumLightN, base: 2.0, night: 3.6 });

  const mnamLight = new THREE.PointLight(0xfff7ea, 2.0, 55, 1.5);
  mnamLight.position.set(-1.5, 32.8, 0);
  interiorGroup.add(mnamLight);
  interiorLights.push({ light: mnamLight, base: 1.6, night: 3.0 });

  // ==========================================================================
  // 6. ANIMATIONS : 3 CABINES D'ASCENSEURS VITRÉES & VRAIS VISITEURS DANS LA CHENILLE
  // ==========================================================================
  const elevatorCabs = elevatorShaftZs.map((ez, idx) => {
    const cab = new THREE.Group();
    // Plancher & plafond rouges + 4 montants + parois vitrées panoramiques transparentes (pour voir les visiteurs !)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 3.8), matPipeRed);
    floor.position.y = -1.39;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 3.8), matPipeRed);
    roof.position.y = 1.39;
    const ceilingLamp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 2.4), matLampGlow);
    ceilingLamp.position.y = 1.15;
    const glassShell = new THREE.Mesh(new THREE.BoxGeometry(3.32, 2.38, 3.72), matChenilleGlass);
    cab.add(floor, roof, ceilingLamp, glassShell);
    [[-1.56, -1.76], [1.56, -1.76], [-1.56, 1.76], [1.56, 1.76]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.55, 0.22), matPipeRed);
      post.position.set(px, 0, pz);
      cab.add(post);
    });
    cab.position.set(30.8, 4 + idx * 12, ez);
    animGroup.add(cab);
    return { cab, ez, phase: idx * 2.1, speed: 0.24 + idx * 0.05 };
  });

  // Vrais visiteurs parisiens articulés (InstancedMesh : 6 draw calls au total pour 25 personnes !)
  // 15 visiteurs montant la Chenille + 4 admirant Paris sur les paliers + 6 dans les 3 ascenseurs vitrés Est
  const visitors = [];
  // a) 15 visiteurs sur les 5 volées d'escalators de la Chenille (3 par volée, positions décalées naturelles)
  chenilleSegments.forEach((seg, sIdx) => {
    for (let k = 0; k < 3; k++) {
      visitors.push({
        kind: 'escalator',
        seg,
        offset: (sIdx * 0.19 + k * 0.333 + (k === 1 ? 0.04 : 0)) % 1,
        laneX: k === 1 ? 0.34 : -0.32 + (sIdx % 2) * 0.14,
        baseYaw: Math.PI + (k === 1 ? 0.28 : 0.45), // face à la montée (-Z), légèrement tourné vers la Piazza (-X)
        heightScale: 0.93 + ((sIdx * 3 + k) % 5) * 0.03,
        phase: (sIdx * 1.7 + k * 2.3),
        hasBag: (sIdx + k) % 3 !== 0,
      });
    }
  });
  // b) 4 visiteurs admirant la vue sur Paris depuis les paliers vitrés rouges de la Chenille
  [0, 1, 2, 4].forEach((segIdx, idx) => {
    const seg = chenilleSegments[segIdx];
    visitors.push({
      kind: 'landing',
      px: seg.cx - 1.15,
      py: seg.y1 - 0.24,
      pz: seg.z1 - 2.2 + (idx % 2 === 0 ? 0.6 : -0.5),
      baseYaw: -Math.PI * 0.5 + (idx % 2 === 0 ? 0.18 : -0.2), // regarde la Piazza & la skyline de Paris (-X)
      heightScale: 0.94 + (idx % 3) * 0.04,
      phase: idx * 1.9 + 0.5,
      hasBag: idx % 2 === 0,
    });
  });
  // c) 6 visiteurs à l'intérieur des 3 cabines d'ascenseurs panoramiques vitrés (2 par cabine, côté Rue du Renard)
  elevatorCabs.forEach((elev, eIdx) => {
    for (let k = 0; k < 2; k++) {
      visitors.push({
        kind: 'elevator',
        elev,
        offX: k === 0 ? 0.42 : -0.38,
        offZ: k === 0 ? -0.55 : 0.58,
        baseYaw: Math.PI * 0.5 + (k === 0 ? 0.25 : -0.3), // face à la vitre Est (+X) sur le Marais
        heightScale: 0.95 + ((eIdx + k) % 4) * 0.028,
        phase: eIdx * 2.4 + k * 1.3,
        hasBag: k === 0,
      });
    }
  });
  // d) 26 visiteurs & personnels animés à l'intérieur du Forum (RDC + mezzanine Nord -> 0 draw call supplémentaire !)
  const forumStandingSpecs = [
    // 3 hôtes derrière la banque Accueil & Billetterie
    [2.1, 0.58, -6.2, 0.45, false],
    [4.4, 0.58, -6.0, -0.3, false],
    [3.5, 0.58, -9.2, 2.9, false],
    // 6 visiteurs devant la billetterie & file à potelets rouges
    [1.8, 0.58, -1.8, 2.8, true],
    [3.8, 0.58, -1.4, 3.1, true],
    [0.2, 0.58, 1.2, 2.4, true],
    [2.2, 0.58, 2.1, 2.9, false],
    [4.6, 0.58, 2.3, 3.3, true],
    [-1.4, 0.58, 0.5, 2.2, true],
    // 5 visiteurs parcourant la Librairie-Boutique Flammarion (Est)
    [11.9, 0.64, -12.6, 1.5, true],
    [12.1, 0.64, -7.2, 1.4, false],
    [12.0, 0.64, -2.4, 1.6, true],
    [12.2, 0.64, 3.0, 1.5, true],
    [16.8, 0.64, -5.2, -1.5, true],
    // 4 visiteurs admirant la sculpture contemporaine & les totems au premier plan Ouest
    [-5.4, 0.58, 6.0, -1.4, true],
    [-8.6, 0.58, 9.8, 3.0, true],
    [-10.8, 0.58, 4.4, 1.1, false],
    [-2.5, 0.58, 10.6, 0.6, true],
    // 4 visiteurs accoudés au garde-corps vitré de la mezzanine Nord (y = 7.2 m)
    [-8.5, 7.2, -27.2, 0.05, true],
    [-2.0, 7.2, -27.2, -0.1, false],
    [4.5, 7.2, -27.2, 0.12, true],
    [11.5, 7.2, -27.2, -0.08, false],
  ];
  forumStandingSpecs.forEach(([px, py, pz, yaw, hasBag], idx) => {
    visitors.push({
      kind: 'landing',
      px,
      py,
      pz,
      baseYaw: yaw,
      heightScale: 0.94 + (idx % 5) * 0.025,
      phase: idx * 1.45,
      hasBag,
    });
  });
  // 4 visiteurs en promenade animée traversant le Forum (pas animés !)
  [
    [-12.0, 14.0, 6.0, 11.5, 0.055, 0.1],
    [-6.0, -4.5, -13.5, 9.0, 0.048, 0.45],
    [7.5, 16.0, -9.5, -14.0, 0.042, 0.72],
    [-14.5, -1.5, 5.5, -12.5, 0.05, 0.25],
  ].forEach(([x0, z0, x1, z1, speed, off], idx) => {
    visitors.push({
      kind: 'stroll',
      x0,
      z0,
      x1,
      z1,
      py: 0.58,
      speed,
      offset: off,
      heightScale: 0.95 + (idx % 4) * 0.03,
      phase: idx * 2.1,
      hasBag: idx % 2 === 0,
    });
  });

  const VIS_COUNT = visitors.length;
  const matVisitorInst = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.04 });

  const visHeadInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.125, 10, 8), matVisitorInst, VIS_COUNT);
  const visHairInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.136, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), matVisitorInst, VIS_COUNT);
  const visTorsoInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.155, 0.185, 0.62, 10), matVisitorInst, VIS_COUNT);
  const visLegsInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.068, 0.052, 0.86, 8), matVisitorInst, VIS_COUNT * 2);
  const visArmsInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.048, 0.042, 0.56, 7), matVisitorInst, VIS_COUNT * 2);
  const visBagInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), matVisitorInst, VIS_COUNT);

  [visHeadInst, visHairInst, visTorsoInst, visLegsInst, visArmsInst, visBagInst].forEach((im) => {
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    animGroup.add(im);
  });

  // Palette vestimentaire parisienne réaliste & variée
  const vSkinColors = [0xf2d2b6, 0xe2b690, 0xc78e66, 0x8f5d3e, 0xf7dec9];
  const vHairColors = [0x1f1a17, 0x52341e, 0x8d6840, 0xbf9f6b, 0x9e9c98, 0x3b261b];
  const vCoatColors = [0x223859, 0xc9a87c, 0x8c2432, 0x2f5440, 0xd99b26, 0x454a56, 0x7c4a73, 0xd85c3a, 0x2e6d8a, 0xe0d8cb];
  const vPantsColors = [0x232936, 0x353c4a, 0x40362e, 0x1d2026, 0x4a5568];
  const vBagColors = [0x1e2229, 0x8a4728, 0xc93b34, 0x2b5e4c, 0xd49a2a, 0x3d4f73];
  const tmpCol = new THREE.Color();

  for (let i = 0; i < VIS_COUNT; i++) {
    visHeadInst.setColorAt(i, tmpCol.setHex(vSkinColors[i % vSkinColors.length]));
    visHairInst.setColorAt(i, tmpCol.setHex(vHairColors[(i * 3 + 1) % vHairColors.length]));
    const coatHex = vCoatColors[(i * 7 + 2) % vCoatColors.length];
    visTorsoInst.setColorAt(i, tmpCol.setHex(coatHex));
    visArmsInst.setColorAt(i * 2, tmpCol.setHex(coatHex));
    visArmsInst.setColorAt(i * 2 + 1, tmpCol.setHex(coatHex));
    const pantsHex = vPantsColors[(i * 5) % vPantsColors.length];
    visLegsInst.setColorAt(i * 2, tmpCol.setHex(pantsHex));
    visLegsInst.setColorAt(i * 2 + 1, tmpCol.setHex(pantsHex));
    visBagInst.setColorAt(i, tmpCol.setHex(vBagColors[(i * 3) % vBagColors.length]));
  }
  [visHeadInst, visHairInst, visTorsoInst, visLegsInst, visArmsInst, visBagInst].forEach((im) => {
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });

  const vParentObj = new THREE.Object3D();
  const vPartObj = new THREE.Object3D();
  const vPartMat = new THREE.Matrix4();

  function setVisitorPart(inst, idx, px, py, pz, rx, ry, rz, sx, sy, sz) {
    vPartObj.position.set(px, py, pz);
    vPartObj.rotation.set(rx, ry, rz);
    vPartObj.scale.set(sx, sy, sz);
    vPartObj.updateMatrix();
    vPartMat.multiplyMatrices(vParentObj.matrix, vPartObj.matrix);
    inst.setMatrixAt(idx, vPartMat);
  }

  function updateVisitors(tNow) {
    for (let i = 0; i < VIS_COUNT; i++) {
      const v = visitors[i];
      let px = 0;
      let py = 0;
      let pz = 0;
      let yaw = v.baseYaw;

      let walkSwing = 0;
      if (v.kind === 'escalator') {
        const u = (tNow * 0.11 + v.offset) % 1;
        px = v.seg.cx + v.laneX;
        py = THREE.MathUtils.lerp(v.seg.y0, v.seg.y1, u) + 0.29;
        pz = THREE.MathUtils.lerp(v.seg.z0, v.seg.z1, u);
      } else if (v.kind === 'stroll') {
        const raw = (tNow * v.speed + v.offset) % 2;
        const fwd = raw < 1;
        const u = fwd ? raw : 2 - raw;
        px = THREE.MathUtils.lerp(v.x0, v.x1, u);
        py = v.py;
        pz = THREE.MathUtils.lerp(v.z0, v.z1, u);
        yaw = Math.atan2(fwd ? v.x1 - v.x0 : v.x0 - v.x1, fwd ? v.z1 - v.z0 : v.z0 - v.z1);
        walkSwing = Math.sin(tNow * 6.5 + v.phase) * 0.34;
      } else if (v.kind === 'landing') {
        px = v.px;
        py = v.py;
        pz = v.pz;
        yaw = v.baseYaw + Math.sin(tNow * 0.55 + v.phase) * 0.22;
      } else {
        px = v.elev.cab.position.x + v.offX;
        py = v.elev.cab.position.y - 1.18;
        pz = v.elev.cab.position.z + v.offZ;
        yaw = v.baseYaw + Math.sin(tNow * 0.45 + v.phase) * 0.18;
      }

      const headTurn = Math.sin(tNow * 0.72 + v.phase) * 0.28;
      vParentObj.position.set(px, py, pz);
      vParentObj.rotation.set(0, yaw, 0);
      vParentObj.scale.set(v.heightScale, v.heightScale, v.heightScale);
      vParentObj.updateMatrix();

      // Jambes posées naturellement (balancement doux en marche dans le Forum !)
      const stepStagger = v.kind === 'escalator' ? 0.05 : 0.015;
      setVisitorPart(visLegsInst, i * 2, 0.085, 0.43, stepStagger, walkSwing, 0, 0, 1, 1, 1);
      setVisitorPart(visLegsInst, i * 2 + 1, -0.085, 0.43, -stepStagger, -walkSwing, 0, 0, 1, 1, 1);
      // Buste / manteau parisien
      setVisitorPart(visTorsoInst, i, 0, 1.15, 0, 0, 0, 0, 1.18, 1.0, 0.72);
      // Bras (balancement opposé aux jambes en marche, ou main sur rampe dans l'escalator)
      const railPose = v.kind === 'escalator' ? -0.52 : -0.14 - walkSwing * 0.6;
      setVisitorPart(visArmsInst, i * 2, 0.225, 1.13, v.kind === 'escalator' ? 0.12 : 0.02, railPose, 0, -0.1, 1, 1, 1);
      setVisitorPart(visArmsInst, i * 2 + 1, -0.225, 1.12, 0.03, -0.16 + walkSwing * 0.6, 0, 0.1, 1, 1, 1);
      // Tête & coiffure tournant doucement vers le panorama
      setVisitorPart(visHeadInst, i, 0, 1.60, 0.02, 0, headTurn, 0, 1, 1, 1);
      setVisitorPart(visHairInst, i, 0, 1.635, -0.01, -0.22, headTurn, 0, 1, 1, 1);
      // Sac à dos muséal
      if (v.hasBag) {
        setVisitorPart(visBagInst, i, 0, 1.18, -0.17, 0.08, 0, 0, 1, 1, 1);
      } else {
        setVisitorPart(visBagInst, i, 0, -10, 0, 0, 0, 0, 0, 0, 0);
      }
    }
    visHeadInst.instanceMatrix.needsUpdate = true;
    visHairInst.instanceMatrix.needsUpdate = true;
    visTorsoInst.instanceMatrix.needsUpdate = true;
    visLegsInst.instanceMatrix.needsUpdate = true;
    visArmsInst.instanceMatrix.needsUpdate = true;
    visBagInst.instanceMatrix.needsUpdate = true;
  }
  updateVisitors(0);

  // Colliders murs extérieurs (avec grande ouverture piétonne au Forum côté Piazza -X !)
  registerLocalBoxCollider(23.5, 0, 4.5, HALF_Z);
  registerLocalBoxCollider(-23.0, -48, 2.5, 34);
  registerLocalBoxCollider(-23.0, 48, 2.5, 34);

  // Fusion statique par matériau (garde un budget GPU ultra-léger !)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(interiorGroup);
  mergeStaticGroupByMaterial(envGroup);

  function getFloorHeightAt(wx, wz) {
    const { lx, lz } = worldToPompidouLocal(wx, wz);
    if (Math.abs(lx) < 22.5 && Math.abs(lz) < HALF_Z - 2) {
      return 0.58;
    }
    return 0.06;
  }

  // ==========================================================================
  // 7. VISITE GUIDÉE AUDIO 360° & 7 POINTS D'INTÉRÊT DU CENTRE POMPIDOU
  // ==========================================================================
  const introChapter = {
    id: 'pompidou-intro-360',
    title: 'Histoire du Centre Georges-Pompidou — Tour 360°',
    era: '1971 – 1977 • Renzo Piano & Richard Rogers',
    location: 'Survol panoramique • Plateau Beaubourg, 4e arr.',
    history:
      "Inauguré en 1977 à l'initiative du président Georges Pompidou, le Centre national d'art et de culture imaginé par Renzo Piano et Richard Rogers a révolutionné l'architecture mondiale en retournant littéralement le bâtiment comme un gant : toute sa structure d'acier et ses réseaux techniques sont rejetés à l'extérieur.",
    anecdote:
      "En expulsant colonnes, escalators et gaines sur ses façades, Beaubourg libère six immenses plateaux intérieurs de 7 500 m² d'un seul tenant, sans aucun pilier porteur — abritant le premier musée d'art moderne d'Europe (MNAM) et la Bibliothèque publique d'information !",
    voiceover:
      "Bienvenue au Centre Georges-Pompidou, icône mondiale de l'architecture high-tech inaugurée en 1977 au cœur de Paris. " +
      "Conçu par Renzo Piano et Richard Rogers, ce manifeste d'acier, de verre et de couleurs primaires expose fièrement ses entrailles techniques sur la rue du Renard tout en offrant sa célèbre Chenille vitrée panoramique sur la Piazza Beaubourg. " +
      "Explorons ensemble ses sept grands points d'intérêt extérieurs et intérieurs.",
  };

  function makePoi(spec) {
    return {
      ...spec,
      markerPos: pompidouLocalToWorld(...spec.localMarker),
      cameraPos: pompidouLocalToWorld(...spec.localCam),
      target: pompidouLocalToWorld(...spec.localTarget),
      fpsPos: pompidouLocalToWorld(...spec.localFps),
    };
  }

  const pois = [
    makePoi({
      id: 'pompidou-piazza-chenille',
      index: 1,
      shortTitle: 'Piazza & La Chenille',
      title: 'La Piazza Beaubourg & La Chenille Panoramique',
      era: '1977 • Façade Ouest & Escalators suspendus',
      location: 'Façade Ouest • Place Georges-Pompidou',
      localMarker: [-28, 22, 0],
      localCam: [-112, 32, 38],
      localTarget: [-26, 20, 0],
      localFps: [-54, 1.85, 8],
      history:
        "Vaste amphithéâtre urbain en pente douce dédié aux piétons et aux artistes de rue, la Piazza Beaubourg fait face à la célèbre « Chenille » : un long tube vitré souligné de rouge qui hisse les visiteurs en zigzag jusqu'au sommet du bâtiment.",
      anecdote:
        "Renzo Piano et Richard Rogers ont volontairement laissé libre la moitié Ouest du terrain du concours afin de créer cette grande place publique, prolongement naturel de la vie culturelle du Forum.",
    }),
    makePoi({
      id: 'pompidou-gerberettes',
      index: 2,
      shortTitle: 'Exosquelette & Gerberettes',
      title: 'L’Exosquelette d’Acier Blanc & les Gerberettes',
      era: '1974 – 1976 • 15 000 tonnes d’acier (Krupp / Ove Arup)',
      location: 'Structure périphérique • 13 travées de 12,8 m',
      localMarker: [-30.5, 28, -32],
      localCam: [-64, 30, -56],
      localTarget: [-27, 25, -24],
      localFps: [-44, 1.85, -26],
      history:
        "Les 14 portiques blancs de 48 mètres de portée reposent sur 168 « gerberettes » — d'impressionnantes consoles en acier moulé de 10 tonnes chacune qui déportent les charges vers les tirants extérieurs et libèrent totalement les plateaux intérieurs.",
      anecdote:
        "Conçues avec l'ingénieur légendaire Peter Rice (Ove Arup), les gerberettes tirent leur nom de l'ingénieur allemand Heinrich Gerber et furent coulées d'un seul bloc comme des pièces de navire géantes !",
    }),
    makePoi({
      id: 'pompidou-tubes-renard',
      index: 3,
      shortTitle: 'Façade des Tuyaux (Est)',
      title: 'La Façade Technique : Le Code Couleur de la Rue du Renard',
      era: '1977 • Bleu, Vert, Jaune & Rouge',
      location: 'Façade Est • Rue du Renard',
      localMarker: [30, 26, 0],
      localCam: [108, 36, 48],
      localTarget: [28, 22, 0],
      localFps: [46, 1.85, 16],
      history:
        "Côté rue du Renard, chaque réseau technique arbore sa couleur réglementaire : le bleu pour la climatisation et l'air, le vert pour les fluides et l'eau, le jaune pour les gaines électriques et le rouge pour les circulations verticales et ascenseurs.",
      anecdote:
        "À son ouverture en 1977, cette façade qualifiée de « raffinerie de pétrole en plein Marais » fit scandale avant de devenir l'un des monuments les plus visités et admirés au monde !",
    }),
    makePoi({
      id: 'pompidou-stravinsky-brancusi',
      index: 4,
      shortTitle: 'Fontaine Stravinsky (IRCAM)',
      title: 'La Fontaine Stravinsky (Niki de Saint Phalle & Jean Tinguely)',
      era: '1983 • Place Igor-Stravinsky (face à l’IRCAM & Saint-Merri)',
      location: 'Place Igor-Stravinsky • Sud du Centre Pompidou',
      localMarker: [-26.7, 5.5, 132.7],
      localCam: [-52, 16, 152],
      localTarget: [-24, 2.5, 128],
      localFps: [-40, 1.85, 136],
      history:
        "Sur la place Igor-Stravinsky face à l'IRCAM et à l'église Saint-Merri, le grand bassin noir de 580 m² inauguré en 1983 réunit les seize automates cinétiques et sculptures polychromes signés Jean Tinguely et Niki de Saint Phalle — L'Oiseau de Feu, Les Lèvres, La Sirène, La Clef de Sol, Le Serpent et les roues mécaniques noires.",
      anecdote:
        "Chaque sculpture fait écho à une œuvre d'Igor Stravinsky (L'Oiseau de Feu, Le Sacre du Printemps, Ragtime) ; sous la place se cachent les studios acoustiques souterrains de l'IRCAM fondé par Pierre Boulez !",
    }),
    makePoi({
      id: 'pompidou-forum',
      index: 5,
      shortTitle: 'Le Forum (Intérieur RDC)',
      title: 'Le Forum : Grand Hall Industriel Ouvert sur la Ville',
      era: '1977 • Double hauteur de 14 mètres',
      location: 'Intérieur • Rez-de-chaussée du Centre',
      localMarker: [0, 7, 0],
      localCam: [-18, 6.2, 26],
      localTarget: [4, 5.2, -12],
      localFps: [-12, 1.9, 12],
      history:
        "Cœur battant du Centre Pompidou, le Forum s'ouvre sur toute la façade vitrée Ouest en une spectaculaire double hauteur de 14 mètres, laissant apparaître au plafond les immenses poutres-treillis blanches et les conduites colorées.",
      anecdote:
        "Conçu comme une rue couverte prolongée depuis la Piazza, le Forum accueille gratuitement plus de trois millions de visiteurs par an entre librairie, cinéma, expositions et billetterie.",
    }),
    makePoi({
      id: 'pompidou-mnam',
      index: 6,
      shortTitle: 'Galerie MNAM (Kandinsky / Mondrian)',
      title: 'Musée National d’Art Moderne : Kandinsky, Mondrian & Brancusi',
      era: 'XXe siècle • 1re collection d’art moderne d’Europe',
      location: 'Intérieur • 4e étage (Galerie des Collections)',
      localMarker: [2, 31, 0],
      localCam: [-12.5, 30.8, 10.5],
      localTarget: [3.5, 30.6, -3.5],
      localFps: [-10, 30.0, 6],
      history:
        "Les 4e et 5e étages abritent la plus riche collection d'art moderne et contemporain d'Europe : plus de 140 000 œuvres où dialoguent Wassily Kandinsky (Jaune-Rouge-Bleu, 1925), Piet Mondrian, Constantin Brancusi, Matisse et Picasso.",
      anecdote:
        "Grâce à l'absence totale de murs porteurs intérieurs, les cimaises blanches du MNAM sont entièrement modulables — les conservateurs peuvent réinventer l'architecture des salles à chaque accrochage !",
    }),
    makePoi({
      id: 'pompidou-terrasse',
      index: 7,
      shortTitle: 'Terrasse & Cheminées (6e)',
      title: 'La Terrasse Panoramique, Le Georges & les Cheminées de Toiture',
      era: '1977 – 2000 • Sommet à 42–51 m',
      location: '6e étage & Toiture • Vue sur tout Paris',
      localMarker: [12, 48, -12],
      localCam: [-64, 56, -86],
      localTarget: [8, 42, -8],
      localFps: [-18, 37.0, 0],
      history:
        "Au sommet de la Chenille, le 6e étage dévoile l'un des plus beaux panoramas de Paris — de Notre-Dame à la Tour Eiffel et au Sacré-Cœur — encadré par les coques en aluminium brossé du restaurant Le Georges et les célèbres cheminées courbes bleu et blanc.",
      anecdote:
        "Les huit gigantesques trompes courbes qui coiffent la toiture ne sont pas décoratives : elles aspirent et renouvellent en permanence l'air climatisé pour protéger les chefs-d'œuvre des collections nationales !",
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
      // Automates cinétiques de Jean Tinguely & Niki de Saint Phalle dans la Fontaine Stravinsky !
      tinguelyWheelGroup.rotation.z = animTime * 0.95;
      tinguelyGearGroup.rotation.z = -animTime * 1.45;
      stravClefSpin.rotation.y = animTime * 0.55;
      stravHorizontalWheel.rotation.y = -animTime * 1.1;
      stravClownSpin.rotation.y = animTime * 0.72;

      // 3 cabines d'ascenseurs panoramiques glissant verticalement côté Rue du Renard
      for (let i = 0; i < elevatorCabs.length; i++) {
        const e = elevatorCabs[i];
        const t = 0.5 + 0.5 * Math.sin(animTime * e.speed + e.phase);
        e.cab.position.y = 3.2 + t * 35.5;
      }

      // Mobile cinétique inspiré de Calder tournant doucement dans la double hauteur du Forum
      forumMobileGroup.rotation.y = animTime * 0.22;

      // 51 vrais visiteurs parisiens (Chenille, paliers, ascenseurs vitrés & Forum vivant)
      updateVisitors(animTime);
    }

    // Illumination nocturne spectaculaire de Beaubourg
    matPompidouGlass.emissiveIntensity = 0.06 + glassGlow * 0.55 + (isActiveMonument ? 0.06 : 0);
    matChenilleGlass.emissiveIntensity = 0.10 + glassGlow * 0.65;
    matPipeRed.emissiveIntensity = 0.12 + nightFactor * 0.45;
    matPipeBlue.emissiveIntensity = 0.08 + nightFactor * 0.35;
    matPipeYellow.emissiveIntensity = 0.08 + nightFactor * 0.35;
    matPipeGreen.emissiveIntensity = 0.08 + nightFactor * 0.30;
    matLampGlow.emissiveIntensity = 0.35 + nightFactor * 2.4;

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
      minX: POMPIDOU_WORLD_POS.x - 140,
      maxX: POMPIDOU_WORLD_POS.x + 110,
      minZ: POMPIDOU_WORLD_POS.z - 130,
      maxZ: POMPIDOU_WORLD_POS.z + 185,
    },
    getFloorHeightAt,
    fpsSpawnPos: pompidouLocalToWorld(-54, 1.85, 8),
    fpsSpawnTarget: pompidouLocalToWorld(-24, 18, 0),
    setLodLevel,
    update,
  };
}
