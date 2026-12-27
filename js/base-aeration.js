// base-aeration.js - Base aération : une fiche par type d'installation, en lecture seule (2026-12-14)
// Décisions de Quentin : rangée par type ; seulement ce qui est sourcé (sinon on ne met pas) ; base de
// données non modifiable par les techniciens ; jamais dans le rapport. Elle ne fait que rassembler ce que
// l'appli sait déjà : références (js/ed-reference.js), critères, schémas de mesure (js/ou-mesurer.js) et
// cas tranchés sourcés de la FAQ (js/faq.js, nature « texte » seulement).

var BASE_AERATION = {
  cabines_peinture: {
    faq: [], // les deux cas de la FAQ (vitesse en cabine ouverte, recyclage) sont déjà dans les règles ci-dessous
    // Relu dans le guide (dossier GUIDES PAR INSTALLATIONS / CABINE DE PEINTURE) le 2026-12-14
    regles: [
      { t: 'Le débit et le nombre de renouvellements ne disent pas si la cabine protège : seules la vitesse de l’air, sa direction et l’homogénéité de sa répartition sont représentatives.', s: 'INRS ED 839, § 4.1' },
      { t: 'Pendant l’application, les pistolets doivent être asservis au fonctionnement de la ventilation (et, en cabine fermée mixte, à la position du registre de la phase pistolage).', s: 'INRS ED 839, § 4.1' },
      { t: 'En position séchage, un dispositif de sécurité doit rendre l’application impossible ; un dispositif doit rendre le recyclage impossible pendant l’application.', s: 'INRS ED 839, § 4.1 et § 5.5' },
      { t: 'Cabine fermée à ventilation verticale : plus de 0,3 m/s dans la zone de travail, cabine vide ; avec un objet connu en place, au moins 0,4 m/s en moyenne. Flux régulier dans le temps et homogène.', s: 'INRS ED 839, § 4.2.1.2' },
      { t: 'Air entrant dans le plénum soufflant : pas plus de 5 m/s, au-delà le flux devient turbulent et hétérogène dans la cabine.', s: 'INRS ED 839, § 4.2.1.2' },
      { t: 'Fosse de peinture : ventilation verticale, de préférence ascendante, de l’ordre de 0,7 m/s, avec la ventilation du plafond maintenue ; largeur d’au moins 0,80 m ; pistolage asservi à la ventilation et à l’éclairage.', s: 'INRS ED 839, § 4.2.1.2 (cas des fosses)' },
      { t: 'Cabine ouverte à ventilation horizontale : vitesse moyenne d’au moins 0,5 m/s, aucun point sous 0,4 m/s.', s: 'INRS ED 839, § 4.3.1.3' },
      { t: 'Filtres du plénum : à remplacer dès que leur colmatage fait baisser le débit sous les exigences ; colmatage suivi par un indicateur de pression différentielle.', s: 'INRS ED 839, § 8.2 et § 10.2' },
      { t: 'Registre de l’installation : plans avec les points de mesure, calculs de l’installateur, valeurs mesurées à la réception, calendrier et opérations d’entretien, modifications.', s: 'INRS ED 839, § 10.1' }
    ],
    criteres: function () { return baCriteresCabines(); }
  },

  // ——— Locaux (Code du travail : réponses déjà sourcées de la FAQ) ———
  bureaux: { faq: ['debits-r4222-6', 'ventilation-naturelle', 'ouvrants-accessibles', 'circulation-episodique', 'bureau-climatise', 'air-pollue-vers-bureaux'] },
  erp: { faq: ['debits-r4222-6', 'ventilation-naturelle', 'ouvrants-accessibles', 'circulation-episodique', 'air-pollue-vers-bureaux'] },
  sanitaires: { faq: ['sanitaires-tableau', 'sanitaire-individuel', 'sanitaires-cuisines'] },
  locaux_fumeurs: {
    regles: [
      { t: 'Extraction mécanique d’au moins 10 fois le volume du local par heure, entièrement indépendante de la ventilation du bâtiment.', s: 'Code de la santé publique, art. R3512-4' },
      { t: 'Local maintenu en dépression continue d’au moins 5 Pa par rapport aux pièces communicantes ; fermeture automatique.', s: 'Code de la santé publique, art. R3512-4' },
      { t: 'Pour lire quelques pascals, il faut un micromanomètre électronique (précision de l’ordre de 0,01 Pa) ; un manomètre à membrane (précision 5 Pa) ne suffit pas.', s: 'INRS ED 695, tableau XV' }
    ]
  },
  local_specifique: { faq: ['specifique-air-neuf', 'hierarchie-captage', 'compensation', 'air-pollue-vers-bureaux', 'recyclage-local-non-specifique'] },

  // ——— Centrales et extracteurs ———
  cta: { faq: ['air-recycle-pas-air-neuf', 'filtre-air-neuf', 'air-repris-meme-local', 'filtres-rechange', 'pression-statique-suivi', 'periodicite'] },
  extracteur: { faq: ['rejet-prise-air-neuf', 'compensation', 'pression-statique-suivi', 'periodicite'] },

  // ——— Captages ———
  sorbonnes: {
    regles: [
      { t: 'Sorbonne classique : à la réception, vitesses d’air frontales supérieures ou égales à 0,4 m/s en chaque point ; ces valeurs, consignées au procès-verbal, deviennent la référence des contrôles.', s: 'INRS ED 795, § 6' },
      { t: 'Un indicateur à sécurité positive doit déclencher une alarme visuelle et sonore si le débit extrait baisse trop.', s: 'INRS ED 795, § 3 ; Code du travail R4222-13' },
      { t: 'L’écran ne doit pas pouvoir être totalement fermé ; des butées limitent l’ouverture de travail, et leur dépassement, volontaire, doit déclencher une alarme.', s: 'INRS ED 795, § 3' },
      { t: 'Le local est maintenu en dépression par rapport aux locaux voisins, de l’ordre de 10 à 20 Pa.', s: 'INRS ED 795, § 5.1' },
      { t: 'Contrôles : chaque jour l’indicateur de débit ; chaque semaine les alarmes (débit, butées) ; chaque semestre l’écoulement au fumigène ; chaque année la vitesse dans l’ouverture comparée à la référence, et l’indicateur avec son alarme.', s: 'INRS ED 795, § 7.2' }
    ],
    faq: ['sorbonne-04', 'sorbonne-degradation']
  },
  hottes: {
    regles: [
      { t: 'Une hotte est un captage récepteur : placée au-dessus de la source, elle recueille un polluant entraîné vers elle (convection d’un procédé chaud) ; la vitesse de captage n’y joue aucun rôle.', s: 'INRS ED 695, chap. 3 (dispositifs récepteurs)' },
      { t: 'Pas de hotte en dôme si l’opérateur doit se pencher au-dessus du procédé : le flux doit aller de l’opérateur vers la source, puis vers l’aspiration.', s: 'INRS ED 695, chap. 3 (principes de captage)' }
    ],
    faq: ['captage-recepteur', 'types-captage', 'alarme-captage', 'compensation']
  },
  installations_diverses: {
    regles: [
      { t: 'Captage inducteur : le critère est la vitesse induite au point d’émission ; la vitesse dans l’ouverture ou dans les conduits ne peut en aucun cas servir de critère.', s: 'INRS ED 695, chap. 3 (dispositifs inducteurs)' },
      { t: 'Vitesses de captage au point d’émission : 0,25 à 0,5 m/s sans vitesse initiale en air calme (dégraissage) ; 0,5 à 1 m/s à faible vitesse (soudage, décapage, traitement de surface) ; 1 à 2,5 m/s en génération active (ensachage) ; 2,5 à 10 m/s à grande vitesse (meulage, abrasif).', s: 'INRS ED 695, tableau III' },
      { t: 'Vitesses minimales de transport dans les conduits : fumées 7 à 10 m/s ; poussières fines 13 à 18 ; poussières industrielles moyennes (meulage, ponçage) 18 à 20 ; poussières lourdes 20 à 23 ; humides plus de 23.', s: 'INRS ED 695, tableau VI' },
      { t: 'L’air pollué doit être rejeté hors des zones de prise d’air neuf ; le recyclage est à écarter en présence de polluants particulièrement toxiques.', s: 'INRS ED 695, chap. 6' },
      { t: 'Sans air de compensation, le local se met en dépression, les débits chutent et les courants d’air dispersent les polluants.', s: 'INRS ED 695, chap. 7' }
    ],
    faq: ['types-captage', 'hierarchie-captage', 'alarme-captage']
  },
  bras_aspiration: {
    regles: [
      { t: 'Bras articulé : débit calculé pour induire au moins 0,5 m/s au point de soudage, le bras placé à moins de 0,20 m de la source.', s: 'INRS ED 668, § 4.7' },
      { t: 'Le seuil de 0,4 m/s de la norme NF EN ISO 15012-2 est jugé trop faible face à des courants d’air d’environ 0,3 m/s.', s: 'INRS ED 668, § 4.7' },
      { t: 'Vitesse de transport : plus de 12 m/s pour les fumées de soudage, au moins 18 m/s pour un réseau mixte soudage et meulage.', s: 'INRS ED 668, § 8.1' },
      { t: 'Recyclage à proscrire pour le soudage : les gaz (CO, NOx, O3…) ne sont pas retenus ; les unités mobiles qui recyclent l’air dans l’atelier sont à proscrire.', s: 'INRS ED 668, § 4.7 et § 8.2.2' }
    ],
    faq: ['critere-inducteur', 'alarme-captage']
  },
  torches_aspirantes: {
    regles: [
      { t: 'Torche aspirante : débit d’air de l’ordre de 100 m³/h, mesuré en conditions réelles de travail, dispositif en place.', s: 'INRS ED 668, § 4.1 (critères de ventilation)' },
      { t: 'L’aspiration par la torche ne nuit pas au gaz de protection ni à la qualité de la soudure.', s: 'INRS ED 668, § 4.2' },
      { t: 'Vitesse de transport : plus de 12 m/s pour les fumées de soudage.', s: 'INRS ED 668, § 8.1' },
      { t: 'Recyclage à proscrire pour le soudage : les gaz ne sont pas retenus par les épurateurs.', s: 'INRS ED 668, § 8.2.2' }
    ],
    faq: ['alarme-captage']
  },
  gaz_echappement: {
    regles: [
      { t: 'Moteur à poste fixe : capter directement à la sortie de l’échappement.', s: 'INRS ED 6246, § 4.2' },
      { t: 'Débit d’aspiration, capteur tout près de l’échappement : Q = 1,2 × V × 0,0363 × n (V cylindrée en litres, n régime en tr/min, 1,2 pour 20 % d’air frais). La formule ne vaut que moteur tournant sans charge.', s: 'INRS ED 6246, § 4.2.1' },
      { t: 'Ordres de grandeur : au moins 400 m³/h pour un véhicule léger (3 L à 3 000 tr/min), au moins 1 000 m³/h pour un poids lourd (12 L à 1 900 tr/min).', s: 'INRS ED 6246, § 4.2.1' },
      { t: 'Capteur non raccordé à l’échappement (contrôle technique, réglage) : pour un véhicule léger, à moins de 30 cm de la sortie et au moins 1 000 m³/h.', s: 'INRS ED 6246, § 4.2.1' },
      { t: 'Véhicules en mouvement : le captage à la source n’est généralement pas possible, une ventilation générale doit maintenir les concentrations sous les VLEP ; sorties d’air compensées par des entrées équivalentes, balayage du volume sans placer les travailleurs entre les sources et l’extraction.', s: 'INRS ED 6246, § 4.2 et § 4.2.2' },
      { t: 'Ventilation générale : Q = K × D / (C − C0), D débit d’émission du polluant, C concentration tolérée, C0 concentration dans l’air neuf, K facteur de sécurité de 1 à 10.', s: 'INRS ED 6246, § 4.2.2' }
    ]
  },
  menuiserie: {
    regles: [
      { t: 'Vitesse de transport visée : 20 m/s, pour éviter les dépôts ; au-delà, bruit et consommation augmentent, et il est déconseillé de dépasser 28 m/s.', s: 'INRS ED 750, § 4.2.1 (réseaux de transport)' },
      { t: 'Le réseau doit garantir 20 m/s dans le collecteur et les débits requis à toutes les machines ; des registres asservis au fonctionnement des machines sont vivement recommandés.', s: 'INRS ED 750, § 4.3' },
      { t: 'Recyclage : by-pass vers l’extérieur hors chauffage, sonde mesurant en continu les poussières dans le conduit de recyclage, brides de mesure NF EN 13284-1 ; à titre indicatif, moins du cinquième de la VLEP dans le conduit.', s: 'INRS ED 750, § 4.5' },
      { t: 'Aspirateurs de nettoyage : au moins classe M (mieux H) selon NF EN 60335-2-69, conçus pour les poussières combustibles.', s: 'INRS ED 750, encadré 4 (nettoyage)' }
    ],
    faq: ['recyclage-cinquieme'] // 20 m/s : déjà dans les règles
  },
  menuiserie_bis: {
    regles: [
      { t: 'Vitesse de transport des poussières de bois : 20 m/s, sans dépasser 28 m/s.', s: 'INRS ED 750, § 4.2.1' },
      { t: 'Chaque machine doit recevoir le débit requis, le collecteur restant à 20 m/s ; registres asservis au fonctionnement des machines vivement recommandés.', s: 'INRS ED 750, § 4.3' }
    ]
  },
  box_peinture: {
    regles: [
      { t: 'Box de préparation des peintures : ventilation naturelle permanente par des ouvertures hautes et basses opposées, sans filtre.', s: 'INRS ED 839, ch. 4 (box de préparation) ; norme NF T 35-014' },
      { t: 'Extraction mécanique par captage localisé, asservie à la présence de l’opérateur, d’au moins 50 renouvellements du volume par heure (1 000 m³/h pour 20 m³).', s: 'INRS ED 839, ch. 4 (box de préparation)' },
      { t: 'Vitesse moyenne horizontale dans le plan d’ouverture supérieure à 0,5 m/s ; 0,3 m/s possible pour les pesées.', s: 'INRS ED 839, ch. 4 (box de préparation)' },
      { t: 'Compensation de l’air extrait favorisant un balayage horizontal ; contrôle annuel de la ventilation.', s: 'INRS ED 839, ch. 4 (box de préparation)' },
      // Relu dans l'ED 6406 (2021, téléchargé sur inrs.fr le 2026-12-14), plus récent que l'ED 839
      { t: 'Laboratoire à ventilation verticale descendante (plafond soufflant, sol aspirant) : vitesse moyenne d’au moins 0,3 m/s dans la section ventilée, aucun point sous 0,25 m/s, laboratoire vide ; le contrôle périodique peut se faire laboratoire aménagé, avec les mêmes critères.', s: 'INRS ED 6406, § 3.3' },
      { t: 'Laboratoire à ventilation horizontale : poste de pesée et de mélange à au moins 0,3 m/s en tout point du plan d’ouverture, au point d’émission le plus éloigné du dosseret ; poste d’essai de teinte à au moins 0,5 m/s en moyenne, aucun point sous 0,4 m/s ; les deux postes dans le même laboratoire : 0,5 et 0,4 m/s pour les deux.', s: 'INRS ED 6406, § 3.3' },
      { t: 'Mesure : d’abord un fumigène (une inversion ou un captage déficient rend la mesure inutile, l’enceinte n’est pas conforme). Ventilation verticale : plan horizontal à 1 m du sol, découpé en rectangles de 1 à 1,5 m de côté, un point au centre de chacun. Ventilation horizontale : plan vertical au point d’émission le plus éloigné, deux points sur la hauteur, deux ou plus sur la largeur.', s: 'INRS ED 6406, encadré 7' },
      { t: 'Ventilation permanente : aucun polluant ne doit s’échapper vers l’atelier ; pots de teinte ouverts dans une armoire ventilée, en dépression de l’ordre de 20 à 30 Pa.', s: 'INRS ED 6406, § 3.3' }
    ]
  },
  locaux_charge: {
    // Relu dans l'ED 6120 (téléchargé sur inrs.fr le 2026-12-14)
    regles: [
      { t: 'L’aspiration au plus près de la zone d’émission est souhaitable ; à défaut, une ventilation générale doit fonctionner en permanence pendant les charges, de préférence mécanique (la ventilation naturelle n’est pas toujours efficace ni pérenne).', s: 'INRS ED 6120, § 4.2.1' },
      { t: 'Débit minimal : Qmin = 0,055 × N × Igaz (N nombre total d’éléments en charge, Igaz en A), à additionner s’il y a plusieurs batteries, puis multiplié par 4 pour rester sous 25 % de la LIE : Qréel = 4 × Qmin.', s: 'INRS ED 6120, § 4.2.1 (formule de la norme NF EN 62485-3)' },
      { t: 'Igaz : chargeur régulé, courant de fin de charge donné par le fabricant ; chargeur non régulé, 40 % du courant de sortie ; chargeur spécial (rapide, à impulsions), valeur donnée par le fabricant.', s: 'INRS ED 6120, § 4.2.1' },
      { t: 'Autant de surface d’entrée d’air en partie basse que de sortie en partie haute ; ouvertures inobturables donnant directement sur l’extérieur ; air extrait entièrement rejeté dehors ; air de compensation jamais pris dans un local à pollution spécifique.', s: 'INRS ED 6120, § 4.2.1' },
      { t: 'Interverrouillage chargeur et ventilation : la mise sous tension d’un chargeur démarre la ventilation, l’arrêt de la ventilation coupe la charge (alarmes sonore et visuelle le cas échéant) ; temporisation de deux heures en fin de charge.', s: 'INRS ED 6120, § 4.2.1' },
      { t: 'En cas d’arrêt de la ventilation, le volume libre du local doit être au moins égal à 2,5 fois le Qréel.', s: 'INRS ED 6120, § 4.2.1' },
      { t: 'Détection d’hydrogène, facultative : alerte à 10 % de la LIE (0,4 % vol.), mise en sécurité et évacuation à 25 % de la LIE (1 % vol.) ; détecteurs en hauteur, à la verticale des batteries.', s: 'INRS ED 6120, § 4.2.2' }
    ]
  },
  tts: {
    regles: [
      { t: 'Le niveau global de risque (NGR) de chaque cuve décide du captage : NGR I à IV, captage localisé obligatoire ; V, souhaitable ; VI, pas d’exigence.', s: 'INRS ED 651, § 2.1' },
      { t: 'Captage sous couvercle, vitesse moyenne aux ouvertures (ouverture ≤ 0,1 m / > 0,1 m) : NGR I 1 / 1,3 m/s ; NGR II 0,7 / 0,9 ; NGR III et IV 0,5 / 0,65.', s: 'INRS ED 651, tableau V' },
      { t: 'Captage enveloppant, vitesse moyenne aux ouvertures (cabine ouverte / tunnel) : NGR I 0,5 / 0,7 m/s ; NGR II 0,4 / 0,6 ; NGR III et IV 0,3 / 0,5.', s: 'INRS ED 651, tableau VI' },
      { t: 'Hotte : les opérateurs ne doivent pas avoir les voies respiratoires dans le flux d’air.', s: 'INRS ED 651, figure 18 (hotte aspirante)' },
      { t: 'Air de compensation par un dispositif dédié, sans que le jet (enveloppe à 0,25 m/s) ne perturbe les captages ni les postes.', s: 'INRS ED 651, partie « Compensation d’air »' }
    ],
    faq: ['alarme-captage']
  },
  recyclage: { faq: ['recyclage-cinquieme', 'recyclage-defaillance', 'recyclage-information', 'recyclage-toxiques', 'recyclage-local-non-specifique', 'air-recycle-pas-air-neuf', 'periodicite'] },
  decapage: {
    regles: [
      { t: 'Débit extrait de la cabine : au moins 400 m³/h par m² de section (déplacement vertical, section = longueur × largeur) ou 1 000 m³/h par m² (déplacement horizontal, section = largeur × hauteur).', s: 'INRS ED 768, § 4.3' },
      { t: 'Ces valeurs sont à augmenter d’environ 40 % pour le dessablage, avec des produits toxiques (chrome, nickel, cadmium…) ou une cabine de plus de 15 m en déplacement horizontal.', s: 'INRS ED 768, § 4.3' },
      { t: 'Grande cabine (hauteur ≥ 7 m ou longueur ≥ 15 m) : taux de renouvellement toujours supérieur à 80 vol/h, 120 pour les opérations très polluantes.', s: 'INRS ED 768, annexe I' },
      { t: 'Caisson de grenaillage : vitesse dans les ouvertures d’au moins 3 m/s.', s: 'INRS ED 768, § 4.7.1' },
      { t: 'Conduits : au moins 20 m/s pour éviter les dépôts.', s: 'INRS ED 768, § 6.1' }
    ]
  },
  fluide_coupe: {
    regles: [
      { t: 'Captage enveloppant à privilégier : capot étanche avec une dépression de l’ordre de 20 à 50 Pa.', s: 'INRS ED 972, § 7.1.1' },
      { t: 'Objectif dans l’air : 0,5 mg/m³ (fraction inhalable), seule valeur limite disponible (NIOSH) ; il n’existe pas de valeur limite française ou européenne.', s: 'INRS ED 972, § 4.2.1' },
      { t: 'Recyclage : au plus le cinquième de cette valeur (0,1 mg/m³) ; les épurateurs montés sur la machine et rejetant dans l’atelier sont formellement déconseillés.', s: 'INRS ED 972, § 7.5 et 7.5.1' }
    ]
  },
  poste_solvant: {
    regles: [
      { t: 'Couvercle ou enceinte : vitesse moyenne aux ouvertures d’au moins 0,5 m/s si elles font 10 cm ou moins, 0,65 m/s au-delà.', s: 'INRS ED 6049, § 4.1' },
      { t: 'Cabine ouverte ventilée : 0,5 m/s en moyenne au droit de l’ouverture, flux homogène sans point sous 0,4 m/s.', s: 'INRS ED 6049, § 4.2' },
      { t: 'Aspiration latérale (bac, cuve de trempage) : orifices le long des bords, de préférence sur le plus grand côté.', s: 'INRS ED 6049, § 4.4' }
    ]
  }
};

