import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { type Bank, type Range, type Work, isOld, rangeOf } from "./plan";
import { typedAmount } from "./numbers";
import { currencies, currencyName, fill, locale, shownDecimal, signOf, text, today, typedDecimal, word } from "./text";

/** What is wrong with one field, if anything. `asked` is for a person who pressed a button that needs the field. */
export type Complaint = { field: string; message: string; missing: boolean; asked?: boolean } | null;

type Common = {
  /** The name of the field in the plan. "Go there" finds the field by it. */
  name: string;
  label: string;
  hint?: string | undefined;
  complaint?: Complaint;
};

function Frame({
  name,
  label,
  hint,
  complaint,
  children,
}: Common & {
  children: (props: {
    id: string;
    name: string;
    "aria-describedby"?: string;
    "aria-invalid"?: true;
    "data-missing"?: true;
  }) => ReactNode;
}) {
  const id = useId();
  const [left, setLeft] = useState(false);
  const here = complaint?.field === name ? complaint : null;
  // A field that is still empty is not reported until the person has left it, or has asked to go on.
  const waiting = here?.missing === true && !here.asked && !left;
  const message = here && !waiting ? here.message : null;
  const about = [hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={message && here?.missing ? "field missing" : "field"} onBlur={() => setLeft(true)}>
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        name,
        ...(about && { "aria-describedby": about }),
        ...(message && { "aria-invalid": true as const }),
        ...(waiting && { "data-missing": true as const }),
      })}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {message && (
        <small id={`${id}-error`} className={here?.missing ? "todo" : "error"}>
          {message}
        </small>
      )}
    </div>
  );
}

/** A part of a form that can be folded away. It opens by itself when there is something to do in it,
 * and never closes by itself: the user may still be typing there. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const box = useRef<HTMLDetailsElement>(null);
  useLayoutEffect(() => {
    if (open && box.current) box.current.open = true;
  }, [open]);
  return <details ref={box}>{children}</details>;
}

type Typed = Common & {
  value: string;
  onChange: (value: string) => void;
  kind?: "text" | "decimal" | "whole" | "date" | "money" | undefined;
  /** The currency of a money field, in which the typed amount is read. Its `sign` must be the same currency. */
  currency?: string | undefined;
  /** The sign of a currency, shown where the language puts it. */
  sign?: ReturnType<typeof signOf> | undefined;
  min?: string | undefined;
  max?: string | undefined;
};

export function TextField({ value, onChange, kind = "text", currency = "", sign, min, max, ...common }: Typed) {
  // What the person types in a money field, kept as it is while it has the keyboard: the dot of a half-typed 1.100 must
  // not turn into a comma. It is shown only while it still means the amount of the plan, so that an undo is seen at once.
  const [draft, setDraft] = useState<string | null>(null);
  const money = kind === "money";
  const shown =
    money && draft !== null && typedAmount(draft, locale, currency) === value
      ? draft
      : kind === "decimal" || money
        ? shownDecimal(value)
        : value;
  return (
    <Frame {...common}>
      {(props) => (
        <span className="box">
          {sign && !sign.after && <span aria-hidden="true">{sign.sign}</span>}
          <input
            {...props}
            type={kind === "date" ? "date" : "text"}
            inputMode={kind === "decimal" || money ? "decimal" : kind === "whole" ? "numeric" : "text"}
            autoComplete="off"
            value={shown}
            min={min}
            max={max}
            onBlur={() => setDraft(null)}
            onChange={(e) => {
              if (money) {
                setDraft(e.target.value);
                onChange(typedAmount(e.target.value, locale, currency));
              } else {
                onChange(kind === "decimal" ? typedDecimal(e.target.value) : e.target.value);
              }
            }}
          />
          {sign?.after && (
            <span className="after" aria-hidden="true">
              {sign.sign}
            </span>
          )}
        </span>
      )}
    </Frame>
  );
}

/** A whole number. It is empty while the user is typing it. */
export function WholeField({
  value,
  onChange,
  ...common
}: Common & { value: number; onChange: (value: number) => void }) {
  const change = (typed: string) => /^\d{0,6}$/.test(typed) && onChange(Number(typed));
  return (
    <TextField {...common} kind="whole" value={value === 0 ? "" : String(value)} onChange={change} />
  );
}

export function SelectField({
  value,
  onChange,
  options,
  ...common
}: Common & { value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return (
    <Frame {...common}>
      {(props) => (
        <select {...props} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([option, label]) => (
            <option key={option} value={option}>
              {label}
            </option>
          ))}
        </select>
      )}
    </Frame>
  );
}

export function CurrencyField({
  without,
  ...props
}: Common & { value: string; onChange: (value: string) => void; without?: string }) {
  const codes = currencies.filter((code) => code !== without);
  if (props.value && !codes.includes(props.value)) codes.unshift(props.value);
  return <SelectField {...props} options={codes.map((code) => [code, currencyName(code)])} />;
}

