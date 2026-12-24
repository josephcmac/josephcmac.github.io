import Rainproof.File.Text
import Rainproof.Proofs.File
import Rainproof.Proofs.Fixes
import Rainproof.Proofs.Lative.Alike
import Rainproof.Proofs.Lative.Logic
import Rainproof.Proofs.Lative.Parts
import Rainproof.Proofs.ProofFile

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
