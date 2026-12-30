import * as THREE from 'three';
import { creeModeleBlender } from './notre-dame-hd.js?v=20261230i';

/**
 * La Sainte-Chapelle, modélisée dans Blender (scripts/blender/sainte_chapelle.py),
 * posée sur l'emprise relevée par l'IGN dans la cour du Palais de Justice.
 * Axes locaux : -x façade ouest, +x chevet, +z sud.
 */
const POSITION = new THREE.Vector3(1.7, 0.04, 890.9);
const ANGLE = 0.5404;
const AXE = -0.35; // m : l'axe de la chapelle par rapport au centre de l'emprise
const PAS = 1.065; // m : largeur d'une lancette et de son meneau
const TRAVEES = [[-5.25, -8.225], [0.7, -2.275], [6.65, 3.675], [12.6, 9.625], [99, 13.9]]; // [fin, milieu]
const CHEVET = 15.2;

/** Un médaillon par lancette : centre de la travée au milieu du motif, pans du chevet compris. */
function poseVerre(x, y, z, nx) {
  let u;
  if (nx < -100) u = z;
  else if (x > CHEVET) {
    const pan = Math.round(Math.atan2(z, x - CHEVET) / (Math.PI / 5)) * (Math.PI / 5);
    u = z * Math.cos(pan) - (x - CHEVET) * Math.sin(pan);
  } else u = x - TRAVEES.find(([fin]) => x < fin)[1];
  return [u / PAS, y / (PAS * 2)];
}

/** Silhouette simple, le temps que le modèle arrive. */
function silhouette() {
  const g = new THREE.Group();
  const pierre = new THREE.MeshStandardMaterial({ color: 0xd9ccb2, roughness: 0.9 });
  const ardoise = new THREE.MeshStandardMaterial({ color: 0x4a5059, roughness: 0.7 });
  const corps = new THREE.Mesh(new THREE.BoxGeometry(32, 28.4, 12.6), pierre);
  corps.position.set(4, 14.2, 0);
  const toit = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.3, 12.8, 4, 1), ardoise);
  toit.rotation.y = Math.PI / 4;
  toit.scale.set(2.6, 1, 1.1);
  toit.position.set(3, 34.8, 0);
  const fleche = new THREE.Mesh(new THREE.ConeGeometry(1.7, 34, 8), ardoise);
  fleche.position.set(0.7, 58, 0);
  g.add(corps, toit, fleche);
  return g;
}

export function buildSainteChapelle(scene) {
  const root = new THREE.Group();
  root.name = 'SainteChapelleMonument';
  root.rotation.y = -ANGLE;
  root.position.set(POSITION.x - Math.sin(ANGLE) * AXE, POSITION.y, POSITION.z + Math.cos(ANGLE) * AXE);
  root.add(silhouette());
  scene.add(root);
  root.updateMatrixWorld(true);
  let modele = null;
  return {
    root,
    /** Renvoie vrai quand la version affichée change (ombres portées à refaire). */
    update(camera, glow, eco, eclaire) {
      if (!root.visible) return false;
      modele ??= creeModeleBlender({ exterieur: root, root, eclaire, nom: 'SainteChapelleHD', dossier: './data/sainte-chapelle/', charge: 9000, pres: 260, eco: true, poseVerre, verreJour: 0x8d92a6, verreNuit: 0.75, verreBase: 0.1, plomb: 2.9 });
      const { x, y, z } = camera.position;
      const change = modele.regle(Math.hypot(x - POSITION.x, y - 25, z - POSITION.z), false, eco);
      modele.update(glow);
      return change;
    },
  };
}