// Tableau des valeurs chiffrées (décidé le 2026-12-14) : chaque valeur reprend une règle de la fiche ou un cas
// tranché sourcé, avec la même source. Rien d'autre.
var BA_VALEURS = [
  { type: 'bureaux', g: 'Air neuf par occupant (ventilation mécanique)', v: '25 m³/h bureaux et locaux sans travail physique ; 30 restauration, vente, réunion ; 45 travail physique léger ; 60 autres ateliers', s: 'Code du travail R4222-6' },
  { type: 'bureaux', g: 'Volume par occupant (ventilation naturelle)', v: '15 m³ bureaux et travail physique léger ; 24 m³ autres locaux', s: 'Code du travail R4222-4 et R4222-5' },
  { type: 'erp', g: 'Air neuf par occupant (ventilation mécanique)', v: '25 / 30 / 45 / 60 m³/h selon l’activité (comme les bureaux)', s: 'Code du travail R4222-6' },
  { type: 'erp', g: 'Volume par occupant (ventilation naturelle)', v: '15 m³ ou 24 m³ selon l’activité', s: 'Code du travail R4222-4 et R4222-5' },
  { type: 'sanitaires', g: 'Extraction des sanitaires collectifs', v: 'cabinet d’aisances isolé 30 m³/h ; salle de bains ou douches isolée 45 ; commune avec cabinet 60 ; groupés 30 + 15 N ; lavabos groupés 10 + 5 N', s: 'Code du travail R4212-6' },
  { type: 'sanitaires', g: 'Sanitaire à usage non collectif', v: '15 m³/h', s: 'Code du travail R4212-6, renvoi (**)' },
  { type: 'locaux_fumeurs', g: 'Extraction', v: 'au moins 10 volumes par heure, indépendante de la ventilation du bâtiment', s: 'Code de la santé publique, art. R3512-4' },
  { type: 'locaux_fumeurs', g: 'Dépression', v: 'au moins 5 Pa par rapport aux pièces communicantes', s: 'Code de la santé publique, art. R3512-4' },
  { type: 'local_specifique', g: 'Air neuf minimal', v: 'pas moins que les minimums par occupant de R4222-6', s: 'Code du travail R4222-11' },
  { type: 'cta', g: 'Périodicité du contrôle', v: 'au moins une fois par an', s: 'Arrêté du 8 octobre 1987, art. 2 b, 3.2, 4.2 a et 4.2 b ; Code du travail R4222-20' },
  { type: 'recyclage', g: 'Concentration dans la gaine de recyclage', v: 'au plus 1/5 de la VLEP de chaque polluant ; poussières sans effet spécifique : 0,8 mg/m³ (inhalable), 0,18 mg/m³ (alvéolaire)', s: 'INRS ED 6008, chap. 1, § 2 ; Code du travail R4222-10 ; arrêté du 8 octobre 1987, art. 4.2 b' },
  { type: 'recyclage', g: 'Périodicité du contrôle', v: 'au moins tous les six mois (concentration et systèmes de surveillance)', s: 'Arrêté du 8 octobre 1987, art. 2 b, 3.2, 4.2 a et 4.2 b ; Code du travail R4222-20' },
  { type: 'sorbonnes', g: 'Vitesse frontale (réception)', v: '≥ 0,4 m/s en chaque point', s: 'INRS ED 795, § 6' },
  { type: 'sorbonnes', g: 'Dépression du local', v: 'de l’ordre de 10 à 20 Pa', s: 'INRS ED 795, § 5.1' },
  { type: 'installations_diverses', g: 'Vitesse de captage au point d’émission', v: '0,25 à 0,5 m/s air calme ; 0,5 à 1 soudage, décapage, TTS ; 1 à 2,5 génération active ; 2,5 à 10 meulage, abrasif', s: 'INRS ED 695, tableau III' },
  { type: 'installations_diverses', g: 'Vitesse de transport', v: 'fumées 7 à 10 m/s ; poussières fines 13 à 18 ; moyennes 18 à 20 ; lourdes 20 à 23 ; humides plus de 23', s: 'INRS ED 695, tableau VI' },
  { type: 'bras_aspiration', g: 'Vitesse induite au point de soudage', v: '≥ 0,5 m/s, bras à moins de 0,20 m', s: 'INRS ED 668, § 4.7' },
  { type: 'bras_aspiration', g: 'Vitesse de transport', v: '> 12 m/s soudage ; ≥ 18 m/s réseau mixte soudage et meulage', s: 'INRS ED 668, § 8.1' },
  { type: 'torches_aspirantes', g: 'Débit de la torche', v: 'de l’ordre de 100 m³/h', s: 'INRS ED 668, § 4.1 (critères de ventilation)' },
  { type: 'torches_aspirantes', g: 'Vitesse de transport', v: '> 12 m/s', s: 'INRS ED 668, § 8.1' },
  { type: 'cabines_peinture', g: 'Cabine fermée, ventilation verticale', v: '> 0,3 m/s cabine vide ; ≥ 0,4 m/s en moyenne avec un objet en place', s: 'INRS ED 839, § 4.2.1.2' },
  { type: 'cabines_peinture', g: 'Entrée d’air du plénum', v: '≤ 5 m/s', s: 'INRS ED 839, § 4.2.1.2' },
  { type: 'cabines_peinture', g: 'Fosse de peinture', v: 'de l’ordre de 0,7 m/s ; largeur ≥ 0,80 m', s: 'INRS ED 839, § 4.2.1.2 (cas des fosses)' },
  { type: 'cabines_peinture', g: 'Cabine ouverte, ventilation horizontale', v: '≥ 0,5 m/s en moyenne, aucun point sous 0,4 m/s', s: 'INRS ED 839, § 4.3.1.3' },
  { type: 'box_peinture', g: 'Renouvellement', v: '≥ 50 volumes par heure (1 000 m³/h pour 20 m³)', s: 'INRS ED 839, ch. 4 (box de préparation)' },
  { type: 'box_peinture', g: 'Vitesse dans le plan d’ouverture', v: '> 0,5 m/s ; 0,3 m/s pour les pesées', s: 'INRS ED 839, ch. 4 (box de préparation)' },
  { type: 'gaz_echappement', g: 'Débit, capteur sur l’échappement', v: 'Q = 1,2 × V × 0,0363 × n ; VL ≥ 400 m³/h ; PL ≥ 1 000 m³/h', s: 'INRS ED 6246, § 4.2.1' },
  { type: 'gaz_echappement', g: 'Capteur non raccordé (VL)', v: 'à moins de 30 cm, ≥ 1 000 m³/h', s: 'INRS ED 6246, § 4.2.1' },
  { type: 'gaz_echappement', g: 'Ventilation générale', v: 'Q = K × D / (C − C0), K de 1 à 10', s: 'INRS ED 6246, § 4.2.2' },
  { type: 'locaux_charge', g: 'Débit de ventilation', v: 'Qréel = 4 × 0,055 × N × Igaz (Igaz = 40 % du courant de sortie si chargeur non régulé)', s: 'INRS ED 6120, § 4.2.1 (formule de la norme NF EN 62485-3)' },
  { type: 'locaux_charge', g: 'Après la charge', v: 'ventilation maintenue 2 heures ; volume libre ≥ 2,5 × Qréel', s: 'INRS ED 6120, § 4.2.1' },
  { type: 'locaux_charge', g: 'Détection d’hydrogène (facultative)', v: 'alerte à 0,4 % vol. (10 % LIE) ; mise en sécurité à 1 % vol. (25 % LIE)', s: 'INRS ED 6120, § 4.2.2' },
  { type: 'box_peinture', g: 'Laboratoire à ventilation verticale', v: '≥ 0,3 m/s en moyenne, aucun point sous 0,25 m/s', s: 'INRS ED 6406, § 3.3' },
  { type: 'box_peinture', g: 'Laboratoire à ventilation horizontale', v: 'pesée et mélange ≥ 0,3 m/s en tout point ; essai de teinte ≥ 0,5 m/s en moyenne, aucun point sous 0,4', s: 'INRS ED 6406, § 3.3' },
  { type: 'box_peinture', g: 'Armoire des pots de teinte ouverts', v: 'dépression de l’ordre de 20 à 30 Pa', s: 'INRS ED 6406, § 3.3' },
  { type: 'menuiserie', g: 'Vitesse de transport', v: '20 m/s, sans dépasser 28 m/s', s: 'INRS ED 750, § 4.2.1 (réseaux de transport)' },
  { type: 'menuiserie', g: 'Recyclage (indicatif)', v: 'moins de 1/5 de la VLEP dans le conduit', s: 'INRS ED 750, § 4.5' },
  { type: 'menuiserie_bis', g: 'Vitesse de transport', v: '20 m/s, sans dépasser 28 m/s', s: 'INRS ED 750, § 4.2.1' },
  { type: 'tts', g: 'Couvercle (ouverture ≤ 0,1 / > 0,1 m)', v: 'NGR I 1 / 1,3 m/s ; NGR II 0,7 / 0,9 ; NGR III et IV 0,5 / 0,65', s: 'INRS ED 651, tableau V' },
  { type: 'tts', g: 'Enveloppant (cabine ouverte / tunnel)', v: 'NGR I 0,5 / 0,7 m/s ; NGR II 0,4 / 0,6 ; NGR III et IV 0,3 / 0,5', s: 'INRS ED 651, tableau VI' },
  { type: 'tts', g: 'Jet d’air de compensation', v: 'enveloppe à 0,25 m/s, sans perturber captages ni postes', s: 'INRS ED 651, partie « Compensation d’air »' },
  { type: 'decapage', g: 'Débit par m² de section', v: '≥ 400 m³/h vertical ; ≥ 1 000 m³/h horizontal ; + 40 % dessablage, toxiques ou cabine > 15 m', s: 'INRS ED 768, § 4.3' },
  { type: 'decapage', g: 'Grande cabine (h ≥ 7 m ou L ≥ 15 m)', v: '> 80 vol/h ; 120 pour les opérations très polluantes', s: 'INRS ED 768, annexe I' },
  { type: 'decapage', g: 'Ouvertures du caisson de grenaillage', v: '≥ 3 m/s', s: 'INRS ED 768, § 4.7.1' },
  { type: 'decapage', g: 'Vitesse dans les conduits', v: '≥ 20 m/s', s: 'INRS ED 768, § 6.1' },
  { type: 'fluide_coupe', g: 'Dépression du capot', v: 'de l’ordre de 20 à 50 Pa', s: 'INRS ED 972, § 7.1.1' },
  { type: 'fluide_coupe', g: 'Brouillards d’huile dans l’air', v: '0,5 mg/m³ (inhalable, NIOSH) ; recyclage ≤ 0,1 mg/m³', s: 'INRS ED 972, § 4.2.1 ; § 7.5 et 7.5.1' },
  { type: 'poste_solvant', g: 'Couvercle ou enceinte', v: '≥ 0,5 m/s (ouvertures ≤ 10 cm) ; ≥ 0,65 m/s au-delà', s: 'INRS ED 6049, § 4.1' },
  { type: 'poste_solvant', g: 'Cabine ouverte ventilée', v: '0,5 m/s en moyenne, aucun point sous 0,4 m/s', s: 'INRS ED 6049, § 4.2' }
];

