import * as THREE from 'three';
import {
  sol, hasard, toile, mouchetis, texturePierre, textureEcailles, textureGrille, textureGrillage, textureFeuilles,
  Lots, nappe, fusion, houppier, TEINTES, silhouettes,
} from './jardin.js';
import {
  SOL, PELOUSES, EAU, JEUX, RIVES, GRILLES, CLOTURES, PORTAILS, ARBRES, MASSIFS, BANCS, COLONNADE, STATUES, FONTAINES,
} from './parc-monceau-plan.js';

/**
 * ============================================================================
 * PARC MONCEAU (Carmontelle, 1778 ; Alphand et Davioud, 1861)
 * - Allées, pelouses, bassin, clôtures, bancs et arbres à leur vraie place
 *   (parc-monceau-plan.js : OpenStreetMap et Ville de Paris).
 * - Rotonde de Ledoux, colonnade de la Naumachie, pyramide, pont, arcade de
 *   l'ancien Hôtel de Ville, manège et grilles modélisés d'après photos ;
 *   statues, jeux et massifs simplifiés.
 * Tout est fusionné par matériau. De loin, le mobilier disparaît et les
 * houppiers s'allègent.
 * ============================================================================
 */

const CENTRE = { x: -2640, z: -1776 };
const ROTONDE = { x: -2627.3, z: -1874.5 };
const PYRAMIDE = [[-2532.5, -1756.9], [-2528.1, -1759], [-2526, -1754.5], [-2530.4, -1752.4]];
const PONT = { x: -2555.3, z: -1814.3, dx: -0.2816, dz: -0.9595 };
const ARCADE = { x: -2469.9, z: -1831.5, angle: 0.041 };
const MANEGE = { x: -2584.7, z: -1834.1 };
const KIOSQUE = { x: -2600, z: -1828.4 };
const LAC = { x: -2505, z: -1858 };
const PORTEE_MOBILIER = 420;

/** Vantail de Davioud : volutes noires et or, couronnement cintré. */
const textureVantail = () => toile(256, 512, (g) => {
  const volute = (x, y, r, sens, coul) => {
    g.strokeStyle = coul;
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 3.4;
      const q = r * (1 - i / 48);
      g.lineTo(x + Math.cos(a) * q * sens, y + Math.sin(a) * q);
    }
    g.stroke();
  };
  g.lineWidth = 8;
  g.strokeStyle = '#17191b';
  for (let i = 0; i <= 8; i++) {
    g.beginPath();
    g.moveTo(8 + i * 30, 512);
    g.lineTo(8 + i * 30, 150);
    g.stroke();
  }
  g.fillStyle = '#17191b';
  for (const y of [146, 226, 360, 420, 498]) g.fillRect(0, y, 256, 11);
  g.lineWidth = 7;
  for (let k = 0; k < 4; k++) {
    volute(34 + k * 63, 192, 26, k % 2 ? 1 : -1, k % 2 ? '#c79a43' : '#17191b');
    volute(34 + k * 63, 394, 22, k % 2 ? -1 : 1, '#c79a43');
    volute(34 + k * 63, 462, 26, k % 2 ? 1 : -1, '#17191b');
  }
  // Couronnement
  g.lineWidth = 10;
  g.strokeStyle = '#17191b';
  g.beginPath();
  g.ellipse(128, 150, 122, 92, 0, Math.PI, 0);
  g.stroke();
  volute(80, 110, 34, -1, '#17191b');
  volute(176, 110, 34, 1, '#17191b');
  volute(128, 84, 24, 1, '#c79a43');
  g.fillStyle = '#c79a43';
  g.beginPath();
  g.moveTo(128, 4);
  g.lineTo(146, 48);
  g.lineTo(110, 48);
  g.fill();
}, false);

/* -------------------------------------------------------------- Fabriques */

/** Colonne sur dé : base, fût cannelé, chapiteau évasé. */
function colonne(c, x, z, y, h, r, angle, { de = 0, corinthien = true, seg = 16 } = {}) {
  if (de) c.boite('marbre', x, z, angle, -r * 1.7, r * 1.7, y - 0.3, y + de, -r * 1.7, r * 1.7);
  const b = y + de;
  const t = b + h;
  const cha = corinthien ? r * 2.5 : r * 0.9;
  c.tour('marbre', x, z, [[r * 1.45, b], [r * 1.45, b + r * 0.3], [r * 1.2, b + r * 0.5], [r * 1.3, b + r * 0.7], [r, b + r * 0.9]], 12);
  c.tour('marbre', x, z, [[r, b + r * 0.9], [r * 0.98, b + h * 0.4], [r * 0.84, t - cha]], seg, { cannele: 0.12 });
  if (corinthien) c.tour('marbre', x, z, [[r * 0.95, t - cha], [r * 0.9, t - cha + r * 0.2], [r * 1.12, t - cha * 0.6], [r * 1.02, t - cha * 0.55], [r * 1.5, t - r * 0.4]], 8);
  else c.tour('marbre', x, z, [[r * 0.84, t - cha], [r * 1.35, t - r * 0.35]], 12);
  c.boite('marbre', x, z, angle, -r * 1.45, r * 1.45, t - r * 0.38, t, -r * 1.45, r * 1.45);
}

