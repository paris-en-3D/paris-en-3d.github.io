import { initI18n, getLang, getMonumentText } from './i18n.js';
import { getPracticalInfo, RELU_LE } from './practical-info.js';
import { getConseils, tc } from './conseils.js?v=20261231a';
import * as P from './sejour-plan.js';
import { anecdote } from './anecdotes.js';
import { ts, soiree, dateLongue, dateSimple, heure, euros, nbJours } from './sejour-textes.js';

/** Carnet de voyage : le programme de « Mon séjour » en page légère, pour le téléphone et pour l'imprimante. */
const racine = document.getElementById('carnet');
const el = (balise, classe, ...enfants) => {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  e.append(...enfants.filter(Boolean));
  return e;
};
const lien = (classe, href, texte) => {
  const a = el('a', classe, texte);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
};
const images = [];

/** Conseils repliés à l'écran, ouverts à l'impression. */
function conseils(id) {
  const c = getConseils(id);
  if (!c) return null;
  const ligne = (ico, cle, texte) => el('p', '', `${ico} `, el('b', '', `${tc(cle)}${getLang() === 'en' ? ': ' : ' : '}`), texte);
  return el('details', 'conseils', el('summary', '', tc('titre')),
    ligne('🌅', 'm', c.moment),
    ligne('📷', 'f', c.photo),
    ligne('☔', 'p', c.pluie),
    ligne('♿', 'x', `${c.niveauTexte}. ${c.acces}`),
    el('p', 'gris', c.source));
}
window.addEventListener('beforeprint', () => document.querySelectorAll('.conseils').forEach((d) => (d.open = true)));

function etape(e, iso) {
  const m = getMonumentText(P.parId.get(e.id));
  const info = getPracticalInfo(e.id, getLang());
  const alerte = e.ferme ? ts('ferme') : e.horsHeures ? ts('heures', { o: P.ouverture(e.id, iso).map(heure).join(' – ') }) : P.alerte(e.id, iso, getLang() === 'en');
  const img = el('img');
  img.src = `./photos/jeu/${e.id}.jpg`;
  img.alt = '';
  images.push(new Promise((ok) => {
    img.onload = ok;
    img.onerror = () => {
      img.remove();
      ok();
    };
  }));
  return el('article', 'etape',
    el('div', 'heure', heure(e.debut)),
    el('div', 'corps',
      img,
      el('h3', '', m.name),
      el('p', 'gris', `${m.district} • ${P.dureeVisite(e.id)} min`),
      alerte && el('p', 'alerte', `⚠ ${alerte}`),
      info && el('p', '', `🕒 ${info.hours}`),
      info && el('p', '', `🎟️ ${info.price}`),
      info && el('p', '', `🚇 ${info.metro.station} (${info.metro.lines.join(', ')})`),
      el('p', 'savoir', el('b', '', `${ts('savoir')} : `), anecdote(e.id)),
      conseils(e.id),
      info?.ticketUrl && lien('bouton', info.ticketUrl, ts('officiel'))));
}

function jour(ids, d, s) {
  const iso = P.ajouteJours(s.debut, d);
  const h = P.horaires(ids, iso, s.depart);
  const bloc = el('section', 'jour', el('h2', '', el('span', '', ts('jour', { n: d + 1 })), dateLongue(iso)));
  if (!ids.length) bloc.append(el('p', '', ts('vide')));
  h.etapes.forEach((e, i) => {
    if (h.midi?.avant === i) {
      const t = h.midi.table;
      bloc.append(el('p', 'trajet midi', `🍽️ ${heure(h.midi.debut)} • ${ts('dejeuner')} ${t ? `: ${t.name} (${t.price}), ${ts('a', { m: h.midi.minutes })}` : ts('quartier')}`));
    }
    if (e.trajet) {
      const [a, b] = P.stations(ids[i - 1], e.id);
      bloc.append(el('p', 'trajet', `${e.trajet.mode === 'pied' ? '🚶' : '🚇'} ${ts(e.trajet.mode, { m: e.trajet.minutes })}${e.trajet.mode === 'metro' && a && b ? ` : ${a} → ${b}` : ''}`));
    }
    bloc.append(etape(e, iso));
  });
  if (ids.length > 1) bloc.append(lien('bouton plein', P.lienPlan(ids), ts('itineraire')));
  bloc.append(el('p', 'soir', el('b', '', `🌙 ${ts('soir')} : `), soiree(d).texte));
  return bloc;
}

await initI18n();
const s = P.decode(location.hash);
document.title = ts('carnet');
if (!s) {
  racine.append(el('p', '', ts('rien')), lien('bouton plein', './', ts('maquette')));
} else {
  const [a, b] = P.budget(s);
  const fin = P.ajouteJours(s.debut, s.jours.length - 1);
  const bouton = el('button', 'bouton', `🖨️ ${ts('imprimer')}`);
  bouton.onclick = () => window.print();
  racine.append(
    el('header', '', el('h1', '', ts('carnet')), el('p', '', ts('carnetSous', { d: s.jours.length > 1 ? `${dateSimple(s.debut)} – ${dateSimple(fin)}` : dateSimple(s.debut) })),
      el('p', 'gris', `${ts('resume', { j: nbJours(s.jours.length), l: s.jours.flat().length })} • ${ts('budget', { a: euros(a), b: b > a ? ts('horsUE', { b: euros(b) }) : '' })}`),
      el('div', 'outils', bouton, lien('bouton', `./?lang=${getLang()}${location.hash}`, ts('maquette')))),
    ...s.jours.map((j, d) => jour(j, d, s)),
    el('footer', 'gris', ts('relu', { d: dateSimple(RELU_LE) })));
  if (new URLSearchParams(location.search).has('imprimer')) Promise.race([Promise.all(images), new Promise((r) => setTimeout(r, 4000))]).then(() => window.print());
}
window.addEventListener('hashchange', () => location.reload());
