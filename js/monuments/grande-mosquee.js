import * as THREE from 'three';
import { hasard, toile, textureFeuilles, Lots, fusion, silhouettes, TEINTES, sol } from './jardin.js';
import {
  SITE, MASSES, GALERIES, JARDIN, PATIO, COURS, SOL, MASSIFS_JARDIN, MASSIFS, EAU, MURS, ARBRES, FENETRES, SALLE, MINARET,
} from './grande-mosquee-plan.js';

/**
 * GRANDE MOSQUÉE DE PARIS (Fournez, Mantout et Heubès, 1922 – 1926)
 * Plan, hauteur du minaret, bassins et arbres : OpenStreetMap. Minaret, portail et jardin d'après photos ;
 * patio de la salle de prière, hammam et façades arrière interprétés.
 */

const CENTRE = { x: 740, z: 2370 };
const Y0 = 3.55; // niveau du jardin et des patios, en terrasse au-dessus de la rue
const PORTEE_DETAIL = 420;
const PORTEE_ARBRES = 240;

/* ---------------------------------------------------------------- Textures */

const etoile = (g, x, y, r, n, creux, couleur) => {
  g.fillStyle = couleur;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n;
    const q = i % 2 ? r * creux : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};

/** Pierre de taille claire, à joints fins. */
const texturePierre = () => toile(256, 256, (g) => {
  for (let i = 0; i < 24; i++) {
    const [r, k] = [Math.floor(i / 3), i % 3];
    const v = 232 + Math.floor(hasard(i * 3.1) * 20);
    g.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    const x = (k + (r % 2) * 0.5) * 85.33;
    for (const d of [0, -256]) g.fillRect(x + d, r * 32, 85.33, 32);
    g.fillStyle = 'rgba(110,100,82,0.4)';
    for (const d of [0, -256]) g.fillRect(x + d, r * 32, 1.5, 32);
    g.fillRect(0, r * 32, 256, 1.5);
  }
});

/** Frise de zellige du minaret : grandes rosaces à seize branches. */
const textureRosaces = () => toile(512, 256, (g) => {
  g.fillStyle = '#d9cfae';
  g.fillRect(0, 0, 512, 256);
  const teintes = ['#2f7f6d', '#b9803a', '#2b4f86', '#7d3b2c'];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 32; x++) etoile(g, x * 16 + 8, y * 16 + 8, 8, 4, 0.45, teintes[(x + y * 3) % 4]);
  }
  for (const [cx, cy, k] of [[128, 128, 0], [384, 128, 1], [0, 0, 2], [256, 0, 3], [512, 0, 2], [0, 256, 2], [256, 256, 3], [512, 256, 2]]) {
    const r = k < 2 ? 112 : 58;
    etoile(g, cx, cy, r, 16, 0.86, '#efe6cb');
    etoile(g, cx, cy, r * 0.9, 16, 0.6, teintes[k % 4]);
    etoile(g, cx, cy, r * 0.64, 16, 0.62, '#e6d6a4');
    etoile(g, cx, cy, r * 0.5, 16, 0.5, teintes[(k + 1) % 4]);
    etoile(g, cx, cy, r * 0.26, 8, 0.6, '#f4eed9');
    etoile(g, cx, cy, r * 0.13, 8, 0.7, '#2f7f6d');
  }
});

/** Soubassement et bordures : petites étoiles à huit branches. */
const textureZellige = (fond, teintes) => toile(128, 128, (g) => {
  g.fillStyle = fond;
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 5; x++) {
      etoile(g, x * 32, y * 32, 17, 8, 0.62, teintes[(x + y) % 2]);
      etoile(g, x * 32, y * 32, 7, 8, 0.6, fond);
      etoile(g, x * 32 + 16, y * 32 + 16, 7, 4, 0.5, teintes[2]);
    }
  }
});

/** Réseau de losanges sculptés (sebka) des grands panneaux du minaret et du portail. */
const textureSebka = () => toile(256, 256, (g) => {
  g.fillStyle = '#a59e8f';
  g.fillRect(0, 0, 256, 256);
  const trace = (dx, dy, ep, couleur) => {
    g.strokeStyle = couleur;
    g.lineWidth = ep;
    for (let y = -1; y < 5; y++) {
      for (let x = -1; x < 5; x++) {
        const [cx, cy] = [x * 64 + (y % 2 ? 32 : 0) + dx, y * 64 + dy];
        g.beginPath();
        g.moveTo(cx, cy);
        g.bezierCurveTo(cx + 6, cy + 20, cx + 30, cy + 16, cx + 32, cy + 38);
        g.quadraticCurveTo(cx + 32, cy + 54, cx + 32, cy + 64);
        g.moveTo(cx, cy);
        g.bezierCurveTo(cx - 6, cy + 20, cx - 30, cy + 16, cx - 32, cy + 38);
        g.quadraticCurveTo(cx - 32, cy + 54, cx - 32, cy + 64);
        g.stroke();
      }
    }
  };
  trace(3, 4, 13, '#7a7466');
  trace(0, 0, 13, '#efeade');
  trace(0, 0, 3, '#c9c2b2');
});

/** Tuiles canal vernissées, vues le long de la pente. */
const textureTuiles = () => toile(128, 128, (g) => {
  for (let x = 0; x < 128; x++) {
    const v = 0.5 + 0.5 * Math.abs(Math.sin(((x + 0.5) / 32) * Math.PI));
    g.fillStyle = `rgb(${Math.round(225 * v)},${Math.round(235 * v)},${Math.round(230 * v)})`;
    g.fillRect(x, 0, 1, 128);
  }
  g.fillStyle = 'rgba(0,20,10,0.35)';
  for (let y = 0; y < 4; y++) g.fillRect(0, y * 32, 128, 4);
});

/** Petits carreaux émaillés du sol du jardin. */
const textureCarreaux = (r, v, b, ecart, pas) => toile(256, 256, (g) => {
  g.fillStyle = `rgb(${r * 0.72},${v * 0.78},${b * 0.78})`;
  g.fillRect(0, 0, 256, 256);
  const n = 256 / pas;
  for (let i = 0; i < n * n; i++) {
    const d = (hasard(i * 1.7) - 0.5) * ecart;
    g.fillStyle = `rgb(${r + d},${v + d},${b + d})`;
    g.fillRect((i % n) * pas + 0.5, Math.floor(i / n) * pas + 0.5, pas - 1, pas - 1);
  }
});

