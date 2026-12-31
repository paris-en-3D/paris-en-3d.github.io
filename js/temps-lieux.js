import { getParisElevation } from './paris-data.js';
import { Atelier, matieres } from './temps-atelier.js?v=20261231a';

/**
 * ============================================================================
 * MONUMENTS DISPARUS DE PARIS (voyage dans le temps)
 * Restitutions simplifiées, aux dimensions connues : Bastille 66 x 34 x 24 m, donjon du Louvre 30 m,
 * tour du Temple 50 m, Galerie des machines 420 x 115 x 48 m, tours du Trocadéro 82 m…
 * ============================================================================
 */

const sol = getParisElevation;
const ARDOISE = 0x4a5661;
const TUILE = 0x8a4a33;
const CLAIR = 0xe8dcc4;
const VIEUX = 0xcdbfa4;

/** Enceintes, en mètres (même tracé que scripts/carte-ville/20_epoques.py). */
export const PA_RD = [[-430, 480], [-385, 330], [-355, 200], [-312, 76], [-228, -70], [-110, -140], [10, -150], [130, -115], [242, -75], [370, -45], [600, 45], [780, 235], [925, 430], [1105, 600], [1245, 800], [1265, 925], [1150, 1060], [1130, 1130], [1075, 1205]];
export const PA_RG = [[745, 1505], [665, 1640], [565, 1745], [335, 1925], [285, 2050], [180, 2075], [60, 2060], [-150, 1895], [-320, 1790], [-385, 1560], [-425, 1320], [-442, 1060], [-530, 910], [-600, 760], [-545, 705]];
export const CHARLES5 = [[-885, 395], [-850, 180], [-740, 10], [-560, -170], [-310, -315], [-90, -455], [170, -540], [556, -690], [805, -640], [1310, -440], [1560, 20], [1640, 350], [1700, 700], [1690, 1050], [1650, 1250], [1560, 1500], [1470, 1720]];

export function lePont(a, x0, z0, x1, z1, larg, { y = 2.2, dos = 1.6, piles = 6, col = 0xb9a98a, bois = false, garde = true } = {}) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const yaw = Math.atan2(x1 - x0, z1 - z0);
  a.pose((x0 + x1) / 2, (z0 + z1) / 2, yaw, 0);
  const n = piles * 4;
  const k = bois ? 'bois' : 'pierre';
  const h = (t) => y + dos * Math.sin(Math.PI * t);
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const a0 = -L / 2 + L * t0;
    const a1 = -L / 2 + L * t1;
    const W = larg / 2;
    a.face(k, [[-W, h(t0), a0], [-W, h(t1), a1], [W, h(t1), a1], [W, h(t0), a0]], bois ? 0x7a5a3c : 0xa89a80);
    // Tympans : l'arche s'ouvre entre deux piles
    const f = (t) => {
      const u = (t * piles) % 1;
      return bois ? h(t) - 0.9 : Math.max(-0.5, h(t) - 1.1 - (1 - Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, u)))) * 5.2);
    };
    const b0 = f(t0 + 1e-6);
    const b1 = f(t1 - 1e-6);
    [1, -1].forEach((s) => {
      const p = [[s * W, b0, a0], [s * W, b1, a1], [s * W, h(t1), a1], [s * W, h(t0), a0]];
      a.face(k, s > 0 ? p.reverse() : p, col);
      if (garde) {
        const q = [[s * W, h(t0), a0], [s * W, h(t1), a1], [s * W, h(t1) + 1, a1], [s * W, h(t0) + 1, a0]];
        a.face(k, s > 0 ? q.slice().reverse() : q, col);
        a.face(k, (s > 0 ? q.slice() : q.slice().reverse()).map(([x, yy, z]) => [x - s * 0.35, yy, z]), col);
      }
    });
    a.face(k, [[-W, b0, a0], [W, b0, a0], [W, b1, a1], [-W, b1, a1]], col);
  }
  for (let i = 1; i < piles; i++) {
    const z = -L / 2 + (L * i) / piles;
    if (bois) for (let q = -2; q <= 2; q++) a.boite('bois', (q * larg) / 5, -1.5, z, 0.5, h(i / piles) + 1, 0.5, 0x5a4028);
    else {
      a.boite('pierre', 0, -1.5, z, larg, h(i / piles) - 0.4, 2.6, col);
      a.rond('pierre', larg / 2, -1.5, z, 1.5, 1.5, 4, col, { n: 8 });
      a.rond('pierre', -larg / 2, -1.5, z, 1.5, 1.5, 4, col, { n: 8 });
    }
  }
  return h;
}
/** Deux rangs de maisons sur un pont : [x, z, orientation, largeur, profondeur, graine]. */
export function maisonsDePont(x0, z0, x1, z1, larg, n) {
  const l = [];
  const L = Math.hypot(x1 - x0, z1 - z0);
  const ux = (x1 - x0) / L;
  const uz = (z1 - z0) / L;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const t = (i + 0.5) * (L / n);
    const d = larg / 2 - 1.6;
    l.push(x0 + ux * t - uz * s * d, z0 + uz * t + ux * s * d, Math.atan2(uz * s, -ux * s), L / n - 0.05, 6.4, (i * 37 + (s > 0 ? 11 : 90)) % 256);
  }
  return l;
}

/** Courtine crénelée le long d'une ligne, tours régulières, portes fortifiées. */
function enceinte(a, pts, { h = 7, ep = 2.6, pas = 62, rt = 3.4, ht = 13, col = VIEUX, portes = [], carre = false, toits = 0 } = {}) {
  let reste = pas / 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const L = Math.hypot(x1 - x0, z1 - z0);
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(L / 24));
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) / n;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      if (portes.some((p) => Math.hypot(p[0] - x, p[1] - z) < 13)) continue;
      a.pose(x, z, yaw);
      a.boite('pierre', 0, -3, 0, ep, h + 3, L / n + 0.6, col);
      a.creneaux(ep / 2 - 0.25, -L / n / 2, ep / 2 - 0.25, L / n / 2, h, col);
    }
    for (; reste < L; reste += pas) {
      const x = x0 + ((x1 - x0) * reste) / L;
      const z = z0 + ((z1 - z0) * reste) / L;
      if (portes.some((p) => Math.hypot(p[0] - x, p[1] - z) < 30)) continue;
      a.pose(x, z, yaw);
      if (carre) {
        a.boite('pierre', 0.8, -3, 0, 8, ht + 3, 9, col);
        a.croupe('toit', 0.8, ht, 0, 8.8, 9.8, 5, TUILE, { t: 0 });
      } else a.tour(ep / 2, 0, rt, ht, col, { n: 10, fentes: 1, toit: toits });
    }
    reste -= L;
  }
  for (const [x, z, yaw, haut = 15] of portes) {
    a.pose(x, z, yaw);
    [-7.4, 7.4].forEach((s) => a.tour(s, 0, 4.2, haut, col, { toit: 7, toitCol: ARDOISE, n: 12 }));
    a.boite('pierre', 0, 6.2, 0, 8, haut - 8, 7, col);
    a.boite('pierre', 0, -2, -2.6, 8, 8.2, 0.8, 0x2a2018);
    a.croupe('toit', 0, haut - 1.8, 0, 9, 8, 5, ARDOISE, { t: 4 });
    a.boite('bois', 0, 0.3, 9, 4.6, 0.35, 11, 0x6a4a2e);
  }
}
/** Douves en eau : bande sombre le long d'une ligne. */
function fosse(a, pts, d, w, col = 0x3b5750) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(L / 30);
    for (let q = 0; q < n; q++) {
      const t = (q + 0.5) / n;
      const x = x0 + (x1 - x0) * t;
      const z = z0 + (z1 - z0) * t;
      a.pose(x, z, Math.atan2(x1 - x0, z1 - z0));
      const l = L / n / 2 + 1.5;
      a.face('eau', [[d - w / 2, 0.35, l], [d + w / 2, 0.35, l], [d + w / 2, 0.35, -l], [d - w / 2, 0.35, -l]], col);
      a.face('herbe', [[d - w / 2 - 3, 0.28, l], [d + w / 2 + 3, 0.28, l], [d + w / 2 + 3, 0.28, -l], [d - w / 2 - 3, 0.28, -l]], 0x66713f);
    }
  }
}

