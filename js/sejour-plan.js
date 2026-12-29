/**
 * ============================================================================
 * MON SÉJOUR À PARIS : le calcul du programme, sans affichage.
 * Choisit les lieux selon les goûts, les regroupe par quartier jour après jour,
 * évite les jours de fermeture et met les visites dans un ordre agréable.
 * ============================================================================
 */
import { MONUMENTS } from './paris-data.js';
import { PARIS_LUNCH_SPOTS } from './tables-midi.js';
import { getPracticalInfo } from './practical-info.js';

export const JOURS_MAX = 7;
export const GOUTS = ['musees', 'histoire', 'eglises', 'jardins', 'vues', 'moderne', 'flanerie', 'famille'];
export const RYTHMES = {
  doux: { minutes: 300, lieux: 3, depart: 10 },
  normal: { minutes: 410, lieux: 5, depart: 9.5 },
  dense: { minutes: 510, lieux: 7, depart: 9 },
};
const CODE_RYTHME = { doux: 'd', normal: 'n', dense: 'p' };
const DEJEUNER = 75;
const DETOUR = 1.28;

/**
 * n : renommée (0 : jamais proposé d'office). g : goûts servis. min : durée sur place, si elle diffère de la fiche.
 * o : [ouverture, fermeture] ; hiver : fermeture d'octobre à mars. f : jours fermés (0 = dimanche).
 * fetes : fermé aux jours [mois-jour]. p : prix adulte [résident européen, autres] ou fonction de la date.
 */
