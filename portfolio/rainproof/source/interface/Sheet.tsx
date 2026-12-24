import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import type { Headline } from "./Verdict";

/** On a phone or a tablet the form is a sheet at the bottom of the screen. The page behind does not move while it is
 * open, and the line at its foot says what the page behind says. */
export function Sheet({
  form,
  line,
  onClose,
  children,
}: {
  /** Names the form on the screen: when it changes, the sheet starts again at its top. */
  form: string;
  line: Headline;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  /** Whether the last press began outside the sheet. One that began in a field may end there by accident. */
  const outside = useRef(false);
  /** The part that had the keyboard before the sheet, to which the keyboard goes back. */
  const opener = useRef<HTMLElement | null>(null);

  // Opened before the form takes the keyboard, so that the form finds it open.
  useLayoutEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    if (!dialog.open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    }
    const body = dialog.querySelector<HTMLElement>(".sheet-body");
    if (body) body.scrollTop = 0;
  }, [form]);

  // When the sheet goes, the browser gives the keyboard back to the opener, and it scrolls there. Giving it back
  // first, without scrolling, means that the page behind stays where it was.
  useLayoutEffect(
    () => () => {
      const back = opener.current;
      if (back?.isConnected) back.focus({ preventScroll: true });
    },
    [],
  );

  // Escape closes the sheet as the button does, and the form goes away with it. A browser may also close it without
  // asking, for example with "back" on a phone.
  useEffect(() => {
    const dialog = box.current;
    if (!dialog) return;
    const cancel = (event: Event) => {
      event.preventDefault();
      close.current();
    };
    const closed = () => close.current();
    dialog.addEventListener("cancel", cancel);
    dialog.addEventListener("close", closed);
    return () => {
      dialog.removeEventListener("cancel", cancel);
      dialog.removeEventListener("close", closed);
    };
  }, []);

  return (
    <dialog
      ref={box}
      className="sheet"
      aria-labelledby="form-title"
      data-form={form}
      // The sheet has no padding, so a press on it is a press on the backdrop. It closes when the finger is lifted:
      // any sooner, and the same tap would go on to what is behind.
      onPointerDown={(event) => {
        outside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (outside.current && event.target === event.currentTarget) close.current();
      }}
    >
      <div className="sheet-body">{children}</div>
      <p className={["sheet-answer", line.tone].filter(Boolean).join(" ")} aria-live="polite">
        {line.text}
      </p>
    </dialog>
  );
}
