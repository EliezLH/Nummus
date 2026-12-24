# Nummus — Compagnon PWA de collection Numista

**Nummus** est une application web progressive (**PWA**) 100 % côté client conçue pour les collectionneurs utilisant [Numista](https://fr.numista.com/).  
Elle permet de vérifier instantanément sur le terrain — **même sans connexion internet** — si une pièce, un billet ou un objet d'exonumia appartient déjà à sa collection, puis d'explorer le catalogue officiel Numista en ligne.

---

## Fonctionnalités principales

- **Onglet `Collection` (100 % hors-ligne)**
  - Import de l'export CSV officiel Numista (46 colonnes) directement dans **IndexedDB** sur l'appareil.
  - Préservation des colonnes en doublon (`Poids`, `Orientation`, `État`) sans écrasement de données.
  - Regroupement automatique des exemplaires par numéro Numista (`N#`) avec quantité cumulée.
  - Filtres instantanés : recherche textuelle, pays, année (dont dates négatives av. J.-C.), valeur faciale, numéro `N#` direct et sélection multiple de types.
  - Enrichissement progressif des miniatures Avers/Revers lorsque l'appareil est en ligne, avec mise en cache locale pour l'usage hors-ligne.

- **Onglet `Numista` (catalogue en ligne via API v3)**
  - Recherche multicritère en français (`lang=fr`) sur les types Numista (`GET /types`) ou accès direct par numéro `N#` (`GET /types/{type_id}`).
  - Filtres avancés : type d'objet, pays/émetteur avec autocomplétion, année, valeur faciale et référence catalogue.
  - Croisement temps réel avec la collection locale via le badge **`Possédé`** / **`Possédé (xN)`** / **`Non possédé`**.
  - Historique local des 20 dernières recherches relançables en un appui.

- **Fiche détaillée unifiée**
  - Visuels Avers/Revers haute définition, caractéristiques techniques complètes, section **Dans ma collection** (toutes les variantes et millésimes possédés triés chronologiquement) et lien direct vers Numista.

- **Onglet `Paramètres` & confidentialité**
  - Aucun serveur backend ni compte requis pour les utilisateurs : l'export CSV, la clé API Numista et le cache visuel restent strictement sur l'appareil (`IndexedDB` + `localStorage`).
  - Demande automatique de stockage persistant (`navigator.storage.persist()`) lors de l'import pour limiter l'éviction des données sur mobile.
  - Charte visuelle inspirée du système de design de l'État français (Bleu France `#000091`, Rouge Marianne `#E1000F`, Vert validation `#18753C`) avec mode clair/sombre automatique (`prefers-color-scheme`).

---

## Stack technique

- **Interface :** React 19, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons (`lucide-react`)
- **PWA & Cache :** `vite-plugin-pwa` (Workbox `generateSW`, cache `CacheFirst` pour les images Numista)
- **Stockage local :** `dexie` (IndexedDB) + `localStorage`
- **Parsing CSV :** `papaparse`
- **Tests :** Vitest, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), `jsdom`, `fake-indexeddb`

---

## Architecture du projet

```text
projet-nummus/
├── public/
│   ├── _headers                 # En-têtes Cache-Control Cloudflare Pages pour la PWA
│   └── icons/                   # Icônes SVG + PNG (192, 512, maskable)
├── src/
│   ├── components/
│   │   ├── collection/          # Cartes collection, MultiSelectDropdown, OwnedBadge
│   │   ├── detail/              # ItemDetailModal (fiche détaillée croisée)
│   │   ├── layout/              # Header & BottomNav mobile à 3 onglets
│   │   └── numista/             # Cartes de résultats API Numista
│   ├── constants/               # Définition centrale des onglets (navigation.js)
│   ├── db/                      # Schéma Dexie, transactions batch, cache médias (nummusDb.js)
│   ├── hooks/                   # useCollection, useCollectionStats, useDebouncedValue, useOnlineStatus
│   ├── pages/                   # NumistaSearchPage, CollectionPage, SettingsPage
│   ├── services/                # Client Numista API v3 (numistaApi.js)
│   └── utils/                   # Parseur CSV, filtres collection, stockage local
├── doc/                         # Documentation API Numista & décisions d'architecture
├── cahier_des_charges.md        # Spécification initiale du projet
├── swagger.yaml                 # Spécification OpenAPI Numista v3.36.4
└── vite.config.js               # Configuration Vite + Manifeste PWA + Workbox
```

---

## Lancer le projet en local

### Prérequis
- Node.js 20+ et npm

### Installation et démarrage
```bash
npm install
npm run dev
```

### Tests et build de production
```bash
npm test
npm run build
npm run preview
```

> **Note sur les clés API :** chaque utilisateur saisit sa propre clé API Numista v3 dans l'onglet **Paramètres** de l'application (en-tête HTTP `Numista-API-Key`). Aucune clé n'est stockée dans le dépôt Git.

---

## Déploiement (GitHub + Cloudflare Pages)

Le projet est configuré pour être hébergé gratuitement sur **Cloudflare Pages** en déploiement continu depuis GitHub :

1. Pousser ce dépôt sur GitHub.
2. Dans **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, sélectionner le dépôt.
3. Utiliser les paramètres de build suivants :
   - **Framework preset :** `Vite` (ou `None`)
   - **Build command :** `npm run build`
   - **Build output directory :** `dist`
4. Déployer : le site est accessible à l'adresse `https://<nom-du-projet>.pages.dev` sur navigateur et installable sur téléphone (*Ajouter à l'écran d'accueil* / *Installer l'application*) sans qu'aucun compte Cloudflare ne soit nécessaire pour les visiteurs.