function baValeursTrouvees(recherche) {
  var q = baNorm(recherche).trim();
  return BA_VALEURS.filter(function (x) { var t = baType(x.type); return !q || baNorm((t ? t.label : '') + ' ' + x.g + ' ' + x.v + ' ' + x.s).indexOf(q) >= 0; });
}

function baValeursHtml() {
  var q = baNorm(state.baRecherche).trim();
  var types = typeof INSTALLATION_TYPES !== 'undefined' ? INSTALLATION_TYPES : [];
  var h = '', n = 0;
  types.forEach(function (t) {
    var lignes = BA_VALEURS.filter(function (x) { return x.type === t.id && (!q || baNorm(t.label + ' ' + x.g + ' ' + x.v + ' ' + x.s).indexOf(q) >= 0); });
    if (!lignes.length) return;
    n += lignes.length;
    h += '<div class="card ba-partie"><button type="button" class="ba-titre ba-titre-lien" onclick="baOuvrir(\'' + t.id + '\');">' + escapeHtml(t.label) + ' ›</button>' + lignes.map(function (x) {
      return '<div class="ba-regle"><div><b>' + escapeHtml(x.g) + '</b> : ' + escapeHtml(x.v) + '</div><div class="ba-source">' + baSourceHtml(x.s) + '</div></div>';
    }).join('') + '</div>';
  });
  if (!n) return '<p class="subtitle">Rien trouvé pour « ' + escapeHtml(state.baRecherche) + ' ».</p>';
  return h + '<p class="subtitle" style="margin:4px 4px 16px;">Valeurs reprises des fiches, avec la même source. Le tableau par type de cabine est dans la fiche des cabines.</p>';
}

