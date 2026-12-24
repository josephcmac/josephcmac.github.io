import {
  type CSSProperties,
  Fragment,
  type KeyboardEvent as ReactKeyboard,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
} from "react";
import {
  BankFields,
  type Complaint,
  CurrencyField,
  Fold,
  Origin,
  RadioField,
  RangeFields,
  RateFields,
  SelectField,
  TextField,
  WholeField,
  itemKind,
  perWeekLabel,
  useOptions,
} from "./Field";
import { ItemForm } from "./ItemForm";
import { stuckQuery, useNarrow } from "./narrow";
import { Sheet } from "./Sheet";
import { ReferenceRate, useReference } from "./Reference";
import {
  type Band,
  type Item,
  type Next,
  type Place,
  type Plan,
  type Quote,
  type Range,
  type Rule,
  type Turns,
  type Wish,
  type Work,
  addBranch,
  addItem,
  branchAt,
  branchOut,
  branchesOf,
  changeBank,
  changeBranch,
  changeItem,
  changeNext,
  makeEqual,
  changePlan,
  changeQuote,
  changeTaxYear,
  choicesElsewhere,
  copyBranch,
  couldBeAlike,
  groupOf,
  isHidden,
  isOld,
  isOwed,
  labelsTo,
  loansAt,
  moveBranch,
  newItem,
  nextEmpty,
  pick,
  rangeOf,
  removeBranches,
  removeItem,
  removeNext,
  setAlike,
  setRange,
  sinceDay,
  startsWith,
  stretchAt,
  taxYearOf,
} from "./plan";
import { percent } from "./scale";
import type { Headline } from "./Verdict";
import {
  currencies,
  fill,
  locale,
  signed,
  longDay,
  percentText,
  signOf,
  text,
  today,
  trailText,
  typedMoney,
} from "./text";

/** The part of the tree that is being changed. */
export type Selected = { turns: Turns; part: "stretch" | "next"; item?: number };

/** Names the form of a part: it changes when another form opens. */
export const formKeyOf = ({ part, turns, item }: Selected) => `${part}/${turns.join(".")}/${item ?? ""}`;

/** What Lean cannot use, and where. Something `missing` is not a mistake. */
export type Wrong = { place: Place; message: string; missing: boolean } | null;

type Edit = (work: Work, tag?: string) => void;

type Props = {
  work: Work;
  selected: Selected;
  /** Where the keyboard goes when the form opens: its first field if something is new. */
  fresh: boolean;
  wrong: Wrong;
  /** The line at the foot of the sheet, on a phone: what the page behind says. */
  line: Headline;
  onEdit: Edit;
  onSelect: (selected: Selected | null, fresh?: boolean) => void;
};

const sameTurns = (a: Turns, b: Turns) => a.length === b.length && startsWith(a, b);

/** The form for whatever is selected in the tree. */
export function Form(props: Props) {
  const { work, selected, fresh, onSelect } = props;
  const { turns, part, item } = selected;
  const heading = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLElement>(null);
  const opened = formKeyOf(selected);
  const narrow = useNarrow();

  // Moves the keyboard to the form each time that it opens for another part, and the form starts at its top. Where the
  // column of the form stays in sight, the page does not move. In a lower window it goes to the form.
  // `opened` is the trigger, and `fresh` is read only then.
  useEffect(() => {
    const field = box.current?.querySelector<HTMLElement>(".fields input, .fields select");
    const column = box.current?.closest<HTMLElement>(".side-scroll");
    if (column) column.scrollTop = 0;
    (fresh ? field : heading.current)?.focus({ preventScroll: window.matchMedia(stuckQuery).matches });
  }, [opened]);

  const stretch = stretchAt(work.plan.tree, turns);
  if (!stretch) return null;
  const isItem = part === "stretch" && item !== undefined && stretch.items[item];
  const title = isItem
    ? itemKind(isItem.kind)
    : part === "next"
      ? stretch.next.kind === "choice"
        ? text.forms.choiceTitle
        : text.forms.eventTitle
      : turns.length === 0
        ? text.forms.startTitle
        : text.forms.branchTitle;
  const body = (
    <section className="panel form" aria-labelledby="form-title" ref={box}>
      <header>
        <h2 id="form-title" tabIndex={-1} ref={heading}>
          {title}
        </h2>
        {!isItem && (
          <button type="button" className="plain" onClick={() => onSelect(null)}>
            {text.actions.close}
          </button>
        )}
        {/* On a sheet, Done is up here, where it is always in sight. */}
        {isItem && narrow && (
          <button type="button" className="strong" onClick={() => onSelect({ turns, part: "stretch" })}>
            {text.actions.done}
          </button>
        )}
      </header>
      <Path work={work} selected={selected} onSelect={onSelect} />
      {isItem ? (
        <OneItem {...props} item={isItem} n={item} sheet={narrow} />
      ) : part === "next" ? (
        <NextForm {...props} />
      ) : (
        <StretchForm {...props} />
      )}
    </section>
  );
  return narrow ? (
    <Sheet form={opened} line={props.line} onClose={() => onSelect(null)}>
      {body}
    </Sheet>
  ) : (
    body
  );
}

/** A step of the path: a button that opens a form, or the form that is open now. */
type Step = { text: string; to?: Selected; current?: boolean };

