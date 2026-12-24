import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getAllCollectionItems, replaceCollection } from "../db/nummusDb.js";
import { SettingsPage } from "./SettingsPage.jsx";

describe("SettingsPage", () => {
  it("importe un CSV valide, rejette un CSV invalide sans effacer la base et gère la réinitialisation", async () => {
    const onCollectionChanged = vi.fn();
    render(<SettingsPage onCollectionChanged={onCollectionChanged} />);

    const fileInput = screen.getByLabelText("Sélectionner un fichier CSV Numista");

    const validCsv = [
      '"Pays","Émetteur","Devise","Valeur faciale","Numéro N# (avec lien)","Désignation","Poids","Orientation","État","Année","Atelier","Quantité","Poids","Orientation","État"',
      '"France","France","Franc","10 Francs","N# 687","10 francs Turin","10","Monnaie","TTB","1929","Paris","2","9.98","6h","MS63"',
    ].join("\n");

    const validFile = new File([validCsv], "numista.csv", { type: "text/csv" });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(
      () => {
        expect(screen.getByRole("status")).toHaveTextContent(
          "Import terminé : 1 entrées (1 types N# uniques).",
        );
      },
      { timeout: 4000 },
    );
    expect(onCollectionChanged).toHaveBeenCalledTimes(1);
    expect(await getAllCollectionItems()).toHaveLength(1);

    // Import d'un CSV invalide : doit échouer sans écraser l'entrée existante
    const badFile = new File(['"ColA","ColB"\n"1","2"'], "invalide.csv", {
      type: "text/csv",
    });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(
      () => {
        expect(screen.getByRole("alert")).toHaveTextContent(
          /Numéro N# \(avec lien\)/,
        );
      },
      { timeout: 4000 },
    );
    expect(await getAllCollectionItems()).toHaveLength(1);

    // Réinitialisation en 2 étapes
    fireEvent.click(screen.getByRole("button", { name: /Supprimer les données/i }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmer l'effacement/i }));

    await waitFor(
      async () => {
        expect(await getAllCollectionItems()).toHaveLength(0);
      },
      { timeout: 4000 },
    );
    expect(onCollectionChanged).toHaveBeenCalledTimes(2);
  });

  it("sauvegarde la clé API, bascule l'affichage et teste la connexion API", async () => {
    const onApiConfigChanged = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ count: 1234, types: [] }),
        }),
      ),
    );

    render(<SettingsPage onApiConfigChanged={onApiConfigChanged} />);

    const apiInput = screen.getByLabelText("Clé API Numista");
    expect(apiInput).toHaveAttribute("type", "password");

    fireEvent.click(screen.getByLabelText("Afficher la clé API"));
    expect(apiInput).toHaveAttribute("type", "text");

    fireEvent.change(apiInput, { target: { value: "ma-cle-api" } });
    expect(localStorage.getItem("nummus_api_key")).toBe("ma-cle-api");
    expect(onApiConfigChanged).toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole("button", { name: /Tester la connexion API/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        "Connexion réussie à l'API Numista !",
      );
    });
  });

  it("bloque le test API si l'appareil est hors-ligne", async () => {
    await replaceCollection(
      [{ numistaId: 1, designation: "Test", quantite: 1 }],
      { totalEntries: 1, uniqueTypesCount: 1, lastImportedAt: "2026-11-29T12:00:00Z" },
    );
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));

    render(<SettingsPage />);
    fireEvent.change(screen.getByLabelText("Clé API Numista"), {
      target: { value: "ma-cle" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Tester la connexion API/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/hors-ligne/i);
    });
  });
});