const FETES3 = ['01-01', '05-01', '12-25'];
const LIEUX = {
  'tour-eiffel': { n: 10, g: 'vues histoire famille', o: [9.5, 22.75], soir: 1, p: (d) => (d >= '2027-01-11' ? [24.1, 24.1] : [23.5, 23.5]) },
  louvre: { n: 10, g: 'musees histoire', o: [9, 18], f: [2], fetes: FETES3, p: () => [22, 32] },
  'notre-dame': { n: 10, g: 'eglises histoire', o: [8.25, 19] },
  'arc-de-triomphe': { n: 9, g: 'vues histoire', o: [10, 22.5], fetes: ['05-01', '05-08', '07-14'], mardi: 11, soir: 0.6, p: (d) => (ete(d) ? [22, 22] : [18, 18]) },
  'sacre-coeur': { n: 9, g: 'eglises vues flanerie', o: [6.5, 22.5], soir: 0.6 },
  orsay: { n: 9, g: 'musees', o: [9.5, 18], f: [1], fetes: ['05-01', '12-25'], p: () => [16, 16] },
  'sainte-chapelle': { n: 8, g: 'eglises histoire', o: [9, 19], hiver: 17, fetes: FETES3, p: () => [16, 22] },
  'palais-garnier': { n: 8, g: 'histoire musees', o: [10, 17], p: () => [15, 25] },
  trocadero: { n: 7, g: 'vues', min: 25, soir: 0.8 },
  invalides: { n: 7, g: 'musees histoire', o: [10, 18], fetes: FETES3, p: () => [17, 17] },
  pantheon: { n: 7, g: 'histoire eglises', o: [10, 18], fetes: FETES3, p: (d) => (ete(d) ? [16, 16] : [13, 13]) },
  'place-des-vosges': { n: 7, g: 'flanerie histoire' },
  'palais-luxembourg': { n: 7, g: 'jardins flanerie famille', o: [8.25, 21], hiver: 16.75 },
  'pont-alexandre-iii': { n: 7, g: 'flanerie vues' },
  'place-concorde': { n: 6, g: 'histoire' },
  'tuileries-orangerie': { n: 7, g: 'musees jardins', o: [9, 18], f: [2], fetes: ['05-01', '12-25'], p: () => [12.5, 12.5] },
  'pont-neuf': { n: 6, g: 'flanerie histoire' },
  conciergerie: { n: 5, g: 'histoire', o: [9.5, 18], fetes: ['05-01', '12-25'], p: () => [13, 13] },
  'palais-royal': { n: 6, g: 'flanerie jardins', o: [8.5, 20.5] },
  'hotel-de-ville': { n: 5, g: 'histoire' },
  'grand-palais': { n: 5, g: 'musees', o: [9.5, 20], f: [1], fetes: ['05-01', '07-14', '12-25'] },
  'petit-palais': { n: 5, g: 'musees', o: [10, 18], f: [1], fetes: [...FETES3, '07-14'] },
  'saint-germain-des-pres': { n: 6, g: 'eglises flanerie', o: [8.5, 19.5] },
  'saint-sulpice': { n: 5, g: 'eglises', o: [8, 20] },
  'saint-eustache': { n: 5, g: 'eglises', o: [10, 19] },
  madeleine: { n: 4, g: 'eglises', o: [9.5, 19] },
  'moulin-rouge': { n: 5, g: 'flanerie' },
  'galeries-lafayette': { n: 6, g: 'vues flanerie', o: [10, 20.5], dimanche: 11, fetes: FETES3 },
  'bourse-commerce': { n: 5, g: 'musees moderne', o: [11, 19], f: [2], fetes: ['05-01'], p: () => [15, 15] },
  'colonne-vendome': { n: 4, g: 'flanerie' },
  'arc-carrousel': { n: 3, g: 'histoire' },
  'place-dauphine': { n: 4, g: 'flanerie' },
  'institut-de-france': { n: 3, g: 'histoire' },
  sorbonne: { n: 4, g: 'histoire flanerie', min: 20 },
  'arenes-lutece': { n: 4, g: 'histoire famille', o: [8, 20.5], hiver: 17.75 },
  'grande-mosquee': { n: 5, g: 'flanerie histoire', o: [9, 18], f: [5], p: () => [5, 5] },
  'jardin-des-plantes': { n: 6, g: 'jardins famille musees', o: [10, 18], f: [2], fetes: FETES3, p: () => [13, 13] },
  'institut-monde-arabe': { n: 5, g: 'musees moderne vues', o: [10, 18], f: [1], p: () => [10, 10] },
  'colonne-juillet': { n: 4, g: 'histoire' },
  'opera-bastille': { n: 2, g: 'moderne', min: 15 },
  pompidou: { n: 3, g: 'moderne', min: 25 },
  'canal-saint-martin': { n: 6, g: 'flanerie' },
  'pere-lachaise': { n: 6, g: 'flanerie jardins histoire', o: [9, 18], hiver: 17.5 },
  'buttes-chaumont': { n: 5, g: 'jardins vues famille', o: [7, 21], hiver: 19 },
  'parc-monceau': { n: 5, g: 'jardins famille', o: [7, 20] },
  'fondation-lv': { n: 6, g: 'musees moderne', f: [2], o: [11, 19], p: () => [18, 18] },
  'la-defense': { n: 5, g: 'moderne' },
  'geode-villette': { n: 5, g: 'famille moderne', o: [9.25, 18], f: [1], fetes: FETES3, p: () => [15, 15] },
  'denfert-catacombes': { n: 6, g: 'histoire', o: [9.75, 20.5], f: [1], p: () => [31, 31] },
  'chateau-de-vincennes': { n: 5, g: 'histoire famille', o: [10, 17], fetes: FETES3, p: () => [13, 13] },
  'bois-de-vincennes': { n: 3, g: 'jardins famille' },
  'bois-de-boulogne': { n: 3, g: 'jardins famille' },
  'bir-hakeim': { n: 5, g: 'vues flanerie moderne', soir: 0.5 },
  'bnf-mitterrand': { n: 3, g: 'moderne', f: [1], min: 40, fetes: FETES3 },
  'maison-radio': { n: 2, g: 'moderne' },
  'tour-saint-jacques': { n: 3, g: 'histoire' },
  'place-republique': { n: 2, g: 'flanerie' },
  'place-des-victoires': { n: 3, g: 'flanerie' },
  'palais-brongniart': { n: 2, g: 'histoire', min: 15 },
  'palais-bourbon': { n: 2, g: 'histoire', min: 15 },
  'palais-elysee': { n: 3, g: 'histoire', o: [10, 19], f: [0, 1], min: 45 },
  'place-chatelet': { n: 2, g: 'flanerie', min: 15 },
  'place-nation': { n: 1, g: 'flanerie' },
  'gare-de-lyon': { n: 2, g: 'moderne' },
  'gare-du-nord': { n: 1, g: 'moderne' },
  'observatoire-paris': { n: 0, g: 'histoire' },
  'tour-montparnasse': { n: 0, g: 'moderne', min: 15 },
};
/** Fermetures ponctuelles connues au 29 décembre 2026 : [du, au, français, anglais]. */
const ALERTES = {
  'tour-eiffel': ['2027-01-04', '2027-02-05', 'Sommet fermé jusqu’au 5 février, le 2e étage reste ouvert', 'Summit closed until February 5, the 2nd floor stays open'],
  'colonne-juillet': ['2026-12-01', '2027-01-31', 'Colonne fermée jusqu’à fin janvier, à voir de l’extérieur', 'Column closed until late January, exterior view only'],
  'tour-montparnasse': ['2026-03-31', '2030-12-31', 'Observatoire fermé pour plusieurs années de travaux', 'Observatory closed for several years of works'],
  pompidou: ['2025-09-01', '2030-01-01', 'Musée fermé pour travaux, à voir de l’extérieur', 'Museum closed for works, exterior view only'],
};

