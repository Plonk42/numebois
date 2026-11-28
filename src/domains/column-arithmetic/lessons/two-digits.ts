import { defineLesson } from '../../../core/registry';
import { MULTIPLY, multiplication } from '../generators';

/**
 * Multiplying by a number of two digits (#176), as in class: a line for the units, a line for
 * the tens that starts with a 0, then their sum. For the levels by two digits: offered when they
 * resist, and in the Carnet once seen.
 */
export const TWO_DIGITS = defineLesson({
  id: `${MULTIPLY}/deux-chiffres`,
  skill: MULTIPLY,
  title: 'Multiplier par deux chiffres',
  fromLevel: 6,
  steps: [
    {
      kind: 'explain',
      text: '14, c’est 4 + 10.\nPour 32 × 14, je fais deux lignes : 32 × 4, puis 32 × 10.\nEnsuite, j’additionne les deux lignes.',
    },
    {
      kind: 'explain',
      text: 'Pour 32 × 10, j’écris d’abord un 0 dans les unités.\nPuis j’écris 32 × 1 à partir des dizaines.',
    },
    {
      kind: 'explain',
      text: '32 × 4 = 128 et 32 × 10 = 320.\n128 + 320 = 448, donc 32 × 14 = 448.',
      demo: multiplication(32, 14, 6),
    },
    {
      kind: 'guidedExample',
      text: 'Tu as posé et calculé 23 × 13,\nligne par ligne.',
      exercise: multiplication(23, 13, 6),
    },
    { kind: 'check', count: 2, level: 7 },
  ],
});
