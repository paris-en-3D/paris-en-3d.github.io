import * as THREE from 'three';

/**
 * ============================================================================
 * LES TOURS DE LA DÉFENSE
 * Contour et hauteur réels de chaque tour (OpenStreetMap), data/defense.json,
 * produit par scripts/carte-ville/15_defense.py. Le dessin des vitrages et des
 * couronnements s'inspire de l'aspect connu de chaque tour.
 * Tout est fusionné par type de façade : une quinzaine de lots pour le quartier.
 * ============================================================================
 */

// Vitrages : haut, milieu, bas du reflet, allège, meneau ; travée et étage en mètres
const STYLES = {
  bleu: { verre: ['#6d9cc4', '#9cc6e4', '#4f7ea6'], allege: '#3c6283', meneau: '#c3dcef', travee: 1.5, etage: 3.7, pleins: 0.2 },
  clair: { verre: ['#a9c3d6', '#d3e5f1', '#86a5bb'], allege: '#7c97aa', meneau: '#f1f6fa', travee: 1.35, etage: 3.8, pleins: 0.16 },
  argent: { verre: ['#8ea2b2', '#c2d2de', '#6e8496'], allege: '#d5dce1', meneau: '#e9eef2', travee: 1.5, etage: 3.6, pleins: 0.34 },
  nuit: { verre: ['#2f4358', '#506c88', '#223244'], allege: '#1b2734', meneau: '#5d7892', travee: 1.4, etage: 3.6, pleins: 0.3 },
  noir: { verre: ['#20262d', '#3b4751', '#161b21'], allege: '#14171b', meneau: '#2c3339', travee: 2.7, etage: 3.7, pleins: 0.36, carre: true },
  vert: { verre: ['#4f7f82', '#7fb0ae', '#37605f'], allege: '#2f5252', meneau: '#9cc4c0', travee: 1.4, etage: 3.6, pleins: 0.22 },
  bronze: { verre: ['#6f665b', '#a5988a', '#554d44'], allege: '#b9ab98', meneau: '#d9cdbb', travee: 1.35, etage: 3.7, pleins: 0.24 },
  blanc: { verre: ['#5c7388', '#8fa7ba', '#465a6c'], allege: '#e8e7e2', meneau: '#f0efea', travee: 1.8, etage: 3.6, pleins: 0.42, carre: true, large: 0.34 },
  resille: { verre: ['#4d6f8d', '#85a9c4', '#3a566f'], allege: '#33506a', meneau: '#6f8ea8', travee: 1.5, etage: 3.7, pleins: 0.12, resille: true },
  beton: { verre: ['#4e5a64', '#74828d', '#3d474f'], allege: '#d3ccbf', meneau: '#cbc3b5', travee: 3.4, etage: 2.8, pleins: 0.46, carre: true, large: 0.42, logement: true },
};
const COLS = 16;
const RANGS = 24;

