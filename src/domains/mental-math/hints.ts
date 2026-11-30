import type { Tried } from '../../core/types';
import { triedNumber } from '../../core/validate';
import { formatNumber } from '../numbers/words';
import { complementLures } from './lures';
import type {
  ComplementExercise,
  DoubleHalfExercise,
  DoublingExercise,
  OperationExercise,
  Operator,
  TimesTenExercise,
} from './generators';

function apply(a: number, op: Operator, b: number): number {
  return op === '+' ? a + b : a - b;
}

const OPPOSITE: Record<Operator, Operator> = { '+': '−', '−': '+' };

/** The round number next to it, and what corrects it: 9 → 10 and 1, 11 → 10 and −1, 28 → 30 and 2. */
function nearTen(b: number): { round: number; gap: number } {
  const round = Math.round(b / 10) * 10;
  return { round, gap: round - b };
}

/** Through the round number: « Ajouter 28, c’est ajouter 30 puis enlever 2. » */
function nearTenMethod(op: Operator, b: number): string {
  const { round, gap } = nearTen(b);
  const [verb, base] = op === '+' ? ['Ajouter', 'ajouter'] : ['Enlever', 'enlever'];
  if (gap < 0) return `${verb} ${b}, c’est ${base} ${round} puis encore ${-gap}.`;
  return `${verb} ${b}, c’est ${base} ${round} puis ${op === '+' ? 'enlever' : 'remettre'} ${gap}.`;
}

/** The round number added or taken away, its correction forgotten (#168). */
function roundOnly(op: Operator, b: number): string {
  const { round, gap } = nearTen(b);
  if (op === '+') {
    return gap < 0
      ? `Tu as ajouté ${round}.\nAjoute encore ${-gap}.`
      : `Tu as ajouté ${round}, c’est ${gap} de trop.\nEnlève encore ${gap}.`;
  }
  return gap < 0
    ? `Tu as enlevé ${round}.\nEnlève encore ${-gap}.`
    : `Tu as enlevé ${round}, c’est ${gap} de trop.\nRemets ${gap}.`;
}

const tenForgotten = (a: number, b: number) =>
  `Tu as écrit les unités, pas la dizaine.\n${a} + ${b}, c’est plus que 10.`;

/** The mistake named, then the method: the hint after a recognised wrong answer (#168). */
export const named = (mistake: string, method: string) => `${mistake}\n${method}`;

/** The last digits right, the tens or the hundreds miscounted. */
export function digitsSlip(answer: number, result: number): string | null {
  if (answer % 100 === result % 100) {
    return named('Les dizaines et les unités sont bonnes.', 'Recompte les centaines.');
  }
  if (answer % 10 === result % 10)
    return named('Les unités sont bonnes.', 'Recompte les dizaines.');
  return null;
}

/** 1: one off, or the ten forgotten, else the method; 2: the sum worked out. */
export function sumHint(exercise: OperationExercise, attempt: 1 | 2, tried?: Tried): string {
  const { a, b } = exercise;
  const result = a + b;
  const answer = triedNumber(tried);
  if (attempt === 1 && answer !== null && answer !== result) {
    if (result > 10 && answer === result - 10) return tenForgotten(a, b);
    if (Math.abs(answer - result) === 1) {
      return named('Tu es à 1 du bon nombre.', sumMethod(exercise, 1));
    }
  }
  return sumMethod(exercise, attempt);
}

function sumMethod({ a, b }: OperationExercise, attempt: 1 | 2): string {
  const big = Math.max(a, b);
  const small = Math.min(a, b);
  const result = a + b;
  if (a === b) {
    return attempt === 1 ? `C’est le double de ${a}.` : `Le double de ${a}, c’est ${result}.`;
  }
  if (result <= 10) {
    return attempt === 1
      ? `Pars de ${big} et avance de ${small}.`
      : `${big} + ${small} = ${result}.`;
  }
  const toTen = 10 - big;
  if (attempt === 1) return `Pars de ${big}, va jusqu’à 10, puis ajoute le reste.`;
  return `${big} + ${toTen} = 10, puis 10 + ${small - toTen} = ${result}.`;
}

