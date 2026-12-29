import { getMonumentText, isEn } from './i18n.js';
import { getMonumentById } from './paris-data.js';

/** Anecdotes des sept monuments à visite complète, qui n'en ont pas dans leur fiche. */
const GRANDS = {
  'saint-eustache': ['Molière y fut baptisé en 1622, et la mère de Mozart y eut ses obsèques en 1778. Son grand orgue compte environ 8 000 tuyaux.', 'Molière was baptised here in 1622, and Mozart’s mother was given her funeral here in 1778. Its great organ has about 8,000 pipes.'],
  'tour-eiffel': ['Prévue pour vingt ans, elle fut sauvée par la radio : l’armée avait besoin de ses antennes. L’été, la chaleur la fait grandir de quelques centimètres.', 'Built to last twenty years, it was saved by radio: the army needed its aerials. In summer, the heat makes it a few centimetres taller.'],
  'arc-de-triomphe': ['La flamme du Soldat inconnu est ranimée chaque soir à 18h30 depuis 1923, même pendant l’Occupation.', 'The flame of the Unknown Soldier has been rekindled every evening at 6:30 PM since 1923, even during the Occupation.'],
  'palais-garnier': ['Il y a vraiment de l’eau sous l’Opéra : une grande cuve creusée pour stabiliser les fondations. Elle a inspiré le lac du Fantôme de l’Opéra.', 'There really is water under the Opera: a large tank dug to steady the foundations. It inspired the lake in The Phantom of the Opera.'],
  'notre-dame': ['Sur le parvis, une petite étoile de bronze marque le point zéro : c’est de là que se mesurent les distances des routes de France.', 'In front of the cathedral, a small bronze star marks point zero: road distances in France are measured from here.'],
  'sacre-coeur': ['Sa pierre de Château-Landon blanchit au contact de la pluie : la basilique se nettoie toute seule. Sa cloche, la Savoyarde, pèse près de 19 tonnes.', 'Its Château-Landon stone whitens when it rains, so the basilica cleans itself. Its bell, the Savoyarde, weighs almost 19 tonnes.'],
  pantheon: ['En 1851, Léon Foucault suspendit un pendule de 67 mètres sous la coupole pour montrer à tous que la Terre tourne.', 'In 1851, Léon Foucault hung a 67-metre pendulum beneath the dome to show everyone that the Earth turns.'],
};
/** Anecdote d'un lieu, dans la langue du site. */
export function anecdote(id) {
  const g = GRANDS[id];
  if (g) return g[isEn() ? 1 : 0];
  const m = getMonumentText(getMonumentById(id));
  return m.anecdote || m.summary;
}
