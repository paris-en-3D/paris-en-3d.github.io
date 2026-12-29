import { MONUMENTS } from './paris-data.js';
import { tabliers } from './ponts-profil.js';
import { isEn, getMonumentText, onLangChange } from './i18n.js';
import { anecdote } from './anecdotes.js';

/**
 * ============================================================================
 * PASSEPORT PARISIEN : chaque lieu approché à pied, à vélo ou en bateau donne un
 * tampon et une anecdote. Les tampons complètent des séries.
 * La vue aérienne ne tamponne rien : il faut y aller.
 * ============================================================================
 */
const CLE = 'paris3d-passeport';
const xz = (lat, lon) => ({ x: (lon - 2.345) * 73150, z: -(lat - 48.8634) * 111195 });

// [clé, lat, lon, nom, anecdote, nom anglais, anecdote anglaise]
const PONTS = [
  ['pont-debilly', 48.8627, 2.2968, 'Passerelle Debilly', 'Elle devait disparaître après l’Exposition universelle de 1900. Plus d’un siècle plus tard, on la traverse toujours.', 'Debilly Footbridge', 'It was meant to vanish after the 1900 World’s Fair. More than a century later, people still cross it.'],
  ['pont-iena', 48.8597, 2.2925, 'Pont d’Iéna', 'En 1814, le maréchal prussien Blücher voulait le faire sauter : il portait le nom d’une défaite de son pays.', 'Pont d’Iéna', 'In 1814, the Prussian marshal Blücher wanted to blow it up, as it was named after one of his country’s defeats.'],
  ['pont-alma', 48.8636, 2.3015, 'Pont de l’Alma', 'Son zouave de pierre sert de repère aux Parisiens pendant les crues. En 1910, il eut de l’eau jusqu’aux épaules.', 'Pont de l’Alma', 'Parisians use its stone Zouave to judge floods. In 1910, the water reached his shoulders.'],
  ['pont-invalides', 48.8636, 2.3105, 'Pont des Invalides', 'C’est le pont le plus bas de Paris au-dessus de l’eau.', 'Pont des Invalides', 'It is the lowest bridge over the water in Paris.'],
  ['pont-concorde', 48.8634, 2.3196, 'Pont de la Concorde', 'Il fut terminé en 1791 avec des pierres de la Bastille démolie.', 'Pont de la Concorde', 'It was completed in 1791 using stones from the demolished Bastille.'],
  ['pont-senghor', 48.8619, 2.3248, 'Passerelle Léopold-Sédar-Senghor', 'Un seul arc de 106 mètres relie Orsay aux Tuileries. Elle porte depuis 2006 le nom du poète et président sénégalais.', 'Léopold-Sédar-Senghor Footbridge', 'A single 106-metre arch links Orsay to the Tuileries. Since 2006 it has carried the name of the Senegalese poet and president.'],
  ['pont-royal', 48.8602, 2.3300, 'Pont Royal', 'Louis XIV le paya de sa poche. Il remplaça un pont de bois emporté par la débâcle de 1684.', 'Pont Royal', 'Louis XIV paid for it himself. It replaced a wooden bridge swept away by ice in 1684.'],
  ['pont-carrousel', 48.8594, 2.3330, 'Pont du Carrousel', 'Ses quatre lampadaires sont télescopiques : ils s’allongent la nuit pour mieux éclairer la chaussée.', 'Pont du Carrousel', 'Its four lamp posts are telescopic: they were designed to rise at night to light the road better.'],
  ['pont-arts', 48.8584, 2.3375, 'Pont des Arts', 'Premier pont de fer de Paris. En 2015, on en retira des dizaines de tonnes de cadenas d’amoureux.', 'Pont des Arts', 'The first iron bridge in Paris. In 2015, dozens of tonnes of lovers’ padlocks were removed from it.'],
  ['pont-saint-michel', 48.8539, 2.3447, 'Pont Saint-Michel', 'Des maisons s’y serrèrent jusqu’en 1808. Les grands « N » de ses piles rappellent Napoléon III.', 'Pont Saint-Michel', 'Houses were crammed onto it until 1808. The large “N”s on its piers stand for Napoleon III.'],
  ['petit-pont', 48.8532, 2.3468, 'Petit-Pont', 'Le bien nommé : avec 32 mètres, c’est le plus court des ponts de Paris.', 'Petit-Pont', 'Well named: at 32 metres, it is the shortest bridge in Paris.'],
  ['pont-change', 48.8566, 2.3467, 'Pont au Change', 'Les changeurs de monnaie et les orfèvres y tenaient boutique au Moyen Âge. Le nom est resté.', 'Pont au Change', 'Money changers and goldsmiths kept shop here in the Middle Ages. The name stuck.'],
  ['pont-notre-dame', 48.8558, 2.3487, 'Pont Notre-Dame', 'Au XVIe siècle, il portait des dizaines de maisons toutes semblables, parmi les premières de Paris à être numérotées.', 'Pont Notre-Dame', 'In the 16th century it carried dozens of identical houses, among the first in Paris to be numbered.'],
  ['pont-arcole', 48.8558, 2.3508, 'Pont d’Arcole', 'Dans les années 1850, ce fut le premier grand pont de Paris à franchir la Seine sans aucun appui dans l’eau.', 'Pont d’Arcole', 'In the 1850s, it was the first large bridge in Paris to cross the Seine with no support in the water.'],
  ['pont-louis-philippe', 48.8540, 2.3543, 'Pont Louis-Philippe', 'Le roi en posa la première pierre en 1833. Après sa chute, on le rebaptisa quelque temps pont de la Réforme.', 'Pont Louis-Philippe', 'The king laid its first stone in 1833. After his fall, it was renamed Pont de la Réforme for a while.'],
  ['pont-marie', 48.8527, 2.3575, 'Pont Marie', 'Son nom ne vient pas d’une amoureuse, mais de Christophe Marie, l’entrepreneur qui le bâtit au XVIIe siècle.', 'Pont Marie', 'It is not named after a sweetheart but after Christophe Marie, the contractor who built it in the 17th century.'],
  ['pont-sully', 48.8500, 2.3590, 'Pont de Sully', 'Ce sont deux ponts en un, posés sur la pointe de l’île Saint-Louis. Sully était le ministre d’Henri IV.', 'Pont de Sully', 'It is really two bridges resting on the tip of Île Saint-Louis. Sully was Henri IV’s minister.'],
  ['pont-austerlitz', 48.8449, 2.3655, 'Pont d’Austerlitz', 'Au retour des rois, on lui retira son nom de victoire : il devint un temps le pont du Jardin du Roi.', 'Pont d’Austerlitz', 'When the kings returned, it lost its victorious name and became the Pont du Jardin du Roi for a time.'],
  ['pont-beauvoir', 48.8352, 2.3780, 'Passerelle Simone-de-Beauvoir', 'Sa partie centrale est arrivée par bateau en 2006. C’est le premier pont de Paris à porter le nom d’une femme.', 'Simone-de-Beauvoir Footbridge', 'Its central section arrived by boat in 2006. It is the first bridge in Paris named after a woman.'],
  ['pont-mirabeau', 48.8465, 2.2757, 'Pont Mirabeau', 'Apollinaire l’a rendu célèbre avec un poème, où la Seine coule comme passent les amours.', 'Pont Mirabeau', 'Apollinaire made it famous with a poem in which the Seine flows by just as love does.'],
];