function vitrage(s, graine) {
  const [w, h] = [512, 1024];
  const jour = document.createElement('canvas');
  const nuit = document.createElement('canvas');
  jour.width = nuit.width = w;
  jour.height = nuit.height = h;
  const g = jour.getContext('2d');
  const e = nuit.getContext('2d');
  let n = 7919 * graine + 1337;
  const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const ciel = g.createLinearGradient(0, 0, 0, h);
  ciel.addColorStop(0, s.verre[0]);
  ciel.addColorStop(0.45, s.verre[1]);
  ciel.addColorStop(0.78, s.verre[2]);
  ciel.addColorStop(1, s.verre[0]);
  g.fillStyle = ciel;
  g.fillRect(0, 0, w, h);
  e.fillStyle = '#000';
  e.fillRect(0, 0, w, h);
  const [cw, ch] = [w / COLS, h / RANGS];
  for (let r = 0; r < RANGS; r++) {
    // De nuit : plateaux de bureaux éclairés par bandes, logements fenêtre par fenêtre
    const plateau = rnd();
    const chaud = rnd() < 0.6;
    let allume = plateau < 0.5;
    for (let c = 0; c < COLS; c++) {
      const v = rnd();
      g.fillStyle = v > 0.5 ? `rgba(255,255,255,${(v - 0.5) * 0.22})` : `rgba(8,16,28,${(0.5 - v) * 0.3})`;
      g.fillRect(c * cw, r * ch, cw, ch);
      if (v > 0.9) { g.fillStyle = 'rgba(240,240,232,0.30)'; g.fillRect(c * cw + 2, r * ch, cw - 4, ch * (0.3 + rnd() * 0.4)); } // store baissé
      const oui = s.logement ? rnd() < 0.3 : plateau < 0.62 && ((allume = rnd() < 0.2 ? !allume : allume));
      if (oui) {
        const k = 0.45 + rnd() * 0.55;
        const t = s.logement || chaud ? [255, 214, 158] : [214, 232, 255];
        e.fillStyle = `rgb(${t.map((q) => Math.round(q * k)).join(',')})`;
        const m = s.carre ? cw * (s.large || 0.2) * 0.5 : 1.5;
        e.fillRect(c * cw + m, r * ch + 1, cw - 2 * m, ch * (1 - s.pleins) - 2);
      }
    }
    // Allège en bas de chaque étage (la texture est lue de bas en haut)
    g.fillStyle = s.allege;
    g.fillRect(0, r * ch + ch * (1 - s.pleins), w, ch * s.pleins);
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.fillRect(0, r * ch + ch * (1 - s.pleins), w, 1.5);
    g.fillStyle = 'rgba(0,0,0,0.22)';
    g.fillRect(0, r * ch, w, 2);
  }
  g.fillStyle = s.meneau;
  for (let c = 0; c <= COLS; c++) {
    const l = s.carre ? cw * (s.large || 0.2) : 2.4;
    g.fillRect(c * cw - l / 2, 0, l, h);
  }
  if (s.resille) {
    for (const [ctx, col, l] of [[g, '#eef1f2', 11], [e, '#000', 11]]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = l;
      ctx.beginPath();
      for (let i = -2; i <= 4; i++) {
        for (let k = 0; k < 4; k++) {
          ctx.moveTo(i * 256, k * 256); ctx.lineTo(i * 256 + 256, k * 256 + 256);
          ctx.moveTo(i * 256 + 256, k * 256); ctx.lineTo(i * 256, k * 256 + 256);
        }
      }
      ctx.stroke();
    }
  }
  return [jour, nuit].map(texture);
}

/** Tours Aillaud, dites Tours Nuages : pâte de verre bleue, verte, sable, et fenêtres en goutte d'eau. */
function nuages() {
  const jour = document.createElement('canvas');
  const nuit = document.createElement('canvas');
  jour.width = nuit.width = 1024;
  jour.height = nuit.height = 1024;
  const g = jour.getContext('2d');
  const e = nuit.getContext('2d');
  let n = 4242;
  const rnd = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  g.fillStyle = '#c9d3d2';
  g.fillRect(0, 0, 1024, 1024);
  e.fillStyle = '#000';
  e.fillRect(0, 0, 1024, 1024);
  const pal = ['#8fb3c4', '#a9c4b4', '#e4e2d6', '#7aa0b8', '#c9b79a', '#dfe7e8', '#93ab98', '#b59a80'];
  for (let i = 0; i < 46; i++) {
    const [x, y, r] = [rnd() * 1024, rnd() * 1024, 60 + rnd() * 90];
    g.fillStyle = pal[Math.floor(rnd() * pal.length)];
    for (const dx of [-1024, 0, 1024]) for (const dy of [-1024, 0, 1024]) {
      g.beginPath();
      for (let k = 0; k < 5; k++) g.ellipse(x + dx + (k - 2) * r * 0.45, y + dy + Math.sin(k * 2 + i) * r * 0.22, r * 0.5, r * 0.36, 0, 0, 7);
      g.fill();
    }
  }
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 10; c++) {
      const [x, y] = [c * 102.4 + 51 + (r % 2 ? 18 : -18), r * 85.33 + 43];
      const f = (ctx, col, k) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        if ((r + c) % 3 === 0) ctx.ellipse(x, y, 20 * k, 20 * k, 0, 0, 7);
        else if ((r + c) % 3 === 1) { ctx.moveTo(x, y - 28 * k); ctx.quadraticCurveTo(x + 30 * k, y + 22 * k, x, y + 22 * k); ctx.quadraticCurveTo(x - 30 * k, y + 22 * k, x, y - 28 * k); } else ctx.roundRect(x - 18 * k, y - 18 * k, 36 * k, 36 * k, 11 * k);
        ctx.fill();
      };
      f(g, '#eceae2', 1.22);
      f(g, '#3c4a55', 1);
      if (rnd() < 0.34) f(e, `rgba(255,212,150,${0.5 + rnd() * 0.5})`, 1);
    }
  }
  return [jour, nuit].map(texture);
}

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------- Volumes */

