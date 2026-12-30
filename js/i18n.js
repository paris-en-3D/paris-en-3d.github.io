/**
 * ============================================================================
 * SYSTÈME BILINGUE FR / EN POUR PARIS 3D EXPLORATEUR
 * - Détection automatique : si la langue du navigateur n'est pas française,
 *   l'application démarre automatiquement en anglais (sauf choix enregistré).
 * - Surcharge URL possible (?lang=en ou ?lang=fr) + persistance localStorage.
 * - Chargement paresseux du dictionnaire complet data/i18n-en.json (63 monuments,
 *   11 visites guidées, 79 POIs, 6 parcours & 18 brasseries).
 * ============================================================================
 */

const STORAGE_KEY = 'paris3d_lang';

const UI_STRINGS = {
  fr: {
    pageTitle: 'Paris 3D — Explorateur Architectural à l’Échelle Réelle',
    loadingTitle: 'Paris 3D Explorateur',
    loadingSub: 'Échelle réelle 1:1 • 14 visites 3D complètes & 53 lieux parisiens cliquables',
    loadingStatus: 'Génération de Paris, de la Seine et des monuments…',
    brandSubtitle: 'Échelle réelle 1:1',
    btnItineraries: 'Itinéraires',
    btnCruise: 'Croisière',
    weatherTitle: 'Météo',
    weatherClear: 'Beau temps',
    weatherRain: 'Pluie',
    weatherMist: 'Brume',
    weatherSnow: 'Neige',
    citySounds: 'Sons de la ville',
    weatherButton: 'Météo et sons',
    photoButton: 'Prendre une photo de Paris',
    photoShort: 'Photo',
    photoTitle: 'Mode photo',
    photoLens: 'Focale',
    photoBlur: 'Flou d’arrière-plan',
    photoTilt: 'Inclinaison',
    photoHour: 'Heure',
    photoFormat: 'Format',
    photoScreen: 'Écran',
    photoLook: 'Ambiance',
    photoNatural: 'Naturelle',
    photoGolden: 'Dorée',
    photoCool: 'Froide',
    photoMono: 'Noir et blanc',
    photoGrid: 'Grille',
    photoShoot: 'Prendre la photo',
    photoClose: 'Quitter',
    photoNone: 'Aucun',
    photoHint: 'Glissez pour cadrer, cliquez dans l’image pour choisir la zone nette.',
    photoFocusHint: 'Zone nette choisie. Augmentez le flou pour voir l’effet.',
    photoSaved: 'Photo enregistrée dans vos téléchargements ({w} × {h}).',
    photoError: 'La photo n’a pas pu être enregistrée. Essayez en mode Éco.',
    dronePhoto: 'Prendre une photo',
    droneHour: 'Heure',
    droneSunPlay: 'Faire défiler la journée',
    droneNight: 'Nuit. N : revenir au jour.',
    droneDay: 'Jour. N : passer à la nuit.',
    droneShort: 'Drone',
    droneButton: 'Piloter un drone au-dessus de Paris',
    droneAlt: 'de haut',
    droneFrom: 'du départ',
    droneCine: 'Ciné',
    droneNormal: 'Normal',
    droneSport: 'Sport',
    droneRace: 'Course',
    droneOrbit: 'Tourner autour',
    droneReturn: 'Retour au départ',
    droneView: 'Voir le drone',
    droneHelp: 'Flèches haut et bas : avancer, reculer. Gauche et droite : tourner. Q et D : glisser de côté. Espace : monter. Maj : descendre. Molette ou souris glissée : orienter la caméra. P : photo. N : jour ou nuit. Cliquez sur la carte pour y aller tout seul.',
    droneHelpTouch: 'Pouce gauche : monter, descendre, tourner. Pouce droit : avancer et glisser de côté. Glissez sur l’image pour orienter la caméra.',
    droneMode_cine: 'Ciné : lent et très doux, pour de belles images. Les capteurs évitent les murs.',
    droneMode_normal: 'Normal : jusqu’à 50 km/h. Les capteurs évitent les murs.',
    droneMode_sport: 'Sport : jusqu’à 94 km/h. Les capteurs sont coupés, attention aux façades !',
    droneMode_course: 'Course : jusqu’à 150 km/h, caméra fixée au drone, aucune aide. Accrochez-vous !',
    droneManual: 'Vous avez repris les commandes.',
    droneGoto: 'En route : {d}. Touchez une commande pour reprendre la main.',
    droneArrived: 'Vous êtes arrivé.',
    droneHome: 'Retour au point de départ. Touchez une commande pour reprendre la main.',
    droneBack: 'Retour au point de départ réussi.',
    droneOrbiting: 'Le drone tourne autour de : {p}. Touchez une commande pour reprendre la main.',
    droneNoPlace: 'Aucun monument à moins de 900 m. Rapprochez-vous un peu.',
    droneObstacle: 'Obstacle à',
    droneLanded: 'Posé. Espace pour redécoller.',
    droneCrash: 'Crash ! Les hélices n’ont pas aimé.',
    droneSpare: 'Un drone de rechange a décollé.',
    droneEdge: 'Limite de la maquette : le drone fait demi-tour.',
    droneStartChoose: 'Décoller d’ailleurs…',
    bikeShort: 'À vélo',
    bikeButton: 'Se balader à vélo dans Paris',
    bikeAuto: 'Balade tranquille',
    bikeBell: 'Sonnette',
    bikeSpace: 'Espace',
    bikeMouse: 'Diriger à la souris',
    bikeNext: 'Prochain carrefour',
    bikeStreetUnknown: 'Paris',
    bikeHelp: 'Flèches ou ZQSD : haut pour pédaler, bas pour freiner, Maj pour sprinter. Freinez en tournant pour déraper. T : le vélo se promène tout seul. Cliquez sur la carte pour choisir où aller.',
    bikeHelpTouch: 'Touchez « Balade tranquille » pour partir, ou « Diriger à la souris » pour pédaler du doigt. Glissez pour regarder autour.',
    bikeAutoOn: 'Balade tranquille : le vélo suit la rue. Une flèche suffit pour reprendre le guidon.',
    bikeAutoOff: 'Vous avez repris le guidon.',
    bikeMouseHelp: 'Bouton gauche : pédaler. Bouton droit : freiner. Déplacez la souris à gauche ou à droite pour tourner.',
    bikeReset: 'Me remettre sur la rue',
    bikeGoal: 'Destination choisie, à {d}. Suivez le tracé bleu, ou appuyez sur T pour vous laisser conduire.',
    bikeGoalAuto: 'Destination choisie, à {d}. Le vélo vous y emmène.',
    bikeStuck: 'Le vélo est bloqué par la circulation : à vous de le dégager, ou appuyez sur R.',
    bikeArrived: 'Vous êtes arrivé.',
    bikeNoStreet: 'Aucune rue ouverte au vélo à cet endroit. Essayez un peu plus loin.',
    bikeStart: 'Partir d’un autre quartier',
    bikeStartChoose: 'Partir d’ailleurs…',
    bikeStartView: 'Là où regardait la vue aérienne',
    gameButton: 'Jouer à retrouver des lieux de Paris',
    gameShort: 'Jeu',
    passportShort: 'Passeport',
    timeShort: 'Époques',
    itinTabStay: 'Mon séjour',
    gameTitle: 'Où est-ce dans Paris ?',
    gameQuit: 'Quitter le jeu',
    gameIntro: 'Cinq lieux à retrouver dans la ville, à partir d’une photo ou d’un indice. Survolez Paris, cliquez pour poser votre épingle, puis validez.',
    gameEasy: 'Grands classiques',
    gameEasySub: 'Les lieux que tout le monde connaît',
    gameHard: 'Connaisseurs',
    gameHardSub: 'Pour ceux qui aiment flâner',
    gameBest: 'Record : {n} points',
    gamePhotoAlt: 'Photo du lieu à retrouver',
    gameHowTo: 'Glissez pour tourner, clic droit pour vous déplacer, molette pour approcher. Cliquez à l’endroit de votre choix.',
    gameHowToTouch: 'Un doigt pour tourner, deux doigts pour vous déplacer ou approcher. Touchez l’endroit de votre choix.',
    gamePinned: 'Épingle posée. Cliquez ailleurs pour la déplacer.',
    gameDistrict: 'Quartier :',
    gameHintClue: 'Lire l’indice (−20 %)',
    gameHintPhoto: 'Voir la photo (−20 %)',
    gameHintDistrict: 'Quel quartier ? (−20 %)',
    gameValidate: 'Valider',
    gamePoints: '{n} points',
    gameFound: 'Bravo, vous y êtes !',
    gameDistance: 'Votre épingle était à {d}.',
    gameNext: 'Lieu suivant',
    gameResult: 'Voir mon score',
    gameTotal: '{n} points sur {max}',
    gameRank1: 'Vous débarquez du train ? Une petite promenade, et on recommence.',
    gameRank2: 'Beau début : vous connaissez les grands axes.',
    gameRank3: 'Vrai flâneur : Paris commence à vous appartenir.',
    gameRank4: 'Titi parisien ! La ville n’a plus de secret pour vous.',
    gameAgain: 'Une autre partie ?',
    cruisePause: 'Pause',
    cruiseResume: 'Reprendre',
    cruiseAudio: 'Audio',
    cruiseMuted: 'Muet',
    cruiseSubtitles: 'Texte',
    cruiseDusk: 'Crépuscule → nuit',
    cruiseDay: 'Jour 15h',
    cruiseSunset: 'Coucher 20h15',
    cruiseNight: 'Nuit 21h30',
    cruiseDragHint: 'Glisser 360° • Double-clic centrer',
    cruiseCinema: 'Mode Cinéma',
    cruiseCinemaExit: 'Quitter Cinéma',
    cruisePhoto: 'Carte postale HD',
    cruisePhotoSaved: '📸 Carte postale enregistrée !',
    modeDrone: 'Ciel',
    modeWalk: 'Piéton',
    btnImmersion: 'Immersion',
    sunLabel: 'Soleil',
    qualEco: 'Éco',
    qualBalanced: 'Équilibré',
    qualUltra: 'Ultra',
    shortcutCamera: 'Caméra',
    btnMetro: 'Métro',
    btnMarkers: 'Repères',
    monumentsEyebrow: 'Carte 1:1 de Paris • 67 lieux',
    monumentsTitle: 'Monuments & Lieux de Paris',
    monumentsSearchPlaceholder: 'Rechercher un monument, un pont, un arrondissement (ex. Invalides, 1er)…',
    monumentsGroupDetailed: 'Visites 3D complètes (11)',
    monumentsGroupDiscovery: 'Lieux & Monuments Découverte (52)',
    monumentsNoResults: 'Aucun lieu trouvé pour « {q} ».',
    sidebarEyebrow: 'Visite Guidée',
    sidebarCloseTitle: 'Masquer la visite guidée',
    sidebarIntro: 'Lance la visite audio guidée (tour 360° historique + les étapes clés), ou clique sur un repère doré.',
    btnTourPlay: 'Lancer la visite audio',
    btnTourPlayFrom: 'Lancer depuis l’étape {i}',
    btnTourPause: 'Mettre en pause',
    btnTourResume: 'Reprendre la visite',
    tourPrologueStatus: 'Tour 360°…',
    tourPausedStatus: 'Visite en pause',
    tourStepBadge: 'Étape {i} / {n}',
    tourPrologueBadge: 'Prologue • Vue 360°',
    tourDiscoveryBadge: 'Fiche Découverte',
    btnPrev: '← Précédent',
    btnNext: 'Suivant →',
    btnExploreHere: 'Explorer ici',
    anecdoteLabel: '✦ Anecdote architecturale',
    practicalTitle: 'Infos pratiques et conseils',
    practicalHours: 'Horaires',
    practicalPrice: 'Tarif',
    practicalFree: 'Gratuit',
    practicalDuration: 'Durée',
    practicalChecked: 'Horaires et tarifs relus le {d}. À confirmer avant de partir.',
    practicalMetro: 'Métro',
    practicalCta: 'Billetterie / Site officiel ↗',
    discoveryHint: 'Monument en vue découverte • Clique sur « Visite complète » pour explorer un des 11 grands monuments détaillés.',
    itinEyebrow: 'Rues réelles OpenStreetMap • 67 lieux',
    itinTitle: 'Planifier ma visite',
    itinTabPresets: 'Parcours prêts',
    itinTabCustom: 'Sur mesure',
    itinIntro: 'Choisis un parcours demi-journée ou journée complète : Paris 3D trace le chemin piéton réel rue par rue.',
    itinDurHalf: 'Demi-journée (4h)',
    itinDurFull: 'Journée (8h)',
    itinCountLabel: '{n} / 6 lieux choisis',
    itinEmptyHint: 'Sélectionne 2 à 6 lieux ci-dessous pour générer ton parcours rue par rue.',
    itinOptimize: 'Optimiser l’ordre automatiquement (sans aller-retour)',
    itinSearchPlaceholder: 'Ajouter un lieu (ex. Louvre, Montmartre, Marais, 5e)…',
    itinComputeBtn: 'Tracer mon itinéraire sur les rues de Paris',
    itinSuggestionsEyebrow: '✦ Sur ton chemin (détour < 4 min)',
    itinRoadmapEyebrow: 'Feuille de route rue par rue',
    itinHide: 'Masquer',
    itinShow: 'Afficher',
    itinHideRoute: 'Masquer le tracé',
    itinShowRoute: 'Afficher le tracé',
    itinFrameAll: 'Vue globale',
    itinPreviewStart: 'Prévisualiser ma journée en 3D',
    itinPreviewResume: 'Reprendre l’aperçu 3D',
    itinPreviewStop: 'Arrêter l’aperçu 3D',
    itinGmaps: 'Google Maps (à pied) ↗',
    itinFavAdd: '☆ Favori',
    itinFavSaved: '★ Enregistré',
    itinFavoritesEyebrow: '★ Mes parcours favoris',
    itinFavAddedStatus: 'Parcours enregistré dans tes favoris !',
    itinFavRemovedStatus: 'Parcours retiré de tes favoris.',
    itinFavStopsCount: '{n} étapes',
    itinShare: 'Copier le lien',
    itinClear: 'Effacer le tracé 3D',
    itinKpiWalk: 'À pied (rues 3D)',
    itinKpiWalkTime: 'Marche totale',
    itinKpiTotal: 'Durée totale',
    itinDepart: 'Départ',
    itinLunchToggle: '🍽️ Pause déjeuner (1h15)',
    itinPaceLabel: 'Rythme réaliste • {budget}',
    itinBudgetHalf: 'Demi-journée',
    itinBudgetFull: 'Journée',
    itinVisitMin: 'Visite ~{m} min',
    itinLunchBadge: '🍽️ Pause déjeuner • {start} – {end}',
    itinLunchSwap: '↻ Autre adresse',
    itinWalkAway: 'à {m} min à pied',
    itinWalkPill: '{dist} • {m} min à pied',
    itinMetroBadge: 'Métro conseillé (~{m} min)',
    itinBridgeBadge: 'Traversée Seine',
    itinVia: 'Via {streets}',
    itinViaDefault: 'Voies piétonnes & parcs',
    itinAddedNote: 'Inclus dans le parcours (+{m} min)',
    itinSuggestNote: 'À {d} m du trajet • {between} (+{m} min)',
    itinDayStart: 'Départ de ta journée dans Paris',
    itinStepTitle: 'Étape {i}/{n} • {name}',
    itinOnTheWay: 'En route vers {name}',
    itinPostcardStep: 'Étape {i} / {n} • {time}',
    itinPause: 'Pause',
    itinResume: 'Reprendre',
    itinMusic: 'Musique',
    itinVoice: 'Voix off',
    itinQuit: 'Quitter',
    itinLoadingGraph: 'Chargement des 50 000 carrefours de Paris & calcul A*…',
    itinReadyStatus: 'Itinéraire prêt ({src}) : {n} étapes, {dist} à pied ({dur} au total).',
    itinClearedStatus: 'Tracé effacé.',
    itinCopiedStatus: 'Lien d’itinéraire copié dans le presse-papiers !',
    itinPreviewDone: 'Prévisualisation de ta journée terminée !',
    phaseDawn: 'Aube',
    phaseMorning: 'Matinée',
    phaseZenith: 'Zénith',
    phaseAfternoon: 'Après-midi',
    phaseGolden: 'Heure dorée',
    phaseDusk: 'Crépuscule',
    phaseNight: 'Nuit bleutée',
    zoneFlyover: 'Survol • {name}',
    zoneSeine: 'Paris • Rives de la Seine',
  },
  en: {
    pageTitle: 'Paris 3D — True-Scale Architectural Explorer',
    loadingTitle: 'Paris 3D Explorer',
    loadingSub: 'True 1:1 scale • 14 full 3D guided tours & 53 clickable Paris landmarks',
    loadingStatus: 'Building Paris, the Seine and its landmarks…',
    brandSubtitle: 'True 1:1 scale',
    btnItineraries: 'Itineraries',
    btnCruise: 'Cruise',
    weatherTitle: 'Weather',
    weatherClear: 'Clear',
    weatherRain: 'Rain',
    weatherMist: 'Mist',
    weatherSnow: 'Snow',
    citySounds: 'City sounds',
    weatherButton: 'Weather and sounds',
    photoButton: 'Take a photo of Paris',
    photoShort: 'Photo',
    photoTitle: 'Photo mode',
    photoLens: 'Focal length',
    photoBlur: 'Background blur',
    photoTilt: 'Tilt',
    photoHour: 'Time',
    photoFormat: 'Format',
    photoScreen: 'Screen',
    photoLook: 'Look',
    photoNatural: 'Natural',
    photoGolden: 'Golden',
    photoCool: 'Cool',
    photoMono: 'Black and white',
    photoGrid: 'Grid',
    photoShoot: 'Take the photo',
    photoClose: 'Exit',
    photoNone: 'None',
    photoHint: 'Drag to frame the shot, click in the picture to choose what is in focus.',
    photoFocusHint: 'Focus point set. Increase the blur to see the effect.',
    photoSaved: 'Photo saved to your downloads ({w} × {h}).',
    photoError: 'The photo could not be saved. Try Eco mode.',
    dronePhoto: 'Take a photo',
    droneHour: 'Time',
    droneSunPlay: 'Play the day',
    droneNight: 'Night. N: back to daytime.',
    droneDay: 'Daytime. N: switch to night.',
    droneShort: 'Drone',
    droneButton: 'Fly a drone over Paris',
    droneAlt: 'high',
    droneFrom: 'from start',
    droneCine: 'Cine',
    droneNormal: 'Normal',
    droneSport: 'Sport',
    droneRace: 'Racing',
    droneOrbit: 'Circle around',
    droneReturn: 'Return to start',
    droneView: 'See the drone',
    droneHelp: 'Up and down arrows: forward, back. Left and right: turn. A and D: slide sideways. Space: climb. Shift: descend. Wheel or mouse drag: aim the camera. P: photo. N: day or night. Click the map to fly there automatically.',
    droneHelpTouch: 'Left thumb: climb, descend, turn. Right thumb: forward and sideways. Drag the picture to aim the camera.',
    droneMode_cine: 'Cine: slow and very smooth, for beautiful shots. Sensors avoid walls.',
    droneMode_normal: 'Normal: up to 50 km/h. Sensors avoid walls.',
    droneMode_sport: 'Sport: up to 94 km/h. Sensors are off, watch out for façades!',
    droneMode_course: 'Racing: up to 150 km/h, camera fixed to the drone, no assistance. Hold on!',
    droneManual: 'You are back in control.',
    droneGoto: 'On the way: {d}. Touch any control to take over.',
    droneArrived: 'You have arrived.',
    droneHome: 'Returning to the starting point. Touch any control to take over.',
    droneBack: 'Back at the starting point.',
    droneOrbiting: 'The drone is circling: {p}. Touch any control to take over.',
    droneNoPlace: 'No landmark within 900 m. Get a little closer.',
    droneObstacle: 'Obstacle at',
    droneLanded: 'Landed. Press Space to take off again.',
    droneCrash: 'Crash! The propellers did not like that.',
    droneSpare: 'A spare drone has taken off.',
    droneEdge: 'Edge of the model: the drone is turning back.',
    droneStartChoose: 'Take off elsewhere…',
    bikeShort: 'Bike',
    bikeButton: 'Ride a bike around Paris',
    bikeAuto: 'Easy ride',
    bikeBell: 'Bell',
    bikeSpace: 'Space',
    bikeMouse: 'Steer with the mouse',
    bikeNext: 'Next junction',
    bikeStreetUnknown: 'Paris',
    bikeHelp: 'Arrow keys or WASD: up to pedal, down to brake, Shift to sprint. Brake while turning to skid. T: the bike rides by itself. Click the map to choose where to go.',
    bikeHelpTouch: 'Tap “Easy ride” to set off, or “Steer with the mouse” to pedal with your finger. Drag to look around.',
    bikeAutoOn: 'Easy ride: the bike follows the street. Press any arrow key to take over.',
    bikeAutoOff: 'You are steering again.',
    bikeMouseHelp: 'Left button: pedal. Right button: brake. Move the mouse left or right to turn.',
    bikeReset: 'Put me back on the street',
    bikeGoal: 'Destination set, {d} away. Follow the blue line, or press T to be taken there.',
    bikeGoalAuto: 'Destination set, {d} away. The bike is taking you there.',
    bikeStuck: 'The bike is stuck in traffic: steer it out, or press R.',
    bikeArrived: 'You have arrived.',
    bikeNoStreet: 'No rideable street there. Try a little further.',
    bikeStart: 'Start from another district',
    bikeStartChoose: 'Start elsewhere…',
    bikeStartView: 'Where the aerial view was looking',
    gameButton: 'Play: find places in Paris',
    gameShort: 'Game',
    passportShort: 'Passport',
    timeShort: 'Time travel',
    itinTabStay: 'My trip',
    gameTitle: 'Where in Paris is it?',
    gameQuit: 'Quit the game',
    gameIntro: 'Five places to find in the city, from a photo or a clue. Fly over Paris, click to drop your pin, then confirm.',
    gameEasy: 'Great classics',
    gameEasySub: 'The places everyone knows',
    gameHard: 'Connoisseurs',
    gameHardSub: 'For those who love to wander',
    gameBest: 'Best: {n} points',
    gamePhotoAlt: 'Photo of the place to find',
    gameHowTo: 'Drag to turn, right-drag to move, scroll to get closer. Click the spot you choose.',
    gameHowToTouch: 'One finger to turn, two fingers to move or zoom. Tap the spot you choose.',
    gamePinned: 'Pin dropped. Click elsewhere to move it.',
    gameDistrict: 'District:',
    gameHintClue: 'Read the clue (−20%)',
    gameHintPhoto: 'See the photo (−20%)',
    gameHintDistrict: 'Which district? (−20%)',
    gameValidate: 'Confirm',
    gamePoints: '{n} points',
    gameFound: 'Well done, you found it!',
    gameDistance: 'Your pin was {d} away.',
    gameNext: 'Next place',
    gameResult: 'See my score',
    gameTotal: '{n} points out of {max}',
    gameRank1: 'Just off the train? Take a little stroll and try again.',
    gameRank2: 'A good start: you know the main landmarks.',
    gameRank3: 'A true flâneur: Paris is becoming yours.',
    gameRank4: 'A real Parisian! The city has no secrets from you.',
    gameAgain: 'Another round?',
    cruisePause: 'Pause',
    cruiseResume: 'Resume',
    cruiseAudio: 'Audio',
    cruiseMuted: 'Muted',
    cruiseSubtitles: 'Text',
    cruiseDusk: 'Dusk → night',
    cruiseDay: 'Day 3 PM',
    cruiseSunset: 'Sunset 8:15 PM',
    cruiseNight: 'Night 9:30 PM',
    cruiseDragHint: 'Drag 360° • Double-click recenter',
    cruiseCinema: 'Cinema Mode',
    cruiseCinemaExit: 'Exit Cinema',
    cruisePhoto: 'Save Postcard',
    cruisePhotoSaved: '📸 Postcard saved!',
    modeDrone: 'Sky',
    modeWalk: 'Walk',
    btnImmersion: 'Immersion',
    sunLabel: 'Sun',
    qualEco: 'Eco',
    qualBalanced: 'Balanced',
    qualUltra: 'Ultra',
    shortcutCamera: 'Camera',
    btnMetro: 'Metro',
    btnMarkers: 'Pins',
    monumentsEyebrow: '1:1 Map of Paris • 67 landmarks',
    monumentsTitle: 'Paris Monuments & Landmarks',
    monumentsSearchPlaceholder: 'Search a monument, bridge, or district (e.g. Louvre, 7th)…',
    monumentsGroupDetailed: 'Full 3D Guided Tours (11)',
    monumentsGroupDiscovery: 'Discovery Landmarks (52)',
    monumentsNoResults: 'No landmarks found for “{q}”.',
    sidebarEyebrow: 'Guided Tour',
    sidebarCloseTitle: 'Hide guided tour',
    sidebarIntro: 'Start the audio guided tour (360° historical flyover + key stops), or click any golden marker.',
    btnTourPlay: 'Start audio tour',
    btnTourPlayFrom: 'Start from stop {i}',
    btnTourPause: 'Pause tour',
    btnTourResume: 'Resume tour',
    tourPrologueStatus: '360° Flyover…',
    tourPausedStatus: 'Tour paused',
    tourStepBadge: 'Stop {i} / {n}',
    tourPrologueBadge: 'Prologue • 360° View',
    tourDiscoveryBadge: 'Discovery Card',
    btnPrev: '← Previous',
    btnNext: 'Next →',
    btnExploreHere: 'Explore here',
    anecdoteLabel: '✦ Architectural Note',
    practicalTitle: 'Practical info and tips',
    practicalHours: 'Hours',
    practicalPrice: 'Tickets',
    practicalFree: 'Free',
    practicalDuration: 'Duration',
    practicalChecked: 'Hours and prices checked on {d}. Please confirm before you go.',
    practicalMetro: 'Metro',
    practicalCta: 'Official tickets / info ↗',
    discoveryHint: 'Discovery landmark • Switch to one of the 11 complete landmarks for a full interior & exterior 3D guided tour.',
    itinEyebrow: 'Real OpenStreetMap Streets • 67 landmarks',
    itinTitle: 'Plan my visit',
    itinTabPresets: 'Curated walks',
    itinTabCustom: 'Custom',
    itinIntro: 'Choose a half-day or full-day walk: Paris 3D traces the real street-by-street pedestrian route.',
    itinDurHalf: 'Half-day (4h)',
    itinDurFull: 'Full day (8h)',
    itinCountLabel: '{n} / 6 stops selected',
    itinEmptyHint: 'Select 2 to 6 landmarks below to trace your walking itinerary.',
    itinOptimize: 'Auto-optimize stop order (no backtracking)',
    itinSearchPlaceholder: 'Add a landmark (e.g. Louvre, Montmartre, Marais)…',
    itinComputeBtn: 'Trace my route on Paris streets',
    itinSuggestionsEyebrow: '✦ Along your way (< 4 min detour)',
    itinRoadmapEyebrow: 'Street-by-street roadmap',
    itinHide: 'Hide',
    itinShow: 'Show',
    itinHideRoute: 'Hide route',
    itinShowRoute: 'Show route',
    itinFrameAll: 'Full view',
    itinPreviewStart: 'Preview my day in 3D',
    itinPreviewResume: 'Resume 3D preview',
    itinPreviewStop: 'Stop 3D preview',
    itinGmaps: 'Google Maps (walk) ↗',
    itinFavAdd: '☆ Save favorite',
    itinFavSaved: '★ Saved',
    itinFavoritesEyebrow: '★ My saved itineraries',
    itinFavAddedStatus: 'Itinerary saved to your favorites!',
    itinFavRemovedStatus: 'Itinerary removed from your favorites.',
    itinFavStopsCount: '{n} stops',
    itinShare: 'Copy link',
    itinClear: 'Clear 3D route',
    itinKpiWalk: 'Walking (3D streets)',
    itinKpiWalkTime: 'Total walk',
    itinKpiTotal: 'Total duration',
    itinDepart: 'Start',
    itinLunchToggle: '🍽️ Lunch break (1h15)',
    itinPaceLabel: 'Realistic pace • {budget}',
    itinBudgetHalf: 'Half-day',
    itinBudgetFull: 'Full day',
    itinVisitMin: 'Visit ~{m} min',
    itinLunchBadge: '🍽️ Lunch break • {start} – {end}',
    itinLunchSwap: '↻ Another spot',
    itinWalkAway: '{m} min walk',
    itinWalkPill: '{dist} • {m} min walk',
    itinMetroBadge: 'Metro suggested (~{m} min)',
    itinBridgeBadge: 'Seine crossing',
    itinVia: 'Via {streets}',
    itinViaDefault: 'Pedestrian paths & parks',
    itinAddedNote: 'Included in route (+{m} min)',
    itinSuggestNote: '{d} m off route • {between} (+{m} min)',
    itinDayStart: 'Start of your day in Paris',
    itinStepTitle: 'Stop {i}/{n} • {name}',
    itinOnTheWay: 'Walking to {name}',
    itinPostcardStep: 'Stop {i} / {n} • {time}',
    itinPause: 'Pause',
    itinResume: 'Resume',
    itinMusic: 'Music',
    itinVoice: 'Voiceover',
    itinQuit: 'Exit',
    itinLoadingGraph: 'Loading 50,000 Paris intersections & computing route…',
    itinReadyStatus: 'Itinerary ready ({src}): {n} stops, {dist} walking ({dur} total).',
    itinClearedStatus: 'Route cleared.',
    itinCopiedStatus: 'Itinerary link copied to clipboard!',
    itinPreviewDone: 'Your 3D day preview is complete!',
    phaseDawn: 'Dawn',
    phaseMorning: 'Morning',
    phaseZenith: 'Midday',
    phaseAfternoon: 'Afternoon',
    phaseGolden: 'Golden hour',
    phaseDusk: 'Dusk',
    phaseNight: 'Starry night',
    zoneFlyover: 'Flyover • {name}',
    zoneSeine: 'Paris • Banks of the Seine',
  },
};

