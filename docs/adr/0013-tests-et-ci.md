# ADR-013 — Tests unitaires et de bout en bout ; la CI conditionne la mise en ligne

- **Statut :** Acceptée — 2026-11-28
- **Décision :**
  - **Tests unitaires :** Vitest sur `src/core/` et `scripts/remind.ts`.
  - **Tests de bout en bout :**
    - Playwright sur la version construite ;
    - GitHub simulé (`FakeGitHub` dans `tests/e2e/fixtures.ts`) ;
    - date fixée au 2026-11-28 avec `page.clock`.
  - **CI :** `npm run check` lance types, unitaires, build et bout en bout. La CI exécute la même chose avec
    `npm audit`, sur chaque push ; Pages n'est publié que si tout passe sur `main`.
- **Conséquences :** **+** Rien de cassé n'arrive sur l'iPhone. **−** Une CI d'environ 3 min.
  En local : `CHROME_PATH=/usr/bin/google-chrome`.
