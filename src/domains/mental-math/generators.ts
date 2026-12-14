import type { Rng } from '../../core/rng';
import type { Exercise } from '../../core/types';
import { formatNumber } from '../numbers/words';

export const SUMS = 'mental-math.sums';
export const ADD = 'mental-math.add';
export const SUBTRACT = 'mental-math.subtract';
export const NINE_ELEVEN = 'mental-math.nine-eleven';
export const COMPLEMENTS = 'mental-math.complements';
export const DOUBLES_HALVES = 'mental-math.doubles-halves';
export const TIMES_TEN = 'mental-math.times-10-100';
export const TIMES_FOUR_EIGHT = 'mental-math.times-4-8';

const CALCULATE = 'Calcule de tête.';
/** Keeps an operation on one line. */
const SPACE = '\u00a0';

export type Operator = '+' | '−';

/** `a + b` or `a − b`; the answer is the result. */
export interface OperationExercise extends Exercise {
  a: number;
  op: Operator;
  b: number;
}

function operation(
  skill: string,
  level: number,
  a: number,
  op: Operator,
  b: number,
): OperationExercise {
  const answer = String(op === '+' ? a + b : a - b);
  return {
    skill,
    level,
    instruction: CALCULATE,
    statement: `${formatNumber(a)}${SPACE}${op}${SPACE}${b}`,
    input: { kind: 'keypad', maxDigits: Math.max(3, answer.length), inline: true },
    answer,
    a,
    op,
    b,
  };
}

function levelError(level: number): RangeError {
  return new RangeError(`niveau ${level}`);
}

/**
 * Levels of « les additions simples », two numbers from 1 to 9, to know by heart:
 * 0. 3 + 5, up to 10;
 * 1. 8 + 5, past 10;
 * 2. both, mixed.
 */
export const SUMS_LEVELS = 3;

/** Up to 10 or past it: the two halves of the facts. */
export const sumLevel = (a: number, b: number) => (a + b <= 10 ? 0 : 1);

export function generateSum(rng: Rng, level: number): OperationExercise {
  if (level < 0 || level >= SUMS_LEVELS) throw levelError(level);
  const past = level === 2 ? rng.chance(0.5) : level === 1;
  const a = rng.int(past ? 2 : 1, 9);
  const b = past ? rng.int(11 - a, 9) : rng.int(1, 10 - a);
  return sum(a, b, level);
}

export function sum(a: number, b: number, level: number): OperationExercise {
  return operation(SUMS, level, a, '+', b);
}

/**
 * Levels of « additionner de tête », results up to 99:
 * 0. 34 + 5, without reaching the next ten;
 * 1. 38 + 5, crossing the ten;
 * 2. 34 + 20, whole tens;
 * 3. 34 + 25, units without carry;
 * 4. 38 + 27, units with a carry.
 */
export const ADD_LEVELS = 5;

export function generateAdd(rng: Rng, level: number): OperationExercise {
  const add = (a: number, b: number) => operation(ADD, level, a, '+', b);
  switch (level) {
    case 0: {
      const u = rng.int(1, 8);
      return add(rng.int(1, 9) * 10 + u, rng.int(1, 9 - u));
    }
    case 1: {
      const u = rng.int(1, 9);
      return add(rng.int(1, 8) * 10 + u, rng.int(10 - u, 9));
    }
    case 2: {
      const t = rng.int(1, 8);
      return add(t * 10 + rng.int(1, 9), rng.int(1, 9 - t) * 10);
    }
    case 3: {
      const t = rng.int(1, 8);
      const u = rng.int(0, 8);
      return add(t * 10 + u, rng.int(1, 9 - t) * 10 + rng.int(1, 9 - u));
    }
    case 4: {
      const t = rng.int(1, 7);
      const u = rng.int(1, 9);
      return add(t * 10 + u, rng.int(1, 8 - t) * 10 + rng.int(10 - u, 9));
    }
    default:
      throw levelError(level);
  }
}

/** Levels of « soustraire de tête », mirroring the addition (37 − 4, 32 − 5, 57 − 20…). */
export const SUBTRACT_LEVELS = 5;

export function generateSubtract(rng: Rng, level: number): OperationExercise {
  const subtract = (a: number, b: number) => subtractOperation(a, b, level);
  switch (level) {
    case 0: {
      const u = rng.int(1, 9);
      return subtract(rng.int(1, 9) * 10 + u, rng.int(1, u));
    }
    case 1: {
      const u = rng.int(0, 8);
      return subtract(rng.int(1, 9) * 10 + u, rng.int(u + 1, 9));
    }
    case 2: {
      const t = rng.int(2, 9);
      return subtract(t * 10 + rng.int(1, 9), rng.int(1, t - 1) * 10);
    }
    case 3: {
      const t = rng.int(2, 9);
      const u = rng.int(1, 9);
      return subtract(t * 10 + u, rng.int(1, t - 1) * 10 + rng.int(1, u));
    }
    case 4: {
      const t = rng.int(3, 9);
      const u = rng.int(0, 8);
      return subtract(t * 10 + u, rng.int(1, t - 2) * 10 + rng.int(u + 1, 9));
    }
    default:
      throw levelError(level);
  }
}

