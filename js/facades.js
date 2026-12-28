import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getParisElevation } from './paris-data.js';

/**
 * ============================================================================
 * FAÇADES, TOITS, BOUTIQUES ET TERRASSES
 * data/paris-facades.bin (scripts/carte-ville/9_facades.py) donne pour chaque mur
 * l'époque réelle du bâtiment (BD TOPO, IGN), s'il longe une rue, une cour ou un voisin,
 * et la position des vraies boutiques (OpenStreetMap) et terrasses (Ville de Paris).
 * Les fenêtres sont choisies une à une dans un jeu d'images par la carte graphique :
 * aucun triangle de plus. Le relief (balcons, cheminées, stores, tables) n'est posé
 * qu'autour du visiteur.
 * ============================================================================
 */

const MAGIC = 0x31464c50; // 'PLF1'
export const KIND = { HAUSSMANN: 0, ANCIEN: 1, ENTRE_DEUX_GUERRES: 2, MODERNE: 3, RECENT: 4, MONUMENT: 5, HANGAR: 6 };
export const SIDE = { RUE: 0, COUR: 1, MITOYEN: 2, CACHE: 3 };

// Rez-de-chaussée, étage et travée, en mètres, par époque
const RDC = [4.1, 3.4, 3.8, 3.4, 3.8, 5, 4.5];
const FLOOR = [3.15, 2.75, 3.0, 2.8, 3.0, 9, 4.5];
const BAY = [2.7, 2.6, 3.1, 3.3, 3.4, 5, 5.5];

/** Nombre d'étages et de travées d'un pan de mur. */
export function wallGrid(kind, height, length) {
  return {
    floors: height < RDC[kind] + 1.8 ? 0 : Math.max(1, Math.round((height - RDC[kind]) / FLOOR[kind])),
    bays: length < 1.7 ? 0 : Math.max(1, Math.round(length / BAY[kind])),
  };
}

/** Étage du balcon filant haut : le dernier, ou l'avant-dernier. Même calcul que alea(graine, 3, 7) dans la façade. */
export function balconyFloor(seed, floors) {
  const fr = (v) => v - Math.floor(v);
  const p = [fr(seed * 0.1031), fr(3 * 0.1137), fr(7 * 0.0973)];
  const d = p[0] * (p[1] + 19.19) + p[1] * (p[2] + 19.19) + p[2] * (p[0] + 19.19);
  const [x, y, z] = p.map((v) => v + d);
  return floors - (fr((x + y) * z) < 0.4 ? 1 : 0);
}

export function parseFacades(buffer) {
  if (!buffer) return null;
  const [magic, vertCount, runBytes, shopCount, terraceCount, nameBytes] = new Uint32Array(buffer, 0, 6);
  if (magic !== MAGIC) throw new Error('Format paris-facades.bin invalide');
  const runs = new Uint8Array(buffer, 24, runBytes);
  const view = new DataView(buffer);
  let o = 24 + runBytes;
  const read = (n) => {
    const list = [];
    for (let i = 0; i < n; i++, o += 12) {
      list.push({
        x: view.getInt32(o, true) / 100,
        z: view.getInt32(o + 4, true) / 100,
        angle: view.getUint16(o + 8, true) / 10000,
        width: view.getUint8(o + 10) / 10,
        code: view.getUint8(o + 11),
      });
    }
    return list;
  };
  const shops = read(shopCount);
  const terraces = read(terraceCount);
  new TextDecoder().decode(new Uint8Array(buffer, o, nameBytes)).split('\n').forEach((name, i) => {
    if (shops[i]) shops[i].name = name;
  });
  return { vertCount, runs, shops, terraces };
}

// --- Images des fenêtres : 1 travée x 1 étage par image, opacité = vitre ------------------------

const S = 256;
const L = {
  FENETRE: 0, FENETRE_NOBLE: 1, BALCON: 2, VOLETS: 3, VOLETS_CLOS: 4, SIMPLE: 5, SIMPLE_VOLETS: 6, BRIQUE: 7, BANDEAU: 8,
  RECENT: 9, PIERRE: 10, ENDUIT: 11, RDC: 12, PORTE: 13, PORTE_SIMPLE: 14, RDC_VITRE: 15, LUCARNE: 16, ZINC: 17, TERRASSON: 18,
  VITRAIL: 19, HANGAR: 20, GRAVIER: 21,
};
const LAYERS = 22;

