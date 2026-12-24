import { Coins, Globe, Settings } from "lucide-react";
import { TABS } from "../../constants/navigation";

/**
 * Associe chaque identifiant d'onglet à son icône Lucide React.
 * Centraliser ce mapping évite des conditions `if/else` répétitives dans le JSX.
 */
const TAB_ICONS = {
  numista: Globe,
  collection: Coins,
  parametres: Settings,
};

/**
 * Barre de navigation mobile fixe en bas de l'écran (3 onglets).
 *
 * @param {object} props
 * @param {string} props.activeTab Identifiant de l'onglet actuellement sélectionné
 * @param {(tabId: string) => void} props.onSelectTab Fonction appelée lors du clic sur un onglet
 */
export function BottomNav({ activeTab, onSelectTab }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-bordure-claire bg-fond-principal/95 backdrop-blur-md dark:border-bordure-sombre dark:bg-fond-sombre/95"
    >
      <div className="mx-auto grid max-w-2xl grid-cols-3">
        {TABS.map((tab) => {
          const Icon = TAB_ICONS[tab.id];
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-bleu-france dark:focus-visible:outline-bleu-france-clair ${
                isActive
                  ? "text-bleu-france dark:text-bleu-france-clair"
                  : "text-texte-secondaire hover:text-texte-principal dark:text-texte-sombre-secondaire dark:hover:text-texte-sombre"
              }`}
            >
              {/* Indicateur supérieur d'onglet actif */}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-12 rounded-b-full bg-bleu-france dark:bg-bleu-france-clair"
                />
              )}

              <Icon
                className={`h-5 w-5 transition-transform ${
                  isActive ? "scale-110 stroke-[2.25]" : "stroke-[1.75]"
                }`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
