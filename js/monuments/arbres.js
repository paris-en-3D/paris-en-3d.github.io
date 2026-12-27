import * as THREE from 'three';

/**
 * Arbres instanciés (2 draw calls) à partir de la liste réelle [x, z, hauteur].
 * groundAt(x, z) donne la hauteur du sol dans le repère du groupe renvoyé.
 */
export function buildArbres(liste, { groundAt = () => 0, offsetX = 0, offsetZ = 0 } = {}) {
  const group = new THREE.Group();
  group.name = 'ArbresReels';
  const matTrunk = new THREE.MeshStandardMaterial({ color: 0x4f3d2e, roughness: 0.92 });
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0x55773f, roughness: 0.86 });
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.6, 1, 1, 6), matTrunk, liste.length);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), matLeaf, liste.length);
  const o = new THREE.Object3D();
  const tint = new THREE.Color();
  liste.forEach(([wx, wz, h], i) => {
    const x = wx - offsetX;
    const z = wz - offsetZ;
    const y = groundAt(x, z);
    const r = Math.min(4.6, 1.1 + h * 0.24);
    const crownH = h * 0.66;
    o.rotation.set(0, i * 1.7, 0);
    o.position.set(x, y + h * 0.22, z);
    o.scale.set(0.1 + h * 0.016, h * 0.44, 0.1 + h * 0.016);
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    o.position.set(x, y + h - crownH * 0.5, z);
    o.scale.set(r, crownH * 0.5, r * 0.94);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    const s = 0.84 + ((i * 29) % 15) * 0.02;
    tint.setRGB(s * (0.94 + (i % 5) * 0.04), s * 1.05, s * 0.82);
    crowns.setColorAt(i, tint);
  });
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  // De loin, houppier allégé (20 triangles au lieu de 80)
  const near = crowns.geometry;
  const far = new THREE.IcosahedronGeometry(1.06, 0);
  far.setAttribute('normal', new THREE.BufferAttribute(far.attributes.position.array.slice(), 3));
  far.normalizeNormals();
  const eye = new THREE.Vector3();
  crowns.onBeforeRender = (renderer, scene, camera) => {
    eye.setFromMatrixPosition(camera.matrixWorld);
    crowns.worldToLocal(eye);
    const d = eye.distanceTo(crowns.boundingSphere.center) - crowns.boundingSphere.radius;
    crowns.castShadow = d < 160;
    crowns.geometry = d > 90 ? far : near; // pris en compte à l'image suivante
  };
  crowns.castShadow = true;
  crowns.receiveShadow = true;
  group.add(trunks, crowns);
  return group;
}
