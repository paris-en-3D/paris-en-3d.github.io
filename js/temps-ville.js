import * as THREE from 'three';
import { getParisElevation, distanceToPolyline, SEINE_POINTS } from './paris-data.js';
import { KIND } from './facades.js';

/**
 * ============================================================================
 * LA VILLE À UNE AUTRE ÉPOQUE (voyage dans le temps)
 * data/paris-epoques.bin (scripts/carte-ville/20_epoques.py) : année de chaque immeuble (BD TOPO, IGN)
 * et maisons des quartiers disparus. Les immeubles trop récents sont abaissés, changés de style ou
 * retirés par la carte graphique : la géométrie d'aujourd'hui n'est jamais modifiée.
 * ============================================================================
 */

const MAGIC = 0x31454c50; // 'PLE1'

export function dansPoly(poly, x, z) {
  let d = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i];
    const [c, e] = poly[j];
    if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) d = !d;
  }
  return d;
}
export const dansDisques = (l, x, z) => l.some((d) => (x - d[0]) ** 2 + (z - d[1]) ** 2 < d[2] * d[2]);

export function lisEpoques(buf) {
  const [magic, n, na, nb] = new Uint32Array(buf, 0, 4);
  if (magic !== MAGIC) throw new Error('Format paris-epoques.bin invalide');
  const annees = new Uint8Array(buf, 16, n);
  let o = 16 + n + ((4 - (n % 4)) % 4);
  const v = new DataView(buf);
  const lit = (k) => {
    const l = new Float32Array(k * 6);
    for (let i = 0; i < k; i++, o += 8) l.set([v.getInt16(o, true) / 5, v.getInt16(o + 2, true) / 5, (v.getUint8(o + 4) / 256) * Math.PI * 2, v.getUint8(o + 5) / 20, v.getUint8(o + 6) / 10, v.getUint8(o + 7)], i * 6);
    return l;
  };
  return { annees, moyenage: lit(na), xviii: lit(nb) };
}

// --- Maisons étroites, pignon ou gouttière sur rue ----------------------------------------------

