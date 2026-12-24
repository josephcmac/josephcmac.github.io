import type words from "./text.en.json";
import {
  type Item,
  type Next,
  type Plan,
  type Stretch,
  type Work,
  emptyPlan,
  monthsOn,
  newWork,
} from "./plan.ts";

/** Plans to start from. Every number is invented and round, and the user puts in their own. The
 * dates count from the day on which the plan is made. */

export const templateNames = ["student", "freelancer", "family", "abroad", "debts"] as const;
export type TemplateName = (typeof templateNames)[number];

type Words = (typeof words)["templates"];
type Branch = [label: string, tree: Stretch, weight?: number];

export function template(name: TemplateName, all: Words, today: string): Work {
  const text = all[name] as Record<string, string>;
  const t = (word: string): string => text[word] ?? word;
  const on = (months: number, date?: number) => monthsOn(today, months, date);
  const fromHere = { source: all.source, sourceDay: today };

  let ids = 0;
  const item = (kind: string, what: string, day: string, fields: Partial<Item>): Item => ({
    kind,
    what: t(what),
    ...fromHere,
    day,
    ...(fields as Record<string, string | number>),
  });
  const then = (items: Item[], next: Next = { kind: "stop" }): Stretch => ({ kind: "step", items, next });
  const choice = (what: string, day: string, options: Branch[]): Next => ({
    kind: "choice",
    id: ++ids,
    day,
    what: t(what),
    options: options.map(([label, tree]) => ({ label: t(label), tree })),
  });
  const event = (what: string, day: string, outcomes: Branch[]): Next => ({
    kind: "event",
    id: ++ids,
    day,
    what: t(what),
    outcomes: outcomes.map(([label, tree, weight = 1]) => ({ label: t(label), weight, tree })),
  });
  const time = (what: string, use: string, perWeek: string, day: string, until: string, place = "") =>
    item("time", what, day, { use, perWeek, until, place });
  /** A debt that the user has already: a loan that brings in nothing any more. */
  const debt = (what: string, id: number, amount: string, yearlyPercent: string, payments: number) =>
    item("loan", what, today, {
      id,
      amount,
      setUpFee: amount,
      yearlyPercent,
      payments,
      first: on(1, 5),
    });
  const plan = (stop: string, opening: string, tree: Stretch, more: Partial<Plan> = {}): Plan => ({
    ...emptyPlan(today, stop, "EUR"),
    opening,
    tree,
    ...more,
  });
  const weekly = (what: string, use: string, atLeast: boolean, perWeek: string) => ({
    kind: "weekly",
    what: t(what),
    use,
    atLeast,
    perWeek,
  });

  switch (name) {
    case "student": {
      const stop = on(10);
      const grant = () =>
        event("grant", on(3, 1), [
          ["grantYes", then([item("income", "grantMoney", on(3, 15), { amount: "1200" })]), 2],
          ["grantNo", then([]), 1],
        ]);
      return {
        ...newWork(
          plan(
            stop,
            "1500",
            then(
              [
                item("bill", "room", on(1, 1), { until: stop, amount: "420" }),
                item("bill", "food", on(1, 1), { until: stop, amount: "260" }),
                item("income", "family", on(1, 1), { until: stop, amount: "450" }),
                time("study", "study", "35", today, stop),
              ],
              choice("pay", on(1, 15), [
                [
                  "job",
                  then(
                    [
                      item("income", "wages", on(2, 1), { until: stop, amount: "400" }),
                      time("job", "paid-work", "12", on(1, 15), stop),
                    ],
                    grant(),
                  ),
                ],
                [
                  "loan",
                  then(
                    [
                      item("loan", "loan", on(1, 15), {
                        id: 1,
                        amount: "2000",
                        yearlyPercent: "4",
                        payments: 36,
                        first: on(9, 15),
                      }),
                    ],
                    grant(),
                  ),
                ],
                ["neither", then([], grant())],
              ]),
            ),
            { rules: [weekly("mostWork", "paid-work", false, "15")] },
          ),
          t("name"),
        ),
        wishes: [{ ...weekly("noWork", "paid-work", false, "0"), worth: "300" }],
      };
    }
    case "freelancer": {
      const stop = on(12);
      return newWork(
        plan(
          stop,
          "6500",
          then(
            [
              item("bill", "living", on(1, 1), { until: stop, amount: "1400" }),
              item("bill", "insurance", on(1, 1), { until: stop, amount: "320" }),
              item("income", "client", on(1, 15), {
                until: on(3, 15),
                amount: "2200",
                taxPercent: "20",
              }),
              time("clientWork", "paid-work", "30", today, on(3, 15)),
            ],
            event("renews", on(4, 1), [
              [
                "renewsYes",
                then([
                  item("income", "client", on(4, 15), { until: stop, amount: "2200", taxPercent: "20" }),
                  time("clientWork", "paid-work", "30", on(4, 1), stop),
                ]),
                3,
              ],
              [
                "renewsNo",
                then(
                  [],
                  choice("whatThen", on(4, 15), [
                    [
                      "partTime",
                      then([
                        item("income", "wages", on(5, 28), { until: stop, amount: "1500" }),
                        time("partTime", "paid-work", "25", on(5, 1), stop),
                      ]),
                    ],
                    [
                      "look",
                      then(
                        [time("looking", "paid-work", "20", on(4, 15), on(7, 1))],
                        event("newClient", on(7, 1), [
                          [
                            "newYes",
                            then([
                              item("income", "newClientPays", on(7, 15), {
                                until: stop,
                                amount: "2600",
                                taxPercent: "20",
                              }),
                              time("clientWork", "paid-work", "35", on(7, 1), stop),
                            ]),
                          ],
                          ["newNo", then([])],
                        ]),
                      ),
                    ],
                  ]),
                ),
                2,
              ],
            ]),
          ),
        ),
        t("name"),
      );
    }
    case "family": {
      const stop = on(12);
      const second = (from: number) =>
        item("income", "second", on(from, 28), { until: stop, amount: "1650" });
      const job = () =>
        event("jobLost", on(4, 1), [
          ["jobKept", then([second(4)]), 9],
          ["jobGone", then([item("income", "benefit", on(5, 10), { until: stop, amount: "990" })]), 1],
        ]);
      return {
        ...newWork(
          plan(
            stop,
            "6500",
            then(
              [
                debt("mortgage", 1, "165000", "3.1", 264),
                item("bill", "household", on(1, 1), { until: stop, amount: "1450" }),
                item("bill", "energy", on(1, 1), { until: stop, amount: "390" }),
                item("bill", "childcare", on(1, 1), { until: stop, amount: "480" }),
                item("income", "first", on(1, 28), { until: stop, amount: "2150" }),
                item("income", "second", on(1, 28), { until: on(3, 28), amount: "1650" }),
              ],
              choice("car", on(2, 1), [
                [
                  "keepCar",
                  then([item("bill", "carCosts", on(2, 10), { until: stop, amount: "210" })], job()),
                ],
                ["sellCar", then([item("income", "carSale", on(2, 20), { amount: "4200" })], job())],
              ]),
            ),
          ),
          t("name"),
        ),
        ranges: [{ rate: "loan", loan: 1, low: "2.5", high: "4.5" }],
      };
    }
    case "abroad": {
      const stop = on(12);
      const pounds = { currency: "GBP" };
      const work = (from: number) => [
        item("income", "wagesThere", on(from, 28), { until: stop, amount: "2900", ...pounds }),
        time("workThere", "paid-work", "38", on(from, 1), stop),
      ];
      return {
        ...newWork(
          plan(
            stop,
            "8500",
            then(
              [
                item("bill", "rent", on(1, 1), { until: on(2, 1), amount: "750" }),
                item("bill", "living", on(1, 1), { until: on(2, 1), amount: "600" }),
                item("income", "wages", on(1, 28), { until: on(2, 28), amount: "1950" }),
                time("work", "paid-work", "38", today, on(2, 28)),
              ],
              choice("move", on(3, 1), [
                [
                  "stay",
                  then([
                    item("bill", "rent", on(3, 1), { until: stop, amount: "750" }),
                    item("bill", "living", on(3, 1), { until: stop, amount: "600" }),
                    item("income", "wages", on(3, 28), { until: stop, amount: "1950" }),
                    time("work", "paid-work", "38", on(3, 1), stop),
                  ]),
                ],
                [
                  "go",
                  then(
                    [
                      item("bill", "moving", on(3, 5), { amount: "2400" }),
                      item("bill", "rentThere", on(3, 10), { until: stop, amount: "950", ...pounds }),
                      item("bill", "livingThere", on(3, 10), { until: stop, amount: "500", ...pounds }),
                      time("there", "living", "7", on(3, 5), stop, t("place")),
                    ],
                    event("findWork", on(4, 1), [
                      ["soon", then(work(4)), 2],
                      ["later", then(work(6)), 1],
                    ]),
                  ),
                ],
              ]),
            ),
            { quotes: [{ currency: "GBP", units: "0.86", feePercent: "1", ...fromHere }] },
          ),
          t("name"),
        ),
        ranges: [{ rate: "exchange", currency: "GBP", low: "0.80", high: "0.92" }],
      };
    }
    case "debts": {
      const stop = on(24);
      const breaks = () =>
        event("breaks", on(6, 1), [
          ["breaksNo", then([]), 3],
          ["breaksYes", then([item("bill", "repair", on(6, 10), { amount: "1500" })]), 1],
        ]);
      const repay = (loan: number, what: string) =>
        item("repay-early", what, on(1, 20), { loan });
      return newWork(
        plan(
          stop,
          "2600",
          then(
            [
              debt("card", 1, "3200", "21", 24),
              debt("carLoan", 2, "4800", "8", 30),
              item("bill", "living", on(1, 1), { until: stop, amount: "1480" }),
              item("income", "wages", on(1, 28), { until: stop, amount: "1950" }),
            ],
            choice("how", on(1, 15), [
              ["carryOn", then([], breaks())],
              [
                "oneLoan",
                then(
                  [
                    item("loan", "newLoan", on(1, 16), {
                      id: 3,
                      amount: "8000",
                      setUpFee: "120",
                      yearlyPercent: "7",
                      payments: 48,
                      first: on(2, 16),
                    }),
                    repay(1, "cardOff"),
                    repay(2, "carLoanOff"),
                  ],
                  breaks(),
                ),
              ],
              [
                "sellCar",
                then(
                  [item("income", "carSale", on(1, 18), { amount: "5200" }), repay(2, "carLoanOff")],
                  breaks(),
                ),
              ],
            ]),
          ),
        ),
        t("name"),
      );
    }
  }
}
