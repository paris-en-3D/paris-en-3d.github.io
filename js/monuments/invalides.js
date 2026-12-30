import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261230i';

/**
 * L'Hôtel national des Invalides, modélisé dans Blender (scripts/blender/invalides.py) :
 * église du Dôme, église Saint-Louis, hôtel de Libéral Bruant, cour d'honneur, fossés et canons.
 * Posé sur l'emprise de la BD TOPO de l'IGN. Axes locaux : -z façade nord (Esplanade), +z Dôme et place Vauban.
 */
const ANGLE = 0.0731;
const DOME = [-2375.26, 931.55];
const AXE = 0.6; // m : axe de symétrie de l'hôtel par rapport au centre du Dôme
const COURS = [[0, -163, 62.6, 101], [64.4, -192, 38, 44], [64.4, -134, 38, 44], [-64.4, -192, 38, 44], [-64.4, -134, 38, 44]];

/** Silhouette simple, le temps que le modèle arrive. */
function silhouette() {
  const g = new THREE.Group();
  const pierre = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
  const ardoise = new THREE.MeshStandardMaterial({ color: 0x4a5059, roughness: 0.7 });
  const or = new THREE.MeshStandardMaterial({ color: 0xb89344, roughness: 0.4, metalness: 0.5 });
  const bloc = (l, h, p, x, y, z, m) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);
    o.position.set(x, y + h / 2, z);
    g.add(o);
  };
  const aile = (l, p, x, z, h = 14.4) => { bloc(l, h, p, x, 0, z, pierre); bloc(l - 5, 4, p - 5, x, h, z, ardoise); };
  aile(200, 13.4, 0, -221);
  aile(200, 13.4, 0, -105);
  [-1, 1].forEach((q) => {
    aile(13.4, 103, q * 38.8, -163);
    aile(13.4, 103, q * 90, -163);
    aile(96, 12, q * 88, 16, 8.4);
    aile(96, 12, q * 88, -38, 8.4);
    aile(10, 120, q * 132, -40, 8.4);
    aile(10, 120, q * 45, -40, 8.4);
  });
  bloc(50, 28.2, 50, 0, 0, 0, pierre);
  bloc(25, 17, 62, 0, 0, -67, pierre);
  const cyl = (r0, r1, h, y, m, n = 24) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, h, n), m);
    o.position.y = y + h / 2;
    g.add(o);
  };
  cyl(16, 14.5, 29, 28.2, pierre);
  const coupole = new THREE.Mesh(new THREE.SphereGeometry(13.8, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), or);
  coupole.scale.y = 1.8;
  coupole.position.y = 57.2;
  g.add(coupole);
  cyl(3.4, 2.4, 11, 81, or, 8);
  cyl(1.4, 0.1, 15, 92, or, 8);
  return g;
}

/** Pavés des cours et de l'allée centrale. */
function paves() {
  const t = document.createElement('canvas');
  t.width = 256;
  t.height = 256;
  const c = t.getContext('2d');
  c.fillStyle = '#8f8a80';
  c.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 16; j++) {
    for (let i = -1; i < 16; i++) {
      const v = 146 + ((i * 37 + j * 91 + i * j * 13) % 34);
      c.fillStyle = `rgb(${v + 6},${v},${v - 11})`;
      c.fillRect(i * 16 + (j % 2) * 8 + 1, j * 16 + 1, 14, 14);
    }
  }
  const carte = new THREE.CanvasTexture(t);
  carte.wrapS = THREE.RepeatWrapping;
  carte.wrapT = THREE.RepeatWrapping;
  carte.repeat.set(1 / 3.2, 1 / 3.2);
  carte.colorSpace = THREE.SRGBColorSpace;
  carte.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: carte, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const formes = COURS.map(([x, z, l, p]) => {
    const f = new THREE.Shape();
    f.moveTo(x - l / 2, -z - p / 2);
    f.lineTo(x + l / 2, -z - p / 2);
    f.lineTo(x + l / 2, -z + p / 2);
    f.lineTo(x - l / 2, -z + p / 2);
    return f;
  });
  const o = new THREE.Mesh(new THREE.ShapeGeometry(formes), m);
  o.rotation.x = -Math.PI / 2;
  o.position.y = 0.13;
  o.receiveShadow = true;
  o.name = 'PavesInvalides';
  return o;
}

export function buildInvalides(scene) {
  const root = new THREE.Group();
  root.name = 'InvalidesMonument';
  root.rotation.y = -ANGLE;
  root.position.set(DOME[0] + AXE * Math.cos(ANGLE), 0.05, DOME[1] + AXE * Math.sin(ANGLE));
  const exterieur = new THREE.Group();
  exterieur.add(silhouette());
  root.add(exterieur, paves());
  scene.add(root);
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  let modele = null;
  return {
    root,
    /** Renvoie vrai quand la version affichée change (ombres portées à refaire). */
    update(camera, glow, eco, eclaire) {
      if (!root.visible) return false;
      modele ??= creeModeleBlender({ exterieur, root, eclaire, nom: 'InvalidesHD', dossier: './data/invalides/', charge: 5200, pres: 210, eco: true, croisees: true, verreJour: 0xffffff, verreNuit: 0.9, verreBase: 0, plomb: 2.2, salissure: 0.45, teintes: { ardoise: 0x7487a4, cuivre: 0x5d6a55, bois: 0x3d2a1b } });
      // Distance au bâtiment, pas à son centre : il mesure 330 m de long
      root.worldToLocal(p.copy(camera.position));
      const d = Math.hypot(Math.max(0, Math.abs(p.x) - 100), Math.max(0, p.y - 100), Math.max(0, -235 - p.z, p.z - 32));
      const change = modele.regle(d, false, eco);
      modele.update(glow);
      return change;
    },
  };
}
