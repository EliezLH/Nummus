import {
  getCachedReferenceData,
  saveTypeMediaBatch,
  setCachedReferenceData,
} from "../db/nummusDb.js";
import { normalizeSearchText } from "../utils/collectionFilters.js";

/**
 * Service client pour l'API REST Numista v3 (strictement conforme à swagger.yaml 3.36.4).
 *
 * Spécifications vérifiées dans swagger.yaml :
 * - Base URL : https://api.numista.com/v3
 * - Authentification : en-tête HTTP `Numista-API-Key`
 * - Langue forcée : paramètre query `lang=fr`
 * - Recherche : `GET /types` (requiert au moins un de `q`, `issuer`, `catalogue`, `date`, `year`)
 * - Fiche détaillée : `GET /types/{type_id}`
 * - Référentiels : `GET /object_types`, `GET /issuers`, `GET /catalogues`
 */

export const NUMISTA_API_BASE_URL = "https://api.numista.com/v3";
export const NUMISTA_DEFAULT_LANG = "fr";
export const NUMISTA_PAGE_SIZE = 25;

// Caches mémoire de session en complément du cache persistant IndexedDB (TTL 7 jours)
let cachedObjectTypes = null;
let cachedIssuers = null;
let cachedCatalogues = null;

/**
 * Réinitialise les caches mémoire du service API (utile lors des tests).
 */
export function clearNumistaMemoryCaches() {
  cachedObjectTypes = null;
  cachedIssuers = null;
  cachedCatalogues = null;
}

/**
 * Erreur typée pour remonter les statuts HTTP et causes réseau/CORS en français.
 */
export class NumistaApiError extends Error {
  /**
   * @param {string} message Message utilisateur explicite en français
   * @param {number} status Code HTTP (ou 0 en cas d'erreur réseau/CORS)
   * @param {string} [code] Code interne ("MISSING_KEY" | "UNAUTHORIZED" | "NOT_FOUND" | "RATE_LIMIT" | "BAD_REQUEST" | "NETWORK_ERROR")
   */
  constructor(message, status, code = "API_ERROR") {
    super(message);
    this.name = "NumistaApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Construit l'URL finale d'appel à l'API Numista en tenant compte
 * d'une éventuelle URL de proxy CORS saisie dans les Paramètres.
 *
 * @param {string} endpointPath Chemin commençant par `/` (ex. `/types`)
 * @param {Record<string, string | number | undefined | null>} [queryParams={}]
 * @param {string} [proxyUrl=""]
 * @returns {string}
 */
export function buildNumistaRequestUrl(
  endpointPath,
  queryParams = {},
  proxyUrl = "",
) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(queryParams)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      searchParams.set(key, String(value).trim());
    }
  }

  const queryString = searchParams.toString();
  const suffix = queryString ? `${endpointPath}?${queryString}` : endpointPath;
  const targetUrl = `${NUMISTA_API_BASE_URL}${suffix}`;

  const cleanProxy = String(proxyUrl ?? "").trim();
  if (!cleanProxy) {
    return targetUrl;
  }

  if (cleanProxy.includes("?") && cleanProxy.endsWith("=")) {
    return `${cleanProxy}${encodeURIComponent(targetUrl)}`;
  }

  return `${cleanProxy.replace(/\/+$/, "")}${suffix}`;
}

/**
 * Traduit une réponse HTTP d'erreur de l'API Numista en `NumistaApiError`.
 *
 * @param {number} status
 * @param {string} [apiErrorMessage]
 * @returns {NumistaApiError}
 */
export function mapHttpError(status, apiErrorMessage = "") {
  const detail = apiErrorMessage ? ` (${apiErrorMessage})` : "";

  switch (status) {
    case 400:
      return new NumistaApiError(
        `Paramètres de recherche invalides${detail}.`,
        400,
        "BAD_REQUEST",
      );
    case 401:
      return new NumistaApiError(
        `Clé API Numista invalide ou manquante${detail}. Vérifiez votre clé dans Paramètres.`,
        401,
        "UNAUTHORIZED",
      );
    case 404:
      return new NumistaApiError(
        `Objet introuvable sur Numista${detail}.`,
        404,
        "NOT_FOUND",
      );
    case 429:
      return new NumistaApiError(
        `Trop de requêtes simultanées ou quota mensuel atteint${detail}.`,
        429,
        "RATE_LIMIT",
      );
    default:
      return new NumistaApiError(
        `Erreur API Numista (HTTP ${status})${detail}.`,
        status,
        "API_ERROR",
      );
  }
}

