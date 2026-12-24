import Dexie from "dexie";
import { compareVariantsChronologically } from "../utils/collectionFilters.js";

/**
 * Base de données locale IndexedDB de l'application Nummus (via Dexie.js).
 *
 * Pourquoi IndexedDB plutôt que localStorage ?
 * Le localStorage est limité à ~5 Mo et bloquerait l'interface pour filtrer
 * de 1 000 à 10 000 lignes de 46 colonnes. IndexedDB stocke de gros volumes
 * de manière asynchrone et indexée, 100 % côté client et hors-ligne.
 */
export const nummusDb = new Dexie("nummus-db");

/**
 * Schéma v1 :
 * - `collection` : chaque ligne du CSV possède sa propre entrée (`++id` auto-incrémenté),
 *   ce qui permet à plusieurs variantes (millésimes, ateliers, états) de partager
 *   le même `numistaId` indexé (index non unique).
 * - `metadata` : stocke les statistiques d'import et les caches référentiels API.
 */
nummusDb.version(1).stores({
  collection:
    "++id, numistaId, pays, emetteur, designation, type, valeurFaciale, devise, annee, anneeGregorienne, reference, composition",
  metadata: "key",
});

/**
 * Schéma v2 :
 * - Ajout de `typeMedia` (indexé par `numistaId`) pour mémoriser les URLs
 *   d'images avers/revers des objets déjà consultés via l'API et les réafficher
 *   dans l'onglet Collection en mode hors-ligne (avec le cache Workbox).
 */
nummusDb.version(2).stores({
  collection:
    "++id, numistaId, pays, emetteur, designation, type, valeurFaciale, devise, annee, anneeGregorienne, reference, composition",
  metadata: "key",
  typeMedia: "numistaId",
});

const STATS_KEY = "collectionStats";
const BATCH_SIZE = 500;
const DEFAULT_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

export const EMPTY_COLLECTION_STATS = {
  totalEntries: 0,
  uniqueTypesCount: 0,
  lastImportedAt: null,
  fileName: null,
  columnsCount: 0,
  renamedDuplicates: [],
};

/**
 * Récupère les statistiques du dernier import CSV depuis IndexedDB.
 *
 * @returns {Promise<typeof EMPTY_COLLECTION_STATS>}
 */
export async function getCollectionStats() {
  const record = await nummusDb.metadata.get(STATS_KEY);
  if (!record) {
    return { ...EMPTY_COLLECTION_STATS };
  }
  return {
    ...EMPTY_COLLECTION_STATS,
    ...record,
  };
}

/**
 * Remplace proprement toute la collection locale par de nouvelles entrées
 * dans une transaction atomique IndexedDB, avec insertion par lots de 500 lignes
 * pour garder l'interface fluide jusqu'à 10 000+ entrées.
 *
 * @param {Array<object>} items Lignes normalisées issues du parseur CSV
 * @param {object} stats Métadonnées d'import à enregistrer
 * @param {(progress: { inserted: number, total: number, percent: number }) => void} [onProgress]
 */
export async function replaceCollection(items, stats, onProgress) {
  const total = items.length;

  await nummusDb.transaction(
    "rw",
    nummusDb.collection,
    nummusDb.metadata,
    async () => {
      await nummusDb.collection.clear();

      for (let start = 0; start < total; start += BATCH_SIZE) {
        const batch = items.slice(start, start + BATCH_SIZE);
        await nummusDb.collection.bulkAdd(batch);

        const inserted = Math.min(start + batch.length, total);
        if (onProgress) {
          onProgress({
            inserted,
            total,
            percent: total > 0 ? Math.round((inserted / total) * 100) : 100,
          });
        }
      }

      await nummusDb.metadata.put({
        key: STATS_KEY,
        ...stats,
      });
    },
  );
}

/**
 * Récupère toutes les entrées de la collection locale depuis IndexedDB.
 *
 * @returns {Promise<Array<object>>}
 */
export async function getAllCollectionItems() {
  return nummusDb.collection.toArray();
}

/**
 * Récupère toutes les variantes locales partageant un même `numistaId`
 * via l'index IndexedDB `numistaId`, triées chronologiquement.
 *
 * @param {number} numistaId
 * @returns {Promise<Array<object>>}
 */
export async function getCollectionItemsByNumistaId(numistaId) {
  if (!Number.isFinite(numistaId)) {
    return [];
  }
  const rows = await nummusDb.collection
    .where("numistaId")
    .equals(numistaId)
    .toArray();
  return rows.sort(compareVariantsChronologically);
}

/**
 * Croisement rapide pour l'onglet Numista :
 * récupère en une seule requête indexée toutes les variantes locales
 * correspondant à une liste de `numistaId` retournés par l'API,
 * avec tri chronologique identique à l'onglet Collection.
 *
 * @param {number[]} numistaIds
 * @returns {Promise<Map<number, Array<object>>>}
 */
