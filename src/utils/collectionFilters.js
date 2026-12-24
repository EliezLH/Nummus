/**
 * Fonctions pures de recherche et de filtrage hors-ligne pour « Ma Collection ».
 * Isolées dans un module dédié afin d'être faciles à tester unitairement.
 */

/**
 * Nettoie une saisie utilisateur pour n'autoriser que des chiffres (0-9)
 * et un éventuel signe "-" uniquement en tout début de chaîne (ex. "-44" av. J.-C.).
 *
 * @param {unknown} rawValue
 * @returns {string}
 */
export function sanitizeSignedNumberInput(rawValue) {
  const raw = String(rawValue ?? "");
  const isNegative = raw.startsWith("-");
  const digitsOnly = raw.replace(/\D/g, "");
  return isNegative ? `-${digitsOnly}` : digitsOnly;
}

/**
 * Échappe les caractères spéciaux d'une chaîne pour une RegExp sûre.
 *
 * @param {string} text
 * @returns {string}
 */
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Normalise une chaîne pour la recherche (minuscules, sans accents, espaces nettoyés).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Retourne l'année principale d'une entrée (année inscrite, ou année grégorienne en repli).
 *
 * @param {object} item
 * @returns {string}
 */
export function getItemYearLabel(item) {
  return item?.annee || item?.anneeGregorienne || "";
}

/**
 * Trie un ensemble de valeurs textuelles en français (ordre numérique naturel si années/valeurs).
 *
 * @param {Set<string>} values
 * @returns {string[]}
 */
function sortUniqueValues(values) {
  return Array.from(values).sort((a, b) =>
    a.localeCompare(b, "fr", { numeric: true, sensitivity: "base" }),
  );
}

/**
 * Extrait les listes de valeurs distinctes disponibles pour les 5 filtres rapides
 * de l'onglet Collection : Pays, Année, Valeur faciale, Type et Composition.
 *
 * @param {Array<object>} items
 * @returns {{
 *   pays: string[],
 *   annees: string[],
 *   valeursFaciales: string[],
 *   types: string[],
 *   compositions: string[]
 * }}
 */
export function extractFilterOptions(items) {
  const pays = new Set();
  const annees = new Set();
  const valeursFaciales = new Set();
  const types = new Set();
  const compositions = new Set();

  for (const item of items) {
    if (item.pays) pays.add(item.pays);
    if (item.annee) annees.add(item.annee);
    if (item.anneeGregorienne) annees.add(item.anneeGregorienne);
    if (item.valeurFaciale) valeursFaciales.add(item.valeurFaciale);
    if (item.type) types.add(item.type);
    if (item.composition) compositions.add(item.composition);
  }

  return {
    pays: sortUniqueValues(pays),
    annees: sortUniqueValues(annees),
    valeursFaciales: sortUniqueValues(valeursFaciales),
    types: sortUniqueValues(types),
    compositions: sortUniqueValues(compositions),
  };
}

/**
 * Filtre les entrées de la collection selon :
 * - une recherche texte (désignation, pays, émetteur, référence, numéro N#)
 * - les filtres rapides (pays, année / année grégorienne, valeur faciale, type, composition, N# direct)
 *
 * @param {Array<object>} items
 * @param {{
 *   query?: string,
 *   pays?: string,
 *   annee?: string,
 *   valeurFaciale?: string,
 *   type?: string,
 *   types?: string[],
 *   composition?: string,
 *   numistaNumber?: string
 * }} filters
 * @returns {Array<object>}
 */
