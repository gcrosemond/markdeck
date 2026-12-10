export function isFolder(node) {
  return !node.url;
}

export function faviconUrl(pageUrl, faviconRoot, refreshKey) {
  const url = new URL(faviconRoot);
  url.searchParams.set("pageUrl", pageUrl);
  url.searchParams.set("size", "32");
  if (refreshKey !== undefined) {
    url.searchParams.set("refresh", String(refreshKey));
  }
  return url.toString();
}

export function normalizeCustomIcon(value) {
  const source = typeof value === "string" ? value : value?.src;
  if (typeof source !== "string" || !source.trim()) {
    return undefined;
  }
  const clamp = (candidate, minimum, maximum, fallback) => {
    const number = Number(candidate);
    return Number.isFinite(number)
      ? Math.min(maximum, Math.max(minimum, number))
      : fallback;
  };
  return {
    src: source.trim(),
    x: clamp(value?.x, 0, 100, 50),
    y: clamp(value?.y, 0, 100, 50),
    zoom: clamp(value?.zoom, 1, 3, 1),
  };
}

export function normalizeVirtualFolderStyle(value) {
  const color = (candidate, fallback) =>
    typeof candidate === "string" && /^#[0-9a-f]{6}$/i.test(candidate)
      ? candidate.toLowerCase()
      : fallback;
  return {
    placement: value?.placement === "name" ? "name" : "icon",
    shape: ["circle", "rounded", "pill"].includes(value?.shape) ? value.shape : "circle",
    ruleColor: color(value?.ruleColor, "#2563eb"),
    manualColor: color(value?.manualColor, "#d65a00"),
  };
}

export function listFolders(node, depth = 0, folders = []) {
  folders.push({ node, depth });

  for (const child of node.children ?? []) {
    if (isFolder(child)) {
      listFolders(child, depth + 1, folders);
    }
  }

  return folders;
}

export function listFolderPaths(node, path = [], depth = -1, folders = []) {
  for (const child of node.children ?? []) {
    if (!isFolder(child)) {
      continue;
    }
    const title = child.title || "Untitled folder";
    const childPath = [...path, title];
    folders.push({
      depth: depth + 1,
      id: child.id,
      path: `/${childPath.join("/")}`,
      title,
      virtual: child.virtual === true,
    });
    listFolderPaths(child, childPath, depth + 1, folders);
  }
  return folders;
}

export function formatPickedPath(path, matchType) {
  return matchType === "regex"
    ? `^${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:/|$)`
    : path;
}

export function listVisibleFolders(node, collapsedIds, depth = 0, folders = []) {
  folders.push({ node, depth });
  if (collapsedIds.has(node.id)) {
    return folders;
  }

  for (const child of node.children ?? []) {
    if (isFolder(child)) {
      listVisibleFolders(child, collapsedIds, depth + 1, folders);
    }
  }
  return folders;
}

export function treeNavigationAction(root, visibleFolders, currentId, key, collapsedIds) {
  const index = visibleFolders.findIndex(({ node }) => node.id === currentId);
  if (index < 0) {
    return undefined;
  }
  if (key === "ArrowUp" || key === "ArrowDown") {
    const offset = key === "ArrowDown" ? 1 : -1;
    const target = visibleFolders[Math.max(0, Math.min(visibleFolders.length - 1, index + offset))];
    return { focusId: target.node.id };
  }

  const node = visibleFolders[index].node;
  const childFolders = (node.children ?? []).filter(isFolder);
  if (key === "ArrowRight" && childFolders.length > 0) {
    return collapsedIds.has(node.id)
      ? { focusId: node.id, collapsed: false }
      : { focusId: childFolders[0].id };
  }
  if (key === "ArrowLeft") {
    if (childFolders.length > 0 && !collapsedIds.has(node.id)) {
      return { focusId: node.id, collapsed: true };
    }
    const parent = findParent(root, node.id);
    return parent ? { focusId: parent.id } : undefined;
  }
  return undefined;
}

export function findNode(node, id) {
  if (node.id === id) {
    return node;
  }

  for (const child of node.children ?? []) {
    const match = findNode(child, id);
    if (match) {
      return match;
    }
  }

  return undefined;
}

export function findNodePath(node, id, ancestors = []) {
  const path = [...ancestors, node];
  if (node.id === id) {
    return path;
  }
  for (const child of node.children ?? []) {
    const match = findNodePath(child, id, path);
    if (match) {
      return match;
    }
  }
  return undefined;
}