function drawLayers() {
  const data = new Uint8Array(S * S * 4 * LAYERS);
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  let glass = [];
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = (col, x, y, w, h) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const grain = (n, a) => {
    for (let i = 0; i < n; i++) box(rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(70,55,35,${a})`, rnd() * S, rnd() * S, 2 + rnd() * 9, 1 + rnd() * 3);
  };
  // Vitre avec rideaux et reflet du ciel
  const pane = (x, y, w, h, curtain = true) => {
    const k = g.createLinearGradient(0, y, 0, y + h);
    k.addColorStop(0, '#51606b');
    k.addColorStop(0.45, '#333e47');
    k.addColorStop(1, '#232b32');
    g.fillStyle = k;
    g.fillRect(x, y, w, h);
    if (curtain) {
      box('rgba(214,210,200,0.30)', x, y, w * 0.24, h);
      box('rgba(214,210,200,0.30)', x + w * 0.76, y, w * 0.24, h);
    }
    glass.push([x, y, w, h]);
  };
  // Croisée à deux vantaux
  const croisee = (x, y, w, h, rows, frame = '#e9e5db') => {
    box(frame, x, y, w, h);
    const pw = (w - 14) / 2;
    const ph = (h - 5 - rows * 4) / rows;
    for (let r = 0; r < rows; r++) {
      pane(x + 5, y + 5 + r * (ph + 4), pw, ph);
      pane(x + 9 + pw, y + 5 + r * (ph + 4), pw, ph);
    }
    box('rgba(20,18,15,0.45)', x, y, w, 5); // ombre du linteau
  };
  const grille = (x0, x1, y0, y1) => {
    box('#22252a', x0, y0, x1 - x0, 4);
    box('#22252a', x0, y1 - 4, x1 - x0, 4);
    box('#22252a', x0, y0 + 11, x1 - x0, 2);
    for (let x = x0 + 3; x < x1; x += 9) box('#22252a', x, y0, 2, y1 - y0);
    g.strokeStyle = '#22252a';
    g.lineWidth = 2;
    for (let x = x0 + 14; x < x1 - 8; x += 27) {
      g.beginPath();
      g.arc(x + 4, (y0 + y1) / 2 + 4, 8, 0, 7);
      g.stroke();
    }
  };
  const stone = (joints = 4) => {
    box('#e9e3d6', 0, 0, S, S);
    grain(260, 0.05);
    for (let r = 0; r < joints; r++) {
      const y = (r * S) / joints;
      box('rgba(105,90,68,0.20)', 0, y, S, 2);
      for (let x = r % 2 ? 0 : 64; x < S; x += 128) box('rgba(105,90,68,0.13)', x, y, 2, S / joints);
    }
  };
  const plaster = () => {
    box('#e7e1d5', 0, 0, S, S);
    grain(420, 0.045);
  };
  const cordon = () => { // bandeau d'étage et son ombre
    box('#f4efe4', 0, 246, S, 10);
    box('rgba(60,48,32,0.35)', 0, 0, S, 5);
  };
  const shutters = (x, w, y, h, col, dark) => {
    [x - w, x + 92].forEach((sx) => {
      box(col, sx, y, w, h);
      for (let k = y + 6; k < y + h - 4; k += 6) box(dark, sx + 4, k, w - 8, 2);
    });
  };
  const chambranle = (x, y, w, h) => {
    box('#f6f1e7', x - 11, y - 11, w + 22, h + 11);
    box('rgba(90,76,55,0.30)', x - 11, y - 11, 2, h + 11);
    box('rgba(90,76,55,0.30)', x + w + 9, y - 11, 2, h + 11);
  };

  const draw = {
    [L.FENETRE]() {
      stone(); cordon();
      chambranle(82, 48, 92, 192);
      croisee(82, 48, 92, 192, 3);
      grille(74, 182, 178, 238);
    },
    [L.FENETRE_NOBLE]() {
      stone(); cordon();
      chambranle(82, 48, 92, 192);
      box('#f8f4ea', 60, 20, 136, 14);
      box('rgba(60,48,32,0.35)', 60, 34, 136, 4);
      box('#efe8da', 64, 34, 12, 26);
      box('#efe8da', 180, 34, 12, 26);
      croisee(82, 48, 92, 192, 3);
      grille(74, 182, 178, 238);
    },
    [L.BALCON]() {
      stone(); cordon();
      chambranle(82, 40, 92, 204);
      croisee(82, 40, 92, 204, 3);
      box('rgba(60,48,32,0.25)', 0, 236, S, 10);
      grille(0, S, 172, 244);
    },
    [L.VOLETS]() {
      stone(); cordon();
      croisee(82, 48, 92, 192, 3);
      shutters(82, 44, 44, 198, '#d9d8d2', '#a9a9a4');
      grille(74, 182, 178, 238);
    },
    [L.VOLETS_CLOS]() {
      stone(); cordon();
      chambranle(82, 48, 92, 192);
      box('#d9d8d2', 82, 48, 92, 192);
      for (let k = 54; k < 236; k += 6) box('#a9a9a4', 87, k, 82, 2);
      box('#8f8f8b', 127, 48, 2, 192);
      grille(74, 182, 178, 238);
    },
    [L.SIMPLE]() {
      plaster();
      box('#f1ebdf', 78, 54, 100, 176);
      croisee(84, 60, 88, 164, 3);
      box('#f4efe4', 74, 224, 108, 9);
      box('rgba(60,48,32,0.25)', 74, 233, 108, 4);
    },
    [L.SIMPLE_VOLETS]() {
      plaster();
      croisee(82, 60, 92, 164, 3);
      shutters(82, 44, 56, 172, '#c3c4bd', '#93958f');
      box('#f4efe4', 74, 224, 108, 9);
      box('#2b2d30', 78, 186, 100, 3);
      box('#2b2d30', 78, 200, 100, 3);
    },
    [L.BRIQUE]() {
      box('#cfa58a', 0, 0, S, S);
      for (let y = 0; y < S; y += 8) {
        box('rgba(240,225,205,0.34)', 0, y, S, 1.5);
        for (let x = (y / 8) % 2 ? 0 : 10; x < S; x += 20) {
          box('rgba(240,225,205,0.25)', x, y, 1.5, 8);
          if (rnd() < 0.3) box('rgba(110,50,30,0.16)', x, y, 20, 8);
        }
      }
      box('#ece6d9', 48, 40, 160, 190);
      croisee(56, 48, 70, 176, 2, '#dedad0');
      croisee(130, 48, 70, 176, 2, '#dedad0');
      box('#ece6d9', 0, 244, S, 12);
      box('#33363a', 52, 196, 152, 4);
      box('#33363a', 52, 212, 152, 4);
    },
    [L.BANDEAU]() {
      box('#e4e1da', 0, 0, S, S);
      grain(200, 0.05);
      box('#c9c6bf', 0, 168, S, 88);
      box('rgba(40,36,30,0.30)', 0, 0, S, 4);
      box('#8d9296', 6, 44, 244, 124);
      pane(12, 50, 74, 112);
      pane(91, 50, 74, 112);
      pane(170, 50, 74, 112);
      box('rgba(20,18,15,0.4)', 6, 44, 244, 6);
    },
    [L.RECENT]() {
      box('#edeae4', 0, 0, S, S);
      grain(120, 0.035);
      box('#5a6066', 50, 24, 156, 222);
      pane(56, 30, 70, 210);
      pane(131, 30, 70, 210);
      box('rgba(150,170,180,0.55)', 30, 170, 196, 74);
      box('#6b7177', 30, 166, 196, 5);
      box('rgba(40,36,30,0.25)', 0, 250, S, 6);
    },
    [L.PIERRE]() { stone(); },
    [L.ENDUIT]() { plaster(); },
    [L.RDC]() {
      stone(5);
      for (let r = 0; r < 5; r++) box('rgba(80,66,46,0.35)', 0, r * 51.2, S, 5);
      croisee(80, 58, 96, 140, 2);
      for (let x = 84; x < 176; x += 13) box('#25282c', x, 56, 3, 144);
      box('#25282c', 80, 120, 96, 4);
      box('#cfc6b4', 0, 226, S, 30);
    },
    [L.PORTE]() {
      stone(5);
      for (let r = 0; r < 5; r++) box('rgba(80,66,46,0.35)', 0, r * 51.2, S, 5);
      box('#f4eee2', 44, 22, 168, 234);
      box('#2f4438', 58, 36, 140, 220);
      pane(64, 42, 128, 40, false);
      for (let x = 70; x < 190; x += 14) box('#1f2a24', x, 42, 2, 40);
      box('#1f2d25', 126, 84, 4, 172);
      [[68, 94], [136, 94]].forEach(([x]) => {
        box('#3e5748', x, 96, 52, 66);
        box('#3e5748', x, 174, 52, 66);
        box('rgba(0,0,0,0.25)', x, 96, 52, 3);
        box('rgba(0,0,0,0.25)', x, 174, 52, 3);
      });
      box('#c9a859', 119, 164, 5, 8);
      box('#c9a859', 132, 164, 5, 8);
    },
    [L.PORTE_SIMPLE]() {
      plaster();
      box('#efe8da', 78, 50, 100, 206);
      box('#4b3a2c', 86, 58, 84, 198);
      pane(94, 66, 68, 34, false);
      box('#5d4a39', 94, 110, 30, 60);
      box('#5d4a39', 132, 110, 30, 60);
      box('#5d4a39', 94, 182, 68, 58);
      box('#cfc6b4', 0, 232, 78, 24);
      box('#cfc6b4', 178, 232, 78, 24);
    },
    [L.RDC_VITRE]() {
      box('#d9d6cf', 0, 0, S, S);
      box('#4f555a', 14, 34, 228, 214);
      pane(20, 40, 104, 202, false);
      pane(130, 40, 106, 202, false);
      box('#a9a69f', 0, 248, S, 8);
    },
    [L.ZINC]() {
      box('#dfe3e6', 0, 0, S, S);
      grain(300, 0.05);
      for (let x = 0; x < S; x += 51.2) {
        box('rgba(50,60,70,0.42)', x, 0, 4, S);
        box('rgba(255,255,255,0.55)', x + 4, 0, 3, S);
      }
      box('rgba(50,60,70,0.4)', 0, 236, S, 5);
      box('#eef1f3', 0, 241, S, 15);
    },
    [L.LUCARNE]() {
      draw[L.ZINC]();
      box('#efe9dd', 74, 66, 108, 180);
      g.fillStyle = '#c4cace';
      g.beginPath();
      g.moveTo(62, 70);
      g.quadraticCurveTo(128, 6, 194, 70);
      g.fill();
      croisee(88, 82, 80, 150, 3);
      box('rgba(30,34,40,0.35)', 182, 74, 12, 172);
    },
    [L.TERRASSON]() {
      box('#e2e5e7', 0, 0, S, S);
      grain(420, 0.06);
      for (let x = 0; x < S; x += 32) {
        box('rgba(60,68,76,0.34)', x, 0, 2.5, S);
        box('rgba(255,255,255,0.45)', x + 2.5, 0, 2, S);
      }
      box('rgba(60,68,76,0.22)', 0, 0, S, 3);
    },
    [L.VITRAIL]() {
      stone(9);
      g.beginPath();
      g.moveTo(92, 220);
      g.lineTo(92, 90);
      g.quadraticCurveTo(92, 44, 128, 26);
      g.quadraticCurveTo(164, 44, 164, 90);
      g.lineTo(164, 220);
      g.closePath();
      g.fillStyle = '#39424e';
      g.fill();
      g.strokeStyle = '#f4eee2';
      g.lineWidth = 7;
      g.stroke();
      box('#e6dfd0', 126, 34, 4, 186);
    },
    [L.HANGAR]() {
      box('#dcdbd6', 0, 0, S, S);
      for (let x = 0; x < S; x += 16) box('rgba(60,64,68,0.13)', x, 0, 5, S);
      box('#777d82', 12, 30, 232, 62);
      for (let i = 0; i < 4; i++) pane(18 + i * 57, 36, 49, 50, false);
    },
    [L.GRAVIER]() {
      box('#d3d0c9', 0, 0, S, S);
      grain(2600, 0.09);
    },
  };
  for (let i = 0; i < LAYERS; i++) {
    glass = [];
    seed = 11 + i * 97;
    g.clearRect(0, 0, S, S);
    draw[i]();
    const px = g.getImageData(0, 0, S, S).data;
    for (let k = 3; k < px.length; k += 4) px[k] = 0;
    glass.forEach(([x, y, w, h]) => {
      for (let b = Math.round(y); b < y + h; b++) for (let a = Math.round(x); a < x + w; a++) px[(b * S + a) * 4 + 3] = 255;
    });
    // Barreaux et volets devant la vitre : pas de lumière au travers
    for (let k = 0; k < px.length; k += 4) if (px[k] < 42 && px[k + 1] < 48 && Math.abs(px[k] - px[k + 2]) < 9) px[k + 3] = 0;
    data.set(px, i * S * S * 4);
  }
  return data;
}

function arrayTexture(data, w, h, n) {
  const tex = new THREE.DataArrayTexture(data, w, h, n);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// --- Couleurs -----------------------------------------------------------------------------------

const lin = (list) => list.map((h) => new THREE.Color(h));
const WALL_TINTS = [
  lin([0xf3e7d0, 0xeadbc0, 0xf7eeda, 0xe0d2b9, 0xefe0c6, 0xd9ccb6, 0xf1e8d8, 0xe6d3b2]), // pierre de taille, plus ou moins patinée
  lin([0xf4ecdd, 0xeadfc9, 0xf2e3c6, 0xe4d8c6, 0xf0dcc0, 0xe9e4da, 0xdccbb0, 0xf3e6da]), // enduits anciens
  lin([0xf4e4d4, 0xe8d2be, 0xf6ead8, 0xdcc3ae, 0xf0d8c2, 0xe9dccb, 0xf2e0cc, 0xe0cdb8]), // brique et pierre
  lin([0xeae7e0, 0xdedad0, 0xf0ece2, 0xd2cfc8, 0xe6ddcc, 0xdfe0de, 0xefe6d6, 0xd8d3c6]), // béton, pierre agrafée
  lin([0xf2f0eb, 0xe5e2db, 0xf6f3ea, 0xd6d3cc, 0xeadfce, 0xdcdedf, 0xf4ead9, 0xcfc8bc]),
  lin([0xe9dfcb, 0xe2d6bf, 0xf0e7d5, 0xdacdb5]),
  lin([0xdcd9d2, 0xe8e2d5, 0xcfcdc8, 0xdcccb8]),
];
const ZINC = lin([0x8a949d, 0x7d8790, 0x97a1a9, 0x757f88, 0x8f979d, 0x838f9a]);
const ARDOISE = lin([0x5f666e, 0x6b7178]);
const TUILE = lin([0xa8775c, 0x97694f, 0xb58a6c]);
const TERRASSE = lin([0x9b9891, 0x8d8b86, 0xa8a49b]);

export function wallColor(kind, seed, out) {
  const list = WALL_TINTS[kind];
  const k = 0.93 + ((seed * 7) % 16) / 110;
  return out.copy(list[(seed >> 3) % list.length]).multiplyScalar(k);
}
export function roofColor(kind, seed) {
  if (kind === KIND.MODERNE || kind === KIND.RECENT || kind === KIND.HANGAR) return TERRASSE[seed % TERRASSE.length];
  if (kind === KIND.ANCIEN && seed % 10 < 3) return TUILE[seed % TUILE.length];
  if (kind === KIND.MONUMENT || seed % 10 === 9) return ARDOISE[seed % ARDOISE.length];
  return ZINC[seed % ZINC.length];
}
export const hasMansard = (kind) => kind <= KIND.ENTRE_DEUX_GUERRES || kind === KIND.MONUMENT;

// --- Matériaux ----------------------------------------------------------------------------------

const ATTR = '#include <common>\nattribute vec4 aFac;\nvarying vec2 vFacUv;\nflat varying vec4 vFac;';
const COMMON = /* glsl */ `#include <common>
  precision highp sampler2DArray;
  uniform sampler2DArray uFac;
  varying vec2 vFacUv;
  flat varying vec4 vFac;
  float vitre = 0.0;
  float allume = 0.0;
  vec3 lueur = vec3(1.0, 0.76, 0.44);
  float alea(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1137, 0.0973));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }`;

const WALL_MAP = /* glsl */ `
  {
    float etages = vFac.x;
    float haut = vFac.y * 0.5;
    int genre = int(vFac.z + 0.5) & 7;
    int cote = int(vFac.z + 0.5) >> 3;
    float graine = vFac.w;
    float rdc = genre == 0 ? 4.1 : genre == 1 ? 3.4 : genre == 2 ? 3.8 : genre == 3 ? 3.4 : genre == 4 ? 3.8 : genre == 5 ? 5.0 : 4.5;
    float h = vFacUv.y;
    if (etages < 0.5) rdc = max(haut, 2.8);
    float fh = etages < 0.5 ? rdc : max(2.0, (haut - rdc) / etages);
    float et = h < rdc ? 0.0 : min(etages, 1.0 + floor((h - rdc) / fh));
    float fy = h < rdc ? clamp(h / rdc, 0.0, 1.0) : clamp((h - rdc) / fh - (et - 1.0), 0.0, 1.0);
    float travee = floor(vFacUv.x);
    vec2 pas = vec2(vFacUv.x, h / fh);
    vec2 gx = dFdx(pas);
    vec2 gy = dFdy(pas);
    float grain = max(length(gx), length(gy));
    vec2 cell = vec2(fract(vFacUv.x), 1.0 - fy);
    float a = alea(vec3(travee, et, graine));
    float b = alea(vec3(graine, 3.0, 7.0));
    int base;
    int choix;
    if (genre == 0) {
      base = cote == 0 ? 0 : 5;
      choix = base;
      if (cote == 0) {
        if (etages > 3.5 && (et == 2.0 || et == etages - (b < 0.4 ? 1.0 : 0.0))) choix = 2;
        else if (b > 0.72) choix = a < 0.22 ? 4 : 3;
        else if (et == 1.0 || et == 3.0) choix = 1;
      }
    } else if (genre == 1) {
      base = 5;
      choix = b > 0.5 && cote == 0 ? 6 : 5;
    } else if (genre == 2) { base = b > 0.45 ? 7 : 0; choix = base; }
    else if (genre == 3) { base = 8; choix = 8; }
    else if (genre == 4) { base = b > 0.6 ? 8 : 9; choix = base; }
    else if (genre == 5) { base = 19; choix = 19; }
    else { base = 20; choix = 20; }
    if (et < 0.5 && genre < 5) {
      base = genre > 2 ? 15 : 12;
      choix = genre > 2 ? 15 : (mod(travee + graine, 6.0) == 2.0 && cote == 0) ? (genre == 1 ? 14 : 13) : genre == 1 ? 5 : 12;
    }
    if (cote >= 2 || vFacUv.x < 0.0) { base = genre == 1 || cote >= 2 ? 11 : 10; choix = base; }
    float loin = smoothstep(0.35, 0.8, grain);
    vec4 fac = textureGrad(uFac, vec3(cell, float(loin > 0.99 ? base : choix)), gx, gy);
    if (loin > 0.01 && loin < 0.99) fac = mix(fac, textureGrad(uFac, vec3(cell, float(base)), gx, gy), loin);
    vitre = fac.a;
    float c = alea(vec3(et, graine, travee + 41.0));
    allume = mix(step(c, 0.36) * (0.45 + 0.75 * a), 0.30, loin);
    lueur = mix(vec3(1.0, 0.50, 0.16), vec3(1.0, 0.74, 0.42), fract(c * 13.0));
    if (cote >= 2) allume = 0.0;
    fac.rgb *= mix(1.0, 0.72 + 0.5 * fract(a * 7.0), vitre * (1.0 - loin));
    // Pied de mur assombri, traces d'eau sous la corniche
    fac.rgb *= mix(0.70, 1.0, smoothstep(-0.4, 3.2, h)) * mix(0.90, 1.0, smoothstep(0.0, 1.6, haut - h));
    diffuseColor.rgb *= mix(fac.rgb, fac.rgb / max(vColor, vec3(0.2)), vitre);
  }`;

const ROOF_MAP = /* glsl */ `
  {
    int couche = int(vFac.x + 0.5);
    vec2 gx = dFdx(vFacUv);
    vec2 gy = dFdy(vFacUv);
    float travee = floor(vFacUv.x);
    vec4 fac = textureGrad(uFac, vec3(fract(vFacUv.x), vFac.y > 0.5 ? fract(vFacUv.y) : 1.0 - clamp(vFacUv.y, 0.0, 1.0), float(couche)), gx, gy);
    vitre = fac.a;
    float a = alea(vec3(travee, vFac.w, 5.0));
    float loin = smoothstep(0.35, 0.8, max(length(gx), length(gy)));
    allume = mix(step(a, 0.33) * (0.5 + a), 0.2, loin);
    diffuseColor.rgb *= mix(fac.rgb, fac.rgb / max(vColor, vec3(0.2)), vitre);
  }`;

const LIGHT = /* glsl */ `
  roughnessFactor = mix(roughnessFactor, 0.32, vitre);
  totalEmissiveRadiance *= vitre * allume * lueur;
  {
    // Le ciel se reflète dans les vitres vues de biais
    float biais = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
    totalEmissiveRadiance += uCielCol * vitre * (0.10 + 0.75 * biais);
  }`;

function citySurface(map, texture, key) {
  const patch = (shader) => {
    shader.uniforms.uFac = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', ATTR)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacUv = uv;\nvFac = aFac;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', COMMON)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${map}`)
      .replace('#include <emissivemap_fragment>', `${LIGHT}\n#include <emissivemap_fragment>`);
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.86 });
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.userData.surface = patch;
  mat.customProgramCacheKey = () => key;
  return mat;
}

