const CUSTOM_ICON_PREFIX = "customIcon:";
const LEGACY_ICON_KEYS = ["customIcons", "folderIcons"];

export function customIconStorageKey(id) {
  return `${CUSTOM_ICON_PREFIX}${encodeURIComponent(id)}`;
}

export function customIconIdFromStorageKey(key) {
  if (!key.startsWith(CUSTOM_ICON_PREFIX)) {
    return undefined;
  }
  try {
    return decodeURIComponent(key.slice(CUSTOM_ICON_PREFIX.length));
  } catch {
    return undefined;
  }
}

export function collectBookmarkNodeIds(node, ids = []) {
  if (!node) {
    return ids;
  }
  ids.push(node.id);
  for (const child of node.children ?? []) {
    collectBookmarkNodeIds(child, ids);
  }
  return ids;
}

export async function loadCustomIconRecords(browser = chrome) {
  const keys = await browser.storage.local.getKeys();
  const iconKeys = keys.filter((key) => key.startsWith(CUSTOM_ICON_PREFIX));
  const saved = await browser.storage.local.get([...LEGACY_ICON_KEYS, ...iconKeys]);
  const records = {
    ...(saved.folderIcons && typeof saved.folderIcons === "object" ? saved.folderIcons : {}),
    ...(saved.customIcons && typeof saved.customIcons === "object" ? saved.customIcons : {}),
  };
  for (const key of iconKeys) {
    const id = customIconIdFromStorageKey(key);
    if (id !== undefined && saved[key] !== undefined) {
      records[id] = saved[key];
    }
  }
  return records;
}

export async function getCustomIconRecord(id, browser = chrome) {
  const key = customIconStorageKey(id);
  const saved = await browser.storage.local.get([key, ...LEGACY_ICON_KEYS]);
  return saved[key]
    ?? saved.customIcons?.[id]
    ?? saved.folderIcons?.[id];
}

export async function setCustomIconRecord(id, value, browser = chrome) {
  await browser.storage.local.set({ [customIconStorageKey(id)]: value });
}

export async function removeCustomIconRecords(ids, browser = chrome) {
  const uniqueIds = [...new Set(ids.filter((id) => typeof id === "string"))];
  if (uniqueIds.length === 0) {
    return;
  }
  const saved = await browser.storage.local.get(LEGACY_ICON_KEYS);
  const updates = {};
  for (const legacyKey of LEGACY_ICON_KEYS) {
    const legacy = saved[legacyKey];
    if (!legacy || typeof legacy !== "object") {
      continue;
    }
    const next = { ...legacy };
    let changed = false;
    for (const id of uniqueIds) {
      if (Object.prototype.hasOwnProperty.call(next, id)) {
        delete next[id];
        changed = true;
      }
    }
    if (changed) {
      updates[legacyKey] = next;
    }
  }
  if (Object.keys(updates).length > 0) {
    await browser.storage.local.set(updates);
  }
  await browser.storage.local.remove(uniqueIds.map(customIconStorageKey));
}

export async function moveCustomIconRecords(moves, browser = chrome) {
  if (moves.length === 0) {
    return;
  }
  const oldKeys = moves.map(([oldId]) => customIconStorageKey(oldId));
  const saved = await browser.storage.local.get(oldKeys);
  const updates = {};
  const removeKeys = [];
  for (const [oldId, newId] of moves) {
    const oldKey = customIconStorageKey(oldId);
    if (saved[oldKey] === undefined) {
      continue;
    }
    updates[customIconStorageKey(newId)] = saved[oldKey];
    removeKeys.push(oldKey);
  }
  if (Object.keys(updates).length > 0) {
    await browser.storage.local.set(updates);
    await browser.storage.local.remove(removeKeys);
  }
}

export async function cleanupOrphanCustomIcons(
  validIds,
  browser = chrome,
  onProgress = () => {},
) {
  const valid = new Set(validIds);
  const keys = (await browser.storage.local.getKeys())
    .filter((key) => key.startsWith(CUSTOM_ICON_PREFIX));
  const orphanKeys = keys.filter((key) => {
    const id = customIconIdFromStorageKey(key);
    return id === undefined || !valid.has(id);
  });
  const progress = { total: orphanKeys.length, processed: 0, removed: 0 };
  onProgress({ ...progress });
  for (let index = 0; index < orphanKeys.length; index += 50) {
    const batch = orphanKeys.slice(index, index + 50);
    await browser.storage.local.remove(batch);
    progress.processed += batch.length;
    progress.removed += batch.length;
    onProgress({ ...progress });
  }
  return progress;
}

export const customIconStorage = {
  legacyKeys: LEGACY_ICON_KEYS,
  prefix: CUSTOM_ICON_PREFIX,
};
