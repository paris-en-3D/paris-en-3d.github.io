import * as THREE from 'three';
import { getParisElevation, distanceToPolyline } from './paris-data.js';
import { TRACES } from './temps-traces.js?v=20261230i';
import {
  arbres, carteSeine, champs, chemins, dansDisques, dansPoly, Filtre, ilots, lisEpoques, maisons, matieresVieillies, polygone, presSeine, solPeint, vieillis,
} from './temps-ville.js?v=20261230i';
import { Atelier, bateau, lePont, maisonsDePont, matieres, paris1420, paris1789, paris1889, PONTS_1420, PONTS_1789 } from './temps-lieux.js?v=20261230i';
import { installLampLight } from './nuit.js';

/**
 * ============================================================================
 * ASSEMBLAGE D'UNE ÉPOQUE : quels bâtiments d'aujourd'hui restent, et ce qui les remplace
 * On retire simplement les autres du rendu ; rien n'est détruit, le retour est immédiat.
 * ============================================================================
 */

// Centre et année du premier pont à cet endroit (0 : parti ou reconstruit au même endroit depuis toujours)
const PONTS = [
  [-258, 692, 1607], [-1090, 340, 1689], [-1133, 418, 1689], [137, 748, 1647], [265, 808, 1507], [407, 881, 1828], [424, 838, 1828], [429, 841, 1828], [690, 1063, 1834], [910, 1168, 1635], [947, 1515, 1876], [1145, 1425, 1876],
  [765, 1421, 1656], [568, 1182, 1634], [479, 1322, 1828], [254, 1198, 1634], [142, 1126, 1185], [-25, 1037, 1387], [-542, 545, 1804], [-886, 451, 1834], [-1455, 115, 1861], [-1859, 3, 1791], [-2301, -26, 1900], [-2531, -23, 1829],
  [-3170, -4, 1856], [-3156, -7, 1856], [-3516, 93, 1900], [-3871, 399, 1814], [-4184, 867, 1878], [-4748, 1459, 1827], [-5049, 1880, 1896], [-4480, 1180, 1900], [1538, 1814, 1807], [1483, 1840, 1905], [1491, 1853, 1905], [1542, 2047, 1996], [1764, 2317, 1996],
  [2172, 2815, 1832], [2193, 2827, 1832], [2451, 3103, 2006], [2359, 3174, 2006], [2638, 3388, 1882],
];

const RACINES = ['SaintEustacheRoot', 'TourEiffelMonument', 'ArcDeTriompheMonument', 'PalaisGarnier_Root', 'Monument_NotreDame', 'Monument_SacreCoeur_Montmartre', 'PantheonMonument', 'MuseeDuLouvreMonument', 'GrandPalaisMonument', 'CentrePompidouHD',
  'MuseeOrsayRoot', 'FondationLVMonument', 'FLV_Site', 'LaDefenseMonument', 'SaintSulpiceMonument', 'AvenueChampsElyseesCompletes', 'SeineBridgesAndQuaysGroup', 'SeineArches', 'PontAlexandreIII_HD', 'PontNeuf_HD', 'PontConcordeHD', 'PontRoyal_HD',
  'PetitPalaisGroup', 'HotelDeVilleBHV', 'GrandeMosquee', 'ParcMonceau', 'GrandsParcs', 'Banlieue', 'BoisReperes', 'MoulinRouge_HD', 'GaleriesLafayetteHDGroup', 'SeineLandmarksGroup', 'SeineAtmosphereGroup', 'VieParisienne', 'FacadesRelief', 'GrandMonumentBeacons3D', 'InvalidesMonument', 'TourSaintJacquesMonument', 'SaintGermainMonument', 'PalaisRoyalMonument', 'PlaceVosgesMonument', 'PortArsenal', 'Gares'];

const lgLouvre = (x, z) => {
  const [dx, dz] = [x + 599, z - 294];
  return [dx * 0.9323 + dz * 0.3616, -dx * 0.3616 + dz * 0.9323];
};

const EXPO = (x, z) => {
  const [dx, dz] = [x + 3694, z - 556];
  const u = (dx + dz) * 0.7071;
  return u > 55 && u < 832 && Math.abs(dx - dz) * 0.7071 < 262;
};
const HALLES = (x, z) => {
  const [dx, dz] = [x - 56, z - 172];
  return Math.abs(dx * 0.98 - dz * 0.199) < 160 && Math.abs(dx * 0.199 + dz * 0.98) < 66;
};
const INDUSTRIE = (x, z) => Math.hypot(x + 2345, z + 318) < 145;

