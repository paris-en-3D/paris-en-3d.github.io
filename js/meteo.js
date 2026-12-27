import * as THREE from 'three';
import { SEINE_POINTS, distanceToPolyline } from './paris-data.js';

/**
 * ============================================================================
 * MÉTÉO DE PARIS : beau temps, pluie, brume, neige
 * - Les matériaux de la ville lisent weatherUniforms (voir cityShader, js/nuit.js) :
 *   sol mouillé et flaques, neige sur tout ce qui regarde le ciel, brume sur la Seine.
 * - Une carte des abris (vue de dessus) garde au sec les intérieurs et le dessous des ponts.
 * - La pluie et la neige tombent dans une boîte qui suit la caméra (1 draw call).
 * ============================================================================
 */

export const WEATHERS = {
  clair: { pluie: 0, neige: 0, brume: 0, nuages: 0, voile: 1 },
  pluie: { pluie: 1, neige: 0, brume: 0, nuages: 0.88, voile: 2.6 },
  brume: { pluie: 0, neige: 0, brume: 1, nuages: 0.45, voile: 4.2 },
  neige: { pluie: 0, neige: 1, brume: 0, nuages: 0.8, voile: 3 },
};

const RIVER_STEP = 45;
const RIVER_W = 280;
const RIVER_H = 220;
const RIVER_X0 = -7000;
const RIVER_Z0 = -4400;
const COVER_SIZE = 700;
const COVER_PX = 1024;
const COVER_TOP = 420;
const COVER_MOVE = 110;
const WHITE = new THREE.Color(1, 1, 1);

export const weatherUniforms = {
  uMeteo: { value: new THREE.Vector3() }, // pluie, neige, brume (0 à 1)
  uCouv: { value: null },
  uCouvMat: { value: new THREE.Matrix4() },
  uCouvOn: { value: 0 },
  uFleuve: { value: null },
  uFleuveBox: { value: new THREE.Vector4(RIVER_X0, RIVER_Z0, 1 / (RIVER_W * RIVER_STEP), 1 / (RIVER_H * RIVER_STEP)) },
  uBrumeCol: { value: new THREE.Color() },
  uCielCol: { value: new THREE.Color() },
};

export const WEATHER_PARS = /* glsl */ `
  uniform vec3 uMeteo;
  uniform sampler2D uCouv;
  uniform mat4 uCouvMat;
  uniform float uCouvOn;
  uniform sampler2D uFleuve;
  uniform vec4 uFleuveBox;
  uniform vec3 uBrumeCol;
  uniform vec3 uCielCol;
  float mHash(vec2 p) {
    p = fract(p * vec2(0.1031, 0.1130));
    p += dot(p, p.yx + 33.33);
    return fract((p.x + p.y) * p.x * 43.0);
  }
  float mBruit(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mHash(i), mHash(i + vec2(1.0, 0.0)), f.x),
      mix(mHash(i + vec2(0.0, 1.0)), mHash(i + vec2(1.0)), f.x), f.y);
  }
  // 1 à ciel ouvert, 0 sous un toit ou un pont
  float aCielOuvert(vec3 p) {
    vec3 c = (uCouvMat * vec4(p, 1.0)).xyz;
    if (uCouvOn < 0.5 || min(c.x, c.y) < 0.004 || max(c.x, c.y) > 0.996) return 1.0;
    return step(c.z, textureLod(uCouv, c.xy, 0.0).r + 0.0022);
  }
  // Nappe de brume posée sur la Seine : épaisseur traversée entre l'œil et le point
  float brumeSeine(vec3 p) {
    vec3 oeil = cameraPosition;
    float y0 = max(oeil.y, 0.0);
    float y1 = max(p.y, 0.0);
    float a = exp(-y0 / 12.0);
    float b = exp(-y1 / 12.0);
    float dy = y0 - y1;
    float m = abs(dy) < 0.5 ? a : 12.0 * (b - a) / dy;
    float proche = texture2D(uFleuve, (p.xz - uFleuveBox.xy) * uFleuveBox.zw).r
      + texture2D(uFleuve, (mix(p.xz, oeil.xz, 0.4) - uFleuveBox.xy) * uFleuveBox.zw).r
      + texture2D(uFleuve, (mix(p.xz, oeil.xz, 0.8) - uFleuveBox.xy) * uFleuveBox.zw).r;
    return 1.0 - exp(-uMeteo.z * 0.0062 * length(oeil - p) * m * proche / 3.0);
  }
`;

