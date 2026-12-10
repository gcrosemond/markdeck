import assert from "node:assert/strict";
import test from "node:test";

import {
  cleanupOrphanCustomIcons,
  collectBookmarkNodeIds,
  customIconStorageKey,
  loadCustomIconRecords,
  moveCustomIconRecords,
  removeCustomIconRecords,
} from "../src/custom-icon-storage.js";

function fakeBrowser(initial = {}) {
  const values = { ...initial };
  return {
    values,
    storage: {
      local: {
        async get(keys) {
          const names = Array.isArray(keys) ? keys : [keys];
          return Object.fromEntries(
            names.filter((key) => values[key] !== undefined)
              .map((key) => [key, values[key]]),
          );
        },
        async getKeys() {
          return Object.keys(values);
        },
        async set(update) {
          Object.assign(values, update);
        },
        async remove(keys) {
          for (const key of Array.isArray(keys) ? keys : [keys]) {
            delete values[key];
          }
        },
      },
    },
  };
}

test("loads individual image records over legacy values", async () => {
  const browser = fakeBrowser({
    customIcons: {
      one: { src: "legacy" },
      two: { src: "legacy-two" },
    },
    [customIconStorageKey("one")]: { src: "individual" },
  });

  assert.deepEqual(await loadCustomIconRecords(browser), {
    one: { src: "individual" },
    two: { src: "legacy-two" },
  });
});

test("moves image records without depending on bookmark titles", async () => {
  const browser = fakeBrowser({
    [customIconStorageKey("virtual:old")]: { src: "data:image/png;base64,abc" },
  });

  await moveCustomIconRecords([["virtual:old", "virtual:new"]], browser);

  assert.equal(browser.values[customIconStorageKey("virtual:old")], undefined);
  assert.deepEqual(browser.values[customIconStorageKey("virtual:new")], {
    src: "data:image/png;base64,abc",
  });
});

test("removes individual and legacy image records for deleted bookmarks", async () => {
  const browser = fakeBrowser({
    customIcons: { gone: { src: "legacy" }, kept: { src: "kept" } },
    [customIconStorageKey("gone")]: { src: "individual" },
  });

  await removeCustomIconRecords(["gone"], browser);

  assert.equal(browser.values[customIconStorageKey("gone")], undefined);
  assert.deepEqual(browser.values.customIcons, { kept: { src: "kept" } });
});

test("collects every image record id from an externally deleted folder", () => {
  assert.deepEqual(collectBookmarkNodeIds({
    id: "folder",
    children: [
      { id: "bookmark", url: "https://example.com" },
      { id: "nested", children: [{ id: "deep", url: "https://deep.example" }] },
    ],
  }), ["folder", "bookmark", "nested", "deep"]);
});

test("cleanup removes only orphan individual image records", async () => {
  const browser = fakeBrowser({
    [customIconStorageKey("kept")]: { src: "kept" },
    [customIconStorageKey("orphan")]: { src: "orphan" },
  });
  const progress = [];

  const result = await cleanupOrphanCustomIcons(
    new Set(["kept"]),
    browser,
    (value) => progress.push(value),
  );

  assert.deepEqual(result, { total: 1, processed: 1, removed: 1 });
  assert.equal(browser.values[customIconStorageKey("kept")].src, "kept");
  assert.equal(browser.values[customIconStorageKey("orphan")], undefined);
  assert.deepEqual(progress.at(-1), { total: 1, processed: 1, removed: 1 });
});
