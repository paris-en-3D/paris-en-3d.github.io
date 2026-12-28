import * as THREE from 'three';
import { Lots, fusion, sol, hasard, toile, mouchetis, texturePierre, textureEcailles } from './jardin.js';

/**
 * ============================================================================
 * REPÈRES DES BOIS DE BOULOGNE ET DE VINCENNES
 * Château de Vincennes, Grand Rocher du zoo, temple du lac Daumesnil, pagode,
 * Grande Cascade, moulin et tour de Longchamp, kiosque de l'Empereur, Bagatelle,
 * Parc des Princes, Jean-Bouin et Roland-Garros.
 * Contours et positions : OpenStreetMap (data/bois-reperes.json, produit par
 * scripts/carte-ville/15b_reperes_bois.py). Élévations d'après l'aspect connu.
 * ============================================================================
 */

const PORTEE = { eco: 2400, balanced: 4600, ultra: 7000 };
const paires = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; };
const centre = (r) => r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);
const vers = (r, k) => { const c = centre(r); return r.map(([x, z]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k]); };

/** Mur suivant un contour (orienté), de y0 à y1, éventuellement évasé ou resserré. */
function mur(c, nom, r, y0, y1, k = 1, tuile = 3.2) {
  const h = vers(r, k);
  let u = 0;
  r.forEach((p, i) => {
    const j = (i + 1) % r.length;
    const q = r[j];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    c.poly(nom, [[q[0], y0, q[1]], [p[0], y0, p[1]], [h[i][0], y1, h[i][1]], [h[j][0], y1, h[j][1]]],
      [[(u + l) / tuile, y0 / tuile], [u / tuile, y0 / tuile], [u / tuile, y1 / tuile], [(u + l) / tuile, y1 / tuile]]);
    u += l;
  });
}

function plat(c, nom, r, y) {
  const v = r.map(([x, z]) => new THREE.Vector2(x, z));
  for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(v, [])) {
    const s = (v[b].x - v[a].x) * (v[d].y - v[a].y) - (v[b].y - v[a].y) * (v[d].x - v[a].x);
    c.poly(nom, (s > 0 ? [a, d, b] : [a, b, d]).map((i) => [v[i].x, y, v[i].y]), (s > 0 ? [a, d, b] : [a, b, d]).map((i) => [v[i].x / 4, v[i].y / 4]));
  }
}

/** Rectangle : centre, angle du grand côté, demi-dimensions. */
function cadre(plat4) {
  const r = paires(plat4);
  const [x, z] = centre(r);
  let [a, b] = [[r[1][0] - r[0][0], r[1][1] - r[0][1]], [r[2][0] - r[1][0], r[2][1] - r[1][1]]];
  if (Math.hypot(...a) < Math.hypot(...b)) [a, b] = [b, a];
  return { x, z, a: -Math.atan2(a[1], a[0]), u: Math.hypot(...a) / 2, v: Math.hypot(...b) / 2 };
}

/** Toit à quatre pentes sur un rectangle. */
function comble(c, nom, { x, z, a, u, v }, y, h, croupe = 0.8, d = 0.4) {
  const [co, si] = [Math.cos(a), Math.sin(a)];
  const P = (p, q, t) => [x + p * co + q * si, t, z - p * si + q * co];
  const [U, V, f] = [u + d, v + d, Math.max(0, u - v * croupe)];
  const uv = (l, k) => [[0, 0], [l / 4, 0], [l / 4 - k, 2], [k, 2]];
  c.poly(nom, [P(-U, V, y), P(U, V, y), P(f, 0, y + h), P(-f, 0, y + h)], uv(2 * U, 1));
  c.poly(nom, [P(U, -V, y), P(-U, -V, y), P(-f, 0, y + h), P(f, 0, y + h)], uv(2 * U, 1));
  c.poly(nom, [P(U, V, y), P(U, -V, y), P(f, 0, y + h)], [[0, 0], [V / 2, 0], [V / 4, 2]]);
  c.poly(nom, [P(-U, -V, y), P(-U, V, y), P(-f, 0, y + h)], [[0, 0], [V / 2, 0], [V / 4, 2]]);
}

