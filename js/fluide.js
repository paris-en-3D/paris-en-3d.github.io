import * as THREE from 'three';

/**
 * ============================================================================
 * DÉPLACEMENTS SANS À-COUP
 * 1. Lampes : quand le nombre de lampes allumées change, la carte graphique doit
 *    refabriquer les programmes de TOUS les matériaux visibles, et l'image se fige.
 *    Ici les lampes des monuments restent hors champ ; une réserve de taille fixe
 *    prend leur place. Il n'existe plus que quatre tailles (PALIERS), et on ne
 *    change de taille que lorsque ses programmes sont prêts.
 * 2. Programmes et textures : préparés un peu à chaque image, ceux de la
 *    destination d'abord, au lieu de tout faire d'un coup à l'arrivée.
 * L'image produite est la même : mêmes lampes, mêmes textures, mêmes matériaux.
 * ============================================================================
 */

const PALIERS = [0, 3, 5, 11];
const HORS_CHAMP = 31; // calque qu'aucune caméra ne regarde
const BUDGET = 3; // ms de préparation par image
const POINTS = 6e5; // points de texture envoyés par image
const EN_COURS = 6; // programmes fabriqués en même temps par le pilote
const ATTENTE_MAX = 20000; // ms : au-delà, on affiche sans attendre