// Édition de chaque guide (relevé le 2026-12-14) : « inrs » = date de publication de la page du guide sur inrs.fr ;
// « lue » = édition des PDF du dossier GUIDES PAR INSTALLATIONS, dans lesquels les règles ont été relues.
var BA_EDITIONS = {
  '651': { inrs: null, lue: '11/2014' }, '657': { inrs: '09/2022', lue: '07/2022' }, '668': { inrs: '07/2014', lue: '07/2014' },
  '695': { inrs: '09/2022', lue: '07/2022' }, '750': { inrs: '03/2012', lue: '03/2012' }, '768': { inrs: '10/2009', lue: '2009' },
  '795': { inrs: '03/2009', lue: '03/2009' }, '839': { inrs: '12/2010', lue: '12/2010' }, '906': { inrs: '04/2015', lue: '04/2015' },
  '928': { inrs: '10/2019', lue: '10/2019' }, '972': { inrs: '09/2006', lue: '2006' }, '6008': { inrs: '03/2023', lue: '03/2023' },
  '6049': { inrs: '12/2025', lue: '12/2025' }, '6120': { inrs: '04/2018', lue: '04/2018' }, '6246': { inrs: '02/2021', lue: '02/2021' },
  '6406': { inrs: '06/2021', lue: '2021' }
};
function baAnnee(d) { var m = /(\d{4})$/.exec(d || ''); return m ? Number(m[1]) : 0; }