function detectInitialLang() {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const urlLang = (params.get('lang') || '').toLowerCase();
    if (urlLang === 'en' || urlLang === 'fr') return urlLang;

    try {
      const saved = (window.localStorage.getItem(STORAGE_KEY) || '').toLowerCase();
      if (saved === 'en' || saved === 'fr') return saved;
    } catch {
      // Ignore storage errors
    }

    const navLang = (
      (navigator.languages && navigator.languages[0]) ||
      navigator.language ||
      'fr'
    ).toLowerCase();
    return navLang.startsWith('fr') ? 'fr' : 'en';
  }
  return 'fr';
}

let currentLang = detectInitialLang();
let enData = null;
let enDataPromise = null;
const listeners = new Set();

export function getLang() {
  return currentLang;
}

export function isEn() {
  return currentLang === 'en';
}

export function ensureEnDictionary() {
  if (enData) return Promise.resolve(enData);
  if (enDataPromise) return enDataPromise;
  if (typeof fetch !== 'function') return Promise.resolve(null);
  enDataPromise = fetch('./data/i18n-en.json')
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data) enData = data;
      return enData;
    })
    .catch(() => null);
  return enDataPromise;
}

export async function initI18n() {
  if (currentLang === 'en') {
    await ensureEnDictionary();
  }
  applyStaticDomTranslations();
  return currentLang;
}

