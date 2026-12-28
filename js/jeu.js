import * as THREE from 'three';
import { isEn, t, onLangChange, getMonumentText } from './i18n.js';

/**
 * ============================================================================
 * JEU DE DÉCOUVERTE : cinq lieux de Paris à retrouver dans la ville en 3D, à
 * partir d'une photo ou d'un indice. On se déplace librement, on pose une
 * épingle, puis on découvre la distance et l'histoire du lieu.
 * Photos : photos/jeu/<lieu>.jpg, prises dans la maquette elle-même.
 * ============================================================================
 */

const MANCHES = 5;
const MAX_POINTS = 1000;
const COUT_AIDE = 0.2;
const MEILLEUR_KEY = 'paris3d-jeu';
const DEPART = { pos: new THREE.Vector3(-420, 1000, 1750), cible: new THREE.Vector3(-620, 20, 420) };

// [lieu, rayon en mètres où la réponse est parfaite, indice français, indice anglais]
const CLASSIQUES = [
  ['tour-eiffel', 110, 'Je ne devais rester debout que vingt ans. Mes antennes m’ont sauvée.', 'I was only meant to stand for twenty years. My radio aerials saved me.'],
  ['arc-de-triomphe', 90, 'Douze avenues se rejoignent à mes pieds, où une flamme est ranimée chaque soir.', 'Twelve avenues meet at my feet, where a flame is rekindled every evening.'],
  ['palais-garnier', 110, 'Un fantôme célèbre hante ma scène, et une réserve d’eau dort dans mes sous-sols.', 'A famous phantom haunts my stage, and a pool of water lies in my basement.'],
  ['notre-dame', 100, 'Les distances des routes de France se mesurent depuis mon parvis.', 'Road distances in France are measured from the square in front of me.'],
  ['sacre-coeur', 90, 'Ma pierre blanche domine la ville depuis sa butte la plus célèbre.', 'My white stone overlooks the city from its most famous hill.'],
  ['pantheon', 90, 'Voltaire, Victor Hugo et Marie Curie reposent sous mon dôme.', 'Voltaire, Victor Hugo and Marie Curie rest beneath my dome.'],
  ['invalides', 170, 'Un roi m’a fait bâtir pour ses soldats blessés. Un empereur repose sous ma coupole dorée.', 'A king built me for his wounded soldiers. An emperor rests under my golden dome.'],
  ['pont-alexandre-iii', 90, 'Des statues dorées gardent mes deux rives, et une seule arche d’acier franchit le fleuve.', 'Gilded statues guard both my banks, and a single steel arch spans the river.'],
  ['place-concorde', 130, 'J’ai plus de 3 000 ans et je viens de Louxor. Une immense place tourne autour de moi.', 'I am over 3,000 years old and come from Luxor. A vast square turns around me.'],
  ['louvre', 190, 'Forteresse, puis palais des rois : on entre aujourd’hui chez moi par une pyramide de verre.', 'A fortress, then a palace of kings: today you enter through a glass pyramid.'],
  ['orsay', 110, 'Des trains partaient d’ici vers Orléans. On vient maintenant y voir les impressionnistes.', 'Trains once left here for Orléans. Now people come for the Impressionists.'],
  ['grand-palais', 140, 'Né pour l’Exposition universelle de 1900, j’abrite une immense nef de verre et d’acier.', 'Built for the 1900 World’s Fair, I shelter an immense nave of glass and steel.'],
  ['pompidou', 100, 'Je porte mes tuyaux dehors : bleu pour l’air, vert pour l’eau, jaune pour l’électricité.', 'I wear my pipes on the outside: blue for air, green for water, yellow for electricity.'],
  ['hotel-de-ville', 100, 'Doisneau a photographié un baiser devant moi, et c’est dans mes murs que la ville se gouverne.', 'Doisneau photographed a kiss in front of me, and the city is run from within my walls.'],
  ['place-des-vosges', 100, 'Trente-six pavillons de brique et de pierre entourent mon square. Victor Hugo y a habité.', 'Thirty-six brick and stone houses surround my garden. Victor Hugo lived here.'],
  ['moulin-rouge', 70, 'J’ai des ailes depuis 1889, mais je n’ai jamais moulu de grain : chez moi, on danse le cancan.', 'I have had sails since 1889 but never ground any grain: here, they dance the cancan.'],
  ['tour-montparnasse', 100, 'On dit que j’offre la plus belle vue de la ville, car c’est le seul endroit d’où l’on ne me voit pas.', 'They say I have the best view in the city, as it is the only place from which you cannot see me.'],
  ['trocadero', 150, 'On vient sur mon esplanade pour photographier ma voisine de fer, de l’autre côté du fleuve.', 'People come to my esplanade to photograph my iron neighbour across the river.'],
  ['colonne-juillet', 90, 'Une prison se dressait ici. Un génie doré tient maintenant ses chaînes brisées, en haut d’une colonne.', 'A prison once stood here. Now a golden spirit holds its broken chains on top of a column.'],
  ['place-republique', 120, 'Une Marianne de bronze, un rameau d’olivier à la main, veille sur ma grande place.', 'A bronze Marianne, olive branch in hand, watches over my large square.'],
];
const CONNAISSEURS = [
  ['sainte-chapelle', 60, 'Saint Louis m’a fait bâtir pour la couronne d’épines. Mes murs sont presque tout en vitraux.', 'Saint Louis built me for the Crown of Thorns. My walls are almost all stained glass.'],
  ['conciergerie', 75, 'Marie-Antoinette a passé ici ses dernières semaines, au bord du fleuve.', 'Marie Antoinette spent her last weeks here, beside the river.'],
  ['palais-luxembourg', 110, 'Marie de Médicis voulait retrouver ici Florence. Les sénateurs y siègent aujourd’hui.', 'Marie de’ Medici wanted a touch of Florence here. Senators now sit within my walls.'],
  ['palais-royal', 120, 'Dans ma cour d’honneur, 260 colonnes rayées de noir et blanc dépassent du sol.', 'In my main courtyard, 260 black-and-white striped columns rise from the ground.'],
  ['bourse-commerce', 70, 'On négociait le grain sous ma coupole ronde. On y voit maintenant de l’art contemporain.', 'Grain was once traded under my round dome. It now holds contemporary art.'],
  ['madeleine', 90, 'Cinquante-deux colonnes et pas de clocher : je ressemble à un temple grec, mais je suis une église.', 'Fifty-two columns and no bell tower: I look like a Greek temple, but I am a church.'],
  ['saint-sulpice', 90, 'Mes deux tours ne sont pas jumelles, et Delacroix a peint l’une de mes chapelles.', 'My two towers are not twins, and Delacroix painted one of my chapels.'],
  ['pont-neuf', 120, 'Malgré mon nom, je suis le plus vieux pont de la ville.', 'Despite my name, I am the oldest bridge in the city.'],
  ['tour-saint-jacques', 55, 'Mon église a disparu, il ne reste que moi. Les pèlerins de Compostelle me connaissent.', 'My church is gone and only I remain. Pilgrims to Compostela know me well.'],
  ['institut-de-france', 80, 'Quarante « Immortels » se réunissent sous ma coupole, au bord du fleuve.', 'Forty “Immortals” meet beneath my dome, beside the river.'],
  ['colonne-vendome', 90, 'Le bronze de canons ennemis m’habille, et Napoléon se tient à mon sommet.', 'I am clad in the bronze of enemy cannons, and Napoleon stands at my top.'],
  ['fondation-lv', 110, 'De grandes voiles de verre gonflées par le vent, posées dans un bois.', 'Great glass sails filled by the wind, set down in a wood.'],
  ['la-defense', 230, 'Je suis un cube évidé de cent mètres de haut, au bout du grand axe de la ville.', 'I am a hollow cube over a hundred metres high, at the end of the city’s great axis.'],
  ['palais-bourbon', 90, 'Mes colonnes regardent l’obélisque par-dessus le fleuve. Les députés votent les lois derrière elles.', 'My columns face the obelisk across the river. Members of parliament vote on laws behind them.'],
  ['gare-de-lyon', 150, 'Mon beffroi a quatre cadrans, et l’on part de chez moi vers le soleil du Midi.', 'My clock tower has four faces, and travellers leave from here for the southern sun.'],
  ['grande-mosquee', 80, 'Un minaret, un patio inspiré de l’Alhambra et un verre de thé à la menthe.', 'A minaret, a courtyard inspired by the Alhambra and a glass of mint tea.'],
  ['buttes-chaumont', 240, 'Un petit temple perché sur une falaise, au milieu d’un lac, dans d’anciennes carrières.', 'A small temple on a cliff, in the middle of a lake, in former quarries.'],
  ['pere-lachaise', 330, 'Chopin, Édith Piaf, Oscar Wilde et Jim Morrison sont mes habitants les plus visités.', 'Chopin, Édith Piaf, Oscar Wilde and Jim Morrison are my most visited residents.'],
  ['bnf-mitterrand', 170, 'Quatre tours en forme de livres ouverts entourent un jardin.', 'Four towers shaped like open books surround a garden.'],
  ['institut-monde-arabe', 80, 'Ma façade est faite de diaphragmes de métal, comme ceux d’un appareil photo.', 'My façade is made of metal diaphragms, like those of a camera.'],
  ['maison-radio', 110, 'Je suis ronde, au bord du fleuve, et ma voix entre dans toutes les maisons.', 'I am round, beside the river, and my voice enters every home.'],
  ['geode-villette', 200, 'Une grande sphère d’acier poli où se reflète le ciel.', 'A large sphere of polished steel that mirrors the sky.'],
  ['arenes-lutece', 80, 'Des gladiateurs s’affrontaient ici à l’époque romaine. On y joue maintenant à la pétanque.', 'Gladiators fought here in Roman times. Today people play pétanque.'],
  ['galeries-lafayette', 90, 'Une coupole Art nouveau au-dessus des parfums, et une terrasse tout près de l’Opéra.', 'An Art Nouveau dome above the perfumes, and a terrace very close to the Opera.'],
  ['bir-hakeim', 150, 'Le métro roule au-dessus de mes piétons, et une petite statue de la Liberté n’est pas loin.', 'The metro runs above my walkers, and a small Statue of Liberty is not far away.'],
  ['saint-germain-des-pres', 80, 'Ma tour a plus de mille ans. Sartre et Beauvoir écrivaient au café d’en face.', 'My tower dates back about a thousand years. Sartre and Beauvoir wrote in the café opposite.'],
  ['place-nation', 170, 'Deux rois perchés sur de hautes colonnes gardent l’entrée de ma place ronde.', 'Two kings on tall columns guard the entrance to my round square.'],
  ['denfert-catacombes', 110, 'Un lion de bronze garde ma place. Sous la terre commence un labyrinthe d’ossements.', 'A bronze lion guards my square. Below the ground, a labyrinth of bones begins.'],
  ['jardin-des-plantes', 280, 'On y a d’abord cultivé les herbes médicinales du roi. On y croise maintenant des squelettes de dinosaures.', 'The king’s medicinal herbs were first grown here. Now you can meet dinosaur skeletons.'],
  ['parc-monceau', 210, 'Une petite pyramide, un bassin bordé de colonnes et des allées dessinées pour un duc.', 'A small pyramid, a pool lined with columns and paths laid out for a duke.'],
  ['gare-du-nord', 130, 'Des statues de femmes représentent des villes au-dessus de mes portes. On part d’ici pour Londres.', 'Statues of women stand for cities above my doors. Trains leave from here for London.'],
];
const NIVEAUX = { classiques: CLASSIQUES, connaisseurs: CONNAISSEURS };

