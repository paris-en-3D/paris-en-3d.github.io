import * as THREE from 'three';

/**
 * ============================================================================
 * MONUMENTS MODÉLISÉS DANS BLENDER (scripts/blender) : Notre-Dame et la Sainte-Chapelle
 * Chargée seulement quand on s'approche ; l'ancien extérieur reste affiché en attendant,
 * en mode Éco, et quand on est à l'intérieur de la cathédrale.
 * ============================================================================
 */

const DOSSIER = './data/notre-dame/';
const V = '?v=20261231a';

const PIERRE = /* glsl */ `
  vec3 an = abs(vNdNormal);
  vec2 bu = an.y > max(an.x, an.z) ? vNdPos.xz : an.x > an.z ? vNdPos.zy : vNdPos.xy;
`;

/** Pierre et plomb : texture posée d'après la position, ombres douces lues dans l'atlas. */
function habille(m, { carte, relief, metres, force, ombres, patine, leve = 0 }) {
  m.userData.surface = (shader) => {
    Object.assign(shader.uniforms, { uNdOmbres: { value: ombres }, uNdCarte: { value: carte }, uNdRelief: { value: relief } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNdPos;\nvarying vec3 vNdNormal;\nvarying vec2 vNdUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvNdPos = position;\nvNdNormal = normal;\nvNdUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNdPos;\nvarying vec3 vNdNormal;\nvarying vec2 vNdUv;\nuniform sampler2D uNdOmbres;\nuniform sampler2D uNdCarte;\nuniform sampler2D uNdRelief;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${PIERRE}
        float ndOmbre = pow(clamp(texture2D(uNdOmbres, vNdUv).r * 1.15, 0.0, 1.0), 0.48);
        ${leve ? `ndOmbre = mix(${leve.toFixed(2)}, 1.0, ndOmbre);` : ''}
        ${carte ? `diffuseColor.rgb *= texture2D(uNdCarte, bu / ${metres.toFixed(2)}).rgb;` : ''}
        ${patine ? `
        // Patine : la pierre fonce dans les creux et sous les corniches, et reste blonde là où la pluie la lave
        float ndTache = texture2D(uNdCarte, vec2(bu.x * 0.021, bu.y * 0.0065)).g;
        float ndSale = clamp((1.0 - ndOmbre) * 1.15 + (0.74 - ndTache) * 1.2, 0.0, 1.0);
        diffuseColor.rgb *= mix(vec3(1.58, 1.55, 1.48), vec3(1.0, 0.93, 0.84), ndSale * ${patine.toFixed(2)});` : ''}
        diffuseColor.rgb *= mix(0.55, 1.0, ndOmbre);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${relief ? `{
          vec3 nr = texture2D(uNdRelief, bu / ${metres.toFixed(2)}).xyz * 2.0 - 1.0;
          vec3 nl = normalize(vNdNormal);
          vec3 tu = an.y > max(an.x, an.z) ? vec3(1.0, 0.0, 0.0) : an.x > an.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec3 tv = an.y > max(an.x, an.z) ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
          float ndLoin = 1.0 - smoothstep(60.0, 260.0, length(vViewPosition));
          normal = normalize(normal + mat3(viewMatrix) * mat3(uNdModele) * (tu * nr.x + tv * nr.y) * ${force.toFixed(2)} * ndLoin);
        }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= ndOmbre;
        totalEmissiveRadiance *= mix(0.22, 1.15, ndOmbre); // garde le relief sous les projecteurs
        reflectedLight.directSpecular *= ndOmbre;
        reflectedLight.indirectSpecular *= ndOmbre;`);
    if (relief) {
      shader.uniforms.uNdModele = { value: m.userData.modele };
      shader.fragmentShader = shader.fragmentShader.replace('uniform sampler2D uNdOmbres;', 'uniform sampler2D uNdOmbres;\nuniform mat4 uNdModele;');
    }
  };
  m.customProgramCacheKey = () => `nd-${metres}-${force}-${Boolean(carte)}-${Boolean(relief)}-${patine || 0}-${leve}`;
  return m;
}

/**
 * dossier : géométrie et ombres du monument (les textures de pierre et de plomb sont communes).
 * croisees : fenêtres à petits carreaux (coordonnées fournies par le modèle, textures vitrail et fenetres-nuit du dossier).
 * salissure : force de la patine ; teintes : couleurs propres au monument.
 * charge, pres : distances (m) des versions lointaine et détaillée.
 * ecoPres : en mode Éco, distance sous laquelle on montre quand même la version détaillée (galeries ouvertes).
 * leve : éclaircit les creux (galeries où l'on passe) ; briques : murs de brique sous « cuivre ».
 * eco : montrer la version lointaine en mode Éco au lieu de l'ancien modèle.
 * poseVerre(x, y, z, nx, nz) -> [u, v] : place les vitraux dans leurs lancettes ; verreJour : couleur visible le jour ; verreNuit : éclat la nuit ; plomb : clarté des toits.
 */
/** Briques rosées, posées à joints clairs. */
function textureBriques() {
  const t = document.createElement('canvas');
  t.width = 512;
  t.height = 512;
  const c = t.getContext('2d');
  c.fillStyle = '#c9b8a2';
  c.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 24; j++) {
    for (let i = -1; i < 8; i++) {
      const v = (i * 73 + j * 151 + ((i + 2) * j * 29)) % 40;
      c.fillStyle = `rgb(${160 + v},${92 + v * 0.7},${74 + v * 0.6})`;
      c.fillRect(i * 64 + (j % 2) * 32 + 2, (j * 512) / 24 + 2, 60, 512 / 24 - 4);
    }
  }
  const x = new THREE.CanvasTexture(t);
  x.wrapS = THREE.RepeatWrapping;
  x.wrapT = THREE.RepeatWrapping;
  x.anisotropy = 8;
  x.colorSpace = THREE.SRGBColorSpace;
  return x;
}

/** Image décodée en arrière-plan : l'envoyer à la carte graphique ne fige plus l'affichage. */
async function lisImage(url, retourne) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: retourne ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    t.flipY = false; // déjà retournée
    t.needsUpdate = true;
    return t;
  } catch {
    return new THREE.TextureLoader().loadAsync(url);
  }
}

