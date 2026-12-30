import * as THREE from 'three';

/**
 * ============================================================================
 * ARCHES DES PONTS DE LA SEINE
 * Les ponts issus d'OpenStreetMap n'ont qu'un tablier. On leur ajoute ici piles,
 * avant-becs, voûtes et bandeaux d'arches, vus du bateau, avec leur éclairage de
 * nuit rasant sous les voûtes. Nombre d'arches réel ; largeur des arches réglée
 * pour que l'arche centrale laisse passer les bateaux.
 * 1 seul maillage pour tous les ponts.
 * ============================================================================
 */

const PIERRE = [0xe0d5c0, 0xc9bda5];
const FONTE = [0x55695f, 0x3f4f48];
const CUIVRE = [0x7d6a4c, 0x5c4d38];
// a, b : rives ; arches : limites des arches, de 0 à 1 d'une rive à l'autre
const PONTS = [
  { nom: 'Pont Marie', a: [885.8, 1211.8], b: [930.7, 1131.0], arches: [0, 0.17, 0.375, 0.625, 0.83, 1], niches: true },
  { nom: 'Pont Louis-Philippe', a: [662.7, 1104.4], b: [716.5, 1020.8], arches: [0, 0.31, 0.69, 1] },
  { nom: "Pont de l'Archevêché", a: [465.5, 1353.4], b: [491.7, 1290.1], arches: [0, 0.29, 0.71, 1] },
  { nom: 'Pont au Double', a: [243.8, 1218.0], b: [259.9, 1184.9], arches: [0, 1], teinte: CUIVRE },
  { nom: 'Petit-Pont', a: [149.9, 1103.5], b: [136.1, 1140.5], arches: [0, 1] },
  { nom: 'Pont Saint-Michel', a: [-51.9, 1057.2], b: [-4.6, 1018.8], arches: [0, 0.31, 0.69, 1] },
  { nom: 'Pont de la Tournelle', a: [734.5, 1472.5], b: [794.9, 1369.4], arches: [0, 0.17, 0.83, 1] },
  { nom: "Pont d'Arcole", a: [422.4, 832.6], b: [389.0, 918.2], arches: [0, 1], teinte: FONTE },
  { nom: 'Pont Notre-Dame', a: [246.9, 854.7], b: [280.0, 750.6], arches: [0, 0.19, 0.81, 1] },
  { nom: 'Pont au Change', a: [156.5, 698.8], b: [106.0, 791.5], arches: [0, 0.32, 0.68, 1] },
  { nom: 'Pont du Carrousel', a: [-914.4, 518.2], b: [-858.5, 383.4], arches: [0, 0.31, 0.69, 1] },
  { nom: 'Passerelle Léopold-Sédar-Senghor', a: [-1516.0, 242.4], b: [-1455.6, 114.9], arches: [0, 1], teinte: CUIVRE },
  { nom: "Pont d'Iéna", a: [-3823.5, 433.8], b: [-3920.3, 344.8], arches: [0, 0.21, 0.44, 0.69, 0.85, 1] },
  { nom: 'Pont des Invalides', a: [-2528.8, 54.9], b: [-2541.9, -93.6], arches: [0, 0.2, 0.42, 0.70, 1] },
];
const NAISSANCE = 0.9; // hauteur de départ des voûtes au-dessus de l'eau
const PILE = 3.4;

/**
 * Les rives a et b sont relevées à la main : on les fait glisser le long du quai pour que l'axe des arches
 * suive exactement celui du tablier dessiné (sinon les piles dépassent de travers sous la chaussée).
 */
function recale(p, frames) {
  const dx = p.b[0] - p.a[0];
  const dz = p.b[1] - p.a[1];
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const voies = [];
  let n = 0;
  let st = 0;
  let sl = 0;
  let stt = 0;
  let stl = 0;
  frames.forEach((voie) => {
    const V = voie.map((f) => {
      const rx = f.x - p.a[0];
      const rz = f.z - p.a[1];
      return [rx * ux + rz * uz, rz * ux - rx * uz];
    }).filter(([t, l]) => Math.abs(l) < 17 && t > -8 && t < len + 8);
    if (V.length < 3) return;
    const T = V.map((v) => v[0]);
    if (Math.max(...T) - Math.min(...T) < len * 0.7) return; // voie du quai ou bretelle
    voies.push(voie);
    V.forEach(([t, l]) => { n++; st += t; sl += l; stt += t * t; stl += t * l; });
  });
  if (!voies.length) return { p, voies: frames };
  const m = (n * stl - st * sl) / (n * stt - st * st);
  const c = (sl - m * st) / n;
  const glisse = ([x, z], l) => [x - uz * l, z + ux * l];
  return { p: { ...p, a: glisse(p.a, c), b: glisse(p.b, c + m * len) }, voies };
}

