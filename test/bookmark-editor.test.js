import assert from "node:assert/strict";
import test from "node:test";

import {
  getBookmarkEditorState,
  fetchPageImageDataUrl,
  invalidateBookmarkFolderCache,
  getBookmarkStatus,
  fetchFaviconDataUrl,
  listBookmarkFolders,
  normalizePageImageUrl,
  removeBookmarkFromEditor,
  saveBookmarkFromEditor,
} from "../src/bookmark-editor.js";

const tree = {
  id: "0",
  children: [
    {
      id: "1",
      title: "Bookmarks bar",
      children: [
        { id: "3", title: "Work", children: [] },
        { id: "4", title: "Example", url: "https://example.com" },
      ],
    },
    { id: "2", title: "Other bookmarks", children: [] },
  ],
};

test("lists writable bookmark folders with readable paths", () => {
  assert.deepEqual(listBookmarkFolders(tree), [
    { id: "1", label: "Bookmarks bar" },
    { id: "3", label: "Bookmarks bar / Work" },
    { id: "2", label: "Other bookmarks" },
  ]);
});

test("caches bookmark folders until the folder tree changes", async () => {
  let treeCalls = 0;
  const browser = {
    bookmarks: {
      getTree: async () => {
        treeCalls += 1;
        return [tree];
      },
      search: async () => [],
    },
    storage: { local: { get: async () => ({}) } },
  };

  await getBookmarkEditorState({ title: "One", url: "https://one.example" }, browser);
  await getBookmarkEditorState({ title: "Two", url: "https://two.example" }, browser);
  assert.equal(treeCalls, 1);

  await invalidateBookmarkFolderCache(browser);
  await getBookmarkEditorState({ title: "Three", url: "https://three.example" }, browser);
  assert.equal(treeCalls, 2);
});

test("loads an existing bookmark and uses its folder", async () => {
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      search: async () => [{ id: "4", parentId: "1", title: "Example", url: "https://example.com" }],
    },
    storage: { local: { get: async () => ({ selectedFolderId: "3" }) } },
  };

  const state = await getBookmarkEditorState(
    { title: "Page title", url: "https://example.com" },
    browser,
  );

  assert.equal(state.bookmarkId, "4");
  assert.equal(state.folderId, "1");
  assert.equal(state.title, "Example");
});

test("a matching destination rule overrides the existing bookmark folder", async () => {
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      search: async () => [{ id: "4", parentId: "1", title: "Example", url: "https://example.com" }],
    },
    storage: { local: { get: async () => ({
      bookmarkingRules: [{
        id: "route",
        name: "Work sites",
        enabled: true,
        type: "destinationFolder",
        config: { matchType: "contains", urlPattern: "example.com", folderId: "3" },
      }],
    }) } },
  };

  const state = await getBookmarkEditorState(
    { title: "Page title", url: "https://example.com" },
    browser,
  );

  assert.equal(state.folderId, "3");
  assert.equal(state.destinationRuleName, "Work sites");
});

test("reports whether the current tab is already bookmarked", async () => {
  const browser = {
    bookmarks: {
      search: async () => [{ id: "4", url: "https://example.com" }],
      getTree: async () => [tree],
    },
    storage: { local: { get: async () => ({}) } },
  };

  const bookmarked = await getBookmarkStatus({ url: "https://example.com" }, browser);
  assert.equal(bookmarked.bookmarked, true);
  assert.match(bookmarked.iconUrl, /^data:image\/svg\+xml,/);

  browser.bookmarks.search = async () => [];
  const unbookmarked = await getBookmarkStatus({ url: "https://other.example" }, browser);
  assert.equal(unbookmarked.bookmarked, false);
  assert.equal(unbookmarked.iconUrl, undefined);
});

test("builds bookmark overlays from an uncached page favicon", async () => {
  let requested;
  const browser = {
    bookmarks: {
      search: async () => [{ id: "4", title: "Example", url: "https://example.com" }],
      getTree: async () => [tree],
    },
    storage: { local: { get: async () => ({
      pageRules: [{
        id: "indicator",
        name: "Bookmarked",
        enabled: true,
        type: "bookmarkIndicator",
        config: {
          matchType: "contains",
          urlPattern: "",
          pathSource: "all",
          pathMatchType: "contains",
          pathPattern: "",
          iconType: "effect",
          effect: "grayscale",
          badgeEnabled: true,
        },
      }],
    }) } },
  };

  const state = await getBookmarkStatus(
    { url: "https://example.com" },
    browser,
    "https://example.com/favicon.png",
    async (url, options) => {
      requested = { url, options };
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "image/png" },
      });
    },
  );

  assert.deepEqual(requested, {
    url: "https://example.com/favicon.png",
    options: { credentials: "include", cache: "no-store" },
  });
  assert.match(decodeURIComponent(state.iconUrl), /saturate/);
});

