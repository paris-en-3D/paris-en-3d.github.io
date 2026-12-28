import * as THREE from 'three';
import { getParisElevation } from './paris-data.js';
import { parseFacades } from './facades.js';
import { buildOsmBuildingsGroup } from './paris-osm.js';
import { geo, houppier, textureFeuilles, toile } from './monuments/jardin.js';

/**
 * ============================================================================
 * AUTOUR DES BOIS ET DE LA DÉFENSE
 * Neuilly, Puteaux, Courbevoie, Suresnes, Boulogne, Vincennes, Saint-Mandé, Charenton…
 * - immeubles réels, hauteur mesurée et époque : BD TOPO (IGN), data/banlieue.bin
 * - rues, voies ferrées, espaces verts et arbres : OpenStreetMap, data/banlieue-sol.json
 * Produit par scripts/carte-ville/16_banlieue.py. Chargé après la ville, affiché à l'approche.
 * ============================================================================
 */

const PORTEE = { eco: 2600, balanced: 5200, ultra: 8000 };
const ARBRES = { eco: 700, balanced: 1500, ultra: 2600 };
const TEINTES = { fond: 0xb5aea0, trottoir: 0xa9a59c, route: 0x43464a, pieton: 0xc4bcab, rail: 0x6f665c, sport: 0x8b7f63, vert: 0x5f7d47 };
const HAUTEURS = { fond: 0.02, vert: 0.1, sport: 0.11, rail: 0.1, trottoir: 0.12, pieton: 0.13, route: 0.09 };
const FEUILLAGES = [0x5c7a3a, 0x6d8a42, 0x4f6f38, 0x7d8f45, 0x5a7f4a].map((h) => new THREE.Color(h));
const NUL = new THREE.Matrix4().makeScale(0, 0, 0);
const hasard = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };

const VOIES = ['route', 'trottoir', 'pieton'];
/** Flaques de lumière des réverbères, tous les 30 m : leur place exacte n'est publiée que pour Paris. */
export const lueurs = () => toile(128, 128, (g) => {
  g.fillStyle = '#241a0e';
  g.fillRect(0, 0, 128, 128);
  for (const [x, y] of [[32, 32], [96, 96]]) {
    const d = g.createRadialGradient(x, y, 2, x, y, 46);
    d.addColorStop(0, 'rgba(255,196,120,0.95)');
    d.addColorStop(0.4, 'rgba(220,150,80,0.4)');
    d.addColorStop(1, 'rgba(120,80,40,0)');
    g.fillStyle = d;
    g.fillRect(0, 0, 128, 128);
  }
});

