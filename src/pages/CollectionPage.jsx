import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Coins,
  Database,
  FilterX,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { CollectionCard } from "../components/collection/CollectionCard";
import { MultiSelectDropdown } from "../components/collection/MultiSelectDropdown";
import { ItemDetailModal } from "../components/detail/ItemDetailModal";
import { useCollection } from "../hooks/useCollection";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import {
  getNumistaTypeDetails,
  NumistaApiError,
} from "../services/numistaApi";
import {
  extractFilterOptions,
  filterCollectionItems,
  getVariantsByNumistaId,
  groupItemsByNumistaId,
  sanitizeSignedNumberInput,
} from "../utils/collectionFilters";
import { getStoredApiKey, getStoredProxyUrl } from "../utils/storage";

const PAGE_SIZE = 40;

const INITIAL_FILTERS = {
  pays: "",
  annee: "",
  valeurFaciale: "",
  types: [],
  numistaNumber: "",
};

/**
 * Écran 2 : Ma Collection (100 % Hors-ligne via IndexedDB / Dexie.js).
 *
 * - Recherche texte instantanée avec debounce 300 ms (désignation, pays, référence, N#)
 * - Filtres rapides : Pays, Année (saisie numérique signée), Valeur faciale (saisie numérique signée),
 *   Numéro Numista (N#) direct et Type (multi-sélection)
 * - Affichage progressif par tranches de 40 cartes regroupées par numéro Numista
 * - En ligne (si clé API configurée) : récupération progressive des images manquantes via `GET /types/{id}`
 * - Fiche détaillée modale regroupant toutes les variantes locales d'un même N#
 *
 * @param {object} props
 * @param {(tabId: string) => void} props.onNavigate Fonction de navigation vers un autre onglet
 * @param {boolean} [props.isActive=true] Indique si l'onglet Collection est actuellement affiché
 * @param {number} [props.collectionVersion=0] Compteur déclenchant un rechargement après import/reset
 * @param {number} [props.mediaVersion=0] Compteur déclenchant un rechargement du cache d'images
 * @param {number} [props.settingsVersion=0] Compteur déclenchant la relecture de la clé API/proxy
 */