/** Fenêtres régulières sur les murs d'un contour. */
function baies(c, r, etages, pas, l, h, nom = 'vitre') {
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.floor((d - 1.5) / pas);
    const a = -Math.atan2(q[1] - p[1], q[0] - p[0]);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      for (const y of etages) c.boite(nom, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, a, -l / 2, l / 2, y, y + h, -0.12, 0.1);
    }
  });
}

function creneaux(c, r, y, pas = 2.2) {
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length];
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const a = -Math.atan2(q[1] - p[1], q[0] - p[0]);
    for (let k = 0; k < Math.floor(d / pas); k++) c.boite('pierre', p[0] + ((q[0] - p[0]) * (k + 0.5) * pas) / d, p[1] + ((q[1] - p[1]) * (k + 0.5) * pas) / d, a, -0.62, 0.62, y, y + 1.1, -0.3, 0.3);
  });
}

/* ------------------------------------------------------ Bois de Vincennes */

function chateau(c, d) {
  const y = sol(6652, 2295);
  for (const b of d.chateau) {
    const r = paires(b.p);
    const q = cadre(b.r);
    mur(c, 'pierre', r, y - 0.5, y + b.h);
    mur(c, 'pierre', vers(r, 1.012), y + b.h - 0.7, y + b.h);
    if (b.f === 'comble') {
      if (r.length <= 10 && q.v < 13) comble(c, 'ardoise', q, y + b.h, b.t);
      else { mur(c, 'ardoise', r, y + b.h, y + b.h + b.t * 0.62, 0.86); plat(c, 'ardoise', vers(r, 0.86), y + b.h + b.t * 0.62); }
      baies(c, r, b.h > 15 ? [y + 1.4, y + 7.4, y + 13.2] : [y + 1.4, y + 6.2], 4.4, 1.5, b.h > 15 ? 3.6 : 2.7);
    } else {
      plat(c, 'pierre', r, y + b.h);
      if (b.f === 'tour') {
        creneaux(c, r, y + b.h);
        baies(c, r, b.h > 25 ? [y + 8, y + 15, y + 22, y + 28] : [y + 6], 7, 0.9, 2.2);
      }
    }
  }
  for (const m of d.murs) {
    const p = paires(m.p);
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.5) continue;
      const g = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      c.boite('pierre', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, g, -l / 2 - 0.6, l / 2 + 0.6, y - 0.5, y + m.h, -1.1, 1.1, 3.2);
      for (let k = 1.2; k < l - 1; k += 2.4) c.boite('pierre', a[0] + ((b[0] - a[0]) * k) / l, a[1] + ((b[1] - a[1]) * k) / l, g, -0.65, 0.65, y + m.h, y + m.h + 1.1, 0.5, 1.1);
    }
  }
  // Donjon : 52 m, quatre tourelles d'angle, étages soulignés, chemin de ronde en encorbellement
  const r = paires(d.donjon);
  mur(c, 'pierre', r, y - 0.5, y + 43);
  for (const h of [9, 17.5, 26, 34.5]) mur(c, 'marbre', vers(r, 1.015), y + h, y + h + 0.45);
  mur(c, 'pierre', r, y + 41.4, y + 43, 1.07);
  mur(c, 'pierre', vers(r, 1.07), y + 43, y + 46.4);
  plat(c, 'pierre', vers(r, 1.07), y + 45.2);
  creneaux(c, vers(r, 1.07), y + 46.4, 2);
  mur(c, 'pierre', vers(r, 0.86), y + 45.2, y + 50.5);
  plat(c, 'pierre', vers(r, 0.86), y + 50.5);
  creneaux(c, vers(r, 0.86), y + 50.5, 2);
  const [cx, cz] = centre(r);
  c.tour('ardoise', cx, cz, [[3, y + 50.5], [0, y + 54.5]], 8);
  baies(c, r, [y + 11.5, y + 20, y + 28.5, y + 37], 5.2, 1.1, 3.4);
  // Sainte-Chapelle : nef flamboyante, rose, contreforts à pinacles
  const s = cadre(d.chapelle);
  const [co, si] = [Math.cos(s.a), Math.sin(s.a)];
  const P = (u, v, h) => [s.x + u * co + v * si, y + h, s.z - u * si + v * co];
  const N = { ...s, u: s.u - 5, v: 6.4, x: s.x - co * 4.4, z: s.z + si * 4.4 };
  c.boite('marbre', N.x, N.z, s.a, -N.u, N.u, y, y + 20, -6.4, 6.4, 3.2);
  comble(c, 'ardoise', N, y + 20, 13, 0.02, 0.2);
  const est = P(s.u - 9.4, 0, 0);
  c.tour('marbre', est[0], est[2], [[6.4, y], [6.4, y + 20], [6.7, y + 20.2]], 10);
  c.tour('ardoise', est[0], est[2], [[6.6, y + 20], [0, y + 33]], 10);
  for (let k = 0; k < 6; k++) {
    const u = -s.u + 1.2 + (k * (2 * s.u - 12)) / 5;
    for (const v of [-7.2, 7.2]) {
      const q = P(u, v, 0);
      c.boite('marbre', q[0], q[2], s.a, -0.6, 0.6, y, y + 21, -1, 1);
      c.tour('marbre', q[0], q[2], [[0.75, y + 21], [0, y + 26.5]], 4, { phase: Math.PI / 4 + s.a });
      if (k < 5) {
        const w = P(u + (2 * s.u - 12) / 10, Math.sign(v) * 6.45, 0);
        c.boite('vitrail', w[0], w[2], s.a, -1.7, 1.7, y + 4.5, y + 17.5, -0.12, 0.12);
        for (const m of [-0.6, 0.6]) c.boite('marbre', w[0], w[2], s.a, m - 0.09, m + 0.09, y + 4.5, y + 17.5, -0.2, 0.2);
        c.boite('marbre', w[0], w[2], s.a, -1.7, 1.7, y + 13.6, y + 13.85, -0.2, 0.2);
      }
    }
  }
  const f = P(-s.u + 0.55, 0, 0);
  c.boite('marbre', f[0], f[2], s.a, -0.6, 0.6, y, y + 21, -7.6, 7.6);
  const g = [P(-s.u, -7.2, 21), P(-s.u, 7.2, 21), P(-s.u, 0, 35)];
  const gu = [[0, 0], [4.5, 0], [2.25, 4.4]];
  c.poly('marbre', g, gu);
  c.poly('marbre', [...g].reverse(), [...gu].reverse());
  // Remplages : rayons de la rose et meneaux des verrières
  for (let k = 0; k < 6; k++) {
    const [u, v] = [Math.sin((k / 6) * Math.PI), Math.cos((k / 6) * Math.PI)];
    const w = (d, t) => P(-s.u - 0.14, u * d + v * t, 14.5 + v * d - u * t);
    const q = [w(-4.4, -0.13), w(4.4, -0.13), w(4.4, 0.13), w(-4.4, 0.13)];
    c.poly('marbre', q); c.poly('marbre', [...q].reverse());
  }
  for (let k = 0; k < 20; k++) {
    const [a, b] = [k, k + 1].map((i) => (i / 20) * Math.PI * 2);
    c.poly('vitrail', [P(-s.u - 0.08, 0, 14.5), P(-s.u - 0.08, Math.sin(a) * 4.4, 14.5 + Math.cos(a) * 4.4), P(-s.u - 0.08, Math.sin(b) * 4.4, 14.5 + Math.cos(b) * 4.4)]);
    c.poly('vitrail', [P(-s.u - 0.08, 0, 14.5), P(-s.u - 0.08, Math.sin(b) * 4.4, 14.5 + Math.cos(b) * 4.4), P(-s.u - 0.08, Math.sin(a) * 4.4, 14.5 + Math.cos(a) * 4.4)]);
  }
}