export function createFacadeMaterials() {
  const texture = arrayTexture(drawLayers(), S, S, LAYERS);
  const walls = citySurface(WALL_MAP, texture, 'facades');
  const roofs = citySurface(ROOF_MAP, texture, 'toits');
  roofs.roughness = 0.62;
  roofs.metalness = 0.08;
  return { walls, roofs };
}
export const ROOF_LAYER = { LUCARNE: L.LUCARNE, ZINC: L.ZINC, TERRASSON: L.TERRASSON, GRAVIER: L.GRAVIER, ENDUIT: L.ENDUIT };

// --- Relief autour du visiteur ------------------------------------------------------------------

// Boutiques : [image, couleur de la devanture ou du store, store]
const SHOP_LOOK = [
  [0, [0x2f3b46, 0x5a2e2e, 0x33513f, 0x3a3632, 0x7a6a50, 0x274056], 0.35], // divers
  [1, [0x8a5a2b, 0xb98a4a, 0x6e2f28, 0x3f5a4a], 0.7], // boulangerie, pâtisserie
  [2, [0x2f7d4f, 0xe5e8e4], 0], // pharmacie
  [3, [0x7a1f22, 0x23402f, 0x2b3a55, 0x4a2e1c, 0x8c6a2b], 1], // café, bar
  [3, [0x6e1f24, 0x2d2a28, 0x274a3c, 0x33415a, 0x8a5b2a], 0.7], // restaurant
  [4, [0xb5432f, 0x2d3338, 0xc98a2b, 0x3d6b58], 0.4], // restauration rapide
  [4, [0x2d4f7c, 0x8c2f2f, 0x2f6d57, 0x4a4f55], 0], // banque
  [5, [0x3a3f46, 0x6b5a3c, 0x5a2a30], 0.6], // hôtel
  [5, [0x7a2027, 0x2c2c34], 0.5], // théâtre, cinéma
  [6, [0x3d6b45, 0x7a8f4a, 0x4c7a6a], 0.9], // fleurs, primeurs
  [4, [0x3f7a4a, 0x9c3a33, 0x2f5f8c], 0.2], // supérette
  [7, [0x2c4f46, 0x5c3a26, 0x2f3f5c, 0xa0782c], 0.3], // livres, journaux, art
  [0, [0xece7dd, 0x24262a, 0x59606a, 0xb7a48a, 0x3b2f3f], 0.15], // mode
  [6, [0x9c3330, 0x33617a, 0xc7a458], 0.7], // boucherie, fromager, poissonnier
  [0, [0xd8cfc6, 0x3b3f46, 0x9a7f8c, 0x5f8a8a], 0.1], // coiffure, beauté
  [7, [0x8c2a24], 0.5], // tabac
];
const SHOP_LAYERS = 8;

