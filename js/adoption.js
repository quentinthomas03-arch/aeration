// adoption.js - Prise en main sans formation (chantier du 2026-10-03)
//
//  - Visite guidée au premier lancement : 4 écrans courts (mission, saisie, vérification/bilan,
//    rapport), proposant ensuite la mission de démonstration. Relançable depuis le Guide.
//  - Nouveautés : après une mise à jour, une carte sur l'accueil résume ce qui a changé.

var APP_VERSION = '3.2';

// Du plus récent au plus ancien. Une entrée par version publiée aux techniciens.
var NOUVEAUTES = [
  { version: '3.2', date: '27/12/2026', items: [
    'Recyclage de l’air : l’avis n’est plus « Satisfaisant » si le procédé est à l’arrêt, si la mesure dure moins de 15 minutes, si une valeur manque ou si les cases se contredisent. La raison s’affiche dans la fiche et au rapport.',
    'Recyclage : 21 polluants proposés avec leur VLEP du Code du travail. Un toucher remplit le nom, la valeur et la fraction.',
    'Recyclage : mises en garde de l’INRS selon le polluant (cancérogènes, bois, soudage, peinture, fluides de coupe) et l’alarme en place. Elles ne changent pas l’avis et ne vont pas au rapport.',
    'Recyclage : « Comment faire ? » dans la barre de saisie, pour choisir le point de mesure, régler le DustTrak ou tester une alarme.'
  ] },
  { version: '3.1', date: '27/12/2026', items: [
    'Quatre onglets en bas d’une mission : Liste, Plan, Bilan, Rapport. Le bouton retour du téléphone ramène à la liste, puis à l’accueil.',
    'Liste : trois filtres (À faire, Non satisf., Terminé) et un seul bouton, « + Installation ». Les notes de visite s’ouvrent par l’icône en haut de l’écran.',
    'Rapport : ce qui manque, les fiches « À revoir », le rapport PDF, la relecture des textes, l’envoi, le compte rendu signé, puis tous les autres documents.',
    'Plan : les installations « À placer » sont comptées en haut du plan ; placez-les à la suite ou choisissez-en une.',
    'Fiche : en bas, seulement l’avis et « Terminé, suivante ». Tout le reste est dans le menu ⋯, rangé par usage : voix, phrase, plaque, groupe de débit, note, étiquette QR, un autre comme celui-ci…'
  ] },
  { version: '3.0', date: '24/12/2026', items: [
    'Une installation = une seule page. Toutes les cases sont sous les yeux ; on touche une case, on la remplit dans la barre du bas, la page ne change plus.',
    'Dites ou tapez tout d’un coup : « soufflage 60, extraction 55, 2 bouches en bon état ». Les cases se remplissent, l’avis suit. « Annuler » revient en arrière.',
    'Voix, mains libres : le téléphone écoute, remplit et répond (« Non satisfaisant. Reste : nombre de bouches »). « Suivante » passe à l’installation d’après. À activer avec le micro ; la transcription passe par le service du téléphone.',
    'Dans « + Installation », « Bureau 14, 45 m³, 2 personnes » crée la fiche ; le nom d’une installation existante l’ouvre et la remplit.',
    'Une jauge montre pendant la frappe où tombe la mesure par rapport à la limite, avec le débit obtenu et la valeur N-1.',
    'Relecture sur ordinateur : « Vue du site » place chaque mesure par rapport à sa référence et à N-1, et la page du rapport s’affiche à côté de la fiche.'
  ] },
  { version: '2.76', date: '24/12/2026', items: [
    'Relecture refaite (menu ⋯ › « Relire la mission », ou « Relire et valider » sur ordinateur) : la fiche entière sur un écran, avec la mesure, sa référence, ce qui décide l’avis, les photos et les points à contrôler. On valide et on passe à la suivante d’un toucher, ou avec la touche Entrée. Une partie se corrige sans quitter l’écran.',
    'Sur ordinateur, « Tableau des mesures » : une ligne par installation (mesure, référence, N-1, avis, points à contrôler), à trier et à filtrer, avec l’observation du rapport modifiable.',
    'Une fiche modifiée après avoir été validée redevient « à relire », avec la liste de ce qui a changé.',
    'Nouvelle fiche : le bâtiment, le niveau et la date du jour sont repris de la fiche que vous venez de saisir. « Effacer » les retire d’un toucher.',
    'Fiches plus courtes : « Aujourd’hui » et « / Aucune » (pas de référence) sont à droite de la case, et la ligne « À saisir » sous chaque case disparaît.'
  ] },
  { version: '2.75', date: '24/12/2026', items: [
    'Une mesure effacée ou remplacée par « / » efface aussi son résultat et son avis. Avant, l’ancien « Satisfaisant » pouvait rester et sortir au rapport. Les fiches déjà enregistrées concernées sont listées sur la page mission : vous choisissez de les recalculer ou non.',
    '« 1 200 » est lu 1200 (il était lu 1), et une référence non chiffrée (« NC », « - ») pour une vitesse de transport donne « Impossible de se prononcer » au lieu de « Non Satisfaisant ».',
    'L’appli s’ouvre tout de suite sans réseau ou avec un réseau très faible, et le rapport se crée hors ligne dès la première fois. Une mise à jour ne s’installe que complète.',
    'Photos : une photo va toujours sur la fiche où elle a été prise, même si vous passez vite à la suivante ; si elle ne peut pas être enregistrée, l’appli le dit.',
    'Fusion avec un collègue : seules les vraies doubles saisies sont signalées, une installation supprimée ne revient pas, les groupes, le devis et les valeurs de référence sont repris.',
    'Sites de plus de 200 installations : la page mission s’affiche sans attente. Tablette couchée, zoom à deux doigts, textes plus contrastés, moins de boutons « Terminé » en bas de fiche.'
  ] },
  { version: '2.74', date: '14/12/2026', items: [
    '« Dupliquer », « Dupliquer en série » et « Terminé, un autre à la suite » demandent ce qu’on reprend : emplacement et date, configuration, dimensions (surface, volume, lavabos…), valeurs de référence, état constaté. Les cases sont retenues par type ; références et état constaté partent toujours décochés ; les mesures ne sont jamais reprises.'
  ] },
  { version: '2.73', date: '14/12/2026', items: [
    '« Terminé, un autre à la suite » et « Terminé, un autre comme celui-ci » ne reprennent plus les valeurs de référence (débits constructeur, vitesses de référence…) : à saisir pour chaque installation. « Dupliquer » garde tout.'
  ] },
  { version: '2.72', date: '14/12/2026', items: [
    'Fin de mission et Bilan signalent les types cochés au départ qui n’ont encore aucune installation (ex. « Sanitaires, Sorbonnes : cochés, aucune installation ») : un toucher pour créer la première, ou décocher le type s’il n’existe pas sur le site.',
    'La fiche ne remonte plus sous le doigt : « Aujourd’hui » et le bâtiment proposé restent à leur place une fois touchés, et une case remplie garde sa hauteur.',
    'Pavé de l’appli : la barre d’avis s’efface pendant la frappe, la case et le résultat calculé dessous restent visibles.',
    '« Seulement ce qui manque » : l’avis de la CTA s’affiche avec son critère calculé.'
  ] },
  { version: '2.71', date: '14/12/2026', items: [
    'Les sources de la FAQ, des cas tranchés de la fiche et d’« Où mesurer » ouvrent aussi le guide INRS (sur l’appareil à la page citée, sinon sur inrs.fr).',
    'Dans le guide ouvert, 🔍 cherche un mot (dépression, 0,4 m/s…) : « Suivant » passe à la page suivante qui le contient.',
    'Base aération : « Dossier entier » ajoute tous les guides du dossier en une fois (ordinateur, Android) ; l’édition la plus récente de chaque guide est gardée.'
  ] },
  { version: '2.70', date: '14/12/2026', items: [
    'Base aération : les nouvelles éditions des guides ED 6049 (postes aux solvants, 2025) et ED 928 (cabines poudre, 2019) ont été relues. Les valeurs sont inchangées ; les paragraphes de l’ED 6049 sont renumérotés (§ 4.1, 4.2, 4.4).'
  ] },
  { version: '2.69', date: '14/12/2026', items: [
    'Une seule recherche, à l’accueil, pour le guide, la Base aération et la FAQ : les résultats sont rangés en trois groupes.',
    'Guides INRS sans réseau : Base aération › « Ajouter des PDF » une fois, puis « ED 795 📖 » ouvre le guide de l’appareil à la page du paragraphe cité.',
    'Chaque fiche de la Base donne l’édition de ses guides et signale ceux qui ont une édition plus récente en ligne (ED 6049 : 2025).'
  ] },
  { version: '2.68', date: '14/12/2026', items: [
    'Base aération complétée avec trois guides INRS récupérés sur inrs.fr : locaux de charge (ED 6120 : formule du débit, interverrouillage, détection d’hydrogène), box de préparation (ED 6406 de 2021 : vitesses du laboratoire et façon de mesurer), gaz d’échappement (ED 6246 relu : ventilation générale).'
  ] },
  { version: '2.67', date: '14/12/2026', items: [
    'Base aération : chaque guide INRS cité (ED 795 ↗…) ouvre sa page sur inrs.fr, pour lire ou montrer le texte d’origine (réseau nécessaire).'
  ] },
  { version: '2.66', date: '14/12/2026', items: [
    'Base aération › « Valeurs chiffrées » : toutes les valeurs des textes sur une page (débits, vitesses, dépressions, renouvellements, périodicités), chacune avec sa source, à chercher par mot.'
  ] },
  { version: '2.65', date: '14/12/2026', items: [
    'Base aération (bouton de l’accueil, à la place de l’Aide-mémoire) : une fiche par type d’installation avec ses références, ce que disent les textes, les critères chiffrés, les schémas de mesure et les cas tranchés. Uniquement ce qui est sourcé, chaque règle avec son guide et son paragraphe.',
    'Depuis une fiche, menu ⋯ › « Où mesurer et critères (Base aération) » : la fiche du type, avec les schémas réglés sur l’installation, et retour à la fiche.',
    'Lecture seule, jamais dans le rapport.'
  ] },
  { version: '2.64', date: '14/12/2026', items: [
    'Aide de l’écran : menu ⋯ de la mission (« Aide de cet écran ») ou de la fiche (« Aide de cette fiche ») ouvre le guide sur ce qui sert là, et le retour ramène où vous étiez.',
    'Dans le guide, « Ouvrir » sous une explication mène directement à l’écran concerné (Préparer la visite, Vérifier avant de partir, Documents du site…).',
    'Le guide en PDF, à imprimer ou à garder (Guide › Plus), et des libellés recalés sur ceux de l’appli.'
  ] },
  { version: '2.63', date: '14/12/2026', items: [
    'Documents du site (menu ⋯ de la mission) : plan de prévention, consignes, notices, schémas… photographiés ou joints (image ou PDF, jusqu’à 60 pages) pour ne plus transporter de papier. Pour vous seul : jamais dans le rapport.',
    'Un document peut être lié à des installations : il s’ouvre depuis le menu ⋯ de leur fiche (« Documents liés »).',
    'À la visite suivante, les documents sont repris et marqués « visite précédente, à vérifier » (« Toujours valable » retire la mention).'
  ] },
  { version: '2.62', date: '14/12/2026', items: [
    'Installations placées sur le plan : après « Terminé », l’appli propose la plus proche sur le plan (moins de marche), plus la suivante de la liste.',
    'En-tête de la mission : « ≈ 1 h 40 pour les 23 restantes », au rythme des fiches terminées aujourd’hui (déplacements compris). Pour vous seul, jamais dans le rapport.',
    'Photos partagées depuis la visionneuse ou réunies dans le zip : bâtiment, niveau, installation et date sont écrits en bas de l’image. Les photos de l’appli et du rapport ne changent pas.'
  ] },
  { version: '2.61', date: '14/12/2026', items: [
    'Sur téléphone, la page de la mission va plus vite à la liste : en-tête plus bas, notes de visite sur une ligne (un toucher les déplie), carte « Fin de mission » réduite au point le plus urgent (« + N autres » pour le reste).',
    '« Modifier plusieurs installations à la fois » est rangé dans le menu ⋯ de la mission (groupe « Sur site »).',
    'Accueil : Thème, Taille du texte, Saisie des nombres et Gaucher sont regroupés sous un seul bouton « Réglages ».'
  ] },
  { version: '2.60', date: '13/12/2026', items: [
    'Votre nom, votre téléphone et votre agence (Mon profil) sont repris tout seuls dans chaque nouvelle mission, aussi en repartant de l’an dernier ou d’un fichier Rapso.',
    'Chaque écran s’ouvre en haut de page (la liste « Ajouter une installation » s’ouvrait à mi-hauteur).',
    'Mémoire des fiches : l’accueil prévient bien avant qu’elle soit pleine et propose de libérer les missions terminées dont une copie existe (récupérables 30 jours).',
    'Les anciennes versions de l’appli ne s’accumulent plus sur l’appareil quand on répond « Plus tard » à une mise à jour (jusqu’à 250 Mo libérés), et les photos que plus aucune mission n’utilise sont retirées.',
    'Sur téléphone, les bâtiments proposés tiennent sur une ligne à faire glisser : la référence du local remonte dans l’écran.'
  ] },
  { version: '2.59', date: '13/12/2026', items: [
    'Mode gaucher (bouton sur l’accueil) : « Terminé », les touches d’action du pavé et « Fiche suivante » de l’appareil photo passent à gauche.',
    'Astuces des gestes : la première fois, une bulle montre le geste caché de l’écran (glisser une ligne, changer de fiche, photos), puis ne revient plus.',
    'Valeur inhabituelle pour ce site : une mesure cinq fois plus grande ou plus petite que celle des autres fiches du même type est soulignée « à vérifier » (faute de frappe, unité).',
    'Missions supprimées récupérables 30 jours, photos comprises : « Supprimées récemment », en bas de l’accueil.',
    'Batterie faible (15 %) avec une mission modifiée : l’appli propose d’en faire une copie avant que la tablette s’éteigne.',
    'Mes vérifications avant de quitter le site (Mon profil) : votre liste, à cocher dans « Vérifier avant de partir » de chaque mission, hors rapport.'
  ] },
  { version: '2.58', date: '13/12/2026', items: [
    'Appui long sur une ligne de la liste : aperçu de la fiche (ce qui est saisi, avis, photo) sans l’ouvrir.',
    'Photos : glissez d’une photo à l’autre, pincez ou touchez deux fois pour zoomer, glissez vers le bas pour fermer, « Partager » pour l’envoyer (Teams, mail…).',
    'Le menu ⋯ de la fiche et le « Plus » s’ouvrent par le bas de l’écran, à portée de pouce ; on les ferme en touchant à côté ou en glissant vers le bas.',
    'Fiche terminée protégée : après « Terminé », toucher une case demande confirmation avant de la modifier.',
    '« Seulement ce qui manque » en haut de la fiche : il ne reste que les cases à compléter.',
    'Avancement : anneau sur chaque mission de l’accueil, et pastille sur l’icône de l’appli installée avec le nombre de fiches restantes.'
  ] },
  { version: '2.57', date: '13/12/2026', items: [
    'Appareil photo dans l’appli (bouton à côté du +) : il reste ouvert, chaque photo se range aussitôt dans la fiche, lampe et zoom à deux doigts, « Fiche suivante › » sans quitter la prise de vue.',
    'Liste de la mission : glissez une ligne vers la gauche pour « À revoir », « Non contrôlée » ou « Dupliquer » ; vers la droite pour la placer sur le plan (si la mission a un plan).',
    'Appui long sur l’icône de l’appli installée : « Reprendre la dernière fiche » ou « Nouvelle mission ».',
    'Lampe de poche d’un toucher dans l’en-tête de la fiche, quand la tablette le permet.',
    'Retours plus nets : coche qui s’anime quand une partie est complète, passage en douceur d’une fiche à l’autre, « Enregistré » discret après chaque saisie.'
  ] },
  { version: '2.56', date: '13/12/2026', items: [
    'Pavé numérique de l’appli sur tablette et téléphone : grosses touches, virgule, « / », « Suivant ». Le clavier ne cache plus la fiche. Bouton sur l’accueil pour revenir au clavier de l’appareil.',
    'Volume d’un local mesuré sur le plan : échelle réglée une fois (une porte, une cote), on touche les coins du local, on donne la hauteur, le volume s’écrit dans la fiche.',
    'Tablette à l’horizontale : la colonne de gauche montre la liste ou le plan. Touchez une épingle pour passer à sa fiche.',
    'Historique de chaque fiche (« Plus » > modifications) : chaque valeur changée avec son heure, et « Remettre » l’ancienne valeur.'
  ] },
  { version: '2.55', date: '13/12/2026', items: [
    'Sous une dimension vide (diamètre, côtés, volume, nombre de bouches…), les valeurs déjà tapées dans la mission s’affichent : un toucher suffit.',
    '« Modifier plusieurs installations à la fois » dans la vue d’ensemble : cochez-les, choisissez une case (ventilation, niveau, type de local…), elle s’écrit dans toutes celles où elle est vide.',
    'Fiche CTA, locaux alimentés : « Bureau 101 à 112 » crée les 12 locaux d’un coup, déjà cochés comme alimentés.',
    'Tableau : la flèche ↓ d’une colonne recopie chaque valeur dans les cases vides en dessous (jamais un débit).'
  ] },
  { version: '2.54', date: '13/12/2026', items: [
    'Plan du site : touchez un endroit vide pour créer une installation à cet endroit. Elle est déjà épinglée, et sa fiche s’ouvre avec le bâtiment de l’épingle voisine.',
    'Nouvelle installation : « Placer sur le plan maintenant » en haut de la fiche. Un toucher sur le plan, et retour seul à la fiche.',
    '« Reprendre les dimensions de… » en tête d’une partie : gaine, côtés, surface, volume, nombre de WC, lavabos, douches, pris sur une autre installation du même type (jamais une mesure).',
    'En bas de chaque fiche : « Terminé, un autre comme celui-ci ». Même configuration, numéro suivant (Bureau 101 → 102), sans mesure.'
  ] },
  { version: '2.53', date: '13/12/2026', items: [
    '« Lire la plaque » sous la photo de la plaque signalétique : débit nominal, facteur K et marque sont lus sur la tablette, sans réseau, et proposés à reprendre dans la fiche.'
  ] },
  { version: '2.52', date: '13/12/2026', items: [
    'Schémas de réseau tracés par l’appli : « Tracer les réseaux connus » (Plan ou Documents) dessine chaque groupe de débit et chaque CTA avec ses locaux. Il ne reste qu’à corriger.',
    'Photo de l’accès à côté de la note de chaque installation (trappe, échelle, local) : reprise l’an prochain et montrée en tête de fiche et dans « Préparer la visite ».',
    'Grilles de mesure : le bouton « Ordre » choisit le chemin de la sonde (ligne par ligne, en serpentin, ou colonne par colonne).'
  ] },
  { version: '2.51', date: '13/12/2026', items: [
    '« Relire tous les textes du rapport » (menu ⋯ de la mission, ou « Relire les textes » en fin de mission) : toutes les observations sur une page, modifiables, avec le correcteur d’orthographe ; un autre bâtiment cité ou un texte recopié est signalé.',
    'Menu ⋯ de la fiche › « Voir sa page dans le rapport » : la page de l’installation telle qu’elle sortira, en quelques secondes.',
    'Photo floue ou trop sombre signalée juste après la prise de vue : « Reprendre » rouvre l’appareil photo, « Garder » la laisse.',
    'Phrases types : vos propres textes déjà écrits sur ce type d’installation sont proposés (sans les phrases contenant une mesure).'
  ] },
  { version: '2.50', date: '11/12/2026', items: [
    'Taille du texte réglable depuis l’accueil (normal, grand, très grand) : tout l’écran est agrandi, pour le plein soleil ou les gants.',
    'Bouton « Installer » sur l’accueil quand la tablette le permet : l’appli s’ouvre alors en plein écran depuis son icône, et ses données sont mieux protégées.'
  ] },
  { version: '2.49', date: '11/12/2026', items: [
    'Bouton retour du téléphone : chaque appui ferme d’abord une fenêtre ouverte (photo, calculette…), puis remonte d’un écran, jusqu’à l’accueil. Il ne fait plus quitter l’appli au deuxième appui.',
    'Si la tablette ferme l’appli (appareil photo, appel, batterie), elle se rouvre sur la fiche en cours, le jour même.',
    'L’écran reste allumé tant qu’une fiche est ouverte : plus de veille entre deux mesures.',
    'Cases facultatives encore vides regroupées en bas de chaque partie, sous « 3 cases facultatives » : un toucher les déplie.'
  ] },
  { version: '2.48', date: '11/12/2026', items: [
    'Barre du bas de la fiche : à côté de l’avis, « Terminé, suivante » valide et ouvre l’installation suivante, d’où que vous soyez dans la fiche.',
    'Glissez le doigt sur le haut de la fiche (ligne du retour ou nom) : vers la gauche, fiche suivante ; vers la droite, fiche précédente.',
    'Mesures impossibles signalées : air neuf d’une CTA au-dessus de son air soufflé, locaux alimentés qui reçoivent plus d’air neuf que la CTA, bouches d’un groupe qui débitent plus que leur centrale. À revérifier, sans effet sur l’avis.',
    'Boutons plus faciles à toucher, gants compris (44 px au moins sur tablette et téléphone).',
    'Gros sites plus fluides : la liste de la mission s’affiche 15 fois plus vite sur 260 installations.',
    'Cette carte ne montre plus que la dernière version ; le reste est replié.'
  ] },
  { version: '2.47', date: '11/12/2026', items: [
    'Nouvel habillage, celui de l’appli VLEP : fond gris clair, cartes blanches plates, boutons pleins sans dégradé, police du téléphone (plus rien à télécharger), en-tête de mission blanc. Rien ne change de place.'
  ] },
  { version: '2.46', date: '11/12/2026', items: [
    'Guide de l’appli à jour : critère de la CTA et définitions des choix, points du contrôle annuel, mesures complémentaires, groupes de débit, nouvelle version du rapport.'
  ] },
  { version: '2.45', date: '11/12/2026', items: [
    'CTA sans aucun débit de référence : le critère reste affiché (« Impossible de se prononcer ») mais aucun motif n’est demandé pour l’avis retenu.'
  ] },
  { version: '2.44', date: '11/12/2026', items: [
    'Moins de subjectivité entre contrôleurs : la CTA affiche le critère calculé (débits ≥ 80 % de la référence, la règle des autres fiches) au-dessus de l’avis ; un avis différent demande un motif, cité au rapport. « Que veut dire chaque choix ? » sous les états et tests fumigènes (définitions à valider par la DT). Les cas tranchés de la FAQ s’affichent sous la question qu’ils concernent.'
  ] },
  { version: '2.43', date: '11/12/2026', items: [
    'Code du travail : commande des ouvrants accessible aux occupants en ventilation naturelle (R4222-4, bureaux et ERP), air recyclé filtré et recyclage arrêté en cas de panne sur la CTA en air recyclé (R4222-8), consigne soumise à l’avis du médecin du travail et du CSE dans la notice (R4222-21). Cases facultatives, reprises au rapport.'
  ] },
  { version: '2.42', date: '11/12/2026', items: [
    'Contrôle annuel complété d’après l’arrêté du 8 octobre 1987 et le Code du travail : avertissement automatique de défaillance sur chaque captage (R4222-13), pression statique de référence et écart partout où la pression est mesurée, filtres de rechange et perte de charge maximale admise sur la CTA, humidificateur, dossier de maintenance dans les documents. Cases facultatives, reprises au rapport (4.7).'
  ] },
  { version: '2.41', date: '11/12/2026', items: [
    'Mesures complémentaires, pour les cas particuliers : sur n’importe quelle fiche (Plus → Ajouter une mesure), une mesure que la fiche ne prévoit pas (dépression, bouche en plus, CO2…), en m³/h, m/s, vol/h, Pa ou une autre unité.',
    'Vous indiquez la valeur de comparaison et sa source. Avis : référence de l’installation à 80 % (comme le Rapso), valeur recommandée ou réglementaire à atteindre, ou valeur maximale à ne pas dépasser. Rapport (4.6), reprise l’an prochain avec la valeur N-1 rappelée.'
  ] },
  { version: '2.40', date: '11/12/2026', items: [
    'Groupes de débit : rattachez d’un toucher une bouche, un local ou un captage à un réseau (fiche → Plus → Groupe de débit). L’appli additionne soufflage, extraction et air neuf du groupe, met à côté le débit mesuré à la CTA ou à l’extracteur, avec l’écart.',
    'Avis du groupe seulement si vous saisissez un débit global de référence (≥ 80 % = Satisfaisant, comme pour les fiches) ; sinon ou s’il manque une mesure : impossible de se prononcer. Arrêté du 8 octobre 1987, art. 3.2 et 4.2 a. Repris à la visite suivante, et dans le rapport (4.5).'
  ] },
  { version: '2.39', date: '11/12/2026', items: [
    '« / Aucune valeur de référence » sous chaque valeur de référence ou recommandée (débit, vitesse, taux : 41 cases, tous types) : un toucher met « / » comme dans le Rapso, sans chercher la touche sur le clavier de la tablette.'
  ] },
  { version: '2.38', date: '11/12/2026', items: [
    'Nouvelle version du rapport (menu ⋯ › Rapport et envoi) : un toucher crée la V2, V3… « Annule et remplace la version du … », date d’édition du jour. La page de garde porte un tableau des révisions avec les versions précédentes (date, chrono, nature). Annulable juste après.'
  ] },
  { version: '2.37', date: '11/12/2026', items: [
    'Accueil : le rappel de copie de sauvegarde tient sur une ligne (« 3 missions sans copie récente — Voir ») au lieu d’une grande carte orange qui repoussait « Nouvelle mission ». Un toucher sur « Voir » déplie la liste avec les boutons « Envoyer une copie ».'
  ] },
  { version: '2.36', date: '11/12/2026', items: [
    'Ville par code postal (Infos mission, Mon profil) : au 5e chiffre, la ville se remplit seule s’il n’y a qu’une commune ; s’il y en a plusieurs, un toucher sur la bonne (ou suggestions en tapant la ville au-delà de 12). Fonctionne hors réseau (base officielle des codes postaux La Poste, via geo.api.gouv.fr) ; une ville déjà juste n’est jamais remplacée.'
  ] },
  { version: '2.35', date: '10/12/2026', items: [
    'Agences SOCOTEC (les 7 agences Environnement Mesures, reprises de l’appli VLEP) : dans « Mon profil » et dans « Infos mission › Intervenant sur site », choisir son agence remplit son nom, son adresse, son code postal et sa ville.',
    '« Utiliser mon profil technicien » sans profil enregistré : le profil s’ouvre (au lieu d’un message), et l’enregistrer ramène à la mission avec le profil appliqué.'
  ] },
  { version: '2.34', date: '10/12/2026', items: [
    'Listes de 5 ou 6 choix (état général et batteries de CTA, courroie, test fumigène, filtres, type de ventilation…) : des boutons au lieu d’un menu, un toucher au lieu de deux. Les choix longs s’affichent un par ligne. Au-delà de 6 choix, ou si la fiche porte une valeur hors liste reprise d’un ancien Rapso, le menu déroulant reste.'
  ] },
  { version: '2.33', date: '10/12/2026', items: [
    'Mission sans installation : au lieu de compteurs à 0 et d’une liste vide, une carte « Première installation » avec une tuile par type choisi (un toucher ouvre la fiche) et « Créer toutes les installations par quantités (ou depuis Excel) ». Pas de bouton « Rapport PDF » ni de « Terrain terminé 0/0 » tant qu’il n’y a rien à mettre dans le rapport.'
  ] },
  { version: '2.32', date: '10/12/2026', items: [
    'Choix des installations contrôlées : les types non choisis ne sont plus en rouge (ils passaient pour des erreurs) ; les tuiles sont neutres et deviennent bleues avec ✓ une fois choisies, trois par ligne sur tablette, et « Valider » indique le nombre de types choisis.'
  ] },
  { version: '2.31', date: '10/12/2026', items: [
    'Tablette : l’appli prend toute la largeur de l’écran (elle restait à la largeur d’un téléphone) et la fiche range ses cases deux par deux (textes, nombres, Oui/Non, listes), trois choix sur une seule rangée. Une CTA dépliée passe de 6 650 à 5 150 px de défilement. Sur téléphone, rien ne change ; en tournant la tablette, la fiche se réorganise seule.'
  ] },
  { version: '2.30', date: '10/12/2026', items: [
    '« Terminé, installation suivante » saute les fiches déjà terminées. Quand il ne reste rien à faire : « Terminé, un autre à la suite » crée l’installation suivante du même type, avec la même configuration (bâtiment, bouche, nombre de WC…), sans aucune mesure ni constat.',
    'Copie d’une installation : « (copie) » s’ajoute à sa référence (bras, extracteur…) et non plus à l’activité.',
    'Grille de points (sorbonne, cabine…) : la partie reste « à remplir » tant que chaque point n’est pas saisi (« / » pour un point exclu).',
    'Bandeau « Nouvelle version disponible » : bouton « Plus tard » ; la carte « Continuer » n’affiche plus une fiche déjà terminée.'
  ] },
  { version: '2.29', date: '10/12/2026', items: [
    'Toucher une case juste après en avoir rempli une autre marche du premier coup (le clavier s’ouvre, le bouton réagit) : il fallait parfois toucher deux fois.',
    'Rechargement de l’appli (mise à jour…) avec une case en cours : la saisie suivante est bien enregistrée.',
    'CTA : un étage de filtre absent n’est plus réclamé, le débit de référence non plus avec l’avis « Impossible de se prononcer », et la fiche est alors terminée au lieu de rester « En cours ».',
    'Liste « Il manque… » : deux cases de même nom indiquent leur réseau (air neuf, air soufflé).'
  ] },
  { version: '2.28', date: '10/12/2026', items: [
    'Quatre schémas « Où et comment mesurer » en plus, chacun avec sa source : air recyclé (gaine ou sortie, surveillance), conduit des TTS, dépression du local fumeurs (5 Pa, 10 vol/h) et captage des gaz d’échappement (embout fixé ou à moins de 30 cm).'
  ] },
  { version: '2.27', date: '10/12/2026', items: [
    'Schémas « Où et comment mesurer » sortis des parties de la fiche : menu ⋯ de la fiche › « Où et comment mesurer » (choix du réseau quand il y en a plusieurs), et tous les schémas rangés par type au bas de l’onglet « Sur site » du guide.'
  ] },
  { version: '2.26', date: '10/12/2026', items: [
    'TTS comme le Rapso : le procédé se choisit dans la liste du Rapso (179 procédés), le niveau V1 à V4, la vitesse de captage et les coefficients a, b, n se remplissent seuls ; les choix de la cuve suivent sa forme.',
    'TTS : le débit minimum de l’aspiration latérale n’est plus divisé par 10 (il était dix fois trop bas) ; l’avis porte sur la mesure faite (conduit ou fentes), la référence client primant sur le minimum.',
    'Import d’un Rapso : une torche aspirante n’est plus éclatée en 10 installations (ses points, diamètres, références et distances L sont repris) ; la superficie de l’établissement des locaux fumeurs et le dépoussiéreur de la menuiserie en réseau sont repris.',
    'Fiche sur deux colonnes : un champ court resté seul prend toute la ligne (plus de demi-ligne vide).'
  ] },
  { version: '2.25', date: '10/12/2026', items: [
    'Un seul « Envoyer le rapport » (carte « Fin de mission » et menu ⋯) : le rapport prêt, choisissez « Au client » (le PDF seul, adressé au contact du site) ou « Avec la mission » (le PDF et le fichier .json, pour vous ou un collègue).'
  ] },
  { version: '2.24', date: '10/12/2026', items: [
    'Menu ⋯ de la mission rangé par moment : Mission, Avant la visite, Sur site, Rapport et envoi, À plusieurs. Les mêmes actions, plus faciles à retrouver.',
    'Guide : quatre onglets (Avant la visite, Sur site, Au bureau, Plus), une recherche sur tout le guide, des points courts à déplier au lieu de longs paragraphes.'
  ] },
  { version: '2.23', date: '10/12/2026', items: [
    'Fin de mission : une carte dit ce qui reste avant le rapport (fiches à compléter, non satisfaisantes sans observation, points à revoir, doublons, noms de bâtiments) ; un toucher mène où le régler (« à la suite » pour les fiches), puis « Rapport PDF », « Envoyer » et le compte rendu signé. Sur tablette et téléphone, elle apparaît sous l’en-tête quand toutes les installations sont commencées.',
    'Sur PC : la mission s’affiche sur deux colonnes, la liste des installations à gauche et la fin de mission à droite ; une fiche ouverte garde la liste à gauche.'
  ] },
  { version: '2.22', date: '10/12/2026', items: [
    'Toutes les installations, sanitaires compris : la fiche tient sur une seule page, comme la CTA en 2.21. Plus de Suivant ni de Précédent : le sommaire en haut amène à une partie, une fiche terminée s’ouvre en résumé, une fiche en cours sur ce qui reste à remplir.',
    'Toucher l’avis en bas de la fiche amène à la case en cause (le point de mesure non satisfaisant, l’avis…). « Terminé » avec des cases vides : un toucher place le curseur dans la case qui manque.',
    'Après un premier choix dans une liste à boutons (Oui / Non, état…), la case suivante remonte à l’écran si elle était cachée sous le pouce.'
  ] },
  { version: '2.21', date: '10/12/2026', items: [
    'CTA : la fiche tient sur une seule page, sans Suivant ni Précédent. Le sommaire en haut amène d’un toucher à une partie (Installation, Filtration, Références, Air neuf…) et dit ce qu’il reste à remplir. Une fiche terminée s’ouvre en résumé, une ligne par partie : un toucher pour corriger une valeur. Toucher l’avis amène à la case de l’avis. Essai sur la CTA avant les autres installations ; « Revenir à la saisie écran par écran », en bas de la fiche, rend l’ancienne présentation.'
  ] },
  { version: '2.20', date: '30/11/2026', items: [
    'Objectif avant la mesure : un objectif de débit s’affiche en m³/h (« Débit : ≥ 800 m³/h »), même au-dessus d’un champ de vitesse, au lieu de la vitesse équivalente en m/s.'
  ] },
  { version: '2.19', date: '30/11/2026', items: [
    'Cabines de peinture : la mesure dans la gaine devient facultative, comme dans le Rapso. Répondez « Oui » à « Mesure aussi dans la gaine » sur l’écran Cabine pour l’ajouter ; sinon l’écran « Mesure dans le conduit » n’apparaît plus.',
    'Extracteur, réseau de menuiserie, CTA : avec une mesure sur la surface de la grille, la température et la pression « dans le conduit » ne sont plus demandées. La CTA propose aussi « Sur la surface de la grille et dans le conduit ».'
  ] },
  { version: '2.18', date: '27/11/2026', items: [
    'Sous l’avis de chaque fiche, un seul bouton « Plus » remplace la pile de blocs (historique, bilan d’air neuf, plaque, non contrôlée, étiquette QR, note). Un toucher les déplie sur place ; le bouton dit ce qu’il contient et signale une note déjà saisie. Une fois ouvert, il le reste d’une fiche à l’autre.'
  ] },
  { version: '2.17', date: '27/11/2026', items: [
    'Toutes les installations de captage suivent maintenant le même ordre : installation, valeurs de référence, mesures (avis juste sous la mesure), constat en dernier. Hottes, installations diverses, extracteurs, gaz d’échappement : 4 écrans ; bras, menuiserie, sorbonnes, TTS : 5 ; CTA : 6 ou 7 selon le réseau repris.',
    'Torches aspirantes et locaux de charge : tous les points (ou toutes les grilles) sur un seul écran, un sous-titre par point. Seuls les points choisis s’affichent, et la grille suivante apparaît dès que la précédente est remplie.',
    'Box de préparation : un écran par captage, et le taux de renouvellement après les captages, puisqu’il en découle.',
    'Les écrans regroupés ont des sous-titres (« Vitesse au point d’émission », « Vitesse de transport », « Débit »…), et l’avis en bas de l’écran nomme le critère en cause.',
    'Visite suivante et import Rapso : sont aussi repris le type de polluant et la référence de vitesse de transport des hottes, les débits de référence et les fentes des TTS, le point et le diamètre du tube des torches, les dimensions des grilles des locaux de charge. Corrigé : le niveau des cabines de peinture n’était plus repris depuis la 2.16.',
    'Préparer la visite : le générateur de fumée est proposé pour toutes les installations qui demandent un test au fumigène.'
  ] },
  { version: '2.16', date: '27/11/2026', items: [
    'Cabines de peinture : la vitesse moyenne et la vitesse minimale se remplissent depuis la grille, et le débit se calcule tout seul (vitesse moyenne × largeur × longueur × 3 600, largeur prise à 1 m pour une fosse), comme le Rapso.',
    'Cabines de peinture : 5 écrans au lieu de 11, dans l’ordre cabine, valeurs de référence, mesures (avis juste sous la mesure), constats et conclusion.',
    'Machines à bois : 4 écrans au lieu de 8 (machine, valeurs de référence, mesure dans le conduit, constat). Le diamètre et la vitesse se saisissent avant le constat, et vitesse, débit et avis s’affichent juste en dessous.',
    'Machines à bois : sous la valeur de référence, l’appli rappelle la règle du Rapso (la vitesse doit atteindre 80 % de la référence) et prévient quand la référence est sous les 20 m/s de l’INRS. Saisissez « / » pour comparer aux 20 m/s.',
    'Objectif avant la mesure : « Vitesse pour un débit satisfaisant » remplace « Débit … m/s » (c’est la vitesse qu’il faut, avec ce diamètre, pour atteindre le débit recommandé).',
    'Import d’un classeur Rapso : les machines à bois reprennent le type de conduit, le diamètre et les valeurs de référence, et les cabines leurs dimensions (avant, seuls la référence et le type de machine étaient repris).'
  ] },
  { version: '2.15', date: '17/11/2026', items: [
    'Rapport : comme le Rapso V31, l’annexe CTA n’a plus de page de méthodologie ; la première fiche suit directement l’intercalaire.'
  ] },
  { version: '2.14', date: '17/11/2026', items: [
    'Alignement sur le Rapso Aération V31. CTA : une photo de la centrale peut être prise dans l’identification ; elle sort au rapport en tête des mesures de vitesse (« Photo de la centrale de traitement d’air contrôlée »).',
    'Sorbonnes : les vitesses d’air du local à 90 et 140 cm sont demandées quand le test au fumigène montre des perturbations (« Oui »), comme l’indique le rapport (« si oui »). Avant, elles étaient demandées sur « Non ».',
    'Rapport : intitulés repris du Rapso V31 (photo et référence propres à chaque fiche, « Bras orientable articulé (BOA) », « Machine à bois : extracteur général », unités espacées…).',
    'L’import d’un classeur Rapso accepte aussi la V31.'
  ] },
  { version: '2.13', date: '02/11/2026', items: [
    'Autres locaux : l’appli écrit toujours son commentaire dans le rapport ; la case du dessous sert seulement à ajouter autre chose. Une phrase de l’appli recopiée à la main n’y apparaît plus en double.'
  ] },
  { version: '2.12', date: '30/10/2026', items: [
    'Autres locaux : le commentaire indique toujours l’effectif que permet le local, y compris quand le débit d’air neuf est suffisant (il affichait « / »).'
  ] },
  { version: '2.11', date: '30/10/2026', items: [
    'Placement sur le plan : un bouton de retour reste affiché en haut de l’écran (vers la liste, la fiche ou le plan, selon d’où vous venez), à la place du bouton « Annuler ».'
  ] },
  { version: '2.10', date: '30/10/2026', items: [
    'Liste des installations : sur un site avec des plans, chaque ligne indique le plan et le n° de l’épingle (un toucher pour la voir). Une installation pas encore placée a un bouton pour la placer directement.',
    'Fiche d’une installation : bouton « Placer sur le plan » en haut de la fiche (une fois placée, le nom du plan). L’appli ouvre le plan le plus probable d’après le niveau, le bâtiment et les installations voisines ; touchez l’emplacement puis revenez à la fiche.',
    'Nouveau compteur « À placer » dans la vue d’ensemble, pour voir ce qu’il reste à épingler.',
    'Plans : le nombre d’installations est affiché sur chaque onglet, et on peut changer de plan pendant le placement sans tout recommencer. Le bâtiment proposé suit le nom du plan.',
    'Pendant le placement, l’écran se réduit au plan et ce que vous placez s’affiche au-dessus, sans avoir à descendre.',
    'Toucher une épingle affiche son nom, avec « Ouvrir la fiche » et « Déplacer » ; un second toucher ouvre la fiche.',
    'Corrigé : le numéro des épingles changeait selon la vue choisie (« Par type » ou « Par bâtiment »), y compris dans le rapport. Il suit maintenant toujours l’ordre par bâtiment.'
  ] },
  { version: '2.9', date: '28/10/2026', items: [
    'Installations diverses, comme le Rapso : avec la seule vitesse au point d’émission, la mesure dans le conduit (forme, diamètre, température, pression) n’est plus demandée ; elle ne l’est qu’avec la vitesse de transport.',
    'Photos : le bouton + propose maintenant l’appareil photo ou la galerie du téléphone (avant, seul l’appareil photo s’ouvrait), et plusieurs photos peuvent être choisies d’un coup. Idem pour la plaque signalétique.'
  ] },
  { version: '2.8', date: '20/10/2026', items: [
    'Supprimer une installation depuis sa fiche : menu ⋯ en haut de la fiche, « Supprimer cette installation » (annulable quelques secondes).',
    'Reprise du rapport PDF de l’an dernier : un titre de partie sans fiche derrière (ex. « MENUISERIE » avant les machines à bois) ne crée plus d’installation qui n’existe pas.',
    'Autres locaux et ERP en ventilation naturelle sans ouvrant : tant que la présence d’une entrée d’air permanente n’est pas renseignée, l’avis reste « Impossible de se prononcer » (avant, le local était jugé sur son seul volume). Sans entrée d’air permanente, le volume n’est plus demandé : le local est non satisfaisant quel que soit son volume, comme dans le Rapso.',
    'Sanitaires et vestiaires sans WC, douche ni lavabo : une fois le débit saisi, la fiche est terminée (avis « Impossible de se prononcer », comme dans le Rapso) au lieu de rester « en cours ».',
    'Bras d’aspiration, comme le Rapso : « Localisation du point de mesure » se choisit (Bouche ou Conduit) et, mesuré dans le conduit, le débit est calculé sur sa section ; le diamètre du conduit n’est demandé que dans ce cas ; le diamètre du bras au cône n’est plus demandé ; la vitesse de captage n’est à saisir que pour « Gaz et vapeurs » (sinon elle découle de la condition de dispersion) ; test fumigène en liste (Bon, Moyen, Insuffisant, Insatisfaisant, Non réalisé).'
  ] },
  { version: '2.7', date: '16/10/2026', items: [
    'Valeur de référence laissée vide : traitée comme « / » (pas de référence), la mesure est alors comparée à la valeur recommandée par l’INRS, comme dans le Rapso. Avant, l’avis restait « Impossible de se prononcer ».',
    'Hottes : valeurs recommandées INRS écrites d’office (0,25 m/s en vitesse minimale, 0,5 m/s en moyenne), comme dans le Rapso.',
    'Installations diverses : la valeur recommandée INRS au point d’émission découle de la condition de dispersion choisie (ex. « 0,5 - 1 »), plus de saisie.',
    'Gaz d’échappement : débit minimum préconisé INRS écrit d’office selon le véhicule et le captage (VL 400 / 1000 m³/h, PL et bus 1000 / 2000 m³/h). Avis comme le Rapso : référence d’abord, sinon INRS, sinon débit calculé ; captage non adapté = non satisfaisant.'
  ] },
  { version: '2.6', date: '15/10/2026', items: [
    'Informations de mission : nouveau champ « Validé par (relecteur) », repris sur la page de garde du rapport.',
    'Machines à bois : l’observation du Rapso est écrite automatiquement (« Vitesse de transport faible », débit minimum recommandé par l’INRS et débit mesuré), dans la fiche et dans le tableau de synthèse, suivie de votre observation.',
    'Machine à bois de type « / » (aspirateur mobile…) : une fois mesurée, elle est terminée avec l’avis « Impossible de se prononcer », comme dans le Rapso, au lieu de rester « données incomplètes ».',
    'Rapport : fiche machine à bois sur deux pages même avec de longues conditions de mesure, observation sous la conclusion ; « Mission réalisée le » pour une seule date ; n° d’affaire comme référence du contrat ; seuls les paragraphes de synthèse utiles ; « dossier de valeurs de référence non disponible » quand il est absent.',
    'Rapport : un tableau de locaux plus long qu’une page (bureaux…) rappelle le bâtiment, le local et le type en haut de la page suivante, sans couper une ligne en deux.'
  ] },
  { version: '2.5', date: '09/10/2026', items: [
    'Local à pollution spécifique : le taux de renouvellement devient le critère, à l’extraction et au soufflage (débit / volume du local), comparé au taux à atteindre que vous retenez pour l’activité, avec sa source. Toujours au choix : extraction, soufflage ou les deux.',
    'Local à pollution spécifique : l’effectif devient facultatif. S’il est renseigné, le minimum par occupant est vérifié en plus, mais il ne rend jamais satisfaisant un local dont le taux de renouvellement est insuffisant.'
  ] },
  { version: '2.4', date: '08/10/2026', items: [
    'Bureaux et salles de réunion : le commentaire réglementaire du Rapso est rédigé automatiquement (« Effectif : 3 personne (s) max », « Ce volume permet d’accueillir 5 occupant(s) »…), selon le volume ou le débit d’air neuf. Il s’affiche dans la fiche et dans le rapport, suivi de votre commentaire.'
  ] },
  { version: '2.3', date: '08/10/2026', items: [
    'Cabines de voiture, de camion et d’encombrant : comme dans le Rapso, mesure autour du véhicule ou de l’encombrant (10 points pour une voiture, 12, 14 ou 16 pour un camion selon sa longueur, 14 pour un encombrant), moyenne et minimum calculés, avec leurs avis.',
    'Cabines de voiture et de camion : la cabine vide n’est demandée que si l’on y peint aussi des subjectiles divers (« Objets peints »). Le rapport suit la même règle.',
    'Import d’un classeur Rapso : les mesures avec le véhicule ou l’encombrant et celles de la cabine vide arrivent chacune dans leur bloc ; la longueur du camion et les objets peints sont repris.'
  ] },
  { version: '2.2', date: '08/10/2026', items: [
    'Cabines de peinture : types Voiture, Camion et Fosse du Rapso, avec leur protocole de mesure (points autour du véhicule, ligne de points dans la fosse) et leur titre dans le rapport.',
    'Cabines de peinture : la valeur recommandée du Rapso (Norme 16985 ou guide INRS, selon le type de cabine, le flux, la zone et la pulvérisation) se reprend en un toucher sous le champ, avec sa référence.',
    'Décapage : sous le débit extrait, la durée attendue du test au fumigène (3 à 4 fois V/Q, INRS ED 768) pour vérifier le débit sur place, chronomètre en main.'
  ] },
  { version: '2.1', date: '08/10/2026', items: [
    'Mesure en conduit : si un tube de Pitot fait partie des appareils de la mission et qu’une vitesse moyenne est sous 4 m/s, l’appli le signale (erreur trop grande, préférer l’anémomètre — INRS ED 695).',
    'Cabines de peinture : un toucher règle la grille de saisie sur le nombre de points du protocole INRS (ED 839 / ED 928), calculé d’après les dimensions.',
    'Cabines de peinture : « Reprendre de… » recopie aussi le type de flux, la pulvérisation, la zone de travail, les valeurs recommandées et la norme d’une cabine voisine. Décapage, fluides de coupe, solvants, local spécifique et recyclage : reprise du bâtiment, de l’atelier et de la date.',
    'Import d’un classeur Rapso : la valeur recommandée des cabines et sa norme (« Norme 16985 ») arrivent dans les bons champs, y compris pour les cabines fermées.'
  ] },
  { version: '2.0', date: '08/10/2026', items: [
    '« Où et comment mesurer ? » sur toutes les installations de captage et de mesure de débit : cabines de peinture (points calculés d’après les dimensions, protocoles ED 839 et ED 928), cuves de traitement de surface, torches aspirantes, machines à bois (5 D / 3 D, ED 750), décapage, fluides de coupe, postes aux solvants, point d’émission des installations diverses, bouches et grilles (bureaux, ERP, sanitaires, locaux de charge…), réseaux de CTA.'
  ] },
  { version: '1.99', date: '08/10/2026', items: [
    'Sorbonnes, hottes, bras d’aspiration et mesures en conduit : à l’étape de mesure, « Où et comment mesurer ? » ouvre un schéma tracé avec les dimensions saisies (points de la sorbonne, quadrillage de la hotte, distance d’utilisation du bras, longueurs droites du conduit) et les consignes des guides INRS ED 795, ED 695 et ED 668.'
  ] },
  { version: '1.98', date: '07/10/2026', items: [
    'Questions fréquentes : 47 fiches (locaux et air neuf, sanitaires, captage, recyclage, par installation, dossier et contrôles), chacune avec sa source — Code du travail, arrêté du 8 octobre 1987, guides INRS — ou signalée « sans source extérieure ».',
    'Questions fréquentes : recherche par mot-clé de terrain (WC, CTA, soudage…) et mots proposés en un toucher.',
    'Questions fréquentes : WC fermés dans un bloc sanitaire (débit du bloc ou 30 m³/h par cabine) posé en question ouverte, à trancher par la DT.'
  ] },
  { version: '1.97', date: '07/10/2026', items: [
    'Questions fréquentes (accueil › FAQ) : les cas sur lesquels on hésite entre collègues, avec une réponse commune et sa source. Les réponses sans source extérieure sont signalées. Toutes sont à valider par la direction technique ; une nouvelle question se pose par mail.'
  ] },
  { version: '1.96', date: '07/10/2026', items: [
    'Dossier de valeurs de référence : quand la prestation est cochée, la pression statique dans le conduit est demandée (points caractéristiques exigés par l’arrêté) ; le contrôle annuel seul reste inchangé.',
    'Dossier de valeurs de référence : chaque installation indique son repère sur le plan du site et les schémas où elle figure ; plans et schémas sont joints en annexe.'
  ] },
  { version: '1.95', date: '07/10/2026', items: [
    'Recyclage : fiche du contrôle semestriel refaite (arrêté du 8 octobre 1987, art. 4.2 b ; INRS ED 6008) — moyennes des canaux du DustTrak, concentration comparée au 1/5 de la VLEP de chaque polluant, test des systèmes de surveillance exigé (non testé = ne peut se prononcer), contrôle précédent rappelé.',
    'Recyclage : rapport semestriel à part (menu ⋯), ou directement par « Rapport PDF » si la mission ne compte que du recyclage.',
    'Dossier de valeurs de référence : trois prestations — l’établir pour une installation existante, à la mise en service (avec le descriptif), ou analyser un dossier existant (complétude article par article, valeurs comparées aux mesures). Le dossier suit le guide INRS ED 6008 : valeurs de référence, consigne d’utilisation, mesures en cas de panne, dossier de maintenance.'
  ] },
  { version: '1.94', date: '07/10/2026', items: [
    'Toutes les installations : en haut d’une étape, « Reprendre de… » recopie en un toucher ce qui se répète d’une installation à l’autre pendant la visite (date, bâtiment, états visuels, test fumigène, conditions, valeurs de référence…), pris sur l’installation voisine. Les valeurs sont affichées avant d’être reprises ; jamais une mesure.'
  ] },
  { version: '1.93', date: '07/10/2026', items: [
    'Sorbonnes : l’étape « Contexte de mesures » a aussi son bouton de reprise (taille du local, paillasse, ouvrants, autres sorbonnes et dispositifs en fonctionnement), pris sur une autre sorbonne de la mission.'
  ] },
  { version: '1.92', date: '07/10/2026', items: [
    'Cabines de peinture : état visuel de la cabine et état des filtres reprennent les choix du Rapso (« Cabine encrassée », « Neuf », « Encrassé »…) au lieu d’un simple Satisfaisant / Non satisfaisant ; le rapport affiche le constat.'
  ] },
  { version: '1.91', date: '07/10/2026', items: [
    'Sorbonnes : à l’étape « Mesures ambiantes », un bouton reprend en un toucher la température, l’hygrométrie, la pression et les appareils saisis sur une autre sorbonne de la mission.',
    'Torches aspirantes : un seul point de mesure s’affiche tant que le nombre de points n’est pas choisi (au lieu de 10).'
  ] },
  { version: '1.90', date: '07/10/2026', items: [
    'Fiches réalignées sur le Rapso : la filtration de la CTA n’apparaît que si on l’affiche, les grilles des locaux de charge s’ajoutent une à une, le commentaire des bras ne s’ouvre que si le bras n’est pas adapté.',
    'Température et pression dans le conduit, commentaires et valeurs de l’an dernier : facultatifs, plus signalés « à saisir ».',
    'Listes déroulantes : la valeur imposée s’affiche à côté du choix (vitesse de captage des bras, plage INRS, vitesse de transport, débit des machines à bois). Bras : la vitesse de captage se remplit d’elle-même, avec la liste exacte du Rapso.'
  ] },
  { version: '1.89', date: '06/10/2026', items: [
    'Plan du site : zoomez en pinçant à deux doigts, le point sous les doigts reste en place (Ctrl + molette sur PC). Les boutons − / + restent disponibles.'
  ] },
  { version: '1.88', date: '06/10/2026', items: [
    'Sanitaires : WC / urinoirs, douches et lavabos laissés vides comptent pour 0 ; ils ne sont plus signalés « à saisir » ni manquants.'
  ] },
  { version: '1.87', date: '06/10/2026', items: [
    'Bâtiment : les bâtiments déjà saisis dans la mission sont proposés sous la case, en un toucher.',
    'Niveau : liste RDC, R+1 à R+5, puis R-1 à R-3 et Toiture, avec « Autre… » pour un cas particulier.'
  ] },
  { version: '1.86', date: '06/10/2026', items: [
    '« Ajouter une installation » est en haut de la vue d’ensemble (et « Ajouter » en haut de la liste d’un type) : plus besoin de redescendre toute la liste.'
  ] },
  { version: '1.85', date: '06/10/2026', items: [
    'Mission de démonstration complète : 65 installations sur les 23 types, avec niveaux, série de bureaux, mesures au cône, double flux, installation non contrôlée, marques « à revoir » et notes de visite.'
  ] },
  { version: '1.84', date: '05/10/2026', items: [
    'Plan du site : « Ajouter un plan » accepte un PDF du client ; chaque page devient un plan, nommé d’après le niveau quand il est indiqué (RDC, R+1, sous-sol…).'
  ] },
  { version: '1.83', date: '05/10/2026', items: [
    'Rapport des gros sites : photos préparées une à une et réduites à la taille utile (PDF environ trois fois plus léger, mémoire de la tablette épargnée), avec l’avancement affiché (« Préparation des photos 40 / 180 », puis mise en page).'
  ] },
  { version: '1.82', date: '05/10/2026', items: [
    'Données protégées : l’appli demande au navigateur de ne pas les effacer quand l’appareil manque de place.',
    'Accueil : rappel « Copie de sauvegarde conseillée » pour une mission modifiée et non envoyée depuis 6 h, avec un bouton pour l’envoyer (mail, OneDrive…).'
  ] },
  { version: '1.81', date: '05/10/2026', items: [
    'Plus rapide sur les gros sites : « Compléter à la suite » ne recalcule plus la vérification à chaque saisie.'
  ] },
  { version: '1.80', date: '05/10/2026', items: [
    '« Vérifier avant de partir » : doublons possibles (même type, même bâtiment, même nom).',
    '« Pour la prochaine visite » : notes proposées d’après la visite (non contrôlées, à revoir, bouches faibles), ajoutées d’un toucher aux notes reprises l’an prochain.'
  ] },
  { version: '1.79', date: '05/10/2026', items: [
    '« Vérifier avant de partir » : installations non satisfaisantes sans observation, à rédiger avant le rapport.',
    'Photos de la mission en un zip (menu « ⋯ ») : un dossier par bâtiment, photos nommées bâtiment – local – n°.',
    'Double flux : déséquilibre marqué entre soufflage et extraction signalé (indication technique).',
    'Modifications depuis la version précédente du rapport (menu « ⋯ ») : avis et valeurs changés, installations ajoutées ou retirées, en PDF.'
  ] },
  { version: '1.78', date: '05/10/2026', items: [
    'Haut de fiche allégé : flèches ‹ › et un seul bouton ⋯ (calculette, dupliquer, en série, à revoir, plan).',
    'Passage d’une étape à l’autre avec un léger glissement ; couleurs des avis harmonisées entre l’appli et les documents.'
  ] },
  { version: '1.77', date: '05/10/2026', items: [
    'Rapport : index des installations en dernière annexe (ordre alphabétique, bâtiment, niveau, n° sur le plan, avis, page).',
    'Synthèse par bâtiment pour le client (menu « ⋯ ») : PDF à part du rapport, bilan par bâtiment et points non satisfaisants.'
  ] },
  { version: '1.76', date: '05/10/2026', items: [
    '« Vérifier avant de partir » › « Compléter à la suite » : ouvre chaque fiche incomplète sur la case qui manque, puis passe à la suivante.',
    'Valeur déjà saisie remplacée ou effacée : un bandeau « Annuler » permet de la retrouver.'
  ] },
  { version: '1.75', date: '05/10/2026', items: [
    '« Terminé » signale les cases encore vides : un toucher amène à l’étape, ou « Terminer quand même ».',
    'Boutons − / + pour l’effectif, les WC, douches, lavabos et le nombre de bouches.',
    'Commentaire appliqué à d’autres fiches du même type (cases à cocher, « Tout le bâtiment »), ajouté à la suite d’un commentaire existant, annulable.',
    'Tablette ou téléphone à l’horizontale : liste des installations à gauche, fiche à droite.'
  ] },
  { version: '1.74', date: '05/10/2026', items: [
    'Touche Entrée : enregistre la valeur et passe à la case suivante, puis à l’étape suivante (s’arrête sur les boutons de choix à remplir, jamais sur « Terminé »). Aussi dans le tableau.',
    'Dans chaque bâtiment, les installations sont rangées par ordre alphabétique (Bureau 2 avant Bureau 10).',
    'Recherche : Entrée ouvre la fiche quand la recherche désigne une seule installation (« 104 » → Bureau 104).'
  ] },
  { version: '1.73', date: '05/10/2026', items: [
    'Flèches ‹ › en haut de chaque fiche : fiche précédente ou suivante, dans l’ordre de la liste.',
    'Ordre de visite des bâtiments (menu « ⋯ » de la mission) : la vue d’ensemble, « Suivante » et le plan suivent l’ordre choisi.',
    'Bilan : « Reste à faire par bâtiment », un toucher ouvre le bâtiment dans la vue d’ensemble.'
  ] },
  { version: '1.72', date: '05/10/2026', items: [
    'Saisie en tableau des bureaux, ERP et sanitaires (lien « Tableau » de la vue d’ensemble) : une ligne par local, saisie à la suite, avis mis à jour à chaque valeur.',
    'Niveau / étage dans l’identification de chaque installation ; la vue d’ensemble range un bâtiment par niveau.',
    '« Continuer » en tête de la vue d’ensemble : la dernière fiche ouverte, en un toucher.',
    '« Marquer à revoir » sur une fiche : filtre « À revoir » et rappel avant de partir.',
    '« En série » : plusieurs copies d’une installation, numérotées à la suite (Bureau 101 → 102, 103…).',
    '« Voir sur le plan » depuis une fiche placée.'
  ] },
  { version: '1.71', date: '05/10/2026', items: [
    'Questionnaire client avant la visite (menu « ⋯ » de la mission) : un Excel tiré de la mission (effectif des locaux, valeurs de référence, % d’air neuf, remarques, questions sur le site) ; rempli par le client puis importé, chaque réponse est proposée avec une case à cocher.'
  ] },
  { version: '1.70', date: '05/10/2026', items: [
    'Plan : zoom (− / + / Ajuster) en gardant sa position, épingles filtrées par les compteurs et la recherche, placement à la chaîne bâtiment par bâtiment avec « Passer ».'
  ] },
  { version: '1.69', date: '05/10/2026', items: [
    'Vue d’ensemble : les compteurs (À faire, En cours, Non satisf., Terminé) filtrent la liste d’un toucher ; un second toucher affiche tout.',
    'Grands bâtiments : installations rangées par type, dépliables sur place (plus d’écran « Voir tout »).',
    'Une fiche ouverte depuis la vue d’ensemble y revient, à la même position dans la liste.'
  ] },
  { version: '1.68', date: '05/10/2026', items: [
    '« Pourquoi cet avis ? » sous l’avis de chaque installation : ce qui a décidé le résultat, en clair (débit et minimum, volume qui compense, absence d’ouvrant, règle des 15 m³/h en sanitaires…).'
  ] },
  { version: '1.67', date: '05/10/2026', items: [
    'Mesure au cône : choisissez votre cône K35 (coeff. 22), K75 (coeff. 50) ou K120 (coeff. 135) en un geste ; un coefficient libre reste possible pour un cas particulier.'
  ] },
  { version: '1.66', date: '05/10/2026', items: [
    'Local à pollution spécifique : taux de renouvellement (débit extrait ÷ volume). Vous saisissez le taux que vous retenez pour l’activité et sa source, ou reprenez en un geste un taux déjà retenu sur un autre local ; sans taux recommandé, il reste informatif.'
  ] },
  { version: '1.65', date: '05/10/2026', items: [
    'Local à pollution spécifique : choisissez avant de mesurer ce que vous contrôlez (extraction, air neuf ou les deux) ; la partie compensation est retirée, la plaque signalétique n’est plus proposée.',
    'Bureaux, sanitaires et locaux spécifiques : débit bouche par bouche au cône, aux dimensions de la bouche (largeur × longueur ou diamètre, × vitesse) ou en débit direct.',
    'Listes : chaque installation affiche son local ou son repère (avec le bâtiment), et les missions la référence de l’offre (avec le client).',
    'Bureaux en soufflage ou double flux : l’absence d’ouvrant ne rend plus l’avis non satisfaisant ; % d’air neuf non saisi = tout l’air soufflé compté.',
    'Sanitaires : la limite de 15 m³/h « individuel » ne vaut plus que pour un local isolé (1 WC et/ou 1 douche).',
    'Plus de fichier .json ouvert à chaque installation terminée (sauvegarde auto seulement dans le dossier choisi sur ordinateur).'
  ] },
  { version: '1.64', date: '04/10/2026', items: [
    'Rapport précédent importé : les débits mesurés l’an dernier (CTA, extracteurs, hottes, captages) deviennent les valeurs N-1 des installations créées, avec l’historique.',
    'Importer le dossier de valeurs de référence du client (Excel, CSV ou PDF), menu « ⋯ » de la mission : chaque valeur est rapprochée de son installation et de son champ, vous cochez ce que vous reprenez.',
    'Constat rédigé aussi pour « Impossible de se prononcer » : valeurs de référence absentes et dossier à demander au chef d’établissement.'
  ] },
  { version: '1.63', date: '04/10/2026', items: [
    'Installation non satisfaisante : « Rédiger le constat à partir des mesures » écrit l’observation (mesure et objectif, état défavorable, bouche faible), à relire et compléter.',
    'Nouveau client : importez le rapport PDF du contrôle précédent dans « Créer les installations » ; l’appli y repère les installations (type, bâtiment, local) et vous relisez la liste avant de créer.'
  ] },
  { version: '1.62', date: '04/10/2026', items: [
    'Mesure au cône bouche par bouche (bureaux, ERP, locaux fumeurs) : saisissez la vitesse de chaque bouche, l’appli applique le K du cône (retenu d’une visite à l’autre), fait le total de la pièce et signale une bouche nettement plus faible que les autres.',
    'Diamètre d’un conduit rond calculé depuis son tour, mesuré au mètre ruban (isolant déduit).',
    'Sous la photo de la plaque : débit nominal (débit mesuré en % du nominal) et facteur K du ventilateur (Q = K × √Δp). Facteur K aussi dans la calculette.'
  ] },
  { version: '1.61', date: '04/10/2026', items: [
    'Conditions de mesure en haut de l’étape de mesure des installations de captage : points caractéristiques, mouvements d’air perturbateurs (arrêté du 8 octobre 1987, art. 4).',
    'Mesure en conduit : choisissez la distance au coude ou au registre en amont, l’appli estime l’erreur maximale du schéma de points et indique celui qui reste sous 5 % (INRS, PR 49).'
  ] },
  { version: '1.60', date: '04/10/2026', items: [
    'Positions des points de mesure sous les grilles : profondeur depuis la paroi dans un conduit rond (méthode des aires égales), distances aux bords pour un conduit rectangulaire ou une hotte.',
    'Étiquette QR d’une seule installation depuis sa fiche, et choix de la case de départ pour finir une planche déjà entamée.',
    'Visa du technicien : dessiné une fois dans le profil, il apparaît sur la page de garde du rapport et sur le compte rendu. « Validé par » reprend le relecteur.'
  ] },
  { version: '1.59', date: '04/10/2026', items: [
    'Installation non contrôlée : choisissez le motif (accès impossible, à l’arrêt…) ; elle apparaît comme telle dans le rapport au lieu d’une fiche vide.',
    'Contre-visite (Bilan ou menu ⋯) : nouvelle mission avec seulement les installations non satisfaisantes, mesure initiale en N-1, rapport d’origine rappelé.',
    'Noms de bâtiments à harmoniser (« Bât B » / « Bâtiment B - Production ») proposés dans « Vérifier avant de partir ».',
    'Relecture (menu ⋯) : validation et commentaires par installation, puis « Rapport vérifié par … le … » dans le rapport.'
  ] },
  { version: '1.58', date: '04/10/2026', items: [
    'Créer les installations par quantités (menu ⋯ ou sélection des installations) : tapez le nombre par type dans le tableau, ou collez / importez un tableau Excel (type, nombre, bâtiment, nom). Tout est créé d’un coup, avec les quantités prévues au devis. Modèle Excel téléchargeable.'
  ] },
  { version: '1.57', date: '04/10/2026', items: [
    'Mesure très proche du seuil (à moins de 5 %) : signalée « à confirmer » sous l’objectif et dans « Vérifier avant de partir ».',
    'Point aberrant dans une grille (très différent des autres points) : signalé sous la grille, à revérifier avant de quitter le poste.',
    'Quantités prévues au devis (« Préparer la visite ») : l’écart avec les installations de la mission est signalé avant de partir.'
  ] },
  { version: '1.56', date: '04/10/2026', items: [
    'Bilan d’air neuf des CTA : dans la fiche d’une CTA, cochez les locaux qu’elle alimente ; l’air neuf mesuré est comparé au besoin réglementaire cumulé de ces locaux (R4222-6). Repris dans le rapport (4.4).',
    'Historique : la mesure principale de chaque installation est gardée de visite en visite et affichée en petite courbe dans la fiche.',
    'Calculette de terrain (bouton en haut des fiches et menu ⋯) : débit d’après la vitesse et la section, vitesse au tube de Pitot, renouvellement d’air, air neuf par occupant.'
  ] },
  { version: '1.55', date: '04/10/2026', items: [
    'Préparer la visite (menu ⋯) : notes pratiques du site et des installations, reprises l’an prochain et hors rapport ; matériel à emporter selon les installations ; étalonnage des appareils.',
    'Photo de l’an dernier affichée à côté du bouton photo, pour reprendre le même cadrage.',
    'Temps passé sur les fiches, par type, dans le Bilan (interne) : pour chiffrer la prochaine visite.',
    'Bilan du réseau sur le schéma : débit au ventilateur comparé à la somme des débits mesurés aux installations raccordées.'
  ] },
  { version: '1.54', date: '04/10/2026', items: [
    'Guide d’utilisation et visite guidée mis à jour : étiquettes QR, objectif avant la mesure, photos annotées et plaque, plan du site, schéma du réseau, documents du client, envoi par mail.'
  ] },
  { version: '1.53', date: '04/10/2026', items: [
    'Photo de la plaque signalétique : en bas de la fiche d’un équipement, photographiez la plaque (marque, modèle, débit nominal). Elle est reprise à la visite suivante, hors rapport.'
  ] },
  { version: '1.52', date: '04/10/2026', items: [
    'Nouvelle installation depuis le schéma de réseau ou le plan du site : type, nom et bâtiment, puis un toucher pour la placer. Elle rejoint la mission, à renseigner ensuite comme les autres.'
  ] },
  { version: '1.51', date: '04/10/2026', items: [
    'Schéma de réseau simplifié : installations, ventilateur, filtre, rejet et retour d’air. Les gaines se tracent en touchant le départ puis l’arrivée ; toucher une gaine crée un piquage (division vers plusieurs installations). Le sens de l’air et la couleur des gaines sont automatiques.'
  ] },
  { version: '1.50', date: '04/10/2026', items: [
    'Annoter une photo : bouton crayon sur chaque photo pour entourer, flécher ou écrire sur le défaut (3 couleurs). La photo annotée part dans le rapport ; l’original est conservé pour reprendre l’annotation.'
  ] },
  { version: '1.49', date: '04/10/2026', items: [
    'Étiquettes QR : avant la visite, imprimez depuis la mission (menu ⋯) une planche d’étiquettes, une par installation, avec son nom dessous. Collez-les sur site ; l’an prochain, « Scanner l’étiquette » (ou l’appareil photo du téléphone) ouvre directement la bonne fiche.'
  ] },
  { version: '1.48', date: '04/10/2026', items: [
    'Objectif avant la mesure : au-dessus de chaque champ de mesure, la valeur à atteindre pour un avis satisfaisant (déduite du calcul de l’appli), avec « atteint / non atteint » dès la saisie.'
  ] },
  { version: '1.47', date: '04/10/2026', items: [
    'Schéma de réseau refait : on choisit d’abord les types d’installations du réseau, puis on place les vraies installations d’un toucher (nom, numéro et couleur de l’avis repris).',
    'Numéros et noms sur chaque élément, couleurs au choix, gaines colorées selon leur rôle (aspiration, rejet, recyclage, air neuf), légende et nomenclature à l’écran et dans le rapport.'
  ] },
  { version: '1.46', date: '04/10/2026', items: [
    'Schémas de réseau : bouton « Dessiner un schéma de réseau » ajouté aussi dans l’onglet Plan de la mission.'
  ] },
  { version: '1.45', date: '04/10/2026', items: [
    'Sanitaires : un WC, une salle de bains ou de douches à usage individuel est comparé à 15 m³/h (article R4212-6), et non plus à 30 ou 45 m³/h.'
  ] },
  { version: '1.44', date: '04/10/2026', items: [
    'Envoyer par mail : le rapport PDF et le fichier de la mission (pour modifier sur ordinateur) partent dans un mail prêt (objet, texte, signature) ; choisissez Outlook puis le destinataire.'
  ] },
  { version: '1.43', date: '04/10/2026', items: [
    'Documents joints : dans les données de la mission, joignez photos, images ou PDF remis par le client (plan du réseau d’aspiration, schéma de l’installateur…). Ils sont annexés au rapport et repris à la visite suivante.',
    'Schéma de réseau : sans plan du client, dessinez le réseau sur site en quelques touchers (postes, captages, registres, filtre, ventilateur, rejet), reliez par des gaines fléchées et rattachez chaque poste à son installation.'
  ] },
  { version: '1.42', date: '04/10/2026', items: [
    'Plan du site : photographiez le plan d’évacuation, placez chaque installation d’un toucher. Les épingles prennent la couleur de l’avis, le plan apparaît dans le rapport et revient à la visite suivante.'
  ] },
  { version: '1.41', date: '04/10/2026', items: [
    'Couleurs de l’appli alignées sur le bleu SOCOTEC du rapport PDF.',
    'Nouvel en-tête de mission : client, site, date, technicien et anneau d’avancement.',
    'Listes : bande de couleur selon l’avis et barre d’avancement sous chaque bâtiment.'
  ] },
  { version: '1.40', date: '04/10/2026', items: [
    'Vue « Par type » : chaque ligne affiche le nom de l’installation, le bâtiment au-dessus.',
    'Bouton « Dupliquer » des listes plus grand et séparé de la flèche d’ouverture.',
    'Ouverture de l’appli sans attente : l’écran d’accueil animé ne s’affiche en entier qu’au premier lancement.'
  ] },
  { version: '1.39', date: '04/10/2026', items: [
    'Ouverture plus rapide : les modules PDF et Excel ne se chargent plus qu’au moment de s’en servir.',
    'Nouvel écran « À propos » (accueil) : version, réglementation, normes et guides INRS appliqués.'
  ] },
  { version: '1.37', date: '03/10/2026', items: [
    'Trois nouveaux types d’après les guides INRS : décapage / grenaillage au jet libre (ED 768), machines-outils à fluide de coupe (ED 972), postes manuels aux solvants (ED 6049).',
    'Grilles de points : pavé numérique intégré, « Valider » passe au point suivant.',
    'Mode « Plein soleil » (bouton thème de l’accueil) : contraste maximal et boutons agrandis.',
    'Un pictogramme par type d’installation.'
  ] },
  { version: '1.36', date: '03/10/2026', items: [
    'Recyclage : surveillance obligatoire (R4222-16), renvoi interdit vers un local à pollution non spécifique (R4222-9), information du médecin du travail et du CSE (R4222-17).',
    'Local à pollution spécifique : sens de l’air vers les locaux voisins (R4212-5).',
    'Guide d’utilisation mis à jour avec toutes les fonctions.'
  ] },
  { version: '1.34', date: '03/10/2026', items: [
    'Nouveau type « Local à pollution spécifique » (laboratoire, atelier de soudure…) : extraction globale, air neuf par rapport au minimum réglementaire (R4222-11 / R4222-6), compensation.',
    'Nouveau type « Recyclage de l’air » : contrôle semestriel (concentration dans l’air recyclé, surveillance, épuration) et poussières du local (R4222-10 : 4 et 0,9 mg/m³).'
  ] },
  { version: '1.33', date: '03/10/2026', items: [
    'Relevé pour le dossier de valeurs de référence (arrêté du 8 octobre 1987) : à activer dans les infos mission quand la prestation est prévue au devis, puis menu « ⋯ ». Une fois validé par le client, ses valeurs servent de références à la visite suivante.'
  ] },
  { version: '1.32', date: '03/10/2026', items: [
    'Travail à plusieurs sur un site : chacun saisit ses bâtiments, puis « Fusionner le travail d’un collègue » (menu « ⋯ ») réunit tout dans une seule mission.'
  ] },
  { version: '1.31', date: '03/10/2026', items: [
    'Alerte sous le champ quand une mesure paraît inhabituelle (69 au lieu de 6,9…).',
    '« Vérifier avant de partir » signale aussi les incohérences : dates, avis, infos du rapport.',
    'Compte rendu de fin de visite signé par le client sur l’écran (depuis le Bilan).',
    'Envoi du rapport en un geste (mail, Teams…) et export Excel de la synthèse (menu « ⋯ »).',
    'Accueil : recherche, filtres en cours / terminées / archivées, avancement de chaque mission.'
  ] },
  { version: '1.30', date: '03/10/2026', items: [
    'Écran de mission allégé, avec un Bilan (anneau des avis, points non satisfaisants).',
    '« Terminé, installation suivante » pour enchaîner sans repasser par la liste.',
    'Avis mis à jour en direct en bas de chaque fiche.',
    'Thème sombre (bouton sur l’accueil) et bouton « Aujourd’hui » sur les dates.'
  ] }
];

