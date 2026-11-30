# ADR-004 — Deux dépôts : code public, données et secrets privés

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** GitHub Pages gratuit exige un dépôt public. Les données sont personnelles.
- **Décision :**
  - **`maison-app` (public) :** code, tests et CI. Aucune donnée ni aucun secret.
  - **`maison-app-private` (privé) :** `data/*.json`, les secrets VAPID et le workflow de rappels. Ce workflow récupère
    `maison-app@main` et exécute `scripts/remind.ts --data data`.
- **Conséquences :**
  - **+** Une seule copie du code métier, testée par la CI publique.
  - **−** Tout changement de `scripts/remind.ts` ou du format des données doit rester compatible avec les fichiers
    existants : le dépôt privé exécute `main` dès le passage suivant.
  - **−** Seul le propriétaire doit pouvoir pousser sur `main` du dépôt public, car ce code s'exécute avec accès aux
    secrets du dépôt privé.
- **Écartées :** un seul dépôt privé avec Pages (payant), données chiffrées dans le dépôt public (complexe, pour rien).
