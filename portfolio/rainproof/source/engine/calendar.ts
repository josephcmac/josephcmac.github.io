/**
 * Dates.
 *
 * A date is a day number: whole days since 1 January 1970, which is day 0. The conversions are those of
 * `Rainproof/Calendar.lean`, in whole numbers only.
 */

/** Days since 1 January 1970. */
export type Day = number;

export type Date_ = { readonly year: number; readonly month: number; readonly day: number };

/** The rest of a division, from 0 up. */
const rest = (a: number, b: number): number => ((a % b) + b) % b;

/** A quotient, rounded down. The rest is taken away first, so the division comes out even. */
const quotient = (a: number, b: number): number => (a - rest(a, b)) / b;

/** The day number of a date. The year is taken to start in March, so that a leap day comes last. */
export function dayOf({ year, month, day }: Date_): Day {
  const y = month <= 2 ? year - 1 : year;
  const era = quotient(y, 400);
  const yearOfEra = y - era * 400;
  const dayOfYear = quotient(153 * rest(month + 9, 12) + 2, 5) + day - 1;
  return (
    era * 146097 +
    (yearOfEra * 365 + quotient(yearOfEra, 4) - quotient(yearOfEra, 100) + dayOfYear) -
    719468
  );
}

/** The date of a day number. */
export function dateOf(n: Day): Date_ {
  const z = n + 719468;
  const era = quotient(z, 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = quotient(
    dayOfEra - quotient(dayOfEra, 1460) + quotient(dayOfEra, 36524) - quotient(dayOfEra, 146096),
    365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + quotient(yearOfEra, 4) - quotient(yearOfEra, 100));
  const marchMonth = quotient(5 * dayOfYear + 2, 153);
  const month = marchMonth < 10 ? marchMonth + 3 : marchMonth - 9;
  const year = yearOfEra + era * 400;
  return {
    year: month <= 2 ? year + 1 : year,
    month,
    day: dayOfYear - quotient(153 * marchMonth + 2, 5) + 1,
  };
}

/** A date is real if it survives the trip to a day number and back. 30 February does not. */
export function isReal(date: Date_): boolean {
  const back = dateOf(dayOf(date));
  return back.year === date.year && back.month === date.month && back.day === date.day;
}

/** The first day of a month. Months are counted from January of the year 0. */
export const monthStart = (month: number): Day =>
  dayOf({ year: quotient(month, 12), month: rest(month, 12) + 1, day: 1 });

/** The month that a day is in, counted from January of the year 0. */
export function monthOf(day: Day): number {
  const { year, month } = dateOf(day);
  return year * 12 + (month - 1);
}

/** The same day of the month, `k` months later, or earlier when `k` is negative. In a month that is too short, it is
 * the last day: a month after 31 January is 28 or 29 February. */
export function monthLater(day: Day, k: number): Day {
  const month = monthOf(day) + k;
  return Math.min(monthStart(month) + dateOf(day).day - 1, monthStart(month + 1) - 1);
}

/** The dates of something that happens on `first` and then every month, up to `last`. */
export function monthly(first: Day, last: Day): Day[] {
  const dates: Day[] = [];
  for (let k = 0; ; k += 1) {
    const day = monthLater(first, k);
    if (day > last) return dates;
    dates.push(day);
  }
}

/** Part of a plan's time: a week, or what is left of one at either end of the plan. */
export type Week = { readonly first: Day; readonly last: Day };

/** The weeks from Monday to Sunday that cover the days from `start` to `stop`. The first and the last are cut to those
 * days. Day 0 was a Thursday. */
export function weeksOf(start: Day, stop: Day): Week[] {
  const weeks: Week[] = [];
  const one = quotient(start + 3, 7);
  for (let k = 0; k <= quotient(stop + 3, 7) - one; k += 1) {
    const monday = 7 * (one + k) - 3;
    weeks.push({ first: Math.max(start, monday), last: Math.min(stop, monday + 6) });
  }
  return weeks;
}

/** How many days two periods share. Both ends of a period belong to it. */
export const sharedDays = (first1: Day, last1: Day, first2: Day, last2: Day): number =>
  Math.max(0, Math.min(last1, last2) - Math.max(first1, first2) + 1);

/** Interest is charged and paid on the first of each month. */
export const isPosting = (day: Day): boolean => dateOf(day).day === 1;

/** A date as `2027-03-01`. */
export function writeDay(n: Day): string {
  const { year, month, day } = dateOf(n);
  const two = (part: number) => String(part).padStart(2, "0");
  return `${String(year).padStart(4, "0")}-${two(month)}-${two(day)}`;
}