const textureBois = () => toile(128, 128, (g) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      g.strokeStyle = 'rgba(30,12,0,0.6)';
      g.lineWidth = 3;
      g.strokeRect(x * 32 + 3, y * 32 + 3, 26, 26);
      etoile(g, x * 32 + 16, y * 32 + 16, 9, 8, 0.6, 'rgba(60,28,8,0.65)');
    }
  }
});

/* -------------------------------------------------------------- Géométrie */

const points = (o) => Array.from({ length: o.length / 2 }, (_, i) => [o[i * 2], o[i * 2 + 1]]);

/** Arêtes d'un contour avec leur normale (sens 1 : vers l'extérieur), et contour décalé de d. */
function contour(o, sens = 1) {
  const p = points(o);
  const n = p.length;
  let aire = 0;
  p.forEach(([x, z], i) => { const [a, b] = p[(i + 1) % n]; aire += x * b - a * z; });
  const s = Math.sign(aire) * sens;
  const aretes = p.map(([x, z], i) => {
    const [a, b] = p[(i + 1) % n];
    const L = Math.hypot(a - x, b - z) || 1e-6;
    const [nx, nz] = [(s * (b - z)) / L, (-s * (a - x)) / L];
    const gauche = (a - x) * nz - (b - z) * nx > 0 ? [x, z] : [a, b];
    return { x: gauche[0], z: gauche[1], nx, nz, L, a: Math.atan2(nx, nz), i, direct: gauche[0] === x && gauche[1] === z };
  });
  const decale = (d) => p.map(([x, z], i) => {
    const [e, f] = [aretes[(i + n - 1) % n], aretes[i]];
    const k = d / Math.max(0.45, 1 + e.nx * f.nx + e.nz * f.nz);
    return [x + (e.nx + f.nx) * k, z + (e.nz + f.nz) * k];
  });
  return { p, aretes, decale };
}

/** Point d'une façade : u vers la droite vu de face, d vers l'observateur. */
const surFace = (f) => (u, y, d = 0) => [f.x + f.nz * u + f.nx * d, y, f.z - f.nx * u + f.nz * d];

function panneau(c, nom, f, u0, u1, y0, y1, d, uv = null) {
  const P = surFace(f);
  const [w, h] = uv || [u1 - u0, y1 - y0];
  c.poly(nom, [P(u0, y0, d), P(u1, y0, d), P(u1, y1, d), P(u0, y1, d)], [[0, 0], [w, 0], [w, h], [0, h]]);
}

function dalle(c, nom, o, trous, y, tuile = 1, dessous = false) {
  const v = (q) => points(q).map(([x, z]) => new THREE.Vector2(x, z));
  const [ext, ints] = [v(o), trous.map(v)];
  if (THREE.ShapeUtils.area(ext) < 0) ext.reverse();
  ints.forEach((h) => { if (THREE.ShapeUtils.area(h) > 0) h.reverse(); });
  const tous = [ext, ...ints].flat();
  THREE.ShapeUtils.triangulateShape(ext, ints).forEach((t) => {
    const q = t.map((i) => tous[i]);
    const direct = (q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[2].x - q[0].x) * (q[1].y - q[0].y) > 0;
    if (direct !== dessous) q.reverse();
    c.poly(nom, q.map((s) => [s.x, y, s.y]), q.map((s) => [s.x / tuile, s.y / tuile]));
  });
}

function murs(c, nom, o, y0, y1, sens = 1, tuile = 3) {
  for (const f of contour(o, sens).aretes) panneau(c, nom, f, 0, f.L, y0, y1, 0, [f.L / tuile, (y1 - y0) / tuile]);
}

/** Rang de tuiles vertes en débord et bandeau vert, le long d'un contour. */
function auvent(c, o, y, sens = 1, { saillie = 0.42, haut = 0.42, bandeau = true } = {}) {
  const k = contour(o, sens);
  const [q, m] = [k.decale(saillie), k.decale(-0.12)];
  const n = k.p.length;
  k.aretes.forEach((f) => {
    if (f.L < 0.05) return;
    const [i, j] = f.direct ? [f.i, (f.i + 1) % n] : [(f.i + 1) % n, f.i];
    const A = (p, h) => [p[0], y + h, p[1]];
    const u = f.L / 1.1;
    c.poly('tuiles', [A(q[i], 0), A(q[j], 0), A(m[j], haut), A(m[i], haut)], [[0, 0], [u, 0], [u, 0.6], [0, 0.6]]);
    c.poly('tuiles', [A(q[i], -0.12), A(q[j], -0.12), A(q[j], 0), A(q[i], 0)], [[0, 0], [u, 0], [u, 0.1], [0, 0.1]]);
    c.poly('blanc', [A(k.p[i], -0.12), A(k.p[j], -0.12), A(q[j], -0.12), A(q[i], -0.12)]);
    c.poly('blanc', [A(m[j], -0.3), A(m[i], -0.3), A(m[i], haut), A(m[j], haut)]);
    if (bandeau && f.L > 0.6) c.boite('vert', f.x, f.z, f.a, 0, f.L, y - 1.05, y - 0.9, -0.02, 0.07);
  });
}

/** Ouverture en fer à cheval : du pied gauche au pied droit. */
function arc(cx, a, ys, pied, seg = 12) {
  const r = a * 1.13;
  const e = Math.sqrt(r * r - a * a);
  const p = [[cx - a, pied], [cx - a, ys]];
  const phi = Math.atan2(e, a);
  for (let k = 1; k < seg; k++) {
    const t = Math.PI + phi - (k / seg) * (Math.PI + 2 * phi);
    p.push([cx + Math.cos(t) * r, ys + e + Math.sin(t) * r]);
  }
  p.push([cx + a, ys], [cx + a, pied]);
  return p;
}

function face2d(c, nom, f, pts, d, tuile = 3) {
  const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
  const P = surFace(f);
  THREE.ShapeUtils.triangulateShape(v, []).forEach((t) => {
    const q = t.map((i) => v[i]);
    if ((q[1].x - q[0].x) * (q[2].y - q[0].y) - (q[2].x - q[0].x) * (q[1].y - q[0].y) < 0) q.reverse();
    c.poly(nom, q.map((s) => P(s.x, s.y, d)), q.map((s) => [s.x / tuile, s.y / tuile]));
  });
}

