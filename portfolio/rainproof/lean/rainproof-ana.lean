/-
Rainproof in one file: definitions and theorems about plans of money and life.

Check it with Lean and nothing else:

    lean +leanprover/lean4:v4.37.1 THIS-FILE.lean

If Lean prints no error, every theorem in it is proved. It uses only what comes with Lean, and none of its theorems
is taken for granted: there is no `sorry` and no axiom besides the three usual ones of Lean.

This file was joined from 55 modules of Rainproof (version 56df8d6). Their text is unchanged. Each one is in a
section that has its name in front. The last section is what the page adds.

This file gives no financial, tax or legal advice and comes with no warranty. A proof is about the definitions and the
numbers in the file, not about what will happen. The terms are at https://josephcmac.github.io/terms/.

Licensed under the Apache License, Version 2.0. You may not use this file except in compliance with the License, which
is at http://www.apache.org/licenses/LICENSE-2.0.
-/

/- ========================================================================== -/
/- Rainproof/Calendar.lean -/

section

/-!
# Dates

A date is a day number: whole days since 1 January 1970, which is day 0. The conversion to and
from year, month and day is our own, because the core uses nothing that a theorem could not
unfold. The tests compare it with `Std.Time` on every day from 1900 to 2199.
-/

namespace Rainproof

/-- Days since 1 January 1970. -/
abbrev Day := Int

/-- A calendar date in the Gregorian calendar. -/
structure Date where
  year : Int
  month : Int
  day : Int
deriving Repr, DecidableEq

/-- The day number of a date. The year is taken to start in March, so that a leap day comes last. -/
def Date.toDay (d : Date) : Day :=
  let y := if d.month ≤ 2 then d.year - 1 else d.year
  let era := y / 400
  let yearOfEra := y - era * 400
  let dayOfYear := (153 * ((d.month + 9) % 12) + 2) / 5 + d.day - 1
  era * 146097 + (yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear) - 719468

/-- The date of a day number. -/
def Date.ofDay (n : Day) : Date :=
  let z := n + 719468
  let era := z / 146097
  let dayOfEra := z - era * 146097
  let yearOfEra := (dayOfEra - dayOfEra / 1460 + dayOfEra / 36524 - dayOfEra / 146096) / 365
  let dayOfYear := dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
  let marchMonth := (5 * dayOfYear + 2) / 153
  let month := if marchMonth < 10 then marchMonth + 3 else marchMonth - 9
  let year := yearOfEra + era * 400
  { year := if month ≤ 2 then year + 1 else year
    month := month
    day := dayOfYear - (153 * marchMonth + 2) / 5 + 1 }

/-- A date is real if it survives the trip to a day number and back. 30 February does not. -/
def Date.isReal (d : Date) : Bool := Date.ofDay d.toDay == d

/-- The same day of the month, `k` months later, or earlier when `k` is negative. In a month that
is too short, it is the last day: a month after 31 January is 28 or 29 February. -/
def monthLater (d : Day) (k : Int) : Day :=
  let from_ := Date.ofDay d
  let months := from_.year * 12 + (from_.month - 1) + k
  let year := months / 12
  let month := months % 12 + 1
  let monthStart := (Date.mk year month 1).toDay
  let nextStart := (if month = 12 then Date.mk (year + 1) 1 1 else Date.mk year (month + 1) 1).toDay
  min (monthStart + from_.day - 1) (nextStart - 1)

/-- The dates of something that happens on `first` and then every month, up to `last`. No month is
shorter than 28 days, which bounds how many there can be. -/
def monthly (first last : Day) : List Day :=
  let dates := (List.range ((last - first).toNat / 28 + 1)).map fun (k : Nat) => monthLater first k
  dates.filter (· ≤ last)

/-- Part of a plan's time: a week, or what is left of one at either end of the plan. -/
structure Week where
  first : Day
  last : Day
deriving Repr, DecidableEq

/-- The weeks from Monday to Sunday that cover the days from `start` to `stop`. The first and the
last are cut to those days. Day 0 was a Thursday. -/
def weeksOf (start stop : Day) : List Week :=
  let one := (start + 3) / 7
  (List.range ((stop + 3) / 7 - one + 1).toNat).map fun (k : Nat) =>
    let monday := 7 * (one + k) - 3
    { first := max start monday, last := min stop (monday + 6) }

/-- How many days two periods share. Both ends of a period belong to it. -/
def sharedDays (first₁ last₁ first₂ last₂ : Day) : Nat :=
  (min last₁ last₂ - max first₁ first₂ + 1).toNat

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Money.lean -/

section

/-!
# Money

Money is a whole number of the currency's smallest unit. Rates and shares are exact fractions. No
floating point is used anywhere.
-/

namespace Rainproof

/-- A signed amount in the smallest unit of the home currency: cents, for euros. -/
abbrev Cents := Int

/-- `amount × share`, rounded down to a whole unit. This is how money that comes in is rounded. The
share must not be negative. -/
def timesDown (amount : Nat) (share : Rat) : Nat := amount * share.num.toNat / share.den

/-- `amount × share`, rounded up to a whole unit. This is how money that goes out is rounded. The
share must not be negative. -/
def timesUp (amount : Nat) (share : Rat) : Nat :=
  (amount * share.num.toNat + (share.den - 1)) / share.den

/-- An amount in some currency, in that currency's smallest unit. -/
structure Money where
  amount : Nat
  currency : String
deriving Repr, DecidableEq

/-- What the bank does with one foreign currency. -/
structure Quote where
  currency : String
  /-- How many of the currency's smallest units one smallest unit of home money buys: 1.0690 for
  US dollars, when a euro buys US$1.0690. -/
  units : Rat
  /-- The bank keeps this share of money that comes in, and adds it to money that goes out. -/
  fee : Rat
deriving Repr, DecidableEq

/-- What a foreign amount is worth when it arrives: after the fee, rounded down. -/
def Quote.valueIn (q : Quote) (amount : Nat) : Nat := timesDown amount ((1 - q.fee) / q.units)

/-- What a foreign amount costs when it is paid: with the fee, rounded up. -/
def Quote.valueOut (q : Quote) (amount : Nat) : Nat := timesUp amount ((1 + q.fee) / q.units)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/File/Text.lean -/

section

/-!
# Money, rates and dates as text

The browser sends what the user typed and shows what Lean returns, so that it never holds an
amount as a number. The text here is neutral (`-400.01`, `2027-05-01`). The browser adds the
currency sign and the words.

`Rainproof/Proofs/Text.lean` proves that every amount, rate and date is read back as it was written.
-/

namespace Rainproof

/-! ## Currencies -/

def withoutDecimals : List String :=
  "BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF".splitOn " "

def withThreeDecimals : List String := "BHD IQD JOD KWD LYD OMR TND".splitOn " "

def withTwoDecimals : List String :=
  ("AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BRL BSD BTN BWP BYN BZD CAD CDF " ++
   "CHF CNY COP CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD " ++
   "HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA " ++
   "MKD MMK MNT MOP MRU MUR MVR MWK MXN MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN " ++
   "QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP " ++
   "TRY TTD TWD TZS UAH USD UYU UZS VES WST XCD XCG YER ZAR ZMW ZWG").splitOn " "

/-- How many decimals amounts in a currency have (ISO 4217). `none` for a code that is not known, so
that a mistyped currency is refused. -/
def decimalsOf? (currency : String) : Option Nat :=
  if withTwoDecimals.contains currency then some 2
  else if withoutDecimals.contains currency then some 0
  else if withThreeDecimals.contains currency then some 3
  else none

/-! ## Numbers -/

/-- The text without the spaces at both ends. -/
def trimmed (s : String) : List Char :=
  ((s.toList.dropWhile Char.isWhitespace).reverse.dropWhile Char.isWhitespace).reverse

/-- Reads the whole part and at most `decimals` decimals, as a number of the smallest unit. -/
def readAmount (decimals : Nat) (cs : List Char) : Option Nat :=
  let whole := cs.takeWhile Char.isDigit
  if whole = [] ∨ 13 < whole.length then none
  else
    let units := Nat.ofDigitChars 10 whole 0 * 10 ^ decimals
    match cs.dropWhile Char.isDigit with
    | [] => some units
    | '.' :: part =>
      if part = [] ∨ decimals < part.length ∨ !part.all Char.isDigit then none
      else some (units + Nat.ofDigitChars 10 part 0 * 10 ^ (decimals - part.length))
    | _ => none

/-- Reads an amount that is not negative, such as `1100` or `1100.5`, exactly. Anything else is
refused, thousands separators included, because `1,100` means different things in different
countries. -/
def parseAmount? (decimals : Nat) (s : String) : Option Nat := readAmount decimals (trimmed s)

/-- Reads an amount that may be negative, such as `-400.01`. -/
def parseSigned? (decimals : Nat) (s : String) : Option Int :=
  match trimmed s with
  | '-' :: cs => (readAmount decimals cs).map fun (n : Nat) => -(n : Int)
  | cs => (readAmount decimals cs).map fun (n : Nat) => (n : Int)

/-- Reads a whole number of at most 40 digits. -/
def readWhole (cs : List Char) : Option Nat :=
  if cs = [] ∨ 40 < cs.length ∨ !cs.all Char.isDigit then none
  else some (Nat.ofDigitChars 10 cs 0)

/-- Reads a fraction such as `1069/1000`. -/
def readFraction (cs : List Char) : Option Rat := do
  let above ← readWhole (cs.takeWhile (· ≠ '/'))
  let below ← readWhole ((cs.dropWhile (· ≠ '/')).drop 1)
  if below = 0 then none else some (mkRat above below)

/-- Reads a rate that is not negative, such as `1.0690` or `1069/1000`, as an exact fraction. -/
def parseRate? (s : String) : Option Rat :=
  match readAmount 12 (trimmed s) with
  | some n => some (mkRat n (10 ^ 12))
  | none => readFraction (trimmed s)

/-- Reads a percentage, such as `12` or `2.75`, as an exact fraction. -/
def parsePercent? (s : String) : Option Rat := (parseRate? s).map (· / 100)

/-- The digits of a number, with zeros in front to make them `width` long. -/
def pad (width : Nat) (n : Nat) : List Char :=
  let digits := Nat.toDigits 10 n
  List.replicate (width - digits.length) '0' ++ digits

/-- Writes an amount that is not negative, with all its decimals: `400.01`. -/
def writeAmount (decimals n : Nat) : List Char :=
  Nat.toDigits 10 (n / 10 ^ decimals) ++
    if decimals = 0 then [] else '.' :: pad decimals (n % 10 ^ decimals)

/-- Writes an amount with all its decimals: `-400.01`. -/
def formatAmount (decimals : Nat) (c : Int) : String :=
  String.ofList (if c < 0 then '-' :: writeAmount decimals c.natAbs else writeAmount decimals c.natAbs)

/-- Writes an exact fraction as `3/4`, or as `1` when it is whole. -/
def formatRat (q : Rat) : String :=
  if q.den = 1 then toString q.num else s!"{q.num}/{q.den}"

/-- Writes a rate that is not negative, with as few decimals as it needs, or as a fraction if no
decimals are enough: `1.069`, `1/3`. -/
def formatRate (q : Rat) : String :=
  let decimal := (List.range 13).findSome? fun k =>
    let scaled := q * (10 ^ k : Nat)
    if scaled.den = 1 then some (formatAmount k scaled.num) else none
  let fraction := String.ofList (Nat.toDigits 10 q.num.toNat ++ '/' :: Nat.toDigits 10 q.den)
  match decimal with
  -- The proof that rates are read back only needs this check.
  | some s => if parseRate? s = some q then s else fraction
  | none => fraction

/-- Writes a share as a percentage: `2.75`. -/
def formatPercent (q : Rat) : String := formatRate (q * 100)

/-- Writes an average in full if at most four more decimals are enough, and says whether it did. If
not, it is rounded down. -/
def formatAverage (decimals : Nat) (q : Rat) : String × Bool :=
  let fits := (List.range 5).find? fun more => (q * (10 ^ more : Nat)).den = 1
  match fits with
  | some more => (formatAmount (decimals + more) (q * (10 ^ more : Nat)).num, true)
  | none => (formatAmount decimals q.floor, false)

/-! ## Dates -/

/-- The number that these digits write, if all of them are digits. -/
def digits? (cs : List Char) : Option Int :=
  if cs.all Char.isDigit then some (Nat.ofDigitChars 10 cs 0) else none

/-- The day number of a date, if it exists and lies between 1900 and 2199. -/
def Date.toDay? (d : Date) : Option Day :=
  if 1900 ≤ d.year ∧ d.year ≤ 2199 ∧ 1 ≤ d.month ∧ d.month ≤ 12 ∧ d.isReal then some d.toDay
  else none

/-- Reads a date such as `2027-05-01`. Dates that do not exist are refused. -/
def parseDay? (s : String) : Option Day :=
  match s.toList with
  | [y₁, y₂, y₃, y₄, '-', m₁, m₂, '-', d₁, d₂] => do
    Date.toDay? {
      year := ← digits? [y₁, y₂, y₃, y₄], month := ← digits? [m₁, m₂], day := ← digits? [d₁, d₂] }
  | _ => none

/-- Writes a date as `2027-05-01`. -/
def formatDay (n : Day) : String :=
  let d := Date.ofDay n
  String.ofList (pad 4 d.year.toNat ++ '-' :: (pad 2 d.month.toNat ++ '-' :: pad 2 d.day.toNat))

/-! ## What can be written -/

/-- An amount below ten million million, in a currency with this many decimals. -/
def fitsAmount (decimals n : Nat) : Bool := decide (n < 10 ^ 13 * 10 ^ decimals)

/-- A rate that is not negative, with at most 40 digits above and below the line. -/
def fitsRate (q : Rat) : Bool := decide (0 ≤ q ∧ q.num.toNat < 10 ^ 40 ∧ q.den < 10 ^ 40)

/-- A day between 1900 and 2199. -/
def fitsDay (n : Day) : Bool :=
  decide (1900 ≤ (Date.ofDay n).year ∧ (Date.ofDay n).year ≤ 2199)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/File/Doc.lean -/

section

/-!
# Documents

A plan is saved as JSON, and the browser sends JSON. Lean does not show that its own reader of JSON
ends, so nothing can be proved about it. This one is small and total, and `parse_print` in
`Rainproof/Proofs/Doc.lean` proves that it reads back exactly what was written.

It accepts all of JSON except numbers that are not whole. Rainproof writes amounts and rates as
text, so that no program on the way can round them.
-/

namespace Rainproof

/-- Something in a request or in a file that Rainproof cannot use. The words for each code are in
the browser's text file, so that they can be translated. -/
structure InputError where
  /-- For example `missing`, `not-money` or `not-a-date`. -/
  code : String
  /-- For example `plan.tree.next.outcomes[1].weight`. -/
  place : String := ""
  found : String := ""
deriving Repr, DecidableEq

/-- Reading something, which may fail. -/
abbrev Read := Except InputError

/-- A JSON document in which every number is whole. -/
inductive Doc where
  | null
  | bool (b : Bool)
  | num (n : Int)
  | str (s : String)
  | arr (items : List Doc)
  | obj (fields : List (String × Doc))
deriving Inhabited

namespace Doc

/-! ## Writing

Each function writes in front of `rest`, so that nothing is copied twice. -/

/-- A character inside a string. Quotes, backslashes and control characters need an escape. -/
def writeChar (c : Char) (rest : List Char) : List Char :=
  if c = '"' then '\\' :: '"' :: rest
  else if c = '\\' then '\\' :: '\\' :: rest
  else if c.toNat < 32 then
    '\\' :: 'u' :: '0' :: '0' :: (c.toNat / 16).digitChar :: (c.toNat % 16).digitChar :: rest
  else c :: rest

def writeText (s : String) (rest : List Char) : List Char :=
  '"' :: s.toList.foldr writeChar ('"' :: rest)

def writeInt (n : Int) (rest : List Char) : List Char :=
  if n < 0 then '-' :: (Nat.toDigits 10 n.natAbs ++ rest) else Nat.toDigits 10 n.natAbs ++ rest

mutual
def write : Doc → List Char → List Char
  | .null, rest => 'n' :: 'u' :: 'l' :: 'l' :: rest
  | .bool true, rest => 't' :: 'r' :: 'u' :: 'e' :: rest
  | .bool false, rest => 'f' :: 'a' :: 'l' :: 's' :: 'e' :: rest
  | .num n, rest => writeInt n rest
  | .str s, rest => writeText s rest
  | .arr [], rest => '[' :: ']' :: rest
  | .arr (x :: xs), rest => '[' :: x.write (writeItems xs rest)
  | .obj [], rest => '{' :: '}' :: rest
  | .obj (x :: xs), rest => '{' :: writeField x (writeFields xs rest)
/-- The items after the first one, and the end of the list. -/
def writeItems : List Doc → List Char → List Char
  | [], rest => ']' :: rest
  | x :: xs, rest => ',' :: x.write (writeItems xs rest)
def writeField : String × Doc → List Char → List Char
  | (name, x), rest => writeText name (':' :: x.write rest)
/-- The fields after the first one, and the end of the object. -/
def writeFields : List (String × Doc) → List Char → List Char
  | [], rest => '}' :: rest
  | x :: xs, rest => ',' :: writeField x (writeFields xs rest)
end

/-- The document as JSON text. -/
def print (d : Doc) : String := String.ofList (d.write [])

/-! ## Reading -/

/-- What is left after the spaces and line ends in front. -/
def skip : List Char → List Char
  | [] => []
  | c :: cs => if c = ' ' ∨ c = '\n' ∨ c = '\r' ∨ c = '\t' then skip cs else c :: cs

private def broken (rest : List Char) : Read α :=
  throw { code := "not-json", found := String.ofList (rest.take 40) }

def hexDigit? (c : Char) : Option Nat :=
  if '0' ≤ c ∧ c ≤ '9' then some (c.toNat - 48)
  else if 'a' ≤ c ∧ c ≤ 'f' then some (c.toNat - 87)
  else if 'A' ≤ c ∧ c ≤ 'F' then some (c.toNat - 55)
  else none

/-- The number behind `\u`. -/
def hex4? (a b c d : Char) : Option Nat := do
  return (((← hexDigit? a) * 16 + (← hexDigit? b)) * 16 + (← hexDigit? c)) * 16 + (← hexDigit? d)

/-- The rest of a string, after its opening quote. `done` holds what was read, last first. A
character beyond the first 65,536 may be written as two escapes. Half of such a pair is refused. -/
def readChars : List Char → (done : List Char) → Read (String × List Char)
  | [], _ => broken []
  | '"' :: rest, done => pure (String.ofList done.reverse, rest)
  | '\\' :: 'u' :: a :: b :: c :: d :: rest, done =>
    match hex4? a b c d with
    | none => broken [a, b, c, d]
    | some n =>
      if 0xD800 ≤ n ∧ n < 0xDC00 then
        match rest with
        | '\\' :: 'u' :: e :: f :: g :: h :: rest =>
          match hex4? e f g h with
          | none => broken [e, f, g, h]
          | some m =>
            if 0xDC00 ≤ m ∧ m < 0xE000 then
              readChars rest (Char.ofNat (0x10000 + (n - 0xD800) * 0x400 + (m - 0xDC00)) :: done)
            else broken [e, f, g, h]
        | _ => broken [a, b, c, d]
      else if 0xDC00 ≤ n ∧ n < 0xE000 then broken [a, b, c, d]
      else readChars rest (Char.ofNat n :: done)
  | '\\' :: c :: rest, done =>
    if c = '"' ∨ c = '\\' ∨ c = '/' then readChars rest (c :: done)
    else if c = 'n' then readChars rest ('\n' :: done)
    else if c = 't' then readChars rest ('\t' :: done)
    else if c = 'r' then readChars rest ('\r' :: done)
    else if c = 'b' then readChars rest (Char.ofNat 8 :: done)
    else if c = 'f' then readChars rest (Char.ofNat 12 :: done)
    else broken [c]
  | c :: rest, done => if c.toNat < 32 then broken [c] else readChars rest (c :: done)

/-- A whole number without zeros in front. -/
def readNat (cs : List Char) : Read (Nat × List Char) :=
  let digits := cs.takeWhile Char.isDigit
  let rest := cs.dropWhile Char.isDigit
  if digits.isEmpty ∨ (digits.head? = some '0' ∧ digits ≠ ['0']) then broken cs
  else if rest.head? = some '.' ∨ rest.head? = some 'e' ∨ rest.head? = some 'E' then
    throw { code := "not-a-whole-number", found := String.ofList (cs.take 40) }
  else pure (Nat.ofDigitChars 10 digits 0, rest)

def readInt : List Char → Read (Int × List Char)
  | '-' :: cs => do
    let (n, rest) ← readNat cs
    return (-(n : Int), rest)
  | cs => do
    let (n, rest) ← readNat cs
    return ((n : Int), rest)

mutual
/-- Reads one document. `fuel` is at least the number of steps that are left. -/
def read : (fuel : Nat) → List Char → Read (Doc × List Char)
  | 0, _ => broken []
  | fuel + 1, cs =>
    match skip cs with
    | 'n' :: 'u' :: 'l' :: 'l' :: rest => pure (.null, rest)
    | 't' :: 'r' :: 'u' :: 'e' :: rest => pure (.bool true, rest)
    | 'f' :: 'a' :: 'l' :: 's' :: 'e' :: rest => pure (.bool false, rest)
    | '"' :: rest => do
      let (s, rest) ← readChars rest []
      return (.str s, rest)
    | '[' :: rest =>
      match skip rest with
      | ']' :: rest => pure (.arr [], rest)
      | rest => do
        let (x, rest) ← read fuel rest
        let (xs, rest) ← readItems fuel rest [x]
        return (.arr xs, rest)
    | '{' :: rest =>
      match skip rest with
      | '}' :: rest => pure (.obj [], rest)
      | rest => do
        let (x, rest) ← readField fuel rest
        let (xs, rest) ← readFields fuel rest [x]
        return (.obj xs, rest)
    | cs => do
      let (n, rest) ← readInt cs
      return (.num n, rest)
/-- The other items and the end of the list. `done` holds those that were read, last first. -/
def readItems : (fuel : Nat) → List Char → (done : List Doc) → Read (List Doc × List Char)
  | 0, _, _ => broken []
  | fuel + 1, cs, done =>
    match skip cs with
    | ']' :: rest => pure (done.reverse, rest)
    | ',' :: rest => do
      let (x, rest) ← read fuel rest
      readItems fuel rest (x :: done)
    | cs => broken cs
def readField : (fuel : Nat) → List Char → Read ((String × Doc) × List Char)
  | 0, _ => broken []
  | fuel + 1, cs =>
    match skip cs with
    | '"' :: rest => do
      let (name, rest) ← readChars rest []
      match skip rest with
      | ':' :: rest => do
        let (x, rest) ← read fuel rest
        return ((name, x), rest)
      | cs => broken cs
    | cs => broken cs
/-- The other fields and the end of the object. -/
def readFields : (fuel : Nat) → List Char → (done : List (String × Doc)) →
    Read (List (String × Doc) × List Char)
  | 0, _, _ => broken []
  | fuel + 1, cs, done =>
    match skip cs with
    | '}' :: rest => pure (done.reverse, rest)
    | ',' :: rest => do
      let (x, rest) ← readField fuel rest
      readFields fuel rest (x :: done)
    | cs => broken cs
end

/-- Reads JSON text. Nothing but spaces may follow the document. -/
def parse (s : String) : Read Doc := do
  let cs := s.toList
  let (d, rest) ← read (cs.length + 1) cs
  match skip rest with
  | [] => return d
  | rest => broken rest

end Doc
end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Bank.lean -/

section

/-!
# Overdrafts, interest on savings and tax bands

Interest is worked out every day from the balance at the end of the day. A year counts as 365 days. On
the first of every month the bank charges what the overdraft has cost so far, rounded up, and pays what
the savings have earned so far, rounded down.
-/

namespace Rainproof

/-- What the bank does with the balance. All zeros means no overdraft and no interest. -/
structure Bank where
  /-- How far below zero the balance may go. -/
  overdraft : Nat
  /-- The yearly rate on what is below zero. -/
  overdraftYearly : Rat
  /-- Interest is paid on the part of the balance above this. -/
  savingsAbove : Nat
  /-- The yearly rate on that part, after any tax on interest. -/
  savingsYearly : Rat
deriving Repr, DecidableEq

def Bank.valid (k : Bank) : Bool := decide (0 ≤ k.overdraftYearly ∧ 0 ≤ k.savingsYearly)

/-- A tax band: this share of the year's income above some amount, up to where the next one starts. -/
structure Band where
  above : Nat
  share : Rat
deriving Repr, DecidableEq

/-- The user's tax year. -/
structure TaxYear where
  /-- The day on which it starts, such as 1 January or 6 April. -/
  month : Nat
  day : Nat
  bands : List Band
  /-- Income of this tax year from before the plan starts. Its tax is set aside already. -/
  before : Nat
deriving Repr, DecidableEq

/-- The year's income up to where the next band starts. -/
def incomeUpTo : (next : List Band) → (income : Nat) → Nat
  | [], income => income
  | b :: _, income => min income b.above

/-- The exact tax on a year's income. -/
def exactTax : List Band → (income : Nat) → Rat
  | [], _ => 0
  | b :: rest, income =>
    b.share * ((incomeUpTo rest income - b.above : Nat) : Rat) + exactTax rest income

/-- The tax on a year's income, rounded up to a whole unit. -/
def tax (bands : List Band) (income : Nat) : Nat := (exactTax bands income).ceil.toNat

/-- Bands start one after the other, and none takes more than everything. -/
def bandsValid : List Band → Bool
  | [] => true
  | b :: rest =>
    decide (0 ≤ b.share ∧ b.share ≤ 1) && rest.head?.all (b.above < ·.above) && bandsValid rest

/-- The tax year starts on a day that every year has. -/
def TaxYear.valid (t : TaxYear) : Bool :=
  decide (1 ≤ t.month ∧ t.month ≤ 12 ∧ 1 ≤ t.day ∧ t.day ≤ 28) && bandsValid t.bands

/-- The first day of the tax year that a day belongs to. -/
def TaxYear.firstDay (t : TaxYear) (d : Day) : Day :=
  let year := (Date.ofDay d).year
  let start := (Date.mk year t.month t.day).toDay
  if start ≤ d then start else (Date.mk (year - 1) t.month t.day).toDay

/-- Interest is charged and paid on the first of each month. -/
def isPosting (d : Day) : Bool := (Date.ofDay d).day = 1

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Loan.lean -/

section

/-!
# Loans

Interest is charged once a month, on the day of the month of the first payment, and is rounded up.
Each month's payment comes right after the charge.
-/

namespace Rainproof

/-- A lender's offer. Its amounts are in the smallest unit of its currency. -/
structure Loan where
  /-- Later entries refer to the loan by this number. -/
  id : Nat
  /-- The day on which the money arrives. -/
  day : Day
  currency : String
  amount : Nat
  /-- Kept by the lender when the money arrives. The whole amount is still owed. -/
  setUpFee : Nat
  /-- The yearly rate. A twelfth of it is charged each month. -/
  yearly : Rat
  payments : Nat
  /-- The day of the first payment. The time before it is the payment-free period. -/
  first : Day
  /-- The instalment that the bank wrote down, if the user typed it. -/
  typed : Option Nat
  /-- The share of what is repaid ahead of time that the lender charges for it. -/
  earlyFee : Rat
  /-- Charged for each payment that is not made on its day. -/
  lateFee : Nat
deriving Repr, DecidableEq

/-- What is owed once a month's interest has been charged. -/
def withInterest (left : Nat) (monthly : Rat) : Nat := left + timesUp left monthly

/-- What is left after some months in which interest is charged and the instalment is paid. The
subtraction stops at zero, because nobody pays more than is owed. -/
def leftAfter (monthly : Rat) (instalment : Nat) : (months : Nat) → (left : Nat) → Nat
  | 0, left => left
  | n + 1, left => leftAfter monthly instalment n (withInterest left monthly - instalment)

/-- The smallest number from `low` to `high` that is good, when every number above a good one is
good. Each step halves the range. -/
def bisect (good : Nat → Bool) : (steps low high : Nat) → Nat
  | 0, _, high => high
  | n + 1, low, high =>
    if high ≤ low then high
    else
      let middle := (low + high) / 2
      if good middle then bisect good n low middle else bisect good n (middle + 1) high

/-- The smallest instalment that clears what is left on time: after `wait` months in which nothing
is paid, `payments` instalments follow. -/
def smallestInstalment (monthly : Rat) (wait payments left : Nat) : Nat :=
  let left := leftAfter monthly 0 wait left
  let all := withInterest left monthly
  bisect (fun i => leftAfter monthly i payments left == 0) (all.log2 + 1) 0 all

/-- How many times interest is charged before the month of the first payment. -/
def Loan.wait (l : Loan) : Nat :=
  ((List.range ((l.first - l.day).toNat / 28 + 1)).filter fun (k : Nat) =>
    l.day < monthLater l.first (-(k + 1))).length

/-- The instalment: the bank's, or else the smallest one that clears the loan on time. -/
def Loan.instalment (l : Loan) : Nat :=
  l.typed.getD (smallestInstalment (l.yearly / 12) l.wait l.payments l.amount)

/-- What would be left after the last payment if the instalment were `i`. -/
def Loan.balanceWith (l : Loan) (i : Nat) : Nat :=
  leftAfter (l.yearly / 12) i l.payments (leftAfter (l.yearly / 12) 0 l.wait l.amount)

/-- What happens to a loan on one of its monthly dates. -/
structure Row where
  day : Day
  interest : Nat
  paid : Nat
  /-- The fee for repaying ahead of time. -/
  fee : Nat
  /-- What is still owed afterwards. -/
  left : Nat
deriving Repr, DecidableEq

/-- The loan's next `n` monthly dates. The first `wait` of them have no payment.

- `yearlyOn` gives the yearly rate on a day. If it has changed since the last date and the user did
  not type the bank's instalment, the instalment becomes the smallest one that still clears the loan
  on time.
- `early` says whether the user has decided by that day to repay everything. -/
def Loan.rowsFrom (l : Loan) (yearlyOn : Day → Rat) (early : Day → Bool) :
    (n wait : Nat) → (month : Int) → (left instalment : Nat) → (was : Rat) → List Row
  | 0, _, _, _, _, _ => []
  | n + 1, wait, month, left, instalment, was =>
    let day := monthLater l.first month
    let now := yearlyOn day
    let instalment :=
      if now = was ∨ l.typed.isSome then instalment
      else smallestInstalment (now / 12) wait (n + 1 - wait) left
    let due := withInterest left (now / 12)
    let usual := if 0 < wait then 0 else min instalment due
    let paid := if early day then due else usual
    let fee := timesUp (paid - usual) l.earlyFee
    { day, interest := due - left, paid, fee, left := due - paid } ::
      l.rowsFrom yearlyOn early n (wait - 1) (month + 1) (due - paid) instalment now

/-- All the loan's monthly dates, given how its rate changes and when it is repaid early. -/
def Loan.rows (l : Loan) (yearlyOn : Day → Rat) (early : Day → Bool) : List Row :=
  l.rowsFrom yearlyOn early (l.wait + l.payments) l.wait (-l.wait) l.amount l.instalment l.yearly

/-- The loan's monthly dates if its rate never changes and it is not repaid early. -/
def Loan.offered (l : Loan) : List Row := l.rows (fun _ => l.yearly) (fun _ => false)

/-- What is still owed at the end of a day: the balance with the interest charged so far. -/
def Loan.owedOn (l : Loan) (rows : List Row) (d : Day) : Nat :=
  ((rows.takeWhile (·.day ≤ d)).getLast?.map (·.left)).getD l.amount

/-- What is still owed after the last monthly date. -/
def Loan.leftAtEnd (l : Loan) (rows : List Row) : Nat := (rows.getLast?.map (·.left)).getD l.amount

/-- Everything that the borrower pays: the set-up fee, every payment and every early fee. -/
def Loan.totalPaid (l : Loan) (rows : List Row) : Nat :=
  l.setUpFee + (rows.map fun r => r.paid + r.fee).sum

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Tree.lean -/

section

/-!
# The plan and its tree of decisions

Time runs from the root to the leaves. The tree branches only at a *choice*, where the user picks,
and at an *event*, where the world picks. Everything else that happens is an *item*.
-/

namespace Rainproof

/-- What a stretch of time is used for. -/
inductive Use where
  | paidWork
  | study
  | people
  | rest
  | living
deriving Repr, DecidableEq

/-- How the tax on an income is worked out. -/
inductive IncomeTax where
  /-- This share of each payment, rounded up. -/
  | share (share : Rat)
  /-- By the tax bands, together with every other income of the year that is taxed by them. -/
  | bands
deriving Repr, DecidableEq

/-- Something that happens, from the day on which it is decided or known. -/
inductive Fact where
  /-- Money that comes in on `first` and then every month up to `last`. The user sets its tax aside
  and never counts it as available. -/
  | income (first last : Day) (money : Money) (tax : IncomeTax)
  /-- Money that goes out on `first` and then every month up to `last`. -/
  | bill (first last : Day) (money : Money)
  /-- Help from someone, as a gift or to be paid back on a day. -/
  | help (who : String) (day : Day) (money : Money) (payBack : Option Day)
  | loan (loan : Loan)
  /-- From this day, a loan's yearly rate is `yearly`. -/
  | loanRate (loan : Nat) (day : Day) (yearly : Rat)
  /-- A loan is repaid in full on its first monthly date on or after this day. -/
  | repayEarly (loan : Nat) (day : Day)
  /-- From this day, the bank converts a currency like this. -/
  | exchange (day : Day) (quote : Quote)
  /-- From this day, the bank's overdraft and interest are these. -/
  | bank (day : Day) (bank : Bank)
  /-- How time is used from `first` to `last`, in hundredths of an hour a week. For rest and for
  living somewhere it is hundredths of a day a week. -/
  | time (use : Use) (place : String) (perWeek : Nat) (first last : Day)
deriving Repr, DecidableEq

/-- Where a number comes from, and the day on which it was true. No check depends on it. -/
structure Source where
  text : String
  day : Option Day
deriving Repr, DecidableEq

structure Item where
  what : String
  source : Source
  fact : Fact
deriving Repr, DecidableEq

mutual
/-- What can happen from some moment to the end of the plan. -/
inductive Tree where
  /-- The plan ends. -/
  | stop
  /-- Some things happen, and then the rest of the tree follows. -/
  | step (items : List Item) (next : Tree)
  /-- The user picks one option. -/
  | choice (id : Nat) (day : Day) (options : Forest)
  /-- The world picks one outcome, each with a chance proportional to its weight. -/
  | event (id : Nat) (day : Day) (outcomes : Forest)
/-- The labelled options of a choice, or the labelled and weighted outcomes of an event. -/
inductive Forest where
  | nil
  | cons (label : String) (weight : Nat) (tree : Tree) (rest : Forest)
end

/-- Which option is taken at each choice, counting from 0. -/
abbrev Picks := Nat → Nat

/-- The picks that the user has made so far. `none` leaves a choice open. -/
abbrev Settled := Nat → Option Nat

/-- The picks keep to everything that is already settled. -/
def Picks.Extends (τ : Picks) (σ : Settled) : Prop := ∀ id n, σ id = some n → τ id = n

/-- True when there are no options or outcomes. -/
def Forest.isNil : Forest → Bool
  | .nil => true
  | .cons .. => false

/-- The sum of the weights. -/
def Forest.total : Forest → Nat
  | .nil => 0
  | .cons _ w _ rest => w + rest.total

mutual
/-- The number of every choice in the tree. -/
def Tree.choices : Tree → List Nat
  | .stop => []
  | .step _ next => next.choices
  | .choice id _ options => id :: options.choices
  | .event _ _ outcomes => outcomes.choices
def Forest.choices : Forest → List Nat
  | .nil => []
  | .cons _ _ t rest => t.choices ++ rest.choices
end

/-- What a rule limits. -/
inductive Limit where
  /-- From `first` to `last`, at least or at most this much of the week is used in this way, there
  or anywhere. A part of a week counts in proportion. The unit is that of `Fact.time`. -/
  | weekly (use : Use) (place : Option String) (first last : Day) (atLeast : Bool) (perWeek : Nat)
  /-- The most help to accept from someone, or from everyone together, in home money. -/
  | help (who : Option String) (most : Nat)
deriving Repr, DecidableEq

/-- Something that must hold in every week. -/
structure Rule where
  what : String
  limit : Limit
deriving Repr, DecidableEq

/-- A plan: where the user stands, how long the plan lasts, and what can happen. -/
structure Plan where
  /-- The first day of the plan. -/
  start : Day
  /-- The last day of the plan, included. -/
  stop : Day
  /-- The home currency. Every answer is in it. -/
  home : String
  /-- Home money before anything happens on the first day. -/
  opening : Cents
  /-- Foreign money on the first day. It is converted that day. -/
  accounts : List Money
  /-- Having less than this counts as being broke. One cent unless the user raises it. -/
  floor : Cents
  /-- The overdraft and the interest on the balance, until an item changes them. -/
  bank : Bank
  /-- What the overdraft has cost before the plan starts and the bank has not charged yet. -/
  costBefore : Rat
  /-- What the savings have earned before the plan starts and the bank has not paid yet. -/
  earnedBefore : Rat
  taxYear : TaxYear
  /-- How the bank converts each foreign currency, until an item changes it. -/
  quotes : List Quote
  rules : List Rule
  tree : Tree

/-- The same plan after taking `x` out of the bank today, or putting it in when `x` is negative. -/
def Plan.spend (p : Plan) (x : Cents) : Plan := { p with opening := p.opening - x }

/-- The weeks of the plan. -/
def Plan.weeks (p : Plan) : List Week := weeksOf p.start p.stop

/-! ## What the program refuses -/

def Quote.valid (q : Quote) : Bool := decide (0 < q.units ∧ 0 ≤ q.fee ∧ q.fee < 1)

def Loan.valid (l : Loan) : Bool :=
  decide (l.day < l.first ∧ 0 < l.payments ∧ l.setUpFee ≤ l.amount ∧ 0 ≤ l.yearly ∧ 0 ≤ l.earlyFee)

/-- The loan that an item takes out, if it is one. -/
def Item.loan? (i : Item) : Option Loan :=
  match i.fact with
  | .loan l => some l
  | _ => none

def IncomeTax.valid : IncomeTax → Bool
  | .share part => decide (0 ≤ part ∧ part ≤ 1)
  | .bands => true

/-- `since` is the day of the last branching point, and `loans` are the loans taken out so far. A
decision or an event cannot change what happened before it. -/
def Fact.valid (home : String) (known : List String) (since stop : Day) (loans : List Nat) :
    Fact → Bool
  | .income first last m tax =>
    decide (since ≤ first ∧ first ≤ last ∧ last ≤ stop ∧ m.currency ∈ known) && tax.valid
  | .bill first last m =>
    decide (since ≤ first ∧ first ≤ last ∧ last ≤ stop ∧ m.currency ∈ known)
  | .help _ day m payBack =>
    decide (since ≤ day ∧ day ≤ stop ∧ m.currency ∈ known) && payBack.all (decide <| day < ·)
  | .loan l => decide (since ≤ l.day ∧ l.day ≤ stop ∧ l.currency ∈ known) && l.valid
  | .loanRate id day yearly =>
    decide (since ≤ day ∧ day ≤ stop ∧ id ∈ loans ∧ 0 ≤ yearly)
  | .repayEarly id day => decide (since ≤ day ∧ day ≤ stop ∧ id ∈ loans)
  | .exchange day q =>
    decide (since ≤ day ∧ day ≤ stop ∧ q.currency ∈ known ∧ q.currency ≠ home) && q.valid
  | .bank day k => decide (since ≤ day ∧ day ≤ stop) && k.valid
  | .time _ _ _ first last => decide (since ≤ first ∧ first ≤ last ∧ last ≤ stop)

mutual
/-- Every date lies inside the plan and not before the last branching point, no path takes out two
loans with one number, and every choice and event has something to pick from, with positive
weights. -/
def Tree.valid (home : String) (known : List String) (stop since : Day) (loans : List Nat) :
    Tree → Bool
  | .stop => true
  | .step items next =>
    let loans := loans ++ items.filterMap fun i => i.loan?.map (·.id)
    decide loans.Nodup && items.all (fun i => i.fact.valid home known since stop loans) &&
      next.valid home known stop since loans
  | .choice _ day options =>
    decide (since ≤ day ∧ day ≤ stop) && !options.isNil && options.valid home known stop day loans
  | .event _ day outcomes =>
    decide (since ≤ day ∧ day ≤ stop) && !outcomes.isNil && outcomes.valid home known stop day loans
/-- `Tree.valid` for every option or outcome. -/
def Forest.valid (home : String) (known : List String) (stop since : Day) (loans : List Nat) :
    Forest → Bool
  | .nil => true
  | .cons _ w t rest =>
    decide (0 < w) && t.valid home known stop since loans &&
      rest.valid home known stop since loans
end

/-- What the program checks before it answers any question about a plan. No two choices share a
number, so a pick at one of them never decides another. -/
def Plan.valid (p : Plan) : Bool :=
  let known := p.home :: p.quotes.map (·.currency)
  decide (p.start ≤ p.stop ∧ 1 ≤ p.floor ∧ p.tree.choices.Nodup ∧ known.Nodup) &&
    p.accounts.all (fun m => decide (m.currency ∈ known)) && p.quotes.all (·.valid) &&
    p.bank.valid && decide (0 ≤ p.costBefore ∧ 0 ≤ p.earnedBefore) &&
    p.taxYear.valid &&
    p.tree.valid p.home known p.stop p.start []

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Semantics.lean -/

section

/-!
# What a plan means

This file says what the answers are about. It is written to be read, not to be fast: it lists every
branch and looks at every day. The theorems connect the checks that the program runs to these
definitions.
-/

namespace Rainproof

/-! ## Branches -/

/-- One way through a tree. -/
structure Path where
  /-- The chance that the world takes this path, given the user's picks. -/
  chance : Rat
  items : List Item
  /-- The labels of the options and outcomes along the way. -/
  trail : List String

/-- The path on which nothing more happens. -/
def Path.done : Path := { chance := 1, items := [], trail := [] }

/-- The path with some items before it. -/
def Path.after (items : List Item) (q : Path) : Path := { q with items := items ++ q.items }

/-- The path that starts with an option of the user's. -/
def Path.via (label : String) (q : Path) : Path := { q with trail := label :: q.trail }

/-- The path that starts with an outcome of this weight, out of a total. -/
def Path.byChance (label : String) (weight total : Nat) (q : Path) : Path :=
  { q with chance := (weight : Rat) / total * q.chance, trail := label :: q.trail }

mutual
/-- Every path through a tree that the user's picks can reach. -/
def Tree.paths (σ : Picks) : Tree → List Path
  | .stop => [Path.done]
  | .step items next => (next.paths σ).map (Path.after items)
  | .choice id _ options => options.picked σ (σ id)
  | .event _ _ outcomes =>
    if outcomes.isNil then [Path.done] else outcomes.outcomes σ outcomes.total
/-- The paths through the option with this number. A number that is too large means the last one. -/
def Forest.picked (σ : Picks) : Forest → Nat → List Path
  | .nil, _ => [Path.done]
  | .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then (t.paths σ).map (Path.via label) else rest.picked σ (n - 1)
/-- The paths through every outcome of an event whose weights sum to `total`. -/
def Forest.outcomes (σ : Picks) (total : Nat) : Forest → List Path
  | .nil => []
  | .cons label w t rest =>
    (t.paths σ).map (Path.byChance label w total) ++ rest.outcomes σ total
end

/-- A path together with where the user stood on the first day. -/
structure Branch extends Path where
  start : Day
  stop : Day
  home : String
  /-- Home money before anything happens on the first day. -/
  opening : Cents
  accounts : List Money
  quotes : List Quote
  bank : Bank
  costBefore : Rat
  earnedBefore : Rat
  taxYear : TaxYear

/-- The branch of the plan that follows a path through its tree. -/
def Plan.branch (p : Plan) (q : Path) : Branch :=
  { q with start := p.start, stop := p.stop, home := p.home, opening := p.opening,
           accounts := p.accounts, quotes := p.quotes,
           bank := p.bank, costBefore := p.costBefore,
           earnedBefore := p.earnedBefore, taxYear := p.taxYear }

/-- Every branch of the plan that the user's picks can reach. -/
def Plan.branches (p : Plan) (σ : Picks) : List Branch := (p.tree.paths σ).map p.branch

/-! ## What changes along a branch -/

/-- The last of some dated values on or before a day, or else `usual`. On one day, the later entry
in the list counts. -/
def inForce (changes : List (Day × α)) (usual : α) (d : Day) : α :=
  ((changes.filter (·.1 ≤ d)).foldl
    (fun best c => match best with
      | some b => if b.1 ≤ c.1 then some c else some b
      | none => some c) none).elim usual (·.2)

/-- How the bank converts a foreign currency on a day. A valid plan quotes every currency it uses. -/
def Branch.quoteOn (b : Branch) (currency : String) (d : Day) : Quote :=
  let usual := (b.quotes.find? (·.currency = currency)).getD { currency, units := 1, fee := 0 }
  inForce (b.items.filterMap fun i => match i.fact with
    | .exchange day q => if q.currency = currency then some (day, q) else none
    | _ => none) usual d

/-- What money is worth, at home, when it arrives on a day. -/
def Branch.valueIn (b : Branch) (m : Money) (d : Day) : Nat :=
  if m.currency = b.home then m.amount else (b.quoteOn m.currency d).valueIn m.amount

/-- What money costs, at home, when it is paid on a day. -/
def Branch.valueOut (b : Branch) (m : Money) (d : Day) : Nat :=
  if m.currency = b.home then m.amount else (b.quoteOn m.currency d).valueOut m.amount

/-- The loans taken out along the branch. -/
def Branch.loans (b : Branch) : List Loan := b.items.filterMap (·.loan?)

/-- What happens to a loan along the branch, month by month. -/
def Branch.rows (b : Branch) (l : Loan) : List Row :=
  let rates := b.items.filterMap fun i => match i.fact with
    | .loanRate id day yearly => if id = l.id then some (day, yearly) else none
    | _ => none
  l.rows (inForce rates l.yearly) fun d => b.items.any fun i => match i.fact with
    | .repayEarly id day => id = l.id ∧ day ≤ d
    | _ => false

/-! ## Money, day by day -/

/-- Home money that moves on one day. -/
structure Flow where
  day : Day
  out : Nat
  in_ : Nat
  /-- Income that the tax bands apply to. -/
  taxed : Nat
  /-- Charged as well if the payment out is not made on its day. -/
  late : Nat
deriving Repr, DecidableEq

/-- The money that an item moves. -/
def Branch.flowsOf (b : Branch) (i : Item) : List Flow :=
  match i.fact with
  | .income first last m tax => (monthly first last).map fun d =>
      let value := b.valueIn m d
      match tax with
      | .share part =>
        { day := d, out := 0, in_ := value - timesUp value part, taxed := 0, late := 0 }
      | .bands => { day := d, out := 0, in_ := 0, taxed := value, late := 0 }
  | .bill first last m => (monthly first last).map fun d =>
      { day := d, out := b.valueOut m d, in_ := 0, taxed := 0, late := 0 }
  | .help _ d m payBack =>
      { day := d, out := 0, in_ := b.valueIn m d, taxed := 0, late := 0 } ::
        payBack.toList.map fun back =>
          { day := back, out := b.valueOut m back, in_ := 0, taxed := 0, late := 0 }
  | .loan l =>
      { day := l.day, out := 0, in_ := b.valueIn ⟨l.amount - l.setUpFee, l.currency⟩ l.day,
        taxed := 0, late := 0 } ::
        ((b.rows l).filter fun r => 0 < r.paid + r.fee).map fun r =>
          { day := r.day, out := b.valueOut ⟨r.paid + r.fee, l.currency⟩ r.day, in_ := 0,
            taxed := 0, late := b.valueOut ⟨l.lateFee, l.currency⟩ r.day }
  | _ => []

/-- All the money that moves along the branch. -/
def Branch.flows (b : Branch) : List Flow := b.items.flatMap b.flowsOf

/-- The sum of one part of the flows on a day. -/
def sumOn (part : Flow → Nat) (flows : List Flow) (d : Day) : Nat :=
  (flows.map fun f => if f.day = d then part f else 0).sum

/-- What is left of some money after payments out and before payments in. If even the overdraft does not
cover the payments, every loan payment due that day costs its late fee. -/
def afterOut (overdraft : Nat) (money : Cents) (out late : Nat) : Cents :=
  let left := money - out
  if left + overdraft < 0 then left - late else left

/-- The balance before anything happens on the first day, with foreign money converted. -/
def Branch.begin (b : Branch) : Cents :=
  b.opening + ((b.accounts.map fun m => b.valueIn m b.start).sum : Nat)

/-- The income of the tax year up to the end of day `d` that the tax bands apply to. -/
def Branch.earned (b : Branch) (d : Day) : Nat :=
  let first := b.taxYear.firstDay d
  (if first ≤ b.start then b.taxYear.before else 0) +
    (b.flows.map fun f => if first ≤ f.day ∧ f.day ≤ d then f.taxed else 0).sum

/-- What is set aside for tax on day `d`: the tax on the year's income with that day, minus the tax on
the year's income without it. -/
def Branch.setAside (b : Branch) (d : Day) : Nat :=
  tax b.taxYear.bands (b.earned d) - tax b.taxYear.bands (b.earned d - sumOn (·.taxed) b.flows d)

/-- The bank's overdraft and interest on a day. -/
def Branch.bankOn (b : Branch) (d : Day) : Bank :=
  inForce (b.items.filterMap fun i => match i.fact with
    | .bank day k => some (day, k)
    | _ => none) b.bank d

/-- Where the money stands at the end of a day. -/
structure Standing where
  /-- Below zero, it is money owed to the bank or on unpaid bills. -/
  balance : Cents
  /-- What the overdraft has cost and the bank has not charged yet. -/
  cost : Rat
  /-- What the savings have earned and the bank has not paid yet. -/
  earned : Rat
deriving Repr, DecidableEq

/-- What the bank charges on a day: on the first of a month the cost so far, rounded up. -/
def Standing.charge (s : Standing) (d : Day) : Nat := if isPosting d then s.cost.ceil.toNat else 0

/-- What the bank pays on a day: on the first of a month the interest so far, rounded down. -/
def Standing.interest (s : Standing) (d : Day) : Nat :=
  if isPosting d then s.earned.floor.toNat else 0

/-- The balance on day `d` after payments out and before payments in, if the day before ended with
`was`. What the bank charges is one of the payments out. -/
def Branch.balanceLow (b : Branch) (was : Standing) (d : Day) : Cents :=
  afterOut (b.bankOn d).overdraft was.balance (sumOn (·.out) b.flows d + was.charge d)
    (sumOn (·.late) b.flows d)

/-- Where the money stands after `n` whole days. -/
def Branch.after (b : Branch) : Nat → Standing
  | 0 => { balance := b.begin, cost := b.costBefore, earned := b.earnedBefore }
  | n + 1 =>
    let d := b.start + n
    let was := b.after n
    let bank := b.bankOn d
    let kept := sumOn (·.taxed) b.flows d - b.setAside d
    let balance := b.balanceLow was d + sumOn (·.in_) b.flows d + kept + was.interest d
    { balance
      cost := (if isPosting d then 0 else was.cost) +
        ((-balance).toNat : Rat) * (bank.overdraftYearly / 365)
      earned := (if isPosting d then 0 else was.earned) +
        ((balance - bank.savingsAbove).toNat : Rat) * (bank.savingsYearly / 365) }

/-- The balance at its lowest point on day `d`: after payments out and before payments in. -/
def Branch.lowBalance (b : Branch) (d : Day) : Cents :=
  b.balanceLow (b.after (d - b.start).toNat) d

/-- Available money at its lowest point on day `d`: the balance and what is left of the overdraft. -/
def Branch.low (b : Branch) (d : Day) : Cents := b.lowBalance d + (b.bankOn d).overdraft

/-- What is still owed after the last day: loans, with the interest charged so far, help that is to be
paid back later, and the overdraft's cost that is not charged yet. -/
def Branch.owed (b : Branch) : Nat :=
  (b.items.map fun i => match i.fact with
    | .loan l => b.valueOut ⟨l.owedOn (b.rows l) b.stop, l.currency⟩ b.stop
    | .help _ _ m (some back) => if b.stop < back then b.valueOut m b.stop else 0
    | _ => 0).sum +
    (b.after (b.stop - b.start + 1).toNat).cost.ceil.toNat

/-- Final money: the balance after the last day, minus everything still owed. The overdraft is not
money of the user's, so it does not count. -/
def Branch.final (b : Branch) : Cents := (b.after (b.stop - b.start + 1).toNat).balance - b.owed

/-! ## Rules, week by week -/

/-- How much of a week is used in some way, from `first` to `last`, times the number of days. -/
def Branch.used (b : Branch) (use : Use) (place : Option String) (first last : Day) (w : Week) :
    Nat :=
  (b.items.map fun i => match i.fact with
    | .time use' place' perWeek first' last' =>
      if use' = use ∧ (place = none ∨ place = some place') then
        perWeek * sharedDays (max first' w.first) (min last' w.last) first last
      else 0
    | _ => 0).sum

/-- The help that has arrived by the end of a week, in home money. -/
def Branch.helped (b : Branch) (who : Option String) (w : Week) : Nat :=
  (b.items.map fun i => match i.fact with
    | .help who' day m _ =>
      if day ≤ w.last ∧ (who = none ∨ who = some who') then b.valueIn m day else 0
    | _ => 0).sum

/-- The rule holds in this week of this branch. -/
def Rule.Holds (r : Rule) (b : Branch) (w : Week) : Prop :=
  match r.limit with
  | .weekly use place first last atLeast perWeek =>
    let limit := perWeek * sharedDays w.first w.last first last
    let used := b.used use place first last w
    if atLeast then limit ≤ used else used ≤ limit
  | .help who most => b.helped who w ≤ most

/-! ## The questions -/

/-- **Check 1.** Available money is at or above the floor on every date of every branch. -/
def NeverBroke (p : Plan) (σ : Picks) : Prop :=
  ∀ b ∈ p.branches σ, ∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ b.low d

/-- The balance itself is at or above the floor on every date of every branch, so the overdraft is never
used. -/
def NeverOverdrawn (p : Plan) (σ : Picks) : Prop :=
  ∀ b ∈ p.branches σ, ∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ b.lowBalance d

/-- The branch falls below the floor on some day of the plan. -/
def GoesBroke (p : Plan) (b : Branch) : Prop :=
  ∃ d, p.start ≤ d ∧ d ≤ p.stop ∧ b.low d < p.floor

open Classical in
/-- **Check 4.** The chance of going broke: the chances of the branches that do, added up. -/
noncomputable def trueChanceBroke (p : Plan) (σ : Picks) : Rat :=
  (((p.branches σ).filter fun b => decide (GoesBroke p b)).map (·.chance)).sum

/-- **Check 5.** Final money on each branch, weighted by its chance. -/
def trueAverage (p : Plan) (σ : Picks) : Rat :=
  ((p.branches σ).map fun b => b.chance * (b.final : Rat)).sum

/-- **Check 6.** Every payment of the loan that falls inside the plan is made on its day. -/
def PaidInPlan (p : Plan) (σ : Picks) (id : Nat) : Prop :=
  ∀ b ∈ p.branches σ, ∀ l ∈ b.loans, l.id = id → ∀ r ∈ b.rows l, 0 < r.paid + r.fee →
    p.start ≤ r.day → r.day ≤ p.stop → 0 ≤ b.low r.day

/-- **Check 6.** Nothing is left of the loan after its last payment, if every payment is made. -/
def Clears (p : Plan) (σ : Picks) (id : Nat) : Prop :=
  ∀ b ∈ p.branches σ, ∀ l ∈ b.loans, l.id = id → l.leftAtEnd (b.rows l) = 0

/-- **Check 7.** Every rule holds in every week of every branch. -/
def RulesHold (p : Plan) (σ : Picks) : Prop :=
  ∀ b ∈ p.branches σ, ∀ w ∈ p.weeks, ∀ r ∈ p.rules, r.Holds b w

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Timeline.lean -/

section

/-!
# One branch, quickly

The meaning of a plan looks at every day and adds up every flow for each. The program puts the
flows of a branch in order of date, adds up those of the same day and goes through them once. On the
days in between nothing moves, so their interest is added in one step.
-/

namespace Rainproof

/-! ## Flows in order of date -/

/-- Two flows on the same day, as one. -/
def Flow.join (x y : Flow) : Flow :=
  { day := x.day, out := x.out + y.out, in_ := x.in_ + y.in_, taxed := x.taxed + y.taxed
    late := x.late + y.late }

/-- A day on which nothing moves. -/
def Flow.nothing (d : Day) : Flow := { day := d, out := 0, in_ := 0, taxed := 0, late := 0 }

/-- Puts `x` into a timeline. `rest` merges what comes after `x` with what is left. -/
def mergeAt (x : Flow) (rest : List Flow → List Flow) : List Flow → List Flow
  | [] => x :: rest []
  | y :: ys =>
    if x.day < y.day then x :: rest (y :: ys)
    else if x.day = y.day then x.join y :: rest ys
    else y :: mergeAt x rest ys

/-- Merges two timelines, each in order of date with one flow a day. -/
def merge : List Flow → List Flow → List Flow
  | [], ys => ys
  | x :: xs, ys => mergeAt x (merge xs) ys

/-- Puts flows in order of date, with one flow a day. It is quickest when they are nearly in order,
as monthly flows are. -/
def inOrder (flows : List Flow) : List Flow := flows.foldr (fun f line => merge [f] line) []

/-! ## Runs -/

/-- Money that moves from one day to another, in groups, and what the bank and the tax do with it. A
branch comes down to one, and so do the bounds for a branch whose rates are not known yet. -/
structure Run where
  start : Day
  stop : Day
  /-- The balance before anything happens on the first day. -/
  money : Cents
  groups : List (List Flow)
  /-- The income that the tax bands apply to. -/
  incomes : List Flow
  bank : Bank
  /-- The days on which the bank's terms change, with the new ones. -/
  changes : List (Day × Bank)
  cost : Rat
  earned : Rat
  taxYear : TaxYear

def Run.flows (r : Run) : List Flow := r.groups.flatten

def Run.bankOn (r : Run) (d : Day) : Bank := inForce r.changes r.bank d

/-- The income of the tax year up to the end of a day, as in `Branch.earned`. -/
def TaxYear.earned (t : TaxYear) (start : Day) (incomes : List Flow) (d : Day) : Nat :=
  let first := t.firstDay d
  (if first ≤ start then t.before else 0) +
    (incomes.map fun f => if first ≤ f.day ∧ f.day ≤ d then f.taxed else 0).sum

/-- What is left of some income after setting its tax aside, if the year's income is `earned` with it. -/
def TaxYear.kept (t : TaxYear) (income earned : Nat) : Nat :=
  income - (tax t.bands earned - tax t.bands (earned - income))

/-- The incomes that the tax bands apply to, as money that comes in after tax. -/
def Run.afterTax (r : Run) : List Flow :=
  (inOrder r.incomes).map fun f =>
    { Flow.nothing f.day with
      in_ := r.taxYear.kept f.taxed (r.taxYear.earned r.start r.incomes f.day) }

/-- Whether there is any interest to charge or to pay. -/
def Bank.hasInterest (k : Bank) : Bool := k.overdraftYearly != 0 || k.savingsYearly != 0

def Run.hasInterest (r : Run) : Bool :=
  r.cost != 0 || r.earned != 0 || r.bank.hasInterest || r.changes.any (·.2.hasInterest)

/-- The first day of a month. Months are counted from January of the year 0. -/
def monthStart (month : Int) : Day := (Date.mk (month / 12) (month % 12 + 1) 1).toDay

/-- Every first of a month from `start` to `stop`, and perhaps a few more. No month is shorter than 28
days. -/
def postings (start stop : Day) : List Day :=
  let from_ := Date.ofDay start
  let month := from_.year * 12 + (from_.month - 1)
  (List.range ((stop - start).toNat / 28 + 3)).map fun (k : Nat) => monthStart (month + k)

/-- The days on which something may happen although nothing moves. -/
def Run.marks (r : Run) : List Flow :=
  (if r.hasInterest then (postings r.start r.stop).map Flow.nothing else []) ++
    r.changes.map fun c => Flow.nothing c.1

/-- The flows of a run in order, from its first day to its last. There is always one on the first day,
even if it moves nothing, so that the first day is looked at. -/
def Run.line (r : Run) : List Flow :=
  let inside (f : Flow) : Bool := r.start ≤ f.day && f.day ≤ r.stop
  (r.groups ++ [r.afterTax, r.marks]).foldr
    (fun fs line => merge (inOrder (fs.filter inside)) line)
    ([Flow.nothing r.start].filter inside)

/-- A day on which something happens, and the days after it on which nothing does. -/
structure Moment where
  day : Day
  out : Nat
  in_ : Nat
  late : Nat
  bank : Bank
  /-- Whether interest is charged and paid on this day. -/
  post : Bool
  /-- How many days there are until the next moment. -/
  days : Nat

/-- The day of the next flow, or the day after the last one of the plan. -/
def nextDay (stop : Day) : List Flow → Day
  | [] => stop + 1
  | g :: _ => g.day

/-- The moments for some flows in order of date. -/
def momentsFrom (bankOn : Day → Bank) (post : Day → Bool) (stop : Day) : List Flow → List Moment
  | [] => []
  | f :: fs =>
    { day := f.day, out := f.out, in_ := f.in_, late := f.late, bank := bankOn f.day
      post := post f.day, days := (nextDay stop fs - f.day).toNat } :: momentsFrom bankOn post stop fs

def Run.posts (r : Run) (d : Day) : Bool := r.hasInterest && isPosting d

def Run.moments (r : Run) : List Moment := momentsFrom r.bankOn r.posts r.stop r.line

/-- Where the money stands before the first day. -/
def Run.begin (r : Run) : Standing := { balance := r.money, cost := r.cost, earned := r.earned }

/-! ## Going through the moments -/

/-- The balance at its lowest on the day of a moment. -/
def Moment.low (m : Moment) (s : Standing) : Cents :=
  afterOut m.bank.overdraft s.balance (m.out + if m.post then s.cost.ceil.toNat else 0) m.late

/-- Interest on the same amount for some days. -/
def accrue (before : Rat) (amount : Nat) (yearly : Rat) (days : Nat) : Rat :=
  if yearly = 0 ∨ amount = 0 then before else before + ((amount * days : Nat) : Rat) * (yearly / 365)

/-- Where the money stands before the next moment. -/
def Moment.next (m : Moment) (s : Standing) : Standing :=
  let balance := m.low s + m.in_ + if m.post then s.earned.floor.toNat else 0
  { balance
    cost := accrue (if m.post then 0 else s.cost) (-balance).toNat m.bank.overdraftYearly m.days
    earned := accrue (if m.post then 0 else s.earned) (balance - m.bank.savingsAbove).toNat
      m.bank.savingsYearly m.days }

/-- What counts besides the balance: the overdraft, unless only the user's own money counts. -/
def Bank.room (own : Bool) (k : Bank) : Nat := if own then 0 else k.overdraft

/-- The first moment at which available money is below the floor, with the missing amount. -/
def firstShort (floor : Cents) : List Moment → Standing → Option (Day × Cents)
  | [], _ => none
  | m :: ms, s =>
    let low := m.low s + m.bank.overdraft
    if low < floor then some (m.day, floor - low) else firstShort floor ms (m.next s)

/-- The lowest point that money reaches. `room` is what counts besides the balance so far. -/
def lowest (own : Bool) : (room : Nat) → List Moment → Standing → Cents
  | room, [], s => s.balance + room
  | _, m :: ms, s => min (m.low s + m.bank.room own) (lowest own (m.bank.room own) ms (m.next s))

/-- Where the money stands after the last moment. -/
def standingAfter : List Moment → Standing → Standing
  | [], s => s
  | m :: ms, s => standingAfter ms (m.next s)

/-- Available money at its lowest on a day. -/
def lowOn (d : Day) : (room : Nat) → List Moment → Standing → Cents
  | room, [], s => s.balance + room
  | room, m :: ms, s =>
    if m.day < d then lowOn d m.bank.overdraft ms (m.next s)
    else if m.day = d then m.low s + m.bank.overdraft
    else s.balance + room

/-! ## How much can be spent -/

/-- The largest amount for which `g` is not below zero. It is `low` or more, and at most `high`. `g` falls
by at least one for each cent, so its value says how far the answer can be. That finds it in a few
steps, and halving is there so that `steps` steps are always enough. -/
def largest (g : Cents → Cents) : (steps : Nat) → (low high : Cents) → Cents
  | 0, low, _ => low
  | n + 1, low, high =>
    if high ≤ low then low else
    let atHigh := g high
    if 0 ≤ atHigh then high else
    let low := max low (high + atHigh)
    let high := min (high - 1) (low + g low)
    if high ≤ low then low else
    let middle := (low + high + 1) / 2
    if 0 ≤ g middle then largest g n middle high else largest g n low (middle - 1)

/-- The largest amount for which `g` is not below zero. -/
def largestAmount (g : Cents → Cents) : Cents :=
  let now := g 0
  let low := min 0 now
  let high := if 0 ≤ now then now else now + g now
  largest g ((high - low).toNat.log2 + 1) low high

/-- The most that can be taken out before the first day while money stays at or above the floor. Below
zero, it is the least that must be added. -/
def Run.spare (r : Run) (own : Bool) (floor : Cents) : Cents :=
  let moments := r.moments
  let begin_ := r.begin
  largestAmount fun x =>
    lowest own (r.bank.room own) moments { begin_ with balance := begin_.balance - x } - floor

/-! ## Branches -/

/-- The bank's new terms, if an item brings some. -/
def Item.bankChange (i : Item) : Option (Day × Bank) :=
  match i.fact with
  | .bank day k => some (day, k)
  | _ => none

/-- Whether the tax bands apply to an item. -/
def Item.isBanded (i : Item) : Bool :=
  match i.fact with
  | .income _ _ _ .bands => true
  | _ => false

def Branch.run (b : Branch) : Run :=
  { start := b.start, stop := b.stop, money := b.begin, groups := b.items.map b.flowsOf
    incomes := (b.items.filter (·.isBanded)).flatMap b.flowsOf
    bank := b.bank, changes := b.items.filterMap (·.bankChange)
    cost := b.costBefore, earned := b.earnedBefore, taxYear := b.taxYear }

/-- The first day on which this branch is broke, if there is one, and what is missing. -/
def Branch.firstShort (b : Branch) (floor : Cents) : Option (Day × Cents) :=
  Rainproof.firstShort floor b.run.moments b.run.begin

/-- The most that this branch can do without today: without going broke, or without using the overdraft
if only the user's own money counts. -/
def Branch.spare (b : Branch) (own : Bool) (floor : Cents) : Cents := b.run.spare own floor

/-- What is still owed on loans and on help after the last day. -/
def Branch.debts (b : Branch) : Nat :=
  (b.items.map fun i => match i.fact with
    | .loan l => b.valueOut ⟨l.owedOn (b.rows l) b.stop, l.currency⟩ b.stop
    | .help _ _ m (some back) => if b.stop < back then b.valueOut m b.stop else 0
    | _ => 0).sum

/-- Final money of a run, if this much is owed besides the overdraft's cost. -/
def Run.final (r : Run) (debts : Nat) : Cents :=
  let s := standingAfter r.moments r.begin
  s.balance - (debts + s.cost.ceil.toNat : Nat)

/-- Final money. -/
def Branch.finalQuick (b : Branch) : Cents := b.run.final b.debts

/-- Every payment of these rows that falls inside the plan is made on its day. When money never
falls below zero there is nothing to look for. -/
def Branch.pays (b : Branch) (rows : List Row) : Bool :=
  let moments := b.run.moments
  let begin_ := b.run.begin
  let room := b.bank.overdraft
  decide (0 ≤ lowest false room moments begin_) || rows.all fun r =>
    !(decide (0 < r.paid + r.fee ∧ b.start ≤ r.day ∧ r.day ≤ b.stop)) ||
      decide (0 ≤ lowOn r.day room moments begin_)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Search.lean -/

section

/-!
# The whole tree, once

Each function here goes through a tree once, giving each path a value at its end. `value` says what
a path is worth. On the way down it collects what the path has met so far.
-/

namespace Rainproof

mutual
/-- The lowest value of any path that the picks can reach. -/
def Tree.least (σ : Picks) : (value : Path → Int) → Tree → Int
  | value, .stop => value Path.done
  | value, .step items next => next.least σ (fun q => value (q.after items))
  | value, .choice id _ options => options.leastPicked σ value (σ id)
  | value, .event _ _ outcomes => outcomes.leastOf σ value outcomes.total
def Forest.leastPicked (σ : Picks) : (value : Path → Int) → Forest → Nat → Int
  | value, .nil, _ => value Path.done
  | value, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.least σ (fun q => value (q.via label))
    else rest.leastPicked σ value (n - 1)
def Forest.leastOf (σ : Picks) : (value : Path → Int) → Forest → (total : Nat) → Int
  | value, .nil, _ => value Path.done
  | value, .cons label w t rest, total =>
    let one := t.least σ (fun q => value (q.byChance label w total))
    if rest.isNil then one else min one (rest.leastOf σ value total)
end

mutual
/-- The average value of the paths that the picks can reach, weighted by chance. -/
def Tree.average (σ : Picks) : (value : Path → Rat) → Tree → Rat
  | value, .stop => value Path.done
  | value, .step items next => next.average σ (fun q => value (q.after items))
  | value, .choice id _ options => options.averagePicked σ value (σ id)
  | value, .event _ _ outcomes =>
    if outcomes.isNil then value Path.done else outcomes.averageOf σ value outcomes.total
def Forest.averagePicked (σ : Picks) : (value : Path → Rat) → Forest → Nat → Rat
  | value, .nil, _ => value Path.done
  | value, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.average σ (fun q => value (q.via label))
    else rest.averagePicked σ value (n - 1)
def Forest.averageOf (σ : Picks) : (value : Path → Rat) → Forest → (total : Nat) → Rat
  | _, .nil, _ => 0
  | value, .cons label w t rest, total =>
    (w : Rat) / total * t.average σ (fun q => value (q.byChance label w total)) +
      rest.averageOf σ value total
end

/-- A value, with the picks at open choices that lead to it. -/
structure Found where
  value : Int
  picks : List (Nat × Nat)

/-- How open choices are decided: by the user's right choices, or by the worst ones. -/
inductive Mode where
  | right
  | worst
deriving DecidableEq

/-- Whether the first value is to be kept. -/
def Mode.keeps : Mode → Int → Int → Bool
  | .right, x, y => y ≤ x
  | .worst, x, y => x ≤ y

mutual
/-- Decides the open choices, and gives the lowest value of any path that can then be reached: the
highest such value when the mode is `right`, and the lowest when it is `worst`. -/
def Tree.search (mode : Mode) (σ : Settled) : (value : Path → Int) → Tree → Found
  | value, .stop => ⟨value Path.done, []⟩
  | value, .step items next => next.search mode σ (fun q => value (q.after items))
  | value, .choice id _ options =>
    match σ id with
    | some n => options.searchPicked mode σ value n
    | none =>
      let (n, found) := options.searchOpen mode σ value 0
      ⟨found.value, (id, n) :: found.picks⟩
  | value, .event _ _ outcomes => outcomes.searchOf mode σ value outcomes.total
def Forest.searchPicked (mode : Mode) (σ : Settled) : (value : Path → Int) → Forest → Nat → Found
  | value, .nil, _ => ⟨value Path.done, []⟩
  | value, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.search mode σ (fun q => value (q.via label))
    else rest.searchPicked mode σ value (n - 1)
/-- Tries every option. The first of these options has the number `n`. -/
def Forest.searchOpen (mode : Mode) (σ : Settled) :
    (value : Path → Int) → Forest → (n : Nat) → Nat × Found
  | value, .nil, n => (n, ⟨value Path.done, []⟩)
  | value, .cons label _ t rest, n =>
    let one := t.search mode σ (fun q => value (q.via label))
    if rest.isNil then (n, one)
    else
      let other := rest.searchOpen mode σ value (n + 1)
      if mode.keeps one.value other.2.value then (n, one) else other
def Forest.searchOf (mode : Mode) (σ : Settled) :
    (value : Path → Int) → Forest → (total : Nat) → Found
  | value, .nil, _ => ⟨value Path.done, []⟩
  | value, .cons label w t rest, total =>
    let one := t.search mode σ (fun q => value (q.byChance label w total))
    if rest.isNil then one
    else
      let others := rest.searchOf mode σ value total
      ⟨min one.value others.value, one.picks ++ others.picks⟩
end

/-- Settles every open choice: as found, or else with the first option. -/
def Found.fill (found : Found) (σ : Settled) : Picks :=
  fun id => (σ id).getD ((found.picks.lookup id).getD 0)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Checks.lean -/

section

/-!
# The checks, as the program runs them

The first part answers for picks that settle every choice. The second part is for picks that leave
some open. `Always` means whatever the user chooses later, and `Right` means with the right choices.
-/

namespace Rainproof

/-! ## Every choice settled -/

/-- Why a plan is not safe: the branch, the first day below the floor, and what is missing. -/
structure Failure where
  branch : Branch
  day : Day
  short : Cents

/-- The first branch that goes broke, with the day and the missing amount. -/
def firstFail (p : Plan) (σ : Picks) : Option Failure :=
  (p.branches σ).findSome? fun b => (b.firstShort p.floor).map fun (d, s) => ⟨b, d, s⟩

/-- **Check 1.** The plan never goes broke. -/
def checkNeverBroke (p : Plan) (σ : Picks) : Bool := (firstFail p σ).isNone

/-- What the user can spend today if the world takes this path. If `own` is true, it is without ever
using the overdraft. -/
def Plan.spareOn (p : Plan) (own : Bool) (q : Path) : Cents := (p.branch q).spare own p.floor

/-- **Check 2.** The most that can be taken out today without ever going broke. Below zero, it is
the least that must be added. -/
def safe (p : Plan) (σ : Picks) : Cents := p.tree.least σ (p.spareOn false)

/-- Final money if the world takes this path. -/
def Plan.finalOn (p : Plan) (q : Path) : Cents := (p.branch q).finalQuick

/-- **Check 3.** The lowest final money on any branch. -/
def worst (p : Plan) (σ : Picks) : Cents := p.tree.least σ p.finalOn

/-- A branch that ends with the lowest final money. -/
def worstBranch (p : Plan) (σ : Picks) : Option Branch :=
  let w := worst p σ
  (p.branches σ).find? fun b => b.finalQuick = w

/-- **Check 4.** The chance of going broke. -/
def chanceBroke (p : Plan) (σ : Picks) : Rat :=
  p.tree.average σ fun q => if ((p.branch q).firstShort p.floor).isSome then 1 else 0

/-- **Check 5.** Average final money, weighted by chance. -/
def average (p : Plan) (σ : Picks) : Rat := p.tree.average σ fun q => (p.finalOn q : Rat)

/-- **Check 6, first part.** Every payment of the loan that falls inside the plan is made on its
day. -/
def paidInPlan (p : Plan) (σ : Picks) (id : Nat) : Bool :=
  (p.branches σ).all fun b => (b.loans.filter (·.id = id)).all fun l => b.pays (b.rows l)

/-- **Check 6, second part.** The last payment clears the loan, if every payment is made. -/
def clears (p : Plan) (σ : Picks) (id : Nat) : Bool :=
  (p.branches σ).all fun b =>
    (b.loans.filter (·.id = id)).all fun l => l.leftAtEnd (b.rows l) = 0

/-- **Check 6, second part.** What a loan costs in total: the amount, the interest and the fees. -/
def Loan.cost (l : Loan) (rows : List Row) : Nat :=
  l.amount + (rows.map (·.interest)).sum + (rows.map (·.fee)).sum + l.setUpFee

instance (r : Rule) (b : Branch) (w : Week) : Decidable (r.Holds b w) := by
  unfold Rule.Holds
  split
  · dsimp only; split <;> infer_instance
  · infer_instance

/-- The first rule that a branch breaks, and the week. -/
def Branch.breaks (b : Branch) (weeks : List Week) (rules : List Rule) : Option (Week × Rule) :=
  weeks.findSome? fun w => (rules.find? fun r => !decide (r.Holds b w)).map fun r => (w, r)

/-- The first broken rule, with the branch and the week. -/
def firstBroken (p : Plan) (σ : Picks) : Option (Branch × Week × Rule) :=
  let weeks := p.weeks
  (p.branches σ).findSome? fun b => (b.breaks weeks p.rules).map fun x => (b, x)

/-- **Check 7.** Every rule holds in every week of every branch. -/
def checkRules (p : Plan) (σ : Picks) : Bool := (firstBroken p σ).isNone

/-! ## Some choices open -/

/-- What the user can spend today, and the picks that decide it. -/
def safeFound (mode : Mode) (p : Plan) (σ : Settled) : Found := p.tree.search mode σ (p.spareOn false)

/-- The lowest final money, and the picks that decide it. -/
def worstFound (mode : Mode) (p : Plan) (σ : Settled) : Found := p.tree.search mode σ p.finalOn

/-- One if the rules hold when the world takes this path, and zero if not. -/
def Plan.rulesOn (p : Plan) (weeks : List Week) (q : Path) : Int :=
  if ((p.branch q).breaks weeks p.rules).isNone then 1 else 0

/-- One if the rules hold on every branch and zero if not, and the picks that decide it. -/
def rulesFound (mode : Mode) (p : Plan) (σ : Settled) : Found :=
  p.tree.search mode σ (p.rulesOn p.weeks)

/-- **Check 2 with open choices.** Safe to spend whatever the user chooses later. -/
def safeAlways (p : Plan) (σ : Settled) : Cents := (safeFound .worst p σ).value

/-- **Check 2 with open choices.** Safe to spend if the user then makes the right choices. -/
def safeRight (p : Plan) (σ : Settled) : Cents := (safeFound .right p σ).value

/-- What the user can spend today without ever using the overdraft, and the picks that decide it. -/
def safeOwnFound (mode : Mode) (p : Plan) (σ : Settled) : Found :=
  p.tree.search mode σ (p.spareOn true)

/-- **Check 2 without the overdraft.** Safe to spend whatever the user chooses later. -/
def safeOwnAlways (p : Plan) (σ : Settled) : Cents := (safeOwnFound .worst p σ).value

/-- **Check 2 without the overdraft.** Safe to spend if the user then makes the right choices. -/
def safeOwnRight (p : Plan) (σ : Settled) : Cents := (safeOwnFound .right p σ).value

/-- **Check 1 with open choices.** Never broke, whatever the user chooses later. -/
def always (p : Plan) (σ : Settled) : Bool := decide (0 ≤ safeAlways p σ)

/-- **Check 1 with open choices.** Never broke if the user makes the right choices. -/
def withRightChoices (p : Plan) (σ : Settled) : Bool := decide (0 ≤ safeRight p σ)

/-- The right choices for check 1. They also leave the most to spend today. -/
def rightChoices (p : Plan) (σ : Settled) : Picks := (safeFound .right p σ).fill σ

/-- **Check 3 with open choices.** The lowest final money whatever the user chooses later. -/
def worstAlways (p : Plan) (σ : Settled) : Cents := (worstFound .worst p σ).value

/-- **Check 3 with open choices.** The best that the lowest final money can be. -/
def worstRight (p : Plan) (σ : Settled) : Cents := (worstFound .right p σ).value

/-- **Check 7 with open choices.** The rules hold whatever the user chooses later. -/
def rulesAlways (p : Plan) (σ : Settled) : Bool := (rulesFound .worst p σ).value == 1

/-- **Check 7 with open choices.** The rules hold if the user makes the right choices. -/
def rulesRight (p : Plan) (σ : Settled) : Bool := (rulesFound .right p σ).value == 1

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Goals.lean -/

section

/-!
# What a good plan is

The user picks a goal and Rainproof looks for the choices that reach it. Rules are must-haves and
always apply. A wish may be broken, and the user says what keeping it is worth.
-/

namespace Rainproof

/-- Something that the user would like to keep in every week. -/
structure Wish where
  rule : Rule
  /-- What keeping it is worth to the user, in home money. -/
  worth : Nat
deriving Repr, DecidableEq

/-- What the wishes that a branch keeps are worth. -/
def Branch.wished (b : Branch) (weeks : List Week) (wishes : List Wish) : Nat :=
  (wishes.map fun w => if ∀ week ∈ weeks, w.rule.Holds b week then w.worth else 0).sum

/-- The hours of paid work and study in the whole plan, in hundredths of an hour. -/
def Branch.busy (b : Branch) : Rat :=
  ((b.items.map fun i => match i.fact with
    | .time .paidWork _ perWeek first last | .time .study _ perWeek first last =>
      perWeek * sharedDays first last b.start b.stop
    | _ => 0).sum : Nat) / 7

/-- What the user wants most. -/
inductive Goal where
  /-- Never broke, and then the highest average of final money and what the kept wishes are worth. -/
  | richest
  /-- The lowest chance of going broke. -/
  | leastRisk
  /-- The best worst case: the highest final money on the branch where it is lowest. -/
  | safest
  /-- Never broke, and then the fewest hours of paid work and study, on average. -/
  | freest
deriving Repr, DecidableEq

/-- The average of a value over the branches of a plan, weighted by chance. -/
def Plan.mean (p : Plan) (σ : Picks) (value : Branch → Rat) : Rat :=
  ((p.branches σ).map fun b => b.chance * value b).sum

/-- Average final money, plus the average worth of the wishes that are kept. -/
def Plan.wealth (p : Plan) (wishes : List Wish) (σ : Picks) : Rat :=
  p.mean σ fun b => (b.final : Rat) + b.wished p.weeks wishes

/-- Whether these choices may be used at all. -/
def Goal.Allowed (g : Goal) (p : Plan) (σ : Picks) : Prop :=
  RulesHold p σ ∧ match g with
    | .richest | .freest => NeverBroke p σ
    | .leastRisk | .safest => True

/-- How good these choices are for the goal. More is better. -/
noncomputable def Goal.score (g : Goal) (p : Plan) (wishes : List Wish) (σ : Picks) : Rat :=
  match g with
  | .richest => p.wealth wishes σ
  | .leastRisk => -trueChanceBroke p σ
  | .safest => worst p σ
  | .freest => -p.mean σ (·.busy)

/-- **The goal with a limit.** The rules hold, and the chance of going broke is at most `most`. -/
def AllowedWithin (p : Plan) (most : Rat) (σ : Picks) : Prop :=
  RulesHold p σ ∧ trueChanceBroke p σ ≤ most

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Looks.lean -/

section

/-!
# Choices that look alike

Sometimes the user has to pick without knowing how things stand. The world has already gone one way or
another, but the user cannot see which. The tree then has a choice on each of these ways, and the choices
*look alike*: what the user picks at one of them, they pick at all of them.

Nothing else changes. Once it is clear what the user picks at each choice, the branches of the plan, their
chances and their money are those of `Rainproof/Semantics.lean`.
-/

namespace Rainproof

/-- What each choice looks like to the user. Two choices look alike when their looks are the same. -/
abbrev Looks := Nat → Nat

/-- The looks when the choices in each of these groups look alike. A choice looks like the first one of its group,
and a choice in no group looks like itself. -/
def looksOf (groups : List (List Nat)) : Looks := fun id =>
  ((groups.find? (·.contains id)).bind (·.head?)).getD id

/-- What the user picks at each choice, when `ρ` says what they pick for each look. -/
def Picks.seeing (ρ : Picks) (looks : Looks) : Picks := fun id => ρ (looks id)

/-- What is settled at each choice, when `σ` says what is settled for each look. -/
def Settled.seeing (σ : Settled) (looks : Looks) : Settled := fun id => σ (looks id)

/-- `σ`, and also `n` for the look `c`. -/
def Settled.also (σ : Settled) (c n : Nat) : Settled := fun i => if i = c then some n else σ i

/-- What is settled in `σ` is settled in the same way in `σ'`. -/
def Settled.Within (σ σ' : Settled) : Prop := ∀ c n, σ c = some n → σ' c = some n

theorem Settled.within_also {σ : Settled} {c : Nat} (h : σ c = none) (n : Nat) :
    σ.Within (σ.also c n) := by
  intro i m e
  have : i ≠ c := fun same => by rw [same, h] at e; cases e
  rw [Settled.also, ite_eq_right this]
  exact e

mutual
/-- No way through the tree meets two choices that look alike. This is so for everybody who remembers what
they have picked: the second time, they know that they have been here before. -/
def Tree.NeverTwice (looks : Looks) : Tree → Prop
  | .stop => True
  | .step _ next => next.NeverTwice looks
  | .choice id _ options => (∀ i ∈ options.choices, looks i ≠ looks id) ∧ options.NeverTwice looks
  | .event _ _ outcomes => outcomes.NeverTwice looks
def Forest.NeverTwice (looks : Looks) : Forest → Prop
  | .nil => True
  | .cons _ _ t rest => t.NeverTwice looks ∧ rest.NeverTwice looks
end

mutual
/-- How the program finds out whether this is so. The answer comes with a proof that it is right. -/
def Tree.neverTwice? (looks : Looks) : (t : Tree) → Decidable (t.NeverTwice looks)
  | .stop => inferInstanceAs (Decidable True)
  | .step _ next => next.neverTwice? looks
  | .choice id _ options =>
    have := options.neverTwice? looks
    inferInstanceAs (Decidable ((∀ i ∈ options.choices, looks i ≠ looks id) ∧ options.NeverTwice looks))
  | .event _ _ outcomes => outcomes.neverTwice? looks
def Forest.neverTwice? (looks : Looks) : (os : Forest) → Decidable (os.NeverTwice looks)
  | .nil => inferInstanceAs (Decidable True)
  | .cons _ _ t rest =>
    have := t.neverTwice? looks
    have := rest.neverTwice? looks
    inferInstanceAs (Decidable (t.NeverTwice looks ∧ rest.NeverTwice looks))
end

instance (looks : Looks) (t : Tree) : Decidable (t.NeverTwice looks) := t.neverTwice? looks

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Ranges.lean -/

section

/-!
# Rates that are not known yet

The user may give a range for an exchange rate or for a loan's yearly rate instead of trusting one
number. Check 8 is about every rate in the range. A rate is taken to stay where it is for the whole
plan, unless an event in the tree changes it.
-/

namespace Rainproof

/-- A rate that may turn out differently. -/
inductive Moving where
  /-- How much foreign money one unit of home money buys, as in `Quote.units`. -/
  | exchange (currency : String)
  /-- The yearly rate of the loan with this number, as in `Loan.yearly`. -/
  | loan (id : Nat)
deriving Repr, DecidableEq

/-- A rate and where it may lie. Both ends belong to the range. -/
structure Range where
  rate : Moving
  low : Rat
  high : Rat
deriving Repr, DecidableEq

mutual
/-- The same tree after changing what happens, item by item. -/
def Tree.mapFacts (f : Fact → Fact) : Tree → Tree
  | .stop => .stop
  | .step items next => .step (items.map fun i => { i with fact := f i.fact }) (next.mapFacts f)
  | .choice id day options => .choice id day (options.mapFacts f)
  | .event id day outcomes => .event id day (outcomes.mapFacts f)
def Forest.mapFacts (f : Fact → Fact) : Forest → Forest
  | .nil => .nil
  | .cons label weight t rest => .cons label weight (t.mapFacts f) (rest.mapFacts f)
end

/-- Gives the loan with this number another yearly rate. -/
def Fact.withYearly (id : Nat) (x : Rat) : Fact → Fact
  | .loan l => .loan (if l.id = id then { l with yearly := x } else l)
  | f => f

/-- The same plan if a rate turns out to be `x`. -/
def Plan.withRate (p : Plan) (x : Rat) : Moving → Plan
  | .exchange currency =>
    { p with quotes := p.quotes.map fun q => if q.currency = currency then { q with units := x } else q }
  | .loan id => { p with tree := p.tree.mapFacts (Fact.withYearly id x) }

/-- The same plan with one rate for each range, in the same order. -/
def Plan.at (p : Plan) : List Range → List Rat → Plan
  | r :: ranges, x :: rates => (p.withRate x r.rate).at ranges rates
  | _, _ => p

/-- There is one rate for each range, and it lies inside. -/
def Inside : List Range → List Rat → Prop
  | [], [] => True
  | r :: ranges, x :: rates => (r.low ≤ x ∧ x ≤ r.high) ∧ Inside ranges rates
  | _, _ => False

/-- **What check 8 is about.** The plan never goes broke, keeps every rule, and ends with at least
`least` on every branch. -/
def Holds (p : Plan) (σ : Picks) (least : Cents) : Prop :=
  NeverBroke p σ ∧ RulesHold p σ ∧ ∀ b ∈ p.branches σ, least ≤ b.final

/-- What the program checks before it uses a range. -/
def Range.valid (r : Range) : Bool :=
  decide (r.low ≤ r.high) && match r.rate with
    | .exchange _ => decide (0 < r.low)
    | .loan _ => decide (0 ≤ r.low)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/File/Read.lean -/

section

/-!
# Reading a plan

An error says where it is, what kind it is and what was found there.

Amounts, rates and percentages are text. An amount is written in the currency's main unit, such as
`1100.50`, and is never negative, except for the money in the bank. `Rainproof/Proofs/File.lean`
proves that this reader gives back every plan that `Rainproof/File/Write.lean` writes.
-/

namespace Rainproof

/-- What is saved: the plan, the picks made so far, the wishes, the ranges and which choices look alike. -/
structure Saved where
  name : String
  plan : Plan
  /-- Pairs of a choice and the option taken there. A choice without one is open. -/
  picks : List (Nat × Nat)
  wishes : List Wish
  ranges : List Range
  /-- Groups of choices that look alike to the user. A choice in none of them looks like no other. -/
  alike : List (List Nat)

/-- What each choice of a saved plan looks like to the user. -/
def Saved.looks (s : Saved) : Looks := looksOf s.alike

namespace File

private def shorten (s : String) : String :=
  if s.length ≤ 60 then s else (s.take 60).toString ++ "…"

def fail (code place : String) (found : String := "") : Read α :=
  throw { code, place, found := shorten found }

/-! ## Fields -/

/-- Reads a value. The text says where it is. -/
abbrev Reader (α : Type) := Doc → String → Read α

def get? : Doc → String → Option Doc
  | .obj fields, name => fields.lookup name
  | _, _ => none

/-- The place of a field: `plan.tree`, or just `plan` for a field of the whole file. -/
def inside (place name : String) : String := if place = "" then name else s!"{place}.{name}"

def field (read : Reader α) (j : Doc) (place name : String) : Read α :=
  match get? j name with
  | some v => read v (inside place name)
  | none => fail "missing" (inside place name)

/-- Reads a field if it is there and is not `null`, and uses `usual` if not. -/
def fieldOr (usual : α) (read : Reader α) (j : Doc) (place name : String) : Read α :=
  match get? j name with
  | none | some .null => pure usual
  | some v => read v (inside place name)

def field? (read : Reader α) : (j : Doc) → (place name : String) → Read (Option α) :=
  fieldOr none fun v place => do return some (← read v place)

/-- Refuses a field that has none of these names, or that is there twice. It would otherwise be left
out of the answer without a word. -/
def only (names : List String) (j : Doc) (place : String) : Read Unit :=
  match j with
  | .obj fields =>
    match fields.find? fun (name, _) => !names.contains name with
    | some (name, _) => fail "unknown-field" (inside place name)
    | none =>
      if (fields.map (·.1)).Nodup then pure () else fail "repeated-field" place
  | v => fail "not-an-object" place v.print

/-! ## Values -/

def text : Reader String
  | .str s, _ => pure s
  | v, place => fail "not-text" place v.print

def nat : Reader Nat
  | .num (.ofNat n), _ => pure n
  | v, place => fail "not-a-whole-number" place v.print

def flag : Reader Bool
  | .bool b, _ => pure b
  | v, place => fail "not-yes-or-no" place v.print

/-- Reads text that `parse` understands, or fails with this code. -/
def parsed (code : String) (parse : String → Option α) : Reader α := fun v place => do
  let s ← text v place
  match parse s with
  | some x => pure x
  | none => fail code place s

def day : Reader Day := parsed "not-a-date" parseDay?
def percent : Reader Rat := parsed "not-a-percentage" parsePercent?
def amount (decimals : Nat) : Reader Nat := parsed "not-money" (parseAmount? decimals)

/-- Hours or days a week, with at most two decimals. -/
def perWeek : Reader Nat := parsed "not-a-number" (parseAmount? 2)

def decimals (currency place : String) : Read Nat :=
  match decimalsOf? currency with
  | some n => pure n
  | none => fail "unknown-currency" place currency

/-- Reads every entry of a list. The first one has the number `i`. -/
def readEach (read : Reader α) (place : String) : List Doc → (i : Nat) → (done : List α) →
    Read (List α)
  | [], _, done => pure done.reverse
  | v :: vs, i, done => do
    let x ← read v s!"{place}[{i}]"
    readEach read place vs (i + 1) (x :: done)

def list (read : Reader α) : Reader (List α)
  | .arr items, place => readEach read place items 0 []
  | v, place => fail "not-a-list" place v.print

/-! ## Items -/

/-- An amount and its currency, which is the home currency unless the entry says otherwise. -/
def money (home : String) (j : Doc) (place : String) : Read Money := do
  let currency ← fieldOr home text j place "currency"
  let decimals ← decimals currency s!"{place}.currency"
  return { amount := ← field (amount decimals) j place "amount", currency }

/-- What one unit of home money buys, in main units as banks and newspapers write it, as the core
counts it: in the smallest units of both. -/
def inSmallest (home foreign : Nat) (units : Rat) : Rat :=
  units * (10 ^ foreign : Nat) / (10 ^ home : Nat)

/-- How the bank converts a currency. -/
def quote (home : String) : Reader Quote := fun j place => do
  let currency ← field text j place "currency"
  let foreign ← decimals currency s!"{place}.currency"
  let homeDecimals ← decimals home place
  let units ← field (parsed "not-a-rate" parseRate?) j place "units"
  let fee ← fieldOr 0 percent j place "feePercent"
  let q : Quote := { currency, units := inSmallest homeDecimals foreign units, fee }
  if q.valid then pure q else fail "not-a-rate" s!"{place}.units"

/-- The fields that say what the bank does with the balance. -/
def bankNames : List String := ["overdraft", "overdraftPercent", "savingsAbove", "savingsPercent"]

/-- What the bank does with the balance, in home money. What is left out is nothing. -/
def bank (home : String) : Reader Bank := fun j place => do
  let decimals ← decimals home place
  return {
    overdraft := ← fieldOr 0 (amount decimals) j place "overdraft"
    overdraftYearly := ← fieldOr 0 percent j place "overdraftPercent"
    savingsAbove := ← fieldOr 0 (amount decimals) j place "savingsAbove"
    savingsYearly := ← fieldOr 0 percent j place "savingsPercent" }

/-- How income is taxed: by the bands of the tax year, or a share of it, which is nothing unless the
entry says otherwise. -/
def incomeTax : Reader IncomeTax := fun j place => do
  if ← fieldOr false flag j place "taxBands" then
    match ← field? percent j place "taxPercent" with
    | none => pure .bands
    | some _ => fail "two-taxes" s!"{place}.taxPercent"
  else return .share (← fieldOr 0 percent j place "taxPercent")

def use : Reader Use := fun v place => do
  match ← text v place with
  | "paid-work" => pure .paidWork
  | "study" => pure .study
  | "people" => pure .people
  | "rest" => pure .rest
  | "living" => pure .living
  | s => fail "unknown-kind" place s

/-- The most payments that a loan may have: a hundred years of them. -/
def maxPayments : Nat := 1200

def loan (home : String) (j : Doc) (place : String) : Read Loan := do
  let currency ← fieldOr home text j place "currency"
  let decimals ← decimals currency s!"{place}.currency"
  let l : Loan := {
    id := ← field nat j place "id"
    day := ← field day j place "day"
    currency
    amount := ← field (amount decimals) j place "amount"
    setUpFee := ← fieldOr 0 (amount decimals) j place "setUpFee"
    yearly := ← field percent j place "yearlyPercent"
    payments := ← field nat j place "payments"
    first := ← field day j place "first"
    typed := ← field? (amount decimals) j place "instalment"
    earlyFee := ← fieldOr 0 percent j place "earlyPercent"
    lateFee := ← fieldOr 0 (amount decimals) j place "lateFee" }
  if maxPayments < l.payments then fail "too-many-payments" s!"{place}.payments" else pure l

/-- The fields that every item may have. -/
def everyItem (names : List String) : List String := "kind" :: "what" :: "source" :: "sourceDay" :: names

def fact (home : String) (j : Doc) (place : String) : Read Fact := do
  match ← field text j place "kind" with
  | "income" =>
    only (everyItem ["day", "until", "amount", "currency", "taxPercent", "taxBands"]) j place
    let first ← field day j place "day"
    -- Something that happens once ends on the day it starts.
    let last ← fieldOr first day j place "until"
    return .income first last (← money home j place) (← incomeTax j place)
  | "bill" =>
    only (everyItem ["day", "until", "amount", "currency"]) j place
    let first ← field day j place "day"
    let last ← fieldOr first day j place "until"
    return .bill first last (← money home j place)
  | "help" =>
    only (everyItem ["who", "day", "amount", "currency", "payBack"]) j place
    return .help (← field text j place "who") (← field day j place "day") (← money home j place)
      (← field? day j place "payBack")
  | "loan" =>
    only (everyItem ["id", "day", "currency", "amount", "setUpFee", "yearlyPercent", "payments",
      "first", "instalment", "earlyPercent", "lateFee"]) j place
    return .loan (← loan home j place)
  | "loan-rate" =>
    only (everyItem ["loan", "day", "yearlyPercent"]) j place
    return .loanRate (← field nat j place "loan") (← field day j place "day")
      (← field percent j place "yearlyPercent")
  | "repay-early" =>
    only (everyItem ["loan", "day"]) j place
    return .repayEarly (← field nat j place "loan") (← field day j place "day")
  | "exchange" =>
    only (everyItem ["day", "currency", "units", "feePercent"]) j place
    return .exchange (← field day j place "day") (← quote home j place)
  | "bank" =>
    only (everyItem ("day" :: bankNames)) j place
    return .bank (← field day j place "day") (← bank home j place)
  | "time" =>
    only (everyItem ["use", "place", "perWeek", "day", "until"]) j place
    return .time (← field use j place "use") (← fieldOr "" text j place "place")
      (← field perWeek j place "perWeek") (← field day j place "day") (← field day j place "until")
  | kind => fail "unknown-kind" s!"{place}.kind" kind

def item (home : String) : Reader Item := fun j place => do
  return {
    what := ← fieldOr "" text j place "what"
    source := {
      text := ← fieldOr "" text j place "source"
      day := ← field? day j place "sourceDay" }
    fact := ← fact home j place }

/-! ## The tree -/

/-- What is known at some place in the tree. -/
structure Here where
  home : String
  known : List String
  stop : Day
  /-- The day of the last branching point. -/
  since : Day
  loans : List Nat

/-- The names of the days that must be inside the plan and not before the last branching point. -/
private def daysOf : Fact → List (String × Day)
  | .income first last .. | .bill first last _ | .time _ _ _ first last =>
    [("day", first), ("until", last)]
  | .help _ d .. | .loanRate _ d _ | .repayEarly _ d | .exchange d _ | .bank d _ =>
    [("day", d)]
  | .loan l => [("day", l.day)]

/-- Says what is wrong with an item that `Fact.valid` refuses. -/
private def Here.explain (h : Here) (f : Fact) (place : String) : Read α := do
  for (name, d) in daysOf f do
    if d < h.since ∨ h.stop < d then fail "wrong-day" s!"{place}.{name}" (formatDay d)
  match f with
  | .income first last .. | .bill first last _ | .time _ _ _ first last =>
    if last < first then fail "ends-before-start" s!"{place}.until" (formatDay last)
  | .help _ d _ (some back) =>
    if back ≤ d then fail "ends-before-start" s!"{place}.payBack" (formatDay back)
  | .loan l =>
    if l.first ≤ l.day then fail "ends-before-start" s!"{place}.first" (formatDay l.first)
    if l.payments = 0 then fail "no-payments" s!"{place}.payments"
    if l.amount < l.setUpFee then fail "fee-too-high" s!"{place}.setUpFee"
  | .loanRate id .. | .repayEarly id _ =>
    if !h.loans.contains id then fail "unknown-loan" s!"{place}.loan" (toString id)
  | _ => pure ()
  match f with
  | .income _ _ m _ | .bill _ _ m | .help _ _ m _ =>
    if !h.known.contains m.currency then fail "no-rate" s!"{place}.currency" m.currency
  | .loan l => if !h.known.contains l.currency then fail "no-rate" s!"{place}.currency" l.currency
  | .exchange _ q =>
    if !h.known.contains q.currency then fail "no-rate" s!"{place}.currency" q.currency
  | _ => pure ()
  fail "does-not-fit" place

def forest : List (String × Nat × Tree) → Forest
  | [] => .nil
  | (label, weight, t) :: rest => .cons label weight t (forest rest)

/-- The loans that are known after some items. -/
def loansAfter (loans : List Nat) (items : List Item) : List Nat :=
  loans ++ items.filterMap fun i => i.loan?.map (·.id)

/-- Refuses a day before the last branching point or after the plan. -/
def Here.branchAt (h : Here) (d : Day) (place : String) : Read Here :=
  if h.since ≤ d ∧ d ≤ h.stop then pure { h with since := d }
  else fail "wrong-day" s!"{place}.day" (formatDay d)

/-- Refuses items that `Tree.valid` would refuse, and says why. -/
def Here.accept (h : Here) (items : List Item) (place : String) : Read Unit :=
  if !(decide h.loans.Nodup) then fail "repeated-loan" s!"{place}.items"
  else
    match items.zipIdx.find? fun (i, _) => !i.fact.valid h.home h.known h.since h.stop h.loans with
    | some (i, n) => h.explain i.fact s!"{place}.items[{n}]"
    | none => pure ()

/-- An option of a choice. Its weight is not used, and is 1. -/
def option (tree : Reader Tree) : Reader (String × Nat × Tree) := fun j place => do
  only ["label", "tree"] j place
  return (← field text j place "label", 1, ← field tree j place "tree")

/-- An outcome of an event. -/
def outcome (tree : Reader Tree) : Reader (String × Nat × Tree) := fun j place => do
  only ["label", "weight", "tree"] j place
  let weight ← field nat j place "weight"
  if weight = 0 then fail "no-chance" s!"{place}.weight"
  else return (← field text j place "label", weight, ← field tree j place "tree")

/-- Reads a tree at most `depth` levels deep. -/
def tree : (depth : Nat) → Here → Reader Tree
  | 0, _, _, place => fail "too-deep" place
  | depth + 1, h, j, place => do
    match ← field text j place "kind" with
    | "stop" =>
      only ["kind"] j place
      return .stop
    | "step" =>
      only ["kind", "items", "next"] j place
      let items ← field (list (item h.home)) j place "items"
      let h := { h with loans := loansAfter h.loans items }
      h.accept items place
      return .step items (← field (tree depth h) j place "next")
    | "choice" =>
      -- `what` names a choice or an event for the reader. The answers do not use it.
      only ["kind", "id", "day", "what", "options"] j place
      let _ ← fieldOr "" text j place "what"
      let d ← field day j place "day"
      let h ← h.branchAt d place
      let options ← field (list (option (tree depth h))) j place "options"
      if options.isEmpty then fail "nothing-to-pick" s!"{place}.options"
      else return .choice (← field nat j place "id") d (forest options)
    | "event" =>
      only ["kind", "id", "day", "what", "outcomes"] j place
      let _ ← fieldOr "" text j place "what"
      let d ← field day j place "day"
      let h ← h.branchAt d place
      let outcomes ← field (list (outcome (tree depth h))) j place "outcomes"
      if outcomes.isEmpty then fail "nothing-to-pick" s!"{place}.outcomes"
      else return .event (← field nat j place "id") d (forest outcomes)
    | kind => fail "unknown-kind" s!"{place}.kind" kind

/-! ## Rules and wishes -/

/-- A rule. `more` names the fields that a wish has as well. -/
def rule (home : String) (start stop : Day) (more : List String) : Reader Rule := fun j place => do
  let what ← fieldOr "" text j place "what"
  match ← field text j place "kind" with
  | "weekly" =>
    only (["kind", "what", "use", "place", "day", "until", "atLeast", "perWeek"] ++ more) j place
    let first ← fieldOr start day j place "day"
    let last ← fieldOr stop day j place "until"
    if last < first then fail "ends-before-start" s!"{place}.until" (formatDay last) else
    let use ← field use j place "use"
    let where_ ← field? text j place "place"
    let atLeast ← field flag j place "atLeast"
    let perWeek ← field perWeek j place "perWeek"
    return { what, limit := .weekly use where_ first last atLeast perWeek }
  | "help" =>
    only (["kind", "what", "who", "most"] ++ more) j place
    let decimals ← decimals home place
    let who ← field? text j place "who"
    let most ← field (amount decimals) j place "most"
    return { what, limit := .help who most }
  | kind => fail "unknown-kind" s!"{place}.kind" kind

/-- Something that the user would like, written as a rule with what it is worth. -/
def wish (p : Plan) : Reader Wish := fun j place => do
  let decimals ← decimals p.home place
  return {
    rule := ← rule p.home p.start p.stop ["worth"] j place
    worth := ← fieldOr 0 (amount decimals) j place "worth" }

/-! ## What can be written again -/

def Money.fits (m : Money) : Bool := (decimalsOf? m.currency).any (fitsAmount · m.amount)

def Quote.fits (home : String) (q : Quote) : Bool :=
  (decimalsOf? home).any fun h => (decimalsOf? q.currency).any fun f =>
    fitsRate (inSmallest f h q.units) && fitsRate (q.fee * 100)

def Bank.fits (home : String) (k : Bank) : Bool :=
  (decimalsOf? home).any (fun d => fitsAmount d k.overdraft && fitsAmount d k.savingsAbove) &&
    fitsRate (k.overdraftYearly * 100) && fitsRate (k.savingsYearly * 100)

def IncomeTax.fits : IncomeTax → Bool
  | .share part => fitsRate (part * 100)
  | .bands => true

def TaxYear.fits (home : String) (t : TaxYear) : Bool :=
  (decimalsOf? home).any fun d => fitsAmount d t.before &&
    t.bands.all fun b => fitsAmount d b.above && fitsRate (b.share * 100)

/-- Money that may have parts of a cent, such as interest that is not charged yet. -/
def Part.fits (home : String) (q : Rat) : Bool :=
  (decimalsOf? home).any fun d => fitsRate (inSmallest d 0 q)

def Loan.fits (l : Loan) : Bool :=
  (decimalsOf? l.currency).any (fun d => fitsAmount d l.amount && fitsAmount d l.setUpFee &&
    l.typed.all (fitsAmount d) && fitsAmount d l.lateFee) &&
  fitsDay l.day && fitsDay l.first && fitsRate (l.yearly * 100) && fitsRate (l.earlyFee * 100) &&
  decide (l.payments ≤ maxPayments)

def Fact.fits (home : String) : Fact → Bool
  | .income first last m tax => fitsDay first && fitsDay last && Money.fits m && IncomeTax.fits tax
  | .bill first last m => fitsDay first && fitsDay last && Money.fits m
  | .help _ d m back => fitsDay d && Money.fits m && back.all fitsDay
  | .loan l => Loan.fits l
  | .loanRate _ d yearly => fitsDay d && fitsRate (yearly * 100)
  | .repayEarly _ d => fitsDay d
  | .exchange d q => fitsDay d && Quote.fits home q
  | .bank d k => fitsDay d && Bank.fits home k
  | .time _ _ perWeek first last => fitsDay first && fitsDay last && fitsAmount 2 perWeek

def Item.fits (home : String) (i : Item) : Bool := i.source.day.all fitsDay && Fact.fits home i.fact

mutual
/-- How many levels a tree has. -/
def height : Tree → Nat
  | .stop => 1
  | .step _ next => height next + 1
  | .choice _ _ options => heights options + 1
  | .event _ _ outcomes => heights outcomes + 1
def heights : Forest → Nat
  | .nil => 0
  | .cons _ _ t rest => max (height t) (heights rest)
end

mutual
def Tree.fits (home : String) : Tree → Bool
  | .stop => true
  | .step items next => items.all (Item.fits home) && Tree.fits home next
  | .choice _ day options => fitsDay day && Forest.fits home false options
  | .event _ day outcomes => fitsDay day && Forest.fits home true outcomes
/-- Only the outcomes of an event have weights. The options of a choice all have the weight 1. -/
def Forest.fits (home : String) (weights : Bool) : Forest → Bool
  | .nil => true
  | .cons _ w t rest => (weights || w == 1) && Tree.fits home t && Forest.fits home weights rest
end

def Rule.fits (home : String) (r : Rule) : Bool :=
  match r.limit with
  | .weekly _ _ first last _ perWeek =>
    fitsDay first && fitsDay last && decide (first ≤ last) && fitsAmount 2 perWeek
  | .help _ most => (decimalsOf? home).any (fitsAmount · most)

/-- The deepest tree that is read. -/
def maxDepth : Nat := 400

/-- True for a plan that can be written: its currencies are known, its dates lie between 1900 and
2199, and no amount or rate is absurdly large. Every plan that was read can be written again. -/
def Plan.fits (p : Plan) : Bool :=
  (decimalsOf? p.home).any (fun d => fitsAmount d p.opening.natAbs && fitsAmount d p.floor.toNat) &&
  fitsDay p.start && fitsDay p.stop && p.accounts.all Money.fits &&
  p.quotes.all (Quote.fits p.home) && p.rules.all (Rule.fits p.home) &&
  Bank.fits p.home p.bank && Part.fits p.home p.costBefore && Part.fits p.home p.earnedBefore &&
  TaxYear.fits p.home p.taxYear &&
  Tree.fits p.home p.tree && decide (height p.tree ≤ maxDepth)

/-! ## The plan -/

/-- A rate of the plan. Where it comes from is kept for the reader. The answers do not use it. -/
def planQuote (home : String) : Reader Quote := fun j place => do
  only ["currency", "units", "feePercent", "source", "sourceDay"] j place
  let _ ← fieldOr "" text j place "source"
  let _ ← field? day j place "sourceDay"
  quote home j place

/-- Money in the bank in some currency. -/
def account (home : String) : Reader Money := fun j place => do
  only ["amount", "currency"] j place
  money home j place

/-- Money in home units that may have parts of a cent. -/
def part (home : String) : Reader Rat := fun v place => do
  let d ← decimals home place
  let units ← parsed "not-a-number" parseRate? v place
  return inSmallest 0 d units

/-- The bank at the start of the plan, with the interest that is not charged or paid yet. -/
def planBank (home : String) : Reader (Bank × Rat × Rat) := fun j place => do
  only (bankNames ++ ["costBefore", "earnedBefore"]) j place
  return (← bank home j place, ← fieldOr 0 (part home) j place "costBefore",
    ← fieldOr 0 (part home) j place "earnedBefore")

/-- No overdraft, no interest, and none left over. -/
def noBank : Bank × Rat × Rat := (⟨0, 0, 0, 0⟩, 0, 0)

def band (home : String) : Reader Band := fun j place => do
  only ["above", "percent"] j place
  let d ← decimals home place
  return { above := ← field (amount d) j place "above", share := ← field percent j place "percent" }

/-- Says what is wrong with a tax year that `TaxYear.valid` refuses. -/
private def explainTax (t : TaxYear) (place : String) : Read α := do
  if t.month < 1 ∨ 12 < t.month then fail "not-a-month" s!"{place}.month" (toString t.month)
  if t.day < 1 ∨ 28 < t.day then fail "not-in-every-month" s!"{place}.day" (toString t.day)
  for (b, i) in t.bands.zipIdx do
    if 1 < b.share then fail "more-than-all" s!"{place}.bands[{i}].percent" (formatPercent b.share)
    if (t.bands[i + 1]?).any (·.above ≤ b.above) then
      fail "bands-not-rising" s!"{place}.bands[{i + 1}].above"
  fail "does-not-fit" place

def taxYear (home : String) : Reader TaxYear := fun j place => do
  only ["month", "day", "before", "bands"] j place
  let d ← decimals home place
  let t : TaxYear := {
    month := ← fieldOr 1 nat j place "month"
    day := ← fieldOr 1 nat j place "day"
    before := ← fieldOr 0 (amount d) j place "before"
    bands := ← fieldOr [] (list (band home)) j place "bands" }
  if t.valid then pure t else explainTax t place

/-- A tax year with no bands, from 1 January. -/
def noTaxYear : TaxYear := { month := 1, day := 1, bands := [], before := 0 }

/-- Reads a plan and refuses one that `Plan.valid` does not accept. -/
def plan : Reader Plan := fun j place => do
  only ["start", "stop", "home", "opening", "accounts", "floor", "bank", "taxYear", "quotes",
    "rules", "tree"] j place
  let start ← field day j place "start"
  let stop ← field day j place "stop"
  if stop < start then fail "ends-before-start" s!"{place}.stop" (formatDay stop) else
  let home ← field text j place "home"
  let homeDecimals ← decimals home s!"{place}.home"
  let quotes ← fieldOr [] (list (planQuote home)) j place "quotes"
  let known := home :: quotes.map (·.currency)
  if !(decide known.Nodup) then fail "repeated-currency" s!"{place}.quotes" else
  let accounts ← fieldOr [] (list (account home)) j place "accounts"
  match accounts.zipIdx.find? fun (m, _) => !(decide (m.currency ∈ known)) with
  | some (m, i) => fail "no-rate" s!"{place}.accounts[{i}].currency" m.currency
  | none =>
  let floor ← fieldOr 1 (amount homeDecimals) j place "floor"
  if floor < 1 then fail "floor-too-low" s!"{place}.floor" (formatAmount homeDecimals floor) else
  let opening ← field (parsed "not-money" (parseSigned? homeDecimals)) j place "opening"
  let (bank, costBefore, earnedBefore) ← fieldOr noBank (planBank home) j place "bank"
  let taxYear ← fieldOr noTaxYear (taxYear home) j place "taxYear"
  let rules ← fieldOr [] (list (rule home start stop [])) j place "rules"
  let tree ← field (tree maxDepth { home, known, stop, since := start, loans := [] }) j place "tree"
  let plan : Plan := { start, stop, home, quotes, accounts, floor, opening, bank, costBefore,
                       earnedBefore, taxYear, rules, tree }
  if !(decide plan.tree.choices.Nodup) then fail "repeated-choice" s!"{place}.tree"
  else if plan.valid && Plan.fits plan then pure plan
  else fail "does-not-fit" s!"{place}.tree"

/-! ## Picks -/

mutual
/-- Every choice in a tree, with the number of its options. -/
def optionCounts : Tree → List (Nat × Nat)
  | .stop => []
  | .step _ next => optionCounts next
  | .choice id _ options =>
    let (count, inside) := optionCountsIn options
    (id, count) :: inside
  | .event _ _ outcomes => (optionCountsIn outcomes).2
def optionCountsIn : Forest → Nat × List (Nat × Nat)
  | .nil => (0, [])
  | .cons _ _ t rest =>
    let (count, inside) := optionCountsIn rest
    (count + 1, optionCounts t ++ inside)
end

/-- What is wrong with one pick, if anything. -/
def pickWrong (counts : List (Nat × Nat)) (pick : Nat × Nat) : Option (String × String × String) :=
  match counts.lookup pick.1 with
  | none => some ("unknown-choice", "choice", toString pick.1)
  | some count => if count ≤ pick.2 then some ("unknown-option", "option", toString pick.2) else none

def pick : Reader (Nat × Nat) := fun j place => do
  only ["choice", "option"] j place
  return (← field nat j place "choice", ← field nat j place "option")

/-- Reads the user's picks. The core takes a number that is too large to mean the last option, so a
mistaken one is refused here. -/
def picks (p : Plan) : Reader (List (Nat × Nat)) := fun j place => do
  let pairs ← list pick j place
  let counts := optionCounts p.tree
  match pairs.zipIdx.find? fun (pick, _) => (pickWrong counts pick).isSome with
  | some (pick, i) =>
    let (code, name, found) := (pickWrong counts pick).getD ("does-not-fit", "choice", "")
    fail code s!"{place}[{i}].{name}" found
  | none => if (pairs.map (·.1)).Nodup then pure pairs else fail "repeated-pick" place

/-- Whether these picks can be read again. -/
def picksFit (p : Plan) (pairs : List (Nat × Nat)) : Bool :=
  pairs.all (fun pick => (pickWrong (optionCounts p.tree) pick).isNone) &&
    decide (pairs.map (·.1)).Nodup

/-! ## Choices that look alike -/

mutual
/-- What the user sees of every choice in a tree: its number, its day and the names of its options. -/
def faces : Tree → List (Nat × Day × List String)
  | .stop => []
  | .step _ next => faces next
  | .choice id day options =>
    let (names, inside) := facesIn options
    (id, day, names) :: inside
  | .event _ _ outcomes => (facesIn outcomes).2
def facesIn : Forest → List String × List (Nat × Day × List String)
  | .nil => ([], [])
  | .cons name _ t rest =>
    let (names, inside) := facesIn rest
    (name :: names, faces t ++ inside)
end

/-- Whether these groups of alike choices can be used. A group has at least two choices of the plan, and no choice
is in two groups. Alike choices have the same day and the same options, in the same order. They have the same pick,
or none of them has one. No way through the plan meets two of them. -/
def alikeFit (p : Plan) (picks : List (Nat × Nat)) (groups : List (List Nat)) : Bool :=
  let seen := faces p.tree
  groups.all (fun group => decide (2 ≤ group.length) && group.all fun a =>
    (seen.lookup a).isSome && group.all fun b =>
      seen.lookup a == seen.lookup b && picks.lookup a == picks.lookup b) &&
    decide groups.flatten.Nodup && decide (p.tree.NeverTwice (looksOf groups))

/-- Says what is wrong with groups that `alikeFit` refuses. -/
private def explainAlike (p : Plan) (picks : List (Nat × Nat)) (groups : List (List Nat)) (place : String) :
    Read α := do
  let seen := faces p.tree
  for (group, i) in groups.zipIdx do
    let place := s!"{place}[{i}]"
    if group.length < 2 then fail "alike-to-none" place
    for (id, n) in group.zipIdx do
      if (seen.lookup id).isNone then fail "unknown-choice" s!"{place}[{n}]" (toString id)
    for a in group do
      for b in group do
        if (seen.lookup a).map (·.1) ≠ (seen.lookup b).map (·.1) then fail "different-days" place
        if (seen.lookup a).map (·.2) ≠ (seen.lookup b).map (·.2) then fail "different-options" place
        if picks.lookup a ≠ picks.lookup b then fail "different-picks" place
  if !(decide groups.flatten.Nodup) then fail "repeated-alike" place
  for (group, i) in groups.zipIdx do
    if !(decide (p.tree.NeverTwice (looksOf [group]))) then fail "alike-in-a-row" s!"{place}[{i}]"
  fail "does-not-fit" place

/-- Reads the groups of choices that look alike. -/
def alike (p : Plan) (picks : List (Nat × Nat)) : Reader (List (List Nat)) := fun j place => do
  let groups ← list (list nat) j place
  if alikeFit p picks groups then pure groups else explainAlike p picks groups place

/-! ## Ranges -/

mutual
/-- Every item in a tree. -/
def allItems : Tree → List Item
  | .stop => []
  | .step items next => items ++ allItems next
  | .choice _ _ options => allItemsIn options
  | .event _ _ outcomes => allItemsIn outcomes
def allItemsIn : Forest → List Item
  | .nil => []
  | .cons _ _ t rest => allItems t ++ allItemsIn rest
end

mutual
/-- The numbers of all the loans in a tree. -/
def loanIds : Tree → List Nat
  | .stop => []
  | .step items next => items.filterMap (fun i => i.loan?.map (·.id)) ++ loanIds next
  | .choice _ _ options => loanIdsIn options
  | .event _ _ outcomes => loanIdsIn outcomes
def loanIdsIn : Forest → List Nat
  | .nil => []
  | .cons _ _ t rest => loanIds t ++ loanIdsIn rest
end

/-- A range is about a rate that the plan has. -/
def Range.known (p : Plan) (r : Range) : Bool :=
  match r.rate with
  | .exchange currency => p.quotes.any (·.currency = currency)
  | .loan id => (loanIds p.tree).contains id

/-- Reads a range. Exchange rates are written as in a quote, and loan rates as a percentage. -/
def range (p : Plan) : Reader Range := fun j place => do
  let r : Range ← match ← field text j place "rate" with
    | "exchange" => do
      only ["rate", "currency", "low", "high"] j place
      let currency ← field text j place "currency"
      let foreign ← decimals currency s!"{place}.currency"
      let home ← decimals p.home place
      let low ← field (parsed "not-a-rate" parseRate?) j place "low"
      let high ← field (parsed "not-a-rate" parseRate?) j place "high"
      pure { rate := .exchange currency, low := inSmallest home foreign low,
             high := inSmallest home foreign high }
    | "loan" => do
      only ["rate", "loan", "low", "high"] j place
      let id ← field nat j place "loan"
      let low ← field percent j place "low"
      let high ← field percent j place "high"
      pure { rate := .loan id, low, high }
    | kind => fail "unknown-kind" s!"{place}.rate" kind
  if !Range.known p r then fail "unknown-rate" place
  else if r.valid then pure r else fail "not-a-range" s!"{place}.high"

def Range.fits (p : Plan) (r : Range) : Bool :=
  Range.known p r && r.valid && match r.rate with
    | .exchange currency =>
      (decimalsOf? p.home).any fun h => (decimalsOf? currency).any fun f =>
        fitsRate (inSmallest f h r.low) && fitsRate (inSmallest f h r.high)
    | .loan _ => fitsRate (r.low * 100) && fitsRate (r.high * 100)

/-! ## A whole file -/

def Saved.fits (s : Saved) : Bool :=
  Plan.fits s.plan && picksFit s.plan s.picks &&
  s.wishes.all (fun w => Rule.fits s.plan.home w.rule &&
    (decimalsOf? s.plan.home).any (fitsAmount · w.worth)) &&
  s.ranges.all (Range.fits s.plan) && decide (s.ranges.map (·.rate)).Nodup &&
  alikeFit s.plan s.picks s.alike

/-- Which version of the format is written. A file of a later version is refused. Version 1 had no
overdraft, no interest and no tax bands, and is read as a plan without them. Before version 3, no
choices looked alike. -/
def version : Nat := 3

/-- Reads a plan with everything that is saved with it. `more` names the other fields that a
request may have. -/
def saved (more : List String) (j : Doc) : Read Saved := do
  only (["rainproof", "name", "plan", "picks", "wishes", "ranges", "alike"] ++ more) j ""
  let written ← fieldOr version nat j "" "rainproof"
  if written = 0 ∨ version < written then fail "other-version" "rainproof" (toString written) else
  let name ← fieldOr "" text j "" "name"
  let p ← field plan j "" "plan"
  let picks ← fieldOr [] (picks p) j "" "picks"
  let wishes ← fieldOr [] (list (wish p)) j "" "wishes"
  let ranges ← fieldOr [] (list (range p)) j "" "ranges"
  let alike ← fieldOr [] (alike p picks) j "" "alike"
  let s : Saved := { name, plan := p, picks, wishes, ranges, alike }
  if !(decide (ranges.map (·.rate)).Nodup) then fail "repeated-range" "ranges"
  else if p.valid && Saved.fits s then pure s else fail "does-not-fit" "plan"

/-- How deeply brackets are nested in some JSON text, at most. Brackets inside strings do not
count. A document that is nested too deeply is refused before it is read. -/
def nesting (text : String) : Nat :=
  let step := fun (depth, most, inText, escaped) (c : Char) =>
    if escaped then (depth, most, inText, false)
    else if inText then (depth, most, c != '"', c == '\\')
    else if c == '"' then (depth, most, true, false)
    else if c == '[' || c == '{' then (depth + 1, max most (depth + 1), false, false)
    else if c == ']' || c == '}' then (depth - 1, most, false, false)
    else (depth, most, false, false)
  (text.foldl step (0, 0, false, false)).2.1

end File

/-- **Opens a file.** -/
def decode (text : String) : Read Saved := do File.saved [] (← Doc.parse text)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/File/Write.lean -/

section

/-!
# Writing a plan

The other half of `Rainproof/File/Read.lean`. A field that is not used is written as `null`.
-/

namespace Rainproof
namespace File

def optionalDoc (write : α → Doc) : Option α → Doc
  | none => .null
  | some x => write x

def natDoc (n : Nat) : Doc := .num n
def dayDoc (d : Day) : Doc := .str (formatDay d)
def percentDoc (q : Rat) : Doc := .str (formatPercent q)

/-- An amount in the main unit of its currency. -/
def amountDoc (currency : String) (n : Nat) : Doc :=
  .str (formatAmount ((decimalsOf? currency).getD 2) n)

/-- `inSmallest` the other way round: a rate as banks and newspapers write it. -/
def unitsDoc (home foreign : String) (units : Rat) : Doc :=
  .str (formatRate
    (inSmallest ((decimalsOf? foreign).getD 2) ((decimalsOf? home).getD 2) units))

def useDoc (u : Use) : Doc :=
  .str (match u with
    | .paidWork => "paid-work"
    | .study => "study"
    | .people => "people"
    | .rest => "rest"
    | .living => "living")

/-- The last day of something that happens every month, unless it happens only once. -/
def untilDoc (first last : Day) : Doc := if last = first then .null else dayDoc last

def quoteFields (home : String) (q : Quote) : List (String × Doc) :=
  [("currency", .str q.currency), ("units", unitsDoc home q.currency q.units),
   ("feePercent", percentDoc q.fee)]

def bankFields (home : String) (k : Bank) : List (String × Doc) :=
  [("overdraft", amountDoc home k.overdraft), ("overdraftPercent", percentDoc k.overdraftYearly),
   ("savingsAbove", amountDoc home k.savingsAbove), ("savingsPercent", percentDoc k.savingsYearly)]

/-- The share that is taken, and whether the bands apply instead. -/
def taxDocs : IncomeTax → Doc × Bool
  | .share part => (percentDoc part, false)
  | .bands => (.null, true)

def factFields (home : String) : Fact → List (String × Doc)
  | .income first last m tax =>
    [("kind", .str "income"), ("day", dayDoc first), ("until", untilDoc first last),
     ("amount", amountDoc m.currency m.amount), ("currency", .str m.currency),
     ("taxPercent", (taxDocs tax).1), ("taxBands", .bool (taxDocs tax).2)]
  | .bill first last m =>
    [("kind", .str "bill"), ("day", dayDoc first), ("until", untilDoc first last),
     ("amount", amountDoc m.currency m.amount), ("currency", .str m.currency)]
  | .help who d m back =>
    [("kind", .str "help"), ("who", .str who), ("day", dayDoc d),
     ("amount", amountDoc m.currency m.amount), ("currency", .str m.currency),
     ("payBack", optionalDoc dayDoc back)]
  | .loan l =>
    [("kind", .str "loan"), ("id", natDoc l.id), ("day", dayDoc l.day), ("currency", .str l.currency),
     ("amount", amountDoc l.currency l.amount), ("setUpFee", amountDoc l.currency l.setUpFee),
     ("yearlyPercent", percentDoc l.yearly), ("payments", natDoc l.payments),
     ("first", dayDoc l.first), ("instalment", optionalDoc (amountDoc l.currency) l.typed),
     ("earlyPercent", percentDoc l.earlyFee), ("lateFee", amountDoc l.currency l.lateFee)]
  | .loanRate id d yearly =>
    [("kind", .str "loan-rate"), ("loan", natDoc id), ("day", dayDoc d),
     ("yearlyPercent", percentDoc yearly)]
  | .repayEarly id d => [("kind", .str "repay-early"), ("loan", natDoc id), ("day", dayDoc d)]
  | .exchange d q => ("kind", .str "exchange") :: ("day", dayDoc d) :: quoteFields home q
  | .bank d k => ("kind", .str "bank") :: ("day", dayDoc d) :: bankFields home k
  | .time u place perWeek first last =>
    [("kind", .str "time"), ("use", useDoc u), ("place", .str place),
     ("perWeek", .str (formatAmount 2 perWeek)), ("day", dayDoc first), ("until", dayDoc last)]

def itemDoc (home : String) (i : Item) : Doc :=
  .obj (("what", .str i.what) :: ("source", .str i.source.text) ::
    ("sourceDay", optionalDoc dayDoc i.source.day) :: factFields home i.fact)

mutual
def treeDoc (home : String) : Tree → Doc
  | .stop => .obj [("kind", .str "stop")]
  | .step items next =>
    .obj [("kind", .str "step"), ("items", .arr (items.map (itemDoc home))),
      ("next", treeDoc home next)]
  | .choice id d options =>
    .obj [("kind", .str "choice"), ("id", natDoc id), ("day", dayDoc d),
      ("options", .arr (optionDocs home options))]
  | .event id d outcomes =>
    .obj [("kind", .str "event"), ("id", natDoc id), ("day", dayDoc d),
      ("outcomes", .arr (outcomeDocs home outcomes))]
def optionDocs (home : String) : Forest → List Doc
  | .nil => []
  | .cons label _ t rest =>
    .obj [("label", .str label), ("tree", treeDoc home t)] :: optionDocs home rest
def outcomeDocs (home : String) : Forest → List Doc
  | .nil => []
  | .cons label w t rest =>
    .obj [("label", .str label), ("weight", natDoc w), ("tree", treeDoc home t)] ::
      outcomeDocs home rest
end

def ruleFields (home : String) (r : Rule) : List (String × Doc) :=
  ("what", .str r.what) :: match r.limit with
  | .weekly u place first last atLeast perWeek =>
    [("kind", .str "weekly"), ("use", useDoc u), ("place", optionalDoc .str place),
     ("day", dayDoc first), ("until", dayDoc last), ("atLeast", .bool atLeast),
     ("perWeek", .str (formatAmount 2 perWeek))]
  | .help who most =>
    [("kind", .str "help"), ("who", optionalDoc .str who), ("most", amountDoc home most)]

/-- Home money that may have parts of a cent, in the main unit. -/
def partDoc (home : String) (q : Rat) : Doc :=
  .str (formatRate (inSmallest ((decimalsOf? home).getD 2) 0 q))

def planBankDoc (p : Plan) : Doc :=
  .obj (bankFields p.home p.bank ++
    [("costBefore", partDoc p.home p.costBefore), ("earnedBefore", partDoc p.home p.earnedBefore)])

def bandDoc (home : String) (b : Band) : Doc :=
  .obj [("above", amountDoc home b.above), ("percent", percentDoc b.share)]

def taxYearDoc (home : String) (t : TaxYear) : Doc :=
  .obj [("month", natDoc t.month), ("day", natDoc t.day), ("before", amountDoc home t.before),
    ("bands", .arr (t.bands.map (bandDoc home)))]

def planDoc (p : Plan) : Doc :=
  .obj [("start", dayDoc p.start), ("stop", dayDoc p.stop), ("home", .str p.home),
    ("opening", .str (formatAmount ((decimalsOf? p.home).getD 2) p.opening)),
    ("floor", amountDoc p.home p.floor.toNat),
    ("bank", planBankDoc p), ("taxYear", taxYearDoc p.home p.taxYear),
    ("accounts", .arr (p.accounts.map fun m =>
      .obj [("amount", amountDoc m.currency m.amount), ("currency", .str m.currency)])),
    ("quotes", .arr (p.quotes.map fun q => .obj (quoteFields p.home q))),
    ("rules", .arr (p.rules.map fun r => .obj (ruleFields p.home r))),
    ("tree", treeDoc p.home p.tree)]

def pickDoc (pick : Nat × Nat) : Doc :=
  .obj [("choice", natDoc pick.1), ("option", natDoc pick.2)]

def wishDoc (home : String) (w : Wish) : Doc :=
  .obj (("worth", amountDoc home w.worth) :: ruleFields home w.rule)

def rangeDoc (home : String) (r : Range) : Doc :=
  match r.rate with
  | .exchange currency =>
    .obj [("rate", .str "exchange"), ("currency", .str currency),
      ("low", unitsDoc home currency r.low), ("high", unitsDoc home currency r.high)]
  | .loan id =>
    .obj [("rate", .str "loan"), ("loan", natDoc id), ("low", percentDoc r.low),
      ("high", percentDoc r.high)]

def savedDoc (s : Saved) : Doc :=
  .obj [("rainproof", natDoc version), ("name", .str s.name), ("plan", planDoc s.plan),
    ("picks", .arr (s.picks.map pickDoc)), ("wishes", .arr (s.wishes.map (wishDoc s.plan.home))),
    ("ranges", .arr (s.ranges.map (rangeDoc s.plan.home))),
    ("alike", .arr (s.alike.map fun group => .arr (group.map natDoc)))]

end File

/-- **Saves a plan** with everything that belongs to it. -/
def encode (s : Saved) : String := (File.savedDoc s).print

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Doc.lean -/

section

/-!
# Documents are read back as they were written
-/

namespace Rainproof.Doc

/-! ## Strings -/

private theorem hexDigit_digitChar : ∀ n < 16, hexDigit? n.digitChar = some n := by decide

theorem readChars_writeChar (c : Char) (rest done : List Char) :
    readChars (writeChar c rest) done = readChars rest (c :: done) := by
  unfold writeChar
  split
  · subst c; simp [readChars]
  split
  · subst c; simp [readChars]
  split
  · rename_i small
    have a := hexDigit_digitChar (c.toNat / 16) (by omega)
    have b := hexDigit_digitChar (c.toNat % 16) (by omega)
    have zero : hexDigit? '0' = some 0 := by decide
    have code : c.toNat / 16 * 16 + c.toNat % 16 = c.toNat := by omega
    simp only [readChars, hex4?, a, b, zero, Option.bind_eq_bind, Option.bind_some, Option.pure_def]
    simp only [Nat.zero_mul, Nat.zero_add, Nat.add_zero, code]
    rw [ite_eq_right (by omega), ite_eq_right (by omega), Char.ofNat_toNat]
  · rename_i a b d
    rw [readChars.eq_def]
    split <;> simp_all
    intro small
    omega

theorem readChars_text (cs rest done : List Char) :
    readChars (cs.foldr writeChar ('"' :: rest)) done =
      .ok (String.ofList (done.reverse ++ cs), rest) := by
  induction cs generalizing done with
  | nil => simp [readChars, pure, Except.pure]
  | cons c cs ih =>
    rw [List.foldr_cons, readChars_writeChar, ih]
    simp

theorem length_writeChar (c : Char) (rest : List Char) :
    rest.length + 1 ≤ (writeChar c rest).length := by
  unfold writeChar
  repeat' split
  all_goals simp only [List.length_cons]; omega

theorem length_writeText (s : String) (rest : List Char) :
    rest.length + 2 ≤ (writeText s rest).length := by
  have key : ∀ cs : List Char, rest.length + 1 ≤ (cs.foldr writeChar ('"' :: rest)).length := by
    intro cs
    induction cs with
    | nil => simp
    | cons c cs ih => have := length_writeChar c (cs.foldr writeChar ('"' :: rest)); simp; omega
  have := key s.toList
  simp only [writeText, List.length_cons]
  omega

/-! ## Numbers -/

/-- What may follow a number. -/
def Ends (rest : List Char) : Prop :=
  ∀ c, rest.head? = some c → c.isDigit = false ∧ c ≠ '.' ∧ c ≠ 'e' ∧ c ≠ 'E'

theorem Ends.nil : Ends [] := by simp [Ends]
theorem Ends.comma (rest : List Char) : Ends (',' :: rest) := by simp [Ends]
theorem Ends.items (rest : List Char) : Ends (']' :: rest) := by simp [Ends]
theorem Ends.fields (rest : List Char) : Ends ('}' :: rest) := by simp [Ends]

theorem digits_isDigit (n : Nat) : ∀ c ∈ Nat.toDigits 10 n, c.isDigit := fun _ hc =>
  Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc

theorem digits_head (n : Nat) (h : (Nat.toDigits 10 n).head? = some '0') :
    Nat.toDigits 10 n = ['0'] := by
  have key : ∀ m, 0 < m → (Nat.toDigits 10 m).head? ≠ some '0' := by
    intro m
    induction m using Nat.strongRecOn with
    | _ m ih =>
      intro pos
      by_cases small : m < 10
      · rw [Nat.toDigits_of_lt_base small]
        simp only [List.head?_cons, ne_eq, Option.some.injEq, Nat.digitChar_eq_zero]
        omega
      · rw [Nat.toDigits_of_base_le (by decide) (by omega)]
        have := ih (m / 10) (by omega) (by omega)
        rw [List.head?_append]
        have some_ := Nat.toDigits_ne_nil (n := m / 10) (b := 10)
        rcases e : (Nat.toDigits 10 (m / 10)) with _ | ⟨c, cs⟩
        · exact absurd e some_
        · simpa [e] using this
  by_cases zero : n = 0
  · subst zero; rfl
  · exact absurd h (key n (by omega))

private theorem takeDigits (n : Nat) (rest : List Char) (h : Ends rest) :
    (Nat.toDigits 10 n ++ rest).takeWhile Char.isDigit = Nat.toDigits 10 n ∧
      (Nat.toDigits 10 n ++ rest).dropWhile Char.isDigit = rest := by
  rw [List.takeWhile_append_of_pos (digits_isDigit n),
    List.dropWhile_append_of_pos (digits_isDigit n)]
  cases rest with
  | nil => simp
  | cons c cs =>
    have := (h c rfl).1
    simp [this]

theorem readNat_digits (n : Nat) (rest : List Char) (h : Ends rest) :
    readNat (Nat.toDigits 10 n ++ rest) = .ok (n, rest) := by
  have ⟨take, drop⟩ := takeDigits n rest h
  unfold readNat
  simp only [take, drop]
  rw [ite_eq_right, ite_eq_right, Nat.ofDigitChars_ten_toDigits]
  · rfl
  · rintro (e | e | e) <;> have := h _ e <;> simp at this
  · rintro (e | ⟨e, ne⟩)
    · simp at e
    · exact ne (digits_head n e)

theorem digits_cons (n : Nat) : ∃ c cs, Nat.toDigits 10 n = c :: cs ∧ c.isDigit := by
  rcases e : Nat.toDigits 10 n with _ | ⟨c, cs⟩
  · exact absurd e Nat.toDigits_ne_nil
  · exact ⟨c, cs, rfl, digits_isDigit n c (by simp [e])⟩

theorem readInt_write (n : Int) (rest : List Char) (h : Ends rest) :
    readInt (writeInt n rest) = .ok (n, rest) := by
  unfold writeInt
  split
  · simp only [readInt, readNat_digits _ _ h, bind, Except.bind, pure, Except.pure]
    congr 2; omega
  · obtain ⟨c, cs, e, digit⟩ := digits_cons n.natAbs
    have minus : c ≠ '-' := by rintro rfl; simp at digit
    have := readNat_digits n.natAbs rest h
    rw [e, List.cons_append] at this ⊢
    unfold readInt
    split
    · simp_all
    · simp only [this, bind, Except.bind, pure, Except.pure]
      congr 2; omega

/-! ## Documents -/

mutual
theorem length_write : (d : Doc) → (rest : List Char) → rest.length + 1 ≤ (d.write rest).length
  | .null, _ => by simp [write]
  | .bool true, _ => by simp [write]
  | .bool false, _ => by simp [write]
  | .num n, rest => by
    obtain ⟨c, cs, e, _⟩ := digits_cons n.natAbs
    simp only [write, writeInt]
    split <;> simp [e] <;> omega
  | .str s, rest => by have := length_writeText s rest; simp only [write]; omega
  | .arr [], _ => by simp [write]
  | .arr (x :: xs), rest => by
    have := length_write x (writeItems xs rest)
    have := length_writeItems xs rest
    simp only [write, List.length_cons]; omega
  | .obj [], _ => by simp [write]
  | .obj (x :: xs), rest => by
    have := length_writeField x (writeFields xs rest)
    have := length_writeFields xs rest
    simp only [write, List.length_cons]; omega
theorem length_writeItems : (xs : List Doc) → (rest : List Char) →
    rest.length + 1 ≤ (writeItems xs rest).length
  | [], _ => by simp [writeItems]
  | x :: xs, rest => by
    have := length_write x (writeItems xs rest)
    have := length_writeItems xs rest
    simp only [writeItems, List.length_cons]; omega
theorem length_writeField : (x : String × Doc) → (rest : List Char) →
    rest.length + 4 ≤ (writeField x rest).length
  | (name, x), rest => by
    have := length_writeText name (':' :: x.write rest)
    have := length_write x rest
    simp only [writeField, List.length_cons] at *; omega
theorem length_writeFields : (xs : List (String × Doc)) → (rest : List Char) →
    rest.length + 1 ≤ (writeFields xs rest).length
  | [], _ => by simp [writeFields]
  | x :: xs, rest => by
    have := length_writeField x (writeFields xs rest)
    have := length_writeFields xs rest
    simp only [writeFields, List.length_cons]; omega
end

theorem Ends.writeItems : (xs : List Doc) → (rest : List Char) → Ends (writeItems xs rest)
  | [], rest => by simpa [Doc.writeItems] using Ends.items rest
  | _ :: _, _ => by simpa [Doc.writeItems] using Ends.comma _
theorem Ends.writeFields : (xs : List (String × Doc)) → (rest : List Char) →
    Ends (writeFields xs rest)
  | [], rest => by simpa [Doc.writeFields] using Ends.fields rest
  | _ :: _, _ => by simpa [Doc.writeFields] using Ends.comma _

theorem skip_cons {c : Char} (h : ¬ (c = ' ' ∨ c = '\n' ∨ c = '\r' ∨ c = '\t')) (cs : List Char) :
    skip (c :: cs) = c :: cs := by
  simp only [skip]; rw [ite_eq_right h]

/-- A document starts with a character that is not a space, and that does not end a list. -/
theorem skip_write : (d : Doc) → (rest : List Char) →
    ∃ c cs, d.write rest = c :: cs ∧ skip (d.write rest) = c :: cs ∧ c ≠ ']'
  | .null, _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .bool true, _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .bool false, _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .str _, _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .arr [], _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .arr (_ :: _), _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .obj [], _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .obj (_ :: _), _ => ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
  | .num n, rest => by
    obtain ⟨c, cs, e, digit⟩ := digits_cons n.natAbs
    simp only [write, writeInt]
    split
    · exact ⟨_, _, rfl, skip_cons (by decide) _, by decide⟩
    · rw [e]
      refine ⟨c, cs ++ rest, rfl, skip_cons ?_ _, ?_⟩
      · rintro (rfl | rfl | rfl | rfl) <;> simp at digit
      · rintro rfl; simp at digit

mutual
theorem read_write : (d : Doc) → (rest : List Char) → Ends rest → (fuel : Nat) →
    (d.write rest).length ≤ fuel + rest.length → read fuel (d.write rest) = .ok (d, rest)
  | d, rest, _, 0, h => by have := length_write d rest; omega
  | .null, _, _, _ + 1, _ => by simp [write, read, skip_cons, pure, Except.pure]
  | .bool true, _, _, _ + 1, _ => by simp [write, read, skip_cons, pure, Except.pure]
  | .bool false, _, _, _ + 1, _ => by simp [write, read, skip_cons, pure, Except.pure]
  | .str s, rest, _, _ + 1, _ => by
    simp [write, writeText, read, skip_cons, readChars_text, bind, Except.bind, pure, Except.pure]
  | .num n, rest, ends, _ + 1, _ => by
    have number := readInt_write n rest ends
    obtain ⟨c, cs, e, digit⟩ := digits_cons n.natAbs
    have head : ∃ c cs, writeInt n rest = c :: cs ∧ (c = '-' ∨ c.isDigit) := by
      unfold writeInt; split
      · exact ⟨_, _, rfl, .inl rfl⟩
      · exact ⟨c, cs ++ rest, by rw [e]; rfl, .inr digit⟩
    obtain ⟨d, ds, e, kind⟩ := head
    simp only [write, read]
    rw [e] at number ⊢
    rw [skip_cons (by rintro (rfl | rfl | rfl | rfl) <;> simp at kind)]
    split
    all_goals first
      | (rename_i eq; injection eq with eq _; subst eq; simp at kind; done)
      | simp only [number, bind, Except.bind, pure, Except.pure]
  | .arr [], _, _, _ + 1, _ => by simp [write, read, skip_cons, pure, Except.pure]
  | .arr (x :: xs), rest, _, fuel + 1, h => by
    have := length_write x (writeItems xs rest)
    have := length_writeItems xs rest
    simp only [write, List.length_cons] at h
    have first := read_write x (writeItems xs rest) (.writeItems xs rest) fuel (by omega)
    have others := readItems_write xs rest fuel [x] (by omega)
    obtain ⟨c, cs, e, skipped, other⟩ := skip_write x (writeItems xs rest)
    simp only [write, read, skip_cons (c := '[') (by decide)]
    rw [skipped]
    split
    · rename_i eq; injection eq with eq _; exact absurd eq other
    · rw [← e, first]
      simp only [bind, Except.bind, others, pure, Except.pure, List.reverse_singleton,
        List.singleton_append]
  | .obj [], _, _, _ + 1, _ => by simp [write, read, skip_cons, pure, Except.pure]
  | .obj (x :: xs), rest, _, fuel + 1, h => by
    have := length_writeField x (writeFields xs rest)
    have := length_writeFields xs rest
    simp only [write, List.length_cons] at h
    have first := readField_write x (writeFields xs rest) (.writeFields xs rest) fuel (by omega)
    have others := readFields_write xs rest fuel [x] (by omega)
    obtain ⟨name, d⟩ := x
    have e : writeField (name, d) (writeFields xs rest) =
        '"' :: (name.toList.foldr writeChar ('"' :: ':' :: d.write (writeFields xs rest))) := rfl
    simp only [write, read, skip_cons (c := '{') (by decide)]
    rw [e] at first ⊢
    rw [skip_cons (by decide)]
    split
    · rename_i eq; injection eq with eq _; exact absurd eq (by decide)
    · simp only [first, bind, Except.bind, others, pure, Except.pure, List.reverse_singleton,
        List.singleton_append]
theorem readItems_write : (xs : List Doc) → (rest : List Char) → (fuel : Nat) →
    (done : List Doc) → (writeItems xs rest).length ≤ fuel + rest.length →
    readItems fuel (writeItems xs rest) done = .ok (done.reverse ++ xs, rest)
  | xs, rest, 0, _, h => by have := length_writeItems xs rest; omega
  | [], _, _ + 1, _, _ => by simp [writeItems, readItems, skip_cons, pure, Except.pure]
  | x :: xs, rest, fuel + 1, done, h => by
    have := length_write x (writeItems xs rest)
    have := length_writeItems xs rest
    simp only [writeItems, List.length_cons] at h
    have first := read_write x (writeItems xs rest) (.writeItems xs rest) fuel (by omega)
    have others := readItems_write xs rest fuel (x :: done) (by omega)
    simp only [writeItems, readItems, skip_cons (c := ',') (by decide), first, bind, Except.bind,
      others]
    simp
theorem readField_write : (x : String × Doc) → (rest : List Char) → Ends rest → (fuel : Nat) →
    (writeField x rest).length ≤ fuel + rest.length →
    readField fuel (writeField x rest) = .ok (x, rest)
  | x, rest, _, 0, h => by have := length_writeField x rest; omega
  | (name, d), rest, ends, fuel + 1, h => by
    have := length_writeText name (':' :: d.write rest)
    simp only [writeField, List.length_cons] at h this
    have value := read_write d rest ends fuel (by omega)
    simp only [writeField, writeText, readField, skip_cons (c := '"') (by decide), readChars_text,
      bind, Except.bind, skip_cons (c := ':') (by decide), value, pure, Except.pure]
    simp
theorem readFields_write : (xs : List (String × Doc)) → (rest : List Char) → (fuel : Nat) →
    (done : List (String × Doc)) → (writeFields xs rest).length ≤ fuel + rest.length →
    readFields fuel (writeFields xs rest) done = .ok (done.reverse ++ xs, rest)
  | xs, rest, 0, _, h => by have := length_writeFields xs rest; omega
  | [], _, _ + 1, _, _ => by simp [writeFields, readFields, skip_cons, pure, Except.pure]
  | x :: xs, rest, fuel + 1, done, h => by
    have := length_writeField x (writeFields xs rest)
    have := length_writeFields xs rest
    simp only [writeFields, List.length_cons] at h
    have first := readField_write x (writeFields xs rest) (.writeFields xs rest) fuel (by omega)
    have others := readFields_write xs rest fuel (x :: done) (by omega)
    simp only [writeFields, readFields, skip_cons (c := ',') (by decide), first, bind, Except.bind,
      others]
    simp
end

/-- **A document is read back exactly as it was written,** whatever its texts contain. -/
theorem parse_print (d : Doc) : parse d.print = .ok d := by
  have := read_write d [] .nil ((d.write []).length + 1) (by simp)
  simp only [parse, print, String.toList_ofList, this, bind, Except.bind, skip, pure, Except.pure]

end Rainproof.Doc

namespace Rainproof

/-- **Any document comes back the same.** -/
theorem parse_print (d : Doc) : Doc.parse d.print = .ok d := Doc.parse_print d

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Arith.lean -/

section

/-!
# Arithmetic on days and cents

`Day` and `Cents` are other names for `Int`, but `omega` does not look through the names.
-/

namespace Rainproof

/-- `omega`, after replacing `Day` and `Cents` by `Int`. -/
macro "arith" : tactic =>
  `(tactic| ((try unfold Day at *); (try unfold Cents at *); omega))

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Calendar.lean -/

section

/-!
# Dates survive the trip to a day number and back
-/

namespace Rainproof
/-- The day of the year that `Date.ofDay` finds, counted from March, is between 0 and 365. -/
theorem dayOfYear_bound (doe : Int) (h : 0 ≤ doe ∧ doe ≤ 146096) :
    let yoe := (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    0 ≤ doe - (365 * yoe + yoe / 4 - yoe / 100) ∧ doe - (365 * yoe + yoe / 4 - yoe / 100) ≤ 365 := by
  dsimp only
  have last : doe / 146096 = 0 ∨ doe = 146096 := by omega
  rcases last with last | rfl
  · have century : doe / 36524 = 0 ∨ doe / 36524 = 1 ∨ doe / 36524 = 2 ∨ doe / 36524 = 3 := by omega
    rw [last]
    generalize e : doe / 1460 = cycle
    generalize c : doe / 36524 = k at *
    generalize y : (doe - cycle + k - 0) / 365 = yoe
    have year : yoe = 4 * cycle - 1 ∨ yoe = 4 * cycle ∨ yoe = 4 * cycle + 1 ∨ yoe = 4 * cycle + 2 ∨
        yoe = 4 * cycle + 3 := by omega
    have hundred : yoe / 100 = k := by omega
    rw [hundred]
    rcases century with rfl | rfl | rfl | rfl <;> rcases year with h | h | h | h | h <;> omega
  · decide

/-- `Date.toDay` on what `Date.ofDay` builds. `march` counts months from March. -/
theorem toDay_parts (yoe era march day : Int) (hy : 0 ≤ yoe ∧ yoe ≤ 399)
    (hm : 0 ≤ march ∧ march ≤ 11) :
    let month := if march < 10 then march + 3 else march - 9
    let year := yoe + era * 400
    (Date.mk (if month ≤ 2 then year + 1 else year) month day).toDay =
      era * 146097 + (yoe * 365 + yoe / 4 - yoe / 100 + ((153 * march + 2) / 5 + day - 1)) - 719468 := by
  simp only [Date.toDay]
  by_cases h : march < 10
  · have a : ¬ march + 3 ≤ 2 := by omega
    simp only [h, a, ite_true, ite_false]
    arith
  · have a : march - 9 ≤ 2 := by omega
    simp only [h, a, ite_true, ite_false]
    arith

/-- Every day number is the day number of its own date. -/
theorem toDay_ofDay (n : Day) : (Date.ofDay n).toDay = n := by
  unfold Day at n
  have b1 : 0 ≤ n + 719468 - (n + 719468) / 146097 * 146097 ∧
      n + 719468 - (n + 719468) / 146097 * 146097 ≤ 146096 := by omega
  have b3 := dayOfYear_bound _ b1
  dsimp only at b3
  refine (toDay_parts _ _ _ _ (by omega) (by omega)).trans ?_
  arith

theorem ofDay_bounds (n : Day) : 1 ≤ (Date.ofDay n).month ∧ (Date.ofDay n).month ≤ 12 ∧
    1 ≤ (Date.ofDay n).day ∧ (Date.ofDay n).day ≤ 31 := by
  unfold Day at n
  have b1 : 0 ≤ n + 719468 - (n + 719468) / 146097 * 146097 ∧
      n + 719468 - (n + 719468) / 146097 * 146097 ≤ 146096 := by omega
  have b3 := dayOfYear_bound _ b1
  dsimp only [Date.ofDay] at b3 ⊢
  generalize n + 719468 - (n + 719468) / 146097 * 146097 = doe at *
  generalize (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365 = yoe at *
  generalize doe - (365 * yoe + yoe / 4 - yoe / 100) = doy at *
  by_cases h : (5 * doy + 2) / 153 < 10
  · rw [ite_eq_left h]
    refine ⟨?_, ?_, ?_, ?_⟩ <;> omega
  · rw [ite_eq_right h]
    refine ⟨?_, ?_, ?_, ?_⟩ <;> omega

/-! ## The first of each month -/

/-- The number of a day's month, as `monthStart` counts them. -/
def monthOf (d : Day) : Int := (Date.ofDay d).year * 12 + ((Date.ofDay d).month - 1)

theorem toDay_first (y m d : Int) : (Date.mk y m d).toDay = (Date.mk y m 1).toDay + d - 1 := by
  simp only [Date.toDay]; arith

theorem day_eq (d : Day) : d = monthStart (monthOf d) + (Date.ofDay d).day - 1 := by
  have b := ofDay_bounds d
  have e := toDay_ofDay d
  rw [toDay_first] at e
  have y : monthOf d / 12 = (Date.ofDay d).year := by unfold monthOf; omega
  have m : monthOf d % 12 + 1 = (Date.ofDay d).month := by unfold monthOf; omega
  rw [monthStart, y, m]
  exact e.symm

/-- Days from 1 March of the year 0 to 1 March of a year. -/
def yearDays (y : Int) : Int := 365 * y + y / 4 - y / 100 + y / 400

theorem toDay_eq (d : Date) : d.toDay = yearDays (if d.month ≤ 2 then d.year - 1 else d.year) +
    ((153 * ((d.month + 9) % 12) + 2) / 5 + d.day - 1) - 719468 := by
  simp only [Date.toDay, yearDays]
  generalize (if d.month ≤ 2 then d.year - 1 else d.year) = y
  arith

theorem yearDays_step (y : Int) : yearDays (y - 1) + 365 ≤ yearDays y ∧
    yearDays y ≤ yearDays (y - 1) + 366 := by
  unfold yearDays; omega

theorem monthStart_step (i : Int) : monthStart i + 28 ≤ monthStart (i + 1) := by
  have step := yearDays_step (i / 12)
  have cases : i % 12 = 0 ∨ i % 12 = 1 ∨ i % 12 = 2 ∨ i % 12 = 3 ∨ i % 12 = 4 ∨ i % 12 = 5 ∨
      i % 12 = 6 ∨ i % 12 = 7 ∨ i % 12 = 8 ∨ i % 12 = 9 ∨ i % 12 = 10 ∨ i % 12 = 11 := by omega
  simp only [monthStart, toDay_eq]
  rcases cases with h | h | h | h | h | h | h | h | h | h | h | h
  case inr.inr.inr.inr.inr.inr.inr.inr.inr.inr.inr =>
    have a : (i + 1) / 12 = i / 12 + 1 := by omega
    have b : (i + 1) % 12 = 0 := by omega
    simp only [h, a, b]
    simp only [show ((11 : Int) + 1 ≤ 2) = False by simp, show ((0 : Int) + 1 ≤ 2) = True by simp,
      ite_true, ite_false, Int.add_sub_cancel]
    arith
  all_goals
    have a : (i + 1) / 12 = i / 12 := by omega
    have b := show (i + 1) % 12 = i % 12 + 1 by omega
    rw [h] at b
    simp only [h, a, b]
    simp
    arith

theorem monthStart_later (i : Int) : (k : Nat) → monthStart i + 28 * k ≤ monthStart (i + k)
  | 0 => by simp
  | k + 1 => by
    have := monthStart_later i k
    have step := monthStart_step (i + k)
    rw [show i + ((k + 1 : Nat) : Int) = i + k + 1 by omega]
    arith

/-- No first of a month is left out. -/
theorem mem_postings {start stop d : Day} (h₁ : start ≤ d) (h₂ : d ≤ stop) (h : isPosting d) :
    d ∈ postings start stop := by
  have first : (Date.ofDay d).day = 1 := by simpa [isPosting] using h
  have day := day_eq d
  rw [first] at day
  have from_ := day_eq start
  have b := ofDay_bounds start
  have order : monthOf start ≤ monthOf d := by
    apply Classical.byContradiction
    intro no
    have later := monthStart_later (monthOf d) (monthOf start - monthOf d).toNat
    rw [show monthOf d + ((monthOf start - monthOf d).toNat : Int) = monthOf start by omega] at later
    arith
  have later := monthStart_later (monthOf start) (monthOf d - monthOf start).toNat
  rw [show monthOf start + ((monthOf d - monthOf start).toNat : Int) = monthOf d by omega] at later
  refine List.mem_map.mpr ⟨(monthOf d - monthOf start).toNat, List.mem_range.mpr ?_, ?_⟩
  · arith
  · show monthStart (monthOf start + _) = d
    rw [show monthOf start + ((monthOf d - monthOf start).toNat : Int) = monthOf d by omega]
    arith

/-- The next year starts later than the day. -/
theorem before_next_year (doe : Int) (h : 0 ≤ doe ∧ doe ≤ 146096) :
    let yoe := (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    doe < 365 * (yoe + 1) + (yoe + 1) / 4 - (yoe + 1) / 100 + (yoe + 1) / 400 := by
  dsimp only
  have last : doe / 146096 = 0 ∨ doe = 146096 := by omega
  rcases last with last | rfl
  · have century : doe / 36524 = 0 ∨ doe / 36524 = 1 ∨ doe / 36524 = 2 ∨ doe / 36524 = 3 := by omega
    rw [last]
    generalize e : doe / 1460 = cycle
    generalize c : doe / 36524 = k at *
    generalize y : (doe - cycle + k - 0) / 365 = yoe
    have year : yoe = 4 * cycle - 1 ∨ yoe = 4 * cycle ∨ yoe = 4 * cycle + 1 ∨ yoe = 4 * cycle + 2 ∨
        yoe = 4 * cycle + 3 := by omega
    rcases century with rfl | rfl | rfl | rfl <;> rcases year with h | h | h | h | h <;> omega
  · decide

theorem yearDays_era (y era : Int) : yearDays (y + era * 400) = yearDays y + era * 146097 := by
  unfold yearDays; omega

/-- A day is in its month. -/
theorem day_in_month (n : Day) : n < monthStart (monthOf n + 1) := by
  unfold Day at n
  have b1 : 0 ≤ n + 719468 - (n + 719468) / 146097 * 146097 ∧
      n + 719468 - (n + 719468) / 146097 * 146097 ≤ 146096 := by omega
  have b3 := dayOfYear_bound _ b1
  have b4 := before_next_year _ b1
  have b5 : 0 ≤ (n + 719468 - (n + 719468) / 146097 * 146097 -
      (n + 719468 - (n + 719468) / 146097 * 146097) / 1460 +
      (n + 719468 - (n + 719468) / 146097 * 146097) / 36524 -
      (n + 719468 - (n + 719468) / 146097 * 146097) / 146096) / 365 ∧
    (n + 719468 - (n + 719468) / 146097 * 146097 -
      (n + 719468 - (n + 719468) / 146097 * 146097) / 1460 +
      (n + 719468 - (n + 719468) / 146097 * 146097) / 36524 -
      (n + 719468 - (n + 719468) / 146097 * 146097) / 146096) / 365 ≤ 399 := by omega
  unfold monthOf
  dsimp only [Date.ofDay] at b3 b4 ⊢
  generalize he : (n + 719468) / 146097 = era at *
  generalize hd : n + 719468 - era * 146097 = doe at *
  generalize (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365 = yoe at *
  generalize hy : doe - (365 * yoe + yoe / 4 - yoe / 100) = doy at *
  have m : (5 * doy + 2) / 153 = 0 ∨ (5 * doy + 2) / 153 = 1 ∨ (5 * doy + 2) / 153 = 2 ∨
    (5 * doy + 2) / 153 = 3 ∨ (5 * doy + 2) / 153 = 4 ∨ (5 * doy + 2) / 153 = 5 ∨
    (5 * doy + 2) / 153 = 6 ∨ (5 * doy + 2) / 153 = 7 ∨ (5 * doy + 2) / 153 = 8 ∨
    (5 * doy + 2) / 153 = 9 ∨ (5 * doy + 2) / 153 = 10 ∨ (5 * doy + 2) / 153 = 11 := by omega
  -- The month after, as a year and a month, for each of the twelve.
  have at_ : ∀ (i year month : Int), i = year * 12 + month → 0 ≤ month → month ≤ 11 →
      monthStart i = yearDays (if month + 1 ≤ 2 then year - 1 else year) +
        ((153 * ((month + 10) % 12) + 2) / 5) - 719468 := by
    intro i year month e h₁ h₂
    have q : i / 12 = year := by omega
    have r : i % 12 = month := by omega
    simp only [monthStart, toDay_eq, q, r]
    rw [show month + 1 + 9 = month + 10 by omega]
    arith
  have small : (5 * doy + 2) / 153 ≤ 8 ∨ 9 ≤ (5 * doy + 2) / 153 := by omega
  generalize hm : (5 * doy + 2) / 153 = march at *
  rcases small with le | ge
  · rw [ite_eq_left (by omega : march < 10), ite_eq_right (by omega : ¬ march + 3 ≤ 2),
      at_ _ (yoe + era * 400) (march + 3) (by omega) (by omega) (by omega),
      ite_eq_right (by omega : ¬ march + 3 + 1 ≤ 2),
      show (march + 3 + 10) % 12 = march + 1 by omega]
    rw [yearDays_era]
    simp only [yearDays]
    arith
  · have last : march = 9 ∨ march = 10 ∨ march = 11 := by omega
    rcases last with rfl | rfl | rfl
    · rw [ite_eq_left (by decide : (9 : Int) < 10), ite_eq_right (by decide : ¬ (9 : Int) + 3 ≤ 2),
        at_ _ (yoe + era * 400 + 1) 0 (by omega) (by omega) (by omega)]
      simp (config := { decide := true }) only [ite_true, Int.add_sub_cancel]
      rw [yearDays_era]
      simp only [yearDays]
      arith
    · rw [ite_eq_right (by decide : ¬ (10 : Int) < 10), ite_eq_left (by decide : (10 : Int) - 9 ≤ 2),
        at_ _ (yoe + era * 400 + 1) 1 (by omega) (by omega) (by omega)]
      simp (config := { decide := true }) only [ite_true, Int.add_sub_cancel]
      rw [yearDays_era]
      simp only [yearDays]
      arith
    · rw [ite_eq_right (by decide : ¬ (11 : Int) < 10), ite_eq_left (by decide : (11 : Int) - 9 ≤ 2),
        at_ _ (yoe + era * 400 + 1) 2 (by omega) (by omega) (by omega)]
      simp (config := { decide := true }) only [ite_false]
      rw [show yoe + era * 400 + 1 = yoe + 1 + era * 400 by omega, yearDays_era]
      simp only [yearDays]
      arith

theorem monthLater_eq (d : Day) (k : Int) : monthLater d k =
    min (monthStart (monthOf d + k) + (Date.ofDay d).day - 1) (monthStart (monthOf d + k + 1) - 1) := by
  have next : (if (monthOf d + k) % 12 + 1 = 12 then Date.mk ((monthOf d + k) / 12 + 1) 1 1
      else Date.mk ((monthOf d + k) / 12) ((monthOf d + k) % 12 + 1 + 1) 1).toDay =
      monthStart (monthOf d + k + 1) := by
    simp only [monthStart]
    split
    · rw [show (monthOf d + k + 1) / 12 = (monthOf d + k) / 12 + 1 by omega,
        show (monthOf d + k + 1) % 12 + 1 = 1 by omega]
    · rw [show (monthOf d + k + 1) / 12 = (monthOf d + k) / 12 by omega,
        show (monthOf d + k + 1) % 12 = (monthOf d + k) % 12 + 1 by omega]
  rw [← next]
  rfl

/-- What happens every month never happens before its first day. -/
theorem le_monthly {first last d : Day} (h : d ∈ monthly first last) : first ≤ d := by
  simp only [monthly, List.mem_filter, List.mem_map] at h
  obtain ⟨⟨k, _, rfl⟩, _⟩ := h
  rw [monthLater_eq]
  have b := ofDay_bounds first
  have day := day_eq first
  cases k with
  | zero =>
    have := day_in_month first
    rw [Int.natCast_zero, Int.add_zero]
    arith
  | succ k =>
    have a := monthStart_later (monthOf first) (k + 1)
    have b := monthStart_later (monthOf first) (k + 1 + 1)
    rw [show monthOf first + ((k + 1 + 1 : Nat) : Int) = monthOf first + ((k + 1 : Nat) : Int) + 1 by
      omega] at b
    arith

/-! ## The first day of the tax year -/

theorem in_year (d : Day) : (Date.mk (Date.ofDay d).year 1 1).toDay ≤ d ∧
    d < (Date.mk ((Date.ofDay d).year + 1) 1 1).toDay := by
  have b := ofDay_bounds d
  have e := toDay_ofDay d
  rw [toDay_eq] at e
  simp only [toDay_eq]
  generalize (Date.ofDay d).year = y at *
  generalize (Date.ofDay d).month = m at *
  generalize (Date.ofDay d).day = n at *
  have step := yearDays_step y
  simp only [show ((1 : Int) ≤ 2) = True by simp, ite_true, Int.add_sub_cancel]
  by_cases h : m ≤ 2
  · simp only [h, ite_true] at e; arith
  · simp only [h, ite_false] at e; arith

theorem TaxYear.start_step (month day : Nat) (y : Int) :
    (Date.mk y month day).toDay < (Date.mk (y + 1) month day).toDay := by
  have a := yearDays_step y
  have b := yearDays_step (y + 1)
  simp only [toDay_eq]
  rw [Int.add_sub_cancel] at *
  split <;> arith

theorem TaxYear.start_mono (month day : Nat) (y : Int) : (k : Nat) →
    (Date.mk y month day).toDay ≤ (Date.mk (y + k) month day).toDay
  | 0 => by simp
  | k + 1 => by
    have := TaxYear.start_mono month day y k
    have step := TaxYear.start_step month day (y + k)
    rw [show y + ((k + 1 : Nat) : Int) = y + k + 1 by omega]
    arith

theorem in_year_start {month day : Nat} (hm : 1 ≤ month ∧ month ≤ 12) (hd : 1 ≤ day ∧ day ≤ 28)
    (y : Int) : (Date.mk y 1 1).toDay ≤ (Date.mk y month day).toDay ∧
      (Date.mk y month day).toDay < (Date.mk (y + 1) 1 1).toDay := by
  have step := yearDays_step y
  simp only [toDay_eq]
  simp only [show ((1 : Int) ≤ 2) = True by simp, ite_true, Int.add_sub_cancel]
  by_cases h : (month : Int) ≤ 2
  · simp only [h, ite_true]; arith
  · simp only [h, ite_false]; arith

/-- The tax year of a day starts on its first day, and the next one starts later than the day. -/
theorem TaxYear.firstDay_spec (t : TaxYear) (h : t.valid) (d : Day) :
    ∃ y : Int, t.firstDay d = (Date.mk y t.month t.day).toDay ∧
      (Date.mk y t.month t.day).toDay ≤ d ∧ d < (Date.mk (y + 1) t.month t.day).toDay := by
  simp only [TaxYear.valid, Bool.and_eq_true, decide_eq_true_eq] at h
  have hm : 1 ≤ t.month ∧ t.month ≤ 12 := ⟨h.1.1, h.1.2.1⟩
  have hd : 1 ≤ t.day ∧ t.day ≤ 28 := h.1.2.2
  have now := in_year d
  simp only [TaxYear.firstDay]
  split
  · rename_i le
    have := (in_year_start hm hd ((Date.ofDay d).year + 1)).1
    exact ⟨_, rfl, le, by arith⟩
  · rename_i no
    have := (in_year_start hm hd ((Date.ofDay d).year - 1)).2
    rw [Int.sub_add_cancel] at this
    exact ⟨_, rfl, by arith, by rw [Int.sub_add_cancel]; arith⟩

theorem TaxYear.firstDay_le (t : TaxYear) (h : t.valid) (d : Day) : t.firstDay d ≤ d := by
  obtain ⟨y, e, le, _⟩ := t.firstDay_spec h d
  rw [e]; exact le

/-- Two days with no start of a tax year between them are in the same one. -/
theorem TaxYear.firstDay_same (t : TaxYear) (h : t.valid) {d e : Day} (h₁ : t.firstDay d ≤ e)
    (h₂ : e ≤ d) : t.firstDay e = t.firstDay d := by
  obtain ⟨y, hy, le, lt⟩ := t.firstDay_spec h d
  obtain ⟨z, hz, le', lt'⟩ := t.firstDay_spec h e
  rw [hy] at h₁
  have : y = z := by
    apply Classical.byContradiction
    intro ne
    rcases Int.lt_or_gt_of_ne ne with less | more
    · have := TaxYear.start_mono t.month t.day (y + 1) (z - (y + 1)).toNat
      rw [show y + 1 + ((z - (y + 1)).toNat : Int) = z by omega] at this
      arith
    · have := TaxYear.start_mono t.month t.day (z + 1) (y - (z + 1)).toNat
      rw [show z + 1 + ((y - (z + 1)).toNat : Int) = y by omega] at this
      arith
  rw [hy, hz, this]

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Text.lean -/

section

/-!
# Amounts, rates and dates are read back as they were written
-/

namespace Rainproof

/-! ## Digits -/

theorem all_toDigits (n : Nat) : (Nat.toDigits 10 n).all Char.isDigit := by
  rw [List.all_eq_true]
  exact fun _ hc => Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc

theorem all_pad (width n : Nat) : (pad width n).all Char.isDigit := by
  simp only [pad, List.all_append, all_toDigits, Bool.and_true]
  rw [List.all_eq_true]
  intro c hc
  rw [List.eq_of_mem_replicate hc]; decide

theorem ofDigits_pad (width n : Nat) : Nat.ofDigitChars 10 (pad width n) 0 = n := by
  simp [pad, Nat.ofDigitChars_append]

theorem length_pad (width n : Nat) (pos : 0 < width) (h : n < 10 ^ width) :
    (pad width n).length = width := by
  have := (Nat.length_toDigits_le_iff (n := n) (b := 10) (by decide) pos).mpr h
  simp only [pad, List.length_append, List.length_replicate]
  omega

theorem digit_not_space {c : Char} (h : c.isDigit) : c.isWhitespace = false := by
  simp only [Char.isDigit, Char.isWhitespace, Bool.and_eq_true, decide_eq_true_eq] at *
  have low : 48 ≤ c.val.toNat := h.1
  simp only [Bool.or_eq_false_iff, decide_eq_false_iff_not]
  refine ⟨⟨⟨?_, ?_⟩, ?_⟩, ?_⟩ <;> (rintro rfl; simp at low)

/-! ## Spaces -/

theorem trimmed_ofList (cs : List Char) (h : ∀ c ∈ cs, c.isWhitespace = false) :
    trimmed (String.ofList cs) = cs := by
  have keep : ∀ l : List Char, (∀ c ∈ l, c.isWhitespace = false) →
      l.dropWhile Char.isWhitespace = l := by
    intro l hl
    cases l with
    | nil => rfl
    | cons c l => simp [hl c (by simp)]
  simp only [trimmed, String.toList_ofList]
  rw [keep cs h, keep cs.reverse (fun c hc => h c (by simpa using hc)), List.reverse_reverse]

/-! ## Amounts -/

theorem readAmount_write (decimals n : Nat) (h : fitsAmount decimals n) :
    readAmount decimals (writeAmount decimals n) = some n := by
  simp only [fitsAmount, decide_eq_true_eq] at h
  have pos : 0 < 10 ^ decimals := Nat.pow_pos (by decide)
  have whole : n / 10 ^ decimals < 10 ^ 13 := (Nat.div_lt_iff_lt_mul pos).mpr h
  have short := (Nat.length_toDigits_le_iff (b := 10) (by decide) (by decide : 0 < 13)).mpr whole
  have digits : ∀ c ∈ Nat.toDigits 10 (n / 10 ^ decimals), c.isDigit :=
    fun _ hc => Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc
  have join := Nat.div_add_mod' n (10 ^ decimals)
  unfold writeAmount readAmount
  by_cases none_ : decimals = 0
  · subst none_
    simp only [Nat.pow_zero, Nat.div_one] at short digits ⊢
    simp only [ite_true, List.append_nil]
    have take := List.takeWhile_append_of_pos (l₂ := []) digits
    have drop := List.dropWhile_append_of_pos (l₂ := []) digits
    simp only [List.append_nil, List.takeWhile_nil, List.dropWhile_nil] at take drop
    rw [take, drop]
    rw [ite_eq_right (by simp; omega)]
    simp
  · simp only [none_, ite_false]
    rw [List.takeWhile_append_of_pos digits, List.dropWhile_append_of_pos digits]
    have dot : ('.' : Char).isDigit = false := by decide
    simp only [List.takeWhile_cons, List.dropWhile_cons, dot, Bool.false_eq_true, ite_false,
      List.append_nil]
    rw [ite_eq_right (by simp; omega)]
    have len := length_pad decimals (n % 10 ^ decimals) (by omega) (Nat.mod_lt _ pos)
    have some_ : pad decimals (n % 10 ^ decimals) ≠ [] := by
      intro e; rw [e] at len; simp at len; omega
    rw [ite_eq_right (by simp [all_pad, len, some_])]
    simp only [Nat.ofDigitChars_ten_toDigits, ofDigits_pad, len, Nat.sub_self, Nat.pow_zero,
      Nat.mul_one, Option.some.injEq]
    omega

theorem amount_no_space (decimals n : Nat) : ∀ c ∈ writeAmount decimals n, c.isWhitespace = false := by
  intro c hc
  simp only [writeAmount, List.mem_append] at hc
  rcases hc with hc | hc
  · exact digit_not_space (Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc)
  · split at hc
    · simp at hc
    · rcases List.mem_cons.mp hc with rfl | hc
      · decide
      · exact digit_not_space (List.all_eq_true.mp (all_pad _ _) c hc)

theorem parseAmount_format (decimals n : Nat) (h : fitsAmount decimals n) :
    parseAmount? decimals (formatAmount decimals n) = some n := by
  have : ¬ ((n : Int) < 0) := by omega
  simp only [parseAmount?, formatAmount, this, ite_false, Int.natAbs_natCast]
  rw [trimmed_ofList _ (amount_no_space decimals n), readAmount_write decimals n h]

/-- Both signs are read back: a debt never comes back as money in the bank. -/
theorem parseSigned_format (decimals : Nat) (c : Int) (h : fitsAmount decimals c.natAbs) :
    parseSigned? decimals (formatAmount decimals c) = some c := by
  have amount := readAmount_write decimals c.natAbs h
  have clean := amount_no_space decimals c.natAbs
  unfold parseSigned? formatAmount
  by_cases sign : c < 0
  · rw [ite_eq_left sign, trimmed_ofList _ (by
      intro d hd
      rcases List.mem_cons.mp hd with rfl | hd
      · decide
      · exact clean d hd)]
    simp only [amount, Option.map_some, Option.some.injEq]
    omega
  · rw [ite_eq_right sign, trimmed_ofList _ clean]
    have start : ∃ d ds, writeAmount decimals c.natAbs = d :: ds ∧ d ≠ '-' := by
      unfold writeAmount
      rcases e : Nat.toDigits 10 (c.natAbs / 10 ^ decimals) with _ | ⟨d, ds⟩
      · exact absurd e Nat.toDigits_ne_nil
      · refine ⟨d, _, rfl, ?_⟩
        rintro rfl
        have := Nat.isDigit_of_mem_toDigits (b := 10) (by decide) (by decide)
          (show '-' ∈ Nat.toDigits 10 (c.natAbs / 10 ^ decimals) by simp [e])
        simp at this
    obtain ⟨d, ds, e, other⟩ := start
    split
    · rename_i e'
      rw [e] at e'
      injection e' with e' _
      exact absurd e' other
    · simp only [amount, Option.map_some, Option.some.injEq]
      omega

/-! ## Rates -/

theorem readWhole_digits (n : Nat) (h : n < 10 ^ 40) : readWhole (Nat.toDigits 10 n) = some n := by
  have := (Nat.length_toDigits_le_iff (b := 10) (by decide) (by decide : 0 < 40)).mpr h
  unfold readWhole
  rw [ite_eq_right (by simp [all_toDigits]; omega), Nat.ofDigitChars_ten_toDigits]

theorem readFraction_write (above below : Nat) (ha : above < 10 ^ 40) (hb : below < 10 ^ 40)
    (pos : below ≠ 0) :
    readFraction (Nat.toDigits 10 above ++ '/' :: Nat.toDigits 10 below) =
      some (mkRat above below) := by
  have other : ∀ c ∈ Nat.toDigits 10 above, (decide (c ≠ '/')) = true := by
    intro c hc
    have := Nat.isDigit_of_mem_toDigits (b := 10) (by decide) (by decide) hc
    simp only [decide_eq_true_eq]
    rintro rfl
    simp at this
  unfold readFraction
  rw [List.takeWhile_append_of_pos other, List.dropWhile_append_of_pos other]
  simp [readWhole_digits, ha, hb, pos]

theorem parseRate_format (q : Rat) (h : fitsRate q) : parseRate? (formatRate q) = some q := by
  simp only [fitsRate, decide_eq_true_eq] at h
  have fraction : parseRate? (String.ofList
      (Nat.toDigits 10 q.num.toNat ++ '/' :: Nat.toDigits 10 q.den)) = some q := by
    have digits : ∀ c ∈ Nat.toDigits 10 q.num.toNat, c.isDigit := fun _ hc =>
      Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc
    unfold parseRate?
    rw [trimmed_ofList]
    · have none_ : readAmount 12 (Nat.toDigits 10 q.num.toNat ++ '/' :: Nat.toDigits 10 q.den) =
          none := by
        unfold readAmount
        rw [List.takeWhile_append_of_pos digits, List.dropWhile_append_of_pos digits]
        have slash : ('/' : Char).isDigit = false := by decide
        simp only [List.takeWhile_cons, List.dropWhile_cons, slash, Bool.false_eq_true, ite_false]
        split <;> rfl
      rw [none_]
      simp only
      rw [readFraction_write _ _ h.2.1 h.2.2 q.den_nz]
      have num : ((q.num.toNat : Nat) : Int) = q.num := Int.toNat_of_nonneg (Rat.num_nonneg.mpr h.1)
      rw [num, Rat.mkRat_self]
    · intro c hc
      simp only [List.mem_append, List.mem_cons] at hc
      rcases hc with hc | rfl | hc
      · exact digit_not_space (digits c hc)
      · decide
      · exact digit_not_space (Nat.isDigit_of_mem_toDigits (by decide) (by decide) hc)
  unfold formatRate
  dsimp only
  split
  · split
    · assumption
    · exact fraction
  · exact fraction

theorem parsePercent_format (q : Rat) (h : fitsRate (q * 100)) :
    parsePercent? (formatPercent q) = some q := by
  simp only [parsePercent?, formatPercent, parseRate_format _ h, Option.map_some, Option.some.injEq]
  exact Rat.mul_div_cancel (by decide)

/-! ## Dates -/

theorem digits_pad (width n : Nat) : digits? (pad width n) = some (n : Int) := by
  simp [digits?, all_pad, ofDigits_pad]

theorem toDay?_ofDay (n : Day) (h : 1900 ≤ (Date.ofDay n).year ∧ (Date.ofDay n).year ≤ 2199) :
    (Date.ofDay n).toDay? = some n := by
  have ⟨m₁, m₂, _⟩ := ofDay_bounds n
  have real : (Date.ofDay n).isReal = true := by
    unfold Date.isReal
    rw [toDay_ofDay]
    exact beq_self_eq_true _
  have back := toDay_ofDay n
  generalize Date.ofDay n = d at *
  simp only [Date.toDay?, h, m₁, m₂, real, and_self, ite_true, back]

theorem parseDay_format (n : Day) (h : fitsDay n) : parseDay? (formatDay n) = some n := by
  simp only [fitsDay, decide_eq_true_eq] at h
  have ⟨m₁, m₂, d₁, d₂⟩ := ofDay_bounds n
  have year := length_pad 4 (Date.ofDay n).year.toNat (by decide) (by omega)
  have month := length_pad 2 (Date.ofDay n).month.toNat (by decide) (by omega)
  have day := length_pad 2 (Date.ofDay n).day.toNat (by decide) (by omega)
  have ry := digits_pad 4 (Date.ofDay n).year.toNat
  have rm := digits_pad 2 (Date.ofDay n).month.toNat
  have rd := digits_pad 2 (Date.ofDay n).day.toNat
  unfold parseDay? formatDay
  dsimp only
  rw [String.toList_ofList]
  generalize pad 4 (Date.ofDay n).year.toNat = y at *
  generalize pad 2 (Date.ofDay n).month.toNat = m at *
  generalize pad 2 (Date.ofDay n).day.toNat = d at *
  obtain ⟨y₁, y₂, y₃, y₄, rfl⟩ : ∃ a b c e, y = [a, b, c, e] := by
    match y, year with
    | [a, b, c, e], _ => exact ⟨a, b, c, e, rfl⟩
  obtain ⟨a₁, a₂, rfl⟩ : ∃ a b, m = [a, b] := by
    match m, month with
    | [a, b], _ => exact ⟨a, b, rfl⟩
  obtain ⟨b₁, b₂, rfl⟩ : ∃ a b, d = [a, b] := by
    match d, day with
    | [a, b], _ => exact ⟨a, b, rfl⟩
  have same : (Date.mk ((Date.ofDay n).year.toNat : Int) ((Date.ofDay n).month.toNat : Int)
      ((Date.ofDay n).day.toNat : Int)) = Date.ofDay n := by
    have : ∀ d : Date, 0 ≤ d.year → 0 ≤ d.month → 0 ≤ d.day →
        Date.mk (d.year.toNat : Int) (d.month.toNat : Int) (d.day.toNat : Int) = d := by
      rintro ⟨y, m, d⟩ hy hm hd
      simp only at hy hm hd
      simp only [Date.mk.injEq]
      omega
    exact this _ (by omega) (by omega) (by omega)
  simp only [List.cons_append, List.nil_append, ry, rm, rd, Option.bind_eq_bind, Option.bind_some]
  rw [same]
  exact toDay?_ofDay n h

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/File.lean -/

section

/-!
# Opening a saved plan gives the same plan
-/

namespace Rainproof
namespace File

/-! ## Values -/

theorem text_ok (s place : String) : text (.str s) place = .ok s := rfl
theorem nat_ok (n : Nat) (place : String) : nat (natDoc n) place = .ok n := rfl
theorem flag_ok (b : Bool) (place : String) : flag (.bool b) place = .ok b := rfl

theorem day_ok {d : Day} (h : fitsDay d) (place : String) : day (dayDoc d) place = .ok d := by
  simp [day, parsed, dayDoc, text, parseDay_format d h, bind, Except.bind, pure, Except.pure]

theorem percent_ok {q : Rat} (h : fitsRate (q * 100)) (place : String) :
    percent (percentDoc q) place = .ok q := by
  simp [percent, parsed, percentDoc, text, parsePercent_format q h, bind, Except.bind, pure,
    Except.pure]

theorem amount_ok {d n : Nat} (h : fitsAmount d n) (place : String) :
    amount d (.str (formatAmount d n)) place = .ok n := by
  simp [amount, parsed, text, parseAmount_format d n h, bind, Except.bind, pure, Except.pure]

theorem perWeek_ok {n : Nat} (h : fitsAmount 2 n) (place : String) :
    perWeek (.str (formatAmount 2 n)) place = .ok n := by
  simp [perWeek, parsed, text, parseAmount_format 2 n h, bind, Except.bind, pure, Except.pure]

theorem use_ok (u : Use) (place : String) : use (useDoc u) place = .ok u := by
  cases u <;> simp [use, useDoc, text, bind, Except.bind, pure, Except.pure]

theorem readEach_ok (read : Reader α) (write : α → Doc) (place : String) (xs : List α)
    (h : ∀ x ∈ xs, ∀ place, read (write x) place = .ok x) (i : Nat) (done : List α) :
    readEach read place (xs.map write) i done = .ok (done.reverse ++ xs) := by
  induction xs generalizing i done with
  | nil => simp [readEach, pure, Except.pure]
  | cons x xs ih =>
    simp only [List.map_cons, readEach, h x (by simp), bind, Except.bind]
    rw [ih (fun y hy => h y (by simp [hy]))]
    simp

theorem list_ok (read : Reader α) (write : α → Doc) (place : String) (xs : List α)
    (h : ∀ x ∈ xs, ∀ place, read (write x) place = .ok x) :
    list read (.arr (xs.map write)) place = .ok xs := by
  simpa [list] using readEach_ok read write place xs h 0 []

/-! ## Rates -/

theorem inSmallest_back (h f : Nat) (q : Rat) : inSmallest h f (inSmallest f h q) = q := by
  have a : ((10 ^ h : Nat) : Rat) ≠ 0 := by exact_mod_cast Nat.pos_iff_ne_zero.mp (Nat.pow_pos (by decide))
  have b : ((10 ^ f : Nat) : Rat) ≠ 0 := by exact_mod_cast Nat.pos_iff_ne_zero.mp (Nat.pow_pos (by decide))
  unfold inSmallest
  rw [Rat.div_mul_cancel b, Rat.mul_div_cancel a]

theorem rate_ok {q : Rat} (h : fitsRate q) (place : String) :
    parsed "not-a-rate" parseRate? (.str (formatRate q)) place = .ok q := by
  simp [parsed, text, parseRate_format q h, bind, Except.bind, pure, Except.pure]

/-! ## Fields -/

theorem get?_cons (n name : String) (v : Doc) (rest : List (String × Doc)) :
    get? (.obj ((n, v) :: rest)) name = if name = n then some v else get? (.obj rest) name := by
  simp only [get?, List.lookup]
  by_cases h : name = n
  · subst h; simp
  · have : (name == n) = false := by simpa using h
    simp [this, h]

theorem ok_bind (x : α) (f : α → Read β) : (Except.ok x >>= f) = f x := rfl
theorem pure_ok (x : α) : (pure x : Read α) = .ok x := rfl

theorem field_ok {read : Reader α} {j v : Doc} {name : String} {x : α} (at_ : get? j name = some v)
    (h : ∀ place, read v place = .ok x) (place : String) : field read j place name = .ok x := by
  simp only [field, at_, h]

theorem fieldOr_ok {read : Reader α} {j v : Doc} {name : String} {x usual : α}
    (at_ : get? j name = some v) (some_ : v ≠ .null) (h : ∀ place, read v place = .ok x)
    (place : String) : fieldOr usual read j place name = .ok x := by
  unfold fieldOr
  rw [at_]
  split
  · simp_all
  · rename_i e; injection e with e; exact absurd e some_
  · rename_i e; injection e with e; subst e; exact h _

theorem fieldOr_null {read : Reader α} {j : Doc} {name : String} {usual : α}
    (at_ : get? j name = some .null) (place : String) :
    fieldOr usual read j place name = .ok usual := by
  unfold fieldOr
  rw [at_]
  rfl

theorem field?_ok {read : Reader α} {write : α → Doc} {j : Doc} {name : String} {x : Option α}
    (at_ : get? j name = some (optionalDoc write x)) (some_ : ∀ x, write x ≠ .null)
    (h : ∀ y, x = some y → ∀ place, read (write y) place = .ok y) (place : String) :
    field? read j place name = .ok x := by
  cases x with
  | none => exact fieldOr_null at_ place
  | some y => exact fieldOr_ok at_ (some_ y) (fun place => by
      show (read (write y) place >>= fun v => pure (some v)) = _
      rw [h y rfl]; rfl) place

/-! ## Items -/

theorem until_ok {j : Doc} {first last : Day} (at_ : get? j "until" = some (untilDoc first last))
    (h : fitsDay last) (place : String) : fieldOr first day j place "until" = .ok last := by
  unfold untilDoc at at_
  split at at_
  · subst last; exact fieldOr_null at_ place
  · exact fieldOr_ok at_ (by simp [dayDoc]) (day_ok h) place

theorem money_ok {home : String} {j : Doc} {m : Money} (h : Money.fits m)
    (at₁ : get? j "currency" = some (.str m.currency))
    (at₂ : get? j "amount" = some (amountDoc m.currency m.amount)) (place : String) :
    money home j place = .ok m := by
  simp only [Money.fits, Option.any_eq_true] at h
  obtain ⟨d, hd, hm⟩ := h
  simp only [amountDoc, hd, Option.getD_some] at at₂
  simp only [money, fieldOr_ok at₁ (by simp) (text_ok _), ok_bind, decimals, hd, pure_ok,
    field_ok at₂ (amount_ok hm)]

theorem quote_ok {home : String} {j : Doc} {q : Quote} (valid : q.valid) (h : Quote.fits home q)
    (at₁ : get? j "currency" = some (.str q.currency))
    (at₂ : get? j "units" = some (unitsDoc home q.currency q.units))
    (at₃ : get? j "feePercent" = some (percentDoc q.fee)) (place : String) :
    quote home j place = .ok q := by
  simp only [Quote.fits, Option.any_eq_true, Bool.and_eq_true] at h
  obtain ⟨d, hd, f, hf, units, fee⟩ := h
  simp only [unitsDoc, hd, hf, Option.getD_some] at at₂
  simp only [quote, field_ok at₁ (text_ok _), ok_bind, decimals, hd, hf, pure_ok,
    field_ok at₂ (rate_ok units), fieldOr_ok at₃ (by simp [percentDoc]) (percent_ok fee),
    inSmallest_back, valid, ite_true]

theorem bank_ok {home : String} {j : Doc} {k : Bank} (h : Bank.fits home k)
    (a : get? j "overdraft" = some (amountDoc home k.overdraft))
    (b : get? j "overdraftPercent" = some (percentDoc k.overdraftYearly))
    (c : get? j "savingsAbove" = some (amountDoc home k.savingsAbove))
    (d : get? j "savingsPercent" = some (percentDoc k.savingsYearly)) (place : String) :
    bank home j place = .ok k := by
  simp only [Bank.fits, Option.any_eq_true, Bool.and_eq_true] at h
  obtain ⟨⟨⟨u, hu, ho, hs⟩, hy⟩, hz⟩ := h
  simp only [amountDoc, hu, Option.getD_some] at a c
  simp only [bank, decimals, hu, pure_ok, ok_bind, fieldOr_ok a (by simp) (amount_ok ho),
    fieldOr_ok b (by simp [percentDoc]) (percent_ok hy), fieldOr_ok c (by simp) (amount_ok hs),
    fieldOr_ok d (by simp [percentDoc]) (percent_ok hz)]

theorem incomeTax_ok {j : Doc} {tax : IncomeTax} (h : IncomeTax.fits tax)
    (a : get? j "taxPercent" = some (taxDocs tax).1)
    (b : get? j "taxBands" = some (.bool (taxDocs tax).2)) (place : String) :
    incomeTax j place = .ok tax := by
  cases tax with
  | share part =>
    simp only [incomeTax, fieldOr_ok b (by simp) (flag_ok _), ok_bind, taxDocs, Bool.false_eq_true,
      ite_false, fieldOr_ok a (by simp [percentDoc, taxDocs]) (percent_ok h), pure_ok]
  | bands =>
    have none_ : field? percent j place "taxPercent" = .ok none := fieldOr_null a place
    simp only [incomeTax, fieldOr_ok b (by simp) (flag_ok _), ok_bind, taxDocs, ite_true, none_, pure_ok]

theorem loan_ok {home : String} {j : Doc} {l : Loan} (h : Loan.fits l)
    (c : get? j "currency" = some (.str l.currency))
    (id : get? j "id" = some (natDoc l.id)) (d : get? j "day" = some (dayDoc l.day))
    (a : get? j "amount" = some (amountDoc l.currency l.amount))
    (s : get? j "setUpFee" = some (amountDoc l.currency l.setUpFee))
    (y : get? j "yearlyPercent" = some (percentDoc l.yearly))
    (n : get? j "payments" = some (natDoc l.payments)) (f : get? j "first" = some (dayDoc l.first))
    (t : get? j "instalment" = some (optionalDoc (amountDoc l.currency) l.typed))
    (e : get? j "earlyPercent" = some (percentDoc l.earlyFee))
    (late : get? j "lateFee" = some (amountDoc l.currency l.lateFee)) (place : String) :
    loan home j place = .ok l := by
  simp only [Loan.fits, Option.any_eq_true, Bool.and_eq_true, decide_eq_true_eq] at h
  obtain ⟨⟨⟨⟨⟨⟨u, hu, ⟨⟨ha, hs⟩, ht⟩, hl⟩, hd⟩, hf⟩, hy⟩, he⟩, hn⟩ := h
  have typed : ∀ x, l.typed = some x → fitsAmount u x := by
    intro x hx; rw [hx] at ht; simpa using ht
  have same : ∀ x, amountDoc l.currency x = .str (formatAmount u x) := by
    intro x; simp [amountDoc, hu]
  rw [same] at a s late
  have t := field?_ok (read := amount u) t (by simp [amountDoc])
    (fun x hx => by rw [same]; exact amount_ok (typed x hx)) place
  simp only [loan, fieldOr_ok c (by simp) (text_ok _), ok_bind, decimals, hu, pure_ok,
    field_ok id (nat_ok _), field_ok d (day_ok hd), field_ok a (amount_ok ha),
    fieldOr_ok s (by simp) (amount_ok hs), field_ok y (percent_ok hy), field_ok n (nat_ok _),
    field_ok f (day_ok hf), t, fieldOr_ok e (by simp [percentDoc]) (percent_ok he),
    fieldOr_ok late (by simp) (amount_ok hl)]
  rw [ite_eq_right (by omega)]

/-- Finds a field in a document that is written out. -/
macro "look" : tactic => `(tactic| (subst_vars; simp [factFields, quoteFields, bankFields, get?_cons]; done))
/-- Shows that a document has only the fields that it may have. -/
macro "allowed" : tactic =>
  `(tactic| (subst_vars; simp [factFields, quoteFields, bankFields, bankNames, only, everyItem, pure_ok]; done))

theorem fact_ok (home : String) (f : Fact) (valid : ∀ d q, f = .exchange d q → q.valid)
    (h : Fact.fits home f) (what source : String) (sd : Option Day) (j : Doc)
    (hj : j = .obj (("what", .str what) :: ("source", .str source) ::
      ("sourceDay", optionalDoc dayDoc sd) :: factFields home f)) (place : String) :
    fact home j place = .ok f := by
  cases f with
  | income first last m tax =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "income") := by look
    have o : only (everyItem ["day", "until", "amount", "currency", "taxPercent", "taxBands"]) j
      place = .ok () := by allowed
    have a : get? j "day" = some (dayDoc first) := by look
    have b : get? j "until" = some (untilDoc first last) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (day_ok h.1.1.1),
      until_ok b h.1.1.2, money_ok (home := home) (j := j) h.1.2 (by look) (by look),
      incomeTax_ok (j := j) h.2 (by look) (by look), pure_ok]
  | bill first last m =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "bill") := by look
    have o : only (everyItem ["day", "until", "amount", "currency"]) j place = .ok () := by allowed
    have a : get? j "day" = some (dayDoc first) := by look
    have b : get? j "until" = some (untilDoc first last) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (day_ok h.1.1),
      until_ok b h.1.2, money_ok (home := home) (j := j) h.2 (by look) (by look), pure_ok]
  | help who d m back =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "help") := by look
    have o : only (everyItem ["who", "day", "amount", "currency", "payBack"]) j place = .ok () := by
      allowed
    have a : get? j "day" = some (dayDoc d) := by look
    have b : get? j "who" = some (.str who) := by look
    have c : get? j "payBack" = some (optionalDoc dayDoc back) := by look
    have c := field?_ok (read := day) c (by simp [dayDoc])
      (fun x hx => day_ok (by have := h.2; rw [hx] at this; simpa using this)) place
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (day_ok h.1.1),
      field_ok b (text_ok _), money_ok (home := home) (j := j) h.1.2 (by look) (by look), c, pure_ok]
  | loan l =>
    have kind : get? j "kind" = some (.str "loan") := by look
    have o : only (everyItem ["id", "day", "currency", "amount", "setUpFee", "yearlyPercent",
      "payments", "first", "instalment", "earlyPercent", "lateFee"]) j place = .ok () := by allowed
    simp only [fact, field_ok kind (text_ok _), ok_bind, o,
      loan_ok (home := home) (j := j) (l := l) h (by look) (by look) (by look) (by look) (by look) (by look)
        (by look) (by look) (by look) (by look) (by look), pure_ok]
  | loanRate id d yearly =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "loan-rate") := by look
    have o : only (everyItem ["loan", "day", "yearlyPercent"]) j place = .ok () := by allowed
    have a : get? j "loan" = some (natDoc id) := by look
    have b : get? j "day" = some (dayDoc d) := by look
    have c : get? j "yearlyPercent" = some (percentDoc yearly) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (nat_ok _),
      field_ok b (day_ok h.1), field_ok c (percent_ok h.2), pure_ok]
  | repayEarly id d =>
    have kind : get? j "kind" = some (.str "repay-early") := by look
    have o : only (everyItem ["loan", "day"]) j place = .ok () := by allowed
    have a : get? j "loan" = some (natDoc id) := by look
    have b : get? j "day" = some (dayDoc d) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (nat_ok _),
      field_ok b (day_ok h), pure_ok]
  | exchange d q =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "exchange") := by look
    have o : only (everyItem ["day", "currency", "units", "feePercent"]) j place = .ok () := by
      allowed
    have a : get? j "day" = some (dayDoc d) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (day_ok h.1),
      quote_ok (j := j) (valid d q rfl) h.2 (by look) (by look) (by look), pure_ok]
  | bank d k =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "bank") := by look
    have o : only (everyItem ("day" :: bankNames)) j place = .ok () := by allowed
    have a : get? j "day" = some (dayDoc d) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (day_ok h.1),
      bank_ok (j := j) h.2 (by look) (by look) (by look) (by look), pure_ok]
  | time u where_ n first last =>
    simp only [Fact.fits, Bool.and_eq_true] at h
    have kind : get? j "kind" = some (.str "time") := by look
    have o : only (everyItem ["use", "place", "perWeek", "day", "until"]) j place = .ok () := by
      allowed
    have a : get? j "use" = some (useDoc u) := by look
    have b : get? j "place" = some (.str where_) := by look
    have c : get? j "perWeek" = some (.str (formatAmount 2 n)) := by look
    have d : get? j "day" = some (dayDoc first) := by look
    have e : get? j "until" = some (dayDoc last) := by look
    simp only [fact, field_ok kind (text_ok _), ok_bind, o, field_ok a (use_ok _),
      fieldOr_ok b (by simp) (text_ok _), field_ok c (perWeek_ok h.2), field_ok d (day_ok h.1.1),
      field_ok e (day_ok h.1.2), pure_ok]

theorem item_ok (home : String) (i : Item) (valid : ∀ d q, i.fact = .exchange d q → q.valid)
    (h : Item.fits home i) (place : String) : item home (itemDoc home i) place = .ok i := by
  simp only [Item.fits, Bool.and_eq_true] at h
  have f := fact_ok home i.fact valid h.2 i.what i.source.text i.source.day _ rfl place
  generalize hj : itemDoc home i = j
  rw [show Doc.obj _ = j from hj] at f
  have a : get? j "what" = some (.str i.what) := by subst hj; simp [itemDoc, get?_cons]
  have b : get? j "source" = some (.str i.source.text) := by subst hj; simp [itemDoc, get?_cons]
  have c : get? j "sourceDay" = some (optionalDoc dayDoc i.source.day) := by
    subst hj; simp [itemDoc, get?_cons]
  have c := field?_ok (read := day) c (by simp [dayDoc])
    (fun x hx => day_ok (by have := h.1; rw [hx] at this; simpa using this)) place
  simp only [item, fieldOr_ok a (by simp) (text_ok _), fieldOr_ok b (by simp) (text_ok _), c, f,
    ok_bind, pure_ok]

/-! ## The tree -/

/-- The branches of a forest, one by one. -/
def listed : Forest → List (String × Nat × Tree)
  | .nil => []
  | .cons label w t rest => (label, w, t) :: listed rest

theorem forest_listed : (f : Forest) → forest (listed f) = f
  | .nil => rfl
  | .cons _ _ _ rest => by simp [listed, forest, forest_listed rest]

theorem listed_isEmpty (f : Forest) (h : f.isNil = false) : (listed f).isEmpty = false := by
  cases f <;> simp_all [listed, Forest.isNil]

theorem exchange_valid {home known since stop loans} {i : Item}
    (h : i.fact.valid home known since stop loans) : ∀ d q, i.fact = .exchange d q → q.valid := by
  intro d q e
  rw [e] at h
  simp only [Fact.valid, Bool.and_eq_true] at h
  exact h.2

theorem accept_ok (h : Here) (items : List Item) (nodup : h.loans.Nodup)
    (valid : ∀ i ∈ items, i.fact.valid h.home h.known h.since h.stop h.loans) (place : String) :
    h.accept items place = .ok () := by
  have : (items.zipIdx.find? fun (i, _) =>
      !i.fact.valid h.home h.known h.since h.stop h.loans) = none := by
    rw [List.find?_eq_none]
    rintro ⟨i, n⟩ mem
    simp [valid i (List.fst_mem_of_mem_zipIdx mem)]
  simp [Here.accept, nodup, this, pure_ok]

mutual
theorem tree_ok : (t : Tree) → (depth : Nat) → (h : Here) → height t ≤ depth →
    t.valid h.home h.known h.stop h.since h.loans → Tree.fits h.home t → (place : String) →
    tree depth h (treeDoc h.home t) place = .ok t
  | t, 0, _, deep, _, _, _ => by cases t <;> simp [height] at deep
  | .stop, depth + 1, h, _, _, _, place => by
    generalize hj : treeDoc h.home .stop = j
    have kind : get? j "kind" = some (.str "stop") := by subst hj; simp [treeDoc, get?_cons]
    have o : only ["kind"] j place = .ok () := by subst hj; simp [treeDoc, only, pure_ok]
    simp only [tree, field_ok kind (text_ok _), ok_bind, o, pure_ok]
  | .step items next, depth + 1, h, deep, valid, fits, place => by
    simp only [height] at deep
    simp only [Tree.valid, Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at valid
    simp only [Tree.fits, Bool.and_eq_true, List.all_eq_true] at fits
    obtain ⟨⟨nodup, good⟩, rest⟩ := valid
    generalize hj : treeDoc h.home (.step items next) = j
    have kind : get? j "kind" = some (.str "step") := by subst hj; simp [treeDoc, get?_cons]
    have o : only ["kind", "items", "next"] j place = .ok () := by
      subst hj; simp [treeDoc, only, pure_ok]
    have a : get? j "items" = some (.arr (items.map (itemDoc h.home))) := by
      subst hj; simp [treeDoc, get?_cons]
    have b : get? j "next" = some (treeDoc h.home next) := by subst hj; simp [treeDoc, get?_cons]
    have ha := fun place => list_ok (item h.home) (itemDoc h.home) place items
      (fun i hi => item_ok h.home i (exchange_valid (good i hi)) (fits.1 i hi))
    have hb := tree_ok next depth { h with loans := loansAfter h.loans items } (by omega) rest fits.2
    have acc := accept_ok { h with loans := loansAfter h.loans items } items nodup good place
    simp only [tree, field_ok kind (text_ok _), ok_bind, o, field_ok a ha, acc, field_ok b hb, pure_ok]
  | .choice id d options, depth + 1, h, deep, valid, fits, place => by
    simp only [height] at deep
    simp only [Tree.valid, Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at valid
    simp only [Tree.fits, Bool.and_eq_true] at fits
    obtain ⟨⟨days, some_⟩, rest⟩ := valid
    generalize hj : treeDoc h.home (.choice id d options) = j
    have kind : get? j "kind" = some (.str "choice") := by subst hj; simp [treeDoc, get?_cons]
    have o : only ["kind", "id", "day", "what", "options"] j place = .ok () := by
      subst hj; simp [treeDoc, only, pure_ok]
    have a : get? j "id" = some (natDoc id) := by subst hj; simp [treeDoc, get?_cons]
    have b : get? j "day" = some (dayDoc d) := by subst hj; simp [treeDoc, get?_cons]
    have w : fieldOr "" text j place "what" = .ok "" := by
      have : get? j "what" = none := by subst hj; simp [treeDoc, get?_cons]; rfl
      simp only [fieldOr, this, pure_ok]
    have c : get? j "options" = some (.arr (optionDocs h.home options)) := by
      subst hj; simp [treeDoc, get?_cons]
    have hc : ∀ place, list (option (tree depth { h with since := d }))
        (.arr (optionDocs h.home options)) place = .ok (listed options) := fun place => by
      simpa [list] using
        options_ok options depth { h with since := d } (by omega) rest fits.2 place 0 []
    simp only [tree, field_ok kind (text_ok _), ok_bind, o, w, field_ok b (day_ok fits.1),
      Here.branchAt, days, and_self, ite_true, pure_ok, field_ok c hc, listed_isEmpty options some_,
      Bool.false_eq_true, ite_false, field_ok a (nat_ok _), forest_listed]
  | .event id d outcomes, depth + 1, h, deep, valid, fits, place => by
    simp only [height] at deep
    simp only [Tree.valid, Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at valid
    simp only [Tree.fits, Bool.and_eq_true] at fits
    obtain ⟨⟨days, some_⟩, rest⟩ := valid
    generalize hj : treeDoc h.home (.event id d outcomes) = j
    have kind : get? j "kind" = some (.str "event") := by subst hj; simp [treeDoc, get?_cons]
    have o : only ["kind", "id", "day", "what", "outcomes"] j place = .ok () := by
      subst hj; simp [treeDoc, only, pure_ok]
    have a : get? j "id" = some (natDoc id) := by subst hj; simp [treeDoc, get?_cons]
    have b : get? j "day" = some (dayDoc d) := by subst hj; simp [treeDoc, get?_cons]
    have w : fieldOr "" text j place "what" = .ok "" := by
      have : get? j "what" = none := by subst hj; simp [treeDoc, get?_cons]; rfl
      simp only [fieldOr, this, pure_ok]
    have c : get? j "outcomes" = some (.arr (outcomeDocs h.home outcomes)) := by
      subst hj; simp [treeDoc, get?_cons]
    have hc : ∀ place, list (outcome (tree depth { h with since := d }))
        (.arr (outcomeDocs h.home outcomes)) place = .ok (listed outcomes) := fun place => by
      simpa [list] using
        outcomes_ok outcomes depth { h with since := d } (by omega) rest fits.2 place 0 []
    simp only [tree, field_ok kind (text_ok _), ok_bind, o, w, field_ok b (day_ok fits.1),
      Here.branchAt, days, and_self, ite_true, pure_ok, field_ok c hc, listed_isEmpty outcomes some_,
      Bool.false_eq_true, ite_false, field_ok a (nat_ok _), forest_listed]
theorem options_ok : (f : Forest) → (depth : Nat) → (h : Here) → heights f ≤ depth →
    f.valid h.home h.known h.stop h.since h.loans → Forest.fits h.home false f →
    (place : String) → (i : Nat) → (done : List (String × Nat × Tree)) →
    readEach (option (tree depth h)) place (optionDocs h.home f) i done =
      .ok (done.reverse ++ listed f)
  | .nil, _, _, _, _, _, _, _, _ => by simp [optionDocs, readEach, listed, pure_ok]
  | .cons label w t rest, depth, h, deep, valid, fits, place, i, done => by
    simp only [heights] at deep
    simp only [Forest.valid, Bool.and_eq_true, decide_eq_true_eq] at valid
    simp only [Forest.fits, Bool.and_eq_true, Bool.false_or, beq_iff_eq] at fits
    obtain ⟨⟨rfl, ft⟩, fr⟩ := fits
    have one := tree_ok t depth h (by omega) valid.1.2 ft
    have others := options_ok rest depth h (by omega) valid.2 fr
    have read : ∀ place, option (tree depth h)
        (.obj [("label", .str label), ("tree", treeDoc h.home t)]) place = .ok (label, 1, t) := by
      intro place
      generalize hj : Doc.obj [("label", .str label), ("tree", treeDoc h.home t)] = j
      have o : only ["label", "tree"] j place = .ok () := by subst hj; simp [only, pure_ok]
      have a : get? j "label" = some (.str label) := by subst hj; simp [get?_cons]
      have b : get? j "tree" = some (treeDoc h.home t) := by subst hj; simp [get?_cons]
      simp only [option, o, ok_bind, field_ok a (text_ok _), field_ok b one, pure_ok]
    simp only [optionDocs, readEach, read, ok_bind, others, listed]
    simp
theorem outcomes_ok : (f : Forest) → (depth : Nat) → (h : Here) → heights f ≤ depth →
    f.valid h.home h.known h.stop h.since h.loans → Forest.fits h.home true f →
    (place : String) → (i : Nat) → (done : List (String × Nat × Tree)) →
    readEach (outcome (tree depth h)) place (outcomeDocs h.home f) i done =
      .ok (done.reverse ++ listed f)
  | .nil, _, _, _, _, _, _, _, _ => by simp [outcomeDocs, readEach, listed, pure_ok]
  | .cons label w t rest, depth, h, deep, valid, fits, place, i, done => by
    simp only [heights] at deep
    simp only [Forest.valid, Bool.and_eq_true, decide_eq_true_eq] at valid
    simp only [Forest.fits, Bool.and_eq_true] at fits
    have one := tree_ok t depth h (by omega) valid.1.2 fits.1.2
    have others := outcomes_ok rest depth h (by omega) valid.2 fits.2
    have read : ∀ place, outcome (tree depth h)
        (.obj [("label", .str label), ("weight", natDoc w), ("tree", treeDoc h.home t)]) place =
          .ok (label, w, t) := by
      intro place
      generalize hj : Doc.obj [("label", .str label), ("weight", natDoc w),
        ("tree", treeDoc h.home t)] = j
      have o : only ["label", "weight", "tree"] j place = .ok () := by
        subst hj; simp [only, pure_ok]
      have a : get? j "label" = some (.str label) := by subst hj; simp [get?_cons]
      have b : get? j "tree" = some (treeDoc h.home t) := by subst hj; simp [get?_cons]
      have c : get? j "weight" = some (natDoc w) := by subst hj; simp [get?_cons]
      have pos : ¬ w = 0 := by omega
      simp only [outcome, o, ok_bind, field_ok c (nat_ok _), pos, ite_false, field_ok a (text_ok _),
        field_ok b one, pure_ok]
    simp only [outcomeDocs, readEach, read, ok_bind, others, listed]
    simp
end

/-! ## Rules, wishes, ranges and picks -/

theorem rule_ok {home : String} {start stop : Day} {r : Rule} (h : Rule.fits home r)
    {more : List String} {extra : List (String × Doc)}
    (he : (more = [] ∧ extra = []) ∨ (∃ v, more = ["worth"] ∧ extra = [("worth", v)]))
    (place : String) :
    rule home start stop more (.obj (extra ++ ruleFields home r)) place = .ok r := by
  obtain ⟨what, limit⟩ := r
  cases limit with
  | weekly u where_ first last atLeast n =>
    simp only [Rule.fits, Bool.and_eq_true, decide_eq_true_eq] at h
    generalize hj : Doc.obj (extra ++ ruleFields home ⟨what, .weekly u where_ first last atLeast n⟩) = j
    have at_ : ∀ name v, get? (.obj (ruleFields home ⟨what, .weekly u where_ first last atLeast n⟩))
        name = some v → name ≠ "worth" → get? j name = some v := by
      intro name v found other
      subst hj
      rcases he with ⟨_, rfl⟩ | ⟨w, _, rfl⟩
      · exact found
      · rw [List.singleton_append, get?_cons, ite_eq_right other]; exact found
    have o : only (["kind", "what", "use", "place", "day", "until", "atLeast", "perWeek"] ++ more) j
        place = .ok () := by
      subst hj
      rcases he with ⟨rfl, rfl⟩ | ⟨w, rfl, rfl⟩ <;> simp [ruleFields, only, pure_ok]
    have a : get? j "what" = some (.str what) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have kind : get? j "kind" = some (.str "weekly") :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have b : get? j "use" = some (useDoc u) := at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have c : get? j "place" = some (optionalDoc .str where_) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have d : get? j "day" = some (dayDoc first) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have e : get? j "until" = some (dayDoc last) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have f : get? j "atLeast" = some (.bool atLeast) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have g : get? j "perWeek" = some (.str (formatAmount 2 n)) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have c := field?_ok (read := text) c (by simp) (fun _ _ => text_ok _) place
    have order : ¬ last < first := by arith
    simp only [rule, fieldOr_ok a (by simp) (text_ok _), ok_bind, field_ok kind (text_ok _), o,
      fieldOr_ok d (by simp [dayDoc]) (day_ok h.1.1.1), fieldOr_ok e (by simp [dayDoc])
      (day_ok h.1.1.2), order, ite_false, field_ok b (use_ok _), c, field_ok f (flag_ok _),
      field_ok g (perWeek_ok h.2), pure_ok]
  | help who most =>
    simp only [Rule.fits, Option.any_eq_true] at h
    obtain ⟨u, hu, hm⟩ := h
    generalize hj : Doc.obj (extra ++ ruleFields home ⟨what, .help who most⟩) = j
    have at_ : ∀ name v, get? (.obj (ruleFields home ⟨what, .help who most⟩))
        name = some v → name ≠ "worth" → get? j name = some v := by
      intro name v found other
      subst hj
      rcases he with ⟨_, rfl⟩ | ⟨w, _, rfl⟩
      · exact found
      · rw [List.singleton_append, get?_cons, ite_eq_right other]; exact found
    have o : only (["kind", "what", "who", "most"] ++ more) j place = .ok () := by
      subst hj
      rcases he with ⟨rfl, rfl⟩ | ⟨w, rfl, rfl⟩ <;> simp [ruleFields, only, pure_ok]
    have a : get? j "what" = some (.str what) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have kind : get? j "kind" = some (.str "help") :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have b : get? j "who" = some (optionalDoc .str who) :=
      at_ _ _ (by simp [ruleFields, get?_cons]) (by decide)
    have c : get? j "most" = some (.str (formatAmount u most)) :=
      at_ _ _ (by simp [ruleFields, get?_cons, amountDoc, hu]) (by decide)
    have b := field?_ok (read := text) b (by simp) (fun _ _ => text_ok _) place
    simp only [rule, fieldOr_ok a (by simp) (text_ok _), ok_bind, field_ok kind (text_ok _), o,
      decimals, hu, b, field_ok c (amount_ok hm), pure_ok]

theorem wish_ok {p : Plan} {w : Wish} (h : Rule.fits p.home w.rule)
    (hw : (decimalsOf? p.home).any (fitsAmount · w.worth)) (place : String) :
    wish p (wishDoc p.home w) place = .ok w := by
  simp only [Option.any_eq_true] at hw
  obtain ⟨u, hu, hw⟩ := hw
  have r := rule_ok (start := p.start) (stop := p.stop) h (more := ["worth"])
    (extra := [("worth", amountDoc p.home w.worth)]) (.inr ⟨_, rfl, rfl⟩) place
  rw [List.singleton_append] at r
  have a : get? (wishDoc p.home w) "worth" = some (.str (formatAmount u w.worth)) := by
    simp [wishDoc, get?_cons, amountDoc, hu]
  simp only [wish, decimals, hu, ok_bind, pure_ok, fieldOr_ok a (by simp) (amount_ok hw)]
  unfold wishDoc
  simp only [r, ok_bind]

theorem range_ok {p : Plan} {r : Range} (h : Range.fits p r) (place : String) :
    range p (rangeDoc p.home r) place = .ok r := by
  obtain ⟨rate, low, high⟩ := r
  simp only [Range.fits, Bool.and_eq_true] at h
  obtain ⟨⟨known, valid⟩, h⟩ := h
  cases rate with
  | exchange currency =>
    simp only [Option.any_eq_true, Bool.and_eq_true] at h
    obtain ⟨u, hu, f, hf, hl, hh⟩ := h
    generalize hj : rangeDoc p.home ⟨.exchange currency, low, high⟩ = j
    have kind : get? j "rate" = some (.str "exchange") := by subst hj; simp [rangeDoc, get?_cons]
    have o : only ["rate", "currency", "low", "high"] j place = .ok () := by
      subst hj; simp [rangeDoc, only, pure_ok]
    have a : get? j "currency" = some (.str currency) := by subst hj; simp [rangeDoc, get?_cons]
    have b : get? j "low" = some (.str (formatRate (inSmallest f u low))) := by
      subst hj; simp [rangeDoc, get?_cons, unitsDoc, hu, hf]
    have c : get? j "high" = some (.str (formatRate (inSmallest f u high))) := by
      subst hj; simp [rangeDoc, get?_cons, unitsDoc, hu, hf]
    simp only [range, field_ok kind (text_ok _), ok_bind, o, field_ok a (text_ok _), decimals, hu, hf,
      field_ok b (rate_ok hl), field_ok c (rate_ok hh), pure_ok, inSmallest_back, known, valid,
      Bool.not_true, Bool.false_eq_true, ite_false, ite_true]
  | loan id =>
    simp only [Bool.and_eq_true] at h
    generalize hj : rangeDoc p.home ⟨.loan id, low, high⟩ = j
    have kind : get? j "rate" = some (.str "loan") := by subst hj; simp [rangeDoc, get?_cons]
    have o : only ["rate", "loan", "low", "high"] j place = .ok () := by
      subst hj; simp [rangeDoc, only, pure_ok]
    have a : get? j "loan" = some (natDoc id) := by subst hj; simp [rangeDoc, get?_cons]
    have b : get? j "low" = some (percentDoc low) := by subst hj; simp [rangeDoc, get?_cons]
    have c : get? j "high" = some (percentDoc high) := by subst hj; simp [rangeDoc, get?_cons]
    simp only [range, field_ok kind (text_ok _), ok_bind, o, field_ok a (nat_ok _),
      field_ok b (percent_ok h.1), field_ok c (percent_ok h.2), pure_ok, known, valid,
      Bool.not_true, Bool.false_eq_true, ite_false, ite_true]

theorem pick_ok (x : Nat × Nat) (place : String) : pick (pickDoc x) place = .ok x := by
  generalize hj : pickDoc x = j
  have o : only ["choice", "option"] j place = .ok () := by
    subst hj; simp [pickDoc, only, pure_ok]
  have a : get? j "choice" = some (natDoc x.1) := by subst hj; simp [pickDoc, get?_cons]
  have b : get? j "option" = some (natDoc x.2) := by subst hj; simp [pickDoc, get?_cons]
  simp only [pick, o, ok_bind, field_ok a (nat_ok _), field_ok b (nat_ok _), pure_ok]

theorem picks_ok {p : Plan} {pairs : List (Nat × Nat)} (h : picksFit p pairs) (place : String) :
    picks p (.arr (pairs.map pickDoc)) place = .ok pairs := by
  simp only [picksFit, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at h
  have none_ : (pairs.zipIdx.find? fun (pick, _) =>
      (pickWrong (optionCounts p.tree) pick).isSome) = none := by
    rw [List.find?_eq_none]
    rintro ⟨x, n⟩ mem
    have := h.1 x (List.fst_mem_of_mem_zipIdx mem)
    simp only [Option.isNone_iff_eq_none] at this
    simp [this]
  simp only [picks, list_ok pick pickDoc place pairs (fun x _ => pick_ok x), ok_bind, none_, h.2,
    ite_true, pure_ok]

/-! ## Choices that look alike -/

theorem alike_ok {p : Plan} {picks : List (Nat × Nat)} {groups : List (List Nat)}
    (h : alikeFit p picks groups) (place : String) :
    alike p picks (.arr (groups.map fun group => .arr (group.map natDoc))) place = .ok groups := by
  have each : ∀ group ∈ groups, ∀ place, list nat (.arr (group.map natDoc)) place = .ok group :=
    fun group _ place => list_ok nat natDoc place group fun n _ => nat_ok n
  simp only [alike, list_ok (list nat) _ place groups each, ok_bind, h, ite_true, pure_ok]

/-- A pick at one choice is there at every choice that looks like it. -/
theorem picks_alike {p : Plan} {picks : List (Nat × Nat)} {groups : List (List Nat)}
    (h : alikeFit p picks groups) (id : Nat) : picks.lookup (looksOf groups id) = picks.lookup id := by
  simp only [alikeFit, Bool.and_eq_true, List.all_eq_true, beq_iff_eq] at h
  rw [looksOf]
  cases found : groups.find? (·.contains id) with
  | none => rfl
  | some group =>
    have mem : id ∈ group := by simpa using List.find?_some found
    cases group with
    | nil => cases mem
    | cons a rest =>
      exact ((((h.1.1 _ (List.mem_of_find?_eq_some found)).2 a List.mem_cons_self).2 id mem).2)

/-! ## The plan and the whole file -/

theorem account_ok {home : String} {m : Money} (h : Money.fits m) (place : String) :
    account home (.obj [("amount", amountDoc m.currency m.amount), ("currency", .str m.currency)])
      place = .ok m := by
  generalize hj : Doc.obj [("amount", amountDoc m.currency m.amount), ("currency", .str m.currency)] = j
  have o : only ["amount", "currency"] j place = .ok () := by subst hj; simp [only, pure_ok]
  have a : get? j "currency" = some (.str m.currency) := by subst hj; simp [get?_cons]
  have b : get? j "amount" = some (amountDoc m.currency m.amount) := by subst hj; simp [get?_cons]
  simp only [account, o, ok_bind, money_ok (home := home) (j := j) h a b]

theorem planQuote_ok {home : String} {q : Quote} (valid : q.valid) (h : Quote.fits home q)
    (place : String) : planQuote home (.obj (quoteFields home q)) place = .ok q := by
  generalize hj : Doc.obj (quoteFields home q) = j
  have o : only ["currency", "units", "feePercent", "source", "sourceDay"] j place = .ok () := by
    subst hj; simp [quoteFields, only, pure_ok]
  have a : get? j "source" = none := by subst hj; simp [quoteFields, get?]
  have b : get? j "sourceDay" = none := by subst hj; simp [quoteFields, get?]
  have q := quote_ok (home := home) (j := j) valid h (by subst hj; simp [quoteFields, get?_cons])
    (by subst hj; simp [quoteFields, get?_cons]) (by subst hj; simp [quoteFields, get?_cons]) place
  simp only [planQuote, o, ok_bind, field?, fieldOr, a, b, pure_ok, q]

theorem part_ok {home : String} {q : Rat} (h : Part.fits home q) (place : String) :
    part home (partDoc home q) place = .ok q := by
  simp only [Part.fits, Option.any_eq_true] at h
  obtain ⟨u, hu, h⟩ := h
  simp only [part, partDoc, decimals, hu, Option.getD_some, pure_ok, ok_bind]
  have : parsed "not-a-number" parseRate? (.str (formatRate (inSmallest u 0 q))) place =
      .ok (inSmallest u 0 q) := by
    simp [parsed, text, parseRate_format _ h, bind, Except.bind, pure, Except.pure]
  simp only [this, ok_bind, inSmallest_back]

theorem planBank_ok {p : Plan} (h : Bank.fits p.home p.bank) (hc : Part.fits p.home p.costBefore)
    (he : Part.fits p.home p.earnedBefore) (place : String) :
    planBank p.home (planBankDoc p) place = .ok (p.bank, p.costBefore, p.earnedBefore) := by
  generalize hj : planBankDoc p = j
  have o : only (bankNames ++ ["costBefore", "earnedBefore"]) j place = .ok () := by
    subst hj; simp [planBankDoc, bankFields, bankNames, only, pure_ok]
  have a : get? j "costBefore" = some (partDoc p.home p.costBefore) := by
    subst hj; simp [planBankDoc, bankFields, get?_cons]
  have b : get? j "earnedBefore" = some (partDoc p.home p.earnedBefore) := by
    subst hj; simp [planBankDoc, bankFields, get?_cons]
  have k := bank_ok (j := j) h (by subst hj; simp [planBankDoc, bankFields, get?_cons])
    (by subst hj; simp [planBankDoc, bankFields, get?_cons])
    (by subst hj; simp [planBankDoc, bankFields, get?_cons])
    (by subst hj; simp [planBankDoc, bankFields, get?_cons]) place
  simp only [planBank, o, ok_bind, k, fieldOr_ok a (by simp [partDoc]) (part_ok hc),
    fieldOr_ok b (by simp [partDoc]) (part_ok he), pure_ok]

theorem taxYear_ok {home : String} {t : TaxYear} (valid : t.valid) (h : TaxYear.fits home t)
    (place : String) : taxYear home (taxYearDoc home t) place = .ok t := by
  simp only [TaxYear.fits, Option.any_eq_true, Bool.and_eq_true, List.all_eq_true] at h
  obtain ⟨u, hu, before, bands⟩ := h
  have one : ∀ b ∈ t.bands, ∀ place, band home (bandDoc home b) place = .ok b := by
    intro b hb place
    generalize hj : bandDoc home b = j
    have o : only ["above", "percent"] j place = .ok () := by subst hj; simp [bandDoc, only, pure_ok]
    have a : get? j "above" = some (.str (formatAmount u b.above)) := by
      subst hj; simp [bandDoc, get?_cons, amountDoc, hu]
    have c : get? j "percent" = some (percentDoc b.share) := by subst hj; simp [bandDoc, get?_cons]
    simp only [band, o, ok_bind, decimals, hu, pure_ok, field_ok a (amount_ok (bands b hb).1),
      field_ok c (percent_ok (bands b hb).2)]
  have all := fun place => list_ok (band home) (bandDoc home) place t.bands one
  generalize hj : taxYearDoc home t = j
  have o : only ["month", "day", "before", "bands"] j place = .ok () := by
    subst hj; simp [taxYearDoc, only, pure_ok]
  have a : get? j "month" = some (natDoc t.month) := by subst hj; simp [taxYearDoc, get?_cons]
  have b : get? j "day" = some (natDoc t.day) := by subst hj; simp [taxYearDoc, get?_cons]
  have c : get? j "before" = some (.str (formatAmount u t.before)) := by
    subst hj; simp [taxYearDoc, get?_cons, amountDoc, hu]
  have d : get? j "bands" = some (.arr (t.bands.map (bandDoc home))) := by
    subst hj; simp [taxYearDoc, get?_cons]
  simp only [taxYear, o, ok_bind, decimals, hu, pure_ok, fieldOr_ok a (by simp [natDoc]) (nat_ok _),
    fieldOr_ok b (by simp [natDoc]) (nat_ok _), fieldOr_ok c (by simp) (amount_ok before),
    fieldOr_ok d (by simp) all]
  show (if t.valid then _ else _) = _
  rw [valid]; rfl

theorem plan_ok {p : Plan} (valid : p.valid) (fits : Plan.fits p) (place : String) :
    plan (planDoc p) place = .ok p := by
  have whole : (p.valid && Plan.fits p) = true := by simp [valid, fits]
  simp only [Plan.fits, Bool.and_eq_true, Option.any_eq_true, List.all_eq_true,
    decide_eq_true_eq] at fits
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨u, hu, opening, floor⟩, start⟩, stop⟩, accounts⟩, quotes⟩, rules⟩, bank_⟩, cost⟩,
    earned⟩, taxes⟩, tree_⟩, deep⟩ := fits
  simp only [Plan.valid, Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at valid
  obtain ⟨⟨⟨⟨⟨⟨⟨days, least, choices, currencies⟩, used⟩, rates⟩, _⟩, _⟩, taxValid⟩, treeValid⟩ := valid
  generalize hj : planDoc p = j
  have o : only ["start", "stop", "home", "opening", "accounts", "floor", "bank", "taxYear",
      "quotes", "rules", "tree"] j place = .ok () := by subst hj; simp [planDoc, only, pure_ok]
  have a : get? j "start" = some (dayDoc p.start) := by subst hj; simp [planDoc, get?_cons]
  have b : get? j "stop" = some (dayDoc p.stop) := by subst hj; simp [planDoc, get?_cons]
  have c : get? j "home" = some (.str p.home) := by subst hj; simp [planDoc, get?_cons]
  have d : get? j "opening" = some (.str (formatAmount u p.opening)) := by
    subst hj; simp [planDoc, get?_cons, hu]
  have e : get? j "floor" = some (.str (formatAmount u p.floor.toNat)) := by
    subst hj; simp [planDoc, get?_cons, amountDoc, hu]
  have f : get? j "accounts" = some (.arr (p.accounts.map fun m =>
      .obj [("amount", amountDoc m.currency m.amount), ("currency", .str m.currency)])) := by
    subst hj; simp [planDoc, get?_cons]
  have g : get? j "quotes" = some (.arr (p.quotes.map fun q => .obj (quoteFields p.home q))) := by
    subst hj; simp [planDoc, get?_cons]
  have r : get? j "rules" = some (.arr (p.rules.map fun r => .obj (ruleFields p.home r))) := by
    subst hj; simp [planDoc, get?_cons]
  have k : get? j "bank" = some (planBankDoc p) := by subst hj; simp [planDoc, get?_cons]
  have y : get? j "taxYear" = some (taxYearDoc p.home p.taxYear) := by
    subst hj; simp [planDoc, get?_cons]
  have t : get? j "tree" = some (treeDoc p.home p.tree) := by subst hj; simp [planDoc, get?_cons]
  have hf := fun place => list_ok (account p.home) _ place p.accounts
    (fun m hm => account_ok (accounts m hm))
  have hg := fun place => list_ok (planQuote p.home) _ place p.quotes
    (fun q hq => planQuote_ok (rates q hq) (quotes q hq))
  have hr := fun place => list_ok (rule p.home p.start p.stop []) _ place p.rules
    (fun r hr place => rule_ok (rules r hr) (.inl ⟨rfl, rfl⟩) place)
  have ht := tree_ok p.tree maxDepth
    { home := p.home, known := p.home :: p.quotes.map (·.currency), stop := p.stop, since := p.start,
      loans := [] } deep treeValid tree_
  have hd : ∀ place, parsed "not-money" (parseSigned? u) (.str (formatAmount u p.opening)) place =
      .ok p.opening := by
    intro place
    simp [parsed, text, parseSigned_format u p.opening opening, ok_bind, pure_ok]
  have order : ¬ p.stop < p.start := by arith
  have least' : ¬ p.floor.toNat < 1 := by arith
  have back : ((p.floor.toNat : Nat) : Int) = p.floor := Int.toNat_of_nonneg (by arith)
  have found : (p.accounts.zipIdx.find? fun (m, _) =>
      !(decide (m.currency ∈ p.home :: p.quotes.map (·.currency)))) = none := by
    rw [List.find?_eq_none]
    rintro ⟨m, n⟩ mem
    have := used m (List.fst_mem_of_mem_zipIdx mem)
    simp only [this, decide_true, Bool.not_true, Bool.false_eq_true, not_false_eq_true]
  simp only [plan, o, ok_bind, field_ok a (day_ok start), field_ok b (day_ok stop), order, ite_false,
    field_ok c (text_ok _), decimals, hu, pure_ok, fieldOr_ok g (by simp) hg, currencies,
    decide_true, Bool.not_true, Bool.false_eq_true, fieldOr_ok f (by simp) hf, found,
    fieldOr_ok e (by simp) (amount_ok floor), least', field_ok d hd,
    fieldOr_ok k (by simp [planBankDoc]) (planBank_ok bank_ cost earned),
    fieldOr_ok y (by simp [taxYearDoc]) (taxYear_ok taxValid taxes), fieldOr_ok r (by simp) hr,
    field_ok t ht, choices, back, whole, ite_true]

theorem saved_ok {s : Saved} (valid : s.plan.valid) (fits : Saved.fits s) :
    saved [] (savedDoc s) = .ok s := by
  have whole : (s.plan.valid && Saved.fits s) = true := by simp [valid, fits]
  simp only [Saved.fits, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at fits
  obtain ⟨⟨⟨⟨⟨hp, hk⟩, hw⟩, hr⟩, once⟩, ha⟩ := fits
  generalize hj : savedDoc s = j
  have o : only (["rainproof", "name", "plan", "picks", "wishes", "ranges", "alike"] ++ []) j "" =
      .ok () := by
    subst hj; simp [savedDoc, only, pure_ok]
  have a : get? j "rainproof" = some (natDoc version) := by subst hj; simp [savedDoc, get?_cons]
  have b : get? j "name" = some (.str s.name) := by subst hj; simp [savedDoc, get?_cons]
  have c : get? j "plan" = some (planDoc s.plan) := by subst hj; simp [savedDoc, get?_cons]
  have d : get? j "picks" = some (.arr (s.picks.map pickDoc)) := by
    subst hj; simp [savedDoc, get?_cons]
  have e : get? j "wishes" = some (.arr (s.wishes.map (wishDoc s.plan.home))) := by
    subst hj; simp [savedDoc, get?_cons]
  have f : get? j "ranges" = some (.arr (s.ranges.map (rangeDoc s.plan.home))) := by
    subst hj; simp [savedDoc, get?_cons]
  have g : get? j "alike" = some (.arr (s.alike.map fun group => .arr (group.map natDoc))) := by
    subst hj; simp [savedDoc, get?_cons]
  have he := fun place => list_ok (wish s.plan) (wishDoc s.plan.home) place s.wishes
    (fun w mem => wish_ok (hw w mem).1 (hw w mem).2)
  have hf := fun place => list_ok (range s.plan) (rangeDoc s.plan.home) place s.ranges
    (fun r mem => range_ok (hr r mem))
  simp only [saved, o, ok_bind, fieldOr_ok a (by simp [natDoc]) (nat_ok _), version,
    show ¬ ((3 : Nat) = 0 ∨ 3 < 3) by decide, ite_false, fieldOr_ok b (by simp) (text_ok _),
    field_ok c (plan_ok valid hp), fieldOr_ok d (by simp) (picks_ok hk), fieldOr_ok e (by simp) he,
    fieldOr_ok f (by simp) hf, fieldOr_ok g (by simp) (alike_ok ha), once, decide_true, Bool.not_true, Bool.false_eq_true, whole, ite_true, pure_ok]

/-- Whatever the reader accepts is a valid plan that can be written again. -/
theorem saved_fits {more : List String} {j : Doc} {s : Saved} (h : saved more j = .ok s) :
    s.plan.valid ∧ Saved.fits s := by
  simp only [saved, bind, Except.bind] at h
  repeat' (split at h <;> try contradiction)
  all_goals
    simp only [pure, Except.pure, Except.ok.injEq] at h
    subst h
    simp_all

end File

/-- **Check 10, for every plan.** A valid plan that can be written is read back exactly: every
amount, date, name, rule, wish and range, and which choices look alike. -/
theorem decode_encode (s : Saved) (valid : s.plan.valid) (fits : File.Saved.fits s) :
    decode (encode s) = .ok s := by
  simp only [decode, encode, Doc.parse_print, File.ok_bind, File.saved_ok valid fits]

theorem File.decode_ok {file : String} {s : Saved} (h : decode file = .ok s) :
    s.plan.valid ∧ File.Saved.fits s := by
  simp only [decode, bind, Except.bind] at h
  split at h
  · contradiction
  · exact File.saved_fits h

/-- **Check 10, for every file.** If a file can be opened, then saving what it holds and opening
that again gives the same. -/
theorem decode_again (file : String) (s : Saved) (h : decode file = .ok s) :
    decode (encode s) = .ok s :=
  decode_encode s (File.decode_ok h).1 (File.decode_ok h).2

/-- **Opening a file checks what these answers rest on.** The plan is valid, no way through it meets two choices
that look alike, and a pick at one choice is there at every choice that looks like it. -/
theorem decode_fits (file : String) (s : Saved) (h : decode file = .ok s) :
    s.plan.valid ∧ s.plan.tree.NeverTwice s.looks ∧
      ∀ id, s.picks.lookup (s.looks id) = s.picks.lookup id := by
  have ⟨valid, fits⟩ := File.decode_ok h
  simp only [File.Saved.fits, Bool.and_eq_true] at fits
  refine ⟨valid, ?_, File.picks_alike fits.2⟩
  have once := fits.2
  simp only [File.alikeFit, Bool.and_eq_true, decide_eq_true_eq] at once
  exact once.2

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Plain.lean -/

section

/-!
# What a branch means without a bank and without tax bands

Overdrafts, interest and tax bands came later than the rest. This is what a branch meant before them. The
theorems `plain_low` and `plain_final` say that it still means the same if it uses none of them.
-/

namespace Rainproof

/-- Available money after `n` whole days, as it was before overdrafts, interest and tax bands. -/
def Branch.simple (b : Branch) : Nat → Cents
  | 0 => b.begin
  | n + 1 =>
    let d := b.start + n
    afterOut 0 (b.simple n) (sumOn (·.out) b.flows d) (sumOn (·.late) b.flows d) +
      sumOn (·.in_) b.flows d

/-- Available money at its lowest point on day `d`, as it was before them. -/
def Branch.simpleLow (b : Branch) (d : Day) : Cents :=
  afterOut 0 (b.simple (d - b.start).toNat) (sumOn (·.out) b.flows d) (sumOn (·.late) b.flows d)

/-- No overdraft and no interest. -/
def Bank.none : Bank :=
  { overdraft := 0, overdraftYearly := 0, savingsAbove := 0, savingsYearly := 0 }

/-- The branch uses no overdraft, no interest and no tax bands. -/
structure Branch.Plain (b : Branch) : Prop where
  bank : ∀ d, b.bankOn d = Bank.none
  cost : b.costBefore = 0
  earned : b.earnedBefore = 0
  taxed : ∀ d, sumOn (·.taxed) b.flows d = 0

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Timeline.lean -/

section

/-!
# The timeline is right

Going once through the flows of a branch, in order of date, finds the same money as going through it
day by day.
-/

namespace Rainproof

/-! ## Merging keeps the sum of every day, and the order -/

theorem sumOn_nil (part : Flow → Nat) (d : Day) : sumOn part [] d = 0 := rfl

theorem sumOn_cons (part : Flow → Nat) (f : Flow) (fs : List Flow) (d : Day) :
    sumOn part (f :: fs) d = (if f.day = d then part f else 0) + sumOn part fs d := by
  simp [sumOn]

theorem sumOn_append (part : Flow → Nat) (fs gs : List Flow) (d : Day) :
    sumOn part (fs ++ gs) d = sumOn part fs d + sumOn part gs d := by
  simp [sumOn]

/-- A part of a flow that adds up when two flows are joined. -/
def Additive (part : Flow → Nat) : Prop := ∀ x y, part (x.join y) = part x + part y

theorem additive_out : Additive (·.out) := fun _ _ => rfl
theorem additive_in : Additive (·.in_) := fun _ _ => rfl
theorem additive_late : Additive (·.late) := fun _ _ => rfl
theorem additive_taxed : Additive (·.taxed) := fun _ _ => rfl

theorem sumOn_mergeAt {part : Flow → Nat} (h : Additive part) (x : Flow) (xs : List Flow)
    (rest : List Flow → List Flow) (d : Day)
    (hr : ∀ ys, sumOn part (rest ys) d = sumOn part xs d + sumOn part ys d) (ys : List Flow) :
    sumOn part (mergeAt x rest ys) d = sumOn part (x :: xs) d + sumOn part ys d := by
  induction ys with
  | nil => simp [mergeAt, sumOn_cons, hr]; omega
  | cons y ys ih =>
    simp only [mergeAt]
    split
    · simp only [sumOn_cons, hr]; omega
    · split
      · rename_i e
        have day : (x.join y).day = x.day := rfl
        simp only [sumOn_cons, hr, h x y, day, ← e]
        split <;> omega
      · simp only [sumOn_cons, ih]; omega

theorem sumOn_merge {part : Flow → Nat} (h : Additive part) (xs ys : List Flow) (d : Day) :
    sumOn part (merge xs ys) d = sumOn part xs d + sumOn part ys d := by
  induction xs generalizing ys with
  | nil => simp [merge, sumOn_nil]
  | cons x xs ih => exact sumOn_mergeAt h x xs _ d ih ys

/-- Whatever holds for the day of every flow holds after merging. -/
theorem days_mergeAt (P : Day → Prop) (x : Flow) (rest : List Flow → List Flow) (hx : P x.day)
    (hr : ∀ ys, (∀ f ∈ ys, P f.day) → ∀ f ∈ rest ys, P f.day) (ys : List Flow)
    (hy : ∀ f ∈ ys, P f.day) : ∀ f ∈ mergeAt x rest ys, P f.day := by
  induction ys with
  | nil => simpa [mergeAt, hx] using hr [] (by simp)
  | cons y ys ih =>
    have hy' : ∀ f ∈ ys, P f.day := fun f hf => hy f (by simp [hf])
    simp only [mergeAt]
    split
    · simpa [hx] using hr _ hy
    · split
      · simpa [Flow.join, hx] using hr _ hy'
      · simpa [hy y (by simp)] using ih hy'

theorem days_merge (P : Day → Prop) (xs ys : List Flow) (hx : ∀ f ∈ xs, P f.day)
    (hy : ∀ f ∈ ys, P f.day) : ∀ f ∈ merge xs ys, P f.day := by
  induction xs generalizing ys with
  | nil => simpa [merge] using hy
  | cons x xs ih =>
    exact days_mergeAt P x _ (hx x (by simp)) (fun ys => ih ys fun f hf => hx f (by simp [hf])) ys hy

/-- In order of date, with one flow a day. -/
def InOrder (line : List Flow) : Prop := line.Pairwise fun f g => f.day < g.day

theorem inOrder_mergeAt (x : Flow) (xs : List Flow) (hx : InOrder (x :: xs))
    (hr : ∀ ys, InOrder ys → InOrder (merge xs ys)) (ys : List Flow) (hy : InOrder ys) :
    InOrder (mergeAt x (merge xs) ys) := by
  have after : ∀ f ∈ xs, x.day < f.day := (List.pairwise_cons.mp hx).1
  induction ys with
  | nil =>
    simp only [mergeAt]
    exact List.pairwise_cons.mpr ⟨days_merge (x.day < ·) xs [] after (by simp), hr [] hy⟩
  | cons y ys ih =>
    have ⟨afterY, hy'⟩ := List.pairwise_cons.mp hy
    simp only [mergeAt]
    split
    · rename_i lt
      refine List.pairwise_cons.mpr ⟨days_merge (x.day < ·) xs _ after ?_, hr _ hy⟩
      intro f hf
      rcases List.mem_cons.mp hf with rfl | hf
      · exact lt
      · have := afterY f hf
        arith
    · split
      · rename_i e
        refine List.pairwise_cons.mpr ⟨days_merge (x.day < ·) xs _ after ?_, hr _ hy'⟩
        intro f hf
        have := afterY f hf
        arith
      · refine List.pairwise_cons.mpr ⟨days_mergeAt (y.day < ·) x _ (by arith) ?_ ys afterY, ih hy'⟩
        intro zs hz
        exact days_merge (y.day < ·) xs zs (fun f hf => by have := after f hf; arith) hz

theorem inOrder_merge (xs ys : List Flow) (hx : InOrder xs) (hy : InOrder ys) :
    InOrder (merge xs ys) := by
  induction xs generalizing ys with
  | nil => simpa [merge] using hy
  | cons x xs ih =>
    exact inOrder_mergeAt x xs hx (fun ys => ih ys (List.pairwise_cons.mp hx).2) ys hy

theorem inOrder_inOrder (fs : List Flow) : InOrder (inOrder fs) := by
  induction fs with
  | nil => exact List.Pairwise.nil
  | cons f fs ih => exact inOrder_merge [f] _ (by simp [InOrder]) ih

theorem days_inOrder (P : Day → Prop) (fs : List Flow) (h : ∀ f ∈ fs, P f.day) :
    ∀ f ∈ inOrder fs, P f.day := by
  induction fs with
  | nil => simp [inOrder]
  | cons f fs ih =>
    exact days_merge P [f] _ (by simpa using h f (by simp)) (ih fun g hg => h g (by simp [hg]))

theorem sumOn_inOrder {part : Flow → Nat} (h : Additive part) (fs : List Flow) (d : Day) :
    sumOn part (inOrder fs) d = sumOn part fs d := by
  induction fs with
  | nil => rfl
  | cons f fs ih =>
    show sumOn part (merge [f] (inOrder fs)) d = _
    rw [sumOn_merge h, ih, ← sumOn_append]
    rfl

theorem sumOn_filter (part : Flow → Nat) (keep : Flow → Bool) (fs : List Flow) (d : Day)
    (h : ∀ f, f.day = d → keep f) : sumOn part (fs.filter keep) d = sumOn part fs d := by
  induction fs with
  | nil => rfl
  | cons f fs ih =>
    rw [List.filter_cons]
    split
    · simp only [sumOn_cons, ih]
    · rename_i no
      have : f.day ≠ d := fun e => no (h f e)
      simp [sumOn_cons, ih, this]

/-! ## Any flows, day by day

A branch comes down to a run: its first and last day, the money it starts with, its flows and its bank. So
does every bound for a branch. What a run means is what a branch means, in `Rainproof/Semantics.lean`. -/

/-- What is left of the income of a day that the tax bands apply to. -/
def Run.keptOn (r : Run) (d : Day) : Nat :=
  r.taxYear.kept (sumOn (·.taxed) r.incomes d) (r.taxYear.earned r.start r.incomes d)

def Run.balanceLow (r : Run) (was : Standing) (d : Day) : Cents :=
  afterOut (r.bankOn d).overdraft was.balance
    (sumOn (·.out) r.flows d + if r.posts d then was.cost.ceil.toNat else 0) (sumOn (·.late) r.flows d)

/-- Where the money stands after `n` whole days. -/
def Run.after (r : Run) : Nat → Standing
  | 0 => r.begin
  | n + 1 =>
    let d := r.start + n
    let was := r.after n
    let bank := r.bankOn d
    let balance := r.balanceLow was d + sumOn (·.in_) r.flows d + r.keptOn d +
      if r.posts d then was.earned.floor.toNat else 0
    { balance
      cost := (if r.posts d then 0 else was.cost) +
        ((-balance).toNat : Rat) * (bank.overdraftYearly / 365)
      earned := (if r.posts d then 0 else was.earned) +
        ((balance - bank.savingsAbove).toNat : Rat) * (bank.savingsYearly / 365) }

/-- The balance at its lowest point on a day. -/
def Run.lowBalance (r : Run) (d : Day) : Cents := r.balanceLow (r.after (d - r.start).toNat) d

/-- What counts on a day: available money, or only the user's own. -/
def Run.low (r : Run) (own : Bool) (d : Day) : Cents := r.lowBalance d + (r.bankOn d).room own

/-- A line holds what a run moves from the day after `k` whole days to its last day, and it leaves out only
days on which nothing happens. -/
structure Fits (r : Run) (k : Nat) (line : List Flow) : Prop where
  order : InOrder line
  inside : ∀ f ∈ line, r.start + k ≤ f.day ∧ f.day ≤ r.stop
  out : ∀ d, r.start + k ≤ d → d ≤ r.stop → sumOn (·.out) line d = sumOn (·.out) r.flows d
  in_ : ∀ d, r.start + k ≤ d → d ≤ r.stop →
    sumOn (·.in_) line d = sumOn (·.in_) r.flows d + r.keptOn d
  late : ∀ d, r.start + k ≤ d → d ≤ r.stop → sumOn (·.late) line d = sumOn (·.late) r.flows d
  calm : ∀ d, r.start + k ≤ d → d ≤ r.stop → (∀ f ∈ line, f.day ≠ d) →
    r.posts d = false ∧ (r.start < d → r.bankOn d = r.bankOn (d - 1))
  first : r.start + k ≤ r.stop → ∃ f fs, line = f :: fs ∧ f.day = r.start + k

/-! ### The line of a run -/

private def lineOf (keep : Flow → Bool) (last : List Flow) (groups : List (List Flow)) :
    List Flow :=
  groups.foldr (fun fs line => merge (inOrder (fs.filter keep)) line) last

private theorem sumOn_lineOf {part : Flow → Nat} (h : Additive part)
    (keep : Flow → Bool) (last : List Flow) (d : Day) (hk : ∀ f, f.day = d → keep f)
    (hl : sumOn part last d = 0) (groups : List (List Flow)) :
    sumOn part (lineOf keep last groups) d = sumOn part groups.flatten d := by
  induction groups with
  | nil => simpa [lineOf, sumOn_nil] using hl
  | cons fs groups ih =>
    show sumOn part (merge _ (lineOf keep last groups)) d = _
    rw [sumOn_merge h, sumOn_inOrder h, sumOn_filter part keep _ d hk, ih, List.flatten_cons,
      sumOn_append]

private theorem inOrder_lineOf (keep : Flow → Bool) (last : List Flow)
    (hl : InOrder last) (groups : List (List Flow)) : InOrder (lineOf keep last groups) := by
  induction groups with
  | nil => exact hl
  | cons fs groups ih => exact inOrder_merge _ _ (inOrder_inOrder _) ih

private theorem days_lineOf (P : Day → Prop) (keep : Flow → Bool) (last : List Flow)
    (hk : ∀ f, keep f → P f.day) (hl : ∀ f ∈ last, P f.day) (groups : List (List Flow)) :
    ∀ f ∈ lineOf keep last groups, P f.day := by
  induction groups with
  | nil => exact hl
  | cons fs groups ih =>
    refine days_merge P _ _ (days_inOrder P _ ?_) ih
    intro f hf
    exact hk f (List.mem_filter.mp hf).2

/-- Some flow of the list is on this day. -/
private def On (d : Day) (fs : List Flow) : Prop := ∃ f ∈ fs, f.day = d

private theorem on_cons {d : Day} {f : Flow} {fs : List Flow} : On d (f :: fs) ↔ f.day = d ∨ On d fs := by
  simp [On]

private theorem on_mergeAt (d : Day) (x : Flow) (rest : List Flow → List Flow) (xs : List Flow)
    (hr : ∀ ys, On d xs ∨ On d ys → On d (rest ys)) :
    ∀ ys, On d (x :: xs) ∨ On d ys → On d (mergeAt x rest ys)
  | [], h => by
    simp only [mergeAt, on_cons] at *
    rcases h with (h | h) | h
    · exact .inl h
    · exact .inr (hr _ (.inl h))
    · exact .inr (hr _ (.inr h))
  | y :: ys, h => by
    have ih := on_mergeAt d x rest xs hr ys
    simp only [mergeAt]
    split
    · rw [on_cons] at h ⊢
      rcases h with (h | h) | h
      · exact .inl h
      · exact .inr (hr _ (.inl h))
      · exact .inr (hr _ (.inr h))
    · split
      · rename_i same
        simp only [on_cons] at h ⊢
        rcases h with (h | h) | h | h
        · exact .inl h
        · exact .inr (hr _ (.inl h))
        · exact .inl (same.trans h)
        · exact .inr (hr _ (.inr h))
      · simp only [on_cons] at h ih ⊢
        rcases h with h | h | h
        · exact .inr (ih (.inl h))
        · exact .inl h
        · exact .inr (ih (.inr h))

private theorem on_merge (d : Day) : ∀ xs ys : List Flow, On d xs ∨ On d ys → On d (merge xs ys)
  | [], ys, h => by
    rcases h with ⟨_, h, _⟩ | h
    · simp at h
    · exact h
  | x :: xs, ys, h => on_mergeAt d x (merge xs) xs (on_merge d xs) ys h

private theorem on_inOrder (d : Day) : ∀ fs : List Flow, On d fs → On d (inOrder fs)
  | [], h => h
  | f :: fs, h => by
    refine on_merge d [f] (inOrder fs) ?_
    rcases on_cons.mp h with h | h
    · exact .inl (on_cons.mpr (.inl h))
    · exact .inr (on_inOrder d fs h)

private theorem on_lineOf (d : Day) (keep : Flow → Bool) (hk : ∀ f, f.day = d → keep f)
    (last : List Flow) : (groups : List (List Flow)) → (∃ fs ∈ groups, On d fs) →
      On d (lineOf keep last groups)
  | [], h => by simp at h
  | gs :: groups, h => by
    refine on_merge d _ (lineOf keep last groups) ?_
    obtain ⟨fs, hfs, f, hf, day⟩ := h
    rcases List.mem_cons.mp hfs with rfl | hfs
    · exact .inl (on_inOrder d _ ⟨f, List.mem_filter.mpr ⟨hf, hk f day⟩, day⟩)
    · exact .inr (on_lineOf d keep hk last groups ⟨fs, hfs, f, hf, day⟩)

private theorem sumOn_none (part : Flow → Nat) (line : List Flow) (d : Day)
    (h : ∀ f ∈ line, f.day ≠ d) : sumOn part line d = 0 := by
  induction line with
  | nil => rfl
  | cons f fs ih => simp [sumOn_cons, h f (by simp), ih fun g hg => h g (by simp [hg])]

private theorem sumOn_zero (part : Flow → Nat) (line : List Flow) (d : Day)
    (h : ∀ f ∈ line, part f = 0) : sumOn part line d = 0 := by
  induction line with
  | nil => rfl
  | cons f fs ih => simp [sumOn_cons, h f (by simp), ih fun g hg => h g (by simp [hg])]

/-- In a list with one flow a day, changing each flow changes the sum of each day. -/
private theorem sumOn_map_in (g : Day → Nat → Nat) (zero : ∀ d, g d 0 = 0) (d : Day) :
    (line : List Flow) → InOrder line →
      sumOn (·.in_) (line.map fun f => { Flow.nothing f.day with in_ := g f.day f.taxed }) d =
        g d (sumOn (·.taxed) line d)
  | [], _ => by simp [sumOn_nil, zero]
  | f :: fs, h => by
    have ⟨after, order⟩ := List.pairwise_cons.mp h
    rw [List.map_cons, sumOn_cons, sumOn_cons, sumOn_map_in g zero d fs order]
    simp only [Flow.nothing]
    by_cases e : f.day = d
    · have rest : sumOn (·.taxed) fs d = 0 := sumOn_none _ fs d fun x hx => by
        have := after x hx
        arith
      simp [e, rest, zero]
    · simp [e]

theorem TaxYear.kept_zero (t : TaxYear) (earned : Nat) : t.kept 0 earned = 0 := by
  simp [TaxYear.kept]

theorem Run.sum_afterTax (r : Run) (d : Day) : sumOn (·.in_) r.afterTax d = r.keptOn d := by
  have := sumOn_map_in (fun d x => r.taxYear.kept x (r.taxYear.earned r.start r.incomes d))
    (fun d => TaxYear.kept_zero _ _) d (inOrder r.incomes) (inOrder_inOrder _)
  rw [sumOn_inOrder additive_taxed] at this
  exact this

theorem inForce_quiet {α : Type} (changes : List (Day × α)) (usual : α) (d : Day)
    (h : ∀ c ∈ changes, c.1 ≠ d) : inForce changes usual d = inForce changes usual (d - 1) := by
  have : changes.filter (fun c => decide (c.1 ≤ d)) = changes.filter (fun c => decide (c.1 ≤ d - 1)) := by
    apply List.filter_congr
    intro c hc
    have := h c hc
    simp only [decide_eq_decide]
    arith
  simp only [inForce, this]

/-- If a run has a first day, its line starts there. -/
theorem Run.line_head (b : Run) (h : b.start ≤ b.stop) :
    ∃ f fs, b.line = f :: fs ∧ f.day = b.start := by
  have key : ∀ groups : List (List Flow), ∀ keep : Flow → Bool, (∀ f, keep f → b.start ≤ f.day) →
      ∃ f fs, lineOf keep [Flow.nothing b.start] groups = f :: fs ∧ f.day = b.start := by
    intro groups keep hk
    induction groups with
    | nil => exact ⟨_, _, rfl, rfl⟩
    | cons gs groups ih =>
      obtain ⟨g, gs', eq, day⟩ := ih
      show ∃ f fs, merge (inOrder (gs.filter keep)) (lineOf keep _ groups) = f :: fs ∧ _
      rw [eq]
      have after := days_inOrder (b.start ≤ ·) _ fun f hf =>
        hk f ((List.mem_filter (as := gs)).mp hf).2
      match hx : inOrder (gs.filter keep) with
      | [] => exact ⟨g, gs', rfl, day⟩
      | x :: xs =>
        have : b.start ≤ x.day := after x (by simp [hx])
        simp only [merge, mergeAt]
        split
        · arith
        · split
          · exact ⟨_, _, rfl, by simp only [Flow.join]; arith⟩
          · exact ⟨_, _, rfl, day⟩
  have here : ([Flow.nothing b.start] : List Flow).filter
      (fun f => decide (b.start ≤ f.day) && decide (f.day ≤ b.stop)) = [Flow.nothing b.start] := by
    simp [Flow.nothing, h]
  show ∃ f fs, lineOf _ (List.filter _ _) _ = f :: fs ∧ _
  rw [here]
  refine key _ _ ?_
  intro f hf
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hf
  exact hf.1

theorem Run.fits (r : Run) : Fits r 0 r.line := by
  have zero : ∀ (part : Flow → Nat) (keep : Flow → Bool) (d : Day),
      part (Flow.nothing r.start) = 0 → sumOn part ([Flow.nothing r.start].filter keep) d = 0 := by
    intro part keep d h
    exact sumOn_zero _ _ _ fun f hf => by
      rw [List.mem_singleton.mp (List.mem_filter.mp hf).1]; exact h
  have keep : ∀ d, r.start + ((0 : Nat) : Int) ≤ d → d ≤ r.stop → ∀ f : Flow, f.day = d →
      (decide (r.start ≤ f.day) && decide (f.day ≤ r.stop)) = true := by
    intro d h₁ h₂ f hf
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    arith
  have marks : ∀ part : Flow → Nat, (∀ d, part (Flow.nothing d) = 0) → ∀ d, sumOn part r.marks d = 0 := by
    intro part h d
    refine sumOn_zero _ _ _ fun f hf => ?_
    simp only [Run.marks, List.mem_append, List.mem_map] at hf
    rcases hf with hf | ⟨c, _, rfl⟩
    · split at hf
      · obtain ⟨e, _, rfl⟩ := List.mem_map.mp hf; exact h e
      · simp at hf
    · exact h _
  have all : ∀ {part : Flow → Nat}, Additive part → (∀ d, part (Flow.nothing d) = 0) →
      ∀ d, r.start + ((0 : Nat) : Int) ≤ d → d ≤ r.stop →
        sumOn part r.line d = sumOn part r.flows d + sumOn part r.afterTax d := by
    intro part add h d h₁ h₂
    refine (sumOn_lineOf add _ _ d (keep d h₁ h₂) (zero _ _ d (h _)) _).trans ?_
    rw [List.flatten_append, sumOn_append]
    simp only [List.flatten_cons, List.flatten_nil, List.append_nil, sumOn_append, marks part h,
      Nat.add_zero]
    rfl
  have tax : ∀ part : Flow → Nat, (∀ d x, part { Flow.nothing d with in_ := x } = 0) →
      ∀ d, sumOn part r.afterTax d = 0 := by
    intro part h d
    refine sumOn_zero _ _ _ fun f hf => ?_
    obtain ⟨g, _, rfl⟩ := List.mem_map.mp hf
    exact h _ _
  have found : ∀ d, r.start + ((0 : Nat) : Int) ≤ d → d ≤ r.stop → On d r.marks → On d r.line := by
    intro d h₁ h₂ h
    exact on_lineOf d _ (keep d h₁ h₂) _ _ ⟨r.marks, by simp, h⟩
  constructor
  · refine inOrder_lineOf _ _ ?_ _
    rw [List.filter_cons]
    split <;> simp [InOrder]
  · refine days_lineOf (fun d => r.start + ((0 : Nat) : Int) ≤ d ∧ d ≤ r.stop) _ _ ?_ ?_ _
    · intro f hf
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hf
      arith
    · intro f hf
      have := (List.mem_filter.mp hf).2
      simp only [Bool.and_eq_true, decide_eq_true_eq] at this
      arith
  · intro d h₁ h₂
    rw [all additive_out (fun _ => rfl) d h₁ h₂, tax _ (fun _ _ => rfl), Nat.add_zero]
  · intro d h₁ h₂
    rw [all additive_in (fun _ => rfl) d h₁ h₂, r.sum_afterTax]
  · intro d h₁ h₂
    rw [all additive_late (fun _ => rfl) d h₁ h₂, tax _ (fun _ _ => rfl), Nat.add_zero]
  · intro d h₁ h₂ none_
    have no : ¬ On d r.marks := fun h => by
      obtain ⟨f, hf, day⟩ := found d h₁ h₂ h
      exact none_ f hf day
    constructor
    · apply Classical.byContradiction
      intro post
      simp only [Run.posts, Bool.not_eq_false, Bool.and_eq_true] at post
      refine no ⟨Flow.nothing d, ?_, rfl⟩
      simp only [Run.marks, post.1, ite_true]
      exact List.mem_append_left _
        (List.mem_map.mpr ⟨d, mem_postings (by arith) h₂ post.2, rfl⟩)
    · intro _
      refine inForce_quiet _ _ d fun c hc e => no ⟨Flow.nothing c.1, ?_, e⟩
      exact List.mem_append_right _ (List.mem_map.mpr ⟨c, hc, rfl⟩)
  · intro h
    rw [Int.natCast_zero, Int.add_zero] at h ⊢
    exact r.line_head h

/-! ## Going through the moments is going through the days -/

theorem afterOut_zero (overdraft : Nat) (money : Cents) : afterOut overdraft money 0 0 = money := by
  simp [afterOut]

theorem afterOut_le (overdraft : Nat) (money : Cents) (out late : Nat) :
    afterOut overdraft money out late ≤ money - out := by
  unfold afterOut
  dsimp only
  split <;> arith

theorem accrue_eq (before : Rat) (amount : Nat) (yearly : Rat) (days : Nat) :
    accrue before amount yearly days = before + ((amount * days : Nat) : Rat) * (yearly / 365) := by
  unfold accrue
  split
  · rename_i h
    rcases h with h | h
    · subst h; grind
    · subst h; simp; grind
  · rfl

theorem accrue_zero (before : Rat) (amount : Nat) (yearly : Rat) :
    accrue before amount yearly 0 = before := by
  rw [accrue_eq]; simp; grind

theorem accrue_succ (before : Rat) (amount : Nat) (yearly : Rat) (days : Nat) :
    accrue before amount yearly (days + 1) =
      accrue before amount yearly days + (amount : Rat) * (yearly / 365) := by
  rw [accrue_eq, accrue_eq, Nat.mul_succ]; simp; grind

theorem Run.lowBalance_eq (r : Run) (k : Nat) :
    r.lowBalance (r.start + k) = r.balanceLow (r.after k) (r.start + k) := by
  have h : (r.start + (k : Int) - r.start).toNat = k := by arith
  simp [Run.lowBalance, h]

/-- What a moment says about a run after `k` days, if the next one is `n` days later. -/
structure Tells (r : Run) (k n : Nat) (m : Moment) : Prop where
  some_ : 1 ≤ n
  within : r.start + k + n ≤ r.stop + 1
  day : m.day = r.start + k
  bank : m.bank = r.bankOn (r.start + k)
  low : r.lowBalance (r.start + k) = m.low (r.after k)
  next : r.after (k + n) = m.next (r.after k)
  quiet : ∀ i : Nat, 0 < i → i < n →
    r.lowBalance (r.start + k + i) = (m.next (r.after k)).balance ∧ r.bankOn (r.start + k + i) = m.bank

private theorem Fits.tells {r : Run} {k : Nat} {f : Flow} {fs : List Flow} (h : Fits r k (f :: fs))
    (day : f.day = r.start + k) {n : Nat}
    (hn : nextDay r.stop fs = r.start + k + n) :
    Tells r k n
      { day := f.day, out := f.out, in_ := f.in_, late := f.late, bank := r.bankOn f.day
        post := r.posts f.day, days := n } := by
  have ⟨after, order⟩ := List.pairwise_cons.mp h.order
  have in_ := h.inside f (by simp)
  have bounds : 1 ≤ n ∧ r.start + k + n ≤ r.stop + 1 := by
    cases fs with
    | nil => simp only [nextDay] at hn; arith
    | cons g gs =>
      simp only [nextDay] at hn
      have := after g (by simp)
      have := h.inside g (by simp)
      arith
  have later : ∀ g ∈ fs, r.start + k + n ≤ g.day := by
    cases fs with
    | nil => simp
    | cons g gs =>
      simp only [nextDay] at hn
      intro x hx
      rcases List.mem_cons.mp hx with rfl | hx
      · arith
      · have := (List.pairwise_cons.mp order).1 x hx
        arith
  have today := Int.le_refl (r.start + (k : Int))
  have within : r.start + (k : Int) ≤ r.stop := by arith
  have now : ∀ part, sumOn part (f :: fs) (r.start + k) = part f := by
    intro part
    have : sumOn part fs (r.start + k) = 0 := sumOn_none _ _ _ fun g hg => by
      have := later g hg
      arith
    simp [sumOn_cons, day, this]
  rw [day]
  let m : Moment :=
    { day := r.start + k, out := f.out, in_ := f.in_, late := f.late, bank := r.bankOn (r.start + k)
      post := r.posts (r.start + k), days := n }
  have low : r.lowBalance (r.start + k) = m.low (r.after k) := by
    rw [r.lowBalance_eq]
    show afterOut _ _ (sumOn (·.out) r.flows _ + _) (sumOn (·.late) r.flows _) = _
    rw [← h.out _ today within, ← h.late _ today within, now, now]
    simp only [Moment.low, m]
  let balance := (m.next (r.after k)).balance
  -- What the days after this one look like.
  have empty : ∀ i : Nat, 0 < i → i < n → ∀ x ∈ f :: fs, x.day ≠ r.start + k + i := by
    intro i h₁ h₂ x hx
    rcases List.mem_cons.mp hx with rfl | hx
    · arith
    · have := later x hx
      arith
  have calm := fun (i : Nat) (h₁ : 0 < i) (h₂ : i < n) =>
    h.calm (r.start + k + i) (by arith) (by arith) (empty i h₁ h₂)
  have bank : ∀ i : Nat, i < n → r.bankOn (r.start + k + i) = r.bankOn (r.start + k) := by
    intro i
    induction i with
    | zero => intro _; simp
    | succ i ih =>
      intro h₂
      have := (calm (i + 1) (by omega) h₂).2 (by arith)
      rw [this, show r.start + (k : Int) + ((i + 1 : Nat) : Int) - 1 = r.start + k + i by arith]
      exact ih (by omega)
  have sums := fun (i : Nat) (h₁ : 0 < i) (h₂ : i < n) (part : Flow → Nat) =>
    sumOn_none part (f :: fs) _ (empty i h₁ h₂)
  have still : ∀ i : Nat, 0 < i → i < n → ∀ was : Standing,
      r.balanceLow was (r.start + k + i) = was.balance := by
    intro i h₁ h₂ was
    show afterOut _ _ (sumOn (·.out) r.flows _ + _) (sumOn (·.late) r.flows _) = _
    rw [← h.out _ (by arith) (by arith), ← h.late _ (by arith) (by arith), sums i h₁ h₂, sums i h₁ h₂,
      (calm i h₁ h₂).1]
    simp [afterOut_zero]
  -- After each of the days, the moment with that many days says where the money stands.
  have stands : ∀ i : Nat, i < n → r.after (k + (i + 1)) = Moment.next { m with days := i + 1 } (r.after k) := by
    intro i
    induction i with
    | zero =>
      intro _
      have bal : (r.after (k + 1)).balance = balance := by
        show r.balanceLow (r.after k) (r.start + k) + ((sumOn (·.in_) r.flows (r.start + k) : Nat) : Int) +
          ((r.keptOn (r.start + k) : Nat) : Int) + _ = _
        rw [← r.lowBalance_eq, low]
        have := h.in_ _ today within
        rw [now] at this
        show _ = m.low (r.after k) + (f.in_ : Int) + _
        simp only [m]
        rw [this]
        arith
      have cost : (r.after (k + 1)).cost = (if r.posts (r.start + k) then 0 else (r.after k).cost) +
        ((-(r.after (k + 1)).balance).toNat : Rat) * ((r.bankOn (r.start + k)).overdraftYearly / 365) := rfl
      have earned : (r.after (k + 1)).earned =
        (if r.posts (r.start + k) then 0 else (r.after k).earned) +
          (((r.after (k + 1)).balance - (r.bankOn (r.start + k)).savingsAbove).toNat : Rat) *
            ((r.bankOn (r.start + k)).savingsYearly / 365) := rfl
      rw [bal] at cost earned
      have whole : r.after (k + 1) = ⟨(r.after (k + 1)).balance, (r.after (k + 1)).cost,
        (r.after (k + 1)).earned⟩ := rfl
      rw [show k + (0 + 1) = k + 1 by omega, whole, bal, cost, earned]
      simp only [Moment.next, accrue_eq, Nat.mul_one, m, Nat.zero_add]
      rfl
    | succ i ih =>
      intro h₂
      have ih := ih (by omega)
      have e : r.start + ((k + (i + 1) : Nat) : Int) = r.start + k + ((i + 1 : Nat) : Int) := by arith
      have bal : (r.after (k + (i + 1) + 1)).balance = balance := by
        show r.balanceLow (r.after (k + (i + 1))) (r.start + ((k + (i + 1) : Nat) : Int)) +
          ((sumOn (·.in_) r.flows (r.start + ((k + (i + 1) : Nat) : Int)) : Nat) : Int) +
          ((r.keptOn (r.start + ((k + (i + 1) : Nat) : Int)) : Nat) : Int) +
          ((if r.posts (r.start + ((k + (i + 1) : Nat) : Int)) then _ else 0 : Nat) : Int) = _
        rw [e, still (i + 1) (by omega) h₂, (calm (i + 1) (by omega) h₂).1]
        have := h.in_ (r.start + k + ((i + 1 : Nat) : Int)) (by arith) (by arith)
        rw [sums (i + 1) (by omega) h₂] at this
        have z₁ : sumOn (·.in_) r.flows (r.start + k + ((i + 1 : Nat) : Int)) = 0 := by omega
        have z₂ : r.keptOn (r.start + k + ((i + 1 : Nat) : Int)) = 0 := by omega
        rw [z₁, z₂, ih]
        simp [Moment.next, Moment.low, balance]
      have cost : (r.after (k + (i + 1) + 1)).cost =
        (if r.posts (r.start + ((k + (i + 1) : Nat) : Int)) then 0 else (r.after (k + (i + 1))).cost) +
          ((-(r.after (k + (i + 1) + 1)).balance).toNat : Rat) *
            ((r.bankOn (r.start + ((k + (i + 1) : Nat) : Int))).overdraftYearly / 365) := rfl
      have earned : (r.after (k + (i + 1) + 1)).earned =
        (if r.posts (r.start + ((k + (i + 1) : Nat) : Int)) then 0 else (r.after (k + (i + 1))).earned) +
          (((r.after (k + (i + 1) + 1)).balance -
            (r.bankOn (r.start + ((k + (i + 1) : Nat) : Int))).savingsAbove).toNat : Rat) *
            ((r.bankOn (r.start + ((k + (i + 1) : Nat) : Int))).savingsYearly / 365) := rfl
      rw [bal, e, (calm (i + 1) (by omega) h₂).1, bank (i + 1) h₂, ih] at cost earned
      have whole : r.after (k + (i + 1) + 1) = ⟨(r.after (k + (i + 1) + 1)).balance,
        (r.after (k + (i + 1) + 1)).cost, (r.after (k + (i + 1) + 1)).earned⟩ := rfl
      rw [show k + (i + 1 + 1) = k + (i + 1) + 1 by omega, whole, bal, cost, earned]
      simp only [Moment.next, accrue_succ _ _ _ (i + 1), m, Bool.false_eq_true, ite_false]
      rfl
  refine ⟨bounds.1, bounds.2, rfl, rfl, low, ?_, ?_⟩
  · have := stands (n - 1) (by omega)
    rw [show n - 1 + 1 = n by omega] at this
    exact this
  · intro i h₁ h₂
    refine ⟨?_, bank i h₂⟩
    have at_ := r.lowBalance_eq (k + i)
    rw [show r.start + ((k + i : Nat) : Int) = r.start + k + i by arith] at at_
    rw [at_, still i h₁ h₂]
    have := stands (i - 1) (by omega)
    rw [show i - 1 + 1 = i by omega] at this
    rw [this]
    rfl

/-- A way to prove something about the moments of a run and the days they cover: there is nothing left, or
the first moment tells about today and the days until the next one. -/
theorem Fits.walk {r : Run} {motive : Nat → List Moment → Prop}
    (done : ∀ k : Nat, r.stop < r.start + k → motive k [])
    (moves : ∀ (k n : Nat) m ms, Tells r k n m →
      (∀ m' ∈ ms.head?, m'.day = r.start + ((k + n : Nat) : Int)) → motive (k + n) ms →
        motive k (m :: ms)) :
    ∀ {k : Nat} (line : List Flow), Fits r k line → motive k (momentsFrom r.bankOn r.posts r.stop line)
  | k, [], h => by
    refine done k ?_
    apply Classical.byContradiction
    intro no
    obtain ⟨f, fs, e, _⟩ := h.first (by arith)
    simp at e
  | k, f :: fs, h => by
    have in_ := h.inside f (by simp)
    obtain ⟨f', fs', e, day⟩ := h.first (by arith)
    simp only [List.cons.injEq] at e
    obtain ⟨rfl, rfl⟩ := e
    have ⟨after, order⟩ := List.pairwise_cons.mp h.order
    generalize hnext : nextDay r.stop fs = next
    have ahead : f.day < next := by
      subst hnext
      cases fs with
      | nil => simp only [nextDay]; arith
      | cons g gs => exact after g (by simp)
    have hn : next = r.start + k + ((next - f.day).toNat : Int) := by arith
    have tells := h.tells day (hnext.trans hn)
    simp only [momentsFrom]
    rw [hnext]
    refine moves k (next - f.day).toNat _ _ tells ?_ ?_
    · cases fs with
      | nil => simp [momentsFrom]
      | cons g gs =>
        simp only [momentsFrom, List.head?_cons, Option.mem_def, Option.some.injEq]
        rintro _ rfl
        show g.day = _
        have : g.day = next := hnext
        arith
    have later : ∀ g ∈ fs, next ≤ g.day := by
      subst hnext
      cases fs with
      | nil => simp
      | cons g gs =>
        intro x hx
        rcases List.mem_cons.mp hx with rfl | hx
        · exact Int.le_refl _
        · exact Int.le_of_lt ((List.pairwise_cons.mp order).1 x hx)
    have e : r.start + ((k + (next - f.day).toNat : Nat) : Int) = next := by arith
    have other : ∀ part d, next ≤ d → sumOn part (f :: fs) d = sumOn part fs d := by
      intro part d hd
      have : f.day ≠ d := by arith
      simp [sumOn_cons, this]
    refine Fits.walk done moves fs ⟨order, ?_, ?_, ?_, ?_, ?_, ?_⟩
    · intro g hg
      rw [e]
      exact ⟨later g hg, (h.inside g (by simp [hg])).2⟩
    · intro d h₁ h₂; rw [e] at h₁; rw [← other _ d h₁]; exact h.out d (by arith) h₂
    · intro d h₁ h₂; rw [e] at h₁; rw [← other _ d h₁]; exact h.in_ d (by arith) h₂
    · intro d h₁ h₂; rw [e] at h₁; rw [← other _ d h₁]; exact h.late d (by arith) h₂
    · intro d h₁ h₂ none_
      rw [e] at h₁
      refine h.calm d (by arith) h₂ fun g hg => ?_
      rcases List.mem_cons.mp hg with rfl | hg
      · arith
      · exact none_ g hg
    · intro h₁
      rw [e] at h₁ ⊢
      cases fs with
      | nil => simp only [nextDay] at hnext; arith
      | cons g gs => exact ⟨g, gs, rfl, hnext⟩

/-- What comes in on the day of a moment does not make the balance lower. -/
theorem Moment.low_le_next (m : Moment) (s : Standing) : m.low s ≤ (m.next s).balance := by
  simp only [Moment.next]; arith

/-- A day of a moment, or a later one that it covers. -/
theorem Tells.days {r : Run} {k n : Nat} {m : Moment} (h : Tells r k n m) (own : Bool) (d : Day)
    (h₁ : r.start + k ≤ d) (h₂ : d < r.start + ((k + n : Nat) : Int)) :
    (d = m.day ∧ r.low own d = m.low (r.after k) + m.bank.room own) ∨
      (m.day < d ∧ r.low own d = (m.next (r.after k)).balance + m.bank.room own) := by
  by_cases e : d = r.start + k
  · refine .inl ⟨e.trans h.day.symm, ?_⟩
    rw [e, Run.low, h.low, h.bank]
  · right
    have := h.quiet (d - (r.start + k)).toNat (by arith) (by arith)
    rw [show r.start + (k : Int) + ((d - (r.start + k)).toNat : Int) = d by arith] at this
    refine ⟨by rw [h.day]; arith, ?_⟩
    rw [Run.low, this.1, this.2]

theorem Run.low_all {r : Run} {k n : Nat} {m : Moment} (h : Tells r k n m) (own : Bool) (d : Day)
    (h₁ : r.start + k ≤ d) (h₂ : d < r.start + ((k + n : Nat) : Int)) :
    m.low (r.after k) + m.bank.room own ≤ r.low own d := by
  have := m.low_le_next (r.after k)
  rcases h.days own d h₁ h₂ with ⟨_, e⟩ | ⟨_, e⟩ <;> rw [e] <;> arith

theorem Tells.today {r : Run} {k n : Nat} {m : Moment} (h : Tells r k n m) (own : Bool) :
    r.low own m.day = m.low (r.after k) + m.bank.room own := by
  rw [h.day, Run.low, h.low, h.bank]

theorem Run.lowOn_eq (r : Run) (room : Nat) (d : Day) (h₁ : r.start ≤ d) (h₂ : d ≤ r.stop) :
    lowOn d room r.moments r.begin = r.low false d := by
  refine Fits.walk (r := r) (motive := fun k ms => ∀ room d, r.start + k ≤ d → d ≤ r.stop →
      lowOn d room ms (r.after k) = r.low false d) ?_ ?_ r.line r.fits room d (by arith) h₂
  · intro k over room d h₁ h₂; arith
  · intro k n m ms tells head ih room d h₁ h₂
    simp only [lowOn]
    by_cases more : d < r.start + ((k + n : Nat) : Int)
    · rcases tells.days false d h₁ more with ⟨e, low⟩ | ⟨lt, low⟩
      · rw [ite_eq_right (by arith), ite_eq_left e.symm, low]; rfl
      · rw [ite_eq_left lt, low]
        cases ms with
        | nil => rfl
        | cons m' ms =>
          have := head m' (by simp)
          simp only [lowOn]
          rw [ite_eq_right (by arith), ite_eq_right (by arith)]; rfl
    · have := tells.day
      have := tells.some_
      rw [ite_eq_left (by arith), ← tells.next]
      exact ih _ d (by arith) h₂

theorem Run.standingAfter_eq (r : Run) (h : r.start ≤ r.stop + 1) :
    standingAfter r.moments r.begin = r.after (r.stop - r.start + 1).toNat := by
  refine Fits.walk (r := r) (motive := fun k ms => r.start + k ≤ r.stop + 1 →
    standingAfter ms (r.after k) = r.after (r.stop - r.start + 1).toNat) ?_ ?_ r.line r.fits (by arith)
  · intro k over hk
    rw [show (r.stop - r.start + 1).toNat = k by arith]
    rfl
  · intro k n m ms tells _ ih _
    simp only [standingAfter]
    rw [← tells.next]
    have := tells.within
    exact ih (by arith)

theorem Run.firstShort_none (r : Run) (floor : Cents) :
    firstShort floor r.moments r.begin = none ↔
      ∀ d, r.start ≤ d → d ≤ r.stop → floor ≤ r.low false d := by
  have := Fits.walk (r := r) (motive := fun k ms => firstShort floor ms (r.after k) = none ↔
    ∀ d, r.start + k ≤ d → d ≤ r.stop → floor ≤ r.low false d) ?_ ?_ r.line r.fits
  · rw [show r.start + ((0 : Nat) : Int) = r.start by arith] at this
    exact this
  · intro k over
    simp only [firstShort, true_iff]
    intro d h₁ h₂; arith
  · intro k n m ms tells _ ih
    have within := tells.within
    have some_ := tells.some_
    have today : r.low false (r.start + k) = m.low (r.after k) + m.bank.overdraft := by
      rw [← tells.day, tells.today]; rfl
    simp only [firstShort]
    split
    · simp only [reduceCtorEq, false_iff]
      intro all
      have := all _ (Int.le_refl _) (by arith)
      arith
    · rename_i enough
      rw [← tells.next, ih]
      constructor
      · intro all d h₁ h₂
        by_cases more : d < r.start + ((k + n : Nat) : Int)
        · have := Run.low_all tells false d h₁ more
          have : m.bank.room false = m.bank.overdraft := rfl
          arith
        · exact all d (by arith) h₂
      · intro all d h₁ h₂
        exact all d (by arith) h₂

/-- What `firstShort` finds is a real day below the floor, with the exact missing amount. -/
theorem Run.firstShort_some (r : Run) (floor : Cents) (d : Day) (s : Cents)
    (found : firstShort floor r.moments r.begin = some (d, s)) :
    r.start ≤ d ∧ d ≤ r.stop ∧ r.low false d = floor - s ∧ 0 < s := by
  have := Fits.walk (r := r) (motive := fun k ms => firstShort floor ms (r.after k) = some (d, s) →
    r.start + k ≤ d ∧ d ≤ r.stop ∧ r.low false d = floor - s ∧ 0 < s) ?_ ?_ r.line r.fits found
  · rwa [show r.start + ((0 : Nat) : Int) = r.start by arith] at this
  · intro k over found
    simp [firstShort] at found
  · intro k n m ms tells _ ih found
    have within := tells.within
    have some_ := tells.some_
    simp only [firstShort] at found
    split at found
    · simp only [Option.some.injEq, Prod.mk.injEq] at found
      obtain ⟨rfl, rfl⟩ := found
      rw [tells.today, tells.day, show m.bank.room false = m.bank.overdraft from rfl]
      arith
    · rw [← tells.next] at found
      have := ih found
      arith

/-- `lowest` is the lowest that money is on any day. -/
theorem Run.lowest_spec (r : Run) (own : Bool) (room : Nat) :
    (∀ d, r.start ≤ d → d ≤ r.stop → lowest own room r.moments r.begin ≤ r.low own d) ∧
    (r.start ≤ r.stop → ∃ d, r.start ≤ d ∧ d ≤ r.stop ∧
      r.low own d = lowest own room r.moments r.begin) := by
  have := Fits.walk (r := r) (motive := fun k ms => ∀ room,
    (∀ d, r.start + k ≤ d → d ≤ r.stop → lowest own room ms (r.after k) ≤ r.low own d) ∧
    (r.start + k ≤ r.stop → ∃ d, r.start + k ≤ d ∧ d ≤ r.stop ∧
      r.low own d = lowest own room ms (r.after k)) ∧
    (r.stop < r.start + k → lowest own room ms (r.after k) = (r.after k).balance + room)) ?_ ?_
    r.line r.fits room
  · rw [show r.start + ((0 : Nat) : Int) = r.start by arith] at this
    exact ⟨this.1, this.2.1⟩
  · intro k over room
    refine ⟨?_, ?_, fun _ => rfl⟩
    · intro d h₁ h₂; arith
    · intro h; arith
  · intro k n m ms tells _ ih room
    have within := tells.within
    have some_ := tells.some_
    obtain ⟨all, reach, last⟩ := ih (m.bank.room own)
    rw [tells.next] at all reach last
    have today := tells.today own
    have day := tells.day
    have up := m.low_le_next (r.after k)
    simp only [lowest]
    refine ⟨?_, ?_, by intro; arith⟩
    · intro d h₁ h₂
      by_cases more : d < r.start + ((k + n : Nat) : Int)
      · have := Run.low_all tells own d h₁ more
        arith
      · have := all d (by arith) h₂
        arith
    · intro _
      by_cases here : m.low (r.after k) + m.bank.room own ≤ lowest own (m.bank.room own) ms (m.next (r.after k))
      · exact ⟨m.day, by arith, by arith, by rw [today]; arith⟩
      · by_cases more : r.start + ((k + n : Nat) : Int) ≤ r.stop
        · obtain ⟨d, h₁, h₂, h₃⟩ := reach more
          exact ⟨d, by arith, h₂, by arith⟩
        · have := last (by arith)
          arith

/-! ## Being ahead -/

/-- `t` has at least `k` more than `s`, and nothing in the bank that will undo it. -/
structure Ahead (k : Int) (s t : Standing) : Prop where
  balance : s.balance + k ≤ t.balance
  cost : t.cost ≤ s.cost
  earned : s.earned ≤ t.earned

theorem Bank.valid_rates {k : Bank} (h : k.valid) : 0 ≤ k.overdraftYearly ∧ 0 ≤ k.savingsYearly := by
  simpa [Bank.valid] using h

theorem afterOut_ahead {overdraft : Nat} {m n k : Int} {x y l l' : Nat} (hk : 0 ≤ k) (h : m + k ≤ n)
    (hx : y ≤ x) (hl : l' ≤ l) : afterOut overdraft m x l + k ≤ afterOut overdraft n y l' := by
  unfold afterOut; dsimp only; split <;> split <;> arith

theorem ceil_mono {a b : Rat} (h : a ≤ b) : a.ceil ≤ b.ceil :=
  Rat.ceil_le_iff.mpr (Rat.le_trans h Rat.le_ceil)

/-- What the bank charges, whether or not it does so today. -/
theorem charge_mono {post : Bool} {a b : Rat} (h : a ≤ b) :
    (if post then a.ceil.toNat else 0) ≤ (if post then b.ceil.toNat else 0) := by
  split
  · have := ceil_mono h; omega
  · exact Nat.le_refl _

theorem interest_mono {post : Bool} {a b : Rat} (h : a ≤ b) :
    (if post then a.floor.toNat else 0) ≤ (if post then b.floor.toNat else 0) := by
  split
  · have := Rat.floor_monotone h; omega
  · exact Nat.le_refl _

theorem rate_nonneg {r : Rat} (h : 0 ≤ r) : 0 ≤ r / 365 := by
  rw [Rat.div_def]; exact Rat.mul_nonneg h (by decide +kernel)

theorem add_interest_mono {a b r : Rat} {m n : Nat} (h : a ≤ b) (hm : m ≤ n) (hr : 0 ≤ r) :
    a + (m : Rat) * (r / 365) ≤ b + (n : Rat) * (r / 365) := by
  have := Rat.mul_le_mul_of_nonneg_right (Rat.natCast_le_natCast.mpr hm) (rate_nonneg hr)
  grind

theorem carried_mono {post : Bool} {a b : Rat} (h : a ≤ b) :
    (if post then 0 else a) ≤ (if post then 0 else b) := by
  split
  · exact Rat.le_refl
  · exact h

theorem Moment.low_ahead (m : Moment) {k : Int} (hk : 0 ≤ k) {s t : Standing} (h : Ahead k s t) :
    m.low s + k ≤ m.low t :=
  afterOut_ahead hk h.balance (Nat.add_le_add_left (charge_mono h.cost) _) (Nat.le_refl _)

theorem Moment.next_ahead (m : Moment) (valid : m.bank.valid) {k : Int} (hk : 0 ≤ k) {s t : Standing}
    (h : Ahead k s t) : Ahead k (m.next s) (m.next t) := by
  have low := m.low_ahead hk h
  have in_ := interest_mono (post := m.post) h.earned
  have rates := m.bank.valid_rates valid
  have bal : (m.next s).balance + k ≤ (m.next t).balance := by simp only [Moment.next]; arith
  have cost : ∀ u, (m.next u).cost = accrue (if m.post then 0 else u.cost) (-(m.next u).balance).toNat
      m.bank.overdraftYearly m.days := fun _ => rfl
  have earned : ∀ u, (m.next u).earned = accrue (if m.post then 0 else u.earned)
      ((m.next u).balance - m.bank.savingsAbove).toNat m.bank.savingsYearly m.days := fun _ => rfl
  refine ⟨bal, ?_, ?_⟩
  · rw [cost, cost, accrue_eq, accrue_eq]
    exact add_interest_mono (carried_mono h.cost) (Nat.mul_le_mul_right _ (by arith)) rates.1
  · rw [earned, earned, accrue_eq, accrue_eq]
    exact add_interest_mono (carried_mono h.earned) (Nat.mul_le_mul_right _ (by arith)) rates.2

theorem lowest_ahead (own : Bool) {k : Int} (hk : 0 ≤ k) :
    (ms : List Moment) → (∀ m ∈ ms, m.bank.valid) → (room : Nat) → {s t : Standing} → Ahead k s t →
      lowest own room ms s + k ≤ lowest own room ms t
  | [], _, room, _, _, h => by
    have := h.balance
    simp only [lowest]; arith
  | m :: ms, valid, room, _, _, h => by
    have low := m.low_ahead hk h
    have rest := lowest_ahead own hk ms (fun x hx => valid x (by simp [hx])) (m.bank.room own)
      (m.next_ahead (valid m (by simp)) hk h)
    simp only [lowest]; arith

/-! ## How much can be spent -/

/-- What `largest` needs to know: a cent more costs at least a cent. -/
def Falls (g : Cents → Cents) : Prop := ∀ x y, x ≤ y → g y + (y - x) ≤ g x

theorem largest_spec {g : Cents → Cents} (falls : Falls g) :
    ∀ (n : Nat) (low high : Cents), 0 ≤ g low → (∀ x, 0 ≤ g x → x ≤ high) → high - low < 2 ^ n →
      ∀ x, 0 ≤ g x ↔ x ≤ largest g n low high
  | 0, low, high, good, top, size, x => by
    have down := falls x low
    simp only [largest]
    simp only [Int.pow_zero] at size
    constructor
    · intro h
      have := top x h
      arith
    · intro h
      have := down h
      arith
  | n + 1, low, high, good, top, size, x => by
    have only_low : ∀ l h : Cents, 0 ≤ g l → (∀ x, 0 ≤ g x → x ≤ h) → h ≤ l → (0 ≤ g x ↔ x ≤ l) := by
      intro l h good top le
      constructor
      · intro hx; have := top x hx; arith
      · intro hx; have := falls x l hx; arith
    simp only [largest]
    split
    · rename_i le; exact only_low low high good top le
    · split
      · rename_i more at_
        exact ⟨top x, fun hx => by have := falls x high hx; arith⟩
      · rename_i more no
        have good₁ : 0 ≤ g (max low (high + g high)) := by
          rcases Int.le_total low (high + g high) with h | h
          · rw [Int.max_eq_right h]
            have := falls (high + g high) high (by arith)
            arith
          · rwa [Int.max_eq_left h]
        generalize hl : max low (high + g high) = l at *
        have top₁ : ∀ x, 0 ≤ g x → x ≤ min (high - 1) (l + g l) := by
          intro y hy
          have a := top y hy
          have b : y ≠ high := fun e => no (e ▸ hy)
          have c : y ≤ l + g l := by
            by_cases h : l ≤ y
            · have := falls l y h; arith
            · arith
          arith
        have small : min (high - 1) (l + g l) - l < 2 * 2 ^ n := by
          rw [Int.pow_succ] at size; arith
        generalize min (high - 1) (l + g l) = h at *
        split
        · rename_i le; exact only_low l h good₁ top₁ le
        · split
          · rename_i ok
            exact largest_spec falls n _ h ok top₁ (by arith) x
          · rename_i bad
            refine largest_spec falls n l _ good₁ ?_ (by arith) x
            intro y hy
            apply Classical.byContradiction
            intro big
            have := falls ((l + h + 1) / 2) y (by arith)
            arith

theorem largestAmount_spec {g : Cents → Cents} (falls : Falls g) (x : Cents) :
    0 ≤ g x ↔ x ≤ largestAmount g := by
  simp only [largestAmount]
  apply largest_spec falls
  · rcases Int.le_total 0 (g 0) with h | h
    · rwa [Int.min_eq_left h]
    · rw [Int.min_eq_right h]
      have := falls (g 0) 0 h
      arith
  · intro y hy
    split
    · rename_i h
      by_cases le : 0 ≤ y
      · have := falls 0 y le; arith
      · arith
    · rename_i h
      by_cases le : g 0 ≤ y
      · have := falls (g 0) y le; arith
      · have := falls (g 0) 0 (by arith); arith
  · generalize (if 0 ≤ g 0 then g 0 else g 0 + g (g 0)) - min 0 (g 0) = size
    have := Nat.lt_log2_self (n := size.toNat)
    have : ((size.toNat : Nat) : Int) < ((2 ^ (size.toNat.log2 + 1) : Nat) : Int) := by exact_mod_cast this
    rw [Int.natCast_pow] at this
    exact Int.lt_of_le_of_lt (Int.self_le_toNat size) this

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Branch.lean -/

section

/-!
# A branch is its run

What a branch means, day by day, is what its run means. So everything that is proved about runs holds for
branches.
-/

namespace Rainproof

/-! ## The bank and the tax of a branch -/

theorem Branch.run_flows (b : Branch) : b.run.flows = b.flows := by
  simp [Run.flows, Branch.run, Branch.flows, List.flatMap]

theorem Branch.run_bankOn (b : Branch) (d : Day) : b.run.bankOn d = b.bankOn d := rfl

theorem Item.not_banded {b : Branch} {i : Item} (h : i.isBanded = false) :
    ∀ f ∈ b.flowsOf i, f.taxed = 0 := by
  intro f hf
  unfold Item.isBanded at h
  unfold Branch.flowsOf at hf
  split at hf
  · rename_i tax e
    rw [e] at h
    cases tax with
    | share part =>
      obtain ⟨_, _, rfl⟩ := List.mem_map.mp hf; rfl
    | bands => simp at h
  · obtain ⟨_, _, rfl⟩ := List.mem_map.mp hf; rfl
  · rcases List.mem_cons.mp hf with rfl | hf
    · rfl
    · obtain ⟨_, _, rfl⟩ := List.mem_map.mp hf; rfl
  · rcases List.mem_cons.mp hf with rfl | hf
    · rfl
    · obtain ⟨_, _, rfl⟩ := List.mem_map.mp hf; rfl
  · simp at hf

private theorem sum_none (part : Flow → Nat) (fs : List Flow) (h : ∀ f ∈ fs, part f = 0) :
    (fs.map part).sum = 0 := by
  induction fs with
  | nil => rfl
  | cons f fs ih => simp [h f (by simp), ih fun g hg => h g (by simp [hg])]

/-- Only the incomes that the bands apply to count for the tax. -/
theorem Branch.sum_incomes (b : Branch) (part : Flow → Nat) (h : ∀ f : Flow, f.taxed = 0 → part f = 0) :
    (b.run.incomes.map part).sum = (b.flows.map part).sum := by
  show (((b.items.filter (·.isBanded)).flatMap b.flowsOf).map part).sum =
    ((b.items.flatMap b.flowsOf).map part).sum
  induction b.items with
  | nil => rfl
  | cons i items ih =>
    rw [List.filter_cons]
    split
    · simp [ih]
    · rename_i no
      have := sum_none part (b.flowsOf i) fun f hf => h f (Item.not_banded (by simpa using no) f hf)
      simp [ih, this]

theorem Branch.run_taxed (b : Branch) (d : Day) :
    sumOn (·.taxed) b.run.incomes d = sumOn (·.taxed) b.flows d :=
  b.sum_incomes _ fun f h => by simp [h]

theorem Branch.run_earned (b : Branch) (d : Day) :
    b.taxYear.earned b.start b.run.incomes d = b.earned d := by
  simp only [TaxYear.earned, Branch.earned]
  congr 1
  exact b.sum_incomes _ fun f h => by simp [h]

theorem Branch.run_kept (b : Branch) (d : Day) :
    b.run.keptOn d = sumOn (·.taxed) b.flows d - b.setAside d := by
  show b.taxYear.kept (sumOn (·.taxed) b.run.incomes d) (b.taxYear.earned b.start b.run.incomes d) = _
  rw [b.run_taxed, b.run_earned]
  rfl

/-! ## Without interest there is nothing to charge or to pay -/

theorem inForce_mem {α : Type} (P : α → Prop) (l : List (Day × α)) (u : α) (d : Day) (hu : P u)
    (h : ∀ c ∈ l, P c.2) : P (inForce l u d) := by
  have key : ∀ (m : List (Day × α)) (o : Option (Day × α)), (∀ c ∈ m, P c.2) → (∀ c ∈ o, P c.2) →
      ∀ c ∈ m.foldl (fun best c => match best with
        | some b => if b.1 ≤ c.1 then some c else some b
        | none => some c) o, P c.2 := by
    intro m
    induction m with
    | nil => intro o _ ho; exact ho
    | cons a m ih =>
      intro o hm ho
      refine ih _ (fun c hc => hm c (List.mem_cons_of_mem _ hc)) ?_
      intro c hc
      cases o with
      | none => simp at hc; subst hc; exact hm _ (List.mem_cons_self ..)
      | some b =>
        simp only at hc
        split at hc <;> simp at hc <;> subst hc
        · exact hm _ (List.mem_cons_self ..)
        · exact ho _ rfl
  have k := key (l.filter (·.1 ≤ d)) none (fun c hc => h c (List.mem_filter.mp hc).1) (by simp)
  unfold inForce
  cases e : (l.filter (·.1 ≤ d)).foldl _ none with
  | none => exact hu
  | some c => exact k c e

theorem Run.no_interest {r : Run} (h : r.hasInterest = false) :
    (∀ d, (r.bankOn d).overdraftYearly = 0 ∧ (r.bankOn d).savingsYearly = 0) ∧
      ∀ n, (r.after n).cost = 0 ∧ (r.after n).earned = 0 := by
  simp only [Run.hasInterest, Bool.or_eq_false_iff, bne_eq_false_iff_eq, List.any_eq_false,
    Bool.not_eq_true] at h
  obtain ⟨⟨⟨cost, earned⟩, bank⟩, changes⟩ := h
  have none_ : ∀ k : Bank, k.hasInterest = false → k.overdraftYearly = 0 ∧ k.savingsYearly = 0 := by
    intro k hk
    simpa [Bank.hasInterest] using hk
  have rates : ∀ d, (r.bankOn d).overdraftYearly = 0 ∧ (r.bankOn d).savingsYearly = 0 := fun d =>
    inForce_mem (fun k : Bank => k.overdraftYearly = 0 ∧ k.savingsYearly = 0) r.changes r.bank d
      (none_ _ bank) fun c hc => none_ _ (changes c hc)
  refine ⟨rates, fun n => ?_⟩
  have z : (0 : Rat) / 365 = 0 := by grind
  induction n with
  | zero => exact ⟨cost, earned⟩
  | succ n ih =>
    simp only [Run.after, rates, z, Rat.mul_zero, Rat.add_zero, ih, ite_self]
    exact ⟨trivial, trivial⟩

theorem Branch.run_after (b : Branch) (n : Nat) : b.run.after n = b.after n := by
  by_cases h : b.run.hasInterest
  · have posts : ∀ d, b.run.posts d = isPosting d := fun d => by simp [Run.posts, h]
    induction n with
    | zero => rfl
    | succ n ih =>
      simp only [Run.after, Branch.after, Run.balanceLow, Branch.balanceLow, Standing.charge,
        Standing.interest, ih, b.run_flows, b.run_bankOn, b.run_kept, posts]
      rfl
  · have none_ := Run.no_interest (by simpa using h)
    have posts : ∀ d, b.run.posts d = false := fun d => by simp [Run.posts, h]
    have z : (0 : Rat) / 365 = 0 := by grind
    induction n with
    | zero => rfl
    | succ n ih =>
      have zero := none_.2 n
      rw [ih] at zero
      have rates := none_.1 (b.start + n)
      rw [b.run_bankOn] at rates
      have c : (0 : Rat).ceil.toNat = 0 := rfl
      have f : (0 : Rat).floor.toNat = 0 := rfl
      simp only [Run.after, Branch.after, Run.balanceLow, Branch.balanceLow, Standing.charge,
        Standing.interest, ih, b.run_flows, b.run_bankOn, b.run_kept, posts, zero, c, f, ite_self,
        Bool.false_eq_true]
      rfl

/-! ## The days of a branch -/

theorem Branch.run_lowBalance (b : Branch) (d : Day) : b.run.lowBalance d = b.lowBalance d := by
  simp only [Run.lowBalance, Branch.lowBalance, b.run_after, Run.balanceLow, Branch.balanceLow,
    b.run_flows, b.run_bankOn, Standing.charge]
  by_cases h : b.run.hasInterest
  · have posts : ∀ d, b.run.posts d = isPosting d := fun d => by simp [Run.posts, h]
    simp only [posts]
    rfl
  · have none_ := (Run.no_interest (r := b.run) (by simpa using h)).2 (d - b.start).toNat
    have posts : ∀ d, b.run.posts d = false := fun d => by simp [Run.posts, h]
    rw [b.run_after] at none_
    have c : (0 : Rat).ceil.toNat = 0 := rfl
    have start : b.run.start = b.start := rfl
    simp only [posts, start, none_, c, ite_self]

theorem Branch.run_low (b : Branch) (d : Day) : b.run.low false d = b.low d := by
  simp only [Run.low, Branch.low, b.run_lowBalance, b.run_bankOn]; rfl

theorem Branch.run_own (b : Branch) (d : Day) : b.run.low true d = b.lowBalance d := by
  simp only [Run.low, b.run_lowBalance, Bank.room, ite_true]; arith

theorem Branch.lowOn_eq (b : Branch) (room : Nat) (d : Day) (h₁ : b.start ≤ d) (h₂ : d ≤ b.stop) :
    lowOn d room b.run.moments b.run.begin = b.low d := by
  rw [← b.run_low]; exact b.run.lowOn_eq room d h₁ h₂

theorem Branch.firstShort_none (b : Branch) (floor : Cents) :
    b.firstShort floor = none ↔ ∀ d, b.start ≤ d → d ≤ b.stop → floor ≤ b.low d := by
  simp only [← b.run_low]; exact b.run.firstShort_none floor

theorem Branch.firstShort_some (b : Branch) (floor : Cents) (d : Day) (s : Cents)
    (h : b.firstShort floor = some (d, s)) :
    b.start ≤ d ∧ d ≤ b.stop ∧ b.low d = floor - s ∧ 0 < s := by
  rw [← b.run_low]; exact b.run.firstShort_some floor d s h

theorem Branch.lowest_spec (b : Branch) (room : Nat) :
    (∀ d, b.start ≤ d → d ≤ b.stop → lowest false room b.run.moments b.run.begin ≤ b.low d) ∧
    (b.start ≤ b.stop → ∃ d, b.start ≤ d ∧ d ≤ b.stop ∧
      b.low d = lowest false room b.run.moments b.run.begin) := by
  simp only [← b.run_low]; exact b.run.lowest_spec false room

theorem Branch.finalQuick_eq (b : Branch) (h : b.start ≤ b.stop) : b.finalQuick = b.final := by
  have := b.run.standingAfter_eq (by show b.start ≤ b.stop + 1; arith)
  rw [b.run_after] at this
  simp only [Branch.finalQuick, Run.final, this]
  rfl

/-! ## Being ahead, day by day -/

/-- `t` moves the same money as `s` on every day, with the same bank, and starts with `k` more. -/
structure Richer (k : Int) (s t : Run) : Prop where
  start : s.start = t.start
  flows : s.flows = t.flows
  incomes : s.incomes = t.incomes
  bank : s.bank = t.bank
  changes : s.changes = t.changes
  taxYear : s.taxYear = t.taxYear
  begin : Ahead k s.begin t.begin
  posts : ∀ d, s.posts d = t.posts d

theorem Run.valid_banks {r : Run} (bank : r.bank.valid) (changes : ∀ c ∈ r.changes, c.2.valid) (d : Day) :
    (r.bankOn d).valid :=
  inForce_mem (fun k : Bank => k.valid = true) r.changes r.bank d bank changes

theorem Richer.after {k : Int} (hk : 0 ≤ k) {s t : Run} (h : Richer k s t)
    (valid : ∀ d, (t.bankOn d).valid) (n : Nat) : Ahead k (s.after n) (t.after n) := by
  induction n with
  | zero => exact h.begin
  | succ n ih =>
    have bank : s.bankOn (t.start + n) = t.bankOn (t.start + n) := by
      simp only [Run.bankOn, h.bank, h.changes]
    have kept : s.keptOn (t.start + n) = t.keptOn (t.start + n) := by
      simp only [Run.keptOn, h.taxYear, h.incomes, h.start]
    have low : s.balanceLow (s.after n) (t.start + n) + k ≤ t.balanceLow (t.after n) (t.start + n) := by
      simp only [Run.balanceLow, bank, h.flows, h.posts]
      exact afterOut_ahead hk ih.balance (Nat.add_le_add_left (charge_mono ih.cost) _) (Nat.le_refl _)
    have in_ := interest_mono (post := t.posts (t.start + n)) ih.earned
    have rates := (t.bankOn (t.start + n)).valid_rates (valid _)
    have bal : (s.after (n + 1)).balance + k ≤ (t.after (n + 1)).balance := by
      simp only [Run.after, h.start, h.flows, kept, h.posts]
      arith
    have cost : ∀ r : Run, (r.after (n + 1)).cost = (if r.posts (r.start + n) then 0 else (r.after n).cost) +
      ((-(r.after (n + 1)).balance).toNat : Rat) * ((r.bankOn (r.start + n)).overdraftYearly / 365) :=
      fun _ => rfl
    have earned : ∀ r : Run, (r.after (n + 1)).earned =
      (if r.posts (r.start + n) then 0 else (r.after n).earned) +
        (((r.after (n + 1)).balance - (r.bankOn (r.start + n)).savingsAbove).toNat : Rat) *
          ((r.bankOn (r.start + n)).savingsYearly / 365) := fun _ => rfl
    refine ⟨bal, ?_, ?_⟩
    · rw [cost, cost, h.start, h.posts, bank]
      exact add_interest_mono (carried_mono ih.cost) (by arith) rates.1
    · rw [earned, earned, h.start, h.posts, bank]
      exact add_interest_mono (carried_mono ih.earned) (by arith) rates.2

theorem Richer.low {k : Int} (hk : 0 ≤ k) {s t : Run} (h : Richer k s t)
    (valid : ∀ d, (t.bankOn d).valid) (own : Bool) (d : Day) : s.low own d + k ≤ t.low own d := by
  have ih := h.after hk valid (d - t.start).toNat
  have bank : s.bankOn d = t.bankOn d := by simp only [Run.bankOn, h.bank, h.changes]
  have low : s.balanceLow (s.after (d - t.start).toNat) d + k ≤
      t.balanceLow (t.after (d - t.start).toNat) d := by
    simp only [Run.balanceLow, bank, h.flows, h.posts]
    exact afterOut_ahead hk ih.balance (Nat.add_le_add_left (charge_mono ih.cost) _) (Nat.le_refl _)
  simp only [Run.low, Run.lowBalance, h.start, bank]
  arith

/-! ## Without the new parts -/

theorem plain_after (b : Branch) (h : b.Plain) : ∀ n,
    b.after n = { balance := b.simple n, cost := 0, earned := 0 }
  | 0 => by simp [Branch.after, Branch.simple, h.cost, h.earned]
  | n + 1 => by
    have ih := plain_after b h n
    have z : (0 : Rat) / 365 = 0 := by grind
    have c : (0 : Rat).ceil.toNat = 0 := rfl
    have f : (0 : Rat).floor.toNat = 0 := rfl
    simp [Branch.after, Branch.simple, ih, h.taxed, Branch.balanceLow, Standing.charge,
      Standing.interest, h.bank, Bank.none, z, c, f, Rat.mul_zero]
    try decide +kernel

/-- **Nothing changes for a plan without the new parts.** Its lowest balances are those approved
at M2. -/
theorem plain_low (b : Branch) (h : b.Plain) (d : Day) : b.low d = b.simpleLow d := by
  have c : (0 : Rat).ceil.toNat = 0 := rfl
  simp [Branch.low, Branch.lowBalance, Branch.simpleLow, plain_after b h, Branch.balanceLow,
    Standing.charge, h.bank, Bank.none, c]

/-- **The same for final money.** -/
theorem plain_final (b : Branch) (h : b.Plain) :
    b.final = b.simple (b.stop - b.start + 1).toNat - b.owed := by
  simp [Branch.final, plain_after b h]

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Valid.lean -/

section

/-!
# What a valid plan says about each of its paths
-/

namespace Rainproof

theorem Plan.valid_parts {p : Plan} (h : p.valid) :
    p.start ≤ p.stop ∧ 1 ≤ p.floor ∧ p.tree.choices.Nodup ∧
      ∃ known, p.tree.valid p.home known p.stop p.start [] := by
  simp only [Plan.valid, Bool.and_eq_true, decide_eq_true_eq] at h
  exact ⟨h.1.1.1.1.1.1.1, h.1.1.1.1.1.1.2.1, h.1.1.1.1.1.1.2.2.1, _, h.2⟩

theorem Plan.valid_bank {p : Plan} (h : p.valid) : p.bank.valid ∧ p.taxYear.valid := by
  simp only [Plan.valid, Bool.and_eq_true] at h
  exact ⟨h.1.1.1.2, h.1.2⟩

/-- Every item along the path is valid, and none happens before `start`. -/
def Path.Valid (home : String) (known : List String) (start stop : Day) (q : Path) : Prop :=
  ∀ i ∈ q.items, ∃ since loans, start ≤ since ∧ i.fact.valid home known since stop loans

theorem Path.Valid.done {home known start stop} : Path.done.Valid home known start stop := by
  intro i hi; simp [Path.done] at hi

mutual
theorem Tree.paths_valid {home known start stop} (τ : Picks) : (t : Tree) → {since : Day} →
    {loans : List Nat} → start ≤ since → t.valid home known stop since loans →
      ∀ q ∈ t.paths τ, q.Valid home known start stop
  | .stop, _, _, _, _, q, m => by
    simp only [Tree.paths, List.mem_singleton] at m
    subst m; exact .done
  | .step items next, since, _, le, h, q, m => by
    simp only [Tree.valid, Bool.and_eq_true, List.all_eq_true] at h
    obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
    intro i hi
    rcases List.mem_append.mp hi with hi | hi
    · exact ⟨since, _, le, h.1.2 i hi⟩
    · exact next.paths_valid τ le h.2 r m' i hi
  | .choice id _ options, _, _, le, h, q, m => by
    simp only [Tree.valid, Bool.and_eq_true, decide_eq_true_eq] at h
    exact options.picked_valid τ (by arith) h.2 _ q m
  | .event _ _ outcomes, _, _, le, h, q, m => by
    simp only [Tree.valid, Bool.and_eq_true, decide_eq_true_eq] at h
    simp only [Tree.paths] at m
    split at m
    · simp only [List.mem_singleton] at m
      subst m; exact .done
    · exact outcomes.outcomes_valid τ (by arith) h.2 _ q m
theorem Forest.picked_valid {home known start stop} (τ : Picks) : (f : Forest) → {since : Day} →
    {loans : List Nat} → start ≤ since → f.valid home known stop since loans → (n : Nat) →
      ∀ q ∈ f.picked τ n, q.Valid home known start stop
  | .nil, _, _, _, _, _, q, m => by
    simp only [Forest.picked, List.mem_singleton] at m
    subst m; exact .done
  | .cons _ _ t rest, _, _, le, h, n, q, m => by
    simp only [Forest.valid, Bool.and_eq_true] at h
    simp only [Forest.picked] at m
    split at m
    · obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
      exact t.paths_valid τ le h.1.2 r m'
    · exact rest.picked_valid τ le h.2 _ q m
theorem Forest.outcomes_valid {home known start stop} (τ : Picks) : (f : Forest) → {since : Day} →
    {loans : List Nat} → start ≤ since → f.valid home known stop since loans → (total : Nat) →
      ∀ q ∈ f.outcomes τ total, q.Valid home known start stop
  | .nil, _, _, _, _, _, _, m => by simp [Forest.outcomes] at m
  | .cons _ _ t rest, _, _, le, h, total, q, m => by
    simp only [Forest.valid, Bool.and_eq_true] at h
    simp only [Forest.outcomes, List.mem_append] at m
    rcases m with m | m
    · obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
      exact t.paths_valid τ le h.1.2 r m'
    · exact rest.outcomes_valid τ le h.2 _ q m
end

theorem Plan.paths_valid {p : Plan} (h : p.valid) {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ) :
    ∃ known, q.Valid p.home known p.start p.stop := by
  obtain ⟨_, _, _, known, tree⟩ := Plan.valid_parts h
  exact ⟨known, p.tree.paths_valid τ (Int.le_refl _) tree q hq⟩

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Search.lean -/

section

/-!
# Going through the tree is right

What the functions of `Rainproof/Check/Search.lean` find, compared with the list of all paths.
-/

namespace Rainproof

/-! ## The lowest value -/

/-- `x` is the lowest value on a list of paths. -/
def Lowest (value : Path → Int) (paths : List Path) (x : Int) : Prop :=
  (∃ q ∈ paths, value q = x) ∧ ∀ q ∈ paths, x ≤ value q

theorem Lowest.map {value : Path → Int} {f : Path → Path} {paths : List Path} {x : Int}
    (h : Lowest (fun q => value (f q)) paths x) : Lowest value (paths.map f) x := by
  obtain ⟨⟨q, hq, e⟩, all⟩ := h
  refine ⟨⟨f q, List.mem_map_of_mem hq, e⟩, ?_⟩
  intro q hq
  obtain ⟨r, hr, rfl⟩ := List.mem_map.mp hq
  exact all r hr

theorem Lowest.append {value : Path → Int} {ps qs : List Path} {x y : Int}
    (hp : Lowest value ps x) (hq : Lowest value qs y) : Lowest value (ps ++ qs) (min x y) := by
  obtain ⟨⟨p, mp, ep⟩, ap⟩ := hp
  obtain ⟨⟨q, mq, eq⟩, aq⟩ := hq
  constructor
  · by_cases h : x ≤ y
    · exact ⟨p, by simp [mp], by omega⟩
    · exact ⟨q, by simp [mq], by omega⟩
  · intro r hr
    rcases List.mem_append.mp hr with h | h
    · have := ap r h; omega
    · have := aq r h; omega

theorem Lowest.one (value : Path → Int) (q : Path) : Lowest value [q] (value q) := by
  simp [Lowest]

mutual
theorem Tree.least_spec (σ : Picks) :
    (t : Tree) → (value : Path → Int) → Lowest value (t.paths σ) (t.least σ value)
  | .stop, value => by simpa [Tree.paths, Tree.least] using Lowest.one value Path.done
  | .step items next, value => by
    simpa only [Tree.paths, Tree.least] using (next.least_spec σ _).map
  | .choice id _ options, value => by
    simpa only [Tree.paths, Tree.least] using options.leastPicked_spec σ value (σ id)
  | .event _ _ .nil, value => by
    simpa [Tree.paths, Tree.least, Forest.isNil, Forest.leastOf] using Lowest.one value Path.done
  | .event _ _ (.cons l w t rest), value => by
    simp only [Tree.paths, Tree.least, Forest.isNil, Bool.false_eq_true, ite_false]
    exact (Forest.cons l w t rest).leastOf_spec σ value _ rfl
theorem Forest.leastPicked_spec (σ : Picks) : (f : Forest) → (value : Path → Int) → (n : Nat) →
    Lowest value (f.picked σ n) (f.leastPicked σ value n)
  | .nil, value, _ => by simpa [Forest.picked, Forest.leastPicked] using Lowest.one value Path.done
  | .cons _ _ t rest, value, n => by
    simp only [Forest.picked, Forest.leastPicked]
    split
    · exact (t.least_spec σ _).map
    · exact rest.leastPicked_spec σ value _
theorem Forest.leastOf_spec (σ : Picks) : (f : Forest) → (value : Path → Int) → (total : Nat) →
    f.isNil = false → Lowest value (f.outcomes σ total) (f.leastOf σ value total)
  | .cons _ _ t rest, value, total, _ => by
    simp only [Forest.outcomes, Forest.leastOf]
    split
    · rename_i last
      have : rest.outcomes σ total = [] := by
        cases rest with
        | nil => rfl
        | cons => simp [Forest.isNil] at last
      rw [this, List.append_nil]
      exact (t.least_spec σ _).map
    · rename_i more
      exact (t.least_spec σ _).map.append (rest.leastOf_spec σ value total (by simpa using more))
end

/-! ## The average -/

/-- The sum of the values, weighted by chance. -/
def weighted (value : Path → Rat) (paths : List Path) : Rat :=
  (paths.map fun q => q.chance * value q).sum

theorem weighted_append (value : Path → Rat) (ps qs : List Path) :
    weighted value (ps ++ qs) = weighted value ps + weighted value qs := by
  induction ps with
  | nil => simp [weighted, Rat.zero_add]
  | cons p ps ih =>
    simp only [weighted, List.cons_append, List.map_cons, List.sum_cons] at ih ⊢
    rw [ih, Rat.add_assoc]

theorem weighted_map (value : Path → Rat) (f : Path → Path) (c : Rat)
    (hf : ∀ q, (f q).chance = c * q.chance) (ps : List Path) :
    weighted value (ps.map f) = c * weighted (fun q => value (f q)) ps := by
  induction ps with
  | nil => simp [weighted, Rat.mul_zero]
  | cons p ps ih =>
    simp only [weighted, List.map_cons, List.sum_cons] at ih ⊢
    rw [ih, hf, Rat.mul_add, Rat.mul_assoc]

theorem weighted_map_same (value : Path → Rat) (f : Path → Path)
    (hf : ∀ q, (f q).chance = q.chance) (ps : List Path) :
    weighted value (ps.map f) = weighted (fun q => value (f q)) ps := by
  rw [weighted_map value f 1 (fun q => by rw [hf, Rat.one_mul]), Rat.one_mul]

theorem weighted_done (value : Path → Rat) : weighted value [Path.done] = value Path.done := by
  simp [weighted, Path.done, Rat.one_mul, Rat.add_zero]

mutual
theorem Tree.average_spec (σ : Picks) : (t : Tree) → (value : Path → Rat) →
    t.average σ value = weighted value (t.paths σ)
  | .stop, value => by simp only [Tree.average, Tree.paths, weighted_done]
  | .step items next, value => by
    simp only [Tree.average, Tree.paths]
    rw [weighted_map_same value (Path.after items) (fun _ => rfl)]
    exact next.average_spec σ _
  | .choice id _ options, value => by
    simpa only [Tree.average, Tree.paths] using options.averagePicked_spec σ value (σ id)
  | .event _ _ outcomes, value => by
    simp only [Tree.average, Tree.paths]
    split
    · rw [weighted_done]
    · exact outcomes.averageOf_spec σ value _
theorem Forest.averagePicked_spec (σ : Picks) : (f : Forest) → (value : Path → Rat) → (n : Nat) →
    f.averagePicked σ value n = weighted value (f.picked σ n)
  | .nil, value, _ => by simp only [Forest.averagePicked, Forest.picked, weighted_done]
  | .cons label _ t rest, value, n => by
    simp only [Forest.averagePicked, Forest.picked]
    split
    · rw [weighted_map_same value (Path.via label) (fun _ => rfl)]
      exact t.average_spec σ _
    · exact rest.averagePicked_spec σ value _
theorem Forest.averageOf_spec (σ : Picks) : (f : Forest) → (value : Path → Rat) → (total : Nat) →
    f.averageOf σ value total = weighted value (f.outcomes σ total)
  | .nil, _, _ => by simp [Forest.averageOf, Forest.outcomes, weighted]
  | .cons _ w t rest, value, total => by
    simp only [Forest.averageOf, Forest.outcomes]
    rw [weighted_append, weighted_map value _ ((w : Rat) / total) (fun _ => rfl),
      t.average_spec σ, rest.averageOf_spec σ value total]
end

mutual
theorem Tree.average_one (σ : Picks) {home known stop} : (t : Tree) → {since loans : _} →
    t.valid home known stop since loans → t.average σ (fun _ => 1) = 1
  | .stop, _, _, _ => rfl
  | .step _ next, _, _, h => by
    simp only [Tree.valid, Bool.and_eq_true] at h
    simpa only [Tree.average] using next.average_one σ h.2
  | .choice id _ options, _, _, h => by
    simp only [Tree.valid, Bool.and_eq_true] at h
    simpa only [Tree.average] using options.averagePicked_one σ h.2 (σ id)
  | .event _ _ .nil, _, _, _ => by simp [Tree.average, Forest.isNil]
  | .event _ _ (.cons l w t rest), _, _, h => by
    simp only [Tree.valid, Bool.and_eq_true] at h
    simp only [Tree.average, Forest.isNil, Bool.false_eq_true, ite_false]
    have positive : 0 < w := by
      have := h.2
      simp only [Forest.valid, Bool.and_eq_true, decide_eq_true_eq] at this
      exact this.1.1
    have total : ((Forest.cons l w t rest).total : Rat) ≠ 0 := by
      intro e
      have : (Forest.cons l w t rest).total = 0 := by exact_mod_cast e
      simp only [Forest.total] at this
      omega
    rw [(Forest.cons l w t rest).averageOf_one σ h.2, Rat.div_def, Rat.mul_inv_cancel _ total]
theorem Forest.averagePicked_one (σ : Picks) {home known stop} : (f : Forest) → {since loans : _} →
    f.valid home known stop since loans → (n : Nat) → f.averagePicked σ (fun _ => 1) n = 1
  | .nil, _, _, _, _ => rfl
  | .cons _ _ t rest, _, _, h, n => by
    simp only [Forest.valid, Bool.and_eq_true] at h
    simp only [Forest.averagePicked]
    split
    · exact t.average_one σ h.1.2
    · exact rest.averagePicked_one σ h.2 _
theorem Forest.averageOf_one (σ : Picks) {home known stop} : (f : Forest) → {since loans : _} →
    f.valid home known stop since loans → {total : Nat} →
    f.averageOf σ (fun _ => 1) total = (f.total : Rat) / total
  | .nil, _, _, _, total => by simp [Forest.averageOf, Forest.total, Rat.div_def, Rat.zero_mul]
  | .cons _ w t rest, _, _, h, total => by
    simp only [Forest.valid, Bool.and_eq_true] at h
    simp only [Forest.averageOf, Forest.total]
    rw [t.average_one σ h.1.2, rest.averageOf_one σ h.2, Rat.mul_one, Rat.div_def, Rat.div_def,
      Rat.div_def, ← Rat.add_mul, Rat.natCast_add]
end

/-! ## The best and the worst choices -/

/-- The picks take the options on this list. -/
def Picks.Follows (τ : Picks) (list : List (Nat × Nat)) : Prop := ∀ x ∈ list, τ x.1 = x.2

/-- For picks that keep to `σ`: the value found is at least as good as `x`, and it is `x` if the
picks follow the ones found. -/
def Found.Beats (mode : Mode) (τ : Picks) (found : Found) (x : Int) : Prop :=
  mode.keeps found.value x ∧ (τ.Follows found.picks → x = found.value)

theorem Mode.keeps_worst {x y : Int} : Mode.worst.keeps x y ↔ x ≤ y := by simp [Mode.keeps]

theorem Mode.keeps_right {x y : Int} : Mode.right.keeps x y ↔ y ≤ x := by simp [Mode.keeps]

theorem Mode.keeps_refl (mode : Mode) (x : Int) : mode.keeps x x := by
  cases mode <;> simp [Mode.keeps]

theorem Mode.keeps_trans {mode : Mode} {x y z : Int} (h₁ : mode.keeps x y) (h₂ : mode.keeps y z) :
    mode.keeps x z := by
  cases mode <;> simp only [Mode.keeps, decide_eq_true_eq] at * <;> omega

theorem Mode.keeps_total {mode : Mode} {x y : Int} (h : ¬ mode.keeps x y) : mode.keeps y x := by
  cases mode <;> simp only [Mode.keeps, decide_eq_true_eq] at * <;> omega

theorem Mode.keeps_min {mode : Mode} {x y x' y' : Int} (h₁ : mode.keeps x x')
    (h₂ : mode.keeps y y') : mode.keeps (min x y) (min x' y') := by
  cases mode <;> simp only [Mode.keeps, decide_eq_true_eq] at * <;> omega

mutual
theorem Tree.search_spec (mode : Mode) {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (t : Tree) →
    (value : Path → Int) → (t.search mode σ value).Beats mode τ (t.least τ value)
  | .stop, value => by
    simp only [Tree.search, Tree.least]
    exact ⟨mode.keeps_refl _, fun _ => rfl⟩
  | .step _ next, value => by
    simpa only [Tree.search, Tree.least] using next.search_spec mode h _
  | .choice id _ options, value => by
    simp only [Tree.search, Tree.least]
    split
    · rename_i n e
      rw [h id n e]
      exact options.searchPicked_spec mode h value n
    · have ⟨_, all, best⟩ := options.searchOpen_spec mode h value 0
      refine ⟨all (τ id), fun follows => ?_⟩
      have pick : τ id = (options.searchOpen mode σ value 0).1 := follows (id, _) (by simp)
      rw [pick]
      exact best fun x hx => follows x (by simp [hx])
  | .event _ _ outcomes, value => by
    simpa only [Tree.search, Tree.least] using outcomes.searchOf_spec mode h value _
theorem Forest.searchPicked_spec (mode : Mode) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (value : Path → Int) → (n : Nat) →
    (f.searchPicked mode σ value n).Beats mode τ (f.leastPicked τ value n)
  | .nil, value, _ => by
    simp only [Forest.searchPicked, Forest.leastPicked]
    exact ⟨mode.keeps_refl _, fun _ => rfl⟩
  | .cons _ _ t rest, value, n => by
    simp only [Forest.searchPicked, Forest.leastPicked]
    split
    · exact t.search_spec mode h _
    · exact rest.searchPicked_spec mode h value _
theorem Forest.searchOpen_spec (mode : Mode) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (value : Path → Int) → (n : Nat) →
    let r := f.searchOpen mode σ value n
    n ≤ r.1 ∧ (∀ i, mode.keeps r.2.value (f.leastPicked τ value i)) ∧
      (τ.Follows r.2.picks → f.leastPicked τ value (r.1 - n) = r.2.value)
  | .nil, value, n => by
    simp only [Forest.searchOpen, Forest.leastPicked]
    exact ⟨Nat.le_refl _, fun _ => mode.keeps_refl _, fun _ => trivial⟩
  | .cons label _ t rest, value, n => by
    have one := t.search_spec mode h (fun q => value (q.via label))
    obtain ⟨after, all, best⟩ := rest.searchOpen_spec mode h value (n + 1)
    have after : n + 1 ≤ (rest.searchOpen mode σ value (n + 1)).1 := after
    simp only [Forest.searchOpen, Forest.leastPicked]
    split
    · rename_i last
      simp only [last, or_true, ite_true]
      exact ⟨Nat.le_refl _, fun _ => one.1, one.2⟩
    · rename_i more
      simp only [more]
      split
      · rename_i first
        refine ⟨Nat.le_refl _, fun i => ?_, fun follows => ?_⟩
        · split
          · exact one.1
          · exact Mode.keeps_trans first (all _)
        · simpa using one.2 follows
      · rename_i second
        refine ⟨by omega, fun i => ?_, fun follows => ?_⟩
        · split
          · exact Mode.keeps_trans (Mode.keeps_total second) one.1
          · exact all _
        · have later : ¬ ((rest.searchOpen mode σ value (n + 1)).1 - n = 0 ∨ rest.isNil) := by
            rintro (h | h)
            · omega
            · exact more h
          rw [ite_eq_right (by simpa [more] using later), Nat.sub_sub]
          exact best follows
theorem Forest.searchOf_spec (mode : Mode) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (value : Path → Int) → (total : Nat) →
    (f.searchOf mode σ value total).Beats mode τ (f.leastOf τ value total)
  | .nil, value, _ => by
    simp only [Forest.searchOf, Forest.leastOf]
    exact ⟨mode.keeps_refl _, fun _ => rfl⟩
  | .cons label w t rest, value, total => by
    have one := t.search_spec mode h (fun q => value (q.byChance label w total))
    have others := rest.searchOf_spec mode h value total
    simp only [Forest.searchOf, Forest.leastOf]
    split
    · exact one
    · refine ⟨Mode.keeps_min one.1 others.1, fun follows => ?_⟩
      show min _ _ = min _ _
      rw [one.2 fun x hx => follows x (by simp [hx]), others.2 fun x hx => follows x (by simp [hx])]
end

/-- Every pick found is at an open choice of the tree, and there is at most one for each. -/
def Found.Fresh (found : Found) (σ : Settled) (choices : List Nat) : Prop :=
  (found.picks.map (·.1)).Nodup ∧ ∀ x ∈ found.picks, x.1 ∈ choices ∧ σ x.1 = none

theorem Found.Fresh.mono {found : Found} {σ : Settled} {ids ids' : List Nat}
    (h : found.Fresh σ ids) (sub : ∀ id ∈ ids, id ∈ ids') : found.Fresh σ ids' :=
  ⟨h.1, fun x hx => ⟨sub _ (h.2 x hx).1, (h.2 x hx).2⟩⟩

mutual
theorem Tree.search_fresh (mode : Mode) (σ : Settled) : (t : Tree) → (value : Path → Int) →
    t.choices.Nodup → (t.search mode σ value).Fresh σ t.choices
  | .stop, _, _ => by simp [Tree.search, Found.Fresh]
  | .step _ next, value, h => by
    simp only [Tree.search, Tree.choices] at *
    exact next.search_fresh mode σ _ h
  | .choice id _ options, value, h => by
    simp only [Tree.search, Tree.choices, List.nodup_cons] at *
    split
    · exact (options.searchPicked_fresh mode σ value _ h.2).mono (by simp +contextual)
    · rename_i none_
      have fresh := options.searchOpen_fresh mode σ value 0 h.2
      refine ⟨?_, ?_⟩
      · simp only [List.map_cons, List.nodup_cons, List.mem_map, not_exists, not_and]
        exact ⟨fun x hx e => h.1 (e ▸ (fresh.2 x hx).1), fresh.1⟩
      · intro x hx
        rcases List.mem_cons.mp hx with rfl | hx
        · exact ⟨by simp, none_⟩
        · exact ⟨by simp [(fresh.2 x hx).1], (fresh.2 x hx).2⟩
  | .event _ _ outcomes, value, h => by
    simp only [Tree.search, Tree.choices] at *
    exact outcomes.searchOf_fresh mode σ value _ h
theorem Forest.searchPicked_fresh (mode : Mode) (σ : Settled) : (f : Forest) →
    (value : Path → Int) → (n : Nat) → f.choices.Nodup →
    (f.searchPicked mode σ value n).Fresh σ f.choices
  | .nil, _, _, _ => by simp [Forest.searchPicked, Found.Fresh]
  | .cons _ _ t rest, value, n, h => by
    simp only [Forest.searchPicked, Forest.choices, List.nodup_append] at *
    split
    · exact (t.search_fresh mode σ _ h.1).mono (by simp +contextual)
    · exact (rest.searchPicked_fresh mode σ value _ h.2.1).mono (by simp +contextual)
theorem Forest.searchOpen_fresh (mode : Mode) (σ : Settled) : (f : Forest) →
    (value : Path → Int) → (n : Nat) → f.choices.Nodup →
    (f.searchOpen mode σ value n).2.Fresh σ f.choices
  | .nil, _, _, _ => by simp [Forest.searchOpen, Found.Fresh]
  | .cons _ _ t rest, value, n, h => by
    simp only [Forest.searchOpen, Forest.choices, List.nodup_append] at *
    split
    · exact (t.search_fresh mode σ _ h.1).mono (by simp +contextual)
    · split
      · exact (t.search_fresh mode σ _ h.1).mono (by simp +contextual)
      · exact (rest.searchOpen_fresh mode σ value _ h.2.1).mono (by simp +contextual)
theorem Forest.searchOf_fresh (mode : Mode) (σ : Settled) : (f : Forest) →
    (value : Path → Int) → (total : Nat) → f.choices.Nodup →
    (f.searchOf mode σ value total).Fresh σ f.choices
  | .nil, _, _, _ => by simp [Forest.searchOf, Found.Fresh]
  | .cons label w t rest, value, total, h => by
    simp only [Forest.searchOf, Forest.choices, List.nodup_append] at *
    have one := t.search_fresh mode σ (fun q => value (q.byChance label w total)) h.1
    have others := rest.searchOf_fresh mode σ value total h.2.1
    split
    · exact one.mono (by simp +contextual)
    · refine ⟨?_, ?_⟩
      · simp only [List.map_append, List.nodup_append]
        refine ⟨one.1, others.1, ?_⟩
        intro a ha b hb
        obtain ⟨x, hx, rfl⟩ := List.mem_map.mp ha
        obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hb
        exact h.2.2 _ (one.2 x hx).1 _ (others.2 y hy).1
      · intro x hx
        rcases List.mem_append.mp hx with hx | hx
        · exact ⟨by simp [(one.2 x hx).1], (one.2 x hx).2⟩
        · exact ⟨by simp [(others.2 x hx).1], (others.2 x hx).2⟩
end

theorem Found.fill_extends (found : Found) (σ : Settled) : (found.fill σ).Extends σ := by
  intro id n h
  simp [Found.fill, h]

theorem Found.fill_follows {found : Found} {σ : Settled} {choices : List Nat}
    (h : found.Fresh σ choices) : (found.fill σ).Follows found.picks := by
  intro x hx
  have lookup : ∀ (l : List (Nat × Nat)), (l.map (·.1)).Nodup → x ∈ l →
      l.lookup x.1 = some x.2 := by
    intro l
    induction l with
    | nil => simp
    | cons y l ih =>
      intro nodup mem
      simp only [List.map_cons, List.nodup_cons, List.mem_map, not_exists, not_and] at nodup
      rcases List.mem_cons.mp mem with rfl | mem
      · simp [List.lookup]
      · have : (x.1 == y.1) = false := by
          simpa using nodup.1 x mem
        simp [List.lookup, this, ih nodup.2 mem]
  simp [Found.fill, (h.2 x hx).2, lookup _ h.1 hx]

/-- What a search finds: its own picks reach the value, and no picks that keep to what is settled do
better. Better means higher when the choices are right and lower when they are the worst. -/
theorem Tree.search_best (mode : Mode) (σ : Settled) (t : Tree) (value : Path → Int)
    (h : t.choices.Nodup) :
    let found := t.search mode σ value
    (found.fill σ).Extends σ ∧ t.least (found.fill σ) value = found.value ∧
      ∀ τ : Picks, τ.Extends σ → mode.keeps found.value (t.least τ value) := by
  have ext := (t.search mode σ value).fill_extends σ
  exact ⟨ext, (t.search_spec mode ext value).2 (Found.fill_follows (t.search_fresh mode σ value h)),
    fun τ hτ => (t.search_spec mode hτ value).1⟩

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Loan.lean -/

section

/-!
# Loans are right

The instalment that Rainproof works out clears the loan on time, and no smaller one does.
-/

namespace Rainproof

/-! ## Rounding -/

private theorem times_den (share : Rat) (h : 0 ≤ share) :
    share * share.den = (share.num.toNat : Rat) := by
  have num := Int.toNat_of_nonneg (Rat.num_nonneg.mpr h)
  have pos : (share.den : Rat) ≠ 0 := by exact_mod_cast share.den_nz
  have : share * share.den = (share.num : Rat) := by
    have parts : share = share.num / share.den := by rw [← Rat.mkRat_eq_div, Rat.mkRat_self]
    conv => lhs; lhs; rw [parts]
    exact Rat.div_mul_cancel pos
  rw [this, ← num]
  rfl

/-- `timesDown` is the exact product, rounded down to a whole number. -/
theorem timesDown_spec (amount : Nat) (share : Rat) (h : 0 ≤ share) :
    (timesDown amount share : Rat) ≤ amount * share ∧ amount * share < timesDown amount share + 1 := by
  have pos : (0 : Rat) < share.den := by exact_mod_cast share.den_pos
  have product := times_den share h
  have low := Nat.div_mul_le_self (amount * share.num.toNat) share.den
  have high := Nat.lt_mul_div_succ (amount * share.num.toNat) share.den_pos
  have low' : (timesDown amount share : Rat) * share.den ≤ amount * (share * share.den) := by
    rw [product]; exact_mod_cast low
  have high' : amount * (share * share.den) < share.den * ((timesDown amount share : Rat) + 1) := by
    rw [product]; exact_mod_cast high
  constructor
  · apply Rat.le_of_mul_le_mul_right _ pos
    grind
  · apply Rat.lt_of_mul_lt_mul_right _ (Rat.le_of_lt pos)
    grind

/-- `timesUp` is the exact product, rounded up to a whole number. -/
theorem timesUp_spec (amount : Nat) (share : Rat) (h : 0 ≤ share) :
    amount * share ≤ timesUp amount share ∧ (timesUp amount share : Rat) < amount * share + 1 := by
  have pos : (0 : Rat) < share.den := by exact_mod_cast share.den_pos
  have product := times_den share h
  have low : amount * share.num.toNat ≤ timesUp amount share * share.den := by
    have above := Nat.lt_mul_div_succ (amount * share.num.toNat + (share.den - 1)) share.den_pos
    have := share.den_pos
    show _ ≤ (amount * share.num.toNat + (share.den - 1)) / share.den * share.den
    rw [Nat.mul_comm _ share.den]
    rw [Nat.mul_add] at above
    omega
  have high : timesUp amount share * share.den < amount * share.num.toNat + share.den := by
    have := Nat.div_mul_le_self (amount * share.num.toNat + (share.den - 1)) share.den
    have := share.den_pos
    show (amount * share.num.toNat + (share.den - 1)) / share.den * share.den < _
    omega
  have low' : amount * (share * share.den) ≤ (timesUp amount share : Rat) * share.den := by
    rw [product]; exact_mod_cast low
  have high' : (timesUp amount share : Rat) * share.den < amount * (share * share.den) + share.den := by
    rw [product]; exact_mod_cast high
  constructor
  · apply Rat.le_of_mul_le_mul_right _ pos
    grind
  · apply Rat.lt_of_mul_lt_mul_right _ (Rat.le_of_lt pos)
    grind

theorem timesUp_mono (share : Rat) {x y : Nat} (h : x ≤ y) : timesUp x share ≤ timesUp y share := by
  unfold timesUp
  exact Nat.div_le_div_right (Nat.add_le_add_right (Nat.mul_le_mul_right _ h) _)

theorem timesUp_zero (share : Rat) : timesUp 0 share = 0 := by
  have := share.den_pos
  simp only [timesUp, Nat.zero_mul, Nat.zero_add]
  exact Nat.div_eq_of_lt (by omega)

/-! ## More paid, less left -/

theorem withInterest_mono (monthly : Rat) {x y : Nat} (h : x ≤ y) :
    withInterest x monthly ≤ withInterest y monthly :=
  Nat.add_le_add h (timesUp_mono monthly h)

theorem withInterest_zero (monthly : Rat) : withInterest 0 monthly = 0 := by
  simp [withInterest, timesUp_zero]

theorem leftAfter_mono (monthly : Rat) {i j : Nat} (hi : i ≤ j) (n : Nat) {x y : Nat} (h : x ≤ y) :
    leftAfter monthly j n x ≤ leftAfter monthly i n y := by
  induction n generalizing x y with
  | zero => exact h
  | succ n ih =>
    simp only [leftAfter]
    have := withInterest_mono monthly h
    exact ih (by omega)

theorem leftAfter_zero (monthly : Rat) (i n : Nat) : leftAfter monthly i n 0 = 0 := by
  induction n with
  | zero => rfl
  | succ n ih => simpa [leftAfter, withInterest_zero] using ih

/-- Halving the range finds the smallest good number, if the top is good and every number above a
good one is good. -/
theorem bisect_spec (good : Nat → Bool) (up : ∀ i j, i ≤ j → good i → good j) :
    ∀ (steps low high : Nat), high - low < 2 ^ steps → good high → (∀ i < low, ¬ good i) →
      good (bisect good steps low high) ∧ ∀ i < bisect good steps low high, ¬ good i := by
  intro steps
  induction steps with
  | zero =>
    intro low high small top below
    simp only [bisect]
    exact ⟨top, fun i hi => below i (by omega)⟩
  | succ n ih =>
    intro low high small top below
    simp only [bisect]
    split
    · exact ⟨top, fun i hi => below i (by omega)⟩
    · split
      · rename_i middle
        exact ih low _ (by omega) middle below
      · rename_i middle
        refine ih _ high (by omega) top ?_
        intro i hi yes
        exact middle (up i _ (by omega) yes)

theorem smallestInstalment_spec (monthly : Rat) (wait payments left : Nat) (h : 0 < payments) :
    leftAfter monthly (smallestInstalment monthly wait payments left) payments
        (leftAfter monthly 0 wait left) = 0 ∧
      ∀ i < smallestInstalment monthly wait payments left,
        leftAfter monthly i payments (leftAfter monthly 0 wait left) ≠ 0 := by
  have := bisect_spec
    (fun i => leftAfter monthly i payments (leftAfter monthly 0 wait left) == 0)
    (by
      intro i j hij hi
      have := leftAfter_mono monthly hij payments (Nat.le_refl (leftAfter monthly 0 wait left))
      simp only [beq_iff_eq] at *
      omega)
    ((withInterest (leftAfter monthly 0 wait left) monthly).log2 + 1) 0
    (withInterest (leftAfter monthly 0 wait left) monthly)
    (by simpa using Nat.lt_log2_self) (by
      obtain ⟨n, rfl⟩ : ∃ n, payments = n + 1 := ⟨payments - 1, by omega⟩
      simp [leftAfter, leftAfter_zero])
    (by simp)
  simpa [smallestInstalment] using this

/-! ## Month by month -/

/-- Whether an instalment clears what is left at a rate that stays as it is. -/
def OnTrack (yearly : Rat) (wait payments left instalment : Nat) : Prop :=
  leftAfter (yearly / 12) instalment payments (leftAfter (yearly / 12) 0 wait left) = 0

theorem Loan.rowsFrom_clears (l : Loan) (h : l.typed = none) (yearlyOn : Day → Rat)
    (early : Day → Bool) :
    ∀ (n wait : Nat) (month : Int) (left instalment : Nat) (was : Rat), wait < n →
      OnTrack was wait (n - wait) left instalment → ∀ usual,
      ((l.rowsFrom yearlyOn early n wait month left instalment was).getLast?.map (·.left)).getD usual
        = 0 := by
  intro n
  induction n with
  | zero => intro wait month left instalment was hw; omega
  | succ n ih =>
    intro wait month left instalment was hw track usual
    simp only [Loan.rowsFrom]
    generalize monthLater l.first month = day
    generalize hi : (if yearlyOn day = was ∨ l.typed.isSome then instalment
      else smallestInstalment (yearlyOn day / 12) wait (n + 1 - wait) left) = instalment'
    have track' : OnTrack (yearlyOn day) wait (n + 1 - wait) left instalment' := by
      subst hi
      split
      · rename_i same
        rw [h] at same
        simp only [Option.isSome_none, Bool.false_eq_true, or_false] at same
        rw [same]
        exact track
      · exact (smallestInstalment_spec _ wait _ left (by omega)).1
    clear hi track
    -- What is left after this month, and what the rest of the plan does with it.
    generalize hp : (if early day then withInterest left (yearlyOn day / 12)
      else if 0 < wait then 0
        else min instalment' (withInterest left (yearlyOn day / 12))) = paid
    have next : (n = 0 → withInterest left (yearlyOn day / 12) - paid = 0) ∧
        (wait - 1 < n → OnTrack (yearlyOn day) (wait - 1) (n - (wait - 1))
          (withInterest left (yearlyOn day / 12) - paid) instalment') := by
      subst hp
      split
      · simp [OnTrack, leftAfter_zero]
      · unfold OnTrack at *
        split
        · obtain ⟨w, rfl⟩ : ∃ w, wait = w + 1 := ⟨wait - 1, by omega⟩
          refine ⟨by omega, fun _ => ?_⟩
          rw [show n + 1 - (w + 1) = n - (w + 1 - 1) by omega] at track'
          simpa [leftAfter] using track'
        · obtain rfl : wait = 0 := by omega
          have : ∀ x, x - min instalment' x = x - instalment' := by omega
          rw [this]
          simp only [Nat.sub_zero, leftAfter] at track' ⊢
          refine ⟨?_, fun _ => ?_⟩
          · rintro rfl; simpa [leftAfter] using track'
          · exact track'
    rw [List.getLast?_cons]
    by_cases last : n = 0
    · subst last
      simpa [Loan.rowsFrom] using next.1 rfl
    · simp only [Option.map_some, Option.getD_some]
      have := ih (wait - 1) (month + 1) _ instalment' (yearlyOn day) (by omega) (next.2 (by omega))
        (withInterest left (yearlyOn day / 12) - paid)
      revert this
      generalize l.rowsFrom yearlyOn early n (wait - 1) (month + 1)
        (withInterest left (yearlyOn day / 12) - paid) instalment' (yearlyOn day) = rows
      rcases rows.getLast? with _ | r <;> simp

/-- What was owed and the interest have all been paid or are still owed. -/
theorem Loan.rowsFrom_sum (l : Loan) (yearlyOn : Day → Rat) (early : Day → Bool) :
    ∀ (n wait : Nat) (month : Int) (left instalment : Nat) (was : Rat),
      let rows := l.rowsFrom yearlyOn early n wait month left instalment was
      left + (rows.map (·.interest)).sum =
        (rows.map (·.paid)).sum + (rows.getLast?.map (·.left)).getD left := by
  intro n
  induction n with
  | zero => intro wait month left instalment was; simp [Loan.rowsFrom]
  | succ n ih =>
    intro wait month left instalment was
    simp only [Loan.rowsFrom]
    generalize monthLater l.first month = day
    generalize (if yearlyOn day = was ∨ l.typed.isSome then instalment
      else smallestInstalment (yearlyOn day / 12) wait (n + 1 - wait) left) = instalment'
    have more : left ≤ withInterest left (yearlyOn day / 12) := Nat.le_add_right _ _
    generalize withInterest left (yearlyOn day / 12) = due at *
    generalize hp : (if early day then due else if 0 < wait then 0 else min instalment' due) = paid
    have most : paid ≤ due := by subst hp; split <;> (try split) <;> omega
    have := ih (wait - 1) (month + 1) (due - paid) instalment' (yearlyOn day)
    revert this
    generalize l.rowsFrom yearlyOn early n (wait - 1) (month + 1) (due - paid) instalment'
      (yearlyOn day) = rows
    intro this
    simp only [List.map_cons, List.sum_cons, List.getLast?_cons, Option.map_some, Option.getD_some]
    rcases last : rows.getLast? with _ | r
    · simp only [last, Option.map_none, Option.getD_none] at this ⊢
      omega
    · simp only [last, Option.map_some, Option.getD_some] at this ⊢
      omega

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Checks.lean -/

section

/-!
# The checks are right

The headline theorems. Their approved statements are in `Statements.lean`.
-/

namespace Rainproof

theorem mem_branches {p : Plan} {σ : Picks} {b : Branch} :
    b ∈ p.branches σ ↔ ∃ q ∈ p.tree.paths σ, p.branch q = b := by
  simp [Plan.branches]

/-! ## One branch -/

/-- What is above the floor, or not: available money, or only the user's own. -/
def Branch.lowOf (b : Branch) (own : Bool) (d : Day) : Cents :=
  if own then b.lowBalance d else b.low d

theorem Branch.run_lowOf (b : Branch) (own : Bool) (d : Day) : b.run.low own d = b.lowOf own d := by
  cases own
  · exact b.run_low d
  · exact b.run_own d

/-- The bank's terms are valid on every day of a branch of a valid plan. -/
theorem Plan.branch_banks {p : Plan} (h : p.valid) {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ)
    (d : Day) : ((p.branch q).run.bankOn d).valid := by
  obtain ⟨known, items⟩ := Plan.paths_valid h hq
  refine Run.valid_banks (r := (p.branch q).run) (Plan.valid_bank h).1 ?_ d
  intro c hc
  obtain ⟨i, hi, e⟩ := List.mem_filterMap.mp hc
  obtain ⟨since, loans, _, valid⟩ := items i hi
  unfold Item.bankChange at e
  split at e
  · rename_i day k fact
    simp only [Option.some.injEq] at e
    subst e
    rw [fact] at valid
    simp only [Fact.valid, Bool.and_eq_true] at valid
    exact valid.2
  · simp at e

/-- Taking out `x` first is the same as having `x` less, and nothing else changes. -/
theorem Plan.spend_richer (p : Plan) (q : Path) (x y : Cents) :
    Richer (y - x) ((p.spend y).branch q).run ((p.spend x).branch q).run := by
  refine ⟨rfl, rfl, rfl, rfl, rfl, rfl, ⟨?_, Rat.le_refl, Rat.le_refl⟩, fun _ => rfl⟩
  let c : Int := (((p.branch q).accounts.map fun m => (p.branch q).valueIn m (p.branch q).start).sum : Nat)
  have e : ∀ z, ((p.spend z).branch q).run.begin.balance = p.opening - z + c := fun _ => rfl
  rw [e, e]
  arith

/-- **A cent more today is worth at least a cent on every later day.** So whoever can do without an
amount can do without any smaller one. -/
theorem cent_today (p : Plan) (h : p.valid) {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ)
    (x y : Cents) (le : x ≤ y) (d : Day) :
    ((p.spend y).branch q).low d + (y - x) ≤ ((p.spend x).branch q).low d := by
  have := (p.spend_richer q x y).low (by arith) (fun d => Plan.branch_banks h hq d) false d
  simpa only [Branch.run_low] using this

/-- A branch can lose `x` today, and still stay above the floor, exactly when `x` is at most what it can
spare. -/
theorem Plan.spareOn_spec (p : Plan) (h : p.valid) {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ)
    (own : Bool) (x : Cents) :
    (∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ ((p.spend x).branch q).lowOf own d) ↔
      x ≤ p.spareOn own q := by
  have days := (Plan.valid_parts h).1
  let r := (p.branch q).run
  let g : Cents → Cents := fun x =>
    lowest own (r.bank.room own) r.moments { r.begin with balance := r.begin.balance - x } - p.floor
  -- Each value of `g` is the lowest point of a branch.
  have run : ∀ x, ((p.spend x).branch q).run.moments = r.moments ∧
      ((p.spend x).branch q).run.begin = { r.begin with balance := r.begin.balance - x } := by
    intro x
    refine ⟨rfl, ?_⟩
    let c : Int := (((p.branch q).accounts.map fun m => (p.branch q).valueIn m (p.branch q).start).sum : Nat)
    have e : ((p.spend x).branch q).run.begin.balance = p.opening - x + c := rfl
    have e' : r.begin.balance = p.opening + c := rfl
    have : ((p.spend x).branch q).run.begin =
      { r.begin with balance := ((p.spend x).branch q).run.begin.balance } := rfl
    rw [this, e, e', show p.opening - x + c = p.opening + c - x by arith]
  have low := fun x => ((p.spend x).branch q).run.lowest_spec own (r.bank.room own)
  have start : ∀ x, ((p.spend x).branch q).run.start = p.start := fun _ => rfl
  have stop : ∀ x, ((p.spend x).branch q).run.stop = p.stop := fun _ => rfl
  simp only [run, start, stop, Branch.run_lowOf] at low
  have falls : Falls g := by
    intro x y le
    obtain ⟨d, h₁, h₂, e⟩ := (low x).2 days
    have more := (p.spend_richer q x y).low (by arith) (fun d => Plan.branch_banks h hq d) own d
    simp only [Branch.run_lowOf] at more
    have least := (low y).1 d h₁ h₂
    simp only [g]
    arith
  have spec := largestAmount_spec falls x
  show _ ↔ x ≤ largestAmount g
  rw [← spec]
  obtain ⟨all, d, h₁, h₂, e⟩ := (low x).1, (low x).2 days
  simp only [g]
  constructor
  · intro enough
    have := enough d h₁ h₂
    arith
  · intro enough d h₁ h₂
    have := all d h₁ h₂
    arith

/-! ## Check 1 -/

/-- **Check 1 is exact.** The program says yes exactly when available money stays at or above the
floor on every date of every branch that the plan can reach. -/
theorem checkNeverBroke_iff (p : Plan) (σ : Picks) :
    checkNeverBroke p σ = true ↔ NeverBroke p σ := by
  simp only [checkNeverBroke, firstFail, Option.isNone_iff_eq_none, List.findSome?_eq_none_iff,
    Option.map_eq_none_iff, NeverBroke]
  constructor
  · intro h b hb
    obtain ⟨q, _, rfl⟩ := mem_branches.mp hb
    exact ((p.branch q).firstShort_none p.floor).mp (h _ hb)
  · intro h b hb
    have := h b hb
    obtain ⟨q, _, rfl⟩ := mem_branches.mp hb
    exact ((p.branch q).firstShort_none p.floor).mpr this

/-- **A no is always explained.** The branch can be reached, the day is inside the plan, and on
that day available money is below the floor by exactly the missing amount. -/
theorem firstFail_some (p : Plan) (σ : Picks) (f : Failure) (h : firstFail p σ = some f) :
    f.branch ∈ p.branches σ ∧ p.start ≤ f.day ∧ f.day ≤ p.stop ∧
      f.branch.low f.day = p.floor - f.short ∧ 0 < f.short := by
  obtain ⟨b, hb, hf⟩ := List.exists_of_findSome?_eq_some h
  simp only [Option.map_eq_some_iff] at hf
  obtain ⟨⟨d, s⟩, hs, rfl⟩ := hf
  have := b.firstShort_some p.floor d s hs
  obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
  exact ⟨mem_branches.mpr ⟨q, hq, rfl⟩, this⟩

/-- **A yes is never empty.** Every plan has at least one branch, so a check cannot hold only
because there was nothing to look at. -/
theorem branches_ne_nil (p : Plan) (σ : Picks) : p.branches σ ≠ [] := by
  obtain ⟨⟨q, hq, _⟩, _⟩ := p.tree.least_spec σ (fun _ => 0)
  intro h
  have : p.branch q ∈ p.branches σ := mem_branches.mpr ⟨q, hq, rfl⟩
  simp [h] at this

/-! ## Check 2 -/

/-- The money that `own` says stays at or above the floor on every date of every branch. -/
def Keeps (own : Bool) (p : Plan) (σ : Picks) : Prop :=
  ∀ b ∈ p.branches σ, ∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ b.lowOf own d

theorem keeps_spend (own : Bool) (p : Plan) (h : p.valid) (σ : Picks) (x : Cents) :
    Keeps own (p.spend x) σ ↔ x ≤ p.tree.least σ (p.spareOn own) := by
  have ⟨⟨r, hr, reach⟩, all⟩ := p.tree.least_spec σ (p.spareOn own)
  constructor
  · intro never
    have := (p.spareOn_spec h hr own x).mp fun d h₁ h₂ =>
      never _ (mem_branches.mpr ⟨r, hr, rfl⟩) d h₁ h₂
    rw [reach] at this
    exact this
  · intro le b hb d h₁ h₂
    obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
    exact (p.spareOn_spec h hq own x).mpr (Int.le_trans le (all q hq)) d h₁ h₂

theorem neverBroke_spend (p : Plan) (h : p.valid) (σ : Picks) (x : Cents) :
    NeverBroke (p.spend x) σ ↔ x ≤ safe p σ := keeps_spend false p h σ x

theorem neverOverdrawn_spend (p : Plan) (h : p.valid) (σ : Picks) (x : Cents) :
    NeverOverdrawn (p.spend x) σ ↔ x ≤ p.tree.least σ (p.spareOn true) := keeps_spend true p h σ x

/-- **Check 2 is exact.** The plan is safe after spending this amount today, and after spending any
larger amount it is not. When the amount is negative, it is the least that must be added. -/
theorem safe_spec (p : Plan) (h : p.valid) (σ : Picks) :
    NeverBroke (p.spend (safe p σ)) σ ∧ ∀ x, NeverBroke (p.spend x) σ → x ≤ safe p σ :=
  ⟨(neverBroke_spend p h σ _).mpr (Int.le_refl _), fun x => (neverBroke_spend p h σ x).mp⟩

/-! ## Check 3 -/

theorem worst_lowest (p : Plan) (h : p.valid) (σ : Picks) :
    Lowest (fun q => (p.branch q).final) (p.tree.paths σ) (p.tree.least σ p.finalOn) := by
  have : p.finalOn = fun q => (p.branch q).final :=
    funext fun q => (p.branch q).finalQuick_eq (Plan.valid_parts h).1
  rw [this]
  exact p.tree.least_spec σ _

/-- **Check 3 is exact.** Some branch ends with this final money, and none ends with less. -/
theorem worst_spec (p : Plan) (h : p.valid) (σ : Picks) :
    (∃ b ∈ p.branches σ, b.final = worst p σ) ∧ ∀ b ∈ p.branches σ, worst p σ ≤ b.final := by
  have ⟨⟨q, hq, eq⟩, all⟩ := worst_lowest p h σ
  refine ⟨⟨_, mem_branches.mpr ⟨q, hq, rfl⟩, eq⟩, ?_⟩
  intro b hb
  obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
  exact all q hq

/-- The branch shown as the worst one is a real branch that ends with the lowest final money. -/
theorem worstBranch_spec (p : Plan) (h : p.valid) (σ : Picks) :
    ∃ b, worstBranch p σ = some b ∧ b ∈ p.branches σ ∧ b.final = worst p σ := by
  have quick : ∀ b ∈ p.branches σ, b.finalQuick = b.final := by
    intro b hb
    obtain ⟨q, _, rfl⟩ := mem_branches.mp hb
    exact (p.branch q).finalQuick_eq (Plan.valid_parts h).1
  have ⟨⟨b, hb, eq⟩, _⟩ := worst_spec p h σ
  rcases found : worstBranch p σ with _ | c
  · simp only [worstBranch, List.find?_eq_none, decide_eq_true_eq] at found
    exact absurd ((quick b hb).trans eq) (found b hb)
  · have mem := List.mem_of_find?_eq_some found
    have := List.find?_some found
    simp only [decide_eq_true_eq] at this
    exact ⟨c, rfl, mem, (quick c mem).symm.trans this⟩

/-! ## Checks 4 and 5 -/

/-- **Check 4 is exact.** The chance of going broke is the chances of the branches that do, added
up. -/
theorem chanceBroke_eq (p : Plan) (σ : Picks) : chanceBroke p σ = trueChanceBroke p σ := by
  rw [chanceBroke, p.tree.average_spec σ, trueChanceBroke, Plan.branches]
  induction p.tree.paths σ with
  | nil => rfl
  | cons q qs ih =>
    have broke : ((p.branch q).firstShort p.floor).isSome ↔ GoesBroke p (p.branch q) := by
      rw [Option.isSome_iff_ne_none, ne_eq, Branch.firstShort_none]
      simp only [GoesBroke, Classical.not_forall, Int.not_le]
      constructor
      · rintro ⟨d, h₁, h₂, h₃⟩; exact ⟨d, h₁, h₂, h₃⟩
      · rintro ⟨d, h₁, h₂, h₃⟩; exact ⟨d, h₁, h₂, h₃⟩
    simp only [weighted, List.map_cons, List.sum_cons] at ih ⊢
    rw [List.filter_cons, ih]
    by_cases h : GoesBroke p (p.branch q)
    · rw [ite_eq_left (by simpa using broke.mpr h), ite_eq_left (by simpa using h), Rat.mul_one]
      rfl
    · rw [ite_eq_right (fun h' => h (broke.mp h')), ite_eq_right (by simpa using h), Rat.mul_zero,
        Rat.zero_add]

/-- **Check 5 is exact.** -/
theorem average_eq (p : Plan) (h : p.valid) (σ : Picks) : average p σ = trueAverage p σ := by
  rw [average, p.tree.average_spec σ, trueAverage, Plan.branches, List.map_map]
  unfold weighted
  congr 1
  apply List.map_congr_left
  intro q _
  show q.chance * ((p.branch q).finalQuick : Rat) = q.chance * ((p.branch q).final : Rat)
  rw [(p.branch q).finalQuick_eq (Plan.valid_parts h).1]

/-- The chances of the branches of a plan add up to one. -/
theorem chances_sum (p : Plan) (h : p.valid) (σ : Picks) :
    ((p.branches σ).map (·.chance)).sum = 1 := by
  have ⟨_, _, _, _, tree⟩ := Plan.valid_parts h
  rw [← p.tree.average_one σ tree, p.tree.average_spec σ, Plan.branches, List.map_map]
  unfold weighted
  congr 1
  apply List.map_congr_left
  intro q _
  exact (Rat.mul_one _).symm

/-! ## Check 6 -/

theorem Branch.pays_iff (b : Branch) (rows : List Row) :
    b.pays rows ↔ ∀ r ∈ rows, 0 < r.paid + r.fee → b.start ≤ r.day → r.day ≤ b.stop →
      0 ≤ b.low r.day := by
  have low := b.lowOn_eq b.bank.overdraft
  have ⟨all, _⟩ := b.lowest_spec b.bank.overdraft
  simp only [Branch.pays, Bool.or_eq_true, decide_eq_true_eq, List.all_eq_true, Bool.not_eq_true',
    decide_eq_false_iff_not]
  constructor
  · intro h r hr h₁ h₂ h₃
    rcases h with h | h
    · have := all r.day (by arith) h₃
      arith
    · rcases h r hr with h | h
      · exact absurd ⟨h₁, h₂, h₃⟩ h
      · rwa [low r.day (by arith) h₃] at h
  · intro h
    refine Or.inr fun r hr => ?_
    by_cases inside : 0 < r.paid + r.fee ∧ b.start ≤ r.day ∧ r.day ≤ b.stop
    · right
      rw [low r.day (by arith) inside.2.2]
      exact h r hr inside.1 inside.2.1 inside.2.2
    · exact Or.inl inside

/-- **Check 6, first part, is exact.** -/
theorem paidInPlan_iff (p : Plan) (σ : Picks) (id : Nat) :
    paidInPlan p σ id = true ↔ PaidInPlan p σ id := by
  simp only [paidInPlan, PaidInPlan, List.all_eq_true, List.mem_filter, decide_eq_true_eq, and_imp,
    Branch.pays_iff]
  constructor
  · intro h b hb l hl e
    have := h b hb l hl e
    obtain ⟨q, _, rfl⟩ := mem_branches.mp hb
    exact this
  · intro h b hb l hl e
    have := h b hb l hl e
    obtain ⟨q, _, rfl⟩ := mem_branches.mp hb
    exact this

/-- **Check 6, second part, is exact.** -/
theorem clears_iff (p : Plan) (σ : Picks) (id : Nat) :
    clears p σ id = true ↔ Clears p σ id := by
  simp only [clears, Clears, List.all_eq_true, List.mem_filter, decide_eq_true_eq, and_imp]

/-- When Rainproof works out the instalment, the last payment clears the loan, whatever happens to
the rate on the way and whenever the loan is repaid early. -/
theorem loan_clears (l : Loan) (h : 0 < l.payments) (none_ : l.typed = none)
    (yearlyOn : Day → Rat) (early : Day → Bool) : l.leftAtEnd (l.rows yearlyOn early) = 0 := by
  refine l.rowsFrom_clears none_ yearlyOn early _ _ _ _ _ _ (by omega) ?_ _
  have := (smallestInstalment_spec (l.yearly / 12) l.wait l.payments l.amount h).1
  simpa [OnTrack, Loan.instalment, none_] using this

/-- When Rainproof works out the instalment, it clears the loan and no smaller one would. -/
theorem loan_smallest (l : Loan) (h : 0 < l.payments) (none_ : l.typed = none) :
    l.balanceWith l.instalment = 0 ∧ ∀ i < l.instalment, l.balanceWith i ≠ 0 := by
  have := smallestInstalment_spec (l.yearly / 12) l.wait l.payments l.amount h
  simpa [Loan.balanceWith, Loan.instalment, none_] using this

/-- What a loan costs in total is what the borrower pays, if the last payment clears it. -/
theorem loan_cost (l : Loan) (yearlyOn : Day → Rat) (early : Day → Bool)
    (h : l.leftAtEnd (l.rows yearlyOn early) = 0) :
    l.cost (l.rows yearlyOn early) = l.totalPaid (l.rows yearlyOn early) := by
  have sum := l.rowsFrom_sum yearlyOn early (l.wait + l.payments) l.wait (-l.wait) l.amount
    l.instalment l.yearly
  have split : ∀ rows : List Row, (rows.map fun r => r.paid + r.fee).sum =
      (rows.map (·.paid)).sum + (rows.map (·.fee)).sum := by
    intro rows
    induction rows with
    | nil => rfl
    | cons r rows ih => simp only [List.map_cons, List.sum_cons, ih]; omega
  simp only [Loan.leftAtEnd, Loan.rows] at h
  simp only [Loan.cost, Loan.totalPaid, Loan.rows, split]
  simp only [h] at sum
  omega

/-! ## Check 7 -/

theorem Branch.breaks_none (b : Branch) (weeks : List Week) (rules : List Rule) :
    b.breaks weeks rules = none ↔ ∀ w ∈ weeks, ∀ r ∈ rules, r.Holds b w := by
  simp [Branch.breaks, List.findSome?_eq_none_iff]

/-- **Check 7 is exact.** -/
theorem checkRules_iff (p : Plan) (σ : Picks) : checkRules p σ = true ↔ RulesHold p σ := by
  simp only [checkRules, firstBroken, Option.isNone_iff_eq_none, List.findSome?_eq_none_iff,
    Option.map_eq_none_iff, Branch.breaks_none, RulesHold]

/-- **A broken rule is always explained,** by a real branch, week and rule. -/
theorem firstBroken_some (p : Plan) (σ : Picks) (b : Branch) (w : Week) (r : Rule)
    (h : firstBroken p σ = some (b, w, r)) :
    b ∈ p.branches σ ∧ w ∈ p.weeks ∧ r ∈ p.rules ∧ ¬ r.Holds b w := by
  obtain ⟨c, hc, hf⟩ := List.exists_of_findSome?_eq_some h
  simp only [Option.map_eq_some_iff, Prod.mk.injEq] at hf
  obtain ⟨_, hx, rfl, rfl⟩ := hf
  obtain ⟨w', hw, hr⟩ := List.exists_of_findSome?_eq_some hx
  simp only [Option.map_eq_some_iff, Prod.mk.injEq] at hr
  obtain ⟨r', found, rfl, rfl⟩ := hr
  have := List.find?_some found
  exact ⟨hc, hw, List.mem_of_find?_eq_some found, by simpa using this⟩

/-- Every day of the plan is in one of the weeks that the rules are checked in. -/
theorem weeks_cover (p : Plan) (d : Day) (h₁ : p.start ≤ d) (h₂ : d ≤ p.stop) :
    ∃ w ∈ p.weeks, w.first ≤ d ∧ d ≤ w.last := by
  refine ⟨⟨max p.start (d - (d + 3) % 7), min p.stop (d - (d + 3) % 7 + 6)⟩, ?_, ?_, ?_⟩
  · simp only [Plan.weeks, weeksOf, List.mem_map, List.mem_range, Week.mk.injEq]
    refine ⟨((d + 3) / 7 - (p.start + 3) / 7).toNat, by arith, ?_, ?_⟩ <;> arith
  · simp only; arith
  · simp only; arith

/-! ## Open choices -/

/-- **Check 2 with open choices, whatever the user chooses later, is exact.** -/
theorem safeAlways_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∀ τ : Picks, τ.Extends σ → NeverBroke (p.spend (safeAlways p σ)) τ) ∧
      ∀ x, (∀ τ : Picks, τ.Extends σ → NeverBroke (p.spend x) τ) → x ≤ safeAlways p σ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .worst σ (p.spareOn false) (Plan.valid_parts h).2.2.1
  constructor
  · intro τ hτ
    exact (neverBroke_spend p h τ _).mpr (Mode.keeps_worst.mp (all τ hτ))
  · intro x hx
    have := (neverBroke_spend p h _ x).mp (hx _ ext)
    exact Int.le_trans this (Int.le_of_eq reach)

/-- **Check 2 with open choices, with the right choices, is exact.** -/
theorem safeRight_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∃ τ : Picks, τ.Extends σ ∧ NeverBroke (p.spend (safeRight p σ)) τ) ∧
      ∀ x, (∃ τ : Picks, τ.Extends σ ∧ NeverBroke (p.spend x) τ) → x ≤ safeRight p σ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .right σ (p.spareOn false) (Plan.valid_parts h).2.2.1
  constructor
  · exact ⟨_, ext, (neverBroke_spend p h _ _).mpr (Int.le_of_eq reach.symm)⟩
  · rintro x ⟨τ, hτ, never⟩
    have := (neverBroke_spend p h τ x).mp never
    exact Int.le_trans this (Mode.keeps_right.mp (all τ hτ))

/-- **Safe to spend without the overdraft, whatever the user chooses later, is exact.** -/
theorem safeOwnAlways_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∀ τ : Picks, τ.Extends σ → NeverOverdrawn (p.spend (safeOwnAlways p σ)) τ) ∧
      ∀ x, (∀ τ : Picks, τ.Extends σ → NeverOverdrawn (p.spend x) τ) → x ≤ safeOwnAlways p σ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .worst σ (p.spareOn true) (Plan.valid_parts h).2.2.1
  constructor
  · intro τ hτ
    exact (neverOverdrawn_spend p h τ _).mpr (Mode.keeps_worst.mp (all τ hτ))
  · intro x hx
    have := (neverOverdrawn_spend p h _ x).mp (hx _ ext)
    exact Int.le_trans this (Int.le_of_eq reach)

/-- **Safe to spend without the overdraft, with the right choices, is exact.** -/
theorem safeOwnRight_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∃ τ : Picks, τ.Extends σ ∧ NeverOverdrawn (p.spend (safeOwnRight p σ)) τ) ∧
      ∀ x, (∃ τ : Picks, τ.Extends σ ∧ NeverOverdrawn (p.spend x) τ) → x ≤ safeOwnRight p σ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .right σ (p.spareOn true) (Plan.valid_parts h).2.2.1
  constructor
  · exact ⟨_, ext, (neverOverdrawn_spend p h _ _).mpr (Int.le_of_eq reach.symm)⟩
  · rintro x ⟨τ, hτ, never⟩
    have := (neverOverdrawn_spend p h τ x).mp never
    exact Int.le_trans this (Mode.keeps_right.mp (all τ hτ))

theorem spend_zero (p : Plan) : p.spend 0 = p := by
  simp [Plan.spend]

/-- **Check 1 with open choices, whatever the user chooses later, is exact.** -/
theorem always_iff (p : Plan) (h : p.valid) (σ : Settled) :
    always p σ = true ↔ ∀ τ : Picks, τ.Extends σ → NeverBroke p τ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .worst σ (p.spareOn false) (Plan.valid_parts h).2.2.1
  have spend := fun τ => neverBroke_spend p h τ 0
  rw [spend_zero] at spend
  simp only [always, decide_eq_true_eq]
  constructor
  · intro le τ hτ
    exact (spend τ).mpr (Int.le_trans le (Mode.keeps_worst.mp (all τ hτ)))
  · intro never
    exact Int.le_trans ((spend _).mp (never _ ext)) (Int.le_of_eq reach)

/-- **Check 1 with open choices, with the right choices, is exact.** -/
theorem withRightChoices_iff (p : Plan) (h : p.valid) (σ : Settled) :
    withRightChoices p σ = true ↔ ∃ τ : Picks, τ.Extends σ ∧ NeverBroke p τ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .right σ (p.spareOn false) (Plan.valid_parts h).2.2.1
  have spend := fun τ => neverBroke_spend p h τ 0
  rw [spend_zero] at spend
  simp only [withRightChoices, decide_eq_true_eq]
  constructor
  · intro le
    exact ⟨_, ext, (spend _).mpr (Int.le_trans le (Int.le_of_eq reach.symm))⟩
  · rintro ⟨τ, hτ, never⟩
    exact Int.le_trans ((spend τ).mp never) (Mode.keeps_right.mp (all τ hτ))

/-- The choices that the program shows are right ones: they keep what is settled, and with them the
plan never goes broke. -/
theorem rightChoices_spec (p : Plan) (h : p.valid) (σ : Settled) (yes : withRightChoices p σ) :
    (rightChoices p σ).Extends σ ∧ NeverBroke p (rightChoices p σ) := by
  have ⟨ext, reach, _⟩ := p.tree.search_best .right σ (p.spareOn false) (Plan.valid_parts h).2.2.1
  refine ⟨ext, ?_⟩
  have := neverBroke_spend p h (rightChoices p σ) 0
  rw [spend_zero] at this
  simp only [withRightChoices, decide_eq_true_eq] at yes
  exact this.mpr (Int.le_trans yes (Int.le_of_eq reach.symm))

/-- **Check 3 with open choices, whatever the user chooses later, is exact.** -/
theorem worstAlways_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∃ τ : Picks, τ.Extends σ ∧ ∃ b ∈ p.branches τ, b.final = worstAlways p σ) ∧
      ∀ τ : Picks, τ.Extends σ → ∀ b ∈ p.branches τ, worstAlways p σ ≤ b.final := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .worst σ p.finalOn (Plan.valid_parts h).2.2.1
  constructor
  · have ⟨⟨b, hb, eq⟩, _⟩ := worst_spec p h ((worstFound .worst p σ).fill σ)
    exact ⟨_, ext, b, hb, eq.trans reach⟩
  · intro τ hτ b hb
    have := (worst_spec p h τ).2 b hb
    exact Int.le_trans (Mode.keeps_worst.mp (all τ hτ)) this

/-- **Check 3 with open choices, with the right choices, is exact.** -/
theorem worstRight_spec (p : Plan) (h : p.valid) (σ : Settled) :
    (∃ τ : Picks, τ.Extends σ ∧ ∀ b ∈ p.branches τ, worstRight p σ ≤ b.final) ∧
      ∀ τ : Picks, τ.Extends σ → ∃ b ∈ p.branches τ, b.final ≤ worstRight p σ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .right σ p.finalOn (Plan.valid_parts h).2.2.1
  constructor
  · refine ⟨_, ext, fun b hb => ?_⟩
    exact Int.le_trans (Int.le_of_eq reach.symm) ((worst_spec p h _).2 b hb)
  · intro τ hτ
    have ⟨⟨b, hb, eq⟩, _⟩ := worst_spec p h τ
    exact ⟨b, hb, Int.le_trans (Int.le_of_eq eq) (Mode.keeps_right.mp (all τ hτ))⟩

theorem rulesOn_eq (p : Plan) (q : Path) :
    p.rulesOn p.weeks q = 1 ↔ ∀ w ∈ p.weeks, ∀ r ∈ p.rules, r.Holds (p.branch q) w := by
  rw [← Branch.breaks_none, Plan.rulesOn]
  cases (p.branch q).breaks p.weeks p.rules <;> simp

theorem rulesOn_le (p : Plan) (q : Path) : p.rulesOn p.weeks q ≤ 1 := by
  unfold Plan.rulesOn
  split <;> omega

theorem rules_least (p : Plan) (τ : Picks) :
    p.tree.least τ (p.rulesOn p.weeks) = 1 ↔ RulesHold p τ := by
  have ⟨⟨r, hr, reach⟩, all⟩ := p.tree.least_spec τ (p.rulesOn p.weeks)
  constructor
  · intro one b hb
    obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
    have := all q hq
    have := rulesOn_le p q
    exact (rulesOn_eq p q).mp (by omega)
  · intro hold
    rw [← reach]
    exact (rulesOn_eq p r).mpr (hold _ (mem_branches.mpr ⟨r, hr, rfl⟩))

theorem rules_least_le (p : Plan) (τ : Picks) : p.tree.least τ (p.rulesOn p.weeks) ≤ 1 := by
  have ⟨⟨r, _, reach⟩, _⟩ := p.tree.least_spec τ (p.rulesOn p.weeks)
  rw [← reach]
  exact rulesOn_le p r

/-- **Check 7 with open choices, whatever the user chooses later, is exact.** -/
theorem rulesAlways_iff (p : Plan) (h : p.valid) (σ : Settled) :
    rulesAlways p σ = true ↔ ∀ τ : Picks, τ.Extends σ → RulesHold p τ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .worst σ (p.rulesOn p.weeks)
    (Plan.valid_parts h).2.2.1
  simp only [rulesAlways, rulesFound, beq_iff_eq]
  constructor
  · intro one τ hτ
    have := Mode.keeps_worst.mp (all τ hτ)
    have := rules_least_le p τ
    exact (rules_least p τ).mp (by omega)
  · intro hold
    rw [← reach]
    exact (rules_least p _).mpr (hold _ ext)

/-- **Check 7 with open choices, with the right choices, is exact.** -/
theorem rulesRight_iff (p : Plan) (h : p.valid) (σ : Settled) :
    rulesRight p σ = true ↔ ∃ τ : Picks, τ.Extends σ ∧ RulesHold p τ := by
  have ⟨ext, reach, all⟩ := p.tree.search_best .right σ (p.rulesOn p.weeks)
    (Plan.valid_parts h).2.2.1
  simp only [rulesRight, rulesFound, beq_iff_eq]
  constructor
  · intro one
    exact ⟨_, ext, (rules_least p _).mp (reach.trans one)⟩
  · rintro ⟨τ, hτ, hold⟩
    have := Mode.keeps_right.mp (all τ hτ)
    have := (rules_least p τ).mpr hold
    have := rules_least_le p ((p.tree.search .right σ (p.rulesOn p.weeks)).fill σ)
    omega

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Fixes.lean -/

section

/-!
# Fixes for a plan that can go broke

A fix is a small change to a plan or to the picks. Many are tried, and only those after which the
plan passes check 1 are kept. How they are found does not matter for that, so only the last step,
`fixes`, has a theorem.
-/

namespace Rainproof

/-! ## Finding one's way in a tree

`turns` says which option or outcome is taken at each branching point, counting from 0. -/

mutual
/-- The turns of every path that the picks can reach, in the order of `Tree.paths`. -/
def Tree.places (σ : Picks) : Tree → List (List Nat)
  | .stop => [[]]
  | .step _ next => next.places σ
  | .choice id _ options => options.pickedPlaces σ (σ id) 0
  | .event _ _ outcomes => if outcomes.isNil then [[]] else outcomes.everyPlace σ 0
def Forest.pickedPlaces (σ : Picks) : Forest → (left turn : Nat) → List (List Nat)
  | .nil, _, _ => [[]]
  | .cons _ _ t rest, left, turn =>
    if left = 0 ∨ rest.isNil then (t.places σ).map (turn :: ·)
    else rest.pickedPlaces σ (left - 1) (turn + 1)
def Forest.everyPlace (σ : Picks) : Forest → (turn : Nat) → List (List Nat)
  | .nil, _ => []
  | .cons _ _ t rest, turn => (t.places σ).map (turn :: ·) ++ rest.everyPlace σ (turn + 1)
end

mutual
/-- The path that some turns lead to. It is not the user's picks that decide here. -/
def Tree.pathAt : Tree → (turns : List Nat) → Path
  | .stop, _ => Path.done
  | .step items next, turns => (next.pathAt turns).after items
  | .choice _ _ options, turns => options.pathIn 0 (turns.headD 0) turns.tail
  | .event _ _ outcomes, turns => outcomes.pathIn outcomes.total (turns.headD 0) turns.tail
/-- The path through one option, or through one outcome if the weights sum to `total`. -/
def Forest.pathIn : Forest → (total turn : Nat) → (turns : List Nat) → Path
  | .nil, _, _, _ => Path.done
  | .cons label w t rest, total, turn, turns =>
    if turn = 0 ∨ rest.isNil then
      if total = 0 then (t.pathAt turns).via label else (t.pathAt turns).byChance label w total
    else rest.pathIn total (turn - 1) turns
end

mutual
/-- Whether some turns lead exactly to the end of a branch. -/
def Tree.reaches : Tree → (turns : List Nat) → Bool
  | .stop, turns => turns.isEmpty
  | .step _ next, turns => next.reaches turns
  | .choice _ _ options, turns => !turns.isEmpty && options.reachesIn (turns.headD 0) turns.tail
  | .event _ _ outcomes, turns => !turns.isEmpty && outcomes.reachesIn (turns.headD 0) turns.tail
def Forest.reachesIn : Forest → (turn : Nat) → (turns : List Nat) → Bool
  | .nil, _, _ => false
  | .cons _ _ t rest, turn, turns =>
    if turn = 0 then t.reaches turns else rest.reachesIn (turn - 1) turns
end

/-- The first branch that goes broke, by its turns, with the day and the missing amount. -/
def firstFailPlace (p : Plan) (σ : Picks) : Option (List Nat × Day × Cents) :=
  (p.tree.places σ).findSome? fun turns =>
    ((p.branch (p.tree.pathAt turns)).firstShort p.floor).map (turns, ·)

/-- Where an item stands in a tree: the turns to it, and its number among the items after the last
of them. -/
structure Place where
  turns : List Nat
  item : Nat
deriving Repr, DecidableEq

mutual
/-- The items along some turns, each with its place and the first day that it may have. -/
def Tree.itemsAt : Tree → (turns before : List Nat) → (n : Nat) → (since : Day) →
    List (Place × Day × Item)
  | .stop, _, _, _, _ => []
  | .step items next, turns, before, n, since =>
    (items.zipIdx n).map (fun (i, k) => (⟨before, k⟩, since, i)) ++
      next.itemsAt turns before (n + items.length) since
  | .choice _ day options, turns, before, _, _ =>
    options.itemsIn (turns.headD 0) turns.tail (before ++ turns.take 1) day
  | .event _ day outcomes, turns, before, _, _ =>
    outcomes.itemsIn (turns.headD 0) turns.tail (before ++ turns.take 1) day
def Forest.itemsIn : Forest → (turn : Nat) → (turns before : List Nat) → (since : Day) →
    List (Place × Day × Item)
  | .nil, _, _, _, _ => []
  | .cons _ _ t rest, turn, turns, before, since =>
    if turn = 0 ∨ rest.isNil then t.itemsAt turns before 0 since
    else rest.itemsIn (turn - 1) turns before since
end

/-! ## Changing a plan -/

/-- The item on another first day. What happens every month still happens as many times. -/
def Item.moveTo (i : Item) (day : Day) : Item :=
  let until_ (first last : Day) : Day := monthLater day ((monthly first last).length - 1 : Nat)
  match i.fact with
  | .income first last m tax => { i with fact := .income day (until_ first last) m tax }
  | .bill first last m => { i with fact := .bill day (until_ first last) m }
  | .help who _ m payBack => { i with fact := .help who day m payBack }
  | _ => i

mutual
/-- Moves one item to another day. -/
def Tree.move (day : Day) : Tree → (turns : List Nat) → (item : Nat) → Tree
  | .stop, _, _ => .stop
  | .step items next, [], n =>
    if n < items.length then .step (items.modify n (·.moveTo day)) next
    else .step items (next.move day [] (n - items.length))
  | .step items next, turn :: turns, n => .step items (next.move day (turn :: turns) n)
  | .choice id d options, turns, n =>
    if turns.isEmpty then .choice id d options
    else .choice id d (options.moveIn day (turns.headD 0) turns.tail n)
  | .event id d outcomes, turns, n =>
    if turns.isEmpty then .event id d outcomes
    else .event id d (outcomes.moveIn day (turns.headD 0) turns.tail n)
def Forest.moveIn (day : Day) : Forest → (turn : Nat) → (turns : List Nat) → (item : Nat) → Forest
  | .nil, _, _, _ => .nil
  | .cons label w t rest, turn, turns, n =>
    if turn = 0 then .cons label w (t.move day turns n) rest
    else .cons label w t (rest.moveIn day (turn - 1) turns n)
end

/-- The options without those that have these numbers. The first one has the number `n`. -/
def Forest.without (gone : List Nat) : Forest → (n : Nat) → Forest
  | .nil, _ => .nil
  | .cons label w t rest, n =>
    if n ∈ gone then rest.without gone (n + 1) else .cons label w t (rest.without gone (n + 1))

mutual
/-- Takes some options away from a choice. -/
def Tree.drop (choice : Nat) (gone : List Nat) : Tree → Tree
  | .stop => .stop
  | .step items next => .step items (next.drop choice gone)
  | .choice id d options =>
    .choice id d (if id = choice then options.without gone 0 else options.dropIn choice gone)
  | .event id d outcomes => .event id d (outcomes.dropIn choice gone)
def Forest.dropIn (choice : Nat) (gone : List Nat) : Forest → Forest
  | .nil => .nil
  | .cons label w t rest => .cons label w (t.drop choice gone) (rest.dropIn choice gone)
end

/-- A change that might stop a plan from going broke. -/
inductive Change where
  /-- Have this much more on the first day. -/
  | addMoney (amount : Cents)
  /-- Pick another option. -/
  | pick (choice option : Nat)
  /-- Take some options away from a choice that is still open. -/
  | drop (choice : Nat) (options : List Nat)
  /-- Let something happen on another day. -/
  | move (place : Place) (day : Day)
deriving Repr, DecidableEq

/-- The plan after a change. -/
def Change.plan (p : Plan) : Change → Plan
  | .addMoney x => p.spend (-x)
  | .pick .. => p
  | .drop choice options => { p with tree := p.tree.drop choice options }
  | .move place day => { p with tree := p.tree.move day place.turns place.item }

/-- The picks after a change. -/
def Change.picks (σ : Settled) : Change → Settled
  | .pick choice option => fun id => if id = choice then some option else σ id
  | _ => σ

/-- The changed plan can be used, and it never goes broke: whatever the user chooses later when the
mode is `worst`, and with the right choices when it is `right`. -/
def Change.works (mode : Mode) (p : Plan) (σ : Settled) (c : Change) : Bool :=
  (c.plan p).valid && match mode with
    | .worst => always (c.plan p) (c.picks σ)
    | .right => withRightChoices (c.plan p) (c.picks σ)

/-- The changes that work, of those that are tried. -/
def fixes (mode : Mode) (p : Plan) (σ : Settled) (tries : List Change) : List Change :=
  tries.filter (·.works mode p σ)

/-! ## What is tried -/

/-- The furthest that something is moved: four weeks if it happens every month, so that it stays
in its month or the next, and two months if it happens once. -/
private def reach (first last : Day) : Nat := if (monthly first last).length ≤ 1 then 61 else 27

/-- The shortest move of an item, of at most `most` days, that keeps one branch and then the whole
plan from going broke. Moving something further never makes it worse, except when exchange rates
change, so halving finds the shortest. The result is checked again in any case. -/
private def shortestMove (mode : Mode) (p : Plan) (σ : Settled) (turns : List Nat) (place : Place)
    (most : Nat) (day : Nat → Day) : Option Change :=
  let change (n : Nat) : Change := .move place (day n)
  let good (n : Nat) : Bool :=
    let q := (change n).plan p
    ((q.branch (q.tree.pathAt turns)).firstShort q.floor).isNone && (change n).works mode p σ
  if most = 0 ∨ !good most then none else some (change (bisect good 6 0 most))

/-- Moves that might help: a payment out that is made later, or money that comes in earlier. -/
def movesToTry (mode : Mode) (p : Plan) (σ : Settled) (turns : List Nat) (broke : Day) :
    List Change :=
  (p.tree.itemsAt turns [] 0 p.start).filterMap fun (place, since, i) =>
    let earlier (first last : Day) : Option Change :=
      shortestMove mode p σ turns place (min (reach first last) (first - since).toNat) (first - ·)
    match i.fact with
    | .bill first last _ =>
      if broke < first then none
      else
        let times := (monthly first last).length - 1
        let fits := (List.range (reach first last + 1)).filter fun (n : Nat) =>
          monthLater (first + n) times ≤ p.stop
        shortestMove mode p σ turns place (fits.getLastD 0) (first + ·)
    | .income first last .. => earlier first last
    | .help _ day .. => earlier day day
    | _ => none

mutual
/-- The choices along some turns, each with the option taken there and the number of its options. -/
def Tree.choicesAt : Tree → (turns : List Nat) → List (Nat × Nat × Nat)
  | .stop, _ => []
  | .step _ next, turns => next.choicesAt turns
  | .choice id _ options, turns =>
    let turn := turns.headD 0
    (id, turn, options.count) :: options.choicesIn turn turns.tail
  | .event _ _ outcomes, turns => outcomes.choicesIn (turns.headD 0) turns.tail
def Forest.choicesIn : Forest → (turn : Nat) → (turns : List Nat) → List (Nat × Nat × Nat)
  | .nil, _, _ => []
  | .cons _ _ t rest, turn, turns =>
    if turn = 0 ∨ rest.isNil then t.choicesAt turns else rest.choicesIn (turn - 1) turns
/-- The number of options. -/
def Forest.count : Forest → Nat
  | .nil => 0
  | .cons _ _ _ rest => rest.count + 1
end

/-- Other picks at the choices along some turns, and options to do without. -/
def choicesToTry (mode : Mode) (p : Plan) (σ : Settled) (turns : List Nat) : List Change :=
  (p.tree.choicesAt turns).flatMap fun (id, taken, count) =>
    let all := List.range count
    if (σ id).isSome then (all.filter (· ≠ taken)).map (.pick id)
    else
      let bad := all.filter fun n => !(Change.pick id n).works mode p σ
      if bad.length < count then [.drop id bad] else []

/-- A branch that goes broke, and what would stop that. -/
structure Trouble where
  /-- What the fixes achieve: `right` if no choices keep the plan safe as it is. -/
  mode : Mode
  turns : List Nat
  day : Day
  short : Cents
  fixes : List Change

/-- Finds a branch that goes broke and some fixes, if there is such a branch. If the right choices
would keep the plan safe, the branch is one that other choices lead to. -/
def trouble (p : Plan) (σ : Settled) : Option Trouble :=
  let mode := if withRightChoices p σ then .worst else .right
  let found := safeFound mode p σ
  (firstFailPlace p (found.fill σ)).map fun (turns, day, short) =>
    let tries := choicesToTry mode p σ turns ++ [.addMoney (-found.value)] ++
      movesToTry mode p σ turns day
    { mode, turns, day, short, fixes := fixes mode p σ tries }

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Fixes.lean -/

section

/-! # Every fix that is offered works -/

namespace Rainproof

theorem fixes_work (mode : Mode) (p : Plan) (σ : Settled) (tries : List Change) (c : Change)
    (h : c ∈ fixes mode p σ tries) :
    (c.plan p).valid ∧ match mode with
      | .worst => ∀ τ : Picks, τ.Extends (c.picks σ) → NeverBroke (c.plan p) τ
      | .right => ∃ τ : Picks, τ.Extends (c.picks σ) ∧ NeverBroke (c.plan p) τ := by
  have works := (List.mem_filter.mp h).2
  unfold Change.works at works
  cases mode <;> simp only [Bool.and_eq_true] at works
  · exact ⟨works.1, (withRightChoices_iff _ works.1 _).mp works.2⟩
  · exact ⟨works.1, (always_iff _ works.1 _).mp works.2⟩

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Best.lean -/

section

/-!
# Choosing for the user

Goes through the tree once. At an open choice it keeps the option that is best for the goal, and at
an event it puts the outcomes together. This works because what is picked after one outcome does not
matter after another.
-/

namespace Rainproof

/-- How the scores after the outcomes of an event make one score. -/
inductive Join where
  | average
  | lowest
deriving DecidableEq

/-- Adds one outcome, with its share of the chance, to the score of those that come after it. -/
def Join.add (join : Join) (share one : Rat) : (rest : Option Rat) → Rat
  | none => match join with
    | .average => share * one
    | .lowest => one
  | some rest => match join with
    | .average => share * one + rest
    | .lowest => min one rest

/-- What was found: how good it is, and the picks at open choices that lead to it. `tie` decides
between equal scores. No theorem is about it. -/
structure Best where
  score : Rat
  tie : Rat
  picks : List (Nat × Nat)

def Best.beats (b c : Best) : Bool :=
  decide (c.score < b.score) || (decide (c.score = b.score) && decide (c.tie ≤ b.tie))

/-- The score and the tie-break of a path, or `none` if it is not allowed. -/
abbrev Worth := Path → Option (Rat × Rat)

/-- What is found where nothing more happens. -/
def atEnd (worth : Worth) : Option Best := (worth Path.done).map fun (s, t) => ⟨s, t, []⟩

mutual
/-- The best that open choices can do. `none` means that nothing is allowed. -/
def Tree.best (join : Join) (σ : Settled) : Worth → Tree → Option Best
  | worth, .stop => atEnd worth
  | worth, .step items next => next.best join σ (fun q => worth (q.after items))
  | worth, .choice id _ options =>
    match σ id with
    | some n => options.bestPicked join σ worth n
    | none => (options.bestOpen join σ worth 0).map fun (n, b) => { b with picks := (id, n) :: b.picks }
  | worth, .event _ _ outcomes => outcomes.bestOf join σ worth outcomes.total
def Forest.bestPicked (join : Join) (σ : Settled) : Worth → Forest → Nat → Option Best
  | worth, .nil, _ => atEnd worth
  | worth, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.best join σ (fun q => worth (q.via label))
    else rest.bestPicked join σ worth (n - 1)
/-- Tries every option. The first of these options has the number `n`. -/
def Forest.bestOpen (join : Join) (σ : Settled) : Worth → Forest → (n : Nat) → Option (Nat × Best)
  | worth, .nil, n => (atEnd worth).map (n, ·)
  | worth, .cons label _ t rest, n =>
    let one := t.best join σ (fun q => worth (q.via label))
    if rest.isNil then one.map (n, ·)
    else
      match one, rest.bestOpen join σ worth (n + 1) with
      | none, other => other
      | some b, none => some (n, b)
      | some b, some (m, c) => if b.beats c then some (n, b) else some (m, c)
def Forest.bestOf (join : Join) (σ : Settled) : Worth → Forest → (total : Nat) → Option Best
  | worth, .nil, _ => atEnd worth
  | worth, .cons label w t rest, total =>
    match t.best join σ (fun q => worth (q.byChance label w total)) with
    | none => none
    | some one =>
      let share : Rat := (w : Rat) / total
      if rest.isNil then
        some { one with score := join.add share one.score none, tie := share * one.tie }
      else
        match rest.bestOf join σ worth total with
        | none => none
        | some others => some {
            score := join.add share one.score (some others.score)
            tie := share * one.tie + others.tie
            picks := one.picks ++ others.picks }
end

/-- Settles every open choice: as found, or else with the first option. -/
def Best.fill (b : Best) (σ : Settled) : Picks := fun id => (σ id).getD ((b.picks.lookup id).getD 0)

/-! ## The goals -/

def Goal.join : Goal → Join
  | .safest => .lowest
  | _ => .average

/-- What one path is worth for a goal. Between plans that are equally good, the one that leaves more
money on average is chosen, or the one with more free time. -/
def Goal.worth (g : Goal) (p : Plan) (weeks : List Week) (wishes : List Wish) : Worth := fun q =>
  let b := p.branch q
  if (b.breaks weeks p.rules).isSome then none
  else
    let broke := (b.firstShort p.floor).isSome
    let wealth : Rat := (b.finalQuick : Rat) + b.wished weeks wishes
    match g with
    | .richest => if broke then none else some (wealth, -b.busy)
    | .leastRisk => some (if broke then -1 else 0, wealth)
    | .safest => some (b.finalQuick, wealth)
    | .freest => if broke then none else some (-b.busy, wealth)

/-- **Check 9.** The best choices for a goal, keeping what is settled, or `none` if no choices are
allowed. -/
def best (g : Goal) (p : Plan) (wishes : List Wish) (σ : Settled) : Option Picks :=
  let weeks := p.weeks
  (p.tree.best g.join σ (g.worth p weeks wishes)).map (·.fill σ)

/-! ## The goal with a limit on the chance of going broke

First, all the trade-offs between risk and money are listed, leaving out those that are worse than
another in both. If there are too many, each cent of a chance is given a price instead: the best plan
at that price gives a bound that no plan within the limit can pass. -/

/-- One trade-off, and the picks that lead to it. -/
structure Trade where
  risk : Rat
  score : Rat
  picks : List (Nat × Nat)

/-- Keeps each trade-off that has a higher score than all those before it. -/
def sweep : List Trade → (most : Option Rat) → List Trade
  | [], _ => []
  | x :: xs, most =>
    if most.all (· < x.score) then x :: sweep xs (some x.score) else sweep xs most

/-- Leaves out the trade-offs that are no better than another in both. -/
def prune (xs : List Trade) : List Trade :=
  sweep (xs.mergeSort fun x y => decide (x.risk ≤ y.risk)) none

/-- Prunes a list, and gives up if it is still longer than `most`. -/
def pruneTo (most : Nat) (xs : List Trade) : Option (List Trade) :=
  let kept := prune xs
  if kept.length ≤ most then some kept else none

/-- The trade-off where nothing more happens. -/
def tradeAt (worth : Worth) : List Trade :=
  match worth Path.done with
  | some (risk, score) => [⟨risk, score, []⟩]
  | none => []

mutual
/-- The trade-offs that open choices give. Here a path is worth its risk and its score. `none` means
that there are too many. -/
def Tree.trades (most : Nat) (σ : Settled) : Worth → Tree → Option (List Trade)
  | worth, .stop => some (tradeAt worth)
  | worth, .step items next => next.trades most σ (fun q => worth (q.after items))
  | worth, .choice id _ options =>
    match σ id with
    | some n => options.tradesPicked most σ worth n
    | none => (options.tradesOpen most σ id worth 0).bind (pruneTo most)
  | worth, .event _ _ outcomes => outcomes.tradesOf most σ worth outcomes.total
def Forest.tradesPicked (most : Nat) (σ : Settled) : Worth → Forest → Nat → Option (List Trade)
  | worth, .nil, _ => some (tradeAt worth)
  | worth, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.trades most σ (fun q => worth (q.via label))
    else rest.tradesPicked most σ worth (n - 1)
def Forest.tradesOpen (most : Nat) (σ : Settled) (id : Nat) :
    Worth → Forest → (n : Nat) → Option (List Trade)
  | worth, .nil, n => some ((tradeAt worth).map fun x => { x with picks := (id, n) :: x.picks })
  | worth, .cons label _ t rest, n =>
    match t.trades most σ (fun q => worth (q.via label)) with
    | none => none
    | some one =>
      let one := one.map fun x => { x with picks := (id, n) :: x.picks }
      if rest.isNil then some one
      else (rest.tradesOpen most σ id worth (n + 1)).map (one ++ ·)
def Forest.tradesOf (most : Nat) (σ : Settled) :
    Worth → Forest → (total : Nat) → Option (List Trade)
  | worth, .nil, _ => some (tradeAt worth)
  | worth, .cons label w t rest, total =>
    match t.trades most σ (fun q => worth (q.byChance label w total)) with
    | none => none
    | some one =>
      let share : Rat := (w : Rat) / total
      let one := one.map fun x => { x with risk := share * x.risk, score := share * x.score }
      if rest.isNil then some one
      else
        match rest.tradesOf most σ worth total with
        | none => none
        | some others => pruneTo most <| one.flatMap fun x => others.map fun y =>
            { risk := x.risk + y.risk, score := x.score + y.score, picks := x.picks ++ y.picks }
end

/-- What a path is worth when a chance has a price: its risk and its wealth. -/
def riskWorth (p : Plan) (weeks : List Week) (wishes : List Wish) : Worth := fun q =>
  let b := p.branch q
  if (b.breaks weeks p.rules).isSome then none
  else some (if (b.firstShort p.floor).isSome then 1 else 0,
    (b.finalQuick : Rat) + b.wished weeks wishes)

/-- What a path is worth when going broke for certain costs `price`. -/
def pricedWorth (p : Plan) (weeks : List Week) (wishes : List Wish) (price : Rat) : Worth := fun q =>
  (riskWorth p weeks wishes q).map fun (risk, score) => (score - price * risk, -risk)

/-- Average final money and wishes, from paths as the program sees them. -/
def wealthQuick (p : Plan) (weeks : List Week) (wishes : List Wish) (σ : Picks) : Rat :=
  p.tree.average σ fun q => ((p.branch q).finalQuick : Rat) + (p.branch q).wished weeks wishes

/-- A plan within the limit, and a bound that no other plan within it passes. -/
structure Within where
  picks : Picks
  score : Rat
  bound : Rat

/-- The best of some plans, looking only at those within the limit. -/
def bestWithinOf (p : Plan) (weeks : List Week) (wishes : List Wish) (most : Rat) :
    List Picks → Option (Picks × Rat)
  | [] => none
  | τ :: more =>
    let rest := bestWithinOf p weeks wishes most more
    if checkRules p τ && decide (chanceBroke p τ ≤ most) then
      let score := wealthQuick p weeks wishes τ
      match rest with
      | some (_, other) => if other ≤ score then some (τ, score) else rest
      | none => some (τ, score)
    else rest

/-- The highest of some numbers. -/
def highest : List Rat → Option Rat
  | [] => none
  | x :: xs => some (match highest xs with | some y => max x y | none => x)

/-- The plans that are best at some prices, and the lowest bound that these prices give. -/
def atPrices (p : Plan) (weeks : List Week) (wishes : List Wish) (most : Rat) (σ : Settled) :
    List Rat → List Picks × Option Rat
  | [] => ([], none)
  | price :: more =>
    let (plans, bound) := atPrices p weeks wishes most σ more
    match p.tree.best .average σ (pricedWorth p weeks wishes price) with
    | none => (plans, bound)
    | some b =>
      let here := b.score + price * most
      (b.fill σ :: plans, some (match bound with | some x => min x here | none => here))

/-- Prices to try: zero, and then each one four times the last. Any list of prices that are not
negative gives a right bound, and more prices give a closer one. -/
def prices : List Rat := 0 :: (List.range 16).map fun (k : Nat) => ((4 ^ (k + 2) : Nat) : Rat)

/-- Plans worth trying, and a bound for every plan within the limit. -/
def tryWithin (p : Plan) (weeks : List Week) (wishes : List Wish) (most : Rat) (σ : Settled)
    (size : Nat) : List Picks × Option Rat :=
  match p.tree.trades size σ (riskWorth p weeks wishes) with
  | some trades =>
    let within := trades.filter fun x => decide (x.risk ≤ most)
    (within.map fun x => (⟨x.score, 0, x.picks⟩ : Best).fill σ, highest (within.map (·.score)))
  | none => atPrices p weeks wishes most σ prices

/-- **The goal with a limit.** The highest average wealth when the chance of going broke is at most
`most`. `none` means that no choices are within the limit. The plan found is the best when its score
is the bound. -/
def bestWithin (p : Plan) (wishes : List Wish) (most : Rat) (σ : Settled) (size : Nat := 60) :
    Option Within :=
  let weeks := p.weeks
  match best .leastRisk p wishes σ with
  | none => none
  | some safest =>
    if most < chanceBroke p safest then none
    else
      let (plans, bound) := tryWithin p weeks wishes most σ size
      match bestWithinOf p weeks wishes most (safest :: plans), bound with
      | some (τ, score), some bound => some ⟨τ, score, bound⟩
      | _, _ => none

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Alike.lean -/

section

/-!
# The checks when choices look alike

The checks with open choices find what is right at each choice by itself. A user who cannot tell two choices
apart may not be able to do that, because the right options may differ.

So what the user picks for a look that several choices share is settled first, in every way that makes a
difference. After that, every choice that is still open has a look of its own, and the checks for such plans can
be used. This is the rule *by cases* of `Rainproof/Lative/Alike.lean`. The number of tries grows quickly: each
shared look multiplies it by the number of options.
-/

namespace Rainproof

/-- The number of the last option. Every higher number means the same option. -/
def Forest.last : Forest → Nat
  | .nil => 0
  | .cons _ _ _ rest => if rest.isNil then 0 else rest.last + 1

mutual
/-- The choices that the user can still come to, each with the number of its last option. -/
def Tree.ahead (σ : Settled) : Tree → List (Nat × Nat)
  | .stop => []
  | .step _ next => next.ahead σ
  | .choice id _ options =>
    (id, options.last) :: match σ id with
      | some n => options.aheadPicked σ n
      | none => options.aheadAll σ
  | .event _ _ outcomes => outcomes.aheadAll σ
def Forest.aheadPicked (σ : Settled) : Forest → Nat → List (Nat × Nat)
  | .nil, _ => []
  | .cons _ _ t rest, n => if n = 0 ∨ rest.isNil then t.ahead σ else rest.aheadPicked σ (n - 1)
def Forest.aheadAll (σ : Settled) : Forest → List (Nat × Nat)
  | .nil => []
  | .cons _ _ t rest => t.ahead σ ++ rest.aheadAll σ
end

/-- Those of them that have the look `c`, when the user has settled `σ`. -/
def Tree.sharing (looks : Looks) (t : Tree) (σ : Settled) (c : Nat) : List (Nat × Nat) :=
  (t.ahead (σ.seeing looks)).filter fun x => looks x.1 = c

/-- Every way to settle those of the looks `cs` that several choices share. -/
def Tree.tries (looks : Looks) (t : Tree) : (cs : List Nat) → Settled → List Settled
  | [], σ => [σ]
  | c :: cs, σ =>
    let sharing := t.sharing looks σ c
    if σ c = none ∧ 1 < sharing.length then
      (List.range (sharing.foldr (fun x n => max x.2 n) 0 + 1)).flatMap fun n =>
        t.tries looks cs (σ.also c n)
    else t.tries looks cs σ

/-- What the user may settle, so that no two choices that they can still come to share an open look. -/
def Plan.tries (p : Plan) (looks : Looks) (σ : Settled) : List Settled :=
  p.tree.tries looks (p.tree.choices.map looks).eraseDups σ

/-- The highest of some amounts. -/
def highestOf : List Cents → Cents
  | [] => 0
  | x :: xs => if xs.isEmpty then x else max x (highestOf xs)

/-- **Check 2 when choices look alike.** Safe to spend if the user then makes the right choices, picking the
same at choices that look alike. -/
def safeAlike (p : Plan) (looks : Looks) (σ : Settled) : Cents :=
  highestOf ((p.tries looks σ).map fun σ' => safeRight p (σ'.seeing looks))

/-- **The same without the overdraft.** -/
def safeOwnAlike (p : Plan) (looks : Looks) (σ : Settled) : Cents :=
  highestOf ((p.tries looks σ).map fun σ' => safeOwnRight p (σ'.seeing looks))

/-- **Check 1 when choices look alike.** -/
def withAlikeChoices (p : Plan) (looks : Looks) (σ : Settled) : Bool :=
  decide (0 ≤ safeAlike p looks σ)

/-- **Check 3 when choices look alike.** The best that the lowest final money can be. -/
def worstAlike (p : Plan) (looks : Looks) (σ : Settled) : Cents :=
  highestOf ((p.tries looks σ).map fun σ' => worstRight p (σ'.seeing looks))

/-- **Check 7 when choices look alike.** The rules hold if the user makes the right choices. -/
def rulesAlike (p : Plan) (looks : Looks) (σ : Settled) : Bool :=
  (p.tries looks σ).any fun σ' => rulesRight p (σ'.seeing looks)

/-- The best that some tries find, and the try that finds it. -/
def bestOfTries (found : Settled → Option Best) : List Settled → Option (Settled × Best)
  | [] => none
  | σ :: more =>
    match found σ, bestOfTries found more with
    | none, other => other
    | some b, none => some (σ, b)
    | some b, some (σ', c) => if b.beats c then some (σ, b) else some (σ', c)

/-- What the user picks for each look, when `τ` says what they pick at each choice that they can still come to
and none of these share an open look. -/
def Plan.byLook (p : Plan) (looks : Looks) (σ : Settled) (τ : Picks) : Picks := fun c =>
  (σ c).getD (((p.tree.sharing looks σ c).head?.map fun x => τ x.1).getD 0)

/-- **Check 9 when choices look alike.** The best picks for a goal, keeping what is settled, or `none` if no picks
are allowed. They say what to pick for each look. -/
def bestAlike (g : Goal) (p : Plan) (wishes : List Wish) (looks : Looks) (σ : Settled) : Option Picks :=
  let worth := g.worth p p.weeks wishes
  (bestOfTries (fun σ' => p.tree.best g.join (σ'.seeing looks) worth) (p.tries looks σ)).map
    fun (σ', b) => p.byLook looks σ' (b.fill (σ'.seeing looks))

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Best.lean -/

section

/-!
# The best plan is the best

First for any way to score a path, then for each goal.
-/

namespace Rainproof

/-! ## The score of given picks -/

mutual
/-- The score that picks give, joined at each event. -/
def Tree.total (join : Join) (τ : Picks) : (value : Path → Rat) → Tree → Rat
  | value, .stop => value Path.done
  | value, .step items next => next.total join τ (fun q => value (q.after items))
  | value, .choice id _ options => options.totalPicked join τ value (τ id)
  | value, .event _ _ outcomes => outcomes.totalOf join τ value outcomes.total
def Forest.totalPicked (join : Join) (τ : Picks) : (value : Path → Rat) → Forest → Nat → Rat
  | value, .nil, _ => value Path.done
  | value, .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then t.total join τ (fun q => value (q.via label))
    else rest.totalPicked join τ value (n - 1)
def Forest.totalOf (join : Join) (τ : Picks) : (value : Path → Rat) → Forest → (sum : Nat) → Rat
  | value, .nil, _ => value Path.done
  | value, .cons label w t rest, sum =>
    join.add ((w : Rat) / sum) (t.total join τ (fun q => value (q.byChance label w sum)))
      (if rest.isNil then none else some (rest.totalOf join τ value sum))
end

mutual
theorem Tree.total_average (τ : Picks) : (t : Tree) → (value : Path → Rat) →
    t.total .average τ value = t.average τ value
  | .stop, _ => rfl
  | .step _ next, _ => by simpa only [Tree.total, Tree.average] using next.total_average τ _
  | .choice _ _ options, _ => by
    simpa only [Tree.total, Tree.average] using options.totalPicked_average τ _ _
  | .event _ _ .nil, _ => by simp [Tree.total, Tree.average, Forest.totalOf, Forest.isNil]
  | .event _ _ (.cons l w t rest), _ => by
    simpa [Tree.total, Tree.average, Forest.isNil] using
      (Forest.cons l w t rest).totalOf_average τ _ _ rfl
theorem Forest.totalPicked_average (τ : Picks) : (f : Forest) → (value : Path → Rat) → (n : Nat) →
    f.totalPicked .average τ value n = f.averagePicked τ value n
  | .nil, _, _ => rfl
  | .cons _ _ t rest, value, n => by
    simp only [Forest.totalPicked, Forest.averagePicked, t.total_average τ,
      rest.totalPicked_average τ]
theorem Forest.totalOf_average (τ : Picks) : (f : Forest) → (value : Path → Rat) → (sum : Nat) →
    f.isNil = false → f.totalOf .average τ value sum = f.averageOf τ value sum
  | .cons _ _ t rest, value, sum, _ => by
    simp only [Forest.totalOf, Forest.averageOf, t.total_average τ]
    cases rest with
    | nil => simp [Forest.isNil, Join.add, Forest.averageOf, Rat.add_zero]
    | cons l w u more =>
      have := (Forest.cons l w u more).totalOf_average τ value sum rfl
      simp only [Forest.isNil, Bool.false_eq_true, ite_false, Join.add, this]
end

theorem min_cast (x y : Int) : min (x : Rat) (y : Rat) = ((min x y : Int) : Rat) := by
  by_cases h : x ≤ y
  · rw [Int.min_eq_left h, show min (x : Rat) y = x from ite_eq_left (by exact_mod_cast h)]
  · rw [Int.min_eq_right (by omega), show min (x : Rat) y = y from ite_eq_right (by
      intro le; exact h (by exact_mod_cast le))]

mutual
theorem Tree.total_lowest (τ : Picks) : (t : Tree) → (value : Path → Int) →
    t.total .lowest τ (fun q => (value q : Rat)) = (t.least τ value : Rat)
  | .stop, _ => rfl
  | .step _ next, _ => by simpa only [Tree.total, Tree.least] using next.total_lowest τ _
  | .choice _ _ options, _ => by
    simpa only [Tree.total, Tree.least] using options.totalPicked_lowest τ _ _
  | .event _ _ outcomes, _ => by
    simpa only [Tree.total, Tree.least] using outcomes.totalOf_lowest τ _ _
theorem Forest.totalPicked_lowest (τ : Picks) : (f : Forest) → (value : Path → Int) → (n : Nat) →
    f.totalPicked .lowest τ (fun q => (value q : Rat)) n = (f.leastPicked τ value n : Rat)
  | .nil, _, _ => rfl
  | .cons label _ t rest, value, n => by
    simp only [Forest.totalPicked, Forest.leastPicked, rest.totalPicked_lowest τ,
      t.total_lowest τ (fun q => value (q.via label))]
    split <;> rfl
theorem Forest.totalOf_lowest (τ : Picks) : (f : Forest) → (value : Path → Int) → (sum : Nat) →
    f.totalOf .lowest τ (fun q => (value q : Rat)) sum = (f.leastOf τ value sum : Rat)
  | .nil, _, _ => rfl
  | .cons label w t rest, value, sum => by
    simp only [Forest.totalOf, Forest.leastOf, rest.totalOf_lowest τ,
      t.total_lowest τ (fun q => value (q.byChance label w sum))]
    split
    · rfl
    · exact min_cast _ _
end

/-! ## What a search finds -/

/-- The score of a path, or zero if it is not allowed. -/
def Worth.score (worth : Worth) (q : Path) : Rat := ((worth q).map (·.1)).getD 0

/-- Every one of these paths is allowed. -/
def Worth.All (worth : Worth) (paths : List Path) : Prop := ∀ q ∈ paths, (worth q).isSome

theorem Worth.all_map {worth : Worth} {f : Path → Path} {paths : List Path} :
    worth.All (paths.map f) ↔ Worth.All (fun q => worth (f q)) paths := by
  simp [Worth.All]

theorem Worth.all_append {worth : Worth} {ps qs : List Path} :
    worth.All (ps ++ qs) ↔ worth.All ps ∧ worth.All qs := by
  simp only [Worth.All, List.mem_append]
  exact ⟨fun h => ⟨fun q m => h q (.inl m), fun q m => h q (.inr m)⟩,
    fun h q m => m.elim (h.1 q) (h.2 q)⟩

theorem Worth.all_done {worth : Worth} : worth.All [Path.done] ↔ (worth Path.done).isSome := by
  simp [Worth.All]

/-- For picks that keep to `σ`: if nothing was found they are not allowed, and if something was
found they do no better, and just as well if they follow it. -/
def Found' (found : Option Best) (τ : Picks) (allowed : Prop) (score : Rat) : Prop :=
  match found with
  | none => ¬ allowed
  | some b => (allowed → score ≤ b.score) ∧ (τ.Follows b.picks → allowed ∧ score = b.score)

theorem atEnd_spec (worth : Worth) (τ : Picks) :
    Found' (atEnd worth) τ (worth.All [Path.done])
      (worth.score Path.done) := by
  rw [Worth.all_done, atEnd]
  cases h : worth Path.done with
  | none => simp [Found']
  | some x => simp [Found', Worth.score, h]

theorem Best.beats_score {b c : Best} (h : b.beats c) : c.score ≤ b.score := by
  simp only [Best.beats, Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq] at h
  rcases h with h | h
  · exact Rat.le_of_lt h
  · exact h.1 ▸ Rat.le_refl

theorem Best.not_beats_score {b c : Best} (h : ¬ b.beats c) : b.score ≤ c.score := by
  apply Rat.not_lt.mp
  intro less
  exact h (by simp [Best.beats, less])

theorem share_nonneg (w sum : Nat) : (0 : Rat) ≤ (w : Rat) / sum := by
  have inverse : (0 : Rat) ≤ (sum : Rat)⁻¹ := by
    by_cases zero : sum = 0
    · subst zero
      show (0 : Rat) ≤ (0 : Rat)⁻¹
      rw [Rat.inv_zero]
      exact Rat.le_refl
    · exact Rat.le_of_lt (Rat.inv_pos.mpr (by exact_mod_cast Nat.pos_of_ne_zero zero))
  rw [Rat.div_def]
  exact Rat.mul_nonneg (by exact_mod_cast Nat.zero_le w) inverse

theorem Join.add_mono (join : Join) {share x y : Rat} (h : 0 ≤ share) (le : x ≤ y) :
    ∀ {r s : Option Rat}, (r = none ∧ s = none ∨ ∃ a b, r = some a ∧ s = some b ∧ a ≤ b) →
      join.add share x r ≤ join.add share y s := by
  intro r s hrs
  have mul := Rat.mul_le_mul_of_nonneg_left le h
  rcases hrs with ⟨rfl, rfl⟩ | ⟨a, b, rfl, rfl, ab⟩
  · cases join
    · exact mul
    · exact le
  · cases join
    · show share * x + a ≤ share * y + b
      grind
    · show (if x ≤ a then x else a) ≤ (if y ≤ b then y else b)
      grind

mutual
theorem Tree.best_spec (join : Join) {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (t : Tree) →
    (worth : Worth) →
    Found' (t.best join σ worth) τ (worth.All (t.paths τ)) (t.total join τ worth.score)
  | .stop, worth => by
    simpa only [Tree.best, Tree.paths, Tree.total] using atEnd_spec worth τ
  | .step items next, worth => by
    simp only [Tree.best, Tree.paths, Tree.total, Worth.all_map]
    exact next.best_spec join h _
  | .choice id _ options, worth => by
    simp only [Tree.best, Tree.paths, Tree.total]
    split
    · rename_i n e
      rw [h id n e]
      exact options.bestPicked_spec join h worth n
    · have key := options.bestOpen_spec join h worth 0
      revert key
      cases options.bestOpen join σ worth 0 with
      | none => intro key; exact key (τ id)
      | some r =>
        rintro ⟨_, all, best⟩
        refine ⟨all (τ id), fun follows => ?_⟩
        have pick : τ id = r.1 := follows (id, _) (by simp)
        rw [pick]
        exact best fun x hx => follows x (by simp [hx])
  | .event _ _ .nil, worth => by
    simpa [Tree.best, Tree.paths, Tree.total, Forest.bestOf, Forest.totalOf, Forest.isNil] using
      atEnd_spec worth τ
  | .event _ _ (.cons l w t rest), worth => by
    simp only [Tree.best, Tree.paths, Tree.total, Forest.isNil, Bool.false_eq_true, ite_false]
    exact (Forest.cons l w t rest).bestOf_spec join h worth _ rfl
theorem Forest.bestPicked_spec (join : Join) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (worth : Worth) → (n : Nat) →
    Found' (f.bestPicked join σ worth n) τ (worth.All (f.picked τ n))
      (f.totalPicked join τ worth.score n)
  | .nil, worth, _ => by
    simpa only [Forest.bestPicked, Forest.picked, Forest.totalPicked] using atEnd_spec worth τ
  | .cons _ _ t rest, worth, n => by
    simp only [Forest.bestPicked, Forest.picked, Forest.totalPicked]
    split
    · simp only [Worth.all_map]; exact t.best_spec join h _
    · exact rest.bestPicked_spec join h worth _
theorem Forest.bestOpen_spec (join : Join) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (worth : Worth) → (n : Nat) →
    match f.bestOpen join σ worth n with
    | none => ∀ i, ¬ worth.All (f.picked τ i)
    | some (m, b) => n ≤ m ∧
        (∀ i, worth.All (f.picked τ i) → f.totalPicked join τ worth.score i ≤ b.score) ∧
        (τ.Follows b.picks → worth.All (f.picked τ (m - n)) ∧
          f.totalPicked join τ worth.score (m - n) = b.score)
  | .nil, worth, n => by
    have := atEnd_spec worth τ
    simp only [Forest.bestOpen, Forest.picked, Forest.totalPicked, atEnd] at this ⊢
    revert this
    cases (worth Path.done) with
    | none => intro this i; exact this
    | some x => intro this; exact ⟨Nat.le_refl _, fun _ => this.1, this.2⟩
  | .cons label _ t rest, worth, n => by
    have one := t.best_spec join h (fun q => worth (q.via label))
    have others := rest.bestOpen_spec join h worth (n + 1)
    simp only [Forest.bestOpen, Forest.picked, Forest.totalPicked]
    by_cases last : rest.isNil
    · simp only [last, or_true, ite_true, Worth.all_map]
      revert one
      cases t.best join σ (fun q => worth (q.via label)) with
      | none => intro one i; exact one
      | some b => intro one; exact ⟨Nat.le_refl _, fun _ => one.1, one.2⟩
    · simp only [last]
      revert one others
      cases t.best join σ (fun q => worth (q.via label)) with
      | none =>
        cases rest.bestOpen join σ worth (n + 1) with
        | none =>
          intro one others i
          simp only [Bool.false_eq_true, or_false]
          split
          · rw [Worth.all_map]; exact one
          · exact others _
        | some r =>
          rintro one ⟨after, all, best⟩
          refine ⟨by omega, fun i => ?_, fun follows => ?_⟩
          · simp only [Bool.false_eq_true, or_false]
            split
            · rw [Worth.all_map]; intro yes; exact absurd yes one
            · exact all _
          · rw [ite_eq_right (by simp; omega), ite_eq_right (by simp; omega), Nat.sub_sub]
            exact best follows
      | some b =>
        cases rest.bestOpen join σ worth (n + 1) with
        | none =>
          intro one others
          refine ⟨Nat.le_refl _, fun i => ?_, fun follows => ?_⟩
          · simp only [Bool.false_eq_true, or_false]
            split
            · rw [Worth.all_map]; exact one.1
            · intro yes; exact absurd yes (others _)
          · simp only [Nat.sub_self, true_or, ite_true, Worth.all_map]
            exact one.2 follows
        | some r =>
          rintro one ⟨after, all, best⟩
          simp only [Bool.false_eq_true, ite_false]
          by_cases first : b.beats r.2
          · rw [ite_eq_left first]
            refine ⟨Nat.le_refl _, fun i => ?_, fun follows => ?_⟩
            · simp only [or_false]
              split
              · rw [Worth.all_map]; exact one.1
              · intro yes; exact Rat.le_trans (all _ yes) (Best.beats_score first)
            · simp only [Nat.sub_self, true_or, ite_true, Worth.all_map]
              exact one.2 follows
          · rw [ite_eq_right first]
            refine ⟨by omega, fun i => ?_, fun follows => ?_⟩
            · simp only [or_false]
              split
              · rw [Worth.all_map]
                intro yes; exact Rat.le_trans (one.1 yes) (Best.not_beats_score first)
              · exact all _
            · rw [ite_eq_right (by simp; omega), ite_eq_right (by simp; omega), Nat.sub_sub]
              exact best follows
theorem Forest.bestOf_spec (join : Join) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (worth : Worth) → (sum : Nat) → f.isNil = false →
    Found' (f.bestOf join σ worth sum) τ (worth.All (f.outcomes τ sum))
      (f.totalOf join τ worth.score sum)
  | .cons label w t rest, worth, sum, _ => by
    have one := t.best_spec join h (fun q => worth (q.byChance label w sum))
    have share := share_nonneg w sum
    simp only [Forest.bestOf, Forest.outcomes, Forest.totalOf, Worth.all_append, Worth.all_map]
    revert one
    cases t.best join σ (fun q => worth (q.byChance label w sum)) with
    | none => intro one yes; exact one yes.1
    | some b =>
      intro one
      by_cases last : rest.isNil
      · have none_ : rest.outcomes τ sum = [] := by
          cases rest with
          | nil => rfl
          | cons => simp [Forest.isNil] at last
        have nothing : worth.All [] := by simp [Worth.All]
        simp only [last, ite_true, none_]
        refine ⟨fun yes => join.add_mono share (one.1 yes.1) (.inl ⟨rfl, rfl⟩), fun follows => ?_⟩
        have ⟨yes, eq⟩ := one.2 follows
        exact ⟨⟨yes, nothing⟩, by
          show join.add _ (t.total join τ (Worth.score fun q => worth (q.byChance label w sum))) _ = _
          rw [eq]⟩
      · have others := rest.bestOf_spec join h worth sum (by simpa using last)
        simp only [last]
        revert others
        cases rest.bestOf join σ worth sum with
        | none => intro others yes; exact others yes.2
        | some c =>
          intro others
          refine ⟨fun yes => join.add_mono share (one.1 yes.1)
            (.inr ⟨_, _, rfl, rfl, others.1 yes.2⟩), fun follows => ?_⟩
          have ⟨yes₁, eq₁⟩ := one.2 fun x hx => follows x (by simp [hx])
          have ⟨yes₂, eq₂⟩ := others.2 fun x hx => follows x (by simp [hx])
          refine ⟨⟨yes₁, yes₂⟩, ?_⟩
          show join.add _ (t.total join τ (Worth.score fun q => worth (q.byChance label w sum)))
            (some (rest.totalOf join τ worth.score sum)) = _
          rw [eq₁, eq₂]
end

/-! ## The picks that are found -/

/-- Every pick is at an open choice of the tree, and there is at most one for each. -/
def Fresh (picks : List (Nat × Nat)) (σ : Settled) (choices : List Nat) : Prop :=
  (picks.map (·.1)).Nodup ∧ ∀ x ∈ picks, x.1 ∈ choices ∧ σ x.1 = none

theorem Fresh.nil {σ : Settled} {choices : List Nat} : Fresh [] σ choices := by simp [Fresh]

theorem Fresh.mono {picks : List (Nat × Nat)} {σ : Settled} {ids ids' : List Nat}
    (h : Fresh picks σ ids) (sub : ∀ id ∈ ids, id ∈ ids') : Fresh picks σ ids' :=
  ⟨h.1, fun x hx => ⟨sub _ (h.2 x hx).1, (h.2 x hx).2⟩⟩

theorem Fresh.cons {picks : List (Nat × Nat)} {σ : Settled} {ids : List Nat} {id : Nat} (n : Nat)
    (h : Fresh picks σ ids) (new : id ∉ ids) (open_ : σ id = none) :
    Fresh ((id, n) :: picks) σ (id :: ids) := by
  refine ⟨?_, ?_⟩
  · simp only [List.map_cons, List.nodup_cons, List.mem_map, not_exists, not_and]
    exact ⟨fun x hx e => new (e ▸ (h.2 x hx).1), h.1⟩
  · intro x hx
    rcases List.mem_cons.mp hx with rfl | hx
    · exact ⟨by simp, open_⟩
    · exact ⟨by simp [(h.2 x hx).1], (h.2 x hx).2⟩

theorem Fresh.append {ps qs : List (Nat × Nat)} {σ : Settled} {ids ids' : List Nat}
    (hp : Fresh ps σ ids) (hq : Fresh qs σ ids') (apart : ∀ a ∈ ids, ∀ b ∈ ids', a ≠ b) :
    Fresh (ps ++ qs) σ (ids ++ ids') := by
  refine ⟨?_, ?_⟩
  · simp only [List.map_append, List.nodup_append]
    refine ⟨hp.1, hq.1, ?_⟩
    intro a ha b hb
    obtain ⟨x, hx, rfl⟩ := List.mem_map.mp ha
    obtain ⟨y, hy, rfl⟩ := List.mem_map.mp hb
    exact apart _ (hp.2 x hx).1 _ (hq.2 y hy).1
  · intro x hx
    rcases List.mem_append.mp hx with hx | hx
    · exact ⟨by simp [(hp.2 x hx).1], (hp.2 x hx).2⟩
    · exact ⟨by simp [(hq.2 x hx).1], (hq.2 x hx).2⟩

theorem Best.fill_extends (b : Best) (σ : Settled) : (b.fill σ).Extends σ := by
  intro id n h
  simp [Best.fill, h]

theorem Best.fill_follows {b : Best} {σ : Settled} {choices : List Nat}
    (h : Fresh b.picks σ choices) : (b.fill σ).Follows b.picks :=
  Found.fill_follows (found := ⟨0, b.picks⟩) h

theorem atEnd_fresh {worth : Worth} {b : Best} (σ : Settled) (ids : List Nat)
    (h : atEnd worth = some b) : Fresh b.picks σ ids := by
  simp only [atEnd, Option.map_eq_some_iff] at h
  obtain ⟨x, _, rfl⟩ := h
  exact .nil

mutual
theorem Tree.best_fresh (join : Join) (σ : Settled) : (t : Tree) → (worth : Worth) →
    t.choices.Nodup → ∀ b, t.best join σ worth = some b → Fresh b.picks σ t.choices
  | .stop, _, _, b, e => atEnd_fresh σ _ e
  | .step _ next, worth, h, b, e => next.best_fresh join σ _ h b e
  | .choice id _ options, worth, h, b, e => by
    simp only [Tree.best, Tree.choices, List.nodup_cons] at *
    split at e
    · exact (options.bestPicked_fresh join σ worth _ h.2 b e).mono (by simp +contextual)
    · rename_i none_
      simp only [Option.map_eq_some_iff] at e
      obtain ⟨r, e, rfl⟩ := e
      exact (options.bestOpen_fresh join σ worth 0 h.2 r e).cons _ h.1 none_
  | .event _ _ outcomes, worth, h, b, e => outcomes.bestOf_fresh join σ worth _ h b e
theorem Forest.bestPicked_fresh (join : Join) (σ : Settled) : (f : Forest) → (worth : Worth) →
    (n : Nat) → f.choices.Nodup → ∀ b, f.bestPicked join σ worth n = some b →
    Fresh b.picks σ f.choices
  | .nil, _, _, _, _, e => atEnd_fresh σ _ e
  | .cons _ _ t rest, worth, n, h, b, e => by
    simp only [Forest.bestPicked, Forest.choices, List.nodup_append] at *
    split at e
    · exact (t.best_fresh join σ _ h.1 b e).mono (by simp +contextual)
    · exact (rest.bestPicked_fresh join σ worth _ h.2.1 b e).mono (by simp +contextual)
theorem Forest.bestOpen_fresh (join : Join) (σ : Settled) : (f : Forest) → (worth : Worth) →
    (n : Nat) → f.choices.Nodup → ∀ r, f.bestOpen join σ worth n = some r →
    Fresh r.2.picks σ f.choices
  | .nil, _, _, _, _, e => by
    simp only [Forest.bestOpen, Option.map_eq_some_iff] at e
    obtain ⟨b, e, rfl⟩ := e
    exact atEnd_fresh σ _ e
  | .cons label _ t rest, worth, n, h, r, e => by
    simp only [Forest.bestOpen, Forest.choices, List.nodup_append] at *
    have one := t.best_fresh join σ (fun q => worth (q.via label)) h.1
    have others := rest.bestOpen_fresh join σ worth (n + 1) h.2.1
    revert e one others
    cases t.best join σ (fun q => worth (q.via label)) <;>
      cases rest.bestOpen join σ worth (n + 1) <;> intro e one others <;> revert e <;>
      simp only [Option.map_none, Option.map_some] <;> (repeat' split) <;>
      intro e <;> first | contradiction | (injection e with e; subst e) | skip
    all_goals first
      | exact (one _ rfl).mono (by simp +contextual)
      | exact (others _ rfl).mono (by simp +contextual)
theorem Forest.bestOf_fresh (join : Join) (σ : Settled) : (f : Forest) → (worth : Worth) →
    (sum : Nat) → f.choices.Nodup → ∀ b, f.bestOf join σ worth sum = some b →
    Fresh b.picks σ f.choices
  | .nil, _, _, _, _, e => atEnd_fresh σ _ e
  | .cons label w t rest, worth, sum, h, b, e => by
    simp only [Forest.bestOf, Forest.choices, List.nodup_append] at *
    have one := t.best_fresh join σ (fun q => worth (q.byChance label w sum)) h.1
    have others := rest.bestOf_fresh join σ worth sum h.2.1
    revert e one others
    cases t.best join σ (fun q => worth (q.byChance label w sum)) with
    | none => intro e; contradiction
    | some x =>
      by_cases last : rest.isNil
      · simp only [last, ite_true]
        intro e one _
        injection e with e; subst e
        exact (one x rfl).mono (by simp +contextual)
      · simp only [last]
        cases rest.bestOf join σ worth sum with
        | none => intro e; contradiction
        | some y =>
          intro e one others
          injection e with e; subst e
          exact (one x rfl).append (others y rfl) h.2.2
end

/-- What a search finds: its own picks are allowed and reach the score, and no allowed picks that
keep to what is settled do better. If it finds nothing, no picks are allowed. -/
theorem Tree.best_best (join : Join) (σ : Settled) (t : Tree) (worth : Worth) (h : t.choices.Nodup) :
    match t.best join σ worth with
    | none => ∀ τ : Picks, τ.Extends σ → ¬ worth.All (t.paths τ)
    | some b => worth.All (t.paths (b.fill σ)) ∧ t.total join (b.fill σ) worth.score = b.score ∧
        ∀ τ : Picks, τ.Extends σ → worth.All (t.paths τ) → t.total join τ worth.score ≤ b.score := by
  have fresh := t.best_fresh join σ worth h
  have spec := fun (τ : Picks) (hτ : τ.Extends σ) => t.best_spec join hτ worth
  revert fresh spec
  cases t.best join σ worth with
  | none => intro _ spec τ hτ; exact spec τ hτ
  | some b =>
    intro fresh spec
    have own := (spec _ (b.fill_extends σ)).2 (Best.fill_follows (fresh b rfl))
    exact ⟨own.1, own.2, fun τ hτ => (spec τ hτ).1⟩

/-! ## The goals -/

theorem Plan.mean_eq (p : Plan) (σ : Picks) (value : Branch → Rat) :
    p.mean σ value = p.tree.average σ fun q => value (p.branch q) := by
  rw [Tree.average_spec]
  simp only [Plan.mean, Plan.branches, List.map_map, weighted]
  rfl

/-- The average looks only at paths that can be reached. -/
theorem Tree.average_congr (t : Tree) (σ : Picks) {f g : Path → Rat}
    (h : ∀ q ∈ t.paths σ, f q = g q) : t.average σ f = t.average σ g := by
  rw [Tree.average_spec, Tree.average_spec]
  unfold weighted
  congr 1
  apply List.map_congr_left
  intro q hq
  rw [h q hq]

theorem average_neg (p : Plan) (σ : Picks) (value : Path → Rat) :
    p.tree.average σ (fun q => -value q) = -p.tree.average σ value := by
  rw [Tree.average_spec, Tree.average_spec]
  unfold weighted
  induction p.tree.paths σ with
  | nil => rfl
  | cons q qs ih => simp only [List.map_cons, List.sum_cons, ih]; grind

theorem rules_all (p : Plan) (σ : Picks) :
    RulesHold p σ ↔ ∀ q ∈ p.tree.paths σ, ((p.branch q).breaks p.weeks p.rules).isSome = false := by
  constructor
  · intro h q hq
    have := ((p.branch q).breaks_none p.weeks p.rules).mpr (h _ (mem_branches.mpr ⟨q, hq, rfl⟩))
    simp [this]
  · intro h b hb
    obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
    exact ((p.branch q).breaks_none p.weeks p.rules).mp (by simpa using h q hq)

theorem broke_all (p : Plan) (σ : Picks) :
    NeverBroke p σ ↔ ∀ q ∈ p.tree.paths σ, ((p.branch q).firstShort p.floor).isSome = false := by
  constructor
  · intro h q hq
    have := ((p.branch q).firstShort_none p.floor).mpr (h _ (mem_branches.mpr ⟨q, hq, rfl⟩))
    simp [this]
  · intro h b hb
    obtain ⟨q, hq, rfl⟩ := mem_branches.mp hb
    exact ((p.branch q).firstShort_none p.floor).mp (by simpa using h q hq)

/-- Two facts about every path of a list are one. -/
theorem all_and {α : Type} {l : List α} {P Q : α → Prop} :
    ((∀ x ∈ l, P x) ∧ ∀ x ∈ l, Q x) ↔ ∀ x ∈ l, P x ∧ Q x :=
  ⟨fun h x m => ⟨h.1 x m, h.2 x m⟩, fun h => ⟨fun x m => (h x m).1, fun x m => (h x m).2⟩⟩

theorem Goal.allowed_iff (g : Goal) (p : Plan) (wishes : List Wish) (σ : Picks) :
    (g.worth p p.weeks wishes).All (p.tree.paths σ) ↔ g.Allowed p σ := by
  simp only [Goal.Allowed, rules_all, broke_all, Worth.All, Goal.worth]
  cases g <;> simp only [and_true, all_and]
  all_goals
    refine forall_congr' fun q => forall_congr' fun _ => ?_
    cases ((p.branch q).breaks p.weeks p.rules).isSome <;>
      cases ((p.branch q).firstShort p.floor).isSome <;> simp

mutual
/-- A score looks only at paths that can be reached. -/
theorem Tree.total_congr (join : Join) (τ : Picks) : (t : Tree) → {f g : Path → Rat} →
    (∀ q ∈ t.paths τ, f q = g q) → t.total join τ f = t.total join τ g
  | .stop, _, _, h => h _ (by simp [Tree.paths])
  | .step _ next, _, _, h => by
    simp only [Tree.total]
    exact next.total_congr join τ fun q hq => h _ (by
      simp only [Tree.paths, List.mem_map]; exact ⟨q, hq, rfl⟩)
  | .choice _ _ options, _, _, h => by
    simp only [Tree.total]
    exact options.totalPicked_congr join τ _ fun q hq => h q (by simpa only [Tree.paths] using hq)
  | .event _ _ .nil, _, _, h => h _ (by simp [Tree.paths, Forest.isNil])
  | .event _ _ (.cons l w t rest), _, _, h => by
    simp only [Tree.total]
    exact (Forest.cons l w t rest).totalOf_congr join τ _ rfl fun q hq => h q (by
      simpa only [Tree.paths, Forest.isNil, Bool.false_eq_true, ite_false] using hq)
theorem Forest.totalPicked_congr (join : Join) (τ : Picks) : (f' : Forest) → {f g : Path → Rat} →
    (n : Nat) → (∀ q ∈ f'.picked τ n, f q = g q) →
    f'.totalPicked join τ f n = f'.totalPicked join τ g n
  | .nil, _, _, _, h => h _ (by simp [Forest.picked])
  | .cons _ _ t rest, _, _, n, h => by
    simp only [Forest.totalPicked, Forest.picked] at *
    split
    · rename_i c
      rw [ite_eq_left c] at h
      exact t.total_congr join τ fun q hq => h _ (List.mem_map.mpr ⟨q, hq, rfl⟩)
    · rename_i c
      rw [ite_eq_right c] at h
      exact rest.totalPicked_congr join τ _ h
theorem Forest.totalOf_congr (join : Join) (τ : Picks) : (f' : Forest) → {f g : Path → Rat} →
    (sum : Nat) → f'.isNil = false → (∀ q ∈ f'.outcomes τ sum, f q = g q) →
    f'.totalOf join τ f sum = f'.totalOf join τ g sum
  | .cons label w t rest, _, _, sum, _, h => by
    simp only [Forest.totalOf, Forest.outcomes, List.mem_append, List.mem_map] at *
    rw [t.total_congr join τ fun q hq => h _ (.inl ⟨q, hq, rfl⟩)]
    by_cases last : rest.isNil
    · simp only [last, ite_true]
    · simp only [last]
      rw [rest.totalOf_congr join τ sum (by simpa using last) fun q hq => h q (.inr hq)]
end

/-- For allowed choices, the search adds up exactly the score that the goal means. -/
theorem Goal.total_eq (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Picks)
    (allowed : g.Allowed p σ) :
    p.tree.total g.join σ (g.worth p p.weeks wishes).score = g.score p wishes σ := by
  have quick : ∀ q, (p.branch q).finalQuick = (p.branch q).final := fun q =>
    (p.branch q).finalQuick_eq (Plan.valid_parts h).1
  have rules := (rules_all p σ).mp allowed.1
  cases g with
  | richest =>
    have money := (broke_all p σ).mp allowed.2
    show p.tree.total .average σ _ = p.wealth wishes σ
    rw [Tree.total_average, Plan.wealth, Plan.mean_eq]
    refine p.tree.average_congr σ fun q hq => ?_
    simp [Worth.score, Goal.worth, rules q hq, money q hq, quick]
  | leastRisk =>
    show p.tree.total .average σ _ = -trueChanceBroke p σ
    rw [Tree.total_average, ← chanceBroke_eq, chanceBroke, ← average_neg]
    refine p.tree.average_congr σ fun q hq => ?_
    simp only [Worth.score, Goal.worth, rules q hq]
    cases ((p.branch q).firstShort p.floor).isSome <;> rfl
  | safest =>
    show p.tree.total .lowest σ _ = (worst p σ : Rat)
    rw [worst, ← Tree.total_lowest]
    refine p.tree.total_congr .lowest σ fun q hq => ?_
    simp [Worth.score, Goal.worth, rules q hq, Plan.finalOn]
  | freest =>
    have money := (broke_all p σ).mp allowed.2
    show p.tree.total .average σ _ = -p.mean σ (·.busy)
    rw [Tree.total_average, Plan.mean_eq, ← average_neg]
    refine p.tree.average_congr σ fun q hq => ?_
    simp [Worth.score, Goal.worth, rules q hq, money q hq]

/-- **Check 9 is exact.** The choices found keep to what is settled, are allowed, and no other
allowed choices do better. -/
theorem best_some (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled) (τ : Picks)
    (found : best g p wishes σ = some τ) :
    τ.Extends σ ∧ g.Allowed p τ ∧
      ∀ ρ : Picks, ρ.Extends σ → g.Allowed p ρ → g.score p wishes ρ ≤ g.score p wishes τ := by
  have key := p.tree.best_best g.join σ (g.worth p p.weeks wishes) (Plan.valid_parts h).2.2.1
  simp only [best, Option.map_eq_some_iff] at found
  obtain ⟨b, e, rfl⟩ := found
  rw [e] at key
  obtain ⟨own, reached, top⟩ := key
  have allowed := (g.allowed_iff p wishes _).mp own
  refine ⟨b.fill_extends σ, allowed, fun ρ hρ yes => ?_⟩
  rw [← g.total_eq p h wishes ρ yes, ← g.total_eq p h wishes _ allowed, reached]
  exact top ρ hρ ((g.allowed_iff p wishes ρ).mpr yes)

/-- **When nothing is found, nothing is allowed.** -/
theorem best_none (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled)
    (found : best g p wishes σ = none) : ∀ ρ : Picks, ρ.Extends σ → ¬ g.Allowed p ρ := by
  have key := p.tree.best_best g.join σ (g.worth p p.weeks wishes) (Plan.valid_parts h).2.2.1
  simp only [best, Option.map_eq_none_iff] at found
  rw [found] at key
  exact fun ρ hρ yes => key ρ hρ ((g.allowed_iff p wishes ρ).mpr yes)

/-! ## The goal with a limit -/

/-- At least as good a trade-off is among `xs`. -/
def Covered (xs : List Trade) (risk score : Rat) : Prop :=
  ∃ x ∈ xs, x.risk ≤ risk ∧ score ≤ x.score

theorem Covered.weaken {xs : List Trade} {r s r' s' : Rat} (h : Covered xs r s) (hr : r ≤ r')
    (hs : s' ≤ s) : Covered xs r' s' := by
  obtain ⟨x, m, a, b⟩ := h
  exact ⟨x, m, Rat.le_trans a hr, Rat.le_trans hs b⟩

theorem sweep_covers : (xs : List Trade) → (most : Option Rat) →
    xs.Pairwise (fun x y => x.risk ≤ y.risk) → ∀ x ∈ xs,
    (∃ m, most = some m ∧ x.score ≤ m) ∨ Covered (sweep xs most) x.risk x.score
  | [], _, _, _, hx => by simp at hx
  | y :: ys, most, sorted, x, hx => by
    obtain ⟨first, sorted⟩ := List.pairwise_cons.mp sorted
    simp only [sweep]
    by_cases keep : most.all (· < y.score)
    · rw [ite_eq_left keep]
      right
      rcases List.mem_cons.mp hx with rfl | hx
      · exact ⟨x, by simp, Rat.le_refl, Rat.le_refl⟩
      · rcases sweep_covers ys (some y.score) sorted x hx with ⟨m, e, le⟩ | ⟨z, hz, a, b⟩
        · cases e; exact ⟨y, by simp, first x hx, le⟩
        · exact ⟨z, by simp [hz], a, b⟩
    · rw [ite_eq_right keep]
      rcases List.mem_cons.mp hx with rfl | hx
      · left
        cases most with
        | none => simp at keep
        | some m => exact ⟨m, rfl, Rat.not_lt.mp (by simpa using keep)⟩
      · exact sweep_covers ys most sorted x hx

theorem prune_covers (xs : List Trade) : ∀ x ∈ xs, Covered (prune xs) x.risk x.score := by
  intro x hx
  have sorted := List.pairwise_mergeSort (le := fun x y : Trade => decide (x.risk ≤ y.risk))
    (by simp only [decide_eq_true_eq]; exact fun _ _ _ => Rat.le_trans)
    (by simp only [Bool.or_eq_true, decide_eq_true_eq]; exact fun _ _ => Rat.le_total) xs
  rcases sweep_covers _ none (sorted.imp (by simp)) x (List.mem_mergeSort.mpr hx) with ⟨_, e, _⟩ | h
  · cases e
  · exact h

theorem pruneTo_covers {most : Nat} {xs ys : List Trade} (h : pruneTo most xs = some ys)
    {r s : Rat} (c : Covered xs r s) : Covered ys r s := by
  simp only [pruneTo] at h
  split at h
  · cases h
    obtain ⟨x, m, a, b⟩ := c
    exact (prune_covers xs x m).weaken a b
  · contradiction

/-- The risk of a path, or zero if it is not allowed. -/
def Worth.risk (worth : Worth) (q : Path) : Rat := ((worth q).map (·.1)).getD 0
/-- The money of a path, or zero if it is not allowed. -/
def Worth.money (worth : Worth) (q : Path) : Rat := ((worth q).map (·.2)).getD 0

theorem tradeAt_covers (worth : Worth) (h : worth.All [Path.done]) :
    Covered (tradeAt worth) (worth.risk Path.done) (worth.money Path.done) := by
  rw [Worth.all_done] at h
  cases e : worth Path.done with
  | none => simp [e] at h
  | some x => simp [Covered, tradeAt, Worth.risk, Worth.money, e]

mutual
/-- No trade-off is missed. -/
theorem Tree.trades_covers (most : Nat) {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (t : Tree) →
    (worth : Worth) → ∀ xs, t.trades most σ worth = some xs → worth.All (t.paths τ) →
    Covered xs (t.average τ worth.risk) (t.average τ worth.money)
  | .stop, worth, xs, e, yes => by
    simp only [Tree.trades, Option.some.injEq] at e
    subst e
    exact tradeAt_covers worth yes
  | .step items next, worth, xs, e, yes => by
    simp only [Tree.trades, Tree.paths, Tree.average, Worth.all_map] at *
    exact next.trades_covers most h _ xs e yes
  | .choice id _ options, worth, xs, e, yes => by
    simp only [Tree.trades, Tree.paths, Tree.average] at *
    split at e
    · rename_i n eq
      rw [h id n eq] at yes ⊢
      exact options.tradesPicked_covers most h worth n xs e yes
    · simp only [Option.bind_eq_some_iff] at e
      obtain ⟨ys, e, pruned⟩ := e
      exact pruneTo_covers pruned (options.tradesOpen_covers most h id worth 0 ys e (τ id) yes)
  | .event _ _ .nil, worth, xs, e, yes => by
    simp only [Tree.trades, Forest.tradesOf, Option.some.injEq] at e
    subst e
    simpa [Tree.average, Forest.isNil] using tradeAt_covers worth (by
      simpa [Tree.paths, Forest.isNil] using yes)
  | .event _ _ (.cons l w t rest), worth, xs, e, yes => by
    simp only [Tree.trades, Tree.paths, Tree.average, Forest.isNil, Bool.false_eq_true,
      ite_false] at *
    exact (Forest.cons l w t rest).tradesOf_covers most h worth _ rfl xs e yes
theorem Forest.tradesPicked_covers (most : Nat) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (worth : Worth) → (n : Nat) → ∀ xs, f.tradesPicked most σ worth n = some xs →
    worth.All (f.picked τ n) →
    Covered xs (f.averagePicked τ worth.risk n) (f.averagePicked τ worth.money n)
  | .nil, worth, _, xs, e, yes => by
    simp only [Forest.tradesPicked, Option.some.injEq] at e
    subst e
    exact tradeAt_covers worth yes
  | .cons _ _ t rest, worth, n, xs, e, yes => by
    simp only [Forest.tradesPicked, Forest.picked, Forest.averagePicked] at *
    split at e <;> rename_i c
    · rw [ite_eq_left c, Worth.all_map] at yes
      rw [ite_eq_left c, ite_eq_left c]
      exact t.trades_covers most h _ xs e yes
    · rw [ite_eq_right c] at yes
      rw [ite_eq_right c, ite_eq_right c]
      exact rest.tradesPicked_covers most h worth _ xs e yes
theorem Forest.tradesOpen_covers (most : Nat) {σ : Settled} {τ : Picks} (h : τ.Extends σ)
    (id : Nat) : (f : Forest) → (worth : Worth) → (n : Nat) →
    ∀ xs, f.tradesOpen most σ id worth n = some xs → ∀ i, worth.All (f.picked τ i) →
    Covered xs (f.averagePicked τ worth.risk i) (f.averagePicked τ worth.money i)
  | .nil, worth, n, xs, e, i, yes => by
    simp only [Forest.tradesOpen, Option.some.injEq] at e
    subst e
    obtain ⟨x, m, a, b⟩ := tradeAt_covers worth yes
    exact ⟨_, List.mem_map.mpr ⟨x, m, rfl⟩, a, b⟩
  | .cons label _ t rest, worth, n, xs, e, i, yes => by
    have one := t.trades_covers most h (fun q => worth (q.via label))
    have others := rest.tradesOpen_covers most h id worth (n + 1)
    simp only [Forest.tradesOpen, Forest.picked, Forest.averagePicked] at *
    revert e one
    cases t.trades most σ (fun q => worth (q.via label)) with
    | none => intro e; contradiction
    | some ys =>
      intro e one
      have here : (i = 0 ∨ rest.isNil) → Covered (ys.map fun x => { x with picks := (id, n) :: x.picks })
          (t.average τ fun q => worth.risk (q.via label))
          (t.average τ fun q => worth.money (q.via label)) := by
        intro c
        rw [ite_eq_left c, Worth.all_map] at yes
        obtain ⟨x, m, a, b⟩ := one ys rfl yes
        exact ⟨_, List.mem_map.mpr ⟨x, m, rfl⟩, a, b⟩
      by_cases last : rest.isNil
      · simp only [last, or_true, ite_true, Option.some.injEq] at *
        subst e
        exact here trivial
      · simp only [last, Bool.false_eq_true, ite_false, Option.map_eq_some_iff] at e
        obtain ⟨zs, e, rfl⟩ := e
        by_cases c : i = 0 ∨ rest.isNil
        · rw [ite_eq_left c, ite_eq_left c]
          obtain ⟨x, m, a, b⟩ := here c
          exact ⟨x, List.mem_append_left _ m, a, b⟩
        · rw [ite_eq_right c] at yes
          rw [ite_eq_right c, ite_eq_right c]
          obtain ⟨x, m, a, b⟩ := others zs e (i - 1) yes
          exact ⟨x, List.mem_append_right _ m, a, b⟩
theorem Forest.tradesOf_covers (most : Nat) {σ : Settled} {τ : Picks} (h : τ.Extends σ) :
    (f : Forest) → (worth : Worth) → (sum : Nat) → f.isNil = false →
    ∀ xs, f.tradesOf most σ worth sum = some xs → worth.All (f.outcomes τ sum) →
    Covered xs (f.averageOf τ worth.risk sum) (f.averageOf τ worth.money sum)
  | .cons label w t rest, worth, sum, _, xs, e, yes => by
    have one := t.trades_covers most h (fun q => worth (q.byChance label w sum))
    have share := share_nonneg w sum
    simp only [Forest.tradesOf, Forest.outcomes, Forest.averageOf, Worth.all_append,
      Worth.all_map] at *
    revert e one
    cases t.trades most σ (fun q => worth (q.byChance label w sum)) with
    | none => intro e; contradiction
    | some ys =>
      intro e one
      obtain ⟨x, mx, ax, bx⟩ := one ys rfl yes.1
      have ax := Rat.mul_le_mul_of_nonneg_left ax share
      have bx := Rat.mul_le_mul_of_nonneg_left bx share
      by_cases last : rest.isNil
      · have none_ : ∀ v, rest.averageOf τ v sum = 0 := by
          cases rest with
          | nil => intro v; rfl
          | cons => simp [Forest.isNil] at last
        simp only [last, ite_true, Option.some.injEq] at e
        subst e
        rw [none_, none_, Rat.add_zero, Rat.add_zero]
        exact ⟨_, List.mem_map.mpr ⟨x, mx, rfl⟩, ax, bx⟩
      · simp only [last, Bool.false_eq_true, ite_false] at e
        have others := rest.tradesOf_covers most h worth sum (by simpa using last)
        revert e others
        cases rest.tradesOf most σ worth sum with
        | none => intro e; contradiction
        | some zs =>
          intro e others
          obtain ⟨y, my, ay, by_⟩ := others zs rfl yes.2
          refine pruneTo_covers e ⟨_, List.mem_flatMap.mpr ⟨_, List.mem_map.mpr ⟨x, mx, rfl⟩,
            List.mem_map.mpr ⟨y, my, rfl⟩⟩, ?_, ?_⟩
          · show _ * _ + _ ≤ _ * _ + _
            exact Rat.le_trans (Rat.add_le_add_right.mpr ax) (Rat.add_le_add_left.mpr ay)
          · show _ * _ + _ ≤ _ * _ + _
            exact Rat.le_trans (Rat.add_le_add_right.mpr bx) (Rat.add_le_add_left.mpr by_)
end

/-! ### Risk and wealth, as the search sees them -/

theorem risk_all (p : Plan) (wishes : List Wish) (σ : Picks) :
    (riskWorth p p.weeks wishes).All (p.tree.paths σ) ↔ RulesHold p σ := by
  simp only [rules_all, Worth.All, riskWorth]
  refine forall_congr' fun q => forall_congr' fun _ => ?_
  cases ((p.branch q).breaks p.weeks p.rules).isSome <;> simp

theorem priced_all (p : Plan) (wishes : List Wish) (price : Rat) (σ : Picks) :
    (pricedWorth p p.weeks wishes price).All (p.tree.paths σ) ↔ RulesHold p σ := by
  rw [← risk_all p wishes]
  simp [Worth.All, pricedWorth]

theorem risk_eq (p : Plan) (wishes : List Wish) (σ : Picks) (rules : RulesHold p σ) :
    p.tree.average σ (riskWorth p p.weeks wishes).risk = trueChanceBroke p σ := by
  rw [← chanceBroke_eq, chanceBroke]
  refine p.tree.average_congr σ fun q hq => ?_
  simp [Worth.risk, riskWorth, (rules_all p σ).mp rules q hq]

theorem wealthQuick_eq (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Picks) :
    wealthQuick p p.weeks wishes σ = p.wealth wishes σ := by
  have quick : ∀ q, (p.branch q).finalQuick = (p.branch q).final := fun q =>
    (p.branch q).finalQuick_eq (Plan.valid_parts h).1
  simp only [wealthQuick, Plan.wealth, Plan.mean_eq, quick]

theorem money_eq (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Picks) (rules : RulesHold p σ) :
    p.tree.average σ (riskWorth p p.weeks wishes).money = p.wealth wishes σ := by
  rw [← wealthQuick_eq p h, wealthQuick]
  refine p.tree.average_congr σ fun q hq => ?_
  simp [Worth.money, riskWorth, (rules_all p σ).mp rules q hq]

theorem average_minus (p : Plan) (σ : Picks) (f g : Path → Rat) (c : Rat) :
    p.tree.average σ (fun q => f q - c * g q) = p.tree.average σ f - c * p.tree.average σ g := by
  rw [Tree.average_spec, Tree.average_spec, Tree.average_spec]
  unfold weighted
  induction p.tree.paths σ with
  | nil => simp only [List.map_nil, List.sum_nil]; grind
  | cons q qs ih => simp only [List.map_cons, List.sum_cons, ih]; grind

theorem priced_eq (p : Plan) (h : p.valid) (wishes : List Wish) (price : Rat) (σ : Picks)
    (rules : RulesHold p σ) :
    p.tree.total .average σ (pricedWorth p p.weeks wishes price).score =
      p.wealth wishes σ - price * trueChanceBroke p σ := by
  rw [Tree.total_average, ← money_eq p h wishes σ rules, ← risk_eq p wishes σ rules, ← average_minus]
  refine p.tree.average_congr σ fun q hq => ?_
  simp [Worth.score, Worth.money, Worth.risk, pricedWorth, riskWorth, (rules_all p σ).mp rules q hq]

/-! ### Bounds -/

theorem highest_ge : (xs : List Rat) → ∀ x ∈ xs, ∃ m, highest xs = some m ∧ x ≤ m
  | [], _, h => by simp at h
  | y :: ys, x, h => by
    simp only [highest]
    cases e : highest ys with
    | none =>
      rcases List.mem_cons.mp h with rfl | h
      · exact ⟨x, rfl, Rat.le_refl⟩
      · obtain ⟨m, e', _⟩ := highest_ge ys x h
        rw [e] at e'; cases e'
    | some m =>
      refine ⟨max y m, rfl, ?_⟩
      show x ≤ if y ≤ m then m else y
      rcases List.mem_cons.mp h with rfl | h
      · grind
      · obtain ⟨m', e', le⟩ := highest_ge ys x h
        rw [e] at e'; cases e'
        grind

/-- Any prices that are not negative give a bound, if some choices keep the rules. -/
theorem atPrices_bound (p : Plan) (h : p.valid) (wishes : List Wish) (most : Rat) (σ : Settled)
    {ρ : Picks} (hρ : ρ.Extends σ) (rules : RulesHold p ρ) (risk : trueChanceBroke p ρ ≤ most) :
    (list : List Rat) → (∀ x ∈ list, 0 ≤ x) → list ≠ [] →
    ∃ m, (atPrices p p.weeks wishes most σ list).2 = some m ∧ p.wealth wishes ρ ≤ m
  | [], _, h => absurd rfl h
  | price :: more, positive, _ => by
    have key := p.tree.best_best .average σ (pricedWorth p p.weeks wishes price)
      (Plan.valid_parts h).2.2.1
    simp only [atPrices]
    revert key
    cases p.tree.best .average σ (pricedWorth p p.weeks wishes price) with
    | none => intro key; exact absurd ((priced_all p wishes price ρ).mpr rules) (key ρ hρ)
    | some b =>
      rintro ⟨_, _, top⟩
      have top := top ρ hρ ((priced_all p wishes price ρ).mpr rules)
      rw [priced_eq p h wishes price ρ rules] at top
      have cost := Rat.mul_le_mul_of_nonneg_left risk (positive price (by simp))
      have here : p.wealth wishes ρ ≤ b.score + price * most := by grind
      cases more with
      | nil => exact ⟨_, rfl, here⟩
      | cons y ys =>
        obtain ⟨m, e, le⟩ := atPrices_bound p h wishes most σ hρ rules risk (y :: ys)
          (fun x hx => positive x (by simp [hx])) (by simp)
        refine ⟨min m (b.score + price * most), by simp only [e], ?_⟩
        show _ ≤ if m ≤ b.score + price * most then m else b.score + price * most
        split
        · exact le
        · exact here

theorem prices_positive : ∀ x ∈ prices, 0 ≤ x := by
  intro x hx
  simp only [prices, List.mem_cons, List.mem_map] at hx
  rcases hx with rfl | ⟨k, _, rfl⟩
  · exact Rat.le_refl
  · exact_mod_cast Nat.zero_le _

theorem tryWithin_bound (p : Plan) (h : p.valid) (wishes : List Wish) (most : Rat) (σ : Settled)
    (size : Nat) {ρ : Picks} (hρ : ρ.Extends σ) (rules : RulesHold p ρ)
    (risk : trueChanceBroke p ρ ≤ most) :
    ∃ m, (tryWithin p p.weeks wishes most σ size).2 = some m ∧ p.wealth wishes ρ ≤ m := by
  simp only [tryWithin]
  split
  · rename_i trades e
    obtain ⟨x, mem, a, b⟩ := p.tree.trades_covers size hρ _ trades e ((risk_all p wishes ρ).mpr rules)
    rw [risk_eq p wishes ρ rules] at a
    rw [money_eq p h wishes ρ rules] at b
    obtain ⟨m, e, le⟩ := highest_ge ((trades.filter fun x => decide (x.risk ≤ most)).map (·.score))
      x.score (List.mem_map.mpr ⟨x, List.mem_filter.mpr ⟨mem, by simp [Rat.le_trans a risk]⟩, rfl⟩)
    exact ⟨m, e, Rat.le_trans b le⟩
  · exact atPrices_bound p h wishes most σ hρ rules risk _ prices_positive (by simp [prices])

/-! ### The plan that is found -/

theorem bestWithinOf_some (p : Plan) (h : p.valid) (wishes : List Wish) (most : Rat) :
    (list : List Picks) → ∀ r, bestWithinOf p p.weeks wishes most list = some r →
    r.1 ∈ list ∧ AllowedWithin p most r.1 ∧ r.2 = p.wealth wishes r.1
  | [], _, e => by simp [bestWithinOf] at e
  | τ :: more, r, e => by
    have rest := bestWithinOf_some p h wishes most more
    simp only [bestWithinOf] at e
    split at e
    · rename_i ok
      simp only [Bool.and_eq_true, decide_eq_true_eq, checkRules_iff, chanceBroke_eq] at ok
      have own : τ ∈ τ :: more ∧ AllowedWithin p most τ ∧
          wealthQuick p p.weeks wishes τ = p.wealth wishes τ :=
        ⟨by simp, ok, wealthQuick_eq p h wishes τ⟩
      split at e
      · rename_i eq
        split at e
        · cases e; exact own
        · have ⟨a, b⟩ := rest r e
          exact ⟨by simp [a], b⟩
      · cases e; exact own
    · have ⟨a, b⟩ := rest r e
      exact ⟨by simp [a], b⟩

theorem bestWithinOf_first (p : Plan) (wishes : List Wish) (most : Rat) (τ : Picks)
    (more : List Picks) (ok : AllowedWithin p most τ) :
    bestWithinOf p p.weeks wishes most (τ :: more) ≠ none := by
  have ok : (checkRules p τ && decide (chanceBroke p τ ≤ most)) = true := by
    simpa only [Bool.and_eq_true, decide_eq_true_eq, checkRules_iff, chanceBroke_eq,
      AllowedWithin] using ok
  simp only [bestWithinOf, ok, ite_true]
  split
  · split <;> simp_all
  · simp

theorem atPrices_extends (p : Plan) (weeks : List Week) (wishes : List Wish) (most : Rat)
    (σ : Settled) : (list : List Rat) → ∀ τ ∈ (atPrices p weeks wishes most σ list).1, τ.Extends σ
  | [], _, m => by simp [atPrices] at m
  | price :: more, τ, m => by
    have rest := atPrices_extends p weeks wishes most σ more
    simp only [atPrices] at m
    split at m
    · exact rest τ m
    · rcases List.mem_cons.mp m with rfl | m
      · exact Best.fill_extends _ σ
      · exact rest τ m

theorem tryWithin_extends (p : Plan) (weeks : List Week) (wishes : List Wish) (most : Rat)
    (σ : Settled) (size : Nat) : ∀ τ ∈ (tryWithin p weeks wishes most σ size).1, τ.Extends σ := by
  intro τ m
  simp only [tryWithin] at m
  split at m
  · obtain ⟨x, _, rfl⟩ := List.mem_map.mp m
    exact Best.fill_extends _ σ
  · exact atPrices_extends p weeks wishes most σ _ τ m

/-- **The goal with a limit.** The choices found keep to what is settled, to the rules and to the
limit. No others within the limit have a higher average than the bound. So when the score is the
bound, they are the best. -/
theorem bestWithin_some (p : Plan) (h : p.valid) (wishes : List Wish) (most : Rat) (σ : Settled)
    (size : Nat) (w : Within) (found : bestWithin p wishes most σ size = some w) :
    w.picks.Extends σ ∧ AllowedWithin p most w.picks ∧ w.score = p.wealth wishes w.picks ∧
      ∀ ρ : Picks, ρ.Extends σ → AllowedWithin p most ρ → p.wealth wishes ρ ≤ w.bound := by
  simp only [bestWithin] at found
  split at found
  · contradiction
  · rename_i safest e
    split at found
    · contradiction
    · split at found
      · rename_i τ score bound e₁ e₂
        cases found
        obtain ⟨mem, ok, eq⟩ := bestWithinOf_some p h wishes most _ _ e₁
        refine ⟨?_, ok, eq, fun ρ hρ ⟨rules, risk⟩ => ?_⟩
        · rcases List.mem_cons.mp mem with rfl | mem
          · exact (best_some .leastRisk p h wishes σ _ e).1
          · exact tryWithin_extends p _ wishes most σ size _ mem
        · obtain ⟨m, e, le⟩ := tryWithin_bound p h wishes most σ size hρ rules risk
          rw [e₂] at e; cases e
          exact le
      · contradiction

/-- **When nothing is found within the limit, nothing is within it.** -/
theorem bestWithin_none (p : Plan) (h : p.valid) (wishes : List Wish) (most : Rat) (σ : Settled)
    (size : Nat) (found : bestWithin p wishes most σ size = none) :
    ∀ ρ : Picks, ρ.Extends σ → ¬ AllowedWithin p most ρ := by
  rintro ρ hρ ⟨rules, risk⟩
  simp only [bestWithin] at found
  split at found
  · rename_i e
    exact best_none .leastRisk p h wishes σ e ρ hρ ⟨rules, trivial⟩
  · rename_i safest e
    have ⟨_, allowed, top⟩ := best_some .leastRisk p h wishes σ safest e
    have least : trueChanceBroke p safest ≤ trueChanceBroke p ρ := by
      have := top ρ hρ ⟨rules, trivial⟩
      simp only [Goal.score] at this
      grind
    split at found
    · rename_i less
      rw [chanceBroke_eq] at less
      exact absurd (Rat.le_trans least risk) (Rat.not_le.mpr less)
    · obtain ⟨m, e₂, _⟩ := tryWithin_bound p h wishes most σ size hρ rules risk
      cases e₁ : bestWithinOf p p.weeks wishes most (safest :: (tryWithin p p.weeks wishes most σ size).1) with
      | none =>
        exact bestWithinOf_first p wishes most safest _ ⟨allowed.1, Rat.le_trans least risk⟩ e₁
      | some r => simp [e₁, e₂] at found

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Alike.lean -/

section

/-!
# The checks when choices look alike are exact

What the tries find is what the user can do who picks the same at choices that look alike: no more, because in
each try every open choice has a look of its own, and no less, because every way to pick is in one of the tries.
-/

namespace Rainproof

theorem Settled.within_refl (σ : Settled) : σ.Within σ := fun _ _ e => e

theorem Settled.Within.trans {σ₁ σ₂ σ₃ : Settled} (h : σ₁.Within σ₂) (h' : σ₂.Within σ₃) :
    σ₁.Within σ₃ := fun c n e => h' c n (h c n e)

theorem Settled.also_self (σ : Settled) (c n : Nat) : σ.also c n c = some n := ite_eq_left rfl

theorem Settled.Within.seeing {σ σ' : Settled} (h : σ.Within σ') (looks : Looks) :
    (σ.seeing looks).Within (σ'.seeing looks) := fun id n e => h (looks id) n e

theorem Picks.Extends.within {τ : Picks} {σ σ' : Settled} (h : τ.Extends σ') (sub : σ.Within σ') :
    τ.Extends σ := fun c n e => h c n (sub c n e)

theorem Picks.Extends.seeing {ρ : Picks} {σ : Settled} (h : ρ.Extends σ) (looks : Looks) :
    (ρ.seeing looks).Extends (σ.seeing looks) := fun id n e => h (looks id) n e

/-! ## The choices ahead -/

theorem Forest.last_nil {os : Forest} (h : os.isNil = true) : os.last = 0 := by
  cases os <;> first | rfl | cases h

/-- Numbers that are not lower than that of the last option all mean the last option. -/
theorem Forest.picked_last (τ : Picks) : (os : Forest) → {n m : Nat} → os.last ≤ n → os.last ≤ m →
    os.picked τ n = os.picked τ m
  | .nil, _, _, _, _ => rfl
  | .cons _ _ t rest, n, m, hn, hm => by
    simp only [Forest.last] at hn hm
    rw [Forest.picked, Forest.picked]
    by_cases last : rest.isNil
    · rw [ite_eq_left (.inr last), ite_eq_left (.inr last)]
    · rw [ite_eq_right last] at hn hm
      rw [ite_eq_right (by simp [last]; omega), ite_eq_right (by simp [last]; omega)]
      exact rest.picked_last τ (by omega) (by omega)

mutual
/-- Only the picks at the choices that the user can still come to matter, and only up to the last option. -/
theorem Tree.paths_ahead {σ : Settled} {τ τ' : Picks} (h : τ.Extends σ) (h' : τ'.Extends σ) :
    (t : Tree) → (∀ x ∈ t.ahead σ, τ x.1 = τ' x.1 ∨ x.2 ≤ τ x.1 ∧ x.2 ≤ τ' x.1) →
    t.paths τ = t.paths τ'
  | .stop, _ => rfl
  | .step _ next, same => by rw [Tree.paths, Tree.paths, next.paths_ahead h h' same]
  | .choice id _ os, same => by
    simp only [Tree.ahead, List.mem_cons, forall_eq_or_imp] at same
    rw [Tree.paths, Tree.paths]
    have one : os.picked τ' (τ id) = os.picked τ' (τ' id) := by
      rcases same.1 with e | ⟨a, b⟩
      · rw [e]
      · exact os.picked_last τ' a b
    rw [← one]
    cases e : σ id with
    | some n =>
      rw [e] at same
      rw [h id n e]
      exact os.picked_ahead h h' n same.2
    | none =>
      rw [e] at same
      exact os.picked_aheadAll h h' _ same.2
  | .event _ _ os, same => by rw [Tree.paths, Tree.paths, os.outcomes_ahead h h' _ same]
theorem Forest.picked_ahead {σ : Settled} {τ τ' : Picks} (h : τ.Extends σ) (h' : τ'.Extends σ) :
    (os : Forest) → (n : Nat) →
    (∀ x ∈ os.aheadPicked σ n, τ x.1 = τ' x.1 ∨ x.2 ≤ τ x.1 ∧ x.2 ≤ τ' x.1) →
    os.picked τ n = os.picked τ' n
  | .nil, _, _ => rfl
  | .cons _ _ t rest, n, same => by
    rw [Forest.aheadPicked] at same
    rw [Forest.picked, Forest.picked]
    split at same
    · rename_i here
      rw [ite_eq_left here, ite_eq_left here, t.paths_ahead h h' same]
    · rename_i more
      rw [ite_eq_right more, ite_eq_right more, rest.picked_ahead h h' _ same]
theorem Forest.picked_aheadAll {σ : Settled} {τ τ' : Picks} (h : τ.Extends σ) (h' : τ'.Extends σ) :
    (os : Forest) → (n : Nat) →
    (∀ x ∈ os.aheadAll σ, τ x.1 = τ' x.1 ∨ x.2 ≤ τ x.1 ∧ x.2 ≤ τ' x.1) →
    os.picked τ n = os.picked τ' n
  | .nil, _, _ => rfl
  | .cons _ _ t rest, n, same => by
    simp only [Forest.aheadAll, List.mem_append] at same
    rw [Forest.picked, Forest.picked, t.paths_ahead h h' fun x m => same x (.inl m),
      rest.picked_aheadAll h h' _ fun x m => same x (.inr m)]
theorem Forest.outcomes_ahead {σ : Settled} {τ τ' : Picks} (h : τ.Extends σ) (h' : τ'.Extends σ) :
    (os : Forest) → (total : Nat) →
    (∀ x ∈ os.aheadAll σ, τ x.1 = τ' x.1 ∨ x.2 ≤ τ x.1 ∧ x.2 ≤ τ' x.1) →
    os.outcomes τ total = os.outcomes τ' total
  | .nil, _, _ => rfl
  | .cons _ _ t rest, total, same => by
    simp only [Forest.aheadAll, List.mem_append] at same
    rw [Forest.outcomes, Forest.outcomes, t.paths_ahead h h' fun x m => same x (.inl m),
      rest.outcomes_ahead h h' _ fun x m => same x (.inr m)]
end

mutual
/-- Settling more leaves fewer choices ahead. -/
theorem Tree.ahead_within {σ σ' : Settled} (h : σ.Within σ') : (t : Tree) →
    (t.ahead σ').Sublist (t.ahead σ)
  | .stop => .slnil
  | .step _ next => next.ahead_within h
  | .choice id _ os => by
    simp only [Tree.ahead]
    refine .cons_cons _ ?_
    cases e : σ id with
    | some n => rw [h id n e]; exact os.aheadPicked_within h n
    | none =>
      cases σ' id with
      | some n => exact os.aheadPicked_all h n
      | none => exact os.aheadAll_within h
  | .event _ _ os => os.aheadAll_within h
theorem Forest.aheadPicked_within {σ σ' : Settled} (h : σ.Within σ') : (os : Forest) → (n : Nat) →
    (os.aheadPicked σ' n).Sublist (os.aheadPicked σ n)
  | .nil, _ => .slnil
  | .cons _ _ t rest, n => by
    simp only [Forest.aheadPicked]
    split
    · exact t.ahead_within h
    · exact rest.aheadPicked_within h _
theorem Forest.aheadPicked_all {σ σ' : Settled} (h : σ.Within σ') : (os : Forest) → (n : Nat) →
    (os.aheadPicked σ' n).Sublist (os.aheadAll σ)
  | .nil, _ => .slnil
  | .cons _ _ t rest, n => by
    simp only [Forest.aheadPicked, Forest.aheadAll]
    split
    · exact (t.ahead_within h).trans (List.sublist_append_left _ _)
    · exact (rest.aheadPicked_all h _).trans (List.sublist_append_right _ _)
theorem Forest.aheadAll_within {σ σ' : Settled} (h : σ.Within σ') : (os : Forest) →
    (os.aheadAll σ').Sublist (os.aheadAll σ)
  | .nil => .slnil
  | .cons _ _ t rest => (t.ahead_within h).append (rest.aheadAll_within h)
end

mutual
theorem Tree.ahead_choices (σ : Settled) : (t : Tree) → ∀ x ∈ t.ahead σ, x.1 ∈ t.choices
  | .step _ next, x, m => next.ahead_choices σ x m
  | .choice id _ os, x, m => by
    simp only [Tree.ahead, List.mem_cons] at m
    rcases m with rfl | m
    · exact List.mem_cons_self
    · refine List.mem_cons_of_mem _ ?_
      cases e : σ id with
      | some n => rw [e] at m; exact os.aheadPicked_choices σ n x m
      | none => rw [e] at m; exact os.aheadAll_choices σ x m
  | .event _ _ os, x, m => os.aheadAll_choices σ x m
theorem Forest.aheadPicked_choices (σ : Settled) : (os : Forest) → (n : Nat) →
    ∀ x ∈ os.aheadPicked σ n, x.1 ∈ os.choices
  | .cons _ _ t rest, n, x, m => by
    rw [Forest.aheadPicked] at m
    refine List.mem_append.mpr ?_
    split at m
    · exact .inl (t.ahead_choices σ x m)
    · exact .inr (rest.aheadPicked_choices σ _ x m)
theorem Forest.aheadAll_choices (σ : Settled) : (os : Forest) → ∀ x ∈ os.aheadAll σ, x.1 ∈ os.choices
  | .cons _ _ t rest, x, m => by
    refine List.mem_append.mpr ((List.mem_append.mp m).imp (t.ahead_choices σ x) ?_)
    exact rest.aheadAll_choices σ x
end

/-! ## The tries -/

theorem le_highest_last {x : Nat × Nat} : {l : List (Nat × Nat)} → x ∈ l →
    x.2 ≤ l.foldr (fun x n => max x.2 n) 0
  | y :: l, m => by
    rw [List.foldr_cons]
    rcases List.mem_cons.mp m with rfl | m
    · exact Nat.le_max_left ..
    · exact Nat.le_trans (le_highest_last m) (Nat.le_max_right ..)

/-- Every way to pick by looks is in one of the tries. -/
theorem Tree.tries_cover (looks : Looks) (t : Tree) : (cs : List Nat) → {σ : Settled} → {ρ : Picks} →
    ρ.Extends σ → ∃ σ' ∈ t.tries looks cs σ, ∃ ρ' : Picks, ρ'.Extends σ' ∧
      t.paths (ρ'.seeing looks) = t.paths (ρ.seeing looks)
  | [], σ, ρ, h => ⟨σ, List.mem_singleton.mpr rfl, ρ, h, rfl⟩
  | c :: cs, σ, ρ, h => by
    simp only [Tree.tries]
    split
    · rename_i shared
      let most := (t.sharing looks σ c).foldr (fun x n => max x.2 n) 0
      let ρ₁ : Picks := fun i => if i = c then min (ρ c) most else ρ i
      have h₁ : ρ₁.Extends (σ.also c (min (ρ c) most)) := by
        intro i n e
        rw [Settled.also] at e
        show (if i = c then _ else _) = _
        split at e
        · rename_i same; rw [ite_eq_left same]; cases e; rfl
        · rename_i other; rw [ite_eq_right other]; exact h i n e
      obtain ⟨σ', m, ρ', h', e⟩ := t.tries_cover looks cs h₁
      refine ⟨σ', List.mem_flatMap.mpr ⟨_, List.mem_range.mpr ?_, m⟩, ρ', h', e.trans ?_⟩
      · exact Nat.lt_succ_of_le (Nat.min_le_right ..)
      · refine t.paths_ahead ((h₁.within (Settled.within_also shared.1 _)).seeing looks) (h.seeing looks)
          fun x hx => ?_
        show (if looks x.1 = c then _ else _) = ρ (looks x.1) ∨
          x.2 ≤ (if looks x.1 = c then _ else _) ∧ x.2 ≤ ρ (looks x.1)
        by_cases same : looks x.1 = c
        · rw [ite_eq_left same, same]
          have : x.2 ≤ most := le_highest_last (List.mem_filter.mpr ⟨hx, by simpa using same⟩)
          omega
        · rw [ite_eq_right same]
          exact .inl rfl
    · exact t.tries_cover looks cs h

/-- A try keeps what is settled, and leaves open only looks that no two choices ahead share. -/
theorem Tree.tries_apart (looks : Looks) (t : Tree) : (cs : List Nat) → {σ σ' : Settled} →
    σ' ∈ t.tries looks cs σ → σ.Within σ' ∧ ∀ c ∈ cs, σ' c = none → (t.sharing looks σ' c).length ≤ 1
  | [], σ, σ', m => by
    rw [Tree.tries, List.mem_singleton] at m
    exact ⟨m ▸ σ.within_refl, nofun⟩
  | c :: cs, σ, σ', m => by
    simp only [Tree.tries] at m
    split at m
    · rename_i shared
      obtain ⟨n, _, m⟩ := List.mem_flatMap.mp m
      have ⟨sub, apart⟩ := t.tries_apart looks cs m
      refine ⟨(Settled.within_also shared.1 n).trans sub, List.forall_mem_cons.mpr ⟨fun open_ => ?_, apart⟩⟩
      rw [sub c n (σ.also_self c n)] at open_
      cases open_
    · rename_i alone
      have ⟨sub, apart⟩ := t.tries_apart looks cs m
      refine ⟨sub, List.forall_mem_cons.mpr ⟨fun open_ => ?_, apart⟩⟩
      have here : σ c = none := by
        cases e : σ c with
        | none => rfl
        | some n => rw [sub c n e] at open_; cases open_
      have fewer : (t.sharing looks σ' c).length ≤ (t.sharing looks σ c).length :=
        ((t.ahead_within (sub.seeing looks)).filter _).length_le
      exact Nat.le_trans fewer (Nat.not_lt.mp fun more => alone ⟨here, more⟩)

/-- In a try, whatever the user picks at the choices ahead can be picked by looks. -/
theorem Plan.byLook_spec (p : Plan) (looks : Looks) {σ σ' : Settled} (m : σ' ∈ p.tries looks σ)
    {τ : Picks} (h : τ.Extends (σ'.seeing looks)) : (p.byLook looks σ' τ).Extends σ' ∧
      p.tree.paths ((p.byLook looks σ' τ).seeing looks) = p.tree.paths τ := by
  have ⟨_, apart⟩ := p.tree.tries_apart looks _ m
  have keeps : (p.byLook looks σ' τ).Extends σ' := fun c n e => by simp [Plan.byLook, e]
  refine ⟨keeps, p.tree.paths_ahead (keeps.seeing looks) h fun x hx => .inl ?_⟩
  show p.byLook looks σ' τ (looks x.1) = τ x.1
  cases e : σ' (looks x.1) with
  | some n => rw [keeps _ n e, h x.1 n e]
  | none =>
    have here : x ∈ p.tree.sharing looks σ' (looks x.1) := List.mem_filter.mpr ⟨hx, by simp⟩
    have one := apart _ (List.mem_eraseDups.mpr (List.mem_map_of_mem (p.tree.ahead_choices _ x hx))) e
    rw [Plan.byLook, e]
    revert here one
    cases p.tree.sharing looks σ' (looks x.1) with
    | nil => exact fun here => nomatch here
    | cons y more =>
      cases more with
      | nil => intro here _; rw [List.mem_singleton.mp here]; rfl
      | cons => intro _ one; simp at one

/-- What the user can reach by picking the same at choices that look alike is what they can reach in one of the
tries. -/
theorem Plan.tries_iff (p : Plan) (looks : Looks) (σ : Settled) {Q : Picks → Prop}
    (only : ∀ τ τ' : Picks, p.tree.paths τ = p.tree.paths τ' → Q τ → Q τ') :
    (∃ ρ : Picks, ρ.Extends σ ∧ Q (ρ.seeing looks)) ↔
      ∃ σ' ∈ p.tries looks σ, ∃ τ : Picks, τ.Extends (σ'.seeing looks) ∧ Q τ := by
  constructor
  · rintro ⟨ρ, h, yes⟩
    obtain ⟨σ', m, ρ', h', e⟩ := p.tree.tries_cover looks _ h
    exact ⟨σ', m, _, h'.seeing looks, only _ _ e.symm yes⟩
  · rintro ⟨σ', m, τ, h, yes⟩
    have ⟨h', e⟩ := p.byLook_spec looks m h
    exact ⟨_, h'.within (p.tree.tries_apart looks _ m).1, only _ _ e.symm yes⟩

theorem Plan.tries_some (p : Plan) (looks : Looks) (σ : Settled) : ∃ σ', σ' ∈ p.tries looks σ :=
  have ⟨σ', m, _⟩ := p.tree.tries_cover looks _ (σ := σ)
    (ρ := fun c => (σ c).getD 0) fun c n e => by simp [e]
  ⟨σ', m⟩

/-! ## The checks -/

theorem le_highestOf {x : Cents} : {l : List Cents} → l ≠ [] → (x ≤ highestOf l ↔ ∃ y ∈ l, x ≤ y)
  | [y], _ => by simp [highestOf]
  | y :: z :: l, _ => by
    have ih := le_highestOf (x := x) (l := z :: l) (by simp)
    have either : x ≤ max y (highestOf (z :: l)) ↔ x ≤ y ∨ x ≤ highestOf (z :: l) := by
      unfold Cents at *; omega
    rw [highestOf, ite_eq_right (by simp), either, ih]
    exact ⟨fun h => h.elim (fun h => ⟨y, List.mem_cons_self, h⟩)
      fun ⟨a, m, h⟩ => ⟨a, List.mem_cons_of_mem _ m, h⟩, fun ⟨a, m, h⟩ =>
        (List.mem_cons.mp m).elim (fun e => .inl (e ▸ h)) fun m => .inr ⟨a, m, h⟩⟩

/-- An amount that some picks reach, when each try finds the highest in it. -/
theorem highest_tries (p : Plan) (looks : Looks) (σ : Settled) {found : Settled → Cents}
    {Reach : Cents → Picks → Prop}
    (only : ∀ x, ∀ τ τ' : Picks, p.tree.paths τ = p.tree.paths τ' → Reach x τ → Reach x τ')
    (each : ∀ σ x, x ≤ found σ ↔ ∃ τ : Picks, τ.Extends σ ∧ Reach x τ) (x : Cents) :
    x ≤ highestOf ((p.tries looks σ).map fun σ' => found (σ'.seeing looks)) ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ Reach x (ρ.seeing looks) := by
  have some_ : (p.tries looks σ).map (fun σ' => found (σ'.seeing looks)) ≠ [] := by
    obtain ⟨σ', m⟩ := p.tries_some looks σ
    intro none_
    rw [List.map_eq_nil_iff] at none_
    rw [none_] at m
    cases m
  rw [le_highestOf some_, p.tries_iff looks σ (only x)]
  constructor
  · rintro ⟨_, m, le⟩
    obtain ⟨σ', m', rfl⟩ := List.mem_map.mp m
    exact ⟨σ', m', (each _ x).mp le⟩
  · rintro ⟨σ', m, reach⟩
    exact ⟨_, List.mem_map_of_mem (f := fun σ' => found (σ'.seeing looks)) m, (each _ x).mpr reach⟩

theorem branches_congr {p : Plan} {τ τ' : Picks} (e : p.tree.paths τ = p.tree.paths τ') :
    p.branches τ = p.branches τ' := congrArg (List.map p.branch) e

/-- **Check 2 is exact when choices look alike.** -/
theorem safeAlike_iff (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) :
    x ≤ safeAlike p looks σ ↔ ∃ ρ : Picks, ρ.Extends σ ∧ NeverBroke (p.spend x) (ρ.seeing looks) := by
  refine highest_tries p looks σ (Reach := fun x τ => NeverBroke (p.spend x) τ) ?_ (fun σ x => ?_) x
  · intro x τ τ' e
    have : (p.spend x).branches τ = (p.spend x).branches τ' := branches_congr (p := p.spend x) e
    rw [NeverBroke, NeverBroke, this]
    exact fun h => h
  · have ⟨⟨τ, hτ, own⟩, all⟩ := safeRight_spec p h σ
    refine ⟨fun le => ⟨τ, hτ, ?_⟩, all x⟩
    exact (neverBroke_spend p h τ x).mpr (Int.le_trans le ((neverBroke_spend p h τ _).mp own))

/-- **The same without the overdraft.** -/
theorem safeOwnAlike_iff (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) :
    x ≤ safeOwnAlike p looks σ ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ NeverOverdrawn (p.spend x) (ρ.seeing looks) := by
  refine highest_tries p looks σ (Reach := fun x τ => NeverOverdrawn (p.spend x) τ) ?_ (fun σ x => ?_) x
  · intro x τ τ' e
    have : (p.spend x).branches τ = (p.spend x).branches τ' := branches_congr (p := p.spend x) e
    rw [NeverOverdrawn, NeverOverdrawn, this]
    exact fun h => h
  · have ⟨⟨τ, hτ, own⟩, all⟩ := safeOwnRight_spec p h σ
    refine ⟨fun le => ⟨τ, hτ, ?_⟩, all x⟩
    exact (neverOverdrawn_spend p h τ x).mpr (Int.le_trans le ((neverOverdrawn_spend p h τ _).mp own))

/-- **Check 1 is exact when choices look alike.** -/
theorem withAlikeChoices_iff (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) :
    withAlikeChoices p looks σ = true ↔ ∃ ρ : Picks, ρ.Extends σ ∧ NeverBroke p (ρ.seeing looks) := by
  rw [withAlikeChoices, decide_eq_true_eq, safeAlike_iff p h, spend_zero]

/-- **Check 3 is exact when choices look alike.** -/
theorem worstAlike_iff (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (least : Cents) :
    least ≤ worstAlike p looks σ ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ ∀ b ∈ p.branches (ρ.seeing looks), least ≤ b.final := by
  refine highest_tries p looks σ (Reach := fun x τ => ∀ b ∈ p.branches τ, x ≤ b.final) ?_
    (fun σ x => ?_) least
  · intro x τ τ' e
    rw [branches_congr e]
    exact fun h => h
  · have ⟨⟨τ, hτ, own⟩, all⟩ := worstRight_spec p h σ
    refine ⟨fun le => ⟨τ, hτ, fun b m => Int.le_trans le (own b m)⟩, fun ⟨ρ, hρ, every⟩ => ?_⟩
    obtain ⟨b, m, le⟩ := all ρ hρ
    exact Int.le_trans (every b m) le

/-- **Check 7 is exact when choices look alike.** -/
theorem rulesAlike_iff (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) :
    rulesAlike p looks σ = true ↔ ∃ ρ : Picks, ρ.Extends σ ∧ RulesHold p (ρ.seeing looks) := by
  rw [p.tries_iff looks σ (Q := RulesHold p) fun τ τ' e => by
    rw [RulesHold, RulesHold, branches_congr e]; exact fun h => h]
  simp only [rulesAlike, List.any_eq_true, rulesRight_iff p h]

/-! ## The best plan -/

theorem bestOfTries_none {found : Settled → Option Best} : {l : List Settled} →
    bestOfTries found l = none → ∀ σ ∈ l, found σ = none
  | [], _ => nofun
  | σ :: l, e => by
    simp only [bestOfTries] at e
    have ih := bestOfTries_none (found := found) (l := l)
    revert e ih
    cases one : found σ <;> cases bestOfTries found l <;> intro e ih <;> simp only [] at e
    · exact List.forall_mem_cons.mpr ⟨one, ih rfl⟩
    · cases e
    · cases e
    · split at e <;> cases e

theorem bestOfTries_some {found : Settled → Option Best} : {l : List Settled} → {r : Settled × Best} →
    bestOfTries found l = some r → r.1 ∈ l ∧ found r.1 = some r.2 ∧
      ∀ σ ∈ l, ∀ c, found σ = some c → c.score ≤ r.2.score
  | [], _, e => nomatch (show none = some _ from e)
  | σ :: l, r, e => by
    simp only [bestOfTries] at e
    have ih := fun r => bestOfTries_some (found := found) (l := l) (r := r)
    have none_ := bestOfTries_none (found := found) (l := l)
    revert e ih none_
    cases one : found σ with
    | none =>
      intro e ih _
      have ⟨m, own, all⟩ := ih r e
      refine ⟨List.mem_cons_of_mem _ m, own, List.forall_mem_cons.mpr ⟨fun c e' => ?_, all⟩⟩
      rw [one] at e'; cases e'
    | some b =>
      cases rest : bestOfTries found l with
      | none =>
        intro e _ none_
        cases e
        refine ⟨List.mem_cons_self, one, List.forall_mem_cons.mpr ⟨fun c e' => ?_, fun σ' m c e' => ?_⟩⟩
        · rw [one] at e'; cases e'; exact Rat.le_refl
        · rw [none_ rfl σ' m] at e'; cases e'
      | some r' =>
        intro e ih _
        have ⟨m, own, all⟩ := ih r' rfl
        simp only [] at e
        split at e
        · rename_i first
          cases e
          refine ⟨List.mem_cons_self, one, List.forall_mem_cons.mpr ⟨fun c e' => ?_, fun σ' m c e' => ?_⟩⟩
          · rw [one] at e'; cases e'; exact Rat.le_refl
          · exact Rat.le_trans (all σ' m c e') (Best.beats_score first)
        · rename_i later
          cases e
          refine ⟨List.mem_cons_of_mem _ m, own, List.forall_mem_cons.mpr ⟨fun c e' => ?_, all⟩⟩
          rw [one] at e'; cases e'; exact Best.not_beats_score later

theorem Goal.allowed_congr (g : Goal) (p : Plan) {τ τ' : Picks} (e : p.tree.paths τ = p.tree.paths τ') :
    g.Allowed p τ → g.Allowed p τ' := by
  unfold Goal.Allowed RulesHold NeverBroke
  rw [branches_congr e]
  exact fun h => h

theorem Goal.score_congr (g : Goal) (p : Plan) (wishes : List Wish) {τ τ' : Picks}
    (e : p.tree.paths τ = p.tree.paths τ') : g.score p wishes τ = g.score p wishes τ' := by
  have same := branches_congr e
  cases g with
  | richest => simp only [Goal.score, Plan.wealth, Plan.mean, same]
  | leastRisk => simp only [Goal.score, trueChanceBroke, same]
  | safest =>
    have ⟨⟨q, hq, a⟩, all⟩ := p.tree.least_spec τ p.finalOn
    have ⟨⟨q', hq', a'⟩, all'⟩ := p.tree.least_spec τ' p.finalOn
    rw [e] at hq all
    have : worst p τ = worst p τ' :=
      Int.le_antisymm (Int.le_trans (all q' hq') (Int.le_of_eq a')) (Int.le_trans (all' q hq) (Int.le_of_eq a))
    simp only [Goal.score, this]
  | freest => simp only [Goal.score, Plan.mean, same]

/-- What a search finds has the score that the goal means. -/
theorem Goal.best_score (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled) {b : Best}
    (found : p.tree.best g.join σ (g.worth p p.weeks wishes) = some b) :
    g.score p wishes (b.fill σ) = b.score := by
  have key := p.tree.best_best g.join σ (g.worth p p.weeks wishes) (Plan.valid_parts h).2.2.1
  rw [found] at key
  rw [← g.total_eq p h wishes _ ((g.allowed_iff p wishes _).mp key.1)]
  exact key.2.1

/-- **Check 9 is exact when choices look alike.** The picks that are found keep to what is settled, they are
allowed, and no other allowed picks do better. -/
theorem bestAlike_some (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (looks : Looks)
    (σ : Settled) (ρ : Picks) (found : bestAlike g p wishes looks σ = some ρ) :
    ρ.Extends σ ∧ g.Allowed p (ρ.seeing looks) ∧ ∀ ρ' : Picks, ρ'.Extends σ →
      g.Allowed p (ρ'.seeing looks) → g.score p wishes (ρ'.seeing looks) ≤ g.score p wishes (ρ.seeing looks) := by
  simp only [bestAlike, Option.map_eq_some_iff] at found
  obtain ⟨⟨σ₁, b⟩, e, rfl⟩ := found
  have ⟨m, own, all⟩ := bestOfTries_some e
  have asBest {σ : Settled} {b : Best}
      (e : p.tree.best g.join σ (g.worth p p.weeks wishes) = some b) : best g p wishes σ = some (b.fill σ) := by
    simp only [best, e, Option.map_some]
  have ⟨_, allowed, _⟩ := best_some g p h wishes _ _ (asBest own)
  have ⟨keeps, same⟩ := p.byLook_spec looks m (b.fill_extends (σ₁.seeing looks))
  refine ⟨keeps.within (p.tree.tries_apart looks _ m).1, g.allowed_congr p same.symm allowed,
    fun ρ' h' yes => ?_⟩
  obtain ⟨σ₂, m₂, ρ₂, h₂, e₂⟩ := p.tree.tries_cover looks _ h'
  have yes₂ := g.allowed_congr p e₂.symm yes
  rw [g.score_congr p wishes same, g.best_score p h wishes _ own, ← g.score_congr p wishes e₂]
  cases found₂ : p.tree.best g.join (σ₂.seeing looks) (g.worth p p.weeks wishes) with
  | none =>
    exact absurd yes₂ (best_none g p h wishes _ (by simp only [best, found₂, Option.map_none]) _
      (h₂.seeing looks))
  | some c =>
    have ⟨_, _, top⟩ := best_some g p h wishes _ _ (asBest found₂)
    have := top _ (h₂.seeing looks) yes₂
    rw [g.best_score p h wishes _ found₂] at this
    exact Rat.le_trans this (all σ₂ m₂ c found₂)

/-- **When nothing is found, nothing is allowed.** -/
theorem bestAlike_none (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (looks : Looks)
    (σ : Settled) (found : bestAlike g p wishes looks σ = none) :
    ∀ ρ : Picks, ρ.Extends σ → ¬ g.Allowed p (ρ.seeing looks) := by
  simp only [bestAlike, Option.map_eq_none_iff] at found
  have none_ := bestOfTries_none found
  intro ρ hρ yes
  obtain ⟨σ', m, τ, hτ, yes⟩ := (p.tries_iff looks σ fun _ _ => g.allowed_congr p).mp ⟨ρ, hρ, yes⟩
  exact best_none g p h wishes _ (by simp only [best, none_ σ' m, Option.map_none]) τ hτ yes

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Lative/Category.lean -/

section

/-!
# The language of categories

Lative logic says what a logic is in the language of category theory. This file has the few notions
that it needs: categories, functors, natural transformations and monads. Nothing here is about money.
-/

namespace Rainproof.Lative

universe u v u' v' u'' v''

/-- A category: objects, maps between them, and a way to do one map after another. -/
structure Category where
  Ob : Type u
  Hom : Ob → Ob → Type v
  id : (a : Ob) → Hom a a
  /-- `comp g f` is first `f` and then `g`. -/
  comp : {a b c : Ob} → Hom b c → Hom a b → Hom a c
  id_comp : ∀ {a b : Ob} (f : Hom a b), comp (id b) f = f
  comp_id : ∀ {a b : Ob} (f : Hom a b), comp f (id a) = f
  assoc : ∀ {a b c d : Ob} (h : Hom c d) (g : Hom b c) (f : Hom a b),
    comp (comp h g) f = comp h (comp g f)

/-- A functor: a map of categories. -/
structure Functor (A : Category.{u, v}) (B : Category.{u', v'}) where
  obj : A.Ob → B.Ob
  map : {a b : A.Ob} → A.Hom a b → B.Hom (obj a) (obj b)
  map_id : ∀ a : A.Ob, map (A.id a) = B.id (obj a)
  map_comp : ∀ {a b c : A.Ob} (g : A.Hom b c) (f : A.Hom a b),
    map (A.comp g f) = B.comp (map g) (map f)

/-- The functor that changes nothing. -/
def Functor.id (A : Category.{u, v}) : Functor A A where
  obj a := a
  map f := f
  map_id _ := rfl
  map_comp _ _ := rfl

/-- First `F` and then `G`. -/
def Functor.comp {A : Category.{u, v}} {B : Category.{u', v'}} {C : Category.{u'', v''}}
    (G : Functor B C) (F : Functor A B) : Functor A C where
  obj a := G.obj (F.obj a)
  map f := G.map (F.map f)
  map_id a := by rw [F.map_id, G.map_id]
  map_comp g f := by rw [F.map_comp, G.map_comp]

/-- A natural transformation: a map of functors. -/
structure Transformation {A : Category.{u, v}} {B : Category.{u', v'}} (F G : Functor A B) where
  app : (a : A.Ob) → B.Hom (F.obj a) (G.obj a)
  natural : ∀ {a b : A.Ob} (f : A.Hom a b), B.comp (G.map f) (app a) = B.comp (app b) (F.map f)

theorem Transformation.ext {A : Category.{u, v}} {B : Category.{u', v'}} {F G : Functor A B}
    {s t : Transformation F G} (h : ∀ a, s.app a = t.app a) : s = t := by
  cases s; cases t
  simp only [Transformation.mk.injEq]
  exact funext h

/-- The category `[A, B]` of the functors from `A` to `B`. -/
abbrev Functors (A : Category.{u, v}) (B : Category.{u', v'}) : Category where
  Ob := Functor A B
  Hom := Transformation
  id F := ⟨fun a => B.id (F.obj a), fun f => by rw [B.comp_id, B.id_comp]⟩
  comp t s := ⟨fun a => B.comp (t.app a) (s.app a), fun f => by
    rw [← B.assoc, t.natural, B.assoc, s.natural, B.assoc]⟩
  id_comp s := Transformation.ext fun a => B.id_comp (s.app a)
  comp_id s := Transformation.ext fun a => B.comp_id (s.app a)
  assoc r t s := Transformation.ext fun a => B.assoc (r.app a) (t.app a) (s.app a)

/-! ## The categories in use -/

/-- Types and functions. -/
abbrev Types : Category.{1, 0} where
  Ob := Type
  Hom A B := A → B
  id _ a := a
  comp g f a := g (f a)
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-- Families of types, one for each sort. An object of variables is one of these: the names that are
used for terms of each sort. -/
abbrev Families (S : Type) : Category.{1, 0} where
  Ob := S → Type
  Hom X Y := ∀ s, X s → Y s
  id _ _ x := x
  comp g f s x := g s (f s x)
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-- The same category with every map turned round. -/
abbrev Category.op (A : Category.{u, v}) : Category.{u, v} where
  Ob := A.Ob
  Hom a b := A.Hom b a
  id := A.id
  comp g f := A.comp f g
  id_comp := A.comp_id
  comp_id := A.id_comp
  assoc h g f := (A.assoc f g h).symm

/-- A type as a category in which nothing is compared: the only maps are identities. -/
abbrev Category.discrete (A : Type) : Category.{0, 0} where
  Ob := A
  Hom a b := PLift (a = b)
  id _ := ⟨rfl⟩
  comp g f := ⟨f.down.trans g.down⟩
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-- A function between types, as a functor between their discrete categories. -/
def Functor.discrete {A B : Type} (f : A → B) : Functor (.discrete A) (.discrete B) where
  obj := f
  map h := ⟨congrArg f h.down⟩
  map_id _ := rfl
  map_comp _ _ := rfl

/-- `Cat`: categories and functors. -/
abbrev Categories : Category.{1, 0} where
  Ob := Category.{0, 0}
  Hom := Functor
  id := Functor.id
  comp := Functor.comp
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-! ## Monads -/

/-- A monad, given by its substitution: `T X` are the terms over the variables `X`, a variable is a
term, and `bind k` puts the term `k x` in the place of each variable `x`. In the usual form `(T, η, μ)`,
`var` is `η` and `bind k` is `μ ∘ T k`. -/
structure Monad (C : Category.{u, v}) where
  T : C.Ob → C.Ob
  var : (X : C.Ob) → C.Hom X (T X)
  bind : {X Y : C.Ob} → C.Hom X (T Y) → C.Hom (T X) (T Y)
  bind_var : ∀ X : C.Ob, bind (var X) = C.id (T X)
  var_bind : ∀ {X Y : C.Ob} (k : C.Hom X (T Y)), C.comp (bind k) (var X) = k
  bind_bind : ∀ {X Y Z : C.Ob} (l : C.Hom Y (T Z)) (k : C.Hom X (T Y)),
    C.comp (bind l) (bind k) = bind (C.comp (bind l) k)

/-- A map of monads: it turns terms of one kind into terms of another, and keeps variables and
substitution. -/
structure Monad.Map {C : Category.{u, v}} (S T : Monad C) where
  app : (X : C.Ob) → C.Hom (S.T X) (T.T X)
  app_var : ∀ X : C.Ob, C.comp (app X) (S.var X) = T.var X
  app_bind : ∀ {X Y : C.Ob} (k : C.Hom X (S.T Y)),
    C.comp (app Y) (S.bind k) = C.comp (T.bind (C.comp (app Y) k)) (app X)

theorem Monad.Map.ext {C : Category.{u, v}} {S T : Monad C} {f g : Monad.Map S T}
    (h : ∀ X, f.app X = g.app X) : f = g := by
  cases f; cases g
  simp only [Monad.Map.mk.injEq]
  exact funext h

/-- The category `Mnd[C]` of the monads on `C`. -/
abbrev Monads (C : Category.{u, v}) : Category where
  Ob := Monad C
  Hom := Monad.Map
  id T := ⟨fun X => C.id (T.T X), fun X => C.id_comp _, fun k => by
    simp only [C.id_comp, C.comp_id]⟩
  comp g f := ⟨fun X => C.comp (g.app X) (f.app X), fun X => by
    rw [C.assoc, f.app_var, g.app_var], fun k => by
    rw [C.assoc, f.app_bind, ← C.assoc, g.app_bind, C.assoc, C.assoc]⟩
  id_comp f := Monad.Map.ext fun X => C.id_comp (f.app X)
  comp_id f := Monad.Map.ext fun X => C.comp_id (f.app X)
  assoc h g f := Monad.Map.ext fun X => C.assoc (h.app X) (g.app X) (f.app X)

/-- The functor of a monad: on a map of variables it renames them. -/
def Monad.functor {C : Category.{u, v}} (T : Monad C) : Functor C C where
  obj := T.T
  map f := T.bind (C.comp (T.var _) f)
  map_id X := by rw [C.comp_id, T.bind_var]
  map_comp g f := by rw [T.bind_bind, ← C.assoc (T.bind _), T.var_bind, C.assoc]

end Rainproof.Lative

end

/- ========================================================================== -/
/- Rainproof/Lative/Logic.lean -/

section

/-!
# What a lative logic is

A logic is a tuple `(Sign, C, Θ, D, Sen, Mod, Φ, L, ⊢, ⊨)`, as in P. Eklund, U. Höhle and J. Kortelainen,
*The fundamentals of lative logic* (Linz 2014). Each part is built from those before it:

* `Sign` are the signatures, and `C` the objects of variables;
* `Θ` gives each signature its monad of terms;
* `D` is where sentences live, and `Sen` gives the sentences about the terms of a monad;
* `Φ` collects sentences in theoremata;
* `L` are the truth values, `⊢` says what follows from what, and `⊨` what the models in `Mod` satisfy.

Three choices are made here:

* `D` is the category of types, which is the case in which the authors state the conditions on `⊢` and
  `⊨`. `Φ` acts there too, because that is where sentences are.
* `Sen` also says what a sentence becomes when terms take the place of its variables, because every use of
  a rule needs that. `Syntax.sentences` gives back the functor `Mnd[C] → [C, D]` of the authors.
* `⊢`, `⊨` and `Mod` are given for a signature together with its variables. Then the laws speak of
  substitutions as well as of changes of signature. When every variable stays as it is, they are the laws
  of the authors.
-/

namespace Rainproof.Lative

universe u v u' v'

/-! ## Truth values -/

/-- Truth values: a completely distributive lattice. `all` is the meet of a family of values and `any`
its join. -/
structure Truth where
  Value : Type
  le : Value → Value → Prop
  refl : ∀ a, le a a
  trans : ∀ {a b c}, le a b → le b c → le a c
  antisymm : ∀ {a b}, le a b → le b a → a = b
  all : {I : Type} → (I → Value) → Value
  all_le : ∀ {I : Type} (a : I → Value) (i : I), le (all a) (a i)
  le_all : ∀ {I : Type} {a : I → Value} {b : Value}, (∀ i, le b (a i)) → le b (all a)
  any : {I : Type} → (I → Value) → Value
  le_any : ∀ {I : Type} (a : I → Value) (i : I), le (a i) (any a)
  any_le : ∀ {I : Type} {a : I → Value} {b : Value}, (∀ i, le (a i) b) → le (any a) b
  distrib : ∀ {I : Type} {J : I → Type} (a : (i : I) → J i → Value),
    all (fun i => any (a i)) = any fun f : (i : I) → J i => all fun i => a i (f i)

namespace Truth

variable (L : Truth)

/-- True outright. -/
def top : L.Value := L.all (I := Empty) nofun

def and (a b : L.Value) : L.Value := L.all (I := Bool) fun i => if i then a else b

def or (a b : L.Value) : L.Value := L.any (I := Bool) fun i => if i then a else b

theorem le_top (a : L.Value) : L.le a L.top := L.le_all nofun

theorem and_le_left (a b : L.Value) : L.le (L.and a b) a := L.all_le _ true

theorem and_le_right (a b : L.Value) : L.le (L.and a b) b := L.all_le _ false

theorem le_and {a b c : L.Value} (h : L.le c a) (h' : L.le c b) : L.le c (L.and a b) :=
  L.le_all fun | true => h | false => h'

theorem le_or_left (a b : L.Value) : L.le a (L.or a b) :=
  L.le_any (fun i : Bool => if i then a else b) true

theorem le_or_right (a b : L.Value) : L.le b (L.or a b) :=
  L.le_any (fun i : Bool => if i then a else b) false

/-- Truth values that say *where* something is true: the sets of some things, ordered by inclusion. With
one thing only, they are yes and no. -/
def sets (W : Type) : Truth where
  Value := W → Prop
  le a b := ∀ w, a w → b w
  refl _ _ h := h
  trans f g w h := g w (f w h)
  antisymm f g := funext fun w => propext ⟨f w, g w⟩
  all a w := ∀ i, a i w
  all_le _ i _ h := h i
  le_all h w b i := h i w b
  any a w := ∃ i, a i w
  le_any _ i _ h := ⟨i, h⟩
  any_le h w := fun ⟨i, a⟩ => h i w a
  distrib _ := funext fun _ => propext Classical.skolem

theorem sets_top {W : Type} (w : W) : (sets W).top w := nofun

theorem sets_and {W : Type} {a b : W → Prop} {w : W} : (sets W).and a b w ↔ a w ∧ b w :=
  ⟨fun h => ⟨h true, h false⟩, fun h => fun | true => h.1 | false => h.2⟩

theorem sets_or {W : Type} {a b : W → Prop} {w : W} : (sets W).or a b w ↔ a w ∨ b w :=
  ⟨fun | ⟨true, h⟩ => .inl h | ⟨false, h⟩ => .inr h, fun | .inl h => ⟨true, h⟩ | .inr h => ⟨false, h⟩⟩

end Truth

/-! ## Terms over variables -/

variable {Sign : Category.{u, v}} {C : Category.{u', v'}}

/-- A kind of terms, and the variables that they may use. Sentences are about these. -/
structure Over (C : Category.{u, v}) where
  terms : Monad C
  vars : C.Ob

/-- A substitution: it turns terms of one kind into terms of another, and puts a term in the place of
each variable. -/
structure Over.Map (a b : Over C) where
  terms : Monad.Map a.terms b.terms
  vars : C.Hom a.vars (b.terms.T b.vars)

/-- The category of substitutions. For one kind of terms, this is the Kleisli category of its monad. -/
abbrev Substitutions (C : Category.{u, v}) : Category where
  Ob := Over C
  Hom := Over.Map
  id a := ⟨(Monads C).id a.terms, a.terms.var a.vars⟩
  comp {_ b c} g f := ⟨(Monads C).comp g.terms f.terms,
    C.comp (c.terms.bind g.vars) (C.comp (g.terms.app b.vars) f.vars)⟩
  id_comp f := by simp only [Monad.bind_var, C.id_comp]
  comp_id f := by simp only [Monad.Map.app_var, Monad.var_bind, C.comp_id]
  assoc {_ _ c _} h g f := by
    simp only [C.assoc, ← Monad.bind_bind]
    rw [← C.assoc (h.terms.app c.vars), Monad.Map.app_bind, C.assoc]

/-- The terms themselves. Sentences about terms are built after this functor, so they contain terms,
and terms never contain them. -/
def Over.all (C : Category.{u, v}) : Functor (Substitutions C) C where
  obj a := a.terms.T a.vars
  map {a b} f := C.comp (b.terms.bind f.vars) (f.terms.app a.vars)
  map_id a := by simp only [Monad.bind_var, C.id_comp]
  map_comp {_ b _} g f := by
    simp only [← Monad.bind_bind, C.assoc]
    rw [← C.assoc (g.terms.app b.vars), Monad.Map.app_bind, C.assoc]

/-- Where a sentence is said: with a signature, and with the variables that it may use. -/
structure Context (Θ : Functor Sign (Monads C)) where
  sign : Sign.Ob
  vars : C.Ob

namespace Context

variable {Θ : Functor Sign (Monads C)} {a b c : Context Θ}

/-- The terms that can be written in a context. -/
def over (a : Context Θ) : Over C := ⟨Θ.obj a.sign, a.vars⟩

/-- A map of contexts changes the signature and puts a term in the place of each variable. -/
structure Map (a b : Context Θ) where
  sign : Sign.Hom a.sign b.sign
  vars : C.Hom a.vars (b.over.terms.T b.vars)

/-- What a map of contexts does to terms. -/
def Map.over (f : Map a b) : Over.Map a.over b.over := ⟨Θ.map f.sign, f.vars⟩

theorem Map.ext {f g : Map a b} (h : f.sign = g.sign) (h' : f.over = g.over) : f = g := by
  cases f; cases g
  cases h; cases congrArg Over.Map.vars h'
  rfl

def Map.id (a : Context Θ) : Map a a := ⟨Sign.id a.sign, a.over.terms.var a.vars⟩

/-- One map after another. The terms of the second are substituted in those of the first. -/
def Map.comp (g : Map b c) (f : Map a b) : Map a c :=
  ⟨Sign.comp g.sign f.sign, ((Substitutions C).comp g.over f.over).vars⟩

theorem Map.over_id (a : Context Θ) : (Map.id a).over = (Substitutions C).id a.over :=
  congrArg (Over.Map.mk · _) (Θ.map_id a.sign)

theorem Map.over_comp (g : Map b c) (f : Map a b) :
    (g.comp f).over = (Substitutions C).comp g.over f.over :=
  congrArg (Over.Map.mk · _) (Θ.map_comp g.sign f.sign)

end Context

/-- The category of contexts. -/
abbrev Contexts (Θ : Functor Sign (Monads C)) : Category where
  Ob := Context Θ
  Hom := Context.Map
  id := .id
  comp := .comp
  id_comp f := Context.Map.ext (Sign.id_comp _) <| by
    rw [Context.Map.over_comp, Context.Map.over_id, (Substitutions C).id_comp]
  comp_id f := Context.Map.ext (Sign.comp_id _) <| by
    rw [Context.Map.over_comp, Context.Map.over_id, (Substitutions C).comp_id]
  assoc h g f := Context.Map.ext (Sign.assoc _ _ _) <| by
    rw [Context.Map.over_comp, Context.Map.over_comp, Context.Map.over_comp, Context.Map.over_comp,
      (Substitutions C).assoc]

/-! ## Syntax -/

/-- How sentences are collected in one theorema: a premonad `(Φ, η)`, with the `∨` of two theoremata. -/
structure Premonad where
  Φ : Functor Types Types
  η : Transformation (.id Types) Φ
  or : {A : Type} → Φ.obj A → Φ.obj A → Φ.obj A

/-- Theoremata that are finite lists of sentences. -/
def lists : Premonad where
  Φ := {
    obj := List
    map := List.map
    map_id := fun _ => funext List.map_id
    map_comp := fun g f => funext fun _ => (List.map_map (g := g) (f := f)).symm }
  η := ⟨fun _ a => [a], fun _ => rfl⟩
  or := List.append

/-- What can be written: signatures, terms, sentences and theoremata. -/
structure Syntax where
  Sign : Category.{1, 0}
  C : Category.{1, 0}
  Θ : Functor Sign (Monads C)
  /-- The sentences about terms of each kind over each object of variables. -/
  Sen : Functor (Substitutions C) Types
  Φ : Premonad

namespace Syntax

variable (Y : Syntax)

/-- The theoremata in a context: `ΦSen(Θ(Σ))`. -/
def Theorema (a : Context Y.Θ) : Type := Y.Φ.Φ.obj (Y.Sen.obj a.over)

/-- What a theorema becomes along a map of contexts. -/
def translate {a b : Context Y.Θ} (f : a.Map b) : Y.Theorema a → Y.Theorema b :=
  Y.Φ.Φ.map (Y.Sen.map f.over)

/-- The sentence functor as its authors have it: from `Mnd[C]` to `[C, D]`. -/
def sentences : Functor (Monads Y.C) (Functors Y.C Types) where
  obj T := {
    obj := fun X => Y.Sen.obj ⟨T, X⟩
    map := fun {_ X} f => Y.Sen.map ⟨(Monads Y.C).id T, Y.C.comp (T.var X) f⟩
    map_id := fun X => by rw [← Y.Sen.map_id, Y.C.comp_id]
    map_comp := fun {_ X Z} g f => by
      rw [← Y.Sen.map_comp]
      simp only [Y.C.id_comp, ← Y.C.assoc, Monad.var_bind] }
  map {S T} f := {
    app := fun X => Y.Sen.map ⟨f, T.var X⟩
    natural := fun {X Z} g => by
      rw [← Y.Sen.map_comp, ← Y.Sen.map_comp]
      simp only [Y.C.id_comp, Y.C.comp_id, Monad.var_bind, Monad.bind_var, ← Y.C.assoc,
        Monad.Map.app_var] }
  map_id T := Transformation.ext fun X => Y.Sen.map_id _
  map_comp {_ T U} g f := Transformation.ext fun X => by
    show Y.Sen.map _ = Types.comp (Y.Sen.map _) (Y.Sen.map _)
    rw [← Y.Sen.map_comp]
    simp only [Monad.Map.app_var, Monad.var_bind]

end Syntax

/-! ## What follows from what, and what is satisfied -/

/-- A generalised entailment system `(Sign, Sen, Φ, L, ⊢)`. -/
structure Entailment (Y : Syntax) (L : Truth) where
  /-- `Γ ⊢ Δ` -/
  proves : {a : Context Y.Θ} → Y.Theorema a → Y.Theorema a → L.Value
  reflexive : ∀ {a : Context Y.Θ} (Γ : Y.Theorema a), proves Γ Γ = L.top
  /-- More to start from does no harm. -/
  monotone : ∀ {a : Context Y.Θ} (Γ₁ Γ₂ Γ₃ : Y.Theorema a),
    L.le (L.or (proves Γ₁ Γ₃) (proves Γ₂ Γ₃)) (proves (Y.Φ.or Γ₁ Γ₂) Γ₃)
  /-- Two theoremata together are proved exactly when each is. -/
  invariant : ∀ {a : Context Y.Θ} (Γ₁ Γ₂ Γ₃ : Y.Theorema a),
    L.and (proves Γ₁ Γ₂) (proves Γ₁ Γ₃) = proves Γ₁ (Y.Φ.or Γ₂ Γ₃)
  /-- What is proved may be used. -/
  transitive : ∀ {a : Context Y.Θ} (Γ₁ Γ₂ Γ₃ : Y.Theorema a),
    L.le (L.and (proves Γ₁ Γ₂) (proves (Y.Φ.or Γ₁ Γ₂) Γ₃)) (proves Γ₁ Γ₃)
  /-- What is proved stays proved in other words, and with terms in the place of variables. -/
  translates : ∀ {a b : Context Y.Θ} (f : a.Map b) (Γ₁ Γ₂ : Y.Theorema a),
    L.le (proves Γ₁ Γ₂) (proves (Y.translate f Γ₁) (Y.translate f Γ₂))

/-- A generalised institution `(Sign, Sen, Mod, Φ, L, ⊨)`. -/
structure Institution (Y : Syntax) (L : Truth) where
  Mod : Functor (Contexts Y.Θ) Categories.op
  /-- `M ⊨ Γ` -/
  satisfies : {a : Context Y.Θ} → Category.Ob (Mod.obj a) → Y.Theorema a → L.Value
  /-- **The satisfaction condition.** Truth does not depend on the words that are used. -/
  condition : ∀ {a b : Context Y.Θ} (f : a.Map b) (M : Category.Ob (Mod.obj b))
    (Γ : Y.Theorema a), satisfies (Functor.obj (Mod.map f) M) Γ = satisfies M (Y.translate f Γ)

/-- **A lative logic**, `(Sign, C, Θ, D, Sen, Mod, Φ, L, ⊢, ⊨)`. -/
structure Logic extends Syntax where
  L : Truth
  entailment : Entailment toSyntax L
  institution : Institution toSyntax L

/-- **Soundness.** A model that satisfies what is given also satisfies what is proved from it. -/
def Logic.Sound (ℒ : Logic) : Prop :=
  ∀ {a : Context ℒ.Θ} (M : Category.Ob (ℒ.institution.Mod.obj a)) (Γ Δ : ℒ.Theorema a),
    ℒ.L.le (ℒ.L.and (ℒ.entailment.proves Γ Δ) (ℒ.institution.satisfies M Γ))
      (ℒ.institution.satisfies M Δ)

/-- **Completeness**, for some theoremata. Take any truth value up to which `Γ` can be satisfied at all.
If up to there every model that satisfies `Γ` also satisfies `Δ`, then `Δ` is proved from `Γ` up to
there. -/
def Logic.Complete (ℒ : Logic) {a : Context ℒ.Θ} (Γ Δ : ℒ.Theorema a) : Prop :=
  ∀ c : ℒ.L.Value,
    ℒ.L.le c (ℒ.L.any fun M : Category.Ob (ℒ.institution.Mod.obj a) => ℒ.institution.satisfies M Γ) →
    (∀ M : Category.Ob (ℒ.institution.Mod.obj a),
      ℒ.L.le (ℒ.L.and c (ℒ.institution.satisfies M Γ)) (ℒ.institution.satisfies M Δ)) →
    ℒ.L.le c (ℒ.entailment.proves Γ Δ)

end Rainproof.Lative

end

/- ========================================================================== -/
/- Rainproof/Lative/Term.lean -/

section

/-!
# Terms

A signature lists the operators of a language, and terms are built from operators and variables. An
operator takes terms and gives a term. It never takes a sentence, so nothing that is said about terms
can become part of one. This is the first step of lative logic: what comes later is built from what
came before, and never the other way round.

All signatures here share their sorts `S`, because the term monads of a logic must be monads on one
category of objects of variables.
-/

namespace Rainproof.Lative

variable {S : Type}

/-! ## Signatures -/

/-- The operators of a language, each with the sorts of its arguments and the sort of its result. -/
structure Signature (S : Type) where
  Op : (n : Nat) → (Fin n → S) → S → Type

/-- A map of signatures: each operator becomes one with the same arguments and the same result. -/
structure Signature.Map (A B : Signature S) where
  op : {n : Nat} → {args : Fin n → S} → {s : S} → A.Op n args s → B.Op n args s

def Signature.Map.id (A : Signature S) : A.Map A := ⟨fun f => f⟩

def Signature.Map.comp {A B C : Signature S} (g : B.Map C) (f : A.Map B) : A.Map C :=
  ⟨fun o => g.op (f.op o)⟩

/-- The category of the signatures over some sorts. -/
abbrev Signatures (S : Type) : Category.{1, 0} where
  Ob := Signature S
  Hom := Signature.Map
  id := .id
  comp := .comp
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-! ## Terms and substitution -/

/-- A term of sort `s`: a variable, or an operator with a term in each of its places. -/
inductive Term (A : Signature S) (X : S → Type) : S → Type
  | var {s : S} (x : X s) : Term A X s
  | app {n : Nat} {args : Fin n → S} {s : S} (f : A.Op n args s)
      (ts : (i : Fin n) → Term A X (args i)) : Term A X s

variable {A B C : Signature S} {X Y Z : S → Type} {s : S}

/-- Puts a term in the place of each variable, and turns each operator into the one that `f` says. -/
def Term.subst (f : A.Map B) (k : ∀ s, X s → Term B Y s) : {s : S} → Term A X s → Term B Y s
  | _, .var x => k _ x
  | _, .app o ts => .app (f.op o) fun i => (ts i).subst f k

theorem Term.subst_var (t : Term A X s) : t.subst (.id A) (fun _ => .var) = t := by
  induction t with
  | var => rfl
  | app o ts ih => exact congrArg (Term.app o) (funext ih)

/-- Substituting twice is the same as substituting once. -/
theorem Term.subst_subst (g : B.Map C) (l : ∀ s, Y s → Term C Z s) (f : A.Map B)
    (k : ∀ s, X s → Term B Y s) (t : Term A X s) :
    (t.subst f k).subst g l = t.subst (g.comp f) fun s x => (k s x).subst g l := by
  induction t with
  | var => rfl
  | app o ts ih => exact congrArg (Term.app (g.op (f.op o))) (funext ih)

/-- The term monad `T_Σ` of a signature `Σ`. -/
def Signature.terms (A : Signature S) : Monad (Families S) where
  T := Term A
  var _ _ := .var
  bind k _ t := t.subst (.id A) k
  bind_var _ := funext fun _ => funext Term.subst_var
  var_bind _ := rfl
  bind_bind l k := funext fun _ => funext (Term.subst_subst (.id A) l (.id A) k)

/-- `Θ`: from the signatures to the monads on the objects of variables. It gives each signature its
term monad, and each map of signatures the map of terms that changes only the operators. -/
def Terms (S : Type) : Functor (Signatures S) (Monads (Families S)) where
  obj := Signature.terms
  map f := {
    app := fun _ _ t => t.subst f fun _ => .var
    app_var := fun _ => rfl
    app_bind := fun k => funext fun _ => funext fun t =>
      (t.subst_subst f (fun _ => .var) (.id _) k).trans
        (t.subst_subst (.id _) (fun s x => (k s x).subst f fun _ => .var) f fun _ => .var).symm }
  map_id _ := Monad.Map.ext fun _ => funext fun _ => funext Term.subst_var
  map_comp g f := Monad.Map.ext fun _ => funext fun _ => funext fun t =>
    (t.subst_subst g (fun _ => .var) f fun _ => .var).symm

/-! ## What a term stands for -/

variable {M : S → Type}

/-- What the operators of a language do to the things `M` that its terms stand for. -/
structure Algebra (A : Signature S) (M : S → Type) where
  op : {n : Nat} → {args : Fin n → S} → {s : S} → A.Op n args s → ((i : Fin n) → M (args i)) → M s

/-- An algebra for one language, used for another whose operators are read in the first. -/
def Algebra.along (alg : Algebra B M) (f : A.Map B) : Algebra A M := ⟨fun o => alg.op (f.op o)⟩

/-- What a term stands for, when each variable stands for what `v` says. -/
def Term.eval (alg : Algebra A M) (v : ∀ s, X s → M s) : {s : S} → Term A X s → M s
  | _, .var x => v _ x
  | _, .app o ts => alg.op o fun i => (ts i).eval alg v

/-- Substituting and then looking what the term stands for is the same as looking what each variable
now stands for. -/
theorem Term.eval_subst (alg : Algebra B M) (v : ∀ s, Y s → M s) (f : A.Map B)
    (k : ∀ s, X s → Term B Y s) (t : Term A X s) :
    (t.subst f k).eval alg v = t.eval (alg.along f) fun s x => (k s x).eval alg v := by
  induction t with
  | var => rfl
  | app o ts ih => exact congrArg (alg.op (f.op o)) (funext ih)

end Rainproof.Lative

end

/- ========================================================================== -/
/- Rainproof/Lative/Plan.lean -/

section

/-!
# Plans as terms

The tree of a plan is a term. Its operators are the ways in which a plan goes on: it ends, some things
happen, the user picks, or the world picks. A variable is an *open end*: a place where somebody else
will put the rest of the plan. Putting terms in the place of variables joins the parts of a plan that
several people make, each in their own words.
-/

namespace Rainproof

mutual
/-- Every choice and every event has something to pick from, every weight is positive, and no two
choices share a number. The tree of every valid plan is whole. -/
def Tree.Whole : Tree → Prop
  | .stop => True
  | .step _ next => next.Whole
  | .choice id _ options => options.isNil = false ∧ id ∉ options.choices ∧ options.Whole
  | .event _ _ outcomes => outcomes.isNil = false ∧ outcomes.Whole
def Forest.Whole : Forest → Prop
  | .nil => True
  | .cons _ w t rest => 0 < w ∧ (∀ id ∈ t.choices, id ∉ rest.choices) ∧ t.Whole ∧ rest.Whole
end

namespace Lative

/-! ## Words -/

/-- The sorts of terms. -/
inductive Kind where
  /-- What can happen from some moment to the end of the plan. -/
  | tree
  /-- The options of a choice, or the outcomes of an event. -/
  | forest
deriving DecidableEq

/-- The words in which a plan is written. People may write its entries in their own way, as long as it
is clear which item each entry means. -/
structure Vocabulary where
  Entry : Type
  read : Entry → Item

/-- A translation: each entry becomes one that means the same. -/
structure Vocabulary.Map (V W : Vocabulary) where
  entry : V.Entry → W.Entry
  reads : ∀ e, W.read (entry e) = V.read e

/-- The program's own words, in which an entry is an item. -/
def Vocabulary.items : Vocabulary := ⟨Item, fun i => i⟩

/-- All words can be translated into the program's own. -/
def Vocabulary.toItems (V : Vocabulary) : V.Map .items := ⟨V.read, fun _ => rfl⟩

abbrev Vocabularies : Category.{1, 0} where
  Ob := Vocabulary
  Hom := Vocabulary.Map
  id _ := ⟨fun e => e, fun _ => rfl⟩
  comp g f := ⟨fun e => g.entry (f.entry e), fun e => (g.reads _).trans (f.reads e)⟩
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

/-! ## The signature of plans -/

/-- The operators of a plan. They are the constructors of `Tree` and `Forest`. -/
inductive Operator (V : Vocabulary) : (n : Nat) → (Fin n → Kind) → Kind → Type
  | stop : Operator V 0 nofun .tree
  | step (entries : List V.Entry) : Operator V 1 (fun _ => .tree) .tree
  | choice (id : Nat) (day : Day) : Operator V 1 (fun _ => .forest) .tree
  | event (id : Nat) (day : Day) : Operator V 1 (fun _ => .forest) .tree
  | nil : Operator V 0 nofun .forest
  | cons (label : String) (weight : Nat) :
      Operator V 2 (fun | 0 => .tree | 1 => .forest) .forest

variable {V W : Vocabulary} {X Y : Kind → Type}

def Operator.translate (f : V.Map W) {n : Nat} {args : Fin n → Kind} {k : Kind} :
    Operator V n args k → Operator W n args k
  | .stop => .stop
  | .step es => .step (es.map f.entry)
  | .choice id day => .choice id day
  | .event id day => .event id day
  | .nil => .nil
  | .cons label w => .cons label w

/-- The signature of the plans that are written in some words. -/
def Vocabulary.signature (V : Vocabulary) : Signature Kind := ⟨Operator V⟩

def Vocabulary.Map.signature (f : V.Map W) : V.signature.Map W.signature := ⟨Operator.translate f⟩

/-- Words give a signature, and a translation gives a map of signatures. -/
def Plans : Functor Vocabularies (Signatures Kind) where
  obj := Vocabulary.signature
  map := Vocabulary.Map.signature
  map_id V := congrArg Signature.Map.mk <| by
    funext n args k o
    cases o <;> simp [Operator.translate]
  map_comp g f := congrArg Signature.Map.mk <| by
    funext n args k o
    cases o <;> simp [Operator.translate, Vocabulary.Map.signature, Function.comp_def]

/-! ## Terms -/

/-- A part of a plan, in some words and with some open ends. -/
abbrev Part (V : Vocabulary) (X : Kind → Type) : Kind → Type := Term V.signature X

namespace Part

def stop : Part V X .tree := .app Operator.stop nofun

def step (es : List V.Entry) (t : Part V X .tree) : Part V X .tree :=
  .app (Operator.step es) fun _ => t

def choice (id : Nat) (day : Day) (os : Part V X .forest) : Part V X .tree :=
  .app (Operator.choice id day) fun _ => os

def event (id : Nat) (day : Day) (os : Part V X .forest) : Part V X .tree :=
  .app (Operator.event id day) fun _ => os

def nil : Part V X .forest := .app Operator.nil nofun

def cons (label : String) (w : Nat) (t : Part V X .tree) (os : Part V X .forest) :
    Part V X .forest :=
  .app (Operator.cons label w) fun | 0 => t | 1 => os

/-- Whatever holds for open ends, and passes from the parts of a term to the term, holds for all. -/
@[elab_as_elim]
theorem induct {motive : (k : Kind) → Part V X k → Prop}
    (var : ∀ k (x : X k), motive k (.var x))
    (stop : motive .tree stop)
    (step : ∀ es t, motive .tree t → motive .tree (step es t))
    (choice : ∀ id day os, motive .forest os → motive .tree (choice id day os))
    (event : ∀ id day os, motive .forest os → motive .tree (event id day os))
    (nil : motive .forest nil)
    (cons : ∀ label w t os, motive .tree t → motive .forest os → motive .forest (cons label w t os))
    {k : Kind} (t : Part V X k) : motive k t := by
  induction t with
  | var x => exact var _ x
  | app o ts ih =>
    cases o with
    | stop => rw [show ts = nofun from funext nofun]; exact stop
    | step es =>
      rw [show ts = fun _ => ts 0 from funext fun | 0 => rfl]; exact step es (ts 0) (ih 0)
    | choice id day =>
      rw [show ts = fun _ => ts 0 from funext fun | 0 => rfl]; exact choice id day (ts 0) (ih 0)
    | event id day =>
      rw [show ts = fun _ => ts 0 from funext fun | 0 => rfl]; exact event id day (ts 0) (ih 0)
    | nil => rw [show ts = nofun from funext nofun]; exact nil
    | cons label w =>
      rw [show ts = fun | 0 => ts 0 | 1 => ts 1 from funext fun | 0 => rfl | 1 => rfl]
      exact cons label w (ts 0) (ts 1) (ih 0) (ih 1)

/-- Puts parts in the place of the open ends, and translates the words. -/
def fill (f : V.Map W) (k : ∀ s, X s → Part W Y s) {s : Kind} (t : Part V X s) : Part W Y s :=
  t.subst f.signature k

section

variable (f : V.Map W) (k : ∀ s, X s → Part W Y s)

theorem fill_var {s : Kind} (x : X s) : fill f k (.var x) = k s x := rfl

theorem fill_stop : fill f k (stop : Part V X .tree) = stop := congrArg (Term.app _) (funext nofun)

theorem fill_step (es : List V.Entry) (t : Part V X .tree) :
    fill f k (step es t) = step (es.map f.entry) (fill f k t) := rfl

theorem fill_choice (id : Nat) (day : Day) (os : Part V X .forest) :
    fill f k (choice id day os) = choice id day (fill f k os) := rfl

theorem fill_event (id : Nat) (day : Day) (os : Part V X .forest) :
    fill f k (event id day os) = event id day (fill f k os) := rfl

theorem fill_nil : fill f k (nil : Part V X .forest) = nil := congrArg (Term.app _) (funext nofun)

theorem fill_cons (label : String) (w : Nat) (t : Part V X .tree) (os : Part V X .forest) :
    fill f k (cons label w t os) = cons label w (fill f k t) (fill f k os) :=
  congrArg (Term.app _) (funext fun | 0 => rfl | 1 => rfl)

end

end Part

/-! ## Trees are the closed terms -/

/-- What a term without open ends stands for: a tree or a forest of the program. -/
abbrev Closed : Kind → Type
  | .tree => Tree
  | .forest => Forest

/-- A closed term is whole when its tree or its forest is. -/
abbrev Whole : {k : Kind} → Closed k → Prop
  | .tree, t => Tree.Whole t
  | .forest, os => Forest.Whole os

/-- Each operator builds a tree or a forest, and each entry is read as its item. -/
def Vocabulary.trees (V : Vocabulary) : Algebra V.signature Closed where
  op
    | .stop, _ => Tree.stop
    | .step es, ts => Tree.step (es.map V.read) (ts 0)
    | .choice id day, ts => Tree.choice id day (ts 0)
    | .event id day, ts => Tree.event id day (ts 0)
    | .nil, _ => Forest.nil
    | .cons label w, ts => Forest.cons label w (ts 0) (ts 1)

/-- A way to close every open end. -/
abbrev Filling (X : Kind → Type) : Type := ∀ s, X s → Closed s

/-- The tree or the forest that a part becomes when its open ends are closed. -/
def Part.close (v : Filling X) {s : Kind} (t : Part V X s) : Closed s := t.eval V.trees v

/-- The words do not matter: only what they mean. -/
theorem Vocabulary.Map.trees (f : V.Map W) : W.trees.along f.signature = V.trees :=
  congrArg Algebra.mk <| by
    funext n args s o ts
    cases o <;> simp [Vocabulary.trees, signature, Operator.translate, f.reads, Function.comp_def]

/-- Closing the open ends of what was put in the place of others. -/
theorem Part.close_fill (f : V.Map W) (k : ∀ s, X s → Part W Y s) (v : Filling Y) {s : Kind}
    (t : Part V X s) : (t.fill f k).close v = t.close fun s x => (k s x).close v :=
  (Term.eval_subst W.trees v f.signature k t).trans (by rw [f.trees]; rfl)

mutual
/-- A tree of the program, as a term. -/
def ofTree : Tree → Part .items X .tree
  | .stop => .stop
  | .step items next => .step items (ofTree next)
  | .choice id day os => .choice id day (ofForest os)
  | .event id day os => .event id day (ofForest os)
def ofForest : Forest → Part .items X .forest
  | .nil => .nil
  | .cons label w t rest => .cons label w (ofTree t) (ofForest rest)
end

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Lative/Claim.lean -/

section

/-!
# What can be said about a plan

Sentences come after terms. A *claim* is about a finished branch, and it says what the questions of
`Rainproof/Semantics.lean` say about one. A *sentence* is about a term: whatever happens from here on,
the claim holds, or it may fail, or an amount lies on average between two others. What is true is
decided by the paths of the tree, exactly as in `Rainproof/Semantics.lean`.
-/

namespace Rainproof

/-- The branch of the plan on which exactly these items happen. -/
def Plan.along (p : Plan) (items : List Item) : Branch :=
  p.branch { chance := 1, items, trail := [] }

/-- The trees of the options or outcomes. -/
def Forest.trees : Forest → List Tree
  | .nil => []
  | .cons _ _ t rest => t :: rest.trees

/-- The option with this number. As in `Forest.picked`, a number that is too large means the last. -/
def Forest.option : Forest → Nat → Option Tree
  | .nil, _ => none
  | .cons _ _ t rest, n => if n = 0 ∨ rest.isNil then some t else rest.option (n - 1)

namespace Lative

/-! ## Claims about a finished branch -/

/-- What can be true of a branch. -/
inductive Claim where
  /-- Available money is at or above the floor on every day. -/
  | neverBroke
  /-- The balance itself is, so the overdraft is never used. -/
  | neverOverdrawn
  /-- There is at least this much final money. -/
  | endsWith (least : Cents)
  /-- These rules hold in every week. -/
  | keeps (rules : List Rule)
  /-- Every payment of this loan that falls inside the plan is made on its day. -/
  | paid (loan : Nat)
  /-- Nothing is left of this loan after its last payment. -/
  | clears (loan : Nat)
  | both (a b : Claim)

def Claim.Holds (p : Plan) (b : Branch) : Claim → Prop
  | .neverBroke => ∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ b.low d
  | .neverOverdrawn => ∀ d, p.start ≤ d → d ≤ p.stop → p.floor ≤ b.lowBalance d
  | .endsWith least => least ≤ b.final
  | .keeps rules => ∀ w ∈ p.weeks, ∀ r ∈ rules, r.Holds b w
  | .paid id => ∀ l ∈ b.loans, l.id = id → ∀ r ∈ b.rows l, 0 < r.paid + r.fee →
      p.start ≤ r.day → r.day ≤ p.stop → 0 ≤ b.low r.day
  | .clears id => ∀ l ∈ b.loans, l.id = id → l.leftAtEnd (b.rows l) = 0
  | .both x y => x.Holds p b ∧ y.Holds p b

/-- An amount that every branch has. -/
inductive Amount where
  /-- Final money. -/
  | final
  /-- One if the claim fails and zero if it holds. Its average is the chance that the claim fails. -/
  | fails (c : Claim)

open Classical in
noncomputable def Amount.of (p : Plan) (b : Branch) : Amount → Rat
  | .final => b.final
  | .fails c => if c.Holds p b then 0 else 1

/-! ## What is still to come -/

/-- What can be said about everything that may still happen. -/
inductive Verdict where
  /-- The claim holds on every branch. -/
  | sure (c : Claim)
  /-- The claim fails on some branch. -/
  | risk (c : Claim)
  /-- Weighted by chance, the amount lies between `low` and `high`. -/
  | average (a : Amount) (low high : Rat)

/-- After some items, a verdict on what is still to come. -/
structure Outlook where
  before : List Item
  verdict : Verdict

/-- The same verdict, after some more items. -/
def Outlook.later (o : Outlook) (items : List Item) : Outlook :=
  { o with before := o.before ++ items }

/-- An amount on each of some paths, weighted by chance. -/
noncomputable def Amount.mean (p : Plan) (a : Amount) (before : List Item) (paths : List Path) : Rat :=
  (paths.map fun q => q.chance * a.of p (p.along (before ++ q.items))).sum

/-- The verdict is right about these paths. -/
def Outlook.On (p : Plan) (o : Outlook) (paths : List Path) : Prop :=
  match o.verdict with
  | .sure c => ∀ q ∈ paths, c.Holds p (p.along (o.before ++ q.items))
  | .risk c => ∃ q ∈ paths, ¬ c.Holds p (p.along (o.before ++ q.items))
  | .average a low high => low ≤ a.mean p o.before paths ∧ a.mean p o.before paths ≤ high

/-! ## Sentences -/

/-- What can be said about a term of each sort. -/
inductive Says : Kind → Type where
  | tree (o : Outlook) : Says .tree
  /-- There is something to pick from. -/
  | filled : Says .forest
  /-- The outlook is right for the option with this number. -/
  | option (n : Nat) (o : Outlook) : Says .forest
  | every (o : Outlook) : Says .forest
  | some (o : Outlook) : Says .forest
  /-- The weights add up to `n`. -/
  | weighs (n : Nat) : Says .forest
  /-- What these outcomes add to an average, when all the weights of the event add up to `total`, lies
  between `low` and `high`. -/
  | shares (a : Amount) (before : List Item) (total : Nat) (low high : Rat) : Says .forest

/-- What is said about a tree or a forest is true, when the user picks like this. -/
def Says.True (p : Plan) (τ : Picks) : {k : Kind} → Says k → Closed k → Prop
  | _, .tree o, t => o.On p (t.paths τ)
  | _, .filled, os => os.isNil = false
  | _, .option n o, os => ∃ t, os.option n = Option.some t ∧ o.On p (t.paths τ)
  | _, .every o, os => ∀ t ∈ os.trees, o.On p (t.paths τ)
  | _, .some o, os => ∃ t ∈ os.trees, o.On p (t.paths τ)
  | _, .weighs n, os => os.total = n
  | _, .shares a before total low high, os =>
    low ≤ a.mean p before (os.outcomes τ total) ∧ a.mean p before (os.outcomes τ total) ≤ high

/-- A sentence says something about a term. -/
structure Sentence (T : Kind → Type) where
  kind : Kind
  says : Says kind
  term : T kind

/-- The same is said about another term. -/
def Sentence.map {S T : Kind → Type} (f : ∀ k, S k → T k) (φ : Sentence S) : Sentence T :=
  ⟨φ.kind, φ.says, f φ.kind φ.term⟩

/-- Sentences, as a functor of the terms that they are about. -/
def Sentences : Functor (Families Kind) Types where
  obj := Sentence
  map := Sentence.map
  map_id _ := rfl
  map_comp _ _ := rfl

/-- The claim holds on every branch of the tree. -/
def Sentence.sure {T : Kind → Type} (c : Claim) (t : T .tree) : Sentence T :=
  ⟨.tree, .tree ⟨[], .sure c⟩, t⟩

/-- The claim fails on some branch of the tree. -/
def Sentence.risk {T : Kind → Type} (c : Claim) (t : T .tree) : Sentence T :=
  ⟨.tree, .tree ⟨[], .risk c⟩, t⟩

/-- Over the branches of the tree, the amount is on average between `low` and `high`. -/
def Sentence.average {T : Kind → Type} (a : Amount) (low high : Rat) (t : T .tree) : Sentence T :=
  ⟨.tree, .tree ⟨[], .average a low high⟩, t⟩

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Lative/Rules.lean -/

section

/-!
# The rules of proof

`Proves p σ Γ r t` says that `r` is proved of the term `t`, when the sentences of `Γ` are given, the
plan starts as `p` says, and the user has made the picks of `σ`. A choice that is still open is taken in
the hard way: what is proved holds whatever the user picks.

The rules follow the operators of a plan. Only two look at money: `stop` looks a finished branch up, and
`follows` uses what is true of all plans. No rule looks inside an open end, and this is why terms can be
put in its place.
-/

namespace Rainproof.Lative

/-- One outlook follows from others, whatever the rest of the plan is. -/
def Outlook.Follows (p : Plan) (known : List Outlook) (o : Outlook) : Prop :=
  ∀ (t : Tree) (τ : Picks), (∀ k ∈ known, k.On p (t.paths τ)) → o.On p (t.paths τ)

section

open Part

variable {V W : Vocabulary} {X Y : Kind → Type}

inductive Proves (p : Plan) (σ : Settled) (Γ : List (Sentence (Part V X))) :
    {k : Kind} → Says k → Part V X k → Prop
  /-- What is given is proved. -/
  | given {k : Kind} {r : Says k} {t : Part V X k} : ⟨k, r, t⟩ ∈ Γ → Proves p σ Γ r t
  /-- At the end of the plan, the branch is known. -/
  | stop {o : Outlook} : o.On p [Path.done] → Proves p σ Γ (.tree o) stop
  /-- What happens is added to what has happened. -/
  | step {o : Outlook} {es : List V.Entry} {t : Part V X .tree} :
      Proves p σ Γ (.tree (o.later (es.map V.read))) t → Proves p σ Γ (.tree o) (step es t)
  /-- At a choice that is made, the option that the user picked counts. -/
  | settled {o : Outlook} {id n : Nat} {day : Day} {os : Part V X .forest} : σ id = some n →
      Proves p σ Γ (.option n o) os → Proves p σ Γ (.tree o) (choice id day os)
  /-- At an open choice, every option counts. -/
  | unsettled {o : Outlook} {id : Nat} {day : Day} {os : Part V X .forest} : σ id = none →
      Proves p σ Γ .filled os → Proves p σ Γ (.every o) os → Proves p σ Γ (.tree o) (choice id day os)
  /-- A claim is sure at an event when it is sure in every outcome. -/
  | sure {c : Claim} {before : List Item} {id : Nat} {day : Day} {os : Part V X .forest} :
      Proves p σ Γ .filled os → Proves p σ Γ (.every ⟨before, .sure c⟩) os →
      Proves p σ Γ (.tree ⟨before, .sure c⟩) (event id day os)
  /-- A claim may fail at an event when it may fail in some outcome. -/
  | risk {c : Claim} {before : List Item} {id : Nat} {day : Day} {os : Part V X .forest} :
      Proves p σ Γ (.some ⟨before, .risk c⟩) os →
      Proves p σ Γ (.tree ⟨before, .risk c⟩) (event id day os)
  /-- An average at an event is the sum of the shares of the outcomes. -/
  | average {a : Amount} {before : List Item} {low high : Rat} {n id : Nat} {day : Day}
      {os : Part V X .forest} : 0 < n → Proves p σ Γ (.weighs n) os →
      Proves p σ Γ (.shares a before n low high) os →
      Proves p σ Γ (.tree ⟨before, .average a low high⟩) (event id day os)
  | filled {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ .filled (cons l w t os)
  | first {o : Outlook} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.tree o) t → Proves p σ Γ (.option 0 o) (cons l w t os)
  /-- A number that is too large means the last option. -/
  | last {o : Outlook} {n : Nat} {l : String} {w : Nat} {t : Part V X .tree} :
      Proves p σ Γ (.tree o) t → Proves p σ Γ (.option n o) (cons l w t nil)
  | next {o : Outlook} {n : Nat} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.option n o) os → Proves p σ Γ (.option (n + 1) o) (cons l w t os)
  | everyNil {o : Outlook} : Proves p σ Γ (.every o) nil
  | everyCons {o : Outlook} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.tree o) t → Proves p σ Γ (.every o) os → Proves p σ Γ (.every o) (cons l w t os)
  | someHere {o : Outlook} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.tree o) t → Proves p σ Γ (.some o) (cons l w t os)
  | someNext {o : Outlook} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.some o) os → Proves p σ Γ (.some o) (cons l w t os)
  | weighsNil : Proves p σ Γ (.weighs 0) nil
  | weighsCons {n : Nat} {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      Proves p σ Γ (.weighs n) os → Proves p σ Γ (.weighs (w + n)) (cons l w t os)
  | sharesNil {a : Amount} {before : List Item} {total : Nat} {low high : Rat} :
      low ≤ 0 → 0 ≤ high → Proves p σ Γ (.shares a before total low high) nil
  /-- An outcome adds its average times its chance. -/
  | sharesCons {a : Amount} {before : List Item} {total : Nat} {low low₁ low₂ high high₁ high₂ : Rat}
      {l : String} {w : Nat} {t : Part V X .tree} {os : Part V X .forest} :
      low ≤ (w : Rat) / total * low₁ + low₂ → (w : Rat) / total * high₁ + high₂ ≤ high →
      Proves p σ Γ (.tree ⟨before, .average a low₁ high₁⟩) t →
      Proves p σ Γ (.shares a before total low₂ high₂) os →
      Proves p σ Γ (.shares a before total low high) (cons l w t os)
  /-- What follows from the proved, whatever the rest of the plan is, is proved. -/
  | follows {known : List Outlook} {o : Outlook} {t : Part V X .tree} : o.Follows p known →
      (∀ k ∈ known, Proves p σ Γ (.tree k) t) → Proves p σ Γ (.tree o) t

/-! ## What every calculus must allow -/

variable {p : Plan} {σ : Settled}

/-- What is proved may be used as if it were given. -/
theorem Proves.cut {Γ Δ : List (Sentence (Part V X))} (h : ∀ φ ∈ Γ, Proves p σ Δ φ.says φ.term)
    {k : Kind} {r : Says k} {t : Part V X k} (d : Proves p σ Γ r t) : Proves p σ Δ r t := by
  induction d with
  | given m => exact h _ m
  | stop on => exact .stop on
  | step _ ih => exact .step ih
  | settled e _ ih => exact .settled e ih
  | unsettled e _ _ ih₁ ih₂ => exact .unsettled e ih₁ ih₂
  | sure _ _ ih₁ ih₂ => exact .sure ih₁ ih₂
  | risk _ ih => exact .risk ih
  | average n _ _ ih₁ ih₂ => exact .average n ih₁ ih₂
  | filled => exact .filled
  | first _ ih => exact .first ih
  | last _ ih => exact .last ih
  | next _ ih => exact .next ih
  | everyNil => exact .everyNil
  | everyCons _ _ ih₁ ih₂ => exact .everyCons ih₁ ih₂
  | someHere _ ih => exact .someHere ih
  | someNext _ ih => exact .someNext ih
  | weighsNil => exact .weighsNil
  | weighsCons _ ih => exact .weighsCons ih
  | sharesNil a b => exact .sharesNil a b
  | sharesCons a b _ _ ih₁ ih₂ => exact .sharesCons a b ih₁ ih₂
  | follows f _ ih => exact .follows f ih

/-- **Proofs survive substitution.** What is proved stays proved in other words, and with parts in the
place of the open ends. -/
theorem Proves.fill (f : V.Map W) (k : ∀ s, X s → Part W Y s) {Γ : List (Sentence (Part V X))}
    {s : Kind} {r : Says s} {t : Part V X s} (d : Proves p σ Γ r t) :
    Proves p σ (Γ.map (Sentence.map fun _ => Part.fill f k)) r (t.fill f k) := by
  induction d with
  | given m => exact .given (List.mem_map_of_mem (f := Sentence.map fun _ => Part.fill f k) m)
  | stop on => rw [fill_stop]; exact .stop on
  | @step o es t _ ih =>
    rw [fill_step]
    refine .step ?_
    rwa [List.map_map, show W.read ∘ f.entry = V.read from funext f.reads]
  | settled e _ ih => exact .settled e ih
  | unsettled e _ _ ih₁ ih₂ => exact .unsettled e ih₁ ih₂
  | sure _ _ ih₁ ih₂ => exact .sure ih₁ ih₂
  | risk _ ih => exact .risk ih
  | average n _ _ ih₁ ih₂ => exact .average n ih₁ ih₂
  | filled => rw [fill_cons]; exact .filled
  | first _ ih => rw [fill_cons]; exact .first ih
  | last _ ih => rw [fill_cons, fill_nil]; exact .last ih
  | next _ ih => rw [fill_cons]; exact .next ih
  | everyNil => rw [fill_nil]; exact .everyNil
  | everyCons _ _ ih₁ ih₂ => rw [fill_cons]; exact .everyCons ih₁ ih₂
  | someHere _ ih => rw [fill_cons]; exact .someHere ih
  | someNext _ ih => rw [fill_cons]; exact .someNext ih
  | weighsNil => rw [fill_nil]; exact .weighsNil
  | weighsCons _ ih => rw [fill_cons]; exact .weighsCons ih
  | sharesNil a b => rw [fill_nil]; exact .sharesNil a b
  | sharesCons a b _ _ ih₁ ih₂ => rw [fill_cons]; exact .sharesCons a b ih₁ ih₂
  | follows f _ ih => exact .follows f ih

end

end Rainproof.Lative

end

/- ========================================================================== -/
/- Rainproof/Lative/Instance.lean -/

section

/-!
# The logic of a plan

This puts the parts together. For a plan `p` and the picks `σ` that the user has made so far,
`p.logic σ` is a lative logic `(Sign, C, Θ, D, Sen, Mod, Φ, L, ⊢, ⊨)`:

* `Sign` are the words in which plans can be written, and `C` the families of open ends;
* `Θ` gives the parts of plans that are written in some words, as terms;
* `D` are the types, `Sen` are the sentences of `Rainproof/Lative/Claim.lean`, and `Φ` are finite lists;
* `L` are the sets of amounts of money. A sentence is not just true or false: it is true *after spending
  some amounts today*. This is the question "how much is safe to spend?" as a truth value;
* a model in `Mod` says how the user picks at every choice that is still open, and how the plan goes on
  at every open end;
* `⊢` are the rules of `Rainproof/Lative/Rules.lean`, and `⊨` is truth on the branches of the plan.
-/

namespace Rainproof

namespace Lative

/-- What can be written about plans. It does not depend on any one plan. -/
def planSyntax : Syntax where
  Sign := Vocabularies
  C := Families Kind
  Θ := (Terms Kind).comp Plans
  Sen := Sentences.comp (Over.all (Families Kind))
  Φ := lists

/-- Where something is said about plans: in which words, and with which open ends. -/
abbrev PlanContext : Type 1 := Context planSyntax.Θ

/-- What a sentence becomes when parts are put in the place of the open ends. -/
def Sentence.fill {a b : PlanContext} (f : a.Map b) :
    Sentence (Part a.sign a.vars) → Sentence (Part b.sign b.vars) :=
  Sentence.map fun _ => Part.fill f.sign f.vars

theorem translate_eq {a b : PlanContext} (f : a.Map b) (Γ : List (Sentence (Part a.sign a.vars))) :
    planSyntax.translate f Γ = Γ.map (Sentence.fill f) := by
  refine congrArg (List.map · Γ) (funext fun φ => congrArg (Sentence.mk φ.kind φ.says) ?_)
  exact Term.subst_subst (.id _) f.vars (Vocabulary.Map.signature f.sign) (fun _ => .var) φ.term

/-- How the user picks at every open choice, and how the plan goes on at every open end. -/
structure Model (σ : Settled) (X : Kind → Type) where
  picks : Picks
  keeps : picks.Extends σ
  ends : Filling X

/-- A model for some open ends is also one for what they are put in the place of. -/
def Model.along {σ : Settled} {a b : PlanContext} (f : a.Map b) (M : Model σ b.vars) :
    Model σ a.vars :=
  ⟨M.picks, M.keeps, fun s x => Part.close M.ends (f.vars s x)⟩

/-- The sentence is true in the model. -/
def Sentence.True (p : Plan) {σ : Settled} {V : Vocabulary} {X : Kind → Type} (M : Model σ X)
    (φ : Sentence (Part V X)) : Prop :=
  φ.says.True p M.picks (φ.term.close M.ends)

theorem Sentence.true_fill (p : Plan) {σ : Settled} {a b : PlanContext} (f : a.Map b)
    (M : Model σ b.vars) (φ : Sentence (Part a.sign a.vars)) :
    (φ.fill f).True p M ↔ φ.True p (M.along f) :=
  iff_of_eq (congrArg (φ.says.True p M.picks) (φ.term.close_fill f.sign f.vars M.ends))

/-- Every sentence of `Γ` is true in the model. -/
def Model.Satisfies (p : Plan) {σ : Settled} {V : Vocabulary} {X : Kind → Type} (M : Model σ X)
    (Γ : List (Sentence (Part V X))) : Prop :=
  ∀ φ ∈ Γ, φ.True p M

/-- Truth does not depend on whether a part is put in the place of an open end, or the open end stands
for what the part stands for. -/
theorem Model.satisfies_fill (p : Plan) {σ : Settled} {a b : PlanContext} (f : a.Map b)
    (M : Model σ b.vars) (Γ : List (Sentence (Part a.sign a.vars))) :
    M.Satisfies p (Γ.map (Sentence.fill f)) ↔ (M.along f).Satisfies p Γ := by
  simp only [Model.Satisfies, List.forall_mem_map, Sentence.true_fill]

/-- Every sentence of `Δ` is proved from `Γ`. -/
def ProvesAll (p : Plan) (σ : Settled) {V : Vocabulary} {X : Kind → Type}
    (Γ Δ : List (Sentence (Part V X))) : Prop :=
  ∀ φ ∈ Δ, Proves p σ Γ φ.says φ.term

theorem ProvesAll.fill {p : Plan} {σ : Settled} {a b : PlanContext} (f : a.Map b)
    {Γ Δ : List (Sentence (Part a.sign a.vars))} (h : ProvesAll p σ Γ Δ) :
    ProvesAll p σ (Γ.map (Sentence.fill f)) (Δ.map (Sentence.fill f)) :=
  List.forall_mem_map.mpr fun φ m => (h φ m).fill f.sign f.vars

end Lative

open Lative

/-- What follows from what about a plan. The truth value has the amounts that can be spent today so that
the proof still goes through. -/
def Plan.entailment (p : Plan) (σ : Settled) : Entailment planSyntax (.sets Cents) where
  proves {a} Γ Δ x := ProvesAll (V := a.sign) (X := a.vars) (p.spend x) σ Γ Δ
  reflexive Γ := funext fun x => propext ⟨fun _ => Truth.sets_top x, fun _ _ m => .given m⟩
  monotone Γ₁ Γ₂ Γ₃ x h φ m := by
    rcases Truth.sets_or.mp h with h | h
    · exact (h φ m).cut fun ψ m => .given (List.mem_append_left Γ₂ m)
    · exact (h φ m).cut fun ψ m => .given (List.mem_append_right Γ₁ m)
  invariant Γ₁ Γ₂ Γ₃ := funext fun x => propext <| Truth.sets_and.trans
    ⟨fun h φ m => (List.mem_append.mp m).elim (h.1 φ) (h.2 φ),
      fun h => ⟨fun φ m => h φ (List.mem_append_left Γ₃ m),
        fun φ m => h φ (List.mem_append_right Γ₂ m)⟩⟩
  transitive Γ₁ Γ₂ Γ₃ x h φ m := by
    have h := Truth.sets_and.mp h
    exact (h.2 φ m).cut fun ψ m => (List.mem_append.mp m).elim .given (h.1 ψ)
  translates f Γ₁ Γ₂ x h :=
    (congr (congrArg (ProvesAll (p.spend x) σ) (translate_eq f Γ₁)) (translate_eq f Γ₂)).mpr
      (ProvesAll.fill f h)

/-- What is true about a plan. The truth value has the amounts that can be spent today so that every
sentence is true. -/
def Plan.institution (p : Plan) (σ : Settled) : Institution planSyntax (.sets Cents) where
  Mod := {
    obj := fun a => .discrete (Model σ a.vars)
    map := fun f => .discrete (Model.along f)
    map_id := fun _ => rfl
    map_comp := fun g f => congrArg Functor.discrete <| funext fun M =>
      congrArg (Model.mk M.picks M.keeps) <| funext fun s => funext fun x => by
        have : Context.Map.vars (Context.Map.comp g f) s x = Part.fill g.sign g.vars (f.vars s x) :=
          Term.subst_subst (.id _) g.vars (Vocabulary.Map.signature g.sign) (fun _ => .var) _
        exact (congrArg (Part.close M.ends) this).trans (Part.close_fill g.sign g.vars M.ends _) }
  satisfies {a} M Γ x := Model.Satisfies (V := a.sign) (X := a.vars) (p.spend x) M Γ
  condition f M Γ := funext fun x => Eq.symm <|
    (congrArg (Model.Satisfies (p.spend x) M) (translate_eq f Γ)).trans
      (propext (M.satisfies_fill (p.spend x) f Γ))

/-- **The logic of a plan**, when the user has made the picks of `σ`. -/
def Plan.logic (p : Plan) (σ : Settled) : Logic where
  toSyntax := planSyntax
  L := .sets Cents
  entailment := p.entailment σ
  institution := p.institution σ

/-! ## Sentences about the whole plan -/

/-- Nothing is left open. -/
def Lative.NoEnds : Kind → Type := fun _ => Empty

/-- The tree of the plan, as a term in the program's own words. -/
def Plan.term (p : Plan) : Part .items NoEnds .tree := ofTree p.tree

/-- After spending `x` today, this sentence about the plan is proved from nothing. -/
def Plan.Proved (p : Plan) (σ : Settled) (x : Cents) (φ : Sentence (Part .items NoEnds)) : Prop :=
  (p.logic σ).entailment.proves (a := (⟨.items, NoEnds⟩ : PlanContext)) [] [φ] x

/-- Every choice is made. -/
def Picks.settled (τ : Picks) : Settled := fun id => some (τ id)

/-- What check 8 is about, as one claim. -/
def Plan.good (p : Plan) (least : Cents) : Claim :=
  .both .neverBroke (.both (.keeps p.rules) (.endsWith least))

/-- What a goal asks of a plan, before it compares the plans that have it. -/
def Goal.claim (g : Goal) (p : Plan) : Claim :=
  match g with
  | .richest | .freest => .both .neverBroke (.keeps p.rules)
  | .leastRisk | .safest => .keeps p.rules

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Sound.lean -/

section

/-!
# What is proved is true
-/

namespace Rainproof

/-! ## The paths of options and outcomes -/

theorem Forest.option_some : (os : Forest) → os.isNil = false → (n : Nat) → ∃ t, os.option n = some t
  | .cons _ _ t rest, _, n => by
    simp only [Forest.option]
    split
    · exact ⟨t, rfl⟩
    · rename_i more
      exact rest.option_some (by simp only [not_or, Bool.not_eq_true] at more; exact more.2) _

theorem Forest.option_mem : (os : Forest) → {n : Nat} → {t : Tree} → os.option n = some t →
    t ∈ os.trees
  | .cons _ _ s rest, n, t, h => by
    simp only [Forest.option] at h
    simp only [Forest.trees, List.mem_cons]
    split at h
    · exact .inl (Option.some.inj h).symm
    · exact .inr (rest.option_mem h)

theorem Forest.picked_option (τ : Picks) : (os : Forest) → {n : Nat} → {t : Tree} →
    os.option n = some t → ∃ label, os.picked τ n = (t.paths τ).map (Path.via label)
  | .cons label _ s rest, n, t, h => by
    simp only [Forest.option] at h
    simp only [Forest.picked]
    split at h
    · rename_i here
      rw [ite_eq_left here, Option.some.inj h]
      exact ⟨label, rfl⟩
    · rename_i more
      rw [ite_eq_right more]
      exact rest.picked_option τ h

theorem Forest.exists_outcome (τ : Picks) (total : Nat) (P : List Item → Prop) : (os : Forest) →
    ((∃ q ∈ os.outcomes τ total, P q.items) ↔ ∃ t ∈ os.trees, ∃ q ∈ t.paths τ, P q.items)
  | .nil => by simp [Forest.outcomes, Forest.trees]
  | .cons label w t rest => by
    have ih := rest.exists_outcome τ total P
    simp only [Forest.outcomes, Forest.trees, List.mem_append, List.mem_map, List.mem_cons,
      or_and_right, exists_or, exists_eq_left, ih]
    exact or_congr ⟨fun ⟨_, ⟨q, m, e⟩, h⟩ => ⟨q, m, by rw [← e] at h; exact h⟩,
      fun ⟨q, m, h⟩ => ⟨_, ⟨q, m, rfl⟩, h⟩⟩ Iff.rfl

theorem Forest.forall_outcome (τ : Picks) (total : Nat) (P : List Item → Prop) (os : Forest) :
    (∀ q ∈ os.outcomes τ total, P q.items) ↔ ∀ t ∈ os.trees, ∀ q ∈ t.paths τ, P q.items := by
  have := os.exists_outcome τ total fun items => ¬ P items
  constructor
  · intro all t m q hq
    exact Classical.byContradiction fun no =>
      have ⟨r, hr, no⟩ := this.mpr ⟨t, m, q, hq, no⟩
      no (all r hr)
  · intro all q hq
    exact Classical.byContradiction fun no =>
      have ⟨t, m, r, hr, no⟩ := this.mp ⟨q, hq, no⟩
      no (all t m r hr)

namespace Lative

theorem add_le_add {a b c d : Rat} (h : a ≤ b) (h' : c ≤ d) : a + c ≤ b + d :=
  Rat.le_trans (Rat.add_le_add_right.mpr h) (Rat.add_le_add_left.mpr h')

/-- Bounds of two amounts give bounds of a share of the one and the other together. -/
theorem share_bounds {s x y low low₁ low₂ high high₁ high₂ : Rat} (hs : 0 ≤ s)
    (le : low ≤ s * low₁ + low₂) (ge : s * high₁ + high₂ ≤ high) (hx : low₁ ≤ x ∧ x ≤ high₁)
    (hy : low₂ ≤ y ∧ y ≤ high₂) : low ≤ s * x + y ∧ s * x + y ≤ high :=
  ⟨Rat.le_trans le (add_le_add (Rat.mul_le_mul_of_nonneg_left hx.1 hs) hy.1),
    Rat.le_trans (add_le_add (Rat.mul_le_mul_of_nonneg_left hx.2 hs) hy.2) ge⟩

/-! ## What is said about paths -/

theorem exists_map {A B : Type} (f : A → B) (P : B → Prop) (l : List A) :
    (∃ b ∈ l.map f, P b) ↔ ∃ a ∈ l, P (f a) :=
  ⟨fun ⟨_, m, h⟩ => have ⟨a, m, e⟩ := List.mem_map.mp m; ⟨a, m, e ▸ h⟩,
    fun ⟨a, m, h⟩ => ⟨f a, List.mem_map_of_mem m, h⟩⟩

theorem Amount.mean_eq (p : Plan) (a : Amount) (before : List Item) (ps : List Path) :
    a.mean p before ps = weighted (fun q => a.of p (p.along (before ++ q.items))) ps := rfl

theorem Amount.mean_after (p : Plan) (a : Amount) (before items : List Item) (ps : List Path) :
    a.mean p before (ps.map (Path.after items)) = a.mean p (before ++ items) ps := by
  rw [mean_eq, weighted_map_same _ (Path.after items) fun _ => rfl]
  simp only [Path.after, ← List.append_assoc, mean_eq]

theorem Amount.mean_via (p : Plan) (a : Amount) (before : List Item) (label : String)
    (ps : List Path) : a.mean p before (ps.map (Path.via label)) = a.mean p before ps := by
  rw [mean_eq, weighted_map_same _ (Path.via label) fun _ => rfl]
  rfl

theorem Amount.mean_outcomes (p : Plan) (a : Amount) (before : List Item) (τ : Picks) (total : Nat)
    (label : String) (w : Nat) (t : Tree) (os : Forest) :
    a.mean p before ((Forest.cons label w t os).outcomes τ total) =
      (w : Rat) / total * a.mean p before (t.paths τ) + a.mean p before (os.outcomes τ total) := by
  rw [Forest.outcomes, mean_eq, weighted_append, weighted_map _ _ ((w : Rat) / total) fun _ => rfl]
  rfl

theorem Outlook.on_after (p : Plan) (o : Outlook) (items : List Item) (ps : List Path) :
    o.On p (ps.map (Path.after items)) ↔ (o.later items).On p ps := by
  obtain ⟨before, v⟩ := o
  cases v with
  | sure c => simp only [Outlook.On, Outlook.later, List.forall_mem_map, Path.after, List.append_assoc]
  | risk c => simp only [Outlook.On, Outlook.later, exists_map, Path.after, List.append_assoc]
  | average a low high => simp only [Outlook.On, Outlook.later, Amount.mean_after]

theorem Outlook.on_via (p : Plan) (o : Outlook) (label : String) (ps : List Path) :
    o.On p (ps.map (Path.via label)) ↔ o.On p ps := by
  obtain ⟨before, v⟩ := o
  cases v with
  | sure c => simp only [Outlook.On, List.forall_mem_map, Path.via]
  | risk c => simp only [Outlook.On, exists_map, Path.via]
  | average a low high => simp only [Outlook.On, Amount.mean_via]

/-- What is true at a choice is what is true of the option that is picked. -/
theorem Outlook.on_choice (p : Plan) (o : Outlook) (τ : Picks) (id : Nat) (day : Day) {os : Forest}
    {t : Tree} (h : os.option (τ id) = some t) :
    o.On p ((Tree.choice id day os).paths τ) ↔ o.On p (t.paths τ) := by
  obtain ⟨label, e⟩ := os.picked_option τ h
  rw [Tree.paths, e, on_via]

theorem Tree.event_paths (τ : Picks) (id : Nat) (day : Day) {os : Forest} (h : os.isNil = false) :
    (Tree.event id day os).paths τ = os.outcomes τ os.total := by
  rw [Tree.paths, h]; rfl

/-! ## Soundness -/

variable {p : Plan} {σ : Settled} {V : Vocabulary} {X : Kind → Type}

/-- **What is proved is true** in every model of what is given. -/
theorem Proves.sound {Γ : List (Sentence (Part V X))} (M : Model σ X) (given : M.Satisfies p Γ)
    {k : Kind} {r : Says k} {t : Part V X k} (d : Proves p σ Γ r t) :
    r.True p M.picks (t.close M.ends) := by
  induction d with
  | given m => exact given _ m
  | stop on => exact on
  | @step o es t _ ih => exact (o.on_after p (es.map V.read) _).mpr ih
  | @settled o id n day os e _ ih =>
    obtain ⟨t, h, on⟩ := ih
    exact (o.on_choice p M.picks id day (by rw [M.keeps id n e]; exact h)).mpr on
  | @unsettled o id day os _ _ _ ih₁ ih₂ =>
    obtain ⟨t, h⟩ := Forest.option_some _ ih₁ (M.picks id)
    exact (o.on_choice p M.picks id day h).mpr (ih₂ t (Forest.option_mem _ h))
  | @sure c before id day os _ _ ih₁ ih₂ =>
    show Outlook.On p ⟨before, .sure c⟩ (Tree.paths M.picks (.event id day (os.close M.ends)))
    rw [Tree.event_paths M.picks id day ih₁]
    exact (Forest.forall_outcome _ _ (fun items => c.Holds p (p.along (before ++ items))) _).mpr ih₂
  | @risk c before id day os _ ih =>
    have ⟨t, m, on⟩ := ih
    have some_ : Forest.isNil (os.close M.ends) = false := by
      revert m
      cases os.close M.ends with
      | nil => intro m; cases m
      | cons => intro _; rfl
    show Outlook.On p ⟨before, .risk c⟩ (Tree.paths M.picks (.event id day (os.close M.ends)))
    rw [Tree.event_paths M.picks id day some_]
    exact (Forest.exists_outcome _ _ (fun items => ¬ c.Holds p (p.along (before ++ items))) _).mpr ih
  | @average a before low high n id day os pos _ _ ih₁ ih₂ =>
    have some_ : Forest.isNil (os.close M.ends) = false := by
      have total : Forest.total (os.close M.ends) = n := ih₁
      revert total
      cases os.close M.ends with
      | nil => intro total; simp only [Forest.total] at total; omega
      | cons => intro _; rfl
    show Outlook.On p ⟨before, .average a low high⟩
      (Tree.paths M.picks (.event id day (os.close M.ends)))
    rw [Tree.event_paths M.picks id day some_, show Forest.total (os.close M.ends) = n from ih₁]
    exact ih₂
  | filled => rfl
  | first _ ih => exact ⟨_, rfl, ih⟩
  | @last o n l w t _ ih =>
    refine ⟨_, ?_, ih⟩
    show Forest.option (.cons l w _ .nil) n = _
    simp only [Forest.option, Forest.isNil, or_true, ite_true]
    rfl
  | @next o n l w t os _ ih =>
    obtain ⟨s, h, on⟩ := ih
    refine ⟨s, ?_, on⟩
    have some_ : Forest.isNil (os.close M.ends) = false := by
      revert h
      cases os.close M.ends with
      | nil => intro h; cases h
      | cons => intro _; rfl
    show Forest.option (Forest.cons l w _ (os.close M.ends)) (n + 1) = _
    simp only [Forest.option, some_, Nat.add_one_ne_zero, Bool.false_eq_true, or_self, ite_false,
      Nat.add_sub_cancel]
    exact h
  | everyNil => intro t m; cases m
  | everyCons _ _ ih₁ ih₂ => exact List.forall_mem_cons.mpr ⟨ih₁, ih₂⟩
  | someHere _ ih => exact ⟨_, List.mem_cons_self, ih⟩
  | someNext _ ih =>
    obtain ⟨t, m, on⟩ := ih
    exact ⟨t, List.mem_cons_of_mem _ m, on⟩
  | weighsNil => rfl
  | weighsCons _ ih => exact congrArg _ ih
  | sharesNil a b => exact ⟨a, b⟩
  | @sharesCons a before total low low₁ low₂ high high₁ high₂ l w t os le ge _ _ ih₁ ih₂ =>
    show low ≤ a.mean p before (Forest.outcomes M.picks total (.cons l w (t.close M.ends)
        (os.close M.ends))) ∧ a.mean p before (Forest.outcomes M.picks total (.cons l w
        (t.close M.ends) (os.close M.ends))) ≤ high
    rw [Amount.mean_outcomes]
    exact share_bounds (share_nonneg w total) le ge ih₁ ih₂
  | follows f _ ih => exact f _ _ ih

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Complete.lean -/

section

/-!
# What is always true can be proved

For a plan without open ends, the rules prove everything that is true whatever the user picks. What is
picked in one part of a tree does not matter in another, because no two choices share a number. So the
picks that are worst in each part can be made together.
-/

namespace Rainproof

/-! ## Only the picks at the choices of a tree matter -/

mutual
theorem Tree.paths_congr {τ τ' : Picks} : (t : Tree) → (∀ id ∈ t.choices, τ id = τ' id) →
    t.paths τ = t.paths τ'
  | .stop, _ => rfl
  | .step items next, h => by rw [Tree.paths, Tree.paths, next.paths_congr h]
  | .choice id _ os, h => by
    simp only [Tree.choices, List.mem_cons, forall_eq_or_imp] at h
    rw [Tree.paths, Tree.paths, h.1, os.picked_congr h.2]
  | .event _ _ os, h => by rw [Tree.paths, Tree.paths, os.outcomes_congr h]
theorem Forest.picked_congr {τ τ' : Picks} : (os : Forest) → (∀ id ∈ os.choices, τ id = τ' id) →
    {n : Nat} → os.picked τ n = os.picked τ' n
  | .nil, _, _ => rfl
  | .cons _ _ t rest, h, n => by
    simp only [Forest.choices, List.mem_append] at h
    rw [Forest.picked, Forest.picked, t.paths_congr fun id m => h id (.inl m),
      rest.picked_congr fun id m => h id (.inr m)]
theorem Forest.outcomes_congr {τ τ' : Picks} : (os : Forest) → (∀ id ∈ os.choices, τ id = τ' id) →
    {total : Nat} → os.outcomes τ total = os.outcomes τ' total
  | .nil, _, _ => rfl
  | .cons _ _ t rest, h, total => by
    simp only [Forest.choices, List.mem_append] at h
    rw [Forest.outcomes, Forest.outcomes, t.paths_congr fun id m => h id (.inl m),
      rest.outcomes_congr fun id m => h id (.inr m)]
end

theorem Forest.trees_choices : (os : Forest) → {t : Tree} → t ∈ os.trees → ∀ id ∈ t.choices,
    id ∈ os.choices
  | .cons _ _ s rest, t, m, id, hid => by
    simp only [Forest.choices, List.mem_append]
    rcases List.mem_cons.mp m with rfl | m
    · exact .inl hid
    · exact .inr (rest.trees_choices m id hid)

/-- Every option has a number. -/
theorem Forest.mem_option : (os : Forest) → {t : Tree} → t ∈ os.trees → ∃ n, os.option n = some t
  | .cons _ _ s rest, t, m => by
    rcases List.mem_cons.mp m with rfl | m
    · exact ⟨0, by simp [Forest.option]⟩
    · obtain ⟨n, h⟩ := rest.mem_option m
      refine ⟨n + 1, ?_⟩
      have : rest.isNil = false := by cases rest <;> first | rfl | cases m
      simpa [Forest.option, this] using h

/-- Some picks inside a part of the tree, and other picks everywhere else. -/
def Picks.join (ids : List Nat) (τ₁ τ₂ : Picks) : Picks := fun id =>
  if id ∈ ids then τ₁ id else τ₂ id

theorem Picks.join_extends {ids : List Nat} {τ₁ τ₂ : Picks} {σ : Settled} (h₁ : τ₁.Extends σ)
    (h₂ : τ₂.Extends σ) : (Picks.join ids τ₁ τ₂).Extends σ := by
  intro id n e
  simp only [Picks.join]
  split
  · exact h₁ id n e
  · exact h₂ id n e

theorem Picks.join_in {ids : List Nat} {τ₁ τ₂ : Picks} {id : Nat} (h : id ∈ ids) :
    Picks.join ids τ₁ τ₂ id = τ₁ id := ite_eq_left h

theorem Picks.join_out {ids : List Nat} {τ₁ τ₂ : Picks} {id : Nat} (h : id ∉ ids) :
    Picks.join ids τ₁ τ₂ id = τ₂ id := ite_eq_right h

/-- What is settled can always be kept. -/
def Settled.first (σ : Settled) : Picks := fun id => (σ id).getD 0

theorem Settled.first_extends (σ : Settled) : σ.first.Extends σ := by
  intro id n h
  simp [Settled.first, h]

/-! ## The picks with the highest and the lowest average -/

theorem weighted_neg (f : Path → Rat) (ps : List Path) :
    weighted (fun q => -f q) ps = -weighted f ps := by
  induction ps with
  | nil => simp [weighted, Rat.neg_zero]
  | cons q ps ih =>
    simp only [weighted, List.map_cons, List.sum_cons] at ih ⊢
    rw [ih, Rat.neg_add, Rat.mul_neg]

theorem Tree.highest (σ : Settled) (t : Tree) (h : t.choices.Nodup) (f : Path → Rat) :
    ∃ ρ : Picks, ρ.Extends σ ∧
      ∀ τ : Picks, τ.Extends σ → weighted f (t.paths τ) ≤ weighted f (t.paths ρ) := by
  have key := t.best_best .average σ (fun q => some (f q, 0)) h
  have all (τ : Picks) : Worth.All (fun q => some (f q, 0)) (t.paths τ) := fun _ _ => rfl
  have score (τ : Picks) : t.total .average τ (Worth.score fun q => some (f q, 0)) =
      weighted f (t.paths τ) := by
    rw [t.total_average, t.average_spec]; rfl
  revert key
  cases t.best .average σ fun q => some (f q, 0) with
  | none => intro key; exact absurd (all _) (key _ σ.first_extends)
  | some b =>
    intro ⟨_, own, best⟩
    refine ⟨b.fill σ, b.fill_extends σ, fun τ hτ => ?_⟩
    rw [← score, ← score, own]
    exact best τ hτ (all τ)

theorem Forest.highest (σ : Settled) (os : Forest) (h : os.choices.Nodup) (total : Nat)
    (f : Path → Rat) : ∃ ρ : Picks, ρ.Extends σ ∧ ∀ τ : Picks, τ.Extends σ →
      weighted f (os.outcomes τ total) ≤ weighted f (os.outcomes ρ total) := by
  by_cases empty : os.isNil
  · have : os = .nil := by cases os <;> first | rfl | cases empty
    subst this
    exact ⟨σ.first, σ.first_extends, fun _ _ => Rat.le_refl⟩
  · have some_ : os.isNil = false := by simpa using empty
    have key (τ : Picks) (hτ : τ.Extends σ) :=
      os.bestOf_spec .average hτ (fun q => some (f q, 0)) total some_
    have fresh := os.bestOf_fresh .average σ (fun q => some (f q, 0)) total h
    have all (τ : Picks) : Worth.All (fun q => some (f q, 0)) (os.outcomes τ total) := fun _ _ => rfl
    have score (τ : Picks) : os.totalOf .average τ (Worth.score fun q => some (f q, 0)) total =
        weighted f (os.outcomes τ total) := by
      rw [os.totalOf_average τ _ _ some_, os.averageOf_spec]; rfl
    revert key fresh
    cases os.bestOf .average σ (fun q => some (f q, 0)) total with
    | none => intro key _; exact absurd (all _) (key _ σ.first_extends)
    | some b =>
      intro key fresh
      have own := (key _ (b.fill_extends σ)).2 (Best.fill_follows (fresh b rfl))
      refine ⟨b.fill σ, b.fill_extends σ, fun τ hτ => ?_⟩
      rw [← score, ← score, own.2]
      exact (key τ hτ).1 (all τ)

theorem Tree.lowest (σ : Settled) (t : Tree) (h : t.choices.Nodup) (f : Path → Rat) :
    ∃ ρ : Picks, ρ.Extends σ ∧
      ∀ τ : Picks, τ.Extends σ → weighted f (t.paths ρ) ≤ weighted f (t.paths τ) := by
  obtain ⟨ρ, hρ, best⟩ := t.highest σ h fun q => -f q
  refine ⟨ρ, hρ, fun τ hτ => ?_⟩
  have := best τ hτ
  rw [weighted_neg, weighted_neg] at this
  exact Rat.neg_le_neg_iff.mp this

theorem Forest.lowest (σ : Settled) (os : Forest) (h : os.choices.Nodup) (total : Nat)
    (f : Path → Rat) : ∃ ρ : Picks, ρ.Extends σ ∧ ∀ τ : Picks, τ.Extends σ →
      weighted f (os.outcomes ρ total) ≤ weighted f (os.outcomes τ total) := by
  obtain ⟨ρ, hρ, best⟩ := os.highest σ h total fun q => -f q
  refine ⟨ρ, hρ, fun τ hτ => ?_⟩
  have := best τ hτ
  rw [weighted_neg, weighted_neg] at this
  exact Rat.neg_le_neg_iff.mp this

/-! ## Whole trees -/

mutual
theorem Tree.Whole.nodup : {t : Tree} → t.Whole → t.choices.Nodup
  | .stop, _ => List.nodup_nil
  | .step _ next, h => Tree.Whole.nodup (t := next) h
  | .choice _ _ _, h => List.nodup_cons.mpr ⟨h.2.1, Forest.Whole.nodup h.2.2⟩
  | .event _ _ _, h => Forest.Whole.nodup h.2
theorem Forest.Whole.nodup : {os : Forest} → os.Whole → os.choices.Nodup
  | .nil, _ => List.nodup_nil
  | .cons _ _ _ _, h => List.nodup_append.mpr
    ⟨Tree.Whole.nodup h.2.2.1, Forest.Whole.nodup h.2.2.2, fun a ha _ hb e => h.2.1 a ha (e ▸ hb)⟩
end

mutual
theorem Tree.whole {home known stop} : (t : Tree) → {since : Day} → {loans : List Nat} →
    t.valid home known stop since loans → t.choices.Nodup → t.Whole
  | .stop, _, _, _, _ => trivial
  | .step _ next, _, _, h, once => by
    simp only [Tree.valid, Bool.and_eq_true] at h
    exact next.whole h.2 once
  | .choice id _ os, _, _, h, once => by
    simp only [Tree.valid, Bool.and_eq_true, Bool.not_eq_true'] at h
    have once := List.nodup_cons.mp once
    exact ⟨h.1.2, once.1, os.whole h.2 once.2⟩
  | .event _ _ os, _, _, h, once => by
    simp only [Tree.valid, Bool.and_eq_true, Bool.not_eq_true'] at h
    exact ⟨h.1.2, os.whole h.2 once⟩
theorem Forest.whole {home known stop} : (os : Forest) → {since : Day} → {loans : List Nat} →
    os.valid home known stop since loans → os.choices.Nodup → os.Whole
  | .nil, _, _, _, _ => trivial
  | .cons _ _ t rest, _, _, h, once => by
    simp only [Forest.valid, Bool.and_eq_true, decide_eq_true_eq] at h
    have once := List.nodup_append.mp once
    exact ⟨h.1.1, fun a ha hb => once.2.2 a ha a hb rfl, t.whole h.1.2 once.1, rest.whole h.2 once.2.1⟩
end

theorem Plan.whole {p : Plan} (h : p.valid) : p.tree.Whole :=
  have ⟨_, _, once, _, tree⟩ := Plan.valid_parts h
  p.tree.whole tree once

theorem Forest.Whole.total_pos : {os : Forest} → os.Whole → os.isNil = false → 0 < os.total
  | .cons _ _ _ _, h, _ => Nat.add_pos_left h.1 _

namespace Lative

variable {p : Plan} {σ : Settled} {V : Vocabulary} {X : Kind → Type}

/-- If no list of options is open, a term that stands for no options is the empty list. -/
theorem Part.nil_of_close (lists : X .forest → False) (v : Filling X) (os : Part V X .forest) :
    Forest.isNil (os.close v) = true → os = Part.nil := by
  suffices h : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, _ => True
      | .forest, os => Forest.isNil (os.close v) = true → os = Part.nil from h os
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree => trivial
    | forest => exact (lists x).elim
  | nil => exact fun _ => rfl
  | cons l w t os _ _ => intro h; cases h
  | _ => trivial

/-! ## Completeness -/

/-- **What is always true can be proved.** If something is true of a part without open ends whatever the
user picks, then the rules prove it. -/
theorem Proves.complete {Γ : List (Sentence (Part V X))} (closed : ∀ s, X s → False) (v : Filling X)
    {k : Kind} (t : Part V X k) : ∀ r : Says k, Whole (t.close v) →
      (∀ τ : Picks, τ.Extends σ → r.True p τ (t.close v)) → Proves p σ Γ r t := by
  induction t using Part.induct with
  | var k x => exact (closed k x).elim
  | stop =>
    intro r _ h
    cases r with | tree o => exact .stop (h _ σ.first_extends)
  | step es t ih =>
    intro r whole h
    cases r with | tree o =>
    exact .step (ih _ whole fun τ hτ => (o.on_after p _ _).mp (h τ hτ))
  | choice id day os ih =>
    intro r whole h
    cases r with | tree o =>
    change Tree.Whole (.choice id day (os.close v)) at whole
    obtain ⟨some_, new, whole⟩ := whole
    cases e : σ id with
    | some n =>
      refine .settled e (ih _ whole fun τ hτ => ?_)
      obtain ⟨t, ht⟩ := Forest.option_some _ some_ n
      exact ⟨t, ht, (o.on_choice p τ id day (by rw [hτ id n e]; exact ht)).mp (h τ hτ)⟩
    | none =>
      refine .unsettled e (ih .filled whole fun _ _ => some_) (ih _ whole fun τ hτ t m => ?_)
      obtain ⟨n, ht⟩ := Forest.mem_option _ m
      have keeps : (Picks.join [id] (fun _ => n) τ).Extends σ := by
        intro i j e'
        by_cases same : i = id
        · subst same; rw [e] at e'; cases e'
        · rw [Picks.join_out (by simpa using same)]; exact hτ i j e'
      have on := (o.on_choice p (Picks.join [id] (fun _ => n) τ) id day (t := t)
        (by rw [Picks.join_in (by simp)]; exact ht)).mp (h _ keeps)
      rwa [t.paths_congr fun i hi => Picks.join_out (by
        simp only [List.mem_singleton]
        rintro rfl
        exact new (Forest.trees_choices _ m _ hi))] at on
  | event id day os ih =>
    intro r whole h
    cases r with | tree o =>
    change Tree.Whole (.event id day (os.close v)) at whole
    obtain ⟨some_, whole⟩ := whole
    have h (τ : Picks) (hτ : τ.Extends σ) :
        o.On p (Forest.outcomes τ (Forest.total (os.close v)) (os.close v)) := by
      rw [← Tree.event_paths τ id day some_]; exact h τ hτ
    obtain ⟨before, verdict⟩ := o
    cases verdict with
    | sure c =>
      exact .sure (ih .filled whole fun _ _ => some_) (ih _ whole fun τ hτ =>
        (Forest.forall_outcome _ _ (fun items => c.Holds p (p.along (before ++ items))) _).mp (h τ hτ))
    | risk c =>
      exact .risk (ih _ whole fun τ hτ =>
        (Forest.exists_outcome _ _ (fun items => ¬ c.Holds p (p.along (before ++ items))) _).mp (h τ hτ))
    | average a low high =>
      exact .average (Forest.Whole.total_pos whole some_) (ih (.weighs _) whole fun _ _ => rfl)
        (ih _ whole h)
  | nil =>
    intro r _ h
    have h := h _ σ.first_extends
    cases r with
    | filled => cases h
    | option => obtain ⟨_, e, _⟩ := h; cases e
    | every => exact .everyNil
    | some => obtain ⟨_, m, _⟩ := h; cases m
    | weighs n => cases h; exact .weighsNil
    | shares => exact .sharesNil h.1 h.2
  | cons l w t os iht ihos =>
    intro r whole h
    change Forest.Whole (.cons l w (t.close v) (os.close v)) at whole
    change ∀ τ : Picks, _ → r.True p τ (Forest.cons l w (t.close v) (os.close v)) at h
    obtain ⟨_, apart, wt, wos⟩ := whole
    cases r with
    | filled => exact .filled
    | option n o =>
      by_cases zero : n = 0
      · subst zero
        refine .first (iht _ wt fun τ hτ => ?_)
        obtain ⟨_, e, on⟩ := h τ hτ
        cases e
        exact on
      · by_cases empty : Forest.isNil (os.close v) = true
        · rw [os.nil_of_close (closed _) v empty]
          refine .last (iht _ wt fun τ hτ => ?_)
          obtain ⟨s, e, on⟩ := h τ hτ
          rw [Forest.option, ite_eq_left (.inr empty)] at e
          cases e
          exact on
        · obtain ⟨m, rfl⟩ := Nat.exists_eq_succ_of_ne_zero zero
          refine .next (ihos _ wos fun τ hτ => ?_)
          obtain ⟨s, e, on⟩ := h τ hτ
          rw [Forest.option, ite_eq_right (by simp [empty])] at e
          exact ⟨s, e, on⟩
    | every o =>
      exact .everyCons (iht _ wt fun τ hτ => h τ hτ _ List.mem_cons_self)
        (ihos _ wos fun τ hτ s m => h τ hτ s (List.mem_cons_of_mem _ m))
    | some o =>
      by_cases here : ∀ τ : Picks, τ.Extends σ → o.On p (Tree.paths τ (t.close v))
      · exact .someHere (iht (.tree o) wt here)
      · simp only [Classical.not_forall] at here
        obtain ⟨τ₁, h₁, no⟩ := here
        refine .someNext (ihos _ wos fun τ hτ => ?_)
        obtain ⟨s, m, on⟩ := h _ (Picks.join_extends (ids := Tree.choices (t.close v)) h₁ hτ)
        rcases List.mem_cons.mp m with rfl | m
        · rw [Tree.paths_congr _ fun i hi => Picks.join_in hi] at on
          exact absurd on no
        · rw [Tree.paths_congr _ fun i hi => Picks.join_out fun hi' =>
            apart i hi' (Forest.trees_choices _ m _ hi)] at on
          exact ⟨s, m, on⟩
    | weighs n =>
      have : w + Forest.total (os.close v) = n := h _ σ.first_extends
      subst this
      exact .weighsCons (ihos (.weighs _) wos fun _ _ => rfl)
    | shares a before total low high =>
      have both (τ₁ τ₂ : Picks) (h₁ : τ₁.Extends σ) (h₂ : τ₂.Extends σ) :
          low ≤ (w : Rat) / total * a.mean p before (Tree.paths τ₁ (t.close v)) +
              a.mean p before (Forest.outcomes τ₂ total (os.close v)) ∧
            (w : Rat) / total * a.mean p before (Tree.paths τ₁ (t.close v)) +
              a.mean p before (Forest.outcomes τ₂ total (os.close v)) ≤ high := by
        have h := h _ (Picks.join_extends (ids := Tree.choices (t.close v)) h₁ h₂)
        rw [Says.True, Amount.mean_outcomes, Tree.paths_congr _ fun i hi => Picks.join_in hi,
          Forest.outcomes_congr _ fun i hi => Picks.join_out fun hi' => apart i hi' hi] at h
        exact h
      obtain ⟨τ₁, e₁, least₁⟩ := Tree.lowest σ (t.close v) wt.nodup fun q =>
        a.of p (p.along (before ++ q.items))
      obtain ⟨ρ₁, f₁, most₁⟩ := Tree.highest σ (t.close v) wt.nodup fun q =>
        a.of p (p.along (before ++ q.items))
      obtain ⟨τ₂, e₂, least₂⟩ := Forest.lowest σ (os.close v) wos.nodup total fun q =>
        a.of p (p.along (before ++ q.items))
      obtain ⟨ρ₂, f₂, most₂⟩ := Forest.highest σ (os.close v) wos.nodup total fun q =>
        a.of p (p.along (before ++ q.items))
      exact .sharesCons (both τ₁ τ₂ e₁ e₂).1 (both ρ₁ ρ₂ f₁ f₂).2
        (iht (.tree ⟨before, .average a _ _⟩) wt fun τ hτ => ⟨least₁ τ hτ, most₁ τ hτ⟩)
        (ihos (.shares a before total _ _) wos fun τ hτ => ⟨least₂ τ hτ, most₂ τ hτ⟩)

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Check/Ranges.lean -/

section

/-!
# Every rate in a range

A box gives each rate that is not known yet a range. For a whole box at once, one pass over a branch
finds money that is never more than what the branch has at any rate in the box. If that is enough,
the box is settled. If not, a real rate in the box is tried, the box is cut in two, and both halves
are looked at in the same way.

Trying only the ends of a range would not do: amounts are rounded to the cent, and this can put the
worst rate somewhere in the middle.
-/

namespace Rainproof

/-- Where something may lie. Both ends belong to it. -/
structure Span (α : Type) where
  low : α
  high : α
deriving Repr, DecidableEq

/-- Where the units of a currency may lie, if they lie in `usual` without the box. -/
def unitsIn : (box : List Range) → (currency : String) → (usual : Span Rat) → Span Rat
  | [], _, usual => usual
  | r :: box, c, usual => unitsIn box c (if r.rate = .exchange c then ⟨r.low, r.high⟩ else usual)

/-- Where the yearly rate of a loan may lie, if it lies in `usual` without the box. -/
def yearlyIn : (box : List Range) → (loan : Nat) → (usual : Span Rat) → Span Rat
  | [], _, usual => usual
  | r :: box, id, usual => yearlyIn box id (if r.rate = .loan id then ⟨r.low, r.high⟩ else usual)

/-- The units of a currency at some rates. -/
def unitsAt : (box : List Range) → (rates : List Rat) → (currency : String) → (usual : Rat) → Rat
  | r :: box, x :: rates, c, usual =>
    unitsAt box rates c (if r.rate = .exchange c then x else usual)
  | _, _, _, usual => usual

/-- The yearly rate of a loan at some rates. -/
def yearlyAt : (box : List Range) → (rates : List Rat) → (loan : Nat) → (usual : Rat) → Rat
  | r :: box, x :: rates, id, usual =>
    yearlyAt box rates id (if r.rate = .loan id then x else usual)
  | _, _, _, usual => usual

/-- What happens, at some rates. -/
def Fact.at (box : List Range) (rates : List Rat) : Fact → Fact
  | .loan l => .loan { l with yearly := yearlyAt box rates l.id l.yearly }
  | f => f

/-- The branch that follows a path at some rates. It is a branch of `Plan.at`. -/
def Plan.branchAt (p : Plan) (box : List Range) (rates : List Rat) (q : Path) : Branch :=
  { p.branch q with
    items := q.items.map fun i => { i with fact := i.fact.at box rates }
    quotes := p.quotes.map fun q => { q with units := unitsAt box rates q.currency q.units } }

/-! ## Loans -/

/-- What may happen to a loan on one of its monthly dates. -/
structure RowSpan where
  day : Day
  /-- What is paid, with the fee. -/
  pay : Span Nat
  left : Span Nat
deriving Repr, DecidableEq

/-- What is paid on a monthly date, with the fee for repaying early. -/
def payOn (early waiting : Bool) (earlyFee : Rat) (instalment due : Nat) : Nat :=
  let usual := if waiting then 0 else min instalment due
  if early then due + timesUp (due - usual) earlyFee else usual

/-- What is left after a monthly date. -/
def leftOn (early waiting : Bool) (instalment due : Nat) : Nat :=
  if early then 0 else if waiting then due else due - instalment

/-- `Loan.rowsFrom` when the rate is only known to lie somewhere. -/
def Loan.spansFrom (l : Loan) (yearlyOn : Day → Span Rat) (early : Day → Bool) :
    (n wait : Nat) → (month : Int) → (left instalment : Span Nat) → (was : Span Rat) → List RowSpan
  | 0, _, _, _, _, _ => []
  | n + 1, wait, month, left, instalment, was =>
    let day := monthLater l.first month
    let now := yearlyOn day
    let instalment : Span Nat :=
      if now = was ∨ l.typed.isSome then instalment
      else
        let new : Span Nat :=
          { low := smallestInstalment (now.low / 12) wait (n + 1 - wait) left.low
            high := smallestInstalment (now.high / 12) wait (n + 1 - wait) left.high }
        if was.high < now.low ∨ now.high < was.low then new
        else { low := min instalment.low new.low, high := max instalment.high new.high }
    let due : Span Nat :=
      { low := withInterest left.low (now.low / 12), high := withInterest left.high (now.high / 12) }
    let all := early day
    let waiting := decide (0 < wait)
    let after : Span Nat :=
      { low := leftOn all waiting instalment.high due.low
        high := leftOn all waiting instalment.low due.high }
    let pay : Span Nat :=
      if all then
        { low := payOn true waiting l.earlyFee instalment.high due.low
          high := payOn true waiting l.earlyFee instalment.low due.high }
      else
        { low := payOn false waiting l.earlyFee instalment.low due.low
          high := payOn false waiting l.earlyFee instalment.high due.high }
    { day, pay, left := after } ::
      l.spansFrom yearlyOn early n (wait - 1) (month + 1) after instalment now

/-- All the monthly dates of a loan along a branch, for every rate in the box. -/
def Branch.spans (b : Branch) (box : List Range) (l : Loan) : List RowSpan :=
  let usual := yearlyIn box l.id ⟨l.yearly, l.yearly⟩
  let rates := b.items.filterMap fun i => match i.fact with
    | .loanRate id day yearly => if id = l.id then some (day, yearly) else none
    | _ => none
  let instalment : Span Nat := match l.typed with
    | some i => ⟨i, i⟩
    | none => { low := smallestInstalment (usual.low / 12) l.wait l.payments l.amount
                high := smallestInstalment (usual.high / 12) l.wait l.payments l.amount }
  l.spansFrom (inForce (rates.map fun c => (c.1, ⟨c.2, c.2⟩)) usual)
    (fun d => b.items.any fun i => match i.fact with
      | .repayEarly id day => id = l.id ∧ day ≤ d
      | _ => false)
    (l.wait + l.payments) l.wait (-l.wait) ⟨l.amount, l.amount⟩ instalment usual

/-- What may still be owed at the end of a day. -/
def spanLeft (amount : Nat) (rows : List RowSpan) (d : Day) : Span Nat :=
  ((rows.takeWhile (·.day ≤ d)).getLast?.map (·.left)).getD ⟨amount, amount⟩

/-! ## A branch in a box -/

/-- `Branch.flowsOf`, for any way to value money and any payments of loans. -/
def flowsWith (valueIn valueOut : Money → Day → Nat) (pays : Loan → List (Day × Nat)) (i : Item) :
    List Flow :=
  match i.fact with
  | .income first last m tax => (monthly first last).map fun d =>
      match tax with
      | .share part =>
        { Flow.nothing d with in_ := valueIn m d - timesUp (valueIn m d) part }
      | .bands => { Flow.nothing d with taxed := valueIn m d }
  | .bill first last m => (monthly first last).map fun d =>
      { Flow.nothing d with out := valueOut m d }
  | .help _ d m payBack =>
      { Flow.nothing d with in_ := valueIn m d } ::
        payBack.toList.map fun back => { Flow.nothing back with out := valueOut m back }
  | .loan l =>
      { Flow.nothing l.day with in_ := valueIn ⟨l.amount - l.setUpFee, l.currency⟩ l.day } ::
        ((pays l).filter fun x => 0 < x.2).map fun x =>
          { Flow.nothing x.1 with
            out := valueOut ⟨x.2, l.currency⟩ x.1, late := valueOut ⟨l.lateFee, l.currency⟩ x.1 }
  | _ => []

/-- `Branch.debts`, for any way to value money and anything that is left of loans. -/
def owedWith (valueOut : Money → Day → Nat) (left : Loan → Nat) (stop : Day) (items : List Item) :
    Nat :=
  (items.map fun i => match i.fact with
    | .loan l => valueOut ⟨left l, l.currency⟩ stop
    | .help _ _ m (some back) => if stop < back then valueOut m stop else 0
    | _ => 0).sum

/-- The branch with each currency at one end of its range. -/
def Branch.quotedAt (b : Branch) (box : List Range) (pick : Span Rat → Rat) : Branch :=
  { b with quotes := b.quotes.map fun q =>
      { q with units := pick (unitsIn box q.currency ⟨q.units, q.units⟩) } }

/-- The values of a function at some places, worked out once. -/
def remember [BEq α] (f : α → β) (places : List α) : List (α × β) := places.map fun x => (x, f x)

/-- The value of a function, which is remembered at some places. -/
def remembered [BEq α] (known : List (α × β)) (f : α → β) (x : α) : β :=
  match known.lookup x with
  | some y => y
  | none => f x

/-- One of the two bounds of `Branch.runsIn`. Money comes in at the rates of `ins` and goes out at those
of `outs`, and `pick` says which end of what is paid and left counts. -/
def Branch.sideIn (b : Branch) (box : List Range) (ins outs : Branch) (pick : Span Nat → Nat) :
    Run × Nat :=
  let known := remember (b.spans box) (b.items.filterMap (·.loan?))
  let spans := remembered known (b.spans box)
  let flows := flowsWith ins.valueIn outs.valueOut fun l => (spans l).map fun r => (r.day, pick r.pay)
  ({ start := b.start, stop := b.stop, money := ins.begin, groups := b.items.map flows
     incomes := (b.items.filter (·.isBanded)).flatMap flows
     bank := b.bank, changes := b.items.filterMap (·.bankChange)
     cost := b.costBefore, earned := b.earnedBefore, taxYear := b.taxYear },
   owedWith outs.valueOut (fun l => pick (spanLeft l.amount (spans l) b.stop)) b.stop b.items)

/-- Two bounds for a branch, over every rate in a box: `low` has never more money than the branch,
and `high` never less. Each comes with a bound for what is still owed at the end. It is put in place
where it is used, so that only the bound that is needed is worked out. -/
@[inline] def Branch.runsIn (b : Branch) (box : List Range) : Span (Run × Nat) :=
  -- Where a unit of home money buys little, foreign money is worth the most.
  let most := b.quotedAt box (·.low)
  let least := b.quotedAt box (·.high)
  { low := b.sideIn box least most (·.high), high := b.sideIn box most least (·.low) }

/-- Money after the last flow, minus what is owed. -/
def endOf (x : Run × Nat) : Cents := x.1.final x.2

/-- How far the lowest point of a run is above the floor. -/
def Run.above (r : Run) (floor : Cents) : Cents :=
  lowest false r.bank.overdraft r.moments r.begin - floor

/-! ## Three questions about a branch, each as a number to be made as low as possible -/

/-- Something about a path that changes with the rates, and a bound for it over a box. -/
structure Question where
  /-- For every rate in the box, it is at least this. -/
  lower : (box : List Range) → Int
  /-- What it is at some rates. -/
  value : (rates : List Rat) → Int

/-- How far the lowest point of the money is above the floor. -/
def askRoom (p : Plan) (ranges : List Range) (q : Path) : Question :=
  { lower := fun box => ((p.branch q).runsIn box).low.1.above p.floor
    value := fun rates => (p.branchAt ranges rates q).run.above p.floor }

/-- One if every rule holds, and zero if not. -/
def askRules (p : Plan) (weeks : List Week) (ranges : List Range) (q : Path) : Question :=
  let one (b : Branch) : Int := if (b.breaks weeks p.rules).isNone then 1 else 0
  { lower := fun box => one ((p.branch q).quotedAt box (·.low))
    value := fun rates => one (p.branchAt ranges rates q) }

/-- Final money. -/
def askEnd (p : Plan) (ranges : List Range) (q : Path) : Question :=
  { lower := fun box => endOf ((p.branch q).runsIn box).low
    value := fun rates => (p.branchAt ranges rates q).finalQuick }

/-- Final money, with the sign changed: making it low makes final money high. -/
def askTop (p : Plan) (ranges : List Range) (q : Path) : Question :=
  { lower := fun box => -endOf ((p.branch q).runsIn box).high
    value := fun rates => -(p.branchAt ranges rates q).finalQuick }

/-! ## The search -/

/-- Cuts one of the ranges of a box in two. -/
def halve : (box : List Range) → (n : Nat) → List Range × List Range
  | [], _ => ([], [])
  | r :: box, 0 =>
    let middle := (r.low + r.high) / 2
    ({ r with high := middle } :: box, { r with low := middle } :: box)
  | r :: box, n + 1 => let (one, other) := halve box n; (r :: one, r :: other)

/-- The number of the range that is widest for its size, if there is one to cut. A size of zero means
that the range does not matter. -/
def widest (sizes : List Rat) (box : List Range) : Option Nat :=
  let widths := (box.zip sizes).map fun (r, size) => if size ≤ 0 then 0 else (r.high - r.low) / size
  let best := widths.zipIdx.foldl (init := ((0 : Rat), 0)) fun best x =>
    if best.1 < x.1 then x else best
  if 0 < best.1 then some best.2 else none

/-- What a search found. -/
structure Hunted where
  /-- For every rate in the box, the answer is at least this. -/
  bound : Int
  /-- The lowest answer at any rate that was tried. When it is the bound, it is the lowest of all. -/
  best : Int
  /-- The rates that gave it. -/
  rates : List Rat
  /-- How many more boxes may be cut. -/
  left : Nat
deriving Repr

/-- Looks for the lowest answer in a box. A box is not cut again when it cannot have a lower answer
than the best one, and when only `enough` matters it stops as soon as that is decided. -/
def hunt (ask : Question) (sizes : List Rat) (enough : Option Int) :
    (depth : Nat) → (box : List Range) → (best : Int) → (rates : List Rat) → (left : Nat) → Hunted
  | 0, box, best, rates, left => ⟨ask.lower box, best, rates, left⟩
  | n + 1, box, best, rates, left =>
    let bound := ask.lower box
    if best ≤ bound || left == 0 || enough.any (fun e => decide (e ≤ bound) || decide (best < e)) then
      ⟨bound, best, rates, left⟩
    else match widest sizes box with
      | none => ⟨bound, best, rates, left⟩
      | some i =>
        let middle := box.map fun r => (r.low + r.high) / 2
        let here := ask.value middle
        let (best, rates) := if here < best then (here, middle) else (best, rates)
        let (one, other) := halve box i
        let a := hunt ask sizes enough n one best rates (left - 1)
        let b := hunt ask sizes enough n other a.best a.rates a.left
        ⟨min a.bound b.bound, b.best, b.rates, b.left⟩

/-- Goes through the ranges once and moves each rate to the end where the answer is lower. -/
def corner (value : List Rat → Int) : (done rest : List Rat) → List Range → (best : Int) →
    Int × List Rat
  | done, _ :: rest, r :: box, best =>
    let other := done ++ r.high :: rest
    let there := value other
    if there < best then corner value (done ++ [r.high]) rest box there
    else corner value (done ++ [r.low]) rest box best
  | done, rest, _, best => (best, done ++ rest)

/-- Whether a rate plays any part along a path. -/
def Range.matters (r : Range) (p : Plan) (q : Path) : Bool :=
  let uses (m : Money) : Bool := r.rate == .exchange m.currency
  p.accounts.any uses || q.items.any fun i => match i.fact with
    | .income _ _ m _ | .bill _ _ m | .help _ _ m _ => uses m
    | .loan l => r.rate == .loan l.id || r.rate == .exchange l.currency
    | _ => false

/-- How many times a range can be cut in two. Amounts jump by a cent at some rates, and no number of
cuts settles a box with such a rate at its edge. This many leave less than a billionth of the range. -/
def huntDepth : Nat := 30

/-- Answers a question for every rate in the ranges. -/
def Question.over (ask : Question) (sizes : List Rat) (enough : Option Int) (ranges : List Range)
    (cuts : Nat) : Hunted :=
  let lows := ranges.map (·.low)
  let (best, rates) := corner ask.value [] lows ranges (ask.value lows)
  hunt ask sizes enough huntDepth ranges best rates cuts

/-! ## The whole plan -/

mutual
/-- Every path that the settled picks can still lead to. -/
def Tree.openPaths (σ : Settled) : Tree → List Path
  | .stop => [Path.done]
  | .step items next => (next.openPaths σ).map (Path.after items)
  | .choice id _ options =>
    match σ id with
    | some n => options.openPicked σ n
    | none => if options.isNil then [Path.done] else options.openAll σ none
  | .event _ _ outcomes =>
    if outcomes.isNil then [Path.done] else outcomes.openAll σ (some outcomes.total)
def Forest.openPicked (σ : Settled) : Forest → Nat → List Path
  | .nil, _ => [Path.done]
  | .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then (t.openPaths σ).map (Path.via label) else rest.openPicked σ (n - 1)
/-- The paths through every option, or through every outcome if the weights sum to `total`. -/
def Forest.openAll (σ : Settled) (total : Option Nat) : Forest → List Path
  | .nil => []
  | .cons label w t rest =>
    (t.openPaths σ).map (match total with
      | some total => Path.byChance label w total
      | none => Path.via label) ++ rest.openAll σ total
end

/-- What the ranges do to one path. -/
structure PathRange where
  path : Path
  room : Hunted
  rules : Hunted
  /-- The lowest final money. -/
  low : Hunted
  /-- The highest final money, with the sign changed. -/
  top : Hunted

def Plan.lookAt (p : Plan) (weeks : List Week) (ranges : List Range) (cuts : Nat) (q : Path) :
    PathRange :=
  let sizes := ranges.map fun r => if r.matters p q then r.high - r.low else 0
  { path := q
    room := (askRoom p ranges q).over sizes (some 0) ranges cuts
    rules := (askRules p weeks ranges q).over sizes (some 1) ranges cuts
    low := (askEnd p ranges q).over sizes none ranges cuts
    top := (askTop p ranges q).over sizes none ranges cuts }

/-- Looks at every path that can still be reached. More paths mean fewer cuts for each. -/
def Plan.lookAtAll (p : Plan) (ranges : List Range) (σ : Settled) : List PathRange :=
  let paths := p.tree.openPaths σ
  paths.map (p.lookAt p.weeks ranges (max 12 (4000 / (paths.length + 1))))

inductive RangeAnswer where
  /-- It holds at every rate. -/
  | yes
  /-- It does not hold at these rates. -/
  | no (rates : List Rat)
  /-- Too close to tell. -/
  | unsettled
deriving Repr, DecidableEq

def insideAll : (ranges : List Range) → (rates : List Rat) → Bool
  | [], [] => true
  | r :: ranges, x :: rates => decide (r.low ≤ x ∧ x ≤ r.high) && insideAll ranges rates
  | _, _ => false

/-- Whether the plan really fails at these rates, by the exact checks. -/
def failsAt (p : Plan) (ranges : List Range) (σ : Settled) (least : Cents) (rates : List Rat) :
    Bool :=
  let there := p.at ranges rates
  insideAll ranges rates && there.valid &&
    !(always there σ && rulesAlways there σ && decide (least ≤ worstAlways there σ))

/-- What to say, once every path has been looked at. -/
def rangeAnswer (p : Plan) (ranges : List Range) (σ : Settled) (least : Cents)
    (seen : List PathRange) : RangeAnswer :=
  if seen.all fun x => decide (0 ≤ x.room.bound ∧ 1 ≤ x.rules.bound ∧ least ≤ x.low.bound) then .yes
  else
    let bad := seen.flatMap fun x =>
      (if x.room.best < 0 then [x.room.rates] else []) ++
      (if x.rules.best < 1 then [x.rules.rates] else []) ++
      (if x.low.best < least then [x.low.rates] else [])
    match (bad.take 3).find? (failsAt p ranges σ least) with
    | some rates => .no rates
    | none => .unsettled

/-- **Check 8.** Whether the plan never goes broke, keeps its rules and ends with at least `least`,
at every rate in the ranges and whatever the user chooses at open choices. -/
def checkRange (p : Plan) (ranges : List Range) (σ : Settled) (least : Cents) : RangeAnswer :=
  rangeAnswer p ranges σ least (p.lookAtAll ranges σ)

/-- A quicker way to a yes, for proof files. It cuts each path at most `cuts` times, and stops as soon
as the answer is clear. -/
def sureWithin (p : Plan) (ranges : List Range) (σ : Settled) (least : Cents) (cuts : Nat) : Bool :=
  let weeks := p.weeks
  (p.tree.openPaths σ).all fun q =>
    let sizes := ranges.map fun r => if r.matters p q then r.high - r.low else 0
    let sure (ask : Question) (enough : Int) : Bool :=
      decide (enough ≤ (ask.over sizes (some enough) ranges cuts).bound)
    sure (askRoom p ranges q) 0 && sure (askRules p weeks ranges q) 1 &&
      sure (askEnd p ranges q) least

/-- What every branch is sure to end with, as far as `cuts` cuts can tell. -/
def surelyWithin (p : Plan) (ranges : List Range) (σ : Settled) (cuts : Nat) : Cents :=
  let ends := (p.tree.openPaths σ).map fun q =>
    let sizes := ranges.map fun r => if r.matters p q then r.high - r.low else 0
    ((askEnd p ranges q).over sizes none ranges cuts).bound
  ends.foldl min (ends.headD 0)

/-- The most that every branch is sure to end with. -/
def surely (seen : List PathRange) : Cents :=
  match seen with
  | [] => 0
  | x :: xs => xs.foldl (fun least y => min least y.low.bound) x.low.bound

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Bank.lean -/

section

/-!
# Tax bands and rounding

Earning a cent more never costs more than a cent in tax. That is why money that comes in never does harm.
-/

namespace Rainproof

theorem exactTax_cons (b : Band) (rest : List Band) (x : Nat) : exactTax (b :: rest) x =
    b.share * ((incomeUpTo rest x - b.above : Nat) : Rat) + exactTax rest x := rfl

theorem bandsValid_cons {b : Band} {rest : List Band} (h : bandsValid (b :: rest)) :
    (0 ≤ b.share ∧ b.share ≤ 1) ∧ (∀ c ∈ rest.head?, b.above < c.above) ∧ bandsValid rest := by
  simp only [bandsValid, Bool.and_eq_true, decide_eq_true_eq] at h
  refine ⟨h.1.1, ?_, h.2⟩
  intro c hc
  have := h.1.2
  rw [Option.mem_def.mp hc] at this
  simpa using this

theorem exactTax_low : (l : List Band) → bandsValid l → ∀ b ∈ l.head?, ∀ x ≤ b.above, exactTax l x = 0
  | [], _, _, h, _, _ => by simp at h
  | [b], _, _, h, x, hx => by
    simp at h; subst h
    have : x - b.above = 0 := by omega
    rw [exactTax_cons, show incomeUpTo [] x = x from rfl, this]; simp only [exactTax]; grind
  | b :: c :: rest, g, _, h, x, hx => by
    simp at h; subst h
    obtain ⟨_, lt, g'⟩ := bandsValid_cons g
    have lt := lt c (by simp)
    have ih := exactTax_low (c :: rest) g' c (by simp) x (by omega)
    have : incomeUpTo (c :: rest) x - b.above = 0 := by simp only [incomeUpTo]; omega
    rw [exactTax_cons, ih, this]; grind

theorem exactTax_step : (l : List Band) → bandsValid l → ∀ x : Nat,
    exactTax l x ≤ exactTax l (x + 1) ∧ exactTax l (x + 1) ≤ exactTax l x + 1
  | [], _, x => by simp only [exactTax]; constructor <;> grind
  | [b], g, x => by
    obtain ⟨⟨h0, h1⟩, _, _⟩ := bandsValid_cons g
    rw [exactTax_cons, exactTax_cons, show incomeUpTo [] x = x from rfl,
      show incomeUpTo [] (x + 1) = x + 1 from rfl]
    simp only [exactTax]
    by_cases h : b.above ≤ x
    · have : ((x + 1 - b.above : Nat) : Rat) = ((x - b.above : Nat) : Rat) + 1 := by
        rw [show x + 1 - b.above = (x - b.above) + 1 by omega]; simp
      rw [this]; constructor <;> grind
    · have a : x + 1 - b.above = 0 := by omega
      have b' : x - b.above = 0 := by omega
      rw [a, b']; constructor <;> grind
  | b :: c :: rest, g, x => by
    obtain ⟨⟨h0, h1⟩, lt, g'⟩ := bandsValid_cons g
    have lt := lt c (by simp)
    have ih := exactTax_step (c :: rest) g' x
    by_cases hc : c.above ≤ x
    · have : incomeUpTo (c :: rest) (x + 1) = incomeUpTo (c :: rest) x := by simp [incomeUpTo]; omega
      rw [exactTax_cons b, exactTax_cons b, this]; constructor <;> grind
    · have z1 := exactTax_low (c :: rest) g' c (by simp) x (by omega)
      have z2 := exactTax_low (c :: rest) g' c (by simp) (x + 1) (by omega)
      have t1 : incomeUpTo (c :: rest) x = x := by simp [incomeUpTo]; omega
      have t2 : incomeUpTo (c :: rest) (x + 1) = x + 1 := by simp [incomeUpTo]; omega
      rw [exactTax_cons b, exactTax_cons b, z1, z2, t1, t2]
      by_cases h : b.above ≤ x
      · have : ((x + 1 - b.above : Nat) : Rat) = ((x - b.above : Nat) : Rat) + 1 := by
          rw [show x + 1 - b.above = (x - b.above) + 1 by omega]; simp
        rw [this]; constructor <;> grind
      · have a : x + 1 - b.above = 0 := by omega
        have b' : x - b.above = 0 := by omega
        rw [a, b']; constructor <;> grind

theorem exactTax_nonneg (l : List Band) (h : bandsValid l) : ∀ x, 0 ≤ exactTax l x
  | 0 => by
    cases l with
    | nil => simp only [exactTax]; grind
    | cons b rest => rw [exactTax_low _ h b (by simp) 0 (Nat.zero_le _)]; grind
  | x + 1 => Rat.le_trans (exactTax_nonneg l h x) (exactTax_step l h x).1

theorem tax_cast (l : List Band) (h : bandsValid l) (x : Nat) : ((tax l x : Nat) : Int) = (exactTax l x).ceil := by
  have h0 := exactTax_nonneg l h x
  have h1 : (exactTax l x : Rat) ≤ ((exactTax l x).ceil : Rat) := Rat.le_ceil
  have : (0 : Int) ≤ (exactTax l x).ceil := by exact_mod_cast Rat.le_trans h0 h1
  unfold tax; omega

/-- `tax` is the exact tax, rounded up to a whole number. -/
theorem tax_spec (bands : List Band) (h : bandsValid bands) (income : Nat) :
    exactTax bands income ≤ tax bands income ∧ (tax bands income : Rat) < exactTax bands income + 1 := by
  have c := tax_cast bands h income
  have e : ((tax bands income : Nat) : Rat) = ((exactTax bands income).ceil : Rat) := by rw [← c]; rfl
  rw [e]; exact ⟨Rat.le_ceil, Rat.ceil_lt⟩

/-- **Earning more never leaves the user with less.** -/
theorem tax_keep (bands : List Band) (h : bandsValid bands) (x y : Nat) (le : x ≤ y) :
    (x : Int) - tax bands x ≤ y - tax bands y := by
  induction le with
  | refl => exact Int.le_refl _
  | @step m _ ih =>
    refine Int.le_trans ih ?_
    have s := (exactTax_step bands h m).2
    have : (exactTax bands (m + 1)).ceil ≤ (exactTax bands m).ceil + 1 := by
      apply Rat.ceil_le_iff.mpr
      have := Rat.le_ceil (x := exactTax bands m)
      have e : (((exactTax bands m).ceil + 1 : Int) : Rat) = ((exactTax bands m).ceil : Rat) + 1 := by simp
      rw [e]; grind
    rw [tax_cast bands h, tax_cast bands h]
    simp only [Nat.succ_eq_add_one]; omega
/-- More income never means less tax. -/
theorem tax_mono (bands : List Band) (h : bandsValid bands) {x y : Nat} (le : x ≤ y) :
    tax bands x ≤ tax bands y := by
  induction le with
  | refl => exact Nat.le_refl _
  | @step m _ ih =>
    refine Nat.le_trans ih ?_
    have : (exactTax bands m).ceil ≤ (exactTax bands (m + 1)).ceil :=
      Rat.ceil_le_iff.mpr (Rat.le_trans (exactTax_step bands h m).1 Rat.le_ceil)
    simp only [tax, Nat.succ_eq_add_one]; omega

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Ranges.lean -/

section

/-!
# A bound for a box holds at every rate in it

First that rounding, loans and flows never do better than their bounds. Then that the search keeps
its bound, and that every path of the plan is looked at.
-/

namespace Rainproof

/-! ## Rounding goes the same way as the rate -/

theorem num_neg {s : Rat} (h : s < 0) : s.num.toNat = 0 := by
  have : ¬ 0 ≤ s.num := fun yes => absurd (Rat.num_nonneg.mp yes) (Rat.not_le.mpr h)
  omega

theorem timesUp_neg (a : Nat) {s : Rat} (h : s < 0) : timesUp a s = 0 := by
  have := s.den_pos
  simp only [timesUp, num_neg h, Nat.mul_zero, Nat.zero_add]
  exact Nat.div_eq_of_lt (by omega)

theorem timesDown_neg (a : Nat) {s : Rat} (h : s < 0) : timesDown a s = 0 := by
  simp [timesDown, num_neg h]

theorem timesUp_le {a b : Nat} {s t : Rat} (h : a ≤ b) (hs : s ≤ t) : timesUp a s ≤ timesUp b t := by
  by_cases neg : s < 0
  · rw [timesUp_neg a neg]; exact Nat.zero_le _
  · have pos : 0 ≤ s := Rat.not_lt.mp neg
    have ⟨_, above⟩ := timesUp_spec a s pos
    have ⟨below, _⟩ := timesUp_spec b t (Rat.le_trans pos hs)
    have one : (a : Rat) * s ≤ b * s :=
      Rat.mul_le_mul_of_nonneg_right (by exact_mod_cast h) pos
    have two : (b : Rat) * s ≤ b * t := Rat.mul_le_mul_of_nonneg_left hs (by exact_mod_cast Nat.zero_le b)
    have : (timesUp a s : Rat) < timesUp b t + 1 := by grind
    have : timesUp a s < timesUp b t + 1 := by exact_mod_cast this
    omega

theorem timesDown_le {a b : Nat} {s t : Rat} (h : a ≤ b) (hs : s ≤ t) :
    timesDown a s ≤ timesDown b t := by
  by_cases neg : s < 0
  · rw [timesDown_neg a neg]; exact Nat.zero_le _
  · have pos : 0 ≤ s := Rat.not_lt.mp neg
    have ⟨below, _⟩ := timesDown_spec a s pos
    have ⟨_, above⟩ := timesDown_spec b t (Rat.le_trans pos hs)
    have one : (a : Rat) * s ≤ b * s :=
      Rat.mul_le_mul_of_nonneg_right (by exact_mod_cast h) pos
    have two : (b : Rat) * s ≤ b * t := Rat.mul_le_mul_of_nonneg_left hs (by exact_mod_cast Nat.zero_le b)
    have : (timesDown a s : Rat) < timesDown b t + 1 := by grind
    have : timesDown a s < timesDown b t + 1 := by exact_mod_cast this
    omega

/-- More money in leaves more after tax. -/
theorem net_le {a b : Nat} (tax : Rat) (h : a ≤ b) : a - timesUp a tax ≤ b - timesUp b tax := by
  by_cases neg : tax < 0
  · simp only [timesUp_neg _ neg]; omega
  · have pos : 0 ≤ tax := Rat.not_lt.mp neg
    have ⟨a₁, _⟩ := timesUp_spec a tax pos
    have ⟨_, b₂⟩ := timesUp_spec b tax pos
    by_cases whole : 1 ≤ tax
    · have : (a : Rat) ≤ timesUp a tax := by
        have := Rat.mul_le_mul_of_nonneg_left whole (show (0 : Rat) ≤ a by exact_mod_cast Nat.zero_le a)
        grind
      have : a ≤ timesUp a tax := by exact_mod_cast this
      omega
    · obtain ⟨c, rfl⟩ : ∃ c, b = a + c := ⟨b - a, by omega⟩
      have small : (c : Rat) * tax ≤ c := by
        have := Rat.mul_le_mul_of_nonneg_left (Rat.le_of_lt (Rat.not_le.mp whole))
          (show (0 : Rat) ≤ c by exact_mod_cast Nat.zero_le c)
        grind
      have : (timesUp (a + c) tax : Rat) < timesUp a tax + c + 1 := by
        have cast : ((a + c : Nat) : Rat) = a + c := by exact_mod_cast rfl
        rw [cast] at b₂
        grind
      have : timesUp (a + c) tax < timesUp a tax + c + 1 := by exact_mod_cast this
      omega

/-! ## A worse run ends with less -/

/-- On every day, `worse` pays at least as much out and gets at most as much in. -/
structure FlowsLe (worse better : List Flow) : Prop where
  out : ∀ d, sumOn (·.out) better d ≤ sumOn (·.out) worse d
  late : ∀ d, sumOn (·.late) better d ≤ sumOn (·.late) worse d
  in_ : ∀ d, sumOn (·.in_) worse d ≤ sumOn (·.in_) better d
  taxed : ∀ d, sumOn (·.taxed) worse d ≤ sumOn (·.taxed) better d

theorem FlowsLe.nil : FlowsLe [] [] := ⟨by simp, by simp, by simp, by simp⟩

theorem FlowsLe.append {xs ys xs' ys' : List Flow} (h : FlowsLe xs ys) (h' : FlowsLe xs' ys') :
    FlowsLe (xs ++ xs') (ys ++ ys') := by
  constructor <;> intro d <;> simp only [sumOn_append]
  · have := h.out d; have := h'.out d; omega
  · have := h.late d; have := h'.late d; omega
  · have := h.in_ d; have := h'.in_ d; omega
  · have := h.taxed d; have := h'.taxed d; omega

/-- On one day, `x` pays at least as much out as `y` and gets at most as much in. -/
structure FlowLe (x y : Flow) : Prop where
  day : x.day = y.day
  out : y.out ≤ x.out
  late : y.late ≤ x.late
  in_ : x.in_ ≤ y.in_
  taxed : x.taxed ≤ y.taxed

theorem FlowsLe.cons {x y : Flow} {xs ys : List Flow} (one : FlowLe x y) (h : FlowsLe xs ys) :
    FlowsLe (x :: xs) (y :: ys) := by
  have ⟨day, out, late, in_, taxed⟩ := one
  constructor <;> intro d <;> simp only [sumOn_cons, day]
  · have := h.out d; split <;> omega
  · have := h.late d; split <;> omega
  · have := h.in_ d; split <;> omega
  · have := h.taxed d; split <;> omega

/-- A payment that is only made in the worse case. -/
theorem FlowsLe.extra {x : Flow} {xs ys : List Flow} (in_ : x.in_ = 0) (taxed : x.taxed = 0)
    (h : FlowsLe xs ys) : FlowsLe (x :: xs) ys := by
  constructor <;> intro d <;> simp only [sumOn_cons, in_, taxed]
  · have := h.out d; omega
  · have := h.late d; omega
  · have := h.in_ d; split <;> omega
  · have := h.taxed d; split <;> omega

theorem FlowsLe.map {α : Type} (f g : α → Flow) (h : ∀ a, FlowLe (f a) (g a)) :
    (l : List α) → FlowsLe (l.map f) (l.map g)
  | [] => .nil
  | a :: l => .cons (h a) (FlowsLe.map f g h l)

/-- `worse` starts with less and loses more on every day. The bank and the tax bands are the same. -/
structure RunLe (worse better : Run) : Prop where
  start : worse.start = better.start
  stop : worse.stop = better.stop
  bank : worse.bank = better.bank
  changes : worse.changes = better.changes
  cost : worse.cost = better.cost
  earned : worse.earned = better.earned
  taxYear : worse.taxYear = better.taxYear
  money : worse.money ≤ better.money
  flows : FlowsLe worse.flows better.flows
  incomes : FlowsLe worse.incomes better.incomes

/-- What every run of a valid plan has: a valid bank and tax year, and no taxed income before it starts. -/
structure Run.Fair (r : Run) : Prop where
  tax : r.taxYear.valid
  banks : ∀ d, (r.bankOn d).valid
  early : ∀ f ∈ r.incomes, r.start ≤ f.day

theorem Run.Fair.bands {r : Run} (h : r.Fair) : bandsValid r.taxYear.bands := by
  have := h.tax
  simp only [TaxYear.valid, Bool.and_eq_true] at this
  exact this.2

/-! ### The income of the year -/

/-- The income from one day to another. -/
def between (incomes : List Flow) (first last : Day) : Nat :=
  (incomes.map fun f => if first ≤ f.day ∧ f.day ≤ last then f.taxed else 0).sum

theorem between_day (incomes : List Flow) {first last : Day} (h : first ≤ last) :
    between incomes first last = between incomes first (last - 1) + sumOn (·.taxed) incomes last := by
  induction incomes with
  | nil => rfl
  | cons f fs ih =>
    simp only [between, sumOn, List.map_cons, List.sum_cons] at ih ⊢
    rw [ih]
    have : (if first ≤ f.day ∧ f.day ≤ last then f.taxed else 0) =
        (if first ≤ f.day ∧ f.day ≤ last - 1 then f.taxed else 0) +
          if f.day = last then f.taxed else 0 := by
      by_cases a : f.day = last
      · rw [ite_eq_left (by arith), ite_eq_right (by arith), ite_eq_left a]; omega
      · rw [ite_eq_right a]
        by_cases b : first ≤ f.day ∧ f.day ≤ last
        · rw [ite_eq_left b, ite_eq_left (by arith), Nat.add_zero]
        · rw [ite_eq_right b, ite_eq_right (by arith)]
    omega

theorem between_none (incomes : List Flow) {first last : Day}
    (h : ∀ f ∈ incomes, ¬ (first ≤ f.day ∧ f.day ≤ last)) : between incomes first last = 0 := by
  induction incomes with
  | nil => rfl
  | cons f fs ih =>
    have := ih fun g hg => h g (by simp [hg])
    simp only [between, List.map_cons, List.sum_cons] at this ⊢
    rw [this, ite_eq_right (h f (by simp))]

/-- The income of the tax year before the day that comes after `n` days. -/
def Run.sofar (r : Run) (n : Nat) : Nat :=
  let d := r.start + n
  let first := r.taxYear.firstDay d
  (if first ≤ r.start then r.taxYear.before else 0) + between r.incomes first (d - 1)

theorem Run.sofar_today {r : Run} (h : r.Fair) (n : Nat) :
    r.taxYear.earned r.start r.incomes (r.start + n) =
      r.sofar n + sumOn (·.taxed) r.incomes (r.start + n) := by
  have := between_day r.incomes (r.taxYear.firstDay_le h.tax (r.start + n))
  simp only [TaxYear.earned, Run.sofar]
  show _ + between r.incomes _ _ = _
  omega

theorem Run.sofar_first {r : Run} (h : r.Fair) : r.sofar 0 = r.taxYear.before := by
  have le := r.taxYear.firstDay_le h.tax r.start
  simp only [Run.sofar, Int.natCast_zero, Int.add_zero]
  rw [ite_eq_left le, between_none _ fun f hf in_ => ?_, Nat.add_zero]
  have := h.early f hf
  arith

/-- A new tax year starts with nothing. Otherwise the day's income is added. -/
theorem Run.sofar_next {r : Run} (h : r.Fair) (n : Nat) : r.sofar (n + 1) =
    if r.taxYear.firstDay (r.start + ((n + 1 : Nat) : Int)) = r.start + ((n + 1 : Nat) : Int) then 0
    else r.sofar n + sumOn (·.taxed) r.incomes (r.start + n) := by
  have before := show r.start + ((n + 1 : Nat) : Int) - 1 = r.start + n by arith
  split
  · rename_i new
    simp only [Run.sofar, new, before]
    rw [ite_eq_right (by arith), between_none _ fun f _ in_ => ?_]
    arith
  · rename_i same
    have le := r.taxYear.firstDay_le h.tax (r.start + ((n + 1 : Nat) : Int))
    have year := r.taxYear.firstDay_same h.tax
      (d := r.start + ((n + 1 : Nat) : Int)) (e := r.start + n) (by arith) (by arith)
    rw [← Run.sofar_today h]
    simp only [Run.sofar, before, ← year]
    rfl

/-- What is left of a year's income after tax. -/
def keep (t : TaxYear) (income : Nat) : Int := income - tax t.bands income

theorem keep_mono {t : TaxYear} (h : bandsValid t.bands) {x y : Nat} (le : x ≤ y) :
    keep t x ≤ keep t y := tax_keep t.bands h x y le

/-- What is left of a day's income is what it adds to what is left of the year's. -/
theorem Run.keptOn_eq {r : Run} (h : r.Fair) (n : Nat) : (r.keptOn (r.start + n) : Int) =
    keep r.taxYear (r.sofar n + sumOn (·.taxed) r.incomes (r.start + n)) - keep r.taxYear (r.sofar n) := by
  simp only [Run.keptOn, TaxYear.kept, Run.sofar_today h, keep]
  rw [Nat.add_sub_cancel]
  have a := tax_mono r.taxYear.bands h.bands (Nat.le_add_right (r.sofar n) (sumOn (·.taxed) r.incomes (r.start + n)))
  have b := tax_keep r.taxYear.bands h.bands _ _ (Nat.le_add_right (r.sofar n) (sumOn (·.taxed) r.incomes (r.start + n)))
  omega

/-! ### Day by day -/

/-- After `n` days, `s` has more than `r`, even if all the income that it has had above `r`'s were taken
away with its tax. A higher income means more tax on what comes later, and this makes up for that. -/
structure Behind (r s : Run) (n : Nat) : Prop where
  sofar : r.sofar n ≤ s.sofar n
  balance : (r.after n).balance + (keep s.taxYear (s.sofar n) - keep s.taxYear (r.sofar n)) ≤
    (s.after n).balance
  cost : (s.after n).cost ≤ (r.after n).cost
  earned : (r.after n).earned ≤ (s.after n).earned

theorem RunLe.bankOn {r s : Run} (h : RunLe r s) (d : Day) : r.bankOn d = s.bankOn d := by
  simp only [Run.bankOn, h.bank, h.changes]

theorem RunLe.posts {r s : Run} (h : RunLe r s) (d : Day) : r.posts d = s.posts d := by
  simp only [Run.posts, Run.hasInterest, h.bank, h.changes, h.cost, h.earned]

theorem RunLe.behind {r s : Run} (h : RunLe r s) (hr : r.Fair) (hs : s.Fair) (n : Nat) :
    Behind r s n := by
  induction n with
  | zero =>
    have same : r.sofar 0 = s.sofar 0 := by rw [Run.sofar_first hr, Run.sofar_first hs, h.taxYear]
    refine ⟨Nat.le_of_eq same, ?_, ?_, ?_⟩
    · have := h.money
      show r.money + _ ≤ s.money
      rw [same]; arith
    · show s.cost ≤ r.cost
      rw [h.cost]; exact Rat.le_refl
    · show r.earned ≤ s.earned
      rw [h.earned]; exact Rat.le_refl
  | succ n ih =>
    have taxed := h.incomes.taxed (s.start + n)
    have more : r.sofar n + sumOn (·.taxed) r.incomes (s.start + n) ≤
        s.sofar n + sumOn (·.taxed) s.incomes (s.start + n) := Nat.add_le_add ih.sofar taxed
    have kept := keep_mono hs.bands more
    have before := keep_mono hs.bands ih.sofar
    have keptR := Run.keptOn_eq hr n
    have keptS := Run.keptOn_eq hs n
    rw [h.start, h.taxYear] at keptR
    have bank := h.bankOn (s.start + n)
    have low : r.balanceLow (r.after n) (s.start + n) +
        (keep s.taxYear (s.sofar n) - keep s.taxYear (r.sofar n)) ≤
          s.balanceLow (s.after n) (s.start + n) := by
      simp only [Run.balanceLow, bank, h.posts]
      exact afterOut_ahead (by omega) ih.balance
        (Nat.add_le_add (h.flows.out _) (charge_mono ih.cost)) (h.flows.late _)
    have in_ := h.flows.in_ (s.start + n)
    have int := interest_mono (post := s.posts (s.start + n)) ih.earned
    have rates := (s.bankOn (s.start + n)).valid_rates (hs.banks _)
    have bal : (r.after (n + 1)).balance +
        (keep s.taxYear (s.sofar n + sumOn (·.taxed) s.incomes (s.start + n)) -
          keep s.taxYear (r.sofar n + sumOn (·.taxed) r.incomes (s.start + n))) ≤
        (s.after (n + 1)).balance := by
      simp only [Run.after, h.start, h.posts]
      arith
    have plain : (r.after (n + 1)).balance ≤ (s.after (n + 1)).balance := by arith
    have cost : ∀ r : Run, (r.after (n + 1)).cost = (if r.posts (r.start + n) then 0 else (r.after n).cost) +
      ((-(r.after (n + 1)).balance).toNat : Rat) * ((r.bankOn (r.start + n)).overdraftYearly / 365) :=
      fun _ => rfl
    have earned : ∀ r : Run, (r.after (n + 1)).earned =
      (if r.posts (r.start + n) then 0 else (r.after n).earned) +
        (((r.after (n + 1)).balance - (r.bankOn (r.start + n)).savingsAbove).toNat : Rat) *
          ((r.bankOn (r.start + n)).savingsYearly / 365) := fun _ => rfl
    have next₁ := Run.sofar_next hr n
    have next₂ := Run.sofar_next hs n
    rw [h.start, h.taxYear] at next₁
    refine ⟨?_, ?_, ?_, ?_⟩
    · rw [next₁, next₂]; split
      · exact Nat.le_refl _
      · exact more
    · rw [next₁, next₂]; split
      · arith
      · exact bal
    · rw [cost, cost, h.start, h.posts, bank]
      exact add_interest_mono (carried_mono ih.cost) (by arith) rates.1
    · rw [earned, earned, h.start, h.posts, bank]
      exact add_interest_mono (carried_mono ih.earned) (by arith) rates.2

theorem Behind.less {r s : Run} {n : Nat} (hs : s.Fair) (h : Behind r s n) :
    (r.after n).balance ≤ (s.after n).balance := by
  have := h.balance
  have := keep_mono hs.bands h.sofar
  arith

theorem RunLe.low {r s : Run} (h : RunLe r s) (hr : r.Fair) (hs : s.Fair) (own : Bool) (d : Day) :
    r.low own d ≤ s.low own d := by
  have ih := h.behind hr hs (d - s.start).toNat
  have := ih.less hs
  have low : r.balanceLow (r.after (d - s.start).toNat) d ≤ s.balanceLow (s.after (d - s.start).toNat) d := by
    simp only [Run.balanceLow, h.bankOn, h.posts]
    have := afterOut_ahead (overdraft := (s.bankOn d).overdraft) (k := 0) (Int.le_refl 0)
      (m := (r.after (d - s.start).toNat).balance) (n := (s.after (d - s.start).toNat).balance) (by arith)
      (Nat.add_le_add (h.flows.out d) (charge_mono (post := s.posts d) ih.cost)) (h.flows.late d)
    arith
  simp only [Run.low, Run.lowBalance, h.start, h.bankOn]
  arith

theorem RunLe.above {r s : Run} (h : RunLe r s) (hr : r.Fair) (hs : s.Fair) (days : s.start ≤ s.stop)
    (floor : Cents) : r.above floor ≤ s.above floor := by
  obtain ⟨d, h₁, h₂, eq⟩ := (s.lowest_spec false s.bank.overdraft).2 days
  have := (r.lowest_spec false r.bank.overdraft).1 d (h.start ▸ h₁) (h.stop ▸ h₂)
  have := h.low hr hs false d
  simp only [Run.above]
  arith

theorem RunLe.final {r s : Run} (h : RunLe r s) (hr : r.Fair) (hs : s.Fair) (days : s.start ≤ s.stop)
    {debts debts' : Nat} (owed : debts' ≤ debts) : r.final debts ≤ s.final debts' := by
  have ih := h.behind hr hs (s.stop - s.start + 1).toNat
  have := ih.less hs
  have := ceil_mono ih.cost
  simp only [Run.final]
  rw [r.standingAfter_eq (by rw [h.start, h.stop]; arith), s.standingAfter_eq (by arith), h.start, h.stop]
  arith

/-! ## The rates in a box -/

def Span.Has [LE α] (s : Span α) (x : α) : Prop := s.low ≤ x ∧ x ≤ s.high

theorem Span.has_one (x : Rat) : (⟨x, x⟩ : Span Rat).Has x := ⟨Rat.le_refl, Rat.le_refl⟩

theorem units_in : (box : List Range) → (rates : List Rat) → Inside box rates → (c : String) →
    (usual : Span Rat) → (x : Rat) → usual.Has x →
    (unitsIn box c usual).Has (unitsAt box rates c x)
  | [], [], _, _, _, _, h => h
  | r :: box, y :: rates, inside, c, usual, x, h => by
    simp only [unitsIn, unitsAt]
    refine units_in box rates inside.2 c _ _ ?_
    split
    · exact inside.1
    · exact h
  | [], _ :: _, inside, _, _, _, _ => inside.elim
  | _ :: _, [], inside, _, _, _, _ => inside.elim

theorem yearly_in : (box : List Range) → (rates : List Rat) → Inside box rates → (id : Nat) →
    (usual : Span Rat) → (x : Rat) → usual.Has x →
    (yearlyIn box id usual).Has (yearlyAt box rates id x)
  | [], [], _, _, _, _, h => h
  | r :: box, y :: rates, inside, id, usual, x, h => by
    simp only [yearlyIn, yearlyAt]
    refine yearly_in box rates inside.2 id _ _ ?_
    split
    · exact inside.1
    · exact h
  | [], _ :: _, inside, _, _, _, _ => inside.elim
  | _ :: _, [], inside, _, _, _, _ => inside.elim

/-- Exchange rates of zero would make no sense, and they would break the order. -/
def Positive (box : List Range) : Prop := ∀ r ∈ box, ∀ c, r.rate = .exchange c → 0 < r.low

/-- Units that did not change, or that are positive. -/
theorem units_positive : (box : List Range) → Positive box → (c : String) → (usual : Span Rat) →
    (usual.low = usual.high ∨ 0 < usual.low) →
    ((unitsIn box c usual).low = (unitsIn box c usual).high ∨ 0 < (unitsIn box c usual).low)
  | [], _, _, _, h => h
  | r :: box, pos, c, usual, h => by
    simp only [unitsIn]
    refine units_positive box (fun r hr => pos r (by simp [hr])) c _ ?_
    split
    · rename_i e; exact .inr (pos r (by simp) c e)
    · exact h

/-! ## What foreign money is worth -/

/-- The same fee, and at least as many units for one unit of home money. -/
structure QuoteLe (q r : Quote) : Prop where
  fee : q.fee = r.fee
  units : q.units = r.units ∨ (0 < q.units ∧ q.units ≤ r.units)

theorem QuoteLe.refl (q : Quote) : QuoteLe q q := ⟨rfl, .inl rfl⟩

theorem lt_le {a b c : Rat} (h : a < b) (h' : b ≤ c) : a < c := by grind

theorem inv_le {u v : Rat} (pos : 0 < u) (le : u ≤ v) : v⁻¹ ≤ u⁻¹ := by
  have pos' := lt_le pos le
  have one : u * u⁻¹ = 1 := Rat.mul_inv_cancel u (by grind)
  have two : v * v⁻¹ = 1 := Rat.mul_inv_cancel v (by grind)
  have := Rat.mul_le_mul_of_nonneg_right le
    (Rat.mul_nonneg (Rat.le_of_lt (Rat.inv_pos.mpr pos)) (Rat.le_of_lt (Rat.inv_pos.mpr pos')))
  grind

theorem share_le (a : Rat) {u v : Rat} (h : u = v ∨ (0 < u ∧ u ≤ v)) : a / v ≤ a / u ∨ a / v < 0 := by
  rcases h with rfl | ⟨pos, le⟩
  · exact .inl Rat.le_refl
  · rw [Rat.div_def, Rat.div_def]
    by_cases neg : a < 0
    · right
      have := Rat.mul_lt_mul_of_pos_right neg (Rat.inv_pos.mpr (lt_le pos le))
      grind
    · left
      exact Rat.mul_le_mul_of_nonneg_left (inv_le pos le) (Rat.not_lt.mp neg)

theorem QuoteLe.valueIn {q r : Quote} (h : QuoteLe q r) {a b : Nat} (le : a ≤ b) :
    r.valueIn a ≤ q.valueIn b := by
  simp only [Quote.valueIn, h.fee]
  rcases share_le (1 - r.fee) h.units with h | h
  · exact timesDown_le le h
  · rw [timesDown_neg _ h]; exact Nat.zero_le _

theorem QuoteLe.valueOut {q r : Quote} (h : QuoteLe q r) {a b : Nat} (le : a ≤ b) :
    r.valueOut a ≤ q.valueOut b := by
  simp only [Quote.valueOut, h.fee]
  rcases share_le (1 + r.fee) h.units with h | h
  · exact timesUp_le le h
  · rw [timesUp_neg _ h]; exact Nat.zero_le _

/-- The later of two changes. -/
def newer (best : Option (Day × α)) (c : Day × α) : Option (Day × α) :=
  match best with
  | some b => if b.1 ≤ c.1 then some c else some b
  | none => some c

theorem inForce_eq (changes : List (Day × α)) (usual : α) (d : Day) :
    inForce changes usual d =
      ((changes.filter (·.1 ≤ d)).foldl newer none).elim usual (·.2) := rfl

theorem newer_map {β : Type} (g : α → β) (l : List (Day × α)) (best : Option (Day × α)) :
    (l.map fun c => (c.1, g c.2)).foldl newer (best.map fun c => (c.1, g c.2)) =
      (l.foldl newer best).map fun c => (c.1, g c.2) := by
  induction l generalizing best with
  | nil => rfl
  | cons c l ih =>
    simp only [List.map_cons, List.foldl_cons, ← ih]
    congr 1
    cases best with
    | none => rfl
    | some b => simp only [Option.map_some, newer]; split <;> rfl

/-- `inForce` picks one of the changes, or the usual value. -/
theorem inForce_picks (changes : List (Day × α)) (d : Day) :
    ∃ o : Option α, (∀ usual, inForce changes usual d = o.getD usual) ∧
      ∀ {β : Type} (g : α → β) (usual : β),
        inForce (changes.map fun c => (c.1, g c.2)) usual d = (o.map g).getD usual := by
  refine ⟨((changes.filter (·.1 ≤ d)).foldl newer none).map (·.2), ?_, ?_⟩
  · intro usual
    rw [inForce_eq]
    cases (changes.filter (·.1 ≤ d)).foldl newer none <;> rfl
  · intro β g usual
    have := newer_map g (changes.filter (·.1 ≤ d)) none
    simp only [Option.map_none] at this
    rw [inForce_eq, List.filter_map]
    have same : ((fun c : Day × β => decide (c.1 ≤ d)) ∘ fun c : Day × α => (c.1, g c.2)) =
        fun c => decide (c.1 ≤ d) := rfl
    rw [same, this]
    cases (changes.filter (·.1 ≤ d)).foldl newer none <;> rfl

/-- The change that an item makes to how a currency is converted. -/
def quoteChange (currency : String) (f : Fact) : Option (Day × Quote) :=
  match f with
  | .exchange day q => if q.currency = currency then some (day, q) else none
  | _ => none

def usualQuote (quotes : List Quote) (currency : String) : Quote :=
  (quotes.find? (·.currency = currency)).getD { currency, units := 1, fee := 0 }

theorem quoteOn_eq (b : Branch) (currency : String) (d : Day) :
    b.quoteOn currency d =
      inForce (b.items.filterMap fun i => quoteChange currency i.fact) (usualQuote b.quotes currency) d :=
  rfl

theorem quoteOn_le {b c : Branch} (currency : String) (d : Day)
    (changes : (b.items.filterMap fun i => quoteChange currency i.fact) =
      c.items.filterMap fun i => quoteChange currency i.fact)
    (usual : QuoteLe (usualQuote b.quotes currency) (usualQuote c.quotes currency)) :
    QuoteLe (b.quoteOn currency d) (c.quoteOn currency d) := by
  rw [quoteOn_eq, quoteOn_eq, changes]
  obtain ⟨o, eq, _⟩ := inForce_picks (c.items.filterMap fun i => quoteChange currency i.fact) d
  rw [eq, eq]
  cases o with
  | none => exact usual
  | some q => exact .refl q

/-- Changing only the units keeps where a currency is found. -/
theorem usualQuote_units (quotes : List Quote) (units : Quote → Rat) (currency : String) :
    usualQuote (quotes.map fun q => { q with units := units q }) currency =
      ((quotes.find? (·.currency = currency)).map fun q => { q with units := units q }).getD
        { currency, units := 1, fee := 0 } := by
  rw [usualQuote, List.find?_map]
  rfl

/-- Foreign money is worth at most as much in `dear` as in `cheap`. -/
structure WorthLe (dear cheap : Branch) : Prop where
  home : dear.home = cheap.home
  quote : ∀ c d, QuoteLe (cheap.quoteOn c d) (dear.quoteOn c d)

theorem WorthLe.valueIn {b c : Branch} (h : WorthLe b c) {m n : Money} (cur : m.currency = n.currency)
    (le : m.amount ≤ n.amount) (d : Day) : b.valueIn m d ≤ c.valueIn n d := by
  simp only [Branch.valueIn, h.home, cur]
  split
  · exact le
  · exact (h.quote _ d).valueIn le

theorem WorthLe.valueOut {b c : Branch} (h : WorthLe b c) {m n : Money} (cur : m.currency = n.currency)
    (le : m.amount ≤ n.amount) (d : Day) : b.valueOut m d ≤ c.valueOut n d := by
  simp only [Branch.valueOut, h.home, cur]
  split
  · exact le
  · exact (h.quote _ d).valueOut le

/-- Rates only change loans, so anything else about the items stays. -/
theorem changes_at {β : Type} (get : Fact → Option β) (h : ∀ box rates f, get (f.at box rates) = get f)
    (items : List Item) (box : List Range) (rates : List Rat) :
    ((items.map fun i => { i with fact := i.fact.at box rates }).filterMap fun i => get i.fact) =
      items.filterMap fun i => get i.fact := by
  rw [List.filterMap_map]
  congr 1
  funext i
  exact h box rates i.fact

theorem quoteChange_at (currency : String) (box : List Range) (rates : List Rat) (f : Fact) :
    quoteChange currency (f.at box rates) = quoteChange currency f := by
  cases f <;> rfl

/-- At any rate in the box, foreign money is worth something between the two ends. -/
theorem worth_between (p : Plan) {box : List Range} (pos : Positive box) {rates : List Rat}
    (inside : Inside box rates) (q : Path) :
    WorthLe ((p.branch q).quotedAt box (·.high)) (p.branchAt box rates q) ∧
      WorthLe (p.branchAt box rates q) ((p.branch q).quotedAt box (·.low)) := by
  have between : ∀ x : Quote,
      QuoteLe { x with units := (unitsIn box x.currency ⟨x.units, x.units⟩).low }
        { x with units := unitsAt box rates x.currency x.units } ∧
      QuoteLe { x with units := unitsAt box rates x.currency x.units }
        { x with units := (unitsIn box x.currency ⟨x.units, x.units⟩).high } := by
    intro x
    have ⟨h₁, h₂⟩ := units_in box rates inside x.currency _ _ (Span.has_one x.units)
    have same := units_positive box pos x.currency ⟨x.units, x.units⟩ (.inl rfl)
    refine ⟨⟨rfl, ?_⟩, ⟨rfl, ?_⟩⟩
    · rcases same with same | pos
      · left; exact Rat.le_antisymm h₁ (same ▸ h₂)
      · exact .inr ⟨pos, h₁⟩
    · rcases same with same | pos
      · left; exact Rat.le_antisymm h₂ (same ▸ h₁)
      · exact .inr ⟨lt_le pos h₁, h₂⟩
  have usual : ∀ (units units' : Quote → Rat) (c : String),
      (∀ x : Quote, QuoteLe { x with units := units x } { x with units := units' x }) →
      QuoteLe (usualQuote (p.quotes.map fun q => { q with units := units q }) c)
        (usualQuote (p.quotes.map fun q => { q with units := units' q }) c) := by
    intro units units' c h
    rw [usualQuote_units, usualQuote_units]
    cases p.quotes.find? (·.currency = c) with
    | none => exact .refl _
    | some x => exact h x
  have same := fun c => changes_at (quoteChange c) (quoteChange_at c) q.items box rates
  constructor
  · exact ⟨rfl, fun c d => quoteOn_le c d (same c) (usual _ _ c fun x => (between x).2)⟩
  · exact ⟨rfl, fun c d => quoteOn_le c d (same c).symm (usual _ _ c fun x => (between x).1)⟩

/-! ## Loans -/

theorem withInterest_le {x y : Nat} {m n : Rat} (h : x ≤ y) (hm : m ≤ n) :
    withInterest x m ≤ withInterest y n := Nat.add_le_add h (timesUp_le h hm)

/-- A higher rate, or more owed, leaves more. -/
theorem leftAfter_le {m n : Rat} (hm : m ≤ n) (i : Nat) (months : Nat) {x y : Nat} (h : x ≤ y) :
    leftAfter m i months x ≤ leftAfter n i months y := by
  induction months generalizing x y with
  | zero => exact h
  | succ k ih =>
    simp only [leftAfter]
    have := withInterest_le h hm
    exact ih (by omega)

/-- A higher rate, or more owed, needs a higher instalment. -/
theorem smallestInstalment_le {m n : Rat} (hm : m ≤ n) (wait payments : Nat) (some_ : 0 < payments)
    {x y : Nat} (h : x ≤ y) :
    smallestInstalment m wait payments x ≤ smallestInstalment n wait payments y := by
  apply Nat.le_of_not_lt
  intro less
  apply (smallestInstalment_spec m wait payments x some_).2 _ less
  have clear := (smallestInstalment_spec n wait payments y some_).1
  have := leftAfter_le hm (smallestInstalment n wait payments y) payments (leftAfter_le hm 0 wait h)
  omega

theorem twelfth_le {x y : Rat} (h : x ≤ y) : x / 12 ≤ y / 12 := by
  rw [Rat.div_def, Rat.div_def]
  exact Rat.mul_le_mul_of_nonneg_right h (Rat.le_of_lt (Rat.inv_pos.mpr (by decide)))

/-- What the rows may be holds what they are. -/
inductive RowsWithin : List RowSpan → List Row → Prop where
  | nil : RowsWithin [] []
  | cons {s : RowSpan} {r : Row} {spans : List RowSpan} {rows : List Row} (day : s.day = r.day)
      (pay : s.pay.Has (r.paid + r.fee)) (left : s.left.Has r.left) (rest : RowsWithin spans rows) :
      RowsWithin (s :: spans) (r :: rows)

/-- A rate that lies in a span. If the span is more than one number, the rate is the loan's own. -/
def RateIn (own : Rat) (s : Span Rat) (x : Rat) : Prop := s.Has x ∧ (s.low = s.high ∨ x = own)

theorem RateIn.same {own : Rat} {s : Span Rat} {x y : Rat} (hx : RateIn own s x) (hy : RateIn own s y) :
    x = y := by
  rcases hx.2 with e | e
  · have a := Rat.le_antisymm hx.1.2 (e ▸ hx.1.1)
    have b := Rat.le_antisymm hy.1.2 (e ▸ hy.1.1)
    rw [a, b]
  · rcases hy.2 with e' | e'
    · have a := Rat.le_antisymm hx.1.2 (e' ▸ hx.1.1)
      have b := Rat.le_antisymm hy.1.2 (e' ▸ hy.1.1)
      rw [a, b]
    · rw [e, e']

theorem payOn_eq (early : Bool) (wait instalment due : Nat) (fee : Rat) :
    payOn early (decide (0 < wait)) fee instalment due =
      (if early then due else if 0 < wait then 0 else min instalment due) +
        timesUp ((if early then due else if 0 < wait then 0 else min instalment due) -
          if 0 < wait then 0 else min instalment due) fee := by
  cases early <;> simp [payOn, timesUp_zero]

theorem leftOn_eq (early : Bool) (wait instalment due : Nat) :
    leftOn early (decide (0 < wait)) instalment due =
      due - if early then due else if 0 < wait then 0 else min instalment due := by
  cases early <;> by_cases h : 0 < wait <;> simp [leftOn, h] <;> omega

theorem leftOn_le (early waiting : Bool) {i j x y : Nat} (hi : j ≤ i) (h : x ≤ y) :
    leftOn early waiting i x ≤ leftOn early waiting j y := by
  cases early <;> cases waiting <;> simp [leftOn] <;> omega

theorem payOn_early (waiting : Bool) (fee : Rat) {i j x y : Nat} (hi : j ≤ i) (h : x ≤ y) :
    payOn true waiting fee i x ≤ payOn true waiting fee j y := by
  simp only [payOn, ite_true]
  refine Nat.add_le_add h (timesUp_le ?_ Rat.le_refl)
  cases waiting <;> simp <;> omega

theorem payOn_usual (waiting : Bool) (fee : Rat) {i j x y : Nat} (hi : i ≤ j) (h : x ≤ y) :
    payOn false waiting fee i x ≤ payOn false waiting fee j y := by
  cases waiting <;> simp [payOn] <;> omega

theorem spansFrom_within (l : Loan) (own : Rat) (spanOn : Day → Span Rat) (yearlyOn : Day → Rat)
    (early : Day → Bool) (rates : ∀ d, RateIn own (spanOn d) (yearlyOn d)) :
    ∀ (n wait : Nat) (month : Int) (left : Nat) (lefts : Span Nat) (instalment : Nat)
      (instalments : Span Nat) (was : Rat) (wass : Span Rat), wait < n ∨ n = 0 →
      lefts.Has left → instalments.Has instalment → RateIn own wass was →
      RowsWithin (l.spansFrom spanOn early n wait month lefts instalments wass)
        (l.rowsFrom yearlyOn early n wait month left instalment was) := by
  intro n
  induction n with
  | zero => intros; exact .nil
  | succ n ih =>
    intro wait month left lefts instalment instalments was wass hw hl hi hr
    have hw : wait < n + 1 := by omega
    simp only [Loan.spansFrom, Loan.rowsFrom]
    generalize monthLater l.first month = day
    have now := rates day
    generalize yearlyOn day = x at now ⊢
    generalize spanOn day = s at now ⊢
    -- The instalment from now on.
    generalize hj : (if x = was ∨ l.typed.isSome then instalment
      else smallestInstalment (x / 12) wait (n + 1 - wait) left) = j
    generalize hjs : (if s = wass ∨ l.typed.isSome then instalments else _ : Span Nat) = js
    have inst : js.Has j := by
      have low := smallestInstalment_le (twelfth_le now.1.1) wait (n + 1 - wait) (by omega) hl.1
      have high := smallestInstalment_le (twelfth_le now.1.2) wait (n + 1 - wait) (by omega) hl.2
      subst hj hjs
      by_cases typed : l.typed.isSome
      · simpa [typed] using hi
      · simp only [typed, Bool.false_eq_true, or_false]
        by_cases same : s = wass
        · subst same
          rw [ite_eq_left rfl, ite_eq_left (now.same hr)]
          exact hi
        · rw [ite_eq_right same]
          split
          · rename_i apart
            have : x ≠ was := by
              rintro rfl
              have a := now.1; have b := hr.1
              rcases apart with h | h
              · exact absurd (Rat.le_trans a.1 b.2) (Rat.not_le.mpr h)
              · exact absurd (Rat.le_trans b.1 a.2) (Rat.not_le.mpr h)
            rw [ite_eq_right this]
            exact ⟨low, high⟩
          · split
            · exact ⟨Nat.le_trans (Nat.min_le_left _ _) hi.1, Nat.le_trans hi.2 (Nat.le_max_left _ _)⟩
            · exact ⟨Nat.le_trans (Nat.min_le_right _ _) low, Nat.le_trans high (Nat.le_max_right _ _)⟩
    clear hj hjs
    have dueLow := withInterest_le hl.1 (twelfth_le now.1.1)
    have dueHigh := withInterest_le hl.2 (twelfth_le now.1.2)
    generalize withInterest left (x / 12) = due at dueLow dueHigh ⊢
    generalize withInterest lefts.low (s.low / 12) = low at dueLow ⊢
    generalize withInterest lefts.high (s.high / 12) = high at dueHigh ⊢
    have left' : (⟨leftOn (early day) (decide (0 < wait)) js.high low,
        leftOn (early day) (decide (0 < wait)) js.low high⟩ : Span Nat).Has
          (due - if early day then due else if 0 < wait then 0 else min j due) := by
      rw [← leftOn_eq]
      exact ⟨leftOn_le _ _ inst.2 dueLow, leftOn_le _ _ inst.1 dueHigh⟩
    refine .cons rfl ?_ left' (ih _ _ _ _ _ _ _ _ (by omega) left' inst now)
    show Span.Has _ (_ + timesUp (_ - _) _)
    rw [← payOn_eq]
    cases early day with
    | true => exact ⟨payOn_early _ _ inst.2 dueLow, payOn_early _ _ inst.1 dueHigh⟩
    | false => exact ⟨payOn_usual _ _ inst.1 dueLow, payOn_usual _ _ inst.2 dueHigh⟩

/-! ### A loan along a branch -/

/-- The change that an item makes to a loan's rate. -/
def rateChange (id : Nat) (f : Fact) : Option (Day × Rat) :=
  match f with
  | .loanRate id' day yearly => if id' = id then some (day, yearly) else none
  | _ => none

theorem rateChange_at (id : Nat) (box : List Range) (rates : List Rat) (f : Fact) :
    rateChange id (f.at box rates) = rateChange id f := by
  cases f <;> rfl

/-- Whether an item repays a loan by some day. -/
def repays (id : Nat) (d : Day) (f : Fact) : Bool :=
  match f with
  | .repayEarly id' day => id' = id ∧ day ≤ d
  | _ => false

theorem repays_at (id : Nat) (d : Day) (box : List Range) (rates : List Rat) (f : Fact) :
    repays id d (f.at box rates) = repays id d f := by
  cases f <;> rfl

theorem rows_eq (b : Branch) (l : Loan) :
    b.rows l = l.rows (inForce (b.items.filterMap fun i => rateChange l.id i.fact) l.yearly)
      fun d => b.items.any fun i => repays l.id d i.fact := rfl

theorem spans_eq (b : Branch) (box : List Range) (l : Loan) :
    b.spans box l =
      let usual := yearlyIn box l.id ⟨l.yearly, l.yearly⟩
      l.spansFrom (inForce ((b.items.filterMap fun i => rateChange l.id i.fact).map
          fun c => (c.1, ⟨c.2, c.2⟩)) usual)
        (fun d => b.items.any fun i => repays l.id d i.fact) (l.wait + l.payments) l.wait (-l.wait)
        ⟨l.amount, l.amount⟩ (match l.typed with
          | some i => ⟨i, i⟩
          | none => { low := smallestInstalment (usual.low / 12) l.wait l.payments l.amount
                      high := smallestInstalment (usual.high / 12) l.wait l.payments l.amount }) usual := rfl

/-- The loan at some rates. -/
def Loan.at (box : List Range) (rates : List Rat) (l : Loan) : Loan :=
  { l with yearly := yearlyAt box rates l.id l.yearly }

/-- The spans of a loan do not look at the rate that it was given. -/
theorem spansFrom_at (box : List Range) (rates : List Rat) (l : Loan) (spanOn : Day → Span Rat)
    (early : Day → Bool) : ∀ (n wait : Nat) (month : Int) (lefts instalments : Span Nat)
      (was : Span Rat), l.spansFrom spanOn early n wait month lefts instalments was =
        (l.at box rates).spansFrom spanOn early n wait month lefts instalments was := by
  intro n
  induction n with
  | zero => intros; rfl
  | succ n ih =>
    intros
    simp only [Loan.spansFrom, ih]
    rfl

theorem yearly_degenerate {box : List Range} {rates : List Rat} (inside : Inside box rates) (l : Loan) :
    RateIn (l.at box rates).yearly (yearlyIn box l.id ⟨l.yearly, l.yearly⟩) (l.at box rates).yearly :=
  ⟨yearly_in box rates inside l.id _ _ (Span.has_one _), .inr rfl⟩

/-- At any rate in the box, a loan does what its spans say. -/
theorem spans_within (p : Plan) {box : List Range} {rates : List Rat} (inside : Inside box rates)
    (q : Path) (l : Loan) (some_ : 0 < l.payments) :
    RowsWithin ((p.branch q).spans box l) ((p.branchAt box rates q).rows (l.at box rates)) := by
  rw [spans_eq, rows_eq]
  have changes : ((p.branchAt box rates q).items.filterMap fun i => rateChange (l.at box rates).id i.fact)
      = (p.branch q).items.filterMap fun i => rateChange l.id i.fact :=
    changes_at (rateChange l.id) (rateChange_at l.id) q.items box rates
  have repaid : (fun d => (p.branchAt box rates q).items.any fun i => repays (l.at box rates).id d i.fact)
      = fun d => (p.branch q).items.any fun i => repays l.id d i.fact := by
    funext d
    show (q.items.map _).any _ = q.items.any _
    rw [List.any_map]
    congr 1
    funext i
    exact repays_at l.id d box rates i.fact
  rw [changes, repaid]
  have own := yearly_degenerate inside l
  dsimp only
  rw [spansFrom_at box rates]
  refine spansFrom_within (l.at box rates) (l.at box rates).yearly _ _ _ ?_ _ _ _ _ _ _ _ _ _
    (.inl ?_) ?_ ?_ own
  · intro d
    obtain ⟨o, eq, eq'⟩ := inForce_picks ((p.branch q).items.filterMap fun i => rateChange l.id i.fact) d
    rw [eq, eq' fun x => (⟨x, x⟩ : Span Rat)]
    cases o with
    | none => exact own
    | some x => exact ⟨Span.has_one x, .inl rfl⟩
  · show l.wait < l.wait + l.payments
    omega
  · exact show (⟨l.amount, l.amount⟩ : Span Nat).Has l.amount from ⟨Nat.le_refl _, Nat.le_refl _⟩
  · show Span.Has _ ((l.typed).getD (smallestInstalment ((l.at box rates).yearly / 12) l.wait l.payments
      l.amount))
    cases l.typed with
    | some i => exact show (⟨i, i⟩ : Span Nat).Has i from ⟨Nat.le_refl i, Nat.le_refl i⟩
    | none =>
      exact ⟨smallestInstalment_le (twelfth_le own.1.1) _ _ some_ (Nat.le_refl _),
        smallestInstalment_le (twelfth_le own.1.2) _ _ some_ (Nat.le_refl _)⟩

/-- What is left at the end of a day lies in its span. -/
theorem spanLeft_has {spans : List RowSpan} {rows : List Row} (h : RowsWithin spans rows) (l : Loan)
    (d : Day) : (spanLeft l.amount spans d).Has (l.owedOn rows d) := by
  have key : ∀ usual : Nat,
      (((spans.takeWhile (·.day ≤ d)).getLast?.map (·.left)).getD ⟨usual, usual⟩ : Span Nat).Has
        (((rows.takeWhile (·.day ≤ d)).getLast?.map (·.left)).getD usual) := by
    induction h with
    | nil => intro usual; exact ⟨Nat.le_refl _, Nat.le_refl _⟩
    | @cons s r spans rows day _ left rest ih =>
      intro usual
      simp only [List.takeWhile_cons, day]
      by_cases before : r.day ≤ d
      · simp only [before, decide_true, ite_true, List.getLast?_cons, Option.map_some, Option.getD_some]
        have := ih 0
        revert this
        cases h₁ : (spans.takeWhile (·.day ≤ d)).getLast? <;>
          cases h₂ : (rows.takeWhile (·.day ≤ d)).getLast?
        · intro _; exact left
        · intro _
          simp only [List.getLast?_eq_none_iff] at h₁
          cases rest with
          | nil => simp at h₂
          | cons day' => 
            rw [List.takeWhile_cons, day'] at h₁
            rw [List.takeWhile_cons] at h₂
            split at h₁
            · simp at h₁
            · rename_i no; simp [no] at h₂
        · intro _
          simp only [List.getLast?_eq_none_iff] at h₂
          cases rest with
          | nil => simp at h₁
          | cons day' =>
            rw [List.takeWhile_cons, day'] at h₁
            rw [List.takeWhile_cons] at h₂
            split at h₂
            · simp at h₂
            · rename_i no; simp [no] at h₁
        · intro this; simpa using this
      · simp only [before, decide_false, Bool.false_eq_true, ite_false]
        exact ⟨Nat.le_refl _, Nat.le_refl _⟩
  exact key l.amount

/-! ## The flows of a branch -/

/-- The same payments on the same days, with at least as much paid in `worse`. -/
inductive PaysLe : (worse better : List (Day × Nat)) → Prop where
  | nil : PaysLe [] []
  | cons {d : Day} {x y : Nat} {xs ys : List (Day × Nat)} (le : y ≤ x) (rest : PaysLe xs ys) :
      PaysLe ((d, x) :: xs) ((d, y) :: ys)

theorem RowsWithin.pays {spans : List RowSpan} {rows : List Row} (h : RowsWithin spans rows) :
    PaysLe (spans.map fun r => (r.day, r.pay.high)) (rows.map fun r => (r.day, r.paid + r.fee)) ∧
      PaysLe (rows.map fun r => (r.day, r.paid + r.fee)) (spans.map fun r => (r.day, r.pay.low)) := by
  induction h with
  | nil => exact ⟨.nil, .nil⟩
  | cons day pay _ _ ih =>
    simp only [List.map_cons, day]
    exact ⟨.cons pay.2 ih.1, .cons pay.1 ih.2⟩

/-- Money in is worth more in `more`, and larger amounts are worth more. -/
def ValueLe (less more : Money → Day → Nat) : Prop :=
  ∀ m n : Money, m.currency = n.currency → m.amount ≤ n.amount → ∀ d, less m d ≤ more n d

theorem loanFlows_le {outs outs' : Money → Day → Nat} (ho : ValueLe outs' outs) (l : Loan)
    {xs ys : List (Day × Nat)} (h : PaysLe xs ys) :
    FlowsLe ((xs.filter fun x => 0 < x.2).map fun x =>
        { Flow.nothing x.1 with
          out := outs ⟨x.2, l.currency⟩ x.1, late := outs ⟨l.lateFee, l.currency⟩ x.1 })
      ((ys.filter fun x => 0 < x.2).map fun x =>
        { Flow.nothing x.1 with
          out := outs' ⟨x.2, l.currency⟩ x.1, late := outs' ⟨l.lateFee, l.currency⟩ x.1 }) := by
  induction h with
  | nil => exact .nil
  | @cons d x y xs ys le _ ih =>
    simp only [List.filter_cons, decide_eq_true_eq]
    by_cases hy : 0 < y
    · rw [ite_eq_left hy, ite_eq_left (by omega : 0 < x)]
      exact .cons ⟨rfl, ho ⟨y, l.currency⟩ ⟨x, l.currency⟩ rfl le d,
        ho ⟨l.lateFee, l.currency⟩ ⟨l.lateFee, l.currency⟩ rfl (Nat.le_refl _) d,
        Nat.le_refl 0, Nat.le_refl 0⟩ ih
    · rw [ite_eq_right hy]
      split
      · exact .extra rfl rfl ih
      · exact ih

theorem flowsWith_le {ins ins' outs outs' : Money → Day → Nat} (hi : ValueLe ins ins')
    (ho : ValueLe outs' outs) {pays pays' : Loan → List (Day × Nat)} (i : Item)
    (hp : ∀ l, i.fact = .loan l → PaysLe (pays l) (pays' l)) :
    FlowsLe (flowsWith ins outs pays i) (flowsWith ins' outs' pays' i) := by
  unfold flowsWith
  cases e : i.fact with
  | income first last m tax =>
    refine .map _ _ (fun d => ?_) _
    cases tax with
    | share part =>
      exact ⟨rfl, Nat.le_refl 0, Nat.le_refl 0, net_le part (hi m m rfl (Nat.le_refl _) d), Nat.le_refl 0⟩
    | bands => exact ⟨rfl, Nat.le_refl 0, Nat.le_refl 0, Nat.le_refl 0, hi m m rfl (Nat.le_refl _) d⟩
  | bill first last m =>
    refine .map _ _ (fun d => ?_) _
    exact ⟨rfl, ho m m rfl (Nat.le_refl _) d, Nat.le_refl 0, Nat.le_refl 0, Nat.le_refl 0⟩
  | help who d m back =>
    refine .cons ⟨rfl, Nat.le_refl 0, Nat.le_refl 0, hi m m rfl (Nat.le_refl _) d, Nat.le_refl 0⟩
      (.map _ _ (fun d => ?_) _)
    exact ⟨rfl, ho m m rfl (Nat.le_refl _) d, Nat.le_refl 0, Nat.le_refl 0, Nat.le_refl 0⟩
  | loan l =>
    have first := hi ⟨l.amount - l.setUpFee, l.currency⟩ ⟨l.amount - l.setUpFee, l.currency⟩ rfl
      (Nat.le_refl _) l.day
    exact .cons ⟨rfl, Nat.le_refl 0, Nat.le_refl 0, first, Nat.le_refl 0⟩ (loanFlows_le ho l (hp l e))
  | _ => exact .nil

theorem groups_le {f g : Item → List Flow} : (items : List Item) →
    (∀ i ∈ items, FlowsLe (f i) (g i)) → FlowsLe (items.map f).flatten (items.map g).flatten
  | [], _ => .nil
  | i :: items, h => by
    simp only [List.map_cons, List.flatten_cons]
    exact (h i (by simp)).append (groups_le items fun j hj => h j (by simp [hj]))

/-- The flows of an item at some rates, in the form that the bounds have. -/
theorem flowsOf_at (p : Plan) (box : List Range) (rates : List Rat) (q : Path) (i : Item) :
    (p.branchAt box rates q).flowsOf { i with fact := i.fact.at box rates } =
      flowsWith (p.branchAt box rates q).valueIn (p.branchAt box rates q).valueOut (fun l =>
        ((p.branchAt box rates q).rows (l.at box rates)).map fun r => (r.day, r.paid + r.fee)) i := by
  unfold Branch.flowsOf flowsWith
  cases i.fact with
  | loan l =>
    simp only [Fact.at, List.filter_map, List.map_map]
    rfl
  | income first last m tax => cases tax <;> rfl
  | _ => rfl

theorem owedWith_le {outs outs' : Money → Day → Nat} (ho : ValueLe outs' outs)
    {left left' : Loan → Nat} (stop : Day) : (items : List Item) →
    (∀ i ∈ items, ∀ l, i.fact = .loan l → left' l ≤ left l) →
    owedWith outs' left' stop items ≤ owedWith outs left stop items
  | [], _ => Nat.le_refl _
  | i :: items, h => by
    have rest := owedWith_le ho stop items fun j hj => h j (by simp [hj])
    have one := h i (by simp)
    simp only [owedWith, List.map_cons, List.sum_cons] at rest ⊢
    refine Nat.add_le_add ?_ rest
    cases e : i.fact with
    | loan l => exact ho ⟨left' l, l.currency⟩ ⟨left l, l.currency⟩ rfl (one l e) stop
    | help who d m back =>
      cases back with
      | none => exact Nat.le_refl _
      | some back =>
        simp only
        split
        · exact ho m m rfl (Nat.le_refl _) stop
        · exact Nat.le_refl _
    | _ => exact Nat.le_refl _

theorem debts_at (p : Plan) (box : List Range) (rates : List Rat) (q : Path) :
    (p.branchAt box rates q).debts = owedWith (p.branchAt box rates q).valueOut
      (fun l => l.owedOn ((p.branchAt box rates q).rows (l.at box rates)) p.stop) p.stop q.items := by
  simp only [Branch.debts, owedWith]
  show ((q.items.map _).map _).sum = _
  rw [List.map_map]
  congr 1
  apply List.map_congr_left
  intro i _
  simp only [Function.comp]
  cases i.fact with
  | help who d m back => cases back <;> rfl
  | _ => rfl

theorem begin_le {b c : Branch} (h : WorthLe b c) (opening : b.opening = c.opening)
    (accounts : b.accounts = c.accounts) (start : b.start = c.start) : b.begin ≤ c.begin := by
  simp only [Branch.begin, opening, accounts, start]
  have : ((c.accounts.map fun m => b.valueIn m c.start).sum : Nat) ≤
      (c.accounts.map fun m => c.valueIn m c.start).sum := by
    induction c.accounts with
    | nil => exact Nat.le_refl _
    | cons m l ih =>
      simp only [List.map_cons, List.sum_cons]
      exact Nat.add_le_add (h.valueIn rfl (Nat.le_refl _) _) ih
  arith

/-- Loans along a path have at least one payment, which every valid plan makes sure of. -/
def LoansPaid (q : Path) : Prop := ∀ i ∈ q.items, ∀ l, i.fact = .loan l → 0 < l.payments

theorem remembered_eq [BEq α] [LawfulBEq α] (f : α → β) (places : List α) :
    remembered (remember f places) f = f := by
  funext x
  unfold remembered
  split
  · next y h =>
    have ⟨before, after, e, _⟩ := List.lookup_eq_some_iff.mp h
    have there : (x, y) ∈ remember f places := by rw [e]; simp
    simp only [remember, List.mem_map, Prod.mk.injEq] at there
    obtain ⟨_, _, rfl, rfl⟩ := there
    rfl
  · rfl

/-- What every path of a valid plan has, as far as the bounds need it. -/
structure Plan.Sound (p : Plan) (q : Path) : Prop where
  loans : LoansPaid q
  tax : p.taxYear.valid
  bank : p.bank.valid
  changes : ∀ i ∈ q.items, ∀ d k, i.fact = .bank d k → k.valid
  incomes : ∀ i ∈ q.items, ∀ first last m tax, i.fact = .income first last m tax → p.start ≤ first

theorem Plan.sound {p : Plan} (h : p.valid) {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ) :
    p.Sound q := by
  obtain ⟨known, items⟩ := Plan.paths_valid h hq
  refine ⟨?_, (Plan.valid_bank h).2, (Plan.valid_bank h).1, ?_, ?_⟩
  · intro i hi l e
    obtain ⟨_, _, _, valid⟩ := items i hi
    simp only [e, Fact.valid, Loan.valid, Bool.and_eq_true, decide_eq_true_eq] at valid
    exact valid.2.2.1
  · intro i hi d k e
    obtain ⟨_, _, _, valid⟩ := items i hi
    simp only [e, Fact.valid, Bool.and_eq_true] at valid
    exact valid.2
  · intro i hi first last m tax e
    obtain ⟨_, _, le, valid⟩ := items i hi
    simp only [e, Fact.valid, Bool.and_eq_true, decide_eq_true_eq] at valid
    exact Int.le_trans le valid.1.1

/-- A run along a path of a plan, for any money at the start and any flows of its items. -/
def Plan.runWith (p : Plan) (q : Path) (money : Cents) (flows : Item → List Flow) : Run :=
  { start := p.start, stop := p.stop, money, groups := q.items.map flows
    incomes := (q.items.filter (·.isBanded)).flatMap flows
    bank := p.bank, changes := q.items.filterMap (·.bankChange)
    cost := p.costBefore, earned := p.earnedBefore, taxYear := p.taxYear }

theorem Plan.runWith_fair {p : Plan} {q : Path} (h : p.Sound q) (money : Cents)
    (ins outs : Money → Day → Nat) (pays : Loan → List (Day × Nat)) :
    (p.runWith q money (flowsWith ins outs pays)).Fair := by
  refine ⟨h.tax, Run.valid_banks (r := p.runWith q money _) h.bank ?_, ?_⟩
  · intro c hc
    obtain ⟨i, hi, e⟩ := List.mem_filterMap.mp hc
    unfold Item.bankChange at e
    split at e
    · rename_i day k fact
      simp only [Option.some.injEq] at e
      subst e
      exact h.changes i hi day k fact
    · simp at e
  · intro f hf
    obtain ⟨i, hi, hf⟩ := List.mem_flatMap.mp hf
    have ⟨hi, banded⟩ := List.mem_filter.mp hi
    unfold Item.isBanded at banded
    split at banded
    · rename_i first last m fact
      have le := h.incomes i hi first last m .bands fact
      simp only [flowsWith, fact, List.mem_map] at hf
      obtain ⟨d, hd, rfl⟩ := hf
      exact Int.le_trans le (le_monthly hd)
    · simp at banded

theorem Plan.runWith_le {p : Plan} {q : Path} {money money' : Cents} (le : money ≤ money')
    {f g : Item → List Flow} (h : ∀ i ∈ q.items, FlowsLe (f i) (g i)) :
    RunLe (p.runWith q money f) (p.runWith q money' g) := by
  refine ⟨rfl, rfl, rfl, rfl, rfl, rfl, rfl, le, groups_le q.items h, ?_⟩
  show FlowsLe (List.flatMap f _) (List.flatMap g _)
  rw [List.flatMap_def, List.flatMap_def]
  exact groups_le _ fun i hi => h i (List.mem_filter.mp hi).1

theorem run_at (p : Plan) (box : List Range) (rates : List Rat) (q : Path) :
    (p.branchAt box rates q).run = p.runWith q (p.branchAt box rates q).begin
      (flowsWith (p.branchAt box rates q).valueIn (p.branchAt box rates q).valueOut fun l =>
        ((p.branchAt box rates q).rows (l.at box rates)).map fun r => (r.day, r.paid + r.fee)) := by
  have flows := flowsOf_at p box rates q
  have groups : (p.branchAt box rates q).items.map (p.branchAt box rates q).flowsOf =
      q.items.map (flowsWith (p.branchAt box rates q).valueIn (p.branchAt box rates q).valueOut fun l =>
        ((p.branchAt box rates q).rows (l.at box rates)).map fun r => (r.day, r.paid + r.fee)) := by
    show (q.items.map _).map _ = _
    rw [List.map_map]
    exact List.map_congr_left fun i _ => flows i
  have incomes : ((p.branchAt box rates q).items.filter (·.isBanded)).flatMap
      (p.branchAt box rates q).flowsOf = (q.items.filter (·.isBanded)).flatMap
        (flowsWith (p.branchAt box rates q).valueIn (p.branchAt box rates q).valueOut fun l =>
          ((p.branchAt box rates q).rows (l.at box rates)).map fun r => (r.day, r.paid + r.fee)) := by
    show ((q.items.map _).filter _).flatMap _ = _
    rw [List.filter_map, List.flatMap_map]
    have : (Item.isBanded ∘ fun i : Item => { i with fact := i.fact.at box rates }) = Item.isBanded := by
      funext i
      simp only [Function.comp, Item.isBanded]
      cases i.fact <;> rfl
    rw [this]
    simp only [flows]
  have changes : (p.branchAt box rates q).items.filterMap (·.bankChange) =
      q.items.filterMap (·.bankChange) := by
    show (q.items.map _).filterMap _ = _
    rw [List.filterMap_map]
    congr 1
    funext i
    simp only [Function.comp, Item.bankChange]
    cases i.fact <;> rfl
  simp only [Branch.run, Plan.runWith, groups, incomes, changes]
  rfl

/-- **The bounds hold.** At any rate in the box, the branch has at least the money of the low run and
at most that of the high one, and owes no more and no less. -/
theorem runsIn_spec (p : Plan) {box : List Range} (pos : Positive box) {rates : List Rat}
    (inside : Inside box rates) (q : Path) (sound : p.Sound q) :
    let runs := (p.branch q).runsIn box
    let b := p.branchAt box rates q
    (RunLe runs.low.1 b.run ∧ b.debts ≤ runs.low.2) ∧
      (RunLe b.run runs.high.1 ∧ runs.high.2 ≤ b.debts) ∧
        runs.low.1.Fair ∧ b.run.Fair ∧ runs.high.1.Fair := by
  have ⟨dear, cheap⟩ := worth_between p pos inside q
  have dearIn : ValueLe _ _ := fun _ _ cur le d => dear.valueIn cur le d
  have dearOut : ValueLe _ _ := fun _ _ cur le d => dear.valueOut cur le d
  have cheapIn : ValueLe _ _ := fun _ _ cur le d => cheap.valueIn cur le d
  have cheapOut : ValueLe _ _ := fun _ _ cur le d => cheap.valueOut cur le d
  have rows := fun i hi l e => spans_within p inside q l (sound.loans i hi l e)
  dsimp only [Branch.runsIn, Branch.sideIn]
  rw [run_at, debts_at, remembered_eq]
  refine ⟨⟨?_, ?_⟩, ⟨?_, ?_⟩, p.runWith_fair sound _ _ _ _, p.runWith_fair sound _ _ _ _,
    p.runWith_fair sound _ _ _ _⟩
  · exact Plan.runWith_le (begin_le dear rfl rfl rfl)
      fun i hi => flowsWith_le dearIn cheapOut i fun l e => (rows i hi l e).pays.1
  · exact owedWith_le cheapOut _ _ fun i hi l e => (spanLeft_has (rows i hi l e) l p.stop).2
  · exact Plan.runWith_le (begin_le cheap rfl rfl rfl)
      fun i hi => flowsWith_le cheapIn dearOut i fun l e => (rows i hi l e).pays.2
  · exact owedWith_le dearOut _ _ fun i hi l e => (spanLeft_has (rows i hi l e) l p.stop).1

/-! ## The bounds of each question -/

theorem days_at (p : Plan) (box : List Range) (rates : List Rat) (q : Path) (days : p.start ≤ p.stop) :
    (p.branchAt box rates q).start ≤ (p.branchAt box rates q).stop := days

theorem askRoom_sound (p : Plan) (days : p.start ≤ p.stop) (ranges box : List Range)
    (pos : Positive box) (rates : List Rat) (inside : Inside box rates) (q : Path)
    (sound : p.Sound q) (same : p.branchAt ranges rates q = p.branchAt box rates q) :
    (askRoom p ranges q).lower box ≤ (askRoom p ranges q).value rates := by
  have ⟨⟨low, _⟩, _, fair, fair', _⟩ := runsIn_spec p pos inside q sound
  simp only [askRoom, same]
  exact low.above fair fair' (days_at p box rates q days) p.floor

theorem endOf_low (p : Plan) (days : p.start ≤ p.stop) (box : List Range)
    (pos : Positive box) (rates : List Rat) (inside : Inside box rates) (q : Path)
    (sound : p.Sound q) :
    endOf ((p.branch q).runsIn box).low ≤ (p.branchAt box rates q).finalQuick ∧
      (p.branchAt box rates q).finalQuick ≤ endOf ((p.branch q).runsIn box).high := by
  have ⟨⟨low, debts⟩, ⟨high, debts'⟩, fair, fair', fair''⟩ := runsIn_spec p pos inside q sound
  exact ⟨low.final fair fair' (days_at p box rates q days) debts,
    high.final fair' fair'' (show ((p.branch q).runsIn box).high.1.start ≤ _ from days) debts'⟩

theorem rules_at (p : Plan) (weeks : List Week) (box : List Range) (pos : Positive box)
    (rates : List Rat) (inside : Inside box rates) (q : Path)
    (h : ((p.branch q).quotedAt box (·.low)).breaks weeks p.rules = none) :
    (p.branchAt box rates q).breaks weeks p.rules = none := by
  rw [Branch.breaks_none] at h ⊢
  have ⟨_, cheap⟩ := worth_between p pos inside q
  intro w hw r hr
  have h := h w hw r hr
  have same : ∀ use place first last, (p.branchAt box rates q).used use place first last w =
      ((p.branch q).quotedAt box (·.low)).used use place first last w := by
    intro use place first last
    simp only [Branch.used]
    show ((q.items.map _).map _).sum = (q.items.map _).sum
    rw [List.map_map]
    congr 1
    apply List.map_congr_left
    intro i _
    simp only [Function.comp]
    cases i.fact <;> rfl
  have less : ∀ who, (p.branchAt box rates q).helped who w ≤
      ((p.branch q).quotedAt box (·.low)).helped who w := by
    intro who
    simp only [Branch.helped]
    show ((q.items.map _).map _).sum ≤ (q.items.map _).sum
    rw [List.map_map]
    induction q.items with
    | nil => exact Nat.le_refl _
    | cons i items ih =>
      simp only [List.map_cons, List.sum_cons]
      refine Nat.add_le_add ?_ ih
      simp only [Function.comp]
      cases i.fact with
      | help who' day m back =>
        show (if _ then _ else 0) ≤ if _ then _ else 0
        split
        · exact cheap.valueIn rfl (Nat.le_refl _) day
        · exact Nat.le_refl _
      | _ => exact Nat.le_refl _
  simp only [Rule.Holds] at h ⊢
  split
  · rename_i e
    simp only [e] at h
    rw [same]
    exact h
  · rename_i e
    simp only [e] at h
    exact Nat.le_trans (less _) h

theorem askRules_sound (p : Plan) (weeks : List Week) (ranges box : List Range)
    (pos : Positive box) (rates : List Rat) (inside : Inside box rates) (q : Path)
    (same : p.branchAt ranges rates q = p.branchAt box rates q) :
    (askRules p weeks ranges q).lower box ≤ (askRules p weeks ranges q).value rates := by
  simp only [askRules, same]
  by_cases h : ((p.branch q).quotedAt box (·.low)).breaks weeks p.rules = none
  · rw [rules_at p weeks box pos rates inside q h, h]
    exact Int.le_refl _
  · cases e : ((p.branch q).quotedAt box (·.low)).breaks weeks p.rules with
    | none => exact absurd e h
    | some _ =>
      simp only [Option.isNone_some, Bool.false_eq_true, ite_false]
      split
      · exact Int.le_of_lt Int.one_pos
      · exact Int.le_refl _

/-! ## The search -/

/-- A box that comes from the ranges: the same rates in the same order, with ends that make sense. -/
structure From (ranges box : List Range) : Prop where
  rates : box.map (·.rate) = ranges.map (·.rate)
  valid : ∀ r ∈ box, r.valid

theorem Range.valid_low {r : Range} (h : r.valid) : r.low ≤ r.high := by
  simp only [Range.valid, Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1

theorem From.positive {ranges box : List Range} (h : From ranges box) : Positive box := by
  intro r hr c e
  have := h.valid r hr
  simp only [Range.valid, e, Bool.and_eq_true, decide_eq_true_eq] at this
  exact this.2

theorem middle_between {x y : Rat} (h : x ≤ y) : x ≤ (x + y) / 2 ∧ (x + y) / 2 ≤ y := by
  constructor <;> grind

theorem halves_valid {r : Range} (h : r.valid) :
    Range.valid { r with high := (r.low + r.high) / 2 } ∧
      Range.valid { r with low := (r.low + r.high) / 2 } := by
  have ⟨a, b⟩ := middle_between (Range.valid_low h)
  simp only [Range.valid, Bool.and_eq_true, decide_eq_true_eq] at h ⊢
  refine ⟨⟨a, h.2⟩, ⟨b, ?_⟩⟩
  have := h.2
  revert this
  cases r.rate with
  | exchange _ => simp only [decide_eq_true_eq]; exact fun h => lt_le h a
  | loan _ => simp only [decide_eq_true_eq]; exact fun h => Rat.le_trans h a

theorem halve_from (box : List Range) (i : Nat) (h : ∀ r ∈ box, r.valid) :
    From box (halve box i).1 ∧ From box (halve box i).2 := by
  induction box generalizing i with
  | nil => exact ⟨⟨rfl, h⟩, ⟨rfl, h⟩⟩
  | cons r box ih =>
    have first := h r (by simp)
    have rest : ∀ r ∈ box, r.valid := fun r hr => h r (by simp [hr])
    cases i with
    | zero =>
      have ⟨a, b⟩ := halves_valid first
      exact ⟨⟨rfl, by simpa [halve, a] using rest⟩, ⟨rfl, by simpa [halve, b] using rest⟩⟩
    | succ i =>
      have ⟨a, b⟩ := ih i rest
      refine ⟨⟨?_, ?_⟩, ⟨?_, ?_⟩⟩ <;> simp only [halve, List.map_cons]
      · rw [a.rates]
      · simpa [first] using a.valid
      · rw [b.rates]
      · simpa [first] using b.valid

/-- Nothing falls between the two halves, and they are not larger than the box. -/
theorem halve_inside : (box : List Range) → (i : Nat) → (rates : List Rat) →
    (Inside box rates → Inside (halve box i).1 rates ∨ Inside (halve box i).2 rates) ∧
      ((∀ r ∈ box, r.valid) → Inside (halve box i).1 rates ∨ Inside (halve box i).2 rates →
        Inside box rates)
  | [], _, _ => ⟨fun h => .inl h, fun _ h => h.elim id id⟩
  | r :: box, _, [] => by
    constructor
    · exact fun h => h.elim
    · intro _ h
      rename_i i _
      cases i <;> exact h.elim False.elim False.elim
  | r :: box, 0, x :: rates => by
    refine ⟨fun ⟨a, b⟩ => ?_, fun valid h => ?_⟩
    · rcases Rat.le_total (a := x) (b := (r.low + r.high) / 2) with h | h
      · exact .inl ⟨⟨a.1, h⟩, b⟩
      · exact .inr ⟨⟨h, a.2⟩, b⟩
    · have ⟨a, b⟩ := middle_between (Range.valid_low (valid r (by simp)))
      rcases h with h | h
      · exact ⟨⟨h.1.1, Rat.le_trans h.1.2 b⟩, h.2⟩
      · exact ⟨⟨Rat.le_trans a h.1.1, h.1.2⟩, h.2⟩
  | r :: box, i + 1, x :: rates => by
    have ⟨a, b⟩ := halve_inside box i rates
    refine ⟨fun ⟨h, rest⟩ => ?_, fun valid h => ?_⟩
    · exact (a rest).elim (fun h' => .inl ⟨h, h'⟩) fun h' => .inr ⟨h, h'⟩
    · have := b fun r hr => valid r (by simp [hr])
      rcases h with h | h
      · exact ⟨h.1, this (.inl h.2)⟩
      · exact ⟨h.1, this (.inr h.2)⟩

theorem middle_inside : (box : List Range) → (∀ r ∈ box, r.valid) →
    Inside box (box.map fun r => (r.low + r.high) / 2)
  | [], _ => trivial
  | r :: box, h => ⟨middle_between (Range.valid_low (h r (by simp))),
      middle_inside box fun r hr => h r (by simp [hr])⟩

/-- For every box from the ranges and every rate in it, the bound is right. -/
def Question.Sound (ask : Question) (ranges : List Range) : Prop :=
  ∀ box, From ranges box → ∀ rates, Inside box rates → ask.lower box ≤ ask.value rates

/-- The answer was really found, at rates in the ranges. -/
def Question.Reached (ask : Question) (ranges : List Range) (best : Int) (rates : List Rat) : Prop :=
  best = ask.value rates ∧ Inside ranges rates

theorem hunt_spec {ask : Question} {ranges : List Range} (sound : ask.Sound ranges)
    (sizes : List Rat) (enough : Option Int) : ∀ (depth : Nat) (box : List Range) (best : Int)
      (rates : List Rat) (left : Nat), From ranges box →
      (∀ rates, Inside box rates → Inside ranges rates) → ask.Reached ranges best rates →
      let found := hunt ask sizes enough depth box best rates left
      (∀ rates, Inside box rates → found.bound ≤ ask.value rates) ∧
        ask.Reached ranges found.best found.rates := by
  intro depth
  induction depth with
  | zero => intro box best rates left good _ reached; exact ⟨sound box good, reached⟩
  | succ n ih =>
    intro box best rates left good sub reached
    simp only [hunt]
    split
    · exact ⟨sound box good, reached⟩
    · split
      · exact ⟨sound box good, reached⟩
      · rename_i i _
        have reached' : ask.Reached ranges
            (if ask.value (box.map fun r => (r.low + r.high) / 2) < best then
              (ask.value (box.map fun r => (r.low + r.high) / 2),
                box.map fun r => (r.low + r.high) / 2) else (best, rates)).1
            (if ask.value (box.map fun r => (r.low + r.high) / 2) < best then
              (ask.value (box.map fun r => (r.low + r.high) / 2),
                box.map fun r => (r.low + r.high) / 2) else (best, rates)).2 := by
          split
          · exact ⟨rfl, sub _ (middle_inside box good.valid)⟩
          · exact reached
        generalize (if ask.value (box.map fun r => (r.low + r.high) / 2) < best then
              (ask.value (box.map fun r => (r.low + r.high) / 2),
                box.map fun r => (r.low + r.high) / 2) else (best, rates)) = now at reached' ⊢
        have ⟨a, b⟩ := halve_from box i good.valid
        have parts := halve_inside box i
        have one := ih (halve box i).1 now.1 now.2 (left - 1) ⟨a.rates.trans good.rates, a.valid⟩
          (fun x h => sub x ((parts x).2 good.valid (.inl h))) reached'
        have other := ih (halve box i).2 _ _ (hunt ask sizes enough n (halve box i).1 now.1 now.2
          (left - 1)).left ⟨b.rates.trans good.rates, b.valid⟩
          (fun x h => sub x ((parts x).2 good.valid (.inr h))) one.2
        refine ⟨fun x h => ?_, other.2⟩
        rcases (parts x).1 h with h | h
        · exact Int.le_trans (Int.min_le_left _ _) (one.1 x h)
        · exact Int.le_trans (Int.min_le_right _ _) (other.1 x h)

theorem inside_append : (pre box : List Range) → (done rest : List Rat) → Inside pre done →
    Inside box rest → Inside (pre ++ box) (done ++ rest)
  | [], _, [], _, _, h => h
  | _ :: pre, box, _ :: done, rest, ⟨a, h⟩, h' => ⟨a, inside_append pre box done rest h h'⟩
  | [], _, _ :: _, _, h, _ => h.elim
  | _ :: _, _, [], _, h, _ => h.elim

theorem lows_inside : (box : List Range) → (∀ r ∈ box, r.valid) → Inside box (box.map (·.low))
  | [], _ => trivial
  | r :: box, h => ⟨⟨Rat.le_refl, Range.valid_low (h r (by simp))⟩,
      lows_inside box fun r hr => h r (by simp [hr])⟩

theorem corner_spec (ask : Question) : (box pre : List Range) → (done : List Rat) → (best : Int) →
    (∀ r ∈ box, r.valid) → Inside pre done → best = ask.value (done ++ box.map (·.low)) →
    ask.Reached (pre ++ box) (corner ask.value done (box.map (·.low)) box best).1
      (corner ask.value done (box.map (·.low)) box best).2
  | [], pre, done, best, _, inside, reached => by
    simp only [corner, List.map_nil]
    exact ⟨reached, inside_append pre [] done [] inside trivial⟩
  | r :: box, pre, done, best, valid, inside, reached => by
    have rest : ∀ x ∈ box, x.valid := fun x hx => valid x (by simp [hx])
    have ends := Range.valid_low (valid r (by simp))
    have next : ∀ x, r.low ≤ x ∧ x ≤ r.high → Inside (pre ++ [r]) (done ++ [x]) := fun x h =>
      inside_append pre [r] done [x] inside ⟨h, trivial⟩
    have list : pre ++ r :: box = (pre ++ [r]) ++ box := by simp
    simp only [corner, List.map_cons]
    rw [list]
    split
    · exact corner_spec ask box _ _ _ rest (next _ ⟨ends, Rat.le_refl⟩) (by simp)
    · exact corner_spec ask box _ _ _ rest (next _ ⟨Rat.le_refl, ends⟩) (by simpa using reached)

/-- What a question gets for an answer: a bound that holds at every rate in the ranges, and the best
answer that was found, with rates that give it. -/
theorem over_spec {ask : Question} {ranges : List Range} (sound : ask.Sound ranges)
    (valid : ∀ r ∈ ranges, r.valid) (sizes : List Rat) (enough : Option Int) (cuts : Nat) :
    let found := ask.over sizes enough ranges cuts
    (∀ rates, Inside ranges rates → found.bound ≤ ask.value rates) ∧
      ask.Reached ranges found.best found.rates := by
  have start := corner_spec ask ranges [] [] (ask.value (ranges.map (·.low))) valid trivial rfl
  exact hunt_spec sound sizes enough huntDepth ranges _ _ cuts ⟨rfl, valid⟩ (fun _ h => h) start

/-! ## The branches of the plan at some rates -/

def Path.mapFacts (f : Fact → Fact) (q : Path) : Path :=
  { q with items := q.items.map fun i => { i with fact := f i.fact } }

theorem Forest.isNil_mapFacts (f : Fact → Fact) (g : Forest) : (g.mapFacts f).isNil = g.isNil := by
  cases g <;> rfl

theorem Forest.total_mapFacts (f : Fact → Fact) : (g : Forest) → (g.mapFacts f).total = g.total
  | .nil => rfl
  | .cons _ _ _ rest => by simp only [Forest.mapFacts, Forest.total, rest.total_mapFacts f]

mutual
/-- Changing what happens changes no path in any other way. -/
theorem Tree.paths_mapFacts (f : Fact → Fact) (τ : Picks) : (t : Tree) →
    (t.mapFacts f).paths τ = (t.paths τ).map (Path.mapFacts f)
  | .stop => rfl
  | .step items next => by
    simp only [Tree.mapFacts, Tree.paths, next.paths_mapFacts f τ, List.map_map]
    apply List.map_congr_left
    intro q _
    simp [Path.after, Path.mapFacts]
  | .choice id _ options => by
    simpa only [Tree.mapFacts, Tree.paths] using options.picked_mapFacts f τ (τ id)
  | .event _ _ outcomes => by
    simp only [Tree.mapFacts, Tree.paths, Forest.isNil_mapFacts, Forest.total_mapFacts]
    split
    · rfl
    · exact outcomes.outcomes_mapFacts f τ _
theorem Forest.picked_mapFacts (f : Fact → Fact) (τ : Picks) : (g : Forest) → (n : Nat) →
    (g.mapFacts f).picked τ n = (g.picked τ n).map (Path.mapFacts f)
  | .nil, _ => rfl
  | .cons label _ t rest, n => by
    simp only [Forest.mapFacts, Forest.picked, Forest.isNil_mapFacts]
    split
    · rw [t.paths_mapFacts f τ, List.map_map, List.map_map]; rfl
    · exact rest.picked_mapFacts f τ _
theorem Forest.outcomes_mapFacts (f : Fact → Fact) (τ : Picks) : (g : Forest) → (total : Nat) →
    (g.mapFacts f).outcomes τ total = (g.outcomes τ total).map (Path.mapFacts f)
  | .nil, _ => rfl
  | .cons label w t rest, total => by
    simp only [Forest.mapFacts, Forest.outcomes, t.paths_mapFacts f τ,
      rest.outcomes_mapFacts f τ total, List.map_append, List.map_map]
    rfl
end

mutual
theorem Tree.mapFacts_twice (f g : Fact → Fact) : (t : Tree) →
    (t.mapFacts f).mapFacts g = t.mapFacts (fun x => g (f x))
  | .stop => rfl
  | .step items next => by
    simp only [Tree.mapFacts, next.mapFacts_twice f g, List.map_map]; rfl
  | .choice _ _ options => by simp only [Tree.mapFacts, options.mapFacts_twice f g]
  | .event _ _ outcomes => by simp only [Tree.mapFacts, outcomes.mapFacts_twice f g]
theorem Forest.mapFacts_twice (f g : Fact → Fact) : (h : Forest) →
    (h.mapFacts f).mapFacts g = h.mapFacts (fun x => g (f x))
  | .nil => rfl
  | .cons _ _ t rest => by
    simp only [Forest.mapFacts, t.mapFacts_twice f g, rest.mapFacts_twice f g]
end

mutual
theorem Tree.mapFacts_same : (t : Tree) → t.mapFacts (fun x => x) = t
  | .stop => rfl
  | .step items next => by simp [Tree.mapFacts, next.mapFacts_same]
  | .choice _ _ options => by simp only [Tree.mapFacts, options.mapFacts_same]
  | .event _ _ outcomes => by simp only [Tree.mapFacts, outcomes.mapFacts_same]
theorem Forest.mapFacts_same : (h : Forest) → h.mapFacts (fun x => x) = h
  | .nil => rfl
  | .cons _ _ t rest => by simp only [Forest.mapFacts, t.mapFacts_same, rest.mapFacts_same]
end

/-- Every rate at once. -/
theorem at_eq (p : Plan) (box : List Range) (rates : List Rat) :
    p.at box rates = { p with
      quotes := p.quotes.map fun q => { q with units := unitsAt box rates q.currency q.units }
      tree := p.tree.mapFacts (Fact.at box rates) } := by
  have none_ : ∀ p : Plan, p = { p with
      quotes := p.quotes.map fun q => { q with units := q.units }
      tree := p.tree.mapFacts (Fact.at [] []) } := by
    intro p
    have : Fact.at [] [] = fun x => x := by funext f; cases f <;> rfl
    rw [this, Tree.mapFacts_same]
    simp
  induction box generalizing p rates with
  | nil =>
    have : ∀ f, Fact.at [] rates f = Fact.at [] [] f := by intro f; cases f <;> rfl
    simpa only [Plan.at, unitsAt, funext this] using none_ p
  | cons r box ih =>
    cases rates with
    | nil =>
      have : ∀ f, Fact.at (r :: box) [] f = Fact.at [] [] f := by intro f; cases f <;> rfl
      simpa only [Plan.at, unitsAt, funext this] using none_ p
    | cons x rates =>
      simp only [Plan.at]
      rw [ih]
      cases e : r.rate with
      | exchange c =>
        have loans : ∀ f, Fact.at (r :: box) (x :: rates) f = Fact.at box rates f := by
          intro f; cases f <;> simp [Fact.at, yearlyAt, e]
        simp only [Plan.withRate, List.map_map, funext loans]
        congr 1
        apply List.map_congr_left
        intro q _
        simp only [Function.comp, unitsAt, e, Moving.exchange.injEq]
        by_cases same : q.currency = c
        · rw [ite_eq_left same, ite_eq_left same.symm]
        · rw [ite_eq_right same, ite_eq_right fun h => same h.symm]
      | loan id =>
        simp only [Plan.withRate, Tree.mapFacts_twice]
        congr 1
        · simp [unitsAt, e]
        · congr 1
          funext f
          cases f with
          | loan l =>
            simp only [Fact.withYearly, Fact.at, yearlyAt, e, Moving.loan.injEq]
            by_cases same : l.id = id
            · rw [ite_eq_left same, ite_eq_left same.symm]
            · rw [ite_eq_right same, ite_eq_right fun h => same h.symm]
          | _ => rfl

theorem branches_at (p : Plan) (box : List Range) (rates : List Rat) (τ : Picks) :
    (p.at box rates).branches τ = (p.tree.paths τ).map (p.branchAt box rates) := by
  rw [at_eq]
  simp only [Plan.branches, Tree.paths_mapFacts, List.map_map]
  rfl

/-- What a rate is called decides where it goes, and nothing else about the ranges does. -/
theorem branchAt_from (p : Plan) {ranges box : List Range} (h : From ranges box) (rates : List Rat)
    (q : Path) : p.branchAt ranges rates q = p.branchAt box rates q := by
  have key : ∀ (box ranges : List Range) (rates : List Rat), box.map (·.rate) = ranges.map (·.rate) →
      (∀ c x, unitsAt ranges rates c x = unitsAt box rates c x) ∧
        ∀ id x, yearlyAt ranges rates id x = yearlyAt box rates id x := by
    intro box
    induction box with
    | nil => intro ranges rates h; cases ranges with
      | nil => exact ⟨fun _ _ => rfl, fun _ _ => rfl⟩
      | cons => simp at h
    | cons b box ih => intro ranges rates h; cases ranges with
      | nil => simp at h
      | cons r ranges =>
        simp only [List.map_cons, List.cons.injEq] at h
        cases rates with
        | nil => exact ⟨fun _ _ => rfl, fun _ _ => rfl⟩
        | cons x rates =>
          have ⟨a, b⟩ := ih ranges rates h.2
          simp only [unitsAt, yearlyAt, h.1]
          exact ⟨fun c _ => a c _, fun id _ => b id _⟩
  have ⟨units, yearly⟩ := key box ranges rates h.rates
  have facts : Fact.at ranges rates = Fact.at box rates := by
    funext f; cases f <;> simp [Fact.at, yearly]
  simp only [Plan.branchAt, facts, units]

mutual
/-- Every path that the user can still take is looked at. -/
theorem Tree.mem_openPaths {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (t : Tree) →
    ∀ q ∈ t.paths τ, q ∈ t.openPaths σ
  | .stop, _, m => m
  | .step items next, q, m => by
    simp only [Tree.paths, Tree.openPaths, List.mem_map] at *
    obtain ⟨r, m, rfl⟩ := m
    exact ⟨r, next.mem_openPaths h r m, rfl⟩
  | .choice id _ options, q, m => by
    simp only [Tree.paths, Tree.openPaths] at *
    split
    · rename_i n e
      rw [h id n e] at m
      exact options.mem_openPicked h n q m
    · split
      · rename_i none_
        cases options with
        | nil => exact m
        | cons => simp [Forest.isNil] at none_
      · rename_i some_
        exact options.mem_openAll_picked h (τ id) (by simpa using some_) q m
  | .event _ _ outcomes, q, m => by
    simp only [Tree.paths, Tree.openPaths] at *
    split at m
    · rename_i e; rw [ite_eq_left e]; exact m
    · rename_i e; rw [ite_eq_right e]; exact outcomes.mem_openAll_outcomes h _ q m
theorem Forest.mem_openPicked {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (f : Forest) → (n : Nat) →
    ∀ q ∈ f.picked τ n, q ∈ f.openPicked σ n
  | .nil, _, _, m => m
  | .cons _ _ t rest, n, q, m => by
    simp only [Forest.picked, Forest.openPicked] at *
    split at m
    · rename_i e
      rw [ite_eq_left e]
      obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
      exact List.mem_map.mpr ⟨r, t.mem_openPaths h r m', rfl⟩
    · rename_i e
      rw [ite_eq_right e]
      exact rest.mem_openPicked h _ q m
theorem Forest.mem_openAll_picked {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (f : Forest) →
    (n : Nat) → f.isNil = false → ∀ q ∈ f.picked τ n, q ∈ f.openAll σ none
  | .cons _ _ t rest, n, _, q, m => by
    simp only [Forest.picked, Forest.openAll, List.mem_append] at *
    split at m
    · obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
      exact .inl (List.mem_map.mpr ⟨r, t.mem_openPaths h r m', rfl⟩)
    · rename_i e
      exact .inr (rest.mem_openAll_picked h _ (by
        simp only [not_or, Bool.not_eq_true] at e; exact e.2) q m)
theorem Forest.mem_openAll_outcomes {σ : Settled} {τ : Picks} (h : τ.Extends σ) : (f : Forest) →
    (total : Nat) → ∀ q ∈ f.outcomes τ total, q ∈ f.openAll σ (some total)
  | .nil, _, _, m => m
  | .cons _ _ t rest, total, q, m => by
    simp only [Forest.outcomes, Forest.openAll, List.mem_append] at *
    rcases m with m | m
    · obtain ⟨r, m', rfl⟩ := List.mem_map.mp m
      exact .inl (List.mem_map.mpr ⟨r, t.mem_openPaths h r m', rfl⟩)
    · exact .inr (rest.mem_openAll_outcomes h total q m)
end

/-! ## Check 8 -/

theorem insideAll_iff : (ranges : List Range) → (rates : List Rat) →
    (insideAll ranges rates = true ↔ Inside ranges rates)
  | [], [] => by simp [insideAll, Inside]
  | r :: ranges, x :: rates => by simp [insideAll, Inside, insideAll_iff ranges rates]
  | [], _ :: _ => by simp [insideAll, Inside]
  | _ :: _, [] => by simp [insideAll, Inside]

theorem foldl_min_le : (xs : List PathRange) → (least : Cents) →
    xs.foldl (fun least y => min least y.low.bound) least ≤ least ∧
      ∀ x ∈ xs, xs.foldl (fun least y => min least y.low.bound) least ≤ x.low.bound := by
  intro xs
  induction xs with
  | nil => intro least; exact ⟨Int.le_refl _, by simp⟩
  | cons y ys ih =>
    intro least
    have ⟨a, b⟩ := ih (min least y.low.bound)
    simp only [List.foldl_cons]
    refine ⟨Int.le_trans a (Int.min_le_left _ _), fun x hx => ?_⟩
    rcases List.mem_cons.mp hx with rfl | hx
    · exact Int.le_trans a (Int.min_le_right _ _)
    · exact b x hx

section
variable (p : Plan) (h : p.valid) (ranges : List Range) (valid : ∀ r ∈ ranges, r.valid)
include h valid

omit valid in
theorem sound_all {τ : Picks} {q : Path} (hq : q ∈ p.tree.paths τ) :
    (askRoom p ranges q).Sound ranges ∧ (askRules p p.weeks ranges q).Sound ranges ∧
      (askEnd p ranges q).Sound ranges ∧ (askTop p ranges q).Sound ranges := by
  have days := (Plan.valid_parts h).1
  have sound := Plan.sound h hq
  refine ⟨?_, ?_, ?_, ?_⟩ <;> intro box good rates inside <;> have same := branchAt_from p good rates q
  · exact askRoom_sound p days ranges box good.positive rates inside q sound same
  · exact askRules_sound p p.weeks ranges box good.positive rates inside q same
  · have := (endOf_low p days box good.positive rates inside q sound).1
    simpa only [askEnd, same] using this
  · have := (endOf_low p days box good.positive rates inside q sound).2
    simp only [askTop, same]
    exact Int.neg_le_neg this

/-- **What a range does to one branch.** At every rate in the ranges, final money lies between two
bounds, and each comes with an amount that is really reached, at rates that are shown. When the
bound and that amount are the same, no rate gives less, or more. -/
theorem lookAt_spec (cuts : Nat) (seen : PathRange) {τ : Picks} {q : Path}
    (hq : q ∈ p.tree.paths τ) (look : p.lookAt p.weeks ranges cuts q = seen) :
    (∀ rates, Inside ranges rates → seen.low.bound ≤ (p.branchAt ranges rates q).final ∧
        (p.branchAt ranges rates q).final ≤ -seen.top.bound) ∧
      (Inside ranges seen.low.rates ∧ (p.branchAt ranges seen.low.rates q).final = seen.low.best) ∧
      Inside ranges seen.top.rates ∧ (p.branchAt ranges seen.top.rates q).final = -seen.top.best := by
  subst look
  have ⟨_, _, low, top⟩ := sound_all p h ranges hq
  have quick : ∀ rates, (p.branchAt ranges rates q).finalQuick = (p.branchAt ranges rates q).final :=
    fun rates => Branch.finalQuick_eq _ (Plan.valid_parts h).1
  have ⟨least, reach, inside⟩ := over_spec low valid
    (ranges.map fun r => if r.matters p q then r.high - r.low else 0) none cuts
  have ⟨most, reach', inside'⟩ := over_spec top valid
    (ranges.map fun r => if r.matters p q then r.high - r.low else 0) none cuts
  refine ⟨fun rates h => ⟨?_, ?_⟩, ⟨inside, ?_⟩, inside', ?_⟩
  · rw [← quick]; exact least rates h
  · rw [← quick, ← Int.neg_neg (p.branchAt ranges rates q).finalQuick]
    exact Int.neg_le_neg (most rates h)
  · rw [← quick]; exact reach.symm
  · rw [← quick, ← Int.neg_neg (Branch.finalQuick _)]
    exact congrArg (- ·) reach'.symm

/-- A path about which enough is known: money stays above the floor, every rule holds, and it ends
with at least `least`, at every rate in the ranges. -/
def Clear (least : Cents) (q : Path) : Prop :=
  ∃ sizes enough₁ enough₂ enough₃ cuts,
    0 ≤ ((askRoom p ranges q).over sizes enough₁ ranges cuts).bound ∧
    1 ≤ ((askRules p p.weeks ranges q).over sizes enough₂ ranges cuts).bound ∧
    least ≤ ((askEnd p ranges q).over sizes enough₃ ranges cuts).bound

theorem holds_of_clear (σ : Settled) (least : Cents)
    (all : ∀ q ∈ p.tree.openPaths σ, Clear p ranges least q) :
    ∀ rates, Inside ranges rates → ∀ τ : Picks, τ.Extends σ → Holds (p.at ranges rates) τ least := by
  intro rates inside τ hτ
  have same : ∀ q, (p.branchAt ranges rates q).start = p.start ∧
      (p.branchAt ranges rates q).stop = p.stop := fun _ => ⟨rfl, rfl⟩
  have parts : (p.at ranges rates).start = p.start ∧ (p.at ranges rates).stop = p.stop ∧
      (p.at ranges rates).floor = p.floor ∧ (p.at ranges rates).rules = p.rules := by
    rw [at_eq]; exact ⟨rfl, rfl, rfl, rfl⟩
  have weeks : (p.at ranges rates).weeks = p.weeks := by rw [at_eq]; rfl
  have each : ∀ b ∈ (p.at ranges rates).branches τ, ∃ q, b = p.branchAt ranges rates q ∧
      0 ≤ (askRoom p ranges q).value rates ∧ 1 ≤ (askRules p p.weeks ranges q).value rates ∧
        least ≤ (askEnd p ranges q).value rates := by
    intro b hb
    rw [branches_at] at hb
    obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hb
    have ⟨room, rules, low, _⟩ := sound_all p h ranges hq
    have ⟨_, _, _, _, _, one, two, three⟩ := all q (p.tree.mem_openPaths hτ q hq)
    exact ⟨q, rfl, Int.le_trans one ((over_spec room valid _ _ _).1 rates inside),
      Int.le_trans two ((over_spec rules valid _ _ _).1 rates inside),
      Int.le_trans three ((over_spec low valid _ _ _).1 rates inside)⟩
  refine ⟨?_, ?_, ?_⟩
  · intro b hb d h₁ h₂
    obtain ⟨q, rfl, room, _, _⟩ := each b hb
    rw [parts.1] at h₁
    rw [parts.2.1] at h₂
    rw [parts.2.2.1]
    have := ((p.branchAt ranges rates q).lowest_spec (p.branchAt ranges rates q).run.bank.overdraft).1 d h₁ h₂
    simp only [askRoom, Run.above] at room
    show p.floor ≤ _
    exact Int.le_trans (by arith) this
  · intro b hb
    obtain ⟨q, rfl, _, rules, _⟩ := each b hb
    rw [weeks, parts.2.2.2, ← Branch.breaks_none]
    simp only [askRules] at rules
    split at rules
    · rename_i none_; simpa using none_
    · omega
  · intro b hb
    obtain ⟨q, rfl, _, _, low⟩ := each b hb
    simpa only [askEnd, Branch.finalQuick_eq _ (days_at p ranges rates q (Plan.valid_parts h).1)]
      using low

/-- **Check 8: a yes is right.** At every rate in the ranges, and whatever the user chooses at open
choices, the plan never goes broke, keeps every rule and ends with at least `least`. -/
theorem checkRange_yes (σ : Settled) (least : Cents) (yes : checkRange p ranges σ least = .yes) :
    ∀ rates, Inside ranges rates → ∀ τ : Picks, τ.Extends σ →
      Holds (p.at ranges rates) τ least := by
  refine holds_of_clear p h ranges valid σ least fun q hq => ?_
  simp only [checkRange, rangeAnswer] at yes
  split at yes
  · rename_i all
    simp only [List.all_eq_true, decide_eq_true_eq] at all
    exact ⟨_, _, _, _, _, all _ (List.mem_map.mpr ⟨q, hq, rfl⟩)⟩
  · split at yes <;> cases yes

/-- The quicker way to a yes is right too. Proof files use it. -/
theorem sureWithin_spec (σ : Settled) (least : Cents) (cuts : Nat)
    (yes : sureWithin p ranges σ least cuts) :
    ∀ rates, Inside ranges rates → ∀ τ : Picks, τ.Extends σ →
      Holds (p.at ranges rates) τ least := by
  refine holds_of_clear p h ranges valid σ least fun q hq => ?_
  simp only [sureWithin, List.all_eq_true, Bool.and_eq_true, decide_eq_true_eq] at yes
  have ⟨⟨one, two⟩, three⟩ := yes q hq
  exact ⟨_, _, _, _, _, one, two, three⟩

omit h valid in
/-- The rates lie in the ranges, and there the exact checks say no. -/
theorem failsAt_spec (σ : Settled) (least : Cents) (rates : List Rat)
    (fails : failsAt p ranges σ least rates) :
    Inside ranges rates ∧ ∃ τ : Picks, τ.Extends σ ∧ ¬ Holds (p.at ranges rates) τ least := by
  simp only [failsAt, Bool.and_eq_true, insideAll_iff] at fails
  obtain ⟨⟨inside, there⟩, bad⟩ := fails
  refine ⟨inside, Classical.byContradiction fun none_ => ?_⟩
  have all : ∀ τ : Picks, τ.Extends σ → Holds (p.at ranges rates) τ least := fun τ hτ =>
    Classical.byContradiction fun not_ => none_ ⟨τ, hτ, not_⟩
  have one := (always_iff _ there σ).mpr fun τ hτ => (all τ hτ).1
  have two := (rulesAlways_iff _ there σ).mpr fun τ hτ => (all τ hτ).2.1
  obtain ⟨⟨τ, hτ, b, hb, eq⟩, _⟩ := worstAlways_spec _ there σ
  have three := (all τ hτ).2.2 b hb
  rw [eq] at three
  simp [one, two, three] at bad

omit h valid in
/-- **Check 8: a no is right.** The rates lie in the ranges, and there the plan goes broke, breaks a
rule or ends with less, for some choices that the user can still make. -/
theorem checkRange_no (σ : Settled) (least : Cents) (rates : List Rat)
    (no : checkRange p ranges σ least = .no rates) :
    Inside ranges rates ∧ ∃ τ : Picks, τ.Extends σ ∧ ¬ Holds (p.at ranges rates) τ least := by
  refine failsAt_spec p ranges σ least rates ?_
  simp only [checkRange, rangeAnswer] at no
  split at no
  · cases no
  · split at no
    · rename_i found
      cases no
      exact List.find?_some found
    · cases no

/-- **The worst case of a range.** At every rate in the ranges, and whatever the user chooses at open
choices, every branch ends with at least this. -/
theorem surely_spec (σ : Settled) : ∀ rates, Inside ranges rates → ∀ τ : Picks, τ.Extends σ →
    ∀ b ∈ (p.at ranges rates).branches τ, surely (p.lookAtAll ranges σ) ≤ b.final := by
  intro rates inside τ hτ b hb
  rw [branches_at] at hb
  obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hb
  generalize eq : max 12 (4000 / ((p.tree.openPaths σ).length + 1)) = cuts
  have mem : p.lookAt p.weeks ranges cuts q ∈ p.lookAtAll ranges σ :=
    List.mem_map.mpr ⟨q, p.tree.mem_openPaths hτ q hq, by rw [eq]⟩
  refine Int.le_trans ?_ ((lookAt_spec p h ranges valid cuts _ hq rfl).1 rates inside).1
  revert mem
  generalize p.lookAt p.weeks ranges cuts q = x
  cases p.lookAtAll ranges σ with
  | nil => simp
  | cons y ys =>
    intro mem
    have ⟨a, b⟩ := foldl_min_le ys y.low.bound
    rcases List.mem_cons.mp mem with rfl | mem
    · exact a
    · exact b x mem
end

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Checks.lean -/

section

/-!
# The checks answer what can be proved

Every check of the program is about a sentence of the plan's logic. Whatever the user chooses later is
the same as *proved*, and with the right choices is the same as *the opposite is not proved*.
-/

namespace Rainproof

/-! ## Trees are the closed terms -/

namespace Lative

mutual
theorem close_ofTree {X : Kind → Type} (v : Filling X) : (t : Tree) → (ofTree t).close v = t
  | .stop => rfl
  | .step items next => by
    show Tree.step (items.map fun i => i) ((ofTree next).close v) = _
    rw [close_ofTree v next, List.map_id']
  | .choice id day os => congrArg (Tree.choice id day) (close_ofForest v os)
  | .event id day os => congrArg (Tree.event id day) (close_ofForest v os)
theorem close_ofForest {X : Kind → Type} (v : Filling X) : (os : Forest) → (ofForest os).close v = os
  | .nil => rfl
  | .cons label w t rest => by
    show Forest.cons label w ((ofTree t).close v) ((ofForest rest).close v) = _
    rw [close_ofTree v t, close_ofForest v rest]
end

/-- A tree or a forest of the program, as a term. -/
def ofClosed {X : Kind → Type} : {k : Kind} → Closed k → Part .items X k
  | .tree, t => ofTree t
  | .forest, os => ofForest os

/-- **Trees and closed terms are the same.** In the program's own words, every term without open ends is
the term of exactly one tree. -/
theorem ofClosed_close {X : Kind → Type} (closed : ∀ s, X s → False) (v : Filling X) {k : Kind}
    (t : Part .items X k) : ofClosed (t.close v) = t := by
  induction t using Part.induct with
  | var k x => exact (closed k x).elim
  | stop => rfl
  | step es t ih =>
    show Part.step (es.map fun i => i) (ofClosed (k := .tree) (t.close v)) = _
    rw [ih, List.map_id']
  | choice id day os ih => exact congrArg (Part.choice id day) ih
  | event id day os ih => exact congrArg (Part.event id day) ih
  | nil => rfl
  | cons label w t os iht ihos =>
    show Part.cons label w (ofClosed (k := .tree) (t.close v)) (ofClosed (k := .forest) (os.close v)) = _
    rw [iht, ihos]

end Lative

/-! ## Only the items of a branch matter -/

theorem Plan.along_after (p : Plan) (q : Path) :
    ∀ n, (p.along q.items).after n = (p.branch q).after n
  | 0 => rfl
  | n + 1 => by
    simp only [Branch.after]
    rw [p.along_after q n]
    rfl

theorem Plan.along_lowBalance (p : Plan) (q : Path) (d : Day) :
    (p.along q.items).lowBalance d = (p.branch q).lowBalance d := by
  unfold Branch.lowBalance
  rw [p.along_after q]
  rfl

theorem Plan.along_low (p : Plan) (q : Path) (d : Day) :
    (p.along q.items).low d = (p.branch q).low d := by
  unfold Branch.low
  rw [p.along_lowBalance q]
  rfl

theorem Plan.along_final (p : Plan) (q : Path) : (p.along q.items).final = (p.branch q).final := by
  unfold Branch.final Branch.owed
  rw [p.along_after q]
  rfl

namespace Lative

theorem Claim.holds_along (p : Plan) (q : Path) (c : Claim) :
    c.Holds p (p.along q.items) ↔ c.Holds p (p.branch q) := by
  induction c with
  | neverBroke => simp only [Claim.Holds, p.along_low q]
  | neverOverdrawn => simp only [Claim.Holds, p.along_lowBalance q]
  | endsWith least => simp only [Claim.Holds, p.along_final q]
  | keeps rules => exact Iff.rfl
  | paid id => simp only [Claim.Holds, p.along_low q]; exact Iff.rfl
  | clears id => exact Iff.rfl
  | both a b iha ihb => simp only [Claim.Holds, iha, ihb]

theorem sure_on (p : Plan) (τ : Picks) (c : Claim) :
    Outlook.On p ⟨[], .sure c⟩ (p.tree.paths τ) ↔ ∀ b ∈ p.branches τ, c.Holds p b := by
  rw [Plan.branches, List.forall_mem_map]
  exact forall_congr' fun q => imp_congr Iff.rfl (c.holds_along p q)

theorem risk_on (p : Plan) (τ : Picks) (c : Claim) :
    Outlook.On p ⟨[], .risk c⟩ (p.tree.paths τ) ↔ ∃ b ∈ p.branches τ, ¬ c.Holds p b := by
  rw [Plan.branches, exists_map]
  exact exists_congr fun q => and_congr Iff.rfl (not_congr (c.holds_along p q))

theorem mean_final (p : Plan) (τ : Picks) :
    Amount.mean p .final [] (p.tree.paths τ) = trueAverage p τ := by
  rw [trueAverage, Plan.branches, List.map_map, Amount.mean]
  congr 1
  refine List.map_congr_left fun q _ => ?_
  show q.chance * ((p.along q.items).final : Rat) = _
  rw [p.along_final q]
  rfl

theorem mean_broke (p : Plan) (τ : Picks) :
    Amount.mean p (.fails .neverBroke) [] (p.tree.paths τ) = trueChanceBroke p τ := by
  rw [trueChanceBroke, Plan.branches, Amount.mean]
  induction p.tree.paths τ with
  | nil => rfl
  | cons q qs ih =>
    have broke : Claim.neverBroke.Holds p (p.along ([] ++ q.items)) ↔ ¬ GoesBroke p (p.branch q) := by
      refine (Claim.neverBroke.holds_along p q).trans ?_
      simp only [Claim.Holds, GoesBroke, not_exists, not_and, Int.not_lt]
    simp only [List.map_cons, List.sum_cons, List.filter_cons, Amount.of] at ih ⊢
    by_cases h : GoesBroke p (p.branch q)
    · rw [ite_eq_right (fun h' => broke.mp h' h), ite_eq_left (by simpa using h), Rat.mul_one]
      exact congrArg (q.chance + ·) ih
    · rw [ite_eq_left (broke.mpr h), ite_eq_right (by simpa using h), Rat.mul_zero, Rat.zero_add]
      exact ih

end Lative

open Lative

/-! ## What is proved about a plan -/

/-- **Proved means true whatever the user picks.** -/
theorem Plan.proved_iff {p : Plan} (h : p.tree.Whole) (σ : Settled) (x : Cents) (o : Outlook) :
    p.Proved σ x ⟨.tree, .tree o, p.term⟩ ↔
      ∀ τ : Picks, τ.Extends σ → o.On (p.spend x) (p.tree.paths τ) := by
  have closed : ∀ s, NoEnds s → False := fun _ => nofun
  have same (v : Filling NoEnds) : p.term.close v = p.tree := close_ofTree v p.tree
  constructor
  · intro proved τ hτ
    have := (proved _ (List.mem_singleton.mpr rfl)).sound ⟨τ, hτ, fun s x => (closed s x).elim⟩
      fun _ none_ => (List.not_mem_nil none_).elim
    rwa [same] at this
  · intro true_ φ m
    rw [List.mem_singleton.mp m]
    let v : Filling NoEnds := fun s x => (closed s x).elim
    refine Proves.complete closed v _ _ ?_ fun τ hτ => ?_
    · rw [same]; exact h
    · rw [same]; exact true_ τ hτ

/-- A claim is proved when it holds on every branch, whatever the user picks. -/
theorem Plan.proved_sure {p : Plan} (h : p.tree.Whole) (σ : Settled) (x : Cents) (c : Claim) :
    p.Proved σ x (.sure c p.term) ↔
      ∀ τ : Picks, τ.Extends σ → ∀ b ∈ (p.spend x).branches τ, c.Holds (p.spend x) b :=
  (p.proved_iff h σ x _).trans <| forall_congr' fun τ => imp_congr Iff.rfl (sure_on (p.spend x) τ c)

/-- That a claim may fail is proved when it fails on some branch, whatever the user picks. -/
theorem Plan.proved_risk {p : Plan} (h : p.tree.Whole) (σ : Settled) (x : Cents) (c : Claim) :
    p.Proved σ x (.risk c p.term) ↔
      ∀ τ : Picks, τ.Extends σ → ∃ b ∈ (p.spend x).branches τ, ¬ c.Holds (p.spend x) b :=
  (p.proved_iff h σ x _).trans <| forall_congr' fun τ => imp_congr Iff.rfl (risk_on (p.spend x) τ c)

/-- **With the right choices** is the same as: that the claim may fail is not proved. -/
theorem Plan.not_proved_risk {p : Plan} (h : p.tree.Whole) (σ : Settled) (x : Cents) (c : Claim) :
    ¬ p.Proved σ x (.risk c p.term) ↔
      ∃ τ : Picks, τ.Extends σ ∧ ∀ b ∈ (p.spend x).branches τ, c.Holds (p.spend x) b := by
  rw [p.proved_risk h]
  simp only [Classical.not_forall, not_exists, not_and, Classical.not_not, exists_prop]

/-- **The logic never contradicts itself.** A claim is not proved together with its failure. -/
theorem Plan.consistent {p : Plan} (h : p.tree.Whole) (σ : Settled) (x : Cents) (c : Claim) :
    ¬ (p.Proved σ x (.sure c p.term) ∧ p.Proved σ x (.risk c p.term)) := by
  rintro ⟨yes, no⟩
  obtain ⟨b, m, fails⟩ := (p.proved_risk h σ x c).mp no _ σ.first_extends
  exact fails ((p.proved_sure h σ x c).mp yes _ σ.first_extends b m)

theorem Picks.settled_only (τ : Picks) (P : Picks → Prop) :
    (∀ ρ : Picks, ρ.Extends τ.settled → P ρ) ↔ P τ :=
  ⟨fun all => all τ fun _ _ => Option.some.inj, fun one ρ h => (funext fun id => h id _ rfl : ρ = τ) ▸ one⟩

/-- **When every choice is made, everything is decided.** Either the claim is proved, or its failure. -/
theorem Plan.decided {p : Plan} (h : p.tree.Whole) (τ : Picks) (x : Cents) (c : Claim) :
    p.Proved τ.settled x (.sure c p.term) ∨ p.Proved τ.settled x (.risk c p.term) := by
  rw [p.proved_sure h, p.proved_risk h, τ.settled_only, τ.settled_only]
  by_cases all : ∀ b ∈ (p.spend x).branches τ, c.Holds (p.spend x) b
  · exact .inl all
  · simp only [Classical.not_forall] at all
    obtain ⟨b, m, no⟩ := all
    exact .inr ⟨b, m, no⟩

/-! ## The checks -/

/-- What can be spent today so that a claim is proved, and so that its failure is not, when the claim
holds for every amount up to `most τ` and no other. -/
theorem spend_proved {p : Plan} (h : p.valid) (σ : Settled) (c : Claim) {most : Picks → Cents}
    {all right : Cents}
    (upTo : ∀ τ x, (∀ b ∈ (p.spend x).branches τ, c.Holds (p.spend x) b) ↔ x ≤ most τ)
    (least : (∀ τ : Picks, τ.Extends σ → all ≤ most τ) ∧
      ∀ x, (∀ τ : Picks, τ.Extends σ → x ≤ most τ) → x ≤ all)
    (greatest : (∃ τ : Picks, τ.Extends σ ∧ right ≤ most τ) ∧
      ∀ x, (∃ τ : Picks, τ.Extends σ ∧ x ≤ most τ) → x ≤ right) (x : Cents) :
    (x ≤ all ↔ p.Proved σ x (.sure c p.term)) ∧ (x ≤ right ↔ ¬ p.Proved σ x (.risk c p.term)) := by
  rw [p.proved_sure (Plan.whole h), p.not_proved_risk (Plan.whole h)]
  simp only [upTo]
  refine ⟨⟨fun le τ hτ => Int.le_trans le (least.1 τ hτ), least.2 x⟩, fun le => ?_, greatest.2 x⟩
  obtain ⟨τ, hτ, own⟩ := greatest.1
  exact ⟨τ, hτ, Int.le_trans le own⟩

theorem neverBroke_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    (x ≤ safeAlways p σ ↔ p.Proved σ x (.sure .neverBroke p.term)) ∧
      (x ≤ safeRight p σ ↔ ¬ p.Proved σ x (.risk .neverBroke p.term)) := by
  have upTo := fun τ => neverBroke_spend p h τ
  have least := safeAlways_spec p h σ
  have greatest := safeRight_spec p h σ
  simp only [upTo] at least greatest
  exact spend_proved h σ .neverBroke upTo least greatest x

theorem neverOverdrawn_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    (x ≤ safeOwnAlways p σ ↔ p.Proved σ x (.sure .neverOverdrawn p.term)) ∧
      (x ≤ safeOwnRight p σ ↔ ¬ p.Proved σ x (.risk .neverOverdrawn p.term)) := by
  have upTo := fun τ => neverOverdrawn_spend p h τ
  have least := safeOwnAlways_spec p h σ
  have greatest := safeOwnRight_spec p h σ
  simp only [upTo] at least greatest
  exact spend_proved h σ .neverOverdrawn upTo least greatest x

/-- **Checks 1 and 2, whatever the user chooses later.** That the plan never goes broke is proved after
spending exactly the amounts up to the one that the program shows. -/
theorem safeAlways_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    x ≤ safeAlways p σ ↔ p.Proved σ x (.sure .neverBroke p.term) := (neverBroke_proved p h σ x).1

/-- **Checks 1 and 2, with the right choices.** -/
theorem safeRight_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    x ≤ safeRight p σ ↔ ¬ p.Proved σ x (.risk .neverBroke p.term) := (neverBroke_proved p h σ x).2

/-- **The same without the overdraft,** whatever the user chooses later. -/
theorem safeOwnAlways_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    x ≤ safeOwnAlways p σ ↔ p.Proved σ x (.sure .neverOverdrawn p.term) :=
  (neverOverdrawn_proved p h σ x).1

/-- **The same without the overdraft,** with the right choices. -/
theorem safeOwnRight_proved (p : Plan) (h : p.valid) (σ : Settled) (x : Cents) :
    x ≤ safeOwnRight p σ ↔ ¬ p.Proved σ x (.risk .neverOverdrawn p.term) :=
  (neverOverdrawn_proved p h σ x).2

/-- **Check 1** says yes when "never broke" is proved, whatever the user chooses later. -/
theorem always_proved (p : Plan) (h : p.valid) (σ : Settled) :
    always p σ = true ↔ p.Proved σ 0 (.sure .neverBroke p.term) := by
  rw [p.proved_sure (Plan.whole h), spend_zero]
  exact always_iff p h σ

/-- **Check 1** says yes when "it may go broke" is not proved, with the right choices. -/
theorem withRightChoices_proved (p : Plan) (h : p.valid) (σ : Settled) :
    withRightChoices p σ = true ↔ ¬ p.Proved σ 0 (.risk .neverBroke p.term) := by
  rw [p.not_proved_risk (Plan.whole h), spend_zero]
  exact withRightChoices_iff p h σ

/-- **Check 3, whatever the user chooses later.** -/
theorem worstAlways_proved (p : Plan) (h : p.valid) (σ : Settled) (least : Cents) :
    least ≤ worstAlways p σ ↔ p.Proved σ 0 (.sure (.endsWith least) p.term) := by
  rw [p.proved_sure (Plan.whole h), spend_zero]
  have ⟨⟨τ, hτ, b, m, reach⟩, all⟩ := worstAlways_spec p h σ
  exact ⟨fun le ρ hρ c hc => Int.le_trans le (all ρ hρ c hc), fun every => reach ▸ every τ hτ b m⟩

/-- **Check 3, with the right choices.** -/
theorem worstRight_proved (p : Plan) (h : p.valid) (σ : Settled) (least : Cents) :
    least ≤ worstRight p σ ↔ ¬ p.Proved σ 0 (.risk (.endsWith least) p.term) := by
  rw [p.not_proved_risk (Plan.whole h), spend_zero]
  have ⟨⟨τ, hτ, own⟩, all⟩ := worstRight_spec p h σ
  refine ⟨fun le => ⟨τ, hτ, fun b m => Int.le_trans le (own b m)⟩, fun ⟨ρ, hρ, every⟩ => ?_⟩
  obtain ⟨b, m, le⟩ := all ρ hρ
  exact Int.le_trans (every b m) le

/-- **Check 7, whatever the user chooses later.** -/
theorem rulesAlways_proved (p : Plan) (h : p.valid) (σ : Settled) :
    rulesAlways p σ = true ↔ p.Proved σ 0 (.sure (.keeps p.rules) p.term) := by
  rw [p.proved_sure (Plan.whole h), spend_zero]
  exact rulesAlways_iff p h σ

/-- **Check 7, with the right choices.** -/
theorem rulesRight_proved (p : Plan) (h : p.valid) (σ : Settled) :
    rulesRight p σ = true ↔ ¬ p.Proved σ 0 (.risk (.keeps p.rules) p.term) := by
  rw [p.not_proved_risk (Plan.whole h), spend_zero]
  exact rulesRight_iff p h σ

/-! ### When every choice is made -/

/-- **Check 4.** The chance of going broke is proved to lie between two numbers exactly when the
chance that the program shows does. -/
theorem chanceBroke_proved (p : Plan) (h : p.valid) (τ : Picks) (low high : Rat) :
    p.Proved τ.settled 0 (.average (.fails .neverBroke) low high p.term) ↔
      low ≤ chanceBroke p τ ∧ chanceBroke p τ ≤ high := by
  rw [Sentence.average, p.proved_iff (Plan.whole h), τ.settled_only, spend_zero, chanceBroke_eq,
    ← mean_broke]
  exact Iff.rfl

/-- **Check 5.** -/
theorem average_proved (p : Plan) (h : p.valid) (τ : Picks) (low high : Rat) :
    p.Proved τ.settled 0 (.average .final low high p.term) ↔
      low ≤ average p τ ∧ average p τ ≤ high := by
  rw [Sentence.average, p.proved_iff (Plan.whole h), τ.settled_only, spend_zero, average_eq p h,
    ← mean_final]
  exact Iff.rfl

/-- **Check 6, first part.** -/
theorem paidInPlan_proved (p : Plan) (h : p.valid) (τ : Picks) (id : Nat) :
    paidInPlan p τ id = true ↔ p.Proved τ.settled 0 (.sure (.paid id) p.term) := by
  rw [p.proved_sure (Plan.whole h), τ.settled_only, spend_zero]
  exact paidInPlan_iff p τ id

/-- **Check 6, second part.** -/
theorem clears_proved (p : Plan) (h : p.valid) (τ : Picks) (id : Nat) :
    clears p τ id = true ↔ p.Proved τ.settled 0 (.sure (.clears id) p.term) := by
  rw [p.proved_sure (Plan.whole h), τ.settled_only, spend_zero]
  exact clears_iff p τ id

/-! ### Any rate in the range, and the best plan -/

mutual
theorem Tree.mapFacts_choices (f : Fact → Fact) : (t : Tree) → (t.mapFacts f).choices = t.choices
  | .stop => rfl
  | .step _ next => next.mapFacts_choices f
  | .choice id _ os => congrArg (id :: ·) (os.mapFacts_choices f)
  | .event _ _ os => os.mapFacts_choices f
theorem Forest.mapFacts_choices (f : Fact → Fact) : (os : Forest) →
    (os.mapFacts f).choices = os.choices
  | .nil => rfl
  | .cons _ _ t rest => by
    rw [Forest.mapFacts, Forest.choices, Forest.choices, t.mapFacts_choices f, rest.mapFacts_choices f]
end

theorem Forest.mapFacts_isNil (f : Fact → Fact) (os : Forest) : (os.mapFacts f).isNil = os.isNil := by
  cases os <;> rfl

mutual
theorem Tree.Whole.mapFacts (f : Fact → Fact) : {t : Tree} → t.Whole → (t.mapFacts f).Whole
  | .stop, _ => trivial
  | .step _ next, h => Tree.Whole.mapFacts f (t := next) h
  | .choice _ _ os, h => ⟨os.mapFacts_isNil f ▸ h.1, os.mapFacts_choices f ▸ h.2.1, h.2.2.mapFacts f⟩
  | .event _ _ os, h => ⟨os.mapFacts_isNil f ▸ h.1, h.2.mapFacts f⟩
theorem Forest.Whole.mapFacts (f : Fact → Fact) : {os : Forest} → os.Whole → (os.mapFacts f).Whole
  | .nil, _ => trivial
  | .cons _ _ t rest, h => ⟨h.1, t.mapFacts_choices f ▸ rest.mapFacts_choices f ▸ h.2.1,
    h.2.2.1.mapFacts f, h.2.2.2.mapFacts f⟩
end

theorem Plan.at_whole : (ranges : List Range) → (rates : List Rat) → {p : Plan} → p.tree.Whole →
    (p.at ranges rates).tree.Whole
  | r :: ranges, x :: rates, p, h => by
    refine Plan.at_whole ranges rates ?_
    cases r.rate with
    | exchange => exact h
    | loan _ => exact h.mapFacts _
  | [], _, _, h => h
  | _ :: _, [], _, h => h

theorem holds_proved {p : Plan} (h : p.tree.Whole) (σ : Settled) (least : Cents) :
    p.Proved σ 0 (.sure (p.good least) p.term) ↔ ∀ τ : Picks, τ.Extends σ → Holds p τ least := by
  rw [p.proved_sure h, spend_zero]
  refine forall_congr' fun τ => imp_congr Iff.rfl ⟨fun all => ⟨fun b m => (all b m).1,
    fun b m => (all b m).2.1, fun b m => (all b m).2.2⟩, fun ⟨a, b, c⟩ d m => ⟨a d m, b d m, c d m⟩⟩

/-- **Check 8: a yes is a proof at every rate.** -/
theorem checkRange_yes_proved (p : Plan) (h : p.valid) (ranges : List Range)
    (valid : ∀ r ∈ ranges, r.valid) (σ : Settled) (least : Cents)
    (yes : checkRange p ranges σ least = .yes) (rates : List Rat) (inside : Inside ranges rates) :
    (p.at ranges rates).Proved σ 0
      (.sure ((p.at ranges rates).good least) (p.at ranges rates).term) :=
  (holds_proved (Plan.at_whole ranges rates (Plan.whole h)) σ least).mpr
    (checkRange_yes p h ranges valid σ least yes rates inside)

/-- **Check 8: a no shows rates at which there is no proof.** -/
theorem checkRange_no_proved (p : Plan) (h : p.valid) (ranges : List Range) (σ : Settled)
    (least : Cents) (rates : List Rat) (no : checkRange p ranges σ least = .no rates) :
    Inside ranges rates ∧ ¬ (p.at ranges rates).Proved σ 0
      (.sure ((p.at ranges rates).good least) (p.at ranges rates).term) := by
  have ⟨inside, τ, hτ, fails⟩ := checkRange_no p ranges σ least rates no
  exact ⟨inside, fun proved => fails
    ((holds_proved (Plan.at_whole ranges rates (Plan.whole h)) σ least).mp proved τ hτ)⟩

/-- **Check 9** finds no plan exactly when it is proved that every choice breaks what the goal asks. -/
theorem bestNone_proved (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled) :
    best g p wishes σ = none ↔ p.Proved σ 0 (.risk (g.claim p) p.term) := by
  have allowed (τ : Picks) : (∀ b ∈ p.branches τ, (g.claim p).Holds p b) ↔ g.Allowed p τ := by
    cases g with
    | richest | freest =>
      exact ⟨fun all => ⟨fun b m => (all b m).2, fun b m => (all b m).1⟩,
        fun ⟨a, c⟩ b m => ⟨c b m, a b m⟩⟩
    | leastRisk | safest => exact ⟨fun all => ⟨all, trivial⟩, fun all => all.1⟩
  constructor
  · intro none_
    rw [p.proved_risk (Plan.whole h), spend_zero]
    intro τ hτ
    have no := mt (allowed τ).mp (best_none g p h wishes σ none_ τ hτ)
    simp only [Classical.not_forall] at no
    obtain ⟨b, m, no⟩ := no
    exact ⟨b, m, no⟩
  · intro proved
    cases found : best g p wishes σ with
    | none => rfl
    | some τ =>
      have ⟨hτ, yes, _⟩ := best_some g p h wishes σ τ found
      rw [p.proved_risk (Plan.whole h), spend_zero] at proved
      obtain ⟨b, m, no⟩ := proved τ hτ
      exact absurd ((allowed τ).mpr yes b m) no

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Lative/Parts.lean -/

section

/-!
# Plans that several people make

A plan with open ends is made by several people: one writes the plan, and others say what happens at its
open ends, each in their own words. Before they do, the plan already says what they must promise. A claim
about the whole plan comes down to one sentence for each way through it: after what has happened on that
way, the claim is sure at the place where the way ends.

P. Eklund and J. Kortelainen call this a *supersystem of systems* (*Two approaches to System-of-Systems from
Lative Logic point of view*, Procedia Computer Science 119, 2017): what one system knows reaches another when
terms take the place of its variables.
-/

namespace Rainproof.Lative

variable {V : Vocabulary} {X : Kind → Type}

/-- One way through a part: what happens, and the open end where it stops, or `none` if the plan ends
there. -/
structure Way (X : Kind → Type) where
  items : List Item
  ends : Option (X .tree)

/-- The ways through a tree, or through each of the options or outcomes of a forest. -/
abbrev Ways (X : Kind → Type) : Kind → Type
  | .tree => List (Way X)
  | .forest => List (List (Way X))

/-- The entry with this number. As in `Forest.option`, a number that is too large means the last. -/
def pick {A : Type} : List A → Nat → Option A
  | [], _ => none
  | a :: l, n => if n = 0 ∨ l.isEmpty then some a else pick l (n - 1)

/-- The ways that the user can still take, as another thing that terms stand for. -/
def Vocabulary.ways (V : Vocabulary) (X : Kind → Type) (σ : Settled) : Algebra V.signature (Ways X) where
  op
    | .stop, _ => [⟨[], none⟩]
    | .step es, ts => (ts 0).map fun w => { w with items := es.map V.read ++ w.items }
    | .choice id _, ts => match σ id with
      | some n => (pick (ts 0) n).getD []
      | none => (ts 0).flatten
    | .event _ _, ts => (ts 0).flatten
    | .nil, _ => []
    | .cons _ _, ts => ts 0 :: ts 1

/-- At an open end there is one way, on which nothing has happened yet. -/
def openWays (X : Kind → Type) : ∀ k, X k → Ways X k
  | .tree, x => [⟨[], some x⟩]
  | .forest, _ => []

/-- The ways through a part that the user can still take. -/
def Part.ways (σ : Settled) {k : Kind} (t : Part V X k) : Ways X k := t.eval (V.ways X σ) (openWays X)

/-- **What must be promised** at the ends of a part, so that the claim holds in all of it. -/
def Part.needs (σ : Settled) (c : Claim) (t : Part V X .tree) : List (Sentence (Part V X)) :=
  (t.ways σ).map fun w => ⟨.tree, .tree ⟨w.items, .sure c⟩, w.ends.elim .stop .var⟩

/-- A promise about an open end. -/
def Sentence.IsPromise (φ : Sentence (Part V X)) : Prop :=
  ∃ (o : Outlook) (x : X .tree), φ = ⟨.tree, .tree o, .var x⟩

/-- Nothing more happens at any open end. -/
def blank (X : Kind → Type) : Filling X
  | .tree, _ => .stop
  | .forest, _ => .nil

end Rainproof.Lative

end

/- ========================================================================== -/
/- Rainproof/Lative/Views.lean -/

section

/-!
# Views of a plan

What the user can tell apart is a matter of words, so it belongs to the signatures. A *view* of a plan has the
words in which the plan is written, and what the user has settled for each look of a choice. A map of views
translates the words and gives each choice a new look. If two choices get one look, the user can no longer
tell them apart.

Terms and sentences are those of `Rainproof/Lative/Plan.lean` and `Rainproof/Lative/Claim.lean`. A model says
what the user picks for each look, and along a map of views it goes backwards: what is picked for each new look
says what is picked for each old one. This is why alike choices get the same pick.
-/

namespace Rainproof

mutual
/-- Every choice and every event has something to pick from, and every weight is positive. This asks for less
than `Tree.Whole`: choices may look alike. -/
def Tree.Full : Tree → Prop
  | .stop => True
  | .step _ next => next.Full
  | .choice _ _ options => options.isNil = false ∧ options.Full
  | .event _ _ outcomes => outcomes.isNil = false ∧ outcomes.Full
def Forest.Full : Forest → Prop
  | .nil => True
  | .cons _ w t rest => 0 < w ∧ t.Full ∧ rest.Full
end

namespace Lative

/-! ## Signatures -/

/-- The words in which a plan is written, and what the user has settled to pick for each look. -/
structure View where
  words : Vocabulary
  settled : Settled

/-- From one view to another. Words are translated, looks become other looks, and what is settled stays
settled. Choices that looked different may now look alike, and never the other way round. -/
structure View.Map (A B : View) where
  words : A.words.Map B.words
  looks : Looks
  keeps : ∀ c n, A.settled c = some n → B.settled (looks c) = some n

abbrev Views : Category.{1, 0} where
  Ob := View
  Hom := View.Map
  id A := ⟨Vocabularies.id A.words, fun c => c, fun _ _ h => h⟩
  comp g f := ⟨Vocabularies.comp g.words f.words, fun c => g.looks (f.looks c),
    fun c n h => g.keeps _ n (f.keeps c n h)⟩
  id_comp _ := rfl
  comp_id _ := rfl
  assoc _ _ _ := rfl

variable {V W : Vocabulary} {X Y : Kind → Type}

/-- Translates the words of an operator, and gives a choice its new look. -/
def Operator.seen (f : V.Map W) (looks : Looks) {n : Nat} {args : Fin n → Kind} {k : Kind} :
    Operator V n args k → Operator W n args k
  | .stop => .stop
  | .step es => .step (es.map f.entry)
  | .choice c day => .choice (looks c) day
  | .event id day => .event id day
  | .nil => .nil
  | .cons label w => .cons label w

def Vocabulary.Map.seen (f : V.Map W) (looks : Looks) : V.signature.Map W.signature :=
  ⟨Operator.seen f looks⟩

/-- A view gives the signature of its words, and a map of views gives a map of signatures. -/
def Seen : Functor Views (Signatures Kind) where
  obj A := A.words.signature
  map f := f.words.seen f.looks
  map_id A := congrArg Signature.Map.mk <| by
    funext n args k o
    cases o <;> simp [Operator.seen]
  map_comp g f := congrArg Signature.Map.mk <| by
    funext n args k o
    cases o <;> simp [Operator.seen, Vocabulary.Map.seen, Function.comp_def]

/-- What can be written about plans in which choices may look alike. Only the signatures are new. -/
def alikeSyntax : Syntax where
  Sign := Views
  C := Families Kind
  Θ := (Terms Kind).comp Seen
  Sen := Sentences.comp (Over.all (Families Kind))
  Φ := lists

/-- Where something is said: from which view, and with which open ends. -/
abbrev AlikeContext : Type 1 := Context alikeSyntax.Θ

/-! ## Terms and sentences -/

namespace Part

/-- Puts parts in the place of the open ends, translates the words and gives each choice its new look. -/
def seen (f : V.Map W) (looks : Looks) (k : ∀ s, X s → Part W Y s) {s : Kind} (t : Part V X s) :
    Part W Y s := t.subst (f.seen looks) k

section

variable (f : V.Map W) (looks : Looks) (k : ∀ s, X s → Part W Y s)

theorem seen_stop : seen f looks k (stop : Part V X .tree) = stop :=
  congrArg (Term.app _) (funext nofun)

theorem seen_nil : seen f looks k (nil : Part V X .forest) = nil := congrArg (Term.app _) (funext nofun)

theorem seen_cons (label : String) (w : Nat) (t : Part V X .tree) (os : Part V X .forest) :
    seen f looks k (cons label w t os) = cons label w (seen f looks k t) (seen f looks k os) :=
  congrArg (Term.app _) (funext fun | 0 => rfl | 1 => rfl)

end

end Part

/-- What a sentence becomes along a map of contexts. -/
def Sentence.seen {a b : AlikeContext} (f : a.Map b) :
    Sentence (Part a.sign.words a.vars) → Sentence (Part b.sign.words b.vars) :=
  Sentence.map fun _ => Part.seen f.sign.words f.sign.looks f.vars

theorem alike_translate {a b : AlikeContext} (f : a.Map b)
    (Γ : List (Sentence (Part a.sign.words a.vars))) :
    alikeSyntax.translate f Γ = Γ.map (Sentence.seen f) := by
  refine congrArg (List.map · Γ) (funext fun φ => congrArg (Sentence.mk φ.kind φ.says) ?_)
  exact Term.subst_subst (.id _) f.vars (Vocabulary.Map.seen f.sign.words f.sign.looks) (fun _ => .var)
    φ.term

/-- A closed term is full when its tree or its forest is. -/
abbrev Full : {k : Kind} → Closed k → Prop
  | .tree, t => Tree.Full t
  | .forest, os => Forest.Full os

/-! ## Models -/

/-- The number of every choice in a tree or a forest. -/
def choices : {k : Kind} → Closed k → List Nat
  | .tree, t => Tree.choices t
  | .forest, os => Forest.choices os

/-- A tree or a forest in which nothing is left to pick. -/
def Decided (k : Kind) : Type := { c : Closed k // choices c = [] }

theorem option_choices : (os : Forest) → os.choices = [] → (n : Nat) →
    ((os.option n).getD .stop).choices = []
  | .nil, _, _ => rfl
  | .cons _ _ t rest, h, n => by
    have ⟨ht, hrest⟩ := List.append_eq_nil_iff.mp (show t.choices ++ rest.choices = [] from h)
    rw [Forest.option]
    split
    · exact ht
    · exact option_choices rest hrest (n - 1)

/-- What the operators of a plan do when it is clear what the user picks for each look. A choice becomes the
option that is picked. As everywhere, a number that is too large means the last one. -/
def Vocabulary.decided (V : Vocabulary) (ρ : Picks) : Algebra V.signature Decided where
  op
    | .stop, _ => ⟨Tree.stop, rfl⟩
    | .step es, ts => ⟨Tree.step (es.map V.read) (ts 0).1, (ts 0).2⟩
    | .choice c _, ts => ⟨(Forest.option (ts 0).1 (ρ c)).getD .stop, option_choices _ (ts 0).2 _⟩
    | .event id day, ts => ⟨Tree.event id day (ts 0).1, (ts 0).2⟩
    | .nil, _ => ⟨Forest.nil, rfl⟩
    | .cons label w, ts => ⟨Forest.cons label w (ts 0).1 (ts 1).1,
        List.append_eq_nil_iff.mpr ⟨(ts 0).2, (ts 1).2⟩⟩

/-- **Alike choices get the same pick.** To give the choices new looks and then pick for each of these is to
pick, at each choice, what is picked for its new look. -/
theorem Vocabulary.decided_seen (f : V.Map W) (looks : Looks) (ρ : Picks) :
    (W.decided ρ).along (f.seen looks) = V.decided (ρ.seeing looks) :=
  congrArg Algebra.mk <| by
    funext n args s o ts
    cases o with
    | step es =>
      refine Subtype.ext ?_
      show Tree.step ((es.map f.entry).map W.read) _ = Tree.step (es.map V.read) _
      rw [List.map_map, show W.read ∘ f.entry = V.read from funext f.reads]
    | _ => rfl

/-- What cannot be known from a view: what the user picks for each look, and how the plan goes on at every
open end. There too, nothing is left to pick. -/
structure View.Model (A : View) (X : Kind → Type) where
  picks : Picks
  keeps : picks.Extends A.settled
  ends : ∀ s, X s → Decided s

/-- What a part stands for in a model. -/
def View.Model.of {A : View} (M : A.Model X) {s : Kind} (t : Part A.words X s) : Decided s :=
  t.eval (A.words.decided M.picks) M.ends

/-- A model for one view is also one for every view that a map leads from to there. -/
def View.Model.along {a b : AlikeContext} (f : a.Map b) (M : b.sign.Model b.vars) :
    a.sign.Model a.vars :=
  ⟨M.picks.seeing f.sign.looks, fun c n h => M.keeps _ n (f.sign.keeps c n h),
    fun s x => M.of (f.vars s x)⟩

theorem View.Model.of_seen {a b : AlikeContext} (f : a.Map b) (M : b.sign.Model b.vars) {s : Kind}
    (t : Part a.sign.words a.vars s) :
    M.of (t.seen f.sign.words f.sign.looks f.vars) = (M.along f).of t :=
  (Term.eval_subst (b.sign.words.decided M.picks) M.ends _ f.vars t).trans
    (congrArg (Term.eval · _ t) (Vocabulary.decided_seen f.sign.words f.sign.looks M.picks))

/-- The sentence is true in the model. Nothing is left to pick, so it does not matter which picks are given
to `Says.True`. -/
def Sentence.TrueIn (p : Plan) {A : View} (M : A.Model X) (φ : Sentence (Part A.words X)) : Prop :=
  φ.says.True p (fun _ => 0) (M.of φ.term).1

theorem Sentence.trueIn_seen (p : Plan) {a b : AlikeContext} (f : a.Map b) (M : b.sign.Model b.vars)
    (φ : Sentence (Part a.sign.words a.vars)) : (φ.seen f).TrueIn p M ↔ φ.TrueIn p (M.along f) :=
  iff_of_eq (congrArg (fun c : Decided φ.kind => φ.says.True p (fun _ => 0) c.1) (M.of_seen f φ.term))

/-- Every sentence of `Γ` is true in the model. -/
def View.Model.Satisfies (p : Plan) {A : View} (M : A.Model X) (Γ : List (Sentence (Part A.words X))) :
    Prop := ∀ φ ∈ Γ, φ.TrueIn p M

/-- **What it means not to know.** A sentence about the plan as the user sees it is true when it is true of
the plan itself, for a user who picks for each choice what they pick for its look. -/
theorem View.Model.satisfies_seen (p : Plan) {a b : AlikeContext} (f : a.Map b)
    (M : b.sign.Model b.vars) (Γ : List (Sentence (Part a.sign.words a.vars))) :
    M.Satisfies p (Γ.map (Sentence.seen f)) ↔ (M.along f).Satisfies p Γ := by
  simp only [View.Model.Satisfies, List.forall_mem_map, Sentence.trueIn_seen]

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Lative/Alike.lean -/

section

/-!
# The logic of choices that look alike

`p.alike` is the logic of the plan `p` for users who may not be able to tell all choices apart. Its signatures
are the views of `Rainproof/Lative/Views.lean`.

The rules of proof are those of `Rainproof/Lative/Rules.lean` and one more. To prove something for a user who
may see the look `c`, take the cases that they pick 0 there, that they pick 1, and so on. In each case the pick
is settled, so it counts at every choice with that look. Without this rule, each choice would be judged by
itself, as if the user could tell it from the others.

The laws of a lative logic then say two things about not knowing:

* the satisfaction condition says what it means: what is true of the plan as the user sees it is what is true of
  the plan itself, if alike choices get the same pick;
* the law that proofs survive translation says that a proof is still one for a user who sees less.
-/

namespace Rainproof

namespace Lative

variable {p : Plan} {V W : Vocabulary} {X Y : Kind → Type}

/-! ## The rules -/

/-- `Derives p Γ σ φ` says that `φ` is proved from `Γ` for a user who has settled `σ`, and who picks the same
at two choices with one look. -/
inductive Derives (p : Plan) (Γ : List (Sentence (Part V X))) : Settled → Sentence (Part V X) → Prop
  /-- What is given is proved. -/
  | given {σ : Settled} {φ : Sentence (Part V X)} : φ ∈ Γ → Derives p Γ σ φ
  /-- The rules of a plan may be used on what is proved. They need not use every pick that is settled. -/
  | rules {σ σ' : Settled} {Δ : List (Sentence (Part V X))} {φ : Sentence (Part V X)} :
      (∀ ψ ∈ Δ, Derives p Γ σ ψ) → σ'.Within σ → Proves p σ' Δ φ.says φ.term → Derives p Γ σ φ
  /-- **By cases.** What is proved for each number that the user may pick for the look `c` is proved. -/
  | cases {σ : Settled} {φ : Sentence (Part V X)} (c : Nat) :
      σ c = none → (∀ n, Derives p Γ (σ.also c n) φ) → Derives p Γ σ φ

namespace Derives

variable {Γ Δ : List (Sentence (Part V X))} {σ : Settled}

/-- One use of a rule. -/
theorem rule {k : Kind} {r : Says k} {t : Part V X k} (h : ∀ ψ ∈ Δ, Derives p Γ σ ψ)
    (d : Proves p σ Δ r t) : Derives p Γ σ ⟨k, r, t⟩ := .rules h (fun _ _ h => h) d

theorem one {ψ : Sentence (Part V X)} {k : Kind} {r : Says k} {t : Part V X k} (h : Derives p Γ σ ψ)
    (d : Proves p σ [ψ] r t) : Derives p Γ σ ⟨k, r, t⟩ :=
  rule (fun _ m => List.mem_singleton.mp m ▸ h) d

theorem both {ψ χ : Sentence (Part V X)} (h : Derives p Γ σ ψ) (h' : Derives p Γ σ χ) :
    ∀ φ ∈ [ψ, χ], Derives p Γ σ φ :=
  List.forall_mem_cons.mpr ⟨h, fun _ m => List.mem_singleton.mp m ▸ h'⟩

/-! ## What every calculus must allow -/

/-- What is proved stays proved when the user settles more. -/
theorem later {φ : Sentence (Part V X)} (d : Derives p Γ σ φ) :
    ∀ {σ' : Settled}, σ.Within σ' → Derives p Γ σ' φ := by
  induction d with
  | given m => exact fun _ => .given m
  | rules _ sub d ih => exact fun w => .rules (fun ψ m => ih ψ m w) (fun c n h => w c n (sub c n h)) d
  | @cases σ φ c _ _ ih =>
    intro σ' w
    cases e : σ' c with
    | some n =>
      refine ih n fun i m h => ?_
      by_cases same : i = c
      · rw [Settled.also, ite_eq_left same] at h
        rw [same, e, h]
      · rw [Settled.also, ite_eq_right same] at h
        exact w i m h
    | none =>
      refine .cases c e fun n => ih n fun i m h => ?_
      by_cases same : i = c
      · rw [Settled.also, ite_eq_left same] at h ⊢
        exact h
      · rw [Settled.also, ite_eq_right same] at h ⊢
        exact w i m h

/-- What is proved may be used as if it were given. -/
theorem cut {φ : Sentence (Part V X)} (d : Derives p Γ σ φ) :
    (∀ ψ ∈ Γ, Derives p Δ σ ψ) → Derives p Δ σ φ := by
  induction d with
  | given m => exact fun h => h _ m
  | rules _ sub d ih => exact fun h => .rules (fun ψ m => ih ψ m h) sub d
  | cases c none_ _ ih =>
    exact fun h => .cases c none_ fun n => ih n fun ψ m => (h ψ m).later (Settled.within_also none_ n)

/-- Each rule of a plan can also be used where choices have new looks. -/
theorem _root_.Rainproof.Lative.Proves.seen (f : V.Map W) (looks : Looks) (k : ∀ s, X s → Part W Y s)
    {Γ' : List (Sentence (Part W Y))} {σ σ' : Settled}
    (keeps : ∀ c n, σ c = some n → σ' (looks c) = some n)
    (known : ∀ ψ ∈ Γ, Derives p Γ' σ' (ψ.map fun _ => Part.seen f looks k))
    {s : Kind} {r : Says s} {t : Part V X s} (d : Proves p σ Γ r t) :
    Derives p Γ' σ' ⟨s, r, t.seen f looks k⟩ := by
  have first {ψ : Sentence (Part W Y)} {Δ : List (Sentence (Part W Y))} : ψ ∈ ψ :: Δ := List.mem_cons_self
  have second {ψ χ : Sentence (Part W Y)} : χ ∈ [ψ, χ] := List.mem_cons_of_mem _ List.mem_cons_self
  induction d with
  | given m => exact known _ m
  | stop on => rw [Part.seen_stop]; exact rule (Δ := []) nofun (.stop on)
  | @step o es t _ ih =>
    refine one ih (.step ?_)
    rw [List.map_map, show W.read ∘ f.entry = V.read from funext f.reads]
    exact .given first
  | settled e _ ih => exact one ih (.settled (keeps _ _ e) (.given first))
  | unsettled _ _ _ ih₁ ih₂ =>
    exact .rules (σ' := fun _ => none) (both ih₁ ih₂) nofun (.unsettled rfl (.given first) (.given second))
  | sure _ _ ih₁ ih₂ => exact rule (both ih₁ ih₂) (.sure (.given first) (.given second))
  | risk _ ih => exact one ih (.risk (.given first))
  | average n _ _ ih₁ ih₂ => exact rule (both ih₁ ih₂) (.average n (.given first) (.given second))
  | filled => rw [Part.seen_cons]; exact rule (Δ := []) nofun .filled
  | first _ ih => rw [Part.seen_cons]; exact one ih (.first (.given first))
  | last _ ih => rw [Part.seen_cons, Part.seen_nil]; exact one ih (.last (.given first))
  | next _ ih => rw [Part.seen_cons]; exact one ih (.next (.given first))
  | everyNil => rw [Part.seen_nil]; exact rule (Δ := []) nofun .everyNil
  | everyCons _ _ ih₁ ih₂ =>
    rw [Part.seen_cons]; exact rule (both ih₁ ih₂) (.everyCons (.given first) (.given second))
  | someHere _ ih => rw [Part.seen_cons]; exact one ih (.someHere (.given first))
  | someNext _ ih => rw [Part.seen_cons]; exact one ih (.someNext (.given first))
  | weighsNil => rw [Part.seen_nil]; exact rule (Δ := []) nofun .weighsNil
  | weighsCons _ ih => rw [Part.seen_cons]; exact one ih (.weighsCons (.given first))
  | sharesNil a b => rw [Part.seen_nil]; exact rule (Δ := []) nofun (.sharesNil a b)
  | sharesCons a b _ _ ih₁ ih₂ =>
    rw [Part.seen_cons]; exact rule (both ih₁ ih₂) (.sharesCons a b (.given first) (.given second))
  | @follows known _ t follows _ ih =>
    refine rule (Δ := known.map fun o => ⟨.tree, .tree o, t.seen f looks k⟩) ?_
      (.follows follows fun o m => .given (List.mem_map_of_mem m))
    exact List.forall_mem_map.mpr ih

/-- **Proofs survive a change of view.** What is proved stays proved in other words, with parts in the place
of the open ends, and for a user who has settled more or sees less. -/
theorem seen (f : V.Map W) (looks : Looks) (k : ∀ s, X s → Part W Y s) {φ : Sentence (Part V X)}
    (d : Derives p Γ σ φ) : ∀ {σ' : Settled}, (∀ c n, σ c = some n → σ' (looks c) = some n) →
      Derives p (Γ.map (Sentence.map fun _ => Part.seen f looks k)) σ'
        (φ.map fun _ => Part.seen f looks k) := by
  induction d with
  | given m => exact fun _ => .given (List.mem_map_of_mem m)
  | rules _ sub d ih =>
    exact fun keeps => d.seen f looks k (fun c n h => keeps c n (sub c n h)) fun ψ m => ih ψ m keeps
  | @cases σ φ c _ _ ih =>
    intro σ' keeps
    cases e : σ' (looks c) with
    | some n =>
      refine ih n fun i m h => ?_
      by_cases same : i = c
      · rw [Settled.also, ite_eq_left same] at h
        rw [same, e, h]
      · rw [Settled.also, ite_eq_right same] at h
        exact keeps i m h
    | none =>
      refine .cases (looks c) e fun n => ih n fun i m h => ?_
      by_cases same : i = c
      · rw [Settled.also, ite_eq_left same] at h
        rw [Settled.also, same, ite_eq_left rfl, h]
      · rw [Settled.also, ite_eq_right same] at h
        have := keeps i m h
        rw [Settled.also, ite_eq_right fun alike => by rw [alike, e] at this; cases this]
        exact this

end Derives

/-- Every sentence of `Δ` is proved from `Γ`. -/
def DerivesAll (p : Plan) (σ : Settled) (Γ Δ : List (Sentence (Part V X))) : Prop :=
  ∀ φ ∈ Δ, Derives p Γ σ φ

end Lative

open Lative

/-! ## The logic -/

/-- What follows from what about a plan in which choices may look alike. As in `Plan.entailment`, the truth
value has the amounts that can be spent today so that the proof still goes through. -/
def Plan.alikeEntailment (p : Plan) : Entailment alikeSyntax (.sets Cents) where
  proves {a} Γ Δ x := DerivesAll (V := a.sign.words) (X := a.vars) (p.spend x) a.sign.settled Γ Δ
  reflexive Γ := funext fun x => propext ⟨fun _ => Truth.sets_top x, fun _ _ m => .given m⟩
  monotone Γ₁ Γ₂ Γ₃ x h φ m := by
    rcases Truth.sets_or.mp h with h | h
    · exact (h φ m).cut fun ψ m => .given (List.mem_append_left Γ₂ m)
    · exact (h φ m).cut fun ψ m => .given (List.mem_append_right Γ₁ m)
  invariant Γ₁ Γ₂ Γ₃ := funext fun x => propext <| Truth.sets_and.trans
    ⟨fun h φ m => (List.mem_append.mp m).elim (h.1 φ) (h.2 φ),
      fun h => ⟨fun φ m => h φ (List.mem_append_left Γ₃ m),
        fun φ m => h φ (List.mem_append_right Γ₂ m)⟩⟩
  transitive Γ₁ Γ₂ Γ₃ x h φ m := by
    have h := Truth.sets_and.mp h
    exact (h.2 φ m).cut fun ψ m => (List.mem_append.mp m).elim .given (h.1 ψ)
  translates {a b} f Γ₁ Γ₂ x h :=
    (congr (congrArg (DerivesAll (p.spend x) b.sign.settled) (alike_translate f Γ₁))
      (alike_translate f Γ₂)).mpr
      (List.forall_mem_map.mpr fun φ m => (h φ m).seen f.sign.words f.sign.looks f.vars f.sign.keeps)

/-- What is true about a plan in which choices may look alike. -/
def Plan.alikeInstitution (p : Plan) : Institution alikeSyntax (.sets Cents) where
  Mod := {
    obj := fun a => .discrete (a.sign.Model a.vars)
    map := fun f => .discrete (View.Model.along f)
    map_id := fun _ => rfl
    map_comp := fun {_ b c} g f => congrArg Functor.discrete <| funext fun M =>
      congrArg (View.Model.mk _ _) <| funext fun s => funext fun x => by
        have : Context.Map.vars (Context.Map.comp g f) s x =
            Part.seen g.sign.words g.sign.looks g.vars (f.vars s x) :=
          Term.subst_subst (.id _) g.vars (Vocabulary.Map.seen g.sign.words g.sign.looks) (fun _ => .var) _
        exact (congrArg M.of this).trans (M.of_seen g _) }
  satisfies {a} M Γ x := View.Model.Satisfies (A := a.sign) (X := a.vars) (p.spend x) M Γ
  condition f M Γ := funext fun x => Eq.symm <|
    (congrArg (View.Model.Satisfies (p.spend x) M) (alike_translate f Γ)).trans
      (propext (M.satisfies_seen (p.spend x) f Γ))

/-- **The logic of a plan in which choices may look alike.** -/
def Plan.alike (p : Plan) : Logic where
  toSyntax := alikeSyntax
  L := .sets Cents
  entailment := p.alikeEntailment
  institution := p.alikeInstitution

/-! ## Sentences about the whole plan -/

/-- The plan as it is drawn, in the program's own words and with nothing settled. -/
def Lative.drawn : AlikeContext := ⟨⟨.items, fun _ => none⟩, NoEnds⟩

/-- The plan as the user sees it, who has settled `σ`. -/
def Lative.before (σ : Settled) : AlikeContext := ⟨⟨.items, σ⟩, NoEnds⟩

/-- What the user sees of the plan: of each choice, only its look. -/
def Lative.sight (looks : Looks) (σ : Settled) : drawn.Map (before σ) :=
  ⟨⟨Vocabularies.id _, looks, nofun⟩, fun _ => .var⟩

/-- After spending `x` today, this sentence about the plan is proved from nothing, for a user who sees only
the look of each choice and has settled `σ`. -/
def Plan.ProvedSeeing (p : Plan) (looks : Looks) (σ : Settled) (x : Cents)
    (φ : Sentence (Part .items NoEnds)) : Prop :=
  p.alike.entailment.proves (a := before σ) [] (p.alike.translate (sight looks σ) [φ]) x

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Parts.lean -/

section

/-!
# Plans that several people make: what must be promised is exact
-/

namespace Rainproof

/-! ## A tree with its choices made -/

mutual
/-- What is left of a tree when the user has picked at every choice. -/
def Tree.made (τ : Picks) : Tree → Tree
  | .stop => .stop
  | .step items next => .step items (next.made τ)
  | .choice id _ os => os.madePicked τ (τ id)
  | .event id day os => .event id day (os.made τ)
def Forest.madePicked (τ : Picks) : Forest → Nat → Tree
  | .nil, _ => .stop
  | .cons _ _ t rest, n => if n = 0 ∨ rest.isNil then t.made τ else rest.madePicked τ (n - 1)
def Forest.made (τ : Picks) : Forest → Forest
  | .nil => .nil
  | .cons label w t rest => .cons label w (t.made τ) (rest.made τ)
end

mutual
theorem Tree.made_choices (τ : Picks) : (t : Tree) → (t.made τ).choices = []
  | .stop => rfl
  | .step _ next => next.made_choices τ
  | .choice id _ os => os.madePicked_choices τ (τ id)
  | .event _ _ os => os.made_choices τ
theorem Forest.madePicked_choices (τ : Picks) : (os : Forest) → (n : Nat) →
    (os.madePicked τ n).choices = []
  | .nil, _ => rfl
  | .cons _ _ t rest, n => by
    rw [Forest.madePicked]
    split
    · exact t.made_choices τ
    · exact rest.madePicked_choices τ _
theorem Forest.made_choices (τ : Picks) : (os : Forest) → (os.made τ).choices = []
  | .nil => rfl
  | .cons _ _ t rest => by
    rw [Forest.made, Forest.choices, t.made_choices τ, rest.made_choices τ]; rfl
end

theorem Forest.made_total (τ : Picks) : (os : Forest) → (os.made τ).total = os.total
  | .nil => rfl
  | .cons _ w _ rest => congrArg (w + ·) (rest.made_total τ)

theorem Forest.made_isNil (τ : Picks) (os : Forest) : (os.made τ).isNil = os.isNil := by
  cases os <;> rfl

/-- What a path means: its chance and its items, without the labels along the way. -/
def Path.bare (q : Path) : Rat × List Item := (q.chance, q.items)

mutual
/-- Whatever is picked later, the tree goes on as it would have with the picks that were made. -/
theorem Tree.made_paths (τ ρ : Picks) : (t : Tree) →
    ((t.made τ).paths ρ).map Path.bare = (t.paths τ).map Path.bare
  | .stop => rfl
  | .step items next => by
    have ih := next.made_paths τ ρ
    have after (ps : List Path) : (ps.map (Path.after items)).map Path.bare =
        (ps.map Path.bare).map fun b => (b.1, items ++ b.2) := by
      simp only [List.map_map]; rfl
    rw [Tree.made, Tree.paths, Tree.paths, after, after, ih]
  | .choice id _ os => os.madePicked_paths τ ρ (τ id)
  | .event _ _ os => by
    rw [Tree.made, Tree.paths, Tree.paths, os.made_isNil, os.made_total]
    split
    · rfl
    · exact os.made_paths τ ρ os.total
theorem Forest.madePicked_paths (τ ρ : Picks) : (os : Forest) → (n : Nat) →
    ((os.madePicked τ n).paths ρ).map Path.bare = (os.picked τ n).map Path.bare
  | .nil, _ => rfl
  | .cons label _ t rest, n => by
    rw [Forest.madePicked, Forest.picked]
    split
    · rw [t.made_paths τ ρ, List.map_map]; rfl
    · exact rest.madePicked_paths τ ρ _
theorem Forest.made_paths (τ ρ : Picks) : (os : Forest) → (total : Nat) →
    ((os.made τ).outcomes ρ total).map Path.bare = (os.outcomes τ total).map Path.bare
  | .nil, _ => rfl
  | .cons label w t rest, total => by
    have chance (ps : List Path) : (ps.map (Path.byChance label w total)).map Path.bare =
        (ps.map Path.bare).map fun b => ((w : Rat) / total * b.1, b.2) := by
      simp only [List.map_map]; rfl
    rw [Forest.made, Forest.outcomes, Forest.outcomes, List.map_append, List.map_append, chance,
      chance, t.made_paths τ ρ, rest.made_paths τ ρ]
end

namespace Lative

variable {p : Plan} {σ : Settled} {V W : Vocabulary} {X Y : Kind → Type}

/-- Only the chance and the items of the paths matter to an outlook. -/
theorem Outlook.on_bare (o : Outlook) {ps qs : List Path} (h : ps.map Path.bare = qs.map Path.bare) :
    o.On p ps ↔ o.On p qs := by
  obtain ⟨before, verdict⟩ := o
  cases verdict with
  | sure c =>
    have key (ps : List Path) : Outlook.On p ⟨before, .sure c⟩ ps ↔
        ∀ b ∈ ps.map Path.bare, c.Holds p (p.along (before ++ b.2)) := by
      rw [List.forall_mem_map]; exact Iff.rfl
    rw [key, key, h]
  | risk c =>
    have key (ps : List Path) : Outlook.On p ⟨before, .risk c⟩ ps ↔
        ∃ b ∈ ps.map Path.bare, ¬ c.Holds p (p.along (before ++ b.2)) := by
      rw [exists_map]; exact Iff.rfl
    rw [key, key, h]
  | average a low high =>
    have key (ps : List Path) : a.mean p before ps =
        ((ps.map Path.bare).map fun b => b.1 * a.of p (p.along (before ++ b.2))).sum := by
      rw [List.map_map]; rfl
    simp only [Outlook.On, key, h]

/-! ## Entries by number -/

theorem pick_mem {A : Type} : {l : List A} → {n : Nat} → {a : A} → pick l n = some a → a ∈ l
  | b :: l, n, a, h => by
    rw [pick] at h
    split at h
    · exact List.mem_cons.mpr (.inl (Option.some.inj h).symm)
    · exact List.mem_cons_of_mem _ (pick_mem h)

theorem mem_pick {A : Type} : {l : List A} → {a : A} → a ∈ l → ∃ n, pick l n = some a
  | b :: l, a, m => by
    rcases List.mem_cons.mp m with rfl | m
    · exact ⟨0, by simp [pick]⟩
    · obtain ⟨n, h⟩ := mem_pick m
      refine ⟨n + 1, ?_⟩
      have : l.isEmpty = false := by cases l <;> first | rfl | cases m
      simpa [pick, this] using h

/-- If no list of options is open, there are ways exactly when there are options. -/
theorem Part.ways_isEmpty (lists : X .forest → False) (v : Filling X) (os : Part V X .forest) :
    List.isEmpty (os.ways σ) = Forest.isNil (os.close v) := by
  suffices h : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, _ => True
      | .forest, os => List.isEmpty (os.ways σ) = Forest.isNil (os.close v) from h os
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree => trivial
    | forest => exact (lists x).elim
  | nil => rfl
  | cons => rfl
  | _ => trivial

/-! ## The promises are enough -/

/-- The claim is proved at the end of this way, after what has happened on it. -/
def Way.Kept (p : Plan) (σ : Settled) (Γ : List (Sentence (Part V X))) (c : Claim) (h : List Item)
    (w : Way X) : Prop :=
  Proves p σ Γ (.tree ⟨h ++ w.items, .sure c⟩) (w.ends.elim (Part.stop : Part V X .tree) .var)

theorem Proves.of_ways {Γ : List (Sentence (Part V X))} (lists : X .forest → False) (v : Filling X)
    {c : Claim} (t : Part V X .tree) : Whole (t.close v) → ∀ h : List Item,
      (∀ w ∈ (t.ways σ : List (Way X)), w.Kept p σ Γ c h) → Proves p σ Γ (.tree ⟨h, .sure c⟩) t := by
  suffices key : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, t => Whole (t.close v) → ∀ h : List Item,
        (∀ w ∈ (t.ways σ : List (Way X)), w.Kept p σ Γ c h) → Proves p σ Γ (.tree ⟨h, .sure c⟩) t
      | .forest, os => Whole (os.close v) → ∀ h : List Item,
        (Forest.isNil (os.close v) = false → Proves p σ Γ .filled os) ∧
        ((∀ ws ∈ (os.ways σ : List (List (Way X))), ∀ w ∈ ws, w.Kept p σ Γ c h) →
          Proves p σ Γ (.every ⟨h, .sure c⟩) os) ∧
        ∀ n, Forest.isNil (os.close v) = false →
          (∀ ws, pick (os.ways σ : List (List (Way X))) n = some ws → ∀ w ∈ ws, w.Kept p σ Γ c h) →
            Proves p σ Γ (.option n ⟨h, .sure c⟩) os from key t
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree =>
      intro _ h all
      have := all ⟨[], some x⟩ (List.mem_singleton.mpr rfl)
      rwa [Way.Kept, List.append_nil] at this
    | forest => exact (lists x).elim
  | stop =>
    intro _ h all
    have := all ⟨[], none⟩ (List.mem_singleton.mpr rfl)
    rwa [Way.Kept, List.append_nil] at this
  | step es t ih =>
    intro whole h all
    refine .step (ih whole _ fun w m => ?_)
    have := all _ (List.mem_map_of_mem m)
    rwa [Way.Kept, ← List.append_assoc] at this
  | choice id day os ih =>
    intro whole h all
    change Tree.Whole (.choice id day (os.close v)) at whole
    obtain ⟨some_, _, whole⟩ := whole
    obtain ⟨filled, every, option⟩ := ih whole h
    cases e : σ id with
    | some n =>
      refine .settled e (option n some_ fun ws got w m => all w ?_)
      show w ∈ (match σ id with
        | some n => (pick (os.ways σ : List (List (Way X))) n).getD []
        | none => List.flatten (os.ways σ : List (List (Way X))))
      rw [e]
      simpa [got] using m
    | none =>
      refine .unsettled e (filled some_) (every fun ws got w m => all w ?_)
      show w ∈ (match σ id with
        | some n => (pick (os.ways σ : List (List (Way X))) n).getD []
        | none => List.flatten (os.ways σ : List (List (Way X))))
      rw [e]
      exact List.mem_flatten.mpr ⟨ws, got, m⟩
  | event id day os ih =>
    intro whole h all
    change Tree.Whole (.event id day (os.close v)) at whole
    obtain ⟨some_, whole⟩ := whole
    obtain ⟨filled, every, _⟩ := ih whole h
    exact .sure (filled some_) (every fun ws got w m => all w (List.mem_flatten.mpr ⟨ws, got, m⟩))
  | nil =>
    intro _ h
    refine ⟨?_, fun _ => .everyNil, ?_⟩
    · intro some_; cases some_
    · intro n some_; cases some_
  | cons l w t os iht ihos =>
    intro whole h
    change Forest.Whole (.cons l w (t.close v) (os.close v)) at whole
    obtain ⟨_, _, wt, wos⟩ := whole
    obtain ⟨_, every, option⟩ := ihos wos h
    refine ⟨fun _ => .filled, fun all => .everyCons (iht wt h (all _ List.mem_cons_self))
      (every fun ws got => all ws (List.mem_cons_of_mem _ got)), fun n _ all => ?_⟩
    change ∀ ws, pick ((t.ways σ : List (Way X)) :: (os.ways σ : List (List (Way X)))) n = some ws → _ at all
    have same := os.ways_isEmpty (σ := σ) lists v
    by_cases zero : n = 0
    · subst zero
      exact .first (iht wt h (all _ (by simp [pick])))
    · cases empty : Forest.isNil (os.close v) with
      | true =>
        rw [os.nil_of_close lists v empty]
        exact .last (iht wt h (all _ (by rw [pick, ite_eq_left (.inr (same.trans empty))])))
      | false =>
        obtain ⟨m, rfl⟩ := Nat.exists_eq_succ_of_ne_zero zero
        refine .next (option m empty fun ws got => all ws ?_)
        rw [pick, ite_eq_right (by simp [same.trans empty])]
        exact got

/-- **The promises are enough.** From what must be promised at the ends of a plan, the claim is proved
for the whole. -/
theorem Part.needs_enough (lists : X .forest → False) (v : Filling X) (c : Claim) (t : Part V X .tree)
    (whole : Whole (t.close v)) : ProvesAll p σ (t.needs σ c) [.sure c t] := by
  intro φ m
  rw [List.mem_singleton.mp m]
  refine Proves.of_ways lists v t whole [] fun w m => ?_
  refine .given ?_
  exact List.mem_map_of_mem (f := fun w : Way X => (⟨.tree, .tree ⟨w.items, .sure c⟩,
    w.ends.elim .stop .var⟩ : Sentence (Part V X))) m

/-! ## Every way can be taken -/

/-- The tree at the end of a way, when the open ends are closed. -/
def Way.rest (v : Filling X) (w : Way X) : Tree := w.ends.elim .stop (v .tree)

/-- Some picks lead along this way, and then on as other picks say. -/
def Way.Leads (σ : Settled) (v : Filling X) (w : Way X) (t : Tree) : Prop :=
  ∀ ρ : Picks, ρ.Extends σ → ∃ τ : Picks, τ.Extends σ ∧
    ∀ q ∈ (w.rest v).paths ρ, ∃ r ∈ t.paths τ, r.items = w.items ++ q.items

theorem Part.leads (lists : X .forest → False) (v : Filling X) (t : Part V X .tree) :
    (Tree.choices (t.close v)).Nodup → ∀ w ∈ (t.ways σ : List (Way X)), w.Leads σ v (t.close v) := by
  suffices key : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, t => (Tree.choices (t.close v)).Nodup →
        ∀ w ∈ (t.ways σ : List (Way X)), w.Leads σ v (t.close v)
      | .forest, os => (Forest.choices (os.close v)).Nodup →
        ∀ n ws, pick (os.ways σ : List (List (Way X))) n = some ws →
          ∃ t, Forest.option (os.close v) n = some t ∧ ∀ w ∈ ws, w.Leads σ v t from key t
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree =>
      intro _ w m ρ hρ
      rw [List.mem_singleton.mp m]
      exact ⟨ρ, hρ, fun q hq => ⟨q, hq, rfl⟩⟩
    | forest => exact (lists x).elim
  | stop =>
    intro _ w m ρ hρ
    rw [List.mem_singleton.mp m]
    exact ⟨ρ, hρ, fun q hq => ⟨q, hq, rfl⟩⟩
  | step es t ih =>
    intro once w m ρ hρ
    obtain ⟨u, um, rfl⟩ := List.mem_map.mp m
    obtain ⟨τ, hτ, all⟩ := ih once u um ρ hρ
    refine ⟨τ, hτ, fun q hq => ?_⟩
    obtain ⟨r, hr, e⟩ := all q hq
    exact ⟨r.after (es.map V.read), List.mem_map_of_mem hr, by
      rw [Path.after, e]; exact (List.append_assoc ..).symm⟩
  | choice id day os ih =>
    intro once w m
    change (id :: Forest.choices (os.close v)).Nodup at once
    have ⟨new, once⟩ := List.nodup_cons.mp once
    change w ∈ (match σ id with
      | some n => (pick (os.ways σ : List (List (Way X))) n).getD []
      | none => List.flatten (os.ways σ : List (List (Way X)))) at m
    cases e : σ id with
    | some n =>
      rw [e] at m
      cases got : pick (os.ways σ : List (List (Way X))) n with
      | none => simp [got] at m
      | some ws =>
        obtain ⟨t, ht, leads⟩ := ih once n ws got
        intro ρ hρ
        obtain ⟨τ, hτ, all⟩ := leads w (by simpa [got] using m) ρ hρ
        refine ⟨τ, hτ, fun q hq => ?_⟩
        obtain ⟨r, hr, e'⟩ := all q hq
        obtain ⟨label, same⟩ := Forest.picked_option τ (os.close v) ht
        refine ⟨r.via label, ?_, e'⟩
        show _ ∈ Forest.picked τ (os.close v) (τ id)
        rw [hτ id n e, same]
        exact List.mem_map_of_mem hr
    | none =>
      rw [e] at m
      obtain ⟨ws, mem, m⟩ := List.mem_flatten.mp m
      obtain ⟨n, got⟩ := mem_pick mem
      obtain ⟨t, ht, leads⟩ := ih once n ws got
      intro ρ hρ
      obtain ⟨τ, hτ, all⟩ := leads w m ρ hρ
      have keeps : (Picks.join [id] (fun _ => n) τ).Extends σ := by
        intro i j e'
        by_cases same : i = id
        · subst same; rw [e] at e'; cases e'
        · rw [Picks.join_out (by simpa using same)]; exact hτ i j e'
      refine ⟨_, keeps, fun q hq => ?_⟩
      obtain ⟨r, hr, e'⟩ := all q hq
      obtain ⟨label, same⟩ :=
        Forest.picked_option (Picks.join [id] (fun _ => n) τ) (os.close v) ht
      refine ⟨r.via label, ?_, e'⟩
      show _ ∈ Forest.picked _ (os.close v) (Picks.join [id] (fun _ => n) τ id)
      rw [Picks.join_in (by simp), same]
      refine List.mem_map_of_mem ?_
      rwa [t.paths_congr fun i hi => Picks.join_out (by
        simp only [List.mem_singleton]
        rintro rfl
        exact new (Forest.trees_choices _ (Forest.option_mem _ ht) _ hi))]
  | event id day os ih =>
    intro once w m ρ hρ
    obtain ⟨ws, mem, m⟩ := List.mem_flatten.mp m
    obtain ⟨n, got⟩ := mem_pick mem
    obtain ⟨t, ht, leads⟩ := ih once n ws got
    obtain ⟨τ, hτ, all⟩ := leads w m ρ hρ
    refine ⟨τ, hτ, fun q hq => ?_⟩
    obtain ⟨r, hr, e⟩ := all q hq
    have some_ : Forest.isNil (os.close v) = false := by
      revert ht
      cases os.close v with
      | nil => intro ht; cases ht
      | cons => intro _; rfl
    show ∃ r ∈ Tree.paths τ (.event id day (os.close v)), _
    rw [Tree.event_paths τ id day some_]
    exact (Forest.exists_outcome τ _ (fun items => items = w.items ++ q.items) _).mpr
      ⟨t, Forest.option_mem _ ht, r, hr, e⟩
  | nil => intro _ n ws got; cases got
  | cons l w t os iht ihos =>
    intro once n ws got
    change (Tree.choices (t.close v) ++ Forest.choices (os.close v)).Nodup at once
    have once := List.nodup_append.mp once
    change pick ((t.ways σ : List (Way X)) :: (os.ways σ : List (List (Way X)))) n = some ws at got
    show ∃ s, Forest.option (.cons l w (t.close v) (os.close v)) n = some s ∧ _
    rw [pick, os.ways_isEmpty lists v] at got
    rw [Forest.option]
    split at got
    · rename_i here
      rw [ite_eq_left here]
      cases got
      exact ⟨_, rfl, iht once.1⟩
    · rename_i more
      rw [ite_eq_right more]
      exact ihos once.2.1 _ ws got

/-- What is put at the end of a way that can be taken is whole, if everything together is. -/
theorem Part.rest_whole (lists : X .forest → False) (v : Filling X) (t : Part V X .tree) :
    Whole (t.close v) → ∀ w ∈ (t.ways σ : List (Way X)), (w.rest v).Whole := by
  suffices key : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, t => Whole (t.close v) → ∀ w ∈ (t.ways σ : List (Way X)), (w.rest v).Whole
      | .forest, os => Whole (os.close v) →
        ∀ ws ∈ (os.ways σ : List (List (Way X))), ∀ w ∈ ws, (w.rest v).Whole from key t
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree => intro whole w m; rw [List.mem_singleton.mp m]; exact whole
    | forest => exact (lists x).elim
  | stop => intro _ w m; rw [List.mem_singleton.mp m]; trivial
  | step es t ih =>
    intro whole w m
    obtain ⟨u, um, rfl⟩ := List.mem_map.mp m
    exact ih whole u um
  | choice id day os ih =>
    intro whole w m
    change Tree.Whole (.choice id day (os.close v)) at whole
    change w ∈ (match σ id with
      | some n => (pick (os.ways σ : List (List (Way X))) n).getD []
      | none => List.flatten (os.ways σ : List (List (Way X)))) at m
    cases e : σ id with
    | some n =>
      rw [e] at m
      cases got : pick (os.ways σ : List (List (Way X))) n with
      | none => simp [got] at m
      | some ws => exact ih whole.2.2 ws (pick_mem got) w (by simpa [got] using m)
    | none =>
      rw [e] at m
      obtain ⟨ws, mem, m⟩ := List.mem_flatten.mp m
      exact ih whole.2.2 ws mem w m
  | event id day os ih =>
    intro whole w m
    change Tree.Whole (.event id day (os.close v)) at whole
    obtain ⟨ws, mem, m⟩ := List.mem_flatten.mp m
    exact ih whole.2 ws mem w m
  | nil => intro _ ws m; cases m
  | cons l w t os iht ihos =>
    intro whole ws m
    change Forest.Whole (.cons l w (t.close v) (os.close v)) at whole
    rcases List.mem_cons.mp m with rfl | m
    · exact iht whole.2.2.1
    · exact ihos whole.2.2.2 ws m

/-! ## The promises are not more than needed -/

/-- What stands at the end of a way, in the words and with the open ends of the whole plan. -/
theorem Way.fill_ends (f : V.Map W) (k : ∀ s, X s → Part W Y s) (w : Way X) :
    (w.ends.elim (Part.stop : Part V X .tree) .var).fill f k = w.ends.elim .stop (k .tree) := by
  cases w.ends with
  | none => exact Part.fill_stop f k
  | some x => rfl

theorem Way.close_ends (k : ∀ s, X s → Part W Y s) (v : Filling Y) (w : Way X) :
    Part.close v (w.ends.elim (Part.stop : Part W Y .tree) (k .tree)) =
      w.rest fun s x => (k s x).close v := by
  unfold Way.rest
  cases w.ends <;> rfl

/-- **The promises are exact.** When the parts are put together and nothing is left open, a claim is
proved for the whole plan exactly when every part keeps its promise. -/
theorem Part.needs_exact (lists : X .forest → False) (closed : ∀ s, Y s → False) (v : Filling Y)
    (f : V.Map W) (k : ∀ s, X s → Part W Y s) (c : Claim) (t : Part V X .tree)
    (whole : Whole ((t.fill f k).close v)) :
    Proves p σ [] (.tree ⟨[], .sure c⟩) (t.fill f k) ↔
      ProvesAll p σ [] ((t.needs σ c).map (Sentence.map fun _ => Part.fill f k)) := by
  have same := Part.close_fill f k v t
  constructor
  · intro proved φ m
    obtain ⟨_, m', rfl⟩ := List.mem_map.mp m
    obtain ⟨w, wm, rfl⟩ := List.mem_map.mp m'
    show Proves p σ [] _ (Part.fill f k (w.ends.elim (Part.stop : Part V X .tree) .var))
    rw [w.fill_ends f k]
    rw [same] at whole
    refine Proves.complete closed v _ _ ?_ fun ρ hρ => ?_
    · rw [w.close_ends k v]
      exact t.rest_whole lists _ whole w wm
    · rw [w.close_ends k v]
      intro q hq
      obtain ⟨τ, hτ, all⟩ := t.leads lists _ (Tree.Whole.nodup whole) w wm ρ hρ
      obtain ⟨r, hr, e⟩ := all q hq
      have := proved.sound ⟨τ, hτ, v⟩ fun _ none_ => (List.not_mem_nil none_).elim
      rw [same] at this
      have := this r hr
      rwa [e] at this
  · intro proved
    have enough := Part.needs_enough (p := p) (σ := σ) lists _ c t (same ▸ whole) _
      (List.mem_singleton.mpr rfl)
    exact (enough.fill f k).cut proved

/-! ## Whatever follows from the promises can be proved -/

/-- If nothing that is put at the open ends has a choice in it, only the choices of the plan count. -/
theorem Part.close_choices (lists : X .forest → False) (v : Filling X)
    (none_ : ∀ x, (v .tree x).choices = []) (t : Part V X .tree) :
    Tree.choices (t.close v) = Tree.choices (t.close (blank X)) := by
  suffices key : ∀ {k : Kind} (t : Part V X k), match k, t with
      | .tree, t => Tree.choices (t.close v) = Tree.choices (t.close (blank X))
      | .forest, os => Forest.choices (os.close v) = Forest.choices (os.close (blank X)) from key t
  intro k t
  induction t using Part.induct with
  | var k x =>
    cases k with
    | tree => exact none_ x
    | forest => exact (lists x).elim
  | stop => rfl
  | step es t ih => exact ih
  | choice id day os ih => exact congrArg (id :: ·) ih
  | event id day os ih => exact ih
  | nil => rfl
  | cons l w t os iht ihos =>
    show Tree.choices (t.close v) ++ Forest.choices (os.close v) = _
    rw [iht, ihos]
    rfl

open Classical in
/-- What is promised about an open end. -/
noncomputable def promisesAt (Γ : List (Sentence (Part V X))) (x : X .tree) : List Outlook :=
  Γ.filterMap fun φ =>
    if h : ∃ o, φ = ⟨.tree, .tree o, .var x⟩ then some (Classical.choose h) else none

theorem mem_promisesAt {Γ : List (Sentence (Part V X))} {x : X .tree} {o : Outlook} :
    o ∈ promisesAt Γ x ↔ (⟨.tree, .tree o, .var x⟩ : Sentence (Part V X)) ∈ Γ := by
  rw [promisesAt, List.mem_filterMap]
  constructor
  · rintro ⟨φ, m, e⟩
    split at e
    · rename_i h
      cases e
      exact Classical.choose_spec h ▸ m
    · cases e
  · intro m
    have h : ∃ o', (⟨.tree, .tree o, .var x⟩ : Sentence (Part V X)) = ⟨.tree, .tree o', .var x⟩ :=
      ⟨o, rfl⟩
    refine ⟨_, m, ?_⟩
    rw [dite_eq_left h]
    have only (o₁ o₂ : Outlook) (e : (⟨.tree, .tree o₁, .var x⟩ : Sentence (Part V X)) =
        ⟨.tree, .tree o₂, .var x⟩) : o₁ = o₂ := by cases e; rfl
    exact congrArg some (only _ _ (Classical.choose_spec h)).symm

/-- **What follows from the promises can be proved.** Suppose that people promise some things about the
open ends of a plan, and that they can keep these promises. If a claim then holds in the whole plan,
whatever they do and whatever the user picks, the rules prove it from the promises. -/
theorem Proves.complete_open (lists : X .forest → False) {Γ : List (Sentence (Part V X))}
    (promises : ∀ φ ∈ Γ, φ.IsPromise) (possible : ∃ M : Model σ X, M.Satisfies p Γ)
    (t : Part V X .tree) (whole : Whole (t.close (blank X))) (c : Claim)
    (follows : ∀ M : Model σ X, M.Satisfies p Γ → (Sentence.sure c t).True p M) :
    Proves p σ Γ (.tree ⟨[], .sure c⟩) t := by
  obtain ⟨M, sat⟩ := possible
  -- Any trees that keep the promises, with their choices made, make a model for all picks.
  have model (S : X .tree → Tree) (ρ : X .tree → Picks)
      (keep : ∀ x o, o ∈ promisesAt Γ x → o.On p ((S x).paths (ρ x))) (w : Way X)
      (m : w ∈ (t.ways σ : List (Way X))) (q : Path)
      (hq : q ∈ (w.ends.elim Tree.stop S).paths (w.ends.elim σ.first ρ)) :
      c.Holds p (p.along (w.items ++ q.items)) := by
    let v : Filling X := fun
      | .tree, x => (S x).made (ρ x)
      | .forest, x => (lists x).elim
    have once : (Tree.choices (t.close v)).Nodup := by
      rw [t.close_choices lists v fun x => (S x).made_choices (ρ x)]
      exact Tree.Whole.nodup whole
    obtain ⟨τ, hτ, all⟩ := t.leads lists v once w m σ.first σ.first_extends
    have same : ((w.rest v).paths σ.first).map Path.bare =
        ((w.ends.elim Tree.stop S).paths (w.ends.elim σ.first ρ)).map Path.bare := by
      unfold Way.rest
      cases w.ends with
      | none => rfl
      | some x => exact (S x).made_paths (ρ x) σ.first
    obtain ⟨u, hu, e⟩ := List.mem_map.mp (same ▸ List.mem_map_of_mem (f := Path.bare) hq)
    obtain ⟨r, hr, e'⟩ := all u hu
    have holds := follows ⟨τ, hτ, v⟩ (fun φ mem => by
      obtain ⟨o, x, rfl⟩ := promises φ mem
      exact (o.on_bare ((S x).made_paths (ρ x) τ)).mpr (keep x o (mem_promisesAt.mpr mem))) r hr
    rw [List.nil_append, e'] at holds
    rwa [show u.items = q.items from congrArg Prod.snd e] at holds
  have start (x : X .tree) (o : Outlook) (mem : o ∈ promisesAt Γ x) :
      o.On p ((M.ends .tree x).paths M.picks) := sat _ (mem_promisesAt.mp mem)
  refine Proves.of_ways lists (blank X) t whole [] fun w m => ?_
  rw [Way.Kept, List.nil_append]
  have at_ := model (M.ends .tree) (fun _ => M.picks) start w m
  cases e : w.ends with
  | none =>
    rw [e] at at_
    exact .stop at_
  | some x =>
    refine .follows (known := promisesAt Γ x) (fun s ρ keep => ?_) fun o mem =>
      .given (mem_promisesAt.mp mem)
    classical
    have here := model (fun y => if y = x then s else M.ends .tree y)
      (fun y => if y = x then ρ else M.picks) (fun y o mem => by
        by_cases same : y = x
        · subst same
          simpa using keep o mem
        · simpa [same] using start y o mem) w m
    rw [e] at here
    intro q hq
    exact here q (by simpa using hq)

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Views.lean -/

section

/-!
# What is proved about alike choices is true, and what is always true can be proved

Three facts are behind this. To pick by looks in a tree is to pick by numbers in the tree as the user sees it.
A tree in which every choice is settled is as good as one without choices. And every tree is what the user
sees of one in which all choices have their own numbers, so what `Rainproof/Proofs/Lative/Complete.lean` proves
of those can be used here.
-/

namespace Rainproof

/-! ## What a sentence can tell -/

/-- What sentences can tell of two forests is the same: the weights, and the chance and the items of each
path. -/
def Forest.Same (τ τ' : Picks) : Forest → Forest → Prop
  | .nil, .nil => True
  | .cons _ w t rest, .cons _ w' t' rest' =>
    w = w' ∧ (t.paths τ).map Path.bare = (t'.paths τ').map Path.bare ∧ Forest.Same τ τ' rest rest'
  | _, _ => False

namespace Forest.Same

variable {τ τ' : Picks}

theorem symm : {os os' : Forest} → Forest.Same τ τ' os os' → Forest.Same τ' τ os' os
  | .nil, .nil, _ => trivial
  | .cons .., .cons .., h => ⟨h.1.symm, h.2.1.symm, symm h.2.2⟩

theorem isNil : {os os' : Forest} → Forest.Same τ τ' os os' → os.isNil = os'.isNil
  | .nil, .nil, _ => rfl
  | .cons .., .cons .., _ => rfl

theorem total : {os os' : Forest} → Forest.Same τ τ' os os' → os.total = os'.total
  | .nil, .nil, _ => rfl
  | .cons .., .cons .., h => by rw [Forest.total, Forest.total, h.1, total h.2.2]

theorem outcomes {n : Nat} : {os os' : Forest} → Forest.Same τ τ' os os' →
    (os.outcomes τ n).map Path.bare = (os'.outcomes τ' n).map Path.bare
  | .nil, .nil, _ => rfl
  | .cons l w t rest, .cons l' w' t' rest', h => by
    have chance (label : String) (ps : List Path) : (ps.map (Path.byChance label w' n)).map Path.bare =
        (ps.map Path.bare).map fun b => ((w' : Rat) / n * b.1, b.2) := by
      simp only [List.map_map]; rfl
    rw [Forest.outcomes, Forest.outcomes, h.1, List.map_append, List.map_append, chance, chance, h.2.1,
      outcomes h.2.2]

theorem option {n : Nat} {t : Tree} : {os os' : Forest} → Forest.Same τ τ' os os' →
    os.option n = some t →
    ∃ t', os'.option n = some t' ∧ (t.paths τ).map Path.bare = (t'.paths τ').map Path.bare
  | .cons _ _ s rest, .cons _ _ s' rest', h, e => by
    rw [Forest.option] at e ⊢
    rw [← isNil h.2.2]
    split at e
    · rename_i here
      rw [ite_eq_left here]
      cases e
      exact ⟨s', rfl, h.2.1⟩
    · rename_i more
      rw [ite_eq_right more]
      exact option h.2.2 e

theorem trees {t : Tree} : {os os' : Forest} → Forest.Same τ τ' os os' → t ∈ os.trees →
    ∃ t' ∈ os'.trees, (t.paths τ).map Path.bare = (t'.paths τ').map Path.bare
  | .cons _ _ s rest, .cons _ _ s' rest', h, m => by
    rcases List.mem_cons.mp m with rfl | m
    · exact ⟨s', List.mem_cons_self, h.2.1⟩
    · obtain ⟨t', m', e⟩ := trees h.2.2 m
      exact ⟨t', List.mem_cons_of_mem _ m', e⟩

end Forest.Same

namespace Lative

/-- What sentences can tell of two trees, or of two forests, is the same. -/
def Same (τ τ' : Picks) : {k : Kind} → Closed k → Closed k → Prop
  | .tree, t, t' => (Tree.paths τ t).map Path.bare = (Tree.paths τ' t').map Path.bare
  | .forest, os, os' => Forest.Same τ τ' os os'

theorem Same.symm {τ τ' : Picks} : {k : Kind} → {c c' : Closed k} → Same τ τ' c c' → Same τ' τ c' c
  | .tree, _, _, h => Eq.symm h
  | .forest, _, _, h => Forest.Same.symm h

theorem Says.true_of_same (p : Plan) {τ τ' : Picks} {k : Kind} (r : Says k) {c c' : Closed k}
    (h : Same τ τ' c c') : r.True p τ c → r.True p τ' c' := by
  cases r with
  | tree o => exact (o.on_bare h).mp
  | filled => exact fun e => (Forest.Same.isNil h).symm.trans e
  | option n o =>
    rintro ⟨t, e, on⟩
    obtain ⟨t', e', same⟩ := Forest.Same.option h e
    exact ⟨t', e', (o.on_bare same).mp on⟩
  | every o =>
    intro all t' m
    obtain ⟨t, m', same⟩ := Forest.Same.trees h.symm m
    exact (o.on_bare same).mpr (all t m')
  | some o =>
    rintro ⟨t, m, on⟩
    obtain ⟨t', m', same⟩ := Forest.Same.trees h m
    exact ⟨t', m', (o.on_bare same).mp on⟩
  | weighs n => exact fun e => (Forest.Same.total h).symm.trans e
  | shares a before total low high =>
    have key (ps : List Path) : a.mean p before ps =
        ((ps.map Path.bare).map fun b => b.1 * a.of p (p.along (before ++ b.2))).sum := by
      rw [List.map_map]; rfl
    simp only [Says.True, key, Forest.Same.outcomes h]
    exact fun h => h

theorem Says.true_same (p : Plan) {τ τ' : Picks} {k : Kind} (r : Says k) {c c' : Closed k}
    (h : Same τ τ' c c') : r.True p τ c ↔ r.True p τ' c' :=
  ⟨r.true_of_same p h, r.true_of_same p h.symm⟩

end Lative

/-! ## Only the picks at the choices of a tree matter -/

theorem Forest.same_congr {τ τ' : Picks} : (os : Forest) → (∀ id ∈ os.choices, τ id = τ' id) →
    Forest.Same τ τ' os os
  | .nil, _ => trivial
  | .cons _ _ t rest, h => by
    simp only [Forest.choices, List.mem_append] at h
    exact ⟨rfl, by rw [t.paths_congr fun id m => h id (.inl m)], rest.same_congr fun id m => h id (.inr m)⟩

theorem Lative.same_congr {τ τ' : Picks} : {k : Kind} → (c : Closed k) →
    (∀ id ∈ Lative.choices c, τ id = τ' id) → Same τ τ' c c
  | .tree, t, h => congrArg (List.map Path.bare) (Tree.paths_congr t h)
  | .forest, os, h => Forest.same_congr os h

/-! ## A tree as the user sees it -/

mutual
/-- The tree as the user sees it: each choice has its look in the place of its number. -/
def Tree.seen (looks : Looks) : Tree → Tree
  | .stop => .stop
  | .step items next => .step items (next.seen looks)
  | .choice id day options => .choice (looks id) day (options.seen looks)
  | .event id day outcomes => .event id day (outcomes.seen looks)
def Forest.seen (looks : Looks) : Forest → Forest
  | .nil => .nil
  | .cons label w t rest => .cons label w (t.seen looks) (rest.seen looks)
end

theorem Forest.seen_isNil (looks : Looks) (os : Forest) : (os.seen looks).isNil = os.isNil := by
  cases os <;> rfl

theorem Forest.seen_total (looks : Looks) : (os : Forest) → (os.seen looks).total = os.total
  | .nil => rfl
  | .cons _ w _ rest => congrArg (w + ·) (rest.seen_total looks)

mutual
theorem Tree.seen_choices (looks : Looks) : (t : Tree) → (t.seen looks).choices = t.choices.map looks
  | .stop => rfl
  | .step _ next => next.seen_choices looks
  | .choice id _ os => congrArg (looks id :: ·) (os.seen_choices looks)
  | .event _ _ os => os.seen_choices looks
theorem Forest.seen_choices (looks : Looks) : (os : Forest) →
    (os.seen looks).choices = os.choices.map looks
  | .nil => rfl
  | .cons _ _ t rest => by
    rw [Forest.seen, Forest.choices, Forest.choices, List.map_append, t.seen_choices looks,
      rest.seen_choices looks]
end

mutual
/-- **To pick by looks** is to pick by numbers in the tree as the user sees it. -/
theorem Tree.seen_paths (looks : Looks) (ρ : Picks) : (t : Tree) →
    (t.seen looks).paths ρ = t.paths (ρ.seeing looks)
  | .stop => rfl
  | .step _ next => by rw [Tree.seen, Tree.paths, Tree.paths, next.seen_paths looks ρ]
  | .choice id _ os => os.seen_picked looks ρ _
  | .event _ _ os => by
    rw [Tree.seen, Tree.paths, Tree.paths, os.seen_isNil, os.seen_total, os.seen_outcomes looks ρ]
theorem Forest.seen_picked (looks : Looks) (ρ : Picks) : (os : Forest) → (n : Nat) →
    (os.seen looks).picked ρ n = os.picked (ρ.seeing looks) n
  | .nil, _ => rfl
  | .cons _ _ t rest, n => by
    rw [Forest.seen, Forest.picked, Forest.picked, rest.seen_isNil, t.seen_paths looks ρ,
      rest.seen_picked looks ρ]
theorem Forest.seen_outcomes (looks : Looks) (ρ : Picks) : (os : Forest) → (total : Nat) →
    (os.seen looks).outcomes ρ total = os.outcomes (ρ.seeing looks) total
  | .nil, _ => rfl
  | .cons _ _ t rest, total => by
    rw [Forest.seen, Forest.outcomes, Forest.outcomes, t.seen_paths looks ρ, rest.seen_outcomes looks ρ]
end

theorem Forest.same_seen (looks : Looks) (ρ : Picks) : (os : Forest) →
    Forest.Same ρ (ρ.seeing looks) (os.seen looks) os
  | .nil => trivial
  | .cons _ _ t rest => ⟨rfl, by rw [t.seen_paths looks ρ], rest.same_seen looks ρ⟩

mutual
/-- Where there are no choices, there is nothing that could look otherwise. -/
theorem Tree.seen_same (looks : Looks) : (t : Tree) → t.choices = [] → t.seen looks = t
  | .stop, _ => rfl
  | .step items next, h => congrArg (Tree.step items) (next.seen_same looks h)
  | .event id day os, h => congrArg (Tree.event id day) (os.seen_same looks h)
theorem Forest.seen_same (looks : Looks) : (os : Forest) → os.choices = [] → os.seen looks = os
  | .nil, _ => rfl
  | .cons label w t rest, h => by
    have ⟨ht, hrest⟩ := List.append_eq_nil_iff.mp h
    rw [Forest.seen, t.seen_same looks ht, rest.seen_same looks hrest]
end

/-! ## A tree with its choices made -/

mutual
theorem Tree.made_same (τ : Picks) : (t : Tree) → t.choices = [] → t.made τ = t
  | .stop, _ => rfl
  | .step items next, h => congrArg (Tree.step items) (next.made_same τ h)
  | .event id day os, h => congrArg (Tree.event id day) (os.made_same τ h)
theorem Forest.made_same (τ : Picks) : (os : Forest) → os.choices = [] → os.made τ = os
  | .nil, _ => rfl
  | .cons label w t rest, h => by
    have ⟨ht, hrest⟩ := List.append_eq_nil_iff.mp h
    rw [Forest.made, t.made_same τ ht, rest.made_same τ hrest]
end

theorem Forest.made_option (τ : Picks) : (os : Forest) → (n : Nat) →
    ((os.made τ).option n).getD .stop = os.madePicked τ n
  | .nil, _ => rfl
  | .cons _ _ t rest, n => by
    rw [Forest.made, Forest.option, Forest.madePicked, rest.made_isNil τ]
    split
    · rfl
    · exact rest.made_option τ _

theorem Forest.same_made (τ ρ : Picks) : (os : Forest) → Forest.Same ρ τ (os.made τ) os
  | .nil => trivial
  | .cons _ _ t rest => ⟨rfl, t.made_paths τ ρ, rest.same_made τ ρ⟩

namespace Lative

/-- A tree or a forest as the user sees it. -/
def seenClosed (looks : Looks) : {k : Kind} → Closed k → Closed k
  | .tree, t => Tree.seen looks t
  | .forest, os => Forest.seen looks os

/-- A tree or a forest with its choices made. -/
def madeClosed (τ : Picks) : {k : Kind} → Closed k → Closed k
  | .tree, t => Tree.made τ t
  | .forest, os => Forest.made τ os

theorem same_seen (looks : Looks) (ρ : Picks) : {k : Kind} → (c : Closed k) →
    Same ρ (ρ.seeing looks) (seenClosed looks c) c
  | .tree, t => congrArg (List.map Path.bare) (Tree.seen_paths looks ρ t)
  | .forest, os => Forest.same_seen looks ρ os

theorem same_made (τ ρ : Picks) : {k : Kind} → (c : Closed k) → Same ρ τ (madeClosed τ c) c
  | .tree, t => Tree.made_paths τ ρ t
  | .forest, os => Forest.same_made τ ρ os

theorem seenClosed_same (looks : Looks) : {k : Kind} → (c : Closed k) → choices c = [] →
    seenClosed looks c = c
  | .tree, t, h => Tree.seen_same looks t h
  | .forest, os, h => Forest.seen_same looks os h

theorem madeClosed_same (τ : Picks) : {k : Kind} → (c : Closed k) → choices c = [] →
    madeClosed τ c = c
  | .tree, t, h => Tree.made_same τ t h
  | .forest, os, h => Forest.made_same τ os h

theorem madeClosed_choices (τ : Picks) : {k : Kind} → (c : Closed k) → choices (madeClosed τ c) = []
  | .tree, t => Tree.made_choices τ t
  | .forest, os => Forest.made_choices τ os

theorem seenClosed_choices (looks : Looks) : {k : Kind} → (c : Closed k) →
    choices (seenClosed looks c) = (choices c).map looks
  | .tree, t => Tree.seen_choices looks t
  | .forest, os => Forest.seen_choices looks os

variable {p : Plan} {V W : Vocabulary} {X Y : Kind → Type}

/-! ## What is proved is true -/

/-- The trees at the open ends, when nothing is left to pick there. -/
def rests (ends : ∀ s, X s → Decided s) : Filling X := fun s x => (ends s x).1

/-- In a model, a part stands for the tree that it is when the open ends are closed and every choice is
made. -/
theorem View.Model.of_made {A : View} (M : A.Model X) {k : Kind} (t : Part A.words X k) :
    (M.of t).1 = madeClosed M.picks (t.close (rests M.ends)) := by
  induction t using Part.induct with
  | var k x => exact (madeClosed_same M.picks _ (M.ends k x).2).symm
  | stop => rfl
  | step es t ih => exact congrArg (Tree.step _) ih
  | choice id day os ih =>
    exact (congrArg (fun os => (Forest.option os (M.picks id)).getD Tree.stop) ih).trans
      (Forest.made_option M.picks (os.close (rests M.ends)) _)
  | event id day os ih => exact congrArg (Tree.event id day) ih
  | nil => rfl
  | cons l w t os iht ihos => exact congr (congrArg (Forest.cons l w) iht) ihos

/-- To be true in a model is to be true when the user picks as the model says. -/
theorem Sentence.trueIn_iff {A : View} (M : A.Model X) (φ : Sentence (Part A.words X)) :
    φ.TrueIn p M ↔ φ.says.True p M.picks (φ.term.close (rests M.ends)) := by
  rw [Sentence.TrueIn, M.of_made]
  exact φ.says.true_same p (same_made M.picks _ _)

theorem Settled.also_extends {σ : Settled} {ρ : Picks} (h : ρ.Extends σ) (c : Nat) :
    ρ.Extends (σ.also c (ρ c)) := by
  intro i n e
  rw [Settled.also] at e
  split at e
  · rename_i same; cases e; rw [same]
  · exact h i n e

/-- **What is proved is true** in every model of what is given. -/
theorem Derives.sound {Γ : List (Sentence (Part V X))} {σ : Settled} {φ : Sentence (Part V X)}
    (d : Derives p Γ σ φ) {ρ : Picks} (v : Filling X)
    (given : ∀ ψ ∈ Γ, ψ.says.True p ρ (ψ.term.close v)) :
    ρ.Extends σ → φ.says.True p ρ (φ.term.close v) := by
  induction d with
  | given m => exact fun _ => given _ m
  | rules _ sub d ih =>
    exact fun h => d.sound ⟨ρ, fun c n e => h c n (sub c n e), v⟩ fun ψ m => ih ψ m h
  | cases c _ _ ih => exact fun h => ih (ρ c) (Settled.also_extends h c)

end Lative

/-! ## Every tree is what the user sees of one in which all choices have their own numbers -/

mutual
theorem Tree.Whole.full : {t : Tree} → t.Whole → t.Full
  | .stop, _ => trivial
  | .step _ next, h => Tree.Whole.full (t := next) h
  | .choice _ _ _, h => ⟨h.1, h.2.2.full⟩
  | .event _ _ _, h => ⟨h.1, h.2.full⟩
theorem Forest.Whole.full : {os : Forest} → os.Whole → os.Full
  | .nil, _ => trivial
  | .cons _ _ _ _, h => ⟨h.1, h.2.2.1.full, h.2.2.2.full⟩
end

mutual
theorem Tree.Full.seen (looks : Looks) : {t : Tree} → t.Full → (t.seen looks).Full
  | .stop, _ => trivial
  | .step _ next, h => Tree.Full.seen looks (t := next) h
  | .choice _ _ os, h => ⟨(os.seen_isNil looks).trans h.1, h.2.seen looks⟩
  | .event _ _ os, h => ⟨(os.seen_isNil looks).trans h.1, h.2.seen looks⟩
theorem Forest.Full.seen (looks : Looks) : {os : Forest} → os.Full → (os.seen looks).Full
  | .nil, _ => trivial
  | .cons _ _ _ _, h => ⟨h.1, h.2.1.seen looks, h.2.2.seen looks⟩
end

mutual
/-- A whole tree stays whole when its choices get other numbers of their own. -/
theorem Tree.Whole.seen {looks : Looks} (own : ∀ a b, looks a = looks b → a = b) : {t : Tree} →
    t.Whole → (t.seen looks).Whole
  | .stop, _ => trivial
  | .step _ next, h => Tree.Whole.seen own (t := next) h
  | .choice id _ os, h => by
    refine ⟨(os.seen_isNil looks).trans h.1, fun m => h.2.1 ?_, h.2.2.seen own⟩
    rw [os.seen_choices looks] at m
    obtain ⟨i, m, e⟩ := List.mem_map.mp m
    exact own _ _ e ▸ m
  | .event _ _ os, h => ⟨(os.seen_isNil looks).trans h.1, h.2.seen own⟩
theorem Forest.Whole.seen {looks : Looks} (own : ∀ a b, looks a = looks b → a = b) : {os : Forest} →
    os.Whole → (os.seen looks).Whole
  | .nil, _ => trivial
  | .cons _ _ t rest, h => by
    refine ⟨h.1, fun i m m' => ?_, h.2.2.1.seen own, h.2.2.2.seen own⟩
    rw [t.seen_choices looks] at m
    rw [rest.seen_choices looks] at m'
    obtain ⟨a, ha, rfl⟩ := List.mem_map.mp m
    obtain ⟨b, hb, e⟩ := List.mem_map.mp m'
    exact h.2.1 a ha (own _ _ e ▸ hb)
end

namespace Lative

variable {p : Plan} {V W : Vocabulary} {X Y : Kind → Type}

/-- The part as the user sees it, in the same words and with the same open ends. -/
abbrev Part.looking (looks : Looks) {k : Kind} (t : Part V X k) : Part V X k :=
  t.seen (Vocabularies.id V) looks fun _ => .var

/-- Closing the open ends with trees that have no choices, and then looking. -/
theorem Part.close_looking (looks : Looks) {v : Filling X} (none_ : ∀ s x, choices (v s x) = [])
    {k : Kind} (t : Part V X k) : (t.looking looks).close v = seenClosed looks (t.close v) := by
  induction t using Part.induct with
  | var k x => exact (seenClosed_same looks _ (none_ k x)).symm
  | stop => exact congrArg (Part.close v) (Part.seen_stop _ looks _)
  | step es t ih =>
    show Tree.step ((es.map fun e => e).map V.read) _ = Tree.step (es.map V.read) _
    rw [List.map_id']
    exact congrArg (Tree.step _) ih
  | choice id day os ih => exact congrArg (Tree.choice (looks id) day) ih
  | event id day os ih => exact congrArg (Tree.event id day) ih
  | nil => exact congrArg (Part.close v) (Part.seen_nil _ looks _)
  | cons l w t os iht ihos =>
    exact (congrArg (Part.close v) (Part.seen_cons _ looks _ l w t os)).trans
      (congr (congrArg (Forest.cons l w) iht) ihos)

theorem Part.looking_looking (looks looks' : Looks) {k : Kind} (t : Part V X k) :
    (t.looking looks).looking looks' = t.looking fun c => looks' (looks c) := by
  induction t using Part.induct with
  | var k x => rfl
  | stop => rw [Part.looking, Part.looking, Part.seen_stop, Part.seen_stop, Part.looking, Part.seen_stop]
  | step es t ih =>
    show Part.step ((es.map fun e => e).map fun e => e) _ = Part.step (es.map fun e => e) _
    rw [List.map_id', List.map_id']
    exact congrArg (Part.step es) ih
  | choice id day os ih => exact congrArg (Part.choice (looks' (looks id)) day) ih
  | event id day os ih => exact congrArg (Part.event id day) ih
  | nil => rw [Part.looking, Part.looking, Part.seen_nil, Part.seen_nil, Part.looking, Part.seen_nil]
  | cons l w t os iht ihos =>
    rw [Part.looking, Part.looking, Part.seen_cons, Part.seen_cons, Part.looking, Part.seen_cons]
    exact congr (congrArg (Part.cons l w) iht) ihos

theorem blank_choices : ∀ s (x : X s), choices (blank X s x) = []
  | .tree, _ => rfl
  | .forest, _ => rfl

/-- **Every part is what the user sees** of one in which all choices have their own numbers. -/
theorem Part.numbered {k : Kind} (t : Part V X k) : Full (t.close (blank X)) →
    ∃ (t' : Part V X k) (looks : Looks), t'.looking looks = t ∧ Whole (t'.close (blank X)) := by
  induction t using Part.induct with
  | var k x =>
    intro _
    refine ⟨.var x, fun c => c, rfl, ?_⟩
    cases k <;> trivial
  | stop => exact fun _ => ⟨.stop, fun c => c, Part.seen_stop _ _ _, trivial⟩
  | step es t ih =>
    intro full
    obtain ⟨t', looks, rfl, whole⟩ := ih full
    refine ⟨.step es t', looks, ?_, whole⟩
    show Part.step (es.map fun e => e) _ = _
    rw [List.map_id']
    rfl
  | choice c day os ih =>
    intro full
    change Tree.Full (.choice c day (os.close (blank X))) at full
    obtain ⟨os', looks, rfl, whole⟩ := ih full.2
    refine ⟨.choice 0 day (os'.looking Nat.succ), fun | 0 => c | n + 1 => looks n, ?_, ?_⟩
    · exact congrArg (Part.choice c day) (os'.looking_looking _ _)
    · have some_ := full.1
      rw [os'.close_looking looks blank_choices] at some_
      show Tree.Whole (.choice 0 day ((os'.looking Nat.succ).close (blank X)))
      rw [os'.close_looking Nat.succ blank_choices]
      refine ⟨(Forest.seen_isNil _ _).trans ((Forest.seen_isNil _ _).symm.trans some_), fun m => ?_,
        whole.seen fun _ _ => Nat.succ.inj⟩
      rw [seenClosed, Forest.seen_choices] at m
      obtain ⟨_, _, e⟩ := List.mem_map.mp m
      cases e
  | event id day os ih =>
    intro full
    change Tree.Full (.event id day (os.close (blank X))) at full
    obtain ⟨os', looks, rfl, whole⟩ := ih full.2
    refine ⟨.event id day os', looks, rfl, ?_, whole⟩
    have some_ := full.1
    rw [os'.close_looking looks blank_choices] at some_
    exact (Forest.seen_isNil _ _).symm.trans some_
  | nil => exact fun _ => ⟨.nil, fun c => c, Part.seen_nil _ _ _, trivial⟩
  | cons l w t os iht ihos =>
    intro full
    change Forest.Full (.cons l w (t.close (blank X)) (os.close (blank X))) at full
    obtain ⟨t', looks₁, rfl, whole₁⟩ := iht full.2.1
    obtain ⟨os', looks₂, rfl, whole₂⟩ := ihos full.2.2
    refine ⟨.cons l w (t'.looking fun n => 2 * n) (os'.looking fun n => 2 * n + 1),
      fun n => if n % 2 = 0 then looks₁ (n / 2) else looks₂ (n / 2), ?_, ?_⟩
    · rw [Part.looking, Part.seen_cons]
      refine congr (congrArg (Part.cons l w) ?_) ?_
      · refine (t'.looking_looking _ _).trans (congrArg (Part.looking · t') (funext fun n => ?_))
        rw [ite_eq_left (by omega), show 2 * n / 2 = n by omega]
      · refine (os'.looking_looking _ _).trans (congrArg (Part.looking · os') (funext fun n => ?_))
        rw [ite_eq_right (by omega), show (2 * n + 1) / 2 = n by omega]
    · show Forest.Whole (.cons l w ((t'.looking _).close (blank X)) ((os'.looking _).close (blank X)))
      rw [t'.close_looking _ blank_choices, os'.close_looking _ blank_choices]
      refine ⟨full.1, fun i m m' => ?_, whole₁.seen fun _ _ _ => by omega,
        whole₂.seen fun _ _ _ => by omega⟩
      rw [seenClosed, Tree.seen_choices] at m
      rw [seenClosed, Forest.seen_choices] at m'
      obtain ⟨a, _, ha⟩ := List.mem_map.mp m
      obtain ⟨b, _, hb⟩ := List.mem_map.mp m'
      omega

/-! ## What is always true can be proved -/

/-- By cases on several looks, one after the other. -/
theorem Derives.settle {Γ : List (Sentence (Part V X))} {φ : Sentence (Part V X)} : (cs : List Nat) →
    {σ : Settled} → (∀ σ' : Settled, σ.Within σ' → (∀ c ∈ cs, ∃ n, σ' c = some n) → Derives p Γ σ' φ) →
    Derives p Γ σ φ
  | [], σ, h => h σ (fun _ _ e => e) nofun
  | c :: cs, σ, h => by
    cases e : σ c with
    | some n =>
      exact settle cs fun σ' sub all => h σ' sub (List.forall_mem_cons.mpr ⟨⟨n, sub c n e⟩, all⟩)
    | none =>
      refine .cases c e fun n => settle cs fun σ' sub all => h σ' (fun i m e' => ?_)
        (List.forall_mem_cons.mpr ⟨⟨n, sub c n (ite_eq_left rfl)⟩, all⟩)
      exact sub i m (Settled.within_also e n i m e')

/-- When every look in a part is settled, only one way to pick is left. -/
theorem Settled.agree {σ : Settled} {looks : Looks} {cs : List Nat}
    (all : ∀ c ∈ cs.map looks, ∃ n, σ c = some n) {τ : Picks} (h : τ.Extends (σ.seeing looks)) :
    ∀ id ∈ cs, σ.first.seeing looks id = τ id := by
  intro id m
  obtain ⟨n, e⟩ := all _ (List.mem_map_of_mem m)
  exact (σ.first_extends _ n e).trans (h id n e).symm

/-- **What is always true can be proved.** If something is true of a part without open ends whatever the user
picks for each look, then it is proved. -/
theorem Derives.complete {Γ : List (Sentence (Part V X))} {σ : Settled} (closed : ∀ s, X s → False)
    {k : Kind} (r : Says k) (t : Part V X k) (full : Full (t.close (blank X)))
    (h : ∀ ρ : Picks, ρ.Extends σ → r.True p ρ (t.close (blank X))) : Derives p Γ σ ⟨k, r, t⟩ := by
  refine settle (choices (t.close (blank X))) fun σ' sub all => ?_
  obtain ⟨t', looks, rfl, whole⟩ := t.numbered full
  have truth := h σ'.first fun c n e => σ'.first_extends c n (sub c n e)
  rw [t'.close_looking looks blank_choices] at truth all
  rw [seenClosed_choices] at all
  have d : Proves p (σ'.seeing looks) ([] : List (Sentence (Part V X))) r t' :=
    Proves.complete closed (blank X) t' r whole fun τ hτ =>
      (r.true_same p (same_congr _ (Settled.agree all hτ))).mp
        ((r.true_same p (same_seen looks _ _)).mp truth)
  exact d.seen _ looks _ (fun _ _ e => e) fun _ m => (List.not_mem_nil m).elim

/-- Trees at the open ends may as well have their choices made. -/
theorem Part.close_made (τ : Picks) (v : Filling X) {k : Kind} (t : Part V X k) :
    madeClosed τ (t.close fun s x => madeClosed τ (v s x)) = madeClosed τ (t.close v) := by
  induction t using Part.induct with
  | var k x => exact madeClosed_same τ _ (madeClosed_choices τ _)
  | stop => rfl
  | step es t ih => exact congrArg (Tree.step _) ih
  | choice id day os ih =>
    refine (Forest.made_option τ _ _).symm.trans (Eq.trans ?_ (Forest.made_option τ _ _))
    exact congrArg (fun os => (Forest.option os (τ id)).getD Tree.stop) ih
  | event id day os ih => exact congrArg (Tree.event id day) ih
  | nil => rfl
  | cons l w t os iht ihos =>
    exact (congrArg (Forest.cons l w · _) iht).trans (congrArg (Forest.cons l w _) ihos)

/-- **What follows from promises can be proved from them,** also by a user who cannot tell all choices
apart. -/
theorem Derives.complete_open {A : View} (lists : X .forest → False)
    {Γ : List (Sentence (Part A.words X))} (promises : ∀ φ ∈ Γ, φ.IsPromise)
    (possible : ∃ M : A.Model X, M.Satisfies p Γ) (t : Part A.words X .tree)
    (full : Full (t.close (blank X))) (c : Claim)
    (follows : ∀ M : A.Model X, M.Satisfies p Γ → (Sentence.sure c t).TrueIn p M) :
    Derives p Γ A.settled (.sure c t) := by
  refine settle (choices (t.close (blank X))) fun σ' sub all => ?_
  obtain ⟨t', looks, rfl, whole⟩ := t.numbered full
  rw [t'.close_looking looks blank_choices, seenClosed_choices] at all
  -- A promise is about an open end, so it does not matter how the choices of the plan are seen.
  have same : ∀ ψ ∈ Γ, (ψ.map fun _ => Part.looking looks) = ψ := by
    intro ψ m
    obtain ⟨o, x, rfl⟩ := promises ψ m
    rfl
  have d : Proves p (σ'.seeing looks) Γ (.tree ⟨[], .sure c⟩) t' := by
    refine Proves.complete_open lists promises ?_ t' whole c fun M sat => ?_
    · obtain ⟨M, sat⟩ := possible
      refine ⟨⟨_, (σ'.seeing looks).first_extends, rests M.ends⟩, fun ψ m => ?_⟩
      obtain ⟨o, x, rfl⟩ := promises ψ m
      refine ((Says.tree o).true_same p (same_congr _ fun i hi => ?_)).mp (sat _ m)
      change i ∈ choices (M.ends .tree x).1 at hi
      rw [(M.ends .tree x).2] at hi
      cases hi
    · let N : A.Model X := ⟨σ'.first, fun c n e => σ'.first_extends c n (sub c n e),
        fun s x => ⟨madeClosed M.picks (M.ends s x), madeClosed_choices _ _⟩⟩
      have holds := (Sentence.trueIn_iff N _).mp (follows N fun ψ m => by
        obtain ⟨o, x, rfl⟩ := promises ψ m
        exact ((Says.tree o).true_same p (same_made M.picks _ _)).mpr (sat _ m))
      have none_ : ∀ s x, choices (rests N.ends s x) = [] := fun s x => (N.ends s x).2
      change (Says.tree ⟨[], .sure c⟩).True p σ'.first ((t'.looking looks).close (rests N.ends)) at holds
      rw [t'.close_looking looks none_] at holds
      have holds := (Says.true_same p _ (same_seen looks _ _)).mp holds
      have holds := (Says.true_same p _ (same_congr _ fun i hi => Settled.agree all M.keeps i (by
        rw [show choices (t'.close (blank X)) = Tree.choices (t'.close (blank X)) from rfl,
          ← t'.close_choices lists (rests N.ends) (none_ .tree)]
        exact hi))).mp holds
      have holds := (Says.true_same p _ (same_made M.picks (fun _ => 0) _)).mpr holds
      rw [show rests N.ends = fun s x => madeClosed M.picks (M.ends s x) from rfl, t'.close_made] at holds
      exact (Says.true_same p _ (same_made M.picks (fun _ => 0) _)).mp holds
  exact d.seen _ looks _ (fun _ _ e => e) fun ψ m => .given ((same ψ m).symm ▸ m)

end Lative

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Alike.lean -/

section

/-!
# Choices that look alike: what the logic proves and what the program answers

The headline theorems about `Plan.alike`.
-/

namespace Rainproof

open Lative

/-! ## The logic -/

/-- **The logic of alike choices is sound.** Where everything that is given is true, everything that is proved
from it is true. This covers every way in which choices may look alike, and plans with open ends. -/
theorem alike_sound (p : Plan) : p.alike.Sound := by
  intro a M Γ Δ x h φ m
  have ⟨proved, given⟩ := Truth.sets_and.mp h
  exact (Sentence.trueIn_iff M φ).mpr <| (proved φ m).sound (rests M.ends)
    (fun ψ m => (Sentence.trueIn_iff M ψ).mp (given ψ m)) M.keeps

/-- **It is complete where nothing is open.** What is true whatever the user picks for each look can be proved
from nothing. -/
theorem alike_complete (p : Plan) (a : AlikeContext) (closed : ∀ s, a.vars s → False)
    (Δ : List (Sentence (Part a.sign.words a.vars)))
    (full : ∀ φ ∈ Δ, Full (φ.term.close (blank a.vars))) : p.alike.Complete (a := a) [] Δ := by
  intro c _ always x h φ m
  refine Derives.complete closed φ.says φ.term (full φ m) fun ρ hρ => ?_
  let M : a.sign.Model a.vars := ⟨ρ, hρ, fun s x => (closed s x).elim⟩
  have true_ := (Sentence.trueIn_iff M φ).mp <| always M x
    (Truth.sets_and.mpr ⟨h, fun _ none_ => (List.not_mem_nil none_).elim⟩) φ m
  rwa [show rests M.ends = blank a.vars from funext fun s => funext fun x => (closed s x).elim] at true_

/-- **What follows from promises can be proved from them,** also when choices look alike. -/
theorem alike_complete_open (p : Plan) (a : AlikeContext) (lists : a.vars .forest → False)
    (Γ : List (Sentence (Part a.sign.words a.vars))) (promises : ∀ φ ∈ Γ, φ.IsPromise) (c : Claim)
    (t : Part a.sign.words a.vars .tree) (full : Full (t.close (blank a.vars))) :
    p.alike.Complete (a := a) Γ [.sure c t] := by
  intro d possible always x h φ m
  rw [List.mem_singleton.mp m]
  obtain ⟨M, sat⟩ := possible x h
  exact Derives.complete_open lists promises ⟨M, sat⟩ t full c fun N keep =>
    always N x (Truth.sets_and.mpr ⟨h, keep⟩) _ (List.mem_singleton.mpr rfl)

/-! ## What is proved about the whole plan -/

theorem provedSeeing_iff_derives (p : Plan) (looks : Looks) (σ : Settled) (x : Cents)
    (φ : Sentence (Part .items NoEnds)) :
    p.ProvedSeeing looks σ x φ ↔
      Derives (p.spend x) [] σ (φ.map fun _ => Part.looking looks) := by
  refine (iff_of_eq (congrArg (DerivesAll (p.spend x) σ []) (alike_translate (sight looks σ) [φ]))).trans ?_
  exact ⟨fun h => h _ (List.mem_singleton.mpr rfl), fun h ψ m => by
    rw [List.mem_singleton.mp m]; exact h⟩

/-- **Proved means true for everybody who picks by looks.** An outlook `o` says that a claim is sure, that it may
fail, or between which numbers an average lies. It is proved about the plan exactly when it is right whatever
the user picks for each look. -/
theorem alike_proved (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) (o : Outlook) :
    p.ProvedSeeing looks σ x ⟨.tree, .tree o, p.term⟩ ↔
      ∀ ρ : Picks, ρ.Extends σ → o.On (p.spend x) (p.tree.paths (ρ.seeing looks)) := by
  have closed : ∀ s, NoEnds s → False := fun _ => nofun
  have same : (p.term.looking looks).close (blank NoEnds) = p.tree.seen looks :=
    (p.term.close_looking looks blank_choices).trans (congrArg (Tree.seen looks) (close_ofTree _ p.tree))
  rw [provedSeeing_iff_derives]
  constructor
  · intro d ρ hρ
    have true_ := d.sound (blank NoEnds) (fun _ m => (List.not_mem_nil m).elim) hρ
    change o.On (p.spend x) (Tree.paths ρ ((p.term.looking looks).close (blank NoEnds))) at true_
    rwa [same, Tree.seen_paths] at true_
  · intro true_
    refine Derives.complete closed (.tree o) (p.term.looking looks) ?_ fun ρ hρ => ?_
    · rw [same]
      exact (Plan.whole h).full.seen looks
    · rw [same, Says.True, Tree.seen_paths]
      exact true_ ρ hρ

theorem Plan.seeing_sure (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) (c : Claim) :
    p.ProvedSeeing looks σ x (.sure c p.term) ↔ ∀ ρ : Picks, ρ.Extends σ →
      ∀ b ∈ (p.spend x).branches (ρ.seeing looks), c.Holds (p.spend x) b :=
  (alike_proved p h looks σ x _).trans <| forall_congr' fun ρ =>
    imp_congr Iff.rfl (sure_on (p.spend x) (ρ.seeing looks) c)

theorem Plan.not_seeing_risk (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) (c : Claim) :
    ¬ p.ProvedSeeing looks σ x (.risk c p.term) ↔ ∃ ρ : Picks, ρ.Extends σ ∧
      ∀ b ∈ (p.spend x).branches (ρ.seeing looks), c.Holds (p.spend x) b := by
  rw [Sentence.risk, alike_proved p h]
  simp only [Classical.not_forall, exists_prop]
  refine exists_congr fun ρ => and_congr Iff.rfl ((not_congr (risk_on (p.spend x) _ c)).trans ?_)
  simp only [not_exists, not_and, Classical.not_not]

/-! ## What changes when choices look alike -/

mutual
/-- If no way meets two choices that look alike, each single way can be taken by picking by looks. -/
theorem Tree.path_by_looks {looks : Looks} {σ : Settled} {τ : Picks} (h : τ.Extends (σ.seeing looks)) :
    (t : Tree) → t.NeverTwice looks → ∀ q ∈ t.paths τ,
      ∃ ρ : Picks, ρ.Extends σ ∧ q ∈ t.paths (ρ.seeing looks)
  | .stop, _, q, m => ⟨σ.first, σ.first_extends, m⟩
  | .step items next, once, q, m => by
    obtain ⟨r, hr, rfl⟩ := List.mem_map.mp m
    obtain ⟨ρ, hρ, m⟩ := next.path_by_looks h once r hr
    exact ⟨ρ, hρ, List.mem_map_of_mem m⟩
  | .choice id _ os, once, q, m => by
    obtain ⟨ρ, hρ, m⟩ := os.picked_by_looks h once.2 (τ id) q m
    refine ⟨fun c => if c = looks id then τ id else ρ c, fun c n e => ?_, ?_⟩
    · show (if c = looks id then _ else _) = _
      split
      · rename_i same; exact h id n (by rw [Settled.seeing, ← same]; exact e)
      · exact hρ c n e
    · show q ∈ os.picked _ (if looks id = looks id then _ else _)
      rw [ite_eq_left rfl]
      have same : os.picked (Picks.seeing (fun c => if c = looks id then τ id else ρ c) looks) (τ id) =
          os.picked (ρ.seeing looks) (τ id) :=
        os.picked_congr fun i hi => ite_eq_right (once.1 i hi)
      rwa [same]
  | .event _ _ os, once, q, m => by
    rw [Tree.paths] at m
    split at m
    · rename_i none_
      exact ⟨σ.first, σ.first_extends, by rw [Tree.paths, ite_eq_left none_]; exact m⟩
    · rename_i some_
      obtain ⟨ρ, hρ, m⟩ := os.outcome_by_looks h once _ q m
      exact ⟨ρ, hρ, by rw [Tree.paths, ite_eq_right some_]; exact m⟩
theorem Forest.picked_by_looks {looks : Looks} {σ : Settled} {τ : Picks} (h : τ.Extends (σ.seeing looks)) :
    (os : Forest) → os.NeverTwice looks → (n : Nat) → ∀ q ∈ os.picked τ n,
      ∃ ρ : Picks, ρ.Extends σ ∧ q ∈ os.picked (ρ.seeing looks) n
  | .nil, _, _, q, m => ⟨σ.first, σ.first_extends, m⟩
  | .cons _ _ t rest, once, n, q, m => by
    rw [Forest.picked] at m
    split at m
    · rename_i here
      obtain ⟨r, hr, rfl⟩ := List.mem_map.mp m
      obtain ⟨ρ, hρ, m⟩ := t.path_by_looks h once.1 r hr
      exact ⟨ρ, hρ, by rw [Forest.picked, ite_eq_left here]; exact List.mem_map_of_mem m⟩
    · rename_i more
      obtain ⟨ρ, hρ, m⟩ := rest.picked_by_looks h once.2 _ q m
      exact ⟨ρ, hρ, by rw [Forest.picked, ite_eq_right more]; exact m⟩
theorem Forest.outcome_by_looks {looks : Looks} {σ : Settled} {τ : Picks} (h : τ.Extends (σ.seeing looks)) :
    (os : Forest) → os.NeverTwice looks → (total : Nat) → ∀ q ∈ os.outcomes τ total,
      ∃ ρ : Picks, ρ.Extends σ ∧ q ∈ os.outcomes (ρ.seeing looks) total
  | .cons _ _ t rest, once, total, q, m => by
    rw [Forest.outcomes] at m
    rcases List.mem_append.mp m with m | m
    · obtain ⟨r, hr, rfl⟩ := List.mem_map.mp m
      obtain ⟨ρ, hρ, m⟩ := t.path_by_looks h once.1 r hr
      exact ⟨ρ, hρ, by rw [Forest.outcomes]; exact List.mem_append_left _ (List.mem_map_of_mem m)⟩
    · obtain ⟨ρ, hρ, m⟩ := rest.outcome_by_looks h once.2 _ q m
      exact ⟨ρ, hρ, by rw [Forest.outcomes]; exact List.mem_append_right _ m⟩
end

/-- **What changes when choices look alike.** Everything that is proved for a user who can tell all choices
apart stays proved. If no two choices of the plan look alike, nothing else is proved. If some do, but no way
through the plan meets two of them, nothing else is proved about what holds on every branch. -/
theorem alike_changes (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) (x : Cents) :
    (∀ φ, p.Proved (σ.seeing looks) x φ → p.ProvedSeeing looks σ x φ) ∧
    ((∀ a ∈ p.tree.choices, ∀ b ∈ p.tree.choices, looks a = looks b → a = b) → ∀ o : Outlook,
      (p.ProvedSeeing looks σ x ⟨.tree, .tree o, p.term⟩ ↔
        p.Proved (σ.seeing looks) x ⟨.tree, .tree o, p.term⟩)) ∧
    (p.tree.NeverTwice looks → ∀ c : Claim,
      (p.ProvedSeeing looks σ x (.sure c p.term) ↔ p.Proved (σ.seeing looks) x (.sure c p.term))) := by
  have keeps (φ : Sentence (Part .items NoEnds)) (proved : p.Proved (σ.seeing looks) x φ) :
      p.ProvedSeeing looks σ x φ :=
    (provedSeeing_iff_derives p looks σ x φ).mpr <|
      (proved φ (List.mem_singleton.mpr rfl)).seen _ looks _ (fun _ _ e => e)
        fun _ m => (List.not_mem_nil m).elim
  refine ⟨keeps, fun own o => ⟨fun proved => ?_, keeps _⟩, fun once c => ⟨fun proved => ?_, keeps _⟩⟩
  · rw [p.proved_iff (Plan.whole h)]
    intro τ hτ
    let ρ : Picks := fun c => (σ c).getD (((p.tree.choices.find? fun i => looks i = c).map τ).getD 0)
    have hρ : ρ.Extends σ := fun c n e => by simp [ρ, e]
    have true_ := (alike_proved p h looks σ x o).mp proved ρ hρ
    rwa [p.tree.paths_congr (τ' := τ) fun id m => ?_] at true_
    show ρ (looks id) = τ id
    cases e : σ (looks id) with
    | some n => exact (hρ _ n e).trans (hτ id n e).symm
    | none =>
      cases found : p.tree.choices.find? fun i => looks i = looks id with
      | none => exact absurd (List.find?_eq_none.mp found id m) (by simp)
      | some i =>
        have := own i (List.mem_of_find?_eq_some found) id m (by simpa using List.find?_some found)
        simp [ρ, e, found, this]
  · rw [p.proved_sure (Plan.whole h)]
    intro τ hτ b hb
    obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hb
    obtain ⟨ρ, hρ, m⟩ := p.tree.path_by_looks hτ once q hq
    exact (p.seeing_sure h looks σ x c).mp proved ρ hρ _ (List.mem_map_of_mem m)

mutual
/-- Another rate changes no choice. -/
theorem Tree.NeverTwice.mapFacts {looks : Looks} (f : Fact → Fact) : {t : Tree} → t.NeverTwice looks →
    (t.mapFacts f).NeverTwice looks
  | .stop, once => once
  | .step _ next, once => Tree.NeverTwice.mapFacts f (t := next) once
  | .choice _ _ os, once => ⟨os.mapFacts_choices f ▸ once.1, once.2.mapFacts f⟩
  | .event _ _ os, once => Forest.NeverTwice.mapFacts f (os := os) once
theorem Forest.NeverTwice.mapFacts {looks : Looks} (f : Fact → Fact) : {os : Forest} → os.NeverTwice looks →
    (os.mapFacts f).NeverTwice looks
  | .nil, once => once
  | .cons _ _ _ _, once => ⟨once.1.mapFacts f, once.2.mapFacts f⟩
end

theorem Plan.neverTwice_at {looks : Looks} : (ranges : List Range) → (rates : List Rat) → {p : Plan} →
    p.tree.NeverTwice looks → (p.at ranges rates).tree.NeverTwice looks
  | [], _, _, once | _ :: _, [], _, once => once
  | r :: ranges, x :: rates, p, once => by
    refine Plan.neverTwice_at ranges rates (p := p.withRate x r.rate) ?_
    cases r.rate with
    | exchange _ => exact once
    | loan _ => exact once.mapFacts _

/-- **The same branches can happen when choices look alike,** at any rates, if no way through the plan meets two of
them. So what holds on every branch, whatever the user chooses later, is the same as for somebody who can tell all
choices apart. This covers check 8 too. -/
theorem alike_branches (p : Plan) (looks : Looks) (once : p.tree.NeverTwice looks) (σ : Settled)
    (ranges : List Range) (rates : List Rat) (b : Branch) :
    (∃ ρ : Picks, ρ.Extends σ ∧ b ∈ (p.at ranges rates).branches (ρ.seeing looks)) ↔
      ∃ τ : Picks, τ.Extends (σ.seeing looks) ∧ b ∈ (p.at ranges rates).branches τ := by
  refine ⟨fun ⟨ρ, hρ, hb⟩ => ⟨ρ.seeing looks, hρ.seeing looks, hb⟩, fun ⟨τ, hτ, hb⟩ => ?_⟩
  obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hb
  obtain ⟨ρ, hρ, m⟩ := Tree.path_by_looks hτ _ (Plan.neverTwice_at ranges rates once) q hq
  exact ⟨ρ, hρ, List.mem_map_of_mem m⟩

/-! ## The checks -/

/-- **The checks are exact when choices look alike.** They say what the user can reach with the right choices, if
they pick the same at choices that look alike. -/
theorem alike_checks (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) :
    (withAlikeChoices p looks σ = true ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ NeverBroke p (ρ.seeing looks)) ∧
    (∀ x, x ≤ safeAlike p looks σ ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ NeverBroke (p.spend x) (ρ.seeing looks)) ∧
    (∀ x, x ≤ safeOwnAlike p looks σ ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ NeverOverdrawn (p.spend x) (ρ.seeing looks)) ∧
    (∀ least, least ≤ worstAlike p looks σ ↔
      ∃ ρ : Picks, ρ.Extends σ ∧ ∀ b ∈ p.branches (ρ.seeing looks), least ≤ b.final) ∧
    (rulesAlike p looks σ = true ↔ ∃ ρ : Picks, ρ.Extends σ ∧ RulesHold p (ρ.seeing looks)) :=
  ⟨withAlikeChoices_iff p h looks σ, safeAlike_iff p h looks σ, safeOwnAlike_iff p h looks σ,
    worstAlike_iff p h looks σ, rulesAlike_iff p h looks σ⟩

/-- **Check 9 is exact when choices look alike.** The picks that are found keep what is settled, they are allowed,
and no other allowed picks do better. If none are found, none are allowed. -/
theorem alike_best (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (looks : Looks) (σ : Settled) :
    (∀ ρ, bestAlike g p wishes looks σ = some ρ → ρ.Extends σ ∧ g.Allowed p (ρ.seeing looks) ∧
      ∀ ρ' : Picks, ρ'.Extends σ → g.Allowed p (ρ'.seeing looks) →
        g.score p wishes (ρ'.seeing looks) ≤ g.score p wishes (ρ.seeing looks)) ∧
    (bestAlike g p wishes looks σ = none →
      ∀ ρ : Picks, ρ.Extends σ → ¬ g.Allowed p (ρ.seeing looks)) :=
  ⟨bestAlike_some g p h wishes looks σ, bestAlike_none g p h wishes looks σ⟩

/-- **The checks answer what can be proved, also when choices look alike.** *With the right choices* is: that the
claim may fail is not proved. *No plan is found* is: it is proved that what the goal asks may fail. -/
theorem alike_checks_proved (p : Plan) (h : p.valid) (looks : Looks) (σ : Settled) :
    (withAlikeChoices p looks σ = true ↔ ¬ p.ProvedSeeing looks σ 0 (.risk .neverBroke p.term)) ∧
    (∀ x, x ≤ safeAlike p looks σ ↔ ¬ p.ProvedSeeing looks σ x (.risk .neverBroke p.term)) ∧
    (∀ x, x ≤ safeOwnAlike p looks σ ↔ ¬ p.ProvedSeeing looks σ x (.risk .neverOverdrawn p.term)) ∧
    (∀ least, least ≤ worstAlike p looks σ ↔ ¬ p.ProvedSeeing looks σ 0 (.risk (.endsWith least) p.term)) ∧
    (rulesAlike p looks σ = true ↔ ¬ p.ProvedSeeing looks σ 0 (.risk (.keeps p.rules) p.term)) ∧
    (∀ g wishes, bestAlike g p wishes looks σ = none ↔
      p.ProvedSeeing looks σ 0 (.risk (g.claim p) p.term)) := by
  simp only [p.not_seeing_risk h, spend_zero]
  refine ⟨withAlikeChoices_iff p h looks σ, safeAlike_iff p h looks σ, safeOwnAlike_iff p h looks σ,
    worstAlike_iff p h looks σ, rulesAlike_iff p h looks σ, fun g wishes => ?_⟩
  have allowed (τ : Picks) : (∀ b ∈ p.branches τ, (g.claim p).Holds p b) ↔ g.Allowed p τ := by
    cases g with
    | richest | freest =>
      exact ⟨fun all => ⟨fun b m => (all b m).2, fun b m => (all b m).1⟩,
        fun ⟨a, c⟩ b m => ⟨c b m, a b m⟩⟩
    | leastRisk | safest => exact ⟨fun all => ⟨all, trivial⟩, fun all => all.1⟩
  have key := p.not_seeing_risk h looks σ 0 (g.claim p)
  simp only [spend_zero, allowed] at key
  constructor
  · intro none_
    exact Classical.byContradiction fun no =>
      have ⟨ρ, hρ, yes⟩ := key.mp no
      bestAlike_none g p h wishes looks σ none_ ρ hρ yes
  · intro proved
    cases found : bestAlike g p wishes looks σ with
    | none => rfl
    | some ρ =>
      have ⟨hρ, yes, _⟩ := bestAlike_some g p h wishes looks σ ρ found
      exact absurd proved (key.mpr ⟨ρ, hρ, yes⟩)

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/Lative/Logic.lean -/

section

/-!
# The logic of a plan: what it proves and what the program answers

The headline theorems about `Plan.logic`. They say in the words of `Rainproof/Lative/Logic.lean` what the
other files of this folder prove.
-/

namespace Rainproof

open Lative

/-- **The logic of a plan is sound.** Where everything that is given is true, everything that is proved from
it is true. This covers every sentence about every part, with or without open ends. -/
theorem logic_sound (p : Plan) (σ : Settled) : (p.logic σ).Sound := by
  intro a M Γ Δ x h φ m
  have ⟨proved, given⟩ := Truth.sets_and.mp h
  exact Proves.sound M given (proved φ m)

/-- **The logic of a plan is complete where nothing is open.** What is true whatever the user picks can
be proved from nothing. -/
theorem logic_complete (p : Plan) (σ : Settled) (a : PlanContext) (closed : ∀ s, a.vars s → False)
    (Δ : List (Sentence (Part a.sign a.vars)))
    (whole : ∀ φ ∈ Δ, Whole (φ.term.close (blank a.vars))) :
    (p.logic σ).Complete (a := a) [] Δ := by
  intro c _ always x h φ m
  refine Proves.complete closed (blank a.vars) _ _ (whole φ m) fun τ hτ => ?_
  exact always ⟨τ, hτ, blank a.vars⟩ x (Truth.sets_and.mpr ⟨h, fun _ none_ =>
    (List.not_mem_nil none_).elim⟩) φ m

/-- **What follows from promises can be proved from them.** Several people promise things about the open
ends of a plan, and they can keep these promises. If a claim then holds in the whole plan, however they
keep them, it is proved from the promises. -/
theorem logic_complete_open (p : Plan) (σ : Settled) (a : PlanContext)
    (lists : a.vars .forest → False) (Γ : List (Sentence (Part a.sign a.vars)))
    (promises : ∀ φ ∈ Γ, φ.IsPromise) (c : Claim) (t : Part a.sign a.vars .tree)
    (whole : Whole (t.close (blank a.vars))) :
    (p.logic σ).Complete (a := a) Γ [.sure c t] := by
  intro d possible always x h φ m
  rw [List.mem_singleton.mp m]
  obtain ⟨M, sat⟩ := possible x h
  exact Proves.complete_open lists promises ⟨M, sat⟩ t whole c fun N keep =>
    always N x (Truth.sets_and.mpr ⟨h, keep⟩) _ (List.mem_singleton.mpr rfl)

/-- **What each part must promise is exact.** When the parts that several people made are put together, a
claim about the whole plan is as true as the promises that `Part.needs` lists, taken together. No promise
is missing, and none asks for more than the claim needs. -/
theorem parts_exact (p : Plan) (σ : Settled) {a b : PlanContext} (lists : a.vars .forest → False)
    (closed : ∀ s, b.vars s → False) (f : a.Map b) (c : Claim) (t : Part a.sign a.vars .tree)
    (whole : Whole ((t.fill f.sign f.vars).close (blank b.vars))) :
    (p.logic σ).entailment.proves [] ((p.logic σ).translate f [.sure c t]) =
      (p.logic σ).entailment.proves [] ((p.logic σ).translate f (t.needs σ c)) := by
  funext x
  have exact_ := Part.needs_exact (p := p.spend x) (σ := σ) lists closed (blank b.vars) f.sign f.vars c t
    whole
  refine propext (Iff.trans ?_ (exact_.trans ?_))
  · refine (iff_of_eq (congrArg (ProvesAll (p.spend x) σ []) (translate_eq f [.sure c t]))).trans ?_
    exact ⟨fun h => h _ (List.mem_singleton.mpr rfl), fun h φ m => by
      rw [List.mem_singleton.mp m]; exact h⟩
  · exact iff_of_eq (congrArg (ProvesAll (p.spend x) σ []) (translate_eq f (t.needs σ c))).symm

/-- **The checks answer what can be proved.** *Whatever the user chooses later* is: the claim is proved.
*With the right choices* is: that the claim may fail is not proved. What is safe to spend is how far the
truth value of "never broke" reaches. -/
theorem checks_proved (p : Plan) (h : p.valid) (σ : Settled) :
    (always p σ = true ↔ p.Proved σ 0 (.sure .neverBroke p.term)) ∧
    (withRightChoices p σ = true ↔ ¬ p.Proved σ 0 (.risk .neverBroke p.term)) ∧
    (∀ x, x ≤ safeAlways p σ ↔ p.Proved σ x (.sure .neverBroke p.term)) ∧
    (∀ x, x ≤ safeRight p σ ↔ ¬ p.Proved σ x (.risk .neverBroke p.term)) ∧
    (∀ x, x ≤ safeOwnAlways p σ ↔ p.Proved σ x (.sure .neverOverdrawn p.term)) ∧
    (∀ x, x ≤ safeOwnRight p σ ↔ ¬ p.Proved σ x (.risk .neverOverdrawn p.term)) ∧
    (∀ least, least ≤ worstAlways p σ ↔ p.Proved σ 0 (.sure (.endsWith least) p.term)) ∧
    (∀ least, least ≤ worstRight p σ ↔ ¬ p.Proved σ 0 (.risk (.endsWith least) p.term)) ∧
    (rulesAlways p σ = true ↔ p.Proved σ 0 (.sure (.keeps p.rules) p.term)) ∧
    (rulesRight p σ = true ↔ ¬ p.Proved σ 0 (.risk (.keeps p.rules) p.term)) :=
  ⟨always_proved p h σ, withRightChoices_proved p h σ, safeAlways_proved p h σ, safeRight_proved p h σ,
    safeOwnAlways_proved p h σ, safeOwnRight_proved p h σ, worstAlways_proved p h σ,
    worstRight_proved p h σ, rulesAlways_proved p h σ, rulesRight_proved p h σ⟩

/-- **The same when every choice is made,** for the chance of going broke, average final money and
debts. -/
theorem settled_checks_proved (p : Plan) (h : p.valid) (τ : Picks) :
    (∀ low high, low ≤ chanceBroke p τ ∧ chanceBroke p τ ≤ high ↔
      p.Proved τ.settled 0 (.average (.fails .neverBroke) low high p.term)) ∧
    (∀ low high, low ≤ average p τ ∧ average p τ ≤ high ↔
      p.Proved τ.settled 0 (.average .final low high p.term)) ∧
    (∀ id, paidInPlan p τ id = true ↔ p.Proved τ.settled 0 (.sure (.paid id) p.term)) ∧
    (∀ id, clears p τ id = true ↔ p.Proved τ.settled 0 (.sure (.clears id) p.term)) :=
  ⟨fun low high => (chanceBroke_proved p h τ low high).symm,
    fun low high => (average_proved p h τ low high).symm, paidInPlan_proved p h τ, clears_proved p h τ⟩

/-- **Any rate in the range.** A yes means that the claim is proved at every rate. A no comes with rates
at which it is not. -/
theorem range_proved (p : Plan) (h : p.valid) (ranges : List Range) (valid : ∀ r ∈ ranges, r.valid)
    (σ : Settled) (least : Cents) :
    (checkRange p ranges σ least = .yes → ∀ rates, Inside ranges rates →
      (p.at ranges rates).Proved σ 0 (.sure ((p.at ranges rates).good least) (p.at ranges rates).term)) ∧
    ∀ rates, checkRange p ranges σ least = .no rates → Inside ranges rates ∧
      ¬ (p.at ranges rates).Proved σ 0
        (.sure ((p.at ranges rates).good least) (p.at ranges rates).term) :=
  ⟨checkRange_yes_proved p h ranges valid σ least, checkRange_no_proved p h ranges σ least⟩

/-- **No plan is found only when there is none.** It is then proved that, whatever the user picks, what the
goal asks may fail. -/
theorem best_none_proved (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled) :
    best g p wishes σ = none ↔ p.Proved σ 0 (.risk (g.claim p) p.term) :=
  bestNone_proved g p h wishes σ

end Rainproof

end

/- ========================================================================== -/
/- Rainproof/Proofs/ProofFile.lean -/

section

/-!
# What a proof file uses

A proof file holds one plan and one theorem for each answer about it. Most of them follow from the
headline theorems in one step. These are the others: they turn an answer that names a branch, or the
best plan, into a statement about what the plan means.
-/

namespace Rainproof

/-- A no from check 1, with the branch by its labels, the day and the missing amount. -/
theorem broke_on {p : Plan} {σ : Picks} {trail : List String} {day : Day} {short : Cents}
    (h : (firstFail p σ).map (fun f => (f.branch.trail, f.day, f.short)) = some (trail, day, short)) :
    ∃ b ∈ p.branches σ, b.trail = trail ∧ p.start ≤ day ∧ day ≤ p.stop ∧
      b.low day = p.floor - short ∧ 0 < short := by
  obtain ⟨f, e, same⟩ := Option.map_eq_some_iff.mp h
  simp only [Prod.mk.injEq] at same
  obtain ⟨rfl, rfl, rfl⟩ := same
  exact ⟨f.branch, (firstFail_some p σ f e).1, rfl, (firstFail_some p σ f e).2⟩

/-- A no from check 7, with the branch by its labels, the week and the number of the rule. -/
theorem broken_in {p : Plan} {σ : Picks} {trail : List String} {week : Week} {rule : Rule}
    (h : (firstBroken p σ).map (fun (b, w, r) => (b.trail, w, r)) = some (trail, week, rule)) :
    ∃ b ∈ p.branches σ, b.trail = trail ∧ week ∈ p.weeks ∧ rule ∈ p.rules ∧ ¬ rule.Holds b week := by
  obtain ⟨⟨b, w, r⟩, e, same⟩ := Option.map_eq_some_iff.mp h
  simp only [Prod.mk.injEq] at same
  obtain ⟨rfl, rfl, rfl⟩ := same
  have ⟨one, two, three, four⟩ := firstBroken_some p σ b w r e
  exact ⟨b, one, rfl, two, three, four⟩

/-- Whether some choices may be used for a goal, by the exact checks. -/
def Goal.allows (g : Goal) (p : Plan) (τ : Picks) : Bool :=
  checkRules p τ && match g with
    | .richest | .freest => checkNeverBroke p τ
    | .leastRisk | .safest => true

theorem Goal.allows_sound (g : Goal) (p : Plan) (τ : Picks) (yes : g.allows p τ) :
    g.Allowed p τ := by
  simp only [Goal.allows, Bool.and_eq_true] at yes
  refine ⟨(checkRules_iff p τ).mp yes.1, ?_⟩
  cases g with
  | richest | freest => exact (checkNeverBroke_iff p τ).mp yes.2
  | leastRisk | safest => trivial

/-- The score of some choices as the program adds it up, or `none` if they are not allowed. -/
def Goal.scoreOf (g : Goal) (p : Plan) (wishes : List Wish) (τ : Picks) : Option Rat :=
  if g.allows p τ then some (p.tree.total g.join τ (g.worth p p.weeks wishes).score) else none

/-- The best score that the program finds in the whole tree. -/
def Goal.top (g : Goal) (p : Plan) (wishes : List Wish) : Option Rat :=
  (p.tree.best g.join (fun _ => none) (g.worth p p.weeks wishes)).map (·.score)

/-- **Check 9 for choices that are known.** If their score is the best that there is, no other
allowed choices do better. -/
theorem best_of (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (τ : Picks) (x : Rat)
    (own : g.scoreOf p wishes τ = some x) (top : g.top p wishes = some x) :
    g.Allowed p τ ∧ g.score p wishes τ = x ∧
      ∀ ρ : Picks, g.Allowed p ρ → g.score p wishes ρ ≤ x := by
  have key := p.tree.best_best g.join (fun _ => none) (g.worth p p.weeks wishes)
    (Plan.valid_parts h).2.2.1
  simp only [Goal.top, Option.map_eq_some_iff] at top
  obtain ⟨b, e, rfl⟩ := top
  rw [e] at key
  simp only [Goal.scoreOf] at own
  split at own
  · rename_i ok
    have allowed := g.allows_sound p τ ok
    refine ⟨allowed, ?_, fun ρ yes => ?_⟩
    · rw [← g.total_eq p h wishes τ allowed]; exact Option.some.inj own
    · rw [← g.total_eq p h wishes ρ yes]
      exact key.2.2 ρ (fun _ _ no => by cases no) ((g.allowed_iff p wishes ρ).mpr yes)
  · cases own

end Rainproof

end

/- ========================================================================== -/
/- What the page adds -/

section

/-!
# What the page adds

This module is not part of Rainproof. It belongs to the version of Rainproof that is only a page, and nothing in the
modules above depends on it.

Rainproof's own proof files say which choices are best once every choice is made. The page also writes down a best
policy while choices are open, and proves that no other one does better. And because the page works its answers out in
TypeScript, `report` prints the same answers as Lean works them out, so that the two can be compared.
-/

namespace Rainproof

/-! ## Best policies while choices are open

A plan is a Markov decision process: a choice is a state with one action for each option, an event is a state in which
chance moves, and `Picks` are the policies. `Tree.best` finds a best one by backward induction. -/

/-- A policy that is written as a list keeps the picks that the user has made. -/
theorem listed_extends (settled all : List (Nat × Nat))
    (same : settled.all (fun x => (all.lookup x.1).getD 0 == x.2) = true) :
    Picks.Extends (fun id => (all.lookup id).getD 0) (fun id => settled.lookup id) := by
  intro id n h
  obtain ⟨before, after, e, _⟩ := List.lookup_eq_some_iff.mp h
  have := List.all_eq_true.mp same (id, n) (by simp [e])
  simpa using this

/-- The best score of the policies that keep what is settled, or `none` if the goal allows none of them. -/
def Goal.topFrom (g : Goal) (p : Plan) (wishes : List Wish) (σ : Settled) : Option Rat :=
  (p.tree.best g.join σ (g.worth p p.weeks wishes)).map (·.score)

/-- **A best policy.** If a policy keeps what is settled and has the best score, no other one that does so is
better. -/
theorem best_from (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled) (τ : Picks)
    (x : Rat) (keeps : τ.Extends σ) (own : g.scoreOf p wishes τ = some x)
    (top : g.topFrom p wishes σ = some x) :
    τ.Extends σ ∧ g.Allowed p τ ∧ g.score p wishes τ = x ∧
      ∀ ρ : Picks, ρ.Extends σ → g.Allowed p ρ → g.score p wishes ρ ≤ x := by
  have key := p.tree.best_best g.join σ (g.worth p p.weeks wishes) (Plan.valid_parts h).2.2.1
  simp only [Goal.topFrom, Option.map_eq_some_iff] at top
  obtain ⟨b, e, rfl⟩ := top
  rw [e] at key
  simp only [Goal.scoreOf] at own
  split at own
  · rename_i ok
    have allowed := g.allows_sound p τ ok
    refine ⟨keeps, allowed, ?_, fun ρ hρ yes => ?_⟩
    · rw [← g.total_eq p h wishes τ allowed]; exact Option.some.inj own
    · rw [← g.total_eq p h wishes ρ yes]
      exact key.2.2 ρ hρ ((g.allowed_iff p wishes ρ).mpr yes)
  · cases own

/-- **No policy.** If none is found, the goal allows none, and the logic of the plan proves that what the goal asks may
fail, whatever the user picks. -/
theorem none_from (g : Goal) (p : Plan) (h : p.valid) (wishes : List Wish) (σ : Settled)
    (nothing : g.topFrom p wishes σ = none) :
    (∀ ρ : Picks, ρ.Extends σ → ¬ g.Allowed p ρ) ∧ p.Proved σ 0 (.risk (g.claim p) p.term) := by
  have none_ : best g p wishes σ = none := by
    simpa [Goal.topFrom, best, Option.map_eq_none_iff] using nothing
  exact ⟨best_none g p h wishes σ none_, (bestNone_proved g p h wishes σ).mp none_⟩

/-! ## The answers, as Lean works them out

Nothing is proved about what follows. It only writes down the results of functions that the theorems are about. -/

namespace Page

/-- Names in a plan may hold any character, also those that a terminal obeys. Only those that can be seen are
printed. -/
def shown (s : String) : String :=
  String.ofList (s.toList.filter fun c => 32 ≤ c.toNat && !(127 ≤ c.toNat && c.toNat < 160))

mutual
/-- The choices that are still open and can be reached. -/
def stillOpen (σ : Settled) : Tree → List Nat
  | .stop => []
  | .step _ next => stillOpen σ next
  | .choice id _ options =>
    match σ id with
    | some n => stillOpenAt σ options n
    | none => id :: stillOpenIn σ options
  | .event _ _ outcomes => stillOpenIn σ outcomes
def stillOpenAt (σ : Settled) : Forest → Nat → List Nat
  | .nil, _ => []
  | .cons _ _ t rest, n => if n = 0 ∨ rest.isNil then stillOpen σ t else stillOpenAt σ rest (n - 1)
def stillOpenIn (σ : Settled) : Forest → List Nat
  | .nil => []
  | .cons _ _ t rest => stillOpen σ t ++ stillOpenIn σ rest
end

mutual
/-- The choices that a policy leads to, each with its day and the option that it takes. -/
def taken (τ : Picks) : Tree → List (Nat × Day × String)
  | .stop => []
  | .step _ next => taken τ next
  | .choice id day options => takenAt τ id day options (τ id)
  | .event _ _ outcomes => takenIn τ outcomes
def takenAt (τ : Picks) (id : Nat) (day : Day) : Forest → Nat → List (Nat × Day × String)
  | .nil, _ => []
  | .cons label _ t rest, n =>
    if n = 0 ∨ rest.isNil then (id, day, label) :: taken τ t else takenAt τ id day rest (n - 1)
def takenIn (τ : Picks) : Forest → List (Nat × Day × String)
  | .nil => []
  | .cons _ _ t rest => taken τ t ++ takenIn τ rest
end

/-- Fills a cell of a table with spaces. -/
def cell (width : Nat) (s : String) : String := s ++ String.ofList (List.replicate (width - s.length) ' ')

def yes (b : Bool) : String := if b then "yes" else "no"

/-- An average, rounded down if its decimals do not end soon. -/
def mean (decimals : Nat) (q : Rat) : String :=
  let (text, exact_) := formatAverage decimals q
  if exact_ then text else s!"about {text}"

section

variable (p : Plan) (σ : Settled) (wishes : List Wish)

/-- The answers when every choice is made. -/
def settledLines (money : Cents → String) (decimals : Nat) : List String :=
  let τ : Picks := fun id => (σ id).getD 0
  let line (name answer : String) := cell 44 name ++ answer
  let broke := match firstFail p τ with
    | none => "yes"
    | some f => s!"no, {money f.short} is missing on {formatDay f.day}"
  let loans := ((p.branches τ).flatMap fun b => b.items.filterMap fun i => match i.fact with
    | .loan l => some (l.id, shown i.what)
    | _ => none).eraseDups
  [ line "The money never runs out" broke,
    line "Safe to spend" (money (safe p τ)),
    line "Safe to spend without the overdraft" (money (safeOwnAlways p σ)),
    line "Worst final money" (money (worst p τ)),
    line "Chance of running out" (formatRat (chanceBroke p τ)),
    line "Average final money" (mean decimals (average p τ)) ] ++
  loans.flatMap (fun (id, name) =>
    [ line s!"“{name}”: paid on time" (yes (paidInPlan p τ id)),
      line s!"“{name}”: the last payment clears it" (yes (clears p τ id)) ]) ++
  (if p.rules.isEmpty then [] else [line "Must-haves" (yes (checkRules p τ))])

/-- The answers when some choices are open. -/
def openLines (money : Cents → String) : List String :=
  let line (name whatever right : String) := cell 44 name ++ cell 24 whatever ++ right
  [ line "" "whatever you choose" "with the right choices",
    line "The money never runs out" (yes (always p σ)) (yes (withRightChoices p σ)),
    line "Safe to spend" (money (safeAlways p σ)) (money (safeRight p σ)),
    line "Safe to spend without the overdraft" (money (safeOwnAlways p σ)) (money (safeOwnRight p σ)),
    line "Worst final money" (money (worstAlways p σ)) (money (worstRight p σ)) ] ++
  if p.rules.isEmpty then [] else [line "Must-haves" (yes (rulesAlways p σ)) (yes (rulesRight p σ))]

/-- A best policy for each goal: what it gives, and what it picks at the choices that it leads to. -/
def policyLines (money : Cents → String) (decimals : Nat) : List String :=
  let days : Rat := ((p.stop - p.start + 1 : Int) : Rat)
  let goals : List (Goal × String × (Rat → String)) :=
    [ (.safest, "The best worst case", fun x => money x.floor),
      (.richest, if wishes.isEmpty then "The highest average, never running out"
        else "The same with wishes, never running out", mean decimals),
      (.freest, "The fewest hours a week, never running out", fun x => mean 2 (-x * 7 / days)),
      (.leastRisk, "The lowest chance of running out", fun x => formatRat (-x)) ]
  goals.flatMap fun (g, name, write) =>
    match best g p wishes σ with
    | none => [cell 44 name ++ "no choices do this"]
    | some τ =>
      (cell 44 name ++ ((g.scoreOf p wishes τ).map write).getD "") ::
        (taken τ p.tree).map fun (id, day, option) => s!"  choice {id}, {formatDay day}: {shown option}"

/-- How far the sentences of the plan's lative logic stay true when money is spent today. -/
def logicLines (money : Cents → String) : List String :=
  [ s!"“The money never runs out” is proved after spending any amount up to {money (safeAlways p σ)}.",
    s!"“It may run out” is proved after spending any amount above {money (safeRight p σ)}." ]

/-- **The report**: every answer about a plan, worked out by Lean. -/
def report : IO Unit := do
  let decimals := (decimalsOf? p.home).getD 2
  let money : Cents → String := formatAmount decimals
  let isOpen := !(stillOpen σ p.tree).isEmpty
  let title (s : String) : IO Unit := IO.println s!"\n{s}\n"
  IO.println s!"The answers about this plan, as Lean works them out. Amounts are in {shown p.home}."
  title "The checks"
  (if isOpen then openLines p σ money else settledLines p σ money decimals).forM IO.println
  title "Best policies of the decision process"
  (policyLines p σ wishes money decimals).forM IO.println
  title "The lative logic of the plan"
  (logicLines p σ money).forM IO.println

end

end Page

end Rainproof

end
/-!
# A proof about one plan

The page of Rainproof wrote this part of the file. It holds a plan as data and one theorem for each answer about it.
Lean checks each theorem in its kernel, so nobody has to trust the page that wrote it.

What is not proved: that the numbers are true, that life follows the plan, and that this is the plan that you meant.
Compare the numbers below with yours. Amounts are in the smallest unit of their currency, dates are days since the first
of January 1970, and names are written as numbers, one for each character. What the words in the theorems mean is in the
part `Rainproof/Semantics.lean` of this file.

Lean can run code while it checks a file. If somebody else sent you this one, open it in the page first. The page makes
the file again from the plan in its last line, and tells you whether the two are the same.
-/

set_option maxRecDepth 100000

namespace Rainproof.ProofFile

def text (characters : List Nat) : String := String.ofList (characters.map Char.ofNat)

def plan : Plan where
  start := 20878 -- 2027-03-01
  stop := 20969 -- 2027-05-31
  home := (text [69, 85, 82])
  opening := 110000
  accounts := []
  floor := 1
  bank := ⟨0, 0, 0, 0⟩
  costBefore := 0
  earnedBefore := 0
  taxYear := ⟨1, 1, [], 0⟩
  quotes := [⟨(text [85, 83, 68]), (1069 / 1000), (1 / 100)⟩]
  rules := []
  tree := (.step [
    ⟨(text [82, 101, 110, 116, 32, 97, 110, 100, 32, 102, 111, 111, 100]), ⟨(text []), none⟩, .bill 20878 20939 ⟨50000, (text [69, 85, 82])⟩⟩]
    (.choice 1 20878 (.cons (text [65, 32, 115, 116, 101, 97, 100, 121, 32, 106, 111, 98]) 1
      (.step [
        ⟨(text [87, 97, 103, 101, 115]), ⟨(text []), none⟩, .income 20908 20969 ⟨70000, (text [69, 85, 82])⟩ (.share 0)⟩]
        .stop)
    (.cons (text [70, 114, 101, 101, 108, 97, 110, 99, 101, 32, 119, 111, 114, 107]) 1
      (.step []
        (.event 2 20923 (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 112, 97, 121, 115]) 3
          (.step [
            ⟨(text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 39, 115, 32, 112, 97, 121, 109, 101, 110, 116]), ⟨(text []), none⟩, .income 20923 20923 ⟨350000, (text [85, 83, 68])⟩ (.share 0)⟩]
            .stop)
        (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 100, 111, 101, 115, 32, 110, 111, 116, 32, 112, 97, 121]) 1
          (.step []
            .stop)
        .nil))))
    (.cons (text [70, 114, 101, 101, 108, 97, 110, 99, 101, 32, 119, 111, 114, 107, 44, 32, 119, 105, 116, 104, 32, 104, 101, 114, 32, 97, 117, 110, 116, 39, 115, 32, 104, 101, 108, 112]) 1
      (.step []
        (.event 3 20923 (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 112, 97, 121, 115]) 3
          (.step [
            ⟨(text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 39, 115, 32, 112, 97, 121, 109, 101, 110, 116]), ⟨(text []), none⟩, .income 20923 20923 ⟨350000, (text [85, 83, 68])⟩ (.share 0)⟩]
            .stop)
        (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 100, 111, 101, 115, 32, 110, 111, 116, 32, 112, 97, 121]) 1
          (.step [
            ⟨(text [72, 101, 108, 112, 32, 102, 114, 111, 109, 32, 104, 101, 114, 32, 97, 117, 110, 116]), ⟨(text []), none⟩, .help (text [72, 101, 114, 32, 97, 117, 110, 116]) 20938 ⟨45000, (text [69, 85, 82])⟩ none⟩]
            .stop)
        .nil))))
    (.cons (text [70, 114, 101, 101, 108, 97, 110, 99, 101, 32, 119, 111, 114, 107, 44, 32, 119, 105, 116, 104, 32, 97, 32, 108, 111, 97, 110]) 1
      (.step [
        ⟨(text [65, 32, 108, 111, 97, 110]), ⟨(text []), none⟩, .loan ⟨1, 20878, (text [69, 85, 82]), 70000, 0, (3 / 25), 6, 20909, none, 0, 0⟩⟩]
        (.event 4 20923 (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 112, 97, 121, 115]) 3
          (.step [
            ⟨(text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 39, 115, 32, 112, 97, 121, 109, 101, 110, 116]), ⟨(text []), none⟩, .income 20923 20923 ⟨350000, (text [85, 83, 68])⟩ (.share 0)⟩]
            .stop)
        (.cons (text [84, 104, 101, 32, 99, 108, 105, 101, 110, 116, 32, 100, 111, 101, 115, 32, 110, 111, 116, 32, 112, 97, 121]) 1
          (.step []
            .stop)
        .nil))))
    .nil))))))

/-- The choices that are made. -/
def settled : Settled := fun id => ([] : List (Nat × Nat)).lookup id

/-- The same, when none is left open. -/
def picks : Picks := fun id => (settled id).getD 0

def wishes : List Wish := []

def ranges : List Range := []

/-- The dates are in order, the weights are positive, and so on. -/
theorem valid : plan.valid := by decide +kernel

/-- This is not so: Whatever is chosen, the plan never goes broke. -/
theorem not_whatever_neverBroke :
    ¬ (∀ τ : Picks, τ.Extends settled → NeverBroke plan τ) :=
  fun yes => absurd ((always_iff plan valid settled).mpr yes) (by decide +kernel)

/-- With the right choices, the plan never goes broke. -/
theorem right_neverBroke :
    ∃ τ : Picks, τ.Extends settled ∧ NeverBroke plan τ :=
  (withRightChoices_iff plan valid settled).mp (by decide +kernel)

/-- What can be taken out on the first day, whatever is chosen. -/
theorem whatever_safeToSpend :
    (∀ τ : Picks, τ.Extends settled → NeverBroke (plan.spend (-40001)) τ) ∧
      ∀ x, (∀ τ : Picks, τ.Extends settled → NeverBroke (plan.spend x) τ) → x ≤ (-40001) := by
  have same : safeAlways plan settled = (-40001) := by decide +kernel
  have proved := safeAlways_spec plan valid settled
  rwa [same] at proved

/-- What can be taken out on the first day, with the right choices. -/
theorem right_safeToSpend :
    (∃ τ : Picks, τ.Extends settled ∧ NeverBroke (plan.spend 59999) τ) ∧
      ∀ x, (∃ τ : Picks, τ.Extends settled ∧ NeverBroke (plan.spend x) τ) → x ≤ 59999 := by
  have same : safeRight plan settled = 59999 := by decide +kernel
  have proved := safeRight_spec plan valid settled
  rwa [same] at proved

/-- The lowest final money, whatever is chosen. -/
theorem whatever_worstCase :
    (∃ τ : Picks, τ.Extends settled ∧ ∃ b ∈ plan.branches τ, b.final = (-41287)) ∧
      ∀ τ : Picks, τ.Extends settled → ∀ b ∈ plan.branches τ, (-41287) ≤ b.final := by
  have same : worstAlways plan settled = (-41287) := by decide +kernel
  have proved := worstAlways_spec plan valid settled
  rwa [same] at proved

/-- The lowest final money, with the right choices. -/
theorem right_worstCase :
    (∃ τ : Picks, τ.Extends settled ∧ ∀ b ∈ plan.branches τ, 170000 ≤ b.final) ∧
      ∀ τ : Picks, τ.Extends settled → ∃ b ∈ plan.branches τ, b.final ≤ 170000 := by
  have same : worstRight plan settled = 170000 := by decide +kernel
  have proved := worstRight_spec plan valid settled
  rwa [same] at proved

/-! ## The same answers in the lative logic of the plan

`plan.Proved settled x φ` says that the rules of proof give the sentence `φ` about the plan, after `x` was spent today.
What holds whatever the user chooses is what is proved. What the user can reach with the right choices is what cannot be
proved to fail. -/

/-- The logic of the plan does not prove that it never goes broke, whatever is chosen. -/
theorem not_lative_whatever_neverBroke :
    ¬ plan.Proved settled 0 (.sure .neverBroke plan.term) :=
  fun proved => absurd ((always_proved plan valid settled).mpr proved) (by decide +kernel)

/-- The logic of the plan does not prove that it may go broke, whatever is chosen. So with the right choices it never does. -/
theorem lative_right_neverBroke :
    ¬ plan.Proved settled 0 (.risk .neverBroke plan.term) :=
  (withRightChoices_proved plan valid settled).mp (by decide +kernel)

/-- The logic of the plan proves that it never goes broke, whatever is chosen, after spending any amount up to this one today, and after no higher one. -/
theorem lative_whatever_safeToSpend :
    ∀ x, x ≤ (-40001) ↔ plan.Proved settled x (.sure .neverBroke plan.term) := by
  have same : safeAlways plan settled = (-40001) := by decide +kernel
  exact fun x => same ▸ safeAlways_proved plan valid settled x

/-- The logic of the plan does not prove that it may go broke, whatever is chosen, after spending any amount up to this one today. After a higher one, it does. -/
theorem lative_right_safeToSpend :
    ∀ x, x ≤ 59999 ↔ ¬ plan.Proved settled x (.risk .neverBroke plan.term) := by
  have same : safeRight plan settled = 59999 := by decide +kernel
  exact fun x => same ▸ safeRight_proved plan valid settled x

/-- The logic of the plan proves that it ends with at least this amount, whatever is chosen. It proves this for no higher amount. -/
theorem lative_whatever_worstCase :
    ∀ least, least ≤ (-41287) ↔ plan.Proved settled 0 (.sure (.endsWith least) plan.term) := by
  have same : worstAlways plan settled = (-41287) := by decide +kernel
  exact fun x => same ▸ worstAlways_proved plan valid settled x

/-- The logic of the plan does not prove that it may end with less than this amount, whatever is chosen. For any higher amount, it does. -/
theorem lative_right_worstCase :
    ∀ least, least ≤ 170000 ↔ ¬ plan.Proved settled 0 (.risk (.endsWith least) plan.term) := by
  have same : worstRight plan settled = 170000 := by decide +kernel
  exact fun x => same ▸ worstRight_proved plan valid settled x

/-! ## Best policies of the decision process

The plan is a Markov decision process, and `Picks` are its policies. Each theorem names a policy that keeps the choices
that are made, and says that no other policy that does so is better for the goal. Only policies that keep every must-have
count. -/

def safestPolicy : Picks := fun id => (([(1, 0)] : List (Nat × Nat)).lookup id).getD 0

/-- No other way to choose has a better worst case. -/
theorem safestPolicy_best :
    safestPolicy.Extends settled ∧ Goal.Allowed .safest plan safestPolicy ∧
      Goal.score .safest plan wishes safestPolicy = 170000 ∧
      ∀ others : Picks, others.Extends settled → Goal.Allowed .safest plan others →
        Goal.score .safest plan wishes others ≤ 170000 :=
  best_from .safest plan valid wishes settled safestPolicy 170000
    (listed_extends [] [(1, 0)] (by decide)) (by decide +kernel) (by decide +kernel)

def richestPolicy : Picks := fun id => (([(1, 2)] : List (Nat × Nat)).lookup id).getD 0

/-- No other way to choose that never goes broke has a higher average, wishes included. -/
theorem richestPolicy_best :
    richestPolicy.Extends settled ∧ Goal.Allowed .richest plan richestPolicy ∧
      Goal.score .richest plan wishes richestPolicy = (428701 / 2) ∧
      ∀ others : Picks, others.Extends settled → Goal.Allowed .richest plan others →
        Goal.score .richest plan wishes others ≤ (428701 / 2) :=
  best_from .richest plan valid wishes settled richestPolicy (428701 / 2)
    (listed_extends [] [(1, 2)] (by decide)) (by decide +kernel) (by decide +kernel)

def leastRiskPolicy : Picks := fun id => (([(1, 2)] : List (Nat × Nat)).lookup id).getD 0

/-- No other way to choose has a lower chance of going broke. -/
theorem leastRiskPolicy_best :
    leastRiskPolicy.Extends settled ∧ Goal.Allowed .leastRisk plan leastRiskPolicy ∧
      Goal.score .leastRisk plan wishes leastRiskPolicy = 0 ∧
      ∀ others : Picks, others.Extends settled → Goal.Allowed .leastRisk plan others →
        Goal.score .leastRisk plan wishes others ≤ 0 :=
  best_from .leastRisk plan valid wishes settled leastRiskPolicy 0
    (listed_extends [] [(1, 2)] (by decide)) (by decide +kernel) (by decide +kernel)

def freestPolicy : Picks := fun id => (([(1, 2)] : List (Nat × Nat)).lookup id).getD 0

/-- No other way to choose that never goes broke needs fewer hours of paid work and study. -/
theorem freestPolicy_best :
    freestPolicy.Extends settled ∧ Goal.Allowed .freest plan freestPolicy ∧
      Goal.score .freest plan wishes freestPolicy = 0 ∧
      ∀ others : Picks, others.Extends settled → Goal.Allowed .freest plan others →
        Goal.score .freest plan wishes others ≤ 0 :=
  best_from .freest plan valid wishes settled freestPolicy 0
    (listed_extends [] [(1, 2)] (by decide)) (by decide +kernel) (by decide +kernel)

end Rainproof.ProofFile

/-! ## The answers once more, worked out by Lean on this computer -/

open Rainproof.ProofFile in
#eval Rainproof.Page.report plan settled wishes

/-! ## The axioms behind each theorem

Only `propext`, `Classical.choice` and `Quot.sound` may appear. -/

open Rainproof.ProofFile in
#print axioms valid
open Rainproof.ProofFile in
#print axioms not_whatever_neverBroke
open Rainproof.ProofFile in
#print axioms right_neverBroke
open Rainproof.ProofFile in
#print axioms whatever_safeToSpend
open Rainproof.ProofFile in
#print axioms right_safeToSpend
open Rainproof.ProofFile in
#print axioms whatever_worstCase
open Rainproof.ProofFile in
#print axioms right_worstCase
open Rainproof.ProofFile in
#print axioms not_lative_whatever_neverBroke
open Rainproof.ProofFile in
#print axioms lative_right_neverBroke
open Rainproof.ProofFile in
#print axioms lative_whatever_safeToSpend
open Rainproof.ProofFile in
#print axioms lative_right_safeToSpend
open Rainproof.ProofFile in
#print axioms lative_whatever_worstCase
open Rainproof.ProofFile in
#print axioms lative_right_worstCase
open Rainproof.ProofFile in
#print axioms safestPolicy_best
open Rainproof.ProofFile in
#print axioms richestPolicy_best
open Rainproof.ProofFile in
#print axioms leastRiskPolicy_best
open Rainproof.ProofFile in
#print axioms freestPolicy_best

-- rainproof-plan eyJyYWlucHJvb2YiOjMsIm5hbWUiOiJBbmEncyBwbGFuIiwicGxhbiI6eyJzdGFydCI6IjIwMjctMDMtMDEiLCJzdG9wIjoiMjAyNy0wNS0zMSIsImhvbWUiOiJFVVIiLCJvcGVuaW5nIjoiMTEwMC4wMCIsImZsb29yIjoiMC4wMSIsImJhbmsiOnsib3ZlcmRyYWZ0IjoiMC4wMCIsIm92ZXJkcmFmdFBlcmNlbnQiOiIwIiwic2F2aW5nc0Fib3ZlIjoiMC4wMCIsInNhdmluZ3NQZXJjZW50IjoiMCIsImNvc3RCZWZvcmUiOiIwIiwiZWFybmVkQmVmb3JlIjoiMCJ9LCJ0YXhZZWFyIjp7Im1vbnRoIjoxLCJkYXkiOjEsImJlZm9yZSI6IjAuMDAiLCJiYW5kcyI6W119LCJhY2NvdW50cyI6W10sInF1b3RlcyI6W3siY3VycmVuY3kiOiJVU0QiLCJ1bml0cyI6IjEuMDY5IiwiZmVlUGVyY2VudCI6IjEifV0sInJ1bGVzIjpbXSwidHJlZSI6eyJraW5kIjoic3RlcCIsIml0ZW1zIjpbeyJ3aGF0IjoiUmVudCBhbmQgZm9vZCIsInNvdXJjZSI6IkludmVudGVkIGZvciB0aGUgZXhhbXBsZSIsInNvdXJjZURheSI6IjIwMjctMDMtMDEiLCJraW5kIjoiYmlsbCIsImRheSI6IjIwMjctMDMtMDEiLCJ1bnRpbCI6IjIwMjctMDUtMDEiLCJhbW91bnQiOiI1MDAuMDAiLCJjdXJyZW5jeSI6IkVVUiJ9XSwibmV4dCI6eyJraW5kIjoiY2hvaWNlIiwiaWQiOjEsImRheSI6IjIwMjctMDMtMDEiLCJvcHRpb25zIjpbeyJsYWJlbCI6IkEgc3RlYWR5IGpvYiIsInRyZWUiOnsia2luZCI6InN0ZXAiLCJpdGVtcyI6W3sid2hhdCI6IldhZ2VzIiwic291cmNlIjoiSW52ZW50ZWQgZm9yIHRoZSBleGFtcGxlIiwic291cmNlRGF5IjoiMjAyNy0wMy0wMSIsImtpbmQiOiJpbmNvbWUiLCJkYXkiOiIyMDI3LTAzLTMxIiwidW50aWwiOiIyMDI3LTA1LTMxIiwiYW1vdW50IjoiNzAwLjAwIiwiY3VycmVuY3kiOiJFVVIiLCJ0YXhQZXJjZW50IjoiMCIsInRheEJhbmRzIjpmYWxzZX1dLCJuZXh0Ijp7ImtpbmQiOiJzdG9wIn19fSx7ImxhYmVsIjoiRnJlZWxhbmNlIHdvcmsiLCJ0cmVlIjp7ImtpbmQiOiJzdGVwIiwiaXRlbXMiOltdLCJuZXh0Ijp7ImtpbmQiOiJldmVudCIsImlkIjoyLCJkYXkiOiIyMDI3LTA0LTE1Iiwib3V0Y29tZXMiOlt7ImxhYmVsIjoiVGhlIGNsaWVudCBwYXlzIiwid2VpZ2h0IjozLCJ0cmVlIjp7ImtpbmQiOiJzdGVwIiwiaXRlbXMiOlt7IndoYXQiOiJUaGUgY2xpZW50J3MgcGF5bWVudCIsInNvdXJjZSI6IkludmVudGVkIGZvciB0aGUgZXhhbXBsZSIsInNvdXJjZURheSI6IjIwMjctMDMtMDEiLCJraW5kIjoiaW5jb21lIiwiZGF5IjoiMjAyNy0wNC0xNSIsInVudGlsIjpudWxsLCJhbW91bnQiOiIzNTAwLjAwIiwiY3VycmVuY3kiOiJVU0QiLCJ0YXhQZXJjZW50IjoiMCIsInRheEJhbmRzIjpmYWxzZX1dLCJuZXh0Ijp7ImtpbmQiOiJzdG9wIn19fSx7ImxhYmVsIjoiVGhlIGNsaWVudCBkb2VzIG5vdCBwYXkiLCJ3ZWlnaHQiOjEsInRyZWUiOnsia2luZCI6InN0ZXAiLCJpdGVtcyI6W10sIm5leHQiOnsia2luZCI6InN0b3AifX19XX19fSx7ImxhYmVsIjoiRnJlZWxhbmNlIHdvcmssIHdpdGggaGVyIGF1bnQncyBoZWxwIiwidHJlZSI6eyJraW5kIjoic3RlcCIsIml0ZW1zIjpbXSwibmV4dCI6eyJraW5kIjoiZXZlbnQiLCJpZCI6MywiZGF5IjoiMjAyNy0wNC0xNSIsIm91dGNvbWVzIjpbeyJsYWJlbCI6IlRoZSBjbGllbnQgcGF5cyIsIndlaWdodCI6MywidHJlZSI6eyJraW5kIjoic3RlcCIsIml0ZW1zIjpbeyJ3aGF0IjoiVGhlIGNsaWVudCdzIHBheW1lbnQiLCJzb3VyY2UiOiJJbnZlbnRlZCBmb3IgdGhlIGV4YW1wbGUiLCJzb3VyY2VEYXkiOiIyMDI3LTAzLTAxIiwia2luZCI6ImluY29tZSIsImRheSI6IjIwMjctMDQtMTUiLCJ1bnRpbCI6bnVsbCwiYW1vdW50IjoiMzUwMC4wMCIsImN1cnJlbmN5IjoiVVNEIiwidGF4UGVyY2VudCI6IjAiLCJ0YXhCYW5kcyI6ZmFsc2V9XSwibmV4dCI6eyJraW5kIjoic3RvcCJ9fX0seyJsYWJlbCI6IlRoZSBjbGllbnQgZG9lcyBub3QgcGF5Iiwid2VpZ2h0IjoxLCJ0cmVlIjp7ImtpbmQiOiJzdGVwIiwiaXRlbXMiOlt7IndoYXQiOiJIZWxwIGZyb20gaGVyIGF1bnQiLCJzb3VyY2UiOiJJbnZlbnRlZCBmb3IgdGhlIGV4YW1wbGUiLCJzb3VyY2VEYXkiOiIyMDI3LTAzLTAxIiwia2luZCI6ImhlbHAiLCJ3aG8iOiJIZXIgYXVudCIsImRheSI6IjIwMjctMDQtMzAiLCJhbW91bnQiOiI0NTAuMDAiLCJjdXJyZW5jeSI6IkVVUiIsInBheUJhY2siOm51bGx9XSwibmV4dCI6eyJraW5kIjoic3RvcCJ9fX1dfX19LHsibGFiZWwiOiJGcmVlbGFuY2Ugd29yaywgd2l0aCBhIGxvYW4iLCJ0cmVlIjp7ImtpbmQiOiJzdGVwIiwiaXRlbXMiOlt7IndoYXQiOiJBIGxvYW4iLCJzb3VyY2UiOiJJbnZlbnRlZCBmb3IgdGhlIGV4YW1wbGUiLCJzb3VyY2VEYXkiOiIyMDI3LTAzLTAxIiwia2luZCI6ImxvYW4iLCJpZCI6MSwiZGF5IjoiMjAyNy0wMy0wMSIsImN1cnJlbmN5IjoiRVVSIiwiYW1vdW50IjoiNzAwLjAwIiwic2V0VXBGZWUiOiIwLjAwIiwieWVhcmx5UGVyY2VudCI6IjEyIiwicGF5bWVudHMiOjYsImZpcnN0IjoiMjAyNy0wNC0wMSIsImluc3RhbG1lbnQiOm51bGwsImVhcmx5UGVyY2VudCI6IjAiLCJsYXRlRmVlIjoiMC4wMCJ9XSwibmV4dCI6eyJraW5kIjoiZXZlbnQiLCJpZCI6NCwiZGF5IjoiMjAyNy0wNC0xNSIsIm91dGNvbWVzIjpbeyJsYWJlbCI6IlRoZSBjbGllbnQgcGF5cyIsIndlaWdodCI6MywidHJlZSI6eyJraW5kIjoic3RlcCIsIml0ZW1zIjpbeyJ3aGF0IjoiVGhlIGNsaWVudCdzIHBheW1lbnQiLCJzb3VyY2UiOiJJbnZlbnRlZCBmb3IgdGhlIGV4YW1wbGUiLCJzb3VyY2VEYXkiOiIyMDI3LTAzLTAxIiwia2luZCI6ImluY29tZSIsImRheSI6IjIwMjctMDQtMTUiLCJ1bnRpbCI6bnVsbCwiYW1vdW50IjoiMzUwMC4wMCIsImN1cnJlbmN5IjoiVVNEIiwidGF4UGVyY2VudCI6IjAiLCJ0YXhCYW5kcyI6ZmFsc2V9XSwibmV4dCI6eyJraW5kIjoic3RvcCJ9fX0seyJsYWJlbCI6IlRoZSBjbGllbnQgZG9lcyBub3QgcGF5Iiwid2VpZ2h0IjoxLCJ0cmVlIjp7ImtpbmQiOiJzdGVwIiwiaXRlbXMiOltdLCJuZXh0Ijp7ImtpbmQiOiJzdG9wIn19fV19fX1dfX19LCJwaWNrcyI6W10sIndpc2hlcyI6W10sInJhbmdlcyI6W10sImFsaWtlIjpbXX0=
