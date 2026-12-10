import {
  countFolderItems,
  faviconUrl,
  filterBookmarkNodes,
  formatPickedPath,
  flattenBookmarkNodes,
  findParent,
  findNode,
  findNodePath,
  findTypeaheadIndex,
  isFolder,
  listFolders,
  listFolderPaths,
  listVisibleFolders,
  moveSelectionIndex,
  nativeBookmarkId,
  normalizeCustomIcon,
  normalizeSortSettings,
  normalizeVirtualFolderStyle,
  sortBookmarkNodes,
  treeNavigationAction,
  updateSelection,
} from "./bookmarks-model.js";
import {
  anchoredBookmarkOrder,
  copyBookmarkNodes,
  copyBookmarks,
  moveBookmarks,
  parseDraggedBookmarkIds,
  reorderBookmarks,
} from "./bookmark-move.js";
import {
  collectBookmarkNodes,
  collectBookmarkUrls,
  deleteBookmarkNodes,
  openBookmarkUrls,
} from "./bookmark-context-actions.js";
import { watchBookmarkChanges } from "./bookmark-watch.js";
import { refreshFaviconSource } from "./favicon-refresh.js";
import {
  fetchBookmarkCustomImage,
  mapWithConcurrency,
  refreshBookmarkImages,
} from "./bookmark-image-refresh.js";
import {
  cleanupOrphanCustomIcons,
  customIconStorageKey,
  customIconIdFromStorageKey,
  loadCustomIconRecords,
  moveCustomIconRecords,
  removeCustomIconRecords,
  setCustomIconRecord,
} from "./custom-icon-storage.js";
import {
  changeBookmarkingRuleType,
  createBookmarkingRule,
  createBookmarkingRuleGroup,
  DESTINATION_FOLDER_RULE_TYPE,
  duplicateBookmarkingRule,
  inspectUrlRegex,
  normalizeBookmarkingRules,
  normalizeBookmarkingRuleGroups,
  orderBookmarkingRulesByGroup,
  PAGE_IMAGE_RULE_TYPE,
  reorderBookmarkingRules,
  validateBookmarkingRule,
} from "./bookmarking-rules.js";
import { MATCH_TYPE_LABELS, MATCH_TYPES } from "./matchers.js";
import {
  BADGE_POSITIONS,
  BADGE_SHAPES,
  BADGE_SIZES,
  BADGE_SYMBOLS,
  BOOKMARK_INDICATOR_PAGE_RULE_TYPE,
  BOOKMARK_PATH_SOURCES,
  BOOKMARK_TITLE_PAGE_RULE_TYPE,
  FAVICON_EFFECTS,
  OUTLINE_SHAPES,
  SYMBOL_SIZES,
  bookmarkBadgeIcon,
  changePageRuleType,
  createPageRule,
  duplicatePageRule,
  normalizePageRules,
  styledFaviconIcon,
  validatePageRule,
} from "./page-rules.js";
import {
  buildPresentationTree,
  createDefaultRules,
  ensureDefaultRules,
  getEffectiveRules,
  getRuleStateSource,
  normalizeRules,
  REGEX_VIRTUAL_FOLDER_TYPE,
  replaceSourceRange,
  RULE_STATE_TYPE,
  validateRegexRule,
} from "./rules.js";
import {
  applyManualFolders,
  assignBookmarksToManualFolder,
  commonBookmarkTitlePrefix,
  createManualFolder,
  deleteManualFolderTree,
  normalizeManualFolders,
  removeBookmarksFromManualFolders,
} from "./manual-folders.js";

const BOOKMARK_DRAG_TYPE = "application/x-markdeck-bookmarks";
const RULE_CARD_DRAG_TYPE = "application/x-markdeck-rule-card";
const RULE_GROUP_DRAG_TYPE = "application/x-markdeck-rule-group";
const IMAGE_SELECTOR_DRAG_TYPE = "application/x-markdeck-image-selector";

const folderTree = document.querySelector("#folder-tree");
const content = document.querySelector(".content");
const rulesNavigation = document.querySelector("#rules-navigation");
const bookmarkingRulesNavigation = document.querySelector("#bookmarking-rules-navigation");
const pageRulesNavigation = document.querySelector("#page-rules-navigation");
const settingsNavigation = document.querySelector("#settings-navigation");
const rulesPage = document.querySelector("#rules-page");
const rulesPageList = document.querySelector("#rules-page-list");
const addRuleButton = document.querySelector("#add-rule");
const addRuleGroupButton = document.querySelector("#add-rule-group");
const folderRulesButton = document.querySelector("#folder-rules");
const rulesPageEyebrow = document.querySelector("#rules-page-eyebrow");
const rulesPageTitle = document.querySelector("#rules-page-title");
const rulesPageIntro = document.querySelector("#rules-page-intro");
const folderTitle = document.querySelector("#folder-title");
const breadcrumbs = document.querySelector("#breadcrumbs");
const itemCount = document.querySelector("#item-count");
const bookmarkList = document.querySelector("#bookmark-list");
const statusMessage = document.querySelector("#status-message");
const selectionStatus = document.querySelector("#selection-status");
const commandStatus = document.querySelector("#command-status");
const typeaheadStatus = document.querySelector("#typeahead-status");
const searchShell = document.querySelector("#search-shell");
const searchScope = document.querySelector("#search-scope");
const bookmarkSearch = document.querySelector("#bookmark-search");
const closeSearchButton = document.querySelector("#close-search");
const sortBy = document.querySelector("#sort-by");
const sortDirection = document.querySelector("#sort-direction");
const sortBookmarksButton = document.querySelector("#sort-bookmarks");
const viewModeButtons = [...document.querySelectorAll("[data-view-mode]")];
const layoutModeSelect = document.querySelector("#layout-mode");
const iconModeButtons = [...document.querySelectorAll("[data-icon-mode]")];
const contextMenu = document.querySelector("#bookmark-menu");
const contextEditButton = document.querySelector("#context-edit");
const contextEditRawButton = document.querySelector("#context-edit-raw");
const contextNewVirtualFolderButton = document.querySelector("#context-new-virtual-folder");
const contextAddToNewVirtualFolderButton = document.querySelector("#context-add-to-new-virtual-folder");
const contextDeleteButton = document.querySelector("#context-delete");
const contextCutButton = document.querySelector("#context-cut");
const contextCopyButton = document.querySelector("#context-copy");
const contextPasteButton = document.querySelector("#context-paste");
const pickCustomIconButton = document.querySelector("#pick-custom-icon");
const updateCustomImageButton = document.querySelector("#update-custom-image");
const refreshFaviconButton = document.querySelector("#refresh-favicon");
const updateBothImagesButton = document.querySelector("#update-both-images");
const contextOpenButtons = new Map([
  [document.querySelector("#context-open-tab"), "tab"],
  [document.querySelector("#context-open-window"), "window"],
  [document.querySelector("#context-open-group"), "group"],
  [document.querySelector("#context-open-private"), "private"],
  [document.querySelector("#context-open-split"), "split"],
]);
const iconDialog = document.querySelector("#icon-dialog");
const iconForm = document.querySelector("#icon-form");
const iconItemName = document.querySelector("#icon-item-name");
const contextIconValue = document.querySelector("#context-icon-value");
const contextIconPreview = document.querySelector("#context-icon-preview");
const contextIconFile = document.querySelector("#context-icon-file");
const iconPasteTarget = document.querySelector("#icon-paste-target");
const iconCropZoom = document.querySelector("#icon-crop-zoom");
const iconSaveButton = document.querySelector("#icon-save");
const helpToggle = document.querySelector("#help-toggle");
const keyboardHelpToggle = document.querySelector("#keyboard-help-toggle");
const helpPanel = document.querySelector("#help-panel");
const helpTitle = document.querySelector("#help-title");
const helpClose = document.querySelector("#help-close");
const interfaceHelp = document.querySelector("#interface-help");
const keyboardHelp = document.querySelector("#keyboard-help");

let root;
let viewRoot;
let selectedFolderId;
let contextTarget;
let statusTimer;
let selectionAnchorIndex;
let activeIndex = -1;
let bookmarkClipboard;
let pasting = false;
let refreshVersion = 0;
let sortSettings = normalizeSortSettings();
let applyingSort = false;
let typeaheadBuffer = "";
let commandPending = false;
let searchState;
let globalRules = createDefaultRules();
let organizationRuleGroups = [];
let bookmarkingRules = [];
let bookmarkingRuleGroups = [];
let pageRules = [];
let pageRuleGroups = [];
let manualFolders = [];
let virtualFolderStyle = normalizeVirtualFolderStyle();
let viewMode = "rules";
let layoutMode = "list";
let bookmarkIconMode = "custom";
let collapsedFolderIds = new Set();
let customIcons = {};
let refreshBatchSize = 1;
let customImageRefreshRunning = false;
let faviconRefreshRunning = false;
let combinedImageRefreshRunning = false;
let pendingIconTarget;
let iconCropX = 50;
let iconCropY = 50;
let showingRulesPage = false;
let showingBookmarkingRulesPage = false;
let showingPageRulesPage = false;
let showingSettingsPage = false;
let rulesPageFolderId;
let helpView;
let helpTrigger;
const collapsedRuleIds = new Set();
const collapsedBookmarkingRuleGroupIds = new Set();
let ruleContextMenu;

function folderName(folder) {
  return folder?.title || "All bookmarks";
}

function closeHelp({ restoreFocus = false } = {}) {
  helpPanel.hidden = true;
  helpToggle.setAttribute("aria-expanded", "false");
  keyboardHelpToggle.setAttribute("aria-expanded", "false");
  helpView = undefined;
  if (restoreFocus) {
    helpTrigger?.focus({ preventScroll: true });
  }
}

function toggleHelp(view, trigger) {
  if (!helpPanel.hidden && helpView === view) {
    closeHelp();
    return;
  }
  helpView = view;
  helpTrigger = trigger;
  helpPanel.hidden = false;
  interfaceHelp.hidden = view !== "interface";
  keyboardHelp.hidden = view !== "keyboard";
  helpTitle.textContent = view === "keyboard" ? "Keyboard shortcuts" : "Using Markdeck";
  helpToggle.setAttribute("aria-expanded", String(view === "interface"));
  keyboardHelpToggle.setAttribute("aria-expanded", String(view === "keyboard"));
  helpPanel.focus({ preventScroll: true });
}

function setStatus(message, clearAfter = 0) {
  clearTimeout(statusTimer);
  statusMessage.textContent = message;
  if (clearAfter) {
    statusTimer = setTimeout(() => {
      statusMessage.textContent = "";
    }, clearAfter);
  }
}

function renderTypeaheadBuffer() {
  typeaheadStatus.hidden = typeaheadBuffer.length === 0;
  typeaheadStatus.textContent = typeaheadBuffer ? `Find: ${typeaheadBuffer}` : "";
}

function clearTypeaheadBuffer() {
  typeaheadBuffer = "";
  renderTypeaheadBuffer();
}

function renderCommandStatus() {
  commandStatus.hidden = !commandPending;
  commandStatus.textContent = commandPending ? "⌘K  F: folder · A: all" : "";
}

function resetSearch() {
  searchState = undefined;
  searchShell.hidden = true;
  bookmarkSearch.value = "";
}

function startSearch(scope) {
  commandPending = false;
  renderCommandStatus();
  clearTypeaheadBuffer();
  searchState = { scope, query: "" };
  searchScope.textContent = scope === "all" ? "All bookmarks" : "This folder";
  bookmarkSearch.placeholder = scope === "all" ? "Search all bookmarks" : "Filter this folder";
  bookmarkSearch.value = "";
  searchShell.hidden = false;
  selectFolder(selectedFolderId);
  bookmarkSearch.focus();
}

function closeSearch() {
  if (!searchState) {
    return;
  }
  resetSearch();
  selectFolder(selectedFolderId);
  bookmarkList.focus();
}

function visibleNodes(folder) {
  if (!searchState) {
    return [...(folder.children ?? [])];
  }

  if (searchState.scope === "all" && !searchState.query) {
    return [];
  }

  const candidates =
    searchState.scope === "all" ? flattenBookmarkNodes(viewRoot) : folder.children ?? [];
  return filterBookmarkNodes(candidates, searchState.query);
}

function rulesViewRoot() {
  return applyManualFolders(buildPresentationTree(root, globalRules), manualFolders);
}

function currentViewRoot() {
  return viewMode === "plain" ? root : rulesViewRoot();
}

function rebuildView({ status } = {}) {
  const currentFolder = viewRoot && findNode(viewRoot, selectedFolderId);
  const fallbackFolderId = currentFolder?.physicalParentId ?? root?.id;
  const view = root ? captureViewState() : undefined;
  if (!root) {
    return;
  }
  viewRoot = currentViewRoot();
  renderFolderTree();
  selectFolder(selectedFolderId) || selectFolder(fallbackFolderId) || selectFolder(root.id);
  if (view) {
    restoreViewState(view);
  }
  if (status) {
    setStatus(status, 3_000);
  }
}

function syncViewMode() {
  for (const button of viewModeButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.viewMode === viewMode));
  }
}

function setViewMode(mode) {
  viewMode = mode === "plain" ? "plain" : "rules";
  syncViewMode();
  chrome.storage.local.set({ bookmarkViewMode: viewMode }).catch(console.error);
  rebuildView({ status: viewMode === "plain" ? "Showing original bookmarks" : "Rules applied" });
}

function syncLayoutMode() {
  bookmarkList.classList.toggle("tiles", layoutMode === "tiles");
  bookmarkList.classList.toggle("cards", layoutMode === "gallery");
  layoutModeSelect.value = layoutMode;
}

function setLayoutMode(mode) {
  layoutMode = ["tiles", "gallery"].includes(mode) ? mode : "list";
  syncLayoutMode();
  chrome.storage.local.set({ bookmarkLayoutMode: layoutMode }).catch(console.error);
}

function syncBookmarkIconMode() {
  for (const button of iconModeButtons) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.iconMode === bookmarkIconMode),
    );
  }
}

function setBookmarkIconMode(mode) {
  bookmarkIconMode = mode === "favicon" ? "favicon" : "custom";
  syncBookmarkIconMode();
  chrome.storage.local.set({ bookmarkIconMode }).catch(console.error);
  const view = captureViewState();
  selectFolder(selectedFolderId);
  restoreViewState(view);
}

function extendTypeaheadBuffer(character) {
  const items = getItems();
  const hadBuffer = typeaheadBuffer.length > 0;
  typeaheadBuffer += character;
  renderTypeaheadBuffer();

  const labels = items.map(
    (item) => item.querySelector(".item-title")?.textContent ?? "",
  );
  const startIndex = hadBuffer
    ? Math.max(activeIndex, 0)
    : activeIndex >= 0
      ? (activeIndex + 1) % Math.max(items.length, 1)
      : 0;
  const matchIndex = findTypeaheadIndex(labels, typeaheadBuffer, startIndex);
  if (matchIndex >= 0) {
    applySelection(matchIndex);
  }
}

function syncSortControls() {
  sortBy.value = sortSettings.by;
  sortDirection.value = sortSettings.direction;
  const folder = viewRoot && findNode(viewRoot, selectedFolderId);
  const physicalFolder = folder && findNode(
    root,
    folder.virtual ? folder.physicalParentId : folder.id,
  );
  const disabled =
    applyingSort ||
    Boolean(searchState) ||
    !folder ||
    folder.id === root?.id ||
    folder.unmodifiable ||
    !physicalFolder ||
    physicalFolder.unmodifiable;
  sortBy.disabled = disabled;
  sortDirection.disabled = disabled;
  sortBookmarksButton.disabled = disabled;
}

function saveSortControls() {
  sortSettings = normalizeSortSettings({
    by: sortBy.value,
    direction: sortDirection.value,
  });
  chrome.storage.local.set({ bookmarkSort: sortSettings }).catch(console.error);
}

async function sortCurrentFolder() {
  if (applyingSort) {
    return;
  }
  saveSortControls();
  await applyStoredSort();
}

function underlyingNodeIds(node) {
  if (!node.virtual) {
    return [node.id];
  }
  return flattenBookmarkNodes(node)
    .filter((child) => child.url)
    .map((child) => child.id);
}

async function applyStoredSort() {
  const folder = findNode(viewRoot, selectedFolderId);
  const physicalFolder = folder && findNode(
    root,
    folder.virtual ? folder.physicalParentId : folder.id,
  );
  if (
    applyingSort ||
    searchState ||
    !folder ||
    folder.unmodifiable ||
    folder.id === root.id ||
    !physicalFolder ||
    physicalFolder.unmodifiable
  ) {
    return;
  }

  const physicalIds = (physicalFolder.children ?? []).map((node) => node.id);
  let order;
  if (folder.virtual) {
    const orderedVisibleIds = sortBookmarkNodes(
      (folder.children ?? []).filter((node) => node.url),
      sortSettings,
    ).map((node) => nativeBookmarkId(node));
    if (orderedVisibleIds.length < 2) {
      setStatus("There is nothing to reorder", 3_000);
      return;
    }
    order = anchoredBookmarkOrder(physicalIds, orderedVisibleIds);
  } else {
    const bookmarkIds = sortBookmarkNodes(folder.children ?? [], sortSettings)
      .flatMap(underlyingNodeIds);
    if (
      bookmarkIds.length === physicalIds.length &&
      new Set(bookmarkIds).size === physicalIds.length &&
      physicalIds.every((id) => bookmarkIds.includes(id))
    ) {
      order = { bookmarkIds, startIndex: 0 };
    }
  }
  if (!order) {
    setStatus("This folder cannot be reordered safely", 5_000);
    return;
  }
  if (order.bookmarkIds.length < 2) {
    setStatus("There is nothing to reorder", 3_000);
    return;
  }

  applyingSort = true;
  syncSortControls();
  setStatus(`Sorting by ${sortBy.options[sortBy.selectedIndex].text.toLowerCase()}…`);
  try {
    const result = await reorderBookmarks(
      order.bookmarkIds,
      physicalFolder.id,
      chrome,
      order.startIndex,
    );
    await refreshBookmarks(selectedFolderId, { preserveView: true });
    setStatus(
      result.failures.length > 0
        ? `Reordered ${result.movedIds.length} of ${order.bookmarkIds.length} items`
        : `Items reordered`,
      4_000,
    );
  } finally {
    applyingSort = false;
    syncSortControls();
  }
}

function getItems() {
  return [...bookmarkList.querySelectorAll(".bookmark-item")];
}

function selectedListNodes() {
  return getItems()
    .filter((item) => item.classList.contains("selected"))
    .map((item) => findNode(viewRoot, item.dataset.id))
    .filter(Boolean);
}

function renderSelectionStatus() {
  const count = getItems().filter((item) => item.classList.contains("selected")).length;
  selectionStatus.hidden = count < 2;
  selectionStatus.textContent = count < 2 ? "" : `${count} items selected`;
}

