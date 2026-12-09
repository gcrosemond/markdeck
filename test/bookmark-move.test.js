import assert from "node:assert/strict";
import test from "node:test";

import {
  anchoredBookmarkOrder,
  copyBookmarkNodes,
  copyBookmarks,
  moveBookmarks,
  parseDraggedBookmarkIds,
  reorderBookmarks,
} from "../src/bookmark-move.js";

test("anchors a visible bookmark group at its earliest native position", () => {
  assert.deepEqual(
    anchoredBookmarkOrder(["other-1", "b", "other-2", "a", "c"], ["a", "b", "c"]),
    { bookmarkIds: ["a", "b", "c"], startIndex: 1 },
  );
  assert.equal(anchoredBookmarkOrder(["a"], ["missing"]), undefined);
});

test("validates and deduplicates dragged bookmark IDs", () => {
  assert.deepEqual(parseDraggedBookmarkIds('["1","2","1"]'), ["1", "2"]);
  assert.deepEqual(parseDraggedBookmarkIds('["1",2]'), []);
  assert.deepEqual(parseDraggedBookmarkIds("not json"), []);
});

test("persists bookmark order by moving each item to its final index", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      move: async (id, destination) => calls.push([id, destination]),
    },
  };

  assert.deepEqual(await reorderBookmarks(["3", "1", "2"], "folder", browser), {
    movedIds: ["3", "1", "2"],
    failures: [],
  });
  assert.deepEqual(calls, [
    ["3", { parentId: "folder", index: 0 }],
    ["1", { parentId: "folder", index: 1 }],
    ["2", { parentId: "folder", index: 2 }],
  ]);
});

test("persists a bookmark group from a native anchor", async () => {
  const calls = [];
  const browser = { bookmarks: { move: async (id, destination) => calls.push([id, destination]) } };

  await reorderBookmarks(["a", "b"], "folder", browser, 3);

  assert.deepEqual(calls, [
    ["a", { parentId: "folder", index: 3 }],
    ["b", { parentId: "folder", index: 4 }],
  ]);
});

test("makes a nonconsecutive visible group consecutive after sorting", async () => {
  const items = ["other-1", "b", "other-2", "a", "c"];
  const browser = { bookmarks: { move: async (id, { index }) => {
    items.splice(items.indexOf(id), 1);
    items.splice(index, 0, id);
  } } };
  const order = anchoredBookmarkOrder(items, ["a", "b", "c"]);

  await reorderBookmarks(order.bookmarkIds, "folder", browser, order.startIndex);

  assert.deepEqual(items, ["other-1", "a", "b", "c", "other-2"]);
});

test("moves bookmarks sequentially and reports failures", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      move: async (id, destination) => {
        calls.push([id, destination]);
        if (id === "2") {
          throw new Error("managed bookmark");
        }
      },
    },
  };

  const result = await moveBookmarks(["1", "2", "3"], "folder", browser);

  assert.deepEqual(calls, [
    ["1", { parentId: "folder" }],
    ["2", { parentId: "folder" }],
    ["3", { parentId: "folder" }],
  ]);
  assert.deepEqual(result, {
    movedIds: ["1", "3"],
    failures: [{ id: "2", message: "managed bookmark" }],
  });
});

test("copies bookmark snapshots sequentially", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      create: async (details) => {
        calls.push(details);
        return { id: String(calls.length) };
      },
    },
  };

  const result = await copyBookmarks(
    [
      { id: "source-1", title: "One", url: "https://one.example" },
      { id: "source-2", title: "Two", url: "https://two.example" },
    ],
    "folder",
    browser,
  );

  assert.deepEqual(calls, [
    { parentId: "folder", title: "One", url: "https://one.example" },
    { parentId: "folder", title: "Two", url: "https://two.example" },
  ]);
  assert.deepEqual(result, { createdIds: ["1", "2"], failures: [] });
});

test("copies folders recursively", async () => {
  const calls = [];
  let nextId = 10;
  const browser = { bookmarks: { create: async (value) => {
    calls.push(value);
    return { id: String(nextId++), ...value };
  } } };
  const result = await copyBookmarkNodes([{
    id: "folder",
    title: "Folder",
    children: [{ id: "link", title: "Link", url: "https://example.com" }],
  }], "root", browser);
  assert.deepEqual(result, { createdIds: ["10", "11"], failures: [] });
  assert.deepEqual(calls, [
    { parentId: "root", title: "Folder" },
    { parentId: "10", title: "Link", url: "https://example.com" },
  ]);
});