/** Mur percé d'arcades, sur piliers ou sur colonnes. */
function arcade(c, f, y0, y1, { pas, colonnes = null, ys = 2.5, cadre = 'vert' }) {
  const n = Math.max(1, Math.round(f.L / pas));
  const w = f.L / n;
  const P = surFace(f);
  if (w < 1.7) {
    c.boite('blanc', f.x, f.z, f.a, 0, f.L, y0, y1, -0.42, 0);
    return;
  }
  const pile = colonnes ? 0.62 : 0.8;
  const a = (w - pile) / 2;
  const bas = colonnes ? y0 + ys - 0.12 : y0;
  const trace = [[0, bas]];
  for (let k = 0; k < n; k++) trace.push(...arc(w * (k + 0.5), a, y0 + ys, bas));
  trace.push([f.L, bas], [f.L, y1], [0, y1]);
  const propre = trace.filter((p, i) => !i || Math.hypot(p[0] - trace[i - 1][0], p[1] - trace[i - 1][1]) > 1e-3);
  face2d(c, 'blanc', f, propre, 0);
  // Envers et intrados
  const envers = { x: f.x + f.nz * f.L - f.nx * 0.42, z: f.z - f.nx * f.L - f.nz * 0.42, nx: -f.nx, nz: -f.nz };
  face2d(c, 'blanc', envers, propre.map(([u, y]) => [f.L - u, y]).reverse(), 0);
  for (let i = 0; i < propre.length - 3; i++) {
    const [[u, y], [v, h]] = [propre[i], propre[i + 1]];
    c.poly('blanc', [P(u, y, -0.42), P(v, h, -0.42), P(v, h, 0), P(u, y, 0)]);
  }
  for (let k = 0; k < n; k++) {
    // Alfiz : filet vert et claveaux autour de chaque arc
    const m = w * (k + 0.5);
    const b = arc(m, a + 0.02, y0 + ys, y0 + ys);
    const e = arc(m, a + 0.24, y0 + ys, y0 + ys).map(([x, y]) => [THREE.MathUtils.clamp(x, m - w / 2 + 0.03, m + w / 2 - 0.03), y]);
    for (let i = 1; i < b.length - 2; i++) {
      const t = i % 2 ? 'd-stuc' : `d-${cadre}`;
      c.poly(t, [P(...b[i], 0.035), P(...b[i + 1], 0.035), P(...e[i + 1], 0.035), P(...e[i], 0.035)].reverse());
    }
  }
  // Lanterne de cuivre sous chaque travée de la galerie
  for (let k = 0; k < n; k++) {
    const [x, , z] = P(w * (k + 0.5), 0, -1.3);
    c.tour('d-lanterne', x, z, [[0, y1 - 1.95], [0.13, y1 - 1.85], [0.17, y1 - 1.55], [0.05, y1 - 1.35]], 6);
    c.tour('d-or', x, z, [[0.03, y1 - 1.36], [0.03, y1 - 0.7]], 4);
  }
  if (!colonnes) return;
  for (let k = 0; k <= n; k++) {
    const [x, , z] = P(THREE.MathUtils.clamp(k * w, 0.2, f.L - 0.2), 0, -0.21);
    c.tour(colonnes, x, z, [[0.24, y0], [0.24, y0 + 0.12], [0.16, y0 + 0.2], [0.14, y0 + ys - 0.6]], 10);
    c.tour('stuc', x, z, [[0.15, y0 + ys - 0.6], [0.2, y0 + ys - 0.52], [0.17, y0 + ys - 0.42], [0.31, y0 + ys - 0.12]], 8, { phase: Math.PI / 8 });
  }
}

/** Merlons à degrés le long d'une face. */
function merlons(c, nom, f, u0, u1, y, n, h, ep, coiffe = null) {
  const pas = (u1 - u0) / n;
  for (let k = 0; k < n; k++) {
    const m = u0 + pas * (k + 0.5);
    for (const [w, a, b] of [[0.42, 0, 0.4], [0.28, 0.4, 0.72], [0.14, 0.72, 1]]) c.boite(nom, f.x, f.z, f.a, m - pas * w, m + pas * w, y + a * h, y + b * h, -ep, 0);
    if (coiffe) c.boite(coiffe, f.x, f.z, f.a, m - pas * 0.16, m + pas * 0.16, y + h, y + h + 0.09, -ep - 0.04, 0.04);
  }
}

/** Boules dorées décroissantes sur leur tige. */
function jamour(c, x, z, y, e) {
  c.tour('or', x, z, [[0.07 * e, y], [0.05 * e, y + 3 * e], [0, y + 3.3 * e]], 6);
  for (const [h, r] of [[0.55, 0.44], [1.55, 0.33], [2.35, 0.22]]) {
    c.tour('or', x, z, Array.from({ length: 9 }, (_, i) => { const t = (i / 8 - 0.5) * Math.PI; return [Math.cos(t) * r * e, y + (h + Math.sin(t) * r) * e]; }), 12);
  }
}

function pyramide(c, o, y, h, debord = 0.35) {
  const k = contour(o);
  const q = k.decale(debord);
  const n = q.length;
  const [cx, cz] = [0, 1].map((i) => k.p.reduce((s, p) => s + p[i], 0) / n);
  k.aretes.forEach((f) => {
    const [i, j] = f.direct ? [f.i, (f.i + 1) % n] : [(f.i + 1) % n, f.i];
    const [u, l] = [f.L / 1.1, h / 1.6];
    c.poly('tuiles', [[q[i][0], y, q[i][1]], [q[j][0], y, q[j][1]], [cx, y + h, cz]], [[0, 0], [u, 0], [u / 2, l]]);
    c.poly('blanc', [[k.p[i][0], y - 0.02, k.p[i][1]], [k.p[j][0], y - 0.02, k.p[j][1]], [q[j][0], y, q[j][1]], [q[i][0], y, q[i][1]]]);
  });
  return [cx, cz];
}