// [clé, emblème, couleur, français, anglais, lieux]
const SERIES = [
  ['icones', '⭐', '#c8872b', 'Les incontournables', 'The icons', ['tour-eiffel', 'arc-de-triomphe', 'louvre', 'notre-dame', 'sacre-coeur', 'palais-garnier', 'orsay', 'invalides', 'pantheon', 'place-concorde']],
  ['ponts', '🌉', '#2f7fa8', 'Les ponts de Paris', 'The bridges of Paris', ['pont-neuf', 'pont-alexandre-iii', 'bir-hakeim', ...PONTS.map((p) => p[0])]],
  ['royal', '👑', '#7a4ea3', 'Le Paris royal', 'Royal Paris', ['louvre', 'palais-royal', 'place-des-vosges', 'conciergerie', 'sainte-chapelle', 'palais-luxembourg', 'invalides', 'place-des-victoires', 'colonne-vendome', 'chateau-de-vincennes', 'place-dauphine']],
  ['jardins', '🌳', '#3c8a4a', 'Les grands jardins', 'The great gardens', ['palais-luxembourg', 'tuileries-orangerie', 'jardin-des-plantes', 'parc-monceau', 'buttes-chaumont', 'bois-de-boulogne', 'bois-de-vincennes', 'pere-lachaise']],
  ['eglises', '⛪', '#a34a4a', 'Pierres et lumière', 'Stone and light', ['notre-dame', 'sainte-chapelle', 'sacre-coeur', 'saint-eustache', 'saint-sulpice', 'saint-germain-des-pres', 'madeleine', 'grande-mosquee']],
  ['revolution', '🗽', '#b5432f', 'Révolutions et République', 'Revolutions and Republic', ['colonne-juillet', 'place-concorde', 'conciergerie', 'place-republique', 'place-nation', 'pantheon', 'hotel-de-ville', 'palais-bourbon', 'palais-elysee']],
  ['latin', '📚', '#8a6a2f', 'Savants et écrivains', 'Scholars and writers', ['sorbonne', 'institut-de-france', 'arenes-lutece', 'observatoire-paris', 'bnf-mitterrand', 'tour-saint-jacques', 'institut-monde-arabe', 'denfert-catacombes']],
  ['spectacle', '🎭', '#b03a78', 'Fêtes et spectacles', 'Shows and festivities', ['palais-garnier', 'opera-bastille', 'moulin-rouge', 'grand-palais', 'petit-palais', 'place-chatelet', 'maison-radio', 'galeries-lafayette', 'trocadero']],
  ['moderne', '🏙️', '#40699c', 'Paris moderne', 'Modern Paris', ['pompidou', 'la-defense', 'fondation-lv', 'geode-villette', 'tour-montparnasse', 'bourse-commerce', 'gare-de-lyon', 'gare-du-nord', 'canal-saint-martin', 'palais-brongniart', 'arc-carrousel']],
];
const RANGS = [[0, 'Visiteur', 'Visitor'], [5, 'Flâneur', 'Stroller'], [15, 'Promeneur averti', 'Seasoned walker'], [35, 'Parisien de cœur', 'Parisian at heart'], [60, 'Fin connaisseur', 'Connoisseur'], [87, 'Titi parisien', 'True Parisian']];
const GRANDS = { 'bois-de-boulogne': 420, 'bois-de-vincennes': 420, 'pere-lachaise': 260, 'buttes-chaumont': 220, 'jardin-des-plantes': 230, 'la-defense': 260, 'geode-villette': 240, 'chateau-de-vincennes': 200, 'parc-monceau': 170, 'palais-luxembourg': 200 };
// Rayons agrandis là où la rue la plus proche passe un peu loin
Object.assign(GRANDS, { 'sacre-coeur': 185, 'palais-luxembourg': 260, louvre: 205, 'arc-carrousel': 215, 'tuileries-orangerie': 245, trocadero: 200, 'pere-lachaise': 340, 'geode-villette': 370, 'bois-de-vincennes': 700 });
const PASSERELLES = { 'pont-sully': 110, 'pont-debilly': 100, 'pont-iena': 115, 'pont-senghor': 95, 'pont-carrousel': 110, 'pont-arts': 125, 'pont-beauvoir': 170 };
const LOIN_DES_RUES = ['la-defense', 'chateau-de-vincennes']; // hors de Paris : le vélo n'y va pas
const MODES = { pied: '🚶', velo: '🚲', bateau: '⛴️' };

