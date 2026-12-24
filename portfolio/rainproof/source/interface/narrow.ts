import { useEffect, useState } from "react";

/** A phone or a tablet: up to 64rem wide. The same width as the CSS that changes there. */
const query = "(max-width: 64rem)";

/** A desktop window that is wide and tall enough for the column of the form to stay in place while the page scrolls.
 * The same sizes as the CSS of `.side`. */
export const stuckQuery = "(min-width: 64.0625rem) and (min-height: 40rem)";

/** Whether a media query matches, and follows it when the window changes. */
export function useMedia(media: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(media).matches);
  useEffect(() => {
    const list = window.matchMedia(media);
    const change = () => setMatches(list.matches);
    change();
    list.addEventListener("change", change);
    return () => list.removeEventListener("change", change);
  }, [media]);
  return matches;
}

/** Whether the window is narrow, and follows it when the window changes. */
export function useNarrow(): boolean {
  return useMedia(query);
}