export const parId = new Map(MONUMENTS.map((m) => [m.id, m]));
const ete = (d) => d.slice(5, 7) >= '04' && d.slice(5, 7) <= '09';
const fiche = (id) => LIEUX[id] || { n: 0, g: '' };
export const dureeVisite = (id) => fiche(id).min || parId.get(id).visitMinutes || 45;
export const ajouteJours = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const jourSemaine = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay();

/** Heures d'ouverture du lieu ce jour-là : null s'il est fermé, [0, 24] s'il est en accès libre. */
export function ouverture(id, iso) {
  const l = fiche(id);
  const js = jourSemaine(iso);
  if (l.f?.includes(js) || l.fetes?.includes(iso.slice(5))) return null;
  if (!l.o) return [0, 24];
  const debut = js === 2 && l.mardi ? l.mardi : js === 0 && l.dimanche ? l.dimanche : l.o[0];
  return [debut, l.hiver && !ete(iso) ? l.hiver : l.o[1]];
}
export function alerte(id, iso, en) {
  const a = ALERTES[id];
  return a && iso >= a[0] && iso <= a[1] ? a[en ? 3 : 2] : null;
}
/** Prix adulte connu : [résident européen, autres visiteurs], ou null. */
export const prix = (id, iso) => fiche(id).p?.(iso) || null;

/** Trajet conseillé entre deux lieux : à pied, ou en métro quand la marche dépasse 25 minutes. */
export function trajet(a, b) {
  const p = parId.get(a).pos;
  const q = parId.get(b).pos;
  const m = Math.hypot(p.x - q.x, p.z - q.z) * DETOUR;
  const pied = Math.max(1, Math.round(m / 75));
  const metro = Math.round(12 + m / 420);
  return pied <= 25 || pied <= metro ? { mode: 'pied', minutes: pied, metres: m } : { mode: 'metro', minutes: metro, metres: m };
}

