import { PARCS } from './parcs-liste.js';

/**
 * ============================================================================
 * TERRAIN DE LA BALADE À VÉLO : ce qui arrête vraiment le vélo
 * Murs des immeubles (data/paris-osm-buildings.bin), rives (data/paris-osm-water.bin),
 * grilles des squares (data/parcs/) et voitures garées. Tout le reste est ouvert :
 * chaussées, rues piétonnes, trottoirs, places et passages.
 * Les mêmes contours servent à dessiner la mini-carte.
 * ============================================================================
 */

const CASE = 50;
const RAYON = 0.5; // demi-largeur du cycliste

// Monuments dessinés à la main : contours OpenStreetMap simplifiés [x, z, x, z…]
const MONUMENTS_MURS = [
  [554.6, 671.5, 553.2, 667.6, 554.2, 662.6, 558.1, 658.9, 557.5, 657.9, 581.1, 618.8, 587.6, 614.6, 592.6, 615.5, 658.5, 651.7, 662.3, 655.1, 663.5, 659.1, 663.6, 662.0, 649.2, 701.2, 642.1, 704.6, 563.9, 675.9, 563.6, 674.6, 557.1, 673.8],
  [544.8, 408.5, 487.0, 387.6, 534.3, 255.5, 530.1, 254.0, 534.1, 242.6, 538.5, 244.2, 537.4, 247.1, 539.1, 247.8, 545.3, 231.2, 601.4, 250.2],
  [565.6, 856.6, 548.1, 849.9, 549.6, 844.9, 540.0, 841.3, 507.4, 829.4, 504.5, 834.6, 493.9, 830.2, 489.7, 828.9, 489.2, 829.7, 487.8, 828.1, 492.1, 815.7, 495.1, 816.0, 500.4, 802.7, 504.2, 791.2, 498.6, 789.4, 504.5, 777.3, 503.3, 776.2, 510.9, 757.9, 511.5, 753.9, 512.4, 753.9, 513.0, 749.9, 513.9, 749.9, 514.9, 744.3, 516.2, 744.2, 519.3, 732.2, 519.7, 731.0, 524.7, 732.9, 532.7, 712.3, 533.6, 708.2, 531.4, 706.5, 537.1, 693.8, 570.1, 707.4, 595.5, 716.2, 596.2, 715.4, 612.9, 721.3, 613.4, 722.3, 602.3, 751.8, 605.7, 753.1, 605.8, 754.4, 584.4, 810.3, 579.6, 826.7, 578.5, 827.8, 575.5, 826.3, 568.8, 847.8, 567.1, 848.8, 566.0, 851.9, 567.1, 852.3],
];

/** Pavillons de la place des Vosges, comme dans paris-world.js (passages du Roi et de la Reine ouverts). */
function mursVosges() {
  const murs = [];
  const c = Math.cos(-0.23);
  const s = Math.sin(-0.23);
  const monde = (x, z) => [1504 + x * c + z * s, 863 - x * s + z * c];
  [[0, 72.6, -72, 71, true], [Math.PI, 67.4, -71, 72, true], [Math.PI / 2, 69, -73, 55, false], [-Math.PI / 2, 71, -55, 73, false]].forEach(([rot, dist, debut, fin, passage]) => {
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    const milieu = (debut + fin) / 2;
    const parts = passage ? [[debut, milieu - 3.3], [milieu + 3.3, fin]] : [[debut, fin]];
    parts.forEach(([a, b]) => {
      murs.push([[a, 0], [b, 0], [b, 13.5], [a, 13.5]].flatMap(([x, z]) => monde(x * cr + (z + dist) * sr, -x * sr + (z + dist) * cr)));
    });
  });
  return murs;
}

