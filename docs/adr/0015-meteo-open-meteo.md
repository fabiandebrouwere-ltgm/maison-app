# ADR-015 — Météo Open-Meteo récupérée par le workflow, pas par l'app

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** la piscine a besoin de températures, d'ensoleillement et de rafales. La CSP de l'app n'autorise que
  `api.github.com`.
- **Décision :**
  - **Récupération :** `remind.ts` interroge Open-Meteo (sans clé) à chaque passage quand `pool.json` existe, puis
    écrit `weather.json`.
  - **Contenu :** 30 jours passés et 8 de prévision, 60 jours conservés au total.
  - **Coordonnées :** arrondies à 0,01° (environ 1 km).
  - **Depuis l'app :** le bouton « Actualiser » déclenche le workflow.
- **Conséquences :**
  - **+** La CSP reste stricte et l'app ne parle qu'à GitHub.
  - **−** La météo a jusqu'à 24 h de retard sans actualisation manuelle.
  - **−** Open-Meteo n'est pas joignable depuis l'espace de travail de Claude, seulement depuis GitHub Actions.
- **Écartées :** appel direct depuis l'app (il faudrait élargir la CSP).