/** Horaires d'une journée, avec la pause déjeuner et les visites qui tombent hors des heures d'ouverture. */
export function horaires(ids, iso, depart) {
  let h = depart;
  let midi = null;
  const etapes = [];
  ids.forEach((id, i) => {
    const t = i ? trajet(ids[i - 1], id) : null;
    const pause = () => {
      const p = parId.get(ids[i - 1] || id).pos;
      const table = PARIS_LUNCH_SPOTS.map((s) => ({ s, d: Math.hypot(s.pos.x - p.x, s.pos.z - p.z) })).sort((a, b) => a.d - b.d)[0];
      midi = { avant: i, debut: h, fin: h + DEJEUNER / 60, table: table.d < 1300 ? table.s : null, minutes: Math.max(1, Math.round((table.d * DETOUR) / 75)) };
      h = midi.fin;
    };
    const duree = dureeVisite(id) / 60;
    // On déjeune avant la visite qui ferait manger trop tard
    if (!midi && i && depart <= 12.5 && h >= 11.5 && (h >= 12.25 || h + (t.minutes / 60) + duree > 13.75)) pause();
    if (t) h += t.minutes / 60;
    const o = ouverture(id, iso);
    let attente = 0;
    if (o && h < o[0] && o[0] - h <= 0.75) {
      attente = o[0] - h;
      h = o[0];
    }
    etapes.push({ id, trajet: t, debut: h, fin: h + duree, attente, ferme: !o, horsHeures: Boolean(o) && (h < o[0] - 0.01 || h + Math.min(duree, 0.5) > o[1] + 0.01) });
    h += duree;
  });
  return { etapes, midi, fin: h };
}

function cout(ids, iso, depart) {
  const j = horaires(ids, iso, depart);
  let c = (j.fin - depart) * 60;
  j.etapes.forEach((e, i) => {
    const t = e.trajet;
    if (t) c += t.minutes * 0.8;
    if (e.ferme) c += 900;
    if (e.horsHeures) c += 400;
    c -= (fiche(e.id).soir || 0) * 30 * (ids.length > 1 ? i / (ids.length - 1) : 0);
  });
  return c;
}

/** Meilleur ordre de visite : toutes les permutations jusqu'à six lieux, puis des échanges successifs. */
export function ordonne(ids, iso, depart) {
  let meilleur = [...ids];
  let c = cout(meilleur, iso, depart);
  const essaie = (l) => {
    const k = cout(l, iso, depart);
    if (k < c - 1e-6) {
      c = k;
      meilleur = [...l];
      return true;
    }
    return false;
  };
  if (ids.length <= 6) {
    const l = [...ids];
    const permute = (k) => {
      if (k === l.length) return void essaie(l);
      for (let i = k; i < l.length; i++) {
        [l[k], l[i]] = [l[i], l[k]];
        permute(k + 1);
        [l[k], l[i]] = [l[i], l[k]];
      }
    };
    permute(0);
  } else {
    for (let encore = true; encore; ) {
      encore = false;
      for (let i = 0; i < ids.length; i++) {
        for (let j = 0; j < ids.length; j++) {
          if (i === j) continue;
          const l = [...meilleur];
          l.splice(j, 0, ...l.splice(i, 1));
          if (essaie(l)) encore = true;
        }
      }
    }
  }
  return meilleur;
}

function note(id, gouts) {
  const l = fiche(id);
  const g = l.g.split(' ');
  const accords = gouts.filter((x) => g.includes(x)).length;
  return l.n + (accords ? 3.5 + (accords - 1) * 1.2 : gouts.length && l.n < 9 ? -2 : 0);
}
const proche = (id, ids) => Math.min(...ids.map((x) => trajet(x, id).minutes));

/** Lieux ouverts ce jour-là, du plus au moins intéressant pour compléter la journée. */
export function idees(jour, iso, gouts, pris) {
  return [...parId.keys()]
    .filter((id) => fiche(id).n > 0 && !pris.has(id) && ouverture(id, iso))
    .map((id) => ({ id, v: note(id, gouts) - (jour.length ? proche(id, jour) * 0.35 : 0) }))
    .sort((a, b) => b.v - a.v)
    .map((x) => x.id);
}

