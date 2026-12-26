/-
A program that sorts dates, and the proof that it is right.
The dates are numbers of days. Checked with Lean 4.37.1, without any library.
It belongs to the explanations on https://josephcmac.github.io/services/#formal-verification
-/

def insertDate (d : Nat) : List Nat → List Nat
  | [] => [d]
  | e :: rest =>
    if d ≤ e then d :: e :: rest
    else e :: insertDate d rest

def sortDates : List Nat → List Nat
  | [] => []
  | d :: rest => insertDate d (sortDates rest)

theorem insertDate_perm (d : Nat) (l : List Nat) :
    (insertDate d l).Perm (d :: l) := by
  induction l with
  | nil => exact .refl _
  | cons e rest ih =>
    unfold insertDate
    split
    · exact .refl _
    · exact (ih.cons e).trans (.swap d e rest)

theorem insertDate_sorted (d : Nat) (l : List Nat)
    (h : l.Pairwise (· ≤ ·)) :
    (insertDate d l).Pairwise (· ≤ ·) := by
  induction l with
  | nil => simp [insertDate]
  | cons e rest ih =>
    have p := insertDate_perm d rest
    unfold insertDate
    split <;> grind [List.pairwise_cons, List.Perm.mem_iff]

theorem sortDates_correct (dates : List Nat) :
    (sortDates dates).Pairwise (· ≤ ·) ∧
    (sortDates dates).Perm dates := by
  induction dates with
  | nil => simp [sortDates]
  | cons d rest ih =>
    exact ⟨insertDate_sorted d _ ih.1,
      (insertDate_perm d _).trans (ih.2.cons d)⟩

/-
A careless specification asks only that the result is in sequence.
A program that loses every date fulfils it, but not the full specification.
-/

def loseAll (_ : List Nat) : List Nat := []

theorem loseAll_sorted (dates : List Nat) :
    (loseAll dates).Pairwise (· ≤ ·) := by
  simp [loseAll]

theorem loseAll_wrong :
    ¬ ∀ dates, (loseAll dates).Perm dates :=
  fun h => by simpa [loseAll] using h [1]

#eval sortDates [12, 3, 7, 3]
#print axioms sortDates_correct
