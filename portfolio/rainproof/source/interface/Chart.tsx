import { type KeyboardEvent, type PointerEvent, useEffect, useMemo, useState } from "react";
import type { Along, Point, Run } from "./api";
import { type Plan, hasOverdraft, isLeast } from "./plan";
import { amountOf, dayNumber, dayText, decimalsOf, monthStarts, roundSteps, solid, units } from "./scale";
import { fill, locale, longDay, money, shortDay, text, today, wholeNumber } from "./text";

const height = 260;
const margin = { top: 20, right: 16, bottom: 28 };
const month = new Intl.DateTimeFormat(locale, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** What the user can show or hide. */
const parts = ["band", "runs", "middle", "average", "interval", "branch", "floor"] as const;
type Part = (typeof parts)[number];
const memory = "rainproof-chart-hidden";

/** The simple start: the worst and best branch, the average and the limit. The random runs are for later. */
const simple: ReadonlySet<Part> = new Set(["runs", "middle", "interval"]);

/** What was hidden the last time. A first visit gets the simple start, and so does a browser that refuses to
 * remember. A choice that was stored is kept, even an empty one. */
function remembered(): ReadonlySet<Part> {
  try {
    const old = localStorage.getItem(memory);
    if (old === null) return simple;
    const kept = old.split(" ");
    return new Set(parts.filter((p) => kept.includes(p)));
  } catch {
    return simple;
  }
}

/** The point that holds on a day. */
const holding = (points: Point[], day: string): Point | undefined =>
  points.findLast((p) => p.day <= day);

/** "€10 to €20", or one amount if both are the same. */
const range = ({ least, most }: Point, home: string): string =>
  least === most
    ? money(least, home)
    : fill(text.chart.fromTo, { low: money(least, home), high: money(most, home) });

/** Money over time: the band between the worst and the best branch, and one branch if one is
 * selected. Money changes in steps, so the lines do too. */
export function Chart({
  plan,
  floor: least,
  band,
  runs,
  middle,
  average,
  interval,
  along,
  shown,
  stale,
}: {
  plan: Plan;
  /** The least that the user wants to keep. */
  floor: string;
  band: Point[] | null;
  runs: Run[];
  middle: Point[];
  average: Point[];
  interval: Point[];
  along: Along | null;
  /** The branch is one that "Show me" points at. */
  shown: boolean;
  stale: boolean;
}) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(720);
  const [at, setAt] = useState<string | null>(null);
  const [spoken, setSpoken] = useState(false);
  useEffect(() => {
    if (!box) return;
    const watch = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    watch.observe(box);
    return () => watch.disconnect();
  }, [box]);

  const [hidden, setHidden] = useState(remembered);
  useEffect(() => {
    try {
      localStorage.setItem(memory, [...hidden].join(" "));
    } catch {
      // Then it is forgotten when the page closes.
    }
  }, [hidden]);
  const toggle = (part: Part) =>
    setHidden((old) => new Set(parts.filter((p) => old.has(p) !== (p === part))));
  // "Show me" points at a branch, so that branch has to be seen.
  useEffect(() => {
    if (shown) setHidden((old) => new Set(parts.filter((p) => p !== "branch" && old.has(p))));
  }, [shown]);

  const { home } = plan;
  const overdraft = hasOverdraft(plan);
  const one = band?.every((p) => p.least === p.most) ?? false;
  /** More than one thing can happen. If not, there is one line, and nothing to choose from. */
  const many = runs.length > 1;
  const sees = (part: Part) => one || !many || !hidden.has(part);
  const line = sees("branch") ? along : null;
  /** Every day on which something changes, in the band or along the branch. */
  const days = useMemo(
    () => [
        ...new Set(
          [...(band ?? []), ...(many ? [...middle, ...average, ...interval] : []), ...(along?.points ?? [])].map((p) => p.day),
        ),
      ].sort(),
    [band, many, middle, average, interval, along],
  );

  const drawing = useMemo(() => {
    const first = band?.[0];
    if (!band || !first) return null;
    const { start, stop } = plan;
    const decimals = decimalsOf(first.least);
    const value = (amount: string) => units(amount, decimals);
    const floor = value(least);
    const all = [
      ...(sees("band") ? band : []),
      ...(many && sees("runs") ? runs.flatMap((r) => r.points) : []),
      ...(many && sees("middle") ? middle : []),
      ...(many && sees("average") ? average : []),
      ...(many && sees("interval") ? interval : []),
      ...(line?.points ?? []),
    ].flatMap((p) => [value(p.least), value(p.most)]);
    const bottom = [0n, ...(sees("floor") ? [floor] : []), ...all].reduce((a, b) => (a < b ? a : b));
    const top = [0n, ...(sees("floor") ? [floor] : []), ...all].reduce((a, b) => (a > b ? a : b));
    const steps = roundSteps(bottom, top > bottom ? top : bottom + 10n ** BigInt(decimals), 4);
    const [low = 0n, high = 1n] = [steps[0], steps.at(-1)];
    const labels = steps.map((v) => money(amountOf(v, decimals), home));
    // Room for the longest amount beside the lines: the sign of a currency may come after it.
    const left = Math.max(56, Math.ceil(Math.max(...labels.map((l) => l.length)) * 6.8) + 14);
    const inner = {
      width: width - left - margin.right,
      height: height - margin.top - margin.bottom,
    };
    const [from, to] = [dayNumber(start), dayNumber(stop) + 1];
    const x = (n: number) => left + ((n - from) / (to - from)) * inner.width;
    // The share of the height, in millionths, is still exact. Only the position is not.
    const y = (v: bigint) =>
      margin.top + inner.height * (1 - Number(((v - low) * 1_000_000n) / (high - low)) / 1_000_000);
    const stairs = (points: Point[], side: "least" | "most"): [number, number][] =>
      points.flatMap((p, n) => {
        const next = points[n + 1];
        const level = y(value(p[side]));
        return [
          [x(dayNumber(p.day)), level],
          [x(next ? dayNumber(next.day) : to), level],
        ] as [number, number][];
      });
    const path = (corners: [number, number][]) =>
      corners.map(([a, b], n) => `${n ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("");
    const between = (points: Point[]) =>
      `${path([...stairs(points, "most"), ...stairs(points, "least").toReversed()])}Z`;
    const [lower, upper] = [stairs(band, "least"), stairs(band, "most")];
    return {
      from, to, x, y, value, left,
      steps: steps.map((v, n) => ({ y: y(v), label: labels[n] ?? "" })),
      months: monthStarts(start, stop, Math.max(2, Math.floor(inner.width / 84))),
      area: between(band),
      middle: many && sees("middle") ? between(middle) : null,
      middleEdges: (many && sees("middle") ? (["least", "most"] as const) : []).map((side) =>
        path(stairs(middle, side)),
      ),
      interval: many && sees("interval") ? between(interval) : null,
      lower: path(lower),
      upper: path(upper),
      // One run says no more than the line that is there already.
      runs: (many && sees("runs") ? runs : []).map((r) => ({
        d: path(stairs(r.points, "least")),
        opacity: solid(r.times),
      })),
      average: many && sees("average") ? path(stairs(average, "least")) : null,
      branch: line && path(stairs(line.points, "least")),
      floor: y(floor),
    };
  }, [plan, least, band, runs, middle, average, interval, line, width, home, hidden, one, many]);

  if (!band || !drawing) {
    return (
      <section className="panel chart" aria-labelledby="chart-title">
        <h2 id="chart-title">{text.chart.title}</h2>
        <p className="soft">{text.chart.empty}</p>
      </section>
    );
  }
  const { from, to, x, y, value, left } = drawing;
  const likely = drawing.runs.length > 0;
  const total = runs.reduce((sum, r) => sum + r.times, 0);
  const now = today();
  const showToday = plan.start <= now && now <= plan.stop;
  const failure = line?.failure;
  const failed = failure && holding(line.points, failure.day);

  const point = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (event.clientX - box.left - left) / (width - left - margin.right);
    const n = Math.floor(from + share * (to - from));
    setSpoken(false);
    setAt(dayText(Math.min(Math.max(n, from), to - 1)));
  };
  const step = (event: KeyboardEvent) => {
    const place = at === null ? -1 : days.findLastIndex((d) => d <= at);
    const next = {
      ArrowRight: Math.min(place + 1, days.length - 1),
      ArrowLeft: Math.max(place - 1, 0),
      Home: 0,
      End: days.length - 1,
    }[event.key];
    if (event.key === "Escape") setAt(null);
    if (next === undefined) return;
    event.preventDefault();
    setSpoken(true);
    setAt(days[next] ?? null);
  };

  const [here, mine] = at ? [holding(band, at), line && holding(line.points, at)] : [];
  const reading: [string, string, string][] = [];
  if (here && !one && sees("band")) {
    reading.push(["most", text.chart.most, money(here.most, home)]);
    reading.push(["least", text.chart.least, money(here.least, home)]);
  } else if (here && one) reading.push(["least", text.chart.one, money(here.least, home)]);
  const mean = at && many && sees("average") ? holding(average, at) : undefined;
  // Between the best and the worst, as on the chart.
  if (mean) reading.splice(1, 0, ["average", text.chart.average, money(mean.least, home)]);
  const usual = at && many && sees("middle") ? holding(middle, at) : undefined;
  if (usual) reading.push(["middle", text.chart.middleShort, range(usual, home)]);
  const sure = at && many && sees("interval") ? holding(interval, at) : undefined;
  if (sure) {
    reading.push(["interval", text.chart.intervalShort, range(sure, home)]);
  }
  if (mine) reading.push(["branch", text.chart.thisBranch, money(mine.least, home)]);
  const legend: { part: Part; name: string }[] = [
    { part: "band", name: one ? text.chart.one : text.chart.band },
    ...(many
      ? [
          { part: "runs" as const, name: text.chart.runs },
          { part: "middle" as const, name: text.chart.middle },
          { part: "average" as const, name: text.chart.average },
          { part: "interval" as const, name: text.chart.interval },
        ]
      : []),
    ...(along
      ? [{ part: "branch" as const, name: shown ? text.chart.lineShown : text.chart.line }]
      : []),
    {
      part: "floor",
      name: isLeast(least) ? text.chart.nothingLeft : fill(text.chart.floor, { amount: money(least, home) }),
    },
  ];
  const cross = at ? x(dayNumber(at) + 0.5) : 0;

  return (
    <section className={`panel chart${stale ? " stale" : ""}${many ? " many" : ""}`} aria-labelledby="chart-title">
      <h2 id="chart-title">{text.chart.title}</h2>
      {/* Only the parts that are shown now. The boxes to choose them are under the plot. */}
      <ul className="legend">
        {legend.filter(({ part }) => sees(part)).map(({ part, name }) => (
          <li key={part}>
            <span className={`swatch ${part}`} aria-hidden="true" />
            {name}
          </li>
        ))}
      </ul>
      {overdraft && <p className="soft">{text.chart.overdraft}</p>}
      <div
        className="plot"
        // Time runs from left to right in every language.
        dir="ltr"
        ref={setBox}
        role="group"
        // The keyboard reads out the same values that the pointer does.
        tabIndex={0}
        aria-label={fill(text.chart.help, { start: longDay(plan.start), stop: longDay(plan.stop) })}
        onKeyDown={step}
        onBlur={() => setAt(null)}
      >
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          aria-hidden="true"
          onPointerMove={point}
          onPointerDown={point}
          onPointerLeave={() => setAt(null)}
        >
          {drawing.steps.map((s) => (
            <g key={s.label}>
              <line className="grid" x1={left} x2={width - margin.right} y1={s.y} y2={s.y} />
              <text x={left - 8} y={s.y} dy="0.32em" textAnchor="end">
                {s.label}
              </text>
            </g>
          ))}
          {drawing.months.map((day) => (
            <g key={day}>
              <line
                className="tick"
                x1={x(dayNumber(day))}
                x2={x(dayNumber(day))}
                y1={height - margin.bottom}
                y2={height - margin.bottom + 5}
              />
              <text x={x(dayNumber(day)) + 3} y={height - 8}>
                {month.format(new Date(`${day}T00:00:00Z`))}
              </text>
            </g>
          ))}
          {sees("band") && <path className="area" d={drawing.area} />}
          {drawing.middle && <path className="middle" d={drawing.middle} />}
          <g className="runs">
            {drawing.runs.map((r, n) => (
              <path key={n} d={r.d} opacity={r.opacity} />
            ))}
          </g>
          {sees("floor") && (
            <line
              className="floor"
              x1={left}
              x2={width - margin.right}
              y1={drawing.floor}
              y2={drawing.floor}
            />
          )}
          {sees("band") && (
            <>
              <path className="edge" d={drawing.lower} />
              <path className="edge" d={drawing.upper} />
            </>
          )}
          {drawing.middleEdges.map((d, n) => (
            <path key={n} className="middle-edge" d={d} />
          ))}
          {drawing.interval && <path className="interval" d={drawing.interval} />}
          {drawing.average && (
            <>
              {!drawing.interval && <path className="halo" d={drawing.average} />}
              <path className="average" d={drawing.average} />
            </>
          )}
          {drawing.branch && <path className="branch" d={drawing.branch} />}
          {many && legend.every(({ part }) => hidden.has(part)) && (
            <text className="empty" x={(left + width - margin.right) / 2} y={height / 2}>
              {text.chart.nothing}
            </text>
          )}
          {showToday && (
            <g className="today">
              <line
                x1={x(dayNumber(now))}
                x2={x(dayNumber(now))}
                y1={margin.top - 6}
                y2={height - margin.bottom}
              />
              <text x={x(dayNumber(now)) + 4} y={margin.top - 8}>
                {text.chart.today}
              </text>
            </g>
          )}
          {at && (
            <line
              className="cross"
              x1={cross}
              x2={cross}
              y1={margin.top}
              y2={height - margin.bottom}
            />
          )}
          {failure && failed && (
            <Failure
              x={x(dayNumber(failure.day) + 0.5)}
              y={y(value(failed.least))}
              width={width}
              label={fill(text.chart.shortOn, {
                day: shortDay(failure.day),
                short: money(failure.short, home),
              })}
            />
          )}
        </svg>
        {at && reading.length > 0 && (
          <div className={cross > width / 2 ? "tip left" : "tip"} style={{ left: cross }}>
            <strong>{longDay(at)}</strong>
            {reading.map(([side, name, amount]) => (
              <span key={side}>
                <b>{amount}</b> {name}
              </span>
            ))}
          </div>
        )}
        <p className="hidden" aria-live="polite">
          {spoken &&
            at &&
            [longDay(at), ...reading.map(([, name, value]) => fill(text.punctuation.labelled, { name, value }))].join(
              text.punctuation.sentences,
            )}
        </p>
      </div>
      {many && (
        <details>
          <summary>{text.chart.more}</summary>
          {!one && (
            <fieldset className="legend">
              <legend>{text.chart.showing}</legend>
              {legend.map(({ part, name }) => (
                <label key={part}>
                  <input
                    type="checkbox"
                    name={`show-${part}`}
                    checked={!hidden.has(part)}
                    onChange={() => toggle(part)}
                  />
                  <span className={`swatch ${part}`} aria-hidden="true" />
                  {name}
                </label>
              ))}
              <div className="buttons">
                <button type="button" className="small" onClick={() => setHidden(new Set())}>
                  {text.chart.showAll}
                </button>
                <button type="button" className="small" onClick={() => setHidden(new Set(parts))}>
                  {text.chart.showNone}
                </button>
              </div>
            </fieldset>
          )}
          {likely && <p className="soft">{fill(text.chart.runsHint, { count: wholeNumber(total) })}</p>}
          {sees("middle") && (
            <p className="soft">{fill(text.chart.middleHint, { count: wholeNumber(total) })}</p>
          )}
          {sees("average") && <p className="soft">{text.chart.averageHint}</p>}
          {sees("interval") && (
            <p className="soft">{fill(text.chart.intervalHint, { count: wholeNumber(total) })}</p>
          )}
        </details>
      )}
      <details>
        <summary>{text.chart.table}</summary>
        <p className="soft">{text.chart.tableHint}</p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{text.chart.day}</th>
                <th scope="col">{text.chart.least}</th>
                {many && <th scope="col">{text.chart.middleShort}</th>}
                {many && <th scope="col">{text.chart.average}</th>}
                {many && <th scope="col">{text.chart.intervalShort}</th>}
                <th scope="col">{text.chart.most}</th>
                {along && <th scope="col">{text.chart.thisBranch}</th>}
              </tr>
            </thead>
            <tbody>
              {days.map((day) => {
                const row = holding(band, day);
                const usual = holding(middle, day);
                const mean = holding(average, day);
                const sure = holding(interval, day);
                const own = along && holding(along.points, day);
                return (
                  <tr key={day}>
                    <th scope="row">{longDay(day)}</th>
                    <td>{row && money(row.least, home)}</td>
                    {many && <td>{usual && range(usual, home)}</td>}
                    {many && <td>{mean && money(mean.least, home)}</td>}
                    {many && (
                      <td>
                        {sure && range(sure, home)}
                      </td>
                    )}
                    <td>{row && money(row.most, home)}</td>
                    {along && <td>{own && money(own.least, home)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/** The day on which the branch runs out, with a sign and words as well as a colour. */
function Failure({ x, y, width, label }: { x: number; y: number; width: number; label: string }) {
  const left = x > width / 2;
  return (
    <g className="failure">
      <circle cx={x} cy={y} r={8} />
      <path d={`M${x - 3} ${y - 3}l6 6m0 -6l-6 6`} />
      <text x={x + (left ? -13 : 13)} y={y} dy="0.32em" textAnchor={left ? "end" : "start"}>
        {label}
      </text>
    </g>
  );
}