function applySelection(index, options = {}) {
  const items = getItems();
  const selectedIndexes = items.flatMap((item, itemIndex) =>
    item.classList.contains("selected") ? [itemIndex] : [],
  );
  const selection = updateSelection(
    items.length,
    selectedIndexes,
    index,
    selectionAnchorIndex,
    options,
  );

  selectionAnchorIndex = selection.anchorIndex;
  activeIndex = index;
  const selected = new Set(selection.selectedIndexes);
  for (const [itemIndex, candidate] of items.entries()) {
    const isSelected = selected.has(itemIndex);
    candidate.classList.toggle("selected", isSelected);
    candidate.setAttribute("aria-selected", String(isSelected));
  }

  const activeItem = items[index];
  if (activeItem) {
    activeItem.focus({ preventScroll: true });
    activeItem.scrollIntoView({ block: "nearest" });
  }
  renderSelectionStatus();
}

function selectAllItems() {
  const items = getItems();
  if (items.length === 0) {
    renderSelectionStatus();
    return;
  }

  selectionAnchorIndex = 0;
  activeIndex = items.length - 1;
  for (const item of items) {
    item.classList.add("selected");
    item.setAttribute("aria-selected", "true");
  }
  items[activeIndex].focus({ preventScroll: true });
  items[activeIndex].scrollIntoView({ block: "nearest" });
  renderSelectionStatus();
}

function captureViewState() {
  const items = getItems();
  const selectedIds = items
    .filter((item) => item.classList.contains("selected"))
    .map((item) => item.dataset.id);
  const treeButton = document.activeElement?.closest?.(".folder-button");

  return {
    selectedIds,
    activeId: items[activeIndex]?.dataset.id,
    anchorId: items[selectionAnchorIndex]?.dataset.id,
    listHadFocus: bookmarkList.contains(document.activeElement),
    treeActiveId: treeButton?.dataset.id,
    listScrollTop: bookmarkList.scrollTop,
    treeScrollTop: folderTree.scrollTop,
  };
}

function restoreViewState(view) {
  const items = getItems();
  const selectedIds = new Set(view.selectedIds);
  for (const item of items) {
    const isSelected = selectedIds.has(item.dataset.id);
    item.classList.toggle("selected", isSelected);
    item.setAttribute("aria-selected", String(isSelected));
  }

  activeIndex = items.findIndex((item) => item.dataset.id === view.activeId);
  if (activeIndex < 0) {
    activeIndex = items.findIndex((item) => item.classList.contains("selected"));
  }
  selectionAnchorIndex = items.findIndex((item) => item.dataset.id === view.anchorId);
  if (selectionAnchorIndex < 0) {
    selectionAnchorIndex = activeIndex >= 0 ? activeIndex : undefined;
  }

  bookmarkList.scrollTop = view.listScrollTop;
  folderTree.scrollTop = view.treeScrollTop;

  const treeButton = [...folderTree.querySelectorAll("button")].find(
    (button) => button.dataset.id === view.treeActiveId,
  );
  if (treeButton) {
    treeButton.focus({ preventScroll: true });
  } else if (view.listHadFocus) {
    (items[activeIndex] ?? bookmarkList).focus({ preventScroll: true });
  }
  renderSelectionStatus();
}

function cloneClipboardNode(node) {
  return {
    id: node.id,
    title: node.title,
    ...(node.url ? { url: node.url } : {
      children: (node.children ?? []).map(cloneClipboardNode),
    }),
  };
}

function selectedNodeSnapshots(mode) {
  return getItems()
    .filter((item) => item.classList.contains("selected"))
    .map((item) => findNode(root, item.dataset.id) ?? findNode(viewRoot, item.dataset.id))
    .filter((node) => node && !node.virtual && (mode !== "cut" || !node.unmodifiable))
    .map(cloneClipboardNode);
}

function applyCutStyle() {
  const cutIds = new Set(
    bookmarkClipboard?.mode === "cut"
      ? bookmarkClipboard.items.map((bookmark) => bookmark.id)
      : [],
  );
  for (const item of getItems()) {
    item.classList.toggle("cut", cutIds.has(item.dataset.id));
  }
}

function setBookmarkClipboard(mode, nodes) {
  const items = nodes
    ? nodes
        .map((node) => findNode(root, node.id) ?? node)
        .filter((node) => !node.virtual && (mode !== "cut" || !node.unmodifiable))
        .map(cloneClipboardNode)
    : selectedNodeSnapshots(mode);
  if (items.length === 0) {
    setStatus("Select editable bookmarks or folders first", 3_000);
    return false;
  }

  bookmarkClipboard = { mode, items };
  applyCutStyle();
  setStatus(
    `${items.length} ${items.length === 1 ? "item" : "items"} ${mode === "cut" ? "cut" : "copied"}`,
    3_000,
  );
  return true;
}

function consumeCutBookmarks(ids) {
  if (bookmarkClipboard?.mode !== "cut") {
    return;
  }

  const consumed = new Set(ids);
  bookmarkClipboard.items = bookmarkClipboard.items.filter(
    (bookmark) => !consumed.has(bookmark.id),
  );
  if (bookmarkClipboard.items.length === 0) {
    bookmarkClipboard = undefined;
  }
  applyCutStyle();
}

async function pasteBookmarks(targetFolder) {
  if (!bookmarkClipboard || pasting) {
    return;
  }

  const folder = targetFolder ?? findNode(viewRoot, selectedFolderId);
  if (!folder || !canDropInto(folder)) {
    setStatus("Choose a writable folder first", 4_000);
    return;
  }

  pasting = true;
  const clipboard = bookmarkClipboard;
  setStatus(`Pasting ${clipboard.items.length} ${clipboard.items.length === 1 ? "item" : "items"}…`);

  try {
    if (clipboard.mode === "copy") {
      const result = await copyBookmarkNodes(clipboard.items, folder.id, chrome);
      await refreshBookmarks(selectedFolderId);
      setStatus(
        result.failures.length > 0
          ? `Copied ${result.createdIds.length} nodes with ${result.failures.length} failures`
          : `Copied ${clipboard.items.length} ${clipboard.items.length === 1 ? "item" : "items"}`,
        4_000,
      );
      return;
    }

    const invalidIds = clipboard.items
      .filter((bookmark) => !findNode(root, bookmark.id))
      .map((bookmark) => bookmark.id);
    const alreadyThereIds = clipboard.items
      .filter((bookmark) => findParent(root, bookmark.id)?.id === folder.id)
      .map((bookmark) => bookmark.id);
    const bookmarkIds = clipboard.items
      .map((bookmark) => bookmark.id)
      .filter((id) => !invalidIds.includes(id) && !alreadyThereIds.includes(id));
    const result = await moveBookmarks(bookmarkIds, folder.id, chrome);
    consumeCutBookmarks([...invalidIds, ...alreadyThereIds, ...result.movedIds]);
    await refreshBookmarks(selectedFolderId);
    setStatus(
      result.failures.length > 0
        ? `Moved ${result.movedIds.length} of ${bookmarkIds.length} items`
        : `Moved ${result.movedIds.length} ${result.movedIds.length === 1 ? "item" : "items"}`,
      4_000,
    );
  } finally {
    pasting = false;
  }
}

function hideContextMenu() {
  contextMenu.hidden = true;
  contextTarget = undefined;
}

function contextSelectionNodes() {
  if (
    contextTarget?.item.classList.contains("bookmark-item") &&
    contextTarget.item.classList.contains("selected")
  ) {
    return getItems()
      .filter((item) => item.classList.contains("selected"))
      .map((item) => findNode(viewRoot, item.dataset.id))
      .filter(Boolean);
  }
  return contextTarget ? [contextTarget.node] : [];
}

function contextPasteTarget(nodes) {
  if (nodes.length === 1 && canPasteInto(nodes[0])) {
    return nodes[0];
  }
  const currentFolder = findNode(viewRoot, selectedFolderId);
  return canPasteInto(currentFolder) ? currentFolder : undefined;
}

function selectionVirtualFolderParent(nodes) {
  if (viewMode === "plain" || nodes.length < 2 || nodes.some((node) => !node.url)) {
    return undefined;
  }
  const parent = findParent(viewRoot, nodes[0].id);
  return parent && !parent.unmodifiable && nodes.every(
    (node) => findParent(viewRoot, node.id)?.id === parent.id,
  ) ? parent : undefined;
}

function clearDragState() {
  for (const element of document.querySelectorAll(".dragging, .drop-target")) {
    element.classList.remove("dragging", "drop-target");
  }
}

function canDropInto(folder) {
  return isFolder(folder) && !folder.unmodifiable && (
    folder.manual ||
    (!folder.virtual && folder.id !== root.id) ||
    manualFolders.some((candidate) => candidate.parentId === folder.id)
  );
}

function canPasteInto(folder) {
  return isFolder(folder) && folder.id !== root.id && !folder.unmodifiable && !folder.virtual;
}

function manualFolderForBookmark(bookmarkId) {
  return manualFolders.find((folder) => folder.bookmarkIds.includes(bookmarkId));
}

function canGroupBookmark(folder, bookmarkId) {
  const definition = manualFolders.find((candidate) => candidate.id === folder.id);
  if (!definition) {
    return false;
  }
  const owner = manualFolderForBookmark(bookmarkId);
  if (owner?.id === definition.id) {
    return false;
  }
  if (
    owner?.parentId === definition.id ||
    owner?.id === definition.parentId ||
    owner?.parentId === definition.parentId
  ) {
    return true;
  }
  const presentationParent = findParent(buildPresentationTree(root, globalRules), bookmarkId);
  return presentationParent?.id === definition.parentId;
}

function isBookmarkDrag(event) {
  return [...event.dataTransfer.types].includes(BOOKMARK_DRAG_TYPE);
}

function draggedBookmarkIds(event) {
  return parseDraggedBookmarkIds(event.dataTransfer.getData(BOOKMARK_DRAG_TYPE)).filter(
    (id) => {
      const node = findNode(root, id);
      return Boolean(node?.url && !node.unmodifiable);
    },
  );
}

async function moveDroppedBookmarks(event, folder) {
  event.preventDefault();
  event.stopPropagation();
  clearDragState();

  const copying = event.metaKey || event.ctrlKey;
  const draggedIds = draggedBookmarkIds(event);
  if (folder.manual) {
    const bookmarkIds = draggedIds.filter((id) => canGroupBookmark(folder, id));
    if (bookmarkIds.length === 0) {
      setStatus(`No bookmarks can be grouped in ${folderName(folder)}`, 3_000);
      return;
    }
    manualFolders = assignBookmarksToManualFolder(manualFolders, folder.id, bookmarkIds);
    await chrome.storage.local.set({ manualFolders });
    await refreshBookmarks(folder.id, { preserveView: true });
    setStatus(
      `Grouped ${bookmarkIds.length} ${bookmarkIds.length === 1 ? "bookmark" : "bookmarks"} in ${folderName(folder)}`,
      4_000,
    );
    return;
  }

  if (folder.virtual) {
    const bookmarkIds = draggedIds.filter(
      (id) => manualFolderForBookmark(id)?.parentId === folder.id,
    );
    if (bookmarkIds.length === 0) {
      setStatus(`Bookmarks can only return to their parent folder`, 4_000);
      return;
    }
    manualFolders = removeBookmarksFromManualFolders(manualFolders, bookmarkIds);
    await chrome.storage.local.set({ manualFolders });
    await refreshBookmarks(folder.id, { preserveView: true });
    setStatus(`Removed ${bookmarkIds.length} from manual grouping`, 4_000);
    return;
  }

  const bookmarkIds = copying
    ? draggedIds
    : draggedIds.filter((id) => findParent(root, id)?.id !== folder.id);
  const ungroupedIds = copying
    ? []
    : draggedIds.filter((id) => manualFolderForBookmark(id));
  if (bookmarkIds.length === 0 && ungroupedIds.length === 0) {
    setStatus(`Already in ${folderName(folder)}`, 3_000);
    return;
  }

  const verb = copying ? "Copying" : "Moving";
  const affectedCount = bookmarkIds.length || ungroupedIds.length;
  setStatus(`${verb} ${affectedCount} ${affectedCount === 1 ? "bookmark" : "bookmarks"}…`);

  if (copying) {
    const bookmarks = bookmarkIds.map((id) => findNode(root, id));
    const result = await copyBookmarks(bookmarks, folder.id, chrome);
    await refreshBookmarks(selectedFolderId);
    setStatus(
      result.failures.length > 0
        ? `Copied ${result.createdIds.length} of ${bookmarkIds.length} bookmarks`
        : `Copied ${result.createdIds.length} ${result.createdIds.length === 1 ? "bookmark" : "bookmarks"} to ${folderName(folder)}`,
      4_000,
    );
    return;
  }

  if (ungroupedIds.length > 0) {
    manualFolders = removeBookmarksFromManualFolders(manualFolders, ungroupedIds);
    await chrome.storage.local.set({ manualFolders });
  }

  const result = await moveBookmarks(bookmarkIds, folder.id, chrome);
  consumeCutBookmarks(result.movedIds);
  await refreshBookmarks(selectedFolderId);

  if (result.failures.length > 0) {
    setStatus(`Moved ${result.movedIds.length} of ${bookmarkIds.length} bookmarks`, 5_000);
  } else {
    setStatus(
      `Moved ${result.movedIds.length || ungroupedIds.length} ${(result.movedIds.length || ungroupedIds.length) === 1 ? "bookmark" : "bookmarks"} to ${folderName(folder)}`,
      4_000,
    );
  }
}

function configureDropTarget(element, folder) {
  if (!canDropInto(folder)) {
    return;
  }

  element.addEventListener("dragenter", (event) => {
    if (isBookmarkDrag(event)) {
      event.preventDefault();
      element.classList.add("drop-target");
    }
  });
  element.addEventListener("dragover", (event) => {
    if (isBookmarkDrag(event)) {
      event.preventDefault();
      event.dataTransfer.dropEffect =
        !folder.manual && (event.metaKey || event.ctrlKey) ? "copy" : "move";
    }
  });
  element.addEventListener("dragleave", (event) => {
    if (!element.contains(event.relatedTarget)) {
      element.classList.remove("drop-target");
    }
  });
  element.addEventListener("drop", (event) => {
    moveDroppedBookmarks(event, folder).catch((error) => {
      console.error(error);
      clearDragState();
      setStatus("Could not move bookmarks", 5_000);
    });
  });
}

function showContextMenu(event, node, item, { selectListItem = true } = {}) {
  event.preventDefault();
  if (selectListItem && !item.classList.contains("selected")) {
    applySelection(getItems().indexOf(item));
  }
  contextTarget = { node, item };
  const nodes = contextSelectionNodes();
  const mutableNodes = nodes.filter(
    (candidate) => !candidate.unmodifiable && (!candidate.virtual || candidate.manual),
  );
  const clipboardNodes = nodes.filter(
    (candidate) => !candidate.unmodifiable && !candidate.virtual,
  );
  const urls = collectBookmarkUrls(nodes);
  contextEditButton.disabled = nodes.length !== 1 || Boolean(nodes[0]?.unmodifiable);
  const rawNode = nodes.length === 1 ? findNode(root, nativeBookmarkId(nodes[0])) : undefined;
  contextEditRawButton.disabled = !rawNode || Boolean(rawNode.unmodifiable);
  contextNewVirtualFolderButton.disabled =
    viewMode === "plain" ||
    nodes.length !== 1 ||
    !isFolder(nodes[0]) ||
    Boolean(nodes[0]?.unmodifiable);
  contextAddToNewVirtualFolderButton.disabled = !selectionVirtualFolderParent(nodes);
  contextDeleteButton.disabled = mutableNodes.length !== nodes.length || nodes.length === 0;
  contextCutButton.disabled = clipboardNodes.length !== nodes.length || nodes.length === 0;
  contextCopyButton.disabled = nodes.length === 0 || nodes.some((candidate) => candidate.virtual);
  contextPasteButton.disabled = !bookmarkClipboard || !contextPasteTarget(nodes);
  pickCustomIconButton.disabled = nodes.length !== 1;
  updateCustomImageButton.hidden =
    nodes.length === 0 || nodes.some((candidate) => !candidate.url);
  updateCustomImageButton.disabled =
    customImageRefreshRunning || combinedImageRefreshRunning;
  refreshFaviconButton.hidden =
    nodes.length === 0 || nodes.some((candidate) => !candidate.url);
  refreshFaviconButton.disabled = faviconRefreshRunning || combinedImageRefreshRunning;
  updateBothImagesButton.hidden =
    nodes.length === 0 || nodes.some((candidate) => !candidate.url);
  updateBothImagesButton.disabled =
    customImageRefreshRunning || faviconRefreshRunning || combinedImageRefreshRunning;
  for (const button of contextOpenButtons.keys()) {
    button.disabled = urls.length === 0;
    if (contextOpenButtons.get(button) === "split" && typeof chrome.tabs.createSplit !== "function") {
      button.title = "Requires Chrome 155 or newer";
    } else {
      button.removeAttribute("title");
    }
  }
  contextMenu.hidden = false;

  const bounds = contextMenu.getBoundingClientRect();
  const left = Math.max(8, Math.min(event.clientX, window.innerWidth - bounds.width - 8));
  const top = Math.max(8, Math.min(event.clientY, window.innerHeight - bounds.height - 8));
  contextMenu.style.left = `${left}px`;
  contextMenu.style.top = `${top}px`;
  contextEditButton.focus();
}

function renderFavicon(icon, pageUrl, refreshKey) {
  const image = document.createElement("img");
  image.alt = "";
  image.draggable = false;
  image.src = faviconUrl(pageUrl, chrome.runtime.getURL("/_favicon/"), refreshKey);
  image.addEventListener(
    "error",
    () => {
      image.remove();
      icon.textContent = "↗";
    },
    { once: true },
  );
  icon.replaceChildren(image);
}

function renderFolderIcon(container, value, fallback = "📁") {
  const icon = normalizeCustomIcon(value);
  if (!icon) {
    container.textContent = fallback;
    return;
  }
  if (/^(data:image\/|https?:\/\/)/i.test(icon.src)) {
    const image = document.createElement("img");
    image.className = "custom-image";
    image.alt = "";
    image.draggable = false;
    image.src = icon.src;
    image.style.setProperty("--crop-x", `${icon.x}%`);
    image.style.setProperty("--crop-y", `${icon.y}%`);
    image.style.setProperty("--crop-zoom", String(icon.zoom));
    image.addEventListener("error", () => {
      container.textContent = fallback;
    }, { once: true });
    container.replaceChildren(image);
    return;
  }
  container.textContent = icon.src;
}

function renderFolderTypeBadge(iconContainer, nameContainer, node) {
  if (!node.virtual) {
    return;
  }
  const badge = document.createElement("span");
  badge.className = `folder-type-badge ${node.manual ? "manual" : "rule"} ${virtualFolderStyle.placement === "name" ? "after-name" : "on-icon"} shape-${virtualFolderStyle.shape}`;
  badge.textContent = node.manual ? "M" : "V";
  badge.style.setProperty(
    "--folder-badge-color",
    node.manual ? virtualFolderStyle.manualColor : virtualFolderStyle.ruleColor,
  );
  (virtualFolderStyle.placement === "name" ? nameContainer : iconContainer).append(badge);
}

function globalRuleList() {
  return globalRules.filter((rule) => rule.scope.type === "global");
}

function syncRulesAfterEdit({ renderPage = false } = {}) {
  chrome.storage.local.set({
    bookmarkRules: globalRules,
    organizationRuleGroups,
  }).catch(console.error);
  if (root) {
    viewRoot = currentViewRoot();
    renderFolderTree();
  }
  if (renderPage) {
    renderRulesPage();
  }
}

