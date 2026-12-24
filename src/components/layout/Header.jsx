import { Wifi, WifiOff } from "lucide-react";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

/**
 * En-tête fixe de l'application Nummus.
 * Reprend les codes visuels de la charte officielle française :
 * - Liseré tricolore fin en haut (Bleu France / Blanc / Rouge Marianne)
 * - Fond blanc pur en mode clair, gris anthracite (#161616) en mode sombre
 * - Indicateur discret de connectivité réseau pour guider l'utilisateur en brocante
 *
 * @param {object} props
 * @param {{ id: string, title: string, description: string }} props.currentTab Onglet actif
 */
export function Header({ currentTab }) {
  const isOnline = useOnlineStatus();

  return (
    <header className="sticky top-0 z-20 border-b border-bordure-claire bg-fond-principal/95 backdrop-blur-sm dark:border-bordure-sombre dark:bg-fond-sombre/95">
      {/* Liseré tricolore discret (charte officielle française) */}
      <div className="grid h-1 w-full grid-cols-3" aria-hidden="true">
        <div className="bg-bleu-france dark:bg-bleu-france-clair" />
        <div className="bg-fond-principal dark:bg-texte-sombre" />
        <div className="bg-rouge-marianne" />
      </div>

      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          {/* Emblème minimaliste Nummus */}
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bleu-france text-sm font-bold text-white shadow-xs dark:bg-bleu-france-clair dark:text-fond-sombre"
            aria-hidden="true"
          >
            N
          </div>
          <div>
            <div className="flex items-baseline gap-2">
              <h1 className="text-base font-bold tracking-tight text-texte-principal dark:text-texte-sombre">
                Nummus
              </h1>
              <span className="text-xs font-medium text-bleu-france dark:text-bleu-france-clair">
                {currentTab.label}
              </span>
            </div>
          </div>
        </div>

        {/* Pastille d'état réseau (en ligne / hors-ligne) */}
        <div
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
            isOnline
              ? "bg-vert-validation/10 text-vert-validation dark:bg-vert-validation-clair/15 dark:text-vert-validation-clair"
              : "bg-rouge-marianne/10 text-rouge-marianne dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
          }`}
          title={isOnline ? "Connexion Internet active" : "Mode hors-ligne"}
        >
          {isOnline ? (
            <>
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              <span>En ligne</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hors-ligne</span>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