/** Ce qui existe à chaque époque. garde : racine -> enfants gardés (null : tous) et filtre éventuel. */
const REGLES = {
  1420: {
    garde: { Monument_NotreDame: { enfants: ['NotreDame_Exterior', 'NotreDame_Interior'] }, SeineLandmarksGroup: { enfants: ['SeineLandmark_Conciergerie'] }, SaintGermainMonument: {} },
    statique: (x, z) => dansDisques([[2, 891, 26]], x, z),
    voirie: null,
    voitures: { types: ['charrette', 'cavalier'], passant: 'moyenage', voitures: 0.16, foule: 1.15 },
    lampes: 0,
  },
  1789: {
    garde: {
      Monument_NotreDame: { enfants: ['NotreDame_Exterior', 'NotreDame_Interior'] }, SaintEustacheRoot: { enfants: ['SaintEustacheExterior', 'SaintEustacheInterior'] },
      PantheonMonument: { enfants: ['PantheonExterior', 'PantheonInterior'] }, SaintSulpiceMonument: {},
      MuseeDuLouvreMonument: { enfants: ['LouvreExterior'], filtre: (x, z) => { const [a, b] = lgLouvre(x, z); return a > 58 || b > 120 || (a < -396 && (b < -100 || b > 115)); } },
      PontNeuf_HD: {}, PontRoyal_HD: {}, SeineLandmarksGroup: { enfants: ['SeineLandmark_Conciergerie', 'SeineLandmark_InstitutDeFrance'] }, SeineArches: { ponts: true }, GrandsParcs: {}, InvalidesMonument: {}, TourSaintJacquesMonument: {}, SaintGermainMonument: {}, PlaceVosgesMonument: {}, PalaisRoyalMonument: { enfants: ['PalaisRoyalPalais', 'PalaisRoyalCours'] },
    },
    parcs: ['tuileries', 'luxembourg', 'plantes', 'palaisroyal', 'vosges'],
    statique: (x, z) => dansDisques([[2, 891, 26], [-2377, 934, 270], [-578, 1778, 110], [1503, 865, 12], [-112, 44, 42], [-110, 1646, 62], [-622, 3002, 46], [-204, 715, 48], [3716, 1668, 130], [1843, -2313, 34], [-2077, -778, 60], [-278, -256, 12]], x, z)
      || (Math.hypot(x + 922, z - 3236) < 62 && Math.hypot(x + 922, z - 3236) > 14),
    voirie: 0x9b8f7c,
    voitures: { types: ['carrosse', 'charrette', 'cavalier'], passant: 'xviii', voitures: 0.42, foule: 1.1 },
    lampes: 0.22,
  },
  1889: {
    garde: {
      Monument_NotreDame: {}, SaintEustacheRoot: { enfants: ['SaintEustacheExterior', 'SaintEustacheInterior'] }, PantheonMonument: {}, SaintSulpiceMonument: {},
      TourEiffelMonument: { sans: ['EiffelJardins'] }, ArcDeTriompheMonument: { enfants: ['ArcDeTriompheArchitecture'] }, PalaisGarnier_Root: { enfants: ['Garnier_Exterior', 'Garnier_Interior'] },
      MuseeDuLouvreMonument: { enfants: ['LouvreExterior', 'LouvreEnvironment'], filtre: (x, z) => { const [a, b] = lgLouvre(x, z); return !(a > -150 && a < 5 && Math.abs(b) < 56); } },
      PontNeuf_HD: {}, PontRoyal_HD: {}, PontConcordeHD: {}, SeineLandmarksGroup: {}, SeineArches: { ponts: true }, PortArsenal: { enfants: ['ArsenalPort'] }, Gares: { enfants: ['GaresVoies', 'Gare_nord', 'Gare_est', 'Gare_lazare', 'Gare_austerlitz'] }, HotelDeVilleBHV: {}, MoulinRouge_HD: {}, GrandsParcs: {}, ParcMonceau: {}, InvalidesMonument: {}, TourSaintJacquesMonument: {}, SaintGermainMonument: {}, PlaceVosgesMonument: {}, PalaisRoyalMonument: { enfants: ['PalaisRoyalPalais', 'PalaisRoyalCours'] },
    },
    parcs: ['tuileries', 'luxembourg', 'plantes', 'palaisroyal', 'vosges', 'buttes', 'montsouris', 'batignolles', 'perelachaise', 'montmartre', 'montparnasse', 'invalides', 'saintjacques', 'saintgermain', 'champselysees', 'ranelagh', 'boulogne', 'vincennes'],
    monde: ['PlaceConcordeHD', 'OrangerieJeuDePaume'],
    statique: (x, z) => !dansDisques([[-4049, 188, 330], [-1690, 2368, 170], [2253, 3314, 260], [1865, 1212, 100], [849, 1590, 90], [-4886, 1212, 150], [3189, -3469, 560], [544, 320, 100], [-7966, -3225, 1500], [-2163, -252, 110], [-2400, -306, 160], [739, 2380, 70], [-951, -1156, 60], [-1351, 387, 110], [-139, -2591, 150]], x, z) && !EXPO(x, z),
    voirie: 0xb0a898,
    voitures: { types: ['fiacre', 'omnibus', 'charrette', 'cavalier'], passant: 'xix', voitures: 0.75, foule: 1.35 },
    lampes: 0.7,
  },
};

