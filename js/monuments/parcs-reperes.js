import { sol, hasard } from './jardin.js';

/**
 * Repères propres à chaque parc, dessinés dans les lots fusionnés du parc (js/monuments/parcs.js).
 * Emplacements : OpenStreetMap. Volumes : d'après photographies, simplifiés.
 */

const TAU = Math.PI * 2;

/** Repère local orienté : u le long de l'angle, v en profondeur. */
const repere = (x, z, a) => (u, h, v) => [x + u * Math.cos(a) + v * Math.sin(a), h, z - u * Math.sin(a) + v * Math.cos(a)];

function rocher(c, x, z, y0, y1, r, graine) {
  const n = 7 + (graine % 3);
  const profil = [];
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    profil.push([r * (1.18 - t * 0.5) * (0.86 + hasard(graine * 3 + i) * 0.28), y0 + (y1 - y0) * (t + (i > 0 && i < 5 ? (hasard(graine + i) - 0.5) * 0.1 : 0))]);
  }
  profil.push([0, y1 + r * 0.12]);
  c.tour('rocher', x, z, profil, n, { phase: graine, cannele: 0.13, tuile: 6 });
}

/** Toit en pavillon sur base rectangulaire. */
function pavillon(c, nom, x, z, a, w, d, y, h, faite = 0) {
  const P = repere(x, z, a);
  const [A, B, C, D] = [P(-w, y, d), P(w, y, d), P(w, y, -d), P(-w, y, -d)];
  const [E, F] = [P(-w * faite, y + h, 0), P(w * faite, y + h, 0)];
  const t = [[0, 0], [w, 0], [w * 0.75, 2], [w * 0.25, 2]];
  c.poly(nom, [A, B, F, E], t);
  c.poly(nom, [C, D, E, F], t);
  c.poly(nom, [B, C, F], t);
  c.poly(nom, [D, A, E], t);
}

function arcades(c, x, z, a, long, prof, y, h, travees) {
  c.boite('pierre', x, z, a, -long / 2, long / 2, y, y + h, -prof / 2, prof / 2);
  c.boite('marbre', x, z, a, -long / 2 - 0.4, long / 2 + 0.4, y + h, y + h + 0.6, -prof / 2 - 0.4, prof / 2 + 0.4);
  pavillon(c, 'zinc', x, z, a, long / 2 + 0.2, prof / 2 + 0.2, y + h + 0.6, 1.8, 0.85);
  const pas = long / travees;
  for (let i = 0; i < travees; i++) {
    const u = -long / 2 + (i + 0.5) * pas;
    for (const s of [-1, 1]) {
      const P = repere(x, z, a);
      const w = pas * 0.3;
      const pts = [P(u - w, y + 0.2, s * (prof / 2 + 0.05)), P(u + w, y + 0.2, s * (prof / 2 + 0.05))];
      for (let k = 0; k <= 6; k++) pts.push(P(u + Math.cos((k / 6) * Math.PI) * w, y + h * 0.62 + Math.sin((k / 6) * Math.PI) * w, s * (prof / 2 + 0.05)));
      c.poly('noir', s > 0 ? pts : pts.reverse());
    }
  }
}

/* ---------------------------------------------------------- Buttes-Chaumont */