export function nativeBookmarkId(node) {
  return node?.sourceId ?? (node?.virtual ? undefined : node?.id);
}

export function findParent(node, id) {
  for (const child of node.children ?? []) {
    if (child.id === id) {
      return node;
    }

    const parent = findParent(child, id);
    if (parent) {
      return parent;
    }
  }

  return undefined;
}

export function moveSelectionIndex(currentIndex, direction, itemCount) {
  if (itemCount === 0) {
    return -1;
  }

  const start = currentIndex < 0 ? (direction > 0 ? -1 : itemCount) : currentIndex;
  return Math.max(0, Math.min(start + direction, itemCount - 1));
}

export function updateSelection(
  itemCount,
  selectedIndexes,
  index,
  anchorIndex,
  { toggle = false, extend = false, additive = false } = {},
) {
  const selected = new Set(
    selectedIndexes.filter((selectedIndex) => selectedIndex >= 0 && selectedIndex < itemCount),
  );

  if (index < 0 || index >= itemCount) {
    return { selectedIndexes: [...selected].sort((a, b) => a - b), anchorIndex };
  }

  if (extend) {
    const anchor = anchorIndex ?? selectedIndexes.at(-1) ?? index;
    if (!additive) {
      selected.clear();
    }
    for (let rangeIndex = Math.min(anchor, index); rangeIndex <= Math.max(anchor, index); rangeIndex += 1) {
      selected.add(rangeIndex);
    }
    return { selectedIndexes: [...selected].sort((a, b) => a - b), anchorIndex: anchor };
  }

  if (toggle) {
    if (selected.has(index)) {
      selected.delete(index);
    } else {
      selected.add(index);
    }
    return { selectedIndexes: [...selected].sort((a, b) => a - b), anchorIndex: index };
  }

  return { selectedIndexes: [index], anchorIndex: index };
}

const sortFields = new Set(["name", "dateAdded", "url"]);
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function normalizeSortSettings(settings) {
  return {
    by: sortFields.has(settings?.by) ? settings.by : "name",
    direction: settings?.direction === "desc" ? "desc" : "asc",
  };
}

export function sortBookmarkNodes(nodes, settings) {
  const { by, direction } = normalizeSortSettings(settings);
  const factor = direction === "desc" ? -1 : 1;
  return nodes
    .map((node, originalIndex) => ({ node, originalIndex }))
    .sort((left, right) => {
      const leftFolder = isFolder(left.node);
      const rightFolder = isFolder(right.node);
      if (leftFolder !== rightFolder) {
        return leftFolder ? -1 : 1;
      }

      let comparison;
      if (by === "dateAdded") {
        comparison = (left.node.dateAdded ?? 0) - (right.node.dateAdded ?? 0);
      } else if (by === "url" && !leftFolder) {
        comparison = collator.compare(left.node.url ?? "", right.node.url ?? "");
      } else {
        comparison = collator.compare(
          left.node.title || left.node.url || "",
          right.node.title || right.node.url || "",
        );
      }

      if (comparison === 0) {
        comparison = collator.compare(left.node.title ?? "", right.node.title ?? "");
      }
      return comparison === 0 ? left.originalIndex - right.originalIndex : comparison * factor;
    })
    .map(({ node }) => node);
}

function normalizeTypeahead(value) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();
}

export function findTypeaheadIndex(labels, query, startIndex = 0) {
  const prefix = normalizeTypeahead(query);
  if (!prefix || labels.length === 0) {
    return -1;
  }

  const start = ((startIndex % labels.length) + labels.length) % labels.length;
  for (let offset = 0; offset < labels.length; offset += 1) {
    const index = (start + offset) % labels.length;
    if (normalizeTypeahead(labels[index]).startsWith(prefix)) {
      return index;
    }
  }

  return -1;
}

export function filterBookmarkNodes(nodes, query) {
  const normalizedQuery = normalizeTypeahead(query);
  if (!normalizedQuery) {
    return [...nodes];
  }

  return nodes.filter((node) =>
    normalizeTypeahead(
      `${node.title ?? ""}\n${node.sourceTitle ?? ""}\n${node.url ?? ""}`,
    ).includes(normalizedQuery),
  );
}

export function flattenBookmarkNodes(node, flattened = []) {
  for (const child of node.children ?? []) {
    flattened.push(child);
    flattenBookmarkNodes(child, flattened);
  }
  return flattened;
}

export function countFolderItems(folder) {
  return {
    immediate: folder.children?.length ?? 0,
    total: flattenBookmarkNodes(folder).length,
  };
}

