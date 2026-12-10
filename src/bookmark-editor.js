import {
  findBookmarkDestination,
  normalizeBookmarkingRules,
} from "./bookmarking-rules.js";
import { findNodePath } from "./bookmarks-model.js";
import { resolvePageRuleActions, styledFaviconIcon } from "./page-rules.js";
import { buildPresentationTree } from "./rules.js";
import { applyManualFolders } from "./manual-folders.js";
import {
  customIconStorageKey,
  getCustomIconRecord,
  removeCustomIconRecords,
} from "./custom-icon-storage.js";

const BOOKMARK_FOLDER_CACHE_KEY = "bookmarkEditorFolders";
const MAX_CUSTOM_IMAGE_DATA_URL_LENGTH = 2 * 1024 * 1024;
const folderCache = new WeakMap();

function normalizedCachedFolders(value) {
  return Array.isArray(value) && value.every(
    (folder) => typeof folder?.id === "string" && typeof folder.label === "string",
  ) ? value : undefined;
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

export async function getBookmarkFolders(browser = chrome) {
  const cached = folderCache.get(browser);
  if (cached) {
    return cached;
  }
  const loading = (async () => {
    const session = browser.storage?.session;
    if (session?.get) {
      try {
        const saved = await session.get(BOOKMARK_FOLDER_CACHE_KEY);
        const folders = normalizedCachedFolders(saved[BOOKMARK_FOLDER_CACHE_KEY]);
        if (folders) {
          return folders;
        }
      } catch {
        // The in-memory cache still avoids repeated tree walks in this worker.
      }
    }
    const [tree] = await browser.bookmarks.getTree();
    const folders = listBookmarkFolders(tree);
    if (session?.set) {
      session.set({ [BOOKMARK_FOLDER_CACHE_KEY]: folders }).catch(() => {});
    }
    return folders;
  })();
  folderCache.set(browser, loading);
  try {
    return await loading;
  } catch (error) {
    folderCache.delete(browser);
    throw error;
  }
}

export async function invalidateBookmarkFolderCache(browser = chrome) {
  folderCache.delete(browser);
  await browser.storage?.session?.remove?.(BOOKMARK_FOLDER_CACHE_KEY);
}

function pageUrl(tab) {
  const url = tab?.url;
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
    throw new Error("This page cannot be bookmarked by Markdeck");
  }
  return url;
}

export async function getBookmarkStatus(
  tab,
  browser = chrome,
  pageFaviconUrl,
  fetcher = fetch,
) {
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
    let originalIcon;
    if (pageFaviconUrl) {
      try {
        originalIcon = await fetchPageImageDataUrl(
          pageFaviconUrl,
          fetcher,
          { credentials: "include", cache: "no-store" },
        );
      } catch {
        // Chrome's favicon service is the fallback for inaccessible page icons.
      }
    }
    if (!originalIcon) {
      try {
        originalIcon = await fetchFaviconDataUrl(url, browser, fetcher);
      } catch {
        // The configured badge still works without a base favicon.
      }
    }
    actions.iconUrl = styledFaviconIcon(originalIcon, actions.indicator);
  }
  return {
    bookmarked: contexts.length > 0,
    ...actions,
  };
}

export async function fetchFaviconDataUrl(
  page,
  browser = chrome,
  fetcher = fetch,
  refreshKey = Date.now(),
) {
  const endpoint = new URL(browser.runtime.getURL("/_favicon/"));
  endpoint.searchParams.set("pageUrl", page);
  endpoint.searchParams.set("size", "32");
  endpoint.searchParams.set("refresh", String(refreshKey));
  const response = await fetcher(endpoint, { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Could not load the page favicon");
  }
  return blobToDataUrl(await response.blob());
}

async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `data:${blob.type || "image/png"};base64,${btoa(binary)}`;
}

