import assert from "node:assert/strict";
import test from "node:test";

import {
  applyManualFolders,
  assignBookmarksToManualFolder,
  commonBookmarkTitlePrefix,
  deleteManualFolderTree,
} from "../src/manual-folders.js";

test("suggests only a complete shared title prefix", () => {
  assert.equal(commonBookmarkTitlePrefix(["Studio / Movie", "Studio / Series"]), "Studio");
  assert.equal(commonBookmarkTitlePrefix(["New York one", "New York two"]), "New York");
  assert.equal(commonBookmarkTitlePrefix(["Alpha", "Alpine"]), "");
});

const tree = {
  id: "0",
  title: "",
  children: [{
    id: "1",
    title: "Bookmarks bar",
    parentId: "0",
    children: [
      { id: "a", title: "Alpha", url: "https://a.example", parentId: "1" },
      { id: "b", title: "Beta", url: "https://b.example", parentId: "1" },
    ],
  }],
};

test("manual folders move bookmarks out of their presentation parent and can nest", () => {
  const result = applyManualFolders(tree, [
    { id: "manual:one", title: "One", parentId: "1", bookmarkIds: ["a"] },
    { id: "manual:two", title: "Two", parentId: "manual:one", bookmarkIds: [] },
  ]);
  const parent = result.children[0];
  const manual = parent.children.find((node) => node.id === "manual:one");

  assert.deepEqual(parent.children.map((node) => node.id), ["b", "manual:one"]);
  assert.deepEqual(manual.children.map((node) => node.id), ["manual:two", "a"]);
  assert.equal(manual.children[1].parentId, "manual:one");
  assert.equal(manual.children[0].manual, true);
});

test("assigning a bookmark is exclusive", () => {
  const folders = assignBookmarksToManualFolder([
    { id: "manual:one", title: "One", parentId: "1", bookmarkIds: ["a"] },
    { id: "manual:two", title: "Two", parentId: "1", bookmarkIds: ["b"] },
  ], "manual:two", ["a"]);

  assert.deepEqual(folders[0].bookmarkIds, []);
  assert.deepEqual(folders[1].bookmarkIds, ["b", "a"]);
});

test("deleting a manual folder also deletes its nested manual folders", () => {
  const result = deleteManualFolderTree([
    { id: "manual:one", title: "One", parentId: "1", bookmarkIds: ["a"] },
    { id: "manual:two", title: "Two", parentId: "manual:one", bookmarkIds: [] },
    { id: "manual:other", title: "Other", parentId: "1", bookmarkIds: [] },
  ], "manual:one");

  assert.deepEqual(result.removedIds.sort(), ["manual:one", "manual:two"]);
  assert.deepEqual(result.folders.map((folder) => folder.id), ["manual:other"]);
});
