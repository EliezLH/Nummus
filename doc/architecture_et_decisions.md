# Architecture & Décisions de conception — Nummus

> Document de référence technique retraçant les choix d'architecture et les évolutions apportées tout au long du projet (Étapes 1 à 5) par rapport au [cahier des charges](../cahier_des_charges.md).

---

## 1. Vue d'ensemble de l'architecture

### 1.1. Arborescence modulaire (`src/` et `public/`)

L'application suit une séparation nette entre présentation (composants/pages), logique réactive (hooks), persistance locale (Dexie.js / `localStorage`), client API REST et fonctions métier pures :

- **`src/main.jsx`** : point d'entrée React 19 (`StrictMode`) et enregistrement automatique du Service Worker (`registerSW({ immediate: true })` via `virtual:pwa-register`).
- **`src/App.jsx`** : orchestrateur racine gérant l'onglet actif (`numista`, `collection`, `parametres`), le compteur de rafraîchissement collection, la modale de détail partagée et la mise en page fixe (`Header` + `<main>` + `BottomNav`).
- **`src/constants/navigation.js`** : source de vérité unique (`TABS`, `DEFAULT_TAB`) partagée entre `App`, `Header` et `BottomNav`.
- **`src/components/layout/`** :
  - `Header.jsx` : en-tête fixe avec liseré tricolore, titre `Nummus` + nom de l'onglet actif et pastille réseau en temps réel (*En ligne* / *Hors-ligne*).
  - `BottomNav.jsx` : barre de navigation mobile fixe en bas à 3 onglets avec prise en charge de `safe-area-inset-bottom`.
- **`src/components/collection/`** :
  - `OwnedBadge.jsx` : badge réutilisable *Possédé* / *Possédé (xN)* (vert `#18753C` / `#46C476`) et *Non possédé*.
  - `CollectionCard.jsx` : carte compacte représentant un type `N#` regroupé, avec vignette Avers/Revers issue du cache `typeMedia` lorsqu'elle est disponible.
  - `MultiSelectDropdown.jsx` : menu déroulant à cases à cocher pour filtrer simultanément plusieurs types d'objets dans la collection.
- **`src/components/numista/`** :
  - `NumistaResultCard.jsx` : carte de résultat du catalogue Numista avec vignettes Avers/Revers, plage d'années, catégorie et badge `OwnedBadge` croisé en temps réel avec IndexedDB.
- **`src/components/detail/ItemDetailModal.jsx`** : modale responsive réutilisable ordonnée par importance croissante : contexte & commentaires HTML nettoyés → visuels Avers/Revers → caractéristiques techniques complètes → variantes locales *Dans ma collection* triées chronologiquement → lien externe *Voir sur Numista*.
- **`src/pages/`** :
  - `NumistaSearchPage.jsx` : recherche catalogue Numista v3 (`GET /types`, `GET /types/{type_id}`), filtres avancés, saisie directe par `N#`, `<datalist>` des émetteurs, historique des 20 dernières recherches et annulation `AbortController`.
  - `CollectionPage.jsx` : consultation 100 % hors-ligne de la collection regroupée par `N#`, recherche temps réel temporisée (`300 ms`) et enrichissement progressif des miniatures via `GET /types/{id}` lorsque l'utilisateur est en ligne.
  - `SettingsPage.jsx` : import CSV avec barre de progression, statistiques locales simplifiées, suppression en deux temps et configuration/test de la clé API Numista.
- **`src/hooks/`** :
  - `useOnlineStatus.js` : écoute les événements `online` / `offline` du navigateur.
  - `useCollection.js` : charge les entrées et métadonnées depuis IndexedDB.
  - `useCollectionStats.js` : charge uniquement les statistiques d'import pour les Paramètres.
  - `useDebouncedValue.js` : temporisation générique (`300 ms` par défaut) pour le filtrage local.
- **`src/db/nummusDb.js`** : base IndexedDB `nummus-db` (Dexie.js v2) avec tables `collection`, `metadata` et `typeMedia`, transactions atomiques et demande de stockage persistant (`requestPersistentStorage`).
- **`src/services/numistaApi.js`** : client HTTP officiel Numista API v3 (`Numista-API-Key`, `lang=fr`), cache persistant 7 jours pour les référentiels (`/object_types`, `/issuers`, `/catalogues`) et alimentation du cache visuel `typeMedia`.
- **`src/utils/`** :
  - `csvParser.js` : validation de l'en-tête, gestion des doublons, extraction de `numistaId` et normalisation des 46 colonnes Numista.
  - `collectionFilters.js` : normalisation sans accents, options de filtres, filtrage multi-critères (`sanitizeSignedNumberInput`, sélection multiple de types), regroupement par `N#` et tri chronologique des variantes.
  - `storage.js` : persistance locale (`localStorage`) de la clé API, de l'historique des 20 recherches Numista et du brouillon de recherche.
- **`public/_headers`** : règles `Cache-Control` pour l'hébergement sur Cloudflare Pages (`no-cache` sur `/sw.js`, `/workbox-*.js`, `/manifest.webmanifest` et cache `immutable` sur `/assets/*`).

