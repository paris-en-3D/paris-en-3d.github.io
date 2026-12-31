import { barre, ouvreQuais, recale } from './ponts-profil.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getParisElevation } from './paris-data.js';
import { installLampLight } from './nuit.js';
import { ATTELAGES, passantAncien } from './attelages.js?v=20261231a';

/**
 * ============================================================================
 * VIE DE LA VILLE : voitures, taxis, bus, vélos, scooters, passants et stationnement
 * data/paris-circulation.bin (scripts/carte-ville/10_circulation.py) contient les vraies
 * rues avec leur sens de circulation et leur largeur, les trottoirs et passages piétons
 * (OpenStreetMap), et les vraies places de stationnement (Ville de Paris).
 * Tout se passe autour du visiteur : ce qui s'éloigne réapparaît plus loin devant lui.
 * Les véhicules gardent leurs distances, ralentissent dans les virages, s'arrêtent aux
 * feux et devant les piétons. Les feux sont simulés : leurs vrais réglages sont inconnus.
 * ============================================================================
 */

const MAGIC = 0x31435350; // 'PSC1'
const CELL = 120;
const SPEED = [9.5, 8.6, 8, 6.4, 3.6]; // m/s par catégorie de rue
const DENSITY = [6, 4, 2.6, 1, 0.3];
const LEVELS = {
  eco: { cars: 36, walkers: 70, parked: 110, carReach: 230, walkReach: 100 },
  balanced: { cars: 120, walkers: 220, parked: 190, carReach: 330, walkReach: 150 },
  ultra: { cars: 200, walkers: 380, parked: 280, carReach: 430, walkReach: 210 },
};
const MAX = { cars: 200, walkers: 380, parked: 1400 };

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const angleDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

function parse(buffer) {
  const [magic, carEdges, walkEdges, carNodes, walkNodes, parkCount] = new Uint32Array(buffer, 0, 6);
  if (magic !== MAGIC) throw new Error('Format paris-circulation.bin invalide');
  const view = new DataView(buffer);
  let o = 24;
  const sousLesVoies = (p) => {
    const k = (p.length >> 2) * 2;
    const u = (p[k] - 2323) * 0.828 + (p[k + 1] - 2343) * -0.561;
    return u > 4 && u < 169 && Math.abs((p[k] - 2323) * 0.561 + (p[k + 1] - 2343) * 0.828) < 14;
  };
  function network(edgeCount, nodeCount, directed) {
    const edges = [];
    const out = Array.from({ length: nodeCount }, () => []);
    const grid = new Map();
    for (let i = 0; i < edgeCount; i++) {
      const a = view.getUint32(o, true);
      const b = view.getUint32(o + 4, true);
      const n = view.getUint8(o + 8);
      const flags = view.getUint8(o + 9);
      const left = view.getUint8(o + 10) / 10;
      const right = view.getUint8(o + 11) / 10;
      o += 12;
      const pts = new Float32Array(n * 2);
      for (let k = 0; k < n * 2; k++, o += 2) pts[k] = view.getInt16(o, true) / 4;
      let heights = null;
      let plusHaut = -Infinity; // sur les relevés d'origine
      if (flags & 16) {
        heights = new Float32Array(n);
        for (let k = 0; k < n; k++, o += 2) {
          const h = view.getInt16(o, true) / 20;
          plusHaut = Math.max(plusHaut, h);
          heights[k] = recale(pts[k * 2], pts[k * 2 + 1], h, directed);
        }
      }
      const at = new Float32Array(n);
      for (let k = 1; k < n; k++) at[k] = at[k - 1] + Math.hypot(pts[k * 2] - pts[k * 2 - 2], pts[k * 2 + 1] - pts[k * 2 - 1]);
      if (at[n - 1] < 0.3) continue;
      const e = { id: edges.length, a, b, pts, at, len: at[n - 1], heights, kind: flags & 7, oneway: Boolean(flags & 8), flags, left, right };
      // Au-dessus de l'eau sans tablier dessous (relevé par scripts/carte-ville/10b_ponts_pietons.py) : ni passant ni voiture
      e.eau = directed ? Boolean(heights) && plusHaut < -1 : Boolean(flags & 32) || (Boolean(heights) && plusHaut < 0.5);
      if (sousLesVoies(pts)) e.eau = true; // la rue de Rambouillet passe sous les voies de la gare de Lyon
      // Chemin tracé dans la chaussée (relevé par 10c_trottoirs_pietons.py) : les passants prennent le trottoir
      e.interdit = e.eau || (!directed && (Boolean(flags & 64) || (!heights && barre(pts))));
      edges.push(e);
      out[a].push([e, 1]);
      if (!directed || !e.oneway) out[b].push([e, -1]);
      const cells = new Set();
      for (let k = 0; k < n; k++) cells.add(`${Math.floor(pts[k * 2] / CELL)},${Math.floor(pts[k * 2 + 1] / CELL)}`);
      cells.forEach((c) => {
        if (!grid.has(c)) grid.set(c, []);
        grid.get(c).push(e);
      });
    }
    return { edges, out, grid };
  }
  const roads = network(carEdges, carNodes, true);
  const paths = network(walkEdges, walkNodes, false);
  const parked = new Map();
  for (let i = 0; i < parkCount; i++, o += 6) {
    const p = { x: view.getInt16(o, true) / 4, z: view.getInt16(o + 2, true) / 4, yaw: (view.getUint8(o + 4) / 255) * Math.PI * 2, kind: view.getUint8(o + 5), i };
    const key = `${Math.floor(p.x / CELL)},${Math.floor(p.z / CELL)}`;
    if (!parked.has(key)) parked.set(key, []);
    parked.get(key).push(p);
  }
  return { roads, paths, parked };
}

/** Position à la distance s sur un tronçon, décalée de lat mètres vers la droite du sens de marche. */
function sample(edge, dir, s, lat, out) {
  const d = Math.max(0, Math.min(edge.len, dir > 0 ? s : edge.len - s));
  const { at, pts } = edge;
  let k = 1;
  while (k < at.length - 1 && at[k] < d) k++;
  const span = at[k] - at[k - 1] || 1;
  const t = (d - at[k - 1]) / span;
  const dx = ((pts[k * 2] - pts[k * 2 - 2]) / span) * dir;
  const dz = ((pts[k * 2 + 1] - pts[k * 2 - 1]) / span) * dir;
  out.x = pts[k * 2 - 2] + (pts[k * 2] - pts[k * 2 - 2]) * t - dz * lat;
  out.z = pts[k * 2 - 1] + (pts[k * 2 + 1] - pts[k * 2 - 1]) * t + dx * lat;
  out.yaw = Math.atan2(dx, dz);
  out.y = edge.heights ? edge.heights[k - 1] + (edge.heights[k] - edge.heights[k - 1]) * t : null;
  return out;
}

