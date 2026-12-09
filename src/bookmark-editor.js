import {
  findBookmarkDestination,
  normalizeBookmarkingRules,
} from "./bookmarking-rules.js";
import { findNodePath } from "./bookmarks-model.js";
import { resolvePageRuleActions, styledFaviconIcon } from "./page-rules.js";
import { buildPresentationTree } from "./rules.js";
import { applyManualFolders } from "./manual-folders.js";

function findNode(node, id) {
  if (node?.id === id) {
    return node;
  }
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) {
      return found;
    }
  }
}

export function listBookmarkFolders(root) {
  const folders = [];

  function visit(node, path = []) {
    for (const child of node?.children ?? []) {
      if (child.url) {
        continue;
      }
      const childPath = [...path, child.title || "Untitled folder"];
      if (!child.unmodifiable) {
        folders.push({ id: child.id, label: childPath.join(" / ") });
      }
      visit(child, childPath);
    }
  }

  visit(root);
  return folders;
}

function pageUrl(tab) {
  const url = tab?.url;
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
    throw new Error("This page cannot be bookmarked by Markdeck");
  }
  return url;
}

export async function getBookmarkStatus(tab, browser = chrome) {
  const url = pageUrl(tab);
  const [bookmarks, tree, saved] = await Promise.all([
    browser.bookmarks.search({ url }),
    browser.bookmarks.getTree(),
    browser.storage.local.get(["bookmarkRules", "pageRules", "manualFolders"]),
  ]);
  const exactBookmarks = bookmarks.filter((bookmark) => bookmark.url === url);
  const root = tree[0];
  const presentationRoot = applyManualFolders(
    buildPresentationTree(root, saved.bookmarkRules),
    saved.manualFolders,
  );
  const pathLabel = (path) => `/${path
    .slice(1, -1)
    .map((node) => node.title || "Untitled folder")
    .join("/")}`;
  const contexts = exactBookmarks.map((bookmark) => ({
    title: bookmark.title,
    rawPath: pathLabel(findNodePath(root, bookmark.id) ?? []),
    virtualPath: pathLabel(findNodePath(presentationRoot, bookmark.id) ?? []),
  }));
  const actions = resolvePageRuleActions(saved.pageRules, url, contexts);
  if (actions.indicator?.iconType === "effect") {
    try {
      actions.iconUrl = styledFaviconIcon(
        await fetchFaviconDataUrl(url, browser),
        actions.indicator,
      );
    } catch {
      actions.iconUrl = styledFaviconIcon(undefined, actions.indicator);
    }
  }
  return {
    bookmarked: contexts.length > 0,
    ...actions,
  };
}

export async function fetchFaviconDataUrl(page, browser = chrome, fetcher = fetch) {
  const endpoint = new URL(browser.runtime.getURL("/_favicon/"));
  endpoint.searchParams.set("pageUrl", page);
  endpoint.searchParams.set("size", "32");
  const response = await fetcher(endpoint);
  if (!response.ok) {
    throw new Error("Could not load the page favicon");
  }
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}

export async function getBookmarkEditorState(tab, browser = chrome) {
  const url = pageUrl(tab);
  const [tree] = await browser.bookmarks.getTree();
  const folders = listBookmarkFolders(tree);
  if (folders.length === 0) {
    throw new Error("No writable bookmark folder is available");
  }

  const existing = (await browser.bookmarks.search({ url })).find(
    (bookmark) => bookmark.url === url && !bookmark.unmodifiable,
  );
  const saved = await browser.storage.local.get([
    "bookmarkEditorFolderId",
    "selectedFolderId",
    "bookmarkingRules",
    "customIcons",
  ]);
  const validFolderIds = new Set(folders.map((folder) => folder.id));
  const bookmarkingRules = normalizeBookmarkingRules(saved.bookmarkingRules);
  const destination = findBookmarkDestination(bookmarkingRules, url, validFolderIds);
  const folderId = [
    destination?.folderId,
    existing?.parentId,
    saved.bookmarkEditorFolderId,
    saved.selectedFolderId,
    folders[0].id,
  ].find((id) => validFolderIds.has(id));

  return {
    bookmarkId: existing?.id,
    bookmarkingRules,
    destinationRuleName: destination?.ruleName,
    folderId,
    folders,
    hasCustomImage: Boolean(existing && saved.customIcons?.[existing.id]),
    title: existing?.title ?? tab.title ?? url,
    url,
  };
}

export function normalizePageImageUrl(value) {
  if (typeof value !== "string" || value.length > 2 * 1024 * 1024) {
    return undefined;
  }
  if (/^data:image\//i.test(value)) {
    return value;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export async function removeBookmarkFromEditor(message, tab, browser = chrome) {
  const url = pageUrl(tab);
  if (typeof message?.bookmarkId !== "string") {
    throw new Error("This page is not bookmarked");
  }
  const [bookmark] = await browser.bookmarks.get(message.bookmarkId);
  if (!bookmark || bookmark.url !== url || bookmark.unmodifiable) {
    throw new Error("The bookmark can no longer be removed");
  }

  await browser.bookmarks.remove(bookmark.id);
  const { customIcons: savedCustomIcons } = await browser.storage.local.get("customIcons");
  if (savedCustomIcons && Object.prototype.hasOwnProperty.call(savedCustomIcons, bookmark.id)) {
    const customIcons = { ...savedCustomIcons };
    delete customIcons[bookmark.id];
    await browser.storage.local.set({ customIcons });
  }
  return { bookmarkId: bookmark.id };
}

export async function saveBookmarkFromEditor(message, tab, browser = chrome) {
  const url = pageUrl(tab);
  const [tree] = await browser.bookmarks.getTree();
  const folder = findNode(tree, message?.folderId);
  if (!folder || folder.url || folder.unmodifiable) {
    throw new Error("Choose a writable bookmark folder");
  }

  const requestedTitle = typeof message?.title === "string" ? message.title.trim() : "";
  const title = requestedTitle || tab.title || url;
  let bookmark;
  if (typeof message?.bookmarkId === "string") {
    [bookmark] = await browser.bookmarks.get(message.bookmarkId);
    if (!bookmark || bookmark.url !== url || bookmark.unmodifiable) {
      throw new Error("The bookmark can no longer be edited");
    }
  } else {
    bookmark = (await browser.bookmarks.search({ url })).find(
      (candidate) => candidate.url === url && !candidate.unmodifiable,
    );
  }

  const wasExisting = Boolean(bookmark);
  if (bookmark) {
    bookmark = await browser.bookmarks.update(bookmark.id, { title });
    if (bookmark.parentId !== folder.id) {
      bookmark = await browser.bookmarks.move(bookmark.id, { parentId: folder.id });
    }
  } else {
    bookmark = await browser.bookmarks.create({ parentId: folder.id, title, url });
  }

  const storageUpdate = { bookmarkEditorFolderId: folder.id };
  const customImageUrl = normalizePageImageUrl(message?.customImageUrl);
  if (customImageUrl) {
    const { customIcons: savedCustomIcons } = await browser.storage.local.get("customIcons");
    const customIcons = savedCustomIcons && typeof savedCustomIcons === "object"
      ? { ...savedCustomIcons }
      : {};
    if (!wasExisting || message.overwriteImage === true || !customIcons[bookmark.id]) {
      customIcons[bookmark.id] = { src: customImageUrl, x: 50, y: 50, zoom: 1 };
      storageUpdate.customIcons = customIcons;
    }
  }
  await browser.storage.local.set(storageUpdate);
  return { bookmarkId: bookmark.id };
}
