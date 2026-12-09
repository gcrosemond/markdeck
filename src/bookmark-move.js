export function parseDraggedBookmarkIds(value) {
  try {
    const ids = JSON.parse(value);
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
      return [];
    }
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

export async function moveBookmarks(bookmarkIds, parentId, browser) {
  const movedIds = [];
  const failures = [];

  for (const id of bookmarkIds) {
    try {
      await browser.bookmarks.move(id, { parentId });
      movedIds.push(id);
    } catch (error) {
      failures.push({
        id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { movedIds, failures };
}

export function anchoredBookmarkOrder(nativeIds, orderedVisibleIds) {
  const nativeIndexes = new Map(nativeIds.map((id, index) => [id, index]));
  const bookmarkIds = [...new Set(orderedVisibleIds)].filter((id) => nativeIndexes.has(id));
  if (bookmarkIds.length !== new Set(orderedVisibleIds).size || bookmarkIds.length === 0) {
    return undefined;
  }
  return {
    bookmarkIds,
    startIndex: Math.min(...bookmarkIds.map((id) => nativeIndexes.get(id))),
  };
}

export async function reorderBookmarks(bookmarkIds, parentId, browser, startIndex = 0) {
  const movedIds = [];
  const failures = [];
  for (const [index, id] of bookmarkIds.entries()) {
    try {
      await browser.bookmarks.move(id, { parentId, index: startIndex + index });
      movedIds.push(id);
    } catch (error) {
      failures.push({
        id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { movedIds, failures };
}

export async function copyBookmarks(bookmarks, parentId, browser) {
  return copyBookmarkNodes(bookmarks, parentId, browser);
}

export async function copyBookmarkNodes(nodes, parentId, browser) {
  const createdIds = [];
  const failures = [];

  const copyNode = async (node, destinationId) => {
    try {
      const created = await browser.bookmarks.create({
        parentId: destinationId,
        title: node.title,
        ...(node.url && { url: node.url }),
      });
      createdIds.push(created.id);
      if (!node.url) {
        for (const child of node.children ?? []) {
          await copyNode(child, created.id);
        }
      }
    } catch (error) {
      failures.push({
        id: node.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };

  for (const node of nodes) {
    await copyNode(node, parentId);
  }

  return { createdIds, failures };
}

