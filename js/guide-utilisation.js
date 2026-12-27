// guide-utilisation.js - Guide d'utilisation de l'application (accueil > Guide)
// Ménage du 2026-12-10 : rangé en onglets par moment (avant la visite, sur site, au bureau, plus), avec
// une recherche ; chaque texte s'affiche en points courts (une phrase par point), replié par défaut.
// Ne décrit que des fonctionnalités réellement implémentées (voir chaque étape ci-dessous) : pas de
// mode d'emploi générique, pour rester fiable si l'appli évolue sans que ce guide soit mis à jour.
var GUIDE_UTILISATION_ETAPES = [
  {
    icon: 'plus',
    moment: 'avant',
    titre: 'Créer ou reprendre une mission',
    texte: '« Nouvelle mission » puis les informations générales (client, site, n° d’affaire, dates). Pour un site déjà suivi : « Charger un site précédent » (fichier de la mission de l’an dernier) ou « Importer un fichier Rapso (V29 à V31) ». Reviennent les installations, le plan, les schémas, les documents, les étiquettes QR, les notes pratiques, les photos de plaque et de l’an dernier, l’historique des mesures ; les mesures, elles, repartent à zéro.'
  },
  {
    icon: 'list',
    moment: 'avant',
    titre: 'Créer les installations',
    texte: 'Sur site, le plus court : le bouton « + Installation » de l’onglet « Liste », puis décrivez-la en une phrase, tapée ou dictée (« Dicter ») (exemple : Bureau 12, bâtiment A, 45 m³, 2 personnes, soufflage 60, extraction 55). Une ligne par installation. Si elle existe déjà, l’appli propose de l’ouvrir et de la compléter. L’appli montre ce qu’elle a compris avant de créer ; le reste va dans la note de la fiche, jamais au rapport. Avant la visite : « Sélection des installations » : cochez les types présents sur le site. Pour tout créer d’un coup : « Créer les installations par quantités » (menu ⋯) — tapez le nombre par type dans le tableau, ou collez les lignes d’un tableau Excel (type, nombre, bâtiment, nom), ou importez le fichier ; un modèle Excel est fourni. Nouveau client : importez le rapport PDF du contrôle précédent, même d’un autre organisme ; l’appli en tire la liste des installations, avec les débits de l’an dernier quand le rapport les donne, à relire (✕ pour retirer une ligne) avant de créer. Le dossier de valeurs de référence du client s’importe depuis le menu « ⋯ » de la mission (« Importer les valeurs de référence du client ») : cochez les valeurs à reprendre. Pour un laboratoire ou un atelier, le type « Local à pollution spécifique » ; pour une installation qui recycle l’air, « Recyclage de l’air » ; trois types suivent les guides INRS (décapage ED 768, fluides de coupe ED 972, postes aux solvants ED 6049).'
  },
  {
    icon: 'clipboard',
    moment: 'avant',
    titre: 'Préparer la visite',
    texte: 'L’icône des notes, en haut de la mission, les ouvre à tout moment. Menu ⋯ › « Préparer la visite » : notes pratiques du site (accès, clés, nacelle, horaires, contact ; hors rapport, reprises l’an prochain), notes et photos de l’accès de chaque installation (prises depuis le menu ⋯ de la fiche ; sous la photo de la plaque, « Lire la plaque » reprend débit nominal, facteur K et marque), quantités prévues au devis, matériel à emporter déduit des mesures prévues dans les fiches, étalonnage des appareils. Au bureau (pas d’imprimante sur site), « Imprimer les étiquettes QR » : une planche A4 de 3 × 7 étiquettes (type Avery L7160), une par installation, avec son nom pour savoir où la coller ; on peut commencer à n’importe quelle case d’une planche entamée, et réimprimer l’étiquette d’une seule installation depuis sa fiche.'
  },
  {
    icon: 'search',
    moment: 'site',
    titre: 'Retrouver une installation sur site',
    texte: '« Scanner l’étiquette d’une installation », à côté de la recherche (ou l’appareil photo du téléphone, ou la référence imprimée sous le QR) ouvre directement la bonne fiche. Sinon : la liste, « Par bâtiment » ou « Par type », la recherche, les filtres « À faire », « Non satisf. » et « Terminé », ou l’onglet « Plan » et ses épingles.'
  },
  {
    icon: 'edit',
    moment: 'site',
    titre: 'Une installation sur une seule page',
    texte: 'Toutes les cases de l’installation sont sur la même page, en tuiles ; en pointillés, ce qui reste à remplir. Touchez une tuile : elle se remplit dans la barre du bas (pavé, choix, texte, grille de points), la page ne change pas, et OK passe à la case vide suivante. Pendant la frappe, la jauge montre où tombe la valeur par rapport à la limite, avec le débit obtenu et la valeur N-1. Au repos, le bas de l’écran ne porte que l’avis et « Terminé, suivante » ; tout le reste est dans le menu ⋯ en haut de la fiche. Plus rapide : menu ⋯ › « Remplir à la voix » ou « Remplir en une phrase », et dites ou tapez tout d’un coup (soufflage 60, extraction 55, 2 bouches en bon état), dans n’importe quel ordre ; les tuiles s’allument, et « Annuler » revient en arrière. À la voix, le téléphone répond : dites « suivante », « annule », « note » suivi du texte, un nombre seul pour la mesure attendue, ou « non » suivi du nombre pour corriger. Nommez une autre installation pour y aller. « Vue détaillée », dans le menu ⋯, garde l’ancienne présentation, avec les aides de chaque partie.'
  },
  {
    icon: 'edit',
    moment: 'site',
    titre: 'Remplir une fiche',
    texte: 'Chaque fiche tient sur une page, et l’écran reste allumé tant qu’elle est ouverte : dans une grille de mesure, le bouton « Ordre » fait suivre à la saisie le chemin de votre sonde (ligne, serpentin ou colonne) ; le sommaire en haut amène d’un toucher à une partie (✓ si elle est complète, sinon le nombre de cases à remplir). Les cases facultatives encore vides sont regroupées en bas de chaque partie (« 3 cases facultatives ») : un toucher les déplie. Le menu ⋯ de la fiche montre sa page dans le rapport. Une photo floue ou trop sombre est signalée juste après la prise de vue. Sous les observations, « Phrases types » propose aussi vos textes déjà écrits sur ce type. Une fiche terminée s’ouvre en résumé, une ligne par partie : un toucher pour la rouvrir et corriger ; une fiche en cours s’ouvre sur ce qui reste à remplir. Toucher l’avis, en bas, amène à la case en cause. Après un premier choix dans une liste à boutons, la case suivante vient à l’écran. Sur une installation non satisfaisante, « Rédiger le constat à partir des mesures » écrit l’observation, à relire. Sous le débit d’un local, « Mesurer bouche par bouche (cône ou dimensions) » : saisissez le K de votre cône une fois (ou les dimensions de la bouche) puis la vitesse de chaque bouche, l’appli calcule le débit de chaque bouche et le total de la pièce ; sous un diamètre, « Calculer depuis le tour du conduit » évite de mesurer un conduit contre un mur. Sous la photo de la plaque, le débit nominal et le facteur K du ventilateur donnent le débit en % du nominal ou le débit d’après la pression lue. En haut de la partie de mesure d’un captage, « Conditions de mesure » rappelle où mesurer ; pour un conduit, indiquez la distance au coude ou au registre en amont : l’appli estime l’erreur et le nombre de points à prendre. Au-dessus de chaque mesure, l’objectif à atteindre (« ≥ 20 m/s »…), avec « atteint / non atteint » dès la saisie. L’avis se met à jour en bas de la fiche avec le critère en cause. Pavé numérique intégré pour les grilles, « Aujourd’hui » pour la date, « / Aucune valeur de référence » sous chaque valeur de référence, « Phrases types » pour les observations, « Dupliquer » pour une installation semblable, calculette (débit, Pitot, renouvellement, air neuf par occupant) et « Où mesurer et critères (Base aération) » dans le menu ⋯ en haut de la fiche (schéma de mesure de l’installation, ce que disent les textes, avec leurs sources) ; sous une grille, « Positions des points de mesure » donne où placer la sonde. « Terminé, suivante », dans la barre collée en bas à côté de l’avis enchaîne sur la prochaine fiche à faire ; glisser le doigt sur le haut de la fiche (vers la gauche ou la droite) passe à la fiche suivante ou précédente ; menu ⋯ › « Terminé, un autre comme celui-ci » crée la suivante du même type ; comme « Dupliquer » et « Dupliquer en série », il demande ce qu’on reprend (emplacement et date, configuration, dimensions, valeurs de référence, état constaté), jamais les mesures. L’appareil photo de l’appli (à côté du +) reste ouvert d’une fiche à l’autre, avec lampe et zoom ; la lampe de poche est aussi dans le menu ⋯ de la fiche. Dans la liste de la mission, glisser une ligne vers la gauche donne « À revoir », « Non contrôlée » et « Dupliquer », vers la droite la place sur le plan ; un appui long montre l’aperçu de la fiche sans l’ouvrir. Une fiche terminée est protégée : toucher une case demande confirmation. « Seulement ce qui manque », en haut de la fiche, ne laisse que les cases à compléter. Une valeur cinq fois plus grande ou plus petite que sur les autres fiches du même type du site est soulignée « à vérifier ».'
  },
  {
    icon: 'search',
    moment: 'site',
    titre: 'Une seule recherche pour tout',
    texte: 'À l’accueil, la case « Chercher : guide, Base aération, FAQ… » cherche partout en une fois. Les résultats sont rangés en trois groupes : comment faire dans l’appli, ce que disent les textes, cas tranchés. Un toucher ouvre le résultat, le retour ramène à la recherche.'
  },
  {
    icon: 'clipboard',
    moment: 'site',
    titre: 'Base aération',
    texte: 'Bouton « Base aération » de l’accueil, ou menu ⋯ de la fiche › « Où mesurer et critères (Base aération) » : une fiche par type d’installation avec ses références, ce que disent les textes (guides INRS, Code du travail, Code de la santé publique), les critères chiffrés, les schémas de mesure et les cas tranchés ; l’onglet « Valeurs chiffrées » rassemble toutes les valeurs sur une page, et chaque guide INRS cité s’ouvre sur inrs.fr d’un toucher (réseau nécessaire). Pour les lire sans réseau : « Ajouter des PDF » une fois (dossier des guides), le guide s’ouvre alors sur l’appareil à la page du paragraphe cité. Chaque fiche donne l’édition de ses guides et signale une édition plus récente en ligne. Sur ordinateur et Android, « Dossier entier » ajoute tous les guides du dossier en une fois, en gardant l’édition la plus récente. Dans le guide ouvert, 🔍 cherche un mot, page après page. Les sources de la FAQ et des schémas de mesure ouvrent aussi le guide. Seulement ce qui est sourcé, chaque règle avec son paragraphe. Lecture seule, jamais dans le rapport.'
  },
  {
    icon: 'check',
    moment: 'site',
    titre: 'Un même avis d’un contrôleur à l’autre',
    texte: 'Sur une CTA, le critère calculé s’affiche au-dessus de l’avis : débits à 80 % de leur référence, la règle des autres fiches. Vous choisissez l’avis ; s’il diffère du critère, une case « Motif » apparaît, et le motif est cité au rapport. Sans aucune référence, pas de motif à donner. Sous les questions d’appréciation (état d’un réseau, test fumigène, filtres, batteries…), « Que veut dire chaque choix ? » donne la définition de chaque réponse (à valider par la DT). Les cas tranchés des questions fréquentes s’affichent sous la question qu’ils concernent.'
  },
  {
    icon: 'clipboard',
    moment: 'site',
    titre: 'Points du contrôle annuel',
    texte: 'Ces cases sont facultatives et n’entrent pas dans l’avis calculé. Elles figurent au rapport (4.7). Sur chaque captage : l’avertissement automatique de défaillance (R4222-13). Partout où vous mesurez une pression statique : sa référence, et l’écart s’affiche en %. Sur la CTA : la perte de charge maximale admise des filtres, les filtres de rechange, l’humidificateur, et pour une CTA en air recyclé, la filtration et l’arrêt en cas de panne (R4222-8). Bureaux et ERP en ventilation naturelle : la commande des ouvrants accessible (R4222-4). Dans les documents : le dossier de maintenance et l’avis du médecin du travail et du CSE sur la consigne.'
  },
  {
    icon: 'plus',
    moment: 'site',
    titre: 'Mesure que la fiche ne prévoit pas',
    texte: 'Menu ⋯ de la fiche › « Mesure complémentaire » : dépression d’un local, bouche en plus, CO2… Donnez un libellé, l’unité, la valeur mesurée, la valeur de comparaison et sa source. Choisissez ensuite sa nature : référence de l’installation (80 %), valeur recommandée à atteindre ou valeur maximale à ne pas dépasser. Rapport (4.6). L’an prochain, la mesure est reprise, avec la valeur de cette année en N-1.'
  },
  {
    icon: 'share',
    moment: 'site',
    titre: 'Groupes de débit',
    texte: 'Menu ⋯ de la fiche › « Groupe de débit » : rattachez la bouche, le local ou le captage à un réseau, ou créez-le. Tous les groupes sont aussi dans le menu ⋯ de la mission › « Groupes de débit ». L’appli additionne soufflage, extraction et air neuf, et met à côté le débit de la CTA ou de l’extracteur du groupe, avec l’écart. Saisissez un débit global de référence pour avoir un avis (80 %). Rapport (4.5).'
  },
  {
    icon: 'check',
    moment: 'site',
    titre: 'Contrôles automatiques des mesures',
    texte: 'Sont signalés sous le champ : une valeur inhabituelle (virgule oubliée, unité confondue), un écart de plus de 30 % avec l’an dernier, une mesure à moins de 5 % du seuil (« à confirmer »), un point de grille très différent des autres (« à revérifier »), des mesures impossibles entre elles (air neuf d’une CTA au-dessus de son air soufflé, locaux plus alimentés que leur CTA, bouches d’un groupe au-dessus de leur centrale). Sous la fiche, une courbe montre l’évolution de la mesure principale sur les visites précédentes.'
  },
  {
    icon: 'tool',
    moment: 'site',
    titre: 'Installation non contrôlée',
    texte: 'Menu ⋯ de la fiche › « Installation non contrôlée » : choisissez le motif (accès impossible, à l’arrêt, démontée, absence du client, sécurité…) et une précision. Elle compte comme terminée, n’apparaît plus dans « à compléter » et figure dans le rapport comme non contrôlée, avec son motif, au lieu d’une fiche vide.'
  },
  {
    icon: 'camera',
    moment: 'site',
    titre: 'Photos, plaque et notes',
    texte: 'Le crayon sur une photo permet de l’annoter au doigt (entourer, flécher, écrire) ; l’original est conservé. À la visite suivante, la photo de l’an dernier (repère « N-1 ») aide à reprendre le même cadrage. Menu ⋯ de la fiche : « Plaque signalétique » (marque, modèle, débit nominal, hors rapport) et « Note et photo de l’accès », rappelée en tête de fiche l’année suivante.'
  },
  {
    icon: 'map',
    moment: 'site',
    titre: 'Plan du site',
    texte: 'Onglet « Plan » : photographiez le plan d’évacuation ou importez celui du client, puis « Placer des installations » et touchez le plan pour chacune. En haut de l’onglet, « À placer » compte celles qui n’ont pas encore d’épingle ; « Choisir dans la liste » en place une seule. Une installation pas encore dans la mission : touchez l’endroit vide du plan, elle est créée déjà épinglée. Pour remplir la même case dans plusieurs fiches, « Modifier plusieurs installations à la fois » dans le menu ⋯ de la mission. Une fois les installations placées, « Terminé, suivante » propose la plus proche sur le plan. L’en-tête de la mission estime le temps restant au rythme du jour (pour vous seul). Les photos partagées ou exportées en zip portent leur légende (bâtiment, installation, date). Le volume d’un local se mesure sur le plan (« Mesurer sur le plan » sous la case) ; tablette à l’horizontale, la colonne de gauche montre le plan. Depuis la liste ou une fiche, le bouton « Placer sur le plan » place une seule installation. Les épingles prennent la couleur de l’avis ; toucher une épingle affiche son nom, un second toucher ouvre la fiche. Une installation découverte sur place se crée sans quitter le plan. Le plan figure dans le rapport (4.2).'
  },
  {
    icon: 'share',
    moment: 'site',
    titre: 'Schéma du réseau',
    texte: 'Onglet « Plan » ou infos de la mission : « Tracer les réseaux connus » dessine d’office un schéma par groupe de débit et par CTA avec ses locaux, à corriger ensuite ; sinon « Dessiner un schéma de réseau ». Choisissez les types desservis, placez les installations (outil « Installation », y compris une nouvelle), le ventilateur, le filtre, le rejet ou le retour d’air, puis les gaines : départ puis arrivée ; toucher une gaine crée un piquage. Sens de l’air et couleurs automatiques. En reliant le ventilateur à son installation, le bilan du réseau compare son débit à la somme des débits raccordés. Rapport (4.3).'
  },
  {
    icon: 'zap',
    moment: 'site',
    titre: 'Bilan d’air neuf des CTA',
    texte: 'En bas de la fiche d’une CTA, « Locaux alimentés » : cochez les bureaux, ERP ou locaux spécifiques qu’elle dessert. L’air neuf de la CTA est comparé au besoin réglementaire cumulé de ces locaux (R4222-6). Rapport (4.4).'
  },
  {
    icon: 'paperclip',
    moment: 'site',
    titre: 'Documents du client',
    texte: 'Infos mission › « Plans, schémas et documents joints » : photographiez ou joignez les documents remis (image ou PDF, 12 pages maximum) et cochez les installations concernées. Liste dans le rapport (3.3) et pages en annexe. « Compléter ce plan » dessine un schéma par-dessus. Ce qui ne doit pas aller au rapport (plan de prévention…) se range dans « Documents du site ».'
  },
  {
    icon: 'paperclip',
    moment: 'site',
    titre: 'Documents du site, pour vous seul',
    texte: 'Menu ⋯ de la mission › « Documents du site » : plan de prévention, consignes, notices, photographiés ou joints (image ou PDF jusqu’à 60 pages). Ils ne vont jamais dans le rapport. Un document lié à une installation s’ouvre depuis le menu ⋯ de sa fiche (« Documents liés »). Repris à la visite suivante avec la mention « visite précédente, à vérifier ».'
  },
  {
    icon: 'check',
    moment: 'site',
    titre: 'Vérifier avant de quitter le site',
    texte: 'Onglet « Rapport » › « Vérifier avant de partir » : installations non commencées, champs vides, contrôles automatiques à revoir, écart avec le devis, commentaires de relecture à traiter, noms de bâtiments à harmoniser (« Bât B » / « Bâtiment B - Production » : un bouton les unifie), infos de mission manquantes. Un toucher ouvre la fiche sur la case qui manque ; « Compléter à la suite » enchaîne les fiches incomplètes.'
  },
  {
    icon: 'building',
    moment: 'bureau',
    titre: 'Suivre l’avancement',
    texte: 'Une mission a quatre onglets, en bas de l’écran (en haut sur ordinateur) : « Liste », « Plan », « Bilan » et « Rapport ». Le bouton retour du téléphone ramène à la liste, puis à l’accueil. L’onglet « Rapport » dit ce qui reste avant le rapport (fiches à compléter, types cochés sans aucune installation, observations à rédiger, points à revoir, doublons) ; chaque ligne mène où le régler. Une fois toutes les installations commencées, le nombre de points restants s’affiche sur l’onglet, ou ✓ quand tout est complet. Sur ordinateur, ils restent aussi à droite de la liste. Le « Bilan » résume les avis et, pour un usage interne, le temps passé sur les fiches par type (et celui de la visite précédente) pour chiffrer la prochaine visite.'
  },
  {
    icon: 'edit',
    moment: 'site',
    titre: 'Compte rendu de fin de visite',
    texte: 'Onglet « Rapport » › « Compte rendu signé » : synthèse, points non satisfaisants, remarques, puis signature du client au doigt. Le document précise qu’il ne remplace pas le rapport.'
  },
  {
    icon: 'flask',
    moment: 'bureau',
    titre: 'Rapport et envoi',
    texte: 'Tout est dans l’onglet « Rapport ». « Rapport PDF » produit le rapport complet ; votre visa, dessiné une fois dans le profil, figure sur la page de garde et le compte rendu. « Envoyer » prépare le rapport puis demande : « Au client » (le PDF seul, mail adressé au contact du site) ou « Avec la mission » (le PDF et le fichier .json, pour vous ou un collègue) ; le partage du téléphone (mail, Teams…) s’ouvre, ou sur ordinateur les fichiers se téléchargent et un brouillon de mail s’ouvre. Le fichier .json permet de reprendre la mission sur ordinateur (« Importer une mission »). « Exporter la synthèse (Excel) », photos en zip et synthèse par bâtiment sont plus bas. Rapport à corriger après envoi : « Nouvelle version du rapport ». La V2 porte « annule et remplace la version du … » et un tableau des révisions.'
  },
  {
    icon: 'check',
    moment: 'bureau',
    titre: 'Relecture par un collègue',
    texte: 'Transférez la mission au relecteur. Il ouvre l’onglet « Rapport » › « Relire la mission » : chaque fiche s’affiche en entier (mesures, références, photos, points à contrôler), il valide ou écrit une remarque, puis « Relecture terminée ». Une fiche modifiée ensuite redevient à relire. Sur ordinateur : Entrée valide et passe à la suivante, ↓ ↑ changent de fiche, « Page du rapport » montre la page telle qu’elle sortira, « Vue du site » place chaque mesure par rapport à sa référence et à N-1, et « Tableau des mesures » montre toutes les installations. Vous fusionnez son fichier : ses commentaires apparaissent en tête des fiches et dans « Vérifier avant de partir », et le rapport porte « Rapport vérifié par … le … ».'
  },
  {
    icon: 'copy',
    moment: 'bureau',
    titre: 'Contre-visite',
    texte: 'Après travaux, onglet « Rapport » : « Créer une contre-visite ». Une nouvelle mission reprend uniquement les installations non satisfaisantes, avec la mesure de la visite en « N-1 » ; le rapport rappelle le rapport d’origine.'
  },
  {
    icon: 'clipboard',
    moment: 'bureau',
    titre: 'Relevé des valeurs de référence (option)',
    texte: 'Si la prestation est prévue au devis, cochez-la dans « Infos mission ». L’onglet « Rapport » propose le « Dossier de valeurs de référence » (arrêté du 8 octobre 1987) : une valeur n’est proposée que si elle est satisfaisante, sinon le minimum réglementaire. Une fois validé par le client, il sert de référence à la visite suivante.'
  },
  {
    icon: 'merge',
    moment: 'plus',
    titre: 'Travailler à plusieurs',
    texte: 'Menu ⋯ de la mission : « Transférer la mission seule » à votre collègue ; chacun saisit ses bâtiments. En fin de visite, « Fusionner le travail d’un collègue » réunit tout (plans, schémas, documents, relecture compris) et signale les installations modifiées des deux côtés.'
  },
  {
    icon: 'database',
    moment: 'plus',
    titre: 'Sauvegarde et données',
    texte: 'Les données restent sur le téléphone, rien n’est envoyé sur un serveur. À chaque installation terminée, une sauvegarde automatique est enregistrée. Un bandeau prévient si l’espace est plein ou si l’appli est ouverte dans deux onglets. Les fiches (sans les photos) tiennent dans une mémoire plus petite : l’accueil indique quand elle se remplit et propose de libérer les missions terminées déjà copiées. Quand la tablette le permet, le bouton « Installer » de l’accueil installe l’appli (icône, plein écran, données mieux protégées). Le bouton « Texte » de l’accueil agrandit tout l’écran (grand, très grand). Si la tablette ferme l’appli (appareil photo, appel), elle se rouvre sur la fiche en cours. Le bouton retour du téléphone remonte d’un écran à la fois. Ne videz pas les données du navigateur sans avoir exporté vos missions. Thème, taille du texte, saisie des nombres et mode gaucher : bouton « Réglages » en bas de l’accueil.'
  }
];

