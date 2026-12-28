import * as THREE from 'three';

/**
 * ============================================================================
 * HÔTEL DE VILLE DE PARIS (Ballu & Deperthes, 1874 – 1882) ET BHV MARAIS
 * - Emprise réelle : contours OpenStreetMap (144 × 89 m pour l'Hôtel de Ville),
 *   hauteurs à la corniche de la BD TOPO (IGN).
 * - Hôtel de Ville : corps central au fronton de l'horloge, deux pavillons aux
 *   grandes portes, ailes en retrait, pavillons d'angle, deux cours, campanile
 *   de 50 m, statues dans les niches, chevaliers de cuivre sur les toits.
 * - BHV : rotonde d'angle à coupole, façade haussmannienne sur Rivoli, grandes
 *   baies entre colonnes sur les autres rues.
 * Façade centrale du parvis relevée sur photo de face ; ailes, autres façades et BHV interprétés.
 * Tout est fusionné par matériau ; le détail disparaît au-delà de 900 m.
 * ============================================================================
 */

// Repère de l'Hôtel de Ville : s suit la façade du parvis (nord -> sud), b s'enfonce vers l'est
const ORIGINE = { x: 533.6, z: 692.5 };
const S = { x: -0.341297, z: 0.939955 };
const B = { x: 0.939955, z: 0.341297 };
const local = (s, b) => [ORIGINE.x + S.x * s + B.x * b, ORIGINE.z + S.z * s + B.z * b];
const CENTRE = { x: 578, z: 722 };
const PORTEE_DETAIL = 900;

