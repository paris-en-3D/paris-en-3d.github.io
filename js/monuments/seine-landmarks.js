import * as THREE from 'three';
import { gpsToMeters } from '../paris-data.js';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * MONUMENTS RIVERAINS HAUTE FIDÉLITÉ DE LA SEINE (ÉCHELLE RÉELLE 1:1 GPS)
 * Conçus pour être admirés de près depuis la croisière Bateau-Mouche :
 *  1. La Conciergerie (Quai de l'Horloge, Île de la Cité)
 *     - Façade gothique à contreforts, baies en ogive & créneaux/mâchicoulis
 *     - 4 tours emblématiques : Tour de l'Horloge carrée (cadran bleu & or
 *       1371 + flèche dorée) et 3 tours rondes à poivrières (Bonbec, Argent, César)
 *  2. L'Institut de France (23 Quai de Conti, face au Pont des Arts)
 *     - Ailes incurvées en demi-lune à colonnade embrassant le parvis
 *     - Pavillon central à portique corinthien & fronton triangulaire
 *     - Tambour octogonal fenestré & célèbre Coupole côtelée vert-de-gris & or
 *  3. L'Assemblée Nationale — Palais Bourbon (Quai d'Orsay, face Concorde)
 *     - Grand escalier cérémoniel & 6 statues allégoriques sur piédestaux
 *     - Péristyle néoclassique à 12 colonnes corinthiennes & fronton sculpté
 *     - Pavillons latéraux à corniche, balustrade & drapeau tricolore animé
 *  4. Mise en lumière nocturne dorée pilotée par update(dt, nightFactor)
 * ============================================================================
 */

// ----------------------------------------------------------------------------
// TEXTURES PROCÉDURALES
// ----------------------------------------------------------------------------

