import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261231a';

/**
 * Palais-Royal, modélisé dans Blender (scripts/blender/palais_royal.py) et posé sur l'emprise de la
 * BD TOPO de l'IGN : cour d'honneur, cour de l'Horloge, galerie d'Orléans, Comédie-Française, galeries du jardin.
 * Ici : les sols, « Les Deux Plateaux » de Daniel Buren (260 colonnes) et les fontaines de Pol Bury.
 * Axes locaux : origine au centre de la cour d'honneur, +z place du Palais-Royal, -z jardin.
 */
const ANGLE = 0.3325;
const TRAME = 3.19;

function toile(l, h, dessine) {
  const t = document.createElement('canvas');
  t.width = l;
  t.height = h;
  dessine(t.getContext('2d'));
  const c = new THREE.CanvasTexture(t);
  c.wrapS = THREE.RepeatWrapping;
  c.wrapT = THREE.RepeatWrapping;
  c.colorSpace = THREE.SRGBColorSpace;
  c.anisotropy = 8;
  return c;
}

/** Asphalte gris, et bandes de marbre noir et blanc d'une colonne à l'autre. */
const carteBuren = () => toile(256, 256, (c) => {
  c.fillStyle = '#77777a';
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)';
    c.fillRect((i * 97.3) % 256, (i * 57.7) % 256, 2, 2);
  }
  for (let i = 0; i < 18; i++) {
    c.fillStyle = i % 2 ? '#efece4' : '#1b1c1f';
    c.fillRect((i * 256) / 18, 0, 15, 14);
    c.fillRect(0, (i * 256) / 18, 14, 15);
  }
});
const carteDalles = () => toile(256, 256, (c) => {
  c.fillStyle = '#a49a89';
  c.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 8; j++) {
    for (let i = -1; i < 8; i++) {
      const v = 176 + ((i * 37 + j * 91 + i * j * 13) % 22);
      c.fillStyle = `rgb(${v + 8},${v},${v - 15})`;
      c.fillRect(i * 32 + (j % 2) * 16 + 1, j * 32 + 1, 30, 30);
    }
  }
});

function sols(g) {
  const plan = (x0, z0, x1, z1, y, map, pas) => {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) geo.attributes.uv.setXY(i, p.getX(i) / pas, -p.getZ(i) / pas);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true;
    g.add(m);
  };
  const dalles = carteDalles();
  const buren = carteBuren();
  buren.offset.set(0.5 + 7 / 256, -7 / 256); // les bandes passent sous les colonnes
  plan(-33, -24.4, 33, 24.6, 0.13, buren, TRAME);
  plan(-33, -49.6, 33, -27.8, 0.12, dalles, 3.2);
  plan(-1.9, 45, 35.9, 70, 0.12, dalles, 3.2);
}

/** 260 colonnes sur une trame de 3,19 m, à rayures verticales de 8,7 cm, en trois hauteurs. */
function deuxPlateaux(g) {
  const raies = toile(64, 4, (c) => {
    c.fillStyle = '#f2efe8';
    c.fillRect(0, 0, 32, 4);
    c.fillStyle = '#17181b';
    c.fillRect(32, 0, 32, 4);
  });
  raies.repeat.set(12, 1); // colonnes octogonales : trois raies de 8,7 cm par face
  const fut = new THREE.MeshStandardMaterial({ map: raies, roughness: 0.42, emissive: 0xffffff, emissiveMap: raies, emissiveIntensity: 0 });
  const dessus = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.5 });
  const geo = new THREE.CylinderGeometry(0.341, 0.341, 1, 8).toNonIndexed().translate(0, 0.5, 0);
  const groupes = geo.groups.slice();
  geo.computeVertexNormals();
  geo.groups = groupes;
  const colonnes = new THREE.InstancedMesh(geo, [fut, dessus, dessus], 260);
  colonnes.name = 'LesDeuxPlateaux';
  const m = new THREE.Matrix4();
  let n = 0;
  for (let i = 0; i < 20; i++) {
    for (let j = 0; j < 13; j++) {
      const tranchee = i === 13 || j === 4;
      const h = tranchee ? 1.45 : i > 13 && j > 4 ? 1.05 : (i + j * 3) % 7 === 0 ? 2.6 : i > 13 ? 0.62 + (12 - j) * 0.12 : 0.62;
      m.makeScale(1, h, 1).setPosition((i - 9.5) * TRAME, 0.13, (j - 6) * TRAME);
      colonnes.setMatrixAt(n++, m);
    }
  }
  colonnes.castShadow = true;
  colonnes.receiveShadow = true;
  colonnes.computeBoundingSphere();
  g.add(colonnes);
  // Tranchées couvertes de caillebotis : l'eau souterraine et les lumières de couleur, la nuit
  const grille = toile(64, 64, (c) => {
    c.fillStyle = '#101a1c';
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#5d6468';
    for (let i = 0; i < 8; i++) {
      c.fillRect(i * 8, 0, 2, 64);
      c.fillRect(0, i * 8, 64, 2);
    }
  });
  const lueurs = [];
  const bande = (x, z, l, p, teinte) => {
    const e = new THREE.PlaneGeometry(l, p).rotateX(-Math.PI / 2);
    const q = e.attributes.position;
    for (let i = 0; i < q.count; i++) e.attributes.uv.setXY(i, q.getX(i) / 0.7, q.getZ(i) / 0.7);
    const mat = new THREE.MeshStandardMaterial({ map: grille, roughness: 0.6, metalness: 0.2, emissive: teinte, emissiveIntensity: 0 });
    const o = new THREE.Mesh(e, mat);
    o.position.set(x, 0.17, z);
    o.receiveShadow = true;
    g.add(o);
    lueurs.push(mat);
  };
  bande(3.5 * TRAME, 0, 1.5, 48.6, 0x2fbf7a);
  bande(0, -2 * TRAME, 65.6, 1.5, 0x3f8fe0);
  return (glow) => {
    fut.emissiveIntensity = glow * 0.16;
    lueurs.forEach((l) => { l.emissiveIntensity = glow * 0.75; });
  };
}