class Lot {
  constructor() { Object.assign(this, { p: [], n: [], u: [] }); }

  tri(a, b, c, ua, ub, uc) {
    const [x1, y1, z1, x2, y2, z2] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nn = [y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2];
    const l = Math.hypot(...nn);
    if (l < 1e-6) return;
    for (const [q, u] of [[a, ua], [b, ub], [c, uc]]) {
      this.p.push(...q);
      this.n.push(nn[0] / l, nn[1] / l, nn[2] / l);
      this.u.push(...u);
    }
  }

  quad(a, b, c, d, ua, ub, uc, ud) { this.tri(a, b, c, ua, ub, uc); this.tri(a, c, d, ua, uc, ud); }

  mesh(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    const m = new THREE.Mesh(g, mat);
    m.matrixAutoUpdate = false;
    return m;
  }
}

const paires = (r) => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i] / 10, r[i + 1] / 10]); return o; };

/** Coupe les longs murs, pour les couronnements courbes. */
function affiner(r, pas) {
  const o = [];
  r.forEach((a, i) => {
    const b = r[(i + 1) % r.length];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas));
    for (let k = 0; k < n; k++) o.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  });
  return o;
}

/** Grand axe d'un contour : centre, direction, demi-longueur. */
function axe(r) {
  const [cx, cz] = r.reduce((s, p) => [s[0] + p[0] / r.length, s[1] + p[1] / r.length], [0, 0]);
  let [xx, xz, zz] = [0, 0, 0];
  for (const [x, z] of r) { xx += (x - cx) ** 2; xz += (x - cx) * (z - cz); zz += (z - cz) ** 2; }
  const a = 0.5 * Math.atan2(2 * xz, xx - zz);
  const [ux, uz] = [Math.cos(a), Math.sin(a)];
  const demi = Math.max(...r.map(([x, z]) => Math.abs((x - cx) * ux + (z - cz) * uz)));
  const flanc = Math.max(...r.map(([x, z]) => Math.abs((z - cz) * ux - (x - cx) * uz)));
  return { cx, cz, ux, uz, demi, flanc };
}

const PROFILS = {
  droit: [[0, 1], [1, 1]],
  evase: [[0, 0.86], [0.25, 0.9], [0.5, 0.95], [0.75, 1], [1, 1.06]],
  ogive: [[0, 0.9], [0.25, 0.98], [0.5, 1.02], [0.72, 1], [0.86, 0.92], [0.94, 0.78], [1, 0.5]],
  hekla: [[0, 0.84], [0.22, 1], [0.6, 1.02], [0.86, 0.92], [1, 0.72]],
};

