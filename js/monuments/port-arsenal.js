import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Port de l'Arsenal : bateaux à quai, pontons, écluse vers la Seine, entrée du tunnel sous la Bastille.
 * Le jardin de la rive est (boulevard de la Bastille) est dessiné par parcs.js (data/parcs/arsenal.json).
 * Axes locaux : +z vers la Seine, +x vers le boulevard de la Bastille ; rives relevées sur la BD TOPO de l'IGN.
 */
const ANGLE = 0.2914;
const OUEST = -23.5;
/** Rive est du bassin : [z, x], le bassin s'élargit à ses deux bouts. */
const EST = [[-257, 42.9], [-147, 15.4], [-105, 15.9], [102, 18.6], [175, 29], [280, 46]];
const rive = (z) => {
  for (let i = 1; i < EST.length; i++) {
    const [a, x0] = EST[i - 1];
    const [b, x1] = EST[i];
    if (z <= b) return x0 + ((x1 - x0) * (z - a)) / (b - a);
  }
  return 46;
};
const hasard = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Petit assembleur : des volumes colorés par sommet, fondus en une seule géométrie. */
function atelier() {
  const l = [];
  const ajoute = (geo, couleur, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(couleur);
    const t = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < t.length; i += 3) c.toArray(t, i);
    g.setAttribute('color', new THREE.BufferAttribute(t, 3));
    l.push(g);
  };
  return {
    ajoute,
    boite: (l2, h, p, c, x, y, z, ry = 0) => ajoute(new THREE.BoxGeometry(l2, h, p), c, x, y + h / 2, z, ry),
    tube: (r, h, c, x, y, z, n = 6, r2 = r) => ajoute(new THREE.CylinderGeometry(r2, r, h, n), c, x, y + h / 2, z),
    fin: () => (l.length ? mergeGeometries(l) : null),
  };
}

