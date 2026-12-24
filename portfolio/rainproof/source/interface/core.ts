/** Rainproof's core in Lean, the part of a proof file that is the same for every plan. It is long, so it is loaded only
 * when a proof file is made. It is a script and not a text file, so that it also loads in a page opened from the disk. */

declare global {
  interface Window {
    rainproofCore?: string;
  }
}

let loading: Promise<string> | null = null;

export function loadCore(): Promise<string> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "lean/core.js";
    const fail = () => {
      script.remove();
      loading = null;
      reject(new Error("the core could not be loaded"));
    };
    script.onload = () => (typeof window.rainproofCore === "string" ? resolve(window.rainproofCore) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}
