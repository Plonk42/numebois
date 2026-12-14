import { defineLesson } from '../../../core/registry';
import type { Figure } from '../../../core/types';
import { SUBTRACT, subtractOperation } from '../generators';

const jumps = (values: (number | null)[], ...taken: number[]): Figure => ({
  kind: 'jumps',
  values,
  labels: taken.map((n) => `− ${n}`),
});

/** 32 − 5 goes down to the ten first, 32 − 2 = 30, then takes the rest away, 30 − 3 (#230). */
export const BY_THE_TEN = defineLesson({
  id: `${SUBTRACT}/par-la-dizaine`,
  skill: SUBTRACT,
  title: 'Passer par la dizaine',
  steps: [
    {
      kind: 'explain',
      text: 'Pour 32 − 5, je descends d’abord à la dizaine : 30.\nDe 32 à 30, j’enlève 2.',
      figure: jumps([32, 30], 2),
    },
    {
      kind: 'explain',
      text: 'Il reste 3 à enlever, car 5, c’est 2 + 3.\nJ’enlève 3 à 30 : 30 − 3 = 27.\nDonc 32 − 5 = 27.',
      figure: jumps([32, 30, 27], 2, 3),
    },
    {
      kind: 'explain',
      text: 'Pour 54 − 7, je descends à 50 : j’enlève\u00a04.\nIl reste 3 à enlever : 50 − 3 = 47.',
      demo: { ...subtractOperation(54, 7, 1), figure: jumps([54, 50, 47], 4, 3) },
    },
    {
      kind: 'guidedExample',
      text: 'À toi ! Pour 43 − 6, descends d’abord à\u00a040.\nPuis enlève ce qui reste.',
      exercise: { ...subtractOperation(43, 6, 1), figure: jumps([43, 40, null], 3, 3) },
    },
    { kind: 'check', count: 2, level: 1 },
  ],
});
