import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { nummusDb } from "../db/nummusDb.js";
import { clearNumistaMemoryCaches } from "../services/numistaApi.js";

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  clearNumistaMemoryCaches();
  await Promise.all([
    nummusDb.collection.clear(),
    nummusDb.metadata.clear(),
    nummusDb.typeMedia.clear(),
  ]);
});
