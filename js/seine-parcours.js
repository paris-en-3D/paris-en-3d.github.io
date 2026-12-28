import * as THREE from 'three';
import { gpsToMeters } from './paris-data.js';

/**
 * ============================================================================
 * PARCOURS DE LA CROISIÈRE, CALÉ PHRASE PAR PHRASE SUR LA VOIX OFF
 * - La voix n'est jamais modifiée : ce sont le bateau et le regard qui la suivent.
 * - Chaque chapitre donne, aux instants où une phrase commence (relevés sur les
 *   silences des enregistrements FR et EN), l'endroit où se trouve le bateau
 *   et ce que l'on regarde. Entre deux chapitres, une respiration musicale.
 * - Tracé en deux bras : pont Marie, tour de la pointe de l'île Saint-Louis,
 *   chevet et flanc sud de Notre-Dame (bras A) ; fondu sous le pont au Double ;
 *   puis Grand Bras, du pont au Change à Bir-Hakeim (bras B).
 * ============================================================================
 */

const g = (lat, lon) => {
  const p = gpsToMeters(lat, lon);
  return [p.x, p.z];
};

const BRAS_A = [
  [1092, 1296], [1050, 1254], [985, 1213], [908, 1171], [800, 1113], [689, 1062], [622, 1036], [580, 1046],
  [558, 1090], [560, 1140], [568, 1182], [583, 1228], [598, 1272], [588, 1322], [540, 1338], [478.6, 1321.8],
  [420, 1291], [365, 1259], [312, 1236], [251.8, 1201.4], [215, 1176],
];
const BRAS_B = [
  [172, 768], [131.2, 745.1], [70, 716], [-10, 696], [-95, 683], [-168, 653], [-227.2, 621.9], [-285, 594], [-360, 574],
  [-450, 566], [-543.1, 549.5], [-640, 524], [-734, 499],
  g(48.85943, 2.33254), g(48.86007, 2.33012), g(48.86076, 2.32802), g(48.86149, 2.32597),
  g(48.86214, 2.32385), g(48.86274, 2.32171), g(48.8634, 2.3196), g(48.86381, 2.31765), g(48.86374, 2.3156),
  g(48.86369, 2.31359), g(48.86363, 2.31125), g(48.86363, 2.30889), g(48.86359, 2.30653), g(48.86354, 2.30416),
  g(48.86353, 2.30179), g(48.86322, 2.29886), g(48.86249, 2.29634), g(48.86148, 2.29405), g(48.86004, 2.29211),
  g(48.85872, 2.29041), g(48.85738, 2.28885), g(48.85614, 2.28714), g(48.85485, 2.28538), g(48.8538, 2.28395),
];

// Ce que l'on regarde (x, hauteur, z, champ de l'objectif si l'on se rapproche)
const CIBLES = {
  hotelsStLouis: [905, 10, 1232],
  notreDame: [345, 40, 1113],
  chevet: [385, 26, 1118],
  flancSud: [330, 30, 1108],
  conciergerie: [38, 21, 762],
  pontNeuf: [-232, 7, 628],
  louvre: [-690, 15, 380],
  institut: [-592, 21, 686],
  bouquinistes: [-1035, 3, 470],
  orsay: [-1335, 17, 352],
  horloge: [-1400, 24, 330],
  concorde: [-1755, 14, -215, 44],
  bourbon: [-1938, 13, 160],
  pontAlexandre: [-2301, 11, -27],
  grandPalais: [-2375, 25, -235],
  invalides: [-2377, 46, 923, 30],
  zouave: [-3145, 3.4, -36.6, 30],
  eiffel: [-3695, 135, 559],
  trocadero: [-4120, 26, 165],
};

const V = (x, z) => ({ x, z });
/**
 * lieux : [instant FR, instant EN, point du fleuve] ; un nombre à la place du point = mètres par rapport à `repere`
 * vues  : [instant FR, instant EN, cible]. 'avant' = dans l'axe du bateau.
 * apres : respiration musicale : durée visée (s) et vues, en fraction de cette durée.
 */
