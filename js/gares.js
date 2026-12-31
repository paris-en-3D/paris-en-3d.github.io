import * as THREE from 'three';
import { getParisElevation as sol } from './paris-data.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * ============================================================================
 * LES GARES : façades, halles vitrées, voies, quais, et des trains qui arrivent et repartent
 * Emprises, voies et heurtoirs relevés sur la BD TOPO de l'IGN (data/gares.json).
 * Paris est posé à plat ici : les trains disparaissent donc sous le premier pont, comme en vrai
 * à Saint-Lazare (place de l'Europe), à l'Est (rue La Fayette) ou au Nord (boulevard de la Chapelle).
 * Axes d'une gare : +z vers le parvis, -z vers les voies, x de gauche à droite quand on tourne le dos aux voies.
 * ============================================================================
 */
const hasard = (n) => { const s = Math.sin(n * 91.7 + 4.3) * 43758.5453; return s - Math.floor(s); };
const VOITURE = 20;

/** Livrées : [caisse, bande], longueur en voitures (motrices comprises). */
const LIVREES = {
  tgv: [0xdfe2e6, 0x9a1b3f, 10], eurostar: [0xe9ebee, 0x1b3f94, 10], ter: [0xd3d9de, 0x1d6fb5, 6], idf: [0xf1f3f4, 0x27a3dd, 6],
  nomad: [0xe7ebee, 0x26436f, 7], intercites: [0xcfd4d8, 0x4b3a7c, 9],
};
const GARES = {
  nord: { nom: 'GARE DU NORD', livrees: ['eurostar', 'tgv', 'ter', 'tgv', 'eurostar', 'idf'], halle: -192 },
  est: { nom: 'GARE DE L’EST', livrees: ['tgv', 'tgv', 'ter', 'tgv', 'idf'], halle: -84 },
  lazare: { nom: 'GARE SAINT-LAZARE', livrees: ['nomad', 'idf', 'idf', 'nomad'], halle: -225 },
  lyon: { nom: 'GARE DE LYON', livrees: ['tgv', 'tgv', 'tgv', 'ter'], halle: -196 },
  austerlitz: { nom: 'GARE D’AUSTERLITZ', livrees: ['intercites', 'ter', 'intercites'], halle: -275 },
  montparnasse: { nom: 'GARE MONTPARNASSE', livrees: ['tgv', 'tgv', 'ter'], halle: 0, entree: 318 },
};

function toile(l, h, dessine, repete = true) {
  const t = document.createElement('canvas');
  t.width = l;
  t.height = h;
  dessine(t.getContext('2d'));
  const c = new THREE.CanvasTexture(t);
  if (repete) { c.wrapS = THREE.RepeatWrapping; c.wrapT = THREE.RepeatWrapping; }
  c.colorSpace = THREE.SRGBColorSpace;
  c.anisotropy = 8;
  return c;
}
/** Ballast, traverses et rails ; la largeur de la texture couvre une voie de 3,8 m, sa hauteur 2,4 m. */
const carteVoie = () => toile(128, 128, (c) => {
  c.fillStyle = '#6f675c';
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) {
    const v = 70 + hasard(i) * 75;
    c.fillStyle = `rgba(${v + 14},${v + 6},${v - 4},0.55)`;
    c.fillRect(hasard(i + 0.3) * 128, hasard(i + 0.6) * 128, 3, 3);
  }
  c.fillStyle = '#8b857b';
  for (let j = 0; j < 4; j++) c.fillRect(20, j * 32 + 9, 88, 13);
  for (const x of [38, 86]) {
    c.fillStyle = '#4a3a2e';
    c.fillRect(x - 3, 0, 9, 128);
    c.fillStyle = '#c9ccd0';
    c.fillRect(x, 0, 3, 128);
  }
});
const cartePierre = () => toile(256, 256, (c) => {
  c.fillStyle = '#b5a888';
  c.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 8; j++) for (let i = -1; i < 5; i++) {
    const v = 206 + hasard(i * 7 + j * 13) * 22;
    c.fillStyle = `rgb(${v},${v - 12},${v - 38})`;
    c.fillRect(i * 64 + (j % 2) * 32 + 1, j * 32 + 1, 62, 30);
  }
});
const carteArdoise = () => toile(128, 128, (c) => {
  for (let j = 0; j < 8; j++) for (let i = -1; i < 9; i++) {
    const v = 84 + hasard(i * 3 + j * 17) * 26;
    c.fillStyle = `rgb(${v - 6},${v + 2},${v + 14})`;
    c.fillRect(i * 16 + (j % 2) * 8, j * 16, 15, 15);
  }
});
const carteVerriere = () => toile(128, 128, (c) => {
  c.fillStyle = '#b9d2dc';
  c.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(255,255,255,${0.1 + hasard(i) * 0.25})`; c.fillRect(i * 32, hasard(i + 5) * 64, 32, 64); }
  c.fillStyle = '#3d4a52';
  for (let i = 0; i < 4; i++) c.fillRect(i * 32, 0, 3, 128);
  c.fillRect(0, 0, 128, 4);
});

/** Volumes rangés par matière, fondus à la fin : une gare ne coûte que quelques appels de dessin. */
function chantier(relief = false) {
  const lots = {};
  const M = new THREE.Matrix4();
  const met = (lot, g) => { (lots[lot] ||= []).push(g); };
  const pose = (lot, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.clearGroups();
    if (relief) y += sol(x, z);
    g.applyMatrix4(M.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    met(lot, g);
  };
  /** Boîte posée sur y, texture en mètres. */
  const boite = (lot, l, h, p, x, y, z, ry = 0, pas = 6) => {
    const g = new THREE.BoxGeometry(l, h, p);
    const q = g.attributes.position; const n = g.attributes.normal;
    for (let i = 0; i < q.count; i++) g.attributes.uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? q.getZ(i) : q.getX(i)) / pas, (Math.abs(n.getY(i)) > 0.5 ? q.getZ(i) : q.getY(i)) / pas);
    pose(lot, g, x, y + h / 2, z, ry);
  };
  /** Triangles bruts : [[x,y,z,u,v], …]. */
  const tris = (lot, P) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => p.slice(0, 3)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((p) => [p[3] ?? p[0] / 6, p[4] ?? p[1] / 6]), 2));
    g.computeVertexNormals();
    met(lot, g);
  };
  return {
    lots, pose, boite, tris,
    /** Mur percé d'arcades vitrées, tourné vers +z. arcs : [centre, demi-largeur, bas, hauteur des piédroits]. */
    mur(l, h, x, y, z, arcs, ep = 1.1, vitre = 'vitre') {
      const s = new THREE.Shape([[-l / 2, 0], [l / 2, 0], [l / 2, h], [-l / 2, h]].map((p) => new THREE.Vector2(...p)));
      for (const [cx, r, bas, pied, plat] of arcs) {
        const t = new THREE.Path();
        t.moveTo(cx - r, bas);
        t.lineTo(cx - r, bas + pied);
        if (plat) t.lineTo(cx + r, bas + pied);
        else t.absarc(cx, bas + pied, r, Math.PI, 0, true);
        t.lineTo(cx + r, bas);
        t.lineTo(cx - r, bas);
        s.holes.push(t);
      }
      const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false, curveSegments: 14 });
      for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) / 6, g.attributes.uv.getY(i) / 6);
      pose('pierre', g, x, y, z - ep);
      for (const [cx, r, bas, pied, plat] of arcs) {
        const haut = pied + (plat ? 0 : r);
        pose(vitre, new THREE.PlaneGeometry(r * 2, haut), x + cx, y + bas + haut / 2, z - ep * 0.7);
        const n = Math.max(1, Math.round(r / 1.1));
        for (let i = 1; i < n * 2; i++) {
          const u = -r + (i * r) / n;
          const top = plat ? pied : pied + Math.sqrt(Math.max(0, r * r - u * u));
          boite('fer', 0.12, top, 0.12, x + cx + u, y + bas, z - ep * 0.62);
        }
        for (let k = 2.6; k < haut - 0.6; k += 2.6) {
          const w = k < pied || plat ? r : Math.sqrt(Math.max(0, r * r - (k - pied) ** 2));
          boite('fer', w * 2, 0.12, 0.12, x + cx, y + bas + k, z - ep * 0.62);
        }
        if (!plat) pose('blanc', new THREE.TorusGeometry(r + 0.18, 0.2, 5, 16, Math.PI), x + cx, y + bas + pied, z + 0.02);
      }
    },
    corniche(l, p, x, y, z) {
      boite('blanc', l + 0.7, 0.45, p + 0.7, x, y, z);
      boite('blanc', l + 1.3, 0.35, p + 1.3, x, y + 0.45, z);
    },
    /** Toit à quatre pans. */
    comble(l, p, h, x, y, z, retrait = 0.36, lot = 'ardoise') {
      const a = l / 2; const b = p / 2; const c = Math.max(0.2, a - Math.min(a, b) * retrait * 2); const d = Math.max(0.2, b - Math.min(a, b) * retrait * 2);
      const B = [[-a, y, b], [a, y, b], [a, y, -b], [-a, y, -b]].map(([i, j, k]) => [x + i, j, z + k]);
      const T = [[-c, y + h, d], [c, y + h, d], [c, y + h, -d], [-c, y + h, -d]].map(([i, j, k]) => [x + i, j, z + k]);
      const P = [];
      for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; P.push(B[i], B[n], T[n], B[i], T[n], T[i]); }
      P.push(T[0], T[1], T[2], T[0], T[2], T[3]);
      tris(lot, P.map(([i, j, k]) => [i, j, k, (i + k) / 5, j / 5 + k / 9]));
    },
    /** Fronton triangulaire plein. */
    fronton(l, h, x, y, z, ep = 1) {
      const s = new THREE.Shape([[-l / 2, 0], [l / 2, 0], [0, h]].map((p) => new THREE.Vector2(...p)));
      const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false });
      for (let i = 0; i < g.attributes.uv.count; i++) g.attributes.uv.setXY(i, g.attributes.uv.getX(i) / 6, g.attributes.uv.getY(i) / 6);
      pose('pierre', g, x, y, z - ep);
      const a = Math.atan2(h, l / 2); const c = Math.hypot(h, l / 2);
      for (const e of [-1, 1]) pose('blanc', new THREE.BoxGeometry(c + 0.6, 0.55, ep + 0.8), x + (e * l) / 4, y + h / 2 + 0.2, z - ep / 2, 0, 0, -e * a);
    },
    horloge(r, x, y, z, ry = 0) {
      const a = (rayon, ep, lot, d) => pose(lot, new THREE.CylinderGeometry(rayon, rayon, ep, 24).rotateX(Math.PI / 2), x + Math.sin(ry) * d, y, z + Math.cos(ry) * d, ry);
      a(r * 1.18, 0.4, 'or', 0);
      a(r, 0.4, 'cadran', 0.08);
      for (const [l, ang] of [[0.55, 0.9], [0.8, -0.5]]) {
        const g = new THREE.BoxGeometry(r * 0.09, r * l, 0.06).translate(0, (r * l) / 2, 0.34).rotateZ(ang);
        pose('fer', g, x, y, z, ry);
      }
    },
    statue(x, y, z, h = 3) {
      pose('blanc', new THREE.CylinderGeometry(h * 0.13, h * 0.21, h * 0.7, 7), x, y + h * 0.35, z);
      pose('blanc', new THREE.SphereGeometry(h * 0.12, 7, 6), x, y + h * 0.82, z);
      pose('blanc', new THREE.BoxGeometry(h * 0.5, h * 0.13, h * 0.16), x, y + h * 0.6, z);
    },
    /** Nef vitrée : profil en arc ou en bâtière, fermes de métal, poteaux, pignon vitré côté voies. */
    nef(x0, x1, z0, z1, h0, h1, { arc = true, pas = 12, pignon = true, poteaux = true, avant = false } = {}) {
      const cx = (x0 + x1) / 2; const r = (x1 - x0) / 2; const n = arc ? 12 : 4;
      const F = Array.from({ length: n + 1 }, (_, i) => {
        const t = -1 + (2 * i) / n;
        return arc ? [cx - r * Math.cos((i * Math.PI) / n), h0 + (h1 - h0) * Math.sin((i * Math.PI) / n)] : [cx + r * t, h0 + (h1 - h0) * (1 - Math.abs(t))];
      });
      const P = []; let u = 0;
      for (let i = 0; i < n; i++) {
        const [a, ya] = F[i]; const [b, yb] = F[i + 1]; const d = Math.hypot(b - a, yb - ya);
        const q = [[a, ya, z0, u / 6, z0 / 6], [b, yb, z0, (u + d) / 6, z0 / 6], [b, yb, z1, (u + d) / 6, z1 / 6], [a, ya, z1, u / 6, z1 / 6]];
        P.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        u += d;
      }
      tris('verriere', P);
      const L = z0 - z1; const m = Math.max(1, Math.round(L / pas));
      for (let k = 0; k <= m; k++) {
        const z = z0 - (k * L) / m;
        for (let i = 0; i < n; i++) {
          const [a, ya] = F[i]; const [b, yb] = F[i + 1]; const d = Math.hypot(b - a, yb - ya);
          pose('fer', new THREE.BoxGeometry(d + 0.1, 0.5, 0.3), (a + b) / 2, (ya + yb) / 2 - 0.25, z, 0, 0, Math.atan2(yb - ya, b - a));
        }
        if (!arc) pose('fer', new THREE.BoxGeometry(r * 2, 0.16, 0.16), cx, h0 + 0.1, z);
        if (poteaux) for (const x of [x0, x1]) { boite('fer', 0.4, h0, 0.4, x, 0, z); boite('fer', 0.8, 0.5, 0.8, x, h0 - 0.5, z); }
      }
      boite('fer', 1.6, 0.7, L, cx, h1 - 0.05, (z0 + z1) / 2);
      for (const x of [x0, x1]) boite('fer', 0.5, 0.6, L, x, h0 - 0.2, (z0 + z1) / 2);
      for (const z of [pignon ? z1 : null, avant ? z0 : null]) {
        if (z === null) continue;
        const G = [];
        const bas = h0 - 1.6;
        for (let i = 0; i < n; i++) {
          const [a, ya] = F[i]; const [b, yb] = F[i + 1];
          G.push([a, bas, z, a / 6, bas / 6], [b, bas, z, b / 6, bas / 6], [b, yb, z, b / 6, yb / 6], [a, bas, z, a / 6, bas / 6], [b, yb, z, b / 6, yb / 6], [a, ya, z, a / 6, ya / 6]);
        }
        tris('verriere', G);
        boite('fer', r * 2, 0.5, 0.5, cx, bas - 0.25, z);
      }
    },
  };
}

/** Façade de Hittorff (1864) : grand pavillon à verrière en éventail, ailes à arcades, statues des villes. */
function gareNord(c) {
  const Z = 6;
  c.mur(48, 25, 0, 0, Z, [[0, 9.6, 0.4, 9.4], [-17.2, 4.6, 0.4, 9.4], [17.2, 4.6, 0.4, 9.4]], 2.2);
  c.fronton(48, 9.5, 0, 25.4, Z, 2.2);
  c.corniche(48, 2.2, 0, 24.6, Z - 1.1);
  for (const x of [-23, -11.8, 11.8, 23]) { c.boite('pierre', 2.6, 24.6, 1.2, x, 0, Z + 0.6); c.boite('blanc', 3.1, 0.9, 1.7, x, 21.6, Z + 0.6); c.statue(x, 25.6, Z + 0.2, 4); }
  c.statue(0, 35.2, Z - 0.8, 5.2);
  for (const x of [-15, 15]) c.statue(x, 30, Z - 0.8, 3.6);
  c.horloge(1.5, 0, 28.6, Z + 0.1);
  c.boite('pierre', 46, 25, 12, 0, 0, Z - 8.4);
  c.tris('ardoise', [[-24, 25, Z - 2, 0, 0], [0, 34.5, Z - 2, 0, 4], [0, 34.5, -30, 6, 4], [-24, 25, Z - 2, 0, 0], [0, 34.5, -30, 6, 4], [-24, 25, -30, 6, 0], [24, 25, Z - 2, 0, 0], [0, 34.5, -30, 6, 4], [0, 34.5, Z - 2, 0, 4], [24, 25, Z - 2, 0, 0], [24, 25, -30, 6, 0], [0, 34.5, -30, 6, 4]]);
  for (const s of [-1, 1]) {
    const arcs = Array.from({ length: 6 }, (_, i) => [-16.5 + i * 6.6, 2.1, 0.4, 5.4]);
    c.mur(40, 16.5, s * 44, 0, Z - 2, arcs);
    for (let i = 0; i < 6; i++) c.boite('vitre', 2.2, 2.6, 0.2, s * 44 - 16.5 + i * 6.6, 11, Z - 1.98);
    for (let i = 0; i <= 6; i++) c.boite('blanc', 0.8, 15.6, 0.5, s * 44 - 19.8 + i * 6.6, 0, Z - 1.9);
    c.boite('pierre', 40, 16.5, 13, s * 44, 0, Z - 9.7);
    c.corniche(40, 14, s * 44, 16.3, Z - 9);
    c.comble(40, 13, 4.4, s * 44, 17, Z - 9);
    // Pavillons d'angle à fronton
    c.mur(16, 21, s * 71.5, 0, Z, [[0, 4.2, 0.4, 7.4]]);
    c.boite('pierre', 16, 21, 15, s * 71.5, 0, Z - 8.7);
    c.corniche(16, 16, s * 71.5, 20.6, Z - 8);
    c.fronton(16, 4.4, s * 71.5, 21.4, Z, 16);
    c.boite('vitre', 6, 3, 0.2, s * 71.5, 14.6, Z + 0.02);
    c.statue(s * 71.5, 25.8, Z - 0.6, 3.6);
  }
  c.nef(-19, 19, -8, -192, 15, 31, { arc: false });
  c.nef(-41, -19, -8, -192, 11, 21, { arc: false });
  c.nef(19, 41, -8, -192, 11, 21, { arc: false });
  c.nef(-61, -41, -8, -192, 10, 16, { arc: false, pas: 16 });
  c.nef(41, 75, -14, -192, 11, 20, { pas: 16 });
  c.enseigne(26, 1.7, 0, 22.4, Z + 0.08);
}

/** Deux pavillons jumeaux à grande demi-rosace (1849 et 1931), aile centrale et péristyle. */
function gareEst(c) {
  for (const s of [-1, 1]) {
    const x = s * 57;
    c.mur(31, 22, x, 0, -17, [-11, -5.5, 0, 5.5, 11].map((u) => [u, 1.9, 0.4, 4]), 1.6);
    c.mur(31, 14, x, 9.6, -16.6, [[0, 10.2, 1, 0.6]], 1.2);
    // Rayons de la rosace
    for (let k = 1; k < 9; k++) { const a = (k * Math.PI) / 9; c.pose('blanc', new THREE.BoxGeometry(10, 0.22, 0.22).translate(5, 0, 0).rotateZ(a), x, 11.3, -17.1); }
    c.pose('blanc', new THREE.TorusGeometry(4.4, 0.2, 5, 16, Math.PI), x, 11.3, -17.1);
    c.fronton(31, 7.6, x, 23.6, -16.6, 1.6);
    c.corniche(31, 2, x, 8.6, -17.2);
    c.boite('pierre', 30.6, 23.4, 41, x, 0, -39.4);
    const y = 23.4;
    c.tris('ardoise', [[x - 15.6, y, -17.6, 0, 0], [x, y + 7.6, -17.6, 0, 3], [x, y + 7.6, -60, 8, 3], [x - 15.6, y, -17.6, 0, 0], [x, y + 7.6, -60, 8, 3], [x - 15.6, y, -60, 8, 0], [x + 15.6, y, -17.6, 0, 0], [x, y + 7.6, -60, 8, 3], [x, y + 7.6, -17.6, 0, 3], [x + 15.6, y, -17.6, 0, 0], [x + 15.6, y, -60, 8, 0], [x, y + 7.6, -60, 8, 3]]);
    c.statue(x, 31.4, -17.4, 4);
    for (const u of [-15, 15]) { c.boite('blanc', 1.6, 23.6, 1, x + u, 0, -16.6); c.statue(x + u, 24.6, -16.8, 2.8); }
    // Ailes extérieures
    c.mur(23, 18, s * 85, 0, -19, [-7.6, -2.6, 2.6, 7.6].map((u) => [u, 1.6, 0.4, 3.6]));
    for (const u of [-7.6, -2.6, 2.6, 7.6]) for (const k of [7.6, 12.2]) c.boite('vitre', 1.7, 2.8, 0.2, s * 85 + u, k, -18.98);
    c.boite('pierre', 23, 18, 40, s * 85, 0, -40.2);
    c.corniche(23, 41, s * 85, 17.8, -39.6);
    c.comble(23, 40, 4.6, s * 85, 18.6, -39.6);
  }
  // Aile centrale en retrait, sous la grande cour
  const arcs = Array.from({ length: 13 }, (_, i) => [-36 + i * 6, 2, 0.4, 4.4]);
  c.mur(80, 14.5, 0, 0, -3, arcs, 1.4);
  for (let i = 0; i < 13; i++) c.boite('vitre', 2.2, 2.8, 0.2, -36 + i * 6, 9.4, -2.98);
  for (let i = 0; i <= 13; i++) c.boite('blanc', 0.7, 13.8, 0.5, -39 + i * 6, 0, -2.9);
  c.boite('pierre', 80, 14.5, 56, 0, 0, -32.4);
  c.corniche(80, 57, 0, 14.3, -31.6);
  c.comble(80, 57, 4, 0, 15.1, -31.6, 0.5, 'verriere');
  c.boite('pierre', 14, 5, 1.2, 0, 15, -3.6);
  c.fronton(14, 2.6, 0, 20, -3, 1.2);
  c.horloge(1.7, 0, 17.6, -2.9);
  c.enseigne(24, 1.6, 0, 7.6, -2.2);
  c.nef(-100, 102, -60, -84, 7, 12, { arc: false, pas: 12, avant: true });
}

/** Longue façade de Juste Lisch (1889), pavillons à combles hauts et horloges, salle des pas perdus, halles. */
function gareLazare(c) {
  const f = new THREE.Matrix4().makeRotationY(0.188 - 0.507).setPosition(-8 * Math.cos(0.507) - 20 * Math.sin(0.507), 0, -8 * Math.sin(0.507) + 20 * Math.cos(0.507));
  const debut = Object.fromEntries(Object.entries(c.lots).map(([k, l]) => [k, l.length]));
  const travees = (x, n, p, z) => {
    c.mur(n * p, 21, x, 0, z, Array.from({ length: n }, (_, i) => [-((n - 1) * p) / 2 + i * p, 1.9, 0.4, 4.6]));
    for (let i = 0; i < n; i++) {
      const u = x - ((n - 1) * p) / 2 + i * p;
      for (const [y, h] of [[9, 3.6], [14.6, 3]]) { c.boite('vitre', 2, h, 0.2, u, y, z + 0.02); c.boite('blanc', 2.7, 0.35, 0.5, u, y + h + 0.2, z + 0.1); c.boite('blanc', 2.5, 0.25, 0.5, u, y - 0.4, z + 0.1); }
      c.boite('ardoise', 2, 2.2, 1.6, u, 21.8, z - 1.4);
      c.boite('vitre', 1.2, 1.5, 0.2, u, 22.1, z - 0.55);
    }
    for (let i = 0; i <= n; i++) c.boite('blanc', 0.7, 20.6, 0.45, x - (n * p) / 2 + i * p, 0, z + 0.1);
  };
  for (const s of [-1, 1]) {
    travees(s * 44, 12, 5.4, 0);
    c.boite('pierre', 65, 21, 16, s * 44, 0, -9.1);
    c.corniche(65, 17, s * 44, 20.8, -8.6);
    c.comble(65, 17, 6, s * 44, 21.6, -8.6, 0.3);
  }
  for (const x of [-88, 0, 88]) {
    const l = x ? 24 : 24;
    c.mur(l, 25, x, 0, 2.4, [[-7, 2.5, 0.4, 5], [0, 2.5, 0.4, 5], [7, 2.5, 0.4, 5]], 1.4);
    for (const u of [-7, 0, 7]) for (const [y, h] of [[10.4, 4.4], [17.6, 3.4]]) { c.boite('vitre', 2.8, h, 0.2, x + u, y, 2.42); c.boite('blanc', 3.5, 0.4, 0.6, x + u, y + h + 0.2, 2.5); }
    for (const u of [-11.2, -3.6, 3.6, 11.2]) c.boite('blanc', 1, 24.6, 0.7, x + u, 0, 2.5);
    c.boite('pierre', l, 25, 20, x, 0, -9);
    c.corniche(l, 21, x, 24.8, -8);
    c.comble(l, 20, 11, x, 25.6, -8, 0.24);
    c.boite('pierre', 7, 6, 1.6, x, 25.6, 1.4);
    c.fronton(8, 2.2, x, 31.6, 2.4, 1.6);
    c.horloge(1.9, x, 28.7, 2.35);
  }
  c.enseigne(30, 1.7, 0, 22.4, 2.55);
  c.boite('pierre', 200, 13, 25, 0, 0, -30);
  c.nef(-99, 99, -18, -43, 13, 20, { arc: false, pas: 14, pignon: false, poteaux: false });
  for (const [k, l] of Object.entries(c.lots)) l.slice(debut[k] || 0).forEach((g) => g.applyMatrix4(f));
  // Halles en bâtière, dans l'axe des voies ; elles commencent derrière la façade, qui est de biais
  const arriere = (x) => -52 + (x + 8) * 0.33;
  for (let i = 0; i < 5; i++) {
    const a = -84 + i * 32.4;
    c.nef(a, a + 32.4, Math.min(arriere(a), arriere(a + 32.4)) + 2, -222, 11, 20.5, { arc: false, pas: 14 });
  }
}

/** Marius Toudoire (1900) : grandes arcades, combles, et la tour de l'horloge de 67 m. */
function gareLyon(c) {
  const Z = 14;
  c.mur(92, 19, 8, 0, Z, Array.from({ length: 7 }, (_, i) => [-37.8 + i * 12.6, 4.7, 0.4, 7.6]), 2);
  for (let i = 0; i <= 7; i++) { c.boite('blanc', 1.7, 18.6, 1.2, 8 - 44.1 + i * 12.6, 0, Z + 0.4); c.statue(8 - 44.1 + i * 12.6, 20.4, Z - 0.2, 2.8); }
  c.corniche(92, 22, 8, 18.7, Z - 10);
  c.boite('pierre', 92, 19, 20, 8, 0, Z - 12);
  for (let i = 0; i < 7; i++) {
    const x = 8 - 37.8 + i * 12.6;
    c.boite('pierre', 6, 5.4, 1.4, x, 19.5, Z - 0.9);
    c.boite('vitre', 2.8, 3, 0.2, x, 20.6, Z - 0.1);
    c.fronton(6.6, 1.8, x, 24.9, Z - 0.1, 1.4);
  }
  c.comble(92, 21, 9, 8, 19.5, Z - 11, 0.3);
  for (const x of [-38, 54]) {
    c.boite('pierre', 14, 24, 21, x, 0, Z - 9.6);
    for (const u of [-3.4, 3.4]) for (const y of [3, 9.5, 16]) c.boite('vitre', 2.4, 4, 0.2, x + u, y, Z + 0.92);
    c.corniche(14, 21, x, 23.8, Z - 9.6);
    c.comble(14, 21, 10, x, 24.6, Z - 9.6, 0.26);
  }
  c.enseigne(24, 1.7, 8, 16.6, Z + 0.15);
  // Buffet « Le Train Bleu » et cour des taxis
  c.mur(42, 17, -60, 0, 4, [-15, -9, -3, 3, 9, 15].map((u) => [u, 2, 0.4, 5]));
  for (const u of [-15, -9, -3, 3, 9, 15]) c.boite('vitre', 2.6, 4.4, 0.2, -60 + u, 10, 4.02);
  c.boite('pierre', 42, 17, 60, -60, 0, -27.2);
  c.corniche(42, 61, -60, 16.8, -26.6);
  c.comble(42, 60, 5, -60, 17.6, -26.6);
  // Tour de l'horloge
  const tx = 65; const tz = 13;
  c.boite('pierre', 10.4, 45, 10.4, tx, 0, tz);
  for (const y of [8, 17, 26, 35]) { c.boite('blanc', 11, 0.5, 11, tx, y, tz); for (const [dx, dz] of [[0, 5.22], [0, -5.22], [5.22, 0], [-5.22, 0]]) c.boite('vitre', dx ? 0.1 : 1.6, 4, dx ? 1.6 : 0.1, tx + dx, y + 2.2, tz + dz); }
  for (const dx of [-5, 5]) for (const dz of [-5, 5]) c.boite('blanc', 1.1, 45, 1.1, tx + dx, 0, tz + dz);
  c.boite('blanc', 12.6, 1.2, 12.6, tx, 44.4, tz);
  c.boite('pierre', 9.8, 10.6, 9.8, tx, 45.6, tz);
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; c.horloge(3.2, tx + Math.sin(a) * 4.95, 50.6, tz + Math.cos(a) * 4.95, a); }
  c.boite('blanc', 11.6, 1, 11.6, tx, 56, tz);
  c.comble(10.6, 10.6, 5.4, tx, 57, tz, 0.28, 'zinc');
  c.pose('zinc', new THREE.CylinderGeometry(1.7, 2.2, 2.4, 8), tx, 63.4, tz);
  c.pose('zinc', new THREE.ConeGeometry(2, 2.6, 8), tx, 65.8, tz);
  c.pose('or', new THREE.CylinderGeometry(0.06, 0.16, 2.4, 6), tx, 68, tz);
  c.nef(-9, 28, -8, -196, 12, 25);
  c.nef(28, 65, -8, -196, 12, 25);
}

/** Grande halle de Louis Sévène (1869), 51 m d'une seule portée ; le bâtiment du quai est celui du plan. */
function gareAusterlitz(c) {
  c.nef(-26, 26, -14, -275, 13, 31, { arc: false, pas: 12, avant: true });
  for (const s of [-1, 1]) {
    c.mur(56, 13, s * 0, 0, 200, []); // remplacé juste après par les bas-côtés
    c.lots.pierre.pop();
    const n = 40;
    for (let i = 0; i < n; i++) {
      const z = -17 - i * 6.45;
      c.boite('pierre', 1.4, 12, 2.2, s * 27.4, 0, z);
      c.boite('vitre', 0.3, 6.4, 4.2, s * 27.3, 3.4, z - 3.2);
      c.boite('pierre', 1, 3.4, 4.3, s * 27.4, 0, z - 3.2);
    }
    c.boite('pierre', 1.4, 2.6, 260, s * 27.4, 10.4, -145);
    c.boite('blanc', 2, 0.5, 261, s * 27.4, 13, -145);
  }
  c.enseigne(30, 2, 0, 11.6, -13.6);
}

const BATIMENTS = { nord: gareNord, est: gareEst, lazare: gareLazare, lyon: gareLyon, austerlitz: gareAusterlitz, montparnasse: () => {} };

/** Ruban posé le long d'une ligne ; renvoie les triangles [x, y, z, u, v]. */
function ruban(L, demi, y, P, u0 = 0, u1 = 1, pas = 2.4, decal = 0) {
  let s = 0;
  const N = L.length / 2;
  const cote = [];
  for (let i = 0; i < N; i++) {
    const a = Math.max(0, i - 1); const b = Math.min(N - 1, i + 1);
    const dx = L[b * 2] - L[a * 2]; const dz = L[b * 2 + 1] - L[a * 2 + 1]; const d = Math.hypot(dx, dz) || 1;
    if (i) s += Math.hypot(L[i * 2] - L[i * 2 - 2], L[i * 2 + 1] - L[i * 2 - 1]);
    const nx = -dz / d; const nz = dx / d; const h = typeof demi === 'function' ? demi(i) : demi;
    const Y = y + sol(L[i * 2], L[i * 2 + 1]);
    cote.push([[L[i * 2] + nx * (decal - h), Y, L[i * 2 + 1] + nz * (decal - h), u0, s / pas], [L[i * 2] + nx * (decal + h), Y, L[i * 2 + 1] + nz * (decal + h), u1, s / pas]]);
  }
  for (let i = 1; i < N; i++) {
    const [a, b] = cote[i - 1]; const [c, d] = cote[i];
    P.push(a, b, c, b, d, c);
  }
  return cote;
}
function geoTris(P, monte = false) {
  const p = new Float32Array(P.length * 3); const u = new Float32Array(P.length * 2);
  P.forEach((q, i) => { p.set([q[0], q[1], q[2]], i * 3); u.set([q[3], q[4]], i * 2); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
  if (monte) { const n = new Float32Array(P.length * 3); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); } else g.computeVertexNormals();
  return g;
}

/** Une ligne avec abscisse : point(s) dans [x, z]. */
function ligne(L) {
  const at = [0];
  for (let i = 2; i < L.length; i += 2) at.push(at[at.length - 1] + Math.hypot(L[i] - L[i - 2], L[i + 1] - L[i - 1]));
  const long = at[at.length - 1];
  return {
    long,
    point(s, out) {
      let k = 1;
      while (k < at.length - 1 && at[k] < s) k++;
      const t = (s - at[k - 1]) / (at[k] - at[k - 1] || 1); // au-delà du bout : prolongée tout droit
      out.x = L[k * 2 - 2] + (L[k * 2] - L[k * 2 - 2]) * t;
      out.z = L[k * 2 - 1] + (L[k * 2 + 1] - L[k * 2 - 1]) * t;
      return out;
    },
  };
}

/** Caisse d'une voiture (ou motrice au nez effilé, vers -z) : caisse, bande, détails et vitres. */
function voiture(motrice) {
  const profil = [[-1.42, 1.0], [-1.46, 2.6], [-1.3, 3.5], [-0.8, 3.95], [0.8, 3.95], [1.3, 3.5], [1.46, 2.6], [1.42, 1.0]];
  const long = VOITURE - 0.7;
  const sections = motrice ? [[-long / 2, 0.42, 0.34], [-long / 2 + 0.7, 0.66, 0.5], [-long / 2 + 2, 0.86, 0.72], [-long / 2 + 4.6, 1, 1], [long / 2, 1, 1]] : [[-long / 2, 1, 1], [long / 2, 1, 1]];
  const lisse = (y0, y1, ep, z0 = null, z1 = null) => {
    const P = [];
    const pts = profil.filter(([, y]) => y >= y0 - 0.01 && y <= y1 + 0.01);
    const S = sections.filter(([z]) => (z0 === null || z >= z0 - 0.01) && (z1 === null || z <= z1 + 0.01));
    const an = S.map(([z, kx, ky]) => pts.map(([x, y]) => [x * kx * ep, 0.75 + (y - 0.75) * ky, z]));
    for (let i = 1; i < an.length; i++) for (let j = 1; j < pts.length; j++) { const [a, b, c, d] = [an[i - 1][j - 1], an[i - 1][j], an[i][j], an[i][j - 1]]; P.push(a, b, c, a, c, d); }
    for (const [A, sens] of [[an[0], 1], [an[an.length - 1], -1]]) for (let j = 1; j < A.length - 1; j++) P.push(...(sens > 0 ? [A[0], A[j + 1], A[j]] : [A[0], A[j], A[j + 1]]));
    return geoTris(P.map((p) => [...p, 0, 0]));
  };
  const caisse = lisse(1, 4, 1);
  const col = (g, c) => { const k = new THREE.Color(c); const n = g.index ? g.toNonIndexed() : g; const t = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < t.length; i += 3) k.toArray(t, i); n.setAttribute('color', new THREE.BufferAttribute(t, 3)); return n; };
  const b = (l, h, p, x, y, z) => new THREE.BoxGeometry(l, h, p).translate(x, y + h / 2, z);
  const z0 = motrice ? -long / 2 + 4.8 : -long / 2 + 0.1;
  const lb = long / 2 - 0.1 - z0;
  const bande = mergeGeometries([b(2.98, 0.55, lb, 0, 1.12, z0 + lb / 2), ...(motrice ? [b(2.3, 0.3, 2.4, 0, 1.1, -long / 2 + 3.3)] : [])]);
  const D = [col(b(2.3, 0.35, lb, 0, 3.85, z0 + lb / 2), 0x767d84)];
  for (const z of [-6.5, 6.5]) { D.push(col(b(2.3, 0.55, 3, 0, 0.3, z), 0x24272b)); for (const u of [-1, 1]) for (const x of [-0.75, 0.75]) D.push(col(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 10).rotateZ(Math.PI / 2).translate(x, 0.62, z + u), 0x3a3d41)); }
  D.push(col(b(2.2, 0.5, 8, 0, 0.5, 0), 0x3b4046));
  if (motrice) D.push(col(b(0.1, 1, 1.6, 0, 4.1, 5), 0x4a4f55), col(b(1.6, 0.08, 0.3, 0, 5.05, 5), 0x4a4f55));
  else for (const z of [-long / 2 + 1.4, long / 2 - 1.4]) D.push(col(b(3, 2.1, 0.9, 0, 1.3, z), 0x8d959c));
  const V = [];
  if (motrice) V.push(b(1.9, 0.7, 0.9, 0, 2.62, -long / 2 + 3.15).rotateX(0));
  const de = motrice ? 6.6 : -long / 2 + 2.6;
  if (!motrice) for (let z = de; z < long / 2 - 2.4; z += 2.05) V.push(b(3.0, 0.82, 1.6, 0, 2.08, z + 0.8));
  else V.push(b(3.0, 0.6, 0.8, 0, 2.3, -long / 2 + 5.6));
  return { caisse, bande, details: mergeGeometries(D), vitres: mergeGeometries(V.map((g) => g.toNonIndexed())) };
}

/** Coupe les caisses au droit du pont : au-delà, le train est sous la rue. */
const COUPE = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aCoupe;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z = clamp(transformed.z, aCoupe.x, aCoupe.y);');
};

export async function buildGares(scene, { eco = false } = {}) {
  const rep = await fetch('./data/gares.json?v=20261231a');
  if (!rep.ok) return null;
  const donnees = await rep.json();
  const root = new THREE.Group();
  root.name = 'Gares';
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {
    pierre: std({ map: cartePierre(), roughness: 0.9 }),
    blanc: std({ color: 0xddd3bd, roughness: 0.85 }),
    ardoise: std({ map: carteArdoise(), roughness: 0.7, side: THREE.DoubleSide }),
    zinc: std({ color: 0x8b98a1, roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }),
    verriere: std({ map: carteVerriere(), roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.66, side: THREE.DoubleSide, depthWrite: false, emissive: 0xffd9a0, emissiveIntensity: 0 }),
    vitre: std({ color: 0x31434f, roughness: 0.15, metalness: 0.3, emissive: 0xffc987, emissiveIntensity: 0 }),
    fer: std({ color: 0x3f5058, roughness: 0.6, metalness: 0.35 }),
    or: std({ color: 0xc9a14a, roughness: 0.35, metalness: 0.6 }),
    cadran: std({ color: 0xf6f1e2, roughness: 0.5, emissive: 0xfff0cc, emissiveIntensity: 0 }),
  };
  const quai = std({ color: 0xa9a49a, roughness: 0.92, side: THREE.DoubleSide });
  const lisere = std({ color: 0xf0ede4, roughness: 0.8 });
  const lampe = std({ color: 0xf7efdc, emissive: 0xffe2b0, emissiveIntensity: 0 });
  const voie = std({ map: carteVoie(), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const voieHaute = voie.clone();
  voieHaute.polygonOffsetFactor = -4;
  voieHaute.polygonOffsetUnits = -4;

  // --- Tout le réseau à l'air libre, dans la ville entière --------------------------------------
  const voies = new THREE.Group();
  voies.name = 'GaresVoies';
  root.add(voies);
  {
    const paves = new Map();
    for (const [n, ...l] of donnees.reseau) {
      const L = l.map((v) => v / 10);
      const cle = `${Math.floor(L[0] / 2500)},${Math.floor(L[1] / 2500)}`;
      if (!paves.has(cle)) paves.set(cle, []);
      ruban(L, n === 2 ? 3.8 : 1.9, 0.045, paves.get(cle), 0, n === 2 ? 2 : 1);
    }
    for (const P of paves.values()) { const m = new THREE.Mesh(geoTris(P, true), voie); m.receiveShadow = true; voies.add(m); }
  }

  const types = { voiture: voiture(false), motrice: voiture(true) };
  const matCaisse = std({ roughness: 0.35, metalness: 0.25, side: THREE.DoubleSide });
  const matBande = std({ roughness: 0.4, metalness: 0.15 });
  const matDetails = std({ vertexColors: true, roughness: 0.7 });
  const matVitres = std({ color: 0x10181f, roughness: 0.12, metalness: 0.4, emissive: 0xffe0ae, emissiveIntensity: 0 });
  for (const m of [matCaisse, matBande, matDetails, matVitres]) { m.userData.surface = COUPE; m.onBeforeCompile = COUPE; m.customProgramCacheKey = () => 'train'; }

  const gares = [];
  for (const [cle, d] of Object.entries(donnees.gares)) {
    const regle = GARES[cle];
    const [ox, oz, ry] = [d.o[0] / 10, d.o[1] / 10, d.o[2]];
    const g = new THREE.Group();
    g.name = `Gare_${cle}`;
    const bati = new THREE.Group();
    bati.position.set(ox, sol(ox, oz), oz);
    bati.rotation.y = ry;
    g.add(bati);
    const c = chantier();
    c.enseigne = (l, h, x, y, z) => {
      const t = toile(1024, 64, (k) => { k.fillStyle = '#d9cfb8'; k.fillRect(0, 0, 1024, 64); k.fillStyle = '#4a3a22'; k.font = '600 50px Georgia, serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(regle.nom, 512, 35, 980); }, false);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), std({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }));
      m.position.set(x, y, z);
      m.userData.enseigne = true;
      bati.add(m);
    };
    BATIMENTS[cle](c);
    for (const [lot, l] of Object.entries(c.lots)) {
      if (!l.length) continue;
      l.forEach((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); });
      const m = new THREE.Mesh(mergeGeometries(l), mats[lot]);
      m.castShadow = lot !== 'verriere';
      m.receiveShadow = true;
      if (lot === 'verriere') m.renderOrder = 3;
      bati.add(m);
    }

    // --- Voies, quais et marquises ---------------------------------------------------------------
    const lignes = d.voies.map((v) => v.map((q) => q / 10));
    const V = [];
    lignes.forEach((L) => ruban(L, 1.95, 0.09, V));
    const mv = new THREE.Mesh(geoTris(V, true), voieHaute);
    mv.receiveShadow = true;
    voies.add(mv);
    const Q = []; const B = []; const T = []; const q = chantier(true); const cs = Math.cos(ry); const sn = Math.sin(ry);
    const profondeur = (x, z) => (x - ox) * sn + (z - oz) * cs;
    const gens = [];
    d.quais.forEach((k, iq) => {
      const L = []; const D = [];
      for (let i = 0; i < k.length; i += 3) { L.push(k[i] / 10, k[i + 1] / 10); D.push(k[i + 2] / 20); }
      const bord = ruban(L, (i) => D[i], 0.98, Q);
      for (const s of [0, 1]) {
        for (let i = 1; i < bord.length; i++) {
          const a = bord[i - 1][s]; const b = bord[i][s]; const bas = (p) => [p[0], p[1] - 1.05, p[2], 0, 0];
          Q.push(a, bas(a), b, b, bas(a), bas(b));
        }
        ruban(bord.flatMap((p) => [p[s][0], p[s][2]]), 0.16, 1.0, B, 0, 1, 2.4, s ? -0.75 : 0.75);
      }
      for (const [i, j] of [[0, 1], [bord.length - 1, bord.length - 2]]) { const [a, b] = bord[i]; const bas = (p) => [p[0], p[1] - 1.05, p[2], 0, 0]; Q.push(a, b, bas(a), b, bas(b), bas(a)); if (j < 0) break; }
      // Marquise au-delà de la halle
      const M = []; const ML = [];
      for (let i = 0; i < D.length; i++) if (profondeur(L[i * 2], L[i * 2 + 1]) < regle.halle - 3) { M.push(L[i * 2], L[i * 2 + 1]); ML.push(D[i]); }
      if (M.length > 6) {
        const h = ruban(M, (i) => ML[i] * 0.92, 5.15, T);
        ruban(M, (i) => ML[i] * 0.92, 4.9, T);
        for (const s of [0, 1]) for (let i = 1; i < h.length; i++) { const a = h[i - 1][s]; const b = h[i][s]; const bas = (p) => [p[0], p[1] - 0.25, p[2], 0, 0]; T.push(a, bas(a), b, b, bas(a), bas(b)); }
        for (let i = 0; i < ML.length; i += 2) q.boite('fer', 0.28, 4.1, 0.28, M[i * 2], 0.95, M[i * 2 + 1]);
      }
      for (let i = 1; i < D.length - 1; i += 3) q.boite('lampe', 0.3, 0.16, 1.4, L[i * 2], 4.62, L[i * 2 + 1], Math.atan2(L[i * 2 + 2] - L[i * 2], L[i * 2 + 3] - L[i * 2 + 1]));
      for (let i = 0; i < D.length; i += 6) if (profondeur(L[i * 2], L[i * 2 + 1]) >= regle.halle - 3) q.boite('fer', 0.12, 3.7, 0.12, L[i * 2], 0.95, L[i * 2 + 1]);
      for (let n = 0; n < (eco ? 4 : 11); n++) {
        const i = Math.min(D.length - 1, Math.floor(hasard(n * 3 + iq * 17) ** 1.4 * D.length)); const w = (hasard(n + iq * 5) - 0.5) * 1.5 * D[i];
        gens.push([L[i * 2] + w * cs + hasard(n * 9) * 2, L[i * 2 + 1] - w * sn + hasard(n * 11 + 1) * 2, hasard(n * 7 + iq)]);
      }
    });
    if (cle === 'lyon') {
      // La rue de Rambouillet passe sous les voies : ballast par-dessus, et un muret à chaque bout
      const G = [];
      ruban([2333, 2336, 2395, 2294, 2457, 2252], 13, 0.078, G);
      const m = new THREE.Mesh(geoTris(G.map((k) => [k[0], k[1], k[2], k[0] / 3.8, 0.06]), true), std({ color: 0x857d71, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
      m.receiveShadow = true;
      voies.add(m);
      for (const [x, z] of [[2331, 2337.4], [2459, 2250.6]]) { q.boite('pierre', 28, 1.5, 0.8, x, 0, z, -0.9748); q.boite('blanc', 28.4, 0.2, 1.1, x, 1.5, z, -0.9748); }
    }
    const ajoute = (geo, mat, ombre = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = ombre; m.receiveShadow = true; g.add(m); return m; };
    if (Q.length) { ajoute(geoTris(Q), quai); ajoute(geoTris(B, true), lisere); }
    if (T.length) ajoute(geoTris(T), mats.zinc, true);
    for (const [lot, l] of Object.entries(q.lots)) ajoute(mergeGeometries(l), lot === 'lampe' ? lampe : mats[lot]);
    // Voyageurs sur les quais
    if (gens.length) {
      const peau = (geo, r, v, bl) => { const n = geo.toNonIndexed(); n.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 3).map((_, i) => [r, v, bl][i % 3]), 3)); return n; };
      const silhouette = mergeGeometries([peau(new THREE.CylinderGeometry(0.2, 0.17, 0.75, 6).translate(0, 1.15, 0), 1, 1, 1), peau(new THREE.BoxGeometry(0.3, 0.8, 0.2).translate(0, 0.4, 0), 0.25, 0.25, 0.3), peau(new THREE.SphereGeometry(0.13, 7, 5).translate(0, 1.67, 0), 2.4, 1.8, 1.45), peau(new THREE.BoxGeometry(0.32, 0.5, 0.22).translate(0.42, 0.3, 0.1), 0.5, 0.45, 0.45)]);
      const corps = new THREE.InstancedMesh(silhouette, std({ roughness: 0.85, vertexColors: true }), gens.length);
      const O = new THREE.Object3D(); const K = new THREE.Color();
      gens.forEach(([x, z, h], i) => { O.position.set(x, 0.98 + sol(x, z), z); O.rotation.y = h * 6.3; O.updateMatrix(); corps.setMatrixAt(i, O.matrix); corps.setColorAt(i, K.setHSL(h, 0.28, 0.2 + hasard(i) * 0.35)); });
      corps.computeBoundingSphere();
      g.add(corps);
    }

    // --- Tête du pont où disparaissent les trains -----------------------------------------------
    const pont = chantier(true);
    const bouts = [lignes.map((L) => [L[L.length - 2], L[L.length - 1], L[L.length - 2] - L[L.length - 4], L[L.length - 1] - L[L.length - 3]])];
    if (regle.entree) bouts.push(lignes.map((L) => { const l = ligne(L); const a = l.point(regle.entree, {}); const b = l.point(regle.entree - 3, {}); return [a.x, a.z, b.x - a.x, b.z - a.z]; }));
    for (const E of bouts) {
      const S = E.slice().sort((a, b) => (a[0] - ox) * cs - (a[1] - oz) * sn - ((b[0] - ox) * cs - (b[1] - oz) * sn));
      for (let i = 0; i < S.length; i++) {
        const [x, z, dx, dz] = S[i]; const l = Math.hypot(dx, dz) || 1; const yaw = Math.atan2(dx, dz); const [ux, uz] = [dx / l, dz / l];
        const v = S[i + 1]; const pas = v ? Math.hypot(v[0] - x, v[1] - z) : 0;
        const bx = x + ux * 0.5; const bz = z + uz * 0.5;
        pont.boite('noir', 3.9, 5.5, 0.2, bx + ux * 0.8, 0, bz + uz * 0.8, yaw);
        if (v && pas < (cle === 'lyon' ? 90 : 26)) {
          const mx = (x + v[0]) / 2 + ux * 0.5; const mz = (z + v[1]) / 2 + uz * 0.5; const a = Math.atan2(v[0] - x, v[1] - z) - Math.PI / 2;
          pont.boite('pierre', pas + 0.6, 1.5, 1.6, mx, 5.4, mz, a);
          pont.boite('blanc', pas + 0.7, 0.3, 2.1, mx, 6.9, mz, a);
          pont.boite('fer', pas + 0.6, 0.9, 0.12, mx, 7.2, mz, a);
          if (pas > 4.4) pont.boite('pierre', pas - 3.8, 5.5, 1.5, mx, 0, mz, a);
        }
        if (!i || !v) { const e = i ? 1 : -1; pont.boite('pierre', 5, 7, 1.7, bx + cs * e * 4.3, 0, bz - sn * e * 4.3, yaw); }
      }
    }
    mats.noir ||= new THREE.MeshBasicMaterial({ color: 0x07080a });
    for (const [lot, l] of Object.entries(pont.lots)) ajoute(mergeGeometries(l), mats[lot], lot !== 'noir');

    // Caténaires : un portique tous les 48 m, de la halle au pont
    const cat = chantier(true);
    const rl = lignes.map(ligne);
    const fin = Math.min(...rl.map((l) => l.long)) - 12;
    const A = {}; const Bp = {};
    for (let s = Math.max(regle.entree || 0, Lhalle(rl[Math.floor(rl.length / 2)], profondeur, regle.halle)) + 24; s < fin; s += 48) {
      rl[0].point(s, A); rl[rl.length - 1].point(s, Bp);
      const dx = Bp.x - A.x; const dz = Bp.z - A.z; const l = Math.hypot(dx, dz);
      if (l < 6 || l > 210) continue;
      const a = Math.atan2(dx, dz) - Math.PI / 2;
      const ux = dx / l; const uz = dz / l;
      for (const e of [-3.4, l + 3.4]) cat.boite('fer', 0.3, 8, 0.3, A.x + ux * e, 0, A.z + uz * e, a);
      for (const y of [7.1, 7.9]) cat.boite('fer', l + 6.8, 0.14, 0.14, (A.x + Bp.x) / 2, y, (A.z + Bp.z) / 2, a);
      for (let k = 0; k < l + 6; k += 3.4) cat.boite('fer', 0.08, 0.8, 0.08, A.x + ux * (k - 3), 7.15, A.z + uz * (k - 3), a);
    }
    if (cat.lots.fer) ajoute(mergeGeometries(cat.lots.fer), mats.fer);

    // --- Trains ------------------------------------------------------------------------------------
    const trains = [];
    lignes.forEach((L, i) => {
      const h = hasard(i * 5 + ox * 0.01);
      if (h < (eco ? 0.6 : 0.3)) return;
      const l = rl[i];
      const nom = regle.livrees[Math.floor(hasard(i * 11 + oz * 0.01) * regle.livrees.length)];
      const [caisse, bande, n0] = LIVREES[nom];
      const debut = regle.entree || 0;
      const n = Math.max(3, Math.min(n0, Math.floor((Math.min(l.long - debut, regle.entree ? 420 : 340) - 24) / VOITURE)));
      const D0 = l.long - debut + 8;
      const vite = regle.entree ? 17 : 15;
      // Montparnasse : les quais sont sous la dalle, le train ne fait que passer
      const course = regle.entree ? (l.long - debut + n * VOITURE + 20) / vite : (2 * D0) / vite;
      trains.push({ l, n, caisse, bande, debut, D0, course, attente: regle.entree ? 14 : 38 + hasard(i) * 40, vide: 8 + hasard(i + 3) * 26, phase: hasard(i * 7 + 1) * 260, dernier: null, sens: i % 2 });
    });
    const NV = trains.reduce((a, t) => a + Math.max(0, t.n - 2), 0); const NM = trains.length * 2;
    const flotte = new THREE.Group();
    flotte.name = `Trains_${cle}`;
    const lots = {};
    const K = new THREE.Color();
    for (const [type, nb] of [['voiture', NV], ['motrice', NM]]) {
      if (!nb) continue;
      const coupe = new THREE.InstancedBufferAttribute(new Float32Array(nb * 2), 2);
      coupe.setUsage(THREE.DynamicDrawUsage);
      const matrices = new THREE.InstancedBufferAttribute(new Float32Array(nb * 16), 16);
      matrices.setUsage(THREE.DynamicDrawUsage);
      lots[type] = { coupe, matrices, nb };
      for (const [k, mat] of [['caisse', matCaisse], ['bande', matBande], ['details', matDetails], ['vitres', matVitres]]) {
        const geo = types[type][k].clone();
        geo.setAttribute('aCoupe', coupe);
        const m = new THREE.InstancedMesh(geo, mat, nb);
        m.instanceMatrix = matrices;
        m.frustumCulled = false;
        m.receiveShadow = true;
        if (k === 'caisse' || k === 'bande') {
          let i = 0;
          for (const t of trains) for (let j = 0; j < (type === 'motrice' ? 2 : t.n - 2); j++) m.setColorAt(i++, K.setHex(t[k]));
        }
        flotte.add(m);
      }
    }
    g.add(flotte);
    root.add(g);
    const milieu = new THREE.Vector3();
    { const p = rl[Math.floor(rl.length / 2)].point(rl[0].long * 0.45, {}); milieu.set(p.x, 0, p.z); }
    gares.push({ cle, g, bati, flotte, trains, lots, milieu });
  }
  scene.add(root);

  const p1 = {}; const p2 = {};
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const P = new THREE.Vector3(); const UN = new THREE.Vector3(1, 1, 1); const Y = new THREE.Vector3(0, 1, 0); const NUL = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Distance entre le nez du train et son arrêt, à l'instant t ; null : le train n'est pas là. */
  function ecart(t, temps) {
    const total = t.course * 2 + t.attente + t.vide;
    let s = (temps + t.phase) % total;
    if (s < t.course) return t.D0 * (1 - s / t.course) ** 2;
    s -= t.course;
    if (s < t.attente) return 0;
    s -= t.attente;
    if (s < t.course) return t.D0 * (s / t.course) ** 2;
    return null;
  }
  function anime(G, temps) {
    let iv = 0; let im = 0; let change = false;
    for (const t of G.trains) {
      const e = G.cle === 'montparnasse' ? passage(t, temps) : ecart(t, temps);
      if (e === t.dernier) { iv += t.n - 2; im += 2; continue; }
      change = true;
      t.dernier = e;
      for (let j = 0; j < t.n; j++) {
        const bout = j === 0 || j === t.n - 1;
        const lot = bout ? G.lots.motrice : G.lots.voiture;
        const i = bout ? im++ : iv++;
        const s = e === null ? Infinity : t.debut + 3 + e + VOITURE * (j + 0.5);
        if (s - 10 > t.l.long || s + 10 < t.debut) { NUL.toArray(lot.matrices.array, i * 16); continue; }
        t.l.point(s - 6.5, p1);
        t.l.point(s + 6.5, p2);
        const tourne = j === t.n - 1 && j > 0;
        Q.setFromAxisAngle(Y, Math.atan2(p2.x - p1.x, p2.z - p1.z) + (tourne ? Math.PI : 0));
        M.compose(P.set((p1.x + p2.x) / 2, 0.1 + sol((p1.x + p2.x) / 2, (p1.z + p2.z) / 2), (p1.z + p2.z) / 2), Q, UN).toArray(lot.matrices.array, i * 16);
        const a = Math.max(-11, t.debut ? t.debut - s : -11); const b = Math.min(11, t.l.long - s);
        lot.coupe.array.set(tourne ? [-b, -a] : [a, b], i * 2);
      }
    }
    if (change) for (const l of Object.values(G.lots)) { l.matrices.needsUpdate = true; l.coupe.needsUpdate = true; }
  }
  /** Montparnasse : le train traverse la tranchée d'un pont à l'autre. */
  function passage(t, temps) {
    const total = t.course + t.vide + t.attente;
    const s = (temps + t.phase) % total;
    if (s > t.course) return null;
    const de = -(t.n * VOITURE + 6); const a = t.l.long - t.debut + 6;
    const u = s / t.course;
    return t.sens ? de + (a - de) * u : a + (de - a) * u;
  }

  let temps = 0;
  return {
    root,
    gares,
    update(camera, glow, enEco, dt = 0.016) {
      if (!root.visible) return;
      temps += Math.min(dt, 0.1);
      mats.vitre.emissiveIntensity = glow * 0.55;
      mats.verriere.emissiveIntensity = glow * 0.2;
      mats.cadran.emissiveIntensity = glow * 1.1;
      lampe.emissiveIntensity = glow * 1.8;
      matVitres.emissiveIntensity = glow * 0.9;
      for (const G of gares) {
        const d = Math.hypot(camera.position.x - G.milieu.x, camera.position.y, camera.position.z - G.milieu.z);
        G.flotte.visible = d < (enEco ? 900 : 1900);
        if (G.flotte.visible) anime(G, temps);
        G.bati.children.forEach((m) => { if (m.userData.enseigne) m.material.emissiveIntensity = glow * 0.35; });
      }
    },
  };
}

/** Abscisse où la voie sort de la halle. */
function Lhalle(l, profondeur, halle) {
  const p = {};
  for (let s = 0; s < l.long; s += 8) { l.point(s, p); if (profondeur(p.x, p.z) < halle) return s; }
  return 0;
}