const hasard = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// --- Matières -----------------------------------------------------------------------------------
function texturePierre() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 512);
  for (let r = 0; r < 12; r++) {
    const y0 = Math.round((r * 512) / 12);
    const y1 = Math.round(((r + 1) * 512) / 12);
    for (let k = -1; k < 5; k++) {
      const g = 238 + Math.floor(hasard(r * 7 + ((k + 5) % 5) * 3) * 17);
      ctx.fillStyle = `rgb(${g},${g - 1},${g - 4})`;
      ctx.fillRect(k * 102.4 + (r % 2) * 51.2 + 1, y0 + 1, 100.4, y1 - y0 - 2);
    }
    ctx.fillStyle = 'rgba(120,108,88,0.34)';
    ctx.fillRect(0, y0, 512, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function textureArdoise() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  for (let r = 0; r < 16; r++) {
    for (let k = -1; k < 12; k++) {
      const g = 205 + Math.floor(hasard(r * 13 + ((k + 12) % 12) * 5) * 50);
      ctx.fillStyle = `rgb(${g},${g},${g})`;
      ctx.fillRect(k * 21.34 + (r % 2) * 10.67, r * 16, 20.6, 15.2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function textureCadran() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.translate(128, 128);
  ctx.fillStyle = '#f4f1e6';
  ctx.fillRect(-128, -128, 256, 256);
  ctx.fillStyle = '#b9d3dd';
  ctx.beginPath();
  ctx.arc(0, 0, 66, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1c20';
  ctx.font = '700 30px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
    ctx.save();
    ctx.rotate((i * Math.PI) / 6);
    ctx.fillText(n, 0, -96);
    ctx.restore();
  });
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineCap = 'round';
  [[9, 50, (10 + 10 / 60) / 12], [6, 70, 10 / 60]].forEach(([w, l, tour]) => {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(tour * Math.PI * 2) * l, -Math.cos(tour * Math.PI * 2) * l);
    ctx.stroke();
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function textureEnseigne(texte, fond, encre) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, 1024, 128);
  ctx.fillStyle = encre;
  ctx.font = '700 92px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(texte, 512, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// --- Assemblage ---------------------------------------------------------------------------------
class Chantier {
  constructor() {
    this.lots = new Map();
  }

  lot(nom) {
    if (!this.lots.has(nom)) this.lots.set(nom, { p: [], n: [], uv: [] });
    return this.lots.get(nom);
  }

  /** Triangles à facettes ; pts dans l'ordre anti-horaire vu de dehors, uv en mètres. */
  poly(nom, pts, uvs) {
    const l = this.lot(nom);
    const [a, b, c] = pts;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const k = Math.hypot(...n) || 1;
    n = n.map((v) => v / k);
    for (let i = 1; i < pts.length - 1; i++) {
      for (const j of [0, i, i + 1]) {
        l.p.push(...pts[j]);
        l.n.push(...n);
        l.uv.push(...(uvs ? uvs[j] : [0, 0]));
      }
    }
  }

  /** Surface de révolution verticale : profil = [[rayon, y], …] de bas en haut. */
  tour(nom, x, z, profil, seg = 8, phase = 0, vPar = 3) {
    const l = this.lot(nom);
    for (let i = 0; i < profil.length - 1; i++) {
      const [r0, y0] = profil[i];
      const [r1, y1] = profil[i + 1];
      const pente = Math.hypot(y1 - y0, r0 - r1) || 1;
      const ny = (r0 - r1) / pente;
      const nh = (y1 - y0) / pente;
      for (let k = 0; k < seg; k++) {
        const a = phase + (k / seg) * Math.PI * 2;
        const b = phase + ((k + 1) / seg) * Math.PI * 2;
        const pt = (t, r, y) => [x + Math.sin(t) * r, y, z + Math.cos(t) * r];
        const nr = (t) => [Math.sin(t) * nh, ny, Math.cos(t) * nh];
        const quad = [[a, r0, y0], [b, r0, y0], [b, r1, y1], [a, r0, y0], [b, r1, y1], [a, r1, y1]];
        for (const [t, r, y] of quad) {
          l.p.push(...pt(t, r, y));
          l.n.push(...nr(t));
          l.uv.push((t * Math.max(r0, r1)) / vPar, y / vPar);
        }
      }
    }
  }

  statue(nom, x, y, z, h, tourne = 0) {
    const a = tourne + hasard(x * 3.1 + z * 1.7) * 1.2 - 0.6;
    this.tour(nom, x, z, [[0.14 * h, y], [0.125 * h, y + 0.28 * h], [0.135 * h, y + 0.46 * h], [0.1 * h, y + 0.6 * h], [0.15 * h, y + 0.76 * h], [0.045 * h, y + 0.835 * h]], 6, a);
    this.tour(nom, x, z, [[0.04 * h, y + 0.83 * h], [0.068 * h, y + 0.88 * h], [0.066 * h, y + 0.95 * h], [0, y + h]], 6, a);
    for (const c of [-1, 1]) { // bras repliés
      const [ex, ez] = [Math.cos(a) * c, -Math.sin(a) * c];
      this.tour(nom, x + ex * 0.15 * h, z + ez * 0.15 * h, [[0, y + 0.47 * h], [0.04 * h, y + 0.52 * h], [0.045 * h, y + 0.74 * h], [0, y + 0.79 * h]], 4, a);
    }
  }
}

/** Pan de mur : u de gauche à droite vu de dehors, y en hauteur, o vers l'extérieur. */
class Pan {
  constructor(chantier, a, b) {
    this.c = chantier;
    this.a = a;
    this.long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    this.u = [(b[0] - a[0]) / this.long, (b[1] - a[1]) / this.long];
    this.n = [-this.u[1], this.u[0]];
  }

  pt(u, y, o) {
    return [this.a[0] + this.u[0] * u + this.n[0] * o, y, this.a[1] + this.u[1] * u + this.n[1] * o];
  }

  mur(nom, u0, u1, y0, y1, o = 0, k = 6) {
    this.c.poly(nom, [this.pt(u0, y0, o), this.pt(u1, y0, o), this.pt(u1, y1, o), this.pt(u0, y1, o)],
      [[u0 / k, y0 / k], [u1 / k, y0 / k], [u1 / k, y1 / k], [u0 / k, y1 / k]]);
  }

  image(nom, u0, u1, y0, y1, o) {
    this.c.poly(nom, [this.pt(u0, y0, o), this.pt(u1, y0, o), this.pt(u1, y1, o), this.pt(u0, y1, o)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }

  bloc(nom, u0, u1, y0, y1, o0, o1) {
    const P = (u, y, o) => this.pt(u, y, o);
    const k = 6;
    this.mur(nom, u0, u1, y0, y1, o1);
    this.c.poly(nom, [P(u1, y0, o1), P(u1, y0, o0), P(u1, y1, o0), P(u1, y1, o1)], [[0, y0 / k], [(o1 - o0) / k, y0 / k], [(o1 - o0) / k, y1 / k], [0, y1 / k]]);
    this.c.poly(nom, [P(u0, y0, o0), P(u0, y0, o1), P(u0, y1, o1), P(u0, y1, o0)], [[0, y0 / k], [(o1 - o0) / k, y0 / k], [(o1 - o0) / k, y1 / k], [0, y1 / k]]);
    this.c.poly(nom, [P(u0, y1, o1), P(u1, y1, o1), P(u1, y1, o0), P(u0, y1, o0)], [[u0 / k, 0], [u1 / k, 0], [u1 / k, (o1 - o0) / k], [u0 / k, (o1 - o0) / k]]);
    if (y0 > 0.5) this.c.poly(nom, [P(u0, y0, o0), P(u1, y0, o0), P(u1, y0, o1), P(u0, y0, o1)]);
  }

  fronton(nom, u0, u1, y0, h, o0, o1) {
    const m = (u0 + u1) / 2;
    const P = (u, y, o) => this.pt(u, y, o);
    this.c.poly(nom, [P(u0, y0, o1), P(u1, y0, o1), P(m, y0 + h, o1)]);
    this.c.poly(nom, [P(u1, y0, o1), P(u1, y0, o0), P(m, y0 + h, o0), P(m, y0 + h, o1)]);
    this.c.poly(nom, [P(u0, y0, o0), P(u0, y0, o1), P(m, y0 + h, o1), P(m, y0 + h, o0)]);
  }

  colonne(nom, u, o, y0, y1, r, seg = 8) {
    const [x, , z] = this.pt(u, 0, o);
    this.c.tour(nom, x, z, [[r * 1.4, y0], [r * 1.4, y0 + r * 0.7], [r, y0 + r], [r * 0.86, y1 - r * 2.2], [r * 1.05, y1 - r * 1.6], [r * 1.5, y1 - r * 0.5], [r * 1.5, y1]], seg);
  }

  /** Verre cintré et son encadrement. */
  arc(verre, cadre, u, y0, w, h, o, larg = 0.35, saillie = 0.3) {
    const r = w / 2;
    const ys = y0 + h - r;
    const N = 8;
    const pts = [[u - r, y0], [u + r, y0]];
    for (let i = 0; i <= N; i++) pts.push([u + Math.cos((i / N) * Math.PI) * r, ys + Math.sin((i / N) * Math.PI) * r]);
    this.c.poly(verre, pts.map(([a, b]) => this.pt(a, b, o)), pts.map(([a, b]) => [a / 3, b / 3]));
    if (!cadre) return;
    this.bloc(cadre, u - r - larg, u - r, y0, ys, o, o + saillie);
    this.bloc(cadre, u + r, u + r + larg, y0, ys, o, o + saillie);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI;
      const b = ((i + 1) / N) * Math.PI;
      const q = (t, R, e) => this.pt(u + Math.cos(t) * R, ys + Math.sin(t) * R, e);
      const R = r + larg;
      this.c.poly(cadre, [q(a, r, o + saillie), q(a, R, o + saillie), q(b, R, o + saillie), q(b, r, o + saillie)]);
      this.c.poly(cadre, [q(a, R, o + saillie), q(a, R, o), q(b, R, o), q(b, R, o + saillie)]);
      this.c.poly(cadre, [q(b, r, o + saillie), q(b, r, o), q(a, r, o), q(a, r, o + saillie)]);
    }
  }

  balustrade(u0, u1, y, o, nom = 'clair') {
    this.bloc(nom, u0, u1, y, y + 0.22, o - 0.18, o + 0.18);
    this.bloc(nom, u0, u1, y + 0.95, y + 1.15, o - 0.2, o + 0.2);
    const n = Math.max(1, Math.round((u1 - u0) / 0.55));
    for (let i = 0; i < n; i++) {
      const u = u0 + ((i + 0.5) / n) * (u1 - u0);
      this.bloc('d-clair', u - 0.1, u + 0.1, y + 0.22, y + 0.95, o - 0.1, o + 0.1);
    }
  }
}

const verreA = (n) => (hasard(n) > 0.42 ? 'verre-allume' : 'verre');

/** Fenêtre à croisée de pierre. */
function croisee(p, u, y, w, h, graine, tete = 0) {
  p.mur(verreA(graine), u - w / 2, u + w / 2, y, y + h, 0.04, 3);
  p.bloc('clair', u - w / 2 - 0.32, u - w / 2, y, y + h, 0, 0.3);
  p.bloc('clair', u + w / 2, u + w / 2 + 0.32, y, y + h, 0, 0.3);
  p.bloc('clair', u - w / 2 - 0.5, u + w / 2 + 0.5, y + h, y + h + 0.4, 0, 0.5);
  p.bloc('clair', u - w / 2 - 0.45, u + w / 2 + 0.45, y - 0.3, y, 0, 0.42);
  p.bloc('d-clair', u - 0.09, u + 0.09, y, y + h, 0.02, 0.2);
  p.bloc('d-clair', u - w / 2, u + w / 2, y + h * 0.62, y + h * 0.62 + 0.17, 0.02, 0.2);
  if (tete) p.fronton('d-clair', u - w / 2 - 0.5, u + w / 2 + 0.5, y + h + 0.4, tete, 0, 0.45);
}

/** Pilier entre deux travées : niche et statue, encadrées de colonnes. */
function trumeau(p, u, y0, y1, { niche = true, colonnes = true, large = 1.5 } = {}) {
  p.bloc('pierre', u - large / 2, u + large / 2, y0, y1, 0, 0.28);
  if (colonnes) {
    p.colonne('d-clair', u - large / 2 - 0.05, 0.42, y0 + 0.4, y1, 0.27);
    p.colonne('d-clair', u + large / 2 + 0.05, 0.42, y0 + 0.4, y1, 0.27);
  }
  if (niche && y1 - y0 > 5) {
    const h = Math.min(3.6, (y1 - y0) * 0.5);
    const y = y0 + (y1 - y0 - h) * 0.42;
    p.arc('ombre', 'd-clair', u, y, 0.92, h, 0.29, 0.12, 0.14);
    p.bloc('d-clair', u - 0.55, u + 0.55, y - 0.35, y, 0.2, 0.75);
    const [x, , z] = p.pt(u, 0, 0.5);
    p.c.statue('d-statue', x, y, z, h * 0.76);
  }
}

function corniche(p, y, saillie = 0.7, debut = 0, fin = p.long) {
  p.bloc('clair', debut - 0.2, fin + 0.2, y - 1.15, y - 0.75, 0, saillie * 0.4);
  p.bloc('clair', debut - saillie * 0.7, fin + saillie * 0.7, y - 0.4, y, 0, saillie);
  const n = Math.round((fin - debut) / 0.8);
  for (let i = 0; i < n; i++) {
    const u = debut + ((i + 0.5) / n) * (fin - debut);
    p.bloc('d-clair', u - 0.16, u + 0.16, y - 0.75, y - 0.4, 0, saillie * 0.75);
  }
}

/**
 * Façade d'un corps de bâtiment. style :
 *  noble = niches et colonnes (un étage de plus pour les pavillons d'angle), fete = grandes baies cintrées (rue de Lobau), cour = simple
 */
function facade(p, haut, { travee = 4.7, style = 'noble', graine = 1, socle = true } = {}) {
  const L = p.long;
  p.mur('pierre', 0, L, 0, haut);
  if (socle) p.bloc('sombre', -0.1, L + 0.1, 0, 1.1, 0, 0.35);
  if (style === 'cour') {
    const n = Math.max(1, Math.round(L / 4.4));
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) / n) * L;
      for (const [y, h] of [[2, 4], [8.6, 4.6]]) {
        p.mur(verreA(graine + i * 3 + y), u - 0.95, u + 0.95, y, y + h, 0.05, 3);
        p.bloc('d-clair', u - 1.2, u + 1.2, y + h, y + h + 0.35, 0, 0.25);
      }
    }
    p.bloc('clair', 0, L, 7, 7.5, 0, 0.3);
    corniche(p, haut, 0.5);
    return;
  }
  const n = Math.max(1, Math.round(L / travee));
  const bord = 0.8;
  const pas = (L - bord * 2) / n;
  const etage = haut > 21;
  const y1 = 8.6;
  const y2 = 17.6;
  // Bandeaux entre les étages
  p.bloc('clair', -0.15, L + 0.15, 7.5, 7.9, 0, 0.4);
  p.bloc('clair', -0.25, L + 0.25, 8.2, y1, 0, 0.62);
  if (etage) {
    p.bloc('clair', -0.2, L + 0.2, 16.3, 16.8, 0, 0.35);
    p.bloc('clair', -0.3, L + 0.3, 17.2, y2, 0, 0.7);
  }
  for (let i = 0; i < n; i++) {
    const u = bord + (i + 0.5) * pas;
    const g = graine * 31 + i * 7;
    const w = Math.min(2.5, pas * 0.5);
    if (style === 'fete') {
      p.arc(verreA(g), 'clair', u, 1.8, w * 0.95, 5, 0.05, 0.35, 0.3);
      p.arc('verre-allume', 'clair', u, 9.4, w * 1.22, 6.4, 0.05, 0.35, 0.35);
      p.bloc('d-clair', u - 0.08, u + 0.08, 9.4, 15.6, 0.03, 0.16);
      p.bloc('d-clair', u - w * 0.61, u + w * 0.61, 12.9, 13.1, 0.03, 0.16);
    } else {
      p.arc(verreA(g), 'clair', u, 1.9, w * 0.9, 5.1, 0.05, 0.35, 0.3);
      p.bloc('d-clair', u - 0.08, u + 0.08, 1.9, 6.9, 0.03, 0.16);
      p.bloc('d-clair', u - w * 0.45, u + w * 0.45, 5, 5.17, 0.03, 0.16);
      croisee(p, u, 9.7, w, 4.6, g + 1, 0.95);
    }
    if (etage) cintree(p, u, 18.7, Math.min(1.7, w * 0.84), 3.5, 0, g + 2);
  }
  for (let i = 0; i <= n; i++) {
    const u = Math.min(L - 0.75, Math.max(0.75, bord + i * pas));
    trumeau(p, u, 1.1, 7.5, { niche: style === 'noble' && i > 0 && i < n, large: 1.3 });
    trumeau(p, u, y1, 16, { large: 1.3 });
    if (etage) p.bloc('clair', u - 0.5, u + 0.5, y2, haut - 1.1, 0, 0.35);
  }
  corniche(p, haut, 0.85);
  if (etage) return; // les pavillons portent directement leur comble
  p.balustrade(0.4, L - 0.4, haut, 0.25);
  // Vases au droit des trumeaux
  for (let i = 0; i <= n; i++) {
    const u = Math.min(L - 0.6, Math.max(0.6, bord + i * pas));
    p.bloc('clair', u - 0.42, u + 0.42, haut, haut + 1.35, -0.17, 0.67);
    const [x, , z] = p.pt(u, 0, 0.25);
    p.c.tour('d-clair', x, z, [[0.16, haut + 1.35], [0.38, haut + 1.8], [0.3, haut + 2.15], [0.12, haut + 2.3], [0, haut + 2.75]], 6);
  }
}

/** Toit à quatre pans entre un rectangle bas et un rectangle haut (coordonnées s, b). */
function comble(c, s0, s1, b0, b1, y, h, retraitS, retraitB, nom = 'ardoise') {
  const bas = [[s0, b0], [s0, b1], [s1, b1], [s1, b0]];
  const rs = Math.min(retraitS, (s1 - s0) / 2 - 0.2);
  const rb = Math.min(retraitB, (b1 - b0) / 2 - 0.2);
  const top = [[s0 + rs, b0 + rb], [s0 + rs, b1 - rb], [s1 - rs, b1 - rb], [s1 - rs, b0 + rb]];
  const P = ([s, b], yy) => { const [x, z] = local(s, b); return [x, yy, z]; };
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const l = Math.hypot(bas[j][0] - bas[i][0], bas[j][1] - bas[i][1]);
    const pente = Math.hypot(h, i % 2 ? rs : rb);
    const m = Math.hypot(top[j][0] - top[i][0], top[j][1] - top[i][1]);
    // Vu de dehors, le côté parcouru dans ce sens va de droite à gauche
    c.poly(nom, [P(bas[j], y), P(bas[i], y), P(top[i], y + h), P(top[j], y + h)],
      [[l / 4, 0], [0, 0], [(l - m) / 8, pente / 4], [(l + m) / 8, pente / 4]]);
  }
  c.poly('zinc', [P(top[3], y + h), P(top[2], y + h), P(top[1], y + h), P(top[0], y + h)]);
  return { s0: s0 + rs, s1: s1 - rs, b0: b0 + rb, b1: b1 - rb, y: y + h };
}

/** Lucarne de pierre à fronton, posée devant la pente du toit. */
function lucarne(p, u, y, o, w = 1.9, h = 2.9, graine = 0) {
  p.bloc('clair', u - w / 2, u + w / 2, y, y + h, o - 3, o);
  p.mur(verreA(graine), u - w / 2 + 0.38, u + w / 2 - 0.38, y + 0.35, y + h - 0.45, o + 0.03, 3);
  p.bloc('d-clair', u - w / 2 - 0.25, u + w / 2 + 0.25, y + h, y + h + 0.25, o - 3, o + 0.25);
  p.fronton('clair', u - w / 2 - 0.2, u + w / 2 + 0.2, y + h + 0.25, 1.1, o - 3.4, o + 0.15);
  const [x, , z] = p.pt(u, 0, o - 0.15);
  p.c.tour('d-clair', x, z, [[0.14, y + h + 1.3], [0.2, y + h + 1.7], [0, y + h + 2.2]], 5);
}

function cheminee(c, s, b, y0, y1, ls = 1.1, lb = 2.6) {
  const p = new Pan(c, local(s - ls / 2, b - lb / 2), local(s + ls / 2, b - lb / 2));
  const q = new Pan(c, local(s + ls / 2, b + lb / 2), local(s - ls / 2, b + lb / 2));
  for (const [m, e] of [[p, 0], [q, 0]]) {
    m.bloc('pierre', 0, ls, y0, y1, -lb / 2 + e, 0);
    m.bloc('clair', -0.18, ls + 0.18, y1 - 2.6, y1 - 2.2, -lb / 2, 0.18);
    m.bloc('clair', -0.42, ls + 0.42, y1 - 0.75, y1, -lb / 2, 0.42);
  }
  for (let k = 0; k < 3; k++) {
    const [x, z] = local(s, b - lb / 3 + (k * lb) / 3);
    c.tour('d-brique', x, z, [[0.2, y1], [0.16, y1 + 0.75], [0, y1 + 0.75]], 6);
  }
}

function chevalier(c, s, b, y) {
  const [x, z] = local(s, b);
  c.tour('plomb', x, z, [[0.4, y], [0.32, y + 0.9]], 6);
  c.statue('cuivre', x, y + 0.9, z, 2.5);
  const [lx, lz] = local(s + 0.5, b);
  c.tour('cuivre', lx, lz, [[0.05, y + 0.95], [0.05, y + 4.2], [0, y + 4.7]], 4);
  const f = new Pan(c, [lx, lz], local(s + 1, b));
  f.fronton('cuivre', 0, 0.5, y + 3.8, 0.35, -0.03, 0.03); // fanion
}

/** Fenêtre à meneaux : un montant, plusieurs traverses. */
function meneaux(p, u, y, w, h, graine, traverses = [0.36, 0.72]) {
  p.mur(verreA(graine), u - w / 2, u + w / 2, y, y + h, 0.04, 3);
  for (const du of [-w / 2 - 0.26, w / 2]) p.bloc('clair', u + du, u + du + 0.26, y, y + h, 0, 0.26);
  p.bloc('clair', u - w / 2 - 0.34, u + w / 2 + 0.34, y + h, y + h + 0.3, 0, 0.36);
  p.bloc('clair', u - w / 2 - 0.34, u + w / 2 + 0.34, y - 0.25, y, 0, 0.36);
  p.bloc('d-clair', u - 0.09, u + 0.09, y, y + h, 0.02, 0.18);
  for (const t of traverses) p.bloc('d-clair', u - w / 2, u + w / 2, y + h * t - 0.08, y + h * t + 0.08, 0.02, 0.18);
}

/** Fenêtre cintrée à croisée (dernier étage des pavillons et lucarnes). */
function cintree(p, u, y, w, h, o, graine) {
  p.arc(verreA(graine), 'clair', u, y, w, h, o + 0.04, 0.26, 0.24);
  p.bloc('d-clair', u - 0.07, u + 0.07, y, y + h, o + 0.05, o + 0.18);
  p.bloc('d-clair', u - w / 2, u + w / 2, y + h * 0.55, y + h * 0.55 + 0.14, o + 0.05, o + 0.18);
  p.bloc('d-clair', u - w / 2 - 0.35, u + w / 2 + 0.35, y - 0.22, y, o, o + 0.34);
}

/** Statue sur sa console, sous un dais. */
function sculpture(p, u, y, h, o = 0) {
  p.arc('ombre', null, u, y - 0.1, 1, h + 0.45, o + 0.03);
  p.bloc('clair', u - 0.55, u + 0.55, y - 0.4, y, o, o + 0.85);
  p.bloc('d-clair', u - 0.36, u + 0.36, y - 0.95, y - 0.4, o, o + 0.5);
  p.bloc('d-clair', u - 0.62, u + 0.62, y + h + 0.3, y + h + 0.62, o, o + 0.8);
  p.fronton('d-clair', u - 0.62, u + 0.62, y + h + 0.62, 0.42, o, o + 0.8);
  const [x, , z] = p.pt(u, 0, o + 0.45);
  p.c.statue('d-statue', x, y, z, h);
}

/** Grande lucarne de pierre à fenêtre cintrée et fronton sculpté. */
function grandeLucarne(p, u, y, o, w, h, graine) {
  p.bloc('clair', u - w / 2, u + w / 2, y, y + h, o - 5, o);
  cintree(p, u, y + 0.7, w * 0.46, h * 0.62, o, graine);
  for (const du of [-w / 2 + 0.25, w / 2 - 0.25]) p.bloc('d-clair', u + du - 0.2, u + du + 0.2, y, y + h - 0.5, o, o + 0.22);
  p.bloc('clair', u - w / 2 - 0.3, u + w / 2 + 0.3, y + h - 0.45, y + h, o - 5, o + 0.35);
  p.fronton('d-clair', u - w / 2, u + w / 2, y + h, 1.15, o - 0.7, o + 0.15);
  const [x, , z] = p.pt(u, 0, o - 0.25);
  p.c.tour('d-clair', x, z, [[0.3, y + h + 0.8], [0.42, y + h + 1.2], [0.1, y + h + 1.6], [0, y + h + 1.9]], 6);
}

/** Crête de fer forgé autour du sommet d'un comble. */
function crete(c, t, h = 0.75) {
  for (const [a, b] of [[[t.s0, t.b0], [t.s1, t.b0]], [[t.s0, t.b1], [t.s0, t.b0]], [[t.s1, t.b1], [t.s0, t.b1]], [[t.s1, t.b0], [t.s1, t.b1]]]) {
    const p = new Pan(c, local(...a), local(...b));
    if (p.long < 0.6) continue;
    p.bloc('plomb', 0, p.long, t.y, t.y + 0.35, -0.2, 0.2);
    p.bloc('d-plomb', 0, p.long, t.y + 0.35 + h, t.y + 0.43 + h, -0.05, 0.05);
    const n = Math.max(1, Math.round(p.long / 0.62));
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * p.long;
      p.bloc('d-plomb', u - 0.05, u + 0.05, t.y + 0.35, t.y + 0.75 + h, -0.05, 0.05);
      if (i < n) p.fronton('d-plomb', u + 0.08, u + p.long / n - 0.08, t.y + 0.35, h * 0.8, -0.04, 0.04);
    }
  }
}

