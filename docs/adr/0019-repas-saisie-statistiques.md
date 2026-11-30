# ADR-019 — Repas : saisie par Fabian seul, N.A. exclus des statistiques

- **Statut :** Acceptée — 2026-11-28
- **Décision :**
  - **Saisie :** trois repas par jour, chacun avec `by` = `me` | `other` | `na` et un drapeau `foodbag`.
    Personne d'autre ne saisit.
  - **Statistiques :** part des repas Foodbag cuisinés par moi et part de tous les repas cuisinés par moi, N.A. exclus,
    sur 7 jours, 30 jours ou tout.
  - **Commande Foodbag :** tâche hebdomadaire due le mardi soir, rappelée le lundi 19 h et le mardi 18 h.
- **Conséquences :** un seul utilisateur qui écrit, ce qui rend ADR-003 suffisant.