// --- Formes -------------------------------------------------------------------------------------

// Chaque sommet porte : couleur, lumière (1 phare, 2 feu arrière, 3 intérieur), et s'il prend la couleur du véhicule
export function part(geo, hex, { glow = 0, tint = 0, limb = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const c = new THREE.Color(hex);
  const col = new Float32Array(n * 3);
  const kit = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c.toArray(col, i * 3);
    kit.set([glow, tint, limb], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aKit', new THREE.BufferAttribute(kit, 3));
  g.deleteAttribute('uv');
  return g;
}
const box = (w, h, d, x, y, z, hex, kit) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, kit);
// Volume défini par son profil (z, y), plus étroit en haut
function hull(profile, halfW, topHalfW, hex, kit) {
  const ys = profile.map((p) => p[1]);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  const w = (y) => halfW + ((topHalfW - halfW) * (y - y0)) / (y1 - y0);
  const pos = [];
  const n = profile.length;
  for (let i = 0; i < n; i++) {
    const [za, ya] = profile[i];
    const [zb, yb] = profile[(i + 1) % n];
    pos.push(-w(ya), ya, za, w(ya), ya, za, w(yb), yb, zb, -w(ya), ya, za, w(yb), yb, zb, -w(yb), yb, zb);
  }
  for (let i = 1; i < n - 1; i++) {
    const [a, b, c] = [profile[0], profile[i], profile[i + 1]];
    pos.push(w(a[1]), a[1], a[0], w(c[1]), c[1], c[0], w(b[1]), b[1], b[0]);
    pos.push(-w(a[1]), a[1], a[0], -w(b[1]), b[1], b[0], -w(c[1]), c[1], c[0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return part(g, hex, kit);
}
function wheels(track, front, back, r, width = 0.2) {
  const list = [];
  [[-1, front], [1, front], [-1, back], [1, back]].forEach(([s, z]) => {
    list.push(part(new THREE.CylinderGeometry(r, r, width, 10).rotateZ(Math.PI / 2).translate(s * track, r, z), 0x17181a));
    list.push(part(new THREE.CylinderGeometry(r * 0.55, r * 0.55, width + 0.02, 8).rotateZ(Math.PI / 2).translate(s * track, r, z), 0x9a9da1));
  });
  return list;
}
const lights = (w, front, back, y) => [
  ...[-1, 1].map((s) => box(0.34, 0.14, 0.05, s * w, y, front, 0xf3f1e6, { glow: 1 })),
  ...[-1, 1].map((s) => box(0.3, 0.15, 0.05, s * w, y + 0.06, -back, 0x8f1512, { glow: 2 })),
];
const TINT = { tint: 1 };
const GLASS = 0x1b2329;

function carGeometry({ long, height, hood, boot, sign }) {
  const f = long / 2;
  const belt = height * 0.62;
  const body = hull([[-f, 0.32], [f, 0.32], [f, 0.62], [f - 0.12, 0.74], [f - hood, belt], [-f + boot, belt], [-f + 0.04, belt - 0.04]], 0.89, 0.84, 0xffffff, TINT);
  const cabin = hull([[-f + boot * 0.35 + 0.1, belt], [f - hood + 0.12, belt], [f - hood - 0.62, height], [-f + boot + 0.25, height]], 0.8, 0.62, GLASS);
  const roof = box(1.2, 0.05, f * 2 - hood - boot - 0.85, 0, height + 0.01, (f - hood - 0.62 - f + boot + 0.25) / 2, 0xffffff, TINT);
  const parts = [body, cabin, roof, ...wheels(0.79, f - 0.82, -f + 0.78, 0.32), ...lights(0.6, f - 0.03, f - 0.0, 0.66), box(0.5, 0.11, 0.02, 0, 0.48, -f - 0.01, 0xe6e6df)];
  if (sign) parts.push(box(0.42, 0.15, 0.16, 0, height + 0.12, 0.1, 0xf4f4ee, { glow: 3 }));
  return mergeGeometries(parts);
}
function vanGeometry() {
  return mergeGeometries([
    hull([[-2.6, 0.36], [2.6, 0.36], [2.6, 0.95], [2.0, 1.3], [1.35, 2.2], [-2.6, 2.25]], 0.98, 0.9, 0xffffff, TINT),
    hull([[1.9, 1.33], [2.02, 1.33], [1.42, 2.08], [1.3, 2.08]], 0.93, 0.86, GLASS),
    box(1.99, 0.55, 0.75, 0, 1.6, 1.05, GLASS),
    ...wheels(0.86, 1.75, -1.7, 0.36), ...lights(0.72, 2.6, 2.6, 0.85),
  ]);
}
function busGeometry() {
  const parts = [
    hull([[-5.9, 0.32], [5.9, 0.32], [5.95, 1.2], [5.75, 2.95], [-5.9, 2.95]], 1.27, 1.22, 0xf1f2ee),
    box(2.57, 0.55, 11.6, 0, 0.72, 0, 0x4fb9a5), // vert d'eau des bus parisiens
    box(2.6, 1.05, 11.0, 0, 1.75, -0.15, GLASS, { glow: 3 }),
    box(2.2, 1.35, 0.06, 0, 1.75, 5.93, GLASS),
    box(1.7, 0.28, 0.06, 0, 2.68, 5.86, 0xffb52e, { glow: 1 }),
    ...wheels(1.13, 3.4, -2.9, 0.48, 0.28), ...lights(0.95, 5.97, 5.92, 0.62),
  ];
  for (let z = -4.6; z < 5; z += 1.55) [-1, 1].forEach((s) => parts.push(box(0.02, 1.08, 0.09, s * 1.305, 1.75, z, 0xf1f2ee)));
  return mergeGeometries(parts);
}
const ring = (r, z) => part(new THREE.TorusGeometry(r, 0.03, 4, 12).rotateY(Math.PI / 2).translate(0, r + 0.02, z), 0x1a1b1d);
const rod = (y0, z0, y1, z1, r, hex, kit) => {
  const len = Math.hypot(y1 - y0, z1 - z0);
  return part(new THREE.BoxGeometry(r, len, r).rotateX(Math.atan2(z1 - z0, y1 - y0)).translate(0, (y0 + y1) / 2, (z0 + z1) / 2), hex, kit);
};
function bikeGeometry(rider) {
  const parts = [ring(0.33, 0.54), ring(0.33, -0.54),
    rod(0.35, -0.54, 0.86, -0.18, 0.05, 0xffffff, TINT), rod(0.38, -0.05, 0.86, -0.18, 0.05, 0xffffff, TINT),
    rod(0.38, -0.05, 0.85, 0.42, 0.06, 0xffffff, TINT), rod(0.35, 0.54, 1.02, 0.38, 0.05, 0xffffff, TINT),
    box(0.5, 0.04, 0.05, 0, 1.04, 0.38, 0x222325), box(0.16, 0.06, 0.26, 0, 0.92, -0.2, 0x222325),
    box(0.09, 0.08, 0.05, 0, 0.92, 0.46, 0xf3f1e6, { glow: 1 }), box(0.07, 0.06, 0.04, 0, 0.72, -0.62, 0x8f1512, { glow: 2 })];
  if (rider) parts.push(...riderParts(0.96, -0.16));
  return mergeGeometries(parts);
}
function scooterGeometry(rider) {
  const parts = [ring(0.25, 0.66), ring(0.25, -0.6),
    box(0.34, 0.36, 0.8, 0, 0.55, -0.42, 0xffffff, TINT), box(0.32, 0.1, 0.72, 0, 0.78, -0.4, 0x1d1e20),
    box(0.36, 0.1, 0.5, 0, 0.34, 0.12, 0x2a2b2e), box(0.38, 0.62, 0.1, 0, 0.68, 0.44, 0xffffff, TINT),
    box(0.62, 0.05, 0.06, 0, 1.06, 0.4, 0x222325), box(0.2, 0.12, 0.06, 0, 0.92, 0.51, 0xf3f1e6, { glow: 1 }), box(0.2, 0.08, 0.05, 0, 0.66, -0.84, 0x8f1512, { glow: 2 })];
  if (rider) parts.push(...riderParts(0.86, -0.36), part(new THREE.SphereGeometry(0.155, 8, 6).translate(0, 1.66, -0.2), 0x26282c));
  return mergeGeometries(parts);
}
function riderParts(seat, z) {
  return [
    rod(seat, z, seat + 0.55, z + 0.18, 0.34, 0x3b4654), // buste
    part(new THREE.SphereGeometry(0.115, 7, 6).translate(0, seat + 0.72, z + 0.24), 0xd1a183),
    part(new THREE.SphereGeometry(0.125, 7, 5).translate(0, seat + 0.76, z + 0.21), 0x33271f),
    ...[-0.12, 0.12].map((x) => part(new THREE.BoxGeometry(0.13, 0.5, 0.14).rotateX(-1.0).translate(x, seat - 0.12, z + 0.24), 0x2b3140)),
    ...[-0.12, 0.12].map((x) => part(new THREE.BoxGeometry(0.11, 0.46, 0.12).rotateX(0.25).translate(x, seat - 0.44, z + 0.38), 0x2b3140)),
    ...[-0.2, 0.2].map((x) => part(new THREE.BoxGeometry(0.09, 0.09, 0.5).rotateX(0.35).translate(x, seat + 0.32, z + 0.38), 0x3b4654)),
  ];
}
function walkerGeometry() {
  const list = [];
  // tint : 1 haut, 2 pantalon, 3 peau, 4 cheveux ; limb : ±1 jambe, ±2 bras
  [-1, 1].forEach((s) => {
    list.push(part(new THREE.CylinderGeometry(0.085, 0.06, 0.84, 5).translate(s * 0.085, 0.46, 0), 0xffffff, { tint: 2, limb: s }));
    list.push(box(0.1, 0.08, 0.25, s * 0.085, 0.04, 0.04, 0x1f1c1a, { limb: s }));
    list.push(part(new THREE.CylinderGeometry(0.05, 0.042, 0.58, 5).translate(s * 0.235, 1.12, 0), 0xffffff, { tint: 1, limb: s * 2 }));
    list.push(box(0.07, 0.1, 0.08, s * 0.235, 0.79, 0, 0xffffff, { tint: 3, limb: s * 2 }));
  });
  list.push(part(new THREE.CylinderGeometry(0.2, 0.165, 0.62, 8).scale(1, 1, 0.66).translate(0, 1.12, 0), 0xffffff, { tint: 1 }));
  list.push(part(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 5).translate(0, 1.47, 0), 0xffffff, { tint: 3 }));
  list.push(part(new THREE.SphereGeometry(0.105, 8, 6).scale(0.92, 1.15, 1).translate(0, 1.6, 0.01), 0xffffff, { tint: 3 }));
  list.push(part(new THREE.SphereGeometry(0.115, 8, 4, 0, Math.PI * 2, 0, 1.75).scale(0.95, 1.1, 1.02).translate(0, 1.625, -0.018), 0xffffff, { tint: 4 }));
  return mergeGeometries(list);
}
function umbrellaGeometry() {
  return mergeGeometries([
    part(new THREE.ConeGeometry(0.55, 0.24, 8, 1, true).translate(0, 2.08, 0.05), 0xffffff, TINT),
    box(0.02, 0.95, 0.02, 0.1, 1.62, 0.12, 0x2a2b2e),
  ]);
}

// --- Matériaux ----------------------------------------------------------------------------------

const KIT_COLOR = /* glsl */ `
  vKit = aKit;
  vColor = color;
  if (aKit.y > 0.5 && aKit.y < 1.5) vColor *= instanceColor;`;

function vehicleMaterial(uLights) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15 });
  mat.userData.surface = (shader) => {
    shader.uniforms.uLights = uLights;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aKit;\nvarying vec3 vKit;')
      .replace('#include <color_vertex>', KIT_COLOR);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLights;\nvarying vec3 vKit;')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        if (vKit.x > 2.5) totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * uLights * 0.34;
        else if (vKit.x > 1.5) totalEmissiveRadiance += vec3(1.0, 0.05, 0.02) * (0.05 + uLights * 1.5);
        else if (vKit.x > 0.5) totalEmissiveRadiance += vColor * (0.05 + uLights * 2.2);`);
  };
  mat.customProgramCacheKey = () => 'vehicules';
  return mat;
}
function walkerMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  mat.userData.surface = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aKit;\nattribute vec4 aWalk;\nvarying vec3 vKit;')
      .replace('#include <color_vertex>', /* glsl */ `${KIT_COLOR}
        if (aKit.y > 1.5 && aKit.y < 2.5) vColor = mix(vec3(0.02, 0.027, 0.05), vec3(0.30, 0.25, 0.19), aWalk.w * aWalk.w);
        else if (aKit.y > 2.5 && aKit.y < 3.5) vColor = mix(vec3(0.75, 0.47, 0.34), vec3(0.13, 0.06, 0.035), aWalk.z);
        else if (aKit.y > 3.5) vColor = mix(vec3(0.02, 0.014, 0.01), vec3(0.32, 0.19, 0.08), fract(aWalk.w * 7.3) * (1.0 - aWalk.z));`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        if (aKit.z > 4.5) {
          // Vêtements d'autrefois : robe et coiffe (5) ou chapeau (6), selon le passant
          bool femme = fract(aWalk.w * 5.7) > 0.5;
          if ((aKit.z < 5.5) != femme) transformed = vec3(0.0, 0.9, 0.0);
        } else if (aKit.z != 0.0) {
          bool bras = abs(aKit.z) > 1.5;
          float pivot = bras ? 1.40 : 0.88;
          float a = sin(aWalk.x) * aWalk.y * sign(aKit.z) * (bras ? -0.8 : 1.0);
          // aWalk.y négatif : bras droit levé, il tient un parapluie
          if (aWalk.y < 0.0) {
            a = -a;
            if (aKit.z > 1.5) a = -2.1;
          }
          vec2 p = vec2(transformed.y - pivot, transformed.z);
          transformed.y = pivot + p.x * cos(a) - p.y * sin(a);
          transformed.z = p.x * sin(a) + p.y * cos(a);
        }`);
  };
  mat.customProgramCacheKey = () => 'passants';
  return mat;
}