function replaceGlobalRules(rules) {
  globalRules = [
    ...rules,
    ...globalRules.filter((rule) => rule.scope.type !== "global"),
  ];
}

function syncBookmarkingRules({ renderPage = false } = {}) {
  chrome.storage.local.set({ bookmarkingRules, bookmarkingRuleGroups }).catch(console.error);
  if (renderPage) {
    renderRulesPage();
  }
}

function syncCollapsedRules() {
  chrome.storage.local.set({
    collapsedRuleIds: [...collapsedRuleIds],
    collapsedBookmarkingRuleGroupIds: [...collapsedBookmarkingRuleGroupIds],
  }).catch(console.error);
}

function syncPageRules({ renderPage = false } = {}) {
  chrome.storage.local.set({ pageRules, pageRuleGroups }).catch(console.error);
  if (renderPage) {
    renderRulesPage();
  }
}

function createMatchTypeSelect(value, ariaLabel) {
  const select = document.createElement("select");
  select.className = "rule-type";
  select.setAttribute("aria-label", ariaLabel);
  select.append(...MATCH_TYPES.map((type) => new Option(MATCH_TYPE_LABELS.get(type), type)));
  select.value = value;
  return select;
}

function createMatcherControl({
  kind,
  matchType,
  pattern,
  placeholder,
  source,
  sourceOptions,
}) {
  const row = document.createElement("section");
  row.className = `matcher-control ${sourceOptions ? "path-matcher-control" : "url-matcher-control"}`;
  let sourceSelect;
  if (sourceOptions) {
    const sourceLabel = document.createElement("label");
    sourceLabel.append(`${kind} type`);
    sourceSelect = document.createElement("select");
    sourceSelect.className = "rule-type";
    sourceSelect.append(...sourceOptions.map(([label, value]) => new Option(label, value)));
    sourceSelect.value = source;
    sourceLabel.append(sourceSelect);
    row.append(sourceLabel);
  }
  const matchLabel = document.createElement("label");
  matchLabel.append(`${kind} match`);
  const matchSelect = createMatchTypeSelect(matchType, `${kind} match method`);
  matchLabel.append(matchSelect);
  const patternLabel = document.createElement("label");
  patternLabel.className = "matcher-pattern-field";
  patternLabel.append(kind);
  const patternInput = document.createElement("input");
  patternInput.type = "text";
  patternInput.value = pattern;
  patternInput.placeholder = placeholder;
  let pickerButton;
  if (sourceOptions) {
    const inputShell = document.createElement("span");
    inputShell.className = "matcher-input-shell";
    pickerButton = document.createElement("button");
    pickerButton.type = "button";
    pickerButton.className = "path-picker-button";
    pickerButton.textContent = "📁";
    pickerButton.title = "Choose bookmark path";
    pickerButton.setAttribute("aria-label", "Choose bookmark path from the tree");
    inputShell.append(patternInput, pickerButton);
    patternLabel.append(inputShell);
  } else {
    patternLabel.append(patternInput);
  }
  row.append(matchLabel, patternLabel);
  return { row, sourceSelect, matchSelect, patternInput, pickerButton };
}

function showPathPicker(source, onChoose) {
  document.querySelector(".path-picker-dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.className = "rules-dialog path-picker-dialog";
  const form = document.createElement("form");
  form.method = "dialog";
  const header = document.createElement("header");
  const heading = document.createElement("h2");
  heading.textContent = "Choose bookmark path";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "icon-button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Close path picker");
  close.addEventListener("click", () => dialog.close());
  header.append(heading, close);
  const list = document.createElement("section");
  list.className = "path-picker-list";
  const rawEntries = listFolderPaths(root);
  const groups = source === "raw"
    ? [["Raw paths", rawEntries]]
    : source === "virtual"
      ? [["Virtual paths", listFolderPaths(rulesViewRoot())]]
      : [
          ["Raw paths", rawEntries],
          [
            "Virtual paths",
            listFolderPaths(rulesViewRoot()).filter(
              (entry) => !rawEntries.some((raw) => raw.path === entry.path),
            ),
          ],
        ];
  for (const [label, entries] of groups) {
    if (entries.length === 0) {
      continue;
    }
    const group = document.createElement("div");
    group.className = "path-picker-group";
    const title = document.createElement("h3");
    title.textContent = label;
    group.append(title);
    for (const entry of entries) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "path-picker-item";
      button.style.setProperty("--depth", String(entry.depth));
      const icon = document.createElement("span");
      icon.textContent = entry.virtual ? "🗂️" : "📁";
      icon.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      const name = document.createElement("strong");
      name.textContent = entry.title;
      const path = document.createElement("small");
      path.textContent = entry.path;
      text.append(name, path);
      button.append(icon, text);
      button.addEventListener("click", () => {
        onChoose(entry.path);
        dialog.close();
      });
      group.append(button);
    }
    list.append(group);
  }
  form.append(header, list);
  dialog.append(form);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  list.querySelector("button")?.focus();
}

function createRuleFoldButton(card, rule) {
  const button = document.createElement("button");
  const render = () => {
    const collapsed = collapsedRuleIds.has(rule.id);
    card.classList.toggle("collapsed", collapsed);
    button.textContent = collapsed ? "▸" : "▾";
    button.title = collapsed ? "Expand rule" : "Collapse rule";
    button.setAttribute("aria-label", `${button.title}: ${rule.name}`);
    button.setAttribute("aria-expanded", String(!collapsed));
  };
  button.type = "button";
  button.className = "rule-fold-button";
  button.addEventListener("click", () => {
    if (collapsedRuleIds.has(rule.id)) {
      collapsedRuleIds.delete(rule.id);
    } else {
      collapsedRuleIds.add(rule.id);
    }
    syncCollapsedRules();
    render();
  });
  render();
  return button;
}

function createRuleEnabledToggle(rule, onChange) {
  const button = document.createElement("button");
  const render = () => {
    button.textContent = rule.enabled ? "Enabled" : "Disabled";
    button.classList.toggle("enabled", rule.enabled);
    button.classList.toggle("disabled", !rule.enabled);
    button.setAttribute("aria-pressed", String(rule.enabled));
    button.setAttribute(
      "aria-label",
      `${rule.enabled ? "Disable" : "Enable"} ${rule.name}`,
    );
  };
  button.type = "button";
  button.className = "rule-enabled-toggle";
  button.addEventListener("click", () => {
    rule.enabled = !rule.enabled;
    render();
    onChange();
  });
  render();
  return button;
}

function ruleCategoryState(category) {
  if (category === "organization") {
    return {
      groups: organizationRuleGroups,
      rules: globalRuleList(),
      setGroups: (groups) => organizationRuleGroups = groups,
      setRules: replaceGlobalRules,
      sync: syncRulesAfterEdit,
    };
  }
  if (category === "page") {
    return {
      groups: pageRuleGroups,
      rules: pageRules,
      setGroups: (groups) => pageRuleGroups = groups,
      setRules: (rules) => pageRules = rules,
      sync: syncPageRules,
    };
  }
  return {
    groups: bookmarkingRuleGroups,
    rules: bookmarkingRules,
    setGroups: (groups) => bookmarkingRuleGroups = groups,
    setRules: (rules) => bookmarkingRules = rules,
    sync: syncBookmarkingRules,
  };
}

function saveRuleCategory(category, rules, groups, { renderPage = true } = {}) {
  const state = ruleCategoryState(category);
  state.setGroups(groups);
  state.setRules(orderBookmarkingRulesByGroup(rules, groups));
  state.sync({ renderPage });
}

function moveRule(category, ruleId, destination) {
  const state = ruleCategoryState(category);
  const rule = state.rules.find((candidate) => candidate.id === ruleId);
  if (!rule) {
    return;
  }
  const peers = state.rules.filter(
    (candidate) => (candidate.groupId ?? "") === (rule.groupId ?? ""),
  );
  const index = peers.indexOf(rule);
  const targetIndex = destination === "first"
    ? 0
    : destination === "last"
      ? peers.length - 1
      : index + (destination === "up" ? -1 : 1);
  const target = peers[targetIndex];
  if (!target || target === rule) {
    return;
  }
  const reordered = reorderBookmarkingRules(
    state.rules,
    rule.id,
    target.id,
    destination === "down" || destination === "last",
  );
  saveRuleCategory(category, reordered, state.groups);
}

function assignRuleGroup(category, ruleId, groupId) {
  const state = ruleCategoryState(category);
  const rule = state.rules.find((candidate) => candidate.id === ruleId);
  if (!rule) {
    return;
  }
  rule.groupId = groupId || undefined;
  saveRuleCategory(category, state.rules, state.groups);
}

