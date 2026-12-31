import * as THREE from 'three';
import { PARCS } from '../parcs-liste.js';
import { BOIS } from '../bois-liste.js';
import {
  sol, hasard, toile, mouchetis, texturePierre, textureEcailles, textureGrille, textureGrillage, textureFeuilles,
  Lots, nappe, fusion, houppier, geo, TEINTES, PLEIN, silhouettes,
} from './jardin.js';
import { REPERES } from './parcs-reperes.js';

/**
 * ============================================================================
 * GRANDS PARCS, JARDINS ET CIMETIÈRES DE PARIS
 * - Plans réels (OpenStreetMap), arbres réels (Ville de Paris, OpenStreetMap),
 *   relief réel des parcs accidentés (IGN) : data/parcs/<id>.json.
 * - Chaque parc se charge à son tour, le plus proche de la caméra d'abord.
 * - De loin : surfaces et houppiers légers en un seul lot. De près : secteurs
 *   d'arbres détaillés, massifs, tombes, bancs, grilles et repères du parc.
 * ============================================================================
 */

const PORTEE = { eco: 230, balanced: 420, ultra: 620 };
const SECTEUR = 130;
// Bois de Boulogne et de Vincennes : 140 carreaux, chargés seulement à l'approche
const PORTEE_BOIS = { eco: 110, balanced: 190, ultra: 330 };
const CHARGE_BOIS = { eco: 650, balanced: 950, ultra: 1500 };
const SECTEUR_BOIS = 140;

/** Dalles vues de haut, pour les divisions des cimetières au loin. */
const textureTombes = () => toile(256, 256, (g) => {
  g.fillStyle = '#8f957c';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = i % 2 ? 'rgba(70,90,50,0.35)' : 'rgba(170,165,140,0.35)';
    g.fillRect(hasard(i) * 256, hasard(i + 0.3) * 256, 3, 3);
  }
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 6; k++) {
      if (hasard(r * 11 + k) < 0.16) continue;
      const v = 120 + Math.floor(hasard(r * 5 + k * 3) * 100);
      g.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
      g.fillRect(k * 42 + 6 + hasard(k + r) * 8, r * 64 + 8, 22, 44);
    }
  }
});

