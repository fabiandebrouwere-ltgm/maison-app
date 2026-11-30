# ADR-009 — Dates en chaînes `YYYY-MM-DD`, calculs en UTC, fuseau Europe/Brussels

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** les échéances calculées avec des objets `Date` locaux décalent d'un jour au changement d'heure.
- **Décision :**
  - **Format :** toutes les dates métier sont des chaînes ISO.
  - **Calculs :** passent par `src/core/dates.ts` (`toUtc`, `addMonths`, `daysBetween`, etc.).
  - **« Aujourd'hui » :** `todayIn('Europe/Brussels')`, aussi bien dans l'app que dans le script (GitHub tourne en UTC).
- **Conséquences :** **+** Résultats identiques sur l'iPhone, dans la CI et dans le workflow. **−** Ne jamais utiliser
  `new Date()` local pour une échéance.