const LIEUX = new Map([
  ...MONUMENTS.map((m) => [m.id, {
    id: m.id, x: m.pos.x, z: m.pos.z, r: GRANDS[m.id] || Math.max(65, Math.min(160, (m.shadowRadius || 100) * 0.8)), bateau: 210,
    nom: () => getMonumentText(m).shortName, quartier: () => getMonumentText(m).district, anecdote: () => anecdote(m.id), monument: true,
  }]),
  ...PONTS.map((p) => [p[0], {
    id: p[0], ...xz(p[1], p[2]), r: PASSERELLES[p[0]] || 60, bateau: 60, nom: () => p[isEn() ? 5 : 3], quartier: () => (isEn() ? 'On the Seine' : 'Sur la Seine'), anecdote: () => p[isEn() ? 6 : 4], monument: false,
  }]),
]);
// Distance à laquelle on salue chaque lieu depuis la Seine
Object.entries({ 'pont-neuf': 110, 'pont-notre-dame': 110, 'petit-pont': 110, 'pont-alexandre-iii': 60, 'bir-hakeim': 385, 'tour-eiffel': 300, trocadero: 300, louvre: 260, 'hotel-de-ville': 290, 'grand-palais': 300, 'petit-palais': 250, 'place-concorde': 290, 'tuileries-orangerie': 270 })
  .forEach(([id, r]) => { LIEUX.get(id).bateau = r; });
