import Papa from "papaparse";

/**
 * Nom exact de la colonne obligatoire dans un export CSV Numista.
 * Sert à valider que le fichier importé provient bien de Numista
 * avant d'écraser une collection existante.
 */
export const REQUIRED_NUMISTA_COLUMN = "Numéro N# (avec lien)";

/**
 * Règles de renommage explicites pour les colonnes connues en doublon
 * dans l'export CSV complet Numista ("Poids", "Orientation", "État").
 */
const DUPLICATE_COLUMN_RENAMES = {
  poids: ["poids_catalogue", "poids_exemplaire"],
  orientation: ["orientation_catalogue", "orientation_exemplaire"],
  etat: ["etat_exemplaire", "etat_grading"],
};

/**
 * Normalise un libellé de colonne pour les comparaisons insensibles
 * aux accents, à la casse et aux espaces multiples / insécables.
 *
 * @param {string} value
 * @returns {string}
 */
export function normalizeHeaderLabel(value) {
  return String(value ?? "")
    .replace(/^\uFEFF/, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Nettoie un en-tête brut (suppression du BOM UTF-8 et des espaces superflus).
 *
 * @param {string} value
 * @returns {string}
 */
function cleanHeader(value) {
  return String(value ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

/**
 * Extrait l'entier pur `numistaId` depuis la colonne "Numéro N# (avec lien)".
 * Exemple : "N# 5200" -> 5200.
 *
 * @param {unknown} rawValue
 * @returns {number | null}
 */
export function extractNumistaId(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return null;
  }
  const text = String(rawValue).trim();
  if (!text) {
    return null;
  }

  const numistaMatch = text.match(/N#\s*(\d+)/i) ?? text.match(/(\d+)/);
  if (!numistaMatch) {
    return null;
  }

  const parsed = Number.parseInt(numistaMatch[1], 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Construit le mapping des colonnes en garantissant qu'aucun doublon n'est écrasé.
 * Les colonnes connues en doublon ("Poids", "Orientation", "État") reçoivent
 * des noms sémantiques explicites ; tout autre doublon éventuel reçoit un suffixe `_2`, `_3`, etc.
 *
 * @param {string[]} rawHeaders Ligne d'en-têtes du CSV
 * @returns {{
 *   uniqueKeys: string[],
 *   cleanedHeaders: string[],
 *   normalizedHeaders: string[],
 *   numistaColumnIndex: number,
 *   renamedDuplicates: Array<{ original: string, renamedTo: string[] }>
 * }}
 */
export function buildHeaderMapping(rawHeaders) {
  const cleanedHeaders = rawHeaders.map(cleanHeader);
  const normalizedHeaders = cleanedHeaders.map(normalizeHeaderLabel);
  const requiredNormalized = normalizeHeaderLabel(REQUIRED_NUMISTA_COLUMN);
  const numistaColumnIndex = normalizedHeaders.indexOf(requiredNormalized);

  const totalOccurrences = new Map();
  for (const norm of normalizedHeaders) {
    if (!norm) continue;
    totalOccurrences.set(norm, (totalOccurrences.get(norm) ?? 0) + 1);
  }

  const seenOccurrences = new Map();
  const duplicateTracking = new Map();

  const uniqueKeys = cleanedHeaders.map((original, index) => {
    const norm = normalizedHeaders[index];
    if (!norm) {
      return `colonne_${index + 1}`;
    }

    const occurrenceIndex = seenOccurrences.get(norm) ?? 0;
    seenOccurrences.set(norm, occurrenceIndex + 1);

    const totalForHeader = totalOccurrences.get(norm) ?? 1;
    let uniqueKey = original;

    if (totalForHeader > 1) {
      const explicitNames = DUPLICATE_COLUMN_RENAMES[norm];
      if (explicitNames && explicitNames[occurrenceIndex]) {
        uniqueKey = explicitNames[occurrenceIndex];
      } else if (occurrenceIndex > 0) {
        uniqueKey = `${original}_${occurrenceIndex + 1}`;
      }

      if (!duplicateTracking.has(original)) {
        duplicateTracking.set(original, []);
      }
      duplicateTracking.get(original).push(uniqueKey);
    }

    return uniqueKey;
  });

  const renamedDuplicates = Array.from(duplicateTracking.entries()).map(
    ([original, renamedTo]) => ({
      original,
      renamedTo,
    }),
  );

  return {
    uniqueKeys,
    cleanedHeaders,
    normalizedHeaders,
    numistaColumnIndex,
    renamedDuplicates,
  };
}

/**
 * Récupère la première valeur non vide correspondant à une liste de noms
 * d'en-têtes normalisés candidats.
 *
 * @param {string[]} rowValues
 * @param {Map<string, number[]>} headerIndexMap
 * @param {string[]} candidates
 * @param {number} [occurrence=0]
 * @returns {string}
 */
function pickField(rowValues, headerIndexMap, candidates, occurrence = 0) {
  for (const candidate of candidates) {
    const indices = headerIndexMap.get(candidate);
    if (indices && indices[occurrence] !== undefined) {
      const raw = rowValues[indices[occurrence]];
      if (raw !== undefined && raw !== null) {
        const trimmed = String(raw).trim();
        if (trimmed !== "") {
          return trimmed;
        }
      }
    }
  }
  return "";
}

/**
 * Récupère une colonne de prix dynamique de type "Prix d'achat (EUR)" ou "Prix estimé (USD)"
 * et y associe sa devise si la cellule n'est qu'un montant numérique.
 *
 * @param {string[]} rowValues
 * @param {string[]} normalizedHeaders
 * @param {string[]} cleanedHeaders
 * @param {string} prefixNormalized
 * @returns {string}
 */
function pickPriceWithHeaderCurrency(
  rowValues,
  normalizedHeaders,
  cleanedHeaders,
  prefixNormalized,
) {
  const idx = normalizedHeaders.findIndex(
    (h) => h === prefixNormalized || h.startsWith(`${prefixNormalized} (`),
  );
  if (idx === -1) return "";

  const rawValue = String(rowValues[idx] ?? "").trim();
  if (!rawValue) return "";

  const currencyMatch = cleanedHeaders[idx].match(/\(([^)]+)\)\s*$/);
  if (currencyMatch && !rawValue.toUpperCase().includes(currencyMatch[1].toUpperCase())) {
    return `${rawValue} ${currencyMatch[1]}`;
  }
  return rawValue;
}

/**
 * Transforme les lignes brutes d'un CSV Numista (46 colonnes exactes)
 * en objets prêts pour IndexedDB, avec validation préalable.
 *
 * @param {string[][]} rows
 * @returns {{
 *   items: Array<object>,
 *   stats: {
 *     totalEntries: number,
 *     uniqueTypesCount: number,
 *     columnsCount: number,
 *     renamedDuplicates: Array<{ original: string, renamedTo: string[] }>
 *   }
 * }}
 */
export function transformNumistaCsvRows(rows) {
  if (!Array.isArray(rows) || rows.length < 2) {
    throw new Error(
      "Le fichier CSV est vide ou ne contient aucune ligne de données.",
    );
  }

  const rawHeaders = rows[0];
  const {
    uniqueKeys,
    cleanedHeaders,
    normalizedHeaders,
    numistaColumnIndex,
    renamedDuplicates,
  } = buildHeaderMapping(rawHeaders);

  if (numistaColumnIndex === -1) {
    throw new Error(
      `Fichier CSV invalide : la colonne obligatoire « ${REQUIRED_NUMISTA_COLUMN} » est introuvable.`,
    );
  }

  const headerIndexMap = new Map();
  normalizedHeaders.forEach((norm, idx) => {
    if (!norm) return;
    if (!headerIndexMap.has(norm)) {
      headerIndexMap.set(norm, []);
    }
    headerIndexMap.get(norm).push(idx);
  });

  const dataRows = rows
    .slice(1)
    .filter(
      (row) =>
        Array.isArray(row) &&
        row.some((cell) => String(cell ?? "").trim() !== ""),
    );

  if (dataRows.length === 0) {
    throw new Error(
      "Le fichier CSV contient les en-têtes mais aucune entrée de collection.",
    );
  }

  const uniqueNumistaIds = new Set();

  const items = dataRows.map((rowValues) => {
    const colonnesBrutes = {};
    uniqueKeys.forEach((key, colIndex) => {
      const value = rowValues[colIndex];
      colonnesBrutes[key] =
        value !== undefined && value !== null ? String(value).trim() : "";
    });

    const numistaId = extractNumistaId(rowValues[numistaColumnIndex]);
    if (numistaId !== null) {
      uniqueNumistaIds.add(numistaId);
    }

    const rawQuantity = pickField(rowValues, headerIndexMap, ["quantite"]);
    const parsedQuantity = /^\d+$/.test(rawQuantity)
      ? Number.parseInt(rawQuantity, 10)
      : null;

    const etatExemplaire = pickField(rowValues, headerIndexMap, ["etat"], 0);
    const etatGrading = pickField(rowValues, headerIndexMap, ["etat"], 1);
    const poidsCatalogue = pickField(rowValues, headerIndexMap, ["poids"], 0);
    const poidsExemplaire = pickField(rowValues, headerIndexMap, ["poids"], 1);
    const orientationCatalogue = pickField(
      rowValues,
      headerIndexMap,
      ["orientation"],
      0,
    );
    const orientationExemplaire = pickField(
      rowValues,
      headerIndexMap,
      ["orientation"],
      1,
    );

    const prixEstime = pickPriceWithHeaderCurrency(
      rowValues,
      normalizedHeaders,
      cleanedHeaders,
      "prix estime",
    );
    const prixAchat = pickPriceWithHeaderCurrency(
      rowValues,
      normalizedHeaders,
      cleanedHeaders,
      "prix d'achat",
    );

    return {
      numistaId,
      pays: pickField(rowValues, headerIndexMap, ["pays"]),
      emetteur: pickField(rowValues, headerIndexMap, ["emetteur"]),
      autoriteEmettrice: pickField(rowValues, headerIndexMap, [
        "autorite emettrice",
      ]),
      designation: pickField(rowValues, headerIndexMap, [
        "designation",
        "titre",
        "nom",
      ]),
      type: pickField(rowValues, headerIndexMap, ["type", "categorie"]),
      valeurFaciale: pickField(rowValues, headerIndexMap, [
        "valeur faciale",
        "valeur",
      ]),
      devise: pickField(rowValues, headerIndexMap, ["devise"]),
      annee: pickField(rowValues, headerIndexMap, ["annee"]),
      anneeGregorienne: pickField(rowValues, headerIndexMap, [
        "annee gregorienne",
      ]),
      annees: pickField(rowValues, headerIndexMap, ["annees"]),
      forme: pickField(rowValues, headerIndexMap, ["forme"]),
      diametre: pickField(rowValues, headerIndexMap, ["diametre"]),
      longueur: pickField(rowValues, headerIndexMap, ["longueur"]),
      largeur: pickField(rowValues, headerIndexMap, ["largeur"]),
      epaisseur: pickField(rowValues, headerIndexMap, ["epaisseur"]),
      reference: pickField(rowValues, headerIndexMap, ["reference"]),
      referencesEmission: pickField(rowValues, headerIndexMap, ["references"]),
      composition: pickField(rowValues, headerIndexMap, ["composition"]),
      atelier: pickField(rowValues, headerIndexMap, ["atelier"]),
      differents: pickField(rowValues, headerIndexMap, [
        "differents",
        "different",
      ]),
      etat: etatExemplaire,
      etat_exemplaire: etatExemplaire,
      etat_grading: etatGrading,
      poids_catalogue: poidsCatalogue,
      poids_exemplaire: poidsExemplaire,
      orientation_catalogue: orientationCatalogue,
      orientation_exemplaire: orientationExemplaire,
      dimensionsExemplaire: pickField(rowValues, headerIndexMap, ["dimensions"]),
      quantite: parsedQuantity ?? rawQuantity,
      aEchanger: pickField(rowValues, headerIndexMap, ["a echanger"]),
      collectionNom: pickField(rowValues, headerIndexMap, ["collection"]),
      duSet: pickField(rowValues, headerIndexMap, ["du set"]),
      prixAchat,
      prixEstime,
      commentaire: pickField(rowValues, headerIndexMap, ["commentaire"]),
      commentairePrive: pickField(rowValues, headerIndexMap, [
        "commentaire prive",
      ]),
      commentairePublic: pickField(rowValues, headerIndexMap, [
        "commentaire public",
      ]),
      lieuRangement: pickField(rowValues, headerIndexMap, [
        "lieu de rangement",
      ]),
      lieuAcquisition: pickField(rowValues, headerIndexMap, [
        "lieu d'acquisition",
      ]),
      dateAcquisition: pickField(rowValues, headerIndexMap, [
        "date d'acquisition",
      ]),
      numeroSerie: pickField(rowValues, headerIndexMap, ["numero de serie"]),
      idInterne: pickField(rowValues, headerIndexMap, ["id interne"]),
      serviceGrading: pickField(rowValues, headerIndexMap, [
        "service de grading",
      ]),
      detailsGrading: pickField(rowValues, headerIndexMap, ["details"]),
      numeroSlab: pickField(rowValues, headerIndexMap, ["numero de slab"]),
      stickerCac: pickField(rowValues, headerIndexMap, ["sticker cac"]),
      colonnesBrutes,
    };
  });

  return {
    items,
    stats: {
      totalEntries: items.length,
      uniqueTypesCount: uniqueNumistaIds.size,
      columnsCount: rawHeaders.length,
      renamedDuplicates,
    },
  };
}

/**
 * Lit et parse un fichier CSV Numista côté client avec PapaParse.
 * Utilise `header: false` afin de conserver la maîtrise complète des en-têtes
 * en doublon ("Poids", "Orientation", "État") sans aucun écrasement.
 *
 * @param {File} file Fichier CSV sélectionné par l'utilisateur
 * @returns {Promise<ReturnType<typeof transformNumistaCsvRows>>}
 */
export function parseNumistaCsvFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error("Aucun fichier sélectionné."));
      return;
    }

    Papa.parse(file, {
      header: false,
      delimiter: ",",
      quoteChar: '"',
      encoding: "UTF-8",
      skipEmptyLines: "greedy",
      complete: (results) => {
        if (
          results.errors &&
          results.errors.length > 0 &&
          results.data.length < 2
        ) {
          reject(
            new Error(`Erreur de lecture CSV : ${results.errors[0].message}`),
          );
          return;
        }

        try {
          const parsed = transformNumistaCsvRows(results.data);
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      },
      error: (err) => {
        reject(
          new Error(
            `Impossible de lire le fichier CSV : ${err?.message ?? "erreur inconnue"}`,
          ),
        );
      },
    });
  });
}
