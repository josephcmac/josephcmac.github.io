import type { Fix } from "./api.ts";
import {
  type Stretch,
  type Work,
  changeItem,
  changePlan,
  everyStretch,
  pick,
  removeBranches,
} from "./plan.ts";

/** The labels of the options of a choice. */
export function optionsOf(tree: Stretch, choice: number): string[] {
  let labels: string[] = [];
  everyStretch(tree, ({ next }) => {
    if (next.kind === "choice" && next.id === choice) labels = next.options.map((o) => o.label);
  });
  return labels;
}

/** Makes the change that a fix describes. */
export function applyFix(work: Work, fix: Fix): Work {
  switch (fix.kind) {
    case "add-money":
      return changePlan(work, { opening: fix.opening });
    case "pick":
      return pick(work, fix.choice, fix.option);
    case "drop": {
      let changed = work;
      everyStretch(work.plan.tree, ({ next }, turns) => {
        if (next.kind === "choice" && next.id === fix.choice) {
          changed = removeBranches(work, turns, fix.options);
        }
      });
      return changed;
    }
    case "move": {
      const { day, until } = fix;
      return changeItem(work, fix.turns, fix.item, until === null ? { day } : { day, until });
    }
  }
}