function bastille(a, { canons = false } = {}) {
  a.pose(1700, 1100, Math.PI / 2 - 0.35);
  const X = 33;
  const Z = 17;
  const col = 0xbfb096;
  a.face('eau', [[-X - 26, 0.4, Z + 26], [X + 26, 0.4, Z + 26], [X + 26, 0.4, -Z - 26], [-X - 26, 0.4, -Z - 26]], 0x3f5a54);
  a.boite('pierre', 0, 0, Z + 26, X * 2 + 54, 2.2, 1.4, col);
  a.boite('pierre', 0, 0, -Z - 26, X * 2 + 54, 2.2, 1.4, col);
  a.boite('pierre', X + 26, 0, 0, 1.4, 2.2, Z * 2 + 52, col);
  a.boite('pierre', -X - 26, 0, 0, 1.4, 2.2, Z * 2 + 52, col);
  // Courtines à la hauteur des tours : la terrasse faisait le tour du château
  [[0, Z, X * 2, 3], [0, -Z, X * 2, 3], [X, 0, 3, Z * 2], [-X, 0, 3, Z * 2], [6, 0, 3, Z * 2]].forEach(([x, z, w, d]) => a.boite('pierre', x, -2, z, w, 26, d, col));
  a.creneaux(-X, Z + 1.2, X, Z + 1.2, 24, col);
  a.creneaux(-X, -Z - 1.2, X, -Z - 1.2, 24, col);
  a.creneaux(X + 1.2, -Z, X + 1.2, Z, 24, col);
  a.creneaux(-X - 1.2, -Z, -X - 1.2, Z, 24, col);
  for (const x of [-X, -X / 3, X / 3, X]) for (const z of [Z, -Z]) {
    a.tour(x, z, 5.4, 24, col, { fentes: 4, n: 18 });
    if (canons) for (let q = -1; q <= 1; q++) a.rond('metal', x + q * 2.2, 25, z + Math.sign(z) * 3.4, 0.24, 0.2, 0.9, 0x33302c, { n: 6 });
  }
  a.boite('pierre', 17, 0, -3, 10, 9, 14, CLAIR);
  a.pignon('toit', 17, 9, -3, 10, 14, 5, ARDOISE);
  // Porte vers la ville et pont-levis
  a.boite('lisse', -X - 1.65, 0.6, 0, 0.3, 6, 3.6, 0x1c1713);
  a.boite('bois', -X - 14, 0.9, 0, 25, 0.4, 4, 0x6a4a2e);
  a.boite('pierre', X + 40, -1, 0, 26, 7, 38, col);
}

function temple(a) {
  const mur = [[1040, -210], [1190, -215], [1255, -120], [1235, -10], [1130, 35], [1030, -20], [1040, -210]];
  enceinte(a, mur, { h: 8, pas: 48, rt: 3, ht: 13, col: 0xcabb9f, toits: 6 });
  a.pose(1186, -86, 0.2);
  const col = 0xd8ccb2;
  a.boite('pierre', 0, -2, 0, 15, 34, 15, col);
  a.baies(-6, 6, 7.5, 6, 3, { pas: 6, lw: 1.1, lh: 3.2, dh: 8.5, cadre: null });
  a.baies(-6, 6, -7.5, 6, 3, { pas: 6, lw: 1.1, lh: 3.2, dh: 8.5, sens: -1, cadre: null });
  a.creneaux(-7.5, 7.7, 7.5, 7.7, 32, col);
  a.creneaux(-7.5, -7.7, 7.5, -7.7, 32, col);
  a.creneaux(7.7, -7.5, 7.7, 7.5, 32, col);
  a.creneaux(-7.7, -7.5, -7.7, 7.5, 32, col);
  a.croupe('toit', 0, 32.2, 0, 13.5, 13.5, 17, ARDOISE, { t: 0 });
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, z]) => a.tour(x * 8, z * 8, 2.7, 34, col, { toit: 13, toitCol: ARDOISE, n: 12, fentes: 3 }));
  a.boite('pierre', 0, -2, -14, 11, 26, 11, col);
  a.croupe('toit', 0, 24, -14, 11.5, 11.5, 9, ARDOISE, { t: 3 });
  [-5.5, 5.5].forEach((x) => a.tour(x, -19, 1.9, 25, col, { toit: 8, toitCol: ARDOISE, n: 10, fentes: 2 }));
  // Église du Temple : rotonde et nef
  a.pose(1120, -105, 0.2);
  a.rond('pierre', 0, -1, 0, 9.5, 9.5, 10, CLAIR, { n: 18 });
  a.rond('toit', 0, 9, 0, 10, 5.4, 3, ARDOISE, { n: 18 });
  a.rond('pierre', 0, 10, 0, 5.2, 5.2, 7, CLAIR, { n: 14 });
  a.rond('toit', 0, 17, 0, 5.7, 0, 8, ARDOISE, { n: 14 });
  nef(a, 0, 26, 12, 34, 12, { r: Math.PI / 2 });
  // Logis et palais du Grand Prieur
  a.pose(1085, -55, 0.25);
  a.aile(0, 0, 52, 11, 10, { etages: 2, comble: 6, toitCol: ARDOISE });
  a.pose(1090, -165, -0.1);
  a.aile(0, 0, 60, 10, 9, { etages: 2, comble: 5.5, toitCol: TUILE });
}

/** Nef gothique : contreforts, baies en lancette, toit aigu. */
function nef(a, x, z, w, L, h, { r = 0, pente = 9, col = CLAIR, toit = ARDOISE } = {}) {
  const cs = Math.cos(r);
  const sn = Math.sin(r);
  a.boite('pierre', x, -2, z, L, h + 2, w, col, r);
  a.pignon('toit', x, h, z, L, w, pente, toit, { mur: 'pierre', murCol: col, r });
  const n = Math.max(2, Math.round(L / 6));
  for (let i = 0; i <= n; i++) for (const s of [1, -1]) {
    const u = -L / 2 + (L * i) / n;
    const v = s * (w / 2 + 0.7);
    a.boite('pierre', x + u * cs + v * sn, -2, z - u * sn + v * cs, 0.9, h + 1.4, 1.6, col, r);
  }
  [1, -1].forEach((s) => a.baies(-L / 2, L / 2, (s * w) / 2, h * 0.32, 1, { pas: L / n, lw: 1.9, lh: h * 0.42, sens: s, r, px: x, pz: z, arc: true, cadre: null, col: 0x26384a }));
}
/** Église paroissiale : nef, chœur, clocher carré ou flèche. */
function eglise(a, x, z, yaw, { L = 34, w = 13, h = 12, clocher = 26, fleche = 16, toit = ARDOISE, col = CLAIR } = {}) {
  a.pose(x, z, yaw);
  nef(a, 0, 0, w, L, h, { r: Math.PI / 2, toit, col });
  a.rond('pierre', 0, -2, -L / 2, w / 2, w / 2, h + 1, col, { n: 8, a0: Math.PI / 2, a1: Math.PI * 1.5 });
  a.rond('toit', 0, h - 1, -L / 2, w / 2 + 0.4, 0, 7, toit, { n: 8, a0: Math.PI / 2, a1: Math.PI * 1.5 });
  const t = w * 0.42;
  a.boite('pierre', w / 2 + t / 2 - 0.4, -2, L / 2 - t, t, clocher + 2, t, col);
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach((r) => a.baies(-t / 2, t / 2, t / 2, clocher - 7, 1, { pas: t / 2, lw: 0.9, lh: 4, r, px: w / 2 + t / 2 - 0.4, pz: L / 2 - t, arc: true, cadre: null, k: 'lisse', col: 0x1f1b18 }));
  if (fleche) a.croupe('toit', w / 2 + t / 2 - 0.4, clocher, L / 2 - t, t + 0.7, t + 0.7, fleche, toit, { t: 0 });
  else a.creneaux(w / 2 - 0.4, L / 2 - t / 2, w / 2 + t - 0.4, L / 2 - t / 2, clocher, col);
}

function chatelet(a) {
  a.pose(172, 590, 0.42);
  const col = 0xc4b598;
  a.boite('pierre', 0, -1, 0, 34, 17, 36, col);
  a.boite('lisse', 0, 0, 18.1, 5.4, 6.5, 0.4, 0x1c1713);
  a.croupe('toit', 0, 16, -4, 34.6, 27, 12, ARDOISE, { t: 12 });
  [-11, 11].forEach((x) => a.tour(x, 18, 5.2, 21, col, { toit: 12, toitCol: ARDOISE, n: 16, fentes: 3 }));
  a.boite('pierre', 6, -1, -14, 11, 31, 11, col);
  a.croupe('toit', 6, 30, -14, 12, 12, 10, ARDOISE, { t: 3 });
  a.baies(-15, 15, -18, 5, 2, { pas: 6, sens: -1, dh: 5 });
  [1, -1].forEach((s) => a.baies(-16, 16, 17, 5, 2, { pas: 6, r: (s * Math.PI) / 2, dh: 5 }));
}

