import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261231a';

/**
 * La tour Saint-Jacques, modélisée dans Blender (scripts/blender/tour_saint_jacques.py) et posée
 * sur l'emprise de la BD TOPO de l'IGN. Axes locaux : -x façade ouest, +z sud.
 * Le square est dessiné par monuments/parcs.js (data/parcs/saintjacques.json).
 */
const ANGLE = 0.367;

export function buildTourSaintJacques(scene) {
  const root = new THREE.Group();
  root.name = 'TourSaintJacquesMonument';
  root.rotation.y = -ANGLE;
  root.position.set(287.7, 0.05, 600.6);
  const exterieur = new THREE.Group();
  const pierre = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
  [[11.6, 50, 0, 0], [3.6, 57, -4.75, -4.75]].forEach(([l, h, x, z]) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(l, h, l), pierre);
    o.position.set(x, h / 2, z);
    exterieur.add(o);
  });
  root.add(exterieur);
  scene.add(root);
  root.updateMatrixWorld(true);
  let modele = null;
  return {
    root,
    /** Renvoie vrai quand la version affichée change (ombres portées à refaire). */
    update(camera, glow, eco, eclaire) {
      if (!root.visible) return false;
      modele ??= creeModeleBlender({ exterieur, root, eclaire, nom: 'SaintJacquesHD', dossier: './data/tour-saint-jacques/', charge: 3600, pres: 170, eco: true, salissure: 0.6 });
      const p = camera.position;
      const change = modele.regle(Math.hypot(p.x - root.position.x, Math.max(0, p.y - 55), p.z - root.position.z), false, eco);
      modele.update(glow);
      return change;
    },
  };
}
