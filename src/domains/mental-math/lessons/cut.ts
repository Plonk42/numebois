import { defineLesson } from '../../../core/registry';
import { MULTIPLY, multiply } from '../multiply';

const CUT_GRID = { kind: 'dots', rows: 4, columns: 13, split: 10 } as const;

/** 23 × 7 is 20 × 7 + 3 × 7: the rows of a grid of dots cut in two (#181). */
export const CUT = defineLesson({
  id: `${MULTIPLY}/couper`,
  skill: MULTIPLY,
  title: 'Couper le grand nombre',
  fromLevel: 2,
  steps: [
    {
      kind: 'explain',
      text: '4 × 13, ce sont 4 rangées de 13 points.\nJe coupe chaque rangée : 10 points, puis 3.',
      figure: CUT_GRID,
    },
    {
      kind: 'explain',
      text: 'À gauche, 4 × 10 = 40. À droite, 4 × 3 = 12.\nEnsemble, 40 + 12 = 52 : donc 4 × 13 = 52.',
      figure: CUT_GRID,
    },
    {
      kind: 'explain',
      text: 'Pour 23 × 7, je coupe 23 en 20 et 3.\n20 × 7 = 140 et 3 × 7 = 21.\n140 + 21 = 161.',
      demo: multiply(23, 7, false, true, 2),
    },
    {
      kind: 'guidedExample',
      text: 'À toi ! Pour 14 × 6, coupe 14 en 10 et 4.\nCalcule 10 × 6, puis 4 × 6, et ajoute.',
      exercise: multiply(14, 6, false, true, 2),
    },
    { kind: 'check', count: 2, level: 2 },
  ],
});
