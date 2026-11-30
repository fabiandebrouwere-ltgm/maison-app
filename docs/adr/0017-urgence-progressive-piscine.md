# ADR-017 — Urgence progressive à quatre niveaux pour la piscine

- **Statut :** Acceptée — 2026-11-28 (demande explicite de Fabian)
- **Décision :**
  - **Niveaux :** `ok` → `possible` → `soon` (« à faire d'ici X jours ») → `urgent` (« au plus vite »), calculés par
    `thresholdLevel` sur la série eau ou air, réelle et prévue.
  - **Notifications :** envoyées à `soon` et à `urgent`, puis seulement si le niveau s'aggrave ou si l'action change
    de nom.
  - **Clé de suivi :** `pool|id`.
- **Conséquences :** **+** Pas de harcèlement. **−** Aucun nouveau rappel tant que le niveau ne change pas.