function textureMaisons() {
  const W = 1024;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  let s = 5;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rect = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  // Quatre façades de 256 px sur 512 px : v = 0 au sol, le haut sert au pignon
  for (let f = 0; f < 4; f++) {
    const x0 = f * 256;
    rect('#efe6d2', x0, 0, 256, 512);
    for (let i = 0; i < 90; i++) rect(`rgba(110,86,54,${0.03 + r() * 0.06})`, x0 + r() * 250, r() * 512, 8 + r() * 40, 4 + r() * 22);
    const bois = f === 3 ? '#b7a88c' : '#4a3222';
    const p = (x, y, x2, y2, e = 9) => { g.strokeStyle = bois; g.lineWidth = e; g.beginPath(); g.moveTo(x0 + x, y); g.lineTo(x0 + x2, y2); g.stroke(); };
    const pans = f !== 2;
    for (let e = 0; e < 4; e++) {
      const y = 408 - e * 100;
      if (pans) {
        p(0, y, 256, y, 12);
        for (let x = 5; x < 256; x += 41) p(x, y, x, y - 100, 8);
        if (f === 0) { p(5, y, 46, y - 100, 7); p(251, y, 210, y - 100, 7); }
        if (f === 1) for (let x = 5; x < 240; x += 82) { p(x, y, x + 41, y - 52, 6); p(x + 41, y, x, y - 52, 6); }
      } else rect('rgba(90,70,48,0.35)', x0, y, 256, 5);
      [58, 158].forEach((x) => {
        rect('#5a4128', x0 + x - 5, y - 80, 50, 62);
        rect('#20242a', x0 + x, y - 75, 40, 52);
        rect('#8a7450', x0 + x + 18, y - 75, 4, 52);
        rect('#8a7450', x0 + x, y - 51, 40, 3);
      });
    }
    // Rez-de-chaussée : échoppe et porte
    rect(f === 2 ? '#d9cdb6' : '#cbbd9f', x0, 412, 256, 100);
    rect('#3d2a1b', x0 + 22, 434, 128, 78);
    rect('#191512', x0 + 30, 440, 112, 42);
    rect('#6d4c2f', x0 + 18, 482, 136, 9);
    rect('#4b3320', x0 + 182, 430, 48, 82);
    rect('#2b1d12', x0 + 204, 430, 3, 82);
  }
  rect('#ece2cc', 0, 512, 512, 512); // mur nu
  for (let i = 0; i < 400; i++) rect(`rgba(110,86,54,${0.03 + r() * 0.06})`, r() * 490, 512 + r() * 500, 6 + r() * 50, 3 + r() * 14);
  for (let y = 0; y < 32; y++) for (let x = -1; x < 27; x++) { // tuiles
    const v = 168 + r() * 80;
    rect(`rgb(${v | 0},${v | 0},${v | 0})`, 512 + x * 20 + (y % 2) * 10, 512 + y * 16, 20, 16);
    rect('rgba(30,14,8,0.45)', 512 + x * 20 + (y % 2) * 10, 512 + y * 16 + 13, 20, 3);
  }
  rect('#ece2cc', 508, 512, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Maison unité : largeur x, profondeur z (façade en +z), mur de 0 à 1, toit de 1 à 1 + pente. */
function formeMaison(pignonSurRue) {
  const p = [];
  const n = [];
  const u = [];
  const k = []; // 0 façade, 1 mur nu, 2 toit
  const tri = (pts, nn, uv, q) => pts.forEach((v, i) => { p.push(...v); n.push(...nn); u.push(...uv[i]); k.push(q); });
  const quad = (a, b, c, d, nn, ua, ub, uc, ud, q) => { tri([a, b, c], nn, [ua, ub, uc], q); tri([a, c, d], nn, [ua, uc, ud], q); };
  const F = [0, 0.5];
  const f = (x, y) => [x, 0.5 + y * 0.5]; // v texture : haut de l'image = 1
  void F;
  quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 1, 0.5], [-0.5, 1, 0.5], [0, 0, 1], f(0, 0), f(1, 0), f(1, 0.8), f(0, 0.8), 0);
  quad([0.5, 0, -0.5], [-0.5, 0, -0.5], [-0.5, 1, -0.5], [0.5, 1, -0.5], [0, 0, -1], f(0, 0), f(1, 0), f(1, 0.8), f(0, 0.8), 0);
  quad([0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 1, -0.5], [0.5, 1, 0.5], [1, 0, 0], [0, 0], [1, 0], [1, 1], [0, 1], 1);
  quad([-0.5, 0, -0.5], [-0.5, 0, 0.5], [-0.5, 1, 0.5], [-0.5, 1, -0.5], [-1, 0, 0], [0, 0], [1, 0], [1, 1], [0, 1], 1);
  const a = 0.77;
  if (pignonSurRue) {
    tri([[-0.5, 1, 0.5], [0.5, 1, 0.5], [0, 2, 0.5]], [0, 0, 1], [f(0, 0.8), f(1, 0.8), f(0.5, 1)], 0);
    tri([[0.5, 1, -0.5], [-0.5, 1, -0.5], [0, 2, -0.5]], [0, 0, -1], [f(0, 0.8), f(1, 0.8), f(0.5, 1)], 0);
    quad([0.56, 0.9, 0.55], [0.56, 0.9, -0.52], [0, 2.02, -0.52], [0, 2.02, 0.55], [a, 0.64, 0], [0, 0], [1, 0], [1, 1], [0, 1], 2);
    quad([-0.56, 0.9, -0.52], [-0.56, 0.9, 0.55], [0, 2.02, 0.55], [0, 2.02, -0.52], [-a, 0.64, 0], [0, 0], [1, 0], [1, 1], [0, 1], 2);
  } else {
    tri([[0.5, 1, 0.5], [0.5, 1, -0.5], [0.5, 2, 0]], [1, 0, 0], [[0, 0], [1, 0], [0.5, 1]], 1);
    tri([[-0.5, 1, -0.5], [-0.5, 1, 0.5], [-0.5, 2, 0]], [-1, 0, 0], [[0, 0], [1, 0], [0.5, 1]], 1);
    quad([-0.5, 0.92, 0.55], [0.5, 0.92, 0.55], [0.5, 2.02, 0], [-0.5, 2.02, 0], [0, 0.64, a], [0, 0], [1, 0], [1, 1], [0, 1], 2);
    quad([0.5, 0.92, -0.55], [-0.5, 0.92, -0.55], [-0.5, 2.02, 0], [0.5, 2.02, 0], [0, 0.64, -a], [0, 0], [1, 0], [1, 1], [0, 1], 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(k, 1));
  return g;
}

let matMaison = null;
function matiereMaison() {
  if (matMaison) return matMaison;
  matMaison = new THREE.MeshStandardMaterial({ map: textureMaisons(), roughness: 0.92, side: THREE.DoubleSide, emissive: 0xffb45e, emissiveIntensity: 0 });
  // aMaison : hauteur du mur, pente du toit, façade (0 à 3), graine
  matMaison.userData.surface = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aPart;\nattribute vec4 aMaison;\nvarying vec3 vTeinte;\nflat varying vec2 vGenre;')
      .replace('#include <uv_vertex>', /* glsl */ `#include <uv_vertex>
        float etages = clamp(floor(aMaison.x / 2.7), 1.0, 4.0);
        if (aPart < 0.5) {
          float v = (uv.y - 0.5) * 2.0;
          // Les étages montrés dépendent de la hauteur du mur
          v = v <= 0.8 ? v / 0.8 * min(0.2 * etages, 0.98) : min(0.2 * etages, 0.98) + (v - 0.8) * 0.18;
          vMapUv = vec2((uv.x * 0.992 + 0.004 + aMaison.z) * 0.25, 0.5 + min(v, 0.998) * 0.5);
        } else if (aPart < 1.5) vMapUv = vec2(uv.x * 0.48 + 0.005, uv.y * 0.48 + 0.005);
        else vMapUv = vec2(0.505 + uv.x * 0.49, 0.005 + uv.y * 0.49);
        vGenre = vec2(aPart, aMaison.w);
        float g1 = fract(aMaison.w * 0.6180), g2 = fract(aMaison.w * 0.3819 + 0.31);
        vec3 mur = mix(vec3(0.93, 0.80, 0.60), mix(vec3(0.98, 0.94, 0.84), vec3(0.80, 0.66, 0.48), g2), g1);
        vec3 toit = mix(vec3(0.50, 0.22, 0.13), mix(vec3(0.62, 0.33, 0.20), vec3(0.34, 0.20, 0.15), g2), g1);
        vTeinte = aPart > 1.5 ? toit : mur;`)
      .replace('#include <beginnormal_vertex>', /* glsl */ `#include <beginnormal_vertex>`)
      .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        transformed.y = position.y <= 1.0 ? position.y * (aMaison.x + 3.0) - 3.0 : aMaison.x + (position.y - 1.0) * aMaison.y;
        // Encorbellement : les étages avancent un peu sur la rue
        if (position.y > 0.5 && position.z > 0.45) transformed.z += 0.035 * step(8.0, aMaison.x);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTeinte;\nflat varying vec2 vGenre;')
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 tm = texture2D(map, vMapUv);
        diffuseColor.rgb *= tm.rgb * vTeinte;`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `
        {
          // Quelques fenêtres éclairées à la chandelle
          float vitre = vGenre.x < 0.5 ? 1.0 - smoothstep(0.012, 0.05, dot(tm.rgb, vec3(0.333))) : 0.0;
          vec2 q = floor(vec2(vMapUv.x * 4.0 * 2.55, vMapUv.y * 10.24));
          float a = fract(sin(dot(q, vec2(12.9, 78.2)) + vGenre.y) * 43758.5);
          totalEmissiveRadiance *= vitre * step(0.62, a);
        }
        #include <emissivemap_fragment>`);
  };
  matMaison.customProgramCacheKey = () => 'maisons-anciennes';
  return matMaison;
}

