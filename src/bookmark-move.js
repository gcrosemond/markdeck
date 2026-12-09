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

export async function reorderBookmarks(bookmarkIds, parentId, browser) {
  const movedIds = [];
  const failures = [];
  for (const [index, id] of bookmarkIds.entries()) {
    try {
      await browser.bookmarks.move(id, { parentId, index });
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

