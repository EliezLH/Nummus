import { describe, expect, it, vi } from "vitest";
import { getAllTypeMediaMap } from "../db/nummusDb.js";
import {
  buildNumistaRequestUrl,
  getCatalogues,
  getIssuers,
  getNumistaTypeDetails,
  getObjectTypes,
  mapHttpError,
  parseDirectNumistaId,
  resolveCatalogueReference,
  resolveIssuerCode,
  searchNumistaCatalogue,
  testNumistaConnection,
} from "./numistaApi.js";
import {
  MAX_SEARCH_HISTORY_ITEMS,
  mergeSearchHistory,
} from "../utils/storage.js";

function mockJsonResponse(data, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(data),
  });
}

describe("numistaApi & storage", () => {
  it("construit les URL directes et avec proxy CORS", () => {
    expect(
      buildNumistaRequestUrl("/types", { lang: "fr", q: "turin", count: 25 }),
    ).toBe("https://api.numista.com/v3/types?lang=fr&q=turin&count=25");

    expect(
      buildNumistaRequestUrl(
        "/types/687",
        { lang: "fr" },
        "https://proxy.example.com/?url=",
      ),
    ).toBe(
      "https://proxy.example.com/?url=https%3A%2F%2Fapi.numista.com%2Fv3%2Ftypes%2F687%3Flang%3Dfr",
    );

    expect(
      buildNumistaRequestUrl(
        "/types/687",
        { lang: "fr" },
        "https://proxy.example.com/v3/",
      ),
    ).toBe("https://proxy.example.com/v3/types/687?lang=fr");
  });

  it("reconnaît les numéros N# et résout émetteurs/références", () => {
    expect(parseDirectNumistaId("N# 687")).toBe(687);
    expect(parseDirectNumistaId("5200")).toBe(5200);
    expect(parseDirectNumistaId("10 francs Turin")).toBeNull();

    const issuers = [
      { code: "france", name: "France" },
      { code: "etats-unis", name: "États-Unis" },
    ];
    expect(resolveIssuerCode("États-Unis", issuers)).toEqual({
      issuerCode: "etats-unis",
    });
    expect(resolveIssuerCode("Etats Unis", issuers)).toEqual({
      fallbackQuery: "Etats Unis",
    });

    const catalogues = [{ id: 3, code: "KM", title: "KM" }];
    expect(resolveCatalogueReference("KM# 955", catalogues)).toEqual({
      catalogue: 3,
      number: "955",
    });
    expect(resolveCatalogueReference("INCONNU 12", catalogues)).toEqual({
      fallbackQuery: "INCONNU 12",
    });
  });

  it("envoie Numista-API-Key et lang=fr, puis met en cache les miniatures", async () => {
    const fetchMock = vi.fn((url, init) => {
      expect(init.headers["Numista-API-Key"]).toBe("secret-key");
      expect(url).toContain("lang=fr");
      return mockJsonResponse({
        count: 1,
        types: [
          {
            id: 687,
            title: "10 francs Turin",
            issuer: { code: "france", name: "France" },
            obverse_thumbnail: "https://fr.numista.com/thumb-obv.jpg",
            reverse_thumbnail: "https://fr.numista.com/thumb-rev.jpg",
          },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await searchNumistaCatalogue(
      { q: "turin" },
      { apiKey: "secret-key" },
    );

    expect(res.count).toBe(1);
    expect(res.types[0].id).toBe(687);

    const mediaMap = await getAllTypeMediaMap();
    expect(mediaMap.get(687)?.obverseThumbnail).toBe(
      "https://fr.numista.com/thumb-obv.jpg",
    );
  });

  it("route une recherche N# directe vers GET /types/{type_id}?lang=fr", async () => {
    const fetchMock = vi.fn((url) => {
      expect(url).toBe("https://api.numista.com/v3/types/687?lang=fr");
      return mockJsonResponse({
        id: 687,
        title: "10 francs Turin",
        obverse: {
          picture: "https://fr.numista.com/hd-obv.jpg",
          thumbnail: "https://fr.numista.com/thumb-obv.jpg",
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await searchNumistaCatalogue(
      { numistaNumber: "N# 687" },
      { apiKey: "secret-key" },
    );
    expect(res.count).toBe(1);
    expect(res.types[0]._fullType.id).toBe(687);
  });

  it("persiste /object_types, /issuers et /catalogues dans IndexedDB sans rappel réseau", async () => {
    const fetchMock = vi.fn((url) => {
      if (url.endsWith("/object_types")) {
        return mockJsonResponse({ object_types: [{ id: 147, name: "Pièces" }] });
      }
      if (url.includes("/issuers?lang=fr")) {
        return mockJsonResponse({ issuers: [{ code: "france", name: "France" }] });
      }
      return mockJsonResponse({ catalogues: [{ id: 3, code: "KM", title: "KM" }] });
    });
    vi.stubGlobal("fetch", fetchMock);

    await getObjectTypes({ apiKey: "k" });
    await getObjectTypes({ apiKey: "k" });
    await getIssuers({ apiKey: "k" });
    await getIssuers({ apiKey: "k" });
    await getCatalogues({ apiKey: "k" });
    await getCatalogues({ apiKey: "k" });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("traduit les erreurs 401, 404, 429 et réseau/CORS", async () => {
    expect(mapHttpError(401).code).toBe("UNAUTHORIZED");
    expect(mapHttpError(404).code).toBe("NOT_FOUND");
    expect(mapHttpError(429).code).toBe("RATE_LIMIT");

    vi.stubGlobal(
      "fetch",
      vi.fn(() => mockJsonResponse({ error_message: "Invalid API key" }, 401)),
    );
    await expect(testNumistaConnection({ apiKey: "bad" })).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    await expect(
      getNumistaTypeDetails(687, { apiKey: "k" }),
    ).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("déduplique et limite l'historique à 20 entrées", () => {
    let history = [];
    for (let i = 1; i <= 25; i++) {
      history = mergeSearchHistory(history, {
        label: `R${i}`,
        criteria: { q: `q-${i}` },
      });
    }
    expect(history).toHaveLength(MAX_SEARCH_HISTORY_ITEMS);
    expect(history[0].label).toBe("R25");

    history = mergeSearchHistory(history, {
      label: "R10",
      criteria: { q: "q-10" },
    });
    expect(history).toHaveLength(MAX_SEARCH_HISTORY_ITEMS);
    expect(history[0].label).toBe("R10");
  });
});
