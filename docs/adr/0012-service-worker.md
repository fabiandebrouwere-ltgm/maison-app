# ADR-012 — Service worker réseau d'abord, version injectée au build

- **Statut :** Acceptée — 2026-11-28 (`d568a02`, après « ça marche dans Safari, pas sur l'app »)
- **Contexte :** l'app installée gardait une ancienne version en cache.
- **Décision :**
  - **Génération :** `src/sw/sw-template.js` est complété au build par `vite.config.ts` avec
    `VERSION` = date-commit et la liste des fichiers. Rien n'est versionné à la main.
  - **Stratégie de cache :**
    - `cache: 'reload'` à l'installation ;
    - fichiers non hachés en réseau d'abord avec `no-cache` ;
    - fichiers hachés en cache d'abord.
  - **Mise à jour :**
    - `updateViaCache: 'none'` ;
    - `reg.update()` au retour au premier plan ;
    - rechargement sur `controllerchange`.
- **Conséquences :** **+** L'iPhone récupère la nouvelle version à la réouverture. **−** Un premier lancement hors
  ligne n'a que les fichiers mis en cache.
