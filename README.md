# Markdeck

A Chrome extension for organizing and managing bookmarks with a better user
experience.

## Development

Markdeck currently uses plain HTML, CSS, and JavaScript and has no build step.

1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode**.
3. Select **Load unpacked**.
4. Choose this repository.

After changing a file, select **Reload** on the Markdeck extension card. Click
the Markdeck toolbar icon to open the bookmark browser in a new tab.

Use the **?** button in the top-right of Markdeck for an interface guide. The
keyboard button in the bottom-right opens the complete shortcut reference;
Escape closes either help view.

On regular HTTP and HTTPS pages, press **Cmd+D** on macOS or **Ctrl+D** on
Windows/Linux to open Markdeck's bookmark editor. It creates a bookmark or
updates the existing bookmark for that URL, and remembers the last destination
folder. Existing bookmarks can also be removed from the editor. Chrome does not
allow extensions to inject this editor into protected
pages such as `chrome://extensions`, where the browser's standard bookmark UI
continues to apply.

Page Rules control how bookmarked pages appear while they are open. The default
rule preserves the existing green bookmark favicon cue; it can be disabled or
replaced without changing the saved bookmark.

Run the model tests with:

```sh
npm test
```

## Rules

**Organization Rules** are ordered, declarative, and view-only. They are stored in
extension local storage under `bookmarkRules`; Chrome's bookmark records are
not changed.

Select **Organization Rules** above the folder tree to open the global rules
page. Rules can be added, removed, enabled, disabled, and reordered. The first
available type is **Regex virtual folder**; the type selector is designed to
host additional rule types later. Organization rules can be scoped to URLs with
the same matcher used by the other rule categories.

**Bookmarking Rules** run in order when Cmd+D/Ctrl+D opens Markdeck's bookmark
editor. **Page image** tries an ordered list of selectors and previews the first
usable image in the editor. Each selector can independently use CSS or XPath,
and drag handles determine their priority; the first row is the non-removable
main selector. A rule can read an image's `src`, a video's `poster`, or its
computed CSS `background-image`. Auto mode tries background-image, then poster,
then `src`. Its overwrite setting controls whether a
match replaces a custom image already assigned to an existing bookmark.
**Destination folder** preselects a real bookmark folder for matching URLs,
including when an existing bookmark would be moved by an update. Rules can be
named, duplicated, and reordered by dragging
their handle. Each rule can apply to every page or match the current URL using
Regex, Contains, Exact, Starts with, or Ends with. When several enabled image
rules of the same type match, the first one wins. Regex rules include a live URL tester that
shows the full match plus numbered and named capture-group values.

**Page Rules** run on bookmarked pages. **Use bookmark title** replaces the tab
title with the saved bookmark name. **Bookmarked indicator** replaces the page
favicon and can additionally match either the raw Chrome folder path, the
rule-derived virtual path, or both. The former hardcoded bookmark cue is now the
default indicator rule. Chrome does not expose live CSS styling for tab favicons,
so Markdeck instead fetches the cached page favicon and generates a transformed
version with grayscale, sepia, invert, dim, or circular/rounded outline effects.
It can add a configurable badge with a nine-point position picker, independent
badge and symbol sizes, symbol opacity, shape, symbol, and color; use a badge
alone; or use a custom icon URL.

A regex virtual-folder rule contains a regular expression, optional flags, a
virtual-folder output, a remaining-title output, and an optional repeat mode.
Outputs use regex captures such as `$1` and `$2`.

Use the **Regular / Plain** switch to compare the rule-derived view with the
original Chrome bookmark tree. Folder rows can be folded, and each folder can
use an emoji, image URL, or uploaded image/SVG as its icon.

The bookmark header shows clickable breadcrumbs for the current physical or
virtual path. Navigating into a folder automatically expands, selects, and
scrolls the matching folder into view in the sidebar tree.

The two initial rules are regex rules. With **Downloaded prefix** enabled before
the repeating **Title paths** rule, `_ studio / movie` is displayed as
`downloaded` → `studio` → `movie`. Existing installations migrate the earlier
prefix/path rule records to their regex equivalents.

Select a bookmark folder and use **Folder rules…** to inherit, enable, or
disable each global rule for that folder. Overrides trickle down to descendant
physical or virtual folders until another folder sets a new state.

The layout dropdown offers **List**, compact **Tiles**, and large **Cards** optimized for
custom artwork. Custom-icon images can be selected from disk or pasted from the
clipboard in the icon dialog. The same dialog provides zoom and horizontal and
vertical focal-position controls for cropping portrait card artwork: drag the
image to reposition it and use the vertical slider to zoom. Enter saves the
dialog and Escape cancels it.

Right-click a folder or bookmark to assign an emoji, image URL, or uploaded
image/SVG. Custom icons are especially visible in **Cards** layout. Virtual
folders carry a `V` marker while manually grouped folders carry an `M`, so both
remain identifiable when their icon is overridden. The **Settings** page beside
the rule pages can place these markers on the icon or after the folder name and
customize their shape and separate colors.

The context menu supports editing, deleting, clipboard actions, custom icons,
queued favicon refreshes, and opening the selection in tabs, windows, a tab
group, an incognito window, or native split views. Folder selections apply
favicon and open actions recursively. Favicon refreshes run at most three at a
time. Native split views require Chrome 155 or newer.

Press **Enter** on a selected item to rename it inline. Renaming a bookmark in
a virtual folder updates the corresponding part of its source title. Renaming
a source-backed virtual folder updates every affected bookmark; renaming a
synthetic folder such as `downloaded` updates the rule output that created it.
After saving, focus stays on the renamed row so arrow navigation can continue.
Up and Down move sequentially through items in every layout. Left opens the
parent folder and Right opens the selected folder. In the folder tree, Left and
Right collapse, expand, or move between hierarchy levels. Backspace always
opens the parent folder from either the list or tree.

Choose name, date, or URL ordering and press **Sort** to write it back to the
selected Chrome bookmark folder. The dropdowns only configure the order, so the
same sort can be applied repeatedly. In a virtual folder, only its directly
visible bookmarks are reordered; they become consecutive from their earliest
previous native position. Sorting is intentionally unavailable for searches and
the root.

## Project structure

- `manifest.json` — Manifest V3 extension configuration.
- `src/background.js` — opens Markdeck from the toolbar.
- `src/bookmark-editor-content.js` — intercepts the bookmark shortcut and displays the editor.
- `src/bookmark-editor.js` — validates and saves bookmark-editor requests.
- `src/bookmarking-rules.js` — bookmarking-rule schema and validation.
- `src/bookmarks.html` — bookmark browser markup.
- `src/bookmarks.js` — bookmark browser behavior.
- `src/bookmarks-model.js` — bookmark tree helpers.
- `src/rules.js` — rule validation and presentation-tree generation.
- `src/bookmarks.css` — bookmark browser styles.

