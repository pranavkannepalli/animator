// The library of saved drawings. A drawing is a name and the source of its draw
// function.

import { examples } from "./examples";

export interface Drawing {
  readonly name: string;
  readonly source: string;
}

/** Every drawing, in menu order, and the name of the one open in the editor. */
export interface Library {
  readonly drawings: ReadonlyArray<Drawing>;
  readonly current: string;
}

// ── Working with a library ────────────────────────────────────────────────────

// These never change a library; each returns a new one, as React state needs.

/** The drawing open in the editor. */
export function currentDrawing(library: Library): Drawing {
  return (
    library.drawings.find((d) => d.name === library.current) ??
    library.drawings[0]
  );
}

/** The library with the open drawing's source replaced. */
export function withSource(library: Library, source: string): Library {
  return {
    ...library,
    drawings: library.drawings.map((d) =>
      d.name === library.current ? { name: d.name, source } : d,
    ),
  };
}

/** The library with the named drawing open. */
export function withCurrent(library: Library, name: string): Library {
  return { ...library, current: name };
}

/**
 * The library with a new drawing added at the end of the menu and opened. If one
 * with that name already exists, it is opened instead, unchanged.
 */
export function withNewDrawing(
  library: Library,
  name: string,
  source: string,
): Library {
  if (library.drawings.some((d) => d.name === name)) {
    return withCurrent(library, name);
  }
  return { drawings: [...library.drawings, { name, source }], current: name };
}

/** The library that a browser with nothing saved starts with. */
export function exampleLibrary(): Library {
  return { drawings: examples, current: examples[0].name };
}

// ── Saving and loading ────────────────────────────────────────────────────────

// The library is stored under several keys. LIBRARY_KEY holds a JSON index, the
// menu's names in order and the open drawing's name:
//   {"names": ["fan", "tree"], "current": "tree"}
// and each drawing's source is stored as plain text, exactly as typed, under
// DRAWING_KEY_PREFIX followed by its name.
const LIBRARY_KEY = "animator.library";
const DRAWING_KEY_PREFIX = "animator.drawing:";

/** Save the whole library to localStorage. */
export function saveLibrary(library: Library): void {
  for (const d of library.drawings) {
    storageSet(DRAWING_KEY_PREFIX + d.name, d.source);
  }
  const names = library.drawings.map((d) => d.name);
  storageSet(LIBRARY_KEY, JSON.stringify({ names, current: library.current }));
}

/**
 * The library saved in localStorage, or the examples if nothing (usable) is saved
 * there.
 */
export function loadLibrary(): Library {
  const index = parseIndex(storageGet(LIBRARY_KEY));
  if (index === null) return exampleLibrary();
  const drawings = index.names.map((name) => ({
    name,
    source: storageGet(DRAWING_KEY_PREFIX + name) ?? "",
  }));
  const current = index.names.includes(index.current)
    ? index.current
    : index.names[0];
  return { drawings, current };
}

// The saved index, or null if there is none or it isn't in the expected shape
// (with at least one drawing, and no name twice).
function parseIndex(
  text: string | null,
): { names: string[]; current: string } | null {
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { names, current } = value as { names?: unknown; current?: unknown };
  if (
    !Array.isArray(names) ||
    names.length === 0 ||
    !names.every((n) => typeof n === "string") ||
    new Set(names).size !== names.length
  ) {
    return null;
  }
  return { names, current: typeof current === "string" ? current : names[0] };
}

// ── localStorage ──────────────────────────────────────────────────────────────

// localStorage can throw: when the browser blocks it for this site, or (on a
// write) when the site is out of space.

/** The string stored in localStorage under key, or null if there isn't one. */
export function storageGet(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Store value in localStorage under key, replacing anything already there. If that
 * isn't possible, this logs the reason to the browser console.
 */
export function storageSet(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch (error) {
    console.error(`Couldn't save: ${(error as Error).message}`);
  }
}

// ── The new-drawing prompt ────────────────────────────────────────────────────

/**
 * Prompt the user to name a new drawing; "" (empty string) means they cancelled or
 * left it blank.
 */
export function promptDrawingName(): string {
  return window.prompt("Name for the new drawing:") ?? "";
}