export async function getOwnedVariantsMapByIds(numistaIds) {
  const uniqueValidIds = Array.from(
    new Set(
      (numistaIds ?? []).filter((id) => Number.isSafeInteger(id) && id > 0),
    ),
  );

  const map = new Map();
  if (uniqueValidIds.length === 0) {
    return map;
  }

  const matches = await nummusDb.collection
    .where("numistaId")
    .anyOf(uniqueValidIds)
    .toArray();

  for (const entry of matches) {
    if (!map.has(entry.numistaId)) {
      map.set(entry.numistaId, []);
    }
    map.get(entry.numistaId).push(entry);
  }

  for (const variants of map.values()) {
    variants.sort(compareVariantsChronologically);
  }

  return map;
}

/**
 * Lit un référentiel API mis en cache dans `metadata` si son TTL n'est pas expiré.
 *
 * @param {string} cacheKey
 * @param {number} [ttlMs=DEFAULT_CACHE_TTL_MS]
 * @returns {Promise<any | null>}
 */
export async function getCachedReferenceData(
  cacheKey,
  ttlMs = DEFAULT_CACHE_TTL_MS,
) {
  try {
    const record = await nummusDb.metadata.get(`cache:${cacheKey}`);
    if (!record || !record.updatedAt) return null;
    if (Date.now() - record.updatedAt > ttlMs) return null;
    return record.data ?? null;
  } catch {
    return null;
  }
}

/**
 * Persiste un référentiel API dans `metadata` pour éviter de consommer
 * du quota API à chaque rechargement de la PWA.
 *
 * @param {string} cacheKey
 * @param {any} data
 */
export async function setCachedReferenceData(cacheKey, data) {
  try {
    await nummusDb.metadata.put({
      key: `cache:${cacheKey}`,
      data,
      updatedAt: Date.now(),
    });
  } catch {
    // Non bloquant si le stockage échoue
  }
}

/**
 * Mémorise les URLs d'images (miniatures et grand format) des types déjà
 * consultés via l'API afin de pouvoir les réafficher dans Collection hors-ligne.
 *
 * @param {Array<{
 *   numistaId: number,
 *   obverseThumbnail?: string,
 *   reverseThumbnail?: string,
 *   obversePicture?: string,
 *   reversePicture?: string
 * }>} entries
 */
export async function saveTypeMediaBatch(entries) {
  const validEntries = (entries ?? []).filter(
    (entry) =>
      Number.isSafeInteger(entry?.numistaId) &&
      entry.numistaId > 0 &&
      (entry.obverseThumbnail ||
        entry.reverseThumbnail ||
        entry.obversePicture ||
        entry.reversePicture),
  );

  if (validEntries.length === 0) return;

  try {
    const existingList = await nummusDb.typeMedia.bulkGet(
      validEntries.map((e) => e.numistaId),
    );
    const merged = validEntries.map((entry, idx) => {
      const prev = existingList[idx] ?? {};
      return {
        numistaId: entry.numistaId,
        obverseThumbnail: entry.obverseThumbnail || prev.obverseThumbnail || "",
        reverseThumbnail: entry.reverseThumbnail || prev.reverseThumbnail || "",
        obversePicture: entry.obversePicture || prev.obversePicture || "",
        reversePicture: entry.reversePicture || prev.reversePicture || "",
        updatedAt: Date.now(),
      };
    });
    await nummusDb.typeMedia.bulkPut(merged);
  } catch {
    // Non bloquant
  }
}

/**
 * Charge la table de correspondance des médias en cache (`Map<numistaId, media>`).
 *
 * @returns {Promise<Map<number, object>>}
 */
export async function getAllTypeMediaMap() {
  const map = new Map();
  try {
    const rows = await nummusDb.typeMedia.toArray();
    for (const row of rows) {
      map.set(row.numistaId, row);
    }
  } catch {
    // Non bloquant
  }
  return map;
}

/**
 * Supprime toutes les données de la collection locale et réinitialise les statistiques.
 */
export async function clearCollectionData() {
  await nummusDb.transaction(
    "rw",
    nummusDb.collection,
    nummusDb.metadata,
    async () => {
      await nummusDb.collection.clear();
      await nummusDb.metadata.delete(STATS_KEY);
    },
  );
}

/**
 * Demande au navigateur de marquer le stockage local (IndexedDB) comme persistant
 * afin de réduire le risque d'éviction automatique sur mobile (Android/iOS).
 *
 * @returns {Promise<boolean>} true si le stockage persistant est accordé, false sinon.
 */
export async function requestPersistentStorage() {
  try {
    if (typeof navigator === "undefined" || !navigator.storage?.persist) {
      return false;
    }
    return Boolean(await navigator.storage.persist());
  } catch {
    return false;
  }
}