function louvreMedieval(a) {
  a.pose(-515, 367, -0.37);
  const col = 0xf0e8d8;
  const X = 36;
  const Z = 39;
  a.face('eau', [[-X - 14, 0.35, Z + 14], [X + 14, 0.35, Z + 14], [X + 14, 0.35, -Z - 14], [-X - 14, 0.35, -Z - 14]], 0x46645f);
  [[0, Z, X * 2, 9], [0, -Z, X * 2, 9]].forEach(([x, z, w, d]) => { a.boite('pierre', x, -2, z - Math.sign(z) * 3, w, 19, d, col); a.pignon('toit', x, 17, z - Math.sign(z) * 3, w, d, 9, ARDOISE, { mur: 'pierre', murCol: col }); });
  [X, -X].forEach((x) => { a.boite('pierre', x - Math.sign(x) * 3, -2, 0, 9, 19, Z * 2, col); a.pignon('toit', x - Math.sign(x) * 3, 17, 0, Z * 2, 9, 9, ARDOISE, { mur: 'pierre', murCol: col, r: Math.PI / 2 }); });
  a.baies(-X + 4, X - 4, Z + 1.5, 4, 3, { pas: 7, lw: 1.3, lh: 2.6, dh: 4.6 });
  a.baies(-X + 4, X - 4, -Z - 1.5, 4, 3, { pas: 7, lw: 1.3, lh: 2.6, dh: 4.6, sens: -1 });
  [1, -1].forEach((s) => a.baies(-Z + 4, Z - 4, X + 1.5, 4, 3, { pas: 7, lw: 1.3, lh: 2.6, dh: 4.6, r: (s * Math.PI) / 2 }));
  const T = [[-X, -Z], [X, -Z], [X, Z], [-X, Z], [0, -Z - 1], [-X - 1, 0], [-5.5, Z + 2], [5.5, Z + 2], [X + 2, -5.5], [X + 2, 5.5]];
  T.forEach(([x, z], i) => a.tour(x, z, i < 4 ? 5.2 : 4, i < 4 ? 24 : 21, col, { toit: i < 4 ? 17 : 13, toitCol: ARDOISE, n: 16, fentes: 3 }));
  // La Grosse Tour, 15,6 m de diamètre et 30 m de haut, dans son fossé
  a.rond('herbe', -3, 0.05, 0, 17, 17, 0.35, 0x5d5a48, { n: 24 });
  a.tour(-3, 0, 7.8, 30, col, { toit: 15, toitCol: ARDOISE, n: 24, fentes: 4 });
  a.boite('bois', X + 13, 1, 0, 20, 0.4, 4, 0x6a4a2e);
  a.boite('bois', 0, 1, Z + 14, 4, 0.4, 20, 0x6a4a2e);
}

function nesle(a) {
  a.pose(-548, 690, -0.4);
  a.tour(0, 0, 5, 25, VIEUX, { fentes: 4, n: 18 });
  a.tour(4.6, 2.6, 2.2, 31, VIEUX, { toit: 6, toitCol: ARDOISE, n: 10, fentes: 4 });
  a.pose(-430, 492, -0.4);
  a.tour(0, 0, 5, 25, VIEUX, { fentes: 4, n: 18, toit: 9 });
  a.pose(1075, 1212, 0);
  a.tour(0, 0, 5, 25, VIEUX, { fentes: 4, n: 18, toit: 9 });
  a.pose(750, 1500, 0);
  a.tour(0, 0, 5, 25, VIEUX, { fentes: 4, n: 18, toit: 9 });
}

function palaisCite(a) {
  // Grand-Salle : double nef de la salle des pas perdus, et logis du roi
  a.pose(26, 838, -0.42);
  a.boite('pierre', 0, -1, 0, 70, 17, 28, CLAIR);
  [7, -7].forEach((z) => a.pignon('toit', 0, 16, z, 70, 14, 11, ARDOISE, { mur: 'pierre', murCol: CLAIR }));
  a.baies(-33, 33, -14, 5, 1, { pas: 8.5, lw: 2.8, lh: 6.5, sens: -1, arc: true, col: 0x26384a });
  a.pose(-45, 862, -0.42);
  a.aile(0, 0, 46, 12, 15, { etages: 3, comble: 10, toitCol: ARDOISE });
  a.pose(-70, 905, -0.42);
  a.aile(0, 0, 14, 60, 13, { etages: 3, comble: 9, toitCol: ARDOISE });
  enceinte(a, [[-250, 705], [-150, 740], [-20, 790]], { h: 6, pas: 45, rt: 3, ht: 11, toits: 6 });
  enceinte(a, [[-250, 705], [-190, 830], [-95, 930], [10, 985]], { h: 6, pas: 45, rt: 3, ht: 11, toits: 6 });
}

function moulin(a, x, z, yaw, e = 1) {
  a.pose(x, z, yaw);
  a.rond('pierre', 0, -1, 0, 1.6 * e, 1.3 * e, 2.2, 0x9c8e74, { n: 8 });
  a.boite('bois', 0, 2.2, 0, 4 * e, 5.6 * e, 4.6 * e, 0x7d6143);
  a.pignon('bois', 0, 2.2 + 5.6 * e, 0, 4.6 * e, 4 * e, 2.4 * e, 0x5f4630, { mur: 'bois', murCol: 0x7d6143, r: Math.PI / 2 });
  const Y = 2.2 + 4.9 * e;
  const Z = 2.9 * e;
  for (let k = 0; k < 4; k++) {
    const q = 0.5 + (k * Math.PI) / 2;
    const dx = Math.sin(q);
    const dy = Math.cos(q);
    const P = (u, v, w = 0) => [dx * u * e + dy * v * e, Y + dy * u * e - dx * v * e, Z + w];
    a.face('bois', [P(0.3, 0.12), P(0.3, -0.12), P(7.6, -0.12), P(7.6, 0.12)], 0x4a3524);
    a.face('lisse', [P(1.4, 1.3, 0.05), P(1.4, 0.1, 0.05), P(7.4, 0.1, 0.05), P(7.4, 1.3, 0.05)], 0xe6dcc4);
    a.face('lisse', [P(1.4, 0.1, -0.05), P(1.4, 1.3, -0.05), P(7.4, 1.3, -0.05), P(7.4, 0.1, -0.05)], 0xe6dcc4);
  }
  for (let k = 0; k < 6; k++) a.boite('bois', 0, 0, -2.6 - k * 0.7, 1.2, 2.3 - k * 0.36, 0.25, 0x5f4630);
}

function montfaucon(a) {
  a.pose(1600, -1400, 0.3);
  a.boite('pierre', 0, -2, 0, 14, 7, 11, 0x9c8e74);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) a.boite('pierre', -6 + i * 2.4, 5, s * 4.6, 1, 10, 1, 0x9c8e74);
  [-1.5, 1.5].forEach((z) => a.boite('pierre', -6, 5, z, 1, 10, 1, 0x9c8e74));
  for (const y of [8, 11.5, 14.6]) { [-4.6, 4.6].forEach((z) => a.boite('bois', 0, y, z, 13, 0.4, 0.4, 0x3d2b1c)); a.boite('bois', -6, y, 0, 0.4, 0.4, 9.6, 0x3d2b1c); }
}

function greve(a) {
  // La Grève, port et marché : grue, tas de bois, croix, Maison aux Piliers
  a.pose(465, 760, 0.42);
  a.boite('pierre', 0, 0, 0, 2.6, 0.9, 2.6, VIEUX);
  a.boite('pierre', 0, 0.9, 0, 0.5, 6, 0.5, VIEUX);
  a.boite('pierre', 0, 5.4, 0, 2.2, 0.45, 0.45, VIEUX);
  a.pose(425, 800, 0.2);
  a.rond('bois', 0, 0, 0, 2.2, 1.4, 6, 0x6b4d30, { n: 8 });
  a.rond('toit', 0, 6, 0, 2.6, 0, 2.6, TUILE, { n: 8 });
  a.boite('bois', 0, 6.4, 4, 0.5, 0.5, 9, 0x5a4028);
  a.boite('bois', 0, 2.6, 8.2, 0.08, 4, 0.08, 0x2b2118);
  for (let i = 0; i < 9; i++) { a.pose(440 + (i % 3) * 9, 785 + Math.floor(i / 3) * 6, 0.4); a.boite('bois', 0, 0, 0, 6, 1 + (i % 3) * 0.5, 2, 0x7a5a3c); }
  a.pose(520, 768, -1.15);
  a.aile(0, 0, 38, 14, 13, { etages: 3, comble: 11, toitCol: ARDOISE, y: 3.5 });
  for (let i = 0; i < 9; i++) a.rond('pierre', -18 + i * 4.5, -1, 6.6, 0.55, 0.5, 4.8, CLAIR, { n: 8 });
}

