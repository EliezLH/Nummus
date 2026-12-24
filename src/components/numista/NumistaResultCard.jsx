import { Coins } from "lucide-react";
import { OwnedBadge } from "../collection/OwnedBadge";

/**
 * Formate la plage d'années issue de l'API Numista (`min_year` / `max_year`).
 *
 * @param {number | undefined} minYear
 * @param {number | undefined} maxYear
 * @returns {string}
 */
function formatYearRange(minYear, maxYear) {
  if (minYear && maxYear) {
    return minYear === maxYear ? String(minYear) : `${minYear} – ${maxYear}`;
  }
  if (minYear) return `À partir de ${minYear}`;
  if (maxYear) return `Jusqu'à ${maxYear}`;
  return "";
}

/**
 * Carte d'un résultat retourné par l'API Numista (`GET /types`).
 * Affiche :
 * - Miniatures Avers / Revers (ou icône neutre si absentes)
 * - Titre complet et badge vert « Possédé » / « Possédé (xN) » si croisé avec IndexedDB
 * - Pays / Émetteur, plage d'années, type d'objet et numéro N#
 *
 * @param {object} props
 * @param {object} props.typeItem Élément issu de `types[]` de l'API Numista
 * @param {number} [props.ownedCount=0] Quantité totale possédée dans IndexedDB
 * @param {(typeItem: object) => void} props.onSelect Ouverture de la fiche détaillée enrichie
 */
export function NumistaResultCard({ typeItem, ownedCount = 0, onSelect }) {
  const isOwned = ownedCount > 0;
  const yearRange = formatYearRange(typeItem.min_year, typeItem.max_year);
  const issuerName = typeItem.issuer?.name || "Émetteur non précisé";

  return (
    <button
      type="button"
      onClick={() => onSelect(typeItem)}
      className={`group flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu-france dark:focus-visible:outline-bleu-france-clair ${
        isOwned
          ? "border-vert-validation/45 bg-vert-validation/[0.03] hover:border-vert-validation dark:border-vert-validation-clair/45 dark:bg-vert-validation-clair/[0.06] dark:hover:border-vert-validation-clair"
          : "border-bordure-claire bg-fond-principal hover:border-bleu-france/50 hover:bg-fond-secondaire/60 dark:border-bordure-sombre dark:bg-fond-sombre dark:hover:border-bleu-france-clair/50 dark:hover:bg-surface-sombre/80"
      }`}
    >
      {/* Miniatures Avers / Revers */}
      <div className="flex shrink-0 items-center gap-1">
        {typeItem.obverse_thumbnail || typeItem.reverse_thumbnail ? (
          <>
            {typeItem.obverse_thumbnail && (
              <img
                src={typeItem.obverse_thumbnail}
                alt={`${typeItem.title} — Avers`}
                loading="lazy"
                className="h-13 w-13 rounded-lg border border-bordure-claire bg-fond-secondaire object-contain p-0.5 dark:border-bordure-sombre dark:bg-surface-sombre"
              />
            )}
            {typeItem.reverse_thumbnail && (
              <img
                src={typeItem.reverse_thumbnail}
                alt={`${typeItem.title} — Revers`}
                loading="lazy"
                className="h-13 w-13 rounded-lg border border-bordure-claire bg-fond-secondaire object-contain p-0.5 dark:border-bordure-sombre dark:bg-surface-sombre"
              />
            )}
          </>
        ) : (
          <div
            className="flex h-13 w-13 items-center justify-center rounded-lg border border-bordure-claire bg-fond-secondaire text-texte-secondaire dark:border-bordure-sombre dark:bg-surface-sombre dark:text-texte-sombre-secondaire"
            aria-hidden="true"
          >
            <Coins className="h-6 w-6" />
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Titre + badge Possédé (affiché uniquement si possédé pour rester lisible) */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold text-texte-principal group-hover:text-bleu-france dark:text-texte-sombre dark:group-hover:text-bleu-france-clair">
            {typeItem.title}
          </h3>
          {isOwned && <OwnedBadge owned count={ownedCount} compact />}
        </div>

        {/* Émetteur + N# */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
          <span className="truncate font-medium text-texte-principal/85 dark:text-texte-sombre/85">
            {issuerName}
          </span>
          <span className="rounded bg-bleu-france/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-bleu-france dark:bg-bleu-france-clair/15 dark:text-bleu-france-clair">
            N# {typeItem.id}
          </span>
        </div>

        {/* Plage d'années + type d'objet */}
        {(yearRange || typeItem.object_type?.name) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
            {yearRange && (
              <span className="rounded-md bg-fond-secondaire px-2 py-0.5 font-medium dark:bg-surface-sombre">
                {yearRange}
              </span>
            )}
            {typeItem.object_type?.name && (
              <span className="rounded-md bg-fond-secondaire px-2 py-0.5 dark:bg-surface-sombre">
                {typeItem.object_type.name}
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}
