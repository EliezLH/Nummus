import { describe, expect, it } from "vitest";
import {
  clearCollectionData,
  getAllCollectionItems,
  getAllTypeMediaMap,
  getCachedReferenceData,
  getCollectionItemsByNumistaId,
  getCollectionStats,
  getOwnedVariantsMapByIds,
  replaceCollection,
  requestPersistentStorage,
  saveTypeMediaBatch,
  setCachedReferenceData,
} from "./nummusDb.js";

describe("nummusDb (IndexedDB via fake-indexeddb)", () => {
  it("remplace la collection par lots (> 500 lignes) et met à jour les statistiques", async () => {
    const items = Array.from({ length: 1100 }, (_, i) => ({
      numistaId: (i % 100) + 1,
      pays: "France",
      designation: `Pièce #${i + 1}`,
      annee: String(1900 + (i % 50)),
      quantite: 1,
    }));

    const progressUpdates = [];
    await replaceCollection(
      items,
      {
        totalEntries: 1100,
        uniqueTypesCount: 100,
        lastImportedAt: "2026-11-29T12:00:00.000Z",
        fileName: "export.csv",
        columnsCount: 46,
        renamedDuplicates: [],
      },
      (progress) => progressUpdates.push(progress.percent),
    );

    expect(progressUpdates.at(-1)).toBe(100);
    expect(progressUpdates.length).toBeGreaterThanOrEqual(3);

    const all = await getAllCollectionItems();
    expect(all).toHaveLength(1100);

    const stats = await getCollectionStats();
    expect(stats.totalEntries).toBe(1100);
    expect(stats.uniqueTypesCount).toBe(100);
    expect(stats.fileName).toBe("export.csv");
  });

  it("remplace proprement une ancienne collection et trie les variantes par année", async () => {
    await replaceCollection(
      [
        { numistaId: 687, annee: "1932", atelier: "Paris", quantite: 1 },
        { numistaId: 687, annee: "1929", atelier: "Paris", quantite: 2 },
        { numistaId: 420, annee: "1858", atelier: "", quantite: 1 },
      ],
      { totalEntries: 3, uniqueTypesCount: 2, lastImportedAt: "2026-11-29T12:00:00Z" },
    );

    const byId = await getCollectionItemsByNumistaId(687);
    expect(byId.map((x) => x.annee)).toEqual(["1929", "1932"]);

    const ownedMap = await getOwnedVariantsMapByIds([687, 999999]);
    expect(ownedMap.has(687)).toBe(true);
    expect(ownedMap.has(999999)).toBe(false);
    expect(ownedMap.get(687).map((x) => x.annee)).toEqual(["1929", "1932"]);

    // Nouvel import remplace l'ancien
    await replaceCollection(
      [{ numistaId: 100, annee: "2001", quantite: 1 }],
      { totalEntries: 1, uniqueTypesCount: 1, lastImportedAt: "2026-11-29T13:00:00Z" },
    );
    expect(await getAllCollectionItems()).toHaveLength(1);
    expect(await getCollectionItemsByNumistaId(687)).toEqual([]);

    await clearCollectionData();
    expect(await getAllCollectionItems()).toEqual([]);
    expect((await getCollectionStats()).totalEntries).toBe(0);
  });

  it("gère le cache persistant des référentiels API avec expiration TTL", async () => {
    await setCachedReferenceData("object_types", [{ id: 147, name: "Pièces" }]);
    const fresh = await getCachedReferenceData("object_types", 60_000);
    expect(fresh).toEqual([{ id: 147, name: "Pièces" }]);

    // TTL négatif simule une expiration immédiate
    const expired = await getCachedReferenceData("object_types", -1);
    expect(expired).toBeNull();
  });

  it("mémorise et fusionne les images typeMedia sans écraser les formats HD", async () => {
    await saveTypeMediaBatch([
      {
        numistaId: 687,
        obverseThumbnail: "https://fr.numista.com/687-thumb-obv.jpg",
        reverseThumbnail: "https://fr.numista.com/687-thumb-rev.jpg",
      },
    ]);

    await saveTypeMediaBatch([
      {
        numistaId: 687,
        obversePicture: "https://fr.numista.com/687-hd-obv.jpg",
      },
    ]);

    const mediaMap = await getAllTypeMediaMap();
    expect(mediaMap.get(687)).toMatchObject({
      numistaId: 687,
      obverseThumbnail: "https://fr.numista.com/687-thumb-obv.jpg",
      reverseThumbnail: "https://fr.numista.com/687-thumb-rev.jpg",
      obversePicture: "https://fr.numista.com/687-hd-obv.jpg",
    });
  });

  it("demande le stockage persistant via navigator.storage.persist sans lever d'erreur", async () => {
    const originalStorage = navigator.storage;
    try {
      Object.defineProperty(navigator, "storage", {
        configurable: true,
        value: { persist: async () => true },
      });
      expect(await requestPersistentStorage()).toBe(true);

      Object.defineProperty(navigator, "storage", {
        configurable: true,
        value: undefined,
      });
      expect(await requestPersistentStorage()).toBe(false);
    } finally {
      Object.defineProperty(navigator, "storage", {
        configurable: true,
        value: originalStorage,
      });
    }
  });
});