function rotonde(c) {
  const { x, z } = ROTONDE;
  const y = sol(x, z) + 0.1;
  const p = Math.PI / 16;
  c.tour('pierre', x, z, [[9.2, y], [9.2, y + 0.2], [8.6, y + 0.2], [8.6, y + 0.42], [8, y + 0.42], [8, y + 0.64], [0, y + 0.64]], 40);
  const b = y + 0.64;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + p;
    colonne(c, x + Math.sin(a) * 6.75, z + Math.cos(a) * 6.75, b, 7.4, 0.58, a, { corinthien: false });
  }
  // Cylindre central, ses quatre baies cintrées et ses niches
  c.tour('pierre', x, z, [[4.6, b], [4.6, b + 7.4]], 40);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.29;
    baie(c, x, z, a, 4.6, b + (i % 2 ? 1.2 : 0), i % 2 ? 1.1 : 1.9, i % 2 ? 2.6 : 4.6);
  }
  const e = b + 7.4;
  c.tour('marbre', x, z, [[4.6, e], [7.45, e]].reverse(), 48); // plafond du portique
  c.tour('pierre', x, z, [[7.45, e], [7.45, e + 0.75], [7.6, e + 0.8], [7.6, e + 1.5], [7.95, e + 1.7], [8.4, e + 1.95], [8.4, e + 2.2], [7.5, e + 2.35], [7.5, e + 3], [7.2, e + 3], [7.2, e + 2.5], [5.1, e + 2.5]], 48);
  for (let i = 0; i < 48; i++) { // denticules
    const a = (i / 48) * Math.PI * 2;
    c.boite('d-marbre', x + Math.sin(a) * 7.85, z + Math.cos(a) * 7.85, a, -0.16, 0.16, e + 1.5, e + 1.8, -0.2, 0.2);
  }
  // Tambour, coupole d'ardoise, lanternon de fer
  const t = e + 2.5;
  c.tour('pierre', x, z, [[5.05, t], [5.05, t + 2.3], [5.35, t + 2.45], [5.6, t + 2.7], [5.6, t + 2.9], [5.2, t + 3]], 48);
  for (let i = 0; i < 8; i++) baie(c, x, z, (i / 8) * Math.PI * 2 + 0.2, 5.05, t + 0.75, 1.25, 1.15);
  const d = t + 3;
  const coupole = [];
  for (let i = 0; i <= 10; i++) coupole.push([5.2 * Math.cos((i / 10) * Math.PI * 0.48), d + Math.sin((i / 10) * Math.PI * 0.48) * 4.9]);
  c.tour('ardoise', x, z, coupole, 40, { tuile: 1.6 });
  c.tour('fer', x, z, [[0.75, d + 4.75], [0.6, d + 5.2], [0.2, d + 5.8], [0.5, d + 6.1], [0.12, d + 6.6], [0.06, d + 9.4], [0, d + 9.6]], 8);
  for (const a of [0, Math.PI / 2]) c.boite('d-fer', x, z, a, -0.8, 0.8, d + 8, d + 8.08, -0.04, 0.04);
}

/** Baie cintrée plaquée sur un cylindre. */
function baie(c, x, z, a, r, y, w, h) {
  const [s, k] = [Math.sin(a), Math.cos(a)];
  const P = (u, v, o) => [x + s * (r + o) + k * u, v, z + k * (r + o) - s * u];
  const q = w / 2;
  const cintre = (R, o) => Array.from({ length: 9 }, (_, i) => P(Math.cos((i / 8) * Math.PI) * R, y + h - q + Math.sin((i / 8) * Math.PI) * R, o));
  c.poly('marbre', [P(-q - 0.25, y, 0.06), P(q + 0.25, y, 0.06), ...cintre(q + 0.25, 0.06)]);
  c.poly('vitre', [P(-q, y, 0.1), P(q, y, 0.1), ...cintre(q, 0.1)]);
}