function createLimestoneTexture() {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e5d8bf';
  ctx.fillRect(0, 0, w, h);

  const rowH = 32;
  const colW = 64;
  for (let row = 0; row < h / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= w / colW; col++) {
      const x = col * colW + off;
      const y = row * rowH;
      const v = ((row * 17 + col * 31) & 15) - 7;
      ctx.fillStyle = `rgb(${228 + v}, ${214 + v}, ${188 + v})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
  }

  ctx.strokeStyle = 'rgba(122, 104, 78, 0.24)';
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
  tex.repeat.set(3, 2);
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

  ctx.fillStyle = '#384352';
  ctx.fillRect(0, 0, s, s);

  const rowH = 16;
  const colW = 24;
  for (let row = 0; row < s / rowH; row++) {
    const off = (row % 2) * (colW * 0.5);
    for (let col = -1; col <= s / colW; col++) {
      const v = ((row * 13 + col * 23) & 15) - 7;
      ctx.fillStyle = `rgb(${54 + v}, ${65 + v}, ${80 + v})`;
      ctx.fillRect(col * colW + off + 1, row * rowH + 1, colW - 2, rowH - 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Cadran historique bleu royal & or de la Tour de l'Horloge (1371, Germain Pilon)
 */
function createHorlogeClockTexture() {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Fond bleu de France profond semé d'étoiles / fleurs de lys dorées
  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.52);
  bg.addColorStop(0, '#1a4282');
  bg.addColorStop(0.7, '#112e60');
  bg.addColorStop(1, '#0b1e42');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Semis de motifs dorés dans les écoinçons
  ctx.fillStyle = '#e6bd54';
  for (let gy = 36; gy < size; gy += 64) {
    for (let gx = 36; gx < size; gx += 64) {
      const dist = Math.hypot(gx - cx, gy - cy);
      if (dist > 190 || dist < 135) {
        ctx.beginPath();
        ctx.arc(gx, gy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(gx - 2, gy - 11, 4, 22);
        ctx.fillRect(gx - 8, gy - 2, 16, 4);
      }
    }
  }

  // Cadre extérieur doré carré + cercle gradué
  ctx.strokeStyle = '#f0ca63';
  ctx.lineWidth = 22;
  ctx.strokeRect(14, 14, size - 28, size - 28);

  ctx.strokeStyle = '#c89b32';
  ctx.lineWidth = 6;
  ctx.strokeRect(32, 32, size - 64, size - 64);

  // Anneau horaire doré
  const rOuter = 204;
  const rInner = 148;
  ctx.beginPath();
  ctx.arc(cx, cy, rOuter, 0, Math.PI * 2);
  ctx.strokeStyle = '#f5d26e';
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, rInner, 0, Math.PI * 2);
  ctx.strokeStyle = '#dfb54c';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Chiffres romains dorés
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#ffe182';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    const rx = cx + Math.cos(a) * 176;
    const ry = cy + Math.sin(a) * 176;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(a + Math.PI * 0.5);
    ctx.fillText(numerals[i], 0, 0);
    ctx.restore();
  }

  // Soleil rayonnant central doré
  ctx.fillStyle = '#f3cb60';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rTip = i % 2 === 0 ? 128 : 96;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a - 0.08) * 34, cy + Math.sin(a - 0.08) * 34);
    ctx.lineTo(cx + Math.cos(a) * rTip, cy + Math.sin(a) * rTip);
    ctx.lineTo(cx + Math.cos(a + 0.08) * 34, cy + Math.sin(a + 0.08) * 34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdf7e';
  ctx.fill();

  // Aiguilles dorées (10h10 royale)
  const drawHand = (angle, len, width) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = '#fff0b2';
    ctx.strokeStyle = '#8b6214';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-width, 24);
    ctx.lineTo(0, -len);
    ctx.lineTo(width, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };
  drawHand(-Math.PI * 0.34, 128, 10);
  drawHand(Math.PI * 0.33, 178, 7);

  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#fff2be';
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTricolorFlagTexture() {
  if (typeof document === 'undefined') return null;
  const w = 256;
  const h = 160;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#002654';
  ctx.fillRect(0, 0, w / 3, h);
  ctx.fillStyle = '#f7f7f5';
  ctx.fillRect(w / 3, 0, w / 3, h);
  ctx.fillStyle = '#ce1126';
  ctx.fillRect((w * 2) / 3, 0, w / 3 + 1, h);

  // Léger grain textile
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.14)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.06)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.06)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ----------------------------------------------------------------------------
// HELPERS GÉOMÉTRIQUES STATIQUES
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

/**
 * Prisme triangulaire (fronton classique ou toiture à deux pans)
 * Base centrée en (0, 0, 0), crête à y = height.
 * axis = 'z' : faîtage le long de Z (fronton face à -Z / +Z)
 * axis = 'x' : faîtage le long de X (toit long parallèle à X)
 */
function createGablePrismGeometry(width, height, depth, axis = 'z') {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const pos = [];
  const uv = [];

  const pushTri = (a, b, c) => {
    pos.push(...a, ...b, ...c);
    uv.push(0, 0, 1, 0, 0.5, 1);
  };
  const pushQuad = (a, b, c, d) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };

  if (axis === 'z') {
    const fl = [-hw, 0, -hd];
    const fr = [hw, 0, -hd];
    const ft = [0, height, -hd];
    const bl = [-hw, 0, hd];
    const br = [hw, 0, hd];
    const bt = [0, height, hd];

    // Face avant (-Z) & arrière (+Z)
    pushTri(fr, fl, ft);
    pushTri(bl, br, bt);
    // Deux rampants
    pushQuad(fl, bl, bt, ft);
    pushQuad(br, fr, ft, bt);
    // Dessous
    pushQuad(fl, fr, br, bl);
  } else {
    const lf = [-hw, 0, -hd];
    const lb = [-hw, 0, hd];
    const lt = [-hw, height, 0];
    const rf = [hw, 0, -hd];
    const rb = [hw, 0, hd];
    const rt = [hw, height, 0];

    // Pignons gauche (-X) & droite (+X)
    pushTri(lf, lb, lt);
    pushTri(rb, rf, rt);
    // Deux pans
    pushQuad(rf, lf, lt, rt);
    pushQuad(lb, rb, rt, lt);
    // Dessous
    pushQuad(lf, rf, rb, lb);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function addGable(parent, width, height, depth, x, y, z, mat, axis = 'z') {
  const m = new THREE.Mesh(createGablePrismGeometry(width, height, depth, axis), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * Colonne corinthienne classique (socle + base attique + fût + chapiteau doré + tailloir)
 */
function addCorinthianColumn(parent, x, baseY, z, shaftH, radius, mats) {
  addBox(parent, radius * 2.75, 0.75, radius * 2.75, x, baseY + 0.375, z, mats.lightStone);
  addCyl(parent, radius * 1.18, radius * 1.32, 0.55, 12, x, baseY + 1.02, z, mats.lightStone);
  addCyl(parent, radius * 0.90, radius, shaftH, 14, x, baseY + 1.3 + shaftH * 0.5, z, mats.lightStone);
  addCyl(parent, radius * 1.35, radius * 0.92, 1.15, 12, x, baseY + 1.3 + shaftH + 0.55, z, mats.gold);
  addBox(parent, radius * 2.55, 0.42, radius * 2.55, x, baseY + 1.3 + shaftH + 1.25, z, mats.lightStone);
}

/**
 * Statue classique stylisée sur piédestal (assise ou debout)
 */
function addClassicalStatue(parent, x, y, z, mats, seated = true, scale = 1.0) {
  const pedH = seated ? 3.6 * scale : 3.2 * scale;
  addBox(parent, 2.7 * scale, 0.55 * scale, 2.7 * scale, x, y + 0.275 * scale, z, mats.darkStone);
  addBox(parent, 2.2 * scale, pedH, 2.2 * scale, x, y + 0.55 * scale + pedH * 0.5, z, mats.lightStone);
  addBox(parent, 2.55 * scale, 0.45 * scale, 2.55 * scale, x, y + 0.55 * scale + pedH + 0.225 * scale, z, mats.lightStone);

  const sy = y + 0.55 * scale + pedH + 0.45 * scale;
  if (seated) {
    // Siège / trône drapé + buste + tête
    addBox(parent, 1.35 * scale, 1.35 * scale, 1.35 * scale, x, sy + 0.68 * scale, z + 0.15 * scale, mats.lightStone);
    addCyl(parent, 0.52 * scale, 0.72 * scale, 1.45 * scale, 10, x, sy + 1.65 * scale, z, mats.lightStone);
    addCyl(parent, 0.34 * scale, 0.36 * scale, 0.55 * scale, 10, x, sy + 2.58 * scale, z, mats.lightStone);
  } else {
    // Figure debout drapée
    addCyl(parent, 0.45 * scale, 0.68 * scale, 2.2 * scale, 10, x, sy + 1.1 * scale, z, mats.lightStone);
    addCyl(parent, 0.36 * scale, 0.42 * scale, 0.9 * scale, 10, x, sy + 2.5 * scale, z, mats.lightStone);
    addCyl(parent, 0.26 * scale, 0.28 * scale, 0.48 * scale, 10, x, sy + 3.18 * scale, z, mats.lightStone);
  }
}

// ----------------------------------------------------------------------------
// 1. LA CONCIERGERIE (Quai de l'Horloge, Île de la Cité)
// ----------------------------------------------------------------------------

function buildConciergerie(mats) {
  const root = new THREE.Group();
  root.name = 'SeineLandmark_Conciergerie';

  // Ancrage exact 1:1 sur le vrai Quai de l'Horloge OSM (48.85641°N, 2.34552°E)
  // Rotation -0.421 rad : axe -Z face au Grand Bras de la Seine (Rive Droite),
  // alignant la façade gothique et les 4 tours au mètre près sur le quai réel.
  const origin = gpsToMeters(48.85641, 2.34552);
  root.position.set(origin.x, 0, origin.z);
  root.rotation.y = -0.421;

  // --- Corps gothique principal sur le Quai de l'Horloge (lx = -54 .. +50, face Seine lz = -2.2) ---
  // Socle médiéval rustiqué au niveau du quai
  addBox(root, 108, 5.2, 20.6, -2, 2.6, 8.1, mats.darkStone);
  // Élévation gothique principale en pierre de taille
  addBox(root, 107, 16.8, 19.8, -2, 13.6, 8.1, mats.limestone);
  // Bandeaux horizontaux gothiques
  addBox(root, 108.4, 0.65, 20.4, -2, 5.35, 8.0, mats.lightStone);
  addBox(root, 108.4, 0.55, 20.2, -2, 19.9, 8.0, mats.lightStone);

  // Toiture ardoise à forte pente + crête dorée + cheminées gothiques
  addGable(root, 106, 9.4, 19.8, -2, 22.0, 8.1, mats.slate, 'x');
  addBox(root, 105.5, 0.55, 0.35, -2, 31.45, 8.1, mats.gold);
  [-38, -14, 14, 36].forEach((cx) => {
    addBox(root, 2.2, 6.2, 2.2, cx, 29.8, 9.5, mats.limestone);
    addBox(root, 2.6, 0.55, 2.6, cx, 33.1, 9.5, mats.lightStone);
  });

  // Chemin de ronde à mâchicoulis et créneaux sur toute la façade Seine (lz = -2.2)
  addBox(root, 107.6, 0.9, 1.25, -2, 20.9, -2.05, mats.lightStone);
  for (let bx = -54; bx <= 49; bx += 2.3) {
    // Corbeaux de mâchicoulis
    addBox(root, 0.55, 1.15, 0.95, bx, 20.1, -2.05, mats.darkStone);
    // Merlons crénelés
    addBox(root, 1.35, 1.35, 0.85, bx, 22.05, -2.15, mats.lightStone);
  }

  // Contreforts gothiques étagés + baies en ogive le long de la façade Seine
  const bayCenters = [-42.5, -33.5, -24.5, -7.5, 9.5, 18.0, 26.5, 35.0, 43.5];
  const buttressXs = [-47.0, -38.0, -29.0, -20.2, 5.2, 13.75, 22.25, 30.75, 39.25, 47.5];

  buttressXs.forEach((bx) => {
    // Contrefort à trois ressauts
    addBox(root, 1.45, 9.5, 1.5, bx, 4.75, -2.4, mats.limestone);
    addBox(root, 1.25, 7.5, 1.15, bx, 13.0, -2.25, mats.limestone);
    addBox(root, 1.05, 5.2, 0.85, bx, 19.0, -2.1, mats.lightStone);
    // Pinacle gothique couronnant le contrefort
    addCone(root, 0.65, 2.6, 4, bx, 23.8, -2.1, mats.lightStone, Math.PI * 0.25);
  });

  bayCenters.forEach((wx) => {
    // Arc en ogive de cave au niveau du quai
    addBox(root, 3.2, 3.2, 0.45, wx, 2.3, -2.35, mats.darkStone);
    // Haute fenêtre gothique à meneau central et tête en ogive
    addBox(root, 3.6, 10.2, 0.55, wx, 12.2, -1.85, mats.lightStone);
    addBox(root, 2.8, 9.2, 0.35, wx, 12.0, -1.98, mats.windowGlow);
    // Meneau vertical et traverse en pierre
    addBox(root, 0.28, 9.2, 0.45, wx, 12.0, -2.08, mats.lightStone);
    addBox(root, 2.8, 0.28, 0.45, wx, 12.6, -2.08, mats.lightStone);
    // Tête en arc brisé (deux voussoirs inclinés) + larmier
    addBox(root, 2.0, 0.45, 0.65, wx - 0.82, 17.2, -2.08, mats.lightStone, 0, 0, 0.68);
    addBox(root, 2.0, 0.45, 0.65, wx + 0.82, 17.2, -2.08, mats.lightStone, 0, 0, -0.68);
    // Lucarne gothique sur le toit ardoise au-dessus de la baie
    if (wx !== -7.5) {
      addBox(root, 2.4, 3.2, 2.2, wx, 24.4, 0.3, mats.lightStone);
      addBox(root, 1.4, 2.2, 0.35, wx, 24.2, -0.82, mats.windowGlow);
      addGable(root, 2.9, 2.3, 2.4, wx, 26.0, 0.3, mats.lightStone, 'z');
      addCone(root, 0.22, 1.5, 6, wx, 29.0, -0.7, mats.gold);
    }
  });

  // Grand porche gothique entre Tour d'Argent (-14.5) et Tour de César (-0.5)
  addBox(root, 6.4, 8.2, 1.2, -7.5, 4.1, -2.15, mats.lightStone);
  addBox(root, 4.2, 6.2, 0.6, -7.5, 3.1, -2.55, mats.darkStone);
  addGable(root, 7.0, 4.2, 1.3, -7.5, 8.2, -2.15, mats.lightStone, 'z');

  // --- 3 Tours rondes médiévales à toits en poivrière (positions exactes OSM Quai de l'Horloge) ---
  const roundTowers = [
    { name: 'Bonbec', lx: -52.5, lz: -3.8, r: 5.35, h: 27.5, coneH: 12.6, crenelated: true },
    { name: 'Argent', lx: -14.5, lz: -5.2, r: 5.55, h: 28.5, coneH: 13.2, crenelated: false },
    { name: 'Cesar',  lx: -0.5,  lz: -5.2, r: 5.55, h: 28.5, coneH: 13.2, crenelated: false },
  ];

  roundTowers.forEach((tw) => {
    const tg = new THREE.Group();
    tg.position.set(tw.lx, 0, tw.lz);

    // Soubassement taluté en pierre sombre
    addCyl(tg, tw.r * 1.02, tw.r * 1.14, 5.2, 18, 0, 2.6, 0, mats.darkStone);
    // Fût cylindrique gothique en pierre calcaire
    addCyl(tg, tw.r, tw.r * 1.03, tw.h - 5.2, 18, 0, 5.2 + (tw.h - 5.2) * 0.5, 0, mats.limestone);
    // Bandeaux moulurés ceinturant la tour
    [5.3, 13.5, 21.5].forEach((by) => {
      addCyl(tg, tw.r * 1.05, tw.r * 1.05, 0.52, 18, 0, by, 0, mats.lightStone);
    });

    // Étages de fenêtres lancettes orientées vers la Seine
    [9.5, 17.5, 24.0].forEach((wy) => {
      [-0.55, 0, 0.55].forEach((ang) => {
        const sx = Math.sin(ang) * (tw.r + 0.08);
        const sz = -Math.cos(ang) * (tw.r + 0.08);
        addBox(tg, 1.35, 3.1, 0.4, sx, wy, sz, mats.lightStone, 0, -ang, 0);
        addBox(tg, 0.85, 2.45, 0.45, sx, wy, sz, mats.windowGlow, 0, -ang, 0);
      });
    });

    // Couronne de mâchicoulis & parapet
    addCyl(tg, tw.r * 1.15, tw.r * 1.03, 1.6, 18, 0, tw.h + 0.4, 0, mats.lightStone);
    const corbelCount = 16;
    for (let i = 0; i < corbelCount; i++) {
      const a = (i / corbelCount) * Math.PI * 2;
      const cx = Math.sin(a) * (tw.r * 1.06);
      const cz = -Math.cos(a) * (tw.r * 1.06);
      addBox(tg, 0.52, 1.2, 0.72, cx, tw.h - 0.55, cz, mats.darkStone, 0, -a, 0);
      if (tw.crenelated && i % 2 === 0) {
        addBox(tg, 1.15, 1.35, 0.72, cx * 1.05, tw.h + 1.85, cz * 1.05, mats.lightStone, 0, -a, 0);
      }
    }

    // Haute poivrière conique en ardoise + lucarnes + épi de faîtage doré
    const coneBaseY = tw.h + 1.2;
    addCone(tg, tw.r * 1.16, tw.coneH, 18, 0, coneBaseY + tw.coneH * 0.5, 0, mats.slate);
    [-0.5, 0.5].forEach((ang) => {
      const lx = Math.sin(ang) * (tw.r * 0.72);
      const lz = -Math.cos(ang) * (tw.r * 0.72);
      addBox(tg, 1.3, 2.2, 1.5, lx, coneBaseY + 2.8, lz, mats.lightStone, 0, -ang, 0);
      addBox(tg, 0.75, 1.5, 0.25, lx * 1.14, coneBaseY + 2.8, lz * 1.14, mats.windowGlow, 0, -ang, 0);
    });
    addCyl(tg, 0.1, 0.26, 3.6, 8, 0, coneBaseY + tw.coneH + 1.6, 0, mats.gold);
    addCyl(tg, 0.42, 0.42, 0.55, 8, 0, coneBaseY + tw.coneH + 0.55, 0, mats.gold);

    root.add(tg);
  });

  // --- Tour de l'Horloge (carrée, angle NE, Quai de l'Horloge / Bd du Palais) ---
  {
    const th = new THREE.Group();
    th.position.set(53.5, 0, -3.5);

    // Soubassement + fût carré massif (11.2 m × 11.2 m × 34.5 m)
    addBox(th, 11.8, 5.2, 11.8, 0, 2.6, 0, mats.darkStone);
    addBox(th, 11.0, 29.3, 11.0, 0, 19.85, 0, mats.limestone);

    // Contreforts d'angle et bandeaux sculptés
    [[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]].forEach(([cx, cz]) => {
      addBox(th, 1.5, 32.0, 1.5, cx, 16.0, cz, mats.lightStone);
      addCone(th, 0.82, 3.0, 4, cx, 35.6, cz, mats.lightStone, Math.PI * 0.25);
    });
    [5.4, 15.2, 26.8, 34.2].forEach((by) => {
      addBox(th, 11.9, 0.65, 11.9, 0, by, 0, mats.lightStone);
    });

    // Baies gothiques supérieures du beffroi (4 faces)
    [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5].forEach((rot) => {
      const bg = new THREE.Group();
      bg.rotation.y = rot;
      [-2.1, 2.1].forEach((ox) => {
        addBox(bg, 1.65, 4.4, 0.45, ox, 30.6, -5.55, mats.lightStone);
        addBox(bg, 1.1, 3.6, 0.52, ox, 30.5, -5.62, mats.windowGlow);
      });
      th.add(bg);
    });

    // Cadran monumental bleu & or (1371) sur la face Seine (-Z) ET la face Bd du Palais (+X)
    const addHorlogeDial = (rotY) => {
      const dg = new THREE.Group();
      dg.rotation.y = rotY;
      // Encadrement Renaissance sculpté en pierre et or (Germain Pilon)
      addBox(dg, 6.2, 7.8, 0.7, 0, 20.8, -5.75, mats.lightStone);
      addBox(dg, 5.1, 5.1, 0.55, 0, 21.0, -5.98, mats.gold);
      // Cadran bleu royal & or
      addBox(dg, 4.5, 4.5, 0.25, 0, 21.0, -6.18, mats.clockFace);
      // Fronton doré & couronne sommitale
      addGable(dg, 6.5, 2.2, 0.85, 0, 24.7, -5.85, mats.gold, 'z');
      addCyl(dg, 0.35, 0.65, 1.2, 8, 0, 27.2, -5.85, mats.gold);
      // Cartouche inférieur doré
      addBox(dg, 4.4, 1.0, 0.45, 0, 17.6, -5.95, mats.gold);
      th.add(dg);
    };
    addHorlogeDial(0);               // Face Nord (-Z, Seine / Quai de l'Horloge)
    addHorlogeDial(-Math.PI * 0.5);  // Face Est (+X, Boulevard du Palais)

    // Toit pavillon pyramidal en ardoise + lanternon octogonal doré & flèche (52.5 m)
    addCone(th, 8.1, 11.2, 4, 0, 40.1, 0, mats.slate, Math.PI * 0.25);
    addCyl(th, 1.55, 1.85, 4.2, 8, 0, 46.8, 0, mats.gold);
    addCyl(th, 1.05, 1.05, 2.2, 8, 0, 47.0, 0, mats.uplightBulb);
    addCone(th, 1.5, 4.5, 8, 0, 51.1, 0, mats.gold);

    root.add(th);
  }

  return root;
}

// ----------------------------------------------------------------------------
// 2. L'INSTITUT DE FRANCE (23 Quai de Conti, face au Pont des Arts)
// ----------------------------------------------------------------------------

function buildInstitutDeFrance(mats) {
  const root = new THREE.Group();
  root.name = 'SeineLandmark_InstitutDeFrance';

  // Coordonnées exactes paris-data.js (48.85685°N, 2.3370°E) + orientation face au Pont des Arts
  const origin = gpsToMeters(48.85685, 2.3370);
  root.position.set(origin.x, 0, origin.z);
  root.rotation.y = -0.32;

  // Parvis en pierre Place de l'Institut
  addBox(root, 112, 0.32, 54, 0, 0.16, -2, mats.paving, 0, 0, 0, false);

  // --- Pavillon central classique sous la Coupole ---
  addBox(root, 35, 19.4, 29, 0, 9.7, 6.5, mats.limestone);
  addBox(root, 36.2, 1.1, 30.2, 0, 19.6, 6.5, mats.lightStone);

  // Emmarchement + péristyle corinthien hexastyle face à la Seine (-Z)
  for (let s = 0; s < 5; s++) {
    addBox(root, 27.5 + (4 - s) * 0.9, 0.34, 1.1, 0, 0.34 + s * 0.34, -12.6 + s * 0.85, mats.lightStone);
  }
  addBox(root, 27.5, 1.8, 6.2, 0, 0.9, -9.8, mats.darkStone);

  // 6 grandes colonnes corinthiennes + 2 pilastres d'angle
  const colXs = [-11.5, -6.9, -2.3, 2.3, 6.9, 11.5];
  colXs.forEach((cx) => {
    addCorinthianColumn(root, cx, 1.8, -10.2, 12.6, 0.62, mats);
  });
  [-15.2, 15.2].forEach((px) => {
    addBox(root, 1.8, 15.4, 1.5, px, 9.5, -8.3, mats.lightStone);
  });

  // Grand portail cintré central & fenêtres classiques
  addBox(root, 5.4, 9.8, 0.65, 0, 6.7, -8.0, mats.lightStone);
  addBox(root, 4.0, 8.4, 0.45, 0, 6.4, -8.12, mats.windowGlow);
  [-8.5, 8.5].forEach((wx) => {
    addBox(root, 3.0, 6.2, 0.45, wx, 11.8, -8.05, mats.lightStone);
    addBox(root, 2.1, 5.2, 0.5, wx, 11.8, -8.15, mats.windowGlow);
  });

  // Entablement sculpté & grand fronton triangulaire face au Pont des Arts
  addBox(root, 28.4, 2.6, 6.2, 0, 17.2, -9.6, mats.lightStone);
  addBox(root, 29.2, 0.65, 6.8, 0, 18.6, -9.6, mats.lightStone);
  addGable(root, 29.0, 5.4, 5.8, 0, 18.9, -9.6, mats.lightStone, 'z');
  // Tympan sculpté & acrotères dorés
  addGable(root, 23.0, 3.6, 0.55, 0, 19.5, -12.45, mats.limestone, 'z');
  addCyl(root, 0.35, 0.55, 1.6, 8, 0, 25.0, -11.8, mats.gold);
  [-14.2, 14.2].forEach((ax) => {
    addCyl(root, 0.32, 0.48, 1.35, 8, ax, 19.7, -11.8, mats.gold);
  });

  // --- Ailes incurvées en demi-lune (colonnade baroque embrassant la cour) ---
  // Arc centré devant la façade (0, -48), rayon 51 m, de 20° à 52° de chaque côté
  const arcCenterZ = -48;
  const arcRadius = 51;
  const segCount = 5;
  const aStart = 0.35;
  const aEnd = 0.90;

  [-1, 1].forEach((side) => {
    for (let i = 0; i < segCount; i++) {
      const a0 = aStart + (i / segCount) * (aEnd - aStart);
      const a1 = aStart + ((i + 1) / segCount) * (aEnd - aStart);
      const aMid = (a0 + a1) * 0.5;
      const segLen = arcRadius * (a1 - a0) + 1.1;

      const wx = side * Math.sin(aMid) * arcRadius;
      const wz = arcCenterZ + Math.cos(aMid) * arcRadius;

      const wg = new THREE.Group();
      wg.position.set(wx, 0, wz);
      wg.rotation.y = side * aMid;

      // Corps de l'aile courbe + soubassement
      addBox(wg, segLen, 4.4, 15.2, 0, 2.2, 7.2, mats.darkStone);
      addBox(wg, segLen, 12.6, 14.6, 0, 10.7, 7.2, mats.limestone);

      // Colonnade / pilastres corinthiens engagés côté cour (-Z)
      const pOff = segLen * 0.36;
      [-pOff, pOff].forEach((px) => {
        addCyl(wg, 0.42, 0.48, 12.0, 10, px, 10.4, -0.35, mats.lightStone);
        addBox(wg, 1.05, 0.72, 1.05, px, 16.5, -0.35, mats.gold);
      });

      // Baies classiques (rez-de-chaussée cintré + étage noble)
      addBox(wg, 2.6, 3.4, 0.4, 0, 2.4, -0.45, mats.windowGlow);
      addBox(wg, 2.8, 5.8, 0.45, 0, 10.8, -0.22, mats.lightStone);
      addBox(wg, 2.0, 4.9, 0.5, 0, 10.8, -0.35, mats.windowGlow);
      // Fronton de fenêtre
      addBox(wg, 3.0, 0.42, 0.65, 0, 13.9, -0.32, mats.lightStone);

      // Corniche classique + balustrade sommitale + urne
      addBox(wg, segLen + 0.3, 0.95, 15.6, 0, 17.3, 7.2, mats.lightStone);
      addBox(wg, segLen, 1.25, 0.72, 0, 18.4, 0.15, mats.lightStone);
      addCyl(wg, 0.36, 0.28, 1.05, 8, 0, 19.55, 0.15, mats.lightStone);

      // Comble mansardé en ardoise
      addGable(wg, segLen + 0.4, 4.6, 13.8, 0, 17.6, 7.5, mats.slate, 'x');

      root.add(wg);
    }

    // --- 2 Pavillons carrés d'angle (Pavillon des Arts & Pavillon des Quatre-Nations) ---
    const px = side * 44.5;
    const pz = -15.0;
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);

    addBox(pg, 21.4, 4.5, 21.4, 0, 2.25, 0, mats.darkStone);
    addBox(pg, 20.6, 15.1, 20.6, 0, 12.05, 0, mats.limestone);
    // Chaînes d'angle harpées
    [[-10.2, -10.2], [10.2, -10.2], [-10.2, 10.2], [10.2, 10.2]].forEach(([qx, qz]) => {
      addBox(pg, 1.4, 19.4, 1.4, qx, 9.7, qz, mats.lightStone);
    });
    // Baies sur la face Seine (-Z)
    [-5.5, 0, 5.5].forEach((fx) => {
      addBox(pg, 2.5, 5.4, 0.45, fx, 11.6, -10.35, mats.lightStone);
      addBox(pg, 1.8, 4.5, 0.5, fx, 11.6, -10.45, mats.windowGlow);
      addBox(pg, 2.2, 3.2, 0.45, fx, 2.5, -10.75, mats.windowGlow);
    });
    // Corniche, balustrade & grand comble pavillon ardoise + épi doré
    addBox(pg, 22.0, 1.05, 22.0, 0, 19.9, 0, mats.lightStone);
    addBox(pg, 21.2, 1.15, 0.7, 0, 21.0, -10.3, mats.lightStone);
    addCone(pg, 14.8, 9.2, 4, 0, 24.8, 0, mats.slate, Math.PI * 0.25);
    addBox(pg, 3.8, 0.55, 3.8, 0, 29.4, 0, mats.gold);
    addCyl(pg, 0.16, 0.42, 2.6, 8, 0, 30.8, 0, mats.gold);

    root.add(pg);
  });

  // --- Tambour octogonal & célèbre Coupole côtelée vert-de-gris et or (54 m) ---
  const domeZ = 7.0;
  // Socle carré attique sous le tambour
  addBox(root, 26.0, 3.2, 26.0, 0, 21.0, domeZ, mats.lightStone);
  [[-12.2, -12.2], [12.2, -12.2], [-12.2, 12.2], [12.2, 12.2]].forEach(([ux, uz]) => {
    addCyl(root, 0.55, 0.42, 2.0, 8, ux, 23.6, domeZ + uz, mats.lightStone);
  });

  // Tambour octogonal en pierre (y = 22.5 .. 32.5)
  addCyl(root, 12.4, 12.8, 10.0, 8, 0, 27.5, domeZ, mats.limestone, 0, Math.PI / 8, 0);
  addCyl(root, 13.1, 12.9, 0.95, 8, 0, 22.8, domeZ, mats.lightStone, 0, Math.PI / 8, 0);
  addCyl(root, 13.3, 12.8, 1.2, 8, 0, 32.6, domeZ, mats.lightStone, 0, Math.PI / 8, 0);

  // 8 grandes fenêtres cintrées + pilastres corinthiens jumelés sur les 8 pans du tambour
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const fg = new THREE.Group();
    fg.position.set(0, 27.5, domeZ);
    fg.rotation.y = a;

    // Grande baie cintrée éclairée la nuit
    addBox(fg, 3.5, 6.4, 0.55, 0, 0.1, -11.75, mats.lightStone);
    addBox(fg, 2.5, 5.3, 0.65, 0, 0.0, -11.88, mats.windowGlow);
    addGable(fg, 3.8, 1.3, 0.7, 0, 3.3, -11.85, mats.lightStone, 'z');

    // Pilastres jumelés aux angles du tambour
    const cornerAng = Math.PI / 8;
    const cx = Math.sin(cornerAng) * 12.55;
    const cz = -Math.cos(cornerAng) * 12.55;
    addBox(fg, 1.25, 9.2, 1.15, cx, 0, cz, mats.lightStone, 0, -cornerAng, 0);
    addBox(fg, 1.45, 0.72, 1.35, cx, 4.5, cz, mats.gold, 0, -cornerAng, 0);

    root.add(fg);
  }

  // Coupole ovoïde vert-de-gris patinée (cuivre / ardoise patinée)
  const cupola = new THREE.Mesh(
    new THREE.SphereGeometry(11.9, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
    mats.patinaCopper
  );
  cupola.scale.set(1, 1.22, 1);
  cupola.position.set(0, 32.8, domeZ);
  cupola.castShadow = true;
  cupola.receiveShadow = true;
  root.add(cupola);

  // 12 côtes sculptées alternant or & pierre sur la Coupole de l'Académie française
  for (let r = 0; r < 6; r++) {
    const ribMat = r % 2 === 0 ? mats.gold : mats.lightStone;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(12.08, 0.28, 6, 24, Math.PI), ribMat);
    rib.scale.set(1, 1.22, 1);
    rib.position.set(0, 32.8, domeZ);
    rib.rotation.y = (r / 6) * Math.PI;
    rib.castShadow = true;
    rib.receiveShadow = true;
    root.add(rib);
  }

  // 8 œils-de-bœuf dorés à la base de la coupole
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const ox = Math.sin(a) * 11.6;
    const oz = domeZ - Math.cos(a) * 11.6;
    addCyl(root, 1.05, 1.05, 0.6, 12, ox, 35.0, oz, mats.gold, Math.PI * 0.5, 0, -a);
    addCyl(root, 0.68, 0.68, 0.68, 10, ox, 35.0, oz, mats.windowGlow, Math.PI * 0.5, 0, -a);
  }

  // Lanternon classique ajouré + couronne dorée + flèche sommitale (54 m)
  addCyl(root, 2.7, 3.2, 1.4, 8, 0, 47.0, domeZ, mats.gold);
  addCyl(root, 1.35, 1.35, 3.6, 8, 0, 49.4, domeZ, mats.uplightBulb);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCyl(root, 0.22, 0.24, 3.8, 6, Math.sin(a) * 2.1, 49.5, domeZ - Math.cos(a) * 2.1, mats.lightStone);
  }
  addCyl(root, 2.4, 2.5, 0.65, 8, 0, 51.5, domeZ, mats.lightStone);
  addCone(root, 2.15, 2.8, 8, 0, 53.2, domeZ, mats.patinaCopper);
  addCyl(root, 0.12, 0.32, 3.2, 8, 0, 55.6, domeZ, mats.gold);

  return root;
}

// ----------------------------------------------------------------------------
// 3. L'ASSEMBLÉE NATIONALE — PALAIS BOURBON (Quai d'Orsay, face Concorde)
// ----------------------------------------------------------------------------

function buildPalaisBourbon(mats) {
  const root = new THREE.Group();
  root.name = 'SeineLandmark_PalaisBourbon';

  // Coordonnées exactes paris-data.js (48.8618°N, 2.3186°E) + orientation face au Pont de la Concorde
  const origin = gpsToMeters(48.8618, 2.3186);
  root.position.set(origin.x, 0, origin.z);
  root.rotation.y = 0.22;

  // Parvis dallé Quai d'Orsay
  addBox(root, 116, 0.3, 102, 0, 0.15, 2, mats.paving, 0, 0, 0, false);

  // --- Corps principal du Palais Bourbon & Hémicycle arrière ---
  addBox(root, 86, 19.6, 62, 0, 9.8, 12, mats.limestone);
  addGable(root, 84, 6.4, 56, 0, 19.6, 12, mats.slate, 'x');
  // Rotonde arrière de l'Hémicycle
  addCyl(root, 19.2, 19.6, 17.5, 20, 0, 8.75, 36, mats.limestone);
  addCone(root, 19.6, 6.0, 20, 0, 20.5, 36, mats.slate);

  // --- Pavillons latéraux néoclassiques (corniche, pilastres & balustrade) ---
  [-36.5, 36.5].forEach((px) => {
    addBox(root, 24.0, 4.6, 24.0, px, 2.3, -15.5, mats.darkStone);
    addBox(root, 23.4, 15.2, 23.4, px, 12.2, -15.5, mats.limestone);
    // Corniche + balustrade classique continue
    addBox(root, 24.8, 1.1, 24.8, px, 20.1, -15.5, mats.lightStone);
    addBox(root, 24.0, 1.35, 0.78, px, 21.3, -27.1, mats.lightStone);
    [-10.5, 0, 10.5].forEach((ux) => {
      addCyl(root, 0.36, 0.28, 1.1, 8, px + ux, 22.45, -27.1, mats.lightStone);
    });
    // Pilastres & 3 travées de fenêtres classiques face à la Seine (-Z)
    [-7.4, 0, 7.4].forEach((wx) => {
      addBox(root, 3.0, 5.6, 0.45, px + wx, 12.8, -27.25, mats.lightStone);
      addBox(root, 2.1, 4.7, 0.5, px + wx, 12.8, -27.35, mats.windowGlow);
      addGable(root, 3.3, 1.05, 0.65, px + wx, 15.65, -27.35, mats.lightStone, 'z');
      // Baie cintrée du rez-de-chaussée
      addBox(root, 2.4, 3.1, 0.45, px + wx, 2.5, -27.55, mats.windowGlow);
    });
    [-11.2, -3.7, 3.7, 11.2].forEach((lx) => {
      addBox(root, 1.15, 14.8, 0.75, px + lx, 12.3, -27.2, mats.lightStone);
    });
    // Toit pavillon en ardoise discret derrière la balustrade
    addGable(root, 22.8, 4.2, 22.0, px, 20.6, -15.5, mats.slate, 'x');
  });

  // --- Haut podium & Grand Escalier Cérémoniel face à la Seine (-Z) ---
  addBox(root, 52.0, 4.8, 19.0, 0, 2.4, -24.5, mats.darkStone);
  const stepCount = 12;
  for (let st = 0; st < stepCount; st++) {
    const stepY = 0.2 + st * 0.39;
    const stepZ = -43.2 + st * 1.05;
    addBox(root, 44.6, 0.42, 1.25, 0, stepY + 0.21, stepZ, mats.lightStone);
  }
  // Limons / murs d'échiffre monumentaux encadrant le grand escalier
  [-23.8, 23.8].forEach((lx) => {
    addBox(root, 3.2, 4.9, 13.5, lx, 2.45, -36.8, mats.lightStone);
    addBox(root, 3.6, 0.55, 14.0, lx, 5.15, -36.8, mats.lightStone);
  });

  // 4 Statues assises de grands hommes d'État (Sully, Colbert, L'Hospital, d'Aguesseau)
  [-24.2, -14.8, 14.8, 24.2].forEach((sx) => {
    addClassicalStatue(root, sx, 0.3, -44.2, mats, true, 1.02);
  });
  // 2 Statues allégoriques debout (Thémis & Minerve) en haut du perron
  [-23.8, 23.8].forEach((sx) => {
    addClassicalStatue(root, sx, 5.4, -31.8, mats, false, 0.85);
  });

  // --- Péristyle monumental à 12 colonnes corinthiennes (Bernard Poyet) ---
  const colCount = 12;
  const colSpan = 44.0;
  for (let i = 0; i < colCount; i++) {
    const cx = -colSpan * 0.5 + (i / (colCount - 1)) * colSpan;
    addCorinthianColumn(root, cx, 4.8, -30.6, 13.6, 0.68, mats);
  }
  // Colonnes de retour latérales du péristyle
  [-22.0, 22.0].forEach((cx) => {
    addCorinthianColumn(root, cx, 4.8, -26.2, 13.6, 0.68, mats);
  });

  // Mur de fond du péristyle (portails cérémoniels + bas-reliefs)
  addBox(root, 46.5, 16.4, 2.4, 0, 13.0, -21.8, mats.limestone);
  [-11.5, 0, 11.5].forEach((dx, idx) => {
    const dw = idx === 1 ? 5.6 : 3.6;
    const dh = idx === 1 ? 10.6 : 8.4;
    addBox(root, dw + 1.1, dh + 0.9, 0.5, dx, 4.8 + (dh + 0.9) * 0.5, -23.05, mats.lightStone);
    addBox(root, dw, dh, 0.6, dx, 4.8 + dh * 0.5, -23.18, mats.windowGlow);
  });

  // --- Grand Entablement & Fronton Triangulaire Sculpté ---
  addBox(root, 50.8, 3.1, 13.6, 0, 21.8, -25.6, mats.lightStone);
  addBox(root, 52.0, 0.72, 14.6, 0, 23.5, -25.6, mats.lightStone);
  addGable(root, 51.8, 7.5, 13.2, 0, 23.85, -25.6, mats.lightStone, 'z');

  // Tympan sculpté en bas-relief (allégorie de la France entourée de la Liberté et de l'Ordre)
  addGable(root, 43.0, 5.4, 0.55, 0, 24.4, -32.25, mats.limestone, 'z');
  // Figures sculptées stylisées dans le tympan
  addCyl(root, 0.55, 0.78, 3.6, 8, 0, 26.6, -32.45, mats.lightStone);
  [-5.5, -2.6, 2.6, 5.5].forEach((fx, idx) => {
    const fh = idx === 1 || idx === 2 ? 2.6 : 1.9;
    addCyl(root, 0.42, 0.62, fh, 8, fx, 24.8 + fh * 0.5, -32.45, mats.lightStone);
  });
  [-10.5, 10.5].forEach((fx) => {
    addBox(root, 3.6, 1.15, 0.55, fx, 25.1, -32.45, mats.lightStone);
  });
  // Acrotères dorés au faîte et aux angles du fronton
  addCyl(root, 0.35, 0.6, 1.8, 8, 0, 32.1, -31.8, mats.gold);
  [-25.4, 25.4].forEach((ax) => {
    addCyl(root, 0.32, 0.5, 1.4, 8, ax, 24.6, -31.8, mats.gold);
  });

  // --- Mât & Drapeau Tricolore animé sur le toit du Palais Bourbon ---
  const poleX = 0;
  const poleZ = -17.5;
  const poleBaseY = 26.0;
  const poleH = 12.8;
  addCyl(root, 0.14, 0.24, poleH, 8, poleX, poleBaseY + poleH * 0.5, poleZ, mats.gold);
  addCyl(root, 0.34, 0.34, 0.45, 8, poleX, poleBaseY + poleH + 0.2, poleZ, mats.gold);

  // Drapeau tricolore subdivisé (non fusionné pour ondulation fluide au vent)
  const flagW = 5.4;
  const flagH = 3.5;
  const flagGeo = new THREE.PlaneGeometry(flagW, flagH, 10, 4);
  // Décaler le bord gauche sur le mât (x = 0 .. flagW)
  flagGeo.translate(flagW * 0.5, 0, 0);
  const flagMesh = new THREE.Mesh(flagGeo, mats.tricolorFlag);
  flagMesh.position.set(poleX + 0.12, poleBaseY + poleH - flagH * 0.5 - 0.35, poleZ);
  flagMesh.rotation.y = 0.35;
  flagMesh.castShadow = true;
  flagMesh.userData.noMerge = true;
  root.add(flagMesh);

  return { root, flagMesh };
}

// ----------------------------------------------------------------------------
// POINT D'ENTRÉE PRINCIPAL
// ----------------------------------------------------------------------------

export function buildSeineLandmarks(scene) {
  const group = new THREE.Group();
  group.name = 'SeineLandmarksGroup';

  const limestoneTex = createLimestoneTexture();
  const slateTex = createSlateTexture();
  const clockTex = createHorlogeClockTexture();
  const flagTex = createTricolorFlagTexture();

  // Palette partagée (~11 matériaux -> ~12 draw calls au total après fusion !)
  const mats = {
    limestone: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_Limestone',
      color: 0xe6dac2,
      map: limestoneTex,
      roughness: 0.84,
      metalness: 0.04,
      emissive: new THREE.Color(0xffc777),
      emissiveIntensity: 0.0,
    }),
    lightStone: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_LightStone',
      color: 0xf1e8d6,
      roughness: 0.78,
      metalness: 0.04,
      emissive: new THREE.Color(0xffd490),
      emissiveIntensity: 0.0,
    }),
    darkStone: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_DarkStone',
      color: 0xb9ae99,
      roughness: 0.88,
      metalness: 0.05,
      emissive: new THREE.Color(0xe6b468),
      emissiveIntensity: 0.0,
    }),
    slate: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_Slate',
      color: 0x3b4757,
      map: slateTex,
      roughness: 0.58,
      metalness: 0.2,
    }),
    patinaCopper: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_PatinaCopper',
      color: 0x528d79,
      roughness: 0.45,
      metalness: 0.34,
      emissive: new THREE.Color(0x5fa88e),
      emissiveIntensity: 0.0,
    }),
    gold: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_Gold',
      color: 0xe8be54,
      roughness: 0.28,
      metalness: 0.85,
      emissive: new THREE.Color(0xffca5a),
      emissiveIntensity: 0.08,
    }),
    windowGlow: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_WindowGlow',
      color: 0x263646,
      roughness: 0.24,
      metalness: 0.48,
      emissive: new THREE.Color(0xffbe62),
      emissiveIntensity: 0.05,
    }),
    clockFace: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_HorlogeClock',
      color: 0xffffff,
      map: clockTex,
      roughness: 0.36,
      metalness: 0.22,
      emissive: new THREE.Color(0xffd98a),
      emissiveMap: clockTex,
      emissiveIntensity: 0.14,
    }),
    paving: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_Paving',
      color: 0xcbc2b0,
      roughness: 0.9,
      metalness: 0.02,
    }),
    uplightBulb: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_UplightBulb',
      color: 0xfff0cc,
      roughness: 0.3,
      metalness: 0.0,
      emissive: new THREE.Color(0xffd07a),
      emissiveIntensity: 0.22,
    }),
    tricolorFlag: new THREE.MeshStandardMaterial({
      name: 'SeineLandmark_TricolorFlag',
      color: 0xffffff,
      map: flagTex,
      roughness: 0.65,
      metalness: 0.02,
      side: THREE.DoubleSide,
      emissive: new THREE.Color(0xffd699),
      emissiveIntensity: 0.0,
    }),
  };

  // Construction des 3 monuments riverains
  const conciergerie = buildConciergerie(mats);
  const institut = buildInstitutDeFrance(mats);
  const { root: palaisBourbon, flagMesh } = buildPalaisBourbon(mats);

  group.add(conciergerie, institut, palaisBourbon);

  // Fusion géométrique statique par matériau (~12 draw calls au total)
  mergeStaticGroupByMaterial(group);

  if (scene) {
    scene.add(group);
  }

  // Préparation animation fluide du drapeau tricolore
  const flagPosAttr = flagMesh.geometry.attributes.position;
  const flagBaseX = new Float32Array(flagPosAttr.count);
  const flagBaseY = new Float32Array(flagPosAttr.count);
  for (let i = 0; i < flagPosAttr.count; i++) {
    flagBaseX[i] = flagPosAttr.getX(i);
    flagBaseY[i] = flagPosAttr.getY(i);
  }

  let animTime = 0;

  function update(dt = 0, nightFactor = 0) {
    const clampedDt = Math.min(Math.max(dt || 0, 0), 0.05);
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    animTime += clampedDt;

    // Illumination nocturne architecturale chaleureuse (façades, baies, ors & horloge)
    mats.limestone.emissiveIntensity = nf * 0.16;
    mats.lightStone.emissiveIntensity = nf * 0.21;
    mats.darkStone.emissiveIntensity = nf * 0.09;
    mats.patinaCopper.emissiveIntensity = nf * 0.10;
    mats.gold.emissiveIntensity = 0.08 + nf * 0.38;
    mats.windowGlow.emissiveIntensity = 0.05 + nf * 1.18;
    mats.clockFace.emissiveIntensity = 0.14 + nf * 0.92;
    mats.uplightBulb.emissiveIntensity = 0.22 + nf * 1.85;
    mats.tricolorFlag.emissiveIntensity = nf * 0.18;

    // Ondulation douce du drapeau tricolore au sommet du Palais Bourbon
    if (clampedDt > 0) {
      for (let i = 0; i < flagPosAttr.count; i++) {
        const x = flagBaseX[i];
        const y = flagBaseY[i];
        const ratio = x / 5.4; // 0 au mât, 1 à la pointe
        const wave =
          Math.sin(x * 1.35 - animTime * 3.6 + y * 0.35) * 0.32 * ratio +
          Math.sin(x * 2.4 - animTime * 5.2) * 0.08 * ratio;
        flagPosAttr.setZ(i, wave);
      }
      flagPosAttr.needsUpdate = true;
    }
  }

  return { group, update };
}