const CARREAU = 420;
/** liste : [x, z, orientation, largeur, profondeur, graine] ; hauteur(x, z, graine) -> [mur, toit]. */
export function maisons(liste, { pignon, hauteur, part = 1, base = null }) {
  const lots = new Map();
  for (let i = 0; i < liste.length; i += 6) {
    if (part < 1 && ((i / 6) * 0.61803) % 1 > part) continue;
    const k = `${Math.floor(liste[i] / CARREAU)},${Math.floor(liste[i + 1] / CARREAU)}`;
    if (!lots.has(k)) lots.set(k, []);
    lots.get(k).push(i);
  }
  const groupe = new THREE.Group();
  groupe.name = 'MaisonsAnciennes';
  const forme = formeMaison(pignon);
  const mat = matiereMaison();
  const o = new THREE.Object3D();
  for (const l of lots.values()) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = null;
    for (const a of Object.keys(forme.attributes)) geo.setAttribute(a, forme.attributes[a]);
    const at = new Float32Array(l.length * 4);
    const m = new THREE.InstancedMesh(geo, mat, l.length);
    l.forEach((i, q) => {
      const [x, z, y, w, d, g] = liste.subarray ? liste.subarray(i, i + 6) : liste.slice(i, i + 6);
      const [h, t] = hauteur(x, z, g);
      o.position.set(x, base ? base(x, z) : getParisElevation(x, z), z);
      o.rotation.y = y;
      o.scale.set(w, 1, d);
      o.updateMatrix();
      m.setMatrixAt(q, o.matrix);
      at.set([h, t, g % 4, g], q * 4);
    });
    geo.setAttribute('aMaison', new THREE.InstancedBufferAttribute(at, 4));
    m.computeBoundingSphere();
    m.boundingSphere.radius += 25;
    m.receiveShadow = true;
    m.castShadow = true;
    m.matrixAutoUpdate = false;
    groupe.add(m);
  }
  return { groupe, mat };
}

