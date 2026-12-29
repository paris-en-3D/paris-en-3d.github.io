/**
 * ============================================================================
 * PROFIL DES PONTS
 * Une seule courbe pour tous les tabliers : montée douce depuis le quai, dos arrondi.
 * Les modèles ont été dessinés avec un ancien profil, presque vertical au départ
 * (sin(pi·u)^0,30) : adoucis() les ramène sur la nouvelle courbe, et recale() fait
 * de même pour les hauteurs relevées sur les anciens tabliers (voitures, passants).
 * ============================================================================
 */

const PENTE = 0.095;
const ARRONDI = 4; // m, raccord avec la rue
const LIT = -2.6; // pied des piles, dans le fleuve
const DALLE = 0.9;

// Ponts étroits de la Seine : hauteur minimale au milieu, pour garder de belles arches et laisser passer le bateau
const PLANCHERS = [
  [908, 1171, 4.8], [690, 1063, 4.9], [478, 1322, 4.7], [568, 1182, 4.7], [252, 1201, 4.2],
  [143, 1122, 3.2], [-27, 1039, 3.6], [407, 880, 4.4], [266, 804, 4.8], [136, 748, 4.8],
];

/** Hauteur du milieu d'un pont de longueur L (m). */
export function sommet(L, x, z) {
  const min = PLANCHERS.find((p) => Math.hypot(p[0] - x, p[1] - z) < 26)?.[2] ?? 0;
  const plat = Math.hypot(x - 2771, z + 2965) < 26; // la Villette : les quais croisent les accès du pont
  const h = L < 28 || plat ? 0.25 : PENTE * (0.875 * L * 0.5 - ARRONDI / 2);
  return Math.max(min, Math.min(6.2, h));
}

/** Montée de 0 à 1 sur une demi-longueur D : arrondi au départ, pente régulière, dos rond. */
function montee(d, D) {
  const r = Math.min(ARRONDI, D * 0.3);
  const f = D * 0.75;
  const total = f - r / 2 + (D - f) / 2;
  let s;
  if (d <= 0) s = 0;
  else if (d < r) s = (d * d) / (2 * r);
  else if (d < f) s = d - r / 2;
  else if (d < D) s = f - r / 2 + (d - f) - (d - f) ** 2 / (2 * (D - f));
  else s = total;
  return s / total;
}
/** Hauteur du tablier à d mètres du bout, pour un pont de longueur L qui culmine à h. */
export const dos = (d, L, h) => h * montee(Math.min(d, L - d), L / 2);

const ponts = [];
const lerp = (T, s) => { // T : [[s, y]…]
  if (s <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) {
    if (s <= T[i][0]) return T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (s - T[i - 1][0])) / (T[i][0] - T[i - 1][0] || 1);
  }
  return T[T.length - 1][1];
};

/** Nouvelle hauteur d'un point d'un ouvrage : au-dessus de la dalle il suit le tablier, dessous il se tasse vers le lit du fleuve. */
function deplace(y, avant, apres) {
  const bas = avant - DALLE;
  if (y >= bas) return y + apres - avant;
  if (y <= LIT) return y;
  return LIT + ((y - LIT) * (apres - DALLE - LIT)) / (bas - LIT);
}

/** axe : [[x, z]…], ancien et neuf : profils [[distance, hauteur]…], large : demi-largeur. */
export function declarePont({ axe, ancien, neuf, large, exact = false }) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const S = [0];
  axe.forEach(([x, z], i) => {
    if (i) S.push(S[i - 1] + Math.hypot(x - axe[i - 1][0], z - axe[i - 1][1]));
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], z);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], z);
  });
  ponts[exact ? 'unshift' : 'push']({ axe, S, ancien, neuf, large, b });
}
function pontSous(x, z, marge) {
  for (const p of ponts) {
    const m = p.large + marge;
    if (x < p.b[0] - m || x > p.b[2] + m || z < p.b[1] - m || z > p.b[3] + m) continue;
    for (let i = 1; i < p.axe.length; i++) {
      const [ax, az] = p.axe[i - 1];
      const dx = p.axe[i][0] - ax;
      const dz = p.axe[i][1] - az;
      const f = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
      if (f < -0.02 || f > 1.02) continue;
      if (Math.hypot(x - ax - dx * f, z - az - dz * f) <= m) return { p, s: p.S[i - 1] + (p.S[i] - p.S[i - 1]) * f };
    }
  }
  return null;
}
/** Hauteur relevée sur un ancien tablier, ramenée sur le nouveau. */
export function recale(x, z, y, route = false) {
  if (y < -0.5) return y;
  const t = pontSous(x, z, 3);
  if (!t) return y;
  const sol = lerp(t.p.neuf, t.s);
  // Une route sur un pont est sur le tablier ; un relevé plus haut a touché un garde-corps ou un lampadaire
  if (!route && y < 0.4) return sol < 1.6 ? Math.max(y, sol) : y; // trop bas pour passer dessous : le chemin est sur le pont
  const h = deplace(y, lerp(t.p.ancien, t.s), sol);
  if (route) return y > -1 && (y > 0.4 || lerp(t.p.ancien, t.s) < 1.5) ? sol : y;
  return Math.max(0, Math.min(h, sol + 0.25));
}
/** Hauteur du nouveau tablier au-dessus d'un point, ou null. */
export function tablierA(x, z) {
  const t = pontSous(x, z, 2);
  return t && lerp(t.p.neuf, t.s);
}