function buttes(c) {
  const T = { x: 2785, z: -1965 };
  const haut = Math.max(sol(T.x, T.z) + 4, 25);
  // Piton du belvédère, en strates de calcaire
  rocher(c, T.x, T.z, sol(T.x, T.z) - 9, haut, 7.4, 4);
  const pied = (x, z) => sol(x, z) - 2.5;
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * TAU + hasard(i) * 0.3;
    const r = 8.5 + hasard(i + 9) * 9;
    const [x, z] = [T.x + Math.cos(a) * r, T.z + Math.sin(a) * r * 0.9];
    rocher(c, x, z, Math.min(pied(x, z), 1), haut - 3 - r * 0.75 - hasard(i + 3) * 5, 3.4 + hasard(i + 5) * 2.6, i + 11);
  }
  // Falaises de l'île, au ras du lac
  for (let i = 0; i < 26; i++) {
    const a = -2.6 + (i / 25) * 3.7;
    const [x, z] = [2763 + Math.cos(a) * (45 + hasard(i) * 5), -1943 + Math.sin(a) * (44 + hasard(i + 2) * 5)];
    rocher(c, x, z, -0.4, 3 + hasard(i + 7) * 9, 2.6 + hasard(i + 1) * 2.8, i + 31);
  }
  // L'aiguille
  rocher(c, 2812, -1938, -0.4, 17, 3.1, 77);

  // Temple de la Sibylle (Davioud, 1866), d'après le temple de Vesta à Tivoli
  const y = haut + 0.6;
  c.tour('pierre', T.x, T.z, [[4.8, y - 1.2], [4.8, y], [4.1, y], [4.1, y + 0.3], [3.7, y + 0.3], [3.7, y + 0.6], [0, y + 0.6]], 24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const [x, z] = [T.x + Math.sin(a) * 3, T.z + Math.cos(a) * 3];
    c.tour('marbre', x, z, [[0.42, y + 0.6], [0.42, y + 0.8], [0.31, y + 0.95], [0.26, y + 5], [0.3, y + 5.1], [0.46, y + 5.6]], 9);
  }
  c.tour('marbre', T.x, T.z, [[2.6, y + 5.6], [3.45, y + 5.6]].reverse(), 24);
  c.tour('pierre', T.x, T.z, [[3.45, y + 5.6], [3.45, y + 6.3], [3.85, y + 6.6], [3.85, y + 6.85], [3.3, y + 7]], 24);
  c.tour('pierre', T.x, T.z, [[3.3, y + 7], [2.9, y + 8.1], [1.9, y + 9.1], [0.7, y + 9.6], [0.42, y + 9.9], [0.55, y + 10.4], [0, y + 11]], 16);
  c.tour('vitre', T.x, T.z, [[0.7, y + 0.6], [0.7, y + 1.8], [0, y + 1.9]], 8);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    c.boite('ferVert', T.x + Math.sin(a) * 6.3, T.z + Math.cos(a) * 6.3, a, -1, 1, haut + 0.75, haut + 0.85, -0.04, 0.04);
    c.boite('d-ferVert', T.x + Math.sin(a) * 6.3, T.z + Math.cos(a) * 6.3, a, -0.04, 0.04, haut - 0.3, haut + 0.8, -0.04, 0.04);
  }

  // Passerelle suspendue, vers l'ouest du lac (63 m)
  {
    const [A, B] = [[2657, -1957], [2721, -1960]];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const a = -Math.atan2(B[1] - A[1], B[0] - A[0]);
    const [mx, mz] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const P = repere(mx, mz, a);
    const t = 7.6;
    c.boite('bois', mx, mz, a, -L / 2 - 1, L / 2 + 1, t - 0.25, t, -1.3, 1.3);
    for (const s of [-1, 1]) {
      const e = P(s * (L / 2 + 2), 0, 0);
      rocher(c, e[0], e[2], -0.4, t - 0.1, 4.2, 50 + s);
      for (const v of [-1.5, 1.5]) {
        const q = P(s * (L / 2 - 0.5), 0, v);
        c.boite('pierre', q[0], q[2], a, -0.6, 0.6, t - 6, t + 6.2, -0.5, 0.5);
      }
      const q = P(s * (L / 2 - 0.5), 0, 0);
      c.boite('pierre', q[0], q[2], a, -0.75, 0.75, t + 5.2, t + 6.4, -2, 2);
      for (const v of [-1.35, 1.35]) {
        c.boite('ferVert', mx, mz, a, (s < 0 ? -L / 2 : 0), (s < 0 ? 0 : L / 2), t + 1, t + 1.08, v - 0.03, v + 0.03);
        for (let i = 0; i < 16; i++) {
          const [u0, u1] = [s * (i / 16) * (L / 2), s * ((i + 1) / 16) * (L / 2)];
          const f = (u) => t + 1.1 + 4.6 * (u / (L / 2)) ** 2;
          const pts = [P(u0, f(u0) - 0.07, v), P(u1, f(u1) - 0.07, v), P(u1, f(u1) + 0.07, v), P(u0, f(u0) + 0.07, v)];
          c.poly('fer', pts);
          c.poly('fer', [...pts].reverse());
          const w = P(u1, 0, v);
          c.boite('d-fer', w[0], w[2], a, -0.025, 0.025, t, f(u1), -0.025, 0.025);
        }
      }
    }
  }

  // Pont des Suicidés : grande arche de maçonnerie, au sud de l'île
  {
    const [A, B] = [[2781, -1856], [2783, -1896]];
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const a = -Math.atan2(B[1] - A[1], B[0] - A[0]);
    const [mx, mz] = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
    const P = repere(mx, mz, a);
    const t = Math.max(9, sol(...A) + 0.6);
    const R = 9.6;
    const f = (u) => (Math.abs(u) < R ? 0.2 + (t - 2) * Math.sqrt(1 - (u / R) ** 2) : -0.4);
    const n = 40;
    for (let i = 0; i < n; i++) {
      const [u0, u1] = [-L / 2 + (i / n) * L, -L / 2 + ((i + 1) / n) * L];
      for (const s of [-1, 1]) {
        const q = [P(u0, f(u0), s * 2), P(u1, f(u1), s * 2), P(u1, t, s * 2), P(u0, t, s * 2)];
        const uv = [[u0 / 2.4, f(u0) / 2.4], [u1 / 2.4, f(u1) / 2.4], [u1 / 2.4, t / 2.4], [u0 / 2.4, t / 2.4]];
        c.poly('brique', s > 0 ? q : q.reverse(), s > 0 ? uv : uv.reverse());
      }
      if (Math.abs(u0) < R && Math.abs(u1) < R) c.poly('brique', [P(u0, f(u0), -2), P(u1, f(u1), -2), P(u1, f(u1), 2), P(u0, f(u0), 2)]);
    }
    c.boite('sol', mx, mz, a, -L / 2, L / 2, t - 0.1, t + 0.06, -2, 2);
    for (const v of [-2.05, 1.75]) c.boite('pierre', mx, mz, a, -L / 2, L / 2, t - 0.3, t + 1.05, v, v + 0.3);
  }
}