function drawShops() {
  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(W * H * 4 * SHOP_LAYERS);
  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const box = (col, x, y, w, h) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const goods = {
    0: () => { for (let x = 40; x < 460; x += 62) { box('#c8bfae', x, 118, 20, 82); box(['#7f8fa0', '#a86f5c', '#d8cdb8', '#5c6b58'][(x / 62) & 3], x - 4, 130, 28, 46); } },
    1: () => { for (let r = 0; r < 3; r++) for (let x = 26; x < 480; x += 17) box(['#c98b45', '#e0b26d', '#a8642f', '#e8cda0'][Math.floor(rnd() * 4)], x, 142 + r * 26, 13, 13); },
    2: () => { for (let r = 0; r < 4; r++) for (let x = 26; x < 480; x += 13) box(['#e8f0ec', '#8fc3a4', '#d6e4ee', '#5fa77f'][Math.floor(rnd() * 4)], x, 96 + r * 30, 10, 20); },
    3: () => { for (let x = 40; x < 470; x += 74) { box('#5b3d26', x, 176, 44, 6); box('#3f2a1a', x + 20, 182, 4, 34); box('#a8482f', x - 10, 166, 9, 50); g.fillStyle = '#ffdca0'; g.beginPath(); g.arc(x + 22, 92, 8, 0, 7); g.fill(); } },
    4: () => { box('#e9e6df', 20, 168, 470, 40); for (let x = 30; x < 470; x += 78) box(['#d9d4c8', '#b9c6cf', '#dcc7a5'][Math.floor(rnd() * 3)], x, 96, 62, 40); },
    5: () => { box('#6b4a30', 20, 170, 470, 46); for (let x = 60; x < 470; x += 120) { g.fillStyle = '#ffe2ae'; g.beginPath(); g.arc(x, 104, 13, 0, 7); g.fill(); } },
    6: () => { for (let r = 0; r < 4; r++) for (let x = 24; x < 482; x += 11) { g.fillStyle = ['#d8563f', '#e8b23a', '#6fa347', '#c43d6d', '#f0e2c8', '#7a4d9a'][Math.floor(rnd() * 6)]; g.beginPath(); g.arc(x + rnd() * 5, 146 + r * 20 + rnd() * 5, 7, 0, 7); g.fill(); } },
    7: () => { for (let r = 0; r < 4; r++) { for (let x = 24; x < 482; x += 7) box(['#a33f35', '#3f5f8a', '#d9c79a', '#476b4a', '#e6e0d2', '#c98a3a'][Math.floor(rnd() * 6)], x, 92 + r * 31 + rnd() * 5, 6, 22); box('#5b4630', 20, 117 + r * 31, 470, 4); } },
  };
  for (let i = 0; i < SHOP_LAYERS; i++) {
    const modern = i === 4 || i === 2;
    box('#ffffff', 0, 0, W, H); // teinté par la couleur de la boutique
    box('rgba(0,0,0,0.22)', 0, 52, W, 4);
    box('rgba(255,255,255,0.6)', 0, 4, W, 3);
    if (!modern) {
      for (let x = 14; x < W; x += 121) { box('rgba(0,0,0,0.20)', x, 216, 100, 3); box('rgba(0,0,0,0.20)', x, 242, 100, 3); }
    }
    const x0 = 12;
    const y0 = modern ? 60 : 64;
    const h = modern ? 184 : 148;
    const k = g.createLinearGradient(0, y0, 0, y0 + h);
    k.addColorStop(0, '#8a7a62');
    k.addColorStop(1, '#4c443a');
    g.fillStyle = k;
    g.fillRect(x0, y0, W - 24, h);
    goods[i]();
    // Porte et montants, de la couleur de la devanture
    const door = 206;
    box('#ffffff', door, y0, 8, H);
    box('#ffffff', door + 92, y0, 8, H);
    box('#8a7f70', door + 8, y0 + 8, 84, H - y0 - 34);
    box('#ffffff', door + 8, H - 26, 84, 26);
    box('#d9c07a', door + 78, 160, 4, 26);
    [120, 392].forEach((x) => box('#ffffff', x, y0, 6, h));
    const px = g.getImageData(0, 0, W, H).data;
    for (let b = 0; b < H; b++) {
      for (let a = 0; a < W; a++) {
        const n = (b * W + a) * 4;
        const inside = (a >= x0 && a < W - x0 && b >= y0 && b < y0 + h) || (a > door + 8 && a < door + 92 && b > y0 && b < H - 26);
        const frame = px[n] > 250 && px[n + 1] > 250 && px[n + 2] > 250;
        px[n + 3] = inside && !frame ? 255 : 0;
      }
    }
    data.set(px, i * W * H * 4);
  }
  return arrayTexture(data, W, H, SHOP_LAYERS);
}

