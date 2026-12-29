import * as THREE from 'three';

/**
 * ============================================================================
 * LUMIÈRES DE LA SEINE LA NUIT
 * - projecteurs du bateau : ils balaient quais, façades et voûtes au passage ;
 * - mise en lumière des grands monuments du fleuve (éclairage rasant, en relief) ;
 * - lune et sa traînée sur l'eau.
 * Tout est calculé dans les matériaux existants (js/nuit.js, eau de paris-world.js) :
 * aucune lampe supplémentaire, aucun objet de plus à dessiner.
 * ============================================================================
 */

export const DIR_LUNE = new THREE.Vector3(-0.84, 0.36, -0.34).normalize();

export const seineUniforms = {
  uBateau: { value: new THREE.Vector4(0, 0, 0, 0) }, // position, puissance
  uBateauCap: { value: new THREE.Vector2(0, 1) },
  uMonuments: { value: 0 },
  uLune: { value: new THREE.Vector4(DIR_LUNE.x, DIR_LUNE.y, DIR_LUNE.z, 0) },
};

export const SEINE_PARS = /* glsl */ `
  uniform vec4 uBateau;
  uniform vec2 uBateauCap;
  uniform float uMonuments;
`;

export const SEINE_EMISSION = /* glsl */ `
  float dejaClair = uBateau.w + uMonuments > 0.01 ? texture2D(uLampMap, (vLampPos.xz - uLampBox.xy) * uLampBox.zw).r * exp(-max(vLampPos.y - 3.0, 0.0) * 0.13) : 0.0;
  dejaClair = 1.0 - 0.78 * clamp(dejaClair, 0.0, 1.0); // jamais deux éclairages pleins au même endroit
  #ifdef EN_LUMIERE
  if (uMonuments > 0.01) {
    vec3 nm = inverseTransformDirection(normal, viewMatrix);
    float relief = 0.34 + 0.34 * abs(nm.x) + 0.24 * abs(nm.z) + 0.30 * max(0.0, -nm.y);
    float rasante = 0.30 + 0.70 * exp(-max(vLampPos.y - 2.0, 0.0) / 24.0);
    totalEmissiveRadiance = mix(totalEmissiveRadiance, totalEmissiveRadiance * 0.25
      + diffuseColor.rgb * vec3(1.0, 0.76, 0.46) * float(EN_LUMIERE) * relief * rasante * dejaClair, uMonuments);
  }
  #endif
  if (uBateau.w > 0.01) {
    vec3 db = vLampPos - uBateau.xyz;
    float rb = length(db);
    if (rb < 170.0) {
      vec3 ub = db / max(rb, 0.01);
      vec3 nb = inverseTransformDirection(normal, viewMatrix);
      vec2 travers = vec2(uBateauCap.y, -uBateauCap.x);
      float cote = abs(dot(ub.xz, travers));
      float avant = dot(ub.xz, uBateauCap);
      // Deux rampes latérales de projecteurs, dirigées un peu vers l'avant
      float faisceau = smoothstep(0.30, 0.80, cote + avant * 0.18) * (0.80 + 0.20 * cos(avant * 26.0));
      faisceau *= 1.0 - smoothstep(0.25, 0.62, ub.y);
      float proche = 1.0 - smoothstep(6.0, 26.0, rb);
      float face = clamp(dot(nb, -ub) * 0.75 + 0.25, 0.0, 1.0);
      float porte = 1.0 / (1.0 + rb * rb / 2600.0) * (1.0 - smoothstep(110.0, 170.0, rb)) * (0.35 + 0.65 * smoothstep(8.0, 50.0, rb));
      totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.84, 0.60) * faisceau * porte * 0.30
        + vec3(1.0, 0.70, 0.38) * proche * 0.20) * face * uBateau.w * dejaClair;
    }
  }
`;

const EN_LUMIERE = [
  ['NotreDame_Exterior', 0.62],
  ['SeineLandmark_Conciergerie', 0.13],
  ['SeineLandmark_InstitutDeFrance', 0.32],
  ['SeineLandmark_PalaisBourbon', 0.34],
  ['SeineLandmarksGroup', 0.30],
  ['LouvreExterior', 0.36],
  ['OrsayExterior', 0.40],
  ['GrandPalaisExterior', 0.40],
];

/** À appeler avant le premier rendu : désigne les pierres claires des monuments du fleuve */
export function mettreEnLumiere(scene) {
  const hsl = {};
  EN_LUMIERE.forEach(([nom, force]) => {
    scene.getObjectByName(nom)?.traverse((o) => {
      if (!o.isMesh) return;
      [o.material].flat().forEach((m) => {
        if (!m.isMeshStandardMaterial || m.transparent || m.metalness > 0.2 || m.emissiveMap) return;
        m.color.getHSL(hsl);
        if (hsl.l < 0.42 || hsl.s > 0.6) return;
        m.defines = { ...m.defines, EN_LUMIERE: force.toFixed(2) };
        m.needsUpdate = true;
      });
    });
  });
}

/** Chaque image : `bateau` = position du bateau de croisière, ou null */
export function reglerLumieres(nf, bateau, cap, eclat = 1) {
  const nuit = THREE.MathUtils.smoothstep(nf, 0.62, 0.96) * eclat;
  seineUniforms.uMonuments.value = nuit;
  seineUniforms.uLune.value.w = THREE.MathUtils.smoothstep(nf, 0.86, 1.0);
  if (bateau && eclat === 1) {
    seineUniforms.uBateau.value.set(bateau.x, bateau.y + 3.2, bateau.z, nuit);
    seineUniforms.uBateauCap.value.set(Math.sin(cap), Math.cos(cap));
  } else {
    seineUniforms.uBateau.value.w = 0;
  }
}