/**
 * Corps central du parvis (62 m), relevé sur une photo de face : 27 px = 1 m, calé sur
 * la largeur OpenStreetMap et la corniche IGN. Symétrique autour de u = 31.
 */
function corpsCentral(c) {
  const b0 = 0.6;
  const fond = 17;
  const p = new Pan(c, local(41, b0), local(103, b0));
  const L = p.long;
  const M = L / 2;
  const PAS = 4.15;
  const mi = 17.2; // corniche du corps de logis
  const haut = 25.1; // corniche des pavillons
  const deux = (u, f) => { f(u, 1); f(L - u, -1); };

  p.mur('pierre', 0, L, 0, mi);
  for (const [u0, u1] of [[3.9, 7.5], [15, M - 1.8], [M + 1.8, L - 15], [L - 7.5, L - 3.9]]) { // interrompu par les portes
    p.bloc('sombre', u0, u1, 0, 0.9, 0, 0.55);
    p.bloc('clair', u0, u1, 1.95, 2.2, 0, 0.5);
  }
  p.bloc('clair', 0, L, 7.95, 8.35, 0, 0.55);
  p.bloc('clair', -0.1, L + 0.1, 8.95, 9.35, 0, 0.85);
  corniche(p, mi, 0.95, 4.2, L - 4.2);

  // Rez-de-chaussée du corps de logis : porte de bois au centre, six fenêtres sous arcade
  for (let k = -3; k <= 3; k++) {
    const u = M + k * PAS;
    if (k === 0) {
      p.arc('bois', 'clair', u, 0.1, 2.7, 7.1, 0.06, 0.4, 0.45);
      p.bloc('d-bois', u - 0.06, u + 0.06, 0.1, 5.8, 0.06, 0.2);
      for (const du of [-0.68, 0.68]) for (const y of [0.6, 2.2, 3.9]) p.bloc('d-bois', u + du - 0.42, u + du + 0.42, y, y + 1.3, 0.06, 0.16);
    } else {
      p.arc('sombre', 'clair', u, 2.3, 2.7, 5, 0.03, 0.3, 0.32);
      meneaux(p, u, 2.75, 1.65, 3.05, k + 40, [0.62]);
      p.fronton('d-clair', u - 1.05, u + 1.05, 6.12, 0.75, 0, 0.3);
    }
    // Étage noble : les hautes fenêtres de la salle du Conseil
    meneaux(p, u, 9.75, 2, 5.05, k + 20);
  }
  for (let k = -3.5; k <= 3.5; k++) {
    const u = M + k * PAS;
    p.bloc('clair', u - 0.55, u + 0.55, 0.9, 2.2, 0, 0.8);
    p.colonne('clair', u, 0.45, 2.2, 8, 0.3);
    p.bloc('d-clair', u - 0.42, u + 0.42, 8.35, 8.95, 0, 0.75);
    sculpture(p, u, 11, 2.9);
  }

  // Deux pavillons aux grandes portes
  deux(11.25, (u, sens) => {
    p.arc('ombre', 'clair', u, 0.1, 6.3, 7, 0.05, 0.5, 0.6);
    p.arc('fer', 'sombre', u, 0.1, 4.4, 5.8, 0.09, 0.9, 0.12);
    for (let i = -5; i <= 5; i++) p.bloc('d-grille', u + i * 0.38 - 0.04, u + i * 0.38 + 0.04, 0.2, 3.9 + Math.cos(i * 0.28) * 0.9, 0.1, 0.2);
    p.bloc('d-grille', u - 2.2, u + 2.2, 3.5, 3.7, 0.1, 0.24);
    p.bloc('d-clair', u - 0.45, u + 0.45, 6.7, 8, 0.4, 0.95);
    for (const du of [-6.1, -4.7, 3.8, 5.2]) {
      const v = u + du * sens;
      p.bloc('clair', v - 0.5, v + 0.5, 0.55, 2.2, 0, 0.85);
      p.colonne('clair', v, 0.48, 2.2, 8, 0.3);
      if (du !== 5.2) sculpture(p, v, 11, 2.9);
    }
    sculpture(p, u - 0.35 * sens, 11, 2.9);
    for (const du of [-2.3, 1.85]) {
      const v = u + du * sens;
      meneaux(p, v, 9.75, 1.95, 3.1, v + 60, [0.62]);
      const [x, y, z] = p.pt(v, 14.3, 0);
      const disque = (nom, r, o) => c.poly(nom, Array.from({ length: 12 }, (_, i) => p.pt(v + Math.cos((i / 6) * Math.PI) * r, y, o).map((q, a) => (a === 1 ? y + Math.sin((i / 6) * Math.PI) * r : q))));
      if (x || z) { disque('clair', 0.85, 0.05); disque('verre', 0.52, 0.08); }
    }
    // Dernier étage : baies cintrées et niches
    const g = sens > 0 ? 4.2 : L - 15.9;
    p.mur('pierre', g, g + 11.7, mi, haut);
    corniche(p, haut, 0.9, g, g + 11.7);
    p.bloc('clair', g, g + 11.7, 18, 18.25, 0, 0.4);
    for (const du of [-2.3, 1.95]) cintree(p, u + du * sens, 18.6, 1.55, 3.4, 0, u + du);
    for (const du of [-5.8, -0.2]) sculpture(p, u + du * sens, 19, 2.1);
    for (const du of [-4.1, 3.6]) p.bloc('d-clair', u + du * sens - 0.28, u + du * sens + 0.28, 18.25, 23.6, 0, 0.3);
    // Côtés et arrière, au-dessus des ailes
    const [sg, sd] = [41 + g, 41 + g + 11.7];
    const ext = sens > 0 ? 41 : 103;
    const [s0, s1] = [Math.min(sg, ext), Math.max(sd, ext)];
    const N = new Pan(c, local(s0, fond), local(s0, b0));
    const S2 = new Pan(c, local(s1, b0), local(s1, fond));
    const E = new Pan(c, local(s1, fond), local(s0, fond));
    for (const q of [N, S2, E]) {
      const dehors = (q === N) === (sens > 0) && q !== E;
      q.mur('pierre', 0, q.long, dehors ? 0 : mi - 5, haut);
      if (dehors) for (const [y, e] of [[7.95, 0.5], [8.95, 0.7], [16.6, 0.8]]) q.bloc('clair', 0, q.long, y, y + 0.45, 0, e);
      corniche(q, haut, 0.9);
      const n = Math.max(2, Math.round(q.long / 4.4));
      for (let i = 0; i < n; i++) cintree(q, ((i + 0.5) / n) * q.long, 18.6, 1.55, 3.4, 0, i + u);
    }
    // Comble, lucarne, souches et chevaliers
    const t = comble(c, sg + 0.1, sd - 0.1, b0 + 0.1, fond - 0.1, haut, 9.6, 3.7, 4.6);
    if (sens > 0) c.poly('zinc', [[41, b0], [41, fond], [sg, fond], [sg, b0]].map(([s, b]) => { const [x, z] = local(s, b); return [x, haut, z]; }).reverse());
    else c.poly('zinc', [[sd, b0], [sd, fond], [103, fond], [103, b0]].map(([s, b]) => { const [x, z] = local(s, b); return [x, haut, z]; }).reverse());
    crete(c, t);
    grandeLucarne(p, u - 2.2 * sens, haut, -0.5, 3.4, 5.6, u);
    for (const s of [t.s0 + 0.2, t.s1 - 0.2]) chevalier(c, s, t.b0 + 0.2, t.y + 0.3);
    cheminee(c, 41 + u - 5.6 * sens, 9, haut - 0.5, 37.6, 1.9, 5.6);
    cheminee(c, 41 + u + 4.1 * sens, 9, haut - 0.5, 37.6, 1.9, 5.6);
    // Tourelle d'angle en encorbellement
    const [ts0, ts1] = sens > 0 ? [40.8, 45.2] : [98.8, 103.2];
    const faces = [[[ts0, 0.1], [ts1, 0.1]], [[ts1, 0.1], [ts1, 4.6]], [[ts0, 4.6], [ts0, 0.1]]].map(([a, b]) => new Pan(c, local(...a), local(...b)));
    faces.forEach((q, i) => {
      const w = q.long;
      q.mur('pierre', 0, w, 9.35, haut);
      for (const [y, e] of [[7.4, -0.36], [7.9, -0.2], [8.4, -0.05], [8.95, 0.25], [mi - 0.6, 0.35], [mi - 0.1, 0.5]]) q.bloc('clair', -Math.max(0, e), w + Math.max(0, e), y, y + 0.5, -0.5, Math.max(0.02, e));
      corniche(q, haut, 0.8);
      if (i === 0 || (i === 2) === (sens > 0)) {
        meneaux(q, w / 2, 9.95, 1.6, 3.2, i + u, [0.62]);
        q.fronton('d-clair', w / 2 - 1.3, w / 2 + 1.3, 13.5, 0.8, 0, 0.45);
        meneaux(q, w / 2, 14.8, 1, 0.8, i + u + 3, []);
        cintree(q, w / 2, 18.6, 1.3, 3.4, 0, i + u + 6);
      }
    });
    const pyr = comble(c, ts0 - 0.1, ts1 + 0.1, 0, 4.7, haut + 0.05, 5.4, 1.7, 1.75);
    crete(c, pyr, 0.5);
    for (const s of [pyr.s0, pyr.s1]) {
      const [x, z] = local(s, (pyr.b0 + pyr.b1) / 2);
      c.tour('plomb', x, z, [[0.12, pyr.y], [0.05, pyr.y + 0.8], [0.18, pyr.y + 1.2], [0, pyr.y + 2.2]], 5);
    }
    // Petite baie du soubassement de la tourelle
    const bt = p.pt((ts0 + ts1) / 2 - 41, 0, 0) && (ts0 + ts1) / 2 - 41;
    p.arc('verre', 'clair', bt, 3.6, 0.8, 2, 0.05, 0.2, 0.2);
    p.bloc('sombre', bt - 2, bt + 2, 0, 1.1, 0, 0.3);
  });

  // Grand comble du corps de logis
  const t = comble(c, 41 + 15.9, 41 + L - 15.9, b0 + 1, fond, mi + 0.05, 11, 4.2, 5);
  crete(c, t);
  const arriere = new Pan(c, local(41 + L - 15.9, fond), local(41 + 15.9, fond));
  arriere.mur('pierre', 0, arriere.long, 12, mi);
  corniche(arriere, mi, 0.5);
  p.balustrade(15.9, M - 5.6, mi, 0.4);
  p.balustrade(M + 5.6, L - 15.9, mi, 0.4);
  deux(M - 8.2, (u) => grandeLucarne(p, u, mi + 0.4, -0.7, 3.3, 5.4, u));
  for (const du of [-9.8, -7.1, -4.5]) deux(M + du, (u) => chevalier(c, 41 + u, t.b0 + 0.25, t.y + 0.3));

  // Fronton de l'horloge
  p.bloc('clair', M - 5.6, M + 5.6, mi, mi + 1.3, -0.6, 0.7);
  p.bloc('pierre', M - 3, M + 3, mi + 1.3, 27, -4, 0.35);
  for (const du of [-2.75, 2.75]) {
    p.bloc('clair', M + du - 0.35, M + du + 0.35, 23, 26.6, 0.35, 0.6);
    p.bloc('clair', M + du - 0.55, M + du + 0.55, mi + 1.3, mi + 1.9, 0.35, 1.3);
  }
  p.bloc('clair', M - 3.3, M + 3.3, 26.5, 27, -4, 0.85);
  p.fronton('clair', M - 3.4, M + 3.4, 27, 1.5, -4, 0.85);
  p.bloc('clair', M - 2.2, M + 2.2, 22.5, 22.9, 0.35, 0.75);
  const rond = (nom, r, o, yc = 20.7) => {
    const pts = [];
    const uvs = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      pts.push(p.pt(M + Math.cos(a) * r, yc + Math.sin(a) * r, o));
      uvs.push([0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2]);
    }
    c.poly(nom, pts, uvs);
  };
  rond('or', 1.66, 0.4);
  rond('fer', 1.56, 0.43);
  rond('cadran', 1.36, 0.46);
  const st = (u, y, o, h, nom = 'd-statue') => { const [x, , z] = p.pt(u, 0, o); c.statue(nom, x, y, z, h); };
  st(M, 23, 0.65, 3.1); // la Ville de Paris
  for (const d of [-1, 1]) {
    st(M + d * 2.2, mi + 1.9, 0.95, 3.5); // le Travail et l'Instruction
    // La Seine et la Marne, couchées sur les rampants
    p.fronton('clair', M + d * 4.4 - 1.5, M + d * 4.4 + 1.5, mi + 1.3, 1.5, -0.4, 0.5);
    st(M + d * 3.9, mi + 2.1, 0.3, 2);
    p.bloc('d-statue', M + d * 4.6 - 0.9, M + d * 4.6 + 0.9, mi + 2, mi + 2.5, 0, 0.7);
  }
  for (const [du, y, h] of [[-1.5, 27.6, 1.5], [0, 28.2, 2.2], [1.5, 27.6, 1.5]]) st(M + du, y, 0.2, h);

  // Campanile de plomb et d'ardoise, à deux lanternes
  const [cx, cz] = local(72, t.b0 + 3.1);
  const oct = Math.PI / 8;
  const carre = Math.atan2(S.x, S.z) + Math.PI / 4;
  c.tour('plomb', cx, cz, [[4.3, 27], [4.1, 30.9], [4.5, 31.2], [4.5, 31.7], [3.4, 32]], 4, carre);
  c.tour('plomb', cx, cz, [[2.9, 31.7], [2.75, 34.6], [3, 34.8], [3, 35.1], [0, 35.1]], 8, oct);
  const lanterne = (R, y0, y1, n, r, ph) => {
    c.tour('ombre', cx, cz, [[R * 0.5, y0], [R * 0.5, y1]], 8, oct);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ph;
      c.tour('plomb', cx + Math.sin(a) * R, cz + Math.cos(a) * R, [[r * 1.5, y0], [r, y0 + 0.4], [r * 0.9, y1 - 0.5], [r * 1.6, y1]], 6);
    }
  };
  lanterne(2.35, 35.1, 38.2, 8, 0.3, oct);
  for (let i = 0; i < 4; i++) { // figures dorées aux angles du socle
    const a = carre + (i / 4) * Math.PI * 2;
    c.statue('d-or', cx + Math.sin(a) * 3.2, 31.9, cz + Math.cos(a) * 3.2, 2.2);
  }
  c.tour('plomb', cx, cz, [[2.4, 38.1], [3, 38.4], [3, 38.9], [2.6, 39], [2.55, 39.7], [2.1, 40.8], [1.7, 41.3]], 8, oct);
  c.tour('plomb', cx, cz, [[1.7, 41.3], [1.95, 41.6], [1.95, 42], [0, 42]], 8, oct);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    c.tour('d-plomb', cx + Math.sin(a) * 1.85, cz + Math.cos(a) * 1.85, [[0.05, 42], [0.05, 42.8]], 4);
  }
  c.tour('plomb', cx, cz, [[1.9, 42.75], [1.9, 42.9]], 8, oct);
  lanterne(1.25, 42, 45, 8, 0.17, oct);
  c.tour('plomb', cx, cz, [[1.3, 44.9], [1.65, 45.1], [1.65, 45.4], [1.35, 45.5]], 8, oct);
  c.tour('or', cx, cz, [[1.35, 45.5], [1.2, 46.1], [0.7, 46.7], [0.25, 47]], 8, oct);
  c.tour('plomb', cx, cz, [[0.25, 47], [0.35, 47.4], [0.1, 47.7], [0.06, 50.4], [0, 50.6]], 6);
  // Drapeaux français et européen, sur hampes obliques
  for (const [d, bandes] of [[1, ['bleu', 'blanc', 'rouge']], [-1, ['bleu', 'bleu', 'bleu']]]) {
    const P = (l, dl) => { const [x, z] = local(72 + d * (2.4 + l * 0.5 + dl), t.b0 + 0.6); return [x, 35.6 + l * 0.87 - dl * 0.25, z]; };
    for (let i = 0; i < 6; i++) {
      const q = [P(i, 0), P(i + 1, 0), P(i + 1, 0.12), P(i, 0.12)];
      c.poly('d-plomb', q); c.poly('d-plomb', q.reverse());
    }
    bandes.forEach((coul, i) => {
      const q = [P(4.1, i * 0.75), P(4.1, (i + 1) * 0.75), P(5.8, (i + 1) * 0.75), P(5.8, i * 0.75)];
      c.poly(coul, q); c.poly(coul, [...q].reverse());
    });
  }

  // Enclos du parvis : balustrades, grilles, candélabres, les Arts et la Science
  const o = 6;
  for (const [u0, u1] of [[0, 3.6], [15, 24.4], [37.6, 47], [58.4, 62]]) p.balustrade(u0, u1, 0.1, o);
  for (const [u0, u1] of [[3.6, 10], [12.5, 15], [25.6, 36.4], [47, 49.5], [52, 58.4]]) {
    for (const y of [0.25, 1.3]) p.bloc('grille', u0, u1, y, y + 0.07, o - 0.04, o + 0.04);
    const n = Math.round((u1 - u0) / 0.2);
    for (let i = 0; i <= n; i++) p.bloc('d-grille', u0 + ((u1 - u0) * i) / n - 0.02, u0 + ((u1 - u0) * i) / n + 0.02, 0.1, 1.55, o - 0.02, o + 0.02);
  }
  deux(25, (u) => {
    p.bloc('clair', u - 0.75, u + 0.75, 0, 1.9, o - 0.75, o + 0.75);
    const [x, , z] = p.pt(u, 0, o);
    c.tour('bronze', x, z, [[0.75, 1.9], [0.7, 2.6], [0.5, 2.9]], 8);
    c.statue('bronze', x, 2.4, z, 2.4);
  });
  deux(10.4, (u) => {
    p.bloc('clair', u - 0.6, u + 0.6, 0, 1.9, o - 0.6, o + 0.6);
    const [x, , z] = p.pt(u, 0, o);
    c.tour('bronze', x, z, [[0.45, 1.9], [0.2, 2.6], [0.14, 5.1], [0.28, 5.3], [0.1, 5.6], [0.1, 6.4]], 8);
    for (let i = 0; i < 5; i++) {
      const a = (i / 4) * Math.PI * 2;
      const r = i === 4 ? 0 : 0.95;
      const y = i === 4 ? 6.4 : 5.6;
      const [lx, lz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
      c.tour('bronze', lx, lz, [[0.1, y - 0.3], [0.2, y]], 6);
      c.tour('globe', lx, lz, [[0.18, y], [0.27, y + 0.55]], 6);
      c.tour('bronze', lx, lz, [[0.32, y + 0.55], [0.2, y + 0.75], [0, y + 1]], 6);
      if (r) p.c.tour('d-bronze', x + Math.sin(a) * r * 0.5, z + Math.cos(a) * r * 0.5, [[0.09, 5.05], [0.09, 5.3]], 5);
    }
  });
}