export function createFluidite({ renderer, scene, camera }) {
  // Lire le journal de chaque programme bloque l'image : inutile hors mise au point
  renderer.debug.checkShaderErrors = false;
  const parallele = Boolean(renderer.getContext().getExtension('KHR_parallel_shader_compile'));

  // --- LAMPES ---
  const lampes = [];
  const autres = []; // soleil, ciel, ambiance
  scene.traverse((o) => { if (o.isPointLight) lampes.push(o); else if (o.isLight) autres.push(o); });
  lampes.forEach((l) => l.layers.set(HORS_CHAMP));
  const reserve = Array.from({ length: PALIERS[PALIERS.length - 1] }, (_, i) => {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.4);
    l.name = `Reserve_${i}`;
    scene.add(l);
    return l;
  });
  const allumees = [];
  const visible = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  const palierPour = (n) => PALIERS.find((p) => p >= n) ?? PALIERS[PALIERS.length - 1];
  let palier = null;
  let voulu = 0;
  let depuis = 0;
  const taille = (n) => reserve.forEach((l, i) => { l.visible = i < n; });

  function reglerLampes() {
    allumees.length = 0;
    for (const l of lampes) if (l.intensity > 0 && visible(l)) allumees.push(l);
    const but = palierPour(allumees.length);
    if (palier === null) palier = but;
    if (but !== voulu) { voulu = but; depuis = performance.now(); }
    if (but !== palier && (pret(but) || performance.now() - depuis > ATTENTE_MAX)) palier = but;
    if (allumees.length > palier) {
      // En attendant ses programmes : les lampes qui comptent le plus pour l'œil
      const poids = (l) => l.intensity / Math.max(100, l.getWorldPosition(P).distanceToSquared(camera.position));
      allumees.sort((a, b) => poids(b) - poids(a));
    }
    taille(palier);
    for (let i = 0; i < palier; i++) {
      const r = reserve[i];
      const l = allumees[i];
      if (!l) { r.intensity = 0; continue; }
      l.updateWorldMatrix(true, false);
      r.position.setFromMatrixPosition(l.matrixWorld);
      r.color.copy(l.color);
      r.intensity = l.intensity;
      r.distance = l.distance;
      r.decay = l.decay;
    }
  }
  const P = new THREE.Vector3();

  // --- PROGRAMMES ---
  const vus = new WeakSet(); // objets déjà recensés
  const fiches = new Map(); // matériau + usage -> { objets d'exemple, position }
  const faits = new Map(PALIERS.map((p) => [p, new Set()]));
  const textures = [];
  const texVues = new WeakSet();
  let neufs = []; // programmes en fabrication
  let dest = null;
  let ordre = [];
  let trie = false;
  let repos = 0;
  let tour = false;

  const cle = (o, m) => `${m.uuid}|${o.isInstancedMesh ? 1 : 0}${o.instanceColor ? 1 : 0}${o.geometry?.attributes.color ? 1 : 0}${o.isMesh ? 0 : 1}`;

  function recense(racine) {
    const ajoutees = [];
    racine.traverse((o) => {
      if (!o.material || vus.has(o)) return;
      vus.add(o);
      for (const m of [o.material].flat()) {
        const k = cle(o, m);
        let f = fiches.get(k);
        if (!f) {
          f = { k, o, m, centre: null };
          fiches.set(k, f);
          trie = false;
        }
        ajoutees.push(f);
        const s = o.castShadow && o.isMesh && ombre(o, m);
        if (s) ajoutees.push(s);
      }
    });
    return ajoutees;
  }

  // Les ombres portées ont leurs propres programmes, qui dépendent aussi du nombre de lampes
  const cible = new THREE.WebGLRenderTarget(1, 1);
  const FACE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
  function ombre(o, m) {
    if (o.customDepthMaterial) return null;
    const face = m.shadowSide ?? FACE[m.side];
    const perce = m.alphaTest > 0;
    const k = `ombre|${face}|${perce ? m.uuid : ''}|${m.map ? 1 : 0}${m.alphaMap ? 1 : 0}|${o.isInstancedMesh ? 1 : 0}${o.instanceColor ? 1 : 0}`;
    let f = fiches.get(k);
    if (!f) {
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: face, map: m.map || null, alphaMap: m.alphaMap || null, alphaTest: m.alphaTest || 0 });
      f = { k, o, m: d, centre: null, cible };
      fiches.set(k, f);
      trie = false;
    }
    return f;
  }

  function centre(f) {
    if (f.centre) return f.centre;
    f.centre = new THREE.Vector3();
    const s = f.o.boundingSphere || (!f.o.isInstancedMesh && f.o.geometry?.boundingSphere);
    if (s) f.centre.copy(s.center);
    else if (f.o.isInstancedMesh) f.centre.fromArray(f.o.instanceMatrix.array, 12);
    else if (f.o.geometry?.attributes.position) f.centre.fromBufferAttribute(f.o.geometry.attributes.position, 0);
    return f.centre.applyMatrix4(f.o.matrixWorld);
  }

  function trier() {
    const c = dest || camera.position;
    ordre = [...fiches.values()];
    for (const f of ordre) {
      f.dist = Math.hypot(centre(f).x - c.x, centre(f).z - c.z);
      f.vu = visible(f.o);
      f.d = f.dist + (f.vu ? 0 : 1e5);
    }
    ordre.sort((a, b) => a.d - b.d);
    trie = true;
    repos = 0;
  }

  const pret = (p) => {
    if (neufs.some((g) => g.palier === p)) return false;
    const s = faits.get(p);
    for (const k of fiches.keys()) if (!s.has(k)) return false;
    return true;
  };

  const decor = {
    isScene: true,
    lampes: 0,
    traverseVisible(cb) {
      autres.forEach((l) => { if (visible(l)) cb(l); });
      for (let i = 0; i < this.lampes; i++) cb(reserve[i]);
    },
  };

  /** Fabrique les programmes d'un matériau pour une taille de réserve, sans rien dessiner. */
  function fabrique(f, p) {
    faits.get(p).add(f.k);
    const avant = renderer.info.programs.length;
    const faux = { traverse: (cb) => cb({ isMesh: true, __proto__: f.o, material: f.m }), traverseVisible() {} };
    // Une scène de remplacement qui ne montre que les lampes : l'état de la vraie n'est pas touché
    decor.fog = f.cible ? null : scene.fog;
    decor.environment = scene.environment;
    decor.lampes = p;
    const avantCible = renderer.getRenderTarget();
    if (f.cible) renderer.setRenderTarget(f.cible);
    try {
      renderer.compile(faux, camera, decor);
    } catch (e) {
      console.warn('Préparation :', f.m.name || f.m.type, e.message);
    }
    if (f.cible) renderer.setRenderTarget(avantCible);
    for (let i = avant; i < renderer.info.programs.length; i++) neufs.push({ prog: renderer.info.programs[i], palier: p });
  }

  function images(f, devant = false) {
    const ajoute = (t) => {
      if (!t?.isTexture || t.isRenderTargetTexture || texVues.has(t)) return;
      const im = t.image;
      if (!im || !(im.width > 0) || im.complete === false) return; // pas encore reçue : une autre fois
      texVues.add(t);
      if (renderer.properties.get(t).__version !== t.version) textures[devant ? 'unshift' : 'push'](t);
    };
    for (const k in f.m) ajoute(f.m[k]);
    const u = renderer.properties.get(f.m).uniforms;
    if (u) for (const k in u) ajoute(u[k]?.value);
  }

  /** Une texture de ce matériau est-elle encore dans la file ? */
  function attendImages(f) {
    const enFile = (t) => t?.isTexture && textures.includes(t);
    for (const k in f.m) if (enFile(f.m[k])) return true;
    const u = renderer.properties.get(f.m).uniforms;
    if (u) for (const k in u) if (enFile(u[k]?.value)) return true;
    return false;
  }

  // --- LIVRAISONS : un groupe chargé en route n'est montré qu'une fois prêt ---
  const livraisons = [];

  /** Résolue quand le groupe peut s'afficher sans figer l'image. */
  function prepare(groupe) {
    groupe.updateMatrixWorld(true);
    return new Promise((ok) => { livraisons.push({ fiches: recense(groupe), ok, t: performance.now(), tex: false }); setTimeout(ok, ATTENTE_MAX); });
  }

  function travaille() {
    const t0 = performance.now();
    const reste = () => performance.now() - t0 < BUDGET;
    // Programmes terminés : on lit leurs réglages maintenant plutôt qu'au premier dessin
    for (let i = 0; i < neufs.length && reste();) {
      const g = neufs[i].prog;
      if (g.program && !g.isReady()) { i++; continue; }
      if (g.program) { g.getUniforms(); g.getAttributes(); }
      neufs.splice(i, 1);
    }
    const libre = () => neufs.length < (parallele ? EN_COURS : 1) && reste();

    for (let i = 0; i < livraisons.length; i++) {
      const L = livraisons[i];
      for (const p of new Set([palier, voulu])) for (const f of L.fiches) if (!faits.get(p).has(f.k) && libre()) fabrique(f, p);
      const complet = L.fiches.every((f) => faits.get(palier).has(f.k) && faits.get(voulu).has(f.k)) && !neufs.length;
      if (complet && !L.tex) { L.tex = true; L.fiches.forEach((f) => images(f, true)); }
      if ((complet && !L.fiches.some(attendImages)) || t0 - L.t > ATTENTE_MAX) { livraisons.splice(i--, 1); L.ok(); }
    }

    tour = !tour;
    if (textures.length && (tour || pret(voulu))) {
      // Quelques petites textures, ou une seule grande, par image
      let points = 0;
      let envoi = false;
      while (textures.length && points < POINTS) {
        const t = textures.shift();
        if (renderer.properties.get(t).__version === t.version) continue;
        renderer.initTexture(t);
        points += t.image.width * t.image.height;
        envoi = true;
      }
      if (envoi) return;
    }

    if (!libre()) return;
    if (!trie) trier();
    for (const p of new Set([voulu, palier, 3, 0])) {
      const s = faits.get(p);
      if (s.size >= fiches.size) continue;
      for (const f of ordre) {
        if (s.has(f.k)) continue;
        if (!libre()) return;
        fabrique(f, p);
      }
    }
    // Au repos : les textures de ce qui est déjà affiché dans les parages
    if (!textures.length && repos < ordre.length) {
      for (; repos < ordre.length && !textures.length; repos++) if (ordre[repos].dist < (ordre[repos].vu ? 2500 : 1200)) images(ordre[repos]);
    }
  }

  let horloge = 0;
  return {
    prepare,
    /** On part vers ce lieu : ses matériaux et ses textures passent devant. */
    vers(x, z) {
      dest = new THREE.Vector3(x, 0, z);
      trier();
      // Du plus loin au plus proche de l'arrivée : la file se remplit par l'avant
      const { x: cx, z: cz } = camera.position;
      const [ux, uz] = [x - cx, z - cz];
      const l2 = Math.max(1, ux * ux + uz * uz);
      for (let i = ordre.length - 1; i >= 0; i--) {
        const c = ordre[i].centre;
        const t = Math.min(1, Math.max(0, ((c.x - cx) * ux + (c.z - cz) * uz) / l2));
        if (Math.hypot(c.x - cx - t * ux, c.z - cz - t * uz) < 450) images(ordre[i], true);
      }
    },
    /** À appeler chaque image, juste avant le rendu. */
    update(dt) {
      reglerLampes();
      horloge -= dt;
      if (horloge <= 0) { horloge = 0.4; recense(scene); }
      travaille();
    },
    get etat() { return { palier, voulu, fiches: fiches.size, faits: PALIERS.map((p) => faits.get(p).size), enCours: neufs.length, textures: textures.length, livraisons: livraisons.length }; },
  };
}
