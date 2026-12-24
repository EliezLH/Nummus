import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { replaceCollection } from "../db/nummusDb.js";
import { NumistaSearchPage } from "./NumistaSearchPage.jsx";

describe("NumistaSearchPage", () => {
  it("affiche l'alerte Paramètres si aucune clé API n'est configurée", () => {
    const onNavigate = vi.fn();
    render(<NumistaSearchPage onNavigate={onNavigate} />);

    expect(screen.getByText("Clé API Numista requise")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Configurer ma clé API/i }));
    expect(onNavigate).toHaveBeenCalledWith("parametres");
  });

  it("affiche l'alerte hors-ligne et permet de basculer vers Ma Collection", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const onNavigate = vi.fn();
    render(<NumistaSearchPage onNavigate={onNavigate} />);

    expect(screen.getByText("Mode hors-ligne détecté")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Basculer vers Ma Collection/i }),
    );
    expect(onNavigate).toHaveBeenCalledWith("collection");
  });

  it("recherche sur l'API, croise avec IndexedDB, gère l'historique et ouvre la fiche enrichie", async () => {
    localStorage.setItem("nummus_api_key", "test-api-key");

    await replaceCollection(
      [
        {
          numistaId: 687,
          designation: "10 francs Turin (Argent)",
          annee: "1929",
          atelier: "Paris",
          quantite: 2,
          lieuRangement: "Album France",
        },
      ],
      { totalEntries: 1, uniqueTypesCount: 1, lastImportedAt: "2026-11-29T12:00:00Z" },
    );

    const fetchMock = vi.fn((url) => {
      if (url.endsWith("/object_types")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ object_types: [{ id: 147, name: "Pièces" }] }),
        });
      }
      if (url.includes("/types?")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              count: 2,
              types: [
                {
                  id: 687,
                  title: "10 francs Turin",
                  issuer: { code: "france", name: "France" },
                  min_year: 1929,
                  max_year: 1939,
                },
                {
                  id: 999,
                  title: "10 francs Guiraud",
                  issuer: { code: "france", name: "France" },
                  min_year: 1950,
                  max_year: 1958,
                },
              ],
            }),
        });
      }
      if (url.includes("/types/687?")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({
              id: 687,
              title: "10 francs Turin (Argent)",
              issuer: { code: "france", name: "France" },
              weight: 10,
              size: 28,
              composition: { text: "Argent 680‰" },
            }),
        });
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<NumistaSearchPage onNavigate={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Recherche Numista"), {
      target: { value: "10 francs" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Chercher$/i }));

    // N# 687 doit afficher Possédé (x2) grâce au croisement IndexedDB
    await waitFor(() => {
      expect(screen.getByText("10 francs Turin")).toBeInTheDocument();
      expect(screen.getByText("10 francs Guiraud")).toBeInTheDocument();
    });
    expect(screen.getByText("Possédé (x2)")).toBeInTheDocument();

    // Ouverture de la fiche enrichie via GET /types/687?lang=fr
    fireEvent.click(screen.getByText("10 francs Turin"));
    await waitFor(() => {
      expect(screen.getByRole("dialog")).toHaveTextContent("Album France");
      expect(screen.getByRole("dialog")).toHaveTextContent("Argent 680‰");
    });

    fireEvent.click(screen.getByLabelText("Fermer la fiche détaillée"));

    // Retour à l'historique et vérification de la sauvegarde
    fireEvent.click(screen.getByRole("button", { name: /Retour à l'historique/i }));
    expect(screen.getByText("Historique des recherches (1)")).toBeInTheDocument();
    expect(screen.getByText("10 francs")).toBeInTheDocument();
  });
});
