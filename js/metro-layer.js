import * as THREE from 'three';
import { gpsToMeters, getParisElevation } from './paris-data.js';
import { isEn } from './i18n.js';

/**
 * ============================================================================
 * CALQUE 3D DES 265 STATIONS DE MÉTRO DE PARIS INTRA-MUROS (2 DRAW CALLS)
 * - Données officielles IDFM : data/paris-metro-stations.json (18 Ko)
 * - Rendu ultra-léger : 1 InstancedMesh (mâts Guimard) + 1 InstancedMesh (médaillons M billboard)
 * - Tooltip interactif au survol avec les vraies pastilles colorées officielles RATP (Lignes 1..14)
 * - Activé par défaut + toggle instantané dans le bandeau supérieur
 * ============================================================================
 */

export const METRO_LINE_COLORS = {
  '1': { bg: '#FFCD00', fg: '#141720' },
  '2': { bg: '#0064B0', fg: '#FFFFFF' },
  '3': { bg: '#9F9825', fg: '#FFFFFF' },
  '3bis': { bg: '#98D4E2', fg: '#141720' },
  '4': { bg: '#C04191', fg: '#FFFFFF' },
  '5': { bg: '#F28E42', fg: '#141720' },
  '6': { bg: '#83C491', fg: '#141720' },
  '7': { bg: '#F3A4BA', fg: '#141720' },
  '7bis': { bg: '#83C491', fg: '#141720' },
  '8': { bg: '#CEADD2', fg: '#141720' },
  '9': { bg: '#D5C900', fg: '#141720' },
  '10': { bg: '#E3B32A', fg: '#141720' },
  '11': { bg: '#8D5E2A', fg: '#FFFFFF' },
  '12': { bg: '#00814F', fg: '#FFFFFF' },
  '13': { bg: '#98D4E2', fg: '#141720' },
  '14': { bg: '#662483', fg: '#FFFFFF' },
};

function createMetroBadgeTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  // Ombre douce extérieure
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 16, 28, 0.45)';
  ctx.fill();

  // Disque jaune officiel Métro de Paris cerclé bleu RATP
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#f6cc36';
  ctx.fill();
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#153466';
  ctx.stroke();

  // Lettre M nette au centre
  ctx.fillStyle = '#153466';
  ctx.font = '800 66px Inter, system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', 64, 67);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let sharedStationsCache = [];

export function findBestMetroAlternative(fromPos, toPos, walkMinutes = 0) {
  if (!fromPos || !toPos || walkMinutes < 15 || !sharedStationsCache.length) return null;

  const MAX_ACCESS_M = 580;
  const nearFrom = [];
  const nearTo = [];

  for (let i = 0; i < sharedStationsCache.length; i++) {
    const st = sharedStationsCache[i];
    if (!st.lines || st.lines.length === 0) continue;
    const dFrom = Math.hypot(st.x - fromPos.x, st.z - fromPos.z);
    if (dFrom <= MAX_ACCESS_M) nearFrom.push({ st, d: dFrom });
    const dTo = Math.hypot(st.x - toPos.x, st.z - toPos.z);
    if (dTo <= MAX_ACCESS_M) nearTo.push({ st, d: dTo });
  }

  nearFrom.sort((a, b) => a.d - b.d);
  nearTo.sort((a, b) => a.d - b.d);
  const candFrom = nearFrom.slice(0, 6);
  const candTo = nearTo.slice(0, 6);
  if (!candFrom.length || !candTo.length) return null;

  // 1. Chercher la meilleure liaison DIRECTE (même ligne RATP)
  let bestDirect = null;
  for (const a of candFrom) {
    for (const b of candTo) {
      if (a.st.name === b.st.name) continue;
      const common = a.st.lines.find((l) => b.st.lines.includes(l));
      if (!common) continue;
      const rideM = Math.hypot(b.st.x - a.st.x, b.st.z - a.st.z);
      if (rideM < 280) continue;
      const walkDepMin = Math.max(1, Math.round(a.d / 75));
      const walkArrMin = Math.max(1, Math.round(b.d / 75));
      const rideMin = Math.max(2, Math.round(rideM / 410));
      const totalMin = walkDepMin + 3 + rideMin + walkArrMin;
      if (!bestDirect || totalMin < bestDirect.totalMin) {
        bestDirect = {
          dep: a.st,
          arr: b.st,
          directLine: common,
          depLine: common,
          arrLine: common,
          walkDepMin,
          walkArrMin,
          totalMin,
          isDirect: true,
        };
      }
    }
  }
  if (bestDirect) return bestDirect;

  // 2. Repli : station la plus proche au départ + station la plus proche à l'arrivée (1 correspondance)
  const a = candFrom[0];
  const b = candTo.find((x) => x.st.name !== a.st.name);
  if (!b) return null;
  const rideM = Math.hypot(b.st.x - a.st.x, b.st.z - a.st.z);
  if (rideM < 350) return null;
  const walkDepMin = Math.max(1, Math.round(a.d / 75));
  const walkArrMin = Math.max(1, Math.round(b.d / 75));
  const rideMin = Math.max(3, Math.round(rideM / 380));
  const totalMin = walkDepMin + 3 + rideMin + 4 + walkArrMin;
  return {
    dep: a.st,
    arr: b.st,
    directLine: null,
    depLine: a.st.lines[0],
    arrLine: b.st.lines[0],
    walkDepMin,
    walkArrMin,
    totalMin,
    isDirect: false,
  };
}