/** Toit à quatre pentes sur un quadrilatère allongé. */
function croupe(c, o, y, h) {
  const p = contour(o).decale(0.4);
  const long = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) > Math.hypot(p[1][0] - p[2][0], p[1][1] - p[2][1]);
  const [a, b, d, e] = long ? p : [p[1], p[2], p[3], p[0]]; // ab et de : grands côtés
  const mi = (s, t, k = 0.5) => [s[0] + (t[0] - s[0]) * k, s[1] + (t[1] - s[1]) * k];
  const [m1, m2] = [mi(a, e), mi(b, d)];
  const L = Math.hypot(m1[0] - m2[0], m1[1] - m2[1]);
  const r = Math.hypot(a[0] - e[0], a[1] - e[1]) / 2 / L;
  const [f1, f2] = [mi(m1, m2, r), mi(m1, m2, 1 - r)];
  const [B, H] = [(q) => [q[0], y, q[1]], (q) => [q[0], y + h, q[1]]];
  const pan = (q, u) => {
    const [s, t, w] = q;
    const haut = (t[2] - s[2]) * (w[0] - s[0]) - (t[0] - s[0]) * (w[2] - s[2]) > 0;
    const uv = q.length === 4 ? [[0, 0], [u, 0], [u - 3, 2.6], [3, 2.6]] : [[0, 0], [u, 0], [u / 2, 2.6]];
    c.poly('tuiles', haut ? q : [...q].reverse(), haut ? uv : [...uv].reverse());
  };
  pan([B(a), B(b), H(f2), H(f1)], L / 1.1);
  pan([B(d), B(e), H(f1), H(f2)], L / 1.1);
  pan([B(b), B(d), H(f2)], (2 * r * L) / 1.1);
  pan([B(e), B(a), H(f1)], (2 * r * L) / 1.1);
}

const coupole = (c, x, z, y, r, seg = 20) => {
  c.tour('blanc', x, z, [[r * 1.08, y], [r * 1.08, y + r * 0.22], [r, y + r * 0.22], ...Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI * 0.5; return [Math.cos(t) * r, y + r * 0.22 + Math.sin(t) * r * 0.92]; })], seg);
  c.tour('vert', x, z, [[r * 1.1, y + r * 0.12], [r * 1.1, y + r * 0.2]], seg);
};

/** Porte de bois sous un arc, dans un encadrement de pierre et de zellige. */
function porte(c, f, u, y, a, ys) {
  const h = ys + a * 2.05;
  face2d(c, 'bois', f, arc(u, a, y + ys, y), 0.06, 1.6);
  const [b, e] = [arc(u, a, y + ys, y), arc(u, a * 1.2, y + ys, y)];
  const P = surFace(f);
  for (let i = 0; i < b.length - 1; i++) c.poly(i % 2 ? 'stuc' : 'vert', [P(...b[i], 0.1), P(...b[i + 1], 0.1), P(...e[i + 1], 0.1), P(...e[i], 0.1)].reverse());
  c.boite('fer', f.x, f.z, f.a, u - 0.03, u + 0.03, y, y + ys + a * 0.6, 0.06, 0.09);
  return h;
}

/* ------------------------------------------------------------------- Édifice */

function minaret(c) {
  const p = points(MINARET).filter(([x, z], i, t) => { // quatre vrais angles : les points alignés sont retirés
    const [a, b] = [t[(i + t.length - 1) % t.length], t[(i + 1) % t.length]];
    const s = (x - a[0]) * (b[1] - z) - (z - a[1]) * (b[0] - x);
    return Math.abs(s) / (Math.hypot(x - a[0], z - a[1]) * Math.hypot(b[0] - x, b[1] - z)) > 0.5;
  });
  const [cx, cz] = [0, 1].map((i) => p.reduce((s, q) => s + q[i], 0) / p.length);
  const a0 = 0.228;
  const y = 3.3;
  const cote = (r, k) => { // face k d'un carré de demi-côté r
    const a = a0 + (k * Math.PI) / 2;
    const [nx, nz] = [Math.sin(a), Math.cos(a)];
    return { x: cx + nx * r - nz * r, z: cz + nz * r + nx * r, nx, nz, a, L: 2 * r };
  };
  const cube = (nom, r, y0, y1) => c.boite(nom, cx, cz, a0, -r, r, y + y0, y + y1, -r, r, 3);
  const R = 2.88;
  cube('pierre', R, -1.5, 22.6);
  cube('pierre', R + 0.05, 22.4, 26.3);
  cube('vert', R + 0.2, 22.35, 22.7);
  cube('vert', R + 0.2, 25.85, 26.2);
  cube('pierre', R + 0.1, 26.2, 26.5);
  const r = 1.5;
  cube('pierre', r, 26.4, 31.2);
  cube('pierre', r + 0.1, 29.75, 29.95);
  cube('pierre', r + 0.1, 30.95, 31.25);
  cube('blanc', 1.02, 31.2, 32.5);
  for (let k = 0; k < 4; k++) {
    const f = cote(R, k);
    const m = R;
    // Grand arc polylobé, en bas
    c.boite('pierre', f.x, f.z, f.a, m - 1.62, m + 1.62, y + 5.6, y + 10.3, 0, 0.07, 3);
    panneau(c, 'ombre', f, m - 1.42, m + 1.42, y + 5.9, y + 10.05, 0.08);
    panneau(c, 'sebka', f, m - 1.36, m + 1.36, y + 6, y + 9.98, 0.1, [1.4, 2]);
    face2d(c, 'stuc', f, arc(m, 0.92, y + 7.3, y + 6), 0.13);
    face2d(c, 'pierre', f, arc(m, 0.72, y + 7.3, y + 6), 0.15);
    face2d(c, 'verre', f, arc(m, 0.3, y + 7.1, y + 6.3), 0.17);
    // Grand panneau de losanges sculptés, frangé de petits arcs
    panneau(c, 'ombre', f, m - 1.72, m + 1.72, y + 12.5, y + 21.7, 0.03);
    panneau(c, 'sebka', f, m - 1.62, m + 1.62, y + 13.6, y + 21.6, 0.08, [2, 4.5]);
    for (let i = 0; i < 5; i++) {
      const u = m - 1.62 + 0.324 * (2 * i + 1);
      c.boite('pierre', f.x, f.z, f.a, u - 0.31, u + 0.31, y + 13.1, y + 13.75, 0, 0.12);
      c.boite('pierre', f.x, f.z, f.a, u - 0.09, u + 0.09, y + 12.5, y + 13.1, 0, 0.1);
    }
    for (const h of [15.2, 18.6]) c.boite('verre', f.x, f.z, f.a, m - 0.15, m + 0.15, y + h, y + h + 0.8, 0.05, 0.12);
    // Frise de rosaces et créneaux
    panneau(c, 'rosaces', cote(R + 0.05, k), 0, 2 * R + 0.1, y + 22.7, y + 25.85, 0.03, [1, 1]);
    const g = cote(R + 0.08, k);
    merlons(c, 'pierre', g, 0, g.L, y + 26.5, 6, 0.95, 0.42);
    // Lanternon : encadrement de zellige, arc et petite baie
    const l = cote(r, k);
    panneau(c, 'zellige', l, 0.42, 2.58, y + 26.6, y + 29.55, 0.03, [2.4, 3.3]);
    c.boite('pierre', l.x, l.z, l.a, 0.72, 2.28, y + 26.6, y + 29.2, 0, 0.07);
    face2d(c, 'stuc', l, arc(r, 0.5, y + 28.05, y + 26.7), 0.1);
    face2d(c, 'pierre', l, arc(r, 0.4, y + 28.05, y + 26.7), 0.12);
    face2d(c, 'verre', l, arc(r, 0.17, y + 28, y + 27.3), 0.14);
    panneau(c, 'rosaces', l, 0, 2 * r, y + 29.95, y + 30.95, 0.03, [1.5, 1]);
    const h = cote(r + 0.08, k);
    merlons(c, 'pierre', h, 0, h.L, y + 31.25, 5, 0.6, 0.26);
    const b = cote(1.02, k);
    c.boite('verre', b.x, b.z, b.a, 0.86, 1.18, y + 31.75, y + 32.25, 0, 0.03);
  }
  const carre = (q) => [0, 1, 2, 3].flatMap((k) => { const s = cote(q, k); return [s.x, s.z]; });
  pyramide(c, carre(1.02), y + 32.5, 1.25, 0.22);
  jamour(c, cx, cz, y + 33.6, 0.85);
}