function materiaux() {
  const pierre = texturePierre();
  const std = (color, roughness, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const ajoure = (map) => std(0xffffff, 0.6, { map, transparent: true, alphaTest: 0.04, side: THREE.DoubleSide, metalness: 0.15 });
  const grain = mouchetis(5200, 2.4, 'rgba(255,255,255,0.4)', 'rgba(90,70,45,0.16)');
  const brins = mouchetis(12000, 1.8, 'rgba(214,232,150,0.34)', 'rgba(30,60,20,0.24)');
  const m = {
    // Surfaces
    eau: std(0x3f5f5a, 0.24, { metalness: 0.18 }),
    sol: std(0xcdbb98, 0.95, { map: grain }),
    dur: std(0xa7a39a, 0.92, { map: grain }),
    tombes_sol: std(0xc9cbbb, 0.95, { map: textureTombes() }),
    sousbois: std(0x4a5c36, 0.97, { map: brins }),
    fleurs: std(0x5b4a35, 0.97, { map: grain }),
    jeux: std(0xc9a183, 0.95, { map: grain }),
    sport: std(0x7f8a72, 0.9, { map: grain }),
    pelouse: std(0x5f7d47, 0.95, { map: brins }),
    route: std(0x4a4d50, 0.93, { map: grain }),
    // Volumes
    pierre: std(0xd8c9a8, 0.86, { map: pierre, emissive: 0xffb566, emissiveMap: pierre, emissiveIntensity: 0 }),
    marbre: std(0xd8ccb0, 0.8, { emissive: 0xffb566, emissiveIntensity: 0 }),
    mur: std(0xb9ad93, 0.94, { map: pierre }),
    rocher: std(0xb3aa97, 0.97, { map: grain }),
    brique: std(0xa65f45, 0.9, { map: pierre }),
    ardoise: std(0x5a6270, 0.6, { map: textureEcailles() }),
    zinc: std(0x8b98a0, 0.5, { metalness: 0.35 }),
    fer: std(0x1d2022, 0.55, { metalness: 0.4 }),
    ferVert: std(0x2f4a3e, 0.55, { metalness: 0.35 }),
    or: std(0xd9a84c, 0.36, { metalness: 0.6, emissive: 0xffa835, emissiveIntensity: 0.04 }),
    bronze: std(0x49604f, 0.6, { metalness: 0.4 }),
    globe: std(0xefe9d8, 0.4, { emissive: 0xffcf8a, emissiveIntensity: 0 }),
    vitre: std(0x3b4650, 0.3, { metalness: 0.1, emissive: 0xffc781, emissiveIntensity: 0 }),
    verriere: std(0xa9c4c6, 0.16, { metalness: 0.3, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0 }),
    vert: std(0x2c5a3e, 0.7),
    bois: std(0x6e4a33, 0.8),
    rouge: std(0xb3271f, 0.6),
    creme: std(0xeadfc4, 0.75),
    jaune: std(0xd9b04a, 0.7),
    bleu: std(0x2f7f96, 0.7),
    blanc: std(0xf0ece2, 0.7),
    noir: std(0x15181a, 0.9),
    haie: std(0x3e5c30, 0.96, { map: brins }),
    ecume: std(0xf2f8fb, 0.35, { transparent: true, opacity: 0.55, depthWrite: false, emissive: 0xbfd6de, emissiveIntensity: 0.12 }),
    grille: ajoure(textureGrille()),
    grillage: ajoure(textureGrillage()),
    // Végétal et tombes
    ecorce: std(0x55463a, 0.94),
    feuille: std(0xffffff, 0.9, { vertexColors: true, map: textureFeuilles(), alphaTest: 0.42, side: THREE.DoubleSide, emissive: 0x1d2a13 }),
    lointain: std(0xffffff, 0.92, { vertexColors: true, emissive: 0x1d2a13 }),
    tombe: std(0xffffff, 0.84),
    chaise: std(0x5d7a5c, 0.6, { metalness: 0.2 }),
  };
  // Sol des bois : un seul lot par carreau, teinte par sommet
  m.solBois = std(0xffffff, 0.95, { vertexColors: true, emissive: 0x0b1410, emissiveIntensity: 0, map: mouchetis(9000, 1.9, 'rgba(255,255,235,0.30)', 'rgba(20,30,10,0.20)'), polygonOffset: true, polygonOffsetFactor: -0.8, polygonOffsetUnits: -3 });
  m.eauBois = std(0x3f5f5a, 0.24, { metalness: 0.18, polygonOffset: true, polygonOffsetFactor: -0.8, polygonOffsetUnits: -3 });
  // Les parcs passent devant les chaussées que le plan de voirie y fait entrer
  ['eau', 'sol', 'dur', 'tombes_sol', 'sousbois', 'fleurs', 'jeux', 'sport', 'pelouse', 'route'].forEach((n, i) => {
    const k = Math.min(i, 4);
    Object.assign(m[n], { polygonOffset: true, polygonOffsetFactor: -3 - k * 0.6, polygonOffsetUnits: -6 - k * 2 });
  });
  return m;
}

const SURFACES = [['eau', 0.1, 6], ['sol', 0.15, 6], ['dur', 0.17, 5], ['tombes_sol', 0.2, 9.6], ['sousbois', 0.21, 5], ['fleurs', 0.22, 5], ['jeux', 0.2, 5], ['sport', 0.2, 5], ['pelouse', 0.22, 5], ['route', 0.19, 5]];

/** Houppier de vingt faces, sombre dessous et clair dessus. */
function houppierLointain() {
  const src = new THREE.IcosahedronGeometry(1.02, 0).attributes.position;
  const [p, n, c, u] = [[], [], [], []];
  for (let i = 0; i < src.count; i++) {
    const [x, y, z] = [src.getX(i), src.getY(i), src.getZ(i)];
    p.push(x, y, z);
    n.push(x, y, z);
    const l = 0.62 + 0.42 * THREE.MathUtils.smoothstep(y, -0.9, 0.95);
    c.push(l, l, l);
    u.push(...PLEIN);
  }
  return geo(p, n, c, u);
}

/** Quatre types de sépulture : dalle et stèle, dalle et croix, chapelle, stèle haute. */
function sepultures() {
  const t = [new Lots(), new Lots(), new Lots(), new Lots()];
  const dalle = (c) => {
    c.boite('t', 0, 0, 0, -0.55, 0.55, 0, 0.42, -1.05, 1.05);
    c.boite('t', 0, 0, 0, -0.46, 0.46, 0.42, 0.56, -0.95, 0.95);
  };
  dalle(t[0]);
  t[0].boite('t', 0, 0, 0, -0.5, 0.5, 0.42, 1.35, -1.2, -1.02);
  dalle(t[1]);
  t[1].boite('t', 0, 0, 0, -0.09, 0.09, 0.42, 1.95, -1.15, -1.0);
  t[1].boite('t', 0, 0, 0, -0.42, 0.42, 1.38, 1.55, -1.15, -1.0);
  const c = t[2];
  c.boite('t', 0, 0, 0, -0.85, 0.85, 0, 0.25, -1.15, 1.15);
  c.boite('t', 0, 0, 0, -0.75, 0.75, 0.25, 2.7, -1.05, 1);
  c.boite('t', 0, 0, 0, -0.88, 0.88, 2.7, 2.85, -1.18, 1.12);
  c.poly('t', [[-0.88, 2.85, 1.12], [0.88, 2.85, 1.12], [0, 3.75, 1.12]]);
  c.poly('t', [[0.88, 2.85, -1.18], [-0.88, 2.85, -1.18], [0, 3.75, -1.18]]);
  c.poly('t', [[0.88, 2.85, 1.12], [0.88, 2.85, -1.18], [0, 3.75, -1.18], [0, 3.75, 1.12]]);
  c.poly('t', [[-0.88, 2.85, -1.18], [-0.88, 2.85, 1.12], [0, 3.75, 1.12], [0, 3.75, -1.18]]);
  dalle(t[3]);
  t[3].boite('t', 0, 0, 0, -0.38, 0.38, 0.42, 2.1, -1.2, -0.75);
  t[3].tour('t', 0, -0.97, [[0.34, 2.1], [0.2, 3.1], [0, 3.35]], 4, { phase: Math.PI / 4 });
  return t.map((l) => fusion(l, { t: null })[0].geometry);
}
const TONS = [0x9b9a93, 0xbdb7a9, 0xd3cdbf, 0x6b6d70, 0x8c877b, 0xa59f92, 0x55585c].map((h) => new THREE.Color(h));

function modeleBanc() {
  const c = new Lots();
  for (const v of [-0.02, 0.13, 0.28]) c.boite('vert', 0, 0, 0, -0.95, 0.95, 0.42, 0.46, v, v + 0.12);
  for (const h of [0.6, 0.76]) c.boite('vert', 0, 0, 0, -0.95, 0.95, h, h + 0.11, -0.12, -0.08);
  for (const u of [-0.75, 0.75]) {
    c.boite('vert', 0, 0, 0, u - 0.04, u + 0.04, 0, 0.42, -0.05, 0.38);
    c.boite('vert', 0, 0, 0, u - 0.04, u + 0.04, 0.4, 0.88, -0.14, -0.08);
  }
  return fusion(c, { vert: null })[0].geometry;
}

/** Chaise verte des jardins du Luxembourg et des Tuileries. */
function modeleChaise() {
  const c = new Lots();
  c.boite('c', 0, 0, 0, -0.24, 0.24, 0.4, 0.44, -0.22, 0.24);
  c.boite('c', 0, 0, 0, -0.24, 0.24, 0.58, 0.88, -0.27, -0.24);
  for (const u of [-0.22, 0.22]) for (const v of [-0.24, 0.2]) c.boite('c', 0, 0, 0, u - 0.015, u + 0.015, 0, v < 0 ? 0.88 : 0.42, v - 0.015, v + 0.015);
  return fusion(c, { c: null })[0].geometry;
}

/* ------------------------------------------------------ Mobilier d'un parc */

function boites(c, nom, lignes, h, ep, y0 = 0.05) {
  for (const l of lignes) {
    for (let i = 0; i < l.length - 2; i += 2) {
      const [x0, z0, x1, z1] = l.slice(i, i + 4);
      const d = Math.hypot(x1 - x0, z1 - z0);
      if (d < 0.25) continue;
      const m = Math.ceil(d / 12);
      const a = -Math.atan2(z1 - z0, x1 - x0);
      for (let k = 0; k < m; k++) {
        const t = (k + 0.5) / m;
        const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
        c.boite(nom, x, z, a, -d / m / 2 - 0.02, d / m / 2 + 0.02, sol(x, z) + y0 - 0.4, sol(x, z) + y0 + h, -ep / 2, ep / 2);
      }
    }
  }
}

function margelles(c, rives) {
  for (const r of rives) {
    const n = r.length / 2 - 1;
    if (n < 3) continue;
    let aire = 0;
    for (let i = 0; i < n; i++) aire += r[i * 2] * r[i * 2 + 3] - r[i * 2 + 2] * r[i * 2 + 1];
    const s = aire > 0 ? 1 : -1;
    const P = (i) => [r[((i + n) % n) * 2], r[((i + n) % n) * 2 + 1]];
    const D = (i) => {
      const [a, b, p] = [P(i - 1), P(i + 1), P(i)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [p[0] + ((b[1] - a[1]) / l) * 0.45 * s, p[1] - ((b[0] - a[0]) / l) * 0.45 * s];
    };
    for (let i = 0; i < n; i++) {
      const Y = (p, h) => [p[0], sol(p[0], p[1]) + h, p[1]];
      const f = (a, b, d, e, h, k) => { const q = [Y(a, h), Y(b, h), Y(d, k), Y(e, k)]; c.poly('rocher', s > 0 ? q : q.reverse()); };
      f(P(i + 1), P(i), D(i), D(i + 1), 0.32, 0.32);
      f(P(i + 1), P(i), P(i), P(i + 1), -0.2, 0.32);
      f(D(i + 1), D(i), D(i), D(i + 1), 0.32, 0.05);
    }
  }
}

function jet(c, x, z, h) {
  const y = sol(x, z) + 0.1;
  c.tour('d-ecume', x, z, [[0.1, y], [0.16, y + h * 0.6], [0.32, y + h * 0.92], [0, y + h]], 7);
  c.tour('d-ecume', x, z, [[h * 0.17, y + 0.02], [h * 0.12, y + h * 0.35], [0.2, y + h * 0.9]], 9);
}

function kiosque(c, x, z, r) {
  const y = sol(x, z) + 0.12;
  const h = 4.2;
  c.tour('pierre', x, z, [[r, y], [r, y + 0.9], [0, y + 0.9]], 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.tour('ferVert', x + Math.sin(a) * r * 0.92, z + Math.cos(a) * r * 0.92, [[0.11, y + 0.9], [0.08, y + h], [0.25, y + h + 0.3]], 6);
  }
  c.tour('ferVert', x, z, [[r * 0.97, y + h + 0.2], [r * 1.08, y + h + 0.3], [r * 1.08, y + h + 0.75]], 8);
  c.tour('zinc', x, z, [[r * 1.12, y + h + 0.7], [r * 0.6, y + h + 1.7], [r * 0.22, y + h + 2.5], [0, y + h + 2.9]], 8);
  c.tour('or', x, z, [[0.12, y + h + 2.8], [0.16, y + h + 3.2], [0, y + h + 3.7]], 6);
}

function agres(c, x, z, t) {
  const cabane = (px, pz, a, teinte) => {
    const y = sol(px, pz) + 0.2;
    const P = (u, h, v) => [px + u * Math.cos(a) + v * Math.sin(a), y + h, pz - u * Math.sin(a) + v * Math.cos(a)];
    for (const [u, v] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) {
      const q = P(u, 0, v);
      c.boite('d-bois', q[0], q[2], a, -0.08, 0.08, y, y + 2.9, -0.08, 0.08);
    }
    c.boite('d-bois', px, pz, a, -0.9, 0.9, y + 1.35, y + 1.5, -0.9, 0.9);
    c.tour(teinte, px, pz, [[1.5, y + 2.8], [0, y + 4]], 4, { phase: a + Math.PI / 4 });
    const q = [P(0.9, 1.5, 0.4), P(3.6, 0.2, 0.4), P(3.6, 0.2, -0.4), P(0.9, 1.5, -0.4)];
    c.poly('d-jaune', q);
    c.poly('d-jaune', [...q].reverse());
  };
  const n = t > 26 ? 3 : t > 14 ? 2 : 1;
  for (let i = 0; i < n; i++) cabane(x + (i - (n - 1) / 2) * t * 0.3, z + (i % 2) * t * 0.12, hasard(x + i) * 6, ['d-rouge', 'd-bleu', 'd-vert'][i % 3]);
}

function mobilier(c, d) {
  margelles(c, d.rives);
  for (const g of d.grilles) c.bande('grille', g, d.fond === 'tombes' ? 2.4 : 2.1, 2, 0.42);
  boites(c, 'mur', d.grilles, 0.42, 0.34);
  boites(c, 'mur', d.murs, d.fond === 'tombes' ? 2.7 : 0.95, 0.42);
  boites(c, 'haie', d.haies, 1.05, 0.8);
  for (const g of d.basses) c.bande('d-grillage', g, 0.75, 1, 0.2);
  for (let i = 0; i < d.statues.length; i += 4) {
    const [x, z, a, buste] = [d.statues[i] / 10, d.statues[i + 1] / 10, d.statues[i + 2] / 100, d.statues[i + 3]];
    const y = sol(x, z) + 0.15;
    const h = buste ? 1.7 : 1.5;
    c.boite('marbre', x, z, a, -0.85, 0.85, y - 0.3, y + 0.22, -0.85, 0.85);
    c.boite('marbre', x, z, a, -0.55, 0.55, y + 0.22, y + h, -0.55, 0.55);
    c.boite('marbre', x, z, a, -0.7, 0.7, y + h, y + h + 0.15, -0.7, 0.7);
    if (buste) c.tour('d-marbre', x, z, [[0.3, y + h + 0.15], [0.34, y + h + 0.5], [0.12, y + h + 0.62], [0.2, y + h + 0.8], [0.17, y + h + 1.02], [0, y + h + 1.12]], 8);
    else c.statue(hasard(x) < 0.35 ? 'bronze' : 'marbre', x, y + h + 0.15, z, 2, a);
  }
  for (let i = 0; i < d.fontaines.length; i += 2) {
    const [x, z] = [d.fontaines[i] / 10, d.fontaines[i + 1] / 10];
    const y = sol(x, z) + 0.15;
    c.tour('d-ferVert', x, z, [[0.3, y], [0.2, y + 0.3], [0.24, y + 0.9], [0.12, y + 1.1], [0.14, y + 1.9], [0.42, y + 2], [0.3, y + 2.25], [0.05, y + 2.7], [0, y + 2.8]], 8);
  }
  for (let i = 0; i < d.jets.length; i += 3) jet(c, d.jets[i] / 10, d.jets[i + 1] / 10, d.jets[i + 2] / 10 * 1.4);
  for (const [x, z, r] of d.kiosques) kiosque(c, x / 10, z / 10, r / 10);
  for (const [x, z, t] of d.aires) agres(c, x / 10, z / 10, t / 10);
  REPERES[d.id]?.(c, d);
}

/* ---------------------------------------------------------------- Le parc */

function triplets(plat, n) {
  const o = [];
  for (let i = 0; i < plat.length; i += n) o.push(plat.slice(i, i + n));
  return o;
}

const o3 = new THREE.Object3D();
const teinte = new THREE.Color();
const oeil = new THREE.Vector3();

function instances(liste, forme, mat, pose, couleur) {
  const m = new THREE.InstancedMesh(forme, mat, liste.length);
  liste.forEach((a, i) => {
    pose(a, i);
    o3.updateMatrix();
    m.setMatrixAt(i, o3.matrix);
    if (couleur) m.setColorAt(i, couleur(a, i));
  });
  m.computeBoundingSphere();
  m.matrixAutoUpdate = false;
  return m;
}

/** Position et taille du houppier, selon la silhouette f. */
function poseHouppier([x, z, h, r, f], i, large = 0) {
  const bas = f === 2 ? 0.08 : f === 3 ? 0.06 : f === 4 ? 0.7 : 0.24;
  o3.position.set(x / 10, sol(x / 10, z / 10) + h * (1 + bas) * 0.5, z / 10);
  o3.rotation.set(0, x * 0.17 + z * 0.1, 0);
  let w = f === 2 ? r * 0.062 : f === 1 ? r * 0.08 : f === 4 ? 1.5 : r * 0.1;
  if (large) w *= large;
  o3.scale.set(w, h * (1 - bas) * (f < 2 ? 0.54 : 0.5), w * 0.95);
}
const verdure = (a) => teinte.copy(TEINTES[a[a.length - 1]]).multiplyScalar(0.86 + hasard(a[0] * 0.1 + a[1] * 0.1) * 0.3);

const TEINTES_SOL = { sol: 0xcdbb98, dur: 0xa7a39a, sousbois: 0x506139, fleurs: 0x5b4a35, jeux: 0xc9a183, sport: 0x7f8a72, pelouse: 0x5f7d47, route: 0x4a4d50 };
const HAUT_SOL = { sol: 0.2, route: 0.23, dur: 0.24, sousbois: 0.26, pelouse: 0.27, fleurs: 0.27, jeux: 0.26, sport: 0.26 };

function solDesBois(d, mats) {
  const [p, u, c, idx] = [[], [], [], []];
  let base = 0;
  for (const nom of Object.keys(TEINTES_SOL)) {
    if (!d[nom]?.[1].length) continue;
    const g = nappe(d[nom], HAUT_SOL[nom], 5);
    teinte.setHex(TEINTES_SOL[nom]);
    const n = g.attributes.position.count;
    for (const v of g.attributes.position.array) p.push(v);
    for (const v of g.attributes.uv.array) u.push(v);
    for (let i = 0; i < n; i++) c.push(teinte.r, teinte.g, teinte.b);
    for (const i of d[nom][1]) idx.push(i + base);
    base += n;
  }
  const n = new Array(p.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0));
  const g = geo(p, n, c, u);
  g.setIndex(idx);
  const out = [new THREE.Mesh(g, mats.solBois)];
  if (d.eau[1].length) out.push(new THREE.Mesh(nappe(d.eau, 0.14, 6), mats.eauBois));
  out.forEach((m) => { m.receiveShadow = true; });
  return out;
}

function creerParc(fiche, d, mats, formes) {
  const group = new THREE.Group();
  group.name = `Parc-${fiche.id}`;
  if (fiche.bois) solDesBois(d, mats).forEach((m) => group.add(m));
  else for (const [nom, dy, tuile] of SURFACES) {
    if (!d[nom]?.[1].length) continue;
    const g = nappe(d[nom], dy, tuile);
    if (d.fond !== 'sable' || nom !== 'eau') g.computeVertexNormals();
    const m = new THREE.Mesh(g, mats[nom]);
    m.receiveShadow = true;
    group.add(m);
  }
  const arbres = triplets(d.arbres, 6);
  if (fiche.bois) arbres.forEach((a) => { if (a[4] === 1) a[4] = 0; }); // une seule silhouette de feuillu en forêt
  const loin = new THREE.Group();
  if (arbres.length) loin.add(instances(arbres, formes.lointain, mats.lointain, (a, i) => poseHouppier(a, i, fiche.bois ? 1.3 : 0), verdure));
  // Repères visibles de loin, mobilier fin de près
  const c = new Lots();
  mobilier(c, d);
  const cote = fiche.bois ? SECTEUR_BOIS : SECTEUR;
  const grands = fusion(c, mats, (n) => !n.startsWith('d-') && n !== 'grille');
  group.add(loin);
  if (grands.length) group.add(...grands);
  const fin = fusion(c, mats, (n) => n.startsWith('d-') || n === 'grille');
  let pres = null;
  const secteurs = [];
  const bosquets = [];

  function detailler() {
    pres = new THREE.Group();
    if (fin.length) pres.add(...fin);
    const cases = new Map();
    const ranger = (liste, cle) => liste.forEach((a) => {
      const k = `${Math.floor(a[0] / 10 / cote)},${Math.floor(a[1] / 10 / cote)}`;
      if (!cases.has(k)) cases.set(k, { arbres: [], massifs: [], tombes: [] });
      cases.get(k)[cle].push(a);
    });
    ranger(arbres, 'arbres');
    ranger(triplets(d.massifs, 4), 'massifs');
    ranger(triplets(d.tombes, 4), 'tombes');
    for (const s of cases.values()) {
      const lot = (m, proche, eloigne, seuil, portee, ombre) => {
        if (ombre) m.castShadow = true;
        secteurs.push({ m, proche, eloigne, seuil, portee, ombre, b: m.boundingSphere });
        pres.add(m);
      };
      if (s.arbres.length) {
        lot(instances(s.arbres, formes.tronc, mats.ecorce, ([x, z, h, r]) => {
          const q = 0.1 + r * 0.0055;
          o3.position.set(x / 10, sol(x / 10, z / 10) + h * 0.26, z / 10);
          o3.rotation.set(0, x, 0);
          o3.scale.set(q, h * 0.56, q);
        }), null, null, 0, fiche.bois ? 260 : 1e9, false);
      }
      for (let f = 0; f < 5; f++) {
        const l = s.arbres.filter((a) => a[4] === f);
        if (l.length && fiche.bois) {
          const m = instances(l, formes.loin[f], mats.feuille, poseHouppier, verdure);
          lot(m, null, null, 0, 1e9, false);
          bosquets.push({ m, f, arbres: l, b: m.boundingSphere, caches: new Set() });
        } else if (l.length) lot(instances(l, formes.loin[f], mats.feuille, poseHouppier, verdure), formes.pres[f], formes.loin[f], 80, 1e9, true);
      }
      if (s.massifs.length) {
        lot(instances(s.massifs, formes.lointain, mats.feuille, ([x, z, r]) => {
          o3.position.set(x / 10, sol(x / 10, z / 10) + 0.15 + r * 0.05, z / 10);
          o3.rotation.set(0, x, 0);
          o3.scale.set(r / 10, r * 0.085, r / 10);
        }, verdure), formes.buisson, formes.lointain, 40, 380, false);
      }
      for (let t = 0; t < 4; t++) {
        const l = s.tombes.filter((a) => a[3] === t);
        if (!l.length) continue;
        lot(instances(l, formes.tombes[t], mats.tombe, ([x, z, a]) => {
          o3.position.set(x / 10, sol(x / 10, z / 10) + 0.12, z / 10);
          o3.rotation.set(0, -a / 100, 0);
          const e = 0.85 + hasard(x) * 0.35;
          o3.scale.set(e, e * (0.9 + hasard(z) * 0.3), e);
        }, (a) => teinte.copy(TONS[Math.floor(hasard(a[0] + a[1] * 0.7) * TONS.length)])), null, null, 0, t === 2 ? 420 : 260, t === 2);
      }
    }
    const bancs = triplets(d.bancs, 3);
    const meuble = (liste, forme, mat, portee) => {
      if (!liste.length) return;
      const m = instances(liste, forme, mat, ([x, z, a]) => {
        o3.position.set(x / 10, sol(x / 10, z / 10) + 0.17, z / 10);
        o3.rotation.set(0, a / 100, 0);
        o3.scale.setScalar(1);
      });
      m.receiveShadow = true;
      secteurs.push({ m, portee, b: m.boundingSphere });
      pres.add(m);
    };
    meuble(bancs, formes.banc, mats.vert, 200);
    if (d.chaises) meuble(d.chaises, formes.chaise, mats.chaise, 160);
    pres.traverse((m) => { if (m.isMesh) m.matrixAutoUpdate = false; });
    group.add(pres);
  }

  group.traverse((m) => { if (m.isMesh) m.matrixAutoUpdate = false; });
  return {
    fiche,
    group,
    bosquets,
    get detaille() { return Boolean(pres?.visible && group.visible); },
    /** Bascule entre vue lointaine et vue détaillée ; cam en mètres. */
    regler(cam, portee) {
      const dist = Math.hypot(Math.max(0, Math.hypot(cam.x - fiche.x, cam.z - fiche.z) - fiche.r), cam.y - sol(fiche.x, fiche.z));
      const proche = dist < portee * (pres?.visible ? 1.08 : 1);
      if (proche && !pres) detailler();
      loin.visible = !proche;
      if (fiche.bois && !fiche.repere) grands.forEach((m) => { m.visible = dist < portee * 4; });
      if (pres) pres.visible = proche;
      if (!proche) return;
      for (const s of secteurs) {
        const e = oeil.copy(cam).distanceTo(s.b.center) - s.b.radius;
        s.m.visible = e < Math.min(s.portee, portee * 1.6);
        if (s.ombre) s.m.castShadow = e < 150;
        if (s.proche) s.m.geometry = e < s.seuil * (portee / 420) ? s.proche : s.eloigne;
      }
    },
  };
}

/* ------------------------------------------------- Les bois, vus de loin */

/** Houppiers serrés vus du ciel ; le coin (0, 0) reste neutre pour les autres surfaces. */
const textureCanopee = () => toile(512, 512, (g) => {
  g.fillStyle = '#6a6a6a';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 420; i++) {
    const [x, y, r] = [hasard(i) * 512, hasard(i + 0.37) * 512, 14 + hasard(i + 0.71) * 14];
    const v = 175 + Math.floor(hasard(i + 0.13) * 80);
    for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) {
      if (x + dx < -40 || x + dx > 552 || y + dy < -40 || y + dy > 552) continue;
      const d = g.createRadialGradient(x + dx - r * 0.3, y + dy - r * 0.3, 1, x + dx, y + dy, r);
      d.addColorStop(0, `rgb(${v},${v},${v - 25})`);
      d.addColorStop(0.75, `rgb(${v - 70},${v - 62},${v - 80})`);
      d.addColorStop(1, 'rgba(60,66,60,0.2)');
      g.fillStyle = d;
      g.beginPath();
      g.arc(x + dx, y + dy, r, 0, 7);
      g.fill();
    }
  }
  g.fillStyle = '#d8d8d8';
  g.fillRect(0, 500, 12, 12);
});

