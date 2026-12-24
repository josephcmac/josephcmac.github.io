/** The plans that this browser keeps, one in each key of `localStorage`, with the codes of mistakes of the original's
 * `App/Files.lean`. A file is named as there: the letters of the plan's name, and a random number. */

import type { Kept, Result, Shelf } from "./api.ts";
import { ask } from "./engine-client.ts";

const prefix = "rainproof:plan:";

/** What is kept of a plan. `version` changes when the plan does, and `changed` puts the newest first. */
type Stored = { version: string; day: string; changed: number; saved: unknown };

const good = <A>(answer: A): Result<A> => ({ ok: true, answer });
const refuse = <A>(code: string): Result<A> => ({ ok: false, problem: { code, place: "file", found: "" } });

/** The browser's storage, or `null` if it is not there at all. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Whether anything can be kept here. */
function keeps(store: Storage | null): boolean {
  if (!store) return false;
  try {
    store.setItem("rainproof:probe", "1");
    store.removeItem("rainproof:probe");
    return true;
  } catch {
    return false;
  }
}

const isFile = (file: string): boolean => /^[a-z0-9-]{1,60}$/.test(file);

/** The letters and digits of a name, so that the user can recognise the file. */
export function stemOf(name: string): string {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .split("-")
    .filter(Boolean);
  return parts.join("-").slice(0, 30) || "plan";
}

/** A number that changes when a plan does: FNV-1a of its text. */
function versionOf(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (let n = 0; n < text.length; n++) hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(n))) * 0x100000001b3n);
  return String(hash);
}

/** What is stored under a file, `undefined` if it is damaged, or `null` if there is nothing. */
function stored(store: Storage, file: string): Stored | null | undefined {
  const text = store.getItem(prefix + file);
  if (text === null) return null;
  try {
    const found = JSON.parse(text) as Stored;
    return typeof found?.version === "string" && typeof found.saved === "object" && found.saved ? found : undefined;
  } catch {
    return undefined;
  }
}

const nameIn = (saved: unknown): string => {
  const name = (saved as { name?: unknown } | null)?.name;
  return typeof name === "string" ? name : "";
};

/** Every plan, the newest first. `kept` is false if nothing can be kept. */
export async function files(): Promise<Result<Shelf & { kept: boolean }>> {
  const store = storage();
  const found: { file: string; stored: Stored | undefined }[] = [];
  try {
    for (let n = 0; store && n < store.length; n++) {
      const key = store.key(n);
      if (!key?.startsWith(prefix) || !isFile(key.slice(prefix.length))) continue;
      const file = key.slice(prefix.length);
      found.push({ file, stored: stored(store, file) ?? undefined });
    }
  } catch {
    return good({ files: [], kept: false });
  }
  found.sort((a, b) => (b.stored?.changed ?? 0) - (a.stored?.changed ?? 0));
  const list = await Promise.all(
    found.map(async ({ file, stored }) => {
      const complete = stored ? await ask("complete", JSON.stringify(stored.saved)) : null;
      return {
        file,
        name: nameIn(stored?.saved),
        day: stored?.day ?? "",
        complete: complete?.ok ? (complete.answer as { complete: boolean }).complete : false,
      };
    }),
  );
  return good({ files: list, kept: list.length > 0 || keeps(store) });
}

export async function openFile(file: string): Promise<Result<Kept & { saved: unknown }>> {
  const store = storage();
  const found = store && isFile(file) ? stored(store, file) : null;
  if (found === null) return refuse("no-such-file");
  if (found === undefined) return refuse("damaged");
  return good({ file, version: found.version, saved: found.saved });
}

/** Saves a plan, finished or not. A plan that something else has changed since it was opened is left alone. */
export async function saveFile(saved: object, kept: Kept | null, today: string): Promise<Result<Kept>> {
  const store = storage();
  if (!store) return refuse("cannot-save");
  try {
    let file = kept?.file;
    if (file === undefined) {
      const digits = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => b.toString(16).padStart(2, "0"));
      file = `${stemOf(nameIn(saved))}-${digits.join("")}`;
    }
    if (!isFile(file)) return refuse("no-such-file");
    const old = stored(store, file);
    if ((old?.version ?? null) !== (kept?.version ?? null)) return refuse("changed-elsewhere");
    const version = versionOf(JSON.stringify(saved));
    store.setItem(prefix + file, JSON.stringify({ version, day: today, changed: Date.now(), saved } satisfies Stored));
    return good({ file, version });
  } catch {
    return refuse("cannot-save");
  }
}

export async function deleteFile(file: string): Promise<Result<object>> {
  const store = storage();
  try {
    if (!store || !isFile(file) || store.getItem(prefix + file) === null) return refuse("no-such-file");
    store.removeItem(prefix + file);
    return good({});
  } catch {
    return refuse("cannot-save");
  }
}