// Guides cités dans la fiche d'un type (référence, règles, critères, cas tranchés)
function baGuidesCites(id) {
  var def = BASE_AERATION[id] || {}, ref = (typeof getEdReferenceForType === 'function' && getEdReferenceForType(id)) || {};
  var c = typeof def.criteres === 'function' ? def.criteres() : null;
  var txt = [ref.badge || ''].concat((def.regles || []).map(function (r) { return r.s; }), c ? [c.source] : [], baFaqDuType(id).map(function (x) { return x.source; })).join(' ');
  var vus = [];
  txt.replace(/ED (\d{3,4})/g, function (t, n) { if (vus.indexOf(n) < 0) vus.push(n); return t; });
  return vus;
}

function baEditionsHtml(id) {
  var nums = baGuidesCites(id).filter(function (n) { return BA_EDITIONS[n]; });
  if (!nums.length) return '';
  return '<div class="ba-editions">' + nums.map(function (n) {
    var e = BA_EDITIONS[n], l;
    if (!e.inrs) l = 'ED ' + n + ' : édition de ' + e.lue + ' (plus de page sur inrs.fr)';
    else if (baAnnee(e.inrs) > baAnnee(e.lue)) l = '<b>ED ' + n + ' : édition plus récente en ligne (' + e.inrs + ')</b> ; les règles ont été relues dans celle de ' + e.lue + ', à relire';
    else l = 'ED ' + n + ' : édition de ' + e.inrs;
    return '<div class="ba-source' + (e.inrs && baAnnee(e.inrs) > baAnnee(e.lue) ? ' ba-edition-ancienne' : '') + '">' + l + '</div>';
  }).join('') + '</div>';
}

