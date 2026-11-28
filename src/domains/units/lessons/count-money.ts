import { defineLesson } from '../../../core/registry';
import { countMoney, MONEY } from '../everyday';

const PURSE = { kind: 'money', cents: [1000, 500, 200, 50, 20] } as const;

/** The notes first, then the coins, the euros before the cents (#60). */
export const COUNT_MONEY = defineLesson({
  id: `${MONEY}/compter`,
  skill: MONEY,
  title: 'Compter l’argent',
  steps: [
    {
      kind: 'explain',
      text: 'Je commence par les billets :\n10 € + 5 € = 15 €.',
      figure: PURSE,
    },
    {
      kind: 'explain',
      text: 'J’ajoute la pièce de 2 € : 15 € + 2 € = 17 €.\nPuis les centimes : 50 c + 20 c = 70 c.',
      figure: PURSE,
    },
    {
      kind: 'explain',
      text: 'En tout : 17 € et 70 c.\nIl faut 100 centimes pour faire 1 €.',
      figure: PURSE,
    },
    {
      kind: 'guidedExample',
      text: 'Compte d’abord les billets,\npuis ajoute les pièces.',
      exercise: countMoney([2000, 500, 200, 100], 0),
    },
    { kind: 'check', count: 2, level: 0 },
  ],
});
