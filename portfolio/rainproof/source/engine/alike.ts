/**
 * Choices that look alike.
 *
 * Sometimes the user has to pick without knowing how things stand. Several choices then have one *look*, and what the
 * user picks at one of them, they pick at all of them. In the words of decision processes, the process is only
 * partially observable. The checks try every way to pick at the looks that several open choices share, as in
 * `Rainproof/Check/Alike.lean`. After that each open choice has a look of its own, and `search.ts` can be used.
 */

import type { Branch } from "./branch.ts";
import { type Saved, settledOf } from "./saved.ts";
import { type Best, type Join, type Shape, type Worth, beats, bestOf, fill, search, shapeOf } from "./search.ts";
import { type Picks, type Settled, choicesOf, wayAt } from "./tree.ts";

/** What each choice looks like to the user: the number of the first choice of its group. */
export type Looks = (choice: number) => number;

export function looksOf(groups: Saved["alike"]): Looks {
  const looks = new Map<number, number>();
  for (const group of groups) for (const id of group) if (!looks.has(id)) looks.set(id, group[0]!);
  return (id) => looks.get(id) ?? id;
}

/** What is settled at each choice, when `settled` says what is settled for each look. */
export const seeing = (settled: Settled, looks: Looks, choices: readonly number[]): Settled => {
  const seen = new Map<number, number>();
  for (const id of choices) {
    const n = settled.get(looks(id));
    if (n !== undefined) seen.set(id, n);
  }
  return seen;
};

/** The choices that the user can still come to, each with the number of its last option. */
function ahead(shape: Shape, settled: Settled): { id: number; last: number }[] {
  if (shape.kind === "end") return [];
  if (shape.kind === "event") return shape.ways.flatMap((way) => ahead(way.shape, settled));
  const here = { id: shape.id, last: shape.ways.length - 1 };
  const n = settled.get(shape.id);
  const after =
    n === undefined
      ? shape.ways.flatMap((way) => ahead(way.shape, settled))
      : ahead(wayAt(shape.ways, n).shape, settled);
  return [here, ...after];
}

/** The most branches that are gone through for one check of a plan in which choices look alike. */
export const mostBranches = 10_000;

/** A saved plan with what its groups of alike choices mean for the checks. */
export class Alike {
  readonly shape: Shape;
  readonly settled: Settled;
  readonly looks: Looks;
  readonly #groups: Saved["alike"];
  readonly #choices: readonly number[];
  #tries: Settled[] | undefined;
  #work: number | null | undefined;

  constructor(saved: Saved, shape: Shape = shapeOf(saved.plan)) {
    this.shape = shape;
    this.settled = settledOf(saved);
    this.looks = looksOf(saved.alike);
    this.#groups = saved.alike;
    this.#choices = choicesOf(saved.plan.tree);
  }

  /** Whether the user marked any choices as alike. */
  get any(): boolean {
    return this.#groups.length > 0;
  }

  /** Those of some choices that look like another one of them. */
  tiedAmong(choices: readonly number[]): number[] {
    return this.#groups
      .map((group) => group.filter((id) => choices.includes(id)))
      .filter((group) => group.length > 1)
      .flat();
  }

  /** The open choices that the user can still come to and that look like another one of these. Without any, the user
   * can do what is right at each choice by itself. */
  get tied(): number[] {
    return this.tiedAmong(
      ahead(this.shape, this.settled)
        .map((x) => x.id)
        .filter((id) => !this.settled.has(id)),
    );
  }