function monter(t, lots, s) {
  const lot = lots[t.s] || lots.beton;
  const [tu, tv] = s ? [s.travee * COLS, s.etage * RANGS] : [32, 34];
  const [h, b] = [t.h / 10, t.b / 10];
  let anneaux = t.p.map(paires);
  const A = axe(anneaux[0]);
  const courbe = t.f === 'voile';
  if (courbe) anneaux = anneaux.map((r) => affiner(r, 4));
  const profil = PROFILS[t.f] || PROFILS.droit;
  const long = (x, z) => ((x - A.cx) * A.ux + (z - A.cz) * A.uz) / A.demi;
  // Altitude du couronnement au point (x, z)
  const haut = (x, z) => {
    const k = long(x, z);
    if (t.f === 'pente') return h - (0.5 + 0.5 * k) * Math.min(h * 0.16, A.demi * 0.9);
    if (t.f === 'hekla') return h - (0.5 + 0.5 * k) * 16;
    if (t.f === 'trinity') return h - (k > 0 ? 9 : 0);
    if (courbe) return h * (0.34 + 0.66 * Math.sqrt(Math.max(0, 1 - ((k + 1) / 2) ** 2.4)));
    return h;
  };
  const blocs = t.f === 'cristaux' ? [[0, 0.31, -2.5, 0.95], [0.325, 0.67, 2.5, 0.97], [0.685, 1, -1.5, 0.95]] : [[0, 1, 0, 1]];
  for (const [f0, f1, dec, ech] of blocs) {
    const pose = (x, z, k) => [A.cx + (x - A.cx) * k * ech + A.uz * dec, A.cz + (z - A.cz) * k * ech - A.ux * dec];
    for (const r of anneaux) {
      let u = 0;
      for (let i = 0; i < r.length; i++) {
        const [p, q] = [r[i], r[(i + 1) % r.length]];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let k = 0; k < profil.length - 1; k++) {
          const Y = (pt, f) => b + (f0 + (f1 - f0) * f) * (haut(...pt) - b);
          const [a0, a1] = [profil[k], profil[k + 1]];
          const v = [[p, a0], [q, a0], [q, a1], [p, a1]].map(([pt, a]) => { const [x, z] = pose(pt[0], pt[1], a[1]); return [x, Y(pt, a[0]), z]; });
          const w = [u / tu, (u + l) / tu];
          lot.quad(v[1], v[0], v[3], v[2], [w[1], v[1][1] / tv], [w[0], v[0][1] / tv], [w[0], v[3][1] / tv], [w[1], v[2][1] / tv]);
        }
        u += l;
      }
    }
    // Toit
    const fin = profil[profil.length - 1][1];
    const [ext, ...trous] = anneaux.map((r) => r.map(([x, z]) => new THREE.Vector2(x, z)));
    const tout = [ext, ...trous].flat();
    for (const f of THREE.ShapeUtils.triangulateShape(ext, trous)) {
      const v = f.map((i) => { const [x, z] = pose(tout[i].x, tout[i].y, fin); return [x, b + f1 * (haut(tout[i].x, tout[i].y) - b), z]; });
      const signe = (v[1][0] - v[0][0]) * (v[2][2] - v[0][2]) - (v[1][2] - v[0][2]) * (v[2][0] - v[0][0]);
      const o = signe > 0 ? [v[0], v[2], v[1]] : v;
      const vers = t.f === 'pente' || courbe ? lot : lots.toit;
      vers.tri(...o, ...o.map((q) => [(q[0] * A.ux + q[2] * A.uz) / tu, (q[2] * A.ux - q[0] * A.uz) / tv]));
    }
  }
  if (t.f === 'droit' && h > 62) {
    // Édicule technique en retrait, et liseré clair du couronnement
    const e = 0.55;
    for (let i = 0; i < anneaux[0].length; i++) {
      const [p, q] = [anneaux[0][i], anneaux[0][(i + 1) % anneaux[0].length]].map(([x, z]) => [A.cx + (x - A.cx) * e, A.cz + (z - A.cz) * e]);
      lots.toit.quad([q[0], h, q[1]], [p[0], h, p[1]], [p[0], h + 4.2, p[1]], [q[0], h + 4.2, q[1]], [0, 0], [0, 0], [0, 0], [0, 0]);
      lots.toit.tri([p[0], h + 4.2, p[1]], [q[0], h + 4.2, q[1]], [A.cx, h + 4.4, A.cz], [0, 0], [0, 0], [0, 0]);
      lots.toit.tri([q[0], h + 4.2, q[1]], [p[0], h + 4.2, p[1]], [A.cx, h + 4.4, A.cz], [0, 0], [0, 0], [0, 0]);
    }
  }
  if (h > 118 && t.f !== 'voile') {
    const k = profil[profil.length - 1][1] * 1.004;
    const r = anneaux[0];
    for (let i = 0; i < r.length; i++) {
      const [p, q] = [r[i], r[(i + 1) % r.length]];
      const f = ([x, z], dy) => [A.cx + (x - A.cx) * k, haut(x, z) + dy, A.cz + (z - A.cz) * k];
      lots.lueur.quad(f(q, -1.3), f(p, -1.3), f(p, 0.3), f(q, 0.3), [0, 0], [0, 0], [0, 0], [0, 0]);
    }
  }
  if (h > 140) { // feu de balisage aérien
    const y = h + (t.f === 'droit' ? 5.4 : 1);
    const o = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (let i = 0; i < 4; i++) {
      const [p, q] = [o[i], o[(i + 1) % 4]].map(([x, z]) => [A.cx + x * 1.1, y, A.cz + z * 1.1]);
      lots.balise.tri(q, p, [A.cx, y + 1.8, A.cz], [0, 0], [0, 0], [0, 0]);
      lots.balise.tri(p, q, [A.cx, y - 1.8, A.cz], [0, 0], [0, 0], [0, 0]);
    }
  }
  if (t.f === 'edf') { // grand auvent rond de l'entrée
    const [x, z] = [A.cx + A.ux * (A.demi + 2), A.cz + A.uz * (A.demi + 2)];
    for (let i = 0; i < 28; i++) {
      const [p, q] = [i, i + 1].map((k) => [x + Math.sin((k / 28) * Math.PI * 2) * 13, z + Math.cos((k / 28) * Math.PI * 2) * 13]);
      lots.acier.quad([p[0], 14, p[1]], [q[0], 14, q[1]], [q[0], 15.2, q[1]], [p[0], 15.2, p[1]], [0, 0], [0, 0], [0, 0], [0, 0]);
      lots.acier.tri([p[0], 15.2, p[1]], [q[0], 15.2, q[1]], [x, 16.4, z], [0, 0], [0, 0], [0, 0]);
      lots.acier.tri([q[0], 14, q[1]], [p[0], 14, p[1]], [x, 12.6, z], [0, 0], [0, 0], [0, 0]);
    }
  }
  return { x: A.cx, z: A.cz, r: Math.min(A.demi, A.flanc * 1.3) };
}

