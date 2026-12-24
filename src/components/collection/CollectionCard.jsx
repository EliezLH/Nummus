import { useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { OwnedBadge } from "./OwnedBadge";

/**
 * Carte d'un type Numista regroupé dans la collection locale (100 % hors-ligne).
 * Affiche :
 * - Miniature en cache si le type a déjà été consulté via l'API, sinon icône neutre
 * - Titre (désignation) + badge vert « Possédé »
 * - Émetteur / Pays + numéro Numista (`N#`)
 * - Devise et quantité totale d'exemplaires possédés pour ce numéro
 *
 * @param {object} props
 * @param {object} props.item Entrée représentative du groupe (issue d'IndexedDB)
 * @param {number} [props.totalQuantity=1] Nombre total d'exemplaires possédés pour ce N#
 * @param {object} [props.cachedMedia] Miniatures éventuellement mises en cache lors d'une consultation API
 * @param {(item: object) => void} props.onSelect Callback lors du clic pour ouvrir la fiche détaillée
 */
export function CollectionCard({
  item,
  totalQuantity = 1,
  cachedMedia,
  onSelect,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const rawThumbnail =
    cachedMedia?.obverseThumbnail ||
    cachedMedia?.reverseThumbnail ||
    cachedMedia?.obversePicture ||
    cachedMedia?.reversePicture ||
    "";

  useEffect(() => {
    setImgFailed(false);
  }, [rawThumbnail]);

  const countryLabel =
    item.emetteur && item.emetteur !== item.pays
      ? `${item.pays} · ${item.emetteur}`
      : item.pays || item.emetteur || "Pays non précisé";

  const thumbnailUrl = !imgFailed && rawThumbnail;

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="group flex w-full items-start gap-3 rounded-xl border border-bordure-claire bg-fond-principal p-3.5 text-left transition-colors hover:border-bleu-france/50 hover:bg-fond-secondaire/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bleu-france dark:border-bordure-sombre dark:bg-fond-sombre dark:hover:border-bleu-france-clair/50 dark:hover:bg-surface-sombre/80 dark:focus-visible:outline-bleu-france-clair"
    >
      {/* Image en cache si disponible hors-ligne, sinon placeholder neutre */}
      {thumbnailUrl ? (
        <img
          src={thumbnailUrl}
          alt={item.designation || "Pièce"}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className="h-14 w-14 shrink-0 rounded-lg border border-bordure-claire bg-fond-secondaire object-contain p-0.5 dark:border-bordure-sombre dark:bg-surface-sombre"
        />
      ) : (
        <div
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-bordure-claire bg-fond-secondaire text-texte-secondaire dark:border-bordure-sombre dark:bg-surface-sombre dark:text-texte-sombre-secondaire"
          aria-hidden="true"
        >
          <Coins className="h-6 w-6" />
        </div>
      )}

      <div className="min-w-0 flex-1 space-y-1.5">
        {/* Ligne supérieure : Titre + badge Possédé */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold text-texte-principal group-hover:text-bleu-france dark:text-texte-sombre dark:group-hover:text-bleu-france-clair">
            {item.designation || "Objet sans désignation"}
          </h3>
          <OwnedBadge owned count={totalQuantity} compact />
        </div>

        {/* Émetteur / Pays & N# */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
          <span className="truncate font-medium text-texte-principal/85 dark:text-texte-sombre/85">
            {countryLabel}
          </span>
          {item.numistaId !== null && item.numistaId !== undefined && (
            <span className="rounded bg-bleu-france/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-bleu-france dark:bg-bleu-france-clair/15 dark:text-bleu-france-clair">
              N# {item.numistaId}
            </span>
          )}
        </div>

        {/* Devise et quantité totale uniquement */}
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
          {item.devise && (
            <span className="rounded-md bg-fond-secondaire px-2 py-0.5 dark:bg-surface-sombre">
              {item.devise}
            </span>
          )}
          <span className="rounded-md bg-fond-secondaire px-2 py-0.5 font-medium dark:bg-surface-sombre">
            Qté : {totalQuantity}
          </span>
        </div>
      </div>
    </button>
  );
}
