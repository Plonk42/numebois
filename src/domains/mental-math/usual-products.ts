import type { Rng } from '../../core/rng';
import type { Exercise, SkillFacts, Tried } from '../../core/types';
import { triedNumber } from '../../core/validate';
import { named } from './hints';

export const USUAL_PRODUCTS = 'mental-math.usual-products';

/** Keeps an operation on one line. */
const SPACE = '\u00a0';

type Pair = readonly [number, number];
/** The multiples of 25 up to 100 (#182). */
const TWENTY_FIVE: readonly Pair[] = [
  [2, 25],
  [3, 25],
  [4, 25],
];
/** The ways to make 60 as a product, the smaller factor first (#182). */
const SIXTY: readonly Pair[] = [
  [2, 30],
  [3, 20],
  [4, 15],
  [5, 12],
  [6, 10],
];

/** `a × b`, the product or one factor asked (`hidden`). */
export interface UsualProductExercise extends Exercise {
  a: number;
  b: number;
  hidden: 'product' | 'a' | 'b';
  /** The product first, `60 = 4 × ?`; for a product asked, `25 × 3` rather than `3 × 25`. */
  turned: boolean;
}

/**
 * Levels of « multiples de 25, décompositions de 60 » (#182), facts to know by heart:
 * 0. 3 × 25 or 25 × 3;
 * 1. ? × 25 = 75, 100 = 4 × ?;
 * 2. 60 = 4 × ?, ? × 20 = 60;
 * 3. all of them mixed, 4 × 15 = ? too.
 */
export const USUAL_PRODUCTS_LEVELS = 4;

const FACTORS = ['a', 'b'] as const;

export function generateUsualProduct(rng: Rng, level: number): UsualProductExercise {
  switch (level) {
    case 0:
      return usualProduct(rng.pick(TWENTY_FIVE), 'product', rng.chance(0.5), level);
    case 1:
      return usualProduct(rng.pick(TWENTY_FIVE), rng.pick(FACTORS), rng.chance(0.5), level);
    case 2:
      return usualProduct(rng.pick(SIXTY), rng.pick(FACTORS), rng.chance(0.5), level);
    case 3: {
      const pair = rng.pick([...TWENTY_FIVE, ...SIXTY]);
      return usualProduct(pair, rng.pick(['product', ...FACTORS]), rng.chance(0.5), level);
    }
    default:
      throw new RangeError(`niveau ${level}`);
  }
}

export function usualProduct(
  [a, b]: Pair,
  hidden: UsualProductExercise['hidden'],
  turned: boolean,
  level: number,
): UsualProductExercise {
  const product = a * b;
  const times = (x: number | string, y: number | string) => `${x}${SPACE}×${SPACE}${y}`;
  let statement: string;
  if (hidden === 'product') statement = turned ? times(b, a) : times(a, b);
  else {
    const left = hidden === 'a' ? times('?', b) : times(a, '?');
    statement = turned ? `${product} = ${left}` : `${left} = ${product}`;
  }
  const answer = { product, a, b }[hidden];
  return {
    skill: USUAL_PRODUCTS,
    level,
    instruction: hidden === 'product' ? 'Calcule de tête.' : 'Trouve le nombre qui manque.',
    statement,
    input: { kind: 'keypad', maxDigits: hidden === 'product' ? 3 : 2, inline: true },
    answer: String(answer),
    a,
    b,
    hidden,
    turned,
  };
}

/** The factor of 60 found from what the child knows: a half, the tens, the quarters of an hour. */
const SIXTY_TIPS: Record<number, string> = {
  30: 'Cherche la moitié de 60.',
  20: '60, c’est 6 dizaines : partage-les en 3.',
  15: 'Pense aux quarts d’heure : 4 quarts font une heure.',
  12: 'Pars de 5 × 10 = 50, puis complète jusqu’à 60.',
  10: '60, c’est combien de dizaines ?',
};

/** Counting by `b`, or for a factor of 60 what makes it. */
function usualMethod({ a, b, hidden }: UsualProductExercise): string {
  if (hidden === 'product') return `Compte de ${b} en ${b}, ${a} fois.`;
  if (hidden === 'a') return `Compte de ${b} en ${b} jusqu’à ${a * b}.`;
  return a * b === 60 ? SIXTY_TIPS[b] : `Quel nombre, pris ${a} fois, fait ${a * b} ?`;
}

/** A product counted once too many or too few, or a factor checked. */
function usualSlip(exercise: UsualProductExercise, answer: number): string | null {
  const { a, b, hidden } = exercise;
  const method = usualMethod(exercise);
  if (hidden === 'product') {
    return answer > 0 && answer % b === 0
      ? named(`${answer}, c’est ${answer / b} × ${b}.`, method)
      : null;
  }
  if (answer < 1) return null;
  const [x, y] = hidden === 'a' ? [answer, b] : [a, answer];
  // A product the child can picture, not 16 × 15.
  if (x * y > 150) return null;
  return named(`${x} × ${y} = ${x * y}, pas ${a * b}.`, method);
}

/** 1: the mistake when recognised, else the method; 2: the multiples counted. */
export function usualProductHint(
  exercise: UsualProductExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  if (attempt === 1) {
    const answer = triedNumber(tried);
    const slip =
      answer === null || String(answer) === exercise.answer ? null : usualSlip(exercise, answer);
    return slip ?? usualMethod(exercise);
  }
  const { a, b } = exercise;
  const multiples = Array.from({ length: a }, (_, i) => (i + 1) * b);
  return `${multiples.join(', ')} : ${a} × ${b} = ${a * b}.`;
}

/** One `b` too many or too few; a factor one off. */
export function usualProductLures({ a, b, hidden, answer }: UsualProductExercise): number[] {
  if (hidden === 'product') return [a * b + b, a * b - b];
  const x = Number(answer);
  return [x + 1, x - 1];
}

const factOf = (a: number, b: number) => `${USUAL_PRODUCTS}:${a}x${b}`;

/** The level that asks a pair this way. */
function levelOf([, b]: Pair, hidden: UsualProductExercise['hidden']): number {
  if (b === 25) return hidden === 'product' ? 0 : 1;
  return hidden === 'product' ? 3 : 2;
}

/** Each pair, whatever is asked: `mental-math.usual-products:3x25`, `…:4x15`. */
export const usualProductFacts: SkillFacts<UsualProductExercise> = {
  all: [...TWENTY_FIVE, ...SIXTY].map(([a, b]) => factOf(a, b)),
  of: ({ a, b }) => factOf(a, b),
  exercise: (fact, rng) => {
    const pair = [...TWENTY_FIVE, ...SIXTY].find(([a, b]) => factOf(a, b) === fact)!;
    const hidden = rng.pick(['product', ...FACTORS] as const);
    return usualProduct(pair, hidden, rng.chance(0.5), levelOf(pair, hidden));
  },
  seconds: 5,
  groups: [
    {
      id: 'twenty-five',
      name: 'Multiples de 25',
      facts: TWENTY_FIVE.map(([a, b]) => factOf(a, b)),
    },
    { id: 'sixty', name: 'Pour faire 60', facts: SIXTY.map(([a, b]) => factOf(a, b)) },
  ],
};
