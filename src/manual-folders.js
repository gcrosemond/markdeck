function newId() {
  return `manual:${crypto.randomUUID()}`;
}

export function createManualFolder(parentId, title = "New folder") {
  return {
    id: newId(),
    title,
    parentId,
    bookmarkIds: [],
    dateAdded: Date.now(),
  };
}

export function commonBookmarkTitlePrefix(titles) {
  const values = titles
    .filter((title) => typeof title === "string" && title.trim())
    .map((title) => title.trim());
  if (values.length < 2) {
    return "";
  }
  const first = values[0];
  let length = first.length;
  for (const value of values.slice(1)) {
    length = Math.min(length, value.length);
    let index = 0;
    while (index < length && first[index].toLocaleLowerCase() === value[index].toLocaleLowerCase()) {
      index += 1;
    }
    length = index;
  }
  if (length === first.length && values.every((value) => value.length === first.length)) {
    return first;
  }
  const prefix = first.slice(0, length);
  if (/[^\p{L}\p{N}]$/u.test(prefix)) {
    return prefix.replace(/[^\p{L}\p{N}]+$/u, "");
  }
  const completeWords = prefix.match(/^(.*)[^\p{L}\p{N}]/u)?.[1] ?? "";
  return completeWords.replace(/[^\p{L}\p{N}]+$/u, "");
}

export function normalizeManualFolders(value) {
  const ids = new Set();
  return (Array.isArray(value) ? value : []).flatMap((folder) => {
    if (
      typeof folder?.id !== "string" ||
      !folder.id.startsWith("manual:") ||
      ids.has(folder.id) ||
      typeof folder.parentId !== "string"
    ) {
      return [];
    }
    ids.add(folder.id);
    return [{
      id: folder.id,
      title: String(folder.title || "Untitled folder"),
      parentId: folder.parentId,
      bookmarkIds: [...new Set(
        (Array.isArray(folder.bookmarkIds) ? folder.bookmarkIds : [])
          .filter((id) => typeof id === "string"),
      )],
      dateAdded: Number.isFinite(folder.dateAdded) ? folder.dateAdded : Date.now(),
    }];
  });
}

export function assignBookmarksToManualFolder(value, folderId, bookmarkIds) {
  const moved = new Set(bookmarkIds);
  return normalizeManualFolders(value).map((folder) => ({
    ...folder,
    bookmarkIds: folder.id === folderId
      ? [...folder.bookmarkIds.filter((id) => !moved.has(id)), ...moved]
      : folder.bookmarkIds.filter((id) => !moved.has(id)),
  }));
}

export function removeBookmarksFromManualFolders(value, bookmarkIds) {
  const removed = new Set(bookmarkIds);
  return normalizeManualFolders(value).map((folder) => ({
    ...folder,
    bookmarkIds: folder.bookmarkIds.filter((id) => !removed.has(id)),
  }));
}

export function deleteManualFolderTree(value, folderId) {
  const folders = normalizeManualFolders(value);
  const removedIds = new Set([folderId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (!removedIds.has(folder.id) && removedIds.has(folder.parentId)) {
        removedIds.add(folder.id);
        changed = true;
      }
    }
  }
  return {
    folders: folders.filter((folder) => !removedIds.has(folder.id)),
    removedIds: [...removedIds],
  };
}

export function applyManualFolders(presentationRoot, value) {
  const root = structuredClone(presentationRoot);
  const folders = normalizeManualFolders(value);
  const folderNodes = new Map();
  const bookmarkNodes = new Map();

  function index(node) {
    if (node.url) {
      bookmarkNodes.set(node.sourceId ?? node.id, node);
    } else {
      folderNodes.set(node.id, node);
      for (const child of node.children ?? []) {
        index(child);
      }
    }
  }
  index(root);

  const waiting = [...folders];
  let attached = true;
  while (waiting.length > 0 && attached) {
    attached = false;
    const remaining = [];
    for (const folder of waiting) {
      const parent = folderNodes.get(folder.parentId);
      if (!parent) {
        remaining.push(folder);
        continue;
      }
      const node = {
        id: folder.id,
        title: folder.title,
        parentId: parent.id,
        physicalParentId: parent.physicalParentId ?? parent.id,
        manual: true,
        virtual: true,
        path: [...(parent.path ?? []), folder.title],
        dateAdded: folder.dateAdded,
        children: [],
      };
      parent.children.push(node);
      folderNodes.set(node.id, node);
      attached = true;
    }
    waiting.splice(0, waiting.length, ...remaining);
  }

  const ownerByBookmark = new Map();
  for (const folder of folders) {
    if (!folderNodes.has(folder.id)) {
      continue;
    }
    for (const bookmarkId of folder.bookmarkIds) {
      if (bookmarkNodes.has(bookmarkId)) {
        ownerByBookmark.set(bookmarkId, folder.id);
      }
    }
  }

  function removeAssigned(node) {
    node.children = (node.children ?? []).filter((child) => {
      if (child.url && ownerByBookmark.has(child.sourceId ?? child.id)) {
        return false;
      }
      if (!child.url) {
        removeAssigned(child);
      }
      return true;
    });
  }
  removeAssigned(root);

  for (const [bookmarkId, folderId] of ownerByBookmark) {
    const bookmark = bookmarkNodes.get(bookmarkId);
    const folder = folderNodes.get(folderId);
    folder.children.push({ ...bookmark, parentId: folder.id });
  }
  return root;
}
