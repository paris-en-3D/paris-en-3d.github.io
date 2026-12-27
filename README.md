# Paris 3D — Explorateur Architectural à l'Échelle Réelle 1:1

Exploration interactive temps réel de Paris à l'échelle 1:1 directement dans le navigateur (WebGL / Three.js) :

- **Démo en ligne :** https://paris-en-3d.github.io/

## Fonctionnalités principales

- **Monuments modélisés en détail :**
  - **Église Saint-Eustache** (extérieur et intérieur complets, grand orgue, chapelle de la Vierge, tombeau de Colbert, triptyque de Keith Haring, quartier des Halles)
  - **La Tour Eiffel** (4 piliers, ascenseurs inclinés animés, 1er et 2e étages, sommet, Champ-de-Mars, Pont d'Iéna et Trocadéro)
  - **Arc de Triomphe de l'Étoile & Avenue des Champs-Élysées** (Place de l'Étoile à 12 avenues, terrasse panoramique, Rond-Point, Grand & Petit Palais, Place de la Concorde)
  - **Aperçus LOD dans Paris :** Louvre, Notre-Dame, Centre Pompidou, Orsay, Palais Garnier, Panthéon, Sacré-Cœur, Fondation Louis Vuitton
- **Visites audio-guidées :** tours panoramiques à 360° et fiches historiques avec narration pré-enregistrée sur les monuments détaillés.
- **Navigation libre :** vue Orbite, Drone et Piéton FPS au sol (1,75 m).
- **Cycle solaire dynamique :** de 06h00 à 22h00 avec éclairage nocturne et scintillement de la Tour Eiffel.
- **Optimisation temps réel :** tissu urbain instancié, LOD multi-niveaux et profils graphiques (`Éco`, `Équilibré`, `Ultra`).

## Sources de la carte

- Rues, bâtiments et itinéraires : © les contributeurs d'OpenStreetMap (ODbL).
- Chaussées, trottoirs et passages piétons : Plan de voirie, Ville de Paris (ODbL).
- Réverbères : Éclairage public, Ville de Paris (ODbL).
- Hauteurs des bâtiments : BD TOPO, IGN (Licence Ouverte 2.0).

## Météo et sons

Le bouton ☀️ du bandeau ouvre le choix de la météo (beau temps, pluie, brume, neige) et le réglage des sons de la ville.
Tous les sons sont fabriqués par le navigateur (`js/sons.js`), sans aucun fichier audio. La météo se trouve dans `js/meteo.js`.