/** Fontaines de Pol Bury : sphères d'acier poli posées sur l'eau. */
function polBury(g) {
  const ciel = toile(8, 128, (c) => {
    const d = c.createLinearGradient(0, 0, 0, 128);
    d.addColorStop(0, '#f4f8fc');
    d.addColorStop(0.42, '#b9cddd');
    d.addColorStop(0.52, '#6e685e');
    d.addColorStop(0.62, '#b5a88f');
    d.addColorStop(1, '#4b4a48');
    c.fillStyle = d;
    c.fillRect(0, 0, 8, 128);
  });
  const acier = new THREE.MeshStandardMaterial({ map: ciel, roughness: 0.18, metalness: 0.25, emissive: 0xffffff, emissiveMap: ciel, emissiveIntensity: 0.1 });
  const granit = new THREE.MeshStandardMaterial({ color: 0x8d8f91, roughness: 0.6 });
  const eau = new THREE.MeshStandardMaterial({ color: 0x33525a, roughness: 0.12, metalness: 0.3 });
  const boules = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 16), acier, 34);
  const m = new THREE.Matrix4();
  let n = 0;
  [-17, 17].forEach((x, k) => {
    [[7.4, 0.55, granit, 0.27], [6.8, 0.06, eau, 0.56]].forEach(([l, h, mat, y]) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(l, h, l), mat);
      o.position.set(x, y + 0.12, -38.7);
      o.receiveShadow = true;
      g.add(o);
    });
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4 + k;
      const d = 0.62 * Math.sqrt(i) + 0.15;
      const r = 0.42 + ((i * 7 + k * 3) % 5) * 0.09;
      m.makeScale(r, r, r).setPosition(x + Math.cos(a) * d * 1.05, 0.68 + r * 0.92, -38.7 + Math.sin(a) * d * 1.05);
      boules.setMatrixAt(n++, m);
    }
  });
  boules.castShadow = true;
  boules.computeBoundingSphere();
  g.add(boules);
}

function silhouette() {
  const g = new THREE.Group();
  const pierre = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
  [[-34.5, 24.6, 57.5, 45], [33, -59.5, 57.5, 25], [-58.4, -59.5, -33, 3], [-24.6, 45, -1.9, 71.5], [35.9, 45, 57.5, 71.5], [-85.4, 2.8, -34.5, 44.3], [-78.8, 44, -42.3, 52.4], [-59, -283, -46.2, -59.5], [46.6, -283, 51, -59.5], [-46.2, -283, 46.6, -279.1]].forEach(([x0, z0, x1, z1]) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 16, z1 - z0), pierre);
    o.position.set((x0 + x1) / 2, 8, (z0 + z1) / 2);
    g.add(o);
  });
  return g;
}

export function buildPalaisRoyal(scene) {
  const root = new THREE.Group();
  root.name = 'PalaisRoyalMonument';
  root.rotation.y = -ANGLE;
  root.position.set(-580.7, 0.05, -20.6);
  const exterieur = new THREE.Group();
  exterieur.name = 'PalaisRoyalPalais';
  exterieur.add(silhouette());
  const cours = new THREE.Group();
  cours.name = 'PalaisRoyalCours';
  sols(cours);
  const art = new THREE.Group();
  art.name = 'PalaisRoyalBuren';
  const nuit = deuxPlateaux(art);
  polBury(art);
  root.add(exterieur, cours, art);
  scene.add(root);
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  let modele = null;
  return {
    root,
    /** Renvoie vrai quand la version affichée change (ombres portées à refaire). */
    update(camera, glow, eco, eclaire) {
      if (!root.visible) return false;
      modele ??= creeModeleBlender({ exterieur, root, eclaire, nom: 'PalaisRoyalHD', dossier: './data/palais-royal/', charge: 3600, pres: 170, eco: true, croisees: true, verreJour: 0xffffff, verreNuit: 0.9, verreBase: 0, salissure: 0.3, leve: 0.42, ecoPres: 40, teintes: { ardoise: 0x7487a4 } });
      root.worldToLocal(p.copy(camera.position));
      const d = Math.hypot(Math.max(0, Math.abs(p.x) - 58), Math.max(0, p.y - 30), Math.max(0, -280 - p.z, p.z - 72));
      art.visible = d < 900;
      nuit(glow);
      const change = modele.regle(d, false, eco);
      modele.update(glow);
      return change;
    },
  };
}