export function CollectionPage({
  onNavigate,
  isActive = true,
  collectionVersion = 0,
  mediaVersion = 0,
  settingsVersion = 0,
}) {
  const isOnline = useOnlineStatus();
  const apiKey = useMemo(() => getStoredApiKey(), [settingsVersion]);
  const proxyUrl = useMemo(() => getStoredProxyUrl(), [settingsVersion]);

  const { items, stats, mediaMap, isLoading, error, reloadMediaOnly } =
    useCollection(collectionVersion, mediaVersion);

  const [searchText, setSearchText] = useState("");
  const debouncedQuery = useDebouncedValue(searchText, 300);

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const debouncedAnnee = useDebouncedValue(filters.annee, 300);
  const debouncedValeurFaciale = useDebouncedValue(filters.valeurFaciale, 300);
  const debouncedNumistaNumber = useDebouncedValue(filters.numistaNumber, 300);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedItem, setSelectedItem] = useState(null);

  // Mémorise les N# déjà tentés durant la session et l'état courant du cache média
  const attemptedMediaIdsRef = useRef(new Set());
  const mediaMapRef = useRef(mediaMap);
  mediaMapRef.current = mediaMap;

  useEffect(() => {
    attemptedMediaIdsRef.current.clear();
  }, [settingsVersion]);

  // Calcule les valeurs possibles pour les listes déroulantes (Pays, Type)
  const filterOptions = useMemo(() => extractFilterOptions(items), [items]);

  // Applique les filtres et la recherche texte temporisée (300 ms)
  const filteredItems = useMemo(
    () =>
      filterCollectionItems(items, {
        query: debouncedQuery,
        pays: filters.pays,
        annee: debouncedAnnee,
        valeurFaciale: debouncedValeurFaciale,
        types: filters.types,
        numistaNumber: debouncedNumistaNumber,
      }),
    [
      items,
      debouncedQuery,
      filters.pays,
      filters.types,
      debouncedAnnee,
      debouncedValeurFaciale,
      debouncedNumistaNumber,
    ],
  );

  // Regroupe les résultats par numéro Numista (une carte par N#)
  const groupedItems = useMemo(
    () => groupItemsByNumistaId(filteredItems),
    [filteredItems],
  );

  // Variantes locales partageant le même N# pour la fiche détaillée ouverte
  const selectedVariants = useMemo(
    () => getVariantsByNumistaId(items, selectedItem),
    [items, selectedItem],
  );

  const activeFilterCount = Object.values(filters).filter((val) =>
    Array.isArray(val) ? val.length > 0 : val !== "" && val !== "-",
  ).length;
  const hasAnyCriteria = Boolean(searchText.trim()) || activeFilterCount > 0;
  const displayedGroups = useMemo(
    () => groupedItems.slice(0, visibleCount),
    [groupedItems, visibleCount],
  );
  const hasMore = visibleCount < groupedItems.length;

  // Hydrate progressivement les images des cartes affichées via l'API Numista si connecté
  useEffect(() => {
    if (!isActive || !isOnline || !apiKey || isLoading) {
      return undefined;
    }

    const missingIds = displayedGroups
      .map((group) => group.representative.numistaId)
      .filter((id) => {
        if (!Number.isSafeInteger(id) || id <= 0) return false;
        if (attemptedMediaIdsRef.current.has(id)) return false;
        const cached = mediaMapRef.current.get(id);
        return !(
          cached?.obverseThumbnail ||
          cached?.reverseThumbnail ||
          cached?.obversePicture ||
          cached?.reversePicture
        );
      });

    if (missingIds.length === 0) {
      return undefined;
    }

    const controller = new AbortController();

    const hydrateVisibleImages = async () => {
      for (const id of missingIds) {
        if (controller.signal.aborted) break;
        attemptedMediaIdsRef.current.add(id);

        try {
          await getNumistaTypeDetails(id, {
            apiKey,
            proxyUrl,
            signal: controller.signal,
          });
          if (controller.signal.aborted) break;
          await reloadMediaOnly();
        } catch (err) {
          if (err?.name === "AbortError" || controller.signal.aborted) {
            break;
          }
          // Stoppe immédiatement la file en cas de clé invalide, quota atteint ou coupure réseau
          if (
            err instanceof NumistaApiError &&
            (err.status === 401 ||
              err.status === 429 ||
              err.code === "NETWORK_ERROR")
          ) {
            break;
          }
        }
      }
    };

    hydrateVisibleImages();

    return () => controller.abort();
  }, [
    isActive,
    isOnline,
    apiKey,
    proxyUrl,
    isLoading,
    displayedGroups,
    reloadMediaOnly,
  ]);

  const updateFilter = (key, value) => {
    setVisibleCount(PAGE_SIZE);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const resetAllFilters = () => {
    setSearchText("");
    setFilters(INITIAL_FILTERS);
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <section aria-labelledby="collection-heading" className="space-y-4">
      {/* Panneau de recherche et filtres hors-ligne */}
      <div className="rounded-xl border border-bordure-claire bg-fond-secondaire p-4 dark:border-bordure-sombre dark:bg-surface-sombre">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="collection-heading"
            className="text-sm font-semibold text-texte-principal dark:text-texte-sombre"
          >
            Rechercher dans la collection
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-fond-principal px-2.5 py-0.5 text-[11px] font-medium text-texte-secondaire ring-1 ring-bordure-claire dark:bg-fond-sombre dark:text-texte-sombre-secondaire dark:ring-bordure-sombre">
            <Database className="h-3 w-3" aria-hidden="true" />
            {stats.totalEntries.toLocaleString("fr-FR")} entrées
          </span>
        </div>

        {/* Barre de recherche texte (debounce 300 ms) */}
        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-texte-secondaire dark:text-texte-sombre-secondaire"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchText}
            disabled={items.length === 0}
            onChange={(event) => {
              setVisibleCount(PAGE_SIZE);
              setSearchText(event.target.value);
            }}
            placeholder="Recherche..."
            aria-label="Rechercher dans ma collection"
            className="w-full rounded-lg border border-bordure-claire bg-fond-principal py-2.5 pr-9 pl-9 text-sm text-texte-principal placeholder:text-texte-secondaire/70 focus:border-bleu-france focus:ring-2 focus:ring-bleu-france/20 focus:outline-none disabled:opacity-60 dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair dark:focus:ring-bleu-france-clair/25"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText("");
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Effacer la recherche"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-texte-secondaire hover:text-texte-principal dark:text-texte-sombre-secondaire dark:hover:text-texte-sombre"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Ligne de contrôle des filtres rapides */}
        {items.length > 0 && (
          <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-bleu-france hover:underline dark:text-bleu-france-clair"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Filtres rapides
                    {activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                  </span>
                  {filtersOpen ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {hasAnyCriteria && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rouge-marianne hover:underline dark:text-rouge-marianne-clair"
                  >
                    <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                )}
              </div>

              {filtersOpen && (
                <div className="mt-3 grid grid-cols-1 gap-2.5 border-t border-bordure-claire pt-3 sm:grid-cols-2 dark:border-bordure-sombre">
                  {/* Pays */}
                  <div className="space-y-1">
                    <label
                      htmlFor="filter-pays"
                      className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                    >
                      Pays
                    </label>
                    <select
                      id="filter-pays"
                      value={filters.pays}
                      onChange={(event) =>
                        updateFilter("pays", event.target.value)
                      }
                      className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                    >
                      <option value="">Tous ({filterOptions.pays.length})</option>
                      {filterOptions.pays.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Année (saisie numérique avec "-" autorisé uniquement au début) */}
                  <div className="space-y-1">
                    <label
                      htmlFor="filter-annee"
                      className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                    >
                      Année
                    </label>
                    <input
                      id="filter-annee"
                      type="text"
                      inputMode="text"
                      pattern="-?[0-9]*"
                      value={filters.annee}
                      onChange={(event) =>
                        updateFilter(
                          "annee",
                          sanitizeSignedNumberInput(event.target.value),
                        )
                      }
                      className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                    />
                  </div>

                  {/* Valeur faciale (saisie numérique avec "-" autorisé uniquement au début) */}
                  <div className="space-y-1">
                    <label
                      htmlFor="filter-valeurFaciale"
                      className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                    >
                      Valeur faciale
                    </label>
                    <input
                      id="filter-valeurFaciale"
                      type="text"
                      inputMode="text"
                      pattern="-?[0-9]*"
                      value={filters.valeurFaciale}
                      onChange={(event) =>
                        updateFilter(
                          "valeurFaciale",
                          sanitizeSignedNumberInput(event.target.value),
                        )
                      }
                      className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                    />
                  </div>

                  {/* Numéro Numista (N#) */}
                  <div className="space-y-1">
                    <label
                      htmlFor="collection-numista-number"
                      className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
                    >
                      Numéro Numista (N#)
                    </label>
                    <input
                      id="collection-numista-number"
                      type="text"
                      inputMode="numeric"
                      value={filters.numistaNumber}
                      onChange={(event) =>
                        updateFilter("numistaNumber", event.target.value)
                      }
                      className="w-full rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
                    />
                  </div>

                  {/* Type (sélection multiple par menu déroulant avec cases à cocher) */}
                  <MultiSelectDropdown
                    id="filter-type"
                    label="Type"
                    options={filterOptions.types}
                    selectedValues={filters.types}
                    onChange={(nextTypes) => updateFilter("types", nextTypes)}
                  />
                </div>
              )}
            </div>
          )}
      </div>

      {/* Contenu principal : chargement, erreur, vide ou liste filtrée */}
      {isLoading ? (
        <div className="rounded-xl border border-bordure-claire p-6 text-center text-xs text-texte-secondaire dark:border-bordure-sombre dark:text-texte-sombre-secondaire">
          Chargement de la collection depuis IndexedDB…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-xl border border-rouge-marianne/30 bg-rouge-marianne/10 p-4 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
        >
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-bordure-claire px-5 py-10 text-center dark:border-bordure-sombre">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-bleu-france/10 text-bleu-france dark:bg-bleu-france-clair/15 dark:text-bleu-france-clair">
            <Coins className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-texte-principal dark:text-texte-sombre">
            Aucune collection importée pour l&apos;instant
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-texte-secondaire dark:text-texte-sombre-secondaire">
            Importez votre export CSV Numista dans les Paramètres pour consulter
            vos pièces, billets et exonumia 100 % hors-ligne.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("parametres")}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-bleu-france px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-bleu-france-survol dark:bg-bleu-france-clair dark:text-fond-sombre"
          >
            <span>Ouvrir les Paramètres</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Compteur de résultats */}
          <div className="px-1 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
            <span>
              <strong className="font-semibold text-texte-principal dark:text-texte-sombre">
                {groupedItems.length.toLocaleString("fr-FR")}
              </strong>{" "}
              {groupedItems.length > 1
                ? "résultats dans la collection"
                : "résultat dans la collection"}
            </span>
          </div>

          {groupedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-bordure-claire px-4 py-8 text-center dark:border-bordure-sombre">
              <p className="text-sm font-medium text-texte-principal dark:text-texte-sombre">
                Aucun objet ne correspond à vos critères
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-bleu-france px-3 py-1.5 text-xs font-semibold text-bleu-france hover:bg-bleu-france hover:text-white dark:border-bleu-france-clair dark:text-bleu-france-clair dark:hover:bg-bleu-france-clair dark:hover:text-fond-sombre"
              >
                <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Effacer les filtres</span>
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2.5">
                {displayedGroups.map((group) => (
                  <CollectionCard
                    key={group.groupKey}
                    item={group.representative}
                    totalQuantity={group.totalQuantity}
                    cachedMedia={mediaMap.get(group.representative.numistaId)}
                    onSelect={setSelectedItem}
                  />
                ))}
              </div>

              {hasMore && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="inline-flex items-center justify-center rounded-lg border border-bleu-france px-4 py-2 text-xs font-semibold text-bleu-france transition-colors hover:bg-bleu-france hover:text-white dark:border-bleu-france-clair dark:text-bleu-france-clair dark:hover:bg-bleu-france-clair dark:hover:text-fond-sombre"
                  >
                    Afficher plus (
                    {(groupedItems.length - displayedGroups.length).toLocaleString(
                      "fr-FR",
                    )}{" "}
                    restants)
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Modale Fiche Détaillée */}
      <ItemDetailModal
        item={selectedItem}
        ownedVariants={selectedVariants}
        cachedMedia={
          selectedItem?.numistaId
            ? mediaMap.get(selectedItem.numistaId)
            : undefined
        }
        onClose={() => setSelectedItem(null)}
      />
    </section>
  );
}