function naumachie(c) {
  const N = COLONNADE.length;
  const dehors = COLONNADE.map(([x, z], i) => {
    const a = COLONNADE[Math.max(0, i - 1)];
    const b = COLONNADE[Math.min(N - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    if (n[0] * (x - LAC.x) + n[1] * (z - LAC.z) < 0) n = [-n[0], -n[1]];
    return n;
  });
  const y = sol(LAC.x, LAC.z) + 0.25;
  const H = 5.1;
  COLONNADE.forEach(([x, z], i) => {
    const a = Math.atan2(dehors[i][0], dehors[i][1]);
    colonne(c, x, z, y, H - 0.7 - (i === N - 3 ? 1.6 : 0), 0.27, a, { de: 0.7 });
  });
  // Entablement continu, interrompu près de l'extrémité ruinée
  const profil = [[-0.36, 0], [-0.36, 0.42], [-0.42, 0.46], [-0.42, 0.78], [-0.62, 0.95], [-0.62, 1.08], [0.62, 1.08], [0.62, 0.95], [0.42, 0.78], [0.42, 0.46], [0.36, 0.42], [0.36, 0]];
  for (let i = 0; i < N - 1; i++) {
    if (i >= N - 4 && i < N - 2) continue;
    const bout = (k, sens) => {
      const [x, z] = COLONNADE[k];
      const t = [COLONNADE[i + 1][0] - COLONNADE[i][0], COLONNADE[i + 1][1] - COLONNADE[i][1]];
      const l = Math.hypot(...t);
      const libre = k === 0 || k === N - 1 || k === N - 4 || k === N - 2;
      return profil.map(([o, h]) => [x + dehors[k][0] * o + (libre ? (t[0] / l) * 0.5 * sens : 0), y + H + h, z + dehors[k][1] * o + (libre ? (t[1] / l) * 0.5 * sens : 0)]);
    };
    const [A, B] = [bout(i, -1), bout(i + 1, 1)];
    for (let k = 0; k < profil.length; k++) {
      const m = (k + 1) % profil.length;
      const l = i * 1.1;
      c.poly('marbre', [B[k], A[k], A[m], B[m]], [[l + 1.1, k / 6], [l, k / 6], [l, (k + 1) / 6], [l + 1.1, (k + 1) / 6]]);
      c.poly('marbre', [A[k], B[k], B[m], A[m]]);
    }
    for (const [E, r] of [[A, false], [B, true]]) for (let k = 1; k < 5; k++) {
      const q = [E[k], E[k + 1], E[11 - k - 1], E[11 - k]];
      c.poly('marbre', r ? q : [...q].reverse());
      c.poly('marbre', r ? [...q].reverse() : q);
    }
  }
  // L'île au saule
  c.tour('rocher', -2510.1, -1855.6, [[2.9, y - 0.4], [2.7, y + 0.1], [2.2, y + 0.3]], 11);
  c.tour('vert', -2510.1, -1855.6, [[2.3, y + 0.28], [1.4, y + 0.55], [0, y + 0.62]], 11);
  // Fûts isolés, les pieds dans l'eau
  for (const [x, z, h] of [[-2504.5, -1851.6, 2.6], [-2502.4, -1850.8, 1.2], [-2518.9, -1866, 3.4]]) {
    c.tour('marbre', x, z, [[0.42, y - 0.4], [0.42, y + 0.15], [0.3, y + 0.3], [0.27, y + h], [0, y + h - 0.06]], 16, { cannele: 0.1 });
  }
}

function pyramide(c) {
  const y = sol(-2529, -1755.7) + 0.1;
  const m = [PYRAMIDE.reduce((s, p) => s + p[0], 0) / 4, PYRAMIDE.reduce((s, p) => s + p[1], 0) / 4];
  const H = 7.2;
  const N = 24; // assises de pierre en léger retrait
  const pt = (i, h) => {
    const k = 1 + 0.12 - (h / H) * 1.08;
    return [m[0] + (PYRAMIDE[i][0] - m[0]) * k, m[1] + (PYRAMIDE[i][1] - m[1]) * k];
  };
  for (let a = 0; a < N; a++) {
    const [h0, h1] = [(a / N) * H, ((a + 1) / N) * H];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const [A, B, C, D] = [pt(j, h0), pt(i, h0), pt(i, h1), pt(j, h1)];
      const l = Math.hypot(A[0] - B[0], A[1] - B[1]);
      const quad = [[A[0], y + h0, A[1]], [B[0], y + h0, B[1]], [B[0], y + h1, B[1]], [A[0], y + h1, A[1]]];
      const uv = [[0, h0 / 2.4], [l / 3.4, h0 / 2.4], [l / 3.4, h1 / 2.4], [0, h1 / 2.4]];
      c.poly('rustique', quad, uv);
      const marche = [[B[0], y + h1, B[1]], [A[0], y + h1, A[1]], [D[0], y + h1, D[1]], [C[0], y + h1, C[1]]];
      c.poly('rustique', marche.reverse());
    }
  }
  c.tour('rustique', m[0], m[1], [[0.32, y + H - 0.1], [0.24, y + H + 0.4], [0, y + H + 0.5]], 4);
  // Porte à linteau, tournée vers l'allée
  const [p, q] = [PYRAMIDE[3], PYRAMIDE[2]];
  const a = -Math.atan2(q[1] - p[1], q[0] - p[0]);
  const cx = (p[0] + q[0]) / 2;
  const cz = (p[1] + q[1]) / 2;
  c.boite('noir', cx, cz, a, -0.5, 0.5, y, y + 2, -1.5, 0.36);
  for (const s of [-1, 1]) c.boite('rustique', cx, cz, a, s * 0.72 - 0.22, s * 0.72 + 0.22, y, y + 2, -1.4, 0.55);
  c.boite('rustique', cx, cz, a, -1.2, 1.2, y + 2, y + 2.4, -1.6, 0.7);
}

function pont(c) {
  const { x, z, dx, dz } = PONT;
  const y = sol(x, z);
  const a = -Math.atan2(dz, dx);
  const W = 2.1;
  const L = 8.5;
  const R = 2.35;
  const dessus = (u) => 0.2 + 2.75 * Math.cos((Math.min(1, Math.abs(u) / L) * Math.PI) / 2) ** 1.4;
  const P = (u, h, v) => [x + u * Math.cos(a) + v * Math.sin(a), y + h, z - u * Math.sin(a) + v * Math.cos(a)];
  const dessous = (u) => (Math.abs(u) < R ? Math.sqrt(R * R - u * u) * 0.95 : -0.3);
  const us = [];
  for (let i = -20; i <= 20; i++) us.push((i / 20) * L);
  us.push(-R, R, -R - 0.001, R + 0.001);
  us.sort((p, q) => p - q);
  for (let i = 0; i < us.length - 1; i++) {
    const [u, v] = [us[i], us[i + 1]];
    const [hu, hv, bu, bv] = [dessus(u), dessus(v), dessous(u), dessous(v)];
    c.poly('sable', [P(u, hu, W), P(v, hv, W), P(v, hv, -W), P(u, hu, -W)], [[u / 5, 0], [v / 5, 0], [v / 5, 0.8], [u / 5, 0.8]]);
    for (const s of [1, -1]) {
      const f = (nom, h0, h1, k0, k1, o) => {
        const q = [P(u, h0, s * o), P(v, h1, s * o), P(v, k1, s * o), P(u, k0, s * o)];
        const t = [[u / 2, h0 / 2], [v / 2, h1 / 2], [v / 2, k1 / 2], [u / 2, k0 / 2]];
        c.poly(nom, s > 0 ? q : q.reverse(), s > 0 ? t : t.reverse());
      };
      f('brique', bu, bv, hu - 0.3, hv - 0.3, W);
      f('marbre', hu - 0.35, hv - 0.35, hu + 0.08, hv + 0.08, W + 0.12);
      if (Math.abs(u) <= R && Math.abs(v) <= R) f('marbre', bu, bv, Math.min(hu - 0.3, bu + 0.42), Math.min(hv - 0.3, bv + 0.42), W + 0.07);
      // Main courante et appui de la balustrade
      f('marbre', hu + 0.8, hv + 0.8, hu + 1, hv + 1, W + 0.1);
      f('marbre', hv + 1, hu + 1, hv + 0.8, hu + 0.8, W - 0.2);
      const haut = [P(u, hu + 1, s > 0 ? W - 0.2 : -W - 0.1), P(u, hu + 1, s > 0 ? W + 0.1 : -W + 0.2), P(v, hv + 1, s > 0 ? W + 0.1 : -W + 0.2), P(v, hv + 1, s > 0 ? W - 0.2 : -W - 0.1)];
      c.poly('marbre', haut);
    }
    if (Math.abs(u) <= R && Math.abs(v) <= R) c.poly('brique', [P(u, bu, -W), P(v, bv, -W), P(v, bv, W), P(u, bu, W)]);
  }
  for (const s of [1, -1]) {
    for (let u = -L + 0.3; u < L; u += 0.42) {
      const [bx, by, bz] = P(u, dessus(u) + 0.05, s * (W - 0.05));
      c.tour('d-marbre', bx, bz, [[0.07, by], [0.13, by + 0.22], [0.06, by + 0.5], [0.1, by + 0.78]], 6);
    }
    for (const u of [-L, -R - 0.9, R + 0.9, L]) {
      const [bx, by, bz] = P(u, dessus(u) - 0.1, s * (W - 0.05));
      c.boite('marbre', bx, bz, a, -0.3, 0.3, by, by + 1.25, -0.24, 0.24);
    }
    c.boite('marbre', x, z, a, -0.32, 0.32, y + 1.95, y + 2.95, s > 0 ? W : -W - 0.28, s > 0 ? W + 0.28 : -W); // clef sculptée
  }
}

function arcade(c) {
  const { x, z, angle: a } = ARCADE;
  const y = sol(x, z) + 0.1;
  const P = (u, h, v) => [x + u * Math.cos(a) + v * Math.sin(a), h + y, z - u * Math.sin(a) + v * Math.cos(a)];
  for (const s of [-1, 1]) {
    c.boite('pierre', x, z, a, s * 2.05 - 0.65, s * 2.05 + 0.65, y - 0.1, y + 3.3, -0.5, 0.5);
    c.boite('marbre', x, z, a, s * 2.05 - 0.8, s * 2.05 + 0.8, y - 0.1, y + 0.7, -0.65, 0.65);
    c.boite('marbre', x, z, a, s * 2.05 - 0.72, s * 2.05 + 0.72, y + 3.1, y + 3.35, -0.58, 0.58);
    for (const v of [-0.62, 0.62]) {
      const q = P(s * 2.05, 0, v);
      colonne(c, q[0], q[2], y + 0.7, 4.3, 0.17, a, { seg: 10 });
    }
  }
  const N = 10;
  for (let i = 0; i < N; i++) {
    const [t, w] = [(i / N) * Math.PI, ((i + 1) / N) * Math.PI];
    const e = (g, r) => [Math.cos(g) * r, 3.3 + Math.sin(g) * r];
    const [A, B] = [e(t, 1.4), e(w, 1.4)];
    for (const v of [0.5, -0.5]) {
      const q = [P(A[0], A[1], v), P(A[0], 5, v), P(B[0], 5, v), P(B[0], B[1], v)];
      c.poly('pierre', v > 0 ? q : q.reverse(), [[A[0] / 2.4, 0], [A[0] / 2.4, 1], [B[0] / 2.4, 1], [B[0] / 2.4, 0]]);
    }
    c.poly('marbre', [P(A[0], A[1], -0.5), P(A[0], A[1], 0.5), P(B[0], B[1], 0.5), P(B[0], B[1], -0.5)]);
  }
  for (const s of [-1, 1]) c.boite('pierre', x, z, a, s * 2.05 - 0.65, s * 2.05 + 0.65, y + 3.3, y + 5, -0.5, 0.5);
  c.boite('marbre', x, z, a, -2.95, 2.95, y + 5, y + 5.5, -0.8, 0.8);
  c.boite('marbre', x, z, a, -3.1, 3.1, y + 5.5, y + 5.75, -0.95, 0.95);
  c.boite('pierre', x, z, a, -1, 1, y + 5.75, y + 6.6, -0.35, 0.35);
}

function kiosque(c) {
  const { x, z } = KIOSQUE;
  const y = sol(x, z) + 0.12;
  c.tour('vert', x, z, [[2.7, y], [2.7, y + 1.1]], 6);
  c.tour('vitre', x, z, [[2.6, y + 1.1], [2.6, y + 2.5]], 6);
  c.tour('vert', x, z, [[2.75, y + 2.5], [2.75, y + 2.9]], 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.boite('vert', x + Math.sin(a) * 2.65, z + Math.cos(a) * 2.65, a, -0.1, 0.1, y, y + 2.9, -0.1, 0.1);
  }
  c.tour('ardoise', x, z, [[3.5, y + 2.85], [3.4, y + 3], [1.4, y + 4.1], [0.2, y + 5.2]], 6);
  c.tour('or', x, z, [[0.16, y + 5.1], [0.2, y + 5.4], [0, y + 5.9]], 6);
}

function jeux(c) {
  // Agrès simples : toboggans, bac à sable, portique
  const cabane = (x, z, a) => {
    const y = sol(x, z) + 0.2;
    for (const [u, v] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) {
      const [px, pz] = [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
      c.boite('d-bois', px, pz, a, -0.08, 0.08, y, y + 2.9, -0.08, 0.08);
    }
    c.boite('d-bois', x, z, a, -0.9, 0.9, y + 1.35, y + 1.5, -0.9, 0.9);
    c.tour('d-rouge', x, z, [[1.5, y + 2.8], [0, y + 4]], 4, { phase: a + Math.PI / 4 });
    const P = (u, h, v) => [x + u * Math.cos(a) + v * Math.sin(a), y + h, z - u * Math.sin(a) + v * Math.cos(a)];
    const q = [P(0.9, 1.5, 0.4), P(3.6, 0.2, 0.4), P(3.6, 0.2, -0.4), P(0.9, 1.5, -0.4)];
    c.poly('d-jaune', q);
    c.poly('d-jaune', [...q].reverse());
  };
  cabane(-2836, -1766, 0.6);
  cabane(-2829, -1748, 2.2);
  cabane(-2778, -1812, 1.1);
  cabane(-2758, -1822, 3);
}

function portails(c) {
  for (const [nom, p, q] of PORTAILS) {
    const grand = !nom.startsWith('rotonde') && nom !== 'rembrandt';
    let [ax, az, bx, bz] = [...p, ...q];
    const l0 = Math.hypot(bx - ax, bz - az);
    const [tx, tz] = [(bx - ax) / l0, (bz - az) / l0];
    const e = grand ? 4 : 0; // les passages piétons débordent de part et d'autre
    [ax, az, bx, bz] = [ax - tx * e, az - tz * e, bx + tx * e, bz + tz * e];
    const L = Math.hypot(bx - ax, bz - az);
    const y = sol((ax + bx) / 2, (az + bz) / 2) + 0.1;
    const a = -Math.atan2(tz, tx);
    const H = grand ? 6.4 : 4.6;
    // Travées : portillons latéraux et grande porte à deux vantaux
    const w = grand ? 3.2 : L * 0.27;
    const travees = [[0, w, H * 0.78], [w, L / 2, H], [L / 2, L - w, H], [L - w, L, H * 0.78]];
    for (const [u0, u1, h] of travees) {
      const A = [ax + tx * u0, az + tz * u0];
      const B = [ax + tx * u1, az + tz * u1];
      c.poly('vantail', [[A[0], y, A[1]], [B[0], y, B[1]], [B[0], y + h, B[1]], [A[0], y + h, A[1]]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
    for (const u of [0, w, L - w, L]) {
      const [x, z] = [ax + tx * u, az + tz * u];
      const h = u === 0 || u === L ? H * 0.72 : H * 0.86;
      c.boite('marbre', x, z, a, -0.42, 0.42, y - 0.1, y + 0.7, -0.42, 0.42);
      c.boite('fer', x, z, a, -0.26, 0.26, y + 0.7, y + h - 0.5, -0.26, 0.26);
      c.boite('or', x, z, a, -0.34, 0.34, y + h - 0.5, y + h - 0.35, -0.34, 0.34);
      c.tour('or', x, z, [[0.1, y + h - 0.35], [0.1, y + h - 0.1]], 6);
      c.tour('globe', x, z, [[0.12, y + h - 0.1], [0.32, y + h + 0.15], [0.32, y + h + 0.4], [0, y + h + 0.65]], 10);
    }
  }
}

function mobilier(c) {
  for (const r of GRILLES) {
    c.bande('grille', r, 2.7, 2, 0.42);
    for (let i = 0; i < r.length - 2; i += 2) { // mur bahut
      const [x0, z0, x1, z1] = r.slice(i, i + 4);
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 0.3) continue;
      const m = Math.ceil(l / 30);
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m;
        const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
        c.boite('pierre', x, z, -Math.atan2(z1 - z0, x1 - x0), -l / m / 2, l / m / 2, sol(x, z) - 0.3, sol(x, z) + 0.46, -0.2, 0.2);
      }
    }
  }
  for (const l of CLOTURES) c.bande('d-grillage', l, 0.75, 1, 0.2);
  for (const [nom, x, z, a] of STATUES) {
    const y = sol(x, z) + 0.15;
    const debout = nom.startsWith('Le ');
    const h = debout ? 1.3 : 2.1;
    c.boite('marbre', x, z, a, -1, 1, y - 0.2, y + 0.3, -1, 1);
    c.boite('marbre', x, z, a, -0.7, 0.7, y + 0.3, y + h, -0.7, 0.7);
    c.boite('marbre', x, z, a, -0.85, 0.85, y + h, y + h + 0.18, -0.85, 0.85);
    c.statue('marbre', x, y + h + 0.18, z, debout ? 1.7 : 1.9, a);
    if (!debout) c.statue('marbre', x + Math.sin(a) * 0.95 + Math.cos(a) * 0.5, y + 0.3, z + Math.cos(a) * 0.95 - Math.sin(a) * 0.5, 1.75, a + 2);
  }
  for (const [x, z] of FONTAINES) {
    const y = sol(x, z) + 0.15;
    c.tour('d-vert', x, z, [[0.26, y], [0.16, y + 0.2], [0.13, y + 0.95], [0.22, y + 1.05], [0.05, y + 1.3], [0, y + 1.32]], 8);
  }
}

/** Margelle claire le long de l'eau. */
function rives(c) {
  for (const r of RIVES) {
    const pts = [];
    for (let i = 0; i < r.length - 2; i += 2) pts.push([r[i], r[i + 1]]);
    const n = pts.length;
    let aire = 0;
    pts.forEach(([x, z], i) => { const q = pts[(i + 1) % n]; aire += x * q[1] - q[0] * z; });
    const s = aire > 0 ? 1 : -1;
    const dehors = pts.map((p, i) => {
      const [a, b] = [pts[(i + n - 1) % n], pts[(i + 1) % n]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] + ((b[1] - a[1]) / l) * 0.45 * s, p[1] - ((b[0] - a[0]) / l) * 0.45 * s];
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const Y = (p, h) => [p[0], sol(p[0], p[1]) + h, p[1]];
      const quad = (q, h) => { const f = [Y(q[0], h[0]), Y(q[1], h[1]), Y(q[2], h[2]), Y(q[3], h[3])]; c.poly('rocher', s > 0 ? f : f.reverse()); };
      quad([dehors[j], dehors[i], pts[i], pts[j]].reverse(), [0.3, 0.3, 0.3, 0.3]);
      quad([pts[j], pts[i], pts[i], pts[j]].reverse(), [0.3, 0.3, -0.2, -0.2]);
      quad([dehors[i], dehors[j], dehors[j], dehors[i]].reverse(), [0.3, 0.3, 0.05, 0.05]);
    }
  }
}

/** Manège : plateau, sujets et toit rayé, tournant autour de son mât. */
function manege(mats) {
  const c = new Lots();
  c.tour('bois', 0, 0, [[4.5, 0.1], [4.5, 0.55], [0, 0.55]], 24);
  c.tour('or', 0, 0, [[4.56, 0.3], [4.56, 0.42]], 24);
  c.tour('creme', 0, 0, [[0.9, 0.55], [0.9, 3.6]], 12);
  for (let i = 0; i < 12; i++) {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
    const P = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r];
    const nom = i % 2 ? 'rouge' : 'creme';
    c.poly(nom, [P(a, 4.9, 3.6), P(b, 4.9, 3.6), P(b, 0.4, 5.5), P(a, 0.4, 5.5)]);
    c.poly('creme', [P(b, 4.9, 3.6), P(a, 4.9, 3.6), P(a, 0.9, 3.7), P(b, 0.9, 3.7)]);
    c.poly(i % 2 ? 'creme' : 'rouge', [P(a, 4.95, 2.95), P(b, 4.95, 2.95), P(b, 4.95, 3.75), P(a, 4.95, 3.75)]);
    c.tour('globe', Math.sin(a) * 5, Math.cos(a) * 5, [[0, 3.72], [0.12, 3.84], [0, 3.96]], 6);
    // Montures alternées sur leurs barres dorées
    const r = i % 2 ? 2.5 : 3.7;
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    c.tour('or', x, z, [[0.045, 0.55], [0.045, 3.65]], 5);
    const y = 1.05 + hasard(i) * 0.4;
    const t = a;
    const teinte = ['blanc', 'bleu', 'jaune', 'rouge'][i % 4];
    c.boite(teinte, x, z, t, -0.62, 0.55, y, y + 0.45, -0.17, 0.17);
    c.boite(teinte, x, z, t, 0.4, 0.68, y + 0.3, y + 1, -0.1, 0.1);
    c.boite(teinte, x, z, t, 0.55, 0.98, y + 0.78, y + 1, -0.09, 0.09);
    for (const u of [-0.5, 0.42]) c.boite(teinte, x, z, t, u - 0.06, u + 0.06, y - 0.45, y, -0.12, 0.12);
  }
  c.tour('or', 0, 0, [[0.45, 5.45], [0.25, 5.8], [0.35, 6], [0, 6.7]], 8);
  const g = new THREE.Group();
  g.name = 'MonceauManege';
  g.add(...fusion(c, mats));
  g.position.set(MANEGE.x, sol(MANEGE.x, MANEGE.z) + 0.1, MANEGE.z);
  return g;
}

function vegetal() {
  const group = new THREE.Group();
  group.name = 'MonceauArbres';
  const feuille = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, map: textureFeuilles(), alphaTest: 0.42, side: THREE.DoubleSide, emissive: 0x1d2a13 });
  group.userData.feuille = feuille;
  const ecorce = new THREE.MeshStandardMaterial({ color: 0x55463a, roughness: 0.94 });
  const { pres, loin } = silhouettes();
  const o = new THREE.Object3D();
  const teinte = new THREE.Color();
  const oeil = new THREE.Vector3();
  const pose = (liste, proche, eloigne, mat, matrice, ombre, seuil) => {
    const m = new THREE.InstancedMesh(proche, mat, liste.length);
    liste.forEach((a, i) => {
      matrice(a, i);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (mat === feuille) {
        const k = 0.86 + hasard(a[0] + a[1]) * 0.3;
        m.setColorAt(i, teinte.copy(TEINTES[a[a.length - 1]]).multiplyScalar(k));
      }
    });
    m.computeBoundingSphere();
    m.receiveShadow = mat !== feuille; // sinon les houppiers virent au noir
    m.castShadow = ombre;
    m.onBeforeRender = (_r, _s, camera) => {
      oeil.setFromMatrixPosition(camera.matrixWorld);
      const d = oeil.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius;
      m.castShadow = ombre && d < 170;
      m.geometry = d > seuil ? eloigne : proche; // pris en compte à l'image suivante
    };
    group.add(m);
  };
  // Huit secteurs, pour n'afficher et ne détailler que ce qui est proche
  for (let s = 0; s < 8; s++) {
    const secteur = (a) => Math.min(3, Math.max(0, Math.floor((a[0] + 2880) / 119))) === (s >> 1) && a[1] < -1776 === (s % 2 === 0);
    const arbres = ARBRES.filter(secteur);
    const tronc = new THREE.CylinderGeometry(0.6, 1, 1, 7);
    pose(arbres, tronc, tronc, ecorce, ([x, z, h, r]) => {
      const q = 0.12 + r * 0.055;
      o.position.set(x, sol(x, z) + h * 0.26, z);
      o.rotation.set(0, x, 0);
      o.scale.set(q, h * 0.56, q);
    }, false, 1e9);
    for (let f = 0; f < 5; f++) {
      const l = arbres.filter((a) => a[4] === f);
      if (!l.length) continue;
      pose(l, pres[f], loin[f], feuille, ([x, z, h, r]) => {
        const bas = f === 2 ? 0.08 : f === 3 ? 0.06 : f === 4 ? 0.7 : 0.24;
        o.position.set(x, sol(x, z) + h * (1 + bas) * 0.5, z);
        o.rotation.set(0, x * 1.7 + z, 0);
        const w = f === 2 ? r * 0.85 : f === 1 ? r * 0.8 : f === 4 ? 1.5 : r;
        o.scale.set(w, h * (1 - bas) * (f < 2 ? 0.54 : 0.5), w * 0.95);
      }, true, 90);
    }
    const buissons = MASSIFS.filter(secteur);
    pose(buissons, houppier(7 + s, 5, 1), loin[0], feuille, ([x, z, r]) => {
      o.position.set(x, sol(x, z) + 0.15 + r * 0.5, z);
      o.rotation.set(0, x, 0);
      o.scale.set(r, r * 0.85, r);
    }, false, 45);
  }
  return group;
}