function showRuleContextMenu(event, category, rule) {
  event.preventDefault();
  ruleContextMenu?.remove();
  const menu = document.createElement("div");
  ruleContextMenu = menu;
  menu.className = "context-menu rule-context-menu";
  menu.setAttribute("role", "menu");
  const positionMenu = () => {
    const bounds = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(event.clientX, innerWidth - bounds.width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(event.clientY, innerHeight - bounds.height - 8))}px`;
  };
  const addButton = (label, action, disabled = false, close = true) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener("click", () => {
      if (close) {
        menu.remove();
        ruleContextMenu = undefined;
      }
      action();
    });
    menu.append(button);
  };
  const state = ruleCategoryState(category);
  const peers = state.rules.filter(
    (candidate) => (candidate.groupId ?? "") === (rule.groupId ?? ""),
  );
  const index = peers.indexOf(rule);
  const renderMain = () => {
    menu.replaceChildren();
    addButton("Move up", () => moveRule(category, rule.id, "up"), index <= 0);
    addButton("Move down", () => moveRule(category, rule.id, "down"), index >= peers.length - 1);
    addButton("Move first", () => moveRule(category, rule.id, "first"), index <= 0);
    addButton("Move last", () => moveRule(category, rule.id, "last"), index >= peers.length - 1);
    menu.append(document.createElement("hr"));
    addButton("Add to group ›", renderGroups, false, false);
    positionMenu();
  };
  const renderGroups = () => {
    menu.replaceChildren();
    addButton("‹ Back", renderMain, false, false);
    menu.append(document.createElement("hr"));
    addButton("New group…", () => {
      const group = createBookmarkingRuleGroup();
      state.groups.push(group);
      rule.groupId = group.id;
      saveRuleCategory(category, state.rules, state.groups);
      const input = rulesPageList.querySelector(
        `[data-group-id="${CSS.escape(group.id)}"] .bookmarking-rule-group-name`,
      );
      input?.focus();
      input?.select();
    });
    addButton("No group", () => assignRuleGroup(category, rule.id), !rule.groupId);
    for (const group of state.groups) {
      addButton(
        group.name,
        () => assignRuleGroup(category, rule.id, group.id),
        rule.groupId === group.id,
      );
    }
    positionMenu();
    menu.querySelector("button:not(:disabled)")?.focus();
  };
  document.body.append(menu);
  renderMain();
  menu.querySelector("button:not(:disabled)")?.focus();
}

function parseRuleDragPayload(event, type) {
  try {
    return JSON.parse(event.dataTransfer.getData(type) || "null");
  } catch {
    return undefined;
  }
}

function renderGroupedRuleCards(category, rules, cards, groups) {
  const cardById = new Map(cards.map((card) => [card.dataset.ruleId, card]));
  const clearStyles = () => {
    for (const node of rulesPageList.querySelectorAll(".dragging, .drop-before, .drop-after, .drop-inside")) {
      node.classList.remove("dragging", "drop-before", "drop-after", "drop-inside");
    }
  };
  for (const rule of rules) {
    const card = cardById.get(rule.id);
    if (!card) {
      continue;
    }
    let canStartDrag = false;
    card.draggable = true;
    card.addEventListener("pointerdown", (event) => {
      canStartDrag = !event.target.closest("input, select, button, textarea, a, summary");
    });
    card.addEventListener("dragstart", (event) => {
      if (!canStartDrag) {
        event.preventDefault();
        return;
      }
      event.stopPropagation();
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(RULE_CARD_DRAG_TYPE, JSON.stringify({
        category,
        id: rule.id,
      }));
      card.classList.add("dragging");
    });
    card.addEventListener("dragend", clearStyles);
    card.addEventListener("dragover", (event) => {
      if (!event.dataTransfer.types.includes(RULE_CARD_DRAG_TYPE)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const after = event.clientY > card.getBoundingClientRect().top + card.offsetHeight / 2;
      card.classList.toggle("drop-before", !after);
      card.classList.toggle("drop-after", after);
    });
    card.addEventListener("drop", (event) => {
      const payload = parseRuleDragPayload(event, RULE_CARD_DRAG_TYPE);
      if (payload?.category !== category || payload.id === rule.id) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const state = ruleCategoryState(category);
      const moved = state.rules.find((candidate) => candidate.id === payload.id);
      if (!moved) {
        return;
      }
      moved.groupId = rule.groupId;
      let reordered = orderBookmarkingRulesByGroup(state.rules, state.groups);
      const after = event.clientY > card.getBoundingClientRect().top + card.offsetHeight / 2;
      reordered = reorderBookmarkingRules(reordered, moved.id, rule.id, after);
      clearStyles();
      saveRuleCategory(category, reordered, state.groups);
    });
    card.addEventListener("contextmenu", (event) => showRuleContextMenu(event, category, rule));
  }

  const groupIds = new Set(groups.map((group) => group.id));
  const makeSection = (group) => {
    const section = document.createElement("section");
    section.className = "bookmarking-rule-group";
    section.dataset.groupId = group?.id ?? "";
    const list = document.createElement("div");
    list.className = "bookmarking-rule-group-list";
    const grouped = rules.filter((rule) =>
      group ? rule.groupId === group.id : !groupIds.has(rule.groupId)
    );
    if (grouped.length) {
      list.append(...grouped.map((rule) => cardById.get(rule.id)));
    } else {
      const empty = document.createElement("p");
      empty.className = "bookmarking-rule-group-empty";
      empty.textContent = "Drop rules here.";
      list.append(empty);
    }
    section.addEventListener("dragover", (event) => {
      if (event.dataTransfer.types.includes(RULE_CARD_DRAG_TYPE)) {
        event.preventDefault();
        section.classList.add("drop-inside");
      } else if (group && event.dataTransfer.types.includes(RULE_GROUP_DRAG_TYPE)) {
        event.preventDefault();
        const after = event.clientY > section.getBoundingClientRect().top + section.offsetHeight / 2;
        section.classList.toggle("drop-before", !after);
        section.classList.toggle("drop-after", after);
      }
    });
    section.addEventListener("dragleave", (event) => {
      if (!section.contains(event.relatedTarget)) {
        section.classList.remove("drop-inside");
      }
    });
    section.addEventListener("drop", (event) => {
      const rulePayload = parseRuleDragPayload(event, RULE_CARD_DRAG_TYPE);
      if (rulePayload?.category === category) {
        event.preventDefault();
        const state = ruleCategoryState(category);
        const moved = state.rules.find((candidate) => candidate.id === rulePayload.id);
        if (moved) {
          moved.groupId = group?.id;
          const without = state.rules.filter((candidate) => candidate.id !== moved.id);
          const groupedRules = without.filter((candidate) => candidate.groupId === group?.id);
          const target = groupedRules.at(-1);
          let reordered = orderBookmarkingRulesByGroup([...without, moved], state.groups);
          if (target) {
            reordered = reorderBookmarkingRules(reordered, moved.id, target.id, true);
          }
          clearStyles();
          saveRuleCategory(category, reordered, state.groups);
        }
        return;
      }
      const groupPayload = parseRuleDragPayload(event, RULE_GROUP_DRAG_TYPE);
      if (group && groupPayload?.category === category && groupPayload.id !== group.id) {
        event.preventDefault();
        const state = ruleCategoryState(category);
        const reordered = [...state.groups];
        const from = reordered.findIndex((candidate) => candidate.id === groupPayload.id);
        const to = reordered.findIndex((candidate) => candidate.id === group.id);
        if (from < 0 || to < 0) {
          return;
        }
        const [moved] = reordered.splice(from, 1);
        const targetIndex = reordered.findIndex((candidate) => candidate.id === group.id);
        const after = event.clientY > section.getBoundingClientRect().top + section.offsetHeight / 2;
        reordered.splice(targetIndex + (after ? 1 : 0), 0, moved);
        clearStyles();
        saveRuleCategory(category, state.rules, reordered);
      }
    });
    if (!group) {
      if (groups.length === 0) {
        return list;
      }
      const header = document.createElement("header");
      const title = document.createElement("strong");
      title.textContent = "Ungrouped";
      header.append(title);
      section.append(header, list);
      return section;
    }
    const header = document.createElement("header");
    const fold = document.createElement("button");
    fold.type = "button";
    fold.className = "bookmarking-rule-group-fold";
    fold.setAttribute("aria-label", `Collapse ${group.name}`);
    const renderFold = () => {
      const collapsed = collapsedBookmarkingRuleGroupIds.has(group.id);
      section.classList.toggle("collapsed", collapsed);
      fold.textContent = collapsed ? "▸" : "▾";
      fold.setAttribute("aria-expanded", String(!collapsed));
      fold.setAttribute("aria-label", `${collapsed ? "Expand" : "Collapse"} ${group.name}`);
    };
    fold.addEventListener("click", () => {
      collapsedBookmarkingRuleGroupIds.has(group.id)
        ? collapsedBookmarkingRuleGroupIds.delete(group.id)
        : collapsedBookmarkingRuleGroupIds.add(group.id);
      syncCollapsedRules();
      renderFold();
    });
    renderFold();
    const name = document.createElement("input");
    name.className = "bookmarking-rule-group-name";
    name.value = group.name;
    name.addEventListener("input", () => {
      group.name = name.value;
      ruleCategoryState(category).sync();
    });
    name.addEventListener("blur", () => {
      if (!name.value.trim()) {
        group.name = "New group";
        name.value = group.name;
        ruleCategoryState(category).sync();
      }
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Remove group";
    remove.addEventListener("click", () => {
      const state = ruleCategoryState(category);
      for (const rule of state.rules) {
        if (rule.groupId === group.id) rule.groupId = undefined;
      }
      collapsedBookmarkingRuleGroupIds.delete(group.id);
      syncCollapsedRules();
      saveRuleCategory(category, state.rules, state.groups.filter((candidate) => candidate.id !== group.id));
    });
    const actions = document.createElement("div");
    actions.className = "bookmarking-rule-group-actions";
    actions.append(remove);
    header.append(fold, name, actions);
    let canStartGroupDrag = false;
    header.addEventListener("pointerdown", (event) => {
      canStartGroupDrag = !event.target.closest("input, button");
    });
    header.addEventListener("dragstart", (event) => {
      if (!canStartGroupDrag) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData(RULE_GROUP_DRAG_TYPE, JSON.stringify({ category, id: group.id }));
      section.classList.add("dragging");
    });
    header.draggable = true;
    header.addEventListener("dragend", clearStyles);
    section.append(header, list);
    return section;
  };
  return [makeSection(undefined), ...groups.map(makeSection)];
}

function renderPageRulesPage() {
  if (pageRules.length === 0 && pageRuleGroups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "rules-empty";
    empty.textContent = "No page rules. Add one to change bookmarked pages while they are open.";
    rulesPageList.replaceChildren(empty);
    return;
  }

  const cards = pageRules.map((rule, index) => {
    const card = document.createElement("article");
    card.className = "global-rule-card bookmarking-rule-card page-rule-card";
    card.dataset.ruleId = rule.id;
    const header = document.createElement("header");
    const fold = createRuleFoldButton(card, rule);

    const name = document.createElement("input");
    name.className = "rule-name";
    name.value = rule.name;
    name.setAttribute("aria-label", "Rule name");
    const nameLabel = document.createElement("label");
    nameLabel.className = "rule-name-field";
    nameLabel.append("Name", name);

    const type = document.createElement("select");
    type.className = "rule-type";
    type.setAttribute("aria-label", "Rule type");
    type.append(
      new Option("Use bookmark title", BOOKMARK_TITLE_PAGE_RULE_TYPE),
      new Option("Bookmarked indicator", BOOKMARK_INDICATOR_PAGE_RULE_TYPE),
    );
    type.value = rule.type;

    const actions = document.createElement("div");
    actions.className = "rule-card-actions";
    actions.append(createRuleEnabledToggle(rule, () => syncPageRules()));
    const duplicate = document.createElement("button");
    duplicate.type = "button";
    duplicate.className = "duplicate-rule";
    duplicate.textContent = "Duplicate";
    duplicate.addEventListener("click", () => {
      pageRules.splice(index + 1, 0, duplicatePageRule(rule));
      syncPageRules({ renderPage: true });
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-rule";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      pageRules = pageRules.filter((candidate) => candidate.id !== rule.id);
      syncPageRules({ renderPage: true });
    });
    actions.append(duplicate, remove);
    header.append(fold, nameLabel, type, actions);

    const fields = document.createElement("div");
    fields.className = "rule-fields page-rule-fields";
    const urlMatcher = createMatcherControl({
      kind: "URL",
      matchType: rule.config.matchType,
      pattern: rule.config.urlPattern,
      placeholder: rule.config.matchType === "regex"
        ? "^https://example\\.com/"
        : "example.com/path",
    });
    fields.append(urlMatcher.row);

    const pathMatcher = createMatcherControl({
      kind: "Path",
      source: rule.config.pathSource,
      sourceOptions: [
        ["Raw path", "raw"],
        ["Virtual path", "virtual"],
        ["Raw or virtual", "either"],
      ],
      matchType: rule.config.pathMatchType,
      pattern: rule.config.pathPattern,
      placeholder: rule.config.pathMatchType === "regex"
        ? "^/Bookmarks bar/Folder(?:/|$)"
        : "/Bookmarks bar/Folder",
    });
    fields.append(pathMatcher.row);

    if (rule.type === BOOKMARK_INDICATOR_PAGE_RULE_TYPE) {
      const indicatorEditor = document.createElement("section");
      indicatorEditor.className = "indicator-editor";
      const preview = document.createElement("img");
      preview.className = "indicator-preview";
      preview.alt = "Indicator preview";
      const previewPane = document.createElement("div");
      previewPane.className = "indicator-preview-pane";
      const previewLabel = document.createElement("span");
      previewLabel.textContent = "Tab icon preview";
      previewPane.append(preview, previewLabel);
      const controls = document.createElement("div");
      controls.className = "indicator-controls";
      const createGroup = (title, className) => {
        const group = document.createElement("section");
        group.className = `indicator-group ${className}`;
        const heading = document.createElement("h4");
        heading.textContent = title;
        const body = document.createElement("div");
        body.className = "indicator-group-fields";
        group.append(heading, body);
        controls.append(group);
        return body;
      };
      const styleFields = createGroup("Icon", "indicator-style-group");
      const iconTypeLabel = document.createElement("label");
      iconTypeLabel.append("Style");
      const iconType = document.createElement("select");
      iconType.className = "rule-type";
      iconType.append(
        new Option("Styled page favicon", "effect"),
        new Option("Badge only", "badge"),
        new Option("Custom icon URL", "custom"),
      );
      iconType.value = rule.config.iconType;
      iconTypeLabel.append(iconType);
      styleFields.append(iconTypeLabel);

      const sampleIcon = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#5d5fef"/><circle cx="16" cy="16" r="9" fill="none" stroke="white" stroke-width="2"/><path d="M7 16h18M16 7c3 3 3 15 0 18M16 7c-3 3-3 15 0 18" fill="none" stroke="white" stroke-width="2"/></svg>')}`;
      const renderPreview = () => {
        preview.src = rule.config.iconType === "custom"
          ? rule.config.iconUrl || sampleIcon
          : rule.config.iconType === "effect"
            ? styledFaviconIcon(sampleIcon, rule.config)
            : bookmarkBadgeIcon(rule.config);
      };

      if (rule.config.iconType === "effect") {
        const effectFields = createGroup("Favicon appearance", "indicator-effect-group");
        const effectLabel = document.createElement("label");
        effectLabel.append("Favicon effect");
        const effect = document.createElement("select");
        effect.className = "rule-type";
        effect.append(...FAVICON_EFFECTS.map((value) => new Option(
          value[0].toUpperCase() + value.slice(1),
          value,
        )));
        effect.value = rule.config.effect;
        effectLabel.append(effect);
        effectFields.append(effectLabel);
        if (rule.config.effect === "outline") {
          const outlineShapeLabel = document.createElement("label");
          outlineShapeLabel.append("Outline shape");
          const outlineShape = document.createElement("select");
          outlineShape.className = "rule-type";
          outlineShape.append(
            new Option("Circle", "circle"),
            new Option("Rounded square", "rounded"),
          );
          outlineShape.value = rule.config.outlineShape;
          outlineShapeLabel.append(outlineShape);
          const outlineColorLabel = document.createElement("label");
          outlineColorLabel.append("Outline color");
          const outlineColor = document.createElement("input");
          outlineColor.type = "color";
          outlineColor.value = rule.config.outlineColor;
          outlineColorLabel.append(outlineColor);
          effectFields.append(outlineShapeLabel, outlineColorLabel);
          outlineShape.addEventListener("change", () => {
            rule.config.outlineShape = OUTLINE_SHAPES.includes(outlineShape.value)
              ? outlineShape.value
              : "circle";
            renderPreview();
            syncPageRules();
          });
          outlineColor.addEventListener("input", () => {
            rule.config.outlineColor = outlineColor.value;
            renderPreview();
            syncPageRules();
          });
        }
        const badgeEnabledLabel = document.createElement("label");
        badgeEnabledLabel.className = "rule-toggle-label indicator-badge-toggle";
        const badgeEnabled = document.createElement("input");
        badgeEnabled.type = "checkbox";
        badgeEnabled.checked = rule.config.badgeEnabled;
        badgeEnabledLabel.append(badgeEnabled, "Add badge");
        effectFields.append(badgeEnabledLabel);
        effect.addEventListener("change", () => {
          rule.config.effect = effect.value;
          syncPageRules({ renderPage: true });
        });
        badgeEnabled.addEventListener("change", () => {
          rule.config.badgeEnabled = badgeEnabled.checked;
          syncPageRules({ renderPage: true });
        });
      }

      if (rule.config.iconType === "custom") {
        const iconUrlLabel = document.createElement("label");
        iconUrlLabel.className = "indicator-url-field";
        iconUrlLabel.append("Icon URL");
        const iconUrl = document.createElement("input");
        iconUrl.type = "text";
        iconUrl.value = rule.config.iconUrl;
        iconUrl.placeholder = "https://example.com/icon.png";
        iconUrlLabel.append(iconUrl);
        styleFields.append(iconUrlLabel);
        iconUrl.addEventListener("input", () => {
          rule.config.iconUrl = iconUrl.value;
          error.textContent = validatePageRule(rule) ?? "";
          renderPreview();
          syncPageRules();
        });
      }

      if (rule.config.iconType === "badge" || rule.config.badgeEnabled) {
        const badgeFields = createGroup(
          rule.config.iconType === "badge" ? "Badge" : "Overlay badge",
          "indicator-badge-group",
        );
        const options = [
          ["Shape", "badgeShape", BADGE_SHAPES, { circle: "Circle", rounded: "Rounded square" }],
          ["Symbol", "badgeSymbol", BADGE_SYMBOLS, { bookmark: "Bookmark", check: "Check", star: "Star", dot: "Dot", none: "None" }],
          ["Badge size", "badgeSize", BADGE_SIZES, { small: "Small", medium: "Medium", large: "Large" }],
          ["Symbol size", "symbolSize", SYMBOL_SIZES, { small: "Small", medium: "Medium", large: "Large" }],
        ];
        for (const [labelText, key, values, labels] of options) {
          if (rule.config.iconType === "badge" && key === "badgeSize") {
            continue;
          }
          const label = document.createElement("label");
          label.append(labelText);
          const select = document.createElement("select");
          select.className = "rule-type";
          select.append(...values.map((value) => new Option(labels[value], value)));
          select.value = rule.config[key];
          label.append(select);
          badgeFields.append(label);
          select.addEventListener("change", () => {
            rule.config[key] = select.value;
            renderPreview();
            syncPageRules();
          });
        }
        if (rule.config.iconType !== "badge") {
          const positionField = document.createElement("fieldset");
          positionField.className = "badge-position-field";
          const legend = document.createElement("legend");
          legend.textContent = "Position";
          const grid = document.createElement("div");
          grid.className = "badge-position-grid";
          const positionLabels = {
            topLeft: "Top left", topCenter: "Top center", topRight: "Top right",
            middleLeft: "Middle left", center: "Center", middleRight: "Middle right",
            bottomLeft: "Bottom left", bottomCenter: "Bottom center", bottomRight: "Bottom right",
          };
          for (const position of BADGE_POSITIONS) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "badge-position-button";
            button.title = positionLabels[position];
            button.setAttribute("aria-label", positionLabels[position]);
            button.setAttribute("aria-pressed", String(rule.config.badgePosition === position));
            button.addEventListener("click", () => {
              rule.config.badgePosition = position;
              for (const candidate of grid.children) {
                candidate.setAttribute("aria-pressed", String(candidate === button));
              }
              renderPreview();
              syncPageRules();
            });
            grid.append(button);
          }
          positionField.append(legend, grid);
          badgeFields.append(positionField);
        }
        const colorLabel = document.createElement("label");
        colorLabel.append("Color");
        const color = document.createElement("input");
        color.type = "color";
        color.value = rule.config.badgeColor;
        colorLabel.append(color);
        badgeFields.append(colorLabel);
        color.addEventListener("input", () => {
          rule.config.badgeColor = color.value;
          renderPreview();
          syncPageRules();
        });
        const opacityLabel = document.createElement("label");
        opacityLabel.className = "symbol-opacity-field";
        const opacityValue = document.createElement("output");
        opacityValue.textContent = `${Math.round(rule.config.symbolOpacity * 100)}%`;
        opacityLabel.append("Symbol opacity ", opacityValue);
        const opacity = document.createElement("input");
        opacity.type = "range";
        opacity.min = "0";
        opacity.max = "1";
        opacity.step = "0.05";
        opacity.value = String(rule.config.symbolOpacity);
        opacityLabel.append(opacity);
        badgeFields.append(opacityLabel);
        opacity.addEventListener("input", () => {
          rule.config.symbolOpacity = Number(opacity.value);
          opacityValue.textContent = `${Math.round(rule.config.symbolOpacity * 100)}%`;
          renderPreview();
          syncPageRules();
        });
      }
      indicatorEditor.append(previewPane, controls);
      fields.append(indicatorEditor);
      renderPreview();

      iconType.addEventListener("change", () => {
        rule.config.iconType = iconType.value;
        syncPageRules({ renderPage: true });
      });
    }

    const note = document.createElement("p");
    note.className = "rule-source";
    note.textContent = rule.type === BOOKMARK_TITLE_PAGE_RULE_TYPE
      ? "The first matching enabled title rule uses the saved bookmark name as the tab title."
      : "The first matching enabled indicator rule can transform the page favicon, add a badge, or replace it with a custom icon.";
    const error = document.createElement("p");
    error.className = "rule-error";
    error.textContent = validatePageRule(rule) ?? "";
    name.addEventListener("input", () => {
      rule.name = name.value;
      error.textContent = validatePageRule(rule) ?? "";
      syncPageRules();
    });
    type.addEventListener("change", () => {
      pageRules[index] = changePageRuleType(rule, type.value);
      syncPageRules({ renderPage: true });
    });
    urlMatcher.matchSelect.addEventListener("change", () => {
      rule.config.matchType = urlMatcher.matchSelect.value;
      syncPageRules({ renderPage: true });
    });
    urlMatcher.patternInput.addEventListener("input", () => {
      rule.config.urlPattern = urlMatcher.patternInput.value;
      error.textContent = validatePageRule(rule) ?? "";
      syncPageRules();
    });
    pathMatcher.sourceSelect.addEventListener("change", () => {
      rule.config.pathSource = BOOKMARK_PATH_SOURCES.includes(pathMatcher.sourceSelect.value)
        ? pathMatcher.sourceSelect.value
        : "either";
      syncPageRules();
    });
    pathMatcher.matchSelect.addEventListener("change", () => {
      rule.config.pathMatchType = pathMatcher.matchSelect.value;
      syncPageRules({ renderPage: true });
    });
    pathMatcher.patternInput.addEventListener("input", () => {
      rule.config.pathPattern = pathMatcher.patternInput.value;
      error.textContent = validatePageRule(rule) ?? "";
      syncPageRules();
    });
    pathMatcher.pickerButton.addEventListener("click", () => {
      showPathPicker(pathMatcher.sourceSelect.value, (path) => {
        pathMatcher.patternInput.value = formatPickedPath(path, pathMatcher.matchSelect.value);
        pathMatcher.patternInput.dispatchEvent(new Event("input", { bubbles: true }));
      });
    });
    card.append(header, fields, note, error);
    return card;
  });
  rulesPageList.replaceChildren(
    ...renderGroupedRuleCards("page", pageRules, cards, pageRuleGroups),
  );
}

