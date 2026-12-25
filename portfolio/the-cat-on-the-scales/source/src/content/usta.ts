import type { Persona } from '../engine/types.ts';

/** Rows: her mood now. Columns: her next mood, as warm, businesslike, stubborn, offended. */
export const usta = {
  id: 'usta',
  bluff: 25,
  catVisits: 45,
  opening: [25, 50, 20, 5],
  closing: [2, 3, 5, 8],
  temper: {
    fair:     { warm: [65, 25, 10,  0], businesslike: [30, 50, 20,  0], stubborn: [25, 45, 30,  0], offended: [10, 35, 35, 20] },
    low:      { warm: [25, 40, 30,  5], businesslike: [ 5, 30, 45, 20], stubborn: [ 0, 15, 50, 35], offended: [ 0,  5, 35, 60] },
    insult:   { warm: [ 5, 25, 45, 25], businesslike: [ 0, 10, 45, 45], stubborn: [ 0,  5, 30, 65], offended: [ 0,  0,  0, 100] },
    walkaway: { warm: [35, 40, 20,  5], businesslike: [ 5, 35, 40, 20], stubborn: [ 0, 10, 45, 45], offended: [ 0,  0,  0, 100] },
    caught:   { warm: [55, 35, 10,  0], businesslike: [35, 45, 20,  0], stubborn: [10, 40, 35, 15], offended: [ 5, 30, 40, 25] },
    wrong:    { warm: [10, 40, 40, 10], businesslike: [ 0, 25, 45, 30], stubborn: [ 0,  5, 45, 50], offended: [ 0,  0, 30, 70] },
    admired:  { warm: [70, 25,  5,  0], businesslike: [45, 45, 10,  0], stubborn: [25, 45, 30,  0], offended: [35, 40, 20,  5] },
  },
  gives: {
    fair:     [10, 10, 25,  5],
    low:      [ 5,  5,  5,  0],
    insult:   [ 0,  0,  0,  0],
    walkaway: [45, 15,  0,  0],
    caught:   [35, 55, 30, 10],
    wrong:    [ 0,  0,  0,  0],
    admired:  [ 0,  0,  0,  0],
  },
} as const satisfies Persona;