// Lire le texte d'origine (accepté le 2026-12-14) : chaque guide INRS cité ouvre sa page sur inrs.fr (présentation
// et téléchargement du guide). Adresses vérifiées le 2026-12-14 ; l'ED 651 n'a plus de page sur le site : pas de lien.
var BA_INRS_SANS_PAGE = ['651'];
function baLienInrs(num) { return 'https://www.inrs.fr/media.html?refINRS=' + encodeURIComponent('ED ' + num); }
function baSourceHtml(s) {
  // Chaque « ED NNN » suivi de son renvoi (« , § 4.2.1 ») jusqu'au prochain « ; » : le guide de l'appareil s'ouvre
  // à la page du renvoi (js/guides-locaux.js) ; sinon inrs.fr. L'ED 651 n'a plus de page en ligne : lien seulement
  // si le guide est sur l'appareil.
  return String(s).split(' ; ').map(function (morceau) {
    var m = /^(.*?)ED (\d{3,4})(.*)$/.exec(morceau);
    if (!m) return escapeHtml(morceau);
    var num = m[2], renvoi = m[3], local = typeof gilPresent === 'function' && gilPresent(num);
    if (!local && BA_INRS_SANS_PAGE.indexOf(num) >= 0) return escapeHtml(morceau);
    var clic = typeof gilLien === 'function' ? ' onclick="return gilLien(event,\'' + num + '\',\'' + escapeHtml(jsSafeStr(renvoi)) + '\');"' : '';
    return escapeHtml(m[1]) + '<a class="ba-lien-inrs" href="' + (BA_INRS_SANS_PAGE.indexOf(num) >= 0 ? '#' : baLienInrs(num)) + '" target="_blank" rel="noopener"' + clic +
      ' title="' + (local ? 'Ouvre le guide de l’appareil à la page citée' : 'Ouvre le guide sur inrs.fr (réseau nécessaire)') + '">ED ' + num + (local ? ' 📖' : ' ↗') + '</a>' + escapeHtml(renvoi);
  }).join(' ; ');
}