/** Points régulièrement espacés le long d'un contour. */
function regulier(r, n) {
  const l = r.map((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
  const total = l.reduce((a, b) => a + b, 0);
  const o = [];
  for (let k = 0, i = 0, fait = 0; k < n; k++) {
    const d = (k / n) * total;
    while (fait + l[i] < d) fait += l[i++];
    const [p, q, t] = [r[i], r[(i + 1) % r.length], (d - fait) / l[i]];
    o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  return o;
}

/** Grand Rocher du parc zoologique : 65 m de béton imitant la pierre. */
function rocher(c, [x0, z0]) {
  const y = sol(x0, z0);
  const PIC = [[0, 0, 65, 17], [-13, 9, 47, 15], [15, -7, 41, 15], [6, 17, 33, 16], [-18, -11, 28, 15], [22, 12, 21, 14], [-28, 5, 15, 13], [3, -23, 23, 14]];
  const R = 46;
  const n = 26;
  const H = (i, j) => {
    const [u, v] = [(i / n - 0.5) * 2 * R, (j / n - 0.5) * 2 * R];
    let h = -1;
    for (const [px, pz, ph, pr] of PIC) {
      const d = Math.hypot(u - px, v - pz) / pr;
      h = Math.max(h, ph * (d < 0.28 ? 1 - d * 0.35 : Math.max(0, 0.9 - (d - 0.28) * 0.78)));
    }
    const strates = Math.floor(h / 5.2) * 5.2;
    h = h * 0.55 + strates * 0.45 + (hasard(i * 7.3 + j * 3.1) - 0.5) * Math.min(5, h * 0.3);
    return [x0 + u + (hasard(i + j * 9.7) - 0.5) * 2.2, y + (h < 1.2 ? -1 : h), z0 + v + (hasard(i * 5.1 + j) - 0.5) * 2.2];
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const [a, b, d, e] = [H(i, j), H(i + 1, j), H(i + 1, j + 1), H(i, j + 1)];
      const t = (q) => [(q[0] + q[1]) / 9, (q[2] + q[1]) / 9];
      if (Math.max(a[1], d[1], e[1]) > y) c.poly('roche', [a, e, d], [t(a), t(e), t(d)]);
      if (Math.max(a[1], b[1], d[1]) > y) c.poly('roche', [a, d, b], [t(a), t(d), t(b)]);
    }
  }
}

function rochers(c, x, z, r, h, graine = 1, nom = 'roche') {
  const y = sol(x, z);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4;
    const d = r * Math.sqrt(i / 11);
    const k = (1 - (d / r) * 0.65) * h;
    const q = 1.6 + hasard(i + graine) * r * 0.28;
    c.tour(nom, x + Math.sin(a) * d, z + Math.cos(a) * d, [[q, y - 0.6], [q * 0.95, y + k * 0.5], [q * 0.6, y + k * 0.86], [0, y + k]], 6, { phase: i, cannele: 0.12 });
  }
}

/** Temple romantique de Gabriel Davioud, au-dessus de la grotte de l'île de Reuilly. */
function temple(c, x, z) {
  const y = sol(x, z);
  rochers(c, x, z, 9, 5.5, 3);
  const b = y + 6;
  c.tour('marbre', x, z, [[4.6, b - 1.2], [4.6, b], [0, b]], 24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.tour('marbre', x + Math.sin(a) * 3.6, z + Math.cos(a) * 3.6, [[0.42, b], [0.32, b + 0.3], [0.27, b + 4.7], [0.46, b + 5.1]], 10);
  }
  c.tour('marbre', x, z, [[3.2, b + 5.1], [4.3, b + 5.1], [4.3, b + 6], [4.6, b + 6.2]], 24);
  c.tour('ardoise', x, z, [[4.5, b + 6.2], [3.9, b + 7.6], [2.6, b + 8.9], [0, b + 9.7]], 20);
  c.tour('or', x, z, [[0.2, b + 9.6], [0.3, b + 10.2], [0, b + 10.9]], 8);
}

/** Pagode de Vincennes : ancien pavillon du Cameroun de l'Exposition coloniale de 1931. */
function pagode(c, plan) {
  const r = paires(plan);
  const [x, z] = centre(r);
  const y = sol(x, z);
  mur(c, 'creme', r, y, y + 6.5);
  baies(c, r, [y + 1.2], 3.6, 1.6, 3.4);
  c.tour('chaume', x, z, [[16.2, y + 6], [13.2, y + 11.5], [8.6, y + 18.5], [4, y + 24.5], [0, y + 28]], 24, { tuile: 5 });
  c.tour('or', x, z, [[0.5, y + 27.6], [0.25, y + 29], [0, y + 31]], 8);
  c.boite('rouge', x, z, 0, -3.2, 3.2, y, y + 7.6, 12, 17.4);
  comble(c, 'chaume', { x, z: z + 14.7, a: 0, u: 3.6, v: 2.9 }, y + 7.6, 2.6);
}

/* ------------------------------------------------------ Bois de Boulogne */

function cascade(c) {
  const [x, z] = [-7618, 26];
  const y = sol(x, z);
  for (let i = -3; i <= 3; i++) if (i) rochers(c, x + i * 6.6, z + 2 + Math.abs(i) * 0.8, 6.4, 13.5 - Math.abs(i) * 2.2, i + 9);
  rochers(c, x, z + 6, 7, 12, 4);
  // Nappe d'eau de 10 m de large et de 14 m de haut, écume au pied
  for (const [u, l] of [[-1.7, 3], [1.9, 2.6], [0.2, 1.8]]) c.boite('d-ecume', x + u, z - 3.2 - Math.abs(u) * 0.2, 0, -l / 2, l / 2, y + 0.2, y + 11.6, -0.15, 0.15);
  c.tour('d-ecume', x, z - 5, [[5.2, y + 0.2], [3.6, y + 1.1], [0, y + 1.5]], 14);
}

function moulin(c, x, z, h, ailes) {
  const y = sol(x, z);
  c.tour('pierre', x, z, [[3.9, y], [3.5, y + h * 0.45], [3.1, y + h * 0.74], [3.4, y + h * 0.76]], 18);
  c.tour('ardoise', x, z, [[3.6, y + h * 0.76], [2, y + h * 0.9], [0, y + h]], 18);
  for (let k = 0; k < 4; k++) c.boite('vitre', x, z, (k * Math.PI) / 2, -0.5, 0.5, y + 4 + (k % 2) * 4, y + 5.6 + (k % 2) * 4, 3.05, 3.55);
  if (!ailes) return;
  const [cy, d] = [y + h * 0.78, 4.3];
  c.boite('bois', x, z, 0, -0.18, 0.18, cy - 0.18, cy + 0.18, 2, d);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    const [u, v] = [Math.sin(a), Math.cos(a)];
    const p = (l, t) => [x + u * l + v * t, cy + v * l - u * t, z + d];
    const q = [p(0.6, -0.12), p(9, -0.12), p(9, 0.12), p(0.6, 0.12)];
    c.poly('bois', q); c.poly('bois', [...q].reverse());
    for (let i = 0; i < 9; i++) { const w = [p(2 + i * 0.78, 0.1), p(2.12 + i * 0.78, 0.1), p(2.12 + i * 0.78, 1.7), p(2 + i * 0.78, 1.7)]; c.poly('bois', w); c.poly('bois', [...w].reverse()); }
  }
}

