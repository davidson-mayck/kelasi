# KELASI, portail public (version bêta)

Portail public de la plateforme nationale KELASI (kelasi.gouv.cg) : carte et annuaire des établissements scolaires du Congo, avec pour chaque établissement son statut, ses effectifs, ses cycles et séries, et ses résultats aux examens d'État.

Cette bêta couvre le front-office décrit dans le DSFD KELASI V3 (§2 et §3). Le back-office (§4), les tableaux de bord ministériels (§5) et la double authentification ne font pas partie de cette version. Les écarts avec le DSFD sont listés dans `DECISIONS.md`.

## Contenu

\- Accueil : indicateurs clés avec leur couverture, carte, accès par département;
\- Établissements : 15 départements, puis vue liste ou vue carte, tri par nom, filtres par statut, type d'enseignement, série et arrondissement, recherche insensible aux accents;
\- fiche établissement à 5 onglets (Aperçu, Performances, Tarifs et frais, Cycles et séries, Agrément), appel téléphonique direct et bouton Itinéraire vers Google Maps;
\- Formations et Actualités : pages en place, en attente de données.

## Lancer le projet

Il faut Node.js 20 ou plus récent.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # tests des indicateurs
npm run build    # version de production
```

## Mettre à jour les données

Les données publiées sont dans `src/data/etablissements.json`. Ce fichier est généré, il ne se modifie pas à la main.

1. Exporter l'onglet `Données_Établissements` de la feuille *Base_Donnees_Etablissements_Corrigee* au format JSON de l'API Google Sheets dans `data/raw_sheet.json`.
2. Corriger ou compléter les positions dans `data/positions.csv` : `lat` et `lng` en degrés décimaux, `approximative` à `oui` si la position ne vient pas d'un relevé GPS, `precision` (`rue` ou `quartier`), `arrondissement` (1 à 9) et `source`. Pour une position relevée sur place, vider `approximative` et indiquer la source (par exemple « Relevé GPS DEPETP, 15/12/2026 »).
3. Lancer `npm run data` (Python 3 requis), vérifier le résumé affiché, puis committer `src/data/etablissements.json`.

Un établissement sans coordonnées reste visible dans la liste et sur sa fiche, mais n'apparaît pas sur la carte.

## Déployer sur Vercel

1. Sur vercel.com, choisir *Add New… > Project* puis importer ce dépôt GitHub.
2. Garder les réglages détectés (Framework : Next.js). Aucune variable d'environnement n'est nécessaire.
3. Chaque push sur la branche principale redéploie le site ; chaque autre branche reçoit une adresse de prévisualisation.

Pour le nom de domaine kelasi.gouv.cg : *Project > Settings > Domains*, puis créer chez le gestionnaire du domaine l'enregistrement DNS indiqué par Vercel.

## Organisation du code

| Chemin | Rôle |
| --- | --- |
| `src/app/` | pages (Accueil, Établissements, fiche, Formations, Actualités) |
| `src/components/` | carte Leaflet, explorateur liste/carte, fiche à onglets, histogramme des examens |
| `src/lib/stats.ts` | indicateurs, recherche, distances (fonctions pures testées) |
| `src/lib/config.ts` | départements, codes couleur, ministères et liens « Découvrir » |
| `scripts/build_data.py` | conversion de la feuille Google Sheets en données du portail |