// --- Immeubles d'aujourd'hui, ramenés à une autre époque ------------------------------------------

/** regle(année, genre, demi-mètres, x, z, hasard) -> null (absent) ou [demi-mètres, genre]. */
export function vieillis(osmBldg, annees, regle) {
  const { immeubles: I, osmBuildingTiles } = osmBldg.group.userData;
  const murs = [];
  const toits = [];
  for (const t of osmBuildingTiles) {
    if (t.wallsMesh) murs[t.id] = new Uint8Array(t.wallsMesh.geometry.attributes.position.count * 4);
    if (t.roofsMesh) toits[t.id] = new Uint8Array(t.roofsMesh.geometry.attributes.position.count * 4);
  }
  for (let b = 0; b < I.n; b++) {
    const t = I.tuile[b];
    if (t < 0) continue;
    const r = regle(annees[b] ? 1200 + annees[b] * 4 : 0, I.kind[b], I.h[b], I.x[b], I.z[b], ((b * 0.61803398875) % 1 + (b % 7) * 0.143) % 1);
    if (!r) continue;
    const v = [r[0], r[1], 1, I.h[b]];
    if (murs[t]) for (let i = I.mur[b]; i < I.murFin[b]; i++) murs[t].set(v, i * 4);
    if (toits[t]) for (let i = I.toit[b]; i < I.toitFin[b]; i++) toits[t].set(v, i * 4);
  }
  return { murs, toits };
}

const VIEUX = /* glsl */ `
  attribute vec4 aTemps;
  float hauteurEtage(float k) { return k < 0.5 ? 3.15 : k < 1.5 ? 2.75 : 3.0; }`;

