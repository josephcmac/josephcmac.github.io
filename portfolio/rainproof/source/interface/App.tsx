import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type Along,
  type Answer,
  type Fix,
  type Kept,
  type Point,
  type Problem,
  type Ranged,
  type Run,
  type Shown,
  along,
  check,
  ranged,
  saveFile,
  show,
} from "./api";
import { Chart } from "./Chart";
import { Checks } from "./Checks";
import { Compare } from "./Compare";
import { applyFix } from "./fixes";
import { Form, type Selected, type Wrong, formKeyOf } from "./Form";
import { type History, begin, change, pause, redo, undo } from "./history";
import { explain, isMissing, partOf, stillEmpty, whereText } from "./mistakes";
import { Mathematics } from "./Mathematics";
import { Month } from "./Month";
import {
  type Place,
  type Turns,
  type Work,
  documentOf,
  emptyPlan,
  isEmpty,
  key,
  newWork,
  oldNumbers,
  pick,
  readPlace,
  stretchAt,
} from "./plan";
import { Proof } from "./Proof";
import { Quick } from "./Quick";
import { downloadPlan } from "./plan-file";
import { stuckQuery, useMedia } from "./narrow";
import { useSaving } from "./saving";
import { stemOf } from "./shelf";
import { TermsLink } from "./Terms";
import { Start } from "./Start";
import { Summary } from "./Summary";
import { text, today, word } from "./text";
import { type Arranged, Tree, cardSizes, tidy } from "./Tree";
import {
  Mistake,
  NextDecision,
  type ShowMe,
  Verdict,
  Waiting,
  headlineOf,
  missingLine,
  troubleLine,
} from "./Verdict";
import type { Headline } from "./Verdict";
import { Trouble } from "./Trouble";

const start: Selected = { turns: [], part: "stretch" };
const freshWork = (): Work => newWork(emptyPlan(today(), today(1), "EUR"));

const screens = ["start", "tree", "compare", "month", "summary", "proof", "mathematics"] as const;
export type Screen = (typeof screens)[number];
/** The screens of the plan, and the two that show how the answers are got. */
const mine: Screen[] = ["start", "tree", "compare", "month", "summary"];
const behind: Screen[] = ["proof", "mathematics"];

/** An answer, with the plan and the picks that it is about. */
export type Answered = { work: Work; answer: Answer };

/** A field with a complaint, or one that is still empty and marked as waiting. */
const unfilled = "[aria-invalid], [data-missing]";

/** Waits for a while, unless the question is given up first. */
const waitFor = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", () => (clearTimeout(timer), done()), { once: true });
  });

/** The site's header is 4.25rem high on a desktop: the column of the form stays under it, and the headline counts as out
 * of sight when it is under it. */
const underHeader = 68;

/** Whether the headline of the answer is out of sight. Looked for again after each render, since a change may give it
 * another element. */
function useHeadlineOut(enabled: boolean, scope: RefObject<HTMLElement | null>): boolean {
  const [head, setHead] = useState<Element | null>(null);
  const [out, setOut] = useState(false);
  useLayoutEffect(() => {
    const found = enabled ? (scope.current?.querySelector(".verdict h2") ?? null) : null;
    setHead((old) => (old === found ? old : found));
  });
  useEffect(() => {
    if (!head) return;
    const watch = new IntersectionObserver((entries) => setOut(!entries[0]?.isIntersecting), {
      rootMargin: `-${underHeader}px 0px 0px 0px`,
    });
    watch.observe(head);
    return () => watch.disconnect();
  }, [head]);
  return head !== null && out;
}

/** No random runs yet. It is always the same list, so that the chart is not drawn again. */
const none: Run[] = [];
const noPoints: Point[] = [];