export function subtractOperation(a: number, b: number, level: number): OperationExercise {
  return operation(SUBTRACT, level, a, '−', b);
}

/**
 * Levels 3 to 6 of « ajouter ou enlever 9, 11, 19… » (#179): what is added (only the numbers
 * ending in 9 are taken away, as in the programme), and the numbers, results included.
 */
const NEAR_TEN_LEVELS = [
  { added: [19, 29, 39], low: 11, high: 99 },
  { added: [18, 19, 28, 29, 38, 39], low: 11, high: 99 },
  { added: [8, 9, 18, 19, 28, 29, 38, 39], low: 100, high: 999 },
  { added: [8, 9, 18, 19, 28, 29, 38, 39], low: 1000, high: 9999 },
];

/**
 * Levels of « ajouter ou enlever 9, 11, 19… », through the round number next to it:
 * 0. 34 + 9, 34 + 11;
 * 1. 34 − 9, 34 − 11;
 * 2. 34 + 8, 34 + 9 (+ 10 − 2);
 * 3. 47 + 29, 76 − 29 (19, 29, 39);
 * 4. 47 + 28 too (18, 28, 38 only added);
 * 5. the same around three-digit numbers: 347 + 28;
 * 6. then four-digit ones: 2 347 − 39.
 */
export const NINE_ELEVEN_LEVELS = 7;

export function generateNineEleven(rng: Rng, level: number): OperationExercise {
  if (level === 0 || level === 1) {
    const b = rng.pick([9, 11]);
    if (level === 0) return nineElevenOperation(rng.int(11, 88), '+', b, level);
    return nineElevenOperation(rng.int(21, 99), '−', b, level);
  }
  if (level === 2) return nineElevenOperation(rng.int(11, 88), '+', rng.pick([8, 9]), level);
  const near = NEAR_TEN_LEVELS[level - 3];
  if (!near) throw levelError(level);
  const b = rng.pick(near.added);
  if (b % 10 === 9 && rng.chance(0.5)) {
    return nineElevenOperation(rng.int(near.low + b, near.high), '−', b, level);
  }
  return nineElevenOperation(rng.int(near.low, near.high - b), '+', b, level);
}

export function nineElevenOperation(
  a: number,
  op: Operator,
  b: number,
  level: number,
): OperationExercise {
  return operation(NINE_ELEVEN, level, a, op, b);
}

/** `given + ? = target`; the answer is the missing number. */
export interface ComplementExercise extends Exercise {
  given: number;
  target: 10 | 100;
}

/** Levels of « compléments »: 0. 3 + ? = 10; 1. 30 + ? = 100; 2. 37 + ? = 100. */
export const COMPLEMENTS_LEVELS = 3;

export function generateComplement(rng: Rng, level: number): ComplementExercise {
  let given: number;
  let target: 10 | 100 = 100;
  switch (level) {
    case 0:
      given = rng.int(1, 9);
      target = 10;
      break;
    case 1:
      given = rng.int(1, 9) * 10;
      break;
    case 2:
      given = rng.int(1, 8) * 10 + rng.int(1, 9);
      break;
    default:
      throw levelError(level);
  }
  return complement(given, target, level);
}

export function complement(given: number, target: 10 | 100, level: number): ComplementExercise {
  return {
    skill: COMPLEMENTS,
    level,
    instruction: 'Trouve le nombre qui manque.',
    statement: `${given}${SPACE}+${SPACE}?${SPACE}=${SPACE}${target}`,
    input: { kind: 'keypad', maxDigits: 3, inline: true },
    answer: String(target - given),
    given,
    target,
  };
}

export interface DoubleHalfExercise extends Exercise {
  kind: 'double' | 'half';
  value: number;
}

/**
 * Levels of « doubles et moitiés »:
 * 0. double of 1 to 10;
 * 1. half of an even number up to 20;
 * 2. double of 11 to 44, without carry;
 * 3. half of 20 to 88 with even tens and units;
 * 4. double of 11 to 20 (#182, the CE2 facts from here);
 * 5. half of an even number from 22 to 40;
 * 6. double of 25, 35… 95, or of 100 to 600;
 * 7. half of a number of tens from 30 to 150, or of hundreds from 200 to 1 200.
 */
export const DOUBLES_HALVES_LEVELS = 8;

const range = (from: number, to: number, step: number) =>
  Array.from({ length: (to - from) / step + 1 }, (_, i) => from + i * step);
/** Doubles of the CE2 to know by heart (#182), beyond those up to 20. */
export const ROUND_DOUBLES = [...range(25, 95, 10), ...range(100, 600, 100)];
/** Halves of the CE2 to know by heart (#182), beyond those up to 40. */
export const ROUND_HALVES = [...range(50, 150, 10), ...range(200, 1200, 100)];

