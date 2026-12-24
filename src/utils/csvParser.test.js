import { describe, expect, it } from "vitest";
import {
  buildHeaderMapping,
  extractNumistaId,
  transformNumistaCsvRows,
} from "./csvParser.js";

const EXACT_46_HEADERS = [
  "Pays",
  "Émetteur",
  "Autorité émettrice",
  "Devise",
  "Valeur faciale",
  "Référence",
  "Numéro N# (avec lien)",
  "Désignation",
  "Type",
  "Années",
  "Forme",
  "Composition",
  "Poids",
  "Diamètre",
  "Longueur",
  "Largeur",
  "Épaisseur",
  "Orientation",
  "Année",
  "Année grégorienne",
  "Atelier",
  "Différents",
  "Références",
  "Commentaire",
  "Quantité",
  "À échanger",
  "État",
  "Collection",
  "Du set",
  "Prix d'achat (EUR)",
  "Prix estimé (EUR)",
  "Commentaire privé",
  "Commentaire public",
  "Lieu de rangement",
  "Lieu d'acquisition",
  "Date d'acquisition",
  "Numéro de série",
  "ID interne",
  "Poids",
  "Dimensions",
  "Orientation",
  "Service de grading",
  "État",
  "Détails",
  "Numéro de slab",
  "Sticker CAC",
];

describe("csvParser — format exact 46 colonnes Numista", () => {
  it("extrait un entier pur depuis différents formats de N#", () => {
    expect(extractNumistaId("N# 5200")).toBe(5200);
    expect(extractNumistaId("N#687")).toBe(687);
    expect(extractNumistaId("5200")).toBe(5200);
    expect(extractNumistaId("")).toBeNull();
    expect(extractNumistaId(null)).toBeNull();
  });

  it("renomme les colonnes en doublon sans aucun écrasement sur les 46 colonnes", () => {
    const headersWithBom = [...EXACT_46_HEADERS];
    headersWithBom[0] = `\uFEFF${headersWithBom[0]}`;

    const mapping = buildHeaderMapping(headersWithBom);

    expect(headersWithBom).toHaveLength(46);
    expect(mapping.numistaColumnIndex).toBe(6);
    expect(mapping.uniqueKeys).toHaveLength(46);
    expect(new Set(mapping.uniqueKeys).size).toBe(46);
    expect(mapping.renamedDuplicates.map((d) => d.original)).toEqual([
      "Poids",
      "Orientation",
      "État",
    ]);
    expect(mapping.uniqueKeys[12]).toBe("poids_catalogue");
    expect(mapping.uniqueKeys[38]).toBe("poids_exemplaire");
    expect(mapping.uniqueKeys[17]).toBe("orientation_catalogue");
    expect(mapping.uniqueKeys[40]).toBe("orientation_exemplaire");
    expect(mapping.uniqueKeys[26]).toBe("etat_exemplaire");
    expect(mapping.uniqueKeys[42]).toBe("etat_grading");
  });

  it("mappe toutes les 46 colonnes et gère les prix avec devise et les variantes", () => {
    const row1 = [
      "France",
      "France",
      "Troisième République (1870-1940)",
      "Franc (1795-1959)",
      "10 Francs",
      "F. 360",
      "N# 687",
      "10 francs Turin (Argent)",
      "Pièce courante",
      "1929-1939",
      "Ronde",
      "Argent 680‰",
      "10",
      "28",
      "",
      "",
      "1.8",
      "Frappe monnaie ↑↓",
      "1929",
      "1929",
      "Paris",
      "Corne d'abondance",
      "F. 360/1",
      "Première année",
      "2",
      "Non",
      "TTB",
      "Principale",
      "Non",
      "8.50",
      "14.00",
      "Achetée en brocante",
      "Belle patine",
      "Classeur A - Page 3",
      "Vannes",
      "2025-06-14",
      "SN-01",
      "INT-42",
      "9.98",
      "28.0 mm",
      "6h",
      "PCGS",
      "AU55",
      "Cleaned",
      "12345678",
      "Green",
    ];

    const row2 = [...row1];
    row2[18] = "1930";
    row2[19] = "1930";
    row2[24] = "1";
    row2[26] = "SUP";

    const result = transformNumistaCsvRows([EXACT_46_HEADERS, row1, row2]);

    expect(result.stats.totalEntries).toBe(2);
    expect(result.stats.uniqueTypesCount).toBe(1);
    expect(result.stats.columnsCount).toBe(46);

    const item = result.items[0];
    expect(item.numistaId).toBe(687);
    expect(item.autoriteEmettrice).toBe("Troisième République (1870-1940)");
    expect(item.forme).toBe("Ronde");
    expect(item.diametre).toBe("28");
    expect(item.epaisseur).toBe("1.8");
    expect(item.reference).toBe("F. 360");
    expect(item.referencesEmission).toBe("F. 360/1");
    expect(item.quantite).toBe(2);
    expect(item.aEchanger).toBe("Non");
    expect(item.collectionNom).toBe("Principale");
    expect(item.prixAchat).toBe("8.50 EUR");
    expect(item.prixEstime).toBe("14.00 EUR");
    expect(item.lieuRangement).toBe("Classeur A - Page 3");
    expect(item.lieuAcquisition).toBe("Vannes");
    expect(item.dateAcquisition).toBe("2025-06-14");
    expect(item.numeroSerie).toBe("SN-01");
    expect(item.idInterne).toBe("INT-42");
    expect(item.poids_catalogue).toBe("10");
    expect(item.poids_exemplaire).toBe("9.98");
    expect(item.dimensionsExemplaire).toBe("28.0 mm");
    expect(item.orientation_catalogue).toBe("Frappe monnaie ↑↓");
    expect(item.orientation_exemplaire).toBe("6h");
    expect(item.serviceGrading).toBe("PCGS");
    expect(item.etat_exemplaire).toBe("TTB");
    expect(item.etat_grading).toBe("AU55");
    expect(item.detailsGrading).toBe("Cleaned");
    expect(item.numeroSlab).toBe("12345678");
    expect(item.stickerCac).toBe("Green");
    expect(Object.keys(item.colonnesBrutes)).toHaveLength(46);
  });

  it("rejette un CSV vide, sans données ou sans la colonne Numéro N#", () => {
    expect(() => transformNumistaCsvRows([])).toThrow(/vide/i);
    expect(() => transformNumistaCsvRows([EXACT_46_HEADERS])).toThrow(/vide/i);
    expect(() =>
      transformNumistaCsvRows([EXACT_46_HEADERS, ["", ""]]),
    ).toThrow(/aucune entrée/i);
    expect(() =>
      transformNumistaCsvRows([
        ["Pays", "Année"],
        ["France", "1929"],
      ]),
    ).toThrow(/Numéro N# \(avec lien\)/);
  });
});