var SEEN_VERSION_KEY = 'aeration_seen_version_v1';
var TOUR_DONE_KEY = 'aeration_tour_done_v1';

function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

// === Nouveautés ===

function renderNouveautesCard() {
  var seen = lsGet(SEEN_VERSION_KEY);
  if (seen === APP_VERSION) return '';
  // Tout premier lancement : la visite guidée suffit, pas de « nouveautés » pour quelqu'un qui découvre
  if (!seen && !state.missions.length) { lsSet(SEEN_VERSION_KEY, APP_VERSION); return ''; }
  var news = NOUVEAUTES.filter(function (n) { return !seen || versionGreater(n.version, seen); });
  if (!news.length) { lsSet(SEEN_VERSION_KEY, APP_VERSION); return ''; }
  var h = '<div class="card news-card"><div class="news-head"><span class="news-badge">Nouveau</span>' +
    '<span class="news-title">Quoi de neuf dans l’appli</span></div><ul class="news-list">';
  // Carte courte (v2.48) : la dernière version seule, 3 points au plus ; le reste replié. Après plusieurs
  // versions manquées, la carte faisait tout l'écran d'accueil.
  var items = [];
  news.forEach(function (n) { items = items.concat(n.items); });
  var visibles = news[0].items.slice(0, 3), reste = items.slice(visibles.length);
  visibles.forEach(function (it) { h += '<li>' + escapeHtml(it) + '</li>'; });
  h += '</ul>';
  if (reste.length) {
    h += '<details class="news-reste"><summary>' + reste.length + ' autre' + (reste.length > 1 ? 's' : '') + ' nouveauté' + (reste.length > 1 ? 's' : '') +
      (news.length > 1 ? ' depuis la version ' + escapeHtml(news[news.length - 1].version) : '') + '</summary><ul class="news-list">';
    reste.forEach(function (it) { h += '<li>' + escapeHtml(it) + '</li>'; });
    h += '</ul></details>';
  }
  h += '<button class="btn btn-gray btn-small" onclick="dismissNouveautes();">J’ai compris</button></div>';
  return h;
}