export function matieresVieillies(osmBldg, uTuile) {
  const { matWalls, matRoofs } = osmBldg;
  const refait = (mat, cle, sommet) => {
    const m = mat.clone();
    m.defines = { ...m.defines, USE_UV: '' };
    m.userData = {};
    m.userData.surface = (shader) => {
      mat.userData.surface(shader);
      shader.uniforms.uTuile = uTuile;
      shader.vertexShader = shader.vertexShader
        .replace('attribute vec4 aFac;', `attribute vec4 aFac;\nuniform float uTuile;\n${VIEUX}`)
        .replace('vFacUv = uv;\nvFac = aFac;', sommet);
    };
    m.customProgramCacheKey = () => cle;
    return m;
  };
  return {
    murs: refait(matWalls, 'facades-temps', /* glsl */ `
      vFacUv = uv;
      vFac = aFac;
      float moins = (aTemps.w - aTemps.x) * 0.5;
      if (uv.y > aTemps.w * 0.5 - 0.02) { transformed.y -= moins; vFacUv.y -= moins; }
      vFac.y = aTemps.x;
      float hm = aTemps.x * 0.5;
      float rz = aTemps.y < 0.5 ? 4.1 : aTemps.y < 1.5 ? 3.4 : 3.8;
      vFac.x = hm < rz + 1.8 ? 0.0 : max(1.0, floor((hm - rz) / hauteurEtage(aTemps.y) + 0.5));
      vFac.z = aTemps.y + floor(aFac.z / 8.0) * 8.0;
      if (aTemps.z < 0.5) transformed = vec3(0.0, -400.0, 0.0);`),
    toits: refait(matRoofs, 'toits-temps', /* glsl */ `
      vFacUv = uv;
      vFac = aFac;
      transformed.y -= (aTemps.w - aTemps.x) * 0.5;
      if (aTemps.z < 0.5) transformed = vec3(0.0, -400.0, 0.0);
      if (uTuile > 0.0 && aFac.x < 21.5 && aFac.x != 11.0) {
        float g = fract(aFac.w * 0.0917);
        if (g < uTuile) { vColor = mix(vec3(0.40, 0.20, 0.13), vec3(0.62, 0.36, 0.24), fract(aFac.w * 0.37)); if (vFac.x > 16.5) vFac.x = 21.0; }
        else vColor = mix(vec3(0.13, 0.16, 0.19), vec3(0.22, 0.25, 0.28), fract(aFac.w * 0.37));
      }`),
  };
}

// --- Filtre : ne garder que les triangles d'un maillage qui existent à cette époque ---------------

export class Filtre {
  constructor() { this.faits = []; }

  /** garde(x, z, y) sur le centre de chaque triangle. */
  mesh(m, garde) {
    const g = m.geometry;
    if (m.isInstancedMesh) {
      const M = m.instanceMatrix.array;
      const av = { m, n: m.count, copie: M.slice() };
      m.updateWorldMatrix(true, false);
      const W = m.matrixWorld;
      const v = new THREE.Vector3();
      let q = 0;
      const coul = m.instanceColor?.array;
      av.coul = coul?.slice();
      for (let i = 0; i < m.count; i++) {
        v.set(M[i * 16 + 12], M[i * 16 + 13], M[i * 16 + 14]).applyMatrix4(W);
        if (!garde(v.x, v.z, v.y)) continue;
        if (q !== i) { M.copyWithin(q * 16, i * 16, i * 16 + 16); coul?.copyWithin(q * 3, i * 3, i * 3 + 3); }
        q++;
      }
      m.count = q;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      this.faits.push(av);
      return;
    }
    const pos = g.attributes.position;
    if (!pos) return;
    const idx = g.index?.array;
    const n = idx ? idx.length : pos.count;
    m.updateWorldMatrix(true, false);
    const e = m.matrixWorld.elements;
    const out = new Uint32Array(n);
    let q = 0;
    for (let i = 0; i < n; i += 3) {
      const a = idx ? idx[i] : i;
      const b = idx ? idx[i + 1] : i + 1;
      const c = idx ? idx[i + 2] : i + 2;
      const lx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const ly = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
      const lz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      if (!garde(e[0] * lx + e[4] * ly + e[8] * lz + e[12], e[2] * lx + e[6] * ly + e[10] * lz + e[14], e[1] * lx + e[5] * ly + e[9] * lz + e[13])) continue;
      out[q++] = a;
      out[q++] = b;
      out[q++] = c;
    }
    if (q === n) return;
    this.faits.push({ g, index: g.index, groupes: g.groups });
    g.groups = [];
    g.setIndex(new THREE.BufferAttribute(out.slice(0, q), 1));
  }

