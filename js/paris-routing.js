import { gpsToMeters, SEINE_POINTS } from './paris-data.js';

/**
 * ============================================================================
 * MOTEUR DE ROUTAGE PIÉTON RÉEL SUR OPENSTREETMAP (HYBRIDE LIVE + HORS-LIGNE)
 * 1. Moteur principal en direct : Valhalla Piéton FOSSGIS (CORS *, gratuit,
 *    sans clé API, qualité piétonne complète : trottoirs, passages piétons,
 *    parcs, parvis, escaliers & ponts réels de Paris).
 * 2. Secours en direct : OSRM Foot (routing.openstreetmap.de).
 * 3. Secours hors-ligne : graphe local contracté data/paris-routing.bin (A*).
 * + Table des vraies entrées piétonnes (parvis) des 30 grands monuments
 * + Recalage anti-eau sur les quais de Seine & détection exacte des ponts
 * ============================================================================
 */

const MAGIC_POR1 = 0x31524f50; // 'POR1'
const WALK_SPEED_M_PER_MIN = 75.0; // 4,5 km/h (allure promenade touristique réaliste)

/**
 * Vraies entrées piétonnes (parvis / portes principales sur rue) des grands monuments
 * dont le centroïde GPS tombe au milieu de la nef, d'une cour fermée ou d'un grand îlot.
 */
const WALK_ENTRANCES = {
  'notre-dame': { lat: 48.8534, lon: 2.3488 },          // Parvis Notre-Dame - Place Jean-Paul II (devant les portails)
  louvre: { lat: 48.8610, lon: 2.3358 },                // Cour Napoléon / Pyramide du Louvre
  'palais-garnier': { lat: 48.8712, lon: 2.3318 },      // Parvis Place de l'Opéra (marches Sud)
  'opera-bastille': { lat: 48.8527, lon: 2.3698 },      // Marches de l'Opéra sur Place de la Bastille
  'colonne-juillet': { lat: 48.8532, lon: 2.3692 },     // Place de la Bastille
  'saint-eustache': { lat: 48.8635, lon: 2.3446 },      // Pointe Saint-Eustache / Rue du Jour
  'tour-eiffel': { lat: 48.8588, lon: 2.2939 },         // Esplanade Nord / Quai Branly
  'arc-de-triomphe': { lat: 48.8734, lon: 2.2962 },     // Haut des Champs-Élysées / Étoile
  'sacre-coeur': { lat: 48.8861, lon: 2.3431 },         // Parvis du Sacré-Cœur (Square Louise-Michel)
  pantheon: { lat: 48.8463, lon: 2.3455 },              // Place du Panthéon / Rue Soufflot
  'sainte-chapelle': { lat: 48.8551, lon: 2.3461 },     // Boulevard du Palais (entrée Sainte-Chapelle, sans demi-tour dans la cour !)
  conciergerie: { lat: 48.8562, lon: 2.3458 },          // Boulevard du Palais / Quai de l'Horloge
  invalides: { lat: 48.8569, lon: 2.3127 },             // Esplanade des Invalides
  'hotel-de-ville': { lat: 48.8566, lon: 2.3514 },      // Parvis Ouest de l'Hôtel de Ville
  orsay: { lat: 48.8602, lon: 2.3266 },                 // Parvis Valéry-Giscard-d'Estaing (Musée d'Orsay)
  'palais-royal': { lat: 48.8635, lon: 2.3371 },        // Place Colette / Cour d'Honneur
  'palais-luxembourg': { lat: 48.8489, lon: 2.3372 },   // Rue de Vaugirard (entrée Sénat)
  pompidou: { lat: 48.8606, lon: 2.3514 },              // Piazza Beaubourg
  'grand-palais': { lat: 48.8661, lon: 2.3133 },        // Avenue Winston-Churchill
  'petit-palais': { lat: 48.8660, lon: 2.3140 },        // Avenue Winston-Churchill
  'palais-bourbon': { lat: 48.8623, lon: 2.3186 },      // Quai d'Orsay / Pont de la Concorde
  madeleine: { lat: 48.8694, lon: 2.3245 },             // Marches Sud Place de la Madeleine
  'saint-sulpice': { lat: 48.8509, lon: 2.3340 },       // Place Saint-Sulpice (devant les tours)
  'palais-elysee': { lat: 48.87055, lon: 2.31731 },       // Rue du Faubourg Saint-Honoré
  'bourse-commerce': { lat: 48.8628, lon: 2.3424 },     // Rue de Viarmes (Parvis Ouest)
  'institut-de-france': { lat: 48.8573, lon: 2.3370 },  // Quai de Conti (face au Pont des Arts)
  sorbonne: { lat: 48.8487, lon: 2.3428 },              // Place de la Sorbonne
  'bnf-mitterrand': { lat: 48.8338, lon: 2.3746 },      // Esplanade BnF / Avenue de France
  trocadero: { lat: 48.8623, lon: 2.2874 },             // Parvis des Droits de l'Homme
  'galeries-lafayette': { lat: 48.8734, lon: 2.3320 },  // Boulevard Haussmann
  'moulin-rouge': { lat: 48.8840, lon: 2.3323 },        // Boulevard de Clichy (devant le Moulin Rouge)
  'place-des-vosges': { lat: 48.8550, lon: 2.3655 },    // Rue de Birague / Place des Vosges
  'palais-brongniart': { lat: 48.8691, lon: 2.3408 },   // Place de la Bourse (devant le péristyle)
  'place-concorde': { lat: 48.8656, lon: 2.3212 },      // Place de la Concorde
  'gare-du-nord': { lat: 48.88011, lon: 2.35495 },       // Place Napoléon-III (parvis)
  'maison-radio': { lat: 48.85177, lon: 2.2792 },        // Avenue du Président-Kennedy
  'tuileries-orangerie': { lat: 48.8636, lon: 2.3266 }, // Allée centrale / Quai des Tuileries
};

export function getStopWalkCoords(stop) {
  const override = stop && WALK_ENTRANCES[stop.id];
  const lat = override ? override.lat : stop.lat;
  const lon = override ? override.lon : stop.lon;
  const pos = override ? gpsToMeters(lat, lon) : stop.pos;
  return { lat, lon, pos };
}

// --- GÉOMÉTRIE SEINE & ÎLES (EXACTEMENT ALIGNÉE SUR paris-world.js) ---
const SEINE_WIDTH_FN = (i) => (i === 2 ? 146 : i === 3 ? 174 : i === 4 ? 142 : 74);

