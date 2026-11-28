import { defineLesson } from '../../../core/registry';
import { composeExercise, DECOMPOSE } from '../generators';

/** Each digit is worth its rank: the place-value table, the blocks, then the sum (#52). */
export const PLACE_VALUE = defineLesson({
  id: `${DECOMPOSE}/valeur-des-chiffres`,
  skill: DECOMPOSE,
  title: 'La valeur des chiffres',
  steps: [
    {
      kind: 'explain',
      text: 'Dans 347, chaque chiffre a sa colonne.\nSa colonne dit ce qu’il vaut.',
      figure: { kind: 'place-value', digits: [3, 4, 7] },
    },
    {
      kind: 'explain',
      text: '3 plaques, c’est 3 centaines : 300.\n4 barres, c’est 4 dizaines : 40.\n7 petits carrés, c’est 7 unités : 7.',
      figure: { kind: 'blocks', hundreds: 3, tens: 4, units: 7 },
    },
    {
      kind: 'explain',
      text: 'Alors 300 + 40 + 7 = 347.',
      demo: composeExercise(347, 'sum', 0),
    },
    {
      kind: 'guidedExample',
      text: 'Une plaque vaut 100, une barre 10, un petit carré 1.\nCompte les plaques, puis les barres, puis les petits carrés.',
      exercise: composeExercise(526, 'blocks', 0),
    },
    { kind: 'check', count: 2, level: 0 },
  ],
});
