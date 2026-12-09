export async function refreshFaviconSource(pageUrl, browser, waitForTab) {
  const tab = await browser.tabs.create({ url: pageUrl, active: false });
  if (!Number.isInteger(tab.id)) {
    throw new Error("Chrome did not return a tab ID");
  }

  try {
    await waitForTab(tab.id, () => browser.tabs.reload(tab.id, { bypassCache: true }));
  } finally {
    await browser.tabs.remove(tab.id);
  }
}

export function createFaviconRefreshQueue(limit = 3) {
  let active = 0;
  const pending = [];

  const advance = () => {
    while (active < limit && pending.length > 0) {
      const { pageUrl, browser, waitForTab, resolve, reject } = pending.shift();
      active += 1;
      refreshFaviconSource(pageUrl, browser, waitForTab)
        .then(resolve, reject)
        .finally(() => {
          active -= 1;
          advance();
        });
    }
  };

  return (pageUrl, browser, waitForTab) => new Promise((resolve, reject) => {
    pending.push({ pageUrl, browser, waitForTab, resolve, reject });
    advance();
  });
}

