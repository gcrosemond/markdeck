import { fetchPageImageDataUrl } from "./bookmark-editor.js";

async function extractCustomIcon(tabId, bookmark, rules, browser, fetcher) {
  const result = await browser.tabs.sendMessage(tabId, {
    type: "markdeck:extract-page-image",
    rules,
  });
  if (!result?.ok || !result.url) {
    throw new Error(result?.error || "No page-image rule found a usable image");
  }
  return {
    bookmark,
    icon: {
      src: await fetchPageImageDataUrl(result.url, fetcher),
      x: 50,
      y: 50,
      zoom: 1,
    },
  };
}

export async function fetchBookmarkCustomImage(
  bookmark,
  rules,
  browser = chrome,
  fetcher = fetch,
  waitForTab,
) {
  const tab = await browser.tabs.create({ active: false });
  if (!Number.isInteger(tab.id)) {
    throw new Error("Chrome did not return a tab ID");
  }

  try {
    await waitForTab(tab.id, () => browser.tabs.update(tab.id, { url: bookmark.url }));
    return await extractCustomIcon(tab.id, bookmark, rules, browser, fetcher);
  } finally {
    await browser.tabs.remove(tab.id);
  }
}

export async function refreshBookmarkImages(
  bookmark,
  rules,
  browser = chrome,
  fetcher = fetch,
  waitForTab,
) {
  const tab = await browser.tabs.create({ url: bookmark.url, active: false });
  if (!Number.isInteger(tab.id)) {
    throw new Error("Chrome did not return a tab ID");
  }

  try {
    await waitForTab(tab.id, () => browser.tabs.reload(tab.id, { bypassCache: true }));
    try {
      return await extractCustomIcon(tab.id, bookmark, rules, browser, fetcher);
    } catch (imageError) {
      return { bookmark, imageError };
    }
  } finally {
    await browser.tabs.remove(tab.id);
  }
}

export async function mapWithConcurrency(items, limit, task, onProgress = () => {}) {
  const results = new Array(items.length);
  let nextIndex = 0;
  let completed = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      try {
        results[index] = { status: "fulfilled", value: await task(items[index], index) };
      } catch (reason) {
        results[index] = { status: "rejected", reason };
      }
      completed += 1;
      onProgress(completed, items.length);
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(items.length, Math.max(1, Math.floor(limit) || 1)) },
      worker,
    ),
  );
  return results;
}
