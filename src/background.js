import {
  getBookmarkEditorState,
  getBookmarkStatus,
  fetchPageImageDataUrl,
  invalidateBookmarkFolderCache,
  removeBookmarkFromEditor,
  saveBookmarkFromEditor,
} from "./bookmark-editor.js";
import {
  collectBookmarkNodeIds,
  removeCustomIconRecords,
} from "./custom-icon-storage.js";

const TAB_ID_KEY = "markdeckTabId";

export async function openMarkdeck(browser = chrome) {
  const { [TAB_ID_KEY]: tabId } = await browser.storage.session.get(TAB_ID_KEY);

  if (Number.isInteger(tabId)) {
    try {
      const tab = await browser.tabs.get(tabId);
      await browser.windows.update(tab.windowId, { focused: true });
      await browser.tabs.update(tabId, { active: true });
      return;
    } catch {
      await browser.storage.session.remove(TAB_ID_KEY);
    }
  }

  const tab = await browser.tabs.create({ url: "src/bookmarks.html" });
  if (Number.isInteger(tab.id)) {
    await browser.storage.session.set({ [TAB_ID_KEY]: tab.id });
  }
}

if (typeof chrome !== "undefined") {
  const invalidateFolders = () => invalidateBookmarkFolderCache().catch(console.error);
  const invalidateIfFolder = (id) => {
    chrome.bookmarks.get(id).then(
      ([node]) => {
        if (node && !node.url) {
          invalidateFolders();
        }
      },
      () => {},
    );
  };
  chrome.bookmarks.onCreated.addListener((_, node) => {
    if (!node.url) {
      invalidateFolders();
    }
  });
  chrome.bookmarks.onRemoved.addListener((_, info) => {
    const removedIds = collectBookmarkNodeIds(info.node);
    removeCustomIconRecords(removedIds).catch(console.error);
    if (!info.node?.url) {
      invalidateFolders();
    }
  });
  chrome.bookmarks.onChanged.addListener(invalidateIfFolder);
  chrome.bookmarks.onMoved.addListener(invalidateIfFolder);
  chrome.bookmarks.onImportEnded.addListener(invalidateFolders);
  chrome.action.onClicked.addListener(() => openMarkdeck().catch(console.error));
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const operation = message?.type === "markdeck:get-bookmark-editor"
      ? getBookmarkEditorState(sender.tab)
      : message?.type === "markdeck:get-bookmark-status"
        ? getBookmarkStatus(sender.tab, chrome, message.faviconUrl)
      : message?.type === "markdeck:fetch-page-image"
        ? fetchPageImageDataUrl(message.url).then((dataUrl) => ({ dataUrl }))
      : message?.type === "markdeck:save-bookmark"
        ? saveBookmarkFromEditor(message, sender.tab)
        : message?.type === "markdeck:remove-bookmark"
          ? removeBookmarkFromEditor(message, sender.tab)
          : undefined;
    if (!operation) {
      return false;
    }
    operation.then(
      (value) => sendResponse({ ok: true, ...value }),
      (error) => sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Could not update bookmark",
      }),
    );
    return true;
  });
}

