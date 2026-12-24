/** Asks the engine, `engine.js` next to the page. It runs as a Web Worker, so that the page stays quick. Where workers
 * cannot be made, as for a page opened from the disk, the same script is loaded into the page. One question is asked at
 * a time, in order. */

import type { Result } from "./api.ts";

type Said = Result<unknown>;
type Waiting = {
  id: number;
  question: string;
  body: string;
  signal: AbortSignal | undefined;
  done: (result: Said) => void;
};

declare global {
  interface Window {
    rainproofEngine?: { answer: (question: string, body: string) => Said };
  }
}

const file = "engine.js";
const offline: Said = { ok: false, problem: { code: "offline", place: "", found: "" } };

const queue: Waiting[] = [];
let running: Waiting | null = null;
let number = 0;
let worker: Worker | null = null;
/** A worker has answered at least once, so workers work here. */
let proven = false;
/** Workers cannot be made here, so the page answers itself. */
let onPage = false;
let loading: Promise<void> | null = null;

export function ask(question: string, body: string, signal?: AbortSignal): Promise<Said> {
  return new Promise((done) => {
    if (signal?.aborted) return done(offline);
    const waiting: Waiting = { id: (number += 1), question, body, signal, done };
    signal?.addEventListener("abort", () => drop(waiting), { once: true });
    queue.push(waiting);
    if (running?.signal?.aborted) stopRunning();
    next();
  });
}

/** A question that nobody waits for any more. One that is being worked out is only stopped if others wait. */
function drop(waiting: Waiting): void {
  const place = queue.indexOf(waiting);
  if (place >= 0) {
    queue.splice(place, 1);
    waiting.done(offline);
  } else if (running === waiting && queue.length > 0) {
    stopRunning();
    next();
  }
}

function stopRunning(): void {
  // What the page itself works out cannot be stopped.
  if (onPage || !worker) return;
  worker.terminate();
  worker = null;
  const old = running;
  running = null;
  old?.done(offline);
}

function finish(result: Said): void {
  const done = running?.done;
  running = null;
  done?.(result);
  next();
}

function next(): void {
  if (running) return;
  const waiting = queue.shift();
  if (!waiting) return;
  running = waiting;
  if (!onPage && !worker) worker = startWorker();
  if (worker) worker.postMessage({ id: waiting.id, question: waiting.question, body: waiting.body });
  else void answerHere(waiting);
}

function startWorker(): Worker | null {
  let made: Worker;
  try {
    made = new Worker(file);
  } catch {
    onPage = true;
    return null;
  }
  made.addEventListener("message", ({ data }: MessageEvent<{ id: number; result: Said }>) => {
    if (made !== worker || data.id !== running?.id) return;
    proven = true;
    finish(data.result);
  });
  const broke = (event: Event) => {
    event.preventDefault();
    if (made !== worker) return;
    made.terminate();
    worker = null;
    if (proven) finish(offline);
    else if (running) {
      // It never ran: the same question is answered on the page.
      onPage = true;
      void answerHere(running);
    }
  };
  made.addEventListener("error", broke);
  made.addEventListener("messageerror", broke);
  return made;
}

function load(): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = file;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      loading = null;
      reject(new Error("the engine could not be loaded"));
    };
    document.head.append(script);
  });
  return loading;
}

async function answerHere(waiting: Waiting): Promise<void> {
  let result = offline;
  try {
    await load();
    // Each question in a task of its own, with time to draw that the page is working.
    await new Promise((resolve) => setTimeout(resolve, 20));
    if (waiting.signal?.aborted) return finish(offline);
    result = window.rainproofEngine?.answer(waiting.question, waiting.body) ?? offline;
  } catch (error) {
    console.error(error);
  }
  finish(result);
}
