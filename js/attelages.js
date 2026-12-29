import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * ============================================================================
 * ATTELAGES ET COSTUMES D'AUTREFOIS (voyage dans le temps)
 * Mêmes attributs que les véhicules de circulation.js : couleur + aKit (lumière, teinte, membre).
 * ============================================================================
 */

function piece(geo, hex, { glow = 0, tint = 0, limb = 0 } = {}) {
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
const boite = (w, h, d, x, y, z, hex, kit) => piece(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, kit);
const boule = (r, sx, sy, sz, x, y, z, hex, kit) => piece(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), hex, kit);
const barre = (r, a, b, hex, kit, r2 = r) => {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r2, r, A.distanceTo(B), 6);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  return piece(g.translate(...A.add(B).multiplyScalar(0.5).toArray()), hex, kit);
};
const TEINTE = { tint: 1 };

function roue(x, z, r, hex = 0x4a3423) {
  const list = [piece(new THREE.TorusGeometry(r, 0.045, 4, 16).rotateY(Math.PI / 2).translate(x, r + 0.04, z), hex)];
  for (let k = 0; k < 4; k++) list.push(piece(new THREE.BoxGeometry(0.04, r * 2, 0.05).rotateX((k * Math.PI) / 4).translate(x, r + 0.04, z), hex));
  return list;
}

/** Cheval vu de l'avant (+z), centre du corps en z. */
function cheval(x, z, robe = 0x5b3a22, kit) {
  const crin = 0x20160f;
  const list = [
    boule(0.36, 0.82, 0.95, 2.05, x, 1.22, z, robe, kit), boule(0.33, 0.85, 1.05, 1, x, 1.3, z - 0.55, robe, kit),
    barre(0.24, [x, 1.36, z + 0.58], [x, 1.95, z + 1.02], robe, kit, 0.13),
    barre(0.15, [x, 1.98, z + 0.98], [x, 1.72, z + 1.48], robe, kit, 0.09),
    barre(0.05, [x, 1.52, z + 0.55], [x, 2.08, z + 0.92], crin), barre(0.07, [x, 1.42, z - 0.78], [x, 0.72, z - 0.98], crin, undefined, 0.05),
    barre(0.03, [x - 0.06, 2.02, z + 0.98], [x - 0.07, 2.18, z + 0.98], robe, kit, 0.01), barre(0.03, [x + 0.06, 2.02, z + 0.98], [x + 0.07, 2.18, z + 0.98], robe, kit, 0.01),
  ];
  [[-0.17, 0.55, 0.12], [0.17, 0.55, -0.1], [-0.17, -0.58, -0.12], [0.17, -0.58, 0.1]].forEach(([dx, dz, pas]) => {
    list.push(barre(0.075, [x + dx, 0.6, z + dz + pas * 0.5], [x + dx, 1.12, z + dz], robe, kit, 0.12), barre(0.06, [x + dx, 0, z + dz + pas], [x + dx, 0.62, z + dz + pas * 0.5], crin));
  });
  return list;
}
function assis(x, y, z, veste, chapeau, kit) {
  const list = [
    boule(0.23, 1, 1.35, 0.8, x, y + 0.32, z, veste, kit), boule(0.115, 1, 1.15, 1, x, y + 0.76, z, 0xc99b7c),
    boite(0.3, 0.16, 0.46, x, y + 0.02, z + 0.2, 0x2b2a2c), boite(0.28, 0.42, 0.14, x, y - 0.22, z + 0.42, 0x2b2a2c),
    barre(0.055, [x - 0.2, y + 0.48, z], [x - 0.1, y + 0.28, z + 0.44], veste, kit), barre(0.055, [x + 0.2, y + 0.48, z], [x + 0.1, y + 0.28, z + 0.44], veste, kit),
  ];
  if (chapeau) list.push(piece(new THREE.CylinderGeometry(0.12, 0.115, 0.2, 8).translate(x, y + 0.96, z), chapeau), piece(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 10).translate(x, y + 0.87, z), chapeau));
  return list;
}

