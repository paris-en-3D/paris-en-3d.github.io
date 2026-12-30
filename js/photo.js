import * as THREE from 'three';
import { isEn, t, onLangChange } from './i18n.js';

/**
 * ============================================================================
 * MODE PHOTO : cadrage (focale, inclinaison, format, règle des tiers),
 * mise au point d'un clic, flou d'arrière-plan et enregistrement en JPEG.
 * L'image enregistrée est recalculée en haute définition, elle n'est pas une
 * copie de l'écran.
 * ============================================================================
 */

// Plus grand côté de l'image enregistrée et finesse du flou, selon le mode de qualité
const SORTIE = {
  eco: { cote: 1920, live: 20, final: 56, samples: 2 },
  balanced: { cote: 2880, live: 32, final: 72, samples: 4 },
  ultra: { cote: 3840, live: 48, final: 80, samples: 4 },
};
const FORMATS = { ecran: 0, '16:9': 16 / 9, '3:2': 3 / 2, '1:1': 1, '4:5': 4 / 5, '9:16': 9 / 16 };
const FILTRES = ['naturel', 'dore', 'froid', 'nb'];
const FOV = (focale) => THREE.MathUtils.radToDeg(2 * Math.atan(12 / focale)); // capteur 24 x 36
const FOCALE = (fov) => 12 / Math.tan(THREE.MathUtils.degToRad(fov / 2));

