import { useCallback, useEffect, useRef, useState } from "react";
import { type Kept, saveFile } from "./api";
import type { Work } from "./plan";
import { today } from "./text";

/** How the plan on the screen and its file compare. */
export type Saving = "new" | "saving" | "saved" | "changed-elsewhere" | "failed";

/** The file of the plan on the screen, and what was last written to it. */
type Written = { kept: Kept | null; work: Work };

/** Saves the plan a moment after each change. One save waits for the one before it, because each
 * must name the version that it replaces. */
export function useSaving(work: Work) {
  const [written, setWritten] = useState<Written>({ kept: null, work });
  const [trouble, setTrouble] = useState<{ work: Work; code: string } | null>(null);
  const [busy, setBusy] = useState(false);
  /** Counts the plans that were opened. A save that ends after another was opened says nothing. */
  const opened = useRef(0);
  const now = useRef({ work, written });
  now.current = { work, written };

  const save = useCallback(async (): Promise<boolean> => {
    const { work, written } = now.current;
    if (work === written.work) return true;
    const session = opened.current;
    setBusy(true);
    const result = await saveFile(work, written.kept, today());
    if (session !== opened.current) return result.ok;
    setBusy(false);
    if (result.ok) {
      const next = { kept: result.answer, work };
      now.current = { ...now.current, written: next };
      setWritten(next);
      setTrouble(null);
    } else setTrouble({ work, code: result.problem.code });
    return result.ok;
  }, []);

  const changed = work !== written.work;
  // A plan that something else has changed is not saved again until the user decides.
  const blocked = trouble?.code === "changed-elsewhere" || trouble?.work === work;
  useEffect(() => {
    if (!changed || busy || blocked) return;
    const wait = setTimeout(() => void save(), 500);
    return () => clearTimeout(wait);
  }, [changed, busy, blocked, work, save]);

  // Leaving within that moment would lose the last change.
  useEffect(() => {
    if (!changed) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changed]);

  /** Starts to follow another plan, which is in this file or in none yet. */
  const follow = useCallback((kept: Kept | null, work: Work) => {
    opened.current++;
    setBusy(false);
    setTrouble(null);
    setWritten({ kept, work });
  }, []);

  /** Saves the plan in a file of its own and leaves the other one alone. */
  const saveCopy = useCallback(() => {
    setTrouble(null);
    setWritten((old) => ({ ...old, kept: null }));
  }, []);

  const state: Saving = blocked
    ? trouble?.code === "changed-elsewhere"
      ? "changed-elsewhere"
      : "failed"
    : changed
      ? "saving"
      : written.kept
        ? "saved"
        : "new";
  return { state, code: trouble?.code ?? null, file: written.kept?.file ?? null, save, follow, saveCopy };
}