/** Compose le séjour : { debut, jours: [[id…]…], rythme, gouts, depart }. */
export function compose({ debut, nbJours, gouts, rythme }) {
  const r = RYTHMES[rythme];
  const pris = new Set();
  const jours = Array.from({ length: nbJours }, () => []);
  const date = (d) => ajouteJours(debut, d);
  const temps = (ids, d) => {
    const j = horaires(ids, date(d), r.depart);
    return (j.fin - r.depart) * 60 - (j.midi ? DEJEUNER : 0);
  };
  // 1. Un grand lieu par jour, en commençant par les jours où il y a le moins de choix
  const ancres = [...parId.keys()].filter((id) => fiche(id).n >= 5).sort((a, b) => note(b, gouts) - note(a, gouts));
  for (let d = 0; d < nbJours; d++) {
    const poses = jours.flat();
    const id = ancres
      .filter((x) => !pris.has(x) && ouverture(x, date(d)) && !(dureeVisite(x) > r.minutes * 0.6))
      .map((x) => ({ x, v: note(x, gouts) + (poses.length ? Math.min(4, proche(x, poses) * 0.12) : 0) }))
      .sort((a, b) => b.v - a.v)[0]?.x;
    if (!id) continue;
    jours[d].push(id);
    pris.add(id);
  }
  // 2. On complète chaque journée à tour de rôle, avec ce qui est proche et ouvert
  for (let tour = 1; tour < r.lieux + 2; tour++) {
    for (let d = 0; d < nbJours; d++) {
      const jour = jours[d];
      // Une journée encore creuse accepte deux lieux de plus, même un peu plus loin
      const creuse = jour.length > 0 && temps(jour, d) < r.minutes * 0.6;
      if (!jour.length || (jour.length >= r.lieux && !creuse)) continue;
      const eglises = jour.filter((id) => fiche(id).g.includes('eglises')).length;
      const longues = jour.filter((id) => dureeVisite(id) >= 90).length;
      const ici = idees(jour, date(d), gouts, pris)
        .map((id) => {
          const autre = Math.min(99, ...jours.filter((j, k) => k !== d && j.length).map((j) => proche(id, j)));
          let v = note(id, gouts) - proche(id, jour) * 0.35;
          if (autre < proche(id, jour) - 4) v -= 3; // un autre jour passe plus près
          if (eglises && fiche(id).g.includes('eglises') && !gouts.includes('eglises')) v -= 3 * eglises;
          if (longues && dureeVisite(id) >= 90) v -= 6;
          return { id, v };
        })
        .filter((x) => x.v > (creuse ? -3 : 0))
        .sort((a, b) => b.v - a.v)
        .slice(0, 12);
      for (const { id } of ici) {
        const essai = ordonne([...jour, id].slice(0, 7), date(d), r.depart);
        const j = horaires(essai, date(d), r.depart);
        if (temps(essai, d) > r.minutes || j.etapes.some((e) => e.horsHeures || e.ferme)) continue;
        jours[d] = essai;
        pris.add(id);
        break;
      }
    }
  }
  return { debut, jours, rythme, gouts: [...gouts], depart: r.depart };
}

/** Autre idée pour remplacer un lieu dans sa journée. */
export function remplace(sejour, d, i, refuses) {
  const iso = ajouteJours(sejour.debut, d);
  const reste = sejour.jours[d].filter((_, k) => k !== i);
  const pris = new Set([...sejour.jours.flat(), ...refuses]);
  return idees(reste, iso, sejour.gouts, pris)[0] || null;
}

/** Total des entrées par adulte : [résident européen, autres visiteurs]. */
export function budget(sejour) {
  return sejour.jours.reduce((s, j, d) => j.reduce((u, id) => {
    const p = prix(id, ajouteJours(sejour.debut, d));
    return p ? [u[0] + p[0], u[1] + p[1]] : u;
  }, s), [0, 0]);
}