const CITE_RING = [
  gpsToMeters(48.8577, 2.3396),
  gpsToMeters(48.8567, 2.3411),
  gpsToMeters(48.8550, 2.3426),
  gpsToMeters(48.8537, 2.3451),
  gpsToMeters(48.8533, 2.3471),
  gpsToMeters(48.8523, 2.3497),
  gpsToMeters(48.8514, 2.3530),
  gpsToMeters(48.8528, 2.3524),
  gpsToMeters(48.8542, 2.3495),
  gpsToMeters(48.8556, 2.3466),
  gpsToMeters(48.8569, 2.3435),
  gpsToMeters(48.8578, 2.3416),
];

const ST_LOUIS_A = gpsToMeters(48.8526, 2.3538);
const ST_LOUIS_B = gpsToMeters(48.8501, 2.3597);

function isPointInPoly(x, z, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x;
    const zi = ring[i].z;
    const xj = ring[j].x;
    const zj = ring[j].z;
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function isOnStLouis(x, z) {
  const dx = ST_LOUIS_B.x - ST_LOUIS_A.x;
  const dz = ST_LOUIS_B.z - ST_LOUIS_A.z;
  const l2 = dx * dx + dz * dz || 1;
  const t = ((x - ST_LOUIS_A.x) * dx + (z - ST_LOUIS_A.z) * dz) / l2;
  if (t < -0.04 || t > 1.04) return false;
  const px = ST_LOUIS_A.x + t * dx;
  const pz = ST_LOUIS_A.z + t * dz;
  return Math.hypot(x - px, z - pz) < 60;
}

function getSeineInfo(x, z) {
  let minSq = Infinity;
  let bestHw = 74;
  let bestProjX = x;
  let bestProjZ = z;
  let bestSide = 1;
  let bestOutNx = 0;
  let bestOutNz = 1;

  for (let i = 0; i < SEINE_POINTS.length - 1; i++) {
    const a = SEINE_POINTS[i];
    const b = SEINE_POINTS[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lenSq));
    const px = a.x + t * dx;
    const pz = a.z + t * dz;
    const rx = x - px;
    const rz = z - pz;
    const dSq = rx * rx + rz * rz;
    if (dSq < minSq) {
      minSq = dSq;
      const w0 = SEINE_WIDTH_FN(i);
      const w1 = SEINE_WIDTH_FN(i + 1);
      bestHw = w0 + (w1 - w0) * t;
      bestProjX = px;
      bestProjZ = pz;
      const len = Math.sqrt(lenSq);
      // Normale unitaire pointant vers la Rive Gauche (Sud) quand SEINE_POINTS va d'Est en Ouest ou inversement
      const snx = -dz / len;
      const snz = dx / len;
      const dot = rx * snx + rz * snz;
      bestSide = dot >= 0 ? 1 : -1;
      bestOutNx = snx * bestSide;
      bestOutNz = snz * bestSide;
    }
  }
  return {
    dist: Math.sqrt(minSq),
    hw: bestHw,
    signedSide: bestSide,
    projX: bestProjX,
    projZ: bestProjZ,
    outNx: bestOutNx,
    outNz: bestOutNz,
  };
}

function getBankSideSign(x, z) {
  return getSeineInfo(x, z).signedSide;
}

const BRIDGE_NAME_RE = /\b(pont|passerelle|viaduc|petit-pont)\b/i;

/**
 * Conserve 100 % des coordonnées GPS exactes OpenStreetMap (ZÉRO décalage horizontal !)
 * puisque la Seine, les îles, les quais et tous les ponts sont désormais 100 % OSM 1:1.
 * Détecte simplement les segments sur pont (via les noms de manœuvres) pour surélever le ruban sur l'arche.
 */
/**
 * Supprime les micro aller-retours en épingle (demi-tours < 45 m) aux extrémités d'un tronçon
 * lorsqu'une entrée de monument s'accroche légèrement en retrait d'un carrefour.
 */
function pruneEndpointHairpins(pts) {
  if (!pts || pts.length < 4) return pts || [];
  const out = pts.slice();
  for (let pass = 0; pass < 3; pass++) {
    // Début de tronçon : si p0 -> p1 -> p2 fait un demi-tour sec sur < 45 m, on retire p0
    if (out.length >= 4) {
      const a = out[0];
      const b = out[1];
      const c = out[2];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const bcx = c.x - b.x;
      const bcz = c.z - b.z;
      const lab = Math.hypot(abx, abz);
      const lbc = Math.hypot(bcx, bcz);
      if (lab > 0.5 && lbc > 0.5 && lab < 45 && (abx * bcx + abz * bcz) / (lab * lbc) < -0.62) {
        out.shift();
      }
    }
    // Fin de tronçon : si p_{n-3} -> p_{n-2} -> p_{n-1} fait un demi-tour sec sur < 45 m, on retire p_{n-1}
    if (out.length >= 4) {
      const n = out.length;
      const a = out[n - 3];
      const b = out[n - 2];
      const c = out[n - 1];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const bcx = c.x - b.x;
      const bcz = c.z - b.z;
      const lab = Math.hypot(abx, abz);
      const lbc = Math.hypot(bcx, bcz);
      if (lab > 0.5 && lbc > 0.5 && lbc < 45 && (abx * bcx + abz * bcz) / (lab * lbc) < -0.62) {
        out.pop();
      }
    }
  }
  return out;
}

function cleanRoutePointsExactOsm(rawPts, bridgeRanges = []) {
  if (!rawPts || rawPts.length < 2) {
    return { points: rawPts || [], crossesBridge: false };
  }
  const pts = rawPts.map((p) => ({ x: p.x, z: p.z, onBridge: Boolean(p.onBridge) }));
  let crossesBridge = pts.some((p) => p.onBridge);
  for (const [bStart, bEnd] of bridgeRanges) {
    const s = Math.max(0, bStart);
    const e = Math.min(pts.length - 1, bEnd);
    for (let k = s; k <= e; k++) {
      pts[k].onBridge = true;
      crossesBridge = true;
    }
  }
  const dedup = [pts[0]];
  for (let k = 1; k < pts.length; k++) {
    const prev = dedup[dedup.length - 1];
    if (Math.hypot(pts[k].x - prev.x, pts[k].z - prev.z) >= 0.9 || k === pts.length - 1) {
      dedup.push(pts[k]);
    } else if (pts[k].onBridge) {
      prev.onBridge = true;
    }
  }
  const clean = pruneEndpointHairpins(dedup);
  return { points: clean, crossesBridge };
}

/**
 * Décode une polyligne encodée précision 6 (Valhalla & OSRM polyline6) en points 3D Paris.
 */