function versionGreater(a, b) {
  var pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

function dismissNouveautes() {
  lsSet(SEEN_VERSION_KEY, APP_VERSION);
  render();
}

function renderNouveautesHistorique() {
  var h = '<div class="section-title">Historique des nouveautés</div>';
  NOUVEAUTES.forEach(function (n) {
    h += '<div class="card"><div style="font-weight:600;">Version ' + escapeHtml(n.version) + ' <span class="subtitle">· ' + escapeHtml(n.date) + '</span></div><ul class="news-list">';
    n.items.forEach(function (it) { h += '<li>' + escapeHtml(it) + '</li>'; });
    h += '</ul></div>';
  });
  return h;
}

// === Visite guidée ===

var TOUR_STEPS = [
  { icon: 'building', titre: 'Une mission = une visite de site',
    texte: 'Créez une mission, ou repartez de la visite de l’an dernier (fichier JSON ou classeur Rapso) : bâtiments et installations sont repris, il ne reste qu’à mesurer.' },
  { icon: 'list', titre: 'Quatre onglets en bas',
    texte: 'Liste : toutes les installations, la recherche et trois filtres ; « + Installation » en ajoute une. Plan : le site avec ses épingles et ce qu’il reste à placer. Bilan : les avis en chiffres. Rapport : tout ce qui sert à finir. Les notes de visite et le menu ⋯ sont en haut.' },
  { icon: 'zap', titre: 'Une installation, une page',
    texte: 'Touchez une case, remplissez-la en bas de l’écran, la page ne change pas. Les calculs et l’avis suivent. Au repos, il ne reste en bas que l’avis et « Terminé, suivante » ; la voix, les photos de plaque, les notes, la copie d’une fiche sont dans le menu ⋯ en haut.' },
  { icon: 'check', titre: 'Avant de quitter le site',
    texte: 'L’onglet Rapport liste ce qui manque ou paraît incohérent : un toucher ouvre la fiche au bon endroit. Le client signe le compte rendu sur l’écran.' },
  { icon: 'download', titre: 'Le rapport, au même endroit',
    texte: 'Rapport PDF au format Rapso, relecture des textes, mail prêt dans Outlook (rapport + mission), export Excel. Tout est enregistré sur le téléphone et sauvegardé automatiquement à chaque installation terminée.' }
];

function shouldShowTour() {
  return !lsGet(TOUR_DONE_KEY) && !state.missions.length;
}

function startTour() {
  state.tourStep = 0;
  renderTour();
}

function renderTour() {
  var root = document.getElementById('tour-root');
  if (!root) { root = document.createElement('div'); root.id = 'tour-root'; document.body.appendChild(root); }
  if (typeof state.tourStep !== 'number') { root.innerHTML = ''; return; }
  var i = state.tourStep, s = TOUR_STEPS[i], last = i === TOUR_STEPS.length - 1;
  var dots = TOUR_STEPS.map(function (_, j) { return '<span class="tour-dot' + (j === i ? ' active' : '') + '"></span>'; }).join('');
  root.innerHTML = '<div class="tour-overlay"><div class="tour-card" role="dialog" aria-modal="true" aria-label="Visite guidée">' +
    '<div class="tour-icon">' + getIcon(s.icon) + '</div>' +
    '<div class="tour-step">' + (i + 1) + ' / ' + TOUR_STEPS.length + '</div>' +
    '<h2 class="tour-title">' + escapeHtml(s.titre) + '</h2><p class="tour-text">' + escapeHtml(s.texte) + '</p>' +
    '<div class="tour-dots">' + dots + '</div>' +
    (last
      ? '<button class="btn btn-primary" onclick="endTour(true);">' + ICONS.play + ' Essayer avec la mission de démo</button>' +
        '<button class="btn btn-gray" onclick="endTour(false);">Commencer</button>'
      : '<div class="row"><button class="btn btn-gray" onclick="endTour(false);">Passer</button>' +
        '<button class="btn btn-primary" onclick="state.tourStep++;renderTour();">Suivant ' + ICONS.arrowRight + '</button></div>') +
    '</div></div>';
}

function endTour(withDemo) {
  lsSet(TOUR_DONE_KEY, '1');
  lsSet(SEEN_VERSION_KEY, APP_VERSION);
  state.tourStep = null;
  renderTour();
  if (withDemo && typeof loadDemoMission === 'function') loadDemoMission();
  else render();
}

console.log('✓ Prise en main (visite guidée, nouveautés) chargée');