/**
 * Ramène un pont modélisé à la main sur la nouvelle courbe.
 * Le pont est le long de z dans le repère de group, centré, de longueur L.
 * À appeler avant de fusionner les pièces fixes, puis une fois le reste ajouté (les pièces fusionnées portent alors userData.fixe).
 * ancien(s) : hauteur d'origine à s mètres du bout ; n : nombre de tronçons du tablier d'origine.
 */
export function adoucis(group, { L, ancien, neuf, n = 28, large, garde = () => false }) {
  const A = Array.from({ length: n + 1 }, (_, i) => [(L * i) / n, ancien((L * i) / n)]);
  const N = Array.from({ length: 61 }, (_, i) => [(L * i) / 60, neuf((L * i) / 60)]);
  // socle : massif de culée, qui reste caché sous la chaussée ; pose : garde-corps droit, posé sur le tablier
  const hauteur = (x, y, z, { socle, pose } = {}) => {
    const s = z + L / 2;
    if (socle) return Math.min(y, lerp(N, s) - 0.5);
    if (pose !== undefined) return y - pose + lerp(N, s);
    if (s <= 0 || s >= L || garde(x, z)) return y;
    return deplace(y, lerp(A, s), lerp(N, s));
  };
  group.updateMatrixWorld(true);
  const inverse = group.matrixWorld.clone().invert();
  const partage = new Map();
  group.traverse((o) => o.isMesh && partage.set(o.geometry, (partage.get(o.geometry) || 0) + 1));
  const fixes = new Set(); // posés sur le quai : ils ne bougent pas
  group.traverse((o) => {
    if (o.userData.fixe || fixes.has(o.parent)) fixes.add(o);
    if (!o.isMesh || fixes.has(o)) return;
    const local = inverse.clone().multiply(o.matrixWorld);
    if (o.isInstancedMesh) {
      // Chaque lampadaire ou balustre garde sa forme et suit le tablier
      const T = o.instanceMatrix.array;
      const v = o.position.clone();
      for (let i = 0; i < o.count; i++) {
        v.set(T[i * 16 + 12], T[i * 16 + 13], T[i * 16 + 14]).applyMatrix4(local);
        T[i * 16 + 13] += hauteur(v.x, v.y, v.z) - v.y;
      }
      o.instanceMatrix.needsUpdate = true;
      return;
    }
    if (partage.get(o.geometry) > 1) o.geometry = o.geometry.clone();
    const P = o.geometry.attributes.position;
    const retour = local.clone().invert();
    const v = o.position.clone();
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(local);
      v.y = hauteur(v.x, v.y, v.z, o.userData);
      v.applyMatrix4(retour);
      P.setXYZ(i, v.x, v.y, v.z);
    }
    P.needsUpdate = true;
    o.geometry.computeBoundingSphere();
    o.geometry.boundingBox = null;
  });
  if (group.userData.pontDeclare) return;
  group.userData.pontDeclare = true;
  // Pour les voitures, les passants et le vélo
  const bout = (z) => o3(group.matrixWorld, z);
  declarePont({ axe: [bout(-L / 2), bout(L / 2)], ancien: A, neuf: N, large, exact: true });
}
function o3(m, z) {
  const e = m.elements;
  return [e[8] * z + e[12], e[10] * z + e[14]];
}

/** Vrai si le tablier passe au ras du quai en ce point : le muret du quai s'y interrompt. */
function entree(x, z) {
  const t = pontSous(x, z, 0.5);
  return Boolean(t) && lerp(t.p.neuf, t.s) < 1.3;
}
/**
 * Interrompt les murets de quai à l'entrée des ponts, pour qu'ils ne barrent pas la chaussée.
 * mesh : murets de paris-osm.js, douze sommets par segment (deux faces et le dessus).
 */