/** Two or more buttons of which one is on. */
export function RadioField<V extends string>({
  label,
  name,
  value,
  onChange,
  options,
}: {
  label: string;
  name: string;
  value: V;
  onChange: (value: V) => void;
  options: [V, string][];
}) {
  const id = useId();
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="radios">
        {options.map(([option, words]) => (
          <label key={option}>
            <input
              type="radio"
              name={`${name}-${id}`}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            {words}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** How the bank converts a currency. */
export function RateFields({
  currency,
  home,
  units,
  feePercent,
  onChange,
  complaint = null,
  children,
}: {
  currency: string;
  home: string;
  units: string;
  feePercent: string;
  onChange: (fields: { units?: string; feePercent?: string }) => void;
  complaint?: Complaint;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="pair">
        <TextField
          name="units"
          label={fill(text.fields.units, { foreign: currency, home })}
          kind="decimal"
          value={units}
          onChange={(units) => onChange({ units })}
          complaint={complaint}
        />
        <TextField
          name="feePercent"
          label={text.fields.feePercent}
          kind="decimal"
          value={feePercent}
          onChange={(feePercent) => onChange({ feePercent })}
          complaint={complaint}
        />
      </div>
      {children}
    </>
  );
}

/** What the bank does when the balance is below zero, and with savings. */
export function BankFields({
  home,
  terms,
  onChange,
  complaint = null,
}: {
  home: string;
  terms: Readonly<Record<string, unknown>>;
  onChange: (fields: Bank) => void;
  complaint?: Complaint;
}) {
  const field = (
    name: "overdraft" | "overdraftPercent" | "savingsAbove" | "savingsPercent",
    label: string,
    isMoney: boolean,
    hint?: string,
  ) => (
    <TextField
      name={name}
      label={label}
      kind={isMoney ? "money" : "decimal"}
      currency={home}
      sign={isMoney ? signOf(home) : undefined}
      value={String(terms[name] ?? "")}
      onChange={(value) => onChange({ [name]: value })}
      hint={hint}
      complaint={complaint}
    />
  );
  return (
    <>
      <div className="pair">
        {field("overdraft", text.fields.overdraft, true)}
        {field("overdraftPercent", text.fields.overdraftPercent, false)}
      </div>
      <div className="pair">
        {field("savingsPercent", text.fields.savingsPercent, false)}
        {field("savingsAbove", text.fields.savingsAbove, true)}
      </div>
    </>
  );
}

/** Lets a rate turn out differently: a box to tick, and then the two ends of its range. */
export function RangeFields({
  work,
  rate,
  usual,
  onRange,
  complaint,
}: {
  work: Work;
  /** Says which rate it is. Its ends are not used. */
  rate: Range;
  /** The rate in the plan, with which a new range starts. */
  usual: string;
  onRange: (range: Range, there: boolean) => void;
  complaint: (range: Range) => Complaint;
}) {
  const range = rangeOf(work, rate);
  const end = (name: "low" | "high", label: string) =>
    range && (
      <TextField
        name={name}
        label={label}
        kind="decimal"
        value={range[name]}
        onChange={(value) => onRange({ ...range, [name]: value }, true)}
        complaint={complaint(range)}
      />
    );
  return (
    <div className="range">
      <label className="tick">
        <input
          type="checkbox"
          checked={range !== undefined}
          onChange={(e) => onRange({ ...rate, low: usual, high: usual }, e.target.checked)}
        />
        {text.forms.mayChange}
      </label>
      {range && (
        <>
          <div className="pair">
            {end("low", text.forms.low)}
            {end("high", text.forms.high)}
          </div>
          <small>{text.forms.rangeHint}</small>
        </>
      )}
    </div>
  );
}

/** Where a number comes from, and when it was last true. */
export function Origin({
  source,
  sourceDay,
  onChange,
  complaint = null,
}: {
  source: unknown;
  sourceDay: unknown;
  onChange: (fields: { source?: string; sourceDay?: string }) => void;
  complaint?: Complaint;
}) {
  const old = isOld(sourceDay, today());
  return (
    <Fold open={old || complaint?.field === "sourceDay"}>
      <summary>
        {text.fields.origin}
        {old && <span className="tag">{text.forms.old}</span>}
      </summary>
      <div className="fields">
        <TextField
          name="source"
          label={text.fields.source}
          value={String(source ?? "")}
          onChange={(source) => onChange({ source })}
        />
        <TextField
          name="sourceDay"
          label={text.fields.sourceDay}
          kind="date"
          value={String(sourceDay ?? "")}
          onChange={(sourceDay) => onChange({ sourceDay })}
          complaint={complaint}
        />
        {old && (
          <div className="buttons">
            <button
              type="button"
              className="small"
              onClick={() => onChange({ sourceDay: today() })}
            >
              {text.forms.stillTrue}
            </button>
          </div>
        )}
      </div>
    </Fold>
  );
}

export const useOptions = Object.entries(text.uses);

/** Hours or days, depending on what the time is for. */
export const perWeekLabel = (use: string): string =>
  use === "rest" || use === "living" ? text.fields.perWeekDays : text.fields.perWeek;

export const itemKind = (kind: string): string => word(text.items, kind);