/**
 * Exécute une requête GET authentifiée par `Numista-API-Key`.
 *
 * @template T
 * @param {string} endpointPath
 * @param {Record<string, string | number | undefined | null>} [queryParams]
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<T>}
 */
async function requestNumista(endpointPath, queryParams = {}, config = {}) {
  const apiKey = String(config.apiKey ?? "").trim();
  if (!apiKey) {
    throw new NumistaApiError(
      "Aucune clé API Numista configurée. Renseignez votre clé dans l'onglet Paramètres.",
      0,
      "MISSING_KEY",
    );
  }

  const url = buildNumistaRequestUrl(endpointPath, queryParams, config.proxyUrl);

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        "Numista-API-Key": apiKey,
        Accept: "application/json",
      },
      signal: config.signal,
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw err;
    }
    throw new NumistaApiError(
      "Impossible de joindre api.numista.com (hors-ligne ou restriction CORS). Vérifiez votre connexion ou configurez une URL de proxy dans Paramètres.",
      0,
      "NETWORK_ERROR",
    );
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw mapHttpError(response.status, body?.error_message);
  }

  return body;
}

/**
 * Extrait un entier pur si l'utilisateur saisit un numéro Numista ("5200" ou "N# 5200").
 *
 * @param {string} raw
 * @returns {number | null}
 */
