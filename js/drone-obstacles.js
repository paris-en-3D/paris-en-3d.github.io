import * as THREE from 'three';

/**
 * ============================================================================
 * OBSTACLES DU DRONE
 * Le drone se cogne à ce que l'on voit vraiment : les triangles affichés autour de lui
 * sont relevés petit à petit (quelques millisecondes par image) dans une boîte qui le suit.
 * On peut donc passer sous une arche, entre deux tours ou sous un pont.
 * ============================================================================
 */

const R = 72; // demi-côté de la boîte relevée
const H = 72;
const PAS = 6; // maille de recherche
const N = Math.ceil((R * 2) / PAS) + 1;
const REFAIT = 18; // nouveau relevé après ce déplacement
const BUDGET = 2.5; // ms par image

// Sol, eau, chaussées et choses qui bougent : le sol vient de getParisElevation, le reste n'arrête pas le drone
const IGNORE = /Voirie|MinorRoads|MajorRoads|Junctions|OsmWater$|Marker|Beacon|Halo|Lumi|Reflet|Trains_|Circulation|Pietons|Passants|VieParisienne|JeuDecouverte|DroneBalade|VeloBalade|Metro|Itiner|BateauMouche|Meteo|Pluie|Neige|Ciel|Nuage|Cyclistes|Voitures|Voyageurs|Etoile|GaresVoies/i;

function utile(m) {
  if (!m.isMesh || m.isSkinnedMesh) return false;
  for (let p = m; p; p = p.parent) if (!p.visible || (p.name && IGNORE.test(p.name))) return false;
  const mat = Array.isArray(m.material) ? m.material[0] : m.material;
  if (!mat || mat.visible === false || mat.isShaderMaterial || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.opacity < 0.05)) return false;
  return Boolean(m.geometry?.attributes?.position);
}