/** What a wrong result tells: the units right but the tens not, or a subtraction upside down. */
function addSubtractSlip({ a, op, b }: OperationExercise, answer: number): string | null {
  const result = apply(a, op, b);
  const [ua, ub] = [a % 10, b % 10];
  const crosses = op === '+' ? ua + ub >= 10 : ub > ua;
  if (answer % 10 === result % 10) {
    const right = 'Les unités sont bonnes.';
    if (op === '+' && crosses && answer === result - 10) {
      return named(right, `${ua} + ${ub} = ${ua + ub} : garde la dizaine en plus !`);
    }
    if (op === '−' && crosses && answer === result + 10) {
      return named(right, 'Tu as défait une dizaine : il en reste une de moins.');
    }
    return named(right, 'Recompte les dizaines.');
  }
  if (op === '−' && crosses && answer === a - ua - (b - ub) + ub - ua) {
    const upside = `Tu as fait ${ub} − ${ua}, à l’envers.`;
    if (b < 10) return named(upside, `Descends d’abord jusqu’à ${a - ua}, puis enlève le reste.`);
    return named(upside, `Enlève d’abord ${b - ub}, puis encore ${ub}.`);
  }
  return null;
}

/**
 * 1: the mistake when recognised, else units first, by the ten when crossing it, tens then units
 * for two-digit numbers; 2: the steps worked out.
 */
export function addSubtractHint(
  exercise: OperationExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  const { a, op, b } = exercise;
  const answer = triedNumber(tried);
  if (attempt === 1 && answer !== null && answer !== apply(a, op, b)) {
    const slip = addSubtractSlip(exercise, answer);
    if (slip) return slip;
  }
  if (b < 10) return oneDigitHint(exercise, attempt);
  const result = apply(a, op, b);
  const units = b % 10;
  if (units === 0) {
    const tens = a - (a % 10);
    if (attempt === 1) return `Compte en dizaines : ${tens / 10} ${op} ${b / 10} dizaines.`;
    return `${tens} ${op} ${b} = ${apply(tens, op, b)}, donc ${a} ${op} ${b} = ${result}.`;
  }
  if (attempt === 1) {
    return op === '+'
      ? 'Ajoute d’abord les dizaines, puis les unités.'
      : 'Enlève d’abord les dizaines, puis les unités.';
  }
  const middle = apply(a, op, b - units);
  return `${a} ${op} ${b - units} = ${middle}, puis ${middle} ${op} ${units} = ${result}.`;
}

function oneDigitHint({ a, op, b }: OperationExercise, attempt: 1 | 2): string {
  const result = apply(a, op, b);
  const crosses = op === '+' ? (a % 10) + b >= 10 : b > a % 10;
  if (!crosses) {
    const step = `${a % 10} ${op} ${b}`;
    if (attempt === 1) return `Calcule les unités : ${step}.`;
    return `${step} = ${apply(a % 10, op, b)}, donc ${a} ${op} ${b} = ${result}.`;
  }
  const ten = a - (a % 10) + (op === '+' ? 10 : 0);
  if (attempt === 1) {
    return op === '+'
      ? `Va d’abord jusqu’à ${ten}, puis ajoute le reste.`
      : `Descends d’abord jusqu’à ${ten}, puis enlève le reste.`;
  }
  const first = Math.abs(ten - a);
  return `${a} ${op} ${first} = ${ten}, puis ${ten} ${op} ${b - first} = ${result}.`;
}

/**
 * Through the round number next to it: + 9 is + 10 − 1, − 29 is − 30 + 1…; the round number
 * alone, its correction made the wrong way (9 and 11 swapped) or the tens miscounted, named.
 */
export function nineElevenHint(
  { a, op, b }: OperationExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  const { round, gap } = nearTen(b);
  const result = apply(a, op, b);
  if (attempt === 1) {
    const method = nearTenMethod(op, b);
    const answer = triedNumber(tried);
    if (answer === null || answer === result) return method;
    if (answer === apply(a, op, round)) return roundOnly(op, b);
    const wrongWay = round + gap;
    if (answer === apply(a, op, wrongWay)) {
      return named(`Ça, c’est ${formatNumber(a)} ${op} ${wrongWay}.`, method);
    }
    return digitsSlip(answer, result) ?? method;
  }
  const fix = gap < 0 ? op : OPPOSITE[op];
  const middle = apply(a, op, round);
  return (
    `${formatNumber(a)} ${op} ${round} = ${formatNumber(middle)}, ` +
    `puis ${formatNumber(middle)} ${fix} ${Math.abs(gap)} = ${formatNumber(result)}.`
  );
}

/**
 * Counting up to 10, by tens to 100, or up to the next ten then to 100; an answer one (or one
 * ten) off is first checked: « 3 + 6 = 9, pas 10 ».
 */
