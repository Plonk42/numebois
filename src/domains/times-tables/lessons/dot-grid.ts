import { defineLesson } from '../../../core/registry';
import { levelOfProduct, product, PRODUCTS } from '../generators';

/** 3 × 5 shown as dots to count, its answer above the keypad. */
const rowsOfDots = (a: number, b: number) => ({
  ...product(a, b, levelOfProduct(a, b)),
  figure: { kind: 'dots', rows: a, columns: b } as const,
  input: { kind: 'keypad', maxDigits: 3 } as const,
});

/**
 * A product is rows of dots: count them by rows, then the same grid turned beside it, so the
 * child sees the rows become columns (#52).
 */
export const DOT_GRID = defineLesson({
  id: `${PRODUCTS}/quadrillage`,
  skill: PRODUCTS,
  title: 'Le quadrillage de points',
  steps: [
    {
      kind: 'explain',
      text: '3 × 4, ce sont 3 rangées de 4 points.\nUne rangée, c’est une ligne de points.',
      figure: { kind: 'dots', rows: 3, columns: 4 },
    },
    {
      kind: 'explain',
      text: 'Je compte rangée par rangée : 4, 8, 12.\nDonc 3 × 4 = 12.',
      figure: { kind: 'dots', rows: 3, columns: 4, counts: true },
    },
    {
      kind: 'explain',
      text: 'Je tourne le quadrillage d’un quart de tour.\nLes rangées deviennent des colonnes.',
      figure: { kind: 'dots', rows: 3, columns: 4, turned: true },
    },
    {
      kind: 'explain',
      text: 'Maintenant, 4 rangées de 3 : toujours 12 points.\nTu connais 3 × 4 ? Alors tu connais 4 × 3 !',
      figure: { kind: 'dots', rows: 3, columns: 4, counts: true, turned: true },
    },
    {
      kind: 'guidedExample',
      text: '3 rangées de 5 points :\ncompte rangée par rangée.',
      exercise: rowsOfDots(3, 5),
    },
    { kind: 'check', count: 2, level: 0 },
  ],
});
