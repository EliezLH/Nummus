import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  KeyRound,
  Loader2,
  Search,
  SlidersHorizontal,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { ItemDetailModal } from "../components/detail/ItemDetailModal";
import { NumistaResultCard } from "../components/numista/NumistaResultCard";
import { getOwnedVariantsMapByIds } from "../db/nummusDb";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  getIssuers,
  getNumistaTypeDetails,
  getObjectTypes,
  NumistaApiError,
  searchNumistaCatalogue,
} from "../services/numistaApi";
import { countOwnedQuantity } from "../utils/collectionFilters";
import {
  clearSearchHistory,
  getSearchHistory,
  getStoredApiKey,
  getStoredProxyUrl,
  saveSearchHistoryEntry,
} from "../utils/storage";

const INITIAL_CRITERIA = {
  q: "",
  objectTypeId: "",
  issuerText: "",
  year: "",
  faceValue: "",
  reference: "",
  numistaNumber: "",
};

/**
 * Construit un libellé lisible pour l'historique des recherches.
 *
 * @param {typeof INITIAL_CRITERIA} criteria
 * @returns {string}
 */
function buildSearchLabel(criteria) {
  const parts = [];
  if (criteria.numistaNumber.trim()) {
    parts.push(`N# ${criteria.numistaNumber.trim().replace(/^N#\s*/i, "")}`);
  }
  if (criteria.q.trim()) parts.push(criteria.q.trim());
  if (criteria.faceValue.trim()) parts.push(criteria.faceValue.trim());
  if (criteria.issuerText.trim()) parts.push(criteria.issuerText.trim());
  if (criteria.year.trim()) parts.push(criteria.year.trim());
  if (criteria.reference.trim()) parts.push(criteria.reference.trim());
  return parts.join(" · ") || "Recherche Numista";
}

/**
 * Formate la date d'une recherche de l'historique.
 *
 * @param {string} isoDate
 * @returns {string}
 */