/** Coque : étrave à -z, flancs évasés, tableau arrière. */
function coque(demi, long, bas, haut, etrave, arriere = 0.8) {
  const N = 14;
  const P = [];
  const anneau = (y, k) => {
    const r = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const z = -long / 2 + t * long;
      const av = Math.min(1, (t * long) / etrave);
      const ar = Math.max(0, (t - 0.75) / 0.25);
      r.push([demi * k * Math.sin((av * Math.PI) / 2) ** 0.8 * (1 - ar * ar * (1 - arriere)), y, z * (0.93 + 0.07 * k)]);
    }
    return r;
  };
  const A = anneau(bas, 0.8);
  const B = anneau(haut, 1);
  const tri = (...s) => s.forEach((p) => P.push(...p));
  const m = ([x, y, z]) => [-x, y, z];
  for (let i = 0; i < N; i++) {
    tri(A[i], B[i], B[i + 1], A[i], B[i + 1], A[i + 1]);
    tri(m(A[i]), m(B[i + 1]), m(B[i]), m(A[i]), m(A[i + 1]), m(B[i + 1]));
    tri(B[i], m(B[i]), m(B[i + 1]), B[i], m(B[i + 1]), B[i + 1]);
  }
  tri(A[N], B[N], m(B[N]), A[N], m(B[N]), m(A[N]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.computeVertexNormals();
  return g;
}

const BLANC = 0xeeece4;
const TECK = 0x9a6b43;
const ACIER = 0xaab0b4;

/** Chaque type rend trois géométries : coque (teinte propre au bateau), dessus, vitres. */
const TYPES = {
  peniche() {
    const c = atelier(); const d = atelier(); const v = atelier();
    c.ajoute(coque(2.55, 38, -0.4, 1.25, 4.5, 0.75), 0xffffff);
    d.ajoute(coque(2.62, 38.2, 1.18, 1.36, 4.6, 0.75), BLANC);
    d.boite(3.9, 0.85, 19.5, 0xd9cdb2, 0, 1.3, -3.2);
    d.boite(4.1, 0.1, 19.8, 0x6d7478, 0, 2.15, -3.2);
    for (let z = -11; z <= 5; z += 2) for (const x of [-1.96, 1.96]) v.boite(0.06, 0.45, 1.1, 0xffffff, x, 1.52, z);
    d.boite(3.2, 1.05, 3.4, 0x8a4f2c, 0, 1.3, 9.6);
    v.boite(3.24, 0.7, 3.44, 0xffffff, 0, 2.3, 9.6);
    d.boite(3.6, 0.12, 4, BLANC, 0, 3, 9.6);
    d.boite(3.7, 0.7, 5, 0xd9cdb2, 0, 1.3, 14);
    d.boite(3.9, 0.1, 5.2, 0x6d7478, 0, 2, 14);
    for (const z of [12.8, 15.2]) for (const x of [-1.87, 1.87]) v.boite(0.05, 0.36, 1, 0xffffff, x, 1.52, z);
    d.tube(0.05, 2.6, ACIER, 0, 1.3, -16);
    for (const [x, z, k] of [[-1.1, -9, 0x4f7c3a], [1.1, -7.6, 0x5d8a42], [-1, 3.6, 0x4f7c3a], [1.15, 4.6, 0x688f45]]) {
      d.boite(0.8, 0.4, 0.8, 0xa3603c, x, 2.25, z);
      d.ajoute(new THREE.IcosahedronGeometry(0.62, 1), k, x, 3.0, z);
    }
    d.tube(0.45, 0.05, BLANC, 0.2, 3.0, -1, 10); d.tube(0.04, 0.75, ACIER, 0.2, 2.25, -1);
    d.tube(1.35, 0.35, 0xd8a24a, 0.2, 4.0, -1, 8, 0.05); d.tube(0.03, 1.9, ACIER, 0.2, 2.25, -1);
    return [c, d, v];
  },
  vedette() {
    const c = atelier(); const d = atelier(); const v = atelier();
    c.ajoute(coque(1.8, 11.5, -0.3, 1.15, 5, 0.9), 0xffffff);
    d.ajoute(coque(1.72, 11.3, 1.13, 1.2, 5, 0.9), TECK);
    d.boite(2.7, 0.75, 5.6, BLANC, 0, 1.15, 0.2);
    v.boite(2.74, 0.34, 4.9, 0xffffff, 0, 1.45, 0.3);
    d.boite(2.4, 0.5, 2.6, BLANC, 0, 1.9, 1.1);
    v.boite(2.2, 0.55, 2.2, 0xffffff, 0, 2.4, 1.1);
    d.boite(2.6, 0.08, 3, BLANC, 0, 2.95, 1.2);
    d.tube(0.03, 1.1, ACIER, 0, 3, 1.6);
    for (const x of [-1.3, 1.3]) d.boite(0.03, 0.03, 4.4, ACIER, x, 1.85, -3, x > 0 ? 0.14 : -0.14);
    return [c, d, v];
  },
  voilier() {
    const c = atelier(); const d = atelier(); const v = atelier();
    c.ajoute(coque(1.55, 10.5, -0.3, 1.0, 6, 0.6), 0xffffff);
    d.ajoute(coque(1.47, 10.3, 0.98, 1.05, 6, 0.6), TECK);
    d.boite(1.7, 0.42, 4, BLANC, 0, 1, -0.6);
    v.boite(1.74, 0.16, 3, 0xffffff, 0, 1.16, -0.6);
    d.tube(0.08, 12.4, ACIER, 0, 1, -1.4, 6, 0.05);
    d.ajoute(new THREE.CylinderGeometry(0.17, 0.2, 4.2, 7), 0x2f4a78, 0, 2.2, 0.8, 0, Math.PI / 2);
    d.boite(1.9, 0.05, 0.06, ACIER, 0, 8.4, -1.4);
    // Haubans et étais
    for (const [x, z] of [[1.4, -1.2], [-1.4, -1.2], [0, -5.1], [0, 4.9]]) {
      const a = new THREE.Vector3(x, 1.05, z); const b = new THREE.Vector3(0, 13.2, -1.4); const u = b.clone().sub(a);
      const g = new THREE.CylinderGeometry(0.014, 0.014, u.length(), 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), u.clone().normalize()));
      d.ajoute(g, ACIER, ...a.add(b).multiplyScalar(0.5).toArray());
    }
    return [c, d, v];
  },
  canot() {
    const c = atelier(); const d = atelier(); const v = atelier();
    c.ajoute(coque(1.2, 7, -0.25, 0.85, 3.4, 0.9), 0xffffff);
    d.ajoute(coque(1.12, 6.8, 0.83, 0.88, 3.4, 0.9), TECK);
    d.boite(1.6, 0.5, 2.2, BLANC, 0, 0.85, -0.6);
    v.boite(1.64, 0.26, 1.7, 0xffffff, 0, 1, -0.6);
    d.boite(1.7, 0.06, 2.4, 0x34557d, 0, 1.95, 1.4);
    for (const x of [-0.8, 0.8]) for (const z of [0.4, 2.4]) d.tube(0.025, 1.1, ACIER, x, 0.86, z, 4);
    return [c, d, v];
  },
};
const COQUES = {
  peniche: [0x23303c, 0x5b2620, 0x1f4a3f, 0x2b4468, 0x33302c],
  vedette: [0xf3f1ea, 0xe9e6dc, 0x27405f, 0xf5f3ee, 0x3d5a4b],
  voilier: [0xf4f2ec, 0xf4f2ec, 0x28466e, 0x7a2a28, 0xe8dfc9],
  canot: [0x9b5a30, 0xf0eee6, 0x2f6277, 0xb4452f],
};

