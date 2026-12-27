import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #8 : LE MUSÉE DU LOUVRE — PALAIS ROYAL & PYRAMIDE (1:1)
 * Haute fidélité architecturale (Lescot, Perrault, Visconti, Lefuel & I. M. Pei)
 * Position GPS : 48.8606° N, 2.3376° E -> (-541.3, 0, +311.3)
 * Orientation : Axe Est-Ouest aligné exactement sur l'Axe Historique (-0.43 rad)
 *   +X = Est (Cour Carrée & Colonnade de Perrault -> Rue de l'Amiral-de-Coligny)
 *   -X = Ouest (Cour Napoléon, Grande Pyramide, Pavillons de Flore & Marsan -> Carrousel/Tuileries)
 *   -Z = Nord (Aile Richelieu & Passage Richelieu -> Rue de Rivoli / Palais-Royal)
 *   +Z = Sud (Aile Denon -> Quai François-Mitterrand / La Seine)
 *
 * Modélisation muséale 1:1 extérieur + intérieur visitable (< 28 DC en LOD 0) :
 *  - Grande Pyramide d'I. M. Pei (35,4 m × 35,4 m × 21,64 m) : résille losangée 3D
 *    en acier inoxydable sur les 4 faces, verre extra-clair, 3 pyramides satellites,
 *    7 bassins réfléchissants triangulaires avec 24 jets d'eau animés & statue de Louis XIV
 *  - Cour Carrée complète (4 ailes Renaissance/Classique, fontaine centrale,
 *    Pavillon de l'Horloge / Sully à 45 m avec passage voûté traversant)
 *  - Colonnade de Perrault (façade Est à 28 paires de colonnes corinthiennes jumelées 3D,
 *    grand fronton triangulaire sculpté & douves sèches)
 *  - Ailes Richelieu & Denon Second Empire : Pavillons Richelieu (passage ouvert), Denon,
 *    Colbert, Turgot, Daru, Mollien, Pavillon de Marsan & Pavillon de Flore,
 *    verrières des cours intérieures (Marly / Puget / Visconti) & Guichets du Carrousel
 *  - Intérieur visitable (mode Piéton & visite guidée) :
 *      • Hall Napoléon sous la Pyramide avec son Escalier Hélicoïdal monumental
 *      • Galerie Denon & Salle des États : La Joconde (Mona Lisa), Les Noces de Cana,
 *        La Victoire de Samothrace sur son escalier & La Vénus de Milo
 * ============================================================================
 */

export const LOUVRE_WORLD_POS = new THREE.Vector3(-599.0, 0, 294.0);
export const LOUVRE_ROT_Y = -0.37;

const COS_L = Math.cos(LOUVRE_ROT_Y);
const SIN_L = Math.sin(LOUVRE_ROT_Y);

export function louvreLocalToWorld(lx, ly, lz) {
  return new THREE.Vector3(
    LOUVRE_WORLD_POS.x + lx * COS_L + lz * SIN_L,
    LOUVRE_WORLD_POS.y + ly,
    LOUVRE_WORLD_POS.z - lx * SIN_L + lz * COS_L
  );
}

export function worldToLouvreLocal(wx, wz) {
  const dx = wx - LOUVRE_WORLD_POS.x;
  const dz = wz - LOUVRE_WORLD_POS.z;
  return {
    lx: dx * COS_L - dz * SIN_L,
    lz: dx * SIN_L + dz * COS_L,
  };
}

// ============================================================================
// 1. TEXTURES PROCÉDURALES HD (PIERRE LUTÉTIENNE, ARDOISE, PARQUET & CHEFS-D'ŒUVRE)
// ============================================================================

function createLouvreFacadeTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  // Pierre de taille lutétienne blonde-dorée du Louvre restauré
  ctx.fillStyle = '#e7dac2';
  ctx.fillRect(0, 0, size, size);

  // Assises horizontales de pierre finement appareillée
  for (let y = 0; y < size; y += 16) {
    const shade = ((y * 13) % 10) - 5;
    ctx.fillStyle = `rgb(${230 + shade}, ${216 + shade}, ${192 + shade})`;
    ctx.fillRect(0, y, size, 15);
    ctx.fillStyle = 'rgba(118, 100, 74, 0.14)';
    ctx.fillRect(0, y + 15, size, 1);
  }

  // Bandeaux d'entablement & corniches entre les 3 niveaux (RDC arcades, 1er noble, 2e attique)
  [168, 344, 496].forEach((cy, idx) => {
    ctx.fillStyle = '#f2e8d4';
    ctx.fillRect(0, cy - 8, size, idx === 0 ? 12 : 10);
    ctx.fillStyle = 'rgba(72, 58, 42, 0.28)';
    ctx.fillRect(0, cy + 4, size, 5);
  });

  // 4 travées classiques rythmées par pilastres corinthiens, arcades RDC & fenêtres à frontons
  const bays = 4;
  const bw = size / bays;
  for (let b = 0; b < bays; b++) {
    const x0 = b * bw;
    const cx = x0 + bw * 0.5;

    // Pilastres doubles entre travées
    ctx.fillStyle = '#efe5d0';
    ctx.fillRect(x0 + 4, 18, 12, 476);
    ctx.fillRect(x0 + bw - 16, 18, 12, 476);
    ctx.fillStyle = 'rgba(92, 76, 56, 0.22)';
    ctx.fillRect(x0 + 16, 18, 2, 476);
    ctx.fillRect(x0 + bw - 18, 18, 2, 476);

    // Chapiteaux dorés discrets
    ctx.fillStyle = '#d4b472';
    ctx.fillRect(x0 + 2, 22, 16, 8);
    ctx.fillRect(x0 + bw - 18, 22, 16, 8);
    ctx.fillRect(x0 + 2, 184, 16, 8);
    ctx.fillRect(x0 + bw - 18, 184, 16, 8);

    // Niveau 2 (haut : grandes fenêtres attique à encadrement sculpté)
    ctx.fillStyle = '#2d3744';
    ctx.fillRect(cx - 24, 52, 48, 92);
    ctx.strokeStyle = '#efe5d0';
    ctx.lineWidth = 3;
    ctx.strokeRect(cx - 24, 52, 48, 92);
    // Petits bois & meneaux
    ctx.fillStyle = '#d8cbb2';
    ctx.fillRect(cx - 1.5, 52, 3, 92);
    ctx.fillRect(cx - 24, 96, 48, 3);
    // Fronton cintré au-dessus de la fenêtre haute
    ctx.fillStyle = '#f2e8d4';
    ctx.beginPath();
    ctx.arc(cx, 50, 26, Math.PI, 0);
    ctx.fill();

    // Niveau 1 (étage noble : fenêtres monumentales à fronton triangulaire alterné)
    ctx.fillStyle = '#26303d';
    ctx.fillRect(cx - 26, 214, 52, 110);
    ctx.fillStyle = 'rgba(255, 224, 158, 0.18)';
    ctx.fillRect(cx - 22, 220, 44, 96);
    ctx.fillStyle = '#dfd3bc';
    ctx.fillRect(cx - 1.5, 214, 3, 110);
    ctx.fillRect(cx - 26, 266, 52, 3);
    // Fronton triangulaire sculpté
    ctx.fillStyle = '#f3ead7';
    ctx.beginPath();
    ctx.moveTo(cx - 32, 210);
    ctx.lineTo(cx, 192);
    ctx.lineTo(cx + 32, 210);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(84, 68, 48, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Balustrade pierre en allège
    ctx.fillStyle = '#e2d5bc';
    ctx.fillRect(cx - 26, 324, 52, 16);

    // Niveau 0 (rez-de-chaussée : grandes arcades en plein cintre à bossages)
    ctx.fillStyle = '#242b34';
    ctx.beginPath();
    ctx.arc(cx, 408, 30, Math.PI, 0);
    ctx.lineTo(cx + 30, 500);
    ctx.lineTo(cx - 30, 500);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#efe5d0';
    ctx.lineWidth = 4;
    ctx.stroke();
    // Clé de voûte sculptée
    ctx.fillStyle = '#f6eedc';
    ctx.fillRect(cx - 5, 372, 10, 14);
  }

  // Grain minéral fin
  for (let i = 0; i < 3600; i++) {
    const x = (i * 197) % size;
    const y = (i * 313) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,252,242,0.06)' : 'rgba(62,50,36,0.05)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLouvreSlateTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Ardoise d'Angers gris-bleu noble des grands combles du Louvre
  ctx.fillStyle = '#3b4654';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 10) {
    for (let x = 0; x < s; x += 16) {
      const off = ((y / 10) % 2) * 8;
      const n = ((x * 13 + y * 29) % 14) - 7;
      ctx.fillStyle = `rgb(${57 + n}, ${68 + n}, ${82 + n})`;
      ctx.fillRect((x + off) % s, y, 15, 9);
    }
  }
  // Joints debout en plomb
  ctx.fillStyle = 'rgba(162, 180, 198, 0.22)';
  for (let x = 0; x < s; x += 32) {
    ctx.fillRect(x, 0, 2, s);
  }
  // Bandeau faîtier plomb clair
  ctx.fillStyle = '#5c6b7c';
  ctx.fillRect(0, 0, s, 18);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCourPavingTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  // Pavage clair de pierre de Bourgogne & granit de la Cour Napoléon / Cour Carrée
  ctx.fillStyle = '#d7cdb9';
  ctx.fillRect(0, 0, s, s);

  const step = 32;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const n = (((x * 19 + y * 37) >> 4) % 10) - 5;
      ctx.fillStyle = `rgb(${214 + n}, ${205 + n}, ${186 + n})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  // Lignes de dallage géométriques plus claires
  ctx.strokeStyle = 'rgba(250, 245, 232, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, s - 8, s - 8);
  ctx.beginPath();
  ctx.moveTo(0, s * 0.5);
  ctx.lineTo(s, s * 0.5);
  ctx.moveTo(s * 0.5, 0);
  ctx.lineTo(s * 0.5, s);
  ctx.stroke();

  for (let i = 0; i < 4200; i++) {
    const x = (i * 151) % s;
    const y = (i * 277) % s;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(65,58,46,0.055)';
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createParquetTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#9c6e3f';
  ctx.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 16) {
    for (let x = 0; x < s; x += 32) {
      const n = ((x * 7 + y * 19) % 18) - 9;
      ctx.fillStyle = `rgb(${154 + n}, ${108 + n}, ${62 + Math.floor(n * 0.6)})`;
      ctx.fillRect(x + 1, y + 1, 30, 14);
    }
  }
  ctx.strokeStyle = 'rgba(64, 40, 18, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = -s; i < s * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + s, s);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMonaLisaTexture() {
  const w = 256;
  const h = 384;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Cadre Renaissance doré extérieur
  ctx.fillStyle = '#c89e45';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#6f4e18';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = '#f3d47d';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  // Fond paysage sfumato (ciel turquoise-or -> montagnes bleutées -> vallée ocre)
  const bg = ctx.createLinearGradient(0, 22, 0, h - 22);
  bg.addColorStop(0, '#78938b');
  bg.addColorStop(0.32, '#919e84');
  bg.addColorStop(0.55, '#675e44');
  bg.addColorStop(1, '#2a2219');
  ctx.fillStyle = bg;
  ctx.fillRect(22, 22, w - 44, h - 44);

  // Vallée & chemin sinueux sfumato
  ctx.fillStyle = 'rgba(72, 92, 86, 0.55)';
  ctx.beginPath();
  ctx.moveTo(22, 160);
  ctx.quadraticCurveTo(85, 118, 128, 148);
  ctx.quadraticCurveTo(180, 114, w - 22, 152);
  ctx.lineTo(w - 22, 225);
  ctx.lineTo(22, 225);
  ctx.closePath();
  ctx.fill();

  // Silhouette & robe sombre drapée (Mona Lisa)
  ctx.fillStyle = '#1d1a14';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 310, 76, 108, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.5 - 76, 305, 152, 56);

  // Écharpe / manches ocre-olive
  ctx.fillStyle = '#5c4b2b';
  ctx.beginPath();
  ctx.ellipse(w * 0.5 - 38, 295, 32, 54, 0.22, 0, Math.PI * 2);
  ctx.fill();

  // Buste / décolleté & cou clair
  ctx.fillStyle = '#d7b485';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 212, 34, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(w * 0.5 - 15, 174, 30, 34);

  // Chevelure brune encadrant le visage + voile translucide
  ctx.fillStyle = '#251a11';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 145, 42, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Visage ovale lumineux sfumato
  const faceGrad = ctx.createRadialGradient(w * 0.48, 134, 6, w * 0.5, 142, 36);
  faceGrad.addColorStop(0, '#edd0a2');
  faceGrad.addColorStop(0.75, '#cca26e');
  faceGrad.addColorStop(1, '#8c6942');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 140, 27, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Yeux doux & sourire énigmatique
  ctx.fillStyle = '#2b1e14';
  ctx.beginPath();
  ctx.ellipse(w * 0.5 - 10, 136, 4.2, 2.4, 0, 0, Math.PI * 2);
  ctx.ellipse(w * 0.5 + 10, 136, 4.2, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6c442c';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(w * 0.5, 152, 9.5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  // Mains croisées au premier plan
  ctx.fillStyle = '#d7b483';
  ctx.beginPath();
  ctx.ellipse(w * 0.5 + 4, 326, 28, 11, -0.1, 0, Math.PI * 2);
  ctx.ellipse(w * 0.5 - 12, 334, 24, 10, 0.12, 0, Math.PI * 2);
  ctx.fill();

  // Vernis muséal ambré subtil
  ctx.fillStyle = 'rgba(210, 168, 86, 0.10)';
  ctx.fillRect(22, 22, w - 44, h - 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWeddingAtCanaTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Cadre doré monumental
  ctx.fillStyle = '#c89e45';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#6e4e18';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  // Ciel vénitien azur & nuages dorés (Véronèse)
  const sky = ctx.createLinearGradient(0, 14, 0, 145);
  sky.addColorStop(0, '#4f7fa4');
  sky.addColorStop(0.65, '#9ab7c6');
  sky.addColorStop(1, '#e6d7b8');
  ctx.fillStyle = sky;
  ctx.fillRect(14, 14, w - 28, 130);

  // Architecture palladienne (colonnades à gauche & à droite + balustrade centrale)
  ctx.fillStyle = '#dfd3bc';
  ctx.fillRect(14, 110, w - 28, 132);
  ctx.fillStyle = '#c9b99c';
  for (let x = 22; x < 145; x += 26) ctx.fillRect(x, 28, 12, 115);
  for (let x = 365; x < 485; x += 26) ctx.fillRect(x, 28, 12, 115);

  // Grande table de banquet & convives colorés (pourpre, or, émeraude, outremer)
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(46, 178, w - 92, 24);
  const palette = ['#9b2929', '#254c78', '#c99335', '#2c6848', '#7d3462', '#d46834', '#e4d5b6'];
  for (let i = 0; i < 34; i++) {
    const px = 28 + i * 13.8;
    const py = 152 + ((i * 7) % 44);
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.ellipse(px, py + 16, 7.5, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4c298';
    ctx.beginPath();
    ctx.arc(px, py - 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Auréole lumineuse centrale
  ctx.fillStyle = 'rgba(255, 232, 146, 0.55)';
  ctx.beginPath();
  ctx.arc(w * 0.5, 152, 14, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGalleryWallTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Mur muséal ocre-gris chaud + plinthe marbre
  ctx.fillStyle = '#8b7762';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#d7ccb8';
  ctx.fillRect(0, h - 34, w, 34);
  ctx.fillStyle = '#e7dec9';
  ctx.fillRect(0, 0, w, 16);

  // 4 grands tableaux de maîtres italiens/français encadrés d'or (paysages, portraits Renaissance & scènes mythologiques)
  const frames = [
    { x: 24, y: 42, fw: 96, fh: 128, sky: '#4d6f89', ground: '#3e2d1f', accent: '#9e3828' },
    { x: 146, y: 54, fw: 108, fh: 112, sky: '#6b8594', ground: '#4a5536', accent: '#d2a24a' },
    { x: 278, y: 38, fw: 92, fh: 134, sky: '#3c3448', ground: '#35261c', accent: '#c9884c' },
    { x: 394, y: 50, fw: 94, fh: 118, sky: '#6a7c88', ground: '#4a3525', accent: '#8e3230' },
  ];
  frames.forEach((f, idx) => {
    ctx.fillStyle = '#c9a148';
    ctx.fillRect(f.x - 6, f.y - 6, f.fw + 12, f.fh + 12);
    ctx.strokeStyle = '#6c4d18';
    ctx.lineWidth = 2;
    ctx.strokeRect(f.x - 4, f.y - 4, f.fw + 8, f.fh + 8);
    // Ciel & lointains Renaissance
    const g = ctx.createLinearGradient(f.x, f.y, f.x, f.y + f.fh);
    g.addColorStop(0, f.sky);
    g.addColorStop(0.55, '#c8b692');
    g.addColorStop(0.62, f.ground);
    g.addColorStop(1, '#1d1610');
    ctx.fillStyle = g;
    ctx.fillRect(f.x, f.y, f.fw, f.fh);
    // Collines / colonnades lointaines
    ctx.fillStyle = 'rgba(42, 54, 48, 0.55)';
    ctx.beginPath();
    ctx.moveTo(f.x, f.y + f.fh * 0.62);
    ctx.quadraticCurveTo(f.x + f.fw * 0.35, f.y + f.fh * 0.42, f.x + f.fw * 0.7, f.y + f.fh * 0.58);
    ctx.lineTo(f.x + f.fw, f.y + f.fh * 0.52);
    ctx.lineTo(f.x + f.fw, f.y + f.fh * 0.68);
    ctx.lineTo(f.x, f.y + f.fh * 0.68);
    ctx.closePath();
    ctx.fill();
    // Figures drapées en clair-obscur
    const figs = idx % 2 === 0 ? [0.36, 0.64] : [0.5];
    figs.forEach((fx) => {
      const cx = f.x + f.fw * fx;
      const cy = f.y + f.fh * 0.68;
      ctx.fillStyle = f.accent;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 12, f.fw * 0.14, f.fh * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e2c295';
      ctx.beginPath();
      ctx.arc(cx, cy - f.fh * 0.14, f.fw * 0.075, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 2. CONSTRUCTEUR DU MONUMENT COMPLET #8 : MUSÉE DU LOUVRE
// ============================================================================

export function buildLouvreMonument(scene) {
  const root = new THREE.Group();
  root.name = 'MuseeDuLouvreMonument';
  root.position.copy(LOUVRE_WORLD_POS);
  root.rotation.y = LOUVRE_ROT_Y;
  scene.add(root);

  const exteriorGroup = new THREE.Group();
  exteriorGroup.name = 'LouvreExterior';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'LouvreInterior';
  const envGroup = new THREE.Group();
  envGroup.name = 'LouvreEnvironment';
  const animGroup = new THREE.Group();
  animGroup.name = 'LouvreAnimated';
  root.add(exteriorGroup, interiorGroup, envGroup, animGroup);

  // --- MATÉRIAUX PARTAGÉS (optimisés pour fusion géométrique < 28 Draw Calls) ---
  const texFacade = createLouvreFacadeTexture();
  const texSlate = createLouvreSlateTexture();
  const texPaving = createCourPavingTexture();
  const texParquet = createParquetTexture();

  // Vraies photographies haute définition du domaine public (C2RMF / Musée du Louvre)
  const texLoader = new THREE.TextureLoader();
  const loadMuseumTex = (url, repeatX = 1) => {
    const t = texLoader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeatX > 1) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    } else {
      t.wrapS = THREE.ClampToEdgeWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    }
    return t;
  };
  const texMonaLisa = loadMuseumTex('./photos/louvre/joconde.webp');
  const texCana = loadMuseumTex('./photos/louvre/noces-cana.webp');
  const texGalleryWall = loadMuseumTex('./photos/louvre/gallery-wall.jpg', 2);

  const matFacade = new THREE.MeshStandardMaterial({ map: texFacade, roughness: 0.78, metalness: 0.04 });
  const matStoneLight = new THREE.MeshStandardMaterial({ color: 0xeee4cf, roughness: 0.72, metalness: 0.04 });
  const matStoneWarm = new THREE.MeshStandardMaterial({ color: 0xdfd1b4, roughness: 0.80, metalness: 0.04 });
  const matStoneDark = new THREE.MeshStandardMaterial({ color: 0xb5a68e, roughness: 0.86, metalness: 0.05 });
  const matSlate = new THREE.MeshStandardMaterial({ map: texSlate, roughness: 0.58, metalness: 0.22 });
  const matGold = new THREE.MeshStandardMaterial({
    color: 0xe6be5c,
    roughness: 0.26,
    metalness: 0.84,
    emissive: new THREE.Color(0x52390c),
    emissiveIntensity: 0.14,
  });
  const matBronzeLead = new THREE.MeshStandardMaterial({ color: 0x454e52, roughness: 0.42, metalness: 0.62 });
  const matSteel = new THREE.MeshStandardMaterial({ color: 0xd6e0ea, roughness: 0.28, metalness: 0.78 });
  const matPyramideGlass = new THREE.MeshStandardMaterial({
    color: 0xcbe5f6,
    emissive: new THREE.Color(0xffca74),
    emissiveIntensity: 0.12,
    roughness: 0.12,
    metalness: 0.28,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const matSkylightGlass = new THREE.MeshStandardMaterial({
    color: 0xaac8de,
    emissive: new THREE.Color(0xffd28c),
    emissiveIntensity: 0.12,
    roughness: 0.18,
    metalness: 0.35,
  });
  const matPoolWater = new THREE.MeshStandardMaterial({
    color: 0x3b7699,
    emissive: new THREE.Color(0x163245),
    emissiveIntensity: 0.18,
    roughness: 0.10,
    metalness: 0.35,
  });
  const matJetWater = new THREE.MeshStandardMaterial({
    color: 0xe6f5ff,
    emissive: new THREE.Color(0xbce4ff),
    emissiveIntensity: 0.25,
    roughness: 0.2,
    transparent: true,
    opacity: 0.78,
  });
  const matPaving = new THREE.MeshStandardMaterial({ map: texPaving, roughness: 0.88, metalness: 0.02 });
  const matLawn = new THREE.MeshStandardMaterial({ color: 0x4d773c, roughness: 0.90 });
  const matHedge = new THREE.MeshStandardMaterial({ color: 0x355c2b, roughness: 0.86 });
  const matShadowBay = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.92 });
  const matLampGlow = new THREE.MeshStandardMaterial({
    color: 0xfff2cc,
    emissive: new THREE.Color(0xffc966),
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });

  // Matériaux intérieurs
  const matHallStone = new THREE.MeshStandardMaterial({ color: 0xe8ddc6, roughness: 0.65, metalness: 0.05 });
  const matHallDarkMarble = new THREE.MeshStandardMaterial({ color: 0x484d54, roughness: 0.32, metalness: 0.15 });
  const matParquet = new THREE.MeshStandardMaterial({ map: texParquet, roughness: 0.56, metalness: 0.08 });
  const matGalleryWall = new THREE.MeshStandardMaterial({
    map: texGalleryWall,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: texGalleryWall,
    emissiveIntensity: 0.14,
    roughness: 0.80,
  });
  const matMonaWall = new THREE.MeshStandardMaterial({ color: 0x2d3a48, roughness: 0.82 });
  const matMonaLisa = new THREE.MeshStandardMaterial({
    map: texMonaLisa,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: texMonaLisa,
    emissiveIntensity: 0.48,
    roughness: 0.52,
    metalness: 0.0,
  });
  const matCana = new THREE.MeshStandardMaterial({
    map: texCana,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: texCana,
    emissiveIntensity: 0.42,
    roughness: 0.55,
    metalness: 0.0,
  });
  const matWhiteMarble = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.36, metalness: 0.06 });
  const matVelvetRed = new THREE.MeshStandardMaterial({ color: 0x8b1e24, roughness: 0.88 });

  // --- HELPERS GÉOMÉTRIQUES ---
  function addBox(w, h, d, x, y, z, mat, parent = exteriorGroup, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (opts.uvRepeatX && geo.attributes.uv) {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setX(i, uv.getX(i) * opts.uvRepeatX);
      }
    }
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }

  function addCyl(rt, rb, h, segs, x, y, z, mat, parent = exteriorGroup, opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat);
    m.position.set(x, y, z);
    if (opts.rotX) m.rotation.x = opts.rotX;
    if (opts.rotY) m.rotation.y = opts.rotY;
    if (opts.rotZ) m.rotation.z = opts.rotZ;
    m.castShadow = opts.cast !== false;
    m.receiveShadow = opts.receive !== false;
    parent.add(m);
    return m;
  }

  /**
   * Comble mansardé impérial (prisme trapézoïdal en ardoise d'Angers + crête dorée faîtière).
   */
  function addMansardRoof(w, h, d, x, yBase, z, parent = exteriorGroup, { inset = 2.6, withGoldCrest = true } = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const pos = geo.attributes.position;
    const inX = Math.min(inset, w * 0.28);
    const inZ = Math.min(inset, d * 0.28);
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setX(i, pos.getX(i) - Math.sign(pos.getX(i)) * inX);
        pos.setZ(i, pos.getZ(i) - Math.sign(pos.getZ(i)) * inZ);
      }
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, matSlate);
    m.position.set(x, yBase + h * 0.5, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);

    if (withGoldCrest) {
      const topW = Math.max(1.2, w - inX * 2);
      const topD = Math.max(1.2, d - inZ * 2);
      addBox(topW, 0.55, 0.45, x, yBase + h + 0.28, z - topD * 0.48, matGold, parent, { cast: false });
      addBox(topW, 0.55, 0.45, x, yBase + h + 0.28, z + topD * 0.48, matGold, parent, { cast: false });
      addBox(0.45, 0.55, topD, x - topW * 0.48, yBase + h + 0.28, z, matGold, parent, { cast: false });
      addBox(0.45, 0.55, topD, x + topW * 0.48, yBase + h + 0.28, z, matGold, parent, { cast: false });
    }
    return m;
  }

  /**
   * Construit un grand pavillon royal Second Empire / Renaissance avec soubassement,
   * pilastres, corniche, haut toit d'ardoise pyramidal, lucarnes et crête dorée.
   */
  function addRoyalPavilion({ x, z, w, d, wallH = 24.5, roofH = 11.5, hasPassageX = false, hasPassageZ = false, passageW = 10, passageH = 8.5 }) {
    // Soubassement + corps principal (percé si passage traversant ouvert !)
    if (hasPassageZ) {
      const sideW = (w - passageW) * 0.5;
      addBox(sideW, passageH, d, x - (passageW + sideW) * 0.5, passageH * 0.5, z, matStoneWarm);
      addBox(sideW, passageH, d, x + (passageW + sideW) * 0.5, passageH * 0.5, z, matStoneWarm);
      addBox(w, wallH - passageH, d, x, passageH + (wallH - passageH) * 0.5, z, matFacade, exteriorGroup, { uvRepeatX: Math.max(1, Math.round(w / 14)) });
    } else if (hasPassageX) {
      const sideD = (d - passageW) * 0.5;
      addBox(w, passageH, sideD, x, passageH * 0.5, z - (passageW + sideD) * 0.5, matStoneWarm);
      addBox(w, passageH, sideD, x, passageH * 0.5, z + (passageW + sideD) * 0.5, matStoneWarm);
      addBox(w, wallH - passageH, d, x, passageH + (wallH - passageH) * 0.5, z, matFacade, exteriorGroup, { uvRepeatX: Math.max(1, Math.round(w / 14)) });
    } else {
      addBox(w, wallH, d, x, wallH * 0.5, z, matFacade, exteriorGroup, { uvRepeatX: Math.max(1, Math.round(w / 14)) });
    }

    // Corniches sculptées & balustrade d'attique
    addBox(w + 1.4, 0.85, d + 1.4, x, 9.6, z, matStoneLight, exteriorGroup, { cast: false });
    addBox(w + 1.8, 1.1, d + 1.8, x, wallH - 0.4, z, matStoneLight);
    addBox(w + 0.8, 1.4, d + 0.8, x, wallH + 0.8, z, matStoneWarm, exteriorGroup, { cast: false });

    // Colonnes décoratives sur les angles saillants
    [-1, 1].forEach((sx) => {
      [-1, 1].forEach((sz) => {
        addCyl(0.45, 0.52, wallH - 2, 8, x + sx * (w * 0.49), wallH * 0.5, z + sz * (d * 0.49), matStoneLight, exteriorGroup, { cast: false });
      });
    });

    // Grand comble impérial d'ardoise d'Angers + crête faîtière dorée
    addMansardRoof(w - 0.8, roofH, d - 0.8, x, wallH + 1.2, z, exteriorGroup, { inset: Math.min(w, d) * 0.24, withGoldCrest: true });

    // Fronton sculpté doré au sommet de la façade principale
    const pedW = Math.min(w * 0.46, 12);
    addBox(pedW, 2.8, 1.6, x, wallH + 2.4, z - d * 0.48, matStoneLight, exteriorGroup, { cast: false });
    addBox(pedW, 2.8, 1.6, x, wallH + 2.4, z + d * 0.48, matStoneLight, exteriorGroup, { cast: false });
  }

  /**
   * Construit une aile classique du Louvre (façades sculptées, corniche, mansarde ardoise & crête dorée).
   */
  function addLouvreWing({ x, z, w, d, wallH = 21.5, roofH = 6.2 }) {
    const rep = Math.max(1, Math.round(Math.max(w, d) / 18));
    addBox(w, wallH, d, x, wallH * 0.5, z, matFacade, exteriorGroup, { uvRepeatX: rep });
    addBox(w + 1.1, 0.7, d + 1.1, x, 9.2, z, matStoneLight, exteriorGroup, { cast: false });
    addBox(w + 1.4, 0.95, d + 1.4, x, wallH - 0.3, z, matStoneLight);
    addMansardRoof(w - 0.6, roofH, d - 0.6, x, wallH + 0.2, z, exteriorGroup, { inset: Math.min(w, d) * 0.22, withGoldCrest: true });
  }

  /**
   * Construit une poutre 3D exactement entre deux points (p1 -> p2) pour le treillis de la Pyramide.
   */
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  function addStrut(p1, p2, radius, mat, parent = exteriorGroup, segs = 5) {
    tmpDir.subVectors(p2, p1);
    const len = tmpDir.length();
    if (len < 0.05) return;
    tmpMid.addVectors(p1, p2).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(tmpUp, tmpDir.normalize());
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, segs), mat);
    m.position.copy(tmpMid);
    m.quaternion.copy(tmpQuat);
    m.castShadow = false;
    m.receiveShadow = false;
    parent.add(m);
  }

  // ==========================================================================
  // 3. SOCLE CONTINU & COURS PAVÉES (COUR NAPOLÉON + COUR CARRÉE)
  // ==========================================================================
  // Cour Napoléon et Cour Carrée ; la place du Carrousel et ses rues viennent de la carte réelle
  addBox(210, 0.24, 128, -57, 0.04, 0, matPaving, envGroup, { cast: false });
  addBox(142, 0.24, 140, 133, 0.04, -4, matPaving, envGroup, { cast: false });
  const courCarreeStart = [exteriorGroup.children.length, envGroup.children.length];

  // ==========================================================================
  // 4. LA COUR CARRÉE (lx ∈ [+16, +156], lz ∈ [-78, +78]) & COLONNADE DE PERRAULT
  // ==========================================================================

  // A. Aile Est — LA COLONNADE DE PERRAULT (lx = +146, lz = -78 .. +78, 1667–1674)
  {
    const cx = 146;
    // Soubassement continu à bossages (percé d'une arche centrale au niveau 0)
    addBox(16, 9.2, 66, cx, 4.6, -45, matStoneWarm);
    addBox(16, 9.2, 66, cx, 4.6, +45, matStoneWarm);
    // Mur de fond en retrait de la Colonnade en pierre lutétienne à hautes baies (galerie ombrée authentique !)
    addBox(9.5, 13.5, 152, cx - 3.2, 15.9, 0, matFacade);
    addBox(0.8, 12.2, 132, cx + 1.8, 15.6, 0, matStoneDark, exteriorGroup, { cast: false });
    // Hautes fenêtres classiques en retrait dans la galerie de Perrault
    for (let wz = -54; wz <= 54; wz += 12) {
      if (Math.abs(wz) < 12) continue;
      addBox(0.35, 7.6, 3.4, cx + 2.35, 15.2, wz, matShadowBay, exteriorGroup, { cast: false });
    }
    // Avant-corps central monumental & 2 pavillons d'angle Est
    addBox(12.5, 23.2, 26, cx - 2.5, 11.6, 0, matStoneLight); // en retrait : colonnes et fronton restent visibles
    addBox(0.3, 12.2, 25, cx + 3.9, 15.6, 0, matStoneDark, exteriorGroup, { cast: false }); // fond ombré derrière les colonnes
    addBox(0.4, 7.6, 4.8, cx + 3.9, 3.8, 0, matShadowBay, exteriorGroup, { cast: false }); // portail central
    addBox(0.4, 7.4, 3.4, cx + 4.0, 14.6, 0, matShadowBay, exteriorGroup, { cast: false });
    addBox(17.2, 23.2, 20, cx, 11.6, -68, matStoneLight);
    addBox(17.2, 23.2, 20, cx, 11.6, +68, matStoneLight);
    // Grand entablement corinthien & balustrade sommitale continue
    addBox(18.6, 2.2, 158, cx + 0.4, 22.8, 0, matStoneLight);
    addBox(18.0, 1.5, 156, cx + 0.2, 24.6, 0, matStoneWarm, exteriorGroup, { cast: false });

    // 28 paires de colonnes corinthiennes jumelées 3D en façade Est (+X = +153.2) !
    const colX = cx + 6.6;
    const colZSlots = [];
    // Aile Nord de la Colonnade (7 paires)
    for (let i = 0; i < 7; i++) {
      const zMid = -54 + i * 6.0;
      colZSlots.push(zMid - 0.72, zMid + 0.72);
    }
    // Avant-corps central (4 paires autour du portail)
    [-9.5, -5.2, 5.2, 9.5].forEach((zMid) => colZSlots.push(zMid - 0.68, zMid + 0.68));
    // Aile Sud de la Colonnade (7 paires)
    for (let i = 0; i < 7; i++) {
      const zMid = 18 + i * 6.0;
      colZSlots.push(zMid - 0.72, zMid + 0.72);
    }
    colZSlots.forEach((cz) => {
      addCyl(0.46, 0.54, 12.2, 10, colX, 15.5, cz, matStoneLight);
      addBox(1.25, 0.55, 1.25, colX, 9.5, cz, matStoneWarm, exteriorGroup, { cast: false });
      addBox(1.32, 0.65, 1.32, colX, 21.6, cz, matStoneLight, exteriorGroup, { cast: false });
    });

    // Grand Fronton Triangulaire Sculpté de la Colonnade de Perrault (face Est +X)
    const pedShape = new THREE.Shape();
    pedShape.moveTo(-13.5, 0);
    pedShape.lineTo(13.5, 0);
    pedShape.lineTo(0, 5.6);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 3.4, bevelEnabled: false });
    pedGeo.rotateY(Math.PI * 0.5);
    const pedMesh = new THREE.Mesh(pedGeo, matStoneLight);
    pedMesh.position.set(colX - 2.2, 23.8, 0);
    pedMesh.castShadow = true;
    exteriorGroup.add(pedMesh);

    // Douves sèches (fossés de Perrault) & parapet devant la Colonnade (lx = +158)
    addBox(5.5, 0.14, 154, cx + 12.0, 0.02, 0, matLawn, envGroup, { cast: false });
    addBox(0.55, 1.15, 62, cx + 14.8, 0.62, -46, matStoneLight, envGroup, { cast: false });
    addBox(0.55, 1.15, 62, cx + 14.8, 0.62, +46, matStoneLight, envGroup, { cast: false });
  }

  // B. Ailes Nord & Sud de la Cour Carrée (lz = -70 & +70, lx = +24 .. +146)
  addLouvreWing({ x: 54, z: -70, w: 50, d: 16.5, wallH: 21.8, roofH: 6.4 });
  addLouvreWing({ x: 118, z: -70, w: 50, d: 16.5, wallH: 21.8, roofH: 6.4 });
  addRoyalPavilion({ x: 86, z: -70, w: 22, d: 19, wallH: 24.0, roofH: 9.8, hasPassageZ: true, passageW: 8.5, passageH: 8.0 }); // Pavillon Marengo (Nord)

  addLouvreWing({ x: 54, z: +70, w: 50, d: 16.5, wallH: 21.8, roofH: 6.4 });
  addLouvreWing({ x: 118, z: +70, w: 50, d: 16.5, wallH: 21.8, roofH: 6.4 });
  addRoyalPavilion({ x: 86, z: +70, w: 22, d: 19, wallH: 24.0, roofH: 9.8, hasPassageZ: true, passageW: 8.5, passageH: 8.0 }); // Pavillon des Arts (Sud)

  // C. Aile Sully (Ouest de la Cour Carrée, lx = +24) & LE PAVILLON DE L'HORLOGE (lx = +24, lz = 0)
  addLouvreWing({ x: 24, z: -45, w: 17.5, d: 62, wallH: 22.0, roofH: 6.6 });
  addLouvreWing({ x: 24, z: +45, w: 17.5, d: 62, wallH: 22.0, roofH: 6.6 });

  // Pavillon de l'Horloge / Sully (pièce maîtresse centrale avec passage ouvert Cour Carrée <-> Cour Napoléon !)
  addRoyalPavilion({ x: 24, z: 0, w: 22, d: 28, wallH: 28.5, roofH: 15.5, hasPassageX: true, passageW: 11.5, passageH: 9.2 });
  // Grande Horloge dorée face Cour Napoléon (-X) & face Cour Carrée (+X)
  [-1, 1].forEach((side) => {
    addCyl(2.4, 2.4, 0.6, 20, 24 + side * 11.2, 23.2, 0, matGold, exteriorGroup, { rotZ: Math.PI * 0.5, cast: false });
    addCyl(1.85, 1.85, 0.68, 20, 24 + side * 11.25, 23.2, 0, matWhiteMarble, exteriorGroup, { rotZ: Math.PI * 0.5, cast: false });
    // Fronton cintré & colonnes cariatides encadrant l'horloge
    [-4.2, -2.2, 2.2, 4.2].forEach((cz) => {
      addCyl(0.45, 0.52, 8.2, 8, 24 + side * 11.4, 23.0, cz, matStoneLight, exteriorGroup, { cast: false });
    });
  });
  // Lanternon & couronnement doré culminant à 45,5 m
  addBox(6.8, 2.2, 8.2, 24, 45.2, 0, matGold, exteriorGroup, { cast: false });

  // D. Fontaine centrale & pelouses géométriques de la Cour Carrée (lx = +86, lz = 0)
  addCyl(9.8, 10.4, 0.85, 32, 86, 0.52, 0, matStoneLight, envGroup, { cast: false });
  addCyl(8.8, 8.8, 0.45, 32, 86, 0.65, 0, matPoolWater, envGroup, { cast: false });
  addCyl(2.8, 3.4, 2.2, 16, 86, 1.6, 0, matStoneLight, envGroup, { cast: false });
  addCyl(1.6, 1.9, 1.6, 16, 86, 3.2, 0, matBronzeLead, envGroup, { cast: false });
  // 4 pelouses encadrant la fontaine de la Cour Carrée
  [
    [57, -34], [115, -34], [57, 34], [115, 34],
  ].forEach(([gx, gz]) => {
    addBox(34, 0.14, 34, gx, 0.16, gz, matLawn, envGroup, { cast: false });
  });

  // Le modèle de la Cour Carrée (repère 16..156 × -78..78) est posé sur le quadrilatère réel du palais (OpenStreetMap) :
  // les quatre ailes et la cour prennent ainsi leurs vraies dimensions.
  {
    const quad = [[50, -83], [214, -90], [220, 78], [56, 84]]; // angles NO, NE, SE, SO
    const interp = (v, from, to) => {
      let k = 1;
      while (k < from.length - 1 && v > from[k]) k++;
      return to[k - 1] + ((v - from[k - 1]) / (from[k] - from[k - 1])) * (to[k] - to[k - 1]);
    };
    const v = new THREE.Vector3();
    const bend = (mesh, rigid) => {
      mesh.updateMatrix();
      const target = (x, z) => {
        const a = interp(x, [16, 33, 138, 156], [0, 0.135, 0.872, 1]);
        const b = interp(z, [-78, -61.75, 61.75, 78], [0, 0.115, 0.845, 1]);
        const lerp = (i, k) => (quad[0][k] * (1 - a) + quad[1][k] * a) * (1 - b) + (quad[3][k] * (1 - a) + quad[2][k] * a) * b;
        return [lerp(0, 0), lerp(0, 1)];
      };
      if (rigid) {
        [mesh.position.x, mesh.position.z] = target(mesh.position.x, mesh.position.z);
        return;
      }
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
        const [x, z] = target(v.x, v.z);
        pos.setXYZ(i, x, v.y, z);
      }
      mesh.position.set(0, 0, 0);
      mesh.rotation.set(0, 0, 0);
      mesh.geometry.computeVertexNormals();
    };
    exteriorGroup.children.slice(courCarreeStart[0]).forEach((m) => bend(m, m.geometry.type === 'CylinderGeometry'));
    envGroup.children.slice(courCarreeStart[1]).forEach((m) => bend(m, m.geometry.type === 'CylinderGeometry'));
  }

  // ==========================================================================
  // 5. AILES RICHELIEU (NORD) & DENON (SUD) — COUR NAPOLÉON & PAVILLONS ROYAUX
  // ==========================================================================

  // Dimensions relevées sur l'emprise réelle : façades sur cour à lz = ±63, rue de Rivoli vers -138, quai vers +139
  const rivoliStart = exteriorGroup.children.length;
  // Aile Richelieu, côté cour : pavillons Turgot, Richelieu (passage ouvert vers le Palais-Royal) et Colbert
  addRoyalPavilion({ x: -152, z: -75, w: 22, d: 23, wallH: 25.0, roofH: 11.2 });
  addLouvreWing({ x: -115, z: -74, w: 52, d: 19, wallH: 22.0, roofH: 6.4 });
  addRoyalPavilion({ x: -76, z: -75, w: 26, d: 24, wallH: 26.2, roofH: 12.5, hasPassageZ: true, passageW: 11.0, passageH: 9.0 });
  addLouvreWing({ x: -42, z: -74, w: 42, d: 19, wallH: 22.0, roofH: 6.4 });
  addRoyalPavilion({ x: -10, z: -75, w: 22, d: 23, wallH: 25.0, roofH: 11.2 });
  addLouvreWing({ x: 27, z: -73, w: 52, d: 18, wallH: 21.8, roofH: 6.2 });
  // Côté rue de Rivoli
  addLouvreWing({ x: -127, z: -128, w: 76, d: 18, wallH: 22.0, roofH: 6.2 });
  addRoyalPavilion({ x: -76, z: -128, w: 26, d: 21, wallH: 24.5, roofH: 9.8, hasPassageZ: true, passageW: 11.0, passageH: 9.0 });
  addLouvreWing({ x: -12, z: -128, w: 102, d: 18, wallH: 22.0, roofH: 6.2 });
  // Ailes de liaison et verrières des cours Puget, Marly et Khorsabad
  [[-153, 18], [-85, 7], [-67, 7], [-3, 13], [31, 14]].forEach(([x, w]) => {
    addLouvreWing({ x, z: -101.5, w, d: 36, wallH: 21.5, roofH: 5.5 });
  });
  addBox(55, 0.6, 36, -116, 20.5, -101.5, matSkylightGlass, exteriorGroup, { cast: false });
  addBox(54, 0.6, 36, -36.5, 20.5, -101.5, matSkylightGlass, exteriorGroup, { cast: false });
  addBox(20, 0.6, 36, 14, 20.5, -101.5, matSkylightGlass, exteriorGroup, { cast: false });
  // Guichets du Carrousel, aile de Marsan (musée des Arts décoratifs) et pavillon de Marsan
  addRoyalPavilion({ x: -188, z: -128, w: 47, d: 21, wallH: 24.5, roofH: 10.2, hasPassageZ: true, passageW: 34.0, passageH: 9.5 });
  addLouvreWing({ x: -305, z: -128, w: 188, d: 21, wallH: 22.0, roofH: 6.2 });
  addRoyalPavilion({ x: -412, z: -126, w: 27, d: 31, wallH: 26.8, roofH: 12.8 });
  // La rue de Rivoli n'est pas parallèle au palais : les corps extérieurs suivent son biais
  exteriorGroup.children.slice(rivoliStart).forEach((m) => {
    m.updateMatrix();
    const pos = m.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrix);
      const k = THREE.MathUtils.clamp((-84 - v.z) / 34, 0, 1);
      pos.setXYZ(i, v.x, v.y, v.z + k * (0.075 * (v.x + 75)));
    }
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
  });

  // Aile Denon, côté cour : pavillons Mollien, Denon (portail ouvert vers la Joconde) et Daru
  addRoyalPavilion({ x: -152, z: 74, w: 22, d: 23, wallH: 25.0, roofH: 11.2 });
  addLouvreWing({ x: -114.5, z: 73.5, w: 53, d: 19, wallH: 22.0, roofH: 6.4 });
  addRoyalPavilion({ x: -75, z: 72.5, w: 26, d: 22, wallH: 26.2, roofH: 12.5, hasPassageZ: true, passageW: 11.5, passageH: 9.2 });
  addLouvreWing({ x: -41.5, z: 73.5, w: 41, d: 19, wallH: 22.0, roofH: 6.4 });
  addRoyalPavilion({ x: -10, z: 74, w: 22, d: 23, wallH: 25.0, roofH: 11.2 });
  addLouvreWing({ x: 28, z: 74, w: 54, d: 20, wallH: 21.8, roofH: 6.2 });
  // Grande Galerie au bord de la Seine
  addLouvreWing({ x: -125, z: 131.5, w: 74, d: 15, wallH: 22.0, roofH: 6.2 });
  addRoyalPavilion({ x: -75, z: 131, w: 26, d: 18, wallH: 24.5, roofH: 9.8 });
  addLouvreWing({ x: -9, z: 130, w: 106, d: 15, wallH: 22.0, roofH: 6.2 });
  // Ailes de liaison ; l'espace lx ∈ [-106, -44], lz ∈ [+84, +112] reste libre pour la salle des États
  addLouvreWing({ x: -152, z: 103.5, w: 19, d: 40, wallH: 21.5, roofH: 5.5 });
  addLouvreWing({ x: 18, z: 103.5, w: 49, d: 40, wallH: 21.5, roofH: 5.5 });
  addLouvreWing({ x: -75, z: 117.5, w: 66, d: 10, wallH: 22.0, roofH: 5.8 }); // Mur sud de la salle des États
  addBox(64, 0.8, 30, -75, 21.8, 98, matSkylightGlass, exteriorGroup, { cast: false }); // Grande verrière de la salle des États
  // Guichets du Carrousel, pavillon des États, Grande Galerie ouest et pavillon de Flore
  addLouvreWing({ x: -173, z: 131.5, w: 26, d: 15, wallH: 22.0, roofH: 6.2 });
  addRoyalPavilion({ x: -211, z: 135, w: 54, d: 19, wallH: 24.5, roofH: 10.2, hasPassageZ: true, passageW: 38.0, passageH: 9.5 });
  addLouvreWing({ x: -331, z: 138, w: 186, d: 16, wallH: 22.0, roofH: 6.2 });
  addLouvreWing({ x: -293, z: 121, w: 66, d: 20, wallH: 22.0, roofH: 6.2 });
  addRoyalPavilion({ x: -436, z: 140, w: 28, d: 31, wallH: 26.8, roofH: 12.8 });

  // ==========================================================================
  // 6. LA GRANDE PYRAMIDE DU LOUVRE (I. M. PEI, 1989 — 35,4 m × 35,4 m × 21,64 m)
  //    + 3 PYRAMIDES SATELLITES + 7 BASSINS RÉFLÉCHISSANTS + 24 JETS D'EAU + LOUIS XIV
  // ==========================================================================
  const PYR_X = -75.0;
  const PYR_Z = 0.0;
  const PYR_HALF = 17.7; // 35,4 m base exacte
  const PYR_H = 21.64;   // 21,64 m hauteur exacte (angle 51°50')

  function buildGlassPyramid(cx, cz, half, height, divs, { withEastEntrance = false } = {}) {
    const apex = new THREE.Vector3(cx, height, cz);
    const c0 = new THREE.Vector3(cx - half, 0.16, cz - half); // NW
    const c1 = new THREE.Vector3(cx + half, 0.16, cz - half); // NE
    const c2 = new THREE.Vector3(cx + half, 0.16, cz + half); // SE
    const c3 = new THREE.Vector3(cx - half, 0.16, cz + half); // SW
    const corners = [c0, c1, c2, c3];

    // 4 faces de verre extra-clair (légère découpe visuelle de l'entrée sur la face Est c1->c2)
    const glassPos = [];
    for (let f = 0; f < 4; f++) {
      const a = corners[f];
      const b = corners[(f + 1) % 4];
      if (withEastEntrance && f === 1) {
        // Face Est (+X) avec portail d'entrée ouvert au centre (largeur 7,4 m, hauteur 5,4 m)
        const eLeft = new THREE.Vector3().lerpVectors(a, b, 0.38);
        const eRight = new THREE.Vector3().lerpVectors(a, b, 0.62);
        const eTop = new THREE.Vector3(cx + half * 0.72, 6.2, cz);
        glassPos.push(
          a.x, a.y, a.z, eLeft.x, eLeft.y, eLeft.z, apex.x, apex.y, apex.z,
          eLeft.x, eLeft.y, eLeft.z, eTop.x, eTop.y, eTop.z, apex.x, apex.y, apex.z,
          eTop.x, eTop.y, eTop.z, eRight.x, eRight.y, eRight.z, apex.x, apex.y, apex.z,
          eRight.x, eRight.y, eRight.z, b.x, b.y, b.z, apex.x, apex.y, apex.z
        );
        // Cadre inox du portail d'entrée
        addStrut(eLeft, eTop, 0.16, matSteel, exteriorGroup, 6);
        addStrut(eRight, eTop, 0.16, matSteel, exteriorGroup, 6);
      } else {
        glassPos.push(a.x, a.y, a.z, b.x, b.y, b.z, apex.x, apex.y, apex.z);
      }
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
    gGeo.computeVertexNormals();
    const glassMesh = new THREE.Mesh(gGeo, matPyramideGlass);
    glassMesh.castShadow = false;
    glassMesh.receiveShadow = false;
    exteriorGroup.add(glassMesh);

    // Résille losangée 3D en acier inoxydable (barres croisées parallèles aux 2 arêtes montantes!)
    const edgeR = half > 10 ? 0.15 : 0.08;
    const gridR = half > 10 ? 0.068 : 0.045;
    for (let f = 0; f < 4; f++) {
      const a = corners[f];
      const b = corners[(f + 1) % 4];
      // Arête montante & bordure de base
      addStrut(a, apex, edgeR, matSteel, exteriorGroup, 6);
      if (!(withEastEntrance && f === 1)) {
        addStrut(a, b, edgeR, matSteel, exteriorGroup, 5);
      } else {
        addStrut(a, new THREE.Vector3().lerpVectors(a, b, 0.38), edgeR, matSteel, exteriorGroup, 5);
        addStrut(new THREE.Vector3().lerpVectors(a, b, 0.62), b, edgeR, matSteel, exteriorGroup, 5);
      }

      // Lignes diagonales croisées formant les vrais losanges d'I. M. Pei
      for (let k = 1; k < divs; k++) {
        const t = k / divs;
        const pAB = new THREE.Vector3().lerpVectors(a, b, t);
        const pAApex = new THREE.Vector3().lerpVectors(a, apex, t);
        const pBApex = new THREE.Vector3().lerpVectors(b, apex, t);
        const pBApexInv = new THREE.Vector3().lerpVectors(b, apex, 1 - t);

        // Saute le bas du portail d'entrée Est pour garder le passage 100 % dégagé
        const isPortalZone = withEastEntrance && f === 1 && t > 0.34 && t < 0.66;
        if (!isPortalZone) {
          addStrut(pAB, pBApexInv, gridR, matSteel, exteriorGroup, 4);
          addStrut(pAB, pAApex, gridR, matSteel, exteriorGroup, 4);
        }
        // Anneaux horizontaux discrets renforçant le losange sur la Grande Pyramide
        if (half > 10 && k % 2 === 0) {
          addStrut(pAApex, pBApex, gridR * 0.72, matSteel, exteriorGroup, 4);
        }
      }
    }
  }

  // Grande Pyramide (12 subdivisions par face -> authentique maillage losangé d'acier & verre!)
  buildGlassPyramid(PYR_X, PYR_Z, PYR_HALF, PYR_H, 12, { withEastEntrance: true });

  // 3 Pyramides satellites (Nord, Sud, Est)
  buildGlassPyramid(PYR_X, -35.5, 4.6, 5.6, 4);
  buildGlassPyramid(PYR_X, +35.5, 4.6, 5.6, 4);
  buildGlassPyramid(PYR_X + 35.5, 0, 4.6, 5.6, 4);

  // 7 Bassins réfléchissants triangulaires en marbre autour de la Pyramide
  const waterJets = [];
  function addTriangularPool(pts2D) {
    const shape = new THREE.Shape();
    shape.moveTo(pts2D[0][0], -pts2D[0][1]);
    for (let i = 1; i < pts2D.length; i++) shape.lineTo(pts2D[i][0], -pts2D[i][1]);
    shape.closePath();

    // Margelle en pierre claire
    const rimGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.42, bevelEnabled: false });
    rimGeo.rotateX(-Math.PI * 0.5);
    const rimMesh = new THREE.Mesh(rimGeo, matStoneLight);
    rimMesh.position.y = 0.08;
    rimMesh.receiveShadow = true;
    envGroup.add(rimMesh);

    // Miroir d'eau calme à l'intérieur
    const cx = pts2D.reduce((s, p) => s + p[0], 0) / pts2D.length;
    const cz = pts2D.reduce((s, p) => s + p[1], 0) / pts2D.length;
    const inner = pts2D.map(([px, pz]) => [cx + (px - cx) * 0.88, cz + (pz - cz) * 0.88]);
    const wShape = new THREE.Shape();
    wShape.moveTo(inner[0][0], -inner[0][1]);
    for (let i = 1; i < inner.length; i++) wShape.lineTo(inner[i][0], -inner[i][1]);
    wShape.closePath();
    const wGeo = new THREE.ShapeGeometry(wShape);
    wGeo.rotateX(-Math.PI * 0.5);
    const wMesh = new THREE.Mesh(wGeo, matPoolWater);
    wMesh.position.y = 0.52;
    wMesh.receiveShadow = true;
    envGroup.add(wMesh);

    // 3 à 4 jets d'eau verticaux animés dans chaque bassin
    for (let i = 0; i < 3; i++) {
      const jx = cx + (inner[i][0] - cx) * 0.45;
      const jz = cz + (inner[i][1] - cz) * 0.45;
      const jet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 3.2, 6), matJetWater);
      jet.position.set(jx, 2.0, jz);
      jet.userData.noMerge = true;
      animGroup.add(jet);
      waterJets.push({ mesh: jet, phase: jx * 0.17 + jz * 0.23, baseH: 2.6 + ((Math.abs(Math.round(jx + jz)) % 3) * 0.5) });
    }
  }

  // Bassins Nord, Sud & Est encadrant les 4 pyramides (géométrie exacte d'I. M. Pei)
  addTriangularPool([[PYR_X - 20, -21], [PYR_X - 6, -21], [PYR_X - 20, -39]]);
  addTriangularPool([[PYR_X + 6, -21], [PYR_X + 20, -21], [PYR_X + 20, -39]]);
  addTriangularPool([[PYR_X - 20, +21], [PYR_X - 6, +21], [PYR_X - 20, +39]]);
  addTriangularPool([[PYR_X + 6, +21], [PYR_X + 20, +21], [PYR_X + 20, +39]]);
  addTriangularPool([[PYR_X + 21, -20], [PYR_X + 21, -7], [PYR_X + 36, -20]]);
  addTriangularPool([[PYR_X + 21, +7], [PYR_X + 21, +20], [PYR_X + 36, +20]]);
  // Grand bassin Nord-Est / Sud-Est miroir
  addTriangularPool([[PYR_X - 21, -18], [PYR_X - 21, +18], [PYR_X - 34, 0]]);

  // Statue équestre de Louis XIV (Le Bernin — plomb patiné sur socle classique à l'Ouest de la Pyramide)
  {
    const sx = PYR_X - 42;
    const sz = 4;
    addBox(4.4, 0.8, 4.4, sx, 0.5, sz, matStoneWarm, envGroup, { cast: false });
    addBox(3.1, 3.6, 3.1, sx, 2.7, sz, matStoneLight, envGroup);
    addBox(3.5, 0.45, 3.5, sx, 4.65, sz, matStoneLight, envGroup, { cast: false });
    // Cheval cabré & cavalier royal
    addBox(2.6, 1.35, 1.05, sx, 6.1, sz, matBronzeLead, envGroup, { rotZ: 0.25 });
    addCyl(0.32, 0.36, 1.6, 8, sx - 0.9, 5.5, sz - 0.28, matBronzeLead, envGroup);
    addCyl(0.32, 0.36, 1.6, 8, sx - 0.9, 5.5, sz + 0.28, matBronzeLead, envGroup);
    addCyl(0.36, 0.44, 1.9, 8, sx + 0.1, 7.5, sz, matBronzeLead, envGroup);
    addCyl(0.28, 0.28, 0.55, 8, sx + 0.1, 8.7, sz, matBronzeLead, envGroup);
  }

  // 40 Candélabres Second Empire à globes dorés (Cour Napoléon + Cour Carrée, 2 InstancedMesh)
  const lampCoords = [];
  for (let lx = -132; lx <= -18; lx += 28.5) {
    lampCoords.push([lx, -58], [lx, +58]);
  }
  for (let lz = -46; lz <= 46; lz += 23) {
    lampCoords.push([-150, lz], [26, lz]);
  }
  for (let lx = 86; lx <= 182; lx += 32) {
    lampCoords.push([lx, -52], [lx, +46]);
  }
  [86, 182].forEach((lx) => {
    [-24, 18].forEach((lz) => lampCoords.push([lx, lz]));
  });
  const polesInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.20, 4.4, 7), matBronzeLead, lampCoords.length);
  const globesInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), matLampGlow, lampCoords.length);
  const dummy = new THREE.Object3D();
  lampCoords.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 2.35, lz);
    dummy.updateMatrix();
    polesInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, 4.75, lz);
    dummy.updateMatrix();
    globesInst.setMatrixAt(i, dummy.matrix);
  });
  polesInst.instanceMatrix.needsUpdate = true;
  globesInst.instanceMatrix.needsUpdate = true;
  polesInst.userData.noMerge = true;
  globesInst.userData.noMerge = true;
  envGroup.add(polesInst, globesInst);

  // ==========================================================================
  // 7. INTÉRIEUR VISITABLE HAUTE FIDÉLITÉ (LOD === 0)
  //    A. HALL NAPOLÉON SOUS LA PYRAMIDE + ESCALIER HÉLICOÏDAL D'I. M. PEI
  //    B. GALERIE DENON & SALLE DES ÉTATS : JOCONDE, NOCES DE CANA,
  //       VICTOIRE DE SAMOTHRACE & VÉNUS DE MILO
  // ==========================================================================

  // A. HALL NAPOLÉON SOUS LA GRANDE PYRAMIDE (lx ∈ [-91, -59], lz ∈ [-16, +16])
  addBox(34, 0.22, 34, PYR_X, 0.14, PYR_Z, matHallStone, interiorGroup, { cast: false });
  addCyl(8.5, 8.5, 0.24, 32, PYR_X, 0.15, PYR_Z, matHallDarkMarble, interiorGroup, { cast: false });

  // Comptoir d'accueil circulaire en pierre blonde de Chassagne
  addCyl(4.2, 4.4, 1.15, 24, PYR_X + 6.8, 0.72, PYR_Z - 6.8, matStoneLight, interiorGroup, { cast: false });
  addCyl(3.5, 3.5, 1.18, 24, PYR_X + 6.8, 0.72, PYR_Z - 6.8, matHallDarkMarble, interiorGroup, { cast: false });

  // 4 piliers architectoniques de Pei aux angles intérieurs du Hall
  [[-10.5, -10.5], [10.5, -10.5], [-10.5, 10.5], [10.5, 10.5]].forEach(([ox, oz]) => {
    addBox(1.3, 6.2, 1.3, PYR_X + ox, 3.2, PYR_Z + oz, matHallStone, interiorGroup, { cast: false });
  });

  // L'ESCALIER HÉLICOÏDAL ICONIQUE D'I. M. PEI + ASCENSEUR CYLINDRIQUE CENTRAL !
  {
    const sx = PYR_X - 2.0;
    const sz = PYR_Z + 1.5;
    // Piston hydraulique & cabine d'ascenseur cylindrique ouverte en acier & verre
    addCyl(0.32, 0.36, 7.4, 12, sx, 3.8, sz, matSteel, interiorGroup, { cast: false });
    addCyl(1.75, 1.75, 0.22, 20, sx, 3.4, sz, matHallDarkMarble, interiorGroup, { cast: false });
    addCyl(1.78, 1.78, 1.15, 20, sx, 4.05, sz, matPyramideGlass, interiorGroup, { cast: false });
    // Spirale de 28 marches rayonnantes en pierre blonde (montée majestueuse 0 -> 4,6 m sur 290°)
    const stepCount = 28;
    for (let k = 0; k < stepCount; k++) {
      const ang = -Math.PI * 0.4 + (k / stepCount) * Math.PI * 1.6;
      const yStep = 0.28 + k * 0.165;
      const rad = 3.55;
      const mx = sx + Math.cos(ang) * rad;
      const mz = sz + Math.sin(ang) * rad;
      addBox(2.4, 0.16, 0.72, mx, yStep, mz, matStoneLight, interiorGroup, { rotY: -ang, cast: false });
      // Garde-corps extérieur inox & verre
      const rx = sx + Math.cos(ang) * (rad + 1.15);
      const rz = sz + Math.sin(ang) * (rad + 1.15);
      addCyl(0.05, 0.05, 1.05, 5, rx, yStep + 0.58, rz, matSteel, interiorGroup, { cast: false });
    }
    // Passerelle supérieure d'arrivée
    addBox(5.2, 0.24, 3.2, sx - 3.6, 4.85, sz + 2.8, matStoneLight, interiorGroup, { cast: false });
  }

  // B. GALERIE DENON & SALLE DES ÉTATS (lx ∈ [-106, -44], lz ∈ [+84, +112])
  {
    const gx = -75;
    const gz = 98;
    // Sol parquet Versailles chêne chaud + allée marbre d'entrée depuis le Pavillon Denon
    addBox(62, 0.24, 28, gx, 0.18, gz, matParquet, interiorGroup, { cast: false });
    addBox(12, 0.26, 12, gx, 0.19, 82, matHallStone, interiorGroup, { cast: false });

    // Murs intérieurs couverts de vraies toiles de maîtres du Louvre encadrées d'or
    addBox(60, 14.5, 0.6, gx, 7.4, gz + 13.4, matGalleryWall, interiorGroup, { cast: false, uvRepeatX: 2.5 }); // Mur Sud
    addBox(24, 14.5, 0.6, gx - 18, 7.4, gz - 13.4, matGalleryWall, interiorGroup, { cast: false, uvRepeatX: 1.0 }); // Mur Nord-Ouest
    addBox(24, 14.5, 0.6, gx + 18, 7.4, gz - 13.4, matGalleryWall, interiorGroup, { cast: false, uvRepeatX: 1.0 }); // Mur Nord-Est
    addBox(12.2, 14.5, 0.6, gx, 7.4, gz - 13.4, matMonaWall, interiorGroup, { cast: false }); // Mur central Nord portant Les Noces de Cana
    addBox(0.6, 14.5, 27, gx - 30.2, 7.4, gz, matGalleryWall, interiorGroup, { cast: false, uvRepeatX: 1.0 }); // Mur Ouest
    addBox(0.6, 14.5, 27, gx + 30.2, 7.4, gz, matGalleryWall, interiorGroup, { cast: false, uvRepeatX: 1.0 }); // Mur Est

    // Colonnade intérieure & corniches dorées de la Grande Galerie (sans colonne devant Les Noces de Cana !)
    for (let cx = gx - 26; cx <= gx + 26; cx += 13) {
      if (Math.abs(cx - gx) > 2) {
        addCyl(0.42, 0.48, 12.6, 10, cx, 6.5, gz - 12.2, matStoneLight, interiorGroup, { cast: false });
      }
      addCyl(0.42, 0.48, 12.6, 10, cx, 6.5, gz + 12.2, matStoneLight, interiorGroup, { cast: false });
    }
    addBox(60.5, 0.85, 27.4, gx, 14.6, gz, matGold, interiorGroup, { cast: false });

    // 1. LA JOCONDE (MONA LISA — Léonard de Vinci, ~1503, vraie photo HD C2RMF au ratio exact 53×77 cm !)
    const monaZ = gz + 5.0;
    addBox(12.5, 9.2, 1.6, gx, 4.8, monaZ, matMonaWall, interiorGroup, { cast: false });
    addBox(12.9, 0.45, 1.9, gx, 9.5, monaZ, matStoneLight, interiorGroup, { cast: false });
    // Caisson support bois sombre + toile HD orientée vers les visiteurs (-Z) sans déformation
    addBox(2.22, 3.28, 0.14, gx, 3.68, monaZ - 0.88, matBronzeLead, interiorGroup, { cast: false });
    const monaCanvas = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 3.22), matMonaLisa);
    monaCanvas.position.set(gx, 3.68, monaZ - 0.96);
    monaCanvas.rotation.y = Math.PI;
    monaCanvas.userData.noMerge = true;
    interiorGroup.add(monaCanvas);
    // Double cadre Renaissance doré sculpté en relief autour de La Joconde
    addBox(2.54, 0.18, 0.24, gx, 5.36, monaZ - 0.94, matGold, interiorGroup, { cast: false });
    addBox(2.54, 0.18, 0.24, gx, 2.00, monaZ - 0.94, matGold, interiorGroup, { cast: false });
    addBox(0.18, 3.54, 0.24, gx - 1.18, 3.68, monaZ - 0.94, matGold, interiorGroup, { cast: false });
    addBox(0.18, 3.54, 0.24, gx + 1.18, 3.68, monaZ - 0.94, matGold, interiorGroup, { cast: false });
    // Barrière de velours rouge & potelets en laiton doré
    addBox(5.6, 0.14, 0.14, gx, 1.05, monaZ - 3.4, matVelvetRed, interiorGroup, { cast: false });
    [-2.8, 0, 2.8].forEach((bx) => {
      addCyl(0.06, 0.14, 1.15, 8, gx + bx, 0.65, monaZ - 3.4, matGold, interiorGroup, { cast: false });
    });

    // 2. LES NOCES DE CANA (Paul Véronèse, 1563 — vraie photo HD monumentale au ratio exact en vis-à-vis de La Joconde !)
    addBox(10.5, 7.2, 0.20, gx, 5.2, gz - 12.95, matBronzeLead, interiorGroup, { cast: false });
    const canaCanvas = new THREE.Mesh(new THREE.PlaneGeometry(10.3, 7.0), matCana);
    canaCanvas.position.set(gx, 5.2, gz - 12.83);
    canaCanvas.userData.noMerge = true;
    interiorGroup.add(canaCanvas);
    // Cadre doré monumental autour des Noces de Cana
    addBox(10.8, 0.24, 0.28, gx, 8.82, gz - 12.88, matGold, interiorGroup, { cast: false });
    addBox(10.8, 0.24, 0.28, gx, 1.58, gz - 12.88, matGold, interiorGroup, { cast: false });
    addBox(0.24, 7.48, 0.28, gx - 5.28, 5.2, gz - 12.88, matGold, interiorGroup, { cast: false });
    addBox(0.24, 7.48, 0.28, gx + 5.28, 5.2, gz - 12.88, matGold, interiorGroup, { cast: false });

    // 3. LA VICTOIRE DE SAMOTHRACE (marbre de Paros sculpté + ailes déployées à plumes étagées sur proue de navire rhodien !)
    {
      const vx = gx + 23.0;
      const vz = gz;
      // Marches monumentales de l'Escalier Daru
      for (let s = 0; s < 5; s++) {
        addBox(9.0 - s * 0.4, 0.35, 7.6 - s * 0.5, vx + s * 0.6, 0.35 + s * 0.35, vz, matStoneLight, interiorGroup, { cast: false });
      }
      // Proue de trière rhodienne sculptée (coque à facettes + éperon avant + bancs de rameurs)
      addBox(4.0, 1.95, 2.4, vx + 1.4, 2.95, vz, matStoneDark, interiorGroup, { cast: false });
      addBox(2.2, 1.55, 1.85, vx - 0.85, 2.85, vz, matStoneDark, interiorGroup, { rotZ: 0.24, cast: false });
      addBox(1.5, 0.85, 1.15, vx - 2.05, 2.55, vz, matStoneDark, interiorGroup, { rotZ: 0.42, cast: false });
      addBox(4.3, 0.24, 2.65, vx + 1.3, 3.98, vz, matStoneWarm, interiorGroup, { cast: false });
      // Silhouette féminine hellénistique en marbre blanc (peplos plissé tendu par le vent marin, pas en avant)
      addCyl(0.56, 0.82, 1.25, 12, vx + 0.75, 4.72, vz, matWhiteMarble, interiorGroup, { rotZ: 0.14, cast: false }); // Jupe drapée
      addCyl(0.42, 0.56, 1.15, 12, vx + 0.55, 5.82, vz, matWhiteMarble, interiorGroup, { rotZ: 0.18, cast: false }); // Taille & buste
      addCyl(0.48, 0.38, 0.58, 12, vx + 0.46, 6.52, vz, matWhiteMarble, interiorGroup, { rotZ: 0.12, cast: false }); // Épaules drapées
      addBox(0.55, 1.35, 0.95, vx + 1.18, 4.62, vz + 0.18, matWhiteMarble, interiorGroup, { rotZ: -0.22, cast: false }); // Drapé arrière flottant
      // Grandes ailes déployées en 3 strates courbes de rémiges (gauche & droite)
      [-1, 1].forEach((side) => {
        addBox(0.18, 2.15, 1.25, vx + 1.45, 6.45, vz + side * 0.72, matWhiteMarble, interiorGroup, { rotY: side * -0.44, rotZ: -0.46, cast: false });
        addBox(0.16, 2.55, 1.05, vx + 2.15, 7.15, vz + side * 1.12, matWhiteMarble, interiorGroup, { rotY: side * -0.52, rotZ: -0.62, cast: false });
        addBox(0.14, 1.75, 0.75, vx + 2.65, 7.65, vz + side * 1.38, matWhiteMarble, interiorGroup, { rotY: side * -0.58, rotZ: -0.78, cast: false });
      });
    }

    // 4. LA VÉNUS DE MILO (marbre blanc sur piédestal circulaire, côté Ouest!)
    {
      const mx = gx - 23.0;
      const mz = gz;
      addCyl(1.45, 1.65, 1.85, 16, mx, 1.1, mz, matStoneLight, interiorGroup, { cast: false });
      addCyl(0.32, 0.44, 2.15, 10, mx, 3.05, mz, matWhiteMarble, interiorGroup, { cast: false });
      addCyl(0.22, 0.22, 0.38, 10, mx, 4.35, mz, matWhiteMarble, interiorGroup, { cast: false });
    }
  }

  // --- LUMIÈRES INTÉRIEURES & PROJECTEURS NOCTURNES (activés uniquement en LOD 0 / nuit) ---
  const interiorLights = [];
  const lightSpecs = [
    { pos: [PYR_X, 9.5, PYR_Z], color: 0xffd280, base: 34, night: 98, dist: 58 },      // Cœur lumineux de la Grande Pyramide
    { pos: [-75, 9.0, 99], color: 0xffe4b0, base: 30, night: 72, dist: 48 },           // Salle des États & Joconde
    { pos: [24, 28, -28], color: 0xffd592, base: 0, night: 85, dist: 72 },             // Projecteur nocturne Pavillon de l'Horloge
    { pos: [164, 18, 0], color: 0xffd796, base: 0, night: 95, dist: 85 },              // Projecteur nocturne Colonnade de Perrault
  ];
  lightSpecs.forEach((sp) => {
    const pt = new THREE.PointLight(sp.color, sp.base, sp.dist, 1.4);
    pt.position.set(...sp.pos);
    pt.castShadow = false;
    animGroup.add(pt);
    interiorLights.push({ light: pt, base: sp.base, night: sp.night });
  });

  // Fusion haute performance par matériau (~22 Draw Calls pour TOUT le Palais du Louvre !)
  mergeStaticGroupByMaterial(exteriorGroup);
  mergeStaticGroupByMaterial(interiorGroup);
  mergeStaticGroupByMaterial(envGroup);

  // ==========================================================================
  // 8. COLLIDERS & SOL VISITABLE EN MODE PIÉTON (FPS)
  // ==========================================================================
  const colliders = [];
  const circleColliders = [];

  function addWallCircles(x1, z1, x2, z2, r = 1.4) {
    const len = Math.hypot(x2 - x1, z2 - z1) || 1;
    const steps = Math.max(1, Math.ceil(len / (r * 1.4)));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const wp = louvreLocalToWorld(THREE.MathUtils.lerp(x1, x2, t), 0, THREE.MathUtils.lerp(z1, z2, t));
      circleColliders.push({ x: wp.x, z: wp.z, r });
    }
  }

  // Parois principales de la Pyramide (sauf portail d'entrée Est ouvert !)
  addWallCircles(PYR_X - 17.5, -17.5, PYR_X + 17.5, -17.5, 1.1);
  addWallCircles(PYR_X - 17.5, +17.5, PYR_X + 17.5, +17.5, 1.1);
  addWallCircles(PYR_X - 17.5, -17.5, PYR_X - 17.5, +17.5, 1.1);
  // Piliers de la Cour Carrée & ailes principales (en gardant ouverts les passages Sully, Richelieu & Denon!)
  addWallCircles(61, -78, 64, -12, 6);
  addWallCircles(64, +6, 67, +76, 6);
  addWallCircles(203, -82, 209, +72, 6);
  addWallCircles(-150, -74, -84, -74, 5);
  addWallCircles(-68, -74, 50, -74, 5);
  addWallCircles(-150, 73, -83, 73, 5);
  addWallCircles(-67, 73, 50, 73, 5);
  // Murs de la Salle des États / Joconde
  addWallCircles(-105, 112, -45, 112, 1.5);
  addWallCircles(-105, 84, -105, 112, 1.5);
  addWallCircles(-45, 84, -45, 112, 1.5);
  const monaW = louvreLocalToWorld(-75, 0, 103);
  circleColliders.push({ x: monaW.x, z: monaW.z, r: 2.6 });

  function getFloorHeightAt(wx, wz) {
    const { lx, lz } = worldToLouvreLocal(wx, wz);
    // Intérieur Salle des États / Galerie Denon
    if (lx >= -106 && lx <= -44 && lz >= 82 && lz <= 113) {
      return 0.30;
    }
    // Hall Napoléon sous la Grande Pyramide
    if (lx >= PYR_X - 17.5 && lx <= PYR_X + 17.5 && Math.abs(lz) <= 17.5) {
      return 0.26;
    }
    // Cour Napoléon & Cour Carrée
    if ((lx >= -162 && lx <= 48 && Math.abs(lz) <= 64) || (lx > 48 && lx <= 204 && lz > -74 && lz < 66)) {
      return 0.16;
    }
    return 0.08;
  }

  // ==========================================================================
  // 9. PROLOGUE 360° & 8 POINTS D'INTÉRÊT HISTORIQUES DU MUSÉE DU LOUVRE
  // ==========================================================================
  const makePoi = (spec) => ({
    ...spec,
    markerPos: louvreLocalToWorld(...spec.localMarker),
    cameraPos: louvreLocalToWorld(...spec.localCam),
    target: louvreLocalToWorld(...spec.localTarget),
    fpsPos: louvreLocalToWorld(...spec.localFps),
  });

  const introChapter = {
    id: 'louvre-intro',
    index: 0,
    title: 'Prologue • Le Palais du Louvre & sa Pyramide',
    era: '1190 – 1989 • Huit siècles d’histoire',
    location: '1er arr. • Entre Seine et Rue de Rivoli',
    cameraPos: louvreLocalToWorld(-215, 86, 95),
    target: louvreLocalToWorld(-35, 14, 0),
    orbitCenter: louvreLocalToWorld(-45, 14, 0),
    orbitRadius: 215,
    orbitHeight: 82,
    orbitSpeed: 0.13,
    history:
      "Forteresse médiévale bâtie par Philippe Auguste en 1190, résidence royale de François Ier à Louis XIV puis musée universel dès 1793, le Louvre est le plus grand palais-musée du monde. Ses trois grandes ailes — Sully, Richelieu et Denon — enserrent la Cour Napoléon où rayonne depuis 1989 la Pyramide de verre et d'acier de l'architecte Ieoh Ming Pei.",
    anecdote:
      "Le Palais du Louvre déploie plus de 73 000 m² de galeries d'exposition : il faudrait consacrer plus de 100 jours, à raison de 30 secondes par œuvre, pour admirer les 35 000 chefs-d'œuvre présentés au public !",
  };

  const pois = [
    makePoi({
      id: 'louvre-pyramide',
      index: 1,
      shortTitle: 'Grande Pyramide (I. M. Pei)',
      title: 'La Grande Pyramide de Verre (I. M. Pei)',
      era: '1989 • Verre extra-clair & acier inoxydable',
      location: 'Centre de la Cour Napoléon',
      localMarker: [PYR_X, 23.5, 0],
      localCam: [PYR_X - 56, 22, 42],
      localTarget: [PYR_X, 11, 0],
      localFps: [PYR_X + 26, 1.85, 8],
      history:
        "Inaugurée en 1989 dans le cadre du projet du Grand Louvre, la Pyramide de Ieoh Ming Pei culmine à 21,64 mètres pour une base carrée de 35,4 mètres. Sa résille losangée en acier inoxydable et câbles tendus supporte 603 losanges et 70 triangles de verre ultra-clair, encadrée de trois pyramides satellites et sept bassins triangulaires réfléchissants.",
      anecdote:
        "Sa pente exacte de 51° 50' reproduit au degré près les proportions géométriques de la Grande Pyramide de Khéops en Égypte — et l'acier fut tendu comme un gréement de voilier de course par le cabinet Navtec !",
    }),
    makePoi({
      id: 'louvre-hall-napoleon',
      index: 2,
      shortTitle: 'Hall Napoléon & Escalier',
      title: 'Le Hall Napoléon & l’Escalier Hélicoïdal',
      era: '1989 • Intérieur sous la Pyramide',
      location: 'Sous la Grande Pyramide',
      localMarker: [PYR_X, 6.5, 0],
      localCam: [PYR_X + 12.5, 5.2, -9.5],
      localTarget: [PYR_X - 2.0, 4.2, 1.5],
      localFps: [PYR_X + 11.0, 1.85, -3.5],
      history:
        "Sous la voûte cristalline de la Pyramide s'ouvre le lumineux Hall Napoléon en pierre blonde de Chassagne. Véritable carrefour souterrain reliant les trois ailes du musée (Denon, Richelieu et Sully), il s'organise autour d'un spectaculaire escalier hélicoïdal autoportant enroulé autour d'un ascenseur cylindrique ouvert à piston central.",
      anecdote:
        "I. M. Pei exigea une pierre calcaire de Bourgogne si précise que la carrière de Chassagne dut être rouverte spécialement pour harmoniser la teinte blonde du Hall avec les façades historiques de la Cour Napoléon !",
    }),
    makePoi({
      id: 'louvre-cour-napoleon',
      index: 3,
      shortTitle: 'Cour Napoléon & Louis XIV',
      title: 'La Cour Napoléon & Louis XIV à cheval',
      era: '1852 – 1857 • Second Empire (Visconti & Lefuel)',
      location: 'Parvis Ouest & Ailes Richelieu / Denon',
      localMarker: [PYR_X - 42, 10.5, 4],
      localCam: [-156, 34, -42],
      localTarget: [-58, 15, 0],
      localFps: [-126, 1.85, 14],
      history:
        "Achevée sous Napoléon III par les architectes Visconti et Lefuel, la Cour Napoléon unit enfin le vieux Louvre au palais des Tuileries. Ses façades richement sculptées alignent les statues de 86 hommes illustres de France, tandis que la copie en plomb de la statue équestre de Louis XIV par Le Bernin marque l'origine de l'Axe Historique parisien.",
      anecdote:
        "Regardez bien l'alignement depuis Louis XIV : la statue est volontairement tournée de 6 degrés vers la droite pour viser l'Arc du Carrousel, l'Obélisque de la Concorde, les Champs-Élysées, l'Arc de Triomphe et la Grande Arche de La Défense !",
    }),
    makePoi({
      id: 'louvre-pavillon-horloge',
      index: 4,
      shortTitle: 'Pavillon de l’Horloge & Cour Carrée',
      title: 'Pavillon de l’Horloge & Cour Carrée',
      era: '1546 – 1660 • Renaissance (Lescot & Lemercier)',
      location: 'Aile Sully • Cœur historique du palais',
      localMarker: [63, 34, -3],
      localCam: [2, 28, -34],
      localTarget: [71, 20, -3],
      localFps: [34, 1.85, -2],
      history:
        "Le Pavillon de l'Horloge (ou Pavillon Sully), élevé par Jacques Lemercier sous Louis XIII, forme la charnière solennelle entre la Cour Napoléon et la Cour Carrée. Son grand passage à trois arches ouvre sur la plus harmonieuse cour Renaissance et Classique de Paris, quatre fois plus vaste que le château médiéval d'origine.",
      anecdote:
        "À l'étage supérieur, huit monumentales cariatides sculptées par Jacques Sarrazin soutiennent le fronton et le grand dôme quadrangulaire en ardoise d'Angers — un chef-d'œuvre qui inspira toute l'architecture royale française.",
    }),
    makePoi({
      id: 'louvre-colonnade-perrault',
      index: 5,
      shortTitle: 'Colonnade de Perrault',
      title: 'La Colonnade de Perrault',
      era: '1667 – 1674 • Classicisme français (Louis XIV)',
      location: 'Façade Est • Face à Saint-Germain-l’Auxerrois',
      localMarker: [216, 24, -5],
      localCam: [268, 28, 42],
      localTarget: [209, 15, -5],
      localFps: [234, 1.85, 12],
      history:
        "Commandée par Louis XIV et Colbert après le rejet du projet baroque du Bernin, la Colonnade Est (173 m de long) est le manifeste absolu du classicisme français. Vingt-huit paires de colonnes corinthiennes cannelées s'y détachent sur une galerie profondément ombrée, surmontées d'un fronton triangulaire et d'une balustrade continue à l'italienne.",
      anecdote:
        "Les douves sèches creusées en 1964 sur ordre d'André Malraux ont enfin révélé le vrai soubassement de 7 mètres qu'avait dessiné Claude Perrault — enterré pendant près de trois siècles !",
    }),
    makePoi({
      id: 'louvre-joconde',
      index: 6,
      shortTitle: 'Salle des États • La Joconde',
      title: 'Salle des États : La Joconde & Véronèse',
      era: '1503 – 1563 • Chefs-d’œuvre de la Renaissance',
      location: 'Intérieur • Aile Denon (1er niveau)',
      localMarker: [-75, 6.2, 102],
      localCam: [-75, 3.8, 92.5],
      localTarget: [-75, 3.6, 103],
      localFps: [-75, 1.85, 95],
      history:
        "Cœur battant de l'Aile Denon, la Salle des États abrite le tableau le plus célèbre au monde : le portrait de Lisa Gherardini — La Joconde — peint par Léonard de Vinci entre 1503 et 1519 et acquis par François Ier. Juste en face s'étend la plus grande toile du Louvre : Les Noces de Cana de Véronèse (67 m²).",
      anecdote:
        "Volée en 1911 par un vitrier italien qui la cacha deux ans à Florence, La Joconde est aujourd'hui protégée par une vitre blindée anti-reflet et climatisée en permanence à 20 °C et 50 % d'humidité !",
    }),
    makePoi({
      id: 'louvre-samothrace-venus',
      index: 7,
      shortTitle: 'Victoire de Samothrace & Vénus',
      title: 'La Victoire de Samothrace & la Vénus de Milo',
      era: 'IIe siècle av. J.-C. • Antiquités grecques',
      location: 'Intérieur • Escalier Daru & Galerie Denon',
      localMarker: [-52, 7.2, 98],
      localCam: [-64, 5.2, 92],
      localTarget: [-52, 4.8, 98],
      localFps: [-61, 1.85, 98],
      history:
        "Dressée sur la proue d'un navire de guerre rhodien au sommet de l'Escalier Daru, la Victoire ailée de Samothrace (vers 190 av. J.-C.) semble fendre le vent marin dans son drapé de marbre de Paros. À l'autre extrémité de la galerie, la Vénus de Milo (Aphrodite) incarne l'idéal sculptural hellénistique.",
      anecdote:
        "Découverte brisée en plus de cent fragments sur l'île grecque de Samothrace en 1863, la Victoire ne retrouva sa main droite qu'en 1950 lors de nouvelles fouilles !",
    }),
    makePoi({
      id: 'louvre-flore-marsan',
      index: 8,
      shortTitle: 'Pavillons Flore, Marsan & Carrousel',
      title: 'Pavillons de Flore & de Marsan • Axe Historique',
      era: 'XVIe – XIXe s. • Ouverture vers les Tuileries',
      location: 'Façade Ouest & Jardins du Carrousel',
      localMarker: [-436, 40, 140],
      localCam: [-500, 66, 190],
      localTarget: [-145, 16, 10],
      localFps: [-176, 1.85, 22],
      history:
        "Flanquant l'ouverture monumentale vers l'Arc de Triomphe du Carrousel et le Jardin des Tuileries, le Pavillon de Flore (au bord de la Seine) et le Pavillon de Marsan (côté Rue de Rivoli) marquent les extrémités des anciennes ailes qui reliaient le Louvre au palais des Tuileries, disparu dans l'incendie de la Commune en 1871.",
      anecdote:
        "Depuis la disparition du palais des Tuileries, la perspective de l'Axe Historique s'étend sans obstacle sur plus de 8 kilomètres en ligne droite — du Pavillon de l'Horloge jusqu'à la Grande Arche de La Défense !",
    }),
  ];

  // ==========================================================================
  // 10. LOD 3 NIVEAUX & ANIMATION (JETS D'EAU + ILLUMINATION NOCTURNE PYRAMIDE)
  // ==========================================================================
  let elapsed = 0;
  let currentLod = 0;

  function setLodLevel(level, camDist = 200) {
    currentLod = level;
    interiorGroup.visible = level === 0;
    envGroup.visible = camDist < 2600;
    animGroup.visible = level <= 1;
  }

  function update(dt, nightFactor = 0.1, glassGlow = 0.2, isFocused = false) {
    const clampedDt = Math.min(dt, 0.05);
    elapsed += clampedDt;

    // 1. Scintillement & pulsation douce des 24 jets d'eau autour de la Grande Pyramide
    if (currentLod <= 1) {
      for (let i = 0; i < waterJets.length; i++) {
        const j = waterJets[i];
        const pulse = 0.84 + Math.sin(elapsed * 4.2 + j.phase) * 0.16;
        j.mesh.scale.set(0.92 + (pulse - 0.84) * 0.4, pulse, 0.92 + (pulse - 0.84) * 0.4);
      }
    }

    // 2. Illumination nocturne magique de la Grande Pyramide, des verrières & des candélabres
    const glow = Math.max(0, (nightFactor - 0.22) / 0.78);
    matPyramideGlass.emissiveIntensity = 0.08 + Math.max(glassGlow, glow) * 0.72;
    matSkylightGlass.emissiveIntensity = 0.08 + glow * 0.62;
    matLampGlow.emissiveIntensity = 0.25 + glow * 1.75;
    matGold.emissiveIntensity = 0.12 + glow * 0.34;
    matPoolWater.emissiveIntensity = 0.15 + glow * 0.32;

    const showLights = currentLod === 0 && (isFocused || glow > 0.12);
    for (let i = 0; i < interiorLights.length; i++) {
      const item = interiorLights[i];
      const active = i < 2 ? showLights : currentLod === 0 && glow > 0.06;
      item.light.visible = active;
      if (active) {
        item.light.intensity = item.base + glow * item.night;
      }
    }
  }

  return {
    id: 'louvre',
    name: 'Musée du Louvre',
    root,
    colliders,
    circleColliders,
    worldBounds: {
      minX: LOUVRE_WORLD_POS.x - 500,
      maxX: LOUVRE_WORLD_POS.x + 270,
      minZ: LOUVRE_WORLD_POS.z - 330,
      maxZ: LOUVRE_WORLD_POS.z + 270,
    },
    fpsSpawnPos: louvreLocalToWorld(PYR_X + 26, 1.85, 8),
    fpsSpawnTarget: louvreLocalToWorld(PYR_X, 11, 0),
    getFloorHeightAt,
    setLodLevel,
    introChapter,
    pois,
    update,
  };
}
