import { useEffect } from "react";
import { Coins, ExternalLink, ImageOff, Loader2, X } from "lucide-react";
import { countOwnedQuantity } from "../../utils/collectionFilters";
import { normalizeHeaderLabel } from "../../utils/csvParser";
import { OwnedBadge } from "../collection/OwnedBadge";

/**
 * Recherche une valeur dans `colonnesBrutes` à partir de noms de colonnes candidats
 * (repli pour d'éventuels anciens imports stockés avant l'étalonnage 46 colonnes).
 *
 * @param {Record<string, string> | undefined} rawColumns
 * @param {string[]} candidates
 * @returns {string}
 */
function pickRawColumn(rawColumns, candidates) {
  if (!rawColumns) return "";
  const entries = Object.entries(rawColumns);
  for (const candidate of candidates) {
    const target = normalizeHeaderLabel(candidate);
    const match = entries.find(
      ([key, value]) =>
        normalizeHeaderLabel(key) === target && String(value ?? "").trim() !== "",
    );
    if (match) {
      return String(match[1]).trim();
    }
  }
  return "";
}

/**
 * Convertit proprement le HTML brut du champ `comments` de l'API Numista
 * en texte lisible sans jamais injecter de HTML non maîtrisé dans le DOM.
 *
 * @param {string | undefined} rawHtml
 * @returns {string}
 */
