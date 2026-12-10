(() => {
  const DEFAULT_EDITOR_WIDTH = 624;
  const EDITOR_WIDTH_KEY = "bookmarkEditorWidth";
  let host;
  let editorForm;
  let editorResizeHandle;
  let editorWidth = DEFAULT_EDITOR_WIDTH;
  let titleInput;
  let folderSelect;
  let urlLabel;
  let status;
  let saveButton;
  let removeButton;
  let imageMatch;
  let imagePreview;
  let imageMatchText;
  let bookmarkId;
  let customImageUrl;
  let customImagePromise;
  let overwriteImage = false;
  let opening = false;
  let pageRuleIconUrl;
  let pageRuleTitle;
  let titleBeforePageRule;
  let bookmarkCue;
  let faviconRefreshTimer;
  let pageRuleRefreshVersion = 0;
  let titleEdited = false;
  let savedTitle = "";
  let savedFolderId = "";
  let editorDirty = false;
  let openVersion = 0;

  function renderEditorWidth() {
    const maximum = Math.max(240, window.innerWidth - 24);
    const minimum = Math.min(360, maximum);
    const width = Math.min(maximum, Math.max(minimum, editorWidth));
    editorForm.style.width = `${width}px`;
    editorResizeHandle?.setAttribute("aria-valuemin", String(minimum));
    editorResizeHandle?.setAttribute("aria-valuemax", String(maximum));
    editorResizeHandle?.setAttribute("aria-valuenow", String(Math.round(width)));
  }

  function saveEditorWidth() {
    chrome.storage.local.set({ [EDITOR_WIDTH_KEY]: Math.round(editorWidth) }).catch(console.error);
  }

  function renderBookmarkCue() {
    if (!document.head) {
      return;
    }
    if (!pageRuleIconUrl) {
      bookmarkCue?.remove();
      return;
    }
    if (!bookmarkCue) {
      bookmarkCue = document.createElement("link");
      bookmarkCue.rel = "icon";
      bookmarkCue.dataset.markdeckBookmarkCue = "";
    }
    if (bookmarkCue.getAttribute("href") !== pageRuleIconUrl) {
      bookmarkCue.href = pageRuleIconUrl;
    }
    const icons = document.head.querySelectorAll("link[rel~='icon']");
    if (icons[icons.length - 1] !== bookmarkCue) {
      document.head.append(bookmarkCue);
    }
  }

  function currentPageFaviconUrl() {
    const icons = [...document.head?.querySelectorAll("link[rel~='icon']") ?? []]
      .filter((icon) => icon !== bookmarkCue);
    return icons.at(-1)?.href;
  }

  function applyPageRuleState(state) {
    pageRuleIconUrl = state.iconUrl;
    if (state.title) {
      titleBeforePageRule ??= document.title;
      pageRuleTitle = state.title;
      if (document.title !== pageRuleTitle) {
        document.title = pageRuleTitle;
      }
    } else if (pageRuleTitle) {
      pageRuleTitle = undefined;
      if (titleBeforePageRule !== undefined) {
        document.title = titleBeforePageRule;
        titleBeforePageRule = undefined;
      }
    }
    renderBookmarkCue();
  }

  async function refreshPageRules() {
    const version = ++pageRuleRefreshVersion;
    try {
      const response = await chrome.runtime.sendMessage({
        type: "markdeck:get-bookmark-status",
        faviconUrl: currentPageFaviconUrl(),
      });
      if (version === pageRuleRefreshVersion && response?.ok) {
        applyPageRuleState(response);
      }
    } catch {
      // The page can outlive a reloaded extension; its next reload reconnects it.
    }
  }

  function matchesRuleUrl(rule) {
    const pattern = rule.config.urlPattern;
    if (!pattern) {
      return true;
    }
    switch (rule.config.matchType) {
      case "startsWith":
        return location.href.startsWith(pattern);
      case "exact":
        return location.href === pattern;
      case "endsWith":
        return location.href.endsWith(pattern);
      case "regex":
        return new RegExp(pattern).test(location.href);
      default:
        return location.href.includes(pattern);
    }
  }

  function findPageImage(rules) {
    let firstError;
    let matchedRule;
    let hasEnabledRules = false;
    for (const rule of rules ?? []) {
      if (
        !rule.enabled ||
        rule.type !== "pageImage" ||
        !rule.config.selectors?.some((selector) => selector.expression.trim())
      ) {
        continue;
      }
      hasEnabledRules = true;
      try {
        if (!matchesRuleUrl(rule)) {
          continue;
        }
        matchedRule ??= rule;
        for (const selector of rule.config.selectors) {
          if (!selector.expression.trim()) {
            continue;
          }
          try {
            const node = selector.type === "xpath"
              ? document.evaluate(
                  selector.expression,
                  document,
                  null,
                  XPathResult.FIRST_ORDERED_NODE_TYPE,
                  null,
                ).singleNodeValue
              : document.querySelector(selector.expression);
            const backgroundMatch = node instanceof Element
              ? getComputedStyle(node).backgroundImage.match(/url\((?:"([^"]*)"|'([^']*)'|([^)]*))\)/)
              : undefined;
            const backgroundSource = backgroundMatch
              ? backgroundMatch[1] ?? backgroundMatch[2] ?? backgroundMatch[3]?.trim()
              : undefined;
            const imageSource = node instanceof HTMLImageElement
              ? node.currentSrc || node.src
              : node instanceof Element
                ? node.getAttribute("src")
                : undefined;
            const posterSource = node instanceof Element
              ? node.getAttribute("poster")
              : undefined;
            const source = rule.config.sourceType === "background"
              ? backgroundSource
              : rule.config.sourceType === "poster"
                ? posterSource
                : rule.config.sourceType === "src"
                  ? imageSource
                  : backgroundSource || posterSource || imageSource;
            if (source) {
              return {
                rule,
                url: new URL(source, document.baseURI).href,
              };
            }
          } catch {
            firstError ??= `An image selector in “${rule.name}” is invalid.`;
          }
        }
      } catch {
        firstError ??= `The URL match in “${rule.name}” is invalid.`;
      }
    }
    return {
      error: firstError ?? (matchedRule
        ? `The URL matched “${matchedRule.name}”, but none of its image selectors found a usable image.`
        : hasEnabledRules
          ? "No enabled page-image rule matched this URL."
          : undefined),
    };
  }

  function closeEditor() {
    openVersion += 1;
    setEditorDirty(false);
    if (host) {
      host.hidden = true;
    }
    opening = false;
  }

  function warnAboutUnsavedBookmark(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function setEditorDirty(dirty) {
    if (editorDirty === dirty) {
      return;
    }
    editorDirty = dirty;
    if (dirty) {
      window.addEventListener("beforeunload", warnAboutUnsavedBookmark);
    } else {
      window.removeEventListener("beforeunload", warnAboutUnsavedBookmark);
    }
  }

  function updateEditorDirty() {
    setEditorDirty(
      !bookmarkId ||
      titleInput.value !== savedTitle ||
      folderSelect.value !== savedFolderId,
    );
  }

  function buildEditor() {
    if (host) {
      return;
    }

    host = document.createElement("div");
    host.id = "markdeck-bookmark-editor-host";
    host.hidden = true;
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; color-scheme: light dark; }
        :host([hidden]) { display: none; }
        * { box-sizing: border-box; }
        form { pointer-events: auto; position: absolute; top: 12px; right: 12px; width: 624px; max-width: calc(100vw - 24px); padding: 18px; border: 1px solid light-dark(#d5d8de, #424650); border-radius: 14px; background: light-dark(#fff, #202124); color: light-dark(#202124, #f1f3f4); box-shadow: 0 16px 48px #0005; font: 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        header { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; }
        header > div { min-width: 0; flex: 1 1 auto; }
        .mark { display: grid; width: 30px; height: 30px; place-items: center; border-radius: 9px; background: #5d5fef; color: white; font-weight: 750; }
        h1 { margin: 0; font-size: 17px; font-weight: 650; }
        .url { margin: 2px 0 0; max-width: 100%; overflow: hidden; color: light-dark(#656b76, #aeb4be); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
        label { display: grid; gap: 6px; margin-top: 12px; font-weight: 600; }
        input, select, button { font: inherit; }
        input, select { width: 100%; min-height: 34px; padding: 6px 9px; border: 1px solid light-dark(#c7cbd3, #555b66); border-radius: 7px; background: light-dark(#fff, #2c2f35); color: inherit; }
        input:focus, select:focus { outline: 2px solid #6d6ff3; outline-offset: 1px; }
        .image-match { display: grid; grid-template-columns: 58px minmax(0, 1fr); align-items: center; gap: 10px; margin-top: 12px; border: 1px solid light-dark(#dce2dd, #4a504b); border-radius: 8px; padding: 8px; background: light-dark(#f6faf7, #292e2a); }
        .image-match[hidden] { display: none; }
        .image-match img { width: 58px; height: 58px; border-radius: 6px; object-fit: cover; background: light-dark(#e8ebe9, #363a37); }
        .image-match p { margin: 0; color: light-dark(#566159, #bdc5bf); font-size: 12px; }
        .status { min-height: 18px; margin: 10px 0 0; color: light-dark(#b3261e, #f2a09a); font-size: 12px; }
        footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
        button { min-height: 32px; padding: 6px 13px; border: 1px solid light-dark(#c7cbd3, #555b66); border-radius: 7px; background: light-dark(#f7f8fa, #30333a); color: inherit; cursor: pointer; }
        button[type="submit"] { border-color: #5d5fef; background: #5d5fef; color: white; font-weight: 650; }
        .remove { margin-right: auto; border-color: light-dark(#e2b9b5, #744641); color: light-dark(#a33b32, #f2a09a); }
        .remove[hidden] { display: none; }
        button:disabled { cursor: default; opacity: .6; }
        .reset-width { flex: 0 0 auto; min-height: 28px; padding: 4px 8px; font-size: 11px; }
        .resize-handle { position: absolute; inset: 12px auto 12px 0; width: 8px; border-radius: 4px; cursor: ew-resize; touch-action: none; }
        .resize-handle:hover, .resize-handle:focus-visible { background: light-dark(#dfe2e6, #464b54); outline: none; }
      </style>
      <form>
        <span class="resize-handle" role="separator" aria-label="Resize bookmarking panel" aria-orientation="vertical" tabindex="0"></span>
        <header>
          <span class="mark" aria-hidden="true">M</span>
          <div><h1>Bookmark with Markdeck</h1><p class="url"></p></div>
          <button class="reset-width" type="button">Reset width</button>
        </header>
        <label>Name <input name="title" autocomplete="off" /></label>
        <label>Folder <select name="folder"></select></label>
        <div class="image-match" hidden>
          <img alt="Matched custom image" referrerpolicy="no-referrer" />
          <p></p>
        </div>
        <p class="status" role="status" aria-live="polite"></p>
        <footer>
          <button class="remove" type="button" hidden>Remove</button>
          <button class="cancel" type="button">Cancel</button>
          <button class="save" type="submit">Bookmark</button>
        </footer>
      </form>
    `;

    editorForm = shadow.querySelector("form");
    const form = editorForm;
    titleInput = shadow.querySelector("input");
    titleInput.addEventListener("input", () => {
      titleEdited = true;
      updateEditorDirty();
    });
    folderSelect = shadow.querySelector("select");
    folderSelect.addEventListener("change", updateEditorDirty);
    urlLabel = shadow.querySelector(".url");
    status = shadow.querySelector(".status");
    saveButton = shadow.querySelector(".save");
    removeButton = shadow.querySelector(".remove");
    imageMatch = shadow.querySelector(".image-match");
    imagePreview = imageMatch.querySelector("img");
    imageMatchText = imageMatch.querySelector("p");
    editorResizeHandle = shadow.querySelector(".resize-handle");
    const resizeHandle = editorResizeHandle;
    let resizeDrag;
    resizeHandle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      resizeDrag = {
        pointerId: event.pointerId,
        clientX: event.clientX,
        width: editorForm.getBoundingClientRect().width,
      };
      resizeHandle.setPointerCapture(event.pointerId);
    });
    resizeHandle.addEventListener("pointermove", (event) => {
      if (resizeDrag?.pointerId !== event.pointerId) {
        return;
      }
      editorWidth = resizeDrag.width + resizeDrag.clientX - event.clientX;
      renderEditorWidth();
    });
    resizeHandle.addEventListener("pointerup", (event) => {
      if (resizeDrag?.pointerId !== event.pointerId) {
        return;
      }
      resizeHandle.releasePointerCapture(event.pointerId);
      resizeDrag = undefined;
      editorWidth = editorForm.getBoundingClientRect().width;
      saveEditorWidth();
    });
    resizeHandle.addEventListener("pointercancel", () => {
      resizeDrag = undefined;
    });
    resizeHandle.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
        return;
      }
      event.preventDefault();
      editorWidth += event.key === "ArrowLeft" ? 40 : -40;
      renderEditorWidth();
      editorWidth = editorForm.getBoundingClientRect().width;
      saveEditorWidth();
    });
    shadow.querySelector(".reset-width").addEventListener("click", () => {
      editorWidth = DEFAULT_EDITOR_WIDTH;
      renderEditorWidth();
      chrome.storage.local.remove(EDITOR_WIDTH_KEY).catch(console.error);
    });
    shadow.querySelector(".cancel").addEventListener("click", closeEditor);
    removeButton.addEventListener("click", async () => {
      if (!bookmarkId) {
        return;
      }
      removeButton.disabled = true;
      saveButton.disabled = true;
      status.textContent = "";
      const version = openVersion;
      try {
        const response = await chrome.runtime.sendMessage({
          type: "markdeck:remove-bookmark",
          bookmarkId,
        });
        if (!response?.ok) {
          throw new Error(response?.error || "Could not remove bookmark");
        }
        if (version !== openVersion) {
          return;
        }
        closeEditor();
        refreshPageRules();
      } catch (error) {
        if (version !== openVersion) {
          return;
        }
        status.textContent = error instanceof Error ? error.message : "Could not remove bookmark";
        removeButton.disabled = false;
        saveButton.disabled = false;
      }
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      saveButton.disabled = true;
      status.textContent = "";
      const version = openVersion;
      try {
        const imageUrl = customImagePromise
          ? await customImagePromise
          : customImageUrl;
        if (version !== openVersion) {
          return;
        }
        const response = await chrome.runtime.sendMessage({
          type: "markdeck:save-bookmark",
          bookmarkId,
          customImageUrl: imageUrl,
          folderId: folderSelect.value,
          overwriteImage,
          title: titleInput.value,
        });
        if (!response?.ok) {
          throw new Error(response?.error || "Could not update bookmark");
        }
        if (version !== openVersion) {
          return;
        }
        bookmarkId = response.bookmarkId;
        closeEditor();
        refreshPageRules();
      } catch (error) {
        if (version !== openVersion) {
          return;
        }
        status.textContent = error instanceof Error ? error.message : "Could not update bookmark";
      } finally {
        if (version === openVersion) {
          saveButton.disabled = false;
        }
      }
    });
    shadow.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeEditor();
      }
    });
    document.documentElement.append(host);
  }

  async function openEditor() {
    if (opening) {
      return;
    }
    opening = true;
    const version = ++openVersion;
    buildEditor();
    try {
      const saved = await chrome.storage.local.get(EDITOR_WIDTH_KEY);
      const savedWidth = Number(saved[EDITOR_WIDTH_KEY]);
      editorWidth = Number.isFinite(savedWidth) && savedWidth > 0
        ? savedWidth
        : DEFAULT_EDITOR_WIDTH;
    } catch {
      editorWidth = DEFAULT_EDITOR_WIDTH;
    }
    renderEditorWidth();
    host.hidden = false;
    bookmarkId = undefined;
    customImageUrl = undefined;
    customImagePromise = undefined;
    overwriteImage = false;
    titleEdited = false;
    savedTitle = document.title;
    savedFolderId = "";
    setEditorDirty(true);
    titleInput.value = document.title;
    folderSelect.replaceChildren();
    imageMatch.hidden = true;
    imagePreview.removeAttribute("src");
    removeButton.hidden = true;
    removeButton.disabled = true;
    urlLabel.textContent = location.href;
    status.textContent = "Loading folders…";
    saveButton.disabled = true;
    titleInput.focus();
    titleInput.select();

    try {
      const response = await chrome.runtime.sendMessage({ type: "markdeck:get-bookmark-editor" });
      if (!response?.ok) {
        throw new Error(response?.error || "Could not load bookmark folders");
      }
      if (version !== openVersion || host.hidden) {
        return;
      }
      bookmarkId = response.bookmarkId;
      savedTitle = response.title;
      savedFolderId = response.folderId;
      removeButton.hidden = !bookmarkId;
      removeButton.disabled = false;
      if (!titleEdited) {
        titleInput.value = response.title;
      }
      urlLabel.textContent = response.url;
      for (const folder of response.folders) {
        const option = document.createElement("option");
        option.value = folder.id;
        option.textContent = folder.label;
        option.selected = folder.id === response.folderId;
        folderSelect.append(option);
      }
      updateEditorDirty();
      const image = findPageImage(response.bookmarkingRules);
      if (image.url) {
        overwriteImage = image.rule.config.overwrite;
        imagePreview.src = image.url;
        imageMatchText.textContent = `Matched by “${image.rule.name}”. Creating a local copy…`;
        imageMatch.hidden = false;
        customImagePromise = chrome.runtime.sendMessage({
          type: "markdeck:fetch-page-image",
          url: image.url,
        }).then((result) => {
          if (!result?.ok || !result.dataUrl) {
            throw new Error(result?.error || "Could not save the page image locally");
          }
          return result.dataUrl;
        });
        customImagePromise.then(
          (dataUrl) => {
            if (version !== openVersion || host.hidden) {
              return;
            }
            customImageUrl = dataUrl;
            imagePreview.src = dataUrl;
            imageMatchText.textContent = overwriteImage
              ? `Matched by “${image.rule.name}” and will be saved locally.`
              : `Matched by “${image.rule.name}”. The local copy will be used if no custom image exists.`;
          },
          (error) => {
            if (version === openVersion && !host.hidden) {
              status.textContent = error instanceof Error
                ? error.message
                : "Could not save the page image locally";
            }
          },
        );
      }
      const destinationMessage = response.destinationRuleName
        ? `Destination selected by “${response.destinationRuleName}”.`
        : "";
      status.textContent = image.error || destinationMessage || (bookmarkId ? "This page is already bookmarked." : "");
      saveButton.textContent = bookmarkId ? "Update" : "Bookmark";
      saveButton.disabled = false;
    } catch (error) {
      if (version !== openVersion || host.hidden) {
        return;
      }
      status.textContent = error instanceof Error ? error.message : "Could not load bookmark folders";
    }
  }

  window.addEventListener("resize", () => {
    if (editorForm) {
      renderEditorWidth();
    }
  });

  window.addEventListener("keydown", (event) => {
    const isBookmarkShortcut =
      (event.metaKey || event.ctrlKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "d";
    if (!isBookmarkShortcut) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    openEditor();
  }, true);

  window.addEventListener("pointerdown", (event) => {
    if (host && !host.hidden && !event.composedPath().includes(host)) {
      closeEditor();
    }
  }, true);

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "markdeck:extract-page-image") {
      return false;
    }
    const image = findPageImage(message.rules);
    sendResponse(image.url
      ? { ok: true, url: image.url, ruleName: image.rule.name }
      : { ok: false, error: image.error || "No page-image rule found a usable image" });
    return false;
  });

  const observeHead = () => {
    const isPageIcon = (node) =>
      node instanceof Element &&
      node !== bookmarkCue &&
      (node.matches("link[rel~='icon']") || node.querySelector?.("link[rel~='icon']"));
    new MutationObserver((mutations) => {
      renderBookmarkCue();
      const faviconChanged = mutations.some((mutation) => {
        if (mutation.type === "attributes") {
          return mutation.target !== bookmarkCue && (
            mutation.target.matches?.("link[rel~='icon']") ||
            (mutation.attributeName === "rel" && /(^|\s)icon(\s|$)/.test(mutation.oldValue ?? ""))
          );
        }
        return [...mutation.addedNodes, ...mutation.removedNodes].some(isPageIcon);
      });
      if (faviconChanged) {
        clearTimeout(faviconRefreshTimer);
        faviconRefreshTimer = setTimeout(refreshPageRules, 0);
      }
    }).observe(document.head, {
      attributeFilter: ["href", "rel"],
      attributeOldValue: true,
      attributes: true,
      childList: true,
      subtree: true,
    });
  };
  if (document.head) {
    observeHead();
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      observeHead();
      renderBookmarkCue();
    }, { once: true });
  }
  window.addEventListener("focus", refreshPageRules);
  refreshPageRules();
})();