function baVue(v) { state.baVue = v; render(); }

var BA_CDP_NOMS = { 'CDP Voiture': 'Cabine voiture', 'CDP Camion': 'Cabine camion', 'CDP Ouverte': 'Cabine ouverte', 'CDP Fermee': 'Cabine fermée', 'CDP Encombrant': 'Cabine d’encombrant', 'CDP Fosse': 'Fosse' };

// Critères de vitesse des cabines : tableau du Rapso (OM_CDP_CRITERES, js/ou-mesurer.js), regroupé par cabine
function baCriteresCabines() {
  if (typeof OM_CDP_CRITERES === 'undefined') return null;
  var groupes = {}, ordre = [];
  Object.keys(OM_CDP_CRITERES).forEach(function (k) {
    var p = k.split('/').filter(Boolean), type = p[0], ref = p[1], cas = p.slice(2).join(' · ');
    if (!groupes[type]) { groupes[type] = {}; ordre.push(type); }
    var v = OM_CDP_CRITERES[k];
    [['avec le véhicule ou l’objet', 0], ['cabine vide', 2]].forEach(function (b) {
      if (v[b[1]] === '' && v[b[1] + 1] === '') return;
      var cle = (cas ? cas + ' · ' : '') + b[0];
      (groupes[type][cle] = groupes[type][cle] || {})[ref] = [v[b[1]], v[b[1] + 1]];
    });
  });
  return {
    titre: 'Vitesses d’air à atteindre (m/s)',
    legende: 'Chaque case : vitesse moyenne / vitesse minimale en un point. — = pas de valeur dans le référentiel.',
    source: 'NF EN 16985 et guides INRS ED 839 (liquide), ED 928 (poudre), ED 906 (encombrants), tels que repris dans le tableau des critères du Rapso V29 (feuille LISTE).',
    blocs: ordre.map(function (type) {
      return { nom: BA_CDP_NOMS[type] || type, lignes: Object.keys(groupes[type]).map(function (cle) {
        return { cas: cle, norme: groupes[type][cle]['Norme 16985'], inrs: groupes[type][cle]['Guide INRS'] };
      }) };
    })
  };
}

function baValeurs(v) {
  if (!v) return '—';
  var f = function (x) { return x && x !== '/' ? x : '—'; };
  return '<b>' + f(v[0]) + '</b> / ' + f(v[1]);
}

function baType(id) { return (typeof INSTALLATION_TYPES !== 'undefined' ? INSTALLATION_TYPES : []).filter(function (t) { return t.id === id; })[0] || null; }

function baFaqDuType(id) {
  var ids = (BASE_AERATION[id] || {}).faq || [];
  return (typeof FAQ_CAS !== 'undefined' ? FAQ_CAS : []).filter(function (c) { return ids.indexOf(c.id) >= 0 && c.nature === 'texte' && c.source; });
}

function baOuvrirDepuisFiche(id) {
  state.baRetourFiche = { view: state.view, typeId: state.currentTypeId, idx: state.currentInstIndex };
  state.baType = id; state.view = 'base-aeration';
  window.scrollTo(0, 0); render();
}

function baOuvrir(id) { state.baType = id || null; window.scrollTo(0, 0); render(); }

function baRetour() {
  if (state.rechDepuis) { state.rechDepuis = false; state.baType = null; state.view = 'recherche'; window.scrollTo(0, 0); render(); return; } // js/recherche.js
  var r = state.baRetourFiche;
  if (r) {
    state.baRetourFiche = null; state.baType = null;
    state.view = r.view; state.currentTypeId = r.typeId; state.currentInstIndex = r.idx;
    window.scrollTo(0, 0); render(); return;
  }
  if (state.baType) { state.baType = null; window.scrollTo(0, 0); render(); return; }
  state.view = 'home'; window.scrollTo(0, 0); render();
}

function baRechercher(v) {
  state.baRecherche = v;
  var el = document.getElementById('ba-liste');
  if (el) el.innerHTML = state.baVue === 'valeurs' ? baValeursHtml() : baListeHtml(); else render();
}

function baNorm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

function baListeHtml() {
  var types = baTypesTrouves(state.baRecherche);
  if (!types.length) return '<p class="subtitle">Rien trouvé pour « ' + escapeHtml(state.baRecherche) + ' ».</p>';
  return baListeTypesHtml(types);
}

function baTypesTrouves(recherche) {
  var q = baNorm(recherche).trim();
  return (typeof INSTALLATION_TYPES !== 'undefined' ? INSTALLATION_TYPES : []).filter(function (t) {
    if (!q) return true;
    var ref = (typeof getEdReferenceForType === 'function' && getEdReferenceForType(t.id)) || {};
    var regles = ((BASE_AERATION[t.id] || {}).regles || []).map(function (r) { return r.t + ' ' + r.s; }).join(' ');
    return baNorm(t.label + ' ' + (ref.badge || '') + ' ' + (ref.note || '') + ' ' + regles + ' ' + baFaqDuType(t.id).map(function (c) { return c.q + ' ' + c.r + ' ' + c.mots; }).join(' ')).indexOf(q) >= 0;
  });
}

