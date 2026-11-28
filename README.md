# Maison

PWA personnelle, trois onglets :

- **Maison** : rappels d'entretien (prochaine échéance, liste, « Marquer comme fait »).
- **Repas** : commande Foodbag de la semaine, et pour chaque repas du jour (petit-déj, midi, soir) qui l'a préparé (moi, quelqu'un d'autre, N.A.) et s'il s'agit d'un Foodbag.
- **Stats** : % des repas Foodbag préparés par moi, % des repas préparés par moi (N.A. exclus), répartition par repas.

Notifications push sur iPhone pour les échéances et la commande Foodbag (lundi 19 h, mardi 18 h).

- **App :** https://fabiandebrouwere-ltgm.github.io/maison-app/
- **Données et rappels :** repo privé `maison-app-private` (lu et écrit par l'app avec un jeton GitHub stocké sur l'appareil).

Ce repo ne contient que du code statique, sans aucune donnée ni secret.

## Installer sur iPhone

1. Ouvrir l'URL dans **Safari**.
2. **Partager → Sur l'écran d'accueil**, puis ouvrir l'app depuis l'icône.
3. Coller le jeton GitHub (fine-grained, limité à `maison-app-private`) :
   - *Contents* : lecture et écriture (obligatoire) ;
   - *Actions* : lecture et écriture (facultatif, pour le bouton « Envoyer une notification de test »).
4. **Réglages → Activer les notifications.**

Les notifications web exigent iOS 16.4 ou plus et une app ouverte depuis l'écran d'accueil.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html`, `styles.css`, `app.js` | Interface |
| `config.js` | Repo, branche et chemins des données |
| `sw.js` | Hors ligne et réception des notifications |
| `manifest.webmanifest`, `icons/` | Installation sur l'écran d'accueil |

Après une modification de `sw.js` ou des fichiers mis en cache, incrémente `CACHE` dans `sw.js`.

## Publication

GitHub Pages : *Settings → Pages → Deploy from a branch → `main` / `(root)`*.
