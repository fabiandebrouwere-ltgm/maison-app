# ADR-007 — Règles métier pures dans `src/core/`, partagées par l'app et le script

- **Statut :** Acceptée — 2026-11-28 (refonte `bbaa73e`)
- **Contexte :** la première version dupliquait le calcul des échéances entre l'app et le script de rappels.
- **Décision :**
  - **Où vivent les règles :** dans `src/core/` (dates, tâches, rappels, repas, piscine, temps, météo, validation),
    sans DOM ni réseau, testées dans `tests/unit/`.
  - **Qui les appelle :** les composants et `scripts/remind.ts` les appellent sans jamais les recoder.
- **Conséquences :**
  - **+** Ce que montre l'app et ce que notifie le script ne peuvent pas diverger. Les tests sont rapides.
  - **−** Tout ce que `src/core/` importe doit tourner sous Node sans build : imports en `.ts` et TypeScript effaçable.
