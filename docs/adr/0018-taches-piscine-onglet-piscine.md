# ADR-018 — Les tâches de catégorie « Piscine » vivent dans l'onglet Piscine

- **Statut :** Acceptée — 2026-11-28 (`3390506`, remarque de Fabian sur la lampe UV)
- **Décision :**
  - **Affichage :** `isPoolTask` (catégorie `piscine`, sans tenir compte de la casse) exclut ces tâches de l'onglet
    Maison et les fusionne dans le programme d'entretien de l'onglet Piscine.
  - **Notification :** elle ouvre `#piscine`.
- **Conséquences :** une nouvelle tâche à intervalle pour la piscine s'ajoute dans `tasks.json` avec
  `"category": "Piscine"`.
