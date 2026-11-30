import type { Rng } from '../../core/rng';
import type { Exercise, SkillFacts, Tried } from '../../core/types';
import { triedNumber } from '../../core/validate';
import { named } from './hints';

export const MISSING_TERM = 'mental-math.missing-term';

/** Keeps an operation on one line. */
const SPACE = '\u00a0';

/** `a + b = a + b`, one term asked (`hidden`); the sum on the right, or first. */
export interface MissingTermExercise extends Exercise {
  a: number;
  b: number;
  hidden: 'a' | 'b';
  /** `12 = 4 + ?` rather than `4 + ? = 12`. */
  resultFirst: boolean;
}

/**
 * Levels of « les additions à trou » (#183), two numbers from 1 to 9, the facts of the simple
 * additions asked the other way:
 * 0. 4 + ? = 9, ? + 5 = 8, up to 10;
 * 1. 4 + ? = 12, past 10;
 * 2. 12 = 4 + ?, 10 = ? + 3, the sum first;
 * 3. both sides mixed.
 */
export const MISSING_TERM_LEVELS = 4;

const TERMS = ['a', 'b'] as const;

/** Two numbers from 1 to 9, their sum up to 10 or past it, or either. */
function drawPair(rng: Rng, past: boolean | null): [number, number] {
  const over = past ?? rng.chance(0.5);
  const a = rng.int(over ? 2 : 1, 9);
  const b = over ? rng.int(11 - a, 9) : rng.int(1, 10 - a);
  return [a, b];
}

export function generateMissingTerm(rng: Rng, level: number): MissingTermExercise {
  switch (level) {
    case 0:
      return missingTerm(drawPair(rng, false), rng.pick(TERMS), false, level);
    case 1:
      return missingTerm(drawPair(rng, true), rng.pick(TERMS), false, level);
    case 2:
      return missingTerm(drawPair(rng, null), rng.pick(TERMS), true, level);
    case 3:
      return missingTerm(drawPair(rng, null), rng.pick(TERMS), rng.chance(0.5), level);
    default:
      throw new RangeError(`niveau ${level}`);
  }
}

export function missingTerm(
  [a, b]: readonly [number, number],
  hidden: MissingTermExercise['hidden'],
  resultFirst: boolean,
  level: number,
): MissingTermExercise {
  const terms = hidden === 'a' ? ['?', '+', String(b)] : [String(a), '+', '?'];
  const sum = String(a + b);
  return {
    skill: MISSING_TERM,
    level,
    instruction: 'Trouve le nombre qui manque.',
    statement: (resultFirst ? [sum, '=', ...terms] : [...terms, '=', sum]).join(SPACE),
    input: { kind: 'keypad', maxDigits: 2, inline: true },
    answer: String(hidden === 'a' ? a : b),
    a,
    b,
    hidden,
    resultFirst,
  };
}

const parts = ({ a, b, hidden }: MissingTermExercise) => {
  const [missing, shown] = hidden === 'a' ? [a, b] : [b, a];
  return { missing, shown, sum: a + b };
};

/** Counting up from the number shown, through 10 past it. */
function missingTermMethod(exercise: MissingTermExercise): string {
  const { shown, sum } = parts(exercise);
  if (sum <= 10) return `Compte de ${shown} jusqu’à ${sum}.`;
  return `Va de ${shown} jusqu’à 10, puis jusqu’à ${sum}.`;
}

/** Both numbers added, a number copied, or an answer one off checked. */
function missingTermSlip(exercise: MissingTermExercise, answer: number): string | null {
  const { missing, shown, sum } = parts(exercise);
  const method = missingTermMethod(exercise);
  if (answer === shown + sum) {
    return named(`Tu as fait ${shown} + ${sum}.`, `Cherche ce qu’il faut ajouter à ${shown}.`);
  }
  if (answer === shown || answer === sum) return named(`Tu as recopié le ${answer}.`, method);
  if (Math.abs(answer - missing) === 1) {
    return named(`${shown} + ${answer} = ${shown + answer}, pas ${sum}.`, method);
  }
  return null;
}

/** 1: the mistake when recognised, else counting up; 2: the sum, and what is missing. */
export function missingTermHint(
  exercise: MissingTermExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  const { a, b, sum, missing } = { ...exercise, ...parts(exercise) };
  if (attempt === 2) return `${a} + ${b} = ${sum}, donc il manque ${missing}.`;
  const answer = triedNumber(tried);
  const slip = answer === null || answer === missing ? null : missingTermSlip(exercise, answer);
  return slip ?? missingTermMethod(exercise);
}

/** One off, the number shown copied, or both numbers added. */
export function missingTermLures(exercise: MissingTermExercise): number[] {
  const { missing, shown, sum } = parts(exercise);
  return [missing + 1, missing - 1, shown, shown + sum];
}

const ONE_TO_NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const factOf = (a: number, b: number) => `${MISSING_TERM}:${Math.min(a, b)}+${Math.max(a, b)}`;
const PAIRS = new Map(
  ONE_TO_NINE.flatMap((a) =>
    ONE_TO_NINE.filter((b) => b >= a).map((b) => [factOf(a, b), [a, b] as const]),
  ),
);
const factsWhere = (past: boolean) =>
  [...PAIRS].filter(([, [a, b]]) => a + b > 10 === past).map(([fact]) => fact);

/** The 45 pairs of the simple additions, whatever is asked: `mental-math.missing-term:4+8`. */
export const missingTermFacts: SkillFacts<MissingTermExercise> = {
  all: [...PAIRS.keys()],
  of: ({ a, b }) => factOf(a, b),
  exercise: (fact, rng) => {
    const [a, b] = PAIRS.get(fact)!;
    const pair: [number, number] = rng.chance(0.5) ? [a, b] : [b, a];
    const resultFirst = rng.chance(0.5);
    const level = resultFirst ? 2 : Number(a + b > 10);
    return missingTerm(pair, rng.pick(TERMS), resultFirst, level);
  },
  seconds: 4,
  groups: [
    { id: 'to-10', name: 'Jusqu’à 10', facts: factsWhere(false) },
    { id: 'past-10', name: 'Au-delà de 10', facts: factsWhere(true) },
  ],
};
