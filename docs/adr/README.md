# Décisions d'architecture (ADR)

Registre des décisions d'architecture de la PWA « Maison » (dépôts `maison-app` et `maison-app-private`).
Format : contexte, décision, conséquences, alternatives écartées. Un fichier par décision, numéroté.
Une décision n'est jamais effacée : on la passe en *Remplacée par ADR-0XX* et on ajoute la nouvelle
(numéro suivant, même structure : statut, contexte, décision, conséquences, alternatives écartées).

| N° | Décision | Statut |
|---|---|---|
| [001](0001-pwa.md) | PWA plutôt qu'app native ou React Native | Acceptée |
| [002](0002-hebergement-github.md) | Hébergement sur GitHub uniquement, sans serveur | Acceptée |
| [003](0003-donnees-json-sans-base.md) | Données en fichiers JSON dans un repo privé, sans base de données | Acceptée |
| [004](0004-deux-depots.md) | Deux dépôts : code public, données et secrets privés | Acceptée |
| [005](0005-jeton-github.md) | Jeton GitHub fine-grained stocké sur l'appareil | Acceptée |
| [006](0006-notifications-web-push.md) | Notifications Web Push envoyées par un cron GitHub Actions | Acceptée |
| [007](0007-regles-metier-core.md) | Règles métier pures dans `src/core/`, partagées par l'app et le script | Acceptée |
| [008](0008-stack-typescript-preact.md) | TypeScript « effaçable », Vite, Preact et signaux | Acceptée |
| [009](0009-dates-iso-utc.md) | Dates en chaînes `YYYY-MM-DD`, calculs en UTC, fuseau Europe/Brussels | Acceptée |
| [010](0010-validation-donnees.md) | Validation de toute donnée lue | Acceptée |
| [011](0011-ecritures-optimistes.md) | Écritures optimistes avec « Annuler » | Acceptée |
| [012](0012-service-worker.md) | Service worker réseau d'abord, version injectée au build | Acceptée |
| [013](0013-tests-et-ci.md) | Tests unitaires et de bout en bout ; la CI conditionne la mise en ligne | Acceptée |
| [014](0014-actions-epinglees-dependabot.md) | Actions épinglées par SHA, mises à jour majeures manuelles | Acceptée |
| [015](0015-meteo-open-meteo.md) | Météo Open-Meteo récupérée par le workflow, pas par l'app | Acceptée |
| [016](0016-modele-temperature-eau.md) | Température de l'eau estimée par un modèle recalé aux relevés | Acceptée |
| [017](0017-urgence-progressive-piscine.md) | Urgence progressive à quatre niveaux pour la piscine | Acceptée |
| [018](0018-taches-piscine-onglet-piscine.md) | Les tâches de catégorie « Piscine » vivent dans l'onglet Piscine | Acceptée |
| [019](0019-repas-saisie-statistiques.md) | Repas : saisie par Fabian seul, N.A. exclus des statistiques | Acceptée |
| [020](0020-temps-piscine.md) | Temps passé à la piscine : journal dans `pool.json` | Acceptée |