export function parseDirectNumistaId(raw) {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = text.match(/^(?:N#\s*)?(\d+)$/i);
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Normalise la réponse de `GET /types/{type_id}` au même format de carte
 * que les éléments `types[]` de `GET /types`.
 *
 * @param {object} typeDetail
 * @returns {object}
 */
export function mapTypeDetailToSearchResult(typeDetail) {
  return {
    id: typeDetail.id,
    title: typeDetail.title,
    object_type:
      typeDetail.object_type ??
      (typeDetail.type ? { name: typeDetail.type } : undefined),
    issuer: typeDetail.issuer,
    min_year: typeDetail.min_year,
    max_year: typeDetail.max_year,
    obverse_thumbnail:
      typeDetail.obverse?.thumbnail || typeDetail.obverse?.picture || "",
    reverse_thumbnail:
      typeDetail.reverse?.thumbnail || typeDetail.reverse?.picture || "",
    _fullType: typeDetail,
  };
}

/**
 * Résout un texte d'émetteur saisi par l'utilisateur vers un code émetteur exact
 * (comparaison insensible aux accents et à la casse sur `code` ou `name`).
 * S'il n'existe pas de correspondance exacte unique, retourne `fallbackQuery`
 * plutôt que de deviner un sous-émetteur arbitraire.
 *
 * @param {string} issuerText
 * @param {Array<{ code: string, name: string }>} issuers
 * @returns {{ issuerCode?: string, fallbackQuery?: string }}
 */
export function resolveIssuerCode(issuerText, issuers = []) {
  const trimmed = String(issuerText ?? "").trim();
  if (!trimmed) return {};

  const normalizedInput = normalizeSearchText(trimmed);
  const exactMatches = issuers.filter(
    (iss) =>
      normalizeSearchText(iss.code) === normalizedInput ||
      normalizeSearchText(iss.name) === normalizedInput,
  );

  if (exactMatches.length === 1) {
    return { issuerCode: exactMatches[0].code };
  }

  // En cas d'homonymie exacte (ex. section parent vs entité), préfère un code identique
  const codeMatch = exactMatches.find(
    (iss) => normalizeSearchText(iss.code) === normalizedInput,
  );
  if (codeMatch) {
    return { issuerCode: codeMatch.code };
  }
  if (exactMatches.length > 0) {
    return { issuerCode: exactMatches[0].code };
  }

  return { fallbackQuery: trimmed };
}

/**
 * Résout une chaîne de référence catalogue (ex. "KM# 955" -> code "KM", number "955")
 * à l'aide de la liste `/catalogues` si elle a été chargée.
 *
 * @param {string} referenceText
 * @param {Array<{ id: number, code: string }>} catalogues
 * @returns {{ catalogue?: number, number?: string, fallbackQuery?: string }}
 */
export function resolveCatalogueReference(referenceText, catalogues = []) {
  const trimmed = String(referenceText ?? "").trim();
  if (!trimmed) return {};

  const match = trimmed.match(/^([A-Za-zÀ-ÿ0-9.-]+)\s*#?\s*(.+)$/);
  if (match && catalogues.length > 0) {
    const candidateCode = normalizeSearchText(match[1]);
    const numberPart = match[2].trim();
    const matchedCat = catalogues.find(
      (cat) => normalizeSearchText(cat.code) === candidateCode,
    );
    if (matchedCat && numberPart) {
      return {
        catalogue: matchedCat.id,
        number: numberPart,
      };
    }
  }

  return { fallbackQuery: trimmed };
}

/**
 * Récupère et met en cache persistant (IndexedDB + mémoire) la liste officielle
 * des types d'objets (`GET /object_types`).
 *
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<Array<{ id: number, name: string, parent?: { id: number, name: string } }>>}
 */
export async function getObjectTypes(config) {
  if (cachedObjectTypes) return cachedObjectTypes;

  const persisted = await getCachedReferenceData("object_types");
  if (Array.isArray(persisted) && persisted.length > 0) {
    cachedObjectTypes = persisted;
    return cachedObjectTypes;
  }

  const data = await requestNumista("/object_types", {}, config);
  cachedObjectTypes = Array.isArray(data?.object_types)
    ? data.object_types
    : [];
  if (cachedObjectTypes.length > 0) {
    await setCachedReferenceData("object_types", cachedObjectTypes);
  }
  return cachedObjectTypes;
}

/**
 * Récupère et met en cache persistant (IndexedDB + mémoire) la liste
 * des émetteurs en français (`GET /issuers?lang=fr`).
 *
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<Array<{ code: string, name: string }>>}
 */
export async function getIssuers(config) {
  if (cachedIssuers) return cachedIssuers;

  const persisted = await getCachedReferenceData("issuers_fr");
  if (Array.isArray(persisted) && persisted.length > 0) {
    cachedIssuers = persisted;
    return cachedIssuers;
  }

  const data = await requestNumista(
    "/issuers",
    { lang: NUMISTA_DEFAULT_LANG },
    config,
  );
  cachedIssuers = Array.isArray(data?.issuers) ? data.issuers : [];
  if (cachedIssuers.length > 0) {
    await setCachedReferenceData("issuers_fr", cachedIssuers);
  }
  return cachedIssuers;
}

/**
 * Récupère et met en cache persistant (IndexedDB + mémoire) la liste
 * des catalogues de référence (`GET /catalogues`).
 *
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<Array<{ id: number, code: string, title: string }>>}
 */
export async function getCatalogues(config) {
  if (cachedCatalogues) return cachedCatalogues;

  const persisted = await getCachedReferenceData("catalogues");
  if (Array.isArray(persisted) && persisted.length > 0) {
    cachedCatalogues = persisted;
    return cachedCatalogues;
  }

  const data = await requestNumista("/catalogues", {}, config);
  cachedCatalogues = Array.isArray(data?.catalogues) ? data.catalogues : [];
  if (cachedCatalogues.length > 0) {
    await setCachedReferenceData("catalogues", cachedCatalogues);
  }
  return cachedCatalogues;
}

/**
 * Recherche dans le catalogue Numista via :
 * - `GET /types/{type_id}?lang=fr` si un numéro `N#` direct est saisi ;
 * - `GET /types?lang=fr&...` sinon.
 * Enregistre aussi les URLs d'images obtenues pour un affichage hors-ligne ultérieur.
 *
 * @param {object} criteria
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<{ count: number, types: Array<object>, page: number }>}
 */
export async function searchNumistaCatalogue(criteria, config) {
  const directId = parseDirectNumistaId(criteria.numistaNumber);
  if (directId !== null) {
    const detail = await getNumistaTypeDetails(directId, config);
    return {
      count: 1,
      types: [mapTypeDetailToSearchResult(detail)],
      page: 1,
    };
  }

  let issuerCode;
  let issuerFallbackText = "";
  const rawIssuer = String(criteria.issuerText ?? "").trim();
  if (rawIssuer) {
    try {
      const issuers = await getIssuers(config);
      const resolvedIssuer = resolveIssuerCode(rawIssuer, issuers);
      issuerCode = resolvedIssuer.issuerCode;
      issuerFallbackText = resolvedIssuer.fallbackQuery ?? "";
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      issuerFallbackText = rawIssuer;
    }
  }

  let catalogueId;
  let catalogueNumber;
  let refFallbackText = "";
  const rawReference = String(criteria.reference ?? "").trim();
  if (rawReference) {
    try {
      const catalogues = await getCatalogues(config);
      const resolved = resolveCatalogueReference(rawReference, catalogues);
      catalogueId = resolved.catalogue;
      catalogueNumber = resolved.number;
      refFallbackText = resolved.fallbackQuery ?? "";
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      refFallbackText = rawReference;
    }
  }

  const combinedQueryParts = [
    String(criteria.q ?? "").trim(),
    String(criteria.faceValue ?? "").trim(),
    issuerFallbackText,
    refFallbackText,
  ].filter(Boolean);

  const q = combinedQueryParts.join(" ").trim();
  const year = String(criteria.year ?? "").trim();

  if (!q && !issuerCode && !catalogueId && !year) {
    throw new NumistaApiError(
      "Veuillez saisir au moins un mot-clé, un émetteur, une année, une référence ou un numéro N#.",
      400,
      "BAD_REQUEST",
    );
  }

  const page = criteria.page ?? 1;
  const count = criteria.count ?? NUMISTA_PAGE_SIZE;

  const data = await requestNumista(
    "/types",
    {
      lang: NUMISTA_DEFAULT_LANG,
      q: q || undefined,
      object_type: criteria.objectTypeId || undefined,
      issuer: issuerCode || undefined,
      catalogue: catalogueId || undefined,
      number: catalogueNumber || undefined,
      year: year || undefined,
      order: q ? "relevance" : "value",
      page,
      count,
    },
    config,
  );

  const types = Array.isArray(data?.types) ? data.types : [];

  // Mémorise les miniatures retournées pour l'affichage hors-ligne ultérieur
  await saveTypeMediaBatch(
    types.map((t) => ({
      numistaId: t.id,
      obverseThumbnail: t.obverse_thumbnail,
      reverseThumbnail: t.reverse_thumbnail,
    })),
  );

  return {
    count: Number(data?.count ?? 0),
    types,
    page,
  };
}

/**
 * Récupère la fiche détaillée complète d'un type (`GET /types/{type_id}?lang=fr`)
 * et mémorise ses images avers/revers pour une consultation hors-ligne ultérieure.
 *
 * @param {number} typeId
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<object>}
 */
export async function getNumistaTypeDetails(typeId, config) {
  const detail = await requestNumista(
    `/types/${typeId}`,
    { lang: NUMISTA_DEFAULT_LANG },
    config,
  );

  if (detail?.id) {
    await saveTypeMediaBatch([
      {
        numistaId: detail.id,
        obverseThumbnail: detail.obverse?.thumbnail,
        reverseThumbnail: detail.reverse?.thumbnail,
        obversePicture: detail.obverse?.picture,
        reversePicture: detail.reverse?.picture,
      },
    ]);
  }

  return detail;
}

/**
 * Teste la validité de la clé API via un appel léger (`GET /types?q=franc&count=1&lang=fr`).
 *
 * @param {{ apiKey: string, proxyUrl?: string, signal?: AbortSignal }} config
 * @returns {Promise<{ totalSampleCount: number }>}
 */
export async function testNumistaConnection(config) {
  const data = await requestNumista(
    "/types",
    {
      lang: NUMISTA_DEFAULT_LANG,
      q: "franc",
      count: 1,
      page: 1,
    },
    config,
  );
  return {
    totalSampleCount: Number(data?.count ?? 0),
  };
}
