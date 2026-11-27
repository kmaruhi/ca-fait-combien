# Ça fait combien ? – par TropiKonnect

Petite application web (PWA) pour les voyageurs de Polynésie française en Asie :
- **Convertir** un prix en francs pacifique (XPF), ou l'inverse ;
- **Bon prix ?** : vérifier si un prix est normal, un peu cher ou trop cher.

HTML, CSS et JavaScript simples : pas de framework, pas d'étape de « build ».

## Les fichiers

| Fichier | À quoi il sert |
|---|---|
| `index.html` | La page (structure de l'écran) |
| `css/style.css` | Les couleurs et la mise en page |
| `js/app.js` | Le programme (conversion, taux, verdict) |
| `data/pays.json` | **La liste des pays, devises et prix normaux** |
| `manifest.json` | Nom et icône quand on installe l'appli |
| `sw.js` | Le « service worker » : l'appli marche sans Internet |
| `icons/` | Les icônes de l'appli |
| `netlify.toml` | Réglages pour Netlify |

## Essayer sur votre ordinateur

Ouvrir `index.html` en double-cliquant ne marche pas (le navigateur bloque la lecture de `pays.json`).
Lancez un petit serveur dans ce dossier, par exemple :

```bash
python3 -m http.server 8000
```

puis ouvrez http://localhost:8000 dans le navigateur. (Avec VS Code, l'extension « Live Server » fait la même chose.)

## Mettre en ligne sur Netlify (gratuit)

1. Créez un compte sur netlify.com et choisissez **Add new site → Import an existing project**.
2. Choisissez GitHub, puis ce dépôt.
3. Laissez **Base directory** et **Build command** vides : les fichiers sont à la racine du dépôt.
4. Cliquez sur **Deploy**. Votre adresse ressemble à `https://quelque-chose.netlify.app`.

Autre méthode encore plus simple : sur app.netlify.com/drop, glissez-déposez le dossier `ca-fait-combien`.

## Installer l'appli sur le téléphone

- **Android (Chrome)** : un bouton « Installer » apparaît en haut de l'appli.
- **iPhone (Safari)** : bouton Partager → « Sur l'écran d'accueil ».

## Ajouter un pays

Dans `data/pays.json`, copiez le bloc d'un pays et changez :
- `id` (sans accent ni espace), `nom`, `drapeau` (un emoji) ;
- dans `devises` : `code` (code à 3 lettres, ex. `PHP` pour les Philippines), `symbole`, `nom` ;
- `taux_secours` : combien de francs XPF pour 1 unité (utilisé seulement sans Internet) ;
- `prix` : pour chaque catégorie, `[minimum, maximum]` d'un prix normal en devise locale.

Pour qu'une devise de plus ait des centimes (comme le dollar), ajoutez son code dans
`formaterLocal()` de `js/app.js`.

**Après chaque modification**, ouvrez `sw.js` et changez `ca-fait-combien-v1` en `v2`, `v3`…
Sinon, les téléphones qui ont déjà l'appli peuvent garder l'ancienne version.

## Les taux de change

- Le franc pacifique est fixé à l'euro (1 € = 119,33174 F). L'appli prend les taux par rapport à l'euro sur
  open.er-api.com (gratuit, sans clé), ou sur un second service si le premier ne répond pas.
- Les taux sont gardés sur le téléphone et mis à jour toutes les 12 heures (ou avec le bouton « Actualiser »).
- Sans Internet et sans taux en mémoire, l'appli utilise les `taux_secours` de `pays.json` et l'indique
  (« taux approximatif »).

Les prix normaux sont des estimations : vérifiez-les et ajustez-les selon votre expérience sur place.
