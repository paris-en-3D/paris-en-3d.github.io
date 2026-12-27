import * as THREE from 'three';
import { getParisElevation } from '../paris-data.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * LE MOULIN ROUGE — FIDÈLE À LA PLACE BLANCHE (82 BD DE CLICHY, 1889)
 * ----------------------------------------------------------------------------
 * Calé 1:1 sur l'emprise GPS/OSM réelle :
 *   Centre monde : (-930.0, getParisElevation, -2300.5)
 *   Orientation  : -0.3419 rad (parallèle au Boulevard de Clichy, face Sud +Z)
 *
 * Architecture fidèle à la photo réelle de Place Blanche (~12 draw calls, 0 PointLight) :
 *  1. Halle de cabaret BASSE en rouge cramoisi (y = 0..10,0 m, toit zinc 10,8 m) :
 *     fresque murale Belle Époque 1024×384 (Toulouse-Lautrec / French Cancan /
 *     LA MACHINE à gauche / vitrines & portes cabaret), corniche-auvent à ampoules
 *     et trottoir net (z <= 12,0 m, zéro débordement sur la chaussée).
 *  2. Rotonde d'angle semi-circulaire droite (x = +14,2, z = +7,4) : bandeau courbe
 *     lumineux « MOULIN ROUGE » + kiosque-belvédère octogonal rouge & blanc sur le toit.
 *  3. Lettres néon à ciel ouvert « MOULIN ROUGE » (y = 10,2..13,0 m, alpha transparent)
 *     posées sur fines tiges de fer au bord du toit bas, devant le moulin.
 *  4. Haute tour-moulin rouge autonome (y = 10,6 -> 31,8 m) posée SUR le toit bas :
 *     texture 512×512 brique cramoisie à 2 rangées de fenêtres cintrées lumineuses
 *     + coiffe galbée hollandaise bordeaux sombre (LatheGeometry, #4a0b12).
 *  5. Grandes ailes ajourées haut-perchées (rotorY = 24,4 m, rayon = 9,2 m, point bas
 *     = 15,2 m -> +5,0 m au-dessus du toit & +2,2 m au-dessus des lettres néon !)
 *     garnies de 112 ampoules rubis tournantes (InstancedMesh, 0,35 rad/s).
 * ============================================================================
 */

export const MOULIN_ROUGE_WORLD_POS = new THREE.Vector3(-930.0, 0, -2300.5);
export const MOULIN_ROUGE_ROT_Y = -Math.atan2(21.0, 59.0); // -0.3419 rad

/** Texture 1024×384 de la façade théâtrale basse (LA MACHINE à gauche, fresques Cancan, vitrines & portes) */
function createCabaretFacadeTextures() {
  const w = 1024;
  const h = 384;
  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const dCtx = diffC.getContext('2d');

  const emisC = document.createElement('canvas');
  emisC.width = w;
  emisC.height = h;
  const eCtx = emisC.getContext('2d');

  // Fond théâtral cramoisi profond & soubassement noir-bordeaux
  const grad = dCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#7c0f1a');
  grad.addColorStop(0.55, '#590a12');
  grad.addColorStop(1.0, '#2a060a');
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#060001';
  eCtx.fillRect(0, 0, w, h);

  // Panneaux architecturaux verticaux & filets dorés Belle Époque
  const bays = [
    { x: 18, w: 235, kind: 'machine' },
    { x: 268, w: 210, kind: 'mural' },
    { x: 492, w: 245, kind: 'entrance' },
    { x: 752, w: 254, kind: 'mural' },
  ];

  for (const b of bays) {
    // Cadre doré supérieur de chaque travée
    dCtx.strokeStyle = '#d4a64a';
    dCtx.lineWidth = 4;
    dCtx.strokeRect(b.x, 22, b.w, h - 38);

    if (b.kind === 'machine') {
      // Travée gauche « LA MACHINE » (club historique attenant au Moulin Rouge)
      dCtx.fillStyle = '#1d0d12';
      dCtx.fillRect(b.x + 8, 30, b.w - 16, h - 54);
      // Bandeau LA MACHINE lumineux
      dCtx.fillStyle = '#18141c';
      dCtx.fillRect(b.x + 14, 42, b.w - 28, 54);
      dCtx.font = '700 28px Georgia, serif';
      dCtx.fillStyle = '#f5d07a';
      dCtx.textAlign = 'center';
      dCtx.textBaseline = 'middle';
      dCtx.fillText('LA MACHINE', b.x + b.w * 0.5, 70);

      eCtx.font = '700 28px Georgia, serif';
      eCtx.fillStyle = '#ffbe4f';
      eCtx.textAlign = 'center';
      eCtx.textBaseline = 'middle';
      eCtx.fillText('LA MACHINE', b.x + b.w * 0.5, 70);

      // Portes vitrées & affiches concert
      for (let k = 0; k < 2; k++) {
        const vx = b.x + 26 + k * 100;
        dCtx.fillStyle = '#331218';
        dCtx.fillRect(vx, 128, 82, 220);
        dCtx.fillStyle = '#d89b48';
        dCtx.fillRect(vx + 8, 140, 66, 108);
        eCtx.fillStyle = '#d98838';
        eCtx.fillRect(vx + 8, 140, 66, 108);
      }
    } else if (b.kind === 'entrance') {
      // Grande entrée vitrée laiton & velours rouge
      dCtx.fillStyle = '#24080d';
      dCtx.fillRect(b.x + 8, 30, b.w - 16, h - 54);
      // 3 arches dorées vitrées du foyer
      for (let k = 0; k < 3; k++) {
        const ax = b.x + 20 + k * 72;
        dCtx.fillStyle = '#f7d58b';
        dCtx.fillRect(ax, 118, 60, 232);
        dCtx.strokeStyle = '#c8963c';
        dCtx.lineWidth = 4;
        dCtx.strokeRect(ax, 118, 60, 232);

        eCtx.fillStyle = '#ffc966';
        eCtx.fillRect(ax + 4, 122, 52, 224);
      }
      // Fronton d'entrée doré
      dCtx.fillStyle = '#8e1220';
      dCtx.fillRect(b.x + 16, 40, b.w - 32, 62);
      dCtx.font = '700 22px Georgia, serif';
      dCtx.fillStyle = '#ffe39a';
      dCtx.textAlign = 'center';
      dCtx.fillText('CABARET • 1889', b.x + b.w * 0.5, 72);
      eCtx.font = '700 22px Georgia, serif';
      eCtx.fillStyle = '#ffd270';
      eCtx.textAlign = 'center';
      eCtx.fillText('CABARET • 1889', b.x + b.w * 0.5, 72);
    } else {
      // Fresques Belle Époque Toulouse-Lautrec / silhouettes French Cancan rouge & or + vitrines
      dCtx.fillStyle = '#400810';
      dCtx.fillRect(b.x + 8, 30, b.w - 16, 175);
      // Silhouettes stylisées de danseuses de Cancan (jupons rouges & or)
      for (let d = 0; d < 2; d++) {
        const cx = b.x + b.w * (0.32 + d * 0.36);
        const cy = 128;
        dCtx.fillStyle = '#d92232';
        dCtx.beginPath();
        dCtx.moveTo(cx, cy - 36);
        dCtx.lineTo(cx - 34, cy + 48);
        dCtx.lineTo(cx + 34, cy + 48);
        dCtx.closePath();
        dCtx.fill();
        dCtx.strokeStyle = '#f5ca64';
        dCtx.lineWidth = 2.5;
        dCtx.stroke();
        // Tête & chapeau plume
        dCtx.fillStyle = '#f5d490';
        dCtx.beginPath();
        dCtx.arc(cx, cy - 48, 11, 0, Math.PI * 2);
        dCtx.fill();
      }
      // 2 vitrines d'affiches rétro-éclairées en partie basse
      for (let k = 0; k < 2; k++) {
        const vx = b.x + 20 + k * (b.w * 0.46);
        dCtx.fillStyle = '#f4d998';
        dCtx.fillRect(vx, 222, b.w * 0.38, 128);
        dCtx.strokeStyle = '#d4a64a';
        dCtx.lineWidth = 3;
        dCtx.strokeRect(vx, 222, b.w * 0.38, 128);

        eCtx.fillStyle = '#ffbe58';
        eCtx.fillRect(vx + 3, 225, b.w * 0.38 - 6, 122);
      }
    }
  }

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Texture transparente 1024×256 des lettres néon à ciel ouvert « MOULIN ROUGE » */
function createOpenAirNeonLettersTextures() {
  const w = 1024;
  const h = 256;
  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const dCtx = diffC.getContext('2d');

  const emisC = document.createElement('canvas');
  emisC.width = w;
  emisC.height = h;
  const eCtx = emisC.getContext('2d');

  // Fond 100 % transparent (lettres néon découpées devant le ciel & le moulin !)
  dCtx.clearRect(0, 0, w, h);
  eCtx.clearRect(0, 0, w, h);

  const drawLetters = (ctx, fillCol, strokeCol, glowBlur) => {
    ctx.save();
    ctx.font = '900 118px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (glowBlur > 0) {
      ctx.shadowColor = '#ff1c2b';
      ctx.shadowBlur = glowBlur;
    }
    ctx.lineWidth = 8;
    ctx.strokeStyle = strokeCol;
    ctx.strokeText('MOULIN ROUGE', w * 0.5, h * 0.56);
    ctx.fillStyle = fillCol;
    ctx.fillText('MOULIN ROUGE', w * 0.5, h * 0.56);
    ctx.restore();
  };
  drawLetters(dCtx, '#e81e2c', '#ffd46b', 8);
  drawLetters(eCtx, '#ff2638', '#ffc44c', 18);

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Bandeau courbe rouge rubis « MOULIN ROUGE » pour la rotonde d'angle droite */
function createRotundaFasciaTextures() {
  const w = 1024;
  const h = 128;
  const diffC = document.createElement('canvas');
  diffC.width = w;
  diffC.height = h;
  const dCtx = diffC.getContext('2d');

  const emisC = document.createElement('canvas');
  emisC.width = w;
  emisC.height = h;
  const eCtx = emisC.getContext('2d');

  dCtx.fillStyle = '#52070e';
  dCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#120103';
  eCtx.fillRect(0, 0, w, h);

  dCtx.strokeStyle = '#ffd56e';
  dCtx.lineWidth = 6;
  dCtx.strokeRect(4, 6, w - 8, h - 12);
  eCtx.strokeStyle = '#ffb844';
  eCtx.lineWidth = 5;
  eCtx.strokeRect(4, 6, w - 8, h - 12);

  const drawText = (ctx, col) => {
    ctx.font = '900 56px Georgia, serif';
    ctx.fillStyle = col;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MOULIN ROUGE   •   MOULIN ROUGE', w * 0.5, h * 0.52);
  };
  drawText(dCtx, '#ff2e3c');
  drawText(eCtx, '#ff3242');

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
}

/** Texture 512×512 brique cramoisie patinée + 2 rangées de fenêtres cintrées pour la tour du moulin */
function createWindmillTowerTextures() {
  const size = 512;
  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d');

  const emisC = document.createElement('canvas');
  emisC.width = size;
  emisC.height = size;
  const eCtx = emisC.getContext('2d');

  // Enduit & briques cramoisies authentiques (patine subtile)
  const g = dCtx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, '#961522');
  g.addColorStop(0.5, '#ad1a28');
  g.addColorStop(1.0, '#82111c');
  dCtx.fillStyle = g;
  dCtx.fillRect(0, 0, size, size);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, size, size);

  // Assises fines de brique / enduit
  dCtx.fillStyle = 'rgba(40, 4, 8, 0.16)';
  for (let y = 0; y < size; y += 16) {
    dCtx.fillRect(0, y, size, 1.5);
  }
  // Bandeaux horizontaux moulurés sombres
  dCtx.fillStyle = '#5c0c14';
  dCtx.fillRect(0, 240, size, 10);
  dCtx.fillRect(0, 12, size, 12);
  dCtx.fillRect(0, size - 18, size, 18);

  // 2 niveaux authentiques de fenêtres cintrées sombres (6 par niveau autour du tambour)
  const tiers = [
    { y: 105, w: 30, h: 66 },
    { y: 315, w: 34, h: 78 },
  ];
  for (const tier of tiers) {
    for (let i = 0; i < 6; i++) {
      const cx = (i + 0.5) * (size / 6);
      const halfW = tier.w * 0.5;
      const drawArchWindow = (ctx, fillCol, inset = 0) => {
        const hw = halfW - inset;
        const topY = tier.y + inset;
        const botY = tier.y + tier.h - inset;
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        ctx.arc(cx, topY + hw, hw, Math.PI, 0, false);
        ctx.lineTo(cx + hw, botY);
        ctx.lineTo(cx - hw, botY);
        ctx.closePath();
        ctx.fill();
      };
      // Encadrement pierre/brique sombre
      drawArchWindow(dCtx, '#3c070c', -4);
      // Vitre sombre le jour
      drawArchWindow(dCtx, '#1c1820', 0);
      // Lueur ambrée chaleureuse la nuit
      drawArchWindow(eCtx, '#ffb852', 3);
      // Petits-bois fins
      dCtx.fillStyle = '#4e0a12';
      dCtx.fillRect(cx - 1.5, tier.y, 3, tier.h);
      dCtx.fillRect(cx - halfW, tier.y + tier.h * 0.52, tier.w, 2.5);
    }
  }

  const map = new THREE.CanvasTexture(diffC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissiveMap = new THREE.CanvasTexture(emisC);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  return { map, emissiveMap };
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

/**
 * Construit le Moulin Rouge haute fidélité (Place Blanche / 82 Bd de Clichy).
 *
 * @param {THREE.Scene} [scene]
 * @returns {{ group: THREE.Group, update: (dt: number, nightFactor?: number) => void }}
 */
export function buildMoulinRougeHD(scene) {
  const baseY = getParisElevation(MOULIN_ROUGE_WORLD_POS.x, MOULIN_ROUGE_WORLD_POS.z);

  const group = new THREE.Group();
  group.name = 'MoulinRouge_HD';
  group.position.set(MOULIN_ROUGE_WORLD_POS.x, baseY, MOULIN_ROUGE_WORLD_POS.z);
  group.rotation.y = MOULIN_ROUGE_ROT_Y;

  // Textures procédurales HD
  const { map: facadeMap, emissiveMap: facadeEmis } = createCabaretFacadeTextures();
  const { map: neonMap, emissiveMap: neonEmis } = createOpenAirNeonLettersTextures();
  const { map: rotundaMap, emissiveMap: rotundaEmis } = createRotundaFasciaTextures();
  const { map: towerMap, emissiveMap: towerEmis } = createWindmillTowerTextures();

  const mats = {
    crimsonBody: new THREE.MeshStandardMaterial({
      name: 'MRCrimsonBody',
      color: 0x8f111c,
      emissive: new THREE.Color(0x4a060c),
      emissiveIntensity: 0.06,
      roughness: 0.56,
      metalness: 0.12,
    }),
    crimsonSails: new THREE.MeshStandardMaterial({
      name: 'MRCrimsonSails',
      color: 0x7c101a, // Rouge bordeaux soutenu fidèle aux ailes réelles
      emissive: new THREE.Color(0x52070e),
      emissiveIntensity: 0.10,
      roughness: 0.48,
      metalness: 0.22,
    }),
    darkCap: new THREE.MeshStandardMaterial({
      name: 'MRDarkBurgundyCap',
      color: 0x4a0b12, // Coiffe hollandaise bordeaux-ardoise sombre
      roughness: 0.58,
      metalness: 0.20,
    }),
    zincRoof: new THREE.MeshStandardMaterial({
      name: 'MRZincRoof',
      color: 0x3b434c,
      roughness: 0.62,
      metalness: 0.28,
    }),
    whiteTrim: new THREE.MeshStandardMaterial({
      name: 'MRWhiteTrim',
      color: 0xf0e9dc, // Colonnettes blanches du kiosque d'angle & trottoir
      roughness: 0.78,
      metalness: 0.04,
    }),
    ironDark: new THREE.MeshStandardMaterial({
      name: 'MRIronDark',
      color: 0x1d2328,
      roughness: 0.50,
      metalness: 0.48,
    }),
    goldDark: new THREE.MeshStandardMaterial({
      name: 'MRGoldDark',
      color: 0xd4a644,
      emissive: new THREE.Color(0xb87e20),
      emissiveIntensity: 0.05,
      roughness: 0.32,
      metalness: 0.72,
    }),
    cabaretGlow: new THREE.MeshStandardMaterial({
      name: 'MRCabaretGlow',
      color: 0xfff0cc,
      emissive: new THREE.Color(0xffb44c),
      emissiveIntensity: 0.30,
      roughness: 0.24,
      metalness: 0.08,
    }),
    facadeMural: new THREE.MeshStandardMaterial({
      name: 'MRFacadeMural',
      map: facadeMap,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: facadeEmis,
      emissiveIntensity: 0.35,
      roughness: 0.52,
      metalness: 0.10,
    }),
    rotundaFascia: new THREE.MeshStandardMaterial({
      name: 'MRRotundaFascia',
      map: rotundaMap,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: rotundaEmis,
      emissiveIntensity: 0.55,
      roughness: 0.30,
      metalness: 0.14,
    }),
    towerBrick: new THREE.MeshStandardMaterial({
      name: 'MRTowerBrick',
      map: towerMap,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: towerEmis,
      emissiveIntensity: 0.32,
      roughness: 0.68,
      metalness: 0.08,
    }),
  };

  const matOpenNeon = new THREE.MeshStandardMaterial({
    name: 'MROpenAirNeonLetters',
    map: neonMap,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: neonEmis,
    emissiveIntensity: 0.65,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
    roughness: 0.20,
    metalness: 0.10,
  });

  const staticGroup = new THREE.Group();
  staticGroup.name = 'MoulinRougeStaticMerged';

  // ---- 1. HALLE DE CABARET BASSE CRAMOISIE (y = 0..10,0 m, toit zinc 10,8 m — ZÉRO immeuble 4 étages !) ----
  // Socle de fondation ancré -3,5 m dans la pente de Montmartre + trottoir net (z <= 12,0 m, zéro chevauchement chaussée)
  addBox(staticGroup, 39.0, 3.6, 25.0, -1.5, -1.7, -2.5, mats.zincRoof);
  addBox(staticGroup, 39.5, 0.26, 3.0, -1.0, 0.13, 10.5, mats.whiteTrim);

  // Volume principal bas du cabaret (x ∈ [-19, +10] -> w = 29 m, centre x = -4,5 ; z ∈ [-14.0, +9.2] -> d = 23,2 m)
  addBox(staticGroup, 29.0, 10.0, 23.2, -4.5, 5.0, -2.4, mats.crimsonBody);
  // Toiture plate / zinc basse (y = 10,0..10,8 m) sur laquelle la tour du moulin s'élève librement
  addBox(staticGroup, 29.4, 0.80, 23.6, -4.5, 10.4, -2.4, mats.zincRoof);

  // Façade murale Belle Époque 1024×384 côté Place Blanche (z = +9,26 m)
  const muralFace = new THREE.Mesh(new THREE.PlaneGeometry(28.6, 8.6), mats.facadeMural);
  muralFace.position.set(-4.5, 4.4, 9.26);
  muralFace.castShadow = false;
  muralFace.receiveShadow = true;
  staticGroup.add(muralFace);

  // Corniche-auvent élégante en fer sombre & cramoisi (y = 8,4..10,2 m, avancée propre z <= +11,4 m)
  addBox(staticGroup, 29.6, 1.45, 2.35, -4.5, 9.45, 10.22, mats.crimsonBody);
  addBox(staticGroup, 29.9, 0.22, 2.55, -4.5, 10.22, 10.22, mats.ironDark);
  addBox(staticGroup, 29.9, 0.22, 2.55, -4.5, 8.65, 10.22, mats.goldDark);
  // Sous-face chaude sous l'auvent
  addBox(staticGroup, 28.4, 0.12, 1.85, -4.5, 8.62, 10.22, mats.cabaretGlow);

  // ---- 2. ROTONDE D'ANGLE SEMI-CIRCULAIRE DROITE + KIOSQUE ROUGE & BLANC (x = +14,2, z = +7,4) ----
  const rotX = 14.2;
  const rotZ = 7.4;
  // Corps cylindrique cramoisi (r = 5,4 m, y = 0..10,2 m) relié à la halle
  addBox(staticGroup, 8.5, 10.0, 15.0, 11.2, 5.0, 0.2, mats.crimsonBody);
  addCyl(staticGroup, 5.4, 5.4, 10.2, 24, rotX, 5.1, rotZ, mats.crimsonBody);
  // Entrées lumineuses au pied de la rotonde + auvent velours
  for (let i = 0; i < 4; i++) {
    const a = -0.35 + (i / 3) * 1.85;
    addBox(staticGroup, 1.65, 4.2, 0.35, rotX + Math.cos(a) * 5.32, 2.2, rotZ + Math.sin(a) * 5.32, mats.cabaretGlow, 0, -a + Math.PI * 0.5, 0);
  }
  // Bandeau courbe lumineux « MOULIN ROUGE » ceinturant le sommet de la rotonde (y = 8,2..10,3 m)
  const rotFascia = new THREE.Mesh(
    new THREE.CylinderGeometry(5.58, 5.58, 2.05, 28, 1, true, -Math.PI * 0.25, Math.PI * 1.15),
    mats.rotundaFascia
  );
  rotFascia.position.set(rotX, 9.25, rotZ);
  staticGroup.add(rotFascia);
  addCyl(staticGroup, 5.72, 5.62, 0.28, 24, rotX, 10.35, rotZ, mats.goldDark);

  // Kiosque-belvédère octogonal rouge & blanc sur le toit de la rotonde (y = 10,4..15,8 m)
  addCyl(staticGroup, 3.6, 3.8, 0.45, 8, rotX, 10.65, rotZ, mats.whiteTrim);
  addCyl(staticGroup, 2.2, 2.2, 2.9, 8, rotX, 12.2, rotZ, mats.cabaretGlow);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    addCyl(staticGroup, 0.14, 0.16, 3.2, 6, rotX + Math.cos(a) * 3.15, 12.45, rotZ + Math.sin(a) * 3.15, mats.whiteTrim);
  }
  addCyl(staticGroup, 3.55, 3.45, 0.35, 8, rotX, 14.1, rotZ, mats.whiteTrim);
  // Mini-dôme cramoisi nervuré du kiosque + fleuron doré
  const kioskDome = new THREE.Mesh(new THREE.SphereGeometry(3.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), mats.crimsonBody);
  kioskDome.position.set(rotX, 14.2, rotZ);
  kioskDome.scale.set(1.0, 0.62, 1.0);
  kioskDome.castShadow = true;
  staticGroup.add(kioskDome);
  addCyl(staticGroup, 0.06, 0.14, 1.1, 6, rotX, 16.4, rotZ, mats.goldDark);

  // ---- 3. LETTRES NÉON À CIEL OUVERT « MOULIN ROUGE » (y = 10,2..13,0 m, x ∈ [-11.5, +7.5], z = +9.5) ----
  // Fines tiges de support en fer sombre (sans caisson lourd !)
  for (let sx = -10.5; sx <= 6.5; sx += 3.4) {
    addCyl(staticGroup, 0.05, 0.06, 2.4, 5, sx, 11.4, 9.42, mats.ironDark);
  }
  addBox(staticGroup, 18.2, 0.08, 0.08, -2.0, 10.65, 9.42, mats.ironDark);
  addBox(staticGroup, 18.2, 0.08, 0.08, -2.0, 12.45, 9.42, mats.ironDark);

  const openNeonMesh = new THREE.Mesh(new THREE.PlaneGeometry(19.0, 3.1), matOpenNeon);
  openNeonMesh.position.set(-2.0, 11.65, 9.52);
  openNeonMesh.castShadow = false;
  openNeonMesh.receiveShadow = false;
  // Ajouté directement à group pour préserver transparent/alphaTest hors fusion
  group.add(openNeonMesh);

  // ---- 4. HAUTE TOUR-MOULIN ROUGE AUTONOME (y = 10,6 -> 31,8 m, posée SUR le toit bas !) ----
  const towerX = -2.5;
  const towerZ = 2.8;
  // Plinthe octogonale basse posée sur le toit (y = 10,5..12,0 m, r = 5,2 m)
  addCyl(staticGroup, 5.15, 5.35, 1.55, 12, towerX, 11.28, towerZ, mats.crimsonBody);
  addCyl(staticGroup, 5.0, 5.0, 0.25, 16, towerX, 12.12, towerZ, mats.ironDark);

  // Grand tambour tronconique cramoisi en brique à 2 rangées de fenêtres cintrées (y = 12,0..26,0 m, h = 14,0 m)
  const towerCyl = new THREE.Mesh(new THREE.CylinderGeometry(3.75, 4.75, 14.0, 28, 1, false), mats.towerBrick);
  towerCyl.position.set(towerX, 19.0, towerZ);
  towerCyl.castShadow = true;
  towerCyl.receiveShadow = true;
  staticGroup.add(towerCyl);

  // Fins anneaux-galeries en fer forgé sombre autour de la tour
  for (const [gy, gr] of [[15.6, 4.55], [21.8, 4.12], [25.6, 3.92]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.11, 6, 28), mats.ironDark);
    ring.position.set(towerX, gy, towerZ);
    ring.rotation.x = Math.PI * 0.5;
    staticGroup.add(ring);
  }

  // Coiffe galbée hollandaise en cloche bordeaux-ardoise sombre (LatheGeometry, y = 25,8..30,4 m)
  const capPts = [
    new THREE.Vector2(4.05, 0.0),
    new THREE.Vector2(3.85, 0.65),
    new THREE.Vector2(3.30, 1.55),
    new THREE.Vector2(2.45, 2.55),
    new THREE.Vector2(1.45, 3.45),
    new THREE.Vector2(0.55, 4.25),
    new THREE.Vector2(0.05, 4.65),
  ];
  const bellCapGeo = new THREE.LatheGeometry(capPts, 24);
  const bellCap = new THREE.Mesh(bellCapGeo, mats.darkCap);
  bellCap.position.set(towerX, 25.8, towerZ);
  bellCap.castShadow = true;
  bellCap.receiveShadow = true;
  staticGroup.add(bellCap);
  // Fin fleuron doré sombre (y = 30,4..31,8 m)
  addCyl(staticGroup, 0.06, 0.14, 1.45, 6, towerX, 31.1, towerZ, mats.goldDark);

  mergeStaticGroupByMaterial(staticGroup);
  group.add(staticGroup);

  // ---- 5. 56 AMPOULES CHAUDES DE LA CORNICHE-AUVENT & ROTONDE (1 InstancedMesh) ----
  const matMarqueeBulb = new THREE.MeshStandardMaterial({
    name: 'MRMarqueeBulbs',
    color: 0xfff5d4,
    emissive: new THREE.Color(0xffb84c),
    emissiveIntensity: 0.45,
    roughness: 0.20,
    metalness: 0.05,
  });
  const marqueeSpots = [];
  // Bord avant de l'auvent (34 ampoules sur 2 rangs)
  for (let i = 0; i < 22; i++) {
    const x = THREE.MathUtils.lerp(-18.8, 9.8, i / 21);
    marqueeSpots.push({ x, y: 8.78, z: 11.46 });
  }
  for (let i = 0; i < 12; i++) {
    const x = THREE.MathUtils.lerp(-18.4, 9.4, i / 11);
    marqueeSpots.push({ x, y: 10.12, z: 11.46 });
  }
  // Couronne d'ampoules sur la rotonde d'angle droite (22 ampoules)
  for (let i = 0; i < 22; i++) {
    const a = -0.35 + (i / 21) * Math.PI * 1.15;
    marqueeSpots.push({ x: rotX + Math.cos(a) * 5.66, y: 8.32, z: rotZ + Math.sin(a) * 5.66 });
  }
  const mBulbGeo = new THREE.SphereGeometry(0.13, 7, 5);
  const marqueeBulbsInst = new THREE.InstancedMesh(mBulbGeo, matMarqueeBulb, marqueeSpots.length);
  marqueeBulbsInst.name = 'MoulinRougeMarqueeBulbs';
  const dummy = new THREE.Object3D();
  for (let i = 0; i < marqueeSpots.length; i++) {
    const sp = marqueeSpots[i];
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.updateMatrix();
    marqueeBulbsInst.setMatrixAt(i, dummy.matrix);
  }
  marqueeBulbsInst.instanceMatrix.needsUpdate = true;
  group.add(marqueeBulbsInst);

  // ---- 6. GRANDES AILES AJOURÉES HAUT-PERCHÉES (rotorY = 24,4 m, r = 9,2 m -> point bas 15,2 m, +5,0 m sur le toit !) ----
  const sailsPivot = new THREE.Group();
  sailsPivot.position.set(towerX, 24.4, towerZ + 4.25);
  sailsPivot.rotation.x = -0.05; // Légère inclinaison authentique vers le ciel
  group.add(sailsPivot);

  const sailsRotor = new THREE.Group();
  sailsRotor.name = 'MoulinRougeSailsRotor';
  sailsPivot.add(sailsRotor);

  const rotorStatic = new THREE.Group();
  // Arbre & moyeu fin bordeaux sombre (pas de grosse boule jaune !)
  addCyl(rotorStatic, 0.48, 0.56, 1.5, 12, 0, 0, -0.55, mats.darkCap, Math.PI * 0.5, 0, 0);
  const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.58, 10, 8), mats.darkCap);
  hubCap.position.z = 0.22;
  hubCap.castShadow = true;
  rotorStatic.add(hubCap);

  const sailBulbSpots = [];
  const bladeLen = 9.2;
  const halfBladeW = 0.95; // Largeur totale 1,9 m
  for (let b = 0; b < 4; b++) {
    const bladeAngle = b * Math.PI * 0.5 + Math.PI * 0.25;
    const bg = new THREE.Group();
    bg.rotation.z = bladeAngle;

    // Longeron central fin + 2 montants latéraux + 2 lisses intérieures + 12 barreaux ajourés
    addBox(bg, 0.26, bladeLen, 0.24, 0, bladeLen * 0.5, 0, mats.darkCap);
    for (const bx of [-halfBladeW, halfBladeW]) {
      addBox(bg, 0.18, 7.6, 0.20, bx, 5.4, 0.03, mats.crimsonSails);
    }
    for (const bx of [-0.46, 0.46]) {
      addBox(bg, 0.11, 7.5, 0.12, bx, 5.4, -0.02, mats.crimsonSails);
    }
    for (let r = 0; r < 12; r++) {
      const ry = 1.7 + r * 0.68;
      addBox(bg, halfBladeW * 2 + 0.12, 0.14, 0.14, 0, ry, -0.03, mats.crimsonSails);
    }
    rotorStatic.add(bg);

    // 28 ampoules rubis par aile (= 112 ampoules au total) le long des rails extérieurs & du longeron
    const cosA = Math.cos(bladeAngle);
    const sinA = Math.sin(bladeAngle);
    const pushBulb = (lx, ly, isRuby) => {
      sailBulbSpots.push({
        x: lx * cosA - ly * sinA,
        y: lx * sinA + ly * cosA,
        z: 0.18,
        isRuby,
      });
    };
    for (let k = 0; k < 10; k++) {
      const ry = 1.85 + k * 0.78;
      pushBulb(-halfBladeW, ry, true);
      pushBulb(halfBladeW, ry, true);
    }
    for (let k = 0; k < 8; k++) {
      const ry = 2.0 + k * 0.96;
      pushBulb(0.0, ry, false);
    }
  }
  mergeStaticGroupByMaterial(rotorStatic);
  sailsRotor.add(rotorStatic);

  const matSailBulb = new THREE.MeshStandardMaterial({
    name: 'MRSailBulbs',
    color: 0xffffff,
    emissive: new THREE.Color(0xff2c36),
    emissiveIntensity: 0.65,
    roughness: 0.18,
    metalness: 0.05,
  });
  const sBulbGeo = new THREE.SphereGeometry(0.14, 7, 5);
  const sailBulbsInst = new THREE.InstancedMesh(sBulbGeo, matSailBulb, sailBulbSpots.length);
  sailBulbsInst.name = 'MoulinRougeSailBulbs';
  const colRuby = new THREE.Color(0xff2634);
  const colAmber = new THREE.Color(0xffd27a);
  for (let i = 0; i < sailBulbSpots.length; i++) {
    const sb = sailBulbSpots[i];
    dummy.position.set(sb.x, sb.y, sb.z);
    dummy.updateMatrix();
    sailBulbsInst.setMatrixAt(i, dummy.matrix);
    sailBulbsInst.setColorAt(i, sb.isRuby ? colRuby : colAmber);
  }
  sailBulbsInst.instanceMatrix.needsUpdate = true;
  if (sailBulbsInst.instanceColor) sailBulbsInst.instanceColor.needsUpdate = true;
  sailsRotor.add(sailBulbsInst);

  if (scene) {
    scene.add(group);
  }

  let elapsed = 0;
  function update(dt, nightFactor = 0) {
    const safeDt = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    elapsed += safeDt;
    const nf = Number.isFinite(nightFactor) ? THREE.MathUtils.clamp(nightFactor, 0, 1) : 0;
    const smoothNf = nf * nf * (3 - 2 * nf);
    const pulse = 1.0 + Math.sin(elapsed * 3.1) * 0.035;

    // Rotation fluide des 4 grandes ailes lumineuses (0,35 rad/s)
    sailsRotor.rotation.z -= safeDt * 0.35;

    // Embrasement cabaret au coucher de soleil (20h15) & de nuit (21h30)
    matOpenNeon.emissiveIntensity = THREE.MathUtils.lerp(0.55, 3.0, smoothNf) * pulse;
    mats.rotundaFascia.emissiveIntensity = THREE.MathUtils.lerp(0.45, 2.6, smoothNf) * pulse;
    matMarqueeBulb.emissiveIntensity = THREE.MathUtils.lerp(0.40, 3.0, smoothNf) * pulse;
    matSailBulb.emissiveIntensity = THREE.MathUtils.lerp(0.55, 3.25, smoothNf) * pulse;
    mats.facadeMural.emissiveIntensity = THREE.MathUtils.lerp(0.28, 1.85, smoothNf);
    mats.towerBrick.emissiveIntensity = THREE.MathUtils.lerp(0.22, 1.65, smoothNf);
    mats.cabaretGlow.emissiveIntensity = THREE.MathUtils.lerp(0.30, 2.20, smoothNf);
    mats.crimsonSails.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.42, smoothNf);
  }

  return { group, update };
}