export function filterCollectionItems(items, filters = {}) {
  const normalizedQuery = normalizeSearchText(filters.query);
  const queryNumistaDigits = normalizedQuery.replace(/^n#\s*/, "");

  const yearFilter = String(filters.annee ?? "").trim();
  const hasActiveYear = yearFilter !== "" && yearFilter !== "-";

  const valueFilter = String(filters.valeurFaciale ?? "").trim();
  const hasActiveValue = valueFilter !== "" && valueFilter !== "-";
  const valueRegex = hasActiveValue
    ? new RegExp(`(^|\\s)${escapeRegExp(valueFilter)}(?=\\s|[^0-9]|$)`)
    : null;

  const activeTypes = Array.isArray(filters.types)
    ? filters.types.filter(Boolean)
    : filters.type
      ? [filters.type]
      : [];

  const numistaFilterText = String(filters.numistaNumber ?? "").trim();
  const numistaMatch = numistaFilterText.match(/^(?:N#\s*)?(\d+)$/i);
  const targetNumistaId = numistaMatch
    ? Number.parseInt(numistaMatch[1], 10)
    : null;

  return items.filter((item) => {
    if (filters.pays && item.pays !== filters.pays) {
      return false;
    }

    if (targetNumistaId !== null && item.numistaId !== targetNumistaId) {
      return false;
    }

    if (hasActiveYear) {
      const itemYear = String(item.annee ?? "").trim();
      const itemGregYear = String(item.anneeGregorienne ?? "").trim();
      const matchesYear =
        itemYear === yearFilter ||
        itemYear.startsWith(yearFilter) ||
        itemGregYear === yearFilter ||
        itemGregYear.startsWith(yearFilter);
      if (!matchesYear) {
        return false;
      }
    }

    if (valueRegex) {
      const itemFaceValue = String(item.valeurFaciale ?? "").trim();
      if (!valueRegex.test(itemFaceValue)) {
        return false;
      }
    }

    if (activeTypes.length > 0 && !activeTypes.includes(item.type)) {
      return false;
    }

    if (filters.composition && item.composition !== filters.composition) {
      return false;
    }

    if (!normalizedQuery) {
      return true;
    }

    const haystack = [
      item.designation,
      item.pays,
      item.emetteur,
      item.reference,
      item.atelier,
      item.valeurFaciale,
      item.numistaId !== null && item.numistaId !== undefined
        ? `N# ${item.numistaId}`
        : "",
    ]
      .map(normalizeSearchText)
      .join(" ");

    if (haystack.includes(normalizedQuery)) {
      return true;
    }

    if (
      /^\d+$/.test(queryNumistaDigits) &&
      String(item.numistaId ?? "") === queryNumistaDigits
    ) {
      return true;
    }

    return false;
  });
}

/**
 * Compare deux variantes locales par année croissante puis par atelier.
 * Réutilisée à la fois pour l'onglet Collection et le croisement API Numista.
 *
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
export function compareVariantsChronologically(a, b) {
  const yearCmp = getItemYearLabel(a).localeCompare(
    getItemYearLabel(b),
    "fr",
    { numeric: true, sensitivity: "base" },
  );
  if (yearCmp !== 0) return yearCmp;
  return String(a.atelier ?? "").localeCompare(
    String(b.atelier ?? ""),
    "fr",
    { sensitivity: "base" },
  );
}

/**
 * Récupère toutes les variantes locales appartenant au même `numistaId`,
 * triées par année croissante puis par atelier pour une lecture claire.
 * Si `numistaId` est absent, retourne uniquement l'entrée fournie.
 *
 * @param {Array<object>} allItems
 * @param {object} targetItem
 * @returns {Array<object>}
 */
export function getVariantsByNumistaId(allItems, targetItem) {
  if (!targetItem) return [];
  if (targetItem.numistaId === null || targetItem.numistaId === undefined) {
    return [targetItem];
  }
  const matches = allItems.filter(
    (entry) => entry.numistaId === targetItem.numistaId,
  );
  const result = matches.length > 0 ? [...matches] : [targetItem];
  return result.sort(compareVariantsChronologically);
}

/**
 * Calcule le nombre d'exemplaires possédés pour une liste de variantes
 * (somme des quantités numériques si renseignées, sinon nombre de lignes).
 *
 * @param {Array<object>} variants
 * @returns {number}
 */
export function countOwnedQuantity(variants) {
  if (!Array.isArray(variants) || variants.length === 0) return 0;
  return variants.reduce((total, variant) => {
    const qty = Number(variant.quantite);
    return total + (Number.isFinite(qty) && qty > 0 ? qty : 1);
  }, 0);
}

/**
 * Regroupe une liste d'entrées par `numistaId` afin d'afficher une seule carte
 * par type Numista dans l'onglet Collection.
 * Les entrées sans `numistaId` conservent chacune leur propre groupe.
 *
 * @param {Array<object>} items
 * @returns {Array<{
 *   groupKey: string,
 *   representative: object,
 *   variants: Array<object>,
 *   totalQuantity: number
 * }>}
 */
export function groupItemsByNumistaId(items) {
  const groupsMap = new Map();

  for (const item of items) {
    const hasNumistaId =
      item.numistaId !== null && item.numistaId !== undefined;
    const groupKey = hasNumistaId
      ? `numista-${item.numistaId}`
      : `row-${item.id ?? groupsMap.size}`;

    if (!groupsMap.has(groupKey)) {
      groupsMap.set(groupKey, {
        groupKey,
        representative: item,
        variants: [],
      });
    }

    groupsMap.get(groupKey).variants.push(item);
  }

  return Array.from(groupsMap.values()).map((group) => ({
    ...group,
    totalQuantity: countOwnedQuantity(group.variants),
  }));
}
