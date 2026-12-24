/**
 * Gestion du stockage local léger (`localStorage`) pour :
 * - la clé API Numista v3 (jamais stockée dans le code source)
 * - l'URL de proxy CORS optionnelle
 * - l'historique des 20 dernières recherches Numista
 */

const API_KEY_STORAGE_KEY = "nummus_api_key";
const PROXY_URL_STORAGE_KEY = "nummus_proxy_url";
const SEARCH_HISTORY_STORAGE_KEY = "nummus_search_history";
export const MAX_SEARCH_HISTORY_ITEMS = 20;

/**
 * Lit une chaîne depuis `localStorage` en gérant l'absence de `window` (tests Node).
 *
 * @param {string} key
 * @returns {string}
 */
function safeGetItem(key) {
  if (typeof window === "undefined" || !window.localStorage) return "";
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

/**
 * Écrit ou supprime une clé dans `localStorage`.
 *
 * @param {string} key
 * @param {string} value
 */
function safeSetItem(key, value) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const trimmed = String(value ?? "").trim();
    if (trimmed) {
      window.localStorage.setItem(key, trimmed);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore les erreurs de quota / mode privé strict
  }
}

export function getStoredApiKey() {
  return safeGetItem(API_KEY_STORAGE_KEY);
}

export function setStoredApiKey(apiKey) {
  safeSetItem(API_KEY_STORAGE_KEY, apiKey);
}

export function getStoredProxyUrl() {
  return safeGetItem(PROXY_URL_STORAGE_KEY);
}

export function setStoredProxyUrl(proxyUrl) {
  safeSetItem(PROXY_URL_STORAGE_KEY, proxyUrl);
}

/**
 * Lit l'historique des recherches sauvegardées en local.
 *
 * @returns {Array<{ id: string, label: string, criteria: object, createdAt: string }>}
 */
export function getSearchHistory() {
  const raw = safeGetItem(SEARCH_HISTORY_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Ajoute ou remonte une recherche dans l'historique (max 20 entrées).
 * Fonction pure exportée pour être testable unitairement.
 *
 * @param {Array<object>} currentHistory
 * @param {{ label: string, criteria: object }} entry
 * @returns {Array<object>}
 */
export function mergeSearchHistory(currentHistory, entry) {
  const signature = JSON.stringify(entry.criteria);
  const filtered = currentHistory.filter(
    (item) => JSON.stringify(item.criteria) !== signature,
  );

  const nextEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: entry.label,
    criteria: entry.criteria,
    createdAt: new Date().toISOString(),
  };

  return [nextEntry, ...filtered].slice(0, MAX_SEARCH_HISTORY_ITEMS);
}

/**
 * Enregistre une nouvelle recherche dans l'historique `localStorage`.
 *
 * @param {{ label: string, criteria: object }} entry
 * @returns {Array<object>} Nouvel historique complet
 */
export function saveSearchHistoryEntry(entry) {
  const updated = mergeSearchHistory(getSearchHistory(), entry);
  safeSetItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

/**
 * Efface complètement l'historique des recherches.
 */
export function clearSearchHistory() {
  safeSetItem(SEARCH_HISTORY_STORAGE_KEY, "");
}