var GUIDE_MOMENTS = [
  { k: 'avant', titre: 'Avant la visite' },
  { k: 'site', titre: 'Sur site' },
  { k: 'bureau', titre: 'Au bureau' },
  { k: 'plus', titre: 'Plus' }
];

// v2.64 : pour chaque entrée, les écrans où elle sert (« Aide de cet écran », menus ⋯ de la mission et de la
// fiche) et, quand c'est possible, l'écran à ouvrir. mission: true = seulement depuis une mission ouverte.
var GUIDE_LIENS = {
  'Créer les installations': { ecrans: ['mission'], mission: true, label: 'Sélection des installations', ouvrir: function () { state.view = 'select-installations'; } },
  'Préparer la visite': { ecrans: ['mission'], mission: true, label: 'Préparer la visite', ouvrir: function () { state.view = 'preparation'; } },
  'Retrouver une installation sur site': { ecrans: ['mission', 'plan'], mission: true, label: 'Onglet Liste', ouvrir: function () { navVue('liste'); } },
  'Remplir une fiche': { ecrans: ['fiche'] },
  'Base aération': { ecrans: ['fiche'], label: 'Base aération', ouvrir: function () { state.baType = null; state.baRetourFiche = null; state.view = 'base-aeration'; } },
  'Un même avis d’un contrôleur à l’autre': { ecrans: ['fiche'] },
  'Points du contrôle annuel': { ecrans: ['fiche'] },
  'Mesure que la fiche ne prévoit pas': { ecrans: ['fiche'] },
  'Groupes de débit': { ecrans: ['fiche', 'mission'], mission: true, label: 'Groupes de débit', ouvrir: function () { state.groupeOuvert = null; state.view = 'groupes'; } },
  'Contrôles automatiques des mesures': { ecrans: ['fiche'] },
  'Installation non contrôlée': { ecrans: ['fiche'] },
  'Photos, plaque et notes': { ecrans: ['fiche'] },
  'Plan du site': { ecrans: ['plan', 'mission'], mission: true, label: 'Onglet Plan', ouvrir: function () { state.overviewMode = 'plan'; state.view = 'mission-detail'; } },
  'Schéma du réseau': { ecrans: ['plan'], mission: true, label: 'Infos mission', ouvrir: function () { state.view = 'mission-form'; } },
  'Bilan d’air neuf des CTA': { ecrans: ['fiche'] },
  'Documents du client': { ecrans: ['mission'], mission: true, label: 'Infos mission', ouvrir: function () { state.view = 'mission-form'; } },
  'Documents du site, pour vous seul': { ecrans: ['mission', 'fiche'], mission: true, label: 'Documents du site', ouvrir: function () { docsSiteOuvrir(false); return true; } },
  'Vérifier avant de quitter le site': { ecrans: ['rapport'], mission: true, label: 'Vérifier avant de partir', ouvrir: function () { state.view = 'verification-depart'; } },
  'Suivre l’avancement': { ecrans: ['mission', 'rapport'], mission: true, label: 'Bilan', ouvrir: function () { state.view = 'bilan'; } },
  'Compte rendu de fin de visite': { ecrans: ['rapport'], mission: true, label: 'Compte rendu', ouvrir: function () { state.view = 'compte-rendu'; } },
  'Rapport et envoi': { ecrans: ['rapport'], mission: true, label: 'Onglet Rapport', ouvrir: function () { state.view = 'rapport'; } },
  'Relecture par un collègue': { ecrans: ['rapport'], mission: true, label: 'Relire la mission', ouvrir: function () { state.view = 'relecture'; } },
  'Travailler à plusieurs': { ecrans: ['mission'] },
  'Sauvegarde et données': { label: 'Réglages de l’accueil', ouvrir: function () { state.view = 'home'; state.reglagesOuverts = true; } }
};
var GUIDE_ECRANS = { mission: 'Cette mission', fiche: 'Cette fiche', plan: 'Le plan', rapport: 'Le rapport' };

