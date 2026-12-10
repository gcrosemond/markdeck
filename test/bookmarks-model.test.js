import assert from "node:assert/strict";
import test from "node:test";

import {
  countFolderItems,
  faviconUrl,
  filterBookmarkNodes,
  flattenBookmarkNodes,
  findParent,
  findNode,
  findNodePath,
  findTypeaheadIndex,
  formatPickedPath,
  isFolder,
  listFolders,
  listFolderPaths,
  listVisibleFolders,
  moveSelectionIndex,
  normalizeCustomIcon,
  normalizeVirtualFolderStyle,
  nativeBookmarkId,
  normalizeSortSettings,
  sortBookmarkNodes,
  treeNavigationAction,
  updateSelection,
} from "../src/bookmarks-model.js";

test("normalizes virtual folder marker appearance", () => {
  assert.deepEqual(normalizeVirtualFolderStyle(), {
    placement: "icon",
    shape: "circle",
    ruleColor: "#2563eb",
    manualColor: "#d65a00",
  });
  assert.deepEqual(normalizeVirtualFolderStyle({
    placement: "name",
    shape: "pill",
    ruleColor: "#ABCDEF",
    manualColor: "invalid",
  }), {
    placement: "name",
    shape: "pill",
    ruleColor: "#abcdef",
    manualColor: "#d65a00",
  });
});

const tree = {
  id: "0",
  children: [
    {
      id: "1",
      title: "Bookmarks bar",
      children: [
        { id: "2", title: "Docs", children: [] },
        { id: "3", title: "Example", url: "https://example.com" },
      ],
    },
  ],
};

test("lists folders with their nesting depth", () => {
  assert.deepEqual(
    listFolders(tree).map(({ node, depth }) => [node.id, depth]),
    [["0", 0], ["1", 1], ["2", 2]],
  );
});

test("lists selectable folder paths in tree order", () => {
  assert.deepEqual(listFolderPaths(tree), [
    { depth: 0, id: "1", path: "/Bookmarks bar", title: "Bookmarks bar", virtual: false },
    { depth: 1, id: "2", path: "/Bookmarks bar/Docs", title: "Docs", virtual: false },
  ]);
});

test("formats a picked path for literal or regex matching", () => {
  assert.equal(formatPickedPath("/Bookmarks bar/Docs (API)", "contains"), "/Bookmarks bar/Docs (API)");
  assert.equal(
    formatPickedPath("/Bookmarks bar/Docs (API)", "regex"),
    "^/Bookmarks bar/Docs \\(API\\)(?:/|$)",
  );
});

test("lists only expanded tree folders", () => {
  assert.deepEqual(
    listVisibleFolders(tree, new Set(["1"])).map(({ node, depth }) => [node.id, depth]),
    [["0", 0], ["1", 1]],
  );
});

test("navigates and folds the visible folder tree", () => {
  const visible = listVisibleFolders(tree, new Set());
  assert.deepEqual(treeNavigationAction(tree, visible, "1", "ArrowRight", new Set()), {
    focusId: "2",
  });
  assert.deepEqual(treeNavigationAction(tree, visible, "1", "ArrowLeft", new Set()), {
    focusId: "1",
    collapsed: true,
  });
  assert.deepEqual(treeNavigationAction(tree, visible, "1", "ArrowRight", new Set(["1"])), {
    focusId: "1",
    collapsed: false,
  });
  assert.deepEqual(treeNavigationAction(tree, visible, "2", "ArrowLeft", new Set()), {
    focusId: "1",
  });
  assert.deepEqual(treeNavigationAction(tree, visible, "1", "ArrowDown", new Set()), {
    focusId: "2",
  });
});

test("finds any bookmark tree node by id", () => {
  assert.equal(findNode(tree, "3")?.url, "https://example.com");
  assert.equal(findNode(tree, "missing"), undefined);
  assert.equal(isFolder(findNode(tree, "2")), true);
  assert.equal(isFolder(findNode(tree, "3")), false);
});

test("finds a node path from the tree root", () => {
  assert.deepEqual(findNodePath(tree, "2")?.map((node) => node.id), ["0", "1", "2"]);
  assert.equal(findNodePath(tree, "missing"), undefined);
});

test("resolves the native bookmark behind displayed items", () => {
  assert.equal(nativeBookmarkId({ id: "shown", sourceId: "raw" }), "raw");
  assert.equal(nativeBookmarkId({ id: "folder" }), "folder");
  assert.equal(nativeBookmarkId({ id: "virtual", virtual: true }), undefined);
});

test("builds a Chrome favicon URL", () => {
  assert.equal(
    faviconUrl(
      "https://example.com/docs?q=markdeck",
      "chrome-extension://extension-id/_favicon/",
    ),
    "chrome-extension://extension-id/_favicon/?pageUrl=https%3A%2F%2Fexample.com%2Fdocs%3Fq%3Dmarkdeck&size=32",
  );
  assert.match(
    faviconUrl("https://example.com", "chrome-extension://extension-id/_favicon/", 42),
    /refresh=42$/,
  );
});

