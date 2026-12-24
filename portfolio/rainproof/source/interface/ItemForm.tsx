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
import {
  type Item,
  type Quote,
  type Range,
  type Turns,
  type Work,
  isOwed,
  loansAt,
  sinceDay,
  taxYearOf,
} from "./plan";
import { signOf, text } from "./text";

type Fields = Record<string, string | number | boolean | null>;

/** Takes away the fields that the user emptied. */
const noneEmpty = (fields: object): Fields =>
  Object.fromEntries(Object.entries(fields).map(([name, v]) => [name, v === "" ? null : v]));

/** The form for one thing that happens. */
export function ItemForm({
  work,
  turns,
  item,
  onChange,
  onQuote,
  complaint,
  quoteComplaint,
  onRange,
  rangeComplaint,
}: {
  work: Work;
  turns: Turns;
  item: Item;
  onChange: (fields: Fields) => void;
  onQuote: (currency: string, fields: Partial<Quote>) => void;
  complaint: Complaint;
  quoteComplaint: { currency: string; complaint: Complaint } | null;
  onRange: (range: Range, there: boolean) => void;
  rangeComplaint: (range: Range) => Complaint;
}) {
  const { plan } = work;
  const { kind } = item;
  const since = sinceDay(plan, turns);
  const currency = typeof item.currency === "string" ? item.currency : plan.home;
  const quote = plan.quotes.find((q) => q.currency === currency);
  const has = (name: string) => item[name] !== undefined;
  const value = (name: string) => String(item[name] ?? "");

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
    const inPlan = name !== "first" && name !== "payBack";
    return (
      <TextField
        key={name}
        name={name}
        label={label}
        value={value(name)}
        onChange={(v) => onChange({ [name]: optional && v === "" ? null : v })}
        complaint={complaint}
        {...(more.kind === "date" && inPlan && { min: since, max: plan.stop })}
        {...rest}
      />
    );
  };
  const amount = (name: string, label: string, more: { hint?: string; optional?: boolean } = {}) =>
    typed(name, label, { kind: "money", currency, sign: signOf(currency), ...more });
  const percent = (name: string, label: string, optional = false) =>
    typed(name, label, { kind: "decimal", optional });
  const day = (name: string, label: string, more: { hint?: string; optional?: boolean } = {}) =>
    typed(name, label, { kind: "date", ...more });

  const what = typed("what", text.fields.what);
  const loans = loansAt(plan, turns);
  const whichLoan = (
    <SelectField
      name="loan"
      label={text.fields.loan}
      value={value("loan")}
      onChange={(v) => onChange({ loan: Number(v) })}
      options={loans.map((l) => [String(l.id), l.what || itemKind("loan")])}
      complaint={complaint}
    />
  );
  const inCurrency = (
    <>
      <CurrencyField
        name="currency"
        label={text.fields.currency}
        value={currency}
        onChange={(v) => onChange({ currency: v === plan.home ? null : v })}
        complaint={complaint}
      />
      {currency !== plan.home && quote && (
        <RateFields
          currency={currency}
          home={plan.home}
          units={quote.units}
          feePercent={quote.feePercent}
          onChange={(fields) => onQuote(currency, fields)}
          complaint={quoteComplaint?.currency === currency ? quoteComplaint.complaint : null}
        />
      )}
    </>
  );
  const repeats = (
    <>
      <RadioField
        name="repeat"
        label={text.fields.repeat}
        value={has("until") ? "monthly" : "once"}
        onChange={(v) => onChange({ until: v === "once" ? null : plan.stop })}
        options={[
          ["once", text.fields.once],
          ["monthly", text.fields.monthly],
        ]}
      />
      <div className="pair">
        {day("day", has("until") ? text.fields.dayFirst : text.fields.day)}
        {has("until") && day("until", text.fields.until)}
      </div>
    </>
  );
  const byBands = item.taxBands === true;
  const tax = (
    <>
      {(byBands || taxYearOf(plan).bands.length > 0) && (
        <RadioField
          name="taxed"
          label={text.fields.taxed}
          value={byBands ? "bands" : "share"}
          onChange={(v) =>
            onChange(v === "bands" ? { taxBands: true, taxPercent: null } : { taxBands: null })
          }
          options={[
            ["share", text.fields.taxShare],
            ["bands", text.fields.taxBands],
          ]}
        />
      )}
      {!byBands &&
        typed("taxPercent", text.fields.taxPercent, {
          kind: "decimal",
          optional: true,
          hint: text.fields.taxPercentHint,
        })}
    </>
  );
  const more = (names: string[], children: React.ReactNode) => (
    <Fold open={names.some((n) => complaint?.field === n || has(n))}>
      <summary>{text.fields.more}</summary>
      <div className="fields">{children}</div>
    </Fold>
  );

  return (
    <div className="fields">
      {(kind === "income" || kind === "bill") && (
        <>
          {what}
          {amount("amount", text.fields.amount)}
          {inCurrency}
          {repeats}
          {kind === "income" && tax}
        </>
      )}
      {kind === "help" && (
        <>
          {what}
          {typed("who", text.fields.who)}
          {amount("amount", text.fields.amount)}
          {inCurrency}
          {day("day", text.fields.day)}
          {day("payBack", text.fields.payBack, { hint: text.fields.payBackHint, optional: true })}
        </>
      )}
      {kind === "loan" && (
        <>
          {what}
          {isOwed(item) ? (
            <TextField
              name="amount"
              label={text.fields.amount}
              kind="money"
              currency={currency}
              sign={signOf(currency)}
              value={value("amount")}
              onChange={(v) => onChange({ amount: v, setUpFee: v })}
              complaint={complaint}
            />
          ) : (
            amount("amount", text.fields.amount)
          )}
          <div className="field">
            <label className="tick">
              <input
                type="checkbox"
                checked={isOwed(item)}
                onChange={(e) =>
                  onChange(
                    e.target.checked
                      ? { setUpFee: value("amount"), day: since }
                      : { setUpFee: null },
                  )
                }
              />
              {text.fields.owed}
            </label>
            {isOwed(item) && <small>{text.fields.owedHint}</small>}
          </div>
          {inCurrency}
          {!isOwed(item) && day("day", text.fields.day)}
          {percent("yearlyPercent", text.fields.yearlyPercent)}
          <div className="pair">
            <WholeField
              name="payments"
              label={text.fields.payments}
              value={Number(item.payments)}
              onChange={(payments) => onChange({ payments })}
              complaint={complaint}
            />
            {day("first", text.fields.first)}
          </div>
          <RangeFields
            work={work}
            rate={{ rate: "loan", loan: Number(item.id), low: "", high: "" }}
            usual={value("yearlyPercent")}
            onRange={onRange}
            complaint={rangeComplaint}
          />
          {more(
            ["instalment", "setUpFee", "earlyPercent", "lateFee"],
            <>
              {amount("instalment", text.fields.instalment, {
                hint: text.fields.instalmentHint,
                optional: true,
              })}
              {!isOwed(item) && amount("setUpFee", text.fields.setUpFee, { optional: true })}
              {percent("earlyPercent", text.fields.earlyPercent, true)}
              {amount("lateFee", text.fields.lateFee, { optional: true })}
            </>,
          )}
        </>
      )}
      {kind === "loan-rate" && (
        <>
          {what}
          {whichLoan}
          {day("day", text.fields.day)}
          {percent("yearlyPercent", text.fields.yearlyPercent)}
        </>
      )}
      {kind === "repay-early" && (
        <>
          {what}
          {whichLoan}
          {day("day", text.fields.day)}
        </>
      )}
      {kind === "exchange" && (
        <>
          {what}
          <SelectField
            name="currency"
            label={text.fields.currency}
            value={value("currency")}
            onChange={(v) => onChange({ currency: v })}
            options={plan.quotes.map((q) => [q.currency, q.currency])}
            complaint={complaint}
          />
          {day("day", text.fields.day)}
          <RateFields
            currency={value("currency")}
            home={plan.home}
            units={value("units")}
            feePercent={value("feePercent")}
            onChange={onChange}
            complaint={complaint}
          />
        </>
      )}
      {kind === "bank" && (
        <>
          {what}
          {day("day", text.fields.dayFrom)}
          <BankFields
            home={plan.home}
            terms={item}
            onChange={(fields) => onChange(noneEmpty(fields))}
            complaint={complaint}
          />
          <small>{text.fields.bankHint}</small>
        </>
      )}
      {kind === "time" && (
        <>
          {what}
          <SelectField
            name="use"
            label={text.fields.use}
            value={value("use")}
            onChange={(v) => onChange({ use: v })}
            options={useOptions}
            complaint={complaint}
          />
          {typed("perWeek", perWeekLabel(value("use")), { kind: "decimal" })}
          {typed("place", text.fields.place)}
          <div className="pair">
            {day("day", text.rules.from)}
            {day("until", text.fields.until)}
          </div>
        </>
      )}
      <Origin
        source={item.source}
        sourceDay={item.sourceDay}
        onChange={(fields) =>
          onChange(noneEmpty(fields))
        }
        complaint={complaint}
      />
    </div>
  );
}
