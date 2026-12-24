/**
 * Définition centralisée des 3 onglets de navigation de l'application Nummus.
 * Utilisé par App, Header et BottomNav pour éviter toute duplication.
 */
export const TABS = [
  {
    id: "numista",
    label: "Numista",
    title: "Recherche Numista",
    description: "Catalogue en ligne via l'API v3",
  },
  {
    id: "collection",
    label: "Collection",
    title: "Ma Collection",
    description: "Consultation 100 % hors-ligne",
  },
  {
    id: "parametres",
    label: "Paramètres",
    title: "Paramètres",
    description: "Import CSV, clé API et statistiques",
  },
];

export const DEFAULT_TAB = "numista";
