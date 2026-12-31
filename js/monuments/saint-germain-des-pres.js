import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261231a';

/**
 * L'église Saint-Germain-des-Prés, modélisée dans Blender (scripts/blender/saint_germain_des_pres.py)
 * et posée sur l'emprise de la BD TOPO de l'IGN. Axes locaux : -x clocher-porche, +x chevet, +z boulevard.
 */
const ANGLE = 0.24786;

export function buildSaintGermain(scene) {
  const root = new THREE.Group();
  root.name = 'SaintGermainMonument';
  root.rotation.y = -ANGLE;
  root.position.set(-777, 0.05, 1046);
  const exterieur = new THREE.Group();
  const pierre = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
  const ardoise = new THREE.MeshStandardMaterial({ color: 0x4a5059, roughness: 0.7 });
  const bloc = (l, h, p, x, y, z, m) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(l, h, p), m);
    o.position.set(x, y + h / 2, z);
    exterieur.add(o);
  };
  bloc(9.6, 34, 9.6, -40.1, 0, -0.6, pierre);
  bloc(44, 8, 22.8, -14, 0, -0.5, pierre);
  bloc(76, 17.6, 11.4, 4, 0, 0, pierre);
  bloc(76, 5, 6, 4, 17.6, 0, ardoise);
  bloc(9.6, 17.6, 32, 11.8, 0, 0.2, pierre);
  bloc(34, 8, 29, 33, 0, 0.8, pierre);
  bloc(18.7, 8.6, 18, -35.6, 0, 14, pierre);
  const fleche = new THREE.Mesh(new THREE.ConeGeometry(5.6, 20, 8), ardoise);
  fleche.position.set(-40.1, 44, -0.6);
  exterieur.add(fleche);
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
      modele ??= creeModeleBlender({ exterieur, root, eclaire, nom: 'SaintGermainHD', dossier: './data/saint-germain/', charge: 3600, pres: 170, eco: true, salissure: 0.55, teintes: { ardoise: 0x7487a4, bois: 0x5d2f22 } });
      root.worldToLocal(p.copy(camera.position));
      const change = modele.regle(Math.hypot(Math.max(0, Math.abs(p.x - 6) - 48), Math.max(0, p.y - 40), Math.max(0, Math.abs(p.z) - 16)), false, eco);
      modele.update(glow);
      return change;
    },
  };
}
