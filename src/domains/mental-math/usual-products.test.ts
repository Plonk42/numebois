import { describe, expect, it } from 'vitest';
import { Rng } from '../../core/rng';
import { mentalMath } from './index';
import {
  USUAL_PRODUCTS,
  USUAL_PRODUCTS_LEVELS,
  generateUsualProduct,
  usualProduct,
  usualProductFacts,
  usualProductHint,
  type UsualProductExercise,
} from './usual-products';

const RULES: ((e: UsualProductExercise) => boolean)[] = [
  (e) => e.b === 25 && e.hidden === 'product',
  (e) => e.b === 25 && e.hidden !== 'product',
  (e) => e.a * e.b === 60 && e.hidden !== 'product',
  (e) => e.b === 25 || e.a * e.b === 60,
];

describe('multiples de 25, décompositions de 60 (#182)', () => {
  it('declares one rule per level and refuses an unknown level', () => {
    expect(RULES).toHaveLength(USUAL_PRODUCTS_LEVELS);
    expect(() => generateUsualProduct(new Rng(1), USUAL_PRODUCTS_LEVELS)).toThrow(RangeError);
  });

  RULES.forEach((rule, level) => {
    it(`level ${level}: 1 000 seeds within the constraints`, () => {
      const statements = new Set<string>();
      for (let seed = 0; seed < 1000; seed++) {
        const e = generateUsualProduct(new Rng(seed), level);
        expect(rule(e), e.statement).toBe(true);
        expect(e.a >= 2 && e.a <= 6 && e.a < e.b).toBe(true);
        expect(e.a * e.b).toBeLessThanOrEqual(100);
        const answer = { product: e.a * e.b, a: e.a, b: e.b }[e.hidden];
        expect(e.answer).toBe(String(answer));
        expect(usualProductFacts.all).toContain(usualProductFacts.of(e));
        statements.add(e.statement);
      }
      expect(statements.size).toBeGreaterThanOrEqual(6);
    });
  });

  it('writes the missing number on either side, as in class', () => {
    const s = (hidden: 'product' | 'a' | 'b', turned: boolean) =>
      usualProduct([4, 15], hidden, turned, 3).statement.replaceAll('\u00a0', ' ');
    expect(s('product', false)).toBe('4 × 15');
    expect(s('product', true)).toBe('15 × 4');
    expect(s('a', false)).toBe('? × 15 = 60');
    expect(s('b', true)).toBe('60 = 4 × ?');
  });

  it('every fact is asked by the drill, in every way', () => {
    const seen = new Set<string>();
    for (const fact of usualProductFacts.all) {
      for (let seed = 0; seed < 30; seed++) {
        const e = usualProductFacts.exercise(fact, new Rng(seed));
        expect(usualProductFacts.of(e)).toBe(fact);
        seen.add(e.hidden);
      }
    }
    expect([...seen].sort()).toEqual(['a', 'b', 'product']);
  });

  it('hints: counting, the quarters of an hour, a factor checked', () => {
    const tried = (answer: number) => ({ answer: String(answer) });
    const quarters = usualProduct([4, 15], 'b', true, 2);
    expect(usualProductHint(quarters, 1)).toBe(
      'Pense aux quarts d’heure : 4 quarts font une heure.',
    );
    expect(usualProductHint(quarters, 1, tried(16))).toBe(
      '4 × 16 = 64, pas 60.\nPense aux quarts d’heure : 4 quarts font une heure.',
    );
    expect(usualProductHint(quarters, 2)).toBe('15, 30, 45, 60 : 4 × 15 = 60.');
    const three = usualProduct([3, 25], 'product', false, 0);
    expect(usualProductHint(three, 1)).toBe('Compte de 25 en 25, 3 fois.');
    expect(usualProductHint(three, 1, tried(100))).toBe(
      '100, c’est 4 × 25.\nCompte de 25 en 25, 3 fois.',
    );
    expect(usualProductHint(usualProduct([3, 25], 'a', false, 1), 1)).toBe(
      'Compte de 25 en 25 jusqu’à 75.',
    );
  });

  it('every lure is a recognised mistake', () => {
    const skill = mentalMath.skills.find((s) => s.id === USUAL_PRODUCTS)!;
    for (let level = 0; level < USUAL_PRODUCTS_LEVELS; level++) {
      for (let seed = 0; seed < 1000; seed++) {
        const exercise = generateUsualProduct(new Rng(seed), level);
        for (const lure of skill.lures!(exercise)) {
          const hint = skill.hint(exercise, 1, { answer: String(lure) });
          expect(hint, `${exercise.statement} → ${lure}`).not.toBe(skill.hint(exercise, 1));
        }
      }
    }
  });
});
