import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getParisElevation } from '../paris-data.js';

/**
 * ============================================================================
 * MONUMENT COMPLET #14 : ÉGLISE SAINT-SULPICE (6e arr.)
 *
 * Emprise calée sur le vide laissé par les îlots OpenStreetMap entre la place,
 * la rue Saint-Sulpice, la rue Garancière et la rue Palatine :
 *   repère local +X = chœur (Est) | -X = façade & place (Ouest) | -Z = Nord
 *   longueur ~118 m, largeur au transept 55 m.
 *
 * Choix de performance :
 *  - une seule passe de fusion par matériau et par niveau de détail ;
 *  - intérieur en MeshBasicMaterial : l'éclairage est calculé une fois, au
 *    chargement, dans les couleurs de sommets (aucune lumière dynamique) ;
 *  - intérieur affiché seulement quand on s'en approche ; décors fins masqués à
 *    distance, puis simple silhouette au-delà du second seuil.
 * ============================================================================
 */

const CENTER_X = -740.6;
const CENTER_Z = 1379.8;
export const SAINT_SULPICE_ROT_Y = 0.11;
export const SAINT_SULPICE_WORLD_POS = new THREE.Vector3(CENTER_X, getParisElevation(CENTER_X, CENTER_Z), CENTER_Z);

const COS = Math.cos(SAINT_SULPICE_ROT_Y);
const SIN = Math.sin(SAINT_SULPICE_ROT_Y);

export function worldToSaintSulpiceLocal(wx, wz) {
  const dx = wx - CENTER_X;
  const dz = wz - CENTER_Z;
  return { lx: dx * COS - dz * SIN, lz: dx * SIN + dz * COS };
}

// --- Cotes principales (mètres) ---
const FLOOR = 1.8;        // sol de l'église au-dessus du parvis
const NAVE = 7;           // demi-largeur du vaisseau
const AISLE = 13.5;       // limite bas-côté / chapelles
const OUT = 22;           // nu extérieur des chapelles
const NAVE_W = -44;       // début de la nef
const TR_W = 5;           // transept
const TR_E = 19;
const APSE_X = 33;        // centre de l'abside
const ARM = 27.5;         // nu extérieur des bras du transept
const LOW_TOP = 16.6;     // terrasse des bas-côtés
const HIGH_TOP = 32;      // haut des murs du vaisseau
const RIDGE = 41.5;
const SPRING = 25;        // naissance de la grande voûte
const FOUNTAIN = { x: -111, z: -3 };

const NAVE_BAYS = Array.from({ length: 5 }, (_, i) => ({ x: NAVE_W + 4.9 + i * 9.8, w: 9.8 }));
const CHOIR_BAYS = [{ x: 22.5, w: 7 }, { x: 29.5, w: 7 }];

/* ---------------------------------------------------------------- Textures */

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(canvas, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function seededRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// Convertit une carte de hauteur (canvas en niveaux de gris) en normal map
function heightToNormal(canvas, strength) {
  const { width: w, height: h } = canvas;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const [out, ctx] = makeCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const ny = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(nx, ny, 1);
      const o = (y * w + x) * 4;
      img.data[o] = (nx / l * 0.5 + 0.5) * 255;
      img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255;
      img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toTexture(out, false);
}

// Pierre de taille : 8 assises de 0,5 m sur un carreau de 4 m
function createAshlar() {
  const rnd = seededRandom(77);
  const [col, c] = makeCanvas(512, 512);
  const [hgt, h] = makeCanvas(512, 512);
  c.fillStyle = '#d9ccb2';
  c.fillRect(0, 0, 512, 512);
  h.fillStyle = '#000';
  h.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 8; r++) {
    for (let k = -1; k < 4; k++) {
      const x = k * 128 + (r % 2) * 64;
      const v = Math.round(rnd() * 20 - 10);
      c.fillStyle = `rgb(${219 + v},${206 + v},${180 + v})`;
      h.fillStyle = `rgb(${190 + v},${190 + v},${190 + v})`;
      // même teinte sur le bloc qui déborde pour garder un raccord parfait
      const spans = k === -1 ? (r % 2 ? [[-64, 128], [448, 128]] : []) : k === 3 && r % 2 ? [] : [[x, 128]];
      spans.forEach(([sx, sw]) => {
        c.fillRect(sx + 1.5, r * 64 + 1.5, sw - 3, 61);
        h.fillRect(sx + 2.5, r * 64 + 2.5, sw - 5, 59);
      });
    }
  }
  for (let i = 0; i < 2600; i++) {
    c.fillStyle = `rgba(${rnd() > 0.5 ? '255,248,230' : '96,80,58'},${rnd() * 0.10})`;
    const s = 1 + rnd() * 3.5;
    c.fillRect(rnd() * 512, rnd() * 512, s, s);
  }
  return { map: toTexture(col), normalMap: heightToNormal(hgt, 2.2) };
}

function createFluting() {
  const [cv, c] = makeCanvas(256, 8);
  for (let x = 0; x < 256; x++) {
    const p = (x % 32) / 32;
    const v = p < 0.16 ? 1 : 1 - Math.sin(((p - 0.16) / 0.84) * Math.PI) * 0.9;
    c.fillStyle = `rgb(${v * 255},${v * 255},${v * 255})`;
    c.fillRect(x, 0, 1, 8);
  }
  // version « éclairée » pour l'intérieur (éclairage précalculé)
  const [lit, l] = makeCanvas(256, 8);
  for (let x = 0; x < 256; x++) {
    const p = (x % 32) / 32;
    const v = p < 0.16 ? 246 : 206 + Math.sin(((p - 0.16) / 0.84) * Math.PI * 1.25 - 0.5) * 30;
    l.fillStyle = `rgb(${v},${v - 6},${v - 18})`;
    l.fillRect(x, 0, 1, 8);
  }
  return { normalMap: heightToNormal(cv, 2.4), lit: toTexture(lit) };
}

function createLeadRoof() {
  const [cv, c] = makeCanvas(256, 256);
  const rnd = seededRandom(12);
  for (let r = 0; r < 16; r++) {
    for (let k = 0; k < 8; k++) {
      const v = 74 + rnd() * 20;
      c.fillStyle = `rgb(${v},${v + 6},${v + 14})`;
      c.fillRect(k * 32 + (r % 2) * 16, r * 16, 31, 15);
      if (r % 2 && k === 7) c.fillRect(0, r * 16, 15, 15);
    }
  }
  return toTexture(cv);
}

// Vitrage clair à plombs losangés bordé de verre coloré
function createLeadedGlass(bright) {
  const [cv, c] = makeCanvas(128, 256);
  c.fillStyle = bright ? '#eef3f2' : '#33414c';
  c.fillRect(0, 0, 128, 256);
  c.strokeStyle = bright ? 'rgba(70,80,90,0.75)' : 'rgba(12,16,20,0.9)';
  c.lineWidth = 1.5;
  for (let i = -256; i < 256; i += 16) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 256); c.stroke();
    c.beginPath(); c.moveTo(i + 128, 0); c.lineTo(i, 256); c.stroke();
  }
  const edge = bright ? ['#4a78b8', '#c99a3a', '#a8433a'] : ['#2b3c58', '#54472a', '#4a2a28'];
  for (let y = 0; y < 256; y += 16) {
    c.fillStyle = edge[(y / 16) % 3];
    c.fillRect(0, y, 9, 15);
    c.fillRect(119, y, 9, 15);
  }
  c.fillStyle = bright ? '#3b4148' : '#11161b';
  for (let y = 0; y < 256; y += 64) c.fillRect(0, y, 128, 3);
  c.fillRect(63, 0, 3, 256);
  return toTexture(cv);
}

function createFloor() {
  const [cv, c] = makeCanvas(256, 256);
  c.fillStyle = '#7d705c';
  c.fillRect(0, 0, 256, 256);
  const rnd = seededRandom(5);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const v = 176 + rnd() * 34;
      c.fillStyle = `rgb(${v},${v - 14},${v - 40})`;
      c.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
  }
  return toTexture(cv);
}

// Planche de 8 tableaux évoqués (compositions stylisées, pas des reproductions)
function createPaintings() {
  const [cv, c] = makeCanvas(1024, 512);
  const rnd = seededRandom(1861);
  const themes = [
    ['#31462c', '#6d7a3c', '#c8b27a'], // Lutte de Jacob : grands chênes
    ['#5a3b28', '#a8814a', '#e2c98e'], // Héliodore : architecture dorée
    ['#2c3550', '#6b7391', '#d7c7a0'], ['#4a2824', '#8a4a38', '#dcb98a'],
    ['#28323a', '#5d6d6a', '#c9b88f'], ['#3d2c44', '#7a5a78', '#d9c0a0'],
    ['#2f3b2f', '#6f7450', '#d6c491'], ['#40301f', '#8b6a3a', '#e0c88f'],
  ];
  themes.forEach((t, i) => {
    const ox = (i % 4) * 256;
    const oy = Math.floor(i / 4) * 256;
    c.save();
    c.beginPath(); c.rect(ox, oy, 256, 256); c.clip();
    const g = c.createLinearGradient(0, oy, 0, oy + 256);
    g.addColorStop(0, i === 0 ? '#8fa3a6' : t[1]);
    g.addColorStop(1, t[0]);
    c.fillStyle = g;
    c.fillRect(ox, oy, 256, 256);
    if (i === 0) {
      c.fillStyle = '#4b3a26';
      [30, 92, 206].forEach((x) => c.fillRect(ox + x, oy + 40, 16, 180));
      for (let k = 0; k < 160; k++) {
        c.fillStyle = `rgba(${50 + rnd() * 60},${80 + rnd() * 55},40,0.6)`;
        c.beginPath(); c.arc(ox + rnd() * 256, oy + rnd() * 110, 6 + rnd() * 15, 0, 7); c.fill();
      }
    } else if (i === 1) {
      c.fillStyle = '#caa768';
      [24, 84, 196].forEach((x) => c.fillRect(ox + x, oy + 20, 24, 150));
      c.fillStyle = '#7c2f28';
      c.fillRect(ox, oy + 16, 256, 26);
    }
    const n = i < 2 ? 5 : 7;
    for (let k = 0; k < n; k++) {
      const x = ox + 40 + (k / (n - 1)) * 176;
      const y = oy + 150 + Math.sin(k * 2.1 + i) * 26;
      c.fillStyle = ['#9c3a30', '#34588a', '#d8cba6', '#7a6a3a', '#c98a3c'][(k + i) % 5];
      c.beginPath(); c.ellipse(x, y + 24, 14, 38, Math.sin(k + i) * 0.4, 0, 7); c.fill();
      c.fillStyle = '#e2bb92';
      c.beginPath(); c.arc(x + Math.sin(k + i) * 9, y - 20, 9, 0, 7); c.fill();
    }
    c.restore();
  });
  // Touches de pinceau : reprend les couleurs déjà posées pour fondre les formes
  const px = c.getImageData(0, 0, 1024, 512).data;
  for (let i = 0; i < 26000; i++) {
    const x = Math.floor(rnd() * 1024);
    const y = Math.floor(rnd() * 512);
    const cx = x % 256;
    const cy = y % 256;
    if (cx < 9 || cx > 246 || cy < 9 || cy > 246) continue;
    const o = (y * 1024 + x) * 4;
    const v = rnd() * 44 - 22;
    c.fillStyle = `rgba(${px[o] + v},${px[o + 1] + v},${px[o + 2] + v * 0.8},0.55)`;
    c.beginPath();
    c.ellipse(x, y, 2 + rnd() * 6, 1 + rnd() * 1.8, rnd() * 3.1, 0, 7);
    c.fill();
  }
  return toTexture(cv);
}

/* --------------------------------------------------------------- Géométrie */

// Contour d'une baie en plein cintre (ou surbaissée si rise est donné)
function archPath(target, o, grow = 0) {
  const hw = o.w / 2 + grow;
  const rise = (o.rise ?? o.w / 2) + grow;
  const y0 = o.y0 - (o.y0 > 0 ? grow : 0);
  target.moveTo(o.x - hw, y0);
  target.lineTo(o.x + hw, y0);
  target.lineTo(o.x + hw, o.spring);
  target.absellipse(o.x, o.spring, hw, rise, 0, Math.PI, false, 0);
  target.lineTo(o.x - hw, y0);
  return target;
}

// Mur percé de vraies baies : largeur w, hauteur h, épaisseur t, parement vers +Z
function archedWallGeo(w, h, t, openings = []) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  openings.filter((o) => o.y0 <= 0).sort((a, b) => a.x - b.x).forEach((o) => {
    const hw = o.w / 2;
    s.lineTo(o.x - hw, 0);
    s.lineTo(o.x - hw, o.spring);
    s.absellipse(o.x, o.spring, hw, o.rise ?? hw, Math.PI, 0, true, 0);
    s.lineTo(o.x + hw, 0);
  });
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.lineTo(-w / 2, 0);
  openings.filter((o) => o.y0 > 0).forEach((o) => s.holes.push(archPath(new THREE.Path(), o)));
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 });
}

function archivoltGeo(o, width, depth) {
  const s = archPath(new THREE.Shape(), o, width);
  s.holes.push(archPath(new THREE.Path(), o));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 8 });
}

// Vitrage : UV normalisées sur la baie
function glassGeo(o) {
  const g = new THREE.ShapeGeometry(archPath(new THREE.Shape(), o), 8);
  g.computeBoundingBox();
  const b = g.boundingBox;
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / 6);
  }
  return g;
}

// Profil d'entablement classique [saillie, hauteur] de 0 à 1
const PROFILE = [[0, 0], [0.14, 0], [0.14, 0.2], [0.22, 0.22], [0.22, 0.3], [0.08, 0.32], [0.08, 0.6],
  [0.3, 0.66], [0.38, 0.72], [0.86, 0.74], [0.86, 0.86], [1, 0.98], [1, 1], [0, 1]];

function corniceGeo(len, height, out) {
  const s = new THREE.Shape();
  PROFILE.forEach(([px, py], i) => (i ? s.lineTo(px * out, py * height) : s.moveTo(px * out, py * height)));
  const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  // section (X = saillie, Y) extrudée selon Z -> longueur selon X, saillie vers +Z
  g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
  g.translate(len / 2, 0, 0);
  return g;
}

function flipInward(g) {
  const src = g.index ? g.toNonIndexed() : g;
  Object.values(src.attributes).forEach((a) => {
    const n = a.itemSize;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < n; k++) {
        const t = a.array[(i + 1) * n + k];
        a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k];
        a.array[(i + 2) * n + k] = t;
      }
    }
  });
  const nrm = src.attributes.normal;
  for (let i = 0; i < nrm.array.length; i++) nrm.array[i] *= -1;
  return src;
}

// Surface réglée avec normales analytiques ; le sens des triangles suit la normale
class Patch {
  constructor() { this.p = []; this.n = []; this.u = []; }

  tri(a, b, c) {
    const e1 = [b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]];
    const e2 = [c.p[0] - a.p[0], c.p[1] - a.p[1], c.p[2] - a.p[2]];
    const f = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (Math.hypot(...f) < 1e-7) return;
    const ok = f[0] * a.n[0] + f[1] * a.n[1] + f[2] * a.n[2] >= 0;
    (ok ? [a, b, c] : [a, c, b]).forEach((v) => {
      this.p.push(...v.p); this.n.push(...v.n); this.u.push(v.p[0] / 4, v.p[2] / 4);
    });
  }

  grid(nx, ny, fn) {
    const row = (i) => Array.from({ length: ny + 1 }, (_, j) => fn(i / nx, j / ny));
    let prev = row(0);
    for (let i = 1; i <= nx; i++) {
      const cur = row(i);
      for (let j = 0; j < ny; j++) {
        this.tri(prev[j], cur[j], cur[j + 1]);
        this.tri(prev[j], cur[j + 1], prev[j + 1]);
      }
      prev = cur;
    }
  }

  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    return g;
  }
}

/**
 * Voûte en berceau à pénétrations : chaque travée est creusée de deux lunettes.
 * L'arête berceau / lunette est calculée exactement, colonne par colonne.
 * Longueur selon X (centrée sur la travée), naissance à y = 0.
 */
