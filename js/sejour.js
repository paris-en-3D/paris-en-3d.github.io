import { getMonumentText, onLangChange, getLang } from './i18n.js';
import { getPracticalInfo, RELU_LE } from './practical-info.js';
import { findBestMetroAlternative } from './metro-layer.js';
import * as P from './sejour-plan.js';
import { ts, soiree, dateLongue, dateSimple, heure, euros, nbJours } from './sejour-textes.js';

/**
 * ============================================================================
 * MON SÉJOUR À PARIS : l'onglet du planificateur. Le programme se modifie lieu
 * par lieu, se regarde en 3D jour par jour, puis s'imprime ou part sur le
 * téléphone (carnet.html, page légère sans la ville en 3D).
 * ============================================================================
 */
const CLE = 'paris3d-sejour';
const SITE_PUBLIC = 'https://paris-en-3d.github.io/';
const enLocal = () => /^(localhost|127\.|\[::1\]|192\.168\.|10\.)/.test(location.hostname) || location.protocol === 'file:';

function el(balise, attrs = {}, ...enfants) {
  const e = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...enfants.filter((x) => x != null && x !== false));
  return e;
}
const bouton = (classe, texte, action, attrs = {}) => el('button', { type: 'button', class: classe, onclick: action, ...attrs }, texte);