export function creeModeleBlender({ exterieur, root, eclaire, nom = 'NotreDameHD', dossier = DOSSIER, charge: D_CHARGE = 2600, pres: D_PRES = 330, eco: enEco = false, poseVerre = null, croisees = false, verreJour = 0x0b0d14, verreNuit = 0.8, verreBase = 0.012, plomb: clair = 1.7, salissure = 0.7, teintes = {}, briques = false, leve = 0, ecoPres = 0 }) {
  const anciens = exterieur.children.slice();
  const niveaux = { loin: null, pres: null };
  const etat = { loin: 0, pres: 0, montre: 'ancien' };
  const modele = root.matrixWorld;
  let textures = null;
  let commun = null;
  const mats = [];

  const image = (fichier, couleur, repete = true, base = DOSSIER) => lisImage(`${base}${fichier}.webp${V}`, repete).then((t) => {
    if (repete) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
    } else if (!t.image.close) t.flipY = false;
    if (couleur) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });

  async function charge(niveau) {
    etat[niveau] = 1;
    textures ??= Promise.all([image('pierre', true), image('pierre-n'), image('plomb', true), image('plomb-n'), image('vitrail', true, true, poseVerre || croisees ? dossier : DOSSIER), croisees ? image('fenetres-nuit', true, true, dossier) : null]);
    const [T, ombres, buf, { MeshoptDecoder }] = await Promise.all([
      textures,
      image(`ombres-${niveau}`, false, false, dossier),
      fetch(`${dossier}${niveau}.bin${V}`).then((r) => { if (!r.ok) throw new Error(`${niveau}.bin ${r.status}`); return r.arrayBuffer(); }),
      import('three/addons/libs/meshopt_decoder.module.js'),
    ]);
    await MeshoptDecoder.ready;
    const [pierre, pierreN, plomb, plombN, vitrail, nuit] = T;
    const taille = new DataView(buf).getUint32(0, true);
    const tete = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, taille)));
    const base = 4 + taille;
    const bloc = ([o, l]) => new Uint8Array(buf, base + o, l);

    const std = (p) => new THREE.MeshStandardMaterial(p);
    commun ??= {
      verre: std({ color: verreJour, map: poseVerre || croisees ? vitrail : null, roughness: 0.22, metalness: 0.35, emissive: 0xffffff, emissiveMap: nuit || vitrail, emissiveIntensity: 0.04 }),
      noir: std({ color: 0x070707, roughness: 1 }),
    };
    const M = {
      pierre: habille(std({ color: 0xffffff, roughness: 0.93, side: THREE.DoubleSide }), { carte: pierre, relief: pierreN, metres: 6, force: 0.55, ombres, patine: salissure, leve }),
      plomb: habille(std({ color: new THREE.Color(clair, clair, clair), roughness: 0.62, metalness: 0.15, side: THREE.DoubleSide }), { carte: plomb, relief: plombN, metres: 6, force: 0.5, ombres }),
      ardoise: habille(std({ color: 0x76828f, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }), { carte: pierre, relief: pierreN, metres: 2.6, force: 0.35, ombres }),
      bois: habille(std({ color: 0x4a2c17, roughness: 0.8, side: THREE.DoubleSide }), { metres: 1, force: 0, ombres }),
      fer: habille(std({ color: 0x1b1a19, roughness: 0.6, metalness: 0.5 }), { metres: 1, force: 0, ombres }),
      cuivre: habille(std({ color: 0x5f9480, roughness: 0.7, metalness: 0.2 }), { metres: 1, force: 0, ombres }),
      or: std({ color: 0xe0b24e, roughness: 0.3, metalness: 0.75, emissive: 0xffcc5c, emissiveIntensity: 0.1 }),
      ...commun,
    };
    if (briques) { // place des Vosges : murs de brique, rangés sous « cuivre »
      M.cuivre = habille(std({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide }), { carte: textureBriques(), relief: pierreN, metres: 1.6, force: 0.25, ombres, leve });
      M.cuivre.defines = { ...M.cuivre.defines, EN_LUMIERE: '0.45' };
      M.cuivre.emissive.setHex(0xa8583c);
      M.cuivre.emissiveIntensity = 0;
      M.cuivre.userData.briques = true;
    }
    if (croisees) habille(M.or, { metres: 1, force: 0, ombres }); // creux des trophées
    Object.entries(teintes).forEach(([k, t]) => M[k].color.setHex(t));
    // Mise en lumière nocturne de js/lumieres-seine.js
    M.pierre.defines = { ...M.pierre.defines, EN_LUMIERE: '0.62' };
    ['pierre', 'plomb', 'ardoise', 'bois', 'fer', 'cuivre'].forEach((k) => { M[k].userData.modele = modele; });
    M.pierre.emissive.setHex(0xffd28a);
    M.plomb.emissive.setHex(0x9e9a80);
    M.ardoise.emissive.setHex(0x6a6f7c);
    mats.push(M);

    const g = new THREE.Group();
    g.name = `${nom}_${niveau}`;
    for (const p of tete.pieces) {
      const v = new Uint8Array(p.nv * 16);
      MeshoptDecoder.decodeVertexBuffer(v, p.nv, 16, bloc(p.v));
      const idx = new Uint32Array(p.ni);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), p.ni, 4, bloc(p.i));
      const q = new Uint16Array(v.buffer);
      const pos = new Float32Array(p.nv * 3);
      const nor = new Int8Array(p.nv * 4);
      const uv = new Uint16Array(p.nv * 2);
      for (let i = 0; i < p.nv; i++) {
        for (let k = 0; k < 3; k++) {
          pos[i * 3 + k] = tete.origine[k] + q[i * 8 + k] * tete.echelle;
          nor[i * 4 + k] = (v[i * 16 + 8 + k] << 24) >> 24;
        }
        uv[i * 2] = q[i * 8 + 6];
        uv[i * 2 + 1] = q[i * 8 + 7];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      if (p.nom === 'verre' && !croisees) {
        // Vitraux : deux mètres par motif, projeté sur le plan de la baie
        const w = new Float32Array(p.nv * 2);
        for (let i = 0; i < p.nv; i++) {
          if (poseVerre) {
            const [a, b] = poseVerre(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nor[i * 4], nor[i * 4 + 2]);
            w[i * 2] = a;
            w[i * 2 + 1] = b;
            continue;
          }
          const large = Math.abs(nor[i * 4]) > Math.abs(nor[i * 4 + 2]) ? pos[i * 3 + 2] : pos[i * 3];
          w[i * 2] = large / 2.4;
          w[i * 2 + 1] = pos[i * 3 + 1] / 2.4;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(w, 2));
      } else geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true));
      geo.setIndex(new THREE.BufferAttribute(p.nv < 65536 ? Uint16Array.from(idx) : idx, 1));
      const mesh = new THREE.Mesh(geo, M[p.nom] || M.noir);
      mesh.name = p.nom;
      mesh.castShadow = p.nom !== 'verre' && p.nom !== 'fer';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      g.add(mesh);
      await new Promise((r) => { setTimeout(r, 0); }); // ne bloque pas l'image
    }
    g.visible = false;
    exterieur.add(g);
    eclaire?.(g);
    g.updateMatrixWorld(true);
    let scene = exterieur;
    while (scene.parent) scene = scene.parent;
    await scene.userData.fluidite?.prepare(g); // montré une fois prêt, sans figer l'image
    niveaux[niveau] = g;
    etat[niveau] = 2;
  }
  const demande = (n) => charge(n).catch((e) => { etat[n] = 3; console.warn(`${nom} :`, e); });

  function montre(n) {
    if (n === etat.montre) return false;
    etat.montre = n;
    anciens.forEach((o) => { o.visible = n === 'ancien'; });
    Object.entries(niveaux).forEach(([k, g]) => { if (g) g.visible = k === n; });
    return true;
  }

  return {
    etat,
    /** Choisit la version à afficher. Renvoie vrai quand elle change (ombres portées à refaire). */
    regle(dist, dedans, eco) {
      if (dedans || (eco && !enEco)) return montre('ancien');
      if (dist < D_CHARGE && !etat.loin) demande('loin');
      const seuil = eco ? ecoPres : D_PRES;
      if (dist < seuil * 1.6 && !etat.pres) demande('pres');
      const pres = seuil > 0 && dist < seuil + (etat.montre === 'pres' ? (eco ? 12 : 30) : 0);
      if (pres && niveaux.pres) return montre('pres');
      if (niveaux.loin) return montre('loin');
      return montre('ancien');
    },
    update(glow) {
      for (const M of mats) {
        M.pierre.emissiveIntensity = glow * 0.08;
        M.plomb.emissiveIntensity = glow * 0.05;
        if (M.cuivre.userData.briques) M.cuivre.emissiveIntensity = glow * 0.06;
        M.ardoise.emissiveIntensity = glow * 0.04;
        M.or.emissiveIntensity = 0.1 + glow * 0.5;
      }
      if (commun) commun.verre.emissiveIntensity = verreBase + glow * verreNuit;
    },
  };
}

export const creeNotreDameHD = creeModeleBlender;
