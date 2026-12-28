import * as THREE from 'three';
import { mergeStaticGroupByMaterial } from './perf-manager.js';
import { getParisElevation } from './paris-data.js';
import { champsLocalToWorld } from './monuments/champs-elysees.js';
import { GARNIER_WORLD_POS, GARNIER_ROT_Y, GARNIER_SCALE_XZ } from './monuments/palais-garnier.js';
import { NOTRE_DAME_WORLD_POS, NOTRE_DAME_ROT_Y } from './monuments/notre-dame.js';
import { SACRE_COEUR_WORLD_POS, SACRE_COEUR_ROT_Y, TERTRE } from './monuments/sacre-coeur.js';
import { PANTHEON_WORLD_POS, PANTHEON_ROT_Y } from './monuments/pantheon.js';
import { SAINT_EUSTACHE_WORLD_POS, SAINT_EUSTACHE_ROT_Y } from './monuments/saint-eustache-arch.js';
import { EIFFEL_WORLD_POS, EIFFEL_ROT_Y } from './monuments/tour-eiffel.js';

/**
 * ============================================================================
 * VIE PARISIENNE — QUARTIER DES HALLES & SECTEUR TOUR EIFFEL / TROCADÉRO
 * Passants animés, visiteurs, bus RATP, taxis, Vélib' (phares nocturnes) & oiseaux.
 * ============================================================================
 */

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createLivingWorld(scene) {
  const lifeRoot = new THREE.Group();
  lifeRoot.name = 'VieParisienne';
  scene.add(lifeRoot);

  const eustacheLifeGroup = new THREE.Group();
  eustacheLifeGroup.position.copy(SAINT_EUSTACHE_WORLD_POS);
  eustacheLifeGroup.rotation.y = SAINT_EUSTACHE_ROT_Y;
  lifeRoot.add(eustacheLifeGroup);

  const eustacheTrafficGroup = new THREE.Group();
  const pantheonTrafficGroup = new THREE.Group();
  lifeRoot.add(eustacheTrafficGroup, pantheonTrafficGroup);

  const eiffelLifeGroup = new THREE.Group();
  eiffelLifeGroup.position.copy(EIFFEL_WORLD_POS);
  eiffelLifeGroup.rotation.y = EIFFEL_ROT_Y;
  lifeRoot.add(eiffelLifeGroup);

  const arcLifeGroup = new THREE.Group();
  arcLifeGroup.position.set(-3658, 18, -1156);
  arcLifeGroup.rotation.y = Math.PI * 0.5 - Math.atan2(911, 1917);
  lifeRoot.add(arcLifeGroup);

  const garnierLifeGroup = new THREE.Group();
  garnierLifeGroup.position.copy(GARNIER_WORLD_POS);
  garnierLifeGroup.rotation.y = GARNIER_ROT_Y;
  garnierLifeGroup.scale.set(GARNIER_SCALE_XZ, 1, GARNIER_SCALE_XZ);
  garnierLifeGroup.visible = false;
  lifeRoot.add(garnierLifeGroup);

  const notreDameLifeGroup = new THREE.Group();
  notreDameLifeGroup.position.copy(NOTRE_DAME_WORLD_POS);
  notreDameLifeGroup.rotation.y = NOTRE_DAME_ROT_Y;
  notreDameLifeGroup.visible = false;
  lifeRoot.add(notreDameLifeGroup);

  const sacreCoeurLifeGroup = new THREE.Group();
  sacreCoeurLifeGroup.position.copy(SACRE_COEUR_WORLD_POS);
  sacreCoeurLifeGroup.rotation.y = SACRE_COEUR_ROT_Y;
  sacreCoeurLifeGroup.visible = false;
  lifeRoot.add(sacreCoeurLifeGroup);

  const pantheonLifeGroup = new THREE.Group();
  pantheonLifeGroup.position.copy(PANTHEON_WORLD_POS);
  pantheonLifeGroup.rotation.y = PANTHEON_ROT_Y;
  pantheonLifeGroup.visible = false;
  lifeRoot.add(pantheonLifeGroup);

  const eiffelWorldTrafficGroup = new THREE.Group();
  eiffelWorldTrafficGroup.visible = false;
  lifeRoot.add(eiffelWorldTrafficGroup);

  const garnierWorldTrafficGroup = new THREE.Group();
  garnierWorldTrafficGroup.visible = false;
  lifeRoot.add(garnierWorldTrafficGroup);

  const notreDameWorldTrafficGroup = new THREE.Group();
  notreDameWorldTrafficGroup.visible = false;
  lifeRoot.add(notreDameWorldTrafficGroup);

  const sacreCoeurWorldTrafficGroup = new THREE.Group();
  sacreCoeurWorldTrafficGroup.visible = false;
  lifeRoot.add(sacreCoeurWorldTrafficGroup);

  // Palettes couleurs (utilisées via InstancedMesh.setColorAt -> 1 seul matériau partagé !)
  const skinColors = [0xefd0b4, 0xd9a882, 0x8d5b3e];
  const hairColors = [0x221d1a, 0x5c3c24, 0x9c7b56, 0xc9c6c0];
  const coatColors = [0x25354d, 0xc2ab87, 0x6b222e, 0x3b4d3b, 0x2e3138, 0x8f5b38, 0x4c3f59];
  const pantsColors = [0x222630, 0x363b45, 0x3e352d];

  const matInstCloth = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 });
  const matVelib = new THREE.MeshStandardMaterial({ color: 0x20b59c, roughness: 0.4, metalness: 0.35 });
  const matVelibSkin = new THREE.MeshStandardMaterial({ color: skinColors[0], roughness: 0.78 });
  const matVelibCoat = new THREE.MeshStandardMaterial({ color: coatColors[0], roughness: 0.82 });
  const matBusWhite = new THREE.MeshStandardMaterial({ color: 0xf0f2f0, roughness: 0.38, metalness: 0.15 });
  const matBusJade = new THREE.MeshStandardMaterial({ color: 0x00a88f, roughness: 0.35, metalness: 0.18 });
  const matWheel = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88 });
  const matCarGlass = new THREE.MeshStandardMaterial({ color: 0x2b3e50, roughness: 0.18, metalness: 0.65 });
  const matHeadlight = new THREE.MeshStandardMaterial({
    color: 0xfff7dc,
    emissive: new THREE.Color(0xffe7a8),
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const matTaillight = new THREE.MeshStandardMaterial({
    color: 0xc92222,
    emissive: new THREE.Color(0xff2626),
    emissiveIntensity: 0.2,
    roughness: 0.25,
  });
  const matTaxiSign = new THREE.MeshStandardMaterial({
    color: 0x38d974,
    emissive: new THREE.Color(0x28e06c),
    emissiveIntensity: 0.65,
    roughness: 0.3,
  });
  const matHeadlightBeam = new THREE.MeshBasicMaterial({
    color: 0xfff0c2,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const geoHead = new THREE.SphereGeometry(0.135, 10, 8);
  const geoHair = new THREE.SphereGeometry(0.145, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const geoTorso = new THREE.CylinderGeometry(0.16, 0.21, 0.68, 8);
  const geoLeg = new THREE.CapsuleGeometry(0.065, 0.56, 4, 6);
  const geoArm = new THREE.CapsuleGeometry(0.048, 0.44, 4, 6);
  const geoUnitWheel = new THREE.CylinderGeometry(1, 1, 1, 10);
  geoUnitWheel.rotateZ(Math.PI * 0.5);

  function createPedestrianRig(seed, parentGroup) {
    const g = new THREE.Group();
    const scale = 0.92 + ((seed * 37) % 16) * 0.01;
    g.scale.setScalar(scale);

    const bodyRoot = new THREE.Group();
    g.add(bodyRoot);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.09, 0.72, 0);
    const leftLegNode = new THREE.Object3D();
    leftLegNode.position.y = -0.34;
    leftLegPivot.add(leftLegNode);
    bodyRoot.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.09, 0.72, 0);
    const rightLegNode = new THREE.Object3D();
    rightLegNode.position.y = -0.34;
    rightLegPivot.add(rightLegNode);
    bodyRoot.add(rightLegPivot);

    const torsoNode = new THREE.Object3D();
    torsoNode.position.y = 1.06;
    bodyRoot.add(torsoNode);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.22, 1.32, 0);
    const leftArmNode = new THREE.Object3D();
    leftArmNode.position.y = -0.24;
    leftArmPivot.add(leftArmNode);
    bodyRoot.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.22, 1.32, 0);
    const rightArmNode = new THREE.Object3D();
    rightArmNode.position.y = -0.24;
    rightArmPivot.add(rightArmNode);
    bodyRoot.add(rightArmPivot);

    const headNode = new THREE.Object3D();
    headNode.position.y = 1.56;
    bodyRoot.add(headNode);

    const hairNode = new THREE.Object3D();
    hairNode.position.y = 1.58;
    bodyRoot.add(hairNode);

    parentGroup.add(g);
    return {
      g,
      bodyRoot,
      leftLegPivot,
      rightLegPivot,
      leftArmPivot,
      rightArmPivot,
      leftLegNode,
      rightLegNode,
      torsoNode,
      leftArmNode,
      rightArmNode,
      headNode,
      hairNode,
      skinHex: skinColors[seed % skinColors.length],
      hairHex: hairColors[(seed * 3) % hairColors.length],
      coatHex: coatColors[(seed * 5) % coatColors.length],
      pantsHex: pantsColors[(seed * 2) % pantsColors.length],
    };
  }

  const headlightBeams = [];

  function createVehicleMesh({ type = 'sedan', bodyColor = 0x2b3e55, parentGroup }) {
    const g = new THREE.Group();
    const wheels = [];

    if (type === 'bus') {
      const bodyLower = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.05, 10.6), matBusJade);
      bodyLower.position.y = 0.85;
      g.add(bodyLower);

      const bodyUpper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.55, 10.4), matBusWhite);
      bodyUpper.position.y = 2.15;
      g.add(bodyUpper);

      const windows = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.05, 9.6), matCarGlass);
      windows.position.y = 2.12;
      g.add(windows);

      const dest = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.24, 0.1), matHeadlight);
      dest.position.set(0, 2.75, 5.22);
      g.add(dest);

      [-0.85, 0.85].forEach((lx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.1), matHeadlight);
        hl.position.set(lx, 0.82, 5.32);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.24, 0.1), matTaillight);
        tl.position.set(lx, 0.92, -5.32);
        g.add(tl);
      });

      const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 8.5), matHeadlightBeam);
      beam.rotation.x = -Math.PI * 0.5;
      beam.position.set(0, 0.1, 9.5);
      beam.userData.noMerge = true;
      beam.visible = false;
      headlightBeams.push(beam);
      g.add(beam);

      [[-1.18, 3.2], [1.18, 3.2], [-1.18, -3.2], [1.18, -3.2]].forEach(([wx, wz]) => {
        const w = new THREE.Object3D();
        w.position.set(wx, 0.48, wz);
        w.scale.set(0.34, 0.48, 0.48);
        g.add(w);
        wheels.push(w);
      });
    } else if (type === 'velib') {
      [0.58, -0.58].forEach((wz) => {
        const w = new THREE.Object3D();
        w.position.set(0, 0.34, wz);
        w.scale.set(0.09, 0.32, 0.32);
        g.add(w);
        wheels.push(w);
      });
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.1), matVelib);
      frame.position.set(0, 0.62, 0);
      g.add(frame);
      const riderBody = new THREE.Mesh(geoTorso, matVelibCoat);
      riderBody.position.set(0, 1.18, -0.05);
      riderBody.rotation.x = 0.25;
      g.add(riderBody);
      const riderHead = new THREE.Mesh(geoHead, matVelibSkin);
      riderHead.position.set(0, 1.62, 0.08);
      g.add(riderHead);
    } else {
      const matBody = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.34, metalness: 0.45 });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.68, 4.3), matBody);
      chassis.position.y = 0.62;
      g.add(chassis);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.58, 2.25), matBody);
      cabin.position.set(0, 1.22, -0.18);
      g.add(cabin);

      const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 2.05), matCarGlass);
      glassBand.position.set(0, 1.2, -0.18);
      g.add(glassBand);

      if (type === 'taxi') {
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.22), matTaxiSign);
        sign.position.set(0, 1.58, -0.1);
        g.add(sign);
      }

      [-0.64, 0.64].forEach((lx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), matHeadlight);
        hl.position.set(lx, 0.68, 2.16);
        g.add(hl);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), matTaillight);
        tl.position.set(lx, 0.7, -2.16);
        g.add(tl);
      });

      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6.2), matHeadlightBeam);
      beam.rotation.x = -Math.PI * 0.5;
      beam.position.set(0, 0.09, 5.2);
      beam.userData.noMerge = true;
      beam.visible = false;
      headlightBeams.push(beam);
      g.add(beam);

      [[-0.92, 1.32], [0.92, 1.32], [-0.92, -1.32], [0.92, -1.32]].forEach(([wx, wz]) => {
        const w = new THREE.Object3D();
        w.position.set(wx, 0.33, wz);
        w.scale.set(0.24, 0.33, 0.33);
        g.add(w);
        wheels.push(w);
      });
    }

    mergeStaticGroupByMaterial(g);
    parentGroup.add(g);
    return { g, wheels };
  }

  // Oiseaux partagés
  const matBirdWing = new THREE.MeshStandardMaterial({ color: 0x6f7680, roughness: 0.72, side: THREE.DoubleSide });
  const geoBirdBody = new THREE.ConeGeometry(0.11, 0.52, 6);
  geoBirdBody.rotateX(Math.PI * 0.5);
  const geoWing = new THREE.BufferGeometry();
  geoWing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0.14, 0.58, 0.04, -0.02, 0, 0, -0.18]), 3));
  geoWing.computeVertexNormals();

  // Helper : échantillonne une vraie polyligne routière OSM en coordonnées monde 1:1 (zéro hors-piste !)
  function prepareWorldPath(pts) {
    const segLens = [];
    let totalLen = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const l = Math.max(0.01, Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
      segLens.push(l);
      totalLen += l;
    }
    return { pts, segLens, totalLen: Math.max(0.01, totalLen) };
  }

  function sampleWorldPath(pathData, dist, laneOffset = 0, bridgeArch = 0) {
    const { pts, segLens, totalLen } = pathData;
    const dWrapped = ((dist % totalLen) + totalLen) % totalLen;
    let rem = dWrapped;
    let idx = 0;
    while (idx < segLens.length - 1 && rem > segLens[idx]) {
      rem -= segLens[idx];
      idx++;
    }
    const len = segLens[idx];
    const t = rem / len;
    const p0 = pts[idx];
    const p1 = pts[idx + 1];
    const dx = p1[0] - p0[0];
    const dz = p1[1] - p0[1];
    const ux = dx / len;
    const uz = dz / len;
    // Normale vers la droite du sens de circulation (circulation à droite en France)
    const wx = THREE.MathUtils.lerp(p0[0], p1[0], t) + (-uz) * laneOffset;
    const wz = THREE.MathUtils.lerp(p0[1], p1[1], t) + ux * laneOffset;
    const archY = bridgeArch ? Math.sin((dWrapped / totalLen) * Math.PI) * bridgeArch : 0;
    const wy = getParisElevation(wx, wz) + 0.08 + archY;
    const yaw = Math.atan2(dx, dz);
    const pitch = bridgeArch ? -Math.atan((Math.cos((dWrapped / totalLen) * Math.PI) * Math.PI * bridgeArch) / totalLen) : 0;
    return { wx, wy, wz, yaw, pitch };
  }

  const trafficParts = [];

  // Helper pour créer un système de vie instancié haute performance par secteur
  function createSectorLife({ parentGroup, worldTrafficGroup = null, pedRoutes, vehicleSpecs, birdFlocks }) {
    const pedestrians = [];
    const vehicles = [];
    const allWheels = [];
    const worldWheels = [];
    const flyingBirds = [];

    pedRoutes.forEach((route, idx) => {
      const parts = createPedestrianRig(idx + 1, parentGroup);
      const startSeg = idx % route.pts.length;
      const nextSeg = (startSeg + 1) % route.pts.length;
      const p0 = route.pts[startSeg];
      const p1 = route.pts[nextSeg];
      const t0 = (idx * 0.37) % 1;
      const x = THREE.MathUtils.lerp(p0[0], p1[0], t0);
      const z = THREE.MathUtils.lerp(p0[1], p1[1], t0);
      const yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);

      parts.g.position.set(x, route.y, z);
      parts.g.rotation.y = yaw;
      pedestrians.push({ ...parts, route, segIdx: startSeg, t: t0, yaw, walkPhase: idx * 1.7 });
    });

    vehicleSpecs.forEach((spec) => {
      const useWorld = Boolean(spec.worldPath && worldTrafficGroup);
      const targetGroup = useWorld ? worldTrafficGroup : parentGroup;
      const { g, wheels } = createVehicleMesh({ type: spec.type, bodyColor: spec.color, parentGroup: targetGroup });
      g.rotation.order = 'YXZ';
      if (useWorld) {
        const pathData = prepareWorldPath(spec.worldPath);
        const startDist = (spec.startFrac ?? 0) * pathData.totalLen;
        const sample = sampleWorldPath(pathData, startDist, spec.laneOffset ?? 0, spec.bridgeArch ?? 0);
        g.position.set(sample.wx, sample.wy, sample.wz);
        g.rotation.y = sample.yaw;
        g.rotation.x = sample.pitch;
        vehicles.push({ g, wheels, spec, pathData, dist: startDist, isWorld: true });
        wheels.forEach((w) => worldWheels.push(w));
      } else if (spec.orbitR) {
        const ang = spec.start;
        const vy = spec.y ?? 0.23;
        g.position.set(Math.cos(ang) * spec.orbitR, vy, Math.sin(ang) * spec.orbitR);
        const dx = -Math.sin(ang) * spec.dir;
        const dz = Math.cos(ang) * spec.dir;
        g.rotation.y = Math.atan2(dx, dz);
        vehicles.push({ g, wheels, spec, pos: spec.start, angle: ang });
        wheels.forEach((w) => allWheels.push(w));
      } else {
        const vy = spec.yFn ? spec.yFn(spec.start) : (spec.y ?? 0.06);
        if (spec.axis === 'x') {
          g.position.set(spec.start, vy, spec.fixed);
          g.rotation.y = spec.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          g.position.set(spec.fixed, vy, spec.start);
          g.rotation.y = spec.dir > 0 ? 0 : Math.PI;
        }
        if (spec.yFn) {
          g.rotation.x = -Math.atan((spec.yFn(spec.start + spec.dir) - spec.yFn(spec.start - spec.dir)) * 0.5);
        }
        vehicles.push({ g, wheels, spec, pos: spec.start });
        wheels.forEach((w) => allWheels.push(w));
      }
    });

    birdFlocks.forEach((flock, fIdx) => {
      for (let i = 0; i < flock.count; i++) {
        const bird = new THREE.Group();
        const leftWing = new THREE.Object3D();
        leftWing.scale.x = -1;
        bird.add(leftWing);
        const rightWing = new THREE.Object3D();
        bird.add(rightWing);
        bird.scale.setScalar(0.95 + (i % 3) * 0.18);
        parentGroup.add(bird);

        flyingBirds.push({
          bird,
          leftWing,
          rightWing,
          flock,
          colorHex: fIdx === 1 ? 0xe6e4df : 0x7b838d,
          angle: (i / flock.count) * Math.PI * 2 + fIdx * 1.1,
          radOffset: ((i % 3) - 1) * 5.0,
          yOffset: ((i % 4) - 1.5) * 2.8,
          flapPhase: i * 1.3 + fIdx * 2.0,
          flapSpeed: 6.8 + (i % 3) * 1.2,
        });
      }
    });

    // InstancedMesh partagés par secteur (8 draw calls max au lieu de ~170 !)
    const pedCount = Math.max(1, pedestrians.length);
    const headsInst = new THREE.InstancedMesh(geoHead, matInstCloth, pedCount);
    const hairsInst = new THREE.InstancedMesh(geoHair, matInstCloth, pedCount);
    const torsosInst = new THREE.InstancedMesh(geoTorso, matInstCloth, pedCount);
    const legsInst = new THREE.InstancedMesh(geoLeg, matInstCloth, pedCount * 2);
    const armsInst = new THREE.InstancedMesh(geoArm, matInstCloth, pedCount * 2);
    const wheelsInst = allWheels.length > 0 ? new THREE.InstancedMesh(geoUnitWheel, matWheel, allWheels.length) : null;
    const worldWheelsInst =
      worldWheels.length > 0 && worldTrafficGroup
        ? new THREE.InstancedMesh(geoUnitWheel, matWheel, worldWheels.length)
        : null;
    const birdCount = Math.max(1, flyingBirds.length);
    const birdBodiesInst = new THREE.InstancedMesh(geoBirdBody, matInstCloth, birdCount);
    const birdWingsInst = new THREE.InstancedMesh(geoWing, matBirdWing, birdCount * 2);

    [headsInst, hairsInst, torsosInst, legsInst, armsInst, wheelsInst, birdBodiesInst, birdWingsInst].forEach((inst) => {
      if (!inst) return;
      inst.frustumCulled = false;
      parentGroup.add(inst);
    });
    trafficParts.push(...vehicles.map((v) => v.g), wheelsInst, worldWheelsInst);
    if (worldWheelsInst && worldTrafficGroup) {
      worldWheelsInst.frustumCulled = false;
      worldTrafficGroup.add(worldWheelsInst);
    }

    const tmpColor = new THREE.Color();
    pedestrians.forEach((p, i) => {
      tmpColor.setHex(p.skinHex);
      headsInst.setColorAt(i, tmpColor);
      tmpColor.setHex(p.hairHex);
      hairsInst.setColorAt(i, tmpColor);
      tmpColor.setHex(p.coatHex);
      torsosInst.setColorAt(i, tmpColor);
      armsInst.setColorAt(i * 2, tmpColor);
      armsInst.setColorAt(i * 2 + 1, tmpColor);
      tmpColor.setHex(p.pantsHex);
      legsInst.setColorAt(i * 2, tmpColor);
      legsInst.setColorAt(i * 2 + 1, tmpColor);
    });
    if (headsInst.instanceColor) headsInst.instanceColor.needsUpdate = true;
    if (hairsInst.instanceColor) hairsInst.instanceColor.needsUpdate = true;
    if (torsosInst.instanceColor) torsosInst.instanceColor.needsUpdate = true;
    if (legsInst.instanceColor) legsInst.instanceColor.needsUpdate = true;
    if (armsInst.instanceColor) armsInst.instanceColor.needsUpdate = true;

    flyingBirds.forEach((fb, i) => {
      tmpColor.setHex(fb.colorHex);
      birdBodiesInst.setColorAt(i, tmpColor);
    });
    if (birdBodiesInst.instanceColor) birdBodiesInst.instanceColor.needsUpdate = true;

    const invParent = new THREE.Matrix4();
    const tmpMat = new THREE.Matrix4();

    function updateSector(dt, elapsed) {
      for (let i = 0; i < pedestrians.length; i++) {
        const p = pedestrians[i];
        const pts = p.route.pts;
        const a = pts[p.segIdx];
        const b = pts[(p.segIdx + 1) % pts.length];
        const segLen = Math.max(0.01, Math.hypot(b[0] - a[0], b[1] - a[1]));

        p.t += (p.route.speed * dt) / segLen;
        if (p.t >= 1) {
          p.t -= 1;
          p.segIdx = (p.segIdx + 1) % pts.length;
        }
        const curA = pts[p.segIdx];
        const curB = pts[(p.segIdx + 1) % pts.length];
        const nx = THREE.MathUtils.lerp(curA[0], curB[0], p.t);
        const nz = THREE.MathUtils.lerp(curA[1], curB[1], p.t);

        let floorY = p.route.yFn ? p.route.yFn(nx, nz) : p.route.y;
        if (p.route.isPortalWalker) {
          floorY = nx > -46.5 ? 0.40 : nx > -51.2 ? THREE.MathUtils.mapLinear(nx, -51.2, -46.5, 0.04, 0.40) : 0.04;
        }

        p.g.position.set(nx, floorY, nz);
        const targetYaw = Math.atan2(curB[0] - curA[0], curB[1] - curA[1]);
        p.yaw = lerpAngle(p.yaw, targetYaw, Math.min(1, dt * 8));
        p.g.rotation.y = p.yaw;

        p.walkPhase += dt * p.route.speed * 5.2;
        const swing = Math.sin(p.walkPhase) * 0.48;
        p.leftLegPivot.rotation.x = swing;
        p.rightLegPivot.rotation.x = -swing;
        p.leftArmPivot.rotation.x = -swing * 0.72;
        p.rightArmPivot.rotation.x = swing * 0.72;
        p.bodyRoot.position.y = Math.abs(Math.cos(p.walkPhase)) * 0.045;
      }

      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const s = v.spec;
        if (v.isWorld) {
          v.dist = (v.dist + s.speed * dt) % v.pathData.totalLen;
          const sample = sampleWorldPath(v.pathData, v.dist, s.laneOffset ?? 0, s.bridgeArch ?? 0);
          v.g.position.set(sample.wx, sample.wy, sample.wz);
          v.g.rotation.y = sample.yaw;
          v.g.rotation.x = sample.pitch;
        } else if (s.orbitR) {
          v.angle += ((s.dir * s.speed) / s.orbitR) * dt;
          const vy = s.y ?? 0.23;
          v.g.position.set(Math.cos(v.angle) * s.orbitR, vy, Math.sin(v.angle) * s.orbitR);
          const dx = -Math.sin(v.angle) * s.dir;
          const dz = Math.cos(v.angle) * s.dir;
          v.g.rotation.y = Math.atan2(dx, dz);
        } else {
          v.pos += s.dir * s.speed * dt;
          if (s.dir > 0 && v.pos > s.max) v.pos = s.min;
          if (s.dir < 0 && v.pos < s.min) v.pos = s.max;
          if (s.axis === 'x') v.g.position.x = v.pos;
          else v.g.position.z = v.pos;
          if (s.yFn) {
            v.g.position.y = s.yFn(v.pos);
            v.g.rotation.x = -Math.atan((s.yFn(v.pos + s.dir) - s.yFn(v.pos - s.dir)) * 0.5);
          }
        }
        const spin = s.speed * dt * 2.4;
        for (let w = 0; w < v.wheels.length; w++) v.wheels[w].rotation.x += spin;
      }

      for (let i = 0; i < flyingBirds.length; i++) {
        const fb = flyingBirds[i];
        const f = fb.flock;
        fb.angle += f.dir * f.speed * dt;
        const rx = f.rx + fb.radOffset;
        const rz = f.rz + fb.radOffset * 0.7;
        const x = f.cx + Math.cos(fb.angle) * rx;
        const z = f.cz + Math.sin(fb.angle) * rz;
        const y = f.baseY + fb.yOffset + Math.sin(fb.angle * 2.0 + fb.flapPhase) * 2.2;
        const dx = -Math.sin(fb.angle) * rx * f.dir;
        const dz = Math.cos(fb.angle) * rz * f.dir;
        fb.bird.position.set(x, y, z);
        fb.bird.rotation.y = Math.atan2(dx, dz);
        fb.bird.rotation.z = f.dir * -0.22;
        const glideCycle = Math.sin(elapsed * 0.8 + fb.flapPhase);
        const flapAmp = glideCycle > -0.15 ? 0.62 : 0.08;
        const wingAngle = Math.sin(elapsed * fb.flapSpeed + fb.flapPhase) * flapAmp;
        fb.leftWing.rotation.z = -wingAngle;
        fb.rightWing.rotation.z = wingAngle;
      }

      parentGroup.updateWorldMatrix(true, true);
      invParent.copy(parentGroup.matrixWorld).invert();

      for (let i = 0; i < pedestrians.length; i++) {
        const p = pedestrians[i];
        tmpMat.multiplyMatrices(invParent, p.headNode.matrixWorld);
        headsInst.setMatrixAt(i, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.hairNode.matrixWorld);
        hairsInst.setMatrixAt(i, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.torsoNode.matrixWorld);
        torsosInst.setMatrixAt(i, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.leftLegNode.matrixWorld);
        legsInst.setMatrixAt(i * 2, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.rightLegNode.matrixWorld);
        legsInst.setMatrixAt(i * 2 + 1, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.leftArmNode.matrixWorld);
        armsInst.setMatrixAt(i * 2, tmpMat);
        tmpMat.multiplyMatrices(invParent, p.rightArmNode.matrixWorld);
        armsInst.setMatrixAt(i * 2 + 1, tmpMat);
      }
      headsInst.instanceMatrix.needsUpdate = true;
      hairsInst.instanceMatrix.needsUpdate = true;
      torsosInst.instanceMatrix.needsUpdate = true;
      legsInst.instanceMatrix.needsUpdate = true;
      armsInst.instanceMatrix.needsUpdate = true;

      if (wheelsInst) {
        for (let w = 0; w < allWheels.length; w++) {
          tmpMat.multiplyMatrices(invParent, allWheels[w].matrixWorld);
          wheelsInst.setMatrixAt(w, tmpMat);
        }
        wheelsInst.instanceMatrix.needsUpdate = true;
      }
      if (worldWheelsInst && worldTrafficGroup) {
        worldTrafficGroup.updateWorldMatrix(true, true);
        for (let w = 0; w < worldWheels.length; w++) {
          worldWheelsInst.setMatrixAt(w, worldWheels[w].matrixWorld);
        }
        worldWheelsInst.instanceMatrix.needsUpdate = true;
      }

      for (let i = 0; i < flyingBirds.length; i++) {
        const fb = flyingBirds[i];
        tmpMat.multiplyMatrices(invParent, fb.bird.matrixWorld);
        birdBodiesInst.setMatrixAt(i, tmpMat);
        tmpMat.multiplyMatrices(invParent, fb.leftWing.matrixWorld);
        birdWingsInst.setMatrixAt(i * 2, tmpMat);
        tmpMat.multiplyMatrices(invParent, fb.rightWing.matrixWorld);
        birdWingsInst.setMatrixAt(i * 2 + 1, tmpMat);
      }
      birdBodiesInst.instanceMatrix.needsUpdate = true;
      birdWingsInst.instanceMatrix.needsUpdate = true;
    }

    updateSector(0, 0);
    return updateSector;
  }

  // --- SECTEUR 1 : SAINT-EUSTACHE / LES HALLES ---
  const updateEustacheLife = createSectorLife({
    parentGroup: eustacheLifeGroup,
    worldTrafficGroup: eustacheTrafficGroup,
    pedRoutes: [
      { y: 0.1, speed: 1.35, pts: [[-54, 12], [-54, 26], [-60, 26], [-60, 12]] },
      { y: 0.1, speed: 1.4, pts: [[-54, 28], [-20, 28], [-20, 35], [-54, 35]] },
      { y: 0.1, speed: 1.5, pts: [[-16, 29], [30, 29], [30, 34], [-16, 34]] },
      { y: 0.1, speed: 1.45, pts: [[-10, 40], [-12, 70], [-9, 70], [-7, 40]] },
      { y: 0.1, speed: 1.5, pts: [[34, 34], [54, 34], [54, 40], [34, 40]] },
      { y: 0.40, speed: 0.92, pts: [[-40, -1.2], [-4, -1.2], [-4, 1.2], [-40, 1.2]] },
      { y: 0.40, speed: 0.88, pts: [[-36, -9.2], [-4, -9.2], [-4, -10.5], [-36, -10.5]] },
      { y: 0.40, speed: 0.85, pts: [[14, -9.2], [28, -9.2], [38, -3.0], [42, 0], [38, 3.0], [28, 9.2], [14, 9.2], [14, -9.2]] },
      { y: 0.04, speed: 1.1, isPortalWalker: true, pts: [[-56, 0.8], [-32, 0.8], [-32, -0.8], [-56, -0.8]] },
    ],
    vehicleSpecs: [
      // Vraies rues ouvertes aux voitures : Coquillière puis rue du Jour, Montmartre, Turbigo
      {
        type: 'taxi',
        worldPath: [[-193, -55], [-172, -32], [-144, -17], [-124, -8], [-93, 3], [-76, 8], [-67, 3], [-47, -13], [-41, -23], [30, -79]],
        startFrac: 0.15,
        speed: 5.2,
        color: 0x1c222b,
      },
      {
        type: 'velib',
        worldPath: [[-193, -55], [-172, -32], [-144, -17], [-124, -8], [-93, 3], [-76, 8], [-67, 3], [-47, -13], [-41, -23], [30, -79]],
        startFrac: 0.6,
        speed: 4.2,
      },
      {
        type: 'sedan',
        worldPath: [[71, 10], [47, -50], [35, -83], [14, -141]],
        startFrac: 0.3,
        speed: 5.6,
        color: 0x6f242c,
      },
      {
        type: 'sedan',
        worldPath: [[213, -26], [175, -14], [104, 11]],
        startFrac: 0.4,
        speed: 6.2,
        color: 0x385075,
      },
    ],
    birdFlocks: [
      { cx: -28, cz: -4, rx: 34, rz: 24, baseY: 42, count: 6, speed: 0.26, dir: 1 },
      { cx: 6,   cz: 14, rx: 42, rz: 32, baseY: 50, count: 6, speed: 0.21, dir: -1 },
    ],
  });

  // --- SECTEUR 2 : TOUR EIFFEL, CHAMP-DE-MARS, PONT D'IÉNA & TROCADÉRO ---
  const updateEiffelLife = createSectorLife({
    parentGroup: eiffelLifeGroup,
    worldTrafficGroup: eiffelWorldTrafficGroup,
    pedRoutes: [
      // Visiteurs sous les 4 grands arcs du parvis
      { y: 0.14, speed: 1.45, pts: [[-24, -24], [24, -24], [24, 24], [-24, 24]] },
      { y: 0.14, speed: 1.35, pts: [[20, 20], [-20, 20], [-20, -20], [20, -20]] },
      { y: 0.14, speed: 1.5, pts: [[-10, -78], [10, -78], [10, 56], [-10, 56]] },
      { y: 0.14, speed: 1.4, pts: [[8, 54], [-8, 54], [-8, -70], [8, -70]] },
      // Promeneurs sur le Champ-de-Mars
      { y: 0.12, speed: 1.45, pts: [[-30, 90], [-30, 298], [30, 298], [30, 90]] },
      { y: 0.12, speed: 1.5, pts: [[28, 696], [28, 400], [-28, 400], [-28, 696]] },
      // Promeneurs dans les Jardins du Trocadéro
      { y: 0.02, speed: 1.4, pts: [[-47, -408], [-47, -560], [-54, -560], [-54, -408]] },
      { y: 0.02, speed: 1.35, pts: [[49, -560], [49, -408], [58, -408], [58, -560]] },
    ],
    vehicleSpecs: [
      // 100 % calés sur les VRAIES chaussées OSM rendues (Quai Jacques-Chirac, Av. de New-York, Pont d'Iéna, Suffren, Bourdonnais) !
      {
        type: 'bus',
        worldPath: [[-3612.0, 318.0], [-3656.0, 364.5], [-3770.0, 486.5], [-3896.5, 618.0], [-3925.0, 646.0], [-3945.0, 663.0]],
        laneOffset: 0.0,
        startFrac: 0.12,
        speed: 8.2,
      },
      {
        type: 'sedan',
        worldPath: [[-3612.0, 318.0], [-3656.0, 364.5], [-3770.0, 486.5], [-3896.5, 618.0], [-3925.0, 646.0], [-3945.0, 663.0]],
        laneOffset: 0.0,
        startFrac: 0.62,
        speed: 10.4,
        color: 0x6f242c,
      },
      {
        type: 'taxi',
        worldPath: [[-3921.5, 622.0], [-3898.5, 592.0], [-3817.5, 507.0], [-3762.5, 448.5], [-3686.5, 368.0], [-3631.0, 317.5], [-3622.5, 308.0]],
        laneOffset: 0.0,
        startFrac: 0.28,
        speed: 10.6,
        color: 0x1c222b,
      },
      {
        type: 'velib',
        worldPath: [[-3921.5, 622.0], [-3898.5, 592.0], [-3817.5, 507.0], [-3762.5, 448.5], [-3686.5, 368.0], [-3631.0, 317.5], [-3622.5, 308.0]],
        laneOffset: 2.2,
        startFrac: 0.72,
        speed: 5.0,
      },
      // Avenue de New-York (Rive Droite OSM)
      {
        type: 'taxi',
        worldPath: [[-4096.0, 532.5], [-4052.0, 472.0], [-3983.0, 387.5]],
        laneOffset: 0.0,
        startFrac: 0.25,
        speed: 10.2,
        color: 0x1c222b,
      },
      {
        type: 'sedan',
        worldPath: [[-3975.5, 389.5], [-4048.5, 482.0]],
        laneOffset: 0.0,
        startFrac: 0.45,
        speed: 9.6,
        color: 0x385075,
      },
      // Pont d'Iéna 100 % OSM (way 14392, cambrure exacte 2,05 m, 2 sens à droite ±2,5 m)
      {
        type: 'taxi',
        worldPath: [[-3926.5, 344.0], [-3815.0, 453.0]],
        laneOffset: 2.5,
        bridgeArch: 2.05,
        startFrac: 0.22,
        speed: 9.4,
        color: 0x1c222b,
      },
      {
        type: 'sedan',
        worldPath: [[-3815.0, 453.0], [-3926.5, 344.0]],
        laneOffset: 2.5,
        bridgeArch: 2.05,
        startFrac: 0.65,
        speed: 9.8,
        color: 0x6f242c,
      },
      // Avenue de Suffren (Sud-Ouest du Champ-de-Mars, double sens OSM way 6558)
      {
        type: 'bus',
        worldPath: [[-3883.0, 721.0], [-3631.0, 966.5]],
        laneOffset: 2.0,
        startFrac: 0.25,
        speed: 7.4,
      },
      {
        type: 'taxi',
        worldPath: [[-3631.0, 966.5], [-3883.0, 721.0]],
        laneOffset: 2.0,
        startFrac: 0.68,
        speed: 10.4,
        color: 0x263242,
      },
      // Avenue de la Bourdonnais (Nord-Est du Champ-de-Mars, double sens OSM way 9607 + 9606)
      {
        type: 'sedan',
        worldPath: [[-3462.0, 464.0], [-3396.0, 528.5], [-3282.0, 638.5]],
        laneOffset: 2.0,
        startFrac: 0.35,
        speed: 10.8,
        color: 0x385075,
      },
      {
        type: 'taxi',
        worldPath: [[-3282.0, 638.5], [-3396.0, 528.5], [-3462.0, 464.0]],
        laneOffset: 2.0,
        startFrac: 0.78,
        speed: 9.8,
        color: 0x1c222b,
      },
    ],
    birdFlocks: [
      { cx: 0, cz: 0,    rx: 75, rz: 75, baseY: 92,  count: 7, speed: 0.22, dir: 1 },
      { cx: 0, cz: -221, rx: 90, rz: 65, baseY: 48,  count: 6, speed: 0.25, dir: -1 },
    ],
  });

  // --- C. VIE ANIMÉE SECTEUR ARC DE TRIOMPHE / PLACE DE L'ÉTOILE (-3658, +18, -1156) ---
  const updateArcLife = createSectorLife({
    parentGroup: arcLifeGroup,
    pedRoutes: [
      // Promenade large sur le parvis étoilé (hors piliers & trémies ±36)
      {
        y: 0.26,
        speed: 1.15,
        count: 6,
        pts: [[-28, 17], [28, 17], [31, 0], [28, -17], [-28, -17], [-31, 0]],
      },
      // Passants sous la Grande Voûte le long du Soldat Inconnu (côté Ouest/Nord)
      {
        y: 0.26,
        speed: 0.95,
        count: 4,
        pts: [[-4.8, -18], [-4.8, 18], [-34, 24], [-34, -24]],
      },
      // Passants sous la Grande Voûte (côté Est/Sud)
      {
        y: 0.26,
        speed: 1.05,
        count: 3,
        pts: [[4.8, 18], [4.8, -18], [34, -24], [34, 24]],
      },
      // Anneau extérieur du terre-plein central (devant les hauts-reliefs)
      {
        y: 0.26,
        speed: 1.1,
        count: 4,
        pts: [[-16, -24], [16, -24], [38, 0], [16, 24], [-16, 24], [-38, 0]],
      },
      // Visiteurs admirant Paris depuis la Terrasse Panoramique (50 m)
      {
        y: 49.56,
        speed: 0.85,
        count: 4,
        pts: [
          [-14, 5.2], [14, 5.2], [14, -5.2], [5.5, -5.2],
          [5.5, -1.2], [-5.5, -1.2], [-5.5, -5.2], [-14, -5.2],
        ],
      },
      // Flâneurs sur la contre-allée granit côté Sud (Publicis, Fouquet's, Louis Vuitton, Ladurée)
      {
        y: 0,
        yFn: (lx, lz) => {
          const w = champsLocalToWorld(lx, lz);
          return getParisElevation(w.x, w.z) + 0.28 - 18;
        },
        speed: 1.15,
        count: 5,
        pts: [[-21.5, 165], [-21.5, 560], [-25.5, 560], [-25.5, 165]],
      },
      // Flâneurs sur la contre-allée granit côté Nord (Champs-Élysées pairs)
      {
        y: 0,
        yFn: (lx, lz) => {
          const w = champsLocalToWorld(lx, lz);
          return getParisElevation(w.x, w.z) + 0.28 - 18;
        },
        speed: 1.18,
        count: 5,
        pts: [[21.5, 560], [21.5, 165], [25.5, 165], [25.5, 560]],
      },
    ],
    vehicleSpecs: [
      // Rond-point de l'Étoile (circulation anti-horaire dir = -1, priorité à droite, r ∈ [45,5..84])
      { type: 'taxi',  orbitR: 51, y: 0.23, dir: -1, start: 0.2, speed: 9.8,  color: 0x1c222b },
      { type: 'sedan', orbitR: 53, y: 0.23, dir: -1, start: 3.3, speed: 9.2,  color: 0x385075 },
      { type: 'taxi',  orbitR: 59, y: 0.23, dir: -1, start: 1.4, speed: 10.6, color: 0x263242 },
      { type: 'sedan', orbitR: 61, y: 0.23, dir: -1, start: 4.5, speed: 10.2, color: 0x6f242c },
      { type: 'bus',   orbitR: 67, y: 0.23, dir: -1, start: 0.8, speed: 7.4 },
      { type: 'sedan', orbitR: 69, y: 0.23, dir: -1, start: 3.9, speed: 10.8, color: 0x455a4a },
      { type: 'bus',   orbitR: 75, y: 0.23, dir: -1, start: 2.3, speed: 7.8 },
      { type: 'velib', orbitR: 77, y: 0.23, dir: -1, start: 5.2, speed: 5.2 },
    ],
    birdFlocks: [
      { cx: 0, cz: 0,  rx: 52, rz: 44, baseY: 59, count: 6, speed: 0.24, dir: 1 },
      { cx: 0, cz: 26, rx: 68, rz: 58, baseY: 38, count: 5, speed: 0.21, dir: -1 },
    ],
  });

  // --- SECTEUR 4 : PALAIS GARNIER & PLACE DE L'OPÉRA (-980, 0, -956) ---
  const garnierStairHeight = (_x, z) => {
    if (z <= 53 && z >= 40.5) return 1.4 + ((53.0 - z) / 12.5) * 4.2;
    if (z < 40.5 && z >= 37.2) return 5.6;
    if (z < 37.5 && z >= 23.5) return 5.6 + ((37.5 - z) / 13.5) * 4.9;
    return z > 82 ? 0.22 : 1.4;
  };
  const updateGarnierLife = createSectorLife({
    parentGroup: garnierLifeGroup,
    worldTrafficGroup: garnierWorldTrafficGroup,
    pedRoutes: [
      // Flâneurs sur le Parvis Place Charles-Garnier devant les arcades
      { y: 0.23, speed: 1.35, pts: [[-34, 94], [34, 94], [34, 118], [-34, 118]] },
      { y: 0.23, speed: 1.42, pts: [[28, 114], [-28, 114], [-28, 96], [28, 96]] },
      { y: 0.23, speed: 1.28, pts: [[-14, 91], [14, 91], [14, 121], [-14, 121]] },
      // Visiteurs autour de l'esplanade piétonne du Métro Opéra (strictement sur le plateau beige central !)
      { y: 0.24, speed: 1.2, pts: [[-12, 134], [12, 134], [12, 146], [-12, 146]] },
      // Spectateurs montant et descendant le Grand Escalier d'Honneur
      { y: 1.4, yFn: garnierStairHeight, speed: 0.95, pts: [[-2.4, 54], [-2.4, 38.5], [-9.2, 24.5], [-6.2, 24.5], [-1.2, 38.5], [-1.2, 54]] },
      { y: 1.4, yFn: garnierStairHeight, speed: 1.0, pts: [[2.2, 25], [8.8, 25], [8.8, 38.5], [2.2, 53.5], [1.0, 53.5], [6.5, 38.5], [6.5, 25]] },
      // Promeneurs élégants dans le Grand Foyer Doré (y = 10,52 m)
      { y: 10.52, speed: 0.88, pts: [[-22, 66], [22, 66], [22, 71.5], [-22, 71.5]] },
      { y: 10.52, speed: 0.92, pts: [[18, 70.5], [-18, 70.5], [-18, 66.5], [18, 66.5]] },
    ],
    vehicleSpecs: [
      // 100 % sur les VRAIES chaussées OSM autour du Palais Garnier (zéro véhicule sur le parvis piéton !)
      // Boulevard des Capucines -> Boulevard des Italiens (double sens, pointillés blancs OSM : ways 6182 + 6174 + 6228 + 4637)
      {
        type: 'bus',
        worldPath: [[-1166.5, -744.5], [-1094.0, -764.0], [-946.0, -803.5], [-922.5, -809.5], [-911.0, -811.0], [-897.0, -813.0], [-792.5, -841.5]],
        laneOffset: 2.3,
        startFrac: 0.18,
        speed: 7.4,
      },
      {
        type: 'taxi',
        worldPath: [[-1166.5, -744.5], [-1094.0, -764.0], [-946.0, -803.5], [-922.5, -809.5], [-911.0, -811.0], [-897.0, -813.0], [-792.5, -841.5]],
        laneOffset: 2.3,
        startFrac: 0.65,
        speed: 10.4,
        color: 0x1c222b,
      },
      {
        type: 'bus',
        worldPath: [[-792.5, -841.5], [-897.0, -813.0], [-911.0, -811.0], [-922.5, -809.5], [-946.0, -803.5], [-1094.0, -764.0], [-1166.5, -744.5]],
        laneOffset: 2.3,
        startFrac: 0.34,
        speed: 7.2,
      },
      {
        type: 'sedan',
        worldPath: [[-792.5, -841.5], [-897.0, -813.0], [-911.0, -811.0], [-922.5, -809.5], [-946.0, -803.5], [-1094.0, -764.0], [-1166.5, -744.5]],
        laneOffset: 2.3,
        startFrac: 0.78,
        speed: 10.6,
        color: 0x385075,
      },
      // Boulevard Haussmann derrière le Palais Garnier (sens unique OSM : ways 6183 + 4823 + 13020 + 6185)
      {
        type: 'taxi',
        worldPath: [[-837.0, -1055.5], [-876.5, -1066.0], [-968.0, -1084.0], [-1022.5, -1095.0], [-1081.0, -1106.5], [-1115.5, -1112.0]],
        laneOffset: 0.0,
        startFrac: 0.28,
        speed: 9.8,
        color: 0x263242,
      },
      // Rue Scribe (flanc Ouest du Palais Garnier, OSM way 7975)
      {
        type: 'sedan',
        worldPath: [[-1054.5, -931.5], [-1098.5, -792.5], [-1098.5, -785.5], [-1094.0, -764.0]],
        laneOffset: 0.0,
        startFrac: 0.35,
        speed: 8.8,
        color: 0x6f242c,
      },
      // Rue Halévy (flanc Est du Palais Garnier, OSM ways 195 + 10376 + 9239 + 6665)
      {
        type: 'velib',
        worldPath: [[-926.0, -862.5], [-915.5, -897.0], [-905.5, -932.5], [-892.0, -979.0], [-872.0, -1047.0]],
        laneOffset: 0.8,
        startFrac: 0.42,
        speed: 5.0,
      },
    ],
    birdFlocks: [
      { cx: 0, cz: -8, rx: 46, rz: 42, baseY: 57, count: 6, speed: 0.22, dir: 1 },
      { cx: 0, cz: 62, rx: 52, rz: 36, baseY: 42, count: 5, speed: 0.25, dir: -1 },
    ],
  });

  // --- SECTEUR 5 : CATHÉDRALE NOTRE-DAME DE PARIS & ÎLE DE LA CITÉ (+358, +0.45, +1156) ---
  const updateNotreDameLife = createSectorLife({
    parentGroup: notreDameLifeGroup,
    worldTrafficGroup: notreDameWorldTrafficGroup,
    pedRoutes: [
      // Visiteurs autour du Point Zéro & du Parvis devant les Portails
      { y: 0.14, speed: 1.25, pts: [[-118, -16], [-72, -16], [-72, 16], [-118, 16]] },
      { y: 0.14, speed: 1.32, pts: [[-68, 22], [-104, 22], [-104, -22], [-68, -22]] },
      { y: 0.14, speed: 1.18, pts: [[-140, -10], [-98, -10], [-98, 12], [-140, 12]] },
      // Visiteurs entrant par le Portail central dans la Grande Nef & Bas-côtés
      { y: 0.22, speed: 0.92, pts: [[-54, -1.5], [2, -1.5], [2, 1.5], [-54, 1.5]] },
      { y: 0.22, speed: 0.88, pts: [[-45, -10.2], [26, -10.2], [26, -15.8], [-45, -15.8]] },
      { y: 0.22, speed: 0.90, pts: [[26, 15.8], [-45, 15.8], [-45, 10.2], [26, 10.2]] },
      // Promeneurs au Square Jean-XXIII
      { y: 0.13, speed: 1.15, pts: [[68, -12], [116, -12], [116, 12], [68, 12]] },
    ],
    vehicleSpecs: [
      // 100 % sur les VRAIES chaussées OSM (Quai de la Tournelle -> Quai de Montebello & Rue d'Arcole -> Rue de la Cité) !
      {
        type: 'bus',
        worldPath: [[588.0, 1426.5], [555.5, 1410.5], [474.0, 1373.5], [461.5, 1366.5], [429.0, 1350.5], [396.5, 1330.5], [339.5, 1297.0], [255.5, 1240.0], [237.0, 1229.0], [192.5, 1196.5], [141.0, 1157.0], [131.5, 1148.5]],
        laneOffset: 0.0,
        startFrac: 0.18,
        speed: 7.2,
      },
      {
        type: 'taxi',
        worldPath: [[588.0, 1426.5], [555.5, 1410.5], [474.0, 1373.5], [461.5, 1366.5], [429.0, 1350.5], [396.5, 1330.5], [339.5, 1297.0], [255.5, 1240.0], [237.0, 1229.0], [192.5, 1196.5], [141.0, 1157.0], [131.5, 1148.5]],
        laneOffset: 0.0,
        startFrac: 0.62,
        speed: 9.6,
        color: 0x1c222b,
      },
      {
        type: 'velib',
        worldPath: [[588.0, 1426.5], [555.5, 1410.5], [474.0, 1373.5], [461.5, 1366.5], [429.0, 1350.5], [396.5, 1330.5], [339.5, 1297.0], [255.5, 1240.0], [237.0, 1229.0], [192.5, 1196.5], [141.0, 1157.0], [131.5, 1148.5]],
        laneOffset: 1.8,
        startFrac: 0.42,
        speed: 4.9,
      },
      // Rue d'Arcole -> Rue de la Cité le long du Parvis (sens unique OSM ways 10972 + 8115 + 12059)
      {
        type: 'sedan',
        worldPath: [[241.0, 868.0], [201.5, 968.0], [181.5, 1020.0], [174.5, 1037.5], [159.5, 1077.0]],
        laneOffset: 0.0,
        startFrac: 0.35,
        speed: 8.8,
        color: 0x385075,
      },
    ],
    birdFlocks: [
      { cx: 11,  cz: 0, rx: 44, rz: 38, baseY: 78, count: 7, speed: 0.23, dir: 1 },
      { cx: -56, cz: 0, rx: 38, rz: 42, baseY: 56, count: 6, speed: 0.26, dir: -1 },
    ],
  });

  // --- SECTEUR 6 : BASILIQUE DU SACRÉ-CŒUR & VILLAGE DE MONTMARTRE (-139, +90, -2591) ---
  const scSlopeY = (lx, lz) => getParisElevation(SACRE_COEUR_WORLD_POS.x + lx, SACRE_COEUR_WORLD_POS.z + lz) - SACRE_COEUR_WORLD_POS.y + 1.85;
  const tertreY = () => TERTRE.y + 0.3;
  const updateSacreCoeurLife = createSectorLife({
    parentGroup: sacreCoeurLifeGroup,
    worldTrafficGroup: sacreCoeurWorldTrafficGroup,
    pedRoutes: [
      // Flâneurs & photographes sur le grand Parvis panoramique devant le Triple Portique
      { y: 0.1, speed: 1.18, pts: [[-26, 52], [30, 52], [30, 59], [-26, 59]] },
      { y: 0.1, speed: 1.24, pts: [[26, 58], [-24, 58], [-24, 53], [26, 53]] },
      { y: 0.1, speed: 1.05, pts: [[-14, 50], [14, 50], [14, 60], [-14, 60]] },
      // Visiteurs dans la Grande Nef vers la Mosaïque d'Or du Christ
      { y: 2.53, speed: 0.85, pts: [[-1.6, 26], [-1.6, -12], [1.6, -12], [1.6, 26]] },
      { y: 2.53, speed: 0.82, pts: [[-10.5, 22], [-10.5, -6], [-12.5, -6], [-12.5, 22]] },
      // Promeneurs sur les terrasses du Square Louise-Michel
      { y: 0, yFn: scSlopeY, speed: 1.08, pts: [[-9, 128], [39, 128], [39, 132], [-9, 132]] },
      { y: 0, yFn: scSlopeY, speed: 1.12, pts: [[-13, 162], [43, 162], [43, 167], [-13, 167]] },
      { y: 0, yFn: (lx, lz) => getParisElevation(SACRE_COEUR_WORLD_POS.x + lx, SACRE_COEUR_WORLD_POS.z + lz) - SACRE_COEUR_WORLD_POS.y + 1.55, speed: 1.2, pts: [[-15, 230], [25, 230], [25, 240], [-15, 240]] },
      // Visiteurs & artistes déambulant sur la Place du Tertre (très animée !)
      { y: 0, yFn: tertreY, speed: 1.05, count: 4, pts: [[-175, 12], [-149, 12], [-149, 39], [-175, 39]] },
      { y: 0, yFn: tertreY, speed: 0.98, count: 4, pts: [[-151, 38], [-174, 38], [-174, 13], [-151, 13]] },
      { y: 0, yFn: tertreY, speed: 0.85, count: 4, pts: [[-169, 19], [-157, 19], [-157, 32], [-169, 32]] },
    ],
    vehicleSpecs: [
      // Rue Tardieu / Rue d'Orsel en contrebas de la Butte (100 % OSM ways 5317 + 1440)
      {
        type: 'taxi',
        worldPath: [[-173.0, -2325.0], [-245.0, -2300.0], [-260.0, -2290.0], [-266.5, -2290.0], [-384.0, -2310.5]],
        laneOffset: 0.0,
        startFrac: 0.22,
        speed: 7.4,
        color: 0x1c222b,
      },
      {
        type: 'sedan',
        worldPath: [[-173.0, -2325.0], [-245.0, -2300.0], [-260.0, -2290.0], [-266.5, -2290.0], [-384.0, -2310.5]],
        laneOffset: 0.0,
        startFrac: 0.68,
        speed: 7.8,
        color: 0x6f242c,
      },
    ],
    birdFlocks: [
      { cx: 0, cz: 0,  rx: 46, rz: 48, baseY: 84, count: 8, speed: 0.22, dir: 1 },
      { cx: 0, cz: 46, rx: 54, rz: 36, baseY: 54, count: 6, speed: 0.25, dir: -1 },
    ],
  });

  // --- SECTEUR 7 : LE PANTHÉON & PLACE DU PANTHÉON (+102, +26, +1913) ---
  // Tour réel de la place, dans le sens de circulation
  const TOUR_PLACE_PANTHEON = [
    [-37, 1874], [-9, 1928], [-13, 1938], [-5, 1947], [60, 1968], [88, 1977], [132, 1992], [159, 1895],
    [164, 1879], [142, 1870], [95, 1854], [24, 1830], [17, 1846], [-37, 1874],
  ];
  const updatePantheonLife = createSectorLife({
    parentGroup: pantheonLifeGroup,
    worldTrafficGroup: pantheonTrafficGroup,
    pedRoutes: [
      // Étudiants & visiteurs sur la Place du Panthéon devant le Péristyle
      { y: 0.06, speed: 1.18, count: 3, pts: [[-66, -24], [-66, 24], [-86, 24], [-86, -24]] },
      { y: 0.06, speed: 1.12, count: 3, pts: [[-88, -16], [-64, -16], [-64, -30], [-88, -30]] },
      { y: 0.06, speed: 1.10, count: 3, pts: [[-88, 16], [-64, 16], [-64, 30], [-88, 30]] },
      // Visiteurs intérieurs admirant le Pendule de Foucault & les fresques de Puvis de Chavannes !
      { y: 2.42, speed: 0.78, count: 3, pts: [[-28, -5.5], [-8, -8.5], [14, -8.5], [14, 8.5], [-8, 8.5], [-28, 5.5]] },
      { y: 2.42, speed: 0.72, count: 2, pts: [[-8.5, -24], [8.5, -24], [8.5, -9], [-8.5, -9]] },
      { y: 2.42, speed: 0.72, count: 2, pts: [[-8.5, 9], [8.5, 9], [8.5, 24], [-8.5, 24]] },
    ],
    vehicleSpecs: [
      {
        type: 'taxi',
        worldPath: TOUR_PLACE_PANTHEON,
        startFrac: 0.1,
        speed: 7.2,
        color: 0x1c222b,
      },
      {
        type: 'sedan',
        worldPath: TOUR_PLACE_PANTHEON,
        startFrac: 0.45,
        speed: 6.8,
        color: 0x385075,
      },
      {
        type: 'velib',
        worldPath: TOUR_PLACE_PANTHEON,
        startFrac: 0.75,
        speed: 4.6,
      },
    ],
    birdFlocks: [
      { cx: 0, cz: 0, rx: 40, rz: 40, baseY: 86, count: 7, speed: 0.21, dir: 1 },
      { cx: -52, cz: 0, rx: 32, rz: 36, baseY: 46, count: 5, speed: 0.25, dir: -1 },
    ],
  });

  let elapsed = 0;

  function update(dt, nightFactor = 0.1, activeMonumentId = 'saint-eustache') {
    const clampedDt = Math.min(dt, 0.05);
    elapsed += clampedDt;

    const lightsOn = Math.max(0, (nightFactor - 0.22) / 0.78);
    matHeadlight.emissiveIntensity = 0.2 + lightsOn * 2.6;
    matTaillight.emissiveIntensity = 0.2 + lightsOn * 2.2;
    matHeadlightBeam.opacity = lightsOn * 0.22;
    const showBeams = lightsOn > 0.02;
    for (let i = 0; i < headlightBeams.length; i++) {
      headlightBeams[i].visible = showBeams;
    }

    if (!lifeRoot.visible) return;

    eustacheLifeGroup.visible =
      activeMonumentId !== 'tour-eiffel' &&
      activeMonumentId !== 'arc-de-triomphe' &&
      activeMonumentId !== 'palais-garnier' &&
      activeMonumentId !== 'notre-dame' &&
      activeMonumentId !== 'sacre-coeur' &&
      activeMonumentId !== 'pantheon';
    eiffelLifeGroup.visible = activeMonumentId === 'tour-eiffel';
    eiffelWorldTrafficGroup.visible = eiffelLifeGroup.visible;
    arcLifeGroup.visible = activeMonumentId === 'arc-de-triomphe';
    garnierLifeGroup.visible = activeMonumentId === 'palais-garnier';
    garnierWorldTrafficGroup.visible = garnierLifeGroup.visible;
    notreDameLifeGroup.visible = activeMonumentId === 'notre-dame';
    notreDameWorldTrafficGroup.visible = notreDameLifeGroup.visible;
    sacreCoeurLifeGroup.visible = activeMonumentId === 'sacre-coeur';
    sacreCoeurWorldTrafficGroup.visible = sacreCoeurLifeGroup.visible;
    pantheonLifeGroup.visible = activeMonumentId === 'pantheon';

    eustacheTrafficGroup.visible = eustacheLifeGroup.visible;
    pantheonTrafficGroup.visible = pantheonLifeGroup.visible;

    if (eustacheLifeGroup.visible) updateEustacheLife(clampedDt, elapsed);
    if (eiffelLifeGroup.visible) updateEiffelLife(clampedDt, elapsed);
    if (arcLifeGroup.visible) updateArcLife(clampedDt, elapsed);
    if (garnierLifeGroup.visible) updateGarnierLife(clampedDt, elapsed);
    if (notreDameLifeGroup.visible) updateNotreDameLife(clampedDt, elapsed);
    if (sacreCoeurLifeGroup.visible) updateSacreCoeurLife(clampedDt, elapsed);
    if (pantheonLifeGroup.visible) updatePantheonLife(clampedDt, elapsed);
  }

  /** La circulation réelle (circulation.js) remplace ces véhicules. */
  function hideTraffic() {
    trafficParts.forEach((o) => { if (o) o.visible = false; });
  }

  return {
    root: lifeRoot,
    hideTraffic,
    update,
  };
}