export async function setLang(nextLang) {
  const normalized = nextLang === 'en' ? 'en' : 'fr';
  if (normalized === 'en') {
    await ensureEnDictionary();
  }
  currentLang = normalized;
  try {
    window.localStorage.setItem(STORAGE_KEY, currentLang);
  } catch {
    // Ignore
  }
  applyStaticDomTranslations();
  listeners.forEach((cb) => {
    try {
      cb(currentLang);
    } catch (e) {
      console.warn('[i18n] listener error:', e);
    }
  });
  return currentLang;
}

export function onLangChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function t(key, vars = null) {
  const dict = UI_STRINGS[currentLang] || UI_STRINGS.fr;
  let str = dict[key] ?? UI_STRINGS.fr[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function getMonumentText(m) {
  if (!m) return null;
  if (currentLang !== 'en' || !enData?.monuments?.[m.id]) {
    return {
      name: m.name,
      shortName: m.shortName,
      district: m.district,
      era: m.era,
      summary: m.summary,
      anecdote: m.anecdote,
    };
  }
  const e = enData.monuments[m.id];
  return {
    name: e.name || m.name,
    shortName: e.shortName || m.shortName,
    district: e.district || m.district,
    era: e.era || m.era,
    summary: e.summary || m.summary,
    anecdote: e.anecdote || m.anecdote,
  };
}

export function getTourIntroText(monumentId, intro) {
  if (!intro) return null;
  const e = currentLang === 'en' ? enData?.tours?.[monumentId]?.intro : null;
  if (!e) return intro;
  return {
    ...intro,
    title: e.title || intro.title,
    era: e.era || intro.era,
    location: e.location || intro.location,
    history: e.history || intro.history,
    anecdote: e.anecdote || intro.anecdote,
    voiceover: e.voiceover || intro.voiceover,
  };
}

export function getTourPoiText(monumentId, poi) {
  if (!poi) return null;
  const e = currentLang === 'en' ? enData?.tours?.[monumentId]?.pois?.[poi.id] : null;
  if (!e) return poi;
  return {
    ...poi,
    shortTitle: e.shortTitle || poi.shortTitle,
    title: e.title || poi.title,
    era: e.era || poi.era,
    location: e.location || poi.location,
    history: e.history || poi.history,
    anecdote: e.anecdote || poi.anecdote,
  };
}

export function getTourFinaleText(monumentId, fallbackFr) {
  if (currentLang === 'en' && enData?.tours?.[monumentId]?.finale) {
    return enData.tours[monumentId].finale;
  }
  return fallbackFr;
}

export function getPresetText(preset) {
  if (!preset) return null;
  const e = currentLang === 'en' ? enData?.presets?.[preset.id] : null;
  if (!e) return preset;
  return {
    ...preset,
    title: e.title || preset.title,
    badge: e.badge || preset.badge,
    tagline: e.tagline || preset.tagline,
  };
}

export function getLunchSpotText(spot) {
  if (!spot) return null;
  const e = currentLang === 'en' ? enData?.lunchSpots?.[spot.id] : null;
  if (!e) return spot;
  return {
    ...spot,
    name: e.name || spot.name,
    district: e.district || spot.district,
    specialty: e.specialty || spot.specialty,
  };
}

export function applyStaticDomTranslations() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = currentLang;
  document.title = t('pageTitle');

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key) el.setAttribute('placeholder', t(key));
  });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const key = el.dataset.i18nTitle;
    if (key) el.setAttribute('title', t(key));
  });

  // Synchronise le sélecteur de langue FR | EN dans le bandeau supérieur
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    const active = btn.dataset.lang === currentLang;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}