function renderBookmarkingRulesPage() {
  if (bookmarkingRules.length === 0 && bookmarkingRuleGroups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "rules-empty";
    empty.textContent = "No bookmarking rules. Add one to enrich bookmarks as they are saved.";
    rulesPageList.replaceChildren(empty);
    return;
  }

  const createCard = (rule, index) => {
    const card = document.createElement("article");
    card.className = "global-rule-card bookmarking-rule-card";
    card.dataset.ruleId = rule.id;
    const header = document.createElement("header");

    const fold = createRuleFoldButton(card, rule);

    const name = document.createElement("input");
    name.className = "rule-name";
    name.value = rule.name;
    name.setAttribute("aria-label", "Rule name");
    const nameLabel = document.createElement("label");
    nameLabel.className = "rule-name-field";
    nameLabel.append("Name", name);

    const type = document.createElement("select");
    type.className = "rule-type";
    type.setAttribute("aria-label", "Rule type");
    type.append(
      new Option("Page image", PAGE_IMAGE_RULE_TYPE),
      new Option("Destination folder", DESTINATION_FOLDER_RULE_TYPE),
    );
    type.value = rule.type;

    const actions = document.createElement("div");
    actions.className = "rule-card-actions";
    actions.append(createRuleEnabledToggle(rule, () => syncBookmarkingRules()));
    const duplicate = document.createElement("button");
    duplicate.type = "button";
    duplicate.className = "duplicate-rule";
    duplicate.textContent = "Duplicate";
    duplicate.addEventListener("click", () => {
      bookmarkingRules.splice(index + 1, 0, duplicateBookmarkingRule(rule));
      syncBookmarkingRules({ renderPage: true });
    });
    actions.append(duplicate);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-rule";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      bookmarkingRules = bookmarkingRules.filter((candidate) => candidate.id !== rule.id);
      collapsedRuleIds.delete(rule.id);
      syncCollapsedRules();
      syncBookmarkingRules({ renderPage: true });
    });
    actions.append(remove);
    header.append(fold, nameLabel, type, actions);

    const fields = document.createElement("div");
    fields.className = "rule-fields";
    const urlMatcher = createMatcherControl({
      kind: "URL",
      matchType: rule.config.matchType,
      pattern: rule.config.urlPattern,
      placeholder: rule.config.matchType === "regex"
        ? "^https://example\\.com/"
        : "example.com/path",
    });

    if (rule.type === PAGE_IMAGE_RULE_TYPE) {
      const selectorsField = document.createElement("section");
      selectorsField.className = "image-selectors-field";
      const selectorsHeader = document.createElement("div");
      selectorsHeader.className = "image-selectors-header";
      const typeHeader = document.createElement("span");
      typeHeader.textContent = "Type";
      const expressionHeader = document.createElement("span");
      expressionHeader.textContent = "Selector expression";
      selectorsHeader.append(document.createElement("span"), typeHeader, expressionHeader);
      selectorsField.append(selectorsHeader);

      rule.config.selectors.forEach((selector, selectorIndex) => {
        const row = document.createElement("div");
        row.className = "image-selector-row";
        row.dataset.selectorIndex = String(selectorIndex);
        const drag = document.createElement("button");
        drag.type = "button";
        drag.className = "image-selector-drag";
        drag.draggable = true;
        drag.textContent = "⠿";
        drag.title = "Drag to reorder";
        drag.setAttribute("aria-label", `Drag selector ${selectorIndex + 1} to reorder`);
        drag.addEventListener("dragstart", (event) => {
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData(IMAGE_SELECTOR_DRAG_TYPE, String(selectorIndex));
          row.classList.add("dragging");
        });
        drag.addEventListener("dragend", () => {
          for (const candidate of selectorsField.querySelectorAll(".image-selector-row")) {
            candidate.classList.remove("dragging", "drop-before", "drop-after");
          }
        });

        const selectorType = document.createElement("select");
        selectorType.className = "rule-type image-selector-type";
        selectorType.append(new Option("CSS", "css"), new Option("XPath", "xpath"));
        selectorType.value = selector.type;
        selectorType.setAttribute("aria-label", `Selector ${selectorIndex + 1} type`);
        selectorType.addEventListener("change", () => {
          selector.type = selectorType.value;
          syncBookmarkingRules({ renderPage: true });
        });

        const expression = document.createElement("input");
        expression.type = "text";
        expression.value = selector.expression;
        expression.placeholder = selector.type === "xpath"
          ? "//*[@id='content']//img"
          : "#content img.cover";
        expression.setAttribute("aria-label", `Selector ${selectorIndex + 1} expression`);
        expression.addEventListener("input", () => {
          selector.expression = expression.value;
          error.textContent = validateBookmarkingRule(rule) ?? "";
          syncBookmarkingRules();
        });

        row.addEventListener("dragover", (event) => {
          if (!event.dataTransfer.types.includes(IMAGE_SELECTOR_DRAG_TYPE)) {
            return;
          }
          event.preventDefault();
          const after = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
          row.classList.toggle("drop-before", !after);
          row.classList.toggle("drop-after", after);
        });
        row.addEventListener("dragleave", () => {
          row.classList.remove("drop-before", "drop-after");
        });
        row.addEventListener("drop", (event) => {
          const draggedIndex = Number(event.dataTransfer.getData(IMAGE_SELECTOR_DRAG_TYPE));
          if (!Number.isInteger(draggedIndex) || draggedIndex === selectorIndex) {
            return;
          }
          event.preventDefault();
          const after = event.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
          const [moved] = rule.config.selectors.splice(draggedIndex, 1);
          const adjustedTarget = draggedIndex < selectorIndex ? selectorIndex - 1 : selectorIndex;
          rule.config.selectors.splice(adjustedTarget + (after ? 1 : 0), 0, moved);
          syncBookmarkingRules({ renderPage: true });
        });

        if (selectorIndex === 0) {
          row.append(drag, selectorType, expression, document.createElement("span"));
        } else {
          const removeSelector = document.createElement("button");
          removeSelector.type = "button";
          removeSelector.className = "remove-image-selector";
          removeSelector.textContent = "−";
          removeSelector.setAttribute("aria-label", `Remove selector ${selectorIndex + 1}`);
          removeSelector.addEventListener("click", () => {
            rule.config.selectors.splice(selectorIndex, 1);
            syncBookmarkingRules({ renderPage: true });
          });
          row.append(drag, selectorType, expression, removeSelector);
        }
        selectorsField.append(row);
      });

      const selectorsFooter = document.createElement("footer");
      selectorsFooter.className = "image-selectors-footer";
      const addFallback = document.createElement("button");
      addFallback.type = "button";
      addFallback.textContent = "Add";
      addFallback.addEventListener("click", () => {
        rule.config.selectors.push({
          type: rule.config.selectors.at(-1)?.type ?? "css",
          expression: "",
        });
        syncBookmarkingRules({ renderPage: true });
      });
      selectorsFooter.append(addFallback);
      selectorsField.append(selectorsFooter);

      const sourceTypeLabel = document.createElement("label");
      sourceTypeLabel.append("Image source");
      const sourceType = document.createElement("select");
      sourceType.className = "rule-type";
      sourceType.append(
        new Option("Auto (background, poster, then src)", "auto"),
        new Option("Image src", "src"),
        new Option("CSS background-image", "background"),
        new Option("Video poster", "poster"),
      );
      sourceType.value = rule.config.sourceType;
      sourceTypeLabel.append(sourceType);

      const overwriteLabel = document.createElement("label");
      overwriteLabel.className = "rule-toggle-label";
      const overwrite = document.createElement("input");
      overwrite.type = "checkbox";
      overwrite.checked = rule.config.overwrite;
      overwriteLabel.append(overwrite, "Overwrite an existing custom image");
      const matcherColumn = document.createElement("section");
      matcherColumn.className = "url-matcher-column";
      const imageOptions = document.createElement("div");
      imageOptions.className = "image-rule-options";
      imageOptions.append(sourceTypeLabel, overwriteLabel);
      matcherColumn.append(imageOptions);
      const columns = document.createElement("div");
      columns.className = "page-image-rule-columns";
      columns.append(matcherColumn, selectorsField);
      fields.append(urlMatcher.row, columns);
      sourceType.addEventListener("change", () => {
        rule.config.sourceType = sourceType.value;
        syncBookmarkingRules();
      });
      overwrite.addEventListener("change", () => {
        rule.config.overwrite = overwrite.checked;
        syncBookmarkingRules();
      });
    } else {
      const folderLabel = document.createElement("label");
      folderLabel.append("Destination folder");
      const folder = document.createElement("select");
      folder.className = "rule-type";
      folder.append(new Option("Choose a folder…", ""));
      for (const { node, depth } of listFolders(root).filter(({ node }) => (
        node.id !== root.id && !node.unmodifiable
      ))) {
        folder.append(new Option(`${"— ".repeat(Math.max(0, depth - 1))}${folderName(node)}`, node.id));
      }
      folder.value = rule.config.folderId;
      folderLabel.append(folder);
      fields.append(urlMatcher.row, folderLabel);
      folder.addEventListener("change", () => {
        rule.config.folderId = folder.value;
        error.textContent = validateBookmarkingRule(rule) ?? "";
        syncBookmarkingRules();
      });
    }

    const regexTester = document.createElement("details");
    regexTester.className = "regex-tester";
    regexTester.hidden = rule.config.matchType !== "regex";
    const regexTesterSummary = document.createElement("summary");
    regexTesterSummary.textContent = "Test";
    const testUrlLabel = document.createElement("label");
    testUrlLabel.append("Test URL (uses the full URL, including query and hash)");
    const testUrl = document.createElement("input");
    testUrl.type = "url";
    testUrl.placeholder = "https://example.com/path?query=value#section";
    testUrlLabel.append(testUrl);
    const testResult = document.createElement("div");
    testResult.className = "regex-test-result";
    testResult.textContent = "Paste a URL to test this regular expression.";
    regexTester.append(regexTesterSummary, testUrlLabel, testResult);

    const renderRegexTest = () => {
      testResult.className = "regex-test-result";
      if (!testUrl.value) {
        testResult.textContent = "Paste a URL to test this regular expression.";
        return;
      }
      const result = inspectUrlRegex(rule.config.urlPattern, testUrl.value);
      if (result.error) {
        testResult.classList.add("error");
        testResult.textContent = result.error;
        return;
      }
      if (!result.matched) {
        testResult.classList.add("no-match");
        testResult.textContent = "No match";
        return;
      }
      testResult.classList.add("matched");
      const heading = document.createElement("strong");
      heading.textContent = "Matched";
      const fullMatch = document.createElement("code");
      fullMatch.textContent = `Full match: ${JSON.stringify(result.fullMatch)}`;
      const captures = document.createElement("div");
      captures.className = "regex-captures";
      const entries = [
        ...result.captures.map((value, captureIndex) => [
          `$${captureIndex + 1}`,
          value,
        ]),
        ...Object.entries(result.namedCaptures).map(([captureName, value]) => [
          captureName,
          value,
        ]),
      ];
      if (entries.length === 0) {
        captures.textContent = "No capture groups";
      } else {
        for (const [captureName, value] of entries) {
          const capture = document.createElement("code");
          capture.textContent = `${captureName}: ${value === undefined ? "(unmatched)" : JSON.stringify(value)}`;
          captures.append(capture);
        }
      }
      testResult.replaceChildren(heading, fullMatch, captures);
    };
    testUrl.addEventListener("input", renderRegexTest);

    const error = document.createElement("p");
    error.className = "rule-error";
    error.textContent = validateBookmarkingRule(rule) ?? "";

    name.addEventListener("input", () => {
      rule.name = name.value;
      error.textContent = validateBookmarkingRule(rule) ?? "";
      syncBookmarkingRules();
    });
    type.addEventListener("change", () => {
      bookmarkingRules[index] = changeBookmarkingRuleType(rule, type.value);
      syncBookmarkingRules({ renderPage: true });
    });
    urlMatcher.matchSelect.addEventListener("change", () => {
      rule.config.matchType = urlMatcher.matchSelect.value;
      syncBookmarkingRules({ renderPage: true });
    });
    urlMatcher.patternInput.addEventListener("input", () => {
      rule.config.urlPattern = urlMatcher.patternInput.value;
      error.textContent = validateBookmarkingRule(rule) ?? "";
      renderRegexTest();
      syncBookmarkingRules();
    });
    card.append(header, fields, regexTester, error);
    return card;
  };

  const cards = bookmarkingRules.map(
    (rule) => createCard(rule, bookmarkingRules.indexOf(rule)),
  );
  rulesPageList.replaceChildren(
    ...renderGroupedRuleCards(
      "bookmarking",
      bookmarkingRules,
      cards,
      bookmarkingRuleGroups,
    ),
  );
}

function renderGlobalRulesPage() {
  const rules = globalRuleList();
  if (rules.length === 0 && organizationRuleGroups.length === 0) {
    const empty = document.createElement("p");
    empty.className = "rules-empty";
    empty.textContent = "No global rules. Add one to start shaping the bookmark view.";
    rulesPageList.replaceChildren(empty);
    return;
  }

  const cards = rules.map((rule, index) => {
    const card = document.createElement("article");
    card.className = "global-rule-card";
    card.dataset.ruleId = rule.id;
    const header = document.createElement("header");

    const fold = createRuleFoldButton(card, rule);

    const name = document.createElement("input");
    name.className = "rule-name";
    name.value = rule.name;
    name.setAttribute("aria-label", "Rule name");

    const type = document.createElement("select");
    type.className = "rule-type";
    type.setAttribute("aria-label", "Rule type");
    type.append(new Option("Regex virtual folder", REGEX_VIRTUAL_FOLDER_TYPE));
    type.value = rule.type;

    const actions = document.createElement("div");
    actions.className = "rule-card-actions";
    actions.append(createRuleEnabledToggle(rule, () => syncRulesAfterEdit()));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "remove-rule";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      globalRules = globalRules.filter(
        (candidate) => candidate.id !== rule.id && candidate.overrides !== rule.id,
      );
      syncRulesAfterEdit({ renderPage: true });
    });
    actions.append(remove);
    header.append(fold, name, type, actions);

    const fields = document.createElement("div");
    fields.className = "rule-fields";
    const urlMatcher = createMatcherControl({
      kind: "URL",
      matchType: rule.config.matchType,
      pattern: rule.config.urlPattern,
      placeholder: rule.config.matchType === "regex"
        ? "^https://example\\.com/"
        : "example.com/path",
    });
    fields.append(urlMatcher.row);
    const addField = (labelText, key, className = "") => {
      const label = document.createElement("label");
      if (className) {
        label.className = className;
      }
      label.append(labelText);
      const input = document.createElement("input");
      input.type = "text";
      input.value = rule.config[key];
      label.append(input);
      fields.append(label);
      input.addEventListener("input", () => {
        rule.config[key] = input.value;
        error.textContent = validateRegexRule(rule) ?? "";
        syncRulesAfterEdit();
      });
    };
    addField("Regular expression", "pattern", "pattern-field");
    addField("Flags", "flags");
    addField("Virtual folder", "folder", "output-field");
    addField("Remaining title", "title", "output-field");

    const repeatLabel = document.createElement("label");
    repeatLabel.className = "rule-toggle-label";
    const repeat = document.createElement("input");
    repeat.type = "checkbox";
    repeat.checked = rule.config.repeat;
    repeatLabel.append(repeat, "Repeat while matching");
    fields.append(repeatLabel);

    const error = document.createElement("p");
    error.className = "rule-error";
    error.textContent = validateRegexRule(rule) ?? "";

    name.addEventListener("input", () => {
      rule.name = name.value;
      error.textContent = validateRegexRule(rule) ?? "";
      syncRulesAfterEdit();
    });
    repeat.addEventListener("change", () => {
      rule.config.repeat = repeat.checked;
      syncRulesAfterEdit();
    });
    urlMatcher.matchSelect.addEventListener("change", () => {
      rule.config.matchType = urlMatcher.matchSelect.value;
      syncRulesAfterEdit({ renderPage: true });
    });
    urlMatcher.patternInput.addEventListener("input", () => {
      rule.config.urlPattern = urlMatcher.patternInput.value;
      error.textContent = validateRegexRule(rule) ?? "";
      syncRulesAfterEdit();
    });

    card.append(header, fields, error);
    return card;
  });
  rulesPageList.replaceChildren(
    ...renderGroupedRuleCards(
      "organization",
      rules,
      cards,
      organizationRuleGroups,
    ),
  );
}

function renderFolderRulesPage() {
  const folder = findNode(viewRoot, rulesPageFolderId);
  const rules = globalRuleList();
  if (!folder || rules.length === 0) {
    const empty = document.createElement("p");
    empty.className = "rules-empty";
    empty.textContent = rules.length === 0
      ? "There are no global rules to override."
      : "This folder is no longer available.";
    rulesPageList.replaceChildren(empty);
    return;
  }

  const effective = getEffectiveRules(viewRoot, globalRules, folder.id);
  const cards = rules.map((rule) => {
    const current = globalRules.find((candidate) =>
      candidate.scope.type === "folder" &&
      candidate.scope.folderId === folder.id &&
      candidate.overrides === rule.id,
    );
    const source = getRuleStateSource(viewRoot, globalRules, folder.id, rule.id);
    const effectiveRule = effective.find((candidate) => candidate.id === rule.id);

    const card = document.createElement("article");
    card.className = "global-rule-card folder-rule-card";
    const header = document.createElement("header");
    const name = document.createElement("strong");
    name.textContent = rule.name;
    const type = document.createElement("span");
    type.className = "rule-type-label";
    type.textContent = "Regex virtual folder";
    const mode = document.createElement("select");
    mode.className = "rule-type";
    mode.setAttribute("aria-label", `${rule.name} state for ${folderName(folder)}`);
    mode.append(
      new Option("Inherit", "inherit"),
      new Option("Enabled here", "enabled"),
      new Option("Disabled here", "disabled"),
    );
    mode.value = current ? (current.enabled ? "enabled" : "disabled") : "inherit";
    header.append(name, type, mode);

    const sourceText = document.createElement("p");
    sourceText.className = "rule-source";
    const sourceName = source?.scope.type === "folder"
      ? source.scope.folderId === folder.id
        ? "this folder"
        : `parent folder “${folderName(findNode(viewRoot, source.scope.folderId))}”`
      : "global rules";
    sourceText.textContent =
      `${effectiveRule?.enabled ? "Enabled" : "Disabled"} via ${sourceName}. Descendants inherit this state.`;

    mode.addEventListener("change", () => {
      globalRules = globalRules.filter((candidate) =>
        !(candidate.scope.type === "folder" &&
          candidate.scope.folderId === folder.id &&
          candidate.overrides === rule.id),
      );
      if (mode.value !== "inherit") {
        globalRules.push({
          id: `folder:${folder.id}:state:${rule.id}`,
          name: `${rule.name} state`,
          enabled: mode.value === "enabled",
          scope: { type: "folder", folderId: folder.id },
          overrides: rule.id,
          type: RULE_STATE_TYPE,
        });
      }
      syncRulesAfterEdit({ renderPage: true });
    });
    card.append(header, sourceText);
    return card;
  });
  rulesPageList.replaceChildren(...cards);
}

function saveVirtualFolderStyle() {
  virtualFolderStyle = normalizeVirtualFolderStyle(virtualFolderStyle);
  chrome.storage.local.set({ virtualFolderStyle }).catch(console.error);
  if (root) {
    renderFolderTree();
    selectFolder(selectedFolderId);
  }
}

function renderSettingsPage() {
  const card = document.createElement("article");
  card.className = "global-rule-card settings-card";
  const header = document.createElement("header");
  const title = document.createElement("strong");
  title.textContent = "Virtual folder markers";
  header.append(title);

  const fields = document.createElement("div");
  fields.className = "settings-fields";
  const placement = document.createElement("select");
  placement.append(
    new Option("On folder icon", "icon"),
    new Option("After folder name", "name"),
  );
  placement.value = virtualFolderStyle.placement;
  const shape = document.createElement("select");
  shape.append(
    new Option("Circle", "circle"),
    new Option("Rounded square", "rounded"),
    new Option("Pill", "pill"),
  );
  shape.value = virtualFolderStyle.shape;
  const ruleColor = document.createElement("input");
  ruleColor.type = "color";
  ruleColor.value = virtualFolderStyle.ruleColor;
  const manualColor = document.createElement("input");
  manualColor.type = "color";
  manualColor.value = virtualFolderStyle.manualColor;
  const imageRefreshBatchSize = document.createElement("input");
  imageRefreshBatchSize.type = "number";
  imageRefreshBatchSize.min = "1";
  imageRefreshBatchSize.max = "10";
  imageRefreshBatchSize.step = "1";
  imageRefreshBatchSize.value = String(refreshBatchSize);
  const addField = (labelText, control) => {
    const label = document.createElement("label");
    label.append(labelText, control);
    fields.append(label);
  };
  addField("Marker placement", placement);
  addField("Marker shape", shape);
  addField("Rule virtual folder", ruleColor);
  addField("Manual virtual folder", manualColor);
  addField("Concurrent refresh tabs", imageRefreshBatchSize);

  const preview = document.createElement("div");
  preview.className = "folder-style-preview";
  const renderPreview = () => {
    preview.replaceChildren();
    for (const node of [
      { id: "preview-rule", title: "Rule virtual folder", virtual: true },
      { id: "preview-manual", title: "Manual virtual folder", virtual: true, manual: true },
    ]) {
      const row = document.createElement("span");
      row.className = "folder-style-preview-item";
      const icon = document.createElement("span");
      icon.className = "tree-folder-icon";
      icon.setAttribute("aria-hidden", "true");
      renderFolderIcon(icon, undefined, "🗂️");
      const name = document.createElement("span");
      name.textContent = node.title;
      row.append(icon, name);
      renderFolderTypeBadge(icon, row, node);
      preview.append(row);
    }
  };
  const update = () => {
    virtualFolderStyle = normalizeVirtualFolderStyle({
      placement: placement.value,
      shape: shape.value,
      ruleColor: ruleColor.value,
      manualColor: manualColor.value,
    });
    saveVirtualFolderStyle();
    renderPreview();
  };
  placement.addEventListener("change", update);
  shape.addEventListener("change", update);
  ruleColor.addEventListener("input", update);
  manualColor.addEventListener("input", update);
  imageRefreshBatchSize.addEventListener("change", () => {
    refreshBatchSize = Math.min(
      10,
      Math.max(1, Math.floor(Number(imageRefreshBatchSize.value)) || 1),
    );
    imageRefreshBatchSize.value = String(refreshBatchSize);
    chrome.storage.local.set({ refreshBatchSize }).catch(console.error);
  });
  renderPreview();
  card.append(header, fields, preview);

  const cleanupCard = document.createElement("article");
  cleanupCard.className = "global-rule-card settings-card settings-job";
  const cleanupHeader = document.createElement("header");
  const cleanupTitle = document.createElement("strong");
  cleanupTitle.textContent = "Custom image cleanup";
  cleanupHeader.append(cleanupTitle);
  const cleanupIntro = document.createElement("p");
  cleanupIntro.textContent = "Remove image records whose bookmark, folder, or virtual folder no longer exists.";
  const runCleanup = document.createElement("button");
  runCleanup.className = "primary-button settings-job-button";
  runCleanup.type = "button";
  runCleanup.textContent = "Remove orphan images";
  const cleanupProgress = document.createElement("progress");
  cleanupProgress.max = 1;
  cleanupProgress.value = 0;
  const cleanupStatus = document.createElement("p");
  cleanupStatus.className = "settings-job-status";
  cleanupStatus.setAttribute("aria-live", "polite");
  cleanupStatus.textContent = "Ready.";
  runCleanup.addEventListener("click", async () => {
    runCleanup.disabled = true;
    cleanupStatus.textContent = "Scanning image records…";
    const validIds = new Set();
    const collectIds = (node) => {
      if (!node || validIds.has(node.id)) {
        return;
      }
      validIds.add(node.id);
      for (const child of node.children ?? []) {
        collectIds(child);
      }
    };
    collectIds(root);
    collectIds(rulesViewRoot());
    try {
      const result = await cleanupOrphanCustomIcons(
        validIds,
        chrome,
        (progress) => {
          cleanupProgress.max = Math.max(1, progress.total);
          cleanupProgress.value = progress.processed;
          cleanupStatus.textContent = progress.total === 0
            ? "No orphan image records found."
            : `Removed ${progress.removed} of ${progress.total} orphan images.`;
        },
      );
      for (const id of Object.keys(customIcons)) {
        if (!validIds.has(id)) {
          delete customIcons[id];
        }
      }
      cleanupStatus.textContent = result.total === 0
        ? "No orphan image records found."
        : `Finished: removed ${result.removed} orphan images.`;
    } catch (error) {
      cleanupStatus.textContent = error instanceof Error
        ? error.message
        : "Could not clean up custom images.";
    } finally {
      runCleanup.disabled = false;
    }
  });
  cleanupCard.append(
    cleanupHeader,
    cleanupIntro,
    runCleanup,
    cleanupProgress,
    cleanupStatus,
  );
  rulesPageList.replaceChildren(card, cleanupCard);
}