export function createObstacles(scene) {
  const vide = () => ({ x: Infinity, y: 0, z: 0, t: new Float32Array(9 * 4096), n: 0, cases: new Map(), boules: [] });
  let bon = vide();
  let neuf = null; // relevé en cours
  const sphere = new THREE.Sphere();
  const M = new THREE.Matrix4();
  const L = new THREE.Matrix4();
  let passe = 0;
  let vus = new Uint32Array(4096);

  function commence(x, y, z) {
    neuf = { ...vide(), x, y, z, file: [], i: 0, k: 0 };
    scene.traverseVisible((m) => {
      if (!m.isMesh || !utile(m)) return;
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const mat = Array.isArray(m.material) ? m.material[0] : m.material;
      if (m.isInstancedMesh) {
        // Feuillages : une boule par arbre ; petits objets répétés : leurs triangles
        const feuilles = mat.alphaTest > 0 || /arbre|tree|feuill|platane|houppier/i.test(`${m.name} ${m.parent?.name}`);
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, M);
          L.multiplyMatrices(m.matrixWorld, M);
          sphere.copy(g.boundingSphere).applyMatrix4(L);
          const c = sphere.center;
          const r = sphere.radius;
          if (!(r > 0.35) || Math.abs(c.x - x) > R + r || Math.abs(c.z - z) > R + r || Math.abs(c.y - y) > H + r) continue;
          if (feuilles) neuf.boules.push([c.x, c.y, c.z, Math.min(r * 0.62, 7)]);
          else neuf.file.push({ g, w: L.clone() });
        }
        return;
      }
      sphere.copy(g.boundingSphere).applyMatrix4(m.matrixWorld);
      const c = sphere.center;
      const r = sphere.radius;
      if (r > 9000 && (g.index?.count || g.attributes.position.count) > 300000) return; // le terrain
      if (Math.abs(c.x - x) > R + r || Math.abs(c.z - z) > R + r || Math.abs(c.y - y) > H + r) return;
      neuf.file.push({ g, w: m.matrixWorld });
    });
  }

  function ajoute(q, ax, ay, az, bx, by, bz, cx, cy, cz) {
    if (q.n * 9 + 9 > q.t.length) {
      const t = new Float32Array(q.t.length * 2);
      t.set(q.t);
      q.t = t;
    }
    q.t.set([ax, ay, az, bx, by, bz, cx, cy, cz], q.n * 9);
    const id = q.n++;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - q.x + R) / PAS));
    const i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx, cx) - q.x + R) / PAS));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - q.z + R) / PAS));
    const j1 = Math.min(N - 1, Math.floor((Math.max(az, bz, cz) - q.z + R) / PAS));
    const k0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - q.y + H) / PAS));
    const k1 = Math.min(N - 1, Math.floor((Math.max(ay, by, cy) - q.y + H) / PAS));
    // Un grand triangle en biais ne remplit pas toute sa boîte : on ne garde que les mailles que son plan traverse
    let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const d = nx * ax + ny * ay + nz * az;
    const e = (PAS / 2) * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz)) + 0.01;
    for (let i = i0; i <= i1; i++) {
      const px = nx * (q.x - R + (i + 0.5) * PAS) - d;
      for (let j = j0; j <= j1; j++) {
        const pz = px + nz * (q.z - R + (j + 0.5) * PAS);
        for (let k = k0; k <= k1; k++) {
          if (Math.abs(pz + ny * (q.y - H + (k + 0.5) * PAS)) > e) continue;
          const c = (i * N + j) * N + k;
          const liste = q.cases.get(c);
          if (liste) liste.push(id);
          else q.cases.set(c, [id]);
        }
      }
    }
  }

  function avance(budget) {
    const q = neuf;
    const fin = performance.now() + budget;
    const [x0, x1, y0, y1, z0, z1] = [q.x - R, q.x + R, q.y - H, q.y + H, q.z - R, q.z + R];
    while (q.i < q.file.length) {
      const { g, w } = q.file[q.i];
      const P = g.attributes.position;
      const p = P.array;
      const s = P.isInterleavedBufferAttribute ? P.data.stride : 3;
      const o = P.isInterleavedBufferAttribute ? P.offset : 0;
      const ix = g.index?.array;
      const n = Math.min(g.index ? g.index.count : P.count, g.drawRange.start + g.drawRange.count);
      const m = w.elements;
      let k = Math.max(q.k, g.drawRange.start);
      while (k + 2 < n) {
        const bout = Math.min(n - 2, k + 6000);
        for (; k < bout; k += 3) {
          const a = (ix ? ix[k] : k) * s + o;
          const b = (ix ? ix[k + 1] : k + 1) * s + o;
          const c = (ix ? ix[k + 2] : k + 2) * s + o;
          const ax = m[0] * p[a] + m[4] * p[a + 1] + m[8] * p[a + 2] + m[12];
          const bx = m[0] * p[b] + m[4] * p[b + 1] + m[8] * p[b + 2] + m[12];
          const cx = m[0] * p[c] + m[4] * p[c + 1] + m[8] * p[c + 2] + m[12];
          if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
          const az = m[2] * p[a] + m[6] * p[a + 1] + m[10] * p[a + 2] + m[14];
          const bz = m[2] * p[b] + m[6] * p[b + 1] + m[10] * p[b + 2] + m[14];
          const cz = m[2] * p[c] + m[6] * p[c + 1] + m[10] * p[c + 2] + m[14];
          if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
          const ay = m[1] * p[a] + m[5] * p[a + 1] + m[9] * p[a + 2] + m[13];
          const by = m[1] * p[b] + m[5] * p[b + 1] + m[9] * p[b + 2] + m[13];
          const cy = m[1] * p[c] + m[5] * p[c + 1] + m[9] * p[c + 2] + m[13];
          if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
          ajoute(q, ax, ay, az, bx, by, bz, cx, cy, cz);
        }
        if (performance.now() > fin) {
          q.k = k;
          if (k + 2 >= n) { q.i++; q.k = 0; }
          return;
        }
      }
      q.i++;
      q.k = 0;
    }
    bon = q;
    neuf = null;
    if (vus.length < bon.n) vus = new Uint32Array(bon.n * 2);
    passe = 0;
    vus.fill(0);
  }

  /** À appeler à chaque image. tout : relever d'un seul coup (départ, téléportation). */
  function suit(x, y, z, tout = false) {
    if (tout) neuf = null;
    if (!neuf && (tout || Math.hypot(x - bon.x, y - bon.y, z - bon.z) > REFAIT)) commence(x, y, z);
    if (neuf) avance(tout ? 1e9 : BUDGET);
  }

  const maille = (x, y, z) => {
    const i = Math.floor((x - bon.x + R) / PAS);
    const j = Math.floor((z - bon.z + R) / PAS);
    const k = Math.floor((y - bon.y + H) / PAS);
    return i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N ? -1 : (i * N + j) * N + k;
  };

  /** Point du triangle o le plus proche de p (Ericson, Real-Time Collision Detection). */
  const Q = [0, 0, 0];
  function plusProche(o, x, y, z) {
    const t = bon.t;
    const ax = t[o], ay = t[o + 1], az = t[o + 2];
    const abx = t[o + 3] - ax, aby = t[o + 4] - ay, abz = t[o + 5] - az;
    const acx = t[o + 6] - ax, acy = t[o + 7] - ay, acz = t[o + 8] - az;
    const apx = x - ax, apy = y - ay, apz = z - az;
    const d1 = abx * apx + aby * apy + abz * apz;
    const d2 = acx * apx + acy * apy + acz * apz;
    const pose = (u, v) => { Q[0] = ax + abx * u + acx * v; Q[1] = ay + aby * u + acy * v; Q[2] = az + abz * u + acz * v; };
    if (d1 <= 0 && d2 <= 0) return pose(0, 0);
    const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz;
    const d3 = abx * bpx + aby * bpy + abz * bpz;
    const d4 = acx * bpx + acy * bpy + acz * bpz;
    if (d3 >= 0 && d4 <= d3) return pose(1, 0);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return pose(d1 / (d1 - d3 || 1), 0);
    const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz;
    const d5 = abx * cpx + aby * cpy + abz * cpz;
    const d6 = acx * cpx + acy * cpy + acz * cpz;
    if (d6 >= 0 && d5 <= d6) return pose(0, 1);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return pose(0, d2 / (d2 - d6 || 1));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const f = (d4 - d3) / (d4 - d3 + d5 - d6 || 1);
      return pose(1 - f, f);
    }
    const s = 1 / (va + vb + vc || 1);
    return pose(vb * s, vc * s);
  }

  /** Repousse la boule (p, r) hors des obstacles. Rend la normale du contact le plus fort, ou null. */
  function repousse(p, r) {
    let contact = null;
    for (let tour = 0; tour < 4; tour++) {
      let pire = null;
      passe++;
      for (const dx of [-r, r]) for (const dy of [-r, r]) for (const dz of [-r, r]) {
        for (const id of bon.cases.get(maille(p.x + dx, p.y + dy, p.z + dz)) || []) {
          if (vus[id] === passe) continue;
          vus[id] = passe;
          plusProche(id * 9, p.x, p.y, p.z);
          const ex = p.x - Q[0], ey = p.y - Q[1], ez = p.z - Q[2];
          const d = Math.hypot(ex, ey, ez);
          if (d < r && d > 1e-6 && (!pire || d < pire.d)) pire = { d, x: ex / d, y: ey / d, z: ez / d, r };
        }
      }
      for (const b of bon.boules) {
        const ex = p.x - b[0], ey = p.y - b[1], ez = p.z - b[2];
        const d = Math.hypot(ex, ey, ez);
        if (d < b[3] + r && d > 1e-6 && (!pire || d - b[3] < pire.d)) pire = { d: d - b[3], x: ex / d, y: ey / d, z: ez / d, r, arbre: true };
      }
      if (!pire) break;
      const e = pire.r - pire.d + 0.002;
      p.x += pire.x * e;
      p.y += pire.y * e;
      p.z += pire.z * e;
      contact ||= pire;
    }
    return contact;
  }

  /** Distance au premier obstacle dans la direction (ux, uy, uz), au plus max. */
  function devant(x, y, z, ux, uy, uz, max) {
    let mieux = max;
    passe++;
    const t = bon.t;
    let avant = -2;
    for (let d = 0; d <= mieux + PAS; d += PAS * 0.3) {
      const c = maille(x + ux * d, y + uy * d, z + uz * d);
      if (c === avant) continue;
      avant = c;
      for (const id of bon.cases.get(c) || []) {
        if (vus[id] === passe) continue;
        vus[id] = passe;
        const o = id * 9;
        const e1x = t[o + 3] - t[o], e1y = t[o + 4] - t[o + 1], e1z = t[o + 5] - t[o + 2];
        const e2x = t[o + 6] - t[o], e2y = t[o + 7] - t[o + 1], e2z = t[o + 8] - t[o + 2];
        const px = uy * e2z - uz * e2y, py = uz * e2x - ux * e2z, pz = ux * e2y - uy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (Math.abs(det) < 1e-9) continue;
        const f = 1 / det;
        const sx = x - t[o], sy = y - t[o + 1], sz = z - t[o + 2];
        const u = (sx * px + sy * py + sz * pz) * f;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const v = (ux * qx + uy * qy + uz * qz) * f;
        if (v < 0 || u + v > 1) continue;
        const l = (e2x * qx + e2y * qy + e2z * qz) * f;
        if (l > 0 && l < mieux) mieux = l;
      }
    }
    for (const b of bon.boules) {
      const ox = b[0] - x, oy = b[1] - y, oz = b[2] - z;
      const l = ox * ux + oy * uy + oz * uz;
      if (l < 0 || l - b[3] > mieux) continue;
      const e = ox * ox + oy * oy + oz * oz - l * l;
      if (e < b[3] * b[3]) mieux = Math.min(mieux, Math.max(0, l - Math.sqrt(b[3] * b[3] - e)));
    }
    return mieux;
  }

  return { suit, repousse, devant, etat: () => ({ triangles: bon.n, boules: bon.boules.length, mailles: bon.cases.size, encours: Boolean(neuf) }) };
}
