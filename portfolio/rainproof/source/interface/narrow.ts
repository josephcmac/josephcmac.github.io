import { useEffect, useState } from "react";

/** A phone or a tablet: up to 64rem wide. The same width as the CSS that changes there. */
const query = "(max-width: 64rem)";

/** Whether the window is narrow, and follows it when the window changes. */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const change = () => setNarrow(media.matches);
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return narrow;
}
