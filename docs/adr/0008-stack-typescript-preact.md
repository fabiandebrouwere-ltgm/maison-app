# ADR-008 — TypeScript « effaçable », Vite, Preact et signaux

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** la version initiale tenait dans un seul fichier JS. Il fallait des types, des modules et des tests,
  sans alourdir le bundle.
- **Décision :**
  - **Langage :** TypeScript 5.9 avec `erasableSyntaxOnly` : ni `enum` ni propriétés de constructeur. Node ≥ 22.18
    exécute ainsi `scripts/*.ts` directement.
  - **Front :** Vite 8, Preact 10 et `@preact/signals`. L'état est dans `state.ts`, les écritures dans `actions.ts`.
- **Conséquences :**
  - **+** Bundle léger, pas d'étape de compilation pour le script.
  - **−** Preact 11 est sorti : la migration sera une décision volontaire (ADR-014).
- **Écartées :** React (plus lourd, rien de plus ici), Svelte (deuxième langage de template), JS sans types.