const fiacre = () => mergeGeometries([
  ...cheval(0, 2.2), ...roue(-0.72, 0.35, 0.42), ...roue(0.72, 0.35, 0.42), ...roue(-0.76, -1.35, 0.56), ...roue(0.76, -1.35, 0.56),
  boite(1.24, 0.72, 1.5, 0, 0.98, -0.85, 0xffffff, TEINTE), boite(1.18, 0.62, 1.4, 0, 1.65, -0.85, 0x1a1d20, { glow: 3 }), boite(1.3, 0.1, 1.62, 0, 2.0, -0.85, 0x17181a),
  boite(1.26, 0.7, 0.08, 0, 1.65, -0.85, 0xffffff, TEINTE), boite(1.0, 0.35, 0.6, 0, 0.98, 0.3, 0xffffff, TEINTE),
  ...assis(0, 1.32, 0.18, 0x23262b, 0x15161a),
  barre(0.035, [-0.42, 0.7, 0.5], [-0.38, 1.05, 2.9], 0x3a281a), barre(0.035, [0.42, 0.7, 0.5], [0.38, 1.05, 2.9], 0x3a281a),
  boite(0.12, 0.2, 0.12, -0.72, 1.5, 0.05, 0xf3d79a, { glow: 1 }), boite(0.12, 0.2, 0.12, 0.72, 1.5, 0.05, 0xf3d79a, { glow: 1 }),
]);
const charrette = () => mergeGeometries([
  ...cheval(0, 1.75, 0x8a7a66), ...roue(-0.82, -0.75, 0.72), ...roue(0.82, -0.75, 0.72),
  boite(1.4, 0.1, 2.8, 0, 0.92, -0.8, 0x6b4d30), boite(0.07, 0.5, 2.8, -0.7, 1.2, -0.8, 0x7a5836), boite(0.07, 0.5, 2.8, 0.7, 1.2, -0.8, 0x7a5836), boite(1.4, 0.5, 0.07, 0, 1.2, -2.2, 0x7a5836),
  boule(0.7, 0.9, 0.6, 1.5, 0, 1.35, -0.9, 0xffffff, TEINTE),
  barre(0.045, [-0.55, 0.95, 0.5], [-0.42, 1.1, 2.4], 0x6b4d30), barre(0.045, [0.55, 0.95, 0.5], [0.42, 1.1, 2.4], 0x6b4d30),
]);
const carrosse = () => mergeGeometries([
  ...cheval(-0.45, 2.9, 0xe4ded2), ...cheval(0.45, 2.9, 0xd9d2c4), ...roue(-0.8, 0.75, 0.46, 0xb08a3a), ...roue(0.8, 0.75, 0.46, 0xb08a3a), ...roue(-0.84, -1.7, 0.72, 0xb08a3a), ...roue(0.84, -1.7, 0.72, 0xb08a3a),
  boite(1.4, 0.85, 1.85, 0, 1.3, -0.55, 0xffffff, TEINTE), boite(1.34, 0.7, 1.75, 0, 2.05, -0.55, 0x20262b, { glow: 3 }), boite(1.5, 0.14, 2.0, 0, 2.47, -0.55, 0x2a1d14),
  boite(1.44, 0.72, 0.1, 0, 2.05, -0.55, 0xffffff, TEINTE), boite(1.44, 0.07, 1.9, 0, 1.72, -0.55, 0xc9a24a), boite(0.12, 0.1, 4.4, 0, 0.72, 0.4, 0xb08a3a),
  ...assis(0, 1.72, 0.95, 0x7a2027, 0x15161a),
]);
const omnibus = () => mergeGeometries([
  ...cheval(-0.5, 4.3, 0xb9b0a2), ...cheval(0.5, 4.3, 0x9c9384), ...roue(-0.95, 1.7, 0.5, 0xd8b23a), ...roue(0.95, 1.7, 0.5, 0xd8b23a), ...roue(-1, -1.7, 0.7, 0xd8b23a), ...roue(1, -1.7, 0.7, 0xd8b23a),
  boite(1.9, 0.85, 5.4, 0, 1.35, -0.3, 0xffffff, TEINTE), boite(1.84, 0.75, 5.3, 0, 2.15, -0.3, 0x1b2226, { glow: 3 }), boite(2.05, 0.14, 5.7, 0, 2.6, -0.3, 0xefe6d2),
  ...[-2.7, -1.35, 0, 1.35, 2.3].map((z) => boite(1.94, 0.8, 0.1, 0, 2.15, z, 0xffffff, TEINTE)),
  boite(0.5, 0.45, 4.6, 0, 2.9, -0.4, 0x6b4d30), boite(0.04, 0.5, 5.2, -0.98, 2.95, -0.3, 0x2b2f33), boite(0.04, 0.5, 5.2, 0.98, 2.95, -0.3, 0x2b2f33),
  ...[-2, -0.9, 0.2, 1.3].flatMap((z, i) => [...assis(i % 2 ? 0.42 : -0.42, 3.1, z, [0x3a4a5c, 0x6b2a2a, 0x2c2c30, 0x55603f][i], 0x17181b)]),
  ...assis(0, 2.3, 2.5, 0x23262b, 0x15161a), barre(0.05, [0, 0.8, 2.3], [0, 1.0, 5.2], 0x3a281a),
]);
const cavalier = () => mergeGeometries([
  ...cheval(0, 0, 0x6d4526), boule(0.24, 1, 1.4, 0.85, 0, 1.98, -0.1, 0xffffff, TEINTE), boule(0.115, 1, 1.15, 1, 0, 2.45, -0.08, 0xc99b7c),
  piece(new THREE.CylinderGeometry(0.13, 0.17, 0.14, 8).translate(0, 2.6, -0.08), 0x2a2420),
  barre(0.09, [-0.24, 1.72, -0.05], [-0.36, 0.95, 0.1], 0x3a2f28), barre(0.09, [0.24, 1.72, -0.05], [0.36, 0.95, 0.1], 0x3a2f28),
  boite(0.62, 0.05, 0.6, 0, 1.6, -0.12, 0xffffff, TEINTE),
]);