/** Lien : #sejour=2027-01-15_n_930_louvre,orsay_tour-eiffel… (rythme et heure de départ compris). */
export function encode(s) {
  const g = s.gouts.map((x) => GOUTS.indexOf(x)).join('') || '-';
  return ['#sejour=' + s.debut, CODE_RYTHME[s.rythme], g, Math.round(s.depart * 10), ...s.jours.map((j) => j.join(',') || '-')].join('_');
}
export function decode(hash) {
  const m = /^#sejour=(\d{4}-\d\d-\d\d)_([dnp])_([0-7]+|-)_(\d{2,3})_([a-z0-9,_-]+)$/.exec(decodeURIComponent(hash || ''));
  if (!m || Number.isNaN(Date.parse(m[1]))) return null;
  const vus = new Set();
  const jours = m[5].split('_').slice(0, JOURS_MAX).map((j) => j.split(',').filter((id) => parId.has(id) && !vus.has(id) && vus.add(id)).slice(0, 9));
  if (!vus.size) return null;
  const depart = Math.max(7, Math.min(14, Number(m[4]) / 10));
  const rythme = Object.keys(CODE_RYTHME).find((r) => CODE_RYTHME[r] === m[2]);
  return { debut: m[1], jours, rythme, gouts: m[3] === '-' ? [] : [...m[3]].map((c) => GOUTS[c]).filter(Boolean), depart };
}

export function lienPlan(jour, metro = false) {
  const p = jour.map((id) => `${parId.get(id).lat},${parId.get(id).lon}`);
  const q = new URLSearchParams({ api: '1', origin: p[0], destination: p[p.length - 1], travelmode: metro ? 'transit' : 'walking' });
  if (p.length > 2) q.set('waypoints', p.slice(1, -1).join('|'));
  return `https://www.google.com/maps/dir/?${q}`;
}

/** Stations les plus proches de deux lieux, pour les trajets en métro. */
export function stations(a, b) {
  const s = (id) => {
    const m = getPracticalInfo(id)?.metro;
    return m ? `${m.station.split(' / ')[0]} (${m.lines.join(', ')})` : '';
  };
  return [s(a), s(b)];
}

/** Agenda au format iCalendar : une entrée par visite, à l'heure de Paris. */
export function agenda(s, textes) {
  const c = (x) => String(x).replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\n/g, '\\n');
  const h = (iso, x) => {
    const m = Math.round(x * 60);
    return `${iso.replace(/-/g, '')}T${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}00`;
  };
  const plie = (l) => {
    const parts = [];
    let r = '';
    for (const ch of l) {
      if (new TextEncoder().encode(r + ch).length > 72) {
        parts.push(r);
        r = ' ';
      }
      r += ch;
    }
    return [...parts, r].join('\r\n');
  };
  const cree = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paris 3D//Mon sejour//FR', 'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
    'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'END:STANDARD',
    'BEGIN:DAYLIGHT', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'END:DAYLIGHT', 'END:VTIMEZONE'];
  s.jours.forEach((jour, d) => {
    const iso = ajouteJours(s.debut, d);
    horaires(jour, iso, s.depart).etapes.forEach((e) => {
      const m = parId.get(e.id);
      const { nom, detail } = textes(e.id);
      L.push('BEGIN:VEVENT', `UID:${iso}-${e.id}@paris-3d`, `DTSTAMP:${cree}`, `DTSTART;TZID=Europe/Paris:${h(iso, e.debut)}`, `DTEND;TZID=Europe/Paris:${h(iso, Math.min(23.98, e.fin))}`,
        `SUMMARY:${c(nom)}`, `DESCRIPTION:${c(detail)}`, `LOCATION:${c(nom)}\\, Paris`, `GEO:${m.lat};${m.lon}`, 'END:VEVENT');
    });
  });
  L.push('END:VCALENDAR');
  return L.map(plie).join('\r\n') + '\r\n';
}
