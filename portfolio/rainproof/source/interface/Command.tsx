import { useRef, useState } from "react";
import { text } from "./text";

/** A command to type, with a button that copies it. */
export function Command({ words }: { words: string }) {
  const [copied, setCopied] = useState(false);
  const shown = useRef<HTMLPreElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words);
    } catch {
      // Without the clipboard, the command is selected and copied the old way.
      const selection = window.getSelection();
      if (!shown.current || !selection) return;
      selection.selectAllChildren(shown.current);
      if (!document.execCommand("copy")) return;
      selection.removeAllRanges();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="command">
      <pre ref={shown} tabIndex={0} dir="ltr">
        <code>{words}</code>
      </pre>
      <button
        type="button"
        className="small"
        aria-label={`${text.proof.copy} ${words}`}
        onClick={() => void copy()}
      >
        {copied ? text.proof.copied : text.proof.copy}
      </button>
      <span className="hidden" role="status">
        {copied ? text.proof.copied : ""}
      </span>
    </div>
  );
}