export const ATTELAGES = {
  fiacre: { half: 2.6, share: 46, forme: fiacre, couleurs: [0x23262b, 0x3a1f1c, 0x1f3326, 0x2c2f3f, 0xb5862e] },
  charrette: { half: 2.4, share: 28, forme: charrette, couleurs: [0xb9a06a, 0x8f8a78, 0xc9b98f, 0x9a7a52] },
  carrosse: { half: 3.3, share: 20, forme: carrosse, couleurs: [0x5c1d22, 0x1f3352, 0x2f4a36, 0x7a5a2a] },
  omnibus: { half: 4.4, share: 11, forme: omnibus, couleurs: [0x8a7a1e, 0x7a2027, 0x2f5a3a, 0x8b5a1f] },
  cavalier: { half: 1.3, share: 12, forme: cavalier, couleurs: [0x5c2a22, 0x2f4058, 0x55603f, 0x8a6a3a] },
};

/** Les passants d'aujourd'hui, en robe longue ou en manteau et chapeau. */
export function passantAncien(actuel, siecle) {
  const g = actuel.clone();
  g.deleteAttribute('aWalk');
  const robe = { tint: 1, limb: 5 };
  const homme = { limb: 6 };
  const list = [g, piece(new THREE.CylinderGeometry(0.17, siecle === 'xix' ? 0.36 : 0.42, 0.98, 9, 1, true).translate(0, 0.52, siecle === 'xix' ? -0.05 : 0), 0xffffff, robe)];
  if (siecle === 'moyenage') {
    list.push(piece(new THREE.CylinderGeometry(0.2, 0.29, 0.5, 8, 1, true).translate(0, 0.72, 0), 0xffffff, { tint: 1, limb: 6 }), boule(0.15, 1, 0.75, 1.15, 0, 1.71, -0.04, 0x7a2b2b, homme), boule(0.14, 1.05, 1.1, 1.05, 0, 1.63, -0.035, 0xe9e3d5, { limb: 5 }));
  } else if (siecle === 'xviii') {
    list.push(piece(new THREE.CylinderGeometry(0.2, 0.28, 0.56, 8, 1, true).translate(0, 0.7, 0), 0xffffff, { tint: 1, limb: 6 }), piece(new THREE.CylinderGeometry(0.09, 0.24, 0.13, 3).translate(0, 1.75, 0), 0x1c1a19, homme), boule(0.15, 1.05, 0.9, 1.05, 0, 1.69, -0.02, 0xf0ebdf, { limb: 5 }));
  } else {
    list.push(piece(new THREE.CylinderGeometry(0.115, 0.11, 0.21, 9).translate(0, 1.82, 0), 0x17181a, homme), piece(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 10).translate(0, 1.72, 0), 0x17181a, homme), piece(new THREE.CylinderGeometry(0.1, 0.23, 0.08, 9).translate(0, 1.75, 0), 0x6b4a3a, { limb: 5 }), boule(0.17, 1, 0.8, 0.9, 0, 0.88, -0.2, 0xffffff, robe));
  }
  return mergeGeometries(list);
}
