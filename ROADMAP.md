# Paris 3D — Feuille de Route (Post-Vacances Mer Rouge)

> Document de reprise rapide pour poursuivre **Paris 3D** (`https://paris-en-3d.github.io/`).

---

## 0. État actuel (en local, prêt à déployer)

- **7 Monuments complets (3D haute fidélité + visite guidée + audio-guide)** :
  1. Église Saint-Eustache (`saint-eustache`)
  2. La Tour Eiffel (`tour-eiffel`)
  3. Arc de Triomphe de l'Étoile (`arc-de-triomphe`)
  4. Palais Garnier (`palais-garnier`)
  5. Cathédrale Notre-Dame de Paris (`notre-dame`)
  6. Basilique du Sacré-Cœur de Montmartre (`sacre-coeur`)
  7. Le Panthéon (`pantheon`)
- **32 Monuments « Découverte » cliquables en 3D** (repères bleu saphir, fiche écrite uniquement sans visite guidée, 85 photos WebP curatées — 189 photos au total sur 84 entrées dans `photos/manifest.json`) :
  - **5 grands monuments à modéliser en complet** (affichés en haut de liste avec le badge `À modéliser`) : Louvre, Orsay, Grand Palais, Centre Pompidou, Fondation Louis Vuitton.
  - **18 monuments demandés** : Sainte-Chapelle, Invalides & Dôme, Petit Palais, Conciergerie, Palais du Luxembourg, Pont Alexandre-III, Place de la Concorde & Obélisque, Palais-Royal & Colonnes de Buren, Bourse de Commerce (coupole refaite en zinc + verrière nervurée opaque), Hôtel de Ville, Place des Vosges, La Madeleine, Saint-Sulpice, Pont-Neuf, Tour Saint-Jacques, Institut de France, Colonne Vendôme, Colonne de Juillet (Bastille).
  - **9 bonus** : Palais Bourbon (Assemblée nationale), Arc du Carrousel, Moulin Rouge, Tour Montparnasse, Gare de Lyon, Grande Mosquée de Paris, Buttes-Chaumont, Palais de l'Élysée, Place de la République.
- **Note Git** : les ajouts des 32 monuments Découverte, des 85 photos WebP, de la coupole Bourse de Commerce et du menu avec recherche sont prêts en local (non encore poussés sur `origin/main` — dernier commit en ligne : `708eaa5`).

---

## 1. Étape 1 — Vraie carte OpenStreetMap 3D de Paris & graphe piéton ✅ TERMINÉE

