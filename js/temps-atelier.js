import * as THREE from 'three';

/**
 * ============================================================================
 * ATELIER : assemble les monuments disparus en quelques maillages (un par matière)
 * Repère local : pose(x, z, orientation, y) ; +z local regarde vers l'orientation (atan2(dx, dz)).
 * ============================================================================
 */

const MOTIF = { pierre: 4, toit: 3, bois: 2.4, lisse: 4, metal: 6, herbe: 8 };

function dessine(w, h, f) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  let s = 11;
  f(c.getContext('2d'), () => (s = (s * 16807) % 2147483647) / 2147483647);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const gris = (v) => `rgb(${v},${v},${v})`;

let mats = null;
/** Matières communes, créées une seule fois. */
export function matieres() {
  if (mats) return mats;
  const pierre = dessine(256, 256, (g, r) => {
    for (let y = 0; y < 8; y++) for (let x = -1; x < 5; x++) {
      const v = 214 + r() * 34;
      g.fillStyle = gris(v | 0);
      g.fillRect(x * 64 + (y % 2) * 32, y * 32, 64, 32);
      g.fillStyle = 'rgba(70,58,44,0.32)';
      g.fillRect(x * 64 + (y % 2) * 32, y * 32, 64, 1.6);
      g.fillRect(x * 64 + (y % 2) * 32, y * 32, 1.6, 32);
    }
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(80,70,56,${0.04 + r() * 0.07})`; g.fillRect(r() * 256, r() * 256, 2 + r() * 9, 1 + r() * 4); }
  });
  const toit = dessine(128, 128, (g, r) => {
    for (let y = 0; y < 16; y++) for (let x = -1; x < 12; x++) {
      g.fillStyle = gris((176 + r() * 76) | 0);
      g.fillRect(x * 11.6 + (y % 2) * 5.8, y * 8, 11.6, 8);
      g.fillStyle = 'rgba(20,16,14,0.42)';
      g.fillRect(x * 11.6 + (y % 2) * 5.8, y * 8 + 6.8, 11.6, 1.2);
      g.fillRect(x * 11.6 + (y % 2) * 5.8, y * 8, 0.9, 8);
    }
  });
  const bois = dessine(128, 128, (g, r) => {
    for (let x = 0; x < 8; x++) {
      g.fillStyle = gris((182 + r() * 66) | 0);
      g.fillRect(x * 16, 0, 16, 128);
      g.fillStyle = 'rgba(25,16,8,0.5)';
      g.fillRect(x * 16, 0, 1.6, 128);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,24,12,0.13)'; g.fillRect(x * 16 + 2 + r() * 12, r() * 128, 1, 10 + r() * 50); }
    }
  });
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...o });
  mats = {
    pierre: std({ map: pierre }), toit: std({ map: toit, roughness: 0.72 }), bois: std({ map: bois }), lisse: std({}),
    metal: std({ roughness: 0.5, metalness: 0.35 }), or: std({ roughness: 0.35, metalness: 0.75 }),
    verre: std({ roughness: 0.22, metalness: 0.25, emissive: 0xffc272, emissiveIntensity: 0 }),
    herbe: std({ roughness: 1 }), eau: std({ roughness: 0.15, metalness: 0.1 }),
  };
  return mats;
}

const C = new THREE.Color();

export class Atelier {
  constructor(sol) {
    this.lots = {};
    this.sol = sol;
    this.pose(0, 0);
  }

  pose(x, z, yaw = 0, y = null) {
    this.X = x;
    this.Z = z;
    this.c = Math.cos(yaw);
    this.s = Math.sin(yaw);
    this.yaw = yaw;
    this.Y = y ?? this.sol(x, z);
    return this;
  }

  monde(lx, lz) { return [this.X + lx * this.c + lz * this.s, this.Z - lx * this.s + lz * this.c]; }

  /** Face à 3 ou 4 sommets locaux [x, y, z], dans le sens direct vu de l'extérieur. */
  face(k, pts, hex, uv = null) {
    const l = (this.lots[k] ??= { p: [], n: [], u: [], c: [], i: [], v: 0 });
    const m = MOTIF[k] || 4;
    const [a, b] = pts;
    const d = pts[pts.length - 1];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1];
    let ny = e1[2] * e2[0] - e1[0] * e2[2];
    let nz = e1[0] * e2[1] - e1[1] * e2[0];
    const q = Math.hypot(nx, ny, nz) || 1;
    nx /= q; ny /= q; nz /= q;
    const L = Math.hypot(...e1) || 1;
    const t = e1.map((v) => v / L);
    const w = [ny * t[2] - nz * t[1], nz * t[0] - nx * t[2], nx * t[1] - ny * t[0]];
    C.set(hex);
    pts.forEach((v, j) => {
      l.p.push(this.X + v[0] * this.c + v[2] * this.s, this.Y + v[1], this.Z - v[0] * this.s + v[2] * this.c);
      l.n.push(nx * this.c + nz * this.s, ny, -nx * this.s + nz * this.c);
      const r = [v[0] - a[0], v[1] - a[1], v[2] - a[2]];
      if (uv) l.u.push(...uv[j]);
      else l.u.push((r[0] * t[0] + r[1] * t[1] + r[2] * t[2]) / m, (r[0] * w[0] + r[1] * w[1] + r[2] * w[2]) / m);
      l.c.push(C.r, C.g, C.b);
    });
    l.i.push(l.v, l.v + 1, l.v + 2);
    if (pts.length > 3) l.i.push(l.v, l.v + 2, l.v + 3);
    l.v += pts.length;
  }

  /** Boîte posée en y, centrée en x, z ; r : rotation locale. */
  boite(k, x, y, z, w, h, d, hex, r = 0) {
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const P = (a, b, e) => [x + (a * w * cs + e * d * sn) / 2, y + b * h, z + (-a * w * sn + e * d * cs) / 2];
    const f = (...v) => this.face(k, v.map((t) => P(...t)), hex);
    f([-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]);
    f([1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]);
    f([1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]);
    f([-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]);
    f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]);
    if (y > 2) f([-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]);
  }

  /** Tronc de cône vertical (cône si r1 = 0), avec ou sans dessus. */
  rond(k, x, y, z, r0, r1, h, hex, { n = 14, dessus = true, a0 = 0, a1 = Math.PI * 2 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      const b = a0 + ((a1 - a0) * (i + 1)) / n;
      const A = [Math.sin(a), Math.cos(a)];
      const B = [Math.sin(b), Math.cos(b)];
      const bas = [[x + A[0] * r0, y, z + A[1] * r0], [x + B[0] * r0, y, z + B[1] * r0]];
      if (r1 < 0.01) this.face(k, [...bas, [x, y + h, z]], hex);
      else {
        this.face(k, [...bas, [x + B[0] * r1, y + h, z + B[1] * r1], [x + A[0] * r1, y + h, z + A[1] * r1]], hex);
        if (dessus) this.face(k, [[x + A[0] * r1, y + h, z + A[1] * r1], [x + B[0] * r1, y + h, z + B[1] * r1], [x, y + h, z]], hex);
      }
    }
  }

  /** Coupole : demi-ellipsoïde sur n pans. */
  dome(k, x, y, z, r, h, hex, { n = 16, etages = 6, haut = 0 } = {}) {
    for (let j = 0; j < etages; j++) {
      const a = (j / etages) * (Math.PI / 2);
      const b = ((j + 1) / etages) * (Math.PI / 2);
      this.rond(k, x, y + Math.sin(a) * h, z, Math.max(haut, Math.cos(a) * r), Math.max(haut, Math.cos(b) * r), (Math.sin(b) - Math.sin(a)) * h, hex, { n, dessus: false });
    }
  }

  /** Toit à deux pentes, faîtage le long de x ; pignons fermés dans la matière mur. */
  pignon(k, x, y, z, w, d, h, hex, { mur = null, murCol = hex, deb = 0.4, r = 0 } = {}) {
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const P = (a, b, e) => [x + a * cs + e * sn, y + b, z - a * sn + e * cs];
    const W = w / 2 + (mur ? 0.25 : 0);
    const D = d / 2 + deb;
    const b = (-deb * h) / (d / 2);
    this.face(k, [P(-W, b, D), P(W, b, D), P(W, h, 0), P(-W, h, 0)], hex);
    this.face(k, [P(W, b, -D), P(-W, b, -D), P(-W, h, 0), P(W, h, 0)], hex);
    const m = mur || k;
    this.face(m, [P(w / 2, 0, d / 2), P(w / 2, 0, -d / 2), P(w / 2, h, 0)], murCol);
    this.face(m, [P(-w / 2, 0, -d / 2), P(-w / 2, 0, d / 2), P(-w / 2, h, 0)], murCol);
  }

  /** Toit à croupes ; t : longueur du faîtage (0 = pyramide), brisis possible avec coupe (0 à 1). */
  croupe(k, x, y, z, w, d, h, hex, { t = Math.max(0, w - d), e = 0, r = 0 } = {}) {
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const P = (a, b, q) => [x + a * cs + q * sn, y + b, z - a * sn + q * cs];
    const W = w / 2;
    const D = d / 2;
    const T = t / 2;
    const E = e / 2;
    this.face(k, [P(-W, 0, D), P(W, 0, D), P(T, h, E), P(-T, h, E)], hex);
    this.face(k, [P(W, 0, -D), P(-W, 0, -D), P(-T, h, -E), P(T, h, -E)], hex);
    if (E > 0) {
      this.face(k, [P(W, 0, D), P(W, 0, -D), P(T, h, -E), P(T, h, E)], hex);
      this.face(k, [P(-W, 0, -D), P(-W, 0, D), P(-T, h, E), P(-T, h, -E)], hex);
      this.face(k, [P(-T, h, E), P(T, h, E), P(T, h, -E), P(-T, h, -E)], hex);
    } else {
      this.face(k, [P(W, 0, D), P(W, 0, -D), P(T, h, 0)], hex);
      this.face(k, [P(-W, 0, -D), P(-W, 0, D), P(-T, h, 0)], hex);
    }
  }

  /** Voûte en berceau le long de x (verrières, hangars). */
  berceau(k, x, y, z, w, d, h, hex, { n = 10, bouts = null, r = 0 } = {}) {
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const P = (a, b, e) => [x + a * cs + e * sn, y + b, z - a * sn + e * cs];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI;
      const b = ((i + 1) / n) * Math.PI;
      const A = [Math.sin(a) * h, (Math.cos(a) * d) / 2];
      const B = [Math.sin(b) * h, (Math.cos(b) * d) / 2];
      this.face(k, [P(-w / 2, A[0], A[1]), P(w / 2, A[0], A[1]), P(w / 2, B[0], B[1]), P(-w / 2, B[0], B[1])], hex);
      if (bouts) {
        this.face(bouts, [P(w / 2, 0, 0), P(w / 2, B[0], B[1]), P(w / 2, A[0], A[1])].reverse(), hex);
        this.face(bouts, [P(-w / 2, 0, 0), P(-w / 2, A[0], A[1]), P(-w / 2, B[0], B[1])].reverse(), hex);
      }
    }
  }

  creneaux(x0, z0, x1, z1, y, hex, { ep = 0.5, h = 1.1, pas = 2.2, k = 'pierre' } = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.floor(L / pas));
    const r = Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      this.boite(k, x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t, (L / n) * 0.55, h, ep, hex, r);
    }
  }

  /** Tour ronde : fût, couronne, puis créneaux ou toit pointu. */
  tour(x, z, r, h, hex, { toit = 0, toitCol = 0x4d5a66, y = -1.5, n = 14, fentes = 2, k = 'pierre' } = {}) {
    this.rond(k, x, y, z, r * 1.06, r, h - y, hex, { n });
    this.rond(k, x, h - 1.6, z, r, r * 1.12, 0.7, hex, { n, dessus: false });
    this.rond(k, x, h - 0.9, z, r * 1.12, r * 1.12, 0.9, hex, { n });
    const c = Math.max(6, Math.round((2 * Math.PI * r) / 2.4));
    for (let i = 0; i < c; i++) {
      const a = ((i + 0.5) / c) * Math.PI * 2;
      this.boite(k, x + Math.sin(a) * r * 1.06, h, z + Math.cos(a) * r * 1.06, 1.2, 1.1, 0.5, hex, a);
      if (fentes && i % 2 === 0) for (let j = 1; j <= fentes; j++) this.boite('lisse', x + Math.sin(a) * r * 1.015, (h * j) / (fentes + 1), z + Math.cos(a) * r * 1.015, 0.28, 1.5, 0.12, 0x1d1a17, a);
    }
    if (toit) {
      this.rond('toit', x, h + 0.4, z, r * 0.98, 0, toit, toitCol, { n });
      this.rond('or', x, h + 0.4 + toit - 0.3, z, 0.09, 0.02, 1.8, 0xd8b25a, { n: 4 });
    }
  }

  /** Rangées de baies sur le plan z = z0 local, de x0 à x1. */
  baies(x0, x1, z, y, rangs, { pas = 4.6, lw = 1.5, lh = 2.6, dh = 4.8, sens = 1, r = 0, arc = false, cadre = 0xf0e8d6, k = 'verre', col = 0x232a30, px = 0, pz = 0 } = {}) {
    const n = Math.max(1, Math.round((x1 - x0) / pas));
    const cs = Math.cos(r);
    const sn = Math.sin(r);
    const Q = (a, b, e) => [px + a * cs + e * sn, b, pz - a * sn + e * cs];
    for (let j = 0; j < rangs; j++) for (let i = 0; i < n; i++) {
      const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
      const b = y + j * dh;
      const F = (w, h0, h1, o, m, c) => {
        const v = [Q(x - w * sens, h0, z + o * sens), Q(x + w * sens, h0, z + o * sens), Q(x + w * sens, h1, z + o * sens), Q(x - w * sens, h1, z + o * sens)];
        this.face(m, v, c);
      };
      if (cadre !== null) F(lw / 2 + 0.28, b - 0.2, b + lh + 0.4, 0.05, 'lisse', cadre);
      F(lw / 2, b, b + lh, 0.1, k, col);
      if (arc) for (let q = 0; q < 4; q++) {
        const a = Math.PI * (q / 4);
        const c = Math.PI * ((q + 1) / 4);
        this.face(k, [Q(x, b + lh, z + 0.1 * sens), Q(x + Math.cos(a) * (lw / 2) * sens, b + lh + (Math.sin(a) * lw) / 2, z + 0.1 * sens), Q(x + Math.cos(c) * (lw / 2) * sens, b + lh + (Math.sin(c) * lw) / 2, z + 0.1 * sens)], col);
      }
    }
  }

  /** Aile de palais : corps, baies sur les deux longs côtés, bandeaux, corniche et comble. */
  aile(x, z, w, d, h, { r = 0, etages = 3, comble = 6, col = 0xe9dcc2, toitCol = 0x59646e, pas = 4.6, plat = 0, y = -1, arc = false, lw = 1.5 } = {}) {
    this.boite('pierre', x, y, z, w, h - y, d, col, r);
    const dh = h / etages;
    [1, -1].forEach((s) => this.baies(-w / 2 + 0.6, w / 2 - 0.6, (s * d) / 2, 1.2, etages, { pas, lw, lh: dh * 0.55, dh, sens: s, r, px: x, pz: z, arc }));
    for (let e = 1; e <= etages; e++) this.boite('lisse', x, e * dh - 0.45, z, w + 0.5, 0.35, d + 0.5, 0xf1e8d4, r);
    if (comble) this.croupe('toit', x, h, z, w + 0.6, d + 0.6, comble, toitCol, { t: Math.max(0, w - d * (plat ? 0.35 : 0.8)), e: d * plat, r });
    if (comble) for (let i = 0; i < w / 14; i++) {
      const a = -w / 2 + 7 + i * 14;
      if (a > w / 2 - 4) break;
      this.boite('lisse', x + a * Math.cos(r), h + comble * 0.55, z - a * Math.sin(r), 1.6, comble * 0.75, 0.9, 0xc9a58a, r);
    }
  }

  fini(nom) {
    const g = new THREE.Group();
    g.name = nom;
    const m = matieres();
    for (const [k, l] of Object.entries(this.lots)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(l.p, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(l.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(l.u, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(l.c, 3));
      geo.setIndex(l.i);
      const o = new THREE.Mesh(geo, m[k]);
      o.castShadow = k !== 'eau' && k !== 'herbe';
      o.receiveShadow = true;
      o.matrixAutoUpdate = false;
      g.add(o);
    }
    return g;
  }
}
