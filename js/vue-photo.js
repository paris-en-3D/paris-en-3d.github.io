import * as THREE from 'three';
import { getParisElevation } from './paris-data.js';
import { onLangChange } from './i18n.js';
import { getConseils, tc } from './conseils.js?v=20261231a';

/**
 * « Voir ce point de vue » : place la caméra là où le conseil photo le propose, à la bonne heure.
 * Un bandeau rappelle le conseil et ramène au lieu ; l'heure d'avant est alors rétablie.
 */
export function createPhotoViewpoint({ controller, lighting, tour, metro, ui, onSyncSunUI, onRetour, occupe }) {
  const bandeau = document.createElement('div');
  bandeau.className = 'vue-photo glass-panel';
  bandeau.hidden = true;
  const texte = document.createElement('p');
  texte.setAttribute('role', 'status');
  const retour = document.createElement('button');
  retour.type = 'button';
  retour.className = 'practical-cta-link';
  bandeau.append(texte, retour);
  document.body.append(bandeau);

  let actif = null;
  let veille = 0;
  const ecrit = () => {
    if (!actif) return;
    texte.textContent = `📷 ${getConseils(actif.id).photo}`;
    retour.textContent = tc('quitter');
  };

  function quitte() {
    if (!actif) return;
    const { heure, posee, reperes, stations } = actif;
    actif = null;
    clearInterval(veille);
    bandeau.hidden = true;
    document.body.classList.remove('vue-photo-active');
    tour.setMarkersVisible(reperes);
    metro.setVisible(stations);
    // L'heure n'est rétablie que si la personne ne l'a pas changée entre-temps
    if (Math.abs(lighting.state.hour - posee) < 0.01) {
      lighting.setTimeOfDay(heure);
      onSyncSunUI();
    }
  }

  function montre(id) {
    const v = getConseils(id)?.vue;
    if (!v) return;
    quitte();
    const [x, z, h, cx, cz, ch, heure] = v;
    actif = { id, heure: lighting.state.hour, posee: heure, reperes: tour.state.markersVisible, stations: metro.state.visible };
    tour.stopAutoTour();
    if (ui.poiCard?.open) ui.poiCard.close();
    ui.sidebar.classList.add('collapsed');
    ui.btnToggleSidebar.setAttribute('aria-expanded', 'false');
    tour.setMarkersVisible(false);
    metro.setVisible(false);
    lighting.state.isPlaying = false;
    lighting.setTimeOfDay(heure);
    actif.posee = lighting.state.hour;
    onSyncSunUI();
    controller.flyArcTo(
      new THREE.Vector3(x, getParisElevation(x, z) + h, z),
      new THREE.Vector3(cx, getParisElevation(cx, cz) + ch, cz),
    );
    ecrit();
    bandeau.hidden = false;
    document.body.classList.add('vue-photo-active');
    veille = setInterval(() => occupe() && quitte(), 400);
  }

  retour.addEventListener('click', () => {
    const { id } = actif;
    quitte();
    onRetour(id);
  });
  onLangChange(ecrit);
  return { montre, quitte, get actif() { return actif?.id ?? null; } };
}
