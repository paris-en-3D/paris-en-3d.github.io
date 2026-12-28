import * as THREE from 'three';
import { getParisElevation } from '../paris-data.js';

/** Outils communs aux parcs et jardins : textures, géométrie fusionnée, surfaces posées sur le relief, végétal. */

export const sol = getParisElevation;
export const hasard = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/* ---------------------------------------------------------------- Textures */

export function toile(w, h, dessin, repete = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  dessin(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Fond clair moucheté, à teinter par la couleur du matériau. */
export const mouchetis = (n, taille, clair, sombre) => toile(256, 256, (g) => {
  g.fillStyle = '#e9e9e9';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? clair : sombre;
    const s = taille * (0.5 + hasard(i + 5));
    g.fillRect(hasard(i) * 256, hasard(i + 0.37) * 256, s, s);
  }
});

export const texturePierre = () => toile(256, 256, (g) => {
  for (let r = 0; r < 8; r++) {
    for (let k = 0; k < 4; k++) {
      const v = 214 + Math.floor(hasard(r * 7 + k) * 34);
      const x = (k + (r % 2) * 0.5) * 64;
      g.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
      g.fillRect(x, r * 32, 64, 32);
      if (x > 192) g.fillRect(x - 256, r * 32, 64, 32);
    }
  }
  g.strokeStyle = 'rgba(70,62,50,0.45)';
  g.lineWidth = 2;
  for (let r = 0; r < 8; r++) {
    g.strokeRect(-2, r * 32, 260, 32);
    for (let k = 0; k < 5; k++) g.strokeRect((k + (r % 2) * 0.5) * 64, r * 32, 0.5, 32);
  }
});

export const textureEcailles = () => toile(128, 128, (g) => {
  g.fillStyle = '#c9ccd2';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(25,30,40,0.5)';
  g.lineWidth = 2;
  for (let r = 0; r < 9; r++) {
    for (let k = -1; k < 9; k++) {
      g.beginPath();
      g.arc(k * 16 + (r % 2) * 8 + 8, r * 16 - 8, 9, 0, Math.PI);
      g.stroke();
    }
  }
});

/** Barreaux à pointes dorées : 2 m de large, 3 m de haut. */
export const textureGrille = () => toile(256, 384, (g) => {
  g.fillStyle = '#17191b';
  for (let i = 0; i < 16; i++) g.fillRect(i * 16 + 5, 34, 6, 350);
  g.fillRect(0, 58, 256, 9);
  g.fillRect(0, 336, 256, 12);
  g.fillRect(0, 372, 256, 12);
  g.fillStyle = '#c79a43';
  for (let i = 0; i < 16; i++) {
    g.beginPath();
    g.moveTo(i * 16 + 8, 8);
    g.lineTo(i * 16 + 14, 30);
    g.lineTo(i * 16 + 8, 40);
    g.lineTo(i * 16 + 2, 30);
    g.fill();
  }
});

/** Grillage vert bas des pelouses : 1 m de large, 0,8 m de haut. */
export const textureGrillage = () => toile(128, 96, (g) => {
  g.strokeStyle = '#2f5038';
  g.lineWidth = 3;
  for (let i = -8; i < 12; i++) {
    g.beginPath();
    g.moveTo(i * 16, 96);
    g.lineTo(i * 16 + 96, 0);
    g.moveTo(i * 16 + 96, 96);
    g.lineTo(i * 16, 0);
    g.stroke();
  }
  g.fillStyle = '#2f5038';
  g.fillRect(0, 0, 128, 8);
  g.fillRect(0, 0, 7, 96);
});

/** Feuillage ajouré ; le bas de l'image reste plein pour le cœur des houppiers. */
export const textureFeuilles = () => toile(256, 256, (g) => {
  for (let i = 0; i < 1500; i++) {
    const v = 150 + Math.floor(hasard(i * 1.3) * 105);
    g.fillStyle = `rgb(${v},${v},${Math.floor(v * 0.93)})`;
    const [x, y, a] = [hasard(i) * 256, hasard(i + 0.41) * 256, hasard(i + 0.73) * Math.PI];
    const t = 4.5 + hasard(i + 0.19) * 4.5;
    for (const dx of [-256, 0, 256]) {
      for (const dy of [-256, 0, 256]) {
        if (x + dx < -9 || x + dx > 265 || y + dy < -9 || y + dy > 265) continue;
        g.beginPath();
        g.ellipse(x + dx, y + dy, t, t * 0.5, a, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.fillStyle = '#c4c4b8';
  g.fillRect(0, 251, 256, 5);
});

/* -------------------------------------------------------------- Géométrie */

export class Lots {
  constructor() {
    this.lots = new Map();
  }

  lot(nom) {
    if (!this.lots.has(nom)) this.lots.set(nom, { p: [], n: [], uv: [] });
    return this.lots.get(nom);
  }

  /** Polygone convexe à facette, sommets anti-horaires vus de dehors. */
  poly(nom, pts, uvs = null) {
    const l = this.lot(nom);
    const [a, b, c] = pts;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const k = Math.hypot(...n) || 1;
    for (let i = 1; i < pts.length - 1; i++) {
      for (const j of [0, i, i + 1]) {
        l.p.push(...pts[j]);
        l.n.push(n[0] / k, n[1] / k, n[2] / k);
        l.uv.push(...(uvs ? uvs[j] : [0, 0]));
      }
    }
  }

  /** Révolution verticale : profil [[rayon, y], …] de bas en haut, ou de dehors vers dedans. */
  tour(nom, x, z, profil, seg = 12, { phase = 0, tuile = 3, cannele = 0 } = {}) {
    const l = this.lot(nom);
    for (let i = 0; i < profil.length - 1; i++) {
      const [r0, y0] = profil[i];
      const [r1, y1] = profil[i + 1];
      const p = Math.hypot(y1 - y0, r0 - r1) || 1;
      const [ny, nh] = [(r0 - r1) / p, (y1 - y0) / p];
      for (let k = 0; k < seg; k++) {
        const a = phase + (k / seg) * Math.PI * 2;
        const b = phase + ((k + 1) / seg) * Math.PI * 2;
        const ka = cannele && k % 2 ? 1 - cannele : 1;
        const kb = cannele && (k + 1) % 2 ? 1 - cannele : 1;
        for (const [t, q, r, y] of [[a, ka, r0, y0], [b, kb, r0, y0], [b, kb, r1, y1], [a, ka, r0, y0], [b, kb, r1, y1], [a, ka, r1, y1]]) {
          l.p.push(x + Math.sin(t) * r * q, y, z + Math.cos(t) * r * q);
          const m = cannele ? (a + b) / 2 : t;
          l.n.push(Math.sin(m) * nh, ny, Math.cos(m) * nh);
          l.uv.push((t * Math.max(r0, r1)) / tuile, y / tuile);
        }
      }
    }
  }

  /** Boîte orientée : u le long de l'angle, v en profondeur. */
  boite(nom, x, z, angle, u0, u1, y0, y1, v0, v1, tuile = 2.4) {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const P = (u, y, v) => [x + u * c + v * s, y, z - u * s + v * c];
    const face = (q, w, h) => this.poly(nom, q, [[0, 0], [w / tuile, 0], [w / tuile, h / tuile], [0, h / tuile]]);
    const [w, h, d] = [u1 - u0, y1 - y0, v1 - v0];
    face([P(u0, y0, v1), P(u1, y0, v1), P(u1, y1, v1), P(u0, y1, v1)], w, h);
    face([P(u1, y0, v0), P(u0, y0, v0), P(u0, y1, v0), P(u1, y1, v0)], w, h);
    face([P(u1, y0, v1), P(u1, y0, v0), P(u1, y1, v0), P(u1, y1, v1)], d, h);
    face([P(u0, y0, v0), P(u0, y0, v1), P(u0, y1, v1), P(u0, y1, v0)], d, h);
    face([P(u0, y1, v1), P(u1, y1, v1), P(u1, y1, v0), P(u0, y1, v0)], w, d);
    face([P(u0, y0, v0), P(u1, y0, v0), P(u1, y0, v1), P(u0, y0, v1)], w, d);
  }

  /** Bande verticale suivant une ligne brisée, pour les grilles. */
  bande(nom, pts, h, pas, y = 0) {
    let d = 0;
    for (let i = 0; i < pts.length - 2; i += 2) {
      const [ax, az, bx, bz] = pts.slice(i, i + 4);
      const l = Math.hypot(bx - ax, bz - az);
      const [ya, yb] = [sol(ax, az) + y, sol(bx, bz) + y];
      this.poly(nom, [[ax, ya, az], [bx, yb, bz], [bx, yb + h, bz], [ax, ya + h, az]],
        [[d / pas, 0], [(d + l) / pas, 0], [(d + l) / pas, 1], [d / pas, 1]]);
      d += l;
    }
  }

  statue(nom, x, y, z, h, a = 0) {
    this.tour(nom, x, z, [[0.17 * h, y], [0.15 * h, y + 0.3 * h], [0.13 * h, y + 0.5 * h], [0.1 * h, y + 0.6 * h], [0.16 * h, y + 0.77 * h], [0.05 * h, y + 0.84 * h]], 7, { phase: a });
    this.tour(nom, x, z, [[0.04 * h, y + 0.83 * h], [0.075 * h, y + 0.88 * h], [0.07 * h, y + 0.95 * h], [0, y + h]], 7, { phase: a });
    for (const c of [-1, 1]) {
      const [ex, ez] = [Math.cos(a) * c * 0.16 * h, -Math.sin(a) * c * 0.16 * h];
      this.tour(nom, x + ex, z + ez, [[0, y + 0.44 * h], [0.045 * h, y + 0.52 * h], [0.05 * h, y + 0.73 * h], [0, y + 0.79 * h]], 5);
    }
  }
}

/** Surface du plan posée sur le relief ; uv en mètres / tuile. */
export function nappe([v, t], dy, tuile) {
  const n = v.length / 2;
  const p = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const nm = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, z] = [v[i * 2] / 10, v[i * 2 + 1] / 10];
    p.set([x, sol(x, z) + dy, z], i * 3);
    uv.set([(x + 2640) / tuile, (z + 1776) / tuile], i * 2);
    nm[i * 3 + 1] = 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(t);
  return g;
}

export function fusion(c, mats, filtre = () => true) {
  const out = [];
  c.lots.forEach((l, nom) => {
    if (!filtre(nom)) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(l.n), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(l.uv), 2));
    const m = new THREE.Mesh(g, mats[nom.replace(/^d-/, '')]);
    m.name = `Jardin-${nom}`;
    m.castShadow = ['pierre', 'marbre', 'ardoise', 'rustique', 'brique'].includes(nom);
    m.receiveShadow = true;
    out.push(m);
  });
  return out;
}

/* ---------------------------------------------------------------- Végétal */

export const PLEIN = [0.5, 0.008]; // point opaque de la texture de feuilles

/** Houppier : cœur sombre et amas de feuillage ajouré, sombres dessous, clairs dessus. */
export function houppier(graine, amas, detail, etire = 1) {
  const p = [];
  const n = [];
  const col = [];
  const uv = [];
  const v = new THREE.Vector3();
  const nv = new THREE.Vector3();
  const boule = (centre, r, det, bosse, plein, ton, k) => {
    const src = new THREE.IcosahedronGeometry(1, det).attributes;
    for (let i = 0; i < src.position.count; i++) {
      v.fromBufferAttribute(src.position, i);
      const b = 1 + bosse * Math.sin(v.x * 7 + k * 2 + graine) * Math.sin(v.y * 6 + k) * Math.cos(v.z * 7 - k);
      nv.copy(v);
      v.multiplyScalar(r * b).add(centre);
      nv.multiplyScalar(0.7).addScaledVector(v, 0.6).normalize();
      p.push(v.x, v.y * etire, v.z);
      n.push(nv.x, nv.y, nv.z);
      const l = ton * (0.6 + 0.45 * THREE.MathUtils.smoothstep(v.y + nv.y * 0.35, -0.9, 0.95));
      col.push(l, l, l);
      uv.push(...(plein ? PLEIN : [src.uv.getX(i) * 3.4 * r + k * 0.37, src.uv.getY(i) * 2.2 * r + k * 0.21]));
    }
  };
  if (amas === 1) boule(new THREE.Vector3(), 0.97, detail, 0.16, true, 0.94, 0);
  else {
    boule(new THREE.Vector3(), 0.7, 1, 0.1, true, 0.62, 0);
    for (let k = 0; k < amas; k++) {
      const a = k * 2.4 + graine;
      const h = (k / (amas - 1)) * 1.42 - 0.66;
      const e = Math.sqrt(Math.max(0, 1 - h * h)) * (0.46 + 0.2 * hasard(graine * 9 + k));
      boule(new THREE.Vector3(Math.cos(a) * e, h * 0.74, Math.sin(a) * e), 0.42 + 0.16 * hasard(graine * 5 + k), detail, 0.22, false, 1 + 0.24 * hasard(graine * 3 + k), k);
    }
  }
  return geo(p, n, col, uv);
}

export function geo(p, n, col, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Couronnes empilées (conifères, palmier) ou rideau tombant (saule), autour d'un cœur plein. */
export function etages(profils, seg, coeur, [ku, kv]) {
  const c = new Lots();
  profils.forEach((pr) => c.tour('f', 0, 0, pr, seg, { cannele: 0.16 }));
  const l = c.lots.get('f');
  const uv = [];
  const col = [];
  let premier = 0;
  const ton = (x, y, z) => 0.66 + 0.4 * Math.min(1, Math.hypot(x, z) * 1.1) + 0.14 * y;
  for (let i = 0; i < l.p.length; i += 3) {
    const [x, y, z] = l.p.slice(i, i + 3);
    let a = Math.atan2(x, z);
    if (i % 9 === 0) premier = a;
    else if (a - premier > Math.PI) a -= Math.PI * 2; // triangle à cheval sur la couture
    else if (premier - a > Math.PI) a += Math.PI * 2;
    uv.push((a / Math.PI) * ku, 0.5 + y * kv);
    col.push(...Array(3).fill(ton(x, y, z)));
  }
  if (coeur) {
    const d = l.p.length;
    c.tour('f', 0, 0, coeur, 8);
    for (let i = d; i < l.p.length; i += 3) {
      uv.push(...PLEIN);
      col.push(0.5, 0.5, 0.5);
    }
  }
  return geo(l.p, l.n, col, uv);
}

export const TEINTES = [0x35502f, 0x3f5e3c, 0x4c6e35, 0x5f8140, 0x84994a, 0x7a7d3c, 0x5c3a3a, 0x9a8f5f, 0x96442f, 0xc4486a, 0xe7dfe0, 0xd9a13c, 0x8f6fb0].map((h) => new THREE.Color(h));

/** Cinq silhouettes d'arbre (boule, élancé, conifère, saule, palmier), de près et de loin. */
export function silhouettes() {
  const pres = [
    houppier(1.3, 13, 1), houppier(4.1, 11, 1, 1.12),
    etages([[[1, -0.95], [0.34, -0.4]], [[0.86, -0.62], [0.28, -0.05]], [[0.7, -0.28], [0.22, 0.25]], [[0.54, 0.04], [0.16, 0.52]], [[0.38, 0.34], [0.08, 0.76]], [[0.22, 0.6], [0, 1]]], 14, [[0.55, -0.85], [0.3, 0.1], [0, 0.9]], [3, 2]),
    etages([[[1.02, -1], [1.04, -0.5], [0.95, 0.1], [0.76, 0.55], [0.4, 0.88], [0, 1]], [[0.8, -0.9], [0.8, -0.1], [0.5, 0.6]]], 18, [[0.5, -0.6], [0.66, 0.1], [0.4, 0.7], [0, 0.85]], [5, 0.34]),
    etages([[[1, 0.1], [0.55, 0.6], [0, 0.7]], [[0.9, -0.3], [0.5, 0.35], [0, 0.4]]], 14, null, [4, 0.5]),
  ];
  const loin = [houppier(2, 1, 1), houppier(3, 1, 1, 1.12), pres[2], pres[3], pres[4]];
  return { pres, loin };
}
