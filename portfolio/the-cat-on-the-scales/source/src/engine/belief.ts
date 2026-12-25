import { tidy } from './haggle.ts';
import { MOODS, type Landing, type Mood, type Persona, type Piece, type Row, type Visible } from './types.ts';

/**
 * What a perfect reader believes about the two things she hides: her mood and her floor.
 * `odds[mood][i]` is the chance that she is in that mood and that her floor is `floors[i]`.
 * The whole table adds up to 1. Nothing here looks at `secret`.
 */
export interface Belief {
  readonly floors: readonly number[];
  readonly odds: readonly (readonly number[])[];
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

function normal(floors: readonly number[], odds: number[][], fallback: Belief | null): Belief {
  const total = sum(odds.map(sum));
  // The truth always keeps some chance, so the total is never 0. A test plays thousands of games to check.
  if (!(total > 0)) { if (fallback) return fallback; throw new RangeError('the odds add up to 0'); }
  return { floors, odds: odds.map((row) => row.map((x) => x / total)) };
}

/** How likely each mood makes what you see. Her face can bluff; the cat, when he is there, settles it. */
export function likelihood(who: Persona, face: Mood, cat: Mood | null): Row {
  const of = (mood: Mood): number =>
    cat ? +(mood === cat) : (mood === face ? 100 - who.bluff : who.bluff / 3) / 100;
  return [of('warm'), of('businesslike'), of('stubborn'), of('offended')];
}

/** Bayes' rule: prior times likelihood, scaled to add up to 1. */
export function bayes(prior: Row, like: Row): Row {
  const joint = prior.map((p, i) => p * like[i]!), total = sum(joint);
  return joint.map((x) => x / total) as unknown as Row;
}

/**
 * Before the first move. Her floor is a uniform draw rounded up to the next ten, so the two
 * tens at the ends of the range can be less likely than the others.
 */
export function open(who: Persona, piece: Piece, first: Visible, firstOfTheDay = false): Belief {
  const low = (piece.list * (100 - piece.room[1])) / 100;
  const high = (piece.list * (100 - piece.room[0])) / 100;
  const floors: number[] = [];
  for (let f = Math.floor(low / 10) * 10 + 10; f <= tidy(high); f += 10) floors.push(f);
  const share = floors.map((f) => Math.min(f, high) - Math.max(f - 10, low));
  const mood: readonly number[] = firstOfTheDay ? [1, 0, 0, 0] : who.opening;
  const like = likelihood(who, first.face, first.cat);
  return normal(floors, MOODS.map((_, m) => share.map((s) => s * mood[m]! * like[m]!)), null);
}

/**
 * After one move: `before` is what you saw when you pressed, `how` is how the move landed,
 * and `after` is what you see now. Every line mirrors a line of `play()`.
 */
export function update(b: Belief, who: Persona, before: Visible, how: Landing, after: Visible): Belief {
  if (before.result || after.result) return b;
  const offer = how === 'fair' || how === 'low' || how === 'insult';
  const push = how === 'walkaway' || how === 'insult' || how === 'wrong';
  const amount = after.offered;
  const next = MOODS.map(() => b.floors.map(() => 0));

  MOODS.forEach((mood, m) => b.floors.forEach((floor, i) => {
    let p = b.odds[m]![i]!;
    if (p === 0) return;
    // An offer that is not an insult lands as 'low' exactly when it is under her floor.
    if (offer && how !== 'insult' && (amount < floor) !== (how === 'low')) return;
    // Had she been offended, a push would have ended the talk.
    if (push && mood === 'offended') return;
    // She could have taken a fair offer on the spot, and did not.
    if (how === 'fair') p *= 1 - ((amount - floor) / (before.ask - floor)) ** who.closing[m]!;
    // Her new price follows from her mood and her floor, so it rules out most pairs.
    const limit = Math.max(floor, amount);
    if (tidy(before.ask - ((before.ask - limit) * who.gives[how][m]!) / 100) !== after.ask) return;
    who.temper[how][mood].forEach((w, to) => { next[to]![i]! += p * w; });
  }));

  const like = likelihood(who, after.face, after.cat);
  return normal(b.floors, next.map((row, m) => row.map((x) => x * like[m]!)), b);
}

/** The chance of each mood, whatever her floor is. */
export const moodOdds = (b: Belief): Row => b.odds.map(sum) as unknown as Row;

export function likeliest(odds: Row): Mood {
  return MOODS[odds.indexOf(Math.max(...odds))]!;
}

/** The chance of each floor, whatever her mood is. */
export const floorOdds = (b: Belief): number[] => b.floors.map((_, i) => sum(b.odds.map((row) => row[i]!)));

/** The shortest run of floors that holds at least `level` of the chance: a credible interval. */
export function floorBetween(b: Belief, level = 0.9): readonly [low: number, high: number] {
  const p = floorOdds(b);
  let best: readonly [number, number] = [0, p.length - 1];
  for (let i = 0, j = 0, inside = 0; j < p.length; j++) {
    inside += p[j]!;
    while (inside - p[i]! >= level - 1e-12) inside -= p[i++]!;
    if (inside >= level - 1e-12 && j - i < best[1] - best[0]) best = [i, j];
  }
  return [b.floors[best[0]]!, b.floors[best[1]]!];
}
