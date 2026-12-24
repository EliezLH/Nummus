import { useCallback, useEffect, useState } from "react";
import { EMPTY_COLLECTION_STATS, getCollectionStats } from "../db/nummusDb";

/**
 * Hook React personnalisé pour charger et rafraîchir les statistiques
 * de la collection locale stockées dans IndexedDB.
 */
export function useCollectionStats() {
  const [stats, setStats] = useState(EMPTY_COLLECTION_STATS);
  const [isLoading, setIsLoading] = useState(true);

  const refreshStats = useCallback(async () => {
    try {
      const nextStats = await getCollectionStats();
      setStats(nextStats);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  return { stats, isLoading, refreshStats };
}
