# ADR-020 — Temps passé à la piscine : journal dans `pool.json`

- **Statut :** Acceptée — 2026-11-28 (`1f5cb4a`)
- **Décision :**
  - **Journal :** `pool.log[]` = `{ id, date, label, minutes, taskId? }`, avec une durée de 1 à 1 440 minutes.
  - **Saisie :** en marquant une opération faite (durée facultative, choix rapides de 5 à 90 min) ou via
    « Noter une opération ».
  - **Totaux :** par semaine (à partir du lundi), par mois et par année, avec la période précédente et la répartition
    par opération, calculés dans `src/core/poolTime.ts`.
- **Conséquences :** **+** Aucun nouveau fichier. **−** `pool.json` grossit de quelques Ko par an (seuil ADR-003).
