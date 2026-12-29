import { tablierA } from './ponts-profil.js';
import * as THREE from 'three';
import { getParisElevation, SEINE_POINTS, distanceToPolyline } from './paris-data.js';
import { seineUniforms, SEINE_PARS, SEINE_EMISSION, mettreEnLumiere } from './lumieres-seine.js';
import { weatherUniforms, WEATHER_PARS, WEATHER_SURFACE, WEATHER_FOG } from './meteo.js';

/**
 * ============================================================================
 * PARIS LA NUIT
 * 1. Réverbères réels (« Éclairage public », Ville de Paris, ODbL) :
 *    data/paris-lampes.bin, produit par scripts/carte-ville/8_lampes.py.
 *    - une carte de lumière éclaire rues et bas des façades (1 lecture de texture) ;
 *    - un point lumineux par réverbère, et le mât en 3D à proximité.
 * 2. Reflet de la ville dans la Seine : vue miroir en basse définition.
 * 3. Halos : copie de l'image finale, zones claires floutées puis ajoutées.
 * Le mode Éco garde les réverbères, sans reflet ni halo. Si l'affichage ralentit,
 * les effets s'allègent d'eux-mêmes.
 * ============================================================================
 */

const LAMP_MAGIC = 0x31504c50; // 'PLP1'
const MAP_X0 = -7000;
const MAP_Z0 = -4400;
const MAP_STEP = 4.5;
const MAP_W = 2800;
const MAP_H = 2200;
const ELEV_MAX = 140;
const LAMP_RADIUS = 24;
const TILE = 2400;
const POLE_DIST = 190;
const POLE_MAX = 900;
const RIVER_Y = 0.022;
const hautPont = (x, z) => (tablierA(x, z) ?? 5.5) + 1.4; // réverbère de pont, au-dessus du tablier

export const lampUniforms = {
  uLampMap: { value: null },
  uLampBox: { value: new THREE.Vector4(MAP_X0, MAP_Z0, 1 / (MAP_W * MAP_STEP), 1 / (MAP_H * MAP_STEP)) },
  uLampOn: { value: 0 },
};