  /** The open choices that look like another one, whether or not the user can still come to them. */
  get tiedAnywhere(): number[] {
    return this.tiedAmong(this.#choices.filter((id) => !this.settled.has(id)));
  }

  /** What is settled at each choice, for a way to settle the looks. */
  seen(settled: Settled): Settled {
    return seeing(settled, this.looks, this.#choices);
  }

  /** The choices ahead that have this look. */
  #sharing(settled: Settled, look: number): { id: number; last: number }[] {
    return ahead(this.shape, this.seen(settled)).filter((x) => this.looks(x.id) === look);
  }

  /** The looks of all choices, or only of those that are in a group, each once and from left to right. */
  #allLooks(grouped: boolean): number[] {
    const shared = new Set(this.#groups.flat().map(this.looks));
    return [...new Set(this.#choices.map(this.looks))].filter((look) => !grouped || shared.has(look));
  }

  /** How many branches the checks go through to try every way to pick, or `null` if there are too many. Without open
   * choices that look alike, there is nothing to try. */
  get work(): number | null {
    if (this.#work === undefined) {
      const looks = this.#allLooks(true);
      const count = (n: number, settled: Settled, found: number): number => {
        const look = looks[n];
        if (look === undefined) return found + countOpen(this.shape, this.seen(settled));
        const sharing = this.#sharing(settled, look);
        if (settled.has(look) || sharing.length < 2) return count(n + 1, settled, found);
        const last = Math.max(...sharing.map((x) => x.last));
        for (let k = 0; k <= last && found <= mostBranches; k += 1) {
          found = count(n + 1, new Map(settled).set(look, k), found);
        }
        return found;
      };
      const all = this.tied.length === 0 ? 0 : count(0, this.settled, 0);
      this.#work = all > mostBranches ? null : all;
    }
    return this.#work;
  }

  /** What the user may settle, so that no two choices that they can still come to share an open look. */
  get tries(): Settled[] {
    if (!this.#tries) {
      const looks = this.#allLooks(true);
      const all: Settled[] = [];
      const go = (n: number, settled: Settled): void => {
        const look = looks[n];
        if (look === undefined) {
          all.push(settled);
          return;
        }
        const sharing = this.#sharing(settled, look);
        if (settled.has(look) || sharing.length < 2) {
          go(n + 1, settled);
          return;
        }
        const last = Math.max(...sharing.map((x) => x.last));
        for (let k = 0; k <= last; k += 1) go(n + 1, new Map(settled).set(look, k));
      };
      go(0, this.settled);
      this.#tries = all;
    }
    return this.#tries;
  }

  /** The highest value that the right choices reach, picking the same at choices that look alike, and the first way to
   * settle the looks that reaches it. */
  search(value: (b: Branch) => bigint): { value: bigint; settled: Settled } {
    let best: { value: bigint; settled: Settled } | null = null;
    for (const settled of this.tries) {
      const here = search(this.shape, "right", this.seen(settled), value).value;
      if (best === null || here > best.value) best = { value: here, settled };
    }
    return best!;
  }

  /** The best way to choose for a goal, or `null` if none is allowed. It says what to pick at each choice. */
  best(join: Join, worth: Worth): Picks | null {
    let found: { best: Best; settled: Settled } | null = null;
    // From the last try to the first, so that the earlier of two equal ones is kept.
    for (const settled of [...this.tries].reverse()) {
      const best = bestOf(this.shape, join, this.seen(settled), worth);
      if (best && (found === null || beats(best, found.best))) found = { best, settled };
    }
    if (!found) return null;
    const { best, settled } = found;
    const picks = fill(best.picks, this.seen(settled));
    const byLook = (look: number): number => {
      const known = settled.get(look);
      if (known !== undefined) return known;
      const first = this.#sharing(settled, look)[0];
      return first ? picks(first.id) : 0;
    };
    const kept = new Map<number, number>();
    return (id) => {
      const look = this.looks(id);
      if (!kept.has(look)) kept.set(look, byLook(look));
      return kept.get(look)!;
    };
  }
}

/** How many branches can still be reached. */
function countOpen(shape: Shape, settled: Settled): number {
  if (shape.kind === "end") return 1;
  const n = shape.kind === "choice" ? settled.get(shape.id) : undefined;
  if (n !== undefined) return countOpen(wayAt(shape.ways, n).shape, settled);
  return shape.ways.reduce((all, way) => all + countOpen(way.shape, settled), 0);
}

/** Said while an open choice looks like another one. */
export type AlikeAnswer = { branches: number | null; most: number } | null;

export const alikeAnswer = (a: Alike): AlikeAnswer =>
  a.tied.length === 0 ? null : { branches: a.work, most: mostBranches };