export function paris1420(lot) {
  lot('Bastille', (a) => bastille(a));
  lot('Temple', temple);
  lot('LouvreMedieval', louvreMedieval);
  lot('Cite', (a) => { palaisCite(a); chatelet(a); nesle(a); greve(a); });
  lot('Philippe Auguste rive droite', (a) => enceinte(a, PA_RD, { portes: [[-352, 190, -1.3], [10, -150, 0], [370, -45, 0.3], [600, 45, 0.6], [780, 235, 0.8], [1265, 925, 1.2]] }));
  lot('Philippe Auguste rive gauche', (a) => { fosse(a, PA_RG, 14, 12); enceinte(a, PA_RG, { portes: [[-442, 1060, -1.6], [-320, 1790, -2.4], [-150, 1895, -2.7], [285, 2050, 2.6], [565, 1745, 2.2]] }); });
  lot('Charles V', (a) => {
    fosse(a, CHARLES5.slice().reverse(), 20, 15);
    enceinte(a, CHARLES5, { h: 6, ep: 3, pas: 118, ht: 13, carre: true, portes: [[-740, 10, -0.75, 17], [-90, -455, -0.5, 17], [556, -690, 0.1, 19], [805, -640, 0.3, 19], [1310, -440, 0.75, 17], [1722, 980, 1.35, 17]] });
    a.pose(-885, 400, 0); a.tour(0, 0, 4.6, 22, VIEUX, { toit: 9, n: 16 });
    a.pose(1470, 1720, 0); a.tour(0, 0, 4.6, 22, VIEUX, { toit: 9, n: 16 });
  });
  lot('Eglises', (a) => {
    eglise(a, 285, 612, 2.72, { L: 44, w: 18, h: 16, clocher: 30, fleche: 18 });
    [[455, 420, 2.7, 40, 17], [205, 262, 2.7, 34, 14], [60, 1290, 2.7, 40, 17], [165, 1240, 2.7, 24, 11], [620, 830, 2.7, 34, 14], [905, 905, 2.7, 34, 14], [350, 85, 2.7, 30, 12], [-160, 470, 2.7, 30, 13], [590, 1475, 2.7, 34, 14], [690, 560, 2.7, 26, 11], [505, 300, 2.7, 28, 12], [1270, 1180, 2.7, 34, 14], [205, 1010, 2.7, 22, 10], [480, 1090, 2.7, 20, 9]]
      .forEach(([x, z, y, L, w], i) => eglise(a, x, z, y, { L, w, h: 11 + (i % 3) * 2, clocher: 20 + (i % 4) * 4, fleche: i % 3 ? 14 + (i % 2) * 6 : 0, toit: i % 4 === 1 ? TUILE : ARDOISE }));
    // Abbayes : Sainte-Geneviève, Jacobins, Cordeliers, Saint-Martin-des-Champs, Saint-Germain-des-Prés et ses murs
    eglise(a, 200, 1905, 2.7, { L: 60, w: 20, h: 17, clocher: 34, fleche: 14 });
    eglise(a, -60, 1800, 2.7, { L: 52, w: 18, h: 13, clocher: 20, fleche: 20 });
    eglise(a, -330, 1370, 2.7, { L: 70, w: 18, h: 14, clocher: 18, fleche: 16 });
    eglise(a, 730, -165, 2.7, { L: 52, w: 18, h: 14, clocher: 30, fleche: 14 });
    enceinte(a, [[-880, 965], [-705, 950], [-690, 1105], [-862, 1130], [-880, 965]], { h: 6, pas: 40, rt: 2.8, ht: 11, toits: 6 });
  });
  lot('Moulins', (a) => {
    [[-560, -2560, 0.4], [-470, -2620, 0.4], [-700, -2520, 0.3], [-330, -2640, 0.5], [-840, -2440, 0.3], [-230, -340, 0.4], [2700, -1500, 0.4], [2860, -1380, 0.4], [860, 3100, 0.4], [-700, 3300, 0.4], [-560, 3420, 0.3], [2500, -1200, 0.4]].forEach(([x, z, y]) => (Math.hypot(x + 230, z + 340) < 5 ? null : moulin(a, x, z, y)));
    montfaucon(a);
    eglise(a, -230, -2570, 2.6, { L: 30, w: 13, h: 12, clocher: 20, fleche: 12 });
    for (const [x, z, y] of [[-2900, 1600, 1], [-2500, -900, 0.6], [2300, 900, 2.4], [1150, 2500, 2.8], [-1700, 1900, 2.2], [650, -1650, 0.2]]) eglise(a, x, z, y, { L: 24, w: 10, h: 9, clocher: 16, fleche: 9 });
  });
}
export const PONTS_1420 = [
  // Grand-Pont (Change), Petit-Pont, pont Saint-Michel, pont Notre-Dame en bois achevé vers 1420, pont aux Meuniers
  { a: [108, 822, 164, 680], w: 17, n: 24 }, { a: [128, 1158, 158, 1086], w: 13, n: 11 }, { a: [-50, 1076, -4, 1003], w: 14, n: 13 },
  { a: [238, 874, 294, 733], w: 17, n: 24, bois: true }, { a: [66, 802, 122, 668], w: 9, n: 0, bois: true },
];

function tuileries(a) {
  // Entre les pavillons de Marsan et de Flore, dans le repère du Louvre
  const c = Math.cos(-0.37);
  const s = Math.sin(-0.37);
  const lx = -424;
  a.pose(-599 + lx * c + 7 * s, 294 - lx * s + 7 * c, -0.37 + Math.PI / 2);
  // x local : du sud (Flore) au nord (Marsan) ; +z : vers la cour du Carrousel
  const col = 0xe6d8bb;
  a.aile(0, 0, 232, 13, 13, { etages: 2, comble: 7, col, toitCol: ARDOISE, pas: 5, arc: true });
  [-88, 88].forEach((x) => { a.boite('pierre', x, -1, 0, 32, 21, 19, col); a.baies(x - 15, x + 15, 9.5, 1.5, 3, { pas: 5, dh: 6.4, lh: 3.6 }); a.baies(x - 15, x + 15, -9.5, 1.5, 3, { pas: 5, dh: 6.4, lh: 3.6, sens: -1 }); a.croupe('toit', x, 20, 0, 33, 20, 11, ARDOISE, { t: 20, e: 7 }); });
  // Pavillon de l'Horloge
  a.boite('pierre', 0, -1, 0, 30, 25, 22, col);
  a.baies(-14, 14, 11, 1.5, 3, { pas: 5.6, dh: 7.4, lh: 4.2, lw: 2, arc: true });
  a.baies(-14, 14, -11, 1.5, 3, { pas: 5.6, dh: 7.4, lh: 4.2, lw: 2, sens: -1, arc: true });
  a.boite('lisse', 0, 23.6, 0, 31, 0.8, 23, 0xf1e8d4);
  a.croupe('toit', 0, 24.4, 0, 30, 22, 9, ARDOISE, { t: 17, e: 9 });
  a.croupe('toit', 0, 33.4, 0, 17, 9, 4, ARDOISE, { t: 6, e: 3 });
  a.boite('pierre', 0, 37, 0, 5, 4, 3.4, col);
  a.dome('toit', 0, 41, 0, 2.6, 3, ARDOISE, { n: 8, etages: 3 });
  [1, -1].forEach((q) => a.rond('or', 0, 28.5, q * 10.2, 1.5, 1.5, 0.3, 0xe8d9a8, { n: 14 }));
  [-46, 46].forEach((x) => { a.boite('pierre', x, -1, 0, 16, 18, 17, col); a.croupe('toit', x, 17, 0, 17, 18, 8, ARDOISE, { t: 9, e: 6 }); });
}
/** Pavillon d'octroi de Ledoux : petit temple à colonnes. */
function barriere(a, x, z, yaw, i) {
  a.pose(x, z, yaw);
  const e = 0.9 + (i % 3) * 0.12;
  if (i % 3 === 1) {
    a.rond('pierre', 0, -1.5, 0, 9 * e, 9 * e, 9, 0xe2d6bd, { n: 24 });
    for (let k = 0; k < 16; k++) a.rond('pierre', Math.sin((k * Math.PI) / 8) * 11 * e, 0, Math.cos((k * Math.PI) / 8) * 11 * e, 0.6, 0.52, 7.5, 0xeadfc8, { n: 8, dessus: false });
    a.rond('pierre', 0, 7.5, 0, 12 * e, 12 * e, 1.4, 0xe2d6bd, { n: 24 });
    a.rond('pierre', 0, 8.9, 0, 6.5 * e, 6.5 * e, 5, 0xe2d6bd, { n: 20 });
    a.rond('toit', 0, 13.9, 0, 7 * e, 0, 2.2, 0x6b5a4c, { n: 20 });
    return;
  }
  a.boite('pierre', 0, -1.5, 0, 16 * e, 11, 14 * e, 0xe2d6bd);
  for (let k = 0; k < 6; k++) for (const s of [1, -1]) a.rond('pierre', (-7 + k * 2.8) * e, 0, s * 9 * e, 0.65, 0.55, 7.6, 0xeadfc8, { n: 8, dessus: false });
  a.boite('pierre', 0, 7.6, 0, 17 * e, 1.5, 20 * e, 0xe8dcc4);
  a.pignon('toit', 0, 9.5, 0, 20 * e, 17 * e, 3.6, 0x6b5a4c, { mur: 'pierre', murCol: 0xe8dcc4, r: Math.PI / 2 });
}
function montgolfiere(a) {
  a.pose(-1450, -60, 0, 150);
  const n = 20;
  for (let j = 0; j < 18; j++) {
    const f = (t) => (t < 0.45 ? 7.4 * Math.sqrt(1 - (1 - t / 0.45) ** 2) : 2.2 + 5.2 * Math.cos(((t - 0.45) / 0.55) * Math.PI * 0.5));
    const t0 = j / 18;
    const t1 = (j + 1) / 18;
    a.rond('lisse', 0, 21 - t1 * 21, 0, Math.max(0.1, f(t1)), Math.max(0.1, f(t0)), 21 / 18, j === 9 || j === 3 ? 0xd9ae45 : j === 10 ? 0x8c2f2f : 0x2d4f8c, { n, dessus: false });
  }
  for (let k = 0; k < 10; k++) { const q = (k / 10) * Math.PI * 2; a.rond('or', Math.sin(q) * 7.45, 9.6, Math.cos(q) * 7.45, 1.1, 1.1, 0.1, 0xe8c45c, { n: 8 }); }
  a.rond('bois', 0, -3.4, 0, 3, 3, 1.3, 0xb88a4a, { n: 14 });
  for (let k = 0; k < 8; k++) a.boite('bois', Math.sin(k * 0.785) * 2.7, -2.2, Math.cos(k * 0.785) * 2.7, 0.06, 2.6, 0.06, 0x5a4028);
  [-1.4, 1.4].forEach((x) => { a.rond('lisse', x, -2.4, 0, 0.35, 0.25, 1.5, x > 0 ? 0x7a2027 : 0x1f3352, { n: 8 }); a.dome('lisse', x, -0.9, 0, 0.2, 0.3, 0xc99b7c, { n: 8, etages: 3 }); });
}

