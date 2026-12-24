/**
 * The engine as a script of its own.
 *
 * In a Web Worker it answers messages, so that the page stays quick while it works. Where a page may not have workers,
 * as when it is opened from the disk, the same script is loaded into the page and answers there.
 */

import { type Result, answer } from "./answer.ts";

type Question = { id: number; question: string; body: string };

/** What a worker needs here from the scope that it runs in. */
type Scope = {
  document?: unknown;
  rainproofEngine?: { answer: typeof safely };
  addEventListener(kind: "message", listen: (event: { data: Question }) => void): void;
  postMessage(message: { id: number; result: Result }): void;
};

/** A plan that is too large for this browser must not stop the engine. */
function safely(question: string, body: string): Result {
  try {
    return answer(question, body);
  } catch (e) {
    console.error(e);
    return { ok: false, problem: { code: "offline", place: "", found: "" } };
  }
}

const scope = globalThis as unknown as Scope;
if (scope.document === undefined) {
  scope.addEventListener("message", ({ data: { id, question, body } }) => {
    scope.postMessage({ id, result: safely(question, body) });
  });
} else {
  scope.rainproofEngine = { answer: safely };
}