function bancs(mats) {
  const c = new Lots();
  for (const v of [-0.02, 0.13, 0.28]) c.boite('vert', 0, 0, 0, -0.95, 0.95, 0.42, 0.46, v, v + 0.12);
  for (const h of [0.6, 0.76]) c.boite('vert', 0, 0, 0, -0.95, 0.95, h, h + 0.11, -0.12, -0.08);
  for (const u of [-0.75, 0.75]) {
    c.boite('vert', 0, 0, 0, u - 0.04, u + 0.04, 0, 0.42, -0.05, 0.38);
    c.boite('vert', 0, 0, 0, u - 0.04, u + 0.04, 0.4, 0.88, -0.14, -0.08);
  }
  const [mesh] = fusion(c, mats);
  const m = new THREE.InstancedMesh(mesh.geometry, mats.vert, BANCS.length);
  const o = new THREE.Object3D();
  BANCS.forEach(([x, z, a], i) => {
    o.position.set(x, sol(x, z) + 0.17, z);
    o.rotation.set(0, a, 0);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
  });
  m.name = 'MonceauBancs';
  m.computeBoundingSphere();
  m.receiveShadow = true;
  return m;
}

function canards() {
  const c = new Lots();
  c.tour('a', 0, 0, [[0.05, 0], [0.16, 0.06], [0.17, 0.14], [0, 0.24]], 8);
  c.boite('a', 0, 0, 0, -0.06, 0.06, 0.12, 0.38, 0.13, 0.24);
  c.boite('a', 0, 0, 0, -0.03, 0.03, 0.28, 0.32, 0.24, 0.33);
  c.boite('a', 0, 0, 0, -0.07, 0.07, 0.12, 0.2, -0.3, -0.1);
  const mat = new THREE.MeshStandardMaterial({ color: 0x8a7a63, roughness: 0.8 });
  const [mesh] = fusion(c, { a: mat });
  const m = new THREE.InstancedMesh(mesh.geometry, mat, 7);
  m.name = 'MonceauCanards';
  m.frustumCulled = false;
  return m;
}

