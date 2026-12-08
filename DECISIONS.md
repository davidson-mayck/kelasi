# Décisions et écarts par rapport au DSFD KELASI V3

Référence : DSFD-KELASI-CONGO-2026-V3.0 du 13/10/2026. Version du portail : bêta du 8 décembre 2026.

## Choix du maître d'ouvrage (8 décembre 2026)

| Sujet | Décision | Écart DSFD |
| --- | --- | --- |
| Hébergement | Vercel, y compris en production | NFR-06 demande un hébergement souverain au Congo. Écart à faire valider par écrit par les ministères |
| Périmètre de la bêta | Portail public uniquement, données chargées par import | §4 (back-office à 4 extensions), §5 (tableaux de bord) et NFR-02 (2FA) reportés |
| 2FA | OTP par e-mail d'abord, SMS ensuite | Sans objet tant que le back-office n'existe pas |

## Données

| Sujet | Situation | Traitement |
| --- | --- | --- |
| Source | Feuille *Base_Donnees_Etablissements_Corrigee*, 64 établissements de Brazzaville (8 publics, 56 privés) | Conversion par `scripts/build_data.py` |
| Coordonnées GPS | Absentes de la feuille ; l'alpha, qui les contenait, renvoie une erreur serveur depuis le 8 décembre | Géocodage des adresses par OpenStreetMap (Nominatim) le 08/12/2026, avec l'accord du MPTEN pour publier des positions approximatives : 44 établissements placés (18 sur leur rue, 26 au centre de leur quartier ou arrondissement), tous marqués « position approximative ». 20 adresses introuvables restent hors carte. Les établissements placés au même point sont écartés d'environ 70 m pour rester cliquables. Corrections dans `data/positions.csv` |
| Google Maps | Non utilisé pour les positions | Les conditions de Google Maps Platform interdisent de stocker durablement ses coordonnées dans une autre base. OpenStreetMap (licence ODbL) autorise la réutilisation avec attribution, déjà affichée sur la carte |
| Arrondissement | Pas de colonne dédiée | Lu dans l'adresse quand elle le nomme (11 établissements), sinon repris du géocodage (31 de plus, signalés « déduit de la position » sur la fiche) |
| Examens | 5 sessions (2021-2022 à 2025-2026) : BAC technique (lycée) et BET (collège) | Le DSFD demande 10 ans et plus d'examens : affichage de ce qui existe |
| Doublons possibles | Deux « Complexe scolaire Camara Laye » (78-81 rue Lénine et 84 rue Itoumbi) | Conservés comme deux sites distincts, à confirmer par la DEPETP |
| Photos, e-mail, horaires, capacité, tarifs, arrêtés d'agrément | Absents de la source | Mention « Non communiqué » ou message d'attente dans l'onglet concerné |

## Interprétations du DSFD

| Point | Interprétation retenue |
| --- | --- |
| Code couleur (§3.2) | Celui du DSFD : vert Public, bleu Privé agréé, orange Agrément en cours, rouge Privé non agréé. Le rapport de terrain du 12/10 proposait un autre code (bleu Public, vert Privé agréé, jaune En instance) ; le DSFD, plus récent et contractuel, prévaut |
| Statuts de la source | Définitif et Provisoire = Privé agréé (détail affiché sur la fiche) ; Candidat = Agrément en cours ; Non renseigné = gris « Statut non renseigné », ajouté au code couleur |
| CA-01 (« marqueur bleu » pour un lycée technique F3) | Contradictoire avec §3.2, où la couleur code le statut. Le marqueur suit §3.2 ; la forme (cercle) code le type technique |
| Fiche « modal » (§3.3) | Page dédiée avec une adresse propre, pour pouvoir partager le lien d'une école. Les 5 onglets sont conservés |
| Liens « Découvrir » (§2.1) | Les URL ont été retirées du DSFD. Le bouton n'apparaît que lorsqu'une URL est renseignée dans `src/lib/config.ts` |
| Itinéraire (§3.3) | Ouvre Google Maps avec l'établissement pour destination. La distance affichée sur KELASI est à vol d'oiseau ; la distance routière est calculée par Google Maps |
| Indicateurs de l'accueil | Chaque taux ne porte que sur les établissements qui renseignent ses deux termes, et la couverture est affichée. Le taux d'admission est masqué sous 5 établissements |
| Moyenne départementale (onglet Performances) | Σ admis ÷ Σ inscrits des établissements publiés du même département, en attendant la moyenne officielle |

## Reporté en V1 complète

Back-office (chefs d'établissement, enquêteurs, inspecteurs, consensus citoyen à 90 %), 2FA, PWA hors ligne, tableaux de bord et exports (PDF, Excel, GeoJSON, Shapefile), cartes de chaleur, découpage vectoriel des 15 départements, QR code d'agrément.