export function sanitizeCommentsToText(rawHtml) {
  if (!rawHtml) return "";
  return String(rawHtml)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/**
 * Construit l'URL officielle Numista pour l'objet (en français).
 *
 * @param {number | null | undefined} numistaId
 * @param {string | undefined} apiUrl
 * @returns {string | null}
 */
function buildNumistaWebUrl(numistaId, apiUrl) {
  if (apiUrl) return apiUrl;
  if (Number.isFinite(numistaId)) {
    return `https://fr.numista.com/${numistaId}`;
  }
  return null;
}

/**
 * Formate les dimensions catalogue en privilégiant l'API puis le CSV calibré.
 */
function formatCatalogueDimensions(item, rawCols) {
  if (item.size !== undefined) {
    return `${item.size}${item.size2 ? ` × ${item.size2}` : ""} mm`;
  }
  const diam = item.diametre || pickRawColumn(rawCols, ["diametre"]);
  const longueur = item.longueur || pickRawColumn(rawCols, ["longueur"]);
  const largeur = item.largeur || pickRawColumn(rawCols, ["largeur"]);

  if (diam) return `${diam} mm`;
  if (longueur && largeur) return `${longueur} × ${largeur} mm`;
  if (longueur) return `${longueur} mm`;
  if (largeur) return `${largeur} mm`;
  return "";
}

/**
 * Fiche Détaillée d'un objet numismatique (modale responsive mobile-first).
 *
 * Organisation du corps en ordre croissant d'importance (du complémentaire vers l'essentiel) :
 * 0. En-tête identitaire (Avers/Revers, Titre, Émetteur, N#, Badge Possédé)
 * 1. Contexte, démonétisation, mots-clés et commentaires catalogue
 * 2. Descriptions iconographiques (Avers / Revers / Tranche / Filigrane)
 * 3. Caractéristiques techniques (du détail physique vers la valeur faciale)
 * 4. Dans ma collection (toutes les colonnes locales de chaque variante possédée,
 *    du détail slab/traçabilité vers l'état, l'atelier, l'année et la quantité)
 * 5. Action externe « Voir sur Numista »
 *
 * @param {object} props
 * @param {object | null} props.item Entrée sélectionnée (locale ou issue de l'API)
 * @param {Array<object>} [props.ownedVariants=[]] Toutes les variantes locales pour ce `numistaId`
 * @param {object} [props.cachedMedia] Images éventuellement mises en cache pour l'affichage hors-ligne
 * @param {boolean} [props.isLoadingDetails=false] Indique si la fiche API complète est en cours de chargement
 * @param {string} [props.detailsError=""] Message d'erreur éventuel lors de l'enrichissement API
 * @param {() => void} props.onClose Fermeture de la modale
 */
export function ItemDetailModal({
  item,
  ownedVariants = [],
  cachedMedia,
  isLoadingDetails = false,
  detailsError = "",
  onClose,
}) {
  useEffect(() => {
    if (!item) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const isOwned = ownedVariants.length > 0;
  const totalOwnedCount = countOwnedQuantity(ownedVariants);
  const rawCols = item.colonnesBrutes;

  const title = item.title || item.designation || "Objet sans désignation";
  const issuerName =
    item.issuer?.name ||
    (item.emetteur && item.emetteur !== item.pays
      ? `${item.pays} — ${item.emetteur}`
      : item.pays || item.emetteur || "Pays / Émetteur non précisé");
  const authorityHeader =
    item.autoriteEmettrice || pickRawColumn(rawCols, ["autorite emettrice"]);

  const numistaId = item.numistaId ?? item.id ?? null;
  const numistaUrl = buildNumistaWebUrl(numistaId, item.url);

  const obverseImg =
    item.obverse?.picture ||
    item.obverse_thumbnail ||
    cachedMedia?.obversePicture ||
    cachedMedia?.obverseThumbnail ||
    null;
  const reverseImg =
    item.reverse?.picture ||
    item.reverse_thumbnail ||
    cachedMedia?.reversePicture ||
    cachedMedia?.reverseThumbnail ||
    null;

  // 1. Contexte, démonétisation et commentaires catalogue (niveau 1)
  const sanitizedComments = sanitizeCommentsToText(item.comments);
  const demonetizationLabel =
    item.demonetization !== undefined
      ? item.demonetization.is_demonetized
        ? `Démonétisée${item.demonetization.demonetization_date ? ` (${item.demonetization.demonetization_date})` : ""}`
        : "Cours légal / Non démonétisée"
      : "";
  const contextEntries = [
    { label: "Série", value: item.series },
    { label: "Thème commémoré", value: item.commemorated_topic },
    { label: "Statut monétaire", value: demonetizationLabel },
    {
      label: "Mots-clés",
      value: Array.isArray(item.tags) ? item.tags.join(", ") : "",
    },
  ].filter((entry) => String(entry.value ?? "").trim() !== "");

  // 2. Descriptions iconographiques (niveau 2)
  const coinSides = [
    { key: "obverse", title: "Avers", data: item.obverse },
    { key: "reverse", title: "Revers", data: item.reverse },
    { key: "edge", title: "Tranche", data: item.edge },
    { key: "watermark", title: "Filigrane", data: item.watermark },
  ]
    .map((side) => {
      if (!side.data) return null;
      const fields = [
        { label: "Description", value: side.data.description },
        { label: "Inscription / Légende", value: side.data.lettering },
        { label: "Légende complète", value: side.data.unabridged_legend },
        { label: "Traduction", value: side.data.lettering_translation },
        {
          label: "Écritures",
          value: Array.isArray(side.data.lettering_scripts)
            ? side.data.lettering_scripts
                .map((s) => s.name)
                .filter(Boolean)
                .join(", ")
            : "",
        },
        {
          label: "Graveurs",
          value: Array.isArray(side.data.engravers)
            ? side.data.engravers.filter(Boolean).join(", ")
            : "",
        },
        {
          label: "Dessinateurs",
          value: Array.isArray(side.data.designers)
            ? side.data.designers.filter(Boolean).join(", ")
            : "",
        },
      ].filter((f) => String(f.value ?? "").trim() !== "");

      if (fields.length === 0) return null;
      return { ...side, fields };
    })
    .filter(Boolean);

  // 3. Caractéristiques techniques en ordre croissant d'importance (niveau 3)
  const thicknessValue =
    item.thickness !== undefined
      ? `${item.thickness} mm`
      : item.epaisseur || pickRawColumn(rawCols, ["epaisseur"])
        ? `${item.epaisseur || pickRawColumn(rawCols, ["epaisseur"])} mm`
        : "";

  const technicalSpecs = [
    { label: "Forme", value: item.shape || item.forme || pickRawColumn(rawCols, ["forme"]) },
    { label: "Épaisseur", value: thicknessValue },
    { label: "Diamètre / Dimensions", value: formatCatalogueDimensions(item, rawCols) },
    { label: "Orientation", value: item.orientation || item.orientation_catalogue },
    { label: "Technique", value: item.technique?.text || "" },
    {
      label: "Ateliers (catalogue)",
      value: Array.isArray(item.mints)
        ? item.mints.map((m) => m.name).filter(Boolean).join(", ")
        : "",
    },
    {
      label: "Imprimeurs",
      value: Array.isArray(item.printers)
        ? item.printers.map((p) => p.name).filter(Boolean).join(", ")
        : "",
    },
    { label: "Type / Catégorie", value: item.object_type?.name || item.type },
    {
      label: "Références catalogue",
      value: Array.isArray(item.references)
        ? item.references
            .map((ref) =>
              `${ref.catalogue?.code ?? ""} ${ref.number ?? ""}`.trim(),
            )
            .filter(Boolean)
            .join(", ")
        : item.reference,
    },
    { label: "Composition", value: item.composition?.text || item.composition },
    {
      label: "Poids (catalogue)",
      value:
        item.weight !== undefined
          ? `${item.weight} g`
          : item.poids_catalogue
            ? `${item.poids_catalogue} g`
            : "",
    },
    {
      label: "Années de frappe",
      value:
        item.min_year && item.max_year
          ? item.min_year === item.max_year
            ? String(item.min_year)
            : `${item.min_year} – ${item.max_year}`
          : item.annees || item.annee || item.anneeGregorienne,
    },
    {
      label: "Autorité émettrice",
      value: Array.isArray(item.ruler)
        ? item.ruler.map((r) => r.name).filter(Boolean).join(", ")
        : authorityHeader,
    },
    {
      label: "Devise",
      value: item.value?.currency?.full_name || item.value?.currency?.name || item.devise,
    },
    { label: "Valeur faciale", value: item.value?.text || item.valeurFaciale },
  ].filter(
    (spec) =>
      spec.value !== undefined &&
      spec.value !== null &&
      String(spec.value).trim() !== "",
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-bordure-claire bg-fond-principal shadow-xl sm:rounded-2xl dark:border-bordure-sombre dark:bg-fond-sombre"
      >
        {/* Barre supérieure fixe de la modale */}
        <div className="flex items-center justify-between gap-3 border-b border-bordure-claire px-4 py-3 dark:border-bordure-sombre">
          <div className="flex items-center gap-2">
            {numistaId !== null && (
              <span className="rounded bg-bleu-france/10 px-2 py-0.5 font-mono text-xs font-bold text-bleu-france dark:bg-bleu-france-clair/15 dark:text-bleu-france-clair">
                N# {numistaId}
              </span>
            )}
            <OwnedBadge owned={isOwned} count={totalOwnedCount} />
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fiche détaillée"
            className="rounded-lg p-1.5 text-texte-secondaire transition-colors hover:bg-fond-secondaire hover:text-texte-principal dark:text-texte-sombre-secondaire dark:hover:bg-surface-sombre dark:hover:text-texte-sombre"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Contenu défilable */}
        <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
          {/* 0. En-tête identitaire */}
          <header className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Avers", src: obverseImg },
                { label: "Revers", src: reverseImg },
              ].map((side) => (
                <div
                  key={side.label}
                  className="flex aspect-[4/3] flex-col items-center justify-center overflow-hidden rounded-xl border border-bordure-claire bg-fond-secondaire p-2 dark:border-bordure-sombre dark:bg-surface-sombre"
                >
                  {side.src ? (
                    <img
                      src={side.src}
                      alt={`${title} — ${side.label}`}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-center text-texte-secondaire dark:text-texte-sombre-secondaire">
                      {side.label === "Avers" ? (
                        <Coins className="h-7 w-7 opacity-60" aria-hidden="true" />
                      ) : (
                        <ImageOff className="h-6 w-6 opacity-60" aria-hidden="true" />
                      )}
                      <span className="text-[11px] font-medium">
                        {side.label} (hors-ligne)
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div>
              <h2
                id="detail-modal-title"
                className="text-base font-bold leading-snug text-texte-principal dark:text-texte-sombre"
              >
                {title}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-texte-secondaire dark:text-texte-sombre-secondaire">
                {issuerName}
                {authorityHeader && !issuerName.includes(authorityHeader)
                  ? ` · ${authorityHeader}`
                  : ""}
              </p>
            </div>
          </header>

          {isLoadingDetails && (
            <div className="flex items-center gap-2 rounded-lg border border-bleu-france/25 bg-bleu-france/5 px-3 py-2 text-xs text-bleu-france dark:border-bleu-france-clair/30 dark:bg-bleu-france-clair/10 dark:text-bleu-france-clair">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Chargement de la fiche détaillée Numista…</span>
            </div>
          )}

          {detailsError && (
            <div
              role="alert"
              className="rounded-lg border border-rouge-marianne/30 bg-rouge-marianne/10 px-3 py-2 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
            >
              {detailsError}
            </div>
          )}

          {/* 1. Niveau 1 : Contexte, statut monétaire & commentaires catalogue */}
          {(contextEntries.length > 0 || sanitizedComments) && (
            <section aria-labelledby="context-heading" className="space-y-2.5">
              <h3
                id="context-heading"
                className="text-xs font-bold uppercase tracking-wide text-texte-secondaire dark:text-texte-sombre-secondaire"
              >
                Contexte &amp; Informations complémentaires
              </h3>

              {contextEntries.length > 0 && (
                <dl className="grid grid-cols-1 gap-2 rounded-xl border border-bordure-claire bg-fond-secondaire p-3 text-xs sm:grid-cols-2 dark:border-bordure-sombre dark:bg-surface-sombre">
                  {contextEntries.map((entry) => (
                    <div key={entry.label}>
                      <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
                        {entry.label}
                      </dt>
                      <dd className="font-medium text-texte-principal dark:text-texte-sombre">
                        {entry.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {sanitizedComments && (
                <div className="rounded-xl border border-bordure-claire bg-fond-secondaire p-3 text-xs leading-relaxed whitespace-pre-line text-texte-principal dark:border-bordure-sombre dark:bg-surface-sombre dark:text-texte-sombre">
                  <p className="mb-1 text-[11px] font-semibold text-texte-secondaire dark:text-texte-sombre-secondaire">
                    Notes du catalogue Numista
                  </p>
                  {sanitizedComments}
                </div>
              )}
            </section>
          )}

          {/* 2. Niveau 2 : Descriptions Avers / Revers / Tranche / Filigrane */}
          {coinSides.length > 0 && (
            <section aria-labelledby="sides-heading" className="space-y-2.5">
              <h3
                id="sides-heading"
                className="text-xs font-bold uppercase tracking-wide text-texte-secondaire dark:text-texte-sombre-secondaire"
              >
                Descriptions iconographiques
              </h3>

              <div className="space-y-2.5">
                {coinSides.map((side) => (
                  <div
                    key={side.key}
                    className="rounded-xl border border-bordure-claire bg-fond-secondaire p-3 text-xs dark:border-bordure-sombre dark:bg-surface-sombre"
                  >
                    <h4 className="mb-1.5 font-semibold text-texte-principal dark:text-texte-sombre">
                      {side.title}
                    </h4>
                    <dl className="space-y-1.5">
                      {side.fields.map((field) => (
                        <div key={field.label}>
                          <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
                            {field.label}
                          </dt>
                          <dd className="whitespace-pre-line text-texte-principal dark:text-texte-sombre">
                            {field.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Niveau 3 : Caractéristiques techniques (du détail vers l'essentiel) */}
          {technicalSpecs.length > 0 && (
            <section aria-labelledby="tech-specs-heading" className="space-y-2.5">
              <h3
                id="tech-specs-heading"
                className="text-xs font-bold uppercase tracking-wide text-bleu-france dark:text-bleu-france-clair"
              >
                Caractéristiques techniques
              </h3>

              <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-bordure-claire bg-fond-secondaire p-3 text-xs dark:border-bordure-sombre dark:bg-surface-sombre">
                {technicalSpecs.map((spec) => (
                  <div key={spec.label}>
                    <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
                      {spec.label}
                    </dt>
                    <dd className="font-medium text-texte-principal dark:text-texte-sombre">
                      {spec.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {/* 4. Niveau 4 (le plus important) : Dans ma collection */}
          {isOwned && (
            <section aria-labelledby="owned-variants-heading" className="space-y-2.5">
              <h3
                id="owned-variants-heading"
                className="text-xs font-bold uppercase tracking-wide text-vert-validation dark:text-vert-validation-clair"
              >
                Dans ma collection ({ownedVariants.length}{" "}
                {ownedVariants.length > 1 ? "variantes / lignes" : "entrée"})
              </h3>

              <div className="space-y-2.5">
                {ownedVariants.map((variant, index) => {
                  // Ordre croissant d'importance au sein de chaque exemplaire :
                  // grading/slab -> traçabilité -> mesures -> rangement/prix -> atelier/état/année/quantité
                  const variantFields = [
                    { label: "Service de grading", value: variant.serviceGrading },
                    { label: "État (grading)", value: variant.etat_grading },
                    { label: "Détails grading", value: variant.detailsGrading },
                    { label: "Numéro de slab", value: variant.numeroSlab },
                    { label: "Sticker CAC", value: variant.stickerCac },
                    { label: "ID interne", value: variant.idInterne },
                    { label: "Numéro de série", value: variant.numeroSerie },
                    { label: "Collection", value: variant.collectionNom },
                    { label: "Du set", value: variant.duSet },
                    { label: "À échanger", value: variant.aEchanger },
                    { label: "Lieu d'acquisition", value: variant.lieuAcquisition },
                    { label: "Date d'acquisition", value: variant.dateAcquisition },
                    {
                      label: "Poids mesuré",
                      value: variant.poids_exemplaire
                        ? `${variant.poids_exemplaire} g`
                        : "",
                    },
                    {
                      label: "Dimensions mesurées",
                      value: variant.dimensionsExemplaire,
                    },
                    {
                      label: "Orientation exemplaire",
                      value: variant.orientation_exemplaire,
                    },
                    { label: "Prix d'achat", value: variant.prixAchat },
                    { label: "Prix estimé", value: variant.prixEstime },
                    { label: "Lieu de rangement", value: variant.lieuRangement },
                    {
                      label: "Références (variante)",
                      value: variant.referencesEmission,
                    },
                    { label: "Différents", value: variant.differents },
                    { label: "Atelier", value: variant.atelier },
                    {
                      label: "État",
                      value: variant.etat_exemplaire || variant.etat,
                    },
                    {
                      label: "Année",
                      value:
                        variant.annee &&
                        variant.anneeGregorienne &&
                        variant.annee !== variant.anneeGregorienne
                          ? `${variant.annee} (grég. ${variant.anneeGregorienne})`
                          : variant.annee || variant.anneeGregorienne,
                    },
                    {
                      label: "Quantité",
                      value:
                        variant.quantite !== "" &&
                        variant.quantite !== null &&
                        variant.quantite !== undefined
                          ? String(variant.quantite)
                          : "",
                    },
                  ].filter((f) => String(f.value ?? "").trim() !== "");

                  const comments = [
                    { label: "Commentaire", text: variant.commentaire },
                    {
                      label: "Commentaire public",
                      text: variant.commentairePublic,
                    },
                    {
                      label: "Commentaire privé",
                      text: variant.commentairePrive,
                    },
                  ].filter((c) => String(c.text ?? "").trim() !== "");

                  return (
                    <div
                      key={variant.id ?? index}
                      className="rounded-xl border border-vert-validation/30 bg-vert-validation/5 p-3 dark:border-vert-validation-clair/30 dark:bg-vert-validation-clair/10"
                    >
                      {ownedVariants.length > 1 && (
                        <p className="mb-2 text-[11px] font-semibold text-vert-validation dark:text-vert-validation-clair">
                          Exemplaire #{index + 1}
                        </p>
                      )}

                      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                        {variantFields.map((field) => (
                          <div key={field.label}>
                            <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
                              {field.label}
                            </dt>
                            <dd className="font-medium text-texte-principal dark:text-texte-sombre">
                              {field.value}
                            </dd>
                          </div>
                        ))}
                      </dl>

                      {comments.length > 0 && (
                        <div className="mt-2.5 space-y-1 border-t border-vert-validation/20 pt-2 text-xs dark:border-vert-validation-clair/20">
                          {comments.map((comment) => (
                            <p
                              key={comment.label}
                              className="text-texte-principal dark:text-texte-sombre"
                            >
                              <span className="font-semibold text-texte-secondaire dark:text-texte-sombre-secondaire">
                                {comment.label} :{" "}
                              </span>
                              {comment.text}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* 5. Action externe : Voir sur Numista */}
        {numistaUrl && (
          <div className="border-t border-bordure-claire bg-fond-principal px-4 py-3 dark:border-bordure-sombre dark:bg-fond-sombre">
            <a
              href={numistaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-bleu-france px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-bleu-france-survol dark:bg-bleu-france-clair dark:text-fond-sombre dark:hover:opacity-90"
            >
              <span>Voir sur Numista</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