export function creeMonde({ scene, parisWorld, assets, parcs, cityLife, nuit, perf }) {
  const monde = scene.getObjectByName('ParisWorld1to1');
  const trouve = (n) => monde.children.find((c) => c.name === n);
  const eau = scene.getObjectByName('ParisOsmWater');
  const quais = scene.getObjectByName('ParisOsmQuayWalls');
  const sol = monde.children.find((c) => c.isMesh && c.geometry.type === 'PlaneGeometry') || monde.children[0];
  const { osmBldg } = parisWorld;
  let epoques = null;
  let surSeine = null;
  let axes = null;
  let actuel = null;
  const uTuile = { value: 0 };
  let vieux = null;

  async function prepare() {
    if (epoques) return;
    const r = await fetch('./data/paris-epoques.bin?v=20261230i');
    if (!r.ok) throw new Error(`paris-epoques.bin ${r.status}`);
    epoques = lisEpoques(await r.arrayBuffer());
    if (epoques.annees.length !== osmBldg.group.userData.immeubles.n) throw new Error('paris-epoques.bin ne correspond pas aux immeubles');
    surSeine = carteSeine(eau);
    axes = (scene.getObjectByName('ParisOsmStreets')?.userData.ponts || []).map((p) => {
      const m = p[p.length >> 1];
      const c = PONTS.reduce((a, b) => (Math.hypot(b[0] - m.x, b[1] - m.z) < Math.hypot(a[0] - m.x, a[1] - m.z) ? b : a));
      return { p, x: m.x, z: m.z, an: Math.hypot(c[0] - m.x, c[1] - m.z) < 60 ? c[2] : 0 };
    });
    vieux = matieresVieillies(osmBldg, uTuile);
  }

  /** La place devant le Grand Châtelet reste dégagée. */
  const sansPlace = (l) => { const r = []; for (let i = 0; i < l.length; i += 6) if (Math.hypot(l[i] - 162, l[i + 1] - 648) > 40) r.push(l[i], l[i + 1], l[i + 2], l[i + 3], l[i + 4], l[i + 5]); return r; };

  /** Un point au-dessus du fleuve n'existe que si son pont est déjà bâti. */
  function pontBati(x, z, an) {
    if (!surSeine(x, z)) return true;
    let mieux = 34;
    let annee = null;
    for (const a of axes) {
      if (Math.hypot(a.x - x, a.z - z) > 170) continue;
      for (const q of a.p) {
        const d = Math.hypot(q.x - x, q.z - z);
        if (d < mieux) { mieux = d; annee = a.an; }
      }
    }
    if (annee === null) {
      const c = PONTS.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a));
      annee = Math.hypot(c[0] - x, c[1] - z) < 95 ? c[2] : an < 1800 ? 9999 : 0;
    }
    return annee <= an;
  }

  // --- Règles des immeubles -----------------------------------------------------------------------
  const { ville1420, fermiers, marechaux, fill1789, faubourgs1420, boulevards } = TRACES;
  function regle(an) {
    if (an === 1789) {
      const vide = [[1140, -95, 136], [1700, 1100, 74], [172, 590, 36], [195, 645, 45], [-1741, -245, 150], [285, 600, 26], [-2345, -318, 330], [-960, 150, 150]];
      return (a, k, h, x, z, r) => {
        if (dansDisques(vide, x, z) || !dansPoly(fermiers, x, z)) return a && a < 1790 && Math.hypot(x, z) > 2000 ? [Math.min(h, 24), 1] : null;
        if (a && a < 1790) return [Math.min(h, 44), 1];
        const dense = dansPoly(fill1789, x, z);
        if (!dense && r > 0.42) return null;
        const v = dense ? 18 + ((r * 97) % 1) * 16 : 9 + ((r * 97) % 1) * 11;
        return [Math.round(Math.min(h, v)), 1];
      };
    }
    return (a, k, h, x, z, r) => {
      if (EXPO(x, z) || HALLES(x, z) || INDUSTRIE(x, z) || dansDisques([[-4150, 150, 230], [-1351, 387, 95], [-139, -2591, 60]], x, z)) return null;
      if (a && a <= 1889) return [Math.min(h, 50), k > 1 ? (k === 5 ? 5 : 0) : k];
      if (!a && k <= 1) return [Math.min(h, 44), k];
      if (dansPoly(fermiers, x, z)) return [Math.round(Math.min(h, 24 + ((r * 61) % 1) * 16)), r < 0.62 ? 0 : 1];
      if (r > 0.5) return null;
      return [Math.round(Math.min(h, 11 + ((r * 97) % 1) * 15)), 1];
    };
  }

  // --- Sols ---------------------------------------------------------------------------------------
  const MED = [[[366, -70], [556, -690], [900, -2300], [1300, -4300]], [[610, 40], [820, -640], [1500, -2300], [2800, -4100]], [[1265, 925], [1700, 1080], [2700, 1330], [6600, 1900]], [[-150, 1895], [-240, 3000], [-420, 4800], [-600, 7000]], [[-355, 190], [-1200, -160], [-2600, -760], [-4200, -1500], [-6200, -1900]], [[-442, 1060], [-1500, 1700], [-3200, 2800], [-5000, 4300]], [[285, 2050], [760, 2950], [1050, 4600], [1500, 7000]], [[-90, -455], [-300, -1500], [-400, -2500]], [[1310, -440], [2300, -1100], [3300, -1400]], [[-600, 1000], [-2400, 1250], [-3700, 1700]], [[565, 1745], [1700, 2700], [3000, 4300]]];
  function peintre(an) {
    const blocs = ilots(assets.buildingsBuf, an === 1420 ? (x, z) => dansPoly(ville1420, x, z) || faubourgs1420.some((f) => dansPoly(f, x, z)) : (x, z) => dansPoly(an === 1789 ? fermiers : marechaux, x, z));
    const bois = (g, pts) => { polygone(g, pts, '#46572f'); };
    const BOULOGNE = [[-7900, -900], [-6200, -1500], [-5600, -500], [-5700, 900], [-6400, 1700], [-7900, 1600], [-8500, 300]];
    const VINCENNES = [[4300, 2500], [6500, 1700], [8300, 2300], [8600, 4200], [6500, 4900], [4400, 4200]];
    return (g, k) => {
      const fin = k > 0.3;
      champs(g, k, an === 1889 ? ['#8f9460', '#a39a63', '#7f8d52', '#b3a670', '#8a9a5c', '#94885a'] : ['#8d9358', '#a99b5d', '#7c8b4c', '#bfae6b', '#6f8447', '#95804f', '#c2b277']);
      bois(g, BOULOGNE);
      bois(g, VINCENNES);
      if (an === 1420) {
        bois(g, [[2900, -1900], [4600, -1500], [4900, -200], [3600, 300], [3000, -700]]);
        polygone(g, [[700, -2200], [2300, -1700], [2200, -700], [1500, -700], [-900, -700], [-1600, -1200], [-700, -1500]], '#6d8a4a'); // marais drainés
        polygone(g, [[-1000, -2850], [100, -2850], [250, -2350], [-500, -2150], [-1100, -2300]], '#93964e'); // vignes de Montmartre
      }
      chemins(g, MED, '#c2ab80', an === 1420 ? 11 : 15);
      if (an === 1420) {
        faubourgs1420.forEach((f) => polygone(g, f, '#93855f'));
        polygone(g, ville1420, '#a28d6a');
        chemins(g, [ville1420.concat([ville1420[0]])], '#7f8450', 26);
        blocs.forEach((b, i) => polygone(g, b, ['#76844a', '#81894f', '#8f8456', '#6d7c43'][i % 4]));
        if (fin) { let s = 9; g.fillStyle = 'rgba(82,66,44,0.35)'; for (let i = 0; i < 5000; i++) { s = (s * 16807) % 2147483647; const x = -950 + (s % 2700); const z = -720 + ((s >> 8) % 2820); if (dansPoly(ville1420, x, z)) g.fillRect(x, z, 1 + (s % 5), 1 + ((s >> 4) % 4)); } }
        chemins(g, MED.map((c) => c.slice(0, 2)), '#b8a27c', 9);
      } else {
        polygone(g, an === 1789 ? fermiers : marechaux, an === 1789 ? '#8f9159' : '#a39878');
        if (an === 1789) { polygone(g, fill1789, '#a89a80'); chemins(g, [boulevards], '#b7a883', 40); }
        blocs.forEach((b, i) => polygone(g, b, ['#7f8a52', '#8b8f5b', '#97905f', '#75824b'][i % 4]));
        const sable = '#cbbb93';
        const vert = '#6f8a48';
        if (an === 1789) {
          polygone(g, [[-1640, -330], [-1880, -170], [-3560, -1010], [-3450, -1230]], vert);
          chemins(g, [[[-1741, -245], [-3658, -1156]]], sable, 46);
          polygone(g, [[-3560, 640], [-3790, 410], [-2960, 1290], [-3190, 1060]], sable);
          polygone(g, [[-3620, 800], [-3450, 640], [-2870, 1220], [-3040, 1390]], sable);
          polygone(g, [[-2480, 120], [-2230, 60], [-2210, 700], [-2470, 720]], vert);
        } else {
          polygone(g, [[-3830, 700], [-3550, 420], [-2920, 1050], [-3200, 1330]], sable);
          polygone(g, [[-4250, 210], [-4060, 30], [-3870, 260], [-4060, 440]], vert);
          polygone(g, [[-1640, -330], [-1880, -170], [-2700, -540], [-2560, -790]], vert);
          chemins(g, [marechaux.concat([marechaux[0]]).map(([x, z]) => { const L = Math.hypot(x + 150, z - 700); return [x + ((x + 150) / L) * 190, z + ((z - 700) / L) * 190]; })], '#8c9a56', 190);
        }
      }
    };
  }

  // --- Arbres -------------------------------------------------------------------------------------
  function plante(an, eco) {
    const l = [];
    let s = 77;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const libre = (x, z) => !surSeine(x, z) && distanceToPolyline(x, z, MED[0]) > 9;
    const zone = an === 1420 ? ville1420 : an === 1789 ? fermiers : marechaux;
    const n = eco ? 900 : 2600;
    // Bosquets et vergers dispersés dans la campagne
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283;
      const d = (an === 1889 ? 4600 : 900) + r() * r() * 5200;
      const x = 300 + Math.cos(a) * d * 1.25;
      const z = 700 + Math.sin(a) * d;
      if (dansPoly(zone, x, z) || !libre(x, z)) continue;
      const q = 1 + Math.floor(r() * 5);
      for (let j = 0; j < q; j++) l.push([x + (r() - 0.5) * 44, z + (r() - 0.5) * 44, 0.8 + r() * 0.7]);
    }
    const rang = (x0, z0, x1, z1, ec, pas = 11, e = 1) => {
      const L = Math.hypot(x1 - x0, z1 - z0);
      const [ux, uz] = [(x1 - x0) / L, (z1 - z0) / L];
      for (const o of ec) for (let t = pas / 2; t < L; t += pas) { const [x, z] = [x0 + ux * t - uz * o, z0 + uz * t + ux * o]; if (libre(x, z)) l.push([x, z, e]); }
    };
    if (an !== 1420) {
      for (let i = 0; i < boulevards.length - 1; i++) rang(...boulevards[i], ...boulevards[i + 1], [-12, 12], eco ? 18 : 11);
      rang(-1870, -305, -3560, -1110, an === 1789 ? [-52, -40, -28, 28, 40, 52] : [-30, -22, 22, 30], eco ? 20 : 12, 1.15);
      if (an === 1889) {
        rang(-3560, 690, -3150, 1100, [-128, 128], 13);
        fermiers.forEach((p, i) => { const q = fermiers[(i + 1) % fermiers.length]; if (!(p[0] > 2400 && q[0] < 2300) && p[0] > -3900) rang(...p, ...q, [-13, 13], eco ? 30 : 15); });
      }
    } else {
      for (let i = 0; i < (eco ? 300 : 900); i++) {
        const x = -900 + r() * 2600;
        const z = -700 + r() * 2800;
        if (dansPoly(ville1420, x, z) && libre(x, z) && dansJardin(x, z)) l.push([x, z, 0.75 + r() * 0.3]);
      }
    }
    return l;
  }
  // Un cœur d'îlot : loin de toute maison posée
  let grilleMaisons = null;
  function dansJardin(x, z) {
    if (!grilleMaisons) {
      grilleMaisons = new Set();
      const m = epoques.moyenage;
      for (let i = 0; i < m.length; i += 6) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) grilleMaisons.add(`${Math.round(m[i] / 6) + a},${Math.round(m[i + 1] / 6) + b}`);
    }
    return !grilleMaisons.has(`${Math.round(x / 6)},${Math.round(z / 6)}`) && !dansDisques([[1140, -95, 130], [359, 1159, 100], [-515, 367, 75], [1700, 1100, 80], [465, 750, 60]], x, z);
  }

  // --- Bateaux ------------------------------------------------------------------------------------
  function flotte(an, eco) {
    const modele = bateau(an);
    const L = [];
    const n = eco ? 6 : an === 1889 ? 14 : 18;
    const g = new THREE.Group();
    g.name = 'BateauxAnciens';
    for (let i = 0; i < n; i++) {
      const b = modele.clone();
      b.children.forEach((c) => { c.matrixAutoUpdate = true; });
      g.add(b);
      L.push({ b, s: (i / n + 0.013 * (i % 3)) % 1, v: (an === 1889 ? 3.2 : 0.9) * (i % 2 ? 1 : -1), e: i % 2 ? 1 : -1 });
    }
    return { g, L };
  }
  // Milieu du fleuve, mesuré sur la carte de l'eau
  let cours = null;
  function trajet() {
    if (cours) return cours;
    cours = [];
    const pts = [[2600, 3420], [2150, 2850], [1640, 2150], [1330, 1810], [1100, 1590], [930, 1530], [780, 1440], [640, 1330], [520, 1300], [400, 1260], [270, 1190], [145, 1120], [40, 1080], [-60, 1015], [-180, 890], [-330, 720], [-480, 590], [-880, 450], [-1350, 170], [-1860, 5], [-2300, -40], [-2900, -45], [-3350, 60], [-3800, 340], [-4250, 800], [-4650, 1320], [-5000, 1800], [-5200, 2300]];
    let long = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const [nx, nz] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
      for (let t = 0; t < d; t += 25) {
        const x = a[0] + ((b[0] - a[0]) * t) / d;
        const z = a[1] + ((b[1] - a[1]) * t) / d;
        let g = 0;
        let h = 0;
        let vu = surSeine(x, z);
        for (let k = 1; !vu && k < 60; k++) for (const q of [1, -1]) if (!vu && surSeine(x + nx * k * q, z + nz * k * q)) { g = k * q; vu = true; }
        if (!vu) continue;
        h = g;
        while (surSeine(x + nx * (h + 2), z + nz * (h + 2)) && h < 130) h += 2;
        while (surSeine(x + nx * (g - 2), z + nz * (g - 2)) && g > -130) g -= 2;
        const m = (g + h) / 2;
        cours.push({ x: x + nx * m, z: z + nz * m, w: (h - g) / 2, s: long + t });
      }
      long += d;
    }
    // Lissage
    for (let k = 0; k < 4; k++) for (let i = 1; i < cours.length - 1; i++) { cours[i].x = (cours[i - 1].x + cours[i].x * 2 + cours[i + 1].x) / 4; cours[i].z = (cours[i - 1].z + cours[i].z * 2 + cours[i + 1].z) / 4; }
    return cours;
  }

  // --- Construction et bascule ----------------------------------------------------------------------
  function construis(an) {
    const eco = perf.getQuality() === 'eco';
    const neuf = new THREE.Group();
    neuf.name = `Paris${an}`;
    const E = { an, neuf, filtre: new Filtre(), attributs: null, bateaux: null };

    const lot = (nom, f) => {
      const a = new Atelier(getParisElevation);
      f(a);
      neuf.add(a.fini(nom));
    };
    if (an === 1420) paris1420(lot);
    else if (an === 1789) paris1789(lot, { fermiers });
    else paris1889(lot, { marechaux });

    const habite = [];
    for (const p of an === 1420 ? PONTS_1420 : an === 1789 ? PONTS_1789 : []) {
      if (an === 1420) lot('Pont', (a) => lePont(a, ...p.a, p.w, { piles: p.bois ? 9 : 5, bois: p.bois }));
      if (p.n) habite.push(...maisonsDePont(...p.a, p.w, p.n));
      if (an === 1420 && !p.n) lot('Meuniers', (a) => { const [x0, z0, x1, z1] = p.a; for (let i = 0; i < 6; i++) { const t = (i + 0.7) / 6.4; a.pose(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(x1 - x0, z1 - z0), 0); a.boite('bois', 0, 3.4, 0, 8, 7, 12, 0x8a6a48); a.pignon('toit', 0, 10.4, 0, 12, 8, 4.5, 0x8a4a33, { mur: 'bois', murCol: 0x8a6a48, r: Math.PI / 2 }); a.rond('bois', 5.2, 0.4, 0, 0.3, 0.3, 0.3, 0x5a4028, { n: 6 }); for (let q = 0; q < 6; q++) a.boite('bois', 5.4, 2.2 + Math.cos(q) * 2.4, Math.sin(q) * 2.4, 1.2, 0.35, 0.9, 0x5a4028); } });
    }
    const med = (x, z, g) => [5.2 + (g % 5) * 1.15 + (g % 3) * 0.6, 3.2 + (g % 4) * 0.8];
    if (an === 1420) neuf.add(maisons(epoques.moyenage, { pignon: true, hauteur: med, part: eco ? 0.72 : 1 }).groupe);
    if (an === 1789) neuf.add(maisons(sansPlace(epoques.xviii), { pignon: false, hauteur: (x, z, g) => [9.5 + (g % 7) * 1.1, 3 + (g % 3) * 0.7] }).groupe);
    if (an === 1420) {
      // Le bourg entre le château et la muraille de Charles V
      const q = [];
      const w = (a, b) => [-599 + a * 0.9323 - b * 0.3616, 294 + a * 0.3616 + b * 0.9323];
      for (const [a, b0, b1] of [[-10, -190, -10], [-62, -185, 60], [-120, -180, 60], [-180, -170, 60], [-240, -160, 60]]) q.push(...maisonsDePont(...w(a, b0), ...w(a, b1), 19, Math.round((b1 - b0) / 6.6)));
      neuf.add(maisons(q, { pignon: true, hauteur: med, part: 0.86 }).groupe);
    }
    if (an === 1789) {
      // Le quartier qui occupait l'actuelle cour du Louvre, jusqu'à la place du Carrousel
      const q = [];
      const w = (a, b) => [-599 + a * 0.9323 - b * 0.3616, 294 + a * 0.3616 + b * 0.9323];
      for (const [a, b0, b1] of [[20, -165, 100], [-45, -160, 100], [-110, -155, 100], [-175, -150, 100], [-240, -150, 60]]) q.push(...maisonsDePont(...w(a, b0), ...w(a, b1), 22, Math.round((b1 - b0) / 7)));
      neuf.add(maisons(q, { pignon: false, hauteur: (x, z, g) => [9 + (g % 6), 3 + (g % 3) * 0.8] }).groupe);
    }
    if (habite.length) neuf.add(maisons(habite, { pignon: an === 1420, hauteur: (x, z, g) => [an === 1420 ? 8 + (g % 4) * 0.7 : 12.5 + (g % 3), 4], base: () => 3.6 }).groupe);
    neuf.add(arbres(plante(an, eco)));
    E.bateaux = flotte(an, eco);
    neuf.add(E.bateaux.g);
    installLampLight(neuf);

    if (an !== 1420) E.attributs = vieillis(osmBldg, epoques.annees, regle(an));
    return E;
  }

  const autresRacines = () => scene.children.filter((c) => RACINES.includes(c.name));

  function applique(E) {
    const { an, filtre } = E;
    const R = REGLES[an];
    E.scene = scene.children.slice();
    E.enfants = [];
    const restreint = (o, f) => {
      E.enfants.push([o, o.children.slice()]);
      const l = o.children.filter(f);
      o.children.length = 0;
      o.children.push(...l);
    };
    for (const o of autresRacines()) {
      const g = R.garde[o.name];
      if (!g) continue;
      if (g.enfants || g.sans) restreint(o, (c) => c.isLight || (g.enfants ? g.enfants.includes(c.name) : !g.sans.includes(c.name)));
      if (g.filtre) filtre.tout(o, g.filtre);
      if (g.ponts) filtre.tout(o, (x, z) => pontBati(x, z, an));
    }
    // Repère de Saint-Eustache au loin et autres petits objets sans nom : retirés
    const garde = (c) => (RACINES.includes(c.name) ? Boolean(R.garde[c.name]) : !(c.isMesh && !c.name && c.geometry.type !== 'SphereGeometry'));
    const l = scene.children.filter((c) => garde(c) && (an > 1800 || !c.name.startsWith('Reverberes')));
    scene.children.length = 0;
    scene.children.push(...l, E.neuf);
    E.neuf.parent = scene;

    const rues = trouve('ParisOsmStreets');
    const voirie = trouve('ParisVoirie');
    const statique = trouve('ParisStaticCityLandmarks');
    const gardes = new Set([sol, trouve('ParisOsmWaterGroup'), statique, ...(R.voirie ? [rues, voirie] : []), ...(an !== 1420 ? [osmBldg.group] : []), ...(R.monde || []).map(trouve)]);
    restreint(monde, (c) => gardes.has(c));
    filtre.tout(statique, R.statique);
    E.mats = [];
    const change = (m, mat) => { E.mats.push([m, m.material]); m.material = mat; };
    if (R.voirie) {
      const zone = an === 1789 ? fermiers : null;
      const ok = (x, z) => pontBati(x, z, an) && (!zone || dansPoly(zone, x, z)) && (an === 1889 ? !EXPO(x, z) && !HALLES(x, z) : !dansDisques([[1140, -95, 118], [1700, 1100, 60], [172, 590, 30], [-985, 145, 118]], x, z));
      filtre.tout(rues, ok);
      const pave = matierePave();
      voirie.children.forEach((m) => {
        if (!m.isMesh) return;
        // Le marquage au sol n'existe pas encore : seules les chaussées ont des couleurs par sommet
        if (!m.geometry.attributes.color) return;
        filtre.mesh(m, ok);
        change(m, pave[an]);
      });
      restreint(voirie, (m) => m.isMesh && Boolean(m.geometry.attributes.color));
      rues.children.forEach((m) => { if (m.name !== 'ParisOsmBridgeStone') change(m, pave[an]); });
    }
    if (an < 1800) {
      filtre.mesh(eau, (x, z) => presSeine(x, z));
      filtre.mesh(quais, (x, z) => presSeine(x, z));
      if (an === 1420) change(quais, matiereBerge());
    }
    if (E.attributs) {
      uTuile.value = an === 1789 ? 0.62 : 0;
      for (const t of osmBldg.group.userData.osmBuildingTiles) {
        for (const [m, a, mat] of [[t.wallsMesh, E.attributs.murs[t.id], vieux.murs], [t.roofsMesh, E.attributs.toits[t.id], vieux.toits]]) {
          if (!m) continue;
          m.geometry.setAttribute('aTemps', new THREE.BufferAttribute(a, 4));
          m.visible = true;
          change(m, mat);
        }
      }
    }
    if (an === 1889) {
      scene.getObjectByName('TourEiffelMonument')?.traverse((m) => {
        if (m.isMesh && m.material?.map && m.material.metalness > 0.2 && m.material.color?.getHex() === 0xffffff && !E.mats.some((x) => x[0] === m)) {
          let r = E.rouges?.get(m.material);
          if (!r) {
            E.rouges ??= new Map();
            r = m.material.clone();
            r.color.setRGB(1.25, 0.62, 0.42);
            r.onBeforeCompile = m.material.onBeforeCompile;
            r.customProgramCacheKey = m.material.customProgramCacheKey;
            E.rouges.set(m.material, r);
          }
          change(m, r);
        }
      });
    }
    E.sol = solPeint(sol, peintre(an), perf.getQuality() === 'eco');
    installLampLight(monde);
    parcs.setEpoque((f) => R.parcs?.includes(f.bois ? f.id.split('_')[0] : f.id));
    cityLife.setEpoque({ ...R.voitures, permis: (x, z) => pontBati(x, z, an) && (an === 1889 || (an === 1789 ? dansPoly(fermiers, x, z) && !dansDisques([[1140, -95, 118], [1700, 1100, 62], [172, 590, 30]], x, z) : dansPoly(ville1420, x, z) && !dansDisques([[1140, -95, 118], [1700, 1100, 62], [172, 590, 34], [-515, 367, 74]], x, z))) });
    nuit.setLampes?.(R.lampes);
    actuel = E;
  }

  function retire() {
    const E = actuel;
    if (!E) return;
    const ajouts = scene.children.filter((c) => c !== E.neuf && !E.scene.includes(c));
    scene.children.length = 0;
    scene.children.push(...E.scene, ...ajouts);
    E.enfants.reverse().forEach(([o, l]) => {
      const plus = o.children.filter((c) => !l.includes(c));
      o.children.length = 0;
      o.children.push(...l, ...plus);
    });
    E.mats.reverse().forEach(([m, mat]) => { m.material = mat; });
    if (E.attributs) osmBldg.group.userData.osmBuildingTiles.forEach((t) => [t.wallsMesh, t.roofsMesh].forEach((m) => m?.geometry.deleteAttribute('aTemps')));
    E.filtre.rends();
    E.sol.rends();
    parcs.setEpoque(null);
    cityLife.setEpoque(null);
    nuit.setLampes?.(1);
    actuel = null;
  }

  let pave = null;
  function matierePave() {
    if (pave) return pave;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#6d665b';
    g.fillRect(0, 0, 256, 256);
    let s = 3;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let y = 0; y < 16; y++) for (let x = -1; x < 12; x++) {
      const v = 150 + r() * 90;
      g.fillStyle = `rgb(${v | 0},${(v * 0.98) | 0},${(v * 0.94) | 0})`;
      g.fillRect(x * 23.3 + (y % 2) * 11.6 + 1, y * 16 + 1, 21.3, 14);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2.4, 2.4);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    const fait = (hex, coul) => {
      const m = new THREE.MeshStandardMaterial({ map: t, color: hex, roughness: 0.94, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      m.userData.surface = (shader) => {
        // La couleur par sommet distingue chaussée, trottoir et pelouse
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color;\nvarying vec3 vZone;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZone = color;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vZone;').replace('#include <color_fragment>', `#include <color_fragment>\n${coul}`);
      };
      m.customProgramCacheKey = () => `pave-${hex}`;
      return m;
    };
    pave = {
      1789: fait(0x9b8f7c, 'if (vZone.g > vZone.b * 2.0) diffuseColor.rgb = vec3(0.16, 0.24, 0.07);'),
      1889: fait(0x8d877d, 'if (vZone.g > vZone.b * 2.0) diffuseColor.rgb = vec3(0.16, 0.24, 0.07); else if (vZone.r > 0.25) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.39, 0.33), 0.75);'),
    };
    return pave;
  }
  let berge = null;
  function matiereBerge() {
    berge ??= new THREE.MeshStandardMaterial({ color: 0x86795a, roughness: 1, side: THREE.DoubleSide });
    return berge;
  }

  function jette(E) {
    E.neuf.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.dispose?.(); } });
    E.rouges?.forEach((m) => m.dispose());
    E.attributs = null;
  }

  let dernier = null; // époque gardée en mémoire pour comparer avec aujourd'hui
  let temps = 0;
  const P = new THREE.Vector3();
  return {
    prepare,
    /** an : 1420, 1789, 1889, ou null pour aujourd'hui. */
    va(an) {
      if (actuel?.an === an) return;
      retire();
      if (an === null) return;
      if (dernier?.an !== an || dernier.eco !== (perf.getQuality() === 'eco')) {
        if (dernier) jette(dernier);
        dernier = construis(an);
        dernier.eco = perf.getQuality() === 'eco';
      }
      applique(dernier);
    },
    /** Libère la mémoire à la sortie du mode. */
    oublie() {
      if (actuel) return;
      if (dernier) jette(dernier);
      dernier = null;
    },
    get an() { return actuel?.an ?? null; },
    pontBati,
    update(dt, nf) {
      if (!actuel) return;
      temps += dt;
      const m = matieres();
      const allume = THREE.MathUtils.smoothstep(nf, 0.35, 0.8);
      m.verre.emissiveIntensity = allume * (actuel.an === 1889 ? 0.85 : 0.35);
      actuel.neuf.traverse((o) => { if (o.name === 'MaisonsAnciennes') o.children.forEach((c) => { c.material.emissiveIntensity = allume * 0.9; }); });
      vieux.murs.emissiveIntensity = osmBldg.matWalls.emissiveIntensity * (actuel.an === 1789 ? 0.5 : 0.85);
      vieux.toits.emissiveIntensity = osmBldg.matRoofs.emissiveIntensity * 0.6;
      const T = trajet();
      const fin = T[T.length - 1].s;
      for (const b of actuel.bateaux.L) {
        b.s = (b.s + (b.v * Math.min(dt, 0.1)) / fin + 1) % 1;
        const d = b.s * fin;
        let i = Math.min(T.length - 2, Math.max(0, Math.floor((d / fin) * (T.length - 1))));
        while (i > 0 && T[i].s > d) i--;
        while (i < T.length - 2 && T[i + 1].s < d) i++;
        const [p, q] = [T[i], T[i + 1]];
        const t = Math.min(1, Math.max(0, (d - p.s) / (q.s - p.s || 1)));
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        const e = b.e * Math.min(p.w * 0.45, 24);
        P.set(p.x + (q.x - p.x) * t + Math.cos(yaw) * e, 0.02 + Math.sin(temps * 1.3 + b.s * 90) * 0.06, p.z + (q.z - p.z) * t - Math.sin(yaw) * e);
        b.b.position.copy(P);
        const cible = b.v > 0 ? yaw : yaw + Math.PI;
        b.b.rotation.y += Math.atan2(Math.sin(cible - b.b.rotation.y), Math.cos(cible - b.b.rotation.y)) * Math.min(1, dt * 1.5 + (b.pret ? 0 : 1));
        b.pret = true;
      }
    },
  };
}