function portail(c) {
  const f = contour([702.4, 2335.1, 704.4, 2344.1, 712, 2342, 710, 2333]).aretes.find((e) => e.nx < -0.9);
  const m = f.L / 2;
  const y = 3.35;
  c.boite('pierre', f.x, f.z, f.a, 0.1, f.L - 0.1, y - 1, y + 9.6, -0.6, 0.55, 3);
  c.boite('vert', f.x, f.z, f.a, 0, f.L, y + 8.3, y + 8.55, -0.6, 0.68);
  const g = { ...f, x: f.x + f.nx * 0.55, z: f.z + f.nz * 0.55 };
  merlons(c, 'pierre', g, 0.15, f.L - 0.15, y + 9.6, 9, 0.8, 0.4);
  panneau(c, 'zellige', g, m - 3.7, m + 3.7, y + 0.1, y + 8.2, 0.02, [7, 7.6]);
  panneau(c, 'sebka', g, m - 3.35, m + 3.35, y + 0.1, y + 7.85, 0.05, [4.2, 4.8]);
  c.boite('pierre', g.x, g.z, g.a, m - 3.35, m + 3.35, y - 0.5, y + 1.5, 0, 0.09, 3);
  face2d(c, 'stuc', g, arc(m, 2.35, y + 3.6, y), 0.12);
  face2d(c, 'zellige', g, arc(m, 2.12, y + 3.6, y), 0.14, 1);
  face2d(c, 'stuc', g, arc(m, 1.86, y + 3.6, y), 0.16);
  porte(c, { ...g, x: g.x + g.nx * 0.12, z: g.z + g.nz * 0.12 }, m, y, 1.45, 3);
  panneau(c, 'rosaces', g, m - 3.2, m + 3.2, y + 7, y + 7.75, 0.08, [4, 0.5]);
}