export function createSejour({ racine, onVoir, onLieu, onAnnonce, onEssai }) {
  const demain = () => {
    const d = new Date(Date.now() + 14 * 864e5);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const choix = { debut: demain(), nbJours: 3, gouts: [], rythme: 'normal' };
  let sejour = null;
  let modifie = false;
  let confirme = false;
  let refuses = new Set();
  let vu = -1;
  let telephone = false;

  function garde() {
    try {
      if (sejour) localStorage.setItem(CLE, P.encode(sejour));
    } catch {
      // Navigation privée : le programme n'est pas gardé
    }
  }
  function ouvre(s) {
    sejour = s;
    Object.assign(choix, { debut: s.debut, nbJours: s.jours.length, gouts: [...s.gouts], rythme: s.rythme });
  }
  try {
    const s = P.decode(localStorage.getItem(CLE));
    if (s) ouvre(s);
  } catch {
    // Rien d'enregistré
  }

  const nom = (id) => getMonumentText(P.parId.get(id)).shortName;
  const date = (d) => P.ajouteJours(sejour.debut, d);

  // --- Réglages ---
  function reglages() {
    const jours = el('div', { class: 'sejour-puces', role: 'group', 'aria-label': ts('jours') });
    for (let n = 1; n <= P.JOURS_MAX; n++) jours.append(puce(String(n), choix.nbJours === n, () => (choix.nbJours = n), nbJours(n)));
    const gouts = el('div', { class: 'sejour-puces', role: 'group', 'aria-label': ts('gouts') });
    P.GOUTS.forEach((g) => gouts.append(puce(ts(g), choix.gouts.includes(g), () => (choix.gouts = choix.gouts.includes(g) ? choix.gouts.filter((x) => x !== g) : [...choix.gouts, g]))));
    const rythme = el('div', { class: 'sejour-puces', role: 'group', 'aria-label': ts('rythme') });
    Object.keys(P.RYTHMES).forEach((r) => rythme.append(puce(ts(r), choix.rythme === r, () => (choix.rythme = r))));
    return el('div', { class: 'sejour-reglages' },
      el('label', { class: 'sejour-ligne' }, el('span', {}, ts('arrivee')), el('input', {
        type: 'date', class: 'sejour-date', value: choix.debut, onchange: (e) => {
          if (!e.target.value) return;
          choix.debut = e.target.value;
          // Changer la date garde le programme : seuls les jours de fermeture sont revus
          if (sejour) change(() => (sejour.debut = choix.debut));
        },
      })),
      el('div', { class: 'sejour-ligne' }, el('span', {}, ts('jours')), jours),
      el('div', { class: 'sejour-bloc' }, el('span', {}, ts('gouts')), gouts),
      el('div', { class: 'sejour-ligne' }, el('span', {}, ts('rythme')), rythme),
      bouton('nav-btn primary sejour-composer', ts(sejour ? 'recomposer' : 'composer'), compose),
      confirme ? el('p', { class: 'sejour-alerte' }, ts('confirme')) : null);
  }
  function puce(texte, actif, action, label) {
    return bouton(`sejour-puce${actif ? ' active' : ''}`, texte, (e) => {
      const i = [...racine.querySelectorAll('.sejour-puce')].indexOf(e.currentTarget);
      action();
      affiche();
      racine.querySelectorAll('.sejour-puce')[i]?.focus({ preventScroll: true });
    }, { 'aria-pressed': String(actif), 'aria-label': label });
  }

  function compose() {
    if (sejour && modifie && !confirme) {
      confirme = true;
      affiche();
      return;
    }
    confirme = false;
    modifie = false;
    refuses = new Set();
    vu = -1;
    sejour = P.compose(choix);
    garde();
    affiche();
    onAnnonce(ts('fini', { l: sejour.jours.flat().length, j: nbJours(sejour.jours.length) }));
    racine.querySelector('.sejour-programme')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }
  function change(action) {
    action();
    modifie = true;
    confirme = false;
    vu = -1;
    garde();
    affiche();
  }

  // --- Programme ---
  function carteEtape(d, i, e) {
    const iso = date(d);
    const info = getPracticalInfo(e.id, getLang());
    const p = P.prix(e.id, iso);
    const alerte = e.ferme ? ts('ferme') : e.horsHeures ? ts('heures', { o: P.ouverture(e.id, iso).map(heure).join(' – ') }) : null;
    const note = P.alerte(e.id, iso, getLang() === 'en');
    const select = el('select', { class: 'sejour-actions', 'aria-label': `${ts('actions')} : ${nom(e.id)}`, onchange: (ev) => agit(d, i, ev.target.value) },
      el('option', { value: '' }, '⋯'),
      i > 0 && el('option', { value: 'tot' }, ts('tot')),
      i < sejour.jours[d].length - 1 && el('option', { value: 'tard' }, ts('tard')),
      el('option', { value: 'autre' }, ts('autre')),
      ...sejour.jours.map((_, k) => k !== d && el('option', { value: `j${k}` }, ts('vers', { n: k + 1 }))),
      el('option', { value: 'retirer' }, ts('retirer')));
    return el('li', { class: `sejour-etape${e.ferme || e.horsHeures ? ' souci' : ''}` },
      el('span', { class: 'sejour-heure' }, heure(e.debut)),
      el('div', { class: 'sejour-lieu' },
        bouton('sejour-nom', nom(e.id), () => onLieu(e.id)),
        el('small', {}, `${p ? euros(p[0]) + (p[1] !== p[0] ? ` / ${euros(p[1])}` : '') : info?.isFree ? ts('gratuit') : ''}${p || info?.isFree ? ' • ' : ''}${P.dureeVisite(e.id)} min`),
        alerte && el('small', { class: 'sejour-alerte' }, `⚠ ${alerte}`),
        note && el('small', { class: 'sejour-alerte' }, `⚠ ${note}`)),
      select);
  }
  function carteTrajet(e, avant) {
    const { mode, minutes } = e.trajet;
    let texte = ts(mode, { m: minutes });
    if (mode === 'metro') {
      const m = findBestMetroAlternative(P.parId.get(avant).pos, P.parId.get(e.id).pos, 99);
      if (m) texte = `${ts('metro', { m: m.totalMin })}${getLang() === 'en' ? '' : ' '}: ${m.dep.name} (${m.depLine}${m.isDirect ? '' : ` → ${m.arrLine}`}) → ${m.arr.name}`;
    }
    return el('li', { class: `sejour-trajet ${mode}` }, `${mode === 'pied' ? '🚶' : '🚇'} ${texte}`);
  }
  function carteJour(jour, d) {
    const iso = date(d);
    const h = P.horaires(jour, iso, sejour.depart);
    const liste = el('ol', { class: 'sejour-etapes' });
    h.etapes.forEach((e, i) => {
      if (h.midi?.avant === i) {
        const s = h.midi.table;
        liste.append(el('li', { class: 'sejour-midi' }, `🍽️ ${heure(h.midi.debut)} • ${ts('dejeuner')}${s ? `${getLang() === 'en' ? '' : ' '}: ${s.name} (${s.price}), ${ts('a', { m: h.midi.minutes })}` : ` ${ts('quartier')}`}`));
      }
      if (e.trajet) liste.append(carteTrajet(e, h.etapes[i - 1].id));
      liste.append(carteEtape(d, i, e));
    });
    const pris = new Set(sejour.jours.flat());
    const pres = P.idees(jour, iso, sejour.gouts, pris).slice(0, 8);
    const option = (id) => el('option', { value: id }, nom(id));
    const ajout = el('select', { class: 'sejour-ajout', 'aria-label': ts('ajouter'), onchange: (e) => e.target.value && change(() => sejour.jours[d].push(e.target.value)) },
      el('option', { value: '' }, ts('ajouter')),
      el('optgroup', { label: ts('pres') }, ...pres.map(option)),
      el('optgroup', { label: ts('tous') }, ...[...P.parId.keys()].filter((id) => !pris.has(id)).sort((a, b) => nom(a).localeCompare(nom(b))).map(option)));
    const soir = soiree(d);
    return el('section', { class: `sejour-jour${vu === d ? ' vu' : ''}` },
      el('header', {},
        el('h3', {}, `${ts('jour', { n: d + 1 })}`, el('span', {}, dateLongue(iso))),
        jour.length > 1 && bouton('chip-btn', ts('voir3d'), () => {
          vu = d;
          racine.querySelectorAll('.sejour-jour').forEach((c, k) => c.classList.toggle('vu', k === d));
          onVoir(jour, sejour.depart);
        })),
      jour.length ? liste : el('p', { class: 'itinerary-intro' }, ts('vide')),
      el('div', { class: 'sejour-pied' }, ajout,
        jour.length > 2 && bouton('sejour-lien', ts('ordre'), () => change(() => (sejour.jours[d] = P.ordonne(jour, iso, sejour.depart)))),
        jour.length > 1 && el('a', { class: 'sejour-lien', target: '_blank', rel: 'noopener noreferrer', href: P.lienPlan(jour) }, ts('plan'))),
      el('p', { class: 'sejour-soir' }, el('b', {}, `🌙 ${ts('soir')} : `), soir.texte, ' ', soir.bouton && bouton('sejour-lien', ts('essayer'), () => onEssai(soir.bouton))));
  }
  function agit(d, i, quoi) {
    const j = sejour.jours[d];
    if (!quoi) return;
    change(() => {
      if (quoi === 'tot') [j[i - 1], j[i]] = [j[i], j[i - 1]];
      else if (quoi === 'tard') [j[i + 1], j[i]] = [j[i], j[i + 1]];
      else if (quoi === 'retirer') refuses.add(j.splice(i, 1)[0]);
      else if (quoi === 'autre') {
        refuses.add(j[i]);
        const id = P.remplace(sejour, d, i, refuses);
        if (id) j[i] = id;
      } else {
        const k = Number(quoi.slice(1));
        sejour.jours[k] = P.ordonne([...sejour.jours[k], ...j.splice(i, 1)], date(k), sejour.depart);
      }
    });
  }

  // --- Emporter ---
  const adresse = (public_) => {
    const base = public_ && enLocal() ? SITE_PUBLIC : new URL('./', location.href).href.split(/[?#]/)[0];
    return `${base}carnet.html?lang=${getLang()}${P.encode(sejour)}`;
  };
  function telecharge() {
    const ics = P.agenda(sejour, (id) => {
      const info = getPracticalInfo(id, getLang());
      return { nom: getMonumentText(P.parId.get(id)).name, detail: info ? `${info.hours}\n${info.price}\n${info.ticketUrl}` : '' };
    });
    const a = el('a', { href: URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })), download: `paris-${sejour.debut}.ics` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function code(zone) {
    const { qrcode } = await import('./qrcode.js');
    const q = qrcode(0, 'L');
    q.addData(adresse(true));
    q.make();
    const n = q.getModuleCount();
    const c = el('canvas', { width: (n + 8) * 4, height: (n + 8) * 4, role: 'img', 'aria-label': ts('telephone') });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#10141c';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * 4, (y + 4) * 4, 4, 4);
    zone.prepend(c);
  }
  function emporter() {
    const boite = el('div', { class: 'sejour-emporter' },
      bouton('nav-btn', `🖨️ ${ts('imprimer')}`, () => window.open(adresse(false).replace('#', '&imprimer=1#'), '_blank')),
      bouton('nav-btn', `📱 ${ts('telephone')}`, () => {
        telephone = !telephone;
        affiche();
        racine.querySelector('.sejour-telephone')?.scrollIntoView({ block: 'nearest' });
      }, { 'aria-expanded': String(telephone) }),
      bouton('nav-btn', `📅 ${ts('agenda')}`, telecharge));
    if (!telephone) return boite;
    const zone = el('div', { class: 'sejour-telephone' }, el('p', {}, ts('qr')), enLocal() && el('p', { class: 'sejour-alerte' }, ts('qrLocal')),
      navigator.share && bouton('nav-btn', ts('partager'), () => navigator.share({ title: ts('carnet'), url: adresse(true) }).catch(() => {})),
      bouton('nav-btn', ts('copier'), async () => {
        try {
          await navigator.clipboard.writeText(adresse(true));
          onAnnonce(ts('copie'));
        } catch {
          onAnnonce(adresse(true));
        }
      }));
    code(zone);
    return el('div', {}, boite, zone);
  }

  function affiche() {
    if (!racine) return;
    const boite = racine.closest('.itinerary-scroll');
    const haut = boite?.scrollTop;
    const enfants = [el('p', { class: 'itinerary-intro' }, ts('intro')), reglages()];
    if (sejour) {
      const [a, b] = P.budget(sejour);
      const depart = el('select', { class: 'sejour-actions', 'aria-label': ts('depart'), onchange: (e) => change(() => (sejour.depart = Number(e.target.value))) },
        ...[8, 8.5, 9, 9.5, 10, 10.5, 11].map((h) => el('option', { value: h, selected: Math.abs(h - sejour.depart) < 0.01 }, `${ts('depart')} ${heure(h)}`)));
      enfants.push(
        el('div', { class: 'sejour-programme' },
          el('p', { class: 'sejour-resume' }, el('strong', {}, ts('resume', { j: nbJours(sejour.jours.length), l: sejour.jours.flat().length })), depart),
          el('p', { class: 'itinerary-intro' }, ts('budget', { a: euros(a), b: b > a ? ts('horsUE', { b: euros(b) }) : '' }))),
        ...sejour.jours.map(carteJour), emporter(),
        el('p', { class: 'itinerary-intro sejour-relu' }, ts('relu', { d: dateSimple(RELU_LE) })));
    }
    racine.replaceChildren(...enfants);
    if (boite) boite.scrollTop = haut;
  }
  onLangChange(affiche);

  /** Programme reçu par un lien #sejour=… */
  function restaure(hash) {
    const s = P.decode(hash);
    if (!s) return false;
    ouvre(s);
    garde();
    affiche();
    return true;
  }
  return { affiche, restaure, compose, choix, get sejour() { return sejour; }, adresse };
}