/** Lit les contours d'un fichier : tableau de { r: [anneaux], b: [x0, z0, x1, z1] } rangé par cases. */
function range(polygones) {
  const cases = new Map();
  for (const p of polygones) {
    const [x0, z0, x1, z1] = p.b;
    for (let a = Math.floor(x0 / CASE); a <= Math.floor(x1 / CASE); a++) {
      for (let b = Math.floor(z0 / CASE); b <= Math.floor(z1 / CASE); b++) {
        const k = a * 4096 + b;
        const l = cases.get(k);
        if (l) l.push(p);
        else cases.set(k, [p]);
      }
    }
  }
  return cases;
}
function polygone(anneaux, eau = false) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const r = anneaux[0];
  for (let i = 0; i < r.length; i += 2) {
    if (r[i] < b[0]) b[0] = r[i];
    if (r[i] > b[2]) b[2] = r[i];
    if (r[i + 1] < b[1]) b[1] = r[i + 1];
    if (r[i + 1] > b[3]) b[3] = r[i + 1];
  }
  return { r: anneaux, b, eau, vu: 0 };
}
function lit(buffer, taille, eau) {
  const view = new DataView(buffer);
  const n = view.getUint32(4, true);
  const sommets = view.getUint32(8, true);
  let anneaux = 0;
  for (let i = 0; i < n; i++) anneaux += view.getUint8(16 + i * taille);
  let o = 16 + n * taille;
  const comptes = new Uint16Array(buffer, o, anneaux);
  o += anneaux * 2;
  const q = new Int16Array(buffer, o, sommets * 2);
  const liste = [];
  let k = 0;
  let v = 0;
  for (let i = 0; i < n; i++) {
    const r = [];
    for (let j = view.getUint8(16 + i * taille); j > 0; j--) {
      const c = comptes[k++];
      const a = new Float32Array(c * 2);
      for (let m = 0; m < c * 2; m++) a[m] = q[v * 2 + m] * 0.5;
      v += c;
      if (c > 2) r.push(a);
    }
    if (r.length) liste.push(polygone(r, eau));
  }
  return liste;
}

function dansPolygone(p, x, z) {
  if (x < p.b[0] || x > p.b[2] || z < p.b[1] || z > p.b[3]) return false;
  let dedans = false;
  for (const r of p.r) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) dedans = !dedans;
    }
  }
  return dedans;
}