/** Un carreau de bois au loin : aplats et masse des arbres en relief, remplacés par le vrai plan à l'approche. */
function carreauLointain(d, mat) {
  const [p, n, c, u] = [[], [], [], []];
  const teintes = { fond: [0.17, 0.26, 0.1], eau: [0.07, 0.15, 0.16], route: [0.1, 0.11, 0.12], bois: [0.2, 0.32, 0.09], flanc: [0.06, 0.105, 0.035] };
  const pose = (x, y, z, nx, ny, nz, t, k = 1) => { p.push(x, y, z); n.push(nx, ny, nz); c.push(t[0] * k, t[1] * k, t[2] * k); if (t === teintes.bois) u.push(x / 90, z / 90); else u.push(0.002, 0.002); };
  for (const [nom, y] of [['fond', 0.1], ['eau', 0.14], ['route', 0.16], ['bois', 11]]) {
    const [v, t] = d[nom];
    for (const i of t) {
      const [x, z] = [v[i * 2] / 10, v[i * 2 + 1] / 10];
      const bosse = nom === 'bois' ? hasard(x * 0.7 + z) : 0.5;
      pose(x, y + sol(x, z) + (bosse - 0.5) * 3, z, (hasard(x + z) - 0.5) * (nom === 'bois' ? 0.7 : 0), 1, 0, teintes[nom], 0.8 + bosse * 0.4);
    }
  }
  for (const r of d.bords) {
    for (let i = 0; i < r.length - 2; i += 2) {
      const [ax, az, bx, bz] = r.slice(i, i + 4).map((q) => q / 10);
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const [nx, nz] = [(bz - az) / l, -(bx - ax) / l];
      for (const [x, y, z] of [[ax, 0, az], [bx, 0, bz], [bx, 11, bz], [ax, 0, az], [bx, 11, bz], [ax, 11, az]]) pose(x, y + sol(x, z), z, nx, 0.4, nz, teintes.flanc, 0.7 + y * 0.06);
    }
  }
  const m = new THREE.Mesh(geo(p, n, c, u), mat);
  m.matrixAutoUpdate = false;
  return m;
}