function vaultBayGeo(w, R, lunHalf, lunRise) {
  const patch = new Patch();
  const xs = [-w / 2];
  for (let i = 0; i <= 8; i++) xs.push(-lunHalf * Math.cos((i / 8) * Math.PI));
  xs.push(w / 2);
  const col = (x) => {
    const q = Math.abs(x) < lunHalf ? Math.sqrt(1 - (x / lunHalf) ** 2) : 0;
    const yl = lunRise * q;
    return { x, yl, a: Math.acos(Math.min(1, yl / R)), nl: [-x / (lunHalf * lunHalf), -yl / (lunRise * lunRise || 1), 0] };
  };
  for (let i = 0; i < xs.length - 1; i++) {
    const c = [col(xs[i]), col(xs[i + 1])];
    patch.grid(1, 12, (s, t) => {
      const k = c[Math.round(s)];
      const a = -k.a + t * 2 * k.a;
      return { p: [k.x, R * Math.cos(a), R * Math.sin(a)], n: [0, -Math.cos(a), -Math.sin(a)] };
    });
    if (xs[i] >= -lunHalf - 1e-6 && xs[i + 1] <= lunHalf + 1e-6) {
      [-1, 1].forEach((side) => patch.grid(1, 2, (s, t) => {
        const k = c[Math.round(s)];
        const zg = R * Math.sin(k.a);
        const l = Math.hypot(...k.nl) || 1;
        return { p: [k.x, k.yl, side * (zg + (R - zg) * t)], n: k.nl.map((v) => v / l) };
      }));
    }
  }
  return patch.geo();
}

// Voûte en pendentifs sur plan carré (demi-côté h), naissance à y = 0
function sailVaultGeo(h, n = 12) {
  const r2 = 2 * h * h;
  const r = Math.sqrt(r2);
  const patch = new Patch();
  patch.grid(n, n, (s, t) => {
    const x = -h + 2 * h * s;
    const z = -h + 2 * h * t;
    let y = Math.sqrt(Math.max(0, r2 - x * x - z * z));
    if (y > h) y = h + (y - h) * 0.3; // calotte surbaissée : reste sous la charpente
    return { p: [x, y, z], n: [-x / r, -y / r, -z / r] };
  });
  return patch.geo();
}

// Coupe les grands triangles pour que l'éclairage par sommet reste progressif
function subdivide(g, maxLen) {
  const names = ['position', 'normal', 'uv'];
  const size = [3, 3, 2];
  const src = names.map((n) => g.attributes[n].array);
  const out = [[], [], []];
  const stack = [];
  for (let i = 0; i < g.attributes.position.count; i += 3) {
    stack.push([0, 1, 2].map((k) => src.map((a, q) => Array.from(a.slice((i + k) * size[q], (i + k + 1) * size[q])))));
    while (stack.length) {
      const t = stack.pop();
      let best = -1;
      let bl = maxLen;
      for (let e = 0; e < 3; e++) {
        const a = t[e][0];
        const b = t[(e + 1) % 3][0];
        const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (l > bl) { bl = l; best = e; }
      }
      if (best < 0) {
        t.forEach((v) => v.forEach((arr, q) => out[q].push(...arr)));
        continue;
      }
      const a = t[best];
      const b = t[(best + 1) % 3];
      const c = t[(best + 2) % 3];
      const m = a.map((arr, q) => arr.map((v, k) => (v + b[q][k]) / 2));
      stack.push([a, m, c], [m, b, c]);
    }
  }
  const r = new THREE.BufferGeometry();
  names.forEach((n, q) => r.setAttribute(n, new THREE.Float32BufferAttribute(out[q], size[q])));
  return r;
}

/* ---------------------------------------------------- Lion de la fontaine */

/**
 * Lion couché sculpté par fonction de distance : des volumes simples fondus les
 * uns dans les autres, puis convertis en maillage (« surface nets »).
 * Les normales viennent de la fonction elle-même : les mèches et le museau
 * restent nets avec peu de triangles. +Z = avant, y = 0 au niveau du socle.
 */
function createLionGeometry(stepBody, stepHead) {
  const { sqrt, min, max, abs, sin, cos, atan2, hypot } = Math;
  const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
    const a = (x - cx) / rx;
    const b = (y - cy) / ry;
    const c = (z - cz) / rz;
    const k0 = sqrt(a * a + b * b + c * c);
    const k1 = sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
    return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
  const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const t = min(1, max(0, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz)));
    return hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t) - (ra + (rb - ra) * t);
  };
  const join = (a, b, k) => {
    const h = max(k - abs(a - b), 0) / k;
    return min(a, b) - h * h * k * 0.25;
  };
  const carve = (a, b, k) => -join(-a, b, k);

  // Corps, cuisses repliées, pattes arrière et queue (x = |x| : symétrique)
  const body = (x, y, z) => {
    let d = ell(x, y, z, 0, 0.74, -0.35, 0.5, 0.6, 1.1);
    d = join(d, ell(x, y, z, 0, 0.66, -1.35, 0.46, 0.56, 0.6), 0.25);
    d = join(d, ell(x, y, z, 0, 0.8, 0.45, 0.6, 0.7, 0.6), 0.25);
    d = carve(d, ell(x, y, z, 0.62, 0.5, -0.62, 0.12, 0.32, 0.2), 0.2);           // creux du flanc
    d = join(d, ell(x, y, z, 0.43, 0.5, -1.22, 0.24, 0.5, 0.56), 0.07);           // cuisse
    d = join(d, cap(x, y, z, 0.56, 0.17, -1.45, 0.6, 0.14, -0.62, 0.16, 0.13), 0.08);
    d = join(d, ell(x, y, z, 0.61, 0.13, -0.5, 0.15, 0.13, 0.22), 0.05);
    d = join(d, ell(x, y, z, 0.5, 0.72, 0.42, 0.2, 0.46, 0.36), 0.1);             // épaule
    d = join(d, cap(x, y, z, 0, 1.18, -1.2, 0, 1.27, 0.1, 0.05), 0.2);            // échine
    d = join(d, cap(x, y, z, 0.12, 0.12, -1.85, 0.72, 0.09, -1.7, 0.08), 0.06);   // queue
    return max(d, -y);
  };

  // Mèches : sillons ondulés qui partent du visage vers l'arrière et le bas
  const locks = (x, y, z) => {
    const a = atan2(x, y - 1.32);
    const flow = hypot(x, y - 1.32) * 5 - z * 3.4;
    const w1 = sin(a * 9 + sin(flow * 1.5) * 1.15);
    const w2 = sin(a * 17 + 1.3 + sin(flow * 2.1 + 0.8) * 1.4);
    return (1 - abs(w1)) * 0.085 + (1 - abs(w2)) * 0.03 + sin(flow * 2.3 + a * 4) * 0.018;
  };

  const head = (x, y, z) => {
    // Crinière : couronne autour du visage, nuque et long plastron
    let m = ell(x, y, z, 0, 1.34, 0.66, 0.66, 0.68, 0.5);
    m = join(m, ell(x, y, z, 0, 0.86, 0.78, 0.6, 0.72, 0.46), 0.2);
    m = join(m, ell(x, y, z, 0, 1.12, 0.22, 0.56, 0.62, 0.55), 0.25);
    if (m < 0.25) m += locks(x, y, z) - 0.03;
    // Tête
    let h = ell(x, y, z, 0, 1.45, 1.04, 0.35, 0.36, 0.36);
    h = join(h, ell(x, y, z, 0.2, 1.3, 1.16, 0.17, 0.19, 0.2), 0.08);             // joues
    h = join(h, cap(x, y, z, 0, 1.5, 1.25, 0, 1.4, 1.58, 0.14, 0.105), 0.09);     // chanfrein
    h = join(h, ell(x, y, z, 0.09, 1.29, 1.5, 0.135, 0.105, 0.16), 0.04);         // babines
    h = join(h, ell(x, y, z, 0, 1.13, 1.37, 0.145, 0.085, 0.17), 0.05);           // menton
    h = join(h, ell(x, y, z, 0, 1.41, 1.665, 0.095, 0.055, 0.05), 0.025);         // truffe
    h = carve(h, ell(x, y, z, 0, 1.195, 1.56, 0.17, 0.028, 0.2), 0.025);          // gueule
    h = carve(h, ell(x, y, z, 0.055, 1.385, 1.71, 0.022, 0.02, 0.04), 0.012);     // narines
    h = join(h, cap(x, y, z, 0.06, 1.62, 1.33, 0.25, 1.64, 1.2, 0.06, 0.05), 0.05); // arcade
    h = carve(h, ell(x, y, z, 0.165, 1.525, 1.37, 0.085, 0.05, 0.08), 0.04);      // orbite
    h = join(h, ell(x, y, z, 0.158, 1.525, 1.315, 0.05, 0.036, 0.045), 0.012);    // œil
    let d = join(m, h, 0.05);
    d = join(d, ell(x, y, z, 0.37, 1.83, 0.9, 0.12, 0.14, 0.07), 0.04);           // oreilles
    d = carve(d, ell(x, y, z, 0.375, 1.84, 0.97, 0.065, 0.085, 0.05), 0.03);
    // Pattes avant posées sur le rebord
    d = join(d, cap(x, y, z, 0.42, 0.42, 0.55, 0.36, 0.2, 1.3, 0.2, 0.145), 0.07);
    let p = ell(x, y, z, 0.35, 0.17, 1.52, 0.2, 0.16, 0.24);
    [0.21, 0.305, 0.4, 0.49].forEach((t) => {
      p = join(p, ell(x, y, z, t, 0.12, 1.68 - abs(t - 0.35) * 0.35, 0.05, 0.095, 0.12), 0.02);
    });
    d = join(d, p, 0.05);
    return max(d, -y);
  };

  function mesh(fn, step, [x1, y0, y1, z0, z1]) {
    // Demi-grille en x (symétrie), puis miroir
    const half = Math.ceil(x1 / step);
    const nx = half * 2 + 1;
    const ny = Math.ceil((y1 - y0) / step) + 1;
    const nz = Math.ceil((z1 - z0) / step) + 1;
    const id = (i, j, k) => i + nx * (j + ny * k);
    const v = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i <= half; i++) {
          v[id(half + i, j, k)] = v[id(half - i, j, k)] = fn(i * step, y0 + j * step, z0 + k * step);
        }
      }
    }
    const f = (x, y, z) => fn(abs(x), y, z);
    const index = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [];
    const nrm = [];
    const col = [];
    const tri = [];
    const quad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) tri.push(a, c, b, a, d, c);
      else tri.push(a, b, c, a, c, d);
    };
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          let n = 0;
          let sx = 0;
          let sy = 0;
          let sz = 0;
          const corner = (q) => v[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
          for (let q = 0; q < 8; q++) {
            for (let e = 1; e < 8; e <<= 1) {
              if (q & e) continue;
              const a = corner(q);
              const b = corner(q | e);
              if ((a < 0) === (b < 0)) continue;
              const t = a / (a - b);
              sx += (q & 1) + (e === 1 ? t : 0);
              sy += ((q >> 1) & 1) + (e === 2 ? t : 0);
              sz += (q >> 2) + (e === 4 ? t : 0);
              n++;
            }
          }
          if (!n) continue;
          let px = (i - half + sx / n) * step;
          let py = y0 + (j + sy / n) * step;
          let pz = z0 + (k + sz / n) * step;
          const e = 0.012;
          let g = [0, 1, 0];
          for (let it = 0; it < 2; it++) {
            g = [f(px + e, py, pz) - f(px - e, py, pz), f(px, py + e, pz) - f(px, py - e, pz), f(px, py, pz + e) - f(px, py, pz - e)];
            const l = hypot(...g) || 1;
            g = g.map((w) => w / l);
            if (it) break;
            const d = max(-step * 0.5, min(step * 0.5, f(px, py, pz)));
            px -= g[0] * d; py -= g[1] * d; pz -= g[2] * d;
          }
          index[id(i, j, k)] = pos.length / 3;
          pos.push(px, py, pz);
          nrm.push(...g);
          // Creux assombris : distance libre mesurée devant la surface
          const o1 = f(px + g[0] * 0.05, py + g[1] * 0.05, pz + g[2] * 0.05) / 0.05;
          const o2 = f(px + g[0] * 0.16, py + g[1] * 0.16, pz + g[2] * 0.16) / 0.16;
          const ao = 0.42 + 0.58 * max(0, min(1, o1 * 0.5 + o2 * 0.55));
          col.push(ao, ao * 0.98, ao * 0.94);
        }
      }
    }
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const a = v[id(i, j, k)] < 0;
          if (a !== v[id(i + 1, j, k)] < 0) quad(index[id(i, j - 1, k - 1)], index[id(i, j, k - 1)], index[id(i, j, k)], index[id(i, j - 1, k)], !a);
          if (a !== v[id(i, j + 1, k)] < 0) quad(index[id(i - 1, j, k - 1)], index[id(i - 1, j, k)], index[id(i, j, k)], index[id(i, j, k - 1)], !a);
          if (a !== v[id(i, j, k + 1)] < 0) quad(index[id(i - 1, j - 1, k)], index[id(i, j - 1, k)], index[id(i, j, k)], index[id(i - 1, j, k)], !a);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(tri);
    return g;
  }

  const parts = [
    mesh(body, stepBody, [0.95, -0.12, 1.45, -2.1, 1.25]),
    mesh(head, stepHead, [0.85, -0.1, 2.12, -0.42, 1.95]),
  ];
  const add = (g, shade, x, y, z, rx = 0) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    q.rotateX(rx).translate(x, y, z);
    const n = q.attributes.position.count;
    q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(shade), 3));
    q.setIndex(Array.from({ length: n }, (_, i) => i));
    parts.push(q);
  };
  // Socle et cartouche armorié tenu sous les pattes
  add(new THREE.BoxGeometry(1.5, 0.16, 3.6), 0.86, 0, -0.07, -0.25);
  const shield = (k) => {
    const s = new THREE.Shape();
    s.moveTo(0, -1.95 * k);
    s.bezierCurveTo(0.3 * k, -1.85 * k, 0.62 * k, -1.3 * k, 0.56 * k, -0.75 * k);
    s.bezierCurveTo(0.54 * k, -0.45 * k, 0.72 * k, -0.35 * k, 0.6 * k, -0.02 * k);
    s.bezierCurveTo(0.35 * k, 0.06 * k, 0.2 * k, -0.08 * k, 0, 0.04 * k);
    s.bezierCurveTo(-0.2 * k, -0.08 * k, -0.35 * k, 0.06 * k, -0.6 * k, -0.02 * k);
    s.bezierCurveTo(-0.72 * k, -0.35 * k, -0.54 * k, -0.45 * k, -0.56 * k, -0.75 * k);
    s.bezierCurveTo(-0.62 * k, -1.3 * k, -0.3 * k, -1.85 * k, 0, -1.95 * k);
    return s;
  };
  const relief = (k, depth) => new THREE.ExtrudeGeometry(shield(k), { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, curveSegments: 6 });
  add(relief(1, 0.16), 0.8, 0, 0.02, 1.52, 0);
  add(new THREE.TorusGeometry(0.34, 0.06, 6, 20).scale(1, 1.45, 1), 1, 0, -1.02, 1.76);
  add(new THREE.SphereGeometry(0.3, 12, 8).scale(1, 1.45, 0.25), 0.92, 0, -1.02, 1.72);
  add(new THREE.SphereGeometry(0.16, 10, 7).scale(1.15, 0.9, 0.7), 1, 0, -0.32, 1.76);
  [-1, 1].forEach((k) => {
    add(new THREE.TorusGeometry(0.13, 0.055, 6, 12), 0.95, k * 0.45, -0.28, 1.76);
    add(new THREE.TorusGeometry(0.1, 0.05, 6, 12), 0.95, k * 0.3, -1.58, 1.76);
  });
  return mergeGeometries(parts, false);
}

/* ------------------------------------------------------------ Construction */