function renderRulesPage() {
  if (showingSettingsPage) {
    renderSettingsPage();
  } else if (showingPageRulesPage) {
    renderPageRulesPage();
  } else if (showingBookmarkingRulesPage) {
    renderBookmarkingRulesPage();
  } else if (rulesPageFolderId) {
    renderFolderRulesPage();
  } else {
    renderGlobalRulesPage();
  }
}

function showRulesPage({ folderId, persist = true } = {}) {
  showingRulesPage = true;
  showingBookmarkingRulesPage = false;
  showingPageRulesPage = false;
  showingSettingsPage = false;
  rulesPageFolderId = folderId;
  resetSearch();
  hideContextMenu();
  content.classList.add("showing-rules");
  rulesPage.hidden = false;
  rulesNavigation.classList.toggle("selected", !folderId);
  rulesNavigation.setAttribute("aria-current", folderId ? "false" : "page");
  bookmarkingRulesNavigation.classList.remove("selected");
  bookmarkingRulesNavigation.removeAttribute("aria-current");
  pageRulesNavigation.classList.remove("selected");
  pageRulesNavigation.removeAttribute("aria-current");
  settingsNavigation.classList.remove("selected");
  settingsNavigation.removeAttribute("aria-current");
  addRuleButton.hidden = Boolean(folderId);
  addRuleGroupButton.hidden = Boolean(folderId);
  const folder = folderId ? findNode(viewRoot, folderId) : undefined;
  rulesPageEyebrow.textContent = folderId ? "Folder rules" : "Global";
  rulesPageTitle.textContent = folderId ? folderName(folder) : "Organization Rules";
  rulesPageIntro.textContent = folderId
    ? "Override global rule states here. Each choice is inherited by descendant folders."
    : "Organization rules run from top to bottom and shape bookmark names and virtual folders.";
  renderRulesPage();
  if (persist) {
    chrome.storage.local.set({
      markdeckPage: folderId ? "folderRules" : "rules",
      markdeckRulesFolderId: folderId,
    }).catch(console.error);
  }
}

function showBookmarkingRulesPage({ persist = true } = {}) {
  showingRulesPage = true;
  showingBookmarkingRulesPage = true;
  showingPageRulesPage = false;
  showingSettingsPage = false;
  rulesPageFolderId = undefined;
  resetSearch();
  hideContextMenu();
  content.classList.add("showing-rules");
  rulesPage.hidden = false;
  rulesNavigation.classList.remove("selected");
  rulesNavigation.removeAttribute("aria-current");
  bookmarkingRulesNavigation.classList.add("selected");
  bookmarkingRulesNavigation.setAttribute("aria-current", "page");
  pageRulesNavigation.classList.remove("selected");
  pageRulesNavigation.removeAttribute("aria-current");
  settingsNavigation.classList.remove("selected");
  settingsNavigation.removeAttribute("aria-current");
  addRuleButton.hidden = false;
  addRuleGroupButton.hidden = false;
  rulesPageEyebrow.textContent = "Global";
  rulesPageTitle.textContent = "Bookmarking Rules";
  rulesPageIntro.textContent = "Bookmarking rules run from top to bottom when the bookmark editor opens.";
  renderRulesPage();
  if (persist) {
    chrome.storage.local.set({ markdeckPage: "bookmarkingRules" }).catch(console.error);
  }
}

function showPageRulesPage({ persist = true } = {}) {
  showingRulesPage = true;
  showingBookmarkingRulesPage = false;
  showingPageRulesPage = true;
  showingSettingsPage = false;
  rulesPageFolderId = undefined;
  resetSearch();
  hideContextMenu();
  content.classList.add("showing-rules");
  rulesPage.hidden = false;
  rulesNavigation.classList.remove("selected");
  rulesNavigation.removeAttribute("aria-current");
  bookmarkingRulesNavigation.classList.remove("selected");
  bookmarkingRulesNavigation.removeAttribute("aria-current");
  pageRulesNavigation.classList.add("selected");
  pageRulesNavigation.setAttribute("aria-current", "page");
  settingsNavigation.classList.remove("selected");
  settingsNavigation.removeAttribute("aria-current");
  addRuleButton.hidden = false;
  addRuleGroupButton.hidden = false;
  rulesPageEyebrow.textContent = "Global";
  rulesPageTitle.textContent = "Page Rules";
  rulesPageIntro.textContent = "Page rules run from top to bottom on bookmarked pages. URL matching applies to every rule; indicator rules can also match raw or virtual bookmark paths.";
  renderRulesPage();
  if (persist) {
    chrome.storage.local.set({ markdeckPage: "pageRules" }).catch(console.error);
  }
}

function showSettingsPage({ persist = true } = {}) {
  showingRulesPage = true;
  showingBookmarkingRulesPage = false;
  showingPageRulesPage = false;
  showingSettingsPage = true;
  rulesPageFolderId = undefined;
  resetSearch();
  hideContextMenu();
  content.classList.add("showing-rules");
  rulesPage.hidden = false;
  for (const navigation of [rulesNavigation, bookmarkingRulesNavigation, pageRulesNavigation]) {
    navigation.classList.remove("selected");
    navigation.removeAttribute("aria-current");
  }
  settingsNavigation.classList.add("selected");
  settingsNavigation.setAttribute("aria-current", "page");
  addRuleButton.hidden = true;
  addRuleGroupButton.hidden = true;
  rulesPageEyebrow.textContent = "Appearance";
  rulesPageTitle.textContent = "Settings";
  rulesPageIntro.textContent = "Choose how rule-generated and manual virtual folders are identified.";
  renderRulesPage();
  if (persist) {
    chrome.storage.local.set({ markdeckPage: "settings" }).catch(console.error);
  }
}

function showBookmarksPage({ persist = true } = {}) {
  showingRulesPage = false;
  showingBookmarkingRulesPage = false;
  showingPageRulesPage = false;
  showingSettingsPage = false;
  rulesPageFolderId = undefined;
  content.classList.remove("showing-rules");
  rulesPage.hidden = true;
  rulesNavigation.classList.remove("selected");
  rulesNavigation.removeAttribute("aria-current");
  bookmarkingRulesNavigation.classList.remove("selected");
  bookmarkingRulesNavigation.removeAttribute("aria-current");
  pageRulesNavigation.classList.remove("selected");
  pageRulesNavigation.removeAttribute("aria-current");
  settingsNavigation.classList.remove("selected");
  settingsNavigation.removeAttribute("aria-current");
  if (persist) {
    chrome.storage.local.set({ markdeckPage: "bookmarks" }).catch(console.error);
  }
}

function waitForTab(tabId, startReload) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => finish(reject, new Error("The site took too long to load")), 15_000);

    function listener(updatedTabId, changeInfo) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        finish(resolve);
      }
    }

    function finish(callback, value) {
      clearTimeout(timeout);
      chrome.tabs.onUpdated.removeListener(listener);
      callback(value);
    }

    chrome.tabs.onUpdated.addListener(listener);
    startReload().catch((error) => finish(reject, error));
  });
}

function renderBreadcrumbs(folder) {
  const path = findNodePath(viewRoot, folder.id) ?? [folder];
  const parts = [];
  for (const [index, node] of path.entries()) {
    if (index > 0) {
      const separator = document.createElement("span");
      separator.className = "breadcrumb-separator";
      separator.textContent = "›";
      separator.setAttribute("aria-hidden", "true");
      parts.push(separator);
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = folderName(node);
    button.title = folderName(node);
    if (node.id === folder.id) {
      button.setAttribute("aria-current", "page");
    } else {
      button.addEventListener("click", () => {
        showBookmarksPage();
        resetSearch();
        selectFolder(node.id);
        bookmarkList.focus();
      });
    }
    parts.push(button);
  }
  breadcrumbs.replaceChildren(...parts);
}

function revealFolderInTree(id) {
  const path = findNodePath(viewRoot, id);
  let expanded = false;
  for (const ancestor of path?.slice(0, -1) ?? []) {
    expanded = collapsedFolderIds.delete(ancestor.id) || expanded;
  }
  if (expanded) {
    chrome.storage.local.set({ collapsedFolderIds: [...collapsedFolderIds] }).catch(console.error);
    renderFolderTree();
  }
  folderTree
    .querySelector(`.folder-button[data-id="${CSS.escape(id)}"]`)
    ?.scrollIntoView({ block: "nearest" });
}

function selectFolder(id) {
  const folder = findNode(viewRoot, id);
  if (!folder || !isFolder(folder)) {
    return false;
  }

  selectedFolderId = id;
  selectionAnchorIndex = undefined;
  activeIndex = -1;
  hideContextMenu();
  chrome.storage.local.set({ selectedFolderId }).catch(console.error);
  folderTitle.textContent = searchState?.scope === "all" ? "All bookmarks" : folderName(folder);
  renderBreadcrumbs(folder);
  revealFolderInTree(id);

  const children = visibleNodes(folder);
  itemCount.textContent = searchState
    ? `${children.length} ${children.length === 1 ? "result" : "results"}`
    : `${children.length} ${children.length === 1 ? "item" : "items"}`;
  bookmarkList.replaceChildren(...children.map(createItem));
  applyCutStyle();
  renderSelectionStatus();

  for (const button of folderTree.querySelectorAll(".folder-button")) {
    const isSelected = button.dataset.id === id;
    button.classList.toggle("selected", isSelected);
    button.setAttribute("aria-current", isSelected ? "page" : "false");
  }

  if (children.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = searchState
      ? searchState.scope === "all" && !searchState.query
        ? "Start typing to search all bookmarks."
        : "No matching bookmarks."
      : "This folder is empty.";
    bookmarkList.append(emptyState);
  }

  syncSortControls();
  return true;
}

function createItem(node) {
  const item = document.createElement(node.url ? "a" : "button");
  item.className = `bookmark-item ${node.url ? "bookmark" : "folder"}`;
  item.setAttribute("role", "option");
  item.setAttribute("aria-selected", "false");
  item.dataset.id = node.id;
  item.tabIndex = -1;

  const icon = document.createElement("span");
  icon.className = "item-icon";
  icon.setAttribute("aria-hidden", "true");

  if (node.url) {
    if (bookmarkIconMode === "custom" && customIcons[node.id]) {
      renderFolderIcon(icon, customIcons[node.id], "↗");
    } else {
      renderFavicon(icon, node.url);
    }
  } else {
    renderFolderIcon(icon, customIcons[node.id], node.virtual ? "🗂️" : "📁");
  }

  const details = document.createElement("span");
  details.className = "item-details";

  const title = document.createElement("span");
  title.className = "item-title";
  title.textContent = node.title || node.url || "Untitled bookmark";
  details.append(title);
  if (!node.url) {
    renderFolderTypeBadge(icon, details, node);
  }
  const meta = document.createElement("span");
  meta.className = "item-meta";
  if (node.url) {
    meta.textContent = node.url;
  } else {
    const counts = countFolderItems(node);
    meta.textContent = `${counts.immediate} immediate · ${counts.total} total`;
  }
  details.append(meta);

  item.append(icon, details);

  if (node.url) {
    item.href = node.url;
    item.target = "_blank";
    item.rel = "noreferrer";
    if (!node.unmodifiable) {
      item.draggable = true;
      item.addEventListener("dragstart", (event) => {
        if (!item.classList.contains("selected")) {
          applySelection(getItems().indexOf(item));
        }

        const bookmarkIds = getItems()
          .filter(
            (candidate) =>
              candidate.classList.contains("bookmark") &&
              candidate.classList.contains("selected") &&
              candidate.draggable,
          )
          .map((candidate) => candidate.dataset.id);
        event.dataTransfer.clearData();
        event.dataTransfer.effectAllowed = "copyMove";
        event.dataTransfer.setData(BOOKMARK_DRAG_TYPE, JSON.stringify(bookmarkIds));
        for (const candidate of getItems()) {
          if (bookmarkIds.includes(candidate.dataset.id)) {
            candidate.classList.add("dragging");
          }
        }
      });
      item.addEventListener("dragend", clearDragState);
    }
  } else {
    item.type = "button";
    configureDropTarget(item, node);
  }
  item.addEventListener("contextmenu", (event) => showContextMenu(event, node, item));

  item.addEventListener("click", (event) => {
    event.preventDefault();
    applySelection(getItems().indexOf(item), {
      toggle: (event.metaKey || event.ctrlKey) && !event.shiftKey,
      extend: event.shiftKey,
      additive: event.shiftKey && (event.metaKey || event.ctrlKey),
    });
  });
  item.addEventListener("dblclick", (event) => {
    event.preventDefault();
    openItem(node);
  });

  return item;
}

async function renameNode(node, name) {
  if (node.unmodifiable) {
    throw new Error("This bookmark cannot be renamed");
  }
  let renamedId = node.id;
  if (node.manual) {
    manualFolders = manualFolders.map((folder) =>
      folder.id === node.id ? { ...folder, title: name } : folder,
    );
    await chrome.storage.local.set({ manualFolders });
  } else if (node.virtual) {
    const newVirtualId = `virtual:${node.physicalParentId}:${[
      ...node.path.slice(0, -1),
      name,
    ].map(encodeURIComponent).join("/")}`;
    renamedId = newVirtualId;
    const iconMoves = [];
    for (const [id, icon] of Object.entries(customIcons)) {
      if (id === node.id || id.startsWith(`${node.id}/`)) {
        const newId = `${newVirtualId}${id.slice(node.id.length)}`;
        customIcons[newId] = icon;
        delete customIcons[id];
        iconMoves.push([id, newId]);
      }
    }
    globalRules = globalRules.map((rule) => {
      const folderId = rule.scope.type === "folder" ? rule.scope.folderId : undefined;
      return folderId === node.id || folderId?.startsWith(`${node.id}/`)
        ? {
            ...rule,
            scope: {
              ...rule.scope,
              folderId: `${newVirtualId}${folderId.slice(node.id.length)}`,
            },
          }
        : rule;
    });
    const sourceTargets = node.renameTargets.filter((target) => !target.synthetic && target.range);
    const updates = new Map();
    for (const target of sourceTargets) {
      const source = findNode(root, target.bookmarkId)?.title ?? target.sourceTitle;
      updates.set(target.bookmarkId, replaceSourceRange(source, target.range, name));
    }
    for (const [bookmarkId, title] of updates) {
      await chrome.bookmarks.update(bookmarkId, { title });
    }

    const syntheticRuleIds = new Set(
      node.renameTargets.filter((target) => target.synthetic).map((target) => target.ruleId),
    );
    if (syntheticRuleIds.size > 0) {
      globalRules = globalRules.map((rule) =>
        syntheticRuleIds.has(rule.id)
          ? { ...rule, config: { ...rule.config, folder: name } }
          : rule,
      );
    }
    await Promise.all([
      chrome.storage.local.set({ bookmarkRules: globalRules }),
      moveCustomIconRecords(iconMoves, chrome),
    ]);
  } else if (node.derivedTitle && node.titleRange) {
    const source = findNode(root, node.id)?.title ?? node.sourceTitle;
    await chrome.bookmarks.update(node.id, {
      title: replaceSourceRange(source, node.titleRange, name),
    });
  } else {
    await chrome.bookmarks.update(node.id, { title: name });
  }
  await refreshBookmarks(selectedFolderId, { preserveView: true });
  return renamedId;
}

async function renameRawNode(node, name) {
  const rawNode = findNode(root, nativeBookmarkId(node));
  if (!rawNode || rawNode.unmodifiable) {
    throw new Error("This item has no editable native name");
  }
  await chrome.bookmarks.update(rawNode.id, { title: name });
  await refreshBookmarks(selectedFolderId, { preserveView: true });
  return rawNode.id;
}

function beginInlineRename(node, item, { raw = false } = {}) {
  const title = item.querySelector(".item-title");
  if (!title || title.querySelector("input")) {
    return;
  }
  const initialTitle = raw
    ? findNode(root, nativeBookmarkId(node))?.title
    : node.title;
  if (raw && initialTitle === undefined) {
    return;
  }
  const input = document.createElement("input");
  input.className = "inline-rename";
  input.value = initialTitle || "";
  title.replaceChildren(input);
  input.focus();
  input.select();
  const originalIndex = getItems().indexOf(item);

  let finished = false;
  const finish = async (save) => {
    if (finished) {
      return;
    }
    finished = true;
    const name = input.value.trim();
    if (!save || !name || name === initialTitle) {
      title.textContent = node.title || "Untitled bookmark";
      item.focus();
      return;
    }
    input.disabled = true;
    try {
      const renamedId = raw
        ? await renameRawNode(node, name)
        : await renameNode(node, name);
      const items = getItems();
      const renamedIndex = items.findIndex((candidate) => candidate.dataset.id === renamedId);
      const focusIndex = renamedIndex >= 0
        ? renamedIndex
        : Math.min(originalIndex, items.length - 1);
      if (focusIndex >= 0) {
        applySelection(focusIndex);
      } else {
        bookmarkList.focus();
      }
      setStatus("Name updated", 3_000);
    } catch (error) {
      console.error(error);
      title.textContent = node.title || "Untitled bookmark";
      setStatus(error instanceof Error ? error.message : "Could not rename item", 5_000);
      item.focus();
    }
  };
  input.addEventListener("keydown", (event) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    }
  });
  input.addEventListener("blur", () => finish(true));
}

function openItem(node) {
  if (node.url) {
    chrome.tabs.create({ url: node.url }).catch(console.error);
  } else {
    clearTypeaheadBuffer();
    resetSearch();
    selectFolder(node.id);
    bookmarkList.focus();
  }
}

function focusTreeFolder(id) {
  showBookmarksPage();
  clearTypeaheadBuffer();
  resetSearch();
  if (!selectFolder(id)) {
    return false;
  }
  folderTree
    .querySelector(`.folder-button[data-id="${CSS.escape(id)}"]`)
    ?.focus({ preventScroll: true });
  return true;
}

function goToParentFolder({ focusTree = false } = {}) {
  clearTypeaheadBuffer();
  const childFolderId = selectedFolderId;
  const parent = findParent(viewRoot, childFolderId);
  if (!parent) {
    return false;
  }
  resetSearch();
  if (!selectFolder(parent.id)) {
    return false;
  }
  if (focusTree) {
    folderTree
      .querySelector(`.folder-button[data-id="${CSS.escape(parent.id)}"]`)
      ?.focus({ preventScroll: true });
    return true;
  }

  const childIndex = getItems().findIndex((item) => item.dataset.id === childFolderId);
  if (childIndex >= 0) {
    applySelection(childIndex);
  } else {
    bookmarkList.focus();
  }
  return true;
}