test("applies page rules using raw and virtual bookmark paths", async () => {
  const browser = {
    bookmarks: {
      search: async () => [{ id: "4", title: "downloaded / Example", url: "https://example.com" }],
      getTree: async () => [{
        ...tree,
        children: [{
          ...tree.children[0],
          children: [{ id: "4", title: "downloaded / Example", url: "https://example.com" }],
        }, tree.children[1]],
      }],
    },
    storage: { local: { get: async () => ({
      bookmarkRules: undefined,
      pageRules: [
        {
          id: "title",
          name: "Title",
          enabled: true,
          type: "bookmarkTitle",
          config: { matchType: "regex", urlPattern: "example\\.com$" },
        },
        {
          id: "indicator",
          name: "Downloaded",
          enabled: true,
          type: "bookmarkIndicator",
          config: {
            matchType: "contains",
            urlPattern: "",
            pathSource: "virtual",
            pathMatchType: "contains",
            pathPattern: "/downloaded",
            iconType: "badge",
            iconColor: "#123456",
          },
        },
      ],
    }) } },
  };

  const state = await getBookmarkStatus({ url: "https://example.com" }, browser);
  assert.equal(state.title, "downloaded / Example");
  assert.match(decodeURIComponent(state.iconUrl), /#123456/);
});

test("applies page rules using manual virtual folder paths", async () => {
  const browser = {
    bookmarks: {
      search: async () => [{ id: "4", title: "Example", url: "https://example.com" }],
      getTree: async () => [tree],
    },
    storage: { local: { get: async () => ({
      manualFolders: [{
        id: "manual:reading",
        title: "Reading",
        parentId: "1",
        bookmarkIds: ["4"],
      }],
      pageRules: [{
        id: "indicator",
        name: "Reading",
        enabled: true,
        type: "bookmarkIndicator",
        config: {
          matchType: "contains",
          urlPattern: "",
          pathSource: "virtual",
          pathMatchType: "contains",
          pathPattern: "/Reading",
          iconType: "badge",
          iconColor: "#654321",
        },
      }],
    }) } },
  };

  const state = await getBookmarkStatus({ url: "https://example.com" }, browser);
  assert.match(decodeURIComponent(state.iconUrl), /#654321/);
});

test("creates a bookmark in the selected writable folder", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      search: async () => [],
      create: async (value) => {
        calls.push(["create", value]);
        return { id: "5", ...value };
      },
    },
    storage: { local: { set: async (value) => calls.push(["store", value]) } },
  };

  assert.deepEqual(
    await saveBookmarkFromEditor(
      { folderId: "3", title: "New title" },
      { title: "Page title", url: "https://example.org/article" },
      browser,
    ),
    { bookmarkId: "5" },
  );
  assert.deepEqual(calls, [
    ["create", { parentId: "3", title: "New title", url: "https://example.org/article" }],
    ["store", { bookmarkEditorFolderId: "3" }],
  ]);
});

test("updates and moves an existing bookmark instead of duplicating it", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      get: async () => [{
        id: "4",
        parentId: "1",
        title: "Example",
        url: "https://example.com",
      }],
      update: async (id, value) => {
        calls.push(["update", id, value]);
        return { id, parentId: "1", url: "https://example.com", ...value };
      },
      move: async (id, value) => {
        calls.push(["move", id, value]);
        return { id, parentId: value.parentId, url: "https://example.com" };
      },
    },
    storage: { local: { set: async (value) => calls.push(["store", value]) } },
  };

  await saveBookmarkFromEditor(
    { bookmarkId: "4", folderId: "3", title: "Renamed" },
    { url: "https://example.com" },
    browser,
  );

  assert.deepEqual(calls, [
    ["update", "4", { title: "Renamed" }],
    ["move", "4", { parentId: "3" }],
    ["store", { bookmarkEditorFolderId: "3" }],
  ]);
});