export function paris1789(lot, { fermiers }) {
  lot('Bastille', (a) => bastille(a, { canons: true }));
  lot('Temple', temple);
  lot('Tuileries', tuileries);
  lot('Chatelet', (a) => { chatelet(a); eglise(a, 295, 635, 2.72, { L: 44, w: 18, h: 16, clocher: 14, fleche: 0 }); });
  lot('Samaritaine', (a) => {
    a.pose(-217, 640, 0.45);
    a.boite('bois', 0, -1.5, 0, 14, 4, 9, 0x6a4a2e);
    a.boite('pierre', 0, 2.5, 0, 13, 9, 8, CLAIR);
    [1, -1].forEach((s) => a.baies(-6, 6, s * 4, 3.4, 2, { pas: 3.2, dh: 4.2, lh: 2.4, sens: s }));
    a.croupe('toit', 0, 11.5, 0, 14, 9, 5, ARDOISE, { t: 7, e: 3 });
    a.boite('lisse', 0, 14, 0, 3, 4, 3, CLAIR);
    a.dome('toit', 0, 18, 0, 1.9, 2.4, ARDOISE, { n: 8, etages: 3 });
    a.rond('or', 0, 15, 1.6, 0.9, 0.9, 0.15, 0xe8c45c, { n: 10 });
  });
  lot('LouisXV', (a) => {
    a.pose(-1741, -245, -0.42);
    a.boite('pierre', 0, 0, 0, 9, 0.9, 11, 0xe8dfcf);
    a.boite('pierre', 0, 0.9, 0, 4.4, 5.6, 6.2, 0xf1eadc);
    for (const [x, z] of [[-2.4, 3.2], [2.4, 3.2], [2.4, -3.2], [-2.4, -3.2]]) { a.rond('metal', x, 0.9, z, 0.55, 0.35, 4.6, 0x4a5b48, { n: 8 }); a.dome('metal', x, 5.4, z, 0.35, 0.5, 0x4a5b48, { n: 8, etages: 3 }); }
    a.boite('metal', 0, 8.2, 0, 1.3, 1.6, 4, 0x4a5b48);
    [[-0.45, 1.5], [0.45, 1.3], [-0.45, -1.5], [0.45, -1.6]].forEach(([x, z]) => a.boite('metal', x, 6.5, z, 0.34, 1.8, 0.4, 0x4a5b48));
    a.boite('metal', 0, 9.3, 2.2, 0.8, 2, 0.9, 0x4a5b48);
    a.boite('metal', 0, 10.4, 2.9, 0.55, 0.6, 1.5, 0x4a5b48);
    a.boite('metal', 0, 9.8, -0.1, 0.9, 1.7, 0.7, 0x4a5b48);
    a.dome('metal', 0, 11.5, -0.1, 0.36, 0.6, 0x4a5b48, { n: 8, etages: 3 });
  });
  lot('Fermiers', (a) => {
    for (let i = 0; i < fermiers.length; i++) {
      const [x0, z0] = fermiers[i];
      const [x1, z1] = fermiers[(i + 1) % fermiers.length];
      const L = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(x1 - x0, z1 - z0);
      if (!(x0 > 2400 && x1 < 2300) && !(Math.abs(x0 + 4080) < 5 && Math.abs(x1 + 4260) < 5)) {
        const n = Math.ceil(L / 30);
        for (let q = 0; q < n; q++) {
          const t = (q + 0.5) / n;
          a.pose(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yaw);
          a.boite('pierre', 0, -3, 0, 0.8, 6.3, L / n + 0.8, 0xcfc3aa);
          a.boite('pierre', 0, 3.2, 0, 1.1, 0.25, L / n + 0.8, 0xb9ac92);
        }
      }
      if (![[1843, -2313], [3716, 1668], [-922, 3236], [-2505, -1858]].some(([x, z]) => Math.hypot(x0 - x, z0 - z) < 260)) barriere(a, x0, z0, yaw + Math.PI / 2, i);
    }
  });
  lot('Montgolfiere', montgolfiere);
  lot('Moulins', (a) => [[-560, -2560, 0.4], [-470, -2620, 0.4], [-700, -2520, 0.3], [-330, -2640, 0.5], [-840, -2440, 0.3], [2700, -1500, 0.4], [2860, -1380, 0.4], [-700, 3560, 0.3], [-1500, 2900, 0.4]].forEach((m) => moulin(a, ...m)));
}
export const PONTS_1789 = [{ a: [-50, 1076, -4, 1003], w: 24, n: 9 }];

// --- 1889 -----------------------------------------------------------------------------------------

const AXE = Math.atan2(658, 656); // de la tour Eiffel vers l'École militaire

