# Maison

PWA personnelle installée sur iPhone, trois onglets :

- **Maison** : rappels d'entretien (prochaine échéance, liste, « Marquer comme fait » avec annulation).
- **Repas** : commande Foodbag de la semaine ; pour chaque repas (petit-déj, midi, soir), qui l'a préparé (moi, quelqu'un d'autre, N.A.) et s'il s'agit d'un Foodbag.
- **Statistiques** : part des repas Foodbag préparés par moi, part des repas préparés par moi (N.A. exclus), répartition par repas.

Notifications push : 14 jours avant chaque échéance, le jour même, puis tous les 3 jours en cas de retard ; Foodbag le lundi vers 19 h et le mardi vers 18 h.

**App :** https://fabiandebrouwere-ltgm.github.io/maison-app/

## Architecture

```
iPhone (PWA, ce repo)  ──jeton GitHub──▶  api.github.com  ──▶  repo privé maison-app-private/data/*.json
                                                                       ▲
GitHub Actions du repo privé (chaque jour + lundi/mardi soir) ─────────┘
   └─ récupère ce repo et lance scripts/remind.ts ──Web Push──▶ iPhone
```

- **Aucun serveur.** Les données sont des fichiers JSON dans le repo privé ; chaque modification est un commit (historique et retour arrière gratuits).
- **Ce repo est public et ne contient aucune donnée ni secret.** Les clés de notification sont dans les Secrets du repo privé.
- **Une seule source pour les règles métier** : `src/core/` est utilisé à la fois par l'app et par le script de rappels.

| Dossier | Contenu |
|---|---|
| `src/core/` | Règles métier pures, sans navigateur ni réseau : dates, tâches, rappels, repas, validation des fichiers |
| `src/app/` | Interface Preact : `state.ts` (signaux), `actions.ts` (lectures/écritures), `services/` (GitHub, notifications, stockage), `components/` |
| `src/sw/` | Modèle du service worker (version et liste des fichiers injectées au build) |
| `scripts/` | `remind.ts` (rappels, lancé par le repo privé), `gen-keys.ts` (clés VAPID, une fois) |
| `tests/unit/` | Vitest : cœur métier et script de rappels |
| `tests/e2e/` | Playwright : parcours complets sur la version construite, GitHub simulé, date fixée au 28/11/2026 |

## Sécurité

- **Jeton** : fine-grained, limité au repo privé (*Contents* lecture/écriture, *Actions* lecture/écriture pour le bouton de test). Il ne peut pas modifier les workflows. Stocké sur l'appareil, envoyé uniquement à `api.github.com`.
- **Politique de sécurité du contenu** (ajoutée au build) : seuls les scripts de l'app s'exécutent et le réseau ne sort que vers `api.github.com`. Même en cas d'injection, le jeton ne peut pas partir ailleurs.
- **Données validées** à la lecture (`src/core/validate.ts`) : un fichier corrompu affiche une erreur claire au lieu de planter.
- **Actions GitHub épinglées** par empreinte de commit ; Dependabot propose les mises à jour chaque mois, la CI les teste.
- Le repo privé exécute le code de ce repo (`main`) : seul le propriétaire peut y pousser.

## Développer

```sh
npm ci
npm run dev          # serveur local
npm run check        # types + tests unitaires + build + tests de bout en bout (comme la CI)
```

Tests de bout en bout avec un Chrome déjà installé : `CHROME_PATH=/chemin/vers/chrome npm run e2e`.

Chaque push sur `main` passe la CI ; si tout est vert, la nouvelle version est publiée sur GitHub Pages et l'iPhone la récupère à la réouverture de l'app.

## Ajouter une tâche

Dans `maison-app-private/data/tasks.json` :

```json
{ "id": "filtres-vmc", "name": "Filtres VMC", "category": "Maison", "intervalMonths": 6, "lastDone": "2026-11-01", "due": "2027-05-01" }
```

Tâche hebdomadaire : `"recurrence": "weekly"`, `"dueWeekday"` (0 = dimanche), `"remindAt": [{ "weekday": 1, "hour": 19 }]`.
Les catégories avec icône : Eau de pluie, Piscine, Sport, App, Repas (les autres ont une coche grise) — voir `src/app/components/primitives.tsx`.