const serieDe = (id) => SERIES.find((s) => s[5].includes(id));

const TX = {
  fr: { titre: 'Mon passeport parisien', intro: 'Approche-toi d’un lieu à pied, à vélo ou en bateau : il tamponne ton passeport et te raconte une histoire.', compte: '{n} tampon{s} sur {t}', rang: 'Encore {k} pour devenir « {r} »', haut: 'Tu connais tout Paris. Chapeau !', ferme: 'Fermer', velo: '🚲 Y aller à vélo', pied: '🚶 M’y déposer à pied', manque: 'Pas encore découvert.', le: 'Découvert le {d}', nouveau: 'Nouveau tampon', serie: 'Série complète', suite: 'L’anecdote t’attend dans ton passeport.', efface: 'Recommencer mon passeport', sur: 'Tout effacer ? Appuie encore.', bouton: 'Mon passeport : tampons et anecdotes' },
  en: { titre: 'My Paris passport', intro: 'Get close to a place on foot, by bike or by boat: it stamps your passport and tells you a story.', compte: '{n} of {t} stamps', rang: '{k} more to become a “{r}”', haut: 'You know all of Paris. Bravo!', ferme: 'Close', velo: '🚲 Ride there', pied: '🚶 Drop me there on foot', manque: 'Not discovered yet.', le: 'Discovered on {d}', nouveau: 'New stamp', serie: 'Series complete', suite: 'The story is waiting in your passport.', efface: 'Start my passport over', sur: 'Erase everything? Press again.', bouton: 'My passport: stamps and stories' },
};
const tx = (c, v = {}) => (v.n === undefined ? texte(c, v) : texte(c, { ...v, s: v.n > 1 ? 's' : '' }));
const texte = (c, v) => Object.entries(v).reduce((s, [k, x]) => s.replaceAll(`{${k}}`, x), TX[isEn() ? 'en' : 'fr'][c]);
const el = (balise, classe, ...enfants) => {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  e.append(...enfants.filter(Boolean));
  return e;
};
const bouton = (classe, texte, action) => {
  const b = el('button', classe, texte);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
};

