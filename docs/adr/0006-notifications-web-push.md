# ADR-006 — Notifications Web Push envoyées par un cron GitHub Actions

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** il faut être notifié même app fermée, sans serveur.
- **Décision :**
  - **Envoi :** Web Push VAPID avec la bibliothèque `web-push`, depuis `remind.yml` dans le dépôt privé.
  - **Crons :**
    - `0 7 * * *` : rappels du matin ;
    - `0 17,18 * * 1` : lundi 19 h ;
    - `0 16,17 * * 2` : mardi 18 h.
  - **Heure d'été et d'hiver :** les heures sont doublées et une fenêtre de 3 h (`WEEKLY_WINDOW_HOURS`) couvre le
    changement d'heure. `notify-state.json` empêche les doublons.
  - **Abonnements et clés :** les abonnements sont dans `subscriptions.json`. La clé publique est dans
    `vapid-public.json` ; la clé privée n'existe que dans les Secrets.
  - **Test :** une notification de test sans aucun abonné fait échouer le workflow (code 1) au lieu de réussir en
    silence.
- **Conséquences :**
  - **+** Aucun serveur. Les règles d'envoi sont testées dans la CI publique.
  - **−** L'heure d'arrivée est approximative.
  - **−** Un abonnement expiré (410) est retiré automatiquement ; il faut réactiver les notifications dans l'app.
- **Leçon :** le premier « ça ne marche pas » venait d'une liste d'abonnements vide, d'où l'échec explicite.