function hotelDeVille(c) {
  // Côté extérieur d'un rectangle (s, b) ; O = parvis, E = rue de Lobau, N = Rivoli, S = Seine
  const pan = (cote, s0, s1, b0, b1) => ({
    O: () => new Pan(c, local(s0, b0), local(s1, b0)),
    E: () => new Pan(c, local(s1, b1), local(s0, b1)),
    N: () => new Pan(c, local(s0, b1), local(s0, b0)),
    S: () => new Pan(c, local(s1, b0), local(s1, b1)),
  }[cote]());

  // [s0, s1, b0, b1, corniche, {façades}, toit, retraitS, retraitB]
  const corps = [
    // Façade du parvis (le corps central, de 41 à 103 m, a sa propre fonction)
    [0.6, 14, 3.2, 21, 25.1, { O: {}, N: {}, S: {}, E: { style: 'nu' } }, 9.8, 3.9, 4.6],
    [14, 41, 5.7, 21, 17.2, { O: {} }, 7, 0, 3.6],
    [103, 130, 5.7, 21, 17.2, { O: {} }, 7, 0, 3.6],
    [130, 143.4, 3.2, 21.5, 25.1, { O: {}, N: {}, S: {}, E: { style: 'nu' } }, 9.8, 3.9, 4.6],
    // Rue de Rivoli et côté Seine
    [1.2, 15, 21, 68, 17.2, { N: {} }, 7, 3.6, 0],
    [126, 138, 21.5, 67, 17.2, { S: {} }, 7, 3.6, 0],
    // Rue de Lobau
    [1, 15.5, 68, 85.4, 25.1, { N: {}, E: {}, S: { style: 'nu' }, O: { style: 'nu' } }, 9.8, 4, 4.5],
    [15.5, 34, 69, 84.9, 17.2, { E: {} }, 7, 0, 4],
    [34, 110.5, 66, 88.6, 18, { E: { style: 'fete', travee: 5.4 }, N: { style: 'nu' }, S: { style: 'nu' }, O: { style: 'nu' } }, 8.5, 5, 5],
    [110.5, 129, 69, 85.4, 17.2, { E: {} }, 7, 0, 4],
    [129, 143.4, 67, 86.1, 25.1, { S: {}, E: {}, N: { style: 'nu' }, O: { style: 'nu' } }, 9.8, 4, 4.5],
  ];
  corps.forEach(([s0, s1, b0, b1, h, faces, toit, rs, rb], k) => {
    for (const [cote, opt] of Object.entries(faces)) {
      const p = pan(cote, s0, s1, b0, b1);
      if (opt.style === 'nu') {
        p.mur('pierre', 0, p.long, 12, h);
        corniche(p, h, 0.5);
      } else facade(p, h, { ...opt, graine: k * 5 + cote.charCodeAt(0) });
    }
    const haut = comble(c, s0 + 0.5, s1 - 0.5, b0 + 0.5, b1 - 0.5, h + 0.05, toit, rs, rb);
    crete(c, haut, 0.55);
    const pavillon = h > 24;
    // Lucarnes sur les façades extérieures
    for (const [cote, opt] of Object.entries(faces)) {
      if (opt.style === 'nu') continue;
      const p = pan(cote, s0, s1, b0, b1);
      const pas = pavillon ? 9 : opt.style === 'fete' ? 7.6 : 5.2;
      const n = Math.max(1, Math.round((p.long - 3) / pas));
      for (let i = 0; i < n; i++) {
        const u = 1.5 + ((i + 0.5) / n) * (p.long - 3);
        if (pavillon) grandeLucarne(p, u, h, -0.6, 3.2, 5.2, k * 9 + i);
        else lucarne(p, u, h + 0.4, -0.7, 2.1, 3.4, k * 9 + i);
      }
    }
    // Hautes souches de cheminée des pavillons
    if (pavillon) cheminee(c, s0 < 70 ? s1 - 1.5 : s0 + 1.5, (b0 + b1) / 2, h - 0.5, h + toit + 1.6, 1.8, 4.8);
  });

  corpsCentral(c);

  // Corps intérieurs et cours
  const cours = [
    [[29.8, 54], [21, 52.6]], [[90.2, 115], [21, 52.6]],
  ];
  for (const [[s0, s1], [b0, b1]] of cours) {
    [[local(s1, b0), local(s0, b0)], [local(s0, b1), local(s1, b1)], [local(s0, b0), local(s0, b1)], [local(s1, b1), local(s1, b0)]]
      .forEach(([a, b], i) => facade(new Pan(c, a, b), 16.8, { style: 'cour', graine: s0 + i, socle: false }));
    const P = (s, b) => { const [x, z] = local(s, b); return [x, 0.16, z]; };
    c.poly('dalle', [P(s0, b0), P(s0, b1), P(s1, b1), P(s1, b0)].reverse());
  }
  const terrasse = (s0, s1, b0, b1, y) => {
    const P = (s, b) => { const [x, z] = local(s, b); return [x, y, z]; };
    c.poly('zinc', [P(s0, b0), P(s1, b0), P(s1, b1), P(s0, b1)].reverse());
  };
  terrasse(15, 29.8, 21, 69, 16.8);
  terrasse(115, 126, 21, 69, 16.8);
  terrasse(54, 90.2, 17, 66, 16.8);
  terrasse(41, 54, 17, 21, 16.8);
  terrasse(90.2, 103, 17, 21, 16.8);
  terrasse(29.8, 54, 52.6, 69, 16.8);
  terrasse(90.2, 115, 52.6, 69, 16.8);
  comble(c, 65, 79, 28, 49, 16.8, 4.2, 5, 5, 'verriere');
}

