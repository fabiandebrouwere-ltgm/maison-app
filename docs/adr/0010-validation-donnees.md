# ADR-010 — Validation de toute donnée lue

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** les fichiers JSON peuvent être modifiés à la main ou par Claude.
- **Décision :**
  - **Validation :** chaque fichier passe par un `parse*Doc` de `src/core/validate.ts`. En cas d'erreur, une
    `DataError` donne un message clair, affiché dans l'app et dans le journal du workflow.
  - **Champ ajouté :** il faut mettre à jour le type (`types.ts`), le validateur et ses tests.
- **Conséquences :** **+** Un fichier corrompu ne fait jamais planter en silence. **−** Un peu de code par champ.
