import { defineLesson } from '../../../core/registry';
import { SUBTRACT, subtraction } from '../generators';

/**
 * Plume sets out a subtraction by compensation, as in class (#174): 10 more at the top, the
 * carry down at the bottom; then the child does one with her. The text of a demo or of a guided
 * example comes once the operation is done: Plume's bubble talks before.
 */
export const COLUMN_SUBTRACTION = defineLesson({
  id: `${SUBTRACT}/poser`,
  skill: SUBTRACT,
  title: 'Poser une soustraction',
  steps: [
    {
      kind: 'explain',
      text: 'Le plus grand nombre en haut, le plus petit en bas.\nLes unités sous les unités, les dizaines sous les dizaines.',
    },
    {
      kind: 'explain',
      text: '586 − 243 = 343.\nOn commence toujours par les unités, à droite.',
      demo: subtraction(586, 243, 0),
    },
    {
      kind: 'explain',
      text: 'Quand le chiffre du haut est trop petit,\nj’ajoute 10 au chiffre du haut,\net 1 en bas de la colonne suivante.',
    },
    {
      kind: 'explain',
      text: '523 − 178 = 345.\nChaque retenue s’ajoute au chiffre du bas,\navant de soustraire.',
      demo: subtraction(523, 178, 1),
    },
    {
      kind: 'guidedExample',
      text: 'Tu as posé et calculé 463 − 128,\ncolonne par colonne.',
      exercise: subtraction(463, 128, 1),
    },
    { kind: 'check', count: 2, level: 2 },
  ],
});