/* ------------------------------------------------------------ Père-Lachaise */

function pereLachaise(c) {
  // Crématorium néo-byzantin (Formigé, 1889) et portiques du columbarium
  const a = -Math.atan2(Math.sin(1.117), Math.cos(1.117));
  const [x, z] = [3731, 111];
  const y = sol(x, z) + 0.15;
  c.boite('pierre', x, z, a, -12.5, 12.5, y - 1.5, y + 10, -9, 9);
  c.boite('pierre', x, z, a, -8, 8, y - 1.5, y + 10.4, -12, 12);
  for (let k = 0; k < 7; k++) {
    for (const s of [-1, 1]) c.boite('noir', x, z, a, -11.5 + k * 3.5, -10.3 + k * 3.5, y + 2, y + 7.5, s * 9 - 0.06, s * 9 + 0.06);
    c.boite('marbre', x, z, a, -12.7, 12.7, y + 1.2 + k * 1.25, y + 1.4 + k * 1.25, -9.12, 9.12);
  }
  c.boite('marbre', x, z, a, -13, 13, y + 10, y + 10.7, -12.4, 12.4);
  c.tour('pierre', x, z, [[8.2, y + 10.5], [8.2, y + 14.5], [8.7, y + 14.7], [8.7, y + 15.2]], 24);
  for (let i = 0; i < 16; i++) {
    const t = (i / 16) * TAU;
    c.boite('vitre', x + Math.sin(t) * 8.2, z + Math.cos(t) * 8.2, t, -0.55, 0.55, y + 11.4, y + 13.9, -0.08, 0.12);
  }
  const dome = [];
  for (let i = 0; i <= 9; i++) dome.push([8.4 * Math.cos((i / 9) * 1.5), y + 15.2 + Math.sin((i / 9) * 1.5) * 8]);
  c.tour('bronze', x, z, dome, 24);
  c.tour('or', x, z, [[0.6, y + 23.1], [0.3, y + 24.4], [0, y + 25.2]], 8);
  for (const [u, v] of [[-10, -9], [10, -9], [10, 9], [-10, 9]]) {
    const p = repere(x, z, a)(u, 0, v);
    c.tour('pierre', p[0], p[2], [[1.9, y + 9], [1.9, y + 12.4], [2.1, y + 12.6], [1.5, y + 14], [0, y + 14.8]], 12);
  }
  for (const [cx, cz, L] of [[3750, 62, 58], [3772, 112, 52], [3690, 98, 52], [3712, 150, 58]]) {
    const b = L === 58 ? a : a + Math.PI / 2;
    arcades(c, cx, cz, b, L, 7, sol(cx, cz) - 0.6, 6.2, Math.round(L / 3.8));
  }
  // Chapelle de l'Est (Godde, 1820), au bout de la grande avenue
  {
    const [u, w] = [3503, 240];
    const h = sol(u, w) + 0.1;
    const b = -((152 * Math.PI) / 180);
    c.boite('pierre', u, w, b, -10.5, 10.5, h - 1.5, h + 9, -5.6, 5.6);
    c.boite('marbre', u, w, b, -10.9, 10.9, h + 9, h + 9.7, -6, 6);
    const P = repere(u, w, b);
    for (const s of [-1, 1]) {
      const f = [P(s * 10.9, h + 9.7, -6 * s), P(s * 10.9, h + 9.7, 6 * s), P(s * 10.9, h + 12.6, 0)];
      c.poly('pierre', f.reverse());
      const q = [P(-10.9, h + 9.7, s * 6), P(10.9, h + 9.7, s * 6), P(10.9, h + 12.6, 0), P(-10.9, h + 12.6, 0)];
      c.poly('ardoise', s > 0 ? q : q.reverse(), [[0, 0], [9, 0], [9, 3], [0, 3]]);
      c.boite('noir', u, w, b, s * 10.52 - 0.05, s * 10.52 + 0.05, h, h + 5.6, -1.4, 1.4);
    }
  }
  // Monument aux morts de Bartholomé, au pied de la colline
  {
    const [u, w] = [3432, 283];
    const h = sol(u, w);
    const b = Math.PI / 2 + 0.48;
    c.boite('pierre', u, w, b, -7, 7, h - 1, h + 3.4, -1.5, 1.5);
    c.boite('pierre', u, w, b, -3.6, 3.6, h + 3.4, h + 7.2, -1.3, 1.3);
    c.boite('noir', u, w, b, -0.9, 0.9, h + 3.6, h + 6.4, -1.36, 1.36);
  }
}

