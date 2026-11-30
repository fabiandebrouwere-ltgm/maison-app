# Consignes pour travailler sur ce repo

- Langue : interface, messages de commit, commentaires et tests en **français**.
- Avant tout push : `npm run check` doit passer (types, Vitest, build, Playwright). Avec un Chrome local : `CHROME_PATH=/usr/bin/google-chrome`.
- **Règles métier uniquement dans `src/core/`** : fonctions pures, testées dans `tests/unit/`. Les composants et `scripts/remind.ts` les appellent, ils ne les recodent pas.
- Toute donnée lue du repo privé passe par `src/core/validate.ts`. Un nouveau champ dans un fichier JSON = mise à jour du type (`types.ts`), du validateur et de ses tests.
- Dates : chaînes `YYYY-MM-DD`, calculs via `src/core/dates.ts` (UTC, jamais d'objet Date local pour les échéances). Fuseau : Europe/Brussels.
- Interface : Preact + signaux (`src/app/state.ts`), écritures via `src/app/actions.ts` (optimiste, puis enregistrement, puis toast avec Annuler).
- Pas de HTML injecté (`innerHTML`, `dangerouslySetInnerHTML`) ni de style ou script inline dans le HTML : la politique de sécurité de la page les bloquerait.
- TypeScript « effaçable » (pas d'`enum`, pas de propriétés de constructeur) : `scripts/*.ts` tournent directement avec Node ≥ 22.18.
- Service worker : `src/sw/sw-template.js`, version et fichiers injectés par `vite.config.ts` ; ne rien versionner à la main.
- Le repo privé `maison-app-private` exécute `scripts/remind.ts` de la branche `main` : un changement de ce script ou du format des données doit rester compatible avec les fichiers existants.
- Actions GitHub : épinglées par SHA de commit avec la version en commentaire.
- **Décisions d'architecture : `docs/adr/`**. Les lire avant un changement structurant et les respecter. Une nouvelle décision ou un changement de décision = un nouveau fichier `docs/adr/00XX-titre.md` (statut, contexte, décision, conséquences, alternatives écartées) et une ligne dans `docs/adr/README.md` ; l'ancienne passe en « Remplacée par ADR-0XX », sans être effacée. Ce repo est public : aucune donnée personnelle dans les ADR.
