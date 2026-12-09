import assert from "node:assert/strict";
import test from "node:test";

import {
  collectBookmarkUrls,
  deleteBookmarkNodes,
  openBookmarkUrls,
} from "../src/bookmark-context-actions.js";

const nodes = [{
  id: "folder",
  title: "Folder",
  children: [
    { id: "one", title: "One", url: "https://one.example" },
    { id: "nested", title: "Nested", children: [
      { id: "two", title: "Two", url: "https://two.example" },
      { id: "duplicate", title: "One again", url: "https://one.example" },
    ] },
  ],
}];

test("collects unique bookmark URLs recursively in display order", () => {
  assert.deepEqual(collectBookmarkUrls(nodes), ["https://one.example", "https://two.example"]);
});

test("deletes bookmarks and folders independently", async () => {
  const calls = [];
  const browser = { bookmarks: {
    remove: async (id) => calls.push(["remove", id]),
    removeTree: async (id) => calls.push(["removeTree", id]),
  } };
  assert.deepEqual(
    await deleteBookmarkNodes([nodes[0].children[0], nodes[0]], browser),
    { removedIds: ["one", "folder"], failures: [] },
  );
  assert.deepEqual(calls, [["remove", "one"], ["removeTree", "folder"]]);
});

test("opens URLs in a new tab group", async () => {
  const calls = [];
  let nextId = 4;
  const browser = { tabs: {
    create: async (options) => {
      calls.push(["create", options]);
      return { id: nextId++ };
    },
    group: async (options) => calls.push(["group", options]),
  } };
  await openBookmarkUrls(["https://one.example", "https://two.example"], "group", browser);
  assert.deepEqual(calls.at(-1), ["group", { tabIds: [4, 5] }]);
});

test("pairs split-view URLs and leaves an odd final URL as a normal tab", async () => {
  const calls = [];
  let nextId = 10;
  const browser = { tabs: {
    create: async (options) => {
      calls.push(["create", options]);
      return { id: nextId++, index: nextId, windowId: 2 };
    },
    createSplit: async (ids) => calls.push(["split", ids]),
  } };
  await openBookmarkUrls(["https://one", "https://two", "https://three"], "split", browser);
  assert.deepEqual(calls.filter(([kind]) => kind === "split"), [["split", [10, 11]]]);
  assert.equal(calls.filter(([kind]) => kind === "create").length, 3);
});

test("splits one URL with the current Markdeck tab", async () => {
  const calls = [];
  const browser = { tabs: {
    getCurrent: async () => ({ id: 4, index: 2, windowId: 1 }),
    create: async (options) => {
      calls.push(["create", options]);
      return { id: 5 };
    },
    createSplit: async (ids) => calls.push(["split", ids]),
  } };
  await openBookmarkUrls(["https://one"], "split", browser);
  assert.deepEqual(calls, [
    ["create", { url: "https://one", active: false, windowId: 1, index: 3 }],
    ["split", [4, 5]],
  ]);
});