/* ------------------------------------------------------------ André-Citroën */

function verriereCitroen(c, x, z) {
  const a = -((30.5 * Math.PI) / 180);
  const y = sol(x, z) + 0.15;
  c.boite('marbre', x, z, a, -23.5, 23.5, y - 0.3, y + 0.6, -8.5, 8.5);
  c.boite('verriere', x, z, a, -22.5, 22.5, y + 0.6, y + 14.6, -7.5, 7.5, 3);
  c.boite('zinc', x, z, a, -23, 23, y + 14.6, y + 15.1, -8, 8);
  for (let u = -22.5; u <= 22.6; u += 5.625) {
    for (const v of [-7.9, 7.9]) c.boite('fer', x, z, a, u - 0.18, u + 0.18, y + 0.6, y + 14.6, v - 0.12, v + 0.12);
  }
  for (const h of [4, 7.5, 11]) for (const v of [-7.6, 7.6]) c.boite('fer', x, z, a, -22.6, 22.6, y + h, y + h + 0.12, v - 0.06, v + 0.06);
  for (let i = 0; i < 9; i++) {
    const p = repere(x, z, a)(-18 + i * 4.5, 0, (hasard(i) - 0.5) * 7);
    const h = 5 + hasard(i + x) * 6;
    c.tour('bois', p[0], p[2], [[0.2, y], [0.14, y + h]], 6);
    c.tour('haie', p[0], p[2], [[0.2, y + h - 1.6], [2, y + h - 0.6], [1.5, y + h + 0.8], [0, y + h + 1.4]], 7);
  }
}

function citroen(c) {
  verriereCitroen(c, -4962, 2553);
  verriereCitroen(c, -4993, 2609);
  // Le Ballon de Paris, captif au milieu de la grande pelouse
  const [x, z] = [-5085, 2505];
  const y = sol(x, z);
  const h = y + 62;
  const R = 11.2;
  const profil = [];
  for (let i = 0; i <= 14; i++) {
    const t = -Math.PI / 2 + (i / 14) * Math.PI;
    profil.push([Math.max(0, Math.cos(t) * R * (t < 0 ? 0.97 : 1)), h + Math.sin(t) * R * (t < 0 ? 1.12 : 1)]);
  }
  c.tour('blanc', x, z, profil, 28);
  c.tour('bleu', x, z, [[R * 1.006, h - 1.6], [R * 1.012, h], [R * 1.006, h + 1.6]], 28);
  c.tour('bois', x, z, [[2.9, h - 21], [2.9, h - 19.8], [2.2, h - 19.8], [2.2, h - 20.9], [2.9, h - 21]], 16);
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * TAU;
    const [px, pz] = [Math.sin(t), Math.cos(t)];
    const q = [[x + px * 2.6, h - 19.8, z + pz * 2.6], [x + px * 2.7, h - 19.8, z + pz * 2.7], [x + px * R * 0.72, h - 8.6, z + pz * R * 0.72], [x + px * R * 0.7, h - 8.6, z + pz * R * 0.7]];
    c.poly('fer', q);
    c.poly('fer', [...q].reverse());
  }
  c.boite('fer', x, z, 0, -0.05, 0.05, y, h - 20.5, -0.05, 0.05);
  c.tour('dur', x, z, [[12, y + 0.05], [12, y + 0.5], [0, y + 0.5]], 32);
}

