import { describe, expect, it } from 'vitest';
import { Rng } from '../../core/rng';
import { mentalMath } from './index';
import {
  MISSING_TERM,
  MISSING_TERM_LEVELS,
  generateMissingTerm,
  missingTerm,
  missingTermFacts,
  missingTermHint,
  type MissingTermExercise,
} from './missing-term';

const RULES: ((e: MissingTermExercise) => boolean)[] = [
  (e) => e.a + e.b <= 10 && !e.resultFirst,
  (e) => e.a + e.b > 10 && !e.resultFirst,
  (e) => e.resultFirst,
  () => true,
];

describe('les additions à trou (#183)', () => {
  it('declares one rule per level and refuses an unknown level', () => {
    expect(RULES).toHaveLength(MISSING_TERM_LEVELS);
    expect(() => generateMissingTerm(new Rng(1), MISSING_TERM_LEVELS)).toThrow(RangeError);
  });

  RULES.forEach((rule, level) => {
    it(`level ${level}: 1 000 seeds within the constraints`, () => {
      const statements = new Set<string>();
      const sides = new Set<boolean>();
      for (let seed = 0; seed < 1000; seed++) {
        const e = generateMissingTerm(new Rng(seed), level);
        expect(rule(e), e.statement).toBe(true);
        expect(e.a >= 1 && e.a <= 9 && e.b >= 1 && e.b <= 9).toBe(true);
        expect(e.answer).toBe(String(e.hidden === 'a' ? e.a : e.b));
        expect(missingTermFacts.all).toContain(missingTermFacts.of(e));
        statements.add(e.statement);
        sides.add(e.resultFirst);
      }
      expect(statements.size).toBeGreaterThan(8);
      if (level === 3) expect(sides.size).toBe(2);
    });
  });

  it('writes the sum on either side', () => {
    const s = (hidden: 'a' | 'b', resultFirst: boolean) =>
      missingTerm([7, 3], hidden, resultFirst, 3).statement.replaceAll('\u00a0', ' ');
    expect(s('b', true)).toBe('10 = 7 + ?');
    expect(s('a', false)).toBe('? + 3 = 10');
  });

  it('declares the 45 pairs once, in two branches; the drill asks both sides', () => {
    expect(missingTermFacts.all).toHaveLength(45);
    const grouped = missingTermFacts.groups!.flatMap((group) => group.facts);
    expect([...grouped].sort()).toEqual([...missingTermFacts.all].sort());
    const sides = new Set<boolean>();
    for (const [i, fact] of missingTermFacts.all.entries()) {
      const e = missingTermFacts.exercise(fact, new Rng(i));
      expect(missingTermFacts.of(e)).toBe(fact);
      sides.add(e.resultFirst);
    }
    expect(sides.size).toBe(2);
  });

  it('hints: counting up, both numbers added, the number copied, one off', () => {
    const tried = (answer: number) => ({ answer: String(answer) });
    const e = missingTerm([4, 8], 'b', true, 2);
    expect(missingTermHint(e, 1)).toBe('Va de 4 jusqu’à 10, puis jusqu’à 12.');
    expect(missingTermHint(e, 2)).toBe('4 + 8 = 12, donc il manque 8.');
    expect(missingTermHint(e, 1, tried(16))).toBe(
      'Tu as fait 4 + 12.\nCherche ce qu’il faut ajouter à 4.',
    );
    expect(missingTermHint(e, 1, tried(4))).toBe(
      'Tu as recopié le 4.\nVa de 4 jusqu’à 10, puis jusqu’à 12.',
    );
    expect(missingTermHint(e, 1, tried(12))).toBe(
      'Tu as recopié le 12.\nVa de 4 jusqu’à 10, puis jusqu’à 12.',
    );
    expect(missingTermHint(e, 1, tried(7))).toBe(
      '4 + 7 = 11, pas 12.\nVa de 4 jusqu’à 10, puis jusqu’à 12.',
    );
    expect(missingTermHint(missingTerm([3, 4], 'a', false, 0), 1)).toBe('Compte de 4 jusqu’à 7.');
  });

  it('every lure is a recognised mistake', () => {
    const skill = mentalMath.skills.find((s) => s.id === MISSING_TERM)!;
    for (let level = 0; level < MISSING_TERM_LEVELS; level++) {
      for (let seed = 0; seed < 1000; seed++) {
        const exercise = generateMissingTerm(new Rng(seed), level);
        for (const lure of skill.lures!(exercise)) {
          if (String(lure) === exercise.answer) continue;
          const hint = skill.hint(exercise, 1, { answer: String(lure) });
          expect(hint, `${exercise.statement} → ${lure}`).not.toBe(skill.hint(exercise, 1));
        }
      }
    }
  });
});