export function createPasseport({ camera, controller, velo, croisiere, occupe, onPied, onVelo }) {
  const dialogue = document.getElementById('passeport');
  const toast = document.getElementById('passeport-toast');
  const btn = document.getElementById('btn-passeport');
  let acquis = {};
  let serie = SERIES[0][0];
  let choisi = null;
  let efface = false;
  let horloge = 0;
  let fin = 0;
  const file = [];

  try {
    acquis = Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(CLE)) || {}).filter(([id]) => LIEUX.has(id)));
  } catch {
    // Premier passage, ou navigation privée
  }
  const garde = () => {
    try {
      localStorage.setItem(CLE, JSON.stringify(acquis));
    } catch {
      // Navigation privée : le passeport dure le temps de la visite
    }
  };
  const total = () => Object.keys(acquis).length;
  const complete = (s) => s[5].every((id) => acquis[id]);
  const nomSerie = (s) => s[isEn() ? 4 : 3];

  function tamponne(id, mode) {
    if (acquis[id] || !LIEUX.has(id)) return false;
    const avant = SERIES.filter(complete).map((s) => s[0]);
    acquis[id] = [new Date().toISOString().slice(0, 10), mode];
    garde();
    file.push({ id, mode });
    SERIES.filter((s) => complete(s) && !avant.includes(s[0])).forEach((s) => file.push({ serie: s, mode }));
    syncBouton();
    if (dialogue.open) affiche();
    return true;
  }

  /** Centre chaque pont sur le tablier dessiné dans la ville. */
  let cale = false;
  function recale() {
    const T = tabliers();
    if (!T.length) return;
    cale = true;
    for (const [id] of PONTS) {
      const l = LIEUX.get(id);
      const d = (t) => Math.hypot(t.milieu[0] - l.x, t.milieu[1] - l.z);
      const t = T.reduce((a, b) => (d(b) < d(a) ? b : a));
      if (d(t) < 70) [l.x, l.z] = t.milieu;
    }
  }

  /** Mode de déplacement en cours et position du visiteur, ou null en vue aérienne. */
  function visiteur() {
    if (occupe()) return null;
    if (croisiere.isActive()) {
      const p = croisiere.getBoatPosition();
      return p && ['bateau', p.x, p.z];
    }
    if (velo.state.active) return ['velo', velo.state.x, velo.state.z];
    if (controller.state.mode === 'fps' && !controller.state.flyAnim) return ['pied', camera.position.x, camera.position.z];
    return null;
  }

  function update(dt) {
    horloge += dt;
    if (horloge < 0.4) return;
    const pas = horloge;
    horloge = 0;
    const v = visiteur();
    if (v) {
      if (!cale) recale();
      const [mode, x, z] = v;
      let mieux = null;
      let part = 1;
      for (const l of LIEUX.values()) {
        if (acquis[l.id]) continue;
        const d = Math.hypot(l.x - x, l.z - z) / (mode === 'bateau' ? l.bateau : l.r);
        if (d < part) {
          part = d;
          mieux = l;
        }
      }
      if (mieux) tamponne(mieux.id, mode);
    }
    if (fin > 0) {
      fin -= pas;
      if (fin <= 0) toast.hidden = true;
    } else if (file.length) annonce(file.shift());
  }

  function annonce({ id, serie: s, mode }) {
    // En croisière, la voix raconte déjà le lieu : le message reste court
    const court = mode === 'bateau';
    const c = s || serieDe(id);
    toast.className = `passeport-toast${court ? ' court' : ''}`;
    toast.replaceChildren(
      el('span', 'passeport-sceau', c[1]),
      el('div', '', el('small', '', `${tx(s ? 'serie' : 'nouveau')} • ${tx('compte', { n: total(), t: LIEUX.size })}`), el('strong', '', s ? nomSerie(s) : LIEUX.get(id).nom()),
        s ? null : el('p', '', court ? (total() < 2 ? tx('suite') : '') : LIEUX.get(id).anecdote())));
    toast.style.setProperty('--sceau', c[2]);
    toast.hidden = false;
    fin = court || s ? 4 : 9;
  }

  // --- Le passeport ouvert ---
  function tampon(id) {
    const l = LIEUX.get(id);
    const a = acquis[id];
    const s = SERIES.find((x) => x[0] === serie);
    const b = bouton(`passeport-tampon${a ? ' acquis' : ''}${choisi === id ? ' choisi' : ''}`, '', () => {
      choisi = choisi === id ? null : id;
      affiche();
      dialogue.querySelector(`[data-lieu="${id}"]`)?.focus({ preventScroll: true });
      dialogue.querySelector('.passeport-fiche')?.scrollIntoView({ block: 'nearest' });
    });
    b.dataset.lieu = id;
    b.setAttribute('aria-pressed', String(choisi === id));
    let h = 0;
    for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 97;
    b.style.setProperty('--angle', `${(h % 17) - 8}deg`);
    b.append(el('span', 'rond', el('i', '', a ? s[1] : '?'), a ? el('em', '', `${MODES[a[1]] || ''} ${new Date(`${a[0]}T12:00`).toLocaleDateString(isEn() ? 'en-GB' : 'fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })}`) : null), el('span', 'nom', l.nom()));
    return b;
  }
  function fiche() {
    if (!choisi) return null;
    const l = LIEUX.get(choisi);
    const a = acquis[choisi];
    return el('div', 'passeport-fiche',
      el('strong', '', l.nom()), el('small', '', l.quartier()),
      el('p', '', a ? l.anecdote() : tx('manque')),
      a ? el('small', '', `${MODES[a[1]] || ''} ${tx('le', { d: new Date(`${a[0]}T12:00`).toLocaleDateString(isEn() ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) })}`) : null,
      el('div', 'passeport-actions',
        LOIN_DES_RUES.includes(l.id) ? null : bouton('nav-btn primary', tx('velo'), () => { ferme(); onVelo(l); }),
        bouton('nav-btn', tx('pied'), () => { ferme(); onPied(l); })));
  }
  function affiche() {
    const n = total();
    const suivant = RANGS.find((r) => r[0] > n);
    const rang = [...RANGS].reverse().find((r) => r[0] <= n);
    const nom = (r) => r[isEn() ? 2 : 1];
    const s = SERIES.find((x) => x[0] === serie);
    const onglets = el('div', 'passeport-series');
    SERIES.forEach((x) => {
      const eu = x[5].filter((id) => acquis[id]).length;
      const b = bouton(`passeport-serie${x[0] === serie ? ' active' : ''}${eu === x[5].length ? ' complete' : ''}`, '', () => {
        serie = x[0];
        choisi = null;
        affiche();
        dialogue.querySelector('.passeport-serie.active')?.focus({ preventScroll: true });
      });
      b.setAttribute('aria-pressed', String(x[0] === serie));
      b.append(el('span', '', `${x[1]} ${nomSerie(x)}`), el('small', '', `${eu} / ${x[5].length}${eu === x[5].length ? ' ✓' : ''}`));
      onglets.append(b);
    });
    const grille = el('div', 'passeport-grille', ...s[5].map(tampon));
    grille.style.setProperty('--sceau', s[2]);
    const barre = el('progress', 'itinerary-progress');
    barre.max = LIEUX.size;
    barre.value = n;
    barre.setAttribute('aria-label', tx('compte', { n, t: LIEUX.size }));
    const titre = el('h2', '', tx('titre'));
    titre.id = 'passeport-titre';
    const croix = bouton('icon-btn close-btn', '×', ferme);
    croix.setAttribute('aria-label', tx('ferme'));
    const haut = dialogue.querySelector('.passeport-corps')?.scrollTop || 0;
    const corps = el('div', 'passeport-corps', el('p', '', tx('intro')),
      el('p', 'passeport-rang', el('strong', '', nom(rang)), ` • ${tx('compte', { n, t: LIEUX.size })}`), barre,
      el('p', '', suivant ? tx('rang', { k: suivant[0] - n, r: nom(suivant) }) : tx('haut')),
      onglets, fiche(), grille,
      n ? bouton('sejour-lien', tx(efface ? 'sur' : 'efface'), () => {
        if (efface) {
          acquis = {};
          choisi = null;
          garde();
          syncBouton();
        }
        efface = !efface;
        affiche();
      }) : null);
    dialogue.replaceChildren(el('header', '', titre, croix), corps);
    corps.scrollTop = haut;
  }
  function ouvre() {
    efface = false;
    affiche();
    if (!dialogue.open) dialogue.showModal();
  }
  function ferme() {
    dialogue.close();
  }
  function syncBouton() {
    btn.title = tx('bouton');
    btn.dataset.compte = total() || '';
  }
  btn.addEventListener('click', ouvre);
  dialogue.addEventListener('click', (e) => e.target === dialogue && ferme());
  // Les touches du passeport ne doivent pas déplacer la caméra derrière
  dialogue.addEventListener('keydown', (e) => e.stopPropagation());
  onLangChange(() => {
    syncBouton();
    if (dialogue.open) affiche();
  });
  syncBouton();
  return { ouvre, ferme, update, tamponne, lieux: LIEUX, series: SERIES, acquis: () => acquis };
}
