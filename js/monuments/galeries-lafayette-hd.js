import * as THREE from 'three';
import { gpsToMeters } from '../paris-data.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * GALERIES LAFAYETTE HAUSSMANN — COUPOLE NÉO-BYZANTINE 1912 (ÉCHELLE 1:1 GPS)
 * Architecte : Ferdinand Chanut • Vitraux : Jacques Grüber • Ferronnerie : Majorelle
 *   • Centre : gpsToMeters(48.8738, 2.3320) -> (-951, 0, -1156) | RotY : 0.22 rad
 *   • Îlot monumental 92 m × 68 m sur Boulevard Haussmann & Chaussée-d'Antin
 *   • Rotonde d'angle Sud-Ouest à dôme patiné & vitrines illuminées + enseignes or
 *   • Célèbre Coupole néo-byzantine en vitrail bleu cobalt & or (Ø 33 m, H 48 m)
 *   • Terrasse panoramique gratuite côté Sud (face Opéra Garnier) avec guirlandes
 *   • ~13 draw calls après fusion, 0 PointLight, illumination nocturne pilotée par update()
 * ============================================================================
 */

export const GALERIES_LAFAYETTE_POS = gpsToMeters(48.8738, 2.3320); // (-951, -1156)
export const GALERIES_LAFAYETTE_ROT_Y = 0.22;

// ----------------------------------------------------------------------------
// TEXTURES PROCÉDURALES HAUTE DÉFINITION
// ----------------------------------------------------------------------------

function createLimestoneTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e8dfd0';
  ctx.fillRect(0, 0, w, h);

  const rowH = 32;
  const colW = 64;
  for (let row = 0; row < h / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= w / colW; col++) {
      const v = ((row * 17 + col * 29) & 15) - 7;
      ctx.fillStyle = `rgb(${232 + v}, ${222 + v}, ${206 + v})`;
      ctx.fillRect(col * colW + off + 1, row * rowH + 1, colW - 2, rowH - 2);
    }
  }
  ctx.strokeStyle = 'rgba(128, 114, 92, 0.22)';
  ctx.lineWidth = 1.4;
  for (let y = 0; y <= h; y += rowH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSlateTexture() {
  if (typeof document === 'undefined') return null;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#384554';
  ctx.fillRect(0, 0, s, s);
  for (let x = 0; x < s; x += 16) {
    ctx.fillStyle = '#2b3542';
    ctx.fillRect(x, 0, 2, s);
    ctx.fillStyle = '#4a5a6d';
    ctx.fillRect(x + 2, 0, 1.5, s);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Vitrail néo-byzantin Art nouveau de la Coupole (Jacques Grüber, 1912) :
 * 10 fuseaux en bleu cobalt royal, volutes florales dorées, ambre, turquoise & rubis.
 */
function createNeoByzantineDomeTexture() {
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Dégradé vertical : sommet or solaire -> bleu cobalt royal -> turquoise & rubis à la base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#f7d56a');
  bg.addColorStop(0.16, '#e5a93c');
  bg.addColorStop(0.38, '#1a49a6');
  bg.addColorStop(0.72, '#103278');
  bg.addColorStop(0.90, '#1e6e8c');
  bg.addColorStop(1.0, '#c48f2e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 10 grands fuseaux de la coupole
  const bays = 10;
  const bayW = w / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bayW;
    const cx = x0 + bayW * 0.5;

    // Arche florale Art nouveau dorée dans chaque fuseau
    ctx.strokeStyle = '#f6ce62';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x0 + 10, h - 18);
    ctx.lineTo(x0 + 10, 160);
    ctx.quadraticCurveTo(cx, 62, x0 + bayW - 10, 160);
    ctx.lineTo(x0 + bayW - 10, h - 18);
    ctx.stroke();

    // Rosaces / médaillons polychromes (ambre, rubis, turquoise, or)
    const medYs = [155, 250, 345, 430];
    const medCols = ['#f7c948', '#d64545', '#2ec4b6', '#f4a236'];
    medYs.forEach((my, mi) => {
      const r = 24 - mi * 2;
      ctx.fillStyle = medCols[mi];
      ctx.beginPath();
      ctx.arc(cx, my, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffe58f';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Pétales floraux dorés autour du médaillon
      ctx.fillStyle = '#ffe17d';
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * (r + 7), my + Math.sin(a) * (r + 7), 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // Plombs / nervures sombres séparant les fuseaux
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(x0 - 3, 0, 6, h);
    ctx.fillStyle = '#d9ad42';
    ctx.fillRect(x0 - 1, 0, 2, h);
  }

  // Anneaux horizontaux dorés & arabesques
  [92, 205, 300, 392, 476].forEach((ry) => {
    ctx.fillStyle = '#202630';
    ctx.fillRect(0, ry - 4, w, 8);
    ctx.fillStyle = '#f1c756';
    ctx.fillRect(0, ry - 1.5, w, 3);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Enseigne architecturale bleu marine & or « GALERIES LAFAYETTE »
 */
function createSignageTexture() {
  if (typeof document === 'undefined') return null;
  const w = 1024;
  const h = 192;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#0d1d3a';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = '#ecc458';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = '#b98f2e';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(22, 22, w - 44, h - 44);

  ctx.fillStyle = '#f8d778';
  ctx.font = 'bold 74px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GALERIES LAFAYETTE', w * 0.5, h * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ----------------------------------------------------------------------------
// HELPERS GÉOMÉTRIQUES
// ----------------------------------------------------------------------------

function addBox(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, x, y, z, mat, rx = 0, ry = 0, rz = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function addCone(parent, r, h, seg, x, y, z, mat, ry = 0, cast = true) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ----------------------------------------------------------------------------
// POINT D'ENTRÉE PRINCIPAL
// ----------------------------------------------------------------------------

export function buildGaleriesLafayetteHD(scene) {
  const group = new THREE.Group();
  group.name = 'GaleriesLafayetteHDGroup';

  const root = new THREE.Group();
  root.name = 'GaleriesLafayetteRoot';
  root.position.set(GALERIES_LAFAYETTE_POS.x, 0, GALERIES_LAFAYETTE_POS.z);
  root.rotation.y = GALERIES_LAFAYETTE_ROT_Y;
  group.add(root);

  const stoneTex = createLimestoneTexture();
  const slateTex = createSlateTexture();
  const domeTex = createNeoByzantineDomeTexture();
  const signTex = createSignageTexture();

  // Palette partagée (~12 matériaux statiques + 1 InstancedMesh = ~13 draw calls total!)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      name: 'GL_Limestone',
      color: 0xe8dfd0,
      map: stoneTex,
      roughness: 0.80,
      metalness: 0.04,
      emissive: new THREE.Color(0xffd088),
      emissiveIntensity: 0.0,
    }),
    lightStone: new THREE.MeshStandardMaterial({
      name: 'GL_LightStone',
      color: 0xf4ede0,
      roughness: 0.75,
      metalness: 0.04,
      emissive: new THREE.Color(0xffdba0),
      emissiveIntensity: 0.0,
    }),
    navyCanopy: new THREE.MeshStandardMaterial({
      name: 'GL_NavyCanopy',
      color: 0x102242,
      roughness: 0.52,
      metalness: 0.28,
    }),
    slate: new THREE.MeshStandardMaterial({
      name: 'GL_SlateRoof',
      color: 0x394655,
      map: slateTex,
      roughness: 0.56,
      metalness: 0.22,
    }),
    patinaCopper: new THREE.MeshStandardMaterial({
      name: 'GL_PatinaCopper',
      color: 0x4f8976,
      roughness: 0.46,
      metalness: 0.36,
      emissive: new THREE.Color(0x5da088),
      emissiveIntensity: 0.0,
    }),
    gold: new THREE.MeshStandardMaterial({
      name: 'GL_Gold',
      color: 0xe8be54,
      roughness: 0.26,
      metalness: 0.86,
      emissive: new THREE.Color(0xffca5a),
      emissiveIntensity: 0.08,
    }),
    iron: new THREE.MeshStandardMaterial({
      name: 'GL_WroughtIron',
      color: 0x22272e,
      roughness: 0.46,
      metalness: 0.78,
    }),
    vitrineGlow: new THREE.MeshStandardMaterial({
      name: 'GL_VitrineGlow',
      color: 0xfff0d0,
      roughness: 0.20,
      metalness: 0.25,
      emissive: new THREE.Color(0xffc768),
      emissiveIntensity: 0.28,
    }),
    windowGlow: new THREE.MeshStandardMaterial({
      name: 'GL_WindowGlow',
      color: 0x28394a,
      roughness: 0.22,
      metalness: 0.45,
      emissive: new THREE.Color(0xffbe62),
      emissiveIntensity: 0.08,
    }),
    byzantineDome: new THREE.MeshStandardMaterial({
      name: 'GL_ByzantineDome',
      color: 0xffffff,
      map: domeTex,
      emissive: new THREE.Color(0xffdf94),
      emissiveMap: domeTex,
      emissiveIntensity: 0.30,
      roughness: 0.22,
      metalness: 0.24,
    }),
    signage: new THREE.MeshStandardMaterial({
      name: 'GL_Signage',
      color: 0xffffff,
      map: signTex,
      emissive: new THREE.Color(0xffe094),
      emissiveMap: signTex,
      emissiveIntensity: 0.16,
      roughness: 0.35,
      metalness: 0.20,
    }),
    terraceWood: new THREE.MeshStandardMaterial({
      name: 'GL_TerraceWood',
      color: 0xcab89d,
      roughness: 0.84,
      metalness: 0.02,
    }),
    treeLeaf: new THREE.MeshStandardMaterial({
      name: 'GL_TerraceTree',
      color: 0x567044,
      roughness: 0.86,
    }),
    stringBulb: new THREE.MeshStandardMaterial({
      name: 'GL_StringBulb',
      color: 0xfff5d8,
      roughness: 0.22,
      emissive: new THREE.Color(0xffc966),
      emissiveIntensity: 0.25,
    }),
  };

  // ==========================================================================
  // 1. ÎLOT MONUMENTAL BELLE ÉPOQUE (92 m × 68 m × 25.2 m)
  //    +Z = Boulevard Haussmann (Sud, face Opéra Garnier)
  //    -X = Rue de la Chaussée-d'Antin (Ouest)
  // ==========================================================================
  const W = 90;
  const D = 66;
  const H = 25.2;

  // Trottoir / socle dallé Haussmann
  addBox(root, W + 6, 0.28, D + 6, 0, 0.14, 0, mats.lightStone, 0, 0, 0, false);

  // Volume principal en pierre de taille lutétienne
  addBox(root, W, H, D, 0, H * 0.5, 0, mats.limestone);

  // Bandeaux horizontaux, corniches & balcons filants dorés Art nouveau (2e et 5e étages)
  [5.2, 11.4, 21.6, 25.1].forEach((by, idx) => {
    const pad = idx === 3 ? 1.4 : 0.75;
    addBox(root, W + pad, idx === 3 ? 0.95 : 0.55, D + pad, 0, by, 0, mats.lightStone);
  });
  // Garde-corps dorés Majorelle aux 2e et 5e étages
  [12.1, 22.3].forEach((gy) => {
    addBox(root, W + 1.1, 0.85, 0.22, 0, gy, D * 0.5 + 0.52, mats.gold, 0, 0, 0, false);
    addBox(root, W + 1.1, 0.85, 0.22, 0, gy, -D * 0.5 - 0.52, mats.gold, 0, 0, 0, false);
    addBox(root, 0.22, 0.85, D + 1.1, -W * 0.5 - 0.52, gy, 0, mats.gold, 0, 0, 0, false);
    addBox(root, 0.22, 0.85, D + 1.1, W * 0.5 + 0.52, gy, 0, mats.gold, 0, 0, 0, false);
  });

  // --- Vitrines lumineuses, marquises bleu marine & or, et 5 étages de baies cintrées ---
  const buildFacadeBays = (length, zPos, rotY, bayCount, hasCanopy) => {
    const fg = new THREE.Group();
    fg.rotation.y = rotY;
    const step = (length - 16) / bayCount;

    for (let i = 0; i < bayCount; i++) {
      const bx = -(length - 16) * 0.5 + (i + 0.5) * step;
      // Grande vitrine de rez-de-chaussée illuminée
      addBox(fg, step * 0.74, 4.1, 0.35, bx, 2.35, zPos + 0.14, mats.vitrineGlow, 0, 0, 0, false);
      addBox(fg, step * 0.80, 0.28, 0.45, bx, 4.45, zPos + 0.18, mats.gold, 0, 0, 0, false);

      // Pilastre pierre entre chaque travée
      addBox(fg, 1.15, 19.6, 0.58, bx - step * 0.5, 15.0, zPos + 0.22, mats.lightStone);

      // 4 niveaux de grandes baies commerciales cintrées (étages 1 à 4)
      [7.8, 13.6, 18.2, 23.2].forEach((wy, fIdx) => {
        const wh = fIdx === 3 ? 2.5 : 3.6;
        addBox(fg, step * 0.68, wh, 0.32, bx, wy, zPos + 0.12, mats.windowGlow, 0, 0, 0, false);
        addBox(fg, step * 0.72, 0.22, 0.42, bx, wy + wh * 0.5 + 0.12, zPos + 0.18, mats.lightStone, 0, 0, 0, false);
      });
    }

    if (hasCanopy) {
      // Marquise bleu marine & bordure dorée au-dessus des vitrines
      addBox(fg, length - 14, 0.42, 3.2, 0, 4.85, zPos + 1.55, mats.navyCanopy);
      addBox(fg, length - 13.6, 0.18, 3.35, 0, 5.06, zPos + 1.55, mats.gold, 0, 0, 0, false);
      // Enseigne monumentale « GALERIES LAFAYETTE »
      addBox(fg, 19.5, 2.6, 0.45, 0, 6.45, zPos + 0.42, mats.navyCanopy);
      const signFace = new THREE.Mesh(new THREE.PlaneGeometry(18.8, 2.35), mats.signage);
      signFace.position.set(0, 6.45, zPos + 0.68);
      fg.add(signFace);
    }

    root.add(fg);
  };

  buildFacadeBays(W, D * 0.5, 0, 10, true);              // Sud (+Z, Boulevard Haussmann)
  buildFacadeBays(W, D * 0.5, Math.PI, 10, false);       // Nord (-Z, Rue de Provence)
  buildFacadeBays(D, W * 0.5, -Math.PI * 0.5, 7, true);  // Ouest (-X, Chaussée-d'Antin)
  buildFacadeBays(D, W * 0.5, Math.PI * 0.5, 7, false);  // Est (+X, Rue de Mogador)

  // --- Combles mansardés ardoise périphériques + lucarnes + crêtes dorées ---
  const roofY = H + 2.4;
  // Ailes Nord, Ouest & Est en mansarde haute (laissant la terrasse panoramique ouverte au Sud!)
  addBox(root, W - 4, 4.8, 12.5, 0, roofY, -D * 0.5 + 6.8, mats.slate);
  addBox(root, 12.5, 4.8, D - 10, -W * 0.5 + 6.8, roofY, 0, mats.slate);
  addBox(root, 12.5, 4.8, D - 10, W * 0.5 - 6.8, roofY, 0, mats.slate);
  // Crêtes dorées faîtières
  addBox(root, W - 6, 0.42, 0.35, 0, roofY + 2.55, -D * 0.5 + 6.8, mats.gold);
  addBox(root, 0.35, 0.42, D - 12, -W * 0.5 + 6.8, roofY + 2.55, 0, mats.gold);
  addBox(root, 0.35, 0.42, D - 12, W * 0.5 - 6.8, roofY + 2.55, 0, mats.gold);

  // ==========================================================================
  // 2. ROTONDE D'ANGLE SUD-OUEST EMBLÉMATIQUE (Haussmann / Chaussée-d'Antin)
  // ==========================================================================
  {
    const rx = -W * 0.5 + 1.5;
    const rz = D * 0.5 - 1.5;
    const rotG = new THREE.Group();
    rotG.position.set(rx, 0, rz);

    // Fût cylindrique pierre calcaire + soubassement vitré + corniches & balcons dorés
    addCyl(rotG, 9.2, 9.5, H + 0.8, 20, 0, (H + 0.8) * 0.5, 0, mats.limestone);
    addCyl(rotG, 9.6, 9.6, 4.4, 20, 0, 2.3, 0, mats.vitrineGlow, 0, 0, 0, false);
    addCyl(rotG, 10.6, 10.6, 0.48, 20, 0, 4.85, 0, mats.navyCanopy);
    addCyl(rotG, 10.75, 10.75, 0.18, 20, 0, 5.10, 0, mats.gold);
    [11.4, 21.6, 25.4].forEach((cy) => {
      addCyl(rotG, 9.8, 9.6, 0.65, 20, 0, cy, 0, mats.lightStone);
    });
    [12.2, 22.4].forEach((gy) => {
      addCyl(rotG, 9.95, 9.95, 0.72, 20, 0, gy, 0, mats.gold, 0, 0, 0, false);
    });

    // Enseigne d'angle « GALERIES LAFAYETTE » face Sud-Ouest (angle caméra par défaut!)
    const cornerSignG = new THREE.Group();
    cornerSignG.rotation.y = -Math.PI * 0.25;
    addBox(cornerSignG, 11.4, 2.2, 0.4, 0, 6.45, 9.65, mats.navyCanopy);
    const cSignFace = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 1.95), mats.signage);
    cSignFace.position.set(0, 6.45, 9.88);
    cornerSignG.add(cSignFace);
    rotG.add(cornerSignG);

    // Tourelle d'angle à dôme patiné vert-de-gris, côtes dorées & épi (38 m)
    const tDome = new THREE.Mesh(
      new THREE.SphereGeometry(9.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
      mats.patinaCopper
    );
    tDome.scale.set(1, 1.25, 1);
    tDome.position.y = 25.8;
    tDome.castShadow = true;
    tDome.receiveShadow = true;
    rotG.add(tDome);
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(9.35, 0.22, 6, 20, Math.PI), mats.gold);
      rib.scale.set(1, 1.25, 1);
      rib.position.y = 25.8;
      rib.rotation.y = (r / 4) * Math.PI;
      rotG.add(rib);
    }
    addCyl(rotG, 0.9, 1.4, 2.8, 8, 0, 38.0, 0, mats.gold);
    addCone(rotG, 0.95, 2.8, 8, 0, 40.6, 0, mats.gold);

    root.add(rotG);
  }

  // 3 autres pavillons d'angle coiffés de dômes ardoise-or plus discrets (SE, NW, NE)
  [[W * 0.5 - 2, D * 0.5 - 2], [-W * 0.5 + 2, -D * 0.5 + 2], [W * 0.5 - 2, -D * 0.5 + 2]].forEach(([cx, cz]) => {
    addCyl(root, 6.8, 7.0, H + 0.6, 16, cx, (H + 0.6) * 0.5, cz, mats.limestone);
    addCone(root, 7.2, 7.6, 16, cx, H + 4.4, cz, mats.slate);
    addCyl(root, 0.14, 0.35, 2.8, 8, cx, H + 9.2, cz, mats.gold);
  });

  // ==========================================================================
  // 3. LA CÉLÈBRE COUPOLE NÉO-BYZANTINE EN VITRAIL (Ø 33 m, H 48 m)
  // ==========================================================================
  const domeZ = -4.0;
  // Socle & tambour octogonal Art nouveau en pierre & ferronnerie (y = 25.2 .. 31.4 m)
  addCyl(root, 16.9, 17.5, 6.2, 8, 0, 28.3, domeZ, mats.lightStone, 0, Math.PI / 8, 0);
  addCyl(root, 17.6, 17.2, 0.95, 8, 0, 31.4, domeZ, mats.gold, 0, Math.PI / 8, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const wg = new THREE.Group();
    wg.position.set(0, 28.4, domeZ);
    wg.rotation.y = a;
    addBox(wg, 7.4, 3.8, 0.45, 0, 0, -16.1, mats.windowGlow, 0, 0, 0, false);
    addBox(wg, 7.8, 0.32, 0.55, 0, 2.0, -16.15, mats.gold, 0, 0, 0, false);
    root.add(wg);
  }

  // Coupole monumentale en vitrail néo-byzantin bleu cobalt & or (Ø 33 m)
  const cupola = new THREE.Mesh(
    new THREE.SphereGeometry(16.4, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.50),
    mats.byzantineDome
  );
  cupola.scale.set(1, 0.72, 1);
  cupola.position.set(0, 31.3, domeZ);
  cupola.castShadow = true;
  cupola.receiveShadow = true;
  root.add(cupola);

  // 10 grandes nervures métalliques & dorées (ferronnerie Art nouveau)
  for (let r = 0; r < 5; r++) {
    const ribIron = new THREE.Mesh(new THREE.TorusGeometry(16.52, 0.30, 6, 28, Math.PI), mats.iron);
    ribIron.scale.set(1, 0.72, 1);
    ribIron.position.set(0, 31.3, domeZ);
    ribIron.rotation.y = (r / 5) * Math.PI;
    root.add(ribIron);

    const ribGold = new THREE.Mesh(new THREE.TorusGeometry(16.65, 0.12, 6, 28, Math.PI), mats.gold);
    ribGold.scale.set(1, 0.72, 1);
    ribGold.position.set(0, 31.3, domeZ);
    ribGold.rotation.y = (r / 5) * Math.PI;
    root.add(ribGold);
  }

  // Lanternon sommital doré & flèche (48,2 m)
  addCyl(root, 2.8, 3.5, 1.3, 10, 0, 43.2, domeZ, mats.gold);
  addCyl(root, 1.85, 1.85, 2.6, 10, 0, 45.0, domeZ, mats.vitrineGlow, 0, 0, 0, false);
  addCone(root, 2.4, 2.8, 10, 0, 47.4, domeZ, mats.gold);
  addCyl(root, 0.12, 0.30, 2.4, 8, 0, 49.6, domeZ, mats.gold);

  // ==========================================================================
  // 4. TERRASSE PANORAMIQUE GRATUITE CÔTÉ SUD (face Opéra Garnier & Tour Eiffel)
  // ==========================================================================
  const deckY = H + 0.35;
  const deckZ = D * 0.5 - 7.5;
  addBox(root, 58, 0.45, 12.2, 2, deckY, deckZ, mats.terraceWood, 0, 0, 0, false);
  // Garde-corps panoramique vitré + main courante dorée au bord Sud
  addBox(root, 58, 1.25, 0.16, 2, deckY + 0.85, deckZ + 5.8, mats.windowGlow, 0, 0, 0, false);
  addBox(root, 58.2, 0.14, 0.24, 2, deckY + 1.50, deckZ + 5.8, mats.gold, 0, 0, 0, false);

  // Jardinières & arbustes ornementaux sur la terrasse
  [-22, -11, 0, 11, 22].forEach((tx, idx) => {
    addBox(root, 2.6, 0.9, 1.6, tx + 2, deckY + 0.65, deckZ - 3.6, mats.lightStone);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35 + (idx % 2) * 0.25, 1), mats.treeLeaf);
    bush.position.set(tx + 2, deckY + 2.0, deckZ - 3.6);
    root.add(bush);
  });

  // Guirlande lumineuse de la terrasse panoramique (1 InstancedMesh = 1 Draw Call!)
  const bulbCoords = [];
  const postXs = [-24, -12, 0, 12, 24, 30];
  postXs.forEach((px) => {
    addCyl(root, 0.05, 0.06, 2.9, 6, px, deckY + 1.65, deckZ + 4.8, mats.iron, 0, 0, 0, false);
  });
  root.updateMatrixWorld(true);
  const tmpPt = new THREE.Vector3();
  for (let s = 0; s < postXs.length - 1; s++) {
    const x0 = postXs[s];
    const x1 = postXs[s + 1];
    for (let b = 0; b < 5; b++) {
      const u = (b + 0.5) / 5;
      const lx = x0 + (x1 - x0) * u;
      const ly = deckY + 2.95 - Math.sin(u * Math.PI) * 0.38;
      tmpPt.set(lx, ly, deckZ + 4.8).applyMatrix4(root.matrixWorld);
      bulbCoords.push(tmpPt.clone());
    }
  }

  // Fusion géométrique statique par matériau (~12 draw calls!)
  mergeStaticGroupByMaterial(group);

  // Ajout des ampoules de guirlande de terrasse en 1 InstancedMesh
  const stringMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 7, 6), mats.stringBulb, bulbCoords.length);
  stringMesh.castShadow = false;
  stringMesh.receiveShadow = false;
  const dummy = new THREE.Object3D();
  bulbCoords.forEach((pt, i) => {
    dummy.position.copy(pt);
    dummy.updateMatrix();
    stringMesh.setMatrixAt(i, dummy.matrix);
  });
  stringMesh.instanceMatrix.needsUpdate = true;
  group.add(stringMesh);

  if (scene) {
    scene.add(group);
  }

  function update(dt = 0, nightFactor = 0) {
    void dt;
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);

    // Coupole néo-byzantine rayonnante, vitrines Haussmann dorées & guirlandes de terrasse
    mats.byzantineDome.emissiveIntensity = 0.28 + nf * 1.18;
    mats.vitrineGlow.emissiveIntensity = 0.26 + nf * 1.42;
    mats.windowGlow.emissiveIntensity = 0.08 + nf * 1.05;
    mats.signage.emissiveIntensity = 0.16 + nf * 0.95;
    mats.gold.emissiveIntensity = 0.08 + nf * 0.42;
    mats.limestone.emissiveIntensity = nf * 0.14;
    mats.lightStone.emissiveIntensity = nf * 0.20;
    mats.patinaCopper.emissiveIntensity = nf * 0.12;
    mats.stringBulb.emissiveIntensity = 0.22 + nf * 2.15;
  }

  return { group, update };
}