// --- BHV ----------------------------------------------------------------------------------------
const BHV = [[561.5, 674.9], [642.1, 704.6], [649.2, 701.2], [663.5, 660], [658.5, 651.7], [592.6, 615.5], [583.5, 616.4], [555.2, 660.8]];
const ROTONDE = { x: 561, z: 666.5, r: 8.4 };

function rentre(poly, d) {
  const n = poly.length;
  const lignes = poly.map((a, i) => {
    const b = poly[(i + 1) % n];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return { p: [a[0] + u[1] * d, a[1] - u[0] * d], u };
  });
  return lignes.map((l2, i) => {
    const l1 = lignes[(i + n - 1) % n];
    const det = l1.u[0] * l2.u[1] - l1.u[1] * l2.u[0];
    const dx = l2.p[0] - l1.p[0];
    const dz = l2.p[1] - l1.p[1];
    const t = (dx * l2.u[1] - dz * l2.u[0]) / det;
    return [l1.p[0] + l1.u[0] * t, l1.p[1] + l1.u[1] * t];
  });
}

function gardeCorps(p, u0, u1, y, o) {
  p.bloc('b-clair', u0 - 0.15, u1 + 0.15, y - 0.25, y, 0, o + 0.12);
  p.bloc('b-fer', u0, u1, y + 0.9, y + 0.98, o - 0.03, o + 0.03);
  const n = Math.round((u1 - u0) / 0.24);
  for (let i = 0; i <= n; i++) {
    const u = u0 + (i / n) * (u1 - u0);
    p.bloc('d-b-fer', u - 0.018, u + 0.018, y, y + 0.9, o - 0.018, o + 0.018);
  }
}