function setFolderCollapsed(id, collapsed, { focus = false } = {}) {
  if (collapsed) {
    collapsedFolderIds.add(id);
  } else {
    collapsedFolderIds.delete(id);
  }
  chrome.storage.local.set({ collapsedFolderIds: [...collapsedFolderIds] }).catch(console.error);
  renderFolderTree();
  if (focus) {
    folderTree
      .querySelector(`.folder-button[data-id="${CSS.escape(id)}"]`)
      ?.focus({ preventScroll: true });
  }
}

function renderGlobalRuleTree() {
  rulesNavigation.classList.toggle(
    "selected",
    showingRulesPage && !showingBookmarkingRulesPage && !showingPageRulesPage && !showingSettingsPage && !rulesPageFolderId,
  );
  bookmarkingRulesNavigation.classList.toggle(
    "selected",
    showingRulesPage && showingBookmarkingRulesPage && !showingPageRulesPage && !showingSettingsPage,
  );
  pageRulesNavigation.classList.toggle(
    "selected",
    showingRulesPage && showingPageRulesPage && !showingSettingsPage,
  );
  settingsNavigation.classList.toggle("selected", showingRulesPage && showingSettingsPage);
}

function renderFolderTree() {
  const rows = listVisibleFolders(viewRoot, collapsedFolderIds).map(({ node, depth }) => {
    const row = document.createElement("div");
    row.className = "tree-row";
    row.style.setProperty("--depth", depth);

    const childFolders = (node.children ?? []).filter(isFolder);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "tree-toggle";
    toggle.tabIndex = -1;
    toggle.disabled = childFolders.length === 0;
    toggle.textContent = collapsedFolderIds.has(node.id) ? "▶" : "▼";
    toggle.setAttribute("aria-label", `${collapsedFolderIds.has(node.id) ? "Expand" : "Collapse"} ${folderName(node)}`);
    toggle.addEventListener("click", () => {
      setFolderCollapsed(node.id, !collapsedFolderIds.has(node.id));
    });

    const button = document.createElement("button");
    button.type = "button";
    button.className = "folder-button";
    button.dataset.id = node.id;
    if (childFolders.length > 0) {
      button.setAttribute("aria-expanded", String(!collapsedFolderIds.has(node.id)));
    }
    const icon = document.createElement("span");
    icon.className = "tree-folder-icon";
    icon.setAttribute("aria-hidden", "true");
    renderFolderIcon(icon, customIcons[node.id], node.virtual ? "🗂️" : "📁");
    const name = document.createElement("span");
    name.className = "tree-folder-name";
    name.textContent = folderName(node);
    button.append(icon, name);
    renderFolderTypeBadge(icon, button, node);
    button.addEventListener("click", () => {
      showBookmarksPage();
      resetSearch();
      selectFolder(node.id);
    });
    button.addEventListener("contextmenu", (event) => {
      showBookmarksPage();
      resetSearch();
      selectFolder(node.id);
      showContextMenu(event, node, button, { selectListItem: false });
    });
    configureDropTarget(button, node);
    row.append(toggle, button);
    return row;
  });

  folderTree.replaceChildren(...rows);
  const selected = folderTree.querySelector(`.folder-button[data-id="${CSS.escape(selectedFolderId ?? "")}"]`);
  selected?.classList.add("selected");
  selected?.setAttribute("aria-current", "page");
  renderGlobalRuleTree();
}

folderTree.addEventListener("keydown", (event) => {
  const button = event.target.closest?.(".folder-button[data-id]");
  if (!button) {
    return;
  }
  if (event.key === "Backspace") {
    event.preventDefault();
    if (selectedFolderId !== button.dataset.id) {
      selectFolder(button.dataset.id);
    }
    goToParentFolder({ focusTree: true });
    return;
  }
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    return;
  }
  const action = treeNavigationAction(
    viewRoot,
    listVisibleFolders(viewRoot, collapsedFolderIds),
    button.dataset.id,
    event.key,
    collapsedFolderIds,
  );
  if (!action) {
    return;
  }
  event.preventDefault();
  if (action.collapsed !== undefined) {
    setFolderCollapsed(action.focusId, action.collapsed, { focus: true });
  } else {
    focusTreeFolder(action.focusId);
  }
});

function showError(message) {
  folderTitle.textContent = "Bookmarks unavailable";
  itemCount.textContent = "";
  bookmarkList.textContent = message;
}

async function refreshBookmarks(folderId, { preserveView = false } = {}) {
  const version = ++refreshVersion;
  const view = preserveView ? captureViewState() : undefined;
  const tree = await chrome.bookmarks.getTree();
  if (version !== refreshVersion) {
    return;
  }

  root = tree[0];
  viewRoot = currentViewRoot();
  renderFolderTree();
  selectFolder(folderId) || selectFolder(viewRoot.id);
  if (view) {
    restoreViewState(view);
  }
}

async function loadBookmarks() {
  try {
    const {
      selectedFolderId: savedFolderId,
      bookmarkSort,
      bookmarkRules,
      organizationRuleGroups: savedOrganizationRuleGroups,
      bookmarkingRules: savedBookmarkingRules,
      bookmarkingRuleGroups: savedBookmarkingRuleGroups,
      pageRules: savedPageRules,
      pageRuleGroups: savedPageRuleGroups,
      manualFolders: savedManualFolders,
      virtualFolderStyle: savedVirtualFolderStyle,
      bookmarkViewMode,
      bookmarkLayoutMode,
      bookmarkIconMode: savedBookmarkIconMode,
      markdeckPage,
      markdeckRulesFolderId,
      collapsedFolderIds: savedCollapsedFolderIds,
      collapsedRuleIds: savedCollapsedRuleIds,
      collapsedBookmarkingRuleGroupIds: savedCollapsedBookmarkingRuleGroupIds,
      refreshBatchSize: savedRefreshBatchSize,
      customImageRefreshBatchSize: legacyImageRefreshBatchSize,
    } = await chrome.storage.local.get([
      "selectedFolderId",
      "bookmarkSort",
      "bookmarkRules",
      "organizationRuleGroups",
      "bookmarkingRules",
      "bookmarkingRuleGroups",
      "pageRules",
      "pageRuleGroups",
      "manualFolders",
      "virtualFolderStyle",
      "bookmarkViewMode",
      "bookmarkLayoutMode",
      "bookmarkIconMode",
      "markdeckPage",
      "markdeckRulesFolderId",
      "collapsedFolderIds",
      "collapsedRuleIds",
      "collapsedBookmarkingRuleGroupIds",
      "customImageRefreshBatchSize",
      "refreshBatchSize",
    ]);
    sortSettings = normalizeSortSettings(bookmarkSort);
    globalRules = ensureDefaultRules(bookmarkRules);
    organizationRuleGroups = normalizeBookmarkingRuleGroups(savedOrganizationRuleGroups);
    bookmarkingRuleGroups = normalizeBookmarkingRuleGroups(savedBookmarkingRuleGroups);
    const bookmarkingGroupIds = new Set(bookmarkingRuleGroups.map((group) => group.id));
    bookmarkingRules = orderBookmarkingRulesByGroup(
      normalizeBookmarkingRules(savedBookmarkingRules).map((rule) => {
        if (!rule.groupId || bookmarkingGroupIds.has(rule.groupId)) {
          return rule;
        }
        const { groupId, ...ungroupedRule } = rule;
        return ungroupedRule;
      }),
      bookmarkingRuleGroups,
    );
    pageRules = normalizePageRules(savedPageRules);
    refreshBatchSize = Math.min(
      10,
      Math.max(
        1,
        Math.floor(Number(savedRefreshBatchSize ?? legacyImageRefreshBatchSize)) || 1,
      ),
    );
    pageRuleGroups = normalizeBookmarkingRuleGroups(savedPageRuleGroups);
    const allRuleGroupIds = new Set([
      ...organizationRuleGroups,
      ...bookmarkingRuleGroups,
      ...pageRuleGroups,
    ].map((group) => group.id));
    const normalizeGroupAssignments = (rules, groups) => {
      const ids = new Set(groups.map((group) => group.id));
      return orderBookmarkingRulesByGroup(rules.map((rule) => {
        if (!rule.groupId || ids.has(rule.groupId)) {
          return rule;
        }
        const { groupId, ...ungrouped } = rule;
        return ungrouped;
      }), groups);
    };
    replaceGlobalRules(normalizeGroupAssignments(globalRuleList(), organizationRuleGroups));
    bookmarkingRules = normalizeGroupAssignments(bookmarkingRules, bookmarkingRuleGroups);
    pageRules = normalizeGroupAssignments(pageRules, pageRuleGroups);
    manualFolders = normalizeManualFolders(savedManualFolders);
    virtualFolderStyle = normalizeVirtualFolderStyle(savedVirtualFolderStyle);
    viewMode = bookmarkViewMode === "plain" ? "plain" : "rules";
    layoutMode = bookmarkLayoutMode === "gallery"
      ? "gallery"
      : bookmarkLayoutMode === "cards" || bookmarkLayoutMode === "tiles"
        ? "tiles"
        : "list";
    bookmarkIconMode = savedBookmarkIconMode === "favicon" ? "favicon" : "custom";
    collapsedFolderIds = new Set(
      Array.isArray(savedCollapsedFolderIds) ? savedCollapsedFolderIds : [],
    );
    for (const id of Array.isArray(savedCollapsedRuleIds) ? savedCollapsedRuleIds : []) {
      if (typeof id === "string") {
        collapsedRuleIds.add(id);
      }
    }
    for (
      const id of Array.isArray(savedCollapsedBookmarkingRuleGroupIds)
        ? savedCollapsedBookmarkingRuleGroupIds
        : []
    ) {
      if (allRuleGroupIds.has(id)) {
        collapsedBookmarkingRuleGroupIds.add(id);
      }
    }
    customIcons = await loadCustomIconRecords(chrome);
    syncSortControls();
    syncViewMode();
    syncLayoutMode();
    syncBookmarkIconMode();
    if (JSON.stringify(bookmarkRules) !== JSON.stringify(globalRules)) {
      chrome.storage.local.set({ bookmarkRules: globalRules }).catch(console.error);
    }
    if (
      JSON.stringify(savedOrganizationRuleGroups ?? []) !==
      JSON.stringify(organizationRuleGroups)
    ) {
      chrome.storage.local.set({ organizationRuleGroups }).catch(console.error);
    }
    if (JSON.stringify(savedBookmarkingRules ?? []) !== JSON.stringify(bookmarkingRules)) {
      chrome.storage.local.set({ bookmarkingRules }).catch(console.error);
    }
    if (
      JSON.stringify(savedBookmarkingRuleGroups ?? []) !==
      JSON.stringify(bookmarkingRuleGroups)
    ) {
      chrome.storage.local.set({ bookmarkingRuleGroups }).catch(console.error);
    }
    if (JSON.stringify(savedPageRules) !== JSON.stringify(pageRules)) {
      chrome.storage.local.set({ pageRules }).catch(console.error);
    }
    if (JSON.stringify(savedPageRuleGroups ?? []) !== JSON.stringify(pageRuleGroups)) {
      chrome.storage.local.set({ pageRuleGroups }).catch(console.error);
    }
    if (JSON.stringify(savedManualFolders ?? []) !== JSON.stringify(manualFolders)) {
      chrome.storage.local.set({ manualFolders }).catch(console.error);
    }
    if (JSON.stringify(savedVirtualFolderStyle) !== JSON.stringify(virtualFolderStyle)) {
      chrome.storage.local.set({ virtualFolderStyle }).catch(console.error);
    }
    await refreshBookmarks(savedFolderId);
    if (markdeckPage === "folderRules" && findNode(viewRoot, markdeckRulesFolderId)) {
      showRulesPage({ folderId: markdeckRulesFolderId, persist: false });
    } else if (markdeckPage === "rules") {
      showRulesPage({ persist: false });
    } else if (markdeckPage === "bookmarkingRules") {
      showBookmarkingRulesPage({ persist: false });
    } else if (markdeckPage === "pageRules") {
      showPageRulesPage({ persist: false });
    } else if (markdeckPage === "settings") {
      showSettingsPage({ persist: false });
    } else {
      showBookmarksPage({ persist: false });
    }
  } catch (error) {
    showError(error instanceof Error ? error.message : String(error));
  }
}

chrome.tabs
  .getCurrent()
  .then((tab) => {
    if (Number.isInteger(tab?.id)) {
      return chrome.storage.session.set({ markdeckTabId: tab.id });
    }
  })
  .catch(console.error);

contextEditButton.addEventListener("click", () => {
  const target = contextTarget;
  const [node] = contextSelectionNodes();
  hideContextMenu();
  if (!target || !node) {
    return;
  }
  if (target.item.classList.contains("bookmark-item")) {
    beginInlineRename(node, target.item);
    return;
  }
  const name = window.prompt("Edit name", node.title || "");
  if (name?.trim() && name.trim() !== node.title) {
    renameNode(node, name.trim()).catch((error) => {
      console.error(error);
      setStatus(error instanceof Error ? error.message : "Could not rename item", 5_000);
    });
  }
});

contextEditRawButton.addEventListener("click", () => {
  const target = contextTarget;
  const [node] = contextSelectionNodes();
  hideContextMenu();
  if (!target || !node) {
    return;
  }
  if (target.item.classList.contains("bookmark-item")) {
    beginInlineRename(node, target.item, { raw: true });
    return;
  }
  const rawNode = findNode(root, nativeBookmarkId(node));
  const name = rawNode && window.prompt("Edit raw name", rawNode.title || "");
  if (name?.trim() && name.trim() !== rawNode.title) {
    renameRawNode(node, name.trim()).catch((error) => {
      console.error(error);
      setStatus(error instanceof Error ? error.message : "Could not rename item", 5_000);
    });
  }
});

contextNewVirtualFolderButton.addEventListener("click", () => {
  const [parent] = contextSelectionNodes();
  hideContextMenu();
  if (viewMode === "plain" || !isFolder(parent) || parent.unmodifiable) {
    return;
  }
  const name = window.prompt("Virtual folder name", "New folder")?.trim();
  if (!name) {
    return;
  }
  const folder = createManualFolder(parent.id, name);
  manualFolders.push(folder);
  chrome.storage.local.set({ manualFolders }).then(
    () => refreshBookmarks(folder.id),
    (error) => {
      console.error(error);
      manualFolders = manualFolders.filter((candidate) => candidate.id !== folder.id);
      setStatus("Could not create the virtual folder", 5_000);
    },
  );
});

contextAddToNewVirtualFolderButton.addEventListener("click", () => {
  const nodes = contextSelectionNodes();
  const parent = selectionVirtualFolderParent(nodes);
  hideContextMenu();
  if (!parent) {
    return;
  }
  const suggestion = commonBookmarkTitlePrefix(nodes.map((node) => node.title));
  const name = window.prompt("Virtual folder name", suggestion || "New folder")?.trim();
  if (!name) {
    return;
  }
  const previousFolders = manualFolders;
  const folder = createManualFolder(parent.id, name);
  manualFolders = assignBookmarksToManualFolder(
    [...manualFolders, folder],
    folder.id,
    nodes.map((node) => node.sourceId ?? node.id),
  );
  chrome.storage.local.set({ manualFolders }).then(
    () => refreshBookmarks(folder.id),
    (error) => {
      console.error(error);
      manualFolders = previousFolders;
      setStatus("Could not create the virtual folder", 5_000);
    },
  );
});

async function deleteSelectedNodes(selectedNodes) {
  const nodes = selectedNodes.map((node) =>
    node.manual ? node : (findNode(root, node.id) ?? node),
  ).filter((node) => !node.unmodifiable && (!node.virtual || node.manual));
  if (nodes.length === 0) {
    setStatus("Select an editable bookmark or folder first", 4_000);
    return;
  }
  if (nodes.length !== selectedNodes.length) {
    setStatus("The selection contains an item that cannot be deleted", 4_000);
    return;
  }
  if (!window.confirm(
    `Delete ${nodes.length} selected ${nodes.length === 1 ? "item" : "items"}?`,
  )) {
    return;
  }
  setStatus(`Deleting ${nodes.length} ${nodes.length === 1 ? "item" : "items"}…`);
  const manualNodes = nodes.filter((node) => node.manual);
  const nativeNodes = nodes.filter((node) => !node.manual);
  const result = await deleteBookmarkNodes(nativeNodes, chrome);
  const removedNativeRoots = new Set(result.removedIds);
  const removedIds = new Set();
  const collectIds = (node) => {
    removedIds.add(node.id);
    for (const child of node.children ?? []) {
      collectIds(child);
    }
  };
  for (const node of nativeNodes) {
    if (removedNativeRoots.has(node.id)) {
      collectIds(node);
    }
  }
  for (const node of manualNodes) {
    const deleted = deleteManualFolderTree(manualFolders, node.id);
    manualFolders = deleted.folders;
    deleted.removedIds.forEach((id) => removedIds.add(id));
  }
  for (const folder of [...manualFolders]) {
    if (removedIds.has(folder.parentId)) {
      const deleted = deleteManualFolderTree(manualFolders, folder.id);
      manualFolders = deleted.folders;
      deleted.removedIds.forEach((id) => removedIds.add(id));
    }
  }
  manualFolders = removeBookmarksFromManualFolders(manualFolders, removedIds);
  globalRules = globalRules.filter(
    (rule) => rule.scope.type !== "folder" || !removedIds.has(rule.scope.folderId),
  );
  for (const id of removedIds) {
    delete customIcons[id];
  }
  await Promise.all([
    chrome.storage.local.set({
      bookmarkRules: globalRules,
      manualFolders,
    }),
    removeCustomIconRecords([...removedIds], chrome),
  ]);
  await refreshBookmarks(selectedFolderId, { preserveView: true });
  const removedCount = result.removedIds.length + manualNodes.length;
  setStatus(
    result.failures.length > 0
      ? `Deleted ${removedCount} of ${nodes.length} items`
      : `Deleted ${removedCount} ${removedCount === 1 ? "item" : "items"}`,
    4_000,
  );
}

contextDeleteButton.addEventListener("click", () => {
  const nodes = contextSelectionNodes();
  hideContextMenu();
  deleteSelectedNodes(nodes).catch((error) => {
    console.error(error);
    setStatus("Could not delete the selection", 5_000);
  });
});

contextCutButton.addEventListener("click", () => {
  const nodes = contextSelectionNodes();
  hideContextMenu();
  setBookmarkClipboard("cut", nodes);
});

contextCopyButton.addEventListener("click", () => {
  const nodes = contextSelectionNodes();
  hideContextMenu();
  setBookmarkClipboard("copy", nodes);
});

contextPasteButton.addEventListener("click", () => {
  const folder = contextPasteTarget(contextSelectionNodes());
  hideContextMenu();
  pasteBookmarks(folder).catch((error) => {
    console.error(error);
    pasting = false;
    setStatus("Could not paste items", 5_000);
  });
});