/** Paris La Défense Arena : mur d'écailles de verre, puis toiture bombée. */
function salle(plat, lots) {
  const r = paires(plat);
  const A = axe(r);
  const p = [[0, 1], [9, 1.012], [24, 1.03], [31, 1.0], [36, 0.9], [40, 0.7], [42.5, 0.4], [43.5, 0]];
  r.forEach((a, i) => {
    const b = r[(i + 1) % r.length];
    for (let k = 0; k < p.length - 1; k++) {
      const f = ([x, z], [y, e]) => [A.cx + (x - A.cx) * e, y, A.cz + (z - A.cz) * e];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) / 9;
      (k < 3 ? lots.ecailles : lots.coque).quad(f(b, p[k]), f(a, p[k]), f(a, p[k + 1]), f(b, p[k + 1]), [l, p[k][0] / 9], [0, p[k][0] / 9], [0, p[k + 1][0] / 9], [l, p[k + 1][0] / 9]);
    }
  });
  return { x: A.cx, z: A.cz, r: A.flanc };
}

const ecailles = (nuit) => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = nuit ? '#0a1020' : '#8fa3b1';
  g.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 5; r++) {
    for (let k = -1; k < 5; k++) {
      const [x, y] = [k * 64 + (r % 2) * 32, r * 64];
      const d = g.createLinearGradient(x, y, x + 64, y + 64);
      d.addColorStop(0, nuit ? '#6d8fd8' : '#eef3f6');
      d.addColorStop(1, nuit ? '#1a2850' : '#9fb1bd');
      g.fillStyle = d;
      g.beginPath();
      g.moveTo(x + 32, y - 30); g.lineTo(x + 61, y + 2); g.lineTo(x + 32, y + 34); g.lineTo(x + 3, y + 2);
      g.fill();
    }
  }
  return texture(c);
};

