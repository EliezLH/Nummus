import { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";

/**
 * Menu déroulant personnalisé avec cases à cocher permettant la sélection
 * multiple sur mobile tout en conservant le gabarit compact d'un `<select>`.
 *
 * @param {object} props
 * @param {string} props.id Identifiant unique pour l'accessibilité label/bouton
 * @param {string} props.label Libellé affiché au-dessus du champ
 * @param {string[]} props.options Liste des valeurs sélectionnables
 * @param {string[]} props.selectedValues Valeurs actuellement cochées
 * @param {(nextValues: string[]) => void} props.onChange Callback de mise à jour
 */
export function MultiSelectDropdown({
  id,
  label,
  options,
  selectedValues,
  onChange,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  // Ferme le menu lors d'un clic extérieur ou de la touche Échap
  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const toggleOption = (option) => {
    if (selectedValues.includes(option)) {
      onChange(selectedValues.filter((val) => val !== option));
    } else {
      onChange([...selectedValues, option]);
    }
  };

  const buttonSummary =
    selectedValues.length === 0
      ? `Tous (${options.length})`
      : selectedValues.length === 1
        ? selectedValues[0]
        : `${selectedValues.length} types sélectionnés`;

  return (
    <div ref={containerRef} className="relative space-y-1">
      <label
        htmlFor={id}
        className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
      >
        {label}
      </label>

      <button
        id={id}
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-bordure-claire bg-fond-principal px-2.5 py-2 text-left text-xs text-texte-principal focus:border-bleu-france focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair"
      >
        <span className="truncate">{buttonSummary}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-texte-secondaire transition-transform dark:text-texte-sombre-secondaire ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Badges amovibles des types sélectionnés pour les voir d'un coup d'œil */}
      {selectedValues.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {selectedValues.map((val) => (
            <button
              key={val}
              type="button"
              onClick={() => toggleOption(val)}
              aria-label={`Retirer le type ${val}`}
              className="inline-flex items-center gap-1 rounded-full bg-bleu-france/10 px-2 py-0.5 text-[11px] font-medium text-bleu-france hover:bg-bleu-france/20 dark:bg-bleu-france-clair/15 dark:text-bleu-france-clair dark:hover:bg-bleu-france-clair/25"
            >
              <span className="max-w-40 truncate">{val}</span>
              <X className="h-3 w-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {/* Liste déroulante avec cases à cocher */}
      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="absolute right-0 left-0 z-30 mt-1 overflow-hidden rounded-xl border border-bordure-claire bg-fond-principal shadow-lg dark:border-bordure-sombre dark:bg-fond-sombre"
        >
          {selectedValues.length > 0 && (
            <div className="flex items-center justify-between border-b border-bordure-claire bg-fond-secondaire px-3 py-1.5 text-[11px] dark:border-bordure-sombre dark:bg-surface-sombre">
              <span className="text-texte-secondaire dark:text-texte-sombre-secondaire">
                {selectedValues.length} sélectionné
                {selectedValues.length > 1 ? "s" : ""}
              </span>
              <button
                type="button"
                onClick={() => onChange([])}
                className="font-semibold text-rouge-marianne hover:underline dark:text-rouge-marianne-clair"
              >
                Tout décocher
              </button>
            </div>
          )}

          {options.length === 0 ? (
            <p className="px-3 py-2.5 text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
              Aucun type disponible
            </p>
          ) : (
            <ul className="max-h-56 divide-y divide-bordure-claire/60 overflow-y-auto dark:divide-bordure-sombre/60">
              {options.map((option) => {
                const isChecked = selectedValues.includes(option);
                return (
                  <li key={option}>
                    <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs text-texte-principal transition-colors hover:bg-fond-secondaire dark:text-texte-sombre dark:hover:bg-surface-sombre">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleOption(option)}
                        className="h-4 w-4 shrink-0 rounded border-bordure-claire accent-bleu-france dark:border-bordure-sombre dark:accent-bleu-france-clair"
                      />
                      <span className="flex-1 leading-snug">{option}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
