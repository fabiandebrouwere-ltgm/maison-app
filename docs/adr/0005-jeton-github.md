# ADR-005 — Jeton GitHub fine-grained stocké sur l'appareil

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** l'app doit lire et écrire dans le dépôt privé, sans serveur pour porter un secret.
- **Décision :**
  - **Jeton :** fine-grained, limité à `maison-app-private`, avec *Contents* et *Actions* en lecture/écriture.
    *Actions* sert au bouton de notification de test et à l'actualisation de la météo.
  - **Stockage et durée :** collé une fois dans l'app et stocké dans `localStorage` (préfixe `maison.`). Expiration à
    12 mois ; la tâche « Renouveler le jeton GitHub » le rappelle.
  - **Protection :** la politique de sécurité du contenu (CSP) ne laisse sortir le réseau que vers `api.github.com`,
    et `script-src 'self'` bloque les scripts injectés.
  - **Règle de travail :** le jeton n'est jamais donné à Claude ni collé dans une conversation.
- **Conséquences :**
  - **+** Si le jeton fuit, les dégâts restent limités : un seul dépôt, sans droit sur les workflows.
  - **−** Chaque appareil doit recevoir le jeton à la main.
  - **−** `localStorage` peut être vidé par iOS si l'app reste longtemps inutilisée.
- **Écartées :** OAuth GitHub App (demande un serveur pour échanger le code), jeton classique (portée trop large).
