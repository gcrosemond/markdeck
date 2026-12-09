import assert from "node:assert/strict";
import test from "node:test";

import { openMarkdeck } from "../src/background.js";

function fakeBrowser(tabId, getTab) {
  const calls = [];

  return {
    calls,
    storage: {
      session: {
        get: async () => ({ markdeckTabId: tabId }),
        remove: async (key) => calls.push(["remove", key]),
        set: async (value) => calls.push(["set", value]),
      },
    },
    tabs: {
      get: getTab,
      update: async (id, value) => calls.push(["updateTab", id, value]),
      create: async (value) => {
        calls.push(["create", value]);
        return { id: 12 };
      },
    },
    windows: {
      update: async (id, value) => calls.push(["updateWindow", id, value]),
    },
  };
}

test("focuses the existing Markdeck tab", async () => {
  const browser = fakeBrowser(7, async () => ({ id: 7, windowId: 3 }));

  await openMarkdeck(browser);

  assert.deepEqual(browser.calls, [
    ["updateWindow", 3, { focused: true }],
    ["updateTab", 7, { active: true }],
  ]);
});

test("opens a new tab when the previous one was closed", async () => {
  const browser = fakeBrowser(7, async () => {
    throw new Error("No tab with id: 7");
  });

  await openMarkdeck(browser);

  assert.deepEqual(browser.calls, [
    ["remove", "markdeckTabId"],
    ["create", { url: "src/bookmarks.html" }],
    ["set", { markdeckTabId: 12 }],
  ]);
});
