import { useEffect, useState } from "react";

/**
 * Hook personnalisé React permettant de suivre l'état de la connexion réseau
 * du navigateur en temps réel (`navigator.onLine`).
 *
 * @returns {boolean} `true` si l'appareil est connecté, `false` hors-ligne.
 */
export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Nettoyage des écouteurs lors du démontage du composant
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return isOnline;
}
