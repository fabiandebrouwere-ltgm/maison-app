# ADR-014 — Actions épinglées par SHA, mises à jour majeures manuelles

- **Statut :** Acceptée — 2026-11-28 (`931f835`, après une montée Preact 11 proposée par Dependabot qui a cassé la CI)
- **Décision :**
  - **Actions GitHub :** épinglées par SHA de commit, version en commentaire.
  - **Dependabot :** mensuel, versions majeures ignorées.
  - **Versions majeures :** migrées volontairement dans une branche, avec la CI.
- **Conséquences :** **+** Chaîne d'approvisionnement maîtrisée. **−** Il faut parfois traiter les majeures à la main.