  tout(racine, garde) {
    racine.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) this.mesh(o, garde); });
  }

  rends() {
    for (const f of this.faits.reverse()) {
      if (f.m) {
        f.m.instanceMatrix.array.set(f.copie);
        if (f.coul) { f.m.instanceColor.array.set(f.coul); f.m.instanceColor.needsUpdate = true; }
        f.m.count = f.n;
        f.m.instanceMatrix.needsUpdate = true;
      } else {
        f.g.index?.dispose?.();
        f.g.setIndex(f.index);
        f.g.groups = f.groupes;
      }
    }
    this.faits = [];
  }
}

// --- La Seine et ses ponts ------------------------------------------------------------------------

export const presSeine = (x, z) => distanceToPolyline(x, z, SEINE_POINTS) < (x > -460 && x < 1250 && z > 560 && z < 1600 ? 420 : 125);

/** Carte de l'eau, lue sur le maillage de la Seine : dit si un point est au-dessus du fleuve. */
export function carteSeine(eau) {
  const X0 = -5400;
  const Z0 = -200;
  const E = 2.5;
  const W = 3760;
  const H = 1960;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  const p = eau.geometry.attributes.position;
  const idx = eau.geometry.index?.array;
  const n = idx ? idx.length : p.count;
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.beginPath();
  for (let i = 0; i < n; i += 3) {
    const t = [0, 1, 2].map((k) => (idx ? idx[i + k] : i + k));
    if (!presSeine(p.getX(t[0]), p.getZ(t[0]))) continue;
    t.forEach((v, k) => g[k ? 'lineTo' : 'moveTo']((p.getX(v) - X0) / E, (p.getZ(v) - Z0) / E));
    g.closePath();
  }
  g.fill();
  g.stroke();
  const d = g.getImageData(0, 0, W, H).data;
  const m = new Uint8Array(W * H);
  for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 100 ? 1 : 0;
  return (x, z) => {
    const a = Math.round((x - X0) / E);
    const b = Math.round((z - Z0) / E);
    return a >= 0 && b >= 0 && a < W && b < H && m[b * W + a] === 1;
  };
}

// --- Le sol peint : champs, jardins, chemins ------------------------------------------------------