test("normalizes custom icon crop settings", () => {
  assert.deepEqual(normalizeCustomIcon("🙂"), { src: "🙂", x: 50, y: 50, zoom: 1 });
  assert.deepEqual(
    normalizeCustomIcon({ src: "data:image/png;base64,abc", x: -20, y: 120, zoom: 9 }),
    { src: "data:image/png;base64,abc", x: 0, y: 100, zoom: 3 },
  );
  assert.equal(normalizeCustomIcon({ src: "" }), undefined);
});

test("finds the parent of a nested folder", () => {
  assert.equal(findParent(tree, "2")?.id, "1");
  assert.equal(findParent(tree, "1")?.id, "0");
  assert.equal(findParent(tree, "0"), undefined);
});

test("moves the active index within list bounds", () => {
  assert.equal(moveSelectionIndex(-1, 1, 3), 0);
  assert.equal(moveSelectionIndex(0, -1, 3), 0);
  assert.equal(moveSelectionIndex(2, 1, 3), 2);
  assert.equal(moveSelectionIndex(-1, 1, 0), -1);
});

test("supports single, toggle, and range selection", () => {
  assert.deepEqual(updateSelection(5, [], 2), {
    selectedIndexes: [2],
    anchorIndex: 2,
  });
  assert.deepEqual(updateSelection(5, [1], 3, 1, { toggle: true }), {
    selectedIndexes: [1, 3],
    anchorIndex: 3,
  });
  assert.deepEqual(updateSelection(5, [1, 3], 1, 3, { toggle: true }), {
    selectedIndexes: [3],
    anchorIndex: 1,
  });
  assert.deepEqual(updateSelection(5, [1], 4, 1, { extend: true }), {
    selectedIndexes: [1, 2, 3, 4],
    anchorIndex: 1,
  });
  assert.deepEqual(
    updateSelection(5, [0], 3, 1, { extend: true, additive: true }),
    { selectedIndexes: [0, 1, 2, 3], anchorIndex: 1 },
  );
});

test("normalizes persisted sort settings", () => {
  assert.deepEqual(normalizeSortSettings({ by: "url", direction: "desc" }), {
    by: "url",
    direction: "desc",
  });
  assert.deepEqual(normalizeSortSettings({ by: "unknown", direction: "sideways" }), {
    by: "name",
    direction: "asc",
  });
});

test("sorts folders before bookmarks in either direction", () => {
  const nodes = [
    { id: "1", title: "Zulu", url: "https://z.example", dateAdded: 40 },
    { id: "2", title: "Beta", children: [], dateAdded: 30 },
    { id: "3", title: "Alpha", url: "https://a.example", dateAdded: 20 },
    { id: "4", title: "Alpha folder", children: [], dateAdded: 10 },
  ];

  assert.deepEqual(
    sortBookmarkNodes(nodes, { by: "name", direction: "asc" }).map((node) => node.id),
    ["4", "2", "3", "1"],
  );
  assert.deepEqual(
    sortBookmarkNodes(nodes, { by: "dateAdded", direction: "desc" }).map((node) => node.id),
    ["2", "4", "1", "3"],
  );
});

test("finds type-ahead prefixes with wrapping and normalized accents", () => {
  const labels = ["Alpha", "Beta", "Éclair", "Echo"];

  assert.equal(findTypeaheadIndex(labels, "e", 0), 2);
  assert.equal(findTypeaheadIndex(labels, "ec", 3), 3);
  assert.equal(findTypeaheadIndex(labels, "al", 2), 0);
  assert.equal(findTypeaheadIndex(labels, "missing", 0), -1);
});

test("filters bookmark nodes by normalized title or URL", () => {
  const nodes = [
    { id: "1", title: "Éclair", url: "https://dessert.example" },
    { id: "2", title: "Docs", url: "https://example.com/reference" },
  ];

  assert.deepEqual(filterBookmarkNodes(nodes, "ecl").map((node) => node.id), ["1"]);
  assert.deepEqual(filterBookmarkNodes(nodes, "reference").map((node) => node.id), ["2"]);
  assert.deepEqual(filterBookmarkNodes(nodes, "").map((node) => node.id), ["1", "2"]);
});

test("flattens bookmark descendants without including the root", () => {
  assert.deepEqual(flattenBookmarkNodes(tree).map((node) => node.id), ["1", "2", "3"]);
});

test("counts immediate and total folder items", () => {
  const nested = {
    id: "root",
    children: [
      { id: "folder", children: [{ id: "nested", url: "https://nested.example" }] },
      { id: "bookmark", url: "https://example.com" },
    ],
  };
  assert.deepEqual(countFolderItems(nested), { immediate: 2, total: 3 });
  assert.deepEqual(countFolderItems({ id: "empty", children: [] }), {
    immediate: 0,
    total: 0,
  });
});