// Avant l'éclairage : couleur, rugosité et reflet du ciel selon la météo
export const WEATHER_SURFACE = /* glsl */ `
  float neigeSol = 0.0;
  if (uMeteo.x + uMeteo.y > 0.01) {
    vec3 nMonde = inverseTransformDirection(normal, viewMatrix);
    float ouvert = aCielOuvert(vLampPos + vec3(0.0, 0.25, 0.0));
    float plat = smoothstep(0.55, 0.9, nMonde.y);
    float eau = uMeteo.x * ouvert;
    float flaque = eau * plat * smoothstep(0.54, 0.64, mBruit(vLampPos.xz * 0.21) * 0.6 + mBruit(vLampPos.xz * 0.047) * 0.4);
    diffuseColor.rgb *= 1.0 - eau * (0.10 + 0.34 * plat);
    roughnessFactor = mix(roughnessFactor, mix(0.42, 0.10, flaque), eau * plat);
    float rasant = pow(1.0 - clamp(normalize(cameraPosition - vLampPos).y, 0.0, 1.0), 4.0);
    totalEmissiveRadiance += uCielCol * (eau * plat * 0.16 + flaque * 0.62) * (0.08 + 0.92 * rasant);
    float manteau = uMeteo.y * ouvert * smoothstep(0.34, 0.58, nMonde.y + (mBruit(vLampPos.xz * 0.6) - 0.5) * 0.08);
    // Chaussées : la neige y est tassée et salie (le bitume est sombre et au niveau du sol)
    vec4 solRue = texture2D(uLampMap, (vLampPos.xz - uLampBox.xy) * uLampBox.zw);
    float bitume = step(0.5, solRue.a) * step(vLampPos.y - solRue.g * 140.0, 1.2) * smoothstep(0.10, 0.06, dot(diffuseColor.rgb, vec3(0.333)));
    manteau *= 1.0 - bitume * (0.35 + 0.35 * mBruit(vLampPos.xz * 0.35));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), manteau * 0.94);
    roughnessFactor = mix(roughnessFactor, 0.92, manteau);
    metalnessFactor *= 1.0 - manteau;
    neigeSol = manteau;
  }
`;

export const WEATHER_FOG = /* glsl */ `
  if (uMeteo.z > 0.01) gl_FragColor.rgb = mix(gl_FragColor.rgb, uBrumeCol, brumeSeine(vLampPos));
`;