function batiments(c) {
  const jour = contour(JARDIN, -1);
  const patio = contour(PATIO, -1);
  for (const q of MASSES) {
    const y = Y0 + q.h;
    murs(c, 'blanc', q.o, Y0 - 0.1, y);
    q.i.forEach((t) => murs(c, 'interieur', t, Y0 - 0.1, y, -1));
    if (q.t === 'croupe' && q.o.length === 8) {
      croupe(c, q.o, y, 2.9);
      auvent(c, q.o, y - 0.1, 1, { saillie: 0.45, haut: 0.1 });
    } else {
      dalle(c, 'terrasse', q.o, q.i, y - 0.25);
      auvent(c, q.o, y);
    }
  }
  for (const g of GALERIES) {
    dalle(c, 'terrasse', g.o, g.i, Y0 + 4.95);
    dalle(c, 'bois', g.o, g.i, Y0 + 4.5, 1.6, true);
    dalle(c, 'marbre', g.o, g.i, Y0 + 0.16, 2);
    contour(g.o, -1).aretes.forEach((f) => { // fond de galerie : mur éclairé et soubassement de zellige
      panneau(c, 'interieur', f, 0, f.L, Y0, Y0 + 4.5, 0.04);
      panneau(c, 'zellige-vert', f, 0, f.L, Y0, Y0 + 1.35, 0.06, [f.L * 1.1, 1.5]);
    });
  }
  // Jardin : arcades blanches, loggia à colonnes roses au fond
  jour.aretes.forEach((f) => {
    const loggia = f.nz < -0.8 && f.z > 2345 && f.L > 7;
    if (f.L < 1.7) c.boite('blanc', f.x, f.z, f.a, 0, f.L, Y0, Y0 + 5.2, -0.42, 0);
    else arcade(c, f, Y0 + 0.14, Y0 + 5.2, { pas: 3.05, colonnes: loggia ? 'rose' : null });
    if (loggia) {
      c.boite('bois', f.x, f.z, f.a, 0, f.L, Y0 + 4.2, Y0 + 4.75, 0, 0.35, 0.8);
      panneau(c, 'tuiles', f, 0, f.L, Y0 + 4.75, Y0 + 5.2, 0.55, [f.L / 1.1, 0.4]);
    }
  });
  auvent(c, JARDIN, Y0 + 5.2, -1, { saillie: 0.5, haut: 0.5 });
  // Patio de la salle de prière : colonnes de marbre et auvent de cèdre
  patio.aretes.forEach((f) => {
    arcade(c, f, Y0 + 0.14, Y0 + 5.2, { pas: 2.7, colonnes: 'marbre', ys: 2.45 });
    c.boite('bois', f.x, f.z, f.a, 0, f.L, Y0 + 4.55, Y0 + 5.02, 0, 0.3, 0.8);
  });
  auvent(c, PATIO, Y0 + 5.2, -1, { saillie: 0.8, haut: 0.65, bandeau: false });
  COURS.forEach((o) => dalle(c, 'marbre', o, [], Y0 + 0.05, 2));

  // Salle de prière : lanterne à pans et toit de tuiles
  murs(c, 'blanc', SALLE, Y0 + 10.8, Y0 + 13.6);
  for (const f of contour(SALLE).aretes) {
    for (const u of [0.3, 0.7]) face2d(c, 'd-vitrail', f, arc(f.L * u, 0.32, Y0 + 12.4, Y0 + 11.75, 8), 0.04);
    c.boite('vert', f.x, f.z, f.a, 0, f.L, Y0 + 13.25, Y0 + 13.4, 0, 0.07);
  }
  const [sx, sz] = pyramide(c, SALLE, Y0 + 13.6, 4, 0.55);
  jamour(c, sx, sz, Y0 + 17.4, 0.6);
  // Hammam : grande coupole, quatre petites ; coupole du salon voisin
  const y = Y0 + 8.7;
  c.tour('blanc', 759.9, 2419.9, [[3.3, y], [3.3, y + 1.3]], 8, { phase: 0.2 });
  coupole(c, 759.9, 2419.9, y + 1.2, 2.9, 24);
  jamour(c, 759.9, 2419.9, y + 4.35, 0.42);
  for (const [x, z] of [[762.5, 2415.5], [764.3, 2422.7], [755.4, 2417.2], [757.3, 2424.4]]) {
    c.boite('blanc', x, z, 0.24, -1.45, 1.45, y - 0.2, y + 1.1, -1.45, 1.45);
    coupole(c, x, z, y + 1.05, 1.15, 14);
  }
  coupole(c, 740.4, 2424.6, Y0 + 6.7, 2.35, 20);

  // Fenêtres jumelles à claustra
  for (const [x, z, a, h, L] of FENETRES) {
    if (Math.hypot(x - 703, z - 2339) < 5.5) continue;
    const f = { x, z, nx: Math.sin(a), nz: Math.cos(a), a };
    const w = Math.min(0.62, L * 0.09);
    for (const y1 of h > 8 ? [2.1, 5.4] : [2.1]) {
      for (const u of [-w * 0.75, w * 0.75]) {
        face2d(c, 'd-stuc', f, arc(u, w * 0.62, Y0 + y1 + 1.05, Y0 + y1 - 0.12, 8), 0.03);
        face2d(c, 'd-vitrail', f, arc(u, w * 0.46, Y0 + y1 + 1.05, Y0 + y1, 8), 0.05);
      }
      c.boite('d-vert', x, z, a, -w * 1.7, w * 1.7, Y0 + y1 + 1.95, Y0 + y1 + 2.08, 0, 0.16);
    }
  }
}

/** Mur de rue : assise de pierre, mur blanc et créneaux coiffés de vert. */
function enceinte(c) {
  murs(c, 'socle', SITE, 0.4, Y0, 1, 2);
  for (const w of MURS) {
    const p = points(w);
    for (let i = 0; i < p.length - 1; i++) {
      const [[x, z], [a, b]] = [p[i], p[i + 1]];
      const L = Math.hypot(a - x, b - z);
      if (L < 0.3) continue;
      // normale vers la rue : à l'opposé du centre du site
      const s = Math.sign((b - z) * ((x + a) / 2 - CENTRE.x) - (a - x) * ((z + b) / 2 - CENTRE.z));
      const [nx, nz] = [(s * (b - z)) / L, (-s * (a - x)) / L];
      const g = (a - x) * nz - (b - z) * nx > 0 ? [x, z] : [a, b];
      const f = { x: g[0], z: g[1], nx, nz, a: Math.atan2(nx, nz), L };
      const bas = Math.min(sol(x, z), sol(a, b)) - 0.6;
      c.boite('socle', f.x, f.z, f.a, 0, L, bas, Y0 + 0.25, -0.4, 0.12, 2);
      c.boite('blanc', f.x, f.z, f.a, 0, L, Y0 + 0.2, Y0 + 2.5, -0.34, 0);
      merlons(c, 'blanc', f, 0, L, Y0 + 2.5, Math.max(1, Math.round(L / 1.05)), 0.72, 0.34, 'vert');
    }
  }
  // Portes : jardin rue Georges-Desplas (deux), salon de thé à l'angle est
  for (const [x, z, a, l] of [[705.72, 2364.2, -1.41, 1], [709.9, 2390.3, -1.41, 1], [780.3, 2419.75, 1.05, 1.35]]) {
    const y = sol(x, z);
    const f = { x, z, nx: Math.sin(a), nz: Math.cos(a), a };
    c.boite('blanc', x, z, a, -l - 0.9, l + 0.9, y - 0.4, Y0 + 3.9, -0.5, 0.35);
    c.boite('vert', x, z, a, -l - 1.05, l + 1.05, Y0 + 3.9, Y0 + 4.05, -0.62, 0.5);
    merlons(c, 'blanc', { ...f, x: x + f.nx * 0.3, z: z + f.nz * 0.3 }, -l - 0.9, l + 0.9, Y0 + 4.05, 4, 0.55, 0.4, 'vert');
    porte(c, { ...f, x: x + f.nx * 0.35, z: z + f.nz * 0.35 }, 0, y, l * 0.85, 1.9);
  }
}

/* ------------------------------------------------------------------- Jardins */