function exposition(a) {
  const X = -3694;
  const Z = 556;
  const au = (d, y = null) => a.pose(X + Math.sin(AXE) * d, Z + Math.cos(AXE) * d, AXE, y ?? 0);
  // Galerie des machines : 420 x 115 m, 48 m de haut, sans aucun appui intérieur
  au(762);
  const VERRE = 0xa9c3cc;
  a.boite('metal', 0, 0, 0, 420, 9, 118, 0xb9a684);
  const arc = [];
  for (let i = 0; i <= 12; i++) { const t = -1 + i / 6; arc.push([t * 57.5, 9 + 39 * (1 - Math.abs(t) ** 2.3)]); }
  for (let i = 0; i < 12; i++) {
    const [z0, y0] = arc[i];
    const [z1, y1] = arc[i + 1];
    a.face(i % 5 === 0 ? 'metal' : 'verre', [[-205, y1, z1], [-205, y0, z0], [205, y0, z0], [205, y1, z1]].reverse(), i % 5 === 0 ? 0x8b9ba0 : VERRE);
    for (let f = 0; f <= 20; f++) {
      const x = -205 + f * 20.5;
      a.face('metal', [[x - 0.7, y1 + 0.35, z1], [x - 0.7, y0 + 0.35, z0], [x + 0.7, y0 + 0.35, z0], [x + 0.7, y1 + 0.35, z1]].reverse(), 0x5f7885);
    }
    for (const s of [1, -1]) {
      const p = [[s * 205, 9, z0], [s * 205, 9, z1], [s * 205, y1, z1], [s * 205, y0, z0]];
      a.face('verre', s > 0 ? p.reverse() : p, 0x9bb6c2);
      a.face('metal', (s > 0 ? [[s * 205.3, y0 - 1.6, z0], [s * 205.3, y1 - 1.6, z1], [s * 205.3, y1, z1], [s * 205.3, y0, z0]].reverse() : [[s * 205.3, y0 - 1.6, z0], [s * 205.3, y1 - 1.6, z1], [s * 205.3, y1, z1], [s * 205.3, y0, z0]]), 0x5f7885);
    }
  }
  [1, -1].forEach((s) => { for (let q = -6; q <= 6; q++) a.boite('metal', s * 205.4, 9, q * 8, 0.6, 9 + 39 * (1 - Math.abs((q * 8) / 57.5) ** 2.3) - 9, 0.7, 0x5f7885); a.baies(-52, 52, 210, 1.5, 1, { pas: 9, lw: 5, lh: 5, r: (s * Math.PI) / 2, cadre: 0xd9c08a }); });
  a.baies(-200, 200, 59, 1.5, 1, { pas: 9, lw: 5, lh: 5, cadre: 0xd9c08a });
  // Galeries des expositions diverses, en fer à cheval
  au(618);
  for (let i = 0; i < 9; i++) {
    const x = -180 + i * 45;
    if (Math.abs(x) < 20) continue;
    a.boite('lisse', x, 0, 25, 42, 9, 116, 0xd9c6a0);
    a.berceau('verre', x, 9, 25, 116, 40, 9, 0xb7c6c4, { n: 6, bouts: 'metal', r: Math.PI / 2 });
  }
  a.boite('pierre', 0, 0, -36, 402, 15, 12, 0xeadbb8);
  a.baies(-198, 198, -42, 1.4, 1, { pas: 9, lw: 5.4, lh: 7, sens: -1, arc: true, cadre: 0x7fa3a0 });
  a.boite('lisse', 0, 15, -36, 404, 1.4, 14, 0x4f8d8b);
  for (let i = -5; i <= 5; i++) if (i) { a.boite('lisse', i * 36, 16, -36, 1, 9, 1, 0xf2ead8); drapeau(a, i * 36, 25, -36, i); }
  // Dôme central, 60 m
  a.boite('pierre', 0, 0, -30, 44, 24, 44, 0xead9b2);
  a.baies(-12, 12, -52, 2, 1, { pas: 24, lw: 17, lh: 12, sens: -1, arc: true, cadre: 0xd8b25a });
  [[-20, -50], [20, -50], [20, -10], [-20, -10]].forEach(([x, z]) => { a.boite('pierre', x, 0, z, 7, 32, 7, 0xead9b2); a.dome('or', x, 32, z, 3.8, 6, 0x3f8f8c, { n: 10, etages: 4 }); });
  a.rond('verre', 0, 24, -30, 17.5, 17, 8, 0x8ab4c0, { n: 24 });
  a.dome('metal', 0, 32, -30, 17, 22, 0x4c9a9a, { n: 24, etages: 7, haut: 2 });
  for (let k = 0; k < 12; k++) a.boite('or', Math.sin((k * Math.PI) / 6) * 17.2, 24, -30 + Math.cos((k * Math.PI) / 6) * 17.2, 0.9, 9, 0.9, 0xd8b25a);
  a.rond('or', 0, 53.5, -30, 2.4, 2, 3, 0xd8b25a, { n: 10 });
  a.rond('or', 0, 56.5, -30, 0.6, 0.3, 4.5, 0xd8b25a, { n: 8 });
  [1.8, -1.8].forEach((x) => a.boite('or', x, 58, -30, 3, 2.2, 0.3, 0xe8c45c, x * 0.3)); // ailes de la France distribuant des couronnes
  // Palais des Beaux-Arts et des Arts libéraux, coupoles bleues à 55 m
  for (const s of [-1, 1]) {
    au(395);
    const x = s * 168;
    a.boite('pierre', x, 0, 0, 76, 14, 226, 0xe7d3aa);
    a.berceau('verre', x, 14, 0, 222, 52, 14, 0xb3c7cb, { n: 8, bouts: 'metal', r: Math.PI / 2 });
    a.baies(-110, 110, 38, 1.5, 1, { pas: 8.6, lw: 5.2, lh: 6.8, r: (-s * Math.PI) / 2, px: x, arc: true, cadre: 0x4f8d8b });
    a.boite('lisse', x, 14, 0, 78, 1.2, 228, 0x5a9a97);
    a.boite('pierre', x - s * 16, 0, 0, 50, 25, 50, 0xead9b2);
    a.baies(-20, 20, 41, 2, 1, { pas: 13, lw: 9, lh: 13, r: (-s * Math.PI) / 2, px: x, arc: true, cadre: 0xd8b25a });
    a.rond('lisse', x - s * 16, 25, 0, 17, 16.5, 7, 0xead9b2, { n: 24 });
    a.dome('metal', x - s * 16, 32, 0, 16.5, 19, 0x3f86a0, { n: 24, etages: 7, haut: 1.5 });
    a.rond('or', x - s * 16, 50.5, 0, 1.6, 0.4, 6, 0xd8b25a, { n: 8 });
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([p, q]) => { a.boite('pierre', x - s * 16 + p * 22, 25, q * 22, 5, 7, 5, 0xead9b2); a.dome('metal', x - s * 16 + p * 22, 32, q * 22, 3, 4, 0x3f86a0, { n: 8, etages: 3 }); });
  }
  // Jardin central, fontaine monumentale et kiosques
  au(395);
  a.face('herbe', [[-122, 0.25, 118], [122, 0.25, 118], [122, 0.25, -170], [-122, 0.25, -170]], 0xd8c79f);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
    a.face('herbe', [[s * 62 - 26, 0.33, -112 + i * 46], [s * 62 + 26, 0.33, -112 + i * 46], [s * 62 + 26, 0.33, -152 + i * 46], [s * 62 - 26, 0.33, -152 + i * 46]], 0x6c9147);
    a.rond('lisse', s * 62, 0.3, -132 + i * 46, 5, 4.6, 0.4, [0xc4485a, 0xe0b23c, 0x8a4f9a, 0xd9683a, 0xf0e6ee][i], { n: 14 });
    a.rond('metal', s * 100, 0.3, -132 + i * 46, 4, 4, 4, 0xf0e6d0, { n: 8 });
    a.rond('toit', s * 100, 4.3, -132 + i * 46, 5, 0, 3.6, [0xa8332f, 0x2f6f73, 0xc58a2b, 0x3f5f8c, 0x8c3f63][i], { n: 8 });
  }
  a.rond('pierre', 0, 0.2, 30, 24, 24, 0.9, 0xe8dfcf, { n: 28 });
  a.rond('eau', 0, 1.12, 30, 23, 23, 0.02, 0x4f8ea3, { n: 28 });
  a.rond('pierre', 0, 1, 30, 4, 3, 5, 0xe8dfcf, { n: 10 });
  a.rond('lisse', 0, 6, 30, 0.9, 0.2, 9, 0xeaf4f7, { n: 8 });
  for (let k = 0; k < 14; k++) a.rond('lisse', Math.sin(k * 0.449) * 13, 1.1, 30 + Math.cos(k * 0.449) * 13, 0.35, 0.1, 5, 0xeaf4f7, { n: 6 });
  a.boite('eau', 0, 0.3, -70, 22, 0.35, 120, 0x4f8ea3);
  // Pavillons nationaux au pied de la tour
  au(150);
  [[-150, 30, 0xb0563a, 0xe8d6b0], [150, 20, 0x2f7f86, 0xead9b2], [-190, 95, 0xc99a3a, 0xd98f5c], [190, 95, 0x7d3a4a, 0xf0e2c4], [-120, 105, 0x4a7a4f, 0xe2cfa4], [120, 105, 0x3f5f8c, 0xe8d0b0]].forEach(([x, z, t, m], i) => {
    a.boite('pierre', x, 0, z, 30, 10, 22, m);
    a.baies(x - 14, x + 14, z - 11, 1.4, 1, { pas: 5, lw: 2.6, lh: 4.6, sens: -1, arc: true });
    a.baies(x - 14, x + 14, z + 11, 1.4, 1, { pas: 5, lw: 2.6, lh: 4.6, arc: true });
    if (i % 2) { a.dome('metal', x, 10, z, 9, 11, t, { n: 16, etages: 5 }); [-12, 12].forEach((p) => { a.rond('pierre', x + p, 0, z - 9, 1.6, 1.3, 20, m, { n: 8 }); a.dome('metal', x + p, 20, z - 9, 1.9, 3, t, { n: 8, etages: 3 }); }); } else a.croupe('toit', x, 10, z, 31, 23, 9, t, { t: 10 });
    drapeau(a, x, 26, z, i);
  });
  // Ville du Caire, le long de l'avenue de Suffren
  au(330);
  for (let i = 0; i < 7; i++) { a.boite('lisse', -232, 0, -90 + i * 17, 13, 8 + (i % 3) * 3, 15, [0xe9d9b8, 0xdcc49a, 0xf0e5cc][i % 3]); a.boite('bois', -224.8, 4.5, -90 + i * 17, 1.8, 3, 5, 0x6b4a2e); }
  a.boite('lisse', -232, 0, 38, 6, 24, 6, 0xe9d9b8); a.rond('lisse', -232, 24, 38, 2.4, 2, 8, 0xe9d9b8, { n: 10 }); a.dome('metal', -232, 32, 38, 2.3, 4, 0x4c9a8a, { n: 10, etages: 4 });
}
function drapeau(a, x, y, z, i) {
  a.boite('lisse', x, y - 4, z, 0.16, 9, 0.16, 0xf2ead8);
  [[0x1f3f8c], [0xf4f1ea], [0xb32430]].forEach(([c], k) => a.boite('lisse', x + 0.65 + k * 1.1, y + 2.6, z, 1.1, 2.2, 0.06, c, 0));
  void i;
}

