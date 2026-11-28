import { defineLesson } from '../../../core/registry';
import { MULTIPLY, multiplication } from '../generators';

/**
 * Plume sets out a multiplication, its carry in the bag, then the child does one with her (#53).
 * The text of a demo or of a guided example comes once the operation is done.
 */
export const COLUMN_MULTIPLICATION = defineLesson({
  id: `${MULTIPLY}/poser`,
  skill: MULTIPLY,
  title: 'Poser une multiplication',
  steps: [
    {
      kind: 'explain',
      text: 'Pour 47 × 3, je multiplie chaque chiffre de 47 par 3.\nJe commence par les unités, à droite.',
    },
    {
      kind: 'explain',
      text: '47 × 3 = 141.\nÀ la dernière colonne, j’ajoute la retenue du sac,\npuis j’écris 14 en entier.',
      demo: multiplication(47, 3, 0),
    },
    {
      kind: 'explain',
      text: '258 × 4 = 1\u202f032.\nChaque retenue attend dans le sac,\npuis s’ajoute au produit de la colonne suivante.',
      demo: multiplication(258, 4, 1),
    },
    {
      kind: 'explain',
      text: 'Tu as oublié un résultat de la table ?\nAppuie sur « Voir la table »,\npuis reviens à l’opération.',
    },
    {
      kind: 'guidedExample',
      text: 'Tu as posé et calculé 26 × 4,\ncolonne par colonne.',
      exercise: multiplication(26, 4, 0),
    },
    { kind: 'check', count: 2, level: 2 },
  ],
});
