import { useSyncExternalStore } from "react";

/*
 * Reader preferences — 字号 / 行距, one ladder for every reading surface.
 *
 * These used to be two page-local `useState`s on the article page: every visit
 * started at 18 / 1.9 and every page kept its own pair. The rail grew a
 * permanent A−/A+ block to hold them, which is a heavy price for two numbers
 * that a reader decides once.
 *
 * They now live here, next to the ladders themselves, and persist to
 * `localStorage`. Deliberately device-local, NOT an account field:
 *   - the backend has no reader-preference endpoint or column, and inventing one
 *     would be a client-side promise nobody keeps;
 *   - a reader on a 27" desktop and the same account on a phone want different
 *     values, and this is exactly the kind of setting where "per device" is
 *     already the honest answer.
 *
 * The ladders live in `lib/` rather than in `ReaderFrame` so the settings page
 * can validate a stored value without importing a layout component. `ReaderFrame`
 * re-exports them, so every existing `from "@/components/layout/ReaderFrame"`
 * import keeps working.
 */
export type ReaderLineHeightStep = { value: number; label: string };

export const READER_FONT_SIZES = [16, 18, 20] as const;
export const READER_DEFAULT_FONT_SIZE = 18;
export const READER_LINE_HEIGHT_STEPS = [
  { value: 1.8, label: "紧" },
  { value: 1.9, label: "标准" },
  { value: 2, label: "宽" },
] as const satisfies readonly ReaderLineHeightStep[];
export const READER_DEFAULT_LINE_HEIGHT = 1.9;

export type ReaderPreferences = { fontSize: number; lineHeight: number };

const STORAGE_KEY = "xingyu:reader-preferences";
const DEFAULTS: ReaderPreferences = {
  fontSize: READER_DEFAULT_FONT_SIZE,
  lineHeight: READER_DEFAULT_LINE_HEIGHT,
};

/*
 * A stored value is untrusted: `localStorage` is shared with the rest of the
 * site, any hand-edited JSON lands here, and an out-of-ladder font size would
 * make the A−/A+ bounds wrong (`indexOf` returns -1 → the ladder collapses to
 * its first step). Anything that is not exactly one of the steps falls back to
 * the default instead of being coerced.
 */
function normalize(raw: unknown): ReaderPreferences {
  if (typeof raw !== "object" || raw === null) return DEFAULTS;
  const candidate = raw as Partial<Record<keyof ReaderPreferences, unknown>>;
  const fontSize = READER_FONT_SIZES.find((size) => size === candidate.fontSize);
  const lineHeight = READER_LINE_HEIGHT_STEPS.find(
    (step) => step.value === candidate.lineHeight,
  );
  return {
    fontSize: fontSize ?? READER_DEFAULT_FONT_SIZE,
    lineHeight: lineHeight?.value ?? READER_DEFAULT_LINE_HEIGHT,
  };
}

function readStorage(): ReaderPreferences {
  if (typeof window === "undefined") return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    return normalize(JSON.parse(raw) as unknown);
  } catch {
    /* Unreadable storage (quota, disabled cookies, corrupt JSON) is not an error
       the reader should see — the defaults are a valid reading of the page. */
    return DEFAULTS;
  }
}

/* One module-level snapshot: `useSyncExternalStore` compares identity, so the
   object may only change when the stored value actually changes. */
let snapshot: ReaderPreferences | null = null;
const listeners = new Set<() => void>();

function current(): ReaderPreferences {
  snapshot ??= readStorage();
  return snapshot;
}

function emit() {
  for (const listener of listeners) listener();
}

export function setReaderPreferences(patch: Partial<ReaderPreferences>) {
  const next = normalize({ ...current(), ...patch });
  if (next.fontSize === current().fontSize && next.lineHeight === current().lineHeight) return;
  snapshot = next;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* Storage full or blocked: the setting still applies to this page, it just
         will not survive a reload. Not worth failing a click over. */
    }
  }
  emit();
}

/** Fires when another tab (or this one) writes the same key. */
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (typeof window === "undefined") return () => listeners.delete(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    snapshot = readStorage();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useReaderPreferences() {
  const preferences = useSyncExternalStore(subscribe, current, () => DEFAULTS);
  return {
    ...preferences,
    setFontSize: (fontSize: number) => setReaderPreferences({ fontSize }),
    setLineHeight: (lineHeight: number) => setReaderPreferences({ lineHeight }),
  };
}