function baListeTypesHtml(types) {
  return types.map(function (t) {
    var ref = (typeof getEdReferenceForType === 'function' && getEdReferenceForType(t.id)) || null;
    return '<button type="button" class="card ba-type" onclick="baOuvrir(\'' + t.id + '\');"><span class="nav-icon">' + getIcon(t.icon) + '</span>' +
      '<span class="ba-type-nom">' + escapeHtml(t.label) + (ref ? '<span class="status-badge status-' + ref.status + ' ed-ref-pill">' + escapeHtml(ref.badge) + '</span>' : '') + '</span>' +
      '<span class="ba-chevron">›</span></button>';
  }).join('');
}

function baFicheHtml(id) {
  var t = baType(id);
  if (!t) return '';
  var ref = typeof getEdReferenceForType === 'function' ? getEdReferenceForType(id) : null;
  var def = BASE_AERATION[id] || {};
  var h = '<div class="card"><h1>' + getIcon(t.icon) + ' ' + escapeHtml(t.label) + '</h1><p class="subtitle">Base aération · lecture seule · jamais dans le rapport</p></div>';
  // 1. Références
  if (ref) h += '<div class="card ba-partie"><div class="ba-titre">Références</div><span class="status-badge status-' + ref.status + ' ed-ref-pill">' + escapeHtml(ref.badge) + '</span>' +
    '<p class="subtitle ba-texte">' + escapeHtml(ref.note) + '</p>' + baEditionsHtml(id) + '</div>';
  // 2. Ce que disent les textes (une règle = une source)
  if ((def.regles || []).length) h += '<div class="card ba-partie"><div class="ba-titre">Ce que disent les textes</div>' + def.regles.map(function (r) {
    return '<div class="ba-regle"><div>' + escapeHtml(r.t) + '</div><div class="ba-source">' + baSourceHtml(r.s) + '</div></div>';
  }).join('') + '</div>';
  // 3. Critères
  var c =typeof def.criteres === 'function' ? def.criteres() : null;
  if (c) {
    h += '<div class="card ba-partie"><div class="ba-titre">' + escapeHtml(c.titre) + '</div>' +
      (c.legende ? '<p class="ba-source" style="margin:-4px 0 8px;">' + escapeHtml(c.legende) + '</p>' : '') + '<div class="ba-entete"><span></span><span>NF EN 16985</span><span>Guide INRS</span></div>';
    c.blocs.forEach(function (b) {
      h += '<details class="ba-bloc"><summary>' + escapeHtml(b.nom) + '</summary>' + b.lignes.map(function (l) {
        return '<div class="ba-ligne"><span>' + escapeHtml(l.cas.charAt(0).toUpperCase() + l.cas.slice(1)) + '</span><span>' + baValeurs(l.norme) + '</span><span>' + baValeurs(l.inrs) + '</span></div>';
      }).join('') + '</details>';
    });
    h += '<p class="ba-source">Source : ' + escapeHtml(c.source) + '</p></div>';
  }
  // 3. Où et comment mesurer (schémas existants)
  // Ouverte depuis une fiche : les schémas de cette installation, réglés sur ses choix ; sinon tous ceux du type
  var inst = state.baRetourFiche && typeof getCurrentInstallation === 'function' ? getCurrentInstallation(id) : null;
  var fiches = typeof omFichesInstallation === 'function' ? (inst ? omFichesInstallation(id, inst) : omFichesInstallation(id, { data: {} }, true)) : [];
  if (fiches.length) h += '<div class="card ba-partie"><div class="ba-titre">Où et comment mesurer</div><div class="om-btns">' + fiches.map(function (o) {
    return '<button type="button" class="om-btn" onclick="' + (inst ? 'omOuvrir' : 'omOuvrirRecueil') + '(\'' + id + '\',\'' + o.k + '\',\'' + o.pre + '\');">' + OM_ICONE + ' ' + escapeHtml(omLibelle(o)) + '</button>';
  }).join('') + '</div><p class="ba-source">Schémas et positions des points d’après les guides INRS cités sur chaque schéma.</p></div>';
  // 4. Cas tranchés sourcés
  var cas = baFaqDuType(id);
  if (cas.length) h += '<div class="card ba-partie"><div class="ba-titre">Cas tranchés</div>' + cas.map(function (x) {
    return '<div class="ba-cas"><div class="ba-q">' + escapeHtml(x.q) + '</div><div class="ba-r">' + escapeHtml(x.r) + '</div>' +
      (x.pourquoi ? '<div class="subtitle">' + escapeHtml(x.pourquoi) + '</div>' : '') + '<p class="ba-source">Source : ' + baSourceHtml(x.source) + '</p></div>';
  }).join('') + '</div>';
  if (def.note) h += '<p class="subtitle" style="margin:4px 4px 16px;">' + escapeHtml(def.note) + '</p>';
  return h;
}

function renderBaseAeration() {
  var h = '<button class="back-btn" onclick="baRetour();">' + ICONS.arrowLeft + ' ' + (state.rechDepuis ? 'Recherche' : state.baRetourFiche ? 'Fiche' : state.baType ? 'Base aération' : 'Accueil') + '</button>';
  if (state.baType) return h + baFicheHtml(state.baType);
  h += '<div class="card"><h1>' + ICONS.clipboard + ' Base aération</h1>' +
    '<p class="subtitle">Ce que disent les textes, par type d’installation : références, critères, où mesurer, cas tranchés. Uniquement ce qui est sourcé ; lecture seule ; jamais dans le rapport.</p>' +
    '<div class="guide-onglets"><button type="button" class="guide-onglet' + (state.baVue !== 'valeurs' ? ' actif' : '') + '" onclick="baVue(\'types\');">Par type</button>' +
    '<button type="button" class="guide-onglet' + (state.baVue === 'valeurs' ? ' actif' : '') + '" onclick="baVue(\'valeurs\');">Valeurs chiffrées</button></div>' +
    (typeof gilCarteHtml === 'function' ? gilCarteHtml() : '') + // guides sans réseau (js/guides-locaux.js)
    '<input type="search" class="input guide-recherche" placeholder="Chercher (peinture, ED 839, recyclage…)" value="' + escapeHtml(state.baRecherche || '') + '" oninput="baRechercher(this.value);"></div>';
  return h + '<div id="ba-liste">' + (state.baVue === 'valeurs' ? baValeursHtml() : baListeHtml()) + '</div>';
}

console.log('✓ Base aération chargée');