function vitrine(p, u0, u1, graine) {
  p.mur('vitrine', u0, u1, 0.55, 4.3, 0.05, 4);
  p.mur('vitrine', u0, u1, 4.9, 6.9, 0.05, 4);
  p.bloc('b-fer', u0, u1, 0, 0.55, 0, 0.2);
  p.bloc('b-fer', u0, u1, 4.3, 4.9, 0, 0.25);
  const n = Math.max(1, Math.round((u1 - u0) / 1.9));
  for (let i = 0; i <= n; i++) {
    const u = u0 + (i / n) * (u1 - u0);
    p.bloc('b-fer', u - 0.06, u + 0.06, 0.55, 6.9, 0, 0.18);
  }
  // Silhouettes d'articles dans la vitrine
  for (let i = 0; i < n; i++) {
    const h = 0.8 + hasard(graine + i) * 1.5;
    const u = u0 + ((i + 0.5) / n) * (u1 - u0);
    p.bloc(['article-a', 'article-b', 'article-c'][Math.floor(hasard(graine * 3 + i) * 3)], u - 0.35, u + 0.35, 0.55, 0.55 + h, 0.05, 0.1);
  }
}

function bhv(c) {
  const H = 24.2;
  BHV.forEach((a, k) => {
    const b = BHV[(k + 1) % BHV.length];
    const p = new Pan(c, a, b);
    if (k === BHV.length - 1) return; // la rotonde ferme cet angle
    const L = p.long;
    p.mur('b-pierre', 0, L, 0, H);
    p.bloc('b-clair', -0.1, L + 0.1, 7.1, 8, 0, 0.45);
    if (k === 0) { // rue de Rivoli : façade haussmannienne
      const n = Math.round((L - 2) / 3.7);
      const pas = (L - 2) / n;
      for (let i = 0; i < n; i++) {
        const u = 1 + (i + 0.5) * pas;
        if (i % 2 === 0) vitrine(p, u - pas / 2 + 0.35, Math.min(L - 0.6, u + pas * 1.5 - 0.35), i * 5);
        [[8.6, 2.7], [12.1, 2.6], [15.5, 2.5], [18.9, 2.2]].forEach(([y, h], e) => {
          p.mur(verreA(i * 11 + e * 3 + 400), u - 0.62, u + 0.62, y, y + h, 0.04, 3);
          p.bloc('d-b-clair', u - 0.86, u - 0.62, y, y + h, 0, 0.16);
          p.bloc('d-b-clair', u + 0.62, u + 0.86, y, y + h, 0, 0.16);
          p.bloc('b-clair', u - 0.95, u + 0.95, y + h, y + h + 0.32, 0, 0.3);
          p.bloc('d-b-clair', u - 0.035, u + 0.035, y, y + h, 0.03, 0.09);
          if (e === 1 || e === 2) gardeCorps(p, u - 0.8, u + 0.8, y, 0.35);
        });
      }
      gardeCorps(p, 0.5, L - 0.5, 8.5, 0.8);
      gardeCorps(p, 0.5, L - 0.5, 18.8, 0.7);
      for (let i = 0; i <= n; i += 2) p.bloc('b-clair', Math.max(0, 1 + i * pas - 0.35), Math.min(L, 1 + i * pas + 0.35), 0, 7.1, 0, 0.35);
      p.bloc('b-fer', 2, L - 1, 6.95, 7.15, 0, 2.2); // marquise
      p.image('enseigne', L / 2 - 8.4, L / 2 + 8.4, 7.15, 9.25, 2.1);
      p.bloc('b-fer', L / 2 - 8.5, L / 2 + 8.5, 7.1, 9.3, 1.9, 2.08);
    } else if (L > 12) { // grandes baies de magasin entre pilastres et colonnes
      const n = Math.round(L / 6.6);
      const pas = L / n;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) * pas;
        const w = pas - 1.7;
        vitrine(p, u - w / 2, u + w / 2, k * 40 + i * 5);
        for (const [y, h] of [[8.5, 3.2], [12.3, 3.2], [16.1, 3]]) {
          p.mur(verreA(k * 60 + i * 3 + y), u - w / 2, u + w / 2, y, y + h, 0.05, 3);
          p.bloc('b-fer', u - w / 2, u + w / 2, y + h, y + h + 0.6, 0, 0.16);
          for (const du of [-w / 2, -w / 6, w / 6, w / 2]) p.bloc('d-b-fer', u + du - 0.06, u + du + 0.06, y, y + h, 0.02, 0.18);
        }
        for (const du of [-w / 3, 0, w / 3]) {
          p.mur(verreA(k * 70 + i * 7 + du * 5), u + du - 0.55, u + du + 0.55, 20.9, 22.7, 0.05, 3);
          p.bloc('d-b-clair', u + du - 0.7, u + du + 0.7, 22.7, 22.95, 0, 0.2);
        }
      }
      for (let i = 0; i <= n; i++) {
        const u = Math.min(L - 0.8, Math.max(0.8, i * pas));
        p.bloc('b-pierre', u - 0.75, u + 0.75, 0, 19.6, 0, 0.4);
        p.colonne('d-b-clair', u, 0.75, 8, 19.6, 0.46, 10);
      }
      p.bloc('b-clair', -0.2, L + 0.2, 19.6, 20.4, 0, 1.25);
    } else {
      for (const y of [8.6, 12.3, 16, 20]) {
        p.mur(verreA(k * 80 + y), L / 2 - 1.1, L / 2 + 1.1, y, y + 2.7, 0.05, 3);
        p.bloc('b-clair', L / 2 - 1.4, L / 2 + 1.4, y + 2.7, y + 3, 0, 0.3);
      }
      vitrine(p, 0.9, L - 0.9, k);
    }
    p.bloc('b-clair', -0.4, L + 0.4, H - 0.6, H, 0, 0.95);
    p.bloc('b-clair', -0.2, L + 0.2, H - 1.1, H - 0.6, 0, 0.45);
  });

  // Comble brisé, puis terrasse et étage récent en retrait
  const bas = rentre(BHV, 0.5);
  const haut = rentre(BHV, 2.9);
  BHV.forEach((_, i) => {
    const j = (i + 1) % BHV.length;
    const l = Math.hypot(bas[j][0] - bas[i][0], bas[j][1] - bas[i][1]);
    c.poly('ardoise', [[bas[i][0], H, bas[i][1]], [bas[j][0], H, bas[j][1]], [haut[j][0], H + 5, haut[j][1]], [haut[i][0], H + 5, haut[i][1]]],
      [[0, 0], [l / 4, 0], [l / 4, 1.4], [0, 1.4]]);
    if (l > 12 && i !== BHV.length - 1) {
      const p = new Pan(c, BHV[i], BHV[j]);
      const n = Math.round(p.long / 3.7);
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) / n) * p.long;
        p.bloc('b-clair', u - 0.8, u + 0.8, H, H + 2.5, -2.4, -0.45);
        p.mur(verreA(k * 3 + i * 50), u - 0.5, u + 0.5, H + 0.3, H + 2.1, -0.42, 3);
        p.bloc('zinc', u - 0.95, u + 0.95, H + 2.5, H + 2.75, -2.8, -0.3);
      }
    }
  });
  const plafond = (poly, y, nom) => {
    const pts = poly.map(([x, z]) => new THREE.Vector2(x, z));
    THREE.ShapeUtils.triangulateShape(pts, []).forEach((t) => {
      const q = t.map((i) => [poly[i][0], y, poly[i][1]]);
      const sens = (q[1][0] - q[0][0]) * (q[2][2] - q[0][2]) - (q[1][2] - q[0][2]) * (q[2][0] - q[0][0]);
      c.poly(nom, sens > 0 ? [q[0], q[2], q[1]] : q);
    });
  };
  plafond(haut, H + 5, 'zinc');
  const recent = rentre(BHV, 12);
  recent.forEach((a, i) => {
    const p = new Pan(c, a, recent[(i + 1) % recent.length]);
    p.mur('b-clair', 0, p.long, H + 5, H + 8.6);
    if (p.long > 5) p.mur('verre', 0.8, p.long - 0.8, H + 5.5, H + 8, 0.05, 3);
    p.bloc('b-fer', -0.2, p.long + 0.2, H + 8.6, H + 8.95, -0.4, 0.5);
  });
  plafond(recent, H + 8.7, 'zinc');
  const bac = new Pan(c, haut[0], haut[1]);
  for (let u = 14; u < bac.long - 10; u += 3.4) { // terrasse plantée
    bac.bloc('b-fer', u - 1.1, u + 1.1, H + 5, H + 5.7, -3.2, -2.2);
    bac.bloc('feuille', u - 1, u + 1, H + 5.7, H + 6.5 + hasard(u) * 0.5, -3.1, -2.3);
  }

  // Rotonde d'angle, rue du Temple et rue de Rivoli
  const { x, z, r } = ROTONDE;
  const seg = 24;
  c.tour('b-pierre', x, z, [[r, 0], [r, H + 1]], seg, 0, 6);
  for (const [y, d, h] of [[7.1, 0.45, 0.9], [19.6, 0.7, 0.8], [H, 1.1, 0.6]]) c.tour('b-clair', x, z, [[r, y], [r + d, y + h * 0.35], [r + d, y + h], [r, y + h]], seg);
  // Seule la partie visible depuis la place est percée
  const face = Math.atan2(-0.6, 0.8);
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = face + ((i - (N - 1) / 2) / N) * Math.PI * 1.22;
    const d = [Math.sin(a), Math.cos(a)];
    const t = [d[1], -d[0]];
    const w = 1.12;
    const p = new Pan(c, [x + d[0] * r - t[0] * w, z + d[1] * r - t[1] * w], [x + d[0] * r + t[0] * w, z + d[1] * r + t[1] * w]);
    p.mur('vitrine', 0.1, 2 * w - 0.1, 0.5, 6.7, 0.08, 4);
    p.bloc('b-fer', 0, 2 * w, 0, 0.5, -0.2, 0.2);
    for (const u of [0.05, w, 2 * w - 0.05]) p.bloc('b-fer', u - 0.05, u + 0.05, 0.5, 6.7, 0, 0.16);
    p.bloc('b-fer', 0, 2 * w, 4.2, 4.6, -0.2, 0.16);
    for (const [y, h] of [[8.5, 3], [12.3, 3], [16.1, 2.9]]) {
      p.mur(verreA(i * 9 + y), 0.15, 2 * w - 0.15, y, y + h, 0.08, 3);
      p.bloc('b-clair', 0, 2 * w, y + h, y + h + 0.45, -0.2, 0.25);
      p.bloc('d-b-fer', w - 0.05, w + 0.05, y, y + h, 0, 0.16);
      gardeCorps(p, 0.05, 2 * w - 0.05, y, 0.3);
    }
    p.arc(verreA(i * 13), 'b-clair', w, 21, 1.3, 2.4, 0.08, 0.2, 0.2);
    const ac = face + ((i + 0.5 - (N - 1) / 2) / N) * Math.PI * 1.22;
    if (i < N - 1) {
      const px = x + Math.sin(ac) * (r + 0.35);
      const pz = z + Math.cos(ac) * (r + 0.35);
      c.tour('b-clair', px, pz, [[0.5, 0], [0.5, 7.1]], 8);
      c.tour('b-clair', px, pz, [[0.55, 8], [0.42, 8.6], [0.36, 18.3], [0.6, 19.6]], 10);
    }
    // Œils-de-bœuf de la coupole
    const o = [x + d[0] * (r - 0.35), z + d[1] * (r - 0.35)];
    const q = new Pan(c, [o[0] - t[0], o[1] - t[1]], [o[0] + t[0], o[1] + t[1]]);
    if (i % 2 === 0) {
      q.bloc('b-clair', 0, 2, H + 1.6, H + 4.4, -1.8, 0.1);
      q.arc('verre-allume', 'b-clair', 1, H + 2.1, 1.1, 1.7, 0.12, 0.18, 0.12);
      q.fronton('b-clair', -0.2, 2.2, H + 4.4, 0.8, -1.8, 0.25);
    }
  }
  // Enseigne courbe au-dessus de l'entresol
  const M = 10;
  const l = c.lot('enseigne');
  for (let i = 0; i < M; i++) {
    const a0 = face + (i / M - 0.5) * 1.7;
    const a1 = face + ((i + 1) / M - 0.5) * 1.7;
    const R = r + 1.05;
    const P = (a, y) => [x + Math.sin(a) * R, y, z + Math.cos(a) * R];
    const n = (a) => [Math.sin(a), 0, Math.cos(a)];
    for (const [a, y, u, w] of [[a0, 6.95, i / M, 0], [a1, 6.95, (i + 1) / M, 0], [a1, 8.55, (i + 1) / M, 1], [a0, 6.95, i / M, 0], [a1, 8.55, (i + 1) / M, 1], [a0, 8.55, i / M, 1]]) {
      l.p.push(...P(a, y));
      l.n.push(...n(a));
      l.uv.push(u, w);
    }
  }
  const dome = [[r + 0.1, H + 0.6], [r + 0.1, H + 1.4]];
  for (let i = 0; i <= 8; i++) {
    const t = (i / 8) * Math.PI * 0.46;
    dome.push([r * 0.96 * Math.cos(t), H + 1.4 + Math.sin(t) * 9.6]);
  }
  c.tour('ardoise', x, z, dome, seg, 0, 4);
  for (let i = 0; i < 12; i++) { // nervures
    const a = (i / 12) * Math.PI * 2 + 0.13;
    for (let k = 2; k < dome.length - 1; k++) {
      const [r0, y0] = dome[k];
      const [r1, y1] = dome[k + 1];
      const t = [Math.cos(a) * 0.14, -Math.sin(a) * 0.14];
      const P = (R, y, s) => [x + Math.sin(a) * (R + 0.09) + t[0] * s, y, z + Math.cos(a) * (R + 0.09) + t[1] * s];
      c.poly('b-clair', [P(r0, y0, -1), P(r0, y0, 1), P(r1, y1, 1), P(r1, y1, -1)]);
    }
  }
  const yl = H + 10.8;
  c.tour('b-clair', x, z, [[1.7, yl], [1.7, yl + 0.5], [1.2, yl + 0.6]], 12);
  c.tour('verre-allume', x, z, [[0.95, yl + 0.5], [0.95, yl + 2.6]], 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.tour('b-clair', x + Math.sin(a) * 1.15, z + Math.cos(a) * 1.15, [[0.13, yl + 0.5], [0.13, yl + 2.6]], 5);
  }
  c.tour('ardoise', x, z, [[1.5, yl + 2.6], [1.5, yl + 2.8], [1.1, yl + 3.7], [0.25, yl + 4.4]], 12);
  c.tour('or', x, z, [[0.25, yl + 4.4], [0.35, yl + 4.8], [0.06, yl + 5.1], [0.04, yl + 7.4], [0, yl + 7.5]], 6);
}

