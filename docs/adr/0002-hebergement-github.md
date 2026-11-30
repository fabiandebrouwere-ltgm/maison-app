# ADR-002 — Hébergement sur GitHub uniquement, sans serveur

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** Vercel a été envisagé. Il n'y a ni rendu serveur ni API à héberger.
- **Décision :**
  - **Front :** GitHub Pages, source « GitHub Actions ».
  - **Tâches planifiées :** GitHub Actions.
  - **Données :** API GitHub.
- **Conséquences :**
  - **+** Gratuit et un seul fournisseur. Les secrets sont dans GitHub.
  - **−** Les crons GitHub sont imprécis : retards de plusieurs minutes, parfois sautés en cas de forte charge.
    Ils tournent en UTC (voir ADR-006).
- **Écartées :** Vercel ou Netlify (une plateforme de plus, sans besoin), un VPS (à maintenir).