function buildRiverMap() {
  const data = new Uint8Array(RIVER_W * RIVER_H);
  for (let j = 0; j < RIVER_H; j++) {
    for (let i = 0; i < RIVER_W; i++) {
      const d = distanceToPolyline(RIVER_X0 + (i + 0.5) * RIVER_STEP, RIVER_Z0 + (j + 0.5) * RIVER_STEP, SEINE_POINTS);
      data[j * RIVER_W + i] = 255 * (1 - THREE.MathUtils.smoothstep(d, 70, 300));
    }
  }
  const tex = new THREE.DataTexture(data, RIVER_W, RIVER_H, THREE.RedFormat);
  tex.unpackAlignment = 1;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createCoverMap(renderer, scene) {
  const target = new THREE.WebGLRenderTarget(COVER_PX, COVER_PX, { depthTexture: new THREE.DepthTexture(COVER_PX, COVER_PX) });
  const half = COVER_SIZE / 2;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, COVER_TOP + 20);
  cam.up.set(0, 0, -1);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  let skip = null;
  const last = new THREE.Vector3(Infinity, 0, 0);
  weatherUniforms.uCouv.value = target.depthTexture;

  function render(camera) {
    if (!skip) {
      // Ce qui n'abrite pas : verre, lumières, repères, eau
      skip = [];
      scene.traverse((o) => {
        if (!o.material) return;
        const m = [o.material].flat()[0];
        if (o.isPoints || o.isSprite || o.isLine || m.transparent || m.isShaderMaterial) skip.push(o);
      });
    }
    last.copy(camera.position);
    cam.position.set(Math.round(last.x / 10) * 10, COVER_TOP, Math.round(last.z / 10) * 10);
    cam.lookAt(cam.position.x, 0, cam.position.z);
    cam.updateMatrixWorld();
    const hidden = skip.filter((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    const pending = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.needsUpdate = false;
    scene.overrideMaterial = mat;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
    renderer.shadowMap.needsUpdate = pending;
    hidden.forEach((o) => { o.visible = true; });
    weatherUniforms.uCouvMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    weatherUniforms.uCouvOn.value = 1;
  }

  return {
    update(camera) {
      if (camera.position.y > COVER_TOP) {
        weatherUniforms.uCouvOn.value = 0;
        last.x = Infinity;
      } else if (Math.hypot(camera.position.x - last.x, camera.position.z - last.z) > COVER_MOVE) {
        render(camera);
      }
    },
    off() {
      weatherUniforms.uCouvOn.value = 0;
      last.x = Infinity;
    },
  };
}

const FALL_PARS = /* glsl */ `
  attribute vec3 aGraine;
  uniform float uTemps;
  uniform sampler2D uLampMap;
  uniform vec4 uLampBox;
  uniform float uLampOn;
  uniform vec3 uTeinte;
  varying vec4 vCol;
  ${WEATHER_PARS.replace(/brumeSeine[\s\S]*$/, 'inutile(vec3 p) { return 0.0; }')}
`;

const MAX_DROPS = 9000;
const DROPS = { eco: 3000, balanced: 6000, ultra: 9000 };

function buildRain(lampUniforms) {
  const seeds = new Float32Array(MAX_DROPS * 6);
  const ends = new Float32Array(MAX_DROPS * 2);
  for (let i = 0; i < MAX_DROPS; i++) {
    const s = [Math.random(), Math.random(), Math.random()];
    seeds.set([...s, ...s], i * 6);
    ends[i * 2 + 1] = 1;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute('aGraine', new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute('aBout', new THREE.BufferAttribute(ends, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...weatherUniforms, ...lampUniforms, uTemps: { value: 0 }, uTeinte: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `
      attribute float aBout;
      ${FALL_PARS}
      const vec3 BOITE = vec3(46.0, 32.0, 46.0);
      void main() {
        vec3 v = vec3(2.2, -17.0 - 5.0 * aGraine.x, 1.1);
        vec3 p = cameraPosition + (fract(aGraine + (v * uTemps - cameraPosition) / BOITE) - 0.5) * BOITE;
        float ciel = aCielOuvert(p);
        float d = length(p - cameraPosition);
        p += v * 0.036 * aBout;
        float lampe = texture2D(uLampMap, (p.xz - uLampBox.xy) * uLampBox.zw).r * uLampOn;
        vCol = vec4(uTeinte + vec3(0.9, 0.62, 0.36) * lampe * 0.7, uMeteo.x * ciel * (0.10 + 0.22 * aBout) * smoothstep(1.0, 4.0, d));
        gl_Position = ciel < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: 'varying vec4 vCol; void main() { gl_FragColor = vCol; }',
  });
  const mesh = new THREE.LineSegments(geo, mat);
  mesh.name = 'Pluie';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 20;
  return mesh;
}

function buildSnow(lampUniforms) {
  const seeds = new Float32Array(MAX_DROPS * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  geo.setAttribute('aGraine', new THREE.BufferAttribute(seeds, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...weatherUniforms, ...lampUniforms, uTemps: { value: 0 }, uTeinte: { value: new THREE.Color() }, uPx: { value: 600 } },
    vertexShader: /* glsl */ `
      uniform float uPx;
      ${FALL_PARS}
      const vec3 BOITE = vec3(40.0, 26.0, 40.0);
      void main() {
        float ph = aGraine.x * 40.0 + aGraine.z * 23.0;
        vec3 v = vec3(0.7, -1.3 - 0.7 * aGraine.y, 0.35);
        vec3 p = cameraPosition + (fract(aGraine + (v * uTemps - cameraPosition) / BOITE) - 0.5) * BOITE;
        p.x += sin(uTemps * 0.9 + ph) * 0.45;
        p.z += cos(uTemps * 0.7 + ph * 1.3) * 0.45;
        float ciel = aCielOuvert(p);
        float d = length(p - cameraPosition);
        float lampe = texture2D(uLampMap, (p.xz - uLampBox.xy) * uLampBox.zw).r * uLampOn;
        vCol = vec4(uTeinte + vec3(0.9, 0.66, 0.42) * lampe * 0.8, uMeteo.y * smoothstep(0.8, 3.0, d) * (1.0 - smoothstep(14.0, 20.0, d)) * 0.9);
        gl_Position = ciel < 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(uPx * (0.05 + 0.05 * aGraine.z) / max(d, 0.5), 1.5, 14.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec4 vCol;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vCol.rgb, vCol.a * smoothstep(1.0, 0.35, d));
      }
    `,
  });
  const mesh = new THREE.Points(geo, mat);
  mesh.name = 'Neige';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 20;
  return mesh;
}

export function createWeather({ renderer, scene, camera, lighting, perf, lampUniforms }) {
  weatherUniforms.uFleuve.value = buildRiverMap();
  const cover = createCoverMap(renderer, scene);
  const rain = buildRain(lampUniforms);
  const snow = buildSnow(lampUniforms);
  scene.add(rain, snow);
  const cur = { ...WEATHERS.clair };
  const state = { kind: 'clair' };
  const size = new THREE.Vector2();
  let settled = true;
  let time = 0;

  function apply() {
    weatherUniforms.uMeteo.value.set(cur.pluie, cur.neige, cur.brume);
    lighting.setClouds(cur.nuages);
  }

  function setWeather(kind, { immediate = false } = {}) {
    if (!WEATHERS[kind]) return;
    state.kind = kind;
    settled = false;
    if (immediate) {
      Object.assign(cur, WEATHERS[kind]);
      settled = true;
      apply();
    }
  }

  function update(dt) {
    const d = Math.min(dt, 0.1);
    if (!settled) {
      // Le ciel change en 3 s environ, la neige se pose et fond plus lentement
      const goal = WEATHERS[state.kind];
      let gap = 0;
      for (const k in goal) {
        const step = d * (k === 'neige' ? 0.16 : k === 'voile' ? 1.1 : 0.34);
        const diff = goal[k] - cur[k];
        cur[k] += THREE.MathUtils.clamp(diff, -step, step);
        gap += Math.abs(goal[k] - cur[k]);
      }
      settled = gap < 1e-4;
      apply();
    }
    scene.fog.density = perf.getFogDensity() * cur.voile;

    const falling = cur.pluie > 0.01 || cur.neige > 0.01;
    if (falling) cover.update(camera);
    else cover.off();

    // Couleurs calculées sur la brume du moment, donc justes à toute heure
    const fog = scene.fog.color;
    weatherUniforms.uCielCol.value.copy(fog).multiplyScalar(0.42);
    weatherUniforms.uBrumeCol.value.copy(fog).lerp(WHITE, 0.10 * (1 - lighting.state.nightFactor)).convertLinearToSRGB();
    rain.visible = cur.pluie > 0.01;
    snow.visible = cur.neige > 0.01;
    if (!falling) return;
    time += d;
    const count = DROPS[perf.getQuality()];
    const light = 0.30 + 0.62 * (1 - lighting.state.nightFactor);
    rain.geometry.setDrawRange(0, count * 2);
    rain.material.uniforms.uTemps.value = time;
    rain.material.uniforms.uTeinte.value.setRGB(0.92 * light, 0.96 * light, light, THREE.LinearSRGBColorSpace);
    snow.geometry.setDrawRange(0, count);
    snow.material.uniforms.uTemps.value = time;
    snow.material.uniforms.uTeinte.value.setRGB(light * 1.04, light * 1.06, light * 1.1, THREE.LinearSRGBColorSpace);
    renderer.getDrawingBufferSize(size);
    snow.material.uniforms.uPx.value = (size.y * camera.projectionMatrix.elements[5]) / 2;
  }

  return { state, levels: cur, setWeather, update };
}