const PAINT = [0xe9eaec, 0xe9eaec, 0xb9bdc2, 0x8f949a, 0x54585e, 0x22252a, 0x1b1d21, 0x1f3352, 0x6f1d20, 0x35506b, 0x4d5b4c, 0xb8a58a];
const CLOTHES = [0x1f242c, 0x2c3440, 0x3d3a37, 0x6b5b47, 0xa58b66, 0x7a2b2b, 0x35506b, 0x4c5d47, 0xc9c4b8, 0x8f8f92, 0xb3552f, 0x2f5f5a, 0xe6e1d5, 0x5b3e55];
const VELIB = [0x5fae5a, 0x5fae5a, 0x3fa7c4];
const TYPES = {
  berline: { half: 2.25, share: 34 }, citadine: { half: 1.95, share: 34 }, taxi: { half: 2.25, share: 9 }, fourgon: { half: 2.6, share: 9 },
  bus: { half: 5.95, share: 5 }, velo: { half: 0.9, share: 16, bike: true }, scooter: { half: 0.95, share: 9 },
};

export function createCityLife({ scene, camera, perf, lighting, meteo, onReady }) {
  const group = new THREE.Group();
  group.name = 'CirculationParis';
  scene.add(group);
  const uLights = { value: 0 };
  // velo : position du visiteur en balade à vélo (js/velo.js), ou null
  const state = { ready: false, stopped: 0, velo: null };
  let net = null;
  let mesh = null;
  const cars = [];
  const walkers = [];
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const tint = new THREE.Color();
  const P = { x: 0, y: 0, z: 0, yaw: 0 };
  const Q = { x: 0, y: 0, z: 0, yaw: 0 };
  const center = { x: 1e9, z: 1e9, scale: 1 };
  const parkedAt = { x: 1e9, z: 1e9, quality: '' };
  const look = new THREE.Vector3();
  const frustum = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 4);
  let clock = 0;
  let frame = 0;
  let types = TYPES;
  let allure = 1;
  let foule = 1;
  let epoque = null;

  function build() {
    const mat = vehicleMaterial(uLights);
    const make = (geo, cap, name, material = mat) => {
      const m = new THREE.InstancedMesh(geo, material, cap);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      m.name = name;
      group.add(m);
      return m;
    };
    const berline = carGeometry({ long: 4.5, height: 1.45, hood: 1.25, boot: 0.75 });
    const citadine = carGeometry({ long: 3.9, height: 1.52, hood: 0.95, boot: 0.15 });
    const fourgon = vanGeometry();
    mesh = {
      moving: {
        berline: make(berline, MAX.cars, 'Berlines'),
        citadine: make(citadine, MAX.cars, 'Citadines'),
        taxi: make(carGeometry({ long: 4.5, height: 1.47, hood: 1.2, boot: 0.7, sign: true }), 60, 'Taxis'),
        fourgon: make(fourgon, 60, 'Fourgons'),
        bus: make(busGeometry(), 30, 'Bus'),
        velo: make(bikeGeometry(true), 90, 'Cyclistes'),
        scooter: make(scooterGeometry(true), 60, 'Scooters'),
      },
      parked: [
        make(berline, MAX.parked, 'StationnementBerlines'),
        make(scooterGeometry(false), MAX.parked, 'StationnementScooters'),
        make(bikeGeometry(false), MAX.parked, 'StationnementVelos'),
        make(fourgon, 200, 'StationnementLivraison'),
        make(citadine, MAX.parked, 'StationnementCitadines'),
      ],
    };
    // Les véhicules garés ont leurs feux éteints
    const off = vehicleMaterial({ value: 0 });
    mesh.parked.forEach((m) => { m.material = off; });

    const walkGeo = walkerGeometry();
    mesh.walkers = make(walkGeo, MAX.walkers, 'Passants', walkerMaterial());
    mesh.walk = new THREE.InstancedBufferAttribute(new Float32Array(MAX.walkers * 4), 4);
    mesh.walk.setUsage(THREE.DynamicDrawUsage);
    walkGeo.setAttribute('aWalk', mesh.walk);
    const cloth = vehicleMaterial({ value: 0 });
    cloth.side = THREE.DoubleSide;
    cloth.roughness = 0.9;
    mesh.umbrellas = make(umbrellaGeometry(), MAX.walkers, 'Parapluies', cloth);

    // Lumière des phares sur la chaussée
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    const k = g.createRadialGradient(32, 100, 2, 32, 74, 70);
    k.addColorStop(0, 'rgba(255,240,205,0.85)');
    k.addColorStop(0.35, 'rgba(255,230,190,0.30)');
    k.addColorStop(1, 'rgba(255,225,180,0)');
    g.fillStyle = k;
    g.setTransform(0.5, 0, 0, 1, 16, 0);
    g.fillRect(-32, 0, 128, 128);
    mesh.beamMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    mesh.beams = make(new THREE.PlaneGeometry(3.4, 9).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 4.4), MAX.cars, 'Phares', mesh.beamMat);
    installLampLight(group);
  }

  // --- Choix du chemin ---------------------------------------------------------------------------

  function nearEdges(network, reach) {
    const list = [];
    const seen = new Set();
    const n = Math.ceil(reach / CELL);
    const cx = Math.floor(center.x / CELL);
    const cz = Math.floor(center.z / CELL);
    for (let a = -n; a <= n; a++) {
      for (let b = -n; b <= n; b++) {
        for (const e of network.grid.get(`${cx + a},${cz + b}`) || []) {
          if (seen.has(e)) continue;
          seen.add(e);
          list.push(e);
        }
      }
    }
    return list;
  }
  let pool = { cars: [], carSum: 0, walk: [], walkSum: 0 };
  function refreshPool(reach) {
    const weigh = (list, w) => {
      let sum = 0;
      return [list.map((e) => [e, (sum += e.len * w(e))]), sum];
    };
    const [c, cs] = weigh(nearEdges(net.roads, reach.carReach * center.scale), (e) => (e.eau ? 0 : 1) * DENSITY[e.kind] * Math.max(0.7, Math.min(3, (e.left + e.right) / 9)));
    const [w, ws] = weigh(nearEdges(net.paths, reach.walkReach * center.scale), (e) => (e.interdit ? 0 : e.kind === 1 ? 0.06 : e.kind === 2 ? 3 : 1));
    pool = { cars: c, carSum: cs, walk: w, walkSum: ws };
  }
  function draw(list, sum) {
    if (!list.length) return null;
    const v = Math.random() * sum;
    let a = 0;
    let b = list.length - 1;
    while (a < b) {
      const m = (a + b) >> 1;
      if (list[m][1] < v) a = m + 1;
      else b = m;
    }
    return list[a][0];
  }
  const inView = (x, y, z) => {
    ball.center.set(x, y, z);
    return frustum.intersectsSphere(ball);
  };

  // Voie : décalage latéral (positif à droite), selon la largeur réelle et le stationnement
  function laneOffset(e, dir, bike) {
    const l = dir > 0 ? e.left : e.right;
    const r = dir > 0 ? e.right : e.left;
    const parkedRight = e.flags & (dir > 0 ? 64 : 32) ? 2.1 : 0.3;
    const parkedLeft = e.flags & (dir > 0 ? 32 : 64) ? 2.1 : 0.3;
    const right = Math.max(0.8, r - parkedRight);
    const left = e.oneway ? -Math.max(0.8, l - parkedLeft) : 0;
    if (bike) return Math.max(left + 0.5, right - 0.6);
    const lanes = Math.max(1, Math.min(3, Math.floor((right - left) / 2.9)));
    const lane = Math.floor(Math.random() * lanes);
    return right - ((right - left) * (lane + 0.5)) / lanes;
  }
  function nextRoad(car) {
    const { edge, dir } = car;
    const node = dir > 0 ? edge.b : edge.a;
    const options = net.roads.out[node].filter(([e]) => e !== edge && !e.eau);
    const list = options.length ? options : net.roads.out[node];
    sample(edge, dir, edge.len, 0, Q);
    const yaw = Q.yaw;
    let best = list[0];
    let score = -1;
    for (const opt of list) {
      if (car.type === 'bus' && opt[0].kind > 2 && list.length > 1) continue;
      sample(opt[0], opt[1], 0, 0, Q);
      const turn = Math.abs(angleDiff(Q.yaw, yaw));
      const s = (Math.cos(turn) + 1.15) * DENSITY[opt[0].kind] * (0.25 + Math.random());
      if (s > score) {
        score = s;
        best = opt;
      }
    }
    sample(best[0], best[1], 0, 0, Q);
    car.next = best;
    car.turn = Math.abs(angleDiff(Q.yaw, yaw));
  }

  function spawnCar(car, first) {
    for (let k = 0; k < 14; k++) {
      const e = draw(pool.cars, pool.carSum);
      if (!e || e.eau || (car.type === 'bus' && e.kind > 2) || (e.kind === 4 && !types[car.type].bike)) continue;
      const dir = e.oneway || Math.random() < 0.5 ? 1 : -1;
      const s = Math.random() * e.len;
      const lat = laneOffset(e, dir, types[car.type].bike);
      sample(e, dir, s, lat, P);
      const y = P.y ?? getParisElevation(P.x, P.z);
      const d = Math.hypot(P.x - camera.position.x, y - camera.position.y, P.z - camera.position.z);
      if (d < 14 || (!first && d < 260 && inView(P.x, y, P.z))) continue;
      if (cars.some((c) => c !== car && c.alive && Math.hypot(c.x - P.x, c.z - P.z) < c.half + car.half + 2.5)) continue;
      Object.assign(car, { alive: true, edge: e, dir, s, lat, v: SPEED[e.kind] * 0.6, x: P.x, z: P.z, y: y + 0.06, yaw: P.yaw, pitch: 0, wait: 0 });
      nextRoad(car);
      return;
    }
    car.alive = false;
  }
  /** Place du passant en travers de son chemin, sans déborder sur la chaussée. gout : son envie, de -1 à 1. */
  function ecartPassant(e, dir, gout) {
    if (e.kind === 1) return gout * 0.9;
    const envie = gout * (e.kind === 2 ? 2.6 : 0.7);
    const [l, r] = dir > 0 ? [e.left, e.right] : [e.right, e.left];
    return Math.max(-l, Math.min(r, envie));
  }
  function spawnWalker(w, first) {
    for (let k = 0; k < 10; k++) {
      const e = draw(pool.walk, pool.walkSum);
      if (!e) break;
      if (e.interdit) continue;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const s = Math.random() * e.len;
      const lat = ecartPassant(e, dir, w.gout);
      sample(e, dir, s, lat, P);
      const y = P.y ?? getParisElevation(P.x, P.z);
      const d = Math.hypot(P.x - camera.position.x, y - camera.position.y, P.z - camera.position.z);
      if (d < 4 || (!first && d < 110 && inView(P.x, y, P.z))) continue;
      Object.assign(w, { alive: true, edge: e, dir, s, lat, x: P.x, z: P.z, y: y + 0.1, yaw: P.yaw });
      return;
    }
    w.alive = false;
  }

  function newCar() {
    let r = Math.random() * Object.values(types).reduce((a, t) => a + t.share, 0);
    const type = Object.keys(types).find((k) => (r -= types[k].share) < 0) || Object.keys(types)[0];
    const color = type === 'velo' ? pick([...VELIB, ...PAINT]) : type === 'taxi' ? pick([0x1b1d21, 0x22252a, 0x54585e]) : type === 'fourgon' ? pick([0xe9eaec, 0xe9eaec, 0xe0b52e, 0x35506b]) : pick(PAINT);
    return { type, half: types[type].half, color: epoque ? pick(types[type].couleurs) : color, temper: rand(0.85, 1.12), alive: false };
  }
  function newWalker() {
    return { color: pick(CLOTHES), umbrella: pick([0x1f242c, 0x1f242c, 0x7a2b2b, 0x35506b, 0xc9a23a, 0xd8d4ca, 0x2f5f5a]), keen: Math.random(), speed: rand(0.95, 1.6), phase: rand(0, 6), size: rand(0.9, 1.06), gout: rand(-1, 1), skin: Math.random() ** 2, legs: Math.random(), alive: false };
  }

  /** Feu à la fin d'un tronçon : deux directions croisées passent à tour de rôle. */
  function isRed(car) {
    const { edge, dir } = car;
    if (epoque || edge.kind > 2 || edge.flags & 128) return false;
    const node = dir > 0 ? edge.b : edge.a;
    if (net.roads.out[node].length < 3 && !(net.roads.out[node].length === 2 && car.turn > 0.6)) return false;
    const phase = (clock + node * 5.7) % 40;
    const axis = Math.abs(Math.sin(car.endYaw ?? car.yaw)) > 0.707 ? 0 : 20;
    const t = (phase - axis + 40) % 40;
    return t > 16.5;
  }

  /** Écart d'une voiture pour doubler le vélo du visiteur ou le croiser, si la rue est assez large. */
  function decalage(c) {
    const { velo } = state;
    if (!velo || Math.abs(velo.y - c.y) > 2.4) return 0;
    const dx = velo.x - c.x;
    const dz = velo.z - c.z;
    const ahead = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw);
    if (ahead < -5 || ahead > 20) return 0;
    const side = dz * Math.sin(c.yaw) - dx * Math.cos(c.yaw) + (c.decal || 0); // > 0 : le vélo est à droite
    if (Math.abs(side) > 6) return 0;
    const e = c.edge;
    const right = (c.dir > 0 ? e.right : e.left) - (e.flags & (c.dir > 0 ? 64 : 32) ? 2.1 : 0.2) - 0.95;
    const left = e.oneway ? -((c.dir > 0 ? e.left : e.right) - (e.flags & (c.dir > 0 ? 32 : 64) ? 2.1 : 0.2) - 0.95) : 0.2;
    if (Math.cos(velo.yaw - c.yaw) < -0.4) return Math.max(0, right - c.lat);
    const wanted = Math.min(0, side - 1.95);
    return c.lat + wanted >= left ? wanted : 0;
  }

  function updateCars(dt, reach) {
    const lanes = new Map();
    const crossing = walkers.filter((w) => w.alive && w.edge.kind === 1);
    for (const c of cars) {
      if (!c.alive) continue;
      const key = c.edge.id * 2 + (c.dir > 0 ? 0 : 1);
      if (!lanes.has(key)) lanes.set(key, []);
      lanes.get(key).push(c);
    }
    const reachOut = reach.carReach * center.scale * 1.25;
    for (const c of cars) {
      if (!c.alive || Math.hypot(c.x - center.x, c.z - center.z) > reachOut || c.wait > 45 || (epoque && c.edge.eau)) {
        spawnCar(c, false);
        continue;
      }
      const bike = types[c.type].bike;
      let target = (bike ? 4.6 : SPEED[c.edge.kind]) * allure * c.temper;
      const left = c.edge.len - c.s;
      let gap = Infinity;
      // Véhicule devant, sur ce tronçon puis sur le suivant
      for (const other of lanes.get(c.edge.id * 2 + (c.dir > 0 ? 0 : 1)) || []) {
        if (other !== c && other.s > c.s && Math.abs(other.lat - c.lat) < 1.5) gap = Math.min(gap, other.s - c.s - other.half - c.half - 1.6);
      }
      if (left < 30 && c.next) {
        for (const other of lanes.get(c.next[0].id * 2 + (c.next[1] > 0 ? 0 : 1)) || []) {
          if (other !== c && other.s < 25) gap = Math.min(gap, left + other.s - other.half - c.half - 1.6);
        }
        if (left > 4 && left < 30 && isRed(c)) gap = Math.min(gap, left - c.half - 4.2);
        if (left < 12) target = Math.min(target, c.turn > 0.9 ? 3.6 : c.turn > 0.4 ? 5.2 : target);
      }
      // Piéton sur la chaussée, juste devant
      const sx = Math.sin(c.yaw);
      const sz = Math.cos(c.yaw);
      for (const w of crossing) {
        const dx = w.x - c.x;
        const dz = w.z - c.z;
        const ahead = dx * sx + dz * sz;
        if (ahead > 0 && ahead < 14 && Math.abs(dx * sz - dz * sx) < 1.9) gap = Math.min(gap, ahead - c.half - 1.4);
      }
      // Le visiteur à pied aussi
      if (Math.abs(camera.position.y - c.y - 1.2) < 1.8) {
        const dx = camera.position.x - c.x;
        const dz = camera.position.z - c.z;
        const ahead = dx * sx + dz * sz;
        if (ahead > 0 && ahead < 14 && Math.abs(dx * sz - dz * sx) < 1.7) gap = Math.min(gap, ahead - c.half - 1.8);
      }
      if (gap < Infinity) target = Math.min(target, gap <= 0.15 ? 0 : Math.sqrt(2 * 2.6 * gap));
      c.v += Math.max(-7 * dt, Math.min(2.1 * dt, target - c.v));
      if (c.v < 0.02) c.v = 0;
      c.wait = c.v < 0.1 ? c.wait + dt : 0;
      c.s += c.v * dt;
      if (c.s >= c.edge.len) {
        c.s -= c.edge.len;
        [c.edge, c.dir] = c.next;
        c.s = Math.min(c.s, c.edge.len);
        const old = c.lat;
        c.lat = laneOffset(c.edge, c.dir, bike);
        // Rester dans la même file si elle existe encore
        if (c.edge.oneway && Math.abs(old - c.lat) > 1.4 && old < c.edge.right - 1 && old > -c.edge.left + 1) c.lat = old;
        nextRoad(c);
        sample(c.edge, c.dir, c.edge.len, 0, Q);
        c.endYaw = Q.yaw;
      }
      c.decal = (c.decal || 0) + (decalage(c) - (c.decal || 0)) * Math.min(1, dt * 1.6);
      sample(c.edge, c.dir, c.s, c.lat + c.decal, P);
      // Trajectoire arrondie dans les carrefours
      const soft = 1 - Math.exp(-dt * Math.max(1.2, c.v) * 0.42);
      const far = Math.hypot(P.x - c.x, P.z - c.z);
      if (far > 14) {
        c.x = P.x;
        c.z = P.z;
        c.yaw = P.yaw;
      } else if (c.v > 0) {
        c.x += (P.x - c.x) * soft;
        c.z += (P.z - c.z) * soft;
        c.yaw += angleDiff(P.yaw, c.yaw) * soft * 0.9;
      }
      const y = (P.y ?? getParisElevation(c.x, c.z)) + 0.06;
      const rise = (y - c.y) / Math.max(0.05, c.v * dt);
      c.y = y;
      if (c.v > 0.5) c.pitch += (Math.max(-0.2, Math.min(0.2, -Math.atan(rise))) - c.pitch) * Math.min(1, dt * 4);
    }
  }

  function updateWalkers(dt, reach) {
    const out = reach.walkReach * center.scale * 1.25;
    const slow = 1 + meteo.levels.pluie * 0.2 - meteo.levels.neige * 0.2;
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      if (!w.alive || Math.hypot(w.x - center.x, w.z - center.z) > out) {
        spawnWalker(w, false);
        continue;
      }
      let v = w.speed * slow * (w.edge.kind === 1 ? 1.2 : 1);
      // Le visiteur arrive à vélo : on attend pour traverser, et on s'écarte si on est sur son chemin
      let push = 0;
      const { velo } = state;
      if (velo && Math.abs(w.y - velo.y) < 2.4 && Math.abs(w.x - velo.x) < 18 && Math.abs(w.z - velo.z) < 18) {
        const sx = Math.sin(velo.yaw);
        const sz = Math.cos(velo.yaw);
        const ahead = (w.x - velo.x) * sx + (w.z - velo.z) * sz;
        const side = (w.z - velo.z) * sx - (w.x - velo.x) * sz;
        const near = ahead > -1 && ahead < 4 + velo.v * (velo.sonne > 0 ? 3 : 1.8);
        if (near && velo.v > 0.8 && w.edge.kind === 1 && Math.abs(side) > 1.1 && Math.abs(side) < 4) v = 0;
        else if (near && Math.abs(side - (w.push || 0)) < 1.2) push = (side >= 0 ? 1 : -1) * 1.3 - (side - (w.push || 0));
      }
      w.push = (w.push || 0) + (push - (w.push || 0)) * Math.min(1, dt * 3);
      w.s += v * dt;
      w.phase += v * dt * 4.1;
      if (w.s >= w.edge.len) {
        w.s -= w.edge.len;
        const node = w.dir > 0 ? w.edge.b : w.edge.a;
        const all = net.paths.out[node];
        let list = all.filter(([e]) => e !== w.edge && !e.interdit);
        // On traverse de temps en temps, on suit surtout son trottoir
        const reste = list.filter(([e]) => e.kind !== 1);
        if (reste.length && w.edge.kind !== 1 && Math.random() < 0.75) list = reste;
        [w.edge, w.dir] = list.length ? pick(list) : [w.edge, -w.dir]; // sinon demi-tour
        w.s = Math.min(w.s, w.edge.len);
        w.lat = ecartPassant(w.edge, w.dir, w.gout);
      }
      if (w.edge.interdit) { w.alive = false; continue; }
      sample(w.edge, w.dir, w.s, w.lat, P);
      if (Math.abs(w.push) > 0.01 && velo) {
        P.x -= Math.cos(velo.yaw) * w.push;
        P.z += Math.sin(velo.yaw) * w.push;
      }
      const soft = 1 - Math.exp(-dt * 3.2);
      w.x += (P.x - w.x) * soft;
      w.z += (P.z - w.z) * soft;
      w.yaw += angleDiff(P.yaw, w.yaw) * soft;
      if ((i + frame) % 4 === 0 || P.y !== null) w.y = (P.y ?? getParisElevation(w.x, w.z)) + (w.edge.kind === 1 ? 0.07 : 0.11);
    }
  }

  function place(m, x, y, z, yaw, pitch, scale, hex) {
    if (m.count >= m.instanceMatrix.count) return;
    o.position.set(x, y, z);
    o.rotation.set(pitch, yaw, 0);
    o.scale.setScalar(scale);
    o.updateMatrix();
    m.setMatrixAt(m.count, o.matrix);
    if (hex !== null) m.setColorAt(m.count, tint.set(hex));
    m.count++;
  }
  const flushMesh = (m) => {
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
  };

  function writeMoving() {
    const all = Object.values(mesh.moving);
    all.forEach((m) => { m.count = 0; });
    mesh.beams.count = 0;
    for (const c of cars) {
      if (!c.alive) continue;
      place(mesh.moving[c.type], c.x, c.y, c.z, c.yaw, c.pitch, 1, c.color);
      if (!epoque && uLights.value > 0.02 && !types[c.type].bike) place(mesh.beams, c.x + Math.sin(c.yaw) * c.half, c.y + 0.05, c.z + Math.cos(c.yaw) * c.half, c.yaw, c.pitch, 1, 0xffffff);
    }
    all.forEach(flushMesh);
    flushMesh(mesh.beams);
    mesh.beamMat.opacity = uLights.value * 0.42;

    mesh.walkers.count = 0;
    mesh.umbrellas.count = 0;
    const wet = meteo.levels.pluie * 0.85 + meteo.levels.neige * 0.25;
    for (const w of walkers) {
      if (!w.alive) continue;
      const open = w.keen < wet;
      const swing = 0.5 * Math.min(1.2, w.speed);
      mesh.walk.setXYZW(mesh.walkers.count, w.phase, open ? -swing : swing, w.skin, w.legs);
      const bob = Math.abs(Math.cos(w.phase)) * 0.025;
      place(mesh.walkers, w.x, w.y + bob, w.z, w.yaw, 0, w.size, w.color);
      if (open) place(mesh.umbrellas, w.x, w.y + bob, w.z, w.yaw, 0.08, w.size, w.umbrella);
    }
    mesh.walk.needsUpdate = true;
    flushMesh(mesh.walkers);
    flushMesh(mesh.umbrellas);
  }

  // Stationnement : une place sur cinq environ reste libre
  function writeParked(reach) {
    if (epoque) return;
    const quality = perf.getQuality();
    if (Math.hypot(parkedAt.x - center.x, parkedAt.z - center.z) < 22 && parkedAt.quality === quality) return;
    Object.assign(parkedAt, { x: center.x, z: center.z, quality });
    mesh.parked.forEach((m) => { m.count = 0; });
    const n = Math.ceil(reach.parked / CELL);
    const cx = Math.floor(center.x / CELL);
    const cz = Math.floor(center.z / CELL);
    for (let a = -n; a <= n; a++) {
      for (let b = -n; b <= n; b++) {
        for (const p of net.parked.get(`${cx + a},${cz + b}`) || []) {
          const d = Math.hypot(p.x - center.x, p.z - center.z);
          const h = (p.i * 7919) % 101;
          if (d > reach.parked || h < 20) continue;
          if (p.kind === 3 && h < 70) continue; // place de livraison : souvent vide
          if ((p.kind === 1 || p.kind === 2) && (d > reach.parked * 0.6 || h % 3 === 0)) continue;
          p.y ??= getParisElevation(p.x, p.z) + 0.07;
          const slot = p.kind === 0 && h % 2 ? 4 : p.kind;
          const yaw = p.yaw + (h % 7 === 0 ? 0.05 : 0) + (p.kind === 1 ? 0.35 : 0);
          place(mesh.parked[slot], p.x, p.y, p.z, yaw, 0, 1, p.kind === 2 ? VELIB[h % 3] : p.kind === 3 ? 0xe9eaec : PAINT[h % PAINT.length]);
        }
      }
    }
    mesh.parked.forEach(flushMesh);
  }

  // Centre de l'activité : le point du sol que regarde la caméra
  function moveCenter() {
    const p = camera.position;
    const h = Math.max(0, p.y - getParisElevation(p.x, p.z));
    camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1;
    const reachDown = look.y < -0.05 ? (h * flat) / -look.y : h * 3;
    const d = Math.min(h < 8 ? 45 : 60 + reachDown * 0.85, 520);
    const x = p.x + (look.x / flat) * d;
    const z = p.z + (look.z / flat) * d;
    const scale = 1 + Math.min(1.1, h / 260);
    group.visible = h < 620;
    const jump = Math.hypot(x - center.x, z - center.z);
    if (jump < 40 && Math.abs(scale - center.scale) < 0.15) return 0;
    Object.assign(center, { x, z, scale });
    return jump;
  }

  function resize(list, wanted, create) {
    while (list.length < wanted) list.push(create());
    list.length = Math.min(list.length, Math.max(0, wanted));
  }

  function update(dt, nightFactor) {
    if (!state.ready) return;
    const step = Math.min(dt, 0.08);
    clock += step;
    frame++;
    const jump = moveCenter();
    if (!group.visible) return;
    const reach = LEVELS[perf.getQuality()];
    uLights.value = Math.max(THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.6), Math.max(meteo.levels.pluie, meteo.levels.neige) * 0.45);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const { hour } = lighting.state;
    const activity = 0.55 + 0.45 * THREE.MathUtils.smoothstep(hour, 6, 8.5) * (1 - THREE.MathUtils.smoothstep(hour, 20, 22) * 0.7);
    resize(cars, Math.round(reach.cars * activity * (epoque ? epoque.voitures : 1)), newCar);
    resize(walkers, Math.round(reach.walkers * activity * foule * (1 - 0.35 * meteo.levels.pluie)), newWalker);
    if (jump) refreshPool(reach);
    if (jump > 300) {
      cars.forEach((c) => spawnCar(c, true));
      walkers.forEach((w) => spawnWalker(w, true));
    }
    updateCars(step, reach);
    updateWalkers(step, reach);
    writeMoving();
    writeParked(reach);
  }

  // Chargé après l'ouverture du site, pour ne pas la retarder
  async function load() {
    try {
      const quais = scene.getObjectByName('ParisOsmQuayWalls');
      if (quais) ouvreQuais(quais);
      const res = await fetch('./data/paris-circulation.bin?v=20261231a');
      if (!res.ok) return;
      net = parse(await res.arrayBuffer());
      build();
      state.ready = true;
      onReady?.();
    } catch (err) {
      console.warn('Circulation indisponible :', err);
    }
  }
  load();

  /**
   * Voyage dans le temps : attelages, costumes, et seulement les rues qui existent alors.
   * e : { types, passant, voitures, foule, permis(x, z) } ou null pour revenir aujourd'hui.
   */
  function setEpoque(e) {
    if (!state.ready) return false;
    epoque = e;
    allure = e ? 0.36 : 1;
    foule = e ? e.foule : 1;
    types = e ? Object.fromEntries(e.types.map((k) => [k, ATTELAGES[k]])) : TYPES;
    if (e) {
      const mat = mesh.moving.berline.material;
      e.types.forEach((k) => {
        if (mesh.moving[k]) return;
        const m = new THREE.InstancedMesh(ATTELAGES[k].forme(), mat, MAX.cars);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX.cars * 3).fill(1), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false;
        m.count = 0;
        group.add(m);
        mesh.moving[k] = m;
      });
      mesh.parked.forEach((m) => { m.count = 0; });
    }
    mesh.passantActuel ??= mesh.walkers.geometry;
    if (e && !mesh[e.passant]) {
      mesh[e.passant] = passantAncien(mesh.passantActuel, e.passant);
      mesh[e.passant].setAttribute('aWalk', mesh.walk);
    }
    mesh.walkers.geometry = e ? mesh[e.passant] : mesh.passantActuel;
    for (const [reseau, voie] of [[net.roads, true], [net.paths, false]]) {
      for (const a of reseau.edges) {
        a.eau0 ??= a.eau;
        a.interdit0 ??= a.interdit;
        const n = a.pts.length;
        const m = (n >> 2) * 2;
        const hors = e ? !(e.permis(a.pts[0], a.pts[1]) && e.permis(a.pts[m], a.pts[m + 1]) && e.permis(a.pts[n - 2], a.pts[n - 1])) : false;
        a.eau = a.eau0 || (hors && voie);
        a.interdit = a.interdit0 || hors || a.eau0;
      }
    }
    cars.length = 0;
    walkers.length = 0;
    center.x = 1e9;
    parkedAt.x = 1e9;
    return true;
  }

  return {
    setEpoque,
    group,
    state,
    cars,
    walkers,
    update,
    getNetwork: () => net,
    isRedAt: (edge, dir, turn) => isRed({ edge, dir, turn, endYaw: sample(edge, dir, edge.len, 0, Q).yaw }),
    getStats: () => ({
      vehicules: cars.filter((c) => c.alive).length,
      arretes: cars.filter((c) => c.alive && c.v < 0.1).length,
      vitesse: cars.reduce((a, c) => a + (c.alive ? c.v : 0), 0) / Math.max(1, cars.filter((c) => c.alive).length),
      passants: mesh?.walkers.count ?? 0,
      parapluies: mesh?.umbrellas.count ?? 0,
      gares: mesh ? mesh.parked.reduce((a, m) => a + m.count, 0) : 0,
    }),
  };
}