refreshFaviconButton.addEventListener("click", async () => {
  const bookmarks = collectBookmarkNodes(contextSelectionNodes());
  hideContextMenu();
  const urls = [...new Set(bookmarks.map((bookmark) => bookmark.url))];
  if (urls.length === 0 || faviconRefreshRunning) {
    return;
  }

  faviconRefreshRunning = true;
  setStatus(`Updating ${urls.length} ${urls.length === 1 ? "favicon" : "favicons"} uncached…`);
  try {
    const results = await mapWithConcurrency(
      urls,
      refreshBatchSize,
      (url) => refreshFaviconSource(url, chrome, waitForTab),
      (completed, total) => setStatus(`Updating favicons uncached… ${completed}/${total}`),
    );
    const refreshKey = Date.now();
    for (const bookmark of bookmarks) {
      const item = bookmarkList.querySelector(`.bookmark-item[data-id="${CSS.escape(bookmark.id)}"]`);
      const icon = item?.querySelector(".item-icon");
      if (icon && !customIcons[bookmark.id]) {
        renderFavicon(icon, bookmark.url, refreshKey);
      }
    }
    const failures = results.filter((result) => result.status === "rejected");
    for (const failure of failures) {
      console.error(failure.reason);
    }
    setStatus(
      failures.length > 0
        ? `Updated ${urls.length - failures.length} of ${urls.length} favicons`
        : `Updated ${urls.length} ${urls.length === 1 ? "favicon" : "favicons"}`,
      4_000,
    );
  } finally {
    faviconRefreshRunning = false;
  }
});

updateCustomImageButton.addEventListener("click", async () => {
  const bookmarks = contextSelectionNodes()
    .map((node) => findNode(root, nativeBookmarkId(node)) ?? node)
    .filter((node) => node.url);
  hideContextMenu();
  if (bookmarks.length === 0 || customImageRefreshRunning) {
    return;
  }

  customImageRefreshRunning = true;
  setStatus(`Updating custom images for ${bookmarks.length} ${bookmarks.length === 1 ? "bookmark" : "bookmarks"}…`);
  try {
    const results = await mapWithConcurrency(
      bookmarks,
      refreshBatchSize,
      (bookmark) => fetchBookmarkCustomImage(
        bookmark,
        bookmarkingRules,
        chrome,
        fetch,
        waitForTab,
      ),
      (completed, total) => setStatus(`Updating custom images… ${completed}/${total}`),
    );
    const updates = {};
    for (const result of results) {
      if (result.status === "fulfilled") {
        customIcons[result.value.bookmark.id] = result.value.icon;
        updates[customIconStorageKey(result.value.bookmark.id)] = result.value.icon;
      } else {
        console.error(result.reason);
      }
    }
    const updated = Object.keys(updates).length;
    if (updated > 0) {
      await chrome.storage.local.set(updates);
      await refreshBookmarks(selectedFolderId, { preserveView: true });
    }
    setStatus(
      updated === bookmarks.length
        ? `Updated ${updated} custom ${updated === 1 ? "image" : "images"}`
        : `Updated ${updated} of ${bookmarks.length} custom images`,
      5_000,
    );
  } catch (error) {
    console.error(error);
    setStatus(
      error instanceof Error ? error.message : "Could not update custom images",
      5_000,
    );
  } finally {
    customImageRefreshRunning = false;
  }
});

updateBothImagesButton.addEventListener("click", async () => {
  const bookmarks = contextSelectionNodes()
    .map((node) => findNode(root, nativeBookmarkId(node)) ?? node)
    .filter((node) => node.url);
  hideContextMenu();
  if (
    bookmarks.length === 0 ||
    customImageRefreshRunning ||
    faviconRefreshRunning ||
    combinedImageRefreshRunning
  ) {
    return;
  }

  const bookmarksByUrl = new Map();
  for (const bookmark of bookmarks) {
    const matches = bookmarksByUrl.get(bookmark.url) ?? [];
    matches.push(bookmark);
    bookmarksByUrl.set(bookmark.url, matches);
  }
  const pages = [...bookmarksByUrl.values()].map(([bookmark]) => bookmark);
  customImageRefreshRunning = true;
  faviconRefreshRunning = true;
  combinedImageRefreshRunning = true;
  setStatus(`Updating favicon and custom image… 0/${pages.length}`);
  try {
    const results = await mapWithConcurrency(
      pages,
      refreshBatchSize,
      (bookmark) => refreshBookmarkImages(
        bookmark,
        bookmarkingRules,
        chrome,
        fetch,
        waitForTab,
      ),
      (completed, total) => setStatus(
        `Updating favicon and custom image… ${completed}/${total}`,
      ),
    );
    const updates = {};
    let faviconCount = 0;
    let customImageCount = 0;
    for (const result of results) {
      if (result.status === "rejected") {
        console.error(result.reason);
        continue;
      }
      const targets = bookmarksByUrl.get(result.value.bookmark.url) ?? [];
      faviconCount += targets.length;
      if (result.value.icon) {
        for (const bookmark of targets) {
          customIcons[bookmark.id] = result.value.icon;
          updates[customIconStorageKey(bookmark.id)] = result.value.icon;
          customImageCount += 1;
        }
      } else {
        console.error(result.value.imageError);
      }
    }
    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
    await refreshBookmarks(selectedFolderId, { preserveView: true });
    const refreshKey = Date.now();
    for (const bookmark of bookmarks) {
      if (bookmarkIconMode === "custom" && customIcons[bookmark.id]) {
        continue;
      }
      const item = bookmarkList.querySelector(
        `.bookmark-item[data-id="${CSS.escape(bookmark.id)}"]`,
      );
      const icon = item?.querySelector(".item-icon");
      if (icon) {
        renderFavicon(icon, bookmark.url, refreshKey);
      }
    }
    setStatus(
      `Updated ${faviconCount} favicons and ${customImageCount} custom images`,
      5_000,
    );
  } catch (error) {
    console.error(error);
    setStatus(
      error instanceof Error ? error.message : "Could not update bookmark images",
      5_000,
    );
  } finally {
    customImageRefreshRunning = false;
    faviconRefreshRunning = false;
    combinedImageRefreshRunning = false;
  }
});

pickCustomIconButton.addEventListener("click", () => {
  pendingIconTarget = contextTarget;
  hideContextMenu();
  if (!pendingIconTarget) {
    return;
  }
  iconItemName.textContent = pendingIconTarget.node.title || "Untitled bookmark";
  const currentIcon = normalizeCustomIcon(customIcons[pendingIconTarget.node.id]);
  contextIconValue.value = currentIcon?.src ?? "";
  iconCropZoom.value = String(currentIcon?.zoom ?? 1);
  iconCropX = currentIcon?.x ?? 50;
  iconCropY = currentIcon?.y ?? 50;
  contextIconFile.value = "";
  iconPasteTarget.textContent = "Paste an image here with ⌘V or Ctrl+V";
  renderIconDraft();
  iconDialog.showModal();
});
for (const [button, mode] of contextOpenButtons) {
  button.addEventListener("click", () => {
    const urls = collectBookmarkUrls(contextSelectionNodes());
    hideContextMenu();
    setStatus(`Opening ${urls.length} ${urls.length === 1 ? "bookmark" : "bookmarks"}…`);
    openBookmarkUrls(urls, mode, chrome).then(
      () => setStatus(`Opened ${urls.length} ${urls.length === 1 ? "bookmark" : "bookmarks"}`, 3_000),
      (error) => {
        console.error(error);
        setStatus(error instanceof Error ? error.message : "Could not open bookmarks", 5_000);
      },
    );
  });
}
function iconDraft() {
  return normalizeCustomIcon({
    src: contextIconValue.value,
    zoom: iconCropZoom.value,
    x: iconCropX,
    y: iconCropY,
  });
}

function renderIconDraft() {
  renderFolderIcon(
    contextIconPreview,
    iconDraft(),
    pendingIconTarget?.node.url ? "↗" : "📁",
  );
}

function loadIconFile(file, source = "selected") {
  if (!file || !pendingIconTarget) {
    return;
  }
  if (!file.type.startsWith("image/")) {
    iconPasteTarget.textContent = "The pasted content is not an image.";
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    iconPasteTarget.textContent = "Choose an image smaller than 2 MB.";
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    contextIconValue.value = String(reader.result);
    iconCropZoom.value = "1";
    iconCropX = 50;
    iconCropY = 50;
    renderIconDraft();
    iconPasteTarget.textContent = `Image ${source} — save to apply it.`;
  });
  reader.readAsDataURL(file);
}
contextIconFile.addEventListener("change", () => {
  loadIconFile(contextIconFile.files[0]);
});
iconDialog.addEventListener("paste", (event) => {
  const image = [...event.clipboardData.items]
    .find((item) => item.type.startsWith("image/"))
    ?.getAsFile();
  if (!image) {
    return;
  }
  event.preventDefault();
  loadIconFile(image, "pasted");
});
contextIconValue.addEventListener("input", () => {
  renderIconDraft();
});
iconCropZoom.addEventListener("input", renderIconDraft);
let cropDrag;
contextIconPreview.addEventListener("pointerdown", (event) => {
  if (!contextIconPreview.querySelector("img.custom-image")) {
    return;
  }
  event.preventDefault();
  const bounds = contextIconPreview.getBoundingClientRect();
  cropDrag = {
    pointerId: event.pointerId,
    clientX: event.clientX,
    clientY: event.clientY,
    x: iconCropX,
    y: iconCropY,
    width: bounds.width,
    height: bounds.height,
  };
  contextIconPreview.setPointerCapture(event.pointerId);
  contextIconPreview.classList.add("dragging");
});
contextIconPreview.addEventListener("pointermove", (event) => {
  if (cropDrag?.pointerId !== event.pointerId) {
    return;
  }
  const zoom = Number(iconCropZoom.value);
  iconCropX = Math.max(
    0,
    Math.min(100, cropDrag.x - ((event.clientX - cropDrag.clientX) / cropDrag.width) * 100 / zoom),
  );
  iconCropY = Math.max(
    0,
    Math.min(100, cropDrag.y - ((event.clientY - cropDrag.clientY) / cropDrag.height) * 100 / zoom),
  );
  renderIconDraft();
});
function finishCropDrag(event) {
  if (cropDrag?.pointerId !== event.pointerId) {
    return;
  }
  cropDrag = undefined;
  contextIconPreview.classList.remove("dragging");
}
contextIconPreview.addEventListener("pointerup", finishCropDrag);
contextIconPreview.addEventListener("pointercancel", finishCropDrag);
iconDialog.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    pendingIconTarget = undefined;
    iconDialog.close();
  } else if (
    event.key === "Enter" &&
    !event.isComposing &&
    !event.target.closest("button")
  ) {
    event.preventDefault();
    event.stopPropagation();
    iconForm.requestSubmit(iconSaveButton);
  }
});
iconDialog.addEventListener("cancel", () => {
  pendingIconTarget = undefined;
});
iconForm.addEventListener("submit", async (event) => {
  if (event.submitter?.value === "cancel") {
    pendingIconTarget = undefined;
    return;
  }
  event.preventDefault();
  const target = pendingIconTarget;
  if (!target) {
    iconDialog.close();
    return;
  }
  const value = iconDraft();
  try {
    if (value) {
      await setCustomIconRecord(target.node.id, value, chrome);
      customIcons[target.node.id] = value;
    } else {
      await removeCustomIconRecords([target.node.id], chrome);
      delete customIcons[target.node.id];
    }
    setStatus("Custom icon saved", 3_000);
  } catch (error) {
    console.error(error);
    setStatus("Could not save the custom icon", 5_000);
  }
  pendingIconTarget = undefined;
  iconDialog.close();
  renderFolderTree();
  selectFolder(selectedFolderId);
});

document.addEventListener(
  "keydown",
  (event) => {
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === "k" && !event.repeat) {
      event.preventDefault();
      event.stopPropagation();
      commandPending = true;
      clearTypeaheadBuffer();
      renderCommandStatus();
      return;
    }

    if (!commandPending) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      commandPending = false;
      renderCommandStatus();
      return;
    }

    if (event.key.length !== 1 || event.isComposing) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    commandPending = false;
    renderCommandStatus();
    if (key === "f") {
      startSearch("current");
    } else if (key === "a") {
      startSearch("all");
    } else {
      setStatus(`Unknown command: ${event.key}`, 3_000);
    }
  },
  true,
);

document.addEventListener("pointerdown", (event) => {
  if (!contextMenu.contains(event.target)) {
    hideContextMenu();
  }
  if (ruleContextMenu && !ruleContextMenu.contains(event.target)) {
    ruleContextMenu.remove();
    ruleContextMenu = undefined;
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!helpPanel.hidden) {
      event.preventDefault();
      closeHelp({ restoreFocus: true });
      return;
    }
    hideContextMenu();
    ruleContextMenu?.remove();
    ruleContextMenu = undefined;
    return;
  }

  if ((!event.metaKey && !event.ctrlKey) || event.repeat) {
    return;
  }

  if (event.target.closest?.("input, textarea, [contenteditable='true']")) {
    return;
  }

  const key = event.key.toLowerCase();
  if (key === "c" || key === "x") {
    if (setBookmarkClipboard(key === "x" ? "cut" : "copy")) {
      event.preventDefault();
    }
    return;
  }

  if (key === "v" && bookmarkClipboard) {
    event.preventDefault();
    pasteBookmarks().catch((error) => {
      console.error(error);
      setStatus("Could not paste bookmarks", 5_000);
      pasting = false;
    });
  }
});
bookmarkSearch.addEventListener("input", () => {
  searchState.query = bookmarkSearch.value;
  selectFolder(selectedFolderId);
});
bookmarkSearch.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeSearch();
  }
});
closeSearchButton.addEventListener("click", closeSearch);
bookmarkList.addEventListener("scroll", hideContextMenu);
bookmarkList.addEventListener("keydown", (event) => {
  const items = getItems();

  if (event.key === "Escape" && typeaheadBuffer) {
    event.preventDefault();
    event.stopPropagation();
    clearTypeaheadBuffer();
    return;
  }

  const isPrintable =
    event.key.length === 1 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.isComposing &&
    (event.key !== " " || typeaheadBuffer);
  if (isPrintable) {
    event.preventDefault();
    extendTypeaheadBuffer(event.key);
    return;
  }

  if (
    event.key === "Backspace" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey
  ) {
    event.preventDefault();
    clearTypeaheadBuffer();
    goToParentFolder();
    return;
  }

  if (
    event.key === "Delete" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey
  ) {
    event.preventDefault();
    deleteSelectedNodes(selectedListNodes()).catch((error) => {
      console.error(error);
      setStatus("Could not delete the selection", 5_000);
    });
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    goToParentFolder();
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    const node = findNode(viewRoot, items[activeIndex]?.dataset.id);
    if (node && isFolder(node)) {
      openItem(node);
    }
    return;
  }

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    const direction = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex = moveSelectionIndex(activeIndex, direction, items.length);
    if (nextIndex >= 0) {
      applySelection(nextIndex, { extend: event.shiftKey });
    }
    return;
  }

  if (event.key === "Enter" && activeIndex >= 0) {
    event.preventDefault();
    const item = items[activeIndex];
    const node = findNode(viewRoot, item?.dataset.id);
    if (node) {
      beginInlineRename(node, item);
    }
    return;
  }

  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
    event.preventDefault();
    selectAllItems();
  }
});
window.addEventListener("blur", () => {
  hideContextMenu();
  ruleContextMenu?.remove();
  ruleContextMenu = undefined;
});
sortBy.addEventListener("change", saveSortControls);
sortDirection.addEventListener("change", saveSortControls);
sortBookmarksButton.addEventListener("click", () => {
  sortCurrentFolder().catch((error) => {
    console.error(error);
    applyingSort = false;
    syncSortControls();
    setStatus("Could not reorder items", 5_000);
  });
});
for (const button of viewModeButtons) {
  button.addEventListener("click", () => setViewMode(button.dataset.viewMode));
}
layoutModeSelect.addEventListener("change", () => setLayoutMode(layoutModeSelect.value));
for (const button of iconModeButtons) {
  button.addEventListener("click", () => setBookmarkIconMode(button.dataset.iconMode));
}
helpToggle.addEventListener("click", () => toggleHelp("interface", helpToggle));
keyboardHelpToggle.addEventListener("click", () => toggleHelp("keyboard", keyboardHelpToggle));
helpClose.addEventListener("click", () => closeHelp({ restoreFocus: true }));
rulesNavigation.addEventListener("click", () => showRulesPage());
bookmarkingRulesNavigation.addEventListener("click", () => showBookmarkingRulesPage());
pageRulesNavigation.addEventListener("click", () => showPageRulesPage());
settingsNavigation.addEventListener("click", () => showSettingsPage());
folderRulesButton.addEventListener("click", () => {
  const selected = findNode(viewRoot, selectedFolderId);
  const folderId = selected?.id ?? root?.id;
  if (folderId) {
    showRulesPage({ folderId });
  }
});
addRuleButton.addEventListener("click", () => {
  if (showingPageRulesPage) {
    pageRules.push(createPageRule());
    pageRules = orderBookmarkingRulesByGroup(pageRules, pageRuleGroups);
    syncPageRules({ renderPage: true });
    return;
  }
  if (showingBookmarkingRulesPage) {
    bookmarkingRules.push(createBookmarkingRule());
    bookmarkingRules = orderBookmarkingRulesByGroup(
      bookmarkingRules,
      bookmarkingRuleGroups,
    );
    syncBookmarkingRules({ renderPage: true });
    return;
  }
  const rules = globalRuleList();
  rules.push({
    id: crypto.randomUUID(),
    name: "New rule",
    enabled: true,
    scope: { type: "global" },
    type: REGEX_VIRTUAL_FOLDER_TYPE,
    config: {
      matchType: "contains",
      urlPattern: "",
      pattern: "^\\s*([^:]+?)\\s*:\\s*(.+)$",
      flags: "",
      folder: "$1",
      title: "$2",
      repeat: false,
    },
  });
  replaceGlobalRules(orderBookmarkingRulesByGroup(rules, organizationRuleGroups));
  syncRulesAfterEdit({ renderPage: true });
});

addRuleGroupButton.addEventListener("click", () => {
  const category = showingPageRulesPage
    ? "page"
    : showingBookmarkingRulesPage
      ? "bookmarking"
      : "organization";
  const state = ruleCategoryState(category);
  const group = createBookmarkingRuleGroup();
  state.groups.push(group);
  saveRuleCategory(category, state.rules, state.groups);
  const input = rulesPageList.querySelector(
    `[data-group-id="${CSS.escape(group.id)}"] .bookmarking-rule-group-name`,
  );
  input?.focus();
  input?.select();
});

loadBookmarks().then(() => {
  watchBookmarkChanges(chrome.bookmarks, () => {
    refreshBookmarks(selectedFolderId, { preserveView: true }).catch((error) => {
      console.error(error);
      setStatus("Could not refresh bookmarks", 5_000);
    });
  });
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }
  let changed = false;
  for (const [key, change] of Object.entries(changes)) {
    const id = customIconIdFromStorageKey(key);
    if (id !== undefined) {
      if (change.newValue === undefined) {
        delete customIcons[id];
      } else {
        customIcons[id] = change.newValue;
      }
      changed = true;
    }
  }
  if (changes.customIcons || changes.folderIcons) {
    loadCustomIconRecords(chrome).then((value) => {
      customIcons = value;
      if (root) {
        refreshBookmarks(selectedFolderId, { preserveView: true }).catch(console.error);
      }
    }).catch(console.error);
  } else if (changed && root && !customImageRefreshRunning) {
    refreshBookmarks(selectedFolderId, { preserveView: true }).catch(console.error);
  }
});