---

### 1.2. Choix d'architecture structurants

1. **Tailwind CSS v4 sans `tailwind.config.js` (`@tailwindcss/vite`) :**
   - Tous les jetons de la charte officielle française (`#FFFFFF`, `#F6F6F6`, `#161616`, `#000091`, `#8585F6`, `#E1000F`, `#18753C`, `#46C476`) sont déclarés directement dans `src/index.css` via `@theme`.
   - Le mode sombre automatique repose nativement sur `prefers-color-scheme` (`dark:`) sans sélecteur manuel ni script bloquant.
2. **Parsing CSV déterministe avec `Papa.parse(..., { header: false })` :**
   - Calibré sur l'export officiel à 46 colonnes de Numista.
   - Valide la présence de `"Numéro N# (avec lien)"` sur la ligne 0 (en supprimant un éventuel BOM UTF-8 `\uFEFF` et les espaces insécables) avant toute écriture en base.
   - Renomme explicitement les colonnes en doublon (`Poids` → `poids_catalogue` / `poids_exemplaire`, `Orientation` → `orientation_catalogue` / `orientation_exemplaire`, `État` → `etat_exemplaire` / `etat_grading`) et conserve toutes les colonnes brutes dans `colonnesBrutes`.
3. **Stockage IndexedDB atomique et persistance renforcée (`nummusDb.js`) :**
   - Schéma Dexie en version 2 : `collection` (`++id`, `numistaId` non unique, `pays`, `annee`, `type`), `metadata` (`key`) et `typeMedia` (`numistaId`, URLs miniatures et HD Avers/Revers).
   - Remplacement atomique via transaction `rw` unique (`clear` puis `bulkAdd` par lots de `500` lignes, puis mise à jour de `metadata`).
   - Appel à `navigator.storage?.persist?.()` (`requestPersistentStorage`) lors de l'import CSV pour limiter l'éviction automatique d'IndexedDB sur mobile.
4. **Enrichissement visuel local sans alourdir l'export CSV (`typeMedia`) :**
   - L'export CSV Numista ne contient pas les URLs d'images. Dès qu'une recherche Numista ou une ouverture de fiche récupère des images (`obverse_thumbnail`, `reverse_thumbnail`, `obverse.picture`, `reverse.picture`), celles-ci sont enregistrées dans `typeMedia` et mises en cache par Workbox (`runtimeCaching` `CacheFirst` 30 jours, 500 entrées).
   - L'onglet *Collection* réutilise immédiatement ces miniatures hors-ligne et hydrate progressivement les fiches manquantes via `GET /types/{id}` lorsque l'appareil est connecté.
5. **Suite de tests automatisés complète (`Vitest` + `Testing Library` + `fake-indexeddb`) :**
   - Couvre le parseur CSV, les filtres de collection, la base IndexedDB, le client API Numista, la modale détaillée et les trois pages principales.
6. **Déploiement PWA à la racine pour Cloudflare Pages (`vite.config.js`, `index.html`, `public/_headers`) :**
   - `base: "/"`, `start_url: "/"`, `scope: "/"` et chemins `/icons/...` pour un déploiement direct sur `https://<projet>.pages.dev/` depuis GitHub.
   - Génération d'icônes PNG dédiées (`192x192`, `512x512`, `maskable 512x512`) en plus du SVG pour l'installation PWA complète sur Android et iOS.

---

## 2. Évolutions réalisées par rapport au cahier des charges initial

1. **Regroupement par numéro Numista (`N#`) dans l'onglet « Collection » :** une carte unique par type `N#` (avec devise et quantité totale), ouvrant toutes les années et variantes possédées triées chronologiquement dans `ItemDetailModal`.
2. **Filtres Collection affinés pour l'usage mobile :** saisie numérique signée (`Année`, `Valeur faciale` acceptant un `-` initial pour les dates av. J.-C.), filtre `Type` en sélection multiple (`MultiSelectDropdown`), filtre direct par `Numéro Numista (N#)`, retrait du filtre *Composition* jugé trop hétérogène, et affichage progressif par tranches de `40` cartes.
3. **Ordonnancement de `ItemDetailModal` par importance croissante :** contexte & commentaires → visuels Avers/Revers → caractéristiques techniques → variantes *Dans ma collection* → lien *Voir sur Numista*.
4. **En-tête, libellés et paramètres épurés :** interface simplifiée sans sous-titres superflus ni exemples dans les placeholders (`Recherche...`), compteur dynamique au singulier/pluriel (`<n> résultat(s) dans la collection`), suppression en deux temps (*Supprimer les données*), retrait du champ URL proxy de l'interface Paramètres et survol réactif dans l'historique des recherches.
5. **Hébergement sur Cloudflare Pages depuis GitHub :** choix d'un hébergement statique à la racine (`*.pages.dev`) relié au dépôt GitHub plutôt que GitHub Pages en sous-chemin, avec fichier `public/_headers` pour éviter la mise en cache agressive du Service Worker sur mobile.