export async function fetchPageImageDataUrl(
  value,
  fetcher = fetch,
  requestOptions = { credentials: "include" },
) {
  const imageUrl = normalizePageImageUrl(value);
  if (!imageUrl) {
    throw new Error("The page image URL is invalid");
  }
  if (/^data:image\//i.test(imageUrl)) {
    return imageUrl;
  }
  const response = await fetcher(imageUrl, requestOptions);
  if (!response.ok) {
    throw new Error("Could not download the page image");
  }
  const blob = await response.blob();
  if (!/^image\//i.test(blob.type)) {
    throw new Error("The page image URL did not return an image");
  }
  const dataUrl = await blobToDataUrl(blob);
  if (dataUrl.length > MAX_CUSTOM_IMAGE_DATA_URL_LENGTH) {
    throw new Error("The page image is too large to save locally");
  }
  return dataUrl;
}

export async function getBookmarkEditorState(tab, browser = chrome) {
  const url = pageUrl(tab);
  const [folders, bookmarks, saved] = await Promise.all([
    getBookmarkFolders(browser),
    browser.bookmarks.search({ url }),
    browser.storage.local.get([
      "bookmarkEditorFolderId",
      "selectedFolderId",
      "bookmarkingRules",
    ]),
  ]);
  if (folders.length === 0) {
    throw new Error("No writable bookmark folder is available");
  }

  const existing = bookmarks.find(
    (bookmark) => bookmark.url === url && !bookmark.unmodifiable,
  );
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
    title: existing?.title ?? tab.title ?? url,
    url,
  };
}

export function normalizePageImageUrl(value) {
  if (typeof value !== "string") {
    return undefined;
  }
  if (/^data:image\//i.test(value)) {
    return value.length <= MAX_CUSTOM_IMAGE_DATA_URL_LENGTH ? value : undefined;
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
  await removeCustomIconRecords([bookmark.id], browser);
  return { bookmarkId: bookmark.id };
}

export async function saveBookmarkFromEditor(message, tab, browser = chrome, fetcher = fetch) {
  const url = pageUrl(tab);
  const folders = await getBookmarkFolders(browser);
  const folder = folders.find((candidate) => candidate.id === message?.folderId);
  if (!folder) {
    throw new Error("Choose a writable bookmark folder");
  }

  const requestedTitle = typeof message?.title === "string" ? message.title.trim() : "";
  const title = requestedTitle || tab.title || url;
  const requestedImageUrl = normalizePageImageUrl(message?.customImageUrl);
  const [bookmarks, requestedBookmarkIcon] = await Promise.all([
    typeof message?.bookmarkId === "string"
      ? browser.bookmarks.get(message.bookmarkId)
      : browser.bookmarks.search({ url }),
    requestedImageUrl && typeof message?.bookmarkId === "string"
      ? getCustomIconRecord(message?.bookmarkId, browser)
      : undefined,
  ]);
  let bookmark = typeof message?.bookmarkId === "string"
    ? bookmarks[0]
    : bookmarks.find(
      (candidate) => candidate.url === url && !candidate.unmodifiable,
    );
  if (typeof message?.bookmarkId === "string" &&
      (!bookmark || bookmark.url !== url || bookmark.unmodifiable)) {
    throw new Error("The bookmark can no longer be edited");
  }

  const wasExisting = Boolean(bookmark);
  const existingCustomIcon = requestedImageUrl && wasExisting && requestedBookmarkIcon === undefined
    ? await getCustomIconRecord(bookmark.id, browser)
    : requestedBookmarkIcon;
  const shouldSaveImage = Boolean(requestedImageUrl) && (
    !wasExisting || message.overwriteImage === true || !existingCustomIcon
  );
  const customImageUrl = shouldSaveImage
    ? await fetchPageImageDataUrl(requestedImageUrl, fetcher)
    : undefined;

  if (bookmark) {
    bookmark = await browser.bookmarks.update(bookmark.id, { title });
    if (bookmark.parentId !== folder.id) {
      bookmark = await browser.bookmarks.move(bookmark.id, { parentId: folder.id });
    }
  } else {
    bookmark = await browser.bookmarks.create({ parentId: folder.id, title, url });
  }

  const storageUpdate = { bookmarkEditorFolderId: folder.id };
  if (customImageUrl) {
    storageUpdate[customIconStorageKey(bookmark.id)] = {
      src: customImageUrl,
      x: 50,
      y: 50,
      zoom: 1,
    };
  }
  await browser.storage.local.set(storageUpdate);
  return { bookmarkId: bookmark.id };
}