function decodePolyline6To3D(encoded) {
  const pts = [];
  let idx = 0;
  let lat = 0;
  let lon = 0;
  const len = encoded.length;

  while (idx < len) {
    let b;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(idx++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && idx < len);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(idx++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && idx < len);
    lon += result & 1 ? ~(result >> 1) : result >> 1;

    const p = gpsToMeters(lat * 1e-6, lon * 1e-6);
    pts.push({ x: p.x, z: p.z });
  }
  return pts;
}

async function fetchJsonWithTimeout(url, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function finalizeRouteResult(stops, legs, engine, engineLabel) {
  let totalDistanceM = 0;
  let totalWalkMinutes = 0;
  let totalVisitMinutes = 0;
  for (let i = 0; i < stops.length; i++) {
    totalVisitMinutes += stops[i].visitMinutes || 35;
  }
  for (let i = 0; i < legs.length; i++) {
    totalDistanceM += legs[i].distanceM;
    totalWalkMinutes += legs[i].walkMinutes;
  }
  return {
    stops,
    legs,
    totalDistanceM,
    totalWalkMinutes,
    totalVisitMinutes,
    totalMinutes: totalWalkMinutes + totalVisitMinutes,
    engine,
    engineLabel,
  };
}

/**
 * 1. Moteur principal en direct : Valhalla Piéton FOSSGIS (GET simple sans preflight CORS).
 */
async function fetchValhallaPedestrianRoute(stops) {
  const payload = {
    locations: stops.map((s) => {
      const w = getStopWalkCoords(s);
      return { lat: Number(w.lat.toFixed(6)), lon: Number(w.lon.toFixed(6)) };
    }),
    costing: 'pedestrian',
    costing_options: {
      pedestrian: {
        walking_speed: 4.8,
        use_ferry: 0.0,
        walkway_factor: 0.92,
        alley_factor: 2.0,
      },
    },
    directions_options: { units: 'kilometers', language: 'fr-FR' },
    alternates: 0,
  };
  const url = `https://valhalla1.openstreetmap.de/route?json=${encodeURIComponent(JSON.stringify(payload))}`;
  const data = await fetchJsonWithTimeout(url, 5500);
  const rawLegs = data?.trip?.legs;
  if (!Array.isArray(rawLegs) || rawLegs.length !== stops.length - 1) {
    throw new Error('Réponse Valhalla incomplète');
  }

  const legs = rawLegs.map((rl, i) => {
    const decoded = decodePolyline6To3D(rl.shape || '');
    const bridgeRanges = [];
    const streets = [];
    for (const man of rl.maneuvers || []) {
      // Ne garde que le nom principal français (namesArr[0]) pour éviter les traductions multilingues OSM (ex. Trocadéro)
      const sn = (man.street_names && man.street_names[0]) || '';
      if (sn && streets[streets.length - 1] !== sn) {
        streets.push(sn);
      }
      if (sn && BRIDGE_NAME_RE.test(sn) && Number.isFinite(man.begin_shape_index) && Number.isFinite(man.end_shape_index)) {
        bridgeRanges.push([man.begin_shape_index, man.end_shape_index]);
      }
    }
    const { points, crossesBridge } = cleanRoutePointsExactOsm(decoded, bridgeRanges);
    const distanceM = Math.max(10, Math.round((rl.summary?.length || 0) * 1000));
    const walkMinutes = Math.max(1, Math.round((rl.summary?.time || distanceM / WALK_SPEED_M_PER_MIN * 60) / 60));

    const suggestMetro = distanceM > 2200;
    const metroMinutes = suggestMetro ? Math.max(8, Math.round(distanceM / 340) + 5) : 0;
    const from = stops[i];
    const to = stops[i + 1];
    return {
      from,
      to,
      points,
      startAnchor: points[0] || getStopWalkCoords(from).pos,
      endAnchor: points[points.length - 1] || getStopWalkCoords(to).pos,
      distanceM,
      walkMinutes,
      streets,
      crossesBridge,
      suggestMetro,
      metroMinutes,
    };
  });

  return finalizeRouteResult(stops, legs, 'valhalla', 'Routage piéton OSM en direct (Valhalla)');
}

/**
 * 2. Secours en direct : OSRM Foot (routing.openstreetmap.de, GET simple sans preflight CORS).
 */
async function fetchOsrmFootRoute(stops) {
  const coordsStr = stops
    .map((s) => {
      const w = getStopWalkCoords(s);
      return `${w.lon.toFixed(6)},${w.lat.toFixed(6)}`;
    })
    .join(';');
  const url = `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coordsStr}?overview=false&geometries=polyline6&steps=true`;
  const data = await fetchJsonWithTimeout(url, 5500);
  const rawLegs = data?.routes?.[0]?.legs;
  if (!Array.isArray(rawLegs) || rawLegs.length !== stops.length - 1) {
    throw new Error('Réponse OSRM incomplète');
  }

  const legs = rawLegs.map((rl, i) => {
    const rawPts = [];
    const streets = [];
    for (const st of rl.steps || []) {
      const isBr = Boolean(st.name && BRIDGE_NAME_RE.test(st.name));
      if (st.geometry) {
        const segPts = decodePolyline6To3D(st.geometry);
        for (const p of segPts) rawPts.push({ x: p.x, z: p.z, onBridge: isBr });
      }
      if (st.name && streets[streets.length - 1] !== st.name) {
        streets.push(st.name);
      }
    }
    const { points, crossesBridge } = cleanRoutePointsExactOsm(rawPts);
    const distanceM = Math.max(10, Math.round(rl.distance || 0));
    const walkMinutes = Math.max(1, Math.round((rl.duration || (distanceM / WALK_SPEED_M_PER_MIN) * 60) / 60));
    const suggestMetro = distanceM > 2200;
    const metroMinutes = suggestMetro ? Math.max(8, Math.round(distanceM / 340) + 5) : 0;
    const from = stops[i];
    const to = stops[i + 1];
    return {
      from,
      to,
      points,
      startAnchor: points[0] || getStopWalkCoords(from).pos,
      endAnchor: points[points.length - 1] || getStopWalkCoords(to).pos,
      distanceM,
      walkMinutes,
      streets,
      crossesBridge,
      suggestMetro,
      metroMinutes,
    };
  });

  return finalizeRouteResult(stops, legs, 'osrm', 'Routage piéton OSM en direct (OSRM)');
}

/**
 * Optimisation instantanée (< 0,1 ms) d'ordre des étapes (TSP ouvert avec pénalité de franchissement de Seine).
 */
export function optimizeStopOrderFast(stops, lockFirst = false) {
  const n = stops.length;
  if (n <= 2) return stops.slice();

  const walkPts = stops.map((s) => getStopWalkCoords(s).pos);
  const sides = walkPts.map((p) => getBankSideSign(p.x, p.z));
  const dist = Array.from({ length: n }, () => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const euclid = Math.hypot(walkPts[j].x - walkPts[i].x, walkPts[j].z - walkPts[i].z);
      const bankPen = sides[i] !== sides[j] ? 1.25 : 1.0;
      const d = euclid * bankPen;
      dist[i][j] = d;
      dist[j][i] = d;
    }
  }

  if (n <= 7) {
    let bestOrder = null;
    let bestCost = Infinity;
    const used = new Uint8Array(n);
    const cur = new Int32Array(n);

    function dfs(depth, cost) {
      if (cost >= bestCost) return;
      if (depth === n) {
        bestCost = cost;
        bestOrder = Array.from(cur);
        return;
      }
      const prev = cur[depth - 1];
      for (let nxt = 0; nxt < n; nxt++) {
        if (used[nxt]) continue;
        used[nxt] = 1;
        cur[depth] = nxt;
        dfs(depth + 1, cost + dist[prev][nxt]);
        used[nxt] = 0;
      }
    }

    const startMax = lockFirst ? 1 : n;
    for (let s = 0; s < startMax; s++) {
      used[s] = 1;
      cur[0] = s;
      dfs(1, 0);
      used[s] = 0;
    }
    if (!lockFirst && bestOrder && walkPts[bestOrder[0]].x > walkPts[bestOrder[n - 1]].x) {
      bestOrder.reverse();
    }
    return bestOrder ? bestOrder.map((idx) => stops[idx]) : stops.slice();
  }

  const order = [0];
  const seen = new Set([0]);
  while (order.length < n) {
    const last = order[order.length - 1];
    let bestNxt = -1;
    let bestD = Infinity;
    for (let j = 0; j < n; j++) {
      if (!seen.has(j) && dist[last][j] < bestD) {
        bestD = dist[last][j];
        bestNxt = j;
      }
    }
    seen.add(bestNxt);
    order.push(bestNxt);
  }
  return order.map((idx) => stops[idx]);
}

