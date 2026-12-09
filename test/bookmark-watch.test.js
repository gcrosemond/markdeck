import assert from "node:assert/strict";
import test from "node:test";

import { watchBookmarkChanges } from "../src/bookmark-watch.js";

function fakeEvent() {
  let listener;
  return {
    addListener(value) {
      listener = value;
    },
    removeListener(value) {
      if (listener === value) {
        listener = undefined;
      }
    },
    emit(...args) {
      listener?.(...args);
    },
  };
}

function fakeBookmarks() {
  return {
    onCreated: fakeEvent(),
    onRemoved: fakeEvent(),
    onChanged: fakeEvent(),
    onMoved: fakeEvent(),
    onChildrenReordered: fakeEvent(),
    onImportBegan: fakeEvent(),
    onImportEnded: fakeEvent(),
  };
}

test("coalesces bookmark changes into one refresh", () => {
  const bookmarks = fakeBookmarks();
  let pending;
  let refreshes = 0;
  watchBookmarkChanges(bookmarks, () => refreshes += 1, {
    setTimer(callback) {
      pending = callback;
      return 1;
    },
    clearTimer() {
      pending = undefined;
    },
  });

  bookmarks.onChanged.emit();
  bookmarks.onMoved.emit();
  assert.equal(refreshes, 0);
  pending();
  assert.equal(refreshes, 1);
});

test("defers creation refreshes during imports", () => {
  const bookmarks = fakeBookmarks();
  let pending;
  let refreshes = 0;
  watchBookmarkChanges(bookmarks, () => refreshes += 1, {
    setTimer(callback) {
      pending = callback;
      return 1;
    },
    clearTimer() {
      pending = undefined;
    },
  });

  bookmarks.onImportBegan.emit();
  bookmarks.onCreated.emit();
  assert.equal(pending, undefined);
  bookmarks.onImportEnded.emit();
  pending();
  assert.equal(refreshes, 1);
});
