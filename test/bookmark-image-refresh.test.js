import assert from "node:assert/strict";
import test from "node:test";

import {
  fetchBookmarkCustomImage,
  mapWithConcurrency,
  refreshBookmarkImages,
} from "../src/bookmark-image-refresh.js";

test("extracts a rule image in a temporary tab and closes it", async () => {
  const calls = [];
  const browser = {
    tabs: {
      create: async (options) => {
        calls.push(["create", options]);
        return { id: 8 };
      },
      update: async (id, options) => calls.push(["update", id, options]),
      sendMessage: async (id, message) => {
        calls.push(["message", id, message]);
        return { ok: true, url: "https://images.example/cover.jpg" };
      },
      remove: async (id) => calls.push(["remove", id]),
    },
  };

  const result = await fetchBookmarkCustomImage(
    { id: "bookmark", url: "https://example.com" },
    [{ id: "rule" }],
    browser,
    async () => ({
      ok: true,
      blob: async () => new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" }),
    }),
    async (id, navigate) => {
    calls.push(["wait", id]);
      await navigate();
    },
  );

  assert.deepEqual(calls, [
    ["create", { active: false }],
    ["wait", 8],
    ["update", 8, { url: "https://example.com" }],
    ["message", 8, {
      type: "markdeck:extract-page-image",
      rules: [{ id: "rule" }],
    }],
    ["remove", 8],
  ]);
  assert.match(result.icon.src, /^data:image\/jpeg;base64,/);
});

test("closes the temporary tab when no rule image is found", async () => {
  const calls = [];
  const browser = {
    tabs: {
      create: async () => ({ id: 8 }),
      update: async () => {},
      sendMessage: async () => ({ ok: false, error: "No image" }),
      remove: async (id) => calls.push(["remove", id]),
    },
  };

  await assert.rejects(
    fetchBookmarkCustomImage(
      { id: "bookmark", url: "https://example.com" },
      [],
      browser,
      fetch,
      (_id, navigate) => navigate(),
    ),
    /No image/,
  );
  assert.deepEqual(calls, [["remove", 8]]);
});

test("refreshes the favicon and keeps success when no custom image matches", async () => {
  const calls = [];
  const browser = {
    tabs: {
      create: async (options) => {
        calls.push(["create", options]);
        return { id: 8 };
      },
      reload: async (id, options) => calls.push(["reload", id, options]),
      sendMessage: async () => ({ ok: false, error: "No image" }),
      remove: async (id) => calls.push(["remove", id]),
    },
  };
  const result = await refreshBookmarkImages(
    { id: "bookmark", url: "https://example.com" },
    [],
    browser,
    fetch,
    async (id, reload) => {
      calls.push(["wait", id]);
      await reload();
    },
  );

  assert.deepEqual(calls, [
    ["create", { url: "https://example.com", active: false }],
    ["wait", 8],
    ["reload", 8, { bypassCache: true }],
    ["remove", 8],
  ]);
  assert.match(result.imageError.message, /No image/);
});

test("caps concurrent image refresh work", async () => {
  let active = 0;
  let maximumActive = 0;
  const releases = [];
  const task = async (value) => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => releases.push(resolve));
    active -= 1;
    return value;
  };
  const jobs = mapWithConcurrency(["one", "two", "three"], 2, task);

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(maximumActive, 2);
  assert.equal(releases.length, 2);
  releases.shift()();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(releases.length, 2);
  while (releases.length > 0) {
    releases.shift()();
    await new Promise((resolve) => setImmediate(resolve));
  }
  const results = await jobs;
  assert.equal(maximumActive, 2);
  assert.deepEqual(results.map((result) => result.value), ["one", "two", "three"]);
});
