import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261231a';

/**
 * Place des Vosges, modélisée dans Blender (scripts/blender/place_vosges.py) sur les alignements de la
 * BD TOPO de l'IGN : trente-six pavillons de brique et de pierre, sur une galerie ouverte où l'on circule.
 * Les murs que le vélo rencontre sont dans velo-terrain.js (murs du fond et piles des arcades).
 */
const ANGLE = 0.247;

export function buildPlaceVosges(scene) {
  const root = new THREE.Group();
  root.name = 'PlaceVosgesMonument';
  root.rotation.y = -ANGLE;
  root.position.set(1503, 0.05, 865);
  const exterieur = new THREE.Group();
  const brique = new THREE.MeshStandardMaterial({ color: 0xa8604a, roughness: 0.9 });
  const ardoise = new THREE.MeshStandardMaterial({ color: 0x5a6675, roughness: 0.7 });
  [[-70.5, 70.6, 69.3, 84], [-70.5, -84.7, 69.3, -71.3], [-83.9, -60.7, -70.5, 84], [69.3, -60.8, 82.7, 84]].forEach(([x0, z0, x1, z1]) => {
    [[13.2, 0, brique, 0], [6, 13.2, ardoise, 6]].forEach(([h, y, m, r]) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - r, h, z1 - z0 - r), m);
      o.position.set((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
      exterieur.add(o);
    });
  });
  root.add(exterieur);
  scene.add(root);
  root.updateMatrixWorld(true);
  const p = new THREE.Vector3();
  let modele = null;
  return {
    root,
    /** Renvoie vrai quand la version affichée change (ombres portées à refaire). */
    update(camera, glow, eco, eclaire) {
      if (!root.visible) return false;
      modele ??= creeModeleBlender({ exterieur, root, eclaire, nom: 'PlaceVosgesHD', dossier: './data/place-vosges/', charge: 3200, pres: 150, eco: true, croisees: true, briques: true, verreJour: 0xffffff, verreNuit: 0.9, verreBase: 0, salissure: 0.2, leve: 0.42, ecoPres: 40, teintes: { ardoise: 0x7f93ad } });
      root.worldToLocal(p.copy(camera.position));
      const change = modele.regle(Math.hypot(Math.max(0, Math.abs(p.x) - 78), Math.max(0, p.y - 25), Math.max(0, Math.abs(p.z) - 80)), false, eco);
      modele.update(glow);
      return change;
    },
  };
}
