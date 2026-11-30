import { describe, expect, it } from 'vitest';
import { Rng } from '../../core/rng';
import { mentalMath } from './index';
import {
  MULTIPLY,
  MULTIPLY_LEVELS,
  generateMultiply,
  multiply,
  multiplyHint,
  type MultiplyExercise,
} from './multiply';

const round = (n: number) => n % 10 === 0;
const statementOf = ({ value, factor, factorFirst }: MultiplyExercise) =>
  (factorFirst ? [factor, '×', value] : [value, '×', factor]).join('\u00a0');

/** One rule per level (#181), checked on 1 000 seeds. */
const RULES: ((e: MultiplyExercise) => boolean)[] = [
  (e) => round(e.value) && e.factor <= 5 && e.factorFirst && e.split,
  (e) => round(e.value) && !e.split,
  (e) => !round(e.value) && e.value <= 39 && !e.factorFirst && e.split,
  (e) => !round(e.value) && e.value <= 49 && !e.factorFirst && !e.split,
  (e) => e.value <= 99 && !e.split,
];

describe('multiplier de tête : 9 × 40, 23 × 7', () => {
  it('declares one rule per level and refuses an unknown level', () => {
    expect(RULES).toHaveLength(MULTIPLY_LEVELS);
    expect(() => generateMultiply(new Rng(1), MULTIPLY_LEVELS)).toThrow(RangeError);
  });

  RULES.forEach((rule, level) => {
    it(`level ${level}: 1 000 seeds within the constraints`, () => {
      const statements = new Set<string>();
      for (let seed = 0; seed < 1000; seed++) {
        const e = generateMultiply(new Rng(seed), level);
        expect(rule(e), e.statement).toBe(true);
        expect(e.value >= 11 && e.value <= 99 && e.factor >= 2 && e.factor <= 9).toBe(true);
        expect(Number(e.answer)).toBe(e.value * e.factor);
        expect(Number(e.answer)).toBeLessThanOrEqual(999);
        expect(e.statement.startsWith(statementOf(e))).toBe(true);
        statements.add(e.statement);
      }
      expect(statements.size).toBeGreaterThan(8);
    });
  });

  it('level 4 mixes tens and two-digit numbers, in both orders', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 1000; seed++) {
      const e = generateMultiply(new Rng(seed), 4);
      seen.add(`${round(e.value)}:${e.factorFirst}`);
    }
    expect([...seen].sort()).toEqual(['false:false', 'false:true', 'true:false', 'true:true']);
  });

  it('writes the calculation split as the programme does', () => {
    expect(multiply(40, 3, true, true, 0).statement).toBe(
      '3\u00a0×\u00a040 = 3\u00a0×\u00a04\u00a0×\u00a010 = ?',
    );
    expect(multiply(23, 7, false, true, 2).statement).toBe('23\u00a0×\u00a07');
    expect(multiply(23, 7, false, true, 2).figure).toEqual({ kind: 'cut', value: 23, factor: 7 });
    expect(multiply(23, 7, false, false, 3).figure).toBeUndefined();
  });
});

describe('multiplier de tête : indices', () => {
  const tried = (answer: number) => ({ answer: String(answer) });

  it('by tens: the table, then × 10', () => {
    const e = multiply(40, 9, true, false, 1);
    expect(multiplyHint(e, 1)).toBe('Calcule 9 × 4, puis multiplie par 10.');
    expect(multiplyHint(e, 2)).toBe('9 × 4 = 36, donc 9 × 40 = 360.');
    expect(multiplyHint(e, 1, tried(36))).toBe('Ça, c’est 9 × 4.\nMultiplie encore par 10.');
    expect(multiplyHint(e, 1, tried(3600))).toBe(
      'Tu as écrit un 0 de trop.\nCalcule 9 × 4, puis multiplie par 10.',
    );
    expect(multiplyHint(e, 1, tried(49))).toBe(
      '9 + 40 = 49 : c’est une addition.\nCalcule 9 × 4, puis multiplie par 10.',
    );
    expect(multiplyHint(e, 1, tried(450))).toBe('Le 0 est bon.\nVérifie 9 × 4 dans la table de 9.');
  });

  it('two digits: the tens, then the units, added', () => {
    const e = multiply(23, 7, false, false, 3);
    expect(multiplyHint(e, 1)).toBe('Calcule 20 × 7, puis 3 × 7, et ajoute.');
    expect(multiplyHint(e, 2)).toBe('20 × 7 = 140 et 3 × 7 = 21.\n140 + 21 = 161.');
    expect(multiplyHint(e, 1, tried(143))).toBe(
      'Tu as ajouté 3 sans le multiplier.\nCalcule aussi 3 × 7.',
    );
    expect(multiplyHint(e, 1, tried(140))).toBe('Ça, c’est seulement 20 × 7.\nAjoute 3 × 7.');
    expect(multiplyHint(e, 1, tried(35))).toBe(
      '20 × 7, c’est 140, pas 14.\nCalcule 20 × 7, puis 3 × 7, et ajoute.',
    );
    expect(multiplyHint(e, 1, tried(151))).toBe('Les unités sont bonnes.\nRecompte les dizaines.');
    expect(multiplyHint(e, 1, tried(17))).toBe(multiplyHint(e, 1));
  });

  it('every lure is a recognised mistake, on 1 000 seeds', () => {
    const skill = mentalMath.skills.find((s) => s.id === MULTIPLY)!;
    for (let level = 0; level < MULTIPLY_LEVELS; level++) {
      for (let seed = 0; seed < 1000; seed++) {
        const exercise = generateMultiply(new Rng(seed), level);
        for (const lure of skill.lures!(exercise)) {
          if (lure < 0 || String(lure) === exercise.answer) continue;
          const hint = skill.hint(exercise, 1, tried(lure));
          expect(hint, `${exercise.statement} → ${lure}`).not.toBe(skill.hint(exercise, 1));
        }
      }
    }
  });
});
