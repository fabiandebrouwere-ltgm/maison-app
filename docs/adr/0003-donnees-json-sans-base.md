# ADR-003 — Données en fichiers JSON dans un repo privé, sans base de données

- **Statut :** Acceptée — 2026-11-28 (reconfirmée : « ça tiendra sans db ? » → oui)
- **Contexte :**
  - Un seul utilisateur qui écrit et quelques écritures par jour.
  - Volume : quelques centaines de repas par an, quelques dizaines de relevés et d'opérations piscine.
- **Décision :**
  - **Stockage :** un fichier JSON par domaine dans `maison-app-private/data/`, lu et écrit via l'API Contents de GitHub.
  - **Concurrence :** chaque écriture envoie le `sha` du fichier. En cas de conflit (409/422), l'app relit, réapplique
    la modification et réessaie jusqu'à 3 fois.
- **Conséquences :**
  - **+** Historique et retour arrière gratuits (chaque écriture est un commit). Les données restent lisibles et
    modifiables à la main.
  - **−** Pas de requêtes : tout est calculé côté client. Écritures sérialisées.
  - **Seuils à surveiller** (aucun n'est proche) :
    - fichier au-delà de 1 Mo : l'API Contents renvoie alors le contenu autrement ;
    - débit : 5 000 requêtes par heure et par jeton.
- **Quand revoir :** plusieurs personnes écrivant souvent en même temps, ou un fichier au-delà de 500 Ko.
  Piste dans ce cas : un fichier par année pour `meals.json` et `pool.json` (log), avant toute base.
- **Écartées :** Supabase ou Firebase (compte, clés, règles d'accès à sécuriser), Google Sheets.