/** The name of a choice or event, as the tree shows it. */
const nameOfNext = (next: Next | undefined): string =>
  next?.kind === "choice"
    ? next.what || text.tree.choice
    : next?.kind === "event"
      ? next.what || text.tree.event
      : "";

/** Where the form is: each choice or event above it, and the branch that was taken at it. Not shown on the first
 * choice, which has nothing above it. */
function Path({ work, selected, onSelect }: Pick<Props, "work" | "selected" | "onSelect">) {
  const { turns, part, item } = selected;
  const { tree } = work.plan;
  if (turns.length === 0) return null;
  const steps: Step[] = [];
  turns.forEach((_, d) => {
    const before = turns.slice(0, d);
    const here = turns.slice(0, d + 1);
    steps.push({ text: nameOfNext(stretchAt(tree, before)?.next), to: { turns: before, part: "next" } });
    steps.push({ text: branchName(tree, here), to: { turns: here, part: "stretch" } });
  });
  if (part === "next") {
    steps.push({ text: nameOfNext(stretchAt(tree, turns)?.next), current: true });
  } else if (item === undefined) {
    steps[steps.length - 1] = { text: steps[steps.length - 1]?.text ?? "", current: true };
  }
  return (
    <nav aria-label={text.forms.path} className="path">
      {steps.map((step, n) => (
        // The place in the path is the only name that a step has.
        <Fragment key={n}>
          {n > 0 && <span className="sep" aria-hidden="true" />}
          {step.current || !step.to ? (
            <span aria-current="step">{step.text}</span>
          ) : (
            <button type="button" className="plain" onClick={() => onSelect(step.to ?? null)}>
              {step.text}
            </button>
          )}
        </Fragment>
      ))}
    </nav>
  );
}

/** The label of the branch at a place, or the title of its form if it has none yet. */
const branchName = (tree: Plan["tree"], turns: Turns): string =>
  branchAt(tree, turns)?.label || text.forms.branchTitle;

function complaintAt(wrong: Wrong, here: (place: Place) => boolean): Complaint {
  return wrong && here(wrong.place)
    ? { field: wrong.place.field, message: wrong.message, missing: wrong.missing }
    : null;
}

/** What is wrong with the range of a rate. */
const rangeComplaint = (wrong: Wrong, { ranges }: Work) => (range: Range): Complaint =>
  complaintAt(wrong, (p) => p.at === "range" && ranges[p.n] === rangeOf({ ranges }, range));

function OneItem({
  work,
  selected: { turns },
  item,
  n,
  wrong,
  onEdit,
  onSelect,
  sheet,
}: Props & { item: Item; n: number; sheet: boolean }) {
  const { plan } = work;
  const quote = wrong?.place.at === "quote" ? plan.quotes[wrong.place.n] : undefined;
  const tag = `${turns.join(".")}/${n}`;
  const stretch = stretchAt(plan.tree, turns);
  const goOn = turns.length > 0 ? nextEmpty(plan, turns) : null;
  /** Adds an item after this one, and opens it. After a bill that is paid once, the next bill is too. */
  const addAfter = (kind: string) => {
    const fresh = newItem(plan, turns, kind, today());
    const { until: _, ...once } = fresh;
    onEdit(addItem(work, turns, kind === item.kind && item.until === undefined ? once : fresh));
    onSelect({ turns, part: "stretch", item: stretch?.items.length ?? 0 }, true);
  };
  /** Enter in a text or date field means Done. Not while a word is being composed, and not with a key held. */
  const enter = (e: ReactKeyboard<HTMLDivElement>) => {
    const field = e.target as HTMLInputElement;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (field.tagName !== "INPUT" || (field.type !== "text" && field.type !== "date")) return;
    e.preventDefault();
    onSelect({ turns, part: "stretch" });
  };
  return (
    <div className="item" onKeyDown={enter}>
      <ItemForm
        key={tag}
        work={work}
        turns={turns}
        item={item}
        onRange={(range, there) => onEdit(setRange(work, range, there), `${tag}/range`)}
        rangeComplaint={rangeComplaint(wrong, work)}
        onChange={(fields) =>
          onEdit(changeItem(work, turns, n, fields), `${tag}/${Object.keys(fields).join()}`)
        }
        onQuote={(currency, fields) =>
          onEdit(changeQuote(work, currency, fields), `${currency}/${Object.keys(fields).join()}`)
        }
        complaint={complaintAt(
          wrong,
          (p) => p.at === "item" && p.item === n && sameTurns(p.turns, turns),
        )}
        quoteComplaint={
          quote
            ? { currency: quote.currency, complaint: complaintAt(wrong, () => true) }
            : null
        }
      />
      <div className="buttons">
        {/* On a sheet, Done is in the heading. */}
        {!sheet && (
          <button type="button" className="strong" onClick={() => onSelect({ turns, part: "stretch" })}>
            {text.actions.done}
          </button>
        )}
        <span role="group" aria-label={text.forms.add} className="group">
          {["bill", "income"].map((kind) => (
            <button key={kind} type="button" className="small" onClick={() => addAfter(kind)}>
              <span aria-hidden="true">+ </span>
              {itemKind(kind)}
            </button>
          ))}
        </span>
        {goOn && (
          <button
            type="button"
            className="small"
            onClick={() => onSelect({ turns: goOn, part: "stretch" }, true)}
          >
            {fill(text.forms.goOn, { name: branchName(plan.tree, goOn) })}
          </button>
        )}
        <button
          type="button"
          className="small danger"
          onClick={() => {
            onEdit(removeItem(work, turns, n));
            onSelect({ turns, part: "stretch" });
          }}
        >
          {text.actions.remove}
        </button>
      </div>
    </div>
  );
}

