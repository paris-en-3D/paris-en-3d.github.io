import { adoucis, dos } from '../ponts-profil.js';
import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from '../perf-manager.js';

/**
 * ============================================================================
 * PONT DE LA CONCORDE — HAUTE FIDÉLITÉ ARCHITECTURALE (JEAN-RODOLPHE PERRONET, 1791)
 * - 5 arches surbaissées en pierre de taille (en partie issues de la Bastille)
 *   avec arche centrale navigable largement dégagée (58 m, intrados >= 6,55 m)
 * - 4 piles à avant-becs arrondis surmontées des colonnes doriques engagées
 *   signature de Perronet, corniche à modillons & balustrades classiques en pierre
 * - Chaussée élargie (35 m, 1930) avec marquage parisien reliant Place de la
 *   Concorde et Assemblée Nationale + 16 candélabres historiques en fonte
 * - Ultra-léger : ~10 draw calls (mergeStaticGroupByMaterial + InstancedMesh), 0 PointLight
 * ============================================================================
 */

export const PONT_CONCORDE_ENDPOINTS = {
  ax: -1817.3,
  az: -63.5, // Rive Droite — Place de la Concorde
  bx: -1900.7,
  bz: 68.9,  // Rive Gauche — Assemblée Nationale (Palais Bourbon)
  width: 35.0,
};

function createRoadwayTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Enrobé parisien gris-anthracite fin
  ctx.fillStyle = '#34383f';
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 3200; i++) {
    const x = (i * 137) % w;
    const y = (i * 263) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Bandes de rive claires
  ctx.fillStyle = 'rgba(232, 228, 218, 0.55)';
  ctx.fillRect(18, 0, 6, h);
  ctx.fillRect(w - 24, 0, 6, h);

  // Double ligne axiale continue
  ctx.fillStyle = 'rgba(242, 236, 220, 0.78)';
  ctx.fillRect(w * 0.5 - 6, 0, 4, h);
  ctx.fillRect(w * 0.5 + 2, 0, 4, h);

  // Voies discontinues latérales (4 voies larges)
  ctx.fillStyle = 'rgba(235, 232, 224, 0.62)';
  for (let y = 18; y < h; y += 64) {
    ctx.fillRect(w * 0.26 - 2, y, 4, 30);
    ctx.fillRect(w * 0.74 - 2, y, 4, 30);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 7);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLimestoneTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e2d8c5';
  ctx.fillRect(0, 0, s, s);

  const rows = 8;
  const rowH = s / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const cols = 4;
    const colW = s / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const shade = ((r * 19 + col * 37) % 14) - 7;
      ctx.fillStyle = `rgb(${224 + shade}, ${214 + shade}, ${195 + shade})`;
      ctx.fillRect(x + 1, y + 1, colW - 2, rowH - 2);
    }
    ctx.fillStyle = 'rgba(92, 82, 66, 0.18)';
    ctx.fillRect(0, y, s, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function buildPontConcordeHD(scene) {
  const { ax, az, bx, bz, width } = PONT_CONCORDE_ENDPOINTS;
  const dx = bx - ax;
  const dz = bz - az;
  const span = Math.hypot(dx, dz); // ~156.5 m
  const halfSpan = span * 0.5;
  const halfW = width * 0.5; // 17.5 m
  const roadW = 24.4;
  const sidewalkW = (width - roadW) * 0.5; // 5.3 m
  const cx = (ax + bx) * 0.5;
  const cz = (az + bz) * 0.5;
  const yaw = Math.atan2(dx, dz);

  const group = new THREE.Group();
  group.name = 'PontConcordeHD';
  group.position.set(cx, 0, cz);
  group.rotation.y = yaw;

  const staticGroup = new THREE.Group();
  group.add(staticGroup);

  // Matériaux partagés
  const texStone = createLimestoneTexture();
  const matLimestone = new THREE.MeshStandardMaterial({
    map: texStone,
    color: 0xe6dcc9,
    emissive: new THREE.Color(0xffd494),
    emissiveIntensity: 0.0,
    roughness: 0.82,
    metalness: 0.04,
  });
  const matStonePlinth = new THREE.MeshStandardMaterial({
    map: texStone,
    color: 0xc8bba4,
    emissive: new THREE.Color(0xffcb82),
    emissiveIntensity: 0.0,
    roughness: 0.88,
    metalness: 0.05,
  });
  const matSidewalk = new THREE.MeshStandardMaterial({
    color: 0xd6cfc0,
    roughness: 0.86,
    metalness: 0.03,
  });
  const matRoad = new THREE.MeshStandardMaterial({
    map: createRoadwayTexture(),
    roughness: 0.88,
    metalness: 0.04,
  });
  const matCastIron = new THREE.MeshStandardMaterial({
    color: 0x1f2825,
    roughness: 0.42,
    metalness: 0.65,
  });
  const matLampGlobe = new THREE.MeshStandardMaterial({
    color: 0xfff3d4,
    emissive: new THREE.Color(0xffcb78),
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.05,
  });

  // Profil en long élégamment cambré du tablier (raccord doux sur les quais aux extrémités,
  // sommet à y = 7.45 m au centre → intrados central >= 6.60 m au-dessus de l'eau)
  const DECK_CROWN_Y = 7.45;
  const DECK_END_Y = 0.62;
  const deckYAt = (zLocal) => {
    const u = THREE.MathUtils.clamp((zLocal + halfSpan) / span, 0, 1);
    return DECK_END_Y + Math.pow(Math.sin(u * Math.PI), 0.36) * (DECK_CROWN_Y - DECK_END_Y);
  };

  // 1. Tablier cambré (chaussée centrale + 2 larges trottoirs en granit + corniche à modillons)
  const DECK_SEGS = 28;
  const segLen = span / DECK_SEGS;
  for (let i = 0; i < DECK_SEGS; i++) {
    const z0 = -halfSpan + i * segLen;
    const z1 = z0 + segLen;
    const zMid = (z0 + z1) * 0.5;
    const y0 = deckYAt(z0);
    const y1 = deckYAt(z1);
    const yMid = (y0 + y1) * 0.5;
    const pitch = -Math.atan2(y1 - y0, segLen);
    const lenSloped = Math.hypot(segLen, y1 - y0) + 0.12;

    // Dalle structurale en pierre sous chaussée (épaisseur 0,80 m → intrados central = 6,65 m !)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.78, lenSloped), matLimestone);
    slab.position.set(0, yMid - 0.39, zMid);
    slab.rotation.x = pitch;
    slab.receiveShadow = true;
    slab.castShadow = true;
    staticGroup.add(slab);

    // Chaussée bitumée centrale
    const road = new THREE.Mesh(new THREE.BoxGeometry(roadW, 0.12, lenSloped), matRoad);
    road.position.set(0, yMid + 0.04, zMid);
    road.rotation.x = pitch;
    road.receiveShadow = true;
    staticGroup.add(road);

    // 2 larges trottoirs granit + corniche supérieure débordante
    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(sidewalkW, 0.24, lenSloped), matSidewalk);
      sw.position.set(side * (roadW * 0.5 + sidewalkW * 0.5), yMid + 0.12, zMid);
      sw.rotation.x = pitch;
      sw.receiveShadow = true;
      staticGroup.add(sw);

      // Corniche débordante sculptée sous le parapet
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, lenSloped), matLimestone);
      cornice.position.set(side * (halfW + 0.22), yMid - 0.10, zMid);
      cornice.rotation.x = pitch;
      staticGroup.add(cornice);

      // Socle inférieur & main courante supérieure de la balustrade en pierre
      const baseRail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.30, lenSloped), matLimestone);
      baseRail.position.set(side * (halfW - 0.35), yMid + 0.36, zMid);
      baseRail.rotation.x = pitch;
      staticGroup.add(baseRail);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, lenSloped), matLimestone);
      topRail.position.set(side * (halfW - 0.35), yMid + 1.24, zMid);
      topRail.rotation.x = pitch;
      staticGroup.add(topRail);
    }
  }

  // 2. 4 piles à avant-becs arrondis + 8 colonnes doriques engagées (signature Perronet 1791)
  // Arche centrale navigable : t ∈ [0.315, 0.685] = 58 m dégagés (croisière passe à t = 0.482 -> >26 m de toute pile !)
  const pierTs = [0.145, 0.315, 0.685, 0.855];
  const pierZs = pierTs.map((t) => -halfSpan + t * span);

  for (const pz of pierZs) {
    const dY = deckYAt(pz);
    const pierH = dY + 1.4;

    // Corps de pile massif traversant sous le tablier
    const body = new THREE.Mesh(new THREE.BoxGeometry(width - 0.4, pierH, 4.4), matStonePlinth);
    body.position.set(0, pierH * 0.5 - 1.8, pz);
    body.userData.socle = true;
    body.castShadow = true;
    body.receiveShadow = true;
    staticGroup.add(body);

    // Avant-becs semi-cylindriques + colonne dorique engagée amont & aval + dé de balustrade
    for (const side of [-1, 1]) {
      const cutX = side * (halfW + 0.15);

      // Socle d'avant-bec plongeant dans la Seine
      const cutBase = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.85, 3.2, 14), matStonePlinth);
      cutBase.position.set(cutX, -0.2, pz);
      cutBase.castShadow = true;
      cutBase.receiveShadow = true;
      staticGroup.add(cutBase);

      // Fût d'avant-bec arrondi jusqu'à la base de la colonne dorique
      const cutMid = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.45, 1.35, 14), matLimestone);
      cutMid.position.set(cutX, 2.0, pz);
      staticGroup.add(cutMid);

      // Colonne dorique engagée de Perronet (base attique + fût + chapiteau échine/abaque)
      const colBottom = 2.65;
      const colTop = dY - 0.45;
      const colH = Math.max(1.8, colTop - colBottom);

      const colBase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.34, 0.45, 12), matLimestone);
      colBase.position.set(cutX + side * 0.35, colBottom + 0.22, pz);
      staticGroup.add(colBase);

      const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.08, colH, 14), matLimestone);
      colShaft.position.set(cutX + side * 0.35, colBottom + colH * 0.5 + 0.25, pz);
      colShaft.castShadow = true;
      staticGroup.add(colShaft);

      const colEchinus = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.94, 0.36, 14), matLimestone);
      colEchinus.position.set(cutX + side * 0.35, colTop, pz);
      staticGroup.add(colEchinus);

      const colAbacus = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.34, 2.55), matLimestone);
      colAbacus.position.set(cutX + side * 0.35, colTop + 0.32, pz);
      staticGroup.add(colAbacus);

      // Piédestal de balustrade au droit de chaque pile
      const die = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.25, 2.45), matLimestone);
      die.position.set(side * (halfW - 0.35), dY + 0.80, pz);
      staticGroup.add(die);
    }
  }

  // Culées pierre aux deux extrémités (raccord propre Quai des Tuileries & Quai d'Orsay)
  for (const endSign of [-1, 1]) {
    const ez = endSign * (halfSpan - 1.8);
    const eY = deckYAt(ez);
    const abut = new THREE.Mesh(new THREE.BoxGeometry(width + 1.4, eY + 2.2, 5.2), matStonePlinth);
    abut.position.set(0, (eY - 2.2) * 0.5, ez);
    abut.userData.socle = true;
    staticGroup.add(abut);

    for (const side of [-1, 1]) {
      const endDie = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.45, 2.6), matLimestone);
      endDie.position.set(side * (halfW - 0.35), eY + 0.90, ez);
      endDie.userData.pose = eY;
      staticGroup.add(endDie);
    }
  }

  // 3. 5 arches surbaissées en pierre (bandeaux à claveaux + clés de voûte amont & aval)
  const archZones = [
    { z0: -halfSpan + 3.0, z1: pierZs[0] - 2.1, crownY: 5.05 },
    { z0: pierZs[0] + 2.1, z1: pierZs[1] - 2.1, crownY: 6.05 },
    { z0: pierZs[1] + 2.1, z1: pierZs[2] - 2.1, crownY: 6.62 }, // Grande arche centrale navigable (58 m, >= 6,62 m!)
    { z0: pierZs[2] + 2.1, z1: pierZs[3] - 2.1, crownY: 6.05 },
    { z0: pierZs[3] + 2.1, z1: halfSpan - 3.0,  crownY: 5.05 },
  ];

  const ARCH_SEGS = 14;
  for (const arch of archZones) {
    const aLen = arch.z1 - arch.z0;
    const zCenter = (arch.z0 + arch.z1) * 0.5;
    const springY = 2.25;
    const rise = Math.max(1.2, arch.crownY - springY);

    for (const side of [-1, 1]) {
      const fx = side * (halfW - 0.15);
      for (let s = 0; s < ARCH_SEGS; s++) {
        const u0 = s / ARCH_SEGS;
        const u1 = (s + 1) / ARCH_SEGS;
        const za = arch.z0 + u0 * aLen;
        const zb = arch.z0 + u1 * aLen;
        const zm = (za + zb) * 0.5;

        // Profil elliptique surbaissé caractéristique de Perronet
        const ya = springY + Math.pow(Math.sin(u0 * Math.PI), 0.52) * rise;
        const yb = springY + Math.pow(Math.sin(u1 * Math.PI), 0.52) * rise;
        const ym = (ya + yb) * 0.5;
        const segD = Math.hypot(zb - za, yb - ya) + 0.15;
        const segPitch = -Math.atan2(yb - ya, zb - za);

        // Bandeau mouluré de voussoirs en saillie
        const ring = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, segD), matLimestone);
        ring.position.set(fx, ym, zm);
        ring.rotation.x = segPitch;
        staticGroup.add(ring);

        // Tympan de pierre comblant l'espace entre l'extrados de l'arche et le tablier
        const topY = deckYAt(zm) - 0.35;
        const spandrelH = topY - (ym + 0.25);
        if (spandrelH > 0.12) {
          const spandrel = new THREE.Mesh(new THREE.BoxGeometry(0.75, spandrelH, zb - za + 0.08), matStonePlinth);
          spandrel.position.set(side * (halfW - 0.55), ym + 0.25 + spandrelH * 0.5, zm);
          staticGroup.add(spandrel);
        }
      }

      // Clé de voûte sculptée en saillie au sommet de chaque arche
      const keystone = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.15, 1.15), matLimestone);
      keystone.position.set(side * (halfW + 0.06), arch.crownY + 0.12, zCenter);
      staticGroup.add(keystone);
    }
  }

  const douceur = { L: span, ancien: (s) => deckYAt(s - halfSpan), neuf: (s) => 0.1 + dos(s, span, 6.0), n: DECK_SEGS, large: halfW };
  adoucis(group, douceur);
  mergeStaticGroupByMaterial(staticGroup);
  staticGroup.userData.fixe = true;

  // 4. Balustres classiques en pierre (1 seul InstancedMesh pour ~200 balustres !)
  const balusterPositions = [];
  for (const side of [-1, 1]) {
    const bxPos = side * (halfW - 0.35);
    for (let z = -halfSpan + 4.0; z <= halfSpan - 4.0; z += 1.45) {
      // Saute les emplacements occupés par les piédestaux de piles
      let onPier = false;
      for (let k = 0; k < pierZs.length; k++) {
        if (Math.abs(z - pierZs[k]) < 1.55) {
          onPier = true;
          break;
        }
      }
      if (!onPier) balusterPositions.push({ x: bxPos, y: deckYAt(z) + 0.80, z });
    }
  }
  const balGeo = new THREE.CylinderGeometry(0.09, 0.13, 0.72, 6);
  const balInst = new THREE.InstancedMesh(balGeo, matLimestone, balusterPositions.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < balusterPositions.length; i++) {
    const p = balusterPositions[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    balInst.setMatrixAt(i, dummy.matrix);
  }
  balInst.instanceMatrix.needsUpdate = true;
  group.add(balInst);

  // 5. 16 candélabres parisiens historiques en fonte + globes lumineux (2 InstancedMeshes)
  const lampZs = [
    -halfSpan + 3.0,
    pierZs[0],
    pierZs[1],
    (pierZs[1] + pierZs[2]) * 0.5,
    pierZs[2],
    pierZs[3],
    halfSpan - 3.0,
  ];
  const lampSpots = [];
  for (const side of [-1, 1]) {
    for (const lz of lampZs) {
      lampSpots.push({ x: side * (halfW - 0.35), y: deckYAt(lz) + 1.42, z: lz });
    }
  }
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.22, 3.6, 8);
  const globeGeo = new THREE.SphereGeometry(0.36, 10, 8);
  const lampPoles = new THREE.InstancedMesh(poleGeo, matCastIron, lampSpots.length);
  const lampGlobes = new THREE.InstancedMesh(globeGeo, matLampGlobe, lampSpots.length);
  for (let i = 0; i < lampSpots.length; i++) {
    const s = lampSpots[i];
    dummy.position.set(s.x, s.y + 1.8, s.z);
    dummy.updateMatrix();
    lampPoles.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.x, s.y + 3.78, s.z);
    dummy.updateMatrix();
    lampGlobes.setMatrixAt(i, dummy.matrix);
  }
  lampPoles.instanceMatrix.needsUpdate = true;
  lampGlobes.instanceMatrix.needsUpdate = true;
  group.add(lampPoles, lampGlobes);

  adoucis(group, douceur);
  if (scene) scene.add(group);

  function update(_dt, nightFactor = 0) {
    const glow = Math.max(0, (nightFactor - 0.15) / 0.85);
    matLampGlobe.emissiveIntensity = 0.28 + glow * 2.5;
    matLimestone.emissiveIntensity = glow * 0.12;
    matStonePlinth.emissiveIntensity = glow * 0.08;
  }

  return { group, update };
}