/* -------------------------------------------------------------- Assemblage */

export function creerTours(parent, { version = '', circleColliders = [], versMonde } = {}) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const mats = {};
  Object.entries(STYLES).forEach(([nom, s], i) => {
    const [map, emissiveMap] = vitrage(s, i + 3);
    mats[nom] = std({ map, emissiveMap, emissive: 0xfff1d8, emissiveIntensity: 0, roughness: s.carre ? 0.5 : 0.24, metalness: s.carre ? 0.08 : 0.24 });
  });
  const [map, emissiveMap] = nuages();
  mats.nuage = std({ map, emissiveMap, emissive: 0xffe2b8, emissiveIntensity: 0, roughness: 0.8 });
  Object.assign(mats, {
    toit: std({ color: 0x8b9298, roughness: 0.8 }),
    acier: std({ color: 0xdfe5ea, roughness: 0.3, metalness: 0.5, side: THREE.DoubleSide }),
    lueur: std({ color: 0xe6edf2, emissive: 0xcfe4ff, emissiveIntensity: 0, roughness: 0.4 }),
    balise: std({ color: 0x8c1a14, emissive: 0xff2a1a, emissiveIntensity: 0 }),
    ecailles: std({ map: ecailles(false), emissiveMap: ecailles(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.3, metalness: 0.2 }),
    coque: std({ color: 0xd9dfe2, roughness: 0.5, metalness: 0.15 }),
  });
  const vitres = [...Object.keys(STYLES), 'nuage'].map((n) => mats[n]);
  // Porte-matériaux invisible : lumière de nuit et météo s'y installent dès le départ
  const porteur = new THREE.Mesh(new THREE.BufferGeometry(), Object.values(mats));
  porteur.visible = false;
  parent.add(porteur);

  const pret = fetch(`./data/defense.json${version}`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
    const lots = Object.fromEntries(Object.keys(mats).map((k) => [k, new Lot()]));
    const pieds = d.tours.map((t) => monter(t, lots, STYLES[t.s]));
    pieds.push(salle(d.arena, lots));
    if (versMonde) pieds.forEach((p) => { const w = versMonde(p.x, 0, p.z); circleColliders.push({ x: w.x, z: w.z, r: p.r }); });
    for (const [k, l] of Object.entries(lots)) if (l.p.length) parent.add(l.mesh(mats[k]));
    return d;
  }).catch((e) => { console.warn('Tours de La Défense indisponibles :', e.message); return null; });

  let temps = 0;
  return {
    pret,
    update(dt, nf) {
      temps += dt;
      const g = THREE.MathUtils.smoothstep(nf, 0.12, 0.8);
      vitres.forEach((m) => { m.emissiveIntensity = g * 1.05; });
      mats.nuage.emissiveIntensity = g * 0.8;
      mats.ecailles.emissiveIntensity = g * 0.75;
      mats.lueur.emissiveIntensity = g * 1.3;
      mats.balise.emissiveIntensity = g * (1.4 + Math.sin(temps * 2.4) * 1.2);
    },
  };
}
