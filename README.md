# Maison

PWA personnelle installée sur iPhone, trois onglets :

- **Maison** : rappels d'entretien (prochaine échéance, liste, « Marquer comme fait » avec annulation).
- **Repas** : commande Foodbag de la semaine ; pour chaque repas (petit-déj, midi, soir), qui l'a préparé (moi, quelqu'un d'autre, N.A.) et s'il s'agit d'un Foodbag.
- **Piscine** : temps passé à l'entretien (par semaine, mois, année), température de l'eau (estimée d'après la météo, recalée par les relevés au thermomètre), programme d'entretien avec urgence progressive (possible, à faire d'ici X jours, au plus vite), pompe et lampe UV, alertes gel, canicule et vent, prévisions 7 jours.
- **Statistiques** : part des repas Foodbag préparés par moi, part des repas préparés par moi (N.A. exclus), répartition par repas.

Notifications push : 14 jours avant chaque échéance, le jour même, puis tous les 3 jours en cas de retard ; Foodbag le lundi vers 19 h et le mardi vers 18 h. GitHub retarde souvent les passages : un rappel manqué part au passage suivant, entre 8 h et 22 h, jamais la nuit.
Toucher une notification ouvre directement la tâche concernée (feuille « Marquer comme fait »), via un lien
`#onglet/tache/<id>` ou `#piscine/entretien/<id>` (`src/core/links.ts`). L'icône de l'app affiche une pastille avec le
nombre de choses en retard ou à faire aujourd'hui (`src/core/badge.ts`), mise à jour à chaque notification et à l'ouverture.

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
| `scripts/` | `remind.ts` (rappels, lancé par le repo privé), `gen-keys.ts` (clés VAPID, une fois), `gen-splash.ts` (écrans de lancement iOS) |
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

Chaque push sur `main` passe la CI ; si tout est vert, la nouvelle version est publiée sur GitHub Pages et l'iPhone la récupère à la réouverture de l'app. Si une mise à jour arrive pendant l'utilisation, l'app ne recharge pas sous les doigts : elle propose « Recharger » et l'applique au prochain retour au premier plan.

Écrans de lancement iOS (`public/splash/`, une image par iPhone et par thème) : à régénérer seulement si l'icône, le fond ou la liste des iPhone (`scripts/splash-devices.ts`) change, avec `npm run gen-splash`.

## Piscine (`data/pool.json`)

```json
{
  "version": 1,
  "location": { "lat": 50.44, "lon": 3.97 },
  "settings": { "uvOnFromC": 12, "pumpContinuousFromC": 12 },
  "equipment": { "pump": "4h", "uv": "off" },
  "readings": [{ "date": "2026-11-28", "waterC": 6.5 }],
  "done": {}
}
```

- **Température de l'eau** (`src/core/pool.ts`) : chaque jour l'eau rattrape une part `model.k` de l'écart avec l'équilibre (air moyen + `model.solarGain` × ensoleillement + correction apprise des relevés). Un relevé remplace l'estimation du jour.
- **Seuils** (`settings`, valeurs par défaut dans `DEFAULT_SETTINGS`) : gel 0 °C, pompe en continu et UV à partir de 12 °C, saison 12 °C, algues 20/24 °C, brossage 18 °C, canicule 30 °C, vent 60 km/h.
- **Urgence** : *possible* (seuil à moins de 1–2 °C ou prévu dans la semaine), *à faire d'ici X jours* (prévu dans les 3 jours ou franchi aujourd'hui), *au plus vite* (franchi nettement ou depuis 2 jours).
- **Météo** : `data/weather.json`, écrit par le workflow à chaque passage (Open-Meteo, coordonnées arrondies à ~1 km).
- **Notifications** : une à « à faire bientôt », une à « au plus vite », jamais de répétition au même niveau.
- **Temps passé** (`log`) : `{ "id", "date", "label", "minutes", "taskId"? }`, noté en marquant une opération comme faite (durée facultative) ou via « Noter une opération ». Totaux par semaine (du lundi), mois et année dans *Statistiques → Piscine* (`src/core/poolTime.ts`).

## Ajouter une tâche

Dans `maison-app-private/data/tasks.json` :

```json
{ "id": "filtres-vmc", "name": "Filtres VMC", "category": "Maison", "intervalMonths": 6, "lastDone": "2026-11-01", "due": "2027-05-01" }
```

Tâche hebdomadaire : `"recurrence": "weekly"`, `"dueWeekday"` (0 = dimanche), `"remindAt": [{ "weekday": 1, "hour": 19 }]`.
Les catégories avec icône : Eau de pluie, Piscine, Sport, App, Repas (les autres ont une coche grise) — voir `src/app/components/primitives.tsx`.
