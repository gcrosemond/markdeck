import {
  getBookmarkEditorState,
  getBookmarkStatus,
  removeBookmarkFromEditor,
  saveBookmarkFromEditor,
} from "./bookmark-editor.js";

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
  chrome.action.onClicked.addListener(() => openMarkdeck().catch(console.error));
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const operation = message?.type === "markdeck:get-bookmark-editor"
      ? getBookmarkEditorState(sender.tab)
      : message?.type === "markdeck:get-bookmark-status"
        ? getBookmarkStatus(sender.tab)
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