export function generateDoubleHalf(rng: Rng, level: number): DoubleHalfExercise {
  let kind: DoubleHalfExercise['kind'] = 'double';
  let value: number;
  switch (level) {
    case 0:
      value = rng.int(1, 10);
      break;
    case 1:
      kind = 'half';
      value = 2 * rng.int(1, 10);
      break;
    case 2: {
      const t = rng.int(1, 4);
      value = t * 10 + rng.int(t === 1 ? 1 : 0, 4);
      break;
    }
    case 3:
      kind = 'half';
      value = rng.pick([20, 40, 60, 80]) + 2 * rng.int(0, 4);
      break;
    case 4:
      value = rng.int(11, 20);
      break;
    case 5:
      kind = 'half';
      value = 2 * rng.int(11, 20);
      break;
    case 6:
      value = rng.pick(ROUND_DOUBLES);
      break;
    case 7:
      kind = 'half';
      value = rng.pick([30, 40, ...ROUND_HALVES]);
      break;
    default:
      throw levelError(level);
  }
  return doubleHalf(kind, value, level);
}

export function doubleHalf(
  kind: DoubleHalfExercise['kind'],
  value: number,
  level: number,
): DoubleHalfExercise {
  const answer = String(kind === 'double' ? 2 * value : value / 2);
  const shown = formatNumber(value);
  return {
    skill: DOUBLES_HALVES,
    level,
    instruction: CALCULATE,
    statement: kind === 'double' ? `Le double de ${shown}` : `La moitié de ${shown}`,
    input: { kind: 'keypad', maxDigits: Math.max(3, answer.length), inline: true },
    answer,
    kind,
    value,
  };
}

export interface TimesTenExercise extends Exercise {
  value: number;
  factor: 10 | 100;
  /** `10 × 34` rather than `34 × 10`. */
  factorFirst: boolean;
}

/**
 * Levels of « multiplier par 10 et par 100 », × 10 and × 100 mixed:
 * 0. 34 × 10, 34 × 100;
 * 1. also 10 × 34, 100 × 34.
 */
export const TIMES_TEN_LEVELS = 2;

export function generateTimesTen(rng: Rng, level: number): TimesTenExercise {
  if (level !== 0 && level !== 1) throw levelError(level);
  const factor = rng.pick([10, 100] as const);
  const value = rng.int(2, 99);
  const factorFirst = level === 1 && rng.chance(0.5);
  const [left, right] = factorFirst ? [factor, value] : [value, factor];
  return {
    skill: TIMES_TEN,
    level,
    instruction: CALCULATE,
    statement: `${left}${SPACE}×${SPACE}${right}`,
    input: { kind: 'keypad', maxDigits: 4, inline: true },
    answer: String(value * factor),
    value,
    factor,
    factorFirst,
  };
}

/** `value × factor` (or `factor × value`), worked out by doubling twice or three times. */
export interface DoublingExercise extends Exercise {
  value: number;
  factor: 4 | 8;
  factorFirst: boolean;
}

/**
 * Levels of « multiplier par 4 et par 8 en doublant » (#180), never a round number:
 * 0. 13 × 4 from 11 to 25, the first double written beside it: 13, 26, ?;
 * 1. 37 × 4 from 11 to 49, alone;
 * 2. 13 × 8 from 11 to 25, two doubles written: 13, 26, 52, ?;
 * 3. 27 × 8 from 11 to 49, alone;
 * 4. 4 × 76 or 8 × 27, both orders, up to 99 by 4 and up to 60 by 8.
 */
export const TIMES_FOUR_EIGHT_LEVELS = 5;

export function generateDoubling(rng: Rng, level: number): DoublingExercise {
  if (level < 0 || level >= TIMES_FOUR_EIGHT_LEVELS) throw levelError(level);
  const factor = level === 4 ? rng.pick([4, 8] as const) : level < 2 ? 4 : 8;
  const high = level === 4 ? (factor === 4 ? 99 : 60) : level % 2 === 0 ? 25 : 49;
  let value = rng.int(11, high);
  while (value % 10 === 0) value = rng.int(11, high);
  const factorFirst = level === 4 && rng.chance(0.5);
  return doubling(value, factor, factorFirst, level === 0 || level === 2, level);
}

/** With `shown`, the doubles but the last one written beside it. */
export function doubling(
  value: number,
  factor: 4 | 8,
  factorFirst: boolean,
  shown: boolean,
  level: number,
): DoublingExercise {
  const [left, right] = factorFirst ? [factor, value] : [value, factor];
  const values: (number | null)[] =
    factor === 4 ? [value, 2 * value] : [value, 2 * value, 4 * value];
  return {
    skill: TIMES_FOUR_EIGHT,
    level,
    instruction: 'Calcule en doublant.',
    statement: `${left}${SPACE}×${SPACE}${right}`,
    ...(shown && { figure: { kind: 'doubling' as const, values: [...values, null] } }),
    input: { kind: 'keypad', maxDigits: 3, inline: true },
    answer: String(value * factor),
    value,
    factor,
    factorFirst,
  };
}