/** Starts with the first stretch, where the user says how things stand. */
function StretchForm(props: Props) {
  const { work, selected, wrong, onEdit, onSelect } = props;
  const { turns } = selected;
  const { plan } = work;
  const stretch = stretchAt(plan.tree, turns);
  if (!stretch) return null;
  const { items, next } = stretch;
  const first = turns.length === 0;

  const add = (kind: string) => {
    onEdit(addItem(work, turns, newItem(plan, turns, kind, today())));
    onSelect({ turns, part: "stretch", item: items.length }, true);
  };
  const kinds = ["income", "bill", "help", "loan"];
  const more = ["time", "bank"];
  if (loansAt(plan, turns).length > 0) more.push("loan-rate", "repay-early");
  if (plan.quotes.length > 0) more.push("exchange");
  const goOn = first ? null : nextEmpty(plan, turns);
  const branch = (kind: "choice" | "event") => {
    const label = kind === "choice" ? text.forms.optionLabel : text.forms.outcomeLabel;
    onEdit(branchOut(work, turns, kind, [fill(label, { n: 1 }), fill(label, { n: 2 })]));
    onSelect({ turns, part: "next" }, true);
  };

  return (
    <>
      {first ? <StartFields {...props} /> : <BranchFields {...props} />}
      <section aria-labelledby="items-title">
        <h3 id="items-title">{text.forms.items}</h3>
        {items.length === 0 && <p className="soft">{text.forms.noItems}</p>}
        <ul className="rows">
          {items.map((item, n) => (
            // Items have no other name than their place in the list.
            // The list is only changed from forms that close it.
            <li key={n}>
              <button
                type="button"
                className="row"
                onClick={() => onSelect({ turns, part: "stretch", item: n })}
              >
                <span>
                  {item.what || itemKind(item.kind)}
                  {isOld(item.sourceDay, today()) && <span className="tag">{text.forms.old}</span>}
                </span>
                <span className="soft">{itemAmount(item, plan)}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="buttons" role="group" aria-label={text.forms.add}>
          {kinds.map((kind) => (
            <button key={kind} type="button" className="small" onClick={() => add(kind)}>
              <span aria-hidden="true">+ </span>
              {itemKind(kind)}
            </button>
          ))}
        </div>
        <details>
          <summary>{text.forms.moreKinds}</summary>
          <div className="buttons" role="group" aria-label={text.forms.add}>
            {more.map((kind) => (
              <button key={kind} type="button" className="small" onClick={() => add(kind)}>
                <span aria-hidden="true">+ </span>
                {itemKind(kind)}
              </button>
            ))}
          </div>
        </details>
      </section>
      <section aria-labelledby="after-title">
        <h3 id="after-title">{text.forms.after}</h3>
        {next.kind === "stop" ? (
          <p className="soft">{text.forms.ends}</p>
        ) : (
          <button
            type="button"
            className="row"
            onClick={() => onSelect({ turns, part: "next" })}
          >
            <span>
              {next.what || (next.kind === "choice" ? text.tree.choice : text.tree.event)}
            </span>
            <span className="soft">
              {next.kind === "choice" ? text.forms.goChoice : text.forms.goEvent}
            </span>
          </button>
        )}
        <div className="buttons">
          <button type="button" className="small" onClick={() => branch("choice")}>
            <span aria-hidden="true">+ </span>
            {text.forms.addChoice}
          </button>
          <button type="button" className="small" data-add="event" onClick={() => branch("event")}>
            <span aria-hidden="true">+ </span>
            {text.forms.addEvent}
          </button>
        </div>
        {next.kind !== "stop" && <small>{text.forms.before}</small>}
      </section>
      {goOn && (
        <div className="buttons">
          <button type="button" className="small" onClick={() => onSelect({ turns: goOn, part: "stretch" }, true)}>
            {fill(text.forms.goOn, { name: branchName(plan.tree, goOn) })}
          </button>
        </div>
      )}
      {first && <StartFolds work={work} wrong={wrong} onEdit={onEdit} />}
    </>
  );
}

/** What an item moves, with a sign: money in is positive and money out is negative. */
export function itemAmount(item: Item, plan: Plan): string {
  if (item.kind === "bank" && typeof item.overdraft === "string") {
    return fill(text.tree.overdraft, { amount: typedMoney(item.overdraft, plan.home) });
  }
  if (item.amount === undefined) return "";
  const currency = typeof item.currency === "string" ? item.currency : plan.home;
  if (isOwed(item)) return fill(text.tree.owed, { amount: typedMoney(item.amount, currency) });
  const sign = item.kind === "bill" ? "−" : "+";
  const often = item.until === undefined ? "" : ` ${text.tree.monthly}`;
  return `${signed(sign, typedMoney(item.amount, currency))}${often}`;
}

function StartFields({ work, wrong, onEdit }: Props) {
  const { plan } = work;
  const complaint = complaintAt(wrong, (p) => p.at === "plan");
  const set = (name: keyof Plan) => (value: string) =>
    onEdit(changePlan(work, { [name]: value }), `plan/${name}`);
  return (
    <div className="fields">
      <div className="pair">
        <TextField
          name="start"
          label={text.forms.start}
          kind="date"
          value={plan.start}
          onChange={set("start")}
          complaint={complaint}
        />
        <TextField
          name="stop"
          label={text.forms.stop}
          kind="date"
          min={plan.start}
          value={plan.stop}
          onChange={set("stop")}
          complaint={complaint}
        />
      </div>
      <TextField
        name="opening"
        label={text.forms.opening}
        kind="money"
        currency={plan.home}
        sign={signOf(plan.home)}
        value={plan.opening}
        onChange={set("opening")}
        hint={text.forms.openingHint}
        complaint={complaint}
      />
      <CurrencyField
        name="home"
        label={text.forms.home}
        value={plan.home}
        onChange={set("home")}
        complaint={complaint}
      />
    </div>
  );
}

/** The folds at the end of the first form: the bank, the tax, the rest of the start, and the must-haves. */
function StartFolds({ work, wrong, onEdit }: Pick<Props, "work" | "wrong" | "onEdit">) {
  const { plan } = work;
  const complaint = complaintAt(wrong, (p) => p.at === "plan");
  const set = (name: keyof Plan) => (value: string) =>
    onEdit(changePlan(work, { [name]: value }), `plan/${name}`);
  const inside = ["quote", "account", "range"].includes(wrong?.place.at ?? "");
  const reference = useReference(plan.home, plan.quotes.length > 0);
  return (
    <div className="folds">
      <StartBank work={work} wrong={wrong} onEdit={onEdit} />
      <StartTax work={work} wrong={wrong} onEdit={onEdit} />
      <Fold open={inside || complaint?.field === "floor"}>
        <summary>{text.forms.advanced}</summary>
        <div className="fields">
          <TextField
            name="floor"
            label={text.forms.floor}
            kind="money"
            currency={plan.home}
            sign={signOf(plan.home)}
            value={plan.floor}
            onChange={set("floor")}
            hint={text.forms.floorHint}
            complaint={complaint}
          />
          <Accounts work={work} wrong={wrong} onEdit={onEdit} />
          {plan.quotes.length > 0 && (
            <>
              <h3>{text.forms.quotes}</h3>
              {reference && <small>{fill(text.forms.referenceHint, { day: longDay(reference.day) })}</small>}
            </>
          )}
          {plan.quotes.map((quote, n) => (
            <RateFields
              key={quote.currency}
              currency={quote.currency}
              home={plan.home}
              units={quote.units}
              feePercent={quote.feePercent}
              onChange={(fields: Partial<Quote>) =>
                onEdit(
                  changeQuote(work, quote.currency, fields),
                  `${quote.currency}/${Object.keys(fields).join()}`,
                )
              }
              complaint={complaintAt(wrong, (p) => p.at === "quote" && p.n === n)}
            >
              <ReferenceRate
                quote={quote}
                found={reference}
                onUse={(fields) =>
                  onEdit(changeQuote(work, quote.currency, fields), `${quote.currency}/reference`)
                }
              />
              <RangeFields
                work={work}
                usual={quote.units}
                rate={{ rate: "exchange", currency: quote.currency, low: "", high: "" }}
                onRange={(range, there) =>
                  onEdit(setRange(work, range, there), `${quote.currency}/range`)
                }
                complaint={rangeComplaint(wrong, work)}
              />
              <Origin
                source={quote.source}
                sourceDay={quote.sourceDay}
                onChange={(fields) =>
                  onEdit(
                    changeQuote(work, quote.currency, fields as Partial<Quote>),
                    `${quote.currency}/${Object.keys(fields).join()}`,
                  )
                }
              />
            </RateFields>
          ))}
        </div>
      </Fold>
      <StartRules work={work} wrong={wrong} onEdit={onEdit} />
    </div>
  );
}

/** The overdraft and the interest on the balance, from the first day on. */
function StartBank({ work, wrong, onEdit }: Pick<Props, "work" | "wrong" | "onEdit">) {
  const { bank, home } = work.plan;
  const complaint = complaintAt(wrong, (p) => p.at === "bank");
  return (
    <Fold open={complaint !== null}>
      <summary>
        {text.forms.bank}
        {bank && ` (${text.forms.filled})`}
      </summary>
      <div className="fields">
        <BankFields
          home={home}
          terms={bank ?? {}}
          onChange={(fields) =>
            onEdit(changeBank(work, fields), `bank/${Object.keys(fields).join()}`)
          }
          complaint={complaint}
        />
        <small>
          {text.forms.bankHint}
          {(bank?.costBefore ?? bank?.earnedBefore) && ` ${text.forms.bankBefore}`}
        </small>
      </div>
    </Fold>
  );
}

const months = Array.from({ length: 12 }, (_, n): [string, string] => [
  String(n + 1),
  new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(Date.UTC(2027, n, 1)),
]);

/** The tax bands. They count for income that says so. */
function StartTax({ work, wrong, onEdit }: Pick<Props, "work" | "wrong" | "onEdit">) {
  const { home } = work.plan;
  const year = taxYearOf(work.plan);
  const { bands } = year;
  const complaint = complaintAt(wrong, (p) => p.at === "tax");
  const inside = complaint !== null || wrong?.place.at === "band";
  const setBand = (n: number, fields: Partial<Band> | null, tag?: string) =>
    onEdit(
      changeTaxYear(work, {
        bands: bands.flatMap((b, k) => (k !== n ? [b] : fields ? [{ ...b, ...fields }] : [])),
      }),
      tag,
    );
  return (
    <Fold open={inside}>
      <summary>
        {text.forms.tax}
        {bands.length > 0 && ` (${bands.length})`}
      </summary>
      <div className="fields">
        <p className="soft">{text.forms.taxIntro}</p>
        {bands.map((band, n) => (
          // Bands have no other name than their place in the list.
          <div className="pair" key={n} role="group" aria-label={fill(text.forms.band, { n: n + 1 })}>
            <TextField
              name="above"
              label={text.forms.bandAbove}
              kind="money"
              currency={home}
              sign={signOf(home)}
              value={band.above}
              onChange={(above) => setBand(n, { above }, `band/${n}/above`)}
              complaint={complaintAt(wrong, (p) => p.at === "band" && p.n === n)}
            />
            <TextField
              name="percent"
              label={text.forms.bandPercent}
              kind="decimal"
              value={band.percent}
              onChange={(percent) => setBand(n, { percent }, `band/${n}/percent`)}
              complaint={complaintAt(wrong, (p) => p.at === "band" && p.n === n)}
            />
            <button type="button" className="small danger" onClick={() => setBand(n, null)}>
              {text.actions.remove}
            </button>
          </div>
        ))}
        <div className="buttons">
          <button
            type="button"
            className="small"
            onClick={() =>
              onEdit(
                changeTaxYear(work, {
                  bands: [...bands, { above: bands.length === 0 ? "0" : "", percent: "" }],
                }),
              )
            }
          >
            <span aria-hidden="true">+ </span>
            {text.forms.addBand}
          </button>
        </div>
        {bands.length > 0 && (
          <>
            <div className="pair">
              <SelectField
                name="month"
                label={text.forms.taxMonth}
                value={String(year.month)}
                onChange={(month) => onEdit(changeTaxYear(work, { month: Number(month) }))}
                options={months}
                complaint={complaint}
              />
              <WholeField
                name="day"
                label={text.forms.taxDay}
                value={year.day}
                onChange={(day) => onEdit(changeTaxYear(work, { day }), "tax/day")}
                complaint={complaint}
              />
            </div>
            <TextField
              name="before"
              label={text.forms.taxBefore}
              kind="money"
              currency={home}
              sign={signOf(home)}
              value={year.before ?? ""}
              onChange={(before) => onEdit(changeTaxYear(work, { before }), "tax/before")}
              hint={text.forms.taxBeforeHint}
              complaint={complaint}
            />
            <small>{text.forms.taxNote}</small>
          </>
        )}
      </div>
    </Fold>
  );
}

function Accounts({ work, wrong, onEdit }: Pick<Props, "work" | "wrong" | "onEdit">) {
  const { accounts, home } = work.plan;
  const set = (n: number, fields: Partial<(typeof accounts)[number]> | null, tag?: string) =>
    onEdit(
      changePlan(work, {
        accounts: accounts.flatMap((a, k) => (k !== n ? [a] : fields ? [{ ...a, ...fields }] : [])),
      }),
      tag,
    );
  const unused = currencies.find((c) => c !== home && !accounts.some((a) => a.currency === c));
  return (
    <>
      <h3>{text.forms.accounts}</h3>
      {accounts.map((account, n) => (
        // Two accounts may share a currency, so the place is the only name.
        <div className="pair" key={n}>
          <TextField
            name="amount"
            label={text.fields.amount}
            kind="money"
            currency={account.currency}
            value={account.amount}
            onChange={(amount) => set(n, { amount }, `account/${n}`)}
            complaint={complaintAt(wrong, (p) => p.at === "account" && p.n === n)}
          />
          <CurrencyField
            name="currency"
            label={text.fields.currency}
            without={home}
            value={account.currency}
            onChange={(currency) => set(n, { currency })}
          />
          <button type="button" className="small danger" onClick={() => set(n, null)}>
            {text.actions.remove}
          </button>
        </div>
      ))}
      <div className="buttons">
        <button
          type="button"
          className="small"
          onClick={() =>
            onEdit(
              changePlan(work, {
                accounts: [...accounts, { amount: "", currency: unused ?? "USD" }],
              }),
            )
          }
        >
          <span aria-hidden="true">+ </span>
          {text.forms.addAccount}
        </button>
      </div>
    </>
  );
}

/** The must-haves and the wishes. They are for the whole plan, so they belong to where it starts. */
function StartRules({ work, wrong, onEdit }: Pick<Props, "work" | "wrong" | "onEdit">) {
  const { rules } = work.plan;
  const { wishes } = work;
  const inside = wrong?.place.at === "rule" || wrong?.place.at === "wish";
  const save = (rules: Rule[], wishes: Wish[], tag?: string) =>
    onEdit({ ...changePlan(work, { rules }), wishes }, tag);
  const count = rules.length + wishes.length;
  /** The entry that has just gone to the other list. */
  const moved = useRef<string | null>(null);
  /** Changes, moves or removes the entry at a place in one of the two lists. */
  const at =
    <R extends Rule>(list: R[], n: number) =>
    (rule: R | null): R[] =>
      list.flatMap((old, k) => (k !== n ? [old] : rule ? [rule] : []));
  return (
    <Fold open={inside}>
      <summary>
        {text.rules.title}
        {count > 0 && ` (${count})`}
      </summary>
      {count === 0 && <p className="soft">{text.rules.none}</p>}
      {rules.map((rule, n) => (
        // Rules have no other name than their place in the list.
        <OneRule
          key={`rule-${n}`}
          work={work}
          rule={rule}
          title={rule.what || fill(text.rules.unnamed, { n: n + 1 })}
          complaint={complaintAt(wrong, (p) => p.at === "rule" && p.n === n)}
          onChange={(now, field) => save(at(rules, n)(now), wishes, field && `rule/${n}/${field}`)}
          onMove={() => {
            moved.current = `wish-${wishes.length}`;
            save(at(rules, n)(null), [...wishes, { ...rule, worth: "" }]);
          }}
          id={`rule-${n}`}
          moved={moved}
        />
      ))}
      {wishes.map((wish, n) => (
        <OneRule
          key={`wish-${n}`}
          work={work}
          rule={wish}
          title={wish.what || fill(text.rules.unnamed, { n: rules.length + n + 1 })}
          complaint={complaintAt(wrong, (p) => p.at === "wish" && p.n === n)}
          onChange={(now, field) =>
            save(rules, at(wishes, n)(now as Wish | null), field && `wish/${n}/${field}`)
          }
          onMove={() => {
            const { worth: _, ...rule } = wish;
            moved.current = `rule-${rules.length}`;
            save([...rules, rule as Rule], at(wishes, n)(null));
          }}
          id={`wish-${n}`}
          moved={moved}
        />
      ))}
      <div className="buttons">
        <button
          type="button"
          className="small"
          onClick={() =>
            save(
              [...rules, { kind: "weekly", what: "", use: "paid-work", atLeast: false, perWeek: "" }],
              wishes,
            )
          }
        >
          <span aria-hidden="true">+ </span>
          {text.rules.addWeekly}
        </button>
        <button
          type="button"
          className="small"
          onClick={() => save([...rules, { kind: "help", what: "", most: "" }], wishes)}
        >
          <span aria-hidden="true">+ </span>
          {text.rules.addHelp}
        </button>
      </div>
    </Fold>
  );
}

/** A must-have, or a wish if it says what keeping it is worth. */
function OneRule({
  work: { plan },
  rule,
  title,
  complaint,
  onChange,
  onMove,
  id,
  moved,
}: {
  work: Work;
  rule: Rule;
  title: string;
  complaint: Complaint;
  /** `field` names the field in which the user is typing. */
  onChange: (rule: Rule | null, field?: string) => void;
  /** Makes a wish of a must-have, or the other way round. */
  onMove: () => void;
  id: string;
  moved: RefObject<string | null>;
}) {
  const isWish = rule.worth !== undefined;
  const box = useRef<HTMLFieldSetElement>(null);
  // An entry that goes to the other list is drawn anew there, and the keyboard goes with it.
  useEffect(() => {
    if (moved.current !== id) return;
    moved.current = null;
    box.current?.querySelector<HTMLInputElement>("[type=radio]:checked")?.focus();
  }, [id, moved]);
  const set = (fields: Record<string, string | boolean | null>, field?: string) => {
    const kept = Object.entries({ ...rule, ...fields }).filter(([, v]) => v !== null);
    onChange(Object.fromEntries(kept) as Rule, field);
  };
  const typed = (
    name: string,
    label: string,
    more: {
      kind?: "decimal" | "date" | "money";
      currency?: string;
      hint?: string;
      sign?: ReturnType<typeof signOf>;
      optional?: boolean;
    } = {},
  ) => {
    const { optional, ...rest } = more;
    return (
      <TextField
        name={name}
        label={label}
        value={String(rule[name] ?? "")}
        onChange={(v) => set({ [name]: optional && v === "" ? null : v }, name)}
        complaint={complaint}
        {...(more.kind === "date" && { min: plan.start, max: plan.stop })}
        {...rest}
      />
    );
  };
  return (
    <fieldset className="rule fields" ref={box}>
      <legend>{title}</legend>
      {typed("what", text.rules.what)}
      <RadioField
        name="must"
        label={text.rules.must}
        value={isWish ? "wish" : "must"}
        onChange={onMove}
        options={[
          ["must", text.rules.isMust],
          ["wish", text.rules.isWish],
        ]}
      />
      {isWish &&
        typed("worth", text.rules.worth, {
          kind: "decimal",
          sign: signOf(plan.home),
          hint: text.rules.worthHint,
        })}
      {rule.kind === "weekly" ? (
        <>
          <SelectField
            name="use"
            label={text.fields.use}
            value={String(rule.use)}
            onChange={(use) => set({ use })}
            options={useOptions}
          />
          <RadioField
            name="atLeast"
            label={text.rules.bound}
            value={rule.atLeast ? "least" : "most"}
            onChange={(v) => set({ atLeast: v === "least" })}
            options={[
              ["least", text.rules.atLeast],
              ["most", text.rules.atMost],
            ]}
          />
          {typed("perWeek", perWeekLabel(String(rule.use)), { kind: "decimal" })}
          {typed("place", text.fields.place, { optional: true })}
          <div className="pair">
            {typed("day", text.rules.from, { kind: "date", optional: true })}
            {typed("until", text.rules.until, { kind: "date", optional: true })}
          </div>
          <small>{text.rules.wholePlan}</small>
        </>
      ) : (
        <>
          {typed("most", text.rules.most, { kind: "money", currency: plan.home, sign: signOf(plan.home) })}
          {typed("who", text.rules.who, { optional: true })}
        </>
      )}
      <div className="buttons">
        <button type="button" className="small danger" onClick={() => onChange(null)}>
          {text.actions.remove}
        </button>
      </div>
    </fieldset>
  );
}

/** The name of an option or outcome, how likely it is, and whether the user picks it. */
function BranchFields({ work, selected: { turns }, wrong, onEdit, onSelect }: Props) {
  const { plan, picks } = work;
  const branch = branchAt(plan.tree, turns);
  const before = turns.slice(0, -1);
  const next = stretchAt(plan.tree, before)?.next;
  const n = turns.at(-1) ?? 0;
  if (!branch || !next || next.kind === "stop") return null;
  const picked = next.kind === "choice" && picks[next.id] === n;
  const complaint = complaintAt(
    wrong,
    (p) => p.at === "branch" && sameTurns(p.turns, turns),
  );
  return (
    <div className="fields">
      <TextField
        name="label"
        label={text.forms.label}
        value={branch.label}
        onChange={(label) => onEdit(changeBranch(work, turns, { label }), `${turns}/label`)}
        complaint={complaint}
      />
      {"weight" in branch && next.kind === "event" && (
        <div className="weight">
          <WholeField
            name="weight"
            label={text.forms.weight}
            value={branch.weight}
            onChange={(weight) => onEdit(changeBranch(work, turns, { weight }), `${turns}/weight`)}
            hint={text.forms.weightHint}
            complaint={complaint}
          />
          <Share part={branch.weight} total={totalWeight(next.outcomes)} />
        </div>
      )}
      <div className="buttons">
        {next.kind === "choice" && (
          <button
            type="button"
            className="small"
            onClick={() => onEdit(pick(work, next.id, picked ? null : n))}
          >
            {picked ? text.forms.unpick : text.forms.pickThis}
          </button>
        )}
        <button
          type="button"
          className="small"
          onClick={() => {
            const label = fill(text.forms.copyLabel, { label: branch.label });
            onEdit(copyBranch(work, before, n, label));
            onSelect({ turns: [...before, branchesOf(next).length], part: "stretch" }, true);
          }}
        >
          {text.forms.copy}
        </button>
        <button
          type="button"
          className="small danger"
          disabled={branchesOf(next).length < 2}
          onClick={() => {
            onEdit(removeBranches(work, before, [n]));
            onSelect({ turns: before, part: "next" });
          }}
        >
          {text.forms.removeBranch}
        </button>
      </div>
      {next.kind === "choice" && groupOf(work, next.id).length > 1 && (
        <small>{text.forms.alikeOption}</small>
      )}
    </div>
  );
}

/** The rest of "3 in 4", and the same as a percentage and a bar. */
function Share({ part, total }: { part: number; total: number }) {
  return (
    <span>
      {fill(text.forms.weightTotal, { total })}{" "}
      <span
        className="share"
        style={{ "--share": `${total > 0 ? (100 * part) / total : 0}%` } as CSSProperties}
      >
        {percentText(percent(part, total).replace("%", ""))}
      </span>
    </span>
  );
}

const totalWeight = (outcomes: { weight: number }[]): number =>
  outcomes.reduce((sum, o) => sum + o.weight, 0);

/** Says which other choices the user cannot tell from this one. It is there only if some lie on other branches. */
function AlikeFields({
  work,
  choice,
  turns,
  wrong,
  onEdit,
}: Pick<Props, "work" | "wrong" | "onEdit"> & { choice: number; turns: Turns }) {
  if (choicesElsewhere(work, turns).length === 0) return null;
  const others = couldBeAlike(work, choice);
  const group = groupOf(work, choice);
  const complaint = complaintAt(
    wrong,
    (p) => p.at === "alike" && (work.alike[p.n] ?? []).includes(choice),
  );
  return (
    <section>
      <Fold open={others.length > 0}>
        <summary>{text.forms.alike}</summary>
        <fieldset className="ticks">
          <legend className="soft">
            {others.length > 0 ? text.forms.alikeIntro : text.forms.alikeNone}
          </legend>
          {others.map((other) => (
            <label className="tick" key={other.choice.id}>
              <input
                type="checkbox"
                checked={group.includes(other.choice.id)}
                onChange={(e) => onEdit(setAlike(work, choice, other.choice.id, e.target.checked))}
              />
              {fill(text.forms.alikeOne, {
                trail: trailText(labelsTo(work.plan.tree, other.turns)),
                name: other.choice.what || text.next.unnamed,
              })}
            </label>
          ))}
          {complaint && <small className="error">{complaint.message}</small>}
          {others.length > 0 && (
            <small>
              {group.length > 1 && `${text.forms.alikeSame} `}
              {text.forms.alikeUnticked}
            </small>
          )}
        </fieldset>
      </Fold>
    </section>
  );
}

/** The form for a choice of the user's, or for something that can happen. */
function NextForm({ work, selected: { turns }, wrong, onEdit, onSelect }: Props) {
  const { plan, picks } = work;
  const next = stretchAt(plan.tree, turns)?.next;
  if (!next || next.kind === "stop") return null;
  const isChoice = next.kind === "choice";
  const hidden = isHidden(work, turns);
  const branches = branchesOf(next);
  const complaint = complaintAt(wrong, (p) => p.at === "next" && sameTurns(p.turns, turns));
  const inBranch = (n: number) =>
    complaintAt(wrong, (p) => p.at === "branch" && sameTurns(p.turns, [...turns, n]));
  const tag = `${turns}/next`;
  const list: ReactNode = branches.map((branch, n) => (
    // Two branches may share a name, so the place is the only name.
    <li key={n}>
      <TextField
        name="label"
        label={fill(isChoice ? text.forms.optionLabel : text.forms.outcomeLabel, { n: n + 1 })}
        value={branch.label}
        onChange={(label) =>
          onEdit(changeBranch(work, [...turns, n], { label }), `${tag}/${n}/label`)
        }
        complaint={inBranch(n)}
      />
      {"weight" in branch && next.kind === "event" && (
        <div className="weight">
          <WholeField
            name="weight"
            label={text.forms.weight}
            value={branch.weight}
            onChange={(weight) =>
              onEdit(changeBranch(work, [...turns, n], { weight }), `${tag}/${n}/weight`)
            }
            complaint={inBranch(n)}
          />
          <Share part={branch.weight} total={totalWeight(next.outcomes)} />
        </div>
      )}
      <div className="buttons">
        <button
          type="button"
          className="small"
          aria-label={`${text.forms.edit} ${branch.label}`}
          onClick={() => onSelect({ turns: [...turns, n], part: "stretch" })}
        >
          {text.forms.edit}
        </button>
        <button
          type="button"
          className="small"
          aria-label={fill(text.punctuation.labelled, { name: text.forms.up, value: branch.label })}
          disabled={n === 0}
          onClick={() => onEdit(moveBranch(work, turns, n, n - 1))}
        >
          <span aria-hidden="true">↑</span>
        </button>
        <button
          type="button"
          className="small"
          aria-label={fill(text.punctuation.labelled, { name: text.forms.down, value: branch.label })}
          disabled={n === branches.length - 1}
          onClick={() => onEdit(moveBranch(work, turns, n, n + 1))}
        >
          <span aria-hidden="true">↓</span>
        </button>
      </div>
    </li>
  ));
  return (
    <>
      <div className="fields">
        <TextField
          name="what"
          label={isChoice ? text.forms.choiceName : text.forms.eventName}
          value={next.what}
          onChange={(what) => onEdit(changeNext(work, turns, { what }), `${tag}/what`)}
          complaint={complaint}
        />
        <TextField
          name="day"
          label={
            isChoice
              ? text.forms.choiceDay
              : hidden
                ? text.forms.eventDayHidden
                : text.forms.eventDay
          }
          hint={hidden ? text.forms.eventDayHiddenHint : undefined}
          kind="date"
          min={sinceDay(plan, turns)}
          max={plan.stop}
          value={next.day}
          onChange={(day) => onEdit(changeNext(work, turns, { day }), `${tag}/day`)}
          complaint={complaint}
        />
      </div>
      {isChoice && (
        <RadioField
          name="pick"
          label={text.forms.pick}
          value={String(picks[next.id] ?? "")}
          onChange={(v) => onEdit(pick(work, next.id, v === "" ? null : Number(v)))}
          options={[
            ...branches.map((b, n): [string, string] => [String(n), b.label]),
            ["", text.forms.leaveOpen],
          ]}
        />
      )}
      {isChoice && (
        <AlikeFields work={work} choice={next.id} turns={turns} wrong={wrong} onEdit={onEdit} />
      )}
      <section aria-labelledby="branches-title">
        <h3 id="branches-title">{isChoice ? text.forms.options : text.forms.outcomes}</h3>
        {isChoice ? (
          picks[next.id] === undefined && <small>{text.forms.openEqual}</small>
        ) : (
          <small>{text.forms.equalHint}</small>
        )}
        <ol className="branches">{list}</ol>
        {!isChoice && <small>{text.forms.weightHint}</small>}
        <div className="buttons">
          <button
            type="button"
            className="small"
            onClick={() => {
              const label = isChoice ? text.forms.optionLabel : text.forms.outcomeLabel;
              onEdit(addBranch(work, turns, fill(label, { n: branches.length + 1 })));
            }}
          >
            <span aria-hidden="true">+ </span>
            {isChoice ? text.forms.addOption : text.forms.addOutcome}
          </button>
          {next.kind === "event" && (
            <button
              type="button"
              className="small"
              disabled={next.outcomes.every((o) => o.weight === next.outcomes[0]?.weight)}
              onClick={() => onEdit(makeEqual(work, turns))}
            >
              {text.forms.makeEqual}
            </button>
          )}
          <button
            type="button"
            className="small danger"
            onClick={() => {
              onEdit(removeNext(work, turns));
              onSelect({ turns, part: "stretch" });
            }}
          >
            {text.forms.removeNext}
          </button>
        </div>
      </section>
    </>
  );
}