function trocadero(a) {
  a.pose(-4168, 137, AXE);
  // Face à la Seine et à la tour Eiffel (+z)
  const col = 0xe3cfa2;
  const RAYE = 0xc58f5e;
  for (let k = 0; k < 7; k++) a.rond('pierre', 0, k * 4, 0, 29 - (k > 5 ? 1 : 0), 29 - (k > 5 ? 1 : 0), 4, k % 2 ? RAYE : col, { n: 28, a0: -Math.PI / 2, a1: Math.PI / 2, dessus: k === 6 });
  a.boite('pierre', 0, 0, -12, 58, 32, 26, col);
  for (let k = 0; k < 9; k++) for (let e = 0; e < 2; e++) {
    const q = -1.35 + k * 0.3375;
    a.baies(-2, 2, 29.1, 4 + e * 11, 1, { pas: 4, lw: 3.6, lh: 6.2, r: q, arc: true, cadre: 0xf1e8d4 });
  }
  a.rond('toit', 0, 28, 0, 30, 6, 15, 0x6d7b80, { n: 28 });
  a.rond('or', 0, 43, 0, 5, 3.6, 6, 0xd8c08a, { n: 14 });
  a.rond('toit', 0, 49, 0, 4, 0.2, 5, 0x6d7b80, { n: 14 });
  // Deux tours de 82 m, inspirées de la Giralda
  [-34, 34].forEach((x) => {
    for (let k = 0; k < 12; k++) a.boite('pierre', x, k * 5, -14, 10.5, 5, 10.5, k % 2 ? RAYE : col);
    [0, 1, 2, 3].forEach((r) => a.baies(-4.4, 4.4, 5.25, 10, 7, { pas: 4.4, lw: 1.7, lh: 4, dh: 7, r: (r * Math.PI) / 2, px: x, pz: -14, arc: true, cadre: null }));
    a.boite('lisse', x, 60, -14, 13, 1.6, 13, 0xf1e8d4);
    a.boite('pierre', x, 61.6, -14, 8.4, 9, 8.4, col);
    [0, 1, 2, 3].forEach((r) => a.baies(-3.6, 3.6, 4.2, 62.6, 1, { pas: 3.6, lw: 1.8, lh: 5, r: (r * Math.PI) / 2, px: x, pz: -14, arc: true, cadre: null, k: 'lisse', col: 0x2a2320 }));
    a.dome('or', x, 70.6, -14, 4.2, 6.4, 0xcaa24a, { n: 14, etages: 5 });
    a.rond('or', x, 76.8, -14, 0.8, 0.1, 5.4, 0xe0bf62, { n: 6 });
  });
  // Ailes courbes de 200 m qui embrassent les jardins
  for (const s of [-1, 1]) {
    const R = 185;
    const n = 9;
    let av = null;
    for (let k = 0; k <= n; k++) {
      const q = (k / n) * 1.08;
      const p = [s * (40 + Math.sin(q) * R * 0.98), -10 + (1 - Math.cos(q)) * R * 0.95];
      if (av) {
        const L = Math.hypot(p[0] - av[0], p[1] - av[1]);
        const r = Math.atan2(-(p[1] - av[1]), p[0] - av[0]);
        const m = [(p[0] + av[0]) / 2, (p[1] + av[1]) / 2];
        a.boite('pierre', m[0], -1, m[1], L + 1.5, 13, 15, k % 2 ? col : 0xdcc797, r);
        const av2 = s > 0 ? 1 : -1;
        a.baies(-L / 2, L / 2, 7.5 * av2, 1.6, 1, { pas: 4.6, lw: 3, lh: 5.6, r, px: m[0], pz: m[1], arc: true, sens: av2, k: 'lisse', col: 0x3a2f28, cadre: 0xf1e8d4 });
        a.croupe('toit', m[0], 12, m[1], L + 2.4, 16.4, 4.6, 0x6d7b80, { t: L + 2.4, r });
      }
      if (k === n || k === 0) { a.boite('pierre', p[0], -1, p[1], 20, 18, 20, col); a.croupe('toit', p[0], 17, p[1], 21, 21, 9, 0x6d7b80, { t: 5, e: 5 }); }
      av = p;
    }
  }
  // Cascade et bassin
  for (let k = 0; k < 7; k++) { a.boite('pierre', 0, -1.4 * k - 3, 42 + k * 11, 24 - k, 3.4, 11, 0xe8dfcf); a.boite('eau', 0, -1.4 * k + 0.42, 42 + k * 11, 17, 0.1, 11, 0x7fb3c4); }
}

function palaisIndustrie(a) {
  a.pose(-2345, -318, Math.atan2(911, -1917) - Math.PI / 2 + Math.PI);
  const col = 0xe6d8ba;
  // Long côté parallèle aux Champs-Élysées
  a.boite('pierre', 0, -1, 0, 250, 19, 106, col);
  for (const s of [1, -1]) a.baies(-124, 124, s * 53, 1.5, 2, { pas: 7.4, lw: 4.2, lh: 5, dh: 8.6, sens: s, arc: true });
  for (const s of [1, -1]) a.baies(-52, 52, 125, 1.5, 2, { pas: 7.4, lw: 4.2, lh: 5, dh: 8.6, r: (s * Math.PI) / 2, arc: true });
  a.boite('lisse', 0, 18, 0, 252, 1.2, 108, 0xf1e8d4);
  a.berceau('verre', 0, 19, 0, 236, 48, 17, 0xaec4cb, { n: 10, bouts: 'verre' });
  [36, -36].forEach((z) => a.berceau('verre', 0, 19, z, 236, 24, 9, 0xaec4cb, { n: 8, bouts: 'verre' }));
  for (let i = 0; i <= 16; i++) a.berceau('metal', -118 + i * 14.75, 19.1, 0, 0.9, 48.6, 17.3, 0x6b8390, { n: 10 });
  for (const s of [1, -1]) { a.boite('pierre', 0, -1, s * 54, 44, 29, 12, col); a.baies(-9, 9, s * 60, 2, 1, { pas: 18, lw: 13, lh: 12, sens: s, arc: true, cadre: 0xf1e8d4 }); a.boite('lisse', 0, 28, s * 54, 46, 1.4, 14, 0xf1e8d4); a.boite('pierre', 0, 29.4, s * 54, 9, 5, 5, CLAIR); }
  [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => { a.boite('pierre', x * 122, -1, z * 50, 22, 24, 18, col); a.croupe('toit', x * 122, 23, z * 50, 23, 19, 7, ARDOISE, { t: 8, e: 6 }); });
}

function halles(a) {
  // Pavillons de fer et de verre de Baltard : six à l'est, quatre à l'ouest
  const F = 0x51636b;
  const L = [];
  for (let i = 0; i < 5; i++) for (const j of [0, 1]) L.push([-86 + i * 56 + (i > 1 ? 16 : 0), 94 + j * 62]);
  a.pose(56, 172, -0.2, 0);
  L.forEach(([x, z]) => {
    const [px, pz] = [x - 30, z - 124];
    const [X, Z] = a.monde(px, pz);
    const y = sol(X, Z);
    a.Y = y;
    a.boite('pierre', px, -1.5, pz, 50, 3.8, 54, 0xb98f6b);
    a.boite('verre', px, 2.3, pz, 49, 6.2, 53, 0x7f949b);
    for (let k = 0; k <= 8; k++) { [27, -27].forEach((q) => a.rond('metal', px - 25 + k * 6.25, 0, pz + q, 0.3, 0.3, 8.6, F, { n: 6, dessus: false })); [25, -25].forEach((q) => a.rond('metal', px + q, 0, pz - 27 + k * 6.75, 0.3, 0.3, 8.6, F, { n: 6, dessus: false })); }
    a.croupe('toit', px, 8.5, pz, 53, 57, 5.5, 0x8d9ba2, { t: 26, e: 30 });
    a.boite('verre', px, 13.6, pz, 26, 3.6, 30, 0x8fa5ad);
    a.croupe('toit', px, 17.2, pz, 28, 32, 5, 0x8d9ba2, { t: 9, e: 12 });
    a.boite('verre', px, 22, pz, 9, 1.7, 12, 0x8fa5ad);
    a.croupe('toit', px, 23.7, pz, 11, 14, 2.6, 0x8d9ba2, { t: 1, e: 4 });
  });
  // Rue couverte entre les pavillons
  a.pose(56, 172, -0.2);
  a.berceau('verre', 4, 13, 1, 290, 11, 4.5, 0x9fb2b8, { n: 6 });
}