/** Peint le sol de l'époque sur deux toiles : tout le relief, et le centre en plus fin. */
export function solPeint(sol, peins, eco) {
  const toile = (w, h, x0, z0, k) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
    peins(g, k);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.flipY = false;
    return t;
  };
  const N = eco ? 2048 : 3072;
  const loin = toile(2048, Math.round((2048 * 16) / 22), -12800, -8200, 2048 / 22000);
  const pres = toile(N, N, -2700, -2300, N / 5600);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.userData.surface = (shader) => {
    shader.uniforms.uLoin = { value: loin };
    shader.uniforms.uPres = { value: pres };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSol;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSol = (modelMatrix * vec4(position, 1.0)).xz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vSol;
        uniform sampler2D uLoin;
        uniform sampler2D uPres;
        float grainSol(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5);
          return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 a = (vSol - vec2(-12800.0, -8200.0)) / vec2(22000.0, 16000.0);
        vec2 b = (vSol - vec2(-2700.0, -2300.0)) / 5600.0;
        vec3 s = texture2D(uLoin, a).rgb;
        vec2 m = smoothstep(vec2(0.0), vec2(0.03), b) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - b);
        s = mix(s, texture2D(uPres, b).rgb, m.x * m.y);
        float pas = length(fwidth(vSol));
        s *= 0.90 + 0.10 * grainSol(vSol * 0.09) + 0.12 * mix(grainSol(vSol * 1.7), 0.5, smoothstep(0.2, 1.2, pas));
        diffuseColor.rgb *= s;`);
  };
  mat.customProgramCacheKey = () => 'sol-peint';
  const avant = sol.material;
  sol.material = mat;
  return { mat, rends() { sol.material = avant; mat.dispose(); loin.dispose(); pres.dispose(); } };
}

/** Bandes de champs autour de la ville. */
export function champs(g, k, couleurs, { graine = 7, x0 = -12800, z0 = -8200, w = 22000, h = 16000 } = {}) {
  let s = graine;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = couleurs[0];
  g.fillRect(x0, z0, w, h);
  for (let x = x0; x < x0 + w; x += 230) for (let z = z0; z < z0 + h; z += 190) {
    const cx = x + r() * 90;
    const cz = z + r() * 90;
    const n = 3 + Math.floor(r() * 5);
    const a = r() * Math.PI;
    const L = 130 + r() * 130;
    const e = 16 + r() * 22;
    if (k < 0.2 && r() < 0.15) continue;
    g.save();
    g.translate(cx, cz);
    g.rotate(a);
    for (let i = 0; i < n; i++) {
      g.fillStyle = couleurs[1 + Math.floor(r() * (couleurs.length - 1))];
      g.fillRect(-L / 2, (i - n / 2) * e, L, e - 1.5);
    }
    g.restore();
  }
}
export function polygone(g, pts, col) {
  g.fillStyle = col;
  g.beginPath();
  pts.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z));
  g.closePath();
  g.fill();
}
export function chemins(g, lignes, col, e) {
  g.strokeStyle = col;
  g.lineWidth = e;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  lignes.forEach((l) => {
    g.beginPath();
    l.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](x, z));
    g.stroke();
  });
}
/** Cœurs d'îlots en jardins : contours extérieurs des immeubles d'aujourd'hui. */
export function ilots(buffer, garde) {
  const v = new DataView(buffer);
  const n = v.getUint32(4, true);
  let rings = 0;
  for (let b = 0; b < n; b++) rings += v.getUint8(16 + b * 8);
  const rc = new Uint16Array(buffer, 16 + n * 8, rings);
  const p = new Int16Array(buffer, 16 + n * 8 + rings * 2, v.getUint32(8, true) * 2);
  const out = [];
  let r = 0;
  let o = 0;
  for (let b = 0; b < n; b++) {
    const k = v.getUint8(16 + b * 8);
    for (let q = 0; q < k; q++, r++) {
      if (q === 0 && garde(p[o * 2] / 2, p[o * 2 + 1] / 2)) {
        const l = [];
        for (let i = 0; i < rc[r]; i++) l.push([p[(o + i) * 2] / 2, p[(o + i) * 2 + 1] / 2]);
        out.push(l);
      }
      o += rc[r];
    }
  }
  return out;
}

// --- Arbres ---------------------------------------------------------------------------------------

export function arbres(points) {
  const g = new THREE.Group();
  g.name = 'ArbresAnciens';
  const tronc = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 3.4, 5).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ color: 0x5a4433, roughness: 1 }), points.length);
  const houppe = new THREE.IcosahedronGeometry(2.6, 1);
  const p = houppe.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 0.86 + 0.28 * Math.abs(Math.sin(x * 2.1 + y * 3.7 + z * 1.3));
    p.setXYZ(i, x * k, y * k * 0.95, z * k);
  }
  houppe.computeVertexNormals();
  const feuille = new THREE.InstancedMesh(houppe.translate(0, 4.8, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), points.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  points.forEach(([x, z, e = 1], i) => {
    const a = ((i * 7919) % 97) / 97;
    o.position.set(x, getParisElevation(x, z), z);
    o.rotation.y = a * 6.28;
    o.scale.set(e * (0.8 + a * 0.4), e * (0.8 + (((i * 31) % 41) / 41) * 0.5), e * (0.8 + a * 0.4));
    o.updateMatrix();
    tronc.setMatrixAt(i, o.matrix);
    feuille.setMatrixAt(i, o.matrix);
    feuille.setColorAt(i, c.setHSL(0.24 + a * 0.06, 0.34 + (i % 5) * 0.03, 0.27 + ((i % 7) / 7) * 0.1));
  });
  [tronc, feuille].forEach((m) => { m.receiveShadow = true; m.castShadow = true; m.matrixAutoUpdate = false; if (points.length) m.computeBoundingSphere(); g.add(m); });
  return g;
}
export { KIND };