export function buildSeineArches(scene, frames) {
  const pos = [];
  const nor = [];
  const col = [];
  const uv = [];
  const lum = [];
  const idx = [];
  const c0 = new THREE.Color();

  function quad(P, N, teinte, L, U) {
    const b = pos.length / 3;
    P.forEach((p, i) => {
      pos.push(...p);
      nor.push(...(Array.isArray(N[0]) ? N[i] : N));
      c0.setHex(teinte);
      col.push(c0.r, c0.g, c0.b);
      uv.push(...U[i]);
      lum.push(L[i]);
    });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }

  PONTS.forEach((pont) => {
    const { p, voies } = recale(pont, frames);
    const dx = p.b[0] - p.a[0];
    const dz = p.b[1] - p.a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const nx = -uz;
    const nz = ux;
    // Tablier réel (une ou plusieurs voies OSM) : hauteur le long du pont et largeur
    const pts = [];
    let w0 = 0;
    let w1 = 0;
    voies.forEach((voie) => voie.forEach((f) => {
      const rx = f.x - p.a[0];
      const rz = f.z - p.a[1];
      const t = rx * ux + rz * uz;
      const l = rx * nx + rz * nz;
      if (Math.abs(l) > 17 || Math.abs(f.nx * ux + f.nz * uz) > 0.4 || t < -40 || t > len + 40) return;
      pts.push([t, f.y]);
      if (t > len * 0.2 && t < len * 0.8) {
        w0 = Math.min(w0, l - f.wOut);
        w1 = Math.max(w1, l + f.wOut);
      }
    }));
    if (pts.length < 3 || w1 - w0 < 3) return;
    pts.sort((a, b) => a[0] - b[0]);
    const tablier = (t) => {
      let i = 0;
      while (i < pts.length - 2 && pts[i + 1][0] < t) i++;
      const [t0, y0] = pts[i];
      const [t1, y1] = pts[i + 1];
      return THREE.MathUtils.lerp(y0, y1, THREE.MathUtils.clamp((t - t0) / Math.max(0.01, t1 - t0), 0, 1)) - 0.72;
    };
    w0 += 0.25; // le parapet garde son léger débord
    w1 -= 0.25;
    const W = (t, y, l) => [p.a[0] + ux * t + nx * l, y, p.a[1] + uz * t + nz * l];
    const [clair, sombre] = p.teinte || PIERRE;
    const metal = Boolean(p.teinte);

    // Voûtes
    for (let k = 0; k < p.arches.length - 1; k++) {
      const t0 = p.arches[k] * len + (k === 0 ? 0 : PILE / 2);
      const t1 = p.arches[k + 1] * len - (k === p.arches.length - 2 ? 0 : PILE / 2);
      const n = Math.max(10, Math.min(26, Math.round((t1 - t0) / 1.6)));
      const mi = (t0 + t1) / 2;
      const cle = Math.min(tablier(mi), tablier(t0 + (t1 - t0) * 0.3), tablier(t0 + (t1 - t0) * 0.7)) - (metal ? 0.35 : 0.5);
      const voute = (q) => NAISSANCE + (cle - NAISSANCE) * Math.pow(Math.max(0, 1 - (2 * q - 1) ** 2), metal ? 0.8 : 0.56);
      const S = [];
      for (let i = 0; i <= n; i++) {
        const q = 0.5 - 0.5 * Math.cos((i / n) * Math.PI); // points serrés près des piles
        const t = t0 + (t1 - t0) * q;
        S.push({ t, y: Math.min(voute(q), tablier(t) - 0.12), h: tablier(t) + 0.05 });
      }
      let arc = 0;
      for (let i = 0; i < n; i++) {
        const A = S[i];
        const B = S[i + 1];
        const L = Math.hypot(B.t - A.t, B.y - A.y) || 1;
        // Douelle (dessous de la voûte), éclairée depuis les piles
        const ty = (B.t - A.t) / L;
        const tt = -(B.y - A.y) / L;
        const N = [-ux * tt, -ty, -uz * tt];
        const lA = 0.45 + 0.75 * Math.exp(-(A.y - NAISSANCE) * 0.42);
        const lB = 0.45 + 0.75 * Math.exp(-(B.y - NAISSANCE) * 0.42);
        quad([W(A.t, A.y, w0), W(A.t, A.y, w1), W(B.t, B.y, w1), W(B.t, B.y, w0)], N, sombre, [lA, lA, lB, lB],
          [[w0, arc], [w1, arc], [w1, arc + L], [w0, arc + L]]);
        arc += L;
        for (const [l, s] of [[w0, -1], [w1, 1]]) {
          const F = [nx * s, 0, nz * s];
          const f = (y) => 0.16 + 0.62 * Math.exp(-(y - NAISSANCE) * 0.34);
          // Tympan
          quad([W(A.t, A.y, l), W(B.t, B.y, l), W(B.t, B.h, l), W(A.t, A.h, l)], F, clair, [f(A.y), f(B.y), f(B.h), f(A.h)],
            [[A.t, A.y], [B.t, B.y], [B.t, B.h], [A.t, A.h]]);
          // Bandeau de l'arche, en léger relief
          const e = metal ? 0.55 : 0.62;
          const o = l + s * 0.16;
          const hA = Math.min(A.y + e, A.h);
          const hB = Math.min(B.y + e, B.h);
          quad([W(A.t, A.y, o), W(B.t, B.y, o), W(B.t, hB, o), W(A.t, hA, o)], F, metal ? 0x8b8f80 : 0xeee5d3,
            [f(A.y) + 0.12, f(B.y) + 0.12, f(hB), f(hA)], [[arc, 0.05], [arc + 0.4, 0.05], [arc + 0.4, 0.45], [arc, 0.45]]);
          quad([W(A.t, A.y, l), W(B.t, B.y, l), W(B.t, B.y, o), W(A.t, A.y, o)], N, sombre, [lA, lB, lB, lA], [[0, 0], [0, 0], [0, 0], [0, 0]]);
        }
      }
    }

    // Piles, avant-becs arrondis et chaperons
    p.arches.slice(1, -1).forEach((q) => {
      const t = q * len;
      const h = tablier(t) + 0.05;
      const g = PILE / 2;
      for (const s of [-1, 1]) {
        const N = [ux * s, 0, uz * s];
        quad([W(t + g * s, -1.4, w0), W(t + g * s, -1.4, w1), W(t + g * s, NAISSANCE + 0.02, w1), W(t + g * s, NAISSANCE + 0.02, w0)],
          N, sombre, [0.5, 0.5, 1.1, 1.1], [[w0, -1.4], [w1, -1.4], [w1, 0.9], [w0, 0.9]]);
        const l = s < 0 ? w0 : w1;
        quad([W(t - g, -1.4, l), W(t + g, -1.4, l), W(t + g, h, l), W(t - g, h, l)], [nx * s, 0, nz * s], clair, [0.5, 0.5, 0.2, 0.2],
          [[-g, -1.4], [g, -1.4], [g, h], [-g, h]]);
        // Avant-bec : demi-ellipse
        const top = Math.min(3.1, h - 1.2);
        const M = 8;
        for (let i = 0; i < M; i++) {
          const a0 = (i / M) * Math.PI;
          const a1 = ((i + 1) / M) * Math.PI;
          const P = (a, y, r = 1) => W(t + Math.cos(a) * g * 1.12 * r, y, l + s * Math.sin(a) * 3.0 * r);
          const Q = (a) => [ux * Math.cos(a) + nx * s * Math.sin(a), 0, uz * Math.cos(a) + nz * s * Math.sin(a)];
          quad([P(a0, -1.4), P(a1, -1.4), P(a1, top), P(a0, top)], [Q(a0), Q(a1), Q(a1), Q(a0)], clair, [0.62, 0.62, 0.3, 0.3],
            [[a0 * 2, -1.4], [a1 * 2, -1.4], [a1 * 2, top], [a0 * 2, top]]);
          quad([P(a0, top, 1.07), P(a1, top, 1.07), W(t, top + 1.15, l), W(t, top + 1.15, l)], [Q(a0), Q(a1), [0, 1, 0], [0, 1, 0]], 0xeee5d3,
            [0.35, 0.35, 0.2, 0.2], [[0, 0], [0, 0], [0, 0], [0, 0]]);
        }
        // Niches vides du pont Marie
        if (p.niches && h - top > 2.4) {
          const o = l + s * 0.04;
          quad([W(t - 0.6, top + 1.2, o), W(t + 0.6, top + 1.2, o), W(t + 0.6, h - 0.55, o), W(t - 0.6, h - 0.55, o)], [nx * s, 0, nz * s], 0x5f574a,
            [0.1, 0.1, 0.05, 0.05], [[0, 0], [0, 0], [0, 0], [0, 0]]);
        }
      }
    });
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aLum', new THREE.Float32BufferAttribute(lum, 1));
  geo.setIndex(idx);
  const uNuit = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ name: 'SeineArches', vertexColors: true, roughness: 0.86, side: THREE.DoubleSide });
  mat.defines = { ...mat.defines, USE_UV: '' };
  mat.userData.surface = (shader) => {
    shader.uniforms.uNuitPont = uNuit;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLum;\nvarying float vLum;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLum = aLum;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLum;\nuniform float uNuitPont;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { // assises de pierre
          float rang = floor(vUv.y / 0.52);
          vec2 pj = vec2(vUv.x / 1.15 + 0.5 * mod(rang, 2.0), vUv.y / 0.52);
          vec2 fw = max(fwidth(pj), vec2(0.001));
          vec2 dj = min(fract(pj), 1.0 - fract(pj)) / fw;
          float joint = (1.0 - smoothstep(0.4, 1.4, min(dj.x, dj.y))) * (1.0 - smoothstep(0.12, 0.5, max(fw.x, fw.y)));
          float bloc = fract(sin(dot(vec2(floor(pj.x), rang), vec2(12.9898, 78.233))) * 43758.5453);
          diffuseColor.rgb *= (0.94 + 0.10 * bloc) * (1.0 - 0.30 * joint);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.72, 0.40) * vLum * uNuitPont;`);
  };
  mat.customProgramCacheKey = () => 'seine-arches';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'SeineArches';
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  scene.add(mesh);
  return {
    mesh,
    update(nf) {
      uNuit.value = THREE.MathUtils.smoothstep(nf, 0.45, 0.95) * 0.17;
    },
  };
}