// Lumière des réverbères et météo, ajoutées à tous les matériaux de la ville
function cityShader(shader) {
  Object.assign(shader.uniforms, lampUniforms, weatherUniforms, seineUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLampPos;')
    .replace('#include <project_vertex>', `#include <project_vertex>
      vec4 lampPos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        lampPos = instanceMatrix * lampPos;
      #endif
      vLampPos = (modelMatrix * lampPos).xyz;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vLampPos;
      uniform sampler2D uLampMap;
      uniform vec4 uLampBox;
      uniform float uLampOn;
      ${WEATHER_PARS}
      ${SEINE_PARS}`)
    .replace('#include <fog_fragment>', `#include <fog_fragment>\n${WEATHER_FOG}`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${WEATHER_SURFACE}
      ${SEINE_EMISSION}
      if (uLampOn > 0.01) {
        vec4 lamp = texture2D(uLampMap, (vLampPos.xz - uLampBox.xy) * uLampBox.zw);
        float lampH = max(0.0, vLampPos.y - lamp.g * ${ELEV_MAX.toFixed(1)} - 3.0);
        vec3 lampCol = mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.72, 0.42), lamp.b);
        totalEmissiveRadiance += diffuseColor.rgb * lampCol * lamp.r * uLampOn * exp(-lampH * 0.13) * (1.0 - 0.62 * neigeSol);
      }`);
}

/** Fait recevoir la lumière des réverbères à toute la ville. À appeler avant le premier rendu. */
export function installLampLight(scene) {
  mettreEnLumiere(scene);
  const vus = new Set();
  scene.traverse((o) => {
    if (!o.material) return;
    [o.material].flat().forEach((m) => {
      if (!m.isMeshStandardMaterial || vus.has(m)) return;
      vus.add(m);
      const surface = m.userData.surface;
      m.onBeforeCompile = surface ? (shader) => { surface(shader); cityShader(shader); } : cityShader;
    });
  });
}

function parseLamps(buffer) {
  const [magic, n] = new Uint32Array(buffer, 0, 2);
  if (magic !== LAMP_MAGIC) throw new Error('Format paris-lampes.bin invalide');
  const xz = new Int16Array(buffer, 8, n * 2);
  const b = new Uint8Array(buffer, 8 + n * 4, n * 2);
  const x = new Float32Array(n);
  const z = new Float32Array(n);
  const y = new Float32Array(n);
  const h = new Float32Array(n);
  const warm = new Float32Array(n);
  const power = new Float32Array(n);
  const kind = new Uint8Array(n); // bit 0 : fixé au mur, bit 1 : lanterne de style
  for (let i = 0; i < n; i++) {
    x[i] = xz[i * 2] * 0.25;
    z[i] = xz[i * 2 + 1] * 0.25;
    y[i] = getParisElevation(x[i], z[i]);
    h[i] = b[i * 2] * 0.1; // 0 : réverbère de pont, sans mât (la hauteur du tablier n'est pas dans les données)
    const c = b[i * 2 + 1];
    warm[i] = (c & 7) / 7;
    power[i] = ((c >> 3) & 7) / 7;
    kind[i] = c >> 6;
  }
  return { n, x, y, z, h, warm, power, kind };
}

// R : lumière reçue au sol, G : altitude du sol, B : teinte (ambre -> blanc chaud)
function buildLampMap(L) {
  const size = MAP_W * MAP_H;
  const sum = new Float32Array(size);
  const elev = new Float32Array(size);
  const tint = new Float32Array(size);
  const weight = new Float32Array(size);
  const r = Math.ceil(LAMP_RADIUS / MAP_STEP);
  for (let i = 0; i < L.n; i++) {
    const cx = (L.x[i] - MAP_X0) / MAP_STEP - 0.5;
    const cz = (L.z[i] - MAP_Z0) / MAP_STEP - 0.5;
    const ix = Math.round(cx);
    const iz = Math.round(cz);
    if (ix < r || iz < r || ix >= MAP_W - r || iz >= MAP_H - r) continue;
    const gain = 0.45 + 0.55 * L.power[i];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = ((ix + dx - cx) ** 2 + (iz + dz - cz) ** 2) * (MAP_STEP / LAMP_RADIUS) ** 2;
        if (d2 >= 1) continue;
        const f = (1 - d2) * (1 - d2);
        const k = (iz + dz) * MAP_W + ix + dx;
        sum[k] += f * f * gain;
        weight[k] += f;
        elev[k] += f * L.y[i];
        tint[k] += f * L.warm[i];
      }
    }
  }
  const data = new Uint8Array(size * 4);
  for (let k = 0; k < size; k++) {
    if (weight[k] === 0) continue;
    data[k * 4] = 255 * (1 - Math.exp(-0.95 * sum[k]));
    data[k * 4 + 1] = (255 * elev[k]) / weight[k] / ELEV_MAX;
    data[k * 4 + 2] = (255 * tint[k]) / weight[k];
    data[k * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, MAP_W, MAP_H);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function buildLampPoints(L) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uOn: { value: 0 }, uPx: { value: 600 }, uFog: { value: 0.00016 } },
    vertexShader: /* glsl */ `
      attribute vec2 aLamp;
      uniform float uOn;
      uniform float uPx;
      uniform float uFog;
      varying vec3 vCol;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.0, -mv.z);
        mv.xyz *= 1.0 - min(0.7 / dist, 0.3); // légèrement devant la façade ou le mât
        gl_Position = projectionMatrix * mv;
        float px = uPx * 3.4 / dist;
        gl_PointSize = clamp(px, 2.0, 90.0);
        float fog = exp(-uFog * uFog * dist * dist * 0.55);
        float loin = clamp(px / 1.8, 0.45, 1.0);
        vCol = mix(vec3(1.0, 0.58, 0.24), vec3(1.0, 0.82, 0.58), aLamp.x)
          * (0.65 + 0.35 * aLamp.y) * uOn * fog * loin;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float halo = (1.0 - d) * (1.0 - d);
        float coeur = smoothstep(0.30, 0.05, d);
        gl_FragColor = vec4(vCol * (halo * 0.55 + coeur) + vec3(coeur * 0.25) * vCol.r, 1.0);
      }
    `,
  });
  // Sol mouillé : reflet de chaque réverbère, à l'endroit exact où l'œil le verrait dans la chaussée
  const wetMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uOn: { value: 0 }, uPx: mat.uniforms.uPx },
    vertexShader: /* glsl */ `
      attribute vec2 aLamp;
      attribute float aSol;
      uniform float uOn;
      uniform float uPx;
      varying vec3 vCol;
      varying float vGrain;
      void main() {
        float hl = position.y - aSol;
        float hc = max(cameraPosition.y - aSol, 0.5);
        vec3 p = vec3(mix(position.x, cameraPosition.x, hl / (hl + hc)), aSol + 0.16, mix(position.z, cameraPosition.z, hl / (hl + hc)));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        float force = uOn * smoothstep(650.0, 120.0, dist) * step(0.5, hl) * smoothstep(0.75, 0.15, hc / (dist + hc));
        gl_Position = force < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (1.2 + hl * 0.55) / dist, 3.0, 220.0);
        vCol = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.52), aLamp.x) * force * 0.42;
        vGrain = fract(position.x * 0.37 + position.z * 0.71) * 20.0;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vGrain;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        q.x += sin(q.y * 17.0 + vGrain) * 0.05 + sin(q.y * 41.0 + vGrain * 2.0) * 0.025;
        float a = exp(-q.x * q.x * 55.0) * (1.0 - q.y * q.y) * (0.72 + 0.28 * sin(q.y * 29.0 + vGrain));
        gl_FragColor = vec4(vCol * max(a, 0.0), 1.0);
      }
    `,
  });
  const wetGroup = new THREE.Group();
  wetGroup.name = 'ReverberesRefletsSol';
  wetGroup.visible = false;
  const tiles = new Map();
  for (let i = 0; i < L.n; i++) {
    const key = `${Math.floor(L.x[i] / TILE)},${Math.floor(L.z[i] / TILE)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = []));
    t.push(i);
  }
  const group = new THREE.Group();
  group.name = 'ReverberesLumieres';
  tiles.forEach((ids) => {
    const pos = new Float32Array(ids.length * 3);
    const lamp = new Uint8Array(ids.length * 2);
    const sol = new Float32Array(ids.length);
    ids.forEach((i, k) => {
      pos.set([L.x[i], L.y[i] + (L.h[i] || hautPont(L.x[i], L.z[i])), L.z[i]], k * 3);
      lamp.set([L.warm[i] * 255, L.power[i] * 255], k * 2);
      sol[k] = L.h[i] ? L.y[i] : L.y[i] + hautPont(L.x[i], L.z[i]);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aLamp', new THREE.BufferAttribute(lamp, 2, true));
    geo.setAttribute('aSol', new THREE.BufferAttribute(sol, 1));
    geo.computeBoundingSphere();
    const pts = new THREE.Points(geo, mat);
    pts.matrixAutoUpdate = false;
    group.add(pts);
    const wet = new THREE.Points(geo, wetMat);
    wet.matrixAutoUpdate = false;
    wet.frustumCulled = false; // le reflet peut être visible sans la lampe
    wetGroup.add(wet);
  });
  group.visible = false;
  // Traînées des réverbères des quais sur l'eau : en Éco, elles remplacent la vue miroir
  const eauMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneMinusDstColorFactor,
    blendDst: THREE.OneFactor,
    uniforms: { uOn: { value: 0 }, uPx: mat.uniforms.uPx, uTemps: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 aLamp;
      uniform float uOn;
      uniform float uPx;
      varying vec3 vCol;
      varying float vGrain;
      void main() {
        float hl = position.y;
        float hc = max(cameraPosition.y, 0.5);
        // Point de l'eau où la lampe se reflète, ramené vers l'œil : la traînée s'étire dans les vagues
        float k = hl / (hl + hc);
        vec3 p = vec3(mix(position.x, cameraPosition.x, k), 0.10, mix(position.z, cameraPosition.z, k));
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float dist = max(1.0, -mv.z);
        float force = uOn * smoothstep(620.0, 90.0, dist) * smoothstep(0.55, 0.10, hc / (dist + hc)) * smoothstep(12.0, 70.0, dist);
        gl_Position = force < 0.01 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
        gl_PointSize = clamp(uPx * (2.2 + hl * 0.75) / dist, 4.0, 240.0);
        vCol = mix(vec3(1.0, 0.56, 0.22), vec3(1.0, 0.78, 0.52), aLamp.x) * force * 0.30;
        vGrain = fract(position.x * 0.37 + position.z * 0.71) * 20.0;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTemps;
      varying vec3 vCol;
      varying float vGrain;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0;
        q.x += sin(q.y * 15.0 + vGrain - uTemps * 2.6) * 0.06 + sin(q.y * 37.0 + vGrain * 2.0 + uTemps * 3.7) * 0.03;
        float a = exp(-q.x * q.x * 70.0) * (1.0 - q.y * q.y) * (0.62 + 0.38 * sin(q.y * 27.0 + vGrain - uTemps * 3.1));
        gl_FragColor = vec4(vCol * max(a, 0.0), 1.0);
      }
    `,
  });
  const pres = [];
  for (let i = 0; i < L.n; i++) {
    if (L.y[i] > 6) continue;
    const cite = L.x[i] > -460 && L.x[i] < 1250 && L.z[i] > 560 && L.z[i] < 1600;
    if (distanceToPolyline(L.x[i], L.z[i], SEINE_POINTS) < (cite ? 420 : 118)) pres.push(i);
  }
  const eauGeo = new THREE.BufferGeometry();
  eauGeo.setAttribute('position', new THREE.Float32BufferAttribute(pres.flatMap((i) => [L.x[i], L.y[i] + (L.h[i] || hautPont(L.x[i], L.z[i])), L.z[i]]), 3));
  eauGeo.setAttribute('aLamp', new THREE.Uint8BufferAttribute(pres.flatMap((i) => [L.warm[i] * 255, L.power[i] * 255]), 2, true));
  const eau = new THREE.Points(eauGeo, eauMat);
  eau.name = 'ReverberesRefletsSeine';
  eau.frustumCulled = false;
  eau.visible = false;
  return { group, mat, wetGroup, wetMat, eau, eauMat };
}

// Mâts et lanternes en 3D autour du visiteur (3 draw calls)
function buildLampPoles(L) {
  const group = new THREE.Group();
  group.name = 'ReverberesMats';
  const metal = new THREE.MeshStandardMaterial({ color: 0x27302e, roughness: 0.6, metalness: 0.45 });
  const verre = new THREE.MeshStandardMaterial({ color: 0xf2e6cc, roughness: 0.4, emissive: 0xffc98a, emissiveIntensity: 0 });
  const mast = new THREE.CylinderGeometry(0.05, 0.1, 1, 6);
  mast.translate(0, 0.5, 0);
  const foot = new THREE.CylinderGeometry(0.13, 0.2, 0.9, 8);
  foot.translate(0, 0.45, 0);
  const head = new THREE.CylinderGeometry(0.26, 0.15, 0.5, 6);
  const masts = new THREE.InstancedMesh(mast, metal, POLE_MAX);
  const feet = new THREE.InstancedMesh(foot, metal, POLE_MAX);
  const heads = new THREE.InstancedMesh(head, verre, POLE_MAX);
  [masts, feet, heads].forEach((m) => {
    m.frustumCulled = false;
    m.count = 0;
    group.add(m);
  });
  const CELL = 200;
  const grid = new Map();
  for (let i = 0; i < L.n; i++) {
    if (L.h[i] === 0) continue;
    const key = `${Math.floor(L.x[i] / CELL)},${Math.floor(L.z[i] / CELL)}`;
    let c = grid.get(key);
    if (!c) grid.set(key, (c = []));
    c.push(i);
  }
  const o = new THREE.Object3D();
  let lastX = Infinity;
  let lastZ = Infinity;
  function update(cam) {
    group.visible = cam.y < 230;
    if (!group.visible || Math.hypot(cam.x - lastX, cam.z - lastZ) < 25) return;
    lastX = cam.x;
    lastZ = cam.z;
    let nPole = 0;
    let nHead = 0;
    const gx = Math.floor(cam.x / CELL);
    const gz = Math.floor(cam.z / CELL);
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const i of grid.get(`${gx + a},${gz + b}`) || []) {
          if (nHead >= POLE_MAX || Math.hypot(L.x[i] - cam.x, L.z[i] - cam.z) > POLE_DIST) continue;
          const style = (L.kind[i] & 2) !== 0;
          o.position.set(L.x[i], L.y[i] + L.h[i], L.z[i]);
          o.scale.set(style ? 1.15 : 1, style ? 1.35 : 0.45, style ? 1.15 : 1);
          o.updateMatrix();
          heads.setMatrixAt(nHead++, o.matrix);
          if (L.kind[i] & 1) continue;
          o.position.y = L.y[i];
          o.scale.set(1, L.h[i], 1);
          o.updateMatrix();
          masts.setMatrixAt(nPole, o.matrix);
          o.scale.set(1, 1, 1);
          o.updateMatrix();
          feet.setMatrixAt(nPole++, o.matrix);
        }
      }
    }
    masts.count = nPole;
    feet.count = nPole;
    heads.count = nHead;
    [masts, feet, heads].forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }
  return { group, verre, update };
}

/** Vue miroir de la scène sous le plan d'eau, lue par le shader de la Seine. */
function createRiverReflection(renderer, scene, waterMat) {
  const target = new THREE.WebGLRenderTarget(16, 16, { colorSpace: THREE.SRGBColorSpace });
  // Même traitement des couleurs qu'à l'écran : les matériaux gardent leurs programmes déjà compilés
  target.isXRRenderTarget = true;
  const cam = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane();
  const clip = new THREE.Vector4();
  const q = new THREE.Vector4();
  const look = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const size = new THREE.Vector2();
  const hidden = [];
  let excluded = null;
  let tiles = null;

  // Axe du fleuve : sert à savoir si l'eau est dans le champ
  const river = [];
  for (let i = 0; i < SEINE_POINTS.length - 1; i++) {
    const a = SEINE_POINTS[i];
    const b = SEINE_POINTS[i + 1];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 70));
    for (let k = 0; k < n; k++) river.push(new THREE.Vector3(a.x + ((b.x - a.x) * k) / n, 0, a.z + ((b.z - a.z) * k) / n));
  }
  const ball = new THREE.Sphere(new THREE.Vector3(), 70);
  const frustum = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  function riverInView(camera) {
    if (camera.position.y > 520 || camera.position.y < 0.4) return false;
    frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const reach = 260 + camera.position.y * 5;
    return river.some((p) => p.distanceTo(camera.position) < reach && frustum.intersectsSphere((ball.center = p, ball)));
  }

  const NAMES = ['ParisVoirie', 'ParisOsmWater', 'VieParisienne', 'ParisMetroStations3D', 'TourPOIMarkers',
    'GrandMonumentBeacons3D', 'SaintEustacheRoot', 'SaintSulpiceMonument', 'ReverberesMats', 'ParcButtesChaumontGroup', 'EiffelJardins',
    'ReverberesRefletsSol', 'ReverberesRefletsSeine', 'ReverberesLumieres', 'Pluie', 'Neige', 'FacadesRelief', 'CirculationParis'];
  function hide(o) {
    if (o && o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  }

  function render(camera, scale) {
    if (!excluded) {
      excluded = NAMES.map((n) => scene.getObjectByName(n)).filter(Boolean);
      // Grand sol de la ville : invisible depuis l'eau
      scene.getObjectByName('ParisWorld1to1')?.children.forEach((o) => {
        if (o.isMesh && o.geometry.index?.count > 400000) excluded.push(o);
      });
      tiles = scene.getObjectByName('ParisOsmBuildings')?.userData.osmBuildingTiles || [];
    }
    renderer.getDrawingBufferSize(size).multiplyScalar(scale).floor();
    if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);

    cam.position.copy(camera.position);
    cam.position.y = 2 * RIVER_Y - camera.position.y;
    camera.getWorldDirection(dir);
    look.copy(camera.position).add(dir);
    look.y = 2 * RIVER_Y - look.y;
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    cam.up.y *= -1;
    cam.up.negate();
    cam.lookAt(look);
    cam.near = camera.near;
    cam.far = camera.far;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);

    const u = waterMat.uniforms.uReflMat.value;
    u.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    u.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // Plan de coupe oblique : rien de ce qui est sous l'eau (Lengyel)
    plane.setFromNormalAndCoplanarPoint(dir.set(0, 1, 0), look.set(0, RIVER_Y - 0.05, 0));
    plane.applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    excluded.forEach(hide);
    for (const t of tiles) {
      if (Math.hypot(t.cx - camera.position.x, t.cz - camera.position.z) > 1250
        || distanceToPolyline(t.cx, t.cz, SEINE_POINTS) > 900) {
        hide(t.wallsMesh);
        hide(t.roofsMesh);
      }
    }
    const shadowPending = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.needsUpdate = shadowPending;
    hidden.forEach((o) => { o.visible = true; });
    hidden.length = 0;
    waterMat.uniforms.uRefl.value = target.texture;
    return renderer.info.render.triangles;
  }
  return { riverInView, render, free: () => target.setSize(16, 16) };
}

/** Halos : l'image affichée n'est pas modifiée, on lui ajoute seulement la lueur de ses zones claires. */
function createGlow(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, ...extra,
  });
  const bright = pass({ tSrc: { value: null }, uPx: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D tSrc; uniform vec2 uPx; varying vec2 vUv;
    vec3 clair(vec2 o) {
      vec3 c = texture2D(tSrc, vUv + o * uPx).rgb;
      float m = max(c.r, max(c.g, c.b));
      return c * smoothstep(0.58, 1.0, m);
    }
    void main() {
      gl_FragColor = vec4((clair(vec2(-1.0)) + clair(vec2(1.0, -1.0)) + clair(vec2(-1.0, 1.0)) + clair(vec2(1.0))) * 0.25, 1.0);
    }`);
  const blur = pass({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
      c += (texture2D(tSrc, vUv + uDir * 1.385).rgb + texture2D(tSrc, vUv - uDir * 1.385).rgb) * 0.316;
      c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const compo = pass({ t0: { value: null }, t1: { value: null }, t2: { value: null }, uForce: { value: 0 } }, /* glsl */ `
    uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform float uForce; varying vec2 vUv;
    void main() {
      vec3 g = texture2D(t0, vUv).rgb * 0.42 + texture2D(t1, vUv).rgb * 0.55 + texture2D(t2, vUv).rgb * 0.75;
      gl_FragColor = vec4(g * uForce, 1.0);
    }`, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor });

  const rt = () => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  const levels = [[rt(), rt()], [rt(), rt()], [rt(), rt()]];
  const size = new THREE.Vector2();
  let frame = null;

  function draw(mat, target) {
    quad.material = mat;
    renderer.setRenderTarget(target);
    renderer.render(quad, ortho);
  }

  function render(force) {
    renderer.getDrawingBufferSize(size);
    if (!frame || frame.image.width !== size.x || frame.image.height !== size.y) {
      frame?.dispose();
      frame = new THREE.FramebufferTexture(size.x, size.y);
      frame.minFilter = THREE.LinearFilter;
      frame.magFilter = THREE.LinearFilter;
      levels.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.ceil(size.x / (4 << i)), Math.ceil(size.y / (4 << i)))));
    }
    renderer.copyFramebufferToTexture(frame);
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    bright.uniforms.tSrc.value = frame;
    bright.uniforms.uPx.value.set(1 / size.x, 1 / size.y);
    draw(bright, levels[0][0]);
    levels.forEach(([a, b], i) => {
      let src = i === 0 ? a : levels[i - 1][0];
      blur.uniforms.tSrc.value = src.texture;
      blur.uniforms.uDir.value.set(1 / a.width, 0);
      draw(blur, b);
      blur.uniforms.tSrc.value = b.texture;
      blur.uniforms.uDir.value.set(0, 1 / a.height);
      draw(blur, a);
    });
    compo.uniforms.t0.value = levels[0][0].texture;
    compo.uniforms.t1.value = levels[1][0].texture;
    compo.uniforms.t2.value = levels[2][0].texture;
    compo.uniforms.uForce.value = force;
    draw(compo, null);
    renderer.autoClear = auto;
  }
  return { render };
}