const CHAPITRES = [
  { // pont Marie
    repere: V(908, 1171),
    lieux: [[0, 0, -128], [12.3, 14.2, 0], [20.2, 23.1, 84]],
    vues: [[0, 0, 'avant'], [5.9, 6.7, 'hotelsStLouis'], [10.2, 12.0, 'avant']],
    duree: 22,
    apres: [[0.5, 'notreDame']],
  },
  { // chevet de Notre-Dame
    repere: V(568, 1182),
    lieux: [[0, 0, -84], [5.2, 6.4, 0], [9.1, 12.2, 50], [12.7, 16.6, 90], [16.5, 20.4, 128], [21.8, 26.2, 190]],
    vues: [[0, 0, 'notreDame'], [15.4, 18.6, 'chevet']],
    duree: 25,
    apres: [[0.12, 'flancSud'], [0.72, 'avant']],
  },
  { // Conciergerie puis Pont-Neuf
    repere: V(131.2, 745.1),
    lieux: [[0, 0, 12], [9.3, 10.5, 118], [21.9, 25.3, 262]],
    vues: [[0, 0, 'conciergerie'], [10.6, 11.6, 'pontNeuf']],
    duree: 18,
    apres: [[0.1, 'avant']],
  },
  { // Louvre, Institut, pont des Arts
    repere: V(-543.1, 549.5),
    lieux: [[0, 0, -148], [8.3, 9.9, -78], [17.4, 17.6, 0], [21.8, 23.4, 44]],
    vues: [[0, 0, 'louvre'], [9.2, 10.2, 'institut'], [14.2, 15.0, 'avant']],
    duree: 28,
    apres: [],
  },
  { // bouquinistes puis Orsay
    repere: V(-1103.7, 363.3),
    lieux: [[0, 0, -128], [7.9, 8.5, -28], [22.1, 24.2, 178]],
    vues: [[0, 0, 'bouquinistes'], [8.6, 9.2, 'orsay'], [13.5, 14.8, 'horloge']],
    duree: 31,
    apres: [[0.08, 'orsay'], [0.3, 'avant']],
  },
  { // Concorde
    repere: V(-1859, 2.7),
    lieux: [[0, 0, -118], [7.1, 8.1, -56], [12.7, 14.3, 0], [18, 20.4, 68], [21, 24.4, 108]],
    vues: [[0, 0, 'avant'], [7.6, 8.8, 'concorde'], [14.4, 16.2, 'bourbon']],
    duree: 15,
    apres: [[0.15, 'pontAlexandre']],
  },
  { // Alexandre-III, Grand Palais, Invalides
    repere: V(-2301, -27),
    lieux: [[0, 0, -165], [10.1, 13.1, -72], [15.0, 17.4, 0], [22.4, 25.5, 92]],
    vues: [[0, 0, 'pontAlexandre'], [11.2, 14.3, 'grandPalais'], [17.7, 20.4, 'invalides']],
    duree: 45,
    apres: [[0.06, 'avant'], [0.5, 'eiffel']],
  },
  { // Alma, tour Eiffel, Bir-Hakeim
    repere: V(-3163.8, -6.9),
    lieux: [[0, 0, -96], [5.4, 5.9, -14], [7.8, 9.2, 24], [13.6, 16.5, 100]],
    vues: [[0, 0, 'zouave'], [5.4, 6.2, 'eiffel']],
    // La voix attend, dans un silence entre deux phrases, que l'on arrive à Bir-Hakeim
    attente: { t: [13.62, 16.48], duree: 68, vues: [[0.03, 'eiffel'], [0.24, 'trocadero'], [0.36, 'eiffel'], [0.9, 'avant']] },
    repereFin: V(-4230, 805),
    // Le bateau ralentit et s'immobilise en amont du pont : son tablier est trop bas pour passer dessous
    lieuxFin: [[13.8, 16.65, -190], [19.0, 22.4, -142], [22, 25.2, -120]],
    vuesFin: [[13.8, 16.65, 'avant']],
    duree: 16,
    apres: [[0.42, 'eiffel']], // dernier panorama, tourné lentement
    fin: -78,
  },
];

function courbe(pts) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0.03, z)), false, 'centripetal', 0.5);
  c.arcLengthDivisions = 1200;
  return { c, L: c.getLength() };
}

