import { defineLesson } from '../../../core/registry';
import { CLASS_LENGTHS, CONVERT, convertExercise, type Pair } from '../generators';

const METRES: Pair = { family: 'length', big: 'm', small: 'cm' };
const units = CLASS_LENGTHS;

/**
 * The conversion table of the class (#60, #161): the unit given, its units digit in its column,
 * a 0 for each empty one, then read in the unit asked; towards the left, larger units.
 */
export const CONVERSION_TABLE = defineLesson({
  id: `${CONVERT}/le-tableau`,
  skill: CONVERT,
  title: 'Le tableau de conversion',
  steps: [
    {
      kind: 'explain',
      text: 'Chaque unité a sa colonne, la plus grande à gauche.\nUne unité vaut 10 fois celle de sa droite :\n1 m = 10 dm.',
      figure: { kind: 'conversion', units, digits: units.map(() => null), marks: [] },
    },
    {
      kind: 'explain',
      text: '3 m en cm ? J’écris 3 dans la colonne des m.\nPuis un 0 dans chaque colonne jusqu’aux cm : 300 cm.',
      figure: { kind: 'conversion', units, digits: [3, 0, 0, null], marks: [2] },
    },
    {
      kind: 'explain',
      text: '230 cm en dm ? J’écris 230, son 0 dans les cm.\nJe lis jusqu’à la colonne des dm : 23 dm.',
      figure: { kind: 'conversion', units, digits: [2, 3, 0, null], marks: [1] },
    },
    {
      kind: 'explain',
      text: 'Je lis 325 jusqu’à la colonne des cm.\nDonc 3 m 25 cm = 325 cm.',
      demo: convertExercise(METRES, 3, 25, 'total', 1),
    },
    {
      kind: 'guidedExample',
      text: 'Lis tous les chiffres\njusqu’à la colonne des cm.',
      exercise: convertExercise(METRES, 2, 40, 'total', 1),
    },
    { kind: 'check', count: 2, level: 1 },
  ],
});