// Niveaux d'effets, du plus léger au plus beau : [définition du reflet, une image sur N, halos]
const LEVELS = [
  { scale: 0, every: 1, glow: false },
  { scale: 0.3, every: 3, glow: true },
  { scale: 0.42, every: 2, glow: true },
  { scale: 0.6, every: 1, glow: true },
];
const LEVEL_BY_QUALITY = { eco: 0, balanced: 2, ultra: 3 };

export function createNightEffects({ renderer, scene, camera, perf, lampesBuf }) {
  const water = scene.getObjectByName('ParisOsmWater');
  const lampMat = { points: null, poles: null };
  if (lampesBuf) {
    const L = parseLamps(lampesBuf);
    lampUniforms.uLampMap.value = buildLampMap(L);
    lampMat.points = buildLampPoints(L);
    lampMat.poles = buildLampPoles(L);
    scene.add(lampMat.points.group, lampMat.points.wetGroup, lampMat.points.eau, lampMat.poles.group);
  }
  installLampLight(scene);

  const reflection = water?.material.uniforms?.uReflMat ? createRiverReflection(renderer, scene, water.material) : null;
  const glow = createGlow(renderer);
  const size = new THREE.Vector2();
  let quality = perf.getQuality();
  let level = LEVEL_BY_QUALITY[quality];
  let slowTime = 0;
  let frameNo = 0;
  let reflTriangles = 0;
  let hadRefl = false;

  // Sous 22 images/s pendant 4 s, on descend d'un niveau ; un changement de mode remet tout à zéro
  function adapt(dt, active) {
    if (perf.getQuality() !== quality) {
      quality = perf.getQuality();
      level = LEVEL_BY_QUALITY[quality];
      slowTime = 0;
    }
    if (!active || level === 0 || dt > 0.5) return;
    slowTime = perf.getStats().fps < 22 ? slowTime + dt : Math.max(0, slowTime - dt);
    if (slowTime > 4) {
      level--;
      slowTime = 0;
    }
  }

  // Voyage dans le temps : 1 aujourd'hui, moins pour le gaz, 0 avant les réverbères
  let lampes = 1;

  function beforeRender(dt, nightFactor) {
    const on = THREE.MathUtils.smoothstep(nightFactor, 0.3, 0.75) * lampes;
    lampUniforms.uLampOn.value = lampMat.points ? on * 0.78 : 0;
    renderer.getDrawingBufferSize(size);
    if (lampMat.points) {
      const { group, mat } = lampMat.points;
      group.visible = on > 0.01;
      mat.uniforms.uOn.value = on;
      mat.uniforms.uPx.value = (size.y * camera.projectionMatrix.elements[5]) / 2;
      mat.uniforms.uFog.value = scene.fog.density;
      const wet = on * weatherUniforms.uMeteo.value.x;
      lampMat.points.wetGroup.visible = wet > 0.01;
      lampMat.points.wetMat.uniforms.uOn.value = wet;
      if (wet > 0.01) {
        lampMat.points.wetGroup.children.forEach((o) => {
          const s = o.geometry.boundingSphere;
          o.visible = Math.hypot(s.center.x - camera.position.x, s.center.z - camera.position.z) < s.radius + 650;
        });
      }
      const { eau, eauMat } = lampMat.points;
      eau.visible = on > 0.01 && camera.position.y < 45 && Math.abs(camera.position.z) < 5200;
      eauMat.uniforms.uOn.value = on * (level === 0 ? 1.5 : 0.8); // sans vue miroir, elles portent tout le reflet
      eauMat.uniforms.uTemps.value = (eauMat.uniforms.uTemps.value + Math.min(dt, 0.1)) % 1000;
      lampMat.poles.update(camera.position);
      lampMat.poles.verre.emissiveIntensity = on * 1.6;
    }
    adapt(dt, on > 0.01);
    if (!reflection) return;
    const { scale, every } = LEVELS[level];
    const u = water.material.uniforms;
    const wanted = scale > 0 && on > 0.01 && reflection.riverInView(camera);
    if (wanted && (!hadRefl || frameNo % every === 0)) {
      camera.updateMatrixWorld();
      if (lampMat.points) lampMat.points.mat.uniforms.uPx.value *= scale;
      reflTriangles = reflection.render(camera, scale);
      if (lampMat.points) lampMat.points.mat.uniforms.uPx.value /= scale;
    }
    hadRefl = wanted;
    u.uReflOn.value = wanted ? on : 0;
    if (!wanted) reflTriangles = 0;
    frameNo++;
  }

  function afterRender(nightFactor) {
    const force = THREE.MathUtils.smoothstep(nightFactor, 0.70, 0.97);
    if (LEVELS[level].glow && force > 0.01) glow.render(force);
  }

  function setLampes(v) {
    lampes = v;
    if (lampMat.poles) lampMat.poles.group.visible = v > 0;
  }

  return { beforeRender, afterRender, setLampes, getStats: () => ({ level, reflTriangles }) };
}
