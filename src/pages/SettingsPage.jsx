import { useRef, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  PlugZap,
  Trash2,
  Upload,
} from "lucide-react";
import {
  clearCollectionData,
  replaceCollection,
  requestPersistentStorage,
} from "../db/nummusDb";
import { useCollectionStats } from "../hooks/useCollectionStats";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { testNumistaConnection } from "../services/numistaApi";
import { parseNumistaCsvFile } from "../utils/csvParser";
import { getStoredApiKey, setStoredApiKey } from "../utils/storage";

/**
 * Formate une date ISO en français (ex. "29 nov. 2026 à 11:05").
 *
 * @param {string | null} isoDate
 * @returns {string}
 */
function formatImportDate(isoDate) {
  if (!isoDate) return "Aucun import";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "Date inconnue";
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/**
 * Écran 3 : Paramètres & Gestion des données.
 *
 * Étape 2 & 4 implémentées :
 * - Sélection et parsing client-side d'un export CSV Numista via PapaParse
 * - Préservation des colonnes en doublon ("Poids", "Orientation", "État")
 * - Extraction de `numistaId` et insertion par lots dans IndexedDB (Dexie.js)
 * - Clé API Numista, URL de proxy optionnelle et test de connexion
 *
 * @param {object} props
 * @param {() => void} [props.onCollectionChanged] Notifie les autres onglets après import ou réinitialisation
 * @param {() => void} [props.onApiConfigChanged] Notifie les autres onglets après modification de la clé API/proxy
 */
export function SettingsPage({ onCollectionChanged, onApiConfigChanged }) {
  const isOnline = useOnlineStatus();
  const fileInputRef = useRef(null);
  const { stats, isLoading: isStatsLoading, refreshStats } = useCollectionStats();

  const [importState, setImportState] = useState({
    status: "idle", // "idle" | "parsing" | "saving" | "success" | "error"
    percent: 0,
    message: "",
  });
  const [confirmReset, setConfirmReset] = useState(false);

  // État de la configuration API Numista (stockée uniquement dans localStorage)
  const [apiKey, setApiKey] = useState(() => getStoredApiKey());
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiTestState, setApiTestState] = useState({
    status: "idle", // "idle" | "testing" | "success" | "error"
    message: "",
  });

  const isImporting =
    importState.status === "parsing" || importState.status === "saving";

  /**
   * Lance le parsing CSV puis le remplacement atomique dans IndexedDB.
   * Si le fichier est invalide ou vide, l'ancienne collection reste intacte.
   */
  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    // Permet de ré-importer le même fichier si besoin
    event.target.value = "";
    if (!file) return;

    setConfirmReset(false);
    setImportState({
      status: "parsing",
      percent: 10,
      message: `Lecture et validation de « ${file.name} »…`,
    });

    try {
      const { items, stats: parsedStats } = await parseNumistaCsvFile(file);

      setImportState({
        status: "saving",
        percent: 20,
        message: `Enregistrement de ${items.length.toLocaleString("fr-FR")} entrées dans IndexedDB…`,
      });

      const fullStats = {
        ...parsedStats,
        fileName: file.name,
        lastImportedAt: new Date().toISOString(),
      };

      await replaceCollection(items, fullStats, ({ inserted, total, percent }) => {
        // Répartit la progression visuelle entre 20 % (fin parsing) et 100 % (fin insertion)
        const mappedPercent = Math.min(100, 20 + Math.round(percent * 0.8));
        setImportState({
          status: "saving",
          percent: mappedPercent,
          message: `Insertion dans IndexedDB : ${inserted.toLocaleString("fr-FR")} / ${total.toLocaleString("fr-FR")} lignes`,
        });
      });

      // Demande discrètement au navigateur la persistance durable d'IndexedDB sur mobile
      await requestPersistentStorage();

      await refreshStats();
      onCollectionChanged?.();

      setImportState({
        status: "success",
        percent: 100,
        message: `Import terminé : ${fullStats.totalEntries.toLocaleString("fr-FR")} entrées (${fullStats.uniqueTypesCount.toLocaleString("fr-FR")} types N# uniques).`,
      });
    } catch (error) {
      setImportState({
        status: "error",
        percent: 0,
        message:
          error instanceof Error
            ? error.message
            : "Erreur inattendue lors de l'importation du CSV.",
      });
    }
  };

  /**
   * Vide la collection locale et réinitialise les compteurs.
   */
  const handleResetCollection = async () => {
    await clearCollectionData();
    await refreshStats();
    onCollectionChanged?.();
    setConfirmReset(false);
    setImportState({
      status: "idle",
      percent: 0,
      message: "",
    });
  };

  /**
   * Sauvegarde la clé API dans `localStorage`.
   */
  const handleApiKeyChange = (value) => {
    setApiKey(value);
    setStoredApiKey(value);
    onApiConfigChanged?.();
    if (apiTestState.status !== "idle") {
      setApiTestState({ status: "idle", message: "" });
    }
  };

  /**
   * Teste la connexion à l'API Numista v3 via `GET /types?q=franc&count=1&lang=fr`.
   */
  const handleTestApiConnection = async () => {
    if (!isOnline) {
      setApiTestState({
        status: "error",
        message:
          "Vous êtes actuellement hors-ligne. Reconnectez-vous à Internet pour tester la clé API Numista.",
      });
      return;
    }

    setApiTestState({
      status: "testing",
      message: "Connexion à api.numista.com en cours…",
    });

    try {
      await testNumistaConnection({
        apiKey: apiKey.trim(),
      });
      setApiTestState({
        status: "success",
        message: "Connexion réussie à l'API Numista !",
      });
    } catch (error) {
      setApiTestState({
        status: "error",
        message:
          error instanceof Error
            ? error.message
            : "Échec du test de connexion à l'API Numista.",
      });
    }
  };

  return (
    <section aria-labelledby="settings-heading" className="space-y-4">
      <h2 id="settings-heading" className="sr-only">
        Paramètres de Nummus
      </h2>

      {/* Bloc 1 : Import CSV */}
      <article className="rounded-xl border border-bordure-claire bg-fond-secondaire p-4 dark:border-bordure-sombre dark:bg-surface-sombre">
        <div className="flex items-center gap-2">
          <Upload
            className="h-4 w-4 text-bleu-france dark:text-bleu-france-clair"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-texte-principal dark:text-texte-sombre">
            Collection CSV Numista
          </h3>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-texte-secondaire dark:text-texte-sombre-secondaire">
          Importez l&apos;export de votre collection téléchargée sur Numista.
        </p>

        {/* Input fichier caché déclenché par le bouton accessible */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          onChange={handleFileChange}
          disabled={isImporting}
          className="sr-only"
          aria-label="Sélectionner un fichier CSV Numista"
        />

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isImporting}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg bg-bleu-france px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-bleu-france-survol disabled:cursor-wait disabled:opacity-60 dark:bg-bleu-france-clair dark:text-fond-sombre dark:hover:opacity-90"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>
              {isImporting
                ? "Importation en cours…"
                : stats.totalEntries > 0
                  ? "Mettre à jour le fichier .csv"
                  : "Importer un fichier .csv"}
            </span>
          </button>
        </div>

        {/* Barre de progression pendant le parsing et l'insertion IndexedDB */}
        {isImporting && (
          <div className="mt-3 space-y-1.5" aria-live="polite">
            <div className="flex items-center justify-between text-xs text-texte-secondaire dark:text-texte-sombre-secondaire">
              <span>{importState.message}</span>
              <span className="font-semibold text-bleu-france dark:text-bleu-france-clair">
                {importState.percent}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={importState.percent}
              className="h-2 w-full overflow-hidden rounded-full bg-bordure-claire dark:bg-bordure-sombre"
            >
              <div
                className="h-full rounded-full bg-bleu-france transition-all duration-200 dark:bg-bleu-france-clair"
                style={{ width: `${importState.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Retour succès */}
        {importState.status === "success" && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-lg border border-vert-validation/30 bg-vert-validation/10 p-3 text-xs text-vert-validation dark:border-vert-validation-clair/30 dark:bg-vert-validation-clair/15 dark:text-vert-validation-clair"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{importState.message}</span>
          </div>
        )}

        {/* Retour erreur explicite (Rouge Marianne) */}
        {importState.status === "error" && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rouge-marianne/30 bg-rouge-marianne/10 p-3 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{importState.message}</span>
          </div>
        )}
      </article>

      {/* Bloc 2 : Statistiques & Réinitialisation */}
      <article className="rounded-xl border border-bordure-claire bg-fond-secondaire p-4 dark:border-bordure-sombre dark:bg-surface-sombre">
        <div className="flex items-center gap-2">
          <BarChart3
            className="h-4 w-4 text-bleu-france dark:text-bleu-france-clair"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-texte-principal dark:text-texte-sombre">
            Statistiques de la collection locale
          </h3>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-bordure-claire bg-fond-principal p-3 dark:border-bordure-sombre dark:bg-fond-sombre">
            <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
              Entrées importées
            </dt>
            <dd className="mt-0.5 text-lg font-bold text-texte-principal dark:text-texte-sombre">
              {isStatsLoading ? "…" : stats.totalEntries.toLocaleString("fr-FR")}
            </dd>
          </div>
          <div className="rounded-lg border border-bordure-claire bg-fond-principal p-3 dark:border-bordure-sombre dark:bg-fond-sombre">
            <dt className="text-[11px] text-texte-secondaire dark:text-texte-sombre-secondaire">
              Types uniques
            </dt>
            <dd className="mt-0.5 text-lg font-bold text-texte-principal dark:text-texte-sombre">
              {isStatsLoading
                ? "…"
                : stats.uniqueTypesCount.toLocaleString("fr-FR")}
            </dd>
          </div>
        </dl>

        <div className="mt-2.5 space-y-1 rounded-lg border border-bordure-claire bg-fond-principal px-3 py-2 text-xs text-texte-secondaire dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre-secondaire">
          <div className="flex flex-wrap items-center gap-1.5">
            <span>Dernier import :</span>
            <span className="font-medium text-texte-principal dark:text-texte-sombre">
              {formatImportDate(stats.lastImportedAt)}
            </span>
          </div>
          {stats.fileName && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span>Fichier :</span>
              <span className="truncate font-medium text-texte-principal dark:text-texte-sombre">
                {stats.fileName}
              </span>
            </div>
          )}
        </div>

        {(stats.totalEntries > 0 || confirmReset) && (
          <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-bordure-claire pt-3 dark:border-bordure-sombre">
            {stats.totalEntries > 0 && !confirmReset && (
              <button
                type="button"
                disabled={isImporting}
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rouge-marianne px-3 py-1.5 text-xs font-semibold text-rouge-marianne transition-colors hover:bg-rouge-marianne hover:text-white disabled:opacity-50 dark:border-rouge-marianne-clair dark:text-rouge-marianne-clair dark:hover:bg-rouge-marianne-clair dark:hover:text-fond-sombre"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Supprimer les données</span>
              </button>
            )}

            {confirmReset && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetCollection}
                  className="rounded-lg bg-rouge-marianne px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                >
                  Confirmer l&apos;effacement
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-bordure-claire px-3 py-1.5 text-xs font-medium text-texte-secondaire dark:border-bordure-sombre dark:text-texte-sombre-secondaire"
                >
                  Annuler
                </button>
              </div>
            )}
          </div>
        )}
      </article>

      {/* Bloc 3 : Clé API Numista */}
      <article className="rounded-xl border border-bordure-claire bg-fond-secondaire p-4 dark:border-bordure-sombre dark:bg-surface-sombre">
        <div className="flex items-center gap-2">
          <KeyRound
            className="h-4 w-4 text-bleu-france dark:text-bleu-france-clair"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-texte-principal dark:text-texte-sombre">
            Clé API Numista
          </h3>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-texte-secondaire dark:text-texte-sombre-secondaire">
          Stockée en local, n&apos;est jamais partagée.
        </p>

        <div className="mt-3 space-y-3">
          {/* Champ clé API avec bouton œil pour afficher/masquer */}
          <div className="space-y-1">
            <label
              htmlFor="numista-api-key"
              className="block text-[11px] font-medium text-texte-secondaire dark:text-texte-sombre-secondaire"
            >
              Clé API Numista
            </label>
            <div className="relative">
              <input
                id="numista-api-key"
                type={showApiKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => handleApiKeyChange(event.target.value)}
                placeholder="Collez votre clé API Numista"
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-lg border border-bordure-claire bg-fond-principal py-2 pr-10 pl-3 text-xs text-texte-principal focus:border-bleu-france focus:ring-2 focus:ring-bleu-france/20 focus:outline-none dark:border-bordure-sombre dark:bg-fond-sombre dark:text-texte-sombre dark:focus:border-bleu-france-clair dark:focus:ring-bleu-france-clair/25"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((prev) => !prev)}
                aria-label={
                  showApiKey ? "Masquer la clé API" : "Afficher la clé API"
                }
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-texte-secondaire hover:text-texte-principal dark:text-texte-sombre-secondaire dark:hover:text-texte-sombre"
              >
                {showApiKey ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleTestApiConnection}
              disabled={apiTestState.status === "testing"}
              className="inline-flex items-center gap-2 rounded-lg bg-bleu-france px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-bleu-france-survol disabled:cursor-wait disabled:opacity-60 dark:bg-bleu-france-clair dark:text-fond-sombre dark:hover:opacity-90"
            >
              <PlugZap className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {apiTestState.status === "testing"
                  ? "Test en cours…"
                  : "Tester la connexion API"}
              </span>
            </button>
          </div>

          {apiTestState.status === "success" && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-vert-validation/30 bg-vert-validation/10 p-3 text-xs text-vert-validation dark:border-vert-validation-clair/30 dark:bg-vert-validation-clair/15 dark:text-vert-validation-clair"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{apiTestState.message}</span>
            </div>
          )}

          {apiTestState.status === "error" && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rouge-marianne/30 bg-rouge-marianne/10 p-3 text-xs text-rouge-marianne dark:border-rouge-marianne-clair/30 dark:bg-rouge-marianne-clair/15 dark:text-rouge-marianne-clair"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{apiTestState.message}</span>
            </div>
          )}
        </div>
      </article>
    </section>
  );
}
