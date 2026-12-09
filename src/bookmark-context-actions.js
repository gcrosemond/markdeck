export function collectBookmarkNodes(nodes) {
  const bookmarks = [];
  const visit = (node) => {
    if (node?.url) {
      bookmarks.push(node);
      return;
    }
    for (const child of node?.children ?? []) {
      visit(child);
    }
  };
  for (const node of nodes) {
    visit(node);
  }
  return bookmarks;
}

export function collectBookmarkUrls(nodes) {
  return [...new Set(collectBookmarkNodes(nodes).map((node) => node.url))];
}

export async function deleteBookmarkNodes(nodes, browser) {
  const removedIds = [];
  const failures = [];
  for (const node of nodes) {
    try {
      if (node.url) {
        await browser.bookmarks.remove(node.id);
      } else {
        await browser.bookmarks.removeTree(node.id);
      }
      removedIds.push(node.id);
    } catch (error) {
      failures.push({
        id: node.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { removedIds, failures };
}

export async function openBookmarkUrls(urls, mode, browser) {
  if (urls.length === 0) {
    return;
  }
  if (mode === "window" || mode === "private") {
    await browser.windows.create({ url: urls, ...(mode === "private" && { incognito: true }) });
    return;
  }
  if (mode === "group") {
    const tabs = await Promise.all(urls.map((url) => browser.tabs.create({ url, active: false })));
    const tabIds = tabs.map((tab) => tab.id).filter(Number.isInteger);
    if (tabIds.length > 0) {
      await browser.tabs.group({ tabIds });
    }
    return;
  }
  if (mode === "split") {
    if (typeof browser.tabs.createSplit !== "function") {
      throw new Error("Split view requires Chrome 155 or newer");
    }
    if (urls.length === 1) {
      const current = await browser.tabs.getCurrent();
      if (!Number.isInteger(current?.id)) {
        throw new Error("Could not find the current Markdeck tab");
      }
      const tab = await browser.tabs.create({
        url: urls[0],
        active: false,
        windowId: current.windowId,
        index: current.index + 1,
      });
      if (!Number.isInteger(tab.id)) {
        throw new Error("Chrome did not return a tab ID");
      }
      await browser.tabs.createSplit([current.id, tab.id]);
      return;
    }
    for (let index = 0; index < urls.length; index += 2) {
      const first = await browser.tabs.create({ url: urls[index], active: false });
      if (index + 1 >= urls.length || !Number.isInteger(first.id)) {
        continue;
      }
      const second = await browser.tabs.create({
        url: urls[index + 1],
        active: false,
        windowId: first.windowId,
        index: first.index + 1,
      });
      if (Number.isInteger(second.id)) {
        await browser.tabs.createSplit([first.id, second.id]);
      }
    }
    return;
  }
  await Promise.all(urls.map((url) => browser.tabs.create({ url, active: false })));
}