function kiosque(c, x, z) {
  const y = sol(x, z) + 0.3;
  rochers(c, x, z, 5, 1.6, 6);
  c.tour('pierre', x, z, [[2.7, y], [2.7, y + 1.3], [0, y + 1.3]], 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; c.tour('rouge', x + Math.sin(a) * 2.2, z + Math.cos(a) * 2.2, [[0.13, y + 1.3], [0.11, y + 4.6]], 6); }
  c.tour('ardoise', x, z, [[3.4, y + 4.4], [2.2, y + 5.6], [1.5, y + 6.9], [0.7, y + 8.6], [0, y + 9.4]], 8);
  c.tour('or', x, z, [[0.16, y + 9.2], [0.26, y + 9.8], [0, y + 10.6]], 6);
}

function manoir(c, plan, h, t, dome) {
  const q = cadre(plan);
  const y = sol(q.x, q.z);
  const [co, si] = [Math.cos(q.a), Math.sin(q.a)];
  const r = [[-q.u, -q.v], [q.u, -q.v], [q.u, q.v], [-q.u, q.v]].map(([u, v]) => [q.x + u * co + v * si, q.z - u * si + v * co]);
  mur(c, 'creme', r, y - 0.3, y + h);
  mur(c, 'marbre', vers(r, 1.03), y + h - 0.6, y + h);
  baies(c, r, h > 9 ? [y + 1, y + 5.6] : [y + 1], 3.1, 1.3, 2.9);
  if (!dome) { comble(c, 'ardoise', q, y + h, t); return; }
  comble(c, 'ardoise', q, y + h, t * 0.5, 1.2);
  c.tour('creme', q.x, q.z, [[q.v * 0.62, y], [q.v * 0.62, y + h + 1.6]], 16);
  c.tour('ardoise', q.x, q.z, [[q.v * 0.66, y + h + 1.6], [q.v * 0.6, y + h + 3.6], [q.v * 0.36, y + h + 5.6], [0, y + h + 6.6]], 16);
}

