import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { replaceCollection, saveTypeMediaBatch } from "../db/nummusDb.js";
import { CollectionPage } from "./CollectionPage.jsx";

describe("CollectionPage (100 % hors-ligne)", () => {
  it("regroupe par numéro Numista, affiche devise + quantité totale et ouvre les variantes triées", async () => {
    await replaceCollection(
      [
        {
          numistaId: 687,
          pays: "France",
          emetteur: "France",
          designation: "10 francs Turin (Argent)",
          type: "Pièce courante",
          valeurFaciale: "10 Francs",
          devise: "Franc (1795-1959)",
          annee: "1931",
          anneeGregorienne: "1931",
          atelier: "Paris",
          etat: "TTB",
          etat_exemplaire: "TTB",
          quantite: 1,
        },
        {
          numistaId: 687,
          pays: "France",
          emetteur: "France",
          designation: "10 francs Turin (Argent)",
          type: "Pièce courante",
          valeurFaciale: "10 Francs",
          devise: "Franc (1795-1959)",
          annee: "1929",
          anneeGregorienne: "1929",
          atelier: "Paris",
          etat: "SUP",
          etat_exemplaire: "SUP",
          quantite: 2,
        },
        {
          numistaId: 91,
          pays: "États-Unis",
          emetteur: "États-Unis",
          designation: "1 Dollar Morgan",
          type: "Pièce courante",
          valeurFaciale: "1 Dollar",
          devise: "Dollar",
          annee: "1889",
          anneeGregorienne: "1889",
          atelier: "Philadelphie",
          etat: "TB",
          etat_exemplaire: "TB",
          quantite: 1,
        },
      ],
      {
        totalEntries: 3,
        uniqueTypesCount: 2,
        lastImportedAt: "2026-11-29T12:00:00Z",
      },
    );

    await saveTypeMediaBatch([
      {
        numistaId: 687,
        obverseThumbnail: "https://fr.numista.com/687-thumb.jpg",
      },
    ]);

    render(<CollectionPage onNavigate={vi.fn()} />);

    // Vérifie le regroupement : 1 seule carte pour N# 687 avec Qté : 3 et Possédé (x3)
    await waitFor(() => {
      expect(screen.getAllByText("10 francs Turin (Argent)")).toHaveLength(1);
    });
    expect(screen.getByText("Possédé (x3)")).toBeInTheDocument();
    expect(screen.getByText("Qté : 3")).toBeInTheDocument();
    expect(screen.getByText("Franc (1795-1959)")).toBeInTheDocument();

    // Miniature en cache affichée même hors-ligne
    expect(screen.getByAltText("10 francs Turin (Argent)")).toHaveAttribute(
      "src",
      "https://fr.numista.com/687-thumb.jpg",
    );

    // Recherche avec debounce 300 ms
    fireEvent.change(screen.getByLabelText("Rechercher dans ma collection"), {
      target: { value: "morgan" },
    });

    await waitFor(() => {
      expect(screen.queryByText("10 francs Turin (Argent)")).not.toBeInTheDocument();
      expect(screen.getByText("1 Dollar Morgan")).toBeInTheDocument();
    });

    // Réinitialisation et ouverture de la modale de N# 687
    fireEvent.click(screen.getByRole("button", { name: /Effacer la recherche/i }));
    await waitFor(() => {
      expect(screen.getByText("10 francs Turin (Argent)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("10 francs Turin (Argent)"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Dans ma collection (2 variantes / lignes)");
    const ownedSection = dialog.querySelector(
      '[aria-labelledby="owned-variants-heading"]',
    );
    // Ordre chronologique dans « Dans ma collection » : 1929 avant 1931
    expect(ownedSection.innerHTML.indexOf("1929")).toBeLessThan(
      ownedSection.innerHTML.indexOf("1931"),
    );
  });

  it("rafraîchit les images via mediaVersion et valide les filtres Année, Valeur faciale et N#", async () => {
    await replaceCollection(
      [
        {
          numistaId: 687,
          pays: "France",
          designation: "10 francs Turin (Argent)",
          valeurFaciale: "10 Francs",
          devise: "Franc (1795-1959)",
          annee: "1929",
          anneeGregorienne: "1929",
          quantite: 1,
        },
        {
          numistaId: 500,
          pays: "Rome antique",
          designation: "Denier Jules César",
          valeurFaciale: "1 Denier",
          devise: "Denier",
          annee: "-44",
          anneeGregorienne: "-44",
          quantite: 1,
        },
      ],
      {
        totalEntries: 2,
        uniqueTypesCount: 2,
        lastImportedAt: "2026-12-23T12:00:00Z",
      },
    );

    const { rerender } = render(
      <CollectionPage onNavigate={vi.fn()} collectionVersion={0} mediaVersion={0} />,
    );

    await waitFor(() => {
      expect(screen.getByText("10 francs Turin (Argent)")).toBeInTheDocument();
    });
    expect(screen.queryByAltText("10 francs Turin (Argent)")).not.toBeInTheDocument();

    // Simule une mise en cache d'image faite depuis l'onglet Numista sans démonter CollectionPage
    await saveTypeMediaBatch([
      { numistaId: 687, obverseThumbnail: "https://fr.numista.com/687-live.jpg" },
    ]);
    rerender(
      <CollectionPage onNavigate={vi.fn()} collectionVersion={0} mediaVersion={1} />,
    );

    await waitFor(() => {
      expect(screen.getByAltText("10 francs Turin (Argent)")).toHaveAttribute(
        "src",
        "https://fr.numista.com/687-live.jpg",
      );
    });

    // Ouvre les filtres rapides
    fireEvent.click(screen.getByRole("button", { name: /Filtres rapides/i }));

    const yearInput = screen.getByLabelText("Année");
    fireEvent.change(yearInput, { target: { value: "-4abc4-" } });
    expect(yearInput).toHaveValue("-44");

    await waitFor(() => {
      expect(screen.queryByText("10 francs Turin (Argent)")).not.toBeInTheDocument();
      expect(screen.getByText("Denier Jules César")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Réinitialiser/i }));

    const valueInput = screen.getByLabelText("Valeur faciale");
    fireEvent.change(valueInput, { target: { value: "10xyz" } });
    expect(valueInput).toHaveValue("10");

    await waitFor(() => {
      expect(screen.getByText("10 francs Turin (Argent)")).toBeInTheDocument();
      expect(screen.queryByText("Denier Jules César")).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Réinitialiser/i }));

    const numistaInput = screen.getByLabelText("Numéro Numista (N#)");
    fireEvent.change(numistaInput, { target: { value: "N# 500" } });

    await waitFor(() => {
      expect(screen.getByText("Denier Jules César")).toBeInTheDocument();
      expect(screen.queryByText("10 francs Turin (Argent)")).not.toBeInTheDocument();
    });
    expect(screen.getByText(/résultat dans la collection/i)).toBeInTheDocument();
  });

  it("permet de sélectionner plusieurs types simultanément via le menu déroulant à cases à cocher", async () => {
    await replaceCollection(
      [
        {
          numistaId: 1,
          pays: "France",
          designation: "Pièce A",
          type: "Pièce courante",
          quantite: 1,
        },
        {
          numistaId: 2,
          pays: "France",
          designation: "Pièce B",
          type: "Pièce commémorative",
          quantite: 1,
        },
        {
          numistaId: 3,
          pays: "France",
          designation: "Billet C",
          type: "Billet",
          quantite: 1,
        },
      ],
      {
        totalEntries: 3,
        uniqueTypesCount: 3,
        lastImportedAt: "2026-12-23T19:00:00Z",
      },
    );

    render(<CollectionPage onNavigate={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText("Pièce A")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Filtres rapides/i }));

    // Ouvre le menu déroulant multi-sélection Type
    const typeButton = screen.getByRole("button", { name: /^Type$/i });
    fireEvent.click(typeButton);

    fireEvent.click(screen.getByLabelText("Pièce courante"));
    fireEvent.click(screen.getByLabelText("Billet"));

    expect(typeButton).toHaveTextContent("2 types sélectionnés");
    expect(screen.getByText("Pièce A")).toBeInTheDocument();
    expect(screen.getByText("Billet C")).toBeInTheDocument();
    expect(screen.queryByText("Pièce B")).not.toBeInTheDocument();

    // Retire un type via le badge amovible
    fireEvent.click(screen.getByLabelText("Retirer le type Billet"));
    expect(typeButton).toHaveTextContent("Pièce courante");
    expect(screen.queryByText("Billet C")).not.toBeInTheDocument();

    // Tout décocher réaffiche les 3 objets
    fireEvent.click(screen.getByRole("button", { name: /Tout décocher/i }));
    expect(screen.getByText("Pièce B")).toBeInTheDocument();
    expect(screen.getByText("Billet C")).toBeInTheDocument();

    // Touche Échap ferme le menu
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Vérifie que "Numéro Numista (N#)" précède "Type" et que "Composition" est absent
    expect(
      screen.queryByLabelText("Composition"),
    ).not.toBeInTheDocument();
    const numistaLabel = screen.getByText("Numéro Numista (N#)");
    const typeLabel = screen.getByText("Type");
    expect(
      numistaLabel.compareDocumentPosition(typeLabel) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("récupère automatiquement les images manquantes via l'API Numista en ligne et s'arrête sur 429", async () => {
    localStorage.setItem("nummus_api_key", "test-api-key");

    await replaceCollection(
      [
        {
          numistaId: 5200,
          pays: "Afghanistan",
          designation: "5 afghanis",
          quantite: 1,
        },
        {
          numistaId: 2889,
          pays: "Afrique du Sud",
          designation: "10 cents - Van Riebeeck",
          quantite: 1,
        },
        {
          numistaId: 687,
          pays: "France",
          designation: "10 francs Turin",
          quantite: 1,
        },
      ],
      {
        totalEntries: 3,
        uniqueTypesCount: 3,
        lastImportedAt: "2026-12-23T19:30:00Z",
      },
    );

    // 687 est déjà en cache, il ne doit pas être rappelé
    await saveTypeMediaBatch([
      {
        numistaId: 687,
        obverseThumbnail: "https://fr.numista.com/687-cached.jpg",
      },
    ]);

    const fetchMock = vi.fn((url) => {
      if (url.includes("/types/5200?")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 5200,
              obverse: {
                thumbnail: "https://fr.numista.com/5200-thumb.jpg",
                picture: "https://fr.numista.com/5200-hd.jpg",
              },
            }),
        });
      }
      if (url.includes("/types/2889?")) {
        return Promise.resolve({
          ok: false,
          status: 429,
          json: () => Promise.resolve({ error_message: "Quota exceeded" }),
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<CollectionPage onNavigate={vi.fn()} isActive />);

    await waitFor(() => {
      expect(screen.getByAltText("5 afghanis")).toHaveAttribute(
        "src",
        "https://fr.numista.com/5200-thumb.jpg",
      );
    });

    expect(screen.getByAltText("10 francs Turin")).toHaveAttribute(
      "src",
      "https://fr.numista.com/687-cached.jpg",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.some(([u]) => u.includes("/types/687"))).toBe(
      false,
    );
  });
});