function fontaine(c, x, z, y) {
  c.tour('rose', x, z, [[0.42, y], [0.42, y + 0.1], [0.16, y + 0.22], [0.13, y + 0.75], [0.2, y + 0.95], [1, y + 1.12], [1.05, y + 1.24], [0.94, y + 1.24], [0.3, y + 1.14]], 16);
  c.tour('eau', x, z, [[0.94, y + 1.19], [0, y + 1.19]], 16);
  c.tour('rose', x, z, [[0.12, y + 1.14], [0.09, y + 1.6], [0.14, y + 1.75], [0.46, y + 1.86], [0.48, y + 1.94], [0.1, y + 1.9], [0.07, y + 2.15], [0, y + 2.3]], 12);
}

function haie(c, o, y, l, h) {
  for (const f of contour(o).aretes) if (f.L > 0.15) c.boite('haie', f.x, f.z, f.a, 0, f.L, y, y + h, -l, 0.02, 0.8);
}

function jardins(c) {
  dalle(c, 'turquoise', JARDIN, [], Y0 + 0.08, 1.6);
  dalle(c, 'marbre', PATIO, [], Y0 + 0.08, 2);
  SOL.forEach((q) => dalle(c, 'dallage', q.o, q.i, Y0 + 0.02, 2.4));
  MASSIFS_JARDIN.forEach((o) => { dalle(c, 'terre', o, [], Y0 + 0.24, 2); haie(c, o, Y0, 0.42, 0.55); });
  MASSIFS.forEach((o) => { dalle(c, 'herbe', o, [], Y0 + 0.14, 3); haie(c, o, Y0, 0.32, 0.42); });
  EAU.forEach(([o, n]) => {
    if (n > 12) { // étoile à huit branches, à deux degrés
      const k = contour(o);
      const etend = (d) => k.decale(d).flat();
      for (const [d, y0, y1] of [[0.5, 0, 0.2], [0.05, 0.2, 0.42]]) {
        murs(c, 'zellige-vert', etend(d), Y0, Y0 + y1, 1, 0.8);
        dalle(c, 'zellige-vert', etend(d), [], Y0 + y1, 0.8);
        if (y0) dalle(c, 'marbre', etend(-0.12), [], Y0 + y1 + 0.02, 1);
      }
      const q = points(o);
      fontaine(c, ...[0, 1].map((i) => q.reduce((s, p) => s + p[i], 0) / q.length), Y0 + 0.42);
    } else {
      const large = contour(o).decale(0.16).flat();
      murs(c, 'zellige-vert', large, Y0, Y0 + (n > 6 ? 0.4 : 0.13), 1, 0.8);
      dalle(c, 'zellige-vert', large, [], Y0 + (n > 6 ? 0.4 : 0.13), 0.8);
      dalle(c, 'eau', o, [], Y0 + (n > 6 ? 0.42 : 0.15), 1);
    }
  });
  // Vasque aux ablutions au centre du patio
  c.tour('marbre', 738.6, 2370.5, [[2.1, Y0], [2.1, Y0 + 0.22], [1.9, Y0 + 0.22], [1.9, Y0 + 0.1]], 8);
  c.tour('eau', 738.6, 2370.5, [[1.9, Y0 + 0.17], [0, Y0 + 0.17]], 8);
  c.tour('marbre', 738.6, 2370.5, [[0.4, Y0 + 0.1], [0.18, Y0 + 0.3], [0.16, Y0 + 0.7], [0.85, Y0 + 0.95], [0.9, Y0 + 1.05], [0.2, Y0 + 0.98], [0.06, Y0 + 1.3], [0, Y0 + 1.35]], 16);
  // Salon de thé : guéridons et tabourets de la terrasse
  for (let i = 0; i < 14; i++) {
    const [x, z] = i < 9 ? [757.5 + (i % 3) * 3.1 + Math.floor(i / 3) * 0.6, 2405.2 + Math.floor(i / 3) * 2.9 - (i % 3) * 0.9] : [773.6 + ((i - 9) % 3) * 2, 2414.6 + Math.floor((i - 9) / 3) * 2.6];
    if (Math.hypot(x - 780, z - 2420) < 2) continue;
    c.tour('d-or', x, z, [[0.06, Y0], [0.05, Y0 + 0.62], [0.42, Y0 + 0.64], [0.42, Y0 + 0.69], [0, Y0 + 0.69]], 10);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.09 + i;
      c.tour('d-bleu', x + Math.sin(a) * 0.8, z + Math.cos(a) * 0.8, [[0.18, Y0], [0.2, Y0 + 0.42], [0, Y0 + 0.44]], 7);
    }
  }
}

function plantes(mats) {
  const liste = []; // x, z, rayon, haut du tronc, hauteur du houppier, silhouette, teinte
  for (let i = 0; i < ARBRES.length; i += 2) {
    const h = hasard(i);
    liste.push([ARBRES[i], ARBRES[i + 1], 1.25 + h * 0.6, 1.9 + h * 0.5, 2.4 + h, 0, [2, 7, 3, 1][Math.floor(hasard(i + 0.5) * 4)]]);
  }
  // Jardin à l'andalouse : cyprès aux angles des massifs, palmiers et lauriers au milieu (interprété)
  MASSIFS_JARDIN.forEach((o, m) => {
    const p = points(o);
    const [cx, cz] = [0, 1].map((k) => p.reduce((s, q) => s + q[k], 0) / p.length);
    p.forEach(([x, z], i) => {
      if (i % 2 || Math.hypot(x - cx, z - cz) < 1.6) return;
      const k = 0.68;
      liste.push([cx + (x - cx) * k, cz + (z - cz) * k, 0.34, 0.25, 3.6 + hasard(m * 5 + i) * 1.3, 1, 0]);
    });
    if (m % 8 < 5) liste.push([cx, cz, 1.35, 2.6 + hasard(m) * 0.8, 1.5, 4, 2]);
    else liste.push([cx, cz, 0.95, 1, 1.9, 0, 2]);
    for (let i = 0; i < 7; i++) {
      liste.push([cx + (hasard(m * 9 + i) - 0.5) * 3, cz + (hasard(m * 7 + i + 0.4) - 0.5) * 1.6, 0.34 + hasard(i + m) * 0.2, 0.2, 0.7, 0, [3, 9, 10, 2][(i + m) % 4]]);
    }
  });
  const { pres, loin } = silhouettes();
  const troncs = new Lots();
  liste.forEach(([x, z, r, t, , s]) => { if (r > 0.6) troncs.tour('ecorce', x, z, [[s === 4 ? 0.16 : 0.15, Y0], [s === 4 ? 0.12 : 0.08, Y0 + t + (s === 4 ? 0.7 : 0.8)]], 6); });
  const [proche, eloigne] = [new THREE.Group(), new THREE.Group()];
  const o = new THREE.Object3D();
  for (const s of [0, 1, 4]) {
    const q = liste.filter((a) => a[5] === s);
    for (const [g, geo] of [[proche, pres[s]], [eloigne, loin[s]]]) {
      const m = new THREE.InstancedMesh(geo, mats.feuilles, q.length);
      q.forEach(([x, z, r, t, h, , c], i) => {
        o.position.set(x, Y0 + t + h / 2, z);
        o.rotation.set(0, hasard(i) * 6, 0);
        o.scale.set(r, h / 2, r);
        o.updateMatrix();
        m.setMatrixAt(i, o.matrix);
        m.setColorAt(i, TEINTES[c]);
      });
      m.castShadow = g === proche;
      m.receiveShadow = true;
      m.frustumCulled = false;
      g.add(m);
    }
  }
  return { proche, eloigne, troncs: fusion(troncs, mats) };
}