// Une phrase par point : coupe après « . » suivi d'une majuscule ou d'un guillemet ouvrant
function guidePoints(texte) {
  return String(texte).split(/(?<=\.)\s+(?=[A-ZÀÂÉÈÊÎÔÙÛÇ«])/).map(function (p) { return p.trim(); }).filter(Boolean);
}

function guideNormaliser(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function guideEntrees(moment, recherche) {
  var q = guideNormaliser(recherche).trim();
  return GUIDE_UTILISATION_ETAPES.filter(function (e) {
    if (q) return guideNormaliser(e.titre + ' ' + e.texte).indexOf(q) !== -1;
    if (moment === 'ecran') return ((GUIDE_LIENS[e.titre] || {}).ecrans || []).indexOf(state.guideEcran) !== -1;
    return e.moment === moment;
  });
}

// Le lien « Ouvrir » d'une entrée, s'il a un sens là où l'on est (une mission ouverte depuis laquelle on vient)
function guideLienPossible(e) {
  var l = GUIDE_LIENS[e.titre];
  if (!l || !l.ouvrir) return null;
  if (l.mission && !(state.guideRetour && typeof getCurrentMission === 'function' && getCurrentMission())) return null;
  return l;
}

function guideOuvrir(titre) {
  var l = guideLienPossible({ titre: titre });
  if (!l) return;
  state.guideRetour = null; state.guideEcran = null; state.guideRecherche = '';
  if (l.ouvrir() === true) return; // l'action a déjà affiché son écran
  window.scrollTo(0, 0);
  render();
}

// Ouvre le guide sur les entrées utiles à l'écran en cours ; le retour ramène à cet écran
function guideAideEcran(ecran) {
  state.guideRetour = { view: state.view, typeId: state.currentTypeId, idx: state.currentInstIndex };
  state.guideEcran = ecran; state.guideMoment = 'ecran'; state.guideRecherche = '';
  state.view = 'guide-utilisation';
  window.scrollTo(0, 0);
  render();
}

function guideQuitter() {
  if (state.rechDepuis) { state.rechDepuis = false; state.guideRecherche = ''; state.view = 'recherche'; window.scrollTo(0, 0); render(); return; } // js/recherche.js
  var r = state.guideRetour;
  state.guideRetour = null; state.guideEcran = null; state.guideRecherche = '';
  if (state.guideMoment === 'ecran') state.guideMoment = 'avant';
  if (r && r.view) { state.view = r.view; if (r.typeId) { state.currentTypeId = r.typeId; state.currentInstIndex = r.idx; } }
  else state.view = 'home';
  window.scrollTo(0, 0);
  render();
}

function guideRechercher(v) {
  state.guideRecherche = v;
  var liste = document.getElementById('guide-liste');
  if (liste) liste.innerHTML = guideListeHtml(); else render();
}

function guideListeHtml() {
  var q = (state.guideRecherche || '').trim(), moment = state.guideMoment || 'avant';
  if (moment === 'ecran' && !state.guideEcran) moment = 'avant';
  var entrees = guideEntrees(moment, q);
  if (!entrees.length) return '<p class="subtitle guide-vide">Rien trouvé pour « ' + escapeHtml(q) + ' ».</p>';
  var ouvertes = q || (moment === 'ecran' && entrees.length <= 2);
  return entrees.map(function (e) {
    var ou = q ? GUIDE_MOMENTS.filter(function (x) { return x.k === e.moment; })[0] : null;
    var l = guideLienPossible(e);
    return '<details class="card guide-entree"' + (ouvertes ? ' open' : '') + '><summary><span class="nav-icon">' + getIcon(e.icon) + '</span>' +
      '<span class="guide-entree-titre">' + escapeHtml(e.titre) + (ou ? '<span class="guide-entree-ou">' + escapeHtml(ou.titre) + '</span>' : '') + '</span></summary>' +
      '<ul class="guide-points">' + guidePoints(e.texte).map(function (p) { return '<li>' + escapeHtml(p) + '</li>'; }).join('') + '</ul>' +
      (l ? '<button type="button" class="btn btn-gray btn-small guide-ouvrir" onclick="guideOuvrir(\'' + escapeHtml(e.titre.replace(/'/g, '\\\'')) + '\');">Ouvrir : ' + escapeHtml(l.label) + ' ›</button>' : '') +
      '</details>';
  }).join('');
}

// Le guide en PDF, à imprimer ou à garder hors de l'appli (sans réseau : pdfmake est déjà sur l'appareil)
function guidePdf() {
  if (typeof ensureLib !== 'function') return;
  ensureLib('pdf').then(function () {
    var content = [
      { text: 'Appli Aération — guide d’utilisation', fontSize: 18, bold: true, color: '#00579A' },
      { text: 'Version ' + (typeof APP_VERSION !== 'undefined' ? APP_VERSION : '') + ' · ' + new Date().toLocaleDateString('fr-FR'), fontSize: 9, color: '#666666', margin: [0, 2, 0, 10] }
    ];
    GUIDE_MOMENTS.forEach(function (x) {
      var es = GUIDE_UTILISATION_ETAPES.filter(function (e) { return e.moment === x.k; });
      if (!es.length) return;
      content.push({ text: x.titre, fontSize: 14, bold: true, color: '#0082DE', margin: [0, 10, 0, 4] });
      es.forEach(function (e) {
        content.push({ text: e.titre, fontSize: 11, bold: true, margin: [0, 6, 0, 2] });
        // la police du PDF n'a pas ⋯ ✕ ✓ : remplacés par des caractères qu'elle a
        content.push({ ul: guidePoints(e.texte.replace(/⋯/g, '…').replace(/✕/g, '×').replace(/✓/g, '√')), fontSize: 9, margin: [0, 0, 0, 2] });
      });
    });
    var police = pdfMake.fonts && Object.keys(pdfMake.fonts)[0];
    var doc = { content: content, pageMargins: [40, 40, 40, 40], defaultStyle: police ? { font: police } : {},
      footer: function (p, n) { return { text: p + ' / ' + n, alignment: 'center', fontSize: 8, color: '#999999' }; } };
    pdfMake.createPdf(doc).download('Guide appli Aération ' + (typeof APP_VERSION !== 'undefined' ? 'v' + APP_VERSION : '') + '.pdf');
  }).catch(function () { alert('Le guide en PDF n’a pas pu être préparé.'); });
}

function renderGuideUtilisation() {
  var moment = state.guideMoment || 'avant';
  if (moment === 'ecran' && !state.guideEcran) moment = state.guideMoment = 'avant';
  var retour = state.guideRetour ? (state.guideRetour.view === 'installation-form' ? 'Fiche' : navRetourNom()) : 'Accueil';
  var h = '<button class="back-btn" onclick="guideQuitter();">' + ICONS.arrowLeft + ' ' + retour + '</button>';
  h += '<div class="card"><h1>' + ICONS.play + ' Guide d’utilisation</h1>' +
    '<p class="subtitle">Le déroulé d’une mission, du premier écran au rapport final</p>' +
    '<input type="search" class="input guide-recherche" placeholder="Chercher (plan, QR, rapport, cône…)" value="' + escapeHtml(state.guideRecherche || '') + '" oninput="guideRechercher(this.value);"></div>';
  var onglets = (state.guideEcran ? [{ k: 'ecran', titre: GUIDE_ECRANS[state.guideEcran] || 'Cet écran' }] : []).concat(GUIDE_MOMENTS);
  h += '<div class="guide-onglets" role="tablist">' + onglets.map(function (x) {
    var n = x.k === 'ecran' ? guideEntrees('ecran', '').length : GUIDE_UTILISATION_ETAPES.filter(function (e) { return e.moment === x.k; }).length;
    return '<button type="button" role="tab" class="guide-onglet' + (x.k === moment ? ' actif' : '') + '" aria-selected="' + (x.k === moment) + '" ' +
      'onclick="state.guideMoment=\'' + x.k + '\';state.guideRecherche=\'\';render();">' + escapeHtml(x.titre) + ' <span>' + n + '</span></button>';
  }).join('') + '</div>';
  h += '<div id="guide-liste">' + guideListeHtml() + '</div>';
  if (moment === 'plus' && !(state.guideRecherche || '').trim()) {
    h += '<div class="card"><div style="font-weight:600;">Mission de démonstration</div>' +
      '<p class="subtitle" style="margin-top:8px;">Un site fictif complet (installations de tous les types, mesures et avis renseignés, plan du site, schéma du réseau d’aspiration de la menuiserie) pour découvrir l’appli ou la présenter, et générer un rapport d’exemple. Un bureau reste à mesurer pour essayer la saisie.</p>' +
      '<button class="btn btn-primary" style="margin-top:8px;" onclick="loadDemoMission();">' + ICONS.play + ' Charger la mission de démonstration</button>' +
      '<button class="btn btn-gray" onclick="startTour();">Revoir la visite guidée</button>' +
      '<button class="btn btn-gray" onclick="guidePdf();">' + ICONS.download + ' Le guide en PDF (à imprimer)</button></div>';
    if (typeof renderNouveautesHistorique === 'function') h += renderNouveautesHistorique();
  }
  return h;
}

console.log('✓ Guide d’utilisation chargé');
