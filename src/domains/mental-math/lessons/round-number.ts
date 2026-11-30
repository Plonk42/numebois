import { defineLesson } from '../../../core/registry';
import { NINE_ELEVEN, nineElevenOperation } from '../generators';

/** 19, 28, 39… go through the round number next to them, then the correction (#179). */
export const ROUND_NUMBER = defineLesson({
  id: `${NINE_ELEVEN}/nombre-rond`,
  skill: NINE_ELEVEN,
  title: 'Par le nombre rond',
  fromLevel: 3,
  steps: [
    {
      kind: 'explain',
      text: 'Ajouter 30, c’est facile : 3 dizaines de plus.\nPour ajouter 28, j’ajoute 30, puis j’enlève 2.',
    },
    {
      kind: 'explain',
      text: 'Pour 47 + 28, j’ajoute 30 : 47 + 30 = 77.\nC’est 2 de trop : 77 − 2 = 75.',
      demo: nineElevenOperation(47, '+', 28, 4),
    },
    {
      kind: 'explain',
      text: 'Pour 76 − 29, j’enlève 30 : 76 − 30 = 46.\nJ’ai enlevé 1 de trop : je le remets.\n46 + 1 = 47.',
      demo: nineElevenOperation(76, '−', 29, 3),
    },
    {
      kind: 'guidedExample',
      text: 'À toi ! Pour 56 + 19,\najoute 20, puis enlève 1.',
      exercise: nineElevenOperation(56, '+', 19, 3),
    },
    { kind: 'check', count: 2, level: 4 },
  ],
});