/** Stades : façade, tribunes en gradins, toiture, terrain. */
function stade(c, s) {
  const r = s.f === 'parc' || s.f === 'vague' ? regulier(paires(s.p), 50) : paires(s.p);
  const q = cadre(s.r);
  const y = sol(q.x, q.z);
  const { h } = s;
  const court = s.f === 'court' || s.f === 'serre';
  const facade = { parc: 'beton', vague: 'resille', court: 'beton', serre: 'verriere' }[s.f];
  mur(c, facade, r, y - 0.3, y + h * (s.f === 'parc' ? 0.86 : 0.8), s.f === 'parc' ? 1.02 : 1.03);
  const haut = vers(r, s.f === 'parc' ? 1.02 : 1.03);
  const [bas, k] = [1.6, court ? 0.44 : 0.62];
  // Gradins vus de l'intérieur
  const pas = 6;
  for (let i = 0; i < pas; i++) {
    const [f0, f1] = [i / pas, (i + 1) / pas];
    const [e0, e1] = [f0, f1].map((f) => k + (0.98 - k) * f);
    const [y0, y1] = [f0, f1].map((f) => y + bas + (h * 0.78 - bas) * f ** 1.25);
    const [a, b] = [vers(r, e0), vers(r, e1)];
    r.forEach((_, j) => {
      const n = (j + 1) % r.length;
      const l = Math.hypot(a[n][0] - a[j][0], a[n][1] - a[j][1]) / 5;
      c.poly({ parc: i % 2 ? 'siegeRouge' : 'siegeBleu', vague: 'siegeRose', court: 'siegeVert', serre: 'siegeVert' }[s.f], [[a[j][0], y0, a[j][1]], [a[n][0], y0, a[n][1]], [b[n][0], y1, b[n][1]], [b[j][0], y1, b[j][1]]], [[0, 0], [l, 0], [l, 1], [0, 1]]);
    });
  }
  plat(c, court ? 'terre' : 'gazon', vers(r, k), y + 0.45);
  if (!court) {
    // Auvent au-dessus des tribunes, ouvert sur le terrain
    const [e, i] = [haut, vers(r, 0.7)];
    r.forEach((_, j) => {
      const n = (j + 1) % r.length;
      const w = s.f === 'vague' ? (t) => Math.sin((t / 50) * Math.PI * 8) * 3 : () => 0;
      const f = [[e[n][0], y + h * 0.86 + w(n), e[n][1]], [e[j][0], y + h * 0.86 + w(j), e[j][1]], [i[j][0], y + h, i[j][1]], [i[n][0], y + h, i[n][1]]];
      c.poly('toiture', f); c.poly('toiture', [...f].reverse());
      if (s.f === 'parc') { // les « lames de rasoir » de Roger Taillibert
        const [ax, az] = [e[j][0] - q.x, e[j][1] - q.z];
        const L = Math.hypot(ax, az);
        c.boite('beton', e[j][0], e[j][1], -Math.atan2(az, ax), -L * 0.2, 2.2, y + h * 0.84, y + h * 1.03, -0.4, 0.4);
      }
    });
  } else {
    const [co, si] = [Math.cos(q.a), Math.sin(q.a)];
    const ligne = (u0, u1, v0, v1) => c.boite('blanc', q.x, q.z, q.a, u0, u1, y + 0.45, y + 0.5, v0, v1);
    for (const v of [-5.5, 5.5, -4.1, 4.1]) ligne(-11.9, 11.9, v - 0.06, v + 0.06);
    for (const u of [-11.9, 11.9]) ligne(u - 0.06, u + 0.06, -5.5, 5.5);
    for (const u of [-6.4, 6.4]) ligne(u - 0.05, u + 0.05, -4.1, 4.1);
    ligne(-6.4, 6.4, -0.05, 0.05);
    c.boite('noir', q.x, q.z, q.a, -0.04, 0.04, y + 0.5, y + 1.45, -6.4, 6.4);
    if (h > 25) { // toit mobile replié du court Philippe-Chatrier : onze ailes
      for (let i = 0; i < 11; i++) { const u = -q.u * 0.98 + i * 2.4; c.boite('toiture', q.x + u * co, q.z - u * si, q.a, -1, 1, y + h * 0.77, y + h * 0.86 + i * 0.18, -q.v * 0.98, q.v * 0.98); }
    }
  }
}