function sacreCoeurChantier(a) {
  a.pose(-139, -2591, 0.02);
  const B = 0xf4f1ea;
  a.boite('pierre', 0, -4, 0, 34, 20, 62, B);
  a.boite('pierre', 0, -4, 4, 56, 17, 26, B);
  a.rond('pierre', 0, -4, -31, 17, 17, 18, B, { n: 14, a0: Math.PI / 2, a1: Math.PI * 1.5 });
  for (const s of [1, -1]) a.baies(-28, 28, 17, 4, 1, { pas: 9, lw: 3, lh: 7, r: (s * Math.PI) / 2, arc: true, cadre: null });
  a.rond('pierre', 0, 16, 2, 12, 12, 7, B, { n: 20 });
  a.boite('pierre', 0, -4, 35, 30, 17, 10, B);
  [-9, 0, 9].forEach((x) => a.boite('lisse', x, 0, 40.1, 5, 9, 0.3, 0x2a2623));
  // Échafaudages de bois, treuils et baraques
  const P = 0x9a7347;
  for (let i = -3; i <= 3; i++) for (const s of [1, -1]) for (const [r, d] of [[0, 1], [1, 0]]) {
    const u = (i * 15) / 3;
    a.boite('bois', r ? s * 15 : u, 14, d ? 2 + s * 15 : 2 + u, 0.35, 26, 0.35, P);
  }
  for (let y = 18; y < 40; y += 5.4) { [15, -15].forEach((q) => { a.boite('bois', 0, y, 2 + q, 31, 0.3, 1.4, P); a.boite('bois', q, y, 2, 1.4, 0.3, 31, P); }); }
  for (let i = -4; i <= 4; i++) a.boite('bois', i * 3.6, -2, 47, 0.3, 24, 0.3, P);
  for (let y = 3; y < 22; y += 5) a.boite('bois', 0, y, 47, 30, 0.3, 1.6, P);
  a.boite('bois', 11, 40, 2, 0.5, 11, 0.5, P);
  a.boite('bois', 5, 50, 2, 17, 0.5, 0.5, P);
  a.boite('bois', -3, 41, 2, 0.08, 9, 0.08, 0x2b2118);
  for (let i = 0; i < 6; i++) a.boite('bois', -52 + i * 5, 0, 38 + (i % 2) * 7, 4.4, 3, 5, 0x7a5a3c);
}

function thiers(a, pts) {
  // Rempart de terre et de pierre en dents de scie, doublé d'un fossé
  const [cx, cz] = [-150, 700];
  const P = pts.map(([x, z]) => { const L = Math.hypot(x - cx, z - cz); return [x + ((x - cx) / L) * 130, z + ((z - cz) / L) * 130]; });
  for (let i = 0; i < P.length; i++) {
    const [x0, z0] = P[i];
    const [x1, z1] = P[(i + 1) % P.length];
    if ((x0 < -5200 && x1 < -5200 && z0 > 1500 !== z1 > 1500) || (x0 > 3600 && z0 > 2600 && x1 < 2600)) continue;
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(L / 370));
    const u = [(x1 - x0) / L, (z1 - z0) / L];
    const o = Math.sign((x0 - cx) * -u[1] + (z0 - cz) * u[0]) || 1;
    const N = [-u[1] * o, u[0] * o];
    const au = (t, d) => [x0 + u[0] * t + N[0] * d, z0 + u[1] * t + N[1] * d];
    for (let q = 0; q < n; q++) {
      const l = L / n;
      const t = q * l;
      const T = [au(t, 0), au(t + l * 0.24, 0), au(t + l * 0.3, 42), au(t + l * 0.5, 74), au(t + l * 0.7, 42), au(t + l * 0.76, 0), au(t + l, 0)];
      for (let k = 0; k < T.length - 1; k++) {
        const [A, B] = [T[k], T[k + 1]];
        const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
        const s = Math.hypot(B[0] - A[0], B[1] - A[1]);
        a.pose(m[0], m[1], Math.atan2(B[0] - A[0], B[1] - A[1]));
        a.boite('pierre', 0, -4, 0, 3, 10, s + 2, 0xb8a98a);
        a.boite('herbe', -o * 5, -4, 0, 9, 10.6, s + 1, 0x7a8a4c);
      }
    }
  }
}

function courDesComptes(a) {
  // Palais d'Orsay incendié en 1871 : des murs envahis par la végétation, à la place de la future gare
  a.pose(-1351, 387, -0.33);
  const col = 0xb7a78c;
  const ouvert = (x, z, w, r) => { a.boite('pierre', x, -1, z, w, 20, 1.6, col, r); [1, -1].forEach((s) => a.baies(-w / 2 + 1, w / 2 - 1, s * 0.8, 2, 2, { pas: 6.4, lw: 3, lh: 5.2, dh: 8.6, r, px: x, pz: z, arc: true, sens: s, k: 'lisse', col: 0x2f2a24, cadre: null })); };
  ouvert(0, 36, 150, 0);
  ouvert(0, -36, 150, 0);
  ouvert(75, 0, 72, Math.PI / 2);
  ouvert(-75, 0, 72, Math.PI / 2);
  ouvert(20, 0, 72, Math.PI / 2);
  ouvert(-20, 0, 72, Math.PI / 2);
  for (let i = 0; i < 40; i++) a.rond('herbe', -68 + ((i * 37) % 136), 0, -30 + ((i * 23) % 60), 1.6, 0.3, 2 + (i % 5), 0x5f7a3c, { n: 6 });
}

export function paris1889(lot, { marechaux }) {
  lot('Exposition', exposition);
  lot('Trocadero', trocadero);
  lot('Industrie', palaisIndustrie);
  lot('Halles', halles);
  lot('SacreCoeurChantier', sacreCoeurChantier);
  lot('CourDesComptes', courDesComptes);
  lot('Thiers', (a) => thiers(a, marechaux));
  lot('Moulins', (a) => [[-560, -2560, 0.4], [-700, -2520, 0.3]].forEach((m) => moulin(a, ...m)));
}

/** Bateaux de l'époque, qui suivent la Seine. */
export function bateau(siecle) {
  const a = new Atelier(() => 0);
  a.pose(0, 0, 0, 0);
  const coque = (L, w, h, col, k = 'bois') => {
    const n = 8;
    const W = (t) => (w / 2) * Math.min(1, 1.35 * Math.sin(Math.PI * Math.min(0.97, Math.max(0.03, t))) ** 0.55);
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const [z0, z1] = [(t0 - 0.5) * L, (t1 - 0.5) * L];
      const e = (t) => h + 0.9 * Math.abs(t - 0.5) ** 2 * 4;
      a.face(k, [[W(t0), -0.4, z0], [W(t1), -0.4, z1], [W(t1), e(t1), z1], [W(t0), e(t0), z0]].reverse(), col);
      a.face(k, [[-W(t0), -0.4, z0], [-W(t1), -0.4, z1], [-W(t1), e(t1), z1], [-W(t0), e(t0), z0]], col);
      a.face(k, [[-W(t0), h * 0.7, z0], [-W(t1), h * 0.7, z1], [W(t1), h * 0.7, z1], [W(t0), h * 0.7, z0]], 0x8a6a48);
    }
  };
  if (siecle === 1889) {
    coque(30, 5, 1.5, 0xf0ece2, 'lisse');
    a.boite('lisse', 0, 1.1, -1, 3.8, 2.1, 18, 0xf4efe4);
    a.baies(-9, 9, 1.95, 1.8, 1, { pas: 1.8, lw: 1.2, lh: 1, r: Math.PI / 2, pz: -1, cadre: null });
    a.baies(-9, 9, 1.95, 1.8, 1, { pas: 1.8, lw: 1.2, lh: 1, r: -Math.PI / 2, pz: -1, cadre: null });
    a.boite('bois', 0, 3.2, -1, 4.6, 0.18, 20, 0xb0895a);
    a.rond('metal', 0, 3.2, 1.5, 0.5, 0.45, 4.2, 0x1f2022, { n: 10 });
    a.rond('metal', 0, 6, 1.5, 0.52, 0.52, 0.7, 0xa83232, { n: 10 });
    a.boite('lisse', 0, 3.4, -8, 0.05, 3, 0.05, 0xf2ead8);
  } else {
    coque(siecle === 1420 ? 12 : 17, siecle === 1420 ? 3 : 4, 1.1, 0x5f452c);
    a.boite('bois', 0, 0.8, -1, 2, 1.2, 5, siecle === 1420 ? 0xb59a63 : 0x9c7b4d);
    a.rond('bois', 0, 0.7, 2.2, 0.12, 0.08, siecle === 1420 ? 7 : 9, 0x4a3524, { n: 6 });
    a.face('lisse', [[-2.2, 2.6, 2.4], [2.2, 2.6, 2.4], [1.9, 6.6, 2.4], [-1.9, 6.6, 2.4]], 0xe9e0c9);
    a.face('lisse', [[2.2, 2.6, 2.35], [-2.2, 2.6, 2.35], [-1.9, 6.6, 2.35], [1.9, 6.6, 2.35]], 0xe9e0c9);
    a.rond('lisse', 0.5, 0.8, -4.4, 0.26, 0.2, 1.3, 0x7a2b2b, { n: 7 });
    a.dome('lisse', 0.5, 2.1, -4.4, 0.16, 0.26, 0xc99b7c, { n: 7, etages: 3 });
  }
  return a.fini('Bateau');
}
export { Atelier, matieres, sol };
