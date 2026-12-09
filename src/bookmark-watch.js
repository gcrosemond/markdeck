export function watchBookmarkChanges(
  bookmarks,
  refresh,
  { delay = 100, setTimer = setTimeout, clearTimer = clearTimeout } = {},
) {
  let timer;
  let importing = false;

  function schedule() {
    if (timer !== undefined) {
      clearTimer(timer);
    }
    timer = setTimer(() => {
      timer = undefined;
      refresh();
    }, delay);
  }

  function onCreated() {
    if (!importing) {
      schedule();
    }
  }

  function onImportBegan() {
    importing = true;
  }

  function onImportEnded() {
    importing = false;
    schedule();
  }

  const regularEvents = [
    bookmarks.onRemoved,
    bookmarks.onChanged,
    bookmarks.onMoved,
    bookmarks.onChildrenReordered,
  ];
  bookmarks.onCreated.addListener(onCreated);
  bookmarks.onImportBegan.addListener(onImportBegan);
  bookmarks.onImportEnded.addListener(onImportEnded);
  for (const event of regularEvents) {
    event.addListener(schedule);
  }

  return () => {
    if (timer !== undefined) {
      clearTimer(timer);
    }
    bookmarks.onCreated.removeListener(onCreated);
    bookmarks.onImportBegan.removeListener(onImportBegan);
    bookmarks.onImportEnded.removeListener(onImportEnded);
    for (const event of regularEvents) {
      event.removeListener(schedule);
    }
  };
}