export function ouvreQuais(mesh) {
  const { position, normal, uv } = mesh.geometry.attributes;
  const P = position.array;
  const N = normal.array;
  const U = uv.array;
  const ajouts = [];
  for (let q = 0; q < position.count; q += 12) {
    const o = q * 3;
    // Axe du segment : milieu des deux faces
    const ax = (P[o] + P[o + 15]) / 2;
    const az = (P[o + 2] + P[o + 17]) / 2;
    const bx = (P[o + 3] + P[o + 12]) / 2;
    const bz = (P[o + 5] + P[o + 14]) / 2;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    const libres = [];
    let debut = null;
    let coupe = false;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      if (entree(ax + (bx - ax) * f, az + (bz - az) * f)) {
        coupe = true;
        if (debut !== null) libres.push([debut / n, i / n]);
        debut = null;
      } else if (debut === null) debut = i;
    }
    if (!coupe) continue;
    if (debut !== null) libres.push([debut / n, 1]);
    const base = P.slice(o, o + 36);
    libres.forEach(([f0, f1], i) => {
      const S = base.slice();
      for (let k = 0; k < 12; k++) {
        const c = k * 3;
        const f = Math.abs(base[c] - bx) + Math.abs(base[c + 2] - bz) < Math.abs(base[c] - ax) + Math.abs(base[c + 2] - az) ? f1 - 1 : f0;
        S[c] += (bx - ax) * f;
        S[c + 2] += (bz - az) * f;
      }
      if (i) ajouts.push({ S, n: N.slice(o, o + 36), u: U.slice(q * 2, q * 2 + 24) });
      else P.set(S, o);
    });
    if (!libres.length) P.fill(0, o, o + 36);
  }
  const total = position.count + ajouts.length * 12;
  const pose = (attribut, taille, cle) => {
    const T = new Float32Array(total * taille);
    T.set(attribut.array);
    ajouts.forEach((a, i) => T.set(a[cle], (position.count + i * 12) * taille));
    return new attribut.constructor(T, taille);
  };
  const neufs = { position: pose(position, 3, 'S'), normal: pose(normal, 3, 'n'), uv: pose(uv, 2, 'u') };
  const index = Array.from(mesh.geometry.index.array);
  for (let b = position.count; b < total; b += 4) index.push(b, b + 1, b + 2, b, b + 2, b + 3);
  for (const [nom, a] of Object.entries(neufs)) mesh.geometry.setAttribute(nom, a);
  mesh.geometry.setIndex(index);
}

/** Un passant ne traverse pas une entrée de pont trop basse pour passer dessous. pts : [x, z, x, z…]. */
export function barre(pts) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]);
    x1 = Math.max(x1, pts[i]);
    z0 = Math.min(z0, pts[i + 1]);
    z1 = Math.max(z1, pts[i + 1]);
  }
  if (!ponts.some(({ b, large }) => x1 > b[0] - large && x0 < b[2] + large && z1 > b[1] - large && z0 < b[3] + large)) return false;
  for (let i = 2; i < pts.length; i += 2) {
    const n = Math.max(1, Math.ceil(Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]) / 3));
    for (let k = 0; k <= n; k++) {
      const t = pontSous(pts[i - 2] + ((pts[i] - pts[i - 2]) * k) / n, pts[i - 1] + ((pts[i + 1] - pts[i - 1]) * k) / n, -1);
      const y = t ? lerp(t.p.neuf, t.s) : 0;
      if (y > 0.5 && y < 2.2) return true;
    }
  }
  return false;
}

/** Ponts dessinés : axe avec la hauteur du tablier, demi-largeur roulable, milieu. */
export function tabliers() {
  return ponts.map(({ axe, S, neuf, large }) => {
    const L = S[S.length - 1];
    const pas = Math.max(2, Math.ceil(L / 5));
    const pts = [];
    for (let i = 0; i <= pas; i++) {
      const s = (L * i) / pas;
      let k = 1;
      while (k < axe.length - 1 && S[k] < s) k++;
      const f = (s - S[k - 1]) / (S[k] - S[k - 1] || 1);
      pts.push([axe[k - 1][0] + (axe[k][0] - axe[k - 1][0]) * f, axe[k - 1][1] + (axe[k][1] - axe[k - 1][1]) * f, lerp(neuf, s)]);
    }
    return { pts, L, large, milieu: pts[pas >> 1] };
  });
}