function createShopMaterial() {
  const texture = drawShops();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0xffd9a0, emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.userData.surface = (shader) => {
    shader.uniforms.uFac = { value: texture };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aShop;\nflat varying vec2 vShop;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShop = aShop;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uFac;\nflat varying vec2 vShop;\nfloat vitre = 0.0;')
      .replace('#include <color_fragment>', /* glsl */ `
        {
          vec4 fac = texture(uFac, vec3(vUv.x, 1.0 - vUv.y, vShop.x));
          vitre = fac.a;
          diffuseColor.rgb = mix(fac.rgb * vColor, fac.rgb, vitre);
        }`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        roughnessFactor = mix(roughnessFactor, 0.32, vitre);
        totalEmissiveRadiance *= diffuseColor.rgb * vitre * vShop.y;
        {
          float biais = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), normal)), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += uCielCol * vitre * (0.08 + 0.7 * biais);
        }
        #include <emissivemap_fragment>`);
  };
  mat.customProgramCacheKey = () => 'boutiques';
  return mat;
}

function tinted(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo.index ? geo.toNonIndexed() : geo;
}
const boxAt = (w, h, d, x, y, z, hex) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);

function railingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 7);
  g.fillRect(0, 18, 256, 4);
  g.fillRect(0, 88, 256, 8);
  for (let x = 4; x < 256; x += 16) g.fillRect(x, 0, 4, 96);
  g.lineWidth = 4;
  for (let x = 14; x < 256; x += 32) {
    g.beginPath();
    g.arc(x, 55, 11, 0, 7);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

const CELL = 100;
function gridOf(list) {
  const grid = new Map();
  list.forEach((r) => {
    const key = `${Math.floor(r.x / CELL)},${Math.floor(r.z / CELL)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(r);
  });
  return (x, z, radius, visit) => {
    const n = Math.ceil(radius / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    // Du plus proche au plus lointain : si la place manque, ce sont les derniers qui sautent
    for (let ring = 0; ring <= n; ring++) {
      for (let a = -ring; a <= ring; a++) {
        for (let b = -ring; b <= ring; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== ring) continue;
          for (const r of grid.get(`${cx + a},${cz + b}`) || []) if (Math.hypot(r.x - x, r.z - z) < radius) visit(r);
        }
      }
    }
  };
}

// Portée du relief autour du visiteur, en mètres, selon le mode graphique
const REACH = {
  eco: { chimney: 350, shop: 350, balcony: 0, awning: 90, terrace: 60, sign: 30 },
  balanced: { chimney: 750, shop: 800, balcony: 130, awning: 220, terrace: 130, sign: 45 },
  ultra: { chimney: 1500, shop: 1100, balcony: 230, awning: 320, terrace: 200, sign: 60 },
};
const SIGN_COLS = 2;
const SIGN_ROWS = 16;

/** Balcons, cheminées, devantures, stores, enseignes et terrasses près de la caméra. */
export function createStreetLife({ scene, camera, perf, facades, relief }) {
  const group = new THREE.Group();
  group.name = 'FacadesRelief';
  scene.add(group);
  const o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  const color = new THREE.Color();

  function field(geo, mat, cap, name) {
    const mesh = new THREE.InstancedMesh(geo, mat, cap);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = name;
    group.add(mesh);
    return mesh;
  }
  const put = (mesh, x, y, z, angle, sx, sy, sz, tint) => {
    if (mesh.count >= mesh.instanceMatrix.count) return false;
    o.position.set(x, y, z);
    o.rotation.set(0, angle, 0);
    o.scale.set(sx, sy, sz);
    o.updateMatrix();
    mesh.setMatrixAt(mesh.count, o.matrix);
    if (tint) mesh.setColorAt(mesh.count, tint);
    mesh.count++;
    return true;
  };
  const done = (mesh) => {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
  };

  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  // Souche de cheminée : 1 m de haut, 0,7 m x 1 m, et ses mitrons de terre cuite
  const pots = [-0.36, -0.12, 0.12, 0.36].map((z) => tinted(new THREE.CylinderGeometry(0.1, 0.13, 0.24, 4, 1, true).translate(0, 1.12, z), 0xb4693f));
  const chimneys = field(mergeGeometries([boxAt(0.7, 1, 1, 0, 0.5, 0, 0xd8c7ad), ...pots]), plain, 9000, 'Cheminees');

  // Balcon d'une travée : dalle et garde-corps
  const slabs = field(mergeGeometries([boxAt(1, 0.16, 0.62, 0, -0.08, 0.31, 0xe9dfcc), boxAt(1, 0.1, 0.5, 0, -0.2, 0.25, 0xd9cdb8)]), plain, 5000, 'BalconsDalles');
  const railMat = new THREE.MeshStandardMaterial({ color: 0x1d2024, alphaMap: railingTexture(), transparent: true, depthWrite: false, alphaTest: 0.04, side: THREE.DoubleSide, roughness: 0.5 });
  const rails = field(new THREE.PlaneGeometry(1, 0.98).translate(0, 0.49, 0.58), railMat, 5000, 'BalconsGardeCorps');

  // Devantures
  const shopMat = createShopMaterial();
  const shopGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0.09);
  const shopFronts = field(shopGeo, shopMat, 9000, 'Boutiques');
  const shopAttr = new THREE.InstancedBufferAttribute(new Float32Array(9000 * 2), 2);
  shopGeo.setAttribute('aShop', shopAttr);

  // Stores bannes
  const awningGeo = new THREE.BufferGeometry();
  {
    const p = [];
    const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
    const [y0, y1, z1] = [0, -0.5, 1.25];
    quad([-0.5, y1, z1], [0.5, y1, z1], [0.5, y0, 0.1], [-0.5, y0, 0.1]);
    quad([-0.5, y1 - 0.24, z1], [0.5, y1 - 0.24, z1], [0.5, y1, z1], [-0.5, y1, z1]);
    awningGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    awningGeo.computeVertexNormals();
  }
  const awnings = field(awningGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), 2500, 'Stores');

  // Terrasse : un guéridon et deux chaises ; étalage : cageots colorés
  const chair = (x, s) => [
    boxAt(0.4, 0.04, 0.4, x, 0.45, 0, 0xb98d54),
    boxAt(0.04, 0.45, 0.38, x + s * 0.2, 0.68, 0, 0xa3402f),
    boxAt(0.36, 0.43, 0.03, x, 0.22, 0.16, 0x7a5a34),
    boxAt(0.36, 0.43, 0.03, x, 0.22, -0.16, 0x7a5a34),
  ];
  const tableGeo = mergeGeometries([
    tinted(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 10).translate(0, 0.73, 0), 0xdedad2),
    tinted(new THREE.CylinderGeometry(0.03, 0.2, 0.72, 5).translate(0, 0.36, 0), 0x25272a),
    ...chair(-0.52, -1), ...chair(0.52, 1),
  ]);
  const tables = field(tableGeo, plain, 2500, 'Terrasses');
  const stallGeo = mergeGeometries([
    boxAt(1, 0.7, 0.6, 0, 0.35, 0.3, 0x5c5346),
    ...[0xc9482f, 0xe0a02c, 0x6b9a3c, 0xd9702a].map((h, i) => boxAt(0.23, 0.14, 0.56, -0.375 + i * 0.25, 0.77, 0.3, h)),
  ]);
  const stalls = field(stallGeo, plain, 800, 'Etalages');

  // Enseignes : le vrai nom, écrit dans une grande image partagée
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 1024;
  signCanvas.height = 1024;
  const sg = signCanvas.getContext('2d');
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = 8;
  const signGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0, 0.13);
  const signCell = new THREE.InstancedBufferAttribute(new Float32Array(SIGN_COLS * SIGN_ROWS * 2), 2);
  signGeo.setAttribute('aCell', signCell);
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0, transparent: true, depthWrite: false, roughness: 0.7 });
  signMat.userData.surface = (shader) => {
    const cell = `* vec2(${(1 / SIGN_COLS).toFixed(5)}, ${(1 / SIGN_ROWS).toFixed(5)}) + aCell`;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCell;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = uv ${cell};\nvEmissiveMapUv = vMapUv;`);
  };
  signMat.customProgramCacheKey = () => 'enseignes';
  const signs = field(signGeo, signMat, SIGN_COLS * SIGN_ROWS, 'Enseignes');
  const slots = new Array(SIGN_COLS * SIGN_ROWS).fill(null);

  function writeSign(i, shop) {
    const w = 1024 / SIGN_COLS;
    const h = 1024 / SIGN_ROWS;
    const x = (i % SIGN_COLS) * w;
    const y = Math.floor(i / SIGN_COLS) * h;
    sg.clearRect(x, y, w, h);
    const light = color.set(shop.tint).getHSL({}).l > 0.55;
    sg.fillStyle = light ? '#26282c' : '#f6ecd2';
    const serif = shop.code === 1 || shop.code === 3 || shop.code === 4 || shop.code === 7;
    let size = 44;
    do sg.font = `600 ${size}px ${serif ? 'Cinzel, Georgia, serif' : 'Inter, Arial, sans-serif'}`;
    while (sg.measureText(shop.name).width > w - 24 && (size -= 3) > 14);
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';
    sg.fillText(shop.name, x + w / 2, y + h / 2, w - 16);
  }

  const shops = facades?.shops || [];
  shops.forEach((s, i) => {
    const [layer, tints, awning] = SHOP_LOOK[s.code] || SHOP_LOOK[0];
    const h = (i * 7919) % 1009;
    s.layer = layer;
    s.tint = tints[h % tints.length];
    s.awning = (h % 100) / 100 < awning;
    s.lit = 0.55 + (h % 7) * 0.1;
  });
  const terraces = facades?.terraces || [];
  const near = {
    chimney: gridOf(relief.chimneys), balcony: gridOf(relief.balconies), shop: gridOf(shops), terrace: gridOf(terraces),
  };
  const ground = (r) => (r.y ??= getParisElevation(r.x + Math.sin(r.angle), r.z + Math.cos(r.angle)) + 0.1);
  const seen = {};
  let quality = '';

  function moved(key, step) {
    const p = camera.position;
    const s = seen[key];
    if (s && Math.hypot(s.x - p.x, s.z - p.z) < step) return false;
    seen[key] = { x: p.x, z: p.z };
    return true;
  }

  // Une seule famille par image, pour ne jamais faire sauter l'affichage
  const jobs = [
    ['chimney', 60, (x, z, r) => {
      chimneys.count = 0;
      near.chimney(x, z, r, (c) => put(chimneys, c.x, c.y, c.z, c.angle, 1, c.h, c.len, color.setScalar(c.shade)));
      done(chimneys);
    }],
    ['shop', 50, (x, z, r) => {
      shopFronts.count = 0;
      near.shop(x, z, r, (s) => {
        const n = shopFronts.count;
        if (put(shopFronts, s.x, ground(s) - 0.12, s.z, s.angle, s.width, 3.42, 1, color.set(s.tint))) shopAttr.setXY(n, s.layer, s.lit);
      });
      shopAttr.needsUpdate = true;
      done(shopFronts);
    }],
    ['awning', 25, (x, z, r) => {
      awnings.count = 0;
      near.shop(x, z, r, (s) => s.awning && put(awnings, s.x, ground(s) + 2.75, s.z, s.angle, s.width - 0.2, 1, 1, color.set(s.tint).multiplyScalar(1.25)));
      done(awnings);
    }],
    ['balcony', 18, (x, z, r) => {
      slabs.count = 0;
      rails.count = 0;
      near.balcony(x, z, r, (b) => {
        for (let i = 0; i < b.bays; i++) {
          const t = (i + 0.5 - b.bays / 2) * b.step;
          const bx = b.x + Math.cos(b.angle) * t;
          const bz = b.z - Math.sin(b.angle) * t;
          for (const y of b.levels) {
            put(slabs, bx, y, bz, b.angle, b.step, 1, 1, b.tint);
            put(rails, bx, y, bz, b.angle, b.step, 1, 1);
          }
        }
      });
      done(slabs);
      done(rails);
    }],
    ['terrace', 18, (x, z, r) => {
      tables.count = 0;
      stalls.count = 0;
      near.terrace(x, z, r, (t) => {
        const depth = (t.code & 127) / 10;
        const y = ground(t);
        const [nx, nz] = [Math.sin(t.angle), Math.cos(t.angle)];
        if (t.code & 128) {
          put(stalls, t.x + nx * 0.12, y, t.z + nz * 0.12, t.angle, t.width, 1, Math.min(1.4, Math.max(0.7, depth)));
          return;
        }
        const cols = Math.max(1, Math.floor(t.width / 1.55));
        const rows = depth > 1.7 ? 2 : 1;
        for (let a = 0; a < cols; a++) {
          for (let b = 0; b < rows; b++) {
            const u = (a + 0.5 - cols / 2) * (t.width / cols);
            const v = 0.55 + b * 0.95;
            put(tables, t.x + nz * u + nx * v, y, t.z - nx * u + nz * v, t.angle, 1, 1, 1);
          }
        }
      });
      done(tables);
      done(stalls);
    }],
    ['sign', 6, (x, z, r) => {
      const wanted = [];
      if (camera.position.y - getParisElevation(x, z) < 40) near.shop(x, z, r, (s) => s.name && wanted.push(s));
      wanted.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      wanted.length = Math.min(wanted.length, slots.length);
      const keep = new Set(wanted);
      slots.forEach((s, i) => { if (s && !keep.has(s)) slots[i] = null; });
      const fresh = wanted.filter((s) => !slots.includes(s));
      fresh.forEach((s) => {
        const i = slots.indexOf(null);
        slots[i] = s;
        writeSign(i, s);
      });
      if (fresh.length) signTex.needsUpdate = true;
      signs.count = 0;
      slots.forEach((s, i) => {
        if (!s) return;
        signCell.setXY(signs.count, (i % SIGN_COLS) / SIGN_COLS, 1 - (Math.floor(i / SIGN_COLS) + 1) / SIGN_ROWS);
        const w = Math.min(s.width - 0.3, 5);
        put(signs, s.x, ground(s) + 2.95, s.z, s.angle, w, Math.min(0.62, w / 8), 1);
      });
      signCell.needsUpdate = true;
      done(signs);
    }],
  ];
  let turn = 0;

  function update(nightFactor) {
    const glow = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.75);
    shopMat.emissiveIntensity = glow * 1.15;
    signMat.emissiveIntensity = glow * 0.75;
    if (perf.getQuality() !== quality) {
      quality = perf.getQuality();
      for (const k in seen) delete seen[k];
    }
    const { x, y, z } = camera.position;
    const reach = REACH[quality];
    const low = y - 45;
    // Tout ce qui est au ras du sol disparaît vu de haut
    awnings.visible = tables.visible = stalls.visible = low < 160;
    slabs.visible = rails.visible = low < 160 && reach.balcony > 0;
    signs.visible = low < 60;
    for (let i = 0; i < jobs.length; i++) {
      const [key, step, run] = jobs[(turn + i) % jobs.length];
      if (reach[key] > 0 && moved(key, step)) {
        run(x, z, reach[key]);
        turn = (turn + i + 1) % jobs.length;
        return;
      }
    }
  }
  /** Tout reposer d'un coup, après un saut de la caméra (cadrages, contrôles). */
  function flush(nightFactor) {
    for (let i = 0; i < jobs.length; i++) update(nightFactor);
  }

  return { group, update, flush, shops, getStats: () => Object.fromEntries(group.children.map((m) => [m.name, m.count])) };
}
