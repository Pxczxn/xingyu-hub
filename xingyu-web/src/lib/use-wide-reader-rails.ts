import { useEffect, useState } from "react";

/*
 * The rails only become tracks at ≥1440 (`ReaderFrame`), and the comment thread
 * changes PLACE at the same breakpoint: 正文右侧 at ≥1440, 正文末尾 below it.
 *
 * This has to be a JS breakpoint rather than two CSS-hidden copies: mounting the
 * same `CommentSection` twice would fire the comment request twice and put two
 * `#comments-heading` ids in the document.
 */
export const WIDE_READER_RAILS_QUERY = "(min-width: 1280px)";

export function useWideReaderRails(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(WIDE_READER_RAILS_QUERY);
    const sync = () => setWide(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return wide;
}