- [x] **Extract officiel OpenStreetMap Paris intra-muros** compilé hors-ligne via `scripts/build_paris_osm.py` (Python `osmium` + `shapely` + `mapbox-earcut` dans `scripts/.venv`).
- [x] **`data/paris-osm-buildings.bin`** (**4,48 Mo brut / 2,14 Mo gzip**) : **38 401 vrais îlots/immeubles parisiens** (dont **8 963 multipolygones à cours intérieures**) en **2 draw calls**, toits mansardés zinc/ardoise, relief conformé sur Montmartre & Sainte-Geneviève, et fenêtres illuminées la nuit.
- [x] **`data/paris-osm-streets.bin`** (**0,17 Mo brut / 0,11 Mo gzip**) : **12 495 vrais tronçons de rues** (grands boulevards, avenues rayonnantes de l'Étoile, ruelles du Marais et du Quartier Latin) en **2 draw calls**, raccordés sans coupure aux 7 quartiers détaillés.
- [x] **`data/paris-routing.bin`** (**1,24 Mo brut / 0,63 Mo gzip**) : graphe piéton complet contracté de **45 717 carrefours**, **54 004 arêtes** et **5 115 noms de rues** (prêt pour le calcul A* rue par rue de l'Étape 3).
- [x] **Total léger pour GitHub Pages** : **5,90 Mo brut / 2,89 Mo gzip** (seulement **2,25 Mo gzip** au chargement initial) • **0 erreur console** • **~30–35 FPS** en contrôle navigateur WebView (60 FPS natif GPU) • ~66–187 draw calls selon la vue.

---

## 2. Étape 2 — Ajouter ~24 lieux emblématiques pour densifier toute la carte ✅ TERMINÉE

Chaque lieu dispose désormais de sa silhouette 3D fusionnée (coût GPU quasi nul), son repère bleu saphir cliquable, sa fiche écrite (description + anecdote + durée de visite `visitMinutes`, sans visite guidée) et 2 à 3 photos WebP Wikimedia Commons vérifiées visuellement (**65 nouvelles photos WebP** → **254 photos sur 108 fiches** dans `photos/manifest.json`, **63 lieux parisiens au total**).

### A. Déjà bâtis en 3D dans `paris-world.js` / `tour-eiffel.js` (11 lieux)
- [x] **Jardin des Tuileries & Musée de l'Orangerie** (1er — + Grand Bassin, Orangerie & Jeu de Paume)
- [x] **Palais de Chaillot & Esplanade du Trocadéro** (16e)
- [x] **Place de la Nation** (11e / 12e — *Triomphe de la République* & + Colonnes du Trône)
- [x] **Place du Châtelet & Fontaine du Palmier** (1er / 4e — les deux théâtres jumeaux)
- [x] **Palais Brongniart — Ancienne Bourse** (2e)
- [x] **Place Denfert-Rochereau & Catacombes de Paris** (14e — *Lion de Belfort*)
- [x] **Canal Saint-Martin & Rotonde de la Villette** (10e / 19e)
- [x] **Cimetière du Père-Lachaise** (20e)
- [x] **Jardin des Plantes & Grande Galerie de l'Évolution** (5e — + nef Grande Galerie)
- [x] **Parc Monceau** (8e — + Naumachie & Rotonde de Chartres)
- [x] **Gare du Nord** (10e)

### B. Nouvelles silhouettes reconnaissables ajoutées (13 lieux)
- [x] **La Sorbonne** (5e — coupole baroque de la chapelle Sainte-Ursule)
- [x] **Église Saint-Germain-des-Prés** (6e — clocher roman XIe siècle, Café de Flore & Deux Magots)
- [x] **BnF François-Mitterrand** (13e — les 4 tours en L en forme de livres ouverts + jardin-forêt)
- [x] **Opéra Bastille** (12e — vaisseau de verre & granit face à la Colonne de Juillet)
- [x] **Institut du Monde Arabe** (5e — façade aux moucharabiehs de Jean Nouvel)
- [x] **Pont de Bir-Hakeim & Statue de la Liberté** (15e / 16e — Île aux Cygnes + Statue de la Liberté)
- [x] **Maison de la Radio et de la Musique** (16e — grand anneau circulaire blanc & tour 68 m)
- [x] **La Géode, Parc de la Villette & Philharmonie** (19e — sphère miroir, Cité des Sciences, Folies & Philharmonie)
- [x] **Observatoire de Paris** (14e — méridien de Paris, Claude Perrault & Coupole Arago)
- [x] **Arènes de Lutèce** (5e — amphithéâtre gallo-romain à gradins en pierre)
- [x] **Galeries Lafayette Haussmann** (9e — coupole Art nouveau en vitrail)
- [x] **Place des Victoires** (1er / 2e — place circulaire de Mansart & Louis XIV)
- [x] **Place Dauphine & Square du Vert-Galant** (1er — pointe ouest de l'Île de la Cité)

---

## 3. Étape 3 — Planificateur d'Itinéraires Touristiques 3D (sur vraies rues OSM) ✅ TERMINÉE

Objectif atteint : Paris 3D est désormais un véritable outil de préparation de séjour à Paris, 100 % côté client (GitHub Pages), avec chargement paresseux de `data/paris-routing.bin` (~0,63 Mo gzip).

### Fonctionnalités livrées & vérifiées
- [x] **Bouton `Itinéraires` dans le bandeau supérieur** ouvrant un panneau latéral gauche accessible (cohabitation parfaite avec les fiches Découverte à droite, 2 onglets WAI-ARIA) :
  1. [x] **6 Parcours clés en main** (5 Demi-journées + 1 Journée complète « Le Grand Classique de Paris »).
  2. [x] **Itinéraire sur mesure (2 à 6 lieux parmi les 63 sites)** :
     - Recherche instantanée, choix Demi-journée (4h) / Journée complète (8h) et jauge native `<progress>` de durée totale.
     - **Optimisation exacte de l'ordre** (TSP chemin ouvert en JS sur les vraies distances piétonnes OSM) pour éviter tout aller-retour.
     - **Suggestions automatiques « Sur ton chemin »** : détection des monuments situés à `< 340 m` des vraies rues empruntées, avec cases à cocher accessibles pour enrichir le parcours en un clic.
     - **Distances & temps réels** : distance piétonne rue par rue (`km`), temps de marche, badge `Métro conseillé` (> 2,2 km), badge `Traversée Seine`, temps de visite par lieu (`visitMinutes`) et liste des vraies rues parisiennes empruntées.
- [x] **Visualisation & immersion 3D** :
  - **Tracé lumineux 3D rue par rue** (`TubeGeometry` doré + halo lumineux + comète animée + médaillons numérotés `1..N` calculés par A* sur `data/paris-routing.bin` en ~4 ms).
  - **Cadrage panoramique automatique** englobant tout l'itinéraire.
  - **Mode « Prévisualiser ma journée en 3D »** : survol drone le long des rues d'étape en étape avec évolution synchronisée du soleil de 09h00 jusqu'à 21h15 (illuminations nocturnes).
- [x] **Partage & usage sur le terrain** :
  - **Bouton « Google Maps (à pied) »** générant l'itinéraire piéton multi-étapes exact depuis les coordonnées GPS de `paris-data.js`.
  - **Lien partageable dans l'URL** (`#itineraire=louvre,sainte-chapelle,notre-dame,pantheon`) avec restauration automatique au chargement.

---

## 4. Étape 4 — Modélisation complète & visites guidées des 5 grands monuments restants

*(Déjà marqués `plannedFull: true` — badge `À modéliser` en haut du menu Monuments)*

1. [ ] **Musée du Louvre & Pyramide** (`louvre`)
2. [ ] **Musée d'Orsay** (`orsay`)
3. [ ] **Le Grand Palais** (`grand-palais`)
4. [ ] **Centre Georges-Pompidou** (`pompidou`)
5. [ ] **Fondation Louis Vuitton** (`fondation-lv`)

---

## 5. Déploiement

- Pousser sur `origin/main` (`https://github.com/paris-en-3D/paris-en-3d.github.io.git`) après validation locale et vérifier `https://paris-en-3d.github.io/`.