export function createMetroLayer({ scene, camera, domElement, controller, ui }) {
  const group = new THREE.Group();
  group.name = 'ParisMetroStations3D';
  scene.add(group);

  const state = {
    visible: true,
    stations: [],
    hoveredIdx: -1,
  };

  let polesInst = null;
  let badgesInst = null;
  const dummy = new THREE.Object3D();
  const tmpPos = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const colorIdle = new THREE.Color(0xffffff);
  const colorHover = new THREE.Color(0xfff5c2);
  let lastHovered = -1;
  let lastCamPos = new THREE.Vector3(Infinity, Infinity, Infinity);
  let lastCamQuat = new THREE.Quaternion();

  // Tooltip dédié au métro (avec pastilles colorées RATP)
  const metroTooltip = document.createElement('div');
  metroTooltip.id = 'metro-hover-tooltip';
  metroTooltip.className = 'metro-hover-tooltip';
  metroTooltip.hidden = true;
  document.body.appendChild(metroTooltip);

  function hideTooltip() {
    if (state.hoveredIdx !== -1) {
      state.hoveredIdx = -1;
      if (badgesInst && lastHovered >= 0) {
        badgesInst.setColorAt(lastHovered, colorIdle);
        if (badgesInst.instanceColor) badgesInst.instanceColor.needsUpdate = true;
        lastHovered = -1;
      }
    }
    metroTooltip.hidden = true;
  }

  function renderTooltipHtml(station) {
    const badges = (station.lines || [])
      .map((line) => {
        const c = METRO_LINE_COLORS[line] || { bg: '#153466', fg: '#ffffff' };
        return `<span class="metro-line-pill" style="background:${c.bg};color:${c.fg}">${escapeHtml(line)}</span>`;
      })
      .join('');
    const prefix = isEn() ? 'Metro' : 'Métro';
    return `
      <span class="metro-tip-m">M</span>
      <span class="metro-tip-name">${escapeHtml(prefix)} ${escapeHtml(station.name)}</span>
      ${badges ? `<span class="metro-tip-lines">${badges}</span>` : ''}
    `;
  }

  function buildMeshes(stations) {
    state.stations = stations.map((s) => {
      const m = gpsToMeters(s.lat, s.lon);
      const y = getParisElevation(m.x, m.z);
      // Hauteur nette au-dessus des toits parisiens & grandes gares (44 m ; 58 m à La Défense)
      const isDefense = m.x < -6800;
      const poleHeight = isDefense ? 56.0 : 42.0;
      return {
        ...s,
        x: m.x,
        y,
        z: m.z,
        poleHeight,
        badgeY: y + poleHeight + 2.0,
      };
    });
    sharedStationsCache = state.stations;

    const count = state.stations.length;
    if (count === 0) return;

    // 1. Mâts fins vert Guimard reliant la station au sol jusqu'au médaillon (1 Draw Call)
    const poleGeo = new THREE.CylinderGeometry(0.22, 0.36, 1.0, 5);
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x2c6e58,
      roughness: 0.55,
      metalness: 0.35,
    });
    polesInst = new THREE.InstancedMesh(poleGeo, poleMat, count);
    polesInst.frustumCulled = false;

    state.stations.forEach((st, i) => {
      dummy.position.set(st.x, st.y + st.poleHeight * 0.5, st.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, st.poleHeight, 1);
      dummy.updateMatrix();
      polesInst.setMatrixAt(i, dummy.matrix);
    });
    polesInst.instanceMatrix.needsUpdate = true;

    // 2. Médaillons ronds jaunes « M » en billboard face caméra (1 Draw Call)
    const badgeGeo = new THREE.PlaneGeometry(1, 1);
    const badgeMat = new THREE.MeshBasicMaterial({
      map: createMetroBadgeTexture(),
      transparent: true,
      alphaTest: 0.2,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    badgesInst = new THREE.InstancedMesh(badgeGeo, badgeMat, count);
    badgesInst.frustumCulled = false;
    badgesInst.renderOrder = 8;

    for (let i = 0; i < count; i++) {
      badgesInst.setColorAt(i, colorIdle);
    }
    if (badgesInst.instanceColor) badgesInst.instanceColor.needsUpdate = true;

    group.add(polesInst, badgesInst);
    group.visible = state.visible;
    update(0, true);
  }

  // Chargement asynchrone léger (18 Ko)
  if (typeof fetch === 'function') {
    fetch('./data/paris-metro-stations.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.stations)) {
          buildMeshes(data.stations);
        }
      })
      .catch(() => {
        // Ignore si indisponible
      });
  }

  function pickStation(clientX, clientY) {
    if (!state.visible || !badgesInst || controller.pointerLock.isLocked) return -1;
    const rect = domElement.getBoundingClientRect();
    pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObject(badgesInst, false);
    if (hits.length > 0 && typeof hits[0].instanceId === 'number') {
      return hits[0].instanceId;
    }
    return -1;
  }

  domElement.addEventListener('pointermove', (e) => {
    if (!state.visible || !badgesInst) return;
    // Ne pas raycaster pendant un drag souris (évite le coût CPU sur 265 instances)
    if (e.buttons !== 0) return;
    // Ne pas écraser un tooltip POI/Monument déjà affiché
    if (ui.tooltip && !ui.tooltip.hidden) {
      hideTooltip();
      return;
    }
    const idx = pickStation(e.clientX, e.clientY);
    if (idx >= 0 && state.stations[idx]) {
      const st = state.stations[idx];
      if (idx !== lastHovered) {
        if (lastHovered >= 0) badgesInst.setColorAt(lastHovered, colorIdle);
        badgesInst.setColorAt(idx, colorHover);
        if (badgesInst.instanceColor) badgesInst.instanceColor.needsUpdate = true;
        lastHovered = idx;
      }
      state.hoveredIdx = idx;
      metroTooltip.innerHTML = renderTooltipHtml(st);
      metroTooltip.style.left = `${e.clientX}px`;
      metroTooltip.style.top = `${e.clientY}px`;
      metroTooltip.hidden = false;
      domElement.classList.add('pointer-hover');
    } else if (state.hoveredIdx !== -1) {
      hideTooltip();
      if (!ui.tooltip || ui.tooltip.hidden) {
        domElement.classList.remove('pointer-hover');
      }
    }
  });

  domElement.addEventListener('pointerleave', hideTooltip);

  function setVisible(vis) {
    state.visible = Boolean(vis);
    group.visible = state.visible;
    if (!state.visible) {
      hideTooltip();
    } else {
      update(0, true);
    }
  }

  let updateAccum = 0;

  function update(dt, force = false) {
    if (!state.visible || !badgesInst || state.stations.length === 0) return;

    // Cadence légère (~12 Hz max quand la caméra se déplace en continu, ex. Croisière)
    if (!force) {
      updateAccum += dt || 0.016;
      if (updateAccum < 0.08) return;
    }
    updateAccum = 0;

    // Évite de recalculer les 265 matrices si la caméra n'a pas bougé
    const camMoved =
      force ||
      lastCamPos.distanceToSquared(camera.position) > 9.0 ||
      lastCamQuat.angleTo(camera.quaternion) > 0.025;

    if (!camMoved) return;
    lastCamPos.copy(camera.position);
    lastCamQuat.copy(camera.quaternion);

    const cx = camera.position.x;
    const cy = camera.position.y;
    const cz = camera.position.z;
    const quat = camera.quaternion;

    for (let i = 0; i < state.stations.length; i++) {
      const st = state.stations[i];
      const dist = Math.hypot(cx - st.x, cy - st.badgeY, cz - st.z);

      // Au-delà de 2400 m, on réduit à 0 pour garder l'horizon parisien super propre
      if (dist > 2400) {
        dummy.position.set(st.x, st.badgeY, st.z);
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        badgesInst.setMatrixAt(i, dummy.matrix);
        continue;
      }

      const fade = dist > 1800 ? 1 - (dist - 1800) / 600 : 1;
      const baseSize = THREE.MathUtils.clamp(dist * 0.032, 7.5, 28) * fade;
      const hoverBoost = i === state.hoveredIdx ? 1.25 : 1.0;

      tmpPos.set(st.x, st.badgeY, st.z);
      dummy.position.copy(tmpPos);
      dummy.quaternion.copy(quat);
      dummy.scale.setScalar(baseSize * hoverBoost);
      dummy.updateMatrix();
      badgesInst.setMatrixAt(i, dummy.matrix);
    }
    badgesInst.instanceMatrix.needsUpdate = true;
  }

  return {
    state,
    setVisible,
    update,
  };
}
