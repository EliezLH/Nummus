import { useCallback, useEffect, useState } from "react";
import {
  EMPTY_COLLECTION_STATS,
  getAllCollectionItems,
  getAllTypeMediaMap,
  getCollectionStats,
} from "../db/nummusDb";

/**
 * Hook React personnalisé chargeant l'intégralité de la collection locale,
 * ses métadonnées et le cache des images depuis IndexedDB.
 *
 * @param {number} [refreshTrigger=0] Compteur incrémenté après import/réinitialisation CSV
 * @param {number} [mediaRefreshTrigger=0] Compteur incrémenté lorsque de nouvelles images API sont mises en cache
 */
export function useCollection(refreshTrigger = 0, mediaRefreshTrigger = 0) {
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(EMPTY_COLLECTION_STATS);
  const [mediaMap, setMediaMap] = useState(() => new Map());
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [loadedItems, loadedStats, loadedMedia] = await Promise.all([
        getAllCollectionItems(),
        getCollectionStats(),
        getAllTypeMediaMap(),
      ]);
      setItems(loadedItems);
      setStats(loadedStats);
      setMediaMap(loadedMedia);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de lire la collection locale dans IndexedDB.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const reloadMediaOnly = useCallback(async () => {
    try {
      const loadedMedia = await getAllTypeMediaMap();
      setMediaMap(loadedMedia);
    } catch {
      // Non bloquant
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload, refreshTrigger]);

  useEffect(() => {
    if (mediaRefreshTrigger > 0) {
      reloadMediaOnly();
    }
  }, [mediaRefreshTrigger, reloadMediaOnly]);

  return {
    items,
    stats,
    mediaMap,
    isLoading,
    error,
    reload,
    reloadMediaOnly,
  };
}