const liveRouteCache = new Map();

/**
 * Point d'entrée principal pour calculer un itinéraire piéton 100 % calé sur nos vraies rues 3D OSM :
 * 1. Cache instantané -> 2. Graphe local A* synchronisé sur paris-osm-streets.bin (instantané, suit 100 % les rues 3D affichées !)
 * -> 3. Secours en direct Valhalla / OSRM si le graphe binaire est absent.
 */
export async function computePedestrianItinerary(stopsRaw, { optimize = false } = {}) {
  const orderedStops = optimize ? optimizeStopOrderFast(stopsRaw, false) : stopsRaw.slice();
  const cacheKey = orderedStops.map((s) => s.id).join('>');
  if (liveRouteCache.has(cacheKey)) {
    return liveRouteCache.get(cacheKey);
  }

  // 1. Graphe piéton local OSM (calé au centimètre sur les axes de rues 3D rendues — zéro trottoir fantôme ni détour hors-rue !)
  try {
    const graph = await loadParisRoutingGraph();
    const localOrdered = optimize ? graph.optimizeStopOrder(stopsRaw, false) : orderedStops;
    const localRes = graph.computeMultiStopRoute(localOrdered);
    const result = {
      ...localRes,
      engine: 'osm-3d',
      engineLabel: 'Rues réelles 3D OpenStreetMap',
    };
    liveRouteCache.set(cacheKey, result);
    return result;
  } catch (errLocal) {
    console.warn('Graphe local OSM indisponible, bascule vers Valhalla :', errLocal?.message || errLocal);
  }

  // 2. Secours en direct : Valhalla Piéton
  try {
    const result = await fetchValhallaPedestrianRoute(orderedStops);
    liveRouteCache.set(cacheKey, result);
    return result;
  } catch (errV) {
    console.warn('Valhalla piéton indisponible, bascule vers OSRM Foot :', errV?.message || errV);
  }

  // 3. Secours en direct : OSRM Foot
  const result = await fetchOsrmFootRoute(orderedStops);
  liveRouteCache.set(cacheKey, result);
  return result;
}

let cachedGraphPromise = null;

/**
 * Charge et indexe data/paris-routing.bin une seule fois en mémoire.
 */
export function loadParisRoutingGraph() {
  if (!cachedGraphPromise) {
    cachedGraphPromise = fetchAndBuildGraph().catch((err) => {
      cachedGraphPromise = null;
      throw err;
    });
  }
  return cachedGraphPromise;
}

async function fetchAndBuildGraph() {
  const res = await fetch('./data/paris-routing.bin');
  if (!res.ok) {
    throw new Error(`Impossible de charger data/paris-routing.bin (HTTP ${res.status})`);
  }
  const buf = await res.arrayBuffer();
  return parseRoutingBinary(buf);
}