export function complementHint(
  exercise: ComplementExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  const { given, target } = exercise;
  const answer = triedNumber(tried);
  if (attempt === 1 && answer !== null && complementLures(exercise).includes(answer)) {
    const check = `${given} + ${answer} = ${given + answer}, pas ${target}.`;
    return named(check, complementMethod(exercise, 1));
  }
  return complementMethod(exercise, attempt);
}

function complementMethod({ given, target }: ComplementExercise, attempt: 1 | 2): string {
  const missing = target - given;
  if (target === 10) {
    return attempt === 1 ? `Compte de ${given} jusqu’à 10.` : `${given} + ${missing} = 10.`;
  }
  if (given % 10 === 0) {
    if (attempt === 1) return `Compte en dizaines, de ${given / 10} jusqu’à 10.`;
    return `${given / 10} + ${missing / 10} = 10, donc ${given} + ${missing} = 100.`;
  }
  const ten = given - (given % 10) + 10;
  if (attempt === 1) return `Va d’abord jusqu’à ${ten}, puis jusqu’à 100.`;
  return (
    `${given} + ${ten - given} = ${ten}, puis ${ten} + ${100 - ten} = 100.\n` +
    `${ten - given} + ${100 - ten} = ${missing}.`
  );
}

/** What a wrong double or half tells: the number copied, the ten forgotten, the double… */
function doubleHalfSlip(exercise: DoubleHalfExercise, answer: number): string | null {
  const { kind, value } = exercise;
  if (kind === 'double') {
    const double = 2 * value;
    if (answer === value) return `Tu as recopié ${value}.\nLe double, c’est ${value} + ${value}.`;
    if (value <= 10 && double > 10 && answer === double - 10) return tenForgotten(value, value);
    if (value > 10 && answer % 10 === double % 10) {
      return `Les unités sont bonnes.\nRecompte le double de ${value - (value % 10)}.`;
    }
    return null;
  }
  if (answer === 2 * value) {
    const shown = formatNumber(value);
    return `Ça, c’est le double de ${shown}.\nLa moitié est plus petite que ${shown}.`;
  }
  if (Math.abs(answer - value / 2) === 5) {
    const check = `${answer} + ${answer} = ${formatNumber(2 * answer)}, pas ${formatNumber(value)}.`;
    return named(check, doubleHalfMethod(exercise, 1));
  }
  return null;
}

/** 1: the mistake when recognised, else the method; 2: the double or half worked out. */
export function doubleHalfHint(
  exercise: DoubleHalfExercise,
  attempt: 1 | 2,
  tried?: Tried,
): string {
  const { kind, value } = exercise;
  const answer = triedNumber(tried);
  const right = kind === 'double' ? 2 * value : value / 2;
  if (attempt === 1 && answer !== null && answer !== right) {
    const slip = doubleHalfSlip(exercise, answer);
    if (slip) return slip;
  }
  return doubleHalfMethod(exercise, attempt);
}

/** Small or round numbers as a sum; other ones tens and units apart. */
function doubleHalfMethod({ kind, value }: DoubleHalfExercise, attempt: 1 | 2): string {
  const units = value % 10;
  const tens = value - units;
  const f = formatNumber;
  if (kind === 'double') {
    if (value <= 10 || units === 0) {
      return attempt === 1
        ? `Le double de ${value}, c’est ${value} + ${value}.`
        : `${value} + ${value} = ${f(2 * value)}.`;
    }
    if (attempt === 1) return 'Double les dizaines, puis les unités.';
    return (
      `Double de ${tens} : ${2 * tens}. Double de ${units} : ${2 * units}.\n` +
      `${2 * tens} + ${2 * units} = ${2 * value}.`
    );
  }
  const half = value / 2;
  // An odd number of tens or hundreds (130, 700): the even part, then the ten or the hundred.
  const rank = value >= 200 ? 100 : 10;
  if (value > 20 && units === 0 && (value / rank) % 2 === 1) {
    const even = value - rank;
    if (attempt === 1)
      return `Coupe ${f(value)} en ${f(even)} et ${rank}, puis prends leurs moitiés.`;
    return (
      `Moitié de ${f(even)} : ${even / 2}. Moitié de ${rank} : ${rank / 2}.\n` +
      `${even / 2} + ${rank / 2} = ${half}.`
    );
  }
  if (value <= 20 || units === 0) {
    return attempt === 1
      ? `Cherche le nombre qui, ajouté à lui-même, fait ${f(value)}.`
      : `${half} + ${half} = ${f(value)}, donc la moitié de ${f(value)} est ${half}.`;
  }
  if (attempt === 1) return 'Partage les dizaines, puis les unités.';
  return (
    `Moitié de ${tens} : ${tens / 2}. Moitié de ${units} : ${units / 2}.\n` +
    `${tens / 2} + ${units / 2} = ${half}.`
  );
}