/* ------------------------------------------------- Les bois, vus de près */

/** Arbres détaillés des bois : seuls ceux qui entourent la caméra, repris un à un aux secteurs. */
function creerSousBois(mats, formes) {
  const MAX = 260;
  const group = new THREE.Group();
  const lots = [0, 2, 3, 4].map((f) => {
    const m = new THREE.InstancedMesh(f ? formes.pres[f] : formes.foret, mats.feuille, MAX);
    m.setColorAt(0, teinte.setHex(0xffffff));
    m.castShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
    return { f, m };
  });
  const nul = new THREE.Matrix4().makeScale(0, 0, 0);
  const dernier = new THREE.Vector3(1e9, 0, 0);
  let touches = [];
  return {
    group,
    regler(cam, parcs, rayon) {
      if (dernier.distanceToSquared(cam) < 25) return;
      dernier.copy(cam);
      for (const b of touches) {
        for (const i of b.caches) { poseHouppier(b.arbres[i]); o3.updateMatrix(); b.m.setMatrixAt(i, o3.matrix); }
        b.caches.clear();
        b.m.instanceMatrix.needsUpdate = true;
      }
      touches = [];
      lots.forEach((l) => { l.m.count = 0; });
      for (const p of parcs) {
        if (!p.fiche.bois || !p.detaille) continue;
        for (const b of p.bosquets) {
          if (oeil.copy(cam).distanceTo(b.b.center) - b.b.radius > rayon) continue;
          const { m } = lots.find((l) => l.f === b.f);
          b.arbres.forEach((a, i) => {
            const y = sol(a[0] / 10, a[1] / 10) + a[2] * 0.6;
            if (m.count >= MAX || Math.hypot(a[0] / 10 - cam.x, y - cam.y, a[1] / 10 - cam.z) > rayon) return;
            poseHouppier(a);
            o3.updateMatrix();
            m.setMatrixAt(m.count, o3.matrix);
            m.setColorAt(m.count++, verdure(a));
            b.m.setMatrixAt(i, nul);
            b.caches.add(i);
          });
          if (b.caches.size) { touches.push(b); b.m.instanceMatrix.needsUpdate = true; }
        }
      }
      lots.forEach(({ m }) => { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    },
  };
}

/* -------------------------------------------------------------- Assemblage */

export function buildParcs(scene, { base = 'data/parcs/', version = '', qualite = () => 'balanced' } = {}) {
  const mats = materiaux();
  const { pres, loin } = silhouettes();
  const formes = {
    pres,
    loin,
    lointain: houppierLointain(),
    foret: houppier(2.7, 8, 1),
    buisson: houppier(7, 5, 1),
    tronc: new THREE.CylinderGeometry(0.6, 1, 1, 7),
    tombes: sepultures(),
    banc: modeleBanc(),
    chaise: modeleChaise(),
  };
  const group = new THREE.Group();
  group.name = 'GrandsParcs';
  // Porte-matériaux invisible : la lumière des réverbères et la météo s'y installent avant l'arrivée des parcs
  const porteur = new THREE.Mesh(new THREE.BufferGeometry(), Object.values(mats));
  porteur.visible = false;
  group.add(porteur);
  const sousBois = creerSousBois(mats, formes);
  group.add(sousBois.group);
  scene?.add(group);

  const attente = [...PARCS, ...BOIS];
  const ecart = (p, cam) => Math.hypot(Math.max(0, Math.hypot(p.x - cam.x, p.z - cam.z) - p.r), cam.y);
  const aCharger = (p, cam) => !p.bois || (cam && ecart(p, cam) < (CHARGE_BOIS[qualite()] ?? CHARGE_BOIS.balanced));
  const matLoin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, map: textureCanopee() });
  porteur.material.push(matLoin);
  const lointains = new Map();
  fetch(`${base}bois-loin.json${version}`).then((r) => (r.ok ? r.json() : [])).then((liste) => {
    for (const d of liste) {
      const m = carreauLointain(d, matLoin);
      m.visible = !faits.some((p) => p.fiche.id === d.id);
      lointains.set(d.id, m);
      group.add(m);
    }
  }).catch(() => {});
  const faits = [];
  let charge = 0;
  let presse = false; // tout de suite, sans attendre la préparation douce
  let horloge = 1;

  async function suivant(cam) {
    if (charge > 1 || !attente.length) return;
    let k = -1;
    const e = (p) => (cam ? Math.hypot(p.x - cam.x, p.z - cam.z) - p.r : 0);
    attente.forEach((p, i) => { if (aCharger(p, cam) && (k < 0 || e(p) < e(attente[k]))) k = i; });
    if (k < 0) return;
    const [fiche] = attente.splice(k, 1);
    charge++;
    try {
      const r = await fetch(`${base}${fiche.id}.json${version}`);
      if (!r.ok) throw new Error(r.status);
      const parc = creerParc(fiche, await r.json(), mats, formes);
      if (!presse) await scene.userData.fluidite?.prepare(parc.group);
      faits.push(parc);
      group.add(parc.group);
      const l = lointains.get(fiche.id);
      if (l) l.visible = false;
      horloge = 1;
    } catch (e) {
      console.warn(`Parc ${fiche.id} indisponible :`, e.message);
    }
    charge--;
  }

  let permis = null; // voyage dans le temps : seuls ces jardins existent

  function update(dt = 0, nightFactor = 0, cam = null) {
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    const lampes = THREE.MathUtils.smoothstep(nf, 0.3, 0.75);
    mats.feuille.emissiveIntensity = 1 - nf * 0.7;
    mats.solBois.emissiveIntensity = nf;
    mats.lointain.emissiveIntensity = 1 - nf * 0.92;
    mats.pierre.emissiveIntensity = nf * 0.06;
    mats.marbre.emissiveIntensity = nf * 0.05;
    mats.globe.emissiveIntensity = lampes;
    mats.vitre.emissiveIntensity = lampes * 0.4;
    mats.verriere.emissiveIntensity = lampes * 0.3;
    mats.ecume.emissiveIntensity = 0.12 + lampes * 0.2;
    horloge += dt;
    if (!cam) return;
    suivant(cam);
    if (horloge < 0.15) return;
    horloge = 0;
    const portee = PORTEE[qualite()] ?? PORTEE.balanced;
    const bois = PORTEE_BOIS[qualite()] ?? PORTEE_BOIS.balanced;
    const vue = (CHARGE_BOIS[qualite()] ?? CHARGE_BOIS.balanced) * 1.15;
    faits.forEach((p) => {
      if (permis && !permis(p.fiche)) {
        p.group.visible = false;
        return;
      }
      if (p.fiche.bois) {
        // Très loin, on rend la main à la version légère
        const l = lointains.get(p.fiche.id);
        const la = !l || ecart(p.fiche, cam) < vue;
        p.group.visible = la;
        if (l) l.visible = !la;
        if (!la) return;
      } else {
        // Au sol, un parc à plus de 3,5 km est caché par la ville
        p.group.visible = cam.y > 40 || ecart(p.fiche, cam) < 3500;
        if (!p.group.visible) return;
      }
      p.regler(cam, p.fiche.bois ? bois : portee);
    });
    sousBois.regler(cam, faits, bois * 0.32);
  }

  return {
    group,
    update,
    setEpoque(f) {
      permis = f;
      horloge = 1;
    },
    /** Tout est chargé (photos, contrôles). */
    get pret() { return !attente.some((p) => aCharger(p)) && !charge; },
    async toutCharger(cam) { presse = true; while (attente.some((p) => aCharger(p, cam)) || charge) { suivant(cam); await new Promise((r) => { setTimeout(r, 20); }); } horloge = 1; presse = false; },
  };
}