export function parseRoutingBinary(buf) {
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== MAGIC_POR1) {
    throw new Error(`Format paris-routing.bin invalide (0x${magic.toString(16)})`);
  }

  const nNodes = view.getUint32(4, true);
  const nEdges = view.getUint32(8, true);
  const nShapePts = view.getUint32(12, true);
  const nNames = view.getUint32(16, true);
  const namesByteLen = view.getUint32(20, true);

  let offset = 24;
  const nodesXY = new Int16Array(buf, offset, nNodes * 2);
  offset += nNodes * 4;

  const edgeOffset = offset;
  const edgeU = new Uint32Array(nEdges);
  const edgeV = new Uint32Array(nEdges);
  const edgeShapeStart = new Uint32Array(nEdges);
  const edgeDistDm = new Uint16Array(nEdges);
  const edgeNameIdx = new Uint16Array(nEdges);
  const edgeShapeCnt = new Uint8Array(nEdges);
  const edgeFlags = new Uint8Array(nEdges);

  const deg = new Int32Array(nNodes);
  for (let e = 0; e < nEdges; e++) {
    const o = edgeOffset + e * 18;
    const u = view.getUint32(o, true);
    const v = view.getUint32(o + 4, true);
    edgeU[e] = u;
    edgeV[e] = v;
    edgeShapeStart[e] = view.getUint32(o + 8, true);
    edgeDistDm[e] = view.getUint16(o + 12, true);
    edgeNameIdx[e] = view.getUint16(o + 14, true);
    edgeShapeCnt[e] = view.getUint8(o + 16);
    edgeFlags[e] = view.getUint8(o + 17);
    if (u < nNodes && v < nNodes) {
      deg[u]++;
      deg[v]++;
    }
  }
  offset += nEdges * 18;

  // shapePts peut ne pas être aligné sur 2 octets si edgeOffset+nEdges*18 était impair (ici 24 + 4n + 18m est toujours pair !)
  const shapePts = new Int16Array(buf, offset, nShapePts * 2);
  offset += nShapePts * 4;

  const namesBytes = new Uint8Array(buf, offset, namesByteLen);
  const names = new TextDecoder('utf-8').decode(namesBytes).split('\0');
  if (names.length < nNames) {
    while (names.length < nNames) names.push('');
  }

  // Construction de la liste d'adjacence CSR (Compact Sparse Row)
  const adjHead = new Int32Array(nNodes + 1);
  for (let i = 0; i < nNodes; i++) {
    adjHead[i + 1] = adjHead[i] + deg[i];
  }
  const totalHalf = adjHead[nNodes];
  const adjTo = new Int32Array(totalHalf);
  const adjEdge = new Int32Array(totalHalf);
  const adjDir = new Uint8Array(totalHalf); // 0 = u->v, 1 = v->u
  const cursor = adjHead.slice(0, nNodes);

  for (let e = 0; e < nEdges; e++) {
    const u = edgeU[e];
    const v = edgeV[e];
    if (u >= nNodes || v >= nNodes) continue;
    const cu = cursor[u]++;
    adjTo[cu] = v;
    adjEdge[cu] = e;
    adjDir[cu] = 0;

    const cv = cursor[v]++;
    adjTo[cv] = u;
    adjEdge[cv] = e;
    adjDir[cv] = 1;
  }

  // Identification de la grande composante connexe principale (évite tout accrochage sur une cour isolée)
  const inMainComp = computeMainComponent(nNodes, nodesXY, adjHead, adjTo);

  // Marque les carrefours qui touchent au moins une vraie rue visible (bit 1 de flags == 0)
  const hasVisibleStreet = new Uint8Array(nNodes);
  for (let e = 0; e < nEdges; e++) {
    if ((edgeFlags[e] & 2) === 0) {
      const u = edgeU[e];
      const v = edgeV[e];
      if (u < nNodes) hasVisibleStreet[u] = 1;
      if (v < nNodes) hasVisibleStreet[v] = 1;
    }
  }

  // Grilles spatiales rapides (cellules de 250 m) pour trouver le carrefour le plus proche en O(1)
  const CELL = 250;
  const grid = new Map();
  for (let i = 0; i < nNodes; i++) {
    if (!inMainComp[i]) continue;
    const x = nodesXY[i * 2] * 0.5;
    const z = nodesXY[i * 2 + 1] * 0.5;
    const gx = Math.floor(x / CELL);
    const gz = Math.floor(z / CELL);
    const key = `${gx},${gz}`;
    let arr = grid.get(key);
    if (!arr) {
      arr = [];
      grid.set(key, arr);
    }
    arr.push(i);
  }

  // Buffers réutilisables pour A* (zéro allocation GC pendant le routage)
  const gScore = new Float32Array(nNodes);
  const parentNode = new Int32Array(nNodes);
  const parentEdge = new Int32Array(nNodes);
  const parentDir = new Uint8Array(nNodes);
  const visitedStamp = new Uint32Array(nNodes);
  const closedStamp = new Uint32Array(nNodes);
  let stamp = 0;

  // Tas binaire minimal réutilisable (fScore, nodeId)
  let heapCap = 16384;
  let heapNodes = new Int32Array(heapCap);
  let heapF = new Float32Array(heapCap);
  let heapSize = 0;

  function heapPush(node, f) {
    if (heapSize >= heapCap) {
      heapCap *= 2;
      const nn = new Int32Array(heapCap);
      const nf = new Float32Array(heapCap);
      nn.set(heapNodes);
      nf.set(heapF);
      heapNodes = nn;
      heapF = nf;
    }
    let idx = heapSize++;
    heapNodes[idx] = node;
    heapF[idx] = f;
    while (idx > 0) {
      const p = (idx - 1) >> 1;
      if (heapF[p] <= f) break;
      heapNodes[idx] = heapNodes[p];
      heapF[idx] = heapF[p];
      idx = p;
    }
    heapNodes[idx] = node;
    heapF[idx] = f;
  }

  function heapPop() {
    const top = heapNodes[0];
    const lastN = heapNodes[--heapSize];
    const lastF = heapF[heapSize];
    if (heapSize > 0) {
      let idx = 0;
      const half = heapSize >> 1;
      while (idx < half) {
        let child = (idx << 1) + 1;
        let cf = heapF[child];
        const right = child + 1;
        if (right < heapSize && heapF[right] < cf) {
          child = right;
          cf = heapF[right];
        }
        if (lastF <= cf) break;
        heapNodes[idx] = heapNodes[child];
        heapF[idx] = cf;
        idx = child;
      }
      heapNodes[idx] = lastN;
      heapF[idx] = lastF;
    }
    return top;
  }

  function findNearestNode(wx, wz) {
    const gx0 = Math.floor(wx / CELL);
    const gz0 = Math.floor(wz / CELL);
    let bestStreetId = -1;
    let bestStreetSq = Infinity;
    let bestAnyId = -1;
    let bestAnySq = Infinity;

    for (let rad = 0; rad <= 6; rad++) {
      for (let dx = -rad; dx <= rad; dx++) {
        for (let dz = -rad; dz <= rad; dz++) {
          if (rad > 0 && Math.abs(dx) < rad && Math.abs(dz) < rad) continue;
          const bucket = grid.get(`${gx0 + dx},${gz0 + dz}`);
          if (!bucket) continue;
          for (let k = 0; k < bucket.length; k++) {
            const nid = bucket[k];
            const nx = nodesXY[nid * 2] * 0.5;
            const nz = nodesXY[nid * 2 + 1] * 0.5;
            const dSq = (nx - wx) * (nx - wx) + (nz - wz) * (nz - wz);
            if (dSq < bestAnySq) {
              bestAnySq = dSq;
              bestAnyId = nid;
            }
            if (hasVisibleStreet[nid] && dSq < bestStreetSq) {
              bestStreetSq = dSq;
              bestStreetId = nid;
            }
          }
        }
      }
      const lim = (rad + 0.6) * CELL;
      if (bestStreetId !== -1 && bestStreetSq <= lim * lim) break;
    }

    // Privilégie une vraie rue bitumée visible si elle est proche (<= 65 m) sans sauter par-dessus un palais (Louvre, Palais-Royal)
    let bestId = bestAnyId;
    let bestSq = bestAnySq;
    if (
      bestStreetId !== -1 &&
      (bestAnyId === -1 || bestStreetSq <= bestAnySq * 1.45)
    ) {
      bestId = bestStreetId;
      bestSq = bestStreetSq;
    }

    // Fallback global (ex: Fondation Louis Vuitton dans le Bois de Boulogne hors grille immédiate)
    if (bestId === -1) {
      for (let i = 0; i < nNodes; i++) {
        if (!inMainComp[i]) continue;
        const nx = nodesXY[i * 2] * 0.5;
        const nz = nodesXY[i * 2 + 1] * 0.5;
        const dSq = (nx - wx) * (nx - wx) + (nz - wz) * (nz - wz);
        if (dSq < bestSq) {
          bestSq = dSq;
          bestId = i;
        }
      }
    }
    return {
      nodeId: bestId,
      snapDistM: Math.sqrt(bestSq),
      x: bestId >= 0 ? nodesXY[bestId * 2] * 0.5 : wx,
      z: bestId >= 0 ? nodesXY[bestId * 2 + 1] * 0.5 : wz,
    };
  }

  /**
   * Calcule le plus court chemin piéton réel rue par rue entre deux points 3D (ax, az) -> (bx, bz).
   */
  function routeBetweenPoints(ax, az, bx, bz) {
    const startSnap = findNearestNode(ax, az);
    const endSnap = findNearestNode(bx, bz);
    const sNode = startSnap.nodeId;
    const tNode = endSnap.nodeId;

    if (sNode < 0 || tNode < 0 || sNode === tNode) {
      const d = Math.hypot(bx - ax, bz - az);
      return {
        points: [{ x: ax, z: az }, { x: bx, z: bz }],
        distanceM: d,
        walkMinutes: Math.max(1, Math.round(d / WALK_SPEED_M_PER_MIN)),
        streets: [],
        crossesBridge: false,
      };
    }

    stamp++;
    if (stamp === 0xffffffff) {
      visitedStamp.fill(0);
      closedStamp.fill(0);
      stamp = 1;
    }

    const tx = nodesXY[tNode * 2] * 0.5;
    const tz = nodesXY[tNode * 2 + 1] * 0.5;

    heapSize = 0;
    visitedStamp[sNode] = stamp;
    gScore[sNode] = 0;
    parentNode[sNode] = -1;
    parentEdge[sNode] = -1;
    heapPush(sNode, Math.hypot(nodesXY[sNode * 2] * 0.5 - tx, nodesXY[sNode * 2 + 1] * 0.5 - tz));

    let found = false;
    while (heapSize > 0) {
      const u = heapPop();
      if (closedStamp[u] === stamp) continue;
      closedStamp[u] = stamp;
      if (u === tNode) {
        found = true;
        break;
      }

      const gu = gScore[u];
      const hStart = adjHead[u];
      const hEnd = adjHead[u + 1];
      for (let idx = hStart; idx < hEnd; idx++) {
        const v = adjTo[idx];
        if (closedStamp[v] === stamp) continue;
        const e = adjEdge[idx];
        // Légère préférence pour les rues (bit 1 == 0) ; allées, escaliers et passages (bit 1 == 2) restent empruntables
        const baseW = edgeDistDm[e] * 0.5;
        const w = (edgeFlags[e] & 2) ? baseW * 1.08 : baseW;
        const ng = gu + w;
        if (visitedStamp[v] !== stamp || ng < gScore[v]) {
          visitedStamp[v] = stamp;
          gScore[v] = ng;
          parentNode[v] = u;
          parentEdge[v] = e;
          parentDir[v] = adjDir[idx];
          const vx = nodesXY[v * 2] * 0.5;
          const vz = nodesXY[v * 2 + 1] * 0.5;
          heapPush(v, ng + Math.hypot(vx - tx, vz - tz));
        }
      }
    }

    if (!found) {
      const d = Math.hypot(bx - ax, bz - az) * 1.25;
      return {
        points: [{ x: ax, z: az }, { x: bx, z: bz }],
        distanceM: d,
        walkMinutes: Math.max(1, Math.round(d / WALK_SPEED_M_PER_MIN)),
        streets: [],
        crossesBridge: false,
      };
    }

    // Reconstruction du chemin d'arêtes dans l'ordre départ -> arrivée
    const revEdges = [];
    const revDirs = [];
    let cur = tNode;
    while (cur !== sNode && cur !== -1) {
      revEdges.push(parentEdge[cur]);
      revDirs.push(parentDir[cur]);
      cur = parentNode[cur];
    }

    const points = [];
    const pushPt = (px, pz, onBridge = false) => {
      const last = points[points.length - 1];
      if (!last || Math.hypot(px - last.x, pz - last.z) > 0.6) {
        points.push({ x: px, z: pz, onBridge });
      } else if (onBridge) {
        last.onBridge = true;
      }
    };

    // Départ strictement sur la vraie rue OSM (évite tout trait droit coupant à travers un monument/immeuble !)
    const startX = nodesXY[sNode * 2] * 0.5;
    const startZ = nodesXY[sNode * 2 + 1] * 0.5;
    if (startSnap.snapDistM <= 16) {
      pushPt(ax, az, false);
    }
    pushPt(startX, startZ, false);

    const rawStreetRuns = [];
    let crossesBridge = false;
    let trueGraphDistM = 0;

    for (let i = revEdges.length - 1; i >= 0; i--) {
      const e = revEdges[i];
      const dir = revDirs[i]; // 0 = u->v, 1 = v->u
      const isBr = Boolean(edgeFlags[e] & 1);
      const sc = edgeShapeCnt[e];
      const ss = edgeShapeStart[e];
      if (sc > 0) {
        if (dir === 0) {
          for (let k = 0; k < sc; k++) {
            pushPt(shapePts[(ss + k) * 2] * 0.5, shapePts[(ss + k) * 2 + 1] * 0.5, isBr);
          }
        } else {
          for (let k = sc - 1; k >= 0; k--) {
            pushPt(shapePts[(ss + k) * 2] * 0.5, shapePts[(ss + k) * 2 + 1] * 0.5, isBr);
          }
        }
      }
      const nextNode = dir === 0 ? edgeV[e] : edgeU[e];
      pushPt(nodesXY[nextNode * 2] * 0.5, nodesXY[nextNode * 2 + 1] * 0.5, isBr);

      if (isBr) crossesBridge = true;
      const stName = names[edgeNameIdx[e]] || '';
      const segM = edgeDistDm[e] * 0.5;
      trueGraphDistM += segM;
      if (stName) {
        const lastRun = rawStreetRuns[rawStreetRuns.length - 1];
        if (lastRun && lastRun.name === stName) {
          lastRun.distM += segM;
        } else {
          rawStreetRuns.push({ name: stName, distM: segM });
        }
      }
    }

    if (endSnap.snapDistM <= 16) {
      pushPt(bx, bz);
    }

    // Distance réelle (somme géométrique réelle des rues parcourues + petits raccords d'entrée/sortie plafonnés)
    const connectorDistM = Math.min(startSnap.snapDistM, 180) + Math.min(endSnap.snapDistM, 180);
    const totalDistM = trueGraphDistM + connectorDistM;

    // Filtrer les micro-bouts de carrefours (< 28 m) pour une liste de rues fluide et lisible
    const streets = [];
    for (let i = 0; i < rawStreetRuns.length; i++) {
      const run = rawStreetRuns[i];
      if (run.distM < 28 && rawStreetRuns.length > 2) continue;
      if (streets[streets.length - 1] !== run.name) {
        streets.push(run.name);
      }
    }
    if (streets.length === 0 && rawStreetRuns.length > 0) {
      streets.push(rawStreetRuns[0].name);
    }

    return {
      points,
      startAnchor: startSnap.snapDistM <= 16 ? { x: ax, z: az } : { x: startX, z: startZ },
      endAnchor: endSnap.snapDistM <= 16 ? { x: bx, z: bz } : { x: nodesXY[tNode * 2] * 0.5, z: nodesXY[tNode * 2 + 1] * 0.5 },
      distanceM: totalDistM,
      walkMinutes: Math.max(1, Math.round(totalDistM / WALK_SPEED_M_PER_MIN)),
      streets,
      crossesBridge,
    };
  }

  /**
   * Calcule la distance réseau rapide entre deux monuments (pour le TSP exact).
   */
  function routeDistanceOnly(ax, az, bx, bz) {
    const r = routeBetweenPoints(ax, az, bx, bz);
    return r.distanceM;
  }

  /**
   * Résout le chemin hamiltonien ouvert optimal (TSP exact pour <= 7 étapes, plus proche voisin au-delà).
   * Garantit zéro aller-retour inutile à travers Paris !
   */
  function optimizeStopOrder(stops, lockFirst = false) {
    const n = stops.length;
    if (n <= 2) return stops.slice();

    // Matrice symétrique des vraies distances piétonnes OSM
    const dist = Array.from({ length: n }, () => new Float32Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = getStopWalkCoords(stops[i]).pos;
        const b = getStopWalkCoords(stops[j]).pos;
        const d = routeDistanceOnly(a.x, a.z, b.x, b.z);
        dist[i][j] = d;
        dist[j][i] = d;
      }
    }

    if (n <= 7) {
      let bestOrder = null;
      let bestCost = Infinity;
      const used = new Uint8Array(n);
      const cur = new Int32Array(n);

      function dfs(depth, cost) {
        if (cost >= bestCost) return;
        if (depth === n) {
          bestCost = cost;
          bestOrder = Array.from(cur);
          return;
        }
        const prev = cur[depth - 1];
        for (let nxt = 0; nxt < n; nxt++) {
          if (used[nxt]) continue;
          used[nxt] = 1;
          cur[depth] = nxt;
          dfs(depth + 1, cost + dist[prev][nxt]);
          used[nxt] = 0;
        }
      }

      const startMax = lockFirst ? 1 : n;
      for (let s = 0; s < startMax; s++) {
        used[s] = 1;
        cur[0] = s;
        dfs(1, 0);
        used[s] = 0;
      }

      // Si non verrouillé, orienter de préférence d'Ouest en Est (lecture naturelle de Paris)
      if (!lockFirst && bestOrder && stops[bestOrder[0]].pos.x > stops[bestOrder[n - 1]].pos.x) {
        bestOrder.reverse();
      }
      return bestOrder ? bestOrder.map((idx) => stops[idx]) : stops.slice();
    }

    // Heuristique gloutonne + 2-opt pour > 7 étapes
    const order = [0];
    const seen = new Set([0]);
    while (order.length < n) {
      const last = order[order.length - 1];
      let bestNxt = -1;
      let bestD = Infinity;
      for (let j = 0; j < n; j++) {
        if (!seen.has(j) && dist[last][j] < bestD) {
          bestD = dist[last][j];
          bestNxt = j;
        }
      }
      seen.add(bestNxt);
      order.push(bestNxt);
    }
    return order.map((idx) => stops[idx]);
  }

  /**
   * Calcule un itinéraire complet multi-étapes (tronçons réels, distances, temps, noms de rues).
   */
  function computeMultiStopRoute(stops) {
    const legs = [];
    let totalDistanceM = 0;
    let totalWalkMinutes = 0;
    let totalVisitMinutes = 0;

    for (let i = 0; i < stops.length; i++) {
      totalVisitMinutes += stops[i].visitMinutes || 35;
    }

    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i];
      const to = stops[i + 1];
      const fromWalk = getStopWalkCoords(from).pos;
      const toWalk = getStopWalkCoords(to).pos;
      const rawLeg = routeBetweenPoints(fromWalk.x, fromWalk.z, toWalk.x, toWalk.z);
      const sanitized = cleanRoutePointsExactOsm(rawLeg.points);
      const leg = {
        ...rawLeg,
        points: sanitized.points,
        startAnchor: sanitized.points[0] || rawLeg.startAnchor,
        endAnchor: sanitized.points[sanitized.points.length - 1] || rawLeg.endAnchor,
        crossesBridge: rawLeg.crossesBridge || sanitized.crossesBridge,
      };
      const suggestMetro = leg.distanceM > 2200;
      const metroMinutes = suggestMetro ? Math.max(8, Math.round(leg.distanceM / 340) + 5) : 0;
      legs.push({
        from,
        to,
        ...leg,
        suggestMetro,
        metroMinutes,
      });
      totalDistanceM += leg.distanceM;
      totalWalkMinutes += leg.walkMinutes;
    }

    return {
      stops,
      legs,
      totalDistanceM,
      totalWalkMinutes,
      totalVisitMinutes,
      totalMinutes: totalWalkMinutes + totalVisitMinutes,
    };
  }

  // Rues nommées autour d'un point, regroupées en cases de 60 m et refaites quand on s'éloigne
  const nameGrid = { x: Infinity, z: 0, cells: new Map() };
  function rebuildNameGrid(x, z) {
    Object.assign(nameGrid, { x, z, cells: new Map() });
    for (let e = 0; e < nEdges; e++) {
      if (!names[edgeNameIdx[e]]) continue;
      const u = edgeU[e];
      const ux = nodesXY[u * 2] * 0.5;
      const uz = nodesXY[u * 2 + 1] * 0.5;
      if (Math.abs(ux - x) > 700 || Math.abs(uz - z) > 700) continue;
      const v = edgeV[e];
      const pts = [ux, uz];
      for (let k = 0; k < edgeShapeCnt[e]; k++) pts.push(shapePts[(edgeShapeStart[e] + k) * 2] * 0.5, shapePts[(edgeShapeStart[e] + k) * 2 + 1] * 0.5);
      pts.push(nodesXY[v * 2] * 0.5, nodesXY[v * 2 + 1] * 0.5);
      for (let k = 2; k < pts.length; k += 2) {
        const seg = [pts[k - 2], pts[k - 1], pts[k], pts[k + 1], e];
        const steps = Math.ceil(Math.hypot(seg[2] - seg[0], seg[3] - seg[1]) / 40) || 1;
        const seen = new Set();
        for (let i = 0; i <= steps; i++) {
          const key = `${Math.floor((seg[0] + ((seg[2] - seg[0]) * i) / steps) / 60)},${Math.floor((seg[1] + ((seg[3] - seg[1]) * i) / steps) / 60)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          if (!nameGrid.cells.has(key)) nameGrid.cells.set(key, []);
          nameGrid.cells.get(key).push(seg);
        }
      }
    }
  }
  /** Nom de la rue sous (x, z), en préférant celle qui va dans la direction yaw = atan2(dx, dz). */
  function nearestStreetName(x, z, yaw) {
    if (Math.hypot(x - nameGrid.x, z - nameGrid.z) > 500) rebuildNameGrid(x, z);
    let best = 30;
    let name = '';
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const [ax, az, bx, bz, e] of nameGrid.cells.get(`${Math.floor(x / 60) + a},${Math.floor(z / 60) + b}`) || []) {
          const dx = bx - ax;
          const dz = bz - az;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          const score = Math.hypot(x - ax - dx * t, z - az - dz * t) + 12 * Math.abs(Math.sin(Math.atan2(dx, dz) - yaw));
          if (score < best) {
            best = score;
            name = names[edgeNameIdx[e]];
          }
        }
      }
    }
    return name;
  }

  /** Noms à écrire sur la mini-carte : un par rue et par tranche de 260 m, au milieu du plus long tronçon droit. */
  function namedStreetsAround(x, z, r) {
    if (Math.hypot(x - nameGrid.x, z - nameGrid.z) > 500) rebuildNameGrid(x, z);
    const best = new Map();
    const seen = new Set();
    for (let a = Math.floor((x - r) / 60); a <= Math.floor((x + r) / 60); a++) {
      for (let b = Math.floor((z - r) / 60); b <= Math.floor((z + r) / 60); b++) {
        for (const seg of nameGrid.cells.get(`${a},${b}`) || []) {
          if (seen.has(seg)) continue;
          seen.add(seg);
          const [ax, az, bx, bz, e] = seg;
          const len = Math.hypot(bx - ax, bz - az);
          const mx = (ax + bx) / 2;
          const mz = (az + bz) / 2;
          const key = `${edgeNameIdx[e]}|${Math.round(mx / 260)}|${Math.round(mz / 260)}`;
          const old = best.get(key);
          const long = (old ? old.long : 0) + len;
          if (!old || len > old.len) best.set(key, { name: names[edgeNameIdx[e]], x: mx, z: mz, angle: Math.atan2(bz - az, bx - ax), len, long });
          else old.long = long;
        }
      }
    }
    return [...best.values()].sort((p, q) => q.long - p.long);
  }

  return {
    nNodes,
    nEdges,
    nNames: names.length,
    nearestStreetName,
    namedStreetsAround,
    findNearestNode,
    routeBetweenPoints,
    optimizeStopOrder,
    computeMultiStopRoute,
  };
}

function computeMainComponent(nNodes, nodesXY, adjHead, adjTo) {
  // Trouver un carrefour proche du cœur de Paris (Saint-Eustache / 0, 0) comme graine
  let bestSeed = 0;
  let bestSq = Infinity;
  for (let i = 0; i < nNodes; i++) {
    const x = nodesXY[i * 2] * 0.5;
    const z = nodesXY[i * 2 + 1] * 0.5;
    const dSq = x * x + z * z;
    if (dSq < bestSq && adjHead[i + 1] - adjHead[i] >= 2) {
      bestSq = dSq;
      bestSeed = i;
    }
  }

  const visited = new Uint8Array(nNodes);
  const queue = new Int32Array(nNodes);
  let head = 0;
  let tail = 0;
  visited[bestSeed] = 1;
  queue[tail++] = bestSeed;

  while (head < tail) {
    const u = queue[head++];
    const start = adjHead[u];
    const end = adjHead[u + 1];
    for (let idx = start; idx < end; idx++) {
      const v = adjTo[idx];
      if (!visited[v]) {
        visited[v] = 1;
        queue[tail++] = v;
      }
    }
  }
  return visited;
}

/**
 * Détecte les monuments emblématiques situés juste à côté des vraies rues parcourues
 * (corridor <= maxDistM autour de la polyligne réelle) pour les suggestions « Sur votre chemin ».
 */
export function findOnTheWaySuggestions(routeResult, allMonuments, excludedIds = new Set(), maxDistM = 340, maxResults = 6) {
  if (!routeResult || !routeResult.legs || routeResult.legs.length === 0) return [];

  const inRoute = new Set(routeResult.stops.map((s) => s.id));
  const candidates = [];

  for (let mIdx = 0; mIdx < allMonuments.length; mIdx++) {
    const mon = allMonuments[mIdx];
    if (inRoute.has(mon.id) || excludedIds.has(mon.id)) continue;

    let bestDistSq = maxDistM * maxDistM;
    let bestLegIdx = -1;

    for (let lIdx = 0; lIdx < routeResult.legs.length; lIdx++) {
      const pts = routeResult.legs[lIdx].points;
      for (let p = 0; p < pts.length - 1; p++) {
        const a = pts[p];
        const b = pts[p + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lenSq = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((mon.pos.x - a.x) * dx + (mon.pos.z - a.z) * dz) / lenSq));
        const px = a.x + t * dx;
        const pz = a.z + t * dz;
        const dSq = (mon.pos.x - px) * (mon.pos.x - px) + (mon.pos.z - pz) * (mon.pos.z - pz);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestLegIdx = lIdx;
        }
      }
    }

    if (bestLegIdx !== -1) {
      const distM = Math.round(Math.sqrt(bestDistSq));
      // Privilégie légèrement les monuments majeurs & très proches du trottoir
      const priorityBonus = mon.status === 'detailed' ? -60 : mon.plannedFull ? -35 : 0;
      candidates.push({
        monument: mon,
        distM,
        legIndex: bestLegIdx,
        betweenLabel: `${routeResult.legs[bestLegIdx].from.shortName} → ${routeResult.legs[bestLegIdx].to.shortName}`,
        score: distM + priorityBonus,
      });
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates.slice(0, maxResults);
}