export function createTerrain({ buildingsBuf, waterBuf }) {
  const immeubles = range([...lit(buildingsBuf, 8, false), ...[...MONUMENTS_MURS, ...mursVosges()].map((r) => polygone([Float32Array.from(r)]))]);
  const eaux = waterBuf ? lit(waterBuf, 12, true) : [];
  const caseEaux = range(eaux);
  const grilles = [];
  const squares = [];
  let passe = 0;

  // Grands bâtiments absents du fichier des immeubles, relevés par scripts/carte-ville/19_murs_velo.py
  fetch('./data/velo-murs.json?v=20261229n').then((res) => (res.ok ? res.json() : null)).then((d) => {
    if (!d?.murs) return;
    for (const [cle, l] of range(d.murs.map((r) => polygone([Float32Array.from(r, (v) => v / 10)])))) {
      if (immeubles.has(cle)) immeubles.get(cle).push(...l);
      else immeubles.set(cle, l);
    }
    proche.x = Infinity;
    api.version++;
  }).catch(() => {});

  function autour(cases, x, z, rayon) {
    passe++;
    const liste = [];
    for (let a = Math.floor((x - rayon) / CASE); a <= Math.floor((x + rayon) / CASE); a++) {
      for (let b = Math.floor((z - rayon) / CASE); b <= Math.floor((z + rayon) / CASE); b++) {
        for (const p of cases.get(a * 4096 + b) || []) {
          if (p.vu === passe) continue;
          p.vu = passe;
          liste.push(p);
        }
      }
    }
    return liste;
  }

  // Grilles et allées du square, chargées quand on s'en approche
  const demandes = new Set();
  function chargeSquares(x, z) {
    for (const p of PARCS) {
      if (demandes.has(p.id) || Math.hypot(p.x - x, p.z - z) > p.r + 700) continue;
      demandes.add(p.id);
      squares.push({ x: p.x, z: p.z, r: p.r, nom: p.nom, tris: null });
      const s = squares[squares.length - 1];
      fetch(`./data/parcs/${p.id}.json`).then((res) => (res.ok ? res.json() : null)).then((d) => {
        if (!d?.sol) return;
        s.tris = d.sol.length ? { pts: d.sol[0].map((v) => v / 10), idx: d.sol[1] } : null;
        for (const g of [...(d.grilles || []), ...(d.murs || [])]) if (Array.isArray(g) && g.length > 3) grilles.push(g.map((v) => v / 10));
        proche.x = Infinity;
        api.version++;
      }).catch(() => {});
    }
  }

  // Segments proches, relevés une fois tous les 6 m
  const proche = { x: Infinity, z: 0, segs: [], immeubles: [], garees: [] };
  function releve(x, z, network) {
    if (Math.hypot(x - proche.x, z - proche.z) < 6) return;
    chargeSquares(x, z);
    Object.assign(proche, { x, z, segs: [], garees: [], immeubles: autour(immeubles, x, z, 14) });
    const ajoute = (r, ferme, eau) => {
      const n = r.length / 2;
      for (let i = ferme ? 0 : 1, j = ferme ? n - 1 : 0; i < n; j = i++) {
        const s = [r[j * 2], r[j * 2 + 1], r[i * 2], r[i * 2 + 1], eau];
        if (Math.min(s[0], s[2]) < x + 14 && Math.max(s[0], s[2]) > x - 14 && Math.min(s[1], s[3]) < z + 14 && Math.max(s[1], s[3]) > z - 14) proche.segs.push(s);
      }
    };
    for (const p of proche.immeubles) for (const r of p.r) ajoute(r, true, false);
    for (const p of autour(caseEaux, x, z, 14)) for (const r of p.r) ajoute(r, true, true);
    for (const g of grilles) ajoute(g, false, false);
    // Mêmes places occupées que dans circulation.js
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const p of network.parked.get(`${Math.floor(x / 120) + a},${Math.floor(z / 120) + b}`) || []) {
          const h = (p.i * 7919) % 101;
          if (h < 20 || (p.kind === 3 && h < 70) || p.kind === 1 || p.kind === 2) continue;
          if (Math.abs(p.x - x) < 14 && Math.abs(p.z - z) < 14) proche.garees.push(p);
        }
      }
    }
  }

  /** Repousse le cercle du vélo hors d'une voiture orientée. */
  function horsVoiture(out, c, long, large) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    const dx = out.x - c.x;
    const dz = out.z - c.z;
    const av = dx * s + dz * k;
    const co = dx * k - dz * s;
    const ex = long + 0.35 - Math.abs(av);
    const ey = large + 0.35 - Math.abs(co);
    if (ex <= 0 || ey <= 0) return;
    const [nx, nz, d] = ey < ex ? [k * Math.sign(co || 1), -s * Math.sign(co || 1), ey] : [s * Math.sign(av || 1), k * Math.sign(av || 1), ex];
    Object.assign(out, { x: out.x + nx * d, z: out.z + nz * d, nx, nz, choc: true });
  }

  /** Déplace le vélo vers (x, z) en le gardant hors des obstacles. pont : l'eau n'arrête plus ; pont.haut : les murs non plus, le parapet suffit. */
  function deplace(x, z, avant, network, voitures, pont) {
    releve(x, z, network);
    const out = { x, z, nx: 0, nz: 0, choc: false };
    // En balade tranquille (voitures = null), le vélo suit déjà sa file à côté des places de stationnement
    if (voitures && !pont) for (const p of proche.garees) horsVoiture(out, p, 2.15, 0.9);
    for (const c of voitures || []) if (c.alive && Math.abs(c.y - avant.y) < 2.4 && Math.abs(c.x - x) < 8 && Math.abs(c.z - z) < 8) horsVoiture(out, c, c.half, 0.85);
    for (let tour = 0; tour < 3; tour++) {
      let pire = null;
      for (const s of proche.segs) {
        if (pont && (s[4] || pont.haut)) continue;
        const dx = s[2] - s[0];
        const dz = s[3] - s[1];
        const f = Math.max(0, Math.min(1, ((out.x - s[0]) * dx + (out.z - s[1]) * dz) / (dx * dx + dz * dz || 1)));
        const ex = out.x - s[0] - dx * f;
        const ez = out.z - s[1] - dz * f;
        const d = Math.hypot(ex, ez);
        if (d < RAYON && (!pire || d < pire.d)) pire = { d, ex, ez };
      }
      if (!pire) break;
      const d = pire.d || 1e-6;
      out.x += (pire.ex / d) * (RAYON - pire.d + 0.002);
      out.z += (pire.ez / d) * (RAYON - pire.d + 0.002);
      Object.assign(out, { nx: pire.ex / d, nz: pire.ez / d, choc: true });
    }
    // Coincé contre un angle, ou passé derrière un mur : on ne bouge pas
    if (out.choc && !pont?.haut && !dansMur(avant.x, avant.z) && (dansMur(out.x, out.z) || Math.hypot(out.x - avant.x, out.z - avant.z) > 1.2)) Object.assign(out, { x: avant.x, z: avant.z });
    return out;
  }
  const dansMur = (x, z) => autour(immeubles, x, z, 0.1).some((p) => dansPolygone(p, x, z));
  const dansEau = (x, z) => autour(caseEaux, x, z, 0.1).some((p) => dansPolygone(p, x, z));

  const api = {
    version: 0, deplace, dansMur, dansEau, squares, eaux, grilles,
    releve,
    immeublesAutour: (x, z, r) => autour(immeubles, x, z, r),
  };
  return api;
}
