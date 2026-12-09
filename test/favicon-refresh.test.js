import assert from "node:assert/strict";
import test from "node:test";

import {
  createFaviconRefreshQueue,
  refreshFaviconSource,
} from "../src/favicon-refresh.js";

test("reloads a temporary tab without cache and closes it", async () => {
  const calls = [];
  const browser = {
    tabs: {
      create: async (options) => {
        calls.push(["create", options]);
        return { id: 8 };
      },
      reload: async (id, options) => calls.push(["reload", id, options]),
      remove: async (id) => calls.push(["remove", id]),
    },
  };

  await refreshFaviconSource("https://example.com", browser, async (id, startReload) => {
    calls.push(["wait", id]);
    await startReload();
  });

  assert.deepEqual(calls, [
    ["create", { url: "https://example.com", active: false }],
    ["wait", 8],
    ["reload", 8, { bypassCache: true }],
    ["remove", 8],
  ]);
});

test("closes the temporary tab when refresh fails", async () => {
  const calls = [];
  const browser = {
    tabs: {
      create: async () => ({ id: 8 }),
      reload: async () => {
        throw new Error("reload failed");
      },
      remove: async (id) => calls.push(["remove", id]),
    },
  };

  await assert.rejects(
    refreshFaviconSource("https://example.com", browser, (_id, startReload) => startReload()),
    /reload failed/,
  );
  assert.deepEqual(calls, [["remove", 8]]);
});

test("caps simultaneous favicon refreshes and queues the rest", async () => {
  let active = 0;
  let maximumActive = 0;
  const releases = [];
  let nextId = 1;
  const browser = { tabs: {
    create: async () => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      return { id: nextId++ };
    },
    reload: async () => new Promise((resolve) => releases.push(resolve)),
    remove: async () => { active -= 1; },
  } };
  const refresh = createFaviconRefreshQueue(2);
  const jobs = ["one", "two", "three"].map((url) => (
    refresh(`https://${url}.example`, browser, (_id, reload) => reload())
  ));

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
  await Promise.all(jobs);
  assert.equal(maximumActive, 2);
});