export function buildGrandeMosquee(scene) {
  const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const nuit = (color, roughness, map = null) => std(color, roughness, { map, emissive: 0xffc27a, emissiveMap: map, emissiveIntensity: 0 });
  const rosaces = textureRosaces();
  const zellige = textureZellige('#efe8d4', ['#2f7f6d', '#b9803a', '#2b4f86']);
  const pierre = texturePierre();
  const bois = textureBois();
  const mats = {
    blanc: nuit(0xf6f2e9, 0.88),
    interieur: nuit(0xf6f2e9, 0.88),
    pierre: nuit(0xe6dfcd, 0.85, pierre),
    socle: std(0xb8aa8c, 0.95, { map: pierre }),
    stuc: nuit(0xe9e0cb, 0.85),
    sebka: nuit(0xf0eadb, 0.9, textureSebka()),
    rosaces: nuit(0xffffff, 0.45, rosaces),
    zellige: nuit(0xffffff, 0.45, zellige),
    'zellige-vert': nuit(0xffffff, 0.4, textureZellige('#e9ece2', ['#1f7f6b', '#28527a', '#2f9a82'])),
    tuiles: std(0x4b8a6b, 0.35, { map: textureTuiles() }),
    vert: std(0x3f8a6c, 0.4),
    terrasse: std(0xb9b2a2, 0.95),
    turquoise: nuit(0xffffff, 0.3, textureCarreaux(74, 168, 146, 34, 16)),
    marbre: nuit(0xffffff, 0.45, textureCarreaux(232, 229, 220, 14, 64)),
    dallage: std(0xffffff, 0.9, { map: textureCarreaux(205, 194, 170, 26, 32) }),
    rose: std(0xc98873, 0.4),
    bois: nuit(0x7a4c2a, 0.7, bois),
    ombre: std(0x9a917f, 0.95),
    verre: std(0x2b2a28, 0.6, { emissive: 0xffc06a, emissiveIntensity: 0 }),
    vitrail: std(0x3c4a48, 0.45, { emissive: 0xffb860, emissiveIntensity: 0 }),
    lanterne: std(0xd8b478, 0.4, { emissive: 0xffb860, emissiveIntensity: 0 }),
    or: std(0xd9a441, 0.32, { metalness: 0.65, emissive: 0xffa835, emissiveIntensity: 0.05 }),
    fer: std(0x1b1512, 0.6),
    bleu: std(0x2f6f9c, 0.7),
    eau: std(0x2f7f86, 0.12, { metalness: 0.1 }),
    terre: std(0x5b4a34, 1),
    herbe: std(0x5f7f3c, 1),
    haie: std(0x3f6330, 1),
    ecorce: std(0x5f4a38, 0.95),
    feuilles: std(0xffffff, 0.9, { map: textureFeuilles(), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide }),
  };

  mats.turquoise.emissive.set(0xfff2dc);
  mats['zellige-vert'].emissive.set(0xffe6c0);

  const c = new Lots();
  enceinte(c);
  batiments(c);
  portail(c);
  minaret(c);
  jardins(c);

  const group = new THREE.Group();
  group.name = 'GrandeMosquee';
  const detail = new THREE.Group();
  group.add(detail);
  const ombres = new Set(['blanc', 'pierre', 'tuiles', 'or', 'marbre', 'rose']);
  fusion(c, mats).forEach((m) => {
    const nom = m.name.slice(7);
    m.name = `Mosquee-${nom}`;
    m.castShadow = ombres.has(nom);
    (nom.startsWith('d-') ? detail : group).add(m);
  });
  const v = plantes(mats);
  group.add(v.proche, v.eloigne, ...v.troncs);
  scene?.add(group);

  function update(_dt = 0, nightFactor = 0, cam = null) {
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    if (cam) {
      const d = Math.hypot(cam.x - CENTRE.x, cam.z - CENTRE.z, cam.y);
      detail.visible = d < PORTEE_DETAIL;
      v.proche.visible = d < PORTEE_ARBRES;
      v.eloigne.visible = !v.proche.visible;
    }
    const lampes = THREE.MathUtils.smoothstep(nf, 0.3, 0.75);
    mats.blanc.emissiveIntensity = nf * 0.045;
    mats.interieur.emissiveIntensity = lampes * 0.24;
    mats['zellige-vert'].emissiveIntensity = lampes * 0.3;
    mats.turquoise.emissiveIntensity = lampes * 0.13;
    mats.marbre.emissiveIntensity = lampes * 0.14;
    mats.bois.emissiveIntensity = lampes * 0.12;
    mats.lanterne.emissiveIntensity = lampes * 1.1;
    mats.pierre.emissiveIntensity = nf * 0.2;
    mats.sebka.emissiveIntensity = nf * 0.26;
    mats.rosaces.emissiveIntensity = nf * 0.32;
    mats.zellige.emissiveIntensity = nf * 0.24;
    mats.stuc.emissiveIntensity = nf * 0.16;
    mats.verre.emissiveIntensity = lampes * 0.5;
    mats.vitrail.emissiveIntensity = lampes * 0.65;
    mats.or.emissiveIntensity = 0.05 + nf * 0.4;
  }

  return { group, update };
}
