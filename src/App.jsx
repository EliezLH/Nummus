import { useCallback, useState } from "react";
import { BottomNav } from "./components/layout/BottomNav";
import { Header } from "./components/layout/Header";
import { DEFAULT_TAB, TABS } from "./constants/navigation";
import { CollectionPage } from "./pages/CollectionPage";
import { NumistaSearchPage } from "./pages/NumistaSearchPage";
import { SettingsPage } from "./pages/SettingsPage";

/**
 * Composant racine de l'application PWA « Nummus ».
 *
 * Les 3 écrans restent montés dans le DOM (masqués via `hidden` lorsqu'inactifs)
 * afin de conserver les résultats de recherche, les filtres et le défilement
 * lors du passage d'un onglet à l'autre.
 * Deux compteurs (`collectionVersion` et `settingsVersion`) synchronisent
 * les écrans après un import CSV ou un changement de clé API dans Paramètres.
 */
export function App() {
  const [activeTab, setActiveTab] = useState(DEFAULT_TAB);
  const [collectionVersion, setCollectionVersion] = useState(0);
  const [mediaVersion, setMediaVersion] = useState(0);
  const [settingsVersion, setSettingsVersion] = useState(0);

  const currentTab = TABS.find((tab) => tab.id === activeTab) ?? TABS[0];

  const handleCollectionChanged = useCallback(() => {
    setCollectionVersion((prev) => prev + 1);
  }, []);

  const handleMediaCached = useCallback(() => {
    setMediaVersion((prev) => prev + 1);
  }, []);

  const handleApiConfigChanged = useCallback(() => {
    setSettingsVersion((prev) => prev + 1);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col bg-fond-principal text-texte-principal dark:bg-fond-sombre dark:text-texte-sombre">
      <Header currentTab={currentTab} />

      {/* Marge basse généreuse (pb-24) pour ne jamais masquer le contenu sous la barre fixe */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pt-4 pb-24">
        <div hidden={activeTab !== "numista"}>
          <NumistaSearchPage
            onNavigate={setActiveTab}
            collectionVersion={collectionVersion}
            settingsVersion={settingsVersion}
            onMediaCached={handleMediaCached}
          />
        </div>

        <div hidden={activeTab !== "collection"}>
          <CollectionPage
            onNavigate={setActiveTab}
            isActive={activeTab === "collection"}
            collectionVersion={collectionVersion}
            mediaVersion={mediaVersion}
            settingsVersion={settingsVersion}
          />
        </div>

        <div hidden={activeTab !== "parametres"}>
          <SettingsPage
            onCollectionChanged={handleCollectionChanged}
            onApiConfigChanged={handleApiConfigChanged}
          />
        </div>
      </main>

      <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />
    </div>
  );
}

export default App;