/* -------------------------------------------- Chaises autour des bassins */

function chaises(d, x, z, r, n, rangs = 2) {
  d.chaises ??= [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hasard(i) * 0.03;
    const q = r + (i % rangs) * 1.8 + hasard(i + 0.5) * 1.6;
    d.chaises.push([(x + Math.sin(a) * q) * 10, (z + Math.cos(a) * q) * 10, (a + Math.PI + (hasard(i + 3) - 0.5) * 1.4) * 100]);
  }
}

/** Colonne votive et sa statue, sur les parterres du Luxembourg. */
function colonneVotive(c, x, z) {
  const y = sol(x, z) + 0.15;
  c.boite('marbre', x, z, 0, -0.9, 0.9, y - 0.2, y + 1.6, -0.9, 0.9);
  c.tour('marbre', x, z, [[0.6, y + 1.6], [0.45, y + 2], [0.38, y + 8.6], [0.62, y + 9.1], [0.62, y + 9.3], [0, y + 9.3]], 12);
  c.statue('marbre', x, y + 9.3, z, 1.9, 0);
}

export const REPERES = {
  buttes,
  perelachaise: pereLachaise,
  citroen,
  luxembourg(c, d) {
    chaises(d, -570, 1833, 34, 150);
    colonneVotive(c, -592, 1779);
    colonneVotive(c, -546, 1780);
    // Voiliers miniatures du Grand Bassin
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const [x, z] = [-570 + Math.cos(a) * (5 + i * 1.4), 1833 + Math.sin(a) * (5 + i * 1.3)];
      const y = sol(x, z) + 0.12;
      const P = repere(x, z, a);
      c.boite('d-bois', x, z, a, -0.42, 0.42, y, y + 0.14, -0.12, 0.12);
      const t = [P(-0.34, y + 0.2, 0), P(0.4, y + 0.2, 0), P(0.02, y + 1.15, 0)];
      const nom = ['d-blanc', 'd-rouge', 'd-jaune', 'd-bleu'][i % 4];
      c.poly(nom, t);
      c.poly(nom, [...t].reverse());
    }
    // Fontaine Médicis, au bout de son long bassin ombragé
    const [x, z] = [-413, 1706];
    const y = sol(x, z) + 0.1;
    c.boite('pierre', x, z, Math.PI / 2, -6.8, 6.8, y - 0.5, y + 8.4, -1.6, 1.6);
    c.boite('noir', x - 1.62, z, Math.PI / 2, -1.9, 1.9, y + 1.4, y + 5.8, -0.05, 0.05);
    for (const u of [-6, -2.7, 2.7, 6]) c.tour('marbre', x - 1.9, z + u, [[0.45, y], [0.36, y + 0.4], [0.33, y + 6.4], [0.52, y + 6.9]], 10);
    c.boite('marbre', x, z, Math.PI / 2, -7.2, 7.2, y + 7, y + 7.7, -2.5, 2);
    pavillon(c, 'pierre', x, z, Math.PI / 2, 4, 1.7, y + 8.4, 2.2, 0.2);
    c.statue('bronze', x - 2.4, y + 1.4, z, 2.6, -Math.PI / 2);
  },
  tuileries(c, d) {
    chaises(d, -1526, -125, 38, 120);
    chaises(d, -1149, 59, 26, 90);
    chaises(d, -1056, 32, 16, 40);
    chaises(d, -1113, 151, 16, 40);
    // Grille et piliers de la Concorde
    for (const s of [-1, 1]) {
      const a = 0.44;
      const [x, z] = [-1652 + s * 9 * Math.sin(a), -184 + s * 9 * Math.cos(a)];
      const y = sol(x, z);
      c.boite('pierre', x, z, -a, -1.8, 1.8, y, y + 6.4, -1.8, 1.8);
      c.boite('marbre', x, z, -a, -2.1, 2.1, y + 6.4, y + 7, -2.1, 2.1);
      c.statue('marbre', x, y + 7, z, 3.6, -1.1);
    }
  },
  palaisroyal(c, d) {
    const j = d.jets.length ? [d.jets[0] / 10, d.jets[1] / 10] : [-560, -160];
    chaises(d, j[0], j[1], 13, 60);
  },
};
