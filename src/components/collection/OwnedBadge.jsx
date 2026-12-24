import { CheckCircle2, MinusCircle } from "lucide-react";

/**
 * Badge indiquant si un objet numismatique fait partie de la collection locale.
 * Réutilisable dans l'onglet Collection (Étape 3), la fiche détaillée et
 * les résultats en ligne Numista (Étape 4).
 *
 * @param {object} props
 * @param {boolean} props.owned Indique si l'objet est possédé
 * @param {number} [props.count=1] Nombre d'exemplaires / variantes possédés
 * @param {boolean} [props.compact=false] Variante compacte pour les cartes mobiles
 */
export function OwnedBadge({ owned, count = 1, compact = false }) {
  if (!owned) {
    return (
      <span
        className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-bordure-claire bg-fond-secondaire font-medium text-texte-secondaire dark:border-bordure-sombre dark:bg-surface-sombre dark:text-texte-sombre-secondaire ${
          compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
        }`}
      >
        <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Non possédé</span>
      </span>
    );
  }

  const label = count > 1 ? `Possédé (x${count})` : "Possédé";

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-vert-validation font-semibold text-white dark:bg-vert-validation-clair dark:text-fond-sombre ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      }`}
    >
      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