function formatHistoryDate(isoDate) {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/**
 * Écran 1 : Recherche Numista (En ligne via l'API v3).
 *
 * Améliorations intégrées :
 * - Conservation de l'état de recherche lors du changement d'onglet
 * - Synchronisation automatique avec la collection locale (`collectionVersion`) et la clé API (`settingsVersion`)
 * - Annulation des requêtes obsolètes via `AbortController`
 * - Autocomplétion des émetteurs via `GET /issuers?lang=fr` (cache persistant 7 jours)
 *
 * @param {object} props
 * @param {(tabId: string) => void} props.onNavigate Fonction de navigation vers un autre onglet
 * @param {number} [props.collectionVersion=0] Compteur incrémenté après import/reset CSV
 * @param {number} [props.settingsVersion=0] Compteur incrémenté après modification clé API/proxy
 * @param {() => void} [props.onMediaCached] Notifie CollectionPage lorsque de nouvelles images sont mises en cache
 */
export function NumistaSearchPage({
  onNavigate,
  collectionVersion = 0,
  settingsVersion = 0,
  onMediaCached,
}) {
  const isOnline = useOnlineStatus();
  const apiKey = useMemo(() => getStoredApiKey(), [settingsVersion]);
  const proxyUrl = useMemo(() => getStoredProxyUrl(), [settingsVersion]);

  const [criteria, setCriteria] = useState(INITIAL_CRITERIA);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Référentiels chargés depuis l'API (avec cache persistant IndexedDB)
  const [objectTypes, setObjectTypes] = useState([]);
  const [issuers, setIssuers] = useState([]);

  // État des résultats de recherche
  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState(null);

  // Croisement IndexedDB : Map<numistaId, Array<localVariant>>
  const [ownedMap, setOwnedMap] = useState(() => new Map());

  // Historique local
  const [history, setHistory] = useState(() => getSearchHistory());

  // Fiche détaillée enrichie
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedOwnedVariants, setSelectedOwnedVariants] = useState([]);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState("");

  // Contrôleurs d'annulation pour éviter les conditions de concurrence
  const searchAbortRef = useRef(null);
  const detailAbortRef = useRef(null);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      detailAbortRef.current?.abort();
    };
  }, []);

  // Charge les types d'objets principaux dès qu'une clé API et le réseau sont disponibles
  useEffect(() => {
    if (!apiKey || !isOnline) return;
    const controller = new AbortController();

    getObjectTypes({ apiKey, proxyUrl, signal: controller.signal })
      .then((list) => {
        const topLevel = list.filter((item) => !item.parent);
        setObjectTypes(topLevel.length > 0 ? topLevel : list);
      })
      .catch(() => {
        // Non bloquant : l'utilisateur peut toujours rechercher sur "Tout"
      });

    return () => controller.abort();
  }, [apiKey, proxyUrl, isOnline]);

  // Charge les émetteurs à l'ouverture des filtres avancés pour l'autocomplétion
  useEffect(() => {
    if (!filtersOpen || issuers.length > 0 || !apiKey || !isOnline) return;
    const controller = new AbortController();

    getIssuers({ apiKey, proxyUrl, signal: controller.signal })
      .then((list) => {
        setIssuers(list);
      })
      .catch(() => {
        // Non bloquant
      });

    return () => controller.abort();
  }, [filtersOpen, issuers.length, apiKey, proxyUrl, isOnline]);

  // Recroise les résultats affichés avec IndexedDB si la collection change dans Paramètres
  useEffect(() => {
    if (results.length === 0) return;
    let cancelled = false;

    getOwnedVariantsMapByIds(results.map((r) => r.id)).then((nextMap) => {
      if (cancelled) return;
      setOwnedMap(nextMap);
      if (selectedItem?.id) {
        setSelectedOwnedVariants(nextMap.get(selectedItem.id) ?? []);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [collectionVersion, results, selectedItem?.id]);

  /**
   * Croise une liste de résultats API avec IndexedDB en une requête indexée.
   */
  const enrichOwnedMap = useCallback(async (typeList) => {
    const ids = typeList.map((t) => t.id);
    return getOwnedVariantsMapByIds(ids);
  }, []);

  /**
   * Exécute une recherche Numista (nouvelle recherche ou page suivante).
   */
  const executeSearch = useCallback(
    async (searchCriteria, pageToLoad = 1) => {
      if (!isOnline) {
        setSearchError({
          type: "offline",
          message:
            "Vous êtes actuellement hors-ligne. Basculez vers « Ma Collection » pour consulter vos objets sans réseau.",
        });
        return;
      }

      if (!apiKey) {
        setSearchError({
          type: "missing_key",
          message:
            "Aucune clé API Numista configurée. Ajoutez votre clé personnelle dans les Paramètres pour rechercher en ligne.",
        });
        return;
      }

      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      const isFirstPage = pageToLoad === 1;
      if (isFirstPage) {
        setIsSearching(true);
        setSearchError(null);
      } else {
        setIsLoadingMore(true);
      }

      try {
        const response = await searchNumistaCatalogue(
          { ...searchCriteria, page: pageToLoad },
          { apiKey, proxyUrl, signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        const nextOwned = await enrichOwnedMap(response.types);
        if (controller.signal.aborted) return;

        onMediaCached?.();

        if (isFirstPage) {
          setResults(response.types);
          setTotalCount(response.count);
          setCurrentPage(1);
          setHasSearched(true);
          setOwnedMap(nextOwned);

          const updatedHistory = saveSearchHistoryEntry({
            label: buildSearchLabel(searchCriteria),
            criteria: { ...searchCriteria },
          });
          setHistory(updatedHistory);
        } else {
          setResults((prev) => [...prev, ...response.types]);
          setTotalCount(response.count);
          setCurrentPage(pageToLoad);
          setOwnedMap((prev) => {
            const merged = new Map(prev);
            nextOwned.forEach((val, key) => merged.set(key, val));
            return merged;
          });
        }
      } catch (err) {
        if (err?.name === "AbortError") return;

        const errorType =
          err instanceof NumistaApiError &&
          (err.code === "MISSING_KEY" || err.code === "UNAUTHORIZED")
            ? "missing_key"
            : err instanceof NumistaApiError && err.code === "NETWORK_ERROR"
              ? "network"
              : "api";

        setSearchError({
          type: errorType,
          message:
            err instanceof Error
              ? err.message
              : "Erreur inattendue lors de la recherche Numista.",
        });
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
          setIsLoadingMore(false);
        }
      }
    },
    [apiKey, proxyUrl, isOnline, enrichOwnedMap, onMediaCached],
  );

  const handleSubmit = (event) => {
    event.preventDefault();
    executeSearch(criteria, 1);
  };

  const handleClearResults = () => {
    searchAbortRef.current?.abort();
    setIsSearching(false);
    setIsLoadingMore(false);
    setResults([]);
    setTotalCount(0);
    setCurrentPage(1);
    setHasSearched(false);
    setSearchError(null);
    setOwnedMap(new Map());
  };

  const handleHistoryClick = (entry) => {
    const nextCriteria = { ...INITIAL_CRITERIA, ...entry.criteria };
    setCriteria(nextCriteria);
    executeSearch(nextCriteria, 1);
  };

  const handleClearHistory = () => {
    clearSearchHistory();
    setHistory([]);
  };

  /**
   * Ouvre la fiche détaillée et appelle `GET /types/{type_id}?lang=fr`
   * avec annulation automatique en cas de fermeture ou de nouveau clic.
   */
  const handleSelectResult = async (typeItem) => {
    detailAbortRef.current?.abort();
    const localVariants = ownedMap.get(typeItem.id) ?? [];
    setSelectedOwnedVariants(localVariants);
    setDetailsError("");

    if (typeItem._fullType) {
      setSelectedItem(typeItem._fullType);
      setIsLoadingDetails(false);
      return;
    }

    const controller = new AbortController();
    detailAbortRef.current = controller;

    setSelectedItem(typeItem);
    setIsLoadingDetails(true);

    try {
      const fullDetails = await getNumistaTypeDetails(typeItem.id, {
        apiKey,
        proxyUrl,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setSelectedItem(fullDetails);
        onMediaCached?.();
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setDetailsError(
        err instanceof Error
          ? err.message
          : "Impossible de charger tous les détails depuis l'API Numista.",
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingDetails(false);
      }
    }
  };

  const handleCloseModal = () => {
    detailAbortRef.current?.abort();
    setSelectedItem(null);
    setIsLoadingDetails(false);
    setDetailsError("");
  };

  const activeAdvancedCount = [
    criteria.objectTypeId,
    criteria.issuerText,
    criteria.year,
    criteria.faceValue,
    criteria.reference,
    criteria.numistaNumber,
  ].filter((v) => String(v).trim() !== "").length;

  const hasMoreResults = results.length < totalCount;
  const showHistory = !hasSearched && results.length === 0;

  return (
    <section aria-labelledby="numista-heading" className="space-y-4">
      {/* Alerte hors-ligne (Règle métier §6) */}
      {!isOnline && (
        <div
          role="alert"
          className="flex flex-col gap-2.5 rounded-xl border border-rouge-marianne/30 bg-rouge-marianne/10 p-4 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
        >
          <div className="flex items-start gap-2">
            <WifiOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-semibold">Mode hors-ligne détecté</p>
              <p className="mt-0.5 opacity-90">
                La recherche en ligne sur Numista nécessite une connexion
                Internet. Vous pouvez consulter votre collection locale sans
                réseau.
              </p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onNavigate("collection")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-bleu-france px-3 py-1.5 text-xs font-semibold text-white hover:bg-bleu-france-survol dark:bg-bleu-france-clair dark:text-fond-sombre"
            >
              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Basculer vers Ma Collection</span>
            </button>
          </div>
        </div>
      )}

      {/* Encart si aucune clé API n'est configurée (Règle métier §6) */}
      {isOnline && !apiKey && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-bleu-france/25 bg-bleu-france/5 p-4 text-xs dark:border-bleu-france-clair/30 dark:bg-bleu-france-clair/10">
          <div className="flex items-start gap-2">
            <KeyRound
              className="mt-0.5 h-4 w-4 shrink-0 text-bleu-france dark:text-bleu-france-clair"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold text-bleu-france dark:text-bleu-france-clair">
                Clé API Numista requise
              </p>
              <p className="mt-0.5 text-texte-secondaire dark:text-texte-sombre-secondaire">
                Renseignez votre clé API personnelle dans les Paramètres pour
                interroger le catalogue Numista en français.
              </p>
            </div>
          </div>
          <div>
            <button
              type="button"
              onClick={() => onNavigate("parametres")}
              className="inline-flex items-center rounded-lg bg-bleu-france px-3 py-1.5 text-xs font-semibold text-white hover:bg-bleu-france-survol dark:bg-bleu-france-clair dark:text-fond-sombre"
            >
              Configurer ma clé API
            </button>
          </div>
        </div>
      )}

      {/* Formulaire de recherche multi-critères */}
      <div className="rounded-xl border border-bordure-claire bg-fond-secondaire p-4 dark:border-bordure-sombre dark:bg-surface-sombre">
        <h2
          id="numista-heading"
          className="text-sm font-semibold text-texte-principal dark:text-texte-sombre"
        >
          Rechercher dans le catalogue Numista
        </h2>

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-texte-secondaire dark:text-texte-sombre-secondaire"
                aria-hidden="true"
              />
              <input
                type="search"
                value={criteria.q}
                onChange={(event) =>
                  setCriteria((prev) => ({ ...prev, q: event.target.value }))
                }
                placeholder="Recherche..."
                aria-label="Recherche Numista"
                className="w-full rounded-lg border border-bordure-claire bg-fond-principal py-2.5 pr-9 pl-9 text-sm text-texte-principal placeholder:text-texte-secondaire/70 focus:border-bleu-france focus:ring-2 focus:ring-bleu-france/20 focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair dark:focus:ring-bleu-france-clair/25"
              />
              {criteria.q && (
                <button
                  type="button"
                  onClick={() => setCriteria((prev) => ({ ...prev, q: "" }))}
                  aria-label="Effacer le texte de recherche"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-texte-secondaire hover:text-texte-principal dark:text-texte-sombre-secondaire dark:hover:text-texte-sombre"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-bleu-france px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-bleu-france-survol disabled:cursor-wait disabled:opacity-60 dark:bg-bleu-france-clair dark:text-fond-sombre dark:hover:opacity-90"
            >
              {isSearching && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>Chercher</span>
            </button>
          </div>

          {/* Barre filtres avancés / effacer résultats */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-bleu-france hover:underline dark:text-bleu-france-clair"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Filtres avancés
                {activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ""}
              </span>
              {filtersOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {(hasSearched || activeAdvancedCount > 0 || criteria.q) && (
              <button
                type="button"
                onClick={() => {
                  setCriteria(INITIAL_CRITERIA);
                  handleClearResults();
                }}
                className="text-xs font-medium text-rouge-marianne hover:underline dark:text-rouge-marianne-clair"
              >
                Tout effacer
              </button>
            )}
          </div>

          {filtersOpen && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-bordure-claire pt-3 sm:grid-cols-2 dark:border-bordure-sombre">
              <div className="space-y-1">
                <label
                  htmlFor="numista-object-type"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Type d&apos;objet
                </label>
                <select
                  id="numista-object-type"
                  value={criteria.objectTypeId}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      objectTypeId: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                >
                  <option value="">Tout (Pièces, Billets, Exonumia)</option>
                  {objectTypes.map((ot) => (
                    <option key={ot.id} value={String(ot.id)}>
                      {ot.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="numista-issuer"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Pays / Émetteur
                </label>
                <input
                  id="numista-issuer"
                  type="text"
                  list="numista-issuers-list"
                  value={criteria.issuerText}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      issuerText: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                />
                <datalist id="numista-issuers-list">
                  {issuers.map((iss) => (
                    <option key={iss.code} value={iss.name} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="numista-year"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Année (ou plage)
                </label>
                <input
                  id="numista-year"
                  type="text"
                  value={criteria.year}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      year: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="numista-face-value"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Valeur faciale
                </label>
                <input
                  id="numista-face-value"
                  type="text"
                  value={criteria.faceValue}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      faceValue: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="numista-number"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Numéro Numista (N#)
                </label>
                <input
                  id="numista-number"
                  type="text"
                  inputMode="numeric"
                  value={criteria.numistaNumber}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      numistaNumber: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="numista-reference"
                  className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                >
                  Référence catalogue
                </label>
                <input
                  id="numista-reference"
                  type="text"
                  value={criteria.reference}
                  onChange={(event) =>
                    setCriteria((prev) => ({
                      ...prev,
                      reference: event.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                />
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Erreur API / clé manquante / réseau */}
      {searchError && (
        <div
          role="alert"
          className="space-y-2.5 rounded-xl border border-rouge-marianne/30 bg-rouge-marianne/10 p-4 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
        >
          <div className="flex items-start gap-2">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{searchError.message}</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {(searchError.type === "missing_key" ||
              searchError.type === "network") && (
              <button
                type="button"
                onClick={() => onNavigate("parametres")}
                className="rounded-lg bg-bleu-france px-3 py-1.5 text-xs font-semibold text-white dark:bg-bleu-france-clair dark:text-fond-sombre"
              >
                Ouvrir les Paramètres
              </button>
            )}
            {(searchError.type === "offline" ||
              searchError.type === "network") && (
              <button
                type="button"
                onClick={() => onNavigate("collection")}
                className="rounded-lg border border-bleu-france px-3 py-1.5 text-xs font-semibold text-bleu-france dark:border-bleu-france-clair dark:text-bleu-france-clair"
              >
                Aller à Ma Collection
              </button>
            )}
          </div>
        </div>
      )}

      {/* Liste des résultats */}
      {hasSearched && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
            <span>
              <strong className="font-semibold text-texte-principal dark:text-texte-sombre">
                {totalCount.toLocaleString("fr-FR")}
              </strong>{" "}
              {totalCount > 1 ? "résultats sur Numista" : "résultat sur Numista"}
            </span>
            <button
              type="button"
              onClick={handleClearResults}
              className="font-medium text-bleu-france hover:underline dark:text-bleu-france-clair"
            >
              Retour à l&apos;historique
            </button>
          </div>

          {results.length === 0 ? (
            <div className="rounded-xl border border-dashed border-bordure-claire px-4 py-8 text-center dark:border-bordure-sombre">
              <p className="text-sm font-medium text-texte-principal dark:text-texte-sombre">
                Aucun objet trouvé sur Numista pour cette recherche
              </p>
              <p className="mt-1 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
                Essayez des mots-clés plus courts ou vérifiez les filtres
                avancés.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {results.map((typeItem) => {
                  const localVariants = ownedMap.get(typeItem.id) ?? [];
                  const ownedCount = countOwnedQuantity(localVariants);

                  return (
                    <NumistaResultCard
                      key={typeItem.id}
                      typeItem={typeItem}
                      ownedCount={ownedCount}
                      onSelect={handleSelectResult}
                    />
                  );
                })}
              </div>

              {hasMoreResults && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    disabled={isLoadingMore}
                    onClick={() => executeSearch(criteria, currentPage + 1)}
                    className="inline-flex items-center gap-2 rounded-lg border border-bleu-france px-4 py-2 text-xs font-semibold text-bleu-france transition-colors hover:bg-bleu-france hover:text-white disabled:opacity-60 dark:border-bleu-france-clair dark:text-bleu-france-clair dark:hover:bg-bleu-france-clair dark:hover:text-fond-sombre"
                  >
                    {isLoadingMore && (
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      Charger plus (
                      {(totalCount - results.length).toLocaleString("fr-FR")}{" "}
                      restants)
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Historique des recherches (affiché quand aucun résultat n'est à l'écran) */}
      {showHistory && (
        <div className="rounded-xl border border-bordure-claire bg-fond-principal p-4 dark:border-bordure-sombre dark:bg-fond-sombre">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-texte-secondaire dark:text-texte-sombre-secondaire">
              <Clock className="h-4 w-4" aria-hidden="true" />
              <span>Historique des recherches ({history.length})</span>
            </div>

            {history.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1 text-xs font-medium text-rouge-marianne hover:underline dark:text-rouge-marianne-clair"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Effacer</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="mt-2.5 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
              Pas encore de recherche dans l&apos;historique.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-bordure-claire dark:divide-bordure-sombre">
              {history.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => handleHistoryClick(entry)}
                    className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors hover:bg-fond-secondaire active:bg-bordure-claire/40 dark:hover:bg-surface-sombre dark:active:bg-bordure-sombre/50"
                  >
                    <span className="truncate text-xs font-medium text-texte-principal transition-colors group-hover:text-bleu-france dark:text-texte-sombre dark:group-hover:text-bleu-france-clair">
                      {entry.label}
                    </span>
                    <span className="shrink-0 text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
                      {formatHistoryDate(entry.createdAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Modale Fiche Détaillée enrichie + variantes locales */}
      <ItemDetailModal
        item={selectedItem}
        ownedVariants={selectedOwnedVariants}
        isLoadingDetails={isLoadingDetails}
        detailsError={detailsError}
        onClose={handleCloseModal}
      />
    </section>
  );
}