const VERTEX = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Cible de rendu qui garde les couleurs exactes de l'écran : three réutilise alors les mêmes programmes. */
function cibleEcran(w, h, samples) {
  const cible = new THREE.WebGLRenderTarget(w, h, { samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  cible.texture.colorSpace = THREE.SRGBColorSpace;
  cible.texture.internalFormat = 'RGBA8';
  cible.texture.generateMipmaps = false;
  cible.isXRRenderTarget = true;
  return cible;
}

/** Point de la ville visible sous un pixel de l'écran (null pour le ciel). */
export function createScenePicker({ renderer, scene, camera }) {
  const cible = cibleEcran(1, 1, 0);
  const lecture = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: cible.depthTexture } },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D tDepth;
      void main() { gl_FragColor = packDepthToRGBA(texture2D(tDepth, vec2(0.5)).x); }`,
    depthTest: false,
    depthWrite: false,
  }));
  quad.frustumCulled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const px = new Uint8Array(4);
  const facteurs = [255 / 256, 255 / 256 / 256, 255 / 256 / 65536, 1 / 16777216];

  return function pick(x, y) {
    const vue = camera.view?.enabled ? { ...camera.view } : null;
    const autoOmbres = renderer.shadowMap.autoUpdate;
    const besoinOmbres = renderer.shadowMap.needsUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = false;
    camera.setViewOffset(innerWidth, innerHeight, Math.floor(x), Math.floor(y), 1, 1);
    camera.updateMatrixWorld();
    renderer.setRenderTarget(cible);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(lecture);
    renderer.render(quad, ortho);
    renderer.readRenderTargetPixels(lecture, 0, 0, 1, 1, px);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoOmbres;
    renderer.shadowMap.needsUpdate = besoinOmbres;
    camera.clearViewOffset();
    if (vue) camera.setViewOffset(vue.fullWidth, vue.fullHeight, vue.offsetX, vue.offsetY, vue.width, vue.height);
    const d = px.reduce((s, v, i) => s + (v / 255) * facteurs[i], 0);
    if (d <= 0 || d > 0.99999) return null;
    const p = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, d * 2 - 1).unproject(camera);
    // Le dôme du ciel est très loin : ce n'est pas un lieu
    return p.distanceTo(camera.position) > 9000 ? null : p;
  };
}

export function createPhotoMode({ renderer, scene, camera, controller, lighting, meteo, nuit, perf, pick, onSyncSunUI, onStart, onEnd }) {
  const $ = (id) => document.getElementById(id);
  const calque = $('photo-mode');
  const cadre = $('photo-cadre');
  const repere = $('photo-point');
  const statut = $('photo-statut');
  const champs = { focale: $('photo-focale'), flou: $('photo-flou'), roulis: $('photo-roulis'), heure: $('photo-heure') };
  const formats = [...calque.querySelectorAll('[data-format]')];
  const filtres = [...calque.querySelectorAll('[data-filtre]')];
  const btnGrille = $('photo-grille');
  const btnOuvrir = $('btn-photo');

  const state = { active: false, focale: 24, flou: 0, roulis: 0, format: 'ecran', filtre: 'naturel', grille: true };
  const nette = new THREE.Vector3(); // point de netteté choisi
  let choisi = false;
  let distance = 60;
  let attente = 0;
  let declenche = false;
  let fovAvant = 55;
  let cible = null;
  let enfonce = null;
  let effaceStatut = 0;
  const rect = { x: 0, y: 0, w: 1, h: 1 };
  const taille = new THREE.Vector2();
  const quat = new THREE.Quaternion();
  const v = new THREE.Vector3();

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: null },
      tDepth: { value: null },
      uTaille: { value: new THREE.Vector2() },
      uPlans: { value: new THREE.Vector2() },
      uNet: { value: 60 },
      uFlou: { value: 0 },
      uFiltre: { value: 0 },
    },
    defines: { PAS: 36 },
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D tColor;
      uniform sampler2D tDepth;
      uniform vec2 uTaille;
      uniform vec2 uPlans;
      uniform float uNet;
      uniform float uFlou;
      uniform int uFiltre;
      varying vec2 vUv;

      float loin(vec2 uv) { return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uPlans.x, uPlans.y); }
      // Rayon du flou en pixels : nul au point de netteté, plafonné devant comme derrière
      float cercle(float z) { return uFlou * clamp(abs(z - uNet) / z, 0.0, 1.4); }
      float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        if (uFlou > 0.3) {
          float z0 = loin(vUv);
          float r0 = cercle(z0);
          vec3 somme = c * c;
          float poids = 1.0;
          float tour = grain(gl_FragCoord.xy) * 6.2831853;
          float rMax = uFlou * 1.4;
          for (int i = 0; i < PAS; i++) {
            float f = (float(i) + 0.5) / float(PAS);
            float r = sqrt(f) * rMax;
            float a = float(i) * 2.3999632 + tour;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * r / uTaille;
            float z = loin(uv);
            float ri = cercle(z);
            // Un objet net ne déborde pas sur le fond flou, et le fond ne bave pas sur lui
            if (z > z0) ri = min(ri, r0);
            float w = smoothstep(r - 1.0, r + 0.5, ri);
            vec3 s = texture2D(tColor, uv).rgb;
            s *= s;
            w *= 1.0 + 5.0 * pow(max(s.r, max(s.g, s.b)), 6.0); // les lumières forment des pastilles
            somme += s * w;
            poids += w;
          }
          c = sqrt(somme / poids);
        }
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        if (uFiltre == 1) {
          c = mix(vec3(l), c, 1.08) * mix(vec3(1.02, 0.93, 0.86), vec3(1.10, 1.02, 0.86), l) + vec3(0.02, 0.008, 0.0);
        } else if (uFiltre == 2) {
          c = mix(vec3(l), c, 0.82) * mix(vec3(0.86, 0.96, 1.12), vec3(0.98, 1.01, 1.05), l);
        } else if (uFiltre == 3) {
          c = vec3(mix(l, smoothstep(0.02, 0.98, l), 0.75));
        }
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // --- Cadre -----------------------------------------------------------------------------------
  function placeCadre() {
    const ratio = FORMATS[state.format];
    const W = innerWidth;
    const H = innerHeight;
    if (!ratio) {
      Object.assign(rect, { x: 0, y: 0, w: W, h: H });
    } else {
      const bas = $('photo-panneau').getBoundingClientRect().top - 14;
      const haut = 14;
      const w = Math.min(W - 28, (bas - haut) * ratio);
      const h = w / ratio;
      Object.assign(rect, { x: Math.round((W - w) / 2), y: Math.round(haut + (bas - haut - h) / 2), w: Math.round(w), h: Math.round(h) });
    }
    Object.assign(cadre.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` });
  }

  function sync() {
    champs.focale.value = state.focale;
    champs.flou.value = state.flou;
    champs.roulis.value = state.roulis;
    champs.heure.value = lighting.state.hour;
    $('photo-focale-val').textContent = `${Math.round(state.focale)} mm`;
    $('photo-flou-val').textContent = state.flou ? `${Math.round(state.flou * 100)} %` : t('photoNone');
    $('photo-roulis-val').textContent = `${state.roulis > 0 ? '+' : ''}${state.roulis}°`;
    const h = Math.floor(lighting.state.hour);
    const m = String(Math.floor((lighting.state.hour - h) * 60)).padStart(2, '0');
    $('photo-heure-val').textContent = isEn() ? `${h}:${m}` : `${h} h ${m}`;
    const choix = (liste, cle, valeur) => liste.forEach((b) => {
      b.classList.toggle('active', b.dataset[cle] === valeur);
      b.setAttribute('aria-pressed', String(b.dataset[cle] === valeur));
    });
    choix(formats, 'format', state.format);
    choix(filtres, 'filtre', state.filtre);
    btnGrille.classList.toggle('active', state.grille);
    btnGrille.setAttribute('aria-pressed', String(state.grille));
    cadre.classList.toggle('grille', state.grille);
    btnOuvrir.title = t('photoButton');
  }

  function message(texte) {
    statut.textContent = texte;
    clearTimeout(effaceStatut);
    effaceStatut = setTimeout(() => { statut.textContent = ''; }, 6000);
  }

  // --- Ouverture et fermeture --------------------------------------------------------------------
  function start() {
    if (state.active) return;
    onStart?.();
    state.active = true;
    fovAvant = camera.fov;
    Object.assign(state, { focale: Math.round(FOCALE(fovAvant)), roulis: 0 });
    choisi = false;
    attente = 0;
    calque.hidden = false;
    document.body.classList.add('photo-actif');
    sync();
    placeCadre();
    message(t('photoHint'));
    $('photo-declencheur').focus({ preventScroll: true });
  }

  function stop() {
    if (!state.active) return;
    state.active = false;
    declenche = false;
    calque.hidden = true;
    document.body.classList.remove('photo-actif');
    camera.fov = fovAvant;
    camera.updateProjectionMatrix();
    cible?.depthTexture.dispose();
    cible?.dispose();
    cible = null;
    onEnd?.();
    btnOuvrir.focus({ preventScroll: true });
  }

  // --- Mise au point -----------------------------------------------------------------------------
  function viser(x, y) {
    const p = pick(x, y);
    if (p) nette.copy(p);
    else nette.copy(camera.position).addScaledVector(camera.getWorldDirection(v), 4000);
    choisi = true;
    repere.style.left = `${x}px`;
    repere.style.top = `${y}px`;
    repere.classList.remove('visible');
    void repere.offsetWidth; // relance l'animation
    repere.classList.add('visible');
    if (!state.flou) message(t('photoFocusHint'));
  }

  function suivreNettete(dt) {
    attente -= dt;
    if (!choisi && attente <= 0 && state.flou > 0) {
      attente = 0.35;
      const p = pick(rect.x + rect.w / 2, rect.y + rect.h / 2);
      if (p) nette.copy(p);
      else nette.copy(camera.position).addScaledVector(camera.getWorldDirection(v), 4000);
    }
    const but = Math.max(1, v.copy(nette).sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())));
    distance = choisi && but <= 1 ? distance : THREE.MathUtils.lerp(distance, but, Math.min(1, dt * 7));
  }

  // --- Rendu -------------------------------------------------------------------------------------
  /** Incline l'appareil avant les mises à jour de la scène ; afterFrame() le redresse. */
  function beforeFrame(dt) {
    if (!state.active) return;
    quat.copy(camera.quaternion);
    camera.rotateZ(THREE.MathUtils.degToRad(state.roulis));
    const fov = FOV(state.focale);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    suivreNettete(dt);
  }

  function dessine(pas, samples) {
    if (!state.flou && state.filtre === 'naturel') {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(taille);
    if (!cible || cible.width !== taille.x || cible.height !== taille.y || cible.samples !== samples) {
      cible?.depthTexture.dispose();
      cible?.dispose();
      cible = cibleEcran(taille.x, taille.y, samples);
    }
    renderer.setRenderTarget(cible);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    const u = mat.uniforms;
    u.tColor.value = cible.texture;
    u.tDepth.value = cible.depthTexture;
    u.uTaille.value.copy(taille);
    u.uPlans.value.set(camera.near, camera.far);
    u.uNet.value = distance;
    // Le rayon suit la hauteur de l'image et non celle de la fenêtre : même flou à l'écran et sur la photo
    const hauteur = camera.view?.enabled ? taille.y : (taille.y * rect.h) / innerHeight;
    u.uFlou.value = state.flou * 0.024 * hauteur;
    u.uFiltre.value = FILTRES.indexOf(state.filtre);
    if (mat.defines.PAS !== pas) {
      mat.defines.PAS = pas;
      mat.needsUpdate = true;
    }
    renderer.render(quad, ortho);
  }

  function capture(nf, dire = message) {
    const reglage = SORTIE[perf.getQuality()] || SORTIE.balanced;
    const max = Math.min(reglage.cote, renderer.capabilities.maxTextureSize);
    const k = max / Math.max(rect.w, rect.h);
    const w = Math.round(rect.w * k);
    const h = Math.round(rect.h * k);
    const dpr = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.setViewOffset(innerWidth, innerHeight, rect.x, rect.y, rect.w, rect.h);
    meteo.update(0);
    nuit.beforeRender(0, nf);
    dessine(reglage.final, reglage.samples);
    nuit.afterRender(nf);
    const perdu = renderer.getContext().isContextLost();
    renderer.domElement.toBlob((blob) => {
      if (!blob || perdu) {
        dire(t('photoError'));
        return;
      }
      const d = new Date();
      const n = (x) => String(x).padStart(2, '0');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `paris-3d-${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}-${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
      state.derniere = { nom: a.download, largeur: w, hauteur: h, octets: blob.size };
      dire(t('photoSaved', { w, h }));
    }, 'image/jpeg', 0.94);
    camera.clearViewOffset();
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight, false);
    nuit.beforeRender(0, nf);
    calque.classList.remove('eclair');
    void calque.offsetWidth;
    calque.classList.add('eclair');
  }

  /** Photo de l'écran entier depuis un autre mode (drone), sans flou ni filtre. */
  let rapide = null;
  function instantane(dire) {
    if (!state.active) rapide = dire;
  }
  function captureRapide(nf) {
    const dire = rapide;
    rapide = null;
    const garde = { flou: state.flou, filtre: state.filtre };
    const cadrage = { ...rect };
    Object.assign(state, { flou: 0, filtre: 'naturel' });
    Object.assign(rect, { x: 0, y: 0, w: innerWidth, h: innerHeight });
    capture(nf, dire);
    Object.assign(state, garde);
    Object.assign(rect, cadrage);
  }

  /** Remplace le rendu habituel ; renvoie false quand le mode photo est fermé. */
  function render(nf) {
    if (rapide) captureRapide(nf);
    if (!state.active) return false;
    if (declenche) {
      declenche = false;
      capture(nf);
    }
    const reglage = SORTIE[perf.getQuality()] || SORTIE.balanced;
    dessine(reglage.live, Math.min(reglage.samples, 4));
    return true;
  }

  function afterFrame() {
    if (!state.active) return;
    camera.quaternion.copy(quat);
  }

  // --- Commandes ---------------------------------------------------------------------------------
  champs.focale.addEventListener('input', () => { state.focale = Number(champs.focale.value); sync(); });
  champs.flou.addEventListener('input', () => { state.flou = Number(champs.flou.value); sync(); });
  champs.roulis.addEventListener('input', () => { state.roulis = Number(champs.roulis.value); sync(); });
  champs.heure.addEventListener('input', () => {
    lighting.state.isPlaying = false;
    lighting.setTimeOfDay(Number(champs.heure.value));
    onSyncSunUI?.();
    sync();
  });
  formats.forEach((b) => b.addEventListener('click', () => { state.format = b.dataset.format; sync(); placeCadre(); }));
  filtres.forEach((b) => b.addEventListener('click', () => { state.filtre = b.dataset.filtre; sync(); }));
  btnGrille.addEventListener('click', () => { state.grille = !state.grille; sync(); });
  $('photo-declencheur').addEventListener('click', () => { declenche = true; });
  $('photo-fermer').addEventListener('click', stop);
  btnOuvrir.addEventListener('click', start);
  // Clic sans glisser : mise au point à cet endroit
  renderer.domElement.addEventListener('pointerdown', (e) => {
    enfonce = state.active && e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (state.active && enfonce && Math.hypot(e.clientX - enfonce[0], e.clientY - enfonce[1]) < 6) viser(e.clientX, e.clientY);
    enfonce = null;
  });
  window.addEventListener('keydown', (e) => {
    if (!state.active || e.key !== 'Escape' || controller.pointerLock.isLocked) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    stop();
  }, true);
  window.addEventListener('resize', () => { if (state.active) placeCadre(); });
  onLangChange(sync);
  sync();

  return { instantane, state, start, stop, beforeFrame, render, afterFrame, viser, shoot: () => { declenche = true; } };
}
