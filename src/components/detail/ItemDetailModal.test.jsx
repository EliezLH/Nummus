import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ItemDetailModal, sanitizeCommentsToText } from "./ItemDetailModal.jsx";

describe("ItemDetailModal", () => {
  it("nettoie le HTML des commentaires sans balises dangereuses", () => {
    const cleaned = sanitizeCommentsToText(
      'Ligne 1<br /><b>Texte</b> &amp; <script>alert(1)</script><p>Ligne 2</p>',
    );
    expect(cleaned).not.toContain("<script>");
    expect(cleaned).not.toContain("<b>");
    expect(cleaned).toContain("Ligne 1");
    expect(cleaned).toContain("Texte &");
    expect(cleaned).toContain("Ligne 2");
  });

  it("affiche les sections dans l'ordre croissant d'importance avec toutes les infos API + collection", () => {
    const onClose = vi.fn();
    const apiType = {
      id: 687,
      url: "https://fr.numista.com/687",
      title: "10 francs Turin (Argent)",
      issuer: { code: "france", name: "France" },
      min_year: 1929,
      max_year: 1939,
      value: { text: "10 Francs", currency: { name: "Franc", full_name: "Franc (1795-1959)" } },
      demonetization: { is_demonetized: true, demonetization_date: "1960-01-01" },
      series: "Type Turin",
      tags: ["Allégorie", "Épi de blé"],
      comments: "Note catalogue<br />Deuxième ligne",
      obverse: {
        description: "Tête laurée de la République à droite",
        lettering: "REPUBLIQUE FRANCAISE",
        engravers: ["Pierre Turin"],
        picture: "https://fr.numista.com/obv.jpg",
      },
      reverse: {
        description: "Valeur faciale entre deux épis",
        lettering: "10 FRANCS 1929",
        picture: "https://fr.numista.com/rev.jpg",
      },
      shape: "Ronde",
      weight: 10,
      size: 28,
      thickness: 1.8,
      composition: { text: "Argent 680‰" },
    };

    const ownedVariants = [
      {
        id: 1,
        numistaId: 687,
        annee: "1929",
        atelier: "Paris",
        etat_exemplaire: "TTB",
        quantite: 2,
        lieuRangement: "Classeur A",
        prixEstime: "14 EUR",
        serviceGrading: "PCGS",
        numeroSlab: "998877",
      },
    ];

    render(
      <ItemDetailModal
        item={apiType}
        ownedVariants={ownedVariants}
        onClose={onClose}
      />,
    );

    expect(screen.getByText("Possédé (x2)")).toBeInTheDocument();
    expect(screen.getByText("N# 687")).toBeInTheDocument();
    expect(screen.getByText("Type Turin")).toBeInTheDocument();
    expect(screen.getByText("Tête laurée de la République à droite")).toBeInTheDocument();
    expect(screen.getByText("Pierre Turin")).toBeInTheDocument();
    expect(screen.getByText("Classeur A")).toBeInTheDocument();
    expect(screen.getByText("998877")).toBeInTheDocument();

    // Vérifie l'ordre croissant d'importance dans le DOM :
    // Contexte -> Descriptions -> Caractéristiques -> Dans ma collection
    const dialog = screen.getByRole("dialog");
    const html = dialog.innerHTML;
    expect(html.indexOf("Contexte")).toBeLessThan(html.indexOf("Descriptions iconographiques"));
    expect(html.indexOf("Descriptions iconographiques")).toBeLessThan(html.indexOf("Caractéristiques techniques"));
    expect(html.indexOf("Caractéristiques techniques")).toBeLessThan(html.indexOf("Dans ma collection"));

    const link = screen.getByRole("link", { name: /Voir sur Numista/i });
    expect(link).toHaveAttribute("href", "https://fr.numista.com/687");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
