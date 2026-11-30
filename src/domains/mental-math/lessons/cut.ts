import { defineLesson } from '../../../core/registry';
import type { Figure } from '../../../core/types';
import { MULTIPLY, multiply } from '../multiply';

const grid = (products: boolean): Figure => ({
  kind: 'dots',
  rows: 4,
  columns: 13,
  split: 10,
  products,
});
const cut = (value: number, factor: number, products: boolean): Figure => ({
  kind: 'cut',
  value,
  factor,
  products,
});
/** `value × factor = ?` beside its cut figure, both products written: only the sum is left. */
const cutProduct = (value: number, factor: number) => ({
  ...multiply(value, factor, false, false, 2),
  figure: cut(value, factor, true),
});

/**
 * 23 × 7 is 20 × 7 + 3 × 7 (#181): a grid of dots cut in two, then the number cut, the tens in
 * blue and the units in green, as in the place-value table.
 */
export const CUT = defineLesson({
  id: `${MULTIPLY}/couper`,
  skill: MULTIPLY,
  title: 'Couper le grand nombre',
  fromLevel: 2,
  steps: [
    {
      kind: 'explain',
      text: '4 × 13, ce sont 4 rangées de 13 points.\nJe coupe 13 : 10 en bleu, 3 en vert.',
      figure: grid(false),
    },
    {
      kind: 'explain',
      text: 'J’ajoute le bleu et le vert : 40 + 12 = 52.\nDonc 4 × 13 = 52.',
      figure: grid(true),
    },
    {
      kind: 'explain',
      text: 'Pour 23 × 7, je coupe 23 :\n20 en bleu, 3 en vert.',
      figure: cut(23, 7, false),
    },
    {
      kind: 'explain',
      text: '20 × 7 = 140 et 3 × 7 = 21.\nJ’ajoute : 140 + 21 = 161.',
      demo: cutProduct(23, 7),
    },
    {
      kind: 'guidedExample',
      text: 'À toi ! Le bleu et le vert sont calculés.\nAjoute-les pour trouver 14 × 6.',
      exercise: cutProduct(14, 6),
    },
    { kind: 'check', count: 2, level: 2 },
  ],
});
