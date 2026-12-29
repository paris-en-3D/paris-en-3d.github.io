import { isEn } from './i18n.js';

/** Textes français et anglais communs au planificateur de séjour et au carnet de voyage. */
const FR = {
  intro: 'Dis-moi quand tu viens et ce que tu aimes : je compose un programme jour par jour, quartier par quartier, en évitant les jours de fermeture.',
  arrivee: 'Premier jour', jours: 'Nombre de jours', gouts: 'Ce que j’aime', rythme: 'Mon rythme',
  doux: 'Tranquille', normal: 'Équilibré', dense: 'Bien rempli',
  musees: '🖼️ Musées', histoire: '👑 Histoire', eglises: '⛪ Églises', jardins: '🌳 Jardins', vues: '🌇 Belles vues', moderne: '🏙️ Paris moderne', flanerie: '☕ Flânerie', famille: '🎈 En famille',
  composer: 'Composer mon séjour', recomposer: 'Recomposer', confirme: 'Tes modifications seront perdues. Appuie encore pour confirmer.',
  jour: 'Jour {n}', depart: 'Départ', voir3d: 'Voir en 3D', plan: 'Plan ↗', ajouter: '＋ Ajouter un lieu…', pres: 'Tout près, ouvert ce jour-là', tous: 'Tous les lieux',
  actions: 'Modifier', tot: '↑ Plus tôt', tard: '↓ Plus tard', autre: '↻ Une autre idée', retirer: '✕ Retirer', vers: '→ Déplacer au jour {n}', ordre: 'Meilleur ordre',
  ferme: 'Fermé ce jour-là', heures: 'En dehors des heures d’ouverture ({o})', gratuit: 'Gratuit', libre: 'Accès libre',
  pied: 'À pied, {m} min', metro: 'Métro, environ {m} min', dejeuner: 'Déjeuner', quartier: 'dans le quartier', a: 'à {m} min',
  soir: 'Idée pour la soirée', essayer: 'Essayer en 3D', vide: 'Aucun lieu ce jour-là. Ajoutes-en un, ou garde ta journée libre.',
  budget: 'Entrées : environ {a} par adulte{b}', horsUE: ' ({b} si tu résides hors d’Europe)', resume: '{j} • {l} lieux',
  relu: 'Horaires et tarifs relus le {d} sur les sites officiels pour les principaux lieux. À confirmer avant de partir. Trajets estimés.',
  imprimer: 'Imprimer', telephone: 'Sur mon téléphone', agenda: 'Dans mon agenda', copier: 'Copier le lien', copie: 'Lien copié.', partager: 'Partager',
  qr: 'Scanne ce code avec ton téléphone : ton programme s’ouvre dans un carnet léger, avec les plans et les adresses.',
  qrLocal: 'Ce code mène à la version en ligne du site. Il marchera une fois cette nouveauté publiée.',
  carnet: 'Mon carnet de voyage', carnetSous: 'Paris, {d}', savoir: 'À savoir', officiel: 'Site officiel ↗', itineraire: 'Itinéraire du jour ↗', maquette: 'Voir Paris en 3D', rien: 'Ce lien ne contient pas de programme. Compose ton séjour dans Paris 3D, puis reviens ici.',
  fini: 'Programme prêt : {l} lieux en {j}.', un: '1 jour', plusieurs: '{n} jours', fin: 'Fin vers {h}',
};
const EN = {
  intro: 'Tell me when you are coming and what you like: I will build a day-by-day plan, one neighbourhood at a time, avoiding closing days.',
  arrivee: 'First day', jours: 'Number of days', gouts: 'What I like', rythme: 'My pace',
  doux: 'Relaxed', normal: 'Balanced', dense: 'Packed',
  musees: '🖼️ Museums', histoire: '👑 History', eglises: '⛪ Churches', jardins: '🌳 Gardens', vues: '🌇 Great views', moderne: '🏙️ Modern Paris', flanerie: '☕ Strolling', famille: '🎈 With kids',
  composer: 'Plan my trip', recomposer: 'Plan again', confirme: 'Your changes will be lost. Press again to confirm.',
  jour: 'Day {n}', depart: 'Start', voir3d: 'See in 3D', plan: 'Map ↗', ajouter: '＋ Add a place…', pres: 'Nearby, open that day', tous: 'All places',
  actions: 'Edit', tot: '↑ Earlier', tard: '↓ Later', autre: '↻ Another idea', retirer: '✕ Remove', vers: '→ Move to day {n}', ordre: 'Best order',
  ferme: 'Closed that day', heures: 'Outside opening hours ({o})', gratuit: 'Free', libre: 'Open access',
  pied: '{m} min walk', metro: 'Metro, about {m} min', dejeuner: 'Lunch', quartier: 'in the neighbourhood', a: '{m} min away',
  soir: 'Idea for the evening', essayer: 'Try it in 3D', vide: 'No place on this day. Add one, or keep the day free.',
  budget: 'Tickets: about {a} per adult{b}', horsUE: ' ({b} if you live outside Europe)', resume: '{j} • {l} places',
  relu: 'Hours and prices checked on {d} on official sites for the main places. Please confirm before you go. Travel times are estimates.',
  imprimer: 'Print', telephone: 'On my phone', agenda: 'Add to calendar', copier: 'Copy link', copie: 'Link copied.', partager: 'Share',
  qr: 'Scan this code with your phone: your plan opens in a light travel notebook, with maps and addresses.',
  qrLocal: 'This code leads to the online version of the site. It will work once this new feature is published.',
  carnet: 'My travel notebook', carnetSous: 'Paris, {d}', savoir: 'Good to know', officiel: 'Official site ↗', itineraire: 'Today’s route ↗', maquette: 'See Paris in 3D', rien: 'This link has no plan in it. Plan your trip in Paris 3D, then come back here.',
  fini: 'Plan ready: {l} places in {j}.', un: '1 day', plusieurs: '{n} days', fin: 'Ends around {h}',
};
export function ts(cle, vars = {}) {
  let s = (isEn() ? EN : FR)[cle] ?? cle;
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** Une idée par soirée. bouton : l'expérience du site qui en donne un avant-goût. */
const SOIREES = [
  ['La tour Eiffel scintille à chaque heure pile, une fois la nuit tombée. Le Trocadéro est le meilleur balcon.', 'The Eiffel Tower sparkles on the hour after dark. Trocadéro is the best balcony.'],
  ['Une croisière sur la Seine au coucher du soleil, quand les ponts s’allument.', 'A Seine cruise at sunset, as the bridges light up.', 'btn-cruise'],
  ['Montmartre à la tombée du jour, quand les groupes sont repartis et que la ville s’éclaire en contrebas.', 'Montmartre at dusk, once the crowds have left and the city lights up below.'],
  ['Un concert dans une église du centre : Saint-Eustache et la Sainte-Chapelle en accueillent régulièrement.', 'A concert in a central church: Saint-Eustache and Sainte-Chapelle host them regularly.'],
  ['Une balade à vélo sur les berges, de Bastille au pont de l’Alma.', 'A bike ride along the riverbanks, from Bastille to Pont de l’Alma.', 'btn-velo'],
  ['La cour du Louvre de nuit, avec la Pyramide éclairée et presque personne.', 'The Louvre courtyard at night, with the Pyramid lit up and hardly anyone around.'],
  ['Un dernier verre au bord du canal Saint-Martin, près des passerelles.', 'A last drink by the Canal Saint-Martin, near the footbridges.'],
];
export function soiree(d) {
  const s = SOIREES[d % SOIREES.length];
  return { texte: s[isEn() ? 1 : 0], bouton: s[2] || null };
}
const locale = () => (isEn() ? 'en-GB' : 'fr-FR');
const grand = (s) => s[0].toUpperCase() + s.slice(1);
export const dateLongue = (iso, annee = false) => grand(new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', ...(annee ? { year: 'numeric' } : {}) }));
export const dateSimple = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(locale(), { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
export const heure = (h) => {
  const m = Math.round((h * 60) / 5) * 5;
  const mm = String(m % 60).padStart(2, '0');
  return isEn() ? `${Math.floor(m / 60)}:${mm}` : `${Math.floor(m / 60)}h${mm}`;
};
export const euros = (n) => n.toLocaleString(locale(), { style: 'currency', currency: 'EUR', minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
export const nbJours = (n) => (n === 1 ? ts('un') : ts('plusieurs', { n }));