export function buildSaintSulpiceMonument(scene) {
  const root = new THREE.Group();
  root.name = 'SaintSulpiceMonument';
  root.position.copy(SAINT_SULPICE_WORLD_POS);
  root.rotation.y = SAINT_SULPICE_ROT_Y;
  scene.add(root);
  root.updateMatrixWorld(true);

  const localToWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld);
  const groundAt = (lx, lz) => {
    const w = localToWorld(lx, 0, lz);
    return getParisElevation(w.x, w.z) - SAINT_SULPICE_WORLD_POS.y;
  };

  // --- Matériaux ---
  const ashlar = createAshlar();
  const flute = createFluting();
  const texFloor = createFloor();
  const texPaint = createPaintings();
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, ...o });
  const basic = (o) => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
  const M = {
    stone: std({ map: ashlar.map, normalMap: ashlar.normalMap, emissive: 0xffd09a, emissiveMap: ashlar.map, emissiveIntensity: 0 }),
    light: std({ color: 0xe6dbc4, emissive: 0xd9b080, emissiveIntensity: 0 }),
    fluted: std({ color: 0xe6dbc4, normalMap: flute.normalMap, emissive: 0xd9b080, emissiveIntensity: 0 }),
    roof: std({ map: createLeadRoof(), roughness: 0.6, metalness: 0.15 }),
    glass: std({ map: createLeadedGlass(false), roughness: 0.25, metalness: 0.2, emissive: 0xffc27a, emissiveIntensity: 0 }),
    plain: std({}),
    water: std({ color: 0x7fa3a8, roughness: 0.12, metalness: 0.25 }),
    veil: std({ color: 0xe6f1f2, roughness: 0.3, transparent: true, opacity: 0.38, depthWrite: false }),
    // intérieur : éclairage précalculé
    iStone: basic({ map: ashlar.map }),
    iPlain: basic({}),
    iFluted: basic({ map: flute.lit }),
    iGlass: new THREE.MeshBasicMaterial({ map: createLeadedGlass(true) }),
    iFloor: basic({ map: texFloor }),
    iPaint: basic({ map: texPaint }),
    iFlame: new THREE.MeshBasicMaterial({ color: 0xffd98a }),
  };
  // Teintes unies : fusionnées dans un seul matériau par couche (couleur portée par les sommets)
  const TINTS = Object.fromEntries(Object.entries({
    lead: 0x7d8790, dark: 0x2b2a29, door: 0x5b3a24, paving: 0xb9b2a4, asphalt: 0x3a3533, marbleWarm: 0xc9a583,
    iLight: 0xddd4c2, iRed: 0x9a6a58, iGreen: 0x5e7268, iWood: 0x7d5a42, iGold: 0xcfa868, iPipe: 0xcfd3d4, iWhite: 0xf6f2ea,
  }).map(([k, hex]) => [k, new THREE.Color(hex)]));
  const PROJECTED = new Set(['stone', 'iStone', 'iFloor', 'roof']);
  const INTERIOR_MATS = Object.entries(M).filter(([k]) => /^i[A-Z]/.test(k)).map(([, m]) => m);

  // --- Accumulateur : couche -> matériau -> géométries ---
  const layers = { shell: {}, detail: {}, place: {}, inside: {} };
  const mtx = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const vPos = new THREE.Vector3();
  const vOne = new THREE.Vector3(1, 1, 1);

  function put(layer, mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    quat.setFromEuler(eul.set(rx, ry, rz, 'YXZ'));
    g.applyMatrix4(mtx.compose(vPos.set(x, y, z), quat, vOne));
    (layers[layer][mat] ??= []).push(g);
  }
  const boxCache = new Map();
  function box(layer, mat, w, h, d, x, y, z, ry = 0) {
    const k = `${w}|${h}|${d}`;
    if (!boxCache.has(k)) boxCache.set(k, new THREE.BoxGeometry(w, h, d).toNonIndexed());
    put(layer, mat, boxCache.get(k), x, y, z, ry);
  }
  const cyl = (layer, mat, rt, rb, h, seg, x, y, z, rx = 0, rz = 0) =>
    put(layer, mat, new THREE.CylinderGeometry(rt, rb, h, seg), x, y, z, 0, rx, rz);
  const facing = (dx, dz) => Math.atan2(dx, dz); // rotation amenant +Z sur (dx, dz)

  /**
   * Mur orienté : (cx, cz) = milieu du parement, (dx, dz) = normale sortante.
   * Chaque baie peut recevoir un vitrage et une archivolte en relief.
   */
  function wall(layer, mat, { cx, cz, dx, dz, w, y, h, t, open = [], glass = null, trim = null, trimW = 0.4, recess = 0.6 }) {
    const ry = facing(dx, dz);
    put(layer, mat, archedWallGeo(w, h, t, open), cx - dx * t, y, cz - dz * t, ry);
    open.forEach((o) => {
      if (glass) put(layer, glass, glassGeo(o), cx - dx * t * recess, y, cz - dz * t * recess, ry);
      if (trim) put(layer, trim, archivoltGeo(o, trimW, 0.2), cx - dx * 0.02, y, cz - dz * 0.02, ry);
    });
  }

  function cornice(layer, mat, cx, cz, dx, dz, len, y, h, out) {
    put(layer, mat, corniceGeo(len, h, out), cx, y, cz, facing(dx, dz));
  }

  // Colonnes : base attique, fût galbé, chapiteau selon l'ordre
  function column(layer, order, x, y, z, h, r, { shaft = 'fluted', trim = 'light', seg = 16, ry = 0 } = {}) {
    const capH = order === 'corinthian' ? r * 2.2 : r * 0.95;
    const L = (pts, m, s = seg) => put(layer, m, new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a * r, b)), s), x, y, z, ry);
    box(layer, trim, r * 2.7, r * 0.34, r * 2.7, x, y + r * 0.17, z, ry);
    L([[1.32, r * 0.34], [1.34, r * 0.5], [1.14, r * 0.62], [1.2, r * 0.78], [1.0, r * 0.9]], trim);
    const top = h - capH;
    L([[1.0, r * 0.9], [0.985, r * 0.9 + (top - r) * 0.35], [0.86, top]], shaft);
    if (order === 'doric') {
      L([[0.86, top], [0.94, top + capH * 0.2], [0.88, top + capH * 0.3], [1.2, top + capH * 0.66]], trim);
      box(layer, trim, r * 2.55, capH * 0.34, r * 2.55, x, y + h - capH * 0.17, z, ry);
    } else if (order === 'ionic') {
      L([[0.86, top], [1.1, top + capH * 0.6]], trim);
      [-1, 1].forEach((s) => {
        const ox = Math.cos(ry) * s * r * 1.02;
        const oz = -Math.sin(ry) * s * r * 1.02;
        put(layer, trim, new THREE.CylinderGeometry(r * 0.42, r * 0.42, r * 2.1, 10), x + ox, y + top + capH * 0.36, z + oz, ry, Math.PI / 2);
      });
      box(layer, trim, r * 2.5, capH * 0.26, r * 2.3, x, y + h - capH * 0.13, z, ry);
    } else {
      L([[0.86, top], [0.96, top + capH * 0.08], [0.9, top + capH * 0.12], [1.02, top + capH * 0.5], [1.34, top + capH * 0.88]], trim, 12);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        [[0.3, 1.02], [0.62, 1.16]].forEach(([q, rr], tier) => {
          const b = a + tier * 0.39;
          put(layer, trim, new THREE.ConeGeometry(r * 0.26, r * 0.85, 4), x + Math.sin(b) * r * rr, y + top + capH * q, z + Math.cos(b) * r * rr, b, 0.32);
        });
      }
      box(layer, trim, r * 2.7, capH * 0.12, r * 2.7, x, y + h - capH * 0.06, z, ry);
    }
  }

  // Pilastre plat adossé (cx, cz = nu du mur)
  function pilaster(layer, mat, trim, cx, cz, dx, dz, y, h, w, d, capital = 'plain') {
    const ry = facing(dx, dz);
    const at = (m, bw, bh, bd, by) => box(layer, m, bw, bh, bd, cx + dx * bd / 2, by, cz + dz * bd / 2, ry);
    const capH = capital === 'corinthian' ? w * 1.05 : w * 0.45;
    at(trim, w * 1.24, w * 0.4, d * 1.35, y + w * 0.2);
    at(trim, w * 1.12, w * 0.18, d * 1.18, y + w * 0.49);
    at(mat, w, h - capH - w * 0.5, d, y + w * 0.5 + (h - capH - w * 0.5) / 2);
    if (capital === 'corinthian') {
      const yc = y + h - capH;
      at(trim, w * 1.08, w * 0.1, d * 1.25, yc);
      at(trim, w * 1.0, capH * 0.8, d * 1.1, yc + capH * 0.42);
      const sx = Math.cos(ry);
      const sz = -Math.sin(ry);
      for (let tier = 0; tier < 2; tier++) {
        for (let k = 0; k < 4 - tier; k++) {
          const o = ((k + 0.5) / (4 - tier) - 0.5) * w * 0.98;
          put(layer, trim, new THREE.ConeGeometry(w * 0.15, w * 0.46, 4), cx + dx * d * 1.15 + sx * o, yc + capH * (0.26 + tier * 0.3), cz + dz * d * 1.15 + sz * o, ry, 0.3);
        }
      }
      [-1, 1].forEach((s) => put(layer, trim, new THREE.CylinderGeometry(w * 0.15, w * 0.15, d * 1.5, 8), cx + dx * d * 0.8 + sx * s * w * 0.52, yc + capH * 0.8, cz + dz * d * 0.8 + sz * s * w * 0.52, ry, Math.PI / 2));
      at(trim, w * 1.34, capH * 0.14, d * 1.7, y + h - capH * 0.07);
    } else {
      at(trim, w * 1.08, capH * 0.35, d * 1.2, y + h - capH * 0.82);
      at(trim, w * 1.22, capH * 0.4, d * 1.4, y + h - capH * 0.2);
    }
  }

  // Figure drapée (silhouette, pas un portrait sculpté)
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg);
  const robeStanding = lathe([[0, 0], [0.17, 0], [0.165, 0.05], [0.125, 0.35], [0.12, 0.56], [0.145, 0.7], [0.15, 0.78], [0.1, 0.825], [0.04, 0.845], [0.038, 0.875]], 10);
  const robeSeated = lathe([[0, 0], [0.24, 0], [0.22, 0.08], [0.17, 0.3], [0.13, 0.42], [0.16, 0.58], [0.16, 0.66], [0.1, 0.71], [0.045, 0.73], [0.04, 0.76]], 10);
  function statue(layer, mat, x, y, z, h, ry = 0, seated = false) {
    const fx = Math.sin(ry);
    const fz = Math.cos(ry);
    const drop = seated ? 0.115 : 0;
    // (droite, haut, avant) exprimés en fraction de la hauteur
    const at = (a, b, c) => [x + (fz * a + fx * c) * h, y + b * h, z + (-fx * a + fz * c) * h];
    const s = (seated ? robeSeated : robeStanding).clone();
    s.scale(h, h, h * 0.72);
    put(layer, mat, s, x, y, z, ry);
    const head = new THREE.SphereGeometry(h * 0.062, 9, 7);
    head.scale(0.85, 1.12, 1);
    put(layer, mat, head, ...at(0, 0.925 - drop, 0.012), ry);
    [-1, 1].forEach((k) => {
      put(layer, mat, new THREE.CylinderGeometry(h * 0.04, h * 0.032, h * 0.22, 6), ...at(k * 0.155, 0.68 - drop, 0.01), ry, -0.12, k * 0.16);
      put(layer, mat, new THREE.CylinderGeometry(h * 0.032, h * 0.024, h * 0.2, 6), ...at(k * 0.12, 0.58 - drop, 0.1), ry, -1.25, -k * 0.3);
    });
    if (seated) {
      box(layer, mat, h * 0.44, h * 0.16, h * 0.36, ...at(0, 0.3, 0.16), ry);
      box(layer, mat, h * 0.4, h * 0.32, h * 0.12, ...at(0, 0.16, 0.3), ry);
      box(layer, mat, h * 0.5, h * 0.7, h * 0.1, ...at(0, 0.35, -0.16), ry);
    }
  }

  // Balustrades : dés & lisses fusionnés, balustres instanciés
  const balusters = [];
  function balustrade(x0, z0, x1, z1, y, h = 1.25) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ry = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    box('shell', 'light', len, 0.2, 0.5, mx, y + 0.1, mz, ry);
    box('shell', 'light', len, 0.18, 0.55, mx, y + h - 0.09, mz, ry);
    const parts = Math.max(1, Math.round(len / 4.6));
    for (let i = 0; i <= parts; i++) box('shell', 'light', 0.7, h + 0.06, 0.62, x0 + (x1 - x0) * i / parts, y + h / 2, z0 + (z1 - z0) * i / parts, ry);
    const n = Math.floor(len / 0.62);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      balusters.push([x0 + (x1 - x0) * t, y + 0.2, z0 + (z1 - z0) * t, h - 0.38]);
    }
  }

  function triglyphs(cx, cz, dx, dz, len, y, h) {
    const ry = facing(dx, dz);
    const n = Math.round(len / 1.9);
    for (let i = 0; i < n; i++) {
      const o = ((i + 0.5) / n - 0.5) * len;
      const x = cx + Math.cos(ry) * o + dx * 0.24;
      const z = cz - Math.sin(ry) * o + dz * 0.24;
      [-0.24, 0, 0.24].forEach((q) => box('detail', 'light', 0.17, h, 0.24, x + Math.cos(ry) * q, y + h / 2, z - Math.sin(ry) * q, ry));
    }
  }

  function pediment(layer, cx, cz, dx, dz, w, y, h, d) {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    const ry = facing(dx, dz);
    put(layer, 'stone', new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), cx, y, cz, ry);
    const L = Math.hypot(w / 2, h) + 0.35;
    const a = Math.atan2(h, w / 2);
    [-1, 1].forEach((k) => {
      const g = new THREE.BoxGeometry(L, 0.42, d + 0.55);
      g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-k * a));
      g.translate(k * w / 4, h / 2 + 0.1, d / 2 + 0.2);
      put(layer, 'light', g, cx, y, cz, ry);
    });
  }

  /* ===================================================== 1. SOCLE & MURS BAS */
  box('shell', 'stone', 80, 7, OUT * 2 + 0.6, -7, FLOOR - 3.55, 0);
  box('shell', 'stone', 17.8, 7, ARM * 2 + 0.6, 12, FLOOR - 3.55, 0);
  put('shell', 'stone', new THREE.CylinderGeometry(OUT + 0.3, OUT + 0.3, 7, 28, 1, false, 0, Math.PI), APSE_X, FLOOR - 3.55, 0);
  box('shell', 'stone', 6, 7, 12, 54, FLOOR - 3.55, 0);
  put('shell', 'stone', new THREE.CylinderGeometry(4.6, 4.6, 7, 16), 55, FLOOR - 3.55, 0);

  const LOW_WIN = { x: 0, w: 3.5, y0: 5.4, spring: 9.4 };
  [-1, 1].forEach((s) => {
    [...NAVE_BAYS, ...CHOIR_BAYS].forEach((b) => {
      const o = { ...LOW_WIN, w: Math.min(3.5, b.w * 0.45) };
      wall('shell', 'stone', { cx: b.x, cz: s * OUT, dx: 0, dz: s, w: b.w, y: FLOOR, h: 13, t: 1, open: [o], glass: 'glass', trim: 'light' });
      box('detail', 'light', o.w + 1.4, 0.35, 0.5, b.x, FLOOR + 5.0, s * (OUT + 0.15));
      box('detail', 'light', 0.7, 1.1, 0.45, b.x, FLOOR + 9.4 + o.w / 2 + 0.25, s * (OUT + 0.2));
    });
    [-43.1, -34.2, -24.4, -14.6, -4.8, 2.5].forEach((x) => pilaster('shell', 'stone', 'light', x, s * OUT, 0, s, FLOOR, 13, 1.5, 0.42));
    [22.0, 26, 32.6].forEach((x) => pilaster('shell', 'stone', 'light', x, s * OUT, 0, s, FLOOR, 13, 1.3, 0.42));
    cornice('shell', 'light', (NAVE_W + 3.4) / 2, s * OUT, 0, s, 3.4 - NAVE_W, FLOOR + 13, 1.9, 0.95);
    cornice('shell', 'light', 26.8, s * OUT, 0, s, 12.6, FLOOR + 13, 1.9, 0.95);
    box('shell', 'lead', 47.4, 0.4, 13.4, -20.3, LOW_TOP, s * 15.3);
    box('shell', 'lead', 12.4, 0.4, 13.4, 26.8, LOW_TOP, s * 15.3);
    balustrade(NAVE_W, s * (OUT + 0.2), 3.2, s * (OUT + 0.2), LOW_TOP + 0.1);
  });

  // Chevet : 7 pans rayonnants, celui de l'axe ouvre sur la chapelle de la Vierge
  const PAN = Math.PI / 7;
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * PAN;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const R = OUT * Math.cos(PAN / 2);
    const w = 2 * OUT * Math.sin(PAN / 2);
    const axis = i === 3;
    wall('shell', 'stone', { cx: APSE_X + dx * R, cz: dz * R, dx, dz, w, y: FLOOR, h: 13, t: 1, open: [axis ? { x: 0, w: 9.4, y0: 0, spring: 7.6, rise: 4.6 } : LOW_WIN], glass: axis ? null : 'glass', trim: axis ? null : 'light' });
    cornice('shell', 'light', APSE_X + dx * R, dz * R, dx, dz, w + 0.4, FLOOR + 13, 1.9, 0.95);
    const b = a + PAN / 2;
    if (i < 6) pilaster('shell', 'stone', 'light', APSE_X + Math.cos(b) * (OUT - 0.2), Math.sin(b) * (OUT - 0.2), Math.cos(b), Math.sin(b), FLOOR, 13, 1.3, 0.6);
  }
  {
    const patch = new Patch();
    patch.grid(21, 1, (u, v) => {
      const a = -Math.PI / 2 + u * Math.PI;
      const q = 8 + v * (OUT - 8);
      return { p: [Math.cos(a) * q, 0, Math.sin(a) * q], n: [0, 1, 0] };
    });
    put('shell', 'lead', patch.geo(), APSE_X, LOW_TOP + 0.2, 0);
  }

  // Chapelle de la Vierge, en saillie vers la rue Garancière
  [-1, 1].forEach((s) => {
    wall('shell', 'stone', { cx: 53.5, cz: s * 5.6, dx: 0, dz: s, w: 4.6, y: FLOOR, h: 13, t: 1 });
    cornice('shell', 'light', 53.5, s * 5.6, 0, s, 5, FLOOR + 13, 1.6, 0.75);
  });
  put('shell', 'stone', new THREE.CylinderGeometry(4.3, 4.3, 13, 18, 1, true, -0.25, Math.PI + 0.5), 55, FLOOR + 6.5, 0);
  put('shell', 'light', new THREE.CylinderGeometry(4.95, 4.4, 1.6, 18, 1, false, -0.25, Math.PI + 0.5), 55, FLOOR + 13.8, 0);
  [-1, 1].forEach((s) => wall('shell', 'stone', { cx: 55.8, cz: s * 4.7, dx: 1, dz: 0, w: 1.8, y: FLOOR, h: 13, t: 0.8 }));
  put('shell', 'lead', new THREE.LatheGeometry([[6.4, 0], [6.3, 0.7], [5.6, 2.6], [4.2, 4.3], [2.2, 5.4], [1.1, 5.7], [1.1, 7.4], [0.7, 8.0], [0, 8.4]].map(([x, y]) => new THREE.Vector2(x, y)), 20), 51, FLOOR + 14.7, 0);

  /* =============================================== 2. VAISSEAU HAUT & TOITURE */
  const highWin = (bw) => ({ x: 0, w: bw * 0.56, y0: 7.2, spring: SPRING - LOW_TOP, rise: 4.2 });
  [-1, 1].forEach((s) => {
    [...NAVE_BAYS, ...CHOIR_BAYS].forEach((b) => {
      wall('shell', 'stone', { cx: b.x, cz: s * 8.6, dx: 0, dz: s, w: b.w, y: LOW_TOP, h: HIGH_TOP - LOW_TOP, t: 1, open: [highWin(b.w)], glass: 'glass', trim: 'light' });
    });
    cornice('shell', 'light', (NAVE_W + 3.4) / 2, s * 8.6, 0, s, 3.4 - NAVE_W, HIGH_TOP - 0.6, 1.9, 1.0);
    cornice('shell', 'light', 26.8, s * 8.6, 0, s, 12.8, HIGH_TOP - 0.6, 1.9, 1.0);
  });

  // Contreforts en grande console renversée
  const fin = new THREE.Shape();
  fin.moveTo(0, 0);
  fin.lineTo(9.6, 0);
  fin.lineTo(9.6, 1.7);
  fin.bezierCurveTo(6.8, 1.9, 6.2, 4.2, 4.4, 5.4);
  fin.bezierCurveTo(2.2, 6.9, 1.7, 9.4, 1.6, 12.6);
  fin.lineTo(0, 12.6);
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 1.1, bevelEnabled: false, curveSegments: 7 });
  finGeo.translate(0, 0, -0.55);
  function buttress(x, z, dx, dz) {
    const ry = Math.atan2(-dz, dx);
    put('shell', 'stone', finGeo, x, LOW_TOP, z, ry);
    box('detail', 'light', 1.5, 0.35, 1.5, x + dx * 9, LOW_TOP + 1.85, z + dz * 9, ry);
  }
  [-1, 1].forEach((s) => {
    for (let i = 1; i <= 4; i++) buttress(NAVE_W + i * 9.8, s * 8.6, 0, s);
    buttress(26, s * 8.6, 0, s);
  });

  // Abside haute à 5 pans
  const PAN5 = Math.PI / 5;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * PAN5;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const R = 8.6 * Math.cos(PAN5 / 2);
    const w = 2 * 8.6 * Math.sin(PAN5 / 2);
    wall('shell', 'stone', { cx: APSE_X + dx * R, cz: dz * R, dx, dz, w, y: LOW_TOP, h: HIGH_TOP - LOW_TOP, t: 1, open: [{ x: 0, w: 2.6, y0: 4.6, spring: 9.2 }], glass: 'glass', trim: 'light' });
    cornice('shell', 'light', APSE_X + dx * R, dz * R, dx, dz, w + 0.6, HIGH_TOP - 0.6, 1.9, 1.0);
    if (i < 4) {
      const b = a + PAN5 / 2;
      buttress(APSE_X + Math.cos(b) * 8.4, Math.sin(b) * 8.4, Math.cos(b), Math.sin(b));
    }
  }
  const gable = (half, rise, len) => {
    const s = new THREE.Shape([new THREE.Vector2(-half, 0), new THREE.Vector2(half, 0), new THREE.Vector2(0, rise)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    return g;
  };
  const roofY = HIGH_TOP + 1.2;
  put('shell', 'roof', gable(9.3, RIDGE - roofY, APSE_X + 46), (APSE_X - 46) / 2, roofY, 0, Math.PI / 2);
  put('shell', 'roof', gable(8.7, RIDGE - roofY - 0.3, ARM * 2 - 1), 12, roofY, 0);
  put('shell', 'roof', new THREE.ConeGeometry(9.3, RIDGE - roofY, 14, 1, false, 0, Math.PI), APSE_X, (RIDGE + roofY) / 2, 0);
  box('detail', 'lead', APSE_X + 46, 0.35, 0.5, (APSE_X - 46) / 2, RIDGE, 0);

  /* ================================================= 3. TRANSEPT & SES PORTAILS */
  [-1, 1].forEach((s) => {
    [3.4, 20.6].forEach((x) => {
      const dx = x < 10 ? -1 : 1;
      wall('shell', 'stone', { cx: x, cz: s * 18.05, dx, dz: 0, w: 18.9, y: LOW_TOP, h: HIGH_TOP - LOW_TOP, t: 1, open: [{ x: 0, w: 5, y0: 7.2, spring: SPRING - LOW_TOP, rise: 4.2 }], glass: 'glass', trim: 'light' });
      wall('shell', 'stone', { cx: x, cz: s * 24.75, dx, dz: 0, w: 5.5, y: FLOOR, h: LOW_TOP - FLOOR, t: 1 });
      cornice('shell', 'light', x, s * 18.05, dx, 0, 18.9, HIGH_TOP - 0.6, 1.9, 1.0);
      cornice('shell', 'light', x, s * 24.75, dx, 0, 5.5, FLOOR + 13, 1.9, 0.95);
    });
    wall('shell', 'stone', { cx: 12, cz: s * ARM, dx: 0, dz: s, w: 17.2, y: FLOOR, h: 14.8, t: 1, open: [{ x: 0, w: 3.6, y0: 0, spring: 5.4 }], trim: 'light' });
    box('shell', 'door', 3.7, 7.4, 0.3, 12, FLOOR + 3.7, s * (ARM - 0.7));
    wall('shell', 'stone', { cx: 12, cz: s * ARM, dx: 0, dz: s, w: 17.2, y: LOW_TOP, h: HIGH_TOP - LOW_TOP, t: 1, open: [{ x: 0, w: 5.2, y0: 3.4, spring: 8.6 }], glass: 'glass', trim: 'light' });
    cornice('shell', 'light', 12, s * ARM, 0, s, 18.6, FLOOR + 13, 1.9, 1.5);
    cornice('shell', 'light', 12, s * ARM, 0, s, 18.6, HIGH_TOP - 0.6, 1.9, 1.3);
    [-6.6, -4.2, 4.2, 6.6].forEach((o) => {
      column('shell', 'doric', 12 + o, FLOOR, s * (ARM + 0.45), 13, 0.68, { seg: 12 });
      column('shell', 'corinthian', 12 + o, LOW_TOP + 0.4, s * (ARM + 0.4), HIGH_TOP - LOW_TOP - 1, 0.6, { seg: 12 });
    });
    pediment('shell', 12, s * (ARM - 1.2), 0, s, 18.8, HIGH_TOP + 1.3, 7.2, 1.4);
    put('detail', 'light', new THREE.TorusGeometry(1.3, 0.2, 6, 18), 12, HIGH_TOP + 4, s * (ARM + 0.3));
    for (let k = 0; k < 6; k++) box('shell', 'light', 9 + k * 0.7, 0.36, 0.45, 12, FLOOR - 0.18 - k * 0.3, s * (ARM + 0.5 + k * 0.42));
  });

  /* ===================================== 4. FAÇADE DE SERVANDONI (PLACE, OUEST) */
  const Z_COL = [-11.4, -7.2, -2.6, 2.6, 7.2, 11.4];
  const Y2 = 17.9;     // sol de la loggia
  const TOP = 33.4;    // dessus du second entablement
  for (let k = 0; k < 9; k++) {
    const h = FLOOR - k * 0.2;
    box('shell', 'light', 0.5, h + 2.2, 52, -58.6 - k * 0.42, (h - 2.2) / 2, 0);
  }
  box('shell', 'stone', 15, 7, 52, -51, FLOOR - 3.52, 0);
  Z_COL.forEach((z) => {
    column('shell', 'doric', -56.6, FLOOR, z, 12.9, 0.86);
    column('shell', 'doric', -53.2, FLOOR, z, 12.9, 0.82);
    column('shell', 'ionic', -56.6, Y2 + 1.2, z, 11.6, 0.7, { ry: Math.PI / 2 });
    box('shell', 'light', 2, 1.2, 1.9, -56.6, Y2 + 0.6, z);
  });
  // Mur du fond du porche : portail central ouvert, deux portes latérales
  wall('shell', 'stone', {
    cx: -47, cz: 0, dx: -1, dz: 0, w: 25, y: FLOOR, h: 12.9, t: 1.2, trim: 'light',
    open: [{ x: 0, w: 4, y0: 0, spring: 6.6 }, { x: -8.6, w: 2.8, y0: 0, spring: 5 }, { x: 8.6, w: 2.8, y0: 0, spring: 5 }],
  });
  [-8.6, 8.6].forEach((z) => {
    box('shell', 'door', 0.3, 6.6, 2.9, -46.2, FLOOR + 3.3, z);
    for (let k = 0; k < 6; k++) box('detail', 'door', 0.2, 1.6, 1.0, -46.4, FLOOR + 1.1 + Math.floor(k / 2) * 1.9, z + (k % 2 ? 0.66 : -0.66));
  });
  [-1.95, 1.95].forEach((z) => box('shell', 'door', 2.3, 6.8, 0.2, -44.9, FLOOR + 3.4, z));
  [-5, 5].forEach((z) => statue('detail', 'light', -47.9, FLOOR + 1.4, z, 3.2, -Math.PI / 2));
  [-5, 5].forEach((z) => box('detail', 'light', 1.2, 1.4, 1.5, -47.7, FLOOR + 0.7, z));
  box('shell', 'stone', 11.4, 3.1, 25, -52, 16.3, 0); // plafond du porche + sol de la loggia
  cornice('shell', 'light', -57.4, 0, -1, 0, 25.2, 14.7, 3.2, 1.35);
  triglyphs(-57.5, 0, -1, 0, 25, 15.7, 0.95);
  // Étage ionique : loggia à cinq arcades
  wall('shell', 'stone', {
    cx: -55.4, cz: 0, dx: -1, dz: 0, w: 25, y: Y2, h: 12.9, t: 1.5, trim: 'light', trimW: 0.35,
    open: [-9.4, -4.9, 0, 4.9, 9.4].map((x) => ({ x, w: x ? 2.7 : 3.4, y0: 0, spring: 7.4 })),
  });
  wall('shell', 'stone', { cx: -47, cz: 0, dx: -1, dz: 0, w: 25, y: Y2, h: 13, t: 1.2, open: [{ x: 0, w: 3.4, y0: 1.2, spring: 6.6 }], glass: 'glass', trim: 'light' });
  box('shell', 'stone', 11.4, 1.6, 25, -52, TOP - 1.6, 0);
  cornice('shell', 'light', -57.2, 0, -1, 0, 25.2, 30.7, 2.8, 1.3);
  box('shell', 'light', 11, 0.3, 25, -52, TOP, 0);
  balustrade(-57.9, -12.3, -57.9, 12.3, TOP, 1.6);
  [-9.4, -4.9, 4.9, 9.4].forEach((z) => balustrade(-56.4, z - 1.3, -56.4, z + 1.3, Y2, 1.2));
  // Mur pignon au-dessus de la façade
  wall('shell', 'stone', { cx: -46.2, cz: 0, dx: -1, dz: 0, w: 18.4, y: TOP - 0.5, h: 0.8, t: 1 });

  /* ============================================================= 5. LES TOURS */
  const T = { x: -51, half: 6.6 };
  [-1, 1].forEach((s) => {
    const cz = s * 19;
    const north = s === -1;
    const dirs = [[-1, 0], [0, s], [1, 0], [0, -s]];
    // Deux étages de la façade, communs aux deux tours
    dirs.forEach(([dx, dz], di) => {
      const cx = T.x + dx * T.half;
      const z = cz + dz * T.half;
      const visible = di < 2;
      const low = { x: 0, w: 3, y0: visible ? 2.6 : 9.6, spring: visible ? 7.6 : 10 };
      wall('shell', 'stone', { cx, cz: z, dx, dz, w: 13.2, y: FLOOR, h: 12.9, t: 1.1, open: visible ? [low] : [], glass: 'glass', trim: 'light' });
      wall('shell', 'stone', { cx, cz: z, dx, dz, w: 13.2, y: 14.7, h: 18.7, t: 1.1, open: visible ? [{ x: 0, w: 3, y0: 5.4, spring: 10.6 }] : [], glass: 'glass', trim: 'light' });
      if (visible) {
        cornice('shell', 'light', cx, z, dx, dz, 14.6, 14.7, 3.2, 1.2);
        triglyphs(cx, z, dx, dz, 13, 15.7, 0.95);
        const tx = Math.abs(dz);
        const tz = Math.abs(dx);
        [-5.4, -3.2, 3.2, 5.4].forEach((o) => {
          if (di === 0) {
            column('shell', 'doric', cx - 0.35, FLOOR, z + o, 12.9, 0.8, { seg: 14 });
            column('shell', 'ionic', cx - 0.3, Y2 + 0.5, z + o, 12.3, 0.68, { seg: 14, ry: Math.PI / 2 });
          } else {
            pilaster('shell', 'light', 'light', cx + tx * o, z + tz * o, dx, dz, FLOOR, 12.9, 1.35, 0.4);
            pilaster('shell', 'light', 'light', cx + tx * o, z + tz * o, dx, dz, Y2 + 0.4, 12.4, 1.2, 0.36);
          }
        });
        put('detail', 'light', new THREE.TorusGeometry(1.15, 0.2, 6, 18), cx + dx * 0.12, 13.0, z + dz * 0.12, facing(dx, dz));
      }
      cornice('shell', 'light', cx, z, dx, dz, 14.6, 30.7, 2.8, 1.2);
    });
    box('shell', 'light', 13.6, 0.4, 13.6, T.x, TOP, cz);
    dirs.forEach(([dx, dz]) => {
      const e = T.half + 0.5;
      balustrade(T.x + dx * e - Math.abs(dz) * e, cz + dz * e - Math.abs(dx) * e, T.x + dx * e + Math.abs(dz) * e, cz + dz * e + Math.abs(dx) * e, TOP + 0.1, 1.5);
    });

    // Étage carré du beffroi
    const hq = 5.9;
    const y3 = TOP + 0.3;
    const h3 = north ? 20.4 : 19.4;
    const ped = 2.6; // piédestal continu sous l'ordre
    dirs.forEach(([dx, dz]) => {
      const cx = T.x + dx * hq;
      const z = cz + dz * hq;
      const o = { x: 0, w: 3.6, y0: 5, spring: north ? 12.6 : 11.8 };
      wall('shell', 'stone', { cx, cz: z, dx, dz, w: hq * 2, y: y3, h: h3, t: 0.9, open: [o], trim: 'light', trimW: north ? 0.4 : 0.3 });
      put('shell', 'dark', glassGeo(o), cx - dx * 0.7, y3, z - dz * 0.7, facing(dx, dz));
      for (let k = 0; k < 10; k++) box('detail', 'door', dx ? 0.35 : o.w, 0.14, dx ? o.w : 0.35, cx - dx * 0.5, y3 + 5.5 + k * 0.8, z - dz * 0.5);
      cornice('shell', 'light', cx, z, dx, dz, hq * 2 + 1.4, y3 + ped - 0.5, 0.5, 0.7);
      box('shell', 'stone', dx ? 0.7 : hq * 2 + 1, ped - 0.5, dx ? hq * 2 + 1 : 0.7, cx + dx * 0.2, y3 + (ped - 0.5) / 2, z + dz * 0.2);
      const tx = Math.abs(dz);
      const tz = Math.abs(dx);
      if (north) {
        [-5.2, -3.4, 3.4, 5.2].forEach((q) => column('shell', 'corinthian', cx + tx * q + dx * 0.2, y3 + ped, z + tz * q + dz * 0.2, h3 - ped, 0.62, { seg: 12 }));
        cornice('shell', 'light', cx, z, dx, dz, hq * 2 + 1.6, y3 + h3, 1.7, 1.0);
        pediment('shell', cx, z, dx, dz, hq * 2 + 1.4, y3 + h3 + 1.7, 2.9, 0.7);
      } else {
        [-4.9, -3.2, 3.2, 4.9].forEach((q) => pilaster('shell', 'stone', 'light', cx + tx * q, z + tz * q, dx, dz, y3 + ped, h3 - ped, 1.2, 0.35));
        cornice('shell', 'light', cx, z, dx, dz, hq * 2 + 1.4, y3 + h3, 1.5, 0.85);
      }
    });
    const y4 = y3 + h3 + (north ? 1.7 : 1.5);
    box('shell', 'light', hq * 2 + 0.6, 0.5, hq * 2 + 0.6, T.x, y4 - 0.2, cz);
    if (north) {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
        box('shell', 'light', 1.3, 1.6, 1.3, T.x + a * 5.5, y4 + 0.8, cz + b * 5.5);
        statue('detail', 'light', T.x + a * 5.5, y4 + 1.6, cz + b * 5.5, 3.4, facing(a, b));
      });
    } else {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => put('shell', 'stone', new THREE.CylinderGeometry(0.4, 1.5, 3, 4), T.x + a * 5, y4 + 1.5, cz + b * 5, Math.PI / 4));
    }

    // Étage circulaire : 73 m au nord, 68 m au sud
    const r = north ? 5.2 : 5.05;
    const top = north ? 73 : 68;
    const y5 = y4 + 0.2;
    const hDrum = top - 1.7 - 1.8 - y5;
    const NB = 8;
    for (let k = 0; k < NB; k++) {
      const a = (k / NB) * Math.PI * 2;
      const dx = Math.cos(a);
      const dz = Math.sin(a);
      const ap = r * Math.cos(Math.PI / NB);
      const w = 2 * r * Math.sin(Math.PI / NB);
      const o = { x: 0, w: 2, y0: 2.6, spring: hDrum - 3.2 };
      const openHere = north || k % 2 === 0;
      wall('shell', 'stone', { cx: T.x + dx * ap, cz: cz + dz * ap, dx, dz, w, y: y5, h: hDrum, t: 0.6, open: openHere ? [o] : [], trim: 'light', trimW: 0.25 });
      if (openHere) put('shell', 'dark', glassGeo(o), T.x + dx * (ap - 0.5), y5, cz + dz * (ap - 0.5), facing(dx, dz));
      const b = a + Math.PI / NB;
      const bx = Math.cos(b);
      const bz = Math.sin(b);
      if (north) {
        [-0.17, 0.17].forEach((q) => column('shell', 'corinthian', T.x + Math.cos(b + q) * (r + 0.3), y5 + 1.6, cz + Math.sin(b + q) * (r + 0.3), hDrum - 1.6, 0.46, { seg: 10 }));
      } else {
        pilaster('shell', 'stone', 'light', T.x + bx * (r - 0.15), cz + bz * (r - 0.15), bx, bz, y5 + 1.2, hDrum - 1.2, 1.15, 0.45);
      }
    }
    const ring = (rr, h, y) => put('shell', 'light', new THREE.CylinderGeometry(rr, rr - 0.25, h, 24), T.x, y + h / 2, cz);
    ring(r + 0.95, north ? 1.5 : 1.1, y5);
    ring(r + 0.55, 0.9, y5 + hDrum);
    ring(r + 1.05, 0.9, y5 + hDrum + 0.9);
    if (north) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const b = ((k + 1) / 12) * Math.PI * 2;
        const q = r + 0.4;
        balustrade(T.x + Math.cos(a) * q, cz + Math.sin(a) * q, T.x + Math.cos(b) * q, cz + Math.sin(b) * q, top - 1.7, 1.7);
      }
    } else {
      put('shell', 'light', new THREE.CylinderGeometry(r + 0.35, r + 0.35, 1.7, 24), T.x, top - 0.85, cz);
    }
  });

  /* ============================================================= 6. INTÉRIEUR */
  const IN = 'inside';
  const Yf = FLOOR + 0.02;

  // Sols
  box(IN, 'iFloor', 51, 0.04, 41.6, -20.5, Yf, 0);
  box(IN, 'iFloor', 14, 0.04, 52.6, 12, Yf, 0);
  box(IN, 'iFloor', 14, 0.04, 41.6, 26, Yf, 0);
  put(IN, 'iFloor', new THREE.CylinderGeometry(20.8, 20.8, 0.04, 24, 1, false, 0, Math.PI), APSE_X, Yf, 0);
  box(IN, 'iFloor', 8, 0.05, 9, 54, Yf, 0);

  // Un pan intérieur complet : arcade, entablement, vitrage haut
  function arcade(cx, cz, dx, dz, w, o, thick) {
    wall(IN, 'iStone', { cx, cz, dx, dz, w, y: FLOOR, h: 17, t: thick, open: [o], trim: 'iLight', trimW: 0.45 });
    box(IN, 'iStone', w, 2.5, 0.5, cx - dx * 0.25, 23.75, cz - dz * 0.25, facing(dx, dz));
  }
  // Allège sous les départs d'arc
  function impost(cx, cz, w, thick, y) { box(IN, 'iLight', w, 0.5, thick + 0.36, cx, y, cz); }

  const MOD = [];
  function entablature(cx, cz, dx, dz, len) {
    cornice(IN, 'iLight', cx, cz, dx, dz, len, 18.7, 3.8, 1.15);
    const ry = facing(dx, dz);
    const n = Math.floor(len / 0.95);
    for (let i = 0; i < n; i++) MOD.push([cx + Math.cos(ry) * ((i + 0.5) / n - 0.5) * len + dx * 0.62, cz - Math.sin(ry) * ((i + 0.5) / n - 0.5) * len + dz * 0.62, ry]);
  }

  function lunetteGlass(cx, cz, dx, dz, lh, lr) {
    const o = { x: 0, w: lh * 1.8, y0: 0.05, spring: 0.12, rise: lr * 0.92 };
    put(IN, 'iGlass', glassGeo(o), cx - dx * 0.02, SPRING, cz - dz * 0.02, facing(dx, dz));
    const s = new THREE.Shape();
    s.moveTo(-lh - 0.1, 0);
    s.lineTo(lh + 0.1, 0);
    s.absellipse(0, 0, lh + 0.1, lr + 0.1, 0, Math.PI, false, 0);
    put(IN, 'iLight', new THREE.ShapeGeometry(s, 8), cx - dx * 0.06, SPRING, cz - dz * 0.06, facing(dx, dz));
  }

  const doubleau = (R, w) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, R, 0, Math.PI, false);
    s.absarc(0, 0, R - 0.32, Math.PI, 0, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, curveSegments: 12 });
    g.translate(0, 0, -w / 2);
    return g;
  };

  // Vaisseau central, bas-côtés et chapelles, travée par travée
  let paintIndex = 2;
  function painting(cx, y, cz, dx, dz, w, h, index) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((index % 4) + 0.02 + uv.getX(i) * 0.96) / 4, 1 - (Math.floor(index / 4) + 0.98 - uv.getY(i) * 0.96) / 2);
    const ry = facing(dx, dz);
    put(IN, 'iPaint', g, cx + dx * 0.16, y, cz + dz * 0.16, ry);
    box(IN, 'iGold', w + 0.5, h + 0.5, 0.2, cx + dx * 0.02, y, cz + dz * 0.02, ry);
  }
  function altar(cx, cz, dx, dz) {
    const ry = facing(dx, dz);
    const px = Math.cos(ry);
    const pz = -Math.sin(ry);
    const at = (m, w, h, d, o, y, along = 0) => box(IN, m, w, h, d, cx + dx * o + px * along, FLOOR + y, cz + dz * o + pz * along, ry);
    at('iLight', 4.6, 0.3, 2.6, 1.4, 0.15);
    at('iGreen', 2.7, 1.1, 1.0, 0.9, 0.85);
    at('iWhite', 3.0, 0.14, 1.2, 0.9, 1.47);
    [-1.75, 1.75].forEach((o) => at('iRed', 0.42, 3.0, 0.42, 0.35, 3.2, o));
    at('iLight', 4.4, 0.45, 0.8, 0.35, 4.95);
    [-0.9, 0.9].forEach((o) => at('iGold', 0.12, 0.7, 0.12, 0.8, 1.9, o));
    painting(cx, FLOOR + 3.2, cz, dx, dz, 2.5, 2.8, paintIndex);
    paintIndex = paintIndex === 7 ? 2 : paintIndex + 1;
  }

  function insideBay(b, s, first) {
    const n = [0, -s];
    const ow = b.w > 8 ? 5.4 : 3.9;
    const o = { x: 0, w: ow, y0: 0, spring: 10.6 };
    arcade(b.x, s * NAVE, 0, -s, b.w, o, 1.6);
    // Le premier pilier d'une file n'a qu'une demi-imposte (l'autre moitié donnerait dans le vide)
    const pier = b.w - ow;
    const start = b === NAVE_BAYS[0] || b === CHOIR_BAYS[0];
    impost(b.x - b.w / 2 + (start ? pier / 4 : 0), s * (NAVE + 0.8), start ? pier / 2 : pier, 1.6, FLOOR + 10.4);
    const lh = b.w > 8 ? 2.9 : 2.3;
    lunetteGlass(b.x, s * NAVE, 0, -s, lh, 4.4);
    // Bas-côté
    const aw = AISLE - 8.6;
    const av = vaultBayGeo(b.w, aw / 2, Math.min(ow / 2, 2.2), 2.0);
    put(IN, 'iStone', av, b.x, 13.5, s * (8.6 + aw / 2));
    // Arcade des chapelles
    const cw = b.w > 8 ? 6 : 4.4;
    wall(IN, 'iStone', { cx: b.x, cz: s * AISLE, dx: 0, dz: -s, w: b.w, y: FLOOR, h: 14, t: 0.7, open: [{ x: 0, w: cw, y0: 0, spring: 7.4 }], trim: 'iLight', trimW: 0.35 });
    // Chapelle : fond vitré, plafond, refends
    const win = { ...LOW_WIN, w: Math.min(3.5, b.w * 0.45) };
    wall(IN, 'iStone', { cx: b.x, cz: s * 20.8, dx: 0, dz: -s, w: b.w, y: FLOOR, h: 13, t: 0.2, open: [win], glass: 'iGlass', recess: 0.9, trim: 'iLight', trimW: 0.3 });
    box(IN, 'iLight', b.w, 0.3, 7.4, b.x, FLOOR + 12.6, s * 17.3);
    box(IN, 'iStone', 0.7, 13, 7.4, b.x - b.w / 2, FLOOR + 6.5, s * 17.3);
    box(IN, 'iStone', 0.7, 13, 7.4, b.x + b.w / 2, FLOOR + 6.5, s * 17.3);
    if (first && s === 1) {
      // Chapelle des Saints-Anges (première à droite en entrant) : les deux murs de Delacroix
      painting(b.x - b.w / 2 + 0.36, FLOOR + 6.6, s * 17.4, 1, 0, 4.9, 7.4, 0);
      painting(b.x + b.w / 2 - 0.36, FLOOR + 6.6, s * 17.4, -1, 0, 4.9, 7.4, 1);
    }
    altar(b.x, s * 20.55, ...n);
  }

  const pilH = 18.7 - FLOOR;
  const navePilaster = (x, z, dx, dz) => {
    pilaster(IN, 'iFluted', 'iLight', x, z, dx, dz, FLOOR + 1.6, pilH - 1.6, 1.75, 0.5, 'corinthian');
    box(IN, 'iRed', dx ? 0.8 : 2.3, 1.6, dx ? 2.3 : 0.8, x + dx * 0.35, FLOOR + 0.8, z + dz * 0.35);
  };
  [-1, 1].forEach((s) => {
    NAVE_BAYS.forEach((b, i) => insideBay(b, s, i === 0));
    CHOIR_BAYS.forEach((b) => insideBay(b, s, false));
    for (let i = 0; i <= 5; i++) navePilaster(NAVE_W + (i === 0 ? 1 : i === 5 ? -1.1 : 0) + i * 9.8, s * NAVE, 0, -s);
    [20.2, 26, 32.2].forEach((x) => navePilaster(x, s * NAVE, 0, -s));
    entablature((NAVE_W + TR_W) / 2, s * NAVE, 0, -s, TR_W - NAVE_W);
    entablature(26, s * NAVE, 0, -s, 14);
  });
  [...NAVE_BAYS, ...CHOIR_BAYS].forEach((b) => put(IN, 'iStone', vaultBayGeo(b.w, NAVE, b.w > 8 ? 2.9 : 2.3, 4.4), b.x, SPRING, 0));
  [NAVE_W + 0.6, -34.2, -24.4, -14.6, -4.8, TR_W - 0.6, TR_E + 0.6, 26, 32.6].forEach((x) => put(IN, 'iLight', doubleau(NAVE, 1.2), x, SPRING, 0, Math.PI / 2));

  // Croisée et bras du transept
  put(IN, 'iStone', sailVaultGeo(NAVE), 12, SPRING, 0);
  put(IN, 'iGold', new THREE.TorusGeometry(1.6, 0.16, 6, 24), 12, SPRING + 7.75, 0, 0, Math.PI / 2);
  [-1, 1].forEach((s) => {
    const len = 26.3 - NAVE;
    const cz = s * (NAVE + len / 2);
    put(IN, 'iStone', vaultBayGeo(len, NAVE, 2.8, 4.4), 12, SPRING, cz, Math.PI / 2);
    [s * 7.6, s * 25.7].forEach((z) => put(IN, 'iLight', doubleau(NAVE, 1.2), 12, SPRING, z));
    [[TR_W, 1], [TR_E, -1]].forEach(([x, dx]) => {
      // rotation du mur : +X local devient -Z (dx = 1) ou +Z (dx = -1)
      const off = (s * 11.05 - cz) * -dx;
      wall(IN, 'iStone', { cx: x, cz, dx, dz: 0, w: len, y: FLOOR, h: 17, t: 0.8, open: [{ x: off, w: 4.4, y0: 0, spring: 10.6 }], trim: 'iLight', trimW: 0.4 });
      box(IN, 'iStone', 0.5, 2.5, len, x - dx * 0.25, 23.75, cz);
      entablature(x, cz, dx, 0, len);
      lunetteGlass(x, cz, dx, 0, 2.8, 4.4);
      [s * 8.1, s * 15, s * 24.9].forEach((z) => navePilaster(x, z, dx, 0));
      painting(x, FLOOR + 6.6, s * 20, dx, 0, 4.6, 5.4, 3 + (s > 0 ? 1 : 0) + (dx > 0 ? 2 : 0));
    });
    wall(IN, 'iStone', { cx: 12, cz: s * 26.3, dx: 0, dz: -s, w: 14, y: FLOOR, h: 31, t: 0.3, open: [{ x: 0, w: 5.2, y0: 18.2, spring: 23.4 }], glass: 'iGlass', recess: 0.9, trim: 'iLight' });
    entablature(12, s * 26.3, 0, -s, 14);
    [-5.6, -3.4, 3.4, 5.6].forEach((o) => column(IN, 'corinthian', 12 + o, FLOOR, s * 25.7, pilH, 0.62, { shaft: 'iFluted', trim: 'iLight', seg: 12 }));
    box(IN, 'iWood', 3.6, 6.4, 0.3, 12, FLOOR + 3.2, s * 26.1);
    box(IN, 'iLight', 4.8, 0.6, 0.7, 12, FLOOR + 6.7, s * 26);
  });

  // Abside, déambulatoire, chapelles rayonnantes
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * PAN5;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const R = NAVE * Math.cos(PAN5 / 2);
    const w = 2 * NAVE * Math.sin(PAN5 / 2);
    arcade(APSE_X + dx * R, dz * R, -dx, -dz, w + 0.02, { x: 0, w: 2.6, y0: 0, spring: 10.6 }, 1.3);
    entablature(APSE_X + dx * R, dz * R, -dx, -dz, w);
    if (i < 4) {
      const b = a + PAN5 / 2;
      navePilaster(APSE_X + Math.cos(b) * (NAVE - 0.1), Math.sin(b) * (NAVE - 0.1), -Math.cos(b), -Math.sin(b));
    }
    const o = { x: 0, w: 2, y0: 0.4, spring: 2.6 };
    put(IN, 'iGlass', glassGeo(o), APSE_X + dx * (R - 0.9), SPRING, dz * (R - 0.9), facing(-dx, -dz));
    put(IN, 'iLight', archivoltGeo(o, 0.3, 0.2), APSE_X + dx * (R - 0.9), SPRING, dz * (R - 0.9), facing(-dx, -dz));
  }
  put(IN, 'iStone', flipInward(new THREE.SphereGeometry(NAVE, 20, 8, Math.PI / 2, Math.PI, 0, Math.PI / 2)), APSE_X, SPRING, 0);
  {
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const a = (k / 10) * Math.PI;
      pts.push(new THREE.Vector2(11.05 - Math.cos(a) * 2.6, Math.sin(a) * 2.45));
    }
    const g = new THREE.LatheGeometry(pts, 20, 0, Math.PI).toNonIndexed();
    // normales orientées vers l'axe du berceau annulaire
    const p = g.attributes.position;
    const patch = new Patch();
    for (let i = 0; i < p.count; i += 3) {
      patch.tri(...[0, 1, 2].map((k) => {
        const x = p.getX(i + k);
        const y = p.getY(i + k);
        const z = p.getZ(i + k);
        const r = Math.hypot(x, z) || 1;
        const nr = -(r - 11.05) / 2.6;
        return { p: [x, y, z], n: [(x / r) * nr, -y / 2.45, (z / r) * nr] };
      }));
    }
    put(IN, 'iStone', patch.geo(), APSE_X, 13.5, 0);
  }
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * PAN;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const axis = i === 3;
    const R1 = AISLE * Math.cos(PAN / 2);
    const w1 = 2 * AISLE * Math.sin(PAN / 2);
    wall(IN, 'iStone', { cx: APSE_X + dx * R1, cz: dz * R1, dx: -dx, dz: -dz, w: w1 + 0.02, y: FLOOR, h: 14, t: 0.7, open: [{ x: 0, w: axis ? 5 : 4, y0: 0, spring: axis ? 8 : 7.4 }], trim: 'iLight', trimW: 0.3 });
    const b = a + PAN / 2;
    if (i < 6) box(IN, 'iStone', 7.6, 13, 0.7, APSE_X + Math.cos(b) * 17.2, FLOOR + 6.5, Math.sin(b) * 17.2, -b);
    if (axis) continue;
    const R2 = 20.8 * Math.cos(PAN / 2);
    const w2 = 2 * 20.8 * Math.sin(PAN / 2);
    wall(IN, 'iStone', { cx: APSE_X + dx * R2, cz: dz * R2, dx: -dx, dz: -dz, w: w2, y: FLOOR, h: 13, t: 0.2, open: [LOW_WIN], glass: 'iGlass', recess: 0.9, trim: 'iLight', trimW: 0.3 });
    altar(APSE_X + dx * (R2 - 0.25), dz * (R2 - 0.25), -dx, -dz);
  }
  {
    const patch = new Patch();
    patch.grid(21, 1, (u, v) => {
      const a = -Math.PI / 2 + u * Math.PI;
      const q = AISLE - 0.4 + v * 7.8;
      return { p: [Math.cos(a) * q, 0, Math.sin(a) * q], n: [0, -1, 0] };
    });
    put(IN, 'iLight', patch.geo(), APSE_X, FLOOR + 12.6, 0);
  }

  // Chapelle de la Vierge : marbres, coupole peinte, Vierge à l'Enfant en gloire
  [-1, 1].forEach((s) => {
    wall(IN, 'iLight', { cx: 49.7, cz: s * 4.5, dx: 0, dz: -s, w: 7.6, y: FLOOR, h: 13, t: 0.2 });
    put(IN, 'iGlass', glassGeo({ x: 0, w: 1.9, y0: 5.6, spring: 9 }), 51.7, FLOOR, s * 4.46, facing(0, -s));
    [46.9, 50, 52.9].forEach((x) => pilaster(IN, 'iRed', 'iGold', x, s * 4.5, 0, -s, FLOOR, 11, 0.8, 0.3, 'corinthian'));
    painting(48.5, FLOOR + 5.4, s * 4.45, 0, -s, 1.7, 3.6, s > 0 ? 5 : 6);
    cornice(IN, 'iGold', 49.7, s * 4.5, 0, -s, 7.4, FLOOR + 11, 1.1, 0.5);
  });
  put(IN, 'iLight', flipInward(new THREE.CylinderGeometry(3.6, 3.6, 13, 16, 1, true, 0, Math.PI)), 54.9, FLOOR + 6.5, 0);
  put(IN, 'iGold', flipInward(new THREE.SphereGeometry(3.6, 16, 6, Math.PI / 2, Math.PI, 0, Math.PI / 2)), 54.9, FLOOR + 12.9, 0);
  put(IN, 'iPaint', sailVaultGeo(4.5, 10), 48.8, FLOOR + 12.1, 0);
  wall(IN, 'iLight', { cx: 53.3, cz: 0, dx: -1, dz: 0, w: 9, y: FLOOR, h: 19, t: 1.65, open: [{ x: 0, w: 6.6, y0: 0, spring: 9 }], trim: 'iGold', trimW: 0.3 });
  box(IN, 'iWhite', 1.5, 1.2, 3.4, 54.8, FLOOR + 0.9, 0);
  box(IN, 'iGreen', 1.4, 1.6, 2, 56.6, FLOOR + 2.4, 0);
  put(IN, 'iWhite', new THREE.SphereGeometry(1.1, 12, 8), 56.7, FLOOR + 3.6, 0);
  statue(IN, 'iWhite', 56.6, FLOOR + 4.4, 0, 3, -Math.PI / 2);
  put(IN, 'iWhite', new THREE.SphereGeometry(0.2, 8, 6), 56.2, FLOOR + 6.3, 0.35);
  for (let k = 0; k < 20; k++) {
    const a = (k / 20) * Math.PI * 2;
    const l = k % 2 ? 1.5 : 2.1;
    const g = new THREE.ConeGeometry(0.1, l, 4);
    g.translate(0, l / 2 + 0.7, 0);
    put(IN, 'iGold', g, 57.6, FLOOR + 6.6, 0, 0, a);
  }

  // Revers de façade : murs ouest, tribune et grand orgue
  const west = -45.6;
  wall(IN, 'iStone', { cx: west, cz: 0, dx: 1, dz: 0, w: 14, y: FLOOR, h: 31, t: 0.2, open: [{ x: 0, w: 4, y0: 0, spring: 6.6 }] });
  [-1, 1].forEach((s) => {
    box(IN, 'iStone', 2, 31, 0.3, -44.8, FLOOR + 15.5, s * 7.1);
    box(IN, 'iStone', 0.3, 15, 14, -43.8, FLOOR + 7.5, s * 14);
  });
  box(IN, 'iLight', 7.4, 1.4, 14, -41.9, 13.2, 0);
  cornice(IN, 'iLight', -38.2, 0, 1, 0, 14, 12.4, 1.6, 0.6);
  [-5.6, -2.9, 2.9, 5.6].forEach((z) => {
    column(IN, 'corinthian', -38.9, FLOOR, z, 10.7, 0.55, { shaft: 'iStone', trim: 'iLight', seg: 12 });
    column(IN, 'corinthian', -42.2, FLOOR, z, 10.7, 0.55, { shaft: 'iStone', trim: 'iLight', seg: 12 });
  });
  for (let z = -6.6; z <= 6.7; z += 0.44) if (Math.abs(z) > 2.2) cyl(IN, 'iWhite', 0.1, 0.13, 1.0, 6, -38, 14.5, z);
  [-4.5, 4.5].forEach((z) => box(IN, 'iWhite', 0.4, 0.16, 4.6, -38, 15.05, z));
  // Buffet de Chalgrin : plan concave à colonnes, tuyaux de montre, statues
  const caseX = (z) => -39.6 - 1.5 * Math.cos((z / 6.2) * Math.PI / 2);
  for (let k = 0; k < 12; k++) {
    const z = -5.7 + k * (11.4 / 11);
    box(IN, 'iWood', 1.6, 3, 1.1, caseX(z) - 0.6, 15.4, z);
    box(IN, 'iWood', 1.2, 10.4, 1.1, caseX(z) - 1.3, 19.4, z);
    box(IN, 'iWood', 2.0, 0.9, 1.12, caseX(z) - 0.5, 24.6 + Math.sin(((k + 0.5) / 12) * Math.PI) * 0.5, z);
  }
  for (let k = 0; k < 7; k++) {
    const z = -5.9 + k * (11.8 / 6);
    column(IN, 'corinthian', caseX(z) - 0.1, 16.9, z, 7.2, 0.3, { shaft: 'iWood', trim: 'iGold', seg: 8 });
    if (k === 6) break;
    for (let q = 0; q < 6; q++) {
      const zz = z + 0.42 + q * 0.225;
      const h = 4.6 + Math.sin(((q + 0.5) / 6) * Math.PI) * 1.4;
      cyl(IN, 'iPipe', 0.1, 0.1, h, 8, caseX(zz) - 0.5, 17.3 + h / 2, zz);
    }
    statue(IN, 'iWood', caseX(z + 0.98) + 0.3, 16.9, z + 0.98, 2.3, Math.PI / 2);
  }
  [-5.4, 5.4].forEach((z) => statue(IN, 'iWood', caseX(z) - 0.5, 25.2, z, 2.4, Math.PI / 2));
  put(IN, 'iWood', new THREE.SphereGeometry(1.1, 12, 8), -41.6, 26.4, 0);
  put(IN, 'iGold', new THREE.TorusGeometry(0.8, 0.12, 6, 18), -40.7, 18.2, 0, Math.PI / 2);

  // Chaire de Charles de Wailly, suspendue entre ses deux escaliers
  {
    const px = -9.7;
    const pz = -6.6;
    [-2.6, 2.6].forEach((o) => {
      box(IN, 'iRed', 1.1, 2.3, 1.3, px + o * 1.35, FLOOR + 1.15, pz);
      statue(IN, 'iGold', px + o * 1.35, FLOOR + 2.3, pz, 1.8, 0);
      for (let k = 0; k < 8; k++) box(IN, 'iWhite', 0.34, 0.3, 1.0, px + o * (1.12 - k * 0.1), FLOOR + 2.3 + k * 0.16, pz);
    });
    cyl(IN, 'iWhite', 1.15, 0.8, 1.3, 14, px, FLOOR + 4.1, pz);
    put(IN, 'iGold', new THREE.TorusGeometry(1.16, 0.09, 6, 20), px, FLOOR + 4.75, pz, 0, Math.PI / 2);
    cyl(IN, 'iGold', 0.8, 0.2, 0.6, 14, px, FLOOR + 3.15, pz);
    cyl(IN, 'iGold', 1.3, 1.7, 0.6, 16, px, FLOOR + 8, pz);
    statue(IN, 'iGold', px, FLOOR + 8.3, pz, 2, 0);
  }

  // Bénitiers en coquille de tridacne, sur leurs rochers de marbre
  [-1, 1].forEach((s) => {
    put(IN, 'iWhite', new THREE.DodecahedronGeometry(0.7, 0), -29.8 - 4.4, FLOOR + 0.55, s * 5.6);
    const shell = new THREE.SphereGeometry(0.85, 14, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
    shell.scale(1, 0.55, 0.75);
    put(IN, 'iWhite', shell, -34.2, FLOOR + 1.55, s * 5.6);
    put(IN, 'iWhite', flipInward(shell.clone()), -34.2, FLOOR + 1.56, s * 5.6);
  });

  // Gnomon : obélisque de marbre au nord, ligne de laiton jusqu'au bras sud
  box(IN, 'iWhite', 1.9, 2.4, 0.9, 9.4, FLOOR + 1.2, -24.7);
  put(IN, 'iWhite', new THREE.CylinderGeometry(0.3, 0.85, 7.6, 4), 9.4, FLOOR + 6.2, -24.9, Math.PI / 4);
  put(IN, 'iGold', new THREE.SphereGeometry(0.32, 10, 8), 9.4, FLOOR + 10.3, -24.9);
  box(IN, 'iGold', 0.08, 0.7, 0.08, 9.4, FLOOR + 10.9, -24.9);
  box(IN, 'iGold', 0.4, 0.3, 0.08, 9.4, FLOOR + 10.95, -24.9);
  box(IN, 'iGold', 0.09, 8.6, 0.05, 9.4, FLOOR + 5.4, -24.2);
  box(IN, 'iGold', 0.14, 0.03, 45, 9.4, FLOOR + 0.05, -1.7);

  // Maître-autel, stalles, lustres
  box(IN, 'iLight', 13, 0.3, 12.6, 26, FLOOR + 0.16, 0);
  box(IN, 'iLight', 7, 0.3, 8, 27, FLOOR + 0.45, 0);
  box(IN, 'iWhite', 1.4, 1.1, 3.6, 27, FLOOR + 1.15, 0);
  box(IN, 'iGold', 1.5, 0.1, 3.8, 27, FLOOR + 1.75, 0);
  [-1.4, -0.8, 0.8, 1.4].forEach((z) => cyl(IN, 'iGold', 0.05, 0.12, 1.1, 6, 27.3, FLOOR + 2.3, z));
  box(IN, 'iGold', 0.1, 1.7, 0.1, 27.3, FLOOR + 2.6, 0);
  box(IN, 'iGold', 0.1, 0.1, 0.9, 27.3, FLOOR + 3, 0);
  [-1, 1].forEach((s) => box(IN, 'iWood', 11, 2.6, 0.7, 26, FLOOR + 1.6, s * 6.2));
  for (const x of [-29.3, -19.5, -9.7, 0]) {
    [-1, 1].forEach((s) => {
      box(IN, 'iGold', 0.04, 7.5, 0.04, x, 18, s * 11);
      put(IN, 'iGold', new THREE.TorusGeometry(0.75, 0.07, 5, 14), x, 14.2 - 7.2, s * 11, 0, Math.PI / 2);
      box(IN, 'iGold', 0.05, 7.4, 0.05, x, 10.7, s * 11);
      for (let k = 0; k < 6; k++) cyl(IN, 'iFlame', 0.02, 0.07, 0.3, 5, x + Math.cos(k * 1.047) * 0.75, 7.25, s * 11 + Math.sin(k * 1.047) * 0.75);
    });
  }
  MOD.forEach(([x, z, ry]) => box(IN, 'iLight', 0.34, 0.26, 0.6, x, 21.3, z, ry));

  /* =================================== 7. PLACE SAINT-SULPICE & SA FONTAINE */
  {
    // Dallage conforme au relief de la carte
    const g = new THREE.PlaneGeometry(64, 58, 16, 14);
    g.rotateX(-Math.PI / 2);
    g.translate(-103, 0, -2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, groundAt(p.getX(i), p.getZ(i)) + 0.09);
    put('place', 'paving', g);
    // Rue Palatine : raccorde les deux tronçons OpenStreetMap interrompus le long de l'église
    const road = new THREE.PlaneGeometry(109, 4.2, 24, 1);
    road.rotateX(-Math.PI / 2);
    road.translate(-4.6, 0, 33.15);
    const q = road.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, groundAt(q.getX(i), q.getZ(i)) + 0.06);
    put('place', 'asphalt', road);
  }
  const fy = groundAt(FOUNTAIN.x, FOUNTAIN.z);
  const LIONS = [];
  {
    const { x, z } = FOUNTAIN;
    const oct = (m, rt, rb, h, y) => put('place', m, new THREE.CylinderGeometry(rt, rb, h, 8), x, fy + y + h / 2, z, Math.PI / 8);
    oct('light', 10.6, 11.0, 0.9, 0);
    oct('water', 9.9, 9.9, 0.12, 0.82);
    oct('marbleWarm', 7.0, 7.3, 2.0, 0.6);
    oct('marbleWarm', 7.35, 7.1, 0.25, 2.4);
    oct('water', 6.7, 6.7, 0.1, 2.6);
    oct('marbleWarm', 4.6, 4.8, 2.3, 2.5);
    oct('marbleWarm', 4.85, 4.65, 0.25, 4.6);
    oct('water', 4.3, 4.3, 0.1, 4.8);
    // Voiles d'eau des deux cascades
    // (les quatre pans d'angle portent les lions)
    for (let k = 0; k < 8; k += 2) {
      const a = k * Math.PI / 4;
      box('place', 'veil', 4.6, 1.75, 0.05, x + Math.sin(a) * 6.85, fy + 1.75, z + Math.cos(a) * 6.85, a);
      box('place', 'veil', 3.0, 2.05, 0.05, x + Math.sin(a) * 4.55, fy + 3.7, z + Math.cos(a) * 4.55, a);
    }
    box('place', 'light', 5, 1.9, 5, x, fy + 5.6, z);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dz]) => {
      wall('place', 'light', { cx: x + dx * 2.2, cz: z + dz * 2.2, dx, dz, w: 4.4, y: fy + 6.5, h: 5.6, t: 1.1, open: [{ x: 0, w: 2.5, y0: 0, spring: 3.4 }], trim: 'light', trimW: 0.2 });
      statue('place', 'light', x + dx * 1.75, fy + 6.5, z + dz * 1.75, 3.2, facing(dx, dz), true);
      cornice('place', 'light', x + dx * 2.2, z + dz * 2.2, dx, dz, 5.4, fy + 12.1, 0.9, 0.6);
      // Lions couchés aux quatre angles (sculptés plus bas, instanciés)
      LIONS.push([dx - dz, dz + dx]);
      const ux = x + (dx - dz) * 2.8;
      const uz = z + (dz + dx) * 2.8;
      put('place', 'light', new THREE.LatheGeometry([[0.3, 0], [0.18, 0.3], [0.62, 0.8], [0.72, 1.1], [0.55, 1.15]].map(([a, b]) => new THREE.Vector2(a, b)), 10), ux, fy + 4.9, uz);
      pilaster('place', 'light', 'light', x + dx * 2.2 + dz * 1.75, z + dz * 2.2 + dx * 1.75, dx, dz, fy + 6.5, 5.6, 0.65, 0.18);
      pilaster('place', 'light', 'light', x + dx * 2.2 - dz * 1.75, z + dz * 2.2 - dx * 1.75, dx, dz, fy + 6.5, 5.6, 0.65, 0.18);
    });
    box('place', 'light', 4.6, 0.5, 4.6, x, fy + 13, z);
    put('place', 'light', new THREE.LatheGeometry([[2.9, 0], [2.75, 0.8], [2.1, 1.9], [1.0, 2.7], [0.5, 2.9], [0.6, 3.3], [0.25, 3.7], [0.42, 4.2], [0.1, 4.8], [0, 5.2]].map(([a, b]) => new THREE.Vector2(a, b)), 16), x, fy + 13.2, z);
  }

  /* ============================================ 8. ÉCLAIRAGE PRÉCALCULÉ & FUSION */
  // Intérieur : grandes baies hautes, fenêtres des chapelles, ambiance chaude
  const smooth = THREE.MathUtils.smoothstep;
  function interiorLight(x, y, z, nx, ny, nz) {
    let cool = 0;
    const az = Math.abs(z);
    const inArm = x > TR_W && x < TR_E && az > NAVE;
    const inVessel = (az < 8 || inArm) && x < 41;
    const lamp = (lx, ly, lz, power, reach) => {
      const dx = lx - x;
      const dy = ly - y;
      const dz = lz - z;
      const d = Math.hypot(dx, dy, dz) + 0.01;
      const facingTerm = Math.max(0, (nx * dx + ny * dy + nz * dz) / d * 0.75 + 0.25);
      cool += power * facingTerm / (1 + (d / reach) ** 2);
    };
    if (inVessel) {
      if (inArm) {
        lamp(5.5, 26.5, z, 0.62, 15);
        lamp(18.5, 26.5, z, 0.42, 15);
        lamp(12, 27, z > 0 ? 26 : -26, 0.5, 14);
      } else {
        lamp(x, 26.5, 6.8, 0.68, 16);  // sud : plus lumineux
        lamp(x, 26.5, -6.8, 0.4, 16);
      }
      lamp(x, 34, z * 0.4, 0.2, 26);
    } else {
      const outR = x > APSE_X ? Math.hypot(x - APSE_X, z) : az;
      const k = outR > 0.1 ? 20.4 / outR : 1;
      const wx = x > APSE_X ? APSE_X + (x - APSE_X) * k : x;
      lamp(wx, 10.5, (x > APSE_X ? z * k : Math.sign(z) * 20.4), z > 0 ? 0.74 : 0.52, 8.5);
    }
    const warm = inVessel ? 0.24 : 0.17;
    // Occlusion près du sol et sous les voûtes basses
    const ao = 0.82 + 0.18 * smooth(y - FLOOR, 0, 3.5);
    const relief = 1 + nx * 0.05 - (ny < -0.5 ? 0.03 : 0);
    const l = ao * relief;
    return [(warm * 1.12 + cool * 0.98) * l, (warm * 0.98 + cool * 0.98) * l, (warm * 0.8 + cool) * l];
  }

  // Extérieur : assombrit le fond du porche, de la loggia et le pied des murs
  function exteriorShade(x, y, z) {
    let v = 0.86 + 0.14 * smooth(y, 0, 7);
    if (Math.abs(z) < 12.6 && x > -55 && x < -45 && y < TOP - 0.5 && y > 0) v *= 0.55 + 0.2 * smooth(-x, 46, 55);
    return [v, v * 0.99, v * 0.965];
  }

  function finalize(layerName, castShadow) {
    const group = new THREE.Group();
    group.name = `SaintSulpice_${layerName}`;
    const inside = layerName === 'inside';
    const byTarget = {};
    Object.entries(layers[layerName]).forEach(([matName, geos]) => {
      let g = mergeGeometries(geos.map((q) => {
        Object.keys(q.attributes).forEach((k) => { if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); });
        return q;
      }), false);
      geos.forEach((q) => q.dispose());
      if (inside && ['iStone', 'iFloor'].includes(matName)) g = subdivide(g, 5.5);
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const uv = g.attributes.uv;
      if (PROJECTED.has(matName)) {
        // Appareil de pierre continu : projection selon la direction dominante de chaque triangle
        for (let i = 0; i < p.count; i += 3) {
          const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2));
          const ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2));
          const az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
          const flat = matName === 'iFloor' || ay > Math.max(ax, az) * 1.4;
          for (let k = i; k < i + 3; k++) {
            if (matName === 'iFloor') uv.setXY(k, (p.getX(k) + p.getZ(k)) / 5.6, (p.getX(k) - p.getZ(k)) / 5.6);
            else if (flat) uv.setXY(k, p.getX(k) / 4, p.getZ(k) / 4);
            else uv.setXY(k, (ax > az ? p.getZ(k) : p.getX(k)) / 4, p.getY(k) / 4);
          }
        }
      }
      const tint = TINTS[matName];
      const col = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const c = inside
          ? interiorLight(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))
          : layerName === 'place' ? [1, 1, 1] : exteriorShade(p.getX(i), p.getY(i), p.getZ(i));
        if (tint) { c[0] *= tint.r; c[1] *= tint.g; c[2] *= tint.b; }
        col.set(c, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (inside) g.deleteAttribute('normal');
      (byTarget[tint ? (inside ? 'iPlain' : 'plain') : matName] ??= []).push(g);
    });
    Object.entries(byTarget).forEach(([matName, parts]) => {
      const g = parts.length > 1 ? mergeGeometries(parts, false) : parts[0];
      const mesh = new THREE.Mesh(g, M[matName]);
      mesh.name = `${group.name}_${matName}`;
      mesh.castShadow = castShadow && ['stone', 'light', 'fluted', 'roof'].includes(matName);
      mesh.receiveShadow = !inside;
      group.add(mesh);
    });
    root.add(group);
    return group;
  }

  const shellGroup = finalize('shell', true);
  const detailGroup = finalize('detail', false);
  const placeGroup = finalize('place', true);
  const insideGroup = finalize('inside', false);

  // Silhouette lointaine : une centaine de triangles, un seul appel de dessin
  const farGroup = new THREE.Group();
  farGroup.name = 'SaintSulpice_silhouette';
  {
    const parts = [];
    const add = (geo, hex, x, y, z) => {
      const g = (geo.index ? geo.toNonIndexed() : geo).translate(x, y, z);
      const c = new THREE.Color(hex);
      const n = g.attributes.position.count;
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
      g.deleteAttribute('uv');
      parts.push(g);
    };
    const stone = 0xd9ccb2;
    add(new THREE.BoxGeometry(92, 20, 44), stone, 0, 7, 0);
    add(new THREE.BoxGeometry(84, 34, 17), stone, -2, 16, 0);
    add(new THREE.BoxGeometry(17, 34, 55), stone, 12, 16, 0);
    add(new THREE.CylinderGeometry(8.6, 8.6, 34, 10), stone, APSE_X, 16, 0);
    add(new THREE.BoxGeometry(11.5, 36, 51), stone, -51.6, 16, 0);
    add(gable(9.3, RIDGE - roofY, 86).rotateY(Math.PI / 2), 0x4f555d, -3, roofY, 0);
    add(gable(8.7, RIDGE - roofY, 54), 0x4f555d, 12, roofY, 0);
    [[-19, 73, 5.2], [19, 68, 5.05]].forEach(([z, top, q]) => {
      add(new THREE.BoxGeometry(12, 22, 12), stone, -51, TOP + 11, z);
      add(new THREE.CylinderGeometry(q, q, top - TOP - 20, 10), stone, -51, (top + TOP + 20) / 2, z);
    });
    farGroup.add(new THREE.Mesh(mergeGeometries(parts), M.plain));
    root.add(farGroup);
  }

  // Fond sombre du portail quand l'intérieur n'est pas affiché
  const doorScreen = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 9), new THREE.MeshBasicMaterial({ color: 0x15110d }));
  doorScreen.position.set(-45.7, FLOOR + 4.5, 0);
  doorScreen.rotation.y = -Math.PI / 2;
  root.add(doorScreen);

  const dummy = new THREE.Object3D();
  function instanced(geo, mat, items, parent, apply, { cast = false } = {}) {
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    items.forEach((it, i) => {
      dummy.position.set(0, 0, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      apply(dummy, it, i);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = !(mat.isMeshBasicMaterial);
    mesh.computeBoundingSphere();
    parent.add(mesh);
    return mesh;
  }
  const plainStone = new THREE.MeshStandardMaterial({ color: 0xe0d5be, roughness: 0.86 });
  instanced(
    new THREE.LatheGeometry([[0.12, 0], [0.18, 0.3], [0.08, 0.8], [0.12, 1]].map(([a, b]) => new THREE.Vector2(a, b)), 5),
    plainStone, balusters, detailGroup,
    (o, [x, y, z, h]) => { o.position.set(x, y, z); o.scale.set(1, h, 1); }
  );

  // Les quatre lions de la fontaine et leurs cartouches
  // (version fine de près, version légère au-delà de 45 m)
  const matLion = new THREE.MeshStandardMaterial({ color: 0xe2d2b4, roughness: 0.82, vertexColors: true });
  const [lionsNear, lionsFar] = [[0.12, 0.064], [0.2, 0.13]].map(([a, b], i) => instanced(
    createLionGeometry(a, b), matLion, LIONS, detailGroup,
    (o, [dx, dz]) => {
      const l = Math.hypot(dx, dz);
      o.position.set(FOUNTAIN.x + (dx / l) * 5.6, fy + 2.66, FOUNTAIN.z + (dz / l) * 5.6);
      o.rotation.y = Math.atan2(dx, dz);
      o.scale.setScalar(0.8);
    }, { cast: i === 0 }
  ));
  const fountainPos = localToWorld(FOUNTAIN.x, fy + 3, FOUNTAIN.z);

  // Chaises paillées de la nef
  const chairParts = [
    [0.44, 0.05, 0.44, 0, 0.45, 0, 0xd3a55c], [0.04, 0.09, 0.42, -0.21, 0.84, 0, 0x8a5c38], [0.04, 0.07, 0.42, -0.2, 0.66, 0, 0x7a5030],
    [0.04, 0.88, 0.04, -0.2, 0.44, -0.2, 0x5f3d25], [0.04, 0.88, 0.04, -0.2, 0.44, 0.2, 0x5f3d25],
    [0.04, 0.44, 0.04, 0.2, 0.22, -0.2, 0x5f3d25], [0.04, 0.44, 0.04, 0.2, 0.22, 0.2, 0x5f3d25],
  ].map(([w, h, d, x, y, z, hex]) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const c = new THREE.Color(hex);
    const nrm = g.attributes.normal;
    const col = new Float32Array(nrm.count * 3);
    for (let i = 0; i < nrm.count; i++) {
      const k = 0.62 + 0.38 * Math.max(0, nrm.getY(i)) + 0.12 * Math.abs(nrm.getZ(i));
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  const chairGeo = mergeGeometries(chairParts);
  const chairs = [];
  for (let x = -32; x <= 3; x += 1.15) {
    for (let k = 0; k < 7; k++) [-1, 1].forEach((s) => {
      const z = s * (1.5 + k * 0.62);
      if (!(s < 0 && k > 4 && x > -15 && x < -5)) chairs.push([x, z]);
    });
  }
  const chairMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  INTERIOR_MATS.push(chairMat);
  instanced(chairGeo, chairMat, chairs, insideGroup, (o, [x, z], i) => {
    o.position.set(x, FLOOR + 0.04, z);
    o.rotation.y = ((i * 37) % 11 - 5) * 0.012;
  });

  // Arbres de la place (deux doubles rangées) & lampadaires
  const trees = [];
  for (let i = 0; i < 8; i++) [-27, -20.5, 16.5, 23].forEach((z, r) => trees.push([-131 + i * 7.4 + (r % 2) * 2, z, 0.88 + ((i * 7 + r * 3) % 5) * 0.06]));
  instanced(new THREE.CylinderGeometry(0.16, 0.26, 4.4, 6), new THREE.MeshStandardMaterial({ color: 0x5b4a38, roughness: 0.95 }), trees, placeGroup,
    (o, [x, z, s]) => { o.position.set(x, groundAt(x, z) + 2.2 * s, z); o.scale.setScalar(s); });
  const crown = mergeGeometries([[0, 0, 0, 2.3], [1.3, -0.5, 0.6, 1.6], [-1.2, -0.3, 0.8, 1.7], [0.1, 0.9, -0.9, 1.7], [0.2, -0.6, -1.5, 1.5]]
    .map(([x, y, z, q]) => new THREE.SphereGeometry(q, 9, 6).translate(x, y, z)));
  instanced(crown, new THREE.MeshStandardMaterial({ color: 0x55713a, roughness: 0.95 }), trees, placeGroup,
    (o, [x, z, s], i) => { o.position.set(x, groundAt(x, z) + 6.3 * s, z); o.rotation.y = i * 1.7; o.scale.setScalar(s); }, { cast: true });
  const lamps = [[-128, -11], [-94, -14], [-128, 9], [-94, 10], [-80, -26], [-80, 24]];
  instanced(new THREE.CylinderGeometry(0.07, 0.16, 4.6, 6), new THREE.MeshStandardMaterial({ color: 0x232a28, roughness: 0.5 }), lamps, placeGroup,
    (o, [x, z]) => o.position.set(x, groundAt(x, z) + 2.3, z));
  const lampGlow = new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffc875, emissiveIntensity: 0.1 });
  instanced(new THREE.SphereGeometry(0.34, 8, 6), lampGlow, lamps, placeGroup, (o, [x, z]) => o.position.set(x, groundAt(x, z) + 4.8, z));

  /* ============================================================ 9. COLLISIONS */
  const colliders = [];
  const circleColliders = [];
  // Les boîtes de collision sont alignées sur les axes du monde : on découpe
  // les murs longs pour que la rotation de l'église ne les épaississe pas.
  function solid(x0, x1, z0, z1) {
    const nx = Math.max(1, Math.ceil((x1 - x0) / 3));
    const nz = Math.max(1, Math.ceil((z1 - z0) / 3));
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const cx = x0 + (x1 - x0) * (i + 0.5) / nx;
        const cz = z0 + (z1 - z0) * (j + 0.5) / nz;
        const hx = (x1 - x0) / nx / 2;
        const hz = (z1 - z0) / nz / 2;
        const w = localToWorld(cx, 0, cz);
        colliders.push({ minX: w.x - hx, maxX: w.x + hx, minZ: w.z - hz, maxZ: w.z + hz });
      }
    }
  }
  const post = (x, z, r) => {
    const w = localToWorld(x, 0, z);
    circleColliders.push({ x: w.x, z: w.z, r });
  };
  [-1, 1].forEach((s) => {
    const zz = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
    solid(NAVE_W, 4, ...zz(20.8, OUT));
    solid(20, APSE_X, ...zz(20.8, OUT));
    solid(3.6, 20.4, ...zz(26.3, ARM));
    solid(3.6, TR_W, ...zz(13.4, 26.3));
    solid(TR_E, 20.4, ...zz(13.4, 26.3));
    solid(-57.4, NAVE_W, ...zz(12.5, 25.6));
    solid(-47.2, -45.6, ...zz(2, 12.5));
    solid(-45.6, NAVE_W, ...zz(6.9, 12.5));
    [...NAVE_BAYS, ...CHOIR_BAYS].forEach((b) => {
      const half = b.w > 8 ? 2.2 : 1.55;
      solid(b.x - b.w / 2 - half, b.x - b.w / 2 + half, ...zz(NAVE, 8.6));
      const ch = b.w > 8 ? 1.9 : 1.3;
      solid(b.x - b.w / 2 - ch, b.x - b.w / 2 + ch, ...zz(AISLE, 14.2));
      solid(b.x - b.w / 2 - 0.35, b.x - b.w / 2 + 0.35, ...zz(14.2, 20.8));
    });
    solid(46.4, 55.4, ...zz(4.5, 5.6));
    [-5.6, -2.9].forEach((z) => { post(-38.9, s * z, 0.6); post(-42.2, s * z, 0.6); });
  });
  for (let i = 0; i <= 28; i++) {
    const a = -Math.PI / 2 + (i / 28) * Math.PI;
    if (Math.abs(a) > 0.2) post(APSE_X + Math.cos(a) * 21.6, Math.sin(a) * 21.6, 1.3);
  }
  for (let i = 1; i < 5; i++) {
    const a = -Math.PI / 2 + i * PAN5;
    post(APSE_X + Math.cos(a) * 7.4, Math.sin(a) * 7.4, 0.95);
  }
  for (let i = 1; i < 7; i++) {
    const a = -Math.PI / 2 + i * PAN;
    [13.6, 15.6, 17.6, 19.6].forEach((r) => post(APSE_X + Math.cos(a) * r, Math.sin(a) * r, 0.75));
  }
  Z_COL.forEach((z) => { post(-56.6, z, 1.0); post(-53.2, z, 0.95); });
  post(57, 0, 2.4);
  post(27, 0, 2);
  post(9.4, -24.8, 1.1);
  post(-9.7, -6.6, 1.4);
  post(FOUNTAIN.x, FOUNTAIN.z, 10.6);

  function getFloorHeightAt(wx, wz) {
    const { lx, lz } = worldToSaintSulpiceLocal(wx, wz);
    const az = Math.abs(lz);
    const base = SAINT_SULPICE_WORLD_POS.y;
    const inBody = lx >= -58.4 && lx <= APSE_X && az <= OUT;
    const inArm = lx > 3.4 && lx < 20.6 && az <= ARM;
    const inApse = lx > APSE_X && (Math.hypot(lx - APSE_X, lz) <= OUT || (az < 5.6 && lx < 59.4));
    if (inBody || inArm || inApse) return base + FLOOR;
    const ground = getParisElevation(wx, wz);
    if (lx > -62.4 && lx < -58.4 && az <= 26) {
      return THREE.MathUtils.lerp(ground, base + FLOOR, (lx + 62.4) / 4);
    }
    return ground;
  }

  /* ============================================================ 10. VISITE */
  const introChapter = {
    id: 'saint-sulpice-intro-360',
    title: 'Histoire de Saint-Sulpice — Tour 360°',
    era: '1646 – 1870 • Classicisme (Gittard, Servandoni & Chalgrin)',
    location: 'Place Saint-Sulpice • 6e arrondissement',
    history:
      "Anne d'Autriche pose la première pierre de l'église actuelle en 1646. Le chantier s'étire sur plus d'un siècle : Daniel Gittard élève le chœur et le transept, Oppenord et Servandoni achèvent la nef, puis Servandoni remporte en 1732 le concours de la façade. Chalgrin reconstruit la tour nord entre 1777 et 1780.",
    anecdote:
      "Les deux tours ne sont pas jumelles : la Révolution interrompt les travaux avant que la tour sud soit refaite. Elle reste environ cinq mètres plus basse que sa voisine, avec une pierre laissée brute par endroits.",
    voiceover:
      "Bienvenue place Saint-Sulpice, au cœur de la rive gauche. " +
      "Commencée en 1646, cette église est l'une des plus vastes de Paris. " +
      "Regarde bien ses deux tours : elles sont différentes, car la Révolution a interrompu le chantier avant que la tour sud soit terminée. " +
      "De la façade de Servandoni au grand orgue, des peintures de Delacroix au gnomon astronomique, découvrons ensemble ses sept lieux majeurs.",
  };

  const poi = (spec) => ({
    ...spec,
    markerPos: localToWorld(...spec.localMarker),
    cameraPos: localToWorld(...spec.localCam),
    target: localToWorld(...spec.localTarget),
    fpsPos: localToWorld(...spec.localFps),
  });

  const pois = [
    poi({
      id: 'saint-sulpice-facade',
      title: 'La Façade de Servandoni & les deux Tours',
      shortTitle: 'Façade & Tours',
      era: '1732 – 1780 • Servandoni, Maclaurin & Chalgrin',
      location: 'Façade Ouest • Place Saint-Sulpice',
      localMarker: [-60, 20, 0],
      localCam: [-108, 26, 34],
      localTarget: [-50, 32, 0],
      localFps: [-84, 1.75, 8],
      history:
        "Servandoni superpose deux portiques profonds, inspirés de l'Antiquité : l'ordre dorique au rez-de-chaussée, l'ordre ionique à l'étage, devant une loggia ouverte. Un fronton couronnait l'ensemble ; frappé par la foudre en 1770, il fut remplacé par la balustrade actuelle.",
      anecdote:
        "La tour nord, refaite par Chalgrin, porte des frontons et une rotonde à colonnes. La tour sud garde la version plus simple de Maclaurin.",
    }),
    poi({
      id: 'saint-sulpice-fontaine',
      title: 'La Fontaine des Quatre-Évêques',
      shortTitle: 'Fontaine Visconti',
      era: '1847 • Louis Visconti',
      location: 'Centre de la Place Saint-Sulpice',
      localMarker: [FOUNTAIN.x, 21, FOUNTAIN.z],
      localCam: [-131, 9, 19],
      localTarget: [FOUNTAIN.x + 2, 8, FOUNTAIN.z],
      localFps: [-126, 1.75, 9],
      history:
        "Trois bassins étagés, des lions et un édicule à quatre niches composent la fontaine de Visconti. Elle honore quatre grands prédicateurs du siècle de Louis XIV : Bossuet, Fénelon, Fléchier et Massillon.",
      anecdote:
        "On la surnomme la fontaine des « quatre points cardinaux » : un jeu de mots, car aucun de ces quatre évêques n'est jamais devenu cardinal.",
    }),
    poi({
      id: 'saint-sulpice-nef',
      title: 'La Grande Nef & la Chaire',
      shortTitle: 'Nef & Chaire',
      era: '1719 – 1788 • Oppenord, Servandoni & de Wailly',
      location: 'Intérieur • Vaisseau central',
      localMarker: [-14, 9, 0],
      localCam: [-33, 6.5, 2.5],
      localTarget: [8, 12, -1.5],
      localFps: [-30, 3.6, 0],
      history:
        "De hautes arcades bordées de pilastres corinthiens cannelés portent une corniche continue, puis une voûte en berceau creusée de grandes lunettes vitrées. La chaire de Charles de Wailly, achevée en 1788, semble suspendue entre ses deux escaliers.",
      anecdote:
        "Près de l'entrée, les deux bénitiers sont les moitiés d'un coquillage géant offert à François Ier par la République de Venise. Pigalle a sculpté leurs rochers de marbre.",
    }),
    poi({
      id: 'saint-sulpice-orgue',
      title: 'Le Grand Orgue Cavaillé-Coll',
      shortTitle: 'Grand Orgue',
      era: '1781 & 1862 • Clicquot, Chalgrin & Cavaillé-Coll',
      location: 'Intérieur • Tribune Ouest',
      localMarker: [-38, 22, 0],
      localCam: [-17, 11, 1.5],
      localTarget: [-41, 18.5, 0],
      localFps: [-22, 3.6, 0],
      history:
        "Chalgrin a dessiné le buffet comme un petit temple de bois à colonnes et statues. En 1862, Aristide Cavaillé-Coll reconstruit l'instrument de Clicquot : 102 jeux, cinq claviers et un pédalier. C'est l'un des plus célèbres orgues du monde.",
      anecdote:
        "Charles-Marie Widor en fut titulaire pendant plus de soixante ans, avant Marcel Dupré.",
    }),
    poi({
      id: 'saint-sulpice-delacroix',
      title: 'La Chapelle des Saints-Anges de Delacroix',
      shortTitle: 'Chapelle Delacroix',
      era: '1855 – 1861 • Eugène Delacroix',
      location: 'Intérieur • Première chapelle à droite',
      localMarker: [-39.1, 8, 16],
      localCam: [-36.4, 6.2, 11.4],
      localTarget: [-43.6, 7.8, 18.2],
      localFps: [-37.6, 3.6, 13],
      history:
        "Delacroix consacre ses dernières forces à ce décor : « La Lutte de Jacob avec l'Ange » et « Héliodore chassé du Temple » se font face sur les murs, sous un « Saint Michel terrassant le démon » peint au plafond.",
      anecdote:
        "Pour rester près du chantier, le peintre s'installa rue de Furstemberg, dans l'atelier devenu aujourd'hui le musée Delacroix. Les panneaux de cette maquette évoquent les œuvres, sans les reproduire.",
    }),
    poi({
      id: 'saint-sulpice-gnomon',
      title: 'Le Gnomon Astronomique',
      shortTitle: 'Gnomon',
      era: '1727 – 1743 • Languet de Gergy & Henry Sully',
      location: 'Intérieur • Transept Nord',
      localMarker: [9.4, 9, -23],
      localCam: [13.5, 6.5, -6],
      localTarget: [9.4, 7, -25],
      localFps: [11.5, 3.6, -10],
      history:
        "Une ligne de laiton traverse le sol du transept et grimpe sur un obélisque de marbre de près de onze mètres. À midi, un rayon de soleil entré par le transept sud venait s'y poser : on pouvait ainsi suivre les saisons et calculer la date de Pâques.",
      anecdote:
        "Rendu célèbre par le « Da Vinci Code », l'instrument n'a rien d'une ligne secrète : il s'agit d'un véritable outil d'astronomie commandé par le curé de la paroisse.",
    }),
    poi({
      id: 'saint-sulpice-vierge',
      title: 'La Chapelle de la Vierge',
      shortTitle: 'Chapelle de la Vierge',
      era: '1729 – 1777 • Servandoni, de Wailly & Pigalle',
      location: 'Intérieur • Extrémité Est',
      localMarker: [51, 9, 0],
      localCam: [44.6, 5.6, 1],
      localTarget: [56.5, 7.2, 0],
      localFps: [46.6, 3.6, 0],
      history:
        "Au bout du déambulatoire, une petite chapelle à coupole abrite la Vierge à l'Enfant de Pigalle, en marbre blanc, baignée par des fenêtres dissimulées. La coupole porte une Assomption peinte par François Lemoyne.",
      anecdote:
        "Cette statue remplace une Vierge en argent massif de Bouchardon, disparue pendant la Révolution.",
    }),
  ];

  /* ==================================================== 11. LOD & ANIMATION */
  function isInside(pos) {
    const { lx, lz } = worldToSaintSulpiceLocal(pos.x, pos.z);
    return lx > -45 && lx < 58 && Math.abs(lz) < 27 && pos.y < SAINT_SULPICE_WORLD_POS.y + HIGH_TOP;
  }

  function setLodLevel(level, camDist = 200, camPos = null) {
    const inside = Boolean(camPos && isInside(camPos));
    let near = inside;
    if (camPos && !inside) {
      // Sur les marches, face au portail ouvert
      const { lx, lz } = worldToSaintSulpiceLocal(camPos.x, camPos.z);
      near = lx > -76 && lx <= -45 && Math.abs(lz) < 24 && camPos.y < SAINT_SULPICE_WORLD_POS.y + 14;
    }
    farGroup.visible = level === 2;
    shellGroup.visible = level < 2;
    detailGroup.visible = level === 0 && !inside;
    placeGroup.visible = level < 2;
    lionsNear.visible = Boolean(camPos) && camPos.distanceTo(fountainPos) < 45;
    lionsFar.visible = !lionsNear.visible;
    insideGroup.visible = near;
    doorScreen.visible = level < 2 && !near;
  }

  let lastNight = -1;
  const dayTint = new THREE.Color(0.74, 0.73, 0.71);
  const nightTint = new THREE.Color(0.46, 0.35, 0.23);
  const glassDay = new THREE.Color(1.25, 1.27, 1.3);
  const baseColors = INTERIOR_MATS.map((m) => m.color.clone());
  function update(dt, nightFactor = 0) {
    if (Math.abs(nightFactor - lastNight) < 0.01) return;
    lastNight = nightFactor;
    const night = THREE.MathUtils.clamp((nightFactor - 0.2) / 0.8, 0, 1);
    INTERIOR_MATS.forEach((m, i) => {
      const dim = m === M.iFlame ? 0 : night;
      m.color.copy(m === M.iGlass || m === M.iFlame ? glassDay : dayTint).lerp(nightTint, Math.min(1, dim)).multiply(baseColors[i]);
    });
    if (night > 0.5) M.iGlass.color.setRGB(0.1, 0.13, 0.24);
    M.glass.emissiveIntensity = night * 0.55;
    // Mise en lumière nocturne de la pierre, sans projecteur dynamique
    [M.stone, M.light, M.fluted].forEach((m) => { m.emissiveIntensity = night * 0.09; });
    lampGlow.emissiveIntensity = 0.1 + night * 2;
  }
  update(0, 0);

  return {
    id: 'saint-sulpice',
    name: "L'Église Saint-Sulpice",
    root,
    colliders,
    circleColliders,
    worldBounds: { minX: CENTER_X - 175, maxX: CENTER_X + 85, minZ: CENTER_Z - 75, maxZ: CENTER_Z + 75 },
    fpsSpawnPos: localToWorld(-84, 1.75, 6),
    fpsSpawnTarget: localToWorld(-50, 22, 0),
    getFloorHeightAt,
    setLodLevel,
    isInside,
    introChapter,
    pois,
    update,
  };
}
