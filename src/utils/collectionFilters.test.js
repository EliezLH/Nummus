import { describe, expect, it } from "vitest";
import {
  compareVariantsChronologically,
  countOwnedQuantity,
  extractFilterOptions,
  filterCollectionItems,
  getVariantsByNumistaId,
  groupItemsByNumistaId,
  sanitizeSignedNumberInput,
} from "./collectionFilters.js";

const SAMPLE_ITEMS = [
  {
    id: 1,
    numistaId: 687,
    pays: "France",
    emetteur: "France",
    designation: "10 francs Turin (Argent)",
    type: "Pièce courante",
    valeurFaciale: "10 Francs",
    devise: "Franc (1795-1959)",
    annee: "1931",
    anneeGregorienne: "1931",
    reference: "F. 360",
    composition: "Argent 680‰",
    atelier: "Paris",
    quantite: 1,
  },
  {
    id: 2,
    numistaId: 687,
    pays: "France",
    emetteur: "France",
    designation: "10 francs Turin (Argent)",
    type: "Pièce courante",
    valeurFaciale: "10 Francs",
    devise: "Franc (1795-1959)",
    annee: "1929",
    anneeGregorienne: "1929",
    reference: "F. 360",
    composition: "Argent 680‰",
    atelier: "Paris",
    quantite: 2,
  },
  {
    id: 3,
    numistaId: 91,
    pays: "États-Unis",
    emetteur: "États-Unis",
    designation: "1 Dollar Écu Morgan",
    type: "Pièce courante",
    valeurFaciale: "1 Dollar",
    devise: "Dollar (1792-présent)",
    annee: "1889",
    anneeGregorienne: "1889",
    reference: "KM# 110",
    composition: "Argent 900‰",
    atelier: "Philadelphie",
    quantite: 1,
  },
];

describe("collectionFilters", () => {
  it("extrait les options des 5 filtres triées sans doublons", () => {
    const opts = extractFilterOptions(SAMPLE_ITEMS);

    expect(opts.pays).toEqual(["États-Unis", "France"]);
    expect(opts.annees).toEqual(["1889", "1929", "1931"]);
    expect(opts.valeursFaciales).toEqual(["1 Dollar", "10 Francs"]);
    expect(opts.types).toEqual(["Pièce courante"]);
    expect(opts.compositions).toEqual(["Argent 680‰", "Argent 900‰"]);
  });

  it("filtre par texte sans accent, numéro N# et critères combinés", () => {
    expect(filterCollectionItems(SAMPLE_ITEMS, { query: "ecu" })).toHaveLength(1);
    expect(filterCollectionItems(SAMPLE_ITEMS, { query: "etats" })).toHaveLength(1);
    expect(filterCollectionItems(SAMPLE_ITEMS, { query: "N# 687" })).toHaveLength(2);
    expect(filterCollectionItems(SAMPLE_ITEMS, { query: "91" })).toHaveLength(1);

    const combined = filterCollectionItems(SAMPLE_ITEMS, {
      pays: "France",
      annee: "1929",
      composition: "Argent 680‰",
    });
    expect(combined).toHaveLength(1);
    expect(combined[0].id).toBe(2);
  });

  it("nettoie les saisies numériques signées (chiffres uniquement et '-' au début)", () => {
    expect(sanitizeSignedNumberInput("1929")).toBe("1929");
    expect(sanitizeSignedNumberInput("-44")).toBe("-44");
    expect(sanitizeSignedNumberInput("19a29-b")).toBe("1929");
    expect(sanitizeSignedNumberInput("-4a4-5")).toBe("-445");
    expect(sanitizeSignedNumberInput("abc")).toBe("");
  });

  it("filtre par année (y compris av. J.-C.), valeur faciale numérique et N# direct", () => {
    const extended = [
      ...SAMPLE_ITEMS,
      {
        id: 10,
        numistaId: 500,
        pays: "Rome antique",
        designation: "Denier Jules César",
        valeurFaciale: "100 Deniers",
        annee: "-44",
        anneeGregorienne: "-44",
        quantite: 1,
      },
    ];

    expect(filterCollectionItems(extended, { annee: "-44" })).toHaveLength(1);
    expect(filterCollectionItems(extended, { annee: "-" })).toHaveLength(4);
    expect(
      filterCollectionItems(extended, { valeurFaciale: "10" }).map((i) => i.numistaId),
    ).toEqual([687, 687]);
    expect(
      filterCollectionItems(extended, { numistaNumber: "N# 500" }).map((i) => i.id),
    ).toEqual([10]);

    const typed = [
      { id: 1, type: "Pièce courante" },
      { id: 2, type: "Pièce commémorative" },
      { id: 3, type: "Billet" },
    ];
    expect(
      filterCollectionItems(typed, { types: ["Pièce courante", "Billet"] }).map(
        (i) => i.id,
      ),
    ).toEqual([1, 3]);
    expect(filterCollectionItems(typed, { types: [] })).toHaveLength(3);
  });

  it("trie les variantes chronologiquement et somme les quantités", () => {
    const variants = getVariantsByNumistaId(SAMPLE_ITEMS, SAMPLE_ITEMS[0]);
    expect(variants.map((v) => v.annee)).toEqual(["1929", "1931"]);
    expect(countOwnedQuantity(variants)).toBe(3);

    expect(
      [...SAMPLE_ITEMS.slice(0, 2)].sort(compareVariantsChronologically).map((v) => v.annee),
    ).toEqual(["1929", "1931"]);
  });

  it("regroupe les cartes par numéro Numista sans perdre les lignes sans N#", () => {
    const withNull = [
      ...SAMPLE_ITEMS,
      { id: 4, numistaId: null, designation: "Jeton inconnu A", quantite: 1 },
      { id: 5, numistaId: null, designation: "Jeton inconnu B", quantite: 1 },
    ];
    const groups = groupItemsByNumistaId(withNull);

    expect(groups).toHaveLength(4);
    expect(groups[0].representative.numistaId).toBe(687);
    expect(groups[0].totalQuantity).toBe(3);
    expect(groups[1].representative.numistaId).toBe(91);
    expect(groups[1].totalQuantity).toBe(1);
  });
});