/* -------------------------------------------------------------- Assemblage */

export function buildParcMonceau(scene) {
  const pierre = texturePierre();
  const std = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const ajoure = (map) => std(0xffffff, 0.6, { map, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, metalness: 0.15 });
  const mats = {
    pierre: std(0xd8c9a8, 0.86, { map: pierre, emissive: 0xffb566, emissiveMap: pierre, emissiveIntensity: 0 }),
    marbre: std(0xd8ccb0, 0.8, { emissive: 0xffb566, emissiveIntensity: 0 }),
    rustique: std(0xa9a392, 0.95, { map: pierre }),
    rocher: std(0x9b9484, 0.95),
    brique: std(0xa65f45, 0.9, { map: pierre }),
    ardoise: std(0x5a6270, 0.6, { map: textureEcailles() }),
    fer: std(0x1d2022, 0.55, { metalness: 0.4 }),
    noir: std(0x15201a, 0.9),
    or: std(0xd9a84c, 0.36, { metalness: 0.6, emissive: 0xffa835, emissiveIntensity: 0.04 }),
    globe: std(0xefe9d8, 0.4, { emissive: 0xffcf8a, emissiveIntensity: 0 }),
    vitre: std(0x3b4650, 0.3, { metalness: 0.1, emissive: 0xffc781, emissiveIntensity: 0 }),
    vert: std(0x2c5a3e, 0.7),
    bois: std(0x6e4a33, 0.8),
    rouge: std(0xa93230, 0.75),
    creme: std(0xeadfc4, 0.75),
    jaune: std(0xd9b04a, 0.7),
    bleu: std(0x2f7f96, 0.7),
    blanc: std(0xf0ece2, 0.7),
    sable: std(0xcdbb98, 0.95, { map: mouchetis(5200, 2.4, 'rgba(255,255,255,0.4)', 'rgba(90,70,45,0.16)') }),
    grille: ajoure(textureGrille()),
    grillage: ajoure(textureGrillage()),
    vantail: ajoure(textureVantail()),
  };
  const herbe = std(0x5f7d47, 0.95, { map: mouchetis(12000, 1.8, 'rgba(214,232,150,0.34)', 'rgba(30,60,20,0.24)') });
  const aire = std(0xc9a183, 0.95, { map: mats.sable.map });
  const eau = std(0x4a6752, 0.28, { metalness: 0.15 });
  // Le parc passe devant les chaussées que le plan de voirie y fait entrer
  [eau, mats.sable, aire, herbe].forEach((m, i) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -3 - i, polygonOffsetUnits: -6 - i * 2 }));

  const group = new THREE.Group();
  group.name = 'ParcMonceau';
  for (const [plan, dy, tuile, mat] of [[EAU, 0.1, 6, eau], [SOL, 0.15, 6, mats.sable], [JEUX, 0.2, 5, aire], [PELOUSES, 0.23, 5, herbe]]) {
    const m = new THREE.Mesh(nappe(plan, dy, tuile), mat);
    m.receiveShadow = true;
    group.add(m);
  }

  const c = new Lots();
  rives(c);
  rotonde(c);
  naumachie(c);
  pyramide(c);
  pont(c);
  arcade(c);
  kiosque(c);
  jeux(c);
  portails(c);
  mobilier(c);
  const detail = new THREE.Group();
  detail.name = 'MonceauDetail';
  group.add(...fusion(c, mats, (n) => !n.startsWith('d-')));
  detail.add(...fusion(c, mats, (n) => n.startsWith('d-')), bancs(mats));
  const tournant = manege(mats);
  const volee = canards();
  detail.add(volee);
  const plantes = vegetal();
  group.add(plantes, tournant, detail);
  group.traverse((o) => {
    if (o !== tournant && o !== detail) o.updateMatrix();
    if (o.isMesh) o.matrixAutoUpdate = false;
  });
  scene?.add(group);

  const o = new THREE.Object3D();
  const surface = sol(LAC.x, LAC.z) + 0.12;
  let t = 0;
  function update(dt = 0, nightFactor = 0, cam = null) {
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    const lampes = THREE.MathUtils.smoothstep(nf, 0.3, 0.75);
    plantes.userData.feuille.emissiveIntensity = 1 - nf * 0.92;
    mats.pierre.emissiveIntensity = nf * 0.06;
    mats.marbre.emissiveIntensity = nf * 0.05;
    mats.globe.emissiveIntensity = lampes;
    mats.vitre.emissiveIntensity = lampes * 0.4;
    const d = cam ? Math.hypot(cam.x - CENTRE.x, cam.y, cam.z - CENTRE.z) - 200 : 0;
    group.visible = !cam || cam.y > 40 || d < 3500; // au sol et loin, la ville le cache
    detail.visible = d < PORTEE_MOBILIER;
    if (!detail.visible) return;
    t += dt;
    tournant.rotation.y = t * 0.35;
    for (let i = 0; i < volee.count; i++) {
      const a = t * 0.045 * (1 + (i % 3) * 0.12) + i * 0.33 + (i > 3 ? 3 : 0);
      const [ra, rb] = [10 + (i % 3) * 1.1, 4.6 + (i % 2) * 0.9];
      const [u, v] = [Math.cos(a) * ra, Math.sin(a) * rb];
      o.position.set(-2507.5 + u * 0.87 + v * 0.5, surface + Math.sin(t * 2 + i) * 0.01, -1857 - u * 0.5 + v * 0.87);
      const [vx, vz] = [-Math.sin(a) * ra * 0.87 + Math.cos(a) * rb * 0.5, Math.sin(a) * ra * 0.5 + Math.cos(a) * rb * 0.87];
      o.rotation.y = Math.atan2(vx, vz);
      o.scale.setScalar(1.25);
      o.updateMatrix();
      volee.setMatrixAt(i, o.matrix);
    }
    volee.instanceMatrix.needsUpdate = true;
  }
  update(0, 0, null);
  return { group, update };
}
