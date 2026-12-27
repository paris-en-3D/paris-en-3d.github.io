import { t, onLangChange } from './i18n.js';

const ICONES = { clair: '☀️', pluie: '🌧️', brume: '🌫️', neige: '❄️' };

/** Menu « Météo et sons » du bandeau supérieur. */
export function createAmbiancePanel({ meteo, sons, onOpen }) {
  const btn = document.getElementById('btn-ambiance');
  const panel = document.getElementById('ambiance-panel');
  const icon = document.getElementById('ambiance-icone');
  const choices = [...panel.querySelectorAll('[data-meteo]')];
  const btnSons = document.getElementById('btn-sons');
  const volume = document.getElementById('sons-volume');

  function setOpen(open) {
    if (open) {
      onOpen?.();
      const r = btn.getBoundingClientRect();
      panel.hidden = false;
      const w = panel.offsetWidth;
      panel.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
      panel.style.top = `${r.bottom + 14}px`;
    }
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  }

  function sync() {
    icon.textContent = ICONES[meteo.state.kind];
    choices.forEach((b) => {
      const active = b.dataset.meteo === meteo.state.kind;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    btnSons.classList.toggle('active', sons.state.on);
    btnSons.setAttribute('aria-pressed', String(sons.state.on));
    document.getElementById('sons-icone').textContent = sons.state.on ? '🔊' : '🔇';
    volume.value = sons.state.volume;
    volume.disabled = !sons.state.on;
    btn.title = t('weatherButton');
    btn.setAttribute('aria-label', btn.title);
  }

  btn.addEventListener('click', () => setOpen(panel.hidden));
  choices.forEach((b) => b.addEventListener('click', () => {
    meteo.setWeather(b.dataset.meteo);
    sync();
  }));
  btnSons.addEventListener('click', () => {
    sons.setOn(!sons.state.on);
    sync();
  });
  volume.addEventListener('input', () => sons.setVolume(Number(volume.value)));
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      btn.focus();
    }
  });
  onLangChange(sync);
  sync();
  return { setOpen, sync };
}