function pierre() {
  const t = document.createElement('canvas');
  t.width = 256;
  t.height = 128;
  const c = t.getContext('2d');
  c.fillStyle = '#8e8676';
  c.fillRect(0, 0, 256, 128);
  for (let j = 0; j < 4; j++) for (let i = -1; i < 4; i++) {
    const v = 168 + ((i * 53 + j * 29 + i * j * 17 + 60) % 26);
    c.fillStyle = `rgb(${v + 6},${v - 2},${v - 20})`;
    c.fillRect(i * 64 + (j % 2) * 32 + 1, j * 32 + 1, 62, 30);
  }
  const m = new THREE.CanvasTexture(t);
  m.wrapS = THREE.RepeatWrapping;
  m.wrapT = THREE.RepeatWrapping;
  m.colorSpace = THREE.SRGBColorSpace;
  return m;
}

export function buildPortArsenal(scene) {
  const root = new THREE.Group();
  root.name = 'PortArsenal';
  root.position.set(1640, 0, 1520);
  root.rotation.y = -ANGLE;
  const port = new THREE.Group();
  port.name = 'ArsenalPort';
  const plaisance = new THREE.Group();
  plaisance.name = 'ArsenalPlaisance';
  root.add(port, plaisance);

  const peint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 });
  const matCoque = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.05 });
  const vitre = new THREE.MeshStandardMaterial({ color: 0x1b2a36, roughness: 0.12, metalness: 0.3, emissive: 0xffc27a, emissiveIntensity: 0 });
  const boule = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.4, emissive: 0xffd9a0, emissiveIntensity: 0 });
  const mur = new THREE.MeshStandardMaterial({ map: pierre(), roughness: 0.92 });

  const pose = (g, geo, mat, ombre = true) => {
    if (!geo) return null;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = ombre;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // --- Bateaux -------------------------------------------------------------------------------
  const places = { peniche: [], vedette: [], voilier: [], canot: [] };
  // Rive ouest (boulevard Bourdon) : les péniches habitées, en long
  for (let z = -212, i = 0; z < 262; z += 41.5, i++) if (Math.abs(z - 62) > 24) places.peniche.push([OUEST + 3.5, z, i % 3 ? 0 : Math.PI, 1]);
  // Rive est : les bateaux de plaisance, en épi le long des pontons
  const PONT = 62;
  const pontons = atelier();
  const lampes = [];
  for (let z = -238, i = 0; z < 262; i++) {
    const pas = 4.5;
    z += pas;
    if (Math.abs(z - PONT) < 7) continue;
    const x = rive(z);
    const h = hasard(i);
    const type = h < 0.4 ? 'vedette' : h < 0.78 ? 'voilier' : 'canot';
    const long = { vedette: 11.5, voilier: 10.5, canot: 7 }[type];
    if (hasard(i + 300) > 0.1) places[type].push([x - 3.4 - long / 2, z, (hasard(i + 90) > 0.35 ? -Math.PI / 2 : Math.PI / 2) + (hasard(i + 40) - 0.5) * 0.05, 0.92 + hasard(i + 7) * 0.12]);
    if (i % 2 === 0) {
      pontons.boite(8.5, 0.16, 0.75, 0xb59a72, x - 7, 0.42, z + pas / 2);
      pontons.tube(0.13, 2.1, 0x565c60, x - 11.1, 0, z + pas / 2, 7);
    }
    // Ponton continu le long du quai, et passerelles d'accès
    pontons.boite(2, 0.18, pas + 0.7, 0xa98d66, x - 2.1, 0.41, z);
    if (i % 6 === 3) {
      pontons.boite(2.6, 0.1, 1.2, ACIER, x + 0.1, 0.68, z);
      for (const s of [-0.58, 0.58]) { pontons.boite(2.6, 0.05, 0.05, ACIER, x + 0.1, 1.6, z + s); for (const u of [-1.1, 1.1]) pontons.boite(0.05, 0.9, 0.05, ACIER, x + 0.1 + u, 0.74, z + s); }
    }
    if (i % 4 === 1) { pontons.boite(0.22, 0.9, 0.22, 0x3d4d5c, x - 1.35, 0.58, z + 1.8); lampes.push([x - 1.35, 1.56, z + 1.8, 0.13]); }
  }
  // Ponton des visiteurs, au milieu du grand bassin sud
  pontons.boite(2.2, 0.18, 74, 0xa98d66, 4, 0.41, 218);
  for (let z = 184; z < 254; z += 5) for (const s of [-1, 1]) {
    const h = hasard(z + s * 17);
    const type = h < 0.5 ? 'voilier' : h < 0.85 ? 'vedette' : 'canot';
    if (z % 10 < 5 || h > 0.25) places[type].push([4 + s * (1.5 + { vedette: 5.9, voilier: 5.4, canot: 3.7 }[type]), z, s * -Math.PI / 2, 0.95]);
  }
  for (let z = 184; z < 255; z += 12) lampes.push([4, 1.2, z, 0.13]);
  pose(plaisance, pontons.fin(), peint);

  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const AXE = new THREE.Vector3(0, 1, 0);
  const flotte = [];
  for (const [type, liste] of Object.entries(places)) {
    const geos = TYPES[type]().map((a) => a.fin());
    [matCoque, peint, vitre].forEach((mat, k) => {
      if (!geos[k]) return;
      if (k !== 1) geos[k].deleteAttribute('color');
      const m = new THREE.InstancedMesh(geos[k], mat, liste.length);
      liste.forEach(([x, z, ry, e], i) => {
        m.setMatrixAt(i, M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(AXE, ry), new THREE.Vector3(e, e, e)));
        if (k === 0) m.setColorAt(i, new THREE.Color(COQUES[type][Math.floor(hasard(i * 3 + type.length) * COQUES[type].length)]));
      });
      m.castShadow = k < 2;
      m.receiveShadow = true;
      m.computeBoundingSphere();
      (type === 'peniche' ? port : plaisance).add(m);
      flotte.push(m);
    });
  }

  // --- Quais : mur de soutènement du boulevard Bourdon, bornes, passerelles des péniches ------
  const pierres = [];
  const bloc = (l, h, p, x, y, z, ry = 0) => {
    const g = new THREE.BoxGeometry(l, h, p);
    const q = g.attributes.position; const n = g.attributes.normal;
    for (let i = 0; i < q.count; i++) g.attributes.uv.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? q.getZ(i) : q.getX(i)) / 4, (Math.abs(n.getY(i)) > 0.5 ? q.getZ(i) : q.getY(i)) / 2);
    pierres.push(g.rotateY(ry).translate(x, y + h / 2, z));
  };
  const divers = atelier();
  for (let z = -250; z < 262; z += 8) {
    if (Math.abs(z + 4 - PONT) < 6) continue;
    bloc(0.45, 0.95, 7.6, -29.2, 0, z + 4);
    bloc(0.62, 0.12, 7.8, -29.2, 0.95, z + 4);
    // Vigne vierge qui déborde du mur
    for (let k = 0; k < 3; k++) if (hasard(z + k * 5) > 0.35) divers.ajoute(new THREE.IcosahedronGeometry(0.75 + hasard(z + k) * 0.4, 1).scale(0.6, 0.75, 1.5), [0x4b6e36, 0x5b7f3f, 0x74603a][k], -28.9, 0.75, z + 1.5 + k * 2.6);
  }
  for (const [, z] of places.peniche) {
    divers.boite(2.4, 0.1, 0.9, ACIER, OUEST + 0.4, 0.98, z + 5);
    for (const s of [-0.42, 0.42]) divers.boite(2.4, 0.05, 0.05, ACIER, OUEST + 0.4, 1.9, z + 5 + s);
    divers.boite(0.9, 0.42, 0.9, 0x8b7355, OUEST - 1.1, 0.56, z + 5);
    for (const u of [-13, 13]) divers.tube(0.16, 0.42, 0x24282c, OUEST - 0.5, 0.56, z + u, 8, 0.22);
  }

  // --- Tunnel sous la Bastille (au nord) --------------------------------------------------------
  {
    const s = new THREE.Shape();
    s.moveTo(-25, 0); s.lineTo(25, 0); s.lineTo(25, 4); s.lineTo(-25, 4); s.lineTo(-25, 0);
    const a = new THREE.Path();
    a.moveTo(-6, 0.01); a.lineTo(-6, 0.4); a.absellipse(0, 0.4, 6, 2.6, Math.PI, 0, true); a.lineTo(6, 0.01); a.lineTo(-6, 0.01);
    s.holes.push(a);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 20 });
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 2);
    pierres.push(g.translate(0, 0, -260.4));
    bloc(51, 0.3, 1.5, 0, 4, -259.9);
    for (let x = -24.5; x <= 24.6; x += 0.7) divers.tube(0.09, 0.75, 0xb9af9b, x, 4.3, -259.9, 6, 0.06);
    bloc(50.6, 0.18, 0.5, 0, 5.05, -259.9);
    divers.boite(12.6, 3.3, 0.1, 0x07090b, 0, 0, -260.45);
    for (const x of [-7.2, 7.2]) lampes.push([x, 3, -259.2, 0.2]);
  }

  // --- Écluse vers la Seine ----------------------------------------------------------------------
  const ecluse = new THREE.Group();
  {
    // Sas de 8 m entre (1547, 1806) et (1513,5, 1835,5), en coordonnées de la ville
    const c = Math.cos(ANGLE); const sn = Math.sin(ANGLE);
    const loc = (x, z) => [(x - 1640) * c + (z - 1520) * sn, -(x - 1640) * sn + (z - 1520) * c];
    const [x0, z0] = loc(1547, 1806); const [x1, z1] = loc(1513.5, 1835.5);
    ecluse.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    ecluse.rotation.y = Math.atan2(x1 - x0, z1 - z0);
    const D = Math.hypot(x1 - x0, z1 - z0) / 2;
    const e = atelier();
    for (const s of [-1, 1]) {
      for (const z of [-D + 5, D - 6]) {
        // Vantaux busqués, passerelle de manœuvre et garde-corps
        const ry = s * 0.32;
        e.boite(4.5, 1.5, 0.35, 0x2f4b3c, s * 2.05, -0.3, z - 0.7, ry);
        e.boite(4.5, 0.08, 0.9, 0x6f777a, s * 2.05, 1.2, z - 0.7, ry);
        for (const k of [0.55, 1]) e.boite(4.5, 0.05, 0.05, 0xf0efe9, s * 2.05, 1.2 + k, z - 0.3, ry);
        for (const u of [-2, 0, 2]) e.boite(0.05, 1, 0.05, 0xf0efe9, s * 2.05 + u * Math.cos(ry), 1.22, z - 0.3 - u * Math.sin(ry));
        e.tube(0.05, 2.6, 0x3a3f42, s * 5.2, 0.5, z - 3.4);
        lampes.push([ecluse, s * 5.2, 3.15, z - 3.4, 0.16]);
      }
      for (let z = 6; z < D - 2; z += 6) e.tube(0.15, 0.4, 0x24282c, s * 4.8, 0.56, z, 8, 0.2);
      // Feux de l'écluse
      e.tube(0.05, 2.4, 0x3a3f42, s * 5, 0.5, -D + 2);
      e.boite(0.3, 0.75, 0.22, 0x16181a, s * 5, 2.9, -D + 2);
    }
    // Poste de l'éclusier
    e.boite(4.4, 0.7, 4.4, 0xb9b1a2, 8.3, 0.1, 10);
    e.boite(4.2, 0.9, 4.2, 0xe2ddd0, 8.3, 0.8, 10);
    e.boite(5.2, 0.2, 5.2, 0x4b5358, 8.3, 3.1, 10);
    for (const u of [-2, 2]) for (const w of [-2, 2]) e.boite(0.2, 1.5, 0.2, 0xe2ddd0, 8.3 + u, 1.7, 10 + w);
    pose(ecluse, e.fin(), peint);
    const v = new THREE.BoxGeometry(4, 1.4, 4).translate(8.3, 2.4, 10);
    pose(ecluse, v, vitre, false);
    const feu = new THREE.MeshStandardMaterial({ color: 0x1f9d4d, emissive: 0x24ff70, emissiveIntensity: 1.6 });
    pose(ecluse, mergeGeometries([-5, 5].map((x) => new THREE.SphereGeometry(0.1, 8, 6).translate(x, 3.08, -D + 1.87))), feu, false);
    port.add(ecluse);
  }

  // --- Terrasse du jardin : pergolas, capitainerie, garde-corps ---------------------------------
  const jardin = atelier();
  for (const z0 of [-160, -118, 44]) {
    for (let z = 0; z <= 18; z += 3) {
      for (const x of [22.9, 25.3]) jardin.boite(0.14, 2.6, 0.14, 0x3f5a4b, x, 0.2, z0 + z);
      jardin.boite(3.2, 0.12, 0.12, 0x3f5a4b, 24.1, 2.86, z0 + z);
    }
    for (const x of [22.9, 25.3]) jardin.boite(0.12, 0.14, 18.6, 0x3f5a4b, x, 2.74, z0 + 9);
    for (let k = 0; k < 26; k++) jardin.ajoute(new THREE.IcosahedronGeometry(0.55 + hasard(k + z0) * 0.5, 1).scale(1.2, 0.5, 1.2), [0x55783c, 0x668b45, 0x9a7fb8][k % 3], 22.6 + hasard(k * 2 + z0) * 3, 3.05, z0 + hasard(k * 7 + z0) * 18);
  }
  // Capitainerie : pavillon bas vitré au bord de l'eau
  jardin.boite(6, 0.35, 15, 0xb8b0a0, 23.6, 0.1, 82);
  jardin.boite(5.6, 0.7, 14.4, 0xd8d3c6, 23.6, 0.45, 82);
  jardin.boite(7, 0.25, 16.4, 0x49545b, 23.6, 3.4, 82);
  for (let z = -7; z <= 7; z += 2) for (const x of [-2.75, 2.75]) jardin.boite(0.16, 2.3, 0.16, 0xe8e5dc, 23.6 + x, 1.15, 82 + z);
  pose(plaisance, jardin.fin(), peint);
  pose(plaisance, new THREE.BoxGeometry(5.3, 2.2, 14).translate(23.6, 2.3, 82), vitre, false);

  pose(port, divers.fin(), peint);
  pose(port, mergeGeometries(pierres.map((g) => { const h = g.index ? g.toNonIndexed() : g; h.clearGroups(); return h; })), mur);
  root.updateMatrixWorld(true);
  pose(port, mergeGeometries(lampes.map((l) => {
    if (typeof l[0] === 'number') return new THREE.SphereGeometry(l[3], 8, 6).translate(l[0], l[1], l[2]);
    const [g, x, y, z, r] = l;
    g.updateMatrix();
    return new THREE.SphereGeometry(r, 8, 6).translate(x, y, z).applyMatrix4(g.matrix);
  })), boule, false);

  scene.add(root);
  const p = new THREE.Vector3();
  let temps = 0;
  return {
    root,
    update(camera, glow, eco, dt = 0.016) {
      const loin = p.copy(camera.position).sub(root.position).length();
      const voir = loin < (eco ? 1100 : 2600);
      port.visible = voir;
      plaisance.visible = voir;
      if (!voir) return;
      vitre.emissiveIntensity = glow * 0.75;
      boule.emissiveIntensity = glow * 2.4;
      if (loin > 420) return;
      // Les bateaux respirent doucement avec l'eau
      temps += dt;
      flotte.forEach((m, i) => { m.position.y = Math.sin(temps * 0.9 + Math.floor(i / 3) * 1.7) * 0.035; });
    },
  };
}