const melange = (liste) => {
  const l = [...liste];
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
};
const lisible = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toLocaleString(isEn() ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 })} km`);
const nombre = (n) => n.toLocaleString(isEn() ? 'en-GB' : 'fr-FR');

function epingle(couleur) {
  const g = new THREE.Group();
  const matiere = new THREE.MeshBasicMaterial({ color: couleur, fog: false, toneMapped: false });
  const halo = new THREE.MeshBasicMaterial({ color: couleur, fog: false, toneMapped: false, transparent: true, opacity: 0.35, depthWrite: false });
  const tige = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 8).translate(0, 0.5, 0), matiere);
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14).translate(0, 1.06, 0), matiere);
  const pied = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.11, 32).rotateX(-Math.PI / 2).translate(0, 0.01, 0), halo);
  g.add(tige, tete, pied);
  g.visible = false;
  return g;
}

export function createDiscoveryGame({ scene, camera, controller, monuments, canvas, pick, onStart, onEnd }) {
  const $ = (id) => document.getElementById(id);
  const panneau = $('jeu-panneau');
  const corps = $('jeu-corps');
  const btnOuvrir = $('btn-jeu');
  const lieux = new Map(monuments.map((m) => [m.id, m]));

  // ecran : accueil, cherche, reponse, fin
  const state = { active: false, ecran: 'accueil', niveau: 'classiques', manche: 0, total: 0, aides: 0, photoDabord: true };
  let tirage = [];
  let resultats = [];
  let reponse = null; // position de l'épingle du joueur
  let enfonce = null;
  let avant = null;

  const repereJoueur = epingle(0x4db8ff);
  const repereLieu = epingle(0xffc247);
  const lien = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)),
    new THREE.LineBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false, transparent: true, opacity: 0.8 }));
  lien.frustumCulled = false;
  lien.visible = false;
  const groupe = new THREE.Group();
  groupe.name = 'JeuDecouverte';
  groupe.add(repereJoueur, repereLieu, lien);
  scene.add(groupe);

  function meilleurs() {
    try {
      return JSON.parse(localStorage.getItem(MEILLEUR_KEY)) || {};
    } catch {
      return {};
    }
  }

  const element = (balise, classe, texte) => {
    const e = document.createElement(balise);
    if (classe) e.className = classe;
    if (texte !== undefined) e.textContent = texte;
    return e;
  };
  const bouton = (classe, texte, action) => {
    const b = element('button', classe, texte);
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  };

  const lieuActuel = () => tirage[state.manche];
  const texteIndice = () => lieuActuel()[isEn() ? 3 : 2];
  const photo = () => {
    const img = element('img', 'jeu-photo');
    img.src = `./photos/jeu/${lieuActuel()[0]}.jpg`;
    img.alt = t('gamePhotoAlt');
    return img;
  };
  const indice = () => element('p', 'jeu-indice', texteIndice());

  function affiche() {
    corps.replaceChildren();
    $('jeu-avancement').textContent = state.ecran === 'accueil' || state.ecran === 'fin' ? '' : `${state.manche + 1} / ${MANCHES}`;
    ({ accueil: afficheAccueil, cherche: afficheRecherche, reponse: afficheReponse, fin: afficheFin })[state.ecran]();
  }

  function choixNiveaux() {
    const m = meilleurs();
    const boite = element('div', 'jeu-niveaux');
    Object.keys(NIVEAUX).forEach((n) => {
      const b = bouton('jeu-niveau', '', () => nouvellePartie(n));
      b.append(element('strong', '', t(n === 'classiques' ? 'gameEasy' : 'gameHard')), element('span', '', t(n === 'classiques' ? 'gameEasySub' : 'gameHardSub')));
      if (m[n]) b.append(element('em', '', t('gameBest', { n: nombre(m[n]) })));
      boite.append(b);
    });
    return boite;
  }

  function afficheAccueil() {
    corps.append(element('p', 'jeu-texte', t('gameIntro')), choixNiveaux());
  }

  function afficheRecherche() {
    corps.append(state.photoDabord ? photo() : indice());
    if (state.aides >= 1) corps.append(state.photoDabord ? indice() : photo());
    if (state.aides >= 2) corps.append(element('p', 'jeu-texte', `${t('gameDistrict')} ${arrondissement()}`));
    corps.append(element('p', 'jeu-aide-texte', t(reponse ? 'gamePinned' : matchMedia('(pointer: coarse)').matches ? 'gameHowToTouch' : 'gameHowTo')));
    const actions = element('div', 'jeu-actions');
    if (state.aides < 2) {
      actions.append(bouton('nav-btn', t(state.aides === 1 ? 'gameHintDistrict' : state.photoDabord ? 'gameHintClue' : 'gameHintPhoto'), () => {
        state.aides++;
        affiche();
      }));
    }
    const valider = bouton('nav-btn primary', t('gameValidate'), valide);
    valider.disabled = !reponse;
    actions.append(valider);
    corps.append(actions);
  }

  const arrondissement = () => getMonumentText(lieux.get(lieuActuel()[0])).district.split('•')[0].trim();

  function afficheReponse() {
    const r = resultats[state.manche];
    const texte = getMonumentText(lieux.get(lieuActuel()[0]));
    corps.append(
      element('p', 'jeu-points', t('gamePoints', { n: nombre(r.points) })),
      element('h3', 'jeu-nom', texte.name),
      element('p', 'jeu-aide-texte', r.trouve ? t('gameFound') : t('gameDistance', { d: lisible(r.distance) })),
      photo(),
      element('p', 'jeu-texte', texte.summary || ''),
    );
    const suite = bouton('nav-btn primary', t(state.manche + 1 < MANCHES ? 'gameNext' : 'gameResult'), suivant);
    const actions = element('div', 'jeu-actions');
    actions.append(suite);
    corps.append(actions);
    suite.focus({ preventScroll: true });
  }

  function afficheFin() {
    const part = state.total / (MANCHES * MAX_POINTS);
    corps.append(
      element('p', 'jeu-points', t('gameTotal', { n: nombre(state.total), max: nombre(MANCHES * MAX_POINTS) })),
      element('p', 'jeu-texte', t(part > 0.85 ? 'gameRank4' : part > 0.6 ? 'gameRank3' : part > 0.3 ? 'gameRank2' : 'gameRank1')),
    );
    const liste = element('ol', 'jeu-bilan');
    resultats.forEach((r, i) => {
      const li = element('li');
      li.append(element('span', '', getMonumentText(lieux.get(tirage[i][0])).shortName || getMonumentText(lieux.get(tirage[i][0])).name), element('b', '', nombre(r.points)));
      liste.append(li);
    });
    corps.append(liste, element('p', 'jeu-aide-texte', t('gameAgain')), choixNiveaux());
  }

  function nouvellePartie(niveau) {
    state.niveau = niveau;
    state.manche = 0;
    state.total = 0;
    resultats = [];
    tirage = melange(NIVEAUX[niveau]).slice(0, MANCHES);
    manche();
  }

  function manche() {
    state.ecran = 'cherche';
    state.aides = 0;
    state.photoDabord = state.manche % 2 === 0;
    reponse = null;
    repereJoueur.visible = false;
    repereLieu.visible = false;
    lien.visible = false;
    controller.flyTo(DEPART.pos, DEPART.cible, { duration: 1.6 });
    affiche();
  }

  function valide() {
    if (!reponse || state.ecran !== 'cherche') return;
    const [id, rayon] = lieuActuel();
    const lieu = lieux.get(id);
    const distance = Math.hypot(reponse.x - lieu.pos.x, reponse.z - lieu.pos.z);
    const trouve = distance <= rayon;
    const brut = trouve ? MAX_POINTS : MAX_POINTS * Math.exp(-(distance - rayon) / 700);
    const points = Math.round((brut * (1 - COUT_AIDE * state.aides)) / 10) * 10;
    resultats[state.manche] = { distance, trouve, points };
    state.total += points;
    state.ecran = 'reponse';
    repereLieu.position.copy(lieu.pos);
    repereLieu.visible = true;
    const p = lien.geometry.attributes.position;
    p.setXYZ(0, reponse.x, reponse.y + 45, reponse.z);
    p.setXYZ(1, lieu.pos.x, lieu.pos.y + 45, lieu.pos.z);
    p.needsUpdate = true;
    lien.visible = !trouve;
    controller.flyArcTo(lieu.defaultCameraPos, lieu.defaultTarget);
    affiche();
  }

  function suivant() {
    state.manche++;
    if (state.manche < MANCHES) {
      manche();
      return;
    }
    state.manche = MANCHES - 1;
    state.ecran = 'fin';
    const m = meilleurs();
    if (state.total > (m[state.niveau] || 0)) {
      try {
        localStorage.setItem(MEILLEUR_KEY, JSON.stringify({ ...m, [state.niveau]: state.total }));
      } catch {
        // Navigation privée : le record n'est pas gardé
      }
    }
    affiche();
  }

  function start() {
    if (state.active) return;
    onStart?.();
    if (controller.state.mode === 'fps') controller.setMode('orbit');
    controller.cancelFlight();
    const o = controller.orbit;
    avant = { pos: camera.position.clone(), cible: o.target.clone(), max: o.maxDistance, curseur: o.zoomToCursor, plan: o.screenSpacePanning };
    // On explore comme sur une carte : la molette va vers le curseur, le clic droit glisse au sol
    o.maxDistance = 2600;
    o.zoomToCursor = true;
    o.screenSpacePanning = false;
    state.active = true;
    state.ecran = 'accueil';
    panneau.hidden = false;
    document.body.classList.add('jeu-actif');
    controller.flyTo(DEPART.pos, DEPART.cible, { duration: 1.8 });
    affiche();
    corps.querySelector('button')?.focus({ preventScroll: true });
  }

  function stop() {
    if (!state.active) return;
    state.active = false;
    panneau.hidden = true;
    document.body.classList.remove('jeu-actif');
    repereJoueur.visible = false;
    repereLieu.visible = false;
    lien.visible = false;
    controller.cancelFlight();
    const o = controller.orbit;
    o.maxDistance = avant.max;
    o.zoomToCursor = avant.curseur;
    o.screenSpacePanning = avant.plan;
    if (controller.state.mode === 'fps') controller.setMode('orbit');
    camera.position.copy(avant.pos);
    o.target.copy(avant.cible);
    o.update();
    onEnd?.();
    btnOuvrir.focus({ preventScroll: true });
  }

  function pose(x, y) {
    const p = pick(x, y);
    if (!p) return;
    reponse = p;
    repereJoueur.position.copy(p);
    repereJoueur.visible = true;
    affiche();
  }

  /** Les épingles gardent une taille lisible à toute distance. */
  function update() {
    if (!state.active) return;
    for (const r of [repereJoueur, repereLieu]) {
      if (r.visible) r.scale.setScalar(THREE.MathUtils.clamp(camera.position.distanceTo(r.position) * 0.12, 9, 330));
    }
  }

  canvas.addEventListener('pointerdown', (e) => {
    enfonce = state.active && state.ecran === 'cherche' && e.button === 0 ? [e.clientX, e.clientY] : null;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (enfonce && state.active && state.ecran === 'cherche' && Math.hypot(e.clientX - enfonce[0], e.clientY - enfonce[1]) < 6) pose(e.clientX, e.clientY);
    enfonce = null;
  });
  btnOuvrir.addEventListener('click', start);
  $('jeu-fermer').addEventListener('click', stop);
  // Échap ferme l'accueil et le bilan, jamais une partie en cours
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.active && (state.ecran === 'accueil' || state.ecran === 'fin')) stop();
  });
  function syncLang() {
    btnOuvrir.title = t('gameButton');
    if (state.active) affiche();
  }
  onLangChange(syncLang);
  syncLang();

  return { state, start, stop, update, pose, valide, suivant, nouvellePartie, lieux: () => tirage.map((l) => l[0]), niveaux: NIVEAUX };
}