/* -------------------------------------------------------------- Assemblage */

export function buildBoisReperes(scene, { version = '', qualite = () => 'balanced' } = {}) {
  const std = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const pierre = texturePierre();
  const grain = mouchetis(5200, 3, 'rgba(255,255,255,0.35)', 'rgba(70,55,40,0.28)');
  const sieges = toile(128, 64, (g) => { g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 128, 64); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,0.32)'; g.fillRect(0, i * 10.7, 128, 3); } for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(i * 32, 0, 1.5, 64); } });
  const chaud = { emissive: 0xffb566, emissiveIntensity: 0 };
  const mats = {
    pierre: std(0xdccdab, 0.88, { map: pierre, ...chaud, emissiveMap: pierre }),
    marbre: std(0xe6dcc4, 0.8, { map: pierre, ...chaud, emissiveMap: pierre }),
    ardoise: std(0x59626f, 0.6, { map: textureEcailles() }),
    creme: std(0xeadfc6, 0.82, chaud),
    chaume: std(0x7b5b3e, 0.95, { map: textureEcailles() }),
    roche: std(0xb7aa92, 0.97, { map: grain, ...chaud, emissiveMap: grain }),
    vitre: std(0x2e3842, 0.3, { emissive: 0xffc781, emissiveIntensity: 0 }),
    vitrail: std(0x35507c, 0.35, { emissive: 0xc98a5c, emissiveIntensity: 0 }),
    or: std(0xd9a84c, 0.36, { metalness: 0.6 }),
    rouge: std(0x9c2f22, 0.6),
    bois: std(0x6e4a33, 0.85),
    noir: std(0x16191b, 0.9),
    blanc: std(0xf3f0e8, 0.7),
    ecume: std(0xf2f8fb, 0.3, { transparent: true, opacity: 0.72, depthWrite: false, emissive: 0xbfd6de, emissiveIntensity: 0.12 }),
    beton: std(0xc9c4ba, 0.88, { map: grain, ...chaud, emissiveMap: grain }),
    resille: std(0xb9c3c9, 0.4, { metalness: 0.35, map: textureEcailles() }),
    verriere: std(0xa9c8c2, 0.2, { metalness: 0.2, map: textureEcailles() }),
    toiture: std(0xd5d9da, 0.55, { metalness: 0.15 }),
    gazon: std(0x4f8a3c, 0.92, { emissive: 0x2f5a24, emissiveIntensity: 0 }),
    terre: std(0xb9603a, 0.95, { emissive: 0x6a321a, emissiveIntensity: 0 }),
    siegeRouge: std(0xa52a30, 0.8, { map: sieges }),
    siegeBleu: std(0x24386e, 0.8, { map: sieges }),
    siegeRose: std(0xc65a7e, 0.8, { map: sieges }),
    siegeVert: std(0x2f6b4c, 0.8, { map: sieges }),
  };
  const group = new THREE.Group();
  group.name = 'BoisReperes';
  // Porte-matériaux invisible : lumière de nuit et météo s'y installent dès le départ
  const porteur = new THREE.Mesh(new THREE.BufferGeometry(), Object.values(mats));
  porteur.visible = false;
  group.add(porteur);
  scene.add(group);

  const secteurs = [];
  const poser = (x, z, r, dessin) => {
    const c = new Lots();
    dessin(c);
    const g = new THREE.Group();
    g.add(...fusion(c, mats));
    g.traverse((m) => { m.matrixAutoUpdate = false; });
    group.add(g);
    secteurs.push({ x, z, r, g });
  };
  const pret = fetch(`./data/bois-reperes.json${version}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    poser(6652, 2295, 240, (c) => chateau(c, d));
    poser(5457, 3294, 60, (c) => rocher(c, [5457, 3294]));
    poser(5160, 3800, 130, (c) => { temple(c, 5170, 3712); pagode(c, d.pagode); });
    poser(-7850, -60, 300, (c) => {
      cascade(c);
      moulin(c, -8029, -44, 19, true);
      moulin(c, -7902, -151, 21, false);
      manoir(c, d.longchamp, 9.5, 5);
    });
    poser(-7150, -900, 80, (c) => { manoir(c, d.bagatelle, 9.2, 4, true); manoir(c, d.trianon, 7, 4); });
    poser(-6295, 354, 12, (c) => kiosque(c, -6295, 354));
    for (const s of d.stades) { const q = cadre(s.r); poser(q.x, q.z, q.u, (c) => stade(c, s)); }
  }).catch((e) => console.warn('Repères des bois indisponibles :', e.message));

  let horloge = 1;
  return {
    group,
    pret,
    update(dt, nightFactor, cam) {
      const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
      const l = THREE.MathUtils.smoothstep(nf, 0.3, 0.75);
      mats.pierre.emissiveIntensity = l * 0.1;
      mats.marbre.emissiveIntensity = l * 0.2;
      mats.creme.emissiveIntensity = l * 0.16;
      mats.roche.emissiveIntensity = l * 0.1;
      mats.beton.emissiveIntensity = l * 0.12;
      mats.vitre.emissiveIntensity = l * 0.5;
      mats.vitrail.emissiveIntensity = l * 0.9;
      mats.gazon.emissiveIntensity = l * 0.5;
      mats.terre.emissiveIntensity = l * 0.5;
      mats.ecume.emissiveIntensity = 0.12 + l * 0.25;
      horloge += dt;
      if (!cam || horloge < 0.3) return;
      horloge = 0;
      const portee = PORTEE[qualite()] ?? PORTEE.balanced;
      for (const s of secteurs) s.g.visible = Math.hypot(s.x - cam.x, s.z - cam.z) - s.r < portee;
    },
  };
}
