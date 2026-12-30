import { isEn } from './i18n.js';

/**
 * ============================================================================
 * MINI-CARTE DE LA BALADE À VÉLO
 * Le fond (immeubles, rues, eau, squares) est dessiné une fois sur une toile plus grande
 * que la vue, puis seulement tourné et décalé : presque rien à calculer en roulant.
 * ============================================================================
 */

const ZOOM_MIN = 0.05; // pixels par mètre
const ZOOM_MAX = 2.4;
const CELL = 120;
const TAILLE = { petite: 230, grande: 560 };

const borne = (v, a, b) => Math.max(a, Math.min(b, v));

export function createMiniCarte({ canvas, terrain, network, lieux, onChoix, PREF = 'paris3d-velo-carte', depart = 0.62 }) {
  const ctx = canvas.getContext('2d');
  const fond = document.createElement('canvas');
  const fctx = fond.getContext('2d');
  const etat = { zoom: depart, vise: depart, grande: false, nord: false, cote: 0, dpr: 1 };
  try {
    const p = JSON.parse(localStorage.getItem(PREF) || 'null');
    if (p) Object.assign(etat, { zoom: borne(Number(p.zoom) || depart, ZOOM_MIN, ZOOM_MAX), nord: Boolean(p.nord) });
    etat.vise = etat.zoom;
  } catch {
    // Réglage illisible : valeurs par défaut
  }
  const base = { x: Infinity, z: 0, zoom: 0, version: -1, taille: 0 };
  let noms = [];
  let tour = 0;
  const vue = { x: 0, z: 0, rot: 0, cx: 0, cy: 0 };

  const garde = () => {
    try {
      localStorage.setItem(PREF, JSON.stringify({ zoom: etat.vise, nord: etat.nord }));
    } catch {
      // Navigation privée : le réglage vaut pour cette visite
    }
  };

  function dimensionne() {
    const max = Math.min(window.innerWidth - 28, window.innerHeight - 120);
    const cote = Math.round(etat.grande ? Math.min(TAILLE.grande, max) : Math.min(TAILLE.petite, window.innerWidth * 0.42));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cote === etat.cote && dpr === etat.dpr) return;
    Object.assign(etat, { cote, dpr });
    canvas.style.width = `${cote}px`;
    canvas.style.height = `${cote}px`;
    canvas.width = Math.round(cote * dpr);
    canvas.height = Math.round(cote * dpr);
    base.x = Infinity;
  }

  function aretesAutour(reseau, x, z, r) {
    const vues = new Set();
    for (let a = Math.floor((x - r) / CELL); a <= Math.floor((x + r) / CELL); a++) {
      for (let b = Math.floor((z - r) / CELL); b <= Math.floor((z + r) / CELL); b++) for (const e of reseau.grid.get(`${a},${b}`) || []) vues.add(e);
    }
    return vues;
  }

  function dessineFond(x, z, graphe) {
    const k = etat.zoom;
    const taille = Math.ceil(etat.cote * 1.9);
    const px = Math.round(taille * etat.dpr);
    if (fond.width !== px) {
      fond.width = px;
      fond.height = px;
    }
    Object.assign(base, { x, z, zoom: k, version: terrain.version, taille });
    const r = taille / 2 / k;
    const g = fctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#ddd6c8';
    g.fillRect(0, 0, px, px);
    g.setTransform(k * etat.dpr, 0, 0, k * etat.dpr, px / 2 - x * k * etat.dpr, px / 2 - z * k * etat.dpr);
    const trace = (anneaux) => {
      for (const a of anneaux) {
        g.moveTo(a[0], a[1]);
        for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]);
        g.closePath();
      }
    };
    const visible = (b) => b[0] < x + r && b[2] > x - r && b[1] < z + r && b[3] > z - r;

    g.fillStyle = '#8fbf7f';
    g.strokeStyle = '#8fbf7f';
    g.lineWidth = 0.4;
    for (const s of terrain.squares) {
      if (!s.tris || Math.hypot(s.x - x, s.z - z) > s.r + r * 1.5) continue;
      g.beginPath();
      for (let i = 0; i < s.tris.idx.length; i += 3) {
        const [a, b, c] = [s.tris.idx[i] * 2, s.tris.idx[i + 1] * 2, s.tris.idx[i + 2] * 2];
        const p = s.tris.pts;
        g.moveTo(p[a], p[a + 1]);
        g.lineTo(p[b], p[b + 1]);
        g.lineTo(p[c], p[c + 1]);
        g.closePath();
      }
      g.fill('nonzero');
      g.stroke();
    }
    g.fillStyle = '#86b7dc';
    g.beginPath();
    for (const p of terrain.eaux) if (visible(p.b)) trace(p.r);
    g.fill('evenodd');

    const ligne = (e) => {
      g.moveTo(e.pts[0], e.pts[1]);
      for (let i = 2; i < e.pts.length; i += 2) g.lineTo(e.pts[i], e.pts[i + 1]);
    };
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // Rues piétonnes et allées
    if (k > 0.28) {
      g.strokeStyle = '#f3e7c9';
      g.lineWidth = Math.max(3.6, 1.6 / k);
      g.beginPath();
      for (const e of aretesAutour(network.paths, x, z, r)) if (e.kind === 2 && !e.eau) ligne(e);
      g.stroke();
    }
    const parLargeur = new Map();
    for (const e of aretesAutour(network.roads, x, z, r)) {
      if (e.eau || (k < 0.12 && e.kind > 2)) continue;
      const w = Math.max(e.kind < 2 ? 3 / k : 1.8 / k, Math.min(24, Math.round(e.left + e.right)));
      const cle = `${w}|${e.kind < 2 ? 1 : 0}`;
      if (!parLargeur.has(cle)) parLargeur.set(cle, { w, axe: e.kind < 2, l: [] });
      parLargeur.get(cle).l.push(e);
    }
    const styles = [...parLargeur.values()].sort((a, b) => a.axe - b.axe);
    for (const contour of [true, false]) {
      for (const s of styles) {
        g.strokeStyle = contour ? '#a89e8c' : s.axe ? '#ffe39a' : '#ffffff';
        g.lineWidth = s.w + (contour ? 1.6 / k : 0);
        g.beginPath();
        s.l.forEach(ligne);
        g.stroke();
      }
    }
    if (k > 0.3) {
      g.fillStyle = '#bdb2a0';
      g.strokeStyle = '#9d917d';
      g.lineWidth = 0.7 / k;
      g.beginPath();
      for (const p of terrain.immeublesAutour(x, z, r)) if (visible(p.b)) trace(p.r);
      g.fill('evenodd');
      if (k > 0.55) g.stroke();
    }
    noms = graphe?.namedStreetsAround && k > 0.34 ? graphe.namedStreetsAround(x, z, r) : [];
  }

  const versEcran = (x, z) => {
    const c = Math.cos(vue.rot);
    const s = Math.sin(vue.rot);
    const dx = (x - vue.x) * etat.zoom;
    const dz = (z - vue.z) * etat.zoom;
    return [vue.cx + dx * c - dz * s, vue.cy + dx * s + dz * c];
  };

  function texte(t, x, y, angle, taille, couleur) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `600 ${taille}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeText(t, 0, 0);
    ctx.fillStyle = couleur;
    ctx.fillText(t, 0, 0);
    ctx.restore();
  }

  /** position : { x, z, yaw } ; trace : [x, z, …] déjà roulée ; route : [x, z, …] à suivre ; but : [x, z] */
  function dessine(position, { trace, route, but, graphe }) {
    dimensionne();
    etat.zoom += (etat.vise - etat.zoom) * 0.35;
    if (Math.abs(etat.vise - etat.zoom) < etat.vise * 0.01) etat.zoom = etat.vise;
    const { cote, dpr } = etat;
    const marge = (base.taille / 2 - cote * 0.72) / (base.zoom || 1);
    const change = base.zoom / etat.zoom;
    if (Math.hypot(position.x - base.x, position.z - base.z) > marge * 0.8 || (etat.zoom === etat.vise && etat.zoom !== base.zoom) || change > 1.35 || change < 0.74
      || base.version !== terrain.version || (graphe && !noms.length && etat.zoom > 0.34 && tour % 20 === 0)) dessineFond(position.x, position.z, graphe);
    tour++;
    const cap = Math.atan2(Math.cos(position.yaw), Math.sin(position.yaw));
    Object.assign(vue, { x: position.x, z: position.z, rot: etat.nord ? 0 : -Math.PI / 2 - cap, cx: cote / 2, cy: etat.nord ? cote / 2 : cote * 0.64 });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#ddd6c8';
    ctx.fillRect(0, 0, cote, cote);
    ctx.save();
    ctx.translate(vue.cx, vue.cy);
    ctx.rotate(vue.rot);
    const f = etat.zoom / base.zoom;
    ctx.scale(f, f);
    ctx.drawImage(fond, (base.x - position.x) * base.zoom - base.taille / 2, (base.z - position.z) * base.zoom - base.taille / 2, base.taille, base.taille);
    ctx.restore();

    const chemin = (pts, couleur, largeur, tirets) => {
      if (!pts || pts.length < 4) return;
      ctx.strokeStyle = couleur;
      ctx.lineWidth = largeur;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(tirets || []);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 2) {
        const [a, b] = versEcran(pts[i], pts[i + 1]);
        if (i) ctx.lineTo(a, b);
        else ctx.moveTo(a, b);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    };
    chemin(trace, 'rgba(214,92,46,0.75)', 3, [1, 6]);
    chemin(route, 'rgba(255,255,255,0.9)', 8);
    chemin(route, '#2f6fd6', 5);

    // Noms de rues, toujours lisibles à l'endroit
    const places = [];
    const libre = (x, y, l, h) => {
      if (places.some((p) => Math.abs(p[0] - x) < (p[2] + l) / 2 && Math.abs(p[1] - y) < (p[3] + h) / 2)) return false;
      places.push([x, y, l, h]);
      return true;
    };
    const police = etat.grande ? 12 : 10.5;
    places.push([vue.cx, vue.cy, 26, 26]);
    const dedans = (x, y, m) => x > m && y > m && x < cote - m && y < cote - m;
    for (const l of lieux) {
      if (etat.zoom < 0.12 && l[2] < 60) continue;
      const [x, y] = versEcran(l[0], l[1]);
      if (!dedans(x, y, 4)) continue;
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#b8860b';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      const nom = l[isEn() ? 5 : 3];
      if (etat.zoom > (etat.grande ? (l[2] >= 60 ? 0.09 : 0.5) : 0.9) && libre(x, y - 11, nom.length * police * 0.56, 14)) texte(nom, x, y - 11, 0, police, '#7a5200');
    }
    for (const n of noms) {
      const [x, y] = versEcran(n.x, n.z);
      if (!dedans(x, y, 12)) continue;
      let a = n.angle + vue.rot;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      if (a > Math.PI / 2) a -= Math.PI;
      else if (a < -Math.PI / 2) a += Math.PI;
      const l = n.name.length * police * 0.54;
      if (n.long * etat.zoom < l * 0.6) continue;
      if (libre(x, y, Math.abs(Math.cos(a)) * l + 12, Math.abs(Math.sin(a)) * l + 12)) texte(n.name, x, y, a, police, '#3b3a38');
    }

    if (but) {
      const [x, y] = versEcran(but[0], but[1]);
      const bx = borne(x, 10, cote - 10);
      const by = borne(y, 10, cote - 10);
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#d63a2f';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }

    // Le vélo
    ctx.save();
    ctx.translate(vue.cx, vue.cy);
    ctx.rotate(cap + vue.rot + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(8.5, 9);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-8.5, 9);
    ctx.closePath();
    ctx.fillStyle = '#1f6f52';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fill();
    ctx.restore();

    // Rose des vents et échelle
    ctx.save();
    ctx.translate(20, 20);
    ctx.fillStyle = 'rgba(20,24,33,0.78)';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(vue.rot);
    ctx.fillStyle = '#ff7a5c';
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(3.5, -4);
    ctx.lineTo(-3.5, -4);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', 0, 2);
    ctx.restore();
    const metres = [20, 50, 100, 200, 500, 1000, 2000].find((m) => m * etat.zoom > 38) || 2000;
    ctx.fillStyle = 'rgba(20,24,33,0.85)';
    ctx.fillRect(10, cote - 12, metres * etat.zoom, 3);
    texte(metres < 1000 ? `${metres} m` : `${metres / 1000} km`, 10 + (metres * etat.zoom) / 2, cote - 21, 0, 10, '#1c2130');
  }

  function zoome(facteur) {
    etat.vise = borne(etat.vise * facteur, ZOOM_MIN, ZOOM_MAX);
    garde();
  }
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoome(e.deltaY < 0 ? 1.25 : 0.8);
  }, { passive: false });
  canvas.addEventListener('click', (e) => {
    const b = canvas.getBoundingClientRect();
    const dx = (e.clientX - b.left - vue.cx) / etat.zoom;
    const dy = (e.clientY - b.top - vue.cy) / etat.zoom;
    const c = Math.cos(-vue.rot);
    const s = Math.sin(-vue.rot);
    onChoix(vue.x + dx * c - dy * s, vue.z + dx * s + dy * c);
  });

  return {
    etat, dessine, zoome, versEcran,
    bascule: () => { etat.grande = !etat.grande; },
    oriente: () => {
      etat.nord = !etat.nord;
      garde();
    },
  };
}