function solDuCarreau(d, noms) {
  const [p, n, c, u, idx] = [[], [], [], [], []];
  const t = new THREE.Color();
  for (const nom of noms) {
    const [v, tris] = d[nom];
    const base = p.length / 3;
    t.setHex(TEINTES[nom]);
    for (let i = 0; i < v.length; i += 2) {
      const [x, z] = [v[i] / 10, v[i + 1] / 10];
      p.push(x, getParisElevation(x, z) + HAUTEURS[nom], z);
      n.push(0, 1, 0);
      u.push(x / 42, z / 42);
      c.push(t.r, t.g, t.b);
    }
    for (const i of tris) idx.push(i + base);
  }
  const g = geo(p, n, c, u);
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

function formeArbre() {
  const src = new THREE.IcosahedronGeometry(1, 1).attributes.position;
  const [p, n, c] = [[], [], []];
  for (let i = 0; i < src.count; i++) {
    const [x, y, z] = [src.getX(i), src.getY(i), src.getZ(i)];
    const l = 0.6 + 0.45 * THREE.MathUtils.smoothstep(y, -0.9, 0.9);
    p.push(x * 3.1, 5.9 + y * 3.4, z * 3.1);
    n.push(x, y, z);
    c.push(l, l, l);
  }
  const tronc = new THREE.CylinderGeometry(0.16, 0.24, 3.4, 5, 1, true).toNonIndexed().attributes;
  for (let i = 0; i < tronc.position.count; i++) {
    p.push(tronc.position.getX(i), tronc.position.getY(i) + 1.6, tronc.position.getZ(i));
    n.push(tronc.normal.getX(i), 0, tronc.normal.getZ(i));
    c.push(1.05, 0.5, 0.75);
  }
  const g = geo(p, n, c, []);
  g.deleteAttribute('uv');
  return g;
}

export function buildBanlieue(scene, osmBldg, { version = '', qualite = () => 'balanced' } = {}) {
  const group = new THREE.Group();
  group.name = 'Banlieue';
  const matSol = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -0.4, polygonOffsetUnits: -2 });
  const matVoie = matSol.clone();
  Object.assign(matVoie, { emissive: new THREE.Color(0xffffff), emissiveMap: lueurs(), emissiveIntensity: 0 });
  const matFeuille = new THREE.MeshStandardMaterial({ vertexColors: true, map: textureFeuilles(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x1d2a13 });
  const matTronc = new THREE.MeshStandardMaterial({ color: 0x55463a, roughness: 0.94 });
  const matArbre = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, emissive: 0x1d2a13 });
  // Porte-matériaux invisible : lumière de nuit et météo s'y installent dès le départ
  const porteur = new THREE.Mesh(new THREE.BufferGeometry(), [matSol, matVoie, matArbre, matFeuille, matTronc]);
  porteur.visible = false;
  group.add(porteur);
  scene.add(group);

  const carreaux = [];
  let etat = 'attente';

  const lire = (f, type) => fetch(`./data/${f}${version}`).then((r) => { if (!r.ok) throw new Error(`${f} ${r.status}`); return r[type](); });

  async function charger() {
    etat = 'charge';
    try {
      const [bati, murs, sols] = await Promise.all([lire('banlieue.bin', 'arrayBuffer'), lire('banlieue-facades.bin', 'arrayBuffer'), lire('banlieue-sol.json', 'json')]);
      if (osmBldg) {
        const b = buildOsmBuildingsGroup(bati, parseFacades(murs), { matWalls: osmBldg.matWalls, matRoofs: osmBldg.matRoofs, tuile: 700 });
        b.group.name = 'BanlieueImmeubles';
        b.group.userData.osmBuildingTiles.forEach((t) => {
          const m = [t.wallsMesh, t.roofsMesh].filter(Boolean);
          m.forEach((q) => { q.matrixAutoUpdate = false; });
          carreaux.push({ x: t.cx, z: t.cz, r: 520, m, arbres: null });
        });
        group.add(b.group);
      }
      const forme = formeArbre();
      const o = new THREE.Object3D();
      const teinte = new THREE.Color();
      for (const d of sols) {
        // Une image entre deux carreaux : pas d'à-coup pendant la visite
        await new Promise((r) => { setTimeout(r, 0); });
        const m = [[Object.keys(TEINTES).filter((k) => !VOIES.includes(k)), matSol], [VOIES, matVoie]].map(([noms, mat]) => {
          const q = new THREE.Mesh(solDuCarreau(d, noms), mat);
          q.receiveShadow = true;
          q.matrixAutoUpdate = false;
          group.add(q);
          return q;
        });
        let arbres = null;
        const n = d.arbres.length / 2;
        if (n) {
          arbres = new THREE.InstancedMesh(forme, matArbre, n);
          for (let i = 0; i < n; i++) {
            const [x, z] = [d.arbres[i * 2] / 10, d.arbres[i * 2 + 1] / 10];
            const e = 0.8 + hasard(x + z * 1.7) * 0.7;
            o.position.set(x, getParisElevation(x, z), z);
            o.rotation.set(0, x, 0);
            o.scale.set(e, e * (0.95 + hasard(z) * 0.3), e);
            o.updateMatrix();
            arbres.setMatrixAt(i, o.matrix);
            arbres.setColorAt(i, teinte.copy(FEUILLAGES[Math.floor(hasard(x * 3 + z) * FEUILLAGES.length)]));
          }
          arbres.computeBoundingSphere();
          arbres.matrixAutoUpdate = false;
          group.add(arbres);
        }
        carreaux.push({ x: d.x, z: d.z, r: 640, m, arbres });
      }
      etat = 'pret';
    } catch (e) {
      etat = 'absent';
      console.warn('Abords de Paris indisponibles :', e.message);
    }
  }

  // Arbres détaillés autour du visiteur : chacun remplace alors sa silhouette lointaine
  const MAX = 220;
  const RAYON = 85;
  const pres = [[houppier(2.7, 8, 1), matFeuille], [new THREE.CylinderGeometry(0.17, 0.27, 4, 7), matTronc]].map(([f, mat]) => {
    const m = new THREE.InstancedMesh(f, mat, MAX);
    m.count = 0;
    m.castShadow = true;
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  pres[0].setColorAt(0, new THREE.Color(1, 1, 1));
  const [M, P, R, E, C] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Color()];
  const dernier = new THREE.Vector3(1e9, 0, 0);
  let caches = [];
  function detailler(cam) {
    if (dernier.distanceToSquared(cam) < 36) return;
    dernier.copy(cam);
    for (const [m, i, mat] of caches) { m.setMatrixAt(i, mat); m.instanceMatrix.needsUpdate = true; }
    caches = [];
    let n = 0;
    for (const c of carreaux) {
      if (!c.arbres?.visible || cam.y > 120 || Math.hypot(c.x - cam.x, c.z - cam.z) > c.r + RAYON) continue;
      const m = c.arbres;
      for (let i = 0; i < m.count && n < MAX; i++) {
        m.getMatrixAt(i, M);
        if (Math.hypot(M.elements[12] - cam.x, M.elements[13] + 5 - cam.y, M.elements[14] - cam.z) > RAYON) continue;
        caches.push([m, i, M.clone()]);
        m.getColorAt(i, C);
        M.decompose(P, R, E);
        M.compose(new THREE.Vector3(P.x, P.y + 1.8 * E.y, P.z), R, E);
        pres[1].setMatrixAt(n, M);
        M.compose(new THREE.Vector3(P.x, P.y + 6.2 * E.y, P.z), R, new THREE.Vector3(E.x * 3, E.y * 3.4, E.z * 3));
        pres[0].setMatrixAt(n, M);
        pres[0].setColorAt(n++, C);
        m.setMatrixAt(i, NUL);
        m.instanceMatrix.needsUpdate = true;
      }
    }
    pres.forEach((m) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; });
    pres[0].instanceColor.needsUpdate = true;
  }

  // Au sol dans un bois ou à La Défense, le Paris lointain est caché par les arbres et les immeubles
  let allege = false;
  function alleger(cam) {
    const tuiles = osmBldg?.group.userData.osmBuildingTiles;
    const oui = cam.y < 40 && Math.hypot(cam.x, cam.z) > 5600;
    if (!tuiles || (!oui && !allege)) return;
    allege = oui;
    for (const t of tuiles) {
      const v = !oui || Math.hypot(t.cx - cam.x, t.cz - cam.z) < 4300;
      if (t.wallsMesh) t.wallsMesh.visible = v;
      if (t.roofsMesh) t.roofsMesh.visible = v;
    }
  }

  let horloge = 1;
  function update(dt, nightFactor, cam) {
    const nf = Math.min(Math.max(nightFactor || 0, 0), 1);
    matArbre.emissiveIntensity = 1 - nf * 0.92;
    matFeuille.emissiveIntensity = 1 - nf * 0.92;
    matVoie.emissiveIntensity = THREE.MathUtils.smoothstep(nf, 0.3, 0.75) * 0.55;
    horloge += dt;
    if (!cam || horloge < 0.2) return;
    horloge = 0;
    const q = qualite();
    const portee = PORTEE[q] ?? PORTEE.balanced;
    if (etat === 'attente') {
      // Neuilly et La Défense à l'ouest, Vincennes au sud-est
      const e = Math.min(Math.hypot(cam.x + 6600, cam.z + 1200) - 2600, Math.hypot(cam.x - 6400, cam.z - 3000) - 2600);
      if (e < portee) charger();
      return;
    }
    alleger(cam);
    const pa = ARBRES[q] ?? ARBRES.balanced;
    for (const c of carreaux) {
      const e = Math.hypot(c.x - cam.x, c.z - cam.z) - c.r;
      const v = e < portee;
      for (const m of c.m) m.visible = v;
      if (c.arbres) c.arbres.visible = Math.hypot(Math.max(e, 0), cam.y * 0.7) < pa;
    }
    detailler(cam);
  }

  return { group, update, get pret() { return etat === 'pret' || etat === 'absent'; }, async toutCharger() { if (etat === 'attente') await charger(); while (etat === 'charge') await new Promise((r) => { setTimeout(r, 30); }); horloge = 1; } };
}
