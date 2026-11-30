import type { Rng } from '../../core/rng';
import type { Exercise, Tried } from '../../core/types';
import { triedNumber } from '../../core/validate';
import { digitsSlip, named } from './hints';

export const MULTIPLY = 'mental-math.multiply';

/** Keeps an operation on one line. */
const SPACE = '\u00a0';
const times = (a: number, b: number) => `${a}${SPACE}×${SPACE}${b}`;

/** `value × factor` (or `factor × value`): a number of tens, or of two digits, by one digit. */
export interface MultiplyExercise extends Exercise {
  value: number;
  factor: number;
  factorFirst: boolean;
  /**
   * The calculation split: written in the statement, 3 × 40 = 3 × 4 × 10; drawn beside it, 23 × 7
   * cut into 20 × 7 and 3 × 7 (figure `cut`).
   */
  split: boolean;
}

/**
 * Levels of « multiplier de tête » (#181), by 2 to 9, never a product over 999:
 * 0. 3 × 40 = 3 × 4 × 10 = ?, by 2 to 5;
 * 1. 9 × 40 or 40 × 9, alone;
 * 2. 23 × 7 beside 20 × 7 and 3 × 7, the tens and the units in their colours, from 11 to 39;
 * 3. 23 × 7 from 11 to 49, alone;
 * 4. both mixed, up to 99, in both orders.
 */
export const MULTIPLY_LEVELS = 5;

/** From 11 to `high`, never a round number. */
function twoDigits(rng: Rng, high: number): number {
  let value = rng.int(11, high);
  while (value % 10 === 0) value = rng.int(11, high);
  return value;
}

export function generateMultiply(rng: Rng, level: number): MultiplyExercise {
  switch (level) {
    case 0:
      return multiply(rng.int(2, 9) * 10, rng.int(2, 5), true, true, level);
    case 1:
      return multiply(rng.int(2, 9) * 10, rng.int(2, 9), rng.chance(0.5), false, level);
    case 2:
      return multiply(twoDigits(rng, 39), rng.int(2, 9), false, true, level);
    case 3:
      return multiply(twoDigits(rng, 49), rng.int(2, 9), false, false, level);
    case 4: {
      const value = rng.chance(1 / 3) ? rng.int(2, 9) * 10 : twoDigits(rng, 99);
      return multiply(value, rng.int(2, 9), rng.chance(0.5), false, level);
    }
    default:
      throw new RangeError(`niveau ${level}`);
  }
}

export function multiply(
  value: number,
  factor: number,
  factorFirst: boolean,
  split: boolean,
  level: number,
): MultiplyExercise {
  const units = value % 10;
  const tens = value - units;
  const product = factorFirst ? times(factor, value) : times(value, factor);
  let statement = product;
  if (split && units === 0) {
    const small = factorFirst ? times(factor, tens / 10) : times(tens / 10, factor);
    statement = `${product} = ${small}${SPACE}×${SPACE}10 = ?`;
  }
  return {
    skill: MULTIPLY,
    level,
    instruction: 'Calcule de tête.',
    statement,
    ...(split && units > 0 && { figure: { kind: 'cut' as const, value, factor } }),
    input: { kind: 'keypad', maxDigits: 3, inline: true },
    answer: String(value * factor),
    value,
    factor,
    factorFirst,
    split,
  };
}

/** The product as the statement writes it, for a bubble. */
const productText = ({ value, factor, factorFirst }: MultiplyExercise) =>
  factorFirst ? `${factor} × ${value}` : `${value} × ${factor}`;

/** By tens: the table, then × 10; else the tens, then the units, added. */
function multiplyMethod({ value, factor, factorFirst }: MultiplyExercise): string {
  const units = value % 10;
  const tens = value - units;
  if (units === 0) return `Calcule ${factor} × ${tens / 10}, puis multiplie par 10.`;
  const [a, b] = factorFirst
    ? [`${factor} × ${tens}`, `${factor} × ${units}`]
    : [`${tens} × ${factor}`, `${units} × ${factor}`];
  return `Calcule ${a}, puis ${b}, et ajoute.`;
}

/** The × 10 forgotten or doubled, the table, a sum; the units added unmultiplied or forgotten. */
function multiplySlip(exercise: MultiplyExercise, answer: number): string | null {
  const { value, factor, factorFirst } = exercise;
  const units = value % 10;
  const tens = value - units;
  const method = multiplyMethod(exercise);
  if (answer === value + factor) {
    const sum = factorFirst ? `${factor} + ${value}` : `${value} + ${factor}`;
    return named(`${sum} = ${answer} : c’est une addition.`, method);
  }
  if (units === 0) {
    const t = tens / 10;
    if (answer === factor * t)
      return named(`Ça, c’est ${factor} × ${t}.`, 'Multiplie encore par 10.');
    if (answer === factor * t * 100) return named('Tu as écrit un 0 de trop.', method);
    if (answer % 10 === 0) {
      return named('Le 0 est bon.', `Vérifie ${factor} × ${t} dans la table de ${factor}.`);
    }
    return null;
  }
  if (answer === tens * factor + units) {
    return named(
      `Tu as ajouté ${units} sans le multiplier.`,
      `Calcule aussi ${units} × ${factor}.`,
    );
  }
  if (answer === tens * factor) {
    return named(`Ça, c’est seulement ${tens} × ${factor}.`, `Ajoute ${units} × ${factor}.`);
  }
  if (answer === (tens / 10 + units) * factor) {
    return named(
      `${tens} × ${factor}, c’est ${tens * factor}, pas ${(tens / 10) * factor}.`,
      method,
    );
  }
  return digitsSlip(answer, value * factor);
}

/** 1: the mistake when recognised, else the method; 2: the steps worked out. */
export function multiplyHint(exercise: MultiplyExercise, attempt: 1 | 2, tried?: Tried): string {
  const { value, factor, factorFirst } = exercise;
  const result = value * factor;
  if (attempt === 1) {
    const answer = triedNumber(tried);
    const slip = answer === null || answer === result ? null : multiplySlip(exercise, answer);
    return slip ?? multiplyMethod(exercise);
  }
  const units = value % 10;
  const tens = value - units;
  if (units === 0) {
    const t = tens / 10;
    return `${factor} × ${t} = ${factor * t}, donc ${productText(exercise)} = ${result}.`;
  }
  const [a, b] = factorFirst
    ? [`${factor} × ${tens}`, `${factor} × ${units}`]
    : [`${tens} × ${factor}`, `${units} × ${factor}`];
  return `${a} = ${tens * factor} et ${b} = ${units * factor}.\n${tens * factor} + ${units * factor} = ${result}.`;
}

/** By tens: the table alone, one 0 too many, a sum, the next row of the table; else the units. */
export function multiplyLures({ value, factor }: MultiplyExercise): number[] {
  const units = value % 10;
  const tens = value - units;
  if (units === 0) {
    const t = tens / 10;
    return [factor * t, factor * t * 100, factor + value, (t + 1) * factor * 10];
  }
  return [tens * factor + units, tens * factor, (tens / 10 + units) * factor, value * factor - 10];
}