const RANKS: Record<number, [string, string]> = {
  10: ['dizaine', 'dizaines'],
  100: ['centaine', 'centaines'],
};

/** What a wrong product by 10 or 100 tells: the other rank, one zero too many, or a sum. */
function timesTenSlip({ value, factor, factorFirst }: TimesTenExercise, answer: number) {
  const times = (k: number) =>
    factorFirst ? `${formatNumber(k)} × ${value}` : `${value} × ${formatNumber(k)}`;
  const other = factor === 10 ? 100 : 10;
  if (answer === value * other) return `Ça, c’est ${times(other)} : ${value} ${RANKS[other][1]}.`;
  if (factor === 100 && answer === value * 1000) return `Ça, c’est ${times(1000)}.`;
  if (answer !== value + factor) return null;
  const sum = factorFirst ? `${factor} + ${value}` : `${value} + ${factor}`;
  return `${sum} = ${value + factor} : c’est une addition.`;
}

/** Each unit becomes a ten (or a hundred), whatever the order; the wrong rank or a sum named. */
export function timesTenHint(exercise: TimesTenExercise, attempt: 1 | 2, tried?: Tried): string {
  const { value, factor, factorFirst } = exercise;
  const [one, many] = RANKS[factor];
  if (attempt === 1) {
    const method = `× ${factor} : chaque unité devient une ${one}.`;
    const answer = triedNumber(tried);
    const slip = answer === null ? null : timesTenSlip(exercise, answer);
    if (slip) return named(slip, method);
    return factorFirst ? `${factor} × ${value}, c’est ${value} × ${factor}.\n${method}` : method;
  }
  const product = factorFirst ? `${factor} × ${value}` : `${value} × ${factor}`;
  return `${product} = ${formatNumber(value * factor)} : ${value} ${many}.`;
}

const DOUBLINGS: Record<4 | 8, string> = { 4: 'deux fois', 8: 'trois fois' };

/** Doubling twice or three times; with the doubles written, the one left to find. */
function doublingMethod({ factor, figure }: DoublingExercise): string {
  const method = `Multiplier par ${factor}, c’est doubler ${DOUBLINGS[factor]}.`;
  if (figure?.kind !== 'doubling') return method;
  return `${method}\nIl reste le double de ${figure.values.at(-2)}.`;
}

/** One double too few or too many, a sum, or the tens of a double miscounted. */
function doublingSlip(exercise: DoublingExercise, answer: number): string | null {
  const { value, factor, factorFirst } = exercise;
  const times = (k: number) => (factorFirst ? `${k} × ${value}` : `${value} × ${k}`);
  if (answer === 2 * value) {
    return `Ça, c’est le double de ${value}.\nDouble encore ${factor === 4 ? 'une fois' : 'deux fois'}.`;
  }
  if (factor === 8 && answer === 4 * value) {
    return `Ça, c’est ${times(4)} : deux doubles.\nDouble encore une fois.`;
  }
  if (factor === 4 && answer === 8 * value) {
    return `Ça, c’est ${times(8)} : trois doubles.\nDouble seulement deux fois.`;
  }
  if (answer === value + factor) {
    const sum = factorFirst ? `${factor} + ${value}` : `${value} + ${factor}`;
    return named(
      `${sum} = ${answer} : c’est une addition.`,
      doublingMethod(exercise).split('\n')[0],
    );
  }
  return digitsSlip(answer, value * factor);
}

/** 1: the mistake when recognised, else the doubling; 2: each double worked out. */
export function doublingHint(exercise: DoublingExercise, attempt: 1 | 2, tried?: Tried): string {
  const { value, factor, factorFirst } = exercise;
  const result = value * factor;
  if (attempt === 1) {
    const answer = triedNumber(tried);
    const slip = answer === null || answer === result ? null : doublingSlip(exercise, answer);
    return slip ?? doublingMethod(exercise);
  }
  const doubles = factor === 4 ? [2 * value, result] : [2 * value, 4 * value, result];
  const product = factorFirst ? `${factor} × ${value}` : `${value} × ${factor}`;
  return `${value} doublé : ${doubles.join(', puis ')}.\nDonc ${product} = ${result}.`;
}