export function buildHotelDeVille(scene) {
  const pierre = texturePierre();
  const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const nuit = (color, roughness, map = null) => std(color, roughness, { map, emissive: 0xffb566, emissiveMap: map, emissiveIntensity: 0 });
  const mats = {
    pierre: nuit(0xe0d2b6, 0.84, pierre),
    clair: nuit(0xeadfc8, 0.8),
    sombre: nuit(0xc3b596, 0.88, pierre),
    'b-pierre': nuit(0xdfd3bb, 0.84, pierre),
    'b-clair': nuit(0xe9dfcb, 0.8),
    statue: nuit(0xd9cfba, 0.75),
    brique: std(0xa7613f, 0.9),
    ardoise: std(0x56606e, 0.62, { map: textureArdoise(), metalness: 0.08 }),
    zinc: std(0x7f8a93, 0.55, { metalness: 0.25 }),
    dalle: std(0xb9ab90, 0.9),
    ombre: std(0x4a4234, 0.95),
    or: std(0xe0ae4d, 0.34, { metalness: 0.65, emissive: 0xffa835, emissiveIntensity: 0.05 }),
    bois: std(0xa8703f, 0.7),
    plomb: nuit(0x59636c, 0.55),
    cuivre: nuit(0x9fc0b0, 0.6),
    fer: std(0x15181b, 0.7),
    grille: std(0x1d2124, 0.6, { metalness: 0.3 }),
    globe: std(0xf4efe0, 0.4, { emissive: 0xffcf8a, emissiveIntensity: 0 }),
    bronze: std(0x4f7265, 0.55, { metalness: 0.35 }),
    verre: std(0x4d5c69, 0.3, { metalness: 0.1 }),
    'verre-allume': std(0x55646f, 0.3, { metalness: 0.1, emissive: 0xffc781, emissiveIntensity: 0 }),
    verriere: std(0x9fb7c2, 0.25, { metalness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 }),
    vitrine: std(0x6b7a84, 0.25, { metalness: 0.1, emissive: 0xffdfae, emissiveIntensity: 0 }),
    'b-fer': std(0x23272b, 0.6, { metalness: 0.3 }),
    'article-a': std(0xa8372f, 0.8),
    'article-b': std(0xe2c46a, 0.8),
    'article-c': std(0x3f7f8c, 0.8),
    feuille: std(0x4f7a37, 0.95),
    bleu: std(0x1f3f94, 0.8),
    blanc: std(0xf2f2ee, 0.8),
    rouge: std(0xc62a35, 0.8),
  };
  const cadran = textureCadran();
  mats.cadran = std(0xffffff, 0.6, { map: cadran, emissive: 0xffffff, emissiveMap: cadran, emissiveIntensity: 0 });
  const enseigne = textureEnseigne('LE BHV MARAIS', '#15181b', '#ffffff');
  mats.enseigne = std(0xffffff, 0.6, { map: enseigne, emissive: 0xffffff, emissiveMap: enseigne, emissiveIntensity: 0 });

  const chantier = new Chantier();
  hotelDeVille(chantier);
  bhv(chantier);

  const group = new THREE.Group();
  group.name = 'HotelDeVilleBHV';
  const detail = new THREE.Group();
  detail.name = 'HotelDeVilleDetail';
  group.add(detail);
  const projette = new Set(['pierre', 'clair', 'b-pierre', 'b-clair', 'ardoise', 'd-clair', 'd-b-clair', 'd-statue', 'plomb', 'cuivre']);
  chantier.lots.forEach((lot, nom) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lot.p), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(lot.n), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(lot.uv), 2));
    const fin = nom.startsWith('d-');
    const mesh = new THREE.Mesh(geo, mats[fin ? nom.slice(2) : nom]);
    mesh.name = `HotelDeVille-${nom}`;
    mesh.castShadow = projette.has(nom);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    (fin ? detail : group).add(mesh);
  });
  scene?.add(group);

  function update(_dt = 0, nightFactor = 0, camPos = null) {
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    if (camPos) detail.visible = Math.hypot(camPos.x - CENTRE.x, camPos.z - CENTRE.z, camPos.y) < PORTEE_DETAIL;
    const vitres = THREE.MathUtils.smoothstep(nf, 0.3, 0.75); // les lampes s'allument au crépuscule
    // Façades de l'Hôtel de Ville éclairées par les projecteurs, BHV plus discret
    mats.pierre.emissiveIntensity = nf * 0.13;
    mats.clair.emissiveIntensity = nf * 0.17;
    mats.statue.emissiveIntensity = nf * 0.2;
    mats.sombre.emissiveIntensity = nf * 0.12;
    mats.plomb.emissiveIntensity = nf * 0.09;
    mats.cuivre.emissiveIntensity = nf * 0.2;
    mats.globe.emissiveIntensity = vitres * 1.1;
    mats['b-pierre'].emissiveIntensity = nf * 0.07;
    mats['b-clair'].emissiveIntensity = nf * 0.1;
    mats.or.emissiveIntensity = 0.05 + nf * 0.4;
    mats['verre-allume'].emissiveIntensity = vitres * 0.4;
    mats.verriere.emissiveIntensity = vitres * 0.3;
    mats.vitrine.emissiveIntensity = vitres * 0.38;
    mats.cadran.emissiveIntensity = vitres * 0.75;
    mats.enseigne.emissiveIntensity = vitres * 0.8;
  }

  return { group, update };
}
