import { useEffect, useState } from "react";

/**
 * Hook React retournant une version « debounced » d'une valeur.
 * Attend `delay` millisecondes après la dernière modification avant de mettre à jour
 * la valeur retournée, évitant ainsi de relancer un filtrage sur 10 000 lignes à chaque frappe.
 *
 * @template T
 * @param {T} value Valeur source
 * @param {number} [delay=300] Délai en millisecondes (300 ms par défaut)
 * @returns {T} Valeur temporisée
 */
export function useDebouncedValue(value, delay = 300) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timerId = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    // Annule le minuteur précédent si `value` change avant la fin du délai
    return () => clearTimeout(timerId);
  }, [value, delay]);

  return debouncedValue;
}