test("removes an existing bookmark and its custom image", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      get: async () => [{ id: "4", url: "https://example.com" }],
      remove: async (id) => calls.push(["remove", id]),
    },
    storage: {
      local: {
        get: async () => ({
          customIcons: {
            "4": { src: "https://example.com/image.jpg" },
            other: { src: "https://example.org/image.jpg" },
          },
        }),
        set: async (value) => calls.push(["store", value]),
        remove: async (keys) => calls.push(["remove-icons", keys]),
      },
    },
  };

  assert.deepEqual(
    await removeBookmarkFromEditor(
      { bookmarkId: "4" },
      { url: "https://example.com" },
      browser,
    ),
    { bookmarkId: "4" },
  );
  assert.deepEqual(calls, [
    ["remove", "4"],
    ["store", { customIcons: { other: { src: "https://example.org/image.jpg" } } }],
    ["remove-icons", ["customIcon:4"]],
  ]);
});

test("rejects a folder id that is not a writable folder", async () => {
  const browser = { bookmarks: { getTree: async () => [tree] } };

  await assert.rejects(
    saveBookmarkFromEditor(
      { folderId: "4", title: "Nope" },
      { url: "https://example.org" },
      browser,
    ),
    /writable bookmark folder/,
  );
});

test("keeps an existing custom image unless the matching rule allows overwrite", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      get: async () => [{ id: "4", parentId: "1", url: "https://example.com" }],
      update: async (id, value) => ({ id, parentId: "1", url: "https://example.com", ...value }),
    },
    storage: {
      local: {
        get: async () => ({ customIcons: { "4": { src: "https://old.example/image.jpg" } } }),
        set: async (value) => calls.push(value),
      },
    },
  };

  await saveBookmarkFromEditor(
    {
      bookmarkId: "4",
      customImageUrl: "https://new.example/image.jpg",
      folderId: "1",
      overwriteImage: false,
      title: "Example",
    },
    { url: "https://example.com" },
    browser,
  );

  assert.deepEqual(calls, [{ bookmarkEditorFolderId: "1" }]);
});

test("overwrites an existing custom image when the matching rule allows it", async () => {
  const calls = [];
  const browser = {
    bookmarks: {
      getTree: async () => [tree],
      get: async () => [{ id: "4", parentId: "1", url: "https://example.com" }],
      update: async (id, value) => ({ id, parentId: "1", url: "https://example.com", ...value }),
    },
    storage: {
      local: {
        get: async () => ({ customIcons: { "4": { src: "https://old.example/image.jpg" } } }),
        set: async (value) => calls.push(value),
      },
    },
  };

  await saveBookmarkFromEditor(
    {
      bookmarkId: "4",
      customImageUrl: "https://new.example/image.jpg",
      folderId: "1",
      overwriteImage: true,
      title: "Example",
    },
    { url: "https://example.com" },
    browser,
    async () => new Response(new Uint8Array([1, 2, 3]), {
      headers: { "content-type": "image/jpeg" },
    }),
  );

  assert.deepEqual(calls, [{
    bookmarkEditorFolderId: "1",
    "customIcon:4": { src: "data:image/jpeg;base64,AQID", x: 50, y: 50, zoom: 1 },
  }]);
});

test("accepts web and image data URLs for custom images", () => {
  assert.equal(
    normalizePageImageUrl("https://example.com/image.jpg"),
    "https://example.com/image.jpg",
  );
  assert.equal(normalizePageImageUrl("data:image/png;base64,abc"), "data:image/png;base64,abc");
  assert.equal(normalizePageImageUrl("javascript:alert(1)"), undefined);
});

test("downloads page images as local data URLs", async () => {
  let requested;
  const result = await fetchPageImageDataUrl(
    "https://example.com/image.jpg",
    async (url, options) => {
      requested = { url, options };
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "image/jpeg" },
      });
    },
  );
  assert.deepEqual(requested, {
    url: "https://example.com/image.jpg",
    options: { credentials: "include" },
  });
  assert.equal(result, "data:image/jpeg;base64,AQID");
});

test("loads the browser favicon as an embeddable data URL", async () => {
  let requested;
  const result = await fetchFaviconDataUrl(
    "https://example.com/page",
    { runtime: { getURL: (path) => `chrome-extension://markdeck${path}` } },
    async (url, options) => {
      requested = { url, options };
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": "image/png" },
      });
    },
    42,
  );
  assert.equal(requested.url.searchParams.get("pageUrl"), "https://example.com/page");
  assert.equal(requested.url.searchParams.get("size"), "32");
  assert.equal(requested.url.searchParams.get("refresh"), "42");
  assert.deepEqual(requested.options, { cache: "no-store" });
  assert.equal(result, "data:image/png;base64,AQID");
});