export function App() {
  const [screen, setScreen] = useState<Screen>("start");
  const [history, setHistory] = useState<History>(() => begin(freshWork()));
  const [selected, setSelected] = useState<Selected | null>(start);
  const [fresh, setFresh] = useState(true);
  const [arranged, setArranged] = useState<Arranged>(tidy);
  const [answered, setAnswered] = useState<Answered | null>(null);
  const [problem, setProblem] = useState<{ work: Work; problem: Problem } | null>(null);
  const [shown, setShown] = useState<{ work: Work; shown: Shown } | null>(null);
  const [line, setLine] = useState<{ work: Work; along: Along } | null>(null);
  const [rates, setRates] = useState<{ work: Work; ranged: Ranged } | null>(null);
  const [opened, setOpened] = useState(0);
  /** The four questions are shown in place of the front page. */
  const [making, setMaking] = useState(false);
  /** The example that was opened last. It says so only while nothing in it has been changed. */
  const [sample, setSample] = useState<Work | null>(null);
  const work = history.now;
  const saving = useSaving(work);
  const root = useRef<HTMLDivElement>(null);
  /** Set when a plan is opened, so that its top is shown, and not the page's header. */
  const lift = useRef(false);
  useEffect(() => {
    if (!lift.current) return;
    lift.current = false;
    root.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [opened]);

  /* ---------- Asking Lean ---------- */

  // Asks again a moment after the last change. An answer to an old question is thrown away.
  const asking = useRef<AbortController | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    asking.current = stop;
    const wait = setTimeout(async () => {
      const result = await check(work, stop.signal);
      if (stop.signal.aborted) return;
      // A real mistake waits a moment, because a word typed in passing is not one. An empty field does not wait.
      if (!result.ok && !isMissing(result.problem, work.plan)) await waitFor(700, stop.signal);
      if (stop.signal.aborted) return;
      setProblem(result.ok ? null : { work, problem: result.problem });
      if (!result.ok) return;
      setAnswered({ work, answer: result.answer });
      if (work.ranges.length === 0) return;
      const seen = await ranged(work, stop.signal);
      if (!stop.signal.aborted && seen.ok) setRates({ work, ranged: seen.answer });
    }, 150);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [work]);

  const isAnswered = answered?.work === work;
  const wrongNow =
    problem?.work === work ? problem.problem : isAnswered ? null : stillEmpty(work, problem?.problem ?? null);
  const stale = !isAnswered;
  const showing = shown?.work === work ? shown.shown : null;
  const shownTurns = showing?.money?.turns ?? showing?.rules?.turns ?? null;

  /** The branch whose money the chart shows: the one that fails, or the end that is selected. */
  const branch = useMemo<Turns | null>(() => {
    if (shownTurns) return shownTurns;
    if (!selected || selected.part === "next") return null;
    const isEnd = stretchAt(work.plan.tree, selected.turns)?.next.kind === "stop";
    return isEnd && selected.turns.length > 0 ? selected.turns : null;
  }, [shownTurns, selected, work]);
  const branchKey = branch && key(branch);
  useEffect(() => {
    if (branchKey === null || !isAnswered) return;
    const stop = new AbortController();
    const turns = branchKey.split(".").filter(Boolean).map(Number);
    void along(work, turns, stop.signal).then((result) => {
      if (!stop.signal.aborted && result.ok) setLine({ work, along: result.answer });
    });
    return () => stop.abort();
  }, [branchKey, isAnswered, work]);
  const lineNow =
    line && line.work === answered?.work && key(line.along.turns) === branchKey ? line.along : null;

  const showMe = async () => {
    const result = await show(work);
    if (result.ok) setShown({ work, shown: result.answer });
    else setProblem({ work, problem: result.problem });
  };

  /* ---------- Changing the plan ---------- */

  const edit = useCallback(
    (now: Work, tag?: string) => setHistory((h) => change(h, now, tag ?? null)),
    [],
  );
  const select = useCallback((next: Selected | null, isFresh = false) => {
    setHistory(pause);
    setFresh(isFresh);
    setSelected((old) => {
      if (next === null && old) returnTo.current = old;
      return next;
    });
  }, []);
  // Closing a form gives the keyboard back to the part of the tree that it was about.
  const returnTo = useRef<Selected | null>(null);
  useEffect(() => {
    if (selected || !returnTo.current) return;
    const { part, turns } = returnTo.current;
    returnTo.current = null;
    const id = `${part === "next" ? "n" : "s"}${key(turns)}`;
    document.querySelector<HTMLElement>(`[data-spot="${id}"]`)?.focus({ preventScroll: true });
  }, [selected]);

  const travel = useCallback((step: (h: History) => History) => {
    setHistory(step);
    setFresh(false);
  }, []);
  /** Shows a plan from its beginning, tidy and with nothing selected, or its first form. */
  const present = (first: Selected | null) => {
    setMaking(false);
    setSelected(first);
    setFresh(first !== null);
    setArranged(tidy);
    setOpened((n) => n + 1);
    setScreen("tree");
  };
  /** Puts another plan on the screen. An answer about the last one must never be shown for it. */
  const begins = (now: Work) => {
    asking.current?.abort();
    setAnswered(null);
    setProblem(null);
    setHistory(begin(now));
  };
  /** Opens another plan. The one on the screen is saved first. */
  const open = async (now: Work, kept: Kept | null, first: Selected | null) => {
    if (!(await saving.save()) && saving.state !== "changed-elsewhere") return;
    saving.follow(kept, now);
    begins(now);
    lift.current = true;
    present(first);
  };
  /** Opens a plan from a file, and keeps it in this browser if it can. `first` opens its first form. */
  const openCopy = async (now: Work, first: Selected | null = null) => {
    const kept = await saveFile(now, null, today());
    await open(now, kept.ok ? kept.answer : null, first);
  };
  /** The plan of the four questions. Nothing typed gives today's empty plan. Otherwise it is kept, as a file is. */
  const madeQuick = async (now: Work, typed: boolean, rest: boolean) => {
    const first = rest ? start : null;
    if (!typed) return open(freshWork(), null, first);
    await openCopy(now, first);
  };
  /** Opens an example, which is not kept in this browser. */
  const example = async (now: Work) => {
    await open(now, null, null);
    setSample(now);
  };
  const startFresh = () => void open(freshWork(), null, start);
  const fix = (chosen: Fix) => edit(applyFix(work, chosen));

  // Undoing may take away the part that is selected.
  const there = selected && stretchAt(work.plan.tree, selected.turns);
  const exists = there ? selected.part === "stretch" || there.next.kind !== "stop" : false;
  /** On a desktop that is wide and tall, the column of the form stays in place while the page scrolls. */
  const stuck = useMedia(stuckQuery);
  const column = stuck && screen === "tree" && selected !== null && exists;
  const headGone = useHeadlineOut(column, root);
  useEffect(() => {
    if (selected && !exists) setSelected(null);
  }, [selected, exists]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const letter = event.key.toLowerCase();
      if (letter !== "z" && letter !== "y") return;
      // The rest of the website's page keeps its own keys.
      const at = document.activeElement;
      if (at && at !== document.body && !root.current?.contains(at)) return;
      event.preventDefault();
      travel(letter === "y" || event.shiftKey ? redo : undo);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [travel]);

  /* ---------- Mistakes ---------- */

  const place = wrongNow && readPlace(wrongNow.place);
  const message = wrongNow && explain(wrongNow, place, work.plan);
  const missing = wrongNow ? isMissing(wrongNow, work.plan) : false;
  const wrong: Wrong = place && message ? { place, message, missing } : null;
  /** Opens the form that has a field, and then gives the keyboard to the field. */
  const goTo = (place: Place, field: string) => {
    setScreen("tree");
    select(partOf(place, work));
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.querySelector<HTMLElement>(field)?.focus()),
    );
  };
  /** Whether the form that holds a place is the one on the screen already. */
  const isOpen = (at: Place) => {
    const there = partOf(at, work);
    return (
      screen === "tree" &&
      selected !== null &&
      key(selected.turns) === key(there.turns) &&
      selected.part === there.part &&
      selected.item === there.item
    );
  };

  const old = useMemo(() => oldNumbers(work.plan, today()), [work.plan]);
  const main = useRef<HTMLDivElement>(null);
  const go = (to: Screen) => {
    setScreen(to);
    // The keyboard follows to the new screen, and screen readers say its title. The page stays where it is, unless
    // the top of the interface has gone out of sight.
    requestAnimationFrame(() => {
      main.current?.focus({ preventScroll: true });
      const top = root.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) root.current?.scrollIntoView();
    });
  };

  const empty = isEmpty(work.plan);
  /** "Show me" is only offered for an answer that is up to date, and only on the tree: the summary is printed. */
  const showButton: ShowMe | undefined = isAnswered
    ? { shown: showing !== null, onShow: () => void showMe(), onHide: () => setShown(null) }
    : undefined;
  /** The first form is the one of the whole plan, and the one that a new plan opens with. */
  const firstOpen = screen === "tree" && selected !== null && selected.part === "stretch" && selected.turns.length === 0;
  const addFirst = () => {
    setScreen("tree");
    select(start);
  };
  /** Opens the form of the plan's last stretch, which is the only one when nothing can happen, and gives the keyboard
   * to its button for something that can happen. */
  const addRisk = () => {
    setScreen("tree");
    select(start);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-add="event"]')?.focus()),
    );
  };
  const overview = (on: "tree" | "summary") => (
    <div className="overview">
      <section aria-live="polite" aria-atomic="true" className="verdict">
        {missing ? (
          <Waiting
            before={answered && !isEmpty(answered.work.plan) ? answered : null}
            where={place ? whereText(place, work.plan, isOpen(place)) : text.plan}
            onGo={place && !isOpen(place) ? () => goTo(place, unfilled) : null}
          />
        ) : wrongNow && message ? (
          <Mistake
            problem={wrongNow}
            message={message}
            where={place && whereText(place, work.plan)}
            onGo={place ? () => goTo(place, unfilled) : null}
          />
        ) : empty ? (
          <h2>{text.answer.nothing}</h2>
        ) : isAnswered ? (
          <Verdict
            plan={work.plan}
            answer={answered.answer}
            {...(on === "tree" && showButton ? { showMe: showButton } : {})}
          />
        ) : answered && !isEmpty(answered.work.plan) ? (
          // Lean is still working: the last answer stays on the screen, faded, until there is something new.
          <div className="fading">
            <Verdict plan={answered.work.plan} answer={answered.answer} />
          </div>
        ) : (
          <h2 className="soft">{text.answer.working}</h2>
        )}
      </section>
      <NextDecision
        work={answered?.work ?? work}
        now={work}
        answer={answered?.answer ?? null}
        on={on}
        firstOpen={firstOpen}
        onGo={go}
        onAdd={addFirst}
        onRisk={addRisk}
      />
    </div>
  );
  /** The plan as the last answer has it, while it is still the one on the screen. */
  const ready = isAnswered ? answered : null;
  /** The line at the foot of the form on a phone: what the page behind says, in the words of its headline. */
  const sheetLine: Headline = missing
    ? missingLine(place ? whereText(place, work.plan, isOpen(place)) : text.plan, answered !== null && !isEmpty(answered.work.plan))
    : wrongNow && message
      ? troubleLine
      : empty
        ? { text: text.answer.nothing, tone: "" }
        : isAnswered
          ? headlineOf(work.plan, answered.answer)
          : answered && !isEmpty(answered.work.plan)
            ? headlineOf(answered.work.plan, answered.answer)
            : { text: text.answer.working, tone: "" };

  /** A tab of the screens: one click, and the current one is marked. */
  const tab = (name: Screen) => (
    <button
      key={name}
      type="button"
      aria-current={screen === name ? "page" : undefined}
      onClick={() => {
        setMaking(false);
        go(name);
      }}
    >
      {word(text.screens, name)}
    </button>
  );

  return (
    <div className="rainproof" style={cardSizes} ref={root}>
      {(screen !== "start" || opened > 0) && (
        <nav aria-label={text.screens.label}>
          <div role="group" aria-label={text.screens.mine} className="screen-group">
            {mine.map(tab)}
          </div>
          <div role="group" aria-labelledby="behind-label" className="screen-group behind">
            <span id="behind-label" className="group-label">
              {text.screens.behind}
            </span>
            {behind.map(tab)}
          </div>
        </nav>
      )}
      {screen !== "start" && (
        <div className="bar">
          <input
            className="title"
            aria-label={text.saving.name}
            placeholder={text.plan}
            autoComplete="off"
            value={work.name}
            onChange={(e) => edit({ ...work, name: e.target.value }, "name")}
          />
          <p role="status" className={saving.state === "failed" ? "error" : "soft"}>
            {saving.state === "failed" && saving.code === "cannot-save"
              ? text.errors["cannot-save"]
              : word(text.saving, saving.state)}{" "}
            {saving.state === "changed-elsewhere" && (
              <button type="button" className="small" onClick={saving.saveCopy}>
                {text.saving.copy}
              </button>
            )}
            {saving.state === "failed" && (
              <>
                <button type="button" className="small" onClick={() => void saving.save()}>
                  {text.actions.tryAgain}
                </button>{" "}
                <button
                  type="button"
                  className="small"
                  onClick={() => downloadPlan(stemOf(work.name), documentOf(work))}
                >
                  {text.start.copy}
                </button>
              </>
            )}
          </p>
          <div className="buttons">
            <button type="button" disabled={history.past.length === 0} onClick={() => travel(undo)}>
              {text.actions.undo}
            </button>
            <button
              type="button"
              disabled={history.future.length === 0}
              onClick={() => travel(redo)}
            >
              {text.actions.redo}
            </button>
          </div>
        </div>
      )}
      <div ref={main} tabIndex={-1} className={`screen ${screen}`}>
        {screen === "start" && making && (
          <Quick onPlan={(now, typed, rest) => void madeQuick(now, typed, rest)} />
        )}
        {screen === "start" && !making && (
          <Start
            current={saving.file}
            onFile={(now) => void openCopy(now)}
            onOpen={(now, kept) => void open(now, kept, null)}
            onExample={(now) => void example(now)}
            onAsk={() => setMaking(true)}
            onFresh={startFresh}
            onDeleted={(file) => {
              if (file !== saving.file) return;
              const now = freshWork();
              saving.follow(null, now);
              begins(now);
              setSelected(start);
            }}
          />
        )}
        {screen === "tree" && (
          <>
            {work === sample && (
              <div className="notice sample">
                <p>{text.start.sample}</p>
                <button
                  type="button"
                  className="small"
                  onClick={() => {
                    setMaking(true);
                    go("start");
                  }}
                >
                  {text.start.make}
                </button>
              </div>
            )}
            {overview("tree")}
            {showing && answered && (
              <Trouble plan={answered.work.plan} answer={answered.answer} shown={showing} onFix={fix} />
            )}
            <div className="wide">
              <Tree
                work={work}
                selected={selected}
                answer={answered?.answer ?? null}
                stale={stale && !wrongNow}
                wrong={wrongNow !== null}
                shown={shownTurns}
                opened={opened}
                arranged={arranged}
                onArrange={setArranged}
                onSelect={select}
              />
              <Chart
                plan={answered?.work.plan ?? work.plan}
                floor={answered?.answer.floor ?? "0"}
                band={answered?.answer.band ?? null}
                runs={answered?.answer.runs ?? none}
                average={answered?.answer.averageLine ?? noPoints}
                middle={answered?.answer.middle ?? noPoints}
                interval={answered?.answer.interval ?? noPoints}
                along={lineNow}
                shown={shownTurns !== null}
                stale={stale}
              />
            </div>
            <div className="side">
              <div className="side-scroll" data-form={selected && exists ? formKeyOf(selected) : ""}>
                {selected && exists && (
                  <Form
                    work={work}
                    selected={selected}
                    fresh={fresh}
                    wrong={wrong}
                    line={sheetLine}
                    onEdit={edit}
                    onSelect={select}
                  />
                )}
                {answered && !isEmpty(answered.work.plan) && (
                  <Checks
                    work={answered.work}
                    answer={answered.answer}
                    ranged={rates?.work === answered.work ? rates.ranged : null}
                    stale={wrongNow ? "old" : stale && "working"}
                    old={old}
                    onOld={(place) => goTo(place, '.form [name="sourceDay"]')}
                    onProof={() => go("proof")}
                  />
                )}
              </div>
              {column && headGone && (
                // The headline says the same, above, so the screen reader does not read it twice.
                <p className={["sheet-answer", sheetLine.tone].filter(Boolean).join(" ")} aria-hidden="true">
                  {sheetLine.text}
                </p>
              )}
            </div>
          </>
        )}
        {screen === "compare" && (
          <Compare
            work={work}
            ready={ready !== null}
            onUse={(picks) =>
              edit(picks.reduce((now, { choice, option }) => pick(now, choice, option), work))
            }
          />
        )}
        {screen === "month" && (
          <Month
            work={work}
            ready={ready !== null}
            onContinue={(now) => {
              setHistory((h) => change(h, now));
              present(null);
            }}
          />
        )}
        {screen === "summary" && (
          <Summary answered={ready} file={saving.file} verdict={overview("summary")} />
        )}
        {screen === "proof" && (
          <Proof
            answered={ready}
            ranged={ready && rates?.work === work ? rates.ranged : null}
            file={saving.file}
            onOpen={(now) => void openCopy(now)}
          />
        )}
        {screen === "mathematics" && <Mathematics answered={ready} file={saving.file} />}
      </div>
      <div className="notes">
        <p>{text.advice}</p>
        <p>{text.offlineFirst}</p>
        <p>
          <TermsLink>{text.terms.title}</TermsLink>
        </p>
      </div>
    </div>
  );
}