export function createParcours(durations) {
  const A = courbe(BRAS_A);
  const B = courbe(BRAS_B);
  const bout = A.L + B.L;

  function pointAt(s, out) {
    return s < A.L ? A.c.getPointAt(Math.max(0, s) / A.L, out) : B.c.getPointAt(Math.min(1, (s - A.L) / B.L), out);
  }
  function tangentAt(s, out) {
    return s < A.L ? A.c.getTangentAt(Math.max(0, s) / A.L, out) : B.c.getTangentAt(Math.min(1, (s - A.L) / B.L), out);
  }
  /** Même bras que `s`, sans jamais franchir la coupure (regard vers l'avant, cap lissé) */
  function ahead(s, d) {
    return s < A.L ? Math.min(A.L - 0.01, s + d) : Math.min(bout, s + d);
  }

  const tmp = new THREE.Vector3();
  function nearest(p, bras) {
    const [k, off] = bras === 'A' ? [A, 0] : [B, A.L];
    let best = 0;
    let bd = Infinity;
    const n = Math.ceil(k.L / 2);
    for (let i = 0; i <= n; i++) {
      k.c.getPointAt(i / n, tmp);
      const d = (tmp.x - p.x) ** 2 + (tmp.z - p.z) ** 2;
      if (d < bd) { bd = d; best = i / n; }
    }
    return off + best * k.L;
  }

  // Fin du voyage : le bateau s'arrête là, le fleuve continue
  const derniere = CHAPITRES[CHAPITRES.length - 1];
  const total = nearest(derniere.repereFin, 'B') + derniere.fin;

  /** Horaire complet pour une langue : S(T), débuts de chapitre, regards */
  function buildTimeline(lang) {
    const L = lang === 'en' ? 1 : 0;
    const cles = []; // [T, s]
    const vues = []; // [T, cible]
    const ch = [];
    let T0 = 0;
    CHAPITRES.forEach((c, i) => {
      const s0 = nearest(c.repere, i < 2 ? 'A' : 'B');
      const voix = durations[i][lang] || durations[i].fr;
      const hold = c.attente ? { t: c.attente.t[L], duree: c.attente.duree } : null;
      c.lieux.forEach((k) => cles.push([T0 + k[L], s0 + k[2]]));
      c.vues.forEach((k) => vues.push([T0 + k[L], k[2]]));
      let fin = T0 + voix;
      if (hold) {
        const TH = T0 + hold.t;
        c.attente.vues.forEach(([f, v]) => vues.push([TH + f * hold.duree, v]));
        const s1 = nearest(c.repereFin, 'B');
        c.lieuxFin.forEach((k) => cles.push([T0 + hold.duree + k[L], s1 + k[2]]));
        c.vuesFin.forEach((k) => vues.push([T0 + hold.duree + k[L], k[2]]));
        fin += hold.duree;
        if (c.fin) cles.push([fin + c.duree, s1 + c.fin]);
      }
      c.apres.forEach(([f, v]) => vues.push([fin + f * c.duree, v]));
      ch.push({ T0, voix, fin, hold, s0: 0 });
      T0 = fin + c.duree;
    });
    // Interpolation monotone (Fritsch-Carlson) : vitesse continue, jamais de marche arrière
    const n = cles.length;
    const d = [];
    for (let i = 0; i < n - 1; i++) d.push((cles[i + 1][1] - cles[i][1]) / (cles[i + 1][0] - cles[i][0]));
    const m = [d[0]];
    for (let i = 1; i < n - 1; i++) {
      const h0 = cles[i][0] - cles[i - 1][0];
      const h1 = cles[i + 1][0] - cles[i][0];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m.push(d[i - 1] * d[i] <= 0 ? 0 : (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]));
    }
    m.push(0);
    const Tfin = cles[n - 1][0];
    function posAt(T) {
      const t = Math.min(Math.max(T, 0), Tfin);
      let i = 0;
      while (i < n - 2 && t > cles[i + 1][0]) i++;
      const h = cles[i + 1][0] - cles[i][0];
      const u = (t - cles[i][0]) / h;
      const u2 = u * u;
      const u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * cles[i][1] + (u3 - 2 * u2 + u) * h * m[i]
        + (-2 * u3 + 3 * u2) * cles[i + 1][1] + (u3 - u2) * h * m[i + 1];
    }
    function timeAt(s) {
      let a = 0;
      let b = Tfin;
      for (let k = 0; k < 40; k++) {
        const c = (a + b) / 2;
        if (posAt(c) < s) a = c; else b = c;
      }
      return (a + b) / 2;
    }
    ch.forEach((c) => { c.s0 = posAt(c.T0); });
    return reglerGlisses({ ch, vues, cles, Tfin, posAt, timeAt, Tcoupe: timeAt(A.L) });
  }

  const FONDU = 1.15;
  const REGARD_MAX = 0.52; // rad/s au plus fort du mouvement (30°/s)
  const dirAvant = new THREE.Vector3();
  function viser(cible, s, eye, out) {
    if (cible === 'avant') {
      pointAt(ahead(s, 95), dirAvant);
      // En bout de bras, le point visé reste devant le bateau
      if (Math.hypot(dirAvant.x - eye.x, dirAvant.z - eye.z) < 30) {
        tangentAt(ahead(s, 1), tmp);
        dirAvant.set(eye.x + tmp.x * 95, 0, eye.z + tmp.z * 95);
      }
      out.yaw = Math.atan2(dirAvant.x - eye.x, dirAvant.z - eye.z);
      out.pitch = 0.055;
      out.fov = 56;
      return out;
    }
    const [x, y, z, fov = 56] = CIBLES[cible];
    const dist = Math.hypot(x - eye.x, z - eye.z) || 1;
    out.yaw = Math.atan2(x - eye.x, z - eye.z);
    out.pitch = Math.min(0.40, Math.atan2(y - eye.y, dist));
    // On élargit le cadre au pied de la tour Eiffel
    out.fov = fov + THREE.MathUtils.smoothstep(out.pitch, 0.18, 0.40) * 12;
    return out;
  }

  const ecart = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const capA = (s) => {
    tangentAt(ahead(s, 10), tmp);
    return Math.atan2(tmp.x, tmp.z);
  };
  /** Durée de chaque mouvement de tête selon son angle : plus il est ample, plus il est lent */
  function reglerGlisses(tl) {
    const eye = new THREE.Vector3();
    tl.vues.forEach((v, i) => {
      if (!i) return;
      const s = tl.posAt(v[0] - 2);
      pointAt(s, eye);
      eye.y = 2.7;
      const cap = capA(s);
      const a = ecart(viser(tl.vues[i - 1][1], s, eye, va).yaw - cap);
      const b = ecart(viser(v[1], s, eye, va).yaw - cap);
      v[2] = THREE.MathUtils.clamp(Math.abs(b - a) * 1.875 / REGARD_MAX, 3.6, 9);
    });
    return tl;
  }

  const va = { yaw: 0, pitch: 0, fov: 56 };
  const vb = { yaw: 0, pitch: 0, fov: 56 };
  /** Direction du regard (cap absolu) à l'instant T : la cible suivante est atteinte quand la voix la nomme */
  function lookAt(tl, T, s, eye, out) {
    const v = tl.vues;
    let i = 0;
    while (i < v.length - 1 && T >= v[i + 1][0]) i++;
    viser(v[i][1], s, eye, va);
    out.yaw = va.yaw;
    out.pitch = va.pitch;
    out.fov = va.fov;
    const next = v[i + 1];
    // On ne tourne pas la tête vers l'autre bras avant la coupure
    if (next && !(T < tl.Tcoupe && next[0] > tl.Tcoupe)) {
      const glisse = Math.min(next[2], next[0] - v[i][0]);
      const k = (T - (next[0] - glisse)) / glisse;
      if (k > 0) {
        viser(next[1], s, eye, vb);
        const w = k * k * k * (k * (k * 6 - 15) + 10);
        // Toujours par l'avant du bateau, jamais par-dessus l'épaule
        const cap = capA(s);
        out.yaw = cap + THREE.MathUtils.lerp(ecart(va.yaw - cap), ecart(vb.yaw - cap), w);
        out.pitch += (vb.pitch - va.pitch) * w;
        out.fov += (vb.fov - va.fov) * w;
      }
    }
    return out;
  }

  return {
    total,
    coupe: A.L,
    pointAt,
    tangentAt,
    ahead,
    buildTimeline,
    lookAt,
    fondu: (tl, T) => 1 - THREE.MathUtils.smoothstep(Math.abs(T - tl.Tcoupe), 0.35, FONDU),
  };
}
